const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../src/analysis/backtest-preco-justo-v1518.js');
const perto = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);

// Barras mensais 2015-01..2021-12; fator do ajustado a partir de 2021-05 (retorno de 12 meses a partir de maio/2020).
function barras(preco, financeiro, fator = 1, fim = '2021-12') {
  const out = [];
  for (let y = 2015; y <= 2021; y++) for (let m = 1; m <= 12; m++) {
    const t = `${y}-${String(m).padStart(2, '0')}`;
    if (t > fim) continue;
    out.push({ t, c: preco, a: preco * (t >= '2021-05' ? fator : 1), v: financeiro / preco });
  }
  return out;
}
const ex = (o) => ({ luc: 100, dvd: 50, pl: 500, acoes: 10, ...o });
const emp = (a) => ({ n: 'X', s: 'S', a });
const constante = () => ({ 2016: ex(), 2017: ex(), 2018: ex(), 2019: ex() });

test('tetos: valores exatos de Bazin, Bazin dinâmico, novo Bazin e Graham', () => {
  const e = emp({ 2017: ex({ luc: 100, dvd: 50, pl: 500 }), 2018: ex({ luc: 200, dvd: 100, pl: 600 }), 2019: ex({ luc: 100, dvd: 80, pl: 800 }) });
  const t = B.tetos(e, 2020);
  perto(t.bazin, 8 / 0.06);
  perto(t.bazinDinamico, ((5 + 10 + 8) / 3) / 0.06);
  perto(t.proprio, (100 * ((0.8 + 0.5 + 0.5) / 3)) / 10 / 0.07);
  perto(t.graham, Math.sqrt(22.5 * 10 * 80));
});

test('tetos: dados insuficientes ou inválidos viram null', () => {
  assert.equal(B.tetos(emp({ 2019: ex() }), 2020).bazinDinamico, null, 'só 1 ano de DPA');
  assert.equal(B.tetos(emp({ 2018: ex(), 2019: ex() }), 2020).bazinDinamico, null, '2 anos < 3');
  assert.equal(B.tetos(emp({ 2019: ex({ luc: -5 }) }), 2020).graham, null);
  assert.equal(B.tetos(emp({ 2019: ex({ luc: -5 }) }), 2020).proprio, null);
  assert.equal(B.tetos(emp({ 2019: ex({ pl: -1 }) }), 2020).graham, null);
  assert.equal(B.tetos(emp({ 2019: ex({ dvd: undefined }) }), 2020).bazin, null);
  // payout limitado a 100%: dividendo > lucro
  const t = B.tetos(emp({ 2018: ex({ dvd: 300 }), 2019: ex({ dvd: 300 }) }), 2020);
  perto(t.proprio, (100 * 1) / 10 / 0.07);
});

test('sem look-ahead: exercício de Y alterado não muda teto nem carteira de Y', () => {
  const a = constante(), b = constante();
  b[2020] = ex({ luc: 1e9, dvd: 1e9, pl: 1e9 });
  const ta = B.tetos(emp(a), 2020), tb = B.tetos(emp(b), 2020);
  assert.deepEqual(ta, tb);
  const mk = (aa) => ({ exercicios: [2016, 2020], tickers: { AAA3: 'c1', BBB3: 'c2' }, empresas: { c1: emp(aa), c2: emp(constante()) } });
  const precos = { AAA3: barras(50, 30e6), BBB3: barras(60, 30e6), BOVA11: barras(100, 1e9) };
  const r1 = B.simular(mk(a), precos), r2 = B.simular(mk(b), precos);
  const c = (r) => r.metodos.bazin.anos.find((x) => x.ano === 2020).carteira;
  assert.deepEqual(c(r1), c(r2));
});

test('selecionar: top-N com margem > 0 e empate por ticker', () => {
  const s = B.selecionar([{ ticker: 'B', margem: 0.5 }, { ticker: 'A', margem: 0.5 }, { ticker: 'C', margem: 0.9 }, { ticker: 'D', margem: 0 }, { ticker: 'E', margem: -0.2 }, { ticker: 'F', margem: 0.1 }], 3);
  assert.deepEqual(s.map((x) => x.ticker), ['C', 'A', 'B']);
  assert.deepEqual(B.selecionar([{ ticker: 'X', margem: -1 }], 10), []);
});

function cenario(extra = {}) {
  const hist = {
    exercicios: [2016, 2019],
    tickers: { AAA3: 'c1', AAA4: 'c1', BBB3: 'c2', CCC3: 'c3', DDD3: 'c4', ILQ3: 'c5', UNT11: 'c6' },
    empresas: {}
  };
  for (const c of ['c1', 'c2', 'c3', 'c4', 'c5', 'c6']) hist.empresas[c] = emp(constante());
  const precos = {
    AAA3: barras(50, 30e6, 1.2), AAA4: barras(55, 50e6, 1.2), // mesmo CNPJ: fica o de maior volume (AAA4)
    BBB3: barras(60, 30e6, 1.0), CCC3: barras(70, 30e6, 1.0), DDD3: barras(90, 30e6, 1.0), // DDD3: acima do teto (83,33)
    ILQ3: barras(10, 1e6), UNT11: barras(10, 50e6), BOVA11: barras(100, 1e9, 1.1), ...extra
  };
  return { hist, precos };
}

test('simular: units, liquidez, um ticker por CNPJ e retorno pelo adjclose', () => {
  const { hist, precos } = cenario();
  const r = B.simular(hist, precos, { n: 2 });
  const a = r.metodos.bazin.anos.find((x) => x.ano === 2020);
  assert.deepEqual(a.carteira.map((x) => x.ticker), ['AAA4', 'BBB3']);
  assert.ok(!a.carteira.some((x) => ['UNT11', 'ILQ3', 'DDD3'].includes(x.ticker)));
  perto(a.carteira[0].margem, 83.3333 / 55 - 1 + 0, 1e-3);
  perto(a.carteira[0].retorno, 0.2); // ajustado sobe 20%, fechamento não ajustado fica parado
  perto(a.carteira[1].retorno, 0);
  perto(a.retorno, 0.1);
  assert.equal(a.parcial, false);
  assert.equal(a.decisao, '2020-05'); assert.equal(a.saida, '2021-05');
  const u = r.referencia.universo.anos.find((x) => x.ano === 2020);
  assert.equal(u.n, 4, 'AAA4, BBB3, CCC3, DDD3 elegíveis');
  perto(u.retorno, 0.05);
  perto(r.referencia.bova11.anos.find((x) => x.ano === 2020).retorno, 0.1);
  const un = r.universoPorAno.find((x) => x.ano === 2020);
  assert.equal(un.empresasNaoUnit, 5); assert.equal(un.elegiveis, 4);
  // sem filtro de liquidez entra o ILQ3
  const r2 = B.simular(hist, precos, { n: 10, liquidezMin: 0 });
  assert.ok(r2.metodos.bazin.anos.find((x) => x.ano === 2020).carteira.some((x) => x.ticker === 'ILQ3'));
});

test('simular: ano corrente vira parcial e ativo sem cotação até o fim é contado', () => {
  const { hist, precos } = cenario({ BBB3: barras(60, 30e6, 1.0, '2020-09'), BOVA11: barras(100, 1e9, 1.1, '2020-12') });
  precos.AAA4 = barras(55, 50e6, 1.2, '2020-12');
  const r = B.simular(hist, precos, { n: 2 });
  const a = r.metodos.bazin.anos.find((x) => x.ano === 2020);
  assert.equal(a.parcial, true);
  assert.equal(a.saida, '2020-12');
  assert.ok(r.cobertura.semCotacaoAteOFim >= 1, 'BBB3 parou em 2020-09');
  assert.equal(a.carteira.find((x) => x.ticker === 'BBB3').retorno, 0);
});

test('metricas: CAGR, acumulado, desvio, pior ano, queda e anos acima do BOVA11', () => {
  const m = B.metricas([{ ano: 1, retorno: 0.1 }, { ano: 2, retorno: -0.2 }, { ano: 3, retorno: 0.5 }, { ano: 4, retorno: 9, parcial: true }],
    [{ ano: 1, retorno: 0.05 }, { ano: 2, retorno: -0.3 }, { ano: 3, retorno: 0.6 }]);
  perto(m.acumulado, 0.32, 1e-4);
  perto(m.cagr, Math.pow(1.32, 1 / 3) - 1, 1e-4);
  const mu = (0.1 - 0.2 + 0.5) / 3;
  perto(m.desvioPadrao, Math.sqrt(((0.1 - mu) ** 2 + (-0.2 - mu) ** 2 + (0.5 - mu) ** 2) / 2), 1e-4);
  assert.deepEqual(m.piorAno, { ano: 2, retorno: -0.2 });
  perto(m.maiorQueda, -0.2, 1e-4);
  assert.deepEqual(m.acimaBova, { x: 2, y: 3 });
  assert.equal(m.anos, 3);
  assert.deepEqual(m.parcial, { ano: 4, retorno: 9 });
  assert.equal(B.metricas([]).cagr, null);
});

test('html: escapa texto, mostra "x de y" e cobre JSON ausente', () => {
  assert.match(B.html(null), /ainda não foi gerado/);
  assert.match(B.html({ metodos: {} }), /GitHub Actions/);
  const { hist, precos } = cenario();
  const r = B.simular(hist, precos, { n: 2 });
  const json = { versao: 1518, gerado_em: '2026-12-12T10:00:00Z', ...r, advertencias: ['<script>alert(1)</script>', ...r.advertencias] };
  json.metodos.bazin.anos[json.metodos.bazin.anos.length - 1].carteira.push({ ticker: '<img src=x onerror=1>', margem: 0.1, retorno: 0.1 });
  const h = B.html(json);
  assert.ok(!h.includes('<script>alert'));
  assert.ok(!h.includes('<img src=x'));
  assert.ok(h.includes('&lt;script&gt;'));
  assert.match(h, /\d+ de \d+/);
  assert.match(h, /Backtest do preço justo \(\d{4}–\d{4}\)/);
  assert.match(h, /class="bt1518-t"/);
  assert.match(h, /tabular-nums/);
  assert.match(h, /Como ler \/ limitações/);
  assert.match(h, /\+10,0%|\+5,0%/);
});

test('script: barras desfaz desdobramentos posteriores no preço (ações da CVM são da data) e mantém o retorno ajustado', async () => {
  const { barras } = await import('../scripts/backtest-preco-justo.mjs');
  const t0 = Date.UTC(2021, 4, 1) / 1000, t1 = Date.UTC(2021, 5, 1) / 1000, t2 = Date.UTC(2021, 6, 1) / 1000;
  const j = { chart: { result: [{ timestamp: [t0, t1, t2], events: { splits: { x: { date: t1 + 86400 * 10, numerator: 2, denominator: 1 } } },
    indicators: { quote: [{ close: [10, 10, 11], volume: [100, 100, 100] }], adjclose: [{ adjclose: [9, 10, 11] }] } }] } };
  const b = barras(j);
  assert.equal(b[0].t, '2021-05'); assert.equal(b[0].c, 20); assert.equal(b[0].v, 50); assert.equal(b[0].a, 9);
  assert.equal(b[1].c, 10, 'o desdobramento ocorreu dentro de junho: barra de junho já é pós-evento');
  assert.equal(b[2].c, 11);
});
