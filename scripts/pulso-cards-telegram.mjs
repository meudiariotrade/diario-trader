#!/usr/bin/env node
/**
 * v1362 — Gerador e publicador de Cards Editoriais & Institucionais para Telegram (PNG real via Chromium/SVG):
 *  1) Card Medo & Ganância Diário (🇧🇷 B3 · 🇺🇸 EUA · ₿ Cripto) — 3 gauges 0–100 + deltas + veredito.
 *  2) Card Sazonalidade Institucional (4 KPIs + barras ano a ano + média + melhor/pior) — BR e EUA + Eventos Famosos.
 *  3) Card Calendário Macro da Semana — Folha de Jornal (5 colunas Seg–Sex + Super Quarta + tarja de juros).
 *  4) Infográfico Editorial "Semana / Dia Decisivo · 🇺🇸 EUA × 🇧🇷 Brasil" (2 colunas com linha do tempo conectada).
 *  5) Gráfico Expectativas IPCA (Boletim Focus · Banco Central Olinda) — estilo Terminal Bloomberg.
 *
 * Zero Supabase: lê apenas o Cloudflare Worker público (diario-trader.lucianosilva43567.workers.dev) e BCB Olinda.
 */
import fs from 'node:fs';
import path from 'node:path';

const WORKER = (process.env.DIARIO_WORKER_URL || 'https://diario-trader.lucianosilva43567.workers.dev').replace(/\/+$/, '');
const TOKEN = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
const CHAT = (process.env.TELEGRAM_CHAT_ID || '').trim();
const MARCA = (process.env.PUB_MARCA || 'Diário de Trader').trim();

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MESES_CAP = MESES.map((m) => m[0].toUpperCase() + m.slice(1));
const MESES_CURTO = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
const DIAS_SEM = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

export const EVENTOS_FAMOSOS = Object.freeze({
  rally_fim_ano: { id: 'rally_fim_ano', titulo: 'Rally de Fim de Ano (Dezembro)', sub: 'Janela clássica de fluxo institucional, 13º salário, window dressing e Santa Claus Rally.', mes: 12, tag: '🎄 Evento Sazonal Clássico' },
  efeito_janeiro: { id: 'efeito_janeiro', titulo: 'Efeito Janeiro (Janeiro)', sub: 'Rebalanceamento de carteiras no início do ano e entrada de novos aportes globais.', mes: 1, tag: '🎆 Evento Sazonal Clássico' },
  sell_in_may: { id: 'sell_in_may', titulo: 'Sell in May and Go Away (Maio)', sub: 'Início histórico do semestre mais defensivo em Wall Street e ajuste de risco global.', mes: 5, tag: '📉 Evento Sazonal Clássico' },
  outubro_volatil: { id: 'outubro_volatil', titulo: 'Outubro Volátil (Efeito Outubro)', sub: 'Mês historicamente marcado por grandes picos de volatilidade e viradas de tendência.', mes: 10, tag: '⚡ Evento Sazonal Clássico' },
});

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmtPct = (v, sinal = true) => {
  if (v == null || !Number.isFinite(Number(v))) return '—';
  const n = Number(v), abs = Math.abs(n).toFixed(2).replace('.', ',');
  return !sinal ? `${abs}%` : `${n > 0 ? '+' : n < 0 ? '−' : ''}${abs}%`;
};
const fmtNum1 = (v) => (v == null || !Number.isFinite(Number(v)) ? '—' : Number(v).toFixed(1).replace('.', ','));

export function calcularEstatisticasSerie(pontos) {
  const validos = (Array.isArray(pontos) ? pontos : [])
    .filter((p) => p && Number.isFinite(Number(p.ano)) && Number.isFinite(Number(p.val)))
    .map((p) => ({ ano: Number(p.ano), val: Number(p.val) }))
    .sort((a, b) => a.ano - b.ano);
  if (!validos.length) return null;
  const vals = validos.map((p) => p.val), n = vals.length;
  const media = vals.reduce((a, b) => a + b, 0) / n;
  const ord = [...vals].sort((a, b) => a - b), mid = n >> 1;
  const mediana = n % 2 ? ord[mid] : (ord[mid - 1] + ord[mid]) / 2;
  const pos = vals.filter((x) => x > 0).length, neg = n - pos;
  const desvio = Math.sqrt(vals.reduce((acc, x) => acc + (x - media) ** 2, 0) / (n > 1 ? n - 1 : 1));
  let melhor = validos[0], pior = validos[0];
  for (const p of validos) { if (p.val > melhor.val) melhor = p; if (p.val < pior.val) pior = p; }
  return { pontos: validos, n, media, mediana, pos, neg, pctPos: (pos / n) * 100, desvio, melhor, pior, ultimo: validos[n - 1] };
}

/** Suporta tanto BR (dados.mes.matriz) quanto EUA (dados.ativos[0].mensal[idx].observacoes). */
export function extrairSerieMes(dadosSazonal, mesNum, maxAnos = 30) {
  const idx = Math.max(0, Math.min(11, (Number(mesNum) || 1) - 1));
  const pts = [];
  if (Array.isArray(dadosSazonal?.mes?.matriz)) {
    for (const row of dadosSazonal.mes.matriz) {
      const val = Array.isArray(row?.m) ? row.m[idx] : null;
      if (row?.ano && val != null && Number.isFinite(Number(val))) pts.push({ ano: Number(row.ano), val: Number(val) });
    }
  } else if (Array.isArray(dadosSazonal?.ativos)) {
    const spx = dadosSazonal.ativos.find((a) => a?.k === 'spx') || dadosSazonal.ativos[0];
    const obs = spx?.mensal?.[idx]?.observacoes;
    if (Array.isArray(obs)) {
      for (const o of obs) {
        if (o?.ano != null && o?.valor != null && Number.isFinite(Number(o.valor))) pts.push({ ano: Number(o.ano), val: Number(o.valor) });
      }
    }
  }
  pts.sort((a, b) => a.ano - b.ano);
  return maxAnos && pts.length > maxAnos ? pts.slice(-maxAnos) : pts;
}

export function escolherEventoDoDia(data = new Date()) {
  const mes = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', month: 'numeric' }).format(data));
  if (mes === 12) return EVENTOS_FAMOSOS.rally_fim_ano;
  if (mes === 1) return EVENTOS_FAMOSOS.efeito_janeiro;
  if (mes === 5) return EVENTOS_FAMOSOS.sell_in_may;
  if (mes === 10) return EVENTOS_FAMOSOS.outubro_volatil;
  return { id: `mes_${mes}`, titulo: `Sazonalidade de ${MESES_CAP[mes - 1]}`, sub: `Comportamento histórico de ${MESES[mes - 1]}, ano a ano.`, mes, tag: '📊 Radar de Sazonalidade' };
}

/* ==================== 1) CARD SAZONALIDADE (estilo Research) ==================== */
export function htmlCardSazonalidade({ mercado = 'BR', titulo, subtitulo, stats, fonte, tag = '📊 Sazonalidade' }) {
  const pts = stats.pontos;
  const W = 1120, H = 370, PL = 64, PR = 32, PT = 36, PB = 42;
  const maxAbs = Math.max(10, ...pts.map((p) => Math.abs(p.val)));
  const yMax = Math.ceil((maxAbs * 1.18) / 5) * 5, yMin = -yMax;
  const yOf = (v) => PT + ((yMax - v) / (yMax - yMin)) * (H - PT - PB);
  const yZero = yOf(0), yMed = yOf(stats.media);
  const slot = (W - PL - PR) / Math.max(1, pts.length);
  const barW = Math.max(10, Math.min(28, slot * 0.68));
  const ticks = [];
  const step = yMax <= 15 ? 5 : yMax <= 30 ? 10 : 15;
  for (let v = -yMax; v <= yMax; v += step) ticks.push(v);

  const gridSvg = ticks.map((v) => {
    const y = yOf(v).toFixed(1), strong = v === 0;
    return `<line x1="${PL}" x2="${W - PR}" y1="${y}" y2="${y}" stroke="${strong ? '#94A3B8' : '#E2E8F0'}" stroke-width="${strong ? 1.4 : 1}"/>`
      + `<text x="${PL - 10}" y="${(+y + 4).toFixed(1)}" text-anchor="end" font-size="13" fill="#64748B" font-family="system-ui,-apple-system,sans-serif">${v}%</text>`;
  }).join('');

  const barsSvg = pts.map((p, i) => {
    const cx = PL + slot * i + slot / 2, x = cx - barW / 2, yVal = yOf(p.val);
    const yTop = p.val >= 0 ? yVal : yZero, bh = Math.max(2, Math.abs(yVal - yZero));
    const fill = p.val >= 0 ? '#2E8B57' : '#B9382C', yy = String(p.ano).slice(-2);
    const showLbl = p.ano === stats.melhor.ano || p.ano === stats.pior.ano || p.ano === stats.ultimo.ano;
    const lbl = showLbl ? `<text x="${cx.toFixed(1)}" y="${(p.val >= 0 ? yTop - 8 : yTop + bh + 15).toFixed(1)}" text-anchor="middle" font-size="12.5" font-weight="700" fill="${fill}" font-family="system-ui,-apple-system,sans-serif">${esc(fmtPct(p.val))}</text>` : '';
    return `<rect x="${x.toFixed(1)}" y="${yTop.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="2.5" fill="${fill}"/>`
      + `<text x="${cx.toFixed(1)}" y="${H - 14}" text-anchor="middle" font-size="12" fill="#64748B" font-family="system-ui,-apple-system,sans-serif">${yy}</text>${lbl}`;
  }).join('');

  const band = mercado === 'US' ? '🇺🇸 S&amp;P 500 · EUA' : '🇧🇷 IBOVESPA · BRASIL';
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{width:1200px;height:760px;background:#FFFFFF;color:#0F172A;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:34px 40px 28px;display:flex;flex-direction:column;justify-content:space-between}
    .top-bar{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px}
    .badge{display:inline-flex;align-items:center;gap:8px;padding:6px 12px;border-radius:999px;background:#F1F5F9;border:1px solid #CBD5E1;font-size:13px;font-weight:700;color:#1E293B}
    .brand{font-size:13px;font-weight:700;color:#92400E;letter-spacing:.04em;text-transform:uppercase}
    .kpis{display:grid;grid-template-columns:repeat(4,1fr);border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;background:#F8FAFC;margin-bottom:16px}
    .kpi{padding:16px 20px;border-right:1px solid #E2E8F0}.kpi:last-child{border-right:0}
    .kpi span{display:block;font-size:12px;font-weight:700;letter-spacing:.06em;color:#64748B;text-transform:uppercase;margin-bottom:6px}
    .kpi b{font-size:32px;font-weight:800;font-variant-numeric:tabular-nums;color:#0F172A}
    .strip{display:flex;justify-content:space-between;align-items:center;font-size:15px;padding:0 2px 14px;border-bottom:1px solid #E2E8F0;margin-bottom:16px}
    .strip .altas{font-weight:700}.strip .melhor{font-weight:700;color:#15803D}.strip .pior{font-weight:700;color:#B91C1C}
    .chart-head{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:4px}
    .chart-head h1{font-size:21px;font-weight:800;letter-spacing:-.015em}.chart-head p{font-size:13.5px;color:#475569;margin-top:2px}
    .leg{display:flex;align-items:center;gap:8px;font-size:13.5px;font-weight:700;color:#1D4ED8}.leg i{display:inline-block;width:24px;border-top:2.5px dashed #1D4ED8}
    .foot{display:flex;justify-content:space-between;align-items:center;border-top:1px solid #E2E8F0;padding-top:12px;font-size:12.5px;color:#64748B}
  </style></head><body><div>
    <div class="top-bar"><span class="badge">${band} · ${esc(tag)}</span><span class="brand">${esc(MARCA)}</span></div>
    <div class="kpis">
      <div class="kpi"><span>Retorno médio</span><b style="color:${stats.media >= 0 ? '#166534' : '#991B1B'}">${esc(fmtPct(stats.media))}</b></div>
      <div class="kpi"><span>Mediana</span><b style="color:${stats.mediana >= 0 ? '#166534' : '#991B1B'}">${esc(fmtPct(stats.mediana))}</b></div>
      <div class="kpi"><span>Meses positivos</span><b>${esc(fmtNum1(stats.pctPos))}%</b></div>
      <div class="kpi"><span>Desvio-padrão</span><b>${esc(fmtPct(stats.desvio, false))}</b></div>
    </div>
    <div class="strip">
      <span class="altas">${stats.pos} altas / ${stats.neg} quedas (${stats.n} anos)</span>
      <span class="melhor">Melhor: ${stats.melhor.ano} (${esc(fmtPct(stats.melhor.val))})</span>
      <span class="pior">Pior: ${stats.pior.ano} (${esc(fmtPct(stats.pior.val))})</span>
    </div>
    <div class="chart-head"><div><h1>${esc(titulo)}</h1>${subtitulo ? `<p>${esc(subtitulo)}</p>` : ''}</div><span class="leg"><i></i> Média ${esc(fmtPct(stats.media))}</span></div>
    <svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${gridSvg}${barsSvg}<line x1="${PL}" x2="${W - PR}" y1="${yMed.toFixed(1)}" y2="${yMed.toFixed(1)}" stroke="#1D4ED8" stroke-width="2" stroke-dasharray="6 5"/></svg>
  </div><div class="foot"><span>${esc(fonte)}</span><span>Anos: ${pts[0].ano}–${pts[pts.length - 1].ano} · Passado não garante resultado futuro.</span></div></body></html>`;
}

/* ==================== 2) CARD MEDO & GANÂNCIA DIÁRIO ==================== */
const corSent = (v) => (v == null ? '#64748B' : v < 25 ? '#DC2626' : v < 45 ? '#D97706' : v <= 55 ? '#CA8A04' : v <= 75 ? '#16A34A' : '#15803D');
const rotSent = (v) => (v == null ? 'Indisponível' : v < 25 ? 'Medo Extremo' : v < 45 ? 'Medo' : v <= 55 ? 'Neutro' : v <= 75 ? 'Ganância' : 'Ganância Extrema');

function svgGauge(val) {
  const pt = (p) => [150 + 112 * Math.cos(Math.PI * (1 - p)), 148 - 112 * Math.sin(Math.PI * (1 - p))];
  const arc = (a, b, c) => { const [x1, y1] = pt(a), [x2, y2] = pt(b); return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)} A112 112 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${c}" stroke-width="22" fill="none" stroke-linecap="${a === 0 || b === 1 ? 'round' : 'butt'}"/>`; };
  const v = val == null ? null : Math.max(0, Math.min(100, Number(val)));
  const [px, py] = pt(v == null ? 0.5 : v / 100);
  return `<svg width="300" height="172" viewBox="0 0 300 172">${arc(0, 0.25, '#DC2626')}${arc(0.25, 0.45, '#F59E0B')}${arc(0.45, 0.55, '#EAB308')}${arc(0.55, 0.75, '#22C55E')}${arc(0.75, 1, '#15803D')}<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="13" fill="#0F172A" stroke="${corSent(v)}" stroke-width="6"/><text x="150" y="128" text-anchor="middle" font-size="54" font-weight="800" fill="#F8FAFC" font-family="system-ui,-apple-system,sans-serif">${v == null ? '—' : Math.round(v)}</text><text x="34" y="168" text-anchor="middle" font-size="12" fill="#94A3B8" font-family="system-ui,sans-serif">0</text><text x="266" y="168" text-anchor="middle" font-size="12" fill="#94A3B8" font-family="system-ui,sans-serif">100</text></svg>`;
}

export function htmlCardMedoGanancia(snt, dataTxt) {
  const blocos = [
    { titulo: '🇧🇷 Bolsa Brasil (B3)', d: snt?.b3 },
    { titulo: '🇺🇸 Bolsa EUA (CNN)', d: snt?.eua },
    { titulo: '₿ Cripto (Global)', d: snt?.cripto },
  ];
  const vals = blocos.map((b) => b.d?.valor).filter((x) => Number.isFinite(Number(x))).map(Number);
  const media = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
  const veredito = media == null ? 'Termômetros em atualização.'
    : media < 25 ? 'Medo extremo predominante — volatilidade elevada, aguarde confirmação técnica e reduza alavancagem.'
    : media < 45 ? 'Mercado em postura defensiva — priorize gestão de risco e seletividade nas entradas.'
    : media <= 55 ? 'Sentimento equilibrado (neutro) — preço e fluxo mandam, sem distorção emocional extrema.'
    : media <= 75 ? 'Apetite a risco construtivo (ganância) — tendência favorável, evite perseguir rompimentos esticados.'
    : 'Euforia no mercado (ganância extrema) — proteja lucros, ajuste stops e evite aumentar mão no topo.';
  const deltaTxt = (atual, ant) => (atual == null || ant == null ? '—' : `${ant} (${atual - ant > 0 ? '+' : atual - ant < 0 ? '−' : ''}${Math.abs(Math.round(atual - ant))})`);

  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{width:1200px;height:760px;background:radial-gradient(110% 100% at 50% 0%,#151C2C 0%,#090D16 70%);color:#F8FAFC;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:38px 42px 30px;display:flex;flex-direction:column;justify-content:space-between}
    .hd{display:flex;justify-content:space-between;align-items:flex-start}.hd h1{font-size:32px;font-weight:800}.hd p{font-size:15px;color:#94A3B8;margin-top:6px}
    .pill{padding:8px 14px;border-radius:999px;background:rgba(245,158,11,.14);border:1px solid rgba(245,158,11,.45);color:#FDE68A;font-size:13px;font-weight:700}
    .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;margin:24px 0}
    .card{background:linear-gradient(180deg,rgba(28,36,52,.9),rgba(14,19,30,.95));border:1px solid rgba(255,255,255,.1);border-radius:20px;padding:22px 20px;display:flex;flex-direction:column;align-items:center}
    .card h2{font-size:18px;font-weight:700;color:#E2E8F0;margin-bottom:10px}.rot{font-size:20px;font-weight:800;margin:4px 0 14px}
    .metas{width:100%;display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding-top:14px;border-top:1px solid rgba(255,255,255,.08);text-align:center}
    .metas span{display:block;font-size:11px;color:#94A3B8;text-transform:uppercase}.metas b{display:block;font-size:14px;color:#F8FAFC;margin-top:3px}
    .ver{background:rgba(245,158,11,.09);border:1px solid rgba(245,158,11,.35);border-radius:14px;padding:16px 20px;font-size:16px;line-height:1.45;color:#FEF3C7}
    .ft{display:flex;justify-content:space-between;font-size:12.5px;color:#64748B;margin-top:16px}
  </style></head><body>
    <div class="hd"><div><h1>🌡️ Medo &amp; Ganância · Termômetro Diário</h1><p>Humor dos mercados de 0 (Medo Extremo) a 100 (Ganância Extrema) · ${esc(dataTxt)}</p></div><span class="pill">${esc(MARCA)} · Pulso</span></div>
    <div class="grid">${blocos.map(({ titulo, d }) => {
      const v = d?.valor ?? null;
      return `<div class="card"><h2>${titulo}</h2>${svgGauge(v)}<div class="rot" style="color:${corSent(v)}">${esc(d?.rotulo || rotSent(v))}</div><div class="metas"><div><span>Ontem</span><b>${esc(deltaTxt(v, d?.ontem))}</b></div><div><span>1 Sem</span><b>${d?.semana ?? '—'}</b></div><div><span>1 Mês</span><b>${d?.mes ?? '—'}</b></div></div></div>`;
    }).join('')}</div>
    <div class="ver"><b>Leitura do dia${media != null ? ` (média ${media}/100 · ${rotSent(media)})` : ''}:</b> ${esc(veredito)}</div>
    <div class="ft"><span>Fontes: B3 (índice próprio Diário de Trader) · EUA (CNN Fear &amp; Greed) · Cripto (Alternative.me)</span><span>Uso informativo</span></div>
  </body></html>`;
}

/* ==================== 3) CALENDÁRIO MACRO DA SEMANA — FOLHA DE JORNAL (IMG_2286) ==================== */
const PAIS_ROT = { BR: 'Brasil', US: 'EUA', EU: 'Z. Euro', CN: 'China', UK: 'Reino Unido', JP: 'Japão' };
const PAIS_OK = new Set(['BR', 'US', 'EU', 'CN']);

function horaBr(iso) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));
}
function diaBrIso(iso) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(iso));
}

export function htmlCardCalendarioJornal(agenda) {
  const evs = (Array.isArray(agenda?.eventos) ? agenda.eventos : [])
    .filter((e) => e && e.em && PAIS_OK.has(String(e.p || '').toUpperCase()))
    .map((e) => ({
      dia: diaBrIso(e.em),
      hora: horaBr(e.em),
      pais: PAIS_ROT[String(e.p).toUpperCase()] || String(e.p),
      cod: String(e.p).toUpperCase(),
      titulo: String(e.t || e.orig || '').replace(/^United States-|^Brazil-/i, '').trim().slice(0, 44),
      imp: Number(e.imp || 0),
      val: e.proj != null && e.proj !== '' ? String(e.proj) : (e.ant != null && e.ant !== '' ? String(e.ant) : '—'),
      codP: String(e.p || '').toUpperCase(),
      rawOrig: String(e.orig || e.t || ''),
    }))
    .map((e) => {
      const combo = `${e.titulo} ${e.rawOrig}`;
      // v1803: TJLP ("Long-Term Interest Rate") e atas não são decisão de juros; antes a TJLP de 31/12 saiu como Copom.
      const isProjOrRes = /projection|reserve balance|bill|auction|tjlp|\btlp\b|long[- ]term|mortgage|loan|minutes|\bata\b/i.test(combo);
      const isFed = e.codP === 'US' && !isProjOrRes && /(?:^|\b)(interest rate|fed\b.*(?:rate|juros|decis)|fomc|decis[aã]o de juros)\b/i.test(combo);
      const isCopom = e.codP === 'BR' && !isProjOrRes && /(decis[aã]o de juros|interest rate decision|copom|selic)/i.test(combo);
      const isBce = e.codP === 'EU' && !isProjOrRes && /(decis[aã]o de juros|interest rate|deposit facility|ecb|bce)/i.test(combo);
      const ruido = /\bMBA\b|Baker Hughes|EIA (?:Cushing|Heating|Distillate|Gasoline|Ethanol|Product|Refinery|Crude Oil Exports)|Interest Rate Projection|Reserve Balances|3-Month Bill|6-Month Bill|4-Week Bill|8-Week Bill|52-Week Bill|CPI-W\b|Consumer Price Index\b|s\.a\.\b/i.test(combo);
      const topMacro = /\b(payroll|cpi|ipca|pce|pib|gdp|igp-?di|igp-?m|ibc-?br|relat[oó]rio focus|fomc|copom|selic|taxa de juros|decis[aã]o de juros|interest rate|bce|ecb|infla[cç][aã]o)\b/i.test(combo);
      const imp = (isFed || isCopom || isBce) ? 2 : e.imp;
      const isNivelIdx = /\b(cpi|ipca|infla[cç][aã]o)\b/i.test(combo) && !/%/.test(e.val) && e.val !== '—';
      const peso = (isFed || isCopom) ? 100 : isBce ? 90 : (ruido || isNivelIdx) ? 1 : (imp >= 1 ? 70 : 0) + (topMacro ? 35 : 0) + (e.codP === 'BR' || e.codP === 'US' ? 10 : 5);
      const titCurto = e.titulo
        .replace(/^N[úu]cleo da infla[cç][aã]o\s*\(CPI\)\s*/i, 'Núcleo CPI ')
        .replace(/^Infla[cç][aã]o ao consumidor\s*\(CPI\)\s*/i, e.codP === 'BR' ? 'IPCA ' : 'CPI ')
        .replace(/^IPCA\s+Infla[cç][aã]o ao consumidor.*/i, 'IPCA (Brasil)')
        .replace(/^Infla[cç][aã]o ao produtor\s*\(PPI\)\s*/i, 'PPI ')
        .replace(/^IBC-Br\s*\(pr[ée]via do PIB\)/i, 'IBC-Br (Prévia PIB)')
        .replace(/\s+/g, ' ').trim();
      const titulo = isFed ? 'Decisão de juros (Fed · FOMC)' : isCopom ? 'Decisão de juros (Copom · Selic)' : titCurto;
      const fam = titulo.toLowerCase().replace(/\b(mensal|anual|tri\/tri|mom|yoy|qoq|3rd est|2nd est|final|pr[ée]via|prelim|s\.a\.|sa|nsa)\b/g, '').replace(/[^a-z0-9]/g, '').slice(0, 14);
      return { ...e, titulo, imp, peso, isFed, isCopom, fam };
    })
    .sort((a, b) => (a.dia + a.hora).localeCompare(b.dia + b.hora));

  // Agrupa dias úteis (Segunda a Sexta)
  const porDia = new Map();
  for (const e of evs) {
    const dow = new Date(`${e.dia}T12:00:00Z`).getUTCDay();
    if (dow === 0 || dow === 6) continue;
    if (!porDia.has(e.dia)) porDia.set(e.dia, []);
    porDia.get(e.dia).push(e);
  }
  const diasOrd = [...porDia.keys()].sort().slice(0, 5);
  const colunas = diasOrd.map((iso) => {
    const dt = new Date(`${iso}T12:00:00Z`);
    const listaDia = porDia.get(iso) || [];
    const ord = [...listaDia].sort((a, b) => (b.peso - a.peso) || a.hora.localeCompare(b.hora));
    const vistosTit = new Set(), contFam = new Map(), sel = [];
    for (const it of ord) {
      if (sel.length >= 8) break;
      const kTit = `${it.hora}|${it.codP}|${it.titulo.toLowerCase()}`;
      if (vistosTit.has(kTit)) continue;
      const kFam = `${it.hora}|${it.codP}|${it.fam}`;
      const limFam = it.imp >= 1 ? 2 : 1;
      if ((contFam.get(kFam) || 0) >= limFam) continue;
      vistosTit.add(kTit);
      contFam.set(kFam, (contFam.get(kFam) || 0) + 1);
      sel.push(it);
    }
    const selecionados = sel.sort((a, b) => a.hora.localeCompare(b.hora));
    const fed = listaDia.find((x) => x.isFed) || null;
    const copom = listaDia.find((x) => x.isCopom) || null;
    return {
      iso,
      nome: DIAS_SEM[dt.getUTCDay()],
      num: dt.getUTCDate(),
      mesCurto: MESES_CURTO[dt.getUTCMonth()],
      ano: dt.getUTCFullYear(),
      superQuarta: Boolean(fed && copom),
      itens: selecionados,
      fed,
      copom,
    };
  });

  const pri = colunas[0], ult = colunas[colunas.length - 1];
  const faixa = pri && ult ? `${String(pri.num).padStart(2, '0')}${pri.mesCurto !== ult.mesCurto ? ' ' + pri.mesCurto : ''}–${String(ult.num).padStart(2, '0')} ${ult.mesCurto} ${ult.ano}` : 'SEMANA ATUAL';
  const fedEv = colunas.find((c) => c.fed);
  const copomEv = colunas.find((c) => c.copom);

  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{width:1200px;height:860px;background:#FAF8F4;color:#14171F;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:34px 40px 28px;display:flex;flex-direction:column;justify-content:space-between}
    .kicker{font-size:12px;font-weight:700;letter-spacing:.12em;color:#78716C;text-transform:uppercase;margin-bottom:4px}
    .head{display:flex;justify-content:space-between;align-items:baseline;border-bottom:2px solid #14171F;padding-bottom:12px;margin-bottom:16px}
    .head h1{font-family:Georgia,"Times New Roman",serif;font-size:40px;font-weight:700;letter-spacing:-.02em;color:#14171F}
    .leg{display:flex;align-items:center;gap:6px;font-size:13px;color:#57534E}.dot{width:8px;height:8px;border-radius:50%;background:#DC2626;display:inline-block}
    .cols{display:grid;grid-template-columns:repeat(${Math.max(1, colunas.length)},1fr);gap:0;flex:1;min-height:0}
    .col{padding:10px 14px;border-right:1px solid #E7E5E4;display:flex;flex-direction:column;gap:10px}
    .col:last-child{border-right:0}
    .col.sq{background:#F5EBE6;border-radius:10px;border-right-color:transparent}
    .col-hd{display:flex;align-items:baseline;gap:6px;padding-bottom:6px;border-bottom:1px solid #D6D3D1}
    .col-hd b{font-size:17px;font-weight:800;color:#1C1917}.col-hd span{font-size:14px;color:#78716C;font-weight:600}
    .sq-badge{display:inline-block;background:#C2410C;color:#FFF;font-size:10px;font-weight:800;letter-spacing:.08em;padding:3px 7px;border-radius:4px;text-transform:uppercase;margin-top:2px;width:fit-content}
    .sq-sub{font-size:11px;font-style:italic;color:#7C2D12;line-height:1.25}
    .ev{padding-bottom:8px;border-bottom:1px solid rgba(28,25,23,.07)}
    .ev:last-child{border-bottom:0}
    .ev-top{display:flex;justify-content:space-between;align-items:center;font-size:11.5px;color:#78716C;font-variant-numeric:tabular-nums;margin-bottom:2px}
    .ev-top .l{display:flex;align-items:center;gap:5px}
    .ev-top .v{font-weight:700;color:#57534E}
    .ev.hi .ev-top .v{color:#B91C1C}
    .ev-tit{font-size:13.2px;line-height:1.25;color:#292524;font-weight:500}
    .ev.hi .ev-tit{font-weight:800;color:#0F172A}
    .foot{display:flex;justify-content:space-between;align-items:center;gap:16px;margin-top:16px}
    .banner{flex:1;background:#161A23;color:#F8FAFC;border-radius:10px;padding:14px 22px;display:flex;align-items:center;gap:34px}
    .banner .t{font-family:Georgia,serif;font-style:italic;font-size:17px;color:#E2E8F0;line-height:1.2}
    .banner .m span{display:block;font-size:10.5px;letter-spacing:.08em;color:#94A3B8;text-transform:uppercase}
    .banner .m b{font-size:20px;font-weight:800;color:#F59E0B;font-variant-numeric:tabular-nums}
    .sig{text-align:right;font-size:13px;color:#44403C}.sig b{display:block;font-size:14.5px;color:#14171F}
  </style></head><body>
    <div>
      <div class="kicker">AGENDA DA SEMANA · ${esc(faixa)}</div>
      <div class="head"><h1>Calendário macro</h1><span class="leg"><i class="dot"></i> alta relevância</span></div>
    </div>
    <div class="cols">${colunas.map((c) => `
      <div class="col${c.superQuarta ? ' sq' : ''}">
        <div class="col-hd"><b>${esc(c.nome)}</b><span>${c.num}</span></div>
        ${c.superQuarta ? '<span class="sq-badge">SUPER QUARTA</span><div class="sq-sub">Fed e Copom decidem juros no mesmo dia</div>' : ''}
        ${c.itens.length ? c.itens.map((x) => `<div class="ev${x.imp >= 1 ? ' hi' : ''}">
          <div class="ev-top"><span class="l">${x.imp >= 1 ? '<i class="dot"></i>' : ''}<b>${esc(x.hora)}</b> ${esc(x.pais)}</span><span class="v">${esc(x.val)}</span></div>
          <div class="ev-tit">${esc(x.titulo)}</div>
        </div>`).join('') : '<div class="ev-tit" style="color:#A8A29E">Agenda leve</div>'}
      </div>`).join('')}
    </div>
    <div class="foot">
      <div class="banner">
        <div class="t">${fedEv || copomEv ? 'Decisões de<br/>juros' : 'Radar da<br/>semana'}</div>
        ${fedEv ? `<div class="m"><span>FED · FOMC · ${esc(fedEv.fed.hora)}</span><b>${esc(fedEv.fed.val)}</b></div>` : ''}
        ${copomEv ? `<div class="m"><span>COPOM · BACEN · ${esc(copomEv.copom.hora)}</span><b>${esc(copomEv.copom.val)}</b></div>` : ''}
        ${!fedEv && !copomEv ? `<div class="m"><span>EVENTOS MONITORADOS</span><b>${evs.length} indicadores (BR · EUA · EUR · CHN)</b></div>` : `<div class="m"><span>QUANDO</span><b>${esc((fedEv || copomEv).nome.slice(0, 3))} ${(fedEv || copomEv).num}</b></div>`}
      </div>
      <div class="sig"><b>${esc(MARCA)}</b>consenso de mercado</div>
    </div>
  </body></html>`;
}

/* ==================== 4) INFOGRÁFICO EDITORIAL EUA × BRASIL (IMG_2283) ==================== */
export function htmlCardResumoEuaBr({ euaItens, brItens, dataTxt, tituloDestaque = 'semana decisiva' }) {
  const renderCol = (bandeira, nome, itens) => `
    <div class="col">
      <div class="chd"><span class="fl">${bandeira}</span><b>${nome}</b></div>
      <div class="tl">${itens.map((it) => `
        <div class="item">
          <div class="nd"></div>
          <div>
            <h3>${esc(it.titulo)}</h3>
            <p>${esc(it.desc)}</p>
          </div>
        </div>`).join('')}
      </div>
    </div>`;

  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{width:1080px;height:1080px;background-color:#F6F6F3;background-image:linear-gradient(rgba(15,23,42,.04) 1px,transparent 1px),linear-gradient(90deg,rgba(15,23,42,.04) 1px,transparent 1px);background-size:28px 28px;color:#1E293B;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:54px 56px 40px;display:flex;flex-direction:column;justify-content:space-between}
    h1{font-size:52px;font-weight:900;line-height:1.12;letter-spacing:-.03em;color:#1E293B;margin-bottom:36px}
    h1 mark{background:#B8E986;color:#14281D;padding:2px 14px;border-radius:10px}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:42px;flex:1}
    .chd{display:flex;align-items:center;gap:12px;margin-bottom:22px}.fl{font-size:32px}.chd b{font-size:20px;font-weight:800;letter-spacing:.04em;color:#1E293B}
    .tl{position:relative;padding-left:28px;display:flex;flex-direction:column;gap:22px}
    .tl::before{content:"";position:absolute;left:7px;top:8px;bottom:12px;width:2.5px;background:linear-gradient(180deg,#16A34A,#86EFAC)}
    .item{position:relative}.nd{position:absolute;left:-27px;top:6px;width:13px;height:13px;border-radius:50%;background:#16A34A;border:3px solid #F6F6F3;box-shadow:0 0 0 2px #16A34A}
    .item h3{font-size:19px;font-weight:800;color:#0F172A;margin-bottom:4px;line-height:1.25}
    .item p{font-size:15.5px;line-height:1.42;color:#334155}
    .ft{display:flex;justify-content:space-between;align-items:center;border-top:1px solid rgba(15,23,42,.1);padding-top:18px;font-size:14.5px;color:#475569}
    .ft b{color:#0F172A}
  </style></head><body>
    <div>
      <h1>Uma <mark>${esc(tituloDestaque)}</mark><br/>para os mercados</h1>
      <div class="grid">
        ${renderCol('🇺🇸', 'ESTADOS UNIDOS', euaItens.slice(0, 5))}
        ${renderCol('🇧🇷', 'BRASIL', brItens.slice(0, 5))}
      </div>
    </div>
    <div class="ft">
      <span><b>${esc(MARCA)}</b> · Inteligência de Mercado · ${esc(dataTxt)}</span>
      <span>Dados reais: Worker Cloudflare · Zero ruído</span>
    </div>
  </body></html>`;
}

/* ==================== 5) GRÁFICO EXPECTATIVAS IPCA (BOLETIM FOCUS · BLOOMBERG, IMG_2285) ==================== */
export function htmlCardFocusIpca(seriesPorAno, dataTxt) {
  const anos = Object.keys(seriesPorAno).sort();
  const cores = ['#EF4444', '#F8FAFC', '#84CC16'];
  const allPts = anos.flatMap((a) => seriesPorAno[a]);
  const allDates = [...new Set(allPts.map((p) => p.d))].sort();
  const vals = allPts.map((p) => p.v);
  const yMin = Math.floor((Math.min(...vals) - 0.3) * 2) / 2;
  const yMax = Math.ceil((Math.max(...vals) + 0.3) * 2) / 2;
  const W = 1120, H = 560, PL = 24, PR = 92, PT = 28, PB = 44;
  const xOf = (idx) => PL + (idx / Math.max(1, allDates.length - 1)) * (W - PL - PR);
  const yOf = (v) => PT + ((yMax - v) / Math.max(0.5, yMax - yMin)) * (H - PT - PB);
  const dateIdx = new Map(allDates.map((d, i) => [d, i]));

  const yTicks = [];
  for (let v = yMin; v <= yMax + 0.01; v += 0.5) yTicks.push(+v.toFixed(2));
  const gridY = yTicks.map((v) => {
    const y = yOf(v).toFixed(1);
    return `<line x1="${PL}" x2="${W - PR}" y1="${y}" y2="${y}" stroke="rgba(148,163,184,.16)" stroke-dasharray="3 4"/>`
      + `<text x="${W - PR + 10}" y="${(+y + 4).toFixed(1)}" font-size="13" fill="#94A3B8" font-family="ui-monospace,monospace">${v.toFixed(2)}</text>`;
  }).join('');

  const xLabels = [];
  const seenM = new Set();
  allDates.forEach((d, i) => {
    const ym = d.slice(0, 7);
    if (!seenM.has(ym)) {
      seenM.add(ym);
      const m = Number(d.slice(5, 7)) - 1;
      const x = xOf(i).toFixed(1);
      xLabels.push(`<line x1="${x}" x2="${x}" y1="${PT}" y2="${H - PB}" stroke="rgba(148,163,184,.1)" stroke-dasharray="3 4"/>`
        + `<text x="${x}" y="${H - 16}" text-anchor="middle" font-size="13" fill="#94A3B8" font-family="ui-monospace,monospace">${MESES_CURTO[m]}</text>`);
    }
  });

  const paths = anos.map((ano, idx) => {
    const arr = seriesPorAno[ano] || [];
    if (!arr.length) return '';
    const cor = cores[idx % cores.length];
    const dStr = arr.map((p, i) => `${i ? 'L' : 'M'}${xOf(dateIdx.get(p.d)).toFixed(1)},${yOf(p.v).toFixed(1)}`).join(' ');
    const ult = arr[arr.length - 1];
    const ly = yOf(ult.v);
    const lx = xOf(dateIdx.get(ult.d));
    const txtCor = idx === 1 ? '#0F172A' : '#FFFFFF';
    return `<path d="${dStr}" fill="none" stroke="${cor}" stroke-width="2.8" stroke-linejoin="round"/>`
      + `<text x="${Math.max(PL + 40, lx - 68).toFixed(1)}" y="${(ly - 12).toFixed(1)}" font-size="18" font-weight="800" fill="${cor}" font-family="system-ui,sans-serif">${ano}</text>`
      + `<rect x="${W - PR + 4}" y="${(ly - 11).toFixed(1)}" width="62" height="22" rx="3" fill="${cor}"/>`
      + `<text x="${W - PR + 35}" y="${(ly + 4).toFixed(1)}" text-anchor="middle" font-size="13" font-weight="800" fill="${txtCor}" font-family="ui-monospace,monospace">${ult.v.toFixed(2)}</text>`;
  }).join('');

  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{width:1200px;height:740px;background:#070B12;color:#E2E8F0;font-family:system-ui,-apple-system,sans-serif;padding:24px 36px;display:flex;flex-direction:column;justify-content:space-between}
    .bar{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #1E293B;padding-bottom:10px}
    .bar .l{font-size:15px;font-weight:700;color:#38BDF8;letter-spacing:.02em}
    .bar .r{font-size:12.5px;color:#F59E0B;font-family:ui-monospace,monospace;font-weight:700}
    .sub{font-size:13px;color:#94A3B8;margin-top:8px;font-family:ui-monospace,monospace}
    .chart{position:relative;flex:1;display:flex;align-items:center;justify-content:center}
    .wm{position:absolute;bottom:76px;left:50%;transform:translateX(-50%);font-size:19px;font-weight:800;letter-spacing:.08em;color:rgba(248,250,252,.85);pointer-events:none}
    .ft{display:flex;justify-content:space-between;border-top:1px solid #1E293B;padding-top:10px;font-size:12px;color:#64748B;font-family:ui-monospace,monospace}
  </style></head><body>
    <div>
      <div class="bar"><span class="l">Brazil CPI IPCA Median Market Expectation YoY · Boletim Focus (BCB)</span><span class="r">${esc(MARCA.toUpperCase())} TERMINAL · ${esc(dataTxt)}</span></div>
      <div class="sub">Últimos 6 meses · Mediana das expectativas anuais de inflação (% a.a.) · ${anos.join(' / ')}</div>
    </div>
    <div class="chart">
      <svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${gridY}${xLabels.join('')}${paths}</svg>
      <div class="wm">BRAZIL MEDIAN INFLATION EXPECTATIONS</div>
    </div>
    <div class="ft"><span>Fonte: Banco Central do Brasil (API Olinda · ExpectativasMercadoAnuais / IPCA)</span><span>Base de cálculo: 0 (mercado completo)</span></div>
  </body></html>`;
}

async function fetchJson(url) {
  const r = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`HTTP ${r.status} em ${url}`);
  return r.json();
}

async function buscarFocusIpca() {
  const anoAtual = new Date().getUTCFullYear();
  const anos = [anoAtual, anoAtual + 1, anoAtual + 2];
  const desde = new Date(Date.now() - 190 * 86400e3).toISOString().slice(0, 10);
  const out = {};
  for (const a of anos) {
    const url = `https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoAnuais?$filter=Indicador%20eq%20'IPCA'%20and%20DataReferencia%20eq%20'${a}'%20and%20baseCalculo%20eq%200%20and%20Data%20ge%20'${desde}'&$orderby=Data%20asc&$top=200&$format=json`;
    const j = await fetchJson(url);
    out[String(a)] = (j?.value || []).filter((x) => x.Data && Number.isFinite(Number(x.Mediana))).map((x) => ({ d: x.Data, v: Number(x.Mediana) }));
  }
  return out;
}

async function renderHtmlToPng(html, width = 1200, height = 760) {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 });
    await page.setContent(html, { waitUntil: 'load' });
    return await page.screenshot({ type: 'png' });
  } finally {
    await browser.close();
  }
}

async function enviarFotoTelegram(pngBuffer, caption, nomeArquivo) {
  if (!TOKEN || !CHAT) throw new Error('TELEGRAM_BOT_TOKEN ou TELEGRAM_CHAT_ID ausentes.');
  const fd = new FormData();
  fd.append('chat_id', CHAT);
  // v1791: cortar no meio de uma tag (<i>) fazia o Telegram recusar a foto; corta por linha inteira.
  let leg = String(caption || '');
  while (leg.length > 1024 && leg.includes('\n')) leg = leg.slice(0, leg.lastIndexOf('\n'));
  if (leg.length > 1024) leg = leg.replace(/<[^>]+>/g, '').slice(0, 1024);
  fd.append('caption', leg);
  fd.append('parse_mode', 'HTML');
  fd.append('photo', new Blob([pngBuffer], { type: 'image/png' }), nomeArquivo);
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/sendPhoto`, { method: 'POST', body: fd });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j?.ok) throw new Error(`Telegram sendPhoto falhou (${r.status}): ${j?.description || 'erro'}`);
  return j;
}

function buscarArcaboucoFiscal() {
  const local = path.resolve('dados-publicos/arcabouco-fiscal.json');
  if (fs.existsSync(local)) {
    const j = JSON.parse(fs.readFileSync(local, 'utf8'));
    if (j?.rtn?.despesa_real_anual?.length) return Promise.resolve(j);
  }
  return fetchJson('https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/arcabouco-fiscal.json');
}

function htmlCardArcaboucoFiscal(dados) {
  const rtn = dados?.rtn || {};
  const bcb = dados?.realidade_bcb || {};
  const focus = dados?.focus || {};
  const prop = dados?.proposta_2027 || null;
  const serie = Array.isArray(rtn.despesa_real_anual) ? rtn.despesa_real_anual : [];
  const placar = Array.isArray(dados?.placar) ? dados.placar : [];
  const ult = serie[serie.length - 1] || {};
  const ultComp = [...serie].reverse().find((x) => !x.parcial) || {};
  const teto = Number(dados?.metas?.despesa_teto_arcabouco ?? 2.5);
  const gatilho27 = Number(prop?.gatilho_despesa_real ?? 1.8);
  const anoAtual = String(ult.ano || new Date().getFullYear());
  const anoFim = String((ult.ano || new Date().getFullYear()) + 2);
  const primCur = focus?.primario?.[anoAtual]?.mediana;
  const divObs = bcb?.divida_bruta_pib?.valor;
  const divObsPer = bcb?.divida_bruta_pib?.periodo || 'Obs.';
  const divFim = focus?.divida_bruta?.[anoFim]?.mediana;
  const dtFocus = focus?.data_focus ? focus.data_focus.split('-').reverse().join('/') : '';
  const mm4Val = rtn.mm4_completos_total ?? ultComp.mm4;
  const mm4Jan = rtn.mm4_janela_completa || (ultComp.ano ? `${ultComp.ano - 3}–${ultComp.ano}` : '4 anos');
  const sujVal = ult.sujeita_cresc_real;

  const W = 1120, H = 248, PL = 52, PR = 1046, PT = 14, PB = 218;
  const minY = -30, maxY = 36;
  const toY = (v) => +(PT + ((maxY - Math.max(minY, Math.min(maxY, v))) / (maxY - minY)) * (PB - PT)).toFixed(1);
  const y0 = toY(0), yTeto = toY(teto), yProp = toY(gatilho27);
  const n = Math.max(1, serie.length), slot = (PR - PL) / n, bw = Math.max(8, Math.min(26, slot * 0.68));

  const gridSvg = [-30, -20, -10, 0, 10, 20, 30].map((g) => {
    const gy = toY(g);
    return `<line x1="${PL}" y1="${gy}" x2="${PR}" y2="${gy}" stroke="${g === 0 ? '#64748B' : '#E2E8F0'}" stroke-width="${g === 0 ? 1.5 : 1}"/>
      <text x="${PL - 8}" y="${gy + 4}" text-anchor="end" font-size="11" font-family="ui-monospace,monospace" fill="#64748B">${g > 0 ? '+' : ''}${g}%</text>`;
  }).join('');

  const barsSvg = serie.map((p, i) => {
    const cx = +(PL + i * slot + slot / 2).toFixed(1);
    const yv = toY(p.cresc_real);
    const top = Math.min(yv, y0), h = Math.max(2, Math.abs(yv - y0));
    const lbl = (i % 2 === 0 || i === n - 1) ? `<text x="${cx}" y="${PB + 16}" text-anchor="middle" font-size="10.5" font-weight="${p.parcial ? '800' : '600'}" font-family="ui-monospace,monospace" fill="${p.parcial ? '#C2410C' : '#475569'}">${p.ano}${p.parcial ? '*' : ''}</text>` : '';
    return `<rect x="${(cx - bw / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${p.parcial ? '#EA580C' : '#2563EB'}"/>${lbl}`;
  }).join('');

  /* MM4 apenas anos completos (termina em 2025, sem misturar 2026 parcial) */
  const ptsMm = serie.map((p, i) => ({ p, i })).filter((x) => !x.p.parcial && x.p.mm4 != null);
  const mmPts = ptsMm.map(({ p, i }) => `${(PL + i * slot + slot / 2).toFixed(1)},${toY(p.mm4)}`).join(' ');
  const ultMm = ptsMm[ptsMm.length - 1];
  const lastX = ultMm ? +(PL + ultMm.i * slot + slot / 2).toFixed(1) : 0;
  const lastY = ultMm ? toY(ultMm.p.mm4) : 0;

  const rowsHtml = placar.slice(0, 6).map((r) => {
    const st = String(r.status || '').toUpperCase();
    const isOk = /DENTRO DO LIMITE/.test(st);
    const isBad = !isOk && /DESCUMPRIMENTO CONFIRMADO|FORA DA REGRA|ACIMA DA META/.test(st);
    const cls = isBad ? 'bad' : isOk ? 'ok' : 'warn';
    return `<tr>
      <td class="ind"><div>${esc(r.indicador)}</div><small class="cat">${esc(r.categoria || '')}</small></td>
      <td class="prom">${esc(r.promessa)}</td>
      <td class="real">${esc(r.realizado)}</td>
      <td class="desv ${cls}">${esc(r.desvio)}</td>
      <td class="st"><span class="pill ${cls}">${esc(st)}</span></td>
    </tr>`;
  }).join('');

  const term = dados?.termometro_fiscal || null;
  const imp = dados?.impacto_mercado || null;
  const cens = Array.isArray(dados?.cenarios_futuros) ? dados.cenarios_futuros : [];

  const medsHtml = (prop?.medidas || []).slice(0, 4).map((m) => `
    <div class="mcard">
      <b>${esc(m.nome)}</b>
      <p>${esc(m.detalhe)}</p>
      <span>${esc(m.status || 'ANUNCIADA (PEC)')}</span>
    </div>`).join('');

  const compHtml = (term?.componentes || []).map((c) => {
    const col = c.score <= 25 ? '#16A34A' : c.score <= 50 ? '#D97706' : c.score <= 75 ? '#EA580C' : '#DC2626';
    return `<div class="tcomp"><span class="tn">${esc(c.nome)} (${c.peso}%)</span><b style="color:${col}">${c.score}</b></div>`;
  }).join('');

  const censHtml = cens.slice(0, 3).map((c) => {
    const cls = /Otimista/i.test(c.nome) ? 'ok' : /Estressado/i.test(c.nome) ? 'bad' : 'base';
    const tagTxt = c.tipo || (/Focus/i.test(c.nome) ? 'PROJEÇÃO FOCUS' : 'SIMULAÇÃO');
    return `<div class="ccard ${cls}">
      <div class="ch"><b>${esc(c.nome)} <em class="ctag">${esc(tagTxt)}</em></b><span>DBGG 28: ${esc(c.divida_2028)}</span></div>
      <div class="cm">Prim. 27: <b>${esc(c.primario_2027)}</b> · IPCA 27: <b>${esc(c.ipca_2027)}</b>${c.premissas ? ` · ${esc(c.premissas)}` : ''}</div>
      <div class="cd">${esc(c.mercado)}</div>
    </div>`;
  }).join('');

  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{width:1200px;height:1360px;background:#FFFFFF;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#0F172A;padding:22px 40px;display:flex;flex-direction:column;gap:12px}
    .top{display:flex;justify-content:space-between;align-items:center}
    .badge{display:inline-flex;align-items:center;gap:8px;padding:7px 14px;border-radius:999px;background:#FEF2F2;border:1px solid #FECACA;color:#991B1B;font-weight:800;font-size:12.5px;letter-spacing:.02em}
    .brand{text-align:right}.brand b{display:block;color:#92400E;font-size:13px;letter-spacing:.05em}.brand span{color:#64748B;font-size:11.5px;font-weight:600}
    .therm{background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;padding:12px 16px;display:flex;flex-direction:column;gap:8px}
    .th-top{display:flex;justify-content:space-between;align-items:baseline;gap:12px}
    .th-top .tl{font-size:11px;font-weight:800;color:#64748B;letter-spacing:.04em}
    .th-top .tv{font-size:20px;font-weight:900}
    .th-top .tm{font-size:11px;color:#475569;font-weight:600}
    .tbar-w{position:relative;height:14px;border-radius:999px;display:grid;grid-template-columns:repeat(4,1fr);overflow:visible}
    .tbar-w i{display:block;height:12px;margin-top:1px}
    .tbar-w i:first-child{border-radius:999px 0 0 999px;background:#16A34A}
    .tbar-w i:nth-child(2){background:#EAB308}
    .tbar-w i:nth-child(3){background:#F97316}
    .tbar-w i:nth-child(4){border-radius:0 999px 999px 0;background:#DC2626}
    .tpin{position:absolute;top:-3px;width:20px;height:20px;border-radius:50%;background:#0F172A;border:3px solid #FFFFFF;box-shadow:0 2px 6px rgba(0,0,0,.35);transform:translateX(-50%)}
    .tscale{display:flex;justify-content:space-between;font-size:10.5px;font-weight:700;color:#64748B}
    .tcomps{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-top:2px}
    .tcomp{background:#FFFFFF;border:1px solid #E2E8F0;border-radius:8px;padding:6px 9px;display:flex;justify-content:space-between;align-items:center;gap:6px}
    .tcomp .tn{font-size:10.5px;color:#475569;font-weight:700;line-height:1.2}
    .tcomp b{font-family:ui-monospace,monospace;font-size:13px;font-weight:900}
    .kpis{display:grid;grid-template-columns:repeat(4,1fr);background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden}
    .kpi{padding:11px 16px;border-right:1px solid #E2E8F0}.kpi:last-child{border-right:none}
    .kpi .l{font-size:10.5px;font-weight:700;color:#64748B;letter-spacing:.03em;text-transform:uppercase}
    .kpi .v{font-size:24px;font-weight:800;margin:3px 0 2px}.kpi .s{font-size:11px;color:#475569;font-weight:600}
    .red{color:#B91C1C}.grn{color:#15803D}.org{color:#C2410C}.amb{color:#B45309}
    .sec-t{font-size:16px;font-weight:800;color:#0F172A}
    .leg{display:flex;gap:16px;font-size:11.5px;color:#475569;font-weight:600;align-items:center;margin-top:3px;margin-bottom:2px;flex-wrap:wrap}
    .leg i{display:inline-block;vertical-align:middle;margin-right:5px}
    .lb{width:11px;height:11px;border-radius:2px}.ll{width:16px;height:3px;border-radius:2px}.ld{width:16px;height:0;border-top:2px dashed #DC2626}.lp{width:16px;height:0;border-top:2px dotted #D97706}
    table{width:100%;border-collapse:collapse;border-radius:10px;overflow:hidden;border:1px solid #E2E8F0}
    thead th{background:#0F172A;color:#E2E8F0;font-size:11px;font-weight:800;text-align:left;padding:8px 12px;letter-spacing:.03em}
    thead th:last-child{text-align:center}
    tbody td{padding:7px 12px;border-bottom:1px solid #E2E8F0;font-size:12px;vertical-align:middle}
    tbody tr:nth-child(even){background:#F8FAFC}
    td.ind{font-weight:700;color:#0F172A}
    td.ind .cat{display:block;font-size:9.5px;font-weight:700;color:#64748B;letter-spacing:.04em;margin-top:1px}
    td.prom{color:#475569;font-weight:600}
    td.real{font-family:ui-monospace,monospace;font-weight:800;color:#0F172A;font-size:11.5px}
    td.desv{font-family:ui-monospace,monospace;font-weight:800;font-size:11.5px}
    td.desv.bad{color:#B91C1C} td.desv.warn{color:#B45309} td.desv.ok{color:#15803D}
    td.st{text-align:center}
    .pill{display:inline-block;padding:3px 10px;border-radius:999px;font-size:10px;font-weight:800;letter-spacing:.02em;white-space:nowrap}
    .pill.bad{background:#FEE2E2;color:#991B1B;border:1px solid #FCA5A5}
    .pill.warn{background:#FEF3C7;color:#92400E;border:1px solid #FCD34D}
    .pill.ok{background:#DCFCE7;color:#166534;border:1px solid #86EFAC}
    .prop{background:#FFFBEB;border:1.5px solid #FCD34D;border-radius:12px;padding:10px 14px;display:flex;flex-direction:column;gap:7px}
    .prop-h{display:flex;justify-content:space-between;align-items:center;gap:10px}
    .prop-h b{font-size:13px;color:#92400E;letter-spacing:.02em}
    .prop-tag{padding:3px 10px;border-radius:999px;background:#FEF3C7;border:1px solid #D97706;color:#92400E;font-size:10px;font-weight:800}
    .prop-sub{font-size:11px;color:#78350F;font-weight:600}
    .mgrid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
    .mcard{background:#FFFFFF;border:1px solid #FDE68A;border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:3px}
    .mcard b{font-size:11px;color:#0F172A;line-height:1.25}
    .mcard p{font-size:10px;color:#64748B;line-height:1.25}
    .mcard span{margin-top:auto;font-size:9.5px;font-weight:800;color:#B45309;letter-spacing:.03em}
    .prop-bar{background:#FEF3C7;border-radius:8px;padding:7px 12px;font-size:11px;font-weight:700;color:#78350F;display:flex;justify-content:space-between}
    .mkt{background:#F8FAFC;border:1px solid #CBD5E1;border-radius:12px;padding:10px 14px;display:flex;flex-direction:column;gap:8px}
    .mkt-top{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px}
    .mkt-top b{font-size:12.5px;color:#0F172A;letter-spacing:.02em}
    .mkt-pills{display:flex;gap:8px;font-size:11px;font-family:ui-monospace,monospace;font-weight:800;color:#1E293B}
    .mkt-pills span{background:#FFFFFF;border:1px solid #E2E8F0;border-radius:6px;padding:3px 8px}
    .cgrid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
    .ccard{background:#FFFFFF;border:1px solid #E2E8F0;border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:3px}
    .ccard.ok{border-left:3px solid #16A34A}.ccard.base{border-left:3px solid #2563EB}.ccard.bad{border-left:3px solid #DC2626}
    .ccard .ch{display:flex;justify-content:space-between;align-items:center;gap:4px;font-size:11px;font-weight:800;color:#0F172A}
    .ccard .ctag{font-style:normal;font-size:8.5px;font-weight:800;padding:1px 5px;border-radius:4px;background:#F1F5F9;color:#475569;border:1px solid #CBD5E1;margin-left:3px;vertical-align:middle}
    .ccard .cm{font-size:10.5px;color:#334155}
    .ccard .cd{font-size:10px;color:#64748B;line-height:1.25}
    .foot{margin-top:auto;font-size:10.5px;color:#64748B;display:flex;justify-content:space-between}
  </style></head><body>
    <div class="top">
      <span class="badge">🇧🇷 MONITOR DO ARCABOUÇO FISCAL · SUSTENTABILIDADE &amp; IMPACTO NO MERCADO</span>
      <div class="brand"><b>${esc(MARCA)}</b><span>RTN ${esc(rtn.rtn_label || '—')} · BCB ${esc(divObsPer)}${dtFocus ? ` · Focus ${esc(dtFocus)}` : ''}</span></div>
    </div>
    ${term ? `<div class="therm">
      <div class="th-top">
        <div><span class="tl">TERMÔMETRO FISCAL (5 PILARES · 20% CADA · ZERO OPINIÃO SUBJETIVA)</span> <b class="tv" style="color:${term.cor};margin-left:8px">${term.score}/100 · ${esc(term.faixa)}</b></div>
        <span class="tm">0 = Saudável · 100 = Crítico</span>
      </div>
      <div class="tbar-w"><i></i><i></i><i></i><i></i><span class="tpin" style="left:${Math.max(2, Math.min(98, term.score))}%"></span></div>
      <div class="tscale"><span>Saudável (0–25)</span><span>Atenção (26–50)</span><span>Em deterioração (51–75)</span><span>Crítico (76–100)</span></div>
      <div class="tcomps">${compHtml}</div>
    </div>` : ''}
    <div class="kpis">
      <div class="kpi"><div class="l">SUJEITA LC 200 (${ult.parcial ? `${ult.meses}M PARCIAL` : esc(anoAtual)})</div><div class="v ${(sujVal ?? ult.cresc_real ?? 0) > teto ? 'amb' : 'grn'}">${esc(fmtPct(sujVal ?? ult.cresc_real))}</div><div class="s">Total: ${esc(fmtPct(ult.cresc_real))} · Teto LC 200: +${teto.toFixed(1).replace('.', ',')}%</div></div>
      <div class="kpi"><div class="l">MÉDIA 4 ANOS COMPLETOS</div><div class="v ${(mm4Val ?? 0) > 3.5 ? 'amb' : ''}">${esc(fmtPct(mm4Val))}</div><div class="s">Total ${esc(mm4Jan)} · exclui ${esc(anoAtual)} parcial</div></div>
      <div class="kpi"><div class="l">PRIMÁRIO ${esc(anoAtual)} (CONSOLIDADO)</div><div class="v ${(primCur ?? 0) < 0 ? 'red' : 'grn'}">${primCur != null ? `${esc(fmtPct(primCur))} PIB` : '—'}</div><div class="s">Focus BCB · Meta: 0,00% (piso −0,25%)</div></div>
      <div class="kpi"><div class="l">DÍVIDA BRUTA (OBS. → ${esc(anoFim)})</div><div class="v org">${divObs != null && divFim != null ? `${divObs.toFixed(2).replace('.', ',')}%→${divFim.toFixed(2).replace('.', ',')}%` : '—'}</div><div class="s">Obs. BCB ${esc(divObsPer)} · DLSP: ${imp?.dlsp_obs_pib != null ? `${imp.dlsp_obs_pib.toFixed(2).replace('.', ',')}%` : '—'}</div></div>
    </div>
    <div>
      <div class="sec-t">Despesa do Governo Central (real IPCA): Total ${esc(anoAtual)} ${ult.parcial ? `(${ult.meses}m)` : ''} ${esc(fmtPct(ult.cresc_real))} · Sujeita LC 200 ${esc(fmtPct(sujVal))} · MM4 (${esc(mm4Jan)}) ${esc(fmtPct(mm4Val))}</div>
      <div class="leg">
        <span><i class="lb" style="background:#2563EB"></i>Total Realizado (anos completos)</span>
        <span><i class="lb" style="background:#EA580C"></i>${esc(anoAtual)}* parcial (${ult.meses || 10}m · fora da MM4)</span>
        <span><i class="ll" style="background:#10B981"></i>MM4 completos (${esc(mm4Jan)})</span>
        <span><i class="ld"></i>Teto LC 200 (+${teto.toFixed(1).replace('.', ',')}%)</span>
        <span><i class="lp"></i>Proposta PEC 2027 (+${gatilho27.toFixed(1).replace('.', ',')}%)</span>
      </div>
      <svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
        ${gridSvg}
        ${barsSvg}
        <line x1="${PL}" y1="${yTeto}" x2="${PR}" y2="${yTeto}" stroke="#DC2626" stroke-width="2" stroke-dasharray="7 5"/>
        <rect x="${PR + 6}" y="${yTeto - 9}" width="64" height="18" rx="4" fill="#DC2626"/>
        <text x="${PR + 38}" y="${yTeto + 4}" text-anchor="middle" font-size="10.5" font-weight="800" font-family="ui-monospace,monospace" fill="#FFFFFF">+${teto.toFixed(1).replace('.', ',')}%</text>
        <line x1="${PL}" y1="${yProp}" x2="${PR}" y2="${yProp}" stroke="#D97706" stroke-width="1.6" stroke-dasharray="3 4"/>
        ${mmPts ? `<polyline fill="none" stroke="#10B981" stroke-width="3" points="${mmPts}"/><circle cx="${lastX}" cy="${lastY}" r="5" fill="#10B981"/><line x1="${lastX}" y1="${lastY - 6}" x2="${lastX}" y2="${toY(24) + 20}" stroke="#10B981" stroke-width="1.2"/><rect x="${Math.min(PR - 144, lastX - 72)}" y="${toY(24)}" width="144" height="20" rx="6" fill="#ECFDF5" stroke="#10B981" stroke-width="1.2"/><text x="${Math.min(PR - 72, lastX)}" y="${toY(24) + 14}" text-anchor="middle" font-size="11" font-weight="800" fill="#065F46">MM4 (${ultMm.p.ano}): ${esc(fmtPct(ultMm.p.mm4))}</text>` : ''}
      </svg>
    </div>
    <div>
      <div class="sec-t" style="font-size:14px;margin-bottom:5px;letter-spacing:.02em">PLACAR FISCAL · LC 200/2023 VIGENTE (REALIDADE · PROMESSA · EXPECTATIVA)</div>
      <table>
        <thead><tr><th>INDICADOR / CATEGORIA</th><th>PROMESSA / REGRA</th><th>REALIDADE / EXPECT.</th><th>DESVIO</th><th>STATUS</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
    <div class="prop">
      <div class="prop-h"><b>NOVA REGRA FISCAL — PROPOSTA 2027 (2ª ETAPA DO PLANO DO EQUILÍBRIO DAS CONTAS)</b><span class="prop-tag">PROPOSTA · ${esc(prop?.status_legislativo || 'ANUNCIADA')}</span></div>
      <div class="prop-sub">${esc(prop?.abrangencia || 'Despesas primárias da União sujeitas a limite')}. LC 200/2023 (+2,5%) segue vigente até aprovação de PEC e regulamentação.</div>
      <div class="mgrid">${medsHtml}</div>
      <div class="prop-bar">
        <span>2027: R$ ${esc(Number(prop?.impacto_potencial_bi ?? 161.2).toFixed(1).replace('.', ','))} bi (LC 239 R$ ${esc(Number(prop?.etapa1_estimada_bi ?? 60.8).toFixed(1).replace('.', ','))} + PEC R$ ${esc(Number(prop?.etapa2_pec_bi ?? 78.4).toFixed(1).replace('.', ','))} + PL/Dec R$ ${esc(Number(prop?.etapa2_pl_decreto_bi ?? 22.0).toFixed(1).replace('.', ','))})</span>
        <span>2027–30: R$ ${esc(Number(prop?.acumulado_2027_2030_bi ?? 645.9).toFixed(1).replace('.', ','))} bi · Realizado: R$ ${esc(prop?.economia_realizada_bi ?? 0)}</span>
        <span>Fonte: Min. Fazenda (Plano_PEC_v3)</span>
      </div>
    </div>
    <div class="mkt">
      <div class="mkt-top">
        <b>IMPACTO NO MERCADO FINANCEIRO &amp; SUSTENTABILIDADE FISCAL</b>
        <div class="mkt-pills">
          ${imp?.dolar_ptax != null ? `<span>Dólar PTAX: R$ ${imp.dolar_ptax.toFixed(2).replace('.', ',')}</span>` : ''}
          ${imp?.selic_meta != null ? `<span>Selic: ${imp.selic_meta.toFixed(2).replace('.', ',')}%</span>` : ''}
          ${imp?.juro_real_expost != null ? `<span>Juro Real: ${imp.juro_real_expost.toFixed(2).replace('.', ',')}%</span>` : ''}
          ${imp?.juros_nominais_12m_pib != null ? `<span>Juros Nom. 12m: ${imp.juros_nominais_12m_pib.toFixed(2).replace('.', ',')}% PIB</span>` : ''}
          ${imp?.resultado_nominal_12m_pib != null ? `<span>Nominal 12m: ${imp.resultado_nominal_12m_pib.toFixed(2).replace('.', ',')}% PIB</span>` : ''}
        </div>
      </div>
      <div class="cgrid">${censHtml}</div>
    </div>
    <div class="foot"><span>*2026 parcial (Jan–Out vs. Jan–Out/25). Fontes: Tesouro Nacional (RTN IPCA), BCB (SGS + Focus), IBGE e Min. Fazenda (07/12/2026)</span><span>Zero Supabase · ${esc(MARCA)}</span></div>
  </body></html>`;
}

async function main() {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v ?? '1'];
  }));
  const modo = args.modo || 'medo_ganancia';
  const dryRun = args['dry-run'] === '1';
  const outDir = args.out || '/tmp/pulso-cards';
  if (dryRun) fs.mkdirSync(outDir, { recursive: true });

  const agora = new Date();
  const dataTxt = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' }).format(agora);
  const mesAtual = Number(args.mes) || Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', month: 'numeric' }).format(agora));
  const tarefas = modo === 'todos' ? ['calendario_semana', 'resumo_eua_br', 'focus_ipca', 'arcabouco_fiscal', 'medo_ganancia', 'sazonal_br', 'sazonal_us'] : [modo];

  const salvarOuEnviar = async (png, caption, file) => {
    if (dryRun) {
      const p = path.join(outDir, file);
      fs.writeFileSync(p, png);
      console.log('Salvo (dry-run):', p, png.length, 'bytes');
    } else {
      await enviarFotoTelegram(png, caption, file);
      console.log('Enviado Telegram:', file);
    }
  };

  for (const t of tarefas) {
    if (t === 'medo_ganancia') {
      const snt = await fetchJson(`${WORKER}/v1/sentimento`);
      const png = await renderHtmlToPng(htmlCardMedoGanancia(snt, dataTxt), 1200, 760);
      const cap = [`🌡️ <b>Medo &amp; Ganância · ${dataTxt}</b>`, snt?.b3?.valor != null ? `🇧🇷 B3: <b>${Math.round(snt.b3.valor)}</b> (${esc(snt.b3.rotulo || rotSent(snt.b3.valor))})` : '', snt?.eua?.valor != null ? `🇺🇸 EUA: <b>${Math.round(snt.eua.valor)}</b> (${esc(snt.eua.rotulo || rotSent(snt.eua.valor))})` : '', snt?.cripto?.valor != null ? `₿ Cripto: <b>${Math.round(snt.cripto.valor)}</b> (${esc(snt.cripto.rotulo || rotSent(snt.cripto.valor))})` : ''].filter(Boolean).join('\n');
      await salvarOuEnviar(png, cap, 'medo-ganancia.png');
    } else if (t === 'calendario_semana') {
      const semParam = new Date().getUTCDay() === 6 ? '?semana=1' : '';
      const ag = await fetchJson(`${WORKER}/v1/agenda${semParam}`);
      const png = await renderHtmlToPng(htmlCardCalendarioJornal(ag), 1200, 860);
      await salvarOuEnviar(png, `📰 <b>Calendário Macro da Semana</b>\nOs principais indicadores de Brasil, EUA, Zona do Euro e China em formato folha de jornal.\n<i>${MARCA} · Agenda completa no app</i>`, 'calendario-macro-semana.png');
    } else if (t === 'resumo_eua_br') {
      const [evRes, mkRes] = await Promise.all([fetchJson(`${WORKER}/v2/eventos`).catch(() => ({ eventos: [] })), fetchJson(`${WORKER}/v1/mercado`).catch(() => ({}))]);
      const evs = Array.isArray(evRes?.eventos) ? evRes.eventos : [];
      const isBr = (e) => /brasil|b3|ibov|selic|copom|ipca|petrobras|vale|bancos|fiscal|lula|haddad|dólar|dolar|ptax|focus/i.test(`${e.titulo || ''} ${e.resumo || ''}`);
      const isUs = (e) => /eua|fed|fomc|wall street|s&p|nasdaq|nvidia|payroll|cpi|treasury|trump|dólar|tech|ai\b|ia\b/i.test(`${e.titulo || ''} ${e.resumo || ''}`);
      const toItem = (e) => ({ titulo: String(e.titulo || '').slice(0, 48), desc: String(e.resumo || e.subtitulo || e.titulo || '').slice(0, 125) });
      const euaItens = evs.filter(isUs).slice(0, 5).map(toItem);
      const brItens = evs.filter(isBr).slice(0, 5).map(toItem);
      if (euaItens.length < 3) euaItens.push({ titulo: 'Wall Street & Juros EUA', desc: 'Acompanhe Treasuries, S&P 500 e próximos dados de inflação e emprego.' });
      if (brItens.length < 3) brItens.push({ titulo: 'Ibovespa & Câmbio', desc: 'Fluxo estrangeiro, curva de DI e agenda fiscal ditam o ritmo local.' });
      const png = await renderHtmlToPng(htmlCardResumoEuaBr({ euaItens, brItens, dataTxt }), 1080, 1080);
      await salvarOuEnviar(png, `🇺🇸 × 🇧🇷 <b>Panorama dos Mercados · ${dataTxt}</b>\nOs principais drivers de Estados Unidos e Brasil lado a lado.\n<i>${MARCA}</i>`, 'panorama-eua-brasil.png');
    } else if (t === 'focus_ipca') {
      const series = await buscarFocusIpca();
      const anos = Object.keys(series).sort();
      const ultStr = anos.map((a) => { const u = series[a]?.[series[a].length - 1]; return u ? `${a}: <b>${u.v.toFixed(2).replace('.', ',')}%</b>` : ''; }).filter(Boolean).join(' · ');
      const png = await renderHtmlToPng(htmlCardFocusIpca(series, dataTxt), 1200, 740);
      await salvarOuEnviar(png, `📈 <b>Boletim Focus · Expectativas de Inflação (IPCA)</b>\n${ultStr}\n<i>Fonte: Banco Central do Brasil (API Olinda)</i>`, 'focus-ipca-bloomberg.png');
    } else if (t === 'arcabouco_fiscal') {
      const dados = await buscarArcaboucoFiscal();
      const serie = dados?.rtn?.despesa_real_anual || [];
      const ult = serie[serie.length - 1] || {};
      const mm4 = dados?.rtn?.mm4_completos_total;
      const mm4Jan = dados?.rtn?.mm4_janela_completa || '2022–2025';
      const term = dados?.termometro_fiscal;
      const imp = dados?.impacto_mercado;
      const prop = dados?.proposta_2027;
      const termStr = term ? `🌡️ Termômetro Fiscal: <b>${term.score}/100 (${esc(term.faixa)})</b>\n` : '';
      const nomStr = imp?.resultado_nominal_12m_pib != null && imp?.juros_nominais_12m_pib != null
        ? `Nominal 12m: <b>${imp.resultado_nominal_12m_pib.toFixed(2).replace('.', ',')}% PIB</b> · Juros Nominais: <b>${imp.juros_nominais_12m_pib.toFixed(2).replace('.', ',')}% PIB</b> · DBGG: <b>${imp.dbgg_obs_pib?.toFixed(2).replace('.', ',')}%</b> · DLSP: <b>${imp.dlsp_obs_pib?.toFixed(2).replace('.', ',')}%</b>\n`
        : '';
      const linhas = (dados.placar || []).slice(0, 4).map((p) => `• [${esc(p.categoria || '')}] ${esc(p.indicador)}: <b>${esc(p.realizado)}</b> → <b>${esc(p.status)}</b>`).join('\n');
      const png = await renderHtmlToPng(htmlCardArcaboucoFiscal(dados), 1200, 1360);
      const alertaTag = args.novo_rtn === '1' ? '🚨 <b>NOVO RESULTADO DO TESOURO (RTN)</b>\n' : '';
      await salvarOuEnviar(png, `${alertaTag}🏛️ <b>Monitor do Arcabouço Fiscal · Sustentabilidade &amp; Mercado</b>\n${termStr}Despesa Sujeita LC 200 (${ult.meses || 10}m): <b>${esc(fmtPct(ult.sujeita_cresc_real))}</b> (teto +2,5%) · Total: <b>${esc(fmtPct(ult.cresc_real))}</b> · MM4 (${esc(mm4Jan)}): <b>${esc(fmtPct(mm4))}</b>\n${nomStr}${linhas}\n📌 <i>Proposta 2027 (${esc(prop?.status_legislativo || 'ANUNCIADA')} · Plano_PEC_v3): R$ 161,2 bi em 2027 (LC 239 R$ 60,8 + PEC R$ 78,4 + PL/Dec R$ 22,0) · R$ 645,9 bi (2027–2030) · 50%/50% Primário/Fundo Inv. · R$ 0 realizado</i>\n<i>Fontes: Tesouro Nacional (RTN ${esc(dados?.rtn?.rtn_label || '')}), BCB (SGS + Focus), IBGE e Min. Fazenda</i>`, 'monitor-arcabouco-fiscal.png');
    } else if (t === 'sazonal_br' || t === 'sazonal_us' || t === 'evento_famoso') {
      const ev = t === 'evento_famoso'
        ? (EVENTOS_FAMOSOS[args.evento] || escolherEventoDoDia(agora))
        : { titulo: `Retorno de ${MESES[mesAtual - 1]}, ano a ano`, sub: `Sazonalidade histórica de ${MESES[mesAtual - 1]} (${t === 'sazonal_us' ? 'S&P 500' : 'Ibovespa'}).`, mes: mesAtual, tag: '📊 Sazonalidade' };
      const mercados = t === 'evento_famoso' ? ['BR', 'US'] : [t === 'sazonal_us' ? 'US' : 'BR'];
      for (const mk of mercados) {
        const dados = await fetchJson(`${WORKER}/v1/macro?modo=${mk === 'US' ? 'sazonal_us' : 'sazonal'}`);
        const stats = calcularEstatisticasSerie(extrairSerieMes(dados, ev.mes, 30));
        if (!stats) { console.warn(`Sem série sazonal para ${mk} mês ${ev.mes}`); continue; }
        const nomeAtivo = mk === 'US' ? 'S&P 500' : 'Ibovespa';
        const png = await renderHtmlToPng(htmlCardSazonalidade({ mercado: mk, titulo: `${ev.titulo} · ${nomeAtivo}`, subtitulo: ev.sub, stats, tag: ev.tag, fonte: mk === 'US' ? 'Fonte: Yahoo Finance (S&P 500 · últimos 30 anos em USD).' : 'Fonte: B3 / Yahoo Finance (Ibovespa · fechamento ajustado em reais).' }), 1200, 760);
        const cap = `${mk === 'US' ? '🇺🇸' : '🇧🇷'} <b>${esc(ev.titulo)} · ${nomeAtivo}</b>\nMédia: <b>${fmtPct(stats.media)}</b> · Mediana: <b>${fmtPct(stats.mediana)}</b> · Positivos: <b>${fmtNum1(stats.pctPos)}%</b> (${stats.pos} altas / ${stats.neg} quedas)\nMelhor: <b>${stats.melhor.ano} (${fmtPct(stats.melhor.val)})</b> · Pior: <b>${stats.pior.ano} (${fmtPct(stats.pior.val)})</b>`;
        await salvarOuEnviar(png, cap, `sazonalidade-${mk.toLowerCase()}-m${ev.mes}.png`);
      }
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => { console.error(err); process.exit(1); });
}
