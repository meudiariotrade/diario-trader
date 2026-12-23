'use strict';
// v1652: o Terminal (terminal-pro-v1563.js e terminal-funcoes-v1644.js) usa a mesma fonte e a mesma regra do app
// para preço (DiarioPreco), fundamentos (DiarioDados.multiplos) e macro (DiarioDados.macro).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC_DIR = path.join(__dirname, '..', 'src');
const PRO = fs.readFileSync(path.join(SRC_DIR, 'terminal-pro-v1563.js'), 'utf8');
const FUN = fs.readFileSync(path.join(SRC_DIR, 'navigation', 'terminal-funcoes-v1644.js'), 'utf8');
const TAXAS = fs.readFileSync(path.join(SRC_DIR, 'shared', 'taxas-registro-v1699.js'), 'utf8');
const DADOS = fs.readFileSync(path.join(SRC_DIR, 'shared', 'dados-unicos-v1652.js'), 'utf8');
const PRECO = fs.readFileSync(path.join(SRC_DIR, 'shared', 'preco-unico.js'), 'utf8');

/** Recorta do código o trecho que começa em `inicio` até a chave que fecha o primeiro bloco. */
function recorta(src, inicio) {
  const i = src.indexOf(inicio);
  assert.ok(i >= 0, 'trecho não encontrado: ' + inicio);
  const a = src.indexOf('{', i);
  let d = 0;
  for (let j = a; j < src.length; j++) {
    if (src[j] === '{') d++;
    else if (src[j] === '}') { d--; if (d === 0) return src.slice(i, j + 1); }
  }
  throw new Error('bloco sem fechamento: ' + inicio);
}
/** Recorta do início de `de` até o início de `ate` (exclusivo). */
function entre(src, de, ate) {
  const i = src.indexOf(de), j = src.indexOf(ate, i + 1);
  assert.ok(i >= 0 && j > i, 'trecho não encontrado: ' + de);
  return src.slice(i, j);
}
const linha = (src, inicio) => { const i = src.indexOf(inicio); assert.ok(i >= 0, inicio); return src.slice(i, src.indexOf('\n', i)); };

const FRED = {
  series: {
    DFEDTARU: [['2026-12-17', 4.25], ['2026-12-18', 4.25]],
    DFEDTARL: [['2026-12-17', 4.0], ['2026-12-18', 4.0]],
    EFFR: [['2026-12-17', 4.14]],
    DGS10: [['2026-12-16', 4.9]],
    DGS2: [['2026-12-17', 4.81]]
  }
};

/** Contexto com os módulos reais (dados-unicos + preco-unico) e as funções do Terminal recortadas. */
function novoTerminal({ cqExistente = null } = {}) {
  const ctx = vm.createContext({ console, Intl, fetch: async () => ({ ok: false, json: async () => null }) });
  if (cqExistente) ctx.CQ = cqExistente;
  vm.runInContext(TAXAS, ctx, { filename: 'taxas-registro-v1699.js' });
  vm.runInContext(DADOS, ctx, { filename: 'dados-unicos-v1652.js' });
  vm.runInContext(PRECO, ctx, { filename: 'preco-unico.js' });
  const pedacos = [
    'const root = globalThis;',
    recorta(PRO, 'const num = (v) =>').replace(/^/, '') + ';',
    'const PROFIT_MAX_IDADE_MS = 180000;',
    recorta(PRO, 'const profitFresco = (q, agora = Date.now()) => {') + ';',
    linha(PRO, 'const dadosUnicos = () =>'),
    linha(PRO, 'const macroUnico = (nome) =>'),
    recorta(PRO, 'function precoUnico(tk, mk) {'),
    'const state = { cache: { liveProfit: {}, liveProfitSaved: {}, b3q: { ts: 0, map: {} }, usq: { ts: 0, map: {} }, fredEua: null, macroGlobal: null, juros: null, macroFiscal: null, cotacoes: null } };',
    entre(PRO, 'let cqDoTerminal = null;', 'function alimentarDadosUnicos() {'),
    recorta(PRO, 'function alimentarDadosUnicos() {'),
    recorta(PRO, 'function b3Quote(tk) {'),
    recorta(PRO, 'function usQuote(tk) {'),
    recorta(PRO, 'const serieFred = (k) => {') + ';',
    recorta(PRO, 'function fedPoliticaAtual() {'),
    recorta(PRO, 'function macroGlobalComFed(mgd) {'),
    entre(PRO, 'const FUND_CAPS = ', '// v1648: mesma regra de banco/seguradora'),
    "const SYMBOL_ALIASES = { IBOV: { cf: 'IBOV' }, US10Y: { cf: 'US10Y' } };",
    "const CRIPTO_LIST = [{ tk: 'BTC' }, { tk: 'SOL' }];",
    'function isBRTicker(tk) { return /^[A-Z][A-Z0-9]{2}[A-Z]\\d{1,2}F?$/.test(tk); }',
    linha(PRO, 'const ehAcaoUs = (u) =>'),
    recorta(PRO, 'function precoUnicoSym(sym) {'),
    'globalThis.T = { state, espelharProfitCQ, alimentarDadosUnicos, b3Quote, usQuote, fedPoliticaAtual, macroGlobalComFed, fundUnico, FUND_CAPS, precoUnicoSym, cqDoTerminal };'
  ];
  vm.runInContext(pedacos.join('\n'), ctx, { filename: 'terminal-recortes.js' });
  return ctx;
}

test('v1652 (a) preço: b3Quote do Terminal = DiarioPreco.get = 45,86 (rota 21:10 mais nova que o Profit salvo 20:55)', () => {
  const ctx = novoTerminal();
  const { T } = ctx;
  assert.ok(ctx.CQ && ctx.CQ === T.cqDoTerminal, 'o Terminal cria o seu CQ quando não existe');
  T.state.cache.liveProfitSaved = { PETR4: { px: 45.8, d1: 0.5, tk: 'PETR4', em: '2026-12-18T20:55:00Z' } };
  T.espelharProfitCQ();
  assert.equal(ctx.CQ.saved.PETR4.px, 45.8, 'Profit salvo espelhado em CQ.saved');
  ctx.DiarioPreco._memo['BR:PETR4'] = { px: 45.86, d1: 0.63, ant: 45.57, at: '2026-12-18T21:10:00Z', fonte: 'TradingView', lido: Date.now() };
  const pu = ctx.DiarioPreco.get('PETR4', 'BR');
  const q = T.b3Quote('PETR4');
  assert.equal(pu.px, 45.86);
  assert.equal(q.px, pu.px);
  assert.equal(q.px, 45.86);
  assert.ok(q.ant > 0, 'b3Quote mantém o fechamento anterior (ibovCalc usa)');
  // gráfico (GIP): mesma cotação para ação da B3; índice/cripto ficam fora do preço único
  assert.equal(T.precoUnicoSym({ disp: 'PETR4', cf: 'PETR4' }).px, 45.86);
  assert.equal(T.precoUnicoSym({ disp: 'IBOV', cf: 'IBOV' }), null);
  assert.equal(T.precoUnicoSym({ disp: 'BTC', cf: 'BTC' }), null);
  // Profit fresco ganha de tudo
  T.state.cache.liveProfit = { PETR4: { px: 45.9, d1: 0.7, tk: 'PETR4', em: new Date(Date.now() - 5000).toISOString() } };
  T.espelharProfitCQ();
  assert.equal(T.b3Quote('PETR4').px, 45.9);
  assert.equal(T.b3Quote('PETR4').fonte, 'Profit');
});

test('v1652 (a) ponte: CQ de quem abriu o Terminal não é sobrescrito', () => {
  const dono = { pf: { VALE3: { px: 60, em: new Date().toISOString() } }, saved: {}, d: {} };
  const ctx = novoTerminal({ cqExistente: dono });
  ctx.T.state.cache.liveProfit = { PETR4: { px: 1, em: new Date().toISOString() } };
  ctx.T.espelharProfitCQ();
  assert.equal(ctx.CQ, dono);
  assert.equal(ctx.CQ.pf.PETR4, undefined);
  assert.equal(ctx.T.cqDoTerminal, null);
});

test('v1652 (a) ações dos EUA: usQuote = DiarioPreco.get(US)', () => {
  const ctx = novoTerminal();
  ctx.DiarioPreco._memo['US:AAPL'] = { px: 251.3, d1: -0.4, ant: 252.31, at: new Date().toISOString(), fonte: 'Finnhub', lido: Date.now() };
  assert.equal(ctx.T.usQuote('AAPL').px, ctx.DiarioPreco.get('AAPL', 'US').px);
  assert.equal(ctx.T.precoUnicoSym({ disp: 'AAPL', cf: 'AAPL' }).px, 251.3);
});

test('v1652 (b) fundamentos: FICHA/EQS/PESQ = DiarioDados.multiplos(row, preço único)', () => {
  const ctx = novoTerminal();
  const { T } = ctx;
  ctx.DiarioPreco._memo['BR:PETR4'] = { px: 45.86, d1: 0.63, ant: 45.57, at: new Date().toISOString(), fonte: 'TradingView', lido: Date.now() };
  const row = { ticker: 'PETR4', preco_referencia: 45.71, pl: 4.2, pvp: 1.1, dividend_yield: 9, valor_mercado_brl: 600e9, ev_ebitda: 3.1, roe: 30 };
  const m = ctx.DiarioDados.multiplos(row, 45.86);
  const u = T.fundUnico(row);
  assert.equal(u.pl, m.pl);
  assert.equal(u.pvp, m.pvp);
  assert.equal(u.dividend_yield, m.dy);
  assert.equal(u.valor_mercado_brl, m.cap);
  assert.equal(u.ev_ebitda, m.ev_ebitda);
  assert.equal(u.preco_unico, 45.86, 'coluna Preço do EQS = preço único');
  assert.ok(Math.abs(u.pl - 4.2 * 45.86 / 45.71) < 1e-12);
  // limites iguais aos do app (DiarioDados.LIMITES) → N/D
  assert.deepEqual({ ...T.FUND_CAPS }, { pl: 200, pvp: 50, ev_ebitda: 100, dividend_yield: 35 });
  const nd = T.fundUnico({ ticker: 'XPTO3', preco_referencia: 10, pl: 250, pvp: 60, dividend_yield: 40, ev_ebitda: 150 }, 10);
  assert.equal(nd.pl, null); assert.equal(nd._nd.pl, true);
  assert.equal(nd._nd.pvp, true); assert.equal(nd._nd.dividend_yield, true); assert.equal(nd._nd.ev_ebitda, true);
  // ligações nas telas
  assert.match(PRO, /\.map\(\(r\) => fundUnico\(r\)\)/, 'EQS usa fundUnico');
  assert.match(PRO, /fmtN\(r\.preco_unico \?\? r\.preco_referencia, 2\)/, 'EQS mostra o preço único');
  assert.match(PRO, /const fundU = fund && !fii0 \? fundUnico\(fund\) : fund;/, 'FICHA usa fundUnico');
  assert.match(PRO, /const fundU = fund0 && !fii0 \? fundUnico\(fund0\) : fund0;/, 'PESQ usa fundUnico');
  assert.match(FUN, /api\.fundUnico\(fb\.get\(t\)\)/, 'WPE usa os mesmos múltiplos da FICHA');
  assert.match(PRO, /usQuote, fundUnico, macroUnico, fedPoliticaAtual,/, 'api das funções externas recebe as regras únicas');
});

test('v1652 (c) Fed: todo número do Terminal = DiarioDados.macro.fed().v (4,125) e nunca o BIS', () => {
  const ctx = novoTerminal();
  const { T } = ctx;
  T.state.cache.fredEua = FRED;
  T.state.cache.macroGlobal = { paises: { '840': { n: 'Estados Unidos', iso2: 'US', juros: { v: 3.88, per: '2026-11', fonte: 'BIS' }, infl: { v: 3.74 }, juroReal: { v: 0.13 }, juroRealExAnte: { disponivel: true, v: 1.0 } } } };
  // sem FRED no DiarioDados: nada de BIS como "Fed"
  assert.equal(T.fedPoliticaAtual(), null);
  T.alimentarDadosUnicos();
  const fed = ctx.DiarioDados.macro.fed();
  assert.equal(fed.v, 4.125);
  const f = T.fedPoliticaAtual();
  assert.equal(f.v, fed.v);
  assert.equal(f.texto, fed.texto);
  assert.match(f.texto, /^4,00–4,25%$/);
  const us = T.macroGlobalComFed(T.state.cache.macroGlobal).paises['840'];
  assert.equal(us.juros.v, fed.v, 'WMAP/WB: linha dos EUA = Fed único');
  assert.equal(us.juros.txt, fed.texto);
  const fisher = (j, i) => Math.round((((1 + j / 100) / (1 + i / 100)) - 1) * 10000) / 100;
  assert.equal(us.juroReal.v, fisher(fed.v, 3.74), 'juro real ex-post refeito com o Fed');
  const expInfl = ((1 + 3.88 / 100) / (1 + 1.0 / 100) - 1) * 100;
  assert.equal(us.juroRealExAnte.v, Math.round((((1 + fed.v / 100) / (1 + expInfl / 100)) - 1) * 10000) / 100);
  // carry (WCRS), spread (WB) e Carry BR−EUA (WB KPI) leem fedPoliticaAtual().v
  assert.equal((PRO.match(/fedPoliticaAtual\(\)\?\.v \?\? null/g) || []).length, 3);
  // ECST e gráfico do WB: meio da faixa, não o teto; efetiva rotulada
  assert.doesNotMatch(PRO, /linhaE\('Fed Funds \(teto da meta\)'/);
  assert.match(PRO, /linhaE\('Fed Funds \(faixa da meta\)', fedMeio/);
  assert.match(PRO, /linhaE\('Fed Funds \(taxa efetiva\)', serieFred\('EFFR'\)/);
  assert.match(PRO, /ff = serieFred\('DFEDTARL'\)\.filter\(\(p\) => ffU\.has\(p\[0\]\)\)\.map\(\(p\) => \[p\[0\], \(p\[1\] \+ ffU\.get\(p\[0\]\)\) \/ 2\]\)/);
});

test('v1652 Treasuries, Selic, CDI e IPCA únicos no WB, ECST, COPOM e valuation', () => {
  assert.match(PRO, /const u10 = \(dadosUnicos\(\) \? tUnico\('us10y'\) : null\)/);
  assert.match(PRO, /const u02 = \(dadosUnicos\(\) \? tUnico\('us2y'\) : null\)/);
  assert.match(PRO, /comAtual\(serieFred\('DGS2'\), 'us2y'\), t10 = comAtual\(serieFred\('DGS10'\), 'us10y'\)/);
  assert.match(PRO, /const selicU = macroUnico\('selic'\), cdiU = macroUnico\('cdi'\), ipcaU = macroUnico\('ipca12'\);/);
  assert.match(PRO, /CDI acumulado 12 meses/);
  assert.match(PRO, /CDI \(taxa atual, a\.a\.\)/);
  assert.match(PRO, /const selicVal = dadosUnicos\(\) \? num\(macroUnico\('selic'\)\?\.v\)/);
  assert.match(PRO, /dadosUnicos\(\)\?\.macro\?\.valor\?\.\('selic'\)/, 'computeValuationLive: reserva única');
  // o Terminal alimenta o DiarioDados com o que já carregou
  for (const k of ['ensureJuros', 'ensureFred', 'ensureFiscal']) assert.match(recorta(PRO, 'async function ' + k + '('), /alimentarDadosUnicos\(\)/, k);
  assert.match(recorta(PRO, 'async function ensureCotacoes('), /alimentarDadosUnicos\(\)/);
});

test('v1652 Treasury 10 anos: WB e ECST leem o mesmo valor do DiarioDados (cotação do dia antes do FRED)', () => {
  const ctx = novoTerminal();
  const { T } = ctx;
  T.state.cache.fredEua = FRED;
  T.state.cache.cotacoes = { jur: [{ s: 'TVC:US10Y', p: 4.87 }, { s: 'TVC:US02Y', p: 4.79 }] };
  T.state.cache.cotacoesUpdatedAt = Date.now();
  T.alimentarDadosUnicos();
  assert.equal(ctx.DiarioDados.macro.us10y().v, 4.87);
  assert.equal(ctx.DiarioDados.macro.us2y().v, 4.79);
});

test('v1652 (d) selicInfo (HVT/WPE) = Selic do DiarioDados; sem nenhuma fonte, vazio (v1699: não há valor fixo)', () => {
  const ctx = vm.createContext({ console, Intl });
  vm.runInContext(TAXAS, ctx); vm.runInContext(DADOS, ctx);
  vm.runInContext('const root = globalThis;\n' + recorta(FUN, 'function selicInfo(api) {') + '\nglobalThis.selicInfo = selicInfo;', ctx);
  const num = (v) => { if (v === null || v === undefined || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
  const api = { num, state: { cache: { juros: { selic: { v: 15 } }, macroFiscal: null } } };
  assert.equal(ctx.selicInfo(api).v, 15, 'sem Selic no módulo, vale a que o Terminal carregou');
  const r0 = ctx.selicInfo({ num, state: { cache: { juros: null, macroFiscal: null } } });
  assert.equal(r0.v, null); assert.equal(r0.reserva, true);
  ctx.DiarioDados.alimentar({ juros: { selic: { v: 13.75, d: '2026-12-10' }, cdi: { v: 13.65 } } });
  const r = ctx.selicInfo(api);
  assert.equal(r.v, ctx.DiarioDados.macro.selic().v);
  assert.equal(r.v, 13.75);
  assert.equal(r.reserva, false);
  assert.doesNotMatch(FUN, /usando 14,25% de reserva/);
});

test('v1652: arquivos válidos e todas as mudanças marcadas', () => {
  assert.doesNotThrow(() => new vm.Script(PRO, { filename: 'terminal-pro-v1563.js' }));
  assert.doesNotThrow(() => new vm.Script(FUN, { filename: 'terminal-funcoes-v1644.js' }));
  assert.ok((PRO.match(/v1652/g) || []).length >= 20);
  assert.ok((FUN.match(/v1652/g) || []).length >= 4);
  assert.doesNotMatch(PRO, /createClient\(|supabase\.from\(|\.rpc\(/); // sem chamada nova ao Supabase
});
