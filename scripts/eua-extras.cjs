'use strict';
// v1633 — Extras da ficha das ações dos EUA, só de fontes públicas oficiais (sem Supabase).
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
function insidersResumo(ls, desde = '') {
  const unicos = new Map(); for (const x of ls) if (!desde || x.d >= desde) unicos.set(x.acc + x.d + x.cod + x.q + x.p, x);
  const t = [...unicos.values()].sort((a, b) => b.d.localeCompare(a.d));
  const soma = (c) => t.filter((x) => x.cod === c).reduce((s, x) => s + x.usd, 0);
  const nomes = (c) => new Set(t.filter((x) => x.cod === c).map((x) => x.nome)).size;
  return limpa({ de: t.at(-1)?.d, ate: t[0]?.d, compras: r0(soma('P')), vendas: r0(soma('S')), compradores: nomes('P'), vendedores: nomes('S'), ult: t.slice(0, 10).map(({ acc, ...x }) => x) });
}

/* ---------- Schedule 13D/13G (XML, desde 2024-12) ---------- */
const FORM_5PCT = /^(SC |SCHEDULE )13[DG](\/A)?$/;
const entidades = (t) => t.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'");
/** Primeiro valor de uma das tags (com ou sem prefixo de namespace, ex.: sch:reportingPersonName). */
function tagXml(xml, nomes) {
  for (const n of [].concat(nomes)) {
    const m = xml.match(new RegExp('<(?:[\\w-]+:)?' + n + '\\b[^>]*>([\\s\\S]*?)</(?:[\\w-]+:)?' + n + '>', 'i'));
    if (m) return entidades(m[1].replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
  }
  return '';
}
function lerSchedule(xml) {
  const nome = tagXml(xml, ['reportingPersonName', 'nameOfReportingPerson', 'filerName']);
  const pct = numero(tagXml(xml, ['classPercent', 'percentOfClass', 'percentOfClassRepresented']));
  const acoes = numero(tagXml(xml, ['aggregateAmountOwned', 'aggregateAmountBeneficiallyOwned', 'reportingPersonBeneficiallyOwnedAggregateNumberOfShares']));
  const emissor = tagXml(xml, ['issuerCik', 'issuerCIK', 'subjectCompanyCik']).replace(/\D/g, '');
  return { nome: nome.slice(0, 70), pct, acoes, emissor };
}
/** Formulário 4 (XML): compras (P) e vendas (S) a mercado. */
function lerForm4(xml) {
  const emissor = tagXml(xml, ['issuerCik']).replace(/\D/g, '');
  const nome = tagXml(xml, ['rptOwnerName']).slice(0, 60);
  const titulo = tagXml(xml, ['officerTitle']);
  const cargo = titulo || (/^(1|true)$/i.test(tagXml(xml, ['isDirector'])) ? 'Director' : /^(1|true)$/i.test(tagXml(xml, ['isTenPercentOwner'])) ? '10% owner' : /^(1|true)$/i.test(tagXml(xml, ['isOfficer'])) ? 'Officer' : '');
  const out = [];
  for (const b of xml.match(/<(?:[\w-]+:)?nonDerivativeTransaction\b[\s\S]*?<\/(?:[\w-]+:)?nonDerivativeTransaction>/gi) || []) {
    const cod = tagXml(b, ['transactionCode']).toUpperCase(); if (cod !== 'P' && cod !== 'S') continue;
    const q = numero(tagXml(b, ['transactionShares'])), p = numero(tagXml(b, ['transactionPricePerShare'])); if (!(q > 0) || !(p > 0)) continue;
    out.push({ d: L.dataIso(tagXml(b, ['transactionDate'])), cod, q: r0(q), p: r2(p), usd: r0(q * p), nome, cargo: String(cargo).slice(0, 40) });
  }
  return { emissor, out };
}

/* ---------- FINRA short interest ---------- */
/** Datas candidatas de liquidação: dia 15 e último dia de cada mês, recuando para o dia útil anterior. */
function datasLiquidacao(agora, meses) {
  const out = [], util = (d) => { while ([0, 6].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); };
  for (let k = 0; k <= meses; k++) {
    const y = agora.getUTCFullYear(), m = agora.getUTCMonth() - k;
    for (const dia of [0, 15]) {
      const d = dia ? new Date(Date.UTC(y, m, 15)) : new Date(Date.UTC(y, m + 1, 0));
      const s = util(d); if (s <= agora.toISOString().slice(0, 10) && !out.includes(s)) out.push(s);
    }
  }
  return out.sort().reverse();
}

async function finraShort(tickers, advert) {
  const URL = 'https://api.finra.org/data/group/otcMarket/name/consolidatedShortInterest';
  const pedir = async (body) => {
    const r = await fetch(URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': 'DiarioTraderQuant/1.0 (contato@diariotrader.app)' }, body: JSON.stringify(body), signal: AbortSignal.timeout(60_000) });
    const txt = await r.text();
    if (!r.ok) throw Error('HTTP ' + r.status + ' ' + txt.slice(0, 200).replace(/\s+/g, ' '));
    try { return JSON.parse(txt); } catch { throw Error('FINRA resposta não-JSON: ' + txt.slice(0, 120)); }
  };
  const campos = ['symbolCode', 'currentShortPositionQuantity', 'previousShortPositionQuantity', 'averageDailyVolumeQuantity', 'daysToCoverQuantity', 'settlementDate'];
  // A FINRA não deixa ordenar sem filtrar a partição (a data): testo as datas de liquidação possíveis,
  // do dia 15 e do fim de cada mês (ou o dia útil anterior), da mais nova para a mais velha.
  let data = null, ultErro = '';
  for (const d of datasLiquidacao(new Date(), 4)) {
    try {
      const j = await pedir({ limit: 1, fields: campos, compareFilters: [{ compareType: 'EQUAL', fieldName: 'settlementDate', fieldValue: d }, { compareType: 'EQUAL', fieldName: 'symbolCode', fieldValue: 'AAPL' }] });
      if (Array.isArray(j) && j.length) { data = d; break; }
    } catch (e) { ultErro = e.message; if (AMOSTRA) console.log('FINRA', d, e.message); }
    await L.espera(200);
  }
  if (!data) throw Error('FINRA sem data: ' + ultErro);
  const out = {}; const lista = [...tickers];
  for (let i = 0; i < lista.length; i += 100) {
    const lote = lista.slice(i, i + 100);
    try {
      const rows = await pedir({ limit: 500, fields: campos, compareFilters: [{ compareType: 'EQUAL', fieldName: 'settlementDate', fieldValue: data }], domainFilters: [{ fieldName: 'symbolCode', values: lote }] });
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
  console.log('Insiders (data sets): trimestres', usados.join(','), 'tickers', ins.size);
  const ultimoQ = usados[0] || ''; // ex.: 2026q1 → Formulários 4 entregues depois de 31/03/2026
  const corteForm4 = ultimoQ ? ultimoQ.slice(0, 4) + '-' + ['03-31', '06-30', '09-30', '12-31'][Number(ultimoQ.slice(5)) - 1] : new Date(agora.getTime() - 120 * 864e5).toISOString().slice(0, 10);
  const MAX_FORM4 = 12; let n4 = 0;

  // 2) 13D/13G e Formulários 4 recentes pelo EDGAR (submissions de cada empresa) — abaixo de 10 pedidos por segundo.
  let n13 = 0;
  const desde = new Date(agora.getTime() - 730 * 864e5).toISOString().slice(0, 10);
  await L.emLotes(lista, 4, 500, async (x) => {
    let j; try { j = await (await sec('https://data.sec.gov/submissions/CIK' + x.cik + '.json')).json(); } catch (e) { if (AMOSTRA) console.log('submissions', x.tk, e.message); return; }
    const rc = j?.filings?.recent || {}; const docs = [], f4 = [];
    for (let i = 0; i < (rc.form || []).length; i++) {
      const doc = String(rc.primaryDocument[i] || '').replace(/^xsl[^/]+\//, '');
      if (rc.form[i] === '4' && rc.filingDate[i] > corteForm4 && f4.length < MAX_FORM4) f4.push({ d: rc.filingDate[i], acc: rc.accessionNumber[i], doc });
      if (!FORM_5PCT.test(rc.form[i]) || rc.filingDate[i] < desde) continue;
      docs.push({ form: rc.form[i], d: rc.filingDate[i], acc: rc.accessionNumber[i], doc });
    }
    const cikN = String(Number(x.cik));
    // Formulários 4 mais novos que o último data set trimestral da SEC (o data set atrasa alguns meses).
    for (const dc of f4) {
      if (!/\.xml$/i.test(dc.doc)) continue;
      try {
        const f = lerForm4(await (await sec('https://www.sec.gov/Archives/edgar/data/' + cikN + '/' + dc.acc.replace(/-/g, '') + '/' + dc.doc)).text());
        if (f.emissor && String(Number(f.emissor)) !== cikN) continue;
        for (const t of f.out) (ins.get(x.tk) || ins.set(x.tk, []).get(x.tk)).push({ ...t, d: t.d || dc.d, acc: dc.acc });
        n4 += f.out.length;
      } catch (e) { /* um documento ruim não derruba a empresa */ }
      await L.espera(150);
    }
    if (AMOSTRA) console.log(x.tk, 'formulários 13D/G:', docs.length, JSON.stringify(docs.slice(0, 3)));
    const porNome = new Map();
    for (const dc of docs.slice(0, 14)) {
      if (!/\.xml$/i.test(dc.doc)) continue;
      try {
        const url = 'https://www.sec.gov/Archives/edgar/data/' + Number(x.cik) + '/' + dc.acc.replace(/-/g, '') + '/' + dc.doc;
        const xml = await (await sec(url)).text();
        const s = lerSchedule(xml);
        if (AMOSTRA && !porNome.size) console.log(x.tk, 'exemplo 13G:', url, JSON.stringify(s));
        if (s.emissor && String(Number(s.emissor)) !== cikN) continue; // 13G que a própria empresa entregou sobre outra companhia
        if (!s.nome || !(s.pct >= 0)) continue;
        const k = norm(s.nome);
        if (!porNome.has(k)) porNome.set(k, limpa({ nome: s.nome, pct: r2(s.pct), acoes: r0(s.acoes), d: dc.d, form: dc.form.replace(/^SCHEDULE /, 'SC ') }));
      } catch (e) { /* um documento ruim não derruba a empresa */ }
      await L.espera(150);
    }
    const g = [...porNome.values()].filter((y) => y.pct >= 5).sort((a, b) => b.pct - a.pct).slice(0, 8);
    if (g.length) { em(x.tk).g5 = g; n13++; }
  });
  console.log('13D/13G: empresas com participação acima de 5%:', n13, '· transações do Formulário 4 recentes:', n4);
  const umAno = new Date(agora.getTime() - 365 * 864e5).toISOString().slice(0, 10);
  for (const [tk, ls] of ins) { const r = insidersResumo(ls, umAno); if (r.ult?.length) em(tk).ins = { ...r, base: 'data sets ' + usados.join(' e ') + ' + Formulários 4 depois de ' + corteForm4 }; }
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
module.exports = { datasLiquidacao, trimestresRecentes, insidersDataset, insidersResumo, lerSchedule, lerForm4, tagXml };
