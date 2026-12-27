'use strict';
/* v1704 — Nota do Brasil com pilares de peso igual e preço justo das ações dos EUA. */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const I = require('../src/analysis/screeners-inteligencia.js'), J = require('../src/shared/preco-justo-eua-v1704.js'), F = require('../src/shared/dados-certificados-v1699.js'), P = require('../scripts/screeners-publicos-v897.cjs'), X = require('./fixtures/v1702-eua.json');
const linha = { ...require('./fixtures/ficha-completa-v1754.json'), ticker: 'XPTO3', setor: 'Bens Industriais', roe: 18, roic: 15, margem_liquida: 10, pl: 8, ev_ebitda: 6, conversao_caixa: 1.1, volatilidade_12m: 30, dividend_yield: 7, momentum_12_1: 10 };
const nota = (o) => I.diagnostics('BR', { ...linha, ...o }).modelScore;

test('nota: oito pilares (v1754) que somam 100, e quem oscila menos ou gera mais caixa pontua mais', () => {
  assert.equal(I.weights.BR.length, 8); assert.equal(I.weights.BR.reduce((t, g) => t + g.weight, 0), 100); assert.equal(I.financeWeights.BR.reduce((t, g) => t + g.weight, 0), 100);
  assert.ok(nota({ volatilidade_12m: 20 }) > nota({}) && nota({}) > nota({ volatilidade_12m: 60 })); assert.ok(nota({ conversao_caixa: 1.4 }) > nota({ conversao_caixa: 0.3 }));
});
test('nota: prejuízo vale zero em preço e caixa; antes a linha sem P/L escapava da punição', () => {
  const d = I.diagnostics('BR', { ...linha, roe: -5, margem_liquida: -3, pl: null, conversao_caixa: null }), g = (id) => d.parts.find((p) => p.id === id);
  assert.equal(g('caixa').score, 0); assert.ok(g('valuation').score < I.diagnostics('BR', linha).parts.find((p) => p.id === 'valuation').score); assert.equal(d.coverage, 100, 'não é falta de dado');
});
test('nota: sem oscilação ou caixa os outros dividem o peso, e a soma das partes é a nota; sem lucro nem preço não há nota', () => {
  const d = I.diagnostics('BR', { ...linha, volatilidade_12m: null, conversao_caixa: null }); assert.ok(d.modelScore > 0); assert.ok(Math.abs(d.parts.reduce((t, p) => t + (p.points || 0), 0) - d.modelScore) < 0.05);
  assert.equal(nota({ momentum_12_1: null }), null); assert.equal(I.diagnostics('US', { ticker: 'AAPL', roe: 30 }).modelScore, null);
});
test('oscilação de 12 meses: ignora o mês em aberto e pede 9 retornos', () => {
  const ts = Array.from({ length: 14 }, (_, i) => Date.UTC(2025, 10 + i, 15) / 1000), v = ts.map((_, i) => 100 * (i % 2 ? 1.1 : 1));
  const a = P.volatilidadeDeMeses(ts, v, '2026-12-23'); assert.ok(a > 30 && a < 40, String(a)); const w = [...v]; w[13] = 900; assert.equal(P.volatilidadeDeMeses(ts, w, '2026-12-23'), a); assert.equal(P.volatilidadeDeMeses(ts.slice(0, 8), v, '2026-12-23'), null);
});

const ficha = { ate: '2026-09-30', moeda: 'USD', sic: 3571, fin: false, acoes: 100, rec: 1000, fco: 220, capex: 20, anos: [2022, 2023, 2024, 2025].map((a, i) => ({ a, rec: 800 + i * 50, fcl: (800 + i * 50) * 0.2 })) };
const c = (o = {}, p = {}) => J.calcular({ ...ficha, ...o }, { preco: 30, us10y: 4.5, ...p });
test('EUA: conta refeita à mão, cenários em ordem e crescimento embutido volta ao preço', () => {
  const v = c(), g = v.g / 100, k = 0.09; let f = 200, s = 0; for (let i = 1; i <= 10; i++) { f *= 1 + (i <= 5 ? g : g + (0.025 - g) * (i - 5) / 5); s += f / (1 + k) ** i; } s += f * 1.025 / (k - 0.025) / (1 + k) ** 10;
  assert.ok(Math.abs(v.justo - s / 100) < 0.02, v.justo + ' ' + s / 100); assert.equal(v.ke, 9); assert.ok(v.pess < v.justo && v.justo < v.otim); assert.ok(Math.abs(J.descontar(v.base, v.embute, v.ke) / 100 - 30) < 0.02);
  assert.ok(c({}, { us10y: 6 }).justo < v.justo, 'juro maior, preço justo menor');
});
test('EUA: remuneração em ações é custo e crescimento tem teto', () => {
  assert.ok(c({ sbc: 50 }).justo < c().justo); assert.equal(c({ anos: ficha.anos.map((a, i) => ({ a: a.a, rec: 100 * 3 ** i, fcl: 20 * 3 ** i })) }).g, J.PREMISSAS.tetoCresc);
});
test('EUA: sem base não há número, há motivo', () => {
  for (const [o, p, re] of [[{ fco: 5 }, {}, /negativo/], [{ sic: 6798 }, {}, /REIT/], [{ anos: ficha.anos.slice(0, 2) }, {}, /3 anos/], [{}, { us10y: null }, /juro/], [{ moeda: 'CAD' }, {}, /moeda/], [{ sic: 6211 }, {}, /clientes/], [{ acoes: null }, {}, /ações/], [{}, { preco: 0.5 }, /faixa/]]) { const v = c(o, p); assert.equal(v.justo, null, String(re)); assert.match(v.motivo, re); assert.match(J.explica(v), re); }
});
test('EUA: dados reais. Apple por caixa, JPMorgan por patrimônio', () => {
  const f = (t) => F.fichaUS(t, X.contas[t]), a = J.calcular(f('AAPL'), { preco: X.linhas.AAPL.preco_referencia, us10y: 4.2 }), j = J.calcular(f('JPM'), { preco: X.linhas.JPM.preco_referencia, us10y: 4.2 });
  assert.equal(a.metodo, 'Caixa descontado'); assert.ok(a.sbc > 1e10); assert.ok(a.justo > 50 && a.justo < X.linhas.AAPL.preco_referencia); assert.equal(j.metodo, 'P/VP justificado'); assert.ok(Math.abs(j.pvpJusto - (j.roe - 3) / (j.ke - 3)) < 0.02);
  assert.equal(F.limparFicha(f('AAPL')).sbc, X.contas.AAPL.sbc);
  for (const p of ['src/index.html', 'src/service-worker.js']) assert.match(fs.readFileSync(p, 'utf8'), /preco-justo-eua-v1704/);
});
test('calculadora DCF dos EUA mostra o resultado: a caixa de saída tem a classe que a conta procura', () => {
  const s = fs.readFileSync('src/analysis/analises-plus.js', 'utf8'), i = s.indexOf('data-calc="dcfus"'); assert.ok(i > 0); assert.match(s.slice(i, i + 2500), /class="ap-res"/); assert.doesNotMatch(s, /ap-calc-out/);
});

const V = require('../scripts/cvm-12m.cjs'), per = (ini, fim, luc, lucc, lucm, cont, desc) => ({ ini, fim, luc, lucc, lucm, cont, desc });
const D = (l, c, m, k, x) => ({ atual: per('2025-01-01', '2025-12-31', l, c, m, k, x), anterior: per('2024-01-01', '2024-12-31', 1, 1, 0) }), T = (h, a) => ({ g: 'con', atual: per('2026-01-01', '2026-09-30', ...h), anterior: per('2025-01-01', '2025-09-30', ...a) });
test('CVM: controlador zerado sai pela diferença (Grupo Mateus, valores reais em mil)', () => {
  const x = V.fechaPartes(T([755290e3, 0, -6461e3], [1514341e3, 0, 5686e3])); assert.equal(x.atual.lucc, 761751e3); assert.equal(x.anterior.lucc, 1508655e3);
  assert.equal(V.fechaPartes(T([282726e3, 0, 0], [1509712e3, 0, 0])).atual.lucc, undefined, 'Klabin não abriu: continua sem número');
});
test('CVM: total digitado errado perde para a soma das partes, confirmada pelos trimestres (Tenda)', () => {
  const i = V.fechaPartes(T([624602e3, 419782e3, -15150e3], [387971e3, 401036e3, -13065e3])), d = V.fechaPartes(D(484431e3, 505670e3, -21239e3)), o = V.outraSoma(i, d); assert.deepEqual(o, { luc: 501092e3, lucc: 524416e3 });
  const tri = [52334, 174217, 178081, 96460].map((l, k) => ({ t: ['2026-09-30', '2026-06-30', '2026-03-31', '2025-12-31'][k], rec: 1e9, luc: l * 1e3, pl: 1e9 })), f = (t) => F.fichaBR('TEND3', { cvm12: { ate: '2026-09-30', form: 'ITR', g: 'con', luc: 721062e3, lucc: 721062e3, pl: 1e9, alt: o }, completa: { tri: t } }, { hoje: '2026-12-23' });
  assert.equal(f(tri).lucc, 524416e3); assert.equal(f(tri.map((q) => ({ ...q, luc: q.luc * 1.44 }))).lucc, 721062e3, 'trimestres não confirmam: não troca');
});
test('CVM: parte vendida volta ao controlador só quando o balanço original prova (Eneva)', () => {
  const mk = () => V.fechaPartes(T([1246633e3, 864517e3, 369826e3, 1234343e3, 12290e3], [1499504e3, 1053254e3, 398923e3, 1452177e3, 47327e3])), vo = (l) => ({ atual: { ini: '2025-01-01', fim: '2025-09-30', lucc: l } });
  const a = mk(); assert.equal(V.descontinuada(a, vo(1100581e3)), true); assert.equal(a.atual.lucc, 876807e3); assert.equal(a.anterior.lucc, 1100581e3); const b = mk(); assert.equal(V.descontinuada(b, vo(1053254e3)), false); assert.equal(b.atual.lucc, 864517e3, 'sem prova, diferença menor que 1% fica como antes'); assert.equal(b.anterior.lucc, undefined);
});
test('terceira fonte atrasada não vota, e duas fontes que concordam entram marcadas como secundárias', async () => {
  const M = await import('../scripts/conferencia-geral.mjs'), tri = [{ pl: 3354.3 }, { pl: 3151.3 }, { pl: 3024.4 }, { pl: 2332.8 }]; assert.equal(M.atrasada({ tri }, 3023.6), true); assert.equal(M.atrasada({ tri }, 3350), false); assert.equal(M.atrasada({ tri }, 2900), false);
  const n = F.aplicarUS(X.linhas.AAPL, null, F.fichaUS('AAPL', { ...X.contas.AAPL, cf: { lucc: 'sozinho' } }), { hoje: '2026-12-23' }); assert.equal(n.pl, X.linhas.AAPL.pl); assert.ok(n.fiscal.sec.includes('pl')); assert.ok(!n.fiscal.sec.includes('pvp'));
});
test('EUA: PEG do app usa o lucro de 4 exercícios da SEC', () => {
  const ap = (luc) => F.aplicarUS(X.linhas.AAPL, null, F.fichaUS('AAPL', { ...X.contas.AAPL, anos: Object.fromEntries(luc.map((l, i) => [2023 + i, { rec: 1e11, luc: l, fco: 1, capex: 0 }])) }), { hoje: '2026-12-23' });
  const n = ap([100, 110, 121, 133.1]); assert.ok(Math.abs(n.peg_ratio - n.pl / 10) < 0.02); assert.ok(!(n.fiscal.sec || []).includes('peg_ratio'));
  for (const [l, re] of [[[100, 90, 95, 99], /não cresceu/], [[100, -5, 90, 130], /Prejuízo/], [[10, 40, 90, 130], /50%/]]) { const q = ap(l); assert.equal(q.peg_ratio, null); assert.match(q.fiscal.mot.peg_ratio, re); }
  assert.equal(ap([100, 110]).peg_ratio, X.linhas.AAPL.peg_ratio, 'sem 4 exercícios fica o da coleta');
});
test('tema claro: painel do motor no Técnico não usa as cores do escuro', () => { const s = fs.readFileSync('src/analysis/motor-vivo-v1600.js', 'utf8'); assert.match(s, /data-v427-tema=claro\] \.mv16\{[^}]*--mv-up:#0b7a53/); assert.doesNotMatch(s, /\.mv16[^{]*\{[^}]*color:#4ade80/); });
test('carteira que ainda não estreou refaz a escolha quando a regra muda; a que já foi medida, não', async () => {
  const M = await import('../scripts/carteiras-modelo.mjs'), v = { pend: { regras: 'C0' }, hist: [], pos: [] }; assert.equal(M.naoEstreou(v), true); assert.equal(M.naoEstreou({ ...v, hist: [['2026-12-23', 100, 100, 100, 100]] }), false); assert.equal(M.naoEstreou(null), false);
});
test('fonte atrasada um pregão: a escolha de hoje não entra pelo fechamento de ontem', async () => {
  const M = await import('../scripts/carteiras-modelo.mjs'), C = require('../src/shared/carteiras-modelo-v1703.js'), T = Array.from({ length: 12 }, (_, i) => 'A' + String.fromCharCode(65 + i) + 'AA3'), rows = T.map((t, i) => ({ ticker: t, setor: 'S' + i % 6, preco_referencia: 10, liquidez_diaria_brl: 1e8, fiscal: { ate: '2026-09-30' }, pl: 8, score_quant_br: 90 - i })), dias = ['2026-12-21', '2026-12-22', '2026-12-23'], se = Object.fromEntries(T.map((t) => [t, Object.fromEntries(dias.map((d, k) => [d, [10 + k, 10 + k]]))])), z = { R: C.regra('br-nota'), series: se, mercado: Object.fromEntries(dias.map((d) => [d, [1, 1]])), cdiDia: 0, rows, universo: T };
  let c = M.passo(null, { ...z, dia: dias[0], decidir: true, decEm: dias[1] }); assert.equal(c.pend.dec, dias[1]); c = M.passo(c, { ...z, dia: dias[1] }); assert.equal(c.pos.length, 0); c = M.passo(c, { ...z, dia: dias[2] }); assert.equal(c.pos[0].em, dias[2]);
});
