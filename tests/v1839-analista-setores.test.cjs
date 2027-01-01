'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const S = require('../src/shared/analista-setores-v1839.js'), A = require('../src/shared/analista-contas-v1833.js'), X = require('../scripts/sensibilidade-ativos.cjs'), pub = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, '../dados-publicos', f), 'utf8'));
const A8 = (f) => Object.fromEntries(Array.from({ length: 8 }, (_, i) => [String(2018 + i), f(i)]));
const perto = (a, b) => Math.abs(a - b) <= 2;

test('banco: calote e resto somam a mudança do lucro, e o normal sai da mediana', () => {
  const g = { g: 'bancos', a: A8((i) => ({ rec: 1000, luc: i === 7 ? 90 : 100, pdd: i === 7 ? 60 : 30, cart: 1000 })), bacen: { calote: 4.2, data: '09/2026' } }, a = S.analisar({ guia: g, cap: 1e9, ke: 15, inflacao: 4, roe: 18 }), o = a.origem_do_lucro;
  assert.ok(perto(o.efeito_calote_mi + o.efeito_resto_mi, -10)); assert.equal(o.efeito_calote_mi, Math.round(-30 * 0.55));
  assert.match(a.repete.frase, /6,0% da carteira em 2025, contra mediana de 3,0%/); assert.match(a.repete.frase, /acima do normal/); assert.match(a.repete.frase, /4,20% da carteira em 09\/2026/); assert.match(a.se_errar.frase, /tira 6% do lucro/);
});
test('seguradora: custo do seguro e resto somam a mudança; sinistro baixo é avisado', () => {
  const g = { g: 'seguros', a: A8((i) => ({ luc: 100 + i, rcs: 1000, dcs: i === 7 ? 700 : 800 })) }, a = S.analisar({ guia: g, cap: 1e9, ke: 15, inflacao: 4, roe: 20 }), o = a.origem_do_lucro;
  assert.equal(o.efeito_custo_do_seguro_mi, 60); assert.ok(perto(o.efeito_custo_do_seguro_mi + o.efeito_resto_mi, 1)); assert.match(a.repete.frase, /sinistro baixo costuma voltar/);
});
test('dados reais: BB, Itaú, Porto, BB Seguridade, JPM e Apple têm conta; moeda certa e sem NaN', () => {
  const b = pub('guia-setor-br.json'), u = pub('guia-setor-eua.json'), s = pub('sec-12m.json'), c = pub('fichas-completas-br.json');
  for (const t of ['BBAS3', 'ITUB4', 'PSSA3', 'BBSE3']) { const f = A.texto(S.analisar({ guia: b.empresas[b.tickers[t]], tri: c.empresas[c.tickers[t]]?.tri, cap: 1e11, ke: 16, inflacao: 4, roe: 20 }), t); assert.match(f, /Lucro de 12 meses|Lucro do ano/, t); assert.doesNotMatch(f, /NaN|undefined|US\$|Infinity/, t); }
  for (const t of ['JPM', 'AAPL', 'XOM', 'PGR']) { const f = A.texto(S.analisar({ us: true, guia: u.tickers[t], sec: s.empresas[t], tri: s.empresas[t]?.tri, cap: 1e12, ke: 9.7, inflacao: 2, roe: 20 }), t); assert.match(f, /US\$/, t); assert.doesNotMatch(f, /NaN|undefined|R\$|Infinity/, t); }
  assert.equal(A.pecas.din(1e9), 'R$ 1,0 bi', 'a moeda volta para real depois da conta dos EUA');
});
test('efeito medido: acha a ligação verdadeira, recusa a falsa e a que só existiu em metade do período', () => {
  let q = 7; const r = () => { q = (q * 16807) % 2147483647; return (q / 2147483647 - 0.5) * 0.06; }, n = 260, m = Array.from({ length: n }, r), x = Array.from({ length: n }, r), y = m.map((v, i) => v + 0.5 * x[i] + r() * 0.5), y2 = m.map((v) => v + r()), y3 = m.map((v, i) => v + (i < n / 2 ? 0.9 * x[i] : 0) + r() * 0.5);
  const v = X.medir(y, m, x); assert.ok(v && Math.abs(v.b - 0.5) < 0.1); assert.equal(X.medir(y2, m, x), null); assert.equal(X.medir(y3, m, x), null);
  assert.equal(X.cabe('SOJA', 'Varejo'), false); assert.equal(X.cabe('BRENT', 'Varejo'), true);
});
test('a frase diz o tamanho, e a falta de ligação também é dita', () => {
  const j = pub('sensibilidade-ativos.json'); assert.match(S.cambio(j, 'PETR4').frase, /alta de 10% em petróleo Brent costumou vir com alta de \d,\d% na ação/); assert.match(S.cambio(j, 'SUZB3').frase, /nenhuma ligação firme/); assert.equal(S.cambio(j, 'NAOEXISTE'), null);
});
test('servidor: EUA recebe só as contas; indicadores seguem os do servidor', async () => {
  const G = await import('../cloudflare/diario-screeners/graham-fundamentos-v1014.mjs');
  const p = G.aplicarFichaAppV1767([{ ticker: 'AAPL', market: 'US', metricas: { pl: 30 } }], [{ ticker: 'AAPL', mercado: 'US', indicadores: { preco_lucro: 1 }, analista: { fonte: 'x', origem_do_lucro: 'Lucro', cambio: 'y', outro: 'z' } }])[0];
  assert.deepEqual(p.metricas, { pl: 30 }); assert.deepEqual(p.contas_de_analista, { fonte: 'x', origem_do_lucro: 'Lucro', cambio: 'y' });
});
