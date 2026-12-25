'use strict';
/* v1727 — EUA hoje (Rotina e Telegram), compras para estudar e o teste histórico. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { withApp } = require('./helpers/app.cjs');
const J = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, '../dados-publicos', f), 'utf8')), H = require('../scripts/eua-hoje.cjs'), T = require('../scripts/testar-sinais-eua.cjs');
const M = () => import(path.join(__dirname, '../cloudflare/diario-noticias/telegram-eua-v1727.mjs'));
const ins = { nomes: { ABC: ['Abc, Inc. Class A', 1, 1] }, linhas: [{ c: 'P', tk: 'ABC', nome: 'A', r: 'ceo', usd: 9e4, e: '2026-12-23' }, { c: 'P', tk: 'ABC', nome: 'B', r: 'con', usd: 6e4, e: '2026-12-22' }, { c: 'P', tk: 'XYZ', nome: 'F', r: 'fun', usd: 9e6, e: '2026-12-23' }, { c: 'P', tk: 'OLD', nome: 'O', r: 'dir', usd: 9e6, e: '2026-11-01' }] };
const fun = { tri: '2026-09-30', fundos: {}, juntos: [{ t: 'ABC', tem: ['a', 'b', 'c'], comprou: ['a', 'b'], vendeu: [] }, { t: 'NEU', tem: ['a'], comprou: ['a', 'b'], vendeu: ['c', 'd'] }] };

test('compras: fundo não conta como diretor, 30 dias, mínimo somado; precisa de dois pontos ao mesmo tempo', () => {
  assert.deepEqual([...H.comprasDe(ins, '2026-12-25').keys()], ['ABC']); assert.deepEqual([...H.comprasFundos(fun).keys()], ['ABC']);
  const m = (px, mm200) => ({ ABC: { px, mm200, cap: 2e9, nome: 'Abc, Inc. Class A', w: 1 } }), s = (x) => H.sinaisJuntos({ ins, fun, merc: x, hoje: '2026-12-25' });
  assert.equal(s(m(20, 10))[0].n, 3); assert.equal(s(m(8, 10))[0].n, 2); assert.equal(s(m(8, 10))[0].alta, undefined); assert.equal(s(m(4, 2)).length, 0, 'abaixo de US$ 5 fica fora, como no teste');
  assert.equal(H.sinaisJuntos({ ins, fun: null, merc: m(8, 10), hoje: '2026-12-25' }).length, 0);
});
test('linhas: só o que mudou ou acabou de sair', () => {
  const cam = (a, b) => ({ cpi: { aberto: [{ mes: '2026-12', a12: 3.4, cam: [['12/23', a], ['12/24', b]] }] } }), forca = { dias: [['2026-12-23', 500, 200, 300, 230, 280], ['2026-12-24', 500, 440, 60, 261, 290]] }, k = (o) => H.linhas({ hoje: '2026-12-25', ...o }).map((x) => x.k);
  assert.deepEqual(k({ forca, prev: cam(0.02, 0.02), ins }), ['forca'], 'aviso abaixo de US$ 100 mil não vira linha'); assert.deepEqual(k({ forca, ins: { ...ins, linhas: ins.linhas.map((x) => ({ ...x, usd: x.usd * 2 })) } }), ['forca', 'ins']); assert.deepEqual(k({ prev: cam(0.1, 0.02) }), ['prev']); assert.deepEqual(k({ prev: cam(0.02, 0.02), hoje: '2026-12-28' }), ['prev'], 'segunda-feira sempre mostra');
  assert.deepEqual(k({ forca, hoje: '2027-01-10' }), [], 'dado velho não vira novidade'); assert.match(H.linhas({ forca, hoje: '2026-12-25' })[0].t, /52% estão acima da média de 50 dias, mais que os 46%/);
});
test('teste histórico: só passa com 12 meses, t de 2 e as duas metades positivas', () => {
  const s = (v) => T.resumo(v.map((e) => ({ e, n: 10 }))); assert.equal(T.passa(s(Array.from({ length: 40 }, (_, i) => 1 + (i % 2)))), true); assert.equal(T.passa(s(Array.from({ length: 40 }, (_, i) => (i % 2 ? 5 : -4.5)))), false);
  assert.equal(T.passa(s([...Array(20).fill(-0.1).map((x, i) => x - i / 100), ...Array(20).fill(3).map((x, i) => x + i / 100)])), false); assert.equal(s([1, 2]), null); assert.equal(T.dataSec('31-MAR-2024'), '2024-03-31');
  const d = J('sinais-eua-teste.json'); for (const [k, x] of Object.entries(d.sinais)) if (x) assert.equal(x.passa, T.passa(x), k); assert.ok(d.sinais.diretor.meses > 100 && d.acoes > 1000);
});
test('Telegram: horário, uma vez só, dado velho não sai, HTML seguro', async () => {
  const { euaDevido, cronTelegramEua, textoDia } = await M(), at = (s) => Date.parse(s);
  assert.equal(euaDevido(at('2026-12-28T11:35:00Z')).tipo, 'dia'); assert.equal(euaDevido(at('2026-12-26T13:00:00Z')).tipo, 'semana'); for (const s of ['2026-12-28T11:33:00Z', '2026-12-28T11:56:00Z', '2026-12-27T11:35:00Z', '2026-12-26T11:35:00Z']) assert.equal(euaDevido(at(s)), null, s);
  const kv = new Map(), env = { EUA_TELEGRAM: '1', TELEGRAM_BOT_TOKEN: 'x', TELEGRAM_CHAT_ID: '1', NEWS_CACHE: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); }, delete: async (k) => { kv.delete(k); } } }, envios = [], lidos = []; let gerado = '2026-12-28T09:45:00Z';
  const deps = { dormir: async () => {}, buscar: async (u) => { lidos.push(u); return new Response(JSON.stringify({ dia: '2026-12-28', gerado_em: gerado, linhas: [{ k: 'forca', t: 'S&P <subiu>' }], semana: '<b>Semana</b>' })); }, fetchFn: async (u, i) => { envios.push(JSON.parse(i.body)); return new Response(JSON.stringify({ ok: true, result: { message_id: 1 } })); } }, t = at('2026-12-28T11:36:00Z');
  assert.equal((await cronTelegramEua(t, { ...env, EUA_TELEGRAM: '0' }, deps)).status, 'desligado'); assert.equal((await cronTelegramEua(t, env, deps)).status, 'enviado'); assert.equal((await cronTelegramEua(t + 12e4, env, deps)).status, 'ja_enviado'); assert.equal(envios.length, 1); assert.equal(lidos.length, 1); assert.match(envios[0].text, /S&amp;P &lt;subiu&gt;/);
  gerado = '2026-12-26T09:45:00Z'; kv.clear(); assert.equal((await cronTelegramEua(t, env, deps)).motivo, 'dado_velho'); assert.equal(envios.length, 1);
  const d = J('eua-hoje.json'); for (const h of [textoDia(d), d.semana]) { assert.ok(h.length < 4000); assert.equal((h.match(/<b>/g) || []).length, (h.match(/<\/b>/g) || []).length); assert.doesNotMatch(h, /undefined|NaN|null/); } if (!Object.values(d.teste.sinais).some((x) => x?.passa)) assert.match(d.semana, /Não é sinal de compra/);
  assert.match(fs.readFileSync(path.join(__dirname, '../cloudflare/diario-noticias/producao-snapshot-v894.mjs'), 'utf8'), /euaDevido\(e\.scheduledTime\)&&o\.waitUntil\(cronTelegramEua/);
});
test('Rotina mostra o EUA hoje depois do checklist e leva ao detalhe', { timeout: 120000 }, () => withApp(async (browser, base) => {
  const j = J('eua-hoje.json'); j.gerado_em = new Date().toISOString(); if (!j.linhas.some((x) => x.b === 'fx')) j.linhas.push({ k: 'fx', b: 'fx', t: 'Moedas' });
  for (const [w, tema] of [[390, 'light'], [1440, 'dark']]) {
    const p = await browser.newPage({ viewport: { width: w, height: 860 } }); await p.addInitScript((t) => { try { localStorage.setItem('diario-theme', JSON.stringify(t)); } catch { /* quadro sem armazenamento */ } }, tema); await p.goto(base + '/?demo=1'); await p.locator('#splash').waitFor({ state: 'hidden' });
    await p.evaluate((x) => Object.assign(DiarioEuaPorDentro._dados, { hoje: x, sin: x }), j); const rot = async () => { await p.evaluate(() => DiarioRotas.navigate('dia')); await p.waitForTimeout(500); await p.evaluate(() => [...document.querySelectorAll('#app button')].find((x) => x.offsetParent && /^Antes/.test(x.textContent.trim()))?.click()); await p.waitForTimeout(500); };
    await rot(); assert.equal(await p.locator('[data-ed24=hoje]').count(), 1); assert.equal(await p.evaluate(() => { const c = document.querySelector('.v4-checklist'); return !!(c.compareDocumentPosition(document.querySelector('[data-ed24=hoje]')) & 4) && document.documentElement.scrollWidth <= innerWidth; }), true);
    await p.click('[data-ed24=hoje] .ed-mais'); await p.waitForTimeout(700); assert.match(await p.textContent('[data-ed24=sin]'), /Não é sinal de compra|No teste, passou/); assert.equal(await p.locator('[data-ed24=hoje]').count(), 0); assert.doesNotMatch(await p.textContent('[data-ed24=sin]'), /undefined|NaN/); assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await rot(); await p.click('[data-ed24=hoje] [data-ed-vai=fx]'); await p.waitForTimeout(1200); assert.equal(await p.locator('#fxl').count(), 1); await p.close();
  }
}));
