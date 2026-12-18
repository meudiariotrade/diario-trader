import test from 'node:test';
import assert from 'node:assert/strict';

import {
  analisarMudancaEconomica,
  agruparEventosRelacionados,
  classificarPapelEvento,
} from '../cloudflare/diario-noticias/schwartz-motor-v1411.mjs';
import {
  numerosPermitidos,
  resumirSerieHistorica,
} from '../cloudflare/diario-noticias/dado-saiu-v1316.mjs';
import {
  cortarFrase,
  dividirFrasesSeguras,
  limparTexto,
  normalizarLeitura,
} from '../cloudflare/diario-screeners/conselho-macro-v1316.mjs';

const EM_JP_NOV26 = '2026-12-18T23:30:00Z';

const CASOS_JP = [
  {
    id: 'jp-cpi-1',
    p: 'JP',
    t: 'CPI ex Fresh Food',
    orig: 'CPI ex Fresh Food',
    em: EM_JP_NOV26,
    per: 'Nov',
    atual: 103.7,
    ant: 102.9,
    proj: null,
    un: '',
    escala: '',
  },
  {
    id: 'jp-cpi-2',
    p: 'JP',
    t: 'CPI Index',
    orig: 'CPI Index',
    em: EM_JP_NOV26,
    per: 'Nov',
    atual: 103.6,
    ant: 103.1,
    proj: null,
    un: '',
    escala: '',
  },
  {
    id: 'jp-cpi-3',
    p: 'JP',
    t: 'CPI ex All Food and Energy MoM',
    orig: 'CPI ex All Food and Energy MoM',
    em: EM_JP_NOV26,
    per: 'Nov',
    atual: 0.0,
    ant: 0.68,
    proj: null,
    un: '%',
    escala: '',
  },
  {
    id: 'jp-cpi-4',
    p: 'JP',
    t: 'CPI ex All Food and Energy YoY',
    orig: 'CPI ex All Food and Energy YoY',
    em: EM_JP_NOV26,
    per: 'Nov',
    atual: 2.18,
    ant: 2.18,
    proj: null,
    un: '%',
    escala: '',
  },
];

test('REG-01 (P-03 + P-02): JP CPI ex Fresh Food (103,7 vs 102,9) classifica como nivel_indice e libera +0,78%', () => {
  const ev = CASOS_JP[0];
  const mud = analisarMudancaEconomica(ev, [], null);
  assert.equal(mud.tipo_metrica, 'nivel_indice');
  assert.equal(mud.mudanca_efetiva.direcao, 'alta_nivel_indice');
  assert.notEqual(mud.mudanca_efetiva.direcao, 'aceleracao_inflacionaria');
  assert.equal(mud.variacao_pct_sobre_anterior, 0.78);
  assert.match(mud.implicacao_monetaria, /não comprova aceleração inflacionária persistente/i);

  const nums = numerosPermitidos({ ...ev, mudanca: mud });
  assert.ok(nums.includes(0.78), '0.78 deve estar em numerosPermitidos');
  assert.ok(nums.includes(0.8), '0.8 deve estar em numerosPermitidos');
  assert.ok(nums.includes(2), 'meta de 2% do BOJ deve estar em numerosPermitidos');

  const frase = 'O índice CPI ex Fresh Food subiu de 102,9 para 103,7 (+0,78%), mantendo atenção frente à meta de 2% do BOJ.';
  assert.equal(limparTexto(frase, nums), frase);
});

test('REG-02 (P-03 + P-05): JP CPI Index geral (103,6 vs 103,1) e agrupamento simultâneo dos 4 CPIs japoneses', () => {
  const ev = CASOS_JP[1];
  const mud = analisarMudancaEconomica(ev, [], null);
  assert.equal(mud.tipo_metrica, 'nivel_indice');
  assert.equal(mud.mudanca_efetiva.direcao, 'alta_nivel_indice');
  assert.equal(mud.variacao_pct_sobre_anterior, 0.48);

  for (const c of CASOS_JP) {
    const papel = classificarPapelEvento(c);
    assert.equal(papel.familia, 'JP:cpi_bloco_inflacao', `Evento ${c.orig} deve pertencer a JP:cpi_bloco_inflacao`);
  }

  const grupos = agruparEventosRelacionados(CASOS_JP);
  assert.equal(grupos.length, 1, 'Os 4 CPIs japoneses no mesmo horário devem virar 1 lote consolidado');
  assert.equal(grupos[0].consolidado, true);
  assert.equal(grupos[0].principal.id, 'jp-cpi-2');
  assert.equal(grupos[0].associados.length, 3);
});

test('REG-03 (P-03 + P-02): JP CPI Core-Core mensal (0,00% vs 0,68%, -0,68 p.p.) distingue estabilidade mensal e preserva p.p.', () => {
  const ev = CASOS_JP[2];
  const mud = analisarMudancaEconomica(ev, [], null);
  assert.equal(mud.tipo_metrica, 'taxa_mensal');
  assert.equal(mud.mudanca_efetiva.direcao, 'estabilidade_mensal_apos_alta');
  assert.notEqual(mud.mudanca_efetiva.direcao, 'desaceleracao_inflacionaria');
  assert.match(mud.implicacao_monetaria, /não configura deflação nem comprova desaceleração inflacionária estrutural/i);

  const nums = numerosPermitidos({ ...ev, mudanca: mud });
  assert.ok(nums.includes(0.68), '0.68 deve estar em numerosPermitidos');

  const texto = 'O núcleo mensal ficou em 0,00% vs. 0,68% no mês anterior, queda de -0,68 p.p. na margem. Isso não comprova tendência estrutural.';
  const partes = dividirFrasesSeguras(texto);
  assert.equal(partes.length, 2, 'dividirFrasesSeguras não deve quebrar em vs. nem p.p.');
  assert.equal(limparTexto(texto, nums), texto);
});

test('REG-04 (P-03 + P-02): JP CPI Core-Core anual (2,18% vs 2,18%) mantém referência à meta de 2% do BOJ', () => {
  const ev = CASOS_JP[3];
  const mud = analisarMudancaEconomica(ev, [], null);
  assert.equal(mud.tipo_metrica, 'taxa_anual');
  assert.equal(mud.mudanca_efetiva.direcao, 'manutencao');
  assert.match(mud.implicacao_monetaria, /meta oficial do banco central/i);

  const nums = numerosPermitidos({ ...ev, mudanca: mud });
  const frase = 'O núcleo anual permaneceu em 2,18%, ainda acima da meta oficial de 2% do BOJ.';
  assert.equal(limparTexto(frase, nums), frase);
});

test('REG-05 (P-01): cortarFrase e normalizarLeitura não truncam no meio de palavras', () => {
  const longo = 'O núcleo anual permaneceu estável em 2,18% no Japão, sem surpresa por ausência de consenso publicado. '
    + 'A leitura reforça que os preços subjacentes seguem acima da meta oficial de 2% do BOJ, o que impede concluir normalização imediata da inflação. '
    + 'Ainda assim, a estabilidade mensal de 0,00% após alta de 0,68% exige acompanhamento dos próximos meses e da reação do câmbio e dos juros soberanos antes de cravar tendência persistente de aceleração.';

  const cortado = cortarFrase(longo, 260);
  assert.ok(cortado.length <= 260);
  assert.match(cortado, /[.!?]$/, 'Deve terminar em pontuação final');
  assert.ok(!cortado.endsWith('próxim') && !cortado.endsWith('acelera'), 'Não deve cortar no meio de palavra');

  const nums = [2.18, 2, 0, 0.68];
  const norm = normalizarLeitura({
    texto: longo,
    interpretacao: longo,
    conclusao: longo,
    estrutura_4: { fato: longo, interpretacao: longo, reacao_mercado: '', conclusao: longo },
    confirma: 'USD/JPY em queda sustentada no fechamento.',
    invalida: 'USD/JPY revertendo acima da abertura.',
  }, nums, true, null);

  assert.ok(norm, 'normalizarLeitura deve aprovar leitura válida');
  assert.match(norm.conclusao, /[.!?]$/);
  assert.match(norm.estrutura_4.conclusao, /[.!?]$/);
});

test('REG-06 (P-04): resumirSerieHistorica empacota histórico recente e libera números em numerosPermitidos', () => {
  const hist = [
    { em: '2026-06-18', per: 'May', atual: 2.05 },
    { em: '2026-07-18', per: 'Jun', atual: 2.10 },
    { em: '2026-08-18', per: 'Jul', atual: 2.12 },
    { em: '2026-09-18', per: 'Aug', atual: 2.15 },
    { em: '2026-10-18', per: 'Sep', atual: 2.16 },
    { em: '2026-11-18', per: 'Oct', atual: 2.18 },
  ];
  const resumo = resumirSerieHistorica(hist, 12);
  assert.equal(resumo.amostra, 6);
  assert.equal(resumo.min_6m, 2.05);
  assert.equal(resumo.max_6m, 2.18);
  assert.equal(resumo.ultimas_leituras.length, 6);

  const nums = numerosPermitidos({ ...CASOS_JP[3], serie_historica_recente: resumo });
  assert.ok(nums.includes(2.05) && nums.includes(2.13) && nums.includes(2.18));
});

test('REG-07 (P-03): Deflação mensal e anual são diferenciadas de estabilidade 0,00%', () => {
  const defM = analisarMudancaEconomica({ p: 'JP', orig: 'CPI MoM', t: 'CPI MoM', atual: -0.2, ant: 0.1, un: '%' }, [], null);
  assert.equal(defM.mudanca_efetiva.direcao, 'deflacao_mensal');

  const defA = analisarMudancaEconomica({ p: 'JP', orig: 'CPI YoY', t: 'CPI YoY', atual: -0.3, ant: 0.1, un: '%' }, [], null);
  assert.equal(defA.mudanca_efetiva.direcao, 'deflacao_anual');
});
