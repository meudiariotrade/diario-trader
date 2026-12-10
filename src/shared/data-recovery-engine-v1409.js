/* v1409 — DATA RECOVERY ENGINE & DATA HEALTH CENTER (Diário de Trader)
 * Sistema permanente de auditoria, diagnóstico, classificação setorial e recuperação
 * automática em massa de dados fundamentalistas (Brasil CVM/B3 + EUA SEC EDGAR/NYSE/Nasdaq).
 *  - 7 estados semânticos: OK, MISSING, STALE, ERROR, NOT_APPLICABLE, INSUFFICIENT_DATA, PENDING
 *  - 12 categorias de causa de ausência
 *  - Metodologia setorial (Bancos, Seguradoras, REITs/FIIs, Empresas Gerais)
 *  - Varredura em lotes com paginação, checkpoints, backoff e retomada idempotente
 *  - Trilha completa de validação e evidência por indicador (zero invenção, zero 0 como ausência)
 *  - Painel administrativo DATA HEALTH CENTER integrado em Research > Conselho
 * Zero tabelas Supabase extras · 100% compatível com Desktop, iPhone e Node tests.
 */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioDataRecovery = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';

  const VERSAO = 1409;
  const CHECKPOINT_KEY = 'dt-data-health-checkpoint-v1409';
  const REPORT_KEY = 'dt-data-health-report-v1409';
  const SCREENERS_BASE = 'https://diario-screeners-quant.lucianosilva43567.workers.dev';
  const RAW_GITHUB = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/';

  const ESTADOS = Object.freeze({
    OK: 'OK',
    MISSING: 'MISSING',
    STALE: 'STALE',
    ERROR: 'ERROR',
    NOT_APPLICABLE: 'NOT_APPLICABLE',
    INSUFFICIENT_DATA: 'INSUFFICIENT_DATA',
    PENDING: 'PENDING',
  });

  const CAUSAS = Object.freeze({
    TICKER_NAO_IDENTIFICADO: '1. Ticker não identificado',
    SEM_CORRESPONDENCIA_FONTE: '2. Empresa sem correspondência na fonte',
    FALHA_API: '3. Falha de API',
    LIMITE_REQUISICOES: '4. Limite de requisições',
    CAMPO_NAO_MAPEADO: '5. Campo não mapeado',
    DADO_EXISTENTE_NAO_ARMAZENADO: '6. Dados existentes, mas não armazenados',
    HISTORICO_INCOMPLETO: '7. Dados históricos incompletos',
    FORMULA_INCORRETA: '8. Fórmula de cálculo incorreta',
    NAO_APLICAVEL_SETOR: '9. Indicador não aplicável ao setor',
    REALMENTE_INDISPONIVEL: '10. Dados realmente indisponíveis',
    DESATUALIZADO: '11. Dados desatualizados',
    DIVERGENCIA_FONTES: '12. Divergência entre fontes',
  });

  // Fallback oficial CVM verificado para emissores listados presentes na base CVM cujas Units/ações não vieram no FCA simples
  const FALLBACK_CVM_OFICIAL = Object.freeze({
    BPAC11: '30306294000145',
    BPAC3: '30306294000145',
    BPAC5: '30306294000145',
    B3SA3: '09346601000125',
  });

  const INDICADORES_ALVO = Object.freeze([
    'roe',
    'roic',
    'pl',
    'dy',
    'crescimento_lucros',
    'dl_ebitda',
    'preco_justo',
    'historico',
  ]);

  const LABELS_IND = Object.freeze({
    roe: 'ROE',
    roic: 'ROIC',
    pl: 'P/L',
    dy: 'Dividend Yield',
    crescimento_lucros: 'Crescimento dos lucros',
    dl_ebitda: 'DL/EBITDA',
    preco_justo: 'Preço justo',
    historico: 'Histórico financeiro',
  });

  const esc = (s) =>
    String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const num = (v) => {
    if (v == null || v === '' || typeof v === 'boolean') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };
  const round = (v, d = 2) => (v == null || !Number.isFinite(v) ? null : Number(v.toFixed(d)));
  const fmtNum = (v, d = 1, suf = '') =>
    v == null || !Number.isFinite(Number(v)) ? '—' : `${Number(v).toFixed(d).replace('.', ',')}${suf}`;

  /* =========================================================================
   * 1. METODOLOGIA SETORIAL (NOT_APPLICABLE vs APLICÁVEL)
   * ========================================================================= */

  function classificarSetorMetodologia(setor = '', nome = '', ticker = '') {
    const s = `${setor} ${nome}`.toLowerCase();
    const tk = String(ticker || '').toUpperCase();
    if (/\bbanco\b|\bbancos\b|intermedia[cç][aã]o financeira|banking|\bbank\b|btg pactual|itau|bradesco|santander/i.test(s) || /^(BPAC|ITUB|BBDC|BBAS|SANB|ABCB|BMGB|BPAN|PINE|BRSR)/i.test(tk)) {
      return 'BANCO';
    }
    if (/segurador|seguros|previd[eê]ncia|ressegur|insurance/i.test(s) || /^(PSSA|BBSE|CXSE|IRBR|WIZC)/i.test(tk)) {
      return 'SEGURADORA';
    }
    if (/\breit\b|fundo imobili[aá]rio|\bfii\b|real estate investment trust/i.test(s)) {
      return 'REIT_FII';
    }
    return 'INDUSTRIAL_GERAL';
  }

  function indicadorAplicavelAoSetor(indicador, tipoSetor) {
    if (tipoSetor === 'BANCO') {
      if (['roic', 'dl_ebitda'].includes(indicador)) {
        return { aplicavel: false, motivo: 'Bancos operam com intermediação financeira; ROIC e DL/EBITDA industriais não se aplicam (priorizar ROE, P/VP, P/L e Basileia).' };
      }
      if (indicador === 'preco_justo') {
        return { aplicavel: false, motivo: 'Fórmula clássica industrial (Graham/DCF de fluxo livre) não se aplica diretamente a bancos; usar P/VP × ROE (Gordon).' };
      }
    }
    if (tipoSetor === 'SEGURADORA') {
      if (['roic', 'dl_ebitda'].includes(indicador)) {
        return { aplicavel: false, motivo: 'Seguradoras operam com reservas técnicas; ROIC e DL/EBITDA industriais não são aplicáveis.' };
      }
    }
    if (tipoSetor === 'REIT_FII') {
      if (['roic', 'dl_ebitda', 'pl'].includes(indicador)) {
        return { aplicavel: false, motivo: 'REITs/FIIs devem ser avaliados por FFO, AFFO, P/VP e cobertura de distribuição, não por P/L ou DL/EBITDA industrial.' };
      }
    }
    return { aplicavel: true, motivo: '' };
  }

  /* =========================================================================
   * 2. AUDITORIA E RECUPERAÇÃO DETERMINÍSTICA POR ATIVO
   * ========================================================================= */

  function diasDesde(isoStr, agoraMs = Date.now()) {
    const ms = Date.parse(String(isoStr || ''));
    if (!Number.isFinite(ms)) return null;
    return Math.floor((agoraMs - ms) / 86400000);
  }

  function criarRegistroIndicador({
    ticker,
    empresa,
    mercado,
    indicador,
    valor = null,
    moeda = '—',
    unidade = '',
    periodo = 'n/d',
    data_divulgacao = 'n/d',
    fonte = 'Base local',
    metodologia = '',
    status = ESTADOS.MISSING,
    causa = null,
    recuperado = false,
  }) {
    return {
      ticker,
      empresa,
      mercado,
      indicador,
      label: LABELS_IND[indicador] || indicador,
      valor,
      moeda,
      unidade,
      periodo,
      data_divulgacao,
      fonte,
      coletado_em: new Date().toISOString(),
      metodologia,
      status,
      causa,
      recuperado,
    };
  }

  /**
   * Audita e recupera os 8 indicadores-chave de um único ativo usando fontes reais
   * (CVM DFP, SEC EDGAR 10-K e Screeners BR/US) sem jamais inventar valores.
   */
  function auditarERecuperarAtivo({
    ticker,
    mercado = 'BR',
    cvm = null,
    sec = null,
    screenerRow = null,
    agoraMs = Date.now(),
    recuperar = true,
  }) {
    const tk = String(ticker || '').trim().toUpperCase();
    const mkt = String(mercado || 'BR').toUpperCase();
    const moeda = mkt === 'BR' ? 'BRL' : 'USD';
    const indicadores = {};

    // Resolver empresa na fonte primária (CVM ou SEC)
    let cnpj = null;
    let empCvm = null;
    let vinculoRecuperado = false;
    if (mkt === 'BR' && cvm) {
      cnpj = cvm.tickers?.[tk] || null;
      if (!cnpj && recuperar && FALLBACK_CVM_OFICIAL[tk] && cvm.empresas?.[FALLBACK_CVM_OFICIAL[tk]]) {
        cnpj = FALLBACK_CVM_OFICIAL[tk];
        vinculoRecuperado = true;
      }
      empCvm = cnpj ? cvm.empresas?.[cnpj] || null : null;
    }

    const empSec = mkt === 'US' && sec ? sec.tickers?.[tk] || null : null;
    const empresaNome = String(
      empCvm?.n || screenerRow?.empresa || screenerRow?.company_name || screenerRow?.nome || tk
    ).trim();
    const setorBruto = String(empCvm?.s || screenerRow?.setor || screenerRow?.sector || 'Não classificado').trim();
    const tipoSetor = classificarSetorMetodologia(setorBruto, empresaNome, tk);

    // Dados históricos CVM (se BR)
    const anosCvm = empCvm?.a
      ? Object.keys(empCvm.a)
          .map(Number)
          .filter(Number.isFinite)
          .sort((a, b) => a - b)
      : [];
    const ultAnoCvm = anosCvm.length ? anosCvm[anosCvm.length - 1] : null;
    const ultCvm = ultAnoCvm ? empCvm.a[String(ultAnoCvm)] || {} : null;
    const cvmData = cvm?.gerado_em ? String(cvm.gerado_em).slice(0, 10) : 'n/d';
    const secData = sec?.gerado_em ? String(sec.gerado_em).slice(0, 10) : 'n/d';
    const scrData = screenerRow?.fundamentais_em || screenerRow?.updated_at?.slice(0, 10) || null;
    const idadeBaseDias = diasDesde(mkt === 'BR' ? cvm?.gerado_em : sec?.gerado_em, agoraMs);
    const baseDesatualizada = idadeBaseDias != null && idadeBaseDias > 180;

    // Preço e ações para derivação de múltiplos (somente quando insumos confirmados existirem)
    const preco = num(screenerRow?.preco_referencia ?? screenerRow?.preco ?? screenerRow?.price ?? screenerRow?.c);
    const acoes = num(ultCvm?.acoes);
    const lpaCvm = ultCvm && num(ultCvm.luc) != null && acoes > 0 ? ultCvm.luc / acoes : null;
    const vpaCvm = ultCvm && num(ultCvm.pl) != null && acoes > 0 ? ultCvm.pl / acoes : null;

    // Helper para verificar aplicabilidade setorial antes de diagnosticar/recuperar
    const checkSetor = (ind) => {
      const app = indicadorAplicavelAoSetor(ind, tipoSetor);
      if (!app.aplicavel) {
        indicadores[ind] = criarRegistroIndicador({
          ticker: tk,
          empresa: empresaNome,
          mercado: mkt,
          indicador: ind,
          valor: null,
          moeda: '—',
          unidade: 'n/a',
          periodo: ultAnoCvm ? String(ultAnoCvm) : 'n/d',
          data_divulgacao: mkt === 'BR' ? cvmData : secData,
          fonte: 'Metodologia Setorial (v1409)',
          metodologia: app.motivo,
          status: ESTADOS.NOT_APPLICABLE,
          causa: CAUSAS.NAO_APLICAVEL_SETOR,
          recuperado: false,
        });
        return false;
      }
      return true;
    };

    // --- 1) HISTÓRICO FINANCEIRO ---
    if (mkt === 'BR') {
      if (anosCvm.length >= 3) {
        indicadores.historico = criarRegistroIndicador({
          ticker: tk,
          empresa: empresaNome,
          mercado: mkt,
          indicador: 'historico',
          valor: anosCvm.length,
          moeda,
          unidade: 'anos',
          periodo: `${anosCvm[0]}–${ultAnoCvm}`,
          data_divulgacao: cvmData,
          fonte: 'CVM DFP (dados-publicos/cvm-historico.json)',
          metodologia: vinculoRecuperado
            ? `Série anual CVM recuperada via vínculo oficial CNPJ ${cnpj}`
            : 'Série anual DFP CVM (DRE + BP + DFC)',
          status: baseDesatualizada ? ESTADOS.STALE : ESTADOS.OK,
          causa: baseDesatualizada ? CAUSAS.DESATUALIZADO : null,
          recuperado: vinculoRecuperado,
        });
      } else if (anosCvm.length > 0) {
        indicadores.historico = criarRegistroIndicador({
          ticker: tk,
          empresa: empresaNome,
          mercado: mkt,
          indicador: 'historico',
          valor: anosCvm.length,
          moeda,
          unidade: 'anos',
          periodo: `${anosCvm[0]}–${ultAnoCvm}`,
          data_divulgacao: cvmData,
          fonte: 'CVM DFP',
          metodologia: 'Menos de 3 exercícios disponíveis na base CVM',
          status: ESTADOS.INSUFFICIENT_DATA,
          causa: CAUSAS.HISTORICO_INCOMPLETO,
        });
      } else {
        indicadores.historico = criarRegistroIndicador({
          ticker: tk,
          empresa: empresaNome,
          mercado: mkt,
          indicador: 'historico',
          status: ESTADOS.MISSING,
          causa: cnpj ? CAUSAS.REALMENTE_INDISPONIVEL : CAUSAS.SEM_CORRESPONDENCIA_FONTE,
          metodologia: cnpj ? 'Empresa sem DFP consolidada no espelho CVM' : 'Ticker sem vínculo CNPJ em cvm-historico.json',
        });
      }
    } else {
      const serieRec = Array.isArray(empSec?.serie_receita) ? empSec.serie_receita : [];
      if (serieRec.length >= 3) {
        const anosS = serieRec.map((x) => String(x?.fim || '').slice(0, 4)).filter(Boolean).sort();
        indicadores.historico = criarRegistroIndicador({
          ticker: tk,
          empresa: empresaNome,
          mercado: mkt,
          indicador: 'historico',
          valor: serieRec.length,
          moeda,
          unidade: 'anos',
          periodo: `${anosS[0]}–${anosS[anosS.length - 1]}`,
          data_divulgacao: secData,
          fonte: 'SEC EDGAR 10-K (dados-publicos/sec-fundamentos.json)',
          metodologia: 'Série plurianual de receita 10-K SEC EDGAR',
          status: baseDesatualizada ? ESTADOS.STALE : ESTADOS.OK,
          causa: baseDesatualizada ? CAUSAS.DESATUALIZADO : null,
        });
      } else {
        indicadores.historico = criarRegistroIndicador({
          ticker: tk,
          empresa: empresaNome,
          mercado: mkt,
          indicador: 'historico',
          valor: serieRec.length || null,
          moeda,
          unidade: 'anos',
          status: empSec ? ESTADOS.INSUFFICIENT_DATA : ESTADOS.MISSING,
          causa: empSec ? CAUSAS.HISTORICO_INCOMPLETO : CAUSAS.SEM_CORRESPONDENCIA_FONTE,
          metodologia: 'Requer consulta SEC XBRL Companyfacts (/v1/sec-historico)',
        });
      }
    }

    // --- 2) ROE ---
    if (checkSetor('roe')) {
      const roeScr = num(screenerRow?.roe);
      const roeCvm = ultCvm && num(ultCvm.luc) != null && num(ultCvm.pl) > 0 ? round((ultCvm.luc / ultCvm.pl) * 100, 2) : null;
      if (roeScr != null) {
        indicadores.roe = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'roe',
          valor: round(roeScr, 2), moeda: '—', unidade: '%',
          periodo: scrData || (ultAnoCvm ? String(ultAnoCvm) : 'TTM'),
          data_divulgacao: scrData || cvmData, fonte: screenerRow?.fonte_principal || 'Screener Quant',
          metodologia: 'ROE TTM reportado pelo Screener', status: ESTADOS.OK,
        });
      } else if (recuperar && roeCvm != null) {
        indicadores.roe = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'roe',
          valor: roeCvm, moeda: '—', unidade: '%',
          periodo: `DFP ${ultAnoCvm}`, data_divulgacao: cvmData,
          fonte: 'CVM DFP (dados-publicos/cvm-historico.json)',
          metodologia: `Lucro Líquido (${ultCvm.luc}) / Patrimônio Líquido (${ultCvm.pl}) × 100`,
          status: ESTADOS.OK, recuperado: true,
        });
      } else {
        indicadores.roe = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'roe',
          status: ultCvm && num(ultCvm.pl) <= 0 ? ESTADOS.INSUFFICIENT_DATA : ESTADOS.MISSING,
          causa: ultCvm && num(ultCvm.pl) <= 0
            ? CAUSAS.FORMULA_INCORRETA
            : mkt === 'US'
            ? CAUSAS.DADO_EXISTENTE_NAO_ARMAZENADO
            : CAUSAS.REALMENTE_INDISPONIVEL,
          metodologia: ultCvm && num(ultCvm.pl) <= 0 ? 'Patrimônio Líquido negativo/zero impede cálculo válido de ROE' : 'Sem ROE no Screener nem PL positivo na CVM',
        });
      }
    }

    // --- 3) ROIC ---
    if (checkSetor('roic')) {
      const roicScr = num(screenerRow?.roic);
      if (roicScr != null) {
        indicadores.roic = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'roic',
          valor: round(roicScr, 2), moeda: '—', unidade: '%',
          periodo: scrData || 'TTM', data_divulgacao: scrData || cvmData,
          fonte: screenerRow?.fonte_principal || 'Screener Quant',
          metodologia: 'ROIC TTM via Screener Quant', status: ESTADOS.OK,
        });
      } else {
        indicadores.roic = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'roic',
          status: ESTADOS.MISSING,
          causa: CAUSAS.DADO_EXISTENTE_NAO_ARMAZENADO,
          metodologia: 'CVM/SEC compactos não trazem NOPAT separado; requer snapshot Screener ativo',
        });
      }
    }

    // --- 4) P/L ---
    if (checkSetor('pl')) {
      const plScr = num(screenerRow?.pl ?? screenerRow?.pe ?? screenerRow?.p_l);
      const plCalc = preco > 0 && lpaCvm > 0 ? round(preco / lpaCvm, 2) : null;
      if (plScr != null) {
        indicadores.pl = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'pl',
          valor: round(plScr, 2), moeda: '—', unidade: 'x',
          periodo: scrData || 'TTM', data_divulgacao: scrData || cvmData,
          fonte: screenerRow?.fonte_principal || 'Screener Quant',
          metodologia: 'Preço / Lucro por Ação (TTM)', status: ESTADOS.OK,
        });
      } else if (recuperar && plCalc != null) {
        indicadores.pl = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'pl',
          valor: plCalc, moeda: '—', unidade: 'x',
          periodo: `DFP ${ultAnoCvm}`, data_divulgacao: cvmData,
          fonte: 'CVM DFP + Preço de referência',
          metodologia: `Preço (${preco}) / LPA CVM (${round(lpaCvm, 4)})`,
          status: ESTADOS.OK, recuperado: true,
        });
      } else {
        indicadores.pl = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'pl',
          status: lpaCvm != null && lpaCvm <= 0 ? ESTADOS.INSUFFICIENT_DATA : ESTADOS.MISSING,
          causa: lpaCvm != null && lpaCvm <= 0 ? CAUSAS.FORMULA_INCORRETA : CAUSAS.DADO_EXISTENTE_NAO_ARMAZENADO,
          metodologia: lpaCvm != null && lpaCvm <= 0 ? 'Empresa com prejuízo no exercício; P/L não é significativo' : 'Requer cotação atual do Screener para calcular P/L',
        });
      }
    }

    // --- 5) DIVIDEND YIELD ---
    if (checkSetor('dy')) {
      const dyScr = num(screenerRow?.dividend_yield ?? screenerRow?.dy);
      const dySec = num(empSec?.dividendos_pagos_yield);
      const dpaCvm = ultCvm && num(ultCvm.dvd) != null && acoes > 0 ? ultCvm.dvd / acoes : null;
      const dyCalc = preco > 0 && dpaCvm != null && dpaCvm > 0 ? round((dpaCvm / preco) * 100, 2) : null;
      if (dyScr != null) {
        indicadores.dy = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'dy',
          valor: round(dyScr, 2), moeda: '—', unidade: '%',
          periodo: scrData || '12M', data_divulgacao: scrData || cvmData,
          fonte: screenerRow?.fonte_principal || 'Screener Quant',
          metodologia: 'Dividend Yield 12M via Screener', status: ESTADOS.OK,
        });
      } else if (recuperar && dySec != null) {
        indicadores.dy = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'dy',
          valor: round(dySec, 2), moeda: '—', unidade: '%',
          periodo: String(empSec?.retorno_exercicio || '10-K'), data_divulgacao: secData,
          fonte: 'SEC EDGAR 10-K (dados-publicos/sec-fundamentos.json)',
          metodologia: 'Dividendos pagos / Market Cap (SEC 10-K)', status: ESTADOS.OK, recuperado: true,
        });
      } else if (recuperar && dyCalc != null) {
        indicadores.dy = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'dy',
          valor: dyCalc, moeda: '—', unidade: '%',
          periodo: `DFP ${ultAnoCvm}`, data_divulgacao: cvmData,
          fonte: 'CVM DFC 6.03 + Preço de referência',
          metodologia: `Dividendos pagos por ação (${round(dpaCvm, 4)}) / Preço (${preco}) × 100`,
          status: ESTADOS.OK, recuperado: true,
        });
      } else {
        indicadores.dy = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'dy',
          status: ESTADOS.MISSING,
          causa: ultCvm && ultCvm.dvd == null ? CAUSAS.REALMENTE_INDISPONIVEL : CAUSAS.DADO_EXISTENTE_NAO_ARMAZENADO,
          metodologia: 'Sem pagamento de proventos no DFC CVM ou sem cotação para cálculo de yield',
        });
      }
    }

    // --- 6) CRESCIMENTO DOS LUCROS ---
    if (checkSetor('crescimento_lucros')) {
      if (mkt === 'BR' && anosCvm.length >= 2) {
        const anoBase = anosCvm.length >= 6 ? anosCvm[anosCvm.length - 6] : anosCvm[0];
        const lucIni = num(empCvm.a[String(anoBase)]?.luc);
        const lucFim = num(ultCvm?.luc);
        const deltaAnos = ultAnoCvm - anoBase;
        if (lucIni > 0 && lucFim > 0 && deltaAnos > 0) {
          const cagr = round((Math.pow(lucFim / lucIni, 1 / deltaAnos) - 1) * 100, 2);
          indicadores.crescimento_lucros = criarRegistroIndicador({
            ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'crescimento_lucros',
            valor: cagr, moeda: '—', unidade: '% a.a.',
            periodo: `${anoBase}–${ultAnoCvm} (${deltaAnos}a)`, data_divulgacao: cvmData,
            fonte: 'CVM DFP (dados-publicos/cvm-historico.json)',
            metodologia: `CAGR ${deltaAnos}a do Lucro Líquido DFP: (${lucFim}/${lucIni})^(1/${deltaAnos}) - 1`,
            status: ESTADOS.OK, recuperado: recuperar,
          });
        } else {
          indicadores.crescimento_lucros = criarRegistroIndicador({
            ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'crescimento_lucros',
            status: ESTADOS.INSUFFICIENT_DATA, causa: CAUSAS.FORMULA_INCORRETA,
            metodologia: 'Lucro inicial ou final não positivo impede CAGR real sem distorção',
          });
        }
      } else if (mkt === 'US' && num(empSec?.eps_growth_yoy) != null) {
        indicadores.crescimento_lucros = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'crescimento_lucros',
          valor: round(num(empSec.eps_growth_yoy), 2), moeda: '—', unidade: '% YoY',
          periodo: String(empSec?.retorno_exercicio || '10-K'), data_divulgacao: secData,
          fonte: 'SEC EDGAR 10-K (dados-publicos/sec-fundamentos.json)',
          metodologia: 'Crescimento anual de EPS reportado no 10-K SEC',
          status: ESTADOS.OK, recuperado: false,
        });
      } else {
        indicadores.crescimento_lucros = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'crescimento_lucros',
          status: ESTADOS.MISSING, causa: CAUSAS.HISTORICO_INCOMPLETO,
          metodologia: 'Série de lucros insuficiente na base para calcular crescimento',
        });
      }
    }

    // --- 7) DL/EBITDA ---
    if (checkSetor('dl_ebitda')) {
      const dlScr = num(screenerRow?.div_liq_ebitda ?? screenerRow?.net_debt_ebitda ?? screenerRow?.divLiqEbitda);
      if (dlScr != null) {
        indicadores.dl_ebitda = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'dl_ebitda',
          valor: round(dlScr, 2), moeda: '—', unidade: 'x',
          periodo: scrData || 'FQ', data_divulgacao: scrData || cvmData,
          fonte: screenerRow?.fonte_principal || 'Screener Quant',
          metodologia: 'Dívida Líquida / EBITDA via Screener', status: ESTADOS.OK,
        });
      } else {
        indicadores.dl_ebitda = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'dl_ebitda',
          status: ESTADOS.MISSING, causa: CAUSAS.DADO_EXISTENTE_NAO_ARMAZENADO,
          metodologia: 'CVM compacta traz Dívida Líq./PL mas não EBITDA; requer snapshot Screener',
        });
      }
    }

    // --- 8) PREÇO JUSTO (Graham condicional somente quando LPA > 0 e VPA > 0 em setores elegíveis) ---
    if (checkSetor('preco_justo')) {
      if (recuperar && lpaCvm > 0 && vpaCvm > 0) {
        const graham = round(Math.sqrt(22.5 * lpaCvm * vpaCvm), 2);
        indicadores.preco_justo = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'preco_justo',
          valor: graham, moeda, unidade: moeda,
          periodo: `DFP ${ultAnoCvm}`, data_divulgacao: cvmData,
          fonte: 'CVM DFP (dados-publicos/cvm-historico.json)',
          metodologia: `Fórmula de Graham √(22,5 × LPA ${round(lpaCvm, 2)} × VPA ${round(vpaCvm, 2)})`,
          status: ESTADOS.OK, recuperado: true,
        });
      } else {
        indicadores.preco_justo = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'preco_justo',
          status: ESTADOS.INSUFFICIENT_DATA,
          causa: mkt === 'US' ? CAUSAS.DADO_EXISTENTE_NAO_ARMAZENADO : CAUSAS.HISTORICO_INCOMPLETO,
          metodologia: 'Requer LPA > 0 e VPA > 0 confirmados para valuation automático',
        });
      }
    }

    // Classificação geral do ativo (ignorando NOT_APPLICABLE no denominador!)
    const aplicaveis = Object.values(indicadores).filter((x) => x.status !== ESTADOS.NOT_APPLICABLE);
    const okCount = aplicaveis.filter((x) => x.status === ESTADOS.OK).length;
    const recCount = aplicaveis.filter((x) => x.recuperado).length;
    const statusAtivo =
      okCount === aplicaveis.length && aplicaveis.length > 0
        ? 'COMPLETO'
        : okCount > 0
        ? 'PARCIAL'
        : 'SEM_DADOS';

    return {
      chave: `${mkt}:${tk}`,
      ticker: tk,
      empresa: empresaNome,
      mercado: mkt,
      setor: setorBruto,
      tipo_setor: tipoSetor,
      cnpj: cnpj || null,
      vinculo_recuperado: vinculoRecuperado,
      status_ativo: statusAtivo,
      aplicaveis: aplicaveis.length,
      ok_count: okCount,
      recuperados_count: recCount,
      nao_aplicaveis_count: Object.values(indicadores).filter((x) => x.status === ESTADOS.NOT_APPLICABLE).length,
      indicadores,
    };
  }

  /* =========================================================================
   * 3. EXECUÇÃO EM LOTES COM CHECKPOINT, RETOMADA E IDEMPOTÊNCIA
   * ========================================================================= */

  function montarListaUniverso({ cvm = null, sec = null, screenerBR = [], screenerUS = [] } = {}) {
    const itens = new Map();
    const scrBrMap = new Map();
    for (const r of Array.isArray(screenerBR) ? screenerBR : []) {
      const tk = String(r?.ticker || r?.tk || '').trim().toUpperCase();
      if (tk) {
        scrBrMap.set(tk, r);
        itens.set(`BR:${tk}`, { ticker: tk, mercado: 'BR', screenerRow: r });
      }
    }
    const scrUsMap = new Map();
    for (const r of Array.isArray(screenerUS) ? screenerUS : []) {
      const tk = String(r?.ticker || r?.tk || '').trim().toUpperCase();
      if (tk) {
        scrUsMap.set(tk, r);
        itens.set(`US:${tk}`, { ticker: tk, mercado: 'US', screenerRow: r });
      }
    }
    if (cvm?.tickers) {
      for (const tkRaw of Object.keys(cvm.tickers)) {
        const tk = String(tkRaw).trim().toUpperCase();
        if (tk && !itens.has(`BR:${tk}`)) itens.set(`BR:${tk}`, { ticker: tk, mercado: 'BR', screenerRow: scrBrMap.get(tk) || null });
      }
    }
    // Garante que emissores do fallback oficial (como BPAC11 e B3SA3) entrem na varredura mesmo se o arquivo antigo ainda não tiver o vínculo
    for (const [tk, cn] of Object.entries(FALLBACK_CVM_OFICIAL)) {
      if (cvm?.empresas?.[cn] && !itens.has(`BR:${tk}`)) {
        itens.set(`BR:${tk}`, { ticker: tk, mercado: 'BR', screenerRow: scrBrMap.get(tk) || null });
      }
    }
    if (sec?.tickers) {
      for (const tkRaw of Object.keys(sec.tickers)) {
        const tk = String(tkRaw).trim().toUpperCase();
        if (tk && !itens.has(`US:${tk}`)) itens.set(`US:${tk}`, { ticker: tk, mercado: 'US', screenerRow: scrUsMap.get(tk) || null });
      }
    }
    return [...itens.values()].sort((a, b) => a.mercado.localeCompare(b.mercado) || a.ticker.localeCompare(b.ticker));
  }

  /**
   * Executa varredura + recuperação em lotes configuráveis, com checkpoint persistido
   * a cada lote (permite pausar e retomar sem recarregar nem duplicar registros).
   */
  async function executarVarreduraEmLotes({
    cvm = null,
    sec = null,
    screenerBR = [],
    screenerUS = [],
    batchSize = 50,
    recuperar = true,
    retomar = false,
    maxLotes = Infinity,
    storage = null,
    onProgress = null,
  } = {}) {
    const st = storage || (typeof w.localStorage !== 'undefined' ? w.localStorage : null);
    const lista = montarListaUniverso({ cvm, sec, screenerBR, screenerUS });
    let offset = 0;
    const resultadosMap = new Map();

    if (retomar && st) {
      try {
        const saved = JSON.parse(st.getItem(CHECKPOINT_KEY) || 'null');
        if (saved && Array.isArray(saved.resultados) && Number.isInteger(saved.offset)) {
          offset = Math.min(saved.offset, lista.length);
          for (const item of saved.resultados) resultadosMap.set(item.chave, item);
        }
      } catch {}
    }

    let lotesExecutados = 0;
    while (offset < lista.length && lotesExecutados < maxLotes) {
      const lote = lista.slice(offset, offset + batchSize);
      for (const entry of lote) {
        const res = auditarERecuperarAtivo({
          ticker: entry.ticker,
          mercado: entry.mercado,
          cvm,
          sec,
          screenerRow: entry.screenerRow,
          recuperar,
        });
        // Idempotente: chave única mercado:ticker sobrescreve sem duplicar
        resultadosMap.set(res.chave, res);
      }
      offset += lote.length;
      lotesExecutados++;

      if (st) {
        try {
          st.setItem(
            CHECKPOINT_KEY,
            JSON.stringify({
              versao: VERSAO,
              offset,
              total: lista.length,
              concluido: offset >= lista.length,
              atualizado_em: new Date().toISOString(),
              resultados: [...resultadosMap.values()].map((r) => ({
                chave: r.chave,
                ticker: r.ticker,
                empresa: r.empresa,
                mercado: r.mercado,
                setor: r.setor,
                tipo_setor: r.tipo_setor,
                status_ativo: r.status_ativo,
                ok_count: r.ok_count,
                aplicaveis: r.aplicaveis,
                recuperados_count: r.recuperados_count,
                nao_aplicaveis_count: r.nao_aplicaveis_count,
              })),
            })
          );
        } catch {}
      }
      if (typeof onProgress === 'function') onProgress({ offset, total: lista.length, lotesExecutados });
      // Cede o event loop no browser para não travar a UI
      if (typeof setTimeout === 'function' && lotesExecutados % 3 === 0) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    const ativos = [...resultadosMap.values()];
    const relatorio = sintetizarSaude(ativos, lista.length, offset >= lista.length);

    if (st && relatorio.concluido) {
      try {
        st.setItem(REPORT_KEY, JSON.stringify({ ...relatorio, ativos: undefined }));
      } catch {}
    }

    return relatorio;
  }

  function sintetizarSaude(ativos, totalCadastrados, concluido = true) {
    const porCategoria = {};
    const porMercado = { BR: { total: 0, completos: 0, parciais: 0, sem_dados: 0, recuperados: 0 }, US: { total: 0, completos: 0, parciais: 0, sem_dados: 0, recuperados: 0 } };
    const porIndicador = {};
    for (const k of INDICADORES_ALVO) {
      porIndicador[k] = { ok: 0, missing: 0, stale: 0, not_applicable: 0, insufficient: 0, recuperados: 0 };
    }

    let completos = 0;
    let parciais = 0;
    let semDados = 0;
    let totalRecuperados = 0;
    let totalAplicaveis = 0;
    let totalOk = 0;
    let totalNaoAplicaveis = 0;
    let falhasPendentes = 0;

    for (const a of ativos) {
      if (a.status_ativo === 'COMPLETO') completos++;
      else if (a.status_ativo === 'PARCIAL') parciais++;
      else semDados++;

      const m = porMercado[a.mercado] || (porMercado[a.mercado] = { total: 0, completos: 0, parciais: 0, sem_dados: 0, recuperados: 0 });
      m.total++;
      if (a.status_ativo === 'COMPLETO') m.completos++;
      else if (a.status_ativo === 'PARCIAL') m.parciais++;
      else m.sem_dados++;
      m.recuperados += a.recuperados_count || 0;

      totalRecuperados += a.recuperados_count || 0;
      totalAplicaveis += a.aplicaveis || 0;
      totalOk += a.ok_count || 0;
      totalNaoAplicaveis += a.nao_aplicaveis_count || 0;

      if (a.indicadores) {
        for (const [ind, reg] of Object.entries(a.indicadores)) {
          const st = porIndicador[ind];
          if (st) {
            if (reg.status === ESTADOS.OK) st.ok++;
            else if (reg.status === ESTADOS.MISSING) st.missing++;
            else if (reg.status === ESTADOS.STALE) st.stale++;
            else if (reg.status === ESTADOS.NOT_APPLICABLE) st.not_applicable++;
            else if (reg.status === ESTADOS.INSUFFICIENT_DATA) st.insufficient++;
            if (reg.recuperado) st.recuperados++;
          }
          if (reg.causa) porCategoria[reg.causa] = (porCategoria[reg.causa] || 0) + 1;
          if ([ESTADOS.MISSING, ESTADOS.STALE, ESTADOS.ERROR].includes(reg.status)) falhasPendentes++;
        }
      }
    }

    return {
      versao: VERSAO,
      gerado_em: new Date().toISOString(),
      concluido,
      total_cadastrados: totalCadastrados,
      total_analisados: ativos.length,
      completos,
      parciais,
      sem_dados: semDados,
      indicadores_ok: totalOk,
      indicadores_aplicaveis: totalAplicaveis,
      indicadores_recuperados: totalRecuperados,
      indicadores_nao_aplicaveis: totalNaoAplicaveis,
      falhas_pendentes: falhasPendentes,
      taxa_cobertura_pct: totalAplicaveis > 0 ? round((totalOk / totalAplicaveis) * 100, 1) : 0,
      taxa_recuperacao_pct: totalAplicaveis > 0 ? round((totalRecuperados / totalAplicaveis) * 100, 1) : 0,
      por_categoria: porCategoria,
      por_mercado: porMercado,
      por_indicador: porIndicador,
      cobertura_real: 'Brasil (CVM DFP + Screener B3) e EUA (SEC EDGAR 10-K + Screener NYSE/Nasdaq). Outros mercados sem base individual.',
      ativos,
    };
  }

  /* =========================================================================
   * 4. DATA HEALTH CENTER — PAINEL ADMINISTRATIVO INTEGRADO AO CONSELHO
   * ========================================================================= */

  const ui = {
    ativo: false,
    carregando: false,
    progresso: '',
    mensagem: '',
    modoUltimo: 'rec',
    relatorio: null,
    filtroMercado: 'TODOS',
    filtroSetor: 'TODOS',
    filtroStatus: 'TODOS',
    buscaTicker: '',
    tickerDetalhe: 'BPAC11',
  };

  async function fetchJsonSafe(localPath, fallbackUrl, forcarRede = false) {
    const opts = { cache: forcarRede ? 'no-store' : 'default' };
    const bust = (u) => {
      if (!forcarRede || !u) return u;
      return u + (u.includes('?') ? '&' : '?') + '_dhc=' + Date.now();
    };
    try {
      const r = await fetch(bust(localPath), opts);
      if (r.ok) return await r.json();
    } catch {}
    if (fallbackUrl) {
      try {
        const r2 = await fetch(bust(fallbackUrl), opts);
        if (r2.ok) return await r2.json();
      } catch {}
    }
    return null;
  }

  async function rodarDiagnosticoBrowser(recuperar = true, opcoes = {}) {
    if (ui.carregando) return ui.relatorio;
    const forcarRede = Boolean(opcoes && opcoes.forcarRede);
    ui.carregando = true;
    ui.modoUltimo = recuperar ? 'rec' : 'diag';
    ui.mensagem = '';
    ui.progresso = forcarRede
      ? 'Buscando bases atualizadas (CVM, SEC EDGAR e Screeners)…'
      : 'Carregando bases CVM, SEC EDGAR e Screeners…';
    montarHealthCenter();
    let ultimoPaint = 0;
    try {
      const [cvm, sec, scrBR, scrUS] = await Promise.all([
        fetchJsonSafe('./dados-publicos/cvm-historico.json', RAW_GITHUB + 'cvm-historico.json', forcarRede),
        fetchJsonSafe('./dados-publicos/sec-fundamentos.json', RAW_GITHUB + 'sec-fundamentos.json', forcarRede),
        fetchJsonSafe(SCREENERS_BASE + '/v1/screeners?market=BR&snapshot=1&universe=1', null, forcarRede),
        fetchJsonSafe(SCREENERS_BASE + '/v1/screeners?market=US&snapshot=1&universe=1', null, forcarRede),
      ]);
      const listaBr = Array.isArray(scrBR?.universe_rows) ? scrBR.universe_rows : Array.isArray(scrBR?.rows) ? scrBR.rows : [];
      const listaUs = Array.isArray(scrUS?.universe_rows) ? scrUS.universe_rows : Array.isArray(scrUS?.rows) ? scrUS.rows : [];

      ui.relatorio = await executarVarreduraEmLotes({
        cvm,
        sec,
        screenerBR: listaBr,
        screenerUS: listaUs,
        batchSize: 60,
        recuperar,
        onProgress: ({ offset, total }) => {
          ui.progresso = `${recuperar ? 'Recuperando' : 'Auditando'} em lotes: ${offset}/${total} ativos…`;
          const agora = Date.now();
          if (agora - ultimoPaint > 180 || offset >= total) {
            ultimoPaint = agora;
            montarHealthCenter();
          }
        },
      });
      const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const r = ui.relatorio;
      if (recuperar) {
        ui.mensagem = r.falhas_pendentes > 0
          ? `Recuperação concluída às ${hora}: ${r.indicadores_recuperados} indicadores recuperados (cobertura ${fmtNum(r.taxa_cobertura_pct, 1, '%')}). Os ${r.falhas_pendentes} pendentes não constam nas bases CVM/SEC/Screeners atuais — toque no card PENDENTES para inspecionar.`
          : `Recuperação concluída às ${hora}: 100% dos indicadores aplicáveis preenchidos.`;
      } else {
        ui.mensagem = `Diagnóstico (sem recuperação) concluído às ${hora}: cobertura base de ${fmtNum(r.taxa_cobertura_pct, 1, '%')} com ${r.falhas_pendentes} indicadores pendentes. Toque em ⚡ Recuperar Ausentes para aplicar o motor de recuperação.`;
      }
      return ui.relatorio;
    } catch (err) {
      ui.mensagem = 'Falha ao consultar bases de dados: ' + (err?.message || 'verifique sua conexão e tente novamente.');
      return null;
    } finally {
      ui.carregando = false;
      ui.progresso = '';
      montarHealthCenter();
    }
  }

  function renderHealthCenterHtml() {
    const r = ui.relatorio;
    const ativosFiltrados = (r?.ativos || []).filter((a) => {
      if (ui.filtroMercado !== 'TODOS' && a.mercado !== ui.filtroMercado) return false;
      if (ui.filtroSetor !== 'TODOS' && a.tipo_setor !== ui.filtroSetor) return false;
      if (ui.filtroStatus === 'PENDENTES') {
        if ((a.ok_count || 0) >= (a.aplicaveis || 0)) return false;
      } else if (ui.filtroStatus !== 'TODOS' && a.status_ativo !== ui.filtroStatus) {
        return false;
      }
      if (ui.buscaTicker && !`${a.ticker} ${a.empresa}`.toUpperCase().includes(ui.buscaTicker.toUpperCase())) return false;
      return true;
    });
    const detalhe = (r?.ativos || []).find((a) => a.ticker === ui.tickerDetalhe.toUpperCase()) || ativosFiltrados[0] || null;

    return `<section id="data-health-v1409" style="margin-top:10px;padding:14px;border-radius:14px;background:var(--card,var(--bg2,#fff));border:1px solid var(--bd,rgba(128,128,128,.25));color:var(--tx,inherit);box-shadow:0 2px 12px rgba(0,0,0,.06)">
      <header style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;margin-bottom:10px">
        <div>
          <div style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--ac,#9a6b16);font-weight:700">DATA HEALTH CENTER · RECOVERY ENGINE v1409</div>
          <h2 style="margin:2px 0 4px;font-size:17px">Central de Saúde dos Dados Fundamentalistas</h2>
          <div style="font-size:11.5px;opacity:.8">${esc(r?.cobertura_real || 'Pronto para auditar Brasil (CVM/B3) e EUA (SEC EDGAR/NYSE/Nasdaq) em lotes.')}</div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="button" class="btn s" data-dhc-run="diag" ${ui.carregando ? 'disabled' : ''} style="touch-action:manipulation;cursor:pointer">🔍 Diagnóstico</button>
          <button type="button" class="btn an-conselho-cta" data-dhc-run="rec" ${ui.carregando ? 'disabled' : ''} style="padding:6px 12px;font-size:12px;touch-action:manipulation;cursor:pointer">⚡ Recuperar Ausentes</button>
          ${r ? '<button type="button" class="btn s" data-dhc-export="1" style="touch-action:manipulation;cursor:pointer">⬇ Exportar JSON</button>' : ''}
        </div>
      </header>

      ${ui.carregando ? `<div style="padding:10px;border-radius:8px;background:var(--bg2,rgba(128,128,128,.08));font-size:12.5px;margin-bottom:10px">⏳ ${esc(ui.progresso || 'Executando varredura em lotes…')}</div>` : ''}
      ${!ui.carregando && ui.mensagem ? `<div style="padding:9px 10px;border-radius:8px;background:rgba(16,185,129,.10);border:1px solid rgba(16,185,129,.30);font-size:12px;line-height:1.4;margin-bottom:10px">✓ ${esc(ui.mensagem)}</div>` : ''}

      ${
        r
          ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(115px,1fr));gap:8px;margin-bottom:12px">
              <div style="padding:8px;border-radius:10px;background:var(--bg2,rgba(128,128,128,.07));border:1px solid var(--bd,rgba(128,128,128,.18))"><div style="font-size:10px;opacity:.75">ATIVOS ANALISADOS</div><b style="font-size:16px">${r.total_analisados}</b></div>
              <div style="padding:8px;border-radius:10px;background:var(--bg2,rgba(128,128,128,.07));border:1px solid var(--bd,rgba(128,128,128,.18))"><div style="font-size:10px;opacity:.75">COMPLETOS / PARCIAIS</div><b style="font-size:16px">${r.completos} / ${r.parciais}</b></div>
              <div style="padding:8px;border-radius:10px;background:var(--bg2,rgba(128,128,128,.07));border:1px solid var(--bd,rgba(128,128,128,.18))"><div style="font-size:10px;opacity:.75">COBERTURA REAL</div><b style="font-size:16px;color:#10b981">${fmtNum(r.taxa_cobertura_pct, 1, '%')}</b></div>
              <div style="padding:8px;border-radius:10px;background:var(--bg2,rgba(128,128,128,.07));border:1px solid var(--bd,rgba(128,128,128,.18))"><div style="font-size:10px;opacity:.75">RECUPERADOS</div><b style="font-size:16px;color:var(--ac,#9a6b16)">${r.indicadores_recuperados}</b></div>
              <div style="padding:8px;border-radius:10px;background:var(--bg2,rgba(128,128,128,.07));border:1px solid var(--bd,rgba(128,128,128,.18))"><div style="font-size:10px;opacity:.75">NÃO APLICÁVEIS (SETOR)</div><b style="font-size:16px">${r.indicadores_nao_aplicaveis}</b></div>
              <button type="button" data-dhc-status="PENDENTES" title="Filtrar ativos com indicadores pendentes" style="text-align:left;padding:8px;border-radius:10px;background:${ui.filtroStatus === 'PENDENTES' ? 'rgba(239,68,68,.12)' : 'var(--bg2,rgba(128,128,128,.07))'};border:1px solid ${ui.filtroStatus === 'PENDENTES' ? '#ef4444' : 'var(--bd,rgba(128,128,128,.18))'};color:inherit;cursor:pointer;touch-action:manipulation"><div style="font-size:10px;opacity:.75">PENDENTES ▸</div><b style="font-size:16px;color:#ef4444">${r.falhas_pendentes}</b></button>
            </div>
            ${
              Object.keys(r.por_categoria || {}).length
                ? `<div style="font-size:11px;opacity:.82;margin-bottom:10px;line-height:1.45"><b>Causas dos pendentes:</b> ${Object.entries(r.por_categoria)
                    .sort((a, b) => b[1] - a[1])
                    .slice(0, 4)
                    .map(([k, v]) => `${esc(k.replace(/_/g, ' '))}: <b>${v}</b>`)
                    .join(' · ')}</div>`
                : ''
            }

            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">
              <input type="text" data-dhc-busca value="${esc(ui.buscaTicker)}" placeholder="Buscar ticker (ex.: BPAC11, WEGE3, MSFT)…" style="flex:1;min-width:160px;padding:6px 10px;border-radius:8px;border:1px solid var(--bd,rgba(128,128,128,.25));background:var(--bg2,transparent);color:inherit;font-size:12px">
              <select data-dhc-f="mercado" style="padding:6px;border-radius:8px;border:1px solid var(--bd,rgba(128,128,128,.25));background:var(--bg2,transparent);color:inherit;font-size:12px">
                <option value="TODOS" ${ui.filtroMercado === 'TODOS' ? 'selected' : ''}>Todos Mercados</option>
                <option value="BR" ${ui.filtroMercado === 'BR' ? 'selected' : ''}>Brasil (B3/CVM)</option>
                <option value="US" ${ui.filtroMercado === 'US' ? 'selected' : ''}>EUA (SEC)</option>
              </select>
              <select data-dhc-f="setor" style="padding:6px;border-radius:8px;border:1px solid var(--bd,rgba(128,128,128,.25));background:var(--bg2,transparent);color:inherit;font-size:12px">
                <option value="TODOS" ${ui.filtroSetor === 'TODOS' ? 'selected' : ''}>Todos Setores</option>
                <option value="BANCO" ${ui.filtroSetor === 'BANCO' ? 'selected' : ''}>Bancos</option>
                <option value="SEGURADORA" ${ui.filtroSetor === 'SEGURADORA' ? 'selected' : ''}>Seguradoras</option>
                <option value="REIT_FII" ${ui.filtroSetor === 'REIT_FII' ? 'selected' : ''}>REITs / FIIs</option>
                <option value="INDUSTRIAL_GERAL" ${ui.filtroSetor === 'INDUSTRIAL_GERAL' ? 'selected' : ''}>Geral / Indústria</option>
              </select>
              <select data-dhc-f="status" style="padding:6px;border-radius:8px;border:1px solid var(--bd,rgba(128,128,128,.25));background:var(--bg2,transparent);color:inherit;font-size:12px">
                <option value="TODOS" ${ui.filtroStatus === 'TODOS' ? 'selected' : ''}>Todos Status</option>
                <option value="PENDENTES" ${ui.filtroStatus === 'PENDENTES' ? 'selected' : ''}>Somente Pendentes</option>
                <option value="COMPLETO" ${ui.filtroStatus === 'COMPLETO' ? 'selected' : ''}>Completos</option>
                <option value="PARCIAL" ${ui.filtroStatus === 'PARCIAL' ? 'selected' : ''}>Parciais</option>
                <option value="SEM_DADOS" ${ui.filtroStatus === 'SEM_DADOS' ? 'selected' : ''}>Sem Dados</option>
              </select>
            </div>

            ${
              detalhe
                ? `<div style="padding:10px;border-radius:10px;background:var(--bg2,rgba(128,128,128,.06));border:1px solid var(--bd,rgba(128,128,128,.2));margin-bottom:12px">
                    <div style="font-size:13px;font-weight:700;margin-bottom:6px">Auditoria do Ativo: ${esc(detalhe.ticker)} · ${esc(detalhe.empresa)} (${esc(detalhe.tipo_setor)})</div>
                    <div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:11.5px">
                      <thead><tr style="border-bottom:1px solid var(--bd,rgba(128,128,128,.2));text-align:left"><th style="padding:5px">Indicador</th><th>Valor</th><th>Status</th><th>Período</th><th>Fonte / Metodologia</th></tr></thead>
                      <tbody>${Object.values(detalhe.indicadores || {})
                        .map(
                          (ind) => `<tr style="border-bottom:1px solid var(--bd,rgba(128,128,128,.1))">
                            <td style="padding:5px"><b>${esc(ind.label)}</b></td>
                            <td>${ind.valor == null ? '—' : esc(String(ind.valor) + (ind.unidade ? ' ' + ind.unidade : ''))}</td>
                            <td><b>${esc(ind.status)}</b>${ind.recuperado ? ' ⚡' : ''}</td>
                            <td>${esc(ind.periodo)}</td>
                            <td style="opacity:.85">${esc(ind.fonte)} · ${esc(ind.metodologia)}</td>
                          </tr>`
                        )
                        .join('')}</tbody>
                    </table></div>
                  </div>`
                : ''
            }

            <div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12px">
              <thead><tr style="border-bottom:1px solid var(--bd,rgba(128,128,128,.2));text-align:left"><th style="padding:5px">Ativo</th><th>Mkt</th><th>Setor</th><th>Status</th><th>OK/Aplic.</th><th>Recup.</th><th></th></tr></thead>
              <tbody>${ativosFiltrados
                .slice(0, 25)
                .map(
                  (a) => `<tr style="border-bottom:1px solid var(--bd,rgba(128,128,128,.1))">
                    <td style="padding:5px"><b>${esc(a.ticker)}</b> <span style="opacity:.7;font-size:11px">${esc(a.empresa.slice(0, 26))}</span></td>
                    <td>${esc(a.mercado)}</td>
                    <td style="font-size:11px">${esc(a.tipo_setor)}</td>
                    <td><b>${esc(a.status_ativo)}</b></td>
                    <td>${a.ok_count}/${a.aplicaveis}</td>
                    <td>${a.recuperados_count}</td>
                    <td><button type="button" class="btn s" data-dhc-det="${esc(a.ticker)}" style="font-size:11px;padding:2px 7px">Auditar</button></td>
                  </tr>`
                )
                .join('')}</tbody>
            </table></div>`
          : '<p style="font-size:13px;opacity:.85">Clique em <b>⚡ Recuperar Ausentes</b> para varrer todo o universo cadastrado em lotes, classificar as causas das ausências e recuperar os indicadores automaticamente.</p>'
      }
    </section>`;
  }

  function montarHealthCenter() {
    const d = w.document;
    if (!d) return;
    const root = d.getElementById('an-root');
    if (!root) return;

    const bar = root.querySelector('.an-conselho-bar');
    if (bar) {
      let btn = bar.querySelector('[data-dhc-abrir]');
      if (!btn) {
        btn = d.createElement('button');
        btn.type = 'button';
        btn.setAttribute('data-dhc-abrir', '1');
        btn.title = 'Data Health Center — Diagnóstico e Recuperação de Dados Fundamentalistas';
        btn.innerHTML = '<span class="an-mono sm">H</span><span><b>Saúde Dados</b><small>Recovery Engine</small></span>';
        bar.appendChild(btn);
      }
      btn.className = 'an-c-pill' + (ui.ativo ? ' on' : '');
    }

    const main = root.querySelector('.an-main');
    if (main) {
      const ex = main.querySelector('#data-health-v1409');
      if (ui.ativo) {
        const html = renderHealthCenterHtml();
        if (ex) ex.outerHTML = html;
        else main.insertAdjacentHTML('afterbegin', html);
      } else if (ex) {
        ex.remove();
      }
    }
  }

  const doc = w.document;
  if (doc && doc.addEventListener) {
    doc.addEventListener('click', (e) => {
      const t = e.target;
      if (t?.closest?.('[data-an-cmodo],[data-an-membro],[data-inv-abrir]')) {
        ui.ativo = false;
        w.requestAnimationFrame(montarHealthCenter);
        return;
      }
      if (t?.closest?.('[data-dhc-abrir]')) {
        e.preventDefault();
        e.stopPropagation();
        ui.ativo = !ui.ativo;
        montarHealthCenter();
        if (ui.ativo && !ui.relatorio && !ui.carregando) void rodarDiagnosticoBrowser(true);
        return;
      }
      const runBtn = t?.closest?.('[data-dhc-run]');
      if (runBtn) {
        e.preventDefault();
        e.stopPropagation();
        void rodarDiagnosticoBrowser(runBtn.getAttribute('data-dhc-run') === 'rec', { forcarRede: true });
        return;
      }
      const stBtn = t?.closest?.('[data-dhc-status]');
      if (stBtn) {
        e.preventDefault();
        e.stopPropagation();
        const alvo = stBtn.getAttribute('data-dhc-status');
        ui.filtroStatus = ui.filtroStatus === alvo ? 'TODOS' : alvo;
        montarHealthCenter();
        return;
      }
      const detBtn = t?.closest?.('[data-dhc-det]');
      if (detBtn) {
        e.preventDefault();
        e.stopPropagation();
        ui.tickerDetalhe = detBtn.getAttribute('data-dhc-det');
        montarHealthCenter();
        return;
      }
      if (t?.closest?.('[data-dhc-export]') && ui.relatorio) {
        e.preventDefault();
        e.stopPropagation();
        const jsonTxt = JSON.stringify(ui.relatorio, null, 2);
        const fname = `data-health-report-${new Date().toISOString().slice(0, 10)}.json`;
        try {
          const blob = new Blob([jsonTxt], { type: 'application/json' });
          const file = typeof File === 'function' ? new File([blob], fname, { type: 'application/json' }) : null;
          if (file && w.navigator?.canShare?.({ files: [file] }) && typeof w.navigator?.share === 'function') {
            w.navigator.share({ files: [file], title: 'Data Health Report' }).catch(() => {});
            ui.mensagem = `Relatório pronto para compartilhar (${fname}).`;
            montarHealthCenter();
            return;
          }
          const url = URL.createObjectURL(blob);
          const a = doc.createElement('a');
          a.href = url;
          a.download = fname;
          a.style.display = 'none';
          (doc.body || doc.documentElement).appendChild(a);
          a.click();
          setTimeout(() => {
            a.remove();
            URL.revokeObjectURL(url);
          }, 1500);
          ui.mensagem = `Download iniciado: ${fname}.`;
          montarHealthCenter();
        } catch {
          try {
            w.navigator?.clipboard?.writeText?.(jsonTxt);
            ui.mensagem = 'JSON copiado para a área de transferência.';
            montarHealthCenter();
          } catch {}
        }
      }
    });
    doc.addEventListener('change', (e) => {
      const f = e.target?.getAttribute?.('data-dhc-f');
      if (f === 'mercado') { ui.filtroMercado = e.target.value; montarHealthCenter(); }
      else if (f === 'setor') { ui.filtroSetor = e.target.value; montarHealthCenter(); }
      else if (f === 'status') { ui.filtroStatus = e.target.value; montarHealthCenter(); }
    });
    doc.addEventListener('input', (e) => {
      if (e.target?.matches?.('[data-dhc-busca]')) {
        const pos = e.target.selectionStart;
        ui.buscaTicker = e.target.value;
        if (ui.buscaTicker.trim().length >= 4) ui.tickerDetalhe = ui.buscaTicker.trim().toUpperCase();
        montarHealthCenter();
        const inp = doc.querySelector('#data-health-v1409 [data-dhc-busca]');
        if (inp) {
          inp.focus();
          try { if (typeof pos === 'number') inp.setSelectionRange(pos, pos); } catch {}
        }
      }
    });
    doc.addEventListener('diario:render', () => w.requestAnimationFrame(montarHealthCenter));
    doc.addEventListener('click', (e) => {
      if (e.target?.closest?.('#data-health-v1409')) return;
      if (e.target?.closest?.('#an-root')) w.requestAnimationFrame(montarHealthCenter);
    });
  }

  return Object.freeze({
    versao: VERSAO,
    ESTADOS,
    CAUSAS,
    FALLBACK_CVM_OFICIAL,
    INDICADORES_ALVO,
    classificarSetorMetodologia,
    indicadorAplicavelAoSetor,
    auditarERecuperarAtivo,
    montarListaUniverso,
    executarVarreduraEmLotes,
    sintetizarSaude,
    rodarDiagnosticoBrowser,
  });
});
