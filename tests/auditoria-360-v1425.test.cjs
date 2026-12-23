// v1425 · Auditoria 360°: controles automáticos dos problemas corrigidos nesta versão.
// Cada teste trava um defeito encontrado na auditoria para que ele não volte em silêncio.
require('./helpers/macro-teste.cjs'); // v1699
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const importar = (f) => import(path.join(root, f));

test('Rádio: contrato JSON {"resultado":{...}} e validador de roteiro', async () => {
  const R = await importar('cloudflare/diario-screeners/aurea-radio-v1406.mjs');
  assert.equal(typeof R.radioResultadoValidoV1425, 'function');
  assert.equal(R.radioResultadoValidoV1425({ manchete: 'Bolsa sobe', roteiro: 'x'.repeat(60) }), true);
  assert.equal(R.radioResultadoValidoV1425({ roteiro: 'curto' }), false);
  assert.equal(R.radioResultadoValidoV1425({ manchete: 3, roteiro: 'x'.repeat(60) }), false);
  assert.equal(R.radioResultadoValidoV1425(null), false);
  const src = ler('cloudflare/diario-screeners/aurea-radio-v1406.mjs');
  assert.match(src, /\{"resultado":\{"manchete"/);
  assert.match(src, /generate\(env,prompt,'radio',radioResultadoValidoV1425,\{[^}]*json:true/);
});

test('Schwartz: bloqueio grave recusa a leitura (não vai ao Telegram com rótulo)', async () => {
  const M = await importar('cloudflare/diario-screeners/conselho-macro-v1316.mjs');
  const texto = 'O IPCA veio acima do consenso e o dólar subiu forte depois da divulgação do dado de hoje.';
  const raw = { texto, interpretacao: 'Inflação pressiona juros.', conclusao: 'Atenção ao Copom.' };
  assert.equal(M.normalizarLeitura(raw, [], false, { validacao_dados: { semConsenso: true }, reacao_agora: [] }), null);
  const ok = M.normalizarLeitura({ texto: 'O IPCA de novembro saiu em linha com o mês anterior, sem leitura de consenso disponível.' }, [], false, { validacao_dados: {}, reacao_agora: [] });
  assert.ok(ok && typeof ok.texto === 'string');
  assert.ok(M.BLOQUEIOS_FATAIS_V1425.has('consenso_inventado'));
});

test('Checagem de números: certeza detectada sempre e % / p.p. / bps não passam como contagem', async () => {
  const Q = await importar('cloudflare/diario-screeners/aurea-qualidade-v1048.mjs');
  const t = 'O ativo vai subir com certeza no curto prazo.';
  for (let i = 0; i < 3; i++) assert.ok(Q.validarRespostaIAV1084(t).alertas.some((a) => /categ/i.test(a)), 'chamada ' + i);
  const out = Q.conferirNumerosV1048('A Selic subiu 2 p.p., o dólar caiu 8% e foram 3 bps; houve 3 reuniões e 5 dias.', [10.5]);
  assert.doesNotMatch(out, /subiu 2 p\.p\./);
  assert.doesNotMatch(out, /caiu 8%/);
  assert.doesNotMatch(out, /foram 3 bps/);
  assert.match(out, /3 reuniões e 5 dias/);
});

test('Track Record Quant: endereço real do screener e leitura do snapshot', async () => {
  const T = require('../scripts/atualizar-track-record-quant.cjs');
  assert.ok(T.SCREENER_BR_URLS.every((u) => typeof u !== 'string' || !/diario-trader-api\.diario-trader/.test(u)));
  assert.ok(T.SCREENER_BR_URLS.some((u) => /\/v1\/screeners\?market=BR/.test(u || '')));
  assert.equal(T.linhasDoSnapshot({ universe_rows: [{ ticker: 'A' }], rows: [] }).length, 1);
  assert.equal(T.linhasDoSnapshot({ rows: [{ ticker: 'B' }] })[0].ticker, 'B');
  const chamadas = [];
  const rows = await T.fetchRowsBR(['https://falha.invalid/x', 'https://ok.invalid/y'], async (u) => {
    chamadas.push(u);
    if (/falha/.test(u)) throw new Error('fetch failed');
    return { ok: true, json: async () => ({ universe_rows: [{ ticker: 'PETR4' }] }) };
  });
  assert.equal(rows[0].ticker, 'PETR4');
  assert.equal(chamadas.length, 2);
});

test('Preço justo Bazin: DY do snapshot é sempre %, e o justo cresce com o DY', () => {
  const S = require('../src/analysis/screeners-inteligencia.js');
  const bazin = (dy) => S.valuationBR({ preco_referencia: 10, dividend_yield: dy }).methods.bazin;
  const v = [0.21, 1, 1.5, 6].map(bazin);
  for (let i = 1; i < v.length; i++) assert.ok(v[i] > v[i - 1], 'DY ' + i);
  // v1652: Bazin do motor único (yield dinâmico de precoJustoAcao) — DY 1% → DPA R$ 0,10 (nunca R$ 166,67)
  assert.ok(Math.abs(bazin(1) - 10 * 0.01 / (S.precoJustoAcao({ preco_referencia: 10, dividend_yield: 1 }).yieldBazinPct / 100)) < 1e-9);
});

test('Nota: múltiplo negativo nunca vira nota máxima', () => {
  const src = ler('src/analysis/screeners-inteligencia.js');
  const linha = (re) => src.split('\n').find((l) => re.test(l));
  const scale = vm.runInNewContext(linha(/^\s*function clamp\(n\)/) + '\n' + linha(/^\s*function scale\(/) + '\nscale');
  assert.equal(scale(-5, 0, 30, true), 0);
  assert.equal(scale(0, 0, 30, true), 0);
  assert.ok(scale(8, 0, 30, true) > scale(25, 0, 30, true));
});

test('Rankings: empates com a mesma nota, EV ≤ 0 fora e perfil de banco reconhecido', () => {
  const src = ler('src/analysis/analises-plus.js');
  const ini = src.indexOf('function rankPct('), fimBanco = src.indexOf('\n', src.indexOf('const ehBancoPerfilV1425='));
  assert.ok(ini >= 0 && fimBanco > ini);
  const api = vm.runInNewContext(src.slice(ini, fimBanco) + '\n({rankPct,ehBancoPerfilV1425})');
  const rows = [{ ticker: 'A', pl: 5 }, { ticker: 'B', pl: 5 }, { ticker: 'C', pl: 10 }, { ticker: 'D', pl: -3 }];
  const m = api.rankPct(rows, 'pl', false, (x) => x > 0);
  assert.equal(m.get('A'), m.get('B'));
  assert.equal(m.has('D'), false);
  assert.ok(m.get('A') > m.get('C'));
  assert.equal(api.ehBancoPerfilV1425({ id: 'bancos_seguros' }, ''), true);
  assert.equal(api.ehBancoPerfilV1425({ id: 'varejo' }, 'Financeira de varejo'), false);
  assert.equal(api.ehBancoPerfilV1425(null, 'Bancos'), true);
});

test('Histórico: ROE só com patrimônio positivo', () => {
  const H = require('../src/analysis/historico-fundamentos.js');
  const r = H.calcular({ anos: { 2023: { luc: 10, pl: 100, rec: 50 }, 2024: { luc: -20, pl: -40, rec: 50 } } }, { meses: [] });
  const s = r.serie || r.anos || r;
  const lista = Array.isArray(s) ? s : Object.values(s);
  const a24 = lista.find((x) => x && x.ano === 2024), a23 = lista.find((x) => x && x.ano === 2023);
  assert.equal(a24.roe, null);
  assert.ok(Math.abs(a23.roe - 0.1) < 1e-9);
});

test('Linguagem: sem notação "R" para resultado nos textos ao usuário e nos prompts', () => {
  const arquivos = ['src/studies/academia-mercado.js', 'src/analysis/estrategias-biblioteca.js', 'src/shared/execucao-v1276.js', 'cloudflare/diario-screeners/estatisticas-v932.mjs'];
  for (const f of arquivos) {
    const s = ler(f);
    assert.doesNotMatch(s, /\d(?:,\d+)?R\b(?![$/])/, f);
    assert.doesNotMatch(s, /(?:expectativa|resultado)\s+em\s+R\b(?![$/])/i, f);
  }
});

// ---- v1426 ----
test('v1426: pesquisas web do Schwartz e Inteligência Global liberam POST no pré-voo e exigem sessão', () => {
  const idx = ler('cloudflare/diario-screeners/index.mjs');
  const i = idx.indexOf("if(url.pathname==='/v1/inteligencia-global'||url.pathname==='/v1/schwartz-pesquisa'){");
  const geral = idx.indexOf("if(request.method==='OPTIONS')return new Response(null,{status:204,headers:CORS});");
  assert.ok(i > 0 && i < geral, 'tratamento próprio antes do OPTIONS geral');
  const bloco = idx.slice(i, geral);
  assert.match(bloco, /'Access-Control-Allow-Methods':'GET, POST, OPTIONS'/);
  assert.match(bloco, /content-type, authorization/);
  // v1485: a sessão continua obrigatória (401) e passa também pelo limite por conta (429)
  assert.match(bloco, /const sess=await sessaoComLimiteV1485\(env,request,'PESQUISA_LIMIT'\);/);
  assert.match(bloco, /if\(!sess\)return json\(\{ok:false[^)]*\},401\)/);
  assert.match(bloco, /if\(sess instanceof Response\)return sess;/);
  const cli = ler('src/shared/schwartz-inteligencia-v1421.js');
  assert.equal((cli.match(/headers: cabecalhosPesquisaV1426\(\)/g) || []).length, 2);
});

test('v1426: token de sessão lido da variável global do núcleo (não existe window.SESS)', () => {
  const nucleo = ler('src/domains/core/02-estado-e-persistencia.js');
  assert.match(nucleo, /^let S = /m);
  const src = ler('src/shared/aurea-investigacao-v1407.js');
  const ini = src.indexOf('function getToken()'), fim = src.indexOf('\n  }', ini) + 4;
  const getToken = (ctx) => vm.runInNewContext(src.slice(ini, fim) + '\ngetToken()', ctx);
  assert.equal(getToken({ w: {}, SESS: { at: 'abc' } }), 'abc');
  assert.equal(getToken({ w: { SESS: { at: 'x' } } }), 'x');
  assert.equal(getToken({ w: {} }), '');
  assert.doesNotMatch(ler('src/analysis/research-teses-quant.js'), /typeof root\.SESS!=='undefined'&&root\.SESS\?\.uid/);
});

test('v1426: contagem regressiva da barra não mexe no DOM observado a cada segundo', () => {
  const b = ler('src/shared/barra-contexto.js');
  assert.match(b, /faltaRaiz = sp\.attachShadow\(\{ mode: 'open' \}\)/);
  assert.match(b, /if \(k === 'falta' && faltaRaiz\) \{ faltaRaiz\.textContent = v; return; \}/);
});

test('v1426: no celular o vidro dos cartões perde para a regra sem desfoque', () => {
  const css = ler('src/app-theme.css');
  const ini = css.indexOf('@media (max-width:900px){\n html:root body:not([data-v4route=term]) #app :is(.card');
  assert.ok(ini > 0);
  const trecho = css.slice(ini, ini + 1800);
  assert.match(trecho, /#app#app :is\([^)]*\.pfc[^)]*\):not\(#lg\):not\(#lg-movel\)\{\s*-webkit-backdrop-filter:none!important;\s*backdrop-filter:none!important/);
});

// ---- v1427: sincronização sem poda e cópia do dia feita no servidor ----
function fonteFuncao(src, nome) {
  const ini = src.indexOf('function ' + nome + '(');
  assert.ok(ini >= 0, nome);
  let i = src.indexOf('{', ini), nivel = 0;
  for (; i < src.length; i++) { if (src[i] === '{') nivel++; else if (src[i] === '}' && --nivel === 0) break; }
  return src.slice(ini, i + 1);
}
test('v1427: com a nuvem D1 ativa o pub() não poda; a poda fica só no caminho legado', () => {
  const nucleo = ler('src/domains/core/02-estado-e-persistencia.js');
  const i = nucleo.indexOf('const MAX_BYTES = 950000;');
  const d1 = nucleo.indexOf('if (SESS?.uid && window.DiarioD1Principal?.active?.(SESS.uid)) return limpo;', i);
  const poda = nucleo.indexOf('delete limpo.ax[k];', i);
  assert.ok(i > 0 && d1 > i && poda > d1, 'retorno antes da poda');
});
test('v1427: adotar cópia podada não apaga dados grandes deste aparelho', () => {
  const nucleo = ler('src/domains/core/02-estado-e-persistencia.js');
  const codigo = 'const CHAVES_PODADAS_V1418 = ["olR","olRu","olRv","replaySess","replay","ivh","relsem","relmes"];\n' + fonteFuncao(nucleo, 'preservaPodadosV1427') + '\npreservaPodadosV1427(novo, antigo)';
  const grande = { linhas: 'x'.repeat(3000) };
  const antigo = { uid: 'u', ax: { mesas: grande, tema: 'escuro' }, cnpi: { ia: [1, 2, 3, 4, 5, 6, 7] }, relmes: { a: 1 } };
  const novo = { uid: 'u', ax: { outra: 1 }, cnpi: { ia: [6, 7, 8] } };
  const r = vm.runInNewContext(codigo, { novo, antigo });
  assert.deepEqual(r.ax.mesas, grande, 'chave grande podada volta');
  assert.equal('tema' in r.ax, false, 'chave pequena ausente é exclusão e não volta');
  assert.equal(r.ax.outra, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(r.cnpi.ia)), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(r.relmes, { a: 1 });
  const outro = vm.runInNewContext(codigo, { novo: { uid: 'v', ax: {} }, antigo });
  assert.deepEqual(outro.ax, {}, 'conta diferente não recebe dados');
  assert.match(nucleo, /opcoes\.exato \|\| preservaPodadosV1427\(S, antigoV1427\)/);
  assert.match(ler('src/domains/core/06-risco-e-tecnico.js'), /adopt\(t\[0\]\.data, \{ exato: true \}\)/, 'restaurar cópia volta exatamente');
});
test('v1427: cópia do dia usa o servidor quando o diário é grande e é feita antes do primeiro envio', () => {
  const r = ler('src/domains/core/06-risco-e-tecnico.js');
  assert.match(r, /D\.backupFromCloud\(SESS\.at,dia\)/);
  assert.match(r, /e2\?\.status===413\|\|\/muito_grande\/i/);
  assert.match(r, /await bkCopiaAntesV1427\(\), await e\(t\)/);
  const d1 = ler('src/shared/diario-d1-principal-v903.js');
  assert.match(d1, /async function backupFromCloud\(token,dia\)\{return \(await call\(token,'POST',BACKUPS\+'\/'\+backupDia\(dia\),\{origem:'diario'\}\)\)\.data;\}/);
});
test('v1427: worker copia o diário guardado (comprimido), devolve igual e limpa lotes órfãos', async () => {
  const { default: w, empacotarSnapshot } = await importar('cloudflare/diario-sync/index.mjs');
  const uid = '11111111-1111-4111-8111-111111111111', origin = 'https://meudiariotrade.github.io';
  const docs = new Map(), sqls = [];
  const data = { mt: 5, trades: Array.from({ length: 9500 }, (_, i) => ({ id: 't' + i, nota: 'Entrada no pullback com confirmação de volume ' + i })) };
  const payload = await empacotarSnapshot(JSON.stringify(data));
  const DB = { prepare(sql) { let a = []; sqls.push(sql); return { bind(...p) { a = p; return this; },
    async first() {
      if (sql.includes('FROM diario_snapshots')) return { revision: 3, source_mt: 5, payload, updated_at: 'x' };
      if (sql.includes("collection='diario_backup' AND doc_key=?")) { const v = docs.get(a[1]); return v ? { payload: v } : null; }
      return null;
    },
    async all() { return { results: [] }; },
    async run() { if (sql.startsWith('INSERT OR IGNORE INTO private_documents')) { if (!docs.has(a[1])) docs.set(a[1], a[2]); } return { meta: { changes: 1 } }; } }; } };
  const env = { ALLOWED_ORIGIN: origin, SUPABASE_URL: 'https://sample.supabase.co', SUPABASE_ANON_KEY: 'public', DB };
  const req = (method, p, body) => new Request('https://diario-sync.test' + p, { method, headers: { Origin: origin, Authorization: 'Bearer ' + 'a'.repeat(32), 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const f = global.fetch; global.fetch = async () => Response.json({ id: uid });
  try {
    const post = await w.fetch(req('POST', '/v1/backups/2026-12-10', { origem: 'diario' }), env);
    assert.equal(post.status, 200, await post.clone().text());
    const guardado = JSON.parse(docs.get(JSON.stringify([uid, '2026-12-10'])));
    assert.ok(guardado.pacote.startsWith('gz1:') && guardado.data === undefined);
    const get = await w.fetch(req('GET', '/v1/backups/2026-12-10'), env);
    assert.deepEqual((await get.json()).data, data);
    await w.fetch(req('PUT', '/v1/diario/lote', { upload_id: 'envio-0001', part: 0, total: 2, chunk: 'abc' }), env);
    assert.ok(sqls.some((s) => /^DELETE FROM private_documents WHERE owner=\? AND collection=\? AND updated_at</.test(s)), 'limpa lotes antigos na parte 0');
  } finally { global.fetch = f; }
});
