/* v1510 — Métricas fundamentais de uma ação dos EUA para a ficha do Research.
 * GET /v1/metricas-eua?ticker=AAPL
 * Três fontes públicas, cada número com fonte e data:
 *  - SEC EDGAR (XBRL companyfacts, balanço oficial do último 10-K/20-F/40-F): margens, P&D, liquidez, dívida,
 *    diluição, Piotroski F-score e Altman Z, calculados aqui a partir das contas oficiais.
 *  - Finnhub (/stock/metric, chave só no servidor): métricas de 12 meses, médias de 5 anos, crescimento, beta, 52 semanas.
 *  - TradingView (scanner público): margens, ROA, liquidez seca, dívida/patrimônio e EV/receita.
 * Regras: SEC vale quando há conflito no mesmo período; as outras fontes ficam como conferência e a divergência é marcada.
 * Número sem fonte não sai. Sem Supabase. Cache de borda de 12 h por ação (limite de 60/min do Finnhub e 10/s da SEC).
 */
export const VERSAO_METRICAS_EUA = 1510;
const UA_SEC = 'DiarioTraderQuant/1.0 (contato@diariotrader.app)';
const UA_WEB = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36';
const DIA = 864e5;
const fin = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const r4 = (x) => (x == null ? null : +x.toFixed(4));

export const limparTicker = (s) => {
  const t = String(s || '').trim().toUpperCase().replace(/^(?:NASDAQ|NYSE|AMEX):/, '');
  return /^[A-Z][A-Z0-9]{0,5}(?:[.-][A-Z])?$/.test(t) ? t : '';
};

/* ---------------- SEC ---------------- */
const ANUAIS = new Set(['10-K', '10-K/A', '20-F', '20-F/A', '40-F', '40-F/A', '10-KT']);
const G = 'us-gaap', I = 'ifrs-full';
const TAGS = {
  receita: [[G, 'Revenues'], [G, 'RevenueFromContractWithCustomerExcludingAssessedTax'], [G, 'RevenueFromContractWithCustomerIncludingAssessedTax'], [G, 'SalesRevenueNet'], [I, 'Revenue'], [I, 'RevenueFromContractsWithCustomers']],
  custo: [[G, 'CostOfRevenue'], [G, 'CostOfGoodsAndServicesSold'], [G, 'CostOfGoodsSold'], [I, 'CostOfSales']],
  lucroBruto: [[G, 'GrossProfit'], [I, 'GrossProfit']],
  operacional: [[G, 'OperatingIncomeLoss'], [I, 'ProfitLossFromOperatingActivities']],
  lucro: [[G, 'NetIncomeLoss'], [G, 'ProfitLoss'], [I, 'ProfitLossAttributableToOwnersOfParent'], [I, 'ProfitLoss']],
  pd: [[G, 'ResearchAndDevelopmentExpense'], [G, 'ResearchAndDevelopmentExpenseExcludingAcquiredInProcessCost'], [I, 'ResearchAndDevelopmentExpense']],
  juros: [[G, 'InterestExpense'], [G, 'InterestExpenseNonoperating'], [G, 'InterestExpenseDebt'], [I, 'FinanceCosts']],
  fco: [[G, 'NetCashProvidedByUsedInOperatingActivities'], [G, 'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations'], [I, 'CashFlowsFromUsedInOperatingActivities']],
  capex: [[G, 'PaymentsToAcquirePropertyPlantAndEquipment'], [G, 'PaymentsToAcquireProductiveAssets'], [I, 'PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities']],
  acoesDil: [[G, 'WeightedAverageNumberOfDilutedSharesOutstanding'], [G, 'WeightedAverageNumberOfSharesOutstandingBasic'], [I, 'WeightedAverageShares']],
  ativo: [[G, 'Assets'], [I, 'Assets']],
  ativoCirc: [[G, 'AssetsCurrent'], [I, 'CurrentAssets']],
  passivoCirc: [[G, 'LiabilitiesCurrent'], [I, 'CurrentLiabilities']],
  passivo: [[G, 'Liabilities'], [I, 'Liabilities']],
  passivoMaisPl: [[G, 'LiabilitiesAndStockholdersEquity'], [I, 'EquityAndLiabilities']],
  pl: [[G, 'StockholdersEquity'], [I, 'EquityAttributableToOwnersOfParent']],
  plTotal: [[G, 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'], [I, 'Equity']],
  dividaLP: [[G, 'LongTermDebtNoncurrent'], [G, 'LongTermDebtAndCapitalLeaseObligations'], [I, 'NoncurrentBorrowings']],
  dividaCP: [[G, 'LongTermDebtCurrent'], [G, 'DebtCurrent'], [G, 'ShortTermBorrowings'], [G, 'CommercialPaper'], [I, 'CurrentBorrowings']],
  dividaTotal: [[G, 'LongTermDebt'], [I, 'Borrowings']],
  lucrosRetidos: [[G, 'RetainedEarningsAccumulatedDeficit'], [I, 'RetainedEarnings']],
  caixa: [[G, 'CashAndCashEquivalentsAtCarryingValue'], [G, 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents'], [I, 'CashAndCashEquivalents']],
  estoque: [[G, 'InventoryNet'], [I, 'Inventories']],
};
const FLUXOS = new Set(['receita', 'custo', 'lucroBruto', 'operacional', 'lucro', 'pd', 'juros', 'fco', 'capex', 'acoesDil']);
const MOEDAS = /^(USD|EUR|CAD|GBP|BRL|CHF|JPY|CNY|TWD|KRW|INR|MXN|AUD|SEK|DKK|NOK|ILS|HKD)$/;

/** Valores anuais por data de fim do exercício (o arquivo mais novo vale, para pegar reapresentações). */
export function serieAnual(facts, campo) {
  const fluxo = FLUXOS.has(campo), acoes = campo === 'acoesDil', out = {};
  for (const [grupo, tag] of TAGS[campo] || []) {
    const units = facts?.[grupo]?.[tag]?.units || {}, porTag = {};
    for (const [u, rows] of Object.entries(units)) {
      if (acoes ? u !== 'shares' : !MOEDAS.test(u)) continue;
      for (const x of Array.isArray(rows) ? rows : []) {
        if (!ANUAIS.has(String(x?.form)) || fin(x?.val) === null || !/^\d{4}-\d{2}-\d{2}$/.test(String(x.end || ''))) continue;
        if (fluxo) {
          if (!x.start) continue;
          const d = (Date.parse(x.end) - Date.parse(x.start)) / DIA;
          if (d < 330 || d > 400) continue;
        } else if (x.start) continue;
        const old = porTag[x.end];
        if (!old || String(x.filed) > old.filed) porTag[x.end] = { v: x.val, end: x.end, filed: String(x.filed || ''), form: String(x.form), accn: String(x.accn || ''), moeda: u, tag };
      }
    }
    // A empresa troca de conceito com os anos: cada data usa o primeiro conceito da lista que a tenha.
    for (const [end, v] of Object.entries(porTag)) if (!out[end]) out[end] = v;
  }
  return out;
}

const perto = (serie, end, dias = 10) => {
  if (!serie || !end) return null;
  if (serie[end]) return serie[end];
  const t = Date.parse(end);
  let melhor = null;
  for (const v of Object.values(serie)) {
    const dd = Math.abs(Date.parse(v.end) - t) / DIA;
    if (dd <= dias && (!melhor || dd < melhor.dd)) melhor = { ...v, dd };
  }
  return melhor;
};

/** Contas dos dois últimos exercícios, alinhadas pela data de fim do ano fiscal. */
export function contasSec(facts) {
  const s = {};
  for (const k of Object.keys(TAGS)) s[k] = serieAnual(facts, k);
  const fins = [...new Set([...Object.keys(s.receita), ...Object.keys(s.lucro)])].sort().reverse();
  if (!fins.length) return null;
  const e0 = fins[0];
  const e1 = fins.find((e) => Date.parse(e0) - Date.parse(e) > 300 * DIA && Date.parse(e0) - Date.parse(e) < 430 * DIA) || null;
  const ano = (end) => {
    if (!end) return null;
    const o = {};
    for (const k of Object.keys(TAGS)) { const v = perto(s[k], end); if (v) o[k] = v; }
    return o;
  };
  return { e0, e1, a0: ano(e0), a1: ano(e1) };
}

const val = (a, k) => fin(a?.[k]?.v);
const div = (a, b) => (a != null && b != null && b !== 0 ? a / b : null);
function bruto(a) {
  const lb = val(a, 'lucroBruto');
  if (lb != null) return lb;
  const r = val(a, 'receita'), c = val(a, 'custo');
  return r != null && c != null ? r - c : null;
}
function passivoTotal(a) {
  const p = val(a, 'passivo');
  if (p != null) return p;
  const t = val(a, 'passivoMaisPl'), e = val(a, 'plTotal') ?? val(a, 'pl');
  return t != null && e != null ? t - e : null;
}
function dividaBruta(a) {
  const lp = val(a, 'dividaLP'), cp = val(a, 'dividaCP'), tot = val(a, 'dividaTotal');
  if (lp != null || cp != null) return (lp || 0) + (cp || 0);
  return tot;
}

/** Piotroski F-score (9 critérios). Só sai a nota com os 9 avaliáveis. */
export function piotroski(a0, a1) {
  if (!a0 || !a1) return { nota: null, criterios: [], faltam: ['exercício anterior'] };
  const roa = (a) => div(val(a, 'lucro'), val(a, 'ativo'));
  const alav = (a) => { const d = val(a, 'dividaLP') ?? val(a, 'dividaTotal'); return d == null ? null : div(d, val(a, 'ativo')); };
  const lc = (a) => div(val(a, 'ativoCirc'), val(a, 'passivoCirc'));
  const mb = (a) => div(bruto(a), val(a, 'receita'));
  const giro = (a) => div(val(a, 'receita'), val(a, 'ativo'));
  const c = [];
  const add = (id, nome, ok) => c.push({ id, nome, ponto: ok == null ? null : ok ? 1 : 0 });
  const roa0 = roa(a0), roa1 = roa(a1), fco0 = val(a0, 'fco'), ni0 = val(a0, 'lucro');
  add('roa', 'Lucro positivo (ROA > 0)', roa0 == null ? null : roa0 > 0);
  add('fco', 'Caixa operacional positivo', fco0 == null ? null : fco0 > 0);
  add('droa', 'ROA subiu no ano', roa0 == null || roa1 == null ? null : roa0 > roa1);
  add('accrual', 'Caixa operacional maior que o lucro', fco0 == null || ni0 == null ? null : fco0 > ni0);
  const al0 = alav(a0), al1 = alav(a1);
  add('alav', 'Dívida longa / ativo caiu', al0 == null || al1 == null ? null : al0 < al1 || (al0 === 0 && al1 === 0));
  const lc0 = lc(a0), lc1 = lc(a1);
  add('liq', 'Liquidez corrente subiu', lc0 == null || lc1 == null ? null : lc0 > lc1);
  const ac0 = val(a0, 'acoesDil'), ac1 = val(a1, 'acoesDil');
  add('acoes', 'Não emitiu ações novas', ac0 == null || ac1 == null ? null : ac0 <= ac1);
  const mb0 = mb(a0), mb1 = mb(a1);
  add('mb', 'Margem bruta subiu', mb0 == null || mb1 == null ? null : mb0 > mb1);
  const g0 = giro(a0), g1 = giro(a1);
  add('giro', 'Giro do ativo subiu', g0 == null || g1 == null ? null : g0 > g1);
  const faltam = c.filter((x) => x.ponto == null).map((x) => x.nome);
  return { nota: faltam.length ? null : c.reduce((n, x) => n + x.ponto, 0), criterios: c, faltam };
}

/** Altman Z original (indústria e serviços). Não se aplica a bancos/seguradoras nem a 20-F em moeda diferente do valor de mercado (USD). */
export function altmanZ(a0, valorMercado, moeda = 'USD') {
  const m = String(moeda || 'USD').toUpperCase();
  if (m && m !== 'USD') return { z: null, falta: ['moeda compatível (balanço em ' + m + ', valor de mercado em USD)'] };
  const ta = val(a0, 'ativo'), ac = val(a0, 'ativoCirc'), pc = val(a0, 'passivoCirc'), re = val(a0, 'lucrosRetidos');
  const ebit = val(a0, 'operacional'), tl = passivoTotal(a0), rec = val(a0, 'receita');
  const falta = [];
  if (ta == null || ta <= 0) falta.push('ativo total');
  if (ac == null) falta.push('ativo circulante');
  if (pc == null) falta.push('passivo circulante');
  if (re == null) falta.push('lucros retidos');
  if (ebit == null) falta.push('lucro operacional');
  if (tl == null || tl <= 0) falta.push('passivo total');
  if (rec == null) falta.push('receita');
  if (!(valorMercado > 0)) falta.push('valor de mercado');
  if (falta.length) return { z: null, falta };
  const z = 1.2 * ((ac - pc) / ta) + 1.4 * (re / ta) + 3.3 * (ebit / ta) + 0.6 * (valorMercado / tl) + 1.0 * (rec / ta);
  return { z: r4(z), zona: z > 2.99 ? 'segura' : z >= 1.81 ? 'cinzenta' : 'de risco', falta: [] };
}

/** Métricas da SEC prontas para a tela. vm = valor de mercado em US$ (para o Altman Z). */
export function metricasSec(facts, { cik, vm = null, vmFonte = null, financeiro = false } = {}) {
  const c = contasSec(facts);
  if (!c?.a0) return { fonte: null, metricas: [] };
  const { a0, a1, e0 } = c;
  const ref = a0.receita || a0.lucro;
  const fonte = {
    nome: 'SEC EDGAR',
    form: ref.form,
    periodo_fim: e0,
    arquivado_em: ref.filed,
    moeda: ref.moeda,
    url: /^\d{10}-\d{2}-\d{6}$/.test(ref.accn) && cik ? 'https://www.sec.gov/Archives/edgar/data/' + Number(cik) + '/' + ref.accn.replace(/-/g, '') + '/' : null,
  };
  const out = [];
  const add = (id, valor, unidade, extra = {}) => { if (valor != null && Number.isFinite(valor)) out.push({ id, valor: r4(valor), unidade, fonte: 'sec', data: e0, periodo: 'ano_fiscal', ...extra }); };
  const rec = val(a0, 'receita'), rec1 = val(a1, 'receita'), ni = val(a0, 'lucro'), ni1 = val(a1, 'lucro');
  const lb = bruto(a0), op = val(a0, 'operacional'), pd = val(a0, 'pd'), fco = val(a0, 'fco'), capex = val(a0, 'capex');
  const ta = val(a0, 'ativo'), pl = val(a0, 'pl'), juros = val(a0, 'juros');
  add('receita', rec, 'moeda');
  add('lucro_liquido', ni, 'moeda');
  add('margem_bruta', div(lb, rec) != null ? div(lb, rec) * 100 : null, '%');
  add('margem_operacional', div(op, rec) != null ? div(op, rec) * 100 : null, '%');
  add('margem_liquida', div(ni, rec) != null ? div(ni, rec) * 100 : null, '%');
  add('pd_receita', div(pd, rec) != null ? div(pd, rec) * 100 : null, '%');
  add('liquidez_corrente', div(val(a0, 'ativoCirc'), val(a0, 'passivoCirc')), 'x');
  const est = val(a0, 'estoque');
  if (val(a0, 'ativoCirc') != null && val(a0, 'passivoCirc') != null) add('liquidez_seca', div(val(a0, 'ativoCirc') - (est || 0), val(a0, 'passivoCirc')), 'x', est == null ? { nota: 'sem estoque declarado' } : {});
  const db = dividaBruta(a0);
  if (pl > 0) add('divida_patrimonio', div(db, pl), 'x');
  add('passivo_ativo', div(passivoTotal(a0), ta) != null ? div(passivoTotal(a0), ta) * 100 : null, '%');
  if (db != null && val(a0, 'caixa') != null) add('divida_liquida', db - val(a0, 'caixa'), 'moeda');
  add('roa', div(ni, ta) != null ? div(ni, ta) * 100 : null, '%', { nota: 'lucro do ano sobre o ativo no fim do ano' });
  if (pl > 0) add('roe', div(ni, pl) * 100, '%', { nota: 'lucro do ano sobre o patrimônio no fim do ano' });
  add('giro_ativo', div(rec, ta), 'x');
  if (juros != null && juros > 0) add('cobertura_juros', div(op, juros), 'x');
  if (ni != null && ni > 0) add('fco_lucro', div(fco, ni), 'x');
  if (fco != null && capex != null) {
    add('fcf', fco - Math.abs(capex), 'moeda');
    if (rec > 0) add('margem_fcf', (fco - Math.abs(capex)) / rec * 100, '%');
    if (rec > 0) add('capex_receita', Math.abs(capex) / rec * 100, '%');
  }
  if (rec != null && rec1 > 0) add('cresc_receita_ano', (rec / rec1 - 1) * 100, '%', { comparado: c.e1 });
  if (ni != null && ni1 > 0) add('cresc_lucro_ano', (ni / ni1 - 1) * 100, '%', { comparado: c.e1 });
  const ac0 = val(a0, 'acoesDil'), ac1 = val(a1, 'acoesDil');
  if (ac0 > 0 && ac1 > 0) add('diluicao', (ac0 / ac1 - 1) * 100, '%', { comparado: c.e1, nota: 'variação das ações diluídas médias; negativo = recompra' });
  const p = piotroski(a0, a1);
  if (p.nota != null) add('piotroski', p.nota, 'pontos', { criterios: p.criterios, comparado: c.e1 });
  else out.push({ id: 'piotroski', valor: null, unidade: 'pontos', fonte: 'sec', data: e0, periodo: 'ano_fiscal', nota: 'não calculado: faltam ' + p.faltam.length + ' de 9 critérios no balanço', criterios: p.criterios });
  if (financeiro) out.push({ id: 'altman_z', valor: null, unidade: 'pontos', fonte: 'sec', data: e0, periodo: 'ano_fiscal', nota: 'não se aplica a bancos e seguradoras' });
  else {
    const z = altmanZ(a0, vm, fonte.moeda);
    if (z.z != null) add('altman_z', z.z, 'pontos', { zona: z.zona, nota: 'valor de mercado de ' + (vmFonte || 'fonte de mercado') + ' na data da consulta' });
    else out.push({ id: 'altman_z', valor: null, unidade: 'pontos', fonte: 'sec', data: e0, periodo: 'ano_fiscal', nota: 'não calculado: falta ' + z.falta.join(', ') });
  }
  return { fonte, metricas: out };
}

/* ---------------- Finnhub ---------------- */
// [id, chave do Finnhub, unidade, período]. Período: ttm, ano_fiscal, trimestre, 5a, 3a, 52s, atual.
export const MAPA_FINNHUB = [
  ['pl_ttm', 'peTTM', 'x', 'ttm'], ['pl_ano', 'peAnnual', 'x', 'ano_fiscal'], ['peg', 'pegTTM', 'x', 'ttm'], ['p_vp', 'pbQuarterly', 'x', 'trimestre'],
  ['p_receita', 'psTTM', 'x', 'ttm'], ['p_fcl', 'pfcfShareTTM', 'x', 'ttm'], ['ev_fcl', 'currentEv/freeCashFlowTTM', 'x', 'ttm'], ['p_caixa_op', 'pcfShareTTM', 'x', 'ttm'],
  ['p_vp_tangivel', 'ptbvQuarterly', 'x', 'trimestre'], ['valor_mercado', 'marketCapitalization', 'milhoes', 'atual'], ['ev', 'enterpriseValue', 'milhoes', 'atual'],
  ['margem_bruta', 'grossMarginTTM', '%', 'ttm'], ['margem_bruta', 'grossMarginAnnual', '%', 'ano_fiscal'], ['margem_bruta', 'grossMargin5Y', '%', '5a'],
  ['margem_operacional', 'operatingMarginTTM', '%', 'ttm'], ['margem_operacional', 'operatingMarginAnnual', '%', 'ano_fiscal'], ['margem_operacional', 'operatingMargin5Y', '%', '5a'],
  ['margem_liquida', 'netProfitMarginTTM', '%', 'ttm'], ['margem_liquida', 'netProfitMarginAnnual', '%', 'ano_fiscal'], ['margem_liquida', 'netProfitMargin5Y', '%', '5a'],
  ['margem_pre_ir', 'pretaxMarginTTM', '%', 'ttm'], ['margem_pre_ir', 'pretaxMargin5Y', '%', '5a'],
  ['roe', 'roeTTM', '%', 'ttm'], ['roe', 'roeRfy', '%', 'ano_fiscal'], ['roe', 'roe5Y', '%', '5a'],
  ['roa', 'roaTTM', '%', 'ttm'], ['roa', 'roaRfy', '%', 'ano_fiscal'], ['roa', 'roa5Y', '%', '5a'],
  ['roi', 'roiTTM', '%', 'ttm'], ['roi', 'roi5Y', '%', '5a'],
  ['cresc_receita', 'revenueGrowthTTMYoy', '%', 'ttm'], ['cresc_receita', 'revenueGrowthQuarterlyYoy', '%', 'trimestre'], ['cresc_receita', 'revenueGrowth3Y', '%', '3a'], ['cresc_receita', 'revenueGrowth5Y', '%', '5a'],
  ['cresc_lpa', 'epsGrowthTTMYoy', '%', 'ttm'], ['cresc_lpa', 'epsGrowthQuarterlyYoy', '%', 'trimestre'], ['cresc_lpa', 'epsGrowth3Y', '%', '3a'], ['cresc_lpa', 'epsGrowth5Y', '%', '5a'],
  ['cresc_ebitda', 'ebitdaCagr5Y', '%', '5a'], ['cresc_fcl', 'focfCagr5Y', '%', '5a'], ['cresc_capex', 'capexCagr5Y', '%', '5a'],
  ['cresc_vpa', 'bookValueShareGrowth5Y', '%', '5a'], ['cresc_dividendo', 'dividendGrowthRate5Y', '%', '5a'], ['cresc_margem_liq', 'netMarginGrowth5Y', '%', '5a'],
  ['liquidez_corrente', 'currentRatioQuarterly', 'x', 'trimestre'], ['liquidez_corrente', 'currentRatioAnnual', 'x', 'ano_fiscal'],
  ['liquidez_seca', 'quickRatioQuarterly', 'x', 'trimestre'], ['liquidez_seca', 'quickRatioAnnual', 'x', 'ano_fiscal'],
  ['divida_patrimonio', 'totalDebt/totalEquityQuarterly', 'x', 'trimestre'], ['divida_patrimonio', 'totalDebt/totalEquityAnnual', 'x', 'ano_fiscal'],
  ['divida_lp_patrimonio', 'longTermDebt/equityQuarterly', 'x', 'trimestre'],
  ['cobertura_juros', 'netInterestCoverageTTM', 'x', 'ttm'], ['cobertura_juros', 'netInterestCoverageAnnual', 'x', 'ano_fiscal'],
  ['giro_ativo', 'assetTurnoverTTM', 'x', 'ttm'], ['giro_ativo', 'assetTurnoverAnnual', 'x', 'ano_fiscal'],
  ['giro_estoque', 'inventoryTurnoverTTM', 'x', 'ttm'], ['giro_recebiveis', 'receivablesTurnoverTTM', 'x', 'ttm'],
  ['receita_funcionario', 'revenueEmployeeTTM', 'usd', 'ttm'], ['lucro_funcionario', 'netIncomeEmployeeTTM', 'usd', 'ttm'],
  ['dy', 'dividendYieldIndicatedAnnual', '%', 'atual'], ['dy', 'currentDividendYieldTTM', '%', 'ttm'], ['payout', 'payoutRatioTTM', '%', 'ttm'], ['dividendo_acao', 'dividendPerShareTTM', 'usd', 'ttm'],
  ['lpa', 'epsTTM', 'usd', 'ttm'], ['vpa', 'bookValuePerShareQuarterly', 'usd', 'trimestre'], ['caixa_op_acao', 'cashFlowPerShareTTM', 'usd', 'ttm'],
  ['receita_acao', 'revenuePerShareTTM', 'usd', 'ttm'], ['caixa_acao', 'cashPerSharePerShareQuarterly', 'usd', 'trimestre'], ['vpa_tangivel', 'tangibleBookValuePerShareQuarterly', 'usd', 'trimestre'],
  ['beta', 'beta', 'x', 'atual'], ['max_52s', '52WeekHigh', 'usd', '52s'], ['min_52s', '52WeekLow', 'usd', '52s'],
  ['retorno_52s', '52WeekPriceReturnDaily', '%', '52s'], ['retorno_26s', '26WeekPriceReturnDaily', '%', '26s'], ['retorno_13s', '13WeekPriceReturnDaily', '%', '13s'],
  ['retorno_ano', 'yearToDatePriceReturnDaily', '%', 'ano'], ['vs_sp500_52s', 'priceRelativeToS&P50052Week', '%', '52s'],
  ['volume_10d', '10DayAverageTradingVolume', 'milhoes_acoes', '10d'], ['volume_3m', '3MonthAverageTradingVolume', 'milhoes_acoes', '3m'],
];

const chaveSerie = (k) => {
  const base = k.replace(/(TTM|Annual|Quarterly|Rfy)$/, '');
  return base.charAt(0).toLowerCase() + base.slice(1);
};

/** Converte a resposta de /stock/metric. A data de referência vem da série do Finnhub quando ela existe. */
export function metricasFinnhub(j, consultadoEm) {
  const m = j?.metric || {}, serie = j?.series || {}, out = [];
  for (const [id, chave, unidade, periodo] of MAPA_FINNHUB) {
    const v = fin(m[chave]);
    if (v === null) continue;
    let data = null;
    if (/Annual$|Rfy$/.test(chave)) data = serie.annual?.[chaveSerie(chave)]?.[0]?.period || null;
    else if (/Quarterly$|TTM$/.test(chave)) data = serie.quarterly?.[chaveSerie(chave)]?.[0]?.period || null;
    const x = { id, valor: r4(v), unidade, fonte: 'finnhub', periodo, chave, data: /^\d{4}-\d{2}-\d{2}$/.test(String(data || '')) ? data : null, consultado: consultadoEm };
    if (id === 'max_52s' && /^\d{4}-\d{2}-\d{2}/.test(String(m['52WeekHighDate'] || ''))) x.quando = String(m['52WeekHighDate']).slice(0, 10);
    if (id === 'min_52s' && /^\d{4}-\d{2}-\d{2}/.test(String(m['52WeekLowDate'] || ''))) x.quando = String(m['52WeekLowDate']).slice(0, 10);
    out.push(x);
  }
  return out;
}

/* ---------------- TradingView ---------------- */
export const COLUNAS_TV = ['close', 'sector', 'market_cap_basic', 'total_revenue_ttm', 'gross_margin_ttm', 'operating_margin_ttm', 'net_margin_ttm', 'return_on_assets', 'return_on_equity', 'return_on_invested_capital', 'quick_ratio', 'current_ratio', 'debt_to_equity', 'enterprise_value_current', 'price_earnings_ttm', 'price_book_fq'];
const MAPA_TV = [
  ['margem_bruta', 'gross_margin_ttm', '%', 'ttm'], ['margem_operacional', 'operating_margin_ttm', '%', 'ttm'], ['margem_liquida', 'net_margin_ttm', '%', 'ttm'],
  ['roa', 'return_on_assets', '%', 'ttm'], ['roe', 'return_on_equity', '%', 'ttm'], ['roic', 'return_on_invested_capital', '%', 'ttm'],
  ['liquidez_seca', 'quick_ratio', 'x', 'trimestre'], ['liquidez_corrente', 'current_ratio', 'x', 'trimestre'], ['divida_patrimonio', 'debt_to_equity', 'x', 'trimestre'],
  ['pl_ttm', 'price_earnings_ttm', 'x', 'ttm'], ['p_vp', 'price_book_fq', 'x', 'trimestre'],
];
export function metricasTv(row, colunas, consultadoEm) {
  const d = Array.isArray(row?.d) ? row.d : [], g = (k) => { const i = colunas.indexOf(k); return i < 0 ? null : d[i]; }, out = [];
  for (const [id, col, unidade, periodo] of MAPA_TV) {
    const v = fin(g(col));
    if (v !== null) out.push({ id, valor: r4(v), unidade, fonte: 'tradingview', periodo, chave: col, data: null, consultado: consultadoEm });
  }
  const ev = fin(g('enterprise_value_current')), rec = fin(g('total_revenue_ttm'));
  if (ev !== null && rec > 0) out.push({ id: 'ev_receita', valor: r4(ev / rec), unidade: 'x', fonte: 'tradingview', periodo: 'ttm', chave: 'enterprise_value_current/total_revenue_ttm', data: null, consultado: consultadoEm });
  return { metricas: out, setor: typeof g('sector') === 'string' ? g('sector') : null, valorMercado: fin(g('market_cap_basic')) };
}

/* ---------------- Junção ---------------- */
export const CATALOGO = {
  receita: ['Receita', 'balanco'], lucro_liquido: ['Lucro líquido', 'balanco'], fcf: ['Fluxo de caixa livre', 'balanco'], divida_liquida: ['Dívida líquida', 'balanco'],
  valor_mercado: ['Valor de mercado', 'valuation'], ev: ['Valor da empresa (EV)', 'valuation'], pl_ttm: ['P/L', 'valuation'], pl_ano: ['P/L do ano fiscal', 'valuation'], peg: ['PEG', 'valuation'],
  p_vp: ['P/VP', 'valuation'], p_vp_tangivel: ['P/VP tangível', 'valuation'], p_receita: ['Preço / receita', 'valuation'], ev_receita: ['EV / receita', 'valuation'],
  p_fcl: ['Preço / caixa livre', 'valuation'], ev_fcl: ['EV / caixa livre', 'valuation'], p_caixa_op: ['Preço / caixa operacional', 'valuation'],
  margem_bruta: ['Margem bruta', 'rentabilidade'], margem_operacional: ['Margem operacional', 'rentabilidade'], margem_liquida: ['Margem líquida', 'rentabilidade'],
  margem_pre_ir: ['Margem antes do IR', 'rentabilidade'], margem_fcf: ['Margem de caixa livre', 'rentabilidade'], pd_receita: ['P&D sobre receita', 'rentabilidade'],
  roe: ['ROE', 'rentabilidade'], roa: ['ROA', 'rentabilidade'], roic: ['ROIC', 'rentabilidade'], roi: ['ROI', 'rentabilidade'],
  cresc_receita_ano: ['Crescimento da receita no ano', 'crescimento'], cresc_lucro_ano: ['Crescimento do lucro no ano', 'crescimento'],
  cresc_receita: ['Crescimento da receita', 'crescimento'], cresc_lpa: ['Crescimento do lucro por ação', 'crescimento'], cresc_ebitda: ['Crescimento do EBITDA (ao ano)', 'crescimento'],
  cresc_fcl: ['Crescimento do caixa livre (ao ano)', 'crescimento'], cresc_capex: ['Crescimento do investimento (ao ano)', 'crescimento'], cresc_vpa: ['Crescimento do VPA (ao ano)', 'crescimento'],
  cresc_dividendo: ['Crescimento do dividendo (ao ano)', 'crescimento'], cresc_margem_liq: ['Evolução da margem líquida (ao ano)', 'crescimento'],
  liquidez_corrente: ['Liquidez corrente', 'solidez'], liquidez_seca: ['Liquidez seca', 'solidez'], divida_patrimonio: ['Dívida / patrimônio', 'solidez'],
  divida_lp_patrimonio: ['Dívida longa / patrimônio', 'solidez'], passivo_ativo: ['Passivo / ativo', 'solidez'], cobertura_juros: ['Cobertura de juros', 'solidez'],
  piotroski: ['Piotroski F-score', 'solidez'], altman_z: ['Altman Z', 'solidez'],
  giro_ativo: ['Giro do ativo', 'eficiencia'], giro_estoque: ['Giro do estoque', 'eficiencia'], giro_recebiveis: ['Giro dos recebíveis', 'eficiencia'],
  fco_lucro: ['Caixa operacional / lucro', 'eficiencia'], capex_receita: ['Investimento / receita', 'eficiencia'], diluicao: ['Diluição de ações no ano', 'eficiencia'],
  receita_funcionario: ['Receita por funcionário', 'eficiencia'], lucro_funcionario: ['Lucro por funcionário', 'eficiencia'],
  dy: ['Dividend yield', 'dividendos'], payout: ['Payout', 'dividendos'], dividendo_acao: ['Dividendo por ação', 'dividendos'],
  lpa: ['Lucro por ação', 'por_acao'], vpa: ['Valor patrimonial por ação', 'por_acao'], vpa_tangivel: ['VPA tangível', 'por_acao'], caixa_op_acao: ['Caixa operacional por ação', 'por_acao'],
  receita_acao: ['Receita por ação', 'por_acao'], caixa_acao: ['Caixa por ação', 'por_acao'],
  beta: ['Beta', 'preco'], max_52s: ['Máxima de 52 semanas', 'preco'], min_52s: ['Mínima de 52 semanas', 'preco'], retorno_52s: ['Retorno em 52 semanas', 'preco'],
  retorno_26s: ['Retorno em 26 semanas', 'preco'], retorno_13s: ['Retorno em 13 semanas', 'preco'], retorno_ano: ['Retorno no ano', 'preco'],
  vs_sp500_52s: ['Contra o S&P 500 em 52 semanas', 'preco'], volume_10d: ['Volume médio de 10 dias', 'preco'], volume_3m: ['Volume médio de 3 meses', 'preco'],
};
export const GRUPOS = [['balanco', 'Balanço oficial (SEC)'], ['valuation', 'Preço e múltiplos'], ['rentabilidade', 'Rentabilidade e margens'], ['crescimento', 'Crescimento'],
  ['solidez', 'Solidez e risco de balanço'], ['eficiencia', 'Eficiência e qualidade do lucro'], ['dividendos', 'Dividendos'], ['por_acao', 'Por ação'], ['preco', 'Preço, risco e volume']];
const ORDEM_PERIODO = ['ano_fiscal', 'ttm', 'trimestre', 'atual', '3a', '5a', '52s', '26s', '13s', 'ano', '10d', '3m'];
const PRIORIDADE = { sec: 0, finnhub: 1, tradingview: 2 };

/** Diferença relevante entre duas fontes do mesmo período. */
export function divergem(a, b, unidade) {
  if (a == null || b == null) return false;
  const abs = Math.abs(a - b), rel = abs / Math.max(Math.abs(a), Math.abs(b), 1e-9);
  if (unidade === '%') return abs > 2 && rel > 0.1;
  if (unidade === 'pontos') return abs >= 1;
  return rel > 0.15;
}

/** Junta as três fontes. Uma linha por métrica e período; a fonte principal segue SEC > Finnhub > TradingView. */
export function juntar(listas) {
  const mapa = new Map();
  for (const x of listas.flat()) {
    const k = x.id + '|' + x.periodo;
    if (!mapa.has(k)) mapa.set(k, []);
    mapa.get(k).push(x);
  }
  const linhas = [];
  for (const itens of mapa.values()) {
    itens.sort((a, b) => (a.valor == null) - (b.valor == null) || PRIORIDADE[a.fonte] - PRIORIDADE[b.fonte]);
    const [p, ...resto] = itens;
    const cat = CATALOGO[p.id];
    if (!cat) continue;
    const conferencia = resto.filter((x) => x.valor != null).map((x) => ({ fonte: x.fonte, valor: x.valor, data: x.data, consultado: x.consultado || null }));
    // Só compara anos fiscais da mesma data de fechamento (uma fonte pode ainda estar no ano anterior).
    const mesmoPeriodo = (c) => p.periodo !== 'ano_fiscal' || (p.data && c.data && Math.abs(Date.parse(p.data) - Date.parse(c.data)) <= 40 * DIA);
    linhas.push({ ...p, nome: cat[0], grupo: cat[1], conferencia, divergente: conferencia.some((c) => mesmoPeriodo(c) && divergem(p.valor, c.valor, p.unidade)) });
  }
  const ordemId = Object.keys(CATALOGO);
  linhas.sort((a, b) => ordemId.indexOf(a.id) - ordemId.indexOf(b.id) || ORDEM_PERIODO.indexOf(a.periodo) - ORDEM_PERIODO.indexOf(b.periodo));
  return GRUPOS.map(([id, titulo]) => ({ id, titulo, metricas: linhas.filter((l) => l.grupo === id) })).filter((g) => g.metricas.length);
}

/* ---------------- Coleta ---------------- */
async function cikDoTicker(tk, fetcher) {
  const cache = globalThis.caches?.default, chave = new Request('https://cache.local/sec-tickers-v1510');
  let mapa = cache ? await cache.match(chave).catch(() => null) : null;
  let tab;
  if (mapa) tab = await mapa.json();
  else {
    const r = await fetcher('https://www.sec.gov/files/company_tickers.json', { headers: { 'User-Agent': UA_SEC, Accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
    if (!r.ok) throw new Error('SEC tickers ' + r.status);
    const raw = await r.json();
    tab = {};
    for (const x of Object.values(raw || {})) if (x?.ticker && x?.cik_str) tab[String(x.ticker).toUpperCase()] = { cik: String(x.cik_str).padStart(10, '0'), nome: String(x.title || '').slice(0, 140) };
    if (cache) await cache.put(chave, new Response(JSON.stringify(tab), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=604800' } })).catch(() => {});
  }
  return tab[tk] || tab[tk.replace('.', '-')] || tab[tk.replace('-', '.')] || null;
}

async function secFacts(cik, fetcher) {
  const r = await fetcher('https://data.sec.gov/api/xbrl/companyfacts/CIK' + cik + '.json', { headers: { 'User-Agent': UA_SEC, Accept: 'application/json' }, signal: AbortSignal.timeout(16000) });
  if (!r.ok) throw new Error('SEC companyfacts ' + r.status);
  const txt = await r.text();
  if (txt.length > 45_000_000) throw new Error('arquivo XBRL acima do limite');
  const j = JSON.parse(txt);
  if (Number(j?.cik) !== Number(cik) || !j.facts) throw new Error('XBRL inválido');
  return j.facts;
}

async function finnhubMetric(tk, token, fetcher) {
  const r = await fetcher('https://finnhub.io/api/v1/stock/metric?symbol=' + encodeURIComponent(tk) + '&metric=all', { headers: { 'X-Finnhub-Token': token, Accept: 'application/json' }, signal: AbortSignal.timeout(9000), redirect: 'manual' });
  if (!r.ok) throw new Error('Finnhub ' + r.status);
  return r.json();
}

/** Scanner do TradingView. Coluna que o scanner não conhece é retirada e o pedido refeito (até 4 vezes). */
export async function tvScan(tk, fetcher, colunas = COLUNAS_TV) {
  let cols = [...colunas];
  for (let i = 0; i < 5; i++) {
    const r = await fetcher('https://scanner.tradingview.com/america/scan', {
      method: 'POST', signal: AbortSignal.timeout(9000),
      headers: { 'Content-Type': 'application/json', 'User-Agent': UA_WEB, Origin: 'https://www.tradingview.com', Referer: 'https://www.tradingview.com/' },
      body: JSON.stringify({ symbols: { tickers: ['NASDAQ:' + tk, 'NYSE:' + tk, 'AMEX:' + tk], query: { types: [] } }, columns: cols }),
    });
    const txt = await r.text();
    let j = null;
    try { j = JSON.parse(txt); } catch (_) {}
    if (r.ok && Array.isArray(j?.data)) {
      const ordem = ['NASDAQ', 'NYSE', 'AMEX'];
      const row = j.data.filter((x) => String(x?.s || '').split(':')[1] === tk).sort((a, b) => ordem.indexOf(a.s.split(':')[0]) - ordem.indexOf(b.s.split(':')[0]))[0];
      return { row: row || null, colunas: cols, retiradas: colunas.filter((c) => !cols.includes(c)) };
    }
    const desconhecida = /Unknown field "?([A-Za-z0-9_.|\[\]]+)"?/i.exec(String(j?.error || txt))?.[1];
    if (r.status === 400 && desconhecida && cols.includes(desconhecida)) { cols = cols.filter((c) => c !== desconhecida); continue; }
    throw new Error('TradingView ' + r.status);
  }
  throw new Error('TradingView: colunas demais recusadas');
}

const FINANCEIROS = /^(Finance|Financial|Financials)$/i;

export async function coletar(tk, { token = '', fetcher = fetch, agora = Date.now() } = {}) {
  const consultado = new Date(agora).toISOString();
  const fontes = { sec: { ok: false }, finnhub: { ok: false }, tradingview: { ok: false } };
  const [rc, rf, rt] = await Promise.allSettled([
    cikDoTicker(tk, fetcher).then(async (id) => (id ? { id, facts: await secFacts(id.cik, fetcher) } : null)),
    String(token || '').length >= 10 ? finnhubMetric(tk, token, fetcher) : Promise.reject(new Error('sem chave do Finnhub no servidor')),
    tvScan(tk, fetcher),
  ]);
  let fin = [], tv = { metricas: [], setor: null, valorMercado: null };
  if (rf.status === 'fulfilled' && rf.value?.metric && Object.keys(rf.value.metric).length) {
    fin = metricasFinnhub(rf.value, consultado);
    fontes.finnhub = { ok: fin.length > 0, consultado_em: consultado, campos: fin.length };
  } else fontes.finnhub = { ok: false, erro: rf.status === 'rejected' ? String(rf.reason?.message || rf.reason).slice(0, 120) : 'sem métricas para o código' };
  if (rt.status === 'fulfilled' && rt.value.row) {
    tv = metricasTv(rt.value.row, rt.value.colunas, consultado);
    fontes.tradingview = { ok: tv.metricas.length > 0, consultado_em: consultado, simbolo: rt.value.row.s, campos: tv.metricas.length, colunas_recusadas: rt.value.retiradas };
  } else fontes.tradingview = { ok: false, erro: rt.status === 'rejected' ? String(rt.reason?.message || rt.reason).slice(0, 120) : 'código não encontrado no scanner' };
  // Valor de mercado para o Altman Z: Finnhub (milhões de US$) ou TradingView (US$), na data da consulta.
  const vmFin = fin.find((x) => x.id === 'valor_mercado')?.valor;
  const vm = vmFin > 0 ? vmFin * 1e6 : tv.valorMercado > 0 ? tv.valorMercado : null;
  const vmFonte = vmFin > 0 ? 'Finnhub' : tv.valorMercado > 0 ? 'TradingView' : null;
  let sec = { fonte: null, metricas: [] }, nome = null, cik = null;
  if (rc.status === 'fulfilled' && rc.value) {
    cik = rc.value.id.cik; nome = rc.value.id.nome;
    sec = metricasSec(rc.value.facts, { cik, vm, vmFonte, financeiro: FINANCEIROS.test(String(tv.setor || '')) });
    fontes.sec = sec.fonte ? { ok: true, ...sec.fonte } : { ok: false, erro: 'sem balanço anual aceito na SEC' };
  } else fontes.sec = { ok: false, erro: rc.status === 'rejected' ? String(rc.reason?.message || rc.reason).slice(0, 120) : 'código não encontrado na SEC' };
  // A moeda do balanço SEC pode não ser dólar (20-F). Valores em moeda ficam marcados com a moeda certa.
  const moedaSec = sec.fonte?.moeda || 'USD';
  for (const x of sec.metricas) if (x.unidade === 'moeda') x.moeda = moedaSec;
  const grupos = juntar([sec.metricas, fin, tv.metricas]);
  const total = grupos.reduce((n, g) => n + g.metricas.filter((m) => m.valor != null).length, 0);
  return { ok: total > 0, versao: VERSAO_METRICAS_EUA, ticker: tk, nome, cik, setor: tv.setor, gerado_em: consultado, total, fontes, grupos };
}

export async function metricasEuaRotaV1510(req, env, E, fetcher = fetch) {
  const u = new URL(req.url);
  const tk = limparTicker(u.searchParams.get('ticker'));
  if (!tk || [...u.searchParams.keys()].some((k) => k !== 'ticker')) return E({ ok: false, erro: 'ticker_invalido', versao: VERSAO_METRICAS_EUA }, req, env, 400, 'no-store');
  const cache = globalThis.caches?.default;
  const chave = new Request(u.origin + '/v1/metricas-eua?ticker=' + tk + '&v=' + VERSAO_METRICAS_EUA);
  if (cache) {
    const hit = await cache.match(chave).catch(() => null);
    if (hit) return E(await hit.json(), req, env, 200, 'public, max-age=3600');
  }
  try {
    const body = await coletar(tk, { token: env?.FINNHUB_API_KEY, fetcher });
    // Só guarda resposta com as três fontes respondendo; parcial fica 30 min para tentar de novo.
    const completo = body.fontes.sec.ok && body.fontes.finnhub.ok && body.fontes.tradingview.ok;
    const ttl = body.ok ? (completo ? 43200 : 1800) : 0;
    if (cache && ttl) await cache.put(chave, new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=' + ttl } })).catch(() => {});
    return E(body, req, env, body.ok ? 200 : 502, body.ok ? 'public, max-age=' + Math.min(ttl, 3600) : 'no-store');
  } catch (e) {
    return E({ ok: false, versao: VERSAO_METRICAS_EUA, ticker: tk, erro: String(e?.message || e).slice(0, 160) }, req, env, 502, 'no-store');
  }
}
