'use strict';
/* v1805 — varredura de Mercado: Pulso sem login, Sazonalidade com dólar, Cenários (botão e gatilhos),
 * Liquidez em formato brasileiro, Mesa cripto, cripto 24/7 com reserva do TradingView, Nikkei/DAX e USD/CNY. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.join(__dirname, '..');
const le = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');
const json = (o, ok = true, status = 200) => ({ ok, status, json: async () => o });

/* ---------- item 20: Pulso sem login ---------- */
test('20: histórico público monta as séries do Pulso pela rota do Cloudflare (sem Supabase)', async () => {
  const BH = require(path.join(raiz, 'src/market/biblioteca-historica.js'));
  BH._limpar();
  const pedidos = [];
  const velas = (n, t0) => Array.from({ length: n }, (_, i) => [t0 + i * 86400, 100, 101, 99, 100 + i * 0.1, 1]);
  const horas = () => {
    const out = [], t0 = Date.parse('2026-06-01T13:00:00Z') / 1000;
    for (let d = 0; d < 40; d++) for (let h = 0; h < 7; h++) out.push([t0 + d * 86400 + h * 3600, 100, 101, 99, 100.5, 1]);
    return out;
  };
  const fetch = async (url) => {
    pedidos.push(url);
    if (/intervalo=60m1a/.test(url)) return json({ candles: horas(), simbolo: '^BVSP' });
    if (/ativo=VIX/.test(url)) return json({ error: 'x' }, false, 502);
    return json({ candles: velas(300, Date.parse('2025-01-02T13:00:00Z') / 1000) });
  };
  const v = await BH.historicoPublico({ fetch, agora: Date.parse('2026-12-30T13:00:00Z') });
  assert.ok(pedidos.every((u) => u.startsWith('https://diario-trader.lucianosilva43567.workers.dev/v1/candles?')), 'só a rota pública');
  assert.ok(pedidos.some((u) => /ativo=IBOV&intervalo=1d10a/.test(u)));
  assert.equal(v.publico, true);
  assert.equal(v.series.IBOV.c.length, 300);
  assert.equal(v.series.IBOV.d[0], '2025-01-02');
  assert.ok(!v.series.VIX && v.falhas.includes('VIX'));
  assert.ok(Array.isArray(v.horas.ibov) && v.horas.ibov.length > 0 && v.horas.ibov.every((x) => x.h >= 10 && x.media > 0));
  const n = pedidos.length;
  await BH.historicoPublico({ fetch, agora: Date.parse('2026-12-30T14:00:00Z') });
  assert.equal(pedidos.length, n, 'guarda na memória por 6 h');
  BH._limpar();
  await assert.rejects(() => BH.historicoPublico({ fetch: async () => json({}, false, 503), agora: 1 }));
});

test('20: Pulso usa o histórico público quando a "hist" do Supabase não responde e nunca fica "Carregando…" sem motivo', () => {
  const s = le('src/domains/core/17-fontes-e-balancos.js');
  assert.match(s, /k = \(\) => r\("hist", j\(\), 6 \* 36e5\)\.then\(\(v\) => v \|\| \(i\("hist", j\(\)\)\.busy \? null : hpCarrega\(\)\)\)/);
  assert.match(s, /A = \(\) => i\("hist", j\(\)\)\.v \|\| HP\.v/);
  assert.match(s, /BH\.historicoPublico\(\)/);
  assert.match(s, /Date\.now\(\) - \(HP\.ts \|\| 0\) < 18e4/, 'falha não repete em laço');
  assert.ok(!s.includes(`if (!ie) return '<div class="sw9load">Carregando o histórico…</div>';`));
  assert.ok(!s.includes(`: '<div class="sw9load">Carregando…</div>'}</div>\n   <div class="sw9c"><div class="sw9t">CENÁRIOS CONDICIONAIS`));
  assert.match(s, /Sem as velas de 1 hora do Ibovespa agora\./);
  assert.match(s, /N\(\) && \(A\(\) \|\| HP\.err\) && labRepinta\(\)/);
  assert.match(s, /if \(!re\) return ceMd\(Q\);/, 'RELAÇÕES AGORA: variação do dia pela leitura canônica sem login');
});

/* ---------- item 21: dólar na Sazonalidade ---------- */
test('21: sem PTAX (Banco Central recusa a borda) a Sazonalidade usa o dólar do Yahoo e a coluna Dólar tem número', async () => {
  const g = await import(path.join(raiz, 'cloudflare/diario-noticias/macro-gerado.mjs'));
  const orig = globalThis.fetch;
  const serie = (sym) => {
    const ts = [], c = [];
    const fx = sym === 'BRL=X';
    let v = fx ? 2 : 10000;
    for (let t = Date.parse((fx ? '2003-12-01' : '2000-01-03') + 'T00:00:00Z'); t <= Date.parse('2026-12-29T00:00:00Z'); t += 864e5) {
      const w = new Date(t).getUTCDay();
      if (w === 0 || w === 6) continue;
      v *= fx ? 1.0001 : 1.0002;
      ts.push(t / 1000 + (fx ? 0 : 13 * 3600)); c.push(v);
    }
    return { chart: { result: [{ timestamp: ts, indicators: { quote: [{ close: c }], adjclose: [{ adjclose: c }] } }] } };
  };
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (/bcb\.gov\.br/.test(u)) return json({}, false, 403);
    const m = /chart\/([^?]+)/.exec(u);
    return json(serie(decodeURIComponent(m ? m[1] : '')));
  };
  try {
    const v = await g.sazonalidade();
    const dl = v.ativos.find((a) => a.k === 'dolar');
    assert.ok(dl, 'dólar presente');
    assert.equal(dl.n, 'Dólar (Yahoo)');
    const anos = v.fim_ano.anos.filter((a) => a.dez && a.ano >= 2004 && a.ano <= 2025);
    assert.ok(anos.length >= 20);
    assert.ok(anos.every((a) => a.dez.dolar != null && a.ult5.dolar != null), 'coluna Dólar preenchida de 2004 a 2025');
    assert.ok(v.fim_ano.anos.filter((a) => a.ano < 2003 && a.dez).every((a) => a.dez.dolar == null), 'antes do Yahoo continua sem número');
    assert.match(v.fontes, /BRL=X/);
  } finally { globalThis.fetch = orig; }
});

/* ---------- item 22: cenários ---------- */
function extrai(src, ini) {
  const i = src.indexOf(ini);
  assert.ok(i >= 0, 'achou ' + ini);
  let n = 0, j = src.indexOf('{', i);
  for (let k = j; k < src.length; k++) { if (src[k] === '{') n++; else if (src[k] === '}' && --n === 0) return src.slice(i, k + 1); }
  throw new Error('sem fim');
}
test('22: "Dólar sobe ›" do Pulso abre o cenário do dólar no Terminal (todos os 10 do app têm par) e as duas telas contam 10', () => {
  const t = le('src/terminal-pro-v1563.js'), a = le('src/domains/core/17-fontes-e-balancos.js');
  const mapa = Function('return ' + /const CEN_DO_APP = (\{[^}]+\});/.exec(t)[1])();
  const ci = t.indexOf('const CENARIOS = ['), ids = [...t.slice(ci, t.indexOf('\n      ];', ci)).matchAll(/\{ id: '([a-z0-9_]+)'/g)].map((m) => m[1]);
  assert.equal(ids.length, 10);
  const vt = [...extrai(a, 'const vt = {').matchAll(/^\s+([a-z0-9_]+): \[/gm)].map((m) => m[1]);
  assert.equal(vt.length, 9);
  assert.match(a, /CEN_PULSO = \{ \.\.\.vt, selic_corte: \[/);
  assert.match(a, /Object\.keys\(CEN_PULSO\)\.length\} cenários/);
  for (const k of [...vt, 'selic_corte']) assert.ok(ids.includes(mapa[k]), k + ' → ' + mapa[k]);
  assert.equal(mapa.dolar_sobe, 'dolar_alta');
  assert.match(t, /state\.cenKey = CEN_DO_APP\[ck\] \|\| ck;/);
  assert.match(a, /re\.dataset\.cen && vt\[re\.dataset\.cen\] && \(t\.cn\.k = re\.dataset\.cen\)/, 'selic_corte não quebra o CEN antigo');
});

test('22: gatilhos — dólar +0,14% não liga "sobe forte" nem "cai forte", e VIX +0,26% não "dispara"', () => {
  const t = le('src/terminal-pro-v1563.js');
  const drv = /const CEN_DRIVER = (\{[^;]+\});/.exec(t)[1], min = /const CEN_MIN = (\{[^;]+\});/.exec(t)[1];
  const fn = extrai(t, 'function cenRadar(cenarios)');
  const q = { USDBRL: 0.14, VIX: 0.26, IBOV: 0.3, SPX: -0.2, OURO: null, BRENT: null };
  const radar = Function('quoteDia', `const CEN_DRIVER = ${drv}; const CEN_MIN = ${min}; ${fn}; return cenRadar;`)((tk) => q[tk] ?? null);
  const C = [
    { id: 'dolar_alta', impacto: [['IBOV', '', 'dn', 'IBOV']] }, { id: 'dolar_queda', impacto: [['IBOV', '', 'up', 'IBOV']] },
    { id: 'vix_alta', impacto: [['SPX', '', 'dn', 'SPX']] }, { id: 'ouro_alta', impacto: [] },
  ];
  const r = Object.fromEntries(radar(C).map((x) => [x.id, x]));
  assert.equal(r.dolar_alta.sentido, true); assert.equal(r.dolar_alta.motorOk, false);
  assert.equal(r.dolar_queda.sentido, false); assert.equal(r.dolar_queda.motorOk, false);
  assert.equal(r.vix_alta.motorOk, false);
  assert.equal(r.ouro_alta.dDrv, null);
  q.USDBRL = 0.8;
  assert.equal(radar(C)[0].motorOk, true);
  assert.match(t, /r\.sentido === false \? 'contrário'/);
  assert.match(t, /'sem cotação'/);
  assert.match(t, /Sem 6 meses de preço de ' \+ E\(drv\) \+ ' agora\./);
});

/* ---------- item 23: Liquidez em formato brasileiro ---------- */
test('23: Liquidez & Risco com vírgula decimal e data dd/mm/aaaa, inclusive na faixa vermelha', () => {
  const s = le('src/shared/liquidez-sistemica-v1221.js');
  const meta = s.slice(s.indexOf('const META = ['), s.indexOf('const esc = (s) =>'));
  assert.ok(!/toFixed/.test(meta), 'nenhum toFixed nos valores da tela');
  const ctx = Function(`${/const nf = .+;/.exec(s)[0]} ${/const dataBR = .+;/.exec(s)[0]} ${/const textoBR = .+;/.exec(s)[0]} return { nf, dataBR, textoBR };`)();
  assert.equal(ctx.nf(0.7, 1), '0,7');
  assert.equal(ctx.nf(13.75, 2), '13,75');
  assert.equal(ctx.dataBR('2026-12-29'), '29/12/2026');
  assert.equal(ctx.textoBR('Reverse Repo do Fed secou para US$ 0.7 bi'), 'Reverse Repo do Fed secou para US$ 0,7 bi');
  assert.equal(ctx.textoBR('Spread SOFR − IORB em +7.0 bps (2026-12-29)'), 'Spread SOFR − IORB em +7,0 bps (29/12/2026)');
  assert.match(s, /⚠ \$\{esc\(textoBR\(top\.titulo\)\)\}/, 'faixa vermelha');
  assert.match(s, /\(\$\{esc\(dataBR\(a\.data\)\)\}\)/);
  const sc = le('scripts/atualizar-macro-fiscal.mjs');
  assert.match(sc, /Reverse Repo do Fed secou para US\$ \$\{nfBR\(rrpV, 1\)\} bi/);
});

/* ---------- item 24: Mesa cripto ---------- */
test('24: prêmio Coinbase usa o spot em USDT da OKX quando Binance e Bitget bloqueiam a borda', async () => {
  const { criptoMesa } = await import(path.join(raiz, 'cloudflare/diario-noticias/cripto-v1277.mjs'));
  const orig = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (/binance|bybit|deribit|bitget/.test(u)) return json({}, false, 451);
    if (/coinbase\.com\/products\/BTC-USD\/ticker/.test(u)) return json({ price: '100100' });
    if (/okx\.com\/api\/v5\/market\/ticker/.test(u)) return json({ data: [{ last: '100000' }] });
    return json({});
  };
  try {
    const r = await criptoMesa('BTC', Date.parse('2026-12-30T13:00:00Z'));
    assert.ok(r.body.premio, 'prêmio calculado');
    assert.equal(r.body.premio.usdtFonte, 'OKX');
    assert.ok(Math.abs(r.body.premio.pct - 0.1) < 1e-9);
  } finally { globalThis.fetch = orig; }
  const m = le('src/shared/cripto-mesa-v1277.js');
  assert.match(m, /bloqueiam o servidor do app neste país/);
  assert.match(m, /a Deribit não respondeu ao servidor agora/);
});

/* ---------- itens 35 e 37: cripto 24/7 com reserva do TradingView ---------- */
test('35/37: rota /v1/cripto-tv lê o TradingView (pares USDT) e o Worker de produção atende', async () => {
  const M = await import(path.join(raiz, 'cloudflare/diario-noticias/cripto-tv-v1805.mjs'));
  assert.deepEqual(M.codigos(new URLSearchParams('s=avax,BINANCE:LINKUSDT,x,AVAX')), ['AVAX', 'LINK']);
  let corpo = null;
  const fetcher = async (u, o) => { corpo = JSON.parse(o.body); assert.match(String(u), /scanner\.tradingview\.com\/crypto\/scan/); return json({ data: [{ s: 'BINANCE:AVAXUSDT', d: [12.5, -1.2, 1767099600, 'AVAX'] }] }); };
  const b = await M.cotarCriptoTv(['AVAX', 'LINK'], fetcher, Date.parse('2026-12-30T13:00:00Z'));
  assert.deepEqual(corpo.symbols.tickers, ['BINANCE:AVAXUSDT', 'BINANCE:LINKUSDT']);
  assert.equal(b.itens.AVAX.px, 12.5);
  assert.equal(b.itens.AVAX.d1, -1.2);
  assert.deepEqual(b.faltam, ['LINK']);
  const p = le('cloudflare/diario-noticias/producao-snapshot-v894.mjs');
  assert.match(p, /import \{criptoTvRotaV1805\} from '\.\/cripto-tv-v1805\.mjs';/);
  assert.match(p, /pathname==='\/v1\/cripto-tv'\)return criptoTvRotaV1805\(r,e,E\)/);
  assert.match(le('src/shared/nuvem-economia-v1681.js'), /'cripto-tv': \[300, 600\]/, 'rota nova entra no piso do mercado fechado');
});

test('35: Cotações › Cripto ao vivo nunca diz "Mercado fechado" e cai para o TradingView sem a Binance', () => {
  const s = le('src/domains/core/13-diagnostico-e-relatorios.js');
  assert.match(s, /ab = px != null && \(vivo \|\| it\.g === "cri" \? !0 : m623Aberto/);
  assert.match(s, /aria-label="\$\{px == null \? "Sem cotação agora" : ab \? "Mercado aberto" : "Mercado fechado"\}"/);
  assert.match(s, /\/v1\/cripto-tv\?s=/);
  assert.match(s, /const tv = crtvQ\(u\);\n    if \(tv\) return tv;/);
  assert.match(s, /TradingView · a Binance não conectou/);
  const mc = le('src/market/mapa-calor-v1599.js');
  assert.match(mc, /\/v1\/cripto-tv\?s=/);
  assert.match(mc, /Date\.now\(\) - \(st\.tvTs \|\| 0\) >= 60000/);
});

/* ---------- itens 34 e 36 ---------- */
test('34: Nikkei e DAX nas Futuros usam a lista pública de índices quando a consulta com login não roda', () => {
  const s = le('src/domains/core/13-diagnostico-e-relatorios.js');
  assert.match(s, /const CQ_EXT_MD = \{ "Nikkei 225": "\^N225", DAX: "\^GDAXI" \};/);
  assert.match(s, /\.find\(x => x\?\.px > 0\) \|\| cqExtMd\(it\);/);
  const cp = le('src/shared/cache-publico.js');
  assert.match(cp, /'\^N225':\['idx','TVC:NI225'/);
  assert.match(cp, /'\^GDAXI':\['idx','XETR:DAX'/);
});

test('36: câmbio com preço de mais de 1 h não aparece como "aberto agora"', () => {
  const s = le('src/domains/core/13-diagnostico-e-relatorios.js');
  const i = s.indexOf('function m606Hora(d)'), j = s.indexOf('const m606Sinal');
  const { m606Aberto } = Function(s.slice(i, j) + '; return { m606Aberto };')();
  const agora = Date.now();
  const t = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short' }).format(new Date(agora));
  if (['Sat', 'Sun'].includes(t)) return; // fim de semana: fx24 já fecha
  assert.equal(m606Aberto({ ss: 'fx24', em: new Date(agora - 2.75 * 36e5).toISOString() }), false);
  assert.equal(m606Aberto({ ss: 'fx24', em: new Date(agora - 10 * 6e4).toISOString() }), m606Aberto({ ss: 'fx24' }));
});

/* ---------- item 33 ---------- */
test('33: sem login o barômetro diz para entrar na conta, em vez de "não foi possível consultar"', () => {
  const s = le('src/domains/core/13-diagnostico-e-relatorios.js');
  assert.match(s, /Entre na sua conta \(Mais → Conta\) para atualizar a Mesa Macro e o barômetro dos ETFs\./);
  assert.match(s, /\/Entre na sua conta\/\.test\(M606\.err\) \? esc\(M606\.err\)/);
});
