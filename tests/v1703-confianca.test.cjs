'use strict';
/* v1703 — Conferência de todas as ações, trava de mudança brusca, selo da origem e Escolhas do app. */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const RAIZ = path.join(__dirname, '..'), le = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const F = require('../src/shared/dados-certificados-v1699.js'), C = require('../src/shared/carteiras-modelo-v1703.js'), V = require('../scripts/cvm-12m.cjs'), S = require('../scripts/sec-12m.cjs'), X = require('./fixtures/v1702-eua.json');
const hoje = '2026-12-23';

test('voto: só acusa a leitura oficial quando as duas outras fontes concordam entre si', async () => {
  const M = await import('../scripts/conferencia-geral.mjs');
  assert.equal(M.votar(100, 102, 300), 'igual'); assert.equal(M.votar(100, 150, 101), 'confirma'); assert.equal(M.votar(100, 150, 152), 'sozinho');
  assert.equal(M.votar(100, 150, 220), 'cada_um'); assert.equal(M.votar(100, null, 100), 'sem'); assert.equal(M.votar(null, 1, 1), null);
  assert.equal(M.quatro({ quarterlyTotalRevenue: { '2026-09-30': 4, '2026-06-30': 3, '2026-03-31': 2, '2025-12-31': 1 } }, '2026-09-30'), 10);
  assert.equal(M.quatro({ quarterlyTotalRevenue: { '2026-09-30': 4, '2026-06-30': 3, '2025-12-31': 1 } }, '2026-09-30'), null, 'falta trimestre: não soma');
});
test('dívida da Allos: linhas-padrão zeradas usam as outras linhas de dívida, sem contar duas vezes', () => {
  assert.equal(V.dividaDe({ div: 0, at: 1000, dx: { '2.02.01.02': 60, '2.02.01.02.01': 40, '2.01.05.02': 10 } }), 70);
  assert.equal(V.dividaDe({ div: 0, at: 1000, dx: {} }, 0), 0); assert.equal(V.dividaDe({ div: 0, at: 1000, dx: {} }, 90), null, 'paga juros sem dívida: vazio, não zero'); assert.equal(V.dividaDe({ div: 5, dx: { a: 9 } }), 5);
});
test('trava: número que muda muito sem documento novo fica retido e só passa depois de confirmar', () => {
  const a = { ate: '2026-09-30', doc: 'x', v: 1, luc: 100, lucc: 100, rec: 1000, pl: 500 }, o = { hoje, mesmaColeta: true };
  let r = F.travar(a, { ...a, luc: 160, lucc: 160 }, o); r = r.reg || r; assert.equal(r.lucc, 100); assert.equal(r.ret.n, 1);
  for (let i = 0; i < 4 && r.ret; i++) { r = F.travar(r, { ...a, luc: 160, lucc: 160 }, { ...o, hoje: '2026-12-2' + (4 + i) }); r = r.reg || r; } assert.equal(r.lucc, 160, 'confirmado, entra');
  let n = F.travar(a, { ...a, doc: 'y', ate: '2026-12-31', luc: 160, lucc: 160 }, o); n = n.reg || n; assert.equal(n.lucc, 160, 'documento novo entra na hora'); assert.ok(!n.ret);
});
test('Fiscal: conta que ficou sozinha tira o indicador da tela; receita não reprova banco', () => {
  const ap = (t, cf) => F.aplicarUS(X.linhas[t], null, F.fichaUS(t, { ...X.contas[t], cf }), { hoje });
  const n = ap('AAPL', { lucc: 'sozinho' }), b = ap('AAPL', { lucc: 'igual' }); assert.ok(b.pl > 0); assert.notEqual(n.pl, b.pl); assert.ok(n.fiscal.sec.includes('pl'), 'v1704: entra o número das duas fontes, marcado'); assert.ok(n.fiscal.fora > b.fiscal.fora); assert.equal(n.pvp, b.pvp, 'o que não depende do lucro continua');
  assert.equal(ap('JPM', { rec: 'sozinho' }).fiscal.fora, ap('JPM', {}).fiscal.fora);
});
test('EUA: guarda as outras receitas oficiais para a terceira fonte apontar a certa', () => {
  const t = (a, b, c) => [['2025-01-01', '2025-12-31', a, '10-K', '2026-02-10'], ['2026-01-01', '2026-09-30', b, '10-Q', '2026-11-01'], ['2025-01-01', '2025-09-30', c, '10-Q', '2025-11-01']].map(([start, end, val, form, filed], i) => ({ start, end, val, form, filed, accn: '0000000001-26-00000' + i }));
  const f = { 'us-gaap': Object.fromEntries(Object.entries({ Assets: [{ end: '2026-09-30', val: 9e9, form: '10-Q', filed: '2026-11-01', accn: '0000000001-26-000009' }], NetIncomeLoss: t(100e6, 90e6, 70e6), RevenueFromContractWithCustomerExcludingAssessedTax: t(2000e6, 1700e6, 1500e6), Revenues: t(1700e6, 1400e6, 1250e6) }).map(([k, l]) => [k, { units: { USD: l } }])) }, c = S.conta(f);
  assert.equal(c.rec, 2200e6); assert.equal(c.alt[0][0], 1850e6);
});

const linha = (tk, o = {}) => ({ ticker: tk, empresa: tk, setor: 'S' + tk.charCodeAt(0) % 5, preco_referencia: 10, liquidez_diaria_brl: 1e8, fiscal: { ate: '2026-09-30' }, pl: 8, score_quant_br: 50, ...o });
const rows = Array.from({ length: 40 }, (_, i) => linha(String.fromCharCode(65 + i % 26) + 'AB' + String.fromCharCode(65 + Math.floor(i / 26)) + '3', { score_quant_br: 100 - i, setor: 'S' + i % 6 }));
test('carteiras: 10 ações, até 3 por setor, uma classe por empresa e só com balanço oficial', () => {
  const R = C.regra('br-nota'), L = C.escolher(R, [...rows, linha('ZZZZ3', { score_quant_br: 999, fiscal: null }), linha('YYYY3', { score_quant_br: 998, liquidez_diaria_brl: 1e5 }), linha('PETR3', { score_quant_br: 997, liquidez_diaria_brl: 2e7 }), linha('PETR4', { score_quant_br: 996, liquidez_diaria_brl: 9e8 })]);
  assert.equal(L.length, 10); const s = {}; for (const x of L) s[x.setor] = (s[x.setor] || 0) + 1; assert.ok(Math.max(...Object.values(s)) <= 3); const t = L.map((x) => x.tk);
  assert.ok(!t.includes('ZZZZ3') && !t.includes('YYYY3') && !t.includes('PETR3')); assert.ok(t.includes('PETR4')); assert.equal(C.REGRAS.length, 9);
});
test('carteiras: a escolha entra no pregão seguinte e o que já foi medido não muda', async () => {
  const M = await import('../scripts/carteiras-modelo.mjs'), R = C.regra('br-nota'), D = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-28'], tks = C.elegiveis(rows, 'BR').map((x) => x.tk), series = Object.fromEntries(tks.map((t, i) => [t, Object.fromEntries(D.map((d, k) => [d, [10 + k * (i < 10 ? 1 : 0), 10 + k * (i < 10 ? 1 : 0)]]))])), mercado = Object.fromEntries(D.map((d) => [d, [100, 100]])), z = { R, series, mercado, cdiDia: 0.05, rows, universo: tks };
  let c = M.passo(null, { ...z, dia: D[0], decidir: true }); assert.equal(c.pos.length, 0); assert.equal(c.hist.length, 0, 'no dia da decisão ninguém comprou');
  c = M.passo(c, { ...z, dia: D[1] }); assert.equal(c.pos.length, 10); assert.equal(c.pos[0].em, D[1]); assert.equal(c.pos[0].pe, 11); assert.equal(c.hist[0][1], 100, 'começa em zero, sem ganhar a alta do dia da entrada');
  const antes = JSON.stringify(c.hist); const e = M.passo(c, { ...z, dia: D[2] }); assert.ok(e.hist[1][1] > e.hist[1][3], 'escolhidas sobem mais que a média'); assert.equal(JSON.stringify(e.hist.slice(0, 1)), antes);
  const r = M.passo(e, { ...z, dia: D[2] }); assert.deepEqual(r.hist, e.hist, 'rodar de novo no mesmo dia não duplica');
});
test('placar só diz que funcionou com 12 meses e folga difícil de ser sorte', () => {
  const h = (n, g) => { const o = []; let a = 100, m = 100; for (let i = 0; i <= n; i++) { const d = new Date(Date.UTC(2026, 0, 1) + i * 864e5 * 1.45).toISOString().slice(0, 10); if (i) { a *= 1 + g(i); m *= 1.0003; } o.push([d, a, m, m, m]); } return { hist: o }; };
  assert.equal(C.placar({ hist: [] }).fase, 'nova'); assert.equal(C.placar(h(30, () => 0.01)).fase, 'cedo'); assert.equal(C.placar(h(120, () => 0.01)).fase, 'observando');
  assert.equal(C.placar(h(400, (i) => 0.002 + (i % 3) * 1e-4)).fase, 'comprovada'); assert.equal(C.placar(h(400, (i) => -0.002 - (i % 3) * 1e-4)).fase, 'reprovada'); assert.equal(C.placar(h(400, (i) => 0.0003 + (Math.floor(i / 21) % 2 ? 0.004 : -0.004))).fase, 'sem prova');
});
test('tela: honesta sem dados, sem classe que o tema pinta, e selo com palavra além da cor', () => {
  const w = { fetch: null, Date, DiarioCarteirasModelo: C }; w.window = w; vm.createContext(w); vm.runInContext(le('src/analysis/carteiras-modelo-ui-v1703.js'), w); assert.match(w.DiarioEscolhas.html(), /Escolhas do app/);
  const pos = [{ tk: 'PETR4', emp: 'Petrobras', em: '2026-12-22', pe: 10, px: 11, ret: 10, ref: 1, n: 1, pq: { nota: 90, pl: 5 } }], car = Object.fromEntries(C.REGRAS.map((R) => [R.id, { pos, fechadas: [], trocas: [], hist: [['2026-12-22', 100, 100, 100, 100], ['2026-12-23', 110, 101, 102, 100.05]] }]));
  w.DiarioEscolhas.alimentar({ atualizado_em: '2026-12-23T22:00:00Z', custo_pct: { BR: 0.2, US: 0.1 }, carteiras: car }); const h = w.DiarioEscolhas.html();
  assert.match(h, /Ainda não dá para saber/); assert.match(h, /Cedo para confiar/); assert.match(h, /Simulação, não é ordem de compra/); assert.match(h, /class="cm-r cm-up">\+10,0%/); assert.doesNotMatch(h, /undefined|NaN|class="r[ "]/);
  const s = { DiarioFiscal: F }; s.window = s; vm.createContext(s); vm.runInContext(le('src/shared/selo-dados-v1703.js'), s); const Q = s.DiarioSeloDados;
  assert.equal(Q.situacao({ fiscal: { ate: '2026-09-30', fora: 0 } }).k, 'verde'); assert.match(Q.situacao({ fiscal: { ate: '2026-09-30', fora: 2 } }).t, /2 em conferência/); assert.equal(Q.situacao({ fiscal: { ate: '2026-09-30', fora: 0 } }, true).k, 'cinza', 'EUA sem balanço da SEC não ganha verde');
  for (const [f, n] of [['src/index.html', 1], ['src/service-worker.js', 1]]) for (const a of ['carteiras-modelo-v1703.js', 'carteiras-modelo-ui-v1703.js', 'selo-dados-v1703.js']) assert.ok(le(f).split(a).length > n, f + ' ' + a);
  assert.doesNotMatch(le('src/shared/selo-dados-v1703.js'), /DiarioSelo\b/, 'DiarioSelo já é de outro módulo');
});
