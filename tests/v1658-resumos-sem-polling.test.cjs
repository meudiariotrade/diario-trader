// v1658 — Fase 2 da Academia: resumos de livros (função "resumo") sem polling de 45 s (CLAUDE.md §8.3).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const F = require('./helpers/estudos-fonte-v1658.cjs');

function contexto() {
  const intervalos = [], ouvintes = {}, chamadas = [];
  const alvo = (nome) => ({ addEventListener: (t, f) => (ouvintes[nome + ':' + t] = f), removeEventListener: (t, f) => ouvintes[nome + ':' + t] === f && delete ouvintes[nome + ':' + t] });
  const ctx = { console, Date, Math, Object, JSON, tab: 'estudos', navigator: { onLine: true },
    setInterval: (fn, ms) => { intervalos.push({ fn, ms }); return intervalos.length; }, clearInterval() {},
    document: { hidden: false, querySelectorAll: () => [], ...alvo('document') }, ls: { get: () => null, set() {} } };
  ctx.window = { ...alvo('window') };
  vm.createContext(ctx);
  vm.runInContext(F.declaracoes('src/domains/core/04-analises-e-estudos.js', ['RS_MAX', 'rsTela', 'rsPoll']) + ';var rsLoad=(f)=>__chamadas.push(f);', Object.assign(ctx, { __chamadas: chamadas }));
  try { vm.runInContext(F.declaracoes('src/domains/core/04-analises-e-estudos.js', ['rsAoVoltar']), ctx); } catch { /* versão antiga não tem */ }
  vm.runInContext('globalThis.__RS=RS', ctx);
  return { ctx, intervalos, ouvintes, chamadas };
}

test('com resumo pendente, nenhum temporizador chama a função "resumo"', () => {
  const { ctx, intervalos, chamadas } = contexto();
  ctx.__RS.jobs = { b1: { id: 'r1', status: 'processando' } };
  ctx.rsPoll();
  for (const t of intervalos) t.fn(); // dispara todos os temporizadores criados
  assert.equal(chamadas.length, 0, 'nenhum rsLoad por temporizador');
  assert.ok(intervalos.every((t) => t.ms <= 1000), 'só fica o relógio local de 1 s, que não usa rede');
});

test('a lista atualiza por evento (foco ou internet de volta), no máximo 1 vez a cada 30 s', () => {
  const { ctx, ouvintes, chamadas } = contexto();
  ctx.__RS.jobs = { b1: { id: 'r1', status: 'na_fila' } };
  ctx.rsPoll();
  assert.ok(ouvintes['window:focus'] && ouvintes['window:online']);
  ctx.__RS.loadedAt = 0; ouvintes['window:focus']();
  assert.equal(chamadas.length, 1);
  ctx.__RS.loadedAt = Date.now(); ouvintes['window:online']();
  assert.equal(chamadas.length, 1, 'respeita o intervalo mínimo');
  ctx.__RS.jobs = {}; ctx.rsPoll();
  assert.equal(ouvintes['window:focus'], undefined, 'sem pendentes, os ouvintes saem');
});

test('o código-fonte não tem mais setInterval chamando rsLoad', () => {
  const src = F.declaracoes('src/domains/core/04-analises-e-estudos.js', ['rsPoll']);
  assert.doesNotMatch(src, /setInterval\([^)]*rsLoad/s);
  assert.doesNotMatch(src, /45e3/);
});
