'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('v1563: terminal.html standalone publicado sem Supabase e sem menus do Diário', () => {
  const rc = JSON.parse(read('release.config.json'));
  assert.ok(Number.isInteger(rc.version) && rc.version >= 1563, `release.config.json version inválida: ${rc.version}`);
  assert.equal(rc.templates['terminal.html'], 'src/terminal.html');

  const html = read('terminal.html');
  assert.match(html, new RegExp(`terminal-pro-v1563\\.css\\?v=${rc.version}`));
  assert.match(html, new RegExp(`terminal-pro-v1563\\.js\\?v=${rc.version}`));
  assert.match(html, new RegExp(`estrategias-biblioteca\\.js\\?v=${rc.version}`));
  assert.match(html, new RegExp(`macro-global-v1315\\.js\\?v=${rc.version}`));
  assert.doesNotMatch(html, /supabase\.co/i);
  for (const fn of ['GIP', 'HS', 'LAUNCHPAD', 'WEI', 'CMDS', 'WCRS', 'WB', 'MAPA', 'COPOM', 'NEWS', 'ECO', 'PULSO', 'FICHA', 'BIBLIOTECA', 'REL', 'HIST', 'CEN', 'PESQ']) {
    assert.ok(html.includes(`data-fn="${fn}"`), `Tecla ${fn} ausente em terminal.html`);
  }
  const pub = JSON.parse(read('publication.manifest.json'));
  assert.ok(pub.entries.includes('terminal.html'), 'terminal.html precisa constar em publication.manifest.json');
});

test('v1563: motor terminal-pro-v1563.js tem divisórias arrastáveis, Mapa Mundial, HS e zero Supabase', () => {
  const js = read('src/terminal-pro-v1563.js');
  assert.doesNotMatch(js, /supabase\.co/i);
  assert.match(js, /attachSplitter/);
  assert.match(js, /diario:bbg:splits:v1563/);
  assert.match(js, /BroadcastChannel\('diario-terminal-v1563'\)/);
  // v1566: num(null) não vira 0; /v1/candles recebe ticker nativo sem .SA/^; ensureCotacoes carrega idx/cmd/fx/jur/cri
  assert.match(js, /if \(v === null \|\| v === undefined \|\| v === ''\) return null/);
  assert.match(js, /IBOV: \{ cf: 'IBOV'/);
  assert.match(js, /macro\?modo=cotacoes&aba=/);
  assert.match(js, /renderMapHtml/);
  assert.match(js, /paintGipCanvas/);
  assert.match(js, /paintHsCanvases/);
  assert.match(js, /paintCopomCanvas/);
  assert.match(js, /DiarioEstrategiasBiblioteca/);
});

test('v1563: launcher substitui 100% do modo antigo, embute no mobile e SW serve terminal.html', () => {
  const rc = JSON.parse(read('release.config.json'));
  const launcher = read('src/navigation/terminal-launcher-v1563.js');
  assert.match(launcher, /dt1563-term-clean/);
  assert.match(launcher, /dt1563-launcher/);
  assert.match(launcher, /dt1563-embed-frame/);
  assert.match(launcher, /terminal\.html/);

  const idx = read('index.html');
  assert.match(idx, new RegExp(`terminal-launcher-v1563\\.js\\?v=${rc.version}`));
  assert.match(idx, /frame-src 'self'/);

  const sw = read('sw.js');
  assert.match(sw, /path===["']terminal\.html["']/);
  assert.match(sw, /terminal-pro-v1563\.js\?v=/);

  const ficha = read('src/shared/ficha-ativo.js');
  assert.match(ficha, /DiarioTerminalPro\?\.abrir/);
  assert.match(ficha, /term-ficha/);

  const gr = read('src/shared/grafico-rapido-v1278.js');
  assert.match(gr, /DiarioTerminalPro\?\.abrir/);

  const bc = read('src/shared/barra-contexto.js');
  assert.match(bc, /DiarioTerminalPro\.abrir/);

  const bib = read('src/analysis/estrategias-biblioteca.js');
  assert.match(bib, /data-eb-term="1"/);
  assert.match(bib, /fn:'BIBLIOTECA'/);

  const pulso = read('src/navigation/mesa-tv-v1244.js');
  assert.match(pulso, /data-dt1563-open="PULSO"/);
  assert.match(pulso, /data-dt1563-open="MAPA"/);

  const nav = read('src/navigation/navegacao-simples.js');
  assert.match(nav, /fn:'COPOM'/);
});

test('v1563: 14 estratégias nativas da Biblioteca preservadas integralmente', () => {
  const api = require('../src/analysis/estrategias-biblioteca.js');
  const list = api.list();
  assert.equal(list.length, 14, 'Biblioteca deve manter exatamente as 14 estratégias nativas');
});

test('v1563: botões Relações, Biblioteca, Cenários e Pesquisa do Pulso abrem no novo Terminal Bloomberg', () => {
  const core17 = read('src/domains/core/17-fontes-e-balancos.js');
  assert.match(core17, /window\.DiarioTerminalPro\.abrir\(\{ fn: fnKey, cen: re\.dataset\.cen/);
  const js = read('src/terminal-pro-v1563.js');
  for (const fn of ["state.fn === 'REL'", "state.fn === 'HIST'", "state.fn === 'CEN'", "state.fn === 'PESQ'"]) {
    assert.ok(js.includes(fn), `View ${fn} ausente em terminal-pro-v1563.js`);
  }
});
