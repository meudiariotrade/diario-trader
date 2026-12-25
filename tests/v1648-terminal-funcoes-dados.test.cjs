'use strict';
// v1648: auditoria de dados das funções do Terminal (terminal-funcoes-v1644.js): unidades, bases de período,
// proventos de units, recompra separada de insiders, pesos do S&P 500, NTN-B de 10 anos e totais de ofertas.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const ARQ = path.join(ROOT, 'src/navigation/terminal-funcoes-v1644.js');
const FONTE = fs.readFileSync(ARQ, 'utf8');
const ler = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos', f), 'utf8'));
const DIA = 86400;

// Só o módulo, para os auxiliares puros.
function auxiliares() {
  const win = {};
  vm.runInContext(FONTE, vm.createContext({ window: win, Date, Math, JSON, Number, String, Object, Array, Map, Set, RegExp, Promise, isFinite }), { filename: ARQ });
  return win.DiarioTerminalFuncoes1648;
}
const apiFake = { fmtN: (v, c = 2) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }) };

// Terminal inteiro, como no teste v1644, para conferir as telas com os dados públicos do repositório.
async function montar({ d1 = null, velasExtra = {} } = {}) {
  const ws = { innerHTML: '' };
  const el = () => ({ innerHTML: '', textContent: '', value: '', style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, addEventListener() {}, setAttribute() {}, appendChild() {}, querySelectorAll: () => [], querySelector: () => null, focus() {}, getBoundingClientRect: () => ({ width: 1000, height: 800, left: 0, top: 0 }) });
  const doc = { hidden: false, body: el(), documentElement: el(), getElementById: (id) => (id === 'bbg-workspace' ? ws : null), querySelectorAll: () => [], querySelector: () => null, addEventListener() {}, createElement: () => el() };
  const store = {};
  const fetch = async (url) => {
    if (d1 && /records\/fluxo_negocios/.test(url)) return { ok: true, status: 200, json: async () => d1.neg };
    if (d1 && /records\/fluxo_acoes/.test(url)) return { ok: true, status: 200, json: async () => d1.fl };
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
  const serie = (n, base, passo, vol) => Array.from({ length: n }, (_, i) => { const c = base * (1 + passo * i + 0.02 * Math.sin(i * 0.7)); return { t: agora - (n - 1 - i) * DIA, o: c, h: c * 1.01, l: c * 0.99, c, v: vol }; });
  const velas = { SANB11: serie(1300, 28, 0.0002, 5e6), TAEE11: serie(1300, 35, 0.0002, 3e6), IBOV: serie(1300, 120000, 0.0003, 0), SPX: serie(1300, 5000, 0.0004, 0), ...velasExtra };
  for (const [k, rows] of Object.entries(velas)) for (const iv of ['1d', '1d5a', '1d10a']) st.cache.candles.set(k + '|' + iv, { sym: { cf: k, disp: k }, iv, all: rows, ts: Date.now() });
  st.cache.fichasBr = ler('fichas-extras-br.json');
  st.cache.fundBr = ler('fundamentos-complemento-br.json');
  st.cache.secFund = ler('sec-fundamentos.json');
  st.cache.cvmReleases = ler('cvm-releases.json');
  st.cache.macroFiscal = { brasil: { selic_meta: { valor: 15 } } };
  st.cache.fredEua = { series: { DGS10: [['2026-12-18', 4.42]] } };
  st.cache.indicesB3 = { indices: { IBOV: { data: '2026-12-18', redutor: 1000, antiga: true, itens: [['SANB11', 100, 2], ['TAEE11', 90, 1]] } } };
  st.cache.b3q = { ts: Date.now(), map: { SANB11: { px: 28, ant: 27.5, d1: 1.8 }, TAEE11: { px: 35, ant: 35, d1: 0 } } };
  st.cache.x1644 = { fc: ler('fichas-completas-br.json'), hist: ler('cvm-historico.json'), eua: ler('eua-extras.json'), spx: ler('minervini-sp500.json'), rf: ler('rf-series.json'), ntnb: ler('ntnb-tesouro.json'), fii: null, aluguel: ler('aluguel-b3.json') };
  return { ws, app, st };
}
const texto = (html) => html.replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const abrir = async (m, cmd, ms = 120) => { m.app.execCommand(cmd); await new Promise((r) => setTimeout(r, ms)); return texto(m.ws.innerHTML); };
const limpo = (h, nome) => assert.doesNotMatch(h, /NaN|undefined|Infinity|Não consegui montar/, nome);

test('v1648: cada correção está marcada no código', () => {
  assert.ok((FONTE.match(/v1648/g) || []).length >= 20);
  assert.doesNotMatch(FONTE, /p\.cl === cl \|\| cl === '11'|p\.cl !== cl && cl !== '11'/, 'filtro antigo que deixava passar toda classe na unit');
  assert.doesNotMatch(FONTE, /n\?\.referencia\?\.taxa/, 'campo de NTN-B que não existe no arquivo');
  assert.doesNotMatch(FONTE, /documentos em 12 meses/);
});

test('v1648 QR: multiplicador dos futuros e financeiro da ponte sem dobrar', () => {
  const h = auxiliares();
  assert.equal(h.multContrato('WINZ26'), 0.2);
  assert.equal(h.multContrato('INDG27'), 1);
  assert.equal(h.multContrato('WDOF27'), 10);
  assert.equal(h.multContrato('DOLF27'), 50);
  assert.equal(h.multContrato('PETR4'), 1);
  // Times & Trades importado: quantidade em contratos.
  assert.equal(h.financeiroNeg({ price: 5450, quantity: 3, source: 'importado' }, 'WDOF27'), 5450 * 3 * 10);
  assert.equal(h.financeiroNeg({ price: 130000, quantity: 10, source: 'importado' }, 'WINZ26'), 130000 * 10 * 0.2);
  // Ponte estimada: quantidade = volume financeiro (R$) ÷ preço, então não leva o multiplicador outra vez.
  assert.equal(h.financeiroNeg({ price: 5450, quantity: 100, source: 'profit_rtd_cf' }, 'WDOF27'), 545000);
  assert.equal(h.financeiroNeg({ price: 40, quantity: 500, source: 'profit_rtd_cf' }, 'PETR4'), 20000);
});

test('v1648 QR na tela: WDO importado mostra o financeiro em reais com o multiplicador', async () => {
  const hoje = new Date().toISOString();
  const m = await montar({ d1: { neg: [{ trade_id: 'x', ticker: 'WDOF27', traded_at: hoje, price: 5450, quantity: 2, side: 'buy', buyer: 'XP', seller: 'BTG', source: 'tt_import' }], fl: [] } });
  m.st.cache.account = { uid: 'u1', edgeAt: 'tok_' + 'x'.repeat(40), edgeExp: Date.now() + 3600e3 };
  const qr = await abrir(m, 'WDOF27 QR', 200);
  assert.match(qr, /5\.450,00 2 R\$ 109,0 mil COMPRA/);
  assert.match(qr, /R\$ 10,00 por ponto/);
  limpo(qr);
});

test('v1648 proventos da unit: SANB11 usa só a linha da unit (dados públicos)', () => {
  const h = auxiliares();
  const fc = ler('fichas-completas-br.json');
  const prov = fc.empresas[fc.tickers.SANB11].prov;
  assert.ok(prov.some((p) => p.cl === '3') && prov.some((p) => p.cl === '4') && prov.some((p) => p.cl === '11'), 'a base tem ON, PN e unit');
  const sel = h.proventosDaClasse(prov, '11');
  assert.ok(sel.lista.length > 0);
  assert.ok(sel.lista.every((p) => p.cl === '11'));
  // JCP de 20/10/2026: unit 0,401 (antes somava 0,191 + 0,21 + 0,401 = 0,802).
  assert.deepEqual(sel.lista.filter((p) => p.com === '2026-10-20').map((p) => p.v), [0.401]);
  // Unit sem linha própria (ON e PN só) não inventa o valor da unit.
  const bmg = h.proventosDaClasse([{ cl: '3', com: '2026-01-01', v: 0.1 }, { cl: '4', com: '2026-01-01', v: 0.1 }], '11');
  assert.equal(bmg.lista.length, 0); assert.equal(bmg.semUnit, true);
  assert.equal(h.proventosDaClasse(prov, '4').lista.every((p) => p.cl === '4'), true);
});

test('v1648 TRA: base do período é o fechamento anterior e não há "com proventos" antes da base da B3', async () => {
  const h = auxiliares();
  const t0 = Date.UTC(2025, 11, 29) / 1000; // 29/12/2025
  const rows = Array.from({ length: 12 }, (_, i) => ({ t: t0 + i * DIA, c: 10 + i }));
  const fim = rows[rows.length - 1].t;
  const ytd = h.indiceBase(rows, 'YTD', fim, 0);
  assert.equal(new Date(rows[ytd.i0].t * 1000).toISOString().slice(0, 10), '2025-12-31', 'YTD parte do último fechamento de 2025');
  const m3 = h.indiceBase(rows, '1M', fim, 5);
  assert.equal(rows[m3.i0].t, fim - 5 * DIA, 'período de N dias usa o fechamento do dia de início');

  const m = await montar();
  const tra = await abrir(m, 'SANB11 TRA');
  assert.match(tra, /Período Só preço Com proventos Proventos por ação Ibovespa CDI Contra o índice/);
  // 3 e 5 anos começam antes de 19/12/2025 (primeira data com da base): sem o retorno com proventos.
  assert.match(tra, /3A [+-−]?\d+,\d\d% — — /);
  // v1692: a janela de proventos da B3 anda todo dia; a data esperada sai do próprio arquivo.
  const desde = Object.values(ler('fichas-completas-br.json').empresas).flatMap((e) => (e.prov || []).map((p) => p.com)).filter(Boolean).sort()[0];
  assert.ok(tra.includes('A base de proventos começa em ' + desde.slice(8, 10) + '/' + desde.slice(5, 7)), desde);
  // 6 meses têm proventos de unit só (0,401 + 0,5347 da unit; nada de ON+PN somado).
  const l6 = tra.match(/6M [^%]+% [^%]+% R\$ (\d+,\d\d)/);
  assert.ok(l6, '6M com proventos');
  assert.ok(Number(l6[1].replace(',', '.')) < 1.5, 'unit sem dobrar os proventos: ' + l6[1]);
  // v1699: a base da B3 passou a trazer os proventos da TAEE11 (o CNPJ vinha sem os zeros da frente).
  const taee = await abrir(m, 'TAEE11 TRA');
  assert.match(taee, /1A [+-−]?\d+,\d\d% [+-−]?\d+,\d\d% R\$ \d+,\d\d/);
  limpo(tra); limpo(taee);
});

test('v1648 CACS: unit sem eventos repetidos e fator legível', async () => {
  const h = auxiliares();
  assert.equal(h.fatorLegivel(apiFake, 'DESDOBRAMENTO', 900), '1:10 (cada ação vira 10)');
  assert.equal(h.fatorLegivel(apiFake, 'GRUPAMENTO', 0.1), '10:1 (10 ações viram 1)');
  assert.equal(h.fatorLegivel(apiFake, 'GRUPAMENTO', 0.002), '500:1 (500 ações viram 1)');
  assert.match(h.fatorLegivel(apiFake, 'BONIFICACAO', 26.2838), /bonificação de 26,28% em ações/);
  const m = await montar();
  const cacs = await abrir(m, 'SANB11 CACS');
  const datacom = (cacs.match(/Data com · R\$ 0,4010/g) || []).length;
  assert.equal(datacom, 1, 'JCP de 20/10/2026 aparece uma vez');
  assert.doesNotMatch(cacs, /Data com · R\$ 0,1910|Data com · R\$ 0,2100 /, 'linhas ON e PN não entram na unit');
  assert.match(cacs, /Anteriores/);
  limpo(cacs);
});

test('v1648 GF: unit fica sem P/L de fim de ano', async () => {
  const m = await montar();
  const gf = await abrir(m, 'SANB11 GF');
  assert.match(gf, /Para units o P\/L fica em branco/);
  const celulas = [...m.ws.innerHTML.matchAll(/<td class="num amb">([^<]*)<\/td>/g)].map((x) => x[1]);
  assert.ok(celulas.length > 0, 'há anos na tabela');
  assert.ok(celulas.every((c) => c === '—'), 'P/L da unit em branco: ' + celulas.join(' '));
  limpo(gf);
});

test('v1648 HDS e MGMT: recompra separada, FRE pelo ano, assembleia passada e capital total', async () => {
  const m = await montar();
  const fc = m.st.cache.x1644.fc;
  // Mês com recompra (cia) e compra de diretor.
  fc.empresas[fc.tickers.SANB11].ins = [{ m: '2026-11', c: 1100, v: 0, g: { cia: { c: 1000 }, dir: { c: 100 } } }];
  const hds = await abrir(m, 'SANB11 HDS');
  assert.match(hds, /Compras de insiders \(12 meses\) R\$ 100 /);
  assert.match(hds, /Recompra \(tesouraria, 12 meses\) R\$ 1,0 mil/);
  assert.match(hds, /free float \d+,\d% · FRE 2026/);
  assert.doesNotMatch(hds, /free float [\d,]+% · 31\/12/);
  const mg = await abrir(m, 'TAEE11 MGMT'); // edital de 18/12/2026 na base, hoje é depois
  // v1673: a base é atualizada pela coleta e só guarda os eventos mais recentes; o edital pode sair dela.
  const evTaee = fc.empresas[fc.tickers.TAEE11]?.ev || [];
  const temEdital = evTaee.some((x) => x.d === '2026-12-18' && /edital|convoca/i.test([x.cat, x.tipo, x.txt].join(' ')));
  if (temEdital && new Date().toISOString().slice(0, 10) > '2026-12-18') assert.match(mg, /Última assembleia 18\/12\/2?0?26/);
  const mgP = await abrir(m, 'PETR4 MGMT');
  assert.match(mgP, /Controlador 29,02% União Federal · do capital total/);
  limpo(hds); limpo(mg); limpo(mgP);
});

test('v1648 SI: histórico de 1 dia fica dito', async () => {
  const m = await montar({ velasExtra: { PETR4: Array.from({ length: 30 }, (_, i) => ({ t: Math.floor(Date.now() / 1000) - (29 - i) * DIA, o: 40, h: 41, l: 39, c: 40, v: 2e7 })) } });
  // O arquivo da B3 ganha um dia por pregão: aqui ele fica preso no primeiro.
  const al = m.st.cache.x1644.aluguel.ativos.PETR4; al.hist = al.hist.slice(-1);
  const si = await abrir(m, 'PETR4 SI');
  assert.match(si, /Variação no período — só 1 dia na base/);
  assert.match(si, /Histórico de aluguel com 1 dia na base/);
  limpo(si);
});

test('v1648 MEMB S&P 500: Alphabet conta uma vez e o peso diz quantos membros têm dado', async () => {
  const h = auxiliares();
  const sec = ler('sec-fundamentos.json').tickers;
  const lista = ['GOOG', 'GOOGL', 'AAPL'].map((t) => ({ t, cap: sec[t].market_cap_usd }));
  const r = h.semClasseDupla(lista, (t) => sec[t]?.cik);
  assert.equal(r.filter((a) => a.cap > 0 && /^GOOG/.test(a.t)).length, 1, 'uma classe do Alphabet com valor');
  assert.equal(r.find((a) => a.t === 'AAPL').cap, sec.AAPL.market_cap_usd);
  const m = await montar();
  m.st.membIdx = 'SPX';
  const memb = await abrir(m, 'MEMB', 150);
  assert.match(memb, /Peso entre os membros com dados \(\d+ de 503\)/);
  assert.match(memb, /membros não têm valor de mercado na base da SEC/);
  m.st.membIdx = 'IBOV';
  const ib = await abrir(m, 'MEMB', 150);
  assert.match(ib, /carteira de 18\/12\/2?0?26 \(anterior: a B3 não respondeu hoje\)/);
  limpo(memb); limpo(ib);
});

test('v1648 WPE: NTN-B de 10 anos sai de titulos[].taxaCompra e a cobertura diz do quê', async () => {
  const h = auxiliares();
  const n = ler('ntnb-tesouro.json');
  const r = h.ntnbDezAnos(n);
  assert.ok(r, 'achou uma NTN-B');
  const alvo = Date.parse(n.dataBase + 'T12:00:00Z') + 10 * 365.25 * DIA * 1000;
  for (const t of n.titulos.filter((x) => /^NTN-B/.test(x.codigo))) assert.ok(Math.abs(Date.parse(r.venc + 'T12:00:00Z') - alvo) <= Math.abs(Date.parse(t.vencimento + 'T12:00:00Z') - alvo) + DIA * 1000);
  const certo = n.titulos.find((x) => x.vencimento === r.venc && x.codigo === r.codigo);
  assert.equal(r.taxa, certo.taxaCompra);
  const m = await montar();
  const wpe = await abrir(m, 'WPE', 150);
  const [aa, mm, dd] = r.venc.split('-');
  assert.match(wpe, new RegExp(`NTN-B de referência: vencimento ${dd}/${mm}/(20)?${aa.slice(2)} \\(o mais perto de 10 anos\\)`));
  assert.match(wpe, /% das empresas/);
  assert.match(wpe, /no S&P 500, parte das empresas/);
  limpo(wpe);
});

test('v1648 HVT: Selic ao vivo de /v1/juros e aviso quando cai no valor de reserva', async () => {
  const m = await montar({ velasExtra: { PETR4: Array.from({ length: 300 }, (_, i) => ({ t: Math.floor(Date.now() / 1000) - (299 - i) * DIA, o: 40, h: 41, l: 39, c: 40 + Math.sin(i), v: 2e7 })) } });
  m.st.cache.opcB3 = { PETR4: ler('opcoes-b3/PETR4.json') };
  m.st.cache.juros = { selic: { v: 13.75 } };
  const a = await abrir(m, 'PETR4 HVT');
  assert.match(a, /Selic de 13,75% como juro \(juros ao vivo\)/);
  m.st.cache.juros = null; m.st.cache.macroFiscal = null;
  const b = await abrir(m, 'PETR4 HVT');
  assert.match(b, /A Selic ainda não chegou do Banco Central: a volatilidade implícita não é calculada/); assert.doesNotMatch(b, /Implícita no dinheiro/); // v1699
  limpo(a); limpo(b);
});

test('v1648 ECDR: total só das ofertas encerradas (dados públicos)', async () => {
  const h = auxiliares();
  const of = ler('fichas-completas-br.json').ofertas;
  const esperado = of.filter((o) => o.situacao === 'Oferta Encerrada').reduce((s, o) => s + o.valor, 0);
  assert.equal(of.filter(h.ofertaConcluida).reduce((s, o) => s + o.valor, 0), esperado);
  // v1726: exemplos fixos; num dia em que todas as ofertas da CVM estão encerradas, o dado público não tem nenhuma em aberto.
  for (const situacao of ['Registro Concedido', 'Oferta Caducada', 'Em Andamento', '']) assert.ok(!h.ofertaConcluida({ ...of[0], situacao }), 'fora do total: ' + situacao);
  assert.ok(h.ofertaConcluida({ ...of[0], situacao: 'Oferta Encerrada' }));
  const m = await montar();
  const ecdr = await abrir(m, 'ECDR');
  const n = of.filter(h.ofertaConcluida).length;
  assert.match(ecdr, new RegExp(`Ofertas encerradas em 3 anos R\\$ [\\d,]+ bi ${n} de ${of.length} ofertas`));
  const ma = await abrir(m, 'MA');
  assert.match(ma, /\d+ documentos encontrados/);
  limpo(ecdr); limpo(ma);
});
