import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ESTADOS_PUBLICACAO,
  diagnosticarQualidadeDados,
  construirMatrizCoberturaRelatorio,
  validarApresentacaoCanal,
  validarConsistenciaCanais,
  avaliarGateEditorialPrePublicacao,
  sanitizarLogExecucao,
  calcularEstadoPublicacaoCanais,
  criarRegistroExecucaoEditorial,
  executarPublicacaoControlada,
  montarAnaliseSchwartz20,
  montarAlerta,
  selecionarAtivosContextuaisDetalhado,
  avaliarCanaisTransmissao,
  agruparEventosRelacionados,
} from '../cloudflare/diario-noticias/dado-saiu-v1316.mjs';
import { validarIntegridadeEditorial } from '../cloudflare/diario-screeners/conselho-macro-v1316.mjs';

/* ============================================================================
 * FIXTURES DE TESTE EXPLÍCITAS — FASE 3 (v1624)
 * Nenhum dado abaixo é real de produção; nenhum envio real é disparado.
 * ============================================================================ */
const FIXTURE_NOW = Date.parse('2026-12-18T13:35:00Z');

function kvMock() {
  const m = new Map();
  return {
    m,
    async get(k, tipo) {
      const v = m.get(k);
      if (v == null) return null;
      return tipo === 'json' ? JSON.parse(v) : v;
    },
    async put(k, v) { m.set(k, v); },
  };
}

function fixtureEventoValido(extra = {}) {
  return {
    id: 'fixture-us-cpi-01',
    p: 'US',
    t: 'Inflação ao consumidor (CPI) anual',
    orig: 'Inflation Rate YoY',
    em: '2026-12-18T13:30:00Z',
    coletado_em: '2026-12-18T13:32:00Z',
    per: 'Nov/2026',
    atual: 3.1,
    proj: 2.9,
    ant: 2.8,
    un: '%',
    escala: '',
    fonte: 'TradingView',
    est: { surpresa: 0.2, z: 1.4, n: 18, pequena: false, desde: '2024-01-01T13:30:00Z' },
    reacao: [
      { k: 'dxy', n: 'DXY', v: 0.38, pb: false, hora: '10:34' },
      { k: 'us2y', n: 'Treasury 2 anos', v: 7.5, pb: true, hora: '10:34' },
      { k: 'spx', n: 'S&P 500', v: -0.62, pb: false, hora: '10:34' },
    ],
    hist: {
      n: 12,
      ativos: [
        { k: 'dxy', n: 'DXY', sobe: 9, amostra: 12, mediana: 0.35, pb: false },
        { k: 'us10y', n: 'Treasury 10 anos', sobe: 8, amostra: 12, mediana: 5.2, pb: true },
      ],
    },
    ...extra,
  };
}

/* ---------- 1. Indicador principal ausente ---------- */
test('F3-01: Indicador principal ausente gera P0, BLOQUEADO e nunca substitui por zero', () => {
  const reg = fixtureEventoValido({ atual: null });
  const qd = diagnosticarQualidadeDados(reg, { agoraMs: FIXTURE_NOW });
  assert.equal(qd.rastreabilidade.valor, null, 'Ausência nunca vira 0');
  assert.equal(qd.rastreabilidade.status_validacao, 'invalido');
  assert.ok(qd.problemas.some((p) => p.codigo === 'indicador_principal_ausente'));

  const gate = avaliarGateEditorialPrePublicacao({ reg, qualidadeDados: qd, agoraMs: FIXTURE_NOW });
  assert.equal(gate.status, 'BLOQUEADO');
  assert.equal(gate.pode_publicar, false);
  assert.ok(gate.problemas.some((p) => p.codigo === 'P0_INDICADOR_PRINCIPAL_AUSENTE' && p.gravidade === 'P0'));
});

/* ---------- 2. Valor inválido ---------- */
test('F3-02: Valor não numérico/inválido gera P0_VALOR_INVALIDO e BLOQUEADO', () => {
  const reg = fixtureEventoValido({ atual: 'N/D' });
  const qd = diagnosticarQualidadeDados(reg, { agoraMs: FIXTURE_NOW });
  assert.equal(qd.rastreabilidade.valor, null);
  assert.ok(qd.problemas.some((p) => p.codigo === 'valor_invalido'));

  const gate = avaliarGateEditorialPrePublicacao({ reg, qualidadeDados: qd, agoraMs: FIXTURE_NOW });
  assert.equal(gate.status, 'BLOQUEADO');
  assert.ok(gate.problemas.some((p) => p.codigo === 'P0_VALOR_INVALIDO'));
});

/* ---------- 3. Unidade incompatível ---------- */
test('F3-03: Unidade incompatível (nível de índice com % ou mistura atual vs anterior) bloqueia (P0)', () => {
  const reg = fixtureEventoValido({ orig: 'CPI Index', t: 'CPI Index', atual: 103.6, ant: 103.1, un: '%', un_anterior: 'pts' });
  const qd = diagnosticarQualidadeDados(reg, { agoraMs: FIXTURE_NOW });
  assert.equal(qd.comparacao_direta_permitida, false);
  assert.ok(qd.problemas.some((p) => p.codigo === 'unidade_incompativel'));

  const gate = avaliarGateEditorialPrePublicacao({ reg, qualidadeDados: qd, agoraMs: FIXTURE_NOW });
  assert.equal(gate.status, 'BLOQUEADO');
  assert.ok(gate.problemas.some((p) => p.codigo === 'P0_UNIDADE_INCOMPATIVEL'));
});

/* ---------- 4. Divergência entre provedores ---------- */
test('F3-04: Divergência relevante entre provedores aciona P1 e PENDENTE DE REVISÃO', () => {
  const reg = fixtureEventoValido({
    atual: 3.1,
    fontes_alternativas: [{ fonte: 'BLS Oficial', valor: 2.8 }],
  });
  const qd = diagnosticarQualidadeDados(reg, { agoraMs: FIXTURE_NOW });
  assert.equal(qd.divergencias_fontes.length, 1);
  assert.equal(qd.divergencias_fontes[0].fonte_alternativa, 'BLS Oficial');

  const gate = avaliarGateEditorialPrePublicacao({ reg, qualidadeDados: qd, agoraMs: FIXTURE_NOW });
  assert.equal(gate.status, 'PENDENTE DE REVISÃO');
  assert.equal(gate.pode_publicar, false);
  assert.ok(gate.problemas.some((p) => p.codigo === 'P1_DIVERGENCIA_PROVEDORES' && p.gravidade === 'P1'));
});

/* ---------- 5. Dado desatualizado ---------- */
test('F3-05: Dado desatualizado diferencia coleta/divulgação/referência e aciona P1_FONTE_DESATUALIZADA', () => {
  const reg = fixtureEventoValido({
    coletado_em: '2026-12-17T12:00:00Z', // > 24h atrás
  });
  const qd = diagnosticarQualidadeDados(reg, { agoraMs: FIXTURE_NOW, limiteDesatualizacaoMs: 6 * 3600e3 });
  assert.equal(qd.diferenciacao_temporal.desatualizado, true);
  assert.equal(qd.diferenciacao_temporal.data_referencia_economica, 'Nov/2026');
  assert.notEqual(qd.diferenciacao_temporal.horario_coleta, qd.diferenciacao_temporal.data_divulgacao);

  const gate = avaliarGateEditorialPrePublicacao({ reg, qualidadeDados: qd, agoraMs: FIXTURE_NOW });
  assert.equal(gate.status, 'PENDENTE DE REVISÃO');
  assert.ok(gate.problemas.some((p) => p.codigo === 'P1_FONTE_DESATUALIZADA'));
});

/* ---------- 6. Revisão de valor anterior ---------- */
test('F3-06: Revisão de valor anterior é preservada na rastreabilidade e na matriz de cobertura sem bloquear', () => {
  const reg = fixtureEventoValido({
    ant: 2.9,
    ant_original: 2.7,
    histBruto: [{ em: '2026-11-18T13:30:00Z', atual: 2.7, proj: 2.7 }],
  });
  const qd = diagnosticarQualidadeDados(reg, { histBruto: reg.histBruto, agoraMs: FIXTURE_NOW });
  assert.equal(qd.rastreabilidade.existe_revisao, true);
  assert.equal(qd.rastreabilidade.revisao_detalhes.anterior_original, 2.7);
  assert.equal(qd.rastreabilidade.revisao_detalhes.anterior_revisado, 2.9);

  const s20 = montarAnaliseSchwartz20(reg);
  assert.equal(s20.matriz_cobertura.preservacao.revisao_identificada, true);
});

/* ---------- 7. Evento simultâneo ---------- */
test('F3-07: Evento simultâneo ignorado na análise aciona P1; quando ponderado, aprova sem bloqueio', () => {
  const reg = fixtureEventoValido({
    eventos_concorrentes: [{ id: 'ev-2', p: 'US', t: 'Vendas no Varejo', em: '2026-12-18T13:30:00Z' }],
    leitura: {
      texto: 'A inflação veio acima do consenso e os juros subiram em resposta direta ao CPI.',
      interpretacao: 'A surpresa altista pressiona o Fed.',
      conclusao: 'O mercado precifica juros mais altos por mais tempo.',
    },
  });
  // Sem contraponto Munger mencionando simultâneo -> P1
  const gateSemMencao = avaliarGateEditorialPrePublicacao({ reg, s20: { interpretacao: reg.leitura.interpretacao, conclusao: reg.leitura.conclusao }, agoraMs: FIXTURE_NOW });
  assert.ok(gateSemMencao.problemas.some((p) => p.codigo === 'P1_EVENTO_SIMULTANEO_NAO_CONSIDERADO'));
  assert.equal(gateSemMencao.status, 'PENDENTE DE REVISÃO');

  // Com s20 completo (que inclui Munger registrando eventos simultâneos) -> aprovado
  const s20 = montarAnaliseSchwartz20(reg);
  const gateComMunger = avaliarGateEditorialPrePublicacao({ reg, s20, agoraMs: FIXTURE_NOW });
  assert.equal(gateComMunger.problemas.some((p) => p.codigo === 'P1_EVENTO_SIMULTANEO_NAO_CONSIDERADO'), false);
  assert.equal(s20.matriz_cobertura.preservacao.eventos_simultaneos_associados, true);
});

/* ---------- 8. Ausência de cotação ---------- */
test('F3-08: Ausência de cotação sinaliza P1 não bloqueante (APROVADO COM RESSALVAS) e registra descarte explícito', () => {
  const reg = fixtureEventoValido({
    reacao: [],
    reacao_detalhada: {
      validos: [],
      descartados: [
        { k: 'dxy', n: 'DXY', status: 'sem_dados', motivo: 'cotacao_ausente' },
        { k: 'us2y', n: 'Treasury 2 anos', status: 'sem_dados', motivo: 'cotacao_ausente' },
      ],
    },
  });
  const mc = construirMatrizCoberturaRelatorio(reg);
  assert.ok(mc.dados_descartados.some((d) => d.item === 'dxy' && d.motivo === 'cotacao_ausente'));
  assert.equal(mc.descarte_silencioso_detectado, false);

  const gate = avaliarGateEditorialPrePublicacao({ reg, matrizCobertura: mc, agoraMs: FIXTURE_NOW });
  assert.equal(gate.status, 'APROVADO COM RESSALVAS');
  assert.equal(gate.pode_publicar, true);
  assert.ok(gate.problemas.some((p) => p.codigo === 'P1_ATIVO_RELEVANTE_SEM_COTACAO'));
  assert.ok(gate.ressalvas_visiveis.length > 0);
});

/* ---------- 9. Histórico insuficiente ---------- */
test('F3-09: Histórico insuficiente (< 5) tratado como evidência robusta aciona P1; com trava adequada passa', () => {
  const reg = fixtureEventoValido({
    hist: { n: 3, ativos: [{ k: 'dxy', n: 'DXY', sobe: 3, amostra: 3, mediana: 0.4, pb: false }] },
    leitura: {
      texto: 'O dado veio acima do consenso e possui evidência robusta no histórico recente.',
      conclusao: 'O comportamento está comprovado historicamente.',
    },
  });
  const gateRuim = avaliarGateEditorialPrePublicacao({ reg, s20: { historico: '3 de 3 subiram.' }, agoraMs: FIXTURE_NOW });
  assert.equal(gateRuim.status, 'PENDENTE DE REVISÃO');
  assert.ok(gateRuim.problemas.some((p) => p.codigo === 'P1_HISTORICO_INSUFICIENTE_INADEQUADO'));

  const regBom = fixtureEventoValido({
    hist: { n: 3, ativos: [{ k: 'dxy', n: 'DXY', sobe: 3, amostra: 3, mediana: 0.4, pb: false }] },
  });
  const s20Bom = montarAnaliseSchwartz20(regBom);
  assert.match(s20Bom.historico, /amostra insuficiente/i);
  const gateBom = avaliarGateEditorialPrePublicacao({ reg: regBom, s20: s20Bom, agoraMs: FIXTURE_NOW });
  assert.equal(gateBom.problemas.some((p) => p.codigo === 'P1_HISTORICO_INSUFICIENTE_INADEQUADO'), false);
});

/* ---------- 10. Conclusão contraditória ---------- */
test('F3-10: Contradição entre valor divulgado e interpretação/conclusão aciona P0 e BLOQUEADO', () => {
  const reg = fixtureEventoValido({
    atual: 3.4,
    proj: 2.9,
    est: { surpresa: 0.5, z: 2.1, n: 18, pequena: false },
    leitura: {
      texto: 'O CPI veio abaixo do consenso e mostra alívio imediato para o banco central.',
      interpretacao: 'A surpresa negativa reduz pressão sobre os juros.',
      conclusao: 'Com o dado abaixo do esperado, o dólar tende a recuar.',
    },
  });
  const gate = avaliarGateEditorialPrePublicacao({ reg, agoraMs: FIXTURE_NOW });
  assert.equal(gate.status, 'BLOQUEADO');
  assert.ok(gate.problemas.some((p) => p.codigo === 'P0_CONTRADICAO_VALOR_INTERPRETACAO'));
});

/* ---------- 11. Texto truncado ---------- */
test('F3-11: Texto truncado sem pontuação terminal é barrado em validarIntegridadeEditorial e no Gate (P0)', () => {
  const leituraTrunc = { texto: 'O CPI dos Estados Unidos surpreendeu para cima e os Treasuries de 2 anos aceleraram para' };
  const ie = validarIntegridadeEditorial(leituraTrunc);
  assert.equal(ie.ok, false);
  assert.equal(ie.status, 'BLOQUEADO');
  assert.equal(ie.temP0, true);

  const reg = fixtureEventoValido({ leitura: leituraTrunc });
  const gate = avaliarGateEditorialPrePublicacao({ reg, agoraMs: FIXTURE_NOW });
  assert.equal(gate.status, 'BLOQUEADO');
  assert.ok(gate.problemas.some((p) => p.codigo === 'P0_TEXTO_ESSENCIAL_TRUNCADO'));
});

/* ---------- 12. HTML inválido ---------- */
test('F3-12: HTML inválido (tag aberta/desbalanceada ou tabela quebrada) gera P0_HTML_INVALIDO', () => {
  const htmlQuebrado = '<b>CPI EUA</b>\nAtual: <code>3,10%</code>\n<b>INTERPRETAÇÃO\nTexto sem fechar tag.';
  const ap = validarApresentacaoCanal(htmlQuebrado, 'telegram');
  assert.equal(ap.ok, false);
  assert.ok(ap.problemas.some((p) => p.codigo === 'html_invalido'));

  const tabelaQuebrada = '<table><tr><td>CPI</td><td>3,10%</tr></table>';
  const apTab = validarApresentacaoCanal(tabelaQuebrada, 'html');
  assert.equal(apTab.ok, false);
  assert.ok(apTab.problemas.some((p) => p.codigo === 'tabela_quebrada' || p.codigo === 'html_invalido'));

  const gate = avaliarGateEditorialPrePublicacao({ reg: fixtureEventoValido(), telegramHtml: htmlQuebrado, agoraMs: FIXTURE_NOW });
  assert.equal(gate.status, 'BLOQUEADO');
  assert.ok(gate.problemas.some((p) => p.codigo === 'P0_HTML_INVALIDO'));
});

/* ---------- 13. PDF incompleto ---------- */
test('F3-13: PDF incompleto (0 páginas ou blocos ausentes) gera P0_PDF_INCOMPLETO e BLOQUEADO', () => {
  const pdfRuim = {
    paginas: 0,
    bytes: 50,
    texto: 'curto',
    blocos_esperados: ['FATO', 'INTERPRETAÇÃO', 'CONCLUSÃO', 'MUNGER'],
    blocos_presentes: ['FATO'],
  };
  const ap = validarApresentacaoCanal(pdfRuim, 'pdf');
  assert.equal(ap.ok, false);
  assert.ok(ap.problemas.some((p) => p.codigo === 'pdf_incompleto'));

  const gate = avaliarGateEditorialPrePublicacao({ reg: fixtureEventoValido(), pdf: pdfRuim, agoraMs: FIXTURE_NOW });
  assert.equal(gate.status, 'BLOQUEADO');
  assert.ok(gate.problemas.some((p) => p.codigo === 'P0_PDF_INCOMPLETO'));
});

/* ---------- 14. Divergência entre PDF e Telegram ---------- */
test('F3-14: Divergência econômica entre PDF e Telegram gera P0_DIVERGENCIA_PDF_TELEGRAM e bloqueia', () => {
  const reg = fixtureEventoValido({ atual: 3.1, proj: 2.9, ant: 2.8 });
  const telegramHtml = montarAlerta(reg, FIXTURE_NOW);
  const pdfDivergente = {
    paginas: 2,
    bytes: 4200,
    atual: 2.7, // diverge de 3.1 no Telegram/Canônico!
    consenso: 2.9,
    anterior: 2.8,
    texto: 'Relatório completo do CPI dos Estados Unidos com análise macroeconômica detalhada e contraponto Munger.',
  };
  const cc = validarConsistenciaCanais({ canonico: reg, telegramHtml, pdf: pdfDivergente });
  assert.equal(cc.ok, false);
  assert.ok(cc.divergencias.some((d) => d.codigo === 'divergencia_pdf_telegram' && d.campo === 'atual'));

  const gate = avaliarGateEditorialPrePublicacao({ reg, telegramHtml, pdf: pdfDivergente, consistenciaCanais: cc, agoraMs: FIXTURE_NOW });
  assert.equal(gate.status, 'BLOQUEADO');
  assert.ok(gate.problemas.some((p) => p.codigo === 'P0_DIVERGENCIA_PDF_TELEGRAM'));
});

/* ---------- 15. Falha de envio ao Telegram (Publicação Parcial + Recuperação sem duplicar) ---------- */
test('F3-15: Falha no Telegram marca publicado_parcialmente (nunca integral) e recuperação reenvia só Telegram', async () => {
  const env = { NEWS_CACHE: kvMock(), TELEGRAM_BOT_TOKEN: 'bot123456:SECRET_TOKEN_TESTE', TELEGRAM_CHAT_ID: '99999' };
  const reg = fixtureEventoValido();
  let pdfCalls = 0;
  const gerarPdf = async () => {
    pdfCalls++;
    return { paginas: 2, bytes: 5100, atual: 3.1, consenso: 2.9, anterior: 2.8, texto: 'Relatório PDF completo do CPI americano com FATO, INTERPRETAÇÃO, REAÇÃO, CONCLUSÃO e MUNGER.' };
  };
  const fFalha = async () => new Response(JSON.stringify({ ok: false, description: 'Bad Gateway' }), { status: 502 });

  const r1 = await executarPublicacaoControlada({ reg, env, f: fFalha, ms: FIXTURE_NOW, gerarPdf });
  assert.equal(r1.estado_publicacao, ESTADOS_PUBLICACAO.PUBLICADO_PARCIALMENTE);
  assert.equal(r1.canais.telegram.ok, false);
  assert.equal(r1.canais.pdf.ok, true);
  assert.equal(r1.canais.app_kv.ok, true);
  assert.equal(pdfCalls, 1);

  // Recuperação: Telegram volta a funcionar -> NÃO gera PDF de novo, conclui Telegram e vira publicado_integralmente
  let telCalls = 0;
  const fOk = async () => {
    telCalls++;
    return new Response(JSON.stringify({ ok: true, result: { message_id: 777 } }));
  };
  const r2 = await executarPublicacaoControlada({ reg: fixtureEventoValido(), env, f: fOk, ms: FIXTURE_NOW + 60e3, gerarPdf });
  assert.equal(r2.estado_publicacao, ESTADOS_PUBLICACAO.PUBLICADO_INTEGRALMENTE);
  assert.equal(telCalls, 1);
  assert.equal(pdfCalls, 1, 'PDF já concluído não deve ser regenerado na recuperação');
  assert.equal(r2.canais.pdf.reutilizado_recuperacao, true);

  // Verifica sanitização de segredos nos logs
  const logs = await env.NEWS_CACHE.get('diario:schwartz:logs:v1', 'json');
  assert.ok(Array.isArray(logs) && logs.length >= 2);
  assert.equal(JSON.stringify(logs).includes('SECRET_TOKEN_TESTE'), false, 'Logs nunca devem conter tokens');
});

/* ---------- 16. Falha na geração de PDF (Telegram OK, PDF falhou -> parcial) ---------- */
test('F3-16: Falha na geração de PDF com Telegram OK registra publicado_parcialmente e recupera só o PDF', async () => {
  const env = { NEWS_CACHE: kvMock(), TELEGRAM_BOT_TOKEN: 'x', TELEGRAM_CHAT_ID: '1' };
  let telCalls = 0;
  const fOk = async () => {
    telCalls++;
    return new Response(JSON.stringify({ ok: true, result: { message_id: 888 } }));
  };
  const gerarPdfFalha = async () => { throw new Error('Falha de renderização PDF'); };

  const r1 = await executarPublicacaoControlada({ reg: fixtureEventoValido(), env, f: fOk, ms: FIXTURE_NOW, gerarPdf: gerarPdfFalha });
  assert.equal(r1.estado_publicacao, ESTADOS_PUBLICACAO.PUBLICADO_PARCIALMENTE);
  assert.equal(r1.canais.telegram.ok, true);
  assert.equal(r1.canais.pdf.ok, false);
  assert.equal(telCalls, 1);

  // Recuperação do PDF sem reenviar Telegram!
  const gerarPdfOk = async () => ({
    paginas: 2, bytes: 4800, atual: 3.1, consenso: 2.9, anterior: 2.8,
    texto: 'Relatório PDF completo do CPI americano com FATO, INTERPRETAÇÃO, REAÇÃO, CONCLUSÃO e MUNGER.',
  });
  const r2 = await executarPublicacaoControlada({ reg: fixtureEventoValido(), env, f: fOk, ms: FIXTURE_NOW + 60e3, gerarPdf: gerarPdfOk });
  assert.equal(r2.estado_publicacao, ESTADOS_PUBLICACAO.PUBLICADO_INTEGRALMENTE);
  assert.equal(telCalls, 1, 'Telegram já enviado não pode ser duplicado na recuperação do PDF');
  assert.equal(r2.canais.telegram.reutilizado_recuperacao, true);
  assert.equal(r2.canais.pdf.ok, true);
});

/* ---------- 17. Reprocessamento do mesmo evento (idempotência) + atualização de valor ---------- */
test('F3-17: Reprocessamento do mesmo evento não duplica envios; atualização de valor republica', async () => {
  const env = { NEWS_CACHE: kvMock(), TELEGRAM_BOT_TOKEN: 'x', TELEGRAM_CHAT_ID: '1' };
  let telCalls = 0;
  const fOk = async () => {
    telCalls++;
    return new Response(JSON.stringify({ ok: true, result: { message_id: 100 + telCalls } }));
  };

  const r1 = await executarPublicacaoControlada({ reg: fixtureEventoValido(), env, f: fOk, ms: FIXTURE_NOW });
  assert.equal(r1.estado_publicacao, ESTADOS_PUBLICACAO.PUBLICADO_INTEGRALMENTE);
  assert.equal(telCalls, 1);

  // Reprocessamento idêntico
  const r2 = await executarPublicacaoControlada({ reg: fixtureEventoValido(), env, f: fOk, ms: FIXTURE_NOW + 120e3 });
  assert.equal(r2.status, 'ja_publicado');
  assert.equal(r2.duplicado_evitado, true);
  assert.equal(telCalls, 1, 'Reprocessamento idêntico não pode duplicar envio');

  // Evento atualizado (novo valor 3.2 em vez de 3.1) -> republica conteúdo novo
  const r3 = await executarPublicacaoControlada({ reg: fixtureEventoValido({ atual: 3.2 }), env, f: fOk, ms: FIXTURE_NOW + 240e3 });
  assert.equal(r3.estado_publicacao, ESTADOS_PUBLICACAO.PUBLICADO_INTEGRALMENTE);
  assert.equal(telCalls, 2, 'Evento revisado/atualizado deve publicar nova versão');
});

/* ---------- 18. Tentativa de publicação de relatório bloqueado ---------- */
test('F3-18: Tentativa de publicação de relatório bloqueado recusa envio ao Telegram e registra log sanitizado', async () => {
  const env = { NEWS_CACHE: kvMock(), TELEGRAM_BOT_TOKEN: 'bot999:SUPER_SECRET_KEY', TELEGRAM_CHAT_ID: '1' };
  let telCalls = 0;
  const fSpy = async () => {
    telCalls++;
    return new Response(JSON.stringify({ ok: true, result: { message_id: 1 } }));
  };

  const regBloq = fixtureEventoValido({ atual: null }); // P0_INDICADOR_PRINCIPAL_AUSENTE
  const res = await executarPublicacaoControlada({ reg: regBloq, env, f: fSpy, ms: FIXTURE_NOW });
  assert.equal(res.status, 'bloqueado');
  assert.equal(res.estado_publicacao, ESTADOS_PUBLICACAO.BLOQUEADO);
  assert.equal(telCalls, 0, 'Relatório bloqueado NUNCA pode ser enviado ao Telegram');
  assert.ok(res.log.motivos_bloqueio.length > 0);
  assert.equal(sanitizarLogExecucao({ token: 'abc', msg: 'bot12345:ABCDEFGHIJKLMN' }).token, '[REDACTED]');
  assert.equal(sanitizarLogExecucao({ msg: 'bot12345:ABCDEFGHIJKLMN' }).msg, 'bot[REDACTED]');
});

/* ---------- Casos Japoneses (Regressão Fases 1 + 2 integrados à Fase 3) ---------- */
test('F3-JP: Os 4 casos japoneses de CPI passam íntegros por rastreabilidade, cobertura, seleção dinâmica e gate', () => {
  const em = '2026-12-17T23:30:00Z';
  const casosJp = [
    { id: 'jp-1', p: 'JP', t: 'CPI ex Fresh Food', orig: 'CPI ex Fresh Food', em, atual: 103.7, ant: 102.9, proj: null, un: '', escala: '' },
    { id: 'jp-2', p: 'JP', t: 'CPI Index', orig: 'CPI Index', em, atual: 103.6, ant: 103.1, proj: null, un: '', escala: '' },
    { id: 'jp-3', p: 'JP', t: 'CPI ex Fresh Food and Energy MoM', orig: 'CPI ex Fresh Food and Energy MoM', em, atual: 0.0, ant: 0.68, proj: null, un: '%', escala: '' },
    { id: 'jp-4', p: 'JP', t: 'CPI s.a. MoM', orig: 'CPI s.a. MoM', em, atual: 0.5, ant: 0.4, proj: null, un: '%', escala: '' },
  ];

  // Agrupamento preservado (4 CPIs japoneses -> 1 lote)
  const grupos = agruparEventosRelacionados(casosJp);
  assert.equal(grupos.length, 1);
  assert.equal(grupos[0].principal.id, 'jp-2');

  for (const c of casosJp) {
    const qd = diagnosticarQualidadeDados(c, { agoraMs: Date.parse('2026-12-17T23:35:00Z') });
    assert.equal(qd.resumo.tem_critico, false, `${c.id} não deve ter erro crítico`);
    const sel = selecionarAtivosContextuaisDetalhado(c);
    assert.ok(sel.selecionados.some((a) => a.k === 'usdjpy'), `${c.id} deve selecionar USD/JPY`);
    const canais = avaliarCanaisTransmissao(c, [{ k: 'usdjpy', n: 'USD/JPY', v: -0.45 }]);
    assert.ok(canais.canais.length > 0);
    const s20 = montarAnaliseSchwartz20({ ...c, selecao_ativos: sel, canais_transmissao: canais });
    assert.equal(s20.matriz_cobertura.preservacao.selecao_contextual_fase2_preservada, true);
    const gate = avaliarGateEditorialPrePublicacao({ reg: c, s20, agoraMs: Date.parse('2026-12-17T23:35:00Z') });
    assert.equal(gate.pode_publicar, true, `${c.id} deve ser aprovado (com ressalvas por falta de consenso)`);
  }
});
