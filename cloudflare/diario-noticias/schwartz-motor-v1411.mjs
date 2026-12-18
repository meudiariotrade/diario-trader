/**
 * v1411 — Motor de Inteligência Macroeconômica Schwartz 2.0 + Munger (núcleo determinístico).
 *
 * Princípio central: o código calcula, valida, agrupa, audita e bloqueia inconsistências;
 * a IA (Schwartz + Munger) interpreta com rigor econômico e pensamento crítico.
 * Compatível com todos os países e indicadores suportados pela plataforma.
 */

const lista = (v) => (Array.isArray(v) ? v : []);
const num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const nBr = (v, c = 2) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
const sinal = (v, c = 2) => (v > 0 ? '+' : v < 0 ? '−' : '') + nBr(Math.abs(v), c);
const horaSp = (ms) => (Number.isFinite(ms) ? new Date(ms).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }) : '');
const dataHoraSp = (ms) => (Number.isFinite(ms) ? new Date(ms).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');

const RE_MOEDA = /[$€£¥]|R\$|USD|BRL|EUR|GBP|JPY|CNY/i;

export function fmtValorMotor(v, un, escala) {
  if (v == null) return '—';
  const u = String(un || '').trim();
  const escStr = String(escala || '').trim();
  const temCent = Math.abs(Math.round(v * 100) % 10) > 0;
  if (u === '%') return nBr(v, 2) + '%';
  if (RE_MOEDA.test(u) || (escStr && /^(?:B|M|T)$/i.test(escStr))) {
    const casas = temCent ? 2 : (Number.isInteger(v) && !escStr && !RE_MOEDA.test(u) ? 0 : 1);
    return nBr(v, casas) + escStr + (u ? ' ' + u : '');
  }
  const c = Number.isInteger(v) ? 0 : (temCent ? 2 : (Math.abs(v) >= 10 ? 1 : 2));
  return nBr(v, c) + escStr + (u ? ' ' + u : '');
}

function fmtDelta(v, un, escala) {
  if (v == null || !Number.isFinite(Number(v))) return '—';
  const u = String(un || '').trim();
  const escStr = String(escala || '').trim();
  if (u === '%') return `${sinal(v, 2)} p.p.`;
  const casas = Math.abs(Math.round(v * 100) % 10) > 0 ? 2 : (RE_MOEDA.test(u) || /^(?:B|M|T)$/i.test(escStr) ? 1 : (Number.isInteger(v) || Math.abs(v) >= 100 ? 0 : 2));
  return `${sinal(v, casas)}${escStr}${u ? ' ' + u : ''}`;
}

/* ============================================================================
 * 1. NATUREZA DO INDICADOR E SEPARAÇÃO FATO / SURPRESA / MUDANÇA ECONÔMICA
 * ============================================================================ */

export function detectarNaturezaIndicador(ev) {
  const txt = `${ev?.orig || ''} ${ev?.t || ''}`.trim();
  if (/\b(interest rate on reserve balances|iorb|discount rate|overnight reverse repo|deposit facility|marginal lending|standing facility|taxa de desconto)\b/i.test(txt)) {
    return 'juros_operacional';
  }
  if (/\b(interest rate|fed funds|fomc|copom|selic|taxa de juros|ecb rate|boe rate|boj rate|pboc|lpr|bank rate|cash rate|policy rate)\b/i.test(txt)) {
    return 'juros_decisao';
  }
  if (/\b(cpi|pce|ppi|ipca|igp-?m|igp-?di|infla[çc][ãa]o|inflation|consumer price|producer price|hicp)\b/i.test(txt)) {
    return 'inflacao';
  }
  if (/\b(non.?farm|payroll|unemployment|desemprego|caged|jobless|employment|emprego|jolts|adp)\b/i.test(txt)) {
    return 'emprego';
  }
  if (/\b(gdp|pib|pmi|ism|retail sales|vendas no varejo|industrial production|produ[çc][ãa]o industrial|existing home|new home|durable goods|ibc-?br)\b/i.test(txt)) {
    return 'atividade';
  }
  if (/\b(balance of trade|balan[çc]a comercial|trade balance|exports|imports|current account|conta corrente)\b/i.test(txt)) {
    return 'externo';
  }
  if (/\b(fiscal|budget|or[çc]amento|d[ií]vida|debt|primary balance|resultado prim[áa]rio)\b/i.test(txt)) {
    return 'fiscal';
  }
  if (/\b(credit|cr[eé]dito|loan|empr[eé]stimo|mortgage|hipoteca|m2|money supply|agregado monet[áa]rio|total social financing)\b/i.test(txt)) {
    return 'credito';
  }
  if (/\b(confidence|confian[çc]a|sentiment|sentimento|zew|ifo|michigan|nahb|tankan)\b/i.test(txt)) {
    return 'confianca';
  }
  if (/\b(crude oil|petr[oó]leo|oil inventories|estoques de petr[oó]leo|natural gas|gold|ouro|iron ore|min[eé]rio|commodit)\b/i.test(txt)) {
    return 'commodities';
  }
  return 'macro_geral';
}

/**
 * v1417 (Seção 7): Diferencia nível de índice (ex.: CPI 337,20), taxa mensal (%),
 * taxa anual (%), taxa de juros (p.p.), yield de Treasury e volume monetário.
 */
export function classificarTipoMetrica(ev) {
  const txt = `${ev?.orig || ''} ${ev?.t || ''} ${ev?.per || ''}`.trim();
  const un = String(ev?.un || '').trim();
  const escala = String(ev?.escala || '').trim();
  const nat = detectarNaturezaIndicador(ev);
  const atual = num(ev?.atual);

  if (/\b(yield|treasury|bund|gilt|jgb|t-?note|t-?bond)\b/i.test(txt)) return 'yield_treasury';
  if (nat === 'juros_decisao' || nat === 'juros_operacional') return 'taxa_juros';
  if (un === '%') {
    if (/\b(mom|m\/m|mensal|monthly)\b/i.test(txt)) return 'taxa_mensal';
    if (/\b(yoy|y\/y|anual|annual|12\s*meses|12m)\b/i.test(txt)) return 'taxa_anual';
    return 'taxa_percentual';
  }
  if (RE_MOEDA.test(un) || /^[BMKT]$/i.test(escala)) return 'volume_monetario';
  if (!un && !escala && (
    /\b(cpi|pce|ppi|pmi|ism|index|[ií]ndice|confian[çc]a|confidence|sentimento|sentiment|s\.a\.|n\.s\.a\.)\b/i.test(txt)
    || (atual != null && Math.abs(atual) >= 20)
  )) {
    return 'nivel_indice';
  }
  return 'nivel_absoluto';
}

/**
 * v1417 (Seções 1, 3 e 6): Classificação visual estritamente com setas e símbolos (zero bolinhas coloridas).
 *  - Com consenso: ↑ ACIMA DO ESPERADO | ↓ ABAIXO DO ESPERADO | = EM LINHA
 *  - Sem consenso: ↗ AUMENTO EM RELAÇÃO AO ANTERIOR | ↘ REDUÇÃO EM RELAÇÃO AO ANTERIOR | → ESTABILIDADE EM RELAÇÃO AO ANTERIOR
 */
export function classificarDirecaoVisual(ev, mudanca) {
  const surp = mudanca?.surpresa;
  const mef = mudanca?.mudanca_efetiva;

  let variacao_anterior = null;
  if (mef?.disponivel && mef.valor != null) {
    if (Math.abs(mef.valor) < 1e-6) {
      variacao_anterior = { simbolo: '→', rotulo: 'Estabilidade', rotulo_completo: 'ESTABILIDADE EM RELAÇÃO AO ANTERIOR' };
    } else if (mef.valor > 0) {
      variacao_anterior = { simbolo: '↗', rotulo: 'Aumento', rotulo_completo: 'AUMENTO EM RELAÇÃO AO ANTERIOR' };
    } else {
      variacao_anterior = { simbolo: '↘', rotulo: 'Redução', rotulo_completo: 'REDUÇÃO EM RELAÇÃO AO ANTERIOR' };
    }
  }

  if (surp?.disponivel) {
    if (surp.sentido === 'acima_consenso') {
      return { simbolo: '↑', rotulo: 'ACIMA DO ESPERADO', rotulo_curto: 'Acima do esperado', base: 'consenso', variacao_anterior };
    }
    if (surp.sentido === 'abaixo_consenso') {
      return { simbolo: '↓', rotulo: 'ABAIXO DO ESPERADO', rotulo_curto: 'Abaixo do esperado', base: 'consenso', variacao_anterior };
    }
    return { simbolo: '=', rotulo: 'EM LINHA', rotulo_curto: 'Em linha', base: 'consenso', variacao_anterior };
  }

  if (variacao_anterior) {
    return {
      simbolo: variacao_anterior.simbolo,
      rotulo: variacao_anterior.rotulo_completo,
      rotulo_curto: variacao_anterior.rotulo,
      base: 'anterior',
      variacao_anterior,
    };
  }

  return { simbolo: '→', rotulo: 'SEM REFERÊNCIA COMPARATIVA', rotulo_curto: 'Sem referência', base: 'nenhuma', variacao_anterior: null };
}

/**
 * Seção 1: Separação obrigatória entre Fato, Consenso, Anterior, Revisão,
 * Surpresa Estatística e Mudança Econômica Efetiva.
 * NUNCA confunde ausência de surpresa com ausência de mudança econômica.
 */
export function analisarMudancaEconomica(ev, hist = [], est = null) {
  const atual = num(ev?.atual);
  const proj = num(ev?.proj);
  const ant = num(ev?.ant);
  const un = String(ev?.un || '').trim();
  const escala = String(ev?.escala || '').trim();
  const natureza = detectarNaturezaIndicador(ev);

  // Detecta revisão do dado anterior preservando o valor original publicado
  const ult = lista(hist).filter((h) => h && num(h.atual) != null).slice(-1)[0] || null;
  const antOriginal = ult ? num(ult.atual) : (num(ev?.antOriginal) ?? null);
  const revisao = ant != null && antOriginal != null && Math.abs(ant - antOriginal) > 1e-6
    ? {
        houve: true,
        anterior_original: antOriginal,
        anterior_revisado: ant,
        diferenca: Math.round((ant - antOriginal) * 1e6) / 1e6,
        resumo: `Anterior revisado de ${fmtValorMotor(antOriginal, un, escala)} para ${fmtValorMotor(ant, un, escala)} (${fmtDelta(ant - antOriginal, un, escala)}).`,
      }
    : { houve: false, anterior_original: antOriginal, anterior_revisado: ant, diferenca: null, resumo: '' };

  // Surpresa estatística (APENAS quando existe consenso)
  const temConsenso = proj != null;
  const surpresaVal = atual != null && temConsenso ? Math.round((atual - proj) * 1e6) / 1e6 : null;
  const surpresaZero = surpresaVal != null && Math.abs(surpresaVal) < 1e-6;
  const surpresaSentido = !temConsenso
    ? 'sem_consenso'
    : surpresaZero
    ? 'em_linha'
    : surpresaVal > 0
    ? 'acima_consenso'
    : 'abaixo_consenso';

  // Mudança econômica efetiva (atual vs anterior efetivo, independente do consenso)
  const baseAnterior = ant;
  const deltaEfetivo = atual != null && baseAnterior != null ? Math.round((atual - baseAnterior) * 1e6) / 1e6 : null;
  const deltaContraOriginal = atual != null && antOriginal != null ? Math.round((atual - antOriginal) * 1e6) / 1e6 : null;
  const houveMudanca = deltaEfetivo != null && Math.abs(deltaEfetivo) >= 1e-6;

  // P-03: Classificar tipo de métrica ANTES de rotular aceleração/desaceleração inflacionária
  const tipoMetrica = classificarTipoMetrica(ev);
  const variacaoPctSobreAnterior = tipoMetrica === 'nivel_indice' && atual != null && baseAnterior != null && Math.abs(baseAnterior) > 1e-6
    ? Math.round(((atual - baseAnterior) / Math.abs(baseAnterior)) * 10000) / 100
    : null;

  let direcaoEconomica = 'indeterminada';
  let implicacaoMonetaria = 'Avaliação condicional sujeita ao contexto macroeconômico do país e à reação dos ativos.';
  if (deltaEfetivo != null) {
    if (!houveMudanca) {
      direcaoEconomica = 'manutencao';
      implicacaoMonetaria = natureza === 'juros_decisao'
        ? 'Manutenção da taxa básica de juros sem alteração no nível nominal.'
        : (natureza === 'inflacao' && tipoMetrica === 'taxa_anual'
          ? `Estabilidade da taxa anual em ${fmtValorMotor(atual, un, escala)} frente ao período anterior; leitura monetária depende da distância à meta oficial do banco central e dos núcleos.`
          : 'Estabilidade na margem em relação ao período anterior.');
    } else if (natureza === 'juros_decisao' || natureza === 'juros_operacional') {
      direcaoEconomica = deltaEfetivo > 0 ? 'aperto_monetario' : 'afrouxamento_monetario';
      implicacaoMonetaria = deltaEfetivo > 0
        ? `Houve aperto monetário efetivo de ${fmtDelta(deltaEfetivo, un, escala)}${surpresaZero ? ', ainda que totalmente em linha com a expectativa do mercado' : ''}.`
        : `Houve afrouxamento monetário efetivo de ${fmtDelta(deltaEfetivo, un, escala)}${surpresaZero ? ', ainda que totalmente em linha com a expectativa do mercado' : ''}.`;
    } else if (natureza === 'inflacao') {
      if (tipoMetrica === 'nivel_indice') {
        const pctLabel = variacaoPctSobreAnterior != null ? ` (${sinal(variacaoPctSobreAnterior, 2)}% sobre o anterior)` : '';
        direcaoEconomica = deltaEfetivo > 0 ? 'alta_nivel_indice' : 'queda_nivel_indice';
        implicacaoMonetaria = deltaEfetivo > 0
          ? `Avanço pontual no nível absoluto do índice de preços${pctLabel}; isoladamente, não comprova aceleração inflacionária persistente sem checar taxas anuais, núcleos e histórico recente.`
          : `Recuo pontual no nível absoluto do índice de preços${pctLabel}; isoladamente, não comprova desinflação estrutural sem checar taxas anuais, núcleos e histórico recente.`;
      } else if (tipoMetrica === 'taxa_mensal') {
        if (atual < 0) {
          direcaoEconomica = 'deflacao_mensal';
          implicacaoMonetaria = 'Leitura mensal negativa (deflação na margem), mas uma única observação mensal não comprova tendência deflacionária estrutural.';
        } else if (Math.abs(atual) < 1e-6 && deltaEfetivo < 0) {
          direcaoEconomica = 'estabilidade_mensal_apos_alta';
          implicacaoMonetaria = 'Estabilidade de preços na margem (0,00% no mês) após alta no período anterior; sinaliza perda pontual de ímpeto, mas não configura deflação nem comprova desaceleração inflacionária estrutural isoladamente.';
        } else if (deltaEfetivo < 0) {
          direcaoEconomica = 'desaceleracao_mensal_pontual';
          implicacaoMonetaria = 'Moderação pontual na taxa mensal frente ao mês anterior; uma única observação mensal isolada não comprova tendência estrutural de desinflação.';
        } else {
          direcaoEconomica = 'aceleracao_mensal_pontual';
          implicacaoMonetaria = 'Avanço pontual na taxa mensal frente ao mês anterior; exige confirmação em núcleos e trajetória de vários meses antes de caracterizar persistência.';
        }
      } else if (atual < 0) {
        direcaoEconomica = 'deflacao_anual';
        implicacaoMonetaria = 'Taxa anual em território negativo (deflação), exigindo avaliação da persistência e da resposta potencial do banco central.';
      } else {
        direcaoEconomica = deltaEfetivo > 0 ? 'aceleracao_inflacionaria' : 'desaceleracao_inflacionaria';
        implicacaoMonetaria = surpresaSentido === 'abaixo_consenso'
          ? 'Sinal desinflacionário frente ao consenso; pode aliviar prêmios na curva de juros, sem implicar automaticamente corte imediato de juros.'
          : surpresaSentido === 'acima_consenso'
          ? 'Pressão inflacionária acima do consenso; tende a reduzir espaço para afrouxamento monetário, condicionado aos núcleos e à atividade.'
          : (deltaEfetivo > 0
            ? 'Aceleração inflacionária na margem em relação ao período anterior, exigindo acompanhamento de núcleos, expectativas e série histórica.'
            : 'Desaceleração inflacionária na margem em relação ao período anterior, sem comprovar tendência estrutural isoladamente.');
      }
    } else if (natureza === 'emprego') {
      const ehDesemprego = /unemploy|desemprego|jobless/i.test(`${ev?.orig || ''} ${ev?.t || ''}`);
      const fortaleceu = ehDesemprego ? deltaEfetivo < 0 : deltaEfetivo > 0;
      direcaoEconomica = fortaleceu ? 'mercado_trabalho_mais_forte' : 'mercado_trabalho_mais_fraco';
      implicacaoMonetaria = fortaleceu
        ? 'Mercado de trabalho mais aquecido na margem pode sustentar pressão salarial e limitar flexibilização monetária.'
        : 'Sinal de moderação no mercado de trabalho pode reduzir pressões salariais, condicionado à inflação corrente.';
    } else {
      direcaoEconomica = deltaEfetivo > 0 ? 'expansao_na_margem' : 'contracao_na_margem';
      implicacaoMonetaria = deltaEfetivo > 0
        ? `Avanço efetivo de ${fmtDelta(deltaEfetivo, un, escala)} frente ao dado anterior.`
        : `Recuo efetivo de ${fmtDelta(deltaEfetivo, un, escala)} frente ao dado anterior.`;
    }
  }

  let resumoMudanca = 'Sem dado anterior para medir mudança econômica efetiva.';
  if (deltaEfetivo != null) {
    if (!houveMudanca) {
      resumoMudanca = `Sem alteração frente ao período anterior (${fmtValorMotor(baseAnterior, un, escala)}).`;
    } else if (surpresaZero) {
      resumoMudanca = `Surpresa zero frente ao consenso, mas houve mudança econômica efetiva de ${fmtDelta(deltaEfetivo, un, escala)} (de ${fmtValorMotor(baseAnterior, un, escala)} para ${fmtValorMotor(atual, un, escala)}). ${implicacaoMonetaria}`;
    } else {
      resumoMudanca = `Mudança efetiva de ${fmtDelta(deltaEfetivo, un, escala)} frente ao anterior (${fmtValorMotor(baseAnterior, un, escala)} → ${fmtValorMotor(atual, un, escala)}). ${implicacaoMonetaria}`;
    }
  }
  let notaMetrica = '';
  if (tipoMetrica === 'nivel_indice') {
    const pctTxt = variacaoPctSobreAnterior != null ? ` (variação comparável de ${sinal(variacaoPctSobreAnterior, 2)}% frente ao anterior)` : '';
    notaMetrica = `Indicador em nível de índice absoluto, não taxa percentual${pctTxt}. Uma queda ou alta pontual no nível não comprova, isoladamente, tendência consistente sem checar revisões e série acumulada.`;
  }

  const baseRes = {
    natureza,
    tipo_metrica: tipoMetrica,
    variacao_pct_sobre_anterior: variacaoPctSobreAnterior,
    nota_metrica: notaMetrica,
    resultado: atual,
    consenso: proj,
    anterior: ant,
    anterior_original: antOriginal,
    revisao,
    surpresa: {
      disponivel: temConsenso,
      valor: surpresaVal,
      formatado: temConsenso ? fmtDelta(surpresaVal, un, escala) : 'Sem consenso publicado',
      sentido: surpresaSentido,
      zero: surpresaZero,
      z: est?.z ?? null,
    },
    mudanca_efetiva: {
      disponivel: deltaEfetivo != null,
      valor: deltaEfetivo,
      formatado: fmtDelta(deltaEfetivo, un, escala),
      variacao_pct: variacaoPctSobreAnterior,
      contra_anterior_original: deltaContraOriginal,
      houve_mudanca: houveMudanca,
      direcao: direcaoEconomica,
      resumo: resumoMudanca,
    },
    implicacao_monetaria: implicacaoMonetaria,
    alerta_sem_surpresa_com_mudanca: Boolean(surpresaZero && houveMudanca),
  };
  baseRes.direcao_visual = classificarDirecaoVisual(ev, baseRes);
  return baseRes;
}

/* ============================================================================
 * 3. IDENTIFICAÇÃO E AGRUPAMENTO DE EVENTOS RELACIONADOS (ANTI-DUPLICAÇÃO)
 * ============================================================================ */

const REGRAS_RELACAO = [
  {
    familia: 'fed_politica_monetaria',
    pais: 'US',
    principal: /\b(fed\s+interest\s+rate|fomc.*interest\s+rate|federal\s+funds\s+rate|decis[ãa]o\s+de\s+juros\s+do\s+fed|interest\s+rate\s+decision)\b/i,
    operacional: /\b(iorb|interest\s+rate\s+on\s+reserve\s+balances|discount\s+rate|taxa\s+de\s+desconto|overnight\s+reverse\s+repo|fomc\s+economic\s+projections|dot\s+plot|fed\s+press\s+conference)\b/i,
    descricao: 'Decisão de juros do Federal Reserve e instrumentos operacionais de implementação monetária.',
  },
  {
    familia: 'copom_politica_monetaria',
    pais: 'BR',
    principal: /\b(selic|copom|taxa\s+de\s+juros|interest\s+rate\s+decision)\b/i,
    operacional: /\b(comunicado\s+do\s+copom|ata\s+do\s+copom|redesconto|compuls[óo]rio)\b/i,
    descricao: 'Decisão da taxa Selic (Copom) e instrumentos/comunicações associadas.',
  },
  {
    familia: 'bce_politica_monetaria',
    pais: 'EU',
    principal: /\b(ecb\s+interest\s+rate|main\s+refinancing|decis[ãa]o\s+de\s+juros\s+do\s+bce|interest\s+rate\s+decision)\b/i,
    operacional: /\b(deposit\s+facility\s+rate|marginal\s+lending\s+rate|taxa\s+de\s+dep[óo]sito)\b/i,
    descricao: 'Decisão de política monetária do Banco Central Europeu e corredores operacionais.',
  },
  {
    familia: 'boe_politica_monetaria',
    pais: 'GB',
    principal: /\b(boe\s+interest\s+rate|bank\s+rate|interest\s+rate\s+decision)\b/i,
    operacional: /\b(mpc\s+vote|asset\s+purchase|quantitative\s+tightening|minutes)\b/i,
    descricao: 'Decisão de juros do Bank of England e detalhamento operacional do MPC.',
  },
  {
    familia: 'boj_politica_monetaria',
    pais: 'JP',
    principal: /\b(boj\s+interest\s+rate|short-?term\s+policy\s+rate|interest\s+rate\s+decision)\b/i,
    operacional: /\b(yield\s+curve\s+control|jgb\s+purchase|boj\s+outlook)\b/i,
    descricao: 'Decisão de política monetária do Bank of Japan e instrumentos operacionais.',
  },
  {
    familia: 'cpi_bloco_inflacao',
    pais: '*',
    excluirPaises: ['BR'], // v1466: IPCA mensal e anual do Brasil saem como alertas separados por rodada (IBGE)
    principal: /\b(cpi\s+yoy|cpi\s+index|inflation\s+rate\s+yoy|ipca\s+mensal|ipca\s+12|consumer\s+price\s+index\s+yoy|pce\s+price\s+index\s+yoy)\b/i,
    operacional: /\b(core\s+cpi|cpi\s+ex\s+fresh\s+food|cpi\s+ex\s+(?:all\s+)?food\s+and\s+energy|cpi\s+mom|cpi\s+s\.a|cpi\s+n\.s\.a|core\s+pce|pce\s+mom|n[úu]cleo\s+do\s+ipca|cpi\s+nsa|inflation\s+rate\s+mom)\b/i,
    descricao: 'Pacote de inflação (índice cheio e núcleos divulgados simultaneamente).',
  },
  {
    familia: 'emprego_eua_bloco',
    pais: 'US',
    principal: /\b(non.?farm\s+payrolls?)\b/i,
    operacional: /\b(unemployment\s+rate|average\s+hourly\s+earnings|participation\s+rate|private\s+payrolls)\b/i,
    descricao: 'Relatório de emprego dos EUA (Payroll, desemprego e salários médios).',
  },
];

export function classificarPapelEvento(ev) {
  const p = String(ev?.p || '').toUpperCase();
  const txt = `${ev?.orig || ''} ${ev?.t || ''}`.trim();
  for (const r of REGRAS_RELACAO) {
    if (r.pais !== '*' && r.pais !== p) continue;
    if (r.excluirPaises && r.excluirPaises.includes(p)) continue;
    if (r.operacional.test(txt)) {
      return { familia: `${p}:${r.familia}`, papel: 'operacional_associado', descricao: r.descricao };
    }
    if (r.principal.test(txt)) {
      return { familia: `${p}:${r.familia}`, papel: 'decisao_principal', descricao: r.descricao };
    }
  }
  return { familia: null, papel: 'independente', descricao: '' };
}

/**
 * Seção 3: Agrupa eventos relacionados divulgados na mesma janela (até 90 min),
 * preservando todos os registros individuais e evitando dupla contagem de impacto.
 */
export function agruparEventosRelacionados(eventos, janelaMs = 90 * 60e3) {
  const itens = lista(eventos).filter(Boolean);
  const grupos = [];
  const usados = new Set();

  for (let i = 0; i < itens.length; i++) {
    if (usados.has(i)) continue;
    const base = itens[i];
    const papelBase = classificarPapelEvento(base);
    const tBase = Date.parse(base.em);
    const membrosIdx = [i];

    if (papelBase.familia && Number.isFinite(tBase)) {
      for (let j = i + 1; j < itens.length; j++) {
        if (usados.has(j)) continue;
        const outro = itens[j];
        const papelOutro = classificarPapelEvento(outro);
        const tOutro = Date.parse(outro.em);
        if (papelOutro.familia === papelBase.familia && Number.isFinite(tOutro) && Math.abs(tOutro - tBase) <= janelaMs) {
          membrosIdx.push(j);
        }
      }
    }

    membrosIdx.forEach((idx) => usados.add(idx));
    const membros = membrosIdx.map((idx) => {
      const ev = itens[idx];
      const cls = classificarPapelEvento(ev);
      return { ...ev, _papel: cls.papel, _familia: cls.familia };
    });

    const principal = membros.find((m) => m._papel === 'decisao_principal') || membros[0];
    const associados = membros.filter((m) => m !== principal);
    const temOperacional = associados.some((m) => m._papel === 'operacional_associado');

    grupos.push({
      familia: papelBase.familia,
      consolidado: associados.length > 0,
      evitou_dupla_contagem: associados.length > 0,
      principal,
      associados,
      registros_originais: membros.map(({ _papel, _familia, ...raw }) => raw),
      resumo_relacao: associados.length > 0
        ? `${principal.t || principal.orig} é o evento principal; ${associados.map((a) => a.t || a.orig).join(', ')} ${temOperacional ? 'atuam como medida(s) operacional(is)/associada(s) da mesma decisão — consolidados para evitar dupla contagem de impacto.' : 'pertencem ao mesmo pacote macroeconômico e foram consolidados.'}`
        : '',
    });
  }

  return grupos;
}

/* ============================================================================
 * 4. VALIDAÇÃO TEMPORAL, FONTES E QUALIDADE DOS DADOS (SEÇÕES 4 E 9)
 * ============================================================================ */

export const HIERARQUIA_FONTES = Object.freeze([
  { nivel: 1, rotulo: 'Banco central / órgão oficial', re: /\b(federal reserve|\bfed\b|bcb|banco central|copom|ecb|bce|bank of england|boe|bank of japan|boj|pboc|tesouro nacional|treasury|ministry of finance)\b/i },
  { nivel: 2, rotulo: 'Instituição estatística oficial', re: /\b(ibge|bls|bea|census|eurostat|ons|statistisches|destatis|nbs|fgv|caged)\b/i },
  { nivel: 3, rotulo: 'Bolsa / mercado oficial', re: /\b(b3|bmfbovespa|cme|nyse|nasdaq|ice|cboe|lse|eurex)\b/i },
  { nivel: 4, rotulo: 'Provedor financeiro reconhecido', re: /\b(tradingview|bloomberg|reuters|refinitiv|yahoo finance|investing|fred|st\.?\s*louis)\b/i },
]);

export function classificarFonte(nome) {
  const n = String(nome || '').trim();
  if (!n) return { nome: 'Fonte não informada', nivel: 5, rotulo: 'Fonte secundária / não identificada' };
  for (const h of HIERARQUIA_FONTES) {
    if (h.re.test(n)) return { nome: n, nivel: h.nivel, rotulo: h.rotulo };
  }
  return { nome: n, nivel: 5, rotulo: 'Fonte secundária' };
}

/**
 * Seção 9: Detecta divergências entre fontes e seleciona pela hierarquia oficial.
 */
export function avaliarFontesEDivergencias(fontes = []) {
  const entradas = lista(fontes)
    .filter((f) => f && f.fonte)
    .map((f) => ({
      ...classificarFonte(f.fonte),
      valor: num(f.valor),
      coletado_em: f.coletado_em || null,
    }))
    .sort((a, b) => a.nivel - b.nivel);

  if (!entradas.length) {
    return {
      principal: classificarFonte('TradingView Economic Calendar'),
      fontes: [classificarFonte('TradingView Economic Calendar')],
      divergencia: false,
      detalhe_divergencia: '',
    };
  }

  const comValor = entradas.filter((e) => e.valor != null);
  const principal = comValor[0] || entradas[0];
  let divergencia = false;
  let detalhe = '';

  if (comValor.length >= 2) {
    const distintos = comValor.filter((e) => Math.abs(e.valor - principal.valor) > 1e-6);
    if (distintos.length > 0) {
      divergencia = true;
      detalhe = `Divergência entre fontes: ${comValor.map((e) => `${e.nome} (${e.valor}${e.coletado_em ? ', ' + e.coletado_em : ''})`).join(' vs. ')}. Utilizado ${principal.nome} (hierarquia nível ${principal.nivel} — ${principal.rotulo}).`;
    }
  }

  return { principal, fontes: entradas, divergencia, detalhe_divergencia: detalhe };
}

/**
 * Seção 4: Validação temporal rigorosa (divulgação ≠ referência ≠ vigência) e integridade.
 */
export function validarTemporalEQualidade(ev, hist = [], reacao = [], opcoes = {}) {
  const alertas = [];
  const atualOk = num(ev?.atual) != null;
  const projOk = num(ev?.proj) != null;
  const antOk = num(ev?.ant) != null;

  if (!atualOk) alertas.push('Valor realizado ausente ou inválido.');
  if (!projOk) alertas.push('Consenso de mercado ausente (sem base para surpresa).');
  if (!antOk) alertas.push('Valor anterior ausente.');

  const divMs = Date.parse(ev?.data_divulgacao || ev?.em || '');
  const vigMs = Date.parse(ev?.data_vigencia || ev?.vigencia_em || '');
  const coletaMs = Date.parse(ev?.coletado_em || opcoes?.agoraIso || new Date().toISOString());

  let vigenciaDiferente = false;
  if (Number.isFinite(divMs) && Number.isFinite(vigMs) && Math.abs(vigMs - divMs) >= 3600e3) {
    vigenciaDiferente = true;
    if (vigMs < divMs) {
      alertas.push('Inconsistência temporal: data de vigência anterior à data de divulgação.');
    }
  }

  const txtMeta = `${ev?.t || ''} ${ev?.orig || ''} ${ev?.per || ''}`;
  const preliminar = /\b(prelim|preliminar|flash|pr[ée]via|1st est|advance)\b/i.test(txtMeta);
  const revisadoLabel = /\b(revised|revisad[oa]|final)\b/i.test(txtMeta);

  const ult = lista(hist).filter((h) => h && num(h.atual) != null).slice(-1)[0];
  const antOriginal = ult ? num(ult.atual) : (num(ev?.antOriginal) ?? null);
  let revisaoAnterior = null;
  if (antOk && antOriginal != null && Math.abs(Number(ev.ant) - antOriginal) > 1e-6) {
    revisaoAnterior = {
      anteriorPublicado: antOriginal,
      anteriorRevisado: Number(ev.ant),
      diferenca: Math.round((Number(ev.ant) - antOriginal) * 1e6) / 1e6,
      revisado_em: ev?.data_revisao || (Number.isFinite(divMs) ? new Date(divMs).toISOString() : null),
    };
    alertas.push(`Dado anterior revisado de ${fmtValorMotor(antOriginal, ev.un, ev.escala)} para ${fmtValorMotor(ev.ant, ev.un, ev.escala)}.`);
  }

  // Checa consistência temporal das cotações de reação
  const cotacoesIncompativeis = [];
  for (const r of lista(reacao)) {
    const tPre = Date.parse(r?.horario_pre || '');
    const tPos = Date.parse(r?.horario_pos || '');
    if (Number.isFinite(divMs) && Number.isFinite(tPos) && tPos < divMs) {
      cotacoesIncompativeis.push(`${r.n || r.k}: cotação posterior anterior à divulgação.`);
    }
    if (Number.isFinite(tPre) && Number.isFinite(tPos) && tPos <= tPre) {
      cotacoesIncompativeis.push(`${r.n || r.k}: horário posterior incompatível com o anterior.`);
    }
  }
  if (cotacoesIncompativeis.length) {
    alertas.push(`Cotações com horários incompatíveis descartadas/sinalizadas (${cotacoesIncompativeis.length}).`);
  }

  const fontesInfo = avaliarFontesEDivergencias(opcoes?.fontes || (ev?.fonte ? [{ fonte: ev.fonte, valor: ev.atual, coletado_em: ev.coletado_em }] : []));
  if (fontesInfo.divergencia) alertas.push(fontesInfo.detalhe_divergencia);

  const historicoInsuficiente = lista(hist).filter((h) => num(h?.atual) != null && num(h?.proj) != null).length < 6;

  return {
    ok: atualOk,
    alertas,
    preliminar,
    revisado: revisadoLabel || !!revisaoAnterior,
    revisaoAnterior,
    semConsenso: !projOk,
    historicoInsuficiente,
    cotacoesIncompativeis,
    divergenciaFontes: fontesInfo.divergencia,
    fontes: fontesInfo,
    unidade: String(ev?.un || ''),
    escala: String(ev?.escala || ''),
    temporal: {
      data_divulgacao: Number.isFinite(divMs) ? new Date(divMs).toISOString() : (ev?.em || null),
      fuso_original: ev?.fuso_original || 'UTC',
      horario_brasilia: Number.isFinite(divMs) ? dataHoraSp(divMs) : '',
      hora_brasilia: Number.isFinite(divMs) ? horaSp(divMs) : '',
      periodo_referencia: ev?.per || ev?.periodo_referencia || '',
      data_vigencia: Number.isFinite(vigMs) ? new Date(vigMs).toISOString() : (ev?.data_vigencia || null),
      horario_vigencia_brasilia: Number.isFinite(vigMs) ? dataHoraSp(vigMs) : '',
      vigencia_diferente_da_divulgacao: vigenciaDiferente,
      data_atualizacao: ev?.data_atualizacao || (Number.isFinite(coletaMs) ? new Date(coletaMs).toISOString() : null),
      data_revisao: revisaoAnterior?.revisado_em || ev?.data_revisao || null,
      fonte_original: fontesInfo.principal.nome,
      coletado_em: Number.isFinite(coletaMs) ? new Date(coletaMs).toISOString() : null,
    },
  };
}

/* ============================================================================
 * 5. MOTOR CONTEXTUAL DE ATIVOS E CLASSIFICAÇÃO INTELIGENTE (SEÇÕES 5 E 6)
 * ============================================================================ */

const JUSTIFICATIVA_ATIVO = Object.freeze({
  us2y: { canal: 'juros_nominais', motivo: 'Vértice curto mais sensível à trajetória esperada dos juros básicos (Fed).' },
  us10y: { canal: 'curva_juros', motivo: 'Referência global de taxa livre de risco, prêmio de termo e canal externo.' },
  us30y: { canal: 'curva_juros', motivo: 'Vértice longo sensível a expectativas de inflação de longo prazo e risco fiscal.' },
  dxy: { canal: 'cambio', motivo: 'Índice do dólar frente às moedas centrais; sintetiza diferencial de juros e fluxo global.' },
  usdjpy: { canal: 'cambio', motivo: 'Par mais sensível ao diferencial de juros entre BOJ e Fed e a surpresas de inflação no Japão.' },
  jp10y: { canal: 'curva_juros', motivo: 'JGB de 10 anos; captura diretamente reprecificação da política monetária do BOJ.' },
  nikkei: { canal: 'bolsa', motivo: 'Principal índice acionário japonês; sensível ao iene e à curva de juros doméstica.' },
  eurusd: { canal: 'cambio', motivo: 'Par principal da Zona do Euro; reage a expectativas de juros do BCE e inflação europeia.' },
  stoxx: { canal: 'bolsa', motivo: 'Índice acionário da Zona do Euro sensível a atividade, inflação e custo de capital europeu.' },
  gbpusd: { canal: 'cambio', motivo: 'Par da libra esterlina; captura reprecificação do Banco da Inglaterra (BoE).' },
  usdcny: { canal: 'cambio', motivo: 'Câmbio chinês; reflete política do PBoC, atividade e fluxo externo asiático.' },
  dolar: { canal: 'cambio', motivo: 'USD/BRL; principal termômetro de risco doméstico, diferencial de juros e fluxo cambial no Brasil.' },
  ibov: { canal: 'bolsa', motivo: 'Principal índice acionário brasileiro; sensível a juros domésticos (Selic/DI), inflação e fluxo externo.' },
  br10y: { canal: 'curva_juros', motivo: 'Título soberano brasileiro de 10 anos; reflete prêmio fiscal e expectativas de inflação/Selic.' },
  spx: { canal: 'bolsa', motivo: 'Referência global de apetite a risco e taxa de desconto acionária nos EUA.' },
  nasdaq: { canal: 'bolsa', motivo: 'Índice de tecnologia de longa duração; alta sensibilidade a movimentos nos juros reais e Treasuries.' },
  ouro: { canal: 'commodities', motivo: 'Ativo real sensível a juros reais americanos, dólar global e busca por proteção.' },
  btc: { canal: 'fluxo_capital', motivo: 'Ativo de liquidez global sensível a decisões de juros do Fed e condições financeiras.' },
});

const INDISPONIVEIS_POR_PAIS = Object.freeze({
  JP: [
    { k: 'jp2y', n: 'JGB 2 anos', canal: 'juros_nominais', status: 'indisponivel', motivo: 'Sem feed ativo verificado em /v1/mercado na infraestrutura atual.' },
    { k: 'topix', n: 'TOPIX', canal: 'bolsa', status: 'indisponivel', motivo: 'Índice TOPIX não integrado ao snapshot de mercado atual.' },
  ],
  BR: [
    { k: 'di_futuro', n: 'DI Futuro (B3)', canal: 'juros_nominais', status: 'indisponivel', motivo: 'Curva DI1 opera em /v1/juros, mas não entra no snapshot intradiário de /v1/mercado para reação imediata.' },
    { k: 'imab', n: 'IMA-B / NTN-B', canal: 'juros_reais', status: 'indisponivel', motivo: 'Sem feed intradiário de IMA-B/NTN-B na infraestrutura atual.' },
  ],
});

/**
 * Fase 2 (Frente 1): Seleção contextual detalhada por país, categoria e canais de transmissão.
 * Retorna lista ordenada de ativos com justificativa econômica + instrumentos relevantes indisponíveis.
 */
export function selecionarAtivosContextuaisDetalhado(ev) {
  const p = String(ev?.p || '').toUpperCase();
  const nat = detectarNaturezaIndicador(ev);
  let keys;

  if (p === 'JP') {
    keys = (nat === 'inflacao' || nat === 'juros_decisao' || nat === 'juros_operacional')
      ? ['usdjpy', 'jp10y', 'nikkei', 'dxy', 'us10y', 'ouro']
      : ['usdjpy', 'nikkei', 'jp10y', 'dxy', 'spx', 'ouro'];
  } else if (p === 'EU' || p === 'DE') {
    keys = (nat === 'inflacao' || nat === 'juros_decisao' || nat === 'juros_operacional')
      ? ['eurusd', 'us10y', 'stoxx', 'dxy', 'ouro', 'spx']
      : ['eurusd', 'stoxx', 'dxy', 'us10y', 'spx', 'ouro'];
  } else if (p === 'GB') {
    keys = ['gbpusd', 'dxy', 'us10y', 'spx', 'ouro'];
  } else if (p === 'CN') {
    keys = (nat === 'atividade' || nat === 'commodities' || nat === 'credito')
      ? ['usdcny', 'ibov', 'dolar', 'ouro', 'dxy', 'spx']
      : ['usdcny', 'dxy', 'dolar', 'ouro', 'spx', 'ibov'];
  } else if (p === 'BR') {
    if (nat === 'inflacao' || nat === 'juros_decisao' || nat === 'juros_operacional' || nat === 'fiscal') {
      keys = ['dolar', 'br10y', 'ibov', 'us10y', 'dxy', 'ouro'];
    } else if (nat === 'externo' || nat === 'commodities') {
      keys = ['dolar', 'ibov', 'dxy', 'ouro', 'us10y'];
    } else {
      keys = ['ibov', 'dolar', 'br10y', 'us10y', 'spx'];
    }
  } else if (p === 'US' && (nat === 'juros_decisao' || nat === 'juros_operacional')) {
    keys = ['dxy', 'us2y', 'us10y', 'nasdaq', 'spx', 'ouro', 'usdjpy', 'eurusd', 'us30y', 'btc'];
  } else if (nat === 'inflacao') {
    keys = ['us2y', 'us10y', 'dxy', 'nasdaq', 'spx', 'ouro', 'usdjpy', 'eurusd', 'dolar'];
  } else if (nat === 'emprego' || nat === 'atividade' || nat === 'confianca') {
    keys = ['us2y', 'us10y', 'dxy', 'spx', 'nasdaq', 'ouro', 'dolar'];
  } else if (nat === 'credito' || nat === 'fiscal') {
    keys = ['us10y', 'us30y', 'us2y', 'dxy', 'spx', 'ouro'];
  } else if (nat === 'commodities') {
    keys = ['ouro', 'dxy', 'dolar', 'ibov', 'us10y', 'spx'];
  } else if (nat === 'externo') {
    keys = ['dxy', 'dolar', 'usdjpy', 'eurusd', 'ouro', 'spx'];
  } else {
    keys = ['dxy', 'us2y', 'us10y', 'ouro', 'spx', 'dolar', 'ibov'];
  }

  const selecionados = keys.map((k, idx) => {
    const meta = JUSTIFICATIVA_ATIVO[k] || { canal: 'macro_geral', motivo: 'Ativo monitorado na cesta contextual.' };
    return { k, prioridade: idx + 1, canal: meta.canal, justificativa: meta.motivo };
  });
  const canais = [...new Set(selecionados.map((s) => s.canal))];
  const indisponiveis = (INDISPONIVEIS_POR_PAIS[p] || []).map((x) => ({ ...x }));

  return {
    pais: p || 'GLOBAL',
    categoria: nat,
    canais_transmissao: canais,
    selecionados,
    indisponiveis_no_catalogo: indisponiveis,
  };
}

export function selecionarAtivosContextuais(ev) {
  return selecionarAtivosContextuaisDetalhado(ev).selecionados.map((x) => x.k);
}

/** P-12: Matriz determinística de sensibilidade macroeconômica (sinal esperado para choque hawkish/positivo). */
export const MATRIZ_SENSIBILIDADE_MACRO = Object.freeze({
  US: {
    inflacao: { us2y: 1, us10y: 1, dxy: 1, ouro: -1, spx: -1, nasdaq: -1 },
    juros_decisao: { us2y: 1, us10y: 1, dxy: 1, ouro: -1, spx: -1, nasdaq: -1 },
    emprego: { us2y: 1, us10y: 1, dxy: 1 },
  },
  JP: {
    inflacao: { jp10y: 1, usdjpy: -1, nikkei: -1 },
    juros_decisao: { jp10y: 1, usdjpy: -1, nikkei: -1 },
  },
  EU: {
    inflacao: { eurusd: 1, stoxx: -1 },
    juros_decisao: { eurusd: 1, stoxx: -1 },
  },
  DE: {
    inflacao: { eurusd: 1, stoxx: -1 },
  },
  GB: {
    inflacao: { gbpusd: 1 },
    juros_decisao: { gbpusd: 1 },
  },
  BR: {
    inflacao: { dolar: 1, ibov: -1 },
    juros_decisao: { dolar: -1, ibov: -1 },
  },
});

/** P-12: Infere mapa de direção esperada determinística quando não há consenso/histórico condicional. */
export function inferirReferenciaSemConsenso(reg) {
  const p = String(reg?.p || '').toUpperCase();
  const mud = reg?.mudanca || analisarMudancaEconomica(reg, [], reg?.est || null);
  const nat = mud?.natureza || detectarNaturezaIndicador(reg);
  const tipo = mud?.tipo_metrica || classificarTipoMetrica(reg);
  const delta = mud?.mudanca_efetiva?.valor;
  // Não força convicção direcional em índices absolutos isolados ou estabilidade exata (0,00)
  if (tipo === 'nivel_indice' || delta == null || Math.abs(delta) < 1e-6) return {};
  if (mud?.mudanca_efetiva?.direcao === 'estabilidade_mensal_apos_alta') return {};
  const base = MATRIZ_SENSIBILIDADE_MACRO[p]?.[nat];
  if (!base) return {};
  const sgn = delta > 0 ? 1 : -1;
  const out = {};
  for (const [k, v] of Object.entries(base)) out[k] = v * sgn;
  return out;
}

/**
 * Fase 2 (Frente 5): Avalia os canais de transmissão macroeconômica esperados
 * e verifica se cada canal efetivamente apareceu nas cotações observadas.
 */
export function avaliarCanaisTransmissao(reg, reacao = [], mudanca = null) {
  const det = selecionarAtivosContextuaisDetalhado(reg);
  const mud = mudanca || reg?.mudanca || analisarMudancaEconomica(reg, [], reg?.est || null);
  const esp = inferirReferenciaSemConsenso({ ...reg, mudanca: mud });
  const mapaRx = new Map(lista(reacao).map((r) => [r.k, r]));

  const canais = det.selecionados.slice(0, 6).map((item) => {
    const rx = mapaRx.get(item.k);
    const dirEsp = esp[item.k] ?? null;
    if (!rx || !Number.isFinite(Number(rx.v))) {
      return {
        ativo: item.k, canal: item.canal, justificativa: item.justificativa,
        status: 'nao_observavel_sem_cotacao', variacao: null, direcao_esperada: dirEsp,
      };
    }
    const lim = rx.pb ? 1 : 0.05;
    if (Math.abs(Number(rx.v)) < lim || dirEsp == null) {
      return {
        ativo: item.k, canal: item.canal, justificativa: item.justificativa,
        status: 'sem_sinal_claro', variacao: rx.v, pb: !!rx.pb, direcao_esperada: dirEsp,
      };
    }
    const alinhado = Math.sign(Number(rx.v)) === dirEsp;
    return {
      ativo: item.k, canal: item.canal, justificativa: item.justificativa,
      status: alinhado ? 'confirmado_nos_dados' : 'contrariado_nos_dados',
      variacao: rx.v, pb: !!rx.pb, direcao_esperada: dirEsp,
    };
  });

  const confirmados = canais.filter((c) => c.status === 'confirmado_nos_dados').length;
  const contrariados = canais.filter((c) => c.status === 'contrariado_nos_dados').length;
  const semCotacao = canais.filter((c) => c.status === 'nao_observavel_sem_cotacao').length;

  return {
    pais: det.pais,
    categoria: det.categoria,
    canais,
    resumo: { confirmados, contrariados, sem_cotacao: semCotacao, total: canais.length },
    nota: 'Canais de transmissão representam hipóteses econômicas verificadas contra os dados observados, não causalidade automática.',
  };
}

/**
 * Fase 2 (Frente 5): Detecta divulgações simultâneas no mesmo país ou em países diferentes
 * dentro da janela temporal e identifica ativos potencialmente afetados por múltiplos eventos.
 */
export function detectarEventosSimultaneosCruzados(eventoPrincipal, todosEventos = [], janelaMs = 30 * 60e3) {
  const t0 = Date.parse(eventoPrincipal?.em || eventoPrincipal?.data_divulgacao || '');
  if (!Number.isFinite(t0)) {
    return { total: 0, mesmo_pais: [], outros_paises: [], ativos_sobrepostos: [], atribuicao_causal: 'sem_concorrentes' };
  }
  const ativosPrinc = new Set(selecionarAtivosContextuais(eventoPrincipal));
  const p0 = String(eventoPrincipal?.p || '').toUpperCase();
  const id0 = String(eventoPrincipal?.id || '');
  const mesmoPais = [];
  const outrosPaises = [];
  const sobrepostos = new Set();

  for (const ev of lista(todosEventos)) {
    if (!ev || (id0 && String(ev.id || '') === id0)) continue;
    const t = Date.parse(ev.em || ev.data_divulgacao || '');
    if (!Number.isFinite(t) || Math.abs(t - t0) > janelaMs) continue;
    const ativosEv = selecionarAtivosContextuais(ev);
    const intersec = ativosEv.filter((k) => ativosPrinc.has(k));
    intersec.forEach((k) => sobrepostos.add(k));
    const item = {
      id: String(ev.id || ''),
      pais: String(ev.p || '').toUpperCase(),
      indicador: ev.t || ev.orig || '',
      em: ev.em || null,
      diff_min: Math.round((t - t0) / 60e3),
      ativos_em_comum: intersec,
    };
    if (item.pais === p0) mesmoPais.push(item);
    else outrosPaises.push(item);
  }

  const total = mesmoPais.length + outrosPaises.length;
  const ativosSobrepostos = [...sobrepostos];
  const atribuicao = total === 0
    ? 'isolada_sem_simultaneos'
    : (ativosSobrepostos.length > 0 ? 'inconclusiva' : 'concorrencia_baixa');

  return {
    total,
    mesmo_pais: mesmoPais,
    outros_paises: outrosPaises,
    ativos_sobrepostos: ativosSobrepostos,
    atribuicao_causal: atribuicao,
    nota: atribuicao === 'inconclusiva'
      ? `Divulgações simultâneas afetam ativos em comum (${ativosSobrepostos.join(', ')}); não é possível atribuir a variação exclusivamente ao indicador principal.`
      : (total > 0 ? 'Eventos próximos detectados, sem sobreposição direta nos ativos prioritários.' : 'Sem eventos simultâneos detectados na janela.'),
  };
}

/**
 * Fase 2 (Frente 4): Compara a reação atual dos ativos com o comportamento histórico
 * em divulgações semelhantes, respeitando tamanho de amostra e evitando inferência causal.
 */
export function compararReacaoComHistorico(reacaoAtual = [], histCondicional = null, opcoes = {}) {
  const concorrentes = lista(opcoes?.eventosConcorrentes);
  if (!histCondicional || !Array.isArray(histCondicional.ativos) || !histCondicional.ativos.length) {
    return {
      disponivel: false,
      amostra_n: histCondicional?.n ?? 0,
      amostra_insuficiente: true,
      alinhamento_geral: 'inconclusivo',
      intensidade_geral: 'indeterminada',
      ativos: [],
      divergencia_com_simultaneos: concorrentes.length > 0,
      nota: 'Histórico condicional insuficiente ou indisponível para comparar com a reação atual. Correlação histórica não comprova causalidade.',
    };
  }

  const mapaHist = new Map(histCondicional.ativos.map((a) => [a.k, a]));
  const comparacoes = [];
  let alinhados = 0;
  let contrariados = 0;

  for (const rx of lista(reacaoAtual)) {
    const h = mapaHist.get(rx.k);
    if (!h || !Number.isFinite(Number(rx.v)) || !Number.isFinite(Number(h.mediana))) continue;
    const amostraInsuf = (h.amostra ?? 0) < 5;
    const lim = rx.pb ? 1 : 0.05;
    const absAt = Math.abs(Number(rx.v));
    const absMed = Math.abs(Number(h.mediana));
    let alinhamento = 'inconclusivo';
    if (!amostraInsuf && absAt >= lim && absMed >= lim) {
      if (Math.sign(Number(rx.v)) === Math.sign(Number(h.mediana))) { alinhamento = 'conforme_historico'; alinhados++; }
      else { alinhamento = 'contraria_historico'; contrariados++; }
    }
    let intensidade = 'indeterminada';
    if (!amostraInsuf && absMed >= lim) {
      const ratio = absAt / absMed;
      intensidade = ratio >= 1.35 ? 'mais_forte' : ratio <= 0.65 ? 'mais_fraca' : 'em_linha';
    }
    comparacoes.push({
      k: rx.k,
      n: rx.n || h.n,
      atual: rx.v,
      mediana_historica_d0: h.mediana,
      media_historica_d0: h.media ?? null,
      dispersao_d0: h.dispersao ?? null,
      amostra_n: h.amostra,
      amostra_insuficiente: amostraInsuf,
      consistencia_historica: h.consistencia || (amostraInsuf ? 'amostra_insuficiente' : 'moderada'),
      alinhamento,
      intensidade,
    });
  }

  const amostraInsufGeral = (histCondicional.n ?? 0) < 5 || comparacoes.every((c) => c.amostra_insuficiente);
  const alinhamentoGeral = amostraInsufGeral || (alinhados === 0 && contrariados === 0)
    ? 'inconclusivo'
    : (alinhados > contrariados ? 'conforme_historico' : contrariados > alinhados ? 'contraria_historico' : 'misto');

  const intensidadesValidas = comparacoes.map((c) => c.intensidade).filter((i) => i !== 'indeterminada');
  const intensidadeGeral = !intensidadesValidas.length
    ? 'indeterminada'
    : (intensidadesValidas.filter((i) => i === 'mais_forte').length > intensidadesValidas.length / 2
      ? 'mais_forte'
      : intensidadesValidas.filter((i) => i === 'mais_fraca').length > intensidadesValidas.length / 2
      ? 'mais_fraca'
      : 'em_linha');

  return {
    disponivel: comparacoes.length > 0,
    amostra_n: histCondicional.n ?? 0,
    amostra_insuficiente: amostraInsufGeral,
    alinhamento_geral: alinhamentoGeral,
    intensidade_geral: intensidadeGeral,
    ativos: comparacoes,
    divergencia_com_simultaneos: alinhamentoGeral === 'contraria_historico' && concorrentes.length > 0,
    nota: amostraInsufGeral
      ? `Amostra histórica reduzida (${histCondicional.n ?? 0} observações): comparação não conclusiva. Correlação histórica não comprova causalidade.`
      : `Comparação baseada em ${histCondicional.n} divulgações semelhantes. Correlação histórica não comprova causalidade.`,
  };
}

/**
 * Seção 6: Classificação inteligente da reação com contagem explícita da amostra,
 * bloqueio de confirmação com 1 ativo e sinalização de fatores concorrentes.
 */
export function classificarReacaoV2(reg, opcoes = {}) {
  const selecionados = selecionarAtivosContextuais(reg);
  const reacaoBruta = lista(reg?.reacao);
  const emMs = Date.parse(reg?.data_divulgacao || reg?.em || '');

  // Filtra apenas ativos com janela temporal consistente quando timestamps existem
  const reacaoValida = reacaoBruta.filter((x) => {
    if (!x || !Number.isFinite(Number(x.v))) return false;
    if (x.horario_pos && Number.isFinite(emMs)) {
      const tPos = Date.parse(x.horario_pos);
      if (Number.isFinite(tPos) && tPos < emMs) return false;
    }
    if (x.horario_pre && x.horario_pos) {
      const tPre = Date.parse(x.horario_pre);
      const tPos = Date.parse(x.horario_pos);
      if (Number.isFinite(tPre) && Number.isFinite(tPos) && tPos <= tPre) return false;
    }
    return true;
  });

  const consultados = Math.max(selecionados.length, reacaoBruta.length);
  const validos = reacaoValida.length;
  const semDados = Math.max(0, consultados - validos);

  const est = reg?.est || {};
  const surpresaVal = num(est.surpresa ?? (num(reg?.atual) != null && num(reg?.proj) != null ? Number(reg.atual) - Number(reg.proj) : null));
  const semSurpresa = surpresaVal != null && Math.abs(surpresaVal) < 1e-6;
  const concorrentes = lista(opcoes?.eventosConcorrentes || reg?.eventos_concorrentes).filter(Boolean);

  const relevantes = reacaoValida.filter((x) => Math.abs(Number(x.v)) >= (x.pb ? 1 : 0.05));

  // Referência direcional esperada (histórico condicional + direção do Schwartz)
  const ref = new Map();
  for (const a of lista(reg?.hist?.ativos)) {
    if (a?.k && Number.isFinite(a.mediana) && Math.abs(a.mediana) >= (a.pb ? 1 : 0.05)) {
      ref.set(a.k, Math.sign(a.mediana));
    }
  }
  const dir = reg?.leitura?.direcao;
  if (dir?.ativo && ['sobe', 'cai'].includes(dir.sentido)) {
    ref.set(dir.ativo, dir.sentido === 'sobe' ? 1 : -1);
  }
  // P-12: Quando não há histórico condicional nem direção da IA (ex.: sem consenso publicado),
  // aplica matriz determinística de sensibilidade macroeconômica por país e classe do indicador.
  if (ref.size === 0) {
    const sens = inferirReferenciaSemConsenso(reg);
    for (const [k, sgn] of Object.entries(sens)) ref.set(k, sgn);
  }

  let compativeis = 0;
  let contrarios = 0;
  let comparados = 0;
  const ativosCompativeis = [];
  const ativosContrarios = [];
  const ativosInconclusivos = [];
  for (const x of reacaoValida) {
    const ehRelevante = Math.abs(Number(x.v)) >= (x.pb ? 1 : 0.05);
    const esp = ref.get(x.k);
    if (!ehRelevante || !esp) {
      ativosInconclusivos.push({ k: x.k, n: x.n, v: x.v, pb: !!x.pb });
      continue;
    }
    comparados++;
    if (Math.sign(x.v) === esp) {
      compativeis++;
      ativosCompativeis.push({ k: x.k, n: x.n, v: x.v, pb: !!x.pb });
    } else {
      contrarios++;
      ativosContrarios.push({ k: x.k, n: x.n, v: x.v, pb: !!x.pb });
    }
  }
  const exibirReacao = validos >= 2;
  const RE_SIMULTANEO_ALTO = /\b(payroll|non.?farm|cpi|pce|fomc|fed|copom|selic|interest rate|gdp|pib|ipca)\b/i;
  const relevanciaSimultanea = concorrentes.length
    ? (concorrentes.some((c) => RE_SIMULTANEO_ALTO.test(String(c?.t || c?.orig || c || ''))) ? 'alta' : 'moderada')
    : 'nenhuma';

  const taxaCobertura = consultados > 0 ? validos / consultados : 0;
  const nivelCobertura = validos === 0
    ? 'insuficiente'
    : validos < 2 || taxaCobertura < 0.4
    ? 'baixa'
    : taxaCobertura < 0.75
    ? 'moderada'
    : 'alta';

  const cobertura = {
    consultados,
    validos,
    relevantes: relevantes.length,
    compativeis,
    contrarios,
    sem_dados: semDados,
    nivel: nivelCobertura,
  };

  const notaCobertura = `Ativos consultados: ${consultados} · válidos: ${validos} · compatíveis: ${compativeis} · contrários: ${contrarios} · sem dados: ${semDados} (cobertura ${nivelCobertura}).`;
  const notaConcorrente = concorrentes.length
    ? ` Atenção: ${concorrentes.length} evento(s) simultâneo(s) (${concorrentes.map((c) => c.t || c.orig || c).join(', ')}) impedem atribuição causal exclusiva.`
    : '';
  const notaSemSurpresa = semSurpresa ? ' [SEM SURPRESA frente ao consenso — avalia-se a reação à mudança efetiva/comunicação.]' : '';

  const baseOut = {
    exibir_reacao: exibirReacao,
    ativos_compativeis: ativosCompativeis,
    ativos_contrarios: ativosContrarios,
    ativos_inconclusivos: ativosInconclusivos,
    relevancia_simultanea: relevanciaSimultanea,
    sem_surpresa: semSurpresa,
    cobertura,
    fatores_concorrentes: concorrentes,
  };

  // Caso 7 e Caso 9: zero ativos ou apenas 1 ativo válido -> NUNCA declara confirmação/contradição robusta
  if (validos === 0) {
    return {
      ...baseOut,
      codigo: 'REAÇÃO INCOMPLETA',
      categoria_v2: 'REAÇÃO INCOMPLETA',
      veredito_ativos: 'INCONCLUSIVO',
      justificativa: `Ainda não há cotações pós-divulgação disponíveis para avaliar a reação dos ativos. ${notaCobertura}${notaSemSurpresa}`,
    };
  }

  if (validos < 2 || relevantes.length < 2) {
    return {
      ...baseOut,
      codigo: 'REAÇÃO INCOMPLETA',
      categoria_v2: validos === 1 ? 'REAÇÃO INCONCLUSIVA' : 'REAÇÃO INCOMPLETA',
      veredito_ativos: 'INCONCLUSIVO',
      justificativa: `Apenas ${validos} ativo(s) válido(s) (${relevantes.length} com movimento mensurável); cobertura insuficiente para confirmação macroeconômica robusta. ${notaCobertura}${notaConcorrente}${notaSemSurpresa}`,
    };
  }

  if (comparados === 0) {
    const pos = relevantes.filter((x) => x.v > 0).length;
    const neg = relevantes.length - pos;
    if (pos > 0 && neg > 0) {
      return {
        ...baseOut,
        codigo: 'CONFLITO MACRO',
        categoria_v2: 'REAÇÃO MISTA',
        veredito_ativos: 'INCONCLUSIVO',
        justificativa: `Os ativos observados reagem em direções opostas sem referência histórica suficiente para direção única. ${notaCobertura}${notaConcorrente}${notaSemSurpresa}`,
      };
    }
    return {
      ...baseOut,
      codigo: 'REAÇÃO INCOMPLETA',
      categoria_v2: 'REAÇÃO INCONCLUSIVA',
      veredito_ativos: 'INCONCLUSIVO',
      justificativa: `Há movimento nos ativos, mas sem referência de consenso/histórico suficiente para confirmar direção macro. ${notaCobertura}${notaConcorrente}${notaSemSurpresa}`,
    };
  }

  const taxaConf = compativeis / comparados;
  const taxaDiv = contrarios / comparados;

  if (taxaConf >= 0.65) {
    return {
      ...baseOut,
      codigo: 'CONFIRMAÇÃO',
      categoria_v2: concorrentes.length ? 'REAÇÃO INCONCLUSIVA' : 'CONFIRMAÇÃO',
      veredito_ativos: concorrentes.length ? 'INCONCLUSIVO' : 'CONFIRMA',
      justificativa: `${compativeis} de ${comparados} ativo(s) com referência reagem no sentido compatível com a leitura macro. ${notaCobertura}${notaConcorrente}${notaSemSurpresa}`,
    };
  }
  if (taxaDiv >= 0.65) {
    return {
      ...baseOut,
      codigo: 'DIVERGÊNCIA',
      categoria_v2: 'CONTRADIÇÃO',
      veredito_ativos: 'CONTRADIZ',
      justificativa: `${contrarios} de ${comparados} ativo(s) com referência reagem em sentido contrário à interpretação macro. ${notaCobertura}${notaConcorrente}${notaSemSurpresa}`,
    };
  }
  return {
    ...baseOut,
    codigo: 'CONFLITO MACRO',
    categoria_v2: 'REAÇÃO MISTA',
    veredito_ativos: 'INCONCLUSIVO',
    justificativa: `Sinais mistos entre os ativos (${compativeis} compatível(is) vs. ${contrarios} contrário(s)); existem forças opostas no pregão. ${notaCobertura}${notaConcorrente}${notaSemSurpresa}`,
  };
}

/* ============================================================================
 * 10. SISTEMA DE CONFIANÇA DA ANÁLISE (SEPARADO DE SURPRESA E REAÇÃO)
 * ============================================================================ */

export function calcularConfiancaAnalise(reg, validacao, classificacao) {
  const limitacoes = [];
  let pontos = 100;

  const rotuloNivelDim = (sc) => (sc >= 80 ? 'Alta' : sc >= 55 ? 'Moderada' : sc >= 30 ? 'Baixa' : 'Insuficiente');

  if (!validacao?.ok) {
    return {
      nivel: 'Dados insuficientes',
      score: 0,
      dimensoes: {
        dados: { nivel: 'Insuficiente', score: 0, motivo: 'Valor realizado ausente ou inválido.' },
        interpretacao_economica: { nivel: 'Insuficiente', score: 0, motivo: 'Sem dado publicado para interpretação.' },
        reacao_mercado: { nivel: 'Sem cotações disponíveis', score: 0, disponivel: false, motivo: 'Sem base de divulgação.' },
      },
      limitacoes: ['Valor realizado ausente ou inválido.'],
      aviso_nao_certeza: 'Confiança mede a qualidade dos dados disponíveis, nunca certeza sobre o futuro do mercado.',
    };
  }

  const nivelFonte = validacao?.fontes?.principal?.nivel ?? 4;
  if (nivelFonte >= 5) { pontos -= 25; limitacoes.push('Fonte secundária sem confirmação oficial.'); }
  else if (nivelFonte === 4) { pontos -= 8; }

  if (validacao.semConsenso) { pontos -= 22; limitacoes.push('Sem consenso de mercado publicado.'); }
  if (validacao.historicoInsuficiente || (reg?.est?.n ?? 0) < 6) { pontos -= 18; limitacoes.push('Histórico insuficiente para medir desvio-padrão.'); }
  else if ((reg?.est?.n ?? 0) < 10) { pontos -= 8; limitacoes.push('Amostra histórica pequena (< 10 divulgações).'); }

  if (validacao.divergenciaFontes) { pontos -= 20; limitacoes.push('Divergência detectada entre fontes.'); }
  if (validacao.preliminar) { pontos -= 8; limitacoes.push('Leitura preliminar sujeita a revisão.'); }
  if (validacao.revisado) { pontos -= 6; limitacoes.push('Dado anterior sofreu revisão.'); }
  if (lista(validacao.cotacoesIncompativeis).length) { pontos -= 15; limitacoes.push('Cotações com horários incompatíveis descartadas.'); }

  const validos = classificacao?.cobertura?.validos ?? lista(reg?.reacao).length;
  if (validos === 0) { pontos -= 28; limitacoes.push('Sem cotações pós-divulgação.'); }
  else if (validos === 1) { pontos -= 20; limitacoes.push('Baixa cobertura de mercado (apenas 1 ativo válido).'); }

  if (lista(classificacao?.fatores_concorrentes).length) {
    pontos -= 12;
    limitacoes.push('Evento(s) simultâneo(s) dificultam isolar causalidade.');
  }

  pontos = Math.max(0, Math.min(100, pontos));

  // Regra obrigatória (Seção 10): dados incompletos NUNCA recebem "Alta confiança"
  const incompleto = validacao.semConsenso || validos < 2 || validacao.divergenciaFontes || validacao.historicoInsuficiente;
  let nivel = 'Alta confiança';
  if (pontos < 35) nivel = 'Dados insuficientes';
  else if (pontos < 60) nivel = 'Baixa confiança';
  else if (pontos < 82 || incompleto) nivel = 'Confiança moderada';

  // v1417 (Seção 10): Separação em 3 dimensões independentes
  // 1) Confiança nos dados (fonte, divergência, preliminar, revisão) — NÃO depende de cotações ou consenso
  let scDados = 100;
  const motDados = [];
  if (nivelFonte >= 5) { scDados -= 30; motDados.push('fonte secundária'); }
  else if (nivelFonte === 4) { scDados -= 8; }
  if (validacao.divergenciaFontes) { scDados -= 25; motDados.push('divergência entre fontes'); }
  if (validacao.preliminar) { scDados -= 10; motDados.push('leitura preliminar'); }
  if (validacao.revisado) { scDados -= 6; motDados.push('anterior revisado'); }
  scDados = Math.max(0, Math.min(100, scDados));

  // 2) Confiança na interpretação econômica — NÃO é reduzida por ausência de cotações; sem consenso reduz apenas o aspecto de surpresa
  let scInterp = 95;
  const motInterp = [];
  if (validacao.semConsenso) { scInterp -= 14; motInterp.push('sem consenso (impacta apenas surpresa)'); }
  if (validacao.historicoInsuficiente || (reg?.est?.n ?? 0) < 6) { scInterp -= 14; motInterp.push('histórico limitado'); }
  if (validacao.revisado) { scInterp -= 8; motInterp.push('revisão altera base de comparação'); }
  if (validacao.divergenciaFontes) { scInterp -= 15; motInterp.push('divergência entre fontes'); }
  scInterp = Math.max(0, Math.min(100, scInterp));

  // 3) Confiança na reação do mercado — depende de cotações, consistência e eventos simultâneos
  const temConcorrentes = lista(classificacao?.fatores_concorrentes).length > 0;
  let reacaoDim;
  if (validos < 2) {
    reacaoDim = {
      nivel: validos === 0 ? 'Sem cotações disponíveis' : 'Insuficiente',
      score: 0,
      disponivel: false,
      motivo: validos === 0 ? 'Sem cotações pós-divulgação disponíveis.' : 'Apenas 1 ativo válido (insuficiente para avaliação robusta).',
    };
  } else {
    let scReac = 92;
    const motReac = [];
    if (validos < 4) { scReac -= 12; motReac.push(`cobertura parcial (${validos} ativos)`); }
    if (lista(validacao.cotacoesIncompativeis).length) { scReac -= 18; motReac.push('cotações com horário incompatível descartadas'); }
    if (temConcorrentes) {
      scReac -= classificacao?.relevancia_simultanea === 'alta' ? 28 : 18;
      motReac.push('eventos simultâneos contaminam atribuição causal');
    }
    if ((classificacao?.cobertura?.compativeis || 0) > 0 && (classificacao?.cobertura?.contrarios || 0) > 0) {
      scReac -= 18;
      motReac.push('ativos em direções opostas');
    }
    scReac = Math.max(0, Math.min(100, scReac));
    reacaoDim = {
      nivel: rotuloNivelDim(scReac),
      score: scReac,
      disponivel: true,
      motivo: motReac.length ? motReac.join('; ') : 'Cotações pós-divulgação consistentes e sem interferência simultânea.',
    };
  }

  return {
    nivel,
    score: pontos,
    dimensoes: {
      dados: { nivel: rotuloNivelDim(scDados), score: scDados, motivo: motDados.length ? motDados.join('; ') : 'Dado publicado por fonte reconhecida sem divergências.' },
      interpretacao_economica: { nivel: rotuloNivelDim(scInterp), score: scInterp, motivo: motInterp.length ? motInterp.join('; ') : 'Base consistente para leitura macroeconômica.' },
      reacao_mercado: reacaoDim,
    },
    criterios: {
      fonte_nivel: nivelFonte,
      consenso_disponivel: !validacao.semConsenso,
      historico_n: reg?.est?.n ?? 0,
      ativos_validos: validos,
      divergencia_fontes: !!validacao.divergenciaFontes,
      revisao_anterior: !!validacao.revisaoAnterior,
    },
    limitacoes,
    aviso_nao_certeza: 'Confiança mede qualidade e cobertura dos dados, não certeza sobre o comportamento futuro do mercado.',
  };
}

/* ============================================================================
 * 7, 8 E 12. ESTRUTURA EM 10 BLOCOS, MUNGER INDEPENDENTE E AUDITORIA
 * ============================================================================ */

export function gerarContrapontoMungerPadrao(reg, mudanca, validacao, classificacao) {
  const concorrentes = lista(classificacao?.fatores_concorrentes);
  const riscosConcretos = [];

  if (validacao?.semConsenso) {
    riscosConcretos.push('Ausência de consenso publicado impede medir o grau de surpresa já precificado pelo mercado; a leitura apoia-se apenas na variação contra o período anterior.');
  }
  if (mudanca?.revisao?.houve) {
    riscosConcretos.push(`A revisão do dado anterior (${mudanca.revisao.resumo.replace(/\.$/, '')}) altera a base de comparação e pode mascarar ou exagerar a tendência real do indicador.`);
  }
  if (mudanca?.tipo_metrica === 'nivel_indice') {
    riscosConcretos.push('O indicador é um nível de índice absoluto, não taxa percentual: uma oscilação pontual no nível não comprova tendência consistente de desinflação ou aceleração.');
  }
  if (concorrentes.length) {
    riscosConcretos.push(`Divulgação simultânea com ${concorrentes.map((c) => c.t || c.orig || c).join(', ')} contamina a reação intradiária e impede atribuir o movimento de preços exclusivamente a este dado.`);
  }
  if ((classificacao?.cobertura?.validos ?? 0) >= 2 && (classificacao?.cobertura?.contrarios ?? 0) > 0) {
    riscosConcretos.push('Ativos de referência reagiram em direções opostas, sugerindo fatores exógenos (fluxo técnico, posicionamento prévio ou narrativa concorrente) sobrepondo-se ao dado.');
  }
  if (mudanca?.alerta_sem_surpresa_com_mudanca) {
    riscosConcretos.push('O dado veio em linha com o consenso, mas houve mudança econômica efetiva; o risco é tratar ausência de surpresa estatística como neutralidade macroeconômica.');
  }
  if (validacao?.historicoInsuficiente) {
    riscosConcretos.push('Amostra histórica reduzida impede calibrar se a magnitude atual está dentro ou fora do padrão histórico do indicador.');
  }
  if (riscosConcretos.length < 2) {
    const nat = mudanca?.natureza || detectarNaturezaIndicador(reg);
    if (nat === 'inflacao') {
      riscosConcretos.push('Uma desaceleração ou aceleração pontual pode refletir itens voláteis (energia/alimentos) e não persistência nos núcleos de serviços.');
    } else if (nat === 'emprego') {
      riscosConcretos.push('Leituras de emprego sofrem revisões frequentes nos meses seguintes e podem divergir entre pesquisa de estabelecimentos e de domicílios.');
    } else if (nat === 'juros_decisao' || nat === 'juros_operacional') {
      riscosConcretos.push('O comunicado e o balanço de riscos do banco central podem pesar mais na curva futura do que a decisão pontual da taxa.');
    } else {
      riscosConcretos.push('Um dado isolado pode representar ruído sazonal ou ajuste pontual, exigindo confirmação nas próximas divulgações.');
    }
  }

  const leMunger = reg?.leitura?.munger && typeof reg.leitura.munger === 'object' ? reg.leitura.munger : null;
  if (leMunger && leMunger.premissa_mais_fragil) {
    return {
      ...leMunger,
      riscos_concretos: Array.isArray(leMunger.riscos_concretos) && leMunger.riscos_concretos.length ? leMunger.riscos_concretos : riscosConcretos.slice(0, 4),
    };
  }

  let premissa = riscosConcretos[0] || 'Assumir que um único dado isolado define a trajetória dos juros ou dos ativos sem confirmação na curva e na próxima divulgação.';
  let erroPossivel = 'Confundir movimento imediato de preço com tendência macroeconômica duradoura.';
  let falta = [];

  if (validacao?.semConsenso) falta.push('consenso de mercado para dimensionar a surpresa');
  if (validacao?.historicoInsuficiente) falta.push('série histórica suficiente para calibrar a reação típica');
  if ((classificacao?.cobertura?.validos ?? 0) < 2) falta.push('cotações pós-divulgação de múltiplos ativos relevantes');
  if (mudanca?.revisao?.houve) {
    premissa = 'Ler apenas a manchete do dado atual ignorando que o período anterior foi revisado, alterando a trajetória subjacente.';
  } else if (mudanca?.alerta_sem_surpresa_com_mudanca) {
    premissa = 'Tratar "em linha com o consenso" como evento neutro, ignorando que houve mudança efetiva nas condições monetárias/econômicas.';
  } else if (concorrentes.length) {
    premissa = `Atribuir o movimento dos ativos exclusivamente a ${reg?.t || reg?.orig} quando houve evento(s) simultâneo(s): ${concorrentes.map((c) => c.t || c.orig || c).join(', ')}.`;
    erroPossivel = 'Confundir correlação temporal com causalidade direta.';
  }

  return {
    premissa_mais_fragil: premissa,
    erro_possivel: erroPossivel,
    informacao_faltante: falta.length ? `Faltam: ${falta.join('; ')}.` : 'Composição interna (núcleos/aberturas) e comunicação subsequente do banco central.',
    explicacao_alternativa: concorrentes.length
      ? 'O movimento pode refletir posicionamento prévio ou reação a outro evento simultâneo na mesma janela.'
      : 'Fluxo técnico, realização de lucros ou precificação antecipada antes do horário da divulgação.',
    cenario_invalidacao: reg?.leitura?.invalida || 'Reversão intradiária dos ativos de referência anulando a direção inicial.',
    risco_causalidade: concorrentes.length
      ? 'Alto risco de atribuição causal indevida devido a fatores concorrentes na mesma janela.'
      : 'Correlação intradiária após um indicador não prova causalidade isolada.',
    riscos_concretos: riscosConcretos.slice(0, 4),
    resumo: reg?.leitura?.risco || premissa,
  };
}

export function montarEstrutura10Blocos(reg, { mudanca, validacao, classificacao, confianca, munger, relacao }) {
  const v = (x) => fmtValorMotor(x, reg.un, reg.escala);
  const le = reg?.leitura || {};
  const est10 = le.estrutura_10 && typeof le.estrutura_10 === 'object' ? le.estrutura_10 : {};

  const fato = est10.fato || `${reg.t || reg.orig} foi divulgado em ${v(reg.atual)}${reg.per ? ` (referência: ${reg.per})` : ''}; anterior em ${v(reg.ant)}${mudanca.revisao.houve ? ` (revisado de ${v(mudanca.revisao.anterior_original)})` : ''}. Divulgação: ${validacao.temporal.horario_brasilia || '—'} BRT${validacao.temporal.vigencia_diferente_da_divulgacao ? ` · Vigência: ${validacao.temporal.horario_vigencia_brasilia} BRT` : ''}.`;
  const surpresa = est10.surpresa || (mudanca.surpresa.disponivel
    ? `Consenso: ${v(reg.proj)} · Veio: ${v(reg.atual)} · Surpresa: ${mudanca.surpresa.formatado}${mudanca.surpresa.zero ? ' (em linha com o consenso — surpresa zero)' : ''}.`
    : 'Sem consenso de mercado publicado; não foi calculada surpresa contra consenso inexistente.');
  const mudancaEconomica = est10.mudanca_economica || mudanca.mudanca_efetiva.resumo;
  const interpretacao = est10.interpretacao || le.interpretacao || le.texto || mudanca.implicacao_monetaria;
  const impactoMercados = est10.impacto_mercados || (lista(reg.reacao).length
    ? `Observado (${classificacao.categoria_v2}): ${reg.reacao.map((x) => `${x.n} ${x.pb ? sinal(x.v, 1) + ' pb' : sinal(x.v) + '%'}`).join('; ')}. ${classificacao.justificativa}`
    : `Sem cotações pós-divulgação suficientes (${classificacao.categoria_v2}). Não há base para afirmar reação observada.`);
  const cenarios = est10.cenarios || 'Cenário base: manutenção da leitura condicional se os ativos sustentarem a direção no fechamento. Cenário alternativo: reversão dos juros/câmbio indicando precificação prévia ou força concorrente.';
  const confirmacao = est10.confirmacao || le.confirma || 'Sustentação da reação nos ativos de referência do país após a absorção inicial do dado.';
  const invalidacao = est10.invalidacao || le.invalida || 'Reversão completa dos ativos de referência no mesmo pregão ou revisão relevante na leitura seguinte.';
  const conclusao = est10.conclusao || le.conclusao || (classificacao.exibir_reacao
    ? `${classificacao.categoria_v2} (${confianca.nivel}). ${mudanca.alerta_sem_surpresa_com_mudanca ? 'Sem surpresa no consenso, porém com mudança econômica efetiva.' : classificacao.justificativa}`
    : `${mudanca.mudanca_efetiva.resumo} Confiança na interpretação: ${confianca?.dimensoes?.interpretacao_economica?.nivel || confianca.nivel}.`);
  const acompanhamento = est10.acompanhamento || `Acompanhar próximos dados de inflação/atividade de ${reg.p || 'origem'}, comunicação do banco central e fechamento de ${selecionarAtivosContextuais(reg).slice(0, 4).join(', ').toUpperCase()}.`;

  return {
    fato,
    surpresa,
    mudanca_economica: mudancaEconomica,
    interpretacao,
    impacto_mercados: impactoMercados,
    cenarios,
    confirmacao,
    invalidacao,
    conclusao,
    acompanhamento,
    eventos_relacionados: relacao?.resumo_relacao || '',
    munger,
  };
}

/**
 * v1417 (Seção 5): Estrutura macroeconômica obrigatória do Schwartz em 4 blocos:
 * FATO | INTERPRETAÇÃO | REAÇÃO DO MERCADO (apenas com cotações suficientes) | CONCLUSÃO
 */
export function montarEstrutura4Blocos(reg, { mudanca, validacao, classificacao, confianca, relacao }) {
  const v = (x) => fmtValorMotor(x, reg.un, reg.escala);
  const le = reg?.leitura || {};
  const e4 = le.estrutura_4 && typeof le.estrutura_4 === 'object' ? le.estrutura_4 : {};
  const dv = mudanca?.direcao_visual || classificarDirecaoVisual(reg, mudanca);

  // 1) FATO
  const partesFato = [
    `${reg.t || reg.orig} foi divulgado em ${v(reg.atual)}${reg.per ? ` (${reg.per})` : ''}.`,
    mudanca?.surpresa?.disponivel
      ? `Consenso: ${v(reg.proj)} (${dv.simbolo} ${dv.rotulo_curto}; diferença de ${mudanca.surpresa.formatado}).`
      : 'Consenso: não disponível (sem base para cálculo de surpresa estatística).',
    reg.ant != null
      ? `Anterior: ${v(reg.ant)}${mudanca?.revisao?.houve ? ` (revisado de ${v(mudanca.revisao.anterior_original)})` : ''}.`
      : '',
    mudanca?.mudanca_efetiva?.disponivel
      ? `Mudança efetiva frente ao anterior: ${mudanca.mudanca_efetiva.formatado}${mudanca.variacao_pct_sobre_anterior != null ? ` (${sinal(mudanca.variacao_pct_sobre_anterior, 2)}%)` : ''}.`
      : '',
  ].filter(Boolean);
  const fato = e4.fato || partesFato.join(' ');

  // 2) INTERPRETAÇÃO
  const partesInterp = [
    le.interpretacao || mudanca?.implicacao_monetaria || '',
    mudanca?.nota_metrica || '',
    mudanca?.revisao?.houve ? mudanca.revisao.resumo : '',
    relacao?.consolidado && relacao.resumo_relacao ? relacao.resumo_relacao : '',
  ].filter(Boolean);
  const interpretacao = e4.interpretacao || partesInterp.join(' ');

  // 3) REAÇÃO DO MERCADO (APENAS quando exibir_reacao === true, ou seja, validos >= 2)
  let reacaoMercado = '';
  if (classificacao?.exibir_reacao) {
    if (e4.reacao_mercado) {
      reacaoMercado = e4.reacao_mercado;
    } else {
      const ativosTxt = lista(reg.reacao).map((x) => `${x.n} ${x.pb ? sinal(x.v, 1) + ' pb' : sinal(x.v) + '%'}`).join('; ');
      const compTxt = classificacao.ativos_compativeis?.length
        ? `Compatíveis: ${classificacao.ativos_compativeis.map((a) => a.n).join(', ')}.`
        : '';
      const contTxt = classificacao.ativos_contrarios?.length
        ? `Contrários: ${classificacao.ativos_contrarios.map((a) => a.n).join(', ')}.`
        : '';
      const concTxt = classificacao.fatores_concorrentes?.length
        ? `Eventos simultâneos (${classificacao.fatores_concorrentes.map((c) => c.t || c.orig || c).join(', ')}) reduzem a confiança de atribuição causal exclusiva.`
        : 'Movimentos observados após a divulgação não comprovam causalidade isolada.';
      reacaoMercado = [`Ativos observados: ${ativosTxt}.`, `Leitura dos ativos: ${classificacao.veredito_ativos}.`, compTxt, contTxt, concTxt].filter(Boolean).join(' ');
    }
  }

  // 4) CONCLUSÃO
  let conclusao = e4.conclusao || le.conclusao || '';
  if (!conclusao) {
    const oQueMudou = mudanca?.mudanca_efetiva?.houve_mudanca
      ? `Mudança efetiva de ${mudanca.mudanca_efetiva.formatado} frente ao período anterior`
      : 'Estabilidade na margem frente ao período anterior';
    const vies = mudanca?.surpresa?.disponivel
      ? `resultado ${dv.rotulo_curto.toLowerCase()} do consenso`
      : 'sem consenso para surpresa, leitura ancorada na trajetória frente ao anterior';
    const confirmar = classificacao?.exibir_reacao
      ? `Veredito de mercado: ${classificacao.veredito_ativos} (confiança na interpretação: ${confianca?.dimensoes?.interpretacao_economica?.nivel || confianca?.nivel || 'Moderada'}).`
      : `Ainda requer confirmação na persistência das próximas divulgações (confiança na interpretação: ${confianca?.dimensoes?.interpretacao_economica?.nivel || confianca?.nivel || 'Moderada'}).`;
    conclusao = `${oQueMudou}; ${vies}. ${confirmar}`;
  }

  const conclusao_estruturada = {
    comprovado: `${reg.t || reg.orig} divulgado em ${v(reg.atual)}${reg.ant != null ? ` (anterior ${v(reg.ant)})` : ''}.`,
    interpretacao: mudanca?.mudanca_efetiva?.houve_mudanca
      ? `Mudança efetiva de ${mudanca.mudanca_efetiva.formatado} frente ao período anterior.`
      : 'Estabilidade na margem frente ao período anterior.',
    hipotese: mudanca?.implicacao_monetaria || 'Impacto potencial depende da persistência dos próximos dados e da comunicação do banco central.',
    nao_concluivel: classificacao?.exibir_reacao
      ? (classificacao?.fatores_concorrentes?.length
        ? 'Atribuição causal exclusiva dos ativos (há eventos simultâneos na janela).'
        : 'Tendência estrutural a partir de uma única divulgação isolada.')
      : 'Confirmação de mercado (cotações pós-divulgação insuficientes) e tendência estrutural com observação única.',
  };

  return {
    fato,
    interpretacao,
    reacao_mercado: reacaoMercado,
    conclusao,
    conclusao_estruturada,
  };
}

export function montarAuditoriaSchwartz20(reg, { mudanca, validacao, classificacao, confianca, munger, relacao, guardrails = [], qualidadeDados = null, matrizCobertura = null, gateEditorial = null, consistenciaCanais = null, estadoPublicacao = null, traceId = null }) {
  return {
    versao_motor: '2.0-v1624',
    dados_originais: {
      indicador: reg.orig || reg.t || '',
      pais: reg.p || '',
      atual: num(reg.atual),
      consenso: num(reg.proj),
      anterior: num(reg.ant),
      anterior_original: mudanca.anterior_original,
      unidade: reg.un || '',
      escala: reg.escala || '',
    },
    revisoes: mudanca.revisao.houve ? [mudanca.revisao] : [],
    temporal: validacao.temporal,
    fontes: validacao.fontes,
    calculo_surpresa: mudanca.surpresa,
    mudanca_economica: mudanca.mudanca_efetiva,
    eventos_relacionados: relacao || { consolidado: false, associados: [], resumo_relacao: '' },
    ativos_selecionados: selecionarAtivosContextuais(reg),
    selecao_contextual_detalhada: selecionarAtivosContextuaisDetalhado(reg),
    cotacoes_utilizadas: lista(reg.reacao),
    reacao_detalhada: reg.reacao_detalhada || null,
    canais_transmissao: reg.canais_transmissao || avaliarCanaisTransmissao(reg, lista(reg.reacao), mudanca),
    comparacao_historica: reg.comparacao_historica || compararReacaoComHistorico(lista(reg.reacao), reg.hist, { eventosConcorrentes: reg.eventos_concorrentes }),
    eventos_simultaneos_cruzados: reg.eventos_simultaneos_cruzados || null,
    regras_classificacao: classificacao,
    confianca,
    resposta_schwartz: reg?.leitura?.texto || '',
    contraponto_munger: munger,
    validacoes_executadas: validacao.alertas,
    guardrails_ia: guardrails,
    limitacoes: confianca.limitacoes,
    qualidade_dados: qualidadeDados || reg?.qualidade_dados || null,
    matriz_cobertura: matrizCobertura || reg?.matriz_cobertura || null,
    gate_editorial: gateEditorial || reg?.gate_editorial || null,
    consistencia_canais: consistenciaCanais || reg?.consistencia_canais || null,
    estado_publicacao: estadoPublicacao || reg?.estado_publicacao || null,
    trace_id: traceId || reg?.trace_id || null,
  };
}
/* ============================================================================
 * FASE 3 (v1624) — INTEGRIDADE, COBERTURA, CONSISTÊNCIA, GATE EDITORIAL E LOGS
 * ============================================================================ */

export const ESTADOS_PUBLICACAO = Object.freeze({
  EM_PROCESSAMENTO: 'em_processamento',
  EM_VALIDACAO: 'em_validacao',
  APROVADO: 'aprovado',
  BLOQUEADO: 'bloqueado',
  PUBLICADO_PARCIALMENTE: 'publicado_parcialmente',
  PUBLICADO_INTEGRALMENTE: 'publicado_integralmente',
  FALHA_PUBLICACAO: 'falha_de_publicacao',
});

const RE_CHAR_CORROMPIDO = /\uFFFD|Ã[\x80-\xBF]|Â[\x80-\xBF]|[\x00-\x08\x0B\x0C\x0E-\x1F]/;
const RE_TAGS_TELEGRAM = /<(\/)?(b|strong|i|em|u|ins|s|strike|del|code|pre|a|tg-spoiler)\b[^>]*>/gi;
const RE_UNIDADES_VALIDAS = /^(%|p\.p\.|pb|bps|pts|pontos|USD|BRL|EUR|GBP|JPY|CNY|\$|R\$|€|£|¥|K|M|B|T|mil|mi|bi|tri|)$/i;
const RE_PERIODICIDADE_MENSAL = /\b(mom|mensal|m\/m|monthly)\b/i;
const RE_PERIODICIDADE_ANUAL = /\b(yoy|anual|a\/a|12\s*m|yearly|annual)\b/i;
const RE_PERIODICIDADE_TRIMESTRAL = /\b(qoq|trimestral|q\/q|quarterly)\b/i;

function detectarPeriodicidadeSerie(ev) {
  const txt = `${ev?.orig || ''} ${ev?.t || ''} ${ev?.per || ''}`;
  if (RE_PERIODICIDADE_MENSAL.test(txt)) return 'mensal';
  if (RE_PERIODICIDADE_ANUAL.test(txt)) return 'anual';
  if (RE_PERIODICIDADE_TRIMESTRAL.test(txt)) return 'trimestral';
  return 'nao_especificada';
}

function normalizarUnidadeChave(un, escala) {
  const u = String(un || '').trim().toLowerCase();
  const e = String(escala || '').trim().toLowerCase();
  if (u === '%' || u === 'pct') return 'percentual';
  if (u === 'p.p.' || u === 'pp') return 'pontos_percentuais';
  if (u === 'pb' || u === 'bps') return 'pontos_base';
  if (/^(\$|r\$|€|£|¥|usd|brl|eur|gbp|jpy|cny)$/.test(u)) return `moeda:${u}:${e}`;
  if (/^(k|m|b|t)$/.test(e)) return `volume:${e}`;
  return u || e || 'indice_ou_unidade';
}

/**
 * Frente 1 (Fase 3): Diagnóstico completo de integridade e rastreabilidade dos dados.
 * Verifica os 13 campos obrigatórios, diferencia datas, detecta desatualização,
 * divergência entre provedores, valores ausentes/inválidos, revisões e mistura de unidades.
 */
export function diagnosticarQualidadeDados(reg, opts = {}) {
  const agoraMs = Number.isFinite(opts.agoraMs) ? opts.agoraMs : Date.now();
  const limiteDesatualizacaoMs = Number.isFinite(opts.limiteDesatualizacaoMs) ? opts.limiteDesatualizacaoMs : 6 * 3600e3;
  const validacao = opts.validacao || validarTemporalEQualidade(reg || {}, opts.histBruto || []);
  const mudanca = opts.mudanca || analisarMudancaEconomica(reg || {}, opts.histBruto || [], reg?.est || null);

  const valorBruto = reg?.atual;
  const valorNum = (valorBruto === '' || valorBruto == null || typeof valorBruto === 'boolean') ? null : Number(valorBruto);
  const valorValido = valorNum != null && Number.isFinite(valorNum);

  const horarioColetaIso = reg?.coletado_em || opts.horarioColeta || new Date(agoraMs).toISOString();
  const dataDivulgacaoIso = reg?.em || null;
  const dataReferencia = reg?.per || reg?.data_referencia || validacao?.temporal?.periodo_referencia || null;
  const dataAtualizacaoIso = reg?.atualizado_em || reg?.coletado_em || dataDivulgacaoIso;

  const tColeta = Date.parse(horarioColetaIso);
  const tDivulgacao = Date.parse(dataDivulgacaoIso || '');
  const tAtualizacao = Date.parse(dataAtualizacaoIso || '');
  const periodicidade = detectarPeriodicidadeSerie(reg);
  const naturezaMetrica = mudanca?.tipo_metrica || classificarTipoMetrica(reg || {});

  const rastreabilidade = {
    identificador_indicador: reg?.id ? String(reg.id) : null,
    pais: reg?.p ? String(reg.p).toUpperCase() : null,
    nome_serie: String(reg?.t || reg?.orig || '').trim() || null,
    valor: valorValido ? valorNum : null,
    valor_bruto: valorBruto ?? null,
    unidade: reg?.un != null ? String(reg.un).trim() : '',
    escala: reg?.escala != null ? String(reg.escala).trim() : '',
    natureza_metrica: naturezaMetrica,
    periodicidade,
    fonte: String(reg?.fonte || validacao?.fontes?.principal?.nome || 'TradingView'),
    horario_coleta: Number.isFinite(tColeta) ? new Date(tColeta).toISOString() : null,
    data_referencia_economica: dataReferencia,
    data_divulgacao: Number.isFinite(tDivulgacao) ? new Date(tDivulgacao).toISOString() : null,
    data_atualizacao: Number.isFinite(tAtualizacao) ? new Date(tAtualizacao).toISOString() : null,
    status_validacao: 'valido',
    existe_revisao: Boolean(mudanca?.revisao?.houve || validacao?.revisado),
    revisao_detalhes: mudanca?.revisao?.houve ? {
      anterior_original: mudanca.revisao.anterior_original,
      anterior_revisado: mudanca.revisao.anterior_revisado,
      delta_revisao: mudanca.revisao.delta_revisao,
    } : null,
  };

  const problemas = [];
  const addProb = (codigo, criticidade, campo, descricao, evidencia) => {
    problemas.push({ codigo, criticidade, campo, descricao, evidencia });
  };

  // 1. Identificação do evento
  if (!rastreabilidade.identificador_indicador || !rastreabilidade.nome_serie) {
    addProb('evento_sem_identificacao', 'critico', 'identificador_indicador',
      'Evento sem identificador ou nome de série válido.',
      `id=${rastreabilidade.identificador_indicador ?? 'ausente'}, nome=${rastreabilidade.nome_serie ?? 'ausente'}`);
  }

  // 2. Valor principal ausente ou inválido (NUNCA substitui por zero)
  if (valorBruto == null || valorBruto === '') {
    addProb('indicador_principal_ausente', 'critico', 'valor',
      'Indicador principal sem valor divulgado (ausência não é convertida em zero).',
      'atual=null/ausente');
  } else if (!valorValido) {
    addProb('valor_invalido', 'critico', 'valor',
      'Indicador principal contém valor não numérico ou inválido.',
      `atual=${String(valorBruto)}`);
  }

  // 3. Unidade / periodicidade incompatível
  const unStr = rastreabilidade.unidade;
  if (unStr && !RE_UNIDADES_VALIDAS.test(unStr) && unStr.length > 16) {
    addProb('unidade_incompativel', 'critico', 'unidade',
      'Unidade do indicador fora do padrão reconhecido.', `unidade=${unStr}`);
  }
  if (naturezaMetrica === 'nivel_indice' && unStr === '%') {
    addProb('unidade_incompativel', 'critico', 'unidade',
      'Mistura de natureza de métrica: série de nível de índice marcada com unidade percentual (%).',
      `natureza=${naturezaMetrica}, unidade=${unStr}`);
  }
  if (opts.unidadeEsperada && normalizarUnidadeChave(unStr, rastreabilidade.escala) !== normalizarUnidadeChave(opts.unidadeEsperada, opts.escalaEsperada)) {
    addProb('unidade_incompativel', 'critico', 'unidade',
      'Unidade do dado incompatível com a unidade esperada para a série.',
      `recebida=${unStr || 'vazia'}, esperada=${opts.unidadeEsperada}`);
  }
  if (reg?.un_anterior && normalizarUnidadeChave(reg.un_anterior, reg.escala_anterior) !== normalizarUnidadeChave(unStr, rastreabilidade.escala)) {
    addProb('unidade_incompativel', 'critico', 'unidade',
      'Mistura de unidades entre valor atual e valor anterior impede comparação direta.',
      `atual=${unStr}, anterior=${reg.un_anterior}`);
  }
  if (reg?.periodicidade_anterior && periodicidade !== 'nao_especificada' && reg.periodicidade_anterior !== periodicidade) {
    addProb('comparacao_direta_invalida', 'critico', 'periodicidade',
      'Periodicidade incompatível entre séries (ex.: mensal vs anual).',
      `atual=${periodicidade}, anterior=${reg.periodicidade_anterior}`);
  }

  // 4. Dados desatualizados (diferenciando data de referência, divulgação e coleta)
  const idadeColetaMs = Number.isFinite(tColeta) ? (agoraMs - tColeta) : null;
  const idadeAtualizacaoMs = Number.isFinite(tAtualizacao) ? (agoraMs - tAtualizacao) : null;
  const desatualizado = (idadeColetaMs != null && idadeColetaMs > limiteDesatualizacaoMs)
    || (reg?.coletado_em && idadeAtualizacaoMs != null && idadeAtualizacaoMs > limiteDesatualizacaoMs && reg?.status_frescor === 'desatualizado');
  if (desatualizado) {
    addProb('dado_desatualizado', 'relevante', 'horario_coleta',
      'Dado coletado além da janela de frescor esperada.',
      `idade_min=${Math.round((idadeColetaMs || 0) / 60e3)}, limite_min=${Math.round(limiteDesatualizacaoMs / 60e3)}`);
  }

  // 5. Divergência entre provedores / fontes alternativas
  const fontesAlt = lista(opts.fontesAlternativas || reg?.fontes_alternativas);
  const divergenciasFontes = [];
  if (valorValido && fontesAlt.length) {
    const tol = Number.isFinite(opts.toleranciaDivergencia) ? opts.toleranciaDivergencia : (unStr === '%' ? 0.05 : Math.max(0.05, Math.abs(valorNum) * 0.01));
    for (const fa of fontesAlt) {
      if (!fa || fa.valor == null || !Number.isFinite(Number(fa.valor))) continue;
      const diff = Math.abs(valorNum - Number(fa.valor));
      if (diff > tol) {
        divergenciasFontes.push({
          fonte_primaria: rastreabilidade.fonte,
          valor_primario: valorNum,
          fonte_alternativa: String(fa.fonte || 'secundaria'),
          valor_alternativo: Number(fa.valor),
          diferenca: Math.round(diff * 1e3) / 1e3,
        });
      }
    }
    if (divergenciasFontes.length) {
      addProb('divergencia_provedores', 'relevante', 'fonte',
        `Divergência detectada entre ${rastreabilidade.fonte} e ${divergenciasFontes[0].fonte_alternativa}.`,
        `${rastreabilidade.fonte}=${valorNum} vs ${divergenciasFontes[0].fonte_alternativa}=${divergenciasFontes[0].valor_alternativo}`);
    }
  }

  // 6. Dados secundários ausentes (não bloqueia automaticamente o relatório)
  if (reg?.proj == null) {
    addProb('consenso_ausente', 'secundario', 'consenso',
      'Consenso de mercado não disponível; comparação restrita ao período anterior.', 'proj=null');
  }
  if (!dataReferencia) {
    addProb('data_referencia_ausente', 'secundario', 'data_referencia_economica',
      'Período de referência econômica não informado na origem.', 'per=null');
  }

  const temCritico = problemas.some((x) => x.criticidade === 'critico');
  const temRelevante = problemas.some((x) => x.criticidade === 'relevante');
  rastreabilidade.status_validacao = temCritico ? 'invalido' : (temRelevante ? 'atencao' : 'valido');

  return {
    rastreabilidade,
    diferenciacao_temporal: {
      data_referencia_economica: dataReferencia,
      data_divulgacao: rastreabilidade.data_divulgacao,
      horario_coleta: rastreabilidade.horario_coleta,
      data_atualizacao: rastreabilidade.data_atualizacao,
      desatualizado,
      idade_coleta_min: idadeColetaMs != null ? Math.round(idadeColetaMs / 60e3) : null,
    },
    divergencias_fontes: divergenciasFontes,
    comparacao_direta_permitida: !problemas.some((x) => x.codigo === 'unidade_incompativel' || x.codigo === 'comparacao_direta_invalida'),
    problemas,
    resumo: {
      valido: !temCritico,
      tem_critico: temCritico,
      tem_relevante: temRelevante,
      total_problemas: problemas.length,
    },
  };
}

/**
 * Frente 2 (Fase 3): Matriz de cobertura e completude do relatório.
 * Garante rastreabilidade entre entrada, processamento, descartes explícitos e saída final.
 */
export function construirMatrizCoberturaRelatorio(reg, opts = {}) {
  const recebidos = lista(opts.recebidos).length
    ? lista(opts.recebidos)
    : [{ id: reg?.id || null, nome: reg?.t || reg?.orig || 'indicador_principal', tipo: 'indicador_principal', valor: reg?.atual ?? null }];
  const selecao = opts.selecaoDetalhada || reg?.selecao_ativos || selecionarAtivosContextuaisDetalhado(reg || {});
  const reacaoDet = opts.reacaoDetalhada || reg?.reacao_detalhada || null;
  const reacaoValida = lista(reg?.reacao).filter((x) => x && Number.isFinite(Number(x.v)));
  const canais = opts.canaisTransmissao || reg?.canais_transmissao || avaliarCanaisTransmissao(reg || {}, reacaoValida, reg?.mudanca || null);
  const s20 = opts.s20 || reg?.schwartz20 || null;

  const dadosProcessados = [];
  const dadosDescartados = [];

  for (const r of recebidos) {
    if (r?.descartado) {
      dadosDescartados.push({
        item: r.nome || r.id || 'item',
        categoria: r.tipo || 'indicador',
        motivo: r.motivo_descarte || 'descartado_no_filtro',
      });
    } else {
      dadosProcessados.push({
        item: r.nome || r.id || 'item',
        categoria: r.tipo || 'indicador',
        valor: r.valor ?? null,
      });
    }
  }

  for (const d of lista(selecao?.descartados)) {
    dadosDescartados.push({
      item: d.k || d.nome || 'ativo',
      categoria: 'selecao_contextual_ativo',
      motivo: d.motivo || 'fora_do_contexto_do_evento',
    });
  }
  for (const d of lista(reacaoDet?.descartados)) {
    dadosDescartados.push({
      item: d.k || d.n || 'ativo_reacao',
      categoria: 'cotacao_reacao',
      motivo: d.motivo || d.status || 'cotacao_indisponivel',
    });
  }

  const motivosMap = {};
  for (const d of dadosDescartados) {
    motivosMap[d.motivo] = (motivosMap[d.motivo] || 0) + 1;
  }

  const dadosUtilizadosInterpretacao = [
    ...(reg?.atual != null ? ['valor_atual'] : []),
    ...(reg?.ant != null ? ['valor_anterior'] : []),
    ...(reg?.proj != null ? ['consenso'] : []),
    ...(reg?.mudanca?.revisao?.houve ? ['revisao_anterior'] : []),
    ...(lista(reg?.eventos_concorrentes).length ? ['eventos_simultaneos'] : []),
    ...(reg?.dossie_economico ? ['dossie_economico'] : []),
    ...(lista(canais?.canais).length ? ['canais_transmissao'] : []),
  ];

  const dadosUtilizadosReacao = reacaoValida.map((a) => ({
    ativo: a.k || a.n,
    nome: a.n || a.k,
    variacao: a.v,
    pb: Boolean(a.pb),
  }));

  const dadosApresentados = [
    ...(s20?.fato ? ['bloco_fato'] : []),
    ...(s20?.interpretacao ? ['bloco_interpretacao'] : []),
    ...(s20?.classificacao?.exibir_reacao ? ['bloco_reacao'] : []),
    ...(s20?.conclusao ? ['bloco_conclusao'] : []),
    ...(s20?.munger ? ['bloco_munger'] : []),
    ...(reg?.hist?.ativos?.length ? ['bloco_historico'] : []),
  ];

  const preservacao = {
    atual_preservado: reg?.atual != null && Number.isFinite(Number(reg.atual)),
    anterior_preservado: reg?.ant != null && Number.isFinite(Number(reg.ant)),
    consenso_preservado: reg?.proj != null && Number.isFinite(Number(reg.proj)),
    revisao_identificada: Boolean(opts.mudanca?.revisao?.houve || reg?.mudanca?.revisao?.houve || s20?.mudanca_economica?.revisao?.houve),
    dados_ausentes_sinalizados: true,
    eventos_simultaneos_associados: lista(reg?.eventos_concorrentes).length > 0 || Boolean(reg?.eventos_simultaneos_cruzados?.ha_simultaneo),
    selecao_contextual_fase2_preservada: lista(selecao?.selecionados).length > 0,
    canais_transmissao_identificados: lista(canais?.canais).length > 0,
    amostra_historica_apresentada: reg?.hist?.n != null ? reg.hist.n : (reg?.est?.n ?? 0),
    limitacoes_mantidas: lista(s20?.confianca?.limitacoes || reg?.confianca?.limitacoes).length > 0 || Boolean(reg?.proj == null || reacaoValida.length < 2),
  };

  return {
    dados_recebidos: recebidos,
    dados_processados: dadosProcessados,
    dados_descartados: dadosDescartados,
    motivos_descarte: motivosMap,
    dados_utilizados_interpretacao: dadosUtilizadosInterpretacao,
    dados_utilizados_reacao: dadosUtilizadosReacao,
    dados_apresentados_relatorio: dadosApresentados,
    preservacao,
    descarte_silencioso_detectado: dadosDescartados.some((d) => !d.motivo),
  };
}

/**
 * Frente 3 (Fase 3): Verifica integridade de apresentação de um canal (HTML, Telegram, PDF, App).
 */
export function validarApresentacaoCanal(conteudo, tipoCanal = 'telegram') {
  const problemas = [];
  if (tipoCanal === 'pdf') {
    if (!conteudo || typeof conteudo !== 'object') {
      problemas.push({ codigo: 'pdf_incompleto', gravidade: 'P0', campo: 'pdf', descricao: 'Payload do PDF ausente ou inválido.' });
      return { ok: false, problemas };
    }
    if (conteudo.erro || conteudo.status === 'falha') {
      problemas.push({ codigo: 'pdf_falha_geracao', gravidade: 'P0', campo: 'pdf', descricao: `Falha na geração do PDF: ${conteudo.erro || 'erro desconhecido'}.` });
    }
    if (Number(conteudo.paginas || 0) <= 0 || (conteudo.bytes != null && Number(conteudo.bytes) < 200)) {
      problemas.push({ codigo: 'pdf_incompleto', gravidade: 'P0', campo: 'pdf.paginas', descricao: 'PDF incompleto (sem páginas válidas ou tamanho abaixo do mínimo).' });
    }
    const textoPdf = String(conteudo.texto || conteudo.resumo || '');
    if (textoPdf.length < 40) {
      problemas.push({ codigo: 'pdf_incompleto', gravidade: 'P0', campo: 'pdf.texto', descricao: 'Conteúdo textual do PDF insuficiente ou vazio.' });
    }
    if (RE_CHAR_CORROMPIDO.test(textoPdf)) {
      problemas.push({ codigo: 'conteudo_corrompido', gravidade: 'P0', campo: 'pdf.texto', descricao: 'Caracteres corrompidos detectados no PDF.' });
    }
    if (conteudo.blocos_esperados && Array.isArray(conteudo.blocos_esperados)) {
      const presentes = new Set(lista(conteudo.blocos_presentes));
      const faltantes = conteudo.blocos_esperados.filter((b) => !presentes.has(b));
      if (faltantes.length) {
        problemas.push({ codigo: 'pdf_incompleto', gravidade: 'P0', campo: 'pdf.blocos', descricao: `Blocos ausentes no PDF: ${faltantes.join(', ')}.` });
      }
    }
    return { ok: problemas.length === 0, problemas };
  }

  const s = String(conteudo || '');
  if (!s.trim()) {
    problemas.push({ codigo: 'campo_vazio', gravidade: 'P0', campo: tipoCanal, descricao: `Conteúdo vazio para o canal ${tipoCanal}.` });
    return { ok: false, problemas };
  }
  if (RE_CHAR_CORROMPIDO.test(s)) {
    problemas.push({ codigo: 'conteudo_corrompido', gravidade: 'P0', campo: tipoCanal, descricao: 'Caracteres corrompidos (encoding inválido) detectados.' });
  }
  if (tipoCanal === 'telegram' && s.length > 4096) {
    problemas.push({ codigo: 'limite_canal_excedido', gravidade: 'P1', campo: 'telegram.tamanho', descricao: `Mensagem Telegram excede o limite de 4096 caracteres (${s.length}).` });
  }
  if (/<script\b/i.test(s)) {
    problemas.push({ codigo: 'html_invalido', gravidade: 'P0', campo: `${tipoCanal}.html`, descricao: 'Tag <script> não permitida detectada no HTML.' });
  }
  // Tag cortada no fim ou malformada (ex.: "<b" sem ">")
  const ultimoAbre = s.lastIndexOf('<');
  const ultimoFecha = s.lastIndexOf('>');
  if (ultimoAbre > ultimoFecha) {
    problemas.push({ codigo: 'html_invalido', gravidade: 'P0', campo: `${tipoCanal}.html`, descricao: 'Tag HTML truncada/não fechada no final do conteúdo.' });
  }
  // Balanceamento de tags HTML de formatação (Telegram) ou tabelas (HTML/App)
  const tagsMatch = tipoCanal === 'telegram'
    ? s.matchAll(RE_TAGS_TELEGRAM)
    : s.matchAll(/<(\/)?(b|i|code|p|div|article|section|table|thead|tbody|tr|td|th|a)\b[^>]*>/gi);
  const pilha = [];
  let desbalanceado = false;
  for (const m of tagsMatch) {
    const fechando = Boolean(m[1]);
    const nome = m[2].toLowerCase();
    if (!fechando) pilha.push(nome);
    else {
      if (!pilha.length || pilha[pilha.length - 1] !== nome) { desbalanceado = true; break; }
      pilha.pop();
    }
  }
  if (desbalanceado || pilha.length > 0) {
    const ehTabela = pilha.some((t) => /^(table|tr|td|th|thead|tbody)$/.test(t));
    problemas.push({
      codigo: ehTabela ? 'tabela_quebrada' : 'html_invalido',
      gravidade: 'P0',
      campo: `${tipoCanal}.html`,
      descricao: ehTabela ? `Tabela HTML quebrada (tags abertas: ${pilha.join(', ')}).` : `HTML inválido ou tags desbalanceadas (${pilha.join(', ') || 'ordem incorreta'}).`,
    });
  }
  // Links inválidos e imagens sem src
  if (/href\s*=\s*["']\s*(?:javascript:|#?)\s*["']/i.test(s)) {
    problemas.push({ codigo: 'link_invalido', gravidade: 'P2', campo: `${tipoCanal}.links`, descricao: 'Link vazio ou inválido detectado.' });
  }
  if (/<img\b(?![^>]*\bsrc\s*=\s*["'][^"']+["'])[^>]*>/i.test(s)) {
    problemas.push({ codigo: 'imagem_ausente', gravidade: 'P2', campo: `${tipoCanal}.imagens`, descricao: 'Tag <img> sem atributo src válido.' });
  }
  // Detecção de blocos/linhas críticas duplicadas consecutivas
  const linhas = s.split('\n').map((l) => l.trim()).filter((l) => l.length >= 28);
  for (let i = 1; i < linhas.length; i++) {
    if (linhas[i] === linhas[i - 1]) {
      problemas.push({ codigo: 'informacao_duplicada', gravidade: 'P2', campo: `${tipoCanal}.duplicidade`, descricao: 'Linha ou bloco duplicado consecutivamente.' });
      break;
    }
  }
  // Texto truncado abruptamente (ex.: termina com vírgula, dois pontos ou preposição solta fora de tag)
  const textoPlano = s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (textoPlano.length >= 40 && /(?:,|;|:|\b(?:de|da|do|em|para|com|que|e|ou|por))\s*$/i.test(textoPlano)) {
    problemas.push({ codigo: 'texto_truncado', gravidade: 'P0', campo: `${tipoCanal}.texto`, descricao: 'Texto parece truncado no final (sem fechamento sintático).' });
  }

  return { ok: problemas.length === 0, problemas };
}

/**
 * Frente 3 (Fase 3): Valida consistência econômica e de apresentação entre canais
 * (Canônico/App, Telegram, PDF, HTML, Rádio).
 */
export function validarConsistenciaCanais({ canonico = null, telegramHtml = null, appHtml = null, pdf = null, radio = null } = {}) {
  const divergencias = [];
  const apresentacao = {};

  if (telegramHtml != null) apresentacao.telegram = validarApresentacaoCanal(telegramHtml, 'telegram');
  if (appHtml != null) apresentacao.app = validarApresentacaoCanal(appHtml, 'html');
  if (pdf != null) apresentacao.pdf = validarApresentacaoCanal(pdf, 'pdf');

  const extrairNumTexto = (txt, rotuloRegex) => {
    const m = String(txt || '').match(rotuloRegex);
    if (!m) return null;
    const raw = String(m[1] || '').replace(/\./g, '').replace(',', '.').replace(/[^\d.\-+]/g, '');
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  };

  // Comparação direta Canônico vs Telegram
  if (canonico && typeof telegramHtml === 'string' && telegramHtml.trim()) {
    const atualCan = num(canonico.atual);
    const atualTel = extrairNumTexto(telegramHtml, /Atual:\s*<code>([^<]+)<\/code>/i);
    if (atualCan != null && atualTel != null && Math.abs(atualCan - atualTel) > 0.015) {
      divergencias.push({
        codigo: 'divergencia_economica_canais',
        gravidade: 'P0',
        canais: ['canonico', 'telegram'],
        campo: 'atual',
        evidencia: `canonico=${atualCan} vs telegram=${atualTel}`,
      });
    }
    const projCan = num(canonico.proj);
    const projTel = extrairNumTexto(telegramHtml, /Previs[ãa]o:\s*<code>([^<]+)<\/code>/i);
    if (projCan != null && projTel != null && Math.abs(projCan - projTel) > 0.015) {
      divergencias.push({
        codigo: 'divergencia_economica_canais',
        gravidade: 'P0',
        canais: ['canonico', 'telegram'],
        campo: 'consenso',
        evidencia: `canonico=${projCan} vs telegram=${projTel}`,
      });
    }
  }

  // Comparação direta PDF vs Telegram (e PDF vs Canônico)
  if (pdf && typeof pdf === 'object') {
    const baseAtual = num(canonico?.atual) ?? (typeof telegramHtml === 'string' ? extrairNumTexto(telegramHtml, /Atual:\s*<code>([^<]+)<\/code>/i) : null);
    const pdfAtual = num(pdf.atual);
    if (baseAtual != null && pdfAtual != null && Math.abs(baseAtual - pdfAtual) > 0.015) {
      divergencias.push({
        codigo: 'divergencia_pdf_telegram',
        gravidade: 'P0',
        canais: ['pdf', 'telegram'],
        campo: 'atual',
        evidencia: `pdf=${pdfAtual} vs telegram/canonico=${baseAtual}`,
      });
    }
    const baseProj = num(canonico?.proj) ?? (typeof telegramHtml === 'string' ? extrairNumTexto(telegramHtml, /Previs[ãa]o:\s*<code>([^<]+)<\/code>/i) : null);
    const pdfProj = num(pdf.consenso ?? pdf.proj);
    if (baseProj != null && pdfProj != null && Math.abs(baseProj - pdfProj) > 0.015) {
      divergencias.push({
        codigo: 'divergencia_pdf_telegram',
        gravidade: 'P0',
        canais: ['pdf', 'telegram'],
        campo: 'consenso',
        evidencia: `pdf=${pdfProj} vs telegram/canonico=${baseProj}`,
      });
    }
    const baseAnt = num(canonico?.ant);
    const pdfAnt = num(pdf.anterior ?? pdf.ant);
    if (baseAnt != null && pdfAnt != null && Math.abs(baseAnt - pdfAnt) > 0.015) {
      divergencias.push({
        codigo: 'divergencia_pdf_telegram',
        gravidade: 'P0',
        canais: ['pdf', 'telegram'],
        campo: 'anterior',
        evidencia: `pdf=${pdfAnt} vs canonico=${baseAnt}`,
      });
    }
    const clsCanon = String(canonico?.schwartz20?.classificacao?.codigo || canonico?.classificacao || '').trim().toUpperCase();
    const clsPdf = String(pdf.classificacao || '').trim().toUpperCase();
    if (clsCanon && clsPdf && clsCanon !== clsPdf) {
      divergencias.push({
        codigo: 'divergencia_pdf_telegram',
        gravidade: 'P0',
        canais: ['pdf', 'telegram'],
        campo: 'conclusao_classificacao',
        evidencia: `pdf=${clsPdf} vs canonico=${clsCanon}`,
      });
    }
  }

  // Comparação Rádio vs Canônico
  if (radio && canonico) {
    const rAtual = num(radio.atual);
    const cAtual = num(canonico.atual);
    if (rAtual != null && cAtual != null && Math.abs(rAtual - cAtual) > 0.015) {
      divergencias.push({
        codigo: 'divergencia_economica_canais',
        gravidade: 'P0',
        canais: ['radio', 'canonico'],
        campo: 'atual',
        evidencia: `radio=${rAtual} vs canonico=${cAtual}`,
      });
    }
  }

  const problemasApresentacao = Object.values(apresentacao).flatMap((a) => a.problemas || []);
  return {
    ok: divergencias.length === 0 && problemasApresentacao.filter((p) => p.gravidade === 'P0').length === 0,
    divergencias,
    apresentacao,
    problemas_apresentacao: problemasApresentacao,
  };
}

/**
 * Frente 4 (Fase 3): Gate Editorial Pré-Publicação com classificação P0 / P1 / P2
 * e 4 estados: APROVADO, APROVADO COM RESSALVAS, PENDENTE DE REVISÃO, BLOQUEADO.
 */
export function avaliarGateEditorialPrePublicacao({
  reg = {},
  s20 = null,
  leitura = null,
  qualidadeDados = null,
  matrizCobertura = null,
  consistenciaCanais = null,
  telegramHtml = null,
  appHtml = null,
  pdf = null,
  agoraMs = Date.now(),
} = {}) {
  const qd = qualidadeDados || diagnosticarQualidadeDados(reg, { agoraMs });
  const mc = matrizCobertura || construirMatrizCoberturaRelatorio(reg, { s20 });
  const cc = consistenciaCanais || validarConsistenciaCanais({ canonico: reg, telegramHtml, appHtml, pdf });

  const problemas = [];
  const add = (codigo, gravidade, descricao, campo_afetado, evidencia, acao_recomendada) => {
    problemas.push({ codigo, gravidade, descricao, campo_afetado, evidencia, acao_recomendada });
  };

  // --- Mapear achados da Frente 1 (Qualidade de Dados) ---
  for (const p of qd.problemas) {
    if (p.codigo === 'evento_sem_identificacao') {
      add('P0_EVENTO_SEM_IDENTIFICACAO', 'P0', p.descricao, p.campo, p.evidencia, 'Bloquear publicação até identificar evento e série.');
    } else if (p.codigo === 'indicador_principal_ausente') {
      add('P0_INDICADOR_PRINCIPAL_AUSENTE', 'P0', p.descricao, p.campo, p.evidencia, 'Bloquear publicação; aguardar divulgação oficial do indicador.');
    } else if (p.codigo === 'valor_invalido') {
      add('P0_VALOR_INVALIDO', 'P0', p.descricao, p.campo, p.evidencia, 'Bloquear publicação e inspecionar parser da fonte.');
    } else if (p.codigo === 'unidade_incompativel' || p.codigo === 'comparacao_direta_invalida') {
      add('P0_UNIDADE_INCOMPATIVEL', 'P0', p.descricao, p.campo, p.evidencia, 'Bloquear publicação até normalizar unidade/periodicidade.');
    } else if (p.codigo === 'dado_desatualizado') {
      add('P1_FONTE_DESATUALIZADA', 'P1', p.descricao, p.campo, p.evidencia, 'Revisar frescor da fonte ou sinalizar atraso antes de publicar.');
    } else if (p.codigo === 'divergencia_provedores') {
      add('P1_DIVERGENCIA_PROVEDORES', 'P1', p.descricao, p.campo, p.evidencia, 'Encaminhar para revisão ou priorizar fonte primária oficial.');
    } else if (p.codigo === 'consenso_ausente' || p.codigo === 'data_referencia_ausente') {
      add('P2_DADO_SECUNDARIO_AUSENTE', 'P2', p.descricao, p.campo, p.evidencia, 'Manter aviso visível de ausência sem bloquear publicação.');
    }
  }

  // --- Verificar contradição entre valor/surpresa e interpretação/conclusão (P0) ---
  const le = leitura || reg?.leitura || null;
  const textoAnalise = [
    le?.texto, le?.interpretacao, le?.conclusao,
    s20?.interpretacao, s20?.conclusao,
    s20?.estrutura_4?.interpretacao, s20?.estrutura_4?.conclusao,
  ].filter(Boolean).join(' ');

  const surp = reg?.est?.surpresa ?? (reg?.atual != null && reg?.proj != null ? Number(reg.atual) - Number(reg.proj) : null);
  if (surp != null && Number.isFinite(surp) && Math.abs(surp) >= 0.05 && textoAnalise) {
    const dizAbaixo = /\b(veio abaixo do consenso|abaixo do esperado|surpresa negativa)\b/i.test(textoAnalise);
    const dizAcima = /\b(veio acima do consenso|acima do esperado|surpresa positiva)\b/i.test(textoAnalise);
    if ((surp > 0 && dizAbaixo && !dizAcima) || (surp < 0 && dizAcima && !dizAbaixo)) {
      add('P0_CONTRADICAO_VALOR_INTERPRETACAO', 'P0',
        'Contradição direta entre o sinal do dado divulgado e o texto da interpretação/conclusão.',
        'interpretacao/conclusao', `surpresa=${Math.round(surp * 1e3) / 1e3}`, 'Bloquear publicação e regenerar interpretação.');
    }
  }

  // Conclusão categórica quando reação é inconclusiva/incompleta ou sem cotações (P0)
  const clsCod = s20?.classificacao?.codigo || '';
  const conclusaoTxt = String(le?.conclusao || s20?.conclusao || '');
  if ((clsCod === 'REAÇÃO INCOMPLETA' || clsCod === 'CONFLITO MACRO') && /\b(confirma de forma inequ[íi]voca|prova definitivamente|garante que o mercado|tend[êe]ncia garantida)\b/i.test(conclusaoTxt)) {
    add('P0_CONCLUSAO_CONTRADITORIA', 'P0',
      'Conclusão categórica incompatível com reação incompleta ou conflito macro.',
      'conclusao', `classificacao=${clsCod}`, 'Bloquear publicação e substituir por conclusão condicional.');
  }

  // Texto essencial truncado ou vazamento "(nº não conferido)" (P0)
  const camposTexto = [
    ['leitura.texto', le?.texto],
    ['leitura.interpretacao', le?.interpretacao],
    ['leitura.conclusao', le?.conclusao],
    ['estrutura_4.fato', s20?.estrutura_4?.fato],
    ['estrutura_4.interpretacao', s20?.estrutura_4?.interpretacao],
    ['estrutura_4.conclusao', s20?.estrutura_4?.conclusao],
  ];
  for (const [campo, txt] of camposTexto) {
    if (!txt || typeof txt !== 'string') continue;
    const t = txt.trim();
    if (!t) continue;
    if (t.includes('(nº não conferido)')) {
      add('P0_TEXTO_ESSENCIAL_TRUNCADO', 'P0', 'Vazamento de marcador de número não conferido no texto.', campo, t.slice(-60), 'Bloquear publicação e sanitizar texto.');
    }
    if (t.length >= 25 && !/[.!?)"»]$/.test(t)) {
      add('P0_TEXTO_ESSENCIAL_TRUNCADO', 'P0', 'Texto essencial truncado (sem pontuação terminal).', campo, t.slice(-60), 'Bloquear publicação e regenerar texto completo.');
    }
    if (RE_CHAR_CORROMPIDO.test(t)) {
      add('P0_CONTEUDO_CORROMPIDO', 'P0', 'Caracteres corrompidos detectados no texto editorial.', campo, t.slice(0, 60), 'Bloquear publicação e corrigir encoding.');
    }
  }

  // --- Mapear achados da Frente 3 (Consistência entre Canais e Apresentação) ---
  for (const d of cc.divergencias) {
    add(d.codigo === 'divergencia_pdf_telegram' ? 'P0_DIVERGENCIA_PDF_TELEGRAM' : 'P0_DIVERGENCIA_CANAIS', 'P0',
      `Divergência econômica entre canais (${d.canais.join(' vs ')}) no campo ${d.campo}.`,
      d.campo, d.evidencia, 'Bloquear publicação até sincronizar fonte única de verdade.');
  }
  for (const pa of cc.problemas_apresentacao) {
    const codMap = {
      pdf_incompleto: 'P0_PDF_INCOMPLETO',
      pdf_falha_geracao: 'P0_PDF_INCOMPLETO',
      html_invalido: 'P0_HTML_INVALIDO',
      tabela_quebrada: 'P0_HTML_INVALIDO',
      conteudo_corrompido: 'P0_CONTEUDO_CORROMPIDO',
      texto_truncado: 'P0_TEXTO_ESSENCIAL_TRUNCADO',
      campo_vazio: 'P0_CAMPO_ESSENCIAL_VAZIO',
      limite_canal_excedido: 'P1_LIMITE_CANAL',
    };
    add(codMap[pa.codigo] || 'P2_LIMITACAO_APRESENTACAO', pa.gravidade, pa.descricao, pa.campo, pa.codigo,
      pa.gravidade === 'P0' ? 'Corrigir apresentação antes de publicar.' : 'Revisar formatação do canal.');
  }

  // --- Verificações P1 (Revisão / Ressalva conforme criticidade) ---
  // Ativo relevante sem cotação
  const semCotacao = lista(reg?.reacao_detalhada?.descartados).filter((x) => x.status === 'sem_dados');
  if (semCotacao.length > 0 && lista(reg?.reacao).length < 2) {
    add('P1_ATIVO_RELEVANTE_SEM_COTACAO', 'P1',
      'Ativos relevantes sem cotação válida para compor a reação do mercado.',
      'reacao', `sem_dados=${semCotacao.map((x) => x.k).join(',')}`, 'Omitir bloco de reação e sinalizar limitação de cobertura.');
  }

  // Histórico insuficiente (n < 5) apresentado de maneira inadequada (sem ressalva de amostra insuficiente)
  const histN = reg?.hist?.n ?? null;
  if (histN != null && histN > 0 && histN < 5) {
    const mencionaInsuf = /(?:amostra\s+insuficiente|amostra\s+pequena|amostra\s+hist[óo]rica\s+limitada|n[ãa]o\s+constitui\s+evid[êe]ncia\s+robusta)/i.test(`${s20?.historico || ''} ${telegramHtml || ''} ${textoAnalise}`);
    const afirmaRobusto = /\b(evid[êe]ncia\s+robusta|alta\s+consist[êe]ncia\s+hist[óo]rica|comprovado\s+historicamente)\b/i.test(textoAnalise);
    if (!mencionaInsuf || afirmaRobusto) {
      add('P1_HISTORICO_INSUFICIENTE_INADEQUADO', 'P1',
        'Amostra histórica inferior a 5 eventos apresentada sem ressalva adequada ou como evidência robusta.',
        'historico', `n=${histN}`, 'Incluir trava de amostra insuficiente e remover linguagem de robustez.');
    }
  }

  // Evento simultâneo não considerado na análise (verifica também contraponto Munger)
  const simultaneos = lista(reg?.eventos_concorrentes);
  const textoComMunger = [textoAnalise, s20?.munger?.risco_causalidade, s20?.munger?.resumo, ...(lista(s20?.munger?.riscos_concretos))].filter(Boolean).join(' ');
  if (simultaneos.length > 0 && textoComMunger && !/(?:simult[âa]neo|concorrente|isolad|outros?\s+eventos?|atribui[çc][ãa]o\s+causal|inconclusiv|mais\s+de\s+um\s+dado)/i.test(textoComMunger)) {
    add('P1_EVENTO_SIMULTANEO_NAO_CONSIDERADO', 'P1',
      'Evento simultâneo detectado na janela de 30 min não foi ponderado na análise.',
      'eventos_concorrentes', `qtd=${simultaneos.length}`, 'Sinalizar atribuição causal inconclusiva devido a eventos simultâneos.');
  }

  // --- Verificações P2 (Avisos não bloqueantes) ---
  if (mc.dados_descartados.length > 0 && lista(reg?.reacao).length >= 2) {
    add('P2_COBERTURA_PARCIAL_NAO_CRITICA', 'P2',
      'Cobertura parcial de ativos secundários (ativos principais disponíveis).',
      'cobertura', `descartados=${mc.dados_descartados.length}`, 'Registrar descartes na trilha de auditoria.');
  }

  // --- Classificação final do Gate ---
  const p0s = problemas.filter((p) => p.gravidade === 'P0');
  const p1s = problemas.filter((p) => p.gravidade === 'P1');
  const p2s = problemas.filter((p) => p.gravidade === 'P2');

  const P1_EXIGE_REVISAO = new Set([
    'P1_DIVERGENCIA_PROVEDORES',
    'P1_HISTORICO_INSUFICIENTE_INADEQUADO',
    'P1_EVENTO_SIMULTANEO_NAO_CONSIDERADO',
    'P1_FONTE_DESATUALIZADA',
  ]);
  const temP1Revisao = p1s.some((p) => P1_EXIGE_REVISAO.has(p.codigo));

  let status = 'APROVADO';
  if (p0s.length > 0) status = 'BLOQUEADO';
  else if (temP1Revisao) status = 'PENDENTE DE REVISÃO';
  else if (p1s.length > 0 || p2s.length > 0) status = 'APROVADO COM RESSALVAS';

  const pode_publicar = status === 'APROVADO' || status === 'APROVADO COM RESSALVAS';
  const ressalvas_visiveis = status === 'APROVADO COM RESSALVAS'
    ? [...p1s, ...p2s].map((x) => x.descricao).slice(0, 3)
    : [];

  return {
    status,
    pode_publicar,
    bloqueado: status === 'BLOQUEADO',
    pendente_revisao: status === 'PENDENTE DE REVISÃO',
    contagem: { P0: p0s.length, P1: p1s.length, P2: p2s.length, total: problemas.length },
    problemas,
    ressalvas_visiveis,
    avaliado_em: new Date(agoraMs).toISOString(),
  };
}

/**
 * Frente 5 (Fase 3): Sanitiza objetos de log para nunca gravar tokens, senhas ou chaves de API.
 */
const RE_CAMPO_SENSIVEL = /(?:token|secret|password|senha|api_?key|authorization|cookie|bearer|private_?key|chat_?id)/i;
export function sanitizarLogExecucao(valor, profundidade = 0) {
  if (profundidade > 6 || valor == null) return valor;
  if (typeof valor === 'string') {
    return valor
      .replace(/bot\d+:[A-Za-z0-9_-]{10,}/g, 'bot[REDACTED]')
      .replace(/(?:sk|pk|ghp|gho|xoxb|AIza)[A-Za-z0-9_-]{12,}/g, '[REDACTED]')
      .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]');
  }
  if (Array.isArray(valor)) return valor.slice(0, 50).map((x) => sanitizarLogExecucao(x, profundidade + 1));
  if (typeof valor === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(valor)) {
      out[k] = RE_CAMPO_SENSIVEL.test(k) ? '[REDACTED]' : sanitizarLogExecucao(v, profundidade + 1);
    }
    return out;
  }
  return valor;
}

/**
 * Seção 8 (Fase 3): Calcula estado atômico de publicação a partir do gate e dos resultados por canal.
 * Nunca declara publicação integral quando apenas um canal foi concluído.
 */
export function calcularEstadoPublicacaoCanais({ gateStatus = 'APROVADO', resultadosCanais = {} } = {}) {
  if (gateStatus === 'BLOQUEADO' || gateStatus === 'PENDENTE DE REVISÃO') {
    return ESTADOS_PUBLICACAO.BLOQUEADO;
  }
  const canaisHabilitados = Object.entries(resultadosCanais).filter(([, r]) => r && r.habilitado !== false);
  if (!canaisHabilitados.length) return ESTADOS_PUBLICACAO.APROVADO;
  const concluidos = canaisHabilitados.filter(([, r]) => r.ok === true);
  if (concluidos.length === canaisHabilitados.length) return ESTADOS_PUBLICACAO.PUBLICADO_INTEGRALMENTE;
  if (concluidos.length > 0) return ESTADOS_PUBLICACAO.PUBLICADO_PARCIALMENTE;
  return ESTADOS_PUBLICACAO.FALHA_PUBLICACAO;
}

/**
 * Frente 5 (Fase 3): Cria registro estruturado e sanitizado de rastreabilidade de execução.
 */
export function criarRegistroExecucaoEditorial({
  reg = {},
  versaoMotor = '2.0-v1624',
  fontesConsultadas = [],
  indicadoresRecebidos = [],
  gate = null,
  resultadosCanais = {},
  erros = [],
  traceId = null,
  agoraMs = Date.now(),
} = {}) {
  const idEvento = String(reg?.id || 'sem_id');
  const rastreabilidadeId = traceId || `schwartz:${idEvento}:${agoraMs}`;
  const estadoPublicacao = calcularEstadoPublicacaoCanais({
    gateStatus: gate?.status || 'APROVADO',
    resultadosCanais,
  });
  const motivosBloqueio = gate && !gate.pode_publicar
    ? lista(gate.problemas).filter((p) => p.gravidade === 'P0' || p.gravidade === 'P1').map((p) => `${p.codigo}: ${p.descricao}`)
    : [];

  return sanitizarLogExecucao({
    trace_id: rastreabilidadeId,
    evento_id: idEvento,
    pais: reg?.p || '',
    indicador: reg?.t || reg?.orig || '',
    versao_motor: versaoMotor,
    horario_execucao: new Date(agoraMs).toISOString(),
    fontes_consultadas: lista(fontesConsultadas),
    indicadores_recebidos: lista(indicadoresRecebidos).length ? lista(indicadoresRecebidos) : [reg?.orig || reg?.t || idEvento],
    resultado_validacao: gate ? { status: gate.status, contagem: gate.contagem } : null,
    status_editorial: gate?.status || 'APROVADO',
    estado_publicacao: estadoPublicacao,
    canais_publicacao: Object.keys(resultadosCanais),
    resultado_envios: resultadosCanais,
    erros: lista(erros).map((e) => String(e)),
    motivos_bloqueio: motivosBloqueio,
  });
}


/* ============================================================================
 * FASE 4 (v1625) — INTELIGÊNCIA OPERACIONAL, EXPERIÊNCIA EDITORIAL E INTEGRAÇÃO
 * Frentes 1, 2, 3, 4, 5, 6 e 8 (funções puras de domínio; zero efeitos externos)
 * ============================================================================ */

/**
 * Frente 8 (Fase 4): Gera identificador de correlação único ligando
 * evento -> relatório -> áudio -> publicação -> acompanhamento.
 */
export function gerarCorrelacaoId(reg = {}, agoraMs = Date.now()) {
  const pais = String(reg?.p || reg?.codigo_pais || 'GL').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'GL';
  const id = String(reg?.id || 'sem_id').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) || 'sem_id';
  return `corr:${pais}:${id}:${Math.floor(Number(agoraMs) || Date.now())}`;
}

/**
 * Frente 6 (Fase 4): Formata ressalvas editoriais estruturadas com motivo,
 * impacto, limitação e confirmação pendente para App, Auditoria e Telegram.
 */
export function formatarRessalvasEditoriaisDetalhadas(gate = null, s20 = null) {
  if (!gate || typeof gate !== 'object') return [];
  const problemas = lista(gate.problemas).filter((p) => p && (p.gravidade === 'P1' || p.gravidade === 'P2'));
  if (!problemas.length && !lista(gate.ressalvas_visiveis).length) return [];

  const mapaImpacto = {
    P1_DIVERGENCIA_PROVEDORES: {
      impacto: 'Pode haver diferença entre o número preliminar e o revisado entre provedores.',
      limitacao: 'Divergência aberta entre fontes externas.',
      confirmacao_pendente: 'Conferir release oficial do órgão divulgador.',
    },
    P1_HISTORICO_INSUFICIENTE_INADEQUADO: {
      impacto: 'A estatística histórica não sustenta inferência robusta de frequência.',
      limitacao: 'Amostra histórica inferior ao mínimo estatístico (n < 5).',
      confirmacao_pendente: 'Aguardar acúmulo de divulgações comparáveis.',
    },
    P1_EVENTO_SIMULTANEO_NAO_CONSIDERADO: {
      impacto: 'A reação dos ativos pode refletir mais de um evento na mesma janela.',
      limitacao: 'Atribuição causal isolada inconclusiva em janela de 30 minutos.',
      confirmacao_pendente: 'Acompanhar fechamento do pregão e desdobramentos separados.',
    },
    P1_FONTE_DESATUALIZADA: {
      impacto: 'Parte das cotações pode estar defasada em relação ao horário da divulgação.',
      limitacao: 'Dados de mercado com atraso ou janela incompleta.',
      confirmacao_pendente: 'Revalidar com fechamento oficial em D0 e D+1.',
    },
    P2_COBERTURA_PARCIAL_NAO_CRITICA: {
      impacto: 'Ativos secundários indisponíveis reduzem a amplitude do cruzamento intermercados.',
      limitacao: 'Cobertura parcial de ativos secundários (ativos principais mantidos).',
      confirmacao_pendente: 'Verificar abertura dos mercados secundários no pregão seguinte.',
    },
  };

  if (problemas.length) {
    return problemas.slice(0, 5).map((p) => {
      const det = mapaImpacto[p.codigo] || {
        impacto: 'Limita o grau de certeza da leitura imediata.',
        limitacao: p.descricao || 'Restrição de dados registrada na auditoria.',
        confirmacao_pendente: p.acao_sugerida || 'Confirmar com fechamento de mercado e dados subsequentes.',
      };
      return {
        codigo: p.codigo || 'RESSALVA_EDITORIAL',
        gravidade: p.gravidade || 'P2',
        motivo: p.descricao || 'Ressalva identificada no gate editorial.',
        impacto: det.impacto,
        limitacao: det.limitacao,
        confirmacao_pendente: det.confirmacao_pendente,
      };
    });
  }

  return lista(gate.ressalvas_visiveis).slice(0, 3).map((txt, idx) => ({
    codigo: `RESSALVA_${idx + 1}`,
    gravidade: 'P2',
    motivo: String(txt),
    impacto: 'Exige leitura cautelosa da conclusão imediata.',
    limitacao: String(txt),
    confirmacao_pendente: 'Confirmar comportamento nos pregões seguintes (D+1/D+5).',
  }));
}

/**
 * Frente 2 (Fase 4 — PRIORIDADE): Revisão crítica independente de Munger
 * sobre a análise estruturada do Schwartz, sem alterar números, cálculos ou reações.
 */
export function executarRevisaoCriticaMunger(reg = {}, analiseSchwartz = {}, ctx = {}) {
  const s = analiseSchwartz && typeof analiseSchwartz === 'object' ? analiseSchwartz : {};
  const cls = ctx.classificacao || s.classificacao || {};
  const mud = ctx.mudanca || s.mudanca_economica || {};
  const val = ctx.validacao || s.validacao || {};
  const qual = ctx.qualidadeDados || s.qualidade_dados || {};
  const mungerBase = ctx.munger || s.munger || {};
  const hist = reg?.hist || null;
  const simultaneos = lista(reg?.eventos_simultaneos_cruzados?.concorrentes || reg?.eventos_concorrentes);
  const reacao = lista(reg?.reacao).filter((x) => x && Number.isFinite(Number(x.v)));
  const temConsenso = reg?.proj != null && Number.isFinite(Number(reg.proj));

  const concordancias = [];
  const fragilidades = [];
  const vieses_potenciais = [];
  const riscos_segunda_ordem = [];
  const premissas_confirmar = [];
  const nao_concluivel = [];

  // 1. Pontos de concordância genuína (evita discordância artificial)
  if (reg?.atual != null && Number.isFinite(Number(reg.atual))) {
    concordancias.push('O dado principal divulgado está numericamente ancorado na série oficial/calendário sem substituição artificial.');
  }
  if (cls.codigo === 'CONFIRMAÇÃO MACRO' && reacao.length >= 2) {
    concordancias.push('A direção inicial dos ativos disponíveis acompanha o canal econômico esperado pela leitura de Schwartz.');
  }
  if (cls.codigo === 'REAÇÃO INCOMPLETA' || cls.codigo === 'INCONCLUSIVO' || !cls.exibir_reacao) {
    concordancias.push('Schwartz corretamente evita declarar confirmação de mercado quando faltam cotações suficientes ou sinal claro.');
  }

  // 2. Fragilidades reais nas premissas e evidências
  if (!temConsenso) {
    fragilidades.push('Ausência de consenso publicado impede medir surpresa real; parte do resultado pode já estar nos preços.');
    nao_concluivel.push('Magnitude real da surpresa frente às expectativas de mercado.');
    premissas_confirmar.push('Verificar se houve reposicionamento relevante na curva de juros após o dado.');
  }
  if (mud?.revisao?.houve) {
    fragilidades.push('Houve revisão relevante da série anterior, alterando a base de comparação e o nível acumulado.');
    premissas_confirmar.push('Avaliar o efeito líquido considerando a revisão do período anterior.');
  }
  if (val?.preliminar) {
    fragilidades.push('Leitura preliminar está sujeita a revisões relevantes nas próximas divulgações.');
    premissas_confirmar.push('Confirmar estabilidade do número na divulgação revisada/final.');
  }
  if (!hist?.ativos?.length || Number(hist?.n || 0) < 5) {
    fragilidades.push('Base histórica reduzida ou indisponível (amostra < 5) não permite tratar frequência passada como padrão robusto.');
    nao_concluivel.push('Persistência estatística histórica da reação dos ativos.');
  }
  if (simultaneos.length > 0) {
    fragilidades.push(`Coincidência com ${simultaneos.length} evento(s) na janela de 30 minutos impede isolar a causa exata do movimento dos ativos.`);
    nao_concluivel.push('Atribuição causal exclusiva do movimento dos ativos a este indicador.');
  }
  if (cls.codigo === 'CONFLITO MACRO' || cls.codigo === 'DIVERGÊNCIA DE ATIVOS' || cls.codigo === 'REAÇÃO CONTRÁRIA') {
    fragilidades.push('Os ativos reagiram de forma divergente ou contrária à interpretação macroeconômica linear.');
    premissas_confirmar.push('Aguardar fechamento em D0 e D+1 para distinguir ruído intradiário de reprecificação estrutural.');
  }
  if (reacao.length < 2) {
    fragilidades.push('Cobertura de cotações pós-divulgação insuficiente para validar a transmissão nos mercados.');
    nao_concluivel.push('Confirmação de mercado no curto prazo.');
  }
  if (qual?.status_geral === 'critico' || qual?.status_geral === 'parcial') {
    fragilidades.push('Qualidade ou completude parcial dos dados de suporte recomenda cautela adicional.');
  }

  // 3. Vieses cognitivos e riscos de segunda ordem
  vieses_potenciais.push('Viés de narrativa imediata: atribuir movimento intradiário inteiro a um único número sem considerar posicionamento prévio.');
  if (temConsenso && reg?.est?.z != null && Math.abs(Number(reg.est.z)) >= 1.5) {
    vieses_potenciais.push('Viés de saliência: extrapolar uma surpresa pontual como mudança definitiva de tendência monetária.');
  }
  riscos_segunda_ordem.push('Efeito já precificado ("buy the rumor, sell the fact") ou realização técnica anulando a leitura inicial.');
  riscos_segunda_ordem.push('Defasagem de política monetária e comunicação posterior de dirigentes do banco central alterando a curva de juros.');
  if (mungerBase?.erro_possivel) riscos_segunda_ordem.push(mungerBase.erro_possivel);

  if (!premissas_confirmar.length) {
    premissas_confirmar.push('Confirmar se a direção dos ativos principais se sustenta no fechamento de D0 e nos pregões D+1 e D+5.');
  }

  const houveDiscordanciaSubstantiva = fragilidades.length >= 2 || cls.codigo === 'CONFLITO MACRO' || cls.codigo === 'REAÇÃO CONTRÁRIA';
  const postura = houveDiscordanciaSubstantiva
    ? 'ressalva_ativa'
    : (fragilidades.length === 1 ? 'cautela_pontual' : 'concordancia_com_vigilancia');

  return {
    especialista: 'Munger',
    papel: 'auditoria_critica_independente',
    postura,
    discordancia_artificial_evitada: !houveDiscordanciaSubstantiva,
    sem_recomendacao_operacional: true,
    concordancias: [...new Set(concordancias)],
    fragilidades: [...new Set(fragilidades)],
    vieses_potenciais: [...new Set(vieses_potenciais)],
    riscos_segunda_ordem: [...new Set(riscos_segunda_ordem)].slice(0, 4),
    premissas_que_exigem_confirmacao: [...new Set(premissas_confirmar)],
    o_que_nao_pode_ser_concluido: [...new Set(nao_concluivel)],
    premissa_mais_fragil: mungerBase?.premissa_mais_fragil || fragilidades[0] || 'Assumir continuidade linear do movimento inicial sem confirmação nos próximos pregões.',
    explicacao_alternativa: mungerBase?.explicacao_alternativa || 'Fluxo técnico, ajuste de posições ou antecipação pré-evento podem explicar parte da reação observada.',
  };
}

/**
 * Frente 2 (Fase 4 — PRIORIDADE): Gera a síntese editorial final combinando
 * Schwartz (preservado intacto) + revisão crítica independente de Munger.
 */
export function sintetizarSchwartzEMunger(reg = {}, analiseSchwartz = {}, revisaoMunger = {}) {
  const sOrig = {
    fato: analiseSchwartz?.fato || '',
    interpretacao: analiseSchwartz?.interpretacao || '',
    reacao_mercado: analiseSchwartz?.reacao_mercado || '',
    conclusao: analiseSchwartz?.conclusao || '',
  };
  const mOrig = { ...revisaoMunger };

  const concordancias = lista(revisaoMunger?.concordancias);
  const fragilidades = lista(revisaoMunger?.fragilidades);
  const premissas = lista(revisaoMunger?.premissas_que_exigem_confirmacao);
  const riscos = lista(revisaoMunger?.riscos_segunda_ordem);
  const naoConcluivel = lista(revisaoMunger?.o_que_nao_pode_ser_concluido);

  const partesSintese = [];
  if (sOrig.conclusao) partesSintese.push(`Schwartz conclui: ${sOrig.conclusao}`);
  if (fragilidades.length) {
    partesSintese.push(`Munger pondera como principal fragilidade: ${fragilidades[0]}`);
  } else if (concordancias.length) {
    partesSintese.push(`Munger concorda com a base da leitura sem forçar divergência artificial, mantendo vigilância sobre riscos de segunda ordem.`);
  }
  if (naoConcluivel.length) {
    partesSintese.push(`Permanece sem conclusão definitiva: ${naoConcluivel[0]}`);
  }
  if (premissas.length) {
    partesSintese.push(`Confirmação necessária: ${premissas[0]}`);
  }
  partesSintese.push('Leitura estritamente informativa e analítica, sem recomendação de compra ou venda.');

  return {
    schwartz_original: sOrig,
    munger_original: mOrig,
    pontos_concordancia: concordancias,
    fragilidades_apontadas_munger: fragilidades,
    premissas_que_exigem_confirmacao: premissas,
    riscos_subestimados: riscos,
    o_que_nao_pode_ser_concluido: naoConcluivel,
    sintese_editorial_final: partesSintese.join(' '),
    preservacao_integridade: {
      schwartz_intacto: true,
      munger_independente: true,
      sem_discordancia_fabricada: true,
      sem_recomendacao_operacional: true,
    },
  };
}

/**
 * Frente 1 (Fase 4): Constrói a hierarquia editorial em 3 níveis e a taxonomia
 * explícita separando fato, interpretação, hipótese, histórico, reação, indisponível e não concluível.
 */
export function montarHierarquiaEditorialV1625(reg = {}, ctx = {}) {
  const e4 = ctx.estrutura_4 || {};
  const cls = ctx.classificacao || {};
  const conf = ctx.confianca || {};
  const mud = ctx.mudanca || {};
  const canais = ctx.canaisTransmissao || reg?.canais_transmissao || null;
  const histResumo = ctx.historicoResumo || '';
  const mungerRev = ctx.revisaoMunger || {};
  const gate = ctx.gate || null;
  const ressalvas = formatarRessalvasEditoriaisDetalhadas(gate);
  const reacao = lista(reg?.reacao).filter((x) => x && Number.isFinite(Number(x.v)));
  const simultaneos = lista(reg?.eventos_simultaneos_cruzados?.concorrentes || reg?.eventos_concorrentes);

  const dadosIndisponiveis = [];
  if (reg?.proj == null) dadosIndisponiveis.push('Consenso de mercado (previsão) não publicado.');
  if (reacao.length < 2) dadosIndisponiveis.push('Cotações pós-divulgação insuficientes para validar reação de mercado.');
  if (!reg?.hist?.ativos?.length) dadosIndisponiveis.push('Série histórica condicional indisponível ou sem amostra mínima.');
  for (const d of lista(reg?.reacao_detalhada?.descartados).slice(0, 4)) {
    dadosIndisponiveis.push(`${d.n || d.k}: indisponível (${d.motivo || 'sem_dados'}).`);
  }

  const taxonomia_certeza = {
    fato_confirmado: [e4.fato || `${reg?.t || reg?.orig || 'Indicador'} divulgado em ${reg?.atual ?? 'N/D'}.`],
    interpretacao_economica: [e4.interpretacao || ctx.interpretacao || 'Interpretação condicionada aos dados disponíveis.'],
    hipotese: lista(mungerRev.premissas_que_exigem_confirmacao),
    evidencia_historica: histResumo ? [histResumo] : ['Sem amostra histórica suficiente para inferência estatística.'],
    reacao_observada: cls.exibir_reacao && reacao.length >= 2
      ? reacao.map((a) => `${a.n}: ${a.pb ? `${a.v > 0 ? '+' : ''}${Number(a.v).toFixed(1)} pb` : `${a.v > 0 ? '+' : ''}${Number(a.v).toFixed(2)}%`}`)
      : [],
    informacao_indisponivel: dadosIndisponiveis,
    nao_concluivel: lista(mungerRev.o_que_nao_pode_ser_concluido),
  };

  return {
    versao_editorial: 'v1625',
    blocos_preservados: ['FATO', 'INTERPRETAÇÃO', 'REAÇÃO', 'CONCLUSÃO', 'MUNGER'],
    nivel_1_resumo_executivo: {
      fato_central: e4.fato || '',
      impacto_esperado: canais?.resumo || (e4.interpretacao || '').slice(0, 220),
      reacao_observada: cls.exibir_reacao ? (e4.reacao_mercado || 'Reação observada registrada.') : 'Reação de mercado não concluída por falta de cotações válidas suficientes.',
      grau_confianca: conf?.dimensoes
        ? `Dados: ${conf.dimensoes.dados?.nivel || '—'} · Interpretação: ${conf.dimensoes.interpretacao_economica?.nivel || '—'}${cls.exibir_reacao && conf.dimensoes.reacao_mercado?.disponivel ? ` · Reação: ${conf.dimensoes.reacao_mercado.nivel}` : ''}`
        : (conf?.nivel || 'MODERADA'),
      conclusao_sintetica: e4.conclusao || ctx.conclusao || '',
    },
    nivel_2_analise_aprofundada: {
      mudanca_economica: mud?.mudanca_efetiva?.resumo || '',
      canais_transmissao: canais?.canais || [],
      contexto_monetario: reg?.dossie_economico?.regime_monetario || mud?.contexto_monetario || 'Contexto monetário acompanhado via banco central da economia divulgadora.',
      comportamento_historico: histResumo,
      leitura_schwartz: e4.interpretacao || ctx.interpretacao || '',
      revisao_munger: mungerRev,
    },
    nivel_3_evidencias_limitacoes: {
      fontes: [reg?.fonte || 'TradingView', ...(reg?.hist ? ['Yahoo Finance'] : [])],
      amostra_historica: { n: reg?.hist?.n ?? reg?.est?.n ?? 0, pequena: (reg?.hist?.n ?? reg?.est?.n ?? 0) < 10, insuficiente: (reg?.hist?.n ?? reg?.est?.n ?? 0) < 5 },
      eventos_simultaneos: simultaneos,
      dados_indisponiveis: dadosIndisponiveis,
      limitacoes: lista(ctx.limitacoes),
      ressalvas_editoriais: ressalvas,
    },
    taxonomia_certeza,
  };
}

/**
 * Frente 3 (Fase 4 — PRIORIDADE): Conversão de inteiros e decimais para fala natural em PT-BR.
 */
const _UNIDADES_PT = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove'];
const _DEZ_A_DEZENOVE_PT = ['dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const _DEZENAS_PT = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const _CENTENAS_PT = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];

function inteiroPorExtensoPtBr(n) {
  const numInt = Math.floor(Math.abs(Number(n)));
  if (!Number.isFinite(numInt)) return 'zero';
  if (numInt === 0) return 'zero';
  if (numInt === 100) return 'cem';
  if (numInt < 10) return _UNIDADES_PT[numInt];
  if (numInt < 20) return _DEZ_A_DEZENOVE_PT[numInt - 10];
  if (numInt < 100) {
    const d = Math.floor(numInt / 10), u = numInt % 10;
    return u ? `${_DEZENAS_PT[d]} e ${_UNIDADES_PT[u]}` : _DEZENAS_PT[d];
  }
  if (numInt < 1000) {
    const c = Math.floor(numInt / 100), r = numInt % 100;
    return r ? `${_CENTENAS_PT[c]} e ${inteiroPorExtensoPtBr(r)}` : _CENTENAS_PT[c];
  }
  if (numInt < 1000000) {
    const m = Math.floor(numInt / 1000), r = numInt % 1000;
    const pref = m === 1 ? 'mil' : `${inteiroPorExtensoPtBr(m)} mil`;
    if (!r) return pref;
    return r < 100 || r % 100 === 0 ? `${pref} e ${inteiroPorExtensoPtBr(r)}` : `${pref} ${inteiroPorExtensoPtBr(r)}`;
  }
  return String(numInt);
}

export function numeroDecimalPorExtensoPtBr(valorStr) {
  const limpo = String(valorStr ?? '').trim().replace(/^[+\-−]/, '').replace(/\./g, (m, off, s) => (s.includes(',') ? '' : '.'));
  const norm = limpo.replace(',', '.');
  if (!/^\d+(?:\.\d+)?$/.test(norm)) return String(valorStr ?? '');
  const [intPart, decPart] = norm.split('.');
  const intTxt = inteiroPorExtensoPtBr(Number(intPart));
  if (decPart == null) return intTxt;
  if (/^0+$/.test(decPart)) return intTxt;
  if (decPart.length === 2 && decPart[0] === '0') {
    return `${intTxt} vírgula zero ${inteiroPorExtensoPtBr(Number(decPart[1]))}`;
  }
  if (decPart.length <= 2) {
    return `${intTxt} vírgula ${inteiroPorExtensoPtBr(Number(decPart))}`;
  }
  const digitos = decPart.split('').map((d) => _UNIDADES_PT[Number(d)]).join(' ');
  return `${intTxt} vírgula ${digitos}`;
}

/**
 * Frente 3 (Fase 4 — PRIORIDADE): Converte expressões financeiras e econômicas
 * para leitura natural jornalística em português (sem símbolos crus).
 * Exemplos:
 *  - "+0,48%" -> "alta de zero vírgula quarenta e oito por cento"
 *  - "-0,20 milhão" -> "recuo de zero vírgula vinte milhão"
 *  - "2,18% a.a." -> "dois vírgula dezoito por cento ao ano"
 *  - "D+5" -> "cinco pregões depois"
 */
export function converterExpressaoParaFalaPtBr(texto) {
  let s = String(texto ?? '');
  if (!s) return '';

  // Horizontes operacionais D0, D+1, D+5, D+20
  s = s.replace(/\bD\+(\d+)\b/gi, (_, d) => {
    const n = Number(d);
    if (n === 1) return 'um pregão depois';
    return `${inteiroPorExtensoPtBr(n)} pregões depois`;
  });
  s = s.replace(/\bD0\b/g, 'no dia da divulgação');

  // Taxa anual: "2,18% a.a." ou "+2,18% a.a."
  s = s.replace(/([+\-−])?\s*(\d+(?:[.,]\d+)?)\s*%\s*a\.a\./gi, (_, sig, num) => {
    const pref = sig === '+' ? 'alta de ' : (sig === '-' || sig === '−') ? 'queda de ' : '';
    return `${pref}${numeroDecimalPorExtensoPtBr(num)} por cento ao ano`;
  });

  // Pontos percentuais: "+0,25 p.p."
  s = s.replace(/([+\-−])?\s*(\d+(?:[.,]\d+)?)\s*p\.p\./gi, (_, sig, num) => {
    const pref = sig === '+' ? 'alta de ' : (sig === '-' || sig === '−') ? 'queda de ' : '';
    const v = Number(String(num).replace(',', '.'));
    const un = Math.abs(v - 1) < 1e-6 ? 'ponto percentual' : 'pontos percentuais';
    return `${pref}${numeroDecimalPorExtensoPtBr(num)} ${un}`;
  });

  // Pontos-base: "+12,5 pb" ou "-4 pb"
  s = s.replace(/([+\-−])?\s*(\d+(?:[.,]\d+)?)\s*(?:pb|bps)\b/gi, (_, sig, num) => {
    const pref = sig === '+' ? 'alta de ' : (sig === '-' || sig === '−') ? 'queda de ' : '';
    const v = Number(String(num).replace(',', '.'));
    const un = Math.abs(v - 1) < 1e-6 ? 'ponto-base' : 'pontos-base';
    return `${pref}${numeroDecimalPorExtensoPtBr(num)} ${un}`;
  });

  // Milhão / Bilhão / Trilhão com sinal: "-0,20 milhão" ou "+1,5 bilhão"
  s = s.replace(/([+\-−])?\s*(\d+(?:[.,]\d+)?)\s*(milh(?:ão|ões)|bilh(?:ão|ões)|trilh(?:ão|ões)|mil)\b/gi, (_, sig, num, esc) => {
    const pref = sig === '+' ? 'avanço de ' : (sig === '-' || sig === '−') ? 'recuo de ' : '';
    return `${pref}${numeroDecimalPorExtensoPtBr(num)} ${esc.toLowerCase()}`;
  });

  // Percentuais gerais: "+0,48%", "-1,25%", "3,50%"
  s = s.replace(/([+\-−])?\s*(\d+(?:[.,]\d+)?)\s*%/g, (_, sig, num) => {
    const pref = sig === '+' ? 'alta de ' : (sig === '-' || sig === '−') ? 'queda de ' : '';
    return `${pref}${numeroDecimalPorExtensoPtBr(num)} por cento`;
  });

  // Escalas abreviadas após número: "250K", "1,2M", "3,4B"
  s = s.replace(/([+\-−])?\s*(\d+(?:[.,]\d+)?)([KMBT])\b/g, (_, sig, num, letra) => {
    const pref = sig === '+' ? 'avanço de ' : (sig === '-' || sig === '−') ? 'recuo de ' : '';
    const v = Number(String(num).replace(',', '.'));
    const mapa = {
      K: 'mil',
      M: v >= 2 ? 'milhões' : 'milhão',
      B: v >= 2 ? 'bilhões' : 'bilhão',
      T: v >= 2 ? 'trilhões' : 'trilhão',
    };
    return `${pref}${numeroDecimalPorExtensoPtBr(num)} ${mapa[letra]}`;
  });

  // Normaliza pontuação para fluidez de locução
  s = s.replace(/\s+/g, ' ').replace(/\s+([,.;:])/g, '$1').trim();
  return s;
}

/**
 * Frente 3 (Fase 4 — PRIORIDADE): Valida fidelidade do roteiro da Rádio 2.0
 * ao relatório canônico (sem símbolos crus, sem recomendação operacional, sem contradições).
 */
export function validarFidelidadeRoteiroRadio(roteiro = {}, reg = {}, s20 = {}) {
  const texto = String(roteiro?.texto_falado || '');
  const erros = [];
  const ordemEsperada = [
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
  ];
  for (const b of ordemEsperada) {
    if (!roteiro?.blocos?.[b] || !String(roteiro.blocos[b]).trim()) {
      erros.push(`bloco_ausente:${b}`);
    }
  }
  if (/(?:\d\s*%|\bp\.p\.|\ba\.a\.|\bD\+\d+|\b\d+\s*pb\b)/i.test(texto)) {
    erros.push('simbolo_nao_convertido_para_fala');
  }
  if (/\b(?:compre agora|venda agora|recomendamos compra|recomendamos venda|entrada imediata|stop loss)\b/i.test(texto)) {
    erros.push('linguagem_recomendacao_operacional');
  }
  if (s20?.classificacao && !s20.classificacao.exibir_reacao && /\bconfirmou a reação dos ativos\b/i.test(texto)) {
    erros.push('contradicao_reacao_indisponivel');
  }
  return { ok: erros.length === 0, erros };
}

/**
 * Frente 3 (Fase 4 — PRIORIDADE): Monta o roteiro jornalístico completo da
 * Rádio do Pregão 2.0 diretamente a partir do relatório canônico schwartz20.
 */
export function montarRoteiroRadioJornalistico(reg = {}, s20 = {}, opcoes = {}) {
  const paisNome = s20?.pais || reg?.p || 'mercado internacional';
  const indicador = s20?.indicador || reg?.t || reg?.orig || 'indicador macroeconômico';
  const periodo = reg?.per ? ` referente a ${reg.per}` : '';
  const cls = s20?.classificacao || {};
  const e4 = s20?.estrutura_4 || {};
  const sint = s20?.integracao_schwartz_munger || null;
  const munger = s20?.munger || {};
  const reacao = lista(reg?.reacao).filter((x) => x && Number.isFinite(Number(x.v)));
  const correlacaoId = opcoes.correlacaoId || s20?.correlacao_id || gerarCorrelacaoId(reg);

  const fmtValFala = (v) => {
    if (v == null || !Number.isFinite(Number(v))) return 'dado não disponível';
    const numBr = Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
    const un = String(reg?.un || '').trim();
    const escStr = String(reg?.escala || '').trim();
    if (un === '%') return converterExpressaoParaFalaPtBr(`${numBr}%`);
    if (escStr) return converterExpressaoParaFalaPtBr(`${numBr}${escStr}`);
    return converterExpressaoParaFalaPtBr(numBr + (un ? ` ${un}` : ''));
  };

  const abertura = `Boletim da Rádio do Pregão, edição macroeconômica sobre ${paisNome}.`;
  const oQueAconteceu = `Foi divulgado o indicador ${indicador}${periodo}, registrando ${fmtValFala(reg?.atual)}, frente ao resultado anterior de ${fmtValFala(reg?.ant)}.`;
  const resultadoVsExp = reg?.proj != null && Number.isFinite(Number(reg.proj))
    ? `A expectativa de consenso estava em ${fmtValFala(reg.proj)}. ${converterExpressaoParaFalaPtBr(s20?.direcao_visual?.rotulo ? `O resultado veio ${String(s20.direcao_visual.rotulo).toLowerCase()}.` : '')}`
    : 'Não havia consenso publicado para este indicador; por isso, a comparação é feita apenas em relação ao período anterior.';
  const porQueImporta = converterExpressaoParaFalaPtBr(
    s20?.hierarquia_editorial?.nivel_2_analise_aprofundada?.mudanca_economica
    || s20?.mudanca_economica?.mudanca_efetiva?.resumo
    || `Esse indicador ajuda a calibrar a leitura de atividade, inflação e juros em ${paisNome}.`
  );
  const impactoNosMercados = converterExpressaoParaFalaPtBr(
    reg?.canais_transmissao?.resumo
    || `Os canais de transmissão monitorados envolvem juros, câmbio e renda variável ligados a ${paisNome}.`
  );
  const reacaoDosAtivos = cls.exibir_reacao && reacao.length >= 2
    ? `Na reação observada após a divulgação, ${reacao.slice(0, 4).map((a) => `${a.n} registrou ${converterExpressaoParaFalaPtBr(a.pb ? `${a.v > 0 ? '+' : ''}${Number(a.v).toFixed(1)} pb` : `${a.v > 0 ? '+' : ''}${Number(a.v).toFixed(2)}%`)}`).join(', ')}.`
    : 'Ainda não há cotações pós-divulgação suficientes para consolidar uma reação de mercado confiável.';
  const leituraSchwartz = converterExpressaoParaFalaPtBr(
    `Na leitura de Schwartz, ${e4.interpretacao || s20?.interpretacao || 'a interpretação depende da confirmação nos ativos principais.'}`
  );
  const principalRessalvaMunger = sint?.fragilidades_apontadas_munger?.[0]
    || munger?.riscos_concretos?.[0]
    || munger?.premissa_mais_fragil
    || 'um único dado não define tendência sem confirmação nos próximos pregões.';
  const questionamentoMunger = converterExpressaoParaFalaPtBr(
    `No contraponto crítico de Munger, ${principalRessalvaMunger}`
  );
  const conclusao = converterExpressaoParaFalaPtBr(
    sint?.sintese_editorial_final || e4.conclusao || s20?.conclusao || 'A leitura segue em acompanhamento nos próximos pregões.'
  );
  const encerramento = 'Boletim informativo do Diário de Trader, sem recomendação de compra ou venda. Seguimos acompanhando os próximos pregões.';

  const blocos = {
    abertura_jornalistica: abertura,
    o_que_aconteceu: oQueAconteceu,
    resultado_vs_expectativa: resultadoVsExp,
    por_que_importa: porQueImporta,
    impacto_nos_mercados: impactoNosMercados,
    reacao_dos_ativos: reacaoDosAtivos,
    leitura_schwartz: leituraSchwartz,
    questionamento_munger: questionamentoMunger,
    conclusao,
    encerramento,
  };

  const sequencia_ordem = Object.keys(blocos);
  const texto_falado = sequencia_ordem.map((k) => blocos[k]).join(' ');
  const fidelidade = validarFidelidadeRoteiroRadio({ blocos, texto_falado }, reg, s20);

  const audioFalhou = Boolean(opcoes.erroAudio);
  return {
    versao: 'radio-2.0-v1625',
    correlacao_id: correlacaoId,
    evento_id: String(reg?.id || ''),
    chave_idempotencia: s20?.chave_idempotencia || `${reg?.id || ''}:${reg?.atual ?? ''}`,
    identidade: {
      voz: 'masculina',
      estilo: 'jornalistico',
      formato: 'ambos',
      player_compativel: true,
    },
    sequencia_ordem,
    blocos,
    texto_falado,
    fidelidade,
    audio_status: audioFalhou ? 'falha_sintese' : (opcoes.audioUrl ? 'disponivel' : 'pronto_para_sintese'),
    audio_url: audioFalhou ? null : (opcoes.audioUrl || null),
    audio_erro: audioFalhou ? String(opcoes.erroAudio).slice(0, 140) : null,
    fallback_texto_disponivel: true,
  };
}

/**
 * Frente 4 (Fase 4 — PRIORIDADE): Calendário de pregões respeitando fins de semana
 * e feriados de mercado (B3/EUA + feriados extras), nunca confundindo dias corridos com pregões.
 */
const FERIADOS_FIXOS_MMDD = Object.freeze({
  BR: ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'],
  US: ['01-01', '06-19', '07-04', '12-25'],
  GLOBAL: ['01-01', '12-25'],
});

function isoDataUtc(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

export function ehDiaDePregao(ms, mercado = 'BR', feriadosExtras = []) {
  const d = new Date(ms);
  const dow = d.getUTCDay();
  if (dow === 0 || dow === 6) return false;
  const iso = isoDataUtc(ms);
  const mmdd = iso.slice(5, 10);
  const fixos = FERIADOS_FIXOS_MMDD[String(mercado || 'BR').toUpperCase()] || FERIADOS_FIXOS_MMDD.GLOBAL;
  if (fixos.includes(mmdd)) return false;
  if (lista(feriadosExtras).includes(iso)) return false;
  return true;
}

export function calcularProximosPregoes(dataBaseIso, horizontes = [0, 1, 5, 20], opcoes = {}) {
  const baseMs = Date.parse(dataBaseIso || '');
  if (!Number.isFinite(baseMs)) return {};
  const mercado = opcoes.mercado || 'BR';
  const feriadosExtras = lista(opcoes.feriadosExtras);
  const diaBaseUtc = Date.UTC(new Date(baseMs).getUTCFullYear(), new Date(baseMs).getUTCMonth(), new Date(baseMs).getUTCDate(), 12, 0, 0);

  // Ajusta D0 para o próprio dia se for pregão, senão próximo pregão válido
  let d0Ms = diaBaseUtc;
  while (!ehDiaDePregao(d0Ms, mercado, feriadosExtras)) d0Ms += 864e5;

  const resultado = {};
  for (const h of horizontes) {
    const passos = Math.max(0, Number(h) | 0);
    let cur = d0Ms;
    let rest = passos;
    while (rest > 0) {
      cur += 864e5;
      if (ehDiaDePregao(cur, mercado, feriadosExtras)) rest--;
    }
    const chave = passos === 0 ? 'D0' : `D${passos}`;
    resultado[chave] = {
      horizonte: passos === 0 ? 'D0' : `D+${passos}`,
      pregoes_apos: passos,
      data_pregao: isoDataUtc(cur),
      mercado,
    };
  }
  return resultado;
}

/**
 * Frente 4 (Fase 4 — PRIORIDADE): Acompanhamento operacional estruturado
 * em D0, D+1, D+5 e D+20 pregões, comparando interpretação/hipóteses iniciais
 * de Schwartz vs evolução real dos ativos (sem preencher ausências com zero).
 */
export function construirAcompanhamentoOperacional(reg = {}, s20 = {}, observacoes = {}, opcoes = {}) {
  const mercado = opcoes.mercado || (reg?.p === 'BR' ? 'BR' : 'US');
  const calendario = calcularProximosPregoes(reg?.em || new Date().toISOString(), [0, 1, 5, 20], {
    mercado,
    feriadosExtras: opcoes.feriadosExtras,
  });
  const direcaoEsperada = reg?.leitura?.direcao || null;
  const hipoteseInicial = s20?.estrutura_4?.conclusao || s20?.conclusao || 'Aguardar confirmação da leitura nos ativos principais.';

  const avaliarHorizonte = (chave, infoCal) => {
    const obs = observacoes?.[chave] || null;
    if (!obs) {
      return {
        ...infoCal,
        status: 'aguardando_pregao',
        variacao_ativo_principal: null,
        ativos_observados: [],
        comparacao_tese: 'aguardando_pregao',
        nota: 'Pregão ainda não encerrado ou cotação ainda não coletada.',
      };
    }
    if (obs.mercado_fechado) {
      return {
        ...infoCal,
        status: 'mercado_fechado',
        variacao_ativo_principal: null,
        ativos_observados: [],
        comparacao_tese: 'inconclusiva',
        nota: obs.nota || 'Mercado fechado / feriado na janela de acompanhamento.',
      };
    }
    const vPrinc = obs.variacao_principal != null && Number.isFinite(Number(obs.variacao_principal))
      ? Number(obs.variacao_principal)
      : null;
    const ativosObs = lista(obs.ativos).filter((a) => a && a.v != null && Number.isFinite(Number(a.v)));

    if (vPrinc == null && !ativosObs.length) {
      return {
        ...infoCal,
        status: 'indisponivel',
        variacao_ativo_principal: null,
        ativos_observados: [],
        comparacao_tese: 'inconclusiva',
        nota: 'Cotação indisponível; ausência preservada sem substituição por zero.',
      };
    }

    let comparacao = 'inconclusiva';
    if (vPrinc != null && direcaoEsperada?.sentido) {
      if (Math.abs(vPrinc) < 0.05) comparacao = 'neutra';
      else {
        const esperavaAlta = direcaoEsperada.sentido === 'sobe';
        const subiu = vPrinc > 0;
        comparacao = esperavaAlta === subiu ? 'confirmada' : 'contradita';
      }
    } else if (obs.comparacao_tese) {
      comparacao = obs.comparacao_tese;
    }

    return {
      ...infoCal,
      status: 'acompanhado',
      variacao_ativo_principal: vPrinc,
      ativos_observados: ativosObs,
      comparacao_tese: comparacao,
      nota: obs.nota || `Acompanhamento registrado em ${infoCal.horizonte}.`,
    };
  };

  const horizontes = {
    D0: avaliarHorizonte('D0', calendario.D0 || { horizonte: 'D0', pregoes_apos: 0, data_pregao: null, mercado }),
    D1: avaliarHorizonte('D1', calendario.D1 || { horizonte: 'D+1', pregoes_apos: 1, data_pregao: null, mercado }),
    D5: avaliarHorizonte('D5', calendario.D5 || { horizonte: 'D+5', pregoes_apos: 5, data_pregao: null, mercado }),
    D20: avaliarHorizonte('D20', calendario.D20 || { horizonte: 'D+20', pregoes_apos: 20, data_pregao: null, mercado }),
  };

  const avaliados = Object.values(horizontes).filter((h) => h.status === 'acompanhado');
  const confirmados = avaliados.filter((h) => h.comparacao_tese === 'confirmada').length;
  const contraditos = avaliados.filter((h) => h.comparacao_tese === 'contradita').length;
  let situacaoAtual = 'aguardando_acompanhamento';
  if (avaliados.length) {
    if (confirmados > 0 && contraditos === 0) situacaoAtual = 'tese_confirmada_ate_momento';
    else if (contraditos > 0 && confirmados === 0) situacaoAtual = 'tese_contradita_ate_momento';
    else if (confirmados > 0 && contraditos > 0) situacaoAtual = 'tese_mista_ou_reversao';
    else situacaoAtual = 'inconclusiva';
  }

  return {
    versao: 'acompanhamento-v1625',
    correlacao_id: opcoes.correlacaoId || s20?.correlacao_id || gerarCorrelacaoId(reg),
    evento_id: String(reg?.id || ''),
    mercado_referencia: mercado,
    hipotese_inicial: hipoteseInicial,
    ativo_referencia: direcaoEsperada?.ativo || reg?.reacao?.[0]?.k || null,
    sentido_esperado: direcaoEsperada?.sentido || null,
    horizontes,
    evolucao_tese: {
      situacao_atual: situacaoAtual,
      horizontes_acompanhados: avaliados.length,
      confirmacoes: confirmados,
      contradicoes: contraditos,
    },
    recalibracao_automatica: false,
  };
}

/**
 * Frente 4 (Fase 4 — PRIORIDADE): Métricas agregadas de qualidade operacional
 * (estritamente somente-leitura; nunca recalibra parâmetros do motor).
 */
export function calcularMetricasQualidadeOperacional(registros = []) {
  const itens = lista(registros);
  const porHorizonte = {
    D0: { acompanhados: 0, confirmadas: 0, contraditas: 0, inconclusivas: 0 },
    D1: { acompanhados: 0, confirmadas: 0, contraditas: 0, inconclusivas: 0 },
    D5: { acompanhados: 0, confirmadas: 0, contraditas: 0, inconclusivas: 0 },
    D20: { acompanhados: 0, confirmadas: 0, contraditas: 0, inconclusivas: 0 },
  };
  let somaCobertura = 0;
  let nCobertura = 0;

  for (const r of itens) {
    const ac = r?.acompanhamento_operacional || r?.schwartz20?.acompanhamento_operacional;
    if (ac?.horizontes) {
      for (const k of ['D0', 'D1', 'D5', 'D20']) {
        const h = ac.horizontes[k];
        if (!h || h.status !== 'acompanhado') continue;
        porHorizonte[k].acompanhados++;
        if (h.comparacao_tese === 'confirmada') porHorizonte[k].confirmadas++;
        else if (h.comparacao_tese === 'contradita') porHorizonte[k].contraditas++;
        else porHorizonte[k].inconclusivas++;
      }
    }
    const taxaCob = r?.reacao_detalhada?.resumo_cobertura?.taxa_cobertura_valida;
    if (taxaCob != null && Number.isFinite(Number(taxaCob))) {
      somaCobertura += Number(taxaCob);
      nCobertura++;
    }
  }

  return {
    total_eventos: itens.length,
    por_horizonte: porHorizonte,
    taxa_cobertura_media: nCobertura ? Math.round((somaCobertura / nCobertura) * 100) / 100 : null,
    modo: 'somente_leitura',
    recalibracao_automatica: false,
  };
}

/**
 * Frente 5 (Fase 4): Classificação inteligente de alertas baseada em evidências
 * multifatoriais (nunca apenas no tamanho numérico isolado da surpresa).
 */
export function classificarAlertaInteligente(reg = {}, s20 = {}, opcoes = {}) {
  const e = reg?.est || {};
  const cls = s20?.classificacao || {};
  const gate = s20?.gate_editorial || reg?.gate_editorial || null;
  const qual = s20?.qualidade_dados || reg?.qualidade_dados || {};
  const reacao = lista(reg?.reacao).filter((x) => x && Number.isFinite(Number(x.v)));
  const pais = String(reg?.p || '').toUpperCase();
  const titulo = String(reg?.orig || reg?.t || '');

  const ehIndicadorTier1 = /nonfarm|payroll|\bCPI\b|consumer price|interest rate|fed |fomc|copom|selic|gdp|pib|ipca|pce/i.test(titulo) || Boolean(reg?.grande);
  const paisSistemico = ['US', 'BR', 'EU', 'CN', 'JP', 'GB', 'DE'].includes(pais);
  const zAbs = e.z != null && Number.isFinite(Number(e.z)) ? Math.abs(Number(e.z)) : null;
  const amostraRobusta = Number(e.n || 0) >= 5;
  const temReacaoConvergente = Boolean(cls.exibir_reacao && reacao.length >= 2 && (cls.codigo === 'CONFIRMAÇÃO MACRO' || cls.codigo === 'CONFLITO MACRO'));
  const qualidadeBaixa = gate?.status === 'BLOQUEADO' || gate?.status === 'PENDENTE DE REVISÃO' || qual?.status_geral === 'critico';

  let score = 0;
  const fatores = [];

  if (ehIndicadorTier1) { score += 30; fatores.push('indicador_macro_estrutural'); }
  else { score += 10; fatores.push('indicador_secundario'); }

  if (paisSistemico) { score += 15; fatores.push(`economia_relevante_${pais}`); }
  if (reg?.proj != null) { score += 10; fatores.push('consenso_disponivel'); }

  if (zAbs != null && zAbs >= 1.5 && amostraRobusta) {
    score += 25;
    fatores.push('desvio_historico_relevante_com_amostra');
  } else if (zAbs != null && zAbs >= 0.8 && amostraRobusta) {
    score += 15;
    fatores.push('desvio_moderado_com_amostra');
  } else if (zAbs != null && zAbs >= 1.5 && !amostraRobusta) {
    score += 5;
    fatores.push('desvio_sem_amostra_robusta_limitado');
  }

  if (temReacaoConvergente) { score += 20; fatores.push('reacao_de_ativos_validada'); }
  if (qualidadeBaixa) { score = Math.min(score, 35); fatores.push('rebaixado_por_qualidade_ou_gate'); }

  let codigo = 'Acompanhamento';
  let rotulo = 'Acompanhamento';
  if (!qualidadeBaixa && score >= 75 && ehIndicadorTier1 && (temReacaoConvergente || (zAbs != null && zAbs >= 1.5 && amostraRobusta))) {
    codigo = 'Critico';
    rotulo = 'Crítico';
  } else if (!qualidadeBaixa && score >= 45) {
    codigo = 'Relevante';
    rotulo = 'Relevante';
  }

  return {
    codigo,
    rotulo,
    score,
    fatores,
    chave_idempotencia: s20?.chave_idempotencia || `${reg?.id || ''}:${reg?.atual ?? ''}`,
    elegivel_notificacao: !qualidadeBaixa && (codigo === 'Critico' || codigo === 'Relevante'),
    justificativa: qualidadeBaixa
      ? 'Classificado como Acompanhamento devido a pendência editorial ou qualidade insuficiente de dados.'
      : `Classificação ${rotulo} (score ${score}/100) fundamentada em ${fatores.length} fatores econômicos e de mercado.`,
  };
}

/**
 * Frente 6 (Fase 4): Aprovação manual controlada exclusivamente para PENDENTE DE REVISÃO (P1).
 * Rejeita chamadas sem autenticação válida e bloqueia terminantemente qualquer P0.
 */
export function processarAprovacaoManualEditorial({
  reg = null,
  gate = null,
  solicitacao = {},
  auth = {},
  agoraMs = Date.now(),
} = {}) {
  const usuario = String(auth?.usuario_responsavel || '').trim();
  if (!auth?.autorizado || !usuario) {
    return {
      aprovado: false,
      codigo_erro: 'NAO_AUTORIZADO',
      motivo: 'Aprovação manual rejeitada: autenticação de servidor ou responsável ausente.',
    };
  }
  const g = gate || reg?.gate_editorial || reg?.schwartz20?.gate_editorial || null;
  if (!g) {
    return {
      aprovado: false,
      codigo_erro: 'GATE_AUSENTE',
      motivo: 'Não há avaliação de gate editorial disponível para aprovação.',
    };
  }
  const temP0 = Number(g?.contagem?.P0 || 0) > 0 || g.status === 'BLOQUEADO' || lista(g.problemas).some((p) => p?.gravidade === 'P0');
  if (temP0) {
    return {
      aprovado: false,
      codigo_erro: 'P0_BLOQUEADO',
      motivo: 'Relatórios com problema crítico P0 (BLOQUEADO) não podem ser aprovados manualmente.',
    };
  }
  if (g.status !== 'PENDENTE DE REVISÃO') {
    return {
      aprovado: false,
      codigo_erro: 'STATUS_INELEGIVEL',
      motivo: `Aprovação manual aplicável somente a PENDENTE DE REVISÃO (status atual: ${g.status}).`,
    };
  }
  const justificativa = String(solicitacao?.justificativa || '').trim();
  if (justificativa.length < 15) {
    return {
      aprovado: false,
      codigo_erro: 'JUSTIFICATIVA_OBRIGATORIA',
      motivo: 'Justificativa obrigatória (mínimo de 15 caracteres) para liberar relatório PENDENTE DE REVISÃO.',
    };
  }

  const p1s = lista(g.problemas).filter((p) => p?.gravidade === 'P1');
  const decisao = {
    acao: 'aprovacao_manual_p1',
    responsavel: usuario,
    justificativa,
    timestamp_iso: new Date(agoraMs).toISOString(),
    status_anterior: g.status,
    status_novo: 'APROVADO COM RESSALVAS',
    p1_aceitos: p1s.map((p) => p.codigo),
  };

  const ressalvasVisiveis = [...new Set([
    ...lista(g.ressalvas_visiveis),
    ...p1s.map((p) => p.descricao),
    `Liberado sob revisão manual por ${usuario}: ${justificativa}`,
  ])].slice(0, 5);

  const novoGate = {
    ...g,
    status: 'APROVADO COM RESSALVAS',
    pode_publicar: true,
    pendente_revisao: false,
    bloqueado: false,
    aprovacao_manual: decisao,
    ressalvas_visiveis: ressalvasVisiveis,
    historico_decisoes: [...lista(g.historico_decisoes), decisao],
  };

  return {
    aprovado: true,
    novo_status: novoGate.status,
    decisao,
    gate_atualizado: novoGate,
    ressalvas_detalhadas: formatarRessalvasEditoriaisDetalhadas(novoGate),
  };
}

/**
 * Frente 8 (Fase 4): Resumo de observabilidade e qualidade operacional
 * a partir dos logs de execução e registros acompanhados.
 */
export function construirResumoObservabilidadeOperacional(logs = [], registros = []) {
  const arrLogs = lista(logs);
  const arrRegs = lista(registros);
  let gerados = 0, bloqueados = 0, pendentes = 0, comRessalvas = 0;
  let falhasGeracao = 0, falhasPublicacao = 0, falhasAudio = 0, falhasAcompanhamento = 0;
  let recuperacoes = 0, divergenciasCanais = 0;
  let somaTempoMs = 0, nTempo = 0;

  for (const l of arrLogs) {
    if (!l || typeof l !== 'object') continue;
    gerados++;
    if (l.status_editorial === 'BLOQUEADO') bloqueados++;
    if (l.status_editorial === 'PENDENTE DE REVISÃO') pendentes++;
    if (l.status_editorial === 'APROVADO COM RESSALVAS') comRessalvas++;
    if (l.estado_publicacao === ESTADOS_PUBLICACAO.FALHA_PUBLICACAO || l.estado_publicacao === ESTADOS_PUBLICACAO.PUBLICADO_PARCIALMENTE) {
      falhasPublicacao++;
    }
    const envios = l.resultado_envios || {};
    if (Object.values(envios).some((c) => c && c.reutilizado_recuperacao)) recuperacoes++;
    if (lista(l.erros).some((e) => /geracao|ia|conselho/i.test(String(e)))) falhasGeracao++;
    if (lista(l.erros).some((e) => /audio|radio|tts/i.test(String(e)))) falhasAudio++;
    if (lista(l.erros).some((e) => /divergencia|consistencia/i.test(String(e)))) divergenciasCanais++;
    if (l.duracao_ms != null && Number.isFinite(Number(l.duracao_ms))) {
      somaTempoMs += Number(l.duracao_ms);
      nTempo++;
    }
  }

  for (const r of arrRegs) {
    if (r?.schwartz20?.roteiro_radio?.audio_status === 'falha_sintese') falhasAudio++;
    const ac = r?.acompanhamento_operacional || r?.schwartz20?.acompanhamento_operacional;
    if (ac?.horizontes && Object.values(ac.horizontes).some((h) => h?.status === 'indisponivel')) {
      falhasAcompanhamento++;
    }
    if (r?.consistencia_canais && r.consistencia_canais.consistente === false) divergenciasCanais++;
  }

  return sanitizarLogExecucao({
    versao: 'obs-v1625',
    eventos_processados: Math.max(arrLogs.length, arrRegs.length),
    relatorios_gerados: gerados,
    relatorios_bloqueados: bloqueados,
    relatorios_pendentes_revisao: pendentes,
    relatorios_aprovados_com_ressalvas: comRessalvas,
    falhas_geracao: falhasGeracao,
    falhas_publicacao: falhasPublicacao,
    falhas_audio: falhasAudio,
    falhas_acompanhamento: falhasAcompanhamento,
    recuperacoes_executadas: recuperacoes,
    divergencias_canais: divergenciasCanais,
    tempo_medio_processamento_ms: nTempo ? Math.round(somaTempoMs / nTempo) : null,
    correlacoes_recentes: arrLogs.slice(0, 10).map((l) => l.correlacao_id || l.trace_id).filter(Boolean),
  });
}
