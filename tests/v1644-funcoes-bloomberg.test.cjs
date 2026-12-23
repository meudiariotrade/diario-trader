'use strict';
// v1644: as 16 funções do Bloomberg que faltavam no Terminal (terminal-funcoes-v1644.js), com os dados públicos do repositório.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const ler = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos', f), 'utf8'));
const DIA = 86400;

async function montar({ d1 = null } = {}) {
  const ws = { innerHTML: '' };
  const el = () => ({ innerHTML: '', textContent: '', value: '', style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, addEventListener() {}, setAttribute() {}, appendChild() {}, querySelectorAll: () => [], querySelector: () => null, focus() {}, getBoundingClientRect: () => ({ width: 1000, height: 800, left: 0, top: 0 }) });
  const listeners = {};
  const doc = { hidden: false, body: el(), documentElement: el(), getElementById: (id) => (id === 'bbg-workspace' ? ws : null), querySelectorAll: () => [], querySelector: () => null, addEventListener: (t, fn) => { (listeners[t] = listeners[t] || []).push(fn); }, createElement: () => el() };
  const store = {};
  const pedidos = [];
  const fetch = async (url, opts) => {
    pedidos.push({ url: String(url), auth: opts?.headers?.Authorization || null });
    if (d1 && /diario-sync\.[^/]+\/v1\/records\/fluxo_negocios/.test(url)) return { ok: true, status: 200, json: async () => d1.neg };
    if (d1 && /diario-sync\.[^/]+\/v1\/records\/fluxo_acoes/.test(url)) return { ok: true, status: 200, json: async () => d1.fl };
    throw new Error('sem rede');
  };
  const win = { location: { search: '', origin: 'https://x', href: 'https://x/terminal.html', pathname: '/terminal.html' }, localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem() {} }, history: { replaceState() {}, pushState() {} }, addEventListener() {}, removeEventListener() {}, postMessage() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), innerWidth: 1440, innerHeight: 900, fetch };
  win.self = win; win.top = win;
  const ctx = vm.createContext({ window: win, document: doc, console: { log() {}, warn() {}, error() {}, info() {} }, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, URLSearchParams, URL, AbortController, AbortSignal, Date, Math, JSON, Promise, Intl, Number, String, Object, Array, Map, Set, Error, RegExp, isFinite, parseFloat, parseInt, navigator: { userAgent: 'node' }, localStorage: win.localStorage, fetch, requestAnimationFrame: (f) => setTimeout(f, 0) });
  for (const f of ['src/shared/sessoes-mercado.js', 'src/shared/estado-mercado.js', 'src/navigation/terminal-funcoes-v1644.js', 'src/terminal-pro-v1563.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  await new Promise((r) => setTimeout(r, 150));
  const app = win.DiarioTerminalProApp;
  const st = app.state;
  const agora = Math.floor(Date.now() / 1000);
  const meio = Math.floor((agora - 3 * 3600) / DIA) * DIA + 20 * 3600; // v1699: 17h de Brasília; perto da meia-noite as velas caíam em dois dias e o teste quebrava
  // Velas diárias de 5 anos (PETR4 com volume; IBOV, SPX e USDBRL como referências) e 5 min de hoje.
  const serie = (n, base, passo, ruido, vol, fase = 0) => Array.from({ length: n }, (_, i) => { const c = base * (1 + passo * i + ruido * Math.sin(i * 0.7 + fase)); return { t: agora - (n - 1 - i) * DIA, o: c * 0.995, h: c * 1.012, l: c * 0.988, c, v: vol }; });
  const velas = { PETR4: serie(1300, 30, 0.0004, 0.03, 2e7), IBOV: serie(1300, 120000, 0.0003, 0.02, 0, 0.1), SPX: serie(1300, 5000, 0.0004, 0.015, 0, 2), USDBRL: serie(1300, 5.2, 0.0001, 0.02, 0, 4), AAPL: serie(1300, 180, 0.0004, 0.02, 5e7, 1) };
  for (const [k, rows] of Object.entries(velas)) for (const iv of ['1d', '1d5a', '1d10a']) st.cache.candles.set(k + '|' + iv, { sym: { cf: k, disp: k }, iv, all: rows, ts: Date.now() });
  st.cache.candles.set('PETR4|5m', { sym: { cf: 'PETR4', disp: 'PETR4' }, iv: '5m', all: Array.from({ length: 80 }, (_, i) => ({ t: meio - (80 - i) * 300, o: 40, h: 40.4 + (i % 7) * 0.05, l: 39.7 + (i % 5) * 0.04, c: 40 + Math.sin(i / 6) * 0.3, v: 1000 + (i % 9) * 400 })), ts: Date.now() });
  const fichasBr = ler('fichas-extras-br.json');
  st.cache.fichasBr = fichasBr;
  st.cache.fundBr = ler('fundamentos-complemento-br.json');
  st.cache.secFund = ler('sec-fundamentos.json');
  st.cache.cvmReleases = ler('cvm-releases.json');
  st.cache.macroFiscal = { brasil: { selic_meta: { valor: 15 } } };
  st.cache.opcB3 = { indice: ler('opcoes-b3/indice.json'), PETR4: ler('opcoes-b3/PETR4.json') };
  st.cache.fredEua = { series: { DGS10: [['2026-12-17', 4.4], ['2026-12-18', 4.42]] } };
  st.cache.indicesB3 = { indices: {
    IBOV: { data: '2026-12-18', redutor: 1000, itens: [['PETR4', 100, 8], ['VALE3', 90, 9], ['ITUB4', 80, 8.5], ['WEGE3', 40, 3], ['BBAS3', 50, 3.5]] },
    ISEE: { itens: [['WEGE3', 1, 5], ['ITUB4', 1, 7]] }, ICO2: { itens: [['WEGE3', 1, 4]] }, IDIV: { itens: [['PETR4', 1, 9]] }
  } };
  st.cache.b3q = { ts: Date.now(), map: { PETR4: { px: 40, ant: 39, d1: 2.56, fonte: 'TradingView' }, VALE3: { px: 59, ant: 60, d1: -1.67, fonte: 'TradingView' }, ITUB4: { px: 40, ant: 39.5, d1: 1.27 }, WEGE3: { px: 50, ant: 49, d1: 2.04 }, BBAS3: { px: 28, ant: 28.2, d1: -0.71 } } };
  const fc = ler('fichas-completas-br.json');
  // Amostra do que a coleta nova traz (fusões, ratings e ofertas de ações), sem depender da próxima rodada.
  const cnPetr = fc.tickers.PETR4;
  fc.empresas[cnPetr].ev = [...(fc.empresas[cnPetr].ev || []), { d: '2026-11-10', tipo: 'Fusões e aquisições', txt: 'Venda de participação em refinaria', cat: 'Fato Relevante' }, { d: '2026-10-01', tipo: 'Rating', txt: 'Fitch eleva o rating', cat: 'Comunicado ao Mercado' }];
  fc.ofertas = [{ d: '2026-09-10', cnpj: cnPetr, emissor: 'PETROLEO BRASILEIRO S.A.', ativo: 'Ações', valor: 5e9, tipo: 'Secundária' }, { d: '2026-06-01', emissor: 'NOVA EMPRESA S.A.', ativo: 'Ações', valor: 8e8, ipo: true }];
  st.cache.x1644 = {
    fc, hist: ler('cvm-historico.json'), eua: ler('eua-extras.json'), spx: ler('minervini-sp500.json'), rf: ler('rf-series.json'), ntnb: null,
    aluguel: { data: '2026-12-18', ativos: { PETR4: { q: 120e6, v: 4.8e9, hist: [['2026-12-16', 100e6], ['2026-12-17', 110e6], ['2026-12-18', 120e6]] }, VALE3: { q: 60e6, v: 3.5e9, hist: [['2026-12-18', 60e6]] } } }
  };
  return { ws, app, st, pedidos };
}
const texto = (html) => html.replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const abrir = async (m, cmd, ms = 120) => { m.app.execCommand(cmd); await new Promise((r) => setTimeout(r, ms)); return m.ws.innerHTML; };
const limpo = (h, nome) => { assert.doesNotMatch(texto(h), /NaN|undefined|Infinity|Não consegui montar/, nome); };

test('v1644: as 18 teclas novas viram funções do Terminal e aceitam "PETR4 HP"', async () => {
  const m = await montar();
  for (const cmd of ['PETR4 HP', 'PETR4 VAP', 'PETR4 QR', 'PETR4 HVT', 'PETR4 BETA', 'PETR4 SI', 'PETR4 HDS', 'PETR4 CACS', 'PETR4 GF', 'PETR4 TRA', 'PETR4 MGMT', 'PETR4 ESG', 'PETR4 CRPR', 'MEMB', 'WPE', 'CDR', 'ECDR', 'MA']) {
    const fn = cmd.split(' ').pop();
    const h = await abrir(m, cmd, 60);
    assert.equal(m.st.fn, fn, cmd);
    assert.match(h, new RegExp(fn + ' ·'), cmd);
    limpo(h, cmd);
  }
  // Apelidos do Bloomberg
  await abrir(m, 'PETR4 SKEW'); assert.equal(m.st.fn, 'HVT');
  await abrir(m, 'MRR'); assert.equal(m.st.fn, 'MEMB');
  await abrir(m, 'IPO'); assert.equal(m.st.fn, 'ECDR');
});

test('v1644 HP, VAP, HVT e BETA calculam no aparelho', async () => {
  const m = await montar();
  const hp = texto(await abrir(m, 'PETR4 HP'));
  assert.match(hp, /Data Abertura Máxima Mínima Fechamento Variação Amplitude Volume/);
  assert.match(hp, /Resumo do período/);
  m.st.hpAgr = 'S'; m.app.execCommand('PETR4 HP'); await new Promise((r) => setTimeout(r, 80));
  assert.match(texto(m.ws.innerHTML), /semanas/);
  const vap = texto(await abrir(m, 'PETR4 VAP'));
  assert.match(vap, /Preço de maior volume \(POC\)/);
  assert.match(vap, /Topo da área de valor/);
  assert.match(vap, /POC/);
  const hvt = texto(await abrir(m, 'PETR4 HVT'));
  assert.match(hvt, /Histórica 20 pregões \d+,\d%/);
  assert.match(hvt, /Estrutura a termo/);
  assert.match(hvt, /Implícita no dinheiro \d+,\d%/);
  const beta = texto(await abrir(m, 'PETR4 BETA'));
  assert.match(beta, /Beta contra Ibovespa -?\d,\d\d/);
  assert.match(beta, /IBOV Ibovespa -?\d,\d\d/);
  assert.match(beta, /USDBRL Dólar/);
  // Ação dos EUA usa o S&P 500 como referência
  const b2 = texto(await abrir(m, 'AAPL BETA'));
  assert.match(b2, /Beta contra S&P 500/);
  for (const h of [hp, vap, hvt, beta, b2]) limpo(h);
});

test('v1644 QR lê os negócios da ponte do Profit na Cloudflare com o token da conta', async () => {
  const hoje = new Date().toISOString();
  const neg = [{ trade_id: 'a', ticker: 'PETR4', traded_at: hoje, price: 40.1, quantity: 500, side: 'buy', buyer: 'RTD', seller: 'RTD', source: 'profit_rtd_cf' }, { trade_id: 'b', ticker: 'PETR4', traded_at: hoje, price: 40, quantity: 300, side: 'sell', buyer: 'RTD', seller: 'RTD', source: 'profit_rtd_cf' }];
  const m = await montar({ d1: { neg, fl: [{ dia: '2026-12-19', ativo: 'PETR4', neg: 1234, vol: 5e8, compra: 3e8, venda: 2e8, saldo: 1e8 }] } });
  const sem = texto(await abrir(m, 'PETR4 QR'));
  assert.match(sem, /Entre na sua conta no Diário/);
  m.st.cache.account = { uid: 'u1', email: 'x@y', edgeAt: 'tok_' + 'x'.repeat(40), edgeExp: Date.now() + 3600e3 };
  const qr = texto(await abrir(m, 'PETR4 QR', 200));
  assert.match(qr, /Hora Preço Quantidade Financeiro Agressor Origem/);
  assert.match(qr, /40,10 500 R\$ 20,1 mil COMPRA Ponte \(estimado\)/);
  assert.match(qr, /Saldo do dia \(ponte\) R\$ 100,00 mi/);
  const d1 = m.pedidos.filter((p) => /records\/fluxo_negocios/.test(p.url));
  assert.ok(d1.length >= 1);
  assert.match(d1[0].url, /user_id=eq\.u1/);
  assert.match(d1[0].url, /ticker=eq\.PETR4/);
  assert.match(d1[0].auth, /^Bearer tok_/);
  assert.ok(!m.pedidos.some((p) => /supabase/.test(p.url)), 'nada vai ao Supabase');
  limpo(m.ws.innerHTML);
});

test('v1644 SI, HDS, CACS, GF, TRA, MGMT com CVM, B3 e SEC', async () => {
  const m = await montar();
  const si = texto(await abrir(m, 'PETR4 SI'));
  assert.match(si, /Ações alugadas 120,00 mi/);
  assert.match(si, /% das ações em circulação \d+,\d\d%/);
  assert.match(si, /Mais alugadas/);
  const siUs = texto(await abrir(m, 'AAPL SI'));
  assert.match(siUs, /Short interest · AAPL/);
  const hds = texto(await abrir(m, 'PETR4 HDS'));
  assert.match(hds, /União Federal 29,02%/);
  assert.match(hds, /Negociação de administradores e controladores por mês/);
  const hdsUs = texto(await abrir(m, 'AAPL HDS'));
  assert.match(hdsUs, /Participações acima de 5%/);
  const cacs = texto(await abrir(m, 'PETR4 CACS'));
  assert.match(cacs, /Próximos/);
  assert.match(cacs, /Data com · R\$/);
  const gf = texto(await abrir(m, 'PETR4 GF'));
  assert.match(gf, /Ano Receita EBIT Lucro Margem EBIT Margem líq\. ROE Dívida líquida P\/L fim do ano/);
  assert.match(gf, /2016|2017|2018/);
  const tra = texto(await abrir(m, 'PETR4 TRA'));
  assert.match(tra, /Período Só preço Com proventos Proventos por ação Ibovespa CDI Contra o índice/);
  assert.match(tra, /1A [+-]\d/);
  const mg = texto(await abrir(m, 'PETR4 MGMT'));
  assert.match(mg, /Diretoria Estatutária/);
  assert.match(mg, /Controlador 29,02% União Federal/);
  for (const h of [si, siUs, hds, hdsUs, cacs, gf, tra, mg]) limpo(h);
});

test('v1644 MEMB, WPE, CDR, ECDR, MA, CRPR e ESG', async () => {
  const m = await montar();
  const memb = texto(await abrir(m, 'MEMB'));
  assert.match(memb, /Ticker Empresa Setor Peso Preço Retorno no dia Pontos no dia/);
  assert.match(memb, /PETR4 .* 8,00% 40,00 \+2,56% \+0,1/);
  m.st.membIdx = 'SPX'; m.app.execCommand('MEMB'); await new Promise((r) => setTimeout(r, 100));
  assert.match(texto(m.ws.innerHTML), /Composição · S&P 500/);
  const wpe = texto(await abrir(m, 'WPE'));
  assert.match(wpe, /IBOV Ibovespa \d+,\d/);
  assert.match(wpe, /SPX S&P 500 \d+,\d/);
  assert.match(wpe, /S&P 500 − Treasury 10a/);
  const cdr = texto(await abrir(m, 'CDR'));
  assert.match(cdr, /Calendário das bolsas/);
  assert.match(cdr, /Próximo feriado de cada bolsa/);
  m.st.cdrDias = 365; m.app.execCommand('CDR'); await new Promise((r) => setTimeout(r, 60));
  assert.match(texto(m.ws.innerHTML), /FECHADA/);
  const ecdr = texto(await abrir(m, 'ECDR'));
  assert.match(ecdr, /NOVA EMPRESA S\.A\. IPO/);
  assert.match(ecdr, /PETR[34] PETROLEO BRASILEIRO S\.A\. Secundária/);
  // A lista geral mostra só os 120 documentos mais recentes da coleta real; o exemplo da PETR4 é conferido no filtro "Só PETR4".
  m.st.xMA = 'ativo';
  const ma = texto(await abrir(m, 'PETR4 MA'));
  assert.match(ma, /MA · Fusões e aquisições na B3/);
  assert.match(ma, /Venda de participação em refinaria/);
  m.st.xMA = 'todas';
  const cr = texto(await abrir(m, 'PETR4 CRPR'));
  assert.match(cr, /Fitch eleva o rating/);
  const esg = texto(await abrir(m, 'WEGE3 ESG'));
  assert.match(esg, /ISE B3 \(sustentabilidade\) sim · 5,00%/);
  assert.match(esg, /ICO2 \(carbono eficiente\) sim · 4,00%/);
  for (const h of [memb, wpe, cdr, ecdr, ma, cr, esg]) limpo(h);
});
