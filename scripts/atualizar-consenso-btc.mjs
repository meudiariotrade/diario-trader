#!/usr/bin/env node
/* v1235 — Coletor gratuito (R$ 0) de:
 * 1) Consenso Sell-Side & Forward P/E (Yahoo Finance público para ~65 ações líquidas B3 .SA)
 * 2) Aluguel de Ações / Short Interest (B3 LendingOpenPositionFile oficial público)
 * Salva dados-publicos/consenso-btc.json (zero Supabase, roda no GitHub Actions 1x/dia útil).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'dados-publicos', 'consenso-btc.json');
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const B3_LIQUIDAS = [
  'PETR4', 'VALE3', 'ITUB4', 'BBDC4', 'BBAS3', 'WEGE3', 'ABEV3', 'RENT3', 'SUZB3', 'PRIO3',
  'B3SA3', 'ELET3', 'RADL3', 'EQTL3', 'SBSP3', 'CPLE6', 'GGBR4', 'CSNA3', 'EMBR3', 'JBSS3',
  'VIVT3', 'TIMS3', 'UGPA3', 'BBSE3', 'CMIG4', 'TAEE11', 'KLBN11', 'SANB11', 'BPAC11', 'ITSA4',
  'CPFE3', 'CXSE3', 'PSSA3', 'SAPR11', 'EGIE3', 'ISAE4', 'CSMG3', 'MULT3', 'FLRY3', 'CYRE3',
  'DIRR3', 'CURY3', 'TOTS3', 'POMO4', 'INTB3', 'LEVE3', 'RDOR3', 'LREN3', 'MGLU3', 'VBBR3',
  'BRAV3', 'ENGI11', 'ENEV3', 'HYPE3', 'RAIL3', 'CCRO3', 'GOAU4', 'USIM5', 'CSAN3', 'RAIZ4',
  'HAPV3', 'NTCO3', 'ASAI3', 'CRFB3', 'STBP3', 'SLCE3', 'SMTO3', 'ALOS3', 'IGTI11', 'VIVA3',
];

const num = (v) => {
  const n = typeof v === 'object' && v !== null ? Number(v.raw) : Number(v);
  return Number.isFinite(n) ? n : null;
};

/* ---------- 1. Yahoo Finance Cookie/Crumb + quoteSummary ---------- */
async function obterYahooCrumb() {
  try {
    const r1 = await fetch('https://fc.yahoo.com', { headers: { 'User-Agent': UA }, redirect: 'manual', signal: AbortSignal.timeout(12000) });
    const setCookie = r1.headers.getSetCookie ? r1.headers.getSetCookie() : [r1.headers.get('set-cookie') || ''];
    const cookie = setCookie.map((c) => String(c).split(';')[0]).filter(Boolean).join('; ');
    const r2 = await fetch('https://query2.finance.yahoo.com/v1/test/getcrumb', {
      headers: { 'User-Agent': UA, Cookie: cookie },
      signal: AbortSignal.timeout(12000),
    });
    if (!r2.ok) return { cookie: '', crumb: '' };
    const crumb = (await r2.text()).trim();
    return { cookie, crumb };
  } catch {
    return { cookie: '', crumb: '' };
  }
}

async function coletarConsensoYahoo(tickers, auth) {
  const out = {};
  if (!auth.crumb) return out;
  for (const tk of tickers) {
    try {
      const sym = `${tk}.SA`;
      const url = `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(sym)}?modules=financialData,defaultKeyStatistics&crumb=${encodeURIComponent(auth.crumb)}`;
      const r = await fetch(url, { headers: { 'User-Agent': UA, Cookie: auth.cookie }, signal: AbortSignal.timeout(12000) });
      if (!r.ok) continue;
      const j = await r.json();
      const res = j?.quoteSummary?.result?.[0];
      if (!res) continue;
      const fd = res.financialData || {};
      const ks = res.defaultKeyStatistics || {};
      const alvoMedio = num(fd.targetMeanPrice);
      const alvoMin = num(fd.targetLowPrice);
      const alvoMax = num(fd.targetHighPrice);
      const nAnalistas = num(fd.numberOfAnalystOpinions);
      const forwardPE = num(ks.forwardPE);
      const crescLucro = num(fd.earningsGrowth);
      const crescRec = num(fd.revenueGrowth);
      const recChave = String(fd.recommendationKey || '').toLowerCase() || null;
      const recNota = num(fd.recommendationMean);
      if (alvoMedio != null || forwardPE != null || recChave) {
        out[tk] = {
          alvoMedio: alvoMedio != null ? +alvoMedio.toFixed(2) : null,
          alvoMin: alvoMin != null ? +alvoMin.toFixed(2) : null,
          alvoMax: alvoMax != null ? +alvoMax.toFixed(2) : null,
          nAnalistas: nAnalistas != null ? Math.round(nAnalistas) : null,
          forwardPE: forwardPE != null && forwardPE > 0 && forwardPE < 150 ? +forwardPE.toFixed(1) : null,
          crescLucroPct: crescLucro != null ? +(crescLucro * 100).toFixed(1) : null,
          crescRecPct: crescRec != null ? +(crescRec * 100).toFixed(1) : null,
          recChave,
          recNota: recNota != null ? +recNota.toFixed(2) : null,
        };
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 120));
  }
  return out;
}

/* ---------- 2. B3 Aluguel de Ações / Posições em Aberto (BTC) ---------- */
async function coletarBtcB3() {
  const out = {};
  let dataRef = null;
  const hoje = new Date();
  for (let d = 1; d <= 7; d++) {
    const dt = new Date(hoje.getTime() - d * 86400000);
    if (dt.getUTCDay() === 0 || dt.getUTCDay() === 6) continue;
    const iso = dt.toISOString().slice(0, 10);
    try {
      const reqUrl = `https://arquivos.b3.com.br/api/download/requestname?fileName=LendingOpenPositionFile&date=${iso}`;
      const r1 = await fetch(reqUrl, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
      if (!r1.ok) continue;
      const j1 = await r1.json();
      if (!j1?.token) continue;
      const r2 = await fetch(`https://arquivos.b3.com.br/api/download/?token=${encodeURIComponent(j1.token)}`, {
        headers: { 'User-Agent': UA },
        signal: AbortSignal.timeout(25000),
      });
      if (!r2.ok) continue;
      const csv = await r2.text();
      const lines = csv.replace(/^\uFEFF/, '').replace(/\r/g, '').split('\n').filter(Boolean);
      if (lines.length < 5) continue;
      const sep = lines[0].includes(';') ? ';' : ',';
      const hdr = lines[0].split(sep).map((x) => x.trim().toLowerCase());
      const iTk = hdr.findIndex((x) => x === 'tckrsymb' || x.includes('ticker') || x.includes('papel'));
      const iQtd = hdr.findIndex((x) => x === 'balqty' || x.includes('qtd') || x.includes('quantity'));
      const iVol = hdr.findIndex((x) => x === 'balval' || x.includes('val') || x.includes('volume'));
      if (iTk < 0 || iQtd < 0) continue;
      for (let i = 1; i < lines.length; i++) {
        const f = lines[i].split(sep);
        const tk = String(f[iTk] || '').trim().toUpperCase();
        if (!/^[A-Z]{4}\d{1,2}$/.test(tk)) continue;
        const qtd = Number(String(f[iQtd] || '0').replace(/\./g, '').replace(',', '.'));
        const vol = iVol >= 0 ? Number(String(f[iVol] || '0').replace(/\./g, '').replace(',', '.')) : 0;
        if (!(qtd > 0)) continue;
        const cur = out[tk] || { qtd: 0, volBrl: 0 };
        cur.qtd += qtd;
        cur.volBrl += Number.isFinite(vol) ? vol : 0;
        out[tk] = cur;
      }
      if (Object.keys(out).length >= 30) {
        dataRef = iso;
        break;
      }
    } catch {}
  }
  return { dataRef, itens: out };
}

async function main() {
  let anterior = null;
  try { anterior = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch {}

  const auth = await obterYahooCrumb();
  const [consenso, btc] = await Promise.all([
    coletarConsensoYahoo(B3_LIQUIDAS, auth),
    coletarBtcB3(),
  ]);

  const consFinal = Object.keys(consenso).length >= 10 ? consenso : (anterior?.consenso || consenso);
  const btcFinal = Object.keys(btc.itens).length >= 20 ? btc.itens : (anterior?.btc || btc.itens);

  const payload = {
    versao: 1,
    atualizado_em: new Date().toISOString(),
    btc_data: btc.dataRef || anterior?.btc_data || null,
    consenso_cobertos: Object.keys(consFinal).length,
    btc_cobertos: Object.keys(btcFinal).length,
    consenso: consFinal,
    btc: btcFinal,
  };

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(payload));
  console.log(`consenso-btc.json: consenso=${payload.consenso_cobertos}, btc=${payload.btc_cobertos} (${(fs.statSync(OUT).size / 1024).toFixed(1)} KB)`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
