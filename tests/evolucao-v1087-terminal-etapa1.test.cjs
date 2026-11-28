const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('v1087 Etapa 1 (Anti-duplicação): não existe segundo Terminal paralelo nem resíduo da tentativa anterior', () => {
  assert.equal(fs.existsSync(path.join(ROOT, 'src/navigation/terminal-pro.js')), false);
  assert.equal(fs.existsSync(path.join(ROOT, 'terminal-pro.js')), false);
  const html = read('src/index.html');
  assert.doesNotMatch(html, /terminal-pro\.js/);
  assert.match(html, /terminal-inicio\.js\?v=__APP_VERSION__/);
  assert.match(html, /terminal-bbg\.js\?v=__APP_VERSION__/);
  const css = read('src/app-theme.css');
  assert.doesNotMatch(css, /\.tpro-root/);
});

test('v1087 Etapa 1: terminal-bbg.js compila, organiza as 9 categorias institucionais no próprio #bbg-keys e preserva WMAP + ações internas', () => {
  const src = read('terminal-bbg.js');
  assert.doesNotThrow(() => new vm.Script(src, { filename: 'terminal-bbg.js' }));
  // Zero inline handlers e zero emojis
  assert.doesNotMatch(src, /\bonclick\s*=/i);
  assert.doesNotMatch(src, /[\u{1F300}-\u{1FAFF}]/u);
  // As 9 categorias da Seção 7 dentro do próprio #bbg-keys
  for (const cat of ['MERCADOS', 'GRÁFICOS', 'MACRO', 'RESEARCH', 'INTELIGÊNCIA', 'NOTÍCIAS', 'WORKSPACES', 'FERRAMENTAS', 'SISTEMA']) {
    assert.match(src, new RegExp(`\\['${cat}'`), `categoria ausente: ${cat}`);
  }
  // Preservação obrigatória do Mapa Mundial (WMAP) como primeiro item de MACRO e de todos os comandos essenciais
  assert.match(src, /\['MACRO',\[\['WMAP','Mapa mundial interativo'\]/);
  for (const cmd of ['GLOBAL', 'WEI', 'MON', 'FX', 'FXC', 'CRYP', 'CMDTY', 'ADR', 'DIFUT', 'GC', 'TD', 'WIRP', 'CENB', 'ECFC', 'ECST', 'ECO', 'IMAP', 'EQS', 'PESQ', 'OMON', 'OV', 'IA', 'REL', 'CEN', 'TM', 'ALRT', 'AUTO', 'DQ', 'STAT', 'AUD', 'HELP']) {
    assert.match(src, new RegExp(`'${cmd}'`), `comando ausente nos menus: ${cmd}`);
  }
  // Suporte a modos e ações internas sem criar navegação duplicada
  assert.match(src, /@mode:GP/);
  assert.match(src, /@mode:WORKSPACES/);
  assert.match(src, /@action:@manage/);
  assert.match(src, /@action:@plan/);
});

test('v1087 Etapa 1: terminal-inicio.js compila, destaca WMAP e preserva busca, ações nativas e 3 modos', () => {
  const src = read('terminal-inicio.js');
  assert.doesNotThrow(() => new vm.Script(src, { filename: 'terminal-inicio.js' }));
  assert.match(src, /'WMAP'/);
  assert.match(src, /WMAP:'Mapa mundial interativo'/);
  assert.match(src, /GC:'Curvas de juros \(DI e Treasuries\)'/);
  // Preserva os 3 botões originais de .tf415-nav exigidos pelo controlador único
  assert.match(src, /\['HOME','Início'\],\['GP','Gráficos'\],\['WORKSPACES','Painéis'\]/);
});

test('v1087 Etapa 1: release.config.json na versão 1087 e arquivos críticos preservados', () => {
  const rel = JSON.parse(read('release.config.json'));
  assert.ok(rel.version >= 1087);
  for (const f of ['terminal-inicio.js', 'terminal-bbg.js', 'terminal-comandos.js', 'terminal-gp-v421.js']) {
    assert.ok(fs.existsSync(path.join(ROOT, f)), `arquivo crítico ausente: ${f}`);
  }
});
