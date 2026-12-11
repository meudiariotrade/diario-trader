'use strict';
// v1445 — Laboratório de estratégias: régua única sobre os motores que já existem (BT do Terminal + walk-forward técnico).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const Lab = require('../src/analysis/laboratorio-estrategias.js');
const Eng = require('../src/analysis/tecnico-engine.js');
const srcBt = fs.readFileSync('src/navigation/terminal-bloomberg-v1422.js', 'utf8');
const w = {}, doc = { addEventListener() {}, getElementById() { return null }, hidden: false, head: null };
new Function('window', 'document', 'setTimeout', 'setInterval', 'clearInterval', srcBt)(w, doc, () => 0, () => 0, () => 0);
const Bt = w.DiarioTerminalBloomberg;
const DIA = 86400, t0 = Date.UTC(2018, 0, 2) / 1000;

function serie(n, semente = 7) {
  let s = semente, p = 40;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const L = [];
  for (let i = 0; i < n; i++) {
    const o = p;
    p = p * (1 + Math.sin(i / 23) * 0.006 + (rnd() - 0.5) * 0.035);
    L.push([t0 + i * DIA, o, Math.max(o, p) * 1.012, Math.min(o, p) * 0.988, p, 1e6 * (1 + rnd())]);
  }
  return L;
}

test('mercado do ativo define o custo usado por todas as estratégias', () => {
  assert.equal(Lab.mercadoDe('PETR4'), 'BR');
  assert.equal(Lab.mercadoDe('bova11'), 'BR');
  assert.equal(Lab.mercadoDe('NVDA'), 'US');
  assert.equal(Lab.mercadoDe('BTC-USD'), 'CRYPTO');
  assert.equal(Eng.costScenario('BR').roundTripBps, 30);
});

test('limpeza dos candles: preço incoerente sai, dia repetido sai, volume ausente vira 0 e é contado', () => {
  const r = Lab.limpar([[t0, 10, 11, 9, 10.5, 100], [t0, 10, 11, 9, 10.5, 100], [t0 + DIA, 10, 9, 11, 10, 5], [t0 + 2 * DIA, 10, 11, 9, 10.2, null]]);
  assert.equal(r.L.length, 2);
  assert.equal(r.semVolume, 1);
  assert.equal(r.L[1][5], 0);
});

test('motor técnico: sem as opções novas o walk-forward fica igual; com elas devolve janela e operações', () => {
  const L = serie(900);
  const a = Eng.walkForward(L, { market: 'BR', tf: '1d' });
  assert.equal(a.trades, undefined);
  assert.equal(a.janela, undefined);
  assert.equal(a.historyDecisions <= 250, true);
  const b = Eng.walkForward(L, { market: 'BR', tf: '1d', janela: 400, incluirTrades: true });
  assert.ok(b.historyDecisions > 250 && b.historyDecisions <= 400);
  assert.ok(b.janela.de > 0 && b.janela.ate > b.janela.de);
  assert.deepEqual(Object.keys(b.trades).sort(), ['elliott', 'fibonaccing', 'minervini', 'pisani']);
  for (const k of Object.keys(b.trades)) for (const t of b.trades[k]) {
    assert.ok(t.entryBar > t.t, 'entra depois do candle de decisão (sem olhar o futuro)');
    assert.ok(t.entry > 0 && t.exit > 0 && Number.isFinite(t.ret));
  }
});

test('BT do Terminal devolve a lista de operações e expõe o histórico, sem mudar o resto', () => {
  const R = Bt.backtest(serie(400), { tipo: 'SMA', curta: 9, longa: 20 });
  assert.equal(Array.isArray(R.lista), true);
  assert.equal(R.lista.length, R.negocios);
  assert.equal(typeof Bt.historico, 'function');
});

test('setup vira série diária com o custo cobrado uma vez e o mesmo resultado da operação', () => {
  const L = [[t0, 10, 10, 10, 10, 1], [t0 + DIA, 10, 10.6, 10, 10.5, 1], [t0 + 2 * DIA, 10.5, 11, 10.4, 10.8, 1], [t0 + 3 * DIA, 10.8, 11.2, 10.7, 11, 1]];
  const tr = { t: t0 * 1000, entryBar: (t0 + DIA) * 1000, exitBar: (t0 + 3 * DIA) * 1000, direction: 1, entry: 10, exit: 11, r: 1.5, ret: 0.097 };
  const s = Lab.serieSetup(L, [tr], 1, 0.003);
  assert.equal(s.rets.length, 3);
  const eq = s.rets.reduce((e, r) => e * (1 + r), 1);
  assert.ok(Math.abs(eq - (1.05 - 0.003) * (10.8 / 10.5) * (11 / 10.8)) < 1e-12);
  assert.equal(s.ops.length, 1);
  assert.equal(s.ops[0].r, 1.5);
});

test('comparação: 7 estratégias, mesma janela, mesmo corte e mesmo custo; rótulos de validação', () => {
  const L = serie(1300, 11);
  const wf = Eng.walkForward(L, { market: 'BR', tf: '1d', janela: 250, incluirTrades: true });
  const res = Lab.comparar({ L, wf, Bt, custoIdaVolta: 0.003, tk: 'TEST3', market: 'BR' });
  assert.equal(res.erro, undefined);
  assert.deepEqual(res.estrategias.map((e) => e.id), ['bh', 'mm920', 'mm50200', 'pisani', 'minervini', 'fibonaccing', 'elliott']);
  const { de, ate, corte } = res.janela;
  assert.ok(de < corte && corte < ate);
  for (const e of res.estrategias) {
    assert.equal(e.todo.de, de, e.id + ' começa no mesmo pregão');
    assert.equal(e.todo.ate, ate, e.id + ' termina no mesmo pregão');
    assert.ok(e.fora.de > corte, e.id + ': fora da amostra só depois do corte');
    assert.ok(['Referência', 'Exploratório', 'Não comprovado'].includes(e.situacao.rotulo));
    if (e.familia !== 'referencia') assert.ok(Math.abs(e.todo.custos - e.todo.operacoes * 0.003) < 1e-12);
  }
  const bh = res.estrategias[0], i0 = L.findIndex((b) => b[0] === de);
  const esperado = (L[i0][4] / L[i0][1]) * (1 - 0.0015) * (L[L.length - 1][4] / L[i0][4]) - 1;
  assert.ok(Math.abs(bh.todo.total - esperado) < 1e-9, 'comprar e segurar entra na abertura e paga meio custo');
  assert.equal(res.estrategias.find((e) => e.id === 'minervini').situacao.rotulo, 'Não comprovado');
  const html = Lab.htmlResultado(res);
  assert.match(html, /Fora da amostra/);
  assert.match(html, /Fonte: candles diários/);
  assert.match(html, /confiabilidade: exploratória/);
  assert.doesNotMatch(html, /\d\s*R\b|\bR-múltiplo|\(R\)/, 'sem notação R');
});

test('o resumo só descreve o que o código calculou', () => {
  const mk = (id, nome, a, n, nivel) => ({ id, nome, fora: { aoAno: a, operacoes: n }, situacao: { nivel } });
  const res = { estrategias: [mk('bh', 'Comprar e segurar', 0.1, null, 'ref'), mk('mm920', 'Médias 9 × 20', 0.15, 12, 'exp'), mk('pisani', 'Pisani', 0.2, 3, 'nao')] };
  assert.match(Lab.resumo(res), /melhor foi Pisani \(\+20,0% ao ano\), acima de comprar e segurar \(\+10,0%\)\. Ainda não comprovada/);
});

test('ligação: aba Laboratório em Research › Carteiras, script carregado e guardado offline, sem Supabase nem polling', () => {
  const rtq = fs.readFileSync('src/analysis/research-teses-quant.js', 'utf8');
  assert.match(rtq, /\['lab','Laboratório'\]/);
  assert.match(rtq, /sub==='lab'\)\{[\s\S]{0,300}DiarioLaboratorio\?\.html/);
  assert.match(fs.readFileSync('src/index.html', 'utf8'), /src\/analysis\/laboratorio-estrategias\.js\?v=__APP_VERSION__/);
  assert.match(fs.readFileSync('src/service-worker.js', 'utf8'), /"src\/analysis\/laboratorio-estrategias\.js"/);
  assert.match(fs.readFileSync('src/analysis/tecnico-worker.js', 'utf8'), /janela:data\.janela,incluirTrades:data\.incluirTrades===true/);
  const lab = fs.readFileSync('src/analysis/laboratorio-estrategias.js', 'utf8');
  assert.doesNotMatch(lab, /\bfetch\(|setInterval|setTimeout|createClient|XMLHttpRequest|\.from\(['"]/);
});
