// v1658 — Fase 2 da Academia: rede de proteção do conteúdo de Estudos (livros, cartões, simulados, CNPI-T,
// Academia de Mercado, Economia do zero). As impressões digitais (sha256) travam conteúdo E ordem: o progresso
// salvo (S.ax.estFc, estSim, S.cnpi.r, diario-academia-v1140) aponta para estes ids e posições.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const vm = require('node:vm');
const F = require('./helpers/estudos-fonte-v1658.cjs');
const sha = (l) => crypto.createHash('sha256').update(l.join('\n')).digest('hex');
const carrega = (arquivo) => { const c = {}; c.window = c; vm.createContext(c); vm.runInContext(F.ler(arquivo), c); return c; };
const LIVROS = ['BIB_HULL', 'BIB_CNPI', 'BIB_MC', 'BIB_RF', 'BIB_CFP', 'BIB_AR'];

test('Biblioteca: 6 livros, 136 capítulos e 473 cartões com os mesmos ids e textos', () => {
  const E = carrega('estudos.js').EST_DATA;
  assert.deepEqual(LIVROS.map((k) => E[k].id + ':' + E[k].caps.length), ['hull:37', 'cg:8', 'mc:16', 'rf:20', 'cfp:22', 'ar:33']);
  const caps = LIVROS.flatMap((k) => E[k].caps.map((x) => E[k].id + '/' + x.id));
  assert.equal(new Set(caps).size, 136);
  assert.equal(sha(caps), '03fdf4ac96b3cb53c257c2b6d5c2ca1d3d136f9f9f67b48912470af7404ddcb1');
  const cartoes = LIVROS.flatMap((k) => E[k].caps.flatMap((x) => (x.c || []).map((c, i) => E[k].id + '/' + x.id + '/' + i + '/' + JSON.stringify(c))));
  assert.equal(cartoes.length, 473);
  assert.equal(sha(cartoes), 'a4773caf42cabcf655dc1ed80898778bf45a89adbd9ad032d87d389e9814cce9');
});

test('Simulados e estratégias: 300 + 78 + 45 questões e 28 estratégias, mesmas posições', () => {
  const E = carrega('estudos.js').EST_DATA;
  assert.deepEqual([E.SIMQ.length, E.MCQ.length, E.HULLQ.length, E.ESTR.length], [300, 78, 45, 28]);
  assert.equal(sha([...E.SIMQ, ...E.MCQ, ...E.HULLQ].map((x) => JSON.stringify(x))), 'b707cc52e9ac7fc8e68b819ce6a7973fa540920823aad89120fdd6b5ded60034');
});

test('CNPI-T: 182 questões (120 técnicas + 62 básicas) com ids únicos e estáveis', () => {
  const B = carrega('cnpi.js').CN_BANCO_DATA, ids = [...B.ct, ...B.cb].map((x) => x.id);
  assert.deepEqual([B.ct.length, B.cb.length, new Set(ids).size], [120, 62, 182]);
  assert.equal(sha(ids), 'ddcbcaf24b34e0f55af231ec25f666134113822e980f16a669e4e012a3991aa5');
  assert.ok([...B.ct, ...B.cb].every((q) => q.q && Array.isArray(q.o) && Number.isInteger(q.c) && q.o[q.c] != null));
});

test('Academia de Mercado: 20 trilhas, 182 aulas, 57 ids originais preservados', () => {
  const ctx = carrega('src/studies/academia-mercado.js'), A = ctx.DiarioAcademiaMercado;
  assert.equal(A.trilhas.length,20);
  assert.equal(A.aulas.length,182);
  /* v1689: 45 capítulos novos entraram no fim das trilhas; sem eles, a ordem antiga continua igual */
  const novos = new Set('mercado-formacao mercado-indice mercado-dolar mercado-di mercado-hedge mercado-pregao risco-sequencias risco-carteira risco-plano fundamentos-caixa fundamentos-giro fundamentos-qualidade fundamentos-caso investimentos-juros investimentos-tesouro investimentos-credito investimentos-plano opcoes-payoff opcoes-premio opcoes-modelo opcoes-coberta opcoes-volatilidade opcoes-protecao opcoes-rolagem opcoes-b3 quant-retornos quant-inferencia quant-custos quant-vieses quant-sistemas quant-monte-carlo wyckoff-mercado wyckoff-volume wyckoff-reacumulacao wyckoff-redistribuicao wyckoff-causa-efeito wyckoff-plano price_action-sinal price_action-tendencias price_action-contagem price_action-lateral price_action-canais price_action-reversoes price_action-intradia price_action-plano'.split(' '));
  assert.equal(sha(A.aulas.filter((a) => !novos.has(a.id)).slice(0, 57).map((a) => a.id)), '74c1b53b382bcaa8d37c33bc5251752ce36d0cab966c9f8a4ec25ea4cfb46896');
});

test('Economia do zero: 13 temas e 6 módulos, na mesma ordem', () => {
  const C = carrega('src/studies/central-conteudo-economia.js').CentralEcoConteudo;
  assert.equal(C.modulos.length, 6);
  assert.deepEqual(C.temas.map((t) => t.id).join(','), 'micro-macro,oferta-demanda,inflacao,pib-emprego,selic,cambio,copom-fed,pol-monetaria-fiscal,indicadores,divida-fiscal,treasuries-emergentes,ciclos-recessao,economia-mercado');
});

test('Revisão dos cartões dos livros (Leitner 0-1-3-7-15-30-60) e das questões CNPI continua igual', () => {
  const src17 = F.ler('src/domains/core/17-fontes-e-balancos.js'), src09 = F.ler('src/domains/core/09-operacoes-e-estudos.js');
  assert.match(src17, /\[0,\s*1,\s*3,\s*7,\s*15,\s*30,\s*60\]/, 'caixas dos cartões dos livros');
  assert.match(src17, /EST_REV = \[1, 7, 30\]/, 'revisões D+1, D+7, D+30');
  const ctx = { S: {}, diasMais: F.diasMais, loc: () => '2026-12-21T10:00:00' }; vm.createContext(ctx);
  vm.runInContext(F.declaracoes('src/domains/core/09-operacoes-e-estudos.js', ['CN', 'cnRegistra']), ctx);
  assert.match(src09, /CN_BOX = \[0, 1, 3, 7, 21, 45\]/, 'caixas das questões CNPI');
  vm.runInContext('cnRegistra({id:"c0"},true);cnRegistra({id:"c0"},true);cnRegistra({id:"c1"},false)', ctx);
  assert.equal(ctx.S.cnpi.r.c0.box, 2);
  assert.equal(ctx.S.cnpi.r.c0.next, '2026-12-24');
  assert.equal(ctx.S.cnpi.r.c1.ult, 0);
});
