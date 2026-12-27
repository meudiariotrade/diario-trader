/* v1752 — Mesas do Técnico: a regra que segue cada sinal, a prova do teste e as travas. */
const test = require('node:test'), assert = require('node:assert/strict'), R = require('../src/shared/mesas-regras-v1752.js'), D = 864e5, b = (o, h, l, c, i = 0) => ({ t: Date.UTC(2026, 0, 5) + i * D, o, h, l, c });
const X = { d: 1, g: 100, s: 95, a1: 105, a2: 110 }, V = { d: -1, g: 100, s: 105, a1: 95, a2: 90 };
test('entra só quando rompe, sai no alvo e desconta o custo', () => {
  const s = R.seguir(X, [b(98, 99, 97, 98), b(98, 101, 98, 101, 1), b(101, 111, 100, 109, 2)], { custo: 0.004 }); assert.equal(s.st, 'alvo'); assert.equal(s.e, 100); assert.equal(s.sai, 110); assert.equal(s.ret, 9.6); assert.equal(s.rr, 1.92); assert.equal(s.n, 2);
  const v = R.seguir(V, [b(101, 102, 99, 99), b(99, 100, 89, 90, 1)]); assert.equal(v.st, 'alvo'); assert.equal(v.rr, 2);
});
test('no candle que toca stop e alvo vale o stop; abertura além do stop sai na abertura', () => {
  assert.equal(R.seguir(X, [b(99, 112, 94, 100)]).st, 'stop'); const g = R.seguir(X, [b(99, 101, 98, 100), b(90, 92, 89, 91, 1)]); assert.equal(g.st, 'stop'); assert.equal(g.sai, 90); assert.equal(g.rr, -2);
});
test('não persegue preço: sem romper em 3 pregões, stop antes da entrada ou abertura longe demais, cancela', () => {
  const p = [0, 1, 2, 3].map((i) => b(98, 99, 97, 98, i)); assert.equal(R.seguir(X, p.slice(0, 3)).st, 'aguardando'); assert.equal(R.seguir(X, p).st, 'cancelado'); assert.match(R.seguir(X, [b(98, 99, 94, 98)]).mot, /stop antes/); assert.match(R.seguir(X, [b(107, 109, 106, 108)]).mot, /longe demais/);
});
test('operação viva fica aberta; prazo e fim do dia encerram', () => {
  const a = R.seguir(X, [b(99, 101, 98, 101), b(101, 103, 100, 102, 1)]); assert.equal(a.st, 'aberta'); assert.equal(a.sai, undefined); assert.equal(a.ret, 2); const L = Array.from({ length: 30 }, (_, i) => b(101, 102, 100, 101, i)); assert.equal(R.seguir(X, L).st, 'prazo'); assert.equal(R.seguir(X, L.slice(0, 5), { prazo: 999, zera: true }).st, 'zerado');
});
test('selo: precisa de 100 operações, média positiva, prova mês a mês e as duas metades', () => {
  const ops = (f, n = 240) => Array.from({ length: n }, (_, i) => ({ t: Date.UTC(2020, i % 60, 5), rr: f(i), ret: f(i) }));
  assert.equal(R.resumo(ops((i) => (i % 3 ? 1 : -1))).selo, 'passou'); assert.equal(R.resumo(ops((i) => (i % 3 ? -1 : 1))).selo, 'nao_passou'); assert.equal(R.resumo(ops((i) => (i % 3 ? 1 : -1), 50)).selo, 'sem_prova'); assert.equal(R.resumo(ops((i) => (i % 60 < 30 ? 1 : -0.5))).selo, 'sem_prova'); assert.equal(R.resumo([]).selo, 'sem_prova');
  assert.equal(R.seloCarteira({ acumulado: 77, t_media: 2.16 }, 42.6), 'passou'); assert.equal(R.seloCarteira({ acumulado: 64.9, t_media: 1.52 }, 42.6), 'sem_prova'); assert.equal(R.seloCarteira({ acumulado: 34, t_media: 1.39 }, 42.6), 'nao_passou'); assert.equal(R.seloCarteira(null, 42.6), 'sem_teste');
});
test('trava: paga na compra, recebe na venda, risco é o débito, vencimento de 15 a 65 dias', () => {
  const v = '2026-02-06', L = [{ c: 'A', t: 'C', k: 100, v, b: 3, a: 3.2, n: 9 }, { c: 'B', t: 'C', k: 105, v, b: 1, a: 1.2, n: 5 }, { c: 'P', t: 'P', k: 100, v, b: 3, a: 3.2 }], tr = R.travaReal(X, L, '2026-01-05');
  assert.deepEqual([tr.cc, tr.cv, tr.deb, tr.max, tr.eq, tr.dias, tr.dupla], ['A', 'B', 2.2, 2.8, 102.2, 32, true]); assert.equal(R.travaReal(X, L, '2026-01-30'), null); assert.equal(R.travaReal(X, L, '2026-01-05', { minN: 6 }), null, 'série quase sem negócio fica de fora'); assert.equal(R.travaReal(V, L, '2026-01-05'), null);
  assert.ok(Math.abs(R.bs(100, 100, 1, 0.2, true) - 7.9656) < 0.001); assert.ok(R.travaTeorica(X, { st: 'alvo', e: 100, sai: 110, em: 0, saiEm: 5 * D }, 0.3) > 0.3); assert.ok(R.travaTeorica(X, { st: 'stop', e: 100, sai: 95, em: 0, saiEm: 5 * D }, 0.3) < -0.3);
});
test('sem fonte de preço sai só o desenho: strikes redondos e terceira sexta-feira', () => {
  assert.deepEqual(R.roteiro({ d: 1, g: 211.3, a1: 224 }, '2026-12-24'), { semPreco: true, v: '2027-01-15', dias: 22, kc: 212.5, kv: 225, max: 12.5 }); assert.deepEqual(R.roteiro({ d: -1, g: 60, a1: 52 }, '2026-12-30').v, '2027-02-19'); assert.equal(R.roteiro({ d: 1, g: 100, a1: 100.4 }, '2026-12-24'), null);
});
test('robô: candles só fechados, sinal nunca olha o futuro e preço pequeno não vira zero', () => {
  const M = require('../scripts/mesas-tecnicas.cjs'); let p = 0.3, s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647 - 0.5, cs = Array.from({ length: 700 }, (_, i) => { const o = p; p *= 1 + r() * 0.05 + 0.0012; return { t: Date.UTC(2024, 0, 1) + i * D, dia: new Date(Date.UTC(2024, 0, 1) + i * D).toISOString().slice(0, 10), o, h: Math.max(o, p) * 1.006, l: Math.min(o, p) * 0.994, c: p, v: 1e6 }; });
  let n = 0; for (let i = 300; i < 690; i++) for (const x of M.sinais(cs.slice(0, i + 1), { mk: 'CRYPTO' })) { n++; assert.ok(R.planoOk(x)); assert.ok(Math.abs(x.g / cs[i].c - 1) < 0.2, JSON.stringify(x)); } assert.ok(n > 5, String(n));
  const y = (t) => ({ chart: { result: [{ meta: { gmtoffset: 0, currentTradingPeriod: { regular: { end: 9e12 } } }, timestamp: t.map((x) => x / 1000), indicators: { quote: [{ open: t.map(() => 1), high: t.map(() => 1), low: t.map(() => 1), close: t.map(() => 1), volume: [] }] } }] } }), h = Date.UTC(2026, 11, 23, 15);
  assert.equal(M.candles(y([h - D, h]), { agora: h + 36e5 }).length, 1, 'o candle de hoje, aberto, fica de fora');
});
