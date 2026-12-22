// v1684 — o mapa-múndi do Terminal carrega sem login (sem isso virava uma grade de quadradinhos no iPhone).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const s = fs.readFileSync('src/terminal-pro-v1563.js', 'utf8');
const f = s.slice(s.indexOf('  function topoParaPaths('), s.indexOf('  async function ensureMapaSvg('));
const g = s.slice(s.indexOf('  async function ensureMapaSvg('), s.indexOf('\n  }\n', s.indexOf('  async function ensureMapaSvg(')) + 5);
const topo = { arcs: [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]], objects: { countries: { geometries: [{ type: 'Polygon', id: '076', arcs: [[0]], properties: { name: 'Brazil' } }] } } };
const monta = (busca, worker) => { const state = { cache: {} }, ls = {}; const fn = new Function('state', 'localStorage', 'MAP_CACHE_KEY', 'fetchJson', 'cfTerminal', f + g + ';return ensureMapaSvg')(state, { getItem: (k) => ls[k] ?? null, setItem: (k, v) => { ls[k] = v; } }, 'm', busca, worker); return { fn, state, ls }; };
test('sem cópia salva e sem login: desenha pelo atlas público e guarda no aparelho', async () => {
  const x = monta(async () => topo, async () => null), m = await x.fn();
  assert.equal(m.paises[0].id, '076'); assert.match(m.paises[0].d, /^M[\d.,L]+Z$/); assert.ok(x.ls.m);
});
test('atlas fora: tenta o segundo endereço e depois o Worker', async () => {
  let n = 0; const x = monta(async () => { n++; throw Error('x'); }, async () => ({ paises: [{ id: '840', d: 'M0,0Z' }] }));
  assert.equal((await x.fn()).paises[0].id, '840'); assert.equal(n, 2);
});
test('a política de segurança libera os dois endereços do atlas nas duas páginas', () => {
  for (const p of ['src/index.html', 'src/terminal.html']) { const c = /connect-src[^;]*/.exec(fs.readFileSync(p, 'utf8'))[0]; for (const h of ['cdn.jsdelivr.net', 'unpkg.com']) assert.ok(c.includes('https://' + h + '/npm/world-atlas@2.0.2/') || c.includes('https://' + h + '/world-atlas@2.0.2/'), p + h); }
});
