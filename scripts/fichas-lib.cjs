'use strict';
// v1633 — Funções comuns dos coletores das fichas (BR, FII e EUA). Só rede pública; nada de Supabase.
const { inflateRawSync } = require('node:zlib');

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const cnpj = (x) => String(x || '').replace(/\D/g, '');
const r0 = (x) => (Number.isFinite(x) ? Math.round(x) : undefined);
const r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : undefined);
const r4 = (x) => (Number.isFinite(x) ? Math.round(x * 1e4) / 1e4 : undefined);
const limpa = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length)));

/** Número em texto brasileiro ou americano ("1.234,5", "1234.5", "1,234.5"). */
function numero(v) {
  let s = String(v ?? '').trim().replace(/\s/g, '').replace(/%$/, '');
  if (!s || s === '-') return null;
  if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  if (!/^-?\d+(?:\.\d+)?(?:e-?\d+)?$/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Linha de CSV com aspas, separador escolhido. */
function partes(linha, sep) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i];
    if (c === '"') { if (q && linha[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
    else if (c === sep && !q) { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return out;
}
/** Itera as linhas como objetos {coluna: valor}. Separador: ';' (CVM), '\t' (SEC) ou ','. */
function* linhas(texto, sep = ';') {
  const ls = String(texto || '').replace(/^﻿/, '').replace(/\r/g, '').split('\n');
  const h = sep === '\t' ? (ls.shift() || '').split('\t') : partes(ls.shift() || '', sep);
  for (const l of ls) {
    if (!l) continue;
    const c = sep === '\t' ? l.split('\t') : partes(l, sep), r = {};
    for (let i = 0; i < h.length; i++) r[h[i]] = c[i] ?? '';
    yield r;
  }
}
function cabecalho(texto, sep = ';') { const it = linhas(texto, sep).next(); return it.done ? [] : Object.keys(it.value); }
/** Acha a coluna cujo nome (sem acento, minúsculo) casa com a expressão. */
const coluna = (cab, re) => cab.find((k) => re.test(norm(k)));

/** fetch com repetição (429/5xx/timeout) e User-Agent identificado. */
async function buscar(url, opt = {}, tentativas = 4) {
  let ult;
  for (let i = 0; i < tentativas; i++) {
    try {
      const r = await fetch(url, { ...opt, headers: { 'User-Agent': opt.ua || 'DiarioTrader-fichas (public-financial-data; weekly) contato via GitHub meudiariotrade/diario-trader', Accept: '*/*', ...(opt.headers || {}) }, signal: AbortSignal.timeout(opt.timeout || 60_000) });
      if (r.ok) return r;
      ult = Error('HTTP ' + r.status + ' ' + url.slice(0, 140));
      if (r.status !== 429 && r.status < 500) throw ult;
    } catch (e) { ult = e; if (/HTTP 4(?!29)/.test(e.message)) throw e; }
    await espera(1500 * (i + 1) ** 2);
  }
  throw ult;
}
/** JSON da resposta; algumas APIs (B3) devolvem o JSON como texto entre aspas: decodifico de novo. */
async function json(url, opt, tentativas) {
  let j = await (await buscar(url, opt, tentativas)).json();
  for (let i = 0; i < 2 && typeof j === 'string'; i++) { try { j = JSON.parse(j); } catch { break; } }
  return j;
}

/** Executa tarefas com no máximo `n` ao mesmo tempo e uma pausa mínima entre partidas. */
async function emLotes(itens, n, pausaMs, fn) {
  const out = new Array(itens.length); let i = 0;
  async function trabalhador() {
    while (i < itens.length) {
      const k = i++;
      try { out[k] = await fn(itens[k], k); } catch (e) { out[k] = { erro: e.message }; }
      if (pausaMs) await espera(pausaMs);
    }
  }
  await Promise.all(Array.from({ length: Math.min(n, itens.length) }, trabalhador));
  return out;
}

/* ---------- ZIP ---------- */
function diretorio(buf) {
  let p = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 70000); i--) if (buf.readUInt32LE(i) === 0x06054b50) { p = i; break; }
  if (p < 0) throw Error('ZIP sem diretório central');
  return { size: buf.readUInt32LE(p + 12), off: buf.readUInt32LE(p + 16) };
}
function entradas(dir) {
  const out = [];
  for (let i = 0; i + 46 <= dir.length;) {
    if (dir.readUInt32LE(i) !== 0x02014b50) break;
    const nl = dir.readUInt16LE(i + 28), el = dir.readUInt16LE(i + 30), cl = dir.readUInt16LE(i + 32);
    out.push({ nome: dir.subarray(i + 46, i + 46 + nl).toString('utf8'), local: dir.readUInt32LE(i + 42), comp: dir.readUInt32LE(i + 20), met: dir.readUInt16LE(i + 10) });
    i += 46 + nl + el + cl;
  }
  return out;
}
/** ZIP inteiro na memória → {nomes, ler(nome|regex, codificação)}. */
function zipMemoria(buf) {
  const { size, off } = diretorio(buf);
  const es = entradas(buf.subarray(off, off + size));
  const achar = (alvo) => es.find((e) => (alvo instanceof RegExp ? alvo.test(e.nome.split('/').pop()) : e.nome.split('/').pop().toLowerCase() === String(alvo).toLowerCase()));
  return {
    nomes: es.map((e) => e.nome.split('/').pop()),
    ler(alvo, cod = 'utf-8') {
      const e = achar(alvo); if (!e) throw Error('membro ausente: ' + alvo);
      const st = e.local + 30 + buf.readUInt16LE(e.local + 26) + buf.readUInt16LE(e.local + 28);
      const pay = buf.subarray(st, st + e.comp);
      const raw = e.met === 8 ? inflateRawSync(pay, { maxOutputLength: 900_000_000 }) : e.met === 0 ? pay : null;
      if (!raw) throw Error('compressão desconhecida');
      return new TextDecoder(cod).decode(raw);
    },
  };
}
async function baixarZip(url, opt) { return zipMemoria(Buffer.from(await (await buscar(url, { timeout: 300_000, ...opt })).arrayBuffer())); }

/** base64 do JSON (formato das consultas da B3 listados). */
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64');
/** Data "dd/mm/aaaa" ou "aaaa-mm-dd..." → "aaaa-mm-dd". */
function dataIso(s) {
  const t = String(s || '').trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[1] + '-' + m[2] + '-' + m[3];
  m = t.match(/^(\d{2})\/(\d{2})\/(\d{4})/); if (m) return m[3] + '-' + m[2] + '-' + m[1];
  m = t.match(/^(\d{2})-([A-Z]{3})-(\d{4})/i);
  if (m) { const mes = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'].indexOf(m[2].toUpperCase()) + 1; if (mes) return m[3] + '-' + String(mes).padStart(2, '0') + '-' + m[1]; }
  return '';
}
/** Classe do ticker pelo ISIN da B3 (BRPETRACNPR6 → 4). */
function classeIsin(isin) {
  const s = String(isin || '').toUpperCase().slice(6, 11);
  return { ACNOR: '3', ACNPR: '4', ACNPA: '5', ACNPB: '6', ACNPC: '7', ACNPD: '8' }[s] || (/^(CDAM|UNT|CDA)/.test(s) || /CDAM|UNT/.test(String(isin).toUpperCase().slice(6)) ? '11' : (s.startsWith('CTF') ? '11' : ''));
}

module.exports = { espera, norm, cnpj, r0, r2, r4, limpa, numero, partes, linhas, cabecalho, coluna, buscar, json, emLotes, zipMemoria, baixarZip, b64, dataIso, classeIsin };
