#!/usr/bin/env node
/**
 * v1361 — Gerador e publicador de Cards Institucionais do Pulso para Telegram (PNG real via Chromium/SVG):
 *  1) Card Medo & Ganância Diário (🇧🇷 B3 · 🇺🇸 EUA · ₿ Cripto) — 3 gauges 0–100 + deltas + veredito.
 *  2) Card Sazonalidade Institucional (estilo Research: 4 KPIs + barras ano a ano + média + melhor/pior)
 *     para Mês Atual (BR/EUA) e Eventos Famosos (Rally de Fim de Ano, Efeito Janeiro, Sell in May, Outubro Volátil).
 *
 * Zero Supabase: lê apenas o Cloudflare Worker público (/v1/sentimento e /v1/macro?modo=sazonal|sazonal_us).
 * Uso:
 *   node scripts/pulso-cards-telegram.mjs --modo=medo_ganancia
 *   node scripts/pulso-cards-telegram.mjs --modo=sazonal_br [--mes=12]
 *   node scripts/pulso-cards-telegram.mjs --modo=sazonal_us [--mes=12]
 *   node scripts/pulso-cards-telegram.mjs --modo=evento_famoso [--evento=rally_fim_ano]
 *   node scripts/pulso-cards-telegram.mjs --modo=todos [--dry-run]
 */
import fs from 'node:fs';
import path from 'node:path';

const WORKER = (process.env.DIARIO_WORKER_URL || 'https://diario-noticias.lucianosilva43567.workers.dev').replace(/\/+$/, '');
const TOKEN = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
const CHAT = (process.env.TELEGRAM_CHAT_ID || '').trim();
const MARCA = (process.env.PUB_MARCA || 'Diário de Trader').trim();

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MESES_CAP = MESES.map((m) => m[0].toUpperCase() + m.slice(1));

export const EVENTOS_FAMOSOS = Object.freeze({
  rally_fim_ano: {
    id: 'rally_fim_ano',
    titulo: 'Rally de Fim de Ano (Dezembro)',
    sub: 'Janela clássica de fluxo institucional, 13º salário, window dressing e Santa Claus Rally.',
    mes: 12,
    tag: '🎄 Evento Sazonal Clássico',
  },
  efeito_janeiro: {
    id: 'efeito_janeiro',
    titulo: 'Efeito Janeiro (Janeiro)',
    sub: 'Rebalanceamento de carteiras no início do ano e entrada de novos aportes globais.',
    mes: 1,
    tag: '🎆 Evento Sazonal Clássico',
  },
  sell_in_may: {
    id: 'sell_in_may',
    titulo: 'Sell in May and Go Away (Maio)',
    sub: 'Início histórico do semestre mais defensivo em Wall Street e ajuste de risco global.',
    mes: 5,
    tag: '📉 Evento Sazonal Clássico',
  },
  outubro_volatil: {
    id: 'outubro_volatil',
    titulo: 'Outubro Volátil (Efeito Outubro)',
    sub: 'Mês historicamente marcado por grandes picos de volatilidade e viradas de tendência.',
    mes: 10,
    tag: '⚡ Evento Sazonal Clássico',
  },
});

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmtPct = (v, sinal = true) => {
  if (v == null || !Number.isFinite(Number(v))) return '—';
  const n = Number(v);
  const abs = Math.abs(n).toFixed(2).replace('.', ',');
  if (!sinal) return `${abs}%`;
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}${abs}%`;
};
const fmtNum1 = (v) => (v == null || !Number.isFinite(Number(v)) ? '—' : Number(v).toFixed(1).replace('.', ','));

export function calcularEstatisticasSerie(pontos) {
  const validos = (Array.isArray(pontos) ? pontos : [])
    .filter((p) => p && Number.isFinite(Number(p.ano)) && Number.isFinite(Number(p.val)))
    .map((p) => ({ ano: Number(p.ano), val: Number(p.val) }))
    .sort((a, b) => a.ano - b.ano);
  if (!validos.length) return null;
  const vals = validos.map((p) => p.val);
  const n = vals.length;
  const media = vals.reduce((a, b) => a + b, 0) / n;
  const ord = [...vals].sort((a, b) => a - b);
  const mid = n >> 1;
  const mediana = n % 2 ? ord[mid] : (ord[mid - 1] + ord[mid]) / 2;
  const pos = vals.filter((x) => x > 0).length;
  const neg = n - pos;
  const pctPos = (pos / n) * 100;
  const variancia = vals.reduce((acc, x) => acc + (x - media) ** 2, 0) / (n > 1 ? n - 1 : 1);
  const desvio = Math.sqrt(variancia);
  let melhor = validos[0], pior = validos[0];
  for (const p of validos) {
    if (p.val > melhor.val) melhor = p;
    if (p.val < pior.val) pior = p;
  }
  return { pontos: validos, n, media, mediana, pos, neg, pctPos, desvio, melhor, pior, ultimo: validos[n - 1] };
}

export function extrairSerieMes(dadosSazonal, mesNum) {
  const idx = Math.max(0, Math.min(11, (Number(mesNum) || 1) - 1));
  const matriz = Array.isArray(dadosSazonal?.mes?.matriz) ? dadosSazonal.mes.matriz : [];
  const pts = [];
  for (const row of matriz) {
    const val = Array.isArray(row?.m) ? row.m[idx] : null;
    if (row?.ano && val != null && Number.isFinite(Number(val))) {
      pts.push({ ano: Number(row.ano), val: Number(val) });
    }
  }
  return pts;
}

export function escolherEventoDoDia(data = new Date()) {
  const mes = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', month: 'numeric' }).format(data));
  if (mes === 12) return EVENTOS_FAMOSOS.rally_fim_ano;
  if (mes === 1) return EVENTOS_FAMOSOS.efeito_janeiro;
  if (mes === 5) return EVENTOS_FAMOSOS.sell_in_may;
  if (mes === 10) return EVENTOS_FAMOSOS.outubro_volatil;
  return {
    id: `mes_${mes}`,
    titulo: `Sazonalidade de ${MESES_CAP[mes - 1]}`,
    sub: `Comportamento histórico de ${MESES[mes - 1]}, ano a ano.`,
    mes,
    tag: '📊 Radar de Sazonalidade',
  };
}

/**
 * Gera o HTML institucional estilo Research (IMG_2281.png) para o gráfico de barras ano a ano.
 */
export function htmlCardSazonalidade({ mercado = 'BR', titulo, subtitulo, stats, fonte, tag = '📊 Sazonalidade' }) {
  const pts = stats.pontos;
  const W = 1120, H = 370, PL = 64, PR = 32, PT = 36, PB = 42;
  const maxAbs = Math.max(10, ...pts.map((p) => Math.abs(p.val)));
  const yMax = Math.ceil((maxAbs * 1.18) / 5) * 5;
  const yMin = -yMax;
  const yOf = (v) => PT + ((yMax - v) / (yMax - yMin)) * (H - PT - PB);
  const yZero = yOf(0);
  const yMed = yOf(stats.media);
  const plotW = W - PL - PR;
  const slot = plotW / Math.max(1, pts.length);
  const barW = Math.max(10, Math.min(28, slot * 0.68));

  const ticks = [];
  const step = yMax <= 15 ? 5 : yMax <= 30 ? 10 : 15;
  for (let v = -yMax; v <= yMax; v += step) ticks.push(v);

  const gridSvg = ticks.map((v) => {
    const y = yOf(v).toFixed(1);
    const strong = v === 0;
    return `<line x1="${PL}" x2="${W - PR}" y1="${y}" y2="${y}" stroke="${strong ? '#94A3B8' : '#E2E8F0'}" stroke-width="${strong ? 1.4 : 1}"/>`
      + `<text x="${PL - 10}" y="${(+y + 4).toFixed(1)}" text-anchor="end" font-size="13" fill="#64748B" font-family="system-ui,-apple-system,sans-serif">${v}%</text>`;
  }).join('');

  const barsSvg = pts.map((p, i) => {
    const cx = PL + slot * i + slot / 2;
    const x = cx - barW / 2;
    const yVal = yOf(p.val);
    const yTop = p.val >= 0 ? yVal : yZero;
    const bh = Math.max(2, Math.abs(yVal - yZero));
    const fill = p.val >= 0 ? '#2E8B57' : '#B9382C';
    const yy = String(p.ano).slice(-2);
    const isMelhor = p.ano === stats.melhor.ano;
    const isPior = p.ano === stats.pior.ano;
    const isUlt = p.ano === stats.ultimo.ano && !isMelhor && !isPior;
    let lbl = '';
    if (isMelhor || isPior || isUlt) {
      const ly = p.val >= 0 ? yTop - 8 : yTop + bh + 15;
      lbl = `<text x="${cx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" font-size="12.5" font-weight="700" fill="${fill}" font-family="system-ui,-apple-system,sans-serif">${esc(fmtPct(p.val))}</text>`;
    }
    return `<rect x="${x.toFixed(1)}" y="${yTop.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="2.5" fill="${fill}"/>`
      + `<text x="${cx.toFixed(1)}" y="${H - 14}" text-anchor="middle" font-size="12" fill="#64748B" font-family="system-ui,-apple-system,sans-serif">${yy}</text>`
      + lbl;
  }).join('');

  const band = mercado === 'US' ? '🇺🇸 S&amp;P 500 · EUA' : '🇧🇷 IBOVESPA · BRASIL';
  const corMed = stats.media >= 0 ? '#166534' : '#991B1B';
  const corMediana = stats.mediana >= 0 ? '#166534' : '#991B1B';

  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{width:1200px;height:760px;background:#FFFFFF;color:#0F172A;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:34px 40px 28px;display:flex;flex-direction:column;justify-content:space-between}
    .top-bar{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px}
    .badge{display:inline-flex;align-items:center;gap:8px;padding:6px 12px;border-radius:999px;background:#F1F5F9;border:1px solid #CBD5E1;font-size:13px;font-weight:700;color:#1E293B;letter-spacing:.02em}
    .brand{font-size:13px;font-weight:700;color:#92400E;letter-spacing:.04em;text-transform:uppercase}
    .kpis{display:grid;grid-template-columns:repeat(4,1fr);border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;background:#F8FAFC;margin-bottom:16px}
    .kpi{padding:16px 20px;border-right:1px solid #E2E8F0}
    .kpi:last-child{border-right:0}
    .kpi span{display:block;font-size:12px;font-weight:700;letter-spacing:.06em;color:#64748B;text-transform:uppercase;margin-bottom:6px}
    .kpi b{font-size:32px;font-weight:800;font-variant-numeric:tabular-nums;color:#0F172A}
    .strip{display:flex;justify-content:space-between;align-items:center;font-size:15px;padding:0 2px 14px;border-bottom:1px solid #E2E8F0;margin-bottom:16px}
    .strip .altas{font-weight:700;color:#0F172A}
    .strip .melhor{font-weight:700;color:#15803D}
    .strip .pior{font-weight:700;color:#B91C1C}
    .chart-head{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:4px}
    .chart-head h1{font-size:21px;font-weight:800;color:#0F172A;letter-spacing:-.015em}
    .chart-head p{font-size:13.5px;color:#475569;margin-top:2px}
    .leg{display:flex;align-items:center;gap:8px;font-size:13.5px;font-weight:700;color:#1D4ED8}
    .leg i{display:inline-block;width:24px;border-top:2.5px dashed #1D4ED8}
    .foot{display:flex;justify-content:space-between;align-items:center;border-top:1px solid #E2E8F0;padding-top:12px;font-size:12.5px;color:#64748B}
  </style></head><body>
    <div>
      <div class="top-bar">
        <span class="badge">${band} · ${esc(tag)}</span>
        <span class="brand">${esc(MARCA)}</span>
      </div>
      <div class="kpis">
        <div class="kpi"><span>Retorno médio</span><b style="color:${corMed}">${esc(fmtPct(stats.media))}</b></div>
        <div class="kpi"><span>Mediana</span><b style="color:${corMediana}">${esc(fmtPct(stats.mediana))}</b></div>
        <div class="kpi"><span>Meses positivos</span><b>${esc(fmtNum1(stats.pctPos))}%</b></div>
        <div class="kpi"><span>Desvio-padrão</span><b>${esc(fmtPct(stats.desvio, false))}</b></div>
      </div>
      <div class="strip">
        <span class="altas">${stats.pos} altas / ${stats.neg} quedas (${stats.n} anos)</span>
        <span class="melhor">Melhor: ${stats.melhor.ano} (${esc(fmtPct(stats.melhor.val))})</span>
        <span class="pior">Pior: ${stats.pior.ano} (${esc(fmtPct(stats.pior.val))})</span>
      </div>
      <div class="chart-head">
        <div>
          <h1>${esc(titulo)}</h1>
          ${subtitulo ? `<p>${esc(subtitulo)}</p>` : ''}
        </div>
        <span class="leg"><i></i> Média ${esc(fmtPct(stats.media))}</span>
      </div>
      <svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
        ${gridSvg}
        ${barsSvg}
        <line x1="${PL}" x2="${W - PR}" y1="${yMed.toFixed(1)}" y2="${yMed.toFixed(1)}" stroke="#1D4ED8" stroke-width="2" stroke-dasharray="6 5"/>
      </svg>
    </div>
    <div class="foot">
      <span>${esc(fonte)}</span>
      <span>Anos no eixo: ${String(pts[0].ano).slice(-2)}=${pts[0].ano} a ${String(pts[pts.length - 1].ano).slice(-2)}=${pts[pts.length - 1].ano} · Passado não garante resultado futuro.</span>
    </div>
  </body></html>`;
}

const corSent = (v) => (v == null ? '#64748B' : v < 25 ? '#DC2626' : v < 45 ? '#D97706' : v <= 55 ? '#CA8A04' : v <= 75 ? '#16A34A' : '#15803D');
const rotSent = (v) => (v == null ? 'Indisponível' : v < 25 ? 'Medo Extremo' : v < 45 ? 'Medo' : v <= 55 ? 'Neutro' : v <= 75 ? 'Ganância' : 'Ganância Extrema');

function svgGauge(val) {
  const pt = (p) => [150 + 112 * Math.cos(Math.PI * (1 - p)), 148 - 112 * Math.sin(Math.PI * (1 - p))];
  const arc = (a, b, c) => {
    const [x1, y1] = pt(a), [x2, y2] = pt(b);
    return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)} A112 112 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${c}" stroke-width="22" fill="none" stroke-linecap="${a === 0 || b === 1 ? 'round' : 'butt'}"/>`;
  };
  const v = val == null ? null : Math.max(0, Math.min(100, Number(val)));
  const [px, py] = pt(v == null ? 0.5 : v / 100);
  return `<svg width="300" height="172" viewBox="0 0 300 172">
    ${arc(0, 0.25, '#DC2626')}${arc(0.25, 0.45, '#F59E0B')}${arc(0.45, 0.55, '#EAB308')}${arc(0.55, 0.75, '#22C55E')}${arc(0.75, 1, '#15803D')}
    <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="13" fill="#0F172A" stroke="${corSent(v)}" stroke-width="6"/>
    <text x="150" y="128" text-anchor="middle" font-size="54" font-weight="800" fill="#F8FAFC" font-family="system-ui,-apple-system,sans-serif">${v == null ? '—' : Math.round(v)}</text>
    <text x="34" y="168" text-anchor="middle" font-size="12" fill="#94A3B8" font-family="system-ui,sans-serif">0</text>
    <text x="266" y="168" text-anchor="middle" font-size="12" fill="#94A3B8" font-family="system-ui,sans-serif">100</text>
  </svg>`;
}

export function htmlCardMedoGanancia(snt, dataTxt) {
  const blocos = [
    { key: 'b3', titulo: '🇧🇷 Bolsa Brasil (B3)', d: snt?.b3 },
    { key: 'eua', titulo: '🇺🇸 Bolsa EUA (CNN)', d: snt?.eua },
    { key: 'cripto', titulo: '₿ Cripto (Global)', d: snt?.cripto },
  ];
  const vals = blocos.map((b) => b.d?.valor).filter((x) => Number.isFinite(Number(x))).map(Number);
  const media = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
  const veredito = media == null
    ? 'Termômetros em atualização.'
    : media < 25 ? 'Medo extremo predominante — volatilidade elevada, aguarde confirmação técnica e reduza alavancagem.'
    : media < 45 ? 'Mercado em postura defensiva — priorize gestão de risco e seletividade nas entradas.'
    : media <= 55 ? 'Sentimento equilibrado (neutro) — preço e fluxo mandam, sem distorção emocional extrema.'
    : media <= 75 ? 'Apetite a risco construtivo (ganância) — tendência favorável, evite perseguir rompimentos esticados.'
    : 'Euforia no mercado (ganância extrema) — proteja lucros, ajuste stops e evite aumentar mão no topo.';

  const deltaTxt = (atual, ant) => {
    if (atual == null || ant == null) return '—';
    const d = Math.round(atual - ant);
    return `${ant} (${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d)})`;
  };

  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{width:1200px;height:760px;background:radial-gradient(110% 100% at 50% 0%,#151C2C 0%,#090D16 70%);color:#F8FAFC;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:38px 42px 30px;display:flex;flex-direction:column;justify-content:space-between}
    .hd{display:flex;justify-content:space-between;align-items:flex-start}
    .hd h1{font-size:32px;font-weight:800;letter-spacing:-.02em}
    .hd p{font-size:15px;color:#94A3B8;margin-top:6px}
    .pill{padding:8px 14px;border-radius:999px;background:rgba(245,158,11,.14);border:1px solid rgba(245,158,11,.45);color:#FDE68A;font-size:13px;font-weight:700;letter-spacing:.03em}
    .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;margin:24px 0}
    .card{background:linear-gradient(180deg,rgba(28,36,52,.9),rgba(14,19,30,.95));border:1px solid rgba(255,255,255,.1);border-radius:20px;padding:22px 20px;display:flex;flex-direction:column;align-items:center;box-shadow:inset 0 1px 0 rgba(255,255,255,.1)}
    .card h2{font-size:18px;font-weight:700;color:#E2E8F0;margin-bottom:10px}
    .rot{font-size:20px;font-weight:800;margin:4px 0 14px;letter-spacing:.01em}
    .metas{width:100%;display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding-top:14px;border-top:1px solid rgba(255,255,255,.08);text-align:center}
    .metas span{display:block;font-size:11px;color:#94A3B8;text-transform:uppercase;letter-spacing:.05em}
    .metas b{display:block;font-size:14px;color:#F8FAFC;margin-top:3px;font-variant-numeric:tabular-nums}
    .ver{background:rgba(245,158,11,.09);border:1px solid rgba(245,158,11,.35);border-radius:14px;padding:16px 20px;font-size:16px;line-height:1.45;color:#FEF3C7}
    .ver b{color:#FDE68A}
    .ft{display:flex;justify-content:space-between;font-size:12.5px;color:#64748B;margin-top:16px}
  </style></head><body>
    <div class="hd">
      <div>
        <h1>🌡️ Medo &amp; Ganância · Termômetro Diário</h1>
        <p>Humor dos mercados de 0 (Medo Extremo) a 100 (Ganância Extrema) · ${esc(dataTxt)}</p>
      </div>
      <span class="pill">${esc(MARCA)} · Pulso</span>
    </div>
    <div class="grid">
      ${blocos.map(({ titulo, d }) => {
        const v = d?.valor ?? null;
        return `<div class="card">
          <h2>${titulo}</h2>
          ${svgGauge(v)}
          <div class="rot" style="color:${corSent(v)}">${esc(d?.rotulo || rotSent(v))}</div>
          <div class="metas">
            <div><span>Ontem</span><b>${esc(deltaTxt(v, d?.ontem))}</b></div>
            <div><span>1 Sem</span><b>${d?.semana ?? '—'}</b></div>
            <div><span>1 Mês</span><b>${d?.mes ?? '—'}</b></div>
          </div>
        </div>`;
      }).join('')}
    </div>
    <div class="ver"><b>Leitura do dia${media != null ? ` (média ${media}/100 · ${rotSent(media)})` : ''}:</b> ${esc(veredito)}</div>
    <div class="ft">
      <span>Fontes: B3 (índice próprio Diário de Trader) · EUA (CNN Fear &amp; Greed) · Cripto (Alternative.me)</span>
      <span>Uso informativo · Não constitui recomendação</span>
    </div>
  </body></html>`;
}

async function fetchJson(url) {
  const r = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`HTTP ${r.status} em ${url}`);
  return r.json();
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
  fd.append('caption', caption.slice(0, 1024));
  fd.append('parse_mode', 'HTML');
  fd.append('photo', new Blob([pngBuffer], { type: 'image/png' }), nomeArquivo);
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/sendPhoto`, { method: 'POST', body: fd });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j?.ok) throw new Error(`Telegram sendPhoto falhou (${r.status}): ${j?.description || 'erro'}`);
  return j;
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
  const tarefas = modo === 'todos' ? ['medo_ganancia', 'sazonal_br', 'sazonal_us'] : [modo];

  for (const t of tarefas) {
    if (t === 'medo_ganancia') {
      const snt = await fetchJson(`${WORKER}/v1/sentimento`);
      const html = htmlCardMedoGanancia(snt, dataTxt);
      const png = await renderHtmlToPng(html, 1200, 760);
      const caption = [
        `🌡️ <b>Medo &amp; Ganância · ${dataTxt}</b>`,
        snt?.b3?.valor != null ? `🇧🇷 B3: <b>${Math.round(snt.b3.valor)}</b> (${esc(snt.b3.rotulo || rotSent(snt.b3.valor))})` : '',
        snt?.eua?.valor != null ? `🇺🇸 EUA: <b>${Math.round(snt.eua.valor)}</b> (${esc(snt.eua.rotulo || rotSent(snt.eua.valor))})` : '',
        snt?.cripto?.valor != null ? `₿ Cripto: <b>${Math.round(snt.cripto.valor)}</b> (${esc(snt.cripto.rotulo || rotSent(snt.cripto.valor))})` : '',
        '<i>Acompanhe os detalhes completos em Mercado → Pulso no Diário de Trader.</i>',
      ].filter(Boolean).join('\n');
      if (dryRun) {
        const p = path.join(outDir, 'medo_ganancia.png');
        fs.writeFileSync(p, png);
        console.log('Salvo (dry-run):', p, png.length, 'bytes');
      } else {
        await enviarFotoTelegram(png, caption, 'medo-ganancia.png');
        console.log('Enviado Telegram: medo_ganancia');
      }
    } else if (t === 'sazonal_br' || t === 'sazonal_us' || t === 'evento_famoso') {
      const ev = t === 'evento_famoso'
        ? (EVENTOS_FAMOSOS[args.evento] || escolherEventoDoDia(agora))
        : { titulo: `Retorno de ${MESES[mesAtual - 1]}, ano a ano`, sub: `Sazonalidade histórica de ${MESES[mesAtual - 1]} (${t === 'sazonal_us' ? 'S&P 500' : 'Ibovespa'}).`, mes: mesAtual, tag: '📊 Sazonalidade' };
      const mercados = t === 'evento_famoso' ? ['BR', 'US'] : [t === 'sazonal_us' ? 'US' : 'BR'];
      for (const mk of mercados) {
        const endpoint = mk === 'US' ? '/v1/macro?modo=sazonal_us' : '/v1/macro?modo=sazonal';
        const dados = await fetchJson(`${WORKER}${endpoint}`);
        const pts = extrairSerieMes(dados, ev.mes);
        const stats = calcularEstatisticasSerie(pts);
        if (!stats) { console.warn(`Sem série sazonal para ${mk} mês ${ev.mes}`); continue; }
        const nomeAtivo = mk === 'US' ? 'S&P 500' : 'Ibovespa';
        const html = htmlCardSazonalidade({
          mercado: mk,
          titulo: `${ev.titulo} · ${nomeAtivo}`,
          subtitulo: ev.sub,
          stats,
          tag: ev.tag,
          fonte: mk === 'US' ? 'Fonte: Yahoo Finance (S&P 500 · fechamento ajustado em USD).' : 'Fonte: B3 / Yahoo Finance (Ibovespa · fechamento ajustado em reais).',
        });
        const png = await renderHtmlToPng(html, 1200, 760);
        const caption = [
          `${mk === 'US' ? '🇺🇸' : '🇧🇷'} <b>${esc(ev.titulo)} · ${nomeAtivo}</b>`,
          `Média: <b>${fmtPct(stats.media)}</b> · Mediana: <b>${fmtPct(stats.mediana)}</b> · Positivos: <b>${fmtNum1(stats.pctPos)}%</b> (${stats.pos} altas / ${stats.neg} quedas)`,
          `Melhor: <b>${stats.melhor.ano} (${fmtPct(stats.melhor.val)})</b> · Pior: <b>${stats.pior.ano} (${fmtPct(stats.pior.val)})</b>`,
        ].join('\n');
        if (dryRun) {
          const p = path.join(outDir, `sazonal_${mk.toLowerCase()}_m${ev.mes}.png`);
          fs.writeFileSync(p, png);
          console.log('Salvo (dry-run):', p, png.length, 'bytes');
        } else {
          await enviarFotoTelegram(png, caption, `sazonalidade-${mk.toLowerCase()}.png`);
          console.log(`Enviado Telegram: sazonal_${mk}`);
        }
      }
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => { console.error(err); process.exit(1); });
}
