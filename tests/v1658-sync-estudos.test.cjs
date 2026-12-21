// v1658 — Fase 2 da Academia: sincronização entre aparelhos não pode apagar progresso de estudo.
// Roda a mesclagem REAL do núcleo (mergeIn em src/domains/core/02) com a camada de estudos (src/studies/sync-estudos-v1658.js).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const F = require('./helpers/estudos-fonte-v1658.cjs');
const plano = (x) => JSON.parse(JSON.stringify(x));

function nucleo(local, comCamada = true) {
  const ctx = { console, Date, Math, JSON, Object, Array, String, Number, Set, Map };
  ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
  if (comCamada) vm.runInContext(F.ler('src/studies/sync-estudos-v1658.js'), ctx);
  vm.runInContext('var S;' + F.declaracoes('src/domains/core/02-estado-e-persistencia.js', ['CHAVES_PODADAS_V1418', 'preservaPodadosV1427', 'mergeIn', 'mergeInV1427', 'unionU']), ctx);
  ctx.S = local;
  return ctx;
}
const base = () => ({ trades: [], days: {}, rules: [], books: [], uid: 'u1', ax: { en: { r: { 'som:hello': { n: 1, ok: 1, box: 1, next: '2026-12-20', d: '2026-12-19' } }, xp: { '2026-12-19': 10 }, cfg: { meta: 100, voz: 0, vel: 0.9 }, min: { '2026-12-19': 5 }, duo: { lic: { 'som:0': 1 }, conv: {}, vid: { n: 5, ts: 1 } } } }, cnpi: { r: {}, sims: [], ia: [] } });

function cenario() {
  // Mesmo ponto de partida; o celular (remoto, gravou por último) e o PC (local) estudaram coisas diferentes.
  const pc = base(), cel = base();
  pc.mt = 1000; cel.mt = 2000;
  pc.ax.en.r['som:world'] = { n: 1, ok: 1, box: 1, next: '2026-12-22', d: '2026-12-21' };
  pc.ax.en.r['som:hello'] = { n: 3, ok: 3, box: 3, next: '2026-12-25', d: '2026-12-21' };
  pc.ax.en.xp['2026-12-21'] = 40; pc.ax.en.min['2026-12-21'] = 12; pc.ax.en.duo.lic['som:1'] = 1;
  cel.ax.en.r['dia:breakfast'] = { n: 1, ok: 1, box: 1, next: '2026-12-22', d: '2026-12-21' };
  cel.ax.en.xp['2026-12-21'] = 25; cel.ax.en.min['2026-12-21'] = 4; cel.ax.en.duo.lic['dia:0'] = 1;
  cel.ax.en.cfg.meta = 150;
  pc.ax.estReg = [{ id: 'rA', d: '2026-12-21', min: 30, em: 10 }];
  cel.ax.estReg = [{ id: 'rB', d: '2026-12-21', min: 20, em: 20 }];
  pc.ax.estRev = [{ id: 'rAv0', d: '2026-12-22', feita: 0 }, { id: 'x', d: '2026-12-22', feita: 0 }];
  cel.ax.estRev = [{ id: 'x', d: '2026-12-22', feita: 777 }];
  pc.ax.estFc = { 'hull/h1/0': { cx: 3, p: '2026-12-28', u: 50 } };
  cel.ax.estFc = { 'hull/h1/0': { cx: 1, p: '2026-12-22', u: 40 }, 'mc/m1/0': { cx: 1, p: '2026-12-22', u: 41 } };
  pc.cnpi = { r: { c0: { n: 4, ok: 3, box: 2, d: '2026-12-21' } }, sims: [{ d: 100, ac: 7 }], ia: [] };
  cel.cnpi = { r: { c0: { n: 2, ok: 1, box: 0, d: '2026-12-20' }, c9: { n: 1, ok: 1, box: 1, d: '2026-12-21' } }, sims: [{ d: 200, ac: 9 }], ia: [] };
  return { pc, cel };
}

test('ANTES (comportamento de hoje, sem a camada): o aparelho que gravou por último apaga o progresso do outro', () => {
  const { pc, cel } = cenario(), ctx = nucleo(pc, false);
  ctx.mergeIn(cel);
  const en = ctx.S.ax.en;
  assert.equal(en.r['som:world'], undefined, 'a palavra estudada no PC some');
  assert.equal(en.duo.lic['som:1'], undefined, 'a lição feita no PC some');
  assert.equal(ctx.S.ax.estReg.length, 1, 'um registro de estudo some');
});

test('DEPOIS: palavras, lições, XP e minutos dos dois aparelhos ficam (sem somar em dobro)', () => {
  const { pc, cel } = cenario(), ctx = nucleo(pc);
  ctx.mergeIn(cel);
  const en = plano(ctx.S.ax.en);
  assert.ok(en.r['som:world'] && en.r['dia:breakfast'], 'palavras dos dois lados');
  assert.equal(en.r['som:hello'].n, 3, 'na mesma palavra vence quem respondeu mais vezes');
  assert.equal(en.r['som:hello'].box, 3);
  assert.deepEqual(en.duo.lic, { 'som:0': 1, 'som:1': 1, 'dia:0': 1 });
  assert.equal(en.xp['2026-12-21'], 40, 'XP do dia: o maior, não a soma (os dois partem da mesma base)');
  assert.equal(en.xp['2026-12-19'], 10);
  assert.equal(en.min['2026-12-21'], 12);
  assert.equal(en.cfg.meta, 150, 'ajustes: vale o aparelho que gravou por último');
});

test('DEPOIS: registros de estudo, revisões, cartões e CNPI-T dos dois aparelhos ficam', () => {
  const { pc, cel } = cenario(), ctx = nucleo(pc);
  ctx.mergeIn(cel);
  const ax = plano(ctx.S.ax), cn = plano(ctx.S.cnpi);
  assert.deepEqual(ax.estReg.map((r) => r.id), ['rA', 'rB']);
  assert.deepEqual(ax.estRev.map((r) => r.id + ':' + r.feita).sort(), ['rAv0:0', 'x:777'], 'revisão feita em qualquer aparelho fica feita');
  assert.equal(ax.estFc['hull/h1/0'].cx, 3, 'cartão: vale a resposta mais recente');
  assert.ok(ax.estFc['mc/m1/0']);
  assert.equal(cn.r.c0.n, 4);
  assert.ok(cn.r.c9);
  assert.deepEqual(cn.sims.map((s) => s.d), [200, 100], 'simulados dos dois, do mais novo para o mais antigo');
});

test('mesclar de novo com o mesmo conteúdo não muda nada (idempotente) e chaves fora de estudo seguem a regra antiga', () => {
  const { pc, cel } = cenario(), ctx = nucleo(pc);
  pc.ax.outra = { lado: 'pc' }; cel.ax.outra = { lado: 'cel' };
  ctx.mergeIn(cel);
  const uma = plano(ctx.S);
  ctx.mergeIn(plano(uma));
  const duas = plano(ctx.S);
  delete uma.mt; delete duas.mt;
  assert.deepEqual(duas.ax.en, uma.ax.en);
  assert.deepEqual(duas.ax.estReg, uma.ax.estReg);
  assert.equal(uma.ax.outra.lado, 'cel', 'chave que não é de estudo: continua vencendo quem gravou por último');
});

test('contas diferentes nunca se misturam: a camada recusa juntar dados de outro dono', () => {
  const ctx = nucleo(base());
  const L = { uid: 'u1', ax: { en: { r: { 'a:x': { n: 1 } } } } }, R = { uid: 'u2', ax: { en: { r: { 'b:y': { n: 9 } } } } };
  const S = { uid: 'u1', ax: { en: { r: { 'b:y': { n: 9 } } } } };
  ctx.DiarioSyncEstudos.aplicar(S, L, R);
  assert.deepEqual(Object.keys(S.ax.en.r), ['b:y'], 'com uid diferente nada é misturado');
  assert.match(F.ler('src/domains/core/02-estado-e-persistencia.js'), /antigo\.uid && novo\.uid && antigo\.uid !== novo\.uid\) return novo/, 'guarda antiga de conta continua');
});
