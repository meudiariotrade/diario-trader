const test = require('node:test');
const assert = require('node:assert/strict');

const memStore = new Map();
global.localStorage = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => { memStore.set(k, String(v)); },
  removeItem: (k) => { memStore.delete(k); },
  clear: () => { memStore.clear(); },
};
global.location = { hostname: 'localhost', search: '' };
require('../src/shared/sessoes-mercado.js');
const T = require('../src/analysis/research-teses-quant.js');
const engine = require('../src/analysis/tecnico-engine.js');

const set = (k, v) => localStorage.setItem(k, JSON.stringify(v));
function base() {
  localStorage.clear();
  T.setPatrimonio('total', 100000);
  set('diario-carteira-mensal-v1122', { posicoes: [{ ticker: 'ITUB4', setor: 'Bancos' }, { ticker: 'BBAS3', setor: 'Bancos' }, { ticker: 'WEGE3', setor: 'Indústria' }, { ticker: 'VALE3', setor: '—' }] });
  set('diario-carteira-us-v1149', { posicoes: [{ ticker: 'MSFT', setor: 'Technology' }] });
  set('diario-carteira-etfs-v1149', { posicoes: [{ ticker: 'IVVB11', pesoPct: 60 }, { ticker: 'GOLD11', pesoPct: 40 }] });
  set('diario-carteira-fiis-v1149', { posicoes: [{ ticker: 'HGLG11' }] });
  set('diario-teses-auto-tec-v1083', [{ id: 't1', ticker: 'PETR4', market: 'BR', setor: 'Petróleo', status: 'ativa', criadaEm: '2026-12-01', originais: { entrada: 40, stop: 38 } }]);
}

test('v1298: exposição por país e setor soma 100% e separa caixa de Swing', () => {
  base();
  const d = T.divisaoPatrimonio();
  const e = T.exposicaoPatrimonio(d.valores);
  assert.equal(e.total, 100000);
  const soma = (L) => Math.round(L.reduce((s, x) => s + x.valor, 0));
  assert.equal(soma(e.paises), 100000);
  assert.equal(soma(e.setores), 100000);
  const pais = Object.fromEntries(e.paises.map((x) => [x.nome, x.pct]));
  // EUA = Ações EUA 15% + IVVB11 60% de 10% = 6%; Global = ouro 4%
  assert.equal(pais.EUA, 21);
  assert.equal(pais.Global, 4);
  const setor = Object.fromEntries(e.setores.map((x) => [x.nome, x.valor]));
  assert.equal(setor.Bancos, 12500, '2 de 4 posições iguais em R$ 25 mil');
  assert.equal(setor['Setor não informado'], 6250, 'Setor "—" não vira nome de setor');
  assert.equal(setor['Imobiliário (FIIs)'], 15000);
  assert.ok(setor['Petróleo'] > 0 && setor['Caixa de Swing Trade'] > 0, 'Swing: operação + caixa');
  assert.equal(Math.round(setor['Petróleo'] + setor['Caixa de Swing Trade']), 10000);
  assert.equal(e.maiorSetor.pct, 15, 'Renda fixa (20%) e caixa não contam como setor de risco');
  assert.ok(['Imobiliário (FIIs)', 'Technology'].includes(e.maiorSetor.nome));
  assert.equal(e.concentrado, false);
});

test('v1298: rebalanceamento acusa desvio ≥ 5 p.p. e direciona o aporte para quem está abaixo', () => {
  base();
  T.setPatrimonio('aporteMensal', 2000);
  const pt = T.getPatrimonio();
  const atuais = { ...T.divisaoPatrimonio(pt).valores, mensal: 40000 }; // Ações BR subiu
  const r = T.sugerirRebalanceamento(pt, atuais);
  assert.equal(r.total, 115000);
  assert.equal(r.precisa, true);
  assert.deepEqual(r.fora.map((x) => x.k), ['mensal']);
  const m = r.fora[0];
  assert.equal(m.atualPct, 34.8);
  assert.equal(m.desvioPp, 9.8);
  assert.equal(m.ajuste, -11250);
  assert.ok(r.aporte.length > 0 && r.aporte[0].valor > 0);
  assert.equal(Math.round(r.aporte.reduce((s, x) => s + x.valor, 0)), 2000);
  assert.equal(r.mesesParaCorrigir, Math.ceil(11250 / 2000));
  const ok = T.sugerirRebalanceamento(pt, T.divisaoPatrimonio(pt).valores);
  assert.equal(ok.precisa, false);
});

test('v1298: dinheiro parado = caixa de Swing e Opções rendendo CDI líquido de IR de 22,5%', () => {
  base();
  const dp = T.dinheiroParado(15);
  assert.equal(dp.capital, 15000);
  assert.ok(dp.swing < 10000, 'A operação de PETR4 usa parte do caixa do Swing');
  assert.equal(dp.opcoes, 5000);
  assert.equal(dp.taxaLiquida, 11.63);
  assert.equal(dp.rendimentoAno, Math.round(dp.parado * 0.1163 * 100) / 100);
  assert.ok(dp.rendimentoMes > 0 && dp.rendimentoMes < dp.rendimentoAno / 11);
});

test('v1298: Visão Geral mostra exposição, rebalanceamento e dinheiro parado só com a divisão fechando 100%', () => {
  base();
  const h = T.renderPatrimonioGeral();
  assert.match(h, /Exposição do patrimônio/);
  assert.match(h, /aria-label="Exposição por país"/);
  assert.match(h, /Rebalanceamento/);
  assert.match(h, /Dinheiro parado em Swing e Opções/);
  assert.match(h, /IR de 22,5%/);
  T.setPatrimonio('alocacao.rf', 30); // soma 110%
  assert.doesNotMatch(T.renderPatrimonioGeral(), /Exposição do patrimônio/);
});

test('v1298: VWAP de 20 sessões e ancorada no último pivô (motor técnico)', () => {
  const c = [];
  let p = 100;
  for (let i = 0; i < 120; i++) { p *= 1 + Math.sin(i / 6) * 0.012 + 0.002; c.push({ t: Date.UTC(2026, 0, 1) + i * 864e5, o: p * 0.995, h: p * 1.01, l: p * 0.99, c: p, v: 1e6 + i * 1e3 }); }
  const api = engine.DiarioTecnico || engine;
  const v = api.vwapInfo(c, 1);
  // VWAP de 20 sessões confere com a conta direta
  let pv = 0, vv = 0;
  for (const b of c.slice(-20)) { pv += ((b.h + b.l + b.c) / 3) * b.v; vv += b.v; }
  assert.equal(v.vwap20, Math.round((pv / vv) * 100) / 100);
  assert.equal(v.ancora.tipo, 'fundo', 'Compra ancora no último fundo');
  assert.equal(api.vwapInfo(c, -1).ancora.tipo, 'topo', 'Venda ancora no último topo');
  assert.ok(v.ancorada > 0);
  assert.match(v.resumo, /VWAP ancorada no último fundo \([+−]\d+,\d{2}%\)/);
  assert.equal(api.vwapInfo(c.slice(0, 10), 1), null, 'Poucos candles: sem VWAP');
});
