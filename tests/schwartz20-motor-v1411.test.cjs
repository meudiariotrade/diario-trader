'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const raiz = path.join(__dirname, '..');
const modDado = () => import(path.join(raiz, 'cloudflare/diario-noticias/dado-saiu-v1316.mjs'));
const modMotor = () => import(path.join(raiz, 'cloudflare/diario-noticias/schwartz-motor-v1411.mjs'));
const modCons = () => import(path.join(raiz, 'cloudflare/diario-screeners/conselho-macro-v1316.mjs'));

test('Caso 1 — Juros em linha com consenso (4,25% vs 4,25%), mas acima do anterior (4,00%): surpresa zero + aperto efetivo de +0,25 p.p.', async () => {
  const { analisarMudancaEconomica, montarAnaliseSchwartz20 } = await modDado();
  const { validarErrosIA } = await modCons();

  const ev = {
    id: 'fed-1', p: 'US', t: 'Decisão de juros do Fed', orig: 'Fed Interest Rate Decision',
    em: '2026-12-09T19:00:00Z', per: 'Dez', atual: 4.25, proj: 4.25, ant: 4.00, un: '%', escala: '',
    est: { surpresa: 0, z: 0, n: 20, pequena: false },
    reacao: [
      { k: 'dxy', n: 'DXY', v: 0.35, hora: '16:05' },
      { k: 'us2y', n: 'Treasury 2 anos', v: 6.0, pb: true, hora: '16:05' },
    ],
  };

  const mud = analisarMudancaEconomica(ev, [], ev.est);
  assert.equal(mud.surpresa.zero, true);
  assert.equal(mud.surpresa.valor, 0);
  assert.equal(mud.mudanca_efetiva.houve_mudanca, true);
  assert.equal(mud.mudanca_efetiva.valor, 0.25);
  assert.equal(mud.mudanca_efetiva.direcao, 'aperto_monetario');
  assert.equal(mud.alerta_sem_surpresa_com_mudanca, true);
  assert.match(mud.mudanca_efetiva.resumo, /aperto monetário/i);

  const s20 = montarAnaliseSchwartz20(ev, 'enviado');
  assert.equal(s20.classificacao.sem_surpresa, true);
  assert.match(s20.estrutura_10.mudanca_economica, /\+0,25 p\.p\./);

  // Guardrail bloqueia IA que confunde surpresa zero com ausência de mudança
  const g = validarErrosIA({ texto: 'O Fed veio em linha e não houve mudança econômica na taxa de juros.' }, { mudanca_economica: mud });
  assert.equal(g.ok, false);
  assert.ok(g.bloqueios.includes('confusao_surpresa_mudanca'));
});

test('Caso 2 — Inflação abaixo do consenso: surpresa desinflacionária sem assumir corte automático de juros', async () => {
  const { analisarMudancaEconomica, selecionarAtivosContextuais } = await modMotor();

  const ev = {
    id: 'cpi-2', p: 'US', t: 'CPI YoY', orig: 'CPI YoY',
    em: '2026-12-09T13:30:00Z', per: 'Nov', atual: 2.6, proj: 2.9, ant: 2.8, un: '%', escala: '',
  };
  const mud = analisarMudancaEconomica(ev, [], { surpresa: -0.3, z: -1.6 });
  assert.equal(mud.natureza, 'inflacao');
  assert.equal(mud.surpresa.sentido, 'abaixo_consenso');
  assert.equal(mud.mudanca_efetiva.direcao, 'desaceleracao_inflacionaria');
  assert.match(mud.implicacao_monetaria, /desinflacionário/i);
  assert.match(mud.implicacao_monetaria, /sem implicar automaticamente corte/i);

  const ativos = selecionarAtivosContextuais(ev);
  assert.ok(ativos.includes('us2y') && ativos.includes('us10y') && ativos.includes('ouro'));
});

test('Caso 3 — IORB alterado junto com decisão do Fed: identifica relação operacional e evita dupla contagem', async () => {
  const { agruparEventosRelacionados } = await modMotor();
  const { validarErrosIA } = await modCons();

  const eventos = [
    { id: 'fed-main', p: 'US', t: 'Decisão de juros do Fed', orig: 'Fed Interest Rate Decision', em: '2026-12-09T19:00:00Z', atual: 4.25, proj: 4.25, ant: 4.00, un: '%' },
    { id: 'fed-iorb', p: 'US', t: 'Interest Rate on Reserve Balances', orig: 'Interest Rate on Reserve Balances (IORB)', em: '2026-12-09T19:00:00Z', atual: 4.15, proj: null, ant: 3.90, un: '%' },
    { id: 'fed-disc', p: 'US', t: 'Taxa de desconto', orig: 'Discount Rate', em: '2026-12-09T19:05:00Z', atual: 4.50, proj: null, ant: 4.25, un: '%' },
  ];

  const grupos = agruparEventosRelacionados(eventos);
  assert.equal(grupos.length, 1, 'todos consolidados em 1 único grupo macro');
  assert.equal(grupos[0].principal.id, 'fed-main');
  assert.equal(grupos[0].associados.length, 2);
  assert.equal(grupos[0].evitou_dupla_contagem, true);
  assert.equal(grupos[0].registros_originais.length, 3, 'preserva registros individuais originais');
  assert.match(grupos[0].resumo_relacao, /evitar dupla contagem/i);

  // Guardrail bloqueia IA que trata IORB como decisão monetária independente
  const g = validarErrosIA({ texto: 'O IORB representou uma decisão monetária independente com dois apertos distintos.' }, { eventos_relacionados: grupos[0] });
  assert.equal(g.ok, false);
  assert.ok(g.bloqueios.includes('operacional_como_decisao_independente'));
});

test('Caso 4 — Indicador divulgado sem consenso: não calcula surpresa contra consenso inexistente e limita confiança', async () => {
  const { analisarMudancaEconomica, validarTemporalEQualidade, calcularConfiancaAnalise, classificarReacaoV2 } = await modMotor();
  const { validarErrosIA } = await modCons();

  const ev = {
    id: 'sem-cons', p: 'BR', t: 'Resultado Primário', orig: 'Primary Budget Balance',
    em: '2026-12-09T12:00:00Z', atual: -12.4, proj: null, ant: -9.8, un: 'R$', escala: 'B',
  };
  const mud = analisarMudancaEconomica(ev, []);
  const val = validarTemporalEQualidade(ev, []);
  const cls = classificarReacaoV2({ ...ev, reacao: [{ k: 'dolar', n: 'Dólar', v: 0.4 }, { k: 'ibov', n: 'Ibovespa', v: -0.6 }] });
  const conf = calcularConfiancaAnalise(ev, val, cls);

  assert.equal(mud.surpresa.disponivel, false);
  assert.equal(mud.surpresa.valor, null);
  assert.equal(val.semConsenso, true);
  assert.notEqual(conf.nivel, 'Alta confiança', 'dados incompletos nunca recebem Alta confiança');

  const g = validarErrosIA({ texto: 'O resultado veio abaixo do consenso e gerou surpresa negativa.' }, { validacao_dados: val });
  assert.equal(g.ok, false);
  assert.ok(g.bloqueios.includes('consenso_inventado'));
});

test('Caso 5 — Dado anterior revisado: preserva original, registra revisão e recalcula comparação', async () => {
  const { analisarMudancaEconomica, validarTemporalEQualidade } = await modMotor();

  const hist = [{ em: '2026-11-06T13:30:00Z', atual: 180, proj: 170 }];
  const ev = {
    id: 'rev-5', p: 'US', t: 'Payroll', orig: 'Nonfarm Payrolls',
    em: '2026-12-04T13:30:00Z', atual: 210, proj: 195, ant: 155, un: '', escala: 'K',
  };
  const mud = analisarMudancaEconomica(ev, hist);
  const val = validarTemporalEQualidade(ev, hist);

  assert.equal(mud.revisao.houve, true);
  assert.equal(mud.revisao.anterior_original, 180);
  assert.equal(mud.revisao.anterior_revisado, 155);
  assert.equal(mud.revisao.diferenca, -25);
  assert.equal(mud.mudanca_efetiva.valor, 55); // 210 - 155
  assert.equal(mud.mudanca_efetiva.contra_anterior_original, 30); // 210 - 180
  assert.equal(val.revisado, true);
  assert.equal(val.revisaoAnterior.anteriorPublicado, 180);
});

test('Caso 6 — Ativos com movimentos divergentes: classifica REAÇÃO MISTA (CONFLITO MACRO) com cobertura explícita', async () => {
  const { classificarReacaoV2 } = await modMotor();

  const reg = {
    p: 'US', orig: 'CPI YoY', em: '2026-12-09T13:30:00Z', atual: 3.2, proj: 3.0, ant: 3.0, un: '%',
    hist: { n: 12, ativos: [{ k: 'dxy', mediana: 0.3 }, { k: 'us10y', mediana: 5.0, pb: true }] },
    reacao: [
      { k: 'dxy', n: 'DXY', v: 0.4, horario_pos: '2026-12-09T13:35:00Z' },
      { k: 'us10y', n: 'Treasury 10 anos', v: -6.0, pb: true, horario_pos: '2026-12-09T13:35:00Z' },
    ],
  };
  const cls = classificarReacaoV2(reg);
  assert.equal(cls.categoria_v2, 'REAÇÃO MISTA');
  assert.equal(cls.codigo, 'CONFLITO MACRO');
  assert.equal(cls.cobertura.validos, 2);
  assert.equal(cls.cobertura.compativeis, 1);
  assert.equal(cls.cobertura.contrarios, 1);
  assert.match(cls.justificativa, /Ativos consultados:/);
});

test('Caso 7 — Ausência de cotações posteriores: REAÇÃO INCOMPLETA sem inventar movimentações', async () => {
  const { classificarReacaoV2 } = await modMotor();
  const { validarErrosIA } = await modCons();

  const reg = { p: 'US', orig: 'GDP QoQ', em: '2026-12-09T13:30:00Z', atual: 2.8, proj: 2.5, ant: 2.4, un: '%', reacao: [] };
  const cls = classificarReacaoV2(reg);
  assert.equal(cls.categoria_v2, 'REAÇÃO INCOMPLETA');
  assert.equal(cls.codigo, 'REAÇÃO INCOMPLETA');
  assert.equal(cls.cobertura.validos, 0);

  const g = validarErrosIA({ texto: 'O dólar disparou e a treasury subiu fortemente após o PIB.' }, { reacao_agora: [] });
  assert.equal(g.ok, false);
  assert.ok(g.bloqueios.includes('reacao_sem_cotacoes'));
});

test('Caso 8 — Decisão anunciada em um dia e vigente no seguinte: separa data_divulgacao e data_vigencia corretamente', async () => {
  const { validarTemporalEQualidade } = await modMotor();

  const ev = {
    id: 'vig-8', p: 'BR', t: 'Decisão Selic (Copom)', orig: 'Selic Interest Rate Decision',
    em: '2026-12-09T21:30:00Z',
    data_divulgacao: '2026-12-09T21:30:00Z',
    data_vigencia: '2026-12-10T03:00:00Z',
    per: 'Dez/2026', atual: 12.25, proj: 12.25, ant: 11.75, un: '%',
    fonte: 'Banco Central do Brasil (Copom)',
  };
  const val = validarTemporalEQualidade(ev, []);
  assert.equal(val.temporal.vigencia_diferente_da_divulgacao, true);
  assert.equal(val.temporal.data_divulgacao, '2026-12-09T21:30:00.000Z');
  assert.equal(val.temporal.data_vigencia, '2026-12-10T03:00:00.000Z');
  assert.equal(val.fontes.principal.nivel, 1, 'Banco Central é hierarquia nível 1');
});

test('Caso 9 — Apenas 1 ativo válido: baixa cobertura e bloqueia confirmação macroeconômica robusta', async () => {
  const { classificarReacaoV2 } = await modMotor();
  const { normalizarLeitura } = await modCons();

  const reg = {
    p: 'US', orig: 'CPI YoY', em: '2026-12-09T13:30:00Z', atual: 3.3, proj: 3.0, ant: 3.0, un: '%',
    hist: { n: 15, ativos: [{ k: 'dxy', mediana: 0.35 }] },
    reacao: [{ k: 'dxy', n: 'DXY', v: 0.45, horario_pos: '2026-12-09T13:35:00Z' }],
  };
  const cls = classificarReacaoV2(reg);
  assert.equal(cls.cobertura.validos, 1);
  assert.equal(cls.cobertura.nivel, 'baixa');
  assert.notEqual(cls.codigo, 'CONFIRMAÇÃO');
  assert.notEqual(cls.categoria_v2, 'CONFIRMAÇÃO');

  // Guardrail rebaixa CONFIRMAÇÃO vinda da IA para REAÇÃO INCOMPLETA quando há apenas 1 ativo válido
  const norm = normalizarLeitura(
    { texto: 'O CPI veio acima do esperado em 3,3% frente a 3,0% e o DXY avançou 0,45% no período.', classificacao_reacao: 'CONFIRMAÇÃO' },
    [3.3, 3.0, 0.45],
    false,
    { classificacao_preliminar: cls, reacao_agora: reg.reacao }
  );
  assert.equal(norm.classificacao_reacao, 'REAÇÃO INCOMPLETA');
  assert.ok(norm.guardrails.includes('confirmacao_amostra_insuficiente'));
});

test('Caso 10 — Evento simultâneo concorrente + divergência de fontes + Painel de Auditoria no Frontend', async () => {
  const { classificarReacaoV2, avaliarFontesEDivergencias } = await modMotor();
  const { montarAnaliseSchwartz20 } = await modDado();
  const DS = require('../src/shared/dados-saiu-v1316.js');

  const reg = {
    id: 'conc-10', p: 'US', t: 'Vendas no Varejo', orig: 'Retail Sales MoM',
    em: '2026-12-09T13:30:00Z', per: 'Nov', atual: 0.5, proj: 0.3, ant: 0.2, un: '%', escala: '',
    est: { surpresa: 0.2, z: 1.1, n: 14, pequena: false },
    eventos_concorrentes: [{ id: 'ev-y', p: 'US', t: 'Discurso do Presidente do Fed', em: '2026-12-09T13:30:00Z' }],
    hist: { n: 14, ativos: [{ k: 'dxy', mediana: 0.25 }, { k: 'us10y', mediana: 4.0, pb: true }] },
    reacao: [
      { k: 'dxy', n: 'DXY', v: 0.30, hora: '10:35', horario_pos: '2026-12-09T13:35:00Z' },
      { k: 'us10y', n: 'Treasury 10 anos', v: 4.5, pb: true, hora: '10:35', horario_pos: '2026-12-09T13:35:00Z' },
    ],
  };

  const cls = classificarReacaoV2(reg);
  assert.equal(cls.fatores_concorrentes.length, 1);
  assert.equal(cls.categoria_v2, 'REAÇÃO INCONCLUSIVA', 'evento simultâneo impede atribuição causal exclusiva');
  assert.match(cls.justificativa, /simultâneo/i);

  // Hierarquia e divergência de fontes (Seção 9)
  const fDiv = avaliarFontesEDivergencias([
    { fonte: 'Blog Secundário', valor: 0.8, coletado_em: '10:31' },
    { fonte: 'Census Bureau', valor: 0.5, coletado_em: '10:30' },
  ]);
  assert.equal(fDiv.divergencia, true);
  assert.equal(fDiv.principal.nivel, 2);
  assert.equal(fDiv.principal.valor, 0.5);

  // Auditoria e Munger no Frontend (Seções 8 e 12)
  const s20 = montarAnaliseSchwartz20(reg, 'enviado');
  assert.match(s20.munger.premissa_mais_fragil, /simultâneo/i);
  assert.ok(s20.estrutura_10.fato && s20.estrutura_10.acompanhamento);
  const html = DS.itemHtml({ ...reg, schwartz20: s20 });
  assert.match(html, /Auditoria Schwartz 2\.0/);
  assert.match(html, /Munger — Contraponto Crítico/);
  assert.match(html, /Trilha de auditoria/);
});
