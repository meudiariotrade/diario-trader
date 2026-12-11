'use strict';
/* v1473 — Dados da sazonalidade no aparelho: guarda, reaproveita por 6 h, renova na virada do mês,
 * baixa só os meses novos e mostra o último dado bom quando a rede falha. Nada vai para o Supabase. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
global.DiarioSazonalidadeMotor = require('../src/market/sazonalidade-motor.js');
const D = require('../src/market/sazonalidade-dados.js');

function meses(de, ate) { const out = []; let [a, m] = de.split('-').map(Number); const [A, M] = ate.split('-').map(Number); while (a < A || (a === A && m <= M)) { const ym = `${a}-${String(m).padStart(2, '0')}`; out.push([ym, 0.01, 0.012, ym + '-28', 20]); m++; if (m > 12) { m = 1; a++; } } return out; }
function servidor() {
  const pedidos = [];
  let falhar = false;
  global.fetch = async (url) => {
    pedidos.push(url);
    if (falhar) throw new Error('sem rede');
    const u = new URL(url), desde = u.searchParams.get('desde');
    let ms = meses('2005-01', '2026-11');
    if (desde) ms = ms.filter((f) => f[0] >= desde);
    return { ok: true, status: 200, json: async () => ({ versao: 1473, tk: u.searchParams.get('tk'), unidade: '%', fonte: 'Yahoo', meses: ms, lacunas: [], parcial: null, geradoEm: 'x', ...(desde ? { incremental: desde } : {}) }) };
  };
  return { pedidos, falha: (v) => { falhar = v; } };
}

test('guarda no aparelho, reaproveita por 6 h e depois pede só os meses novos', async () => {
  D._limpar();
  const s = servidor();
  const t0 = Date.parse('2026-12-11T12:00:00Z');
  const a = await D.obter('vale3', { agora: t0 });
  assert.equal(a.body.meses.length, 263);
  assert.ok(!/desde=/.test(s.pedidos[0]));
  const b = await D.obter('VALE3', { agora: t0 + 3600e3 });
  assert.equal(b.cache, true);
  assert.equal(s.pedidos.length, 1);
  const c = await D.obter('VALE3', { agora: t0 + 7 * 3600e3 });
  assert.match(s.pedidos[1], /desde=2026-09/);
  assert.equal(c.body.meses.length, 263, 'juntou sem duplicar');
});

test('falha da rede devolve o último dado bom com a data dele', async () => {
  D._limpar();
  const s = servidor();
  const t0 = Date.parse('2026-12-11T12:00:00Z');
  await D.obter('PETR4', { agora: t0 });
  s.falha(true);
  const r = await D.obter('PETR4', { agora: t0 + 8 * 3600e3 });
  assert.equal(r.desatualizado, true);
  assert.equal(r.em, t0);
  await assert.rejects(() => D.obter('ITUB4', { agora: t0 }));
});

test('nomes aceitos e recusados', () => {
  assert.equal(D.norm('ibovespa'), 'IBOV');
  assert.equal(D.norm('^BVSP'), 'IBOV');
  assert.equal(D.norm('wege3.sa'), 'WEGE3');
  assert.equal(D.norm('PETR4F'), 'PETR4');
  assert.equal(D.norm('x'), '');
  assert.deepEqual(D.PRIORIDADE, ['IBOV', 'VALE3', 'PETR4', 'ITUB4', 'BBAS3', 'BBDC4', 'WEGE3']);
});

test('contexto para os outros módulos usa o mesmo motor', async () => {
  D._limpar(); servidor();
  const c = await D.contexto('BBAS3', { hoje: '2026-12-11', agora: Date.parse('2026-12-11T12:00:00Z') });
  assert.equal(c.mes.nome, 'dezembro');
  assert.equal(c.natureza, 'evidencia_historica');
  assert.match(await D.frase('BBAS3', { hoje: '2026-12-11', agora: Date.parse('2026-12-11T12:00:00Z') }), /^Sazonalidade de BBAS3 em dezembro/);
});

test('nada novo no Supabase: os módulos novos só falam com o Cloudflare', () => {
  for (const f of ['src/market/sazonalidade-dados.js', 'src/market/sazonalidade-motor.js', 'cloudflare/diario-noticias/sazonalidade-v1473.mjs']) {
    const t = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    assert.doesNotMatch(t, /supabase\.co|functions\/v1|sb\.from\(/i, f);
  }
});

test('contextoJa: sem nada na memória não espera nem inventa, e busca para a próxima vez', async () => {
  D._limpar();
  const s = servidor();
  assert.equal(D.contextoJa('VALE3', { hoje: '2026-12-11' }), null);
  await new Promise((ok) => setTimeout(ok, 20));
  assert.equal(s.pedidos.length, 1, 'pediu em segundo plano');
  const c = D.contextoJa('VALE3', { hoje: '2026-12-11', vivo: null });
  assert.ok(c && c.mes.nome === 'dezembro' && c.mes.n > 0);
  assert.equal(c.natureza, 'evidencia_historica');
});

test('Cérebro central: o pacote do Conselho leva a sazonalidade do mesmo motor, marcada como evidência histórica', async () => {
  const mem = new Map();
  global.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  global.window = global;
  global.DiarioSazonalidade = D;
  for (const f of ['central-ativos', 'central-conhecimento', 'central-eventos', 'central-memoria']) require('../src/intelligence/' + f + '.js');
  const M = require('../src/intelligence/central-modulos.js');
  D._limpar();
  servidor();
  D.contextoJa('VALE3');
  await new Promise((ok) => setTimeout(ok, 20));
  const p = M.pacoteConselho('VALE3');
  assert.ok(p && p.sazonalidade, 'pacote com sazonalidade');
  assert.equal(p.sazonalidade.natureza, 'evidencia_historica');
  assert.match(M.textoConselho('VALE3'), /Sazonalidade de VALE3 em .*Evidência histórica, não previsão\./);
  const { normalizarCentralV1446 } = await import('../cloudflare/diario-screeners/aurea-tese-v1439.mjs');
  const n = normalizarCentralV1446({ sazonalidade: { texto: p.sazonalidade.texto, media: 1 } });
  assert.deepEqual(Object.keys(n.sazonalidade), ['texto', 'natureza']);
  delete global.window;
});
