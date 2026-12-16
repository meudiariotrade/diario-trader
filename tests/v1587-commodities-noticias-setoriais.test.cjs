'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

test('v1587 Worker de Notícias: adiciona OilPrice, Notícias Agrícolas, G1 Agro, Canal Rural e tema agro', () => {
  const src = fs.readFileSync(path.join(ROOT, 'cloudflare/diario-noticias/producao-snapshot-v894.mjs'), 'utf8');
  assert.ok(src.includes('oilprice.com/rss/main'));
  assert.ok(src.includes('noticiasagricolas.com.br/rss/noticias.xml'));
  assert.ok(src.includes('g1.globo.com/rss/g1/economia/agronegocios/'));
  assert.ok(src.includes('canalrural.com.br/feed/'));

  const m = src.match(/function Mt\(e\)\{[\s\S]*?"acoes":""\}/);
  assert.ok(m, 'Função Mt() de classificação deve existir no Worker');
  const Tt = (e) => String(e || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const Mt = new Function('Tt', `return ${m[0]}`)(Tt);

  assert.equal(Mt('Safra de milho e soja no Mato Grosso bate recorde segundo CONAB'), 'agro');
  assert.equal(Mt('Arroba do boi gordo sobe no indicador CEPEA com escala curta'), 'agro');
  assert.equal(Mt('Estoques de petróleo nos EUA caem forte segundo EIA e Brent dispara'), 'petroleo');
});

test('v1587 Mercado > Notícias: filtros Agro/Grãos e Commodities + fontes novas no rodapé', () => {
  const s04 = fs.readFileSync(path.join(ROOT, 'src/domains/core/04-analises-e-estudos.js'), 'utf8');
  assert.ok(s04.includes('["agro", "Agro / Grãos"]'));
  assert.ok(s04.includes('["commodities", "Commodities"]'));
  assert.ok(s04.includes('OilPrice'));
  assert.ok(s04.includes('Notícias Agrícolas'));
  assert.ok(s04.includes('G1 Agro'));
  assert.ok(s04.includes('Canal Rural'));

  const s02 = fs.readFileSync(path.join(ROOT, 'src/domains/layers/02-carteira-e-terminal.js'), 'utf8');
  assert.ok(s02.includes('["AGRO", "min"]'));
  assert.ok(s02.includes('val === "agro"'));
  assert.ok(s02.includes('val === "commodities"'));
});

test('v1587 Ficha de Commodities & Terminal CMDS: 8 sub-abas, Score Composto, Gráfico SVG, Biofuels, Sazonalidade, Agenda e Notícias Setoriais', () => {
  const ficha = fs.readFileSync(path.join(ROOT, 'src/market/commodities-ficha-v1555.js'), 'utf8');
  assert.ok(ficha.includes('function renderSazonalidadeCard'));
  assert.ok(ficha.includes('function renderNoticiasSetorCard'));
  assert.ok(ficha.includes('Notícias Preferenciais'));

  const term = fs.readFileSync(path.join(ROOT, 'src/terminal-pro-v1563.js'), 'utf8');
  assert.ok(term.includes('function renderCmdsScoreBar'));
  assert.ok(term.includes('function renderCmdsDualSvg'));
  assert.ok(term.includes('function renderCmdsNewsSetor'));
  assert.ok(term.includes("['BIOFUELS', '⛽ Biofuels & Defasagem']"));
  assert.ok(term.includes("['SAZONAL', '🌡️ Sazonal & Termômetro']"));
  assert.ok(term.includes("['AGENDA', '📅 Calendário & Notícias']"));
  assert.ok(term.includes('NASA EONET'));
});
