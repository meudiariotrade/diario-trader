'use strict';
// v1805 — Início/Rotina: correções da varredura de 30/12/2026.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');

const raiz = path.join(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');
const trecho = (src, ini, fim) => { const a = src.indexOf(ini); assert.ok(a >= 0, 'início não achado: ' + ini); const b = src.indexOf(fim, a); assert.ok(b > a, 'fim não achado: ' + fim); return src.slice(a, b); };

test('Sinais entre mercados: % do par vem da leitura do ticker (DiarioMarketData), não do candle de ontem', () => {
  const src = ler('src/intelligence/etapa1.js');
  const codigo = trecho(src, 'const PAR_ATIVOS=', '/* v835: sinais entre mercados');
  const vivos = { PETR4: { px: 41.7, d1: -0.95 }, 'CL=F': { px: 60, d1: -2.51 }, '^BVSP': { px: 168795, d1: 0.34 } };
  const w = { DiarioMarketData: { get: (k) => vivos[k] || null } };
  const f = vm.runInNewContext('(function(){' + codigo + ';return paresVivos;})()', { w });
  const servidor = [
    { id: 'petr-oleo', a: 'PETR4', b: 'Petróleo WTI', hojeA: 1.15, hojeB: -2.05, correlacao60: 0.55, quebrou: true },
    { id: 'ibov-ewz', a: 'Ibovespa', b: 'EWZ', hojeA: 0.1, hojeB: 0.2, correlacao60: 0.9, quebrou: false },
  ];
  const r = f(servidor);
  assert.equal(r.length, 1, 'sem EWZ vivo o par Ibov×EWZ não aparece');
  assert.equal(r[0].hojeA, -0.95);
  assert.equal(r[0].hojeB, -2.51);
  assert.equal(r[0].quebrou, false, 'os dois caem: não é correlação quebrada');
  vivos.PETR4.d1 = 1.2;
  assert.equal(f(servidor)[0].quebrou, true);
  assert.match(src, /paresVivos\(x\?\.pares\)\.filter\(p=>p\.quebrou\)/);
  assert.doesNotMatch(src, /\(x\?\.pares\|\|\[\]\)\.filter\(p=>p\.quebrou\)/);
});

test('Humor × Interpretação: o viés não contradiz o humor de risco do mesmo cartão', () => {
  const src = ler('src/intelligence/etapa1.js');
  const codigo = trecho(src, 'function nomeCoerente(', '  function aureaPulsoV1027');
  const f = vm.runInNewContext('(function(){' + codigo + ';return nomeCoerente;})()', {});
  assert.match(f('Viés Comprador', { riskScore: -8 }), /^Misto: maioria dos ativos em alta, mas humor de risco neutro \(-8\)$/);
  assert.equal(f('Viés Comprador', { riskScore: 30 }), 'Viés Comprador');
  assert.match(f('Viés Vendedor', { riskScore: 40 }), /^Divergente/);
  assert.equal(f('Lateralização / Consolidação', { riskScore: -8 }), 'Lateralização / Consolidação');
  assert.match(src, /escape\(nomeCoerente\(m\.nome,pulso\)\)/);
});

test('Edição da Manhã: com a B3 em pregão o título não diz "Pré-abertura"', () => {
  const src = ler('src/intelligence/etapa1.js');
  const codigo = trecho(src, "manha:(()=>{", "})(),") + '})()';
  const titulo = (b3, us) => vm.runInNewContext('(' + codigo.replace(/^manha:/, '') + ')', { context: { b3: { state: b3 }, us: { state: us } } }).titulo;
  assert.equal(titulo('pre', 'fechado'), 'Edição da Manhã · Pré-abertura B3 & EUA');
  assert.equal(titulo('regular', 'pre'), 'Edição da Manhã · B3 aberta & pré-mercado EUA');
  assert.equal(titulo('regular', 'regular'), 'Edição da Manhã · B3 & EUA em pregão');
});

test('IBOV com carimbo do leilão de abertura de hoje e B3 aberta: atraso, não "fechamento"', () => {
  require(path.join(raiz, 'src/shared/sessoes-mercado.js'));
  require(path.join(raiz, 'src/shared/estado-mercado.js'));
  const E = globalThis.DiarioEstadoMercado;
  const agora = Date.parse('2026-12-30T13:30:00Z'); // 10h30 em Brasília
  const leilao = E.classificar('^BVSP', { px: 168592, d1: 0.22, priceAt: '2026-12-30T12:58:00Z', fonte: 'TradingView' }, agora);
  assert.equal(leilao.sessao, 'DELAYED');
  assert.equal(leilao.sessaoData, '2026-12-30');
  const ontem = E.classificar('^BVSP', { px: 168200, d1: -0.4, priceAt: '2026-12-29T20:10:00Z', fonte: 'TradingView' }, agora);
  assert.equal(ontem.sessao, 'LAST_CLOSE', 'cotação de ontem continua sendo fechamento');
  const vivo = E.classificar('^BVSP', { px: 168795, d1: 0.34, priceAt: '2026-12-30T13:29:30Z', fonte: 'Profit', live: true }, agora);
  assert.equal(vivo.sessao, 'REGULAR_SESSION');
});

function domCarteira(pos, cot, mon) {
  const dom = new JSDOM('<div id="app"><div class="v829-home"><div class="v829-split"><div class="ui-main"><div></div></div></div></div></div>', { url: 'https://app.test', runScripts: 'outside-only' });
  const w = dom.window;
  w.tab = 'home';
  w.pfCalc = () => ({ pos });
  w.TRM = { melhorPx: (tk) => cot[tk] || null, TS: () => ({ mon }) };
  w.eval(ler('src/shared/painel-carteira.js'));
  try { w.DiarioPainelCarteira.montar(); } catch (e) { w.close(); throw e; }
  return dom;
}

test('Sua carteira hoje: sem posição não lista altas/baixas; baixa só com % negativo', () => {
  const cot = { PRIO3: { px: 40, d1: 0.5 }, VALE3: { px: 60, d1: 0.3 }, WEGE3: { px: 50, d1: 0.1 }, PETR4: { px: 41, d1: 1.2 }, ITUB4: { px: 35, d1: -0.8 } };
  let dom = domCarteira([], cot, ['PRIO3', 'VALE3', 'WEGE3', 'PETR4']);
  let el = dom.window.document.getElementById('pc868');
  assert.ok(el);
  assert.equal(el.querySelector('.pc-mov'), null, 'Carteira vazia: sem lista de altas e baixas');
  dom.window.close();
  dom = domCarteira([{ tk: 'PRIO3', q: 10, v: 400, peso: 50 }, { tk: 'VALE3', q: 10, v: 600, peso: 50 }], cot, ['WEGE3']);
  el = dom.window.document.getElementById('pc868');
  const blocos = [...el.querySelectorAll('.pc-mov > div')];
  assert.equal(blocos.length, 2);
  assert.match(blocos[0].textContent, /Maiores altas/);
  assert.match(blocos[1].textContent, /Maiores baixas\s*Nenhuma em queda agora\./);
  assert.doesNotMatch(blocos[1].textContent, /\+/);
  dom.window.close();
});

test('Termômetro de Abertura Teórica sai do Início com o WIN em pregão', () => {
  const dom = new JSDOM('<body data-v4route="home"><div id="app"><div class="v4-panel"><div class="v4-page v4-home"><section class="v4-summary"></section></div></div></div></body>', { url: 'https://app.test', runScripts: 'outside-only' });
  const w = dom.window;
  w.eval(ler('src/shared/sessoes-mercado.js'));
  w.tab = 'home';
  let agora = Date.parse('2026-12-30T11:30:00Z'); // 08h30
  w.Date.now = () => agora;
  w.eval(ler('src/market/termometro-abertura-v670.js'));
  try {
  const T = w.TermometroAbertura670;
  assert.equal(T.emPregao(Date.parse('2026-12-30T13:30:00Z')), true);
  assert.equal(T.emPregao(Date.parse('2026-12-30T11:30:00Z')), false);
  T.montar();
  const home = w.document.querySelector('.v4-home');
  assert.equal(home.querySelectorAll(':scope > .dt670-opening').length, 1, 'antes das 9h aparece');
  agora = Date.parse('2026-12-30T13:39:00Z'); // 10h39
  T.montar();
  assert.equal(home.querySelectorAll(':scope > .dt670-opening').length, 0, 'no pregão sai');
  } finally { w.close(); }
});

test('Radar da Mesa: "ao vivo" só com cotação recente; antiga mostra o atraso', () => {
  const src = ler('src/domains/layers/03-apresentacao.js');
  const codigo = trecho(src, 'const radar1465 = () => {', '/* v1469: repinta o Radar aberto');
  const agora = Date.parse('2026-12-30T13:39:00Z');
  const cot = {};
  const window = {
    DiarioMarketData: { get: (k) => cot[k] || null },
    DiarioSessoes: { session: () => ({ state: 'regular' }) },
  };
  const ctx = { window, Date: class extends Date { static now() { return agora; } }, Number, String, Object, JSON };
  const radar = vm.runInNewContext('(function(){' + codigo + ';return radar1465;})()', ctx);
  cot.WIN = { px: 171295, d1: 0.3, fonte: 'TradingView', priceAt: '2026-12-30T12:58:00Z' };
  cot.WDO = { px: 5704, d1: 0.47, fonte: 'TradingView', priceAt: '2026-12-30T12:53:00Z' };
  let h = radar();
  assert.match(h, /Radar da Mesa · com atraso/);
  assert.match(h, /atrasado 41 min/);
  assert.doesNotMatch(h, /· ao vivo/);
  cot.WIN = { px: 171500, d1: 0.4, fonte: 'Profit', priceAt: '2026-12-30T13:38:30Z' };
  cot.WDO = { px: 5700, d1: 0.15, fonte: 'Profit', priceAt: '2026-12-30T13:38:50Z' };
  h = radar();
  assert.match(h, /Radar da Mesa · ao vivo/);
  window.DiarioSessoes.session = () => ({ state: 'post' });
  assert.match(radar(), /Radar da Mesa · último pregão/);
});

test('Agenda do dia no Início: Brasil/EUA primeiro e sem eventos que já passaram de outros países', () => {
  const src = ler('src/domains/layers/03-apresentacao.js');
  const codigo = trecho(src, 'const agoraAg = Date.now(),', 'B = !1;');
  const agora = Date.parse('2026-12-30T13:39:00Z');
  const H = [
    { p: 'GB', t: 'Preço de imóveis Nationwide', em: '2026-12-30T07:00:00Z' },
    { p: 'EU', t: 'M3', em: '2026-12-30T09:00:00Z' },
    { p: 'US', t: 'PMI de Chicago', em: '2026-12-30T14:45:00Z' },
    { p: 'US', t: 'Estoques de petróleo (EIA)', em: '2026-12-30T15:30:00Z' },
    { p: 'JP', t: 'Evento do Japão mais tarde', em: '2026-12-30T23:50:00Z' },
  ];
  const ctx = { H, t: '2026-12-30', f: (fn, d) => { try { return fn(); } catch { return d; } }, agDia: (x) => String(x).slice(0, 10), Date: class extends Date { static now() { return agora; } } };
  const z = vm.runInNewContext('(function(){' + codigo + 'B = !1; return z;})()', ctx);
  assert.deepEqual(z.map((e) => e.p), ['US', 'US', 'JP']);
});

test('Plano do dia e checklist usam o mesmo limite de risco de Trades (DiarioRisco)', () => {
  const src = ler('src/domains/layers/03-apresentacao.js');
  assert.match(src, /s = St\(\) \?\? f\(\(\) => \{ const v = \+window\.DiarioRisco\?\.hoje\?\.\(\)\?\.limite; return v > 0 \? v : null; \}, null\)/);
  assert.match(src, /const lr = p\(\(\) => \+window\.DiarioRisco\?\.hoje\?\.\(\)\?\.limite, 0\);\s*if \(lr > 0\) return lr;/);
});

test('Rotina › EUA: fase e contagem pela NYSE, sem o modelo WIN/WDO; contagens com o mesmo nome', () => {
  const src = ler('src/domains/layers/03-apresentacao.js');
  assert.match(src, /H = qt \|\| \(Tt\(\) \? faseUS1805\(\)/);
  assert.match(src, /if \(Tt\(\)\) \{ const g = abreUS1805\(t\);/);
  assert.match(src, /const l = US\(\) \? \[\] : C\(\);/);
  assert.match(src, /const MM = US\(\) \? MUS\(\) : M,/);
  const abre = trecho(src, 'abreUS1805 = (dia) => f(() => {', '}, 0),') + '}, 0)';
  const fn = vm.runInNewContext('(function(){const f=(g,d)=>{try{return g()}catch{return d}};const ' + abre + ';return abreUS1805;})()', { Intl, Date });
  assert.equal(new Date(fn('2026-12-30')).toISOString(), '2026-12-30T14:30:00.000Z', 'dezembro: 9h30 em NY = 11h30 em Brasília');
  assert.equal(new Date(fn('2027-07-01')).toISOString(), '2027-07-01T13:30:00.000Z', 'horário de verão de NY');
  assert.match(src, /Faltam \$\{preL\.length - preL\.filter\(\(g\) => A\[g\.id\]\)\.length\} de \$\{preL\.length\} regra\(s\) do Pré/);
  const d = ler('src/domains/layers/04-design-e-navegacao.js');
  assert.match(d, /"pendência" : "pendências"/);
  assert.match(d, /" de " \+ e\.regrasTot \+ " regra\(s\) sem marcar"/);
});

test('Caminho do login igual em todas as telas: Mais → Conta', () => {
  assert.doesNotMatch(ler('src/analysis/analises.js'), /Configurações → Conta/);
});
