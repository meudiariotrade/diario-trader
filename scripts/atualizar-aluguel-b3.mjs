#!/usr/bin/env node
/* v1644 — Aluguel de ações (empréstimo de ativos) da B3: posições em aberto do último dia útil.
 * Fonte pública: arquivo LendingOpenPositionFile do serviço de arquivos da B3 (pede o nome, recebe um token, baixa o CSV).
 * Saída: dados-publicos/aluguel-b3.json = { data, ativos: { TICKER: { q, v, pm, hist: [[data, q], …] } } }.
 * q = ações alugadas em aberto, v = valor em R$, pm = preço médio da ação usado na posição.
 * Sem Supabase e sem segredo. Se a B3 não responder, o arquivo anterior fica como está. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SAIDA = path.resolve(process.env.ALUGUEL_SAIDA || 'dados-publicos/aluguel-b3.json');
const AMOSTRA = !!process.env.ALUGUEL_AMOSTRA;
const BASE = 'https://arquivos.b3.com.br/api/download/';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const HIST = 30;

/** "1.234.567,89" → 1234567.89 · "1234567.89" → 1234567.89 */
export function numeroBr(v) {
  let s = String(v ?? '').trim().replace(/^"|"$/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
/** CSV da B3 (separado por ";"): acha a linha de cabeçalho com TckrSymb e devolve objetos. */
export function lerCsv(txt) {
  const linhas = String(txt || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
  const i0 = linhas.findIndex((l) => /TckrSymb/i.test(l));
  if (i0 < 0) return [];
  const sep = linhas[i0].includes(';') ? ';' : ',';
  const cab = linhas[i0].split(sep).map((x) => x.trim().replace(/^"|"$/g, ''));
  return linhas.slice(i0 + 1).map((l) => { const c = l.split(sep); return Object.fromEntries(cab.map((k, i) => [k, (c[i] ?? '').trim().replace(/^"|"$/g, '')])); });
}
/** Soma por ticker (o arquivo pode trazer mais de uma linha por papel) e junta ao histórico anterior. */
export function montar(rows, data, anterior) {
  const soma = new Map();
  for (const r of rows) {
    const t = String(r.TckrSymb || '').toUpperCase().trim();
    if (!/^[A-Z][A-Z0-9]{3}\d{1,2}$/.test(t)) continue;
    const q = numeroBr(r.BalQty), v = numeroBr(r.BalVal), pm = numeroBr(r.TradAvrgPric);
    if (!(q > 0)) continue;
    const x = soma.get(t) || { q: 0, v: 0, pm: null };
    x.q += q; x.v += v || 0; if (pm > 0) x.pm = pm;
    soma.set(t, x);
  }
  const ativos = {};
  for (const [t, x] of [...soma.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const velho = (anterior?.ativos?.[t]?.hist || []).filter((h) => Array.isArray(h) && h[0] !== data && h[0] < data);
    ativos[t] = { q: Math.round(x.q), v: Math.round(x.v), pm: x.pm != null ? Math.round(x.pm * 100) / 100 : undefined, hist: [...velho, [data, Math.round(x.q)]].slice(-HIST) };
  }
  return { versao: 1, gerado_em: new Date().toISOString(), fonte: 'B3 · Empréstimo de ativos, posições em aberto (LendingOpenPositionFile)', data, ativos };
}
async function pedir(url, tipo) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: tipo === 'json' ? 'application/json' : '*/*' }, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error('HTTP ' + r.status + ' em ' + url.split('?')[0]);
  return tipo === 'json' ? r.json() : Buffer.from(await r.arrayBuffer());
}
async function baixar(data) {
  const j = await pedir(BASE + 'requestname?fileName=LendingOpenPositionFile&date=' + data, 'json');
  const token = j?.token || (String(j?.redirectUrl || '').match(/token=([^&]+)/) || [])[1];
  if (!token) throw new Error('sem token para ' + data + ': ' + JSON.stringify(j).slice(0, 200));
  const buf = await pedir(BASE + '?token=' + encodeURIComponent(token), 'bin');
  let txt = buf.toString('utf8');
  if (txt.includes('\uFFFD')) txt = buf.toString('latin1');
  return lerCsv(txt);
}
function diasUteisAntes(n) {
  const out = []; const d = new Date();
  for (let i = 0; out.length < n && i < 15; i++) { const x = new Date(d.getTime() - i * 86400000); const w = x.getUTCDay(); if (w !== 0 && w !== 6) out.push(x.toISOString().slice(0, 10)); }
  return out;
}
async function main() {
  let anterior = null;
  try { anterior = JSON.parse(fs.readFileSync(SAIDA, 'utf8')); } catch {}
  for (const data of diasUteisAntes(6)) {
    try {
      const rows = await baixar(data);
      if (AMOSTRA) console.log(data, 'linhas:', rows.length, 'colunas:', Object.keys(rows[0] || {}).join(';'), 'amostra:', JSON.stringify(rows.slice(0, 3)));
      if (rows.length < 50) { console.log('Aluguel B3', data, ': arquivo vazio ou curto (' + rows.length + ')'); continue; }
      if (anterior?.data && anterior.data >= data && !AMOSTRA) { console.log('Aluguel B3: já temos', anterior.data); return; }
      const saida = montar(rows, data, anterior);
      const n = Object.keys(saida.ativos).length;
      if (n < 50) throw new Error('poucos ativos: ' + n);
      fs.mkdirSync(path.dirname(SAIDA), { recursive: true });
      fs.writeFileSync(SAIDA, JSON.stringify(saida));
      console.log('Aluguel B3', data, ':', n, 'ativos ·', (fs.statSync(SAIDA).size / 1024).toFixed(0), 'KB');
      if (AMOSTRA) for (const t of ['PETR4', 'VALE3', 'MGLU3', 'ITUB4']) console.log(t, JSON.stringify(saida.ativos[t] || null));
      return;
    } catch (e) { console.log('Aluguel B3', data, ':', e.message); }
  }
  console.log('Aluguel B3: nenhum arquivo disponível; o anterior fica como está.');
  if (AMOSTRA) process.exitCode = 1;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
