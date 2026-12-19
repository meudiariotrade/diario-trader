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
const BDI = 'https://arquivos.b3.com.br/bdi/';
const TABELAS = ['BTBLendingOpenPosition', 'LendingOpenPosition'];
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const HIST = 30;

/** "1.234.567,89" → 1234567.89 · "1234567.89" → 1234567.89 */
export function numeroBr(v) {
  let s = String(v ?? '').trim().replace(/^"|"$/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
/** Acha as colunas pelo nome (o BDI usa rótulos em português; o arquivo antigo, códigos como TckrSymb). */
export function colunas(cab) {
  const achar = (re) => cab.find((k) => re.test(norm(k)));
  return { tk: achar(/^tckrsymb$|^codigo|^ticker|^codneg|^cod$/) || achar(/^instrumento$|^ativo$/), q: achar(/balqty|quantidade|^qtd|^qtde/), v: achar(/^saldoemr$|balval|^valor|volume|financeiro/), pm: achar(/tradavrgpric|preco|^pm$/), mercado: achar(/^mercado$|^mkt/) };
}
/** CSV (";" ou ","): acha a linha de cabeçalho com a coluna do ticker e devolve objetos. */
export function lerCsv(txt) {
  const linhas = String(txt || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
  for (let i0 = 0; i0 < Math.min(linhas.length, 15); i0++) {
    const sep = linhas[i0].includes(';') ? ';' : ',';
    const cab = linhas[i0].split(sep).map((x) => x.trim().replace(/^"|"$/g, ''));
    const c = colunas(cab);
    if (!c.tk || !c.q) continue;
    return linhas.slice(i0 + 1).map((l) => { const v = l.split(sep); return Object.fromEntries(cab.map((k, i) => [k, (v[i] ?? '').trim().replace(/^"|"$/g, '')])); });
  }
  return [];
}
/** JSON do BDI: { table: { columns: [{name}|"x"], values: [[…]] } } ou lista de objetos. */
export function lerJson(j) {
  const t = j?.table || j;
  const cols = (t?.columns || t?.Columns || []).map((c) => (typeof c === 'string' ? c : c?.name || c?.Name || c?.friendlyName || ''));
  const vals = t?.values || t?.Values || t?.rows || null;
  if (cols.length && Array.isArray(vals)) return vals.map((r) => (Array.isArray(r) ? Object.fromEntries(cols.map((k, i) => [k, r[i]])) : r));
  if (Array.isArray(j)) return j;
  return [];
}
/** Soma por ticker (o arquivo pode trazer mais de uma linha por papel) e junta ao histórico anterior. */
export function montar(rows, data, anterior) {
  const c = colunas(Object.keys(rows[0] || {}));
  // O BDI traz uma linha por mercado (Registro, D+0, D+1…) e uma linha "Total": vale a "Total" quando existe.
  const comTotal = new Set(c.mercado ? rows.filter((r) => /^total$/i.test(String(r[c.mercado] || '').trim())).map((r) => String(r[c.tk] || '').toUpperCase().trim()) : []);
  const soma = new Map();
  for (const r of rows) {
    if (c.mercado && comTotal.has(String(r[c.tk] || '').toUpperCase().trim()) && !/^total$/i.test(String(r[c.mercado] || '').trim())) continue;
    const t = String(r[c.tk] || '').toUpperCase().trim();
    if (!/^[A-Z][A-Z0-9]{3}\d{1,2}$/.test(t)) continue;
    const q = numeroBr(r[c.q]), v = numeroBr(r[c.v]), pm = numeroBr(r[c.pm]);
    if (!(q > 0)) continue;
    const x = soma.get(t) || { q: 0, v: 0, pm: null };
    x.q += q; x.v += v || 0; if (pm > 0) x.pm = pm;
    soma.set(t, x);
  }
  const ativos = {};
  for (const [t, x] of [...soma.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const velho = (anterior?.ativos?.[t]?.hist || []).filter((h) => Array.isArray(h) && h[0] < data);
    ativos[t] = { q: Math.round(x.q), v: Math.round(x.v), pm: x.pm != null ? Math.round(x.pm * 100) / 100 : undefined, hist: [...velho, [data, Math.round(x.q)]].slice(-HIST) };
  }
  return { versao: 1, gerado_em: new Date().toISOString(), fonte: 'B3 · BDI, empréstimo de ativos: posições em aberto (BTBLendingOpenPosition)', data, ativos };
}
const CAB = { 'User-Agent': UA, 'Content-Type': 'application/json', Accept: 'application/json, text/csv, */*', Origin: 'https://arquivos.b3.com.br', Referer: 'https://arquivos.b3.com.br/bdi/tabelas' };
async function post(url, corpo) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(url, { method: 'POST', headers: CAB, body: JSON.stringify(corpo), signal: AbortSignal.timeout(60000) });
    if (r.status === 403 || r.status === 429) { await new Promise((ok) => setTimeout(ok, 4000 * (i + 1))); continue; }
    const txt = await r.text();
    if (!r.ok) throw new Error('HTTP ' + r.status + ' em ' + url.split('?')[0] + ': ' + txt.slice(0, 120));
    return txt;
  }
  throw new Error('B3 recusou (403) em ' + url.split('?')[0]);
}
async function baixar(data) {
  // 1) Exportação em CSV do BDI. 2) Reserva: a tabela em JSON, página a página.
  const erros = [];
  for (const nome of TABELAS) {
    try {
      const txt = await post(BDI + 'table/export/csv?lang=pt-br', { Name: nome, Date: data, FinalDate: data, ClientId: '', Filters: {} });
      if (/nenhum resultado/i.test(txt)) { erros.push(nome + ': nenhum resultado'); continue; }
      const rows = lerCsv(txt);
      if (AMOSTRA) console.log('CSV', nome, data, 'linhas:', rows.length, 'colunas:', JSON.stringify(Object.keys(rows[0] || {})), 'mapa:', JSON.stringify(colunas(Object.keys(rows[0] || {}))), 'PETR4:', JSON.stringify(rows.filter((r) => Object.values(r).includes('PETR4')).slice(0, 6)));
      if (rows.length) return rows;
    } catch (e) { erros.push(nome + ' csv: ' + e.message); }
    try {
      const out = [];
      for (let pag = 1; pag <= 40; pag++) {
        const txt = await post(BDI + 'table/' + nome + '/' + data + '/' + data + '/' + pag + '/2000', {});
        let j; try { j = JSON.parse(txt); } catch { break; }
        const rows = lerJson(j);
        if (AMOSTRA && pag === 1) console.log('JSON', nome, data, 'linhas:', rows.length, 'chaves:', JSON.stringify(Object.keys(j || {})).slice(0, 200), 'amostra:', JSON.stringify(rows.slice(0, 2)).slice(0, 400));
        out.push(...rows);
        const total = Number(j?.pageCount || j?.table?.pageCount || 1);
        if (!rows.length || pag >= total) break;
      }
      if (out.length) return out;
    } catch (e) { erros.push(nome + ' json: ' + e.message); }
  }
  throw new Error(erros.join(' | ').slice(0, 400));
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
