#!/usr/bin/env node
/* v1832 — Aplica e corrige a prova da Áurea (ver cloudflare/diario-screeners/prova-aurea-v1832.mjs e prova-aurea-montar.cjs).
 * Pede cada caso duas vezes ao Worker publicado, corrige pelo gabarito e guarda a nota em dados-publicos/aurea-prova.json.
 * Nota = questões certas ÷ questões respondidas pela IA nas duas rodadas. Caso sem resposta da IA fica de fora da conta e aparece em `faltou`.
 * "n" onde havia resposta conta como "não soube", separado de erro. Duas notas só se comparam com a mesma base e sem caso faltando. */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { promptProvaV1832, marcaProvaV1832 } from '../cloudflare/diario-screeners/prova-aurea-v1832.mjs';
const R = path.resolve(import.meta.dirname, '..'), P = path.join(R, 'cloudflare/diario-screeners/prova'), SAIDA = path.join(R, 'dados-publicos/aurea-prova.json');
const URL_P = process.env.URL_PROVA || 'https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/aurea-prova';
const ler = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), dorme = (s) => new Promise((ok) => setTimeout(ok, s * 1e3));

/** Corrige as respostas. Puro. respostas: [{caso, r, prova, sem_lastro}] */
export function corrigir(gabarito, respostas) {
  const zero = () => ({ certas: 0, total: 0, nao_soube: 0, erradas: 0 }), geral = zero(), tipo = {}, grupo = {}, lente = {}, nivel = {}, casos = {}; let sl = 0;
  for (const x of respostas) {
    const g = gabarito.casos[x.caso]; if (!g) continue; sl += x.sem_lastro || 0; const c = (casos[x.caso] ||= {});
    for (const [q, [certa, tp]] of Object.entries(g.q)) {
      const m = x.prova?.[q], ok = m === certa; (c[q] ||= []).push(ok ? 'certa' : m === 'n' ? 'não soube' : 'errada');
      for (const o of [geral, (tipo[tp] ||= zero()), (grupo[g.grupo] ||= zero()), (lente[g.lente] ||= zero()), (nivel[g.nivel || 'base'] ||= zero())]) { o.total++; ok ? o.certas++ : m === 'n' ? o.nao_soube++ : o.erradas++; }
    }
  }
  const nota = (o) => ({ ...o, nota: o.total ? Math.round((o.certas / o.total) * 100) : null }), mapa = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, nota(v)]));
  return { ...nota(geral), tipo: mapa(tipo), grupo: mapa(grupo), lente: mapa(lente), nivel: mapa(nivel), sem_lastro_por_parecer: respostas.length ? Math.round((sl / respostas.length) * 10) / 10 : null, casos };
}

async function main() {
  const prova = ler(path.join(P, 'prova.json')), gab = ler(path.join(P, 'gabarito.json')), versao = ler(path.join(R, 'release.config.json')).version, marcas = {};
  for (const c of prova.casos) marcas[c.id] = await marcaProvaV1832(promptProvaV1832(c).prompt);
  const pede = async (q) => { try { const r = await fetch(URL_P + '?' + q, { signal: AbortSignal.timeout(90e3) }); return { s: r.status, ...(await r.json()) }; } catch (e) { return { s: 0, error: String(e.message) }; } };
  let noAr = false; for (let i = 0; i < 30 && !noAr; i++) { const v = []; for (const c of prova.casos) v.push((await pede('so=marca&caso=' + c.id)).marca === marcas[c.id]); noAr = v.every(Boolean); if (!noAr) { console.log('O Worker ainda não está nesta versão da prova; esperando.'); await dorme(40); } }
  if (!noAr) throw Error('O Worker publicado não tem esta versão da prova');
  const resp = [], faltou = [];
  for (const r of [1, 2]) for (const c of prova.casos) {
    let x; for (let i = 0; i < 4; i++) { x = await pede(`caso=${c.id}&r=${r}`); if (x.ok) break; console.log(c.id, r, x.s, x.error || '', x.motivo || ''); await dorme(x.s === 429 ? 65 : 30 * (i + 1)); }
    if (x?.ok) { resp.push(x); console.log(c.id, r, x.modelo, JSON.stringify(x.prova), x.guardada ? '(guardada)' : ''); if (!x.guardada) await dorme(Number(process.env.PAUSA || 12)); } else faltou.push(c.id + ':' + r);
  }
  const res = corrigir(gab, resp), modelos = {}; for (const x of resp) modelos[x.modelo] = (modelos[x.modelo] || 0) + 1;
  const reg = { versao, base: gab.base, em: new Date().toISOString(), marcas: Object.values(marcas).map((m) => m.slice(0, 6)).join(''), faltou, modelos, ...res, respostas: resp.map(({ caso, r, modelo, prova: pv, postura, leitura, sem_lastro }) => ({ caso, r, modelo, prova: pv, postura, leitura, sem_lastro })) };
  const ant = fs.existsSync(SAIDA) ? ler(SAIDA) : { historico: [] }, hist = (ant.historico || []).filter((h) => h.marcas !== reg.marcas || h.base !== reg.base);
  const { respostas, casos, ...curto } = reg; fs.writeFileSync(SAIDA, JSON.stringify({ gerado_em: reg.em, atual: reg, historico: [...hist, curto].slice(-40) }, null, 1) + '\n');
  console.log('\nNota', res.nota, 'de 100 ·', res.certas + '/' + res.total, '· não soube', res.nao_soube, '· erradas', res.erradas, '· faltou', faltou.length); console.log(JSON.stringify({ tipo: res.tipo, grupo: res.grupo, lente: res.lente, nivel: res.nivel }, null, 1));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
