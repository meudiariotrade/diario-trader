'use strict';
// v1724 — ETFs dos EUA por dentro: a carteira que cada fundo entregou à SEC (N-PORT), com taxa, tamanho, retorno e fluxo do TradingView.
// A SEC libera a carteira de um mês por trimestre, com cerca de 60 dias de atraso: a data de cada carteira vai junto e aparece na tela.
const fs = require('node:fs');
const path = require('node:path');
const L = require('./fichas-lib.cjs');
const { tagXml } = require('./eua-extras.cjs');
const SAIDA = path.resolve(process.env.ETF_SAIDA || 'dados-publicos/etf-eua.json'), UA = 'DiarioTraderQuant/1.0 (contato@diariotrader.app)';
const GRUPOS = {
  'Mercado todo': 'SPY VOO IVV VTI RSP QQQ QQQM DIA IWM', 'Setores': 'XLK XLF XLV XLE XLI XLY XLP XLU XLB XLRE XLC VGT VNQ',
  'Temas': 'SMH SOXX IGV CIBR BOTZ AIQ ARKK IBB XBI KRE ITA GDX URA LIT TAN', 'Dividendos e renda': 'SCHD VYM VIG DGRO JEPI JEPQ', 'Estilo': 'VUG VTV MTUM QUAL USMV',
  'Outros países': 'EWZ EEM VWO EFA VEA MCHI INDA'
};
const CIK = { SPY: '0000884394', DIA: '0001041130' }; // fundos que a lista de séries da SEC não traz
const TODOS = Object.values(GRUPOS).join(' ').split(' ');
const sec = (u) => L.buscar(u, { ua: UA, timeout: 90_000 }, 4);
const sem = (t) => String(t || '').replace(/&amp;/g, '&').replace(/&apos;/g, "'").replace(/&quot;/g, '"').trim();
/** Carteira do N-PORT: posições compradas com o peso em % do patrimônio. */
function lerNport(xml) {
  const itens = []; let outros = 0;
  for (const b of xml.match(/<invstOrSec>[\s\S]*?<\/invstOrSec>/g) || []) {
    const pct = Number(tagXml(b, ['pctVal'])), cat = tagXml(b, ['assetCat']), isin = b.match(/<isin value="([A-Z0-9]{12})"/)?.[1] || ''; if (!Number.isFinite(pct)) continue;
    if (cat === 'EC' && pct > 0) itens.push({ nome: sem(tagXml(b, ['name'])).slice(0, 40), isin, pct }); else outros += pct;
  }
  return { data: tagXml(xml, ['repPdDate']), serie: tagXml(xml, ['seriesId']), nome: sem(tagXml(xml, ['seriesName'])), pl: Number(tagXml(xml, ['netAssets'])), itens: itens.sort((a, b) => b.pct - a.pct), outros };
}
/** Junta as posições na forma curta: [código ou nome, peso]. Papel sem código nos EUA ou na B3 entra pelo nome, só entre os 60 maiores. */
function compactar(c, porIsin) {
  const m = new Map(); let semCod = 0;
  c.itens.forEach((x, i) => { const t = porIsin[x.isin]; if (!t && i >= 60) { semCod++; return; } const k = t || '~' + x.nome; m.set(k, (m.get(k) || 0) + x.pct); });
  return { h: [...m].sort((a, b) => b[1] - a[1]).map(([k, p]) => [k, L.r4(p) >= 0.1 ? L.r2(p) : L.r4(p)]), semCod };
}
const scan = (mercado, corpo) => L.json(`https://scanner.tradingview.com/${mercado}/scan`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo), timeout: 60_000 });
async function codigos() {
  const o = {}, nomes = {};
  for (const [merc, bolsas] of [['brazil', ['BMFBOVESPA']], ['america', ['NYSE', 'NASDAQ', 'AMEX']]]) {
    const j = await scan(merc, { filter: [{ left: 'type', operation: 'in_range', right: ['stock', 'dr', 'fund'] }, { left: 'exchange', operation: 'in_range', right: bolsas }], columns: ['name', 'isin', 'description'], range: [0, 15000] });
    for (const { d } of j.data || []) if (d[1]) { if (merc === 'brazil') d[0] = d[0].replace(/(\d)F$/, '$1'); o[d[1]] = d[0]; nomes[d[0]] = String(d[2] || '').slice(0, 40); }
  }
  if (Object.keys(o).length < 4000) throw Error('lista de códigos incompleta: ' + Object.keys(o).length); return { o, nomes };
}
async function mercado() {
  const cols = ['name', 'description', 'close', 'expense_ratio', 'aum', 'Perf.YTD', 'Perf.Y', 'Perf.3Y', 'Perf.5Y', 'fund_flows.1M', 'dividends_yield', 'issuer'];
  const j = await scan('america', { filter: [{ left: 'name', operation: 'in_range', right: TODOS }, { left: 'type', operation: 'equal', right: 'fund' }], columns: cols, range: [0, 200] }), o = {};
  for (const { d } of j.data || []) { const v = (i, f = L.r2) => (Number.isFinite(d[i]) ? f(d[i]) : undefined); o[d[0]] = L.limpa({ nome: d[1], px: v(2), taxa: v(3, L.r4), pl: v(4, L.r0), ano: v(5), a1: v(6), a3: v(7), a5: v(8), fluxo: v(9, L.r0), dy: v(10), gestora: String(d[11] || '').slice(0, 30) }); }
  return o;
}
async function endereco(cik) { const x = await (await sec(`https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${cik}&type=NPORT-P&count=10&output=atom`)).text(); return (x.match(/<filing-href>([^<]+)/)?.[1] || '').replace(/[^/]+$/, 'primary_doc.xml'); }
async function main() {
  const agora = new Date().toISOString(); let ant = {}; try { ant = JSON.parse(fs.readFileSync(SAIDA, 'utf8')); } catch { /* primeira */ }
  const mf = (await L.json('https://www.sec.gov/files/company_tickers_mf.json', { ua: UA, timeout: 60_000 })).data, serie = new Map(mf.map((x) => [x[3], x[1]]));
  const [{ o: isin, nomes }, mer] = [await codigos(), await mercado()], etfs = {}, usados = new Set(), falhas = [];
  for (const t of TODOS) {
    try {
      const cik = CIK[t] || serie.get(t); if (!cik) throw Error('sem série na SEC');
      const u = await endereco(cik); if (!u) throw Error('sem N-PORT');
      const c = lerNport(await (await sec(u)).text()); if (!CIK[t] && c.serie !== cik) throw Error('série trocada ' + c.serie);
      const soma = c.itens.reduce((s, x) => s + x.pct, 0); if (!c.itens.length || soma < 60 || soma > 103) throw Error('carteira não fecha: ' + soma.toFixed(1) + '%');
      const k = compactar(c, isin); etfs[t] = L.limpa({ ...mer[t], data: c.data, n: c.itens.length, soma: L.r2(soma), h: k.h }); for (const [q] of k.h.slice(0, 60)) usados.add(q);
    } catch (e) { falhas.push(t + ': ' + e.message); if (ant.etfs?.[t]) etfs[t] = { ...ant.etfs[t], ...mer[t] }; }
    await L.espera(250);
  }
  console.log('ETFs', Object.keys(etfs).length, 'de', TODOS.length, 'falhas:', falhas.join(' | ') || 'nenhuma');
  for (const t of ['SPY', 'QQQ', 'SMH', 'EWZ', 'SCHD']) if (etfs[t]) console.log(t, JSON.stringify({ ...etfs[t], h: etfs[t].h.slice(0, 6) }));
  if (Object.keys(etfs).length < TODOS.length * 0.8) throw Error('menos de 80% dos ETFs; arquivo anterior mantido');
  const nm = {}; for (const q of usados) if (nomes[q]) nm[q] = nomes[q];
  fs.writeFileSync(SAIDA, JSON.stringify({ versao: 1724, gerado_em: agora, fonte: 'SEC (N-PORT) para a carteira; TradingView para taxa, tamanho, retorno e fluxo', grupos: Object.fromEntries(Object.entries(GRUPOS).map(([k, v]) => [k, v.split(' ')])), nomes: nm, falhas, etfs }) + '\n'); console.log(fs.statSync(SAIDA).size, 'bytes');
}
module.exports = { lerNport, compactar, GRUPOS, TODOS };
if (require.main === module) main().catch((e) => { console.error('Falha nos ETFs:', e); process.exitCode = 1; });
