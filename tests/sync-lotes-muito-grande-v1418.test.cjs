const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const workerMod = () => import('../cloudflare/diario-sync/index.mjs');
const uid = '11111111-1111-4111-8111-111111111111';
const origin = 'https://meudiariotrade.github.io';
const token = 'a'.repeat(32);
const envBase = {
  ALLOWED_ORIGIN: origin,
  SUPABASE_URL: 'https://sample.supabase.co',
  SUPABASE_ANON_KEY: 'public',
};

function fakeDB() {
  const st = { row: null, docs: new Map() };
  return {
    st,
    prepare(sql) {
      let a = [];
      return {
        bind(...p) {
          a = p;
          return this;
        },
        async first() {
          return st.row ? { ...st.row } : null;
        },
        async all() {
          if (sql.includes('FROM private_documents')) {
            const [owner, col, like] = a;
            const prefix = String(like || '').replace(/%$/, '');
            const results = [];
            for (const [k, v] of st.docs.entries()) {
              if (v.owner === owner && v.collection === col && v.doc_key.startsWith(prefix)) {
                results.push({ doc_key: v.doc_key, payload: v.payload });
              }
            }
            results.sort((x, y) => x.doc_key.localeCompare(y.doc_key));
            return { results };
          }
          return { results: [] };
        },
        async run() {
          if (sql.includes('INSERT INTO private_documents')) {
            const [owner, col, doc_key, payload] = a;
            st.docs.set(`${owner}|${col}|${doc_key}`, { owner, collection: col, doc_key, payload });
            return { meta: { changes: 1 } };
          }
          if (sql.includes('DELETE FROM private_documents')) {
            const [owner, col, like] = a;
            const prefix = String(like || '').replace(/%$/, '');
            let changes = 0;
            for (const [k, v] of [...st.docs.entries()]) {
              if (v.owner === owner && v.collection === col && v.doc_key.startsWith(prefix)) {
                st.docs.delete(k);
                changes++;
              }
            }
            return { meta: { changes } };
          }
          const payload = sql.startsWith('INSERT') ? a[2] : a[0];
          if (!(payload.length > 1 && payload.length <= 1400000)) {
            throw new Error('D1_ERROR: CHECK constraint failed: length(payload) > 1 AND length(payload) <= 1400000');
          }
          if (sql.startsWith('INSERT')) {
            if (st.row) return { meta: { changes: 0 } };
            st.row = { revision: 1, source_mt: a[1], payload, updated_at: 'now' };
            return { meta: { changes: 1 } };
          }
          const expectedRev = a[3];
          if (!st.row || st.row.revision !== expectedRev) return { meta: { changes: 0 } };
          st.row = { ...st.row, payload, source_mt: a[1], revision: st.row.revision + 1 };
          return { meta: { changes: 1 } };
        },
      };
    },
  };
}

function diarioMuitoGrande() {
  const trades = [];
  for (let i = 0; i < 15000; i++) {
    trades.push({
      id: 'tr-' + i,
      ativo: ['WINZ26', 'WDOZ26', 'PETR4', 'VALE3'][i % 4],
      preco: 125000 + i,
      qtd: 1 + (i % 5),
      nota: 'Operação executada no rompimento da média de 21 com volume acima da média histórica #' + i,
      dia: '2026-' + String(1 + (i % 12)).padStart(2, '0') + '-' + String(1 + (i % 28)).padStart(2, '0'),
    });
  }
  return { mt: 1796910000000, trades, days: {}, rules: [] };
}

test('v1418: snapshot > 2,2 MB divide em lotes, retenta falha transitoria, grava comprimido e volta identico', async () => {
  const { default: worker } = await workerMod();
  const DB = fakeDB();
  const env = { ...envBase, DB };
  const data = diarioMuitoGrande();
  const rawBytes = new TextEncoder().encode(JSON.stringify(data)).length;
  assert.ok(rawBytes > 2100000, 'cenario deve ultrapassar o antigo limite de 1,95 MB: ' + rawBytes);

  const src = fs.readFileSync('src/shared/diario-d1-principal-v903.js', 'utf8');
  const window = {};
  const calls = [];
  let falhouUmaVez = false;

  const fetchOriginal = global.fetch;
  global.fetch = async () => Response.json({ id: uid });

  const clientFetch = async (url, options = {}) => {
    calls.push({ url: String(url), method: options.method || 'GET' });
    // Simula falha transitória 503 no 2º lote para validar retentativa automática idempotente
    if (String(url).endsWith('/v1/diario/lote') && !falhouUmaVez && calls.filter((c) => c.url.endsWith('/lote')).length === 2) {
      falhouUmaVez = true;
      return Response.json({ error: 'temporario' }, { status: 503 });
    }
    const req = new Request(url, {
      method: options.method || 'GET',
      headers: { Origin: origin, ...(options.headers || {}) },
      body: options.body,
    });
    return worker.fetch(req, env);
  };

  try {
    vm.runInNewContext(src, {
      window,
      fetch: clientFetch,
      AbortSignal,
      Response,
      Headers,
      Map,
      Set,
      Promise,
      Error,
      Number,
      TextEncoder,
      Math,
      String,
      setTimeout: (fn) => { fn(); return 0; },
    });

    const progressos = [];
    const saved = await window.DiarioD1Principal.save(token, null, data, (st) => progressos.push({ ...st }));
    assert.equal(saved.saved, true);
    assert.equal(saved.revision, 1);
    assert.equal(saved.chunked, true);
    assert.ok(saved.parts >= 4, 'deve dividir em 4+ lotes: ' + saved.parts);
    assert.equal(falhouUmaVez, true, 'deve ter exercitado retentativa automatica');
    assert.equal(DB.st.docs.size, 0, 'lotes temporarios devem ser limpos apos confirmacao');
    assert.ok(DB.st.row.payload.startsWith('gz1:'), 'payload final deve estar comprimido em gz1:');
    assert.ok(progressos.some((p) => p.fase === 'enviando') && progressos.some((p) => p.fase === 'concluido'));

    const got = await window.DiarioD1Principal.get(token);
    assert.equal(got.exists, true);
    assert.equal(got.data.trades.length, data.trades.length);
    assert.deepEqual(got.data.trades[0], data.trades[0]);
    assert.deepEqual(got.data.trades[data.trades.length - 1], data.trades[data.trades.length - 1]);
  } finally {
    global.fetch = fetchOriginal;
  }
});

test('v1418: interrupcao no meio retoma de onde parou sem reenviar partes ja confirmadas', async () => {
  const { default: worker } = await workerMod();
  const DB = fakeDB();
  const env = { ...envBase, DB };
  const data = diarioMuitoGrande();
  const src = fs.readFileSync('src/shared/diario-d1-principal-v903.js', 'utf8');
  const window = {};
  let derrubarParte2 = true;
  const partesEnviadas = [];

  const fetchOriginal = global.fetch;
  global.fetch = async () => Response.json({ id: uid });

  const clientFetch = async (url, options = {}) => {
    if (String(url).endsWith('/v1/diario/lote')) {
      const b = JSON.parse(options.body);
      partesEnviadas.push(b.part);
      if (derrubarParte2 && b.part === 2) {
        return Response.json({ error: 'rede_caiu' }, { status: 503 });
      }
    }
    const req = new Request(url, {
      method: options.method || 'GET',
      headers: { Origin: origin, ...(options.headers || {}) },
      body: options.body,
    });
    return worker.fetch(req, env);
  };

  try {
    vm.runInNewContext(src, {
      window,
      fetch: clientFetch,
      AbortSignal,
      Response,
      Headers,
      Map,
      Set,
      Promise,
      Error,
      Number,
      TextEncoder,
      Math,
      String,
      setTimeout: (fn) => { fn(); return 0; },
    });

    await assert.rejects(() => window.DiarioD1Principal.save(token, null, data));
    const countAntes = partesEnviadas.length;
    assert.ok(partesEnviadas.includes(0) && partesEnviadas.includes(1));

    // Segunda tentativa com a conexão restaurada: NÃO deve reenviar partes 0 e 1!
    derrubarParte2 = false;
    const saved = await window.DiarioD1Principal.save(token, null, data);
    assert.equal(saved.saved, true);
    const reenviadas = partesEnviadas.slice(countAntes);
    assert.equal(reenviadas.includes(0), false, 'parte 0 ja confirmada nao deve ser reenviada');
    assert.equal(reenviadas.includes(1), false, 'parte 1 ja confirmada nao deve ser reenviada');
    assert.equal(reenviadas[0], 2, 'deve retomar exatamente da parte 2');
  } finally {
    global.fetch = fetchOriginal;
  }
});

test('v1418: pub() remove caches transitorios sem apagar trades/days/cart e data-recovery permanece isolado do D1', () => {
  const core = fs.readFileSync('src/domains/core/02-estado-e-persistencia.js', 'utf8');
  assert.match(core, /mesaUndo:\s*_mu/);
  assert.match(core, /for \(const cacheKey of \["olR", "olRu", "olRv", "replaySess", "replay", "ivh", "relsem", "relmes"\]\)/);
  assert.match(core, /window\.DiarioDiagnosticoSync\s*=/);

  const recovery = fs.readFileSync('src/shared/data-recovery-engine-v1409.js', 'utf8');
  assert.doesNotMatch(recovery, /DiarioD1Principal\.save|\/v1\/diario/, 'Data Recovery Engine nao grava no snapshot D1');
});
