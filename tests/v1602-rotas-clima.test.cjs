'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const RC = require(path.join(ROOT, 'src/market/rotas-clima-v1602.js'));

test('v1602: release.config.json integer version 1602, index.html wiring, and SW CORE precache', () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'release.config.json'), 'utf8'));
  assert.ok(cfg.version >= 1602);
  assert.equal(Number.isInteger(cfg.version), true);
  assert.equal(cfg.bundles['rotas-clima-v1602.js'], 'src/market/rotas-clima-v1602.js');

  const html = fs.readFileSync(path.join(ROOT, 'src/index.html'), 'utf8');
  assert.ok(html.includes('rotas-clima-v1602.js'));

  const sw = fs.readFileSync(path.join(ROOT, 'src/service-worker.js'), 'utf8');
  const m = sw.match(/const CORE=(\[[^\]]+\]);/);
  assert.ok(m, 'const CORE= must exist');
  const coreArr = JSON.parse(m[1]);
  assert.equal(new Set(coreArr).size, coreArr.length, 'No duplicates in SW CORE');
  for (const req of ['mapa-calor-v1599.js', 'motor-vivo-v1600.js', 'rotas-clima-v1602.js']) {
    assert.ok(coreArr.includes(req), `${req} must be in SW CORE`);
  }
  const srcs = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(x => x[1].split('?')[0]).filter(s => !/^https?:\/\//.test(s));
  const missing = srcs.filter(s => !coreArr.includes(s));
  assert.deepEqual(missing, []);
});

test('v1602: strategic ports, chokepoints, routes, and weather hubs populated', () => {
  assert.equal(RC.PORTOS_BR.length, 9);
  assert.equal(RC.PORTOS_GLOBAIS.length, 8);
  assert.equal(RC.ZONAS_TENSAO.length, 5);
  assert.equal(RC.ROTAS_MARITIMAS.length, 4);
  assert.equal(RC.PRACAS_CLIMA.length, 7);

  const tensionNames = RC.ZONAS_TENSAO.map(z => z.nome).join(' ');
  assert.match(tensionNames, /Ormuz/);
  assert.match(tensionNames, /Suez/);
  assert.match(tensionNames, /Panam/);
});

test('v1602: terminal-pro-v1563.js switches cleanly between WMAP Macro and Rotas/Clima', () => {
  const tp = fs.readFileSync(path.join(ROOT, 'src/terminal-pro-v1563.js'), 'utf8');
  assert.ok(tp.includes('data-mapa-switch="macro"'));
  assert.ok(tp.includes('data-mapa-switch="rotas"'));
  assert.ok(tp.includes('root.DiarioRotasClima.mount'));
  assert.ok(tp.includes('data-mapa-modo="rotas"'));
});

test('v1603: analistaModo switches Motor Vivo to classico when enabled', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/analysis/tecnico-ui.js'), 'utf8');
  assert.ok(src.includes("w.DiarioMotorVivo?.setModo?.('classico');s.chartHidden=false;"));
});
