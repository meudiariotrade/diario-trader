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
  if (p === 'JP' && /\btankan\b/i.test(txt)) return 'jp_tankan';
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
    desemprego_pct: g?.des?.v ?? null,
    pib_var_pct: g?.pib?.v ?? null,
    pib_periodo: g?.pib?.per || null,
    divida_pib_pct: g?.divida?.v ?? null,
    juro_real_pct: g?.juroReal?.v ?? null,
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
        chave_dossie: null,
        surpresa_amostra_n: est?.n ?? 0,
        surpresa_desde: est?.desde || null,
        surpresa_z: est?.z ?? null,
        surpresa_maior_desde: est?.maiorDesde || null,
        nota: 'Indicador fora da cesta de 10 séries longas oficiais; histórico baseado no calendário TradingView.',
      };

  const C_contexto_macro = ctxPais || {
    pais_iso2: p,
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
    c.surpresas_90d_acima, c.surpresas_90d_abaixo].forEach(add);
  const h = dossie.D_reacao_mercados?.historico_condicional;
  if (h?.ativos) {
    for (const a of h.ativos) {
      [a.mediana, a.amostra, a.sobe, a.d1?.mediana, a.d1?.sobe, a.d1?.amostra, a.d5?.mediana, a.d5?.sobe, a.d5?.amostra,
        a.continuidade_d1_pct, a.continuidade_d5_pct].forEach(add);
    }
  }
  return [...S];
}
