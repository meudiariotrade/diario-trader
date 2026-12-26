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
  assert.match(worker, /\['t','v','s','g'\]\.includes\(k\)/); // g (v1742): só guarda a voz de aula que já está na borda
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

test('v1407: selecionarAgendaRadio injeta Copom às 18:30, separa divulgados de próximos e traduz Interest Rate', () => {
  const etapa1 = read('src/intelligence/etapa1.js');
  const mCopom = etapa1.match(/const COPOM_DECISOES=\[[^\]]+\];/);
  assert.ok(mCopom, 'COPOM_DECISOES ausente');
  const fnTrad = extrairFuncao(etapa1, 'traduzirTituloAgenda');
  const fnSel = extrairFuncao(etapa1, 'selecionarAgendaRadio');
  const state = {
    agenda: {
      eventos: [
        { id: '1', p: 'US', t: 'Vendas de imóveis usados', em: '2026-12-09T12:00:00-03:00', imp: 1, atual: '4,10M', proj: '4,05M' },
        { id: '2', p: 'US', t: 'Interest Rate', em: '2026-12-09T16:00:00-03:00', imp: 1 },
        { id: '3', p: 'US', t: 'Núcleo da inflação (CPI) mensal', em: '2026-12-10T10:30:00-03:00', imp: 1 }
      ]
    }
  };
  const ctx = { state, Date, Number, String, Array };
  vm.runInNewContext(mCopom[0] + '\n' + fnTrad + '\n' + fnSel + '\nthis.selecionarAgendaRadio = selecionarAgendaRadio;', ctx);

  // Simula 09/12/2026 às 12:59 BRT
  const nowMs = Date.parse('2026-12-09T12:59:00-03:00');
  const res = ctx.selecionarAgendaRadio('meiodia', {}, nowMs);

  // 12:00 já passou → tem que estar em divulgados, NUNCA em proximos
  assert.ok(res.divulgados.some(x => /12:00 \[US\] Vendas de imóveis usados/.test(x)), '12:00 deveria estar em divulgados');
  assert.ok(!res.proximos.some(x => /12:00/.test(x)), '12:00 já passou e não pode estar em proximos');

  // 16:00 Interest Rate traduzido e em proximos
  assert.ok(res.proximos.some(x => /16:00 \[US\] Decisão de juros \(Fed\)/.test(x)), 'Interest Rate deve ser traduzido em proximos');

  // Copom às 18:30 injetado automaticamente em proximos e schwartz
  assert.ok(res.proximos.some(x => /18:30 \[BR\] Decisão do Copom \(Taxa Selic\)/.test(x)), 'Copom 18:30 deve entrar em proximos');
  assert.ok(res.schwartz.some(x => /18:30 \[BR\] Decisão do Copom \(Taxa Selic\)/.test(x)), 'Copom 18:30 deve aparecer em Schwartz');
  assert.ok(res.schwartz.some(x => /^✓ 12:00/.test(x)), 'Evento das 12:00 já divulgado deve aparecer com ✓ em Schwartz');
  assert.ok(res.schwartz.some(x => /^10\/12 10:30/.test(x)), 'Evento de amanhã deve trazer a data 10/12');
});

test('v1407: roteirista da Rádio impõe 100% português, separação temporal de agenda, níveis de preço e maior profundidade', () => {
  const radio = read('cloudflare/diario-screeners/aurea-radio-v1406.mjs');
  assert.match(radio, /ZERO INGLÊS/);
  assert.match(radio, /agendaProximos/);
  assert.match(radio, /agendaDivulgados/);
  assert.match(radio, /JÁ SAÍRAM/);
  assert.match(radio, /340 e 4[68]0 palavras/);
  assert.match(radio, /180 e 2[57]0 palavras/);
  assert.match(radio, /x\?\.px/);
});

test('v1407: Telegram Worker expõe /v1/telegram/audio com sendAudio e etapa1.js integra botão Telegram no player', () => {
  const tg = read('cloudflare/diario-noticias/telegram-v1263.mjs');
  const etapa1 = read('src/intelligence/etapa1.js');
  assert.match(tg, /async function enviarAudioTelegram\(/);
  assert.match(tg, /\/sendAudio/);
  assert.match(tg, /path === '\/v1\/telegram\/audio'/);
  assert.match(etapa1, /enviarRadioTelegram/);
  assert.match(etapa1, /data-aurea-tg/);
  assert.match(etapa1, /\/v1\/telegram\/audio/);
});
