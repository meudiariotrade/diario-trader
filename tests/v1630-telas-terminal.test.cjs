'use strict';
// v1630: telas do Terminal sem espaço vazio e funções novas (MOST, IMAP, ECST, ADR, CORR).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src/terminal-pro-v1563.js');

async function montar() {
  const ws = { innerHTML: '' };
  const listeners = {};
  const el = () => ({ innerHTML: '', textContent: '', value: '', style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, addEventListener() {}, setAttribute() {}, appendChild() {}, querySelectorAll: () => [], querySelector: () => null, focus() {}, getBoundingClientRect: () => ({ width: 1000, height: 800, left: 0, top: 0 }) });
  const doc = { hidden: false, body: el(), documentElement: el(), getElementById: (id) => (id === 'bbg-workspace' ? ws : null), querySelectorAll: () => [], querySelector: () => null, addEventListener: (t, fn) => { (listeners[t] = listeners[t] || []).push(fn); }, createElement: () => el() };
  const store = {};
  const win = { location: { search: '', origin: 'https://x', href: 'https://x/terminal.html', pathname: '/terminal.html' }, localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem() {} }, history: { replaceState() {}, pushState() {} }, addEventListener() {}, removeEventListener() {}, postMessage() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), innerWidth: 1440, innerHeight: 900, fetch: () => Promise.reject(new Error('sem rede')) };
  win.self = win; win.top = win;
  const ctx = vm.createContext({ window: win, document: doc, console: { log() {}, warn() {}, error() {}, info() {} }, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, URLSearchParams, URL, AbortController, AbortSignal, Date, Math, JSON, Promise, Intl, Number, String, Object, Array, Map, Set, Error, RegExp, isFinite, parseFloat, parseInt, navigator: { userAgent: 'node' }, localStorage: win.localStorage, fetch: win.fetch, requestAnimationFrame: (f) => setTimeout(f, 0) });
  vm.runInContext(fs.readFileSync(SRC, 'utf8'), ctx, { filename: 'terminal-pro-v1563.js' });
  await new Promise((r) => setTimeout(r, 150));
  const app = win.DiarioTerminalProApp;
  const st = app.state;
  const agora = Date.now();
  const dia = 86400;
  const t0 = Math.floor(agora / 1000) - 300 * dia;
  const serie = (base, passo, ruido) => Array.from({ length: 280 }, (_, i) => ({ t: t0 + i * dia, o: base, h: base, l: base, c: base * (1 + passo * i + ruido * Math.sin(i * 1.7)), v: 1 }));
  // Velas no cache do loadCandles (chave "cf|1d").
  for (const [k, b, p, r] of [['IBOV', 160000, 0.0004, 0.01], ['USDBRL', 5.6, -0.0002, 0.008], ['SPX', 7000, 0.0005, 0.01], ['NDX', 27000, 0.0006, 0.012], ['DXY', 105, 0.0001, 0.004], ['US10Y', 4.5, 0.0003, 0.02], ['BRENT', 80, -0.0003, 0.02], ['OURO', 2400, 0.0008, 0.01], ['BTC', 45000, 0.001, 0.03], ['VIX', 18, 0, 0.1], ['PETR4', 38, 0.0003, 0.015], ['PRIO3', 45, 0.0002, 0.02], ['VALE3', 60, -0.0002, 0.015]]) {
    st.cache.candles.set(k + '|1d', { sym: { cf: k, disp: k }, iv: '1d', all: serie(b, p, r), ts: agora });
  }
  st.cache.indicesB3 = { indices: {
    IBOV: { data: '2026-12-18', redutor: 1000, itens: [['ITUB4', 100, 8.9], ['VALE3', 90, 8.8], ['PETR4', 80, 7.7], ['BBAS3', 50, 3], ['WEGE3', 40, 3], ['ELET3', 30, 2.5], ['SBSP3', 30, 4.2], ['MGLU3', 10, 0.5]] },
    IFNC: { itens: [['ITUB4', 1, 20], ['BBAS3', 1, 10]] }, IMAT: { itens: [['VALE3', 1, 30]] }, IEEX: { itens: [['ELET3', 1, 20]] }, UTIL: { itens: [['SBSP3', 1, 20], ['ELET3', 1, 10]] }, ICON: { itens: [['MGLU3', 1, 5]] }, INDX: { itens: [['WEGE3', 1, 5], ['PETR4', 1, 20]] }
  } };
  const at = new Date().toISOString();
  st.cache.b3q = { ts: agora, map: {
    ITUB4: { px: 40, ant: 39, d1: 2.56, fonte: 'TradingView', at }, VALE3: { px: 59, ant: 60, d1: -1.67, fonte: 'TradingView', at }, PETR4: { px: 38.5, ant: 38, d1: 1.32, fonte: 'TradingView', at },
    BBAS3: { px: 28, ant: 28.2, d1: -0.71, fonte: 'TradingView', at }, WEGE3: { px: 50, ant: 49, d1: 2.04, fonte: 'TradingView', at }, ELET3: { px: 45, ant: 45, d1: 0, fonte: 'TradingView', at },
    SBSP3: { px: 120, ant: 118, d1: 1.69, fonte: 'TradingView', at }, MGLU3: { px: 9, ant: 9.5, d1: -5.26, fonte: 'TradingView', at }, PETR3: { px: 41, ant: 40.5, d1: 1.2, fonte: 'TradingView', at }
  } };
  st.cache.usq = { ts: agora, map: { 'PBR.A': { px: 13, ant: 12.8, d1: 1.56 }, VALE: { px: 10.4, ant: 10.6, d1: -1.89 }, ITUB: { px: 7.1, ant: 6.95, d1: 2.16 }, EWZ: { px: 29.7, ant: 29.5, d1: 0.68 } } };
  st.cache.fredEua = { gerado_em: '2026-12-18T10:00:00Z', series: {
    CPIAUCSL: Array.from({ length: 30 }, (_, i) => [`${2024 + Math.floor((i + 5) / 12)}-${String(((i + 5) % 12) + 1).padStart(2, '0')}-01`, 320 + i]),
    UNRATE: [['2026-10-01', 4.1], ['2026-11-01', 4.0]], DGS10: Array.from({ length: 300 }, (_, i) => [new Date((t0 + i * dia) * 1000).toISOString().slice(0, 10), 4.5 + i / 1000]),
    DGS2: Array.from({ length: 300 }, (_, i) => [new Date((t0 + i * dia) * 1000).toISOString().slice(0, 10), 4.3 + i / 2000]), DFEDTARU: [['2026-01-01', 4.5], ['2026-12-18', 4.25]]
  } };
  st.cache.macroFiscal = { brasil: { selic_meta: { valor: 13.75, anterior: 13.75, data: '27/01/2027' }, ipca_12m: { valor: 4.82, anterior: 4.63, data: '01/11/2026' }, cdi_mensal: Array.from({ length: 24 }, (_, i) => [`2025-${String((i % 12) + 1).padStart(2, '0')}`, 1.05]) } };
  st.cache.juros = { curva: [{ rotulo: 'Jan/27', taxa: 13.6 }, { rotulo: 'Jan/28', taxa: 13.1 }, { rotulo: 'Jan/29', taxa: 13.0 }, { rotulo: 'Jan/31', taxa: 13.2 }] };
  st.cache.fluxo = { linhas: Array.from({ length: 30 }, (_, i) => ({ d: `2026-11-${String(i + 1).padStart(2, '0')}`, est: (i % 3 ? 1 : -1) * (100 + i * 10), inst: 50, pf: -20 })), ultimo: { d: '2026-12-16', est: -629.4 } };
  return { ws, app, st };
}
const texto = (html) => html.replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
const abrir = async (m, cmd) => { m.app.execCommand(cmd); await new Promise((r) => setTimeout(r, 120)); return m.ws.innerHTML; };

test('v1630 MOST e IMAP: pontos pela conta da B3 e setor pelos índices setoriais', async () => {
  const m = await montar();
  const most = texto(await abrir(m, 'MOST'));
  // ITUB4: 100 × (40 − 39) ÷ 1000 = 0,1 ponto; MGLU3 em baixa de −5,26%.
  assert.match(most, /Maiores altas/);
  assert.match(most, /ITUB4 Financeiro 40,00 \+2,56% \+0,1/);
  assert.match(most, /MGLU3 Consumo 9,00 -5,26%/);
  assert.match(most, /4 ▲ · 3 ▼/);
  const imap = texto(await abrir(m, 'IMAP'));
  assert.match(imap, /Petróleo e gás/);
  assert.match(imap, /Materiais básicos/);
  assert.doesNotMatch(imap, /undefined|NaN/);
  // v1636: treemap ocupa a área toda (setores e ações em posição absoluta, sem sobra).
  const html = m.ws.innerHTML;
  const areas = [...html.matchAll(/class="v1630-imap-set[^"]*" style="left:([\d.]+)%;top:([\d.]+)%;width:([\d.]+)%;height:([\d.]+)%"/g)].map((x) => (+x[3]) * (+x[4]) / 10000);
  assert.ok(areas.length >= 3);
  assert.ok(Math.abs(areas.reduce((a, b) => a + b, 0) - 1) < 0.01);
  assert.match(texto(html), /Quem mais move o índice/);
});

test('v1630 ECST, ADR, WB, FLUXO e WEI preenchidos sem NaN', async () => {
  const m = await montar();
  const ecst = texto(await abrir(m, 'ECST'));
  assert.match(ecst, /Inflação CPI \(12 meses\)/);
  assert.match(ecst, /Selic meta 13,75%/);
  assert.match(ecst, /CDI acumulado 12 meses/);
  const adr = texto(await abrir(m, 'ADR'));
  // Petrobras PN: NY +1,56% e B3 +1,32% → +0,24 p.p.
  assert.match(adr, /Petrobras PN PBR\.A US\$ 13,00 \+1,56% PETR4 38,50 \+1,32% \+0,24 p\.p\./);
  const wb = await abrir(m, 'WB');
  assert.match(wb, /Curva DI futuro \(Brasil\) · 4 vencimentos/);
  assert.match(wb, /Treasuries 2 e 10 anos/);
  const fl = texto(await abrir(m, 'FLUXO'));
  assert.match(fl, /Saldo diário do estrangeiro/);
  assert.doesNotMatch(fl.split('Pregão')[1] || '', /^\s*-?\d/); // a coluna Pregão agora traz a data
  assert.match(fl, /30\/11\/26/);
  const wei = texto(await abrir(m, 'WEI'));
  assert.match(wei, /Bolsas do mundo/);
  assert.match(wei, /ITUB4 8,90% 40,00 \+2,56% \+0,10/);
  for (const h of [ecst, adr, wb, fl, wei]) assert.doesNotMatch(h, /NaN|undefined/);
});

test('v1630 REL com matriz de correlação, CEN com radar e PESQ com desempenho', async () => {
  const m = await montar();
  m.app.execCommand('REL');
  await new Promise((r) => setTimeout(r, 300));
  const rel = texto(m.ws.innerHTML);
  assert.match(rel, /Matriz de correlação \(60 pregões\)/);
  assert.match(rel, /Correlação de Pearson/);
  assert.doesNotMatch(rel, /NaN|undefined/);
  const cen = texto(await abrir(m, 'CEN'));
  assert.match(cen, /Radar · o dia de hoje parece com/);
  assert.match(cen, /Classe \/ Ativo Reação Típica Hoje/);
  m.app.execCommand('PESQ');
  await new Promise((r) => setTimeout(r, 300));
  const pesq = m.ws.innerHTML;
  assert.match(pesq, /Desempenho de preço · base 100/);
  assert.match(texto(pesq), /PETR4 [+-]?\d/);
  assert.doesNotMatch(texto(pesq), /NaN|undefined/);
});

test('v1630 OMON, EQS, FII e EVTS com os dados públicos do repositório', async () => {
  const m = await montar();
  const ler = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos', f), 'utf8'));
  m.st.cache.opcB3 = { indice: ler('opcoes-b3/indice.json'), PETR4: ler('opcoes-b3/PETR4.json') };
  m.st.cache.fundBr = ler('fundamentos-complemento-br.json');
  m.st.cache.fiisBr = ler('fiis.json');
  m.st.cache.cvmReleases = ler('cvm-releases.json');
  const omon = texto(await abrir(m, 'PETR4 OMON'));
  assert.match(omon, /OMON · Grade de opções · PETR4/);
  assert.match(omon, /Call Compra Venda Último Negócios Strike/);
  const eqs = texto(await abrir(m, 'EQS'));
  assert.match(eqs, /EQS · Filtro de ações da B3/);
  const fii = texto(await abrir(m, 'FII'));
  assert.match(fii, /DY médio por segmento/);
  const evts = texto(await abrir(m, 'EVTS'));
  assert.match(evts, /Resultados e comunicados na CVM/);
  for (const h of [omon, eqs, fii, evts]) assert.doesNotMatch(h, /NaN|undefined/);
});
