/* v1407 — Áurea Intelligence | Investigação Inteligente de Investimentos
 * Evolução integrada do Conselho da Áurea (Research > Conselho + Chat da Áurea):
 *  - Capacidade Quantitativa sobre dados reais (CVM DFP 2016–2025 + SEC EDGAR 10-K + Screeners BR/EUA)
 *  - Filtros progressivos em linguagem natural (adicionar, remover, desfazer, restaurar etapa, ver eliminadas)
 *  - Dossiê de Investigação persistente por usuário (sobrevive fechar/reabrir o app, múltiplas investigações)
 *  - Matriz de Evidências (DADO CONFIRMADO | DADO ESTIMADO | DADO INCOMPLETO | DADO INDISPONÍVEL | INTERPRETAÇÃO DA IA)
 *  - Orquestração seletiva dos 8 especialistas existentes + contestação de Munger + fallback determinístico
 *  - Relatório comparativo separando Qualidade da Empresa, Qualidade Financeira, Preço, Crescimento e Atratividade
 * Zero reconstrução · Zero tabelas Supabase extras · 100% compatível com Desktop, iPhone e Node tests.
 */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioAureaInvestigacao = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';

  const VERSAO = 1407;
  const STORAGE_PREFIX = 'dt-aurea-investigacao-v1407:';
  const SCREENERS_BASE = 'https://diario-screeners-quant.lucianosilva43567.workers.dev';
  const RAW_GITHUB = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/';
  // v1435: linha bruta do Screener B3 por ticker, usada só para o preço justo da fonte única (v1429).
  const _scrBrutosBR = new Map();
  // v1435: dossiê sem uso há mais de 12 h não recebe filtros de uma pergunta nova.
  const DOSSIE_VALIDADE_MS = 12 * 3600 * 1000;

  /* v1652: preço = preço único do app (DiarioDados.px: o mesmo do gráfico, Ranking, Research e Carteira);
   * P/L, P/VP e DY refeitos por ele e cortados pelos mesmos limites das outras telas (DiarioDados.multiplos).
   * Sem o módulo central, ficam o preço e os múltiplos da coleta. */
  function precoUnico(ticker, mk, scr, pl, pvp, dy) {
    const base = num(scr?.preco ?? scr?.preco_referencia ?? scr?.price ?? scr?.c);
    const D = w.DiarioDados;
    if (!D || typeof D.px !== 'function') return { preco: base, pl, pvp, dy };
    let px = null;
    // A base inteira (centenas de ativos) não entra na fila de busca do preço único: só lê o que já tem.
    const P = w.DiarioPreco, Q = P?._quer, k = P?.chave ? P.chave(ticker, mk) : '', tinha = !!(k && Q && k in Q);
    try { px = num(D.px(ticker, mk, base)); } catch { px = null; }
    try { if (k && Q && !tinha) delete Q[k]; } catch {}
    if (!(px > 0)) return { preco: base, pl, pvp, dy };
    if (!(base > 0) || typeof D.multiplos !== 'function') return { preco: px, pl, pvp, dy };
    const m = D.multiplos({ preco_referencia: base, pl, pvp, dividend_yield: dy }, px);
    return m ? { preco: px, pl: m.pl, pvp: m.pvp, dy: m.dy } : { preco: px, pl, pvp, dy };
  }

  const STATUS_EVIDENCIA = Object.freeze({
    CONFIRMADO: 'DADO CONFIRMADO',
    ESTIMADO: 'DADO ESTIMADO',
    INCOMPLETO: 'DADO INCOMPLETO',
    INDISPONIVEL: 'DADO INDISPONÍVEL',
    IA: 'INTERPRETAÇÃO DA IA',
  });

  const ESPECIALISTAS_CONSELHO = w.DiarioConselhoCatalogo?.MAPA || Object.freeze({
    graham: { id: 'graham', nome: 'Graham', papel: 'Fundamentalista', mono: 'G' },
    munger: { id: 'munger', nome: 'Munger', papel: 'Crítico de teses', mono: 'M' },
    helmer: { id: 'helmer', nome: 'Helmer', papel: 'Estratégia · 7 Powers', mono: 'H' },
    schwartz: { id: 'schwartz', nome: 'Schwartz', papel: 'Macro e agenda', mono: 'S' },
    dalio: { id: 'dalio', nome: 'Dalio', papel: 'Ciclos e dívida', mono: 'Da' },
    livermore: { id: 'livermore', nome: 'Livermore', papel: 'Técnico e preço', mono: 'L' },
    markowitz: { id: 'markowitz', nome: 'Markowitz', papel: 'Carteira e risco', mono: 'Mk' },
    dow: { id: 'dow', nome: 'Dow', papel: 'Educação e método', mono: 'D' },
  });

  const esc = (s) =>
    String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const num = (v) => {
    if (v == null || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };
  const round = (v, d = 1) => (v == null || !Number.isFinite(v) ? null : Number(v.toFixed(d)));
  const fmtNum = (v, d = 1, suf = '') =>
    v == null || !Number.isFinite(Number(v)) ? '—' : `${Number(v).toFixed(d).replace('.', ',')}${suf}`;

  function getUid() {
    try {
      // v1539 (Onda 1): SESS é declarada com let no núcleo (não existe em window.SESS).
      const s = (typeof SESS !== 'undefined' && SESS) || w.SESS;
      if (s?.uid || s?.user?.id) return String(s.uid || s.user.id);
      if (typeof syncOwner === 'function') {
        const own = syncOwner();
        if (own) return String(own);
      }
      const tok = getToken();
      if (tok && tok.split('.').length === 3) {
        const p = JSON.parse(atob(tok.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
        if (p?.sub) return String(p.sub);
      }
      return 'local';
    } catch {
      return 'local';
    }
  }
  function getToken() {
    try {
      // v1426 (auditoria 360): SESS é declarada com let no núcleo, então não existe em window.SESS.
      // Lendo só w.SESS o token vinha sempre vazio e o debate do Conselho nunca chegava ao servidor.
      const s = (typeof SESS !== 'undefined' && SESS) || w.SESS;
      return String(s?.at || s?.access_token || '');
    } catch {
      return '';
    }
  }

  /* =========================================================================
   * 1. MOTOR QUANTITATIVO — NORMALIZAÇÃO DE DADOS REAIS (CVM + SEC + SCREENER)
   * ========================================================================= */

  function calcularCagr(inicial, final, anos) {
    if (!Number.isFinite(inicial) || !Number.isFinite(final) || !Number.isFinite(anos) || anos <= 0) return null;
    if (inicial <= 0 || final <= 0) return null;
    return round((Math.pow(final / inicial, 1 / anos) - 1) * 100, 1);
  }

  /**
   * Normaliza o universo real combinando CVM histórico (BR), SEC fundamentos (US)
   * e snapshots de Screeners BR/US quando disponíveis.
   */
  function normalizarUniversoQuant({ cvm = null, sec = null, screenerBR = [], screenerUS = [] } = {}) {
    const mapa = new Map();
    const cvmData = cvm?.gerado_em ? String(cvm.gerado_em).slice(0, 10) : 'n/d';
    const secData = sec?.gerado_em ? String(sec.gerado_em).slice(0, 10) : 'n/d';
    const cvmEx = Array.isArray(cvm?.exercicios) ? cvm.exercicios : [2016, 2025];

    const scrBrMap = new Map();
    for (const r of Array.isArray(screenerBR) ? screenerBR : []) {
      const tk = String(r?.ticker || r?.tk || r?.symbol || '').trim().toUpperCase();
      if (tk) scrBrMap.set(tk, r);
    }
    _scrBrutosBR.clear();
    for (const [k, v] of scrBrMap) _scrBrutosBR.set(k, v);
    const scrUsMap = new Map();
    for (const r of Array.isArray(screenerUS) ? screenerUS : []) {
      const tk = String(r?.ticker || r?.tk || r?.symbol || '').trim().toUpperCase();
      if (tk) scrUsMap.set(tk, r);
    }

    // 1) Brasil — CVM DFP (2016–2025) + enriquecimento Screener B3
    let totalBR = 0;
    const tickersCvm = cvm?.tickers && typeof cvm.tickers === 'object' ? cvm.tickers : {};
    const empresasCvm = cvm?.empresas && typeof cvm.empresas === 'object' ? cvm.empresas : {};

    for (const [tkRaw, cnpj] of Object.entries(tickersCvm)) {
      const ticker = String(tkRaw).trim().toUpperCase();
      const emp = empresasCvm[cnpj];
      if (!ticker || !emp || !emp.a) continue;
      totalBR++;

      const anosOrd = Object.keys(emp.a)
        .map((y) => Number(y))
        .filter((y) => Number.isFinite(y))
        .sort((a, b) => a - b);
      const ultimos6 = anosOrd.slice(-6);
      const ultAno = anosOrd[anosOrd.length - 1] || null;
      const penAno = anosOrd.length >= 2 ? anosOrd[anosOrd.length - 2] : null;
      const ult = ultAno ? emp.a[String(ultAno)] || {} : {};
      const pen = penAno ? emp.a[String(penAno)] || {} : {};

      // Lucro crescente nos últimos anos (contagem consecutiva e total de transições positivas nos últimos 5 anos)
      let transicoesLucro = 0;
      let lucroPositivoAnos = 0;
      let crescimentosLucro = 0;
      let consecLucro = 0;
      for (let i = 0; i < ultimos6.length; i++) {
        const cur = num(emp.a[String(ultimos6[i])]?.luc);
        if (cur != null && cur > 0) lucroPositivoAnos++;
        if (i > 0) {
          const prev = num(emp.a[String(ultimos6[i - 1])]?.luc);
          if (cur != null && prev != null) {
            transicoesLucro++;
            if (cur > prev && cur > 0) {
              crescimentosLucro++;
              consecLucro++;
            } else {
              consecLucro = 0;
            }
          }
        }
      }

      // Margem líquida atual e tendência (último vs 2 anos antes)
      const recUlt = num(ult.rec);
      const lucUlt = num(ult.luc);
      const plUlt = num(ult.pl);
      const divUlt = num(ult.div);
      const cxUlt = num(ult.cx);
      const dvdUlt = num(ult.dvd);

      const margemLiq = recUlt && recUlt > 0 && lucUlt != null ? round((lucUlt / recUlt) * 100, 1) : null;
      const anoBaseMargem = anosOrd.length >= 3 ? anosOrd[anosOrd.length - 3] : penAno;
      const baseM = anoBaseMargem ? emp.a[String(anoBaseMargem)] || {} : {};
      const margemAnt =
        num(baseM.rec) > 0 && num(baseM.luc) != null ? round((num(baseM.luc) / num(baseM.rec)) * 100, 1) : null;
      const tendenciaMargem =
        margemLiq != null && margemAnt != null
          ? margemLiq - margemAnt >= 0.8
            ? 'melhorando'
            : margemLiq - margemAnt <= -0.8
            ? 'caindo'
            : 'estavel'
          : null;

      const roe = plUlt && plUlt > 0 && lucUlt != null ? round((lucUlt / plUlt) * 100, 1) : null;
      const dividaLiq = divUlt != null && cxUlt != null ? divUlt - cxUlt : null;
      const dividaLiqPl = dividaLiq != null && plUlt && plUlt > 0 ? round(dividaLiq / plUlt, 2) : null;
      const caixaLiquido = dividaLiq != null ? dividaLiq <= 0 : null;

      // Tendência de dívida
      const divPen = num(pen.div);
      const cxPen = num(pen.cx);
      const divLiqPen = divPen != null && cxPen != null ? divPen - cxPen : null;
      const dividaCaindo = dividaLiq != null && divLiqPen != null ? dividaLiq < divLiqPen : null;

      // Crescimento de receita e lucro (CAGR 3a / 5a)
      const ano3 = anosOrd.length >= 4 ? anosOrd[anosOrd.length - 4] : null;
      const ano5 = anosOrd.length >= 6 ? anosOrd[anosOrd.length - 6] : null;
      const cagrReceita3a = ano3 ? calcularCagr(num(emp.a[String(ano3)]?.rec), recUlt, ultAno - ano3) : null;
      const cagrLucro5a = ano5 ? calcularCagr(num(emp.a[String(ano5)]?.luc), lucUlt, ultAno - ano5) : null;
      const crescReceitaYoy =
        recUlt != null && num(pen.rec) > 0 ? round(((recUlt - num(pen.rec)) / num(pen.rec)) * 100, 1) : null;

      // Dividendos nos últimos 5 anos
      const anosDvd5 = anosOrd.slice(-5).filter((y) => (num(emp.a[String(y)]?.dvd) || 0) > 0).length;
      const payoutEst = lucUlt && lucUlt > 0 && dvdUlt != null && dvdUlt >= 0 ? round((dvdUlt / lucUlt) * 100, 1) : null;

      // Enriquecimento opcional com Screener B3
      const scr = scrBrMap.get(ticker) || null;
      // v1652: preço único + múltiplos refeitos por ele (precoUnico).
      const pu = precoUnico(ticker, 'BR', scr, num(scr?.pl ?? scr?.pe ?? scr?.p_l), num(scr?.pvp ?? scr?.pb ?? scr?.p_vp), num(scr?.dy ?? scr?.dividendYield ?? scr?.dividend_yield));
      const plMult = pu.pl;
      const pvp = pu.pvp;
      const dy = pu.dy;
      const roic = num(scr?.roic);
      const margemOp = num(scr?.margemEbit ?? scr?.margem_ebit ?? scr?.operatingMargin);
      const preco = pu.preco;
      const divLiqEbitda = num(scr?.divLiqEbitda ?? scr?.div_liq_ebitda ?? scr?.dl_ebitda ?? scr?.netDebtToEbitda);
      const fcfPositivo = scr?.fcf != null ? num(scr.fcf) > 0 : null;

      mapa.set(`BR:${ticker}`, {
        chave: `BR:${ticker}`,
        ticker,
        nome: String(emp.n || scr?.nome || ticker).trim(),
        mercado: 'BR',
        bolsa: 'B3',
        moeda: 'BRL',
        setor: String(scr?.setor || emp.s || 'Não classificado').trim(),
        periodo: anosOrd.length ? `${anosOrd[0]}–${ultAno}` : `${cvmEx[0]}–${cvmEx[1]}`,
        anos_disponiveis: anosOrd.length,
        fonte_primaria: 'CVM DFP (dados-publicos/cvm-historico.json)',
        data_base: cvmData,
        enriquecido_screener: Boolean(scr),
        // Métricas quantitativas
        preco,
        pl: plMult,
        pvp,
        dy: dy != null ? round(dy, 2) : null,
        // v1539 (Ondas 3/4): TTM como padrão quando disponível; fallback DFP anual explicitamente rotulado.
        roe: num(scr?.roe) ?? roe,
        periodo_roe: num(scr?.roe) != null ? 'TTM (12m)' : (roe != null ? `DFP anual ${ultAno} (sem TTM disponível)` : null),
        roic,
        margem_liquida: num(scr?.margemLiquida ?? scr?.margem_liquida) ?? margemLiq,
        periodo_margem_liquida: num(scr?.margemLiquida ?? scr?.margem_liquida) != null ? 'TTM (12m)' : (margemLiq != null ? `DFP anual ${ultAno} (sem TTM disponível)` : null),
        margem_operacional: margemOp,
        margem_bruta: num(scr?.margem_bruta ?? scr?.grossMargin), // v1509: TradingView gross_margin_ttm
        tendencia_margem: tendenciaMargem,
        fcf_margin: num(scr?.fcfMargin ?? scr?.fcf_margin),
        fcf_positivo: fcfPositivo,
        crescimento_receita: cagrReceita3a != null ? cagrReceita3a : crescReceitaYoy,
        crescimento_receita_base: cagrReceita3a != null ? `média ao ano ${ano3}–${ultAno}` : crescReceitaYoy != null ? `${penAno}→${ultAno}` : null,
        crescimento_receita_yoy: crescReceitaYoy,
        cagr_lucro_5a: cagrLucro5a,
        anos_lucro_crescente: crescimentosLucro,
        anos_lucro_consecutivo: consecLucro,
        transicoes_lucro_avaliadas: transicoesLucro,
        anos_lucro_positivo: lucroPositivoAnos,
        divida_liq_pl: dividaLiqPl,
        divida_liq_ebitda: divLiqEbitda,
        caixa_liquido: caixaLiquido,
        divida_caindo: dividaCaindo,
        anos_dividendos_5a: anosDvd5,
        payout_estimado: payoutEst,
        total_shareholder_yield: dy != null ? round(dy, 2) : null,
        receita_ult: recUlt,
        lucro_ult: lucUlt,
      });
    }

    // 2) Estados Unidos — SEC EDGAR (10-K) + enriquecimento Screener US
    let totalUS = 0;
    const tickersSec = sec?.tickers && typeof sec.tickers === 'object' ? sec.tickers : {};
    for (const [tkRaw, item] of Object.entries(tickersSec)) {
      const ticker = String(tkRaw).trim().toUpperCase();
      if (!ticker || !item || typeof item !== 'object') continue;
      totalUS++;

      const scr = scrUsMap.get(ticker) || null;
      const serieRec = Array.isArray(item.serie_receita) ? item.serie_receita : [];
      const anosSec = serieRec
        .map((x) => Number(String(x?.fim || '').slice(0, 4)))
        .filter((y) => Number.isFinite(y))
        .sort((a, b) => a - b);

      // Quantos anos de receita crescente na série SEC
      let recCrescAnos = 0;
      const serieAsc = [...serieRec].sort((a, b) => String(a.fim || '').localeCompare(String(b.fim || '')));
      for (let i = 1; i < serieAsc.length; i++) {
        if (num(serieAsc[i]?.valor) > num(serieAsc[i - 1]?.valor)) recCrescAnos++;
      }

      const epsYoy = num(item.eps_growth_yoy);
      const revYoy = num(item.revenue_growth_yoy);
      const cagr3a = num(item.cagr_receita_3a);
      const fcfMargin = num(item.fcf_margin);
      const dySec = num(item.dividendos_pagos_yield);
      const tsy = num(item.total_shareholder_yield);
      const roe = num(scr?.roe);
      const roic = num(scr?.roic);
      // v1652: preço único + P/L e P/VP refeitos por ele (precoUnico).
      const pu = precoUnico(ticker, 'US', scr, num(scr?.pl ?? scr?.pe ?? scr?.forwardPE), num(scr?.pvp ?? scr?.pb), null);
      const plMult = pu.pl;
      const pvp = pu.pvp;
      const margemLiq = num(scr?.margemLiquida ?? scr?.margem_liquida ?? scr?.profitMargin);
      const margemOp = num(scr?.margemEbit ?? scr?.operatingMargin);
      const preco = pu.preco;
      const divLiqEbitda = num(scr?.divLiqEbitda ?? scr?.div_liq_ebitda ?? scr?.net_debt_ebitda ?? scr?.netDebtToEbitda);
      const divLiqPl = num(scr?.dividaPl ?? scr?.debtToEquity);

      // Estimativa honesta de consistência de lucro nos EUA:
      // SEC JSON compacto traz eps_growth_yoy e serie_receita (até 4-5 anos), sem série completa de lucro líquido 5a
      const anosLucroCrescUS = epsYoy != null && epsYoy > 0 ? (recCrescAnos >= 3 ? 3 : 1) : 0;

      mapa.set(`US:${ticker}`, {
        chave: `US:${ticker}`,
        ticker,
        nome: String(scr?.nome || scr?.name || scr?.company_name || ticker).trim(),
        mercado: 'US',
        bolsa: 'NYSE/Nasdaq',
        moeda: 'USD',
        setor: String(scr?.setor || scr?.sector || 'Não classificado').trim(),
        periodo: anosSec.length ? `${anosSec[0]}–${anosSec[anosSec.length - 1]}` : 'SEC 10-K recente',
        anos_disponiveis: anosSec.length || 1,
        fonte_primaria: 'SEC EDGAR 10-K (dados-publicos/sec-fundamentos.json)',
        data_base: secData,
        cik: item.cik || null,
        enriquecido_screener: Boolean(scr),
        // Métricas quantitativas
        preco,
        pl: plMult,
        pvp,
        dy: dySec != null ? round(dySec, 2) : num(scr?.dy ?? scr?.dividend_yield),
        roe,
        roic,
        margem_liquida: margemLiq,
        margem_operacional: margemOp,
        margem_bruta: num(scr?.margem_bruta ?? scr?.grossMargin), // v1509: TradingView gross_margin_ttm
        tendencia_margem: null, // SEC compacto não traz série histórica de margem líquida
        fcf_margin: fcfMargin != null ? round(fcfMargin, 1) : null,
        fcf_positivo: fcfMargin != null ? fcfMargin > 0 : null,
        crescimento_receita: cagr3a != null ? round(cagr3a, 1) : revYoy != null ? round(revYoy, 1) : null,
        crescimento_receita_base: cagr3a != null ? 'média ao ano, 3 anos' : revYoy != null ? 'último ano' : null,
        crescimento_receita_yoy: revYoy != null ? round(revYoy, 1) : null,
        cagr_lucro_5a: null, // Lacuna explícita na base compacta SEC
        eps_growth_yoy: epsYoy != null ? round(epsYoy, 1) : null,
        anos_lucro_crescente: anosLucroCrescUS,
        anos_lucro_consecutivo: epsYoy != null && epsYoy > 0 ? 1 : 0,
        transicoes_lucro_avaliadas: epsYoy != null ? 1 : 0,
        anos_lucro_positivo: epsYoy != null && epsYoy > 0 ? 1 : 0,
        anos_receita_crescente: recCrescAnos,
        divida_liq_pl: divLiqPl,
        divida_liq_ebitda: divLiqEbitda,
        caixa_liquido: divLiqPl != null ? divLiqPl <= 0 : null,
        divida_caindo: null,
        anos_dividendos_5a: dySec != null && dySec > 0 ? 1 : 0,
        payout_estimado: null,
        total_shareholder_yield: tsy != null ? round(tsy, 2) : null,
        buyback_yield: num(item.buyback_yield),
        sbc_pct: num(item.stock_based_compensation),
        market_cap_usd: num(item.market_cap_usd),
        receita_ult: serieAsc.length ? num(serieAsc[serieAsc.length - 1]?.valor) : null,
        lucro_ult: null,
      });
    }

    const empresas = [...mapa.values()];
    const cobertura = {
      mercados_suportados: ['BR', 'US'],
      total_empresas: empresas.length,
      total_br: totalBR,
      total_us: totalUS,
      periodo_br: `${cvmEx[0]}–${cvmEx[1]}`,
      data_br: cvmData,
      data_us: secData,
      screener_br_ativo: scrBrMap.size > 0,
      data_screener: (() => {
        let m = '';
        for (const r of [...scrBrMap.values(), ...scrUsMap.values()]) {
          const d = String(r?.preco_referencia_em || r?.updated_at || '').slice(0, 10);
          if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d > m) m = d;
        }
        return m || null;
      })(),
      screener_us_ativo: scrUsMap.size > 0,
      descricao: `Brasil (${totalBR} tickers B3 · CVM ${cvmEx[0]}–${cvmEx[1]}) e EUA (${totalUS} tickers SEC EDGAR 10-K)`,
      limitacao_cobertura:
        'A base fundamentalista do app cobre exclusivamente Brasil (CVM/B3) e EUA (SEC EDGAR/NYSE/Nasdaq). Outros mercados internacionais (Europa, Ásia, emergentes) não possuem base corporativa individual nesta versão.',
    };

    return { empresas, cobertura };
  }

  /* =========================================================================
   * 2. MATRIZ DE EVIDÊNCIAS (5 STATUS OBRIGATÓRIOS)
   * ========================================================================= */

  function construirMatrizEvidencias(emp) {
    if (!emp) return [];
    const moeda = emp.moeda || 'BRL';
    const fonte = emp.fonte_primaria || 'Base local';
    const data = emp.data_base || 'n/d';
    const periodo = emp.periodo || 'n/d';

    const row = (indicador, valor, unidade, status, metodologia, limitacoes = '', fonteCustom = fonte) => ({
      indicador,
      valor: valor == null ? 'Indisponível' : valor,
      periodo,
      moeda: unidade === '%' || unidade === 'x' || unidade === 'anos' ? '—' : moeda,
      unidade,
      fonte: fonteCustom,
      data,
      status,
      metodologia,
      limitacoes,
    });

    const linhas = [];

    // 1. Crescimento de lucros
    if (emp.mercado === 'BR') {
      const tem5 = emp.transicoes_lucro_avaliadas >= 4;
      linhas.push(
        row(
          'Crescimento recorrente de lucros',
          emp.transicoes_lucro_avaliadas > 0
            ? `${emp.anos_lucro_crescente}/${emp.transicoes_lucro_avaliadas} anos${emp.cagr_lucro_5a != null ? ` (CAGR 5a: ${fmtNum(emp.cagr_lucro_5a, 1, '%')})` : ''}`
            : null,
          'anos',
          emp.transicoes_lucro_avaliadas === 0
            ? STATUS_EVIDENCIA.INDISPONIVEL
            : tem5
            ? STATUS_EVIDENCIA.CONFIRMADO
            : STATUS_EVIDENCIA.INCOMPLETO,
          'Comparação anual de Lucro Líquido DFP CVM em até 5 transições recentes',
          tem5 ? '' : `Apenas ${emp.transicoes_lucro_avaliadas} transição(ões) anual(is) disponível(is) na CVM.`
        )
      );
    } else {
      linhas.push(
        row(
          'Crescimento de lucro (EPS YoY)',
          emp.eps_growth_yoy != null ? fmtNum(emp.eps_growth_yoy, 1, '%') : null,
          '%',
          emp.eps_growth_yoy != null ? STATUS_EVIDENCIA.INCOMPLETO : STATUS_EVIDENCIA.INDISPONIVEL,
          'Variação anual de EPS reportado no 10-K SEC EDGAR',
          'Base compacta SEC fornece EPS YoY; série completa de lucro líquido 5 anos requer consulta XBRL individual (/v1/sec-historico).'
        )
      );
    }

    // 2. Crescimento de receita
    linhas.push(
      row(
        'Crescimento da receita',
        emp.crescimento_receita != null ? fmtNum(emp.crescimento_receita, 1, '%') : null,
        '%',
        emp.crescimento_receita != null ? STATUS_EVIDENCIA.ESTIMADO : STATUS_EVIDENCIA.INDISPONIVEL,
        emp.mercado === 'BR' ? 'CAGR 3 anos (ou YoY) da receita líquida CVM' : 'CAGR 3 anos (ou YoY) da série de receita SEC 10-K',
        emp.crescimento_receita == null ? 'Série de receita insuficiente para cálculo.' : ''
      )
    );

    // 3. ROE
    linhas.push(
      row(
        'ROE',
        emp.roe != null ? fmtNum(emp.roe, 1, '%') : null,
        '%',
        emp.roe != null
          ? emp.mercado === 'BR'
            ? STATUS_EVIDENCIA.CONFIRMADO
            : STATUS_EVIDENCIA.CONFIRMADO
          : STATUS_EVIDENCIA.INDISPONIVEL,
        emp.mercado === 'BR' ? 'Lucro Líquido / Patrimônio Líquido (CVM último exercício)' : 'ROE reportado via Screener US',
        emp.roe == null ? 'ROE indisponível sem enriquecimento do Screener US ou PL positivo.' : '',
        emp.mercado === 'US' && emp.enriquecido_screener ? 'Screener US (Cloudflare Edge)' : fonte
      )
    );

    // 4. ROIC
    linhas.push(
      row(
        'ROIC',
        emp.roic != null ? fmtNum(emp.roic, 1, '%') : null,
        '%',
        emp.roic != null ? STATUS_EVIDENCIA.CONFIRMADO : STATUS_EVIDENCIA.INDISPONIVEL,
        'Retorno sobre capital investido via Screener Quant',
        emp.roic == null ? 'ROIC não consta na base histórica bruta; depende do snapshot Screener.' : '',
        emp.enriquecido_screener ? 'Screener Quant (Cloudflare Edge)' : fonte
      )
    );

    // 5. Margem líquida + tendência
    linhas.push(
      row(
        'Margem líquida',
        emp.margem_liquida != null
          ? `${fmtNum(emp.margem_liquida, 1, '%')}${emp.tendencia_margem ? ` (${emp.tendencia_margem})` : ''}`
          : null,
        '%',
        emp.margem_liquida != null ? STATUS_EVIDENCIA.CONFIRMADO : STATUS_EVIDENCIA.INDISPONIVEL,
        'Lucro Líquido / Receita Líquida + comparação com 2 exercícios anteriores',
        emp.margem_liquida == null ? 'Margem líquida não disponível na base atual.' : ''
      )
    );

    // 6. Fluxo de caixa livre (FCF)
    linhas.push(
      row(
        'Margem de Fluxo de Caixa Livre (FCF)',
        emp.fcf_margin != null ? fmtNum(emp.fcf_margin, 1, '%') : null,
        '%',
        emp.fcf_margin != null ? STATUS_EVIDENCIA.CONFIRMADO : STATUS_EVIDENCIA.INDISPONIVEL,
        'Fluxo de Caixa Livre / Receita (SEC 10-K ou Screener)',
        emp.fcf_margin == null ? 'CVM DFP consolidada no app não inclui DFC completo; depende do Screener.' : ''
      )
    );

    // 7. Endividamento
    const divVal =
      emp.divida_liq_pl != null
        ? `${fmtNum(emp.divida_liq_pl, 2, 'x')} PL${emp.caixa_liquido ? ' (Caixa Líquido)' : ''}`
        : emp.divida_liq_ebitda != null
        ? `${fmtNum(emp.divida_liq_ebitda, 2, 'x')} EBITDA`
        : null;
    linhas.push(
      row(
        'Endividamento (Dívida Líquida)',
        divVal,
        'x',
        divVal != null ? STATUS_EVIDENCIA.CONFIRMADO : STATUS_EVIDENCIA.INDISPONIVEL,
        '(Dívida Bruta - Caixa) / PL na CVM ou Dív. Líq./EBITDA no Screener',
        divVal == null ? 'Sem dado de dívida líquida consolidado nesta base.' : ''
      )
    );

    // 8. Valuation (P/L e P/VP)
    linhas.push(
      row(
        'Valuation (P/L · P/VP)',
        emp.pl != null || emp.pvp != null ? `P/L ${fmtNum(emp.pl, 1, 'x')} · P/VP ${fmtNum(emp.pvp, 2, 'x')}` : null,
        'x',
        emp.pl != null || emp.pvp != null ? STATUS_EVIDENCIA.CONFIRMADO : STATUS_EVIDENCIA.INDISPONIVEL,
        'Múltiplos de mercado do snapshot Screener BR/US',
        emp.pl == null && emp.pvp == null ? 'Preço de tela/múltiplos requerem snapshot do Screener carregado.' : '',
        'Screener Quant (Cloudflare Edge)'
      )
    );

    // 9. Dividendos / Retorno ao acionista
    const divRet =
      emp.mercado === 'BR'
        ? emp.anos_dividendos_5a > 0
          ? `${emp.anos_dividendos_5a}/5 anos CVM${emp.dy != null ? ` · DY ${fmtNum(emp.dy, 1, '%')}` : ''}`
          : emp.dy != null
          ? `DY ${fmtNum(emp.dy, 1, '%')}`
          : null
        : emp.total_shareholder_yield != null
        ? `TSY ${fmtNum(emp.total_shareholder_yield, 1, '%')}${emp.dy != null ? ` (DY ${fmtNum(emp.dy, 1, '%')})` : ''}`
        : null;
    linhas.push(
      row(
        emp.mercado === 'BR' ? 'Histórico de dividendos' : 'Retorno ao acionista (DY + Recompras)',
        divRet,
        '%',
        divRet != null ? STATUS_EVIDENCIA.CONFIRMADO : STATUS_EVIDENCIA.INDISPONIVEL,
        emp.mercado === 'BR' ? 'Dividendos pagos CVM nos últimos 5 exercícios + DY Screener' : 'Total Shareholder Yield (Dividendos + Recompras) SEC 10-K',
        divRet == null ? 'Sem registro de proventos na base atual.' : ''
      )
    );

    return linhas;
  }

  /* =========================================================================
   * 3. PARSER DE LINGUAGEM NATURAL E FILTROS PROGRESSIVOS
   * ========================================================================= */

  const SETORES_MAP = [
    { re: /tecnolog|software|ti\b|tech|semicondutor|ia\b|cloud/i, key: 'tecnologia', label: 'Setor: Tecnologia', match: /tech|tecnolog|software|semicond|comput|inform|internet|electronic/i },
    { re: /banco|financ|segurad|cr[eé]dito/i, key: 'financeiro', label: 'Setor: Financeiro / Bancos', match: /banc|financ|segur|bank|insur|capital|asset|intermed/i },
    { re: /energia|el[eé]tric|utilit|saneamento|petr[oó]leo|oil/i, key: 'energia', label: 'Setor: Energia / Utilities', match: /energ|eletr|utilit|saneam|petr|oil|gas|power/i },
    { re: /sa[uú]de|farmac|hospital|health|biotech/i, key: 'saude', label: 'Setor: Saúde', match: /sa[uú]d|health|pharma|medic|hospit|bio|diagnost/i },
    { re: /ind[uú]stri|m[aá]quin|equipam|bens de capital/i, key: 'industria', label: 'Setor: Indústria', match: /ind[uú]str|m[aá]q|equip|aerosp|manufact|capital|ve[ií]c|metal/i },
    { re: /varej|consumo|aliment|bebid|retail/i, key: 'consumo', label: 'Setor: Consumo / Varejo', match: /varej|consum|aliment|bebid|retail|food|beverag|com[eé]rc/i },
    { re: /minera[cç]|siderurg|commodit|papel|celulose|agro/i, key: 'materiais', label: 'Setor: Materiais / Commodities', match: /miner|sider|papel|celul|agro|material|chem|qu[ií]m|steel/i },
  ];

  /**
   * Interpreta uma mensagem natural do usuário em ações/filtros estruturados.
   * Preserva filtros anteriores, permitindo adicionar, substituir, remover ou desfazer.
   */
  const RE_MAIS_CRESCEM =
    /(?:mais\s+cresceram|mais\s+crescem|mais\s+cresceu|mais\s+(?:vem|v[eê]m|t[eê]m|est[aã]o)\s+crescendo|mais\s+crescendo|crescendo\s+mais|cresce(?:u|ram|m)?\s+mais|maior(?:es)?\s+crescimentos?|crescimento\s+(?:forte|acelerado|alto|expressivo)|(?:empresas?|a[cç][oõ]es|companhias?)\s+que\s+(?:mais\s+)?(?:vem\s+|v[eê]m\s+|est[aã]o\s+)?cresc\w*)/i;

  function interpretarComandoInvestigacao(texto) {
    const q = String(texto || '').trim();
    const low = q.toLowerCase();

    // Comandos de controle direto
    if (/^(desfazer|voltar|volte|undo|etapa anterior)\b/i.test(low) || /desfaz(er)?\s+(o\s+)?[uú]ltimo\s+filtro/i.test(low)) {
      return { acao: 'desfazer', filtros: [], remover: [], texto: q };
    }
    if (/^(nova\s+investiga[cç][aã]o|come[cç]ar\s+do\s+zero|resetar|limpar\s+tudo)/i.test(low)) {
      return { acao: 'nova', filtros: [], remover: [], texto: q };
    }
    if (/(ver|mostrar|quais)\s+(as\s+)?(empresas\s+)?eliminad/i.test(low)) {
      return { acao: 'ver_eliminadas', filtros: [], remover: [], texto: q };
    }
    if (/(debate|conselho|especialistas|munger|graham).*(finalist|empresas|compar|avali)/i.test(low) || /^debater\b/i.test(low)) {
      return { acao: 'debater', filtros: [], remover: [], texto: q };
    }

    // Remoção de filtro específico ("remover filtro de dívida", "tirar filtro EUA")
    const remover = [];
    if (/\b(remov|tir|retir|exclu|desativ)\w*\s+(o\s+)?filtro/i.test(low) || /\bsem\s+o\s+filtro\b/i.test(low)) {
      if (/mercado|brasil|eua|american/i.test(low)) remover.push('mercado');
      if (/lucro|crescimento/i.test(low)) remover.push('lucro_crescente');
      if (/receita/i.test(low)) remover.push('receita_crescente');
      if (/roe\b/i.test(low)) remover.push('roe_min');
      if (/roic\b/i.test(low)) remover.push('roic_min');
      if (/margem|margens/i.test(low)) remover.push('margem_melhorando', 'margem_min');
      if (/d[ií]vid|alavanc|endivid/i.test(low)) remover.push('divida_baixa');
      if (/caixa|fcf/i.test(low)) remover.push('fcf_positivo');
      if (/dividendo|dy\b/i.test(low)) remover.push('dividendos');
      if (/pre[cç]o\s+justo|valor\s+justo/i.test(low)) remover.push('preco_justo');
      else if (/p\/l|pre[cç]o|barat|valuation/i.test(low)) remover.push('pl_max');
      if (/ordem|ordena/i.test(low)) remover.push('ordem');
      if (/setor|tecnolog|banco|energia|sa[uú]de|ind[uú]str|varej/i.test(low)) remover.push('setor');
      if (/ticker|ativo|empresa|lista/i.test(low)) remover.push('tickers');
      if (remover.length) return { acao: 'remover_filtro', filtros: [], remover, texto: q };
    }

    const filtros = [];

    // 0) v1520: Seleção direta de tickers (ex.: "PETR4, VALE3, ITUB4", "analisar WEGE3 e AAPL", "MSFT NVDA")
    const TICKER_STOP = new Set([
      'ROE', 'ROIC', 'DY', 'PL', 'PVP', 'FCF', 'EPS', 'EUA', 'USA', 'CVM', 'SEC', 'B3', 'TOP',
      'USD', 'BRL', 'ETF', 'ETFS', 'FII', 'FIIS', 'PDF', 'IA', 'MM', 'RSI', 'OBV', 'MACD', 'DDM',
      'VCP', 'COM', 'SEM', 'POR', 'QUE', 'MAS', 'DOS', 'DAS', 'NOS', 'NAS', 'PARA', 'MAIS', 'MENOS',
      'ACIMA', 'ABAIXO', 'MAIOR', 'MENOR', 'ALTO', 'BAIXO', 'BOM', 'BOAS', 'FORTES', 'BARATA',
      'BARATAS', 'LUCRO', 'CAIXA', 'DIVIDA', 'MARGEM', 'SETOR', 'BANCO', 'BANCOS', 'BRASIL', 'PRECO',
      'JUSTO', 'VALOR', 'MELHOR', 'APENAS', 'SOMENTE', 'DUELO', 'ENTRE', 'SOBRE', 'QUAIS', 'TODAS',
      'NYSE', 'NASDAQ', 'IBOV', 'EBITDA', 'EV', 'CAGR', 'YOY', 'LTM', 'ALL', 'AND', 'THE', 'FOR',
    ]);
    const tksDetectados = [];
    const seenTk = new Set();
    // 0a) Tickers B3 inequívocos (4 letras + dígito 3/4/5/6/11/34/35/39) em qualquer caixa
    const reB3 = /\b([A-Za-z]{4}(?:3|4|5|6|11|34|35|39))\b/g;
    let mb3;
    while ((mb3 = reB3.exec(q)) !== null) {
      const tk = mb3[1].toUpperCase();
      if (!seenTk.has(tk)) { seenTk.add(tk); tksDetectados.push(tk); }
    }
    // 0b) Tickers EUA ou lista curta explícita em MAIÚSCULAS (ou quando o texto é essencialmente uma lista de símbolos)
    const listaCurta = /^[A-Za-z0-9.,;\s/\-&]+$/.test(q) && q.split(/[\s,;\/&]+/).filter(Boolean).length <= 12;
    const pedeTickers = /\b(ticker|tickers|compar|duelo|analis|investig|avali|apenas|somente|so\b|só\b)/i.test(low);
    if (listaCurta || pedeTickers || tksDetectados.length > 0) {
      const tokens = q.split(/[\s,;|&/]+/).map((x) => x.replace(/[^A-Za-z0-9.-]/g, '')).filter(Boolean);
      for (const raw of tokens) {
        const up = raw.toUpperCase();
        if (seenTk.has(up) || TICKER_STOP.has(up)) continue;
        // Só aceita ticker EUA (2-5 letras) se veio em MAIÚSCULAS ou se a frase inteira é uma lista pura de tickers
        const ehMaiusculo = raw === up;
        if (/^[A-Z]{2,5}(?:[.-][A-Z])?$/.test(up) && (ehMaiusculo || (listaCurta && !/[áéíóúâêôãõç]/i.test(q) && tokens.every((t) => /^[A-Za-z]{2,5}(?:\d{1,2}|[.-][A-Za-z])?$/.test(t) || /^(e|vs|x)$/i.test(t))))) {
          if (!/^(E|VS|OU|DE|DA|DO|EM|NO|NA|OS|AS|UM|UMA)$/.test(up)) {
            seenTk.add(up);
            tksDetectados.push(up);
          }
        }
      }
    }
    if (tksDetectados.length) {
      filtros.push({
        id: 'tickers',
        campo: 'ticker',
        valor: tksDetectados.slice(0, 20),
        label: `Ativos selecionados: ${tksDetectados.slice(0, 8).join(', ')}${tksDetectados.length > 8 ? ` (+${tksDetectados.length - 8})` : ''}`,
      });
    }

    // 1) Mercado
    const querBR = /\b(brasil|brasileir\w*|b3|ibov)\b/i.test(low);
    const querUS = /\b(eua|estados unidos|american\w*|usa|nyse|nasdaq)\b/i.test(low);
    if (querBR && querUS) {
      filtros.push({ id: 'mercado', campo: 'mercado', valor: ['BR', 'US'], label: 'Mercados: Brasil + EUA' });
    } else if (querBR && !querUS) {
      filtros.push({ id: 'mercado', campo: 'mercado', valor: ['BR'], label: 'Mercado: Brasil (B3/CVM)' });
    } else if (querUS && !querBR) {
      filtros.push({ id: 'mercado', campo: 'mercado', valor: ['US'], label: 'Mercado: EUA (SEC/NYSE/Nasdaq)' });
    }

    // 2) Crescimento recorrente de lucros
    if (/crescimento\s+(recorrente|consistente|cont[ií]nuo|sustent[aá]vel)|crescimento\s+(recorrente|consistente|cont[ií]nuo)?\s*(dos?\s+)?lucro|lucros?\s+(crescent|crescendo|recorrent)|lucro\s+nos\s+[uú]ltimos\s+(\d+|cinco)\s+anos/i.test(low)) {
      const mAnos = low.match(/(\d+)\s+anos/);
      const anosMin = mAnos ? Math.min(5, Math.max(2, Number(mAnos[1]))) : 3;
      filtros.push({
        id: 'lucro_crescente',
        campo: 'anos_lucro_crescente',
        valor: anosMin,
        label: `Lucro crescente recorrente (≥${anosMin} anos BR · EPS+ US)`,
      });
    }

    // 3) Crescimento da receita
    const mRec = low.match(/receita[^0-9]{0,20}(?:acima|maior|>|>=)\s*(\d+(?:[.,]\d+)?)/i);
    if (mRec) {
      const v = Number(mRec[1].replace(',', '.'));
      filtros.push({ id: 'receita_crescente', campo: 'crescimento_receita', valor: v, label: `Crescimento de receita ≥ ${v}%` });
    } else if (/crescimento\s+(da\s+)?receita|receita\s+crescen/i.test(low)) {
      filtros.push({ id: 'receita_crescente', campo: 'crescimento_receita', valor: 5, label: 'Receita em crescimento (≥ 5% a.a.)' });
    } else if (RE_MAIS_CRESCEM.test(low)) {
      filtros.push({ id: 'receita_crescente', campo: 'crescimento_receita', valor: 10, label: 'Maior crescimento de receita (≥ 10% a.a.)' });
    }
    // v1435: "as que mais cresceram" pede ranking por crescimento, não só um corte.
    if (RE_MAIS_CRESCEM.test(low) || /\b(ordene|ordenar|ordenad\w*|classifiqu\w*|ranking)\b[^.]{0,30}crescim/i.test(low)) {
      const porLucro = /lucro/i.test(low) && !/receita|faturamento|vendas/i.test(low);
      filtros.push(
        porLucro
          ? { id: 'ordem', campo: 'cagr_lucro_5a', valor: 'desc', label: 'Ordem: lucro que mais cresceu (média ao ano em 5 anos)' }
          : { id: 'ordem', campo: 'crescimento_receita', valor: 'desc', label: 'Ordem: receita que mais cresceu' },
      );
    }

    // 4) ROE
    const mRoe = low.match(/\broe\b[^0-9]{0,18}(?:acima|maior|>|>=|de)?\s*(\d+(?:[.,]\d+)?)/i);
    if (mRoe) {
      const v = Number(mRoe[1].replace(',', '.'));
      filtros.push({ id: 'roe_min', campo: 'roe', valor: v, label: `ROE ≥ ${v}%` });
    } else if (/\broe\s+(alto|elevado|forte|bom)\b/i.test(low)) {
      filtros.push({ id: 'roe_min', campo: 'roe', valor: 15, label: 'ROE alto (≥ 15%)' });
    }

    // 5) ROIC
    const mRoic = low.match(/\broic\b[^0-9]{0,18}(?:acima|maior|>|>=|de)?\s*(\d+(?:[.,]\d+)?)/i);
    if (mRoic) {
      const v = Number(mRoic[1].replace(',', '.'));
      filtros.push({ id: 'roic_min', campo: 'roic', valor: v, label: `ROIC ≥ ${v}%` });
    } else if (/\broic\s+(alto|elevado|forte)\b/i.test(low)) {
      filtros.push({ id: 'roic_min', campo: 'roic', valor: 12, label: 'ROIC alto (≥ 12%)' });
    }

    // 6) Margens melhorando / margem mínima
    const mMarg = low.match(/margem\s+(?:l[ií]quida|operacional)?[^0-9]{0,16}(?:acima|maior|>|>=|de)\s*(\d+(?:[.,]\d+)?)/i);
    if (mMarg) {
      const v = Number(mMarg[1].replace(',', '.'));
      filtros.push({ id: 'margem_min', campo: 'margem_liquida', valor: v, label: `Margem líquida ≥ ${v}%` });
    } else if (/margens?\s+(melhorando|em\s+expans[aã]o|crescent|subindo)/i.test(low)) {
      filtros.push({ id: 'margem_melhorando', campo: 'tendencia_margem', valor: 'melhorando', label: 'Margens melhorando' });
    } else if (/margens?\s+(altas?|fortes?|elevadas?|boas?)/i.test(low)) {
      filtros.push({ id: 'margem_min', campo: 'margem_liquida', valor: 12, label: 'Margem líquida alta (≥ 12%)' });
    }

    // 7) Dívida baixa / caixa líquido / endividamento controlado
    if (/caixa\s+l[ií]quido|sem\s+d[ií]vida/i.test(low)) {
      filtros.push({ id: 'divida_baixa', campo: 'caixa_liquido', valor: true, label: 'Caixa líquido (Dív. Líq. ≤ 0)' });
    } else if (/(baixa\s+d[ií]vida|d[ií]vida\s+(baixa|controlada|menor|pequena|caindo)|pouca\s+d[ií]vida|baixo\s+endividamento|endividamento\s+(baixo|controlado))/i.test(low)) {
      filtros.push({ id: 'divida_baixa', campo: 'divida_liq_pl', valor: 0.6, label: 'Baixa dívida (Dív. Líq./PL ≤ 0,6x)' });
    }

    // 8) Fluxo de caixa livre (FCF)
    if (/(fluxo\s+de\s+caixa\s+livre|fcf\s+positivo|gera[cç][aã]o\s+de\s+caixa)/i.test(low)) {
      filtros.push({ id: 'fcf_positivo', campo: 'fcf_positivo', valor: true, label: 'Fluxo de Caixa Livre (FCF) positivo' });
    }

    // 9) Dividendos
    const mDy = low.match(/\b(?:dy|dividend\s*yield|dividendos)\b[^0-9]{0,16}(?:acima|maior|>|>=|de)\s*(\d+(?:[.,]\d+)?)/i);
    if (mDy) {
      const v = Number(mDy[1].replace(',', '.'));
      filtros.push({ id: 'dividendos', campo: 'dy', valor: v, label: `Dividend Yield ≥ ${v}%` });
    } else if (/(pagam?\s+dividendos|dividendos\s+(consistentes|recorrentes|bons)|hist[oó]rico\s+de\s+dividendos)/i.test(low)) {
      filtros.push({ id: 'dividendos', campo: 'anos_dividendos_5a', valor: 3, label: 'Histórico consistente de dividendos' });
    }

    // 10a) v1435: preço abaixo do preço justo (fonte única dos Rankings, v1429)
    const querJusto = /(abaixo|aqu[eé]m|menor|descont\w*|margem\s+de\s+seguran[cç]a)[^.]{0,30}(pre[cç]o|valor)\s+justo|(pre[cç]o|valor)\s+justo|margem\s+de\s+seguran[cç]a|subavaliad\w*|subvalorizad\w*/i.test(low);
    if (querJusto) {
      const mMs = low.match(/margem\s+de\s+seguran[cç]a[^0-9]{0,16}(\d+(?:[.,]\d+)?)\s*%/i) || low.match(/(\d+(?:[.,]\d+)?)\s*%\s*(?:abaixo|de\s+desconto)/i);
      const ms = mMs ? Math.min(80, Math.max(0, Number(mMs[1].replace(',', '.')))) : 0;
      filtros.push({
        id: 'preco_justo',
        campo: 'margem_justo',
        valor: ms,
        label: ms > 0 ? `Preço pelo menos ${ms}% abaixo do justo (só B3)` : 'Preço abaixo do preço justo (só B3)',
      });
    }

    // 10) Valuation / P/L
    const mPl = low.match(/\bp\/l\b[^0-9]{0,16}(?:abaixo|menor|<|<=|at[eé])\s*(\d+(?:[.,]\d+)?)/i);
    if (mPl) {
      const v = Number(mPl[1].replace(',', '.'));
      filtros.push({ id: 'pl_max', campo: 'pl', valor: v, label: `P/L ≤ ${v}x` });
    } else if (!querJusto && /(barat[ao]s?|descontad[ao]s?|m[uú]ltiplo\s+baixo|valuation\s+atrativo)/i.test(low)) {
      filtros.push({ id: 'pl_max', campo: 'pl', valor: 15, label: 'Valuation contido (P/L ≤ 15x)' });
    }

    // 11) Setor
    for (const s of SETORES_MAP) {
      if (s.re.test(low)) {
        filtros.push({ id: 'setor', campo: 'setor', valor: s.key, regex: s.match.source, label: s.label });
        break;
      }
    }

    // 12) Top N / limitar finalistas
    const mTop = low.match(/\b(?:top|melhores|apenas|reduz\w*\s+para|compar\w*\s+as?)\s+(\d+)\b/i);
    if (mTop) {
      const n = Math.min(20, Math.max(2, Number(mTop[1])));
      filtros.push({ id: 'top_n', campo: 'top_n', valor: n, label: `Só as ${n} primeiras da lista` });
    }

    return {
      acao: filtros.length ? 'filtrar' : 'consultar',
      filtros,
      remover: [],
      texto: q,
    };
  }

  /**
   * v1435: preço justo da mesma fonte dos Rankings e dos PDFs (v1429).
   * Prioridade: número já calculado nos Rankings; senão DiarioScreenersInteligencia.precoJustoAcao
   * sobre a linha do Screener B3. Guarda o resultado na própria empresa para a resposta do chat.
   */
  function precoJustoEmpresa(emp) {
    if (!emp || emp.mercado !== 'BR') return null;
    if (emp._pj_calculado) return emp.preco_justo != null ? { justo: emp.preco_justo, preco: emp.preco, margem: emp.margem_justo, desconto: emp.desconto_justo, metodo: emp.metodo_justo } : null;
    let res = null;
    try {
      const rk = w.DiarioAnalisesPlus?.precoJustoAtivo?.(emp.ticker);
      const justoRk = num(rk?.justo);
      const precoRk = num(rk?.preco) ?? emp.preco;
      if (justoRk > 0 && precoRk > 0) res = { justo: justoRk, preco: precoRk, metodo: rk?.metodo || 'Rankings' };
    } catch {}
    if (!res) {
      try {
        const SI = w.DiarioScreenersInteligencia;
        const row = _scrBrutosBR.get(emp.ticker);
        if (SI?.precoJustoAcao && row) {
          const pj = SI.precoJustoAcao(row, w.DiarioMacroFiscal || {});
          // v1652: preço único (o preço da coleta só sem cotação).
          const preco = (w.DiarioDados?.px ? num(w.DiarioDados.px(emp.ticker, 'BR', num(row.preco_referencia ?? row.preco))) : num(row.preco_referencia ?? row.preco)) ?? emp.preco;
          if (num(pj?.justo) > 0 && preco > 0) res = { justo: num(pj.justo), preco, metodo: pj.metodo || 'preço justo do app' };
        }
      } catch {}
    }
    emp._pj_calculado = true;
    if (!res) return null;
    res.margem = round(((res.justo - res.preco) / res.justo) * 100, 1);
    res.upside = round((res.justo / res.preco - 1) * 100, 1);
    res.desconto = res.margem;
    emp.preco_justo = round(res.justo, 2);
    emp.margem_justo = res.margem;
    emp.upside_justo = res.upside;
    emp.desconto_justo = res.desconto;
    emp.metodo_justo = res.metodo;
    if (emp.preco == null) emp.preco = round(res.preco, 2);
    return res;
  }

  /** Avalia um único filtro em uma empresa, retornando { passou, motivo, dadoAusente }. */
  function avaliarFiltroEmpresa(emp, filtro) {
    const id = filtro.id;
    const val = filtro.valor;

    if (id === 'tickers') {
      const lista = (Array.isArray(val) ? val : [val]).map((x) => String(x || '').trim().toUpperCase());
      const tk = String(emp.ticker || '').trim().toUpperCase();
      if (lista.includes(tk)) return { passou: true };
      return { passou: false, motivo: `Ativo ${tk} fora da lista solicitada (${lista.slice(0, 6).join(', ')})`, dadoAusente: false };
    }

    if (id === 'mercado') {
      const lista = Array.isArray(val) ? val : [val];
      if (lista.includes(emp.mercado)) return { passou: true };
      return { passou: false, motivo: `Mercado ${emp.mercado} fora do escopo (${lista.join(' + ')})`, dadoAusente: false };
    }

    if (id === 'lucro_crescente') {
      if (emp.mercado === 'BR') {
        if (!emp.transicoes_lucro_avaliadas) {
          return { passou: false, motivo: 'DADO INDISPONÍVEL: sem série anual de lucro líquido na CVM', dadoAusente: true };
        }
        const alvo = Math.min(Number(val) || 3, emp.transicoes_lucro_avaliadas);
        if (emp.anos_lucro_crescente >= alvo && (emp.lucro_ult == null || emp.lucro_ult > 0)) {
          return { passou: true };
        }
        return {
          passou: false,
          motivo: `Lucro cresceu em ${emp.anos_lucro_crescente}/${emp.transicoes_lucro_avaliadas} transições (mínimo ${alvo})`,
          dadoAusente: false,
        };
      }
      // EUA (SEC EDGAR compacto)
      if (emp.eps_growth_yoy == null) {
        return { passou: false, motivo: 'DADO INDISPONÍVEL: EPS YoY ausente na base SEC', dadoAusente: true };
      }
      if (emp.eps_growth_yoy > 0 && (emp.crescimento_receita == null || emp.crescimento_receita > 0)) {
        return { passou: true };
      }
      return {
        passou: false,
        motivo: `EPS YoY ${fmtNum(emp.eps_growth_yoy, 1, '%')} / Receita ${fmtNum(emp.crescimento_receita, 1, '%')} sem crescimento positivo`,
        dadoAusente: false,
      };
    }

    if (id === 'receita_crescente') {
      if (emp.crescimento_receita == null) {
        return { passou: false, motivo: 'DADO INDISPONÍVEL: crescimento de receita não informado', dadoAusente: true };
      }
      if (emp.crescimento_receita >= Number(val)) return { passou: true };
      return {
        passou: false,
        motivo: `Crescimento de receita ${fmtNum(emp.crescimento_receita, 1, '%')} abaixo do mínimo (${val}%)`,
        dadoAusente: false,
      };
    }

    if (id === 'roe_min') {
      if (emp.roe == null) {
        return { passou: false, motivo: 'DADO INDISPONÍVEL: ROE ausente nesta base', dadoAusente: true };
      }
      if (emp.roe >= Number(val)) return { passou: true };
      return { passou: false, motivo: `ROE ${fmtNum(emp.roe, 1, '%')} abaixo de ${val}%`, dadoAusente: false };
    }

    if (id === 'roic_min') {
      if (emp.roic == null) {
        return { passou: false, motivo: 'DADO INDISPONÍVEL: ROIC não disponível sem Screener', dadoAusente: true };
      }
      if (emp.roic >= Number(val)) return { passou: true };
      return { passou: false, motivo: `ROIC ${fmtNum(emp.roic, 1, '%')} abaixo de ${val}%`, dadoAusente: false };
    }

    if (id === 'margem_min') {
      if (emp.margem_liquida == null) {
        return { passou: false, motivo: 'DADO INDISPONÍVEL: margem líquida não informada', dadoAusente: true };
      }
      if (emp.margem_liquida >= Number(val)) return { passou: true };
      return { passou: false, motivo: `Margem líquida ${fmtNum(emp.margem_liquida, 1, '%')} abaixo de ${val}%`, dadoAusente: false };
    }

    if (id === 'margem_melhorando') {
      if (emp.tendencia_margem == null) {
        return { passou: false, motivo: 'DADO INCOMPLETO: série histórica de margem ausente para confirmar expansão', dadoAusente: true };
      }
      if (emp.tendencia_margem === 'melhorando') return { passou: true };
      return { passou: false, motivo: `Tendência de margem "${emp.tendencia_margem}" (exigido: melhorando)`, dadoAusente: false };
    }

    if (id === 'divida_baixa') {
      if (filtro.campo === 'caixa_liquido') {
        if (emp.caixa_liquido == null) return { passou: false, motivo: 'DADO INDISPONÍVEL: caixa/dívida ausentes', dadoAusente: true };
        return emp.caixa_liquido ? { passou: true } : { passou: false, motivo: `Dívida líquida positiva (${fmtNum(emp.divida_liq_pl, 2, 'x')} PL)`, dadoAusente: false };
      }
      if (emp.divida_liq_pl != null) {
        if (emp.divida_liq_pl <= Number(val)) return { passou: true };
        return { passou: false, motivo: `Dívida Líq./PL ${fmtNum(emp.divida_liq_pl, 2, 'x')} acima de ${val}x`, dadoAusente: false };
      }
      if (emp.divida_liq_ebitda != null) {
        if (emp.divida_liq_ebitda <= 1.5) return { passou: true };
        return { passou: false, motivo: `Dívida Líq./EBITDA ${fmtNum(emp.divida_liq_ebitda, 2, 'x')} acima de 1,5x`, dadoAusente: false };
      }
      return { passou: false, motivo: 'DADO INDISPONÍVEL: endividamento líquido ausente nesta base', dadoAusente: true };
    }

    if (id === 'fcf_positivo') {
      if (emp.fcf_positivo == null) {
        return { passou: false, motivo: 'DADO INDISPONÍVEL: fluxo de caixa livre (FCF) ausente na base', dadoAusente: true };
      }
      if (emp.fcf_positivo) return { passou: true };
      return { passou: false, motivo: `Margem FCF negativa (${fmtNum(emp.fcf_margin, 1, '%')})`, dadoAusente: false };
    }

    if (id === 'dividendos') {
      if (filtro.campo === 'dy') {
        if (emp.dy == null) return { passou: false, motivo: 'DADO INDISPONÍVEL: Dividend Yield não informado', dadoAusente: true };
        return emp.dy >= Number(val)
          ? { passou: true }
          : { passou: false, motivo: `DY ${fmtNum(emp.dy, 2, '%')} abaixo de ${val}%`, dadoAusente: false };
      }
      if (emp.mercado === 'BR') {
        return emp.anos_dividendos_5a >= 3
          ? { passou: true }
          : { passou: false, motivo: `Dividendos pagos em apenas ${emp.anos_dividendos_5a}/5 anos na CVM`, dadoAusente: false };
      }
      if (emp.dy == null && emp.total_shareholder_yield == null) {
        return { passou: false, motivo: 'DADO INDISPONÍVEL: histórico de dividendos ausente', dadoAusente: true };
      }
      return (emp.dy || 0) > 0 || (emp.total_shareholder_yield || 0) > 0
        ? { passou: true }
        : { passou: false, motivo: 'Sem pagamento de dividendos/recompras registrado', dadoAusente: false };
    }

    if (id === 'pl_max') {
      if (emp.pl == null) return { passou: false, motivo: 'DADO INDISPONÍVEL: P/L não carregado do Screener', dadoAusente: true };
      if (emp.pl > 0 && emp.pl <= Number(val)) return { passou: true };
      return { passou: false, motivo: `P/L ${fmtNum(emp.pl, 1, 'x')} fora da faixa (0 < P/L ≤ ${val}x)`, dadoAusente: false };
    }

    if (id === 'preco_justo') {
      const pj = precoJustoEmpresa(emp);
      if (!pj) {
        return {
          passou: false,
          motivo:
            emp.mercado === 'BR'
              ? 'DADO INDISPONÍVEL: sem preço justo calculável (preço, LPA ou VPA ausentes no Screener)'
              : 'DADO INDISPONÍVEL: preço justo do app cobre só ações da B3 nesta versão',
          dadoAusente: true,
        };
      }
      if (pj.desconto > 0 && pj.desconto >= Number(val || 0)) return { passou: true };
      return {
        passou: false,
        motivo: `Preço R$ ${fmtNum(pj.preco, 2)} contra justo R$ ${fmtNum(pj.justo, 2)} (${pj.desconto > 0 ? fmtNum(pj.desconto, 1, '%') + ' abaixo' : 'acima do justo'}; o filtro pede ${Number(val || 0) > 0 ? val + '% abaixo' : 'abaixo do justo'})`,
        dadoAusente: false,
      };
    }

    if (id === 'ordem') {
      // Ordenação não elimina ninguém; quem não tem o dado vai para o fim da lista.
      return { passou: true };
    }

    if (id === 'setor') {
      const re = new RegExp(filtro.regex || String(val), 'i');
      if (re.test(`${emp.setor} ${emp.nome}`)) return { passou: true };
      return { passou: false, motivo: `Setor "${emp.setor}" não corresponde a ${filtro.label}`, dadoAusente: false };
    }

    return { passou: true };
  }

  /** Score quantitativo transparente (apenas para ordenar candidatas — nunca é recomendação). */
  function scoreQuantitativo(emp) {
    let s = 0;
    if (emp.anos_lucro_crescente >= 4) s += 26;
    else if (emp.anos_lucro_crescente >= 3) s += 18;
    else if (emp.anos_lucro_crescente >= 1) s += 8;

    if (emp.roe != null) s += Math.min(20, Math.max(0, emp.roe * 0.7));
    if (emp.roic != null) s += Math.min(14, Math.max(0, emp.roic * 0.6));
    if (emp.margem_liquida != null && emp.margem_liquida > 0) s += Math.min(14, emp.margem_liquida * 0.45);
    if (emp.tendencia_margem === 'melhorando') s += 8;
    if (emp.crescimento_receita != null && emp.crescimento_receita > 0) s += Math.min(12, emp.crescimento_receita * 0.4);
    if (emp.fcf_positivo) s += 8;
    if (emp.caixa_liquido) s += 8;
    else if (emp.divida_liq_pl != null && emp.divida_liq_pl <= 0.6) s += 4;
    if (emp.anos_dividendos_5a >= 4) s += 5;
    return round(s, 1) || 0;
  }

  /** Aplica toda a pilha de filtros progressivos sobre o universo, registrando eliminadas e motivos. */
  function aplicarFiltrosProgressivos(universo, filtrosAtivos) {
    const lista = Array.isArray(universo) ? universo : [];
    const filtros = Array.isArray(filtrosAtivos) ? filtrosAtivos : [];
    const filtrosSemTop = filtros.filter((f) => f.id !== 'top_n');
    const filtroTop = filtros.find((f) => f.id === 'top_n');

    const encontradas = [];
    const eliminadas = [];
    let eliminadasPorDadoAusente = 0;

    for (const emp of lista) {
      let ok = true;
      let motivo = '';
      let filtroId = '';
      let dadoAusente = false;

      for (const f of filtrosSemTop) {
        const res = avaliarFiltroEmpresa(emp, f);
        if (!res.passou) {
          ok = false;
          motivo = res.motivo;
          filtroId = f.id;
          dadoAusente = Boolean(res.dadoAusente);
          break;
        }
      }

      if (ok) {
        encontradas.push({ ...emp, score_quant: scoreQuantitativo(emp) });
      } else {
        if (dadoAusente) eliminadasPorDadoAusente++;
        eliminadas.push({
          chave: emp.chave,
          ticker: emp.ticker,
          nome: emp.nome,
          mercado: emp.mercado,
          setor: emp.setor,
          filtro_id: filtroId,
          motivo,
          dado_ausente: dadoAusente,
        });
      }
    }

    const filtroOrdem = filtros.find((f) => f.id === 'ordem');
    if (filtroOrdem) {
      const campo = filtroOrdem.campo;
      const v = (x) => (Number.isFinite(Number(x?.[campo])) && x?.[campo] != null ? Number(x[campo]) : null);
      encontradas.sort((a, b) => {
        const va = v(a), vb = v(b);
        if (va == null && vb == null) return (b.score_quant || 0) - (a.score_quant || 0) || a.ticker.localeCompare(b.ticker);
        if (va == null) return 1;
        if (vb == null) return -1;
        return vb - va || a.ticker.localeCompare(b.ticker);
      });
    } else {
      encontradas.sort((a, b) => (b.score_quant || 0) - (a.score_quant || 0) || a.ticker.localeCompare(b.ticker));
    }

    let finalistas = encontradas;
    if (filtroTop && Number(filtroTop.valor) > 0 && encontradas.length > Number(filtroTop.valor)) {
      const corte = Number(filtroTop.valor);
      const cortadas = encontradas.slice(corte);
      finalistas = encontradas.slice(0, corte);
      for (const c of cortadas) {
        eliminadas.push({
          chave: c.chave,
          ticker: c.ticker,
          nome: c.nome,
          mercado: c.mercado,
          setor: c.setor,
          filtro_id: 'top_n',
          motivo: filtroOrdem ? `Fora do corte Top ${corte} pela ordem pedida` : `Fora do corte Top ${corte} por score quantitativo (${c.score_quant})`,
          dado_ausente: false,
        });
      }
    }

    return {
      encontradas: finalistas,
      eliminadas,
      total_universo: lista.length,
      total_encontradas: finalistas.length,
      total_eliminadas: eliminadas.length,
      eliminadas_por_dado_ausente: eliminadasPorDadoAusente,
    };
  }

  /* =========================================================================
   * 4. RELATÓRIO COMPARATIVO E PERGUNTAS CONTEXTUAIS
   * ========================================================================= */

  function gerarRelatorioComparativo(finalistas) {
    return (Array.isArray(finalistas) ? finalistas : []).slice(0, 6).map((emp) => {
      const qualEmpresa = `${emp.setor} · ${emp.mercado} (${emp.anos_disponiveis} exercício(s) na base)`;
      const qualFinParts = [];
      if (emp.roe != null) qualFinParts.push(`ROE ${fmtNum(emp.roe, 1, '%')}`);
      if (emp.roic != null) qualFinParts.push(`ROIC ${fmtNum(emp.roic, 1, '%')}`);
      if (emp.margem_liquida != null) qualFinParts.push(`Mg. Líq. ${fmtNum(emp.margem_liquida, 1, '%')}`);
      if (emp.divida_liq_pl != null) qualFinParts.push(`Dív/PL ${fmtNum(emp.divida_liq_pl, 2, 'x')}`);
      if (emp.fcf_margin != null) qualFinParts.push(`FCF ${fmtNum(emp.fcf_margin, 1, '%')}`);

      const precoParts = [];
      if (emp.preco != null) precoParts.push(`${emp.moeda} ${fmtNum(emp.preco, 2)}`);
      if (emp.pl != null) precoParts.push(`P/L ${fmtNum(emp.pl, 1, 'x')}`);
      if (emp.pvp != null) precoParts.push(`P/VP ${fmtNum(emp.pvp, 2, 'x')}`);

      const crescParts = [];
      if (emp.crescimento_receita != null) crescParts.push(`Receita ${fmtNum(emp.crescimento_receita, 1, '%')} a.a.`);
      if (emp.mercado === 'BR' && emp.transicoes_lucro_avaliadas > 0) {
        crescParts.push(`Lucro + em ${emp.anos_lucro_crescente}/${emp.transicoes_lucro_avaliadas} anos`);
      } else if (emp.eps_growth_yoy != null) {
        crescParts.push(`EPS YoY ${fmtNum(emp.eps_growth_yoy, 1, '%')}`);
      }
      if (emp.tendencia_margem) crescParts.push(`Margem ${emp.tendencia_margem}`);

      const lacunas = [];
      if (emp.pl == null) lacunas.push('P/L');
      if (emp.roic == null) lacunas.push('ROIC');
      if (emp.fcf_margin == null) lacunas.push('FCF');

      const atratividade =
        lacunas.length >= 2
          ? `Leitura parcial — verificar ${lacunas.join(', ')} e preço justo antes de concluir atratividade.`
          : emp.pl != null && emp.pl <= 14 && (emp.roe || 0) >= 15
          ? 'Combinação quantitativa favorável (rentabilidade + múltiplo contido); validar riscos com Munger.'
          : emp.pl != null && emp.pl >= 28
          ? 'Qualidade/crescimento precificados em múltiplo elevado; exige margem de segurança.'
          : 'Candidata para aprofundamento qualitativo e validação de valuation no Conselho.';

      return {
        ticker: emp.ticker,
        nome: emp.nome,
        mercado: emp.mercado,
        qualidade_empresa: qualEmpresa,
        qualidade_financeira: qualFinParts.length ? qualFinParts.join(' · ') : 'DADO INCOMPLETO',
        preco_acao: precoParts.length ? precoParts.join(' · ') : 'DADO INDISPONÍVEL (requer Screener)',
        potencial_crescimento: crescParts.length ? crescParts.join(' · ') : 'DADO INCOMPLETO',
        atratividade,
      };
    });
  }

  function gerarPerguntasContextuais(dossie) {
    const ativos = new Set((dossie?.filtros_ativos || []).map((f) => f.id));
    const n = dossie?.encontradas?.length || 0;
    const sugs = [];

    if (n === 0) {
      sugs.push('Desfazer o último filtro para recuperar candidatas');
      sugs.push('Ver quais empresas foram eliminadas e por quê');
      return sugs;
    }

    if (!ativos.has('divida_baixa')) sugs.push('Filtrar apenas empresas com baixa dívida');
    if (!ativos.has('roe_min')) sugs.push('Manter apenas empresas com ROE acima de 15%');
    if (!ativos.has('margem_melhorando') && !ativos.has('margem_min')) sugs.push('Filtrar empresas com margens melhorando');
    if (!ativos.has('preco_justo')) sugs.push('Só as brasileiras abaixo do preço justo');
    if (!ativos.has('fcf_positivo')) sugs.push('Exigir fluxo de caixa livre (FCF) positivo');
    if (!ativos.has('dividendos')) sugs.push('Filtrar apenas empresas com histórico consistente de dividendos');
    if (n > 5 && !ativos.has('top_n')) sugs.push('Reduzir para as top 5 e comparar lado a lado');
    if (n <= 12) sugs.unshift('Conselho, analise as finalistas');

    return sugs.slice(0, 4);
  }

  /* =========================================================================
   * 5. GESTÃO DE DOSSIÊS PERSISTENTES (LOCALSTORAGE POR USUÁRIO)
   * ========================================================================= */

  function criarDossie({ perguntaOriginal = '', cobertura = null } = {}) {
    const agora = new Date().toISOString();
    const id = 'inv-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
    return {
      id,
      titulo: perguntaOriginal ? perguntaOriginal.slice(0, 72) : 'Nova Investigação',
      pergunta_original: perguntaOriginal,
      criado_em: agora,
      atualizado_em: agora,
      cobertura: cobertura || null,
      filtros_ativos: [],
      filtros_removidos: [],
      historico_etapas: [],
      encontradas: [],
      eliminadas: [],
      total_universo: 0,
      eliminadas_por_dado_ausente: 0,
      debate_conselho: null,
      tese_original: null,
      revisoes_tese: [],
      perfis_graham: [],
      relatorio_comparativo: [],
      perguntas_abertas: [],
      mensagens: [],
    };
  }

  function mesclarFiltros(atuais, novos) {
    const map = new Map();
    for (const f of Array.isArray(atuais) ? atuais : []) map.set(f.id, f);
    for (const f of Array.isArray(novos) ? novos : []) map.set(f.id, f);
    return [...map.values()];
  }

  /**
   * Executa um passo completo de investigação (adicionar/remover/desfazer filtro),
   * salvando snapshot da etapa para auditoria e restauração.
   */
  function executarEtapaInvestigacao(dossie, comandoTexto, universoObj) {
    const { empresas, cobertura } = universoObj;
    const cmd = interpretarComandoInvestigacao(comandoTexto);
    const agora = new Date().toISOString();

    const proximo = {
      ...dossie,
      cobertura,
      atualizado_em: agora,
      filtros_ativos: [...(dossie.filtros_ativos || [])],
      filtros_removidos: [...(dossie.filtros_removidos || [])],
      historico_etapas: [...(dossie.historico_etapas || [])],
      mensagens: [...(dossie.mensagens || [])],
    };

    if (!proximo.pergunta_original && comandoTexto) {
      proximo.pergunta_original = comandoTexto;
      proximo.titulo = comandoTexto.slice(0, 72);
    }

    proximo.mensagens.push({ papel: 'usuario', texto: comandoTexto, em: agora });

    let resumoAcao = '';
    if (cmd.acao === 'desfazer') {
      if (proximo.historico_etapas.length > 1) {
        proximo.historico_etapas.pop();
        const prev = proximo.historico_etapas[proximo.historico_etapas.length - 1];
        proximo.filtros_ativos = [...(prev.filtros_ativos || [])];
        resumoAcao = `Voltei para a etapa ${proximo.historico_etapas.length}: "${prev.descricao}".`;
      } else {
        proximo.filtros_ativos = [];
        proximo.historico_etapas = [];
        resumoAcao = 'Filtros limpos — voltamos ao universo inicial completo.';
      }
    } else if (cmd.acao === 'remover_filtro') {
      const remSet = new Set(cmd.remover);
      const removidosAgora = proximo.filtros_ativos.filter((f) => remSet.has(f.id));
      proximo.filtros_ativos = proximo.filtros_ativos.filter((f) => !remSet.has(f.id));
      for (const r of removidosAgora) {
        proximo.filtros_removidos.push({ ...r, removido_em: agora });
      }
      resumoAcao = removidosAgora.length
        ? `Removi o(s) filtro(s): ${removidosAgora.map((r) => r.label).join(', ')}. Os demais critérios continuam ativos.`
        : 'Esse filtro não estava ativo nesta investigação.';
    } else if (cmd.acao === 'filtrar') {
      proximo.filtros_ativos = mesclarFiltros(proximo.filtros_ativos, cmd.filtros);
      resumoAcao = `Apliquei ${cmd.filtros.map((f) => f.label).join(' + ')} mantendo os critérios anteriores.`;
    } else {
      resumoAcao = 'Mantive os filtros ativos atuais e atualizei a leitura quantitativa das candidatas.';
    }

    const triagem = aplicarFiltrosProgressivos(empresas, proximo.filtros_ativos);
    proximo.encontradas = triagem.encontradas;
    proximo.eliminadas = triagem.eliminadas;
    proximo.total_universo = triagem.total_universo;
    proximo.eliminadas_por_dado_ausente = triagem.eliminadas_por_dado_ausente;
    proximo.relatorio_comparativo = gerarRelatorioComparativo(triagem.encontradas);
    proximo.perguntas_abertas = gerarPerguntasContextuais(proximo);

    if (cmd.acao !== 'desfazer') {
      proximo.historico_etapas.push({
        etapa: proximo.historico_etapas.length + 1,
        em: agora,
        descricao: comandoTexto.slice(0, 120),
        filtros_ativos: proximo.filtros_ativos.map((f) => ({ ...f })),
        total_encontradas: triagem.total_encontradas,
        total_eliminadas: triagem.total_eliminadas,
      });
    }

    const topPreview = triagem.encontradas
      .slice(0, 5)
      .map((e) => `${e.ticker} (${e.mercado})`)
      .join(', ');
    const avisoLacuna =
      triagem.eliminadas_por_dado_ausente > 0
        ? ` Atenção: ${triagem.eliminadas_por_dado_ausente} empresa(s) foram filtradas por DADO INDISPONÍVEL na base para algum critério.`
        : '';

    const respostaAurea =
      triagem.total_encontradas > 0
        ? `${resumoAcao} Restaram ${triagem.total_encontradas} de ${triagem.total_universo} empresas (${cobertura.descricao}). Principais candidatas: ${topPreview}.${avisoLacuna}`
        : `${resumoAcao} Nenhuma empresa atendeu simultaneamente a todos os filtros ativos (${triagem.total_eliminadas} eliminadas). Você pode desfazer o último filtro ou relaxar um critério.${avisoLacuna}`;

    proximo.mensagens.push({ papel: 'aurea', texto: respostaAurea, em: agora });
    return { dossie: proximo, comando: cmd, triagem };
  }

  function restaurarEtapaDossie(dossie, indiceEtapa, universoObj) {
    const etapas = Array.isArray(dossie?.historico_etapas) ? dossie.historico_etapas : [];
    if (indiceEtapa < 0 || indiceEtapa >= etapas.length) return dossie;
    const alvo = etapas[indiceEtapa];
    const proximo = {
      ...dossie,
      atualizado_em: new Date().toISOString(),
      filtros_ativos: (alvo.filtros_ativos || []).map((f) => ({ ...f })),
      historico_etapas: etapas.slice(0, indiceEtapa + 1),
    };
    const triagem = aplicarFiltrosProgressivos(universoObj.empresas, proximo.filtros_ativos);
    proximo.encontradas = triagem.encontradas;
    proximo.eliminadas = triagem.eliminadas;
    proximo.total_universo = triagem.total_universo;
    proximo.eliminadas_por_dado_ausente = triagem.eliminadas_por_dado_ausente;
    proximo.relatorio_comparativo = gerarRelatorioComparativo(triagem.encontradas);
    proximo.perguntas_abertas = gerarPerguntasContextuais(proximo);
    proximo.mensagens = [
      ...(dossie.mensagens || []),
      {
        papel: 'aurea',
        texto: `Restaurei a etapa ${indiceEtapa + 1} ("${alvo.descricao}"). ${triagem.total_encontradas} empresas ativas.`,
        em: proximo.atualizado_em,
      },
    ];
    return proximo;
  }

  function removerFiltroPorId(dossie, filtroId, universoObj) {
    const agora = new Date().toISOString();
    const removido = (dossie.filtros_ativos || []).find((f) => f.id === filtroId);
    if (!removido) return dossie;
    const novosFiltros = (dossie.filtros_ativos || []).filter((f) => f.id !== filtroId);
    const triagem = aplicarFiltrosProgressivos(universoObj.empresas, novosFiltros);
    const proximo = {
      ...dossie,
      atualizado_em: agora,
      filtros_ativos: novosFiltros,
      filtros_removidos: [...(dossie.filtros_removidos || []), { ...removido, removido_em: agora }],
      encontradas: triagem.encontradas,
      eliminadas: triagem.eliminadas,
      total_universo: triagem.total_universo,
      eliminadas_por_dado_ausente: triagem.eliminadas_por_dado_ausente,
      relatorio_comparativo: gerarRelatorioComparativo(triagem.encontradas),
      historico_etapas: [
        ...(dossie.historico_etapas || []),
        {
          etapa: (dossie.historico_etapas || []).length + 1,
          em: agora,
          descricao: `Remover filtro: ${removido.label}`,
          filtros_ativos: novosFiltros.map((f) => ({ ...f })),
          total_encontradas: triagem.total_encontradas,
          total_eliminadas: triagem.total_eliminadas,
        },
      ],
      mensagens: [
        ...(dossie.mensagens || []),
        {
          papel: 'aurea',
          texto: `Filtro "${removido.label}" removido. Os demais critérios foram mantidos: ${triagem.total_encontradas} empresas ativas agora.`,
          em: agora,
        },
      ],
    };
    proximo.perguntas_abertas = gerarPerguntasContextuais(proximo);
    return proximo;
  }

  function carregarDossies(storageObj) {
    const st = storageObj || (typeof w.localStorage !== 'undefined' ? w.localStorage : null);
    if (!st) return [];
    try {
      const raw = st.getItem(STORAGE_PREFIX + getUid());
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function salvarDossies(lista, storageObj) {
    const st = storageObj || (typeof w.localStorage !== 'undefined' ? w.localStorage : null);
    if (!st) return false;
    try {
      // Limita tamanho salvo para nunca estourar quota do localStorage (top 40 encontradas e top 60 eliminadas por dossiê)
      const compacto = (Array.isArray(lista) ? lista : []).slice(0, 12).map((d) => ({
        ...d,
        encontradas: (d.encontradas || []).slice(0, 40),
        eliminadas: (d.eliminadas || []).slice(0, 60),
        mensagens: (d.mensagens || []).slice(-30),
      }));
      st.setItem(STORAGE_PREFIX + getUid(), JSON.stringify(compacto));
      return true;
    } catch {
      return false;
    }
  }

  /* =========================================================================
   * 6. CARREGAMENTO DE DADOS REAIS NO BROWSER + CHAMADA AO CONSELHO IA
   * ========================================================================= */

  let _cacheUniverso = null;
  let _loadingUniverso = null;

  async function fetchJsonComFallback(localPath, fallbackUrl) {
    try {
      const r = await fetch(localPath, { cache: 'default' });
      if (r.ok) return await r.json();
    } catch {}
    if (fallbackUrl) {
      try {
        const r2 = await fetch(fallbackUrl, { cache: 'default' });
        if (r2.ok) return await r2.json();
      } catch {}
    }
    return null;
  }

  async function carregarUniversoReal(force = false) {
    if (_cacheUniverso && !force) return _cacheUniverso;
    if (_loadingUniverso && !force) return _loadingUniverso;

    _loadingUniverso = (async () => {
      const RAW_SCR = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/screeners-dados/dados-publicos/';
      const [cvm, sec, scrBR, scrUS] = await Promise.all([
        fetchJsonComFallback('./dados-publicos/cvm-historico.json', RAW_GITHUB + 'cvm-historico.json'),
        fetchJsonComFallback('./dados-publicos/sec-fundamentos.json', RAW_GITHUB + 'sec-fundamentos.json'),
        fetchJsonComFallback(SCREENERS_BASE + '/v1/screeners?market=BR&snapshot=1&universe=1', RAW_SCR + 'screeners-BR.json'),
        fetchJsonComFallback(SCREENERS_BASE + '/v1/screeners?market=US&snapshot=1&universe=1', RAW_SCR + 'screeners-US.json'),
      ]);

      const recMesclar = typeof w.DiarioDataRecovery?.mesclarListaScreener === 'function' ? w.DiarioDataRecovery.mesclarListaScreener : null;
      const brRaw = Array.isArray(scrBR?.universe_rows) ? scrBR.universe_rows : Array.isArray(scrBR?.items) ? scrBR.items : Array.isArray(scrBR?.rows) ? scrBR.rows : Array.isArray(scrBR) ? scrBR : [];
      const usRaw = Array.isArray(scrUS?.universe_rows) ? scrUS.universe_rows : Array.isArray(scrUS?.items) ? scrUS.items : Array.isArray(scrUS?.rows) ? scrUS.rows : Array.isArray(scrUS) ? scrUS : [];
      const listaBr = recMesclar ? recMesclar(brRaw, 'BR') : brRaw;
      const listaUs = recMesclar ? recMesclar(usRaw, 'US') : usRaw;

      _cacheUniverso = normalizarUniversoQuant({ cvm, sec, screenerBR: listaBr, screenerUS: listaUs });
      return _cacheUniverso;
    })();

    try {
      return await _loadingUniverso;
    } finally {
      _loadingUniverso = null;
    }
  }

  const ALIAS_ALVOS_V1513 = [
    [/\bmeta(?:\s+platforms)?\b/i, 'META', 'US'],
    [/\bnvidia\b/i, 'NVDA', 'US'],
    [/\bmicrosoft\b/i, 'MSFT', 'US'],
    [/\bapple\b/i, 'AAPL', 'US'],
    [/\b(?:alphabet|google)\b/i, 'GOOGL', 'US'],
    [/\bamazon\b/i, 'AMZN', 'US'],
    [/\bamd\b|\badvanced\s+micro\b/i, 'AMD', 'US'],
    [/\bbroadcom\b/i, 'AVGO', 'US'],
    [/\btsmc\b|\btaiwan\s+semiconductor\b/i, 'TSM', 'US'],
    [/\bqualcomm\b/i, 'QCOM', 'US'],
    [/\bintel\b/i, 'INTC', 'US'],
    [/\brealty\s+income\b/i, 'O', 'US'],
    [/\bprologis\b/i, 'PLD', 'US'],
    [/\bamerican\s+tower\b/i, 'AMT', 'US'],
    [/\bita[uú](?:\s+unibanco)?\b/i, 'ITUB4', 'BR'],
    [/\bbradesco\b/i, 'BBDC4', 'BR'],
    [/\bbanco\s+do\s+brasil\b/i, 'BBAS3', 'BR'],
    [/\bbtg(?:\s+pactual)?\b/i, 'BPAC11', 'BR'],
    [/\bpetrobras\b/i, 'PETR4', 'BR'],
    [/\bvale\b/i, 'VALE3', 'BR'],
    [/\bweg\b/i, 'WEGE3', 'BR'],
    [/\bambev\b/i, 'ABEV3', 'BR'],
    [/\bsabesp\b/i, 'SBSP3', 'BR'],
    [/\beletrobras\b/i, 'ELET3', 'BR'],
  ];

  /** Identifica empresas/tickers citados em perguntas de tese profunda e localiza no universo real (CVM/SEC). */
  function extrairAlvosTexto(texto, universoObj) {
    const q = String(texto || '').trim();
    if (!q) return [];
    const encontrados = [];
    const seen = new Set();
    const empresas = Array.isArray(universoObj?.empresas) ? universoObj.empresas : [];
    const addTk = (tk, mkt) => {
      const t = String(tk || '').toUpperCase().trim();
      if (!t || seen.has(t)) return;
      seen.add(t);
      const match = empresas.find((e) => e.ticker === t && (!mkt || e.mercado === mkt)) || empresas.find((e) => e.ticker === t);
      if (match) encontrados.push(match);
      else encontrados.push({ ticker: t, mercado: mkt || (/^[A-Z]{4}(?:3|4|5|6|7|8|11B?)$/.test(t) ? 'BR' : 'US'), nome: t, chave: `${mkt || 'US'}:${t}` });
    };
    for (const m of q.match(/\b[A-Z]{4}(?:3|4|5|6|7|8|11B?)\b/g) || []) addTk(m, 'BR');
    for (const m of q.matchAll(/(?:^|\s)\$([A-Z]{1,5}(?:\.[A-Z])?)\b|\b(?:ticker|NASDAQ|NYSE|AMEX)\s*:\s*([A-Za-z]{1,5}(?:\.[A-Za-z])?)\b/gi)) {
      addTk(m[1] || m[2], 'US');
    }
    for (const [rx, tk, mkt] of ALIAS_ALVOS_V1513) {
      if (rx.test(q)) addTk(tk, mkt);
    }
    return encontrados.slice(0, 5);
  }

  /** Lê resumo mínimo e somente leitura da carteira (ticker + peso + setor) para o Markowitz, sem PII. */
  function lerResumoCarteira() {
    try {
      const lista = Array.isArray(w.CARTEIRA) ? w.CARTEIRA : (Array.isArray(w.__DIARIO_CARTEIRA__) ? w.__DIARIO_CARTEIRA__ : null);
      if (!lista || !lista.length) return null;
      const itens = lista
        .map((p) => ({
          ticker: String(p?.ticker || p?.ativo || '').toUpperCase().trim(),
          valor: Number(p?.valorAtual || p?.valor || (Number(p?.qtd || 0) * Number(p?.precoAtual || p?.pm || 0)) || 0),
          setor: String(p?.setor || ''),
          mercado: String(p?.mercado || (/^[A-Z]{4}\d{1,2}$/.test(String(p?.ticker || '')) ? 'BR' : 'US')),
        }))
        .filter((x) => x.ticker && Number.isFinite(x.valor) && x.valor > 0);
      const total = itens.reduce((acc, x) => acc + x.valor, 0);
      if (!(total > 0)) return null;
      const posicoes = itens
        .sort((a, b) => b.valor - a.valor)
        .slice(0, 12)
        .map((x) => ({ ticker: x.ticker, peso_pct: Math.round((x.valor / total) * 1000) / 10, setor: x.setor, mercado: x.mercado }));
      const usdVal = itens.filter((x) => x.mercado === 'US').reduce((acc, x) => acc + x.valor, 0);
      return { total_posicoes: itens.length, usd_pct: Math.round((usdVal / total) * 1000) / 10, posicoes };
    } catch {
      return null;
    }
  }

  /** Compara novos dados/resultados contra a tese original preservada sem sobrescrevê-la. */
  function compararRevisaoTese(teseOriginal, novoResultado, dadosAtuais = []) {
    const revIA = novoResultado?.revisao_comparativa;
    const oQueConfirmou = Array.isArray(revIA?.o_que_confirmou) ? [...revIA.o_que_confirmou] : [];
    const oQueFalhou = Array.isArray(revIA?.o_que_falhou) ? [...revIA.o_que_falhou] : [];
    const segueInconclusivo = Array.isArray(revIA?.segue_inconclusivo) ? [...revIA.segue_inconclusivo] : [];

    const origDados = Array.isArray(teseOriginal?.dados_financeiros) ? teseOriginal.dados_financeiros : [];
    for (const atual of Array.isArray(dadosAtuais) ? dadosAtuais.slice(0, 3) : []) {
      const prev = origDados.find((x) => x.ticker === atual.ticker);
      if (!prev) continue;
      if (Number.isFinite(atual.margem_liquida) && Number.isFinite(prev.margem_liquida) && Math.abs(atual.margem_liquida - prev.margem_liquida) >= 1) {
        const d = (atual.margem_liquida - prev.margem_liquida).toFixed(1);
        if (atual.margem_liquida > prev.margem_liquida) oQueConfirmou.push(`${atual.ticker}: margem líquida avançou ${d} p.p. (${prev.margem_liquida}% → ${atual.margem_liquida}%).`);
        else oQueFalhou.push(`${atual.ticker}: margem líquida recuou ${d} p.p. (${prev.margem_liquida}% → ${atual.margem_liquida}%).`);
      }
      if (Number.isFinite(atual.roe) && Number.isFinite(prev.roe) && Math.abs(atual.roe - prev.roe) >= 1.5) {
        const d = (atual.roe - prev.roe).toFixed(1);
        if (atual.roe > prev.roe) oQueConfirmou.push(`${atual.ticker}: ROE subiu ${d} p.p. (${prev.roe}% → ${atual.roe}%).`);
        else oQueFalhou.push(`${atual.ticker}: ROE caiu ${d} p.p. (${prev.roe}% → ${atual.roe}%).`);
      }
    }
    if (!oQueConfirmou.length && !oQueFalhou.length) {
      segueInconclusivo.push('Ainda não houve divulgação financeira divergente suficiente para alterar as premissas originais.');
    }
    return {
      data: new Date().toISOString(),
      veredito_evidencia: novoResultado?.conclusao_evidencia || novoResultado?.relatorio_gestora?.veredito_evidencia || 'inconclusiva',
      veredito_label: novoResultado?.conclusao_evidencia_label || novoResultado?.relatorio_gestora?.veredito_label || 'Tese inconclusiva',
      o_que_confirmou: oQueConfirmou.slice(0, 5),
      o_que_falhou: oQueFalhou.slice(0, 5),
      segue_inconclusivo: segueInconclusivo.slice(0, 5),
      dados_financeiros: (Array.isArray(dadosAtuais) ? dadosAtuais : []).slice(0, 5),
    };
  }

  /** Preserva a tese original de forma imutável e registra revisões subsequentes em dossie.revisoes_tese. */
  function registrarTeseNoDossie(dossie, resultado, { perfisGraham = [], revisao = false } = {}) {
    if (!dossie || !resultado) return dossie;
    const dadosSnapshot = (dossie.encontradas || []).slice(0, 5).map((e) => ({
      ticker: e.ticker,
      mercado: e.mercado,
      periodo: e.periodo || null,
      roe: e.roe ?? null,
      roic: e.roic ?? null,
      margem_liquida: e.margem_liquida ?? null,
      crescimento_receita: e.crescimento_receita ?? null,
      divida_liq_pl: e.divida_liq_pl ?? null,
      pl: e.pl ?? null,
      pvp: e.pvp ?? null,
    }));
    const atualizado = {
      ...dossie,
      atualizado_em: new Date().toISOString(),
      debate_conselho: resultado,
      perfis_graham: Array.isArray(perfisGraham) && perfisGraham.length ? perfisGraham : (dossie.perfis_graham || []),
      revisoes_tese: Array.isArray(dossie.revisoes_tese) ? [...dossie.revisoes_tese] : [],
    };
    if (!atualizado.tese_original) {
      atualizado.tese_original = {
        data: new Date().toISOString(),
        pergunta_original: dossie.pergunta_original || dossie.titulo || '',
        evidencias: resultado.fontes_rastreaveis || [],
        dados_financeiros: dadosSnapshot,
        parecer_graham: resultado.etapa_a_graham || (resultado.pareceres || []).find((p) => p.id === 'graham') || null,
        contestacao_munger: resultado.contestacao_munger || null,
        debate_mesa: resultado.etapa_d_mesa || { concordancias: resultado.concordancias || [], divergencias: resultado.divergencias || [] },
        conclusao_original: resultado.relatorio_gestora?.conclusao || resultado.sintese_aurea || '',
        veredito_evidencia: resultado.conclusao_evidencia || resultado.relatorio_gestora?.veredito_evidencia || 'inconclusiva',
        veredito_label: resultado.conclusao_evidencia_label || resultado.relatorio_gestora?.veredito_label || 'Tese inconclusiva',
        tese_em_uma_frase: resultado.relatorio_gestora?.tese_em_uma_frase || '',
      };
    } else if (revisao) {
      atualizado.revisoes_tese.push(compararRevisaoTese(atualizado.tese_original, resultado, dadosSnapshot));
    }
    return atualizado;
  }

  function coletarContextoMacroLocal() {
    const out = {};
    try {
      const mf = typeof w.DiarioMacroFiscal === 'function' ? w.DiarioMacroFiscal() : null;
      if (mf && typeof mf === 'object') {
        if (mf.brasil) out.brasil = mf.brasil;
        if (mf.mundo) out.mundo = mf.mundo;
      }
    } catch {}
    try {
      const mkt = w.MKT || {};
      const mercados = {};
      const pegar = (chave, objVal) => {
        if (!objVal || typeof objVal !== 'object') return;
        const px = objVal.preco ?? objVal.p ?? objVal.valor ?? objVal.c ?? null;
        const varPct = objVal.variacao_pct ?? objVal.chg ?? objVal.var ?? null;
        if (px != null || varPct != null) {
          mercados[chave] = { ...(px != null ? { preco: px } : {}), ...(varPct != null ? { variacao_pct: varPct } : {}), fonte: objVal.fonte || 'Painel Mercado', data: objVal.data || new Date().toISOString().slice(0, 10) };
        }
      };
      const mapa = mkt.cotacoes || mkt.indices || mkt.dados || {};
      for (const k of ['IBOV', 'WIN', 'WDO', 'DI', 'DI1F27', 'NASDAQ', 'IXIC', 'SPX', 'DXY', 'US10Y']) {
        if (mapa[k]) pegar(k, mapa[k]);
      }
      if (Object.keys(mercados).length) out.mercados = mercados;
    } catch {}
    try {
      const webTxt = typeof w.DiarioInteligenciaGlobal?.obterResumoFrescoParaAgente === 'function'
        ? w.DiarioInteligenciaGlobal.obterResumoFrescoParaAgente('aurea', null, 4)
        : '';
      if (webTxt && typeof webTxt === 'string' && webTxt.trim()) out.resumo_ao_vivo = webTxt.trim().slice(0, 1100);
    } catch {}
    return Object.keys(out).length ? out : null;
  }

  /* v1831: a última análise do Conselho com IA fica no aparelho (IndexedDB, por grupo de empresas). Se a rodada nova
   * falhar, o app mostra essa, com a data e o motivo da falha, em vez de uma tela vazia. Nada vai para a nuvem. */
  const BANCO_ULTIMA_V1831 = 'diario-conselho-ultima-v1831';
  function chaveUltimaV1831(dossie) {
    return (dossie?.encontradas || []).slice(0, 5).map((e) => String(e?.ticker || '').toUpperCase()).filter(Boolean).sort().join(',');
  }
  function bancoUltimaV1831() {
    return new Promise((ok, erro) => {
      try {
        if (typeof indexedDB === 'undefined') return erro(new Error('sem IndexedDB'));
        const r = indexedDB.open(BANCO_ULTIMA_V1831, 1);
        r.onupgradeneeded = () => { try { r.result.createObjectStore('rodadas'); } catch {} };
        r.onsuccess = () => ok(r.result);
        r.onerror = () => erro(r.error);
      } catch (e) { erro(e); }
    });
  }
  async function ultimaV1831(acao, chave, valor) {
    if (!chave) return null;
    try {
      const db = await bancoUltimaV1831();
      return await new Promise((ok) => {
        const tx = db.transaction('rodadas', acao === 'ler' ? 'readonly' : 'readwrite');
        const st = tx.objectStore('rodadas');
        const q = acao === 'ler' ? st.get(chave) : st.put(valor, chave);
        q.onsuccess = () => ok(acao === 'ler' ? q.result || null : true);
        q.onerror = () => ok(null);
      });
    } catch { return null; }
  }
  async function solicitarDebateConselho(dossie, perguntaExtra = '', opts = {}) {
    const out = await solicitarDebateConselhoBaseV1831(dossie, perguntaExtra, opts);
    if (opts.somente || opts.rodada2 || opts.revisao || out?.parcial) return out;
    const chave = chaveUltimaV1831(dossie);
    if (out?.ok && out?.resultado && !out.fallback_deterministico) {
      await ultimaV1831('gravar', chave, { ts: new Date().toISOString(), resultado: out.resultado, perfis_graham: out.perfis_graham || [] });
      return out;
    }
    const salva = await ultimaV1831('ler', chave);
    if (salva?.resultado && Date.now() - Date.parse(salva.ts || 0) < 30 * 864e5) {
      return { ok: true, resultado: { ...salva.resultado, ultima_boa_v1831: { data: salva.ts, motivo_nova: out?.motivo || out?.resultado?.motivo_falha || '' } }, perfis_graham: salva.perfis_graham || [], fallback_deterministico: false, de_cache_v1831: true };
    }
    return out;
  }

  async function solicitarDebateConselhoBaseV1831(dossie, perguntaExtra = '', opts = {}) {
    /* v1831: renova o login antes da rodada (o token vence em 1 h e o Conselho caía em "sessão expirou"). */
    try { if (typeof tok === 'function') await tok(); } catch {}
    const token = getToken();
    const finalistasPayload = (dossie.encontradas || []).slice(0, 8).map((e) => ({
      ticker: e.ticker,
      nome: e.nome,
      mercado: e.mercado,
      setor: e.setor,
      periodo: e.periodo,
      roe: e.roe,
      roic: e.roic,
      margem_liquida: e.margem_liquida,
      tendencia_margem: e.tendencia_margem,
      fcf_margin: e.fcf_margin,
      crescimento_receita: e.crescimento_receita,
      anos_lucro_crescente: e.anos_lucro_crescente,
      eps_growth_yoy: e.eps_growth_yoy,
      divida_liq_pl: e.divida_liq_pl,
      pl: e.pl,
      pvp: e.pvp,
      dy: e.dy,
      preco: e.preco ?? null,
      preco_justo: e.preco_justo ?? null,
      desconto_ate_preco_justo_pct: e.desconto_justo ?? null,
    }));

    const fallbackLocal = {
      sintese_aurea:
        finalistasPayload.length > 0
          ? `Análise local das ${finalistasPayload.length} finalistas (${finalistasPayload.map((f) => f.ticker).join(', ')}). Entre na sua conta para ativar o debate completo de IA do Conselho.`
          : 'Nenhuma finalista disponível para debate. Ajuste os filtros primeiro.',
      especialistas_acionados: ['graham', 'munger'],
      pareceres: [
        {
          id: 'graham',
          especialista: 'Graham · Fundamentalista',
          foco: 'Fundamentos quantitativos',
          leitura: `Triagem local preservou ${dossie.encontradas.length} empresa(s) sob os critérios ativos. Confira a Matriz de Evidências para validar dados confirmados vs. lacunas.`,
          evidencias_citadas: finalistasPayload.slice(0, 3).map((f) => `${f.ticker}: ROE ${fmtNum(f.roe, 1, '%')} · Mg. Líq. ${fmtNum(f.margem_liquida, 1, '%')}`),
          lacunas: ['Debate qualitativo de IA requer sessão autenticada ou provedor disponível.'],
        },
        {
          id: 'munger',
          especialista: 'Munger · Crítico de teses',
          foco: 'Inversão de risco',
          leitura: 'Mesmo boas séries passadas podem ocultar risco setorial, alavancagem ou múltiplo caro. Revise as empresas eliminadas por dado indisponível para evitar viés de seleção.',
          evidencias_citadas: [`Eliminadas por lacuna de dado: ${dossie.eliminadas_por_dado_ausente || 0}`],
          lacunas: [],
        },
      ],
      contestacao_munger: {
        tese_mais_fragil: 'Extrapolação linear de lucros históricos sem checar preço pago e vantagem competitiva.',
        riscos_ocultos: ['Mudança de ciclo de juros ou compressão de margens.', 'Indicadores marcados como DADO INDISPONÍVEL na Matriz de Evidências.'],
        condicao_invalidacao: 'Queda de margem líquida ou aumento relevante da dívida líquida.',
      },
      concordancias: ['Triagem baseada integralmente nos dados reais da CVM, SEC EDGAR e Screeners.'],
      divergencias: [],
      riscos_nao_resolvidos: ['Validar governança e valuation completo antes de qualquer decisão.'],
      comparativo_dimensoes: dossie.relatorio_comparativo || [],
      perguntas_sugeridas: dossie.perguntas_abertas || [],
      rotulo_interpretacao: 'MODO DETERMINÍSTICO LOCAL',
      fallback_deterministico: true,
    };

    if (!token || typeof fetch !== 'function') return { ok: true, resultado: { ...fallbackLocal, motivo_falha: 'sua sessão expirou; entre de novo na conta' }, fallback_deterministico: true, motivo: 'sua sessão expirou; entre de novo na conta' };

    /* v1767: as finalistas da B3 vão com os números da ficha do app (a mesma base da ficha e dos Rankings). */
    let fichaApp1767 = [], tecnica1845 = [];
    try {
      const AF = w.DiarioAureaFicha;
      const tks = [...new Set([...(Array.isArray(opts.ativos) ? opts.ativos.map((a) => a?.ticker) : []), ...finalistasPayload.map((f) => f?.ticker)].map((t) => String(t || '').toUpperCase()).filter((t) => /^[A-Z]{4}\d{1,2}$/.test(t)))].slice(0, 5); /* v1831: as 5 finalistas (antes 3) */
      const pFotos = AF && tks.length ? Promise.all(tks.map((t) => AF.foto(t, { timeoutMs: 8000 }).catch(() => null))).then((l) => l.filter(Boolean)) : Promise.resolve([]);
      /* v1845: leitura do gráfico feita no aparelho, com a mesma ficha, para o Livermore e para o cartão. */
      if (!opts.rodada2) tecnica1845 = (await w.DiarioLeituraTecnica?.coletar?.(finalistasPayload.slice(0, 5).map((f) => String(f.ticker || '').toUpperCase()), pFotos)) || [];
      fichaApp1767 = (await pFotos).map((f) => AF.servidor(f)).filter(Boolean);
    } catch { fichaApp1767 = []; }
    /* v1826: livros de cada conselheiro (cursos do app e Biblioteca do aparelho) e opinião real do mercado (consenso das
     * corretoras, CVM, imprensa, Focus), juntados no aparelho em no máximo 12 s; sem eles a rodada segue como antes. */
    let fontes1826 = null;
    try {
      const CF = w.DiarioConselhoFontes;
      if (CF) {
        const pg = perguntaExtra || dossie.pergunta_original || '';
        const ids = ['graham', 'munger', 'helmer', 'dalio', 'schwartz', 'markowitz', ...(tecnica1845.length || /(tecnic|grafico|gráfico|tenden|pivo|pivô|suporte|livermore)/i.test(pg) ? ['livermore'] : [])];
        const empresas = finalistasPayload.slice(0, 5).map((f) => ({ ticker: f.ticker, preco: f.preco, empresa: f.nome }));
        const setor = [...new Set(finalistasPayload.map((f) => f.setor).filter(Boolean))].slice(0, 3).join(' ');
        fontes1826 = await CF.juntar({ ids, pergunta: pg + ' ' + finalistasPayload.map((f) => f.ticker).join(' '), empresas, setor });
      }
    } catch { fontes1826 = null; }
    /* v1833: juro real, Focus, chance no preço do mercado e ligações medidas, para Schwartz e Dalio. */
    let medidas1833 = [];
    try { medidas1833 = (await w.DiarioAnalistaContas?.coletarMedidas?.()) || []; } catch {}
    try {
      const r = await fetch(SCREENERS_BASE + '/v1/aurea-investigacao', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + token,
        },
        /* v1831: o servidor usa até 80 s (conselheiros em paralelo + síntese); o app espera 100 s. */
        ...(typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? { signal: AbortSignal.timeout(100000) } : {}),
        body: JSON.stringify({
          pergunta: perguntaExtra || dossie.pergunta_original || 'Analisar finalistas da investigação',
          estagio: opts.estagio || (finalistasPayload.length <= 6 ? 'equity_research' : 'debate'),
          filtros: dossie.filtros_ativos,
          cobertura: dossie.cobertura,
          total_encontradas: dossie.encontradas.length,
          total_eliminadas: dossie.eliminadas.length,
          finalistas: finalistasPayload,
          ...(Array.isArray(opts.somente) && opts.somente.length ? { somente: opts.somente } : {}),
          ...(opts.rodada2 ? { rodada2: true, pareceres: opts.pareceres } : {}),
          ...(w.DiarioPlacarConselho?.historico?.().length ? { historico_acerto: w.DiarioPlacarConselho.historico() } : {}),
          ...(Array.isArray(opts.ativos) && opts.ativos.length ? { ativos: opts.ativos } : {}),
          ...(fichaApp1767.length ? { ficha_app: fichaApp1767 } : {}),
          ...(tecnica1845.length ? { leitura_tecnica: tecnica1845.map((x) => w.DiarioLeituraTecnica.servidor(x.l, x.j)) } : {}),
          ...(fontes1826 && Object.keys(fontes1826.biblioteca || {}).length ? { biblioteca: fontes1826.biblioteca } : {}),
          ...(fontes1826?.opinioes?.empresas?.length || fontes1826?.opinioes?.focus ? { opinioes: fontes1826.opinioes } : {}),
          ...(lerResumoCarteira() ? { carteira: lerResumoCarteira() } : {}),
          ...(opts.contexto_macro || coletarContextoMacroLocal() || medidas1833.length ? { contexto_macro: { ...(opts.contexto_macro || coletarContextoMacroLocal() || {}), ...(medidas1833.length ? { medidas: medidas1833 } : {}) } } : {}),
          ...(opts.revisao && dossie.tese_original
            ? {
                tese_anterior: {
                  data: dossie.tese_original.data,
                  veredito: dossie.tese_original.veredito_evidencia,
                  tese_em_uma_frase: dossie.tese_original.tese_em_uma_frase,
                  premissas: (dossie.tese_original.debate_mesa?.premissas_nao_comprovadas || []).slice(0, 5),
                },
              }
            : {}),
        }),
      });
      const out = await r.json().catch(() => null);
      if (out?.resultado && tecnica1845.length) out.resultado.leitura_tecnica_v1845 = tecnica1845;
      /* v1826: cada postura favorável ou contrária entra no Placar do Conselho (aparelho), com o preço do app de hoje. */
      if (r.ok && out?.ok && out?.resultado && !out.fallback_deterministico) {
        try { w.DiarioPlacarConselho?.registrar?.(out.resultado, Object.fromEntries(finalistasPayload.filter((f) => f.preco > 0).map((f) => [String(f.ticker).toUpperCase(), Number(f.preco)]))); } catch {}
      }
      if (r.ok && out?.ok && out?.resultado) return out;
      if (r.ok && out?.ok && out?.parcial) return out;
      if (r.status === 429) return { ok: true, resultado: { ...fallbackLocal, motivo_falha: String(out?.erro || 'limite de rodadas do dia atingido') }, fallback_deterministico: true, motivo: String(out?.erro || 'limite de rodadas do dia atingido') };
      return { ok: true, resultado: { ...fallbackLocal, motivo_falha: r.status === 401 ? 'sua sessão expirou; entre de novo na conta' : 'o servidor respondeu com erro ' + r.status }, fallback_deterministico: true, motivo: r.status === 401 ? 'sua sessão expirou; entre de novo na conta' : 'o servidor respondeu com erro ' + r.status };
    } catch (e) {
      return { ok: true, resultado: { ...fallbackLocal, motivo_falha: /Timeout|Abort/i.test(String(e?.name || '')) ? 'a IA passou de 100 segundos' : 'sem conexão com o servidor' }, fallback_deterministico: true, motivo: /Timeout|Abort/i.test(String(e?.name || '')) ? 'a IA passou de 100 segundos' : 'sem conexão com o servidor' };
    }
  }

  /* =========================================================================
   * 7. INTERFACE INTEGRADA EM RESEARCH > CONSELHO E NO CHAT DA ÁUREA
   * ========================================================================= */

  const uiState = {
    ativo: false,
    aba: 'finalistas', // finalistas | comparativo | evidencias | conselho | eliminadas | etapas
    tickerEvidencia: '',
    dossieId: '',
    carregando: false,
    carregandoIA: false,
    erro: '',
    aviso: '',
    input: '',
    saudeAberta: false, // v1831: Saúde da Áurea
    saudeDados: null,
    refazendo: '', // v1831: conselheiro sendo refeito
  };

  function garantirDossieAtivo(universoObj) {
    let lista = carregarDossies();
    let atual = lista.find((d) => d.id === uiState.dossieId) || lista[0];
    if (!atual) {
      atual = criarDossie({ cobertura: universoObj?.cobertura || null });
      if (universoObj) {
        atual.encontradas = universoObj.empresas.slice(0, 40).map((e) => ({ ...e, score_quant: scoreQuantitativo(e) }));
        atual.total_universo = universoObj.empresas.length;
        atual.perguntas_abertas = [
          'Quero empresas brasileiras e americanas com crescimento recorrente dos lucros nos últimos 5 anos',
          'Empresas brasileiras com ROE acima de 15% e baixa dívida',
          'Empresas americanas de tecnologia com fluxo de caixa livre positivo',
          'Empresas brasileiras que pagam dividendos consistentes e margens melhorando',
        ];
      }
      lista = [atual, ...lista];
      salvarDossies(lista);
    }
    uiState.dossieId = atual.id;
    return { lista, atual };
  }

  function atualizarDossieNaLista(dossieAtualizado) {
    const lista = carregarDossies();
    const idx = lista.findIndex((d) => d.id === dossieAtualizado.id);
    if (idx >= 0) lista[idx] = dossieAtualizado;
    else lista.unshift(dossieAtualizado);
    salvarDossies(lista);
    uiState.dossieId = dossieAtualizado.id;
  }

  function badgeStatusHtml(st) {
    const cor =
      st === STATUS_EVIDENCIA.CONFIRMADO
        ? '#10b981'
        : st === STATUS_EVIDENCIA.ESTIMADO
        ? '#38bdf8'
        : st === STATUS_EVIDENCIA.INCOMPLETO
        ? '#f59e0b'
        : st === STATUS_EVIDENCIA.IA
        ? '#c084fc'
        : '#94a3b8';
    return `<span style="display:inline-block;font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;border:1px solid ${cor}66;color:${cor};background:${cor}18">${esc(st)}</span>`;
  }

  function badgeNaturezaHtml(nat) {
    const map = {
      fato_confirmado: ['FATO CONFIRMADO', '#10b981'],
      estimativa: ['ESTIMATIVA', '#38bdf8'],
      hipotese: ['HIPÓTESE', '#f59e0b'],
      lacuna: ['LACUNA', '#94a3b8'],
    };
    const [lbl, cor] = map[nat] || map.hipotese;
    return `<span style="display:inline-block;font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;border:1px solid ${cor}66;color:${cor};background:${cor}18">${lbl}</span>`;
  }

  function badgeVereditoHtml(veredito, label) {
    const cores = {
      sustentada: '#10b981',
      parcialmente_sustentada: '#38bdf8',
      inconclusiva: '#f59e0b',
      enfraquecida: '#ef4444',
    };
    const cor = cores[veredito] || '#f59e0b';
    return `<span style="display:inline-block;font-size:11px;font-weight:700;padding:3px 10px;border-radius:999px;border:1px solid ${cor}66;color:${cor};background:${cor}18">${esc(label || 'Tese inconclusiva')}</span>`;
  }

  function renderRelatorioGestoraHtml(dossie) {
    const deb = dossie?.debate_conselho;
    const rel = deb?.relatorio_gestora;
    if (!deb || !rel) {
      return `<div style="padding:14px;border-radius:12px;background:var(--bg2,rgba(128,128,128,.06));border:1px solid var(--bd,rgba(128,128,128,.22));display:grid;gap:10px">
        <div style="font-size:13px;line-height:1.5"><b>Relatório Editorial — Padrão de Gestora (16 seções)</b><br>Execute a investigação em 4 etapas (<b>Graham</b> · <b>Descobertas Estruturais</b> · <b>Contestação de Munger</b> · <b>Mesa Redonda</b>) sobre as finalistas ou sobre uma empresa específica (ex.: <i>Meta, NVDA, WEGE3, ITUB4, O</i>).</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn s" data-inv-rodar-conselho ${uiState.carregandoIA ? 'disabled' : ''} style="background:rgba(245,158,11,.18);border:1px solid rgba(245,158,11,.55);color:var(--ac,var(--gf-amb-tx,#9a6b16))">
            ${uiState.carregandoIA ? '⏳ Investigando (4 etapas)…' : '🧠 Rodar Investigação Completa (4 Etapas)'}
          </button>
        </div>
      </div>`;
    }
    const listaHtml = (arr, vazio = 'Nenhum ponto registrado nesta rodada.') =>
      Array.isArray(arr) && arr.length
        ? `<ul style="margin:4px 0 0;padding-left:18px;font-size:12.5px;line-height:1.5">${arr.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`
        : `<p style="margin:4px 0 0;font-size:12px;opacity:.72">${esc(vazio)}</p>`;
    const bloco = (num, titulo, corpo, id = '') =>
      `<article ${id ? `id="${id}"` : ''} class="inv-sec" style="padding:12px 14px;border-radius:10px;background:var(--bg2,rgba(128,128,128,.05));border:1px solid var(--bd,rgba(128,128,128,.18))">
        <div style="font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;opacity:.7;margin-bottom:4px">${num}. ${esc(titulo)}</div>
        <div style="font-size:13px;line-height:1.55">${corpo}</div>
      </article>`;

    const descCards = Array.isArray(deb.etapa_b_descobertas) && deb.etapa_b_descobertas.length
      ? `<div style="display:grid;gap:8px;margin-top:8px">${deb.etapa_b_descobertas
          .map(
            (d) => `<div style="padding:10px;border-radius:8px;background:rgba(56,189,248,.06);border:1px solid rgba(56,189,248,.25);font-size:12px;line-height:1.45">
              <div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;margin-bottom:4px"><b>${esc(d.o_que_identificado)}</b>${badgeNaturezaHtml(d.natureza)}</div>
              <div><b>Evidência:</b> ${esc(d.evidencia)}</div>
              ${d.por_que_gera_valor ? `<div><b>Por que gera valor:</b> ${esc(d.por_que_gera_valor)}</div>` : ''}
              ${d.impacto_financeiro ? `<div><b>Impacto financeiro:</b> ${esc(d.impacto_financeiro)}</div>` : ''}
              ${d.prazo_condicao ? `<div><b>Prazo / condição:</b> ${esc(d.prazo_condicao)}</div>` : ''}
              ${d.como_invalidar ? `<div style="color:var(--gf-amb-tx,#f59e0b)"><b>Como invalidar:</b> ${esc(d.como_invalidar)}</div>` : ''}
            </div>`
          )
          .join('')}</div>`
      : '';

    const grahamDetalhes = deb.etapa_a_graham
      ? `<div style="margin-top:8px;font-size:12px;opacity:.9"><b>Modelo setorial:</b> ${esc(deb.etapa_a_graham.modelo_setorial || 'geral')}</div>
         ${deb.etapa_a_graham.pontos_fortes?.length ? `<div style="margin-top:6px;font-size:12px"><b>Pontos fortes:</b>${listaHtml(deb.etapa_a_graham.pontos_fortes)}</div>` : ''}
         ${deb.etapa_a_graham.lacunas?.length ? `<div style="margin-top:6px;font-size:12px;color:var(--gf-amb-tx,#f59e0b)"><b>Lacunas auditadas:</b>${listaHtml(deb.etapa_a_graham.lacunas)}</div>` : ''}`
      : '';

    const mungerDetalhes = deb.contestacao_munger
      ? `${deb.contestacao_munger.argumentos_contrarios?.length ? `<div style="margin-top:6px;font-size:12px"><b>Argumentos contrários:</b>${listaHtml(deb.contestacao_munger.argumentos_contrarios)}</div>` : ''}
         ${deb.contestacao_munger.premissas_frageis?.length ? `<div style="margin-top:6px;font-size:12px"><b>Premissas frágeis:</b>${listaHtml(deb.contestacao_munger.premissas_frageis)}</div>` : ''}
         ${deb.contestacao_munger.condicao_invalidacao ? `<div style="margin-top:6px;font-size:12px"><b>Invalidação objetiva:</b> ${esc(deb.contestacao_munger.condicao_invalidacao)}</div>` : ''}`
      : '';

    const mesaDetalhes = deb.etapa_d_mesa
      ? `${deb.etapa_d_mesa.concordancias?.length ? `<div style="margin-top:6px;font-size:12px"><b>Concordâncias:</b>${listaHtml(deb.etapa_d_mesa.concordancias)}</div>` : ''}
         ${deb.divergencias?.length ? `<div style="margin-top:6px;font-size:12px"><b>Divergências reais:</b><ul style="margin:4px 0 0;padding-left:18px">${deb.divergencias.map((dv) => `<li><b>${esc(dv.tema)}:</b> ${dv.lado_a ? `${esc(dv.lado_a)} vs. ${esc(dv.lado_b)} — ` : ''}${esc(dv.resumo)}</li>`).join('')}</ul></div>` : ''}
         ${deb.etapa_d_mesa.premissas_nao_comprovadas?.length ? `<div style="margin-top:6px;font-size:12px"><b>Premissas não comprovadas:</b>${listaHtml(deb.etapa_d_mesa.premissas_nao_comprovadas)}</div>` : ''}`
      : '';

    const fontesHtml = Array.isArray(deb.fontes_rastreaveis) && deb.fontes_rastreaveis.length
      ? `<div id="inv-sec-fontes" style="padding:12px 14px;border-radius:10px;background:var(--bg2,rgba(128,128,128,.05));border:1px solid var(--bd,rgba(128,128,128,.18))">
          <div style="font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;opacity:.75;margin-bottom:8px">Fontes e Rastreabilidade</div>
          <div style="display:grid;gap:6px">${deb.fontes_rastreaveis.map((f) => `<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;padding:7px 9px;border-radius:8px;background:rgba(128,128,128,.05);font-size:12px">
            <div style="min-width:0;flex:1 1 200px"><b>${esc(f.fonte)}</b><div style="font-size:11px;opacity:.76">Período: ${esc(f.periodo)} · Ref.: ${esc(f.data_referencia)}</div></div>
            <div>${badgeNaturezaHtml(f.natureza)}</div>
          </div>`).join('')}</div>
        </div>`
      : '';

    const histHtml = dossie.tese_original
      ? `<div id="inv-sec-historico" style="padding:12px 14px;border-radius:10px;background:var(--bg2,rgba(128,128,128,.05));border:1px solid var(--bd,rgba(128,128,128,.18))">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">
            <div style="font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;opacity:.75">Histórico da Tese (Original Preservada)</div>
            <button type="button" class="btn s" data-inv-revisar-tese ${uiState.carregandoIA ? 'disabled' : ''} style="font-size:11.5px;padding:4px 10px">${uiState.carregandoIA ? '⏳ Atualizando…' : '🔄 Revisitar e atualizar tese'}</button>
          </div>
          <div style="font-size:12px;line-height:1.45;margin-bottom:6px"><b>Tese original (${esc(String(dossie.tese_original.data || '').slice(0, 10))}):</b> ${badgeVereditoHtml(dossie.tese_original.veredito_evidencia, dossie.tese_original.veredito_label)}<div style="margin-top:4px;opacity:.88">${esc(dossie.tese_original.conclusao_original || dossie.tese_original.tese_em_uma_frase)}</div></div>
          ${(dossie.revisoes_tese || []).length
            ? `<div style="display:grid;gap:6px;margin-top:8px">${dossie.revisoes_tese
                .map(
                  (rv, idx) => `<div style="padding:8px 10px;border-radius:8px;background:rgba(245,197,66,.06);border:1px solid rgba(245,197,66,.22);font-size:12px">
                    <b>Revisão #${idx + 1} (${esc(String(rv.data || '').slice(0, 10))}):</b> ${badgeVereditoHtml(rv.veredito_evidencia, rv.veredito_label)}
                    ${rv.o_que_confirmou?.length ? `<div style="color:#10b981;margin-top:3px"><b>Confirmou:</b> ${rv.o_que_confirmou.map(esc).join(' · ')}</div>` : ''}
                    ${rv.o_que_falhou?.length ? `<div style="color:#ef4444;margin-top:3px"><b>Falhou:</b> ${rv.o_que_falhou.map(esc).join(' · ')}</div>` : ''}
                    ${rv.segue_inconclusivo?.length ? `<div style="opacity:.82;margin-top:3px"><b>Inconclusivo:</b> ${rv.segue_inconclusivo.map(esc).join(' · ')}</div>` : ''}
                  </div>`
                )
                .join('')}</div>`
            : '<div style="font-size:11.5px;opacity:.72">Nenhuma revisão posterior registrada ainda. Ao revisitar, a tese original continua preservada para comparação.</div>'}
        </div>`
      : '';

    return `<div class="inv-relatorio-gestora" style="display:grid;gap:10px">
      <div style="padding:14px;border-radius:12px;background:rgba(192,132,252,.07);border:1px solid rgba(192,132,252,.28)">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px">
          <span style="font-size:11px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--ac,var(--gf-amb-tx,#9a6b16))">1. RELATÓRIO DE EQUITY RESEARCH · PADRÃO DE GESTORA</span>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">${badgeVereditoHtml(rel.veredito_evidencia, rel.veredito_label)}${badgeStatusHtml(deb.rotulo_interpretacao || STATUS_EVIDENCIA.IA)}</div>
        </div>
        <h3 style="margin:2px 0 8px;font-size:16px;line-height:1.35">${esc(rel.titulo)}</h3>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="button" class="btn s" data-inv-rodar-conselho ${uiState.carregandoIA ? 'disabled' : ''} style="font-size:11.5px;padding:4px 10px">${uiState.carregandoIA ? '⏳ Investigando…' : '🧠 Reexecutar 4 Etapas'}</button>
          <button type="button" class="btn s" data-inv-revisar-tese ${uiState.carregandoIA ? 'disabled' : ''} style="font-size:11.5px;padding:4px 10px">🔄 Revisitar Tese</button>
          <button type="button" class="btn s" data-inv-aba="conselho" style="font-size:11.5px;padding:4px 10px">Debate Completo</button>
          <button type="button" class="btn s" data-inv-aba="evidencias" style="font-size:11.5px;padding:4px 10px">Matriz de Evidências</button>
        </div>
      </div>
      ${bloco(2, 'Resumo executivo', esc(rel.resumo_executivo))}
      ${bloco(3, 'A tese em uma frase', `<b>${esc(rel.tese_em_uma_frase)}</b>`)}
      ${bloco(4, 'O que está acontecendo com a empresa', esc(rel.o_que_esta_acontecendo))}
      ${bloco(5, 'O que os números revelam', esc(rel.o_que_os_numeros_revelam))}
      ${bloco(6, 'O que o mercado pode estar ignorando', `${esc(rel.o_que_o_mercado_pode_ignorar)}${descCards}`, 'inv-sec-descobertas')}
      ${bloco(7, 'Por que essa descoberta pode gerar valor', esc(rel.por_que_gera_valor))}
      ${bloco(8, 'Análise fundamentalista de Graham', `${esc(rel.analise_graham)}${grahamDetalhes}`, 'inv-sec-graham')}
      ${bloco(9, 'Contestação de Munger', `${esc(rel.contestacao_munger)}${mungerDetalhes}`, 'inv-sec-munger')}
      ${bloco(10, 'Vantagem competitiva de Helmer', esc(rel.vantagem_helmer))}
      ${bloco(11, 'Debate da Mesa Redonda', `${esc(rel.debate_mesa_redonda)}${mesaDetalhes}`, 'inv-sec-mesa')}
      ${bloco(12, 'Valuation e premissas', esc(rel.valuation_e_premissas))}
      ${bloco(13, 'Catalisadores', listaHtml(rel.catalisadores))}
      ${bloco(14, 'Riscos e invalidação', listaHtml(rel.riscos_e_invalidacao))}
      ${bloco(15, 'Indicadores que devem ser acompanhados', listaHtml(rel.indicadores_acompanhar))}
      ${bloco(16, 'Conclusão da investigação', `<div style="margin-bottom:6px">${badgeVereditoHtml(rel.veredito_evidencia, rel.veredito_label)}</div><div>${esc(rel.conclusao)}</div>`)}
      ${fontesHtml}
      ${histHtml}
    </div>`;
  }

  function renderEstudioHtml(dossie, todosDossies) {
    const cob = dossie.cobertura;
    const cobTxt = cob
      ? `${cob.descricao}`
      : 'Carregando bases CVM (Brasil) e SEC EDGAR (EUA)…';
    const selEv = uiState.tickerEvidencia || dossie.encontradas?.[0]?.chave || '';
    const empEv = (dossie.encontradas || []).find((e) => e.chave === selEv) || dossie.encontradas?.[0] || null;
    const matriz = empEv ? construirMatrizEvidencias(empEv) : [];

    const tabs = [
      ['finalistas', `Finalistas (${dossie.encontradas?.length || 0})`],
      ['relatorio', 'Relatório Gestora'],
      ['comparativo', 'Comparativo'],
      ['evidencias', 'Matriz de Evidências'],
      ['conselho', 'Debate do Conselho'],
      ['eliminadas', `Eliminadas (${dossie.eliminadas?.length || 0})`],
      ['etapas', `Etapas (${dossie.historico_etapas?.length || 0})`],
    ];

    let corpoAba = '';

    if (uiState.aba === 'finalistas') {
      if (!dossie.encontradas?.length) {
        corpoAba = `<div style="padding:14px;border-radius:10px;background:rgba(245,158,11,.08);border:1px solid rgba(245,158,11,.3);font-size:13px">Nenhuma empresa atendeu a todos os filtros simultaneamente. Clique em <b>↩ Desfazer</b> ou remova um chip de filtro acima para recuperar candidatas.</div>`;
      } else {
        corpoAba = `<div style="overflow-x:auto"><table class="inv-tab" style="width:100%;border-collapse:collapse;font-size:12px">
          <thead><tr style="border-bottom:1px solid var(--bd,rgba(128,128,128,.2));text-align:left;opacity:.8">
            <th style="padding:7px 6px">Ativo</th><th>Mkt</th><th>ROE</th><th>Mg. Líq.</th><th>Cresc. Rec.</th><th>Dív/PL</th><th>P/L</th><th>Evidência</th>
          </tr></thead><tbody>
          ${dossie.encontradas
            .slice(0, 25)
            .map(
              (e) => `<tr style="border-bottom:1px solid var(--bg2,rgba(128,128,128,.08))">
                <td class="inv-l1" style="padding:7px 6px"><b>${esc(e.ticker)}</b><div style="font-size:10px;opacity:.7;max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(e.nome)}</div></td>
                <td data-l="Mercado">${esc(e.mercado)}</td>
                <td data-l="ROE">${fmtNum(e.roe, 1, '%')}</td>
                <td data-l="Mg. Líq.">${fmtNum(e.margem_liquida, 1, '%')}</td>
                <td data-l="Cresc. Rec.">${fmtNum(e.crescimento_receita, 1, '%')}</td>
                <td data-l="Dív/PL">${fmtNum(e.divida_liq_pl, 2, 'x')}</td>
                <td data-l="P/L">${fmtNum(e.pl, 1, 'x')}</td>
                <td class="inv-l1"><button type="button" class="btn s" data-inv-ev="${esc(e.chave)}" style="font-size:11px;padding:3px 8px">Matriz</button></td>
              </tr>`
            )
            .join('')}
          </tbody></table></div>`;
      }
    } else if (uiState.aba === 'relatorio') {
      corpoAba = renderRelatorioGestoraHtml(dossie);
    } else if (uiState.aba === 'comparativo') {
      const comp = dossie.relatorio_comparativo || gerarRelatorioComparativo(dossie.encontradas);
      corpoAba = comp.length
        ? `<div style="overflow-x:auto"><table class="inv-tab" style="width:100%;border-collapse:collapse;font-size:12px">
            <thead><tr style="border-bottom:1px solid var(--bd,rgba(128,128,128,.2));text-align:left;opacity:.85">
              <th style="padding:7px 6px">Ativo</th><th>Qualidade Empresa</th><th>Qualidade Financeira</th><th>Preço da Ação</th><th>Crescimento</th><th>Atratividade</th>
            </tr></thead><tbody>
            ${comp
              .map(
                (c) => `<tr style="border-bottom:1px solid var(--bg2,rgba(128,128,128,.08));vertical-align:top">
                  <td class="inv-l1" style="padding:8px 6px"><b>${esc(c.ticker)}</b><div style="font-size:10px;opacity:.7">${esc(c.mercado)}</div></td>
                  <td class="inv-l1" data-l="Qualidade da empresa" style="padding:8px 6px">${esc(c.qualidade_empresa)}</td>
                  <td class="inv-l1" data-l="Qualidade financeira" style="padding:8px 6px">${esc(c.qualidade_financeira)}</td>
                  <td class="inv-l1" data-l="Preço da ação" style="padding:8px 6px">${esc(c.preco_acao)}</td>
                  <td class="inv-l1" data-l="Crescimento" style="padding:8px 6px">${esc(c.potencial_crescimento)}</td>
                  <td class="inv-l1" data-l="Atratividade" style="padding:8px 6px">${esc(c.atratividade)}</td>
                </tr>`
              )
              .join('')}
            </tbody></table></div>`
        : '<p style="font-size:13px;opacity:.8">Aplique uma busca para gerar o comparativo lado a lado.</p>';
    } else if (uiState.aba === 'evidencias') {
      corpoAba = empEv
        ? `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px">
            <label style="font-size:12px;opacity:.85">Empresa auditada:</label>
            <select data-inv-sel-ev style="padding:5px 8px;border-radius:8px;background:var(--bg2,rgba(128,128,128,.08));color:inherit;border:1px solid var(--bd,rgba(128,128,128,.25));font-size:12px">
              ${(dossie.encontradas || [])
                .slice(0, 20)
                .map((e) => `<option value="${esc(e.chave)}" ${e.chave === empEv.chave ? 'selected' : ''}>${esc(e.ticker)} · ${esc(e.nome)} (${esc(e.mercado)})</option>`)
                .join('')}
            </select>
          </div>
          <div style="overflow-x:auto"><table class="inv-tab" style="width:100%;border-collapse:collapse;font-size:12px">
            <thead><tr style="border-bottom:1px solid var(--bd,rgba(128,128,128,.2));text-align:left;opacity:.8">
              <th style="padding:6px">Indicador</th><th>Valor</th><th>Período</th><th>Status</th><th>Fonte / Metodologia</th>
            </tr></thead><tbody>
            ${matriz
              .map(
                (m) => `<tr style="border-bottom:1px solid var(--bg2,rgba(128,128,128,.08));vertical-align:top">
                  <td class="inv-l1" style="padding:6px"><b>${esc(m.indicador)}</b></td>
                  <td data-l="Valor" style="padding:6px">${esc(m.valor)}</td>
                  <td data-l="Período" style="padding:6px">${esc(m.periodo)}</td>
                  <td data-l="Status" style="padding:6px">${badgeStatusHtml(m.status)}</td>
                  <td class="inv-l1" data-l="Fonte / metodologia" style="padding:6px;font-size:11px;opacity:.85">${esc(m.fonte)} · ${esc(m.metodologia)}${m.limitacoes ? `<div style="color:var(--gf-amb-tx,#fbbf24);margin-top:2px">⚠ ${esc(m.limitacoes)}</div>` : ''}</td>
                </tr>`
              )
              .join('')}
            </tbody></table></div>`
        : '<p style="font-size:13px;opacity:.8">Selecione ou filtre empresas para auditar a Matriz de Evidências.</p>';
    } else if (uiState.aba === 'conselho') {
      const deb = dossie.debate_conselho;
      corpoAba = `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px">
        <span style="font-size:12px;opacity:.85">Aciona apenas os especialistas relevantes + contestação obrigatória de Munger sobre as finalistas reais.</span>
        <span style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn s" data-inv-saude-v1831 aria-expanded="${uiState.saudeAberta ? 'true' : 'false'}" style="min-height:40px">${uiState.saudeAberta ? 'Fechar Saúde da Áurea' : 'Saúde da Áurea'}</button>
        <button type="button" class="btn s" data-inv-rodar-conselho ${uiState.carregandoIA ? 'disabled' : ''} style="background:rgba(245,158,11,.18);border:1px solid rgba(245,158,11,.55);color:var(--ac,var(--gf-amb-tx,#9a6b16))">
          ${uiState.carregandoIA ? '⏳ Debatendo no Conselho…' : '🧠 Rodar Debate do Conselho'}
        </button>
        </span>
      </div>${uiState.saudeAberta ? saudeHtmlV1831(uiState.saudeDados) : ''}`;
      if (deb && deb.fallback_deterministico) {
        /* v1823: sem IA, uma linha só; os números continuam na Matriz de Evidências. */
        const mot = String(deb.motivo_falha || '').replace(/[.\s]+$/, '');
        corpoAba += `<div style="padding:12px;border-radius:10px;border:1px solid rgba(245,158,11,.45);font-size:13px;line-height:1.5">O Conselho não conseguiu analisar agora${mot ? ` (${esc(mot)})` : ''}. Toque em Rodar Debate do Conselho para refazer; os números das empresas estão na Matriz de Evidências.</div>`;
        try { corpoAba += w.DiarioConselhoFontes?.html?.(deb.fontes_conselho_v1826, []) || ''; } catch {}
      } else if (deb) {
        corpoAba += `<div style="display:grid;gap:10px">
          <div style="padding:12px;border-radius:10px;background:rgba(192,132,252,.08);border:1px solid rgba(192,132,252,.3)">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px"><b>Áurea · Síntese Estratégica</b>${badgeStatusHtml(deb.rotulo_interpretacao || STATUS_EVIDENCIA.IA)}</div>
            <p style="margin:0;font-size:13px;line-height:1.5">${esc(deb.sintese_aurea)}</p>
          </div>
          ${seloConselhoHtmlV1831(deb)}
          ${(() => { try { return w.DiarioLeituraTecnica?.html?.(deb.leitura_tecnica_v1845, deb) || ''; } catch { return ''; } })()}
          ${(deb.pareceres || [])
            .map(
              (p) => `<div style="padding:10px 12px;border-radius:10px;background:var(--bg2,rgba(128,128,128,.05));border:1px solid rgba(255,255,255,.1)">
                <div style="font-weight:700;font-size:13px;margin-bottom:4px">${esc(p.especialista)} <span style="font-weight:400;opacity:.7">· ${esc(p.foco)}</span></div>
                <p style="margin:0 0 6px;font-size:12.5px;line-height:1.45">${esc(p.leitura)}</p>
                ${p.evidencias_citadas?.length ? `<div style="font-size:11px;opacity:.8"><b>Evidências:</b> ${p.evidencias_citadas.map(esc).join(' · ')}</div>` : ''}
                ${p.lacunas?.length ? `<div style="font-size:11px;color:var(--gf-amb-tx,#fbbf24);margin-top:3px"><b>Lacunas:</b> ${p.lacunas.map(esc).join(' · ')}</div>` : ''}
                ${p.livros_citados?.length ? `<div style="font-size:11px;opacity:.85;margin-top:3px"><b>Livros:</b> ${p.livros_citados.map((l) => esc(l.obra + (l.capitulo ? ' · ' + l.capitulo : '') + (l.ideia ? ': ' + l.ideia : ''))).join(' · ')}</div>` : ''}
                ${p.postura ? `<div style="font-size:11px;opacity:.85;margin-top:3px"><b>Postura:</b> ${esc({ favoravel: 'favorável à tese', neutra: 'neutra', desfavoravel: 'contrária à tese' }[p.postura] || p.postura)}${p.ativos?.length ? ' · ' + esc(p.ativos.join(', ')) : ''}</div>` : ''}
                ${previsoesHtmlV1833(p)}
              </div>`
            )
            .join('')}
          ${revisaoHtmlV1833(deb)}
          ${faltaramHtmlV1831(deb)}
          ${rodada2HtmlV1840(deb)}
          ${
            deb.contestacao_munger
              ? `<div style="padding:10px 12px;border-radius:10px;background:rgba(239,68,68,.08);border:1px solid rgba(239,68,68,.3)">
                  <div style="font-weight:700;font-size:13px;color:#fca5a5;margin-bottom:4px">⚔️ Contestação de Munger (Inversão de Tese)</div>
                  <div style="font-size:12.5px;margin-bottom:4px"><b>Premissa mais frágil:</b> ${esc(deb.contestacao_munger.tese_mais_fragil)}</div>
                  ${deb.contestacao_munger.riscos_ocultos?.length ? `<ul style="margin:4px 0;padding-left:18px;font-size:12px">${deb.contestacao_munger.riscos_ocultos.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}
                  <div style="font-size:12px;opacity:.9"><b>Condição de invalidação:</b> ${esc(deb.contestacao_munger.condicao_invalidacao)}</div>
                </div>`
              : ''
          }
          ${
            deb.divergencias?.length
              ? `<div style="padding:10px 12px;border-radius:10px;background:rgba(245,158,11,.08);border:1px solid rgba(245,158,11,.3)">
                  <div style="font-weight:700;font-size:13px;margin-bottom:4px">⚡ Divergências entre Especialistas</div>
                  ${deb.divergencias.map((dv) => `<div style="font-size:12px;margin-bottom:6px"><b>${esc(dv.tema)}:</b> ${esc(dv.resumo)}</div>`).join('')}
                </div>`
              : ''
          }
          ${(() => { try { return w.DiarioConselhoFontes?.html?.(deb.fontes_conselho_v1826, deb.fato_vs_opiniao) || ''; } catch { return ''; } })()}
        </div>`;
      } else {
        corpoAba += '<p style="font-size:13px;opacity:.8">Clique em <b>🧠 Rodar Debate do Conselho</b> para acionar Graham, Munger, Helmer e demais especialistas relevantes sobre as finalistas atuais.</p>';
      }
      /* v1826: placar de cada conselheiro (aparelho). A conferência das leituras vencidas roda uma vez por abertura. */
      try {
        const PC = w.DiarioPlacarConselho;
        if (PC) {
          corpoAba += `<div style="margin-top:10px">${PC.html()}</div>`;
          PC.atualizar().then((n) => { if (n && uiState.aba === 'conselho') { try { montarNaTela(); } catch {} } }).catch(() => {});
        }
      } catch {}
    } else if (uiState.aba === 'eliminadas') {
      const elim = dossie.eliminadas || [];
      corpoAba = elim.length
        ? `<div style="font-size:12px;opacity:.85;margin-bottom:8px">Mostrando até 40 das ${elim.length} empresas eliminadas (${dossie.eliminadas_por_dado_ausente || 0} por dado indisponível na base).</div>
           <div style="overflow-x:auto"><table class="inv-tab" style="width:100%;border-collapse:collapse;font-size:12px">
             <thead><tr style="border-bottom:1px solid var(--bd,rgba(128,128,128,.2));text-align:left;opacity:.8"><th style="padding:6px">Ativo</th><th>Mkt</th><th>Motivo da Eliminação</th></tr></thead>
             <tbody>${elim
               .slice(0, 40)
               .map(
                 (el) => `<tr style="border-bottom:1px solid var(--bg2,rgba(128,128,128,.08))">
                   <td class="inv-l1" style="padding:6px"><b>${esc(el.ticker)}</b> · ${esc(el.nome)}</td>
                   <td data-l="Mercado">${esc(el.mercado)}</td>
                   <td class="inv-l2" data-l="Motivo da eliminação" style="color:${el.dado_ausente ? '#fbbf24' : '#fca5a5'}">${esc(el.motivo)}</td>
                 </tr>`
               )
               .join('')}</tbody></table></div>`
        : '<p style="font-size:13px;opacity:.8">Nenhuma empresa eliminada até o momento.</p>';
    } else if (uiState.aba === 'etapas') {
      const ets = dossie.historico_etapas || [];
      corpoAba = ets.length
        ? `<div style="display:grid;gap:8px">${ets
            .map(
              (et, i) => `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;border-radius:8px;background:var(--bg2,rgba(128,128,128,.06));border:1px solid rgba(255,255,255,.1)">
                <div style="font-size:12px"><b>Etapa ${et.etapa}:</b> ${esc(et.descricao)}<div style="opacity:.75;font-size:11px">${et.total_encontradas} encontradas · ${et.total_eliminadas} eliminadas</div></div>
                <button type="button" class="btn s" data-inv-restaurar="${i}" style="font-size:11px;padding:4px 8px">Restaurar</button>
              </div>`
            )
            .join('')}</div>`
        : '<p style="font-size:13px;opacity:.8">Envie o primeiro comando de investigação para iniciar o histórico de etapas.</p>';
    }

    return `<section id="aurea-inv-v1407" style="margin-top:10px;padding:14px;border-radius:14px;background:var(--card,var(--bg2,#fff));border:1px solid var(--bd,rgba(180,145,60,.35));color:var(--tx,inherit);box-shadow:0 2px 12px rgba(0,0,0,.06)">
      <header style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:10px">
        <div>
          <div style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--ac,var(--gf-amb-tx,#9a6b16));font-weight:700">ÁUREA INTELLIGENCE · INVESTIGAÇÃO DE INVESTIMENTOS</div>
          <h2 style="margin:2px 0 4px;font-size:17px">${esc(dossie.titulo || 'Nova Investigação')}</h2>
          <div style="font-size:11.5px;opacity:.8">Cobertura real: ${esc(cobTxt)}</div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
          ${todosDossies.length > 1 ? `<select data-inv-trocar-dossie aria-label="Trocar de investigação" style="padding:5px 8px;border-radius:8px;background:var(--bg2,rgba(128,128,128,.08));color:inherit;border:1px solid var(--bd,rgba(128,128,128,.25));font-size:12px;max-width:190px">
            ${todosDossies.map((d) => `<option value="${esc(d.id)}" ${d.id === dossie.id ? 'selected' : ''}>📁 ${esc(d.titulo.slice(0, 34))}${d.criado_em ? ' · ' + esc(new Date(d.criado_em).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })) : ''}</option>`).join('')}
          </select>` : ''}
          <button type="button" class="btn s" data-inv-novo style="font-size:12px">+ Nova</button>
          <button type="button" class="btn s" data-inv-desfazer ${!(dossie.historico_etapas || []).length ? 'disabled' : ''} style="font-size:12px">↩ Desfazer</button>
        </div>
      </header>

      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;align-items:center">
        <span style="font-size:11px;opacity:.75">Filtros ativos:</span>
        ${
          (dossie.filtros_ativos || []).length
            ? dossie.filtros_ativos
                .map(
                  (f) => `<span style="display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;background:rgba(245,197,66,.14);border:1px solid rgba(245,197,66,.4);font-size:11.5px;color:var(--ac,var(--gf-amb-tx,#9a6b16))">
                    ${esc(f.label)}
                    <button type="button" data-inv-rem-filtro="${esc(f.id)}" aria-label="Remover filtro" style="background:none;border:none;color:inherit;cursor:pointer;padding:0;font-weight:700">×</button>
                  </span>`
                )
                .join('')
            : '<span style="font-size:11.5px;opacity:.6">Nenhum filtro restritivo aplicado ainda</span>'
        }
      </div>

      <form data-inv-form style="display:flex;gap:8px;margin-bottom:10px">
        <input type="text" data-inv-input value="${esc(uiState.input)}" placeholder="Ex.: empresas brasileiras e americanas com lucro crescente 5 anos, ROE > 15%, baixa dívida…" style="flex:1;min-width:0;padding:10px 12px;border-radius:10px;border:1px solid var(--bd,rgba(128,128,128,.25));background:var(--bg2,rgba(128,128,128,.07));color:inherit;font-size:13px" ${uiState.carregando ? 'disabled' : ''}>
        <button type="submit" class="btn an-conselho-cta" ${uiState.carregando ? 'disabled' : ''}>${uiState.carregando ? 'Filtrando…' : 'Investigar'}</button>
      </form>

      ${
        (dossie.perguntas_abertas || []).length
          ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">
              ${dossie.perguntas_abertas
                .map(
                  (q) => `<button type="button" data-inv-sug="${esc(q)}" style="padding:5px 10px;border-radius:999px;background:var(--bg2,rgba(128,128,128,.07));border:1px solid var(--bd,rgba(128,128,128,.22));color:inherit;font-size:11.5px;cursor:pointer;text-align:left">✨ ${esc(q)}</button>`
                )
                .join('')}
            </div>`
          : ''
      }

      ${
        (dossie.mensagens || []).length
          ? `<div style="max-height:140px;overflow-y:auto;padding:8px 10px;border-radius:10px;background:var(--bg2,rgba(128,128,128,.08));border:1px solid rgba(255,255,255,.08);margin-bottom:12px;font-size:12px;display:grid;gap:6px">
              ${dossie.mensagens
                .slice(-4)
                .map(
                  (m) => `<div><b style="color:${m.papel === 'aurea' ? '#f5c542' : '#93c5fd'}">${m.papel === 'aurea' ? 'Áurea' : 'Você'}:</b> ${esc(m.texto)}</div>`
                )
                .join('')}
            </div>`
          : ''
      }

      ${uiState.aviso ? `<div role="status" data-inv-aviso style="padding:8px 10px;border-radius:8px;background:rgba(16,185,129,.12);border:1px solid rgba(16,185,129,.35);font-size:12.5px;margin-bottom:10px">${esc(uiState.aviso)}</div>` : ''}
      ${uiState.erro ? `<div style="padding:8px 10px;border-radius:8px;background:rgba(239,68,68,.12);color:#fca5a5;font-size:12px;margin-bottom:10px">${esc(uiState.erro)}</div>` : ''}

      <div data-inv-tabs style="display:flex;gap:6px;flex-wrap:wrap;border-bottom:1px solid var(--bd,rgba(128,128,128,.2));padding-bottom:8px;margin-bottom:10px">
        ${tabs
          .map(
            ([id, lbl]) => `<button type="button" data-inv-aba="${id}" style="padding:6px 10px;border-radius:8px;border:1px solid ${uiState.aba === id ? '#f5c542' : 'var(--bd,rgba(128,128,128,.22))'};background:${uiState.aba === id ? 'rgba(245,197,66,.16)' : 'transparent'};color:inherit;font-size:12px;font-weight:${uiState.aba === id ? '700' : '500'};cursor:pointer">${esc(lbl)}</button>`
          )
          .join('')}
      </div>

      <div>${corpoAba}</div>

      <p style="margin:12px 0 0;font-size:11px;opacity:.68">${esc(cob?.limitacao_cobertura || 'Bases auditadas: CVM (Brasil) e SEC EDGAR (EUA).')} Estudo informativo — não constitui recomendação de compra ou venda.</p>
    </section>`;
  }

  // v1443: com esta aba aberta, o cabeçalho do Conselho mostra o título dela (não o do Graham)
  // e o conteúdo do especialista abaixo (ex.: Levantamento automático) fica oculto até ela fechar.
  const CONSELHO_PAINEIS_V1443 = ['aurea-inv-v1407', 'data-health-v1409'];
  function cabecalhoConselhoV1443(root, ativo) {
    const d = w.document;
    const marca = 'inv';
    const main = root.querySelector('.an-main');
    let hero = root.querySelector('.an-conselho-hero');
    if (ativo) {
      if (!hero) {
        hero = d.createElement('header');
        hero.className = 'an-header an-conselho-hero';
        hero.setAttribute('data-conselho-hero-novo', '1');
        const layout = root.querySelector('.an-layout');
        if (layout) layout.parentNode.insertBefore(hero, layout);
        else root.appendChild(hero);
      } else if (!hero.hasAttribute('data-conselho-orig') && !hero.hasAttribute('data-conselho-hero-novo')) {
        hero.setAttribute('data-conselho-orig', hero.innerHTML);
      }
      hero.setAttribute('data-conselho-dono', marca);
      const html = '<span class="an-mono lg" aria-hidden="true">✦</span><div><p class="an-kicker">O CONSELHO · ÁUREA INTELLIGENCE</p><h1 id="an-title">Investigação Inteligente de Investimentos</h1><p>Empresas do Brasil (CVM) e dos EUA (SEC EDGAR) filtradas por etapas, com finalistas e evidências.</p></div>';
      if (hero.innerHTML !== html) hero.innerHTML = html;
      if (main) {
        for (const el of Array.from(main.children)) {
          if (CONSELHO_PAINEIS_V1443.includes(el.id) || el.classList.contains('an-disclaimer')) continue;
          if (!el.hasAttribute('data-conselho-oculto')) el.setAttribute('data-conselho-display', el.style.display || '');
          el.setAttribute('data-conselho-oculto', marca);
          el.style.display = 'none';
        }
      }
      return;
    }
    if (hero && hero.getAttribute('data-conselho-dono') === marca) {
      if (hero.hasAttribute('data-conselho-hero-novo')) hero.remove();
      else {
        hero.innerHTML = hero.getAttribute('data-conselho-orig') || hero.innerHTML;
        hero.removeAttribute('data-conselho-orig');
        hero.removeAttribute('data-conselho-dono');
      }
    }
    if (main) {
      for (const el of Array.from(main.querySelectorAll('[data-conselho-oculto="' + marca + '"]'))) {
        el.style.display = el.getAttribute('data-conselho-display') || '';
        el.removeAttribute('data-conselho-display');
        el.removeAttribute('data-conselho-oculto');
      }
    }
  }

  /* v1457: no celular as abas viram duas colunas e cada tabela vira uma lista com o nome do dado acima do valor. */
  const CSS_V1457 = `@media (max-width:640px){
html body #app #aurea-inv-v1407 [data-inv-tabs]{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:6px!important;overflow:visible!important;flex-wrap:wrap!important}
html body #app #aurea-inv-v1407 [data-inv-tabs]>button{width:100%!important;min-width:0!important;max-width:none!important;white-space:normal!important;padding:8px 6px!important;font-size:12.5px!important;line-height:1.25!important;margin:0!important}
html body #app #aurea-inv-v1407 table.inv-tab,html body #app #aurea-inv-v1407 table.inv-tab tbody{display:block!important;width:100%!important;min-width:0!important;max-width:100%!important}
html body #app #aurea-inv-v1407 table.inv-tab thead{display:none!important}
html body #app #aurea-inv-v1407 table.inv-tab tr{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:6px 10px!important;padding:10px 2px!important;width:100%!important}
html body #app #aurea-inv-v1407 table.inv-tab td{display:block!important;padding:0!important;min-width:0!important;max-width:none!important;width:auto!important;text-align:left!important;white-space:normal!important;overflow-wrap:anywhere!important;position:static!important;border:0!important;background:none!important}
html body #app #aurea-inv-v1407 table.inv-tab td.inv-l1{grid-column:1/-1!important}
html body #app #aurea-inv-v1407 table.inv-tab td.inv-l2{grid-column:span 2!important}
html body #app #aurea-inv-v1407 table.inv-tab td[data-l]::before{content:attr(data-l);display:block;font-size:10.5px;opacity:.65;text-transform:uppercase;letter-spacing:.03em;margin-bottom:1px}
html body #app #aurea-inv-v1407 [data-inv-trocar-dossie]{max-width:100%!important}
}`;
  function garantirCssV1457(d) {
    if (d.getElementById('aurea-inv-v1457-css')) return;
    const st = d.createElement('style');
    st.id = 'aurea-inv-v1457-css';
    st.textContent = CSS_V1457;
    (d.head || d.documentElement).appendChild(st);
  }


  /* v1647: só a aba aberta do Conselho fica marcada. Com esta tela aberta, a aba que estava
   * marcada (ex.: Duelo) perde a marca e a recebe de volta quando esta tela fecha. */
  function marcaUnicaConselho1647(bar, propria, ativo) {
    const sobrepostas = '[data-dhc-abrir],[data-inv-abrir]';
    for (const p of bar.querySelectorAll('.an-c-pill')) {
      if (p === propria || p.matches(sobrepostas)) continue;
      if (ativo) {
        if (p.classList.contains('on')) { p.classList.remove('on'); p.setAttribute('data-on-guardado', '1'); }
      } else if (p.hasAttribute('data-on-guardado') && !bar.querySelector('[data-dhc-abrir].on,[data-inv-abrir].on')) {
        p.classList.add('on'); p.removeAttribute('data-on-guardado');
      }
    }
  }

  function montarNaTela() {
    const d = w.document;
    if (!d) return;
    const root = d.getElementById('an-root');
    if (!root) return;
    garantirCssV1457(d);

    // 1) Injeta o botão "Investigação" com o MESMO layout (.an-c-pill) de Mesa Redonda e Duelo
    const conselhoBar = root.querySelector('.an-conselho-bar');
    if (conselhoBar) {
      let btn = conselhoBar.querySelector('[data-inv-abrir]');
      if (!btn) {
        btn = d.createElement('button');
        btn.type = 'button';
        btn.setAttribute('data-inv-abrir', '1');
        btn.title = 'Áurea Intelligence — Investigação Inteligente de Investimentos (BR + EUA)';
        btn.innerHTML = '<span class="an-mono sm">✦</span><span><b>Investigação</b><small>Áurea · BR + EUA</small></span>';
        conselhoBar.appendChild(btn);
      }
      btn.className = 'an-c-pill' + (uiState.ativo ? ' on' : '');
      marcaUnicaConselho1647(conselhoBar, btn, !!uiState.ativo);
    }

    // 2) Se ativo, renderiza o estúdio dentro de Research > Conselho preservando o cabeçalho/navegação
    const main = root.querySelector('.an-main');
    if (main) {
      const existente = main.querySelector('#aurea-inv-v1407');
      if (uiState.ativo) {
        /* v1533/v1541: se o usuário já está digitando dentro do estúdio, não regera o HTML pesado nem recria o DOM. */
        const focado = existente && d.activeElement && existente.contains(d.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(d.activeElement.nodeName) ? d.activeElement : null;
        if (focado) {
          if (!focado.__invAdiado) { focado.__invAdiado = 1; focado.addEventListener('blur', () => { focado.__invAdiado = 0; w.requestAnimationFrame(montarNaTela); }, { once: true }); }
        } else {
          const { lista, atual } = garantirDossieAtivo(_cacheUniverso);
          const html = renderEstudioHtml(atual, lista);
          if (existente && existente.__invHtml === html) { /* igual: não recria */ }
          else if (existente) { existente.outerHTML = html; const novo = main.querySelector('#aurea-inv-v1407'); if (novo) novo.__invHtml = html; }
          else { main.insertAdjacentHTML('afterbegin', html); const novo = main.querySelector('#aurea-inv-v1407'); if (novo) novo.__invHtml = html; }
        }
      } else if (existente) {
        existente.remove();
      }
    }
    cabecalhoConselhoV1443(root, !!uiState.ativo);
  }

  async function abrirInvestigacao(comandoInicial = '') {
    uiState.ativo = true;
    uiState.carregando = true;
    uiState.erro = '';
    montarNaTela();

    try {
      const uni = await carregarUniversoReal();
      const { atual } = garantirDossieAtivo(uni);
      if (comandoInicial) {
        const { dossie } = executarEtapaInvestigacao(atual, comandoInicial, uni);
        atualizarDossieNaLista(dossie);
      } else {
        atual.cobertura = uni.cobertura;
        if (!atual.encontradas.length && !atual.filtros_ativos.length) {
          atual.encontradas = uni.empresas.slice(0, 40).map((e) => ({ ...e, score_quant: scoreQuantitativo(e) }));
          atual.total_universo = uni.empresas.length;
        }
        atualizarDossieNaLista(atual);
      }
    } catch (e) {
      uiState.erro = 'Não foi possível carregar as bases quantitativas agora: ' + String(e?.message || e);
    } finally {
      uiState.carregando = false;
      montarNaTela();
    }
  }

  async function processarInputUsuario(texto) {
    const q = String(texto || '').trim();
    if (!q) return;
    uiState.input = '';
    uiState.carregando = true;
    uiState.erro = '';
    uiState.aviso = '';
    montarNaTela();
    try {
      const uni = await carregarUniversoReal();
      const { atual } = garantirDossieAtivo(uni);
      const cmd = interpretarComandoInvestigacao(q);
      if (cmd.acao === 'nova') {
        /* v1457: investigação ainda vazia é reaproveitada, em vez de criar outra idêntica (parecia que o botão não fazia nada). */
        const vazia = !(atual.filtros_ativos || []).length && !(atual.historico_etapas || []).length && !atual.pergunta_original;
        const novo = vazia ? atual : criarDossie({ cobertura: uni.cobertura });
        novo.cobertura = uni.cobertura;
        novo.encontradas = uni.empresas.slice(0, 40).map((e) => ({ ...e, score_quant: scoreQuantitativo(e) }));
        novo.total_universo = uni.empresas.length;
        novo.perguntas_abertas = gerarPerguntasContextuais(novo);
        atualizarDossieNaLista(novo);
        uiState.aba = 'finalistas';
        uiState.tickerEvidencia = '';
        uiState.aviso = vazia
          ? 'Esta investigação já está em branco. Escreva abaixo o que você procura e toque em Investigar.'
          : 'Nova investigação aberta, sem filtros. A anterior continua salva no seletor acima.';
      } else if (cmd.acao === 'ver_eliminadas') {
        uiState.aba = 'eliminadas';
      } else if (cmd.acao === 'debater') {
        uiState.aba = 'relatorio';
        uiState.carregandoIA = true;
        montarNaTela();
        const resp = await solicitarDebateConselho(atual, q, { estagio: 'equity_research' });
        const comTese = registrarTeseNoDossie(atual, resp.resultado, { perfisGraham: resp.perfis_graham || [] });
        atualizarDossieNaLista(comTese);
        uiState.carregandoIA = false;
      } else {
        const alvos = extrairAlvosTexto(q, uni);
        if (alvos.length && !cmd.filtros.length) {
          const foco = {
            ...atual,
            pergunta_original: atual.pergunta_original || q,
            titulo: q.slice(0, 72),
            cobertura: uni.cobertura,
            encontradas: alvos.map((e) => ({ ...e, score_quant: scoreQuantitativo(e) })),
            relatorio_comparativo: gerarRelatorioComparativo(alvos),
            mensagens: [...(atual.mensagens || []), { papel: 'usuario', texto: q, em: new Date().toISOString() }],
          };
          uiState.aba = 'relatorio';
          uiState.carregandoIA = true;
          atualizarDossieNaLista(foco);
          montarNaTela();
          const resp = await solicitarDebateConselho(foco, q, {
            estagio: 'equity_research',
            ativos: alvos.map((a) => ({ ticker: a.ticker, mercado: a.mercado })),
          });
          const comTese = registrarTeseNoDossie(foco, resp.resultado, { perfisGraham: resp.perfis_graham || [] });
          atualizarDossieNaLista(comTese);
          uiState.carregandoIA = false;
        } else {
          const { dossie } = executarEtapaInvestigacao(atual, q, uni);
          atualizarDossieNaLista(dossie);
        }
      }
    } catch (e) {
      uiState.erro = 'Erro ao processar investigação: ' + String(e?.message || e);
    } finally {
      uiState.carregando = false;
      montarNaTela();
    }
  }

  // Listeners DOM (apenas no browser)
  const doc = w.document;
  if (doc && doc.addEventListener) {
    doc.addEventListener('click', async (e) => {
      const t = e.target;
      if (t?.closest?.('[data-an-cmodo],[data-an-membro],[data-dhc-abrir]')) {
        uiState.ativo = false;
        w.requestAnimationFrame(montarNaTela);
        return;
      }
      if (t?.closest?.('[data-inv-abrir]')) {
        e.preventDefault();
        e.stopPropagation();
        if (uiState.ativo) {
          uiState.ativo = false;
          montarNaTela();
        } else {
          await abrirInvestigacao();
        }
        return;
      }
      const abaBtn = t?.closest?.('[data-inv-aba]');
      if (abaBtn) {
        uiState.aba = abaBtn.getAttribute('data-inv-aba');
        montarNaTela();
        return;
      }
      const evBtn = t?.closest?.('[data-inv-ev]');
      if (evBtn) {
        uiState.tickerEvidencia = evBtn.getAttribute('data-inv-ev');
        uiState.aba = 'evidencias';
        montarNaTela();
        return;
      }
      const sugBtn = t?.closest?.('[data-inv-sug]');
      if (sugBtn) {
        await processarInputUsuario(sugBtn.getAttribute('data-inv-sug'));
        return;
      }
      const remBtn = t?.closest?.('[data-inv-rem-filtro]');
      if (remBtn) {
        const uni = await carregarUniversoReal();
        const { atual } = garantirDossieAtivo(uni);
        atualizarDossieNaLista(removerFiltroPorId(atual, remBtn.getAttribute('data-inv-rem-filtro'), uni));
        montarNaTela();
        return;
      }
      if (t?.closest?.('[data-inv-desfazer]')) {
        await processarInputUsuario('desfazer');
        return;
      }
      if (t?.closest?.('[data-inv-novo]')) {
        await processarInputUsuario('nova investigação');
        try { w.document.querySelector('#aurea-inv-v1407 [data-inv-input]')?.focus({ preventScroll: true }); } catch {}
        return;
      }
      const restBtn = t?.closest?.('[data-inv-restaurar]');
      if (restBtn) {
        const uni = await carregarUniversoReal();
        const { atual } = garantirDossieAtivo(uni);
        atualizarDossieNaLista(restaurarEtapaDossie(atual, Number(restBtn.getAttribute('data-inv-restaurar')), uni));
        uiState.aba = 'finalistas';
        montarNaTela();
        return;
      }
      if (t?.closest?.('[data-inv-saude-v1831]')) {
        uiState.saudeAberta = !uiState.saudeAberta;
        uiState.saudeDados = null;
        montarNaTela();
        if (uiState.saudeAberta) {
          uiState.saudeDados = await carregarSaudeV1831();
          montarNaTela();
        }
        return;
      }
      const refazerBtn = t?.closest?.('[data-inv-refazer-v1831]');
      if (refazerBtn && !uiState.refazendo) {
        const id = String(refazerBtn.getAttribute('data-inv-refazer-v1831') || '');
        const uni = await carregarUniversoReal();
        const { atual } = garantirDossieAtivo(uni);
        if (!atual?.debate_conselho) return;
        uiState.refazendo = id;
        montarNaTela();
        const resp = await solicitarDebateConselho(atual, '', { estagio: 'equity_research', somente: [id] });
        atualizarDossieNaLista({ ...atual, debate_conselho: juntarParecerV1831(atual.debate_conselho, resp, id) });
        uiState.refazendo = '';
        montarNaTela();
        return;
      }
      if (t?.closest?.('[data-inv-rodada2]') && !uiState.rodada2) {
        const uni = await carregarUniversoReal();
        const { atual } = garantirDossieAtivo(uni), deb = atual?.debate_conselho;
        if (!deb) return;
        uiState.rodada2 = true; uiState.rodada2Erro = '';
        montarNaTela();
        const resp = await solicitarDebateConselho(atual, '', { estagio: 'equity_research', rodada2: true, pareceres: (deb.pareceres || []).filter((p) => p.id === 'graham' || p.id === 'munger').map((p) => ({ id: p.id, postura: p.postura || '', leitura: String(p.leitura || '').slice(0, 2200) })) });
        uiState.rodada2 = false;
        if (resp?.rodada2) atualizarDossieNaLista({ ...atual, debate_conselho: { ...deb, rodada2_v1840: resp.rodada2 } });
        else uiState.rodada2Erro = String(resp?.motivo || resp?.resultado?.motivo_falha || 'a IA não respondeu').replace(/[.\s]+$/, '');
        montarNaTela();
        return;
      }
      if (t?.closest?.('[data-inv-rodar-conselho]')) {
        const uni = await carregarUniversoReal();
        const { atual } = garantirDossieAtivo(uni);
        uiState.carregandoIA = true;
        montarNaTela();
        const resp = await solicitarDebateConselho(atual, '', { estagio: 'equity_research' });
        const comTese = registrarTeseNoDossie(atual, resp.resultado, { perfisGraham: resp.perfis_graham || [] });
        atualizarDossieNaLista(comTese);
        uiState.carregandoIA = false;
        montarNaTela();
        return;
      }
      if (t?.closest?.('[data-inv-revisar-tese]')) {
        const uni = await carregarUniversoReal(true);
        const { atual } = garantirDossieAtivo(uni);
        uiState.carregandoIA = true;
        montarNaTela();
        const resp = await solicitarDebateConselho(atual, atual.pergunta_original || '', { estagio: 'equity_research', revisao: true });
        const comRev = registrarTeseNoDossie(atual, resp.resultado, { perfisGraham: resp.perfis_graham || [], revisao: true });
        atualizarDossieNaLista(comRev);
        uiState.carregandoIA = false;
        montarNaTela();
      }
    });

    doc.addEventListener('change', (e) => {
      const t = e.target;
      if (t?.matches?.('[data-inv-trocar-dossie]')) {
        uiState.dossieId = t.value;
        uiState.tickerEvidencia = '';
        montarNaTela();
      } else if (t?.matches?.('[data-inv-sel-ev]')) {
        uiState.tickerEvidencia = t.value;
        montarNaTela();
      }
    });

    doc.addEventListener('input', (e) => {
      if (e.target?.matches?.('[data-inv-input]')) uiState.input = e.target.value;
    });

    doc.addEventListener('submit', async (e) => {
      if (e.target?.matches?.('[data-inv-form]')) {
        e.preventDefault();
        const inp = e.target.querySelector('[data-inv-input]');
        await processarInputUsuario(inp?.value || uiState.input);
      }
    });

    doc.addEventListener('diario:render', () => montarNaTela()); // v1723: no mesmo desenho; um quadro depois, piscava
    doc.addEventListener('diario:analises-render', () => montarNaTela()); // v1756: o Research troca a tela quando os dados chegam, sem diario:render; a caixa sumia até o próximo
    doc.addEventListener('click', (e) => {
      if (e.target?.matches?.('input,textarea,select,option')) return;
      if (e.target?.closest?.('#an-root')) w.requestAnimationFrame(montarNaTela);
    });
  }


  /* =========================================================================
   * 8. INTEGRAÇÃO NATIVA COM O CHAT DA ÁUREA (TraderChat / ecoPergunta)
   * ========================================================================= */

  /** Decide se uma pergunta digitada no Chat da Áurea deve acionar o Modo Investigação. */
  function sazonalComJanela(q) {
    try { const s = w.DiarioAureaDadosApp?.interpretar?.(q)?.saz; return !!s && s.tipo !== 'geral'; } catch { return false; }
  }
  function ehPerguntaInvestigacaoChat(texto, opt) {
    if (opt && (opt.imagem || opt.debate || opt.dadosPrivados)) return false;
    const q = String(texto || '').trim();
    if (q.length < 4) return false;
    const low = q.toLowerCase();
    // v1798: pergunta de sazonalidade com janela (últimos pregões do ano, um mês, Copom, eleição) é dos dados do app, não triagem de empresas.
    if (sazonalComJanela(q)) return false;
    if (w.DiarioAnalisesSalvas?.interpretar?.(q)) return false; // v1846
    if (w.DiarioMeusTrades?.interpretar?.(q)) return false; // v1838: trades do dono e checagem de risco são calculados no aparelho

    // v1543: Não intercepta ticker B3 explícito em qualquer caixa (ex.: PETR4, bbas3) ou "ticker: AAPL"
    if (/\b[a-z]{4}(?:3|4|5|6|7|8|11b?)\b/i.test(q) || /\bticker\s*:/i.test(q)) return false;
    // v1543: Não intercepta comandos explícitos de especialistas (com ou sem @) nem pedidos de análise técnica
    if (/^@?(dalio|helmer|livermore|schwartz|markowitz|graham|munger)\b/i.test(low) || /^@dow\b/i.test(low)) return false;
    if (/\b(an[aá]lise\s+t[eé]cnica|gr[aá]fico|suporte|resist[eê]ncia|fibonacci|piv[oô]|price\s+action)\b/i.test(low)) return false;

    const cmd = interpretarComandoInvestigacao(q);
    // Comandos de investigação explícitos ou busca por ações/empresas com critérios quantitativos
    const pedeBusca = /\b(quais|encontr\w*|busc\w*|list\w*|filtr\w*|mostr\w*|selecion\w*|investig\w*|mant\w*|reduz\w*)\b/i.test(low);
    const citaEmpresas = /\b(a[cç][oõ]es|empresas?|companhias?|ativos?|pap[eé]is)\b/i.test(low);

    if (/^\/investigar\b/i.test(low)) return true;
    if (cmd.acao === 'filtrar' && (pedeBusca || citaEmpresas || cmd.filtros.length >= 2)) return true;
    if (cmd.acao === 'filtrar' && cmd.filtros.some((f) => f.id !== 'mercado' && f.id !== 'setor')) return true;

    // Se já existe um dossiê com filtros ativos, aceita comandos de controle no chat
    const lista = carregarDossies();
    const recente = dossieRecenteChat(lista);
    const temAtivo = Boolean(recente?.filtros_ativos?.length);
    if (temAtivo && ['desfazer', 'remover_filtro', 'ver_eliminadas'].includes(cmd.acao)) return true;
    // v1435: "Conselho, analise as finalistas" leva a lista curta ao Conselho.
    if (temAtivo && recente.encontradas?.length && ehPedidoDebateChat(low)) return true;

    return false;
  }

  /** v1435: último dossiê usado nas últimas 12 h (o chat não herda filtros de dias atrás). */
  function dossieRecenteChat(lista, agora = Date.now()) {
    let melhor = null;
    let tMelhor = -Infinity;
    for (const d of Array.isArray(lista) ? lista : []) {
      const t = Date.parse(d?.atualizado_em || d?.criado_em || '');
      if (Number.isFinite(t) && agora - t <= DOSSIE_VALIDADE_MS && t > tMelhor) {
        melhor = d;
        tMelhor = t;
      }
    }
    return melhor;
  }

  /** v1435: pedido para o Conselho analisar a lista que está na tela. */
  function ehPedidoDebateChat(low) {
    const t = String(low || '').toLowerCase();
    if (/^debater\b/.test(t)) return true;
    if (!/\b(conselho|especialistas|graham|munger|helmer)\b/.test(t)) return false;
    return /(finalist|lista|dessas|desses|delas|deles|essas|esses|estas|estes|elas|eles|empresas|a[cç][oõ]es|compar|avali|analis|debat|opini|acha)/.test(t);
  }

  /**
   * v1435: pergunta que abre uma triagem nova ("quais as empresas que mais cresceram").
   * Frases de continuação ("dessas", "só", "agora", "e ...") filtram a lista anterior.
   */
  function ehPerguntaDeAbertura(texto) {
    const low = String(texto || '').trim().toLowerCase();
    if (!low) return false;
    if (/^\/investigar\b/.test(low)) return true;
    const continua =
      /^(e|mas|s[oó]|somente|apenas|agora|tamb[eé]m|mant\w*|filtr\w*|tir\w*|remov\w*|exclu\w*|reduz\w*|ordene|top)\b/.test(low) ||
      /\b(dessas|desses|destas|destes|delas|deles|nessa\s+lista|dessa\s+lista|da\s+lista|entre\s+(elas|eles|essas|esses)|que\s+sobraram|restantes)\b/.test(low);
    if (continua) return false;
    const abre = /^(quais|qual|quem|que\s+empresas|me\s+(mostr\w*|d[eê]|traga|lista\w*|indiqu\w*)|mostr\w*|list\w*|encontr\w*|busqu\w*|procur\w*|ach\w*|quero|gostaria)\b/.test(low);
    const citaEmpresas = /\b(a[cç][oõ]es|empresas?|companhias?|pap[eé]is)\b/.test(low);
    return abre && citaEmpresas;
  }

  const dataBr = (iso) => {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : 'data n/d';
  };

  /** Formata a resposta do Dossiê no contrato nativo do Chat da Áurea (ECO.l). */
  function montarRespostaChatAurea(dossie, cmd) {
    const cob = dossie.cobertura;
    const filtros = dossie.filtros_ativos || [];
    const filtrosTxt = filtros.length ? filtros.map((f) => f.label).join(' · ') : 'Sem filtros restritivos';
    const ordem = filtros.find((f) => f.id === 'ordem');
    const top = (dossie.encontradas || []).slice(0, 10);
    const n = (dossie.encontradas || []).length;
    const nBr = (dossie.encontradas || []).filter((e) => e.mercado === 'BR').length;

    const linhasEmpresas = top.map((e, idx) => {
      const m = [];
      const sinal = (v) => (v > 0 ? '+' : '') + fmtNum(v, 1, '%');
      if (ordem?.campo === 'cagr_lucro_5a' && e.cagr_lucro_5a != null) m.push(`Lucro ${sinal(e.cagr_lucro_5a)} ao ano em 5 anos`);
      if (e.crescimento_receita != null) m.push(`Receita ${sinal(e.crescimento_receita)}${e.crescimento_receita_base ? ` (${e.crescimento_receita_base})` : ' a.a.'}`);
      if (ordem?.campo !== 'cagr_lucro_5a' && e.mercado === 'BR' && e.transicoes_lucro_avaliadas) m.push(`lucro subiu em ${e.anos_lucro_crescente} de ${e.transicoes_lucro_avaliadas} anos`);
      if (e.mercado === 'US' && e.eps_growth_yoy != null) m.push(`LPA no último ano ${sinal(e.eps_growth_yoy)}`);
      if (e.roe != null) m.push(`ROE ${fmtNum(e.roe, 1, '%')}`);
      if (e.margem_liquida != null) m.push(`margem líquida ${fmtNum(e.margem_liquida, 1, '%')}`);
      if (e.divida_liq_pl != null) m.push(`dívida líq./PL ${fmtNum(e.divida_liq_pl, 2, 'x')}`);
      if (e.pl != null) m.push(`P/L ${fmtNum(e.pl, 1, 'x')}`);
      const pj = e.mercado === 'BR' && n <= 40 ? precoJustoEmpresa(e) : null;
      if (pj) m.push(`preço R$ ${fmtNum(pj.preco, 2)} · justo R$ ${fmtNum(pj.justo, 2)} (${pj.desconto > 0 ? fmtNum(pj.desconto, 0, '%') + ' abaixo do justo' : fmtNum(-pj.desconto, 0, '%') + ' acima do justo'})`);
      if (e.lucro_ult != null && e.lucro_ult < 0) m.push('prejuízo no último ano');
      return `${idx + 1}. ${e.ticker} (${e.mercado === 'BR' ? 'B3' : 'EUA'}) — ${e.nome}: ${m.join(' · ') || 'dados parciais na base'}`;
    });

    const fonteTxt =
      `Fonte: balanços anuais da CVM (base de ${dataBr(cob?.data_br)}, exercícios ${cob?.periodo_br || 'n/d'})` +
      ` e 10-K da SEC (base de ${dataBr(cob?.data_us)}); preços, P/L e ROIC do Screener do app${cob?.data_screener ? ` (${dataBr(cob.data_screener)})` : ''}` +
      (filtros.some((f) => f.id === 'preco_justo') ? '; preço justo = o mesmo dos Rankings.' : '.');

    const explicacao = [
      `Filtros (${filtros.length}): ${filtrosTxt}.`,
      ...(linhasEmpresas.length
        ? linhasEmpresas
        : ['Nenhuma empresa passou em todos os filtros. Escreva "desfazer" ou "remover filtro de ..." para soltar um critério.']),
      ...(n > top.length ? [`Mostrando ${top.length} de ${n}. Peça "top 5" para encurtar a lista.`] : []),
      fonteTxt,
    ];

    const avisoElim =
      dossie.eliminadas_por_dado_ausente > 0
        ? `${dossie.eliminadas_por_dado_ausente} empresa(s) saíram por falta de dado na base em algum critério (peça "ver eliminadas"). `
        : '';

    return {
      titulo: `Triagem do Research · ${n} ${n === 1 ? 'empresa' : 'empresas'}`,
      resumo:
        n > 0
          ? `Encontrei ${n} de ${dossie.total_universo} empresas (${nBr} da B3 e ${n - nBr} dos EUA)${ordem ? ', da que mais cresceu para a que menos cresceu' : ''}. Faça a próxima pergunta para filtrar esta lista; quando estiver curta, peça "Conselho, analise as finalistas".`
          : `Nenhuma empresa ficou depois dos filtros (${filtrosTxt}). Escreva "desfazer" ou remova um critério.`,
      explicacao,
      contraponto:
        avisoElim +
        'Crescimento passado não garante crescimento futuro. Nos EUA a base compacta da SEC não traz a série de 5 anos de lucro, então o lucro é lido pelo LPA do último ano.',
      o_que_observar: (dossie.perguntas_abertas || []).map((sug) => `Próxima pergunta possível: ${sug}`),
      fontes: ['CVM DFP (dados-publicos/cvm-historico.json)', 'SEC EDGAR 10-K (dados-publicos/sec-fundamentos.json)', 'Screeners Quant BR/EUA (Cloudflare Edge)'],
    };
  }

  /* v1831: selo de cada rodada: quem respondeu, quanto tempo e com quantas empresas; ou por que não saiu. */
  function seloConselhoTextoV1831(r) {
    const d = r?.diag_v1831;
    const ub = r?.ultima_boa_v1831;
    const dataTxt = (iso) => { try { return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };
    const linhas = [];
    if (ub) linhas.push(`A rodada de agora não saiu${ub.motivo_nova ? ` (${String(ub.motivo_nova).replace(/[.\s]+$/, '')})` : ''}. Esta é a última análise com IA, de ${dataTxt(ub.data)}.`);
    if (d && Array.isArray(d.partes) && d.partes.length) {
      const ok = d.partes.filter((p) => p.ok).length;
      const modelos = [...new Set([d.sintese?.modelo, ...d.partes.map((p) => p.modelo)].filter(Boolean))].slice(0, 2).join(', ');
      linhas.push(`Analisado por IA${modelos ? ' · ' + modelos : ''} · ${Math.round((d.ms || 0) / 1000)} s · ${ok} de ${d.partes.length} conselheiros${d.empresas ? ` · ${d.empresas_lidas || 0} de ${d.empresas} empresas com ficha completa` : ''}${d.sintese && !d.sintese.ok ? ' · síntese da Áurea não saiu' : ''}.`);
    }
    return linhas;
  }
  function seloConselhoHtmlV1831(deb) {
    const linhas = seloConselhoTextoV1831(deb);
    if (!linhas.length) return '';
    return `<div role="status" style="padding:8px 12px;border-radius:10px;border:1px solid var(--gf-bd,rgba(128,128,128,.3));font-size:12px;line-height:1.45;color:var(--gf-tx2,inherit)">${linhas.map(esc).join('<br>')}</div>`;
  }
  /* v1833: o que cada conselheiro espera, até quando e o que provaria que errou; e a frase que contradiz a conta do app. */
  const ESPERA_V1833 = { acima_do_ibov: 'render mais que o Ibovespa', abaixo_do_ibov: 'render menos que o Ibovespa', sem_vantagem: 'nenhuma vantagem clara contra o Ibovespa' };
  function previsoesHtmlV1833(p) {
    const l = (p?.previsoes || []).filter((x) => ESPERA_V1833[x.espera]);
    return (l.length ? `<div style="font-size:12px;margin-top:6px;line-height:1.45"><b>O que espera</b>${l.map((x) => `<div style="margin-top:3px">${esc(x.ticker)}: ${ESPERA_V1833[x.espera]}${x.espera === 'sem_vantagem' ? '' : ` em ${x.prazo_pregoes === 20 ? '20' : '60'} pregões`}.${x.porque ? ' ' + esc(x.porque) : ''}${x.confirma ? ` <b>Confirma:</b> ${esc(x.confirma)}` : ''}${x.invalida ? ` <b>Errou se:</b> ${esc(x.invalida)}` : ''}</div>`).join('')}</div>` : '')
      + (p?.revisao?.length ? `<div style="font-size:12px;margin-top:6px;line-height:1.45;color:var(--gf-amb-tx,#fbbf24)"><b>Revisão do app:</b> ${p.revisao.map(esc).join(' ')}</div>` : '');
  }
  /* v1840: segunda rodada. Só aparece a discordância que sobrou e o que a resolveria; ponto aceito vira correção. */
  function rodada2HtmlV1840(deb) {
    const ids = new Set((deb?.pareceres || []).filter((p) => String(p.leitura || '').length > 60).map((p) => p.id)), r = deb?.rodada2_v1840;
    if (!ids.has('graham')) return '';
    const cx = (c) => `<section aria-label="Segunda rodada" style="padding:12px;border-radius:12px;background:var(--gf-l2,rgba(128,128,128,.06));border:1px solid var(--gf-bd,rgba(128,128,128,.25));font-size:12.5px;line-height:1.5"><b style="font-size:13px">Segunda rodada: Munger contra Graham</b>${c}</section>`;
    const bt = (t) => `<div style="margin-top:8px"><button type="button" class="btn s" data-inv-rodada2 ${uiState.rodada2 ? 'disabled' : ''} style="min-height:40px">${uiState.rodada2 ? 'Debatendo, até 1 minuto…' : t}</button></div>`;
    if (!r) return cx(`<div style="margin-top:4px;color:var(--gf-tx2,inherit)">Munger ataca o ponto mais fraco da leitura do Graham, e Graham responde com número. Fica só o que continuar em aberto.</div>${uiState.rodada2Erro ? `<div role="status" style="margin-top:6px">Não saiu: ${esc(uiState.rodada2Erro)}.</div>` : ''}${bt('Fazer a segunda rodada')}`);
    if (r.sem_ataque) return cx('<div style="margin-top:4px">Munger não achou ponto fraco que os dados sustentem. A leitura do Graham fica como está.</div>');
    const item = (t, l) => `<div style="margin-top:10px;padding-top:8px;border-top:1px solid var(--gf-bd,rgba(128,128,128,.2))"><b>${esc(t)}</b>${l.filter((x) => x[1]).map((x) => `<div style="margin-top:3px"><b>${x[0]}:</b> ${esc(x[1])}</div>`).join('')}</div>`;
    return cx(((r.discordancias || []).map((d) => item(d.ticker + ' · continuam em desacordo', [['Ponto atacado', d.afirmacao], ['Munger', d.munger], ['Graham', d.graham], ['O que resolve', d.resolve]])).join('') || '<div style="margin-top:4px">Não sobrou discordância.</div>')
      + (r.correcoes || []).map((d) => item(d.ticker + ' · Graham aceitou e corrigiu', [['Munger', d.ataque], ['Correção', d.correcao]])).join('')
      + `<div style="margin-top:8px;color:var(--gf-tx2,inherit);font-size:12px">Texto de IA${r.modelo ? ' (' + esc(r.modelo) + ')' : ''}, com os números conferidos pelo app.</div>`);
  }
  function revisaoHtmlV1833(deb) {
    const l = deb?.revisao || [];
    return l.length ? `<div style="padding:10px 12px;border-radius:10px;border:1px solid var(--gf-bd,rgba(255,255,255,.12));font-size:12px;line-height:1.45"><b>Revisão da Áurea</b>${l.map((x) => `<div style="margin-top:3px"><b>${esc(x.conselheiro)}:</b> ${esc(x.erro)}${x.certo ? ' O certo: ' + esc(x.certo) : ''}</div>`).join('')}</div>` : '';
  }
  function faltaramHtmlV1831(deb) {
    const f = Array.isArray(deb?.conselheiros_sem_resposta) ? deb.conselheiros_sem_resposta : [];
    if (!f.length) return '';
    return f
      .map((x) => `<div style="padding:10px 12px;border-radius:10px;border:1px dashed var(--gf-bd,rgba(128,128,128,.35));display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
        <span style="font-size:12.5px"><b>${esc(x.especialista || x.id)}</b> não respondeu${x.motivo ? ` (${esc(x.motivo)})` : ''}.</span>
        <button type="button" class="btn s" data-inv-refazer-v1831="${esc(x.id)}" ${uiState.refazendo ? 'disabled' : ''} style="min-height:40px">${uiState.refazendo === x.id ? 'Refazendo…' : 'Tentar de novo'}</button>
      </div>`)
      .join('');
  }
  /* v1831: Saúde da Áurea: rodadas dos últimos 7 dias, quantas com IA e por que as outras falharam. */
  function saudeHtmlV1831(sd) {
    const box = (c) => `<div style="margin:0 0 12px;padding:12px;border-radius:12px;background:var(--gf-l2,rgba(128,128,128,.06));border:1px solid var(--gf-bd,rgba(128,128,128,.25));font-size:12.5px;line-height:1.5">${c}</div>`;
    if (!sd) return box('Lendo o registro…');
    if (sd.erro) return box(esc(sd.erro));
    const sim = (v) => (v ? 'sim' : 'não');
    const res = sd.reservas || {};
    const reservas = [['Cloudflare', res.cloudflare], ['Mistral', res.mistral], ['Groq', res.groq], ['OpenRouter', res.openrouter], ['MaiToken', res.maitoken]].map(([n, v]) => `${n}: ${sim(v)}`).join(' · ');
    const dt = (iso) => { try { return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };
    const topo = sd.total
      ? `<b>Últimos 7 dias:</b> ${sd.total} rodada(s), <b style="font-variant-numeric:tabular-nums">${sd.pct_com_ia}%</b> com IA e ${sd.pct_completas}% completas (todos os conselheiros e a síntese).${sd.ms_mediano ? ` Tempo típico: ${Math.round(sd.ms_mediano / 1000)} s.` : ''}`
      : '<b>Últimos 7 dias:</b> nenhuma rodada registrada ainda. O registro começa na próxima rodada do Conselho.';
    const motivos = (sd.motivos || []).length ? `<div style="margin-top:6px"><b>Por que falhou:</b> ${sd.motivos.map((m) => `${esc(m.motivo)} (${m.n})`).join(' · ')}</div>` : '';
    const modelos = (sd.modelos || []).length ? `<div style="margin-top:4px"><b>Quem respondeu:</b> ${sd.modelos.map((m) => `${esc(m.modelo)} (${m.n})`).join(' · ')}</div>` : '';
    const ult = (sd.ultimas || []).length
      ? `<div style="margin-top:6px"><b>Últimas rodadas:</b><ul style="margin:4px 0 0;padding-left:18px">${sd.ultimas.slice(0, 6).map((u) => `<li style="font-variant-numeric:tabular-nums">${esc(dt(u.ts))} · ${u.com_ia ? `com IA, ${u.ok} de ${u.pedidos} conselheiros${u.sintese ? '' : ', sem síntese'}` : 'sem IA' + (u.motivo ? ` (${esc(u.motivo)})` : '')} · ${Math.round((u.ms || 0) / 1000)} s</li>`).join('')}</ul></div>`
      : '';
    const cfg = `<div style="margin-top:6px;color:var(--gf-tx2,inherit)">Chave própria da Áurea no Google: ${sim(sd.chave_propria)}. Reservas: ${reservas}.</div>`;
    return box(topo + motivos + modelos + ult + cfg);
  }
  async function carregarSaudeV1831() {
    try {
      try { if (typeof tok === 'function') await tok(); } catch {}
      const token = getToken();
      if (!token) return { erro: 'Entre na sua conta para ver a Saúde da Áurea.' };
      const r = await fetch(SCREENERS_BASE + '/v1/aurea-saude', { headers: { Authorization: 'Bearer ' + token }, ...(typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? { signal: AbortSignal.timeout(15000) } : {}) });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j?.ok) return { erro: j?.erro || 'O registro não respondeu agora.' };
      return j;
    } catch { return { erro: 'O registro não respondeu agora.' }; }
  }
  /* v1831: junta o parecer refeito de um conselheiro ao debate que já está na tela. */
  function juntarParecerV1831(deb, resp, id) {
    if (!deb || !resp) return deb;
    const novos = Array.isArray(resp.pareceres) ? resp.pareceres.filter((p) => p?.id === id) : [];
    if (!novos.length) {
      const mot = resp.motivo || resp.diag?.motivo || '';
      return { ...deb, conselheiros_sem_resposta: (deb.conselheiros_sem_resposta || []).map((x) => (x.id === id ? { ...x, motivo: mot || x.motivo } : x)) };
    }
    const pareceres = [...(deb.pareceres || []).filter((p) => p.id !== id), ...novos];
    const partes = (deb.diag_v1831?.partes || []).map((p) => (p.id === id ? { ...p, ok: true, modelo: resp.diag?.partes?.[0]?.modelo || p.modelo, motivo: '' } : p));
    return { ...deb, pareceres, especialistas_acionados: pareceres.map((p) => p.id), conselheiros_sem_resposta: (deb.conselheiros_sem_resposta || []).filter((x) => x.id !== id), ...(deb.diag_v1831 ? { diag_v1831: { ...deb.diag_v1831, partes } } : {}) };
  }

  /** v1435: debate do Conselho formatado para o chat. */
  function montarRespostaDebateChat(dossie, out) {
    const r = out?.resultado || {};
    /* v1826: consenso das corretoras, CVM, imprensa, Focus e livros consultados, em linhas para o chat. */
    const linhasFontes1826 = (x) => { try { const g = typeof window !== 'undefined' ? window : globalThis; return g.DiarioConselhoFontes?.linhasChat?.(x?.fontes_conselho_v1826) || []; } catch { return []; } };
    const t = (x) => (typeof x === 'string' ? x : x && typeof x === 'object' ? Object.values(x).filter((v) => typeof v === 'string' && v.trim()).join(' — ') : '');
    const analisadas = (dossie.encontradas || []).slice(0, 8).map((e) => e.ticker);
    /* v1823: sem IA, uma linha diz que falhou e ficam só os números, sem repetir o mesmo parágrafo em cada seção. */
    if (out?.fallback_deterministico || r.fallback_deterministico) {
      const motivo = String(out?.motivo || r.motivo_falha || '').replace(/[.\s]+$/, '');
      const nums = [...(r.comparativo_dimensoes || []).slice(0, 8).map((c) => `${c.ticker}: ${c.qualidade_financeira} · ${c.preco_acao}`), ...linhasFontes1826(r)];
      return {
        titulo: `Áurea · Conselho sem resposta (${analisadas.length ? analisadas.join(', ') : 'lista curta'})`,
        resumo: `O Conselho não conseguiu analisar agora${motivo ? ` (${motivo})` : ''}. Pergunte de novo para refazer; abaixo ficam só os números das empresas.`,
        explicacao: nums.length ? nums : analisadas.length ? [`Empresas: ${analisadas.join(', ')}.`] : [],
        contraponto: '',
        o_que_observar: [],
      };
    }
    const pareceres = (Array.isArray(r.pareceres) ? r.pareceres : []).map((p) => `${p.especialista || p.id}: ${t(p.leitura)}${p.livros_citados?.length ? ` (livros: ${p.livros_citados.map((l) => l.obra + (l.capitulo ? ', ' + l.capitulo : '')).join('; ')})` : ''}`).filter((x) => x.length > 4);
    const fatoOp = (Array.isArray(r.fato_vs_opiniao) ? r.fato_vs_opiniao : []).map((x) => `Fato × opinião · ${x.ticker}: ${x.leitura}`);
    const cm = r.contestacao_munger || {};
    const munger = [cm.tese_mais_fragil && `Munger contesta: ${cm.tese_mais_fragil}`, cm.condicao_invalidacao && `A tese cai se: ${cm.condicao_invalidacao}`]
      .filter(Boolean)
      .join(' ');
    const observar = [
      ...(Array.isArray(r.divergencias) ? r.divergencias.map((d) => `Divergência: ${t(d.resumo ? { a: d.tema, b: d.resumo } : d)}`) : []),
      ...(Array.isArray(r.riscos_nao_resolvidos) ? r.riscos_nao_resolvidos.map((x) => `Risco em aberto: ${t(x)}`) : []),
      ...(Array.isArray(cm.riscos_ocultos) ? cm.riscos_ocultos.map((x) => `Risco oculto: ${t(x)}`) : []),
    ].filter((x) => x.length > 12);
    /* v1831: Investigação estruturada montada só por código (a parte da IA não saiu) não entra no chat: são frases de modelo. */
    const inv = r.investigacao_estruturada_local ? null : r.investigacao_estruturada || null;
    const blocosInv = [];
    if (inv) {
      if (inv.pergunta_central) blocosInv.push(`1. Pergunta central: ${inv.pergunta_central}`);
      if (inv.o_que_aconteceu) blocosInv.push(`2. O que aconteceu: ${inv.o_que_aconteceu}`);
      if (Array.isArray(inv.evidencias_numeros) && inv.evidencias_numeros.length) {
        blocosInv.push('3. Evidências e números: ' + inv.evidencias_numeros.slice(0, 6).map((e) => `${e.dado}: ${e.valor} [${e.classificacao} · ${e.fonte}, ${e.data_referencia}]`).join(' | '));
      }
      if (inv.expectativa_mercado) blocosInv.push(`4. O que o mercado esperava: ${inv.expectativa_mercado}`);
      if (inv.surpresa) blocosInv.push(`5. Onde está a surpresa: ${inv.surpresa}`);
      if (inv.transmissao_mercados?.mecanismo) {
        const tr = inv.transmissao_mercados;
        const ativosTxt = Array.isArray(tr.ativos_verificados) && tr.ativos_verificados.length
          ? ' (' + tr.ativos_verificados.map((a) => `${a.ativo}: ${a.comportamento}`).join('; ') + ')'
          : '';
        blocosInv.push(`6. Transmissão entre mercados: ${tr.mecanismo}${ativosTxt}. ${tr.correlacao_vs_causalidade || ''}`.trim());
      }
      if (inv.precificacao?.ja_precificado) {
        blocosInv.push(`7. O que já está precificado: ${inv.precificacao.ja_precificado} ${inv.precificacao.espaco_surpresa || ''}`.trim());
      }
      if (inv.evidencias_contrarias?.argumentos_contrarios?.length) {
        blocosInv.push(`8. Evidências contrárias e alternativas: ${inv.evidencias_contrarias.argumentos_contrarios.slice(0, 3).join(' | ')}`);
      }
      if (inv.conclusao_fundamentada) blocosInv.push(`9. Conclusão fundamentada: ${inv.conclusao_fundamentada}`);
      if (inv.avaliacao_qualidade) {
        const aq = inv.avaliacao_qualidade;
        blocosInv.push(`10. Avaliação da investigação — Grau de confiança: ${aq.grau_confianca} | Qualidade das evidências: ${aq.qualidade_evidencias} | Principal evidência favorável: ${aq.principal_evidencia_favoravel} | Principal risco da tese: ${aq.principal_risco_tese} | O que ainda falta descobrir: ${(aq.o_que_falta_descobrir || []).join('; ')}`);
      }
    }
    return {
      titulo: inv?.pergunta_central ? `Áurea · Investigação (${analisadas.length ? analisadas.join(', ') : 'Macro & Fundamentos'})` : `Conselho · lista curta (${analisadas.length})`,
      /* v1831: o resumo é a síntese do Conselho; os pareceres vêm antes da Investigação estruturada. */
      resumo: [...seloConselhoTextoV1831(r).slice(0, r.ultima_boa_v1831 ? 1 : 0), t(r.sintese_aurea) || inv?.conclusao_fundamentada || 'O Conselho analisou a lista curta.'].join(' '),
      explicacao: [
        ...(analisadas.length ? [`Empresas analisadas: ${analisadas.join(', ')}${(dossie.encontradas || []).length > 8 ? ` (as 8 primeiras de ${(dossie.encontradas || []).length})` : ''}.`] : []),
        ...pareceres,
        ...(Array.isArray(r.conselheiros_sem_resposta) ? r.conselheiros_sem_resposta.map((x) => `${x.especialista || x.id} não respondeu${x.motivo ? ` (${x.motivo})` : ''}; em Research › Conselho dá para refazer só ele.`) : []),
        ...blocosInv,
        ...fatoOp,
        ...linhasFontes1826(r),
        ...seloConselhoTextoV1831(r).slice(r.ultima_boa_v1831 ? 1 : 0),
      ],
      contraponto: munger || (inv?.evidencias_contrarias?.condicao_invalidacao ? `Invalidação da tese: ${inv.evidencias_contrarias.condicao_invalidacao}` : ''),
      o_que_observar: [
        ...(inv?.avaliacao_qualidade?.o_que_falta_descobrir || []).map((x) => `Falta descobrir: ${x}`),
        ...observar,
      ].slice(0, 8),
      ...(r.leitura_tecnica_v1845?.length ? { leitura_tecnica_v1845: r.leitura_tecnica_v1845 } : {}),
      ...(inv ? { investigacao_estruturada: inv } : {}),
    };
  }

  /** v1435: ECO é `const` global do núcleo; não fica em window. */
  function ecoChat() {
    try {
      // eslint-disable-next-line no-undef
      if (typeof ECO !== 'undefined' && ECO) return ECO;
    } catch {}
    return w.ECO || null;
  }

  function conectarBridgeChatAurea() {
    if (typeof w.ecoPergunta !== 'function' || w.ecoPergunta._inv1407Wrapped) return;
    const original = w.ecoPergunta;
    const wrapped = async function ecoPerguntaInvestigacaoV1407(e, opt) {
      const q = String((opt && opt.pergunta) || e || '').trim();
      if (!ehPerguntaInvestigacaoChat(q, opt)) {
        return original.apply(this, arguments);
      }
      const eco = ecoChat();
      if (!eco || eco.busy) return original.apply(this, arguments);

      eco.busy = 1;
      eco.err = '';
      eco.rascunho = '';
      eco.rota = { id: 'graham', tickers: [], motivo: 'Triagem pela base do Research' };
      try { w.ecoPaint?.(); } catch {}

      try {
        const uni = await carregarUniversoReal();
        const limpo = q.replace(/^\/investigar\s*/i, '');
        const lista = carregarDossies();
        let atual = dossieRecenteChat(lista);
        const cmd = interpretarComandoInvestigacao(limpo);
        let resposta;
        let tickers = [];
        if (atual && cmd.acao !== 'filtrar' && ehPedidoDebateChat(limpo.toLowerCase())) {
          // Lista curta → Conselho (Graham, Munger e outros) analisa só as finalistas.
          eco.rota = { id: 'graham', tickers: [], motivo: 'Conselho analisa a lista curta' };
          try { w.ecoPaint?.(); } catch {}
          const out = await solicitarDebateConselho(atual, limpo);
          atual = { ...atual, debate_conselho: out?.resultado || null, atualizado_em: new Date().toISOString() };
          atualizarDossieNaLista(atual);
          resposta = montarRespostaDebateChat(atual, out);
          tickers = (atual.encontradas || []).slice(0, 5).map((x) => x.ticker);
        } else {
          if (!atual || (cmd.acao === 'filtrar' && ehPerguntaDeAbertura(limpo))) {
            atual = criarDossie({ perguntaOriginal: limpo, cobertura: uni.cobertura });
          }
          uiState.dossieId = atual.id;
          const { dossie, comando } = executarEtapaInvestigacao(atual, limpo, uni);
          resposta = montarRespostaChatAurea(dossie, comando);
          atualizarDossieNaLista(dossie);
          tickers = dossie.encontradas.slice(0, 5).map((x) => x.ticker);
        }

        eco.l.push({
          id: Date.now().toString(36),
          q,
          em: new Date().toISOString(),
          r: resposta,
          por: 'graham',
          modo: w.DiarioAureaUI?.modoConselho?.() || 'objetivo',
          motivo: 'Triagem pela base do Research (CVM e SEC)',
          tickers,
          privado: false,
          livros: false,
        });
        eco.l = eco.l.slice(-20);
        try { w.ecoSalva?.(); } catch {}
      } catch (err) {
        eco.err = 'Não consegui fazer a triagem agora: ' + String(err?.message || err);
      } finally {
        eco.busy = 0;
        eco.rota = null;
        try { w.ecoPaint?.(); } catch {}
      }
    };
    wrapped._inv1407Wrapped = true;
    w.ecoPergunta = wrapped;
  }

  if (doc && doc.addEventListener) {
    doc.addEventListener('DOMContentLoaded', () => {
      conectarBridgeChatAurea();
      setTimeout(conectarBridgeChatAurea, 600);
    });
    doc.addEventListener('diario:render', conectarBridgeChatAurea);
    conectarBridgeChatAurea();
  }

  return Object.freeze({
    versao: VERSAO,
    STATUS_EVIDENCIA,
    ESPECIALISTAS_CONSELHO,
    normalizarUniversoQuant,
    construirMatrizEvidencias,
    interpretarComandoInvestigacao,
    avaliarFiltroEmpresa,
    aplicarFiltrosProgressivos,
    gerarRelatorioComparativo,
    gerarPerguntasContextuais,
    criarDossie,
    executarEtapaInvestigacao,
    restaurarEtapaDossie,
    removerFiltroPorId,
    carregarDossies,
    salvarDossies,
    carregarUniversoReal,
    solicitarDebateConselho,
    abrirInvestigacao,
    ehPerguntaInvestigacaoChat,
    montarRespostaChatAurea,
    montarRespostaDebateChat,
    ehPerguntaDeAbertura,
    ehPedidoDebateChat,
    dossieRecenteChat,
    precoJustoEmpresa,
    extrairAlvosTexto,
    registrarTeseNoDossie,
    compararRevisaoTese,
    renderRelatorioGestoraHtml,
    conectarBridgeChatAurea,
  });
});
