'use strict';
/* v1694 — Placar oficial da Carteira Mensal: não recomeça toda noite, quem sai continua contando e o Ibovespa é o de verdade. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const S = new Map(); global.localStorage = { getItem: (k) => S.get(k) ?? null, setItem: (k, v) => S.set(k, String(v)), removeItem: (k) => S.delete(k) };
const T = require('../src/analysis/research-teses-quant.js'), Q = require('../scripts/atualizar-track-record-quant.cjs');
const base = { roe: 22, roic: 18, pl: 8, pvp: 1.6, dividend_yield: 6, div_liq_ebitda: 0.5, margem_liquida: 20, fcf_yield: 9, ev_ebitda: 5, liquidez_diaria_brl: 9e7, dist_mm200_pct: 5, momentum_12_1: 12, rsi_14: 52, payout_implicito: 40 };
const linhas = (px) => Object.entries(px).map(([ticker, v], i) => ({ ticker, empresa: ticker, setor: 'Setor ' + i, preco_referencia: v, ...base }));
const macro = { brasil: { selic_meta: { valor: 13.75 } } };

test('a carteira de ontem continua hoje, com o preço de entrada de ontem', async () => {
  const a = (await Q.executarAtualizacao({ dryRun: true, prevState: { histBench: [], posicoes: [] }, rows: linhas({ AAAA3: 10, BBBB3: 20 }), macro, dataRef: '2026-12-21' })).out;
  const b = (await Q.executarAtualizacao({ dryRun: true, prevState: a, rows: linhas({ AAAA3: 11, BBBB3: 20 }), macro, dataRef: '2026-12-22' })).out;
  assert.equal(b.posicoes.find((p) => p.ticker === 'AAAA3').precoEntrada, 10); assert.equal(b.posicoes[0].entradaEm, a.posicoes[0].entradaEm);
  assert.equal(b.histBench.at(-1).cart, 105); assert.equal(b.histBench.length, 2); assert.equal(b.bench.totalReturnPct, 5);
});

test('quem sai com prejuízo continua no resultado', () => {
  S.clear(); const L = (px) => linhas(px).map((r) => ({ ...r, preco: r.preco_referencia }));
  T.rebalancearCarteiraMensal(L({ AAAA3: 10, BBBB3: 10 }), { selicAnual: 13.75 });
  const c = T.rebalancearCarteiraMensal(L({ AAAA3: 5, BBBB3: 10, CCCC3: 10 }).map((r) => (r.ticker === 'AAAA3' ? { ...r, pl: 90 } : r)), { selicAnual: 13.75, forcar: true });
  assert.ok(!c.posicoes.some((p) => p.ticker === 'AAAA3')); assert.equal(c.histBench.at(-1).cart, 75);
});

test('Ibovespa vem dos fechamentos; CDI anda só em dia útil; sem fonte não vira zero', () => {
  const h = Q.completarBenchmarks([{ d: '2026-12-18', cart: 100 }, { d: '2026-12-21', cart: 99 }], { '2026-12-18': 160000, '2026-12-21': 164000 }, 13.75);
  assert.equal(h[1].ibov, 102.5); assert.equal(h[1].cdi, 100.0511);
  assert.equal(Q.completarBenchmarks([{ d: '2026-12-18', cart: 100 }], null, 13.75)[0].ibov, null);
  assert.equal(T.placarValido({ versao: 'v1694', histBench: h }), true); assert.equal(T.placarValido({ versao: 'v1191', histBench: h }), false);
});

test('preço de madrugada é do pregão anterior, inclusive na segunda', () => {
  assert.equal(Q.pregaoDe('2026-12-22T02:54:00Z'), '2026-12-21'); assert.equal(Q.pregaoDe('2026-12-21T05:00:00Z'), '2026-12-18'); assert.equal(Q.pregaoDe('2026-12-21T21:50:00Z'), '2026-12-21');
});

test('o placar publicado tem a carteira registrada em 11/12 e se mexe', () => {
  const j = JSON.parse(fs.readFileSync('dados-publicos/quant-track-record.json', 'utf8'));
  assert.equal(j.histBench[0].d, '2026-12-09'); assert.ok(new Set(j.histBench.map((p) => p.cart)).size > 2); assert.ok(j.cotaBase.v > 0);
});

test('Fórmula Mágica só tira quem é banco ou seguradora de verdade', () => {
  assert.match(fs.readFileSync('src/analysis/analises-plus.js', 'utf8'), /typeof r\.isBanco==='boolean'\?r\.isBanco:\(?\/banc/);
});
test('Bancos centrais: aceita os dois nomes do evento, a faixa de cima do Fed e as datas oficiais', async () => {
  const B = await import('../scripts/atualizar-bc-scorecard.mjs'), agora = new Date('2026-12-22T20:00:00Z');
  const l = B.decisoesDoBanco([{ country: 'US', title: 'Interest Rate', date: '2026-12-09T19:00:00Z', actual: 4, forecast: 4, previous: 4 }], B.BCS.FOMC); assert.equal(l.length, 1); assert.equal(B.historicoConsenso('FOMC', l)[0].acertou, true);
  const f = B.proximaReuniao('FOMC', { juros: { fed_prob: { faixa: [3.75, 4], reunioes: [] } }, pais: { juros: { v: 3.88 } }, agora, datas: ['2027-01-27'] }); assert.equal(f.taxa_atual, 4);
  for (const [b, d] of [['BCE', '2027-02-04'], ['BOE', '2027-02-04'], ['BOJ', '2027-01-22']]) { const p = B.proximaReuniao(b, { agora, datas: B.DATAS_OFICIAIS[b] }); assert.equal(p.data, d); assert.equal(p.decisao, null); assert.equal(B.DATAS_OFICIAIS[b].length, 8); }
});

test('Juro do Fed: vale a faixa de hoje (4,00 a 4,25%), não a do mês passado', async () => {
  const B = await import('../scripts/atualizar-bc-scorecard.mjs'), G = await import('../scripts/atualizar-macro-global.mjs');
  const series = { DFEDTARU: [['2026-10-28', 4], ['2026-12-09', 4], ['2026-12-10', 4.25], ['2026-12-22', 4.25]], DFEDTARL: [['2026-12-22', 4]] }, fed = B.fedOficial(series);
  assert.equal(fed.v, 4.25); assert.deepEqual(fed.mov, { pb: 25, per: '2026-12' });
  const p = B.proximaReuniao('FOMC', { fed, agora: new Date('2026-12-22T20:00:00Z'), datas: ['2027-01-27'], pais: { juros: { v: 3.88 }, infl: { v: 3.74, per: '2026-09' }, ciclo: { ultima_decisao: { pb: 25, per: '2026-09' }, meses_sem_alteracao: 2 } }, juros: { fed_prob: { faixa: [3.75, 4], reunioes: [] } } });
  assert.equal(p.taxa_atual, 4.25); assert.ok(p.motivos.includes('Último movimento: alta de 25 pb em 12/2026')); assert.ok(p.motivos.includes('Juro acima da inflação: 0,37% ao ano'), p.motivos.join('|'));
  const c = G.completarJuros({ US: [['2026-10', 3.875], ['2026-11', 3.875]], XM: [['2026-10', 2.5]] }, { fred: series, taxas: { BCE: { v: 2.75, em: '2026-12-17' } } });
  assert.deepEqual(c.juros.US.at(-1), ['2026-12', 4.125]); assert.deepEqual(c.juros.XM, [['2026-10', 2.5], ['2026-11', 2.5], ['2026-12', 2.75]]);
});
