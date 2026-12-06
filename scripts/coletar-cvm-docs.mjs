#!/usr/bin/env node
/* v1308 — Coletor de Fatos Relevantes e Comunicados ao Mercado (CVM · RAD), últimos 7 dias.
 * Roda no GitHub Actions a cada 30 min nos dias úteis, porque a CVM recusa a rede da Cloudflare.
 * Grava cvm-docs.json (pasta de saída = 1º argumento) com a raiz B3 de cada documento.
 * A lista de empresas da B3 é guardada em b3-codigos.json e renovada a cada 7 dias.
 * Zero Supabase. Dado público. */
import fs from 'node:fs';
import path from 'node:path';
import { radDocumentos, codigosB3Todos } from '../cloudflare/diario-noticias/cvm-docs-v1308.mjs';

const OUT = path.resolve(process.argv[2] || 'dados-cvm');
fs.mkdirSync(OUT, { recursive: true });
const ARQ_B3 = path.join(OUT, 'b3-codigos.json'), ARQ = path.join(OUT, 'cvm-docs.json');
const agora = Date.now();

let b3 = null;
try { b3 = JSON.parse(fs.readFileSync(ARQ_B3, 'utf8')); } catch (e) { b3 = null; }
if (!b3 || agora - Date.parse(b3.em) > 7 * 86400e3) {
  try {
    const mapa = await codigosB3Todos();
    if (Object.keys(mapa).length > 300) { b3 = { em: new Date(agora).toISOString(), mapa }; fs.writeFileSync(ARQ_B3, JSON.stringify(b3)); }
  } catch (e) { console.warn('B3 indisponível, mantém lista anterior:', e.message); }
}
if (!b3?.mapa) { console.error('Sem lista de empresas da B3.'); process.exit(1); }

// O RAD às vezes demora no primeiro acesso: até 3 tentativas de 45 s, com pausa crescente.
let docs = null;
for (let t = 1; t <= 3 && !docs; t++) {
  const ini = Date.now();
  try { docs = await radDocumentos(fetch, agora, 45000); console.log(`RAD respondeu em ${((Date.now() - ini) / 1000).toFixed(1)} s (tentativa ${t}).`); }
  catch (e) { console.warn(`RAD tentativa ${t} falhou após ${((Date.now() - ini) / 1000).toFixed(1)} s: ${e.name} ${e.message}`); if (t < 3) await new Promise((r) => setTimeout(r, 15000 * t)); }
}
if (!docs) { console.error('CVM (RAD) sem resposta após 3 tentativas.'); process.exit(1); }
const comRaiz = docs.map((d) => ({ ...d, raizes: b3.mapa[d.cod] || [] })).filter((d) => d.raizes.length);
const raizesB3 = [...new Set(Object.values(b3.mapa).flat())].sort();
const saida = { versao: 1308, consultadoEm: new Date(agora).toISOString(), dias: 7, fonte: 'CVM · RAD', totalMercado: docs.length, raizesB3, docs: comRaiz };
let anterior = null;
try { anterior = JSON.parse(fs.readFileSync(ARQ, 'utf8')); } catch (e) { anterior = null; }
const igual = anterior && JSON.stringify(anterior.docs) === JSON.stringify(saida.docs) && anterior.totalMercado === saida.totalMercado;
if (igual && agora - Date.parse(anterior.consultadoEm) < 2 * 3600e3) {
  console.log('Sem documentos novos; arquivo mantido (renovado a cada 2 h).');
  process.exit(0);
}
fs.writeFileSync(ARQ, JSON.stringify(saida));
console.log(`CVM: ${docs.length} documentos no mercado, ${comRaiz.length} de empresas com ticker na B3.`);
