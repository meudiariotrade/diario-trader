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
    principal: /\b(cpi\s+yoy|cpi\s+index|inflation\s+rate\s+yoy|ipca\s+mensal|ipca\s+12|consumer\s+price\s+index\s+yoy|pce\s+price\s+index\s+yoy)\b/i,
    operacional: /\b(core\s+cpi|cpi\s+ex\s+fresh\s+food|cpi\s+ex\s+(?:all\s+)?food\s+and\s+energy|cpi\s+mom|cpi\s+s\.a\.|cpi\s+n\.s\.a\.|core\s+pce|pce\s+mom|n[úu]cleo\s+do\s+ipca|cpi\s+nsa|inflation\s+rate\s+mom)\b/i,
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

export function selecionarAtivosContextuais(ev) {
  const p = String(ev?.p || '').toUpperCase();
  const nat = detectarNaturezaIndicador(ev);

  if (p === 'JP') {
    return (nat === 'inflacao' || nat === 'juros_decisao' || nat === 'juros_operacional')
      ? ['usdjpy', 'jp10y', 'nikkei', 'dxy', 'us10y', 'ouro']
      : ['usdjpy', 'nikkei', 'jp10y', 'dxy', 'spx', 'ouro'];
  }
  if (p === 'EU' || p === 'DE') {
    return (nat === 'inflacao' || nat === 'juros_decisao' || nat === 'juros_operacional')
      ? ['eurusd', 'us10y', 'stoxx', 'dxy', 'ouro', 'spx']
      : ['eurusd', 'stoxx', 'dxy', 'us10y', 'spx', 'ouro'];
  }
  if (p === 'GB') {
    return ['gbpusd', 'dxy', 'us10y', 'spx', 'ouro'];
  }
  if (p === 'CN') {
    return ['usdcny', 'dxy', 'dolar', 'ouro', 'spx', 'ibov'];
  }
  if (p === 'BR' && (nat === 'juros_decisao' || nat === 'juros_operacional' || nat === 'inflacao' || nat === 'fiscal')) {
    return ['ibov', 'dolar', 'us10y', 'dxy'];
  }
  if (p === 'US' && (nat === 'juros_decisao' || nat === 'juros_operacional')) {
    return ['dxy', 'us2y', 'us10y', 'ouro', 'spx', 'nasdaq', 'btc'];
  }
  if (nat === 'inflacao') {
    return p === 'BR'
      ? ['dolar', 'ibov', 'us2y', 'us10y', 'ouro']
      : ['us2y', 'us10y', 'dxy', 'ouro', 'spx', 'dolar'];
  }
  if (nat === 'emprego' || nat === 'atividade') {
    return p === 'BR'
      ? ['ibov', 'dolar', 'us10y', 'spx']
      : ['us2y', 'us10y', 'dxy', 'spx', 'ouro', 'dolar'];
  }
  if (nat === 'externo') {
    return p === 'BR' ? ['dolar', 'ibov', 'dxy', 'ouro'] : ['dxy', 'dolar', 'ouro', 'spx'];
  }
  return ['dxy', 'us2y', 'us10y', 'ouro', 'spx', 'dolar', 'ibov'];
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

  return {
    fato,
    interpretacao,
    reacao_mercado: reacaoMercado,
    conclusao,
  };
}

export function montarAuditoriaSchwartz20(reg, { mudanca, validacao, classificacao, confianca, munger, relacao, guardrails = [] }) {
  return {
    versao_motor: '2.0-v1411',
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
    cotacoes_utilizadas: lista(reg.reacao),
    regras_classificacao: classificacao,
    confianca,
    resposta_schwartz: reg?.leitura?.texto || '',
    contraponto_munger: munger,
    validacoes_executadas: validacao.alertas,
    guardrails_ia: guardrails,
    limitacoes: confianca.limitacoes,
  };
}
