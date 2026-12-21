'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

function makeStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
  };
}

function loadCentral(ownerId = 'user-a', storage = makeStorage()) {
  const head = [];
  const doc = {
    head: { appendChild: (el) => head.push(el) },
    getElementById: () => null,
    querySelector: () => null,
    createElement: () => ({ id: '', textContent: '' }),
    addEventListener: () => {},
  };
  const sandbox = {
    window: null,
    globalThis: null,
    document: doc,
    localStorage: storage,
    SESS: { uid: ownerId },
    console, Date, Math, Number, String, Array, Object, Set, Map, RegExp, JSON, Error,
    encodeURIComponent,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.require = (mod) => require(path.resolve(ROOT, 'src/ai', mod));
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/intelligence/historico-conceitos.js'), 'utf8'), sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/ai/knowledge-engine.js'), 'utf8'), sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/ai/knowledge-central-ui.js'), 'utf8'), sandbox);
  return { KC: sandbox.DiarioKnowledgeCentralUI, storage, head, sandbox };
}

test('Fase C (1): navegação da Financial Academy registra Cérebro IA (brain) e roteia ESV=brain para Knowledge Central', () => {
  const nav = fs.readFileSync(path.join(ROOT, 'src/domains/layers/02-carteira-e-terminal.js'), 'utf8');
  assert.match(nav, /\["brain",\s*"Cérebro IA"/);
  assert.match(nav, /brain:\s*\["brain",\s*"pr"\]/);

  const hook = fs.readFileSync(path.join(ROOT, 'src/domains/core/18-carteira-e-exportacoes.js'), 'utf8');
  assert.match(hook, /DiarioKnowledgeCentralUI\?\.view\(\)/);
  assert.match(hook, /DiarioCerebroIA\?\.view\(\)/);

  const idx = fs.readFileSync(path.join(ROOT, 'src/index.html'), 'utf8');
  assert.match(idx, /knowledge-engine\.js/);
  assert.match(idx, /knowledge-central-ui\.js/);

  const sw = fs.readFileSync(path.join(ROOT, 'src/service-worker.js'), 'utf8');
  assert.match(sw, /"knowledge-engine\.js"/);
  assert.match(sw, /"knowledge-worker\.js"/);
  assert.match(sw, /"knowledge-central-ui\.js"/);
});

test('Fase C (2): todos os 9 painéis da Knowledge Central renderizam com zero dados fictícios quando vazia', () => {
  const { KC, head } = loadCentral('user-empty');
  assert.equal(KC.PANELS.length, 9);

  for (const p of KC.PANELS) {
    KC.setPanel(p.id);
    const html = KC.view();
    assert.match(html, /data-kc-root="1"/);
    assert.ok(html.includes(p.label), 'painel ausente: ' + p.id);
  }

  // Tema claro/escuro escopado em .kc-root, zero :root global, zero polling
  const css = head.map((x) => x.textContent).join('\n');
  assert.match(css, /\.kc-root\{/);
  assert.match(css, /html\[data-v427-tema="claro"\] \.kc-root/);
  assert.doesNotMatch(css, /:root\s*\{/);

  const src = fs.readFileSync(path.join(ROOT, 'src/ai/knowledge-central-ui.js'), 'utf8');
  const codeOnly = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(codeOnly, /setInterval/);
});

test('Fase C (3): processarObraLocal atualiza KPIs reais, monitor de 11 estágios, grafo e lacunas', () => {
  const { KC } = loadCentral('user-real');
  const doc = KC.processarObraLocal({
    id: 'obra-kc-1',
    titulo: 'Margem e Ciclos',
    autor: 'Benjamin Graham',
    categoria: 'Fundamentalista',
    texto: 'Capítulo 1 — Valor\n\nBenjamin Graham ensina que preço e valor intrínseco exigem margem de segurança quando os juros e o custo de capital sobem. RR = (alvo - entrada) / (entrada - stop).',
    paginas: [0],
  });
  assert.equal(doc.job.status, 'concluido');

  KC.setPanel('overview');
  const ov = KC.view();
  assert.match(ov, /Documentos<\/small><b>1<\/b>/);

  KC.setPanel('processing');
  const pr = KC.view();
  assert.match(pr, /11 estágios reais/);
  assert.match(pr, /Margem e Ciclos/);

  KC.setPanel('graph');
  const gr = KC.view();
  assert.match(gr, /<svg/);
  assert.match(gr, /Benjamin Graham/);

  KC.setPanel('gaps');
  const gp = KC.view();
  assert.match(gp, /sem cobertura/);
});

test('Fase C (4): recomendações e atividade das IAs são isoladas por conta (owner)', () => {
  const shared = makeStorage();
  const a = loadCentral('user-a', shared).KC;
  const b = loadCentral('user-b', shared).KC;

  const rec = a.addRecomendacao({ titulo: 'Security Analysis', prioridade: 'alta', justificativa: 'Lacuna em valuation' });
  assert.equal(a.listarRecomendacoes().length, 1);
  assert.equal(b.listarRecomendacoes().length, 0);

  a.decidirRecomendacao(rec.id, 'aprovada');
  assert.equal(a.listarRecomendacoes()[0].status, 'aprovada');

  a.registrarAtividade({ agente: 'graham', pergunta: 'Margem de segurança?', documentos: ['Margem e Ciclos'], conceitos: ['valuation'], resultado: 'ok' });
  assert.equal(a.listarAtividade().length, 1);
  assert.equal(b.listarAtividade().length, 0);

  a.setPanel('activity');
  assert.match(a.view(), /graham/);
  assert.match(a.view(), /Margem e Ciclos/);
});

test('Fase C (5): Recomendações e demais sub-painéis sempre exibem botão ← Visão Geral e refresh() ignora .v503-fantasma', () => {
  const { KC } = loadCentral('user-nav');

  KC.setPanel('overview');
  assert.doesNotMatch(KC.view(), /← Visão Geral/);

  KC.setPanel('recommendations');
  const recHtml = KC.view();
  assert.equal((recHtml.match(/data-kc-panel="overview">← Visão Geral</g) || []).length >= 2, true);

  KC.setPanel('gaps');
  assert.match(KC.view(), /data-kc-panel="overview">← Visão Geral</);

  const src = fs.readFileSync(path.join(ROOT, 'src/ai/knowledge-central-ui.js'), 'utf8');
  assert.match(src, /#app:not\(\.v503-fantasma\) \[data-kc-root\]/);
  assert.match(src, /data-dt397-view="brain"/);
});
