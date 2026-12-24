const test = require('node:test'), assert = require('node:assert/strict'), { withApp } = require('./helpers/app.cjs');
test('v1723: conta só com Forex aparece em Início, Meu dia, Operações, Desempenho e Revisão', { timeout: 180000 }, () => withApp(async (browser, base) => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } }), erros = [];
  p.on('pageerror', (e) => erros.push(e.message));
  await p.goto(base + '/?demo=1'); await p.locator('#splash').waitFor({ state: 'hidden' });
  await p.evaluate(() => {
    const D = (n) => new Date(Date.now() - n * 864e5).toLocaleDateString('sv-SE');
    S.trades = []; S.lanc = []; S.days = {};
    S.ops = [0, 0, 1].map((n, i) => ({ id: 'mt' + i, s: 'XAUUSD', side: 'C', entry: '100', stop: '99', target: '', lots: 0.1, rk: 10, st: 'closed', dt: D(n) + 'T10:10', dtx: D(n) + 'T11:10', x: '101', res: i ? 20 : -10, cost: 0 }));
  });
  const texto = async () => { await p.waitForTimeout(1300); return p.evaluate(() => document.querySelector('#app').innerText); };
  await p.evaluate(() => DiarioRotas.navigate('home')); assert.doesNotMatch(await texto(), /Registre o primeiro trade/);
  await p.evaluate(() => DiarioRotas.navigate('dia'));
  const dia = await texto(); assert.doesNotMatch(dia, /Nenhum trade registrado|sem foto|sem dizer se seguiu/);
  await p.evaluate(() => DiarioRotas.navigate('ops'));
  const ops = await texto(); assert.match(ops, /XAUUSD/); assert.doesNotMatch(ops, /Nenhum trade encerrado hoje/);
  assert.equal(await p.evaluate(() => [...document.querySelectorAll('.dt975-trdesk')].some((e) => e.offsetWidth)), false, 'lista duplicada no celular');
  await p.evaluate(() => { tab = 'stats'; render(); }); assert.doesNotMatch(await texto(), /Registre ao menos dois trades|Ainda não há trades encerrados/);
  await p.evaluate(() => { tab = 'rev'; render(); }); assert.match(await texto(), /Seguiu as regras\s+–/);
  await p.evaluate(() => DiarioRotas.navigate('ops')); await p.waitForTimeout(900);
  await p.locator('.dt975-tr-row').first().click(); await p.waitForTimeout(400);
  assert.deepEqual(await p.evaluate(() => [tab, AV, /^mt\d$/.test(OX), S.trades.length]), ['ativos', 'op', true, 0]);
  assert.deepEqual(await p.evaluate(() => [regrasPct([{ rules: 's' }, { rules: 'n' }, { rules: '' }]), regrasPct([{ rules: '' }])]), [0.5, null]);
  assert.deepEqual(erros, []);
}));
