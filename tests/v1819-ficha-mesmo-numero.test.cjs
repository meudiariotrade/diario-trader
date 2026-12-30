'use strict';
/* v1819: o Sobre da ficha usa a mesma quantidade de ações (ITR) e o mesmo free float (FRE) da Auditoria & Perfil da aba. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ROOT = path.join(__dirname, '..');
function carregar() {
  const w = {};
  w.window = w;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'src/analysis/ficha-empresa-v1817.js'), 'utf8'), { window: w, globalThis: w, console });
  return w.DiarioFichaEmpresa;
}
test('v1819: sem capital social do FRE, ações e free float vêm do mesmo dado da Auditoria', () => {
  const FE = carregar();
  const L = FE.campos('PETR4', { cad: {}, extra: { ff: 61.2, acoes: 12888732761, acoesData: '2026-09-30' } });
  const a = L.find((x) => x.id === 'acoes'), f = L.find((x) => x.id === 'ff');
  assert.equal(a.v, '12,89 bi');
  assert.match(a.fonte, /ITR set\/26/);
  assert.equal(f.v, '61,2%');
  assert.match(f.fonte, /Formulário de Referência/);
});
test('v1819: com o FRE completo, o FRE continua mandando', () => {
  const FE = carregar();
  const L = FE.campos('PETR4', { cad: { acoes: { t: 13044496930 }, ff: 63.5 }, extra: { ff: 61.2, acoes: 12888732761 } });
  assert.equal(L.find((x) => x.id === 'ff').v, '63,5%');
  assert.match(L.find((x) => x.id === 'acoes').fonte, /capital social/);
});
test('v1819: sem nenhuma fonte, continua "Conferir"', () => {
  const FE = carregar();
  const L = FE.campos('PETR4', { cad: {} });
  assert.equal(L.find((x) => x.id === 'acoes').v, null);
  assert.equal(L.find((x) => x.id === 'ff').v, null);
});
test('v1819: a ficha passa o dado da Auditoria para o Sobre', () => {
  const s = fs.readFileSync(path.join(ROOT, 'src/analysis/ficha-completa-v1754.js'), 'utf8');
  assert.match(s, /extra: extraFicha1819\(tk\)/);
  assert.match(s, /DiarioFichasExtras/);
});
