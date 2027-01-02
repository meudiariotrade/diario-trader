'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { withApp } = require('./helpers/app.cjs');
globalThis.DiarioFiscalStop = require('../src/operations/fiscal-stop-v1741.js');
const M = require('../src/shared/meus-trades-v1838.js'), PL = { pctr: 150, qn: 4, qs: 2, slWIN: 300, slWDO: 10, semAum: 1, maxTr: 3, perdaCtr: 0, abertos: [] };
const r = (q, pl = {}, R = {}) => M.responder(q, { hoje: '2027-01-04', trades: () => [], fiscal: () => [], risco: () => ({ plano: { ...PL, ...pl }, limDono: false, cap: 10000, pct: 2, risco: 200, lim: 600, perda: 0, aberto: 0, semStop: 0, ntr: 0, nd: 3, motivos: [], pausaMin: 0, noticia: null, agendaOk: true, ...R }) });
test('lê o plano escrito em português', () => {
  assert.deepEqual(M.lerPlano(M.EX_PLANO), { pctr: 150, maxTr: 3, slWIN: 300, slWDO: 10, qs: 2, qn: 4, semAum: 1 });
  assert.deepEqual(M.lerPlano('meu plano: 100 reais por contrato, 2-3 entradas, 5 contratos'), { pctr: 100, maxTr: 3, qn: 5 });
  assert.equal(M.interpretar('O dólar atrapalha meu plano de comprar ações?', '2027-01-04'), null); assert.equal(M.interpretar('Qual é o meu plano?', '2027-01-04').tipo, 'plano');
});
test('o plano por contrato vale no lugar da porcentagem do capital', () => {
  const a = r('vou comprar WIN a 130.500, stop 130.200, 4 contratos'); // 300 pts = R$ 60 por contrato, R$ 240 no total: passaria de 2%
  assert.equal(a.resposta_direta, 'Dentro do seu plano.'); assert.doesNotMatch(a.fatos.join(' '), /2% de/);
});
test('stop largo pede menos contratos', () => {
  const a = r('vou comprar WIN a 130.500, stop 130.100, 4 contratos'); assert.equal(a.resposta_direta, 'Fora do seu plano.'); assert.match(a.resumo, /stop é largo \(400 pontos; o limite é 300\).*2 contratos/); assert.match(a.o_que_observar.join(' '), /cabem 2 contratos/);
  assert.equal(r('vou comprar WIN a 130.500, stop 130.100, 2 contratos').resposta_direta, 'Dentro do seu plano.');
});
test('perda do dia por contrato: conta o que já foi e diz o stop máximo', () => {
  const a = r('vou comprar WIN a 130.500, stop 130.200, 1 contrato', { perdaCtr: 110 }); assert.equal(a.resposta_direta, 'Fora do seu plano.'); assert.match(a.o_que_observar.join(' '), /stop máximo que cabe agora é de 200 pontos/);
  assert.match(r('vou comprar WIN a 130.500, stop 130.200, 1 contrato', { perdaCtr: 150 }).o_que_observar.join(' '), /Pare por hoje/);
});
test('não aumentar com o trade aberto, só no mesmo ativo; ação não usa o plano de contrato', () => {
  assert.match(r('vou comprar WIN a 130.500, stop 130.400, 1 contrato', { abertos: ['WIN'] }).resumo, /não aumentar contratos/); assert.equal(r('vou comprar WIN a 130.500, stop 130.400, 1 contrato', { abertos: ['WDO'] }).resposta_direta, 'Dentro do seu plano.');
  assert.match(r('vou comprar PETR4 a 40, stop 39, 100 ações').fatos.join(' '), /2% de/);
});
test('sem plano, ensina a gravar, e nada aponta para tela que saiu do menu', () => {
  const a = r('vou comprar WIN a 130.500, stop 130.300, 1 contrato', { pctr: 0, qn: 0, qs: 0, slWIN: 0, slWDO: 0 }, { risco: 0, lim: 0 }); assert.match(a.resposta_direta, /Falta gravar o seu plano/); assert.match(a.o_que_observar.join(' '), /Meu plano: R\$/); assert.doesNotMatch(JSON.stringify(a), /tela Contratos/);
});
test('no app: grava pela Áurea, usa nas contas do dia e não afrouxa com o dia travado', { timeout: 90000 }, async () => withApp(async (b, base) => {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } }); await p.route('https://**', (x) => x.abort()); await p.goto(base + '/?demo=1'); await p.waitForFunction(() => window.DIARIO_PRONTO === true);
  const o = await p.evaluate(async (ex) => {
    const o = {}; S.ax.trava = { turno: 0 }; delete S.ax.travaNova; S.ax['ct.cap'] = 0; const d = loc().slice(0, 10); S.trades = S.trades.filter((t) => !isOpen(t) && !String(t.dtx || t.dt).startsWith(d)); S.ops = (S.ops || []).filter((x) => x.st !== 'open'); delete (S.days[d] || {}).maxP; S.prop = {};
    await ecoPergunta(ex, {}); o.g = ECO.l.at(-1).r.resposta_direta; o.c = trCfg().pctr; o.lim0 = travaEstado().c.lim;
    const t = (h, x) => S.trades.push({ id: 't' + h, tipo: 'D', ativo: 'WINZ26', side: 'C', entry: 130000, exit: x, stop: 129700, qty: 2, pv: 0.2, cost: 0, dt: d + 'T' + h, dtx: d + 'T' + h });
    t('10:00', 129700); o.lim = travaEstado().c.lim; await ecoPergunta('vou comprar WIN a 130.500, stop 130.000, 2 contratos', {}); o.r = ECO.l.at(-1).r.fatos.join(' ');
    t('10:30', 129400); o.trav = travaEstado().travado; await ecoPergunta('meu plano: 900 reais por contrato', {}); o.a = ECO.l.at(-1).r.resposta_direta; o.c2 = trCfg().pctr; o.nova = S.ax.travaNova?.cfg.pctr; return o;
  }, M.EX_PLANO);
  assert.match(o.g, /Plano gravado/); assert.equal(o.c, 150); assert.equal(o.lim0, 600); assert.equal(o.lim, 300); assert.match(o.r, /já foram R\$\s60,00/); assert.equal(o.trav, true); assert.match(o.a, /só vale amanhã/); assert.equal(o.c2, 150); assert.equal(o.nova, 900);
}));
