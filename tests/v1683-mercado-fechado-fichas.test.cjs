// v1683 — menos pedidos com o mercado fechado, logos, ficha com desempenho/risco e correções da revisão.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const le = (p) => fs.readFileSync(p, 'utf8');
const B = 'https://diario-trader.lucianosilva43567.workers.dev';
function novo(iso) {
  const m = { exports: {} }, chamadas = [], real = Date.now; let t = Date.parse(iso);
  Date.now = () => t;
  const w = { dispatchEvent() {}, navigator: { onLine: true } };
  new Function('window', 'globalThis', le('src/shared/sessoes-mercado.js'))(w, w);
  new Function('module', 'window', le('src/shared/nuvem-economia-v1681.js'))(m, w);
  m.exports.instalar(async (u) => { chamadas.push(String(u)); const x = new URL(u), abas = x.searchParams.get('abas'); const it = [{ c: 'X', px: chamadas.length }]; return new Response(JSON.stringify(abas ? { lote: Object.fromEntries(abas.split(',').map((a) => [a, { status: 200, body: { itens: it } }])) } : { itens: it })); });
  return { n: m.exports, chamadas, anda: (s) => { t += s * 1000; }, fim: () => { Date.now = real; } };
}
const lista = (a) => B + '/v1/macro?modo=cotacoes&aba=' + a;

test('nível do mercado: pregão, noite, fim de semana, feriado, abertura e fechamento', () => {
  for (const [iso, v] of [['2026-12-21T10:30:00-03:00', 0], ['2026-12-21T08:50:00-03:00', 0], ['2026-12-21T08:30:00-03:00', 1], ['2026-12-21T17:58:00-03:00', 0], ['2026-12-21T21:30:00-03:00', 1], ['2026-12-22T03:00:00-03:00', 1], ['2026-12-19T12:00:00-03:00', 2], ['2026-12-20T21:00:00-03:00', 1], ['2026-12-25T12:00:00-03:00', 2]]) {
    const x = novo(iso); try { assert.equal(x.n.nivel(), v, iso); } finally { x.fim(); }
  }
});
test('pregão aberto: cada leitura vai à rede, sem piso', async () => {
  const x = novo('2026-12-21T11:00:00-03:00');
  try { for (let i = 0; i < 4; i++) { await x.n.pedir(lista('fut')); x.anda(10); } assert.equal(x.chamadas.length, 4); assert.equal(x.n.piso(lista('fut')), 0); } finally { x.fim(); }
});
test('mercado fechado: 10 min de tela aberta caem de centenas de pedidos para poucos', async () => {
  const x = novo('2026-12-21T21:30:00-03:00'); let pedidos = 0;
  try {
    for (let s = 0; s < 600; s += 10) { for (const u of [...['fut', 'idx', 'fx', 'cmd', 'cri', 'br', 'us'].map(lista), B + '/v1/adrs?s=PBR', B + '/v1/cotacoes-ativos?br=PETR4', B + '/v1/noticias']) { pedidos++; const r = await x.n.pedir(u); assert.ok((await r.json()).itens.length); } x.anda(10); }
    assert.equal(pedidos, 600); assert.ok(x.chamadas.length <= 35, String(x.chamadas.length));
  } finally { x.fim(); }
});
test('botão de atualizar fura o piso; leitura do pregão só vale 1 min depois de fechar', async () => {
  const x = novo('2026-12-21T21:30:00-03:00');
  try { await x.n.pedir(lista('br')); await x.n.pedir(lista('br')); assert.equal(x.chamadas.length, 1); x.n.atualizarJa(); await x.n.pedir(lista('br')); assert.equal(x.chamadas.length, 2); } finally { x.fim(); }
  const y = novo('2026-12-21T18:39:30-03:00');
  try { while (y.n.nivel() === 0) { y.chamadas.length = 0; await y.n.pedir(lista('br')); y.anda(30); } y.anda(61); await y.n.pedir(lista('br')); assert.equal(y.chamadas.length, 2); } finally { y.fim(); }
});
test('dado privado (com sessão) nunca passa pelo piso', async () => {
  const x = novo('2026-12-21T21:30:00-03:00');
  try { const h = { headers: { Authorization: 'Bearer x' } }; for (let i = 0; i < 3; i++) await x.n.pedir(B + '/v1/diario', h); assert.equal(x.chamadas.length, 3); } finally { x.fim(); }
});
function ficha() { const w = {}, d = { addEventListener() {}, createElement: () => ({}), head: { appendChild() {}, append() {} }, documentElement: { appendChild() {} }, querySelectorAll: () => [], readyState: 'complete' }; new Function('window', 'document', le('src/shared/ficha-extras-v1593.js'))(w, d); return w.DiarioFichaExtras1593; }
function serie(n, f, v = 1000) { const out = []; let t = Date.parse('2026-12-21T12:00:00Z') - (n - 1) * 864e5; for (let i = 0; i < n; i++, t += 864e5) { const c = f(i, n); out.push({ t, o: c, h: c, l: c, c, v }); } return out; }
test('ficha: retornos, queda, beta e volume conferem com a conta feita à mão', () => {
  const F = ficha();
  const ref = serie(500, (i) => 100 * (1 + 0.01 * Math.sin(i))), at = ref.map((x) => ({ ...x }));
  for (let i = 1; i < at.length; i++) { const r = ref[i].c / ref[i - 1].c - 1; at[i].c = at[i - 1].c * (1 + 2 * r); at[i].o = at[i].h = at[i].l = at[i].c; }
  const x = F.desempenho(at, ref, 'br');
  assert.ok(Math.abs(x.beta - 2) < 0.01); assert.ok(x.corr > 0.999); assert.equal(x.vol.med, 1000); assert.equal(x.vol.ult, 1);
  const y = F.desempenho(serie(400, (i, n) => (i < n - 10 ? 100 : i === n - 1 ? 90 : 80)), null, 'br');
  assert.equal(Math.round(y.retornos.mes), -10); assert.equal(Math.round(y.queda12), -20); assert.equal(y.seq, 1); assert.equal(y.retornos.a5, null); assert.equal(y.beta, null);
  assert.equal(F.desempenho(serie(10, () => 1), null, 'br'), null);
  const h = F.htmlDesempenho(x, 'PETR4', 'br', 'Ibovespa'); assert.match(h, /Beta × Ibovespa/); assert.match(h, /252 pregões/); assert.doesNotMatch(h, /NaN|undefined|null/);
});
test('financeiro do futuro usa o valor do ponto (WIN 0,20; WDO 10) e WIN sai sem centavos', () => {
  const agora = new Date().toISOString(), qs = { 'WIN1!': { px: 170000, d1: 1, fechamentoAnterior: 168000, horarioPreco: agora, fonte: 'TradingView', abe: 168500, max: 171000, min: 168000, vol: 1e6 } };
  const w = { addEventListener() {}, matchMedia: () => ({ matches: false }), DiarioMarketData: { has: (k) => !!qs[k], get: (k) => qs[k] || null }, CQ: { d: {} } }, d = { addEventListener() {}, querySelectorAll: () => [], body: {} };
  new Function('window', 'document', 'globalThis', le('src/shared/hover-cotacao-v1675.js'))(w, d, w);
  const h = w.DiarioHoverCotacao.htmlDia('WIN1!'); assert.match(h, /Financeiro<\/span><b>34,00 bi/); assert.match(h, /Abertura<\/span><b>168\.500</); assert.match(h, /Contratos/);
});
test('ficha de cripto: sem dado não vira zero, fonte liberada na política e fecha no Esc e na troca de tela', () => {
  const c = le('src/analysis/cripto-ficha-v1607.js');
  assert.match(c, /v === null \|\| v === undefined/); assert.match(c, /data-api\.binance\.vision/); assert.doesNotMatch(c, /\/\/api\.binance\.com/);
  assert.match(c, /e\.key === 'Escape' && ST\.open/); assert.match(c, /'diario:tela', \(\) => \{ if \(ST\.open\) fechar/);
  for (const f of ['src/index.html', 'src/terminal.html']) for (const h of ['https://data-api.binance.vision', 'https://fapi.binance.com']) assert.ok(le(f).includes(h), f + h);
});
test('logos: tickers sem ícone têm logo fixo; B3SA3 é B3; "sem logo" não fica salvo', () => {
  const s = le('src/domains/layers/02-carteira-e-terminal.js');
  for (const k of ['T: "at-and-t"', 'O: "realty-income"', '"BF.B": "brown-forman"', 'B3SA3: "b3-on-nm"', 'FEF1: "metal/iron"', 'crypto/XTVCRNDR']) assert.ok(s.includes(k), k);
  assert.ok(s.includes('[A-Z][A-Z0-9]{3}\\d{1,2}F?')); assert.ok(s.includes('if (v) o[k] ='));
});
test('botão Widget nasce com a barra de Cotações; USD/CLP na lista de moedas', () => {
  assert.equal(le('src/domains/core/13-diagnostico-e-relatorios.js').split('DiarioWidget?.htmlBotao').length - 1, 2);
  assert.match(le('cloudflare/diario-noticias/macro-gerado.mjs'), /FX_IDC:USDCLP/);
});
test('diário: edições seguidas viram um envio por minuto e a tela que sai envia na hora', () => {
  const s = le('src/domains/core/02-estado-e-persistencia.js');
  assert.match(s, /6e4 - \(Date\.now\(\) - ultimoEnvio\)/); assert.match(s, /document\.hidden\) \{ if \(SESS && S\.mt > S\.st/);
});
