'use strict';
/* v1696 — auditoria do Duelo: central de preço ligada no app inteiro, preço buscado no Conselho, um preço por PDF e contas do servidor. */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), crypto = require('node:crypto');
const { withApp } = require('./helpers/app.cjs');

const HOJE = new Date().toISOString();
const base = (o) => ({ ticker: 'XXXX3', empresa: 'Teste', setor: 'Energy Minerals', preco_referencia: 41.57, pl: 3.8, pvp: 1.06, ev_ebitda: 2.9, roe: 30, roic: 18, margem_ebitda: 46, margem_liquida: 23, dividend_yield: 8.6, payout_implicito: 35, div_liq_ebitda: 1, fcf_yield: 17, momentum_12_1: 37, dist_mm200_pct: -5, rsi_14: 46, valor_mercado_brl: 5e11, liquidez_diaria_brl: 1e9, score_quant_br: 80, updated_at: HOJE, fundamentais_em: HOJE, tecnicos_em: HOJE, data_competencia_balanco: '2026-09-30', ...o });
const LET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', universo = [base({ ticker: 'PETR4', empresa: 'Petrobras' }), base({ ticker: 'PRIO3', empresa: 'Prio', preco_referencia: 55.85, pl: 7.3, roe: 21, dividend_yield: 0 })];
for (let i = 0; i < 170; i++) universo.push(base({ ticker: 'Q' + LET[i % 26] + LET[(i / 26) | 0] + 'X3', preco_referencia: 10, setor: ['Finance', 'Utilities', 'Retail Trade'][i % 3] }));

test('o app inteiro: a central entra e o Conselho mostra o preço de agora sem passar por Mercado', { timeout: 120000 }, () => withApp(async (browser, url) => {
  const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })).newPage(), erros = [], pedidos = [];
  let px = 40.62; p.on('pageerror', (e) => erros.push(e.message));
  await p.route(/^https:/, (r) => {
    const u = r.request().url(), json = (b) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(b) });
    if (/screeners\?market=BR/.test(u)) return json({ ok: true, market: 'BR', universe_complete: true, pipeline_origin: 'github-actions-public', last_update: HOJE, universe_rows: universo });
    if (/cotacoes-ativos/.test(u)) { pedidos.push(u); const it = {}; if (/PETR4/.test(u)) it['BR:PETR4'] = { px, d1: -2.2, at: new Date().toISOString(), fonte: 'TradingView' }; if (/PRIO3/.test(u)) it['BR:PRIO3'] = { px: 56.66, d1: 1.4, at: new Date().toISOString(), fonte: 'TradingView' }; return json({ itens: it }); }
    return r.abort();
  });
  await p.goto(url); await p.waitForFunction(() => window.DIARIO_PRONTO === true);
  const nomes = await p.evaluate(() => ({ preco: typeof DiarioDados.preco, macro: typeof DiarioDados.macro?.selic, dias: Object.keys(DiarioDiasSync) }));
  assert.deepEqual(nomes, { preco: 'function', macro: 'function', dias: ['observe', 'reset', 'stamp', 'mergeDays', 'resolve'] }, 'a central de preço e a junção de dias têm nomes separados');
  await p.evaluate(() => { document.getElementById('onb')?.remove(); DiarioRotas.navigate('analises'); });
  await p.locator('[data-an-sub="pesquisa"]').first().click(); await p.evaluate(() => DiarioAnalisesPlus.garantirDados());
  await p.locator('[data-an-cmodo="duelo"]').click(); await p.locator('#an-duelo-b').fill('PRIO3'); await p.locator('[data-an-duelo-run]').click();
  await p.waitForFunction(() => /40,62/.test(document.querySelector('.an-duelo-grid')?.innerText || '') && /56,66/.test(document.querySelector('.an-duelo-grid').innerText), null, { timeout: 15000 });
  const t = await p.locator('#an-root').innerText();
  assert.match(t, /MM200 -7,2%/, 'a distância da média anda com o preço'); assert.match(t, /Preço de \d\d\/\d\d \d\d:\d\d/);
  const a = await p.evaluate(() => { const v = DiarioAnalisesPlus.avaliarAtivo('PETR4'), q = DiarioDados.preco('PETR4', 'BR'); return { tela: v.preco, central: q.px, liv: v.livermore.veredito, fatos: v.graham.fatos.join(' ') }; });
  assert.equal(a.tela, a.central); assert.equal(a.liv, 'Neutro', 'abaixo da média de 200 não é Favorável');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); assert.ok(pedidos.length >= 1); assert.deepEqual(erros, []);
  // Markowitz: posição com peso e setor da mesma base.
  const mk = await p.evaluate(() => { window.carCalc = () => ({ BR: { pos: [{ tk: 'PETR4', peso: 70, setor: 'x' }, { tk: 'QAAX3', peso: 30, setor: 'y' }] }, US: { pos: [] } }); return DiarioAnalisesPlus.dueloAtivos('PETR4', 'QAAX3').markowitz; });
  assert.match(mk, /QAAX3 diversifica melhor.*70,0% vs.*30,0%/);
}));

test('a posição da Carteira leva peso e setor (sem isso Markowitz e o Comitê de Risco nunca funcionavam)', () => {
  const s = fs.readFileSync('src/domains/core/17-fontes-e-balancos.js', 'utf8'), i = s.indexOf('carCalc = function'); assert.match(s.slice(i, i + 1200), /peso: R\.peso[\s\S]*setor: R\.setor/);
});

function pdf() {
  const sb = { console, Buffer, Uint8Array, ArrayBuffer, DataView, TextEncoder, TextDecoder, URL, setTimeout, clearTimeout, Blob: globalThis.Blob, crypto: crypto.webcrypto, document: { createElement: () => ({}), getElementById: () => null, head: { appendChild() {} } } };
  sb.window = sb; sb.globalThis = sb; sb.self = sb; for (const f of ['src/analysis/screeners-inteligencia.js', 'src/analysis/screeners-relatorio.js']) vm.runInNewContext(fs.readFileSync(f, 'utf8'), sb, { filename: f }); return sb;
}
test('veredito do PDF: queda não é crescimento, negativo não vence, banco não vence em caixa e Graham é o da tela', () => {
  const sb = pdf(), R = sb.DiarioScreenersRelatorio, I = sb.DiarioScreenersInteligencia;
  const v = (a, b) => { const rs = [base(a), base(b)], st = rs.map((r) => I.diagnostics('BR', r, Date.now())), c = R.construirTabelaComparativa('BR', rs, st); return { c, k: Object.fromEntries(R.construirVereditoComparativo(c, st).criterios.map((x) => [x.titulo, x])) }; };
  const q = v({ ticker: 'PETR4', crescimento_lucro_3a: -16.4, graham_pts: 6, graham_veredito: 'Favorável' }, { ticker: 'PRIO3', crescimento_lucro_3a: -13.1, graham_pts: 4, graham_veredito: 'Cautela' });
  assert.equal(q.k['Maior crescimento do lucro'].vencedor, null); assert.match(q.k['Maior crescimento do lucro'].detalhe, /menor que o de antes/); assert.equal(q.k['Melhor empresa em fundamentos'].vencedor, 'PETR4');
  const n = v({ ticker: 'MGLU3', setor: 'Retail Trade', roe: -.1, roic: -.02, margem_liquida: -.03, graham_pts: -5, graham_veredito: 'Cautela', pl: 33 }, { ticker: 'HAPV3', setor: 'Health Services', roe: -.3, roic: -.3, margem_liquida: -.8, graham_pts: -4, graham_veredito: 'Cautela' });
  assert.equal(n.k['Melhor rentabilidade'].vencedor, null); assert.equal(n.k['Melhor empresa em fundamentos'].vencedor, null); assert.equal(n.c.a.pl, null, 'P/L não vale com prejuízo');
  const b = v({ ticker: 'ITUB4', setor: 'Finance', fcf_yield: 29.8 }, { ticker: 'BBSE3', setor: 'Finance', fcf_yield: 12, margem_liquida: 152 });
  assert.equal(b.k['Melhor geração de caixa'].vencedor, null); assert.equal(b.c.b.mgLiq, null); assert.equal(b.c.a.divEbitda, null);
  assert.equal(q.c.linhas.find((x) => x.label === 'Preço justo').vencedor, null, 'preço justo e margem não contam duas vezes');
  assert.doesNotMatch(R.fotoSetorOperacional({ ticker: 'HAPV3', setor: 'Health Services', empresa: 'Hapvida Participacoes e Investimentos SA' }).path, /mineracao|bancos/);
  for (const c of [q, n, b]) assert.doesNotMatch(JSON.stringify(c.k), /N\/D|undefined|NaN/);
});

test('servidor: moeda do balanço, ações totais, trimestre pela data, variação do dia e proventos', async () => {
  const D = await import('../supabase/functions/pesquisa/dados.ts'), T = await import('../supabase/functions/pesquisa/relatorio.ts');
  assert.equal(T.variacaoLucro(131.6, -24.4), 'virou lucro'); assert.equal(T.variacaoLucro(-83.5, 87.1), 'virou prejuízo'); assert.equal(T.variacaoLucro(-72.46, -55.22), 'prejuízo 31,2% maior'); assert.equal(T.variacaoLucro(-10.7, -72.46), 'prejuízo 85,2% menor'); assert.equal(Math.round(T.variacaoLucro(110, 100)), 10);
  const L = (l) => ({ trimestral: { totalRevenue: [], netIncome: l.map(([data, valor]) => ({ data, valor })) } });
  const m = T.trimestres(L([['2025-06-30', 2.42], ['2025-12-31', 2.3], ['2026-03-31', 2.14], ['2026-06-30', 2.41], ['2026-09-30', 2.33]]));
  assert.equal(m.at(-1).yoy, null, 'sem set/25 não há ano a ano'); assert.equal(m[1].qoq, null, 'dez contra jun não é trimestre a trimestre'); assert.ok(Math.abs(m.at(-2).yoy + 0.41) < .01, 'jun/26 contra jun/25');
  assert.deepEqual(D.proventos12m(0.02, .076, .723, 4.23, 38.86).dividendos_12m_base, 'pelo dividend yield'); assert.equal(D.proventos12m(0.02, .023, .723, 4.23, 38.86).dividendos_12m, null); assert.equal(D.proventos12m(4.59, .127, .968, 4.78, 35.82).dividendos_12m, 4.59);
  const f = { ticker: 'PETR4', mercado: 'B3', moeda: 'BRL', moeda_serie: 'USD', preco: 40.63, hora: HOJE, setor: 'Energy', industria: 'Oil & Gas', lpa: 11.01, vpa: 39.16, fcl: 115.58e9, divida_total: 362.51e9, caixa: 62.64e9, acoes: 13.66e9, pl: 3.69, pvp: 1.04, dy: .09, valor_mercado: 555e9, dividendos_12m: 3.6, anual: { freeCashFlow: [25, 31.1, 40].map((x) => ({ data: '2025-12-31', valor: x * 1e9, moeda: 'USD' })) } };
  const v = T.valuation(f, {}, 5.52); assert.ok(Math.abs(v.dcf.fcl - 31.1e9 * 5.52) < 1e6); assert.equal(v.dcf.cambio, 5.52); assert.ok(v.dcf.preco > 60); assert.equal(T.valuation(f, {}, null).dcf.fcl, 115.58e9, 'sem câmbio usa os 12 meses em reais, nunca dólar como real');
  const foto = D.validarFoto({ PETR4: { px: 40.8, em: HOJE, d1: -1.85, dy: 8.8, fin: false, setor: 'Commodities Cíclicas', fonte: 'TradingView' }, X: { px: 1, em: HOJE } }, ['PETR4']);
  assert.deepEqual(Object.keys(foto), ['PETR4']); assert.equal(D.validarFoto({ PETR4: { px: 40, em: '2020-01-01' } }, ['PETR4']), null);
  const g = D.aplicarFoto(f, foto.PETR4); assert.equal(g.preco, 40.8); assert.equal(g.variacao_dia, -1.85); assert.ok(Math.abs(g.pl - 3.69 * 40.8 / 40.63) < 1e-9); assert.equal(D.aplicarFoto(f, { px: 4, em: HOJE }), f, 'preço muito distante é recusado');
});

test('servidor: um preço só no relatório, aviso quando falta IA e frase que contradiz a margem é barrada', async () => {
  const M = await import('../supabase/functions/pesquisa/motor.ts'), agora = Math.floor(Date.now() / 1000);
  const c = { diario: [[agora - 86400, 40, 41, 39, 40.5, 1], [agora, 40.6, 40.7, 40.2, 40.63, 1]], semanal: [[agora - 86400, 40, 41, 39, 40.63, 2]] }; M.umPreco(c, { preco: 40.8, hora: new Date().toISOString() });
  assert.deepEqual([c.diario[1][4], c.diario[1][2], c.semanal[0][4]], [40.8, 40.8, 40.8]);
  const tec = [{ ticker: 'PETR4', valuation: { margens: { dcf: -5 } } }, { ticker: 'PRIO3', valuation: { margens: { dcf: null } } }];
  assert.ok(M.contradizValuation('A Petrobras exibe métricas positivas no fluxo de caixa descontado.', tec)); assert.equal(M.contradizValuation('O DCF aponta preço acima do valor estimado.', tec), null);
  const p = { dados: { PETR4: { ticker: 'PETR4', nome: 'Petrobras', mercado: 'B3', moeda: 'BRL', preco: 40.8, hora: HOJE, preco_fonte: 'TradingView', fontes: [], trimestral: {}, anual: {} } }, fontes: [], consultado_em: HOJE };
  const r = await M.redigir({ modo: 'ANALISE', texto: 'ANALISE PETR4', tickers: ['PETR4'] }, p, { tecnico: [{ ticker: 'PETR4', valuation: { preco: 40.8, margens: {}, premissas: {} } }] }, () => undefined, async () => Response.json({}, { status: 503 }));
  assert.equal(r.sem_ia, true); assert.match(r.texto, /A IA não respondeu desta vez/); assert.equal(r.precos.PETR4.px, 40.8); assert.doesNotMatch(r.texto, /\dT\d\d:\d\d/);
});
