'use strict';
// v1843: revisão da semana, leitura da opção aberta, toque que não se perde no Mentor e prova com casos difíceis.
const test = require('node:test'), assert = require('node:assert/strict'), { withApp } = require('./helpers/app.cjs');
globalThis.DiarioFiscalStop = require('../src/operations/fiscal-stop-v1741.js');
const M = (globalThis.DiarioMeusTrades = require('../src/shared/meus-trades-v1838.js')), R = (globalThis.DiarioRevisaoSemana = require('../src/shared/revisao-semana-v1843.js')), O = (globalThis.DiarioOpcaoAberta = require('../src/operations/opcao-aberta-v1843.js')), B = require('../src/operations/opcoes-mesa-v1518.js'), HOJE = '2027-01-08';
const K = { pctr: 150, maxTr: 3, qn: 4, qs: 2, slWIN: 300, slWDO: 10, semAum: 1, pausaMin: 15 };
const T = (d, a, z, pl, q = 4, x = {}) => ({ d, dt: `${d}T${a}`, dtx: `${d}T${z}`, at: 'WIN', ativo: 'WING27', tipo: 'D', side: 'C', setup: 'A', err: '', pl, q, ent: 130000, st: 129800, ...x });
test('entende semana e opção aberta sem roubar pergunta de mercado', () => {
  const tp = (q) => M.interpretar(q, HOJE)?.tipo; for (const q of ['Como foi minha semana?', 'Faça a revisão da semana', 'resumo da minha semana', 'minha semana passada foi boa?']) assert.equal(tp(q), 'semana', q);
  for (const q of ['Como estão minhas opções abertas?', 'como está minha PETRA421?', 'leia minha trava', 'Tenho uma call aberta, e agora?']) assert.equal(tp(q), 'opcao', q);
  for (const q of ['Como foi a semana do Ibovespa?', 'Resumo da semana do mercado', 'O que é uma opção?', 'Qual o interesse em opções abertas da PETR4?', 'PETRA421 está cara?', 'Quais opções da VALE3 vencem em janeiro?']) assert.ok(!['semana', 'opcao'].includes(tp(q)), q);
  assert.equal(tp('Quanto ganhei com opções este mês?'), 'trades');
});
test('semana: cada regra do plano, e a operação conta uma vez só', () => {
  const d = '2027-01-04', F = R.foraDoPlano([T(d, '10:00', '10:10', -100), T(d, '10:12', '10:30', -80), T(d, '11:00', '11:10', 40, 8), T(d, '12:00', '12:10', -60), T('2027-01-05', '10:00', '11:00', 50), T('2027-01-05', '10:30', '10:40', 20, 1)], K);
  assert.deepEqual(F.map((f) => [f.x.dt.slice(11), f.regras.join()]), [['10:12', 'pausa'], ['11:00', 'contratos'], ['12:00', 'entradas'], ['10:30', 'aumento']]); assert.equal(F[1].custo, 20); // 8 contratos com plano de 4: metade
  const s = R.foraDoPlano([T(d, '10:00', '10:10', -640), T(d, '13:00', '13:10', 90)], K); assert.deepEqual(s.map((f) => f.regras.join()), ['limite']); // 160 por contrato passou de 150
  assert.deepEqual(R.foraDoPlano([T(d, '10:00', '10:10', -100, 3, { st: 129600 })], K).map((f) => f.regras.join()), ['contratos'], 'stop de 400 pontos pede 2 contratos'); assert.deepEqual(R.foraDoPlano([T(d, '10:00', '10:10', -100, 9)], {}), [], 'sem plano não se cobra regra');
});
test('semana: resultado sem o que saiu do plano fecha com a soma', () => {
  const L = [T('2027-01-04', '10:00', '10:10', 200), T('2027-01-04', '11:00', '11:10', -50), T('2027-01-04', '12:00', '12:10', 30), T('2027-01-04', '13:00', '13:10', -90), T('2026-12-29', '10:00', '10:10', 10)], a = R.analisar({ L, K, ...R.semanaDe(HOJE) }), f = R.frases(a);
  assert.equal(a.n, 4); assert.equal(a.total, 90); assert.equal(a.custoFora, -90); assert.match(f.fora, /Sem ela, a semana ficaria em \+R\$\s180,00/); assert.match(f.antes, /\+R\$\s10,00 em 1 operação/); assert.match(f.aviso, /amostra pequena/);
  const r = M.responder('como foi minha semana?', { hoje: HOJE, trades: () => L, planoSemana: () => ({}) }); assert.match(r.resposta_direta, /ainda não gravou o seu plano/); assert.match(M.responder('como foi minha semana?', { hoje: '2027-01-11', trades: () => L, planoSemana: () => K }).titulo, /04\/01 a 10\/01/, 'segunda sem trade mostra a semana passada');
});
const r = Math.log(1.1375), V = '2027-01-15', t0 = '2026-12-10T11:00', t1 = '2027-01-02T10:00', pz = (d) => (Date.parse(V + 'T17:00') - Date.parse(d)) / 864e5 / 365, bs = (S, k, d, iv) => B.bs(S, k, pz(d), r, iv, 'C');
const op = (L, lado = 'C', S1 = 41.8) => { const P = L.map(([lado, k]) => ({ tp: 'C', lado, k, venc: V, pr: bs(40, k, t0, 0.35), q: 1000, atual: bs(S1, k, t1, 0.3) })), liq = P.reduce((a, p) => a + (p.lado === 'V' ? -1 : 1) * p.pr, 0); return { o: O.ler({ pernas: P, lado, entrada: Math.abs(liq), qtd: 1000, mult: 1, S0: 40, S1, dt: t0, agora: t1, r, custos: 0 }), liq }; };
test('opção aberta: o passado soma o resultado e o vencimento bate com a conta à mão', () => {
  const { o, liq } = op([['C', 41]]); assert.ok(Math.abs(o.passado.direcao + o.passado.tempo + o.passado.vol + o.passado.outros - o.pl) < 0.01); assert.ok(Math.abs(o.empates[0] - (41 + liq)) < 0.01); assert.ok(Math.abs(o.perdaMax + liq * 1000) < 0.01); assert.equal(o.ganhoMax, null);
  assert.ok(Math.abs(o.parado - (0.8 - liq) * 1000) < 0.01); assert.ok(Math.abs(o.amanha - (B.bs(41.8, 41, pz(t1) - 1 / 365, r, 0.3, 'C') - bs(41.8, 41, t1, 0.3)) * 1000) < 0.5); assert.ok(o.amanha < 0 && o.sobe > 0 && o.cai < 0 && o.volMenos < 0);
});
test('trava tem ganho e perda com teto; vendida sem cobertura não', () => {
  const t = op([['C', 41], ['V', 44]]).o; assert.ok(Math.abs(t.ganhoMax - t.perdaMax - 3000) < 0.01); const v = op([['V', 44]], 'V').o; assert.equal(v.perdaMax, null); assert.match(O.frases(v).perda, /não tem limite/); assert.ok(v.amanha > 0);
  assert.match(O.ler({ pernas: [{ tp: 'C', lado: 'C', k: 41, venc: '2026-12-18', pr: 1, q: 100, atual: 1 }], S1: 40, qtd: 100, agora: t1, dt: t0, r }).erro, /já venceu/); assert.match(O.ler({ pernas: [{ tp: 'C', lado: 'C', k: 41, venc: V, pr: 1, q: 100, atual: null }], S1: 40, qtd: 100, agora: t1, dt: t0, r }).erro, /sem preço/);
  assert.doesNotMatch(JSON.stringify(O.responder({}, [{ nome: 'X', x: t }])).replace(/não diz a chance/, ''), /chance|probabilidade/);
});
test('prova: casos difíceis no fim, com nota própria, e os antigos iguais', async () => {
  const P = require('../cloudflare/diario-screeners/prova/prova.json'), G = require('../cloudflare/diario-screeners/prova/gabarito.json'), { corrigir } = await import('../scripts/prova-aurea.mjs'); assert.equal(P.casos.length, 32); assert.deepEqual(P.casos.slice(24).map((c) => c.nivel), Array(8).fill('tecnica')); assert.deepEqual(P.casos.slice(14, 24).map((c) => c.nivel), Array(10).fill('dificil'));
  const c = corrigir(G, P.casos.map((x) => ({ caso: x.id, prova: Object.fromEntries(Object.entries(G.casos[x.id].q).map(([q, [l]]) => [q, G.casos[x.id].nivel ? 'n' : l])) }))); assert.equal(c.nivel.base.nota, 100); assert.ok(c.nivel.dificil.nota < 30, 'marcar "n" em tudo não pode render nota');
});
test('no app: cartão da semana, leitura da opção e o toque no Mentor', { timeout: 120000 }, async () => withApp(async (b, base) => {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } }); await p.route('https://**', (x) => x.abort()); await p.goto(base + '/?demo=1'); await p.waitForFunction(() => window.DIARIO_PRONTO === true); await p.waitForTimeout(800);
  await p.evaluate(() => { const seg = DiarioRevisaoSemana.semanaDe(loc().slice(0, 10), false).de, D = (i) => DiarioMeusTrades.util.somaDias(seg, i); S.ax.trava = { on: 1, turno: 0, maxTr: 1, qn: 4, pausaMin: 0 };
    S.trades = [[130400, '10:00'], [129800, '11:00']].map(([x, h], i) => ({ id: 'w' + i, tipo: 'D', ativo: 'WING27', side: 'C', entry: 130000, exit: x, stop: 129800, qty: 1, pv: 0.2, cost: 0, dt: D(0) + 'T' + h, dtx: D(0) + 'T' + h }));
    S.trades.push({ id: 'op1', tipo: 'O', ativo: 'PETRA421', sub: 'PETR4', side: 'C', ot: 'C', strike: 41, venc: D(18), entry: 1.54, qty: 1000, pv: 1, cost: 0, spot: 40, dt: D(-20) + 'T11:00' }); OPG.rows = [{ ativo: 'PETR4', spot: 41.8, updated_at: new Date().toISOString(), series: [{ c: 'PETRA421', t: 'C', k: 41, v: D(18), m: D(18), b: 1.5, a: 1.54 }] }]; RP = 'w0'; tab = 'rev'; render(); });
  await p.waitForFunction(() => /Sem ela, a semana ficaria em/.test(document.querySelector('[data-semana-aurea]')?.textContent || '')); await p.evaluate(() => fxAbre('op1')); await p.waitForFunction(() => /Para empatar no vencimento/.test(document.querySelector('[data-opcao-aberta]')?.textContent || ''));
  assert.match(await p.evaluate(async () => { await ecoPergunta('como está minha PETRA421?', {}); return ECO.l.at(-1).r.resposta_direta + ECO.l.at(-1).privado; }), /vence em .*true$/);
  await p.evaluate(() => { fxFecha(); tab = 'estudos'; ESV = 'aul'; render(); }); await p.locator('[data-tp-aula-sub="mentor"]').click(); await p.locator('.tp-pdf > summary').click(); await p.waitForTimeout(1500); await p.locator('[data-tp-pdf-theme]').fill('x'); await p.locator('[data-tp-pdf-last]').fill('2');
  const s = p.locator('[data-tp-pdf-form] button[type="submit"]'); await s.scrollIntoViewIfNeeded(); const q = await s.boundingBox(); await p.mouse.move(q.x + 9, q.y + 9); await p.mouse.down(); await p.evaluate(() => TecnicaPratica.view.refresh()); await p.waitForTimeout(100); await p.mouse.up();
  await p.waitForFunction(() => document.querySelector('[data-tp-pdf-status]')?.textContent, null, { timeout: 5000 }); // antes, o toque se perdia e a mensagem ficava vazia
  await p.locator('[data-tp-pdf-theme]').fill(''); await p.keyboard.type('on'); await p.evaluate(() => TecnicaPratica.view.refresh()); await p.keyboard.type('das'); assert.equal(await p.locator('[data-tp-pdf-theme]').inputValue(), 'ondas');
  await p.evaluate(() => render()); await p.keyboard.type(' de elliott'); assert.equal(await p.locator('[data-tp-pdf-theme]').inputValue(), 'ondas de elliott', 'redesenho da tela inteira não tira o campo de quem digita');
  await p.evaluate(() => { window.zz = document.getElementById('tp-root'); EN.ok = false; EN.busy = 0; enCarrega(); }); await p.waitForFunction(() => EN.ok); await p.waitForTimeout(200); assert.ok(await p.evaluate(() => window.zz === document.getElementById('tp-root')), 'lições de inglês chegando não redesenham a aba Aulas');
}));
