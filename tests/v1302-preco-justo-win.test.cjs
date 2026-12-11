const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.join(__dirname, '..');
require('../src/shared/sessoes-mercado.js');
const S = globalThis.DiarioSessoes;
const P = require('../src/shared/preco-justo-v1302.js');

test('v1302: dias úteis no calendário nacional batem com a curva de DI (24/12 e 31/12 contam)', () => {
  // DI1F27 (vence 04/01/2027) mostrava du = 18 a partir de segunda 07/12/2026
  assert.equal(P.duEntre('2026-12-07', '2027-01-04', S), 18);
  assert.equal(P.diaUtil('2026-12-24', S), true, '24/12: sem pregão, mas dia útil para juros');
  assert.equal(P.pregaoB3('2026-12-24', S), false);
  assert.equal(P.diaUtil('2026-12-25', S), false);
  assert.equal(P.diaUtil('2026-12-05', S), false, 'sábado');
  assert.equal(P.duEntre('2026-12-07', '2026-12-16', S), 7);
});

test('v1302: vencimento do WIN é a quarta mais próxima do dia 15 dos meses pares', () => {
  assert.deepEqual(P.contratoVigente('2026-12-06', S), { codigo: 'WINZ26', letra: 'Z', vencimento: '2026-12-16' });
  assert.equal(P.contratoVigente('2026-12-16', S).codigo, 'WINZ26', 'no dia do vencimento ainda é o vigente');
  assert.deepEqual(P.contratoVigente('2026-12-17', S), { codigo: 'WING27', letra: 'G', vencimento: '2027-02-17' });
  assert.equal(P.contratoVigente('2027-01-20', S).codigo, 'WING27');
  assert.equal(P.vencimentoNoMes(2027, 4, S), '2027-04-14');
  assert.equal(P.vencimentoNoMes(2027, 6, S), '2027-06-16');
  assert.equal(P.vencimentoNoMes(2027, 10, S), '2027-10-13');
});

test('v1302: taxa DI interpolada em juros compostos e extrapolada pelos vértices das pontas', () => {
  const curva = [{ cod: 'DI1F27', du: 18, taxa: 13.664 }, { cod: 'DI1J27', du: 78, taxa: 13.716 }, { cod: 'X', du: 0, taxa: 99 }];
  assert.deepEqual(P.taxaDI(curva, 7), { taxa: 13.664, metodo: 'primeiro vértice', vertices: ['DI1F27'] });
  assert.equal(P.taxaDI(curva, 500).metodo, 'último vértice');
  const m = P.taxaDI(curva, 40);
  assert.equal(m.metodo, 'interpolação exponencial');
  assert.deepEqual(m.vertices, ['DI1F27', 'DI1J27']);
  // fator no ponto interpolado fica entre os dos vértices na proporção dos dias úteis (flat forward)
  const f = (t, du) => Math.pow(1 + t / 100, du / 252);
  const esperado = f(13.664, 18) * Math.pow(f(13.716, 78) / f(13.664, 18), 22 / 60);
  assert.ok(Math.abs(f(m.taxa, 40) - esperado) < 1e-12);
  assert.ok(m.taxa > 13.664 && m.taxa < 13.716);
  assert.equal(P.taxaDI([], 10), null);
});

test('v1302: justo = à vista × (1+DI)^(du/252) e comparação com o contrato', () => {
  const r = P.calcular({ spot: 170000, taxa: 13.664, du: 7, futuro: 171000 });
  assert.ok(Math.abs(r.justo - 170000 * Math.pow(1.13664, 7 / 252)) < 1e-9);
  assert.ok(Math.abs(r.carrego - (r.justo - 170000)) < 1e-9);
  assert.ok(Math.abs(r.difJusto - (171000 - r.justo)) < 1e-9);
  assert.equal(r.basis, 1000);
  assert.ok(Math.abs(Math.pow(1 + r.taxaImplicita / 100, 7 / 252) - 171000 / 170000) < 1e-12);
  // sem preço do contrato: só o justo
  const s = P.calcular({ spot: 170000, taxa: 13.664, du: 7 });
  assert.equal(s.futuro, undefined);
  assert.equal(P.calcular({ spot: 0, taxa: 13, du: 7 }), null);
  assert.equal(P.arred5(170891.39), 170890);
  assert.equal(P.arred5(170893), 170895);
});

test('v1302: ficha do WIN/IND ganha a seção, o mapa das mesas abre a ficha e o script é carregado', () => {
  const ficha = fs.readFileSync(path.join(raiz, 'src/shared/ficha-ativo.js'), 'utf8');
  assert.match(ficha, /key==='WIN'\|\|key==='IND'\?sec\('justo','Preço justo \(cash and carry\)'/);
  assert.match(ficha, /async function justoFut\(sig\)/);
  assert.match(ficha, /DiarioPublico\.get\('\/v1\/juros'/);
  assert.match(ficha, /IB\.nivelIbov\(sig\)/);
  assert.match(fs.readFileSync(path.join(raiz, 'src/shared/indices-b3-v1301.js'), 'utf8'), /nivelIbov, (contribuicaoIbov, )?selecionado/);
  for (const f of ['src/index.html', 'src/service-worker.js']) assert.match(fs.readFileSync(path.join(raiz, f), 'utf8'), /src\/shared\/preco-justo-v1302\.js/);
  const M = require('../src/shared/mesas-v1300.js');
  assert.equal(M.buscar('preco justo')[0].id, 'fut-justo');
  const abertas = [];
  M.abrir('fut-justo', { DiarioRotas: { navigate() {} }, DiarioFicha: { abrir: (t) => abertas.push(t) }, document: { querySelector: () => null } });
  assert.deepEqual(abertas, ['WIN']);
});
