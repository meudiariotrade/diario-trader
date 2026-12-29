'use strict';
/* v1501 — Ficha única para todos os ativos: futuros (WIN, WDO e outros), índices, moedas e cripto abrem a mesma tela
 * do detalhe do Rankings, com Visão geral, Técnico e risco, Eventos e notícias e Suas operações (sem fundamentos,
 * dividendos nem Caixa real). A folha antiga (#fa-sheet) fica só de reserva. Node puro (vm), sem navegador. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const R = (f) => fs.readFileSync(path.resolve(__dirname, '..', f), 'utf8');
const FICHA = R('src/shared/ficha-ativo.js'), AP = R('src/analysis/analises-plus.js'), CSS = require('./helpers/sem-grafite.cjs')(R('analises.css'));

/* Carrega a ficha inteira num contexto falso (sem DOM de verdade). */
function carregaFicha(extra = {}) {
  const ouvintes = {};
  const doc = {
    addEventListener(t, f) { (ouvintes[t] = ouvintes[t] || []).push(f); },
    createElement() { return { setAttribute() {}, appendChild() {} }; },
    head: { appendChild() {} }, body: { classList: { add() {}, remove() {} }, appendChild() {} },
    getElementById() { return null; }, querySelector() { return null; }, hidden: false,
  };
  const w = { addEventListener() {}, ...extra };
  const ctx = { window: w, document: doc, setInterval() {}, setTimeout, clearTimeout, AbortController, localStorage: { getItem() { return null; }, setItem() {} }, console };
  vm.runInNewContext(FICHA.replace(/\(typeof window!=='undefined'\?window:globalThis,typeof document!=='undefined'\?document:null\)\s*;?\s*$/, '(window,document);'), ctx);
  return { F: w.DiarioFicha, w, ouvintes };
}
/* Host falso: guarda o HTML que a ficha desenha. */
function hostFalso(id = '') {
  const body = { innerHTML: '', querySelectorAll() { return []; }, querySelector() { return { innerHTML: '', textContent: '' }; } };
  return { id, dataset: {}, body, setAttribute() {}, isConnected: true, querySelector(sel) { return sel === '.fa-body' ? body : null; } };
}
const secoes = (html) => [...html.matchAll(/<section class="([^"]*)" data-fa-sec="([^"]+)" data-fa-aba="([^"]*)"/g)].map((m) => ({ cls: m[1], sec: m[2], aba: m[3] }));

test('classe(): futuros, índices, moedas e cripto; ações, FIIs e ETFs ficam de fora', () => {
  const { F } = carregaFicha();
  const casos = {
    futuro: ['WIN', 'WINFUT', 'WINZ26', 'WDOF27', 'INDG27', 'DOL', 'IND', 'BGIF27', 'CCMH27', 'DI1F28', 'ES1!', 'NQ1', 'US500', 'XAUUSD', 'XAGUSD', 'USTEC'],
    indice: ['IBOV', '^BVSP', 'SPX', 'VIX', 'IFIX', 'SMLL'],
    moeda: ['DXY', 'USDBRL', 'EUR-USD', 'EURUSD'],
    cripto: ['BTC', 'ETH', 'BTCUSDT', 'ETH-USD', 'SOLUSDT'],
  };
  for (const [c, l] of Object.entries(casos)) for (const t of l) assert.equal(F.classe(t), c, t);
  for (const t of ['PETR4', 'VALE3', 'KLBN11', 'TAEE11', 'HGLG11', 'BOVA11', 'AAPL', 'SPY', 'LINK', 'ETRN']) assert.equal(F.classe(t), null, t);
  /* futuro() de sempre não mudou */
  assert.equal(F.futuro('WINZ26'), 'WIN'); assert.equal(F.futuro('PETR4'), null);
});

test('abrir() manda futuros, índices e cripto para o Rankings; a folha só abre se o Rankings recusar', () => {
  const chamadas = [];
  const { F } = carregaFicha({ DiarioAnalisesPlus: { abrirFicha(t) { chamadas.push(t); return true; } } });
  for (const t of ['WIN', 'WDOF27', 'IBOV', 'BTC', 'USDBRL', 'PETR4']) F.abrir(t);
  assert.deepEqual(chamadas, ['WIN', 'WDOF27', 'IBOV', 'BTC', 'USDBRL', 'PETR4']);
  assert.match(FICHA, /if\(!\(o&&o\.folha\)&&w\.DiarioAnalisesPlus\?\.abrirFicha\)/);
  /* reserva: a folha ainda existe e abre por abrirFolha ou {folha:true} */
  assert.match(FICHA, /function abrirFolha\(t\)\{/);
  assert.match(FICHA, /abrirFolha:tk=>\{const t=norm\(tk\);if\(t\)abrirFolha\(t\)\}/);
});

test('futuro no detalhe: cada seção tem a sub-aba dela, contrato e preço justo na Visão geral', () => {
  const { F } = carregaFicha();
  const h = hostFalso();
  assert.equal(F.montarEm(h, 'WINZ26'), true);
  const s = secoes(h.body.innerHTML), por = Object.fromEntries(s.map((x) => [x.sec, x.aba]));
  assert.deepEqual(por, { info: 'visao', ev: 'ev', justo: 'visao', tec: 'tec', conf: 'tec', pos: 'tec', ops: 'ops', news: 'ev', vig: 'tec' });
  assert.ok(s.every((x) => /\bap-card\b/.test(x.cls)), 'seções no estilo do detalhe');
  assert.match(h.body.innerHTML, /<div class="fa-seg" role="tablist" aria-label="Tempo gráfico">/);
  assert.doesNotMatch(h.body.innerHTML, /<nav\b/);
  assert.match(h.body.innerHTML, /Mini Índice \(B3\)/);
  F.soltar(h);
  /* WDO: sem preço justo (cash and carry é só do índice) */
  const h2 = hostFalso(); F.montarEm(h2, 'WDO');
  const s2 = secoes(h2.body.innerHTML).map((x) => x.sec);
  assert.ok(!s2.includes('justo') && s2.includes('info') && s2.includes('conf'));
  F.soltar(h2);
});

test('a folha de reserva desenha o futuro como antes (sem a seção nova de contrato)', () => {
  const { F } = carregaFicha();
  const h = hostFalso('fa-sheet');
  /* montarEm recusa quando a folha está aberta; aqui o host já é a folha e a ficha desenha direto nele */
  assert.equal(F.montarEm(h, 'WIN'), true);
  const s = secoes(h.body.innerHTML).map((x) => x.sec);
  assert.ok(!s.includes('info'));
  assert.ok(s.includes('justo') && s.includes('tec') && s.includes('vig'));
  F.soltar(h);
});

test('índice/moeda/cripto no detalhe: o mesmo cálculo da ficha; fundamentos e proventos ficam sem aba', async () => {
  const { F } = carregaFicha({ DiarioCentralUI: { htmlEmpresa: () => '' } });
  const h = hostFalso();
  F.montarEm(h, 'IBOV');
  await new Promise((r) => setTimeout(r, 20));
  const s = secoes(h.body.innerHTML);
  const abas = new Set(s.map((x) => x.aba));
  for (const a of ['visao', 'tec', 'ev', 'ops', 'raiox']) assert.ok(abas.has(a), a);
  /* fund e agenda continuam no DOM (o cálculo da ficha é o mesmo), mas nenhuma sub-aba os mostra */
  assert.ok(s.some((x) => x.sec === 'fund' && x.aba === 'fund'));
  assert.ok(!s.some((x) => x.sec === 'caixareal'));
  F.soltar(h);
});

/* Trecho do Rankings (analises-plus.js) com a ficha geral, a entrada única e a navegação. */
function carregaRankings(over = {}) {
  const a = AP.indexOf('const FA_SUBS='), b = AP.indexOf('function viewAtivo(){');
  assert.ok(a > 0 && b > a);
  const abertos = [];
  const ctx = {
    st: { tk: '', sub: 'visao', origem: '', fiis: { rows: [{ ticker: 'HGLG11' }] }, usRows: [{ ticker: 'AAPL' }], ...over.st },
    E: (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    logo: () => '', carregarUS: () => Promise.resolve(), requestAnimationFrame() {}, setTimeout, Promise,
    d: { getElementById() { return null; }, createElement() { return {}; }, querySelector() { return null; }, querySelectorAll() { return []; } },
    w: {
      DiarioFicha: { montarEm() { return true; }, soltar() {}, classe: over.classe, futuro: (t) => (/^WIN/.test(t) ? 'WIN' : /^WDO/.test(t) ? 'WDO' : null), FUTUROS: { WIN: { nome: 'Mini Índice (B3)' }, WDO: { nome: 'Mini Dólar (B3)' } } },
      DiarioAnalises: { abrirBusca949(tipo, id) { abertos.push([tipo, id]); ctx.st.tk = id; return true; } },
      DiarioRotas: { current: () => over.rota || 'mercado', navigate() {} },
      DiarioCaixaReal: { htmlFicha: () => '' },
    },
  };
  vm.runInNewContext(AP.slice(a, b), ctx);
  return { ctx, abertos };
}
const classeReal = carregaFicha().F.classe;

test('abrirFicha(): futuros, índices, moedas e cripto vão para a ficha geral; ações e FIIs para o detalhe delas', async () => {
  const { ctx, abertos } = carregaRankings({ classe: classeReal });
  for (const t of ['WIN', 'WDOF27', 'IBOV', 'USDBRL', 'BTC', 'PETR4', 'HGLG11', 'AAPL']) assert.equal(await ctx.abrirFicha(t), true, t);
  /* ticker fora das bases (ETF americano que não está no universo) também fica no Rankings, não na folha */
  assert.equal(await ctx.abrirFicha('QQQ'), true);
  assert.deepEqual(abertos, [['geral', 'WIN'], ['geral', 'WDOF27'], ['geral', 'IBOV'], ['geral', 'USDBRL'], ['geral', 'BTC'], ['ativo', 'PETR4'], ['fii', 'HGLG11'], ['us', 'AAPL'], ['geral', 'QQQ']]);
  /* veio de Mercado: guarda a origem para o "← Voltar" */
  assert.equal(ctx.st.origem, 'mercado');
});

test('viewFichaOutros(): sub-abas certas em div role=tablist, Voltar e entradas de sempre', () => {
  const { ctx } = carregaRankings({ classe: classeReal, st: { tk: 'WIN', sub: 'div', origem: 'mercado' } });
  const h = ctx.viewFichaOutros('WIN', 'futuro');
  assert.equal(ctx.st.sub, 'visao', 'sub-aba que não existe aqui volta para Visão geral');
  const abas = [...h.matchAll(/data-ap-sub="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(abas, ['visao', 'tec', 'ev', 'ops']);
  assert.match(h, /<div class="ap-subs" role="tablist">/);
  assert.doesNotMatch(h, /<nav\b/);
  assert.match(h, /data-ap-voltar-topo>← Voltar<\/button>/);
  assert.match(h, /data-fa-slot="cab visao"/);
  assert.match(h, /data-fa-ir="term" data-fa-ir-tk="WIN">Gráfico no Terminal/);
  assert.match(h, /data-fa-ir="estudos" data-fa-ir-tk="WIN">Meus estudos/);
  assert.match(h, /Mini Índice \(B3\)/);
  for (const k of ['caixa', 'raiox', 'empresa', 'div']) assert.ok(!h.includes('data-ap-sub="' + k + '"'), k);
  for (const k of ['Histórico 10 anos', 'Relatório PDF', 'Parecer de Graham']) assert.ok(!h.includes(k), k);
  /* índice: Visão geral com cabeçalho, visão integrada e comparar; técnico completo e pesquisa como na ficha antiga */
  ctx.st.tk = 'IBOV'; ctx.st.sub = 'visao';
  const hi = ctx.viewFichaOutros('IBOV', 'indice');
  assert.match(hi, /data-fa-slot="cab visao raiox"/);
  assert.match(hi, /data-fa-ir="tec" data-fa-ir-tk="IBOV">Técnico completo/);
  assert.match(hi, /data-fa-ir="pesq" data-fa-ir-tk="IBOV">Pesquisa com IA/);
  assert.match(hi, /<span class="ap-tag">Índice<\/span>/);
  ctx.st.sub = 'tec';
  assert.match(ctx.viewFichaOutros('IBOV', 'indice'), /data-fa-slot="tec"/);
});

test('prepararBusca949("geral") e corpo(): ficha geral antes de esperar o Screener', () => {
  const a = AP.indexOf('function prepararBusca949'), b = AP.indexOf('w.DiarioAnalisesPlus={');
  const ctx = { st: { rankTipo: 'fiis', fiis: { rows: [] } }, teses: () => [], abrir: (tk) => { ctx.st.tk = tk; }, carregarFiis() {} };
  vm.runInNewContext(AP.slice(a, b), ctx);
  assert.equal(ctx.prepararBusca949('geral', 'WINZ26'), true);
  assert.equal(ctx.st.tk, 'WINZ26'); assert.equal(ctx.st.tab, 'rankpro'); assert.equal(ctx.st.rankTipo, 'acoes');
  assert.equal(ctx.prepararBusca949('geral', '<script>'), false);
  assert.match(AP, /function corpo0\(\)\{\n if\(st\.tk&&st\.tab!=='guia'\)\{/); assert.match(AP, /if\(cl\)return viewFichaOutros\(st\.tk,cl\);/);
});

test('acessibilidade: foco no título ao chegar de outra tela e Esc volta para a origem sem fechar duas coisas', () => {
  assert.match(AP, /if\(st\.origem\)\{const h=r\?\.querySelector\('\.ap-ativo \.ap-hero h2'\);if\(h\)\{h\.setAttribute\('tabindex','-1'\);try\{h\.focus\(\{preventScroll:true\}\)\}catch\{\}\}\}/);
  assert.match(AP, /w\.addEventListener\('keydown',ev=>\{if\(ev\.key!=='Escape'\|\|!st\.tk\|\|!st\.origem\|\|st\.q\)return;/);
  assert.match(AP, /#fa-sheet,\[role="dialog"\],\[aria-modal="true"\],\.cxr-ov,#ap-qportal/);
  assert.match(AP, /\},true\);/);
  /* Esc na folha de reserva continua fechando só a folha */
  assert.match(FICHA, /if\(e\.key==='Escape'&&d\.getElementById\('fa-sheet'\)\)fechar\(\)/);
});

test('estilo: seções do futuro no detalhe (preço justo em uma coluna, aviso âmbar, tema claro) e foco visível', () => {
  assert.match(CSS, /#ap-root \.fa-emb \.fa-justo\{grid-template-columns:minmax\(0,1fr\)\}/);
  assert.match(CSS, /#ap-root \.fa-emb \.fa-mut\.fa-av\{color:#F59E0B\}/);
  assert.match(CSS, /html\[data-v427-tema=claro\] #ap-root \.fa-emb \.fa-mut\.fa-av\{color:#B45309\}/);
  assert.match(CSS, /#ap-root \.ap-ativo \.ap-hero h2:focus-visible\{outline:2px solid #F59E0B/);
  for (const a of ['visao', 'tec', 'ev', 'ops', 'raiox']) assert.ok(CSS.includes('#ap-root .fa-emb[data-fa-aba~="' + a + '"] .fa-sec[data-fa-aba="' + a + '"]'), a);
  /* nada de Supabase nem polling novo na ficha */
  assert.doesNotMatch(FICHA.slice(FICHA.indexOf('function classe('), FICHA.indexOf("const CFG='dt-ficha-posicao-v1267'")), /supabase|setInterval|fetch\(/i);
});
