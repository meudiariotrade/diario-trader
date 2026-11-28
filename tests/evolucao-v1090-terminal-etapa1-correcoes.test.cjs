const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('v1090 Etapa 1: janela independente (?terminal=1 e data-tr="pop") liberada com segurança em terminal-comandos.js', () => {
  const src = read('terminal-comandos.js');
  assert.doesNotThrow(() => new vm.Script(src, { filename: 'terminal-comandos.js' }));
  assert.doesNotMatch(src, /\.trm \[data-terminal-window\]/);
  assert.doesNotMatch(src, /\.trm \[data-tr="pop"\]/);
  // Ainda bloqueia saídas externas obsoletas
  assert.match(src, /\.trm \[data-trtela\]/);
});

test('v1090 Etapa 1: status de mercado separa aberto/fechado de fonte conectada (nunca marca EUA fechado como ao vivo)', () => {
  const src = read('src/domains/core/17-fontes-e-balancos.js');
  assert.match(src, /b3Open = S \? S\.session\("B3"\)\.state === "regular" : false/);
  assert.match(src, /nyOpen = S \? S\.session\("NYSE"\)\.state === "regular" : false/);
  assert.match(src, /EUA fechado · fonte conectada/);
  assert.match(src, /Profit conectado · B3 fechada/);
  assert.match(src, /Cripto 24\/7 ao vivo/);
});

test('v1090 Etapa 1: WIN/WINFUT e WDO/WDOFUT identificam explicitamente série de referência à vista', () => {
  const src = read('src/domains/core/17-fontes-e-balancos.js');
  assert.match(src, /WINFUT: \["WIN", 1, "Série de referência: Ibovespa à vista/);
  assert.match(src, /WDOFUT: \["WDO", 1, "Série de referência: Dólar à vista/);
  assert.match(src, /ne && ne\.nota \? `<div class="trnote"/);
});

test('v1090 Etapa 1: OBV real integrado ao gráfico de painel (TRM.tec) com botão, cálculo e subpainel SVG', () => {
  const src = read('src/domains/core/17-fontes-e-balancos.js');
  assert.match(src, /\["obv", "OBV"\]/);
  assert.match(src, /et = \(Ee\.obv \? 1 : 0\) \+ \(Ee\.rsi \? 1 : 0\) \+ \(Ee\.macd \? 1 : 0\)/);
  assert.match(src, /if \(Ee\.obv\)/);
  assert.match(src, /OBV: \$\{y\(obvArr\[obvArr\.length - 1\]\)\}/);
});

test('v1090 Etapa 1: SAZSENT renderiza dentro do Terminal sem chamar irPara("mercado") e notícias têm fallback local', () => {
  const src = read('src/domains/core/17-fontes-e-balancos.js');
  const idx = src.indexOf('s.SAZSENT = "Painel de sazonalidade e sentimento"');
  assert.ok(idx > 0);
  const block = src.slice(idx, idx + 1200);
  assert.doesNotMatch(block, /irPara\("mercado"\)/);
  assert.match(block, /Sazonalidade &amp; Sentimento/);
  // Fallback de notícias no Terminal
  assert.match(src, /if \(!te\.length && Array\.isArray\(window\.NT\?\.v\?\.itens\)\) te = window\.NT\.v\.itens\.slice\(\)/);
});

test('v1090 Etapa 1 (Anti-duplicação): estrutura única preservada, sem segundo Terminal paralelo', () => {
  assert.equal(fs.existsSync(path.join(ROOT, 'src/navigation/terminal-pro.js')), false);
  const css = read('src/app-theme.css');
  assert.doesNotMatch(css, /\.tpro-root/);
});
