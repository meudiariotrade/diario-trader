'use strict';
/* v1758 — Aula "Ações e tickers": toda conta falada refeita com o retrato congelado e com os pregões da B3. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const A = JSON.parse(le('src/studies/videoaulas/mercado-ativos.json')), D = JSON.parse(le('cursos/videoaulas/dados/mercado-ativos-base.json')), B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos;
const txt = A.blocos.map((b) => V.texto(b)).join('\n'), dito = A.blocos.flatMap((b) => b.f.map((f) => f.d)).join('\n'), tela = JSON.stringify(A), px = (t) => D.precos[t][0], giro = (t) => D.precos[t][1], perto = (a, b, e = 0.051) => assert.ok(Math.abs(a - b) <= e, a + ' ≠ ' + b), fala = (...s) => s.forEach((x) => assert.ok(dito.includes(x), 'a aula não diz: ' + x));
const soma = (t, c, d) => D.proventos[t].filter((x) => x[2] === c && (!d || x[0] === d)).reduce((s, x) => s + x[3], 0), dia = (t, d) => B3[t].find((x) => x[0] === d);
test('30 minutos, 4 perguntas, limite por bloco, publicada, no capítulo certo e sem barra negativa', () => {
  assert.equal(JSON.stringify(A), G.montar('mercado-ativos')); assert.ok(txt.length / 14.2 >= 1800, txt.length / 852 + ' min'); assert.ok(A.blocos.every((b) => V.texto(b).length <= 1750)); assert.equal(A.blocos.filter((b) => b.q).length, 4);
  assert.ok(require('../src/studies/curso-leitor-v1686.js').CURSOS.mercado.caps.includes('mercado-ativos')); assert.ok(le('publication.manifest.json').includes('videoaulas/mercado-ativos.json')); assert.equal(V.AULAS['mercado-ativos'], A.titulo);
  for (const b of A.blocos) for (const { t } of b.f) if (t.k === 'bar') assert.ok(t.i.every((x) => x[1] >= 0), t.t); assert.doesNotMatch(dito, /[+−-]\d+([.,]\d+)?R\b(?!\$)|—/);
});
test('Petrobras, Cemig e Bradesco: provento igual ou 10% maior, preço e rendimento', () => {
  perto(soma('PETR4', '3'), 5.11, 0.005); perto(soma('PETR4', '4'), 5.11, 0.005); perto((px('PETR3') / px('PETR4') - 1) * 100, 12.9); perto(511 / px('PETR3'), 11); perto(511 / px('PETR4'), 12.5);
  perto(soma('CMIG4', '3'), 0.98, 0.005); perto(soma('CMIG4', '4'), 0.98, 0.005); perto(soma('CMIG4', '3') / px('CMIG3') * 100, 5.8); perto(soma('CMIG4', '4') / px('CMIG4') * 100, 9.1); perto((px('CMIG3') / px('CMIG4') - 1) * 100, 57.1);
  const o = soma('BBDC4', '3', '2026-10-13'), p = soma('BBDC4', '4', '2026-10-13'); perto(o * 100, 32.39, 0.006); perto(p * 100, 35.62, 0.006); perto(p / o, 1.1, 0.0001); fala('46 reais e 35', '41 reais e 4', '17,08', '10,87');
});
test('liquidez, valor da empresa e units', () => {
  perto(giro('GGBR4') / giro('GGBR3'), 600, 15); assert.deepEqual([px('GGBR3'), px('GGBR4')], [21.02, 24.74]); assert.deepEqual([D.valor.BBAS3, D.valor.EMBJ3, D.valor.ABEV3], [[14.44, 82.6], [115.47, 83.5], [14.99, 232.1]]); perto(115.47 / 14.44, 8, 0.01); perto(232.1 / 83.5, 2.8);
  perto(px('KLBN3') + 4 * px('KLBN4'), 14.05, 0.001); assert.equal(px('KLBN11'), 14.06); perto(px('TAEE3') + 2 * px('TAEE4'), 38.91, 0.001); assert.equal(px('TAEE11'), 38.96); perto(px('SANB3') + px('SANB4'), 26.83, 0.001); assert.equal(px('SANB11'), 27);
  perto(7 * 38.96, 272.72, 0.001); perto(23 * 12.97, 298.31, 0.001); assert.ok(8 * 38.96 > 300 && 24 * 12.97 > 300); assert.deepEqual([giro('TAEE11'), giro('TAEE4'), giro('TAEE3')], [79.1, 3.3, 1.5]);
  const c = D.classes; assert.equal(c['3'] + c['4'] + c['11'] + 49, c.total); fala('493 códigos', 'são ' + D.novoMercado + ' empresas');
});
test('data ex da Vale e bonificação da Gerdau, no pregão', () => {
  const a = dia('VALE3', '20251211'), b = B3.VALE3[B3.VALE3.indexOf(a) + 1], v = soma('VALE3', '3'); assert.deepEqual([a[4], b[0], b[1], b[4]], [72, '20251212', 67.75, 68.61]); perto(v, 3.58, 0.005); perto(72 - 68.61, 3.39, 0.001); perto(68.61 - (72 - 3.58), 0.19, 0.001);
  const p = dia('GGBR4', '20240417')[4], q = dia('GGBR4', '20240418')[4]; assert.deepEqual([p, q], [22.51, 18.77]); perto((q / p - 1) * 100, -16.6); perto(5 * p, 112.55, 0.001); perto(6 * q, 112.62, 0.001); perto(137 * 0.2, 27.4, 1e-9); perto(0.4 * q, 7.51, 0.005); perto(110 / 6, 18.33, 0.005);
  perto((35.5 / 58.55 - 1) * 100, -39, 0.5);
});
test('BDR e Estados Unidos', () => {
  const u = D.eua; perto(u.AAPL / 20, 17.28, 0.005); perto(17.2835 * 5.6, 96.79, 0.005); perto(0.7 / 20, 0.035, 1e-9); perto(0.035 * 5.6, 0.2, 0.005); perto((u.GOOGL / u.GOOG - 1) * 100, 1.3); perto(u['BRK.B'] * 1500, 881760, 0.01); assert.equal(u['BRK.A'], 882000); perto(50 / u.AAPL, 0.1446, 0.00006);
  fala('345,67', '292,91', '289,20', '587,84', '881.760');
});
test('pronúncia desta aula não mexe nas outras', () => { assert.ok(A.blocos.some((b) => b.f.some((f) => /bê dê érre/.test(f.f || '')))); assert.doesNotMatch(le('scripts/gerar-videoaula.cjs'), /bê dê érre/); });
