const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), { spawnSync } = require('node:child_process');
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), F = require('../src/operations/fiscal-stop-v1738.js'), X = require('../src/operations/raio-x-opcoes-v1738.js'), M = require('../src/operations/opcoes-mesa-v1518.js');
const perto = (a, b, f = 0.01) => assert.ok(Math.abs(a - b) <= f, `${a} ≠ ${b}`);
test('pontes: fiscal do stop e lista de opções (Python)', () => { const r = spawnSync('python3', [path.join(__dirname, 'v1738_pontes.py')], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); });
test('fiscal: quanto custou, quando a sorte ajudou e quando não dá para saber', () => {
  const b = { d: '2026-12-01', at: 'OURO', risco: 100, custos: 2, temStop: true }, mov = [['2026-12-01T10:00:00Z', 0]];
  let x = F.ler({ ...b, pl: -300, sv: { mov, tocou: true } }); assert.deepEqual([x.tipo, x.se, x.dif], ['retirou', -102, -198]);
  x = F.ler({ ...b, pl: 80, sv: { mov: [['a', 2580]], tocou: true } }); assert.deepEqual([x.tipo, x.dif], ['afastou', 182]);
  x = F.ler({ ...b, pl: 80, sv: { mov, tocou: false } }); assert.deepEqual([x.se, x.dif], [80, 0]);
  x = F.ler({ ...b, pl: 80, sv: { mov, tocou: null } }); assert.equal(x.dif, null);
  assert.equal(F.ler({ ...b, pl: -105 }).tipo, 'ok', 'escorregão pequeno não é indisciplina'); assert.equal(F.ler({ ...b, pl: -150 }).tipo, 'passou'); assert.equal(F.ler({ ...b, risco: null, temStop: false, pl: 5 }).tipo, 'sem');
  const r = F.resumo([F.ler({ ...b, pl: -300, sv: { mov, tocou: true } }), F.ler({ ...b, pl: 80, sv: { mov, tocou: null } }), F.ler({ ...b, pl: 10 })]); assert.deepEqual([r.n, r.ruins, r.sabidos, r.abertos, r.dif], [3, 2, 1, 1, -198]);
});
test('fiscal pelo arquivo do Profit: só conta stop mais longe que o primeiro', () => {
  const o = (h, stop) => ({ em: '2026-12-01T' + h, stop });
  assert.deepEqual(F.doProfit(160000, 'C', [o('10:00', 159800), o('10:05', 159900), o('10:10', 160100)]).mov, []);
  assert.deepEqual(F.doProfit(160000, 'C', [o('10:05', 159600), o('10:00', 159800)]).mov, [['2026-12-01T10:05', 159600]]);
  assert.deepEqual(F.doProfit(160000, 'V', [o('10:00', 160200), o('10:05', 160500)]).mov.length, 1); assert.equal(F.doProfit(160000, 'C', []), null);
});
test('opções: os três efeitos somam o resultado e batem com casos em que só um deles existe', () => {
  const r = Math.log(1.15), venc = '2027-01-15', a = '2026-12-01T11:00', T = (d) => (Date.parse(venc + 'T17:00') - Date.parse(d)) / (365 * 864e5);
  const op = (S1, dtx, vol1, lado = 'C') => { const p0 = M.bs(40, 41, T(a), r, 0.32, 'C'), p1 = M.bs(S1, 41, T(dtx), r, vol1, 'C'); return { p0, p1, x: X.decompor({ pernas: [{ tp: 'C', lado, k: 41, venc, pr: p0, q: 100 }], lado, entrada: p0, saida: p1, qtd: 100, S0: 40, S1, dt: a, dtx, r }) }; };
  let c = op(42, a, 0.32); perto(c.x.direcao, (c.p1 - c.p0) * 100); perto(c.x.tempo, 0); perto(c.x.vol, 0);
  c = op(40, '2026-12-20T11:00', 0.32); perto(c.x.tempo, (c.p1 - c.p0) * 100); assert.ok(c.x.tempo < 0); perto(c.x.direcao, 0);
  c = op(40, a, 0.4); perto(c.x.vol, (c.p1 - c.p0) * 100); assert.ok(c.x.vol > 0);
  c = op(43, '2026-12-20T11:00', 0.26, 'V'); perto(c.x.direcao + c.x.tempo + c.x.vol, c.x.total); perto(c.x.total, -(c.p1 - c.p0) * 100); assert.ok(c.x.direcao < 0 && c.x.tempo > 0 && c.x.vol > 0);
  perto(c.x.iv1, 0.26, 1e-3); perto(c.x.outros, 0);
  const pó = X.decompor({ pernas: [{ tp: 'P', lado: 'V', k: 38, venc, pr: 0.9, q: 100 }], lado: 'V', entrada: 0.9, saida: 0, qtd: 100, S0: 40, S1: 39, dt: a, dtx: venc + 'T17:00', r, custos: 1 }); perto(pó.total, 89); perto(pó.direcao + pó.tempo, 90); assert.equal(pó.iv1, null);
  assert.match(X.decompor({ pernas: [{ tp: 'C', lado: 'C', k: 41, venc, pr: 1, q: 1 }], lado: 'C', entrada: 1, saida: 1, qtd: 1, S0: 40, dt: a, dtx: a, r }).erro, /na saída/); assert.match(X.decompor({ pernas: [{ tp: 'C', lado: 'C', k: 30, venc, pr: 1, q: 1 }], lado: 'C', entrada: 1, saida: 1, qtd: 1, S0: 40, S1: 40, dt: a, dtx: a, r }).erro, /não combina/);
});
test('grade parada não passa por atual e vencimentos não se misturam', () => {
  const s = ler('src/domains/core/09-operacoes-e-estudos.js'), i = s.indexOf('function opgPorVenc'), j = s.indexOf('/** Data do último fechamento da B3'), c = vm.createContext({ op18Hoje: () => '2026-12-26', diasMais: () => '2026-12-22', Date, Number, String }); vm.runInContext(s.slice(i, j) + ';this.f=opgFrescas', c);
  const g = (ativo, updated_at, series = []) => ({ ativo, updated_at, series });
  assert.deepEqual([...c.f([g('PETR4', '2026-12-26T17:14:22Z'), g('ITUB4', '2026-12-15T22:46:17Z'), g('VALE3', '2026-12-23T20:00:00Z')], '2026-12-23')].map((x) => x.ativo), ['PETR4', 'VALE3']); assert.equal(c.f([g('ITUB4', '2026-12-15T22:46:17Z')], '').length, 0);
  assert.deepEqual([...c.f([g('PETR4', '2026-12-26T17:14:22Z', [{ m: '2027-01', v: '2027-01-08' }, { m: '2027-01', v: '2027-01-15' }])], '')[0].series].map((x) => x.m), ['2027-01-08', '2027-01-15']);
});
test('aviso do stop: servidor entrega só alerta recente e só ao dono', async () => {
  const { alertasStopV1738: f } = await import('../cloudflare/diario-sync/interno-v1245.mjs'), u = '11111111-1111-4111-8111-111111111111', em = new Date().toISOString();
  const db = { prepare: (q) => ({ bind: (...a) => ({ all: async () => { assert.match(q, /owner IN \(\?\)/); assert.deepEqual(a.slice(0, 2), ['conta_mt5', u]); return { results: [{ owner: u, payload: JSON.stringify({ saldo: 999, alertas: [{ id: 'a'.repeat(14), em, titulo: 'T', corpo: 'C' }, { id: 'b'.repeat(14), em: '2026-01-01T00:00:00Z', titulo: 'velho' }] }) }] }; } }) }) };
  assert.deepEqual(await f(db, [u, 'x'], ''), [{ user_id: u, id: 'a'.repeat(14), em, titulo: 'T', corpo: 'C' }]); assert.deepEqual(await f(db, [], ''), []);
  assert.match(ler('cloudflare/diario-sync/worker-v1245.mjs'), /async alertasStop/); assert.match(ler('supabase/functions/notificar/index.ts'), /stops: async/); assert.match(ler('src/domains/core/07-conta-e-integracoes.js'), /e\("stp"/);
  const { atenderProfitV1245: at } = await import('../cloudflare/diario-radar/profit-cloudflare-v1245.mjs'), url = `https://vdzwydizostutukppcsj.supabase.co/rest/v1/conta_mt5?select=*&user_id=in.(${u})&updated_at=gte.${em}`;
  assert.deepEqual(await (await at(url, {}, { sync: { alertasStop: async (l) => [{ user_id: l[0] }] } })).json(), [{ user_id: u }]); assert.deepEqual(await (await at(url, {}, {})).json(), []);
});
test('scripts novos na página e no offline', () => { for (const f of ['fiscal-stop-v1738', 'raio-x-opcoes-v1738']) for (const p of ['src/index.html', 'src/service-worker.js']) assert.ok(ler(p).includes(`src/operations/${f}.js`), p); });
test('celular: aviso do stop sai só para o dono, uma vez, em qualquer dia, e respeita o botão', async () => {
  const { stripTypeScriptTypes } = require('node:module'), url = (js) => 'data:text/javascript;base64,' + Buffer.from(js).toString('base64'), N = 'supabase/functions/notificar/', v = await import(url(stripTypeScriptTypes(ler(N + 'avisos-vivos.ts')).replace("'./alertas-preco.ts'", JSON.stringify(url(stripTypeScriptTypes(ler(N + 'alertas-preco.ts')))))));
  const agoraMs = Date.parse('2026-12-27T03:10:00Z'), al = (id, user_id, ha) => ({ id, user_id, em: new Date(agoraMs - ha * 6e4).toISOString(), titulo: 'T', corpo: 'c' });
  const roda = async (stp) => { const o = []; await v.avisosVivos({ subs: [{ id: 'a', user_id: 'u' }], dia: '2026-12-27', agora: 10, semana: 'Sun', pregao: false, agoraMs, prefs: () => ({ on: { stp }, abertos: [], olho: [], opc: [], opa: [], ivh: {}, alc: [] }), enviar: async (...a) => { o.push(a[1]); return true; }, stops: async () => [al('x', 'u', 3), al('y', 'outro', 3), al('z', 'u', 40)], f: {} }); return o; };
  assert.deepEqual(await roda(true), ['stp|x']); assert.deepEqual(await roda(false), []);
});
const { withApp } = require('./helpers/app.cjs');
for (const [w, h] of [[390, 844], [1440, 900]]) test('telas em ' + w + ' px: fiscal, raio-X, preço na saída e grade misturada', { timeout: 120000 }, () => withApp(async (b, base) => {
  const p = await b.newPage({ viewport: { width: w, height: h } }), erros = []; p.on('pageerror', (e) => erros.push(e.message)); await p.route('https://**', (r) => r.abort());
  await p.goto(base + '/?demo=1'); await p.locator('#splash').waitFor({ state: 'hidden' }); await p.waitForFunction(() => window.DIARIO_PRONTO === true);
  await p.evaluate(() => {
    S.ops = [{ id: 'mt1', s: 'XAUUSD', side: 'C', entry: '2600', stop: '2594', lots: 0.1, rk: 60, st: 'closed', dt: '2026-12-01T10:00', dtx: '2026-12-01T12:00', x: '2580', res: -201, cost: 1, sv: { mov: [['a', 0]], tocou: true } }];
    const o = (id, x) => ({ id, tipo: 'O', ativo: 'PETRA41', sub: 'PETR4', side: 'C', ot: 'C', strike: '41', venc: '2027-01-15', entry: '1.66', exit: x, qty: '1000', pv: '1', spot: '40', spotx: x ? '43' : '', dt: '2026-12-01T11:00', dtx: x ? '2026-12-20T15:00' : '', rules: 's' });
    S.trades.push(o('oa', ''), o('of', '2.74')); tab = 'ativos'; render();
  });
  const fs = await p.locator('.fs38').first().innerText(); assert.match(fs, /tirou o stop/); assert.match(fs, /140,00 a mais do que o combinado/);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), w); assert.ok(await p.evaluate(() => [...document.querySelectorAll('.fs38-t')].every((t) => t.scrollWidth <= t.clientWidth + 1)), 'tabela cabe na tela');
  await p.evaluate(() => { tab = 'opc'; XV.O = 'an'; render(); }); assert.match(await p.locator('[aria-label="Raio-X das opções"]').innerText(), /direção do ativo/i);
  assert.match(await p.evaluate(() => { FX = { id: 'of' }; const h = fxHtml(); FX = null; return h; }), /Raio-X da opção[\s\S]*foi de 40,00 para 43,00/);
  assert.ok(await p.evaluate(() => { T = { ...S.trades.find((t) => t.id === 'oa') }; const h = qsheet(); T = null; return h.includes('name="spotx"') && h.includes('Preço de PETR4 na saída'); }));
  const g = await p.evaluate(() => {
    const hj = op18Hoje(), s = (c, v) => ({ c, t: 'C', k: 40, m: v.slice(0, 7), v, b: 1, a: 1.1, n: 5 }); OPG.brutas = [{ ativo: 'PETR4', spot: 41, updated_at: new Date().toISOString(), series: [s('PETRA40', '2099-01-15')] }, { ativo: 'ITUB4', spot: 37, updated_at: '2026-12-15T22:00:00Z', series: [s('ITUBA40', '2099-01-15')] }];
    OP18.idx = { dia: hj, j: { data: hj, ativos: { ITUB4: {}, PETR4: {} } } }; OP18.b3.ITUB4 = { dia: hj, g: { ativo: 'ITUB4', spot: 38, origem: 'b3', data: hj, series: [s('ITUBA40', '2099-01-15')] } }; OPG.rows = opgFrescas(OPG.brutas, hj); OPG.a = 'ITUB4'; const a = opgHtml(); OPG.a = 'PETR4'; return [OPG.rows.length, a, opgHtml()];
  });
  assert.equal(g[0], 1); assert.match(g[1], /FECHADO<\/b> · A ponte do Profit não está mandando ITUB4/); assert.match(g[2], /Opções de PETR4/); assert.doesNotMatch(g[2], /não está mandando/); assert.match(g[2], /data-opga="ITUB4"/);
  assert.deepEqual(erros, []);
}));
