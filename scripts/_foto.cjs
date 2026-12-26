const { withApp } = require('../tests/helpers/app.cjs');
(async () => {
  for (const u of ['avioes?modo=mil', 'tensao']) try { const r = await fetch('https://diario-noticias.lucianosl87.workers.dev/v1/' + u), j = await r.json(); console.log(u, r.status, new Date().toISOString(), j.em, JSON.stringify(j.servidor), 'parcial', JSON.stringify(j.parcial), JSON.stringify(j).length); } catch (e) { console.log(u, e.message); }
  try { console.log('versao', (await (await fetch('https://meudiariotrade.github.io/diario-trader/version.js?x=' + Date.now())).text()).slice(0, 200)); } catch (e) { console.log(e.message); }
  for (const [w, h] of [[1440, 900], [390, 844], [1100, 800]]) await withApp(async (b, base) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' }), p = await c.newPage(); p.on('pageerror', (e) => console.log('ERRO', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text().slice(0, 200)));
    const foto = (n) => p.screenshot({ path: `foto-${n}-${w}.png` });
    await p.goto(base + '/terminal.html?fn=VIVO'); await p.waitForTimeout(15000); await foto('vivo'); console.log(w, 'placar', await p.textContent('#vv-r'), 'larg', await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth, document.querySelectorAll('#bbg-fn-bar button').length, document.querySelector('#bbg-fn-bar')?.offsetHeight])); console.log((await p.innerText('#vv-tb')).replace(/\s+/g, ' ').slice(0, 900));
    const f = await p.evaluate(async () => { let n = 0; const o = Element.prototype.animate; Element.prototype.animate = function (...a) { n++; return o.apply(this, a); }; let longo = 0; new PerformanceObserver((l) => { for (const x of l.getEntries()) longo += x.duration; }).observe({ type: 'longtask' }); await new Promise((r) => setTimeout(r, 20000)); return { acendeu: n, longo }; }); console.log(w, JSON.stringify(f));
    for (const a of ['mundo', 'cripto', 'br']) { await p.click(`[data-vv-aba=${a}]`); await p.waitForTimeout(a === 'cripto' ? 12000 : 7000); await foto('vivo-' + a); console.log(a, await p.textContent('#vv-r'), (await p.innerText('#vv-tb')).replace(/\s+/g, ' ').slice(0, 500), '|', await p.textContent('#vv-a')); }
    for (const t of ['PETR4', 'AMD', 'NVDA']) { await p.goto(base + '/terminal.html?fn=TEIA&tk=' + t); await p.waitForTimeout(9000); await foto('teia-' + t); console.log(t, (await p.innerText('.nv30-corpo')).replace(/\s+/g, ' ').slice(0, 700)); }
    if (w === 1440) { await p.goto(base + '/terminal.html?fn=MONTAR'); await p.waitForTimeout(1500); await p.selectOption('#mt-qual', { label: 'Ao segundo' }).catch((e) => console.log('mt', e.message.slice(0, 200))); await p.waitForTimeout(15000); await foto('montar'); }
  });
})().catch((e) => console.log(e));
