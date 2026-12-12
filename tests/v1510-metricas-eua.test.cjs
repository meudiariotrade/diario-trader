'use strict';
/* v1510 — Métricas de três fontes na ficha dos EUA: SEC (balanço oficial), Finnhub e TradingView.
 * Cada número sai com fonte e data; a SEC vale quando há conflito no mesmo ano; nada vai para o Supabase. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const ler = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const mod = () => import('../cloudflare/diario-noticias/metricas-eua-v1510.mjs');
const cliente = require('../src/analysis/metricas-eua-v1510.js');

const AGORA = Date.parse('2026-12-12T15:00:00Z');
const ANO = { f0: ['2024-09-29', '2025-09-27'], f1: ['2023-10-01', '2024-09-28'] };
const fluxo = (v0, v1, extra = {}) => [
  { start: ANO.f1[0], end: ANO.f1[1], val: v1, form: '10-K', filed: '2024-11-01', accn: '0000320193-24-000123', fy: 2024, ...extra },
  { start: ANO.f0[0], end: ANO.f0[1], val: v0, form: '10-K', filed: '2025-10-31', accn: '0000320193-25-000079', fy: 2025, ...extra },
  // Trimestre do 10-Q não entra na conta anual.
  { start: '2025-06-29', end: ANO.f0[1], val: v0 / 4, form: '10-Q', filed: '2025-08-01', accn: '0000320193-25-000050' },
];
const saldo = (v0, v1) => [
  { end: ANO.f1[1], val: v1, form: '10-K', filed: '2024-11-01', accn: '0000320193-24-000123' },
  { end: ANO.f0[1], val: v0, form: '10-K', filed: '2025-10-31', accn: '0000320193-25-000079' },
];
const usd = (rows) => ({ units: { USD: rows } });
function facts() {
  return {
    'us-gaap': {
      RevenueFromContractWithCustomerExcludingAssessedTax: usd(fluxo(400e9, 380e9)),
      CostOfRevenue: usd(fluxo(220e9, 214e9)),
      OperatingIncomeLoss: usd(fluxo(130e9, 120e9)),
      NetIncomeLoss: usd(fluxo(110e9, 95e9)),
      ResearchAndDevelopmentExpense: usd(fluxo(34e9, 31e9)),
      InterestExpense: usd(fluxo(4e9, 4e9)),
      NetCashProvidedByUsedInOperatingActivities: usd(fluxo(120e9, 115e9)),
      PaymentsToAcquirePropertyPlantAndEquipment: usd(fluxo(12e9, 10e9)),
      WeightedAverageNumberOfDilutedSharesOutstanding: { units: { shares: fluxo(15.0e9, 15.5e9) } },
      Assets: usd(saldo(360e9, 365e9)),
      AssetsCurrent: usd(saldo(150e9, 140e9)),
      LiabilitiesCurrent: usd(saldo(160e9, 170e9)),
      Liabilities: usd(saldo(290e9, 300e9)),
      StockholdersEquity: usd(saldo(70e9, 65e9)),
      LongTermDebtNoncurrent: usd(saldo(80e9, 90e9)),
      LongTermDebtCurrent: usd(saldo(10e9, 11e9)),
      RetainedEarningsAccumulatedDeficit: usd(saldo(-10e9, -15e9)),
      CashAndCashEquivalentsAtCarryingValue: usd(saldo(30e9, 29e9)),
      InventoryNet: usd(saldo(7e9, 6e9)),
    },
  };
}
const finnhubJson = () => ({
  metric: { grossMarginTTM: 46.9, grossMarginAnnual: 45.0, grossMargin5Y: 43.1, roeTTM: 150.2, beta: 1.21, marketCapitalization: 3_500_000, peTTM: 33.4,
    currentRatioAnnual: 0.94, '52WeekHigh': 260.1, '52WeekHighDate': '2025-12-01', revenueGrowth5Y: 8.7, epsGrowth3Y: 'x' },
  series: { annual: { grossMargin: [{ period: '2025-09-27', v: 0.45 }], currentRatio: [{ period: '2025-09-27', v: 0.94 }] }, quarterly: {} },
});

test('SEC: só o fluxo anual do 10-K entra, e o ano fiscal mais novo vem primeiro', async () => {
  const M = await mod();
  const c = M.contasSec(facts());
  assert.equal(c.e0, '2025-09-27');
  assert.equal(c.e1, '2024-09-28');
  assert.equal(c.a0.receita.v, 400e9);
  assert.equal(c.a1.receita.v, 380e9);
});

test('SEC: margens, liquidez e dívida calculadas do balanço, com a data do ano fiscal', async () => {
  const M = await mod();
  const { fonte, metricas } = M.metricasSec(facts(), { cik: '0000320193', vm: 3.5e12, vmFonte: 'Finnhub' });
  const v = (id) => metricas.find((m) => m.id === id)?.valor;
  assert.equal(fonte.form, '10-K');
  assert.equal(fonte.periodo_fim, '2025-09-27');
  assert.match(fonte.url, /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/320193\/000032019325000079\/$/);
  assert.equal(v('margem_bruta'), 45);
  assert.equal(v('margem_operacional'), 32.5);
  assert.equal(v('pd_receita'), 8.5);
  assert.equal(v('liquidez_corrente'), 0.9375);
  assert.equal(v('divida_patrimonio'), +(90 / 70).toFixed(4));
  assert.equal(v('cobertura_juros'), 32.5);
  assert.equal(v('fcf'), 108e9);
  assert.equal(v('diluicao'), +((15 / 15.5 - 1) * 100).toFixed(4));
  assert.ok(metricas.every((m) => m.fonte === 'sec' && m.data === '2025-09-27'));
});

test('Piotroski: 9 critérios avaliados dão a nota; faltando um, não sai nota', async () => {
  const M = await mod();
  const c = M.contasSec(facts());
  const p = M.piotroski(c.a0, c.a1);
  assert.equal(p.criterios.length, 9);
  assert.equal(p.faltam.length, 0);
  // ROA>0, FCO>0, ROA subiu, FCO>lucro, alavancagem caiu, liquidez subiu, sem emissão, margem bruta subiu, giro subiu = 9
  assert.equal(p.nota, 9);
  const f = facts();
  delete f['us-gaap'].AssetsCurrent;
  const c2 = M.contasSec(f);
  assert.equal(M.piotroski(c2.a0, c2.a1).nota, null);
});

test('Altman Z: fórmula original com valor de mercado; bancos ficam de fora', async () => {
  const M = await mod();
  const c = M.contasSec(facts());
  const z = M.altmanZ(c.a0, 3.5e12);
  const esperado = 1.2 * (-10 / 360) + 1.4 * (-10 / 360) + 3.3 * (130 / 360) + 0.6 * (3500 / 290) + 400 / 360;
  assert.ok(Math.abs(z.z - esperado) < 1e-3);
  assert.equal(z.zona, 'segura');
  assert.equal(M.altmanZ(c.a0, null).z, null);
  const banco = M.metricasSec(facts(), { cik: '1', vm: 1e11, financeiro: true }).metricas.find((m) => m.id === 'altman_z');
  assert.equal(banco.valor, null);
  assert.match(banco.nota, /bancos/);
});

test('Finnhub: chaves viram métricas com período e data da série quando existe', async () => {
  const M = await mod();
  const ms = M.metricasFinnhub(finnhubJson(), '2026-12-12T15:00:00.000Z');
  const mb = ms.filter((m) => m.id === 'margem_bruta');
  assert.deepEqual(mb.map((m) => m.periodo), ['ttm', 'ano_fiscal', '5a']);
  assert.equal(mb[1].data, '2025-09-27');
  assert.equal(ms.find((m) => m.id === 'max_52s').quando, '2025-12-01');
  assert.ok(!ms.some((m) => m.chave === 'epsGrowth3Y'), 'valor que não é número não entra');
  assert.ok(ms.every((m) => m.consultado));
});

test('Junção: SEC vale no mesmo ano, Finnhub fica como conferência e diferença é marcada', async () => {
  const M = await mod();
  const sec = M.metricasSec(facts(), { cik: '1', vm: 3.5e12 }).metricas;
  const fin = M.metricasFinnhub(finnhubJson(), '2026-12-12T15:00:00.000Z');
  const tv = [{ id: 'margem_bruta', valor: 30, unidade: '%', fonte: 'tradingview', periodo: 'ttm', data: null, consultado: 'x' }];
  const grupos = M.juntar([sec, fin, tv]);
  const todas = grupos.flatMap((g) => g.metricas);
  const anual = todas.find((m) => m.id === 'margem_bruta' && m.periodo === 'ano_fiscal');
  assert.equal(anual.fonte, 'sec');
  assert.equal(anual.conferencia[0].fonte, 'finnhub');
  assert.equal(anual.divergente, false);
  const ttm = todas.find((m) => m.id === 'margem_bruta' && m.periodo === 'ttm');
  assert.equal(ttm.fonte, 'finnhub');
  assert.equal(ttm.divergente, true, '46,9% x 30% no mesmo período');
  const lc = todas.find((m) => m.id === 'liquidez_corrente' && m.periodo === 'ano_fiscal');
  assert.equal(lc.fonte, 'sec');
  assert.equal(lc.divergente, false);
  assert.deepEqual(grupos.map((g) => g.id).slice(0, 3), ['balanco', 'valuation', 'rentabilidade']);
});

test('Junção: ano fiscal diferente entre fontes não conta como divergência', async () => {
  const M = await mod();
  const a = { id: 'margem_bruta', valor: 45, unidade: '%', fonte: 'sec', periodo: 'ano_fiscal', data: '2025-09-27' };
  const b = { id: 'margem_bruta', valor: 30, unidade: '%', fonte: 'finnhub', periodo: 'ano_fiscal', data: '2024-09-28' };
  const m = M.juntar([[a], [b]])[0].metricas[0];
  assert.equal(m.divergente, false);
  assert.equal(m.conferencia[0].data, '2024-09-28');
});

test('TradingView: coluna desconhecida é retirada e o pedido refeito', async () => {
  const M = await mod();
  const pedidos = [];
  const fetcher = async (url, init) => {
    const cols = JSON.parse(init.body).columns;
    pedidos.push(cols);
    if (cols.includes('quick_ratio')) return new Response(JSON.stringify({ error: 'Unknown field "quick_ratio"' }), { status: 400 });
    return new Response(JSON.stringify({ data: [{ s: 'NASDAQ:AAPL', d: cols.map((c) => (c === 'gross_margin_ttm' ? 46.5 : c === 'sector' ? 'Electronic Technology' : c === 'enterprise_value_current' ? 3.6e12 : c === 'total_revenue_ttm' ? 4e11 : null)) }] }), { status: 200 });
  };
  const r = await M.tvScan('AAPL', fetcher);
  assert.equal(pedidos.length, 2);
  assert.deepEqual(r.retiradas, ['quick_ratio']);
  const t = M.metricasTv(r.row, r.colunas, 'agora');
  assert.equal(t.metricas.find((m) => m.id === 'margem_bruta').valor, 46.5);
  assert.equal(t.metricas.find((m) => m.id === 'ev_receita').valor, 9);
  assert.equal(t.setor, 'Electronic Technology');
});

test('Coleta completa com as três fontes e a rota com cache e ticker inválido', async () => {
  const M = await mod();
  const fetcher = async (url, init) => {
    if (url.includes('company_tickers')) return new Response(JSON.stringify({ 0: { cik_str: 320193, ticker: 'AAPL', title: 'Apple Inc.' } }));
    if (url.includes('companyfacts')) return new Response(JSON.stringify({ cik: 320193, facts: facts() }));
    if (url.includes('finnhub.io')) { assert.equal(init.headers['X-Finnhub-Token'], 'chave-de-teste-123'); return new Response(JSON.stringify(finnhubJson())); }
    if (url.includes('tradingview')) { const cols = JSON.parse(init.body).columns; return new Response(JSON.stringify({ data: [{ s: 'NASDAQ:AAPL', d: cols.map((c) => (c === 'operating_margin_ttm' ? 31.9 : null)) }] })); }
    throw new Error('url inesperada ' + url);
  };
  const j = await M.coletar('AAPL', { token: 'chave-de-teste-123', fetcher, agora: AGORA });
  assert.equal(j.ok, true);
  assert.equal(j.cik, '0000320193');
  assert.equal(j.fontes.sec.ok && j.fontes.finnhub.ok && j.fontes.tradingview.ok, true);
  const todas = j.grupos.flatMap((g) => g.metricas);
  assert.ok(todas.filter((m) => typeof m.valor === 'number').every((m) => m.fonte && (m.data || m.consultado)), 'nenhum número sem fonte e data');
  assert.ok(todas.find((m) => m.id === 'altman_z').valor > 2.99, 'Altman Z usa o valor de mercado do Finnhub');
  assert.equal(todas.find((m) => m.id === 'receita').moeda, 'USD');
  const E = (body, req, env, status = 200, cc = null) => new Response(JSON.stringify(body), { status, headers: cc ? { 'Cache-Control': cc } : {} });
  const bad = await M.metricasEuaRotaV1510(new Request('https://w.dev/v1/metricas-eua?ticker=../x'), {}, E, fetcher);
  assert.equal(bad.status, 400);
  const extra = await M.metricasEuaRotaV1510(new Request('https://w.dev/v1/metricas-eua?ticker=AAPL&x=1'), {}, E, fetcher);
  assert.equal(extra.status, 400);
  const ok = await M.metricasEuaRotaV1510(new Request('https://w.dev/v1/metricas-eua?ticker=aapl'), { FINNHUB_API_KEY: 'chave-de-teste-123' }, E, fetcher);
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).ticker, 'AAPL');
  const semChave = await M.coletar('AAPL', { token: '', fetcher, agora: AGORA });
  assert.equal(semChave.fontes.finnhub.ok, false);
  assert.equal(semChave.ok, true, 'a SEC sozinha ainda mostra o balanço');
});

test('Rota registrada no worker e no deploy; sem Supabase e sem chave no aparelho', () => {
  const w = ler('cloudflare/diario-noticias/producao-snapshot-v894.mjs');
  assert.match(w, /import \{metricasEuaRotaV1510\} from '\.\/metricas-eua-v1510\.mjs'/);
  assert.match(w, /pathname==='\/v1\/metricas-eua'\)return metricasEuaRotaV1510\(r,e,E\)/);
  const wf = ler('.github/workflows/cloudflare-noticias.yml');
  assert.match(wf, /'cloudflare\/diario-noticias\/metricas-eua-v1510\.mjs'/);
  assert.match(wf, /tests\/v1510-metricas-eua\.test\.cjs/);
  const mod = ler('cloudflare/diario-noticias/metricas-eua-v1510.mjs') + ler('src/analysis/metricas-eua-v1510.js');
  assert.doesNotMatch(mod, /supabase\.co|createClient|DiarioSupabase|sb\.from\(/i);
  assert.doesNotMatch(ler('src/analysis/metricas-eua-v1510.js'), /finnhub\.io|token=/i);
});

test('Aparelho: os 9 grupos sempre desenhados (altura fixa) e números formatados', () => {
  const h0 = cliente.htmlSecao('AAPL', { carregando: true });
  assert.equal((h0.match(/<details class="me-grupo"/g) || []).length, 9);
  assert.match(h0, /aria-busy="true"/);
  const dado = { ok: true, versao: 1510, ticker: 'AAPL', gerado_em: new Date().toISOString(), fontes: { sec: { ok: true, form: '10-K', periodo_fim: '2025-09-27', arquivado_em: '2025-10-31', url: 'https://www.sec.gov/Archives/edgar/data/320193/x/' }, finnhub: { ok: true, consultado_em: '2026-12-12T15:00:00Z' }, tradingview: { ok: false } },
    grupos: [{ id: 'rentabilidade', titulo: 'R', metricas: [{ id: 'margem_bruta', nome: 'Margem bruta', valor: 45, unidade: '%', fonte: 'sec', periodo: 'ano_fiscal', data: '2025-09-27', conferencia: [{ fonte: 'finnhub', valor: 45.02 }], divergente: false }] }] };
  const h1 = cliente.htmlSecao('AAPL', { dado });
  assert.equal((h1.match(/<details class="me-grupo"/g) || []).length, 9);
  assert.match(h1, /TradingView sem resposta/);
  assert.match(h1, /1 métrica/);
  cliente._abertos.add('AAPL:rentabilidade');
  const h2 = cliente.htmlSecao('AAPL', { dado });
  assert.match(h2, /45,0%/);
  assert.match(h2, /SEC · 10-K, arquivado em 31\/10\/2025/);
  assert.match(h2, /Confere com Finnhub 45,0%/);
  assert.match(h2, /Ano fiscal até 27\/09\/2025/);
  cliente._abertos.clear();
  assert.equal(cliente.formatar({ valor: 3.5e12, unidade: 'moeda', moeda: 'USD' }), 'US$ 3,50 tri');
  assert.equal(cliente.formatar({ valor: 3_500_000, unidade: 'milhoes' }), 'US$ 3,50 tri');
  assert.equal(cliente.formatar({ valor: -2.5, unidade: '%' }), '−2,5%');
  assert.equal(cliente.formatar({ id: 'piotroski', valor: 7, unidade: 'pontos' }), '7 de 9');
  assert.equal(cliente.formatar({ valor: null, unidade: '%' }), '');
});

test('Aparelho: carregado na ficha dos EUA e guardado no cache offline', () => {
  const idx = ler('src/index.html');
  assert.ok(idx.indexOf('src/analysis/metricas-eua-v1510.js') < idx.indexOf('src="analises-plus.js'), 'carrega antes da ficha');
  assert.match(ler('src/service-worker.js'), /"src\/analysis\/metricas-eua-v1510\.js"/);
  const ap = ler('src/analysis/analises-plus.js');
  assert.match(ap, /histFundHtml\(tk,'US'\)\+metricasEuaHtml\(tk\)\+'<\/div>'/);
  assert.match(ler('analises.css'), /\.me-grupo\{/);
});
