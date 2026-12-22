'use strict';
/* v1686 — curso completo de Análise técnica: conteúdo, contas dos exemplos, casos reais e provas. */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const L = require('../src/studies/curso-leitor-v1686.js'), G = require('../scripts/gerar-cursos.cjs'), C = JSON.parse(fs.readFileSync('src/studies/cursos/tecnica.json', 'utf8')), A = require('../src/studies/academia-mercado.js');
// O arquivo da B3 cresce com o tempo; o curso cita só 2024 e 2025.
const B3 = Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync('dados-publicos/curso-casos-b3.json', 'utf8')).ativos).map(([t, v]) => [t, v.filter((x) => x[0] < '20260101')])), dia = (t, d) => B3[t].find((x) => x[0] === d), perto = (a, b, t = 0.011) => assert.ok(Math.abs(a - b) <= t, a + ' ≠ ' + b), txt = JSON.stringify(C);

test('o arquivo publicado é o que sai do texto-fonte', () => { assert.equal(JSON.stringify(G.montar('tecnica')), JSON.stringify(C)); });
test('um capítulo por aula da trilha, na mesma ordem, e mais de 50 páginas', () => {
  assert.deepEqual(C.capitulos.map((c) => c.id), A.trilhas.find((t) => t.id === 'tecnica').aulas.map((a) => a.id));
  assert.ok(C.capitulos.reduce((s, c) => s + c.palavras, 0) >= 20000);
  for (const c of C.capitulos) { const b = c.secoes.flatMap((s) => s.b), n = (k) => b.filter((x) => x[k]).length; assert.ok(n('g') >= 2, c.id + ' gráficos'); assert.ok(n('h') >= 3, c.id + ' exemplos'); assert.equal(n('h'), n('r'), c.id + ' todo exemplo tem resposta'); assert.ok(n('q') >= 6, c.id + ' exercícios'); assert.ok(b.filter((x) => x.q).every((x) => x.a && x.a.length > 3)); assert.ok(c.secoes.some((s) => s.t === 'Fontes')); }
});
test('sem notação em R para resultado', () => { assert.doesNotMatch(txt, /[+−-]?\d+([.,]\d+)?R\b(?!\$)/); });
test('casos reais conferem com o pregão da B3', () => {
  const B = (d) => dia('BOVA11', d); assert.equal(B('20240617')[3], 115.23); assert.equal(B('20250114')[3], 115.26); assert.equal(B('20240828')[2], 133.78); assert.equal(B('20250327')[2], 130.59); assert.equal(B('20250409')[3], 120.06); assert.equal(B('20250424')[4], 131.38); assert.equal(B('20250704')[2], 138.45); assert.equal(B('20250728')[3], 128.7); assert.equal(B('20250829')[4], 138.5); assert.equal(B('20251205')[2], 161.74);
  const V = (d) => dia('VALE3', d); assert.equal(V('20250113')[3], 50.87); assert.equal(V('20250409')[3], 48.77); assert.equal(V('20250409')[4], 51.85); assert.equal(V('20250410')[1], 52.1);
  const P = (d) => dia('PETR4', d); assert.equal(P('20240307')[4], 40.39); assert.equal(P('20240308')[4], 36.12); assert.equal(P('20240308')[1], 35.9);
  const toca = (p, de) => B3.BOVA11.find((x) => x[0] > de && x[2] >= p)[0]; assert.equal(toca(129.53, '20250409'), '20250423'); assert.equal(toca(135.39, '20250409'), '20250513'); assert.equal(toca(144.86, '20250409'), '20251027'); assert.equal(toca(147.09, '20250728'), '20251103'); assert.ok(toca(158.46, '20250728').startsWith('202512'));
  const i = (d) => B3.BOVA11.findIndex((x) => x[0] === d); assert.equal(i('20250704') - i('20250409'), 58); assert.equal(i('20250728') - i('20250704'), 16);
});
// v1691: bonificação não é queda. Preço antes da data ex dividido pelo fator, volume multiplicado (GGBR4 1 para 5; ITUB4 10% e 3%).
const BONUS = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
const ajusta = (t, v) => v.map((x) => { const f = (BONUS[t] || []).reduce((a, [d, k]) => (x[0] < d ? a * k : a), 1); return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f, x[5] * f]; });
test('estatísticas citadas no curso refeitas a partir dos pregões', () => {
  let n = 0, volta = 0, falha = 0, alta = 0, ob = 0, obA = 0, os = 0, osA = 0, ops = [], hv = [0, 0, 0];
  for (const v of Object.entries(B3).map(([t, x]) => ajusta(t, x))) {
    const c = v.map((x) => x[4]), m = L.media(c, 20), r = L.rsi(c); let ult = -99, pos = null;
    for (let i = 40; i < v.length - 20; i++) { const h = Math.max(...v.slice(i - 40, i).map((x) => x[2])); if (c[i] > h && i - ult > 20) { ult = i; n++; const q = v.slice(i + 1, i + 21), f = c.slice(i + 1, i + 6).some((x) => x < h), s = c[i + 20] > c[i], vol = v[i][5] / (v.slice(i - 20, i).reduce((a, x) => a + x[5], 0) / 20) >= 1.5; if (q.some((x) => x[3] <= h)) volta++; if (f) falha++; if (s) alta++; if (vol) { hv[0]++; hv[1] += f; hv[2] += s; } } }
    for (let i = 20; i < v.length - 10; i++) { if (r[i - 1] && r[i] > 70 && r[i - 1] <= 70) { ob++; obA += c[i + 10] > c[i]; } if (r[i - 1] && r[i] < 30 && r[i - 1] >= 30) { os++; osA += c[i + 10] > c[i]; } }
    for (let i = 20; i < c.length; i++) { if (pos === null && c[i] > m[i] && c[i - 1] <= m[i - 1]) pos = c[i]; else if (pos !== null && c[i] < m[i]) { ops.push(c[i] / pos - 1); pos = null; } }
  }
  assert.deepEqual([n, volta, falha, alta], [39, 34, 23, 23]); assert.deepEqual(hv, [18, 10, 8]); assert.deepEqual([ob, obA, os, osA], [54, 31, 26, 16]);
  const g = ops.filter((x) => x > 0), p = ops.filter((x) => x <= 0), med = (a) => a.reduce((x, y) => x + y, 0) / a.length * 100; assert.deepEqual([ops.length, g.length], [157, 45]); perto(med(g), 4.5, 0.06); perto(med(p), -1.7, 0.06); perto(med(ops), 0.10, 0.01);
});
test('contas dos exemplos', () => {
  perto(130.59 - 15.33 * 0.382, 124.73); perto(130.59 - 15.33 * 0.618, 121.12); perto(120.06 + 15.33 * 1.618, 144.86); perto(128.7 + 18.39, 147.09); perto(100 - 100 / (1 + (0.4 * 13 / 14) / ((0.2 * 13 + 0.3) / 14)), 64.2, 0.05);
  for (const [d, a, b] of [[0.382, 1.62, 3.24], [0.5, 1, 2.24], [0.618, 0.62, 1.62], [0.786, 0.27, 1.06]]) { perto((1 - d) / d, a); perto((1.618 - d) / d, b); }
  const w = B3.WEGE3, r = L.rsi(w.map((x) => x[4])), i = w.findIndex((x) => x[0] === '20240620'); assert.ok(r.slice(i, i + 25).every((x) => x > 70) && r[i - 1] <= 70 && r[i + 25] <= 70); assert.equal(w[i + 24][0], '20240724');
});
test('provas: uma resposta certa por questão, correção e nota mínima de 70%', () => {
  assert.deepEqual(C.provas.map((p) => [p.id, p.apos]), [['m1', 3], ['m2', 6], ['m3', 9], ['m4', 12], ['final', 12]]);
  for (const p of C.provas) for (const q of p.q) { assert.equal(q.o.length, 4, q.q); assert.ok(q.c >= 0 && q.c < 4, q.q); assert.ok(q.e); assert.equal(new Set(q.o).size, 4); }
  const p = C.provas[0], certo = p.q.map((q) => q.c); assert.equal(L.corrigir(p, certo).nota, 100); assert.equal(L.corrigir(p, certo.map((c, i) => (i < 4 ? c : -1))).passou, false); assert.equal(L.corrigir(p, certo.map((c, i) => (i < 5 ? c : -1))).passou, true);
});
test('todo gráfico desenha sem número inválido e diz se é real ou didático', () => { for (const [k, g] of Object.entries(C.graficos)) { const s = L.svg(g); assert.doesNotMatch(s, /NaN|undefined|Infinity/, k); assert.match(s, g.real ? /Pregões reais/ : /Desenho didático/); } });
test('leve: o curso não entra no pacote principal e há PDF', () => {
  assert.doesNotMatch(fs.readFileSync('src/service-worker.js', 'utf8'), /cursos\/tecnica\.json/); assert.ok(!fs.readFileSync('nucleo-v560.js', 'utf8').includes('Quase todo erro de quem opera gráfico')); assert.ok(fs.statSync('src/studies/cursos/analise-tecnica.pdf').size > 3e5);
});

test('demonstração: o arquivo do curso (do próprio app) abre e o resto dos dados continua bloqueado', { timeout: 90000 }, async () => {
  const { withApp } = require('./helpers/app.cjs');
  await withApp(async (browser, base) => {
    const p = await browser.newPage({ serviceWorkers: 'block' });
    await p.goto(base + '/?demo=1');
    await p.waitForFunction(() => window.DIARIO_PRONTO === true);
    const r = await p.evaluate(async () => [
      (await DiarioCursos.carregar('tecnica')).capitulos.length,
      await fetch('./dados-publicos/curso-casos-b3.json').then(() => 'abriu', () => 'bloqueado'),
    ]);
    assert.deepEqual(r, [12, 'bloqueado']);
  });
});

test('publicação: o texto e o PDF de cada curso vão para o site', () => {
  const m = JSON.parse(fs.readFileSync('publication.manifest.json', 'utf8')).dynamic;
  for (const c of Object.values(L.CURSOS)) for (const f of [c.arq, c.pdf].map((x) => x.replace('./', ''))) { assert.ok(m[f], f + ' fora da publicação'); assert.ok(fs.existsSync(f)); }
});
