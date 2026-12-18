/**
 * FASE 4 (v1625) — Suíte de Validação Operacional, Editorial e Integração Schwartz
 * 30 cenários obrigatórios cobrindo Frentes 1 a 8 (100% mocks/fixtures; zero envios reais).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

import {
  gerarCorrelacaoId,
  formatarRessalvasEditoriaisDetalhadas,
  executarRevisaoCriticaMunger,
  sintetizarSchwartzEMunger,
  montarHierarquiaEditorialV1625,
  converterExpressaoParaFalaPtBr,
  validarFidelidadeRoteiroRadio,
  montarRoteiroRadioJornalistico,
  ehDiaDePregao,
  calcularProximosPregoes,
  construirAcompanhamentoOperacional,
  calcularMetricasQualidadeOperacional,
  classificarAlertaInteligente,
  processarAprovacaoManualEditorial,
  construirResumoObservabilidadeOperacional,
  ESTADOS_PUBLICACAO,
} from '../cloudflare/diario-noticias/schwartz-motor-v1411.mjs';

import {
  montarAnaliseSchwartz20,
  montarAlerta,
  executarPublicacaoControlada,
  processarAprovacaoManualKV,
  obterResumoObservabilidadeKV,
  cortarHtmlTelegramSeguro,
} from '../cloudflare/diario-noticias/dado-saiu-v1316.mjs';

const require = createRequire(import.meta.url);
const DiarioDadosSaiu = require('../src/shared/dados-saiu-v1316.js');

function fixtureRegBase(overrides = {}) {
  return {
    id: 'evt-cpi-us-202604',
    p: 'US',
    t: 'IPC dos EUA (CPI Mensal)',
    orig: 'CPI m/m',
    em: '2026-04-10T12:30:00.000Z',
    per: 'Mar/2026',
    fonte: 'TradingView',
    atual: 0.4,
    proj: 0.2,
    ant: 0.2,
    un: '%',
    escala: '',
    grande: true,
    est: { surpresa: 0.2, z: 1.9, n: 18, pequena: false, desde: '2024-09-01T12:30:00.000Z' },
    reacao: [
      { k: 'dxy', n: 'DXY', v: 0.48, pb: false, hora: '09:42' },
      { k: 'us10y', n: 'Treasury 10 anos', v: 8.5, pb: true, hora: '09:42' },
      { k: 'spx', n: 'S&P 500', v: -0.65, pb: false, hora: '09:42' },
    ],
    reacao_detalhada: {
      validos: [
        { k: 'dxy', n: 'DXY', v: 0.48, pb: false },
        { k: 'us10y', n: 'Treasury 10 anos', v: 8.5, pb: true },
        { k: 'spx', n: 'S&P 500', v: -0.65, pb: false },
      ],
      descartados: [],
      resumo_cobertura: { prioritarios_consultados: 3, ativos_com_dados_validos: 3, taxa_cobertura_valida: 1 },
    },
    hist: {
      n: 12,
      ativos: [
        { k: 'dxy', n: 'DXY', sobe: 9, amostra: 12, mediana: 0.35, pb: false },
        { k: 'us10y', n: 'Treasury 10 anos', sobe: 10, amostra: 12, mediana: 6.2, pb: true },
      ],
    },
    leitura: {
      texto: 'Inflação acima do esperado reforça pressão sobre juros curtos e dólar.',
      interpretacao: 'Aceleração mensal do CPI eleva o risco de juros restritivos por mais tempo pelo Federal Reserve.',
      conclusao: 'Leitura compatível com dólar mais firme e juros mais altos, sujeita à confirmação no fechamento.',
      risco: 'Posicionamento prévio já defensivo pode provocar realização intradiária.',
      direcao: { ativo: 'dxy', sentido: 'sobe' },
    },
    ...overrides,
  };
}

function criarKvMock(inicial = {}) {
  const store = new Map(Object.entries(inicial));
  return {
    store,
    async get(k, tipo) {
      if (!store.has(k)) return null;
      const v = store.get(k);
      if (tipo === 'json') return typeof v === 'string' ? JSON.parse(v) : structuredClone(v);
      return typeof v === 'string' ? v : JSON.stringify(v);
    },
    async put(k, v) {
      store.set(k, typeof v === 'string' ? v : JSON.stringify(v));
    },
  };
}

/* ==================== FRENTE 1 — EVOLUÇÃO EDITORIAL ==================== */

test('T01 [Frente 1]: Preserva 5 blocos e gera hierarquia editorial em 3 níveis', () => {
  const reg = fixtureRegBase();
  const s20 = montarAnaliseSchwartz20(reg);
  const h = s20.hierarquia_editorial;
  assert.ok(h, 'hierarquia_editorial deve existir');
  assert.deepEqual(h.blocos_preservados, ['FATO', 'INTERPRETAÇÃO', 'REAÇÃO', 'CONCLUSÃO', 'MUNGER']);
  assert.ok(h.nivel_1_resumo_executivo.fato_central);
  assert.ok(h.nivel_1_resumo_executivo.grau_confianca);
  assert.ok(h.nivel_2_analise_aprofundada.leitura_schwartz);
  assert.ok(h.nivel_2_analise_aprofundada.revisao_munger);
  assert.ok(Array.isArray(h.nivel_3_evidencias_limitacoes.fontes));
});

test('T02 [Frente 1]: Separa explicitamente as 7 categorias da taxonomia de certeza', () => {
  const reg = fixtureRegBase();
  const s20 = montarAnaliseSchwartz20(reg);
  const tax = s20.hierarquia_editorial.taxonomia_certeza;
  for (const k of [
    'fato_confirmado',
    'interpretacao_economica',
    'hipotese',
    'evidencia_historica',
    'reacao_observada',
    'informacao_indisponivel',
    'nao_concluivel',
  ]) {
    assert.ok(Array.isArray(tax[k]), `categoria ${k} deve ser array`);
  }
  assert.ok(tax.fato_confirmado.length >= 1);
  assert.ok(tax.reacao_observada.length >= 2);
});

test('T03 [Frente 1]: Ausência de consenso e de cotações entra em informacao_indisponivel sem zero artificial', () => {
  const reg = fixtureRegBase({ proj: null, est: { surpresa: null, z: null, n: 0, pequena: true }, reacao: [], hist: null });
  const s20 = montarAnaliseSchwartz20(reg);
  const ind = s20.hierarquia_editorial.taxonomia_certeza.informacao_indisponivel.join(' ');
  assert.match(ind, /Consenso/i);
  assert.match(ind, /Cotações/i);
  assert.equal(s20.hierarquia_editorial.taxonomia_certeza.reacao_observada.length, 0);
});

/* ==================== FRENTE 2 — INTEGRAÇÃO SCHWARTZ + MUNGER ==================== */

test('T04 [Frente 2]: Munger audita Schwartz de forma independente sem mutar números ou reações originais', () => {
  const reg = fixtureRegBase();
  const snapAntes = JSON.stringify({ atual: reg.atual, proj: reg.proj, reacao: reg.reacao });
  const s20 = montarAnaliseSchwartz20(reg);
  const rev = executarRevisaoCriticaMunger(reg, s20.estrutura_4, { classificacao: s20.classificacao, mudanca: s20.mudanca_economica });
  assert.equal(rev.especialista, 'Munger');
  assert.equal(rev.papel, 'auditoria_critica_independente');
  assert.equal(JSON.stringify({ atual: reg.atual, proj: reg.proj, reacao: reg.reacao }), snapAntes);
});

test('T05 [Frente 2]: Síntese editorial preserva schwartz_original e munger_original intactos', () => {
  const reg = fixtureRegBase();
  const s20 = montarAnaliseSchwartz20(reg);
  const sint = s20.integracao_schwartz_munger;
  assert.ok(sint.schwartz_original.fato);
  assert.ok(sint.schwartz_original.conclusao);
  assert.equal(sint.munger_original.especialista, 'Munger');
  assert.equal(sint.preservacao_integridade.schwartz_intacto, true);
  assert.equal(sint.preservacao_integridade.munger_independente, true);
  assert.ok(sint.sintese_editorial_final.length > 30);
});

test('T06 [Frente 2]: Em cenário bem fundamentado, Munger concorda sem fabricar discordância artificial', () => {
  const reg = fixtureRegBase();
  const rev = executarRevisaoCriticaMunger(reg, { conclusao: 'Confirmação macro.' }, {
    classificacao: { codigo: 'CONFIRMAÇÃO MACRO', exibir_reacao: true },
    mudanca: { revisao: { houve: false } },
    validacao: { preliminar: false },
    qualidadeDados: { status_geral: 'ok' },
  });
  assert.ok(rev.concordancias.length >= 1);
  assert.equal(rev.discordancia_artificial_evitada, true);
  assert.equal(rev.postura, 'concordancia_com_vigilancia');
});

test('T07 [Frente 2]: Em cenário frágil (amostra pequena + simultâneos + sem consenso), Munger aponta fragilidades e não concluíveis', () => {
  const reg = fixtureRegBase({
    proj: null,
    hist: { n: 2, ativos: [] },
    eventos_concorrentes: [{ id: 'evt-ecb', p: 'EU', t: 'Decisão BCE', em: '2026-04-10T12:35:00.000Z' }],
  });
  const rev = executarRevisaoCriticaMunger(reg, { conclusao: 'Inconclusivo.' }, {
    classificacao: { codigo: 'CONFLITO MACRO', exibir_reacao: true },
  });
  assert.ok(rev.fragilidades.length >= 3);
  assert.ok(rev.o_que_nao_pode_ser_concluido.length >= 2);
  assert.equal(rev.postura, 'ressalva_ativa');
});

test('T08 [Frente 2]: Síntese Schwartz + Munger nunca emite recomendação de compra ou venda', () => {
  const reg = fixtureRegBase();
  const s20 = montarAnaliseSchwartz20(reg);
  const sint = s20.integracao_schwartz_munger;
  assert.equal(sint.preservacao_integridade.sem_recomendacao_operacional, true);
  assert.doesNotMatch(sint.sintese_editorial_final, /\b(?:compre agora|venda agora|recomendamos compra|recomendamos venda)\b/i);
  assert.match(sint.sintese_editorial_final, /sem recomendação/i);
});

/* ==================== FRENTE 3 — RÁDIO DO PREGÃO 2.0 ==================== */

test('T09 [Frente 3]: Converte +0,48% em fala jornalística natural PT-BR', () => {
  const fala = converterExpressaoParaFalaPtBr('+0,48%');
  assert.equal(fala, 'alta de zero vírgula quarenta e oito por cento');
});

test('T10 [Frente 3]: Converte -0,20 milhão, 2,18% a.a., +12,5 pb e horizontes D+1/D+5 para fala natural', () => {
  assert.match(converterExpressaoParaFalaPtBr('-0,20 milhão'), /recuo de zero vírgula vinte milhão/i);
  assert.equal(converterExpressaoParaFalaPtBr('2,18% a.a.'), 'dois vírgula dezoito por cento ao ano');
  assert.equal(converterExpressaoParaFalaPtBr('+12,5 pb'), 'alta de doze vírgula cinco pontos-base');
  assert.equal(converterExpressaoParaFalaPtBr('D+5'), 'cinco pregões depois');
  assert.equal(converterExpressaoParaFalaPtBr('D+1'), 'um pregão depois');
});

test('T11 [Frente 3]: Roteiro da Rádio 2.0 segue exatamente os 10 blocos obrigatórios', () => {
  const reg = fixtureRegBase();
  const s20 = montarAnaliseSchwartz20(reg);
  const rad = s20.roteiro_radio;
  assert.deepEqual(rad.sequencia_ordem, [
    'abertura_jornalistica',
    'o_que_aconteceu',
    'resultado_vs_expectativa',
    'por_que_importa',
    'impacto_nos_mercados',
    'reacao_dos_ativos',
    'leitura_schwartz',
    'questionamento_munger',
    'conclusao',
    'encerramento',
  ]);
  for (const k of rad.sequencia_ordem) {
    assert.ok(rad.blocos[k] && rad.blocos[k].length > 10, `bloco ${k} vazio`);
  }
});

test('T12 [Frente 3]: Validação de fidelidade garante ausência de símbolos crus e recomendações no texto falado', () => {
  const reg = fixtureRegBase();
  const s20 = montarAnaliseSchwartz20(reg);
  const fid = validarFidelidadeRoteiroRadio(s20.roteiro_radio, reg, s20);
  assert.equal(fid.ok, true, `Erros de fidelidade: ${fid.erros.join(', ')}`);
  assert.doesNotMatch(s20.roteiro_radio.texto_falado, /\d\s*%/);
});

test('T13 [Frente 3]: Preserva identidade da Rádio (voz masculina, jornalístico, ambos, player) e correlacao_id', () => {
  const reg = fixtureRegBase();
  const s20 = montarAnaliseSchwartz20(reg);
  assert.deepEqual(s20.roteiro_radio.identidade, {
    voz: 'masculina',
    estilo: 'jornalistico',
    formato: 'ambos',
    player_compativel: true,
  });
  assert.equal(s20.roteiro_radio.correlacao_id, s20.correlacao_id);
});

test('T14 [Frente 3]: Falha de síntese de áudio é tratada com fallback textual preservado', () => {
  const reg = fixtureRegBase();
  const s20 = montarAnaliseSchwartz20(reg);
  const radErro = montarRoteiroRadioJornalistico(reg, s20, { erroAudio: 'TTS timeout 504' });
  assert.equal(radErro.audio_status, 'falha_sintese');
  assert.equal(radErro.audio_url, null);
  assert.match(radErro.audio_erro, /TTS timeout/);
  assert.equal(radErro.fallback_texto_disponivel, true);
  assert.ok(radErro.texto_falado.length > 50);
});

/* ==================== FRENTE 4 — ACOMPANHAMENTO OPERACIONAL ==================== */

test('T15 [Frente 4]: Calendário de pregões pula fins de semana e feriados (nunca dias corridos)', () => {
  // Sexta 2026-04-17; Tiradentes 2026-04-21 (terça) é feriado B3
  assert.equal(ehDiaDePregao(Date.parse('2026-04-18T12:00:00Z'), 'BR'), false); // sábado
  assert.equal(ehDiaDePregao(Date.parse('2026-04-21T12:00:00Z'), 'BR'), false); // Tiradentes
  const cal = calcularProximosPregoes('2026-04-17T15:00:00Z', [0, 1, 5, 20], { mercado: 'BR' });
  assert.equal(cal.D0.data_pregao, '2026-04-17');
  assert.equal(cal.D1.data_pregao, '2026-04-20'); // segunda
  assert.equal(cal.D5.data_pregao, '2026-04-27'); // pula 21/04 e fim de semana 25-26/04
  assert.notEqual(cal.D20.data_pregao, '2026-05-07'); // nunca 20 dias corridos
});

test('T16 [Frente 4]: Acompanhamento operacional compara D0/D+1/D+5/D+20 com tese inicial de Schwartz', () => {
  const reg = fixtureRegBase();
  const ac = construirAcompanhamentoOperacional(reg, { conclusao: 'Dólar mais firme.' }, {
    D0: { variacao_principal: 0.45 },
    D1: { variacao_principal: 0.80 },
  });
  assert.equal(ac.horizontes.D0.comparacao_tese, 'confirmada');
  assert.equal(ac.horizontes.D1.comparacao_tese, 'confirmada');
  assert.equal(ac.horizontes.D5.status, 'aguardando_pregao');
  assert.equal(ac.horizontes.D20.status, 'aguardando_pregao');
  assert.equal(ac.evolucao_tese.situacao_atual, 'tese_confirmada_ate_momento');
});

test('T17 [Frente 4]: Cotação ausente ou mercado fechado fica null (nunca 0) e inconclusiva', () => {
  const reg = fixtureRegBase();
  const ac = construirAcompanhamentoOperacional(reg, {}, {
    D0: { variacao_principal: null, ativos: [] },
    D1: { mercado_fechado: true },
  });
  assert.equal(ac.horizontes.D0.status, 'indisponivel');
  assert.equal(ac.horizontes.D0.variacao_ativo_principal, null);
  assert.equal(ac.horizontes.D0.comparacao_tese, 'inconclusiva');
  assert.equal(ac.horizontes.D1.status, 'mercado_fechado');
  assert.equal(ac.horizontes.D1.variacao_ativo_principal, null);
});

test('T18 [Frente 4]: Reversão entre D0 (confirmada) e D+5 (contradita) gera tese_mista_ou_reversao', () => {
  const reg = fixtureRegBase();
  const ac = construirAcompanhamentoOperacional(reg, {}, {
    D0: { variacao_principal: 0.50 },
    D5: { variacao_principal: -0.90 },
  });
  assert.equal(ac.horizontes.D0.comparacao_tese, 'confirmada');
  assert.equal(ac.horizontes.D5.comparacao_tese, 'contradita');
  assert.equal(ac.evolucao_tese.situacao_atual, 'tese_mista_ou_reversao');
});

test('T19 [Frente 4]: Métricas de qualidade operacional são agregadas somente-leitura sem recalibração automática', () => {
  const r1 = fixtureRegBase();
  r1.acompanhamento_operacional = construirAcompanhamentoOperacional(r1, {}, { D0: { variacao_principal: 0.4 }, D1: { variacao_principal: 0.6 } });
  const r2 = fixtureRegBase({ id: 'evt-2' });
  r2.acompanhamento_operacional = construirAcompanhamentoOperacional(r2, {}, { D0: { variacao_principal: -0.5 } });
  const m = calcularMetricasQualidadeOperacional([r1, r2]);
  assert.equal(m.total_eventos, 2);
  assert.equal(m.por_horizonte.D0.acompanhados, 2);
  assert.equal(m.por_horizonte.D0.confirmadas, 1);
  assert.equal(m.por_horizonte.D0.contraditas, 1);
  assert.equal(m.modo, 'somente_leitura');
  assert.equal(m.recalibracao_automatica, false);
});

/* ==================== FRENTE 5 — ALERTAS INTELIGENTES ==================== */

test('T20 [Frente 5]: Evento Tier-1 com consenso, amostra robusta, z alto e reação validada => Critico', () => {
  const reg = fixtureRegBase();
  const s20 = montarAnaliseSchwartz20(reg);
  const al = classificarAlertaInteligente(reg, {
    ...s20,
    classificacao: { codigo: 'CONFIRMAÇÃO MACRO', exibir_reacao: true },
    gate_editorial: { status: 'APROVADO' },
  });
  assert.equal(al.codigo, 'Critico');
  assert.equal(al.elegivel_notificacao, true);
});

test('T21 [Frente 5]: Surpresa numérica grande com gate BLOQUEADO é rebaixada para Acompanhamento', () => {
  const reg = fixtureRegBase({ est: { surpresa: 1.5, z: 4.0, n: 2, pequena: true } });
  const al = classificarAlertaInteligente(reg, {
    classificacao: { codigo: 'REAÇÃO INCOMPLETA', exibir_reacao: false },
    gate_editorial: { status: 'BLOQUEADO' },
  });
  assert.equal(al.codigo, 'Acompanhamento');
  assert.equal(al.elegivel_notificacao, false);
});

test('T22 [Frente 5]: Evento secundário com dados válidos => Relevante preservando chave_idempotencia', () => {
  const reg = fixtureRegBase({ orig: 'Retail Sales m/m', t: 'Vendas no Varejo EUA', grande: false, est: { surpresa: 0.3, z: 1.1, n: 15, pequena: false } });
  const al = classificarAlertaInteligente(reg, {
    chave_idempotencia: 'evt-cpi-us-202604:0.4',
    classificacao: { codigo: 'REAÇÃO INCOMPLETA', exibir_reacao: false },
    gate_editorial: { status: 'APROVADO' },
  });
  assert.equal(al.codigo, 'Relevante');
  assert.equal(al.chave_idempotencia, 'evt-cpi-us-202604:0.4');
});

/* ==================== FRENTE 6 — TRANSPARÊNCIA EDITORIAL E APROVAÇÃO P1 ==================== */

test('T23 [Frente 6]: APROVADO COM RESSALVAS exibe ressalvas visíveis no Telegram, App e Auditoria', () => {
  const reg = fixtureRegBase({
    gate_editorial: {
      status: 'APROVADO COM RESSALVAS',
      pode_publicar: true,
      problemas: [{ codigo: 'P2_COBERTURA_PARCIAL_NAO_CRITICA', gravidade: 'P2', descricao: 'Cobertura parcial de ativos secundários.' }],
      ressalvas_visiveis: ['Cobertura parcial de ativos secundários.'],
    },
  });
  reg.schwartz20 = montarAnaliseSchwartz20(reg);
  const tgHtml = montarAlerta(reg, Date.parse('2026-04-10T12:45:00Z'));
  const cardHtml = DiarioDadosSaiu.itemHtml(reg);
  const audHtml = DiarioDadosSaiu.auditoriaHtml(reg);
  assert.match(tgHtml, /Ressalvas editoriais/);
  assert.match(tgHtml, /Cobertura parcial de ativos secundários/);
  assert.match(cardHtml, /ds-ressalvas/);
  assert.match(cardHtml, /Cobertura parcial de ativos secundários/);
  assert.match(audHtml, /Ressalvas visíveis/);
  assert.ok(cortarHtmlTelegramSeguro(tgHtml, 4000).length <= 4000);
});

test('T24 [Frente 6]: Aprovação manual rejeita chamada não autenticada (NAO_AUTORIZADO)', () => {
  const res = processarAprovacaoManualEditorial({
    gate: { status: 'PENDENTE DE REVISÃO', contagem: { P0: 0, P1: 1, P2: 0 }, problemas: [{ codigo: 'P1_FONTE_DESATUALIZADA', gravidade: 'P1', descricao: 'Defasagem.' }] },
    solicitacao: { justificativa: 'Conferido manualmente na fonte oficial do IBGE.' },
    auth: { autorizado: false },
  });
  assert.equal(res.aprovado, false);
  assert.equal(res.codigo_erro, 'NAO_AUTORIZADO');
});

test('T25 [Frente 6]: Aprovação manual bloqueia terminantemente relatório P0 (BLOQUEADO)', () => {
  const res = processarAprovacaoManualEditorial({
    gate: { status: 'BLOQUEADO', contagem: { P0: 1, P1: 0, P2: 0 }, problemas: [{ codigo: 'P0_DADO_AUSENTE', gravidade: 'P0', descricao: 'Dado principal ausente.' }] },
    solicitacao: { justificativa: 'Tentativa indevida de liberar P0 com justificativa longa.' },
    auth: { autorizado: true, usuario_responsavel: 'editor@diariotrader.com' },
  });
  assert.equal(res.aprovado, false);
  assert.equal(res.codigo_erro, 'P0_BLOQUEADO');
});

test('T26 [Frente 6]: Aprovação manual P1 exige justificativa obrigatória e grava histórico no KV', async () => {
  const reg = fixtureRegBase({
    gate_editorial: {
      status: 'PENDENTE DE REVISÃO',
      pode_publicar: false,
      pendente_revisao: true,
      bloqueado: false,
      contagem: { P0: 0, P1: 1, P2: 0 },
      problemas: [{ codigo: 'P1_DIVERGENCIA_PROVEDORES', gravidade: 'P1', descricao: 'Divergência entre TradingView e BLS.' }],
      ressalvas_visiveis: [],
    },
  });
  reg.schwartz20 = montarAnaliseSchwartz20(reg);
  const kv = criarKvMock({ 'diario:dados-saiu:v1': [reg] });
  const env = { NEWS_CACHE: kv, ADMIN_EDITORIAL_TOKEN: 'segredo-admin-123' };

  // Rejeita justificativa curta
  const rCurta = await processarAprovacaoManualKV({
    regId: reg.id,
    justificativa: 'ok',
    auth: { bearerToken: 'segredo-admin-123', usuario_responsavel: 'luciano' },
    env,
  });
  assert.equal(rCurta.aprovado, false);
  assert.equal(rCurta.codigo_erro, 'JUSTIFICATIVA_OBRIGATORIA');

  // Aprova com token válido + justificativa completa
  const rOk = await processarAprovacaoManualKV({
    regId: reg.id,
    justificativa: 'Valor conferido diretamente no release oficial do BLS às 09h35 BRT.',
    auth: { bearerToken: 'segredo-admin-123', usuario_responsavel: 'luciano' },
    env,
    ms: Date.parse('2026-04-10T12:40:00Z'),
  });
  assert.equal(rOk.aprovado, true);
  assert.equal(rOk.novo_status, 'APROVADO COM RESSALVAS');
  assert.equal(rOk.decisao.responsavel, 'luciano');
  assert.equal(rOk.gate_atualizado.historico_decisoes.length, 1);
  assert.ok(rOk.gate_atualizado.ressalvas_visiveis.length >= 1);
});

/* ==================== FRENTE 7 — EXPERIÊNCIA DOS DOSSIÊS NO APP ==================== */

test('T27 [Frente 7]: Filtros por país/categoria/relevância/busca e comparação de eventos semelhantes', () => {
  const rUs = fixtureRegBase({ id: 'us-1', p: 'US', t: 'IPC dos EUA', orig: 'CPI m/m' });
  rUs.schwartz20 = montarAnaliseSchwartz20(rUs);
  const rUsAnt = fixtureRegBase({ id: 'us-0', p: 'US', t: 'IPC dos EUA', orig: 'CPI m/m', em: '2026-03-10T12:30:00Z', atual: 0.2 });
  const rBr = fixtureRegBase({ id: 'br-1', p: 'BR', t: 'Taxa Selic (Copom)', orig: 'Interest Rate Decision' });
  rBr.schwartz20 = montarAnaliseSchwartz20(rBr);

  const listaAll = [rUs, rUsAnt, rBr];
  assert.equal(DiarioDadosSaiu.filtrarItens(listaAll, { pais: 'BR' }).length, 1);
  assert.equal(DiarioDadosSaiu.filtrarItens(listaAll, { categoria: 'juros' }).length, 1);
  assert.equal(DiarioDadosSaiu.filtrarItens(listaAll, { busca: 'selic' }).length, 1);
  const sem = DiarioDadosSaiu.compararEventosSemelhantes(rUs, listaAll);
  assert.equal(sem.length, 1);
  assert.equal(sem[0].id, 'us-0');
});

test('T28 [Frente 7]: App renderiza filtros, acompanhamento, botão da Rádio e mantém retrocompatibilidade com itens antigos', () => {
  const rNovo = fixtureRegBase();
  rNovo.schwartz20 = montarAnaliseSchwartz20(rNovo);
  const rAntigo = { id: 'old-1', p: 'BR', t: 'IPCA', orig: 'IPCA m/m', em: '2025-11-10T12:00:00Z', atual: 0.5, proj: 0.4, ant: 0.3, un: '%' };
  const pageHtml = DiarioDadosSaiu.html({ itens: [rNovo, rAntigo], placar: {} });
  assert.match(pageHtml, /ds-filtros/);
  assert.match(pageHtml, /ds-acomp/);
  assert.match(pageHtml, /data-ds-radio=/);
  assert.match(pageHtml, /IPCA/);
  assert.match(pageHtml, /Síntese Schwartz \+ Munger/);
});

/* ==================== FRENTE 8 — OBSERVABILIDADE E FLUXO INTEGRADO ==================== */

test('T29 [Frente 8]: Observabilidade contabiliza eventos, falhas, recuperações e sanitiza segredos', async () => {
  const logs = [
    { trace_id: 'corr:US:1:100', status_editorial: 'APROVADO COM RESSALVAS', estado_publicacao: ESTADOS_PUBLICACAO.PUBLICADO_INTEGRALMENTE, resultado_envios: { telegram: { ok: true, reutilizado_recuperacao: true } }, erros: [], duracao_ms: 420, token: 'bot999999:SECRET_TOKEN_XYZ' },
    { trace_id: 'corr:BR:2:200', status_editorial: 'BLOQUEADO', estado_publicacao: ESTADOS_PUBLICACAO.BLOQUEADO, resultado_envios: {}, erros: ['audio: falha tts'], duracao_ms: 180 },
  ];
  const kv = criarKvMock({ 'diario:schwartz:logs:v1': logs, 'diario:dados-saiu:v1': [] });
  const obs = await obterResumoObservabilidadeKV({ NEWS_CACHE: kv });
  assert.equal(obs.relatorios_gerados, 2);
  assert.equal(obs.relatorios_bloqueados, 1);
  assert.equal(obs.relatorios_aprovados_com_ressalvas, 1);
  assert.equal(obs.recuperacoes_executadas, 1);
  assert.equal(obs.falhas_audio, 1);
  assert.equal(obs.tempo_medio_processamento_ms, 300);
  assert.doesNotMatch(JSON.stringify(obs), /SECRET_TOKEN_XYZ/);
});

test('T30 [Frente 8 + Integração]: Publicação controlada fim-a-fim (mock) preserva v1625, ressalvas no Telegram e idempotência', async () => {
  const reg = fixtureRegBase({
    reacao_detalhada: {
      validos: [
        { k: 'dxy', n: 'DXY', v: 0.48, pb: false },
        { k: 'us10y', n: 'Treasury 10 anos', v: 8.5, pb: true },
      ],
      descartados: [{ k: 'ouro', n: 'Ouro', motivo: 'mercado_fechado' }],
      resumo_cobertura: { prioritarios_consultados: 3, ativos_com_dados_validos: 2, taxa_cobertura_valida: 0.67 },
    },
  });
  const kv = criarKvMock();
  const mensagensEnviadas = [];
  const fetchMock = async (url, init) => {
    if (String(url).includes('api.telegram.org')) {
      mensagensEnviadas.push(JSON.parse(init.body));
      return { ok: true, status: 200, async json() { return { ok: true, result: { message_id: 777 } }; } };
    }
    return { ok: true, status: 200, async json() { return {}; } };
  };
  const env = { NEWS_CACHE: kv, TELEGRAM_BOT_TOKEN: '123456:TEST_TOKEN', TELEGRAM_CHAT_ID: '-100123' };

  const pub1 = await executarPublicacaoControlada({ reg, env, f: fetchMock, ms: Date.parse('2026-04-10T12:40:00Z') });
  assert.equal(pub1.telegram_enviado, true);
  assert.equal(pub1.estado_publicacao, ESTADOS_PUBLICACAO.PUBLICADO_INTEGRALMENTE);
  assert.equal(reg.schwartz20.contrato_versao, 'v1625');
  assert.ok(reg.schwartz20.correlacao_id);
  assert.ok(reg.schwartz20.roteiro_radio?.texto_falado);
  assert.ok(reg.schwartz20.acompanhamento_operacional?.horizontes?.D20);
  assert.equal(mensagensEnviadas.length, 1);

  // Reenvio com mesmo evento+valor deve ser bloqueado por idempotência (sem duplicação)
  const pub2 = await executarPublicacaoControlada({ reg, env, f: fetchMock, ms: Date.parse('2026-04-10T12:42:00Z') });
  assert.equal(pub2.duplicado_evitado, true);
  assert.equal(mensagensEnviadas.length, 1);
});
