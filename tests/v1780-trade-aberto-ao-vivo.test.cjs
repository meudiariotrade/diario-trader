'use strict';
/* v1780 — trade aberto mostra o valor ao vivo do Profit no Início e em Trades (antes, só Mercado e Início pediam o preço). */
const { test } = require('node:test'), assert = require('node:assert/strict');
const { withApp } = require('./helpers/app.cjs');
test('trade aberto acompanha o Profit em Trades e no Início, sem pedir preço à toa', { timeout: 180000 }, async () => withApp(async (browser, base) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const p = await ctx.newPage(), erros = []; p.on('pageerror', (e) => erros.push(e.message));
  // terça-feira, 11h de Brasília: o relógio anda, os temporizadores também
  await p.clock.install({ time: new Date('2026-12-29T14:00:00Z') });
  await p.goto(base + '/?demo=1');
  for (let i = 0; i < 8; i++) { await p.clock.runFor(1000); await p.waitForTimeout(150); }
  await p.evaluate(() => {
    window.DIARIO_DEMO = false; window.CLOUD_OK = 1;
    SESS = { uid: 'u-teste', at: 'x'.repeat(40), exp: Date.now() + 36e5, projectUrl: cfg()?.url };
    rq = async () => new Response('[]');
    S.trades = [];
    // a demonstração bloqueia a rede: o canal rápido do Profit responde aqui, com a hora do relógio do teste
    window.__px = 165000; window.__ped = 0;
    window.fetch = async (u) => {
      if (!String(u?.url || u).includes('/v1/profit-quotes')) throw Error('sem rede');
      window.__ped++;
      const t = new Date(), br = new Date(t - 108e5).toISOString();
      const q = (ticker, ult) => ({ ticker, ult, var: 0.1, dat: br.slice(8, 10) + '/' + br.slice(5, 7) + '/' + br.slice(0, 4), hor: br.slice(11, 19), updated_at: t.toISOString() });
      return new Response(JSON.stringify({ ok: true, received_at: t.toISOString(), cotacoes: [q('WINFUT', window.__px), q('WDOFUT', 5500)] }));
    };
  });
  const pedidos = () => p.evaluate(() => window.__ped), preco = (v) => p.evaluate((x) => { window.__px = x; }, v);
  const anda = async (s) => { for (let i = 0; i < s; i++) { await p.clock.runFor(1000); await p.waitForTimeout(60); } };
  const abre = async (t) => { await p.evaluate((x) => { tab = x; render(); }, t); await anda(8); };
  const poe = (ativo) => p.evaluate((a) => { S.trades = [{ id: 'ab1', tipo: 'D', ativo: a, side: 'C', entry: '164900', stop: '164700', target: '165500', qty: '2', pv: '0.2', cost: '0', dt: '2026-12-29T10:50', exit: '' }]; LV.px = {}; LV.dl = {}; LV.all = []; }, ativo);
  const texto = () => p.evaluate(() => document.querySelector('#app:not(.v503-fantasma)').innerText);

  await abre('trades'); const vazio = await pedidos(); await anda(12);
  assert.equal(await pedidos(), vazio, 'sem trade aberto, a tela de Trades não consulta o Profit');

  for (const ativo of ['WIN', 'WINFUT', 'WING27']) {
    await preco(165000); await poe(ativo); await abre('trades');
    let t = await texto(); assert.match(t, /40,00/, `${ativo} em Trades: (165.000 - 164.900) x 2 x 0,20 = R$ 40\n` + t.slice(0, 700));
    await preco(165100); await anda(8); t = await texto(); assert.match(t, /80,00/, `${ativo} em Trades acompanha o preço`);
    await preco(165000); await abre('home'); await anda(4);
    t = await texto(); assert.match(t, /Trade aberto\s*AO VIVO[\s\S]{0,80}40,00/, `${ativo} no Início\n` + t.slice(0, 700));
    await preco(165100); await anda(8); assert.match(await texto(), /Trade aberto\s*AO VIVO[\s\S]{0,80}80,00/, `${ativo} no Início acompanha o preço`);
  }
  for (const [rota, nome] of [['ops', 'Trades › Hoje'], ['dia', 'Rotina']]) {
    await preco(165000); await p.evaluate((r) => window.DiarioRotas.navigate(r), rota); await anda(8);
    assert.equal(await p.locator('#va1780').count(), rota === 'ops' ? 1 : 0, nome);
    assert.match(await texto(), /40,00/, nome + ' ' + (await texto()).slice(0, 900));
    await preco(165100); await anda(8); assert.match(await texto(), /80,00/, nome + ' acompanha o preço');
  }
  // ponte parada: o último valor sai da tela
  await p.evaluate(() => { window.fetch = async () => { throw Error('ponte parada'); }; }); await p.clock.fastForward(200000); await anda(6);
  assert.match(await texto(), /Sem resultado realizado/); assert.doesNotMatch(await texto(), /80,00/);
  // contrato vencido não recebe o preço do contínuo, e trade encerrado some do Início
  await poe('WINZ26'); await abre('home'); assert.match(await texto(), /Trade aberto\s*SEM PREÇO[\s\S]{0,80}sem preço agora/);
  await p.evaluate(() => { S.trades[0].exit = '165100'; }); await abre('home'); assert.equal(await p.locator('#va1780').count(), 0);
  assert.deepEqual(erros, []);
}));
