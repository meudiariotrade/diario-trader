/**
 * v1421 — Global Intelligence Layer (GIL): Infraestrutura Global de Internet para TODAS as IAs
 * e Integração do Conselho Liderado pela Áurea.
 *
 * Reutiliza integralmente o núcleo de adaptadores, hierarquia de fontes (Nível 1/2/3),
 * segurança anti-SSRF/anti-prompt-injection e monitoramento de `schwartz-web-research-v1421.mjs`,
 * sem duplicar infraestrutura nem alterar personalidades/prompts existentes.
 */

import {
  VERSAO_SCHWARTZ_2,
  criarMotorWebResearch,
  criarHashCurto,
  planejarConsultaPesquisa,
  detectarContradicoes,
  mensagemSemNoticiaRelevante,
} from './schwartz-web-research-v1421.mjs';

export const VERSAO_GIL = VERSAO_SCHWARTZ_2;

/* ============================================================================
 * 1. HIERARQUIA OFICIAL DO CONSELHO (PRESERVANDO TODAS AS IAs E ESPECIALIDADES)
 * ============================================================================ */

export const PERFIS_CONSELHO = Object.freeze({
  aurea: {
    id: 'aurea',
    nome: 'Áurea',
    papel: 'Conselheira-Chefe · Coordenação Estratégica',
    hierarquia: 'chefe',
    focoPesquisa: 'visão estratégica consolidada fatos relevantes balanço macro riscos',
    fontesPrioritarias: ['CVM', 'SEC', 'RI', 'BCB', 'Fed', 'Reuters', 'Bloomberg'],
  },
  graham: {
    id: 'graham',
    nome: 'Graham',
    papel: 'Analista Fundamentalista',
    hierarquia: 'especialista',
    focoPesquisa: 'balanço resultado trimestral DFP ITR 10-K 10-Q valuation dividendos dívida ROE ROIC',
    fontesPrioritarias: ['CVM', 'SEC', 'RI', 'B3'],
  },
  helmer: {
    id: 'helmer',
    nome: 'Helmer',
    papel: 'Estratégia & 7 Powers',
    hierarquia: 'especialista',
    focoPesquisa: 'vantagem competitiva market share concorrentes poder de preço fosso estratégia',
    fontesPrioritarias: ['RI', 'CVM', 'SEC', 'Financial Times', 'Bloomberg'],
  },
  livermore: {
    id: 'livermore',
    nome: 'Livermore',
    papel: 'Estrategista Técnico & Fluxo',
    hierarquia: 'especialista',
    focoPesquisa: 'fluxo volume catalisador curto prazo opções liquidez comportamento de mercado',
    fontesPrioritarias: ['B3', 'CFTC', 'Reuters', 'Bloomberg', 'CNBC'],
  },
  munger: {
    id: 'munger',
    nome: 'Munger',
    papel: 'Crítico de Teses & Riscos',
    hierarquia: 'especialista',
    focoPesquisa: 'riscos processo investigação CADE CVM SEC multa governança fragilidades contradições',
    fontesPrioritarias: ['CVM', 'SEC', 'RI', 'Reuters', 'Valor Econômico'],
  },
  markowitz: {
    id: 'markowitz',
    nome: 'Markowitz',
    papel: 'Gestor de Carteira & Risco',
    hierarquia: 'especialista',
    focoPesquisa: 'volatilidade correlação risco setorial alocação dividendos crédito duration',
    fontesPrioritarias: ['B3', 'BCB', 'Tesouro Nacional', 'Fed', 'Bloomberg'],
  },
  schwartz: {
    id: 'schwartz',
    nome: 'Schwartz',
    papel: 'Economista Macro & Política Monetária',
    hierarquia: 'especialista',
    focoPesquisa: 'juros Selic Copom Federal Reserve FOMC inflação IPCA CPI payroll PIB câmbio commodities',
    fontesPrioritarias: ['BCB', 'Federal Reserve', 'IBGE', 'BLS', 'BEA', 'FRED'],
  },
  dalio: {
    id: 'dalio',
    nome: 'Dalio',
    papel: 'Geopolítica, Macro Estrutural & Dívida',
    hierarquia: 'especialista',
    focoPesquisa: 'geopolítica dívida pública fiscal tarifas China EUA sanções energia cadeias globais',
    fontesPrioritarias: ['FMI', 'Banco Mundial', 'OCDE', 'Treasury', 'BCB', 'Financial Times'],
  },
  dow: {
    id: 'dow',
    nome: 'Dow',
    papel: 'Mentor de Estudos & Metodologia',
    hierarquia: 'especialista',
    focoPesquisa: 'conceito histórico metodologia ciclo de mercado teoria de Dow referência técnica',
    fontesPrioritarias: ['B3', 'CVM', 'SEC', 'Federal Reserve'],
  },
  mesa_redonda: {
    id: 'mesa_redonda',
    nome: 'Mesa Redonda',
    papel: 'Debate 3 em 1 (Fundamentos × Crítica × Estratégia)',
    hierarquia: 'debate',
    focoPesquisa: 'balanço riscos estratégia macro catalisadores',
    fontesPrioritarias: ['CVM', 'SEC', 'RI', 'BCB', 'Fed', 'Reuters'],
  },
});

export const MODULOS_APLICATIVO = Object.freeze([
  'aurea_conselho',
  'schwartz',
  'research',
  'screener_br',
  'screener_us',
  'bom_dia_mercado',
  'diario_trade',
  'carteira',
  'radio_pregao',
]);

/* ============================================================================
 * 2. CLASSIFICAÇÃO DO TIPO DE INFORMAÇÃO (FATO OFICIAL ≠ JORNALÍSTICO ≠ IA)
 * ============================================================================ */

export function classificarTipoInformacao(evidencia) {
  if (!evidencia) return 'interpretacao_ia';
  const texto = `${evidencia.titulo || ''} ${evidencia.resumo || ''}`;
  if (evidencia.nivel_confiabilidade === 1) return 'oficial';
  if (/\b(consenso|estimativa|proje[çc][ãa]o|guidance\s+esperado|consensus|estimate|forecast)\b/i.test(texto)) {
    return 'estimativa';
  }
  if (/\b(opini[ãa]o|analista\s+recomenda|avalia\s+que|na\s+vis[ãa]o\s+do|column|opinion|editorial)\b/i.test(texto)) {
    return 'opiniao';
  }
  if (evidencia.nivel_confiabilidade === 2) return 'jornalistico';
  return 'opiniao';
}

/* ============================================================================
 * 3. SELEÇÃO INTELIGENTE DE ESPECIALISTAS PELA ÁUREA E ROTEAMENTO DE EVENTOS
 * ============================================================================ */

export function selecionarEspecialistasParaPergunta(pergunta, opts = {}) {
  if (Array.isArray(opts.especialistas) && opts.especialistas.length) {
    return opts.especialistas.filter((id) => Boolean(PERFIS_CONSELHO[id]) && id !== 'aurea');
  }
  const q = String(pergunta || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const plano = planejarConsultaPesquisa(pergunta, opts);
  const escolhidos = new Set();

  if (plano.ativo || /\b(empresa|acao|acoes|balanco|valuation|lucro|receita|dividendo|fundamental)\b/.test(q)) {
    escolhidos.add('graham');
    escolhidos.add('munger');
  }
  if (/\b(fosso|moat|concorren|estrategia|vantagem competitiva|7 powers|helmer|setor|mercado)\b/.test(q)) {
    escolhidos.add('helmer');
  }
  if (/\b(grafico|tecnic|fluxo|tendencia|suporte|resistencia|opcoes|timing|entrada|stop|livermore)\b/.test(q)) {
    escolhidos.add('livermore');
  }
  if (/\b(carteira|portfolio|alocacao|diversific|risco|peso|correlacao|markowitz)\b/.test(q)) {
    escolhidos.add('markowitz');
  }
  if (plano.ehMacro || /\b(fed|copom|selic|juros|inflacao|ipca|cpi|payroll|pib|dolar|cambio|petroleo|minerio|schwartz)\b/.test(q)) {
    escolhidos.add('schwartz');
  }
  if (/\b(geopolitic|china|eua|guerra|tarifa|sancoes|divida publica|fiscal|dalio)\b/.test(q)) {
    escolhidos.add('dalio');
  }
  if (/\b(conceito|explique|estudar|cnpi|teoria de dow|como funciona|dow)\b/.test(q)) {
    escolhidos.add('dow');
  }

  // Fallback equilibrado para investigação empresarial ampla sem obrigar todos os 8
  if (!escolhidos.size) {
    escolhidos.add('schwartz');
    escolhidos.add('graham');
    escolhidos.add('munger');
  } else if (plano.ativo && escolhidos.size < 3) {
    escolhidos.add('helmer');
  }

  return [...escolhidos].slice(0, Number(opts.maxEspecialistas) || 5);
}

export function rotearEventoParaConselho(alerta) {
  const cat = String(alerta?.categoria || '').toLowerCase();
  const destinos = new Set(['aurea']);
  if (cat === 'macro_monetario') {
    destinos.add('schwartz');
    destinos.add('dalio');
    destinos.add('markowitz');
  } else if (cat === 'fusao_aquisicao' || cat === 'guidance_resultado' || cat === 'proventos_capital') {
    destinos.add('graham');
    destinos.add('munger');
    destinos.add('helmer');
    destinos.add('markowitz');
  } else if (cat === 'regulatorio_juridico' || cat === 'mudanca_gestao') {
    destinos.add('munger');
    destinos.add('graham');
    destinos.add('helmer');
  } else {
    destinos.add('schwartz');
    destinos.add('graham');
  }
  return [...destinos];
}

/* ============================================================================
 * 4. GLOBAL INTELLIGENCE LAYER (BARRAMENTO COMPARTILHADO + COORDENAÇÃO ÁUREA)
 * ============================================================================ */

export function criarGlobalIntelligenceLayer(config = {}) {
  const motorBase = config.motorBase || criarMotorWebResearch(config);
  const ttlPadraoMs = Number(config.ttlPadraoMs) || 15 * 60 * 1000;
  const nowFn = config.nowFn || (() => Date.now());
  const barramento = new Map(); // chave -> registro compartilhado com TTL e rastreabilidade
  const auditoria = [];

  function registrarAuditoria(entry) {
    auditoria.unshift({
      id: 'aud_' + nowFn().toString(36) + '_' + Math.random().toString(36).slice(2, 5),
      ts: new Date(nowFn()).toISOString(),
      ...entry,
    });
    if (auditoria.length > 200) auditoria.length = 200;
  }

  /**
   * v1531: o barramento é isolado por ativo. Além da chave (ativo|mercado|pergunta), o registro precisa ter sido
   * produzido para o MESMO ativo (ou ambos sem ativo = pesquisa macro), e nenhuma evidência pode ser de outro ativo.
   */
  function buscarNoBarramento(chave, agenteConsumidor, plano = null) {
    const item = barramento.get(chave);
    if (!item) return null;
    if (plano) {
      const ativoPedido = plano.ativo ? String(plano.ativo).toUpperCase() : null;
      const ativoRegistro = item.ativo ? String(item.ativo).toUpperCase() : null;
      const evidenciaDeOutro = (item.evidencias || []).some((e) => e.ativo_associado && ativoPedido && String(e.ativo_associado).toUpperCase() !== ativoPedido);
      if (ativoPedido !== ativoRegistro || (!ativoPedido && (item.evidencias || []).some((e) => e.ativo_associado)) || evidenciaDeOutro) return null;
    }
    if (nowFn() > item.expira_em_ms) {
      // Nunca reutiliza dado vencido!
      barramento.delete(chave);
      return null;
    }
    if (!item.compartilhado_com.includes(agenteConsumidor)) {
      item.compartilhado_com.push(agenteConsumidor);
    }
    return item;
  }

  /**
   * Qualquer IA do Conselho (ou módulo do app) pode pesquisar diretamente na internet,
   * mantendo sua especialidade e aproveitando evidências válidas (não vencidas) do barramento.
   */
  async function pesquisarComoAgente(agenteId, pergunta, opts = {}) {
    const idNorm = String(agenteId || 'aurea').toLowerCase();
    const perfil = PERFIS_CONSELHO[idNorm] || {
      id: idNorm,
      nome: idNorm,
      papel: 'Agente do Aplicativo',
      hierarquia: 'modulo',
      focoPesquisa: '',
      fontesPrioritarias: [],
    };
    const plano = planejarConsultaPesquisa(pergunta, opts);
    const chaveBase = criarHashCurto(`${plano.ativo || ''}|${plano.mercado}|${plano.pergunta}`);
    const ttlMs = Number(opts.ttlMs) || ttlPadraoMs;

    // Reaproveita pesquisa fresca de outra IA somente se não vencida e não forçada nova busca
    if (!opts.forcarNovaPesquisa) {
      const compartilhado = buscarNoBarramento(chaveBase, perfil.id, plano);
      if (compartilhado) {
        registrarAuditoria({
          solicitado_por: perfil.id,
          origem_dado: compartilhado.solicitado_por,
          reutilizado_barramento: true,
          pergunta: plano.pergunta,
          ativo: plano.ativo,
          fontes_consultadas: compartilhado.evidencias.map((e) => e.fonte),
          total_evidencias: compartilhado.evidencias.length,
          compartilhado_com: [...compartilhado.compartilhado_com],
        });
        return {
          ...compartilhado.resultado,
          agente: perfil,
          reutilizado_do_barramento: true,
          pesquisa_original_por: compartilhado.solicitado_por,
          aviso_origem: `Evidências verificadas reutilizadas de ${compartilhado.solicitado_por} (válidas até ${compartilhado.expira_em}); interpretação permanece independente sob a lente de ${perfil.nome}.`,
          conclusao_especialista: montarConclusaoEspecialista(perfil, compartilhado.evidencias, plano),
        };
      }
    }

    // Pesquisa própria especializada na internet (com fallback gracioso se internet/provedor falhar)
    const consultaEspecializada = perfil.focoPesquisa && !opts.consultaLiteral
      ? `${plano.pergunta} ${perfil.focoPesquisa.split(' ').slice(0, 4).join(' ')}`.trim()
      : plano.pergunta;

    let resultado;
    try {
      resultado = await motorBase.investigar(consultaEspecializada, {
        ...opts,
        ativo: plano.ativo || opts.ativo,
      });
    } catch (err) {
      registrarAuditoria({
        solicitado_por: perfil.id,
        pergunta: plano.pergunta,
        ativo: plano.ativo,
        erro: String(err?.message || err).slice(0, 140),
      });
      return {
        versao: VERSAO_GIL,
        agente: perfil,
        pergunta: plano.pergunta,
        ativo: plano.ativo,
        degradado: true,
        erro: String(err?.message || err).slice(0, 140),
        evidencias: [],
        fontes_oficiais: [],
        grau_confianca: 'baixa',
        conclusao_especialista: `${perfil.nome} não conseguiu acessar fontes externas neste momento; nenhum dado foi inventado.`,
      };
    }

    const evidenciasTipadas = (resultado.evidencias || []).map((ev) => ({
      ...ev,
      tipo_informacao: classificarTipoInformacao(ev),
      coletado_por: perfil.id,
    }));

    const resultadoFinal = {
      ...resultado,
      pergunta: plano.pergunta,
      evidencias: evidenciasTipadas,
      fontes_oficiais: evidenciasTipadas.filter((e) => e.tipo_informacao === 'oficial'),
      agente: perfil,
      reutilizado_do_barramento: false,
      pesquisa_original_por: perfil.id,
      conclusao_especialista: montarConclusaoEspecialista(perfil, evidenciasTipadas, plano),
    };

    // Publica no barramento compartilhado (apenas evidências validadas, nunca como fato absoluto)
    const expiraMs = nowFn() + ttlMs;
    const registroBus = {
      chave: chaveBase,
      ativo: plano.ativo || null,
      solicitado_por: perfil.id,
      consultado_em: new Date(nowFn()).toISOString(),
      expira_em_ms: expiraMs,
      expira_em: new Date(expiraMs).toISOString(),
      evidencias: evidenciasTipadas,
      resultado: resultadoFinal,
      compartilhado_com: [perfil.id],
    };
    barramento.set(chaveBase, registroBus);

    registrarAuditoria({
      solicitado_por: perfil.id,
      origem_dado: perfil.id,
      reutilizado_barramento: false,
      pergunta: plano.pergunta,
      ativo: plano.ativo,
      fontes_consultadas: evidenciasTipadas.map((e) => `${e.fonte} (${e.tipo_informacao})`),
      total_evidencias: evidenciasTipadas.length,
      compartilhado_com: [perfil.id],
    });

    return resultadoFinal;
  }

  function montarConclusaoEspecialista(perfil, evidencias, plano) {
    const nOf = evidencias.filter((e) => e.tipo_informacao === 'oficial').length;
    const nJorn = evidencias.filter((e) => e.tipo_informacao === 'jornalistico').length;
    if (!evidencias.length) {
      const aviso = plano.ativo
        ? mensagemSemNoticiaRelevante(plano.ativo, { periodo: 'janela dos feeds consultados', fontes: [] }).replace(/ \(período:.*\)\.$/, '.')
        : 'Sem evidências externas suficientes para o tema.';
      return `[${perfil.nome} · ${perfil.papel}] ${aviso} Conclusão mantida como inconclusiva.`;
    }
    return `[${perfil.nome} · ${perfil.papel}] Analisou ${evidencias.length} evidência(s) (${nOf} oficial(is), ${nJorn} jornalística(s)) sobre ${plano.ativo || 'o cenário'} preservando sua metodologia própria.`;
  }

  /**
   * Áurea (Conselheira-Chefe) coordena uma investigação multi-especialista em paralelo:
   * seleciona apenas os especialistas necessários, executa em paralelo, confronta pareceres,
   * questiona conclusões sem evidência oficial e consolida a visão estratégica.
   */
  async function coordenarInvestigacaoAurea(pergunta, opts = {}) {
    const inicio = nowFn();
    const especialistas = selecionarEspecialistasParaPergunta(pergunta, opts);

    // Áurea também pode realizar pesquisa própria direta quando solicitado ou em paralelo
    const tarefas = especialistas.map((id) =>
      pesquisarComoAgente(id, pergunta, {
        ...opts,
        // Cada especialista pode pesquisar em paralelo; se já houver cache fresco válido, aproveita com rastreabilidade
        forcarNovaPesquisa: opts.pesquisaIndependentePorAgente === true,
      }),
    );

    const pareceres = await Promise.all(tarefas);

    // Consolida evidências únicas de todos os conselheiros preservando quem coletou cada uma
    const mapaEv = new Map();
    for (const p of pareceres) {
      for (const ev of p.evidencias || []) {
        const k = criarHashCurto(`${ev.url || ''}|${ev.titulo || ''}`);
        if (!mapaEv.has(k)) mapaEv.set(k, ev);
      }
    }
    const evidenciasConsolidadas = [...mapaEv.values()].sort(
      (a, b) => (a.nivel_confiabilidade || 3) - (b.nivel_confiabilidade || 3),
    );

    const contradicoes = detectarContradicoes(evidenciasConsolidadas);
    const questionamentosAurea = [];
    for (const p of pareceres) {
      const temOficialOuPro = (p.evidencias || []).some((e) => e.nivel_confiabilidade <= 2);
      if (!temOficialOuPro) {
        questionamentosAurea.push(
          `Áurea questiona ${p.agente.nome}: faltam evidências Nível 1/2 confirmadas; manter leitura como preliminar/inconclusiva.`,
        );
      }
    }
    if (contradicoes.length) {
      questionamentosAurea.push(
        `Áurea identificou ${contradicoes.length} divergência(s) entre fontes e priorizou documentos oficiais Nível 1.`,
      );
    }

    const totalOficiais = evidenciasConsolidadas.filter((e) => e.tipo_informacao === 'oficial').length;
    const grauConselho = totalOficiais > 0 ? 'alta' : evidenciasConsolidadas.some((e) => e.nivel_confiabilidade === 2) ? 'media' : 'baixa';

    const consolidado = {
      versao: VERSAO_GIL,
      coordenado_por: PERFIS_CONSELHO.aurea,
      consultado_em: new Date(nowFn()).toISOString(),
      duracao_ms: nowFn() - inicio,
      pergunta,
      especialistas_acionados: especialistas,
      pareceres: pareceres.map((p) => ({
        agente_id: p.agente.id,
        nome: p.agente.nome,
        papel: p.agente.papel,
        total_evidencias: (p.evidencias || []).length,
        oficiais: (p.fontes_oficiais || []).length,
        grau_confianca: p.grau_confianca,
        reutilizado_do_barramento: Boolean(p.reutilizado_do_barramento),
        pesquisa_original_por: p.pesquisa_original_por,
        conclusao: p.conclusao_especialista,
      })),
      evidencias_consolidadas: evidenciasConsolidadas,
      contradicoes,
      questionamentos_aurea: questionamentosAurea,
      grau_confianca: grauConselho,
      sintese_estrategica: `Áurea coordenou ${especialistas.length} conselheiro(s) (${especialistas.map((id) => PERFIS_CONSELHO[id]?.nome || id).join(', ')}), consolidando ${evidenciasConsolidadas.length} evidência(s) (${totalOficiais} oficial(is)) com confiança ${grauConselho}.`,
    };

    registrarAuditoria({
      solicitado_por: 'aurea',
      tipo: 'coordenacao_conselho',
      pergunta,
      especialistas_acionados: especialistas,
      total_evidencias: evidenciasConsolidadas.length,
      compartilhado_com: ['aurea', ...especialistas],
    });

    return consolidado;
  }

  /**
   * Monitoramento autônomo conectado ao Conselho: gera alertas deduplicados e roteia
   * cada evento relevante para as IAs pertinentes + Áurea.
   */
  async function monitorarEDespachar(empresas = [], alertasExistentes = [], opts = {}) {
    const ciclo = await motorBase.executarCicloMonitoramento(empresas, alertasExistentes, opts);
    const alertasRoteados = ciclo.novos_alertas.map((al) => {
      const destinatarios = rotearEventoParaConselho(al);
      registrarAuditoria({
        solicitado_por: 'monitor_autonomo',
        tipo: 'despacho_alerta',
        ativo: al.ativo,
        relevancia: al.relevancia,
        compartilhado_com: destinatarios,
      });
      return { ...al, destinatarios_conselho: destinatarios };
    });
    return { ...ciclo, novos_alertas: alertasRoteados };
  }

  return {
    PERFIS_CONSELHO,
    MODULOS_APLICATIVO,
    pesquisarComoAgente,
    coordenarInvestigacaoAurea,
    monitorarEDespachar,
    selecionarEspecialistasParaPergunta,
    rotearEventoParaConselho,
    obterAuditoria: () => [...auditoria],
    obterStatusProvedores: () => motorBase.obterStatusProvedores(),
    limparBarramento: () => barramento.clear(),
  };
}
