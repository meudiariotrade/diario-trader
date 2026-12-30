// v1812: cada parte do Jornal guarda por que o Gemini não respondeu, para a edição seguinte dizer a causa.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const s = fs.readFileSync('supabase/functions/analise/index.ts', 'utf8');
const corpo = (nome) => { const i = s.indexOf(nome); assert.ok(i >= 0, nome); return s.slice(i, s.indexOf('\n}\n', i)); };

test('falha do Gemini fica registrada antes de ir para a reserva', () => {
  assert.match(s, /export const IA_ULTIMA = \{ rotulo: '', falha: '' \}/);
  const g = corpo('async function gemini(');
  assert.ok(g.indexOf('IA_ULTIMA.falha = msg') > g.indexOf('IA_CONTA.falhasGemini++'));
  assert.ok(g.indexOf('IA_ULTIMA.falha = msg') < g.indexOf('viaRoteador(!!opt.search)'));
});

test('a parte começa limpa e grava o motivo junto do texto', () => {
  const p = corpo('async function jrParteGera(');
  assert.ok(p.indexOf("IA_ULTIMA.falha = ''") < p.indexOf('gemini('));
  const grava = p.indexOf('r.__falha_gemini'), put = p.indexOf('await cachePut(jrParteK(');
  assert.ok(grava > 0 && grava < put);
  assert.match(p, /__falha_gemini = String\(IA_ULTIMA\.falha \|\| obs\)\.slice\(0, 200\)/);
});

test('o motivo não leva a chave nem o pedido', () => {
  const g = corpo('async function gemini(');
  const linha = g.split('\n').find((l) => l.includes('IA_ULTIMA.falha = msg'));
  assert.doesNotMatch(linha, /GEMINI_KEY|parts|system/);
});
