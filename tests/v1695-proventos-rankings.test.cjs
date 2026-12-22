'use strict';
/* v1695 — Agenda de proventos, rankings de lucro e teste da carteira em vários anos. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const imp = (f) => import('file://' + path.resolve(f)), ler = (f) => fs.readFileSync(f, 'utf8'), P = require('../src/market/proventos-v1695.js');

test('Proventos: confirmado casa a classe da ação e soma parcelas iguais; o que já foi pago sai', async () => {
  const { confirmados } = await imp('scripts/atualizar-proventos-b3.mjs'), f = { tickers: { AAAA3: 'c', AAAA4: 'c' }, empresas: { c: { prov: [{ tipo: 'JCP', cl: '4', com: '2026-12-21', pag: '2027-02-22', v: 0.5 }, { tipo: 'JCP', cl: '4', com: '2026-12-21', pag: '2027-02-22', v: 0.25 }, { tipo: 'Dividendo', cl: '3', com: '2026-01-02', pag: '2026-02-02', v: 1 }] } } };
  assert.deepEqual(confirmados(f, '2026-12-22'), [{ tk: 'AAAA4', tipo: 'JCP', com: '2026-12-21', pag: '2027-02-22', v: 0.75 }]);
});
test('Proventos: só estima o mês que se repetiu em 3 dos últimos 4 anos, com a data com um pregão antes do ex', async () => {
  const { projetar, dataComDoEx } = await imp('scripts/atualizar-proventos-b3.mjs'); assert.equal(dataComDoEx('2026-12-21'), '2026-12-18');
  const p = projetar([['2023-04-20', 1], ['2024-04-23', 1], ['2025-04-24', 1.2], ['2026-04-23', 1.5], ['2025-05-10', 9]], '2026-12-22'); assert.equal(p.length, 1); assert.deepEqual([p[0].de, p[0].ate, p[0].anos, p[0].ult], ['2027-04-19', '2027-04-23', 4, 1.5]);
});
test('Proventos: a receber conta quem tinha a ação na data com', () => {
  const d = { confirmados: [{ tk: 'AAAA4', tipo: 'JCP', com: '2026-12-01', pag: '2027-01-05', v: 1 }, { tk: 'BBBB3', tipo: 'JCP', com: '2026-12-01', pag: '2027-01-05', v: 1 }], projetados: [{ tk: 'AAAA4', de: '2027-01-10', ate: '2027-01-12', ult: 1, anos: 3, de_anos: 4 }] }, pos = (tk, dia) => (tk === 'AAAA4' && dia === '2026-12-01' ? 100 : 0);
  assert.deepEqual(P.linhas(d, { aba: 'pag', meus: true, hj: '2026-12-22', posicao: pos }).map((x) => [x.tk, x.q]), [['AAAA4', 100]]); assert.equal(P.linhas(d, { aba: 'com', hj: '2026-12-22', posicao: () => 0 })[0].est, true);
});
test('Imposto do JCP: 17,5% desde 2026 em todas as telas', () => {
  for (const f of ['src/market/proventos-v1695.js', 'src/shared/fichas-completas-v1633.js', 'src/portfolio/proventos-hoje-v1674.js']) { assert.match(ler(f), /JCP tem 17,5% de/); assert.doesNotMatch(ler(f), /JCP tem 15%/); }
});

const { serie, meses } = (() => { const meses = []; for (let a = 2019; a <= 2023; a++) for (let m = 1; m <= 12; m++) meses.push(`${a}-${String(m).padStart(2, '0')}`); return { meses, serie: (f) => ({ b: meses.map((t, i) => ({ t, y: f(i), a: f(i), v: 1e8, f: 1 })) }) }; })();
test('Teste da carteira: o balanço só vale a partir de abril do ano seguinte e o desdobramento não distorce o P/L', async () => {
  const { linhaNoMes, correlacao, cdiPorMes } = await imp('scripts/backtest-nota-carteira.mjs'), a = (luc) => ({ luc, pl: 1000, rec: 1000, acoes: 100, dvd: 10, ebit: 100, da: 10, div: 0, cx: 0, fco: 90, capex: 10 }), emp = { n: 'X', s: 'Comércio', a: { 2020: a(100), 2021: a(200) } };
  const m = new Map(serie(() => 10).b.map((b) => [b.t, b])); assert.equal(linhaNoMes('X', emp, { m }, '2022-03').pl, 10); assert.equal(linhaNoMes('X', emp, { m }, '2022-04').pl, 5);
  /* Desdobramento 2:1 em maio de 2022: preço ajustado 5, fator 2 antes. O valor de mercado de dezembro continua 1.000. */
  const s = new Map(meses.map((t) => [t, { t, y: 5, a: 5, v: 1e8, f: t < '2022-05' ? 2 : 1 }])); assert.equal(linhaNoMes('X', emp, { m: s }, '2022-06').pl, 5);
  assert.equal(correlacao([1, 2, 3], [10, 20, 30]), 1); assert.ok(Math.abs(cdiPorMes([[0, 12]])('2022-01') - (1.12 ** (1 / 12) - 1)) < 1e-9);
});
test('Teste da carteira: a tela diz de quem ganhou e de quem perdeu, com o limite de amostra', () => {
  global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; const T = require('../src/analysis/research-teses-quant.js'), h = T.renderTesteCarteira(JSON.parse(ler('dados-publicos/backtest-carteira.json')));
  assert.match(h, /TESTE EM VÁRIOS ANOS/); assert.match(h, /(ganhou|perdeu) do Ibovespa e/); assert.match(h, /saíram da bolsa/);
});
test('Rankings novos e aba no lugar', () => {
  const s = ler('src/analysis/analises-plus.js'); assert.match(s, /'anosLucro','Sempre com lucro'/); assert.match(s, /'cresc5','Crescimento em 5 anos'/); assert.match(s, /Nunca deu prejuízo/); assert.match(ler('src/navigation/mesa-tv-v1244.js'), /'prov', '💰 Proventos'/);
  for (const f of ['src/index.html', 'src/service-worker.js', 'index.html', 'sw.js']) assert.ok(ler(f).includes('proventos-v1695.js'), f);
});
