'use strict';
// v1685 — Dados do Guia por setor (aba "Setor" da ficha e selos dos Rankings). Só fontes públicas; nada de Supabase.
//  BR  : cvm-historico.json (10 anos, DFP) + DFP: custo das vendas, despesa financeira, perda de crédito, carteira, provisão e seguros
//        Bacen IF.data (calote, Basileia e capital por banco) · SUSEP SES (prêmio, sinistro e comissão das seguradoras das holdings)
//  EUA : SEC EDGAR XBRL companyfacts (10-K/20-F), 10 anos, conceitos por setor
// Valores em milhões da moeda do balanço. Falhou uma fonte: mantém o que já existia e registra em "advertencias".
const fs = require('node:fs'), path = require('node:path');
const { createInflateRaw } = require('node:zlib'), readline = require('node:readline'), { Readable } = require('node:stream');
const { linhas, numero, versoes, membro } = require('./cvm-historico.cjs');
const M = require('../src/analysis/guia-setor-motor-v1685.js');
const D = path.resolve(__dirname, '../dados-publicos'), ler = (f) => { try { return JSON.parse(fs.readFileSync(path.join(D, f), 'utf8')); } catch { return null; } };
const UA = { 'User-Agent': 'DiarioTraderQuant/1.0 (contato@diariotrader.app)', Accept: 'application/json' };
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(), cn = (x) => String(x || '').replace(/\D/g, '');
const mi = (x) => (Number.isFinite(x) ? (Math.abs(x) >= 1e8 ? Math.round(x / 1e6) : Math.round(x / 1e4) / 100) : undefined), espera = (ms) => new Promise((r) => setTimeout(r, ms));
const r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : undefined);
const limpa = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null));
const ultimo = (r) => norm(r.ORDEM_EXERC) === 'ultimo', esc = (r) => (/^mil$/i.test(r.ESCALA_MOEDA || '') ? 1000 : 1);
async function json(u, h = UA, n = 3) { let e; for (let i = 0; i < n; i++) { try { const r = await fetch(u, { headers: h, signal: AbortSignal.timeout(90000) }); if (r.status === 404) return null; if (r.ok) return await r.json(); e = Error('HTTP ' + r.status); e.status = r.status; if (r.status === 403) throw e; } catch (x) { e = x; if (x.status === 403) throw x; } await espera(3000 * (i + 1)); } throw e; }

/* ---------- CVM: o que falta no histórico ---------- */
const RE_PERDA = /perda.{0,25}(esperada|credito|nao recuperab.*credito|ativos financeiros)|provis.{0,40}(credito|perda.*(credito|risco)|devedores duvidosos|liquidacao duvidosa)/, RE_NAO_PERDA = /demais ativos|outros ativos|recupera[cç]ao de|passivo|garantia/;
function extraDre(texto, alvo, ano, fin, out) {
  const v = versoes(texto), perdas = new Map();
  for (const r of linhas(texto)) {
    const c = cn(r.CNPJ_CIA); if (!alvo.has(c) || !ultimo(r) || Number(r.VERSAO) !== v.get(c) || r.DT_FIM_EXERC.slice(0, 4) !== String(ano)) continue;
    const n = numero(r.VL_CONTA); if (n == null) continue; const x = n * esc(r), ds = norm(r.DS_CONTA), cd = r.CD_CONTA, o = out(c, ano); if (!o) continue;
    if (cd === '3.02' && /^custo/.test(ds) && x) o.cpv = mi(Math.abs(x));
    else if (/^3\.0[68]\.02$/.test(cd) && /^despesas financeiras/.test(ds) && x) o.jur = mi(Math.abs(x));
    else if (/^3\.0[1-4](\.\d\d)+$/.test(cd) && /^receitas? (de|com) (contratos? de )?(seguro|resseguro)s?$/.test(ds) && x > 0) o.rcs = mi(x) + (o.rcs || 0);
    else if (/^3\.0[1-4](\.\d\d)+$/.test(cd) && /^despesas?( liquidas)? (de|com) (servicos de |contratos? de )?(seguros?|resseguros?)/.test(ds) && x < 0) o.dcs = (o.dcs || 0) + mi(-x);
    if (fin.has(c) && /^3\.0[2-4]\.\d\d/.test(cd) && RE_PERDA.test(ds) && !RE_NAO_PERDA.test(ds) && x < 0) (perdas.get(c) || perdas.set(c, []).get(c)).push({ cd, x: -x });
  }
  for (const [c, l] of perdas) out(c, ano).pdd = mi(Math.max(...l.map((a) => a.x)));
}
function extraBpa(texto, ano, fin, out) {
  const v = versoes(texto), cart = new Map(), prov = new Map();
  for (const r of linhas(texto)) {
    const c = cn(r.CNPJ_CIA); if (!fin.has(c) || !ultimo(r) || Number(r.VERSAO) !== v.get(c) || r.DT_REFER.slice(0, 4) !== String(ano)) continue;
    const n = numero(r.VL_CONTA); if (n == null) continue; const x = n * esc(r), ds = norm(r.DS_CONTA);
    if (/provis/.test(ds) && x < 0) prov.set(c, Math.max(prov.get(c) || 0, -x));
    else if (/^(operacoes de credito|emprestimos e (adiantamentos|financiamentos)|carteira de credito|emprestimos$|creditos? a clientes)/.test(ds) && !/interfinanc|instituicoes/.test(ds)) cart.set(c, Math.max(cart.get(c) || 0, x));
  }
  for (const [c, x] of cart) if (x > 0) { const o = out(c, ano); if (o) { o.cart = mi(x); if (prov.get(c) > 0) o.prov = mi(prov.get(c)); } }
}

/* ---------- Bacen IF.data ---------- */
const IF = 'https://olinda.bcb.gov.br/olinda/servico/IFDATA/versao/v1/odata/';
const ifv = async (am, tipo, rel) => (await json(IF + `IfDataValores(AnoMes=@AnoMes,TipoInstituicao=@TipoInstituicao,Relatorio=@Relatorio)?@AnoMes=${am}&@TipoInstituicao=${tipo}&@Relatorio='${rel}'&$format=json`))?.value || [];
async function calotes(fin, adv) {
  const out = {}, d = new Date(); let y = d.getUTCFullYear(), m = d.getUTCMonth() + 1; m -= ((m - 1) % 3) + 1; if (m <= 0) { m += 12; y--; }
  for (let t = 0; t < 4; t++) {
    const am = String(y) + String(m).padStart(2, '0'); m -= 3; if (m <= 0) { m += 12; y--; }
    try {
      const cad = (await json(IF + 'IfDataCadastro(AnoMes=@AnoMes)?@AnoMes=' + am + '&$format=json'))?.value || []; if (!cad.length) continue;
      const raizes = new Map(); for (const c of cad) for (const [k, cod] of [[c.CnpjInstituicaoLider, c.CodConglomeradoFinanceiro], [c.CnpjInstituicaoLider, c.CodConglomeradoPrudencial], [c.CodInst, c.CodConglomeradoFinanceiro], [c.CodInst, c.CodConglomeradoPrudencial], [c.CodInst, c.CodInst]]) { const r = cn(k).slice(0, 8); if (r.length === 8 && cod) (raizes.get(r) || raizes.set(r, new Set()).get(r)).add(String(cod)); }
      const soma = new Map(); let nomes = new Set();
      for (const tipo of ['2', '1']) { for (const rel of ['11', '13']) for (const v of await ifv(am, tipo, rel)) {
        const cod = String(v.CodInst), nm = norm(v.NomeColuna), g = norm(v.Grupo || ''), s = Number(v.Saldo); if (!Number.isFinite(s)) continue; nomes.add(rel + ':' + (v.Grupo || '') + '>' + v.NomeColuna);
        const o = soma.get(cod) || soma.set(cod, { venc: 0, tot: 0, tipo }).get(cod); if (o.tipo !== tipo) continue;
        if (/^vencido a partir de 15 dias/.test(nm)) o.venc += s; else if (/^total da carteira de pessoa/.test(nm) || /^total da carteira de pessoa/.test(g)) o.tot += s; }
        if ([...soma.values()].some((o) => o.tot > 0)) break; }
      if (process.env.GUIA_LOG) { console.log('IF.data', am, 'colunas', [...nomes].filter((n) => /venc|total/i.test(n)).slice(0, 30).join(' | ')); console.log('cad ex', JSON.stringify(cad.find((c) => /60872504|60701190/.test(JSON.stringify(c))) || cad[0])); }
      for (const c of fin) for (const cod of raizes.get(c.slice(0, 8)) || []) { const o = soma.get(cod); if (o?.tot > 0 && o.venc >= 0 && o.venc < o.tot) { out[c] = { calote: r2(o.venc / o.tot * 100), data: am.slice(4) + '/' + am.slice(0, 4), carteira: mi(o.tot * (o.tot < 1e10 ? 1000 : 1)) }; break; } }
      if (Object.keys(out).length >= 5) break;
    } catch (e) { adv.push('IF.data ' + am + ': ' + e.message); }
  }
  return out;
}

/* ---------- SUSEP: Ses_seguros.csv lido de dentro do ZIP, em fluxo ---------- */
const SUSEP = 'https://www2.susep.gov.br/redarq.asp?arq=BaseCompleta%2ezip';
const faixa = async (de, ate) => { const r = await fetch(SUSEP, { headers: { Range: 'bytes=' + de + '-' + ate }, signal: AbortSignal.timeout(900000) }); if (r.status !== 206) throw Error('SUSEP HTTP ' + r.status); return r; };
const HOLD = { BBSE3: { nome: 'Brasilseg', re: /brasilseg/ }, PSSA3: { nome: 'Porto Seguro Cia', re: /^porto seguro (companhia|cia)/ }, CXSE3: { nome: 'Caixa Residencial e Vida', re: /caixa (seguradora|residencial|vida)|^cnp seguros|xs[23] / } };
async function susep(adv) {
  const out = {}; try {
    const h = await faixa(0, 10), tam = Number(h.headers.get('content-range').split('/')[1]); await h.arrayBuffer();
    const t = Buffer.from(await (await faixa(tam - 65536, tam - 1)).arrayBuffer()); let p = t.length - 22; while (p >= 0 && t.readUInt32LE(p) !== 0x06054b50) p--;
    const dir = Buffer.from(await (await faixa(t.readUInt32LE(p + 16), t.readUInt32LE(p + 16) + t.readUInt32LE(p + 12) - 1)).arrayBuffer()), arq = {};
    for (let i = 0; i + 46 <= dir.length && dir.readUInt32LE(i) === 0x02014b50;) { const nl = dir.readUInt16LE(i + 28); arq[dir.subarray(i + 46, i + 46 + nl).toString('latin1').toLowerCase()] = { of: dir.readUInt32LE(i + 42), c: dir.readUInt32LE(i + 20) }; i += 46 + nl + dir.readUInt16LE(i + 30) + dir.readUInt16LE(i + 32); }
    if (process.env.GUIA_LOG) console.log('SUSEP', Object.entries(arq).map(([k, v]) => k + ' ' + (v.c / 1e6).toFixed(1)).join(' | '));
    async function* csv(nome) { const a = arq[nome]; if (!a) throw Error('sem ' + nome); const l = Buffer.from(await (await faixa(a.of, a.of + 29)).arrayBuffer()), ini = a.of + 30 + l.readUInt16LE(26) + l.readUInt16LE(28); const r = await faixa(ini, ini + a.c - 1); const rl = readline.createInterface({ input: Readable.fromWeb(r.body).pipe(createInflateRaw()).setEncoding('latin1') }); let cab = null; for await (const ln of rl) { const c = ln.split(';').map((x) => x.replace(/^"|"$/g, '').trim()); if (!cab) { cab = c.map(norm); if (process.env.GUIA_LOG) console.log(nome, cab.join(',')); continue; } yield Object.fromEntries(cab.map((k, i) => [k, c[i]])); } }
    const cod = new Map(); for await (const r of csv('ses_cias.csv')) for (const [tk, x] of Object.entries(HOLD)) if (x.re.test(norm(r.noenti))) { cod.set(r.coenti, tk); if (process.env.GUIA_LOG) console.log('cia', tk, r.coenti, r.noenti); }
    const fim = new Date().getUTCFullYear() - 1;
    for await (const r of csv('ses_seguros.csv')) { const tk = cod.get(r.coenti); if (!tk) continue; const y = +String(r.damesano).slice(0, 4); if (y < fim - 9 || y > fim) continue; const e = (out[tk] ||= { nome: HOLD[tk].nome, a: {} }), a = (e.a[y] ||= { prem: 0, sin: 0, com: 0 }); a.prem += numero(r.premio_ganho) || 0; a.sin += numero(r.sinistro_corrido ?? r.sinistro_ocorrido) || 0; a.com += numero(r.desp_com) || 0; }
    for (const e of Object.values(out)) for (const y of Object.keys(e.a)) { for (const k of ['prem', 'sin', 'com']) e.a[y][k] = mi(e.a[y][k]); if (!(e.a[y].prem > 50)) delete e.a[y]; }
  } catch (e) { adv.push('SUSEP: ' + e.message); } return out;
}

/* ---------- SEC ---------- */
const TG = { rec: ['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'RevenuesNetOfInterestExpense', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'SalesRevenueNet', 'i:Revenue'], luc: ['NetIncomeLoss', 'NetIncomeLossAvailableToCommonStockholdersBasic', 'ProfitLoss', 'i:ProfitLossAttributableToOwnersOfParent', 'i:ProfitLoss'], ebit: ['OperatingIncomeLoss', 'i:ProfitLossFromOperatingActivities'], da: ['DepreciationDepletionAndAmortization', 'DepreciationAmortizationAndAccretionNet', 'DepreciationAndAmortization', 'i:DepreciationAndAmortisationExpense'], fco: ['NetCashProvidedByUsedInOperatingActivities', 'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations', 'i:CashFlowsFromUsedInOperatingActivities'], cap: ['PaymentsToAcquirePropertyPlantAndEquipment', 'PaymentsToAcquireProductiveAssets', 'PaymentsForCapitalImprovements', 'i:PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities'], dvd: ['PaymentsOfDividendsCommonStock', 'PaymentsOfDividends', 'i:DividendsPaidClassifiedAsFinancingActivities'], at: ['@Assets', '@i:Assets'], pl: ['@StockholdersEquity', '@StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest', '@i:EquityAttributableToOwnersOfParent', '@i:Equity'], cx: ['@CashAndCashEquivalentsAtCarryingValue', '@CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents', '@i:CashAndCashEquivalents'], ac: ['#WeightedAverageNumberOfDilutedSharesOutstanding', '#i:AdjustedWeightedAverageShares'], jur: ['InterestExpense', 'InterestExpenseNonoperating', 'InterestAndDebtExpense', 'InterestExpenseDebt', 'InterestPaidNet', 'InterestPaid', 'i:FinanceCosts'] };
const POR = { bancos: { nii: ['InterestIncomeExpenseNet'], nie: ['NoninterestExpense'], pdd: ['ProvisionForLoanLeaseAndOtherLosses', 'ProvisionForLoanAndLeaseLosses', 'ProvisionForCreditLosses', 'FinancingReceivableCreditLossExpenseReversal', 'ProvisionForLoanLossesExpensed'], cart: ['@FinancingReceivableExcludingAccruedInterestBeforeAllowanceForCreditLoss', '@LoansAndLeasesReceivableNetOfDeferredIncome', '@NotesReceivableGross', '@FinancingReceivableBeforeAllowanceForCreditLossFeeAndLoanInProcess', '@LoansAndLeasesReceivableGrossCarryingAmount'], prov: ['@FinancingReceivableAllowanceForCreditLossExcludingAccruedInterest', '@FinancingReceivableAllowanceForCreditLosses', '@LoansAndLeasesReceivableAllowance'], wo: ['FinancingReceivableExcludingAccruedInterestAllowanceForCreditLossWriteoffAfterRecovery', 'AllowanceForLoanAndLeaseLossesWriteoffsNet'] }, seguros: { prem: ['PremiumsEarnedNet', 'PremiumsEarnedNetPropertyAndCasualty'], sin: ['PolicyholderBenefitsAndClaimsIncurredNet', 'LiabilityForUnpaidClaimsAndClaimsAdjustmentExpenseIncurredClaims1'], aqc: ['DeferredPolicyAcquisitionCostAmortizationExpense', 'DeferredPolicyAcquisitionCostsAmortizationExpense'], adm: ['OtherUnderwritingExpense', 'GeneralAndAdministrativeExpense', 'SellingGeneralAndAdministrativeExpense'] }, varejo: { cpv: ['CostOfGoodsAndServicesSold', 'CostOfRevenue', 'CostOfGoodsSold', 'CostOfGoodsAndServiceExcludingDepreciationDepletionAndAmortization', 'i:CostOfSales'], est: ['@InventoryNet', '@InventoryFinishedGoodsNetOfReserves', '@i:Inventories'], recb: ['@AccountsReceivableNetCurrent', '@ReceivablesNetCurrent'], forn: ['@AccountsPayableCurrent', '@AccountsPayableTradeCurrent'] }, software: { sbc: ['ShareBasedCompensation', 'i:AdjustmentsForSharebasedPayments'], cpv: ['CostOfRevenue', 'CostOfGoodsAndServicesSold', 'i:CostOfSales'] }, ciclicas: { cpv: ['CostOfGoodsAndServicesSold', 'CostOfRevenue', 'CostOfGoodsSold', 'i:CostOfSales'] }, imoveis: { dre: ['DepreciationDepletionAndAmortization', 'DepreciationAndAmortization', 'RealEstateInvestmentPropertyDepreciation', 'DepreciationAmortizationAndAccretionNet'], gan: ['GainLossOnSaleOfProperties', 'GainLossOnSaleOfRealEstateInvestmentProperty', 'GainsLossesOnSalesOfInvestmentRealEstate', 'GainLossOnDispositionOfAssets'], imp: ['ImpairmentOfRealEstate', 'ImpairmentOfLongLivedAssetsHeldForUse'] }, utilities: {}, geral: {} };
const DIVT = ['LongTermDebt', 'DebtLongtermAndShorttermCombinedAmount', 'LongTermDebtAndCapitalLeaseObligationsIncludingCurrentMaturities', 'i:Borrowings'], DIVP = [['LongTermDebtNoncurrent', 'LongTermDebtAndCapitalLeaseObligations', 'SeniorLongTermNotes'], ['LongTermDebtCurrent', 'DebtCurrent', 'LongTermDebtAndCapitalLeaseObligationsCurrent'], ['ShortTermBorrowings', 'CommercialPaper']];
const FORM = /^(10-K|20-F|40-F)/;
/** Série anual do conceito por fim de exercício (o arquivo mais novo vence). '@' = saldo de balanço, '#' = ações, 'i:' = IFRS. */
function serie(f, tag, moeda) {
  const saldo = tag[0] === '@', ac = tag[0] === '#'; let t = tag.replace(/^[@#]/, ''); const ns = t.startsWith('i:') ? 'ifrs-full' : 'us-gaap'; t = t.replace(/^i:/, '');
  const us = f?.[ns]?.[t]?.units; if (!us) return null; const u = ac ? 'shares' : moeda; if (!us[u]) return null; const o = {}, f2 = {};
  for (const x of us[u]) { if (!FORM.test(x.form) || typeof x.val !== 'number' || !x.end) continue; if (!saldo) { if (!x.start) continue; const d = (Date.parse(x.end) - Date.parse(x.start)) / 864e5; if (d < 330 || d > 390) continue; } if (!f2[x.end] || x.filed > f2[x.end]) { f2[x.end] = x.filed; o[x.end] = x.val; } }
  return Object.keys(o).length ? o : null;
}
function empresaSec(f, id) {
  let moeda = 'USD'; const lucs = {}; for (const m of ['USD', 'EUR', 'CNY', 'TWD', 'BRL', 'GBP', 'CAD', 'JPY', 'DKK', 'CHF']) for (const t of TG.luc) { const s = serie(f, t, m); if (s) lucs[m] = Math.max(lucs[m] || 0, ...Object.keys(s).map((x) => +x.slice(0, 4))); }
  if (!Object.keys(lucs).length) return null; if (!lucs.USD) moeda = Object.keys(lucs).sort((a, b) => lucs[b] - lucs[a])[0];
  const fins = new Set(); for (const t of TG.luc) for (const e of Object.keys(serie(f, t, moeda) || {})) fins.add(e);
  const lista = [...fins].sort().reverse(), usados = {}; for (const e of lista) { const y = +e.slice(0, 4) - (e.slice(5) <= '01-15' ? 1 : 0); if (!usados[y]) usados[y] = e; }
  const anos = Object.keys(usados).sort().slice(-10), a = Object.fromEntries(anos.map((y) => [y, {}]));
  const por = (tags) => { const ss = tags.map((t) => [t, serie(f, t, moeda)]).filter((x) => x[1]); return (e) => { for (const [, s] of ss) if (s[e] !== undefined) return s[e]; return undefined; }; };
  for (const [k, tags] of Object.entries({ ...TG, ...POR[id] })) { const g = por(tags); for (const y of anos) { const v = g(usados[y]); if (v !== undefined) a[y][k] = mi(['cap', 'dvd', 'jur', 'cpv'].includes(k) ? Math.abs(v) : v); } }
  const tot = por(DIVT.map((t) => '@' + t)), pts = DIVP.map((l) => por(l.map((t) => '@' + t)));
  for (const y of anos) { const e = usados[y], p = pts.map((g) => g(e)).filter((x) => x !== undefined), t = tot(e), s = p.length ? p.reduce((q, x) => q + x, 0) : undefined; const v = p.length > 1 || t === undefined ? s : t; if (v !== undefined) a[y].div = mi(v); if (id === 'seguros' && a[y].aqc === undefined && a[y].adm !== undefined) a[y].aqc = 0; }
  if (id !== 'bancos' && id !== 'seguros') { const u = a[anos.at(-1)]; if (u && u.jur === undefined) delete u.jur; }
  for (const y of anos) if (Object.keys(a[y]).length < 3) delete a[y];
  /* Ações: desdobramento muda a base; se o salto entre anos passa de 40%, ajusta os anteriores pelo múltiplo inteiro mais próximo. */
  const ys = Object.keys(a).sort(); for (let i = ys.length - 1; i > 0; i--) { const n = a[ys[i]].ac, o = a[ys[i - 1]].ac; if (!(n > 0 && o > 0)) continue; const q = n / o, k = Math.round(q); if (k >= 2 && Math.abs(q / k - 1) < 0.12) for (let j = i - 1; j >= 0; j--) if (a[ys[j]].ac) a[ys[j]].ac = r2(a[ys[j]].ac * k); }
  return Object.keys(a).length >= 2 ? { moeda, fim: usados[anos.at(-1)], a } : null;
}
async function eua(adv, antigo) {
  /* Exxon trocou de registro em 2026: os balanços anteriores seguem no código antigo. */
  const sec = { XOM: { cik: '0000034088', sic: '2911' }, ...(ler('sec-fundamentos.json')?.tickers || {}) }, out = {}; let borda = false, falhas = 0;
  const S12 = require('./sec-12m.cjs'); for (const [tk, x] of Object.entries(sec)) { if (!x.cik) continue; if (tk === 'XOM' && !x.sic) x.sic = '2911'; const id = M.setorDe({ ticker: tk, mercado: 'US', sic: x.sic });
    try { let f; if (!borda) { try { f = (await json('https://data.sec.gov/api/xbrl/companyfacts/CIK' + x.cik + '.json', UA, 2))?.facts; } catch (e) { if (e.status === 403) { borda = true; adv.push('SEC direta recusou; usando a borda'); } else throw e; } }
      /* v1702: empresa que mudou de registro na SEC: os anos antigos estão no número antigo */
      if (!borda && f && S12.CIK_ANTIGO[tk] && Number(x.cik) !== Number(S12.CIK_ANTIGO[tk])) f = S12.juntar(f, (await json('https://data.sec.gov/api/xbrl/companyfacts/CIK' + S12.CIK_ANTIGO[tk] + '.json', UA, 2).catch(() => null))?.facts);
      if (borda) f = (await json('https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/sec-xbrl?cik=' + x.cik, UA, 2))?.facts;
      const e = f && empresaSec(f, id); if (e) out[tk] = { g: id, ...(id === 'seguros' && +x.sic === 6324 ? { sub: 'saude' } : {}), ...e }; else { falhas++; if (antigo?.[tk]) out[tk] = antigo[tk]; }
    } catch (e) { falhas++; if (antigo?.[tk]) out[tk] = antigo[tk]; } await espera(120); }
  console.log('EUA', Object.keys(out).length, 'empresas,', falhas, 'sem dado'); return out;
}

async function brasil(adv, antigo) {
  const h = ler('cvm-historico.json'), fc = ler('fichas-completas-br.json') || {}, tickers = h.tickers, porCnpj = {}; for (const [t, c] of Object.entries(tickers)) (porCnpj[c] ||= []).push(t);
  const emp = {}, fin = new Set();
  for (const [c, tks] of Object.entries(porCnpj)) { const e = h.empresas[c]; if (!e) continue; const g = M.setorDe({ ticker: tks[0], setor: e.s, segmento: fc.empresas?.[c]?.seg || '' }); if (g === 'bancos') fin.add(c);
    emp[c] = { g, n: e.n, a: Object.fromEntries(Object.entries(e.a).map(([y, v]) => [y, limpa({ rec: mi(v.rec), luc: mi(v.luc), ebit: mi(v.ebit), da: mi(v.da), fco: mi(v.fco), cap: mi(v.capex), dvd: mi(v.dvd), at: mi(v.at), pl: mi(v.pl), div: mi(v.div), cx: mi(v.cx), est: mi(v.estoq), recb: mi(v.receb), forn: mi(v.forn), ac: v.acoes ? r2(v.acoes / 1e6) : undefined })])) }; }
  const alvo = new Set(Object.keys(emp)), out = (c, y) => emp[c]?.a[y], [ini, fimA] = h.exercicios;
  for (let y = ini; y <= fimA; y++) { const url = 'https://dados.cvm.gov.br/dados/CIA_ABERTA/DOC/DFP/DADOS/dfp_cia_aberta_' + y + '.zip'; const feitos = new Set();
    for (const g of ['con', 'ind']) { try { const t = await membro(url, 'dfp_cia_aberta_DRE_' + g + '_' + y + '.csv'); const usa = new Set([...alvo].filter((c) => !feitos.has(c))); const tem = new Set(); for (const r of linhas(t)) tem.add(cn(r.CNPJ_CIA)); extraDre(t, usa, y, fin, out); const b = await membro(url, 'dfp_cia_aberta_BPA_' + g + '_' + y + '.csv'); extraBpa(b, y, new Set([...fin].filter((c) => !feitos.has(c))), out); for (const c of tem) feitos.add(c); } catch (e) { adv.push('DFP ' + y + ' ' + g + ': ' + e.message); } }
    console.log('DFP', y, 'ok'); }
  const cal = await calotes([...fin], adv), sus = await susep(adv);
  for (const c of fin) { const b = cal[c] || antigo?.empresas?.[c]?.bacen; if (b) emp[c].bacen = b; }
  for (const tk of Object.keys(HOLD)) { const c = tickers[tk], s = sus[tk] || antigo?.empresas?.[c]?.susep; if (c && emp[c] && s) emp[c].susep = s; }
  return { tickers, empresas: emp };
}

async function main() {
  const adv = [], agora = new Date().toISOString(), br0 = ler('guia-setor-br.json'), us0 = ler('guia-setor-eua.json');
  const fontes = 'CVM (DFP), Bacen (IF.data), SUSEP (SES) e SEC EDGAR (XBRL)', grava = (f, o) => { fs.writeFileSync(path.join(D, f), JSON.stringify(o)); console.log(f, (fs.statSync(path.join(D, f)).size / 1024).toFixed(0), 'KB'); };
  const br = await brasil(adv, br0), us = await eua(adv, us0?.tickers);
  if (Object.keys(br.empresas).length < 150) throw Error('Brasil incompleto'); if (Object.keys(us).length < 300) throw Error('EUA incompleto: ' + Object.keys(us).length);
  grava('guia-setor-br.json', { versao: 1, gerado_em: agora, fontes, unidade: 'milhões de reais', advertencias: adv, ...br }); grava('guia-setor-eua.json', { versao: 1, gerado_em: agora, fontes: 'SEC EDGAR XBRL (10-K e 20-F)', unidade: 'milhões da moeda do balanço', tickers: us });
  const sb = {}, su = {}; for (const [t, c] of Object.entries(br.tickers)) { const e = br.empresas[c]; if (!e) continue; const s = M.selo(e.g, e, t); sb[t] = { g: e.g, ...(s ? { s } : {}) }; } for (const [t, e] of Object.entries(us)) { const s = M.selo(e.g, e, t); su[t] = { g: e.g, ...(s ? { s } : {}) }; }
  grava('guia-setor-selos.json', { versao: 1, gerado_em: agora, br: sb, us: su });
  const con = (o) => { const r = {}; for (const x of Object.values(o)) { const k = x.g + ':' + (x.s?.t || '-'); r[k] = (r[k] || 0) + 1; } return JSON.stringify(r); }; console.log('selos BR', con(sb)); console.log('selos EUA', con(su)); console.log('avisos', JSON.stringify(adv));
  if (process.env.GUIA_LOG) for (const [t, e] of [['ITUB4', br.empresas[br.tickers.ITUB4]], ['PSSA3', br.empresas[br.tickers.PSSA3]], ['BBSE3', br.empresas[br.tickers.BBSE3]], ['JPM', us.JPM], ['CB', us.CB], ['O', us.O]]) { const u = Object.keys(e?.a || {}).at(-1); console.log(t, u, JSON.stringify(e?.a[u]), JSON.stringify(e?.bacen), JSON.stringify(e?.susep)); }
}
if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { extraDre, extraBpa, serie, empresaSec, mi };
