'use strict';
/* 23/12/2026: a API do BIS caiu (503) e o robô gravou o mapa sem juros por cima do arquivo bom. */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), zlib = require('node:zlib');
const G = import('../scripts/atualizar-macro-global.mjs');
const csv = 'FREQ,REF_AREA,UNIT_MEASURE,TITLE,2025-12,2026-10,2026-10-01,2026-11\nM,BR,771,"nota, com vírgula\ne linha",9,4.6,1,4.8\nM,BR,628,x,1,2,3,4\nA,BR,771,x,5,5,5,5\nM,US,771,"a ""b""",,3,,\n';
test('pacote completo do BIS: só mensal, da unidade e do período pedidos', async () => {
  const { leBisLargo } = await G; assert.deepEqual(leBisLargo(csv, '2026-01', '771'), { BR: [['2026-10', 4.6], ['2026-11', 4.8]], US: [['2026-10', 3]] });
  assert.deepEqual(leBisLargo('<html>503</html>', '2026-01'), {});
});
test('ZIP com um arquivo', async () => {
  const { abreZip } = await G, d = zlib.deflateRawSync(Buffer.from(csv)), n = Buffer.from('a.csv'), l = Buffer.alloc(30), c = Buffer.alloc(46), e = Buffer.alloc(22);
  l.writeUInt32LE(0x04034b50); l.writeUInt16LE(n.length, 26); c.writeUInt32LE(0x02014b50); c.writeUInt16LE(8, 10); c.writeUInt32LE(d.length, 20); c.writeUInt16LE(n.length, 28); e.writeUInt32LE(0x06054b50); e.writeUInt32LE(l.length + n.length + d.length, 16);
  assert.equal(abreZip(Buffer.concat([l, n, d, c, n, e])), csv); assert.throws(() => abreZip(Buffer.from('<html>503</html> resposta de erro')), /ZIP/);
});
test('BIS todo fora: fica o último arquivo bom, e série velha demais sai do cálculo', async () => {
  const { doArquivoAnterior, montarMacroGlobal } = await G, serie = [['2026-10', 15], ['2026-11', 13.75]];
  const v = doArquivoAnterior({ paises: { '076': { juros: { v: 13.75, serie }, infl: { v: 4.8, ant: 4.6, per: '2026-11', fonte: 'BIS' } }, XM: { juros: { serie: [['2026-11', 2]] } }, 124: { infl: { v: 2, per: '2025', fonte: 'FMI (anual)' } } } });
  assert.deepEqual(v.juros, { BR: serie, XM: [['2026-11', 2]] }); assert.equal(v.infl.CA, undefined);
  const br = montarMacroGlobal(v, new Date('2026-12-28')).paises['076']; assert.equal(br.juros.v, 13.75); assert.equal(br.infl.v, 4.8); assert.ok(br.ciclo && br.juroReal);
  assert.equal(montarMacroGlobal(v, new Date('2027-06-28')).paises['076'].juros.antigo, true); assert.deepEqual(doArquivoAnterior(null), { juros: {}, infl: {} });
});
test('o robô não grava mapa sem juros', () => assert.match(fs.readFileSync('scripts/atualizar-macro-global.mjs', 'utf8'), /nj < 10[\s\S]*arquivo anterior mantido/));
