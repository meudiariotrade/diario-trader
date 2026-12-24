'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const I = require('../src/shared/indicadores-grafico-v1715.js'), G = require('../src/shared/grafico-pro-v1715.js'), T = require('../src/analysis/osciladores-pro-v1611.js'), { withApp } = require('./helpers/app.cjs');
globalThis.DiarioIndicadoresGrafico = I; let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, L = []; let x = 40; for (let i = 0; i < 700; i++) { const a = x; x *= 1 + (rnd() - 0.5) * 0.03; L.push({ t: i * 86400, o: a, h: Math.max(a, x) * 1.005, l: Math.min(a, x) * 0.995, c: x, v: 1000 }); }
test('o canal e as setas do gráfico são os mesmos do setup do Técnico', () => {
  const v = L.map((q) => q.c), a = T.calcRegressaoCanal(v, 34, 1.8), b = I.calcular('canal', L, {}); [a.mid, a.sup, a.inf].forEach((q, k) => q.forEach((z, i) => (z == null ? assert.equal(b[k][i], null) : assert.ok(Math.abs(z - b[k][i]) < 1e-8))));
  const m = T.calcMomento(L.map((q) => ({ close: q.c }))).markers.filter((q) => q.idx > 200).map((q) => q.idx + q.tipo), n = I.CATALOGO.forca.setas(I.calcular('forca', L, {})).filter((q) => q.i > 200).map((q) => q.i + (q.s > 0 ? 'LONG' : 'SHORT')); assert.ok(m.length > 15);
  assert.deepEqual(n, m);
});
test('4 horas junta as velas de 1 hora a partir da abertura do pregão', () => {
  const d = Date.UTC(2026, 11, 21, 13) / 1000, c = Array.from({ length: 8 }, (_, i) => [d + i * 3600, 10 + i, 11 + i, 9 + i, 10.5 + i, 1]), v = G.preparar(c, '4h');
  assert.equal(v.length, 2); assert.deepEqual([v[0].o, v[0].c, v[0].h, v[0].l, v[0].v], [10, 13.5, 14, 9, 4]); assert.equal(v[1].t - v[0].t, 14400);
});
test('ficha: gráfico direto, sem perder ao redesenhar e com ajustes na frente da tela', { timeout: 90000 }, () => withApp(async (b, base) => {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } }), er = []; p.on('pageerror', (e) => er.push(e.message)); await p.goto(base + '/?demo=1'); await p.waitForFunction(() => window.DIARIO_PRONTO === true);
  const r = await p.evaluate(async (V) => {
    const o = window.fetch; let n = 0; window.fetch = (u, z) => (/\/v1\/candles/.test(String(u)) ? (n++, Promise.resolve(new Response(JSON.stringify({ candles: V })))) : o(u, z));
    const F = DiarioFichaExtras1593, cx = document.createElement('div'); document.getElementById('app').prepend(cx); const poe = () => { cx.innerHTML = F.htmlSlot('PETR4', 'br'); F.hidratar(cx); }; poe();
    for (let i = 0; i < 80 && !cx.querySelector('.gpr canvas'); i++) await new Promise((q) => setTimeout(q, 100)); const el = cx.querySelector('.gpr'); poe(); await new Promise((q) => setTimeout(q, 300));
    const mesmo = el === cx.querySelector('.gpr'); cx.querySelector('[data-gpr="ind"]').click(); const solta = !!document.querySelector('body > .gpr-host .gpr-cx'); document.querySelector('.gpr-host [data-gpr-x]').click();
    return { mesmo, solta, fechou: !document.querySelector('.gpr-host'), botao: /Abrir gráfico completo/.test(cx.textContent), lateral: document.documentElement.scrollWidth > innerWidth, alt: Math.round(el.getBoundingClientRect().height) };
  }, L.map((q) => [1700000000 + q.t, q.o, q.h, q.l, q.c, q.v]));
  assert.deepEqual(r, { mesmo: true, solta: true, fechou: true, botao: false, lateral: false, alt: 430 }); assert.deepEqual(er, []);
}));
test('v1717: trocar o tempo não empilha os nomes dos osciladores', { timeout: 90000 }, () => withApp(async (b, base) => {
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } }); await p.goto(base + '/?demo=1'); await p.waitForFunction(() => window.DIARIO_PRONTO === true);
  const r = await p.evaluate(async (V) => {
    const o = window.fetch; window.fetch = (u, z) => (/\/v1\/candles/.test(String(u)) ? Promise.resolve(new Response(JSON.stringify({ candles: V }))) : o(u, z)); const cx = document.createElement('div'); cx.style.height = '700px'; document.body.prepend(cx);
    const g = DiarioGraficoPro.embutir(cx, { sym: 'PETR4' }, { setup: 'tecnico' }), espera = (ms) => new Promise((q) => setTimeout(q, ms)), topos = () => [...cx.querySelectorAll('.gpr-leg')].map((e) => Math.round(e.getBoundingClientRect().top)); for (let i = 0; i < 80 && !g._G.ser; i++) await espera(100); await espera(400); const a = topos(); g.tempo('S'); await espera(700); const c = topos(); cx.remove(); return { a, c };
  }, L.map((q) => [1700000000 + q.t, q.o, q.h, q.l, q.c, q.v]));
  for (const t of [r.a, r.c]) { assert.equal(t.length, 4); for (let i = 1; i < 4; i++) assert.ok(t[i] - t[i - 1] > 40, JSON.stringify(r)); }
}));
