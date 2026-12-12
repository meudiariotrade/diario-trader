'use strict';
// v1501 — Frente H: calendários de pregão de Seul (KRX), Taipé (TWSE), Londres (LSE) e Paris (Euronext),
// conferidos nas fontes oficiais em 12/12/2026 (cobertura dez/2026 a dez/2027).
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const raiz = path.join(__dirname, '..');
require(path.join(raiz, 'src/shared/sessoes-mercado.js'));
require(path.join(raiz, 'src/shared/estado-mercado.js'));
const E = globalThis.DiarioEstadoMercado;
const est = (tk, iso) => E.estado(E.instrumento(tk), Date.parse(iso));

test('grade normal confere com o horário oficial de cada bolsa', () => {
  const grade = { '^KS11': ['Asia/Seoul', [[540, 930]]], '^TWII': ['Asia/Taipei', [[540, 810]]], '^FTSE': ['Europe/London', [[480, 990]]], '^FCHI': ['Europe/Paris', [[540, 1050]]] };
  for (const [tk, [tz, j]] of Object.entries(grade)) {
    const m = E.instrumento(tk);
    assert.equal(m.tz, tz, tk);
    assert.deepEqual(m.janelas, j, tk);
    assert.ok(m.cal, tk + ' tem calendário');
  }
});

test('Seul (KRX): aberto num dia comum, fechado no Natal, no último dia útil do ano, no Seollal e no Chuseok', () => {
  // 14/12/2026 (seg) 11h KST = 02:00Z
  const a = est('^KS11', '2026-12-14T02:00:00Z');
  assert.equal(a.aberto, true);
  assert.equal(a.feriadoVerificado, true);
  assert.equal(est('^KS11', '2026-12-25T02:00:00Z').motivo, 'Feriado em Seul');
  assert.equal(est('^KS11', '2026-12-31T02:00:00Z').motivo, 'Feriado em Seul');
  for (const d of ['2027-02-08', '2027-02-09', '2027-09-14', '2027-09-15', '2027-09-16', '2027-05-03', '2027-07-19', '2027-08-16', '2027-10-04', '2027-10-11', '2027-12-27', '2027-12-31']) {
    assert.equal(est('^KS11', d + 'T02:00:00Z').aberto, false, d);
  }
  // 05/02/2027 (sex) não é feriado na Coreia (o Seollal começa no sábado).
  assert.equal(est('^KS11', '2027-02-05T02:00:00Z').aberto, true);
  assert.equal(est('^KS11', '2027-02-05T02:00:00Z').provisorio, true);
});

test('Seul (KRX): 1º pregão de 2027 abre às 10h e o dia do vestibular vai até 16h30', () => {
  const cedo = est('^KS11', '2027-01-04T00:30:00Z'); // 09h30 KST
  assert.equal(cedo.aberto, false);
  assert.equal(cedo.fase, 'pre');
  assert.equal(cedo.horarioEspecial, true);
  assert.equal(est('^KS11', '2027-01-04T01:30:00Z').aberto, true); // 10h30 KST
  assert.equal(est('^KS11', '2027-11-18T06:45:00Z').aberto, true); // 15h45 KST
  assert.equal(est('^KS11', '2027-11-18T07:45:00Z').fase, 'pos'); // 16h45 KST
});

test('Taipé (TWSE): Natal 2026 fechado, 31/12/2026 aberto, Ano Novo Lunar de 02 a 10/02/2027', () => {
  assert.equal(est('^TWII', '2026-12-25T02:00:00Z').motivo, 'Feriado em Taipé');
  assert.equal(est('^TWII', '2026-12-31T02:00:00Z').aberto, true);
  assert.equal(est('^TWII', '2027-02-01T02:00:00Z').aberto, true);
  for (const d of ['2027-02-02', '2027-02-03', '2027-02-04', '2027-02-05', '2027-02-08', '2027-02-09', '2027-02-10', '2027-03-01', '2027-04-05', '2027-04-06', '2027-04-30', '2027-10-25', '2027-12-24', '2027-12-31']) {
    assert.equal(est('^TWII', d + 'T02:00:00Z').aberto, false, d);
  }
  assert.equal(est('^TWII', '2027-02-11T02:00:00Z').aberto, true);
  // 13h30 é o fechamento: 13h45 CST = 05:45Z
  assert.equal(est('^TWII', '2027-02-11T05:45:00Z').fase, 'pos');
  assert.equal(est('^TWII', '2027-02-11T02:00:00Z').provisorio, false);
});

test('Londres (LSE): meio pregão até 12h30 em 31/12/2027 e feriados bancários de 2027', () => {
  assert.equal(est('^FTSE', '2027-12-31T11:00:00Z').aberto, true);
  const t = est('^FTSE', '2027-12-31T13:00:00Z');
  assert.equal(t.aberto, false);
  assert.equal(t.meiaSessao, true);
  for (const d of ['2027-05-03', '2027-05-31', '2027-08-30', '2027-12-27', '2027-12-28']) {
    assert.equal(est('^FTSE', d + 'T10:00:00Z').motivo, 'Feriado em Londres', d);
  }
  assert.equal(est('^FTSE', '2027-12-29T10:00:00Z').aberto, true);
});

test('Paris (Euronext): Sexta e Segunda da Páscoa fechadas, 1º de maio no sábado, meio pregão em 24/12/2026', () => {
  assert.equal(est('^FCHI', '2027-03-26T10:00:00Z').motivo, 'Feriado em Paris');
  assert.equal(est('^FCHI', '2027-03-29T10:00:00Z').motivo, 'Feriado em Paris');
  assert.equal(est('^FCHI', '2027-04-30T10:00:00Z').aberto, true);
  assert.equal(est('^FCHI', '2026-12-24T12:00:00Z').aberto, true); // 13h CET
  const t = est('^FCHI', '2026-12-24T14:00:00Z'); // 15h CET
  assert.equal(t.aberto, false);
  assert.equal(t.meiaSessao, true);
  assert.equal(est('^FCHI', '2026-12-28T10:00:00Z').aberto, true);
});
