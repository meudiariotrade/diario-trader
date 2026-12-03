#!/usr/bin/env node
/* v1235 — Coletor gratuito (R$ 0) de:
 * 1) Consenso Sell-Side & Forward P/E via TradingView Scanner (brazil/scan — ~100 ações líquidas B3)
 * 2) Aluguel de Ações / Short Interest via B3 CSV Bulk Download (LendingOpenPosition)
 * Salva dados-publicos/consenso-btc.json (zero Supabase, roda no GitHub Actions 1x/dia útil).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'dados-publicos', 'consenso-btc.json');
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';

const B3_LIQUIDAS = [
  'PETR4', 'PETR3', 'VALE3', 'ITUB4', 'ITSA4', 'BBDC4', 'BBDC3', 'BBAS3', 'WEGE3', 'ABEV3',
  'RENT3', 'SUZB3', 'PRIO3', 'B3SA3', 'ELET3', 'ELET6', 'RADL3', 'EQTL3', 'SBSP3', 'CPLE6',
  'GGBR4', 'GOAU4', 'CSNA3', 'USIM5', 'CMIN3', 'EMBR3', 'JBSS3', 'BRFS3', 'MRFG3', 'BEEF3',
  'VIVT3', 'TIMS3', 'UGPA3', 'VBBR3', 'BBSE3', 'CXSE3', 'PSSA3', 'IRBR3', 'CMIG4', 'TAEE11',
  'KLBN11', 'SANB11', 'BPAC11', 'CPFE3', 'SAPR11', 'EGIE3', 'ISAE4', 'CSMG3', 'MULT3', 'ALOS3',
  'IGTI11', 'FLRY3', 'RDOR3', 'HAPV3', 'ODPV3', 'CYRE3', 'DIRR3', 'CURY3', 'EZTC3', 'MRVE3',
  'TOTS3', 'INTB3', 'LWSA3', 'POMO4', 'LEVE3', 'TUPY3', 'KEPL3', 'LREN3', 'MGLU3', 'VIVA3',
  'AZZA3', 'BRAV3', 'RECV3', 'ENGI11', 'ENEV3', 'AURE3', 'NEOE3', 'ALUP11', 'HYPE3', 'RAIL3',
  'CCRO3', 'STBP3', 'CSAN3', 'RAIZ4', 'NTCO3', 'ASAI3', 'CRFB3', 'GMAT3', 'SLCE3', 'SMTO3',
  'BRKM5', 'UNIP6', 'DXCO3', 'VAMO3', 'COGN3', 'YDUQ3', 'FESA4', 'BRAP4', 'PORT3', 'PCAR3',
];

const num = (v) => {
  const n = typeof v === 'object' && v !== null ? Number(v.raw) : Number(v);
  return Number.isFinite(n) ? n : null;
};

/* ---------- 1. TradingView Scanner: Consenso Sell-Side & Forward P/E (1 único POST) ---------- */
function recChavePorNota(nota) {
  if (nota == null) return null;
  if (nota <= 1.75) return 'strong_buy';
  if (nota <= 2.45) return 'buy';
  if (nota <= 3.35) return 'hold';
  if (nota <= 4.15) return 'sell';
  return 'strong_sell';
}

async function coletarConsensoTradingView(tickers) {
  const out = {};
  const cols = [
    'price_target_1y',
    'price_target_average',
    'price_target_low',
    'price_target_high',
    'recommendation_mark',
    'price_earnings_forward_fy',
    'earnings_per_share_diluted_yoy_growth_ttm',
    'total_revenue_yoy_growth_ttm',
    'close',
  ];
  const chunkSize = 50;
  for (let i = 0; i < tickers.length; i += chunkSize) {
    const part = tickers.slice(i, i + chunkSize);
    try {
      const r = await fetch('https://scanner.tradingview.com/brazil/scan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': UA,
          Origin: 'https://www.tradingview.com',
          Referer: 'https://www.tradingview.com/',
        },
        body: JSON.stringify({
          symbols: { tickers: part.map((t) => `BMFBOVESPA:${t}`), query: { types: [] } },
          columns: cols,
        }),
        signal: AbortSignal.timeout(18000),
      });
      if (!r.ok) {
        const txt = await r.text().catch(() => '');
        console.warn(`TradingView scan HTTP ${r.status}: ${txt.slice(0, 140)}`);
        continue;
      }
      const j = await r.json();
      for (const item of j?.data || []) {
        const tk = String(item.s || '').split(':').pop().toUpperCase();
        const d = item.d || [];
        const alvo1y = num(d[0]);
        const alvoAvg = num(d[1]);
        const alvoMedio = alvoAvg ?? alvo1y;
        const alvoMin = num(d[2]);
        const alvoMax = num(d[3]);
        const recNota = num(d[4]);
        const forwardPE = num(d[5]);
        const crescLucro = num(d[6]);
        const crescRec = num(d[7]);
        const recChave = recChavePorNota(recNota);
        if (alvoMedio != null || forwardPE != null || recChave) {
          out[tk] = {
            alvoMedio: alvoMedio != null && alvoMedio > 0 ? +alvoMedio.toFixed(2) : null,
            alvoMin: alvoMin != null && alvoMin > 0 ? +alvoMin.toFixed(2) : null,
            alvoMax: alvoMax != null && alvoMax > 0 ? +alvoMax.toFixed(2) : null,
            nAnalistas: null,
            forwardPE: forwardPE != null && forwardPE > 0 && forwardPE < 150 ? +forwardPE.toFixed(1) : null,
            crescLucroPct: crescLucro != null ? +crescLucro.toFixed(1) : null,
            crescRecPct: crescRec != null ? +crescRec.toFixed(1) : null,
            recChave,
            recNota: recNota != null ? +recNota.toFixed(2) : null,
            fonte: 'TradingView',
          };
        }
      }
    } catch (e) {
      console.warn('TradingView scan erro:', e?.message || e);
    }
  }
  console.log(`TradingView Consenso OK: ${Object.keys(out).length} ativos`);
  return out;
}

/* ---------- 2. B3 Aluguel de Ações / Posições em Aberto (BTC) ---------- */
async function baixarCsvB3(fileName, iso) {
  const reqUrl = `https://arquivos.b3.com.br/api/download/requestname?fileName=${encodeURIComponent(fileName)}&date=${iso}`;
  const r1 = await fetch(reqUrl, {
    headers: { 'User-Agent': UA, Accept: 'application/json', Referer: 'https://arquivos.b3.com.br/' },
    signal: AbortSignal.timeout(15000),
  });
  if (!r1.ok) return { ok: false, status: r1.status };
  const j1 = await r1.json();
  if (!j1?.token) return { ok: false, status: 204 };
  const r2 = await fetch(`https://arquivos.b3.com.br/api/download/?token=${encodeURIComponent(j1.token)}`, {
    headers: { 'User-Agent': UA, Referer: 'https://arquivos.b3.com.br/' },
    signal: AbortSignal.timeout(25000),
  });
  if (!r2.ok) return { ok: false, status: r2.status };
  const buf = await r2.arrayBuffer();
  const csv = new TextDecoder('latin1').decode(buf);
  return { ok: true, csv };
}

async function coletarBtcB3() {
  const out = {};
  let dataRef = null;
  const hoje = new Date();
  const nomes = ['LendingOpenPosition', 'LoanBalance', 'LendingOpenPositionFile'];
  for (let d = 1; d <= 10; d++) {
    const dt = new Date(hoje.getTime() - d * 86400000);
    if (dt.getUTCDay() === 0 || dt.getUTCDay() === 6) continue;
    const iso = dt.toISOString().slice(0, 10);
    for (const fileName of nomes) {
      try {
        const res = await baixarCsvB3(fileName, iso);
        if (!res.ok) {
          if (d <= 2) console.warn(`B3 ${fileName} ${iso}: HTTP ${res.status}`);
          continue;
        }
        const lines = res.csv.replace(/^\uFEFF/, '').replace(/\r/g, '').split('\n').filter((l) => l.trim());
        if (lines.length < 5) continue;
        let hdrIdx = -1, sep = ';', hdr = [];
        for (let k = 0; k < Math.min(6, lines.length); k++) {
          const s = lines[k].includes(';') ? ';' : ',';
          const cols = lines[k].split(s).map((x) => x.trim().toLowerCase());
          if (cols.some((x) => x === 'tckrsymb' || x.includes('ticker') || x.includes('papel') || x === 'asst')) {
            hdrIdx = k; sep = s; hdr = cols; break;
          }
        }
        if (hdrIdx < 0) {
          console.warn(`B3 ${fileName} ${iso} cabecalho:`, lines[0].slice(0, 120));
          continue;
        }
        const iTk = hdr.findIndex((x) => x === 'tckrsymb' || x.includes('ticker') || x.includes('papel'));
        const iQtd = hdr.findIndex((x) => x === 'balqty' || x.includes('qtd') || x.includes('quantity') || x.includes('qty'));
        const iVol = hdr.findIndex((x) => x === 'balval' || x.includes('val') || x.includes('volume'));
        if (iTk < 0 || iQtd < 0) {
          console.warn(`B3 ${fileName} ${iso} cols:`, hdr.join(','));
          continue;
        }
        for (let i = hdrIdx + 1; i < lines.length; i++) {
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
          console.log(`B3 BTC OK (${fileName} · ${iso}): ${Object.keys(out).length} ativos`);
          return { dataRef, itens: out };
        }
      } catch (e) {
        if (d <= 2) console.warn(`B3 ${fileName} ${iso} erro:`, e?.message || e);
      }
    }
  }
  return { dataRef, itens: out };
}

async function main() {
  let anterior = null;
  try { anterior = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch {}

  const [consenso, btc] = await Promise.all([
    coletarConsensoTradingView(B3_LIQUIDAS),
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

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
