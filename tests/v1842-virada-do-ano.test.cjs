'use strict';
// v1842: em 1º de janeiro as rotinas da CVM passaram a procurar o arquivo de 2027, que não existia: os 12 meses pararam e o histórico perdeu um ano.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), A = require('../scripts/ano-cvm.cjs'), ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const jan = new Date('2027-01-02T12:00:00Z');
test('ano corrente da CVM: sem arquivo ou com poucas companhias, vale o anterior', async () => {
  assert.equal(await A.anoCorrenteCvm(async () => { throw Error('CVM Range HTTP 404 itr_cia_aberta_2027.zip'); }, jan), 2026);
  assert.equal(await A.anoCorrenteCvm(async () => 12, jan), 2026); assert.equal(await A.anoCorrenteCvm(async () => 400, new Date('2027-06-01')), 2027);
  await assert.rejects(A.anoCorrenteCvm(async () => { throw Error('CVM Range HTTP 503'); }, jan), /503/, 'site fora do ar não vira troca de ano');
});
test('histórico: 10 anos por companhia, e o mais velho só sai quando o novo chega', () => {
  const a = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [2016 + i, {}])); assert.deepEqual(Object.keys(A.ultimosAnos(a)).length, 10); assert.equal(Object.keys(A.ultimosAnos({ ...a, 2026: {} }))[0], '2017');
  assert.equal(A.exercicioCheio([...Array(200).fill(['2024', '2025']), ...Array(10).fill(['2025', '2026'])]), 2025);
});
test('as rotinas da CVM usam a regra, e o arquivo público tem a maioria com 10 anos', () => {
  for (const f of ['cvm-12m', 'cvm-official-batch', 'cvm-historico']) assert.match(ler('scripts/' + f + '.cjs'), /ano-cvm\.cjs/, f);
  const e = Object.values(JSON.parse(ler('dados-publicos/cvm-historico.json')).empresas), n = e.filter((x) => Object.keys(x.a).length === 10).length; assert.ok(n > 250, 'com 10 anos: ' + n); assert.ok(e.every((x) => Object.keys(x.a).length <= 10));
});
