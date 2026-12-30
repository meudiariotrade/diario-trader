#!/usr/bin/env node
/* v1817: cobre todas as ações das fichas, segue a continuação da API da Wikipédia e grava por que cada empresa ficou sem texto (motivos).
 * v1790 — "Sobre a empresa" na ficha: resumo da Wikipédia em português, sede, presidente e fundadores (Wikidata).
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
/** v1817: a API devolve o texto de poucas páginas por resposta e manda continuar (continue.excontinue); sem seguir, as outras
 * voltavam sem texto (29/12: 167 empresas achadas, só 24 com resumo). Endereço da página seguinte do mesmo lote, ou null. Puro. */
export function proxima(j, base) { const c = j?.continue; if (!c?.excontinue && c?.excontinue !== 0) return null; return base + Object.entries(c).map(([k, v]) => '&' + encodeURIComponent(k) + '=' + encodeURIComponent(v)).join(''); }
/** v1791: pede os resumos de 20 em 20 de uma vez, para não esbarrar no limite de pedidos da Wikipédia. v1817: segue a continuação. */
async function emLote(titulos) {
  const o = {};
  for (let i = 0; i < titulos.length; i += 20) {
    const parte = titulos.slice(i, i + 20), base = 'https://pt.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=extracts&exintro=1&explaintext=1&exlimit=20&titles=' + encodeURIComponent(parte.join('|'));
    let u = base, voltas = 0;
    while (u && voltas++ < 25) {
      let j = null;
      for (let k = 0; k < 3 && !j; k++) {
        try { const r = await fetch(u, { headers: { 'User-Agent': UA, 'Api-User-Agent': UA }, signal: AbortSignal.timeout(30000) }); if (r.ok) j = await r.json(); else { CONTA.rest['lote ' + r.status] = (CONTA.rest['lote ' + r.status] || 0) + 1; await pausa(4000 * (k + 1)); } }
        catch { CONTA.rest['lote erro'] = (CONTA.rest['lote erro'] || 0) + 1; await pausa(4000 * (k + 1)); }
      }
      if (!j) break;
      const achou = doLote(j, parte.filter((t) => !o[t])); CONTA.lote += Object.keys(achou).length; Object.assign(o, achou);
      u = proxima(j, base); if (u) { CONTA.continuacoes = (CONTA.continuacoes || 0) + 1; await pausa(600); }
    }
    await pausa(1200);
  }
  return o;
}
/** v1817: por que a empresa ficou sem o texto da Wikipédia (a ficha mostra a descrição da CVM no lugar). Puro. */
export function motivo(x, w) {
  if (w?.texto) return null;
  if (!x) return 'sem_wikidata';
  if (!x.artigo) return 'sem_artigo_pt';
  return 'artigo_sem_texto';
}
export const MOTIVOS = Object.freeze({ sem_wikidata: 'A empresa não tem CNPJ nem código da B3 no Wikidata', sem_artigo_pt: 'O Wikidata não liga a empresa a um artigo da Wikipédia em português', artigo_sem_texto: 'A Wikipédia não devolveu o resumo do artigo (falha ou artigo vazio)' });
/** v1817: todos os códigos das fichas (cadastro, fichas completas e histórico da CVM) → CNPJ. Puro. */
export function universo(...mapas) { const o = {}; for (const m of mapas) for (const [tk, c] of Object.entries(m || {})) { const d = digitos(c); if (/^[A-Z][A-Z0-9]{3}\d{1,2}$/.test(tk) && d.length === 14 && !o[tk]) o[tk] = d; } return o; }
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
const lerDado = (f) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos', f), 'utf8')); } catch { return null; } };
async function main() {
  // v1817: todas as ações das fichas, não só as do cadastro.
  const cad = { tickers: universo(lerDado('cadastro-br.json')?.tickers, lerDado('fichas-completas-br.json')?.tickers, lerDado('cvm-historico.json')?.tickers) };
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
  const empresas = {}, motivos = {}, lote = await emLote([...new Set(Object.values(achou).map((x) => tituloDe(x.artigo)).filter(Boolean))]);
  for (const [c, x] of Object.entries(achou)) {
    let w = x.artigo ? lote[tituloDe(x.artigo)] : null; if (w) { CONTA.artigo++; CONTA.ok++; } else if (x.artigo) { w = await resumo(x.artigo); await pausa(1500); }
    const o = {}; if (w) { o.resumo = w.texto; o.link = w.link; o.titulo = w.titulo; } if (x.desc) o.desc = x.desc; if (x.sede) o.sede = x.sede; if (x.ceo.length) o.ceo = x.ceo; if (x.fund.length) o.fund = x.fund; if (x.item) o.wd = x.item.split('/').pop();
    const m = motivo(x, w); if (m) motivos[c] = m;
    if (Object.keys(o).length > 1) empresas[c] = o;
  }
  for (const c of cnpjs) if (!achou[c]) motivos[c] = 'sem_wikidata';
  const tickers = {}; for (const [tk, c] of Object.entries(cad.tickers || {})) if (empresas[digitos(c)] || motivos[digitos(c)]) tickers[tk] = digitos(c);
  const contaM = {}; for (const m of Object.values(motivos)) contaM[m] = (contaM[m] || 0) + 1;
  const out = { versao: 1817, gerado_em: new Date().toISOString(), fonte: 'Wikipédia em português (resumo) e Wikidata (sede, presidente, fundadores), pela busca do CNPJ', licenca: 'Texto da Wikipédia: CC BY-SA 4.0. Dados do Wikidata: CC0.',
    resumo: { empresas: Object.keys(empresas).length, com_texto: Object.values(empresas).filter((e) => e.resumo).length, cnpjs: cnpjs.length, tickers: Object.keys(cad.tickers).length, sem_texto: contaM }, motivos_texto: MOTIVOS, tickers, empresas, motivos };
  fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(out) + '\n');
  console.log('[sobre]', JSON.stringify(out.resumo), 'Wikipédia:', JSON.stringify(CONTA), 'sem artigo em português:', Object.values(achou).filter((x) => !x.artigo).length);
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error('Falha no Sobre a empresa:', e); process.exitCode = 1; });
