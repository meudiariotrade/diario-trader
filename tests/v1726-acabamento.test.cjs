'use strict';
/* v1726 — Botões legíveis em toda janela aberta por cima da tela, nos dois temas; cards do Pulso; item marcado da Rotina; aviso que empurrava Trades › Histórico. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { withApp } = require('./helpers/app.cjs');
const arc = JSON.parse(fs.readFileSync(path.join(__dirname, '../dados-publicos/arcabouco-fiscal.json'), 'utf8'));
const medir = () => {
  const cor = (c) => { const m = (c.match(/[\d.]+/g) || []).map(Number); return /srgb/.test(c) ? [m[0] * 255, m[1] * 255, m[2] * 255, m[3] ?? 1] : [m[0], m[1], m[2], m[3] ?? 1]; }, lum = ([r, g, b]) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  window.contraste = (e) => { let fundo = [255, 255, 255, 1], op = 1; for (let x = e; x; x = x.parentElement) op *= Number(getComputedStyle(x).opacity); for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x), g = s.backgroundImage.match(/(?:rgba?|color)\([^()]*\)/); const c = cor(s.backgroundColor); if (c[3] > 0.95) { fundo = c; break; } if (g && cor(g[0])[3] > 0.95) { fundo = cor(g[0]); break; } } const t = cor(getComputedStyle(e).webkitTextFillColor || getComputedStyle(e).color).map((v, i) => (i < 3 ? v * op + fundo[i] * (1 - op) : v)), a = lum(t), b = lum(fundo); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); };
  window.ruins = (raiz) => [...document.querySelectorAll(raiz + ' *')].filter((e) => e.offsetParent !== null && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())).map((e) => [Math.round(contraste(e) * 10) / 10, e.textContent.trim().slice(0, 40), e.parentElement.className + ' ' + e.className + ' ' + getComputedStyle(e).color + ' ' + getComputedStyle(e).opacity]).filter((x) => x[0] < 4.5);
};
test('botões e cards do Pulso legíveis, Rotina marcada legível e Histórico sem salto', { timeout: 150000 }, () => withApp(async (browser, base) => {
  for (const [w, tema] of [[390, 'light'], [1440, 'light'], [390, 'dark']]) {
    const p = await browser.newPage({ viewport: { width: w, height: 860 } });
    await p.addInitScript((t) => { try { localStorage.setItem('diario-theme', JSON.stringify(t)); } catch { /* quadro sem armazenamento */ } }, tema);
    await p.goto(base + '/?demo=1'); await p.locator('#splash').waitFor({ state: 'hidden' }); await p.evaluate(medir);
    assert.deepEqual(await p.evaluate(() => { const m = document.createElement('div'); m.id = 'zz'; m.innerHTML = ['btn', 'btn s', 'btn d', 'btn s d'].map((c) => `<button class="${c}">Texto ${c}</button>`).join('') + '<button class="btn s" style="background:transparent">Texto inline</button>'; document.body.appendChild(m); const r = ruins('#zz'); m.remove(); return r; }), [], 'botões ' + tema);
    await p.evaluate((d) => { const f = window.fetch; window.fetch = async (u, o) => (/arcabouco-fiscal/.test(String(u)) ? new Response(JSON.stringify(d)) : f(u, o)); DiarioRotas.navigate('mercado'); MKT.tab = 'lab'; render(); }, arc);
    await p.evaluate(() => DiarioPulsoCards.abrirCard('arcabouco')); await p.locator('#dt1361-modal').waitFor(); await p.click('[data-p1361-tab=mkt]'); await p.evaluate(() => document.querySelectorAll('#dt1361-modal details').forEach((x) => { x.open = true; }));
    assert.deepEqual(await p.evaluate(() => ruins('.dt1361-card')), [], 'card do Pulso ' + tema + ' ' + w); await p.click('#dt1361-x'); assert.equal(await p.locator('#dt1361-modal').count(), 0);
    await p.evaluate(() => DiarioRotas.navigate('dia')); await p.waitForTimeout(500); await p.evaluate(() => [...document.querySelectorAll('#app button')].find((x) => x.offsetParent && /^Antes/.test(x.textContent.trim()))?.click()); await p.waitForTimeout(700);
    assert.deepEqual(await p.evaluate(() => { const i = document.querySelector('.dt393-checkitem input'); if (i && !i.checked) i.click(); return ruins('.dt393-checkitem'); }), [], 'rotina ' + tema);
    await p.evaluate(() => DiarioRotas.navigate('ops')); await p.waitForTimeout(700); await p.evaluate(() => [...document.querySelectorAll('#app button')].find((x) => x.offsetParent && x.textContent.trim() === 'Histórico').click()); await p.waitForTimeout(900); assert.equal(await p.locator('#v508-ontem').count(), 0); await p.close();
  }
}));
