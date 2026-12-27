'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const TE = require(path.join(ROOT, 'src/analysis/tecnico-engine.js'));

test('v1604: release.config.json integer version 1604 and SW CORE remains 100% complete', () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'release.config.json'), 'utf8'));
  assert.ok(cfg.version >= 1604);
  assert.equal(Number.isInteger(cfg.version), true);

  const html = fs.readFileSync(path.join(ROOT, 'src/index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(ROOT, 'src/service-worker.js'), 'utf8');
  const m = sw.match(/const CORE=(\[[^\]]+\]);/);
  assert.ok(m);
  const coreArr = JSON.parse(m[1]);
  assert.equal(new Set(coreArr).size, coreArr.length);
  const srcs = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(x => x[1].split('?')[0]).filter(s => !/^https?:\/\//.test(s));
  assert.deepEqual(srcs.filter(s => !coreArr.includes(s)), []);
});

test('v1604: zigzagAdaptativo enables gap-resistant flags and detects corporate event / abnormal gaps', () => {
  const bars = [];
  const t0 = Date.UTC(2025, 0, 1);
  let px = 100;
  for (let i = 0; i < 40; i++) {
    px = 100 + Math.sin(i / 2.5) * 6;
    bars.push([t0 + i * 86400000, px, px + 1.5, px - 1.5, px + 0.5, 1000]);
  }
  // Inject a 2:1 unadjusted split gap (corporate event)
  for (let i = 40; i < 55; i++) {
    const p = 50 + Math.sin(i / 2.5) * 2;
    bars.push([t0 + i * 86400000, p, p + 1, p - 1, p, 1200]);
  }
  const zz = TE.zigzagAdaptativo(bars, { escala: 'intermediaria', tf: '1d' });
  assert.equal(zz.gapResistente, true);
  assert.ok(zz.eventosSocietarios >= 1 || zz.gapsDetectados >= 1, 'Should detect the unadjusted jump');
});

test('v1604: Conselho and Revista/Jornal updated with unified Motor Vivo source & methodology', () => {
  const an = fs.readFileSync(path.join(ROOT, 'src/analysis/analises.js'), 'utf8');
  assert.ok(an.includes('vereditoMotorConselho1604'));
  assert.ok(an.includes('Fonte única · Motor Vivo:'));

  const rtq = fs.readFileSync(path.join(ROOT, 'src/analysis/research-teses-quant.js'), 'utf8');
  assert.ok(rtq.includes('Metodologia Institucional (v1604):'));
  assert.ok(rtq.includes('resumoMotorJornal1604'));
  assert.ok(rtq.includes('Elliott/ZigZag resistentes a gaps'));
});

test('v1752: o Day trade saiu de Teses & Quant e o sinal intraday passa a ser guardado', () => {
  const st = new Map(), antes = globalThis.localStorage; globalThis.localStorage = { getItem: (k) => st.get(k) ?? null, setItem: (k, v) => st.set(k, String(v)), removeItem: (k) => st.delete(k) };
  try {
    const f = path.join(ROOT, 'src/analysis/research-teses-quant.js'); delete require.cache[require.resolve(f)]; const T = require(f), x = { ticker: 'BTCUSDT', market: 'CRYPTO', buy: { valid: true, eligible: true, stage: 'confirmado', score: 7.5, price: 40, flags: [], metrics: {}, plan: { entry: 40, stop: 38, target1: 44, target2a: 46, rr: 2 } }, sell: { valid: false } };
    T.guardarSinaisTecnico([x], { tf: '15m', market: 'CRYPTO' }); assert.deepEqual(T.sinaisDayTrade().map((s) => s.ticker + s.tf), ['BTCUSDT15m']); assert.deepEqual(T.sinaisTecnico(), [], 'intraday não entra no Swing');
    assert.match(T.renderMesaTecnica('dt', ['US', 'CRYPTO']), /BTCUSDT/); assert.doesNotMatch(T.renderMesaTecnica('dt', ['BR']), /BTCUSDT/);
    T.guardarSinaisTecnico([{ ...x, buy: { valid: false } }], { tf: '15m', market: 'CRYPTO' }); assert.equal(T.sinaisDayTrade().length, 0, 'sinal que sumiu sai da lista');
    const l = T.guardarSinaisTecnico([x], { tf: '15m', market: 'CRYPTO' }); assert.equal(l, null); const k = [...st.keys()].find((q) => /daytrade-v1752/.test(q)), v = JSON.parse(st.get(k)); v[0].geradoEm = new Date(Date.now() - 2 * 864e5).toISOString(); st.set(k, JSON.stringify(v)); assert.equal(T.sinaisDayTrade().length, 0, 'vale só no dia');
  } finally { globalThis.localStorage = antes; }
});
