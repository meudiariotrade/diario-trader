/**
 * v1551 — Central de Inteligência Econômica (Onda 4):
 * Distribuição inteligente do EvidenceEnvelope macro para os 8 especialistas do Conselho da Áurea.
 * Cada especialista recebe SOMENTE a fatia macro pertinente à sua metodologia (zero repetição;
 * pureza técnica preservada em Livermore e Dow). Zero custo extra, zero Supabase.
 */

const URL_DOSSIE_10 = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/dossie-macro-10.json';
const URL_MACRO_GLOBAL = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/macro-global.json';
const URL_MARCOS_20A = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/marcos-historicos.json';
const URL_PULSO_CONSELHO = 'https://diario-trader.lucianosilva43567.workers.dev/v1/pulso-conselho';

const RE_TEMA_MACRO = /\b(fed|fomc|cpi|pce|payroll|ism|pib|gdp|treasury|us10y|tankan|boj|jap[ãa]o|bce|ecb|europa|eurozona|hicp|selic|copom|ipca|juros|infla[çc][ãa]o|d[óo]lar|dxy|c[âa]mbio|macro|recess[ãa]o|ciclo|d[ií]vida\s+p[úu]blica|min[ée]rio|petr[óo]leo|brent|ewz|eem|extremo|estresse|sentimento)\b/i;

export async function carregarCentralMacroV1551(f = fetch) {
  const getJson = async (u) => {
    try {
      const r = await f(u, { signal: AbortSignal.timeout(5000), cf: { cacheTtl: 1800 } });
      return r.ok ? await r.json() : null;
    } catch { return null; }
  };
  const [dossie10, macroGlobal, marcos, pulso] = await Promise.all([
    getJson(URL_DOSSIE_10),
    getJson(URL_MACRO_GLOBAL),
    getJson(URL_MARCOS_20A),
    getJson(URL_PULSO_CONSELHO),
  ]);
  return { dossie10, macroGlobal, marcos, pulso };
}

function fmtInd(ind) {
  if (!ind) return '';
  const u = ind.unidade === '%' ? '%' : (ind.unidade ? ' ' + ind.unidade : '');
  const parts = [
    `${ind.nome}: último ${ind.ultimo}${u} (${ind.data_ultimo})`,
    `média ${ind.n_obs} obs: ${ind.media}${u} (mín ${ind.min} / máx ${ind.max}, percentil ${ind.percentil_atual}%)`,
  ];
  if (ind.tendencia_12m) parts.push(`tendência 12m: ${ind.tendencia_12m}`);
  if (ind.surpresas_hist?.n) parts.push(`histórico de surpresas: n=${ind.surpresas_hist.n} (dp ${ind.surpresas_hist.dp_surpresa})`);
  return `• ${parts.join(' · ')} [fonte: ${ind.fonte}]`;
}

function resumoPais(g) {
  if (!g) return '';
  const parts = [];
  if (g.juros?.v != null) parts.push(`juros ${g.juros.v}% (${g.juros.per || ''}${g.ciclo?.fase ? ', ciclo ' + g.ciclo.fase : ''})`);
  if (g.infl?.v != null) parts.push(`inflação 12m ${g.infl.v}% (${g.infl.per || ''})`);
  if (g.juroReal?.v != null) parts.push(`juro real ${g.juroReal.v}%`);
  if (g.pib?.v != null) parts.push(`PIB ${g.pib.v}%`);
  if (g.divida?.v != null) parts.push(`dívida/PIB ${g.divida.v}%`);
  return parts.length ? `• ${g.n}: ${parts.join(' · ')}` : '';
}

function selecionarChavesIndicadores(pergunta, inds) {
  const q = String(pergunta || '');
  const chaves = [];
  if (/\bcpi\b|infla/i.test(q)) chaves.push('us_cpi_yoy', 'us_pce_yoy', 'eu_inflacao_bce');
  if (/\bpce\b/i.test(q)) chaves.push('us_pce_yoy');
  if (/\bpayroll\b|emprego|desemprego/i.test(q)) chaves.push('us_payroll');
  if (/\bism\b|pmi|ind[úu]stri|servi[çc]/i.test(q)) chaves.push('us_ism_industria', 'us_ism_servicos');
  if (/\bpib\b|\bgdp\b/i.test(q)) chaves.push('us_pib');
  if (/\bfed\b|fomc|juros|treasury|us10y/i.test(q)) chaves.push('us_fed_rate', 'us_treasury_10y');
  if (/\btankan\b|boj|jap[ãa]o|iene|usdjpy|nikkei/i.test(q)) chaves.push('jp_tankan');
  if (/\bbce\b|\becb\b|euro|hicp/i.test(q)) chaves.push('eu_inflacao_bce');
  if (!chaves.length) chaves.push('us_cpi_yoy', 'us_pce_yoy', 'us_payroll', 'us_fed_rate', 'us_treasury_10y');
  return [...new Set(chaves)].filter((k) => Boolean(inds?.[k])).slice(0, 6);
}

/**
 * Monta a fatia de inteligência de mercado específica para cada especialista do Conselho da Áurea.
 * - Dow: retorna '' (pureza metodológica/educacional)
 * - Livermore: recebe APENAS EWZ opções (pressão NY) + Marcos Históricos de preço (zero fundamentos!)
 * - Schwartz / Dalio / Markowitz / Munger: recebem apenas os sinais da sua metodologia.
 */
export function montarFatiaMacroEspecialistaV1551(especialistaId, dossie10, macroGlobal, pergunta = '', pulso = null, marcos = null) {
  const id = String(especialistaId || '').trim().toLowerCase();
  if (id === 'dow') return '';
  if (id === 'livermore') {
    const L = [];
    const ewz = pulso?.ewz_opcoes;
    const dest = (Array.isArray(marcos?.itens) ? marcos.itens : []).filter((x) => x?.destaque).slice(0, 4);
    if (ewz && (ewz.iv30 != null || ewz.skew != null || ewz.rv != null)) {
      L.push(`• EWZ Opções (NY): IV30 ${ewz.iv30 ?? 'n/d'}% · RV ${ewz.rv ?? 'n/d'}% · Skew ${ewz.skew ?? 'n/d'}.`);
    }
    for (const m of dest) {
      L.push(`• Marco de preço (${m.n}): ${m.cur || ''}${m.preco} — ${m.rotulo} (P${m.percentil}).`);
    }
    return L.length ? `[INTEGRAÇÃO MERCADO · FATIA TÉCNICA/FLUXO LIVERMORE]\n${L.join('\n')}` : '';
  }

  if (!dossie10?.indicadores && !macroGlobal?.paises && !pulso && !marcos) return '';
  const ehMacro = RE_TEMA_MACRO.test(String(pergunta || ''));
  const especialistasMacro = ['schwartz', 'dalio', 'markowitz', 'munger'];
  if (!ehMacro && !especialistasMacro.includes(id)) return '';

  const inds = dossie10?.indicadores || {};
  const paises = macroGlobal?.paises || {};
  const chaves = selecionarChavesIndicadores(pergunta, inds);
  const L = [];

  if (id === 'schwartz') {
    L.push('[CENTRAL DE INTELIGÊNCIA ECONÔMICA · FATIA SCHWARTZ (10 ANOS + SURPRESA 90D + TERMÔMETROS)]');
    for (const k of chaves) L.push(fmtInd(inds[k]));
    for (const cod of ['840', '076', 'XM', '392']) {
      const ln = resumoPais(paises[cod]);
      if (ln) L.push(ln);
    }
    const sp = pulso?.surpresa_90d;
    if (sp && typeof sp === 'object') {
      const ps = Object.entries(sp).filter(([, o]) => o?.v != null).slice(0, 5);
      if (ps.length) L.push(`• Índice de Surpresa 90d: ${ps.map(([p, o]) => `${p} ${o.v > 0 ? '+' : ''}${o.v}σ (${o.n})`).join(' · ')}.`);
    }
    for (const d of (pulso?.ultimos_dados || []).slice(0, 3)) {
      L.push(`• Divulgação recente (${d.pais}): ${d.titulo} veio ${d.veio} vs. esperado ${d.esperado ?? 'n/d'}${d.z != null ? ` (${d.z}σ)` : ''}.`);
    }
    for (const t of (pulso?.termometros || []).slice(0, 3)) {
      L.push(`• Termômetro ${t.categoria || t.titulo}: ${t.valor} (P${t.percentil} · ${t.status}).`);
    }
    return L.filter(Boolean).join('\n');
  }

  if (id === 'dalio') {
    L.push('[CENTRAL DE INTELIGÊNCIA ECONÔMICA · FATIA DALIO (MÁQUINA DO TEMPO + CICLOS + VALUATION 20A)]');
    const c = { cortando: 0, subindo: 0, parado: 0 };
    let bce = false;
    for (const x of Object.values(paises)) {
      const fa = x?.ciclo?.fase;
      if (!fa || x?.juros?.antigo) continue;
      if (x?.juros?.serie === 'XM') { if (bce) continue; bce = true; }
      if (fa in c) c[fa]++;
    }
    if (c.cortando + c.subindo + c.parado > 0) {
      L.push(`• Ciclo global de bancos centrais (6m): ${c.cortando} cortando · ${c.subindo} subindo · ${c.parado} parados.`);
    }
    for (const k of ['selic', 'fed']) {
      if (pulso?.ciclos?.[k]) L.push(`• ${pulso.ciclos[k].nome}: ${pulso.ciclos[k].taxa} (${pulso.ciclos[k].status}).`);
    }
    for (const cod of ['840', '076', 'XM', '392', '156']) {
      const ln = resumoPais(paises[cod]);
      if (ln) L.push(ln);
    }
    for (const h of (pulso?.hoje_vs_passado || []).slice(0, 2)) {
      const dep = Object.values(h.depois_1m || {}).slice(0, 3).map((x) => `${x.n} ${x.s4 > 0 ? '+' : ''}${x.s4}%`).join(', ');
      L.push(`• Máquina do Tempo — semana parecida ${h.semana} (${h.sim_pct}% similar): 1 mês depois ${dep || 'n/d'}.`);
    }
    for (const v of (marcos?.valuation_contexto || []).slice(0, 2)) {
      L.push(`• Valuation relativo 20a — ${v.titulo}: P${v.percentil} (${v.vs_media_pct}% vs. média 20a).`);
    }
    if (inds.us_treasury_10y) L.push(fmtInd(inds.us_treasury_10y));
    return L.filter(Boolean).join('\n');
  }

  if (id === 'markowitz') {
    L.push('[CENTRAL DE INTELIGÊNCIA ECONÔMICA · FATIA MARKOWITZ (VOLATILIDADE, EWZ, Z-SCORE & RISCO CAMBIAL)]');
    if (inds.us_fed_rate) L.push(fmtInd(inds.us_fed_rate));
    if (inds.us_treasury_10y) L.push(fmtInd(inds.us_treasury_10y));
    for (const cod of ['840', '076', 'XM', '392']) {
      const g = paises[cod];
      if (g?.juros?.v != null) {
        L.push(`• ${g.n}: taxa livre de risco ${g.juros.v}% · juro real ${g.juroReal?.v ?? 'n/d'}% · ciclo ${g.ciclo?.fase || 'n/d'}.`);
      }
    }
    const ewz = pulso?.ewz_opcoes;
    if (ewz && (ewz.iv30 != null || ewz.rv != null)) {
      L.push(`• Volatilidade EWZ (NY): IV30 ${ewz.iv30 ?? 'n/d'}% · RV ${ewz.rv ?? 'n/d'}% · Skew ${ewz.skew ?? 'n/d'}.`);
    }
    for (const a of (pulso?.anomalias_extremas || []).slice(0, 4)) {
      L.push(`• Anomalia Z-Score (${a.nome}): ${a.z > 0 ? '+' : ''}${a.z}σ · P${a.percentil} · DD52s ${a.dd52}%.`);
    }
    return L.filter(Boolean).join('\n');
  }

  if (id === 'munger') {
    L.push('[CENTRAL DE INTELIGÊNCIA ECONÔMICA · FATIA MUNGER (SENTIMENTO EXTREMO, AMOSTRA & INVERSÃO)]');
    const s = pulso?.sentimento;
    if (s) {
      const ps = [['b3', 'B3'], ['eua', 'EUA'], ['cripto', 'Cripto']].filter(([k]) => s[k]?.valor != null)
        .map(([k, n]) => `${n} ${s[k].valor} (${s[k].rotulo || ''})`);
      if (ps.length) L.push(`• Medo & Ganância: ${ps.join(' · ')} (extremos são alerta de viés comportamental, não gatilho automático).`);
    }
    for (const k of chaves.slice(0, 4)) {
      const ind = inds[k];
      if (!ind) continue;
      const avisoAmostra = ind.n_obs < 24 ? ' (amostra histórica curta)' : '';
      const avisoSurp = ind.surpresas_hist?.n ? ` · surpresas n=${ind.surpresas_hist.n}` : ' · sem série oficial de consenso';
      L.push(`• ${ind.nome}: ${ind.n_obs} obs (${ind.desde} a ${ind.ate})${avisoAmostra}${avisoSurp} · fonte: ${ind.fonte}.`);
    }
    L.push('• Regra de inversão: separar correlação observada de causalidade comprovada; sinalizar defasagens de publicação.');
    return L.filter(Boolean).join('\n');
  }

  // Graham / Helmer (apenas referência macro curta para custo de capital quando a pergunta envolve macro)
  if (ehMacro && (id === 'graham' || id === 'helmer')) {
    L.push('[CENTRAL DE INTELIGÊNCIA ECONÔMICA · REFERÊNCIA DE CUSTO DE CAPITAL]');
    if (inds.us_treasury_10y) L.push(`• US10Y: ${inds.us_treasury_10y.ultimo}% (${inds.us_treasury_10y.data_ultimo}, percentil 10a: ${inds.us_treasury_10y.percentil_atual}%).`);
    if (inds.us_fed_rate) L.push(`• Fed Funds: ${inds.us_fed_rate.ultimo}% (${inds.us_fed_rate.data_ultimo}).`);
    if (paises['076']?.juros?.v != null) L.push(`• Brasil: Selic ${paises['076'].juros.v}% · IPCA 12m ${paises['076'].infl?.v ?? 'n/d'}%.`);
    return L.join('\n');
  }

  return '';
}
