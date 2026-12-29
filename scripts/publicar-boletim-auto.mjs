#!/usr/bin/env node
/**
 * v1154 — Disparo Automático (Fase 4 · Zero Supabase · 100% Cloudflare + GitHub Actions)
 * Reutiliza diretamente src/analysis/research-teses-quant.js (zero duplicação de lógica).
 *
 * Uso:
 *   node scripts/publicar-boletim-auto.mjs --modo=bomdia
 *   node scripts/publicar-boletim-auto.mjs --modo=semanal
 *
 * Variáveis de ambiente opcionais para envio automático no Telegram:
 *   TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID
 *   PUB_MARCA (ex: "Diário de Trader"), PUB_ARROBA (ex: "@seuperfil")
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => { mem.set(k, String(v)); },
  removeItem: (k) => { mem.delete(k); },
  clear: () => { mem.clear(); },
};

if (process.env.PUB_MARCA || process.env.PUB_ARROBA) {
  globalThis.localStorage.setItem(
    'diario-pub-config-v1153',
    JSON.stringify({
      marca: process.env.PUB_MARCA || 'Diário de Trader',
      arroba: process.env.PUB_ARROBA || '',
      formato: 'feed',
    })
  );
}

const teses = require('../src/analysis/research-teses-quant.js');

const modoArg = process.argv.find((a) => a.startsWith('--modo='));
const modo = (modoArg ? modoArg.split('=')[1] : process.env.BOLETIM_MODO || 'bomdia').toLowerCase();

async function fetchJson(url, timeoutMs = 15000) {
  try {
    const r = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

const nBr = (v, c = 2) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
const pct = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + nBr(Math.abs(v)) + '%';
/** v1791: o relatório semanal sai do histórico auditável da carteira (quant-track-record.json), o mesmo que o app lê.
 * Antes ele montava uma carteira nova a cada rodada, com preço de entrada = preço de hoje, e mandava tudo +0,00%. */
export function relatorioSemanalTrackRecord(tr, hojeIso = new Date().toISOString().slice(0, 10)) {
  const h = Array.isArray(tr?.histBench) ? tr.histBench.filter((x) => x && x.d && Number.isFinite(+x.cart)) : [];
  if (h.length < 2) return null;
  const ult = h[h.length - 1], semAtras = new Date(Date.parse(hojeIso + 'T12:00:00Z') - 7 * 864e5).toISOString().slice(0, 10);
  const ini = [...h].reverse().find((x) => x.d <= semAtras) || h[0];
  const r = (a, b, k) => (Number.isFinite(+a[k]) && Number.isFinite(+b[k]) && +a[k] > 0 ? (+b[k] / +a[k] - 1) * 100 : null);
  const sem = { cart: r(ini, ult, 'cart'), ibov: r(ini, ult, 'ibov'), cdi: r(ini, ult, 'cdi') };
  const b = tr.bench || {};
  const pos = (Array.isArray(tr.posicoes) ? tr.posicoes : []).filter((p) => p && p.ticker && Number.isFinite(+p.retornoTotalPct))
    .sort((a, c) => c.retornoTotalPct - a.retornoTotalPct);
  const dBr = (d) => d.slice(8, 10) + '/' + d.slice(5, 7);
  const L = [`DIÁRIO TRADER · CARTEIRA QUANT BR (${dBr(ult.d)})`, ''];
  if (sem.cart != null) L.push(`Semana (${dBr(ini.d)} a ${dBr(ult.d)}): carteira ${pct(sem.cart)}${sem.ibov != null ? ` · Ibovespa ${pct(sem.ibov)}` : ''}${sem.cdi != null ? ` · CDI ${pct(sem.cdi)}` : ''}`);
  if (Number.isFinite(+b.totalReturnPct)) L.push(`Desde ${dBr(String(tr.cotaBase?.em || h[0].d))} (${b.dias || h.length} pregões): carteira ${pct(+b.totalReturnPct)} · Ibovespa ${pct(+b.ibovPct)} · CDI ${pct(+b.cdiPct)} · maior queda ${nBr(+b.maxDdPct)}%`);
  if (pos.length >= 3) {
    L.push(`Melhores: ${pos.slice(0, 3).map((p) => `${p.ticker} ${pct(+p.retornoTotalPct)}`).join(', ')}`);
    L.push(`Piores: ${pos.slice(-3).reverse().map((p) => `${p.ticker} ${pct(+p.retornoTotalPct)}`).join(', ')}`);
  }
  L.push('', `${pos.length || '—'} ações com pesos iguais. A cota conta só o preço; o resultado de cada ação inclui proventos. Amostra curta: ${b.dias || h.length} pregões não dizem se o método funciona.`, 'Informativo, sem recomendação de compra ou venda.');
  return L.join('\n');
}

async function gerarMensagem(tipo) {
  if (tipo === 'semanal') {
    let tr = null;
    try { tr = JSON.parse(fs.readFileSync(new URL('../dados-publicos/quant-track-record.json', import.meta.url), 'utf8')); } catch { /* sem arquivo */ }
    const texto = relatorioSemanalTrackRecord(tr);
    return texto ? { titulo: 'Carteira Quant · semana', texto } : null;
  }
  if (tipo === 'mensal') {
    const [br, us, fiis] = await Promise.all([
      fetchJson('https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/screeners?market=BR&snapshot=1&universe=1'),
      fetchJson('https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/screeners?market=US&snapshot=1&universe=1'),
      fetchJson('https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/fiis'),
    ]);
    const rowsBR = Array.isArray(br?.universe_rows) ? br.universe_rows : [];
    const rowsUS = Array.isArray(us?.universe_rows) ? us.universe_rows : [];
    const rowsFii = Array.isArray(fiis?.rows) ? fiis.rows : [];
    if (rowsBR.length) {
      teses.syncMesaQuant(rowsBR, { market: 'BR', fiis: rowsFii, ntnb: fiis?.ntnb_ref ?? null, us: rowsUS });
    }
    const rel = teses.gerarRelatorioPeriodo(tipo);
    return { titulo: `Boletim ${tipo === 'mensal' ? 'Mensal' : 'Semanal'} · Mesa Quant`, texto: rel.texto };
  }

  const [macro, noticias] = await Promise.all([
    fetchJson('https://diario-trader.lucianosilva43567.workers.dev/v1/macro'),
    fetchJson('https://diario-trader.lucianosilva43567.workers.dev/v1/noticias'),
  ]);
  const bd = teses.gerarBomDiaMercado({ macro, noticias });
  return { titulo: 'Bom Dia Mercado', texto: bd.textoWhatsapp };
}

async function enviarTelegram(texto) {
  const token = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = String(process.env.TELEGRAM_CHAT_ID || '').trim();
  if (!token || !chatId) {
    console.log('[boletim-auto] TELEGRAM_BOT_TOKEN/TELEGRAM_CHAT_ID não configurados — apenas gerado no resumo.');
    return false;
  }
  const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: texto.slice(0, 4090),
      parse_mode: 'Markdown',
      disable_web_page_preview: true,
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) {
    const errTxt = await r.text().catch(() => '');
    throw new Error(`Telegram HTTP ${r.status}: ${errTxt}`);
  }
  console.log('[boletim-auto] Enviado com sucesso ao Telegram.');
  return true;
}

// v1791: o Bom Dia do Telegram sai do Worker (07h40–09h30). Este, do GitHub, chegava horas depois (até 18h) e duplicado.
if (import.meta.url === `file://${process.argv[1]}`) {
const msg = await gerarMensagem(modo);
if (!msg) { console.log('[boletim-auto] Sem dados para o relatório: nada enviado.'); process.exit(0); }
const { titulo, texto } = msg;
console.log(`\n=== ${titulo} ===\n${texto}\n`);

if (process.env.GITHUB_STEP_SUMMARY) {
  fs.appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    `## ${titulo}\n\n\`\`\`text\n${texto}\n\`\`\`\n`
  );
}

await enviarTelegram(texto);
}
