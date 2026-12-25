'use strict';
/* v1730 — Dados públicos das telas novas do Terminal, sem Supabase e sem chave:
 *  - cot-cftc.json: posição dos grandes participantes nos futuros dos EUA (CFTC, semanal), 3 anos por contrato;
 *  - curva-eua.json: curva de juros do Tesouro dos EUA (FRED), dias úteis dos últimos 13 meses.
 * Contrato sem dado novo há mais de 21 dias fica de fora, com o motivo. */
const fs = require('node:fs'), path = require('node:path');
const PUB = path.join(__dirname, '../dados-publicos'), UA = { 'User-Agent': 'DiarioTrader/1.0 (dados publicos)', Accept: '*/*' };
const FIN = [ // Traders in Financial Futures: quem aposta = fundos alavancados; quem carrega = gestoras
  ['EUR', 'Euro', '099741', 'Moedas'], ['JPY', 'Iene', '097741', 'Moedas'], ['GBP', 'Libra', '096742', 'Moedas'], ['CHF', 'Franco suíço', '092741', 'Moedas'], ['CAD', 'Dólar canadense', '090741', 'Moedas'], ['AUD', 'Dólar australiano', '232741', 'Moedas'], ['NZD', 'Dólar neozelandês', '112741', 'Moedas'], ['MXN', 'Peso mexicano', '095741', 'Moedas'], ['BRL', 'Real', '102741', 'Moedas'], ['DXY', 'Índice do dólar', '098662', 'Moedas'],
  ['ES', 'S&P 500', '13874A', 'Bolsas'], ['NQ', 'Nasdaq 100', '209742', 'Bolsas'], ['RTY', 'Russell 2000', '239742', 'Bolsas'], ['VX', 'VIX', '1170E1', 'Bolsas'],
  ['ZT', 'Juro de 2 anos', '042601', 'Juros'], ['ZF', 'Juro de 5 anos', '044601', 'Juros'], ['ZN', 'Juro de 10 anos', '043602', 'Juros'], ['ZB', 'Juro de 30 anos', '020601', 'Juros'],
  ['BTC', 'Bitcoin', '133741', 'Cripto'], ['ETH', 'Ether', '146021', 'Cripto']
];
const COM = [['GC', 'Ouro', '088691'], ['SI', 'Prata', '084691'], ['HG', 'Cobre', '085692'], ['CL', 'Petróleo WTI', '067651'], ['NG', 'Gás natural', '023651'], ['ZC', 'Milho', '002602'], ['ZW', 'Trigo', '001602'], ['ZS', 'Soja', '005602'], ['KC', 'Café', '083731'], ['SB', 'Açúcar', '080732'], ['CT', 'Algodão', '033661'], ['CC', 'Cacau', '073732'], ['LE', 'Boi gordo', '057642']].map((x) => [...x, 'Commodities']);
const n = (v) => { const x = Number(v); return v === undefined || v === null || v === '' || !Number.isFinite(x) ? null : x; };
/** Linha da CFTC → [data, contratos abertos, líquido de quem aposta, líquido do outro grupo]. */
function linha(r, com) {
  const d = String(r.report_date_as_yyyy_mm_dd || '').slice(0, 10), g = (...ks) => { for (const k of ks) { const v = n(r[k]); if (v !== null) return v; } return null; }, liq = (a, b) => (a === null || b === null ? null : a - b);
  const x = com ? [liq(g('m_money_positions_long_all', 'm_money_positions_long'), g('m_money_positions_short_all', 'm_money_positions_short')), liq(g('prod_merc_positions_long', 'prod_merc_positions_long_all'), g('prod_merc_positions_short', 'prod_merc_positions_short_all'))]
    : [liq(g('lev_money_positions_long', 'lev_money_positions_long_all'), g('lev_money_positions_short', 'lev_money_positions_short_all')), liq(g('asset_mgr_positions_long', 'asset_mgr_positions_long_all'), g('asset_mgr_positions_short', 'asset_mgr_positions_short_all'))];
  return /^\d{4}-\d\d-\d\d$/.test(d) && x[0] !== null && g('open_interest_all') > 0 ? [d, g('open_interest_all'), ...x] : null;
}
/** CSV do FRED com várias séries → [[data, ...taxas]] só com os dias em que saiu quase tudo. */
function curva(csv, ids) {
  const [cab, ...l] = csv.trim().split(/\r?\n/).map((x) => x.split(',')), ix = ids.map((i) => cab.indexOf(i)); if (ix.some((i) => i < 0)) throw new Error('FRED sem alguma série da curva');
  return l.map((c) => [c[0], ...ix.map((i) => (c[i] === '' || c[i] === '.' || c[i] === undefined ? null : Number(c[i])))]).filter((c) => c.slice(1).filter((v) => v !== null).length >= ids.length - 1);
}
const PRAZOS = [['DGS1MO', 1 / 12, '1 mês'], ['DGS3MO', 0.25, '3 meses'], ['DGS6MO', 0.5, '6 meses'], ['DGS1', 1, '1 ano'], ['DGS2', 2, '2 anos'], ['DGS3', 3, '3 anos'], ['DGS5', 5, '5 anos'], ['DGS7', 7, '7 anos'], ['DGS10', 10, '10 anos'], ['DGS20', 20, '20 anos'], ['DGS30', 30, '30 anos']];
async function pega(u, tipo) { let e; for (let i = 0; i < 4; i++) { try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(60000) }); if (r.ok) return await r[tipo](); e = new Error('HTTP ' + r.status + ' ' + u.slice(0, 90)); } catch (x) { e = x; } await new Promise((f) => setTimeout(f, 3000 * (i + 1))); } throw e; }
async function main() {
  const agora = new Date(), iso = (d) => d.toISOString().slice(0, 10), out = { versao: 1730, gerado_em: agora.toISOString(), fonte: 'CFTC, Commitments of Traders (só futuros)', campos: ['data', 'contratos abertos', 'fundos', 'gestoras ou produtores'], contratos: {}, fora: [] };
  for (const [ds, lista, com] of [['gpe5-46if', FIN, false], ['72hh-3qpy', COM, true]]) for (const [id, nome, cod, grupo] of lista) {
    try {
      const j = await pega(`https://publicreporting.cftc.gov/resource/${ds}.json?cftc_contract_market_code=${cod}&$order=report_date_as_yyyy_mm_dd%20DESC&$limit=160`, 'json');
      const s = [...new Map(j.map((r) => linha(r, com)).filter(Boolean).map((x) => [x[0], x])).values()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(-157), ult = s.at(-1);
      if (!ult || s.length < 52) { out.fora.push([id, 'histórico curto: ' + s.length]); continue; } if (agora - Date.parse(ult[0]) > 21 * 864e5) { out.fora.push([id, 'parado em ' + ult[0]]); continue; }
      out.contratos[id] = { nome, grupo, cod, oficial: j[0].market_and_exchange_names || j[0].contract_market_name || '', s };
    } catch (e) { out.fora.push([id, e.message]); }
  }
  const q = Object.keys(out.contratos).length; console.log('COT', q, 'contratos; fora:', JSON.stringify(out.fora)); for (const [k, c] of Object.entries(out.contratos)) console.log(k, c.oficial, JSON.stringify(c.s.at(-1)));
  if (q >= 20) fs.writeFileSync(path.join(PUB, 'cot-cftc.json'), JSON.stringify(out)); else throw new Error('CFTC: poucos contratos');
  const ids = PRAZOS.map((p) => p[0]), csv = await pega('https://fred.stlouisfed.org/graph/fredgraph.csv?id=' + ids.join(',') + '&cosd=' + iso(new Date(agora - 400 * 864e5)), 'text'), dias = curva(csv, ids).slice(-290); // o FRED devolve desde 1981 quando são várias séries
  if (dias.length < 200 || agora - Date.parse(dias.at(-1)[0]) > 10 * 864e5) throw new Error('Curva dos EUA velha ou curta: ' + dias.length);
  fs.writeFileSync(path.join(PUB, 'curva-eua.json'), JSON.stringify({ versao: 1730, gerado_em: agora.toISOString(), fonte: 'Tesouro dos EUA, pelo FRED', prazos: PRAZOS.map((p) => [p[1], p[2]]), dias })); console.log('Curva', dias.length, JSON.stringify(dias.at(-1)));
}
module.exports = { linha, curva, FIN, COM, PRAZOS };
if (require.main === module) main().catch((e) => { console.error('Falha:', e.message); process.exit(1); });
