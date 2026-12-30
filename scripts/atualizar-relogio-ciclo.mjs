#!/usr/bin/env node
/* v1707 — Relógio do ciclo dos EUA e do Brasil (dados-publicos/relogio-ciclo.json). Contas em src/market/relogio-ciclo-v1707.js.
 * EUA: NFCI do Fed de Chicago contra as últimas 52 semanas; lucro de 12 meses do S&P 500 (Shiller, via DataHub); S&P 500 diário (Yahoo).
 * Brasil: índice próprio com pesos iguais (juro prefixado de 1 ano, dólar, queda da bolsa, oscilação da bolsa e NFCI), cada um contra os seus 5 anos
 * anteriores, e o índice contra os últimos 12 meses; lucro pela CVM (relogio-lucro-br.json); Ibovespa diário (Yahoo).
 * Fonte que falhar: o país fica como estava no arquivo. */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { csv, shiller, yahooDiario, SHILLER } from './atualizar-macro-eua.mjs';
const R = createRequire(import.meta.url)('../src/market/relogio-ciclo-v1707.js');
const OUT = path.resolve('dados-publicos/relogio-ciclo.json');
const r2 = (v, c = 2) => (Number.isFinite(v) ? Number(v.toFixed(c)) : undefined);
const fimMes = (pts) => { const m = new Map(); for (const [d, v] of pts) m.set(d.slice(0, 7), v); return m; };
const media = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const mesTxt = (m) => MES[+m.slice(5, 7) - 1] + '/' + m.slice(2, 4);
const ATRASO = 3;

function fecha(pontos, diario, extra) {
  const pts = pontos.map((p) => { const s = R.seguinte(diario, p.m); return { ...p, ...(s || {}) }; });
  return { ...extra, teste: arred(R.porFase(pts)), parecidos: R.parecidos(pts).map(({ m, x, y, r, q }) => ({ m, x: r2(x), y: r2(y), r: r2(r), q: r2(q) })), pontos: pts.map((p) => ({ m: p.m, x: r2(p.x), y: r2(p.y), r: r2(p.r), q: r2(p.q) })) };
}
const arred = (t) => { for (const a of [...Object.values(t.fases), t.todos]) { a.r = r2(a.r); a.q = r2(a.q); } return t; };

export function eua({ nfci, lpa, sp }, de = '1990-01') {
  const z = new Map(), L = fimMes(lpa); for (let i = 51; i < nfci.length; i++) z.set(nfci[i][0].slice(0, 7), R.folga(nfci.slice(i - 51, i + 1).map((x) => x[1])));
  const pontos = []; let ate = '';
  for (const [m, x] of [...z].sort()) { if (m < de) continue; const k = R.soma(m, -ATRASO), a = L.get(k), b = L.get(R.soma(k, -12)); if (!(a > 0 && b > 0) || x == null) continue; pontos.push({ m, x, y: (a / b - 1) * 100 }); ate = k; }
  const jan = nfci.slice(-52).map((x) => x[1]);
  return fecha(pontos, sp, { nivel: r2(jan[51]), vira: r2(media(jan.slice(0, 51))), lucroAte: mesTxt(ate), metodo: 'Condições: índice do Fed de Chicago (NFCI) contra as últimas 52 semanas, em desvios. Lucro: lucro contábil por ação do S&P 500 em 12 meses (Shiller), com 3 meses de atraso, como se sabia na época. A escala do lucro vai de −60% a +60%.' });
}

export function condicoesBR({ juro, dolar, nfci, ibov }) {
  const J = fimMes(juro), U = fimMes(dolar), N = fimMes(nfci), I = new Map(); ibov.forEach(([d], i) => I.set(d.slice(0, 7), i));
  const meses = [...I.keys()].filter((m) => m >= '1995-06').sort(), c = { juro: new Map(), dolar: new Map(), queda: new Map(), oscila: new Map(), fora: new Map() };
  for (const m of meses) {
    const i = I.get(m), jan = ibov.slice(Math.max(0, i - 251), i + 1).map((x) => x[1]), ret = []; for (let k = i - 59; k <= i; k++) ret.push(Math.log(ibov[k][1] / ibov[k - 1][1]));
    const us = Array.from({ length: 12 }, (_, k) => U.get(R.soma(m, -k))), mr = media(ret);
    if (J.has(m)) c.juro.set(m, J.get(m)); if (us.every(Number.isFinite)) c.dolar.set(m, us[0] / media(us)); if (N.has(m)) c.fora.set(m, N.get(m));
    c.queda.set(m, 1 - ibov[i][1] / Math.max(...jan)); c.oscila.set(m, Math.sqrt(media(ret.map((v) => (v - mr) ** 2))));
  }
  const ind = new Map();
  for (const m of meses) {
    const zs = Object.values(c).map((s) => { if (!s.has(m)) return null; const v = []; for (let k = 0; k < 60; k++) { const x = s.get(R.soma(m, -k)); if (x != null) v.push(x); } if (v.length < 36) return null; const a = media(v), dp = Math.sqrt(media(v.map((x) => (x - a) ** 2))); return Math.max(-3, Math.min(3, (s.get(m) - a) / dp)); });
    if (zs.every((x) => x != null)) ind.set(m, media(zs));
  }
  return ind;
}
export function brasil({ juro, dolar, nfci, ibov, lucro }, de = '2012-01') {
  const ind = condicoesBR({ juro, dolar, nfci, ibov }), T = new Map(lucro.map((x) => [x.t.slice(0, 7), x])), pontos = []; let ult = null;
  for (const m of [...ind.keys()].sort()) {
    if (m < de) continue; let k = R.soma(m, -ATRASO); while (+k.slice(5) % 3) k = R.soma(k, -1); const t = T.get(k), jan = Array.from({ length: 12 }, (_, q) => ind.get(R.soma(m, q - 11))), x = R.folga(jan.map((v) => v ?? NaN));
    if (!t || !(t.antes > 0) || x == null) continue; pontos.push({ m, x, y: (t.agora / t.antes - 1) * 100 }); ult = { t, jan };
  }
  const { t, jan } = ult;
  return fecha(pontos, ibov, { nivel: r2(jan[11]), vira: r2(media(jan.slice(0, 11))), lucroAte: mesTxt(t.t), empresas: t.n, sobem: t.sobem, semPV: t.semAntes > 0 ? r2((t.semAgora / t.semAntes - 1) * 100) : undefined, metodo: `Condições: juro prefixado de 1 ano, dólar, queda e oscilação da bolsa e o índice do Fed de Chicago, com pesos iguais; cada um contra os seus 5 anos e o conjunto contra os últimos 12 meses. Lucro: ${t.n} empresas da B3 com balanço na CVM, as mesmas nos dois períodos, com 3 meses de atraso.` });
}

const pega = async (u, tipo) => { let e; for (let k = 0; k < 3; k++) { try { const r = await fetch(u, { headers: { 'User-Agent': 'DiarioTrader/1820', Accept: tipo === 'json' ? 'application/json' : '*/*' }, signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r[tipo || 'text'](); } catch (x) { e = x; await new Promise((s) => setTimeout(s, 2000 * (k + 1))); } } throw new Error(u.slice(0, 80) + ': ' + e.message); };
export function sgsUrl(id, y, hoje = new Date().getUTCFullYear()) { const fim = Math.min(y + 8, hoje); return `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${id}/dados?formato=json&dataInicial=01/01/${y}&dataFinal=31/12/${fim}`; }
async function sgs(id, de) { const o = [], hoje = new Date().getUTCFullYear(); for (let y = de; y <= hoje; y += 9) { const j = await pega(sgsUrl(id, y, hoje), 'json'); if (Array.isArray(j)) for (const x of j) { const [d, m, a] = String(x.data || '').split('/'); if (a && m && d) o.push([`${a}-${m}-${d}`, +x.valor]); } await new Promise((s) => setTimeout(s, 800)); } if (!o.length) throw new Error('SGS ' + id + ' sem dados'); return o; }
async function main() {
  const ant = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {}, out = { ...ant }, erros = {};
  const nfci = csv(await pega('https://fred.stlouisfed.org/graph/fredgraph.csv?id=NFCI&cosd=1988-01-01'));
  const guarda = (k, v) => { if (ant[k] && v.pontos.length < ant[k].pontos.length) throw new Error('veio menor que o guardado'); out[k] = v; };
  try { guarda('eua', eua({ nfci, lpa: shiller(await pega(SHILLER)), sp: await yahooDiario('^GSPC') })); } catch (e) { erros.eua = e.message; }
  try {
    const ip = (await pega("http://www.ipeadata.gov.br/api/odata4/ValoresSerie(SERCODIGO='ANBIMA366_TJTLN1366')", 'json')).value.filter((x) => x.VALVALOR > 0).map((x) => [x.VALDATA.slice(0, 10), x.VALVALOR]);
    const lucro = JSON.parse(fs.readFileSync(path.resolve('dados-publicos/relogio-lucro-br.json'), 'utf8')).trimestres;
    guarda('br', brasil({ juro: ip, dolar: await sgs(1, 1994), nfci, ibov: await yahooDiario('^BVSP'), lucro }));
  } catch (e) { erros.br = e.message; }
  if (erros.eua && erros.br) throw new Error(JSON.stringify(erros));
  Object.assign(out, { versao: 1707, gerado_em: new Date().toISOString(), erros }); fs.writeFileSync(OUT, JSON.stringify(out) + '\n');
  for (const k of ['eua', 'br']) if (out[k]) console.log(k, out[k].pontos.at(-1), JSON.stringify(out[k].teste)); console.log('erros', erros);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error('[relogio]', e); process.exit(1); });
