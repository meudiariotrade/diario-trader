'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const KB = require(path.join(ROOT, 'src/ai/knowledge-engine.js'));
const KR = require(path.join(ROOT, 'src/ai/knowledge-router.js'));
const KD = require(path.join(ROOT, 'src/ai/knowledge-discovery.js'));
const KE = require(path.join(ROOT, 'src/ai/knowledge-evolution.js'));

function makeStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

const DOC_FUND = KB.processDocument({
  id: 'd-fund',
  titulo: 'Investidor Inteligente',
  autor: 'Benjamin Graham',
  categoria: 'Fundamentalista',
  texto: 'Capítulo 1 — Valor\n\nBenjamin Graham define valuation e margem de segurança como pilares essenciais quando o custo de capital sobe.',
  paginas: [0],
});

const DOC_TECH = KB.processDocument({
  id: 'd-tech',
  titulo: 'Ação do Preço',
  autor: 'Jesse Livermore',
  categoria: 'Analise_Tecnica',
  texto: 'Capítulo 1 — Tendência\n\nRompimento de pivô com volume acima da média confirma tendência de alta e exige stop estrutural.',
  paginas: [0],
});

const DOC_RESTRICTED = {
  ...KB.processDocument({
    id: 'd-priv',
    titulo: 'Nota Confidencial',
    autor: 'Usuário',
    categoria: 'Fundamentalista',
    texto: 'Valuation privado sobre estratégia proprietária com margem de segurança.',
  }),
  privacidade: 'restrito',
};

const DOC_FUND_ALT = KB.processDocument({
  id: 'd-fund-2',
  titulo: 'Ciclos e Risco',
  autor: 'Howard Marks',
  categoria: 'Fundamentalista',
  texto: 'Howard Marks analisa valuation e margem de segurança sob a ótica de ciclos de crédito e aversão ao risco.',
  paginas: [0],
});

test('Fase D (1): AI Knowledge Router respeita permissões de categoria e bloqueia documento restrito sem opt-in', () => {
  const resGraham = KR.routeQuery('graham', 'Como aplicar margem de segurança no valuation?', {
    docs: [DOC_FUND, DOC_TECH, DOC_RESTRICTED],
    registrarLog: false,
  });
  assert.ok(resGraham.trechos.length >= 1);
  assert.ok(resGraham.trechos.every((t) => t.categoria !== 'Analise_Tecnica'));
  assert.ok(resGraham.trechos.every((t) => t.obra !== 'Nota Confidencial'));
  assert.match(resGraham.blocoPrompt, /DADOS NÃO CONFIÁVEIS/i);

  const resPriv = KR.routeQuery('graham', 'margem de segurança privada', {
    docs: [DOC_RESTRICTED],
    autorizadoPrivado: true,
    registrarLog: false,
  });
  assert.equal(resPriv.trechos.length, 1);
  assert.equal(resPriv.trechos[0].obra, 'Nota Confidencial');
});

test('Fase D (2): renderConhecimentoUtilizado exibe fontes reais ou declara 0 fontes sem inventar', () => {
  const ok = KR.routeQuery('livermore', 'rompimento de pivô com volume', { docs: [DOC_TECH], registrarLog: false });
  const htmlOk = KR.renderConhecimentoUtilizado(ok);
  assert.match(htmlOk, /VER CONHECIMENTO UTILIZADO \(1 trecho\)/);
  assert.match(htmlOk, /Ação do Preço/);

  const vazio = KR.routeQuery('livermore', 'criptografia quântica espacial', { docs: [], registrarLog: false });
  const htmlVazio = KR.renderConhecimentoUtilizado(vazio);
  assert.match(htmlVazio, /0 fontes da biblioteca/);
});

test('Fase E (3): Knowledge Discovery detecta lacunas reais e gera recomendações canônicas sem inventar URLs', () => {
  const rel = KD.analisarLacunas(
    [DOC_FUND],
    [
      { agente: 'opcoes', pergunta: 'como calcular vega e theta', resultado: 'lacuna' },
      { agente: 'opcoes', pergunta: 'como calcular vega e theta', resultado: 'lacuna' },
    ]
  );
  assert.ok(rel.lacunasDisciplina.some((l) => l.categoria === 'Opcoes' && l.tipo === 'sem_cobertura'));
  assert.equal(rel.lacunasPerguntas[0].vezes, 2);
  assert.equal(rel.lacunasPerguntas[0].prioridade, 'alta');

  const hull = rel.recomendacoes.find((r) => /Options, Futures/i.test(r.titulo));
  assert.ok(hull);
  assert.equal(hull.url, ''); // não inventa URL
  assert.equal(hull.requerAprovacao, true);

  const bcb = rel.recomendacoes.find((r) => /Copom/i.test(r.titulo));
  assert.ok(bcb && bcb.url.startsWith('https://www.bcb.gov.br/'));
});

test('Fase F (4): Knowledge Evolution bloqueia auto-promoção de resposta de IA, detecta conflitos e calcula analytics reais', () => {
  const blocked = KE.registrarVersao({ id: 'ia-1', titulo: 'Saída IA', origem: 'resposta_ia' });
  assert.equal(blocked.ok, false);

  const conflitos = KE.detectarConflitos([DOC_FUND, DOC_FUND_ALT]);
  assert.ok(conflitos.length >= 1);
  assert.ok(conflitos[0].fontes.length >= 2);

  const analytics = KE.gerarAnalytics({
    docs: [DOC_FUND, DOC_TECH],
    atividade: [
      { agente: 'graham', resultado: 'ok' },
      { agente: 'opcoes', resultado: 'lacuna' },
      { agente: 'opcoes', resultado: 'lacuna' },
    ],
    porFonte: [{ titulo: 'Investidor Inteligente', n: 5, taxa: 0.8 }],
  });
  assert.equal(analytics.totalDocumentos, 2);
  assert.equal(analytics.totalConsultas, 3);
  assert.equal(analytics.agentesComMaisLacunas[0].nome, 'opcoes');
  assert.equal(analytics.agentesComMaisLacunas[0].total, 2);
});

test('Fase G (5): fachada unificada DiarioKnowledgeBrain reúne engine, router, discovery, evolution e central', () => {
  const storage = makeStorage();
  const sandbox = {
    window: null, globalThis: null, localStorage: storage, SESS: { uid: 'u1' },
    document: { head: { appendChild() {} }, getElementById: () => null, querySelector: () => null, createElement: () => ({ id: '', textContent: '' }), addEventListener() {} },
    console, Date, Math, Number, String, Array, Object, Set, Map, RegExp, JSON, Error, encodeURIComponent,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  for (const f of [
    'src/intelligence/historico-conceitos.js',
    'src/ai/knowledge-engine.js',
    'src/ai/knowledge-router.js',
    'src/ai/knowledge-discovery.js',
    'src/ai/knowledge-evolution.js',
    'src/ai/knowledge-central-ui.js',
  ]) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sandbox);
  }
  const B = sandbox.DiarioKnowledgeBrain;
  assert.ok(B && B.engine && B.router && B.discovery && B.evolution && B.central);
  const v = B.evolution.registrarVersao(DOC_FUND, 'teste_fase_g');
  assert.equal(v.ok, true);
  assert.equal(B.evolution.reverterVersao(v.versao.vid).ok, true);
});
