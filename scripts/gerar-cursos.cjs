'use strict';
/* v1686 — Monta os cursos: cursos/<id>/*.md + graficos.cjs + provas.md → src/studies/cursos/<id>.json.
 * Uso: node scripts/gerar-cursos.cjs            (gera)   |   --check (só confere se está em dia) */
const fs = require('node:fs'), path = require('node:path'), L = require('../src/studies/curso-leitor-v1686.js');
const RAIZ = path.join(__dirname, '..'), B3 = JSON.parse(fs.readFileSync(path.join(RAIZ, 'dados-publicos/curso-casos-b3.json'), 'utf8')).ativos, PPAG = 400;
const r2 = (v) => Math.round(v * 100) / 100;
function didatico(g) {
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647), k = []; let ant = g.p[0][1];
  g.p.slice(1).forEach(([i1, p1], j) => {
    const [i0, p0] = g.p[j], n = i1 - i0, est = (g.r?.[j] ?? 1) * Math.abs(p1 - p0) / n, lo = Math.min(p0, p1), hi = Math.max(p0, p1), dentro = (v) => Math.max(lo, Math.min(hi, v));
    for (let q = 1; q <= n; q++) {
      const ult = q === n, a = dentro(ant + (q > 1 ? (rnd() - 0.5) * est * 0.5 : 0)), f = ult ? p1 : dentro(p0 + ((p1 - p0) * q) / n + (rnd() - 0.5) * est * 2.4), mx = dentro(Math.max(a, f) + rnd() * est * 0.8), mn = dentro(Math.min(a, f) - rnd() * est * 0.8);
      const favor = Math.sign(f - a) === Math.sign(p1 - p0); k.push(['', a, Math.max(mx, a, f), Math.min(mn, a, f), f, Math.round(100 + (favor ? 60 : 0) * (p1 > p0 ? 1.2 : 0.6) + rnd() * 50)]); ant = f;
    }
  });
  return { k: k.map((x) => x.map((v) => (typeof v === 'number' ? r2(v) : v))), m: (g.m || []).map(([i, ...x]) => [Math.max(0, i - 1), ...x]) };
}
function real(g) {
  const todos = B3[g.b3], c = todos.map((x) => x[4]), i0 = todos.findIndex((x) => x[0] >= g.de), i1 = todos.findLastIndex((x) => x[0] <= g.ate), fatia = todos.slice(i0, i1 + 1), rot = (d) => d.slice(6) + '/' + d.slice(4, 6) + (g.sem ? '/' + d.slice(2, 4) : '');
  let k, onde;
  if (g.sem) { const sem = (d) => { const t = Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6)); return Math.floor((t / 864e5 + 3) / 7); }, m = new Map(); for (const x of fatia) { const w = sem(x[0]), e = m.get(w); if (!e) m.set(w, [rot(x[0]), x[1], x[2], x[3], x[4], x[5]]); else { e[2] = Math.max(e[2], x[2]); e[3] = Math.min(e[3], x[3]); e[4] = x[4]; e[5] += x[5]; } } k = [...m.values()]; const ord = [...m.keys()]; onde = (d) => ord.indexOf(sem(d)); }
  else { k = fatia.map((x) => [rot(x[0]), ...x.slice(1)]); onde = (d) => fatia.findIndex((x) => x[0] === d); }
  const m = (g.m || []).map(([d, ...x]) => { const i = onde(d); if (i < 0) throw new Error(g.t + ': data fora do gráfico ' + d); return [i, ...x]; }), corta = (v) => v.slice(i0, i1 + 1).map((x) => (x === null ? null : r2(x)));
  return { k, m, real: g.b3, mm: g.mm && Object.fromEntries(g.mm.map((n) => [n, corta(L.media(c, n))])), rsi: g.rsi && corta(L.rsi(c)), obv: g.obv && corta(L.obv(todos.map((x) => x))) };
}
function grafico(g) {
  if (g.tipo) { for (const [n, v] of g.s) if (v.length !== g.x.length) throw new Error(g.t + ': série ' + n + ' com ' + v.length + ' valores e ' + g.x.length + ' rótulos'); return { ...g, s: g.s.map(([n, v]) => [n, v.map((q) => (q === null ? null : Math.round(q * 1e4) / 1e4))]) }; }
  const b = g.b3 ? real(g) : didatico(g), c = b.k.map((x) => x[4]);
  if (!g.b3) { if (g.mm) b.mm = Object.fromEntries(g.mm.map((n) => [n, L.media(c, n).map((v) => (v === null ? null : r2(v)))])); if (g.rsi) b.rsi = L.rsi(c).map((v) => (v === null ? null : r2(v))); if (g.obv) b.obv = L.obv(b.k); }
  const o = { t: g.t, n: g.n, z: g.z, ...b }; o.k = o.k.map((x) => x.slice(0, 5)); Object.keys(o).forEach((q) => o[q] === undefined && delete o[q]); return o;
}
function md(txt, usados) {
  const L0 = txt.replace(/\r/g, '').split('\n'), [, id, titulo] = /^# (\S+) \| (.+)$/.exec(L0[0]), cap = { id, titulo, horas: '', pre: '', obj: [], secoes: [] }; let s = null, i = 1;
  const add = (b) => s.b.push(b);
  while (i < L0.length) {
    const l = L0[i];
    if (!l.trim()) { i++; continue; }
    if (l.startsWith('@horas ')) cap.horas = l.slice(7); else if (l.startsWith('@pre ')) cap.pre = l.slice(5); else if (l.startsWith('@obj ')) cap.obj.push(l.slice(5));
    else if (l.startsWith('## ')) cap.secoes.push((s = { t: l.slice(3), b: [] }));
    else if (l.startsWith('### ')) add({ h: l.slice(4) });
    else if (l.startsWith('!graf ')) { const g = l.slice(6).trim(); usados.add(g); add({ g }); }
    else if (l.startsWith('!aviso ')) add({ av: l.slice(7) }); else if (l.startsWith('> ')) add({ av: l.slice(2) });
    else if (l.startsWith('>= ')) { const f = []; while (L0[i]?.startsWith('>= ')) f.push(L0[i++].slice(3)); add({ f }); continue; }
    else if (l.startsWith('= ')) add({ r: l.slice(2) });
    else if (l.startsWith('? ')) { add({ q: l.slice(2), a: L0[++i].replace(/^! /, '') }); }
    else if (l.startsWith('- ')) { const ul = []; while (L0[i]?.startsWith('- ')) ul.push(L0[i++].slice(2)); add({ ul }); continue; }
    else if (/^\d+\. /.test(l)) { const ol = []; while (/^\d+\. /.test(L0[i] || '')) ol.push(L0[i++].replace(/^\d+\. /, '')); add({ ol }); continue; }
    else if (l.startsWith('|')) { const tb = []; while (L0[i]?.startsWith('|')) { if (!/^\|[-| ]+\|$/.test(L0[i])) tb.push(L0[i].slice(1, -1).split('|').map((x) => x.trim())); i++; } add({ tb }); continue; }
    else { const p = [l]; add({ p: p.join(' ') }); }
    i++;
  }
  cap.palavras = txt.split(/\s+/).length; cap.paginas = Math.max(1, Math.round(cap.palavras / PPAG)); return cap;
}
function provas(txt, n) {
  const mods = txt.split(/^## /m).slice(1).filter((x) => x.trim()), total = mods.length - 1;
  return mods.map((m, j) => { const [cab, ...ls] = m.split('\n'), [id, t, sub] = cab.split(' | '), q = []; for (const l of ls) { if (l.startsWith('? ')) q.push({ q: l.slice(2), o: [], c: -1, e: '' }); else if (/^[*-] /.test(l)) { if (l[0] === '*') q.at(-1).c = q.at(-1).o.length; q.at(-1).o.push(l.slice(2)); } else if (l.startsWith('! ')) q.at(-1).e = l.slice(2); } return { id: id.trim(), t: t.trim(), sub: sub.trim(), apos: id.trim() === 'final' ? n : Math.round((n / total) * (j + 1)), q }; });
}
function montar(id) {
  const dir = path.join(RAIZ, 'cursos', id), usados = new Set(), G = require(path.join(dir, 'graficos.cjs')), capitulos = fs.readdirSync(dir).filter((f) => /^\d\d\.md$/.test(f)).sort().map((f) => md(fs.readFileSync(path.join(dir, f), 'utf8'), usados)).map((c, i) => ({ n: i + 1, ...c }));
  for (const g of usados) if (!G[g]) throw new Error('gráfico não existe: ' + g); for (const g of Object.keys(G)) if (!usados.has(g)) throw new Error('gráfico sem uso: ' + g);
  return { versao: 1, id, capitulos, provas: provas(fs.readFileSync(path.join(dir, 'provas.md'), 'utf8'), capitulos.length), graficos: Object.fromEntries([...usados].map((g) => [g, grafico(G[g])])) };
}
module.exports = { montar };
if (require.main === module) for (const id of process.argv.slice(2).filter((x) => x[0] !== '-').concat(process.argv.some((x) => L.CURSOS[x]) ? [] : Object.keys(L.CURSOS))) {
  const out = path.join(RAIZ, 'src/studies/cursos', id + '.json'), j = JSON.stringify(montar(id)); if (process.argv.includes('--check')) { if (fs.readFileSync(out, 'utf8') !== j) { console.error('Curso desatualizado: rode node scripts/gerar-cursos.cjs'); process.exit(1); } continue; }
  fs.writeFileSync(out, j); const c = JSON.parse(j); console.log(id, c.capitulos.length, 'capítulos', c.capitulos.reduce((a, x) => a + x.palavras, 0), 'palavras', Object.keys(c.graficos).length, 'gráficos', (j.length / 1024).toFixed(0) + ' KB', c.provas.map((p) => p.id + ':' + p.q.length + '@' + p.apos).join(' '));
}
