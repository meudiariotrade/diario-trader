'use strict';
/* v1509 — Fase do ciclo econômico no app: Áurea, Máquina do Tempo e margem bruta no Research. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const C = require('../src/intelligence/ciclo-economico.js');
globalThis.DiarioCicloEconomico = C;
const M = require('../src/intelligence/historico-motor.js');
const raiz = path.join(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');

const setor = (id, nome, excesso, bate, meses = 60) => ({ id, nome, meses, media: 1, mediana: 1, excesso, bate_indice_pct: bate, amostra_pequena: meses < 24 });
function dadosFake() {
  const historico = [];
  const fases = ['contracao', 'recuperacao', 'expansao', 'desaceleracao'];
  let ym = '2018-01';
  for (let i = 0; i < 96; i++) {
    historico.push([ym, fases[Math.floor(i / 12) % 4], 0, 0]);
    const [a, m] = ym.split('-').map(Number); ym = m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`;
  }
  const por_fase = {
    recuperacao: { indice: { meses: 80, media: 1.2 }, setores: [setor('XLY', 'Consumo não essencial', 0.6, 62), setor('XLK', 'Tecnologia', 0.4, 58), setor('XLRE', 'Imobiliário', 0.3, 55), setor('XLF', 'Financeiro', 0.2, 40), setor('XLP', 'Consumo básico', -0.5, 35), setor('XLE', 'Energia', 0.9, 70, 8)] },
    expansao: { indice: { meses: 120, media: 1 }, setores: [] }, desaceleracao: { indice: null, setores: [] }, contracao: { indice: null, setores: [] },
  };
  return {
    versao: 1509,
    metodo: { resumo: 'método' },
    eua: {
      inicio: '2018-01', historico,
      atual: { mes: '2026-10', fase: 'recuperacao', nome: 'Recuperação', regra: 'abaixo da tendência e subindo', nivel: -0.2, direcao: 0.02, meses_na_fase: 4, componentes_usados: 4, componentes_total: 4 },
      antecedentes: { mes: '2026-10', nivel: 0.1, direcao: 0.05, leitura: 'subindo' },
      visao: [{ id: 'inflacao', nome: 'Inflação (CPI 12 meses)', mes: '2026-10', valor: 2.9, unidade: '%', ha_12_meses: 3.1 }],
      setores: { fonte: 'Yahoo', indice: 'S&P 500 (SPY)', atraso_meses: 2, por_fase, periodo: { de: '1999-01', ate: '2026-11' } },
    },
    brasil: { atual: { mes: '2026-09', fase: 'desaceleracao', meses_na_fase: 7 }, historico: [], antecedentes: { leitura: 'caindo' }, visao: [] },
  };
}

test('fase na data usa 2 meses de atraso e nunca o futuro', () => {
  const d = dadosFake();
  const f = C.faseNaData(d, 'eua', '2019-03-15');
  assert.equal(f.mes, '2019-01');
  assert.equal(f.fase, 'recuperacao');
  assert.equal(C.faseNaData(d, 'eua', '2018-02-01'), null, 'antes do início não tem fase');
  assert.equal(C.faseNaData(d, 'eua', '2035-01-01'), null, 'longe do último mês não inventa fase');
  assert.equal(C.distancia('expansao', 'contracao'), 2);
  assert.equal(C.distancia('recuperacao', 'contracao'), 1);
});

test('detecta perguntas de economia, setores e ações e escolhe o mercado', () => {
  assert.deepEqual(C.detectar('O que a economia está fazendo?'), { tipo: 'economia', mercados: ['brasil', 'eua'] });
  assert.deepEqual(C.detectar('Como está a economia americana?'), { tipo: 'economia', mercados: ['eua'] });
  assert.equal(C.detectar('Que setores vão bem agora no Brasil?').tipo, 'setores');
  assert.deepEqual(C.detectar('Que setores vão bem agora no Brasil?').mercados, ['brasil']);
  assert.equal(C.detectar('Quais ações combinam com a fase do ciclo?').tipo, 'acoes');
  assert.equal(C.detectar('PETR4 combina com a fase do ciclo?'), null, 'ticker citado fica com outras pontes');
  assert.equal(C.detectar('qual o stop da minha operação?'), null);
  assert.equal(C.detectar('o que a economia está fazendo', { dadosPrivados: true }), null);
});

test('setores da fase: só amostra mínima, bate o índice com frequência, no máximo 3', () => {
  const s = C.setoresDaFase(dadosFake(), 'eua', 'recuperacao');
  assert.deepEqual(s.fortes.map((x) => x.id), ['XLY', 'XLK', 'XLRE']);
  assert.ok(!s.todos.some((x) => x.id === 'XLE'), 'XLE com 8 meses fica de fora');
  assert.deepEqual(s.fracos.map((x) => x.id), ['XLP']);
  const r = C.respostaSetores(dadosFake(), ['eua']);
  assert.match(r.resumo, /Consumo não essencial, Tecnologia, Imobiliário/);
  assert.match(r.contraponto, /frequência histórica, não promessa/);
});

test('ações da fase: setores mapeados e as 7 métricas, sem inventar dado', () => {
  const uni = { empresas: [] };
  const add = (ticker, setor, x) => uni.empresas.push({ ticker, mercado: 'US', setor, ...x });
  add('AAA', 'Retail Trade', { roe: 30, roic: 25, margem_liquida: 15, margem_bruta: 45, crescimento_receita: 12, pl: 18, market_cap_usd: 2e11 });
  add('BBB', 'Technology Services', { roe: 10, roic: 8, margem_liquida: 5, margem_bruta: 30, crescimento_receita: 3, pl: 40, market_cap_usd: 5e10 });
  add('CCC', 'Finance', { roe: 40, roic: 30, margem_liquida: 30, margem_bruta: 60, crescimento_receita: 20, pl: 10 });
  add('DDD', 'Consumer Services', { roe: 20 });
  for (let i = 0; i < 6; i++) add('Z' + i, 'Utilities', { roe: i * 3, roic: i * 2, margem_liquida: i, margem_bruta: 10 + i, crescimento_receita: i, pl: 15 + i });
  const r = C.acoesDaFase(dadosFake(), 'eua', uni);
  assert.deepEqual(r.acoes.map((a) => a.ticker), ['AAA', 'BBB'], 'Finance não é setor forte; DDD tem só 1 métrica');
  assert.equal(r.acoes[0].margem_bruta, 45);
  assert.equal(r.acoes[0].valor_mercado, 2e11);
  assert.deepEqual(r.sem_mapa, ['Imobiliário']);
  const resp = C.respostaAcoes(dadosFake(), ['eua'], uni);
  assert.match(resp.explicacao.join('\n'), /AAA \(Consumo não essencial\).*margem bruta 45,0%.*ROE 30,0%/);
  assert.deepEqual(resp.tickers, ['AAA', 'BBB']);
});

test('resposta de economia traz fase, antecedentes, visão e limites', () => {
  const r = C.respostaEconomia(dadosFake(), ['brasil', 'eua']);
  assert.equal(r.resumo, 'Brasil em Desaceleração e EUA em Recuperação.');
  assert.match(r.explicacao.join('\n'), /EUA: Recuperação \(abaixo da tendência e subindo\), dados até out\/2026, há 4 meses/);
  assert.match(r.explicacao.join('\n'), /Inflação \(CPI 12 meses\): 2,90% em out\/2026 \(há 12 meses: 3,10%\)/);
  assert.ok(r.o_que_observar.some((x) => /Brasil: os antecedentes estão caindo|EUA: os antecedentes já estão subindo/.test(x)) || r.o_que_observar.length);
  assert.ok(r.fontes.some((f) => /FRED/.test(f)));
});

test('Máquina do Tempo compara a fase do ciclo de hoje com a da época', () => {
  const d = dadosFake();
  const macro = { ciclo: d };
  const hoje = M.macroNaData(macro, '2025-06-10');
  const epoca = M.macroNaData(macro, '2019-03-15');
  assert.equal(hoje.cicloEua.valor, 'desaceleracao');
  assert.equal(epoca.cicloEua.valor, 'recuperacao');
  const r = M.compararCenarios(null, null, { macro: { hoje, epoca } });
  const dim = r.dimensoes.find((x) => x.nome === 'Fase do ciclo econômico nos EUA');
  assert.equal(dim.status, 'diferente');
  assert.equal(dim.hoje, 'Desaceleração');
  assert.ok(r.importantes.some((x) => /hoje Desaceleração, na época Recuperação/.test(x)), 'fases opostas são diferença importante');
  assert.equal(dim.epoca, 'Recuperação');
  assert.ok(r.dimensoes.some((x) => x.nome === 'Fase do ciclo econômico no Brasil' && x.status === 'sem_dado'));
  assert.equal(M.macroNaData(null, '2025-01-01'), null);
});

test('app carrega o módulo, cacheia no aparelho e o Research ganha margem bruta', () => {
  assert.match(ler('src/index.html'), /src\/intelligence\/ciclo-economico\.js\?v=__APP_VERSION__/);
  assert.match(ler('src/service-worker.js'), /"src\/intelligence\/ciclo-economico\.js"/);
  const mod = ler('src/intelligence/ciclo-economico.js');
  assert.doesNotMatch(mod, /supabase\.co|createClient|setInterval/);
  assert.match(mod, /dados-publicos\/ciclo-economico\.json/);
  const scr = ler('scripts/screeners-publicos-v897.cjs');
  assert.equal((scr.match(/'gross_margin_ttm'/g) || []).length, 4);
  assert.match(ler('src/shared/aurea-investigacao-v1407.js'), /margem_bruta: num\(scr\?\.margem_bruta/);
  assert.match(ler('src/intelligence/historico-dados.js'), /DiarioCicloEconomico\?\.carregar/);
});
