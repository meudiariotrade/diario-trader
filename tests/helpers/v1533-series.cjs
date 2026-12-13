'use strict';
// v1533: séries sintéticas determinísticas (sem rede) para reproduzir as divergências da auditoria PRIO3 e provar que a correção não é específica dela.
const crypto = require('node:crypto');
function lcg(seed) { let s = seed; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; }
/* Diária [t(s),o,h,l,c,v], só dias úteis, terminando em `fim` (AAAA-MM-DD). */
function diaria({ n = 420, seed = 7, fim = '2026-12-11', p0 = 30, ruido = 0.03, ciclo = 22, deriva = 0.0006 } = {}) {
  const r = lcg(seed), ts = [];
  let t = Date.parse(fim + 'T00:00:00Z');
  while (ts.length < n) { const d = new Date(t).getUTCDay(); if (d !== 0 && d !== 6) ts.unshift(t); t -= 864e5; }
  const out = []; let p = p0;
  for (let i = 0; i < n; i++) {
    const o = p, c = Math.max(5, o * (1 + Math.sin(i / ciclo) * 0.012 + deriva + (r() - 0.5) * ruido));
    out.push([ts[i] / 1000, +o.toFixed(2), +(Math.max(o, c) * (1 + r() * 0.012)).toFixed(2), +(Math.min(o, c) * (1 - r() * 0.012)).toFixed(2), +c.toFixed(2), Math.round(2e6 * (0.6 + r()))]);
    p = c;
  }
  return out;
}
/* Barras de 60 minutos de pregão (10 barras por dia útil, 13:00-22:00 UTC), terminando no último dia útil <= fim. */
function hora({ dias = 90, seed = 11, fim = '2026-12-11', p0 = 100 } = {}) {
  const r = lcg(seed), ds = []; let t = Date.parse(fim + 'T00:00:00Z');
  while (ds.length < dias) { const d = new Date(t).getUTCDay(); if (d !== 0 && d !== 6) ds.unshift(t); t -= 864e5; }
  const out = []; let p = p0, i = 0;
  for (const d of ds) for (let h = 0; h < 10; h++, i++) {
    const o = p, c = Math.max(5, o * (1 + Math.sin(i / 40) * 0.004 + 0.0001 + (r() - 0.5) * 0.01));
    out.push([(d + (13 + h) * 3600e3) / 1000, +o.toFixed(2), +(Math.max(o, c) * (1 + r() * 0.004)).toFixed(2), +(Math.min(o, c) * (1 - r() * 0.004)).toFixed(2), +c.toFixed(2), Math.round(1e5 * (0.6 + r()))]);
    p = c;
  }
  return out;
}
/* Semanal a partir da diária (segunda a sexta; só semanas completas). */
function semanal(rows) {
  const m = new Map();
  for (const [t, o, h, l, c, v] of rows) {
    const d = new Date(t * 1000), chave = new Date(t * 1000 - ((d.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10), p = m.get(chave);
    if (!p) m.set(chave, { t: Date.parse(chave + 'T00:00:00Z') / 1000, o, h, l, c, v, n: 1 }); else { p.h = Math.max(p.h, h); p.l = Math.min(p.l, l); p.c = c; p.v += v; p.n++; }
  }
  return [...m.values()].filter((x) => x.n === 5).map((x) => [x.t, x.o, x.h, x.l, x.c, x.v]);
}
const SERIES = {
  'BR-diaria-PRIO3like': () => diaria({ n: 420, seed: 7, p0: 30 }),
  'BR-diaria-queda': () => diaria({ n: 450, seed: 21, p0: 60, deriva: -0.0009, ruido: 0.025 }),
  'EUA-diaria-AAPLlike': () => diaria({ n: 480, seed: 41, p0: 150, ruido: 0.03, ciclo: 26 }),
  'semanal': () => semanal(diaria({ n: 1200, seed: 5, p0: 40, ciclo: 17 })),
  'hora-60m': () => hora({ dias: 90, seed: 11, p0: 100 })
};
function canon(x, strip) {
  if (Array.isArray(x)) return x.map((v) => canon(v, strip));
  if (x && typeof x === 'object') return Object.fromEntries(Object.keys(x).sort().filter((k) => !strip.has(k)).map((k) => [k, canon(x[k], strip)]));
  if (typeof x === 'number') return Number.isFinite(x) ? x : String(x);
  return x;
}
const sha = (x, strip) => crypto.createHash('sha256').update(JSON.stringify(canon(x, strip || new Set()))).digest('hex').slice(0, 24);
const STRIP_ENG = new Set(['atr14Regra', 'atr14Wilder', 'atr14Metodos', 'metodos', 'trendDow', 'trendMetodo']);
const ajusta = (s) => JSON.parse(JSON.stringify(s).replace(/Diário \(Dow \+ médias do Técnico\):/g, 'Diário:'));
module.exports = { diaria, hora, semanal, SERIES, canon, sha, STRIP_ENG, ajusta, lcg };
