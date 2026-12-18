/**
 * v1551 — Central de Inteligência Econômica: EvidenceEnvelope (Dossiê Econômico em 5 camadas).
 *
 * Princípio: o código coleta, normaliza, calcula estatísticas de 5–10 anos e audita evidências;
 * a IA (Schwartz e o Conselho) interpreta com contexto macroeconômico completo, sem inventar números.
 * 100% determinístico, zero custo extra, zero Supabase.
 */

const ISO2_PARA_GLOBAL = Object.freeze({
  US: '840',
  BR: '076',
  JP: '392',
  EU: 'XM',
  DE: '276',
  GB: '826',
  CN: '156',
  CA: '124',
  AU: '036',
  MX: '484',
  CH: '756',
});

const INSTITUICAO_PADRAO = Object.freeze({
  US: 'Órgão oficial EUA (BLS / BEA / Fed / ISM)',
  BR: 'Órgão oficial Brasil (IBGE / BCB / Tesouro)',
  JP: 'Bank of Japan (BOJ) / Estatísticas oficiais do Japão',
  EU: 'Eurostat / Banco Central Europeu (BCE)',
  DE: 'Destatis / Bundesbank',
  GB: 'ONS / Bank of England (BoE)',
  CN: 'NBS / People’s Bank of China (PBoC)',
});

/** P-07: Metas oficiais de inflação dos principais bancos centrais. */
export const METAS_BC_DETALHE = Object.freeze({
  US: { bc: 'Federal Reserve (Fed)', meta_pct: 2.0, descricao: '2,0% ao ano (PCE no longo prazo)' },
  JP: { bc: 'Bank of Japan (BOJ)', meta_pct: 2.0, descricao: '2,0% ao ano (estabilidade de preços)' },
  EU: { bc: 'Banco Central Europeu (BCE)', meta_pct: 2.0, descricao: '2,0% ao ano (meta simétrica)' },
  DE: { bc: 'Banco Central Europeu (BCE)', meta_pct: 2.0, descricao: '2,0% ao ano (meta simétrica da Zona do Euro)' },
  GB: { bc: 'Bank of England (BoE)', meta_pct: 2.0, descricao: '2,0% ao ano (CPI)' },
  BR: { bc: 'Banco Central do Brasil (BCB)', meta_pct: 3.0, banda_inf_pct: 1.5, banda_sup_pct: 4.5, descricao: '3,0% ao ano (±1,5 p.p.)' },
  CN: { bc: 'People’s Bank of China (PBoC)', meta_pct: 3.0, descricao: 'cerca de 3,0% ao ano (referência oficial)' },
  CA: { bc: 'Bank of Canada (BoC)', meta_pct: 2.0, banda_inf_pct: 1.0, banda_sup_pct: 3.0, descricao: '2,0% ao ano (faixa 1%–3%)' },
  AU: { bc: 'Reserve Bank of Australia (RBA)', meta_pct: 2.5, banda_inf_pct: 2.0, banda_sup_pct: 3.0, descricao: '2,0%–3,0% ao ano' },
  CH: { bc: 'Swiss National Bank (SNB)', meta_pct: 2.0, descricao: 'abaixo de 2,0% ao ano' },
});

/** Identifica a chave do indicador no dossie-macro-10.json a partir do país e título do evento. */
export function mapearIndicadorDossieV1551(ev) {
  const p = String(ev?.p || ev?.codigo_pais || '').toUpperCase();
  const txt = `${ev?.orig || ''} ${ev?.t || ''}`.trim();
  if (p === 'US') {
    if (/\b(cpi|consumer price|infla[çc][ãa]o ao consumidor)\b/i.test(txt)) return 'us_cpi_yoy';
    if (/\b(pce|personal consumption expenditures)\b/i.test(txt)) return 'us_pce_yoy';
    if (/\b(non.?farm|payroll|unemployment|desemprego|average hourly earnings)\b/i.test(txt)) return 'us_payroll';
    if (/\bism\b.*\b(manufactur|industr)/i.test(txt)) return 'us_ism_industria';
    if (/\bism\b.*\b(service|non.?manufactur|servi[çc])/i.test(txt)) return 'us_ism_servicos';
    if (/\b(gdp|pib)\b/i.test(txt)) return 'us_pib';
    if (/\b(fed|fomc|interest rate|federal funds)\b/i.test(txt)) return 'us_fed_rate';
    if (/\b(treasury|10.?year|us10y)\b/i.test(txt)) return 'us_treasury_10y';
  }
  if (p === 'JP') {
    if (/\btankan\b/i.test(txt)) return 'jp_tankan';
    if (/\b(cpi|consumer price|inflation|infla[çc][ãa]o)\b/i.test(txt)) return 'jp_cpi_yoy';
    if (/\b(boj|interest rate|policy rate|juros)\b/i.test(txt)) return 'jp_boj_rate';
  }
  if (p === 'BR') {
    if (/\b(ipca|cpi|inflation|infla[çc][ãa]o)\b/i.test(txt)) return 'br_ipca_yoy';
    if (/\b(selic|copom|interest rate|taxa de juros)\b/i.test(txt)) return 'br_selic';
  }
  if (p === 'GB') {
    if (/\b(cpi|consumer price|inflation|infla[çc][ãa]o)\b/i.test(txt)) return 'gb_cpi_yoy';
    if (/\b(boe|bank rate|interest rate|juros)\b/i.test(txt)) return 'gb_boe_rate';
  }
  if (p === 'CN') {
    if (/\b(cpi|consumer price|inflation|infla[çc][ãa]o)\b/i.test(txt)) return 'cn_cpi_yoy';
    if (/\b(pboc|lpr|loan prime rate|interest rate|juros)\b/i.test(txt)) return 'cn_pboc_rate';
  }
  if ((p === 'EU' || p === 'DE') && /\b(hicp|cpi|inflation|infla[çc][ãa]o|ecb|bce|interest rate|deposit facility)\b/i.test(txt)) {
    return 'eu_inflacao_bce';
  }
  return null;
}

/** Extrai o contexto macroeconômico estruturado do país a partir de macro-global.json + índice de surpresa 90d. */
export function extrairContextoPaisV1551(paisIso2, macroGlobal = null, surpPais = null) {
  const p = String(paisIso2 || '').toUpperCase();
  const kGlobal = ISO2_PARA_GLOBAL[p] || p;
  const g = macroGlobal?.paises?.[kGlobal] || null;
  const sp = surpPais?.[p] || null;
  if (!g && !sp) return null;
  return {
    pais_iso2: p,
    pais_nome: g?.n || p,
    juros_basicos_pct: g?.juros?.v ?? null,
    juros_periodo: g?.juros?.per || null,
    juros_fonte: g?.juros?.fonte || null,
    ciclo_monetario: g?.ciclo?.fase || null,
    ciclo_6m_pb: g?.ciclo?.m6?.pb ?? null,
    ciclo_12m_pb: g?.ciclo?.m12?.pb ?? null,
    inflacao_12m_pct: g?.infl?.v ?? null,
    inflacao_periodo: g?.infl?.per || null,
    inflacao_fonte: g?.infl?.fonte || null,
    inflacao_status: g?.infl?.status || null,
    inflacao_idade_meses: g?.infl?.idade_meses ?? null,
    desemprego_pct: g?.des?.v ?? null,
    pib_var_pct: g?.pib?.v ?? null,
    pib_periodo: g?.pib?.per || null,
    divida_pib_pct: g?.divida?.v ?? null,
    juro_real_pct: g?.juroReal?.v ?? null,
    juro_real_tipo: g?.juroReal?.tipo || (g?.juroReal?.v != null ? 'ex_post' : null),
    juro_real_periodo: g?.juroReal?.per || g?.infl?.per || null,
    juro_real_metodologia: g?.juroReal?.metodologia || null,
    juro_real_defasagem_temporal: Boolean(g?.juros?.per && g?.infl?.per && g.juros.per !== g.infl.per),
    juro_real_ex_ante: g?.juroRealExAnte
      ? { disponivel: Boolean(g.juroRealExAnte.disponivel), valor_pct: g.juroRealExAnte.v ?? null, motivo: g.juroRealExAnte.motivo || null }
      : { disponivel: false, valor_pct: null, motivo: 'expectativa_12m_indisponivel' },
    meta_inflacao_bc: METAS_BC_DETALHE[p] || null,
    indice_surpresa_90d: sp?.v ?? null,
    surpresas_90d_n: sp?.n ?? 0,
    surpresas_90d_acima: sp?.acima ?? 0,
    surpresas_90d_abaixo: sp?.abaixo ?? 0,
    atualizado_em: macroGlobal?.atualizadoEm || null,
  };
}

/** Constrói o EvidenceEnvelope canônico (5 seções A–E) para um evento econômico. */
export function construirDossieEconomicoV1551(reg, deps = {}) {
  const { dossie10 = null, macroGlobal = null, surpPais = null } = deps;
  const p = String(reg?.p || '').toUpperCase();
  const chave = mapearIndicadorDossieV1551(reg);
  const ind = chave ? dossie10?.indicadores?.[chave] || null : null;
  const ctxPais = extrairContextoPaisV1551(p, macroGlobal, surpPais);
  const mud = reg?.mudanca || null;
  const est = reg?.est || null;

  const A_divulgacao = {
    indicador: reg?.t || reg?.orig || '',
    titulo_original: reg?.orig || '',
    pais: p,
    instituicao: ind?.instituicao || INSTITUICAO_PADRAO[p] || 'Instituição oficial',
    data_divulgacao: reg?.em || null,
    periodo_referencia: reg?.per || '',
    atual: reg?.atual ?? null,
    consenso: reg?.proj ?? null,
    anterior: reg?.ant ?? null,
    revisao_anterior: mud?.revisao?.houve ? mud.revisao : null,
    unidade: reg?.un || ind?.unidade || '',
    escala: reg?.escala || '',
  };

  const B_historico_oficial = ind
    ? {
        chave_dossie: chave,
        periodicidade: ind.periodicidade,
        n_obs: ind.n_obs,
        desde: ind.desde,
        ate: ind.ate,
        ultimo_oficial: ind.ultimo,
        data_ultimo_oficial: ind.data_ultimo,
        media: ind.media,
        mediana: ind.mediana,
        min: ind.min,
        max: ind.max,
        percentil_atual: ind.percentil_atual,
        tendencia_curta: ind.tendencia_curta,
        tendencia_12m: ind.tendencia_12m,
        delta_3_obs: ind.delta_3_obs,
        delta_12_obs: ind.delta_12_obs,
        surpresa_amostra_n: est?.n ?? ind.surpresas_hist?.n ?? 0,
        surpresa_desde: est?.desde || ind.surpresas_hist?.desde || null,
        surpresa_z: est?.z ?? null,
        surpresa_maior_desde: est?.maiorDesde || null,
        ...(ind.nucleo ? { nucleo_ultimo: ind.nucleo.ultimo, nucleo_media: ind.nucleo.media } : {}),
        ...(ind.desemprego ? { desemprego_ultimo: ind.desemprego.ultimo } : {}),
        ...(ind.salarios_yoy ? { salarios_yoy_ultimo: ind.salarios_yoy.ultimo } : {}),
        ...(ind.juros_bce_deposito ? { juros_bce_ultimo: ind.juros_bce_deposito.ultimo, juros_bce_media: ind.juros_bce_deposito.media } : {}),
      }
    : {
        chave_dossie: chave || null,
        ...(chave && ctxPais && /_(cpi|ipca)_/i.test(chave) && ctxPais.inflacao_12m_pct != null
          ? { ultimo_oficial: ctxPais.inflacao_12m_pct, data_ultimo_oficial: ctxPais.inflacao_periodo, fonte_fallback: ctxPais.inflacao_fonte || 'BIS/macro-global' }
          : {}),
        ...(chave && ctxPais && /_(rate|selic)$/i.test(chave) && ctxPais.juros_basicos_pct != null
          ? { ultimo_oficial: ctxPais.juros_basicos_pct, data_ultimo_oficial: ctxPais.juros_periodo, fonte_fallback: ctxPais.juros_fonte || 'BIS/macro-global' }
          : {}),
        surpresa_amostra_n: est?.n ?? 0,
        surpresa_desde: est?.desde || null,
        surpresa_z: est?.z ?? null,
        surpresa_maior_desde: est?.maiorDesde || null,
        nota: chave
          ? 'Série longa ainda não materializada no dossiê estático; complementado por macro-global.json e série histórica do calendário.'
          : 'Indicador fora da cesta de séries longas oficiais; histórico baseado no calendário TradingView.',
      };

  // P-07: Quando o indicador divulgado é taxa anual de inflação e há taxa básica vigente,
  // calcula proxy de juro real ex post (Fisher) rotulado explicitamente como proxy, nunca taxa oficial universal.
  let proxyJuroRealExPost = null;
  if (
    ctxPais?.juros_basicos_pct != null
    && mud?.natureza === 'inflacao'
    && mud?.tipo_metrica === 'taxa_anual'
    && reg?.atual != null
    && Number.isFinite(Number(reg.atual))
    && Number(reg.atual) > -90
  ) {
    const j = Number(ctxPais.juros_basicos_pct) / 100;
    const inf = Number(reg.atual) / 100;
    const fisherProxy = Math.round((((1 + j) / (1 + inf)) - 1) * 10000) / 100;
    const limProxy = ['Proxy de juro real ex post calculado sobre o indicador de inflação divulgado; não representa medida oficial universal de juro real nem substitui o juro real ex ante.'];
    if (ctxPais.juros_periodo && reg.per && ctxPais.juros_periodo !== reg.per) {
      limProxy.push(`Defasagem entre data da taxa básica (${ctxPais.juros_periodo}) e período da inflação (${reg.per}).`);
    }
    proxyJuroRealExPost = {
      valor_pct: fisherProxy,
      resultado_pct: fisherProxy,
      tipo: 'proxy_ex_post_indicador_atual',
      metodologia: 'fisher_expost_proxy',
      horizonte: '12m_ex_post',
      taxa_nominal_pct: Number(ctxPais.juros_basicos_pct),
      taxa_nominal_nome: `Taxa básica (${ctxPais.pais_nome || p})`,
      inflacao_ou_expectativa_pct: Number(reg.atual),
      inflacao_ou_expectativa_nome: reg.t || reg.orig || '',
      fontes: { nominal: ctxPais.juros_fonte || 'BIS/macro-global', inflacao: reg.fonte || 'TradingView Economic Calendar' },
      datas_referencia: { nominal: ctxPais.juros_periodo || null, inflacao: reg.per || reg.em || null },
      juros_basicos_pct: Number(ctxPais.juros_basicos_pct),
      juros_periodo: ctxPais.juros_periodo || null,
      inflacao_indicador_pct: Number(reg.atual),
      inflacao_indicador_nome: reg.t || reg.orig || '',
      limitacoes: limProxy,
      aviso: limProxy[0],
    };
  }

  // Fase 2 (Frente 3): Contrato completo (8 campos) para juro real ex post oficial + análise monetária em 4 etapas
  const juroRealExPostDetalhado = ctxPais && ctxPais.juro_real_pct != null ? {
    taxa_nominal_pct: ctxPais.juros_basicos_pct,
    taxa_nominal_nome: `Taxa básica (${ctxPais.pais_nome || p})`,
    inflacao_ou_expectativa_pct: ctxPais.inflacao_12m_pct,
    inflacao_ou_expectativa_nome: `Inflação 12m (${ctxPais.pais_nome || p})`,
    fontes: { nominal: ctxPais.juros_fonte || 'BIS/BC oficial', inflacao: ctxPais.inflacao_fonte || 'BIS/OCDE/IBGE' },
    datas_referencia: { nominal: ctxPais.juros_periodo || null, inflacao: ctxPais.inflacao_periodo || null },
    horizonte: '12m_ex_post',
    metodologia: ctxPais.juro_real_metodologia || 'fisher_ex_post',
    resultado_pct: ctxPais.juro_real_pct,
    limitacoes: [
      ...(ctxPais.juro_real_defasagem_temporal ? [`Horizontes/datas não sincronizados: juros (${ctxPais.juros_periodo}) vs inflação (${ctxPais.inflacao_periodo}).`] : []),
      'Medida ex post (inflação passada), distinta do juro real ex ante (expectativa futura).',
    ],
  } : null;

  const analiseMonetaria4Etapas = construirAnaliseMonetaria4Etapas(reg, ctxPais, mud);

  const C_contexto_macro = ctxPais
    ? {
        ...ctxPais,
        ...(juroRealExPostDetalhado ? { juro_real_ex_post_detalhado: juroRealExPostDetalhado } : {}),
        ...(proxyJuroRealExPost ? { proxy_juro_real_ex_post: proxyJuroRealExPost } : {}),
        analise_monetaria_4_etapas: analiseMonetaria4Etapas,
      }
    : {
        pais_iso2: p,
        meta_inflacao_bc: METAS_BC_DETALHE[p] || null,
        nota: 'Contexto macro-global indisponível para este país nesta rodada.',
      };

  const D_reacao_mercados = {
    reacao_atual: Array.isArray(reg?.reacao) ? reg.reacao : [],
    reacao_janelas: reg?.reacao_janelas || null,
    historico_condicional: reg?.hist || null,
  };

  const evidencias = [];
  evidencias.push({
    camada: 'divulgacao',
    fonte: reg?.fonte || 'TradingView Economic Calendar',
    atualizado_em: reg?.em || null,
    periodo: reg?.per || '',
    confiabilidade: /^IBGE/i.test(String(reg?.fonte || '')) ? 'alta' : 'media_alta',
  });
  if (ind) {
    evidencias.push({
      camada: 'historico_10a',
      fonte: ind.fonte,
      atualizado_em: dossie10?.gerado_em || ind.data_ultimo || null,
      periodo: `${ind.desde} a ${ind.ate} (${ind.n_obs} obs.)`,
      confiabilidade: ind.confiabilidade || 'alta',
    });
  }
  if (ctxPais) {
    evidencias.push({
      camada: 'contexto_macro',
      fonte: [ctxPais.juros_fonte, ctxPais.inflacao_fonte, 'BIS/OCDE/Eurostat/FMI'].filter(Boolean).join(' · '),
      atualizado_em: ctxPais.atualizado_em || null,
      periodo: ctxPais.juros_periodo || ctxPais.inflacao_periodo || '',
      confiabilidade: 'alta',
    });
  }
  if (reg?.hist?.ativos?.length) {
    evidencias.push({
      camada: 'event_study',
      fonte: 'Yahoo Finance (série diária 5 anos) × calendário TradingView',
      atualizado_em: reg?.em || null,
      periodo: `${reg.hist.n} eventos semelhantes (${reg.hist.magnitude || 'padrao'})`,
      confiabilidade: reg.hist.n >= 10 ? 'alta' : 'media',
    });
  }

  return {
    versao: 'v1551',
    A_divulgacao,
    B_historico_oficial,
    C_contexto_macro,
    D_reacao_mercados,
    E_evidencias: evidencias,
  };
}

/** Extrai todos os números verificados do EvidenceEnvelope para liberar citação no validador numérico. */
export function numerosDossieV1551(dossie) {
  const S = new Set();
  const add = (v) => {
    const n = Number(v);
    if (v != null && v !== '' && Number.isFinite(n)) {
      S.add(Math.round(Math.abs(n) * 100) / 100);
      S.add(Math.round(Math.abs(n) * 10) / 10);
      S.add(Math.round(Math.abs(n)));
    }
  };
  if (!dossie || typeof dossie !== 'object') return [];
  const b = dossie.B_historico_oficial || {};
  [b.n_obs, b.ultimo_oficial, b.media, b.mediana, b.min, b.max, b.percentil_atual, b.delta_3_obs, b.delta_12_obs,
    b.surpresa_amostra_n, b.surpresa_z, b.nucleo_ultimo, b.nucleo_media, b.desemprego_ultimo, b.salarios_yoy_ultimo,
    b.juros_bce_ultimo, b.juros_bce_media].forEach(add);
  const c = dossie.C_contexto_macro || {};
  [c.juros_basicos_pct, c.ciclo_6m_pb, c.ciclo_12m_pb, c.inflacao_12m_pct, c.desemprego_pct,
    c.pib_var_pct, c.divida_pib_pct, c.juro_real_pct, c.indice_surpresa_90d, c.surpresas_90d_n,
    c.surpresas_90d_acima, c.surpresas_90d_abaixo,
    c.meta_inflacao_bc?.meta_pct, c.meta_inflacao_bc?.banda_inf_pct, c.meta_inflacao_bc?.banda_sup_pct,
    c.proxy_juro_real_ex_post?.valor_pct].forEach(add);
  const h = dossie.D_reacao_mercados?.historico_condicional;
  if (h?.ativos) {
    for (const a of h.ativos) {
      [a.mediana, a.amostra, a.sobe, a.d1?.mediana, a.d1?.sobe, a.d1?.amostra, a.d5?.mediana, a.d5?.sobe, a.d5?.amostra,
        a.continuidade_d1_pct, a.continuidade_d5_pct].forEach(add);
    }
  }
  return [...S];
}


/**
 * Fase 2 (Frente 3): Separa explicitamente situação observada, expectativa do mercado,
 * possível reação do banco central (condicional, nunca obrigatória) e impacto potencial nos ativos.
 */
export function construirAnaliseMonetaria4Etapas(reg, ctxPais = null, mud = null) {
  const p = String(reg?.p || ctxPais?.pais_iso2 || '').toUpperCase();
  const meta = ctxPais?.meta_inflacao_bc || METAS_BC_DETALHE[p] || null;
  const bc = meta?.bc || 'Banco Central';
  const situacao = reg?.atual != null
    ? `${reg.t || reg.orig || 'Indicador'} divulgado em ${reg.atual}${reg.un || ''}${reg.ant != null ? ` (anterior: ${reg.ant}${reg.un || ''})` : ''}${ctxPais?.juros_basicos_pct != null ? `; taxa básica vigente em ${ctxPais.juros_basicos_pct}%` : ''}.`
    : 'Situação econômica observada incompleta.';
  const expectativa = reg?.proj != null
    ? `Consenso de mercado era ${reg.proj}${reg.un || ''}.`
    : 'Sem consenso publicado para medir desvio em relação às expectativas do mercado.';
  const possivelReacaoBc = meta
    ? `O ${bc} (meta ${meta.meta}) pode ponderar este dado em conjunto com núcleos, expectativas e atividade; uma divulgação isolada não obriga alteração imediata da taxa básica.`
    : 'A autoridade monetária tende a avaliar o conjunto dos dados antes de ajustar a política monetária; o dado isolado não determina obrigatoriamente uma decisão.';
  const impactoPotencial = mud?.implicacao_monetaria
    ? `${mud.implicacao_monetaria} (canal potencial condicionado à confirmação nos ativos).`
    : 'Impacto potencial sobre juros, câmbio e bolsa depende da confirmação nos canais de transmissão e na comunicação oficial.';
  return {
    situacao_economica_observada: situacao,
    expectativa_mercado: expectativa,
    possivel_reacao_bc: possivelReacaoBc,
    impacto_potencial_ativos: impactoPotencial,
  };
}
