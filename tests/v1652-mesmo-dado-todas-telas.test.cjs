// v1652 — Regra do Luciano: todas as telas mostram o mesmo dado. Cada tela chama a fonte única
// (DiarioDados / DiarioPreco); os testes v1652-terminal, v1652-research e v1652-app conferem cada
// tela contra ela. Este junta tudo: mesmo cenário, mesmos números em Terminal, Research e app.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const raiz = path.join(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');

function ambiente() {
  const agora = Date.parse('2026-12-20T17:00:00Z');
  const ctx = { console, Date, Math, JSON, Promise, Intl, Object, Array, Number, String, Boolean, Set, Map, URLSearchParams, setTimeout, clearTimeout };
  ctx.window = ctx; ctx.globalThis = ctx;
  ctx.CQ = { pf: {}, saved: { PETR4: { px: 45.80, d1: 0.1, tk: 'PETR4', em: '2026-12-18T20:55:00Z' } }, d: {} };
  ctx.fetch = async () => ({ ok: false });
  vm.createContext(ctx);
  vm.runInContext(ler('src/shared/taxas-registro-v1699.js'), ctx);
  vm.runInContext(ler('src/shared/dados-unicos-v1652.js'), ctx);
  vm.runInContext(ler('src/shared/preco-unico.js'), ctx);
  ctx.DiarioPreco._memo['BR:PETR4'] = { px: 45.86, d1: 0.3, ant: 45.72, at: '2026-12-18T21:10:00Z', fonte: 'TradingView', lido: agora };
  ctx.DiarioDados.alimentar({
    juros: { selic: { v: 13.75, d: '2026-12-18' }, cdi: { v: 13.65, d: '2026-12-18' } },
    fred: { DFEDTARU: [['2026-12-18', 4.25]], DFEDTARL: [['2026-12-18', 4.0]], EFFR: [['2026-12-18', 4.08]], DGS10: [['2026-12-18', 4.41]] },
    macroFiscal: { brasil: { selic_meta: { valor: 13.75 }, ipca_12m: { valor: 4.82, data: '01/11/2026' } } }
  });
  return { ctx, agora };
}

test('v1652: preço único — Profit salvo 45,80 (20:55) perde para o fechamento 45,86 (21:10) em toda tela', () => {
  const { ctx, agora } = ambiente();
  const q = ctx.DiarioPreco.get('PETR4', 'BR', agora);
  assert.equal(q.px, 45.86);
  assert.equal(ctx.DiarioDados.preco('PETR4', 'BR').px, 45.86);
  // Profit ao vivo (≤ 3 min) passa na frente de tudo
  ctx.CQ.pf.PETR4 = { px: 46.01, em: new Date(agora - 60000).toISOString() };
  assert.equal(ctx.DiarioPreco.get('PETR4', 'BR', agora).px, 46.01);
  assert.equal(ctx.DiarioPreco.get('PETR4', 'BR', agora).fonte, 'Profit');
});

test('v1652: fundamentos — P/L, P/VP e DY refeitos pelo mesmo preço e com os mesmos limites', () => {
  const { ctx } = ambiente();
  const row = { ticker: 'PETR4', preco_referencia: 45.71, pl: 4.2, pvp: 1.1, dividend_yield: 8.1, valor_mercado_brl: 600e9 };
  const m = ctx.DiarioDados.multiplos(row, 45.86);
  assert.equal(+m.pl.toFixed(2), 4.21);
  assert.equal(+m.dy.toFixed(2), 8.07);
  assert.equal(ctx.DiarioDados.multiplos({ preco_referencia: 10, pl: 250 }, 10).pl, null, 'P/L acima de 200 vira sem dado em toda tela');
  assert.equal(ctx.DiarioDados.multiplos({ preco_referencia: 10, dividend_yield: 117.8 }, 10).dy, null, 'DY acima de 35% vira sem dado');
});

test('v1652: macro — Fed, Selic, CDI, IPCA e juro real têm um número só', () => {
  const { ctx } = ambiente();
  const M = ctx.DiarioDados.macro;
  assert.equal(M.fed().v, 4.125);
  assert.equal(M.fed().texto, '4,00–4,25%');
  assert.equal(M.selic().v, 13.75);
  assert.equal(M.cdi().v, 13.65);
  assert.equal(M.ipca12().v, 4.82);
  assert.equal(M.juroReal().v, Math.round((((1.1375) / (1.0482)) - 1) * 10000) / 100);
  assert.equal(M.us10y().v, 4.41);
});

test('v1652: cada tela que mostra esses dados lê da fonte única', () => {
  const telas = {
    'src/terminal-pro-v1563.js': ['DiarioPreco', 'DiarioDados.multiplos', 'DiarioDados.macro', 'D.alimentar('],
    'src/navigation/terminal-funcoes-v1644.js': ['DiarioDados.macro', 'fundUnico'],
    'src/analysis/analises-plus.js': ['DiarioDados.preco', 'DiarioDados.multiplos', 'DiarioDados.garantirPrecos'],
    'src/analysis/analises.js': ['DiarioDados'],
    'src/analysis/screeners-inteligencia.js': ['DiarioDados'],
    'src/analysis/screeners-relatorio.js': ['DiarioDados'],
    'src/analysis/pesquisa-pdf.js': ['DiarioDados'],
    'src/analysis/research-teses-quant.js': ['DiarioDados'],
    'src/shared/fichas-completas-v1633.js': ['DiarioDados.multiplos'],
    'src/shared/macro-global-v1315.js': ['DiarioDados'],
    'src/shared/macro-context-engine-v1520.js': ['DiarioDados'],
    'src/shared/ficha-ativo.js': ['DiarioPreco'],
    'src/market/mapa-calor-v1599.js': ['DiarioPreco'],
    'src/shared/indices-b3-v1301.js': ['DiarioPreco'],
    'src/domains/core/17-fontes-e-balancos.js': ['DiarioPreco'],
    'src/domains/core/02-estado-e-persistencia.js': ['DiarioPreco'],
    'src/domains/core/09-operacoes-e-estudos.js': ['DiarioPreco']
  };
  for (const [f, deve] of Object.entries(telas)) {
    const s = ler(f);
    for (const d of deve) assert.ok(s.includes(d), f + ' deveria usar ' + d);
  }
  assert.ok(ler('src/index.html').includes('src/shared/dados-unicos-v1652.js'));
  const term = ler('src/terminal.html');
  assert.ok(term.indexOf('dados-unicos-v1652.js') < term.indexOf('preco-unico.js') && term.indexOf('preco-unico.js') < term.indexOf('terminal-pro-v1563.js'));
});

test('v1652: opções — Research e Terminal usam a mesma grade da ponte e o mesmo preço à vista; vencidas saem', () => {
  const op = ler('src/domains/core/09-operacoes-e-estudos.js');
  assert.match(op, /filter\(\(b\) => String\(opgVenc\(a, b\)\) >= loc\(\)\.slice\(0, 10\)\)/);
  assert.match(op, /window\.DiarioPreco\?\.get\?\.\(t, "BR"\)/);
  const t = ler('src/terminal-pro-v1563.js');
  assert.match(t, /state\.cache\.opcPonte = m;/);
  assert.match(t, /function omonDados\(tk\)/);
  assert.match(t, /const pu = tk \? b3Quote\(tk\) : null;/);
  assert.match(ler('src/navigation/terminal-launcher-v1563.js'), /opcoes, ts: Date\.now\(\) \}/);
});

test('v1654: fundamentos dos EUA — Terminal e Research com os mesmos números', () => {
  const { ctx } = ambiente();
  const row = { ticker: 'AAPL', preco_referencia: 330, pl: 33, forward_pe: 30, pvp: 50, dividend_yield: 0.45, total_shareholder_yield: 3.3, market_cap_usd: 5e12, roic: 45 };
  const cons = { close: 337.76, forwardPE: null };
  const fu = ctx.DiarioDados.fundamentosUS(row, 340, cons);
  assert.equal(+fu.pl.toFixed(2), +(33 * 340 / 330).toFixed(2));
  assert.equal(+fu.peProj.toFixed(2), +(30 * 340 / 330).toFixed(2), 'sem forward no consenso: forward da coleta pelo preço único');
  assert.equal(+ctx.DiarioDados.fundamentosUS(row, 340, { close: 337.76, forwardPE: 31 }).peProj.toFixed(2), +(31 * 340 / 337.76).toFixed(2));
  assert.equal(+fu.dy.toFixed(3), +(0.45 * 330 / 340).toFixed(3));
  const t = ler('src/terminal-pro-v1563.js'), a = ler('src/analysis/analises-plus.js');
  assert.match(t, /D\.fundamentosUS\(row, num\(q\?\.px\) > 0 \? num\(q\.px\) : null, cons\)/);
  assert.match(t, /async function ensureFundUs\(\)/);
  assert.match(a, /w\.DiarioDados\?\.fundamentosUS\?\.\(r,px,cons\)/);
  assert.equal((a.match(/fu\.peProj\?\?fu\.pl/g) || []).length, 2, 'tabela e ficha do Research usam a mesma regra');
});
