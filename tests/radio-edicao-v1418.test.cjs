const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const etapa1 = fs.readFileSync(path.join(ROOT, 'src/intelligence/etapa1.js'), 'utf8');

test('v1418: edicaoAuto nao cai em fechamento no meio-dia quando context b3/us ainda esta vazio', () => {
  const m = etapa1.match(/function edicaoAuto\(context\)\{[\s\S]*?\n  \}/);
  assert.ok(m, 'edicaoAuto deve existir em src/intelligence/etapa1.js');
  assert.match(m[0], /\(!b3&&!us\)/, 'edicaoAuto deve tratar contexto ainda vazio no horario de meio-dia');
});

test('v1418: trocar edicao [data-aurea-edicao] reseta radioPrograma e limpa roteiro/audio anterior', () => {
  const m = etapa1.match(/const edBtn=event\.target\.closest\('\[data-aurea-edicao\]'\);[\s\S]*?return;\n    \}/);
  assert.ok(m, 'handler de [data-aurea-edicao] deve existir');
  assert.match(m[0], /state\.radioPrograma=''/);
  assert.match(m[0], /state\.radioRoteiro=''/);
  assert.match(m[0], /state\.radioManchete=''/);
  assert.match(m[0], /state\.radioAudioBlob=null/);
});

test('v1418: trocar programa [data-aurea-prog] limpa roteiro/audio anterior', () => {
  const m = etapa1.match(/const progBtn=event\.target\.closest\('\[data-aurea-prog\]'\);[\s\S]*?return;\n    \}/);
  assert.ok(m, 'handler de [data-aurea-prog] deve existir');
  assert.match(m[0], /state\.radioRoteiro=''/);
  assert.match(m[0], /state\.radioManchete=''/);
  assert.match(m[0], /state\.radioAudioBlob=null/);
});

test('v1418: botao Ouvir novamente usa data-aurea-replay="atual" e prioriza state.radioRoteiro sobre hist[0]', () => {
  assert.match(etapa1, /data-aurea-replay="atual"[^>]*>🔁 Ouvir novamente<\/button>/);
  const handler = etapa1.match(/const replayBtn=event\.target\.closest\('\[data-aurea-replay\]'\);[\s\S]*?return;\n    \}/);
  assert.ok(handler, 'handler de [data-aurea-replay] deve existir');
  assert.match(handler[0], /raw==='atual'\?'atual':Number\(raw\|\|0\)/);

  const fn = etapa1.match(/async function reproduzirDoHistoricoRadio\(idx\)\{[\s\S]*?\n  \}/);
  assert.ok(fn, 'reproduzirDoHistoricoRadio deve existir');
  assert.match(fn[0], /idx==='atual'\s*\?\s*\(state\.radioRoteiro\?/);
  assert.doesNotMatch(
    fn[0],
    /state\.radioPrograma\s*=\s*item\.programa/,
    'reproduzir item antigo do historico nao pode travar state.radioPrograma em fechamento'
  );
});

test('v1418: tocarRadioPregao limpa roteiro anterior ao iniciar nova transmissao', () => {
  const fn = etapa1.match(/async function tocarRadioPregao\(ed\)\{[\s\S]{0,600}/);
  assert.ok(fn, 'tocarRadioPregao deve existir');
  assert.match(fn[0], /state\.radioRoteiro=''/);
  assert.match(fn[0], /state\.radioManchete=''/);
  assert.match(fn[0], /state\.radioAudioBlob=null/);
});

test('v1418: radioHistoricoSalvar faz fallback de tamanho em caso de cota do localStorage', () => {
  const fn = etapa1.match(/function radioHistoricoSalvar\(item\)\{[\s\S]*?\n  \}/);
  assert.ok(fn, 'radioHistoricoSalvar deve existir');
  assert.match(fn[0], /for\(const lim of \[10,3,1\]\)/);
});
