/* v1748 — O Veredito do Pulso é da bolsa e diz quem acendeu; cripto em extremo é aviso à parte e não acende nada em Trades, Carteira ou Notícias. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { withApp } = require('./helpers/app.cjs');
test('texto sem promessa de fundo ou topo', () => { const s = fs.readFileSync(path.join(__dirname, '../src/navigation/mesa-tv-v1244.js'), 'utf8'); assert.doesNotMatch(s, /exaustão vendedora|evite vender no fundo/); });
for (const [w, h] of [[390, 844], [1440, 900]]) test(`Veredito em ${w} px: cripto não manda na bolsa`, { timeout: 120000 }, async () => withApp(async (b, base) => {
  const p = await b.newPage({ viewport: { width: w, height: h } }); await p.route((u) => !u.href.startsWith(base), (r) => r.abort()); await p.goto(base + '/?demo=1'); await p.locator('#splash').waitFor({ state: 'hidden' });
  const ver = async (snap) => { await p.evaluate((s) => { const v = { regime: 'neutro', corr: -0.17, ts: Date.now(), ...s }; Object.defineProperty(window, '__pulsoSnap', { configurable: true, get: () => v, set() {} }); MKT.tab = 'sazus'; DiarioRotas.navigate('mercado'); }, snap); await p.evaluate(() => { MKT.tab = 'sazus'; render(); }); await p.locator('.mtv-phero:visible').first().waitFor(); await p.waitForTimeout(400); return p.locator('.mtv-phero:visible').first().innerText(); };
  let t = await ver({ b3: 31, us: 54, cr: 15, vol: 26.8 }); assert.match(t, /neutro · seletivo/i); assert.match(t, /volatilidade alta/i); assert.match(t, /Cripto à parte · Medo Extremo \(Cripto 15\)/i); assert.doesNotMatch(t, /defensivo/i); if (process.env.FOTO) await p.screenshot({ path: `${process.env.FOTO}-${w}.png` });
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await p.evaluate(() => DiarioRotas.navigate('ops')); await p.waitForTimeout(900); assert.equal(await p.locator('.mtv-pxbar:visible').count(), 0);
  t = await ver({ b3: 18, us: 54, cr: 50, vol: 26.8 }); assert.match(t, /medo extremo na B3 · defensivo/i); assert.match(t, /Não é sinal de fundo/); assert.doesNotMatch(t, /Cripto à parte/i);
  await p.evaluate(() => DiarioRotas.navigate('ops')); await p.waitForTimeout(900); assert.equal(await p.locator('.mtv-pxbar:visible').count(), 1);
  t = await ver({ b3: 18, us: 20, cr: 50, vol: 15 }); assert.match(t, /na B3 e nos EUA/i); t = await ver({ b3: 50, us: 82, cr: 80, vol: 15 }); assert.match(t, /ganância extrema nos EUA · cautela/i); assert.match(t, /Cripto à parte · Ganância/i); await p.close();
}));
