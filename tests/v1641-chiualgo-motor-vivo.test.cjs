'use strict';
/* v1641 — Ideias do ChiuAlgo no Motor Vivo: Placar dos sinais, Monte Carlo do setup, Estatística do sinal e Grade ao vivo.
 * Tudo calculado no aparelho, sem Supabase. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const EV = require(path.join(ROOT, 'src/analysis/evidencias-engine.js'));
const src = p => fs.readFileSync(path.join(ROOT, p), 'utf8');

function serie(n = 500, seed = 7, deriva = 0.48) {
  let s = seed; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  let p = 50; const out = [];
  for (let i = 0; i < n; i++) { const o = p; p = p * (1 + (rnd() - deriva) * 0.04); out.push([1700000000 + i * 86400, o, Math.max(o, p) * (1 + rnd() * 0.01), Math.min(o, p) * (1 - rnd() * 0.01), p, 1e5]); }
  return out;
}

test('v1641: Monte Carlo do setup soma 100% entre T1, stop antes e nenhum, e é determinístico', () => {
  const cs = serie();
  const e = cs.at(-1)[4];
  const a = EV.monteCarloSetup({ candles: cs, entry: e, stop: e * 0.95, alvos: [e * 1.05, e * 1.1], dir: 'buy', horizonte: 48, sims: 1000 });
  const b = EV.monteCarloSetup({ candles: cs, entry: e, stop: e * 0.95, alvos: [e * 1.05, e * 1.1], dir: 'buy', horizonte: 48, sims: 1000 });
  assert.equal(a.valido, true);
  assert.deepEqual(a, b);
  assert.ok(Math.abs(a.alvos[0].chancePct + a.stopAntesPct + a.nenhumNoPrazoPct - 100) < 0.2);
  assert.ok(a.alvos[1].chancePct <= a.alvos[0].chancePct);
  assert.equal(a.alvos[0].vezesRisco, 1);
  assert.match(a.aviso, /não é garantia/);
});

test('v1641: Monte Carlo recusa plano incoerente e venda usa stop acima', () => {
  const cs = serie();
  const e = cs.at(-1)[4];
  assert.equal(EV.monteCarloSetup({ candles: cs, entry: e, stop: e * 1.05, alvos: [e * 1.05], dir: 'buy' }).valido, false);
  assert.equal(EV.monteCarloSetup({ candles: cs.slice(0, 50), entry: e, stop: e * 0.95, alvos: [e * 1.05], dir: 'buy' }).valido, false);
  const v = EV.monteCarloSetup({ candles: cs, entry: e, stop: e * 1.05, alvos: [e * 0.95], dir: 'sell' });
  assert.equal(v.valido, true);
  assert.equal(v.alvos[0].tag, 'T1');
});

test('v1641: estatística do sinal na venda mostra o movimento a favor (sinal invertido)', () => {
  const cs = serie(600, 11);
  const pred = (c, i) => i > 25 && c[i].c < Math.min(...c.slice(i - 20, i).map(x => x.l));
  const compra = EV.estatisticaSinal(cs, pred, { dir: 'buy' });
  const venda = EV.estatisticaSinal(cs, pred, { dir: 'sell' });
  assert.ok(compra.ocorrencias > 0);
  assert.equal(compra.ocorrencias, venda.ocorrencias);
  assert.equal(venda.horizontes[10].retornoMedioPct, -compra.horizontes[10].retornoMedioPct);
});

test('v1641: placar separa por tempo gráfico e calcula fator de lucro; candle com stop e alvo conta stop', () => {
  const L = [
    { ticker: 'A', tf: '1d', market: 'BR', dir: 'buy', gatilho: 10, stop: 9, alvo1: 12, desfecho: 'alvo', geradoEm: '2026-12-01T10:00:00Z' },
    { ticker: 'B', tf: '1d', market: 'BR', dir: 'buy', gatilho: 10, stop: 9, alvo1: 12, desfecho: 'stop', geradoEm: '2026-12-02T10:00:00Z' },
    { ticker: 'C', tf: '1h', market: 'US', dir: 'sell', gatilho: 10, stop: 11, alvo1: 9, desfecho: 'stop', geradoEm: '2026-12-03T10:00:00Z' },
    { ticker: 'D', tf: '1d', market: 'BR', dir: 'buy', gatilho: 10, stop: 9, alvo1: 12, geradoEm: '2026-12-04T10:00:00Z' }
  ];
  const p = EV.placarSinais(L);
  const d1 = p.porTf.find(x => x.tf === '1d');
  assert.equal(p.porTf[0].tf, '1h');
  assert.equal(d1.encerrados, 2);
  assert.equal(d1.abertos, 1);
  assert.equal(d1.acertoPct, 50);
  assert.equal(d1.fatorLucro, 2);
  assert.equal(p.geral.encerrados, 3);
  const k = EV.desfechoPorCandles({ gatilho: 10, stop: 9, alvo1: 12, dir: 'buy', geradoEm: '2026-12-01T00:00:00Z' },
    [[Date.parse('2026-11-30T00:00:00Z') / 1000, 10, 13, 8, 10, 1], [Date.parse('2026-12-02T00:00:00Z') / 1000, 10, 12.5, 8.5, 11, 1]]);
  assert.equal(k.desfecho, 'stop');
  assert.equal(k.desfechoPct, -10);
});

test('v1641: log de sinais guarda o tempo gráfico na chave e é conferido com candles', () => {
  const store = new Map();
  global.localStorage = { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
  global.DiarioEvidenciasEngine = EV;
  const RT = require(path.join(ROOT, 'src/analysis/research-teses-quant.js'));
  store.set('diario-sinais-tec-log-v1319', JSON.stringify([{ ticker: 'PETR4', market: 'BR', dir: 'buy', tf: '1d', gatilho: 10, stop: 9, alvo1: 12, geradoEm: '2026-12-01T10:00:00Z' }]));
  const n = RT.aplicarDesfechosCandles(new Map([['PETR4|1d', [[Date.parse('2026-12-02T00:00:00Z') / 1000, 10, 12.1, 9.5, 12, 1]]]]));
  assert.equal(n, 1);
  const it = RT.historicoSinaisTecnico({})[0];
  assert.equal(it.desfecho, 'alvo');
  assert.equal(it.desfechoPct, 20);
  assert.match(src('src/analysis/research-teses-quant.js'), /it\.ticker\+'\|'\+it\.dir\+'\|'\+String\(it\.tf\|\|'1d'\)/);
  delete global.localStorage;
});

test('v1641: Motor Vivo ganha Grade ao vivo e Placar, conta as estratégias canônicas e não usa Supabase', () => {
  global.DiarioEvidenciasEngine = EV;
  const MV = require(path.join(ROOT, 'src/analysis/motor-vivo-v1600.js'));
  const cs = serie();
  const p = cs.at(-1)[4];
  const row = { ticker: 'PETR4', market: 'BR', price: p, buy: { valid: true, score: 7, price: p, stage: 'confirmado', obv: true, plan: { entry: p, stop: p * 0.96, target1: p * 1.05, target2a: p * 1.09 } }, sell: { valid: false, score: 2 },
    manualV16: { painel: [{ id: 'tchacabum', estado: 'acionado', direcao: 'compra' }] } };
  const op = MV.classificarOportunidade(row, null, '1d');
  assert.ok(op.estIds.includes('tchacabum'), 'estado/direção em minúsculas do painel canônico precisam contar');
  MV.configurar({ getCandles: async () => cs, render: () => {}, conferirPlacar: async () => 0 });
  for (const m of ['grade', 'placar', 'central']) {
    MV.setModo(m);
    const h = MV.renderPanel([row], { tf: '1d', market: 'BR' });
    assert.doesNotMatch(h, /undefined|NaN/, m);
  }
  assert.match(MV.renderSwitcher('grade'), /data-mv-modo="grade"/);
  assert.match(MV.renderSwitcher('grade'), /data-mv-modo="placar"/);
  assert.equal(MV.situacaoZona({ preco: p, entry: p, stop: p * 0.96, dir: 'buy' }).txt, 'Tocando a entrada');
  const s = src('src/analysis/motor-vivo-v1600.js');
  assert.doesNotMatch(s, /supabase\.(from|rpc|functions)|createClient|\.supabase\.co/i);
  assert.doesNotMatch(s, /\d+[.,]?\d*R\b/);
  const ui = src('src/analysis/tecnico-ui.js');
  assert.match(ui, /configurar\?\.\(\{getCandles:mvCandles,conferirPlacar:mvConferirPlacar/);
  assert.match(ui, /\['oportunidades','central','grade','placar'\]\.includes\(_mvModo\)/);
});

test('v1641: Monte Carlo e estatística do sinal rodam a partir da Central', async () => {
  global.DiarioEvidenciasEngine = EV;
  const MV = require(path.join(ROOT, 'src/analysis/motor-vivo-v1600.js'));
  const cs = serie();
  const p = cs.at(-1)[4];
  const row = { ticker: 'VALE3', market: 'BR', price: p, buy: { valid: true, score: 7, price: p, stage: 'confirmado', plan: { entry: p, stop: p * 0.96, target1: p * 1.05 } }, sell: { valid: false, score: 1 } };
  MV.configurar({ getCandles: async () => cs, render: () => {} });
  const op = MV.listarOportunidades([row], '1d')[0];
  await MV.calcularSetup('mc', op, '1d', () => {});
  await MV.calcularSetup('es', op, '1d', () => {});
  const h = MV.renderPlanoSetup(op, '1d');
  assert.match(h, /Chance de T1 antes do stop/);
  assert.match(h, /vezes o risco|x o risco/);
  assert.match(h, /Estatística do sinal/);
});
