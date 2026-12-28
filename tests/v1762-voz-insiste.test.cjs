'use strict';
// v1762: uma recusa da voz reserva não joga mais a aula inteira fora, e a metade pronta continua na rodada seguinte.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const V = require('../src/studies/videoaula-v1718.js'), M = () => import(pathToFileURL(path.join(__dirname, '../scripts/vozes-aulas.mjs')).href);
const A = { t: { blocos: [{ f: [{ d: 'Primeira parte.', t: {} }] }, { f: [{ d: 'Segunda parte.', t: {} }] }] } }, [a, b] = A.t.blocos.map((x) => V.marca(V.texto(x)));
test('tenta de novo antes de desistir', async () => { const { insiste } = await M(); let n = 0; assert.equal(await insiste(async () => { if (++n < 3) throw Error('recusada'); return 'ok'; }, [1, 1, 1]), 'ok'); assert.equal(n, 3); await assert.rejects(insiste(async () => { throw Error('fora do ar'); }, [1, 1]), /fora do ar/); });
test('aula pela metade fica guardada, mas não é liberada', async () => {
  const { indiceDe } = await M(), meia = indiceDe(A, {}, { t: { [a]: [1, []] } }).t; assert.equal(meia.ok, false); assert.equal(meia.r, undefined); assert.deepEqual(Object.keys(meia.rp), [a]);
  const cheia = indiceDe(A, {}, { t: { [a]: [1, []], [b]: [1, []] } }).t; assert.equal(cheia.ok, true); assert.equal(cheia.rp, undefined); assert.equal(Object.keys(cheia.r).length, 2);
  const g = indiceDe(A, { t: { [a]: [1, []], [b]: [1, []] } }, { t: { [a]: [1, []] } }).t; assert.equal(g.ok, true); assert.equal(g.r, undefined); assert.equal(g.rp, undefined);
});
