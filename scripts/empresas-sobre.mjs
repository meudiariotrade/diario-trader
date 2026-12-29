#!/usr/bin/env node
/* v1790 — "Sobre a empresa" na ficha: resumo da Wikipédia em português, sede, presidente e fundadores (Wikidata).
 * A empresa é achada pelo CNPJ (propriedade P6204 do Wikidata), nunca pelo nome, para não pegar o artigo errado.
 * Sem artigo em português, fica só o que o Wikidata traz. Texto da Wikipédia é CC BY-SA: a ficha mostra a fonte e o link.
 * Lê dados-publicos/cadastro-br.json (CNPJ de cada código) e grava dados-publicos/empresas-sobre-br.json. Sem Supabase. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.resolve(process.env.SOBRE_SAIDA || path.join(ROOT, 'dados-publicos', 'empresas-sobre-br.json'));
const UA = 'DiarioTraderDados/1.0 (rotina de dados publicos; GitHub Actions)';
const pausa = (ms) => new Promise((ok) => setTimeout(ok, ms));

export const formata = (c) => String(c).replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
export const digitos = (c) => String(c || '').replace(/\D/g, '');
/** Resumo curto: até ~900 letras, cortado no fim de uma frase. */
export function corta(t, max = 900) {
  const s = String(t || '').replace(/\s+/g, ' ').trim(); if (s.length <= max) return s;
  const p = s.slice(0, max), i = Math.max(p.lastIndexOf('. '), p.lastIndexOf('.” '));
  return (i > 200 ? p.slice(0, i + 1) : p.replace(/\s+\S*$/, '') + '…');
}
/** Linhas do SPARQL → { cnpj: { item, artigo, desc, sede, ceo[], fund[] } }. Puro. */
export function juntar(bind) {
  const o = {};
  for (const b of bind || []) {
    const c = digitos(b.cnpj?.value); if (c.length !== 14) continue;
    const x = (o[c] ||= { item: b.item?.value || '', ceo: [], fund: [] });
    if (b.artigo?.value && !x.artigo) x.artigo = b.artigo.value;
    if (b.desc?.value && !x.desc) x.desc = b.desc.value;
    if (b.sedeLabel?.value && !x.sede && !/^Q\d+$/.test(b.sedeLabel.value)) x.sede = b.sedeLabel.value;
    for (const [k, v] of [['ceo', b.ceoLabel?.value], ['fund', b.fundLabel?.value]]) if (v && !/^Q\d+$/.test(v) && !x[k].includes(v) && x[k].length < 4) x[k].push(v);
  }
  return o;
}
const OPCIONAIS = `
  OPTIONAL { ?artigo schema:about ?item ; schema:isPartOf <https://pt.wikipedia.org/> . }
  OPTIONAL { ?item schema:description ?desc . FILTER(LANG(?desc) = "pt" || LANG(?desc) = "pt-br") }
  OPTIONAL { ?item wdt:P159 ?sede }
  OPTIONAL { ?item wdt:P169 ?ceo }
  OPTIONAL { ?item wdt:P112 ?fund }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "pt-br,pt,en". }`;
/** Segunda busca: o código de negociação (P249) numa bolsa do Brasil (P414 → país P17 = Brasil). Poucas empresas têm o CNPJ no Wikidata. */
const Q_TICKER = `SELECT ?item ?tk ?artigo ?desc ?sedeLabel ?ceoLabel ?fundLabel WHERE {
  ?item p:P414 ?st . ?st ps:P414 ?bolsa ; pq:P249 ?tk . ?bolsa wdt:P17 wd:Q155 .
  FILTER(REGEX(STR(?tk), "^[A-Z]{4}[0-9]{1,2}$"))${OPCIONAIS}
}`;
/** Linhas da busca por código → mesmas linhas da busca por CNPJ, pelo CNPJ do cadastro. Puro. */
export function porTicker(bind, tickers) { const o = []; for (const b of bind || []) { const c = tickers?.[String(b.tk?.value || '').toUpperCase()]; if (c) o.push({ ...b, cnpj: { value: String(c) } }); } return o; }
async function pedir(q) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch('https://query.wikidata.org/sparql', { method: 'POST', headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'query=' + encodeURIComponent(q), signal: AbortSignal.timeout(90000) });
      if (r.ok) return (await r.json())?.results?.bindings || [];
      console.warn('[sobre] Wikidata HTTP', r.status, (await r.text().catch(() => '')).slice(0, 200));
    } catch (e) { console.warn('[sobre] Wikidata:', e?.message || e); }
    await pausa(5000 * (i + 1));
  }
  return null;
}
async function sparqlCnpj(valores) {
  return pedir(`SELECT ?item ?cnpj ?artigo ?desc ?sedeLabel ?ceoLabel ?fundLabel WHERE {
  VALUES ?cnpj { ${valores.map((v) => JSON.stringify(v)).join(' ')} }
  ?item wdt:P6204 ?cnpj .${OPCIONAIS}
}`);
}
const CONTA = { artigo: 0, ok: 0, rest: {}, api: 0, lote: 0 };
/** v1791: título do artigo a partir do link da Wikipédia. Puro. */
export const tituloDe = (artigo) => { try { return decodeURIComponent(String(artigo || '').split('/wiki/')[1] || '').replace(/_/g, ' '); } catch { return ''; } };
/** v1791: junta a resposta da API em lote (com redirecionamentos e normalização) num mapa título pedido → resumo. Puro. */
export function doLote(j, pedidos) {
  const q = j?.query || {}, ida = {}; for (const x of [...(q.normalized || []), ...(q.redirects || [])]) ida[x.from] = x.to;
  const pg = {}; for (const p of q.pages || []) if (p?.extract && !p.missing) pg[p.title] = p;
  const o = {}; for (const t of pedidos) { let k = t; for (let i = 0; i < 3 && ida[k]; i++) k = ida[k]; const p = pg[k]; if (p) o[t] = { texto: corta(p.extract), link: 'https://pt.wikipedia.org/wiki/' + encodeURIComponent(String(p.title).replace(/ /g, '_')), titulo: p.title }; }
  return o;
}
/** v1791: pede os resumos de 20 em 20 de uma vez, para não esbarrar no limite de pedidos da Wikipédia. */
async function emLote(titulos) {
  const o = {};
  for (let i = 0; i < titulos.length; i += 20) {
    const parte = titulos.slice(i, i + 20);
    for (let k = 0; k < 3; k++) {
      try {
        const u = 'https://pt.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=extracts&exintro=1&explaintext=1&exlimit=20&titles=' + encodeURIComponent(parte.join('|'));
        const r = await fetch(u, { headers: { 'User-Agent': UA, 'Api-User-Agent': UA }, signal: AbortSignal.timeout(30000) });
        if (r.ok) { const achou = doLote(await r.json(), parte); CONTA.lote += Object.keys(achou).length; Object.assign(o, achou); break; }
        await pausa(4000 * (k + 1));
      } catch { await pausa(4000 * (k + 1)); }
    }
    await pausa(1200);
  }
  return o;
}
/** Resumo da Wikipédia: primeiro a API REST; se falhar, a API clássica (prop=extracts). Conta os motivos para o log. */
async function resumo(artigo) {
  const t = decodeURIComponent(String(artigo).split('/wiki/')[1] || ''); if (!t) return null; CONTA.artigo++;
  for (let i = 0; i < 2; i++) {
    try {
      const r = await fetch('https://pt.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(t) + '?redirect=true', { headers: { 'User-Agent': UA, 'Api-User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
      if (r.ok) { const j = await r.json(); if (j?.extract && j.type !== 'disambiguation') { CONTA.ok++; return { texto: corta(j.extract), link: j.content_urls?.desktop?.page || artigo, titulo: j.title || t }; } CONTA.rest[j?.type || 'sem texto'] = (CONTA.rest[j?.type || 'sem texto'] || 0) + 1; break; }
      CONTA.rest[r.status] = (CONTA.rest[r.status] || 0) + 1; if (r.status !== 429 && r.status < 500) break; await pausa(3000 * (i + 1));
    } catch (e) { CONTA.rest.erro = (CONTA.rest.erro || 0) + 1; }
  }
  try {
    const u = 'https://pt.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=extracts&exintro=1&explaintext=1&titles=' + encodeURIComponent(t);
    const r = await fetch(u, { headers: { 'User-Agent': UA, 'Api-User-Agent': UA }, signal: AbortSignal.timeout(20000) });
    const pg = r.ok ? (await r.json())?.query?.pages?.[0] : null;
    if (pg?.extract && !pg.missing) { CONTA.api++; CONTA.ok++; return { texto: corta(pg.extract), link: 'https://pt.wikipedia.org/wiki/' + encodeURIComponent(String(pg.title || t).replace(/ /g, '_')), titulo: pg.title || t }; }
  } catch {}
  return null;
}
async function main() {
  const cad = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos', 'cadastro-br.json'), 'utf8'));
  const cnpjs = [...new Set(Object.values(cad.tickers || {}).map(digitos))].filter((c) => c.length === 14);
  const achou = {};
  for (let i = 0; i < cnpjs.length; i += 60) {
    const parte = cnpjs.slice(i, i + 60), b = await sparqlCnpj(parte.flatMap((c) => [formata(c), c]));
    if (b) Object.assign(achou, juntar(b)); await pausa(1500);
  }
  const pc = Object.keys(achou).length, bt = await pedir(Q_TICKER);
  if (bt) for (const [c, x] of Object.entries(juntar(porTicker(bt, cad.tickers)))) if (!achou[c]) achou[c] = x;
  console.log('[sobre] pelo CNPJ: ' + pc + ' · pelo código na bolsa: ' + (Object.keys(achou).length - pc) + ' a mais');
  if (Object.keys(achou).length < 40) { console.warn('[sobre] só ' + Object.keys(achou).length + ' empresas no Wikidata; arquivo anterior mantido.'); process.exitCode = 1; return; }
  const empresas = {}, lote = await emLote([...new Set(Object.values(achou).map((x) => tituloDe(x.artigo)).filter(Boolean))]);
  for (const [c, x] of Object.entries(achou)) {
    let w = x.artigo ? lote[tituloDe(x.artigo)] : null; if (w) { CONTA.artigo++; CONTA.ok++; } else if (x.artigo) { w = await resumo(x.artigo); await pausa(1500); }
    const o = {}; if (w) { o.resumo = w.texto; o.link = w.link; o.titulo = w.titulo; } if (x.desc) o.desc = x.desc; if (x.sede) o.sede = x.sede; if (x.ceo.length) o.ceo = x.ceo; if (x.fund.length) o.fund = x.fund; if (x.item) o.wd = x.item.split('/').pop();
    if (Object.keys(o).length > 1) empresas[c] = o;
  }
  const tickers = {}; for (const [tk, c] of Object.entries(cad.tickers || {})) if (empresas[digitos(c)]) tickers[tk] = digitos(c);
  const out = { versao: 1790, gerado_em: new Date().toISOString(), fonte: 'Wikipédia em português (resumo) e Wikidata (sede, presidente, fundadores), pela busca do CNPJ', licenca: 'Texto da Wikipédia: CC BY-SA 4.0. Dados do Wikidata: CC0.', resumo: { empresas: Object.keys(empresas).length, com_texto: Object.values(empresas).filter((e) => e.resumo).length, cnpjs: cnpjs.length }, tickers, empresas };
  fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(out) + '\n');
  console.log('[sobre]', JSON.stringify(out.resumo), 'Wikipédia:', JSON.stringify(CONTA), 'sem artigo em português:', Object.values(achou).filter((x) => !x.artigo).length);
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error('Falha no Sobre a empresa:', e); process.exitCode = 1; });
