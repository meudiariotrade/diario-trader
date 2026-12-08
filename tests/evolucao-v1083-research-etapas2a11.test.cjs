const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

// Mock minimal localStorage para testes determinísticos em Node
const memStore = new Map();
global.localStorage = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => { memStore.set(k, String(v)); },
  removeItem: (k) => { memStore.delete(k); },
  clear: () => { memStore.clear(); },
};

const bib = require('../src/analysis/estrategias-biblioteca.js');
const teses = require('../src/analysis/research-teses-quant.js');

test('v1083 Etapa 2: Biblioteca de Estratégias cobre todas as 13 estratégias com mapa mental, 5 slides, gráfico SVG e exportação Markdown', () => {
  const lista = bib.list();
  assert.equal(lista.length, 14);
  for (const id of ['fibo', 'pisani', 'minervini', 'dupla', 'afastamento', 'squeeze', 'protecao', 'oneil', 'pocket', 'stormer', 'stormer-trap', 'lemos', 'pring', 'tchacabum']) {
    const st = bib.get(id);
    assert.equal(st.id, id);
    assert.ok(st.identificacao.length >= 2);
    assert.ok(st.entrada.length >= 1);
    assert.ok(st.gestao.length >= 3);
    assert.ok(st.erros.length >= 2);
    assert.equal(bib.slidesOf(st).length, 5);
    assert.match(bib.mindMapSvg(st), /<svg[\s\S]*<\/svg>/);
    assert.match(bib.exampleChartSvg(st.diagrama), /<svg[\s\S]*<\/svg>/);
    assert.match(bib.exportMarkdown(st), /^# /);
  }
});

test('v1083 Etapas 3, 6 e 9: cria tese técnica confirmada deduplicada, registra descartado na Memória e aplica stop-first no Forward Test', () => {
  localStorage.clear();
  const confirmado = {
    ticker: 'PETR4', market: 'BR',
    buy: {
      valid: true, eligible: true, closedValidated: true, barCount: 400, score: 8.4, price: 40.0,
      flags: [], metrics: { obvConfirmed: true, obvSignal: 'OBV ROMPIDO (MACRO)', mtf: true, rvol: 1.6 },
      fib: { zone: true, cluster: true }, pisani: { breakout: true }, turn: { confirmed: true },
      structure: { dow: { trend: 'alta' } },
      plan: { entry: 40.0, stop: 38.0, target1: 43.0, target2a: 44.5, targetFinal: 46.0, rr: 2.25 },
      sparkline: [38, 39, 40],
    },
    sell: { valid: false },
  };
  const descartado = {
    ticker: 'MGLU3', market: 'BR',
    buy: {
      valid: true, eligible: false, closedValidated: true, barCount: 400, score: 6.4, price: 10.0,
      flags: ['Sem Volume'], radars: { falsoRompimento: true },
      plan: { entry: 10.2, stop: 9.5, target1: 11.0, rr: 1.1 },
    },
    sell: { valid: false },
  };

  const r1 = teses.syncFromTechnicalScan([confirmado, descartado], { market: 'BR', tf: '1d' });
  assert.equal(r1.criadas, 1);
  assert.equal(r1.memoria, 1);

  // Deduplicação: rodar novamente não duplica a tese ativa
  const r2 = teses.syncFromTechnicalScan([confirmado], { market: 'BR', tf: '1d' });
  assert.equal(r2.criadas, 0);

  // Conflito no mesmo candle (stop e alvo atingidos juntos): regra stop-first DEVE prevalecer
  teses.monitorWithQuote('PETR4', { o: 40.2, h: 45.0, l: 37.5, c: 44.0 });
  const fw = teses.calcularMetricasForward();
  assert.equal(fw.total, 1);
  assert.equal(fw.encerradas, 1);
  assert.ok(fw.totalR < 0, 'Conflito stop+alvo no mesmo candle deve fechar no stop (conservador)');
  assert.ok(fw.maxDrawdownR > 0);
});

test('v1083 Etapa 4: tese fundamentalista exige qualidade + margem >= 15% e detecta deterioração', () => {
  localStorage.clear();
  const rows = [
    { ticker: 'WEGE3', empresa: 'WEG', setor: 'Bens Industriais', preco: 40, justo: 52, nota: 82, roe: 26, pl: 24, pvp: 6.5, dy: 2.0, dl_ebitda: 0.2 },
    { ticker: 'TRAP3', empresa: 'Value Trap', setor: 'Varejo', preco: 5, justo: 9, nota: 75, roe: 4, pl: 3.5, dl_ebitda: 4.8 },
    { ticker: 'CARA3', empresa: 'Cara Demais', setor: 'Tech', preco: 100, justo: 105, nota: 85, roe: 22, pl: 20, dl_ebitda: 0.5 },
  ];
  const r = teses.syncFromFundamentalRows(rows, { market: 'BR' });
  assert.equal(r.criadas, 1, 'Somente WEGE3 atende qualidade + margem >= 15%');

  // Simula deterioração trimestral de WEGE3
  const det = teses.syncFromFundamentalRows([{ ticker: 'WEGE3', preco: 35, justo: 38, nota: 50, roe: 4.5, pl: 18, dl_ebitda: 5.0 }], { market: 'BR' });
  assert.equal(det.deterioradas, 1);
});

test('v1083 Etapas 5, 7 e 8: Dupla Confluência classifica 4 grupos, Ranking e 3 Carteiras Virtuais isoladas', () => {
  localStorage.clear();
  const fundRows = [
    { ticker: 'ITUB4', preco: 32, justo: 42, nota: 80, roe: 21 },
    { ticker: 'BBAS3', preco: 26, justo: 36, nota: 78, roe: 20 },
  ];
  const tecRows = [
    { ticker: 'ITUB4', market: 'BR', buy: { valid: true, eligible: true, score: 8.5, price: 32, plan: { entry: 32.5, stop: 30.5, target1: 35.5, target2a: 37.0, rr: 2.25 } } },
    { ticker: 'PRIO3', market: 'BR', buy: { valid: true, eligible: true, score: 7.9, price: 45, plan: { entry: 45.2, stop: 43.0, target1: 48.5, target2a: 50.0, rr: 2.1 } } },
  ];
  const dc = teses.classificarDuplaConfluencia(fundRows, tecRows);
  assert.equal(dc.dupla_confirmada.length, 1);
  assert.equal(dc.dupla_confirmada[0].ticker, 'ITUB4');
  assert.equal(dc.fund_aguardando.length, 1);
  assert.equal(dc.fund_aguardando[0].ticker, 'BBAS3');
  assert.equal(dc.apenas_tecnica.length, 1);
  assert.equal(dc.apenas_tecnica[0].ticker, 'PRIO3');

  const rk = teses.rankingEstrategias();
  assert.ok(rk.length >= 8);
  const carts = teses.carteirasVirtuais();
  assert.equal(carts.length, 3);
  assert.ok(carts.every((c) => c.isolada === true && c.capitalInicial === 100000));
});

test('v1083 Etapa 11: integração em index.html, service-worker.js, analises-plus.js, tecnico-ui.js e analises.css', () => {
  const html = fs.readFileSync('src/index.html', 'utf8');
  const sw = fs.readFileSync('src/service-worker.js', 'utf8');
  const plus = fs.readFileSync('src/analysis/analises-plus.js', 'utf8');
  const ui = fs.readFileSync('src/analysis/tecnico-ui.js', 'utf8');
  const css = fs.readFileSync('analises.css', 'utf8');

  assert.match(html, /estrategias-biblioteca\.js\?v=__APP_VERSION__/);
  assert.match(html, /research-teses-quant\.js\?v=__APP_VERSION__/);
  assert.match(sw, /"estrategias-biblioteca\.js","research-teses-quant\.js"/);
  assert.match(plus, /DiarioResearchTeses\?\.renderCentralTeses/);
  assert.match(ui, /data-eb-open=/);
  assert.match(ui, /DiarioResearchTeses\?\.syncFromTechnicalScan/);
  assert.match(css, /\.eb-dialog/);
  assert.match(css, /\.rtq-shell/);
});
