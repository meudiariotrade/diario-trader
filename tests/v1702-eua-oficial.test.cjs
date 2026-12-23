'use strict';
/* v1702 — Ações dos EUA com 12 meses oficiais da SEC, no mesmo rigor do Brasil. Dados reais de 23/12/2026. */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const F = require('../src/shared/dados-certificados-v1699.js'), S = require('../scripts/sec-12m.cjs'), X = require('./fixtures/v1702-eua.json');
const hoje = '2026-12-23', ficha = (t) => F.fichaUS(t, X.contas[t]), ap = (t) => F.aplicarUS(X.linhas[t], null, ficha(t), { hoje });
const perto = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, (m || '') + ' ' + a + ' × ' + b);
let nA = 0; const acc = () => '0000000001-26-' + String(++nA).padStart(6, '0');
const fluxo = (s, e, v, form = '10-Q', filed = '2026-11-01') => ({ start: s, end: e, val: v, form, filed, accn: acc() }), saldo = (e, v, form = '10-Q', filed = '2026-11-01') => ({ end: e, val: v, form, filed, accn: acc() });
const fatos = (o) => ({ 'us-gaap': Object.fromEntries(Object.entries(o).map(([k, l]) => [k, { units: { [/PerShare/.test(k) ? 'USD/shares' : /Shares/.test(k) ? 'shares' : 'USD']: l } }])) });
const tri = (a, b, c) => [fluxo('2025-01-01', '2025-12-31', a, '10-K', '2026-02-10'), fluxo('2026-01-01', '2026-09-30', b), fluxo('2025-01-01', '2025-09-30', c, '10-Q', '2025-11-01')];

test('12 meses = exercício + acumulado − mesmo acumulado do ano anterior; 12 meses corridos num 10-Q não viram exercício', () => {
  const f = fatos({ Assets: [saldo('2026-09-30', 900)], NetIncomeLoss: [...tri(100, 90, 70), fluxo('2025-10-01', '2026-09-30', 121)], OperatingIncomeLoss: tri(150, 130, 110) }), c = S.conta(f);
  assert.equal(c.ate, '2026-09-30'); assert.equal(c.form, '10-Q'); assert.equal(c.luc, 120); assert.equal(c.ebit, 170); assert.equal(c.anual.ate, '2025-12-31');
});
test('negócio vendido: o acumulado antigo refeito não deixa sobra dentro dos 12 meses', () => {
  const f = fatos({ Assets: [saldo('2026-09-30', 900)], NetIncomeLoss: tri(100, 90, 70), OperatingIncomeLoss: [...tri(1000, 600, 750), fluxo('2025-01-01', '2025-09-30', 500, '10-Q', '2026-11-01')] });
  assert.equal(S.conta(f).ebit, 850, 'usa 750, como foi entregue antes do 10-K');
});
test('sem a parcela do ano anterior fica vazio: anual não entra no lugar de 12 meses', () => {
  const f = fatos({ Assets: [saldo('2026-09-30', 900)], NetIncomeLoss: tri(100, 90, 70), OperatingIncomeLoss: tri(150, 130, 110).slice(0, 2) }); assert.equal(S.conta(f).ebit, undefined);
});
test('dívida: juro pago sem conta de dívida não vira dívida zero; só curto prazo também não', () => {
  const b = { Assets: [saldo('2026-09-30', 1000e6)], NetIncomeLoss: tri(100, 90, 70) };
  assert.equal(S.conta(fatos(b)).div, 0); assert.equal(S.conta(fatos({ ...b, InterestPaidNet: tri(40e6, 30e6, 30e6) })).div, undefined);
  assert.equal(S.conta(fatos({ ...b, LongTermDebtCurrent: [saldo('2026-09-30', 5e6)] })).div, undefined);
});
test('lê o XBRL do próprio documento: só a empresa inteira, e soma as classes de ação', () => {
  const cx = (id, cik, mem, per) => `<context id="${id}"><entity><identifier scheme="x">${cik}</identifier>${mem}</entity><period>${per}</period></context>`, d = '<startDate>2026-01-01</startDate><endDate>2026-09-30</endDate>', seg = (dim, m) => `<segment><xbrldi:explicitMember dimension="${dim}">${m}</xbrldi:explicitMember></segment>`;
  const x = '<xbrl>' + cx('a', '0000000007', '', d) + cx('b', '7', seg('us-gaap:StatementBusinessSegmentsAxis', 'x:S'), d) + cx('f', '8', '', d) + cx('c1', '7', seg('us-gaap:StatementClassOfStockAxis', 'x:A'), '<instant>2026-10-20</instant>') + cx('c2', '7', seg('us-gaap:StatementClassOfStockAxis', 'x:B'), '<instant>2026-10-20</instant>')
    + '<unit id="u"><measure>iso4217:USD</measure></unit><unit id="s"><measure>xbrli:shares</measure></unit><us-gaap:NetIncomeLoss contextRef="a" unitRef="u" decimals="-6">55</us-gaap:NetIncomeLoss><us-gaap:NetIncomeLoss contextRef="b" unitRef="u">9</us-gaap:NetIncomeLoss><us-gaap:NetIncomeLoss contextRef="f" unitRef="u">8</us-gaap:NetIncomeLoss><dei:EntityCommonStockSharesOutstanding contextRef="c1" unitRef="s">10</dei:EntityCommonStockSharesOutstanding><dei:EntityCommonStockSharesOutstanding contextRef="c2" unitRef="s">5</dei:EntityCommonStockSharesOutstanding></xbrl>';
  const f = S.lerInstancia(x, { cik: '0000000007', accn: acc(), form: '10-Q', filed: '2026-11-01' });
  assert.deepEqual(f['us-gaap'].NetIncomeLoss.units.USD.map((q) => q.val), [55]); assert.equal(f.dei.EntityCommonStockSharesOutstanding.units.shares[0].val, 15);
});
test('indicadores saem da SEC e batem com a segunda fonte', () => {
  for (const [t, tol] of [['AAPL', 0.03], ['MSFT', 0.03], ['JPM', 0.03], ['XOM', 0.03], ['NEE', 0.03]]) { const n = ap(t), r = X.linhas[t]; assert.equal(n.fiscal.of, 1, t); perto(n.pl / r.pl, 1, tol, t + ' P/L'); perto(n.pvp / r.pvp, 1, 0.07, t + ' P/VP'); }
  const a = ap('AAPL'); perto(a.pl, 37.55, 0.05); perto(a.roe, 117.92, 0.1); perto(a.fcf_yield, 2.74, 0.02); assert.ok(a.fiscal.ok >= 20);
  const j = ap('JPM'); assert.equal(j.ev_ebitda, null); assert.equal(j.fiscal.st.fcf_yield, 'na', 'banco não tem caixa livre');
});
test('aplicar duas vezes dá o mesmo; desfazer volta à coleta', () => {
  for (const t of ['MSFT', 'GM']) { const n = ap(t); assert.deepEqual(F.aplicarUS(n, null, ficha(t), { hoje }), n); const d = F.desfazer(n); for (const [k, v] of Object.entries(X.linhas[t])) assert.deepEqual(d[k] ?? null, v, t + ' ' + k); }
});
test('dívida e caixa de montadora com financeira ficam em conferência, não aparecem errados', () => {
  const n = ap('GM'); for (const k of ['net_debt_ebitda', 'fcf_yield', 'ev_ebitda']) assert.equal(n[k], null, k); assert.equal(n.fiscal.st.fcf_yield, 'conf'); assert.ok(n.pl > 15);
});
test('ficha mais velha que o último balanço, ou empresa sem 10-Q, volta para a coleta', () => {
  const v = { ...X.contas.AAPL, ate: '2026-03-28' }; assert.equal(F.aplicarUS(X.linhas.AAPL, null, F.fichaUS('AAPL', v), { hoje }).fiscal.of, undefined);
  const n = F.aplicarUS(X.linhas.AEM, null, null, { hoje }); assert.equal(n.fiscal.of, undefined); assert.equal(n.pl, X.linhas.AEM.pl);
});
test('certificado: níveis somam, foto reproduz e ficha limpa não muda a conta', () => {
  const A = ['AAPL', 'MSFT'].map((t) => ({ tk: t, mk: 'US', preco: X.linhas[t].preco_referencia, row: X.linhas[t], ficha: F.limparFicha(ficha(t)) })), c = F.certificar(A, { em: hoje + 'T12:00:00Z' }), p = F.proveniencia(c);
  assert.ok(p.fecha); assert.equal(p.completos, 24); assert.equal(p.soOficiais, 18); assert.equal(p.secundarios, 0, 'v1704: o PEG também sai da SEC'); assert.ok(F.reproduz(c)); assert.ok(F.reproduz(JSON.parse(JSON.stringify(c))));
  perto(c.ativos[0].indicadores.pl.v, ap('AAPL').pl, 0.001); assert.doesNotMatch(JSON.stringify(F.textoCertificado(c)), /CVM|B3/);
});
test('memória do caixa: nos EUA o juro pago já saiu das operações', () => {
  const m = F.memoriaCaixa(ficha('MSFT'), 3.4e12); assert.equal(m.juros, 0); assert.equal(m.sobra, m.fcl); assert.equal(m.distrib === 'sem dado', false); assert.equal(m.fcl, X.contas.MSFT.fco - X.contas.MSFT.capex);
});
test('arquivo americano cabe nos 3 MB da borda depois de certificado', () => {
  const U = JSON.parse(fs.readFileSync(path.join(__dirname, '../dados-publicos/sec-12m.json'), 'utf8')).empresas; assert.ok(Object.keys(U).length > 500);
  const extra = Object.entries(X.linhas).filter(([t]) => X.contas[t]).map(([t]) => JSON.stringify(ap(t)).length - JSON.stringify(X.linhas[t]).length); assert.ok(extra.reduce((a, b) => a + b, 0) / extra.length < 1100, 'cresceu demais por linha: ' + extra);
  assert.match(fs.readFileSync(path.join(__dirname, '../scripts/screeners-publicos-v897.cjs'), 'utf8'), /fiscal\?\.of&&r\.linhagem_indicadores\?\.fcf_margin/);
});
test('Brasil × EUA: cada lado usa a própria base de setor, moeda e juro', () => {
  const s = fs.readFileSync(path.join(__dirname, '../src/analysis/screeners-relatorio.js'), 'utf8'), f = s.slice(s.indexOf('async function carregarSetorDuelo('), s.indexOf('function desenharPaginasSetor'));
  assert.match(f, /for\(const row of rows\)\{\s*const m=mercadoDe1697\(m0,row\),juro=juroDe\(m\)/); assert.match(s, /reais\(a\.caixa\.sobra,a\.cur\)/);
});
