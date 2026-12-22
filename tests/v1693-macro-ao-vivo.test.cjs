'use strict';
/* v1693 — Marcos com preço de agora, ciclo de 6 estágios por 4 verificações, Fed pelos futuros e placar automático. */
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs');
const R = path.join(__dirname, '..'), V = require('../src/market/marcos-vivo-v1693.js'), P = require('../src/analysis/ciclo-pring-v1693.js');
const imp = (f) => import('file://' + path.join(R, f)), ler = (f) => fs.readFileSync(path.join(R, f), 'utf8');

test('Marcos: o preço de agora refaz o marco, não só o número', () => {
  const pts = Array.from({ length: 600 }, (_, i) => { const d = new Date(Date.UTC(2015, 0, 5) + i * 6048e5).toISOString().slice(0, 10), c = i === 300 ? 80 : 100 + (i % 7); return { d, c, l: c, h: c }; });
  const item = { k: 'x', preco: 100, casas: 2, tipo_marco: 'neutro', rotulo: 'Faixa intermediária', base: V.base(pts) }, v = V.comPreco({ ...item, max_serie: 106, min_serie: 80, desde_serie: '2015-01-05' }, 85, '2026-07-06');
  assert.equal(v.preco, 85); assert.equal(v.vivo, true); assert.equal(v.tipo_marco, 'minima'); assert.match(v.rotulo, /Menor nível desde/); assert.match(v.rotulo, new RegExp(pts[300].d.slice(0, 4)));
});

test('Marcos: a busca do preço usa os campos que o arquivo tem (k e s)', () => {
  const j = JSON.parse(ler('dados-publicos/marcos-historicos.json')); for (const x of j.itens) assert.ok(x.k && x.s, 'item sem k/s');
  assert.match(ler('src/market/extremos-ui-v1329.js'), /DiarioMarcosVivo/);
});

const bloco = (n) => { const e = P.ESTAGIOS[n - 1], t = (p) => ({ p, dir: p, dist: p * 8, valor: 100 + p * 8, mm12: 100, mes: '2026-12' }); return { economia: { nivel: e.nivel, dir: e.dir }, monetario: { aperto: e.aperto, itens: [] }, tendencias: { b: t(e.b), s: t(e.s), c: t(e.c) }, frequencias: {} }; };
test('Ciclo: cada estágio é reconhecido quando as três verificações apontam para ele', () => {
  for (let n = 1; n <= 6; n++) { const l = P.ler(bloco(n)); assert.equal(l.estagio, n); assert.equal(l.a_favor, 3); assert.ok(Math.abs(l.pesos.reduce((a, b) => a + b, 0) - 1) < 0.02); }
});
test('Ciclo: verificações em desacordo nunca saem como leitura firme', () => {
  const a = bloco(4); a.tendencias = bloco(1).tendencias; a.monetario = bloco(2).monetario; const l = P.ler(a); assert.ok(l.a_favor < 3); assert.notEqual(l.firmeza, 'firme');
});
test('Ciclo: o global é a média pesada pelo tamanho, sem regiões inventadas', () => {
  const g = P.consolidar({ eua: P.ler(bloco(4)), china: P.ler(bloco(1)), brasil: null }, { eua: 30.6, china: 19.4, brasil: 2.3 }); assert.equal(g.estagio, 4); assert.equal(g.regioes.length, 2);
});

test('Fed: chance vem da média do contrato, com os dias depois da decisão', async () => {
  const { fedImplicitoV1693: f, zqSimbolo: z } = await imp('cloudflare/diario-noticias/fedwatch-v1693.mjs');
  /* 27/01: dezembro limpo a 4,13; fevereiro limpo a 4,03 → −10 pb: 40% de corte, 60% de manter. */
  const p = { [z(2026, 11)]: 95.87, [z(2027, 0)]: 95.88, [z(2027, 1)]: 95.97, [z(2027, 2)]: 95.97, [z(2027, 3)]: 95.97 };
  const r = f(p, new Date('2026-12-22T15:00:00Z'), { datas: ['2027-01-27'] }), c = Object.fromEntries(r.reunioes[0].chances.map((x) => [x.mov_pb, x.prob]));
  assert.ok(Math.abs(r.reunioes[0].mov_pb + 10) < 1.5, String(r.reunioes[0].mov_pb)); assert.ok(Math.abs(c[-25] - 40) < 6); assert.ok(Math.abs(c[-25] + c[0] - 100) < 0.2);
  assert.equal(f({}, new Date('2026-12-22T15:00:00Z'), { datas: ['2027-01-27'] }), null);
});

test('Placar: a previsão automática é travada antes da reunião e só depois recebe o resultado', async () => {
  const B = await imp('scripts/atualizar-bc-scorecard.mjs'), ev = (d, a, f, p) => ({ country: 'US', title: 'Fed Interest Rate Decision', date: d + 'T19:00:00Z', actual: a, forecast: f, previous: p });
  const l = B.decisoesDoBanco([ev('2026-10-28', 4.25, 4.25, 4.25), ev('2027-01-27', null, 4, 4.25)], B.BCS.FOMC), agora = new Date('2026-12-22T15:00:00Z');
  const px = B.proximaReuniao('FOMC', { l, agora }); assert.equal(px.data, '2027-01-27'); assert.equal(px.mov_pb, -25);
  const t = B.travarAutomatico([], { FOMC: px }, { FOMC: l }, agora); assert.equal(t.length, 1); assert.equal(t[0].prev.decisao, 'corte de 25 pb'); assert.ok(!t[0].real);
  const l2 = B.decisoesDoBanco([ev('2027-01-27', 4.25, 4, 4.25)], B.BCS.FOMC), t2 = B.travarAutomatico(t, {}, { FOMC: l2 }, new Date('2027-01-28T12:00:00Z'));
  assert.equal(t2[0].prev.decisao, 'corte de 25 pb'); assert.equal(t2[0].real.decisao, 'manter');
});

test('China: o dado divulgado no meio do mês pertence ao mês anterior', async () => {
  const { eventosMensal: f } = await imp('scripts/atualizar-ciclo-economico.mjs'), e = (t, d, a) => ({ title: t, date: d + 'T02:00:00Z', actual: a });
  assert.deepEqual(f([e('X', '2026-10-15', 1), e('X', '2026-12-15', 3)], /^X$/), [['2026-09', 1], ['2026-10', 1], ['2026-11', 3]]);
  assert.deepEqual(f([e('P', '2026-11-30', 50)], /^P$/), [['2026-11', 50]]);
});

test('Caixa operacional: receita gravada em milhões de reais', () => {
  const s = ler('scripts/atualizar-marcos-historicos.mjs'); assert.match(s, /receita_mi: Math\.round\(d\.rec \/ 1e6\)/); assert.match(ler('src/market/extremos-ui-v1329.js'), /cxMi/);
});
test('Os scripts novos estão na página e no offline', () => {
  for (const f of ['ciclo-pring-v1693.js', 'marcos-vivo-v1693.js', 'bancos-centrais-v1693.js', 'ciclo-pring-ui-v1693.js']) for (const p of ['src/index.html', 'src/service-worker.js', 'index.html', 'sw.js']) assert.ok(ler(p).includes(f), p + ' sem ' + f);
  assert.match(ler('src/navigation/mesa-tv-v1244.js'), /'bcs', '🏦 Bancos centrais'/);
});
