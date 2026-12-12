const { test } = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const mod = () => import(pathToFileURL(path.join(__dirname, '..', 'scripts', 'atualizar-opcoes-b3.mjs')).href);

/* Monta linha de 245 chars; preços em centavos inteiros. */
function linha(o) {
  const d = { tipreg: '01', data: '20261211', bdi: '02', cod: '', merc: '010', nome: 'X', esp: 'ON', pre: [0, 0, 0, 0, 0, 0, 0], neg: 0, qt: 0, vol: 0, exe: 0, ind: '0', ven: '99991231', fat: 1, ...o };
  const n = (v, w) => String(Math.round(v)).padStart(w, '0');
  const s = d.tipreg + d.data + d.bdi + d.cod.padEnd(12) + d.merc + d.nome.padEnd(12) + d.esp.padEnd(10) + '   ' + 'R$  '
    + d.pre.map((p) => n(p, 13)).join('') + n(d.neg, 5) + n(d.qt, 18) + n(d.vol, 18) + n(d.exe, 13) + d.ind + d.ven + n(d.fat, 7) + n(0, 13) + 'BRPETRACNPR6' .padEnd(12) + '000';
  assert.equal(s.length, 245);
  return s;
}
const header = '00COTAHIST.2026BOVESPA 20261211'.padEnd(245);
const trailer = '99COTAHIST.2026BOVESPA 20261211'.padEnd(245);
/* pre = [abe, max, min, med, ult, ofc, ofv] */
const base = [
  header,
  linha({ cod: 'PETR3', esp: 'ON  NM', pre: [0, 0, 0, 0, 3000, 0, 0], vol: 100 }),
  linha({ cod: 'PETR4', esp: 'PN  N2', pre: [0, 0, 0, 0, 3550, 0, 0], vol: 5000 }),
  linha({ cod: 'PETRL350', merc: '070', esp: 'PN  N2', pre: [0, 0, 0, 0, 120, 110, 130], neg: 42, exe: 3500, ven: '20261218' }),
  linha({ cod: 'PETRX300', merc: '080', esp: 'PN  N2', pre: [0, 0, 0, 0, 0, 0, 25], neg: 0, exe: 3000, ven: '20261218' }),
  linha({ cod: 'PETRL200', merc: '070', esp: 'PN  N2', pre: [0, 0, 0, 0, 100, 0, 0], neg: 5, exe: 2000, ven: '20261120' }), /* vencida */
  linha({ cod: 'PETRL400', merc: '070', esp: 'PN  N2', exe: 4000, ven: '20261218' }), /* sem liquidez */
  linha({ cod: 'ZZZZL100', merc: '070', esp: 'ON', pre: [0, 0, 0, 0, 50, 0, 0], neg: 3, exe: 1000, ven: '20261218' }), /* sem à vista */
  trailer,
];

test('lerRegistro: campos, casas decimais e FATCOT', async () => {
  const { lerRegistro } = await mod();
  const r = lerRegistro(base[3]);
  assert.equal(r.codneg, 'PETRL350'); assert.equal(r.tpmerc, '070'); assert.equal(r.data, '2026-12-11');
  assert.equal(r.preexe, 35); assert.equal(r.preult, 1.2); assert.equal(r.preofc, 1.1); assert.equal(r.preofv, 1.3);
  assert.equal(r.totneg, 42); assert.equal(r.datven, '2026-12-18'); assert.equal(r.especi, 'PN  N2');
  const f = lerRegistro(linha({ cod: 'ABCD3', pre: [0, 0, 0, 0, 10000, 0, 0], fat: 100 }));
  assert.equal(f.preult, 1);
  assert.equal(lerRegistro(header).tipreg, '00');
  assert.equal(lerRegistro(trailer).tipreg, '99');
  assert.equal(lerRegistro('curta'), null);
});

test('montarGrades: mapeamento por ESPECI, por volume e filtros', async () => {
  const { lerRegistro, montarGrades } = await mod();
  const g = montarGrades(base.map(lerRegistro));
  assert.equal(g.data, '2026-12-11');
  assert.deepEqual(Object.keys(g.ativos), ['PETR4']); /* ZZZZ descartada; PETR4 tem 2 séries */
  assert.equal(g.ativos.PETR4.spot, 35.5);
  assert.equal(g.ativos.PETR4.series.length, 2); /* vencida e sem liquidez fora */
  /* Opção ON cai no papel ON mesmo com menor volume */
  const on = [header, base[1], base[2],
    linha({ cod: 'PETRA300', merc: '070', esp: 'ON  NM', pre: [0, 0, 0, 0, 10, 0, 0], neg: 1, exe: 3000, ven: '20261218' }),
    linha({ cod: 'PETRM300', merc: '080', esp: 'ON  NM', pre: [0, 0, 0, 0, 10, 0, 0], neg: 1, exe: 3000, ven: '20261218' })];
  assert.deepEqual(Object.keys(montarGrades(on.map(lerRegistro)).ativos), ['PETR3']);
  /* Sem papel de mesma espécie: maior volume */
  const un = [header, base[1], base[2],
    linha({ cod: 'PETRA300', merc: '070', esp: 'UNT', pre: [0, 0, 0, 0, 10, 0, 0], neg: 1, exe: 3000, ven: '20261218' }),
    linha({ cod: 'PETRM300', merc: '080', esp: 'UNT', pre: [0, 0, 0, 0, 10, 0, 0], neg: 1, exe: 3000, ven: '20261218' })];
  assert.deepEqual(Object.keys(montarGrades(un.map(lerRegistro)).ativos), ['PETR4']);
});

test('formato de saída idêntico ao da ponte', async () => {
  const { lerRegistro, montarGrades } = await mod();
  const s = montarGrades(base.map(lerRegistro)).ativos.PETR4.series;
  assert.deepEqual(s[0], { c: 'PETRL350', t: 'C', k: 35, m: '2026-12', v: '2026-12-18', n: 42, b: 1.1, a: 1.3, u: 1.2 });
  assert.deepEqual(s[1], { c: 'PETRX300', t: 'P', k: 30, m: '2026-12', v: '2026-12-18', n: 0, a: 0.25 }); /* sem b/u: omitidos */
});

function montarZip(nome, conteudo, { metodo = 8, descritor = false } = {}) {
  const dados = metodo === 8 ? zlib.deflateRawSync(conteudo) : conteudo;
  const n = Buffer.from(nome);
  const lh = Buffer.alloc(30);
  lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(descritor ? 8 : 0, 6); lh.writeUInt16LE(metodo, 8);
  if (!descritor) { lh.writeUInt32LE(dados.length, 18); lh.writeUInt32LE(conteudo.length, 22); }
  lh.writeUInt16LE(n.length, 26);
  const dd = Buffer.alloc(descritor ? 16 : 0);
  if (descritor) { dd.writeUInt32LE(0x08074b50, 0); dd.writeUInt32LE(dados.length, 8); dd.writeUInt32LE(conteudo.length, 12); }
  const cd = Buffer.alloc(46);
  cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(20, 4); cd.writeUInt16LE(20, 6); cd.writeUInt16LE(descritor ? 8 : 0, 8); cd.writeUInt16LE(metodo, 10);
  cd.writeUInt32LE(dados.length, 20); cd.writeUInt32LE(conteudo.length, 24); cd.writeUInt16LE(n.length, 28); cd.writeUInt32LE(0, 42);
  const off = lh.length + n.length + dados.length + dd.length;
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(1, 8); eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(cd.length + n.length, 12); eocd.writeUInt32LE(off, 16);
  return Buffer.concat([lh, n, dados, dd, cd, n, eocd]);
}

test('lerZip: deflate, stored e data descriptor com tamanhos 0 no local header', async () => {
  const { lerZip } = await mod();
  const txt = Buffer.from(base.join('\r\n'), 'latin1');
  assert.deepEqual(lerZip(montarZip('COTAHIST_D11122026.TXT', txt)), txt);
  assert.deepEqual(lerZip(montarZip('a.txt', txt, { descritor: true })), txt);
  assert.deepEqual(lerZip(montarZip('a.txt', txt, { metodo: 0 })), txt);
  assert.throws(() => lerZip(Buffer.from('<html>erro</html>'.padEnd(40))));
});
