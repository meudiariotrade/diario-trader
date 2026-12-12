// v1504: voz da Rádio/aulas com os modelos de voz atuais do Google (o 2.5 preview foi desligado em 17/11/2026).
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const mod = () => import(pathToFileURL(path.join(__dirname, '..', 'cloudflare/diario-screeners/tts-gemini-v1504.mjs')).href);

function wavComList(pcmLen = 8) {
  const list = 26, b = new Uint8Array(12 + 24 + 8 + list + 8 + pcmLen), v = new DataView(b.buffer);
  const t = (o, s) => { for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); };
  t(0, 'RIFF'); v.setUint32(4, b.length - 8, true); t(8, 'WAVE');
  t(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 24000, true); v.setUint32(28, 48000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  t(36, 'LIST'); v.setUint32(40, list, true);
  t(44 + list, 'data'); v.setUint32(48 + list, pcmLen, true);
  for (let i = 0; i < pcmLen; i++) b[52 + list + i] = i + 1;
  return b;
}
const b64 = u => Buffer.from(u).toString('base64');
const resp = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

test('não usa mais o modelo desligado', async () => {
  const { MODELOS_TTS_V1504 } = await mod();
  assert.ok(!MODELOS_TTS_V1504.some(m => /2\.5-.*preview-tts/.test(m)));
  assert.equal(MODELOS_TTS_V1504[0], 'gemini-3.8-flash-tts');
});

test('generateContent com PCM devolve bytes crus e a taxa', async () => {
  const { sintetizarGeminiV1504 } = await mod();
  const urls = [];
  const fetch = async (u) => { urls.push(u); return resp(200, { candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;codec=pcm;rate=24000', data: b64([1, 2, 3, 4]) } }] } }] }); };
  const r = await sintetizarGeminiV1504({ GEMINI_API_KEY: 'k' }, 'oi', 'Kore', { fetch });
  assert.equal(r.wav, false); assert.equal(r.rate, 24000); assert.deepEqual([...r.bytes], [1, 2, 3, 4]);
  assert.match(urls[0], /gemini-3\.8-flash-tts:generateContent$/);
});

test('se o generateContent recusar, usa a Interactions API e reconhece WAV', async () => {
  const { sintetizarGeminiV1504, pcmDeWavV1504 } = await mod();
  const urls = [], w = wavComList(8);
  const fetch = async (u) => { urls.push(u); return /interactions$/.test(u) ? resp(200, { steps: [{ type: 'model_output', content: [{ type: 'audio', data: b64(w), mime_type: 'audio/wav' }] }] }) : resp(400, { error: { message: 'use interactions' } }); };
  const r = await sintetizarGeminiV1504({ GEMINI_API_KEY: 'k' }, 'oi', 'Charon', { fetch });
  assert.equal(r.wav, true);
  assert.equal(urls.length, 2);
  const p = pcmDeWavV1504(r.bytes);
  assert.equal(p.rate, 24000); assert.deepEqual([...p.pcm], [1, 2, 3, 4, 5, 6, 7, 8]);
});

test('cota esgotada pula para o modelo lite; tudo falhando dá erro com motivo', async () => {
  const { sintetizarGeminiV1504 } = await mod();
  const urls = [];
  const ok = async (u) => { urls.push(u); return /lite/.test(u) ? resp(200, { candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/wav', data: b64(wavComList(4)) } }] } }] }) : resp(429, {}); };
  const r = await sintetizarGeminiV1504({ GEMINI_API_KEY: 'k' }, 'oi', 'Kore', { fetch: ok });
  assert.equal(r.modelo, 'gemini-3.8-flash-lite-tts');
  assert.equal(urls.filter(u => /interactions/.test(u)).length, 0);
  await assert.rejects(sintetizarGeminiV1504({ GEMINI_API_KEY: 'k' }, 'oi', 'Kore', { fetch: async () => resp(404, {}) }), /indisponível.*404/);
});
