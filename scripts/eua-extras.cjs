'use strict';
// v1631 — Extras da ficha das ações dos EUA, só de fontes públicas oficiais (sem Supabase).
// Grava dados-publicos/eua-extras.json:
//  · SEC Insider Transactions Data Sets (Formulários 3/4/5): compras (P) e vendas (S) a mercado de diretores e executivos.
//  · SEC EDGAR (submissions): participações acima de 5% (Schedule 13D/13G em XML) e o setor detalhado (SIC).
//  · FINRA: short interest consolidado (posição vendida, média diária e dias para zerar).
// A recompra (SEC companyfacts) já vem em dados-publicos/sec-fundamentos.json; aqui não repito.
const fs = require('node:fs');
const path = require('node:path');
const L = require('./fichas-lib.cjs');

const ROOT = path.resolve(__dirname, '..');
const SAIDA = path.resolve(process.env.EUA_EXTRAS_SAIDA || path.join(ROOT, 'dados-publicos', 'eua-extras.json'));
const AMOSTRA = !!process.env.FICHAS_AMOSTRA;
const SEC_UA = 'DiarioTraderQuant/1.0 (contato@diariotrader.app)'; // o mesmo identificador do sec-fundamentos.cjs (a SEC exige nome + e-mail)
const { norm, r0, r2, r4, limpa, numero, linhas } = L;
const sec = (url, opt = {}) => L.buscar(url, { ...opt, ua: SEC_UA, headers: { Accept: '*/*', 'Accept-Encoding': 'identity', ...(opt.headers || {}) } });

/* ---------- Insiders (Form 345 data sets) ---------- */
function trimestresRecentes(agora, n) {
  const out = []; let y = agora.getUTCFullYear(), q = Math.floor(agora.getUTCMonth() / 3) + 1;
  for (let i = 0; i < n + 1; i++) { q--; if (q < 1) { q = 4; y--; } out.push(y + 'q' + q); }
  return out;
}
const DONO = (rel, titulo) => {
  const r = norm(rel), t = String(titulo || '').trim();
  if (t) return t.slice(0, 40);
  if (/director/.test(r)) return 'Director';
  if (/officer/.test(r)) return 'Officer';
  if (/tenpercent|10%|ten percent/.test(r)) return '10% owner';
  return rel ? String(rel).slice(0, 30) : '';
};
/** Data set de um trimestre → transações P/S por ticker (só os tickers pedidos). */
function insidersDataset(zip, alvos, saida) {
  const sub = new Map(), donos = new Map();
  for (const r of linhas(zip.ler('SUBMISSION.tsv'), '\t')) {
    const tk = String(r.ISSUERTRADINGSYMBOL || '').toUpperCase().trim().replace(/\s.*$/, '');
    if (!alvos.has(tk)) continue;
    sub.set(r.ACCESSION_NUMBER, { tk, fil: L.dataIso(r.FILING_DATE) });
  }
  for (const r of linhas(zip.ler('REPORTINGOWNER.tsv'), '\t')) {
    if (!sub.has(r.ACCESSION_NUMBER) || donos.has(r.ACCESSION_NUMBER)) continue;
    donos.set(r.ACCESSION_NUMBER, { nome: String(r.RPTOWNERNAME || '').trim().slice(0, 60), cargo: DONO(r.RPTOWNER_RELATIONSHIP, r.RPTOWNER_TITLE) });
  }
  for (const r of linhas(zip.ler('NONDERIV_TRANS.tsv'), '\t')) {
    const s = sub.get(r.ACCESSION_NUMBER); if (!s) continue;
    const cod = String(r.TRANS_CODE || '').trim().toUpperCase(); if (cod !== 'P' && cod !== 'S') continue;
    const q = numero(r.TRANS_SHARES), p = numero(r.TRANS_PRICEPERSHARE); if (!(q > 0) || !(p > 0)) continue;
    const d = donos.get(r.ACCESSION_NUMBER) || {};
    (saida.get(s.tk) || saida.set(s.tk, []).get(s.tk)).push(limpa({ d: L.dataIso(r.TRANS_DATE) || s.fil, cod, q: r0(q), p: r2(p), usd: r0(q * p), nome: d.nome, cargo: d.cargo, acc: r.ACCESSION_NUMBER }));
  }
}
function insidersResumo(ls) {
  const unicos = new Map(); for (const x of ls) unicos.set(x.acc + x.d + x.cod + x.q + x.p, x);
  const t = [...unicos.values()].sort((a, b) => b.d.localeCompare(a.d));
  const soma = (c) => t.filter((x) => x.cod === c).reduce((s, x) => s + x.usd, 0);
  const nomes = (c) => new Set(t.filter((x) => x.cod === c).map((x) => x.nome)).size;
  return limpa({ de: t.at(-1)?.d, ate: t[0]?.d, compras: r0(soma('P')), vendas: r0(soma('S')), compradores: nomes('P'), vendedores: nomes('S'), ult: t.slice(0, 10).map(({ acc, ...x }) => x) });
}

/* ---------- Schedule 13D/13G (XML, desde 2024-12) ---------- */
const FORM_5PCT = /^(SC |SCHEDULE )13[DG](\/A)?$/;
function lerSchedule(xml) {
  const tag = (re) => { const m = xml.match(re); return m ? m[1].replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, '').trim() : ''; };
  const nome = tag(/<reportingPersonName>([\s\S]*?)<\/reportingPersonName>/i) || tag(/<nameOfReportingPerson>([\s\S]*?)<\/nameOfReportingPerson>/i) || tag(/<filerName>([\s\S]*?)<\/filerName>/i);
  const pct = numero(tag(/<(?:classPercent|percentOfClass|percentOfClassRepresented)>([\s\S]*?)<\/(?:classPercent|percentOfClass|percentOfClassRepresented)>/i));
  const acoes = numero(tag(/<(?:aggregateAmountOwned|aggregateAmountBeneficiallyOwned|reportingPersonBeneficiallyOwnedAggregateNumberOfShares)>([\s\S]*?)<\//i));
  return { nome: nome.slice(0, 70), pct, acoes };
}

/* ---------- FINRA short interest ---------- */
async function finraShort(tickers, advert) {
  const URL = 'https://api.finra.org/data/group/otcMarket/name/consolidatedShortInterest';
  const post = async (body) => (await L.buscar(URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body), timeout: 60_000 }, 3)).json();
  const ult = await post({ limit: 1, sortFields: ['-settlementDate'], fields: ['settlementDate'] });
  const data = ult?.[0]?.settlementDate; if (!data) throw Error('FINRA sem data');
  const out = {}; const lista = [...tickers];
  for (let i = 0; i < lista.length; i += 100) {
    const lote = lista.slice(i, i + 100);
    try {
      const rows = await post({ limit: 500, compareFilters: [{ compareType: 'EQUAL', fieldName: 'settlementDate', fieldValue: data }], domainFilters: [{ fieldName: 'symbolCode', values: lote }],
        fields: ['symbolCode', 'currentShortPositionQuantity', 'previousShortPositionQuantity', 'averageDailyVolumeQuantity', 'daysToCoverQuantity', 'settlementDate'] });
      for (const r of rows || []) {
        const tk = String(r.symbolCode || '').toUpperCase();
        out[tk] = limpa({ data: r.settlementDate, pos: r0(Number(r.currentShortPositionQuantity)), ant: r0(Number(r.previousShortPositionQuantity)), adv: r0(Number(r.averageDailyVolumeQuantity)), dias: r2(Number(r.daysToCoverQuantity)) });
      }
    } catch (e) { advert.push('FINRA lote ' + i + ': ' + e.message); }
    await L.espera(300);
  }
  return { data, out };
}

async function main() {
  const agora = new Date(), advert = [];
  const fund = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos', 'sec-fundamentos.json'), 'utf8'));
  let lista = Object.entries(fund.tickers || {}).map(([tk, x]) => ({ tk: tk.toUpperCase(), cik: String(x.cik || '').padStart(10, '0'), shares: x.shares_outstanding }));
  if (AMOSTRA) lista = lista.filter((x) => /^(AAPL|MSFT|NVDA|TSLA|JPM|KO|AMZN|META)$/.test(x.tk));
  const alvos = new Set(lista.map((x) => x.tk));
  let anterior = null; try { anterior = JSON.parse(fs.readFileSync(SAIDA, 'utf8')); } catch { /* primeira rodada */ }
  const out = {}; const em = (tk) => (out[tk] = out[tk] || {});

  // 1) Insiders: os dois trimestres mais recentes publicados.
  const ins = new Map(); const usados = [];
  for (const q of trimestresRecentes(agora, 4)) {
    if (usados.length >= 2) break;
    try {
      const zip = await L.zipMemoria(Buffer.from(await (await sec('https://www.sec.gov/files/structureddata/data/insider-transactions-data-sets/' + q + '_form345.zip', { timeout: 300_000 })).arrayBuffer()));
      if (AMOSTRA) console.log('Form 345', q, 'arquivos:', zip.nomes.join(', '));
      insidersDataset(zip, alvos, ins); usados.push(q);
    } catch (e) { advert.push('Form 345 ' + q + ': ' + e.message); }
  }
  for (const [tk, ls] of ins) { const r = insidersResumo(ls); if (r.ult?.length) em(tk).ins = { ...r, base: usados.join(' e ') }; }
  console.log('Insiders: trimestres', usados.join(','), 'tickers', ins.size);

  // 2) 13D/13G pelo EDGAR (submissions de cada empresa) — 8 pedidos por segundo no máximo.
  let n13 = 0;
  const desde = new Date(agora.getTime() - 730 * 864e5).toISOString().slice(0, 10);
  await L.emLotes(lista, 4, 500, async (x) => {
    let j; try { j = await (await sec('https://data.sec.gov/submissions/CIK' + x.cik + '.json')).json(); } catch (e) { if (AMOSTRA) console.log('submissions', x.tk, e.message); return; }
    const rc = j?.filings?.recent || {}; const docs = [];
    for (let i = 0; i < (rc.form || []).length; i++) {
      if (!FORM_5PCT.test(rc.form[i]) || rc.filingDate[i] < desde) continue;
      docs.push({ form: rc.form[i], d: rc.filingDate[i], acc: rc.accessionNumber[i], doc: String(rc.primaryDocument[i] || '').replace(/^xsl[^/]+\//, '') });
    }
    if (AMOSTRA) console.log(x.tk, 'formulários 13D/G:', docs.length, JSON.stringify(docs.slice(0, 3)));
    const porNome = new Map();
    for (const dc of docs.slice(0, 14)) {
      if (!/\.xml$/i.test(dc.doc)) continue;
      try {
        const url = 'https://www.sec.gov/Archives/edgar/data/' + Number(x.cik) + '/' + dc.acc.replace(/-/g, '') + '/' + dc.doc;
        const xml = await (await sec(url)).text();
        const s = lerSchedule(xml);
        if (AMOSTRA && !porNome.size) console.log(x.tk, 'exemplo 13G:', url, JSON.stringify(s), xml.slice(0, 300).replace(/\s+/g, ' '));
        if (!s.nome || !(s.pct >= 0)) continue;
        const k = norm(s.nome);
        if (!porNome.has(k)) porNome.set(k, limpa({ nome: s.nome, pct: r2(s.pct), acoes: r0(s.acoes), d: dc.d, form: dc.form.replace(/^SCHEDULE /, 'SC ') }));
      } catch (e) { /* um documento ruim não derruba a empresa */ }
      await L.espera(150);
    }
    const g = [...porNome.values()].filter((y) => y.pct >= 5).sort((a, b) => b.pct - a.pct).slice(0, 8);
    if (g.length) { em(x.tk).g5 = g; n13++; }
  });
  console.log('13D/13G: empresas com participação acima de 5%:', n13);
  if (n13 < 20 && anterior?.tickers && !AMOSTRA) for (const [tk, y] of Object.entries(anterior.tickers)) if (y.g5 && !out[tk]?.g5) em(tk).g5 = y.g5;

  // 3) FINRA short interest.
  try {
    const { data, out: si } = await finraShort(alvos, advert);
    for (const x of lista) { const s = si[x.tk]; if (!s) continue; if (x.shares > 0 && s.pos > 0) s.pct = r2((s.pos / x.shares) * 100); em(x.tk).si = s; }
    console.log('FINRA short interest', data, 'tickers', Object.keys(si).length);
  } catch (e) {
    advert.push('FINRA: ' + e.message);
    if (anterior?.tickers) for (const [tk, y] of Object.entries(anterior.tickers)) if (y.si && !out[tk]?.si) em(tk).si = y.si;
  }

  const n = (k) => Object.values(out).filter((x) => x[k]).length;
  const resumo = { tickers: Object.keys(out).length, insiders: n('ins'), acima_5pct: n('g5'), short_interest: n('si') };
  if (!AMOSTRA && resumo.tickers < 50) throw Error('Coleta incompleta: ' + JSON.stringify(resumo) + ' · ' + advert.slice(0, 6).join(' | '));
  const saida = {
    versao: 1, gerado_em: agora.toISOString(),
    fontes: { insiders: 'SEC Insider Transactions Data Sets (' + usados.join(', ') + ')', g5: 'SEC EDGAR Schedule 13D/13G (XML)', si: 'FINRA consolidated short interest' },
    campos: {
      ins: 'compras (P) e vendas (S) a mercado em US$; ult = últimas 10 transações (d, cod, q ações, p preço, nome, cargo)',
      g5: 'participações acima de 5% declaradas à SEC nos últimos 2 anos (pct do total de ações da classe)',
      si: 'short interest: pos = ações vendidas, ant = quinzena anterior, adv = média diária, dias = dias para zerar, pct = % das ações em circulação',
    },
    resumo, advertencias: advert.slice(0, 30), tickers: out,
  };
  fs.writeFileSync(SAIDA, JSON.stringify(saida));
  console.log('eua-extras:', JSON.stringify(resumo), (fs.statSync(SAIDA).size / 1e6).toFixed(2), 'MB');
  if (AMOSTRA) { console.log('advertências:', JSON.stringify(advert)); for (const t of ['AAPL', 'NVDA', 'JPM', 'KO']) console.log(t, JSON.stringify(out[t] || null).slice(0, 1500)); }
}
if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { trimestresRecentes, insidersDataset, insidersResumo, lerSchedule };
