#!/usr/bin/env node
/* v1695 — Agenda de proventos: o que a B3 já confirmou (data com e pagamento) e a data com PROJETADA pelo histórico.
 * Projeção: mês em que a empresa teve data com em pelo menos 3 dos últimos 4 anos (ou em todos, se só houver 3). Nunca vira "confirmado". */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { baixarVarios } from './yahoo-mensal.mjs';
const SAIDA = path.resolve(process.env.PROVENTOS_SAIDA || 'dados-publicos/proventos-b3.json');
const CLASSE = { ON: '3', PN: '4', PNA: '5', PNB: '6', PNC: '7', PND: '8', UNT: '11', UNIT: '11' }, classe = (c) => CLASSE[String(c || '').toUpperCase()] || String(c || '');
/** Dia útil anterior: a fonte de histórico marca o dia "ex"; a data com é o pregão de antes. */
export function dataComDoEx(ex) { const d = new Date(ex + 'T12:00:00Z'); do d.setUTCDate(d.getUTCDate() - 1); while ([0, 6].includes(d.getUTCDay())); return d.toISOString().slice(0, 10); }
export function confirmados(fichas, hoje) {
  const out = []; for (const [tk, c] of Object.entries(fichas.tickers || {})) { const e = fichas.empresas?.[c], cl = tk.slice(4); for (const p of e?.prov || []) { if (classe(p.cl) !== cl || !((p.com || '') >= hoje || (p.pag || '') >= hoje)) continue; out.push({ tk, tipo: p.tipo, com: p.com || null, pag: p.pag || null, v: p.v }); } }
  const m = new Map(); for (const x of out) { const k = [x.tk, x.tipo, x.com, x.pag].join('|'), a = m.get(k); if (a) a.v = +(a.v + x.v).toFixed(6); else m.set(k, { ...x }); } return [...m.values()].sort((a, b) => (a.pag || a.com || '9').localeCompare(b.pag || b.com || '9') || a.tk.localeCompare(b.tk));
}
export function projetar(div, hoje, { meses = 6 } = {}) {
  const A = +hoje.slice(0, 4), M = +hoje.slice(5, 7), out = [], ini = div[0]?.[0]; if (!ini) return out;
  for (let k = 0; k <= meses; k++) { const alvo = new Date(Date.UTC(A, M - 1 + k, 1)), a = alvo.getUTCFullYear(), m = alvo.getUTCMonth() + 1, dias = [], vs = []; let anos = 0;
    for (let y = a - 1; y >= a - 4; y--) { const mes = `${y}-${String(m).padStart(2, '0')}`; if (mes < ini.slice(0, 7)) break; anos++; const l = div.map(([d, v]) => [dataComDoEx(d), v]).filter(([d]) => d.startsWith(mes)); if (l.length) { dias.push(+l.at(-1)[0].slice(8)); vs.push(l.reduce((s, x) => s + x[1], 0)); } }
    if (anos < 3 || dias.length < 3) continue; const ord = [...dias].sort((x, y) => x - y), med = ord[Math.floor(ord.length / 2)], de = `${a}-${String(m).padStart(2, '0')}-${String(ord[0]).padStart(2, '0')}`, ate = `${a}-${String(m).padStart(2, '0')}-${String(ord.at(-1)).padStart(2, '0')}`; if (ate < hoje) continue;
    out.push({ mes: de.slice(0, 7), de, ate, dia: med, anos: dias.length, de_anos: anos, ult: +vs[0].toFixed(6) }); }
  return out;
}
export function montar(fichas, hist, hoje) {
  const conf = confirmados(fichas, hoje), proj = []; for (const [tk, x] of Object.entries(hist)) for (const p of projetar(x.div || [], hoje)) if (!conf.some((c) => c.tk === tk && (c.com || '').startsWith(p.mes))) proj.push({ tk, ...p });
  return { versao: 1695, gerado_em: new Date().toISOString(), hoje, confirmados: conf, projetados: proj.sort((a, b) => a.de.localeCompare(b.de) || a.tk.localeCompare(b.tk)), fontes: ['B3 Empresas Listadas (confirmados), ficha de ' + String(fichas.gerado_em).slice(0, 10), 'Yahoo Finance (histórico de proventos, só para a projeção)'] };
}
async function main() {
  const fichas = JSON.parse(fs.readFileSync('dados-publicos/fichas-completas-br.json', 'utf8')), hoje = new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10); let liq = null; try { const h = JSON.parse(fs.readFileSync('dados-publicos/cvm-historico.json', 'utf8')); liq = Object.keys(h.tickers); } catch { /* só as fichas */ }
  const tks = [...new Set([...Object.keys(fichas.tickers), ...(liq || [])])], { dados, sem } = await baixarVarios(tks, { anos: 6 }); if (Object.keys(dados).length < 100) { console.warn('AVISO: histórico insuficiente; arquivo anterior mantido.'); process.exitCode = 1; return; }
  /* Sem negócio relevante no último mês fechado não entra na projeção. */
  for (const [t, x] of Object.entries(dados)) { const b = x.b.at(-2) || x.b.at(-1); if (!(b.y * b.v / 21 >= 5e5)) delete dados[t]; }
  const out = montar(fichas, dados, hoje); fs.mkdirSync(path.dirname(SAIDA), { recursive: true }); fs.writeFileSync(SAIDA, JSON.stringify(out) + '\n'); console.log(`[proventos] ${out.confirmados.length} confirmados, ${out.projetados.length} projetados de ${new Set(out.projetados.map((x) => x.tk)).size} ações; ${sem.length} sem histórico`); console.log('[proventos] projetados:', JSON.stringify(out.projetados.slice(0, 25))); console.log('[proventos] PETR4:', JSON.stringify([out.confirmados.filter((x) => x.tk === 'PETR4'), out.projetados.filter((x) => x.tk === 'PETR4')]));
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error('Falha nos proventos:', e); process.exitCode = 1; });
