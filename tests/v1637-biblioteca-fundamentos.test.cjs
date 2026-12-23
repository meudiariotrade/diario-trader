'use strict';
// v1637: Biblioteca do Terminal com as fórmulas fundamentalistas e as regras de seleção, escritas como o código calcula.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const BIB = require(path.join(ROOT, 'src/analysis/biblioteca-fundamentos-v1637.js'));
const SI = require(path.join(ROOT, 'src/analysis/screeners-inteligencia.js'));

test('v1637 Biblioteca: itens completos, ids únicos e sem notação em R', () => {
  const itens = BIB.list();
  assert.ok(itens.length >= 40, 'esperava pelo menos 40 itens, veio ' + itens.length);
  assert.equal(new Set(itens.map((x) => x.id)).size, itens.length);
  const grupos = BIB.grupos().map((g) => g.id);
  assert.deepEqual(grupos, ['valuation', 'qualidade', 'selecao']);
  for (const it of itens) {
    assert.ok(grupos.includes(it.grupo), it.id);
    for (const k of ['nome', 'oque', 'telas']) assert.ok(String(it[k] || '').length >= 3, it.id + ' sem ' + k);
    for (const k of ['formula', 'dados', 'exemplo']) assert.ok(Array.isArray(it[k]) && it[k].length, it.id + ' sem ' + k);
    const txt = JSON.stringify(it);
    assert.doesNotMatch(txt, /\d\s?R\b(?![$])/, it.id + ' usa a notação em R');
    assert.match(BIB.exportMarkdown(it), /^# /);
  }
  for (const id of ['f-graham', 'f-bazin', 'f-bazin-dinamico', 'f-novo-bazin', 'f-gordon', 'f-preco-justo', 'f-dcf', 'f-tir-ntnb',
    'q-score-quant', 'q-fscore', 'q-saude', 'q-raio-x', 's-carteira-br', 's-carteira-eua', 's-carteira-fii', 's-minervini', 's-dupla', 's-rankings']) {
    assert.ok(BIB.get(id), 'faltou ' + id);
  }
});

test('v1637 Biblioteca: os exemplos batem com o motor do app', () => {
  const r2 = (x) => Math.round(x * 100) / 100;
  // Graham: preço 30, P/L 8, P/VP 1,2.
  assert.equal(r2(SI.grahamPorMultiplos(30, 8, 1.2)), 45.93);
  // Novo Bazin: R$ 1 bi × 60% ÷ 250 mi ações ÷ 7%.
  assert.equal(r2(SI.precoTeto(1e9, 0.6, 250e6, 0.07)), 34.29);
  // Preço justo único (indústria): Selic 13,75% e NTN-B real 7,5%; DPA = 30 × 8% = 2,40.
  const macro = { brasil: { selic_meta: { valor: 13.75 }, ipca_12m: { valor: 4.5 }, ntnb_real: { valor: 7.5 } } };
  const pj = SI.precoJustoAcao({ ticker: 'XPTO3', setor: 'Bens Industriais', preco: 30, pl: 8, pvp: 1.2, dividend_yield: 8, roe: 15 }, macro);
  assert.equal(r2(pj.graham), 45.93);
  assert.equal(r2(pj.bazin), 26.67);
  assert.equal(r2(pj.gordon), 18.84);
  assert.equal(r2(pj.justo), 30.48);
  assert.ok(/30,48/.test(BIB.get('f-preco-justo').exemplo.join(' ')));
  // Banco: ROE 20%, Ke 17,25%, VPA 30.
  const bk = SI.precoJustoAcao({ ticker: 'ITUB4', setor: 'Bancos', preco: 30, pl: 8, pvp: 1, dividend_yield: 6, roe: 20 }, macro);
  assert.equal(bk.justifiedPB, 1.22);
  assert.equal(r2(bk.precoJustoPB), 36.6);
  // v1637: as telas passam window.DiarioMacroFiscal, que é uma função. O motor precisa ler a Selic e a NTN-B dela.
  const pjFn = SI.precoJustoAcao({ ticker: 'XPTO3', setor: 'Bens Industriais', preco: 30, pl: 8, pvp: 1.2, dividend_yield: 8, roe: 15 }, () => macro);
  assert.equal(r2(pjFn.justo), 30.48);
  assert.equal(pjFn.keNominalPct, 17.25);
  const semMacro = SI.precoJustoAcao({ ticker: 'XPTO3', setor: 'Bens Industriais', preco: 30, pl: 8, pvp: 1.2, dividend_yield: 8, roe: 15 }, () => null);
  assert.equal(semMacro.keNominalPct, null, 'v1699: sem a taxa oficial não há Ke inventado'); assert.equal(semMacro.justo, null);
  // Score quant do exemplo.
  const row = { ticker: 'XPTO3', setor: 'Bens Industriais', roe: 18, roic: 15, margem_liquida: 10, pl: 8, ev_ebitda: 6, conversao_caixa: 1.1, volatilidade_12m: 30, dividend_yield: 7, momentum_12_1: 10 };
  assert.equal(Math.round(SI.diagnostics('BR', row).modelScore), 67);
});

async function montarTerminal() {
  const ws = { innerHTML: '' };
  const listeners = {};
  const el = () => ({ innerHTML: '', textContent: '', value: '', style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, addEventListener() {}, setAttribute() {}, appendChild() {}, querySelectorAll: () => [], querySelector: () => null, focus() {}, getBoundingClientRect: () => ({ width: 1000, height: 800, left: 0, top: 0 }) });
  const doc = { hidden: false, body: el(), documentElement: el(), getElementById: (id) => (id === 'bbg-workspace' ? ws : null), querySelectorAll: () => [], querySelector: () => null, addEventListener: (t, fn) => { (listeners[t] = listeners[t] || []).push(fn); }, createElement: () => el() };
  const store = {};
  const win = { location: { search: '', origin: 'https://x', href: 'https://x/terminal.html', pathname: '/terminal.html' }, localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem() {} }, history: { replaceState() {}, pushState() {} }, addEventListener() {}, removeEventListener() {}, postMessage() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), innerWidth: 1440, innerHeight: 900, fetch: () => Promise.reject(new Error('sem rede')) };
  win.self = win; win.top = win;
  const ctx = vm.createContext({ window: win, document: doc, console: { log() {}, warn() {}, error() {}, info() {} }, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, URLSearchParams, URL, AbortController, AbortSignal, Date, Math, JSON, Promise, Intl, Number, String, Object, Array, Map, Set, Error, RegExp, isFinite, parseFloat, parseInt, navigator: { userAgent: 'node' }, localStorage: win.localStorage, fetch: win.fetch, requestAnimationFrame: (f) => setTimeout(f, 0) });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/analysis/estrategias-biblioteca.js'), 'utf8'), ctx, { filename: 'estrategias-biblioteca.js' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/analysis/biblioteca-fundamentos-v1637.js'), 'utf8'), ctx, { filename: 'biblioteca-fundamentos-v1637.js' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/terminal-pro-v1563.js'), 'utf8'), ctx, { filename: 'terminal-pro-v1563.js' });
  await new Promise((r) => setTimeout(r, 150));
  const clicar = (sel, data) => {
    const alvo = { dataset: data };
    const t = { closest: (s) => (s === sel ? alvo : null) };
    for (const fn of listeners.click || []) fn({ target: t, preventDefault() {}, stopPropagation() {} });
  };
  return { ws, app: win.DiarioTerminalProApp, clicar };
}
const texto = (html) => html.replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('v1637 Terminal BIBLIOTECA: abas de fórmulas e seleção', async () => {
  const m = await montarTerminal();
  m.app.execCommand('BIBLIOTECA');
  await new Promise((r) => setTimeout(r, 80));
  let t = texto(m.ws.innerHTML);
  assert.match(t, /Estratégias \(14\)/);
  assert.match(t, /Valuation \(\d+\)/);
  assert.match(t, /Seleção \(\d+\)/);
  assert.match(m.ws.innerHTML, /role="tablist"/);
  assert.match(t, /PLAYBOOK QUANTITATIVO/);

  m.app.execCommand('BIBLIOTECA f-graham');
  await new Promise((r) => setTimeout(r, 80));
  t = texto(m.ws.innerHTML);
  assert.match(t, /√\(22,5 × LPA × VPA\)/);
  assert.match(t, /De onde vêm os dados/);
  assert.match(t, /R\$ 45,93/);
  assert.match(t, /Atenção: diferenças entre telas/);

  m.clicar('[data-bib-aba]', { bibAba: 'selecao' });
  await new Promise((r) => setTimeout(r, 50));
  t = texto(m.ws.innerHTML);
  assert.match(t, /BIBLIOTECA · SELEÇÃO/);
  assert.match(t, /Carteira BR \(Top 12\)/);

  m.clicar('[data-bib-id]', { bibId: 's-minervini' });
  await new Promise((r) => setTimeout(r, 50));
  t = texto(m.ws.innerHTML);
  assert.match(t, /Trend Template 8\/8/);
  assert.match(t, /2,5 vezes o risco/);

  m.clicar('[data-bib-aba]', { bibAba: 'estrategias' });
  await new Promise((r) => setTimeout(r, 50));
  assert.match(texto(m.ws.innerHTML), /PLAYBOOK QUANTITATIVO/);
});
