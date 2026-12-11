'use strict';
/* v1473 — Rota /v1/sazonalidade do Cloudflare: meses fechados × mês parcial, lacunas sem estimativa,
 * preço ajustado × retorno total separados, KV com reserva quando a fonte falha. */
const test = require('node:test');
const assert = require('node:assert/strict');
const mod = () => import('../cloudflare/diario-noticias/sazonalidade-v1473.mjs');

/* Gera um JSON no formato do Yahoo (gráfico diário) com pregões de segunda a sexta. */
function yahoo({ de, ate, preco = (d, i) => 10 + i * 0.01, adj = (c) => c * 0.9, pular = () => false, gmt = -10800, extra = [] }) {
  const ts = [], close = [], adjclose = [];
  let i = 0;
  for (let t = Date.parse(de + 'T13:00:00Z'); t <= Date.parse(ate + 'T13:00:00Z'); t += 864e5) {
    const d = new Date(t).toISOString().slice(0, 10), w = new Date(t).getUTCDay();
    if (w === 0 || w === 6 || pular(d)) continue;
    const c = preco(d, i++);
    ts.push(t / 1000); close.push(c); adjclose.push(c == null ? null : adj(c, d));
  }
  for (const [t, c] of extra) { ts.push(t); close.push(c); adjclose.push(c); }
  return { chart: { result: [{ meta: { gmtoffset: gmt }, timestamp: ts, indicators: { quote: [{ close }], adjclose: [{ adjclose }] }, events: { splits: { 1: { date: Date.parse('2019-05-02T13:00:00Z') / 1000, numerator: 2, denominator: 1, splitRatio: '2:1' } }, dividends: { 1: { date: Date.parse('2020-03-10T13:00:00Z') / 1000, amount: 1 } } } }] } };
}
const S = { y: 'VALE3.SA', nome: 'VALE3', tipo: 'acao', tk: 'VALE3' };

test('mês atual parcial fica fora dos meses fechados (dezembro com 9 anos numa janela 2017-2026)', async () => {
  const M = await mod();
  const b = M.montar(yahoo({ de: '2016-12-01', ate: '2026-12-10' }), S, { hoje: '2026-12-11', agora: Date.parse('2026-12-11T15:00:00Z') });
  const dez = b.meses.filter((f) => f[0].endsWith('-12') && f[0] >= '2017' && f[1] != null);
  assert.equal(dez.length, 9);
  const jan = b.meses.filter((f) => f[0].endsWith('-01') && f[0] >= '2017' && f[1] != null);
  assert.equal(jan.length, 10);
  assert.ok(!b.meses.some((f) => f[0] === '2026-12'));
  assert.equal(b.parcial.mes, '2026-12');
  assert.equal(b.parcial.ate, '2026-12-10');
  assert.equal(b.parcial.base.data, '2026-11-30');
  assert.ok(Math.abs(b.parcial.rp - (b.parcial.c / b.parcial.base.c - 1)) < 1e-15);
});

test('retorno = último fechamento do mês ÷ último fechamento do mês anterior − 1, sem arredondar', async () => {
  const M = await mod();
  const precos = { '2024-01-31': 13.37, '2024-02-29': 14.123456789 };
  const b = M.montar(yahoo({ de: '2024-01-01', ate: '2024-03-15', preco: (d) => precos[d] ?? 12.5 }), S, { hoje: '2024-03-20' });
  const fev = b.meses.find((f) => f[0] === '2024-02');
  assert.equal(fev[1], 14.123456789 / 13.37 - 1);
  assert.equal(fev[3], '2024-02-29');
  assert.equal(b.meses.find((f) => f[0] === '2024-01')[1], null, 'primeiro mês não tem base');
});

test('preço ajustado e retorno total nunca se misturam', async () => {
  const M = await mod();
  // adjclose cai 10% em março (dividendo reinvestido muda a base), close não muda
  const b = M.montar(yahoo({ de: '2020-01-01', ate: '2020-05-10', preco: () => 20, adj: (c, d) => (d < '2020-03-10' ? c * 0.9 : c) }), S, { hoje: '2020-05-12' });
  const mar = b.meses.find((f) => f[0] === '2020-03');
  assert.equal(mar[1], 0);
  assert.ok(Math.abs(mar[2] - (20 / 18 - 1)) < 1e-12);
  assert.equal(b.eventos.proventos, 1);
  assert.deepEqual(b.eventos.desdobramentos, [{ data: '2019-05-02', fator: '2:1' }]);
});

test('mês sem pregão vira lacuna e o mês seguinte fica sem retorno (nada é estimado)', async () => {
  const M = await mod();
  const b = M.montar(yahoo({ de: '2020-01-01', ate: '2020-08-20', pular: (d) => d.startsWith('2020-04') || d.startsWith('2020-05') }), S, { hoje: '2020-09-02' });
  assert.deepEqual(b.lacunas, ['2020-04', '2020-05']);
  assert.ok(!b.meses.some((f) => f[0] === '2020-04' || f[0] === '2020-05'));
  assert.equal(b.meses.find((f) => f[0] === '2020-06')[1], null);
  assert.ok(b.meses.find((f) => f[0] === '2020-07')[1] != null);
});

test('datas repetidas e valores inválidos da fonte são limpos e contados', async () => {
  const M = await mod();
  const j = yahoo({ de: '2021-01-01', ate: '2021-03-31', preco: (d, i) => (d === '2021-02-10' ? null : d === '2021-02-11' ? 0 : 10 + i) });
  // duplica o último pregão de fevereiro com outro preço: fica o último registro
  const ts26 = Date.parse('2021-02-26T19:00:00Z') / 1000;
  j.chart.result[0].timestamp.push(ts26); j.chart.result[0].indicators.quote[0].close.push(99); j.chart.result[0].indicators.adjclose[0].adjclose.push(99);
  const p = M.pregoes(j);
  assert.equal(p.descartados, 2);
  assert.equal(p.dias.filter((d) => d.d === '2021-02-26').length, 1);
  assert.equal(p.dias.find((d) => d.d === '2021-02-26').c, 99);
});

test('série que parou no meio de um mês passado não entra na estatística', async () => {
  const M = await mod();
  const b = M.montar(yahoo({ de: '2022-01-01', ate: '2022-06-08' }), S, { hoje: '2022-09-01' });
  assert.ok(!b.meses.some((f) => f[0] === '2022-06'));
  assert.equal(b.paradoEm, '2022-06-08');
  assert.ok(b.avisos.some((a) => a.tipo === 'serie_parou'));
  assert.equal(b.parcial, null);
});

test('juros (US10Y) em pontos-base; escala ×10 da fonte é corrigida e avisada', async () => {
  const M = await mod();
  const s = { y: '^TNX', nome: 'Treasury 10 anos', tipo: 'juros', unidade: 'pb', tk: 'US10Y' };
  const tx = { '2023-01-31': 3.5, '2023-02-28': 39.2 }; // fevereiro veio ×10
  const b = M.montar(yahoo({ de: '2023-01-01', ate: '2023-03-10', preco: (d) => tx[d] ?? 3.6 }), s, { hoje: '2023-03-15' });
  const fev = b.meses.find((f) => f[0] === '2023-02');
  assert.ok(Math.abs(fev[1] - 42) < 1e-9, 'subiu 0,42 ponto = 42 pb');
  assert.equal(b.unidade, 'pb');
  assert.ok(b.avisos.some((a) => a.tipo === 'escala'));
});

test('salto diário que se desfaz é avisado, não removido', async () => {
  const M = await mod();
  const b = M.montar(yahoo({ de: '2021-01-01', ate: '2021-02-20', preco: (d) => (d === '2021-01-13' ? 1 : 10) }), S, { hoje: '2021-03-01' });
  assert.ok(b.avisos.some((a) => a.tipo === 'salto_diario' && a.data === '2021-01-13'));
});

test('nomes do Terminal viram o símbolo certo e lixo é recusado', async () => {
  const M = await mod();
  assert.equal(M.simbolo(M.limparTk('ibov')).y, '^BVSP');
  assert.equal(M.simbolo(M.limparTk('itub4.sa')).y, 'ITUB4.SA');
  assert.equal(M.simbolo(M.limparTk('B3SA3')).y, 'B3SA3.SA');
  assert.equal(M.simbolo(M.limparTk('US10Y')).unidade, 'pb');
  assert.equal(M.limparTk('../etc'), '');
  assert.equal(M.limparTk('<script>'), '');
});

function kvFalso() { const m = new Map(); return { m, get: async (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), put: async (k, v) => { m.set(k, v); } }; }
const E = (body, req, env, status = 200, cc = null) => ({ status, body, cc });

test('rota: guarda no KV, reaproveita, recorta com desde e serve o último bom quando a fonte cai', async () => {
  const M = await mod();
  const env = { NEWS_CACHE: kvFalso() };
  let chamadas = 0;
  const agora = Date.parse('2026-12-11T15:00:00Z');
  const ok = async () => { chamadas++; return { ok: true, json: async () => yahoo({ de: '2005-01-01', ate: '2026-12-10' }) }; };
  const r1 = await M.sazonalidadeRotaV1473(new Request('https://x/v1/sazonalidade?tk=VALE3'), env, E, ok, agora);
  assert.equal(r1.status, 200);
  assert.equal(r1.body.mesesValidos, 262);
  assert.equal(r1.body.anosComDados, 21.8);
  assert.equal(chamadas, 1);
  const r2 = await M.sazonalidadeRotaV1473(new Request('https://x/v1/sazonalidade?tk=VALE3&desde=2026-10'), env, E, ok, agora + 3600e3);
  assert.equal(chamadas, 1, 'reaproveitou o KV');
  assert.deepEqual(r2.body.meses.map((f) => f[0]), ['2026-10', '2026-11']);
  const falha = async () => { throw new Error('rede'); };
  const r3 = await M.sazonalidadeRotaV1473(new Request('https://x/v1/sazonalidade?tk=VALE3'), env, E, falha, agora + 7 * 3600e3);
  assert.equal(r3.status, 200);
  assert.equal(r3.body.desatualizado, true);
  const r4 = await M.sazonalidadeRotaV1473(new Request('https://x/v1/sazonalidade?tk=PETR4'), { NEWS_CACHE: kvFalso() }, E, falha, agora);
  assert.equal(r4.status, 502);
  const r5 = await M.sazonalidadeRotaV1473(new Request('https://x/v1/sazonalidade?tk=xx'), env, E, ok, agora);
  assert.equal(r5.status, 400);
});

test('virada do mês renova o KV mesmo dentro das 6 h', async () => {
  const M = await mod();
  const env = { NEWS_CACHE: kvFalso() };
  let n = 0;
  const f = async () => { n++; return { ok: true, json: async () => yahoo({ de: '2015-01-01', ate: '2026-11-30' }) }; };
  await M.obter(M.simbolo('VALE3'), env, f, Date.parse('2026-11-30T23:00:00Z'));
  await M.obter(M.simbolo('VALE3'), env, f, Date.parse('2026-12-01T04:00:00Z'));
  assert.equal(n, 2);
});
