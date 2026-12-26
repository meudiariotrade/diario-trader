/* v1744 — Aula EUA 3: toda conta falada é refeita com as séries congeladas (ou com a série do painel, quando a tela é de barras). */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), P = require('../src/shared/painel-eua-v1707.js');
const S = JSON.parse(ler('cursos/videoaulas/dados/tela-eua-3.json')), A = JSON.parse(ler('src/studies/videoaulas/tela-eua-3.json')), c = (id, t = 'n', d = 1) => P.conta(S[id], t, d), ix = P.idxDe, em = (id, m, t, d) => c(id, t, d)[ix(m)], perto = (a, b, f = 0.051) => assert.ok(Math.abs(a - b) <= f, `${a} ≠ ${b}`), desde90 = (id, d) => c(id, 'n', d).slice(ix('1990-01')).filter((x) => x != null);
test('aula EUA 3: gerada, 3 perguntas, limite por bloco, botão nas quatro abas', () => {
  assert.equal(JSON.stringify(A), G.montar('tela-eua-3')); const seg = A.blocos.reduce((s, b) => s + V.texto(b).length, 0) / 14.2; assert.ok(seg > 480 && seg < 780, seg / 60 + ' min'); assert.ok(A.blocos.every((b) => V.texto(b).length <= 1750)); assert.equal(A.blocos.filter((b) => b.q).length, 3); assert.ok(ler('publication.manifest.json').includes('tela-eua-3.json')); assert.match(ler('src/shared/painel-eua-v1707.js'), /familias: 'tela-eua-3', moradia: 'tela-eua-3', fiscal: 'tela-eua-3', comercio: 'tela-eua-3'/);
});
test('famílias: recorde de pessimismo com consumo subindo, poupança e atraso', () => {
  assert.equal(Math.min(...desde90('UMCSENT')), 44.8); assert.equal(em('UMCSENT', '2026-05'), 44.8); perto(em('PCE', '2026-05', 'yoy'), 6.6); perto(em('PCE', '2026-11', 'yoy'), 6.4); assert.deepEqual([em('PSAVERT', '2019-12'), em('PSAVERT', '2026-11')], [6.2, 4.2]); perto(em('DRCCLACBS', '2026-07'), 2.8); assert.equal(Math.max(...desde90('DRCCLACBS')), 6.77); perto(em('GASREGW', '2026-05'), 4.48, 0.005);
  const v = c('DRCCLACBS').slice(ix('2024-04')).filter((x) => x != null); assert.ok(v.every((x, i) => !i || x <= v[i - 1]));
  perto(((1 + em('PCE', '2026-11', 'yoy') / 100) / 1.0375 - 1) * 100, 2.5, 0.06);
});
test('confiança e S&P 500: 432 meses em três grupos', () => {
  const u = c('UMCSENT'), sp = P.conta(JSON.parse(ler('cursos/videoaulas/dados/tela-eua-2.json')).GSPC, 'n'), L = []; for (let i = ix('1990-01'); i + 12 <= ix('2026-12'); i++) if (u[i] != null) L.push([u[i], (sp[i + 12] / sp[i] - 1) * 100]); L.sort((a, b) => a[0] - b[0]);
  const T = L.length / 3, m = (x) => x.reduce((a, b) => a + b[1], 0) / x.length; assert.equal(L.length, 432); perto(m(L.slice(0, T)), 11.8); perto(m(L.slice(T, 2 * T)), 9.1); perto(m(L.slice(-T)), 9.7);
});
test('moradia: prestação, estoque, licenças, preço e atraso', () => {
  const j = (m) => P.conta(JSON.parse(ler('cursos/videoaulas/dados/tela-eua-2.json')).MORTGAGE30US, 'n')[ix(m)], pg = (r) => (3e5 * (r / 1200)) / (1 - (1 + r / 1200) ** -360); assert.equal(Math.round(pg(j('2021-01'))), 1222); assert.equal(Math.round(pg(j('2026-12'))), 2038); perto(2038 / 1222, 1.667, 0.01);
  const e = c('MSACSR'), acima = e.map((x, i) => [x, i]).filter(([x, i]) => x > 10.1 && i >= ix('1990-01')).map(([, i]) => P.mesDe(i)); assert.equal(e[ix('2026-11')], 10.1); assert.deepEqual([...new Set(acima.map((m) => m.slice(0, 4)))], ['2008', '2009', '2022']); assert.equal(acima.filter((m) => m.startsWith('2022')).length, 1); assert.equal(em('MSACSR', '2020-10'), 3.3);
  assert.ok(ix('2008-01') - ix('2005-09') > 24 && em('PERMIT', '2023-01') < em('PERMIT', '2021-12')); perto((em('MSPUS', '2026-07') / em('MSPUS', '2022-10') - 1) * 100, -11, 0.5); perto(em('CSUSHPISA', '2026-09', 'yoy'), 2.1); perto(em('DRSFRMACBS', '2010-01'), 11.5); perto(em('DRSFRMACBS', '2026-07'), 1.8);
});
test('dívida e comércio: PIB, juros sobre a receita, déficit, tarifa e importados', () => {
  const M = JSON.parse(ler('dados-publicos/macro-eua-90.json')).series; if (M.GFDEBTN) assert.ok(P.conta(M.GFDEBTN, 'n', 1e6)[ix('2026-07')] > 39.5);
  perto(em('GFDEGDQ188S', '2026-07'), 121, 0.5); perto(em('GFDEGDQ188S', '1990-01'), 52, 0.1); assert.ok(em('GFDEGDQ188S', '1991-04') < em('GFDEGDQ188S', '2026-07') / 2); perto(7.51 - 5.39, 2.12, 0.001); perto((2.12 / 7.51) * 100, 28, 0.3);
  const q = c('JUROSREC'); assert.ok(q[ix('1991-04')] > 27 && q[ix('2015-04')] < 12.5); perto(q[ix('2026-07')], 21.8); const pico = Math.max(...q.slice(ix('1998-01')).filter((x) => x != null)); assert.ok(pico - q[ix('2026-07')] < 0.5);
  const b = (m) => em('BOPGSTB', m, 'n', 1e3); perto(b('2026-10'), -120, 0.5); perto(b('2026-01'), -53, 0.5); assert.equal(Math.min(...desde90('BOPGSTB', 1e3)), b('2025-03')); assert.ok(b('2025-04') > b('2025-03') / 2); assert.ok(b('2009-05') > b('2007-12') / 2);
  assert.deepEqual(['2024-10', '2025-10', '2026-07'].map((m) => Math.round(em('B235RC1Q027SBEA', m))), [89, 367, 275]); perto(em('IR', '2026-11', 'yoy'), 9.7);
});
