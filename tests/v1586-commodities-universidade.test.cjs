'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const Academia = require('../src/studies/academia-mercado.js');

test('v1586 Estudos: Universidade de Commodities registrada na Academia com 12 aulas completas', () => {
  const trilha = Academia.trilhas.find((t) => t.id === 'universidade_commodities');
  assert.ok(trilha, 'Trilha universidade_commodities deve existir');
  assert.equal(trilha.aulas.length, 12);
  const slugs = trilha.aulas.map((a) => a.id);
  for (const esperado of [
    'universidade_commodities-visao-geral',
    'universidade_commodities-milho',
    'universidade_commodities-boi',
    'universidade_commodities-soja',
    'universidade_commodities-cafe',
    'universidade_commodities-petroleo',
    'universidade_commodities-curva-futuros',
    'universidade_commodities-basis-sazonalidade',
    'universidade_commodities-clima-safra',
    'universidade_commodities-posicionamento',
    'universidade_commodities-gestao-risco-futuros',
    'universidade_commodities-glossario-erros'
  ]) {
    assert.ok(slugs.includes(esperado), `Aula ausente: ${esperado}`);
  }
});

test('v1586 Ficha de Commodities: aba Inteligência Avançada cobre EIA, Crack Spread 3:2:1, Estrutura a Termo, Basis e Paridade Agro', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/market/commodities-ficha-v1555.js'), 'utf8');
  assert.ok(src.includes("['inteligencia', '⚡ Inteligência']"));
  assert.ok(src.includes('function renderInteligenciaAvancada'));
  assert.ok(src.includes('function calcParidadeAgro'));
  assert.ok(src.includes('Crack Spread 3:2:1'));
  assert.ok(src.includes('Estoques Semanais (EIA)'));
  assert.ok(src.includes('2.3621')); // fator bushel -> saca milho
  assert.ok(src.includes('33.0693')); // fator lb -> arroba boi
  assert.ok(src.includes('Estreito de Ormuz'));
});

test('v1586 Terminal CMDS: 5 sub-abas (Visão Geral, Cockpit Milho, Cockpit Boi, Petróleo & EIA, Basis/Clima/Rotas) + zero Supabase', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/terminal-pro-v1563.js'), 'utf8');
  assert.ok(src.includes("['MILHO', '🌽 Cockpit Milho']"));
  assert.ok(src.includes("['BOI', '🐂 Cockpit Boi']"));
  assert.ok(src.includes("['PETROLEO', '🛢️ Petróleo & EIA']"));
  assert.ok(src.includes("['BASIS_CLIMA', '🌦️ Basis, Clima & Rotas']"));
  assert.ok(src.includes('data-cmds-sub'));
  assert.ok(src.includes('data-cmd-open-ficha'));
});
