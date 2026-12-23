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

async function gerarMensagem(tipo) {
  if (tipo === 'semanal' || tipo === 'mensal') {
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

const { titulo, texto } = await gerarMensagem(modo);
console.log(`\n=== ${titulo} ===\n${texto}\n`);

if (process.env.GITHUB_STEP_SUMMARY) {
  fs.appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    `## ${titulo}\n\n\`\`\`text\n${texto}\n\`\`\`\n`
  );
}

await enviarTelegram(texto);
