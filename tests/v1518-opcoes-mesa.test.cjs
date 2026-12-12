// v1518: mesa de opções — marcação pelo prêmio real, calculadora de rolagem e IV × realizada.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const M = require('../src/operations/opcoes-mesa-v1518.js');
const perto = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);

const grade = {
  ativo: 'PETR4', spot: 36,
  series: [
    { c: 'PETRL350', t: 'C', k: 35, m: '2026-12', v: '2026-12-18', b: 1.40, a: 1.50, u: 1.47, n: 120 },
    { c: 'PETRX340', t: 'P', k: 34, m: '2026-12', v: '2026-12-18', u: 0.30, n: 40 },
    { c: 'PETRA370', t: 'C', k: 37, m: '2027-01', v: '2027-01-15', f: 0.85 },
    { c: 'PETRM360', t: 'P', k: 36, m: '2027-01', b: 0.90, a: 0.80 }, // book invertido → último/fechamento
  ],
};

test('prêmio: meio do book, senão último, senão fechamento; book invertido é ignorado', () => {
  perto(M.premioSerie(grade.series[0]).p, 1.45);
  assert.equal(M.premioSerie(grade.series[0]).base, 'meio do book');
  assert.equal(M.premioSerie(grade.series[1]).base, 'último negócio');
  assert.equal(M.premioSerie(grade.series[2]).base, 'fechamento');
  assert.equal(M.premioSerie(grade.series[3]), null);
  assert.equal(M.premioSerie(null), null);
});

test('série: casa tipo, strike e vencimento (dia; sem dia, mês)', () => {
  assert.equal(M.acharSerie(grade, { tp: 'C', k: 35, venc: '2026-12-18' }).c, 'PETRL350');
  assert.equal(M.acharSerie(grade, { tp: 'C', k: 35.004, venc: '2026-12-18' }).c, 'PETRL350');
  assert.equal(M.acharSerie(grade, { tp: 'P', k: 35, venc: '2026-12-18' }), null);
  assert.equal(M.acharSerie(grade, { tp: 'P', k: 36, venc: '2027-01-15' }).c, 'PETRM360');
  assert.equal(M.acharSerie(grade, { tp: 'A', k: 0, venc: '' }), null);
});

test('marcação: resultado = Σ lado × q × (atual − entrada), com ação pelo spot', () => {
  const pernas = [
    { tp: 'C', lado: 'V', k: 35, venc: '2026-12-18', pr: 2.00, q: 100 }, // vendeu a 2,00, recompra a 1,45 → +55
    { tp: 'A', lado: 'C', k: 0, pr: 34, q: 100 },                       // ação 34 → 36 → +200
  ];
  const m = M.marcar(pernas, grade);
  assert.equal(m.completo, true);
  perto(m.pl, 255);
  assert.equal(m.pernas[0].codigo, 'PETRL350');
  assert.equal(m.pernas[0].base, 'meio do book');
});

test('marcação incompleta não inventa total', () => {
  const m = M.marcar([{ tp: 'C', lado: 'C', k: 35, venc: '2026-12-18', pr: 1, q: 100 }, { tp: 'C', lado: 'C', k: 99, venc: '2026-12-18', pr: 1, q: 100 }], grade);
  assert.equal(m.completo, false);
  assert.equal(m.pl, null);
  perto(m.plParcial, 45);
  assert.equal(m.achadas, 1);
});

test('rolagem de put vendida: caixa líquido, resultado realizado, break-even acumulado e preço efetivo', () => {
  const r = M.simularRolagem({
    atual: { tp: 'P', lado: 'V', k: 34, venc: '2026-12-18', pr: 1.00, agora: 1.60, q: 100 },
    nova: { tp: 'P', k: 33, venc: '2027-01-15', pr: 1.20, q: 100 },
    spot: 33.5, r: Math.log(1.15), hoje: '2026-12-12',
  });
  perto(r.caixaZerar, -160); perto(r.caixaAbrir, 120); perto(r.caixaLiquido, -40);
  perto(r.realizado, -60);
  perto(r.premioAcumulado, 0.60);          // 1,20 − 0,60 de prejuízo por opção
  perto(r.breakeven, 31.80); perto(r.breakevenAcumulado, 32.40);
  perto(r.precoEfetivoExercicio, 32.40);
  perto(r.ganhoMax, 120); perto(r.perdaMax, 3180);
  assert.equal(r.diasNova, 34);
  assert.ok(r.avisos.some((a) => /a débito/.test(a)));
  assert.ok(r.gregasAntes && r.gregasDepois, 'gregas calculadas pela IV implícita dos prêmios');
  assert.ok(r.gregasAntes.d > 0, 'put vendida tem delta positivo');
});

test('rolagem de call comprada: crédito ao vender a atual reduz o custo da nova', () => {
  const r = M.simularRolagem({
    atual: { tp: 'C', lado: 'C', k: 35, venc: '2026-12-18', pr: 1.00, agora: 1.50, q: 200 },
    nova: { tp: 'C', k: 37, venc: '2027-01-15', pr: 0.80, q: 200 },
    spot: 36, r: Math.log(1.15), hoje: '2026-12-12',
  });
  perto(r.caixaLiquido, 300 - 160); perto(r.realizado, 100);
  perto(r.premioAcumulado, 0.30); perto(r.breakevenAcumulado, 37.30);
  assert.equal(r.ganhoIlimitado, true); perto(r.perdaMax, 160);
  assert.equal(r.precoEfetivoExercicio, null);
});

test('rolagem: avisos de troca de tipo, vencimento anterior, mesma série, nova ITM e quantidade', () => {
  const r = M.simularRolagem({
    atual: { tp: 'C', lado: 'V', k: 35, venc: '2027-01-15', pr: 1, agora: 1, q: 100 },
    nova: { tp: 'P', k: 40, venc: '2026-12-18', pr: 4, q: 200 },
    spot: 36, hoje: '2026-12-12',
  });
  const t = r.avisos.join(' | ');
  assert.match(t, /Troca de call para put/); assert.match(t, /anterior ao atual/);
  assert.match(t, /dentro do dinheiro/); assert.match(t, /de 100 para 200/);
  assert.match(M.simularRolagem({ atual: { tp: 'C', lado: 'V', k: 35, venc: '2027-01-15', pr: 1, agora: 1, q: 1 }, nova: { tp: 'C', k: 35, venc: '2027-01-15', pr: 1, q: 1 }, spot: 30, hoje: '2026-12-12' }).avisos.join(), /não é rolagem/);
});

test('rolagem: entradas inválidas viram mensagem, nunca número inventado', () => {
  assert.ok(M.simularRolagem({ atual: { tp: 'A' }, nova: {} }).erro);
  assert.ok(M.simularRolagem({ atual: { tp: 'C', lado: 'V', k: 35, venc: '2026-12-18', pr: 1, q: 100 }, nova: { tp: 'C', k: 36, venc: '2027-01-15', pr: 1, q: 100 } }).erro);
  assert.ok(M.simularRolagem({ atual: { tp: 'C', lado: 'V', k: 35, venc: '2026-12-18', pr: 1, agora: 1, q: 0 }, nova: { tp: 'C', k: 36, venc: '2027-01-15', pr: 1, q: 100 } }).erro);
});

test('Black-Scholes e IV conferem com o motor OPM do app (mesmos números)', () => {
  const src = fs.readFileSync(path.join(__dirname, '../src/domains/core/09-operacoes-e-estudos.js'), 'utf8');
  const ini = src.indexOf('const OPM = {'), fim = src.indexOf('  opR = () =>', ini);
  const OPM = new Function(src.slice(ini, fim).replace(/,\s*$/, '') + '; return OPM;')();
  for (const [S, K, T, r, v, tp] of [[36, 35, 0.1, 0.14, 0.35, 'C'], [36, 38, 0.3, 0.14, 0.5, 'P'], [10, 12, 0.02, 0.1, 0.8, 'C']]) {
    perto(M.bs(S, K, T, r, v, tp), OPM.bs(S, K, T, r, v, tp), 1e-12);
    const a = M.gregas(S, K, T, r, v, tp), b = OPM.gregas(S, K, T, r, v, tp);
    for (const g of ['d', 'g', 'th', 've']) perto(a[g], b[g], 1e-12);
    const p = OPM.bs(S, K, T, r, v, tp);
    perto(M.iv(p, S, K, T, r, tp), v, 1e-6);
  }
});

test('IV × realizada: cortes 1,2× e 0,85× (os mesmos da Grade), com número e amostra no texto', () => {
  const l = { hv: 0.25, pct: 0.8, n: 232 };
  const c = M.leituraIV(0.40, l, { tp: 'P', lado: 'V' });
  assert.equal(c.nivel, 'cara'); perto(c.razao, 1.6);
  assert.match(c.txt, /Put vendida com IV cara: IV 40% = 1,60× a volatilidade realizada de 20 pregões \(25%\)/);
  assert.match(c.txt, /percentil 80 de 232 janelas/);
  assert.equal(M.leituraIV(0.20, l, { tp: 'C', lado: 'C' }).nivel, 'barata');
  const n = M.leituraIV(0.27, l, { tp: 'C', lado: 'C' });
  assert.equal(n.nivel, 'neutra'); assert.equal(n.txt, null);
  assert.equal(M.leituraIV(null, l), null); assert.equal(M.leituraIV(0.3, null), null);
  assert.doesNotMatch(M.leituraIV(0.5, { hv: 0.25, pct: null, n: 30 }).txt, /percentil/);
});
