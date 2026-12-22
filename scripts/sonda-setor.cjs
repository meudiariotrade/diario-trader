'use strict';
// Sonda temporária: mostra as colunas das fontes antes de escrever o coletor do guia por setor.
const { linhas, membro } = require('./cvm-historico.cjs');
const cn = (x) => String(x || '').replace(/\D/g, '');
const B = 'https://dados.cvm.gov.br/dados/CIA_ABERTA/DOC/DFP/DADOS/dfp_cia_aberta_';
const ver = async (n, f) => { try { console.log('\n#### ' + n); await f(); } catch (e) { console.log('ERRO', n, e.message); } };
const j = async (u, h = {}) => { const r = await fetch(u, { headers: { 'User-Agent': 'DiarioTraderQuant/1.0 (contato@diariotrader.app)', Accept: 'application/json', ...h }, signal: AbortSignal.timeout(90000) }); const t = await r.text(); try { return JSON.parse(t); } catch { throw Error('HTTP ' + r.status + ' ' + t.slice(0, 120)); } };
(async () => {
  const alvo = { '60872504000123': 'ITAU', '02149205000169': 'PORTO', '17344597000194': 'BBSE', '33376989000191': 'IRB', '22543331000100': 'CXSE', '33592510000154': 'VALE', '47960950000121': 'MGLU', '90400888000142': 'SANB' };
  for (const ano of [2025, 2019]) for (const p of ['DRE_con', 'BPA_con']) await ver(p + ano, async () => {
    const t = await membro(B + ano + '.zip', 'dfp_cia_aberta_' + p + '_' + ano + '.csv');
    for (const r of linhas(t)) if (alvo[cn(r.CNPJ_CIA)] && /^ÚLTIMO|^ULTIMO/i.test(r.ORDEM_EXERC) && (p === 'DRE_con' ? /^3\.0\d(\.\d\d){0,2}$/ : /^1\.0\d(\.\d\d){0,2}$/).test(r.CD_CONTA) && (p === 'DRE_con' || /ITAU|SANB|PORTO/.test(alvo[cn(r.CNPJ_CIA)]))) console.log(alvo[cn(r.CNPJ_CIA)], r.CD_CONTA, r.DS_CONTA, r.VL_CONTA.replace(/\.0+$/, ''));
  });
  const IF = 'https://olinda.bcb.gov.br/olinda/servico/IFDATA/versao/v1/odata/';
  for (const am of ['202609', '202606', '202412']) await ver('IFDATA ' + am, async () => {
    const l = await j(IF + 'ListaDeRelatorio()?$format=json').catch((e) => ({ value: [{ erro: e.message }] })); console.log(JSON.stringify(l.value.slice(0, 40)));
    const c = await j(IF + 'IfDataCadastro(AnoMes=@AnoMes)?@AnoMes=' + am + '&$format=json'); const x = c.value.filter((v) => /ITAU UNIBANCO|ITAU -|ITAU$/i.test(v.NomeInstituicao)); console.log('cad', c.value.length, JSON.stringify(x.slice(0, 3)));
    const cod = x[0]?.CodConglomeradoPrudencial || x[0]?.CodInst;
    for (const [tipo, rel] of [['1', '1'], ['1', '2'], ['1', '3'], ['1', '4'], ['2', '8'], ['2', '11'], ['2', '13'], ['2', '14'], ['2', '16']]) await ver('rel ' + tipo + '/' + rel, async () => { const v = await j(IF + `IfDataValores(AnoMes=@AnoMes,TipoInstituicao=@TipoInstituicao,Relatorio=@Relatorio)?@AnoMes=${am}&@TipoInstituicao=${tipo}&@Relatorio='${rel}'&$filter=${encodeURIComponent("CodInst eq '" + cod + "'")}&$format=json`); console.log(cod, v.value.length, v.value.map((q) => q.NomeColuna + '=' + q.Saldo).join(' | ').slice(0, 2500)); });
  });
  for (const u of ['https://www2.susep.gov.br/redarq.asp?arq=BaseCompleta%2ezip', 'https://www2.susep.gov.br/download/estatisticas/BaseCompleta.zip', 'https://dados.gov.br/dados/conjuntos-dados?q=susep', 'https://www2.susep.gov.br/menuestatistica/SES/principal.aspx']) await ver(u, async () => { const r = await fetch(u, { headers: { Range: 'bytes=0-300' }, signal: AbortSignal.timeout(60000) }); console.log(r.status, r.headers.get('content-type'), r.headers.get('content-length'), r.headers.get('content-range'), Buffer.from(await r.arrayBuffer()).subarray(0, 80).toString('latin1')); });
  for (const [t, c, re] of [['JPM', '0000019617', /InterestIncomeExpense|NoninterestExpense$|Revenues|ChargeOff|AllowanceForCredit|CapitalRatio|Tier1/i], ['CB', '0000896159', /Premiums?Earned|Incurred|Underwriting|AcquisitionCost|GeneralAndAdmin|PriorYear/i], ['O', '0000726728', /Depreciation|GainLoss.*(Sale|Propert)|Impairment.*(Real|Long)|SharesOutstandingDiluted|DilutedShares|FundsFrom/i], ['NEE', '0000753308', /InterestExpense|InterestPaid|Regulat.*Asset/i], ['KO', '0000021344', /CostOf|Inventor.*Net|Receivable.*Current$|AccountsPayable/i]]) await ver('SEC ' + t, async () => { const f = await j('https://data.sec.gov/api/xbrl/companyfacts/CIK' + c + '.json'); for (const [k, v] of Object.entries(f.facts['us-gaap'])) if (re.test(k)) { const xs = Object.values(v.units)[0].filter((x) => /10-K/.test(x.form)); const u = xs.at(-1); if (u && u.end > '2024') console.log(k, xs.length, u.start || '', u.end, u.val); } });
})();
