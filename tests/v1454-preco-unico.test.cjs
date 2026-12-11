'use strict';
/* v1454 — Preço único: a mesma cotação em todas as telas, ao vivo e sem recarregar.
 * Rota pública no Cloudflare para qualquer ação B3/EUA, leitura única no aparelho (DiarioPreco),
 * Research e Carteira lendo dela e telas sem piscar na troca de sub-aba. Sem Supabase. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const ler = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const mod = () => import('../cloudflare/diario-noticias/cotacoes-ativos-v1454.mjs');

const AGORA = Date.parse('2026-12-11T15:00:00Z');
const tvRow = (s, close, chgAbs, ts = AGORA / 1000 - 30) => ({ s, d: [close, (chgAbs / (close - chgAbs)) * 100, chgAbs, ts, 'streaming', 'Nome', 'BRL'] });

test('rota: limpa e limita os tickers pedidos', async () => {
  const M = await mod();
  const p = new URLSearchParams('br=abev3, PETR4,../x,ABEV3,TAEE11&us=aapl,BRK.B,<script>,MSFT');
  const { br, us } = M.listas(p);
  assert.deepEqual(br, ['ABEV3', 'PETR4', 'TAEE11']);
  assert.deepEqual(us, ['AAPL', 'BRK.B', 'MSFT']);
  const muitos = new URLSearchParams('br=' + Array.from({ length: 90 }, (_, i) => 'AAAA' + (i % 99)).join(','));
  assert.ok(M.listas(muitos).br.length <= 60);
});

test('rota: preço e variação saem do mesmo instrumento (fechamento anterior = preço − variação)', async () => {
  const M = await mod();
  const q = M.linhaTv(tvRow('BMFBOVESPA:ABEV3', 15.59, -0.32), AGORA);
  assert.equal(q.px, 15.59);
  assert.equal(q.ant, 15.91);
  assert.ok(Math.abs(q.d1 - (-2.0113)) < 0.01);
  assert.equal(q.fonte, 'TradingView');
  assert.equal(M.linhaTv({ s: 'X:Y', d: [0] }, AGORA), null);
  // Horário no futuro não é aceito como horário do negócio.
  assert.equal(M.linhaTv(tvRow('BMFBOVESPA:ABEV3', 15.59, -0.32, AGORA / 1000 + 3600), AGORA).at, null);
});

test('rota: TradingView primeiro, Yahoo só para o que faltou; listagem principal nos EUA', async () => {
  const M = await mod();
  const chamadas = [];
  const fetcher = async (url, opt) => {
    chamadas.push(String(url));
    if (String(url).includes('/brazil/scan')) return { ok: true, json: async () => ({ data: [tvRow('BMFBOVESPA:ABEV3', 15.59, -0.32)] }) };
    if (String(url).includes('/america/scan')) {
      const body = JSON.parse(opt.body);
      assert.ok(body.symbols.tickers.includes('NASDAQ:AAPL') && body.symbols.tickers.includes('NYSE:AAPL'));
      return { ok: true, json: async () => ({ data: [tvRow('NYSE:AAPL', 199, 1), tvRow('NASDAQ:AAPL', 200, 2)] }) };
    }
    if (String(url).includes('finance.yahoo.com')) {
      assert.ok(String(url).includes('LEVE3.SA'));
      return { ok: true, json: async () => ({ chart: { result: [{ meta: { symbol: 'LEVE3.SA', regularMarketPrice: 30.1, chartPreviousClose: 30, regularMarketTime: AGORA / 1000 - 60, currency: 'BRL' } }] } }) };
    }
    throw new Error('url inesperada ' + url);
  };
  const r = await M.cotarAtivos({ br: ['ABEV3', 'LEVE3'], us: ['AAPL'] }, fetcher, AGORA);
  assert.equal(r.versao, 1455);
  assert.equal(r.itens['BR:ABEV3'].px, 15.59);
  assert.equal(r.itens['US:AAPL'].px, 200);
  assert.equal(r.itens['US:AAPL'].simbolo, 'NASDAQ:AAPL');
  assert.equal(r.itens['BR:LEVE3'].fonte, 'Yahoo');
  assert.ok(Math.abs(r.itens['BR:LEVE3'].d1 - 0.3333) < 0.01);
  assert.deepEqual(r.faltam, []);
  assert.equal(chamadas.filter((u) => u.includes('yahoo')).length, 1);
});

test('rota: sem ativos responde 400 sem cache; com ativos cache curto público', async () => {
  const M = await mod();
  const E = (body, req, env, status = 200, cc = 'no-store') => ({ body, status, cc });
  const vazio = await M.cotacoesAtivosRotaV1454(new Request('https://x.dev/v1/cotacoes-ativos'), {}, E);
  assert.equal(vazio.status, 400);
  assert.equal(vazio.cc, 'no-store');
  const fetcher = async (url) => (String(url).includes('/brazil/scan')
    ? { ok: true, json: async () => ({ data: [tvRow('BMFBOVESPA:PETR4', 32, 0.5)] }) }
    : { ok: false, status: 500, json: async () => ({}) });
  const ok = await M.cotacoesAtivosRotaV1454(new Request('https://x.dev/v1/cotacoes-ativos?br=PETR4'), {}, E, fetcher);
  assert.equal(ok.status, 200);
  assert.match(ok.cc, /^public, max-age=(15|120)$/);
  assert.equal(ok.body.itens['BR:PETR4'].px, 32);
});

test('rota: horário de pregão decide o cache (15 s aberto, 120 s fechado)', async () => {
  const M = await mod();
  assert.equal(M.bolsaAberta(true, false, Date.parse('2026-12-11T15:00:00Z')), true); // 12h em Brasília, sexta
  assert.equal(M.bolsaAberta(true, false, Date.parse('2026-12-12T15:00:00Z')), false); // sábado
  assert.equal(M.bolsaAberta(true, false, Date.parse('2026-12-11T05:00:00Z')), false); // 2h da manhã
  assert.equal(M.bolsaAberta(false, true, Date.parse('2026-12-11T14:00:00Z')), true); // 9h em Nova York
});

test('worker: rota ligada na produção, no CI e validada depois de publicar', () => {
  const prod = ler('cloudflare/diario-noticias/producao-snapshot-v894.mjs');
  assert.match(prod, /import \{cotacoesAtivosRotaV1454\} from '\.\/cotacoes-ativos-v1454\.mjs'/);
  assert.match(prod, /pathname==='\/v1\/cotacoes-ativos'\)return cotacoesAtivosRotaV1454\(r,e,E\)/);
  const wf = ler('.github/workflows/cloudflare-noticias.yml');
  assert.match(wf, /cotacoes-ativos-v1454\.mjs/);
  assert.match(wf, /node --test tests\/v1454-preco-unico\.test\.cjs/);
  assert.match(wf, /validar-precos-v1454\.mjs --publicado --estrito/);
  const mod = ler('cloudflare/diario-noticias/cotacoes-ativos-v1454.mjs');
  assert.doesNotMatch(mod, /supabase\.co|functions\/v1/i);
});

/* ---------- aparelho: DiarioPreco ---------- */
function carregarPreco(globais = {}) {
  const codigo = ler('src/shared/preco-unico.js');
  const root = { ...globais };
  new Function('window', 'globalThis', 'CQ', codigo)(root, root, globais.CQ);
  return root;
}

test('aparelho: Profit fresco (≤ 3 min) vence; senão vale a leitura com horário mais novo', () => {
  const agora = AGORA;
  const CQ = { pf: { ABEV3: { px: 15.6, em: new Date(agora - 60000).toISOString() } }, d: { br: { itens: [{ s: 'BMFBOVESPA:ABEV3', c: 'ABEV3', px: 15.59, horarioPreco: new Date(agora - 30000).toISOString() }] } } };
  let R = carregarPreco({ CQ });
  assert.deepEqual(R.DiarioPreco.get('ABEV3', 'BR', agora).src, 'Profit');
  CQ.pf.ABEV3.em = new Date(agora - 10 * 60000).toISOString();
  R = carregarPreco({ CQ });
  const q = R.DiarioPreco.get('ABEV3', 'BR', agora);
  assert.equal(q.px, 15.59);
  assert.equal(q.src, 'TV');
  // Dado da rota mais novo que a lista vence.
  R.DiarioPreco._memo['BR:ABEV3'] = { px: 15.61, at: new Date(agora - 5000).toISOString(), fonte: 'TradingView' };
  assert.equal(R.DiarioPreco.get('ABEV3', 'BR', agora).px, 15.61);
  // Ação fora das listas e ação americana vêm só da rota.
  R.DiarioPreco._memo['US:AAPL'] = { px: 200, at: new Date(agora).toISOString(), fonte: 'TradingView' };
  assert.equal(R.DiarioPreco.get('AAPL', null, agora).px, 200);
  assert.equal(R.DiarioPreco.get('LEVE3', 'BR', agora), null);
  assert.ok(R.DiarioPreco._quer['BR:LEVE3'], 'ativo pedido entra na próxima busca');
});

test('aparelho: mercado e atributos de marcação', () => {
  const R = carregarPreco({});
  const P = R.DiarioPreco;
  assert.equal(P.chave('BMFBOVESPA:abev3'), 'BR:ABEV3');
  assert.equal(P.chave('PETR4.SA'), 'BR:PETR4');
  assert.equal(P.chave('NASDAQ:AAPL'), 'US:AAPL');
  assert.equal(P.chave('BOVA11', 'US'), 'US:BOVA11');
  const a = P.attrs('ABEV3', 'BR', 'var', { base: 15.79, sinal: -1, x: null });
  assert.match(a, /data-pu-tk="ABEV3"/);
  assert.match(a, /data-pu-campo="var"/);
  assert.match(a, /data-pu-base="15.79"/);
  assert.doesNotMatch(a, /data-pu-x/);
});

test('aparelho: busca só o que está na tela, em lote, e respeita o intervalo', async () => {
  const urls = [];
  const R = carregarPreco({ document: { hidden: false }, fetch: async (u) => { urls.push(u); return { ok: true, json: async () => ({ itens: { 'BR:LEVE3': { px: 30, d1: 1, at: new Date().toISOString(), fonte: 'TradingView' } } }) }; } });
  global.fetch = R.fetch;
  const P = R.DiarioPreco;
  assert.equal(await P.buscar(Date.now()), false, 'sem ativo na tela, nenhuma chamada');
  P.get('LEVE3', 'BR');
  P.get('AAPL', 'US');
  assert.equal(await P.buscar(Date.now()), true);
  assert.equal(urls.length, 1);
  assert.match(urls[0], /\/v1\/cotacoes-ativos\?br=LEVE3&us=AAPL$/);
  assert.doesNotMatch(urls[0], /supabase/);
  assert.equal(await P.buscar(Date.now()), false, 'segunda chamada antes do intervalo não sai');
  assert.equal(P.get('LEVE3', 'BR').px, 30);
  delete global.fetch;
});

test('aparelho: atualiza no lugar só o texto que mudou (preço, variação e cálculo da posição)', () => {
  const el = (attrs, texto = '') => {
    const a = { ...attrs };
    return { textContent: texto, style: {}, classList: { add() {}, remove() {}, toggle() {} }, getAttribute: (k) => (k in a ? String(a[k]) : null), setAttribute: (k, v) => { a[k] = v; }, hasAttribute: (k) => k in a, offsetWidth: 1 };
  };
  const px = el({ 'data-pu-tk': 'ABEV3', 'data-pu-mk': 'BR', 'data-pu-campo': 'px', 'data-pu-cur': 'R$' }, 'R$ 15,91');
  const vr = el({ 'data-pu-tk': 'ABEV3', 'data-pu-mk': 'BR', 'data-pu-campo': 'var', 'data-pu-base': '15.79' }, '+0,8%');
  const valor = el({ 'data-pu-tk': 'ABEV3', 'data-pu-mk': 'BR', 'data-pu-campo': 'calc', 'data-pu-modo': 'valor', 'data-pu-qtd': '100' }, '');
  const doc = { hidden: false, querySelectorAll: () => [px, vr, valor] };
  const CQ = { pf: {}, d: { br: { itens: [{ s: 'BMFBOVESPA:ABEV3', c: 'ABEV3', px: 15.59, horarioPreco: new Date().toISOString() }] } } };
  const R = carregarPreco({ CQ, document: doc, dispatchEvent() {}, CustomEvent: class { constructor(n, o) { this.detail = o?.detail; } } });
  const n = R.DiarioPreco.pintar(doc);
  assert.equal(n, 3);
  assert.equal(px.textContent, 'R$ 15,59');
  assert.equal(vr.textContent, '-1,3%');
  assert.match(valor.textContent, /1\.559,00/);
  assert.equal(R.DiarioPreco.pintar(doc), 0, 'sem mudança, nada é tocado');
});

/* ---------- telas ---------- */
test('Research: cotVivo usa o preço único; antes buscava CQ.d[ticker] e caía no preço do rebalanceamento', () => {
  const mem = new Map();
  global.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), clear: () => mem.clear() };
  const T = require('../src/analysis/research-teses-quant.js');
  // Lista de Cotações organizada por aba (como no app): agora é achada.
  global.CQ = { pf: {}, saved: {}, d: { br: { itens: [{ s: 'BMFBOVESPA:ABEV3', c: 'ABEV3', px: 15.59 }] } } };
  assert.deepEqual(T.cotVivo('ABEV3', 15.91, AGORA), { px: 15.59, src: 'TV' });
  global.DiarioPreco = { get: () => ({ px: 15.62, src: 'TV' }) };
  assert.deepEqual(T.cotVivo('ABEV3', 15.91, AGORA), { px: 15.62, src: 'TV' });
  assert.deepEqual(T.cotVivo('BTCUSDT', 90000, AGORA).px !== 15.62, true, 'cripto não usa a rota de ações');
  delete global.DiarioPreco; delete global.CQ;
  const src = ler('src/analysis/research-teses-quant.js');
  assert.match(src, /pu\(t\.ticker,t\.market,'var',\{base:o\.entrada,sinal:t\.dir==='sell'\?-1:1\}\)/, 'variação do swing segue ao vivo');
  assert.match(src, /pu\(p\.ticker,'US','px',\{cur:'US\$'\}\)/, 'carteira EUA segue ao vivo');
});

test('Carteira: preço da posição vem da mesma leitura, só em memória, e as células seguem ao vivo', () => {
  const src = ler('src/domains/core/17-fontes-e-balancos.js');
  assert.match(src, /window\.DiarioPreco\?\.get\?\.\(K\.tk, K\.mk\)/);
  assert.match(src, /puCart\(le, "px"/);
  assert.match(src, /modo: "rent"/);
  const bloco = src.slice(src.indexOf('v1454: preço único — a mesma cotação ao vivo'), src.indexOf('return salvo;'));
  assert.doesNotMatch(bloco, /S\.cart\.px\s*\[|save\(|sync/i, 'não grava nem sincroniza a cada tique');
});

test('ciclo do aparelho: roda no desenho da barra, sem timer novo; script carregado e no cache offline', () => {
  const tape = ler('src/market/tape-live.js');
  assert.match(tape, /root\.DiarioPreco\?\.ciclo\?\.\(\)/);
  const pu = ler('src/shared/preco-unico.js');
  assert.doesNotMatch(pu, /setInterval\(|supabase\.co|functions\/v1/i);
  assert.match(ler('src/index.html'), /src\/shared\/preco-unico\.js/);
  assert.match(ler('src/service-worker.js'), /"src\/shared\/preco-unico\.js"/);
});

test('telas sem piscar: troca de sub-aba não refaz a entrada da página; Carteiras não remontam a cada tique', () => {
  const Tr = require('../src/shared/transicao-tela-v1303.js');
  assert.equal(Tr.deveAnimar('mercado:cq', 'mercado:jornal', {}), false);
  assert.equal(Tr.deveAnimar('mercado:cq', 'analises', {}), true);
  assert.equal(Tr.deveAnimar('home', 'home', {}), false);
  const ap = ler('src/analysis/analises-plus.js');
  assert.match(ap, /st\._viewHtml=html/);
  assert.match(ap, /if\(st\.tab==='teses'&&!st\.tk&&w\.DiarioPreco\)/);
});
