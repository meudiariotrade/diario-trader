// v1652 — app inteiro com a mesma fonte: preço único (DiarioPreco/DiarioDados) e macro do módulo central
// (DiarioDados.macro) nas telas do app, Terminal, fichas, mapa de calor, índices B3, Áurea e juros no mundo.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const raiz = path.join(__dirname, '..');
const ler = (p) => fs.readFileSync(path.join(raiz, p), 'utf8');
const D = require('../src/shared/dados-unicos-v1652.js');

// Fed 4,00–4,25% (FRED DFEDTARL/DFEDTARU) e Selic/CDI/IPCA do /v1/juros.
D.alimentar({
  fred: { DFEDTARU: [['2026-12-10', 4.25]], DFEDTARL: [['2026-12-10', 4.0]], EFFR: [['2026-12-10', 4.09]] },
  juros: { selic: { v: 13.75, d: '2026-12-10' }, cdi: { v: 13.65, d: '2026-12-10' }, ipca12: { v: 4.82, d: '2026-11' } },
});

test('v1652: Juros no mundo — linha dos EUA usa o Fed central (ponto médio 4,125 e faixa no texto)', () => {
  assert.equal(D.macro.fed().meio, 4.125);
  const MG = require('../src/shared/macro-global-v1315.js');
  const d = {
    paises: {
      '840': { n: 'EUA', juros: { v: 3.88, ant: 3.88, per: '2026-11', fonte: 'BIS' }, infl: { v: 3.0, per: '2026-09', fonte: 'BIS' }, juroReal: { v: 0.13, per: '2026-09' } },
      '076': { n: 'Brasil', juros: { v: 13.75, per: '2026-11', fonte: 'BIS' }, infl: { v: 4.63, per: '2026-10' }, juroReal: { v: 8.72, per: '2026-10' } },
    },
  };
  const rk = MG.rankingJuroReal(d, D);
  const us = rk.find((x) => x.num === '840'), br = rk.find((x) => x.num === '076');
  assert.equal(us.juros, D.macro.fed().meio);
  assert.equal(us.jurosTxt, D.macro.fed().texto);
  assert.equal(us.v, Math.round(((1.04125 / 1.03) - 1) * 10000) / 100); // Fisher com o ponto médio
  assert.equal(br.juros, 13.75); assert.equal(br.v, 8.72); // outros países seguem o BIS
  const html = MG.resumoJuros(d, '840');
  assert.match(html, /4,00–4,25%/);
  const linhas = MG.linhasPais(d, '840');
  assert.equal(linhas[0][1], '4,00–4,25%');
  assert.equal(MG.valor(d, '840', 'jreal'), us.v); // mapa pinta com o mesmo número
});

test('v1652: Motor de contexto macro lê Selic, IPCA, juro real e US10Y do módulo central (antes sempre null)', () => {
  const MC = require('../src/shared/macro-context-engine-v1520.js');
  const s = MC.snapshot({ dados: D, macroFiscal: {}, liquidez: {}, macroGlobal: {} });
  assert.equal(s.indicadores.selic, D.macro.selic().v);
  assert.equal(s.indicadores.ipca, D.macro.ipca12().v);
  assert.equal(s.indicadores.juroRealBR, D.macro.juroReal().v);
  assert.notEqual(s.indicadores.selic, null);
});

test('v1652: TRM.melhorPx devolve o preço único para ações (Binance e Profit vivo continuam na frente)', () => {
  const S = ler('src/domains/core/17-fontes-e-balancos.js');
  const ini = S.indexOf('  const PU_FUT');
  const cIni = S.indexOf('  function C(E, P, B) {');
  let i = S.indexOf('{', cIni), n = 0, fim = -1;
  for (; i < S.length; i++) { if (S[i] === '{') n++; else if (S[i] === '}') { n--; if (!n) { fim = i + 1; break; } } }
  assert.ok(ini > 0 && ini < cIni && fim > cIni);
  const agora = Date.now();
  const fake = { get: (tk, mk) => (mk === 'BR' && tk === 'PETR4' ? { px: 31.42, d1: 1.2, ant: 31.05, at: new Date(agora - 5000).toISOString(), fonte: 'TradingView', src: 'TV' } : mk === 'US' && tk === 'AAPL' ? { px: 250.1, d1: 0.5, at: new Date(agora).toISOString(), fonte: 'Finnhub' } : null) };
  const ctx = { window: { DiarioPreco: fake }, e: { profit: {}, px: {}, src: {} }, A: () => null, Date };
  vm.runInNewContext(S.slice(ini, fim) + '\nthis.C = C;', ctx);
  const q = ctx.C('BMFBOVESPA:PETR4', { px: 30.0, fonte: 'TradingView' });
  assert.equal(q.px, fake.get('PETR4', 'BR').px);
  assert.equal(q.unico, true);
  assert.equal(ctx.C('AAPL', {}).px, 250.1);
  // futuros e cripto ficam na cadeia antiga
  assert.equal(ctx.C('WINFUT', { px: 128000 }).px, 128000);
  ctx.e.px['BIN:BTCUSDT'] = { px: 99000, d1: 1, ts: agora };
  assert.equal(ctx.C('BTCUSDT', {}, 'BTCUSDT').fonte, 'Binance');
  // Profit vivo (≤ 3 min) da ponte continua na frente
  ctx.A = () => ({ px: 31.5, d1: 1.4, up: agora - 20000 });
  assert.equal(ctx.C('PETR4', {}).fonte, 'Profit');
});

test('v1652: fichas, Terminal, carteira e caixa leem o preço único (TRM.melhorPx → DiarioPreco)', () => {
  assert.match(ler('src/shared/ficha-ativo.js'), /w\.TRM\?\.melhorPx\?\.\(tk\)[\s\S]{0,120}w\.DiarioPreco\?\.get\?\.\(tk\)/);
  assert.match(ler('src/shared/ficha-extras-v1593.js'), /w\.DiarioPreco\?\.get\?\.\(tk\)/);
  assert.match(ler('src/navigation/terminal-gp-paineis.js'), /root\.DiarioPreco\?\.get\?\.\(tk\)/);
  assert.match(ler('src/intelligence/central-modulos.js'), /w\.DiarioPreco\?\.get\?\.\(tk\)/);
  assert.match(ler('src/shared/painel-carteira.js'), /w\.DiarioPreco\?\.get\?\.\(tk\)/);
  const cx = ler('src/shared/caixa-real-v1496.js');
  const pa = cx.slice(cx.indexOf('function precoAgora'), cx.indexOf('async function precoBuscado'));
  assert.ok(pa.indexOf('DiarioPreco?.get') < pa.indexOf('TRM?.melhorPx'), 'caixa: preço único antes do melhorPx');
  // Carteira: o preço único vence o salvo sempre que existe
  const S = ler('src/domains/core/17-fontes-e-balancos.js');
  const y = S.slice(S.indexOf('    const y = (K) => {'), S.indexOf('      j = () => +(S.cart || {}).fx || 0;'));
  assert.doesNotMatch(y, /hq >= hs/);
  assert.match(y, /if \(q && \+q\.px > 0\) \{\s*return \{/);
});

test('v1652: Operações abertas (ao vivo) sem a função precos do Supabase; Profit ≤ 30 s e depois o preço único', () => {
  const S = ler('src/domains/core/02-estado-e-persistencia.js');
  const lv = S.slice(S.indexOf('function lvQ(e)'), S.indexOf('function buzz(e)'));
  assert.doesNotMatch(lv, /functions\/v1\/precos/);
  assert.match(lv, /DiarioPreco\?\.get\?\.\(e, mk\)/);
  assert.match(lv, /P\.garantir\(/);
  assert.match(lv, /Date\.now\(\) - t\.up < 3e4\) return \{ \.\.\.t, d: 0 \}/); // ponte do Profit primeiro
  const core = ler('src/app-core.js');
  assert.ok(core.includes(lv), 'src/app-core.js regenerado com o mesmo lvQ/lvDelayed');
});

test('v1652: índices B3 e mapa de calor pedem por DiarioPreco.garantir e leem DiarioPreco.get', () => {
  const I = require('../src/shared/indices-b3-v1301.js');
  const P = { get: (t) => (t === 'VALE3' ? { px: 60, ant: 58, at: '2026-12-18T15:00:00Z', fonte: 'Profit' } : t === 'ITUB4' ? { px: 35, d1: 0, at: null, fonte: 'TradingView' } : null) };
  const c = I.cotasDoPrecoUnico(['VALE3', 'ITUB4', 'XPTO3'], P);
  assert.deepEqual(c.VALE3, { px: 60, base: 58, at: '2026-12-18T15:00:00Z', estado: 'regular', fonte: 'Profit' });
  assert.equal(c.ITUB4.base, 35);
  assert.equal(c.XPTO3, undefined);
  const IB = ler('src/shared/indices-b3-v1301.js');
  assert.match(IB, /await P\.garantir\(l, 'BR'\)/);
  const MC = ler('src/market/mapa-calor-v1599.js');
  assert.match(MC, /PU\.garantir\(/);
  assert.match(MC, /if \(!puPedido\) \{\s*for \(let i = 0; i < brEq\.length/); // rota própria só sem o módulo
  assert.match(MC, /if \(!unico && st\.unico && st\.unico\.has\(key\)\) return false;/);
});

test('v1652: motor vivo, Áurea, recuperação de dados, Livermore, jornal e Screener usam o preço único', () => {
  assert.match(ler('src/analysis/motor-vivo-v1600.js'), /const pu = precoUnico\(tk\); \/\/ v1652/);
  assert.match(ler('src/shared/aurea-investigacao-v1407.js'), /D\.multiplos\(\{ preco_referencia: base, pl, pvp, dividend_yield: dy \}, px\)/);
  assert.match(ler('src/shared/data-recovery-engine-v1409.js'), /D\.px\(tk, mkt, precoColeta\)/);
  assert.match(ler('src/shared/livermore-tecnico-v1531.js'), /D\.preco\(ticker,/);
  assert.match(ler('src/journal/editorial.js'), /D\.reprecificar\(c,px\)/);
  assert.match(ler('src/domains/core/16-rotina-e-disciplina.js'), /D\.px\(tk, "BR", s\.preco\)/);
  assert.match(ler('src/domains/core/02-estado-e-persistencia.js'), /if\(c\.length&&pu&&\+pu\.px>0\)\{c\[c\.length-1\]=\+pu\.px;/);
});

test('v1652: Livermore — preço do snapshot vira o preço único quando há cotação', () => {
  const L = require('../src/shared/livermore-tecnico-v1531.js');
  const src = ler('src/shared/livermore-tecnico-v1531.js');
  assert.match(src, /\(o && o\.DADOS\) \|\| \(root && root\.DiarioDados\)/);
  assert.equal(typeof L.conferir, 'function');
});

test('v1652: Selic/IPCA/CDI/Fed sem números fixos nas telas (rebalanceamento, carry de moedas, ciclo)', () => {
  const G = ler('src/portfolio/gestao-rebalanceamento-v694.js');
  assert.doesNotMatch(G, /selic_meta\?\.valor\)\|\|13\.75/);
  assert.doesNotMatch(G, /ipca_12m\?\.valor\)\|\|4\.63/);
  assert.match(G, /macro1652\('cdi',selic-0\.1\)/);
  assert.ok(ler('src/app-layers.js').includes("function macro1652(nome,local)"), 'app-layers regenerado');
  const F = ler('src/shared/ficha-extras-v1593.js');
  assert.match(F, /const cSelic = D\?\.macro\?\.selic\?\.\(\), cFed = D\?\.macro\?\.fed\?\.\(\);/);
  // ciclo econômico: número "atual" do Fed = faixa central; a média mensal fica rotulada como efetiva
  const C = require('../src/intelligence/ciclo-economico.js');
  globalThis.DiarioDados = D;
  const dados = { eua: { atual: { fase: 'expansao', mes: '2026-11', meses_na_fase: 3 }, visao: [{ id: 'juros', nome: 'Juros do Fed (fed funds)', valor: 3.88, mes: '2026-11' }] } };
  const r = C.respostaEconomia(dados, ['eua']);
  const linha = r.explicacao.find((x) => /Juros do Fed/.test(x));
  assert.match(linha, /faixa 4,00–4,25% \(ponto médio 4,125%\); efetiva, média do mês: 3,88%/);
});
