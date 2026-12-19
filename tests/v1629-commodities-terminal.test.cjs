'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src/terminal-pro-v1563.js');
const INTEL = path.join(ROOT, 'dados-publicos/commodities-intel.json');
const FIX = path.join(ROOT, 'tests/fixtures/commodities-terminal-v1629.json');
const SUBS = ['GERAL', 'MILHO', 'BOI', 'PETROLEO', 'BIOFUELS', 'SAZONAL', 'AGENDA', 'BASIS_CLIMA'];

/** Monta o Terminal com DOM mínimo e devolve o HTML de cada sub-aba de Commodities. */
async function renderSubAbas({ comDados = true, profit = false } = {}) {
  const ws = { innerHTML: '' };
  const listeners = {};
  const el = () => ({ innerHTML: '', textContent: '', value: '', style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, addEventListener() {}, setAttribute() {}, appendChild() {}, querySelectorAll: () => [], querySelector: () => null, focus() {}, getBoundingClientRect: () => ({ width: 1000, height: 800, left: 0, top: 0 }) });
  const doc = { hidden: false, body: el(), documentElement: el(), getElementById: (id) => (id === 'bbg-workspace' ? ws : null), querySelectorAll: () => [], querySelector: () => null, addEventListener: (t, fn) => { (listeners[t] = listeners[t] || []).push(fn); }, createElement: () => el() };
  const store = {};
  const win = { location: { search: '', origin: 'https://x', href: 'https://x/terminal.html', pathname: '/terminal.html' }, localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem() {} }, history: { replaceState() {}, pushState() {} }, addEventListener() {}, removeEventListener() {}, postMessage() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), innerWidth: 1440, innerHeight: 900, fetch: () => Promise.reject(new Error('sem rede')) };
  win.self = win; win.top = win;
  const ctx = vm.createContext({ window: win, document: doc, console: { log() {}, warn() {}, error() {}, info() {} }, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, URLSearchParams, URL, AbortController, AbortSignal, Date, Math, JSON, Promise, Intl, Number, String, Object, Array, Map, Set, Error, RegExp, isFinite, parseFloat, parseInt, navigator: { userAgent: 'node' }, localStorage: win.localStorage, fetch: win.fetch, requestAnimationFrame: (f) => setTimeout(f, 0) });
  vm.runInContext(fs.readFileSync(SRC, 'utf8'), ctx, { filename: 'terminal-pro-v1563.js' });
  await new Promise((r) => setTimeout(r, 200));
  const st = win.DiarioTerminalProApp.state;
  st.cache.commodities = JSON.parse(fs.readFileSync(INTEL, 'utf8'));
  st.cache.cmdsTerm = comDados ? JSON.parse(fs.readFileSync(FIX, 'utf8')) : null;
  st.cache.noticias = [{ t: 'Milho recupera na B3 e fecha misto em Chicago', l: 'https://exemplo/1', fonte: 'Notícias Agrícolas' }];
  st.cache.agenda = [];
  const agora = new Date().toISOString();
  st.cache.liveProfit = profit ? { CCMF27: { px: 71.66, d1: 0.52, em: agora }, CCMH27: { px: 71.2, d1: 0.3, em: agora }, CCMK27: { px: 70.69, d1: 0.1, em: agora } } : {};
  st.fn = 'CMDS';
  const out = {};
  for (const s of SUBS) {
    const target = { closest: (sel) => (sel === '[data-cmds-sub]' ? { dataset: { cmdsSub: s } } : null) };
    for (const fn of listeners.click || []) fn({ target, preventDefault() {}, stopPropagation() {} });
    out[s] = ws.innerHTML;
  }
  return out;
}

const texto = (html) => html.replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');

test('v1629 cálculos: crack 3:2:1, complexo soja, curva, regime, faixa e ONI', async () => {
  const m = await import(path.join(ROOT, 'scripts/atualizar-commodities-terminal.mjs'));
  assert.equal(m.crack321(2.454, 3.308, 79.92), 35.1);
  assert.equal(m.crack321(null, 3, 80), null);
  const sj = m.complexoSoja(58.44, 341, 1269);
  assert.equal(sj.oil_share_pct, 46.1);
  assert.equal(sj.crush_usd_bu, 1.24);
  assert.deepEqual(m.estruturaCurva([{ rot: 'a', preco: 100 }, { rot: 'b', preco: 103 }]).tipo, 'CONTANGO');
  assert.deepEqual(m.estruturaCurva([{ rot: 'a', preco: 100 }, { rot: 'b', preco: 97 }]).tipo, 'BACKWARDATION');
  assert.equal(m.regimeTecnico({ adx: 30, preco: 10, sma20: 9, sma50: 8 }).regime, 'TENDÊNCIA');
  assert.equal(m.regimeTecnico({ adx: 30, preco: 10, sma20: 9, sma50: 8 }).direcao, 'alta');
  assert.equal(m.regimeTecnico({ adx: 15 }).regime, 'LATERAL');
  assert.equal(m.zonaFaixa(99, 90, 100).zona, 'PERTO DA MÁXIMA');
  assert.equal(m.zonaFaixa(91, 90, 100).zona, 'PERTO DA MÍNIMA');
  const oni = m.resumirOni('SEAS  YR   TOTAL   ANOM\n  JJA 2026  28.10   1.60\n  JAS 2026  28.40   2.10\n  SON 2026  28.90   2.73\n');
  assert.equal(oni.fase, 'EL NIÑO');
  assert.equal(oni.ultimo.anom, 2.73);
  assert.equal(m.lerContrato('CBOT:ZCH2027').rot, 'mar/27');
  assert.ok(!m.contratosCandidatos('CBOT:ZC', new Date('2026-12-19T12:00:00Z')).includes('CBOT:ZCZ2026'), 'depois do dia 10 o mês corrente sai da curva');
  const eia = m.lerTabelaEiaSemanal('<tr><td>2027-Jan</td><td>12/31&nbsp;</td><td>419,000</td><td>01/07&nbsp;</td><td>418,500</td></tr>');
  assert.deepEqual(eia.map((p) => p.d), ['2026-12-31', '2027-01-07']);
});

test('v1629 sazonalidade: só anos completos entram na média e o ano corrente fica separado', async () => {
  const m = await import(path.join(ROOT, 'scripts/atualizar-commodities-terminal.mjs'));
  const rows = [];
  for (let y = 2015; y <= 2026; y++) {
    for (let d = 0; d < 365; d += 1) {
      const t = Date.UTC(y, 0, 1) / 1000 + d * 86400;
      if (y === 2026 && t > Date.UTC(2026, 5, 30) / 1000) break;
      rows.push({ t, c: 100 * Math.pow(1.12, (y - 2015) + d / 365) });
    }
  }
  const sz = m.calcularSazonalidade(rows, 10, new Date('2026-07-01T00:00:00Z'));
  assert.equal(sz.anos, 10);
  assert.equal(sz.periodo, '2016–2025');
  assert.equal(sz.meses.length, 12);
  assert.ok(sz.meses.every((x) => x.n === 10));
  assert.ok(sz.semanas[51].media > 9, 'a média acumulada do ano chega perto de +12%');
  assert.ok(sz.ano_atual.semanas.length >= 25 && sz.ano_atual.semanas.length <= 27);
});

test('v1629 workflow: roda nos dias úteis, só prévia no PR e nada no Supabase', () => {
  const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/commodities-terminal.yml'), 'utf8');
  assert.match(wf, /cron: '45 20 \* \* 1-5'/);
  assert.match(wf, /COMMODITIES_TERMINAL_PREVIA: '1'/);
  assert.match(wf, /git add dados-publicos\/commodities-terminal\.json/);
  const sc = fs.readFileSync(path.join(ROOT, 'scripts/atualizar-commodities-terminal.mjs'), 'utf8');
  assert.ok(!/supabase/i.test(sc.replace(/Nada vai para o Supabase\./, '')), 'coleta não pode tocar no Supabase');
});

test('v1629 Terminal CMDS: as 8 sub-abas montam cheias, sem undefined/NaN', async () => {
  const html = await renderSubAbas();
  for (const s of SUBS) {
    const t = texto(html[s]);
    assert.ok(html[s].length > 3000, `${s} deveria ter conteúdo (${html[s].length} bytes)`);
    assert.ok(!/undefined|NaN|\[object Object\]/.test(t), `${s} mostra undefined/NaN`);
    assert.ok(!/NaN/.test(html[s]), `${s} tem NaN no SVG`);
  }
  assert.match(texto(html.MILHO), /Regime \(ADX diário\)/);
  assert.match(texto(html.MILHO), /Curva de vencimentos/);
  assert.match(texto(html.MILHO), /Fundamentos/);
  assert.match(texto(html.BOI), /Relação de troca boi × milho/);
  assert.match(texto(html.PETROLEO), /Estoques semanais dos EUA \(EIA\)/);
  assert.match(texto(html.PETROLEO), /Crack 3:2:1 US\$ \d/);
  assert.match(texto(html.BIOFUELS), /Oil share \d/);
  assert.match(texto(html.SAZONAL), /Termômetro risk-on \/ risk-off/);
  assert.match(texto(html.SAZONAL), /RETORNO MÉDIO POR MÊS/);
  assert.match(texto(html.AGENDA), /EIA · Estoques semanais de petróleo/);
  assert.match(texto(html.BASIS_CLIMA), /El Niño \/ La Niña/);
  assert.ok(!/dt-pc-only/.test(html.GERAL), 'no celular a Visão Geral mostra a ficha e os spreads também');
  assert.doesNotMatch(texto(html.GERAL), /Petróleo Brent — —/, 'sem cotação ao vivo a tabela usa o último fechamento salvo');
});

test('v1629 Terminal CMDS: Profit tem prioridade no preço e na curva da B3', async () => {
  const html = await renderSubAbas({ profit: true });
  const t = texto(html.MILHO);
  assert.match(t, /R\$ 71,66/);
  assert.match(t, /Profit · CCMF27/);
  assert.match(t, /BACKWARDATION -1,4% do 1º ao último · Profit/);
});

test('v1629 Terminal CMDS: sem a coleta nova as sub-abas seguem abrindo', async () => {
  const html = await renderSubAbas({ comDados: false });
  for (const s of SUBS) assert.ok(!/undefined|NaN/.test(texto(html[s])), s);
  assert.match(texto(html.SAZONAL), /MAPA SAZONAL QUALITATIVO/);
});
