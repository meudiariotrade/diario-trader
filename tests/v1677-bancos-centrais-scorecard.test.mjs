import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const src = fs.readFileSync('src/market/extremos-ui-v1329.js', 'utf8');
const json = JSON.parse(fs.readFileSync('dados-publicos/bancos-centrais-scorecard.json', 'utf8'));

test('v1677: bancos-centrais-scorecard.json cobre COPOM e FOMC sem fabricar previsões', () => {
  assert.equal(json.schema, 1);
  const ids = json.bancos.map((b) => b.id);
  assert.ok(ids.includes('COPOM') && ids.includes('FOMC'));
  assert.ok(Array.isArray(json.reunioes));
});

test('v1677: extremos-ui-v1329 expõe Placar dos Bancos Centrais com pontuação por código, PNG e Telegram', () => {
  assert.match(src, /function pontuarBcPorCodigo\(/);
  assert.match(src, /function renderBcScorecard\(/);
  assert.match(src, /function gerarCardBcScorecardPng\(/);
  assert.match(src, /data-bc-tab=/);
  assert.match(src, /data-bc-png=/);
  assert.match(src, /data-bc-tg=/);
  assert.match(src, /data-bc-pre-save=/);
  assert.match(src, /data-bc-pos-save=/);
});

test('v1677: pontuação por código replica o caso BoE (decisão certa, placar errado) e trava anti-retrospectiva', () => {
  const mn = src.match(/function normBcTxt\(s\)\s*\{[\s\S]*?\n  \}/);
  const m = src.match(/function pontuarBcPorCodigo\(prev, real\)\s*\{[\s\S]*?\n  \}/);
  assert.ok(mn && m, 'funções de pontuação não encontradas');
  const fn = new Function(`${mn[0]}; return (${m[0]})`)();

  const boe = fn(
    { decisao: 'manter', placar: '8-1', travadoEm: '2026-12-16T12:00:00Z' },
    { decisao: 'manter', placar: '5-4', divulgadoEm: '2026-12-17T12:00:00Z' },
  );
  assert.equal(boe.valido, true);
  assert.equal(boe.decisaoScore, 'right');
  assert.equal(boe.placarScore, 'wrong');

  const exato = fn(
    { decisao: 'corte 25 bps', placar: '7-2', travadoEm: '2026-12-16T12:00:00Z' },
    { decisao: 'Corte 25 bps', placar: '7-2', divulgadoEm: '2026-12-17T12:00:00Z' },
  );
  assert.equal(exato.valido, true);
  assert.equal(exato.decisaoScore, 'right');
  assert.equal(exato.placarScore, 'right');

  const atrasado = fn(
    { decisao: 'manter', placar: '9-0', travadoEm: '2026-12-17T13:00:00Z' },
    { decisao: 'manter', placar: '9-0', divulgadoEm: '2026-12-17T12:00:00Z' },
  );
  assert.equal(atrasado.valido, false);
});
