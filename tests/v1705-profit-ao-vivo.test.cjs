'use strict';
/* v1705 — Conferência com o Profit no pregão: o que estava diferente nas telas. */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const N = le('src/domains/core/13-diagnostico-e-relatorios.js'), T = le('src/terminal-pro-v1563.js');
const fn = (s, a, b) => { const i = s.indexOf(a); assert.ok(i >= 0, a); return s.slice(i, s.indexOf(b, i)); };

test('contagem do pregão vai até o fechamento da B3, não até a abertura de Nova York', () => {
  const w = {}; w.window = w; vm.createContext(w); vm.runInContext(le('src/shared/sessoes-mercado.js'), w); const S = w.DiarioSessoes, now = Date.parse('2026-12-23T10:20:00-03:00');
  vm.runInContext(fn(le('src/shared/barra-contexto.js'), 'function viradaDaFase', '\n  function dados'), w);
  assert.equal(S.context(now).mode, 'pregao'); assert.equal(new Date(S.nextTransition(now)).toISOString(), '2026-12-23T14:30:00.000Z', 'a próxima virada é a de Nova York');
  const f = w.viradaDaFase(S, now, 'pregao'); assert.notEqual(S.context(f).mode, 'pregao'); assert.ok(f > Date.parse('2026-12-23T16:50:00-03:00') && f <= Date.parse('2026-12-23T18:35:00-03:00'), new Date(f).toISOString());
});
test('Cotações no PC: IBOV e índices saem do Profit, com a hora do último negócio', () => {
  const q = { px: 165554.94, d1: -0.23, live: true, em: '2026-12-23T13:21:01.000Z' }, w = { bncQ: () => null, m606Vivo: ({ k }) => (k === 'IBOV' || k === 'WIN' ? q : null), m623Aberto: () => true, m606Sinal: (v) => String(v), m606Cls: () => '', M623_LOGO: {}, esc: String, cqNum: (v) => String(v), m623Hms: String, m624Tv: () => '', window: {} };
  vm.createContext(w); vm.runInContext(fn(N, 'function m623Linha', '\n/* v1054'), w);
  for (const k of ['IBOV', 'WIN']) { const h = w.m623Linha({ k, g: 'fut', s: 'BMFBOVESPA:' + k, px: 165639, d1: -0.18, em: '2026-12-23T13:03:31.000Z' }); assert.match(h, /165554\.94/); assert.match(h, /<time>2026-12-23T13:21:01/); assert.doesNotMatch(h, /165639/); }
});
test('DI: a variação compara Profit com Profit', () => {
  const w = { M606: { di: 'cot', v: { inclinacao: { hoje: 22.4, varBps: -1.3, r2: 13.4, r5: 13.6 }, di: [['DI1F28', 1, 13.57, 13.53], ['DI1F29', 2, 13.43, 13.37], ['DI1F31', 4, 13.595, 13.539], ['DI1F33', 6, 13.74, 13.69]].map(([k, anos, taxa, ant]) => ({ k, anos, taxa, ant, venc: '2031-01-02', bps: 5 })) } }, m606Vivo: ({ k }) => ({ px: { DI1F28: 13.57, DI1F29: 13.43, DI1F31: 13.595, DI1F33: 13.74 }[k], fec: { DI1F28: 13.58, DI1F29: 13.44, DI1F31: 13.585, DI1F33: 13.73 }[k], live: true }), window: {}, esc: String, cqNum: (v, d) => Number(v).toFixed(d), m606Sinal: (v, d, s) => (v > 0 ? '+' : '') + Number(v).toFixed(d) + s, m606Cls: () => '', m606Consulta: () => '' };
  vm.createContext(w); vm.runInContext(fn(N, 'function m606DiHtml', '\nfunction m606FedHtml'), w); const h = w.m606DiHtml();
  assert.match(h, /DI1F31[\s\S]*?13\.595%[\s\S]*?\+1</); assert.match(h, /DI1F28[\s\S]*?−1</); assert.doesNotMatch(h, /\+6</); assert.doesNotMatch(h, /-1\.3 bps/);
});
test('milho e boi usam o contrato vigente do Profit', () => {
  const w = { CQ: { owner: null, pf: { CCMFUT: { px: 72.4, em: new Date().toISOString() } }, saved: {} }, cqSessaoAberta: () => true, window: {} }; vm.createContext(w); vm.runInContext(fn(N, 'const cqPf = ', ',\n  cqPx') + ';globalThis.f=cqPf', w);
  assert.equal(w.f({ c: 'CCM', s: 'BMFBOVESPA:CCM1!', px: 67.69 }, 'fut').px, 72.4);
});
test('papel sem negócio não vira alerta de ponte parada', () => { const s = le('src/domains/core/17-fontes-e-balancos.js'); assert.match(s, /xe = ponteViva \? \[\] : quietos/); });
test('preço guardado há mais de 7 dias não aparece como atual', () => {
  const at = (d) => new Date(Date.now() - d * 864e5).toISOString(), w = { setTimeout, Date, Intl, document: { querySelectorAll: () => [], addEventListener() {} }, CQ: { d: { us: { itens: [{ s: 'NASDAQ:AAPL', c: 'AAPL', px: 356.27, horarioPreco: at(39) }, { s: 'NASDAQ:MSFT', c: 'MSFT', px: 458, horarioPreco: at(1) }] } }, pf: {}, saved: {} } }; w.window = w;
  vm.createContext(w); vm.runInContext(le('src/shared/preco-unico.js'), w); assert.equal(w.DiarioPreco.get('AAPL', 'US'), null); assert.equal(w.DiarioPreco.get('MSFT', 'US').px, 458);
});
test('Terminal: fechamento anterior do gráfico é o da cotação', () => {
  const w = { num: (x) => (x == null || !Number.isFinite(Number(x)) ? null : Number(x)) }; vm.createContext(w); vm.runInContext(fn(T, 'function antDaCotacao', '\n  function getLivePriceForSym'), w);
  assert.equal(w.antDaCotacao({ px: 165555, fec: 165937 }), 165937); assert.ok(Math.abs(w.antDaCotacao({ px: 165624, d1: -0.19 }) - 165939) < 5); assert.equal(w.antDaCotacao({ px: 10 }), null); assert.match(T, /cd\?\.prevDiario && cd\.prevClose > 0/);
});
test('Terminal recebe a conta e o Profit mesmo com SESS e CQ fora do window', () => {
  const w = { root: {} }; vm.createContext(w); vm.runInContext("let SESS={uid:'u',at:'t',exp:9},CQ={pf:{IBOV:{px:1}},saved:{PETR4:{px:2}}};const OPG={rows:[]};" + fn(le('src/navigation/terminal-launcher-v1563.js'), '  const contaDoApp', '\n  function pushAccountSync') + ';globalThis.f=buildAccountPayload', w);
  assert.equal(w.SESS, undefined, 'igual ao app real: não está no window'); const p = w.f(); assert.equal(p.user.uid, 'u'); assert.equal(p.edgeAt, 't'); assert.equal(p.profit.IBOV.px, 1); assert.equal(p.profitSaved.PETR4.px, 2);
});
