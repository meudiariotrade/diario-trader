// v1658 — Fase 2 da Academia: rede de proteção do Inglês (dados, ids, ordem das lições, progresso, XP e ofensiva).
// Usa o código real de src/domains/core e o ingles.js real. Se um destes testes falhar, o progresso salvo dos alunos pode se perder.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const vm = require('node:vm');
const F = require('./helpers/estudos-fonte-v1658.cjs');
const sha = (l) => crypto.createHash('sha256').update(l.join('\n')).digest('hex');

test('ingles.js + tema opc: 13 temas, 339 itens, pronúncias e dicionário intactos', () => {
  const { ctx } = F.contextoIngles(), d = ctx.window.EN_DATA;
  assert.deepEqual(JSON.parse(JSON.stringify(d.temas.map((t) => t[0]))), ['som', 'ser', 'verb', 'perg', 'dia', 'trab', 'merc', 'ord', 'eco', 'emp', 'not', 'frs', 'opc']);
  assert.equal(d.itens.length, 339);
  assert.ok(d.itens.every((i) => i.length === 5 && i.every((c) => typeof c === 'string' && c.length)), 'cada item tem tema, en, pt, exemplo e tradução');
  assert.equal(Object.keys(d.pr).length, 314);
  assert.equal(Object.keys(d.dic).length, 223);
  assert.deepEqual([...Object.keys(d.dica)].sort(), ['perg', 'ser', 'som', 'verb']);
});

test('ids dos itens (tema:en) são únicos e na mesma ordem de hoje — o progresso salvo depende disso', () => {
  const { ctx } = F.contextoIngles(), ids = ctx.enTodos().map((x) => x.id);
  assert.equal(new Set(ids).size, 339);
  assert.ok(ids.every((id) => /^[a-z]+:[^A-Z]+$/.test(id)));
  assert.equal(sha(ids), '7b8637c6a68ec65fcb1c9ae3707b9fb9974912a97f9f0aa6914af89d50ede70d', 'a lista ordenada de ids mudou');
});

test('trilha: 13 unidades e 62 lições com as mesmas palavras em cada lição (chave tema:índice)', () => {
  const { ctx } = F.contextoIngles(), u = ctx.duoUnid();
  assert.equal(ctx.DUO_TAM, 6);
  assert.equal(u.length, 13);
  assert.equal(u.reduce((s, x) => s + x.lic.length, 0), 62);
  const mapa = u.flatMap((x) => x.lic.map((l) => x.k + ':' + l.j + '=' + l.ws.map((w) => w.id).join(',')));
  assert.equal(sha(mapa), '366be496352f75bda6fedbb1c762e151439729976e3e14311a9884788f7835cc', 'a composição das lições mudou');
});

test('progresso salvo continua sendo lido: lições feitas, palavras vistas e aprendidas', () => {
  const S = { ax: { en: { r: { 'som:hello': { n: 3, ok: 3, box: 3, next: '2026-12-25', d: '2026-12-21' } }, xp: {}, cfg: { meta: 100, voz: 0, vel: 0.9 }, duo: { lic: { 'som:0': 1, 'som:1': 2 }, conv: {}, vid: { n: 5, ts: 0 } } } } };
  const { ctx } = F.contextoIngles({ S });
  const som = ctx.duoUnid().find((x) => x.k === 'som');
  assert.equal(som.lic[0].feita, true);
  assert.equal(som.lic[1].feita, true);
  assert.equal(som.lic[2].aberta, true, 'a lição seguinte abre');
  const p = ctx.enProg('som');
  assert.equal(p.tot, 14);
  assert.ok(p.vis >= 0 && p.apr <= p.vis);
});

test('revisão espaçada: acerto sobe a caixa (0→1→2→4→8 dias), erro volta para hoje', () => {
  const { ctx, hoje } = F.contextoIngles(), it = ctx.enTodos()[0];
  ctx.enRegistra(it, true); assert.deepEqual(JSON.parse(JSON.stringify(ctx.enS().r[it.id])), { n: 1, ok: 1, box: 1, next: '2026-12-22', d: '2026-12-21' });
  ctx.enRegistra(it, true); assert.equal(ctx.enS().r[it.id].next, '2026-12-23');
  ctx.enRegistra(it, true); assert.equal(ctx.enS().r[it.id].next, '2026-12-25');
  hoje.v = '2026-12-25';
  assert.ok(ctx.enDevidas().some((x) => x.id === it.id), 'aparece nas revisões do dia');
  ctx.enRegistra(it, false); assert.deepEqual([ctx.enS().r[it.id].box, ctx.enS().r[it.id].next, ctx.enS().r[it.id].ok], [0, '2026-12-25', 3]);
});

test('XP, ofensiva (≥10 XP por dia) e nível (500 XP)', () => {
  const { ctx, hoje } = F.contextoIngles();
  for (const d of ['2026-12-19', '2026-12-20', '2026-12-21']) { hoje.v = d; ctx.enXp(10); }
  assert.equal(ctx.enSeq(), 3);
  hoje.v = '2026-12-21'; ctx.enXp(480);
  const n = ctx.enNivel();
  assert.equal(n.n, 2);
  assert.equal(ctx.enTotal(), 510);
});

test('fim de lição conta os minutos de estudo uma única vez (lição comum e Números)', () => {
  const { ctx } = F.contextoIngles();
  vm.runInContext(F.declaracoes('src/domains/core/13-diagnostico-e-relatorios.js', ['enProxima']) + ';var enRepintarLicao=()=>{},enAutoFala=()=>{};function duoGanhaVida(){}', ctx);
  vm.runInContext(F.declaracoes('src/domains/core/14-estudos-e-geracao.js', ['enMin']), ctx);
  for (const b of F.embrulhos('src/domains/core/14-estudos-e-geracao.js', 'enProxima')) vm.runInContext(b, ctx);
  for (const b of F.embrulhos('src/domains/core/17-fontes-e-balancos.js', 'enProxima')) vm.runInContext(b, ctx);
  const inicio = Date.now() - 6 * 60_000; // 6 minutos de lição
  ctx.EN.run = { modo: 'lic', Q: [{}], i: 0, res: [{ ok: true }], xp: 0, ini: inicio, tema: 'som' };
  ctx.enProxima();
  assert.equal(ctx.enS().min['2026-12-21'], 6, 'lição comum: 6 minutos, não 12');
  ctx.EN.run = { modo: 'num', Q: [{}], i: 0, res: [{ ok: true }], xp: 0, ini: inicio };
  ctx.enProxima();
  assert.equal(ctx.enS().min['2026-12-21'], 12, 'Números: mais 6 minutos, não 12');
});
