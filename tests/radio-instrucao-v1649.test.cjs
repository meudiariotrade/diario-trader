// v1649: a Rádio do Pregão começava lendo em voz alta a instrução da voz ("Você é comentarista titular...")
// e, num domingo, se apresentava como "Abertura do Pregão".
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const raiz = path.join(__dirname, '..');
const ler = f => fs.readFileSync(path.join(raiz, f), 'utf8');
const tts = () => import(pathToFileURL(path.join(raiz, 'cloudflare/diario-screeners/tts-gemini-v1504.mjs')).href);
const radio = () => import(pathToFileURL(path.join(raiz, 'cloudflare/diario-screeners/aurea-radio-v1406.mjs')).href);
const b64 = u => Buffer.from(u).toString('base64');
const audioOk = { candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;rate=24000', data: b64([1, 2, 3, 4]) } }] } }] };
const resp = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

test('instrução vai como instrução de sistema e nunca no texto falado', async () => {
  const { sintetizarGeminiV1504 } = await tts();
  const corpos = [];
  const fetch = async (u, o) => { corpos.push(JSON.parse(o.body)); return resp(200, audioOk); };
  await sintetizarGeminiV1504({ GEMINI_API_KEY: 'k' }, { instrucao: 'Locução de comentarista.', texto: 'Bom dia, Ibovespa.' }, 'Charon', { fetch, modelos: ['modelo-a-v1649'] });
  assert.equal(corpos.length, 1);
  assert.equal(corpos[0].systemInstruction.parts[0].text, 'Locução de comentarista.');
  assert.equal(corpos[0].contents[0].parts[0].text, 'Bom dia, Ibovespa.');
});

test('modelo que recusa a instrução de sistema recebe o formato de roteiro e fica lembrado', async () => {
  const { sintetizarGeminiV1504, promptRoteiroTtsV1649 } = await tts();
  const corpos = [];
  const fetch = async (u, o) => { const b = JSON.parse(o.body); corpos.push(b); return b.systemInstruction ? resp(400, {}) : resp(200, audioOk); };
  const p = { instrucao: 'Locução de comentarista.', texto: 'Bom dia, Ibovespa.' };
  await sintetizarGeminiV1504({ GEMINI_API_KEY: 'k' }, p, 'Charon', { fetch, modelos: ['modelo-b-v1649'] });
  assert.equal(corpos.length, 2);
  const falado = corpos[1].contents[0].parts[0].text;
  assert.equal(falado, promptRoteiroTtsV1649(p.instrucao, p.texto));
  assert.match(falado, /#### TRANSCRIPT\nBom dia, Ibovespa\.$/);
  await sintetizarGeminiV1504({ GEMINI_API_KEY: 'k' }, p, 'Charon', { fetch, modelos: ['modelo-b-v1649'] });
  assert.equal(corpos.length, 3);
  assert.equal(corpos[2].systemInstruction, undefined);
});

test('worker da voz não junta mais instrução e texto, e o cache do áudio antigo foi trocado', () => {
  const idx = ler('cloudflare/diario-screeners/index.mjs');
  assert.doesNotMatch(idx, /Texto: '\+texto/);
  assert.doesNotMatch(idx, /Você é comentarista titular/);
  assert.match(idx, /'v1649-radio'/);
  assert.match(idx, /'v1649-aula'/);
  assert.match(ler('src/intelligence/etapa1.js'), /RADIO_CACHE='radio-pregao-audio-v1649'/);
  assert.match(ler('src/studies/aulas-voz-ia.js'), /CACHE='aulas-voz-ia-v1649'/);
});

test('domingo e feriado na B3 não viram Abertura do Pregão', async () => {
  const { diaSemPregaoV1649 } = await radio();
  assert.equal(diaSemPregaoV1649(Date.parse('2026-12-20T15:45:00Z')), 'fimdesemana'); // domingo 12h45
  assert.equal(diaSemPregaoV1649(Date.parse('2026-12-25T15:00:00Z')), 'feriado'); // Natal
  assert.equal(diaSemPregaoV1649(Date.parse('2026-12-21T15:00:00Z')), null); // segunda-feira
  const src = ler('cloudflare/diario-screeners/aurea-radio-v1406.mjs');
  assert.match(src, /Edição de Fim de Semana/);
  assert.match(src, /DIA SEM PREGÃO/);
  const app = ler('src/intelligence/etapa1.js');
  assert.match(app, /fimdesemana:\{curto:'Fim de semana',nome:'Edição de Fim de Semana'/);
  assert.match(app, /if\(sem\)return state\.radioPrograma==='plantao'\?'plantao':sem;/);
});
