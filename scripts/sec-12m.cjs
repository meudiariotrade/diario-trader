'use strict';
/* v1702 — 12 meses oficiais das ações dos EUA, direto dos 10-K e 10-Q da SEC (XBRL companyfacts).
 * Mesma ideia do cvm-12m.cjs: fluxo = exercício fechado + acumulado do ano − mesmo acumulado do ano anterior;
 * saldo = último balanço. Cada número guarda a conta (tag XBRL) e o protocolo do documento.
 * O que não fecha fica vazio: nada é estimado, e anual nunca entra no lugar de 12 meses.
 * Roda no GitHub Actions. Grava dados-publicos/sec-12m.json: { gerado_em, empresas: {ticker: conta} }. */
const fs = require('node:fs'), path = require('node:path');
const OUT = path.resolve(__dirname, '../dados-publicos/sec-12m.json');
const UA = { 'User-Agent': 'DiarioTraderQuant/1.0 (contato@diariotrader.app)', Accept: 'application/json' };
/* Mudou a leitura do balanço? Suba: a trava de mudança brusca aceita a diferença uma vez. */
const COLETA = 1704;
const DIA = 864e5, dias = (a, b) => (Date.parse(b) - Date.parse(a)) / DIA, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FORMS = /^10-(K|Q)(T)?(\/A)?$/, ACC = /^\d{10}-\d{2}-\d{6}$/;
const N = (v) => typeof v === 'number' && Number.isFinite(v);

/* Contas aceitas, na ordem de preferência. */
const T = {
  luc: ['ProfitLoss', 'NetIncomeLoss', 'IncomeLossIncludingPortionAttributableToNoncontrollingInterest'],
  lucc: ['NetIncomeLossAvailableToCommonStockholdersBasic', 'NetIncomeLoss', 'ProfitLoss'],
  prefd: ['PreferredStockDividendsIncomeStatementImpact', 'PreferredStockDividendsAndOtherAdjustments', 'DividendsPreferredStock'],
  rec: ['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'SalesRevenueNet', 'RegulatedAndUnregulatedOperatingRevenue', 'RevenuesNetOfInterestExpense'],
  ebit: ['OperatingIncomeLoss'],
  lair: ['IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest', 'IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments', 'IncomeLossFromContinuingOperationsBeforeIncomeTaxesDomestic'],
  jur: ['InterestExpense', 'InterestExpenseNonoperating', 'InterestExpenseDebt', 'InterestAndDebtExpense', 'InterestIncomeExpenseNonoperatingNet', 'InterestIncomeExpenseNet'],
  da: ['DepreciationDepletionAndAmortization', 'DepreciationAmortizationAndAccretionNet', 'DepreciationAndAmortization', 'DepreciationAmortizationAndOther', 'OtherDepreciationAndAmortization'],
  dep: ['Depreciation', 'DepreciationNonproduction'], amo: ['AmortizationOfIntangibleAssets', 'AdjustmentForAmortization'],
  fco: ['NetCashProvidedByUsedInOperatingActivities', 'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations'],
  capex: ['PaymentsToAcquirePropertyPlantAndEquipment', 'PaymentsToAcquireProductiveAssets', 'PaymentsForConstructionInProcess', 'PaymentsForCapitalImprovements', 'PaymentsToAcquireOilAndGasPropertyAndEquipment', 'PaymentsToAcquireOilAndGasProperty'],
  dvd: ['PaymentsOfDividendsCommonStock', 'PaymentsOfDividends', 'PaymentsOfOrdinaryDividends', 'PaymentsOfDividendsAndDividendEquivalentsOnCommonStockAndRestrictedStockUnits'],
  rcp: ['PaymentsForRepurchaseOfCommonStock'], emi: ['ProceedsFromIssuanceOfCommonStock'], aq: ['PaymentsToAcquireBusinessesNetOfCashAcquired'],
  desc: ['IncomeLossFromDiscontinuedOperationsNetOfTaxAttributableToReportingEntity', 'IncomeLossFromDiscontinuedOperationsNetOfTax'],
  jurop: ['InterestPaidNet', 'InterestPaid'], sbc: ['ShareBasedCompensation'],
};
const S = {
  at: ['Assets'],
  plc: ['StockholdersEquity', 'PartnersCapital', 'MembersEquity', 'CommonStockholdersEquity'], pltot: ['StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'],
  plm: ['MinorityInterest'], plr: ['RedeemableNoncontrollingInterestEquityCarryingAmount', 'RedeemableNoncontrollingInterestEquityCommonCarryingAmount'],
  prefv: ['PreferredStockValue', 'PreferredStockValueOutstanding', 'PreferredStockIncludingAdditionalPaidInCapitalNetOfDiscount', 'PreferredStockIncludingAdditionalPaidInCapital'],
  cx: ['CashAndCashEquivalentsAtCarryingValue', 'Cash', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents'], cxst: ['CashCashEquivalentsAndShortTermInvestments'],
  apl: ['ShortTermInvestments', 'MarketableSecuritiesCurrent', 'DebtSecuritiesCurrent', 'AvailableForSaleSecuritiesDebtSecuritiesCurrent', 'DebtSecuritiesAvailableForSaleExcludingAccruedInterestCurrent', 'AvailableForSaleSecuritiesCurrent'],
};
const DIV = {
  tot: ['DebtLongtermAndShorttermCombinedAmount', 'DebtAndCapitalLeaseObligations'],
  lpt: ['LongTermDebt', 'LongTermDebtAndCapitalLeaseObligationsIncludingCurrentMaturities'],
  nc: ['LongTermDebtNoncurrent', 'LongTermDebtAndCapitalLeaseObligations', 'LongTermNotesPayable', 'LongTermNotesAndLoans', 'UnsecuredLongTermDebt', 'SeniorLongTermNotes', 'ConvertibleLongTermNotesPayable', 'ConvertibleDebtNoncurrent', 'LongTermLoansPayable', 'LongTermLineOfCredit', 'SecuredLongTermDebt', 'OtherLongTermDebtNoncurrent'],
  cpt: ['DebtCurrent'],
  cp: ['LongTermDebtCurrent', 'LongTermDebtAndCapitalLeaseObligationsCurrent', 'NotesPayableCurrent', 'ConvertibleNotesPayableCurrent', 'ConvertibleDebtCurrent', 'SeniorNotesCurrent', 'LoansPayableCurrent'],
  st: ['ShortTermBorrowings', 'CommercialPaper', 'OtherShortTermBorrowings'],
  unico: ['SeniorNotes', 'NotesPayable', 'ConvertibleNotesPayable', 'UnsecuredDebt', 'SecuredDebt', 'LoansPayable', 'LineOfCredit', 'DebtInstrumentCarryingAmount'],
};
const RE_DIV = /(Debt|Borrowings|NotesPayable|SeniorNotes|ConvertibleNotes|CommercialPaper|LineOfCredit)/, RE_NDIV = /(Securit|Investment|Receivable|Repayment|Proceeds|Payment|Maturit|FairValue|Discount|Premium|Issuance|Extinguish|Interest|Covenant|Capacity|Held|AvailableForSale|Increase|Decrease|Weighted|Percent|Rate|Number|Conversion|Accrued|Fee|Cost|Gain|Loss|Unamortized|FaceAmount|Letters|Income|Tax)/;

/** Fatos de uma conta: um valor por período, o do documento mais novo. */
function leitor(facts) {
  const memo = new Map();
  return function serie(tag, un = 'USD') {
    const k = tag + un; if (memo.has(k)) return memo.get(k);
    const por = new Map();
    for (const x of facts?.['us-gaap']?.[tag]?.units?.[un] || []) {
      if (!FORMS.test(String(x.form)) || !x.end || !N(x.val) || !ACC.test(String(x.accn || ''))) continue;
      const id = (x.start || '') + '|' + x.end, o = por.get(id), k = /^10-K/.test(x.form) || o?.k; const h = [...(o?.h || []), { v: x.val, f: String(x.filed) }]; if (!o || String(x.filed) > String(o.filed)) por.set(id, { ...x, k, h }); else { o.k = k; o.h = h; }
    }
    const l = [...por.values()].sort((a, b) => b.end.localeCompare(a.end) || String(a.start).localeCompare(String(b.start))); memo.set(k, l); return l;
  };
}
/* O valor como foi entregue até uma data. Depois de vender um negócio, a empresa refaz o ano anterior sem ele; tirar o acumulado
 * refeito do exercício antigo deixaria nove meses do negócio vendido dentro dos 12 meses. */
const naEpoca = (x, filed) => { const l = (x.h || []).filter((q) => q.f <= String(filed)).sort((a, b) => b.f.localeCompare(a.f)); return l.length ? l[0].v : x.val; };
const ANO = (x) => { const d = dias(x.start, x.end); return d >= 349 && d <= 380; }, perto = (a, b, t) => Math.abs(dias(a, b)) <= t;
/** Calendário: último balanço e início/fim do exercício fechado, pelas contas de resultado e de caixa. */
function calendario(ler) {
  const at = ler('Assets').filter((x) => !x.start); if (!at.length) return null;
  const ate = at[0].end, fluxos = ['NetIncomeLoss', 'ProfitLoss', 'NetCashProvidedByUsedInOperatingActivities', 'NetIncomeLossAvailableToCommonStockholdersBasic', 'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations'].flatMap((t) => ler(t).filter((x) => x.start));
  const anos = fluxos.filter((x) => x.k && ANO(x)).sort((a, b) => b.end.localeCompare(a.end)), fy = anos.find((x) => x.end <= ate); if (!fy || dias(fy.end, ate) > 290) return null;
  if (perto(fy.end, ate, 8)) return { ate, fy: { s: fy.start, e: fy.end }, ytd: null, doc: at[0] };
  const y = fluxos.find((x) => perto(x.end, ate, 5) && perto(fy.end, x.start, 9)); if (!y) return null;
  return { ate, fy: { s: fy.start, e: fy.end }, ytd: { s: y.start, e: y.end }, doc: at[0] };
}
/** 12 meses de uma conta: {v, tag, docs:[exercício, acumulado], pc:[três parcelas]} ou null. */
function doze(ler, tags, C, un = 'USD', atras = 0) {
  for (const tag of tags) {
    const L = ler(tag, un).filter((x) => x.start), acha = (s, e, tol = 9) => L.find((x) => perto(x.end, e, tol) && perto(x.start, s, tol + 3));
    const rec = (d, n) => new Date(Date.parse(d) - n * 365.25 * DIA).toISOString().slice(0, 10);
    const fy = acha(rec(C.fy.s, atras), rec(C.fy.e, atras)); if (!fy || !ANO(fy)) continue;
    if (!C.ytd) return { v: fy.val, tag, docs: [fy.accn], pc: [fy.val], ini: fy.start };
    const y = acha(rec(C.ytd.s, atras), rec(C.ytd.e, atras)), p = acha(rec(C.ytd.s, atras + 1), rec(C.ytd.e, atras + 1)); if (!y || !p || Math.abs(dias(y.start, y.end) - dias(p.start, p.end)) > 9) continue;
    const pv = naEpoca(p, fy.filed); return { v: fy.val + y.val - pv, tag, docs: [fy.accn, y.accn], pc: [fy.val, y.val, pv], refeito: pv && Math.abs(p.val / pv - 1) > 0.05 ? Math.round((p.val / pv - 1) * 100) : 0 };
  }
  /* A empresa trocou a etiqueta entre o 10-K e o 10-Q: o exercício vem de uma e os dois acumulados (mesmo 10-Q) vêm da outra. */
  if (C.ytd && !atras && tags.length > 1) for (const b of tags) { const so = { ...C, ytd: null }, L = ler(b, un).filter((x) => x.start), ac = (e, s) => L.find((x) => perto(x.end, e, 9) && perto(x.start, s, 12)), y = ac(C.ytd.e, C.ytd.s), an = (d) => new Date(Date.parse(d) - 365.25 * DIA).toISOString().slice(0, 10), p = y && ac(an(C.ytd.e), an(C.ytd.s)); if (!y || !p) continue; const F = doze(ler, tags.filter((t) => t !== b), so, un); if (F && p.val > 0 === F.v > 0 && Math.abs(p.val) <= Math.abs(F.v) * 1.05) return { v: F.v + y.val - p.val, tag: F.tag + '>' + b, docs: [F.docs[0], y.accn], pc: [F.v, y.val, p.val] }; }
  return null;
}
const saldo = (ler, tags, ate, un = 'USD') => { for (const tag of tags) { const x = ler(tag, un).find((q) => !q.start && q.end === ate); if (x) return { v: x.val, tag, docs: [x.accn] }; } return null; };
/** Trimestres soltos, do mais novo ao mais velho. O 4º sai do exercício menos os nove meses. */
function trimestres(ler, tags, C, n = 8) {
  let melhor = [];
  for (const tag of tags) {
    const L = ler(tag).filter((x) => x.start), tri = [], fins = [...new Set(L.map((x) => x.end))].sort().reverse().filter((e) => e <= C.ate);
    for (const e of fins) {
      if (tri.length && dias(e, tri.at(-1).t) < 75) continue; if (tri.length && dias(e, tri.at(-1).t) > 105) break; if (!tri.length && !perto(e, C.ate, 5)) break;
      const q = L.find((x) => x.end === e && dias(x.start, x.end) >= 76 && dias(x.start, x.end) <= 105); let v = q ? q.val : null;
      if (v == null) { const a = L.filter((x) => x.end === e).sort((p, r) => dias(r.start, r.end) - dias(p.start, p.end))[0], b = a && L.find((x) => perto(x.start, a.start, 4) && dias(x.end, e) >= 76 && dias(x.end, e) <= 105); if (b) v = a.val - (a.k ? naEpoca(b, a.filed) : b.val); }
      if (v == null) break; tri.push({ t: e, v }); if (tri.length === n) break;
    }
    if (tri.length > melhor.length) melhor = tri; if (melhor.length === n) break;
  }
  return melhor;
}
/** Dívida financeira bruta. Arrendamento operacional fica fora (nos EUA ele é despesa, não dívida). */
function divida(ler, ate, facts) {
  const s = (t) => saldo(ler, t, ate), junta = (...l) => { const p = l.filter(Boolean); return p.length ? { v: p.reduce((q, x) => q + x.v, 0), tag: p.map((x) => x.tag).join('+'), docs: [...new Set(p.flatMap((x) => x.docs))] } : null; };
  const nc = s(DIV.nc), cpt = s(DIV.cpt), cp = s(DIV.cp), st0 = s(DIV.st), st = st0 && cp && st0.v === cp.v ? null : st0, lpt = s(DIV.lpt), tot = s(DIV.tot);
  const partes = nc ? (cpt ? junta(nc, cpt) : junta(nc, cp, st)) : null, inteira = tot || (lpt ? junta(lpt, cpt && !(cp && cp.v) ? null : st) : null);
  if (partes && (cpt || cp || !inteira)) return partes;
  if (partes && inteira) return inteira.v > partes.v ? inteira : partes;
  if (inteira) return inteira;
  const se = s(['SecuredDebt']), un = s(['UnsecuredDebt']); if (se && un) return junta(se, un); const u = s(DIV.unico); if (u) return junta(u, cpt || cp, cpt ? null : st);
  if (cpt || cp || st) return null; // só a parte de curto prazo não é a dívida
  for (const [k, v] of Object.entries(facts?.['us-gaap'] || {})) if (RE_DIV.test(k) && !RE_NDIV.test(k) && (v?.units?.USD || []).some((x) => !x.start && x.end === ate && x.val > 0)) return null;
  return { v: 0, tag: 'sem conta de dívida no balanço', docs: [], zero: 1 };
}
/** Ações: capa do documento mais novo; sem capa (duas classes), o balanço; depois a média diluída do trimestre. */
function acoes(facts, ler, ate) {
  const capa = (facts?.dei?.EntityCommonStockSharesOutstanding?.units?.shares || []).filter((x) => FORMS.test(String(x.form)) && x.val > 0 && x.end >= ate).sort((a, b) => String(b.filed).localeCompare(String(a.filed)) || b.end.localeCompare(a.end));
  let n = null; if (capa.length) { const c = capa[0], mesmas = new Set(capa.filter((x) => x.accn === c.accn && x.end === c.end).map((x) => x.val)); if (mesmas.size === 1) n = { v: c.val, em: c.end, tag: 'dei:EntityCommonStockSharesOutstanding', doc: c.accn, cl: c.cl }; }
  const b = saldo(ler, ['CommonStockSharesOutstanding'], ate, 'shares'); if (!n && b?.v > 0) n = { v: b.v, em: ate, tag: b.tag, doc: b.docs[0] };
  const dil = ['WeightedAverageNumberOfDilutedSharesOutstanding', 'WeightedAverageNumberOfShareOutstandingBasicAndDiluted', 'WeightedAverageNumberOfSharesOutstandingBasic'].map((t) => ler(t, 'shares').filter((x) => x.start && perto(x.end, ate, 5) && x.val > 0)[0] && ({ v: ler(t, 'shares').filter((x) => x.start && perto(x.end, ate, 5) && x.val > 0).sort((p, q) => dias(p.start, p.end) - dias(q.start, q.end))[0].val, tag: t })).find(Boolean) || null;
  let d2 = dil; if (n && d2 && (d2.v / n.v < 0.01 || d2.v / n.v > 100)) d2 = null; // média informada na escala errada
  /* Soma de classes: a que só tem voto (TKO, Carvana) ou vale uma fração da outra (Berkshire) não entra na divisão do lucro. */
  if (n?.cl) { if (d2 ? Math.abs(n.v / d2.v - 1) > 0.12 : n.cl > 100) n = null; }
  if (!n && dil) n = { v: dil.v, em: ate, tag: dil.tag, doc: null };
  return { n, dil: d2 };
}
/** Conta completa de uma empresa a partir do companyfacts. */
function conta(facts, o = {}) {
  const ler = leitor(facts), C = calendario(ler); if (!C) return null;
  const f = (k, a = 0) => doze(ler, T[k], C, 'USD', a), s = (k) => saldo(ler, S[k], C.ate), r = {}, ct = {}, put = (k, x) => { if (x && N(x.v)) { r[k] = Math.round(x.v * 100) / 100; ct[k] = x.tag; } };
  // Receita: a empresa às vezes marca o total e uma parte dele. Vale a maior.
  // Etiqueta trocada num dos documentos deixa um trimestre absurdo: a conta que não tem quatro trimestres parecidos não vale.
  const parelha = (x) => { const q = trimestres(ler, x.tag.split('>'), C, 4).map((y) => y.v); if (q.length < 4) return true; const m = [...q].sort((a, b) => a - b); return m[0] > 0 && m[3] / m[0] < 12 && Math.abs(q.reduce((a, b) => a + b, 0) / x.v - 1) < 0.1; };
  const recs = T.rec.map((t) => doze(ler, [t], C)).concat(doze(ler, T.rec, C)).filter((x) => x && x.v > 0 && parelha(x)).sort((a, b) => b.v - a.v), rec0 = recs[0] || null; put('rec', rec0); { const o = recs.filter((x) => rec0 && x.v < rec0.v * 0.97).map((x) => [x.v, x.tag]); if (o.length) r.alt = o.slice(0, 3); }
  if (rec0?.refeito) r.reap = { rec: rec0.refeito, luc: null }; put('luc', f('luc')); let lc = doze(ler, ['NetIncomeLossAvailableToCommonStockholdersBasic'], C); const ni = doze(ler, ['NetIncomeLoss'], C), pf = f('prefd');
  if (!lc && ni) lc = pf && pf.v > 0 ? { v: ni.v - pf.v, tag: ni.tag + '-' + pf.tag } : ni; if (!lc && !s('plm') && !s('plr')) lc = f('luc'); const ds = f('desc'); if (lc && ds && ds.v && Math.abs(ds.v) < Math.abs(lc.v) * 20) { lc = { v: lc.v - ds.v, tag: lc.tag + '-' + ds.tag }; r.desc = ds.v; } // o que foi vendido ou fechado não volta no ano que vem
  put('lucc', lc); if (r.luc == null && ni) put('luc', ni);
  let eb = f('ebit'); if (!eb) { const la = f('lair'), ju = f('jur'); if (la && ju) { eb = { v: la.v + Math.abs(ju.v), tag: la.tag + '+' + ju.tag }; r.ebitc = 1; } } if (!eb) { const la = f('lair'), no = doze(ler, ['NonoperatingIncomeExpense'], C); if (la && no) { eb = { v: la.v - no.v, tag: la.tag + '-' + no.tag }; r.ebitc = 1; } } put('ebit', eb);
  let da = f('da'); const de = f('dep'), am = f('amo'); { const so = de ? { v: de.v + (am ? am.v : 0), tag: de.tag + (am ? '+' + am.tag : '') } : null; if (!da || (so && so.v > da.v * 1.02)) da = so || da; } put('da', da);
  /* baixa contábil não é caixa: volta no EBITDA */ { const jt = doze(ler, ['GoodwillAndIntangibleAssetImpairment'], C), gw = doze(ler, ['GoodwillImpairmentLoss'], C), it = doze(ler, ['ImpairmentOfIntangibleAssetsExcludingGoodwill', 'ImpairmentOfIntangibleAssetsIndefinitelivedExcludingGoodwill'], C), at = doze(ler, ['AssetImpairmentCharges'], C), v = Math.max(jt?.v || 0, (gw?.v || 0) + (it?.v || 0), at?.v || 0); if (v > 0) r.imp = v; }
  let cpx = T.capex.map((t) => doze(ler, [t], C)).concat(f('capex')).filter((x) => x && x.v > 0).sort((a, b) => b.v - a.v)[0] || null; if (!cpx && !T.capex.some((t) => ler(t).some((x) => x.start && dias(x.end, C.ate) < 800))) cpx = doze(ler, ['PaymentsToAcquireOtherProductiveAssets'], C); put('capex', cpx);
  { const fo = f('fco'); r.pc = {}; for (const [k, x] of [['fco', fo], ['capex', cpx]]) if (x?.pc?.length === 3) r.pc[k] = x.pc; if (!Object.keys(r.pc).length) delete r.pc; }
  for (const k of ['fco', 'dvd', 'rcp', 'emi', 'aq', 'jurop', 'sbc']) put(k, f(k)); if (r.capex != null) r.capex = Math.abs(r.capex);
  put('at', s('at')); const pc = s('plc'), pt = s('pltot'), pm = s('plm'), pr = s('plr'), pv = s('prefv');
  let plm = pm ? pm.v : pc && pt ? pt.v - pc.v : 0; if (pr) plm += pr.v; const plb = pc || (pt ? { v: pt.v - (pm ? pm.v : 0), tag: pt.tag } : null);
  if (plb) { r.plm = plm; r.pl = plb.v + plm; ct.pl = plb.tag; if (pv && pv.v > 0) { r.pref = pv.v; ct.pref = pv.tag; } }
  const cs = s('cxst'), cc = s('cx'), ap = s('apl'); put('cx', cs && (!cc || cs.v >= cc.v) ? cs : cc ? { v: cc.v + (ap ? ap.v : 0), tag: cc.tag + (ap ? '+' + ap.tag : '') } : null);
  put('div', divida(ler, C.ate, facts)); if (r.div === 0 && Math.max(r.jurop || 0, doze(ler, ['InterestExpense', 'InterestExpenseDebt', 'InterestExpenseNonoperating'], C)?.v || 0) > (r.at || 0) * 0.002 || r.div === 0 && Math.abs(doze(ler, ['RepaymentsOfDebtMaturingInMoreThanThreeMonths', 'RepaymentsOfLongTermDebt', 'RepaymentsOfDebt', 'ProceedsFromIssuanceOfLongTermDebt'], C)?.v || 0) > (r.at || 0) * 0.002) { delete r.div; delete ct.div; } // paga juro: a dívida existe e não veio com etiqueta conhecida
  { const ol = saldo(ler, ['OperatingLeaseLiability'], C.ate), on = saldo(ler, ['OperatingLeaseLiabilityNoncurrent'], C.ate), oc = saldo(ler, ['OperatingLeaseLiabilityCurrent'], C.ate), v = on || oc ? (on?.v || 0) + (oc?.v || 0) : ol?.v; if (v > 0) r.arro = v; }
  const A = acoes(facts, ler, C.ate); if (A.n) { r.acoes = A.n.v; r.acoes_em = A.n.em; ct.acoes = A.n.tag; } if (A.dil) r.dil = A.dil.v;
  // Dividendo por ação declarado em 12 meses; confere com o total pago ÷ ações (desdobramento muda só um dos dois).
  const dpa0 = doze(ler, ['CommonStockDividendsPerShareDeclared', 'CommonStockDividendsPerShareCashPaid'], C, 'USD/shares'), dpa = dpa0 && dpa0.v < 1000 ? dpa0 : null, pg = r.dvd >= 0 && (r.dil || r.acoes) > 0 ? r.dvd / (r.dil || r.acoes) : null;
  if (dpa && dpa.v >= 0 && (pg == null || Math.abs(dpa.v - pg) <= Math.max(0.03, pg * 0.3))) { r.dpa = Math.round(dpa.v * 1e4) / 1e4; ct.dpa = dpa.tag; } else if (pg != null) { r.dpa = Math.round(pg * 1e4) / 1e4; ct.dpa = ct.dvd + '÷ações'; }
  else if (!T.dvd.concat('CommonStockDividendsPerShareDeclared', 'Dividends', 'DividendsCommonStock', 'DividendsCommonStockCash').some((t) => ler(t, /PerShare/.test(t) ? 'USD/shares' : 'USD').some((x) => x.val > 0 && dias(x.end, C.ate) < 400))) { r.dpa = 0; ct.dpa = 'sem conta de dividendo'; }
  const tr = trimestres(ler, rec0 ? [rec0.tag, ...T.rec] : T.rec, C), tl = trimestres(ler, [ct.luc, ...T.luc].filter(Boolean), C), pls = ler(pt ? S.pltot[0] : ct.pl || 'StockholdersEquity').filter((x) => !x.start);
  const fins = [...new Set([...tr, ...tl].map((q) => q.t))].sort().reverse().filter((t, i, a) => !i || dias(t, a[i - 1]) > 20).slice(0, 8);
  r.tri = fins.map((t) => ({ t, rec: tr.find((q) => perto(q.t, t, 6))?.v ?? null, luc: tl.find((q) => perto(q.t, t, 6))?.v ?? null, pl: pls.find((q) => perto(q.end, t, 6))?.val ?? null }));
  r.anos = {}; for (let a = 0; a < 5; a++) { const c = { ate: C.fy.e, fy: C.fy, ytd: null }, g = (k) => doze(ler, T[k], c, 'USD', a), l = g('luc'); const rc = T.rec.map((t) => doze(ler, [t], c, 'USD', a)).filter((x) => x && x.v > 0).sort((p, q) => q.v - p.v)[0], fo = g('fco'), cp = g('capex'); if (!l && !rc) break; r.anos[String(Number(C.fy.e.slice(0, 4)) - a)] = { rec: rc?.v ?? null, luc: l?.v ?? null, fco: fo?.v ?? null, capex: cp ? Math.abs(cp.v) : null }; }
  const fcos = f('fco') || f('luc'), kf = fcos?.docs[0] || null;
  return { ate: C.ate, form: C.ytd ? '10-Q' : '10-K', em: C.doc.filed, doc: C.doc.accn, ...(C.ytd ? { anual: { ate: C.fy.e, doc: kf } } : {}), ...(o.sic ? { sic: Number(o.sic) } : {}), ...r, ct };
}
/* Empresa que trocou de registro na SEC (reorganização): o histórico ficou no CIK antigo. */
const CIK_ANTIGO = { XOM: '0000034088', SYY: '0000096021' };
function juntar(novo, velho) { for (const [ns, G] of Object.entries(velho || {})) for (const [t, x] of Object.entries(G)) for (const [u, l] of Object.entries(x.units || {})) { const a = (novo[ns] = novo[ns] || {})[t] = novo[ns][t] || { units: {} }; a.units[u] = [...l, ...(a.units[u] || [])]; } return novo; }
async function baixar(cik) { for (let k = 0; k < 3; k++) { try { const r = await fetch('https://data.sec.gov/api/xbrl/companyfacts/CIK' + cik + '.json', { headers: UA, signal: AbortSignal.timeout(40000) }); if (r.ok) return await r.json(); if (r.status === 404) return null; await sleep(2000 * (k + 1)); } catch { await sleep(1500 * (k + 1)); } } return null; }
/** Lê o XBRL do próprio documento (arquivo _htm.xml): só o que é da empresa inteira, sem segmento. */
function lerInstancia(xml, d) {
  const cx = new Map(), un = new Map(), out = {}, limpo = String(xml);
  for (const m of limpo.matchAll(/<(?:xbrli:)?context\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/(?:xbrli:)?context>/g)) {
    const b = m[2], id = (/<(?:xbrli:)?identifier[^>]*>\s*(\d+)\s*</.exec(b) || [])[1], q = (t) => (new RegExp('<(?:xbrli:)?' + t + '>\\s*(\\d{4}-\\d{2}-\\d{2})').exec(b) || [])[1], mem = [...b.matchAll(/<xbrldi:explicitMember[^>]*dimension="([^"]+)"[^>]*>([^<]+)</g)].map((x) => [x[1], x[2].trim()]);
    if (/typedMember/.test(b) || !id || Number(id) !== Number(d.cik)) continue; const fim = q('instant') || q('endDate'); if (fim) cx.set(m[1], { start: q('startDate') || undefined, end: fim, mem });
  }
  for (const m of limpo.matchAll(/<(?:xbrli:)?unit\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/(?:xbrli:)?unit>/g)) { const l = [...m[2].matchAll(/<(?:xbrli:)?measure>\s*(?:\w+:)?(\w+)\s*</g)].map((x) => x[1]); un.set(m[1], l.join('/')); }
  const classes = new Map();
  for (const m of limpo.matchAll(/<(us-gaap|dei):(\w+)\b([^>]*)>\s*(-?[\d.]+(?:[eE][-+]?\d+)?)\s*<\/\1:\2>/g)) {
    const c = cx.get((/contextRef="([^"]+)"/.exec(m[3]) || [])[1]), u = un.get((/unitRef="([^"]+)"/.exec(m[3]) || [])[1]), v = Number(m[4]); if (!c || !u || !N(v)) continue;
    if (c.mem.length) { if (m[2] === 'EntityCommonStockSharesOutstanding' && c.mem.length === 1 && /StatementClassOfStockAxis$/.test(c.mem[0][0])) classes.set(c.mem[0][1], { v, end: c.end }); continue; }
    const g = ((out[m[1]] = out[m[1]] || {})[m[2]] = out[m[1]][m[2]] || { units: {} }); (g.units[u] = g.units[u] || []).push({ ...(c.start ? { start: c.start } : {}), end: c.end, val: v, accn: d.accn, form: d.form, filed: d.filed });
  }
  if (classes.size && !out.dei?.EntityCommonStockSharesOutstanding) { const l = [...classes.values()]; (out.dei = out.dei || {}).EntityCommonStockSharesOutstanding = { units: { shares: [{ end: l[0].end, val: l.reduce((a, x) => a + x.v, 0), accn: d.accn, form: d.form, filed: d.filed, cl: Math.max(...l.map((x) => x.v)) / Math.min(...l.map((x) => x.v)) }] } }; }
  return out;
}
const texto = async (u) => { for (let k = 0; k < 3; k++) { try { const r = await fetch(u, { headers: { ...UA, Accept: '*/*' }, signal: AbortSignal.timeout(60000) }); if (r.ok) return await r.text(); if (r.status === 404) return null; await sleep(2000 * (k + 1)); } catch { await sleep(1500 * (k + 1)); } } return null; };
/** Documentos que o resumo da SEC (companyfacts) ainda não tem: comum em grupo que entrega um 10-Q só para várias empresas. */
async function completar(facts, cik, sub) {
  const rc = sub?.filings?.recent || {}, tem = new Set((facts?.['us-gaap']?.Assets?.units?.USD || []).map((x) => x.accn)), cl = facts?.['us-gaap']?.Assets, lista = []; let anual = 0;
  for (let i = 0; i < (rc.form || []).length && lista.length < 6; i++) { if (!/^10-[KQ]$/.test(rc.form[i])) continue; const k = rc.form[i] === '10-K'; lista.push({ accn: rc.accessionNumber[i], form: rc.form[i], filed: rc.filingDate[i], doc: rc.primaryDocument[i], cik }); if (k && ++anual >= 2) break; }
  let n = 0; const semCapa = !(facts?.dei?.EntityCommonStockSharesOutstanding?.units?.shares || []).some((x) => x.accn === lista[0]?.accn);
  for (const [i, d] of lista.entries()) {
    if (cl && tem.has(d.accn) && !(i === 0 && semCapa)) continue; if (n >= 4 || !/\.htm$/i.test(d.doc || '')) break;
    const x = await texto('https://www.sec.gov/Archives/edgar/data/' + Number(cik) + '/' + d.accn.replace(/-/g, '') + '/' + d.doc.replace(/\.htm$/i, '_htm.xml')); await sleep(120); if (!x) continue;
    const f = lerInstancia(x, d); if (f['us-gaap']) { juntar(facts, tem.has(d.accn) ? { dei: f.dei } : f); n++; }
  }
  return n;
}
module.exports = { CIK_ANTIGO, lerInstancia, completar, juntar, conta, leitor, calendario, doze, divida, acoes, trimestres };
if (require.main !== module) return;

(async () => {
  const raiz = path.resolve(__dirname, '..', 'dados-publicos'), base = JSON.parse(fs.readFileSync(path.join(raiz, 'sec-fundamentos.json'), 'utf8')).tickers || {};
  let linhas = []; try { const j = JSON.parse(fs.readFileSync(path.join(process.env.SCREENERS_DIR || '/tmp/screeners', 'US.json'), 'utf8')); linhas = j.universe_rows || j.rows || []; } catch { /* só a base da SEC */ }
  const alvo = new Map(); for (const r of linhas) { const c = base[r.ticker]?.cik || (r.cik ? String(r.cik).padStart(10, '0') : null); if (c) alvo.set(r.ticker, c); } for (const [t, x] of Object.entries(base)) if (x.cik && !alvo.has(t)) alvo.set(t, x.cik);
  let velho = {}; try { velho = JSON.parse(fs.readFileSync(OUT, 'utf8')).empresas || {}; } catch { /* primeira rodada */ }
  const empresas = {}, sem = [], cache = new Map(); let falhas = 0, lidos = 0;
  for (const [tk, cik] of alvo) {
    let c = cache.get(cik);
    if (c === undefined) {
      const j = await baixar(cik); if (j && CIK_ANTIGO[tk]) { await sleep(110); juntar(j.facts, (await baixar(CIK_ANTIGO[tk]))?.facts); }
      let sub = null; if (j) { await sleep(110); try { sub = JSON.parse(await texto('https://data.sec.gov/submissions/CIK' + cik + '.json')); } catch { /* segue sem o cadastro */ } if (sub) lidos += await completar(j.facts, cik, sub); }
      if (!j) { falhas++; c = velho[tk] || null; } else c = conta(j.facts, { sic: sub?.sic || base[tk]?.sic });
      cache.set(cik, c); await sleep(110); // abaixo de 10 pedidos por segundo, limite da SEC
    }
    if (c) empresas[tk] = { cik: String(Number(cik)), ...c }; else sem.push(tk);
  }
  if (process.env.SEC12M_LOG) for (const [t, x] of Object.entries(empresas)) if (Date.now() - Date.parse(x.ate) > 150 * DIA || x.acoes == null) console.log('ver', t, x.ate, x.form, 'ações', x.acoes ?? '—');
  const n = Object.keys(empresas).length; console.log('SEC 12 meses:', n, 'empresas; sem conta', sem.length, sem.join(' '), '; falhas de rede', falhas, '; documentos lidos direto', lidos);
  if (n < alvo.size * 0.7) throw Error('Menos de 70% das empresas com 12 meses oficiais; arquivo anterior mantido');
  { const F = require('../src/shared/dados-certificados-v1699.js'); let v = null; try { v = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch { /* primeira rodada */ } const hoje = new Date().toISOString().slice(0, 10); for (const t of Object.keys(empresas)) { empresas[t] = F.travar(v?.empresas?.[t], empresas[t], { hoje, mesmaColeta: v?.coleta === COLETA }); if (empresas[t].ret) console.log('retido', t, JSON.stringify(empresas[t].ret)); } }
  fs.writeFileSync(OUT, JSON.stringify({ coleta: COLETA, gerado_em: new Date().toISOString(), fonte: 'SEC EDGAR, 10-K e 10-Q (XBRL)', metodo: 'Fluxo: exercício fechado + acumulado do ano − mesmo acumulado do ano anterior. Saldo: último balanço.', empresas, sem }) + '\n');
})().catch((e) => { console.error(String(e)); process.exit(1); });
