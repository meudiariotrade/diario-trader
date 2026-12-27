'use strict';
// v1525: o que só existia no Screener antigo (sem botão desde a v1520) passa para Research › Rankings:
// Top 10 auditado + PDF, seleção de até 10 ativos para PDF, lista de observação (★), filtro de custódia,
// filtro "abaixo do preço justo por" e o perfil Bancos & Seguros.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { withApp } = require('./helpers/app.cjs');

const ap = fs.readFileSync('src/analysis/analises-plus.js', 'utf8');
const an = fs.readFileSync('src/analysis/analises.js', 'utf8');
const bloco = ap.slice(ap.indexOf('const T10={br:{},us:{}}'), ap.indexOf("d.addEventListener('toggle',ev=>{const dt=ev.target;if(!dt?.matches?.('#ap-root [data-ap-t10]')"));

function ctx(extra = {}) {
  const store = {};
  const c = {
    E: (x) => String(x ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])),
    fmt: (n, dg = 1) => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: dg, maximumFractionDigits: dg }),
    render: () => {}, localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } },
    w: { DiarioScreeners: { observados: () => ['PETR4'], holdings: () => [{ ticker: 'VALE3' }] } },
    JSON, Set, Map, Array, String, Number, Math,
    ...extra,
  };
  vm.runInNewContext(bloco + '\nthis.api={custodiaOk,abaixoOk,acoes1525,selBarra1525,t10Html,selLer,selGravar,carteiraSet,obsLista,T10};', c);
  return c;
}

test('custódia e "abaixo do preço justo" filtram pelo que está na carteira, na ★ e nos preços justos', () => {
  const { api } = ctx();
  const cart = api.carteiraSet(), obs = new Set(api.obsLista());
  assert.equal(api.custodiaOk('VALE3', 'carteira', cart, obs), true);
  assert.equal(api.custodiaOk('PETR4', 'carteira', cart, obs), false);
  assert.equal(api.custodiaOk('PETR4', 'fora', cart, obs), true);
  assert.equal(api.custodiaOk('PETR4', 'observados', cart, obs), true);
  assert.equal(api.custodiaOk('ITUB4', 'observados', cart, obs), false);
  assert.equal(api.abaixoOk({ preco: 30, graham: 40 }, 'graham'), true);
  assert.equal(api.abaixoOk({ preco: 30, graham: 25 }, 'graham'), false);
  assert.equal(api.abaixoOk({ preco: 30, graham: null }, 'graham'), false);
  assert.equal(api.abaixoOk({ preco: 30, justo: 31 }, 'justo'), true);
});

test('seleção do PDF: até 10 por mercado, botão desligado quando cheio, ★ com aria-pressed', () => {
  const { api } = ctx();
  api.selGravar({ br: ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'B1'], us: [] });
  const h = api.acoes1525('PETR4');
  assert.match(h, /data-ap-obs="PETR4" aria-pressed="true"/);
  assert.match(h, /data-ap-sel="PETR4" aria-pressed="false" disabled/);
  assert.match(h, /\(10\/10\)/);
  assert.match(api.selBarra1525('br'), /Gerar PDF da seleção/);
  api.selGravar({ br: ['PETR4', 'VALE3'], us: [] });
  assert.match(api.selBarra1525('br'), /PDF comparativo \(2 ativos\)/);
  assert.equal(api.selBarra1525('us'), '');
});

test('Top 10 auditado: lista com motivo, ponto a conferir, nota e PDF; nada sem dado vira número', () => {
  const entries = [{ rank: 1, score: 84, note: 8.4, caution: 'balanço de 2025', row: { ticker: 'WEGE3' },
    diagnosis: { company: 'WEG <SA>', parts: [{ name: 'Qualidade', score: 1, points: 27, weight: 30 }, { name: 'Valuation', score: null, points: 0, weight: 30 }] } }];
  const { api } = ctx({ w: { DiarioScreeners: {}, DiarioScreenersTop10: { generate: () => ({ entries, reason: 'Critério X.' }) } } });
  api.T10.br.data = { rows: [], total: 400, coverage: { com_score: 380 } };
  const h = api.t10Html('br');
  assert.match(h, /id="ap-t10-br"/);
  assert.match(h, /data-ap-ativo="WEGE3"/);
  assert.match(h, /WEG &lt;SA&gt;/, 'nome escapado');
  assert.match(h, /Por que entrou: Qualidade: 2,7\/3,0/);
  assert.doesNotMatch(h, /Valuation:/, 'critério sem dado não entra no motivo');
  assert.match(h, /A conferir: balanço de 2025/);
  assert.match(h, /84<small class="ap-mut"> \/ 100/);
  assert.match(h, /data-ap-t10pdf="br"/);
  assert.match(h, /1 empresas aprovadas; 380 com nota entre 400/);
  const vazio = ctx({ w: { DiarioScreeners: {}, DiarioScreenersTop10: { generate: () => ({ entries: [], reason: '' }) } } });
  vazio.api.T10.us.data = { rows: [], total: 600, coverage: { com_score: 500 } };
  assert.match(vazio.api.t10Html('us'), /formulário SEC[\s\S]*Nenhuma empresa passou na conferência/);
  assert.doesNotMatch(vazio.api.t10Html('us'), /data-ap-t10pdf/);
});

test('ligações: perfil Bancos & Seguros, filtros novos e API do Screener exposta', () => {
  assert.match(ap, /bancos:\{n:'Bancos & Seguros'/);
  assert.match(ap, /data-ap-f="cust"/);
  assert.match(ap, /data-ap-f="abaixo"/);
  assert.match(ap, /k==='cust'\|\|k==='abaixo'\?t\.value/);
  assert.match(ap, /cust:'',abaixo:'',page:0/);
  assert.match(an, /w\.DiarioScreeners=\{top10:async\(m,refresh\)=>rankedSnapshot\(await getGlobalSnapshot\(/);
  assert.match(an, /,alternaObs,universo:/);
});

const rows = Array.from({ length: 170 }, (_, i) => ({
  ticker: ['PETR4', 'VALE3', 'ITUB4', 'BBAS3', 'WEGE3'][i] || ('T' + String.fromCharCode(65 + Math.floor(i / 26) % 26) + String.fromCharCode(65 + i % 26) + 'X3'),
  empresa: 'Empresa ' + i, setor: i % 7 === 0 ? 'Bancos' : 'Energia', preco_referencia: 10 + i % 40, pl: 5 + i % 20, pvp: 0.8 + (i % 10) / 5,
  dividend_yield: 2 + i % 9, roe: 5 + i % 25, roic: 4 + i % 20, ev_ebitda: 3 + i % 10, div_liq_ebitda: i % 4, liquidez_diaria_brl: 2e6 + i * 1e5,
  score_quant_br: 3 + (i % 70) / 10, market_cap: 1e9 * (1 + i),
}));
const snap = { ok: true, market: 'BR', universe_complete: true, universe_rows: rows, rows: rows.slice(0, 50), pipeline_origin: 'github-actions-public', last_update: new Date().toISOString(), total: 170, coverage: { com_score: 170 } };

test('tela (390 e 1440): ★ e seleção na ficha, filtro "Só observados", barra da seleção e Top 10 sem rolagem lateral', { timeout: 150000 }, async () => withApp(async (browser, base) => {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } }), erros = [];
  p.on('pageerror', (e) => erros.push(e.message));
  const base_ = (r) => r.fulfill({ json: snap, headers: { 'access-control-allow-origin': '*' } });
  await p.route('**/v1/screeners**', base_);
  await p.route('https://**', (r) => (r.request().url().includes('/v1/screeners') ? base_(r) : r.abort()));
  await p.goto(base + '/');
  await p.waitForFunction(() => window.DiarioRotas && window.DiarioAnalisesPlus);
  await p.waitForTimeout(2500); // inicialização do app sem conta (sem tela de demonstração)
  await p.evaluate(() => DiarioRotas.navigate('analises'));
  await p.waitForTimeout(1000);
  await p.evaluate(() => document.querySelector('[data-an-sub="rankpro"]')?.click());
  await p.locator('[data-ap-f="cust"]').waitFor();
  await p.evaluate(() => { const b = document.createElement('button'); b.dataset.apAtivo = 'PETR4'; document.querySelector('#ap-root').appendChild(b); b.click(); });
  await p.locator('[data-ap-obs="PETR4"]').click();
  await p.locator('[data-ap-sel="PETR4"]').click();
  assert.equal(await p.getAttribute('[data-ap-obs="PETR4"]', 'aria-pressed'), 'true');
  assert.deepEqual(JSON.parse(await p.evaluate(() => localStorage.getItem('dt-observar-v847'))), ['PETR4']);
  await p.evaluate(() => document.querySelector('[data-ap-voltar-topo]')?.click());
  await p.selectOption('[data-ap-f="cust"]', 'observados');
  await p.waitForFunction(() => /1–1 de 1/.test(document.querySelector('.ap-pag-info')?.textContent || ''));
  assert.match(await p.locator('.ap-sel1525').innerText(), /1 \/ 10 ativos[\s\S]*PETR4/);
  await p.locator('#ap-t10-br > summary').click();
  await p.waitForFunction(() => /Nenhuma empresa passou|aprovadas/.test(document.querySelector('#ap-t10-br')?.innerText || ''), null, { timeout: 20000 });
  for (const width of [390, 1440]) {
    await p.setViewportSize({ width, height: 900 });
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, 'sem rolagem lateral em ' + width);
  }
  assert.deepEqual(erros, []);
}));
