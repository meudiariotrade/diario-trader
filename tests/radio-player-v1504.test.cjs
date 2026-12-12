// v1504: o player da Rádio não pode ficar mudo em 00:00. Falha da voz vira aviso; play barrado pelo iPhone vira "▶ Tocar".
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'src/intelligence/etapa1.js'), 'utf8');
function fn(nome) {
  const idx = src.indexOf('function ' + nome + '(');
  assert.ok(idx >= 0, nome);
  let d = 0, s = -1;
  for (let i = idx; i < src.length; i++) { if (src[i] === '{') { if (s < 0) s = i; d++; } else if (src[i] === '}') { d--; if (d === 0) return (src.slice(idx - 6, idx) === 'async ' ? 'async ' : '') + src.slice(idx, i + 1); } }
}
function montar({ fetchResp, playFalha }) {
  const falas = [];
  const ctx = {
    state: { radioToken: 1 }, RADIO_CACHE: 'x', SESS: { at: 'j'.repeat(50) }, tok: async () => {},
    repaint() {}, atualizarBarraRadio() {}, radioHistoricoAtualizarStatus() {},
    caches: { open: async () => ({ match: async () => null, put: async () => {} }) },
    URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
    AbortSignal, Error, String, Number, Promise, JSON, console,
    w: {
      fetch: async () => fetchResp(),
      speechSynthesis: { cancel() {}, getVoices: () => [], speak: (u) => falas.push(u) }
    },
    SpeechSynthesisUtterance: function (t) { this.t = t; }
  };
  ctx.w.SpeechSynthesisUtterance = ctx.SpeechSynthesisUtterance;
  ctx.Audio = function () { this.play = async () => { if (playFalha) { const e = new Error('nao'); e.name = 'NotAllowedError'; throw e; } }; this.pause = () => {}; this.load = () => {}; this.removeAttribute = () => {}; };
  const code = ['pedacosRadio', 'buscarTrechoVozRadio', 'pararRadio', 'reproduzirTextoRadio'].map(fn).join('\n');
  vm.runInNewContext(code + '; this.go=reproduzirTextoRadio;', ctx);
  return { ctx, falas };
}
const okAudio = () => ({ ok: true, status: 200, headers: { get: () => 'audio/wav' }, blob: async () => ({ type: 'audio/wav' }) });

test('voz ok e play liberado: toca a voz neural, sem aviso', async () => {
  const { ctx, falas } = montar({ fetchResp: okAudio, playFalha: false });
  await ctx.go('Bom dia.', 'Kore', 1, new AbortController(), null);
  assert.equal(ctx.state.radioFonte, 'neural'); assert.equal(ctx.state.falando, true);
  assert.equal(ctx.state.radioErro, ''); assert.ok(!ctx.state.radioEsperaToque); assert.equal(falas.length, 0);
});

test('iPhone barra o play automático: áudio fica pronto com "Tocar", sem cair na voz do aparelho', async () => {
  const { ctx, falas } = montar({ fetchResp: okAudio, playFalha: true });
  await ctx.go('Bom dia.', 'Kore', 1, new AbortController(), null);
  assert.equal(ctx.state.radioEsperaToque, true); assert.equal(ctx.state.pausado, true); assert.equal(ctx.state.falando, true);
  assert.ok(ctx.state.radioAudio && ctx.state.radioAudioBlob); assert.equal(falas.length, 0);
});

test('voz fora do ar: mostra o motivo do servidor em vez de ficar mudo', async () => {
  const resp = () => ({ ok: false, status: 503, headers: { get: () => 'application/json' }, json: async () => ({ error: 'Voz indisponível agora', detalhe: 'IA de voz respondeu 404' }) });
  const { ctx, falas } = montar({ fetchResp: resp, playFalha: false });
  await ctx.go('Bom dia.', 'Kore', 1, new AbortController(), null);
  assert.match(ctx.state.radioErro, /Voz indisponível agora \(IA de voz respondeu 404\)/);
  assert.match(ctx.state.radioErro, /voz do aparelho/);
  assert.equal(falas.length, 1);
});

test('o player mostra o aviso e o botão Tocar', () => {
  assert.match(src, /data-radio-erro="1"/);
  assert.match(src, /state\.radioEsperaToque\?'▶ Tocar'/);
});
