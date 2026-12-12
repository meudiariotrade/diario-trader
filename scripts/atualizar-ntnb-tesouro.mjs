#!/usr/bin/env node
/* v1501 — Taxas reais da NTN-B (Tesouro IPCA+ e Tesouro IPCA+ com Juros Semestrais) por vencimento, para
 * dados-publicos/ntnb-tesouro.json. A Caixa real do detalhe do ativo usa a taxa do vencimento mais perto do
 * horizonte da tese (ou o de ~10 anos) no prêmio sobre a NTN-B.
 * Fonte 1: Tesouro Transparente (dados abertos do Tesouro Nacional), CSV "Taxas dos Títulos Ofertados pelo
 * Tesouro Direto" (colunas Tipo Titulo; Data Vencimento; Data Base; Taxa Compra Manha; Taxa Venda Manha; PU…).
 * Fonte 2: JSON público do site do Tesouro Direto (quando o CSV falhar).
 * Sem chave, sem Supabase. Se nada vier válido, o arquivo anterior fica como está (o app mostra a data do dado). */
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('dados-publicos/ntnb-tesouro.json');
const CSV_URL = 'https://www.tesourotransparente.gov.br/ckan/dataset/df56aa42-484a-4a59-8184-7676580c81e3/resource/796d2059-14e9-44e3-80c9-2d9e30b405c1/download/PrecoTaxaTesouroDireto.csv';
const CKAN_PACOTE = 'https://www.tesourotransparente.gov.br/ckan/api/3/action/package_show?id=taxas-dos-titulos-ofertados-pelo-tesouro-direto';
const TD_JSON = 'https://www.tesourodireto.com.br/json/br/com/b3/tesourodireto/service/api/treasurybondsinfo.json';
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; DiarioTrader-dados-publicos/1501)', Accept: 'text/csv,application/json,*/*' };

const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
/* NTN-B = Tesouro IPCA+ com Juros Semestrais; NTN-B Principal = Tesouro IPCA+. Renda+ e Educa+ ficam de fora. */
export function ehNtnb(tipo) {
  const t = semAcento(tipo);
  return /ipca\s*\+|ipca mais|\bntn-?b\b/.test(t) && !/renda|educa|igp/.test(t);
}
export function codigo(tipo) { return /juros|semestr|^ntn-?b$/i.test(semAcento(tipo)) ? 'NTN-B' : 'NTN-B Principal'; }
export function dataIso(s) {
  const t = String(s ?? '').trim();
  let m = t.match(/^(\d{2})\/(\d{2})\/(\d{4})/); if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}
export function numero(s) {
  const t = String(s ?? '').trim(); if (!t) return null;
  const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t);
  return Number.isFinite(n) ? n : null;
}
const taxaOk = (v) => (Number.isFinite(v) && v !== 0 && v > -5 && v < 25 ? Math.round(v * 100) / 100 : null);

/* Lê o CSV inteiro e devolve os títulos IPCA+ da última data base, só os que ainda não venceram. */
export function lerCsv(txt) {
  const linhas = String(txt || '').replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (linhas.length < 2) return null;
  const cab = linhas[0].split(';').map(semAcento);
  const col = (re) => cab.findIndex((c) => re.test(c));
  const iTipo = col(/^tipo/), iVenc = col(/vencimento/), iBase = col(/data base/), iTc = col(/taxa compra/), iTv = col(/taxa venda/), iPc = col(/pu compra/), iPv = col(/pu venda/);
  if ([iTipo, iVenc, iBase, iTc, iTv].some((i) => i < 0)) throw new Error('CSV do Tesouro sem as colunas esperadas: ' + linhas[0].slice(0, 160));
  let base = '';
  const rows = [];
  for (let k = 1; k < linhas.length; k++) {
    const c = linhas[k].split(';');
    if (!ehNtnb(c[iTipo])) continue;
    const db = dataIso(c[iBase]), venc = dataIso(c[iVenc]);
    if (!db || !venc) continue;
    rows.push([c, db, venc]);
    if (db > base) base = db;
  }
  if (!base) return null;
  const titulos = rows.filter(([, db, venc]) => db === base && venc > base).map(([c, , venc]) => ({
    titulo: String(c[iTipo]).trim(), codigo: codigo(c[iTipo]), vencimento: venc,
    taxaCompra: taxaOk(numero(c[iTc])), taxaVenda: taxaOk(numero(c[iTv])),
    puCompra: iPc >= 0 ? numero(c[iPc]) || null : null, puVenda: iPv >= 0 ? numero(c[iPv]) || null : null,
  }));
  return { dataBase: base, titulos: ordenar(titulos) };
}
/* JSON do site do Tesouro Direto (anulInvstmtRate = taxa de compra, anulRedRate = taxa de venda). */
export function lerTdJson(j) {
  const list = j?.response?.TrsrBdTradgList || [];
  const base = dataIso(j?.response?.TrsrBondMkt?.qtnDtTm || j?.response?.TrsrBdMkt?.qtnDtTm) || new Date().toISOString().slice(0, 10);
  const titulos = list.map((x) => x?.TrsrBd).filter((b) => b && ehNtnb(b.nm)).map((b) => ({
    titulo: String(b.nm || '').replace(/\s*\d{4}\s*$/, '').trim(), codigo: codigo(b.nm), vencimento: dataIso(b.mtrtyDt),
    taxaCompra: taxaOk(Number(b.anulInvstmtRate)), taxaVenda: taxaOk(Number(b.anulRedRate)),
    puCompra: Number(b.untrInvstmtVal) || null, puVenda: Number(b.untrRedVal) || null,
  })).filter((t) => t.vencimento && t.vencimento > base);
  return titulos.length ? { dataBase: base, titulos: ordenar(titulos) } : null;
}
function ordenar(t) {
  const vistos = new Set();
  return t.filter((x) => (x.taxaCompra != null || x.taxaVenda != null) && !vistos.has(x.codigo + x.vencimento) && vistos.add(x.codigo + x.vencimento))
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento) || a.codigo.localeCompare(b.codigo));
}
export function valido(d) { return !!d && /^\d{4}-\d{2}-\d{2}$/.test(d.dataBase) && Array.isArray(d.titulos) && d.titulos.length >= 2; }

async function baixar(url, ms) {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(`HTTP ${r.status} em ${new URL(url).host}`);
  const buf = Buffer.from(await r.arrayBuffer());
  const u8 = buf.toString('utf8');
  return u8.includes('�') ? buf.toString('latin1') : u8;
}
async function urlDoCsv() {
  try {
    const j = JSON.parse(await baixar(CKAN_PACOTE, 20000));
    const rec = (j?.result?.resources || []).find((x) => /PrecoTaxaTesouroDireto/i.test(String(x?.url || '')));
    if (rec?.url) return rec.url;
  } catch {}
  return null;
}

async function main() {
  const erros = [];
  let dado = null, fonte = '', fonteUrl = '';
  for (const u of [CSV_URL, '__ckan__']) {
    try {
      const url = u === '__ckan__' ? await urlDoCsv() : u;
      if (!url || (u === '__ckan__' && url === CSV_URL)) continue;
      const d = lerCsv(await baixar(url, 120000));
      if (valido(d)) { dado = d; fonte = 'Tesouro Transparente (Tesouro Nacional) — taxas dos títulos ofertados pelo Tesouro Direto'; fonteUrl = 'https://www.tesourotransparente.gov.br/ckan/dataset/taxas-dos-titulos-ofertados-pelo-tesouro-direto'; break; }
      erros.push('CSV sem títulos IPCA+ válidos');
    } catch (e) { erros.push(e.message); }
  }
  if (!dado) {
    try {
      const d = lerTdJson(JSON.parse(await baixar(TD_JSON, 20000)));
      if (valido(d)) { dado = d; fonte = 'Tesouro Direto (site oficial)'; fonteUrl = 'https://www.tesourodireto.com.br/titulos/precos-e-taxas.htm'; }
      else erros.push('JSON do Tesouro Direto sem títulos IPCA+');
    } catch (e) { erros.push(e.message); }
  }
  if (!dado) throw new Error('nenhuma fonte do Tesouro respondeu: ' + erros.join(' | ') + '; arquivo anterior mantido');
  const ant = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : null;
  if (ant && ant.dataBase > dado.dataBase) { console.log(`ntnb-tesouro: fonte trouxe ${dado.dataBase}, arquivo já tem ${ant.dataBase}; mantido`); return; }
  if (ant && ant.dataBase === dado.dataBase && JSON.stringify(ant.titulos) === JSON.stringify(dado.titulos)) { console.log('ntnb-tesouro: sem mudança'); return; }
  const payload = { versao: 1501, fonte, fonteUrl, taxa: 'real ao ano (% a.a.), taxa de compra do Tesouro Direto; venda quando a compra está fechada', atualizadoEm: new Date().toISOString(), dataBase: dado.dataBase, titulos: dado.titulos };
  fs.writeFileSync(OUT, JSON.stringify(payload, null, 1) + '\n', 'utf8');
  console.log(`ntnb-tesouro: ${dado.titulos.length} vencimentos de ${dado.dataBase} (${fonte})`);
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message); process.exit(1); });
