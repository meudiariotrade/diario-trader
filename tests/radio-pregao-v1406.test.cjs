const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

function extrairFuncao(src, nome) {
  const idx = src.indexOf('function ' + nome + '(');
  assert.ok(idx >= 0, 'Função ausente: ' + nome);
  let depth = 0, start = -1, end = -1;
  for (let i = idx; i < src.length; i++) {
    if (src[i] === '{') { if (start < 0) start = i; depth++; }
    else if (src[i] === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
  }
  assert.ok(end > start, 'Bloco inválido: ' + nome);
  return src.slice(idx, end);
}

test('v1406: normalizarTextoRadio converte +,48%, +0,48%, -0,22% e siglas de mercado para fala natural', () => {
  const etapa1 = read('src/intelligence/etapa1.js');
  const fnCode = extrairFuncao(etapa1, 'normalizarTextoRadio');
  const ctx = {};
  vm.runInNewContext(fnCode + '; this.normalizarTextoRadio = normalizarTextoRadio;', ctx);
  const norm = ctx.normalizarTextoRadio;

  const a = norm('S&P 500 +0,48% · USD/BRL -0,22% · +,48%');
  assert.doesNotMatch(a, /[%+/]/);
  assert.match(a, /S&P quinhentos/i);
  assert.match(a, /alta de zero vírgula 48 por cento/i);
  assert.match(a, /dólar/i);
  assert.match(a, /queda de zero vírgula 22 por cento/i);

  const b = norm('SGX FEF2! -0,17% | BTC +4,13% | 12:00 [US] Vendas de imóveis usados');
  assert.match(b, /minério de ferro em Singapura/i);
  assert.match(b, /Bitcoin alta de 4 vírgula 13 por cento/i);
  assert.match(b, /meio-dia nos Estados Unidos/i);
});

test('v1406: Worker diario-screeners roteia /v1/aurea-radio e aceita estilo radio em /v1/voz', () => {
  const worker = read('cloudflare/diario-screeners/index.mjs');
  const radio = read('cloudflare/diario-screeners/aurea-radio-v1406.mjs');
  assert.match(worker, /import\s*\{radioAureaV1406\}\s*from\s*'\.\/aurea-radio-v1406\.mjs'/);
  assert.match(worker, /url\.pathname===['"]\/v1\/aurea-radio['"]/);
  assert.match(worker, /\['t','v','s'\]\.includes\(k\)/);
  assert.match(worker, /estilo==='radio'/);
  assert.match(radio, /Rádio do Pregão/);
  assert.match(radio, /autenticarUsuario/);
  assert.match(radio, /generate\(/);
});

test('v1406: etapa1.js integra /v1/aurea-radio, /v1/voz com s=radio e fallback local limpo', () => {
  const etapa1 = read('src/intelligence/etapa1.js');
  assert.match(etapa1, /\/v1\/aurea-radio/);
  assert.match(etapa1, /\/v1\/voz\?t=.*&s=radio/);
  assert.match(etapa1, /montarRoteiroLocalRadio/);
  assert.match(etapa1, /data-aurea-voz/);
  assert.match(etapa1, /data-aurea-roteiro/);
});

test('v1406: Rádio 2.0 suporta voz Charon padrão, pausa/retomada, dois formatos e Safari/iPhone', () => {
  const etapa1 = read('src/intelligence/etapa1.js');
  const radio = read('cloudflare/diario-screeners/aurea-radio-v1406.mjs');
  assert.match(etapa1, /return 'Charon'/);
  assert.match(etapa1, /data-aurea-formato/);
  assert.match(etapa1, /data-aurea-pausar/);
  assert.match(etapa1, /juntarWavRadio/);
  assert.match(radio, /formato==='programa'/);
  assert.match(radio, /estilo Bloomberg/);
});

test('v1406: Player Rádio 2.0 inclui programação (Abertura, Boletim, Plantão, Fechamento), barra de progresso, cache local e histórico', () => {
  const etapa1 = read('src/intelligence/etapa1.js');
  const radio = read('cloudflare/diario-screeners/aurea-radio-v1406.mjs');
  assert.match(etapa1, /Abertura do Pregão/);
  assert.match(etapa1, /Boletim do Pregão/);
  assert.match(etapa1, /Plantão de Notícias/);
  assert.match(etapa1, /Fechamento do Mercado/);
  assert.match(etapa1, /Iniciar Transmissão/);
  assert.match(etapa1, /Ouvir novamente/);
  assert.match(etapa1, /data-aurea-seek/);
  assert.match(etapa1, /data-aurea-hist/);
  assert.match(etapa1, /radio-pregao-audio-v1406/);
  assert.match(radio, /Abertura do Pregão/);
  assert.match(radio, /Plantão de Notícias/);
  assert.match(radio, /Fechamento do Mercado/);
});
