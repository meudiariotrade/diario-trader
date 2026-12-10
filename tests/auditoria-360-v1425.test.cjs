// v1425 · Auditoria 360°: controles automáticos dos problemas corrigidos nesta versão.
// Cada teste trava um defeito encontrado na auditoria para que ele não volte em silêncio.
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
  assert.ok(Math.abs(bazin(1) - 10 * 0.01 / 0.06) < 1e-9); // DY 1% → DPA R$ 0,10 → justo R$ 1,67 (antes: R$ 166,67)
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
  assert.match(bloco, /if\(!await logado\(env,request\)\)return json\(\{ok:false[^)]*\},401\)/);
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
