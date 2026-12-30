#!/usr/bin/env node
/* v1808 — As três primeiras aulas de geopolítica (Cuba, Israel e Irã, China e Taiwan), pedidas em 30/12/2026.
 * O texto fica em scripts/geo-iniciais-v1808/*.json, escrito com pesquisa na internet e conferido pelas mesmas regras da IA
 * (sem juízo de valor, campos mínimos). Este script monta cada aula no formato do capítulo e grava
 * cloudflare/diario-noticias/aulas-geo-iniciais-v1808.mjs, que o servidor guarda no D1 uma vez só.
 * Uso: node scripts/aulas-geo-iniciais-v1808.mjs [--check] */
import fs from 'node:fs';
import path from 'node:path';
import { limpar, motivoRecusa } from '../cloudflare/diario-screeners/aula-geopolitica-v1806.mjs';
import { montarAula } from '../cloudflare/diario-noticias/aulas-geo-v1806.mjs';
const RAIZ = path.resolve(import.meta.dirname, '..'), DE = path.join(RAIZ, 'scripts/geo-iniciais-v1808'), PARA = path.join(RAIZ, 'cloudflare/diario-noticias/aulas-geo-iniciais-v1808.mjs');
/** Ordem da lista: a mais nova primeiro. */
export const ORDEM = [['cuba', '2026-12-30T17:20:00Z'], ['israel-ira', '2026-12-30T17:10:00Z'], ['china-taiwan', '2026-12-30T17:00:00Z']];
export function montar() {
  return ORDEM.map(([n, quando]) => {
    const { evento, resultado } = JSON.parse(fs.readFileSync(path.join(DE, n + '.json'), 'utf8')), r = limpar(resultado), m = motivoRecusa(r);
    if (m) throw Error(n + ': ' + m);
    const sites = [...new Set(evento.fontes.map((f) => new URL(f.url).hostname.replace(/^www\./, '')))];
    return montarAula({ resultado: r, modelo: 'assistente do app', busca: true, sites }, { tema: 'geopolitica', prioridade: 'alta', ...evento }, null, Date.parse(quando));
  });
}
export const texto = (aulas) => '/* Gerado por scripts/aulas-geo-iniciais-v1808.mjs a partir de scripts/geo-iniciais-v1808/*.json. Não editar à mão. */\nexport const AULAS_INICIAIS_V1808 = ' + JSON.stringify(aulas) + ';\n';
if (process.argv[1] && import.meta.url === 'file://' + path.resolve(process.argv[1])) {
  const s = texto(montar());
  if (process.argv.includes('--check')) { if (!fs.existsSync(PARA) || fs.readFileSync(PARA, 'utf8') !== s) { console.error('rode node scripts/aulas-geo-iniciais-v1808.mjs'); process.exit(1); } }
  else { fs.writeFileSync(PARA, s); console.log('gravado', path.relative(RAIZ, PARA), Math.round(s.length / 1024) + ' KB'); }
}
