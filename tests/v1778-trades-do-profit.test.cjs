'use strict';
/* v1778 — O app mandava exportar o histórico de ordens para Downloads, mas a ponte não olhava essa pasta nem entendia o arquivo. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), { spawnSync } = require('node:child_process');
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), PY = path.join(__dirname, 'v1778_trades.py');
test('ponte: acha o arquivo, envia uma vez, tenta de novo se a internet cair', () => { const r = spawnSync('python3', [PY], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); });
test('ponte e Importar relatório dão as mesmas operações, com o mesmo número', () => {
  const s = ler('src/domains/core/02-estado-e-persistencia.js'), a = s.indexOf('const fN = (e) =>'), b = s.indexOf('function impRefresh()');
  assert.ok(a > 0 && b > a);
  const c = { window: { DiarioFiscalStop: require('../src/operations/fiscal-stop-v1741.js') }, TextDecoder, Date, Math, Object, String, Array, parseFloat, Error, sum: (v) => v.reduce((x, y) => x + y, 0), ESTR: [], IM: null };
  vm.createContext(c);
  const csv = new TextDecoder('windows-1252').decode(fs.readFileSync(path.join(__dirname, 'fixtures/profit-historico-ordens-v1778.csv')));
  c.csv = csv;
  const app = JSON.parse(vm.runInContext(s.slice(a, b) + ';var o=impParse(csv),t=impTrips(o);IM={orders:o,trs:t,cfg:impDefaults(o,t)};JSON.stringify(impBuild().filter(x=>x.t.exit!=="").map(x=>x.t))', c));
  const r = spawnSync('python3', [PY, 'x'], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr);
  const [ops] = JSON.parse(r.stdout), por = new Map(app.map((t) => [t.id, t]));
  assert.equal(ops.length, 3); assert.equal(app.length, 3);
  for (const o of ops) {
    const t = por.get(o.id_externo); assert.ok(t, 'número diferente do app: ' + o.ativo);
    assert.deepEqual([o.ativo, o.lado, o.qtd, o.preco_entrada, o.preco_saida], [t.ativo, t.side, t.qty, t.entry, t.exit]);
    if (o.stop) assert.equal(o.stop, t.stop);
    if (t.sv) assert.deepEqual(require('../src/operations/fiscal-stop-v1741.js').doProfit(o.preco_entrada, o.lado, o.stops.map(([em, stop]) => ({ em, stop }))), t.sv);
  }
  const win = ops.find((o) => o.ativo === 'WING27'); assert.equal(win.stop, 163250); assert.equal(por.get(win.id).sv.mov.length, 1);
});
test('app: trade apagado não volta e a tela não promete o que a ponte não faz', () => {
  const s = ler('src/domains/core/06-risco-e-tecnico.js'); assert.match(s, /estado\.del\?\.\[r\.id_externo\]/); assert.match(s, /Sem exportar o arquivo, o trade não vem/);
  assert.match(ler('src/operations/exness-v1721.js'), /avisaPendente\(l\.length\)/);
});
