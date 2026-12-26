/* v1743 — Aula EUA 2 (toda conta falada refeita) e voz reserva das aulas. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), P = require('../src/shared/painel-eua-v1707.js');
const S = JSON.parse(ler('cursos/videoaulas/dados/tela-eua-2.json')), A = JSON.parse(ler('src/studies/videoaulas/tela-eua-2.json')), c = (id, t = 'n') => P.conta(S[id], t), ix = P.idxDe, em = (id, m, t) => c(id, t)[ix(m)], perto = (a, b, f = 0.051) => assert.ok(Math.abs(a - b) <= f, `${a} ≠ ${b}`), fala = A.blocos.map((b) => b.f.map((x) => x.d).join(' ')).join(' ');
test('aula EUA 2: gerada, de 8 a 13 minutos, 3 perguntas e na lista do site', () => {
  assert.equal(JSON.stringify(A), G.montar('tela-eua-2')); const seg = A.blocos.reduce((s, b) => s + V.texto(b).length, 0) / 14.2; assert.ok(seg > 480 && seg < 780, seg / 60 + ' min'); assert.ok(A.blocos.every((b) => V.texto(b).length <= 1750)); assert.equal(A.blocos.filter((b) => b.q).length, 3); assert.ok(ler('publication.manifest.json').includes('tela-eua-2.json')); assert.match(ler('src/shared/painel-eua-v1707.js'), /inflacao: 'tela-eua-2', juros: 'tela-eua-2'/);
});
test('inflação: pico, 69 meses acima da meta, núcleo e ritmo de 3 meses', () => {
  const p = c('PCEPI', 'yoy'), d = p.slice(ix('1990-01')).filter((x) => x != null); perto(Math.max(...d), 7.2); assert.equal(Math.max(...d), em('PCEPI', '2022-06', 'yoy')); const m = p.slice(ix('2021-03'), ix('2026-11') + 1); assert.equal(m.length, 69); assert.ok(m.every((x) => x > 2) && p[ix('2021-02')] < 2); assert.match(fala, /69 seguidos/);
  perto(em('PCEPI', '2026-11', 'yoy'), 3.7); perto(em('PCEPI', '2022-03', 'yoy'), 6.9); perto(em('PCEPILFE', '2026-11', 'yoy'), 3.4); perto(em('PCEPILFE', '2026-11', 'a3'), 3.7); perto(em('PCEPILFE', '2026-08', 'a3'), 2.2); perto(em('CPIENGSL', '2022-06', 'yoy'), 41, 0.5); perto(em('CPIENGSL', '2023-06', 'yoy'), -17, 0.5); perto(em('PCEDIF', '2026-11'), 55, 0.5);
});
test('Fed e mercado: cortes de 2024 com juro longo subindo, virada de 2026 e a conta do juro de 10 anos', () => {
  const f = c('FEDTETO'); assert.deepEqual(['2024-08', '2024-12', '2022-02', '2023-07', '2025-12', '2026-08', '2026-09', '2026-12'].map((m) => f[ix(m)]), [5.5, 4.5, 0.25, 5.5, 3.75, 3.75, 4, 4.25]); assert.ok(f.slice(ix('2023-07'), ix('2024-09')).every((x) => x === 5.5) && ix('2024-09') - ix('2023-07') > 12);
  assert.deepEqual(['2024-09', '2024-12', '2026-12'].map((m) => em('DGS10', m)), [3.81, 4.58, 5.02]); perto(em('THREEFYTP10', '2024-09'), 0.19, 0.005); perto(em('THREEFYTP10', '2024-12'), 0.69, 0.005); assert.ok(em('MORTGAGE30US', '2024-12') > em('MORTGAGE30US', '2024-09')); perto(em('MORTGAGE30US', '2026-12'), 7.2);
  const M = JSON.parse(ler('dados-publicos/macro-eua-90.json')).series, x = (k, m) => P.conta(M[k], 'n')[ix(m)]; assert.deepEqual([x('DGS2', '2024-09'), x('DGS2', '2024-12')], [3.66, 4.25]); perto(x('DFII10', '2026-12'), 2.86, 0.15); perto(5.02 - 2.86, 2.16, 0.001);
});
test('juro real, balanço do Fed, condições financeiras e a queda de 2022', () => {
  perto(em('JUROREAL', '2024-06'), 2.6); perto(em('JUROREAL', '2026-11'), 0.5); perto(em('WALCL', '2020-02') / 1e6, 4.2); perto(em('WALCL', '2022-04') / 1e6, 8.9); perto(em('WALCL', '2026-12') / 1e6, 6.7); perto(em('NFCI', '2026-12'), -0.44, 0.005); perto((em('GSPC', '2022-09') / em('GSPC', '2021-12') - 1) * 100, -25, 0.5); assert.ok(!c('USREC').slice(ix('2021-12'), ix('2023-01')).includes(1));
});
test('voz reserva: aula inteira numa voz só, libera a aula e some quando a do Gemini fica completa', async () => {
  const Z = await import('../scripts/vozes-aulas.mjs'), ms = A.blocos.map((b) => V.marca(V.texto(b))), tudo = Object.fromEntries(ms.map((m) => [m, [10, []]])), meia = { [ms[0]]: [9, []] }, i = (v, r) => Z.indiceDe({ x: A }, { x: v }, { x: r }).x;
  let a = i(meia, tudo); assert.ok(a.ok && Object.keys(a.r).length === ms.length && a.prontas === 1); a = i(meia, meia); assert.ok(!a.ok && !a.r); a = i(tudo, tudo); assert.ok(a.ok && !a.r);
  assert.match(ler('scripts/vozes-aulas.mjs'), /pt-BR-AntonioNeural/); assert.match(ler('src/studies/videoaula-v1718.js'), /a\.r \? 'r-' : ''/); assert.match(ler('.github/workflows/vozes-aulas.yml'), /edge-tts/);
});
