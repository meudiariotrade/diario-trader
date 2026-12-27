/* v1419 — DATA RECOVERY ENGINE & DATA HEALTH CENTER (Diário de Trader)
 * Sistema permanente de auditoria, diagnóstico, classificação setorial, resolução de identidade,
 * backfill histórico, persistência verificada e recuperação automática em massa de dados
 * fundamentalistas (Brasil CVM DFP/ITR + FIIs + Screener B3 e EUA SEC EDGAR + Screener US).
 *  - 7 estados semânticos: OK, MISSING, STALE, ERROR, NOT_APPLICABLE, INSUFFICIENT_DATA, PENDING
 *  - Classificação fina de causas: distingue Não publicado, Indisponível na fonte, Ainda não coletado,
 *    Base negativa/prejuízo, Histórico incompleto, Empresa sem correspondência e Não aplicável ao setor
 *  - Camada de identificação multi-chave (Ticker, CNPJ, Prefixo de Emissor B3, Razão Social CVM e Alias US)
 *  - Indexação correta dos arrays oficiais cvm-dre-2026.json, cvm-demonstracoes-2026.json e cvm-emissores-2026.json
 *  - Backfill automático de períodos históricos faltantes com validação temporal e anti-duplicação
 *  - Validação de integridade pré e pós-gravação (nunca contabiliza como recuperado sem persistência verificada)
 *  - Painel DATA HEALTH CENTER com drill-down clicável em todas as 8 categorias
 * Zero tabelas Supabase extras · Fora do snapshot D1 · 100% compatível com Desktop, iPhone e Node tests.
 */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioDataRecovery = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  /* v1436: fórmula de Graham pela fonte única (DiarioScreenersInteligencia), a mesma de Rankings, Análises e PDFs. */
  const SIg = () => (w && w.DiarioScreenersInteligencia) || (typeof require === 'function' ? (() => { try { return require('../analysis/screeners-inteligencia.js'); } catch (_) { return null; } })() : null);
  const grahamU = (lpa, vpa) => { const s = SIg(); return s && s.grahamValor ? s.grahamValor(lpa, vpa) : null; };
  const grahamMult = (preco, pl, pvp) => { const s = SIg(); return s && s.grahamPorMultiplos ? s.grahamPorMultiplos(preco, pl, pvp) : null; };

  const VERSAO = 1428;
  const CHECKPOINT_KEY = 'dt-data-health-checkpoint-v1409';
  const REPORT_KEY = 'dt-data-health-report-v1409';
  const STORE_KEY = 'dt-data-health-store-v1415';
  const HISTORY_KEY = 'dt-data-health-history-v1415';
  const AUTO_REFRESH_TTL_MS = 24 * 60 * 60 * 1000;
  const IDB_NAME = 'diario-research-recovery-v1415';
  const IDB_STORE = 'indicadores';
  const SCREENERS_BASE = 'https://diario-screeners-quant.lucianosilva43567.workers.dev';
  const RAW_GITHUB = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/';
  const RAW_SCREENER_BASE = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/screeners-dados/dados-publicos/';
  // v1423: cotação + fundamentos (TradingView, coleta no GitHub Actions) dos tickers CVM fora do Screener BR elegível
  const COMPLEMENTO_BR_PATH = './dados-publicos/fundamentos-complemento-br.json';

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
    NAO_PUBLICADO: '10a. Informação não publicada pela empresa',
    INDISPONIVEL_FONTE: '10b. Informação indisponível na fonte',
    NAO_COLETADO: '10c. Informação ainda não coletada',
    DESATUALIZADO: '11. Dados desatualizados',
    DIVERGENCIA_FONTES: '12. Divergência entre fontes',
    BASE_NEGATIVA: '13. Base negativa ou prejuízo (não significativo)',
    SEM_NEGOCIACAO: '14. Ticker sem negociação na B3 (sem cotação na fonte)',
  });

  // Fallback oficial CVM verificado para emissores listados (Units/ações/classes sem linha direta no FCA simples)
  const FALLBACK_CVM_OFICIAL = Object.freeze({
    BPAC11: '30306294000145',
    BPAC3: '30306294000145',
    BPAC5: '30306294000145',
    B3SA3: '09346601000125',
    SANB11: '90400888000142',
    TAEE11: '07859971000130',
    KLBN11: '89637490000145',
    ENGI11: '00864214000106',
    ALUP11: '08364948000138',
    SAPR11: '76484013000145',
    CPLE11: '76483817000120',
    IGTI11: '60543816000193',
    CXSE3: '34020354000110',
    BBSE3: '17344597000194',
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

  const normCnpj = (v) => {
    const d = String(v || '').replace(/\D/g, '');
    return d.length === 14 ? d : null;
  };

  const normNomeEmpresa = (s) =>
    String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/\b(S\.?A\.?|S\/A|LTDA|CIA|COMPANHIA|HOLDING|HOLDINGS|PARTICIPACOES|PARTICIPACAO|INC|CORP|CORPORATION|PLC|LTD|GROUP|CO)\b/g, ' ')
      .replace(/[^A-Z0-9]+/g, ' ')
      .trim();

  /* =========================================================================
   * 1. METODOLOGIA SETORIAL BR + EUA (NOT_APPLICABLE vs APLICÁVEL)
   * ========================================================================= */

  const RE_BANCOS_TK = /^(BPAC|ITUB|BBDC|BBAS|SANB|ABCB|BMGB|BPAN|PINE|BRSR|BSBR|INBR|NU|JPM|BAC|WFC|C|GS|MS|USB|PNC|TFC|BK|STT|COF|MTB|FITB|HBAN|RF|CFG|KEY|NTRS|SCHW|ALLY|SYF|DFS|CMA|ZION|FHN|WAL|EWBC|BOKF|SNV|CFR|PB|HWC|UMBF|ONB|WTFC|PNFP|VLY|FNB|CBSH|BKU|BPOP|UBSI|CADE|IBKR)$/i;
  const RE_SEGURADORAS_TK = /^(PSSA|BBSE|CXSE|IRBR|WIZC|BRK\.?[AB]|PGR|CB|TRV|ALL|MET|PRU|AFL|AIG|HIG|ACGL|CINF|L|GL|AIZ|EG|WRB|MKL|AFG|RNR|RE|CNA|ORI|UNM|BHF|CNO|FNF|FAF|RYAN|BRO|AJG|MMC|AON|WTW|ERIE|KNSL|RLI|THG|KMPR|SIGI|ROOT|LMND)$/i;
  const RE_REITS_TK = /^(PLD|AMT|EQIX|WELL|SPG|O|PSA|DLR|CCI|VICI|EXR|AVB|EQR|SBAC|WY|ARE|VTR|ESS|MAA|UDR|HST|KIM|REG|BXP|FRT|CPT|INVH|IRM|SUI|ELS|CUBE|REXR|FR|STAG|EGP|NSA|COLD|DOC|OHI|MPW|HR|SBRA|LTC|NHI|NNN|ADC|EPRT|WPC|BNL|GLPI|LAMR|OUT|RHP|PK|SHO|PEB|APLE|XHR|DRH|RLJ|VNO|SLG|HIW|CUZ|DEI|KRC|PDM|BDN|JBGS|MAC|SKT|BRX|KRG|ROIC|SITC|AKR|UE|PECO|CTRE|IIPR|SAFE|LXP|GNL|NLCP)$/i;
  const RE_HOLDING_FIN_TK = /^(B3SA3|ITSA3|ITSA4|XP|STNE|PAGS|BLK|BX|KKR|APO|CG|ARES|OWL|TPG|ICE|CME|NDAQ|CBOE|SPGI|MCO|MSCI|FDS|TROW|BEN|IVZ|AMP|RJF|SF|LPLA|EVR|LAZ|MC|PJT|HLI|JEFF|JEF|AXP|V|MA|PYPL|SQ|XYZ|FIS|FI|GPN|COIN|HOOD|SOFI|AFRM|UPST|LC)$/i;

  function classificarSetorMetodologia(setor = '', nome = '', ticker = '') {
    const s = `${setor} ${nome}`.toLowerCase();
    const tk = String(ticker || '').trim().toUpperCase();
    const tkBase = tk.replace(/\d+$/, '');

    if (
      /\bbanco\b|\bbancos\b|intermedia[cç][aã]o financeira|banking|\bbank\b|major banks|regional banks|investment banks|savings banks|btg pactual|itau unibanco|bradesco|santander/i.test(s) ||
      RE_BANCOS_TK.test(tk) ||
      (/^(BPAC|ITUB|BBDC|BBAS|SANB|ABCB|BMGB|BPAN|PINE|BRSR|INBR)$/i.test(tkBase))
    ) {
      return 'BANCO';
    }
    if (
      /segurador|seguros|previd[eê]ncia|ressegur|insurance|reinsurance|life\/health|property\/casualty|multi-line insurance/i.test(s) ||
      RE_SEGURADORAS_TK.test(tk) ||
      /^(PSSA|BBSE|CXSE|IRBR|WIZC)$/i.test(tkBase)
    ) {
      return 'SEGURADORA';
    }
    if (
      /\breit\b|real estate investment trust|fundo imobili[aá]rio|\bfii\b|equity real estate|mortgage reit|tijolo|papel|h[ií]brido|multicategoria/i.test(s) ||
      RE_REITS_TK.test(tk)
    ) {
      return 'REIT_FII';
    }
    if (
      /bolsa de valores|corretora|gestora de recursos|asset management|investment managers|capital markets|financial conglomerates|specialty finance|consumer finance|credit services|servi[cç]os financeiros diversos|holding financeira/i.test(s) ||
      RE_HOLDING_FIN_TK.test(tk)
    ) {
      return 'HOLDING_FINANCEIRA';
    }
    return 'INDUSTRIAL_GERAL';
  }

  // v1428: código SIC oficial da SEC (cadastro submissions) para empresas dos EUA que a classificação
  // por nome/setor deixou como industriais: bancos, seguradoras, REITs e financeiras pela fonte oficial.
  function tipoSetorPorSic(sic) {
    const n = Number(String(sic || '').trim());
    if (!Number.isFinite(n) || n <= 0) return null;
    if (n >= 6020 && n <= 6036) return 'BANCO';
    if (n >= 6310 && n <= 6411) return 'SEGURADORA';
    if (n === 6798) return 'REIT_FII';
    if ((n >= 6140 && n <= 6199) || (n >= 6200 && n <= 6299)) return 'HOLDING_FINANCEIRA';
    return null;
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
    if (tipoSetor === 'HOLDING_FINANCEIRA') {
      if (['dl_ebitda'].includes(indicador)) {
        return { aplicavel: false, motivo: 'Holdings financeiras, bolsas e gestoras possuem estrutura de capital financeira; DL/EBITDA industrial não se aplica.' };
      }
    }
    return { aplicavel: true, motivo: '' };
  }

  /* =========================================================================
   * 1A. CAMADA DE INDEXAÇÃO DE FONTES & RESOLUÇÃO DE IDENTIDADE MULTI-CHAVE
   * ========================================================================= */

  function indexarDocumentosCvmPorCnpj(docFonte) {
    const map = new Map();
    if (!docFonte || !docFonte.documentos) return map;
    if (Array.isArray(docFonte.documentos)) {
      for (const d of docFonte.documentos) {
        const cn = normCnpj(d?.cnpj);
        if (!cn) continue;
        const prev = map.get(cn);
        // Preserva o documento mais recente (por competencia / publicado_em) sem duplicar
        if (!prev || String(d.competencia || '') >= String(prev.competencia || '')) {
          map.set(cn, d);
        }
      }
    } else if (typeof docFonte.documentos === 'object') {
      for (const [k, d] of Object.entries(docFonte.documentos)) {
        const cn = normCnpj(d?.cnpj || k);
        if (cn && d) map.set(cn, d);
      }
    }
    return map;
  }

  function construirIndicesIdentidade({
    cvm = null,
    sec = null,
    cvmDre2026 = null,
    cvmDem2026 = null,
    cvmEmissores2026 = null,
    fiis = null,
    screenerBR = [],
    screenerUS = [],
    complementoBR = null,
  } = {}) {
    const dre2026Map = indexarDocumentosCvmPorCnpj(cvmDre2026);
    const dem2026Map = indexarDocumentosCvmPorCnpj(cvmDem2026);

    // Índice prefixo B3 (4 letras) -> conjunto de CNPJs conhecidos em cvm.tickers
    const prefixoCnpjSet = new Map();
    const registrarPrefixo = (tk, cn) => {
      const m = /^([A-Z]{4})\d{1,2}$/.exec(String(tk || '').trim().toUpperCase());
      if (!m || !cn) return;
      let s = prefixoCnpjSet.get(m[1]);
      if (!s) {
        s = new Set();
        prefixoCnpjSet.set(m[1], s);
      }
      s.add(cn);
    };
    if (cvm?.tickers) {
      for (const [tk, cn] of Object.entries(cvm.tickers)) registrarPrefixo(tk, normCnpj(cn));
    }
    for (const [tk, cn] of Object.entries(FALLBACK_CVM_OFICIAL)) {
      if (cvm?.empresas?.[cn]) registrarPrefixo(tk, cn);
    }

    // Índice razão social normalizada -> CNPJ único (evita colisões ambíguas)
    const nomeCnpjUnico = new Map();
    const registrarNome = (nomeRaw, cn) => {
      const k = normNomeEmpresa(nomeRaw);
      if (!k || k.length < 4 || !cn) return;
      if (!nomeCnpjUnico.has(k)) nomeCnpjUnico.set(k, cn);
      else if (nomeCnpjUnico.get(k) !== cn) nomeCnpjUnico.set(k, '__AMBIGUO__');
    };
    if (cvm?.empresas) {
      for (const [cnRaw, emp] of Object.entries(cvm.empresas)) {
        const cn = normCnpj(cnRaw);
        if (cn && emp?.n) registrarNome(emp.n, cn);
      }
    }
    if (Array.isArray(cvmEmissores2026?.emissores)) {
      for (const em of cvmEmissores2026.emissores) {
        const cn = normCnpj(em?.cnpj);
        if (!cn || !cvm?.empresas?.[cn]) continue;
        for (const nm of Array.isArray(em.nomes) ? em.nomes : []) registrarNome(nm, cn);
      }
    }

    // Índices de Screener BR (por ticker, CNPJ e prefixo 4 letras para herança segura de métricas do emissor)
    const scrBrPorTicker = new Map();
    const scrBrPorCnpj = new Map();
    const scrBrPorPrefixo = new Map();
    for (const r of Array.isArray(screenerBR) ? screenerBR : []) {
      const tk = String(r?.ticker || r?.tk || '').trim().toUpperCase();
      if (!tk) continue;
      scrBrPorTicker.set(tk, r);
      const cn = normCnpj(r.cnpj) || normCnpj(cvm?.tickers?.[tk]) || normCnpj(FALLBACK_CVM_OFICIAL[tk]);
      if (cn && !scrBrPorCnpj.has(cn)) scrBrPorCnpj.set(cn, r);
      const m = /^([A-Z]{4})\d{1,2}$/.exec(tk);
      if (m && !scrBrPorPrefixo.has(m[1])) scrBrPorPrefixo.set(m[1], r);
    }

    // v1423: complemento BR (tickers CVM fora do Screener elegível) + lista de tickers sem cotação na fonte
    const compBrPorTicker = new Map();
    const compBrSemNegociacao = new Set();
    const compRows = Array.isArray(complementoBR?.rows) ? complementoBR.rows : Array.isArray(complementoBR) ? complementoBR : [];
    for (const r of compRows) {
      const tk = String(r?.ticker || '').trim().toUpperCase();
      if (tk && num(r?.preco_referencia) > 0) compBrPorTicker.set(tk, r);
    }
    // v1424: todas as linhas (Screener elegível + complemento) agrupadas por CNPJ, para buscar
    // indicadores corporativos (ROE, ROIC, DL/EBITDA) em outra classe da mesma empresa (ON/PN/unit).
    const linhasBrPorCnpj = new Map();
    const registrarLinhaCnpj = (r) => {
      const tk = String(r?.ticker || r?.tk || '').trim().toUpperCase();
      const cn = normCnpj(r?.cnpj) || normCnpj(cvm?.tickers?.[tk]) || normCnpj(FALLBACK_CVM_OFICIAL[tk]) || normCnpj(r?.emissor_cnpj);
      if (!tk || !cn) return;
      if (!linhasBrPorCnpj.has(cn)) linhasBrPorCnpj.set(cn, []);
      linhasBrPorCnpj.get(cn).push(r);
    };
    for (const r of Array.isArray(screenerBR) ? screenerBR : []) registrarLinhaCnpj(r);
    for (const r of compRows) if (num(r?.preco_referencia) > 0) registrarLinhaCnpj(r);
    for (const t of Array.isArray(complementoBR?.nao_encontrados) ? complementoBR.nao_encontrados : []) {
      const tk = String(t || '').trim().toUpperCase();
      if (tk && !compBrPorTicker.has(tk)) compBrSemNegociacao.add(tk);
    }

    // Índices de Screener US (normalizando ponto <-> hífen, ex.: BRK.B <-> BRK-B)
    const scrUsPorTicker = new Map();
    const scrUsPorAlias = new Map();
    const aliasUs = (tk) => String(tk || '').trim().toUpperCase().replace(/[.-]/g, '');
    for (const r of Array.isArray(screenerUS) ? screenerUS : []) {
      const tk = String(r?.ticker || r?.tk || '').trim().toUpperCase();
      if (!tk) continue;
      scrUsPorTicker.set(tk, r);
      scrUsPorAlias.set(aliasUs(tk), r);
    }

    // Índice SEC por alias e por CIK
    const secPorAlias = new Map();
    const secPorCik = new Map();
    if (sec?.tickers) {
      for (const [tkRaw, obj] of Object.entries(sec.tickers)) {
        const tk = String(tkRaw).trim().toUpperCase();
        secPorAlias.set(aliasUs(tk), { tk, data: obj });
        const cik = String(obj?.cik || '').replace(/\D/g, '').replace(/^0+/, '');
        if (cik) secPorCik.set(cik, { tk, data: obj });
      }
    }

    // Índice FIIs (dados-publicos/fiis.json)
    const fiisPorTicker = new Map();
    const fiisLista = Array.isArray(fiis?.rows) ? fiis.rows : Array.isArray(fiis?.fiis) ? fiis.fiis : [];
    for (const f of fiisLista) {
      const tk = String(f?.ticker || '').trim().toUpperCase();
      if (tk) fiisPorTicker.set(tk, f);
    }

    return {
      dre2026Map,
      dem2026Map,
      prefixoCnpjSet,
      nomeCnpjUnico,
      scrBrPorTicker,
      scrBrPorCnpj,
      scrBrPorPrefixo,
      compBrPorTicker,
      compBrSemNegociacao,
      linhasBrPorCnpj,
      scrUsPorTicker,
      scrUsPorAlias,
      secPorAlias,
      secPorCik,
      fiisPorTicker,
      aliasUs,
    };
  }

  /**
   * Resolve a identidade canônica de um ativo cruzando Ticker, CNPJ, Prefixo de Emissor B3,
   * Razão Social CVM e Alias/CIK SEC — sem jamais associar empresas distintas.
   */
  function resolverIdentidadeAtivo({ ticker, mercado = 'BR', cvm = null, sec = null, screenerRow = null, indices = null, recuperar = true }) {
    const tk = String(ticker || '').trim().toUpperCase();
    const mkt = String(mercado || 'BR').toUpperCase();
    const idx = indices || construirIndicesIdentidade({ cvm, sec });

    if (mkt === 'BR') {
      let cnpj = normCnpj(cvm?.tickers?.[tk]);
      let metodoVinculo = cnpj ? 'ticker_cvm' : null;
      let vinculoRecuperado = false;

      if (!cnpj && recuperar) {
        // 1. CNPJ direto vindo do Screener
        const cnScr = normCnpj(screenerRow?.cnpj);
        if (cnScr && cvm?.empresas?.[cnScr]) {
          cnpj = cnScr;
          metodoVinculo = 'cnpj_screener';
          vinculoRecuperado = true;
        }
      }
      if (!cnpj && recuperar && FALLBACK_CVM_OFICIAL[tk] && cvm?.empresas?.[FALLBACK_CVM_OFICIAL[tk]]) {
        cnpj = FALLBACK_CVM_OFICIAL[tk];
        metodoVinculo = 'fallback_cvm_oficial';
        vinculoRecuperado = true;
      }
      if (!cnpj && recuperar) {
        // 2. Mesmo emissor pelo prefixo de 4 letras (somente se único CNPJ!)
        const m = /^([A-Z]{4})\d{1,2}$/.exec(tk);
        const cSet = m ? idx.prefixoCnpjSet.get(m[1]) : null;
        if (cSet && cSet.size === 1) {
          const [unico] = [...cSet];
          if (cvm?.empresas?.[unico]) {
            cnpj = unico;
            metodoVinculo = 'prefixo_emissor_unico';
            vinculoRecuperado = true;
          }
        }
      }
      if (!cnpj && recuperar) {
        // 3. Match exato de razão social normalizada (somente se único!)
        const nm = normNomeEmpresa(screenerRow?.empresa || screenerRow?.company_name || screenerRow?.nome);
        const cnNome = nm ? idx.nomeCnpjUnico.get(nm) : null;
        if (cnNome && cnNome !== '__AMBIGUO__' && cvm?.empresas?.[cnNome]) {
          cnpj = cnNome;
          metodoVinculo = 'razao_social_cvm';
          vinculoRecuperado = true;
        }
      }

      const empCvm = cnpj && cvm?.empresas ? cvm.empresas[cnpj] || null : null;
      // Screener do mesmo emissor (para herdar métricas corporativas como ROIC / DL_EBITDA / ROE quando classe não veio no screener)
      let screenerEmissor = screenerRow || idx.scrBrPorTicker.get(tk) || null;
      let herdouScreenerEmissor = false;
      if (!screenerEmissor && recuperar) {
        if (cnpj && idx.scrBrPorCnpj.has(cnpj)) {
          screenerEmissor = idx.scrBrPorCnpj.get(cnpj);
          herdouScreenerEmissor = true;
        } else {
          const m = /^([A-Z]{4})\d{1,2}$/.exec(tk);
          const cSet = m ? idx.prefixoCnpjSet.get(m[1]) : null;
          if (m && (!cSet || cSet.size <= 1) && idx.scrBrPorPrefixo.has(m[1])) {
            screenerEmissor = idx.scrBrPorPrefixo.get(m[1]);
            herdouScreenerEmissor = true;
          }
        }
      }
      const fiiRow = idx.fiisPorTicker.get(tk) || null;
      // v1423: fora do Screener elegível, usa a linha própria do complemento (cotação e fundamentos do mesmo ticker)
      const eleg = screenerRow || idx.scrBrPorTicker.get(tk) || null;
      const comp = !eleg && recuperar && idx.compBrPorTicker ? idx.compBrPorTicker.get(tk) || null : null;
      if (!screenerEmissor && comp) screenerEmissor = comp;
      return {
        cnpj,
        empCvm,
        empSec: null,
        fiiRow,
        screenerDireto: eleg || comp,
        screenerEmissor,
        herdouScreenerEmissor,
        vinculoRecuperado,
        metodoVinculo,
        viaComplemento: Boolean(comp),
        semNegociacao: Boolean(!eleg && !comp && idx.compBrSemNegociacao && idx.compBrSemNegociacao.has(tk)),
      };
    }

    // Mercado US (SEC EDGAR + Screener US)
    let empSec = sec?.tickers?.[tk] || null;
    let metodoVinculo = empSec ? 'ticker_sec' : null;
    let vinculoRecuperado = false;
    if (!empSec && recuperar) {
      const hitAlias = idx.secPorAlias.get(idx.aliasUs(tk));
      if (hitAlias) {
        empSec = hitAlias.data;
        metodoVinculo = 'alias_sec';
        vinculoRecuperado = true;
      } else if (screenerRow?.cik) {
        const cikNorm = String(screenerRow.cik).replace(/\D/g, '').replace(/^0+/, '');
        const hitCik = cikNorm ? idx.secPorCik.get(cikNorm) : null;
        if (hitCik) {
          empSec = hitCik.data;
          metodoVinculo = 'cik_sec';
          vinculoRecuperado = true;
        }
      }
    }
    const scrDireto = screenerRow || idx.scrUsPorTicker.get(tk) || idx.scrUsPorAlias.get(idx.aliasUs(tk)) || null;
    return {
      cnpj: null,
      empCvm: null,
      empSec,
      fiiRow: null,
      screenerDireto: scrDireto,
      screenerEmissor: scrDireto,
      herdouScreenerEmissor: Boolean(!screenerRow && scrDireto && !idx.scrUsPorTicker.has(tk)),
      vinculoRecuperado,
      metodoVinculo,
    };
  }

  /* =========================================================================
   * 1B. PERSISTÊNCIA LOCAL DEDICADA (FORA DO SYNC D1) + VALIDAÇÃO DE INTEGRIDADE
   * ========================================================================= */

  let _storeMem = null;

  function _getStorage(storage) {
    if (storage) return storage;
    try {
      return typeof w.localStorage !== 'undefined' ? w.localStorage : null;
    } catch {
      return null;
    }
  }

  function _gravarIndexedDBVerificado(payload) {
    return new Promise((resolve) => {
      try {
        if (typeof w.indexedDB === 'undefined' || !w.indexedDB?.open) return resolve(false);
        const req = w.indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
        };
        req.onerror = () => resolve(false);
        req.onsuccess = () => {
          try {
            const db = req.result;
            const tx = db.transaction(IDB_STORE, 'readwrite');
            tx.objectStore(IDB_STORE).put(payload, 'latest');
            tx.onerror = () => { try { db.close(); } catch {} resolve(false); };
            tx.oncomplete = () => {
              try {
                const txRead = db.transaction(IDB_STORE, 'readonly');
                const getReq = txRead.objectStore(IDB_STORE).get('latest');
                getReq.onsuccess = () => {
                  const lido = getReq.result;
                  const ok = Boolean(
                    lido &&
                    lido.ativos &&
                    Object.keys(lido.ativos).length === Object.keys(payload.ativos || {}).length &&
                    Number(lido.total_indicadores) === Number(payload.total_indicadores)
                  );
                  try { db.close(); } catch {}
                  resolve(ok);
                };
                getReq.onerror = () => { try { db.close(); } catch {} resolve(false); };
              } catch {
                try { db.close(); } catch {}
                resolve(false);
              }
            };
          } catch {
            resolve(false);
          }
        };
      } catch {
        resolve(false);
      }
    });
  }

  function _espelharIndexedDB(payload) {
    void _gravarIndexedDBVerificado(payload);
  }

  function hidratarStoreDeIndexedDB() {
    return new Promise((resolve) => {
      try {
        if (_storeMem && _storeMem.total_indicadores > 0) return resolve(_storeMem);
        if (typeof w.indexedDB === 'undefined' || !w.indexedDB?.open) return resolve(null);
        const req = w.indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
        };
        req.onerror = () => resolve(null);
        req.onsuccess = () => {
          try {
            const db = req.result;
            const tx = db.transaction(IDB_STORE, 'readonly');
            const g = tx.objectStore(IDB_STORE).get('latest');
            g.onsuccess = () => {
              const parsed = g.result;
              if (parsed && typeof parsed.ativos === 'object' && parsed.ativos !== null) {
                _storeMem = parsed;
              }
              try { db.close(); } catch {}
              resolve(_storeMem);
            };
            g.onerror = () => { try { db.close(); } catch {} resolve(null); };
          } catch {
            resolve(null);
          }
        };
      } catch {
        resolve(null);
      }
    });
  }
  // Hidrata automaticamente do IndexedDB ao carregar no browser (essencial quando localStorage do iPhone está cheio)
  if (typeof w.indexedDB !== 'undefined' && typeof w.document !== 'undefined') {
    void hidratarStoreDeIndexedDB();
  }

  function carregarStoreIndicadores(storage = null) {
    if (!storage && _storeMem) return _storeMem;
    const st = _getStorage(storage);
    if (!st) return { versao: VERSAO, atualizado_em: null, ativos: {} };
    try {
      const raw = st.getItem(STORE_KEY);
      if (!raw) return { versao: VERSAO, atualizado_em: null, ativos: {} };
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.ativos === 'object' && parsed.ativos !== null) {
        if (!storage) _storeMem = parsed;
        return parsed;
      }
    } catch {}
    return { versao: VERSAO, atualizado_em: null, ativos: {} };
  }

  /**
   * Valida integridade de um indicador antes da gravação e pós-leitura do store.
   */
  function validarRegistroParaPersistencia(chave, ticker, mercado, indKey, reg) {
    if (!chave || !ticker || !mercado || !indKey || !reg) return false;
    if (reg.status !== ESTADOS.OK) return false;
    const v = num(reg.valor);
    if (v == null || !Number.isFinite(v)) return false;
    if (!reg.periodo || String(reg.periodo).trim() === '') return false;
    return true;
  }

  /**
   * Persiste de forma deduplicada, validada e compacta todos os indicadores válidos (OK)
   * em chave local dedicada (fora do estado pessoal sincronizado no D1),
   * preservando indicadores válidos já gravados e confirmando a escrita pós-gravação.
   */
  function salvarIndicadoresRecuperados(ativos = [], storage = null) {
    const st = _getStorage(storage);
    const atual = carregarStoreIndicadores(storage);
    const mapa = { ...(atual.ativos || {}) };
    const agora = new Date().toISOString();
    let ativosAtualizados = 0;
    let indicadoresRejeitados = 0;
    const falhasPersistencia = [];

    for (const a of Array.isArray(ativos) ? ativos : []) {
      if (!a || !a.chave || !a.indicadores) continue;
      // Preserva indicadores válidos previamente salvos que não tenham sido reavaliados como OK agora
      const existente = mapa[a.chave]?.i ? { ...mapa[a.chave].i } : {};
      let mudou = false;
      for (const [k, reg] of Object.entries(a.indicadores)) {
        if (validarRegistroParaPersistencia(a.chave, a.ticker, a.mercado, k, reg)) {
          existente[k] = {
            v: Number(reg.valor),
            p: String(reg.periodo || 'n/d').slice(0, 32),
            f: String(reg.fonte || 'Base local').slice(0, 48),
            d: String(reg.data_divulgacao || 'n/d').slice(0, 16),
            r: reg.recuperado ? 1 : 0,
          };
          mudou = true;
        } else if (reg && reg.status === ESTADOS.OK) {
          indicadoresRejeitados++;
        }
      }
      if (Object.keys(existente).length > 0 && (mudou || !mapa[a.chave])) {
        mapa[a.chave] = {
          t: a.ticker,
          m: a.mercado,
          n: String(a.empresa || a.ticker).slice(0, 52),
          s: a.tipo_setor || 'INDUSTRIAL_GERAL',
          u: agora,
          i: existente,
        };
        ativosAtualizados++;
      }
    }

    let totalIndicadores = 0;
    for (const entry of Object.values(mapa)) {
      totalIndicadores += Object.keys(entry?.i || {}).length;
    }

    const payload = {
      versao: VERSAO,
      atualizado_em: agora,
      total_ativos: Object.keys(mapa).length,
      total_indicadores: totalIndicadores,
      ativos: mapa,
    };

    if (!storage) _storeMem = payload;
    let bytes = 0;
    let persistidoLocal = false;
    let verificadoPosGravacao = false;

    if (st) {
      const tentarGravar = (obj) => {
        const serialized = JSON.stringify(obj);
        st.setItem(STORE_KEY, serialized);
        const lido = st.getItem(STORE_KEY);
        if (!lido) return { ok: false, bytes: serialized.length };
        const parsed = JSON.parse(lido);
        const ok =
          parsed &&
          parsed.ativos &&
          Object.keys(parsed.ativos).length === Object.keys(obj.ativos).length &&
          Number(parsed.total_indicadores) === Number(obj.total_indicadores);
        return { ok, bytes: serialized.length };
      };
      try {
        const res = tentarGravar(payload);
        bytes = res.bytes;
        persistidoLocal = res.ok;
        verificadoPosGravacao = res.ok;
      } catch (err) {
        // Fallback de compactação: encurta rótulos de fonte/nome para caber em cota apertada sem perder nenhum valor!
        try {
          const compactoAtivos = {};
          for (const [k, entry] of Object.entries(mapa)) {
            const ci = {};
            for (const [ik, iv] of Object.entries(entry.i || {})) {
              ci[ik] = { v: iv.v, p: String(iv.p || '').slice(0, 16), f: String(iv.f || '').slice(0, 20), d: iv.d, r: iv.r };
            }
            compactoAtivos[k] = { t: entry.t, m: entry.m, n: String(entry.n || '').slice(0, 24), s: entry.s, u: entry.u, i: ci };
          }
          const payloadCompacto = { ...payload, ativos: compactoAtivos };
          const res2 = tentarGravar(payloadCompacto);
          bytes = res2.bytes;
          persistidoLocal = res2.ok;
          verificadoPosGravacao = res2.ok;
          if (!storage && res2.ok) _storeMem = payloadCompacto;
        } catch (err2) {
          persistidoLocal = false;
          verificadoPosGravacao = false;
          falhasPersistencia.push({
            etapa: 'localStorage',
            erro: String(err2?.message || err?.message || 'quota_excedida'),
          });
        }
      }
    } else {
      verificadoPosGravacao = true;
    }

    if (!storage) _espelharIndexedDB(payload);

    return {
      ativos_armazenados: Object.keys(mapa).length,
      ativos_atualizados: ativosAtualizados,
      indicadores_armazenados: verificadoPosGravacao ? totalIndicadores : 0,
      indicadores_em_memoria: totalIndicadores,
      indicadores_rejeitados: indicadoresRejeitados,
      bytes,
      persistido_local: persistidoLocal,
      verificado_pos_gravacao: verificadoPosGravacao,
      falhas_persistencia: falhasPersistencia,
      atualizado_em: agora,
    };
  }

  /**
   * Validação de integridade ponta-a-ponta após recuperação:
   * confere amostra + totais gravados, associação empresa/mercado, período e legibilidade pelo Research.
   */
  function validarIntegridadeStore(ativos = [], storage = null) {
    const store = carregarStoreIndicadores(storage);
    let verificados = 0;
    let falhasAssociacao = 0;
    let falhasPeriodo = 0;
    let falhasPersistencia = 0;
    let falhasResearch = 0;

    for (const a of Array.isArray(ativos) ? ativos : []) {
      if (!a || !a.chave || !a.indicadores) continue;
      const salvo = store?.ativos?.[a.chave];
      const okEntries = Object.entries(a.indicadores).filter(([, r]) => r && r.status === ESTADOS.OK && num(r.valor) != null);
      if (!okEntries.length) continue;

      if (!salvo || !salvo.i) {
        falhasPersistencia += okEntries.length;
        continue;
      }
      if (salvo.t !== a.ticker || salvo.m !== a.mercado) {
        falhasAssociacao++;
      }
      for (const [k, reg] of okEntries) {
        const sInd = salvo.i[k];
        if (!sInd || num(sInd.v) == null) {
          falhasPersistencia++;
        } else if (!sInd.p) {
          falhasPeriodo++;
        } else {
          verificados++;
        }
      }
      // Checagem rápida de leitura pelo Research (mesclarComScreener) para 1 amostra a cada 25 ativos
      if (verificados % 25 === 0) {
        const merged = mesclarComScreener({ ticker: a.ticker, mercado: a.mercado }, a.mercado, storage);
        if (!merged || !merged._recuperados) falhasResearch++;
      }
    }

    return {
      ok: falhasPersistencia === 0 && falhasAssociacao === 0 && falhasPeriodo === 0 && falhasResearch === 0,
      verificados,
      falhas_persistencia: falhasPersistencia,
      falhas_associacao: falhasAssociacao,
      falhas_periodo: falhasPeriodo,
      falhas_research: falhasResearch,
    };
  }

  function obterIndicadoresAtivo(ticker, mercado = 'BR', storage = null) {
    const tk = String(ticker || '').trim().toUpperCase();
    const mkt = String(mercado || 'BR').trim().toUpperCase();
    if (!tk) return null;
    const store = carregarStoreIndicadores(storage);
    return store?.ativos?.[`${mkt}:${tk}`] || null;
  }

  /**
   * Enriquece uma linha de screener para o módulo Research preenchendo APENAS
   * campos ausentes (null/undefined/NaN) com valores reais previamente recuperados
   * e armazenados, preservando 100% dos dados originais válidos e a rastreabilidade.
   */
  function mesclarComScreener(row, mercado = 'BR', storage = null) {
    if (!row || typeof row !== 'object') return row;
    const tk = String(row.ticker || row.tk || '').trim().toUpperCase();
    if (!tk) return row;
    const mkt = String(mercado || row.mercado || row.market || 'BR').toUpperCase();
    const saved = obterIndicadoresAtivo(tk, mkt, storage);
    if (!saved || !saved.i) return row;

    const ind = saved.i;
    const out = { ...row };
    const preenchidos = {};
    /* v1699: linha com ficha do Fiscal não é completada: vazio ali é prejuízo, banco ou prova que falhou, não buraco. */
    if (row.fiscal?.ate) return row;
    const preencherSeFaltar = (campo, indKey) => {
      if (num(out[campo]) == null && ind[indKey] && num(ind[indKey].v) != null) {
        out[campo] = ind[indKey].v;
        preenchidos[campo] = { fonte: ind[indKey].f, periodo: ind[indKey].p, atualizado_em: saved.u };
      }
    };

    preencherSeFaltar('roe', 'roe');
    preencherSeFaltar('roic', 'roic');
    preencherSeFaltar('pl', 'pl');
    if (num(out.dividend_yield) == null && num(out.dy) == null && ind.dy && num(ind.dy.v) != null) {
      out.dividend_yield = ind.dy.v;
      out.dy = ind.dy.v;
      preenchidos.dividend_yield = { fonte: ind.dy.f, periodo: ind.dy.p, atualizado_em: saved.u };
    }
    if (num(out.div_liq_ebitda) == null && num(out.net_debt_ebitda) == null && num(out.dl_ebitda) == null && ind.dl_ebitda && num(ind.dl_ebitda.v) != null) {
      out.div_liq_ebitda = ind.dl_ebitda.v;
      preenchidos.div_liq_ebitda = { fonte: ind.dl_ebitda.f, periodo: ind.dl_ebitda.p, atualizado_em: saved.u };
    }
    if (num(out.eps_growth_yoy) == null && ind.crescimento_lucros && num(ind.crescimento_lucros.v) != null) {
      out.eps_growth_yoy = ind.crescimento_lucros.v;
      preenchidos.eps_growth_yoy = { fonte: ind.crescimento_lucros.f, periodo: ind.crescimento_lucros.p, atualizado_em: saved.u };
    }
    if (num(out.preco_justo) == null && num(out.justo) == null && ind.preco_justo && num(ind.preco_justo.v) != null) {
      out.preco_justo = ind.preco_justo.v;
      preenchidos.preco_justo = { fonte: ind.preco_justo.f, periodo: ind.preco_justo.p, atualizado_em: saved.u };
    }
    if (num(out.anos_historico) == null && ind.historico && num(ind.historico.v) != null) {
      out.anos_historico = ind.historico.v;
      preenchidos.anos_historico = { fonte: ind.historico.f, periodo: ind.historico.p, atualizado_em: saved.u };
    }

    if (Object.keys(preenchidos).length > 0) {
      out._recuperados = preenchidos;
    }
    if (!out.tipo_setor_metodologia && saved.s) {
      out.tipo_setor_metodologia = saved.s;
    }
    return out;
  }

  function mesclarListaScreener(rows, mercado = 'BR', storage = null) {
    if (!Array.isArray(rows) || !rows.length) return rows;
    const store = carregarStoreIndicadores(storage);
    if (!store?.ativos || !Object.keys(store.ativos).length) return rows;
    return rows.map((r) => mesclarComScreener(r, mercado, storage));
  }

  function carregarHistoricoExecucoes(storage = null) {
    const st = _getStorage(storage);
    if (!st) return [];
    try {
      const arr = JSON.parse(st.getItem(HISTORY_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function registrarHistoricoExecucao(relatorio, storage = null) {
    const st = _getStorage(storage);
    const hist = carregarHistoricoExecucoes(storage);
    const anterior = hist.length ? hist[hist.length - 1] : null;
    const registro = {
      gerado_em: relatorio.gerado_em,
      taxa_cobertura_pct: relatorio.taxa_cobertura_pct,
      completos: relatorio.completos,
      parciais: relatorio.parciais,
      sem_dados: relatorio.sem_dados,
      indicadores_ok: relatorio.indicadores_ok,
      indicadores_recuperados: relatorio.indicadores_recuperados,
      indicadores_armazenados: relatorio.indicadores_armazenados || 0,
      falhas_pendentes: relatorio.falhas_pendentes,
      falhas_sync: relatorio.falhas_sync || 0, // v1490: lido pelo painel do Schwartz
    };
    const novoHist = [...hist.slice(-19), registro];
    if (st) {
      try {
        st.setItem(HISTORY_KEY, JSON.stringify(novoHist));
      } catch {}
    }
    return {
      anterior_pct: anterior ? anterior.taxa_cobertura_pct : null,
      atual_pct: relatorio.taxa_cobertura_pct,
      delta_pct: anterior ? round(relatorio.taxa_cobertura_pct - anterior.taxa_cobertura_pct, 1) : null,
      total_execucoes: novoHist.length,
    };
  }

  /* =========================================================================
   * 2. AUDITORIA, BACKFILL HISTÓRICO E RECUPERAÇÃO DETERMINÍSTICA POR ATIVO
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

  function detectarLacunasAnos(anosOrdenados) {
    if (!Array.isArray(anosOrdenados) || anosOrdenados.length < 2) return [];
    const set = new Set(anosOrdenados);
    const lacunas = [];
    for (let y = anosOrdenados[0]; y <= anosOrdenados[anosOrdenados.length - 1]; y++) {
      if (!set.has(y)) lacunas.push(y);
    }
    return lacunas;
  }

  /**
   * Extrai valores contábeis reais de cvm-dre-2026 / cvm-demonstracoes-2026 (ITR/DFP 2026).
   */
  function extrairDados2026Cvm(docDre, docDem) {
    const valLin = (doc, chave) => num(doc?.linhagem?.[chave]?.valor_reportado);
    const luc2026 = valLin(docDre, 'lucro_prejuizo_dre');
    const rec2026 = valLin(docDre, 'receita_liquida_dre');
    const pl2026 = valLin(docDem, 'patrimonio_liquido_bpp');
    const at2026 = valLin(docDem, 'ativo_total_bpa');
    const fco2026 = valLin(docDem, 'fluxo_caixa_operacional_dfc');
    const competencia = String(docDre?.competencia || docDem?.competencia || '');
    const anoComp = Number(competencia.slice(0, 4));
    const publicadoEm = String(docDre?.publicado_em || docDem?.publicado_em || '');
    const temDados = Boolean(docDre || docDem);
    return {
      temDados,
      ano: Number.isFinite(anoComp) && anoComp >= 2020 ? anoComp : 2026,
      competencia,
      publicadoEm,
      luc: luc2026,
      rec: rec2026,
      pl: pl2026,
      at: at2026,
      fco: fco2026,
    };
  }

  /**
   * Audita e recupera os 8 indicadores-chave de um único ativo usando fontes reais
   * (CVM DFP/ITR, SEC EDGAR 10-K, FIIs, Screeners BR/US e Store local verificado)
   * sem jamais inventar valores ou substituir ausência por zero.
   */
  function auditarERecuperarAtivo({
    ticker,
    mercado = 'BR',
    cvm = null,
    sec = null,
    cvmDre2026 = null,
    cvmDem2026 = null,
    cvmEmissores2026 = null,
    fiis = null,
    complementoBR = null,
    screenerRow = null,
    indices = null,
    storeExistente = null,
    agoraMs = Date.now(),
    recuperar = true,
  }) {
    const tk = String(ticker || '').trim().toUpperCase();
    const mkt = String(mercado || 'BR').toUpperCase();
    const moeda = mkt === 'BR' ? 'BRL' : 'USD';
    const indicadores = {};

    const idx =
      indices ||
      construirIndicesIdentidade({
        cvm,
        sec,
        cvmDre2026,
        cvmDem2026,
        cvmEmissores2026,
        fiis,
        screenerBR: mkt === 'BR' && screenerRow ? [screenerRow] : [],
        screenerUS: mkt === 'US' && screenerRow ? [screenerRow] : [],
        complementoBR,
      });

    // 1) Resolução de identidade multi-chave (Ticker, CNPJ, Prefixo B3, Razão Social, Alias/CIK US)
    const id = resolverIdentidadeAtivo({
      ticker: tk,
      mercado: mkt,
      cvm,
      sec,
      screenerRow,
      indices: idx,
      recuperar,
    });
    const { cnpj, empCvm, empSec, fiiRow, screenerDireto, screenerEmissor, herdouScreenerEmissor, vinculoRecuperado, metodoVinculo, viaComplemento, semNegociacao } = id;

    // v1424: indicador corporativo (mesmo CNPJ) lido de outra classe da empresa (ON/PN/unit)
    // quando a linha do próprio ticker não traz o campo. Nunca cruza CNPJs diferentes.
    const tickerLinha = (r) => String(r?.ticker || r?.tk || '').trim().toUpperCase();
    const corporativoBR = (reader) => {
      if (!recuperar || mkt !== 'BR') return null;
      if (herdouScreenerEmissor && screenerEmissor) {
        const v = reader(screenerEmissor);
        if (v != null) return { v, row: screenerEmissor };
      }
      const cn = normCnpj(cnpj);
      const linhas = cn && idx.linhasBrPorCnpj ? idx.linhasBrPorCnpj.get(cn) || [] : [];
      for (const r of linhas) {
        if (tickerLinha(r) === tk) continue;
        const v = reader(r);
        if (v != null) return { v, row: r };
      }
      return null;
    };

    const docDre2026 = mkt === 'BR' && cnpj ? idx.dre2026Map.get(cnpj) || null : null;
    const docDem2026 = mkt === 'BR' && cnpj ? idx.dem2026Map.get(cnpj) || null : null;
    const dados2026 = extrairDados2026Cvm(docDre2026, docDem2026);

    const savedAtivo = recuperar && storeExistente?.ativos ? storeExistente.ativos[`${mkt}:${tk}`] || null : null;
    const savedInd = savedAtivo?.i || null;

    const empresaNome = String(
      empCvm?.n || screenerDireto?.empresa || screenerDireto?.company_name || screenerDireto?.nome || screenerEmissor?.empresa || fiiRow?.ticker || tk
    ).trim();
    const setorBruto = String(
      empCvm?.s || screenerDireto?.setor || screenerDireto?.sector || screenerEmissor?.setor || (fiiRow ? `FII ${fiiRow.tipo || fiiRow.segmento || ''}` : 'Não classificado')
    ).trim();
    const semAnualSec = mkt === 'US' && !empSec ? sec?.sem_relatorio_anual?.[tk] || null : null;
    const tipoSetorBase = classificarSetorMetodologia(setorBruto, empresaNome, tk);
    const tipoSetor =
      mkt === 'US' && tipoSetorBase === 'INDUSTRIAL_GERAL'
        ? tipoSetorPorSic(empSec?.sic ?? semAnualSec?.sic) || tipoSetorBase
        : tipoSetorBase;

    // 2) Série histórica CVM (BR) com backfill automático de 2026 sem duplicação e em ordem cronológica
    const anosCvmSet = new Set(
      empCvm?.a
        ? Object.keys(empCvm.a)
            .map(Number)
            .filter(Number.isFinite)
        : []
    );
    const anosCvm = [...anosCvmSet].sort((a, b) => a - b);
    const backfill2026Aplicado = Boolean(recuperar && dados2026.temDados && !anosCvmSet.has(dados2026.ano));
    const anosComBackfill = backfill2026Aplicado ? [...anosCvm, dados2026.ano].sort((a, b) => a - b) : anosCvm;
    const lacunasCvm = detectarLacunasAnos(anosComBackfill);

    const ultAnoCvm = anosCvm.length ? anosCvm[anosCvm.length - 1] : null;
    const ultCvm = ultAnoCvm ? empCvm.a[String(ultAnoCvm)] || {} : null;
    const cvmData = cvm?.gerado_em ? String(cvm.gerado_em).slice(0, 10) : 'n/d';
    const secData = sec?.gerado_em ? String(sec.gerado_em).slice(0, 10) : 'n/d';
    const scrBase = screenerDireto || screenerEmissor;
    const scrData = scrBase?.fundamentais_em || scrBase?.preco_referencia_em?.slice(0, 10) || scrBase?.updated_at?.slice(0, 10) || null;
    const idadeBaseDias = diasDesde(mkt === 'BR' ? cvm?.gerado_em : sec?.gerado_em, agoraMs);
    const baseDesatualizada = idadeBaseDias != null && idadeBaseDias > 180;

    // Preço e múltiplos (preço/múltiplos por ação sempre priorizam screenerDireto ou fiiRow)
    // v1652: preço = preço único do app (DiarioDados.px, o mesmo de todas as telas); P/L e P/VP do Screener
    // refeitos por ele (DiarioDados.multiplos), para Graham, P/L e DY usarem o mesmo preço. Sem cotação, o da coleta.
    const precoColeta = num(screenerDireto?.preco_referencia ?? screenerDireto?.preco ?? screenerDireto?.price ?? screenerDireto?.c ?? fiiRow?.cotacao);
    let preco = precoColeta;
    let plScrRaw = num(screenerDireto?.pl ?? screenerDireto?.pe ?? screenerDireto?.p_l);
    let pvpScrRaw = num(screenerDireto?.pvp ?? screenerDireto?.pb ?? screenerDireto?.p_vp ?? fiiRow?.p_vp);
    try {
      const D = w.DiarioDados, P = w.DiarioPreco, Q = P?._quer, k = P?.chave ? P.chave(tk, mkt) : '', tinha = !!(k && Q && k in Q);
      const pu = D?.px ? num(D.px(tk, mkt, precoColeta)) : null;
      if (k && Q && !tinha) delete Q[k]; // a varredura em massa não entra na fila de busca do preço único
      if (pu > 0) {
        preco = pu;
        if (precoColeta > 0 && pu !== precoColeta && D.multiplos) {
          const m = D.multiplos({ preco_referencia: precoColeta, pl: plScrRaw, pvp: pvpScrRaw }, pu);
          if (m) { plScrRaw = m.pl; pvpScrRaw = m.pvp; }
        }
      }
    } catch {}
    const acoes = num(ultCvm?.acoes);
    const lpaCvm = ultCvm && num(ultCvm.luc) != null && acoes > 0 ? ultCvm.luc / acoes : null;
    const vpaCvm = ultCvm && num(ultCvm.pl) != null && acoes > 0 ? ultCvm.pl / acoes : null;

    // Helper: reutiliza valor válido já persistido no store local sem reconsulta desnecessária
    const tentarDoStore = (indKey, unidade, moedaInd = '—') => {
      if (!recuperar || !savedInd || !savedInd[indKey] || num(savedInd[indKey].v) == null) return null;
      const s = savedInd[indKey];
      return criarRegistroIndicador({
        ticker: tk,
        empresa: empresaNome,
        mercado: mkt,
        indicador: indKey,
        valor: round(num(s.v), 2),
        moeda: moedaInd,
        unidade,
        periodo: String(s.p || 'persistido'),
        data_divulgacao: String(s.d || 'n/d'),
        fonte: String(s.f || 'Store local verificado'),
        metodologia: 'Reaproveitado do armazenamento local verificado (evita regressão por snapshot parcial)',
        status: ESTADOS.OK,
        recuperado: true,
      });
    };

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
          fonte: `Metodologia Setorial (v${VERSAO})`,
          metodologia: app.motivo,
          status: ESTADOS.NOT_APPLICABLE,
          causa: CAUSAS.NAO_APLICAVEL_SETOR,
          recuperado: false,
        });
        return false;
      }
      return true;
    };

    // --- 1) HISTÓRICO FINANCEIRO (com backfill automático de períodos faltantes) ---
    if (mkt === 'BR') {
      const anosEfetivos = anosCvm.length >= 3 ? anosCvm : anosComBackfill;
      const usouBackfill = anosCvm.length < 3 && anosComBackfill.length >= 3;
      if (anosEfetivos.length >= 3) {
        const notaLacuna = lacunasCvm.length ? ` (lacuna em ${lacunasCvm.join(', ')})` : '';
        indicadores.historico = criarRegistroIndicador({
          ticker: tk,
          empresa: empresaNome,
          mercado: mkt,
          indicador: 'historico',
          valor: anosEfetivos.length,
          moeda,
          unidade: 'anos',
          periodo: `${anosEfetivos[0]}–${anosEfetivos[anosEfetivos.length - 1]}`,
          data_divulgacao: usouBackfill ? String(dados2026.publicadoEm || cvmData) : cvmData,
          fonte: usouBackfill
            ? 'CVM DFP + ITR 2026 (cvm-historico + cvm-dre/dem-2026)'
            : 'CVM DFP (dados-publicos/cvm-historico.json)',
          metodologia: vinculoRecuperado
            ? `Série anual CVM recuperada via vínculo ${metodoVinculo} (CNPJ ${cnpj})${notaLacuna}`
            : usouBackfill
            ? `Backfill automático com exercício ${dados2026.ano} (ITR/DFP oficial)${notaLacuna}`
            : `Série anual DFP CVM (DRE + BP + DFC)${notaLacuna}`,
          status: baseDesatualizada ? ESTADOS.STALE : ESTADOS.OK,
          causa: baseDesatualizada ? CAUSAS.DESATUALIZADO : null,
          recuperado: vinculoRecuperado || usouBackfill,
        });
      } else if (anosEfetivos.length > 0) {
        indicadores.historico = criarRegistroIndicador({
          ticker: tk,
          empresa: empresaNome,
          mercado: mkt,
          indicador: 'historico',
          valor: anosEfetivos.length,
          moeda,
          unidade: 'anos',
          periodo: `${anosEfetivos[0]}–${anosEfetivos[anosEfetivos.length - 1]}`,
          data_divulgacao: cvmData,
          fonte: 'CVM DFP',
          metodologia: `Apenas ${anosEfetivos.length} exercício(s) disponível(is) na base CVM (mínimo 3)`,
          status: ESTADOS.INSUFFICIENT_DATA,
          causa: CAUSAS.HISTORICO_INCOMPLETO,
        });
      } else {
        const doStore = tentarDoStore('historico', 'anos', moeda);
        indicadores.historico =
          doStore ||
          criarRegistroIndicador({
            ticker: tk,
            empresa: empresaNome,
            mercado: mkt,
            indicador: 'historico',
            status: ESTADOS.MISSING,
            causa: cnpj ? CAUSAS.NAO_PUBLICADO : CAUSAS.SEM_CORRESPONDENCIA_FONTE,
            metodologia: cnpj
              ? 'Empresa sem DFP consolidada publicada no espelho CVM'
              : 'Ticker sem vínculo CNPJ em cvm-historico.json ou cvm-emissores-2026.json',
          });
      }
    } else {
      const serieRec = Array.isArray(empSec?.serie_receita) ? empSec.serie_receita : [];
      const anosSecSet = new Set(serieRec.map((x) => Number(String(x?.fim || '').slice(0, 4))).filter(Number.isFinite));
      // Backfill SEC: inclui retorno_exercicio se for um ano válido ainda não presente na série
      const anoRetSec = Number(String(empSec?.retorno_exercicio || '').slice(0, 4));
      let usouBackfillSec = false;
      if (recuperar && Number.isFinite(anoRetSec) && anoRetSec >= 2015 && !anosSecSet.has(anoRetSec)) {
        anosSecSet.add(anoRetSec);
        usouBackfillSec = true;
      }
      const anosS = [...anosSecSet].sort((a, b) => a - b);
      if (anosS.length >= 3) {
        const lacunasSec = detectarLacunasAnos(anosS);
        const notaLacuna = lacunasSec.length ? ` (lacuna em ${lacunasSec.join(', ')})` : '';
        indicadores.historico = criarRegistroIndicador({
          ticker: tk,
          empresa: empresaNome,
          mercado: mkt,
          indicador: 'historico',
          valor: anosS.length,
          moeda,
          unidade: 'anos',
          periodo: `${anosS[0]}–${anosS[anosS.length - 1]}`,
          data_divulgacao: secData,
          fonte: 'SEC EDGAR 10-K (dados-publicos/sec-fundamentos.json)',
          metodologia: usouBackfillSec
            ? `Série plurianual 10-K complementada via backfill (${anoRetSec})${notaLacuna}`
            : `Série plurianual de receita 10-K SEC EDGAR${notaLacuna}`,
          status: baseDesatualizada ? ESTADOS.STALE : ESTADOS.OK,
          causa: baseDesatualizada ? CAUSAS.DESATUALIZADO : null,
          recuperado: vinculoRecuperado || usouBackfillSec,
        });
      } else {
        const doStore = tentarDoStore('historico', 'anos', moeda);
        indicadores.historico =
          doStore ||
          criarRegistroIndicador({
            ticker: tk,
            empresa: empresaNome,
            mercado: mkt,
            indicador: 'historico',
            valor: anosS.length || null,
            moeda,
            unidade: 'anos',
            status: empSec ? ESTADOS.INSUFFICIENT_DATA : ESTADOS.MISSING,
            causa: empSec ? CAUSAS.HISTORICO_INCOMPLETO : CAUSAS.SEM_CORRESPONDENCIA_FONTE,
            metodologia: empSec
              ? `Apenas ${anosS.length} exercício(s) no espelho SEC 10-K (mínimo 3)`
              : 'Ticker sem correspondência em sec-fundamentos.json',
          });
      }
    }

    // --- 2) ROE ---
    if (checkSetor('roe')) {
      const roeScr = num(screenerDireto?.roe);
      const roeCorp = corporativoBR((r) => num(r?.roe));
      const roeEmissor = roeCorp ? roeCorp.v : null;
      const plCvmNum = num(ultCvm?.pl);
      const lucCvmNum = num(ultCvm?.luc);
      const roeCvm = ultCvm && lucCvmNum != null && plCvmNum > 0 ? round((lucCvmNum / plCvmNum) * 100, 2) : null;
      const roe2026 =
        recuperar && dados2026.luc != null && dados2026.pl != null && dados2026.pl > 0
          ? round((dados2026.luc / dados2026.pl) * 100, 2)
          : null;

      if (roeScr != null) {
        indicadores.roe = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'roe',
          valor: round(roeScr, 2), moeda: '—', unidade: '%',
          periodo: scrData || (ultAnoCvm ? String(ultAnoCvm) : 'TTM'),
          data_divulgacao: scrData || cvmData, fonte: screenerDireto?.fonte_principal || 'Screener Quant',
          metodologia: 'ROE TTM reportado pelo Screener', status: ESTADOS.OK,
        });
      } else if (recuperar && roeCvm != null) {
        indicadores.roe = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'roe',
          valor: roeCvm, moeda: '—', unidade: '%',
          periodo: `DFP ${ultAnoCvm}`, data_divulgacao: cvmData,
          fonte: 'CVM DFP (dados-publicos/cvm-historico.json)',
          metodologia: `Lucro Líquido (${lucCvmNum}) / Patrimônio Líquido (${plCvmNum}) × 100`,
          status: ESTADOS.OK, recuperado: true,
        });
      } else if (roe2026 != null) {
        indicadores.roe = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'roe',
          valor: roe2026, moeda: '—', unidade: '%',
          periodo: `ITR ${dados2026.competencia || dados2026.ano}`,
          data_divulgacao: dados2026.publicadoEm || cvmData,
          fonte: 'CVM ITR 2026 (cvm-dre-2026 + cvm-demonstracoes-2026)',
          metodologia: `Lucro Líquido 2026 (${dados2026.luc}) / PL 2026 (${dados2026.pl}) × 100`,
          status: ESTADOS.OK, recuperado: true,
        });
      } else if (roeEmissor != null) {
        indicadores.roe = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'roe',
          valor: round(roeEmissor, 2), moeda: '—', unidade: '%',
          periodo: scrData || 'TTM', data_divulgacao: scrData || cvmData,
          fonte: `${roeCorp.row.fonte_principal || 'Screener Quant'} (mesma empresa, ${tickerLinha(roeCorp.row)})`,
          metodologia: 'ROE corporativo associado ao mesmo emissor (CNPJ/prefixo verificado)',
          status: ESTADOS.OK, recuperado: true,
        });
      } else if ((ultCvm && plCvmNum != null && plCvmNum <= 0) || (dados2026.pl != null && dados2026.pl <= 0)) {
        indicadores.roe = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'roe',
          status: ESTADOS.INSUFFICIENT_DATA,
          causa: CAUSAS.BASE_NEGATIVA,
          metodologia: 'Patrimônio Líquido negativo ou zero na DFP impede ROE economicamente significativo',
        });
      } else {
        const doStore = tentarDoStore('roe', '%');
        indicadores.roe =
          doStore ||
          criarRegistroIndicador({
            ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'roe',
            status: ESTADOS.MISSING,
            causa: screenerDireto ? CAUSAS.INDISPONIVEL_FONTE : CAUSAS.NAO_COLETADO,
            metodologia: screenerDireto
              ? 'ROE não disponibilizado no Screener nem com PL positivo em CVM/SEC'
              : 'Ativo ausente no snapshot Screener e sem PL positivo na base CVM/SEC',
          });
      }
    }

    // --- 3) ROIC ---
    if (checkSetor('roic')) {
      const roicScr = num(screenerDireto?.roic);
      const roicCorp = corporativoBR((r) => num(r?.roic));
      const roicEmissor = roicCorp ? roicCorp.v : null;
      if (roicScr != null) {
        indicadores.roic = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'roic',
          valor: round(roicScr, 2), moeda: '—', unidade: '%',
          periodo: scrData || 'TTM', data_divulgacao: scrData || cvmData,
          fonte: screenerDireto?.fonte_principal || 'Screener Quant',
          metodologia: 'ROIC TTM via Screener Quant', status: ESTADOS.OK,
        });
      } else if (roicEmissor != null) {
        indicadores.roic = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'roic',
          valor: round(roicEmissor, 2), moeda: '—', unidade: '%',
          periodo: scrData || 'TTM', data_divulgacao: scrData || cvmData,
          fonte: `${roicCorp.row.fonte_principal || 'Screener Quant'} (mesma empresa, ${tickerLinha(roicCorp.row)})`,
          metodologia: 'ROIC corporativo associado ao mesmo emissor (CNPJ/prefixo verificado)',
          status: ESTADOS.OK, recuperado: true,
        });
      } else {
        const doStore = tentarDoStore('roic', '%');
        indicadores.roic =
          doStore ||
          criarRegistroIndicador({
            ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'roic',
            status: ESTADOS.MISSING,
            causa: screenerDireto ? CAUSAS.INDISPONIVEL_FONTE : CAUSAS.NAO_COLETADO,
            metodologia: screenerDireto
              ? 'ROIC não reportado pelo Screener e CVM/SEC compactos não trazem NOPAT separado'
              : 'CVM/SEC compactos não trazem NOPAT separado; requer snapshot Screener ativo',
          });
      }
    }

    // --- 4) P/L ---
    if (checkSetor('pl')) {
      const plCalc = preco > 0 && lpaCvm > 0 ? round(preco / lpaCvm, 2) : null;
      if (plScrRaw != null && plScrRaw > 0) {
        indicadores.pl = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'pl',
          valor: round(plScrRaw, 2), moeda: '—', unidade: 'x',
          periodo: scrData || 'TTM', data_divulgacao: scrData || cvmData,
          fonte: screenerDireto?.fonte_principal || 'Screener Quant',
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
      } else if (
        (lpaCvm != null && lpaCvm <= 0) ||
        (plScrRaw != null && plScrRaw <= 0) ||
        (plScrRaw == null && screenerDireto && num(screenerDireto.margem_liquida) != null && num(screenerDireto.margem_liquida) < 0)
      ) {
        indicadores.pl = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'pl',
          status: ESTADOS.INSUFFICIENT_DATA,
          causa: CAUSAS.BASE_NEGATIVA,
          metodologia: 'Empresa com prejuízo no exercício (LPA ≤ 0); P/L não é significativo',
        });
      } else {
        const doStore = tentarDoStore('pl', 'x');
        indicadores.pl =
          doStore ||
          criarRegistroIndicador({
            ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'pl',
            status: ESTADOS.MISSING,
            causa: screenerDireto ? CAUSAS.INDISPONIVEL_FONTE : CAUSAS.NAO_COLETADO,
            metodologia: screenerDireto
              ? 'P/L ausente no Screener e sem LPA positivo + cotação para derivação'
              : 'Requer cotação atual do Screener para calcular P/L desta classe de ação',
          });
      }
    }

    // --- 5) DIVIDEND YIELD ---
    if (checkSetor('dy')) {
      const dyScr = num(screenerDireto?.dividend_yield ?? screenerDireto?.dy);
      const dyFii = recuperar ? num(fiiRow?.dy) : null;
      const dySec = num(empSec?.dividendos_pagos_yield);
      const dpaCvm = ultCvm && num(ultCvm.dvd) != null && acoes > 0 ? ultCvm.dvd / acoes : null;
      const dyCalc = preco > 0 && dpaCvm != null && dpaCvm > 0 ? round((dpaCvm / preco) * 100, 2) : null;
      if (dyScr != null && dyScr >= 0) {
        indicadores.dy = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'dy',
          valor: round(dyScr, 2), moeda: '—', unidade: '%',
          periodo: scrData || '12M', data_divulgacao: scrData || cvmData,
          fonte: screenerDireto?.fonte_principal || 'Screener Quant',
          metodologia: 'Dividend Yield 12M via Screener', status: ESTADOS.OK,
        });
      } else if (dyFii != null && dyFii >= 0) {
        indicadores.dy = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'dy',
          valor: round(dyFii, 2), moeda: '—', unidade: '%',
          periodo: '12M', data_divulgacao: String(fiis?.gerado_em || cvmData).slice(0, 10),
          fonte: 'Base FIIs B3 (dados-publicos/fiis.json)',
          metodologia: 'Dividend Yield 12M oficial de FII', status: ESTADOS.OK, recuperado: true,
        });
      } else if (recuperar && dySec != null && dySec >= 0) {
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
      } else if (recuperar && preco > 0 && dpaCvm === 0) {
        indicadores.dy = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'dy',
          valor: 0, moeda: '—', unidade: '%',
          periodo: `DFP ${ultAnoCvm}`, data_divulgacao: cvmData,
          fonte: 'CVM DFC 6.03 + Preço de referência',
          metodologia: `Nenhum dividendo/JCP pago no exercício ${ultAnoCvm} (DFC CVM = 0)`,
          status: ESTADOS.OK, recuperado: true,
        });
      } else {
        const doStore = tentarDoStore('dy', '%');
        indicadores.dy =
          doStore ||
          criarRegistroIndicador({
            ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'dy',
            status: ESTADOS.MISSING,
            causa: (ultCvm && ultCvm.dvd == null) ? CAUSAS.NAO_PUBLICADO : screenerDireto ? CAUSAS.INDISPONIVEL_FONTE : CAUSAS.NAO_COLETADO,
            metodologia: 'Sem pagamento de proventos publicado no DFC CVM/SEC ou sem cotação para cálculo de yield',
          });
      }
    }

    // --- 6) CRESCIMENTO DOS LUCROS ---
    if (checkSetor('crescimento_lucros')) {
      const epsScr = num(screenerDireto?.eps_growth_yoy ?? (herdouScreenerEmissor ? screenerEmissor?.eps_growth_yoy : null));
      if (mkt === 'BR' && anosCvm.length >= 2) {
        const lucFim = num(ultCvm?.luc);
        const candidatas = [];
        if (anosCvm.length >= 6) candidatas.push({ idx: anosCvm.length - 6, rotulo: '5a' });
        else candidatas.push({ idx: 0, rotulo: `${ultAnoCvm - anosCvm[0]}a` });
        if (recuperar && lucFim > 0) {
          if (anosCvm.length >= 4) candidatas.push({ idx: anosCvm.length - 4, rotulo: '3a' });
          if (anosCvm.length >= 3) candidatas.push({ idx: anosCvm.length - 3, rotulo: '2a' });
          if (anosCvm.length >= 2) candidatas.push({ idx: anosCvm.length - 2, rotulo: '1a YoY' });
        }
        let escolhido = null;
        for (let i = 0; i < candidatas.length; i++) {
          const c = candidatas[i];
          const anoBase = anosCvm[c.idx];
          const lucIni = num(empCvm.a[String(anoBase)]?.luc);
          const deltaAnos = ultAnoCvm - anoBase;
          if (lucIni > 0 && lucFim > 0 && deltaAnos > 0) {
            const cagr = round((Math.pow(lucFim / lucIni, 1 / deltaAnos) - 1) * 100, 2);
            escolhido = { anoBase, lucIni, deltaAnos, cagr, alternativo: i > 0 };
            break;
          }
        }
        if (escolhido) {
          indicadores.crescimento_lucros = criarRegistroIndicador({
            ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'crescimento_lucros',
            valor: escolhido.cagr, moeda: '—', unidade: escolhido.deltaAnos === 1 ? '% YoY' : '% a.a.',
            periodo: `${escolhido.anoBase}–${ultAnoCvm} (${escolhido.deltaAnos}a)`, data_divulgacao: cvmData,
            fonte: 'CVM DFP (dados-publicos/cvm-historico.json)',
            metodologia: escolhido.alternativo
              ? `CAGR ${escolhido.deltaAnos}a DFP (janela 5a tinha prejuízo na base): (${lucFim}/${escolhido.lucIni})^(1/${escolhido.deltaAnos}) - 1`
              : `CAGR ${escolhido.deltaAnos}a do Lucro Líquido DFP: (${lucFim}/${escolhido.lucIni})^(1/${escolhido.deltaAnos}) - 1`,
            status: ESTADOS.OK, recuperado: recuperar,
          });
        } else {
          indicadores.crescimento_lucros = criarRegistroIndicador({
            ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'crescimento_lucros',
            status: ESTADOS.INSUFFICIENT_DATA, causa: CAUSAS.BASE_NEGATIVA,
            metodologia: 'Lucro líquido não positivo na base/encerramento impede CAGR real sem distorção',
          });
        }
      } else if (mkt === 'US' && num(empSec?.eps_growth_yoy) != null) {
        indicadores.crescimento_lucros = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'crescimento_lucros',
          valor: round(num(empSec.eps_growth_yoy), 2), moeda: '—', unidade: '% YoY',
          periodo: String(empSec?.retorno_exercicio || '10-K'), data_divulgacao: secData,
          fonte: 'SEC EDGAR 10-K (dados-publicos/sec-fundamentos.json)',
          metodologia: 'Crescimento anual de EPS reportado no 10-K SEC',
          status: ESTADOS.OK, recuperado: vinculoRecuperado,
        });
      } else if (recuperar && epsScr != null) {
        indicadores.crescimento_lucros = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'crescimento_lucros',
          valor: round(epsScr, 2), moeda: '—', unidade: '% YoY',
          periodo: scrData || 'TTM', data_divulgacao: scrData || secData,
          fonte: (screenerDireto || screenerEmissor)?.fonte_principal || 'Screener Quant',
          metodologia: 'Crescimento anual de EPS diluído TTM via Screener Quant',
          status: ESTADOS.OK, recuperado: true,
        });
      } else {
        const doStore = tentarDoStore('crescimento_lucros', '% YoY');
        indicadores.crescimento_lucros =
          doStore ||
          criarRegistroIndicador({
            ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'crescimento_lucros',
            status: ESTADOS.MISSING, causa: CAUSAS.HISTORICO_INCOMPLETO,
            metodologia: 'Série de lucros insuficiente na base para calcular crescimento',
          });
      }
    }

    // --- 7) DL/EBITDA ---
    if (checkSetor('dl_ebitda')) {
      const readDl = (r) => num(r?.div_liq_ebitda ?? r?.net_debt_ebitda ?? r?.dl_ebitda ?? r?.divLiqEbitda ?? r?.divida_ebitda);
      const dlScr = readDl(screenerDireto);
      const dlCorp = corporativoBR(readDl);
      const dlEmissor = dlCorp ? dlCorp.v : null;
      if (dlScr != null) {
        indicadores.dl_ebitda = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'dl_ebitda',
          valor: round(dlScr, 2), moeda: '—', unidade: 'x',
          periodo: scrData || 'FQ', data_divulgacao: scrData || cvmData,
          fonte: screenerDireto?.fonte_principal || 'Screener Quant',
          metodologia: 'Dívida Líquida / EBITDA via Screener', status: ESTADOS.OK,
        });
      } else if (dlEmissor != null) {
        indicadores.dl_ebitda = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'dl_ebitda',
          valor: round(dlEmissor, 2), moeda: '—', unidade: 'x',
          periodo: scrData || 'FQ', data_divulgacao: scrData || cvmData,
          fonte: `${dlCorp.row.fonte_principal || 'Screener Quant'} (mesma empresa, ${tickerLinha(dlCorp.row)})`,
          metodologia: 'DL/EBITDA corporativo associado ao mesmo emissor (CNPJ/prefixo verificado)',
          status: ESTADOS.OK, recuperado: true,
        });
      } else {
        const doStore = tentarDoStore('dl_ebitda', 'x');
        indicadores.dl_ebitda =
          doStore ||
          criarRegistroIndicador({
            ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'dl_ebitda',
            status: ESTADOS.MISSING,
            causa: screenerDireto ? CAUSAS.INDISPONIVEL_FONTE : CAUSAS.NAO_COLETADO,
            metodologia: screenerDireto
              ? 'DL/EBITDA não reportado no Screener e CVM/SEC compactos não trazem EBITDA'
              : 'CVM compacta traz Dívida Líq./PL mas não EBITDA; requer snapshot Screener',
          });
      }
    }

    // --- 8) PREÇO JUSTO (Graham condicional somente quando LPA > 0 e VPA > 0 em setores elegíveis) ---
    if (checkSetor('preco_justo')) {
      const grahamScreener =
        recuperar && preco > 0 && plScrRaw > 0 && pvpScrRaw > 0
          ? round(grahamMult(preco, plScrRaw, pvpScrRaw), 2)
          : null;
      if (recuperar && lpaCvm > 0 && vpaCvm > 0) {
        const graham = round(grahamU(lpaCvm, vpaCvm), 2);
        indicadores.preco_justo = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'preco_justo',
          valor: graham, moeda, unidade: moeda,
          periodo: `DFP ${ultAnoCvm}`, data_divulgacao: cvmData,
          fonte: 'CVM DFP (dados-publicos/cvm-historico.json)',
          metodologia: `Fórmula de Graham √(22,5 × LPA ${round(lpaCvm, 2)} × VPA ${round(vpaCvm, 2)})`,
          status: ESTADOS.OK, recuperado: true,
        });
      } else if (grahamScreener != null && grahamScreener > 0) {
        indicadores.preco_justo = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'preco_justo',
          valor: grahamScreener, moeda, unidade: moeda,
          periodo: scrData || 'TTM', data_divulgacao: scrData || secData,
          fonte: screenerDireto?.fonte_principal || 'Screener Quant (Graham TTM)',
          metodologia: `Fórmula de Graham via múltiplos reais: Preço (${preco}) × √(22,5 / (P/L ${round(plScrRaw, 2)} × P/VP ${round(pvpScrRaw, 2)}))`,
          status: ESTADOS.OK, recuperado: true,
        });
      } else if ((lpaCvm != null && lpaCvm <= 0) || (vpaCvm != null && vpaCvm <= 0) || (plScrRaw != null && plScrRaw <= 0) || (pvpScrRaw != null && pvpScrRaw <= 0)) {
        indicadores.preco_justo = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'preco_justo',
          status: ESTADOS.INSUFFICIENT_DATA,
          causa: CAUSAS.BASE_NEGATIVA,
          metodologia: 'LPA ou VPA não positivo impede fórmula de Graham sem distorção',
        });
      } else {
        const doStore = tentarDoStore('preco_justo', moeda, moeda);
        indicadores.preco_justo =
          doStore ||
          criarRegistroIndicador({
            ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'preco_justo',
            status: ESTADOS.INSUFFICIENT_DATA,
            causa: screenerDireto ? CAUSAS.HISTORICO_INCOMPLETO : CAUSAS.NAO_COLETADO,
            metodologia: 'Requer LPA > 0 e VPA > 0 (ou Preço + P/L + P/VP > 0) confirmados para valuation automático',
          });
      }
    }

    // v1423: o que sobrou "ainda não coletado" de um ticker que a fonte confirmou sem negociação na B3
    // passa a ter motivo claro (não é falha de coleta: não existe cotação para esse código).
    if (semNegociacao) {
      for (const [k, reg] of Object.entries(indicadores)) {
        const dependeDePreco = k === 'pl' || k === 'dy';
        const pendente = reg.status === ESTADOS.MISSING || reg.status === ESTADOS.INSUFFICIENT_DATA;
        if (pendente && (reg.causa === CAUSAS.NAO_COLETADO || (dependeDePreco && reg.status === ESTADOS.MISSING))) {
          indicadores[k] = { ...reg, status: ESTADOS.INSUFFICIENT_DATA, causa: CAUSAS.SEM_NEGOCIACAO,
            metodologia: 'Código sem cotação na B3 (cancelado, incorporado ou sem negócios); indicadores de mercado não se aplicam' };
        }
      }
    }

    // v1424: ROE, ROIC, Dívida líquida/EBITDA e P/L que a fonte de mercado não trouxe são calculados
    // a partir das contas oficiais do último exercício (SEC 10-K/20-F ou complemento B3). Quando a base é
    // negativa (patrimônio, EBITDA, capital investido ou lucro), o indicador não é significativo e recebe
    // esse motivo em vez de ficar pendente. Nunca substitui um valor que já veio OK.
    if (recuperar) {
      const pendenteSemDado = (reg) =>
        reg && reg.status === ESTADOS.MISSING &&
        (reg.causa === CAUSAS.INDISPONIVEL_FONTE || reg.causa === CAUSAS.NAO_COLETADO);
      const baseNegativa = (k, metodologia, fonte) => {
        indicadores[k] = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: k,
          status: ESTADOS.INSUFFICIENT_DATA, causa: CAUSAS.BASE_NEGATIVA, fonte, metodologia,
        });
      };
      const calculado = (k, valor, unidade, periodo, fonte, metodologia) => {
        indicadores[k] = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: k,
          valor: round(valor, 2), moeda: '—', unidade, periodo, data_divulgacao: periodo,
          fonte, metodologia, status: ESTADOS.OK, recuperado: true,
        });
      };
      const bal = mkt === 'US' ? empSec?.balanco : null;
      const balRecente = bal && Number.isFinite(Date.parse(bal.exercicio)) && (Date.now() - Date.parse(bal.exercicio)) / 864e5 < 640;
      if (balRecente) {
        const f = `SEC EDGAR ${bal.formulario || '10-K'} ${bal.exercicio} (${bal.namespace}, ${bal.moeda})`;
        const per = `Exercício ${String(bal.exercicio).slice(0, 4)}`;
        const ni = num(bal.lucro_liquido), pat = num(bal.patrimonio_liquido), ebit = num(bal.ebit), da = num(bal.depreciacao_amortizacao);
        const cx = num(bal.caixa) || 0, ir = num(bal.imposto_renda), lair = num(bal.lucro_antes_ir);
        // v1428: 10-K sem nenhum conceito de dívida financeira no balanço do exercício = empresa sem dívida.
        const semDivida = num(bal.divida_bruta) == null && bal.sem_divida_informada === true;
        const div = semDivida ? 0 : num(bal.divida_bruta);
        const notaDiv = semDivida ? '; o 10-K não informa dívida financeira (dívida = 0)' : '';
        const usd = bal.moeda === 'USD';
        const cap = num(screenerDireto?.market_cap_usd);
        if (pendenteSemDado(indicadores.roe) && pat != null && ni != null) {
          if (pat <= 0) baseNegativa('roe', 'Patrimônio líquido negativo no último exercício: ROE não é significativo', f);
          else calculado('roe', (ni / pat) * 100, '%', per, f, `Lucro líquido (${ni}) ÷ Patrimônio líquido (${pat}) × 100, mesmo exercício`);
        }
        if (pendenteSemDado(indicadores.dl_ebitda) && ebit != null && da != null) {
          const ebitda = ebit + da;
          if (ebitda <= 0) baseNegativa('dl_ebitda', 'EBITDA negativo ou zero no último exercício: Dívida líquida/EBITDA não é significativo', f);
          else if (div != null) calculado('dl_ebitda', (div - cx) / ebitda, 'x', per, f, `(Dívida bruta ${div} − Caixa ${cx}) ÷ EBITDA (EBIT ${ebit} + D&A ${da})${notaDiv}`);
        }
        if (pendenteSemDado(indicadores.roic) && ebit != null && pat != null && div != null) {
          const investido = pat + div - cx;
          if (investido <= 0) baseNegativa('roic', 'Capital investido negativo no último exercício: ROIC não é significativo', f);
          else {
            const aliqEf = lair > 0 && ir != null ? ir / lair : null;
            const aliq = aliqEf != null && aliqEf >= 0 && aliqEf <= 0.5 ? aliqEf : 0.21;
            const nopat = ebit > 0 ? ebit * (1 - aliq) : ebit;
            calculado('roic', (nopat / investido) * 100, '%', per, f,
              `EBIT × (1 − alíquota ${round(aliq * 100, 1)}%${aliqEf != null && aliq === aliqEf ? ' efetiva' : ' nominal EUA'}) ÷ (Patrimônio + Dívida − Caixa)${notaDiv}`);
          }
        }
        if (pendenteSemDado(indicadores.pl) && ni != null && ni <= 0) {
          baseNegativa('pl', 'Prejuízo no último exercício: P/L não é significativo', f);
        } else if (pendenteSemDado(indicadores.pl) && ni > 0 && usd && cap > 0) {
          calculado('pl', cap / ni, 'x', per, `${f} + valor de mercado do Screener`,
            `Valor de mercado (US$ ${round(cap / 1e6, 1)} mi) ÷ Lucro líquido do exercício (US$ ${round(ni / 1e6, 1)} mi)`);
        }
        // v1428: crescimento do lucro pelo próprio 10-K quando o LPA não veio no mesmo conceito.
        const cl = indicadores.crescimento_lucros;
        const ant = num(bal.lucro_liquido_anterior);
        if (cl && cl.status === ESTADOS.MISSING && [CAUSAS.HISTORICO_INCOMPLETO, CAUSAS.INDISPONIVEL_FONTE, CAUSAS.NAO_COLETADO].includes(cl.causa) && ni != null) {
          if (ni <= 0) baseNegativa('crescimento_lucros', 'Prejuízo no último exercício: crescimento do lucro não é significativo', f);
          else if (ant != null && ant <= 0) baseNegativa('crescimento_lucros', `Prejuízo no exercício anterior (${String(bal.exercicio_anterior || '').slice(0, 4)}): crescimento do lucro não é significativo`, f);
          else if (ant > 0) {
            calculado('crescimento_lucros', (ni / ant - 1) * 100, '% YoY',
              `${String(bal.exercicio_anterior || '').slice(0, 4)}–${String(bal.exercicio).slice(0, 4)}`, f,
              `Lucro líquido ${ni} ÷ lucro do exercício anterior ${ant} − 1 (mesmo conceito XBRL)`);
          }
        }
        // v1428: preço justo de Graham com lucro e patrimônio do 10-K; ações = valor de mercado ÷ preço.
        const pj = indicadores.preco_justo;
        if (pj && pj.status === ESTADOS.INSUFFICIENT_DATA && [CAUSAS.HISTORICO_INCOMPLETO, CAUSAS.NAO_COLETADO].includes(pj.causa) && ni != null && pat != null) {
          if (ni <= 0 || pat <= 0) {
            baseNegativa('preco_justo', 'Lucro ou patrimônio não positivo no último exercício: fórmula de Graham não se aplica', f);
          } else if (usd && preco > 0 && cap > 0) {
            const acoesUs = cap / preco;
            const lpaUs = ni / acoesUs, vpaUs = pat / acoesUs;
            indicadores.preco_justo = criarRegistroIndicador({
              ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'preco_justo',
              valor: round(grahamU(lpaUs, vpaUs), 2), moeda: 'USD', unidade: 'USD',
              periodo: per, data_divulgacao: per, fonte: `${f} + preço e valor de mercado do Screener`,
              metodologia: `Fórmula de Graham √(22,5 × LPA ${round(lpaUs, 2)} × VPA ${round(vpaUs, 2)}), com lucro e patrimônio do 10-K ÷ ações (valor de mercado ÷ preço)`,
              status: ESTADOS.OK, recuperado: true,
            });
          }
        }
      }
      // v1428: ROIC e Dívida líquida/EBITDA pelo próprio DFP da CVM (EBIT da DRE 3.05 e D&A do DFC), também
      // para empresas sem negociação na B3: são indicadores da empresa, não dependem de cotação.
      if (mkt === 'BR' && ultCvm && ultAnoCvm >= new Date(agoraMs).getUTCFullYear() - 2) {
        const semNeg = (reg) => reg && reg.status === ESTADOS.INSUFFICIENT_DATA && reg.causa === CAUSAS.SEM_NEGOCIACAO;
        const alvo = (reg) => pendenteSemDado(reg) || semNeg(reg);
        const ebitC = num(ultCvm.ebit), daC = num(ultCvm.da), plC = num(ultCvm.pl), divC = num(ultCvm.div), cxC = num(ultCvm.cx) || 0;
        const fC = `CVM DFP ${ultAnoCvm} (DRE 3.05, DFC e balanço)`, perC = `Exercício ${ultAnoCvm}`;
        if (alvo(indicadores.roic) && ebitC != null && plC != null && divC != null) {
          const investidoC = plC + divC - cxC;
          if (investidoC <= 0) baseNegativa('roic', `Capital investido negativo em ${ultAnoCvm} (patrimônio + empréstimos − caixa): ROIC não é significativo`, fC);
          else {
            const nopatC = ebitC > 0 ? ebitC * (1 - 0.34) : ebitC;
            calculado('roic', (nopatC / investidoC) * 100, '%', perC, fC,
              `EBIT ${ebitC} (DRE 3.05) × (1 − 34% IR/CSLL nominal) ÷ (Patrimônio ${plC} + Empréstimos ${divC} − Caixa ${cxC}), mesmo exercício`);
          }
        }
        if (alvo(indicadores.dl_ebitda) && ebitC != null && daC != null && divC != null) {
          const ebitdaC = ebitC + daC;
          if (ebitdaC <= 0) baseNegativa('dl_ebitda', `EBITDA negativo ou zero em ${ultAnoCvm}: Dívida líquida/EBITDA não é significativo`, fC);
          else calculado('dl_ebitda', (divC - cxC) / ebitdaC, 'x', perC, fC,
            `(Empréstimos ${divC} − Caixa ${cxC}) ÷ EBITDA (EBIT ${ebitC} + D&A ${daC}), mesmo exercício`);
        }
      }
      // ROIC BR: EBIT 12 meses (margem operacional × receita, TradingView) sobre o capital investido do último
      // balanço anual CVM (patrimônio + empréstimos − caixa). Períodos diferentes ficam escritos na metodologia.
      if (mkt === 'BR' && pendenteSemDado(indicadores.roic) && ultCvm) {
        const plB = num(ultCvm.pl), divB = num(ultCvm.div), cxB = num(ultCvm.cx) || 0;
        const linhasR = [screenerDireto, ...(normCnpj(cnpj) && idx.linhasBrPorCnpj ? idx.linhasBrPorCnpj.get(normCnpj(cnpj)) || [] : [])];
        const op = linhasR.find((r) => r && num(r.margem_operacional) != null && num(r.receita_ttm) > 0);
        if (plB != null && divB != null) {
          const investido = plB + divB - cxB;
          const fCvm = `CVM DFP ${ultAnoCvm} (patrimônio, empréstimos e caixa)`;
          if (investido <= 0) baseNegativa('roic', `Capital investido negativo em ${ultAnoCvm} (patrimônio + empréstimos − caixa): ROIC não é significativo`, fCvm);
          else if (op) {
            const ebitB = (num(op.margem_operacional) / 100) * num(op.receita_ttm);
            const nopatB = ebitB > 0 ? ebitB * (1 - 0.34) : ebitB;
            calculado('roic', (nopatB / investido) * 100, '%', `EBIT 12m ÷ capital DFP ${ultAnoCvm}`,
              `${op.fonte_principal || 'TradingView'} (${tickerLinha(op)}) + ${fCvm}`,
              `EBIT 12 meses (margem operacional ${round(num(op.margem_operacional), 2)}% × receita) × (1 − 34% IR/CSLL nominal) ÷ (Patrimônio + Empréstimos − Caixa) da DFP ${ultAnoCvm}`);
          }
        }
      }
      if (mkt === 'BR' && pendenteSemDado(indicadores.dl_ebitda)) {
        const linhas = [screenerDireto, ...(normCnpj(cnpj) && idx.linhasBrPorCnpj ? idx.linhasBrPorCnpj.get(normCnpj(cnpj)) || [] : [])];
        const comEbitda = linhas.find((r) => r && num(r.ebitda_ttm) != null);
        if (comEbitda) {
          const e = num(comEbitda.ebitda_ttm), dl = num(comEbitda.divida_liquida);
          const f = `${comEbitda.fonte_principal || 'TradingView'} (${tickerLinha(comEbitda)})`;
          if (e <= 0) baseNegativa('dl_ebitda', 'EBITDA negativo ou zero (12 meses): Dívida líquida/EBITDA não é significativo', f);
          else if (dl != null) calculado('dl_ebitda', dl / e, 'x', 'TTM', f, `Dívida líquida (${dl}) ÷ EBITDA 12 meses (${e})`);
        }
      }
    }

    // v1428: empresa listada nos EUA que ainda não publicou relatório anual na SEC (listagem recente):
    // o motivo do pendente passa a ser esse, com o último documento que ela entregou.
    if (semAnualSec) {
      const ultimoDoc = [semAnualSec.ultimo_formulario, semAnualSec.ultimo_registro].filter(Boolean).join(' em ');
      for (const [k, reg] of Object.entries(indicadores)) {
        if (reg.status !== ESTADOS.MISSING) continue;
        if (![CAUSAS.SEM_CORRESPONDENCIA_FONTE, CAUSAS.INDISPONIVEL_FONTE, CAUSAS.NAO_COLETADO, CAUSAS.HISTORICO_INCOMPLETO].includes(reg.causa)) continue;
        reg.causa = CAUSAS.NAO_PUBLICADO;
        reg.metodologia = `Empresa ainda sem relatório anual (10-K/20-F) na SEC${ultimoDoc ? `; último documento: ${ultimoDoc}` : ''}`;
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
      metodo_vinculo: metodoVinculo,
      herdou_screener_emissor: herdouScreenerEmissor,
      via_complemento: Boolean(viaComplemento),
      sem_negociacao: Boolean(semNegociacao),
      status_ativo: statusAtivo,
      aplicaveis: aplicaveis.length,
      ok_count: okCount,
      recuperados_count: recCount,
      nao_aplicaveis_count: Object.values(indicadores).filter((x) => x.status === ESTADOS.NOT_APPLICABLE).length,
      indicadores,
    };
  }

  /* =========================================================================
   * 3. EXECUÇÃO EM LOTES COM PRIORIZAÇÃO, RETENTATIVAS, CHECKPOINT E INTEGRIDADE
   * ========================================================================= */

  function montarListaUniverso({ cvm = null, sec = null, screenerBR = [], screenerUS = [] } = {}) {
    const itens = new Map();
    const scrBrMap = new Map();
    for (const r of Array.isArray(screenerBR) ? screenerBR : []) {
      const tk = String(r?.ticker || r?.tk || '').trim().toUpperCase();
      if (tk) {
        scrBrMap.set(tk, r);
        itens.set(`BR:${tk}`, { ticker: tk, mercado: 'BR', screenerRow: r, prioridade: 1 });
      }
    }
    const scrUsMap = new Map();
    for (const r of Array.isArray(screenerUS) ? screenerUS : []) {
      const tk = String(r?.ticker || r?.tk || '').trim().toUpperCase();
      if (tk) {
        scrUsMap.set(tk, r);
        itens.set(`US:${tk}`, { ticker: tk, mercado: 'US', screenerRow: r, prioridade: 1 });
      }
    }
    if (cvm?.tickers) {
      for (const tkRaw of Object.keys(cvm.tickers)) {
        const tk = String(tkRaw).trim().toUpperCase();
        if (tk && !itens.has(`BR:${tk}`)) itens.set(`BR:${tk}`, { ticker: tk, mercado: 'BR', screenerRow: scrBrMap.get(tk) || null, prioridade: 2 });
      }
    }
    for (const [tk, cn] of Object.entries(FALLBACK_CVM_OFICIAL)) {
      if (cvm?.empresas?.[cn] && !itens.has(`BR:${tk}`)) {
        itens.set(`BR:${tk}`, { ticker: tk, mercado: 'BR', screenerRow: scrBrMap.get(tk) || null, prioridade: 2 });
      }
    }
    if (sec?.tickers) {
      for (const tkRaw of Object.keys(sec.tickers)) {
        const tk = String(tkRaw).trim().toUpperCase();
        if (tk && !itens.has(`US:${tk}`)) itens.set(`US:${tk}`, { ticker: tk, mercado: 'US', screenerRow: scrUsMap.get(tk) || null, prioridade: 2 });
      }
    }
    // Prioriza ativos com dados recuperáveis (screener + base oficial) em ordem determinística
    return [...itens.values()].sort(
      (a, b) => (a.prioridade || 9) - (b.prioridade || 9) || a.mercado.localeCompare(b.mercado) || a.ticker.localeCompare(b.ticker)
    );
  }

  /**
   * Executa varredura + recuperação inteligente em lotes, com priorização, retentativas automáticas,
   * checkpoint persistido, validação de integridade pós-gravação e log de tentativas/erros.
   */
  async function executarVarreduraEmLotes({
    cvm = null,
    sec = null,
    cvmDre2026 = null,
    cvmDem2026 = null,
    cvmEmissores2026 = null,
    fiis = null,
    complementoBR = null,
    screenerBR = [],
    screenerUS = [],
    fontesStatus = null,
    batchSize = 50,
    recuperar = true,
    retomar = false,
    somentePendentes = false,
    persistir = true,
    maxLotes = Infinity,
    maxTentativasPorAtivo = 2,
    storage = null,
    onProgress = null,
  } = {}) {
    const st = _getStorage(storage);
    const storeExistente = carregarStoreIndicadores(storage);
    const indices = construirIndicesIdentidade({
      cvm,
      sec,
      cvmDre2026,
      cvmDem2026,
      cvmEmissores2026,
      fiis,
      screenerBR,
      screenerUS,
      complementoBR,
    });
    const listaCompleta = montarListaUniverso({ cvm, sec, screenerBR, screenerUS });
    const lista = somentePendentes
      ? listaCompleta.filter((entry) => {
          const saved = storeExistente?.ativos?.[`${entry.mercado}:${entry.ticker}`];
          return !saved || Object.keys(saved.i || {}).length < 5;
        })
      : listaCompleta;

    let offset = 0;
    const resultadosMap = new Map();
    const errosLog = [];
    const tentativasLog = { total: 0, retentativas: 0, recuperados_em_retentativa: 0 };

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
        let sucesso = false;
        let ultimoErro = null;
        for (let tent = 1; tent <= maxTentativasPorAtivo; tent++) {
          tentativasLog.total++;
          if (tent > 1) tentativasLog.retentativas++;
          try {
            const res = auditarERecuperarAtivo({
              ticker: entry.ticker,
              mercado: entry.mercado,
              cvm,
              sec,
              cvmDre2026,
              cvmDem2026,
              cvmEmissores2026,
              fiis,
              complementoBR,
              screenerRow: entry.screenerRow,
              indices,
              storeExistente,
              recuperar,
            });
            resultadosMap.set(res.chave, res);
            if (tent > 1) tentativasLog.recuperados_em_retentativa++;
            sucesso = true;
            break;
          } catch (err) {
            ultimoErro = err;
          }
        }
        if (!sucesso && errosLog.length < 100) {
          errosLog.push({ chave: `${entry.mercado}:${entry.ticker}`, erro: String(ultimoErro?.message || ultimoErro) });
        }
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
      if (typeof setTimeout === 'function' && lotesExecutados % 3 === 0) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    const ativos = [...resultadosMap.values()];
    const relatorio = sintetizarSaude(ativos, lista.length, offset >= lista.length, {
      fontesStatus,
      errosLog,
      tentativasLog,
    });

    if (persistir && relatorio.concluido) {
      // Libera espaço do checkpoint temporário antes de gravar o store definitivo (ajuda muito no Safari iOS 5MB)
      if (st && typeof st.removeItem === 'function') {
        try { st.removeItem(CHECKPOINT_KEY); } catch {}
      }
      const persisted = salvarIndicadoresRecuperados(ativos, storage);
      let persistidoIdb = false;
      if (!storage && typeof w.indexedDB !== 'undefined' && w.indexedDB?.open) {
        persistidoIdb = await _gravarIndexedDBVerificado(_storeMem || carregarStoreIndicadores(null));
      }
      const verificadoFinal = Boolean(persisted.verificado_pos_gravacao || persistidoIdb);
      const integridade = validarIntegridadeStore(ativos, storage);
      // Regra de integridade: só contabiliza recuperados/armazenados se pelo menos localStorage OU IndexedDB confirmou a escrita
      relatorio.indicadores_armazenados = verificadoFinal ? persisted.indicadores_em_memoria : 0;
      if (!verificadoFinal) {
        relatorio.indicadores_recuperados = 0;
      }
      relatorio.ativos_armazenados = verificadoFinal ? persisted.ativos_armazenados : 0;
      relatorio.armazenamento_bytes = persisted.bytes;
      relatorio.persistido_local = Boolean(persisted.persistido_local || persistidoIdb);
      relatorio.persistido_idb = persistidoIdb;
      relatorio.camada_persistencia = persisted.verificado_pos_gravacao && persistidoIdb
        ? 'localStorage + IndexedDB'
        : persistidoIdb
        ? 'IndexedDB (cota localStorage cheia)'
        : persisted.verificado_pos_gravacao
        ? 'localStorage'
        : 'nenhuma';
      relatorio.verificado_pos_gravacao = verificadoFinal;
      relatorio.falhas_sync = (verificadoFinal ? 0 : persisted.falhas_persistencia.length) + errosLog.length;
      relatorio.falhas_persistencia = verificadoFinal ? [] : persisted.falhas_persistencia;
      relatorio.integridade = integridade;
      relatorio.evolucao_cobertura = registrarHistoricoExecucao(relatorio, storage);
      if (st) {
        try {
          st.setItem(REPORT_KEY, JSON.stringify({ ...relatorio, ativos: undefined }));
        } catch {}
      }
    }

    return relatorio;
  }

  function sintetizarSaude(ativos, totalCadastrados, concluido = true, extra = {}) {
    const porCategoria = {};
    const porInsuficientes = {};
    const porMercado = {
      BR: { total: 0, completos: 0, parciais: 0, sem_dados: 0, recuperados: 0 },
      US: { total: 0, completos: 0, parciais: 0, sem_dados: 0, recuperados: 0 },
    };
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
    let totalInsuficientes = 0;
    let totalBaseNegativa = 0;
    let totalIndisponiveis = 0;
    let falhasPendentes = 0;
    let vinculosRecuperados = 0;
    const ativosSemDados = [];

    const CAUSAS_INDISPONIVEIS = new Set([
      CAUSAS.REALMENTE_INDISPONIVEL,
      CAUSAS.NAO_PUBLICADO,
      CAUSAS.INDISPONIVEL_FONTE,
      CAUSAS.NAO_COLETADO,
    ]);

    for (const a of ativos) {
      if (a.status_ativo === 'COMPLETO') completos++;
      else if (a.status_ativo === 'PARCIAL') parciais++;
      else {
        semDados++;
        if (ativosSemDados.length < 50) {
          ativosSemDados.push({ ticker: a.ticker, mercado: a.mercado, empresa: a.empresa, motivo: 'Sem indicadores OK nas fontes integradas' });
        }
      }
      if (a.vinculo_recuperado) vinculosRecuperados++;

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
          const ehPendente = [ESTADOS.MISSING, ESTADOS.STALE, ESTADOS.ERROR].includes(reg.status);
          if (ehPendente) {
            falhasPendentes++;
            const causaKey = reg.causa || CAUSAS.INDISPONIVEL_FONTE;
            porCategoria[causaKey] = (porCategoria[causaKey] || 0) + 1;
            if (CAUSAS_INDISPONIVEIS.has(causaKey)) totalIndisponiveis++;
          } else if (reg.status === ESTADOS.INSUFFICIENT_DATA) {
            totalInsuficientes++;
            const causaKey = reg.causa || CAUSAS.HISTORICO_INCOMPLETO;
            porInsuficientes[causaKey] = (porInsuficientes[causaKey] || 0) + 1;
            if (causaKey === CAUSAS.BASE_NEGATIVA) totalBaseNegativa++;
          }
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
      indicadores_armazenados: totalOk,
      indicadores_nao_aplicaveis: totalNaoAplicaveis,
      indicadores_insuficientes: totalInsuficientes,
      indicadores_base_negativa: totalBaseNegativa,
      indicadores_indisponiveis: totalIndisponiveis,
      falhas_pendentes: falhasPendentes,
      falhas_sync: (extra.errosLog || []).length,
      vinculos_recuperados: vinculosRecuperados,
      taxa_cobertura_pct: totalAplicaveis > 0 ? round((totalOk / totalAplicaveis) * 100, 1) : 0,
      taxa_recuperacao_pct: totalAplicaveis > 0 ? round((totalRecuperados / totalAplicaveis) * 100, 1) : 0,
      por_categoria: porCategoria,
      por_insuficientes: porInsuficientes,
      por_mercado: porMercado,
      por_indicador: porIndicador,
      ativos_sem_dados: ativosSemDados,
      fontes_status: extra.fontesStatus || null,
      erros_log: extra.errosLog || [],
      tentativas_log: extra.tentativasLog || null,
      evolucao_cobertura: null,
      cobertura_real: 'Brasil (CVM DFP/ITR 2026 + Emissores + FIIs + Screener B3 + Complemento B3) e EUA (SEC EDGAR 10-K + Screener NYSE/Nasdaq). Persistência verificada fora do D1.',
      ativos,
    };
  }

  /* =========================================================================
   * 4. DATA HEALTH CENTER — PAINEL ADMINISTRATIVO COM DRILL-DOWN POR CATEGORIA
   * ========================================================================= */

  const ui = {
    ativo: false,
    carregando: false,
    progresso: '',
    mensagem: '',
    alertaFontes: '',
    modoUltimo: 'rec',
    relatorio: null,
    filtroMercado: 'TODOS',
    filtroSetor: 'TODOS',
    filtroStatus: 'TODOS',
    filtroCausa: '',
    buscaTicker: '',
    tickerDetalhe: 'BPAC11',
  };

  function construirUrlFonte(url, forcarRede = false, nowMs = Date.now()) {
    if (!forcarRede || !url) return url;
    if (url.includes('/v1/screeners')) {
      return url + (url.includes('?') ? '&' : '?') + 'v=' + nowMs;
    }
    return url + (url.includes('?') ? '&' : '?') + '_dhc=' + nowMs;
  }

  async function fetchJsonSafe(localPath, fallbackUrl, forcarRede = false, tentativas = 2) {
    const opts = { cache: forcarRede ? 'no-store' : 'default' };
    let lastErr = null;
    for (let t = 1; t <= tentativas; t++) {
      try {
        const r = await fetch(construirUrlFonte(localPath, forcarRede), opts);
        if (r.ok) return { data: await r.json(), origem: 'primaria', status: r.status, ok: true };
        lastErr = `HTTP ${r.status}`;
      } catch (e) {
        lastErr = e?.message || 'erro de rede';
      }
      if (t < tentativas && typeof setTimeout === 'function') await new Promise((r) => setTimeout(r, 250 * t));
    }
    if (fallbackUrl) {
      try {
        const r2 = await fetch(construirUrlFonte(fallbackUrl, forcarRede), opts);
        if (r2.ok) return { data: await r2.json(), origem: 'fallback', status: r2.status, ok: true };
        lastErr = `fallback HTTP ${r2.status}`;
      } catch (e2) {
        lastErr = e2?.message || lastErr;
      }
    }
    return { data: null, origem: 'falha', status: 0, ok: false, erro: lastErr };
  }

  let _autoRefreshEmAndamento = false;
  let _autoRefreshAgendado = false;

  function precisaAtualizacaoAutomatica({ ttlMs = AUTO_REFRESH_TTL_MS, agoraMs = Date.now(), storage = null } = {}) {
    const store = carregarStoreIndicadores(storage);
    if (!store?.atualizado_em || !store?.total_indicadores) return true;
    // v1423: motor novo recalcula sozinho na próxima abertura (sem esperar 24h)
    if (Number(store.versao || 0) < VERSAO) return true;
    const lastMs = Date.parse(String(store.atualizado_em));
    if (!Number.isFinite(lastMs)) return true;
    return agoraMs - lastMs >= ttlMs;
  }

  function agendarAtualizacaoSilenciosa({ ttlMs = AUTO_REFRESH_TTL_MS, forcar = false, storage = null, delayMs = 1500 } = {}) {
    if (_autoRefreshEmAndamento || ui.carregando) return false;
    if (typeof w.navigator !== 'undefined' && w.navigator.onLine === false) return false;
    if (!forcar && !precisaAtualizacaoAutomatica({ ttlMs, storage })) return false;
    if (_autoRefreshAgendado && !forcar) return false;
    _autoRefreshAgendado = true;
    const disparar = () => {
      _autoRefreshAgendado = false;
      if (_autoRefreshEmAndamento || ui.carregando) return;
      _autoRefreshEmAndamento = true;
      void rodarDiagnosticoBrowser(true, { forcarRede: false, silencioso: true })
        .catch(() => null)
        .finally(() => {
          _autoRefreshEmAndamento = false;
          try {
            if (w.document?.dispatchEvent && typeof w.CustomEvent === 'function') {
              w.document.dispatchEvent(new w.CustomEvent('diario:data-recovery-updated', { detail: { versao: VERSAO } }));
            }
          } catch {}
        });
    };
    if (typeof w.requestIdleCallback === 'function') {
      w.requestIdleCallback(disparar, { timeout: Math.max(2000, delayMs) });
    } else if (typeof setTimeout === 'function') {
      setTimeout(disparar, delayMs);
    } else {
      disparar();
    }
    return true;
  }

  async function rodarDiagnosticoBrowser(recuperar = true, opcoes = {}) {
    if (ui.carregando) return ui.relatorio;
    const forcarRede = Boolean(opcoes && opcoes.forcarRede);
    const silencioso = Boolean(opcoes && opcoes.silencioso);
    const somentePendentes = Boolean(opcoes && opcoes.somentePendentes);
    ui.carregando = true;
    ui.modoUltimo = recuperar ? 'rec' : 'diag';
    if (!silencioso) {
      ui.mensagem = '';
      ui.alertaFontes = '';
      ui.progresso = forcarRede
        ? 'Buscando bases atualizadas (CVM, Emissores, FIIs, SEC EDGAR e Screeners)…'
        : 'Carregando bases CVM, Emissores, FIIs, SEC EDGAR e Screeners…';
      montarHealthCenter();
    }
    let ultimoPaint = 0;
    try {
      const [cvmRes, secRes, scrBrRes, scrUsRes, dre2026Res, dem2026Res, emissoresRes, fiisRes, compBrRes] = await Promise.all([
        fetchJsonSafe('./dados-publicos/cvm-historico.json', RAW_GITHUB + 'cvm-historico.json', forcarRede),
        fetchJsonSafe('./dados-publicos/sec-fundamentos.json', RAW_GITHUB + 'sec-fundamentos.json', forcarRede),
        fetchJsonSafe(
          SCREENERS_BASE + '/v1/screeners?market=BR&snapshot=1&universe=1',
          RAW_SCREENER_BASE + 'screeners-BR.json',
          forcarRede
        ),
        fetchJsonSafe(
          SCREENERS_BASE + '/v1/screeners?market=US&snapshot=1&universe=1',
          RAW_SCREENER_BASE + 'screeners-US.json',
          forcarRede
        ),
        fetchJsonSafe('./dados-publicos/cvm-dre-2026.json', RAW_GITHUB + 'cvm-dre-2026.json', false),
        fetchJsonSafe('./dados-publicos/cvm-demonstracoes-2026.json', RAW_GITHUB + 'cvm-demonstracoes-2026.json', false),
        fetchJsonSafe('./dados-publicos/cvm-emissores-2026.json', RAW_GITHUB + 'cvm-emissores-2026.json', false),
        fetchJsonSafe('./dados-publicos/fiis.json', RAW_GITHUB + 'fiis.json', false),
        fetchJsonSafe(COMPLEMENTO_BR_PATH, RAW_GITHUB + 'fundamentos-complemento-br.json', forcarRede),
      ]);

      const cvm = cvmRes.data;
      const sec = secRes.data;
      const scrBR = scrBrRes.data;
      const scrUS = scrUsRes.data;
      const listaBr = Array.isArray(scrBR?.universe_rows) ? scrBR.universe_rows : Array.isArray(scrBR?.rows) ? scrBR.rows : [];
      const listaUs = Array.isArray(scrUS?.universe_rows) ? scrUS.universe_rows : Array.isArray(scrUS?.rows) ? scrUS.rows : [];

      const fontesStatus = {
        cvm: { ok: cvmRes.ok && Boolean(cvm), origem: cvmRes.origem, registros: Object.keys(cvm?.tickers || {}).length, erro: cvmRes.erro || null },
        sec: { ok: secRes.ok && Boolean(sec), origem: secRes.origem, registros: Object.keys(sec?.tickers || {}).length, erro: secRes.erro || null },
        screenerBR: { ok: scrBrRes.ok && listaBr.length > 0, origem: scrBrRes.origem, registros: listaBr.length, erro: scrBrRes.erro || null },
        screenerUS: { ok: scrUsRes.ok && listaUs.length > 0, origem: scrUsRes.origem, registros: listaUs.length, erro: scrUsRes.erro || null },
        cvmDre2026: { ok: dre2026Res.ok && Boolean(dre2026Res.data), origem: dre2026Res.origem, registros: Array.isArray(dre2026Res.data?.documentos) ? dre2026Res.data.documentos.length : 0 },
        fiis: { ok: fiisRes.ok && Boolean(fiisRes.data), origem: fiisRes.origem, registros: Array.isArray(fiisRes.data?.rows) ? fiisRes.data.rows.length : 0 },
        complementoBR: { ok: compBrRes.ok && Array.isArray(compBrRes.data?.rows), origem: compBrRes.origem, registros: Array.isArray(compBrRes.data?.rows) ? compBrRes.data.rows.length : 0, erro: compBrRes.erro || null },
      };

      const fontesFalhas = Object.entries(fontesStatus)
        .filter(([k, v]) => !['cvmDre2026', 'fiis'].includes(k) && !v.ok)
        .map(([k, v]) => `${k} (${v.erro || 'vazio'})`);
      if (fontesFalhas.length) {
        ui.alertaFontes = `Atenção: falha ao carregar ${fontesFalhas.join(', ')}. A cobertura pode estar reduzida temporariamente.`;
      }

      ui.relatorio = await executarVarreduraEmLotes({
        cvm,
        sec,
        cvmDre2026: dre2026Res.data,
        cvmDem2026: dem2026Res.data,
        cvmEmissores2026: emissoresRes.data,
        fiis: fiisRes.data,
        complementoBR: compBrRes.data,
        screenerBR: listaBr,
        screenerUS: listaUs,
        fontesStatus,
        batchSize: silencioso ? 40 : 60,
        recuperar,
        somentePendentes,
        persistir: true,
        onProgress: ({ offset, total }) => {
          if (silencioso && !ui.ativo) return;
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
      const deltaTxt =
        r.evolucao_cobertura?.delta_pct != null && r.evolucao_cobertura.delta_pct !== 0
          ? ` (${r.evolucao_cobertura.delta_pct > 0 ? '+' : ''}${fmtNum(r.evolucao_cobertura.delta_pct, 1, ' p.p.')} vs anterior)`
          : '';
      if (recuperar) {
        const intTxt = r.integridade?.ok ? ' · integridade verificada' : '';
        ui.mensagem = r.falhas_pendentes > 0
          ? `Recuperação concluída às ${hora}: ${r.indicadores_recuperados} recuperados e ${r.indicadores_armazenados} armazenados para o Research (cobertura ${fmtNum(r.taxa_cobertura_pct, 1, '%')}${deltaTxt}${intTxt}). Restam ${r.falhas_pendentes} pendentes — toque em qualquer categoria para inspecionar.`
          : `Recuperação concluída às ${hora}: 100% dos indicadores aplicáveis preenchidos e armazenados (${r.indicadores_armazenados} indicadores${intTxt}).`;
      } else {
        ui.mensagem = `Diagnóstico concluído às ${hora}: cobertura base de ${fmtNum(r.taxa_cobertura_pct, 1, '%')} com ${r.falhas_pendentes} pendentes. Toque em ⚡ Recuperar Ausentes para aplicar o motor de recuperação.`;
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

  function filtrarAtivosUi(r) {
    const CAUSAS_INDISP = new Set([CAUSAS.REALMENTE_INDISPONIVEL, CAUSAS.NAO_PUBLICADO, CAUSAS.INDISPONIVEL_FONTE, CAUSAS.NAO_COLETADO]);
    return (r?.ativos || []).filter((a) => {
      if (ui.filtroMercado !== 'TODOS' && a.mercado !== ui.filtroMercado) return false;
      if (ui.filtroSetor !== 'TODOS' && a.tipo_setor !== ui.filtroSetor) return false;
      const inds = Object.values(a.indicadores || {});
      if (ui.filtroCausa) {
        if (!inds.some((x) => x.causa === ui.filtroCausa)) return false;
      } else if (ui.filtroStatus === 'PENDENTES') {
        if (!inds.some((x) => [ESTADOS.MISSING, ESTADOS.STALE, ESTADOS.ERROR].includes(x.status))) return false;
      } else if (ui.filtroStatus === 'RECUPERADOS') {
        if (!(a.recuperados_count > 0)) return false;
      } else if (ui.filtroStatus === 'ARMAZENADOS') {
        if (!(a.ok_count > 0)) return false;
      } else if (ui.filtroStatus === 'INDISPONIVEIS') {
        if (!inds.some((x) => [ESTADOS.MISSING, ESTADOS.STALE, ESTADOS.ERROR].includes(x.status) && CAUSAS_INDISP.has(x.causa))) return false;
      } else if (ui.filtroStatus === 'NAO_APLICAVEIS') {
        if (!(a.nao_aplicaveis_count > 0)) return false;
      } else if (ui.filtroStatus === 'BASE_NEGATIVA') {
        if (!inds.some((x) => x.causa === CAUSAS.BASE_NEGATIVA)) return false;
      } else if (ui.filtroStatus === 'FALHAS_SYNC') {
        const chavesErro = new Set((r?.erros_log || []).map((e) => e.chave));
        if (!chavesErro.has(a.chave)) return false;
      } else if (ui.filtroStatus !== 'TODOS' && a.status_ativo !== ui.filtroStatus) {
        return false;
      }
      if (ui.buscaTicker && !`${a.ticker} ${a.empresa}`.toUpperCase().includes(ui.buscaTicker.toUpperCase())) return false;
      return true;
    });
  }

  function renderHealthCenterHtml() {
    const r = ui.relatorio;
    const ativosFiltrados = filtrarAtivosUi(r);
    const detalhe = (r?.ativos || []).find((a) => a.ticker === ui.tickerDetalhe.toUpperCase()) || ativosFiltrados[0] || null;
    const fs = r?.fontes_status;
    const badgeFonte = (nome, st) =>
      `<span style="display:inline-flex;align-items:center;gap:4px;padding:2px 7px;border-radius:999px;font-size:10.5px;background:${st?.ok ? 'rgba(16,185,129,.12)' : 'rgba(239,68,68,.14)'};color:${st?.ok ? '#10b981' : '#ef4444'};border:1px solid ${st?.ok ? 'rgba(16,185,129,.3)' : 'rgba(239,68,68,.35)'}">${st?.ok ? '●' : '▲'} ${esc(nome)}: ${st?.registros ?? 0}</span>`;
    const delta = r?.evolucao_cobertura?.delta_pct;
    const deltaBadge =
      delta != null && delta !== 0
        ? ` <span style="font-size:11px;font-weight:600;color:${delta > 0 ? '#10b981' : '#ef4444'}">${delta > 0 ? '+' : ''}${fmtNum(delta, 1, 'pp')}</span>`
        : '';

    const cardBtn = (statusKey, label, valor, cor = 'inherit') => {
      const ativo = ui.filtroStatus === statusKey && !ui.filtroCausa;
      return `<button type="button" data-dhc-status="${statusKey}" title="Filtrar por ${esc(label)}" style="display:flex;flex-direction:column;justify-content:center;align-items:flex-start;width:100%;min-height:54px;height:auto;white-space:normal;text-align:left;padding:8px 10px;border-radius:10px!important;background:${ativo ? 'rgba(201,166,107,.16)' : 'var(--bg2,rgba(128,128,128,.07))'};border:1px solid ${ativo ? 'rgba(201,166,107,.8)' : 'var(--bd,rgba(128,128,128,.18))'};color:inherit;cursor:pointer;touch-action:manipulation;box-sizing:border-box"><div style="font-size:10px;opacity:.75;line-height:1.2">${esc(label)} ▸</div><b style="font-size:16px;color:${cor};margin-top:2px">${valor}</b></button>`;
    };

    return `<section id="data-health-v1409" style="margin-top:10px;padding:14px;border-radius:14px;background:var(--card,var(--bg2,#fff));border:1px solid var(--bd,rgba(128,128,128,.25));color:var(--tx,inherit);box-shadow:0 2px 12px rgba(0,0,0,.06)">
      <header style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;margin-bottom:10px">
        <div>
          <div style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--ac,var(--gf-amb-tx,#9a6b16));font-weight:700">SAÚDE DOS DADOS</div>
          <h2 style="margin:2px 0 4px;font-size:17px">Central de Saúde dos Dados</h2>
          <div style="font-size:11.5px;opacity:.8">Confere taxas, balanços e fórmulas antes de um número chegar aos Rankings e aos PDFs.</div>
        </div>
      </header>
      ${w.DiarioPainelFiscal?.html?.() || ''}
      <details data-dhc-cob ${ui.cobAberta ? 'open' : ''}><summary style="min-height:40px;display:flex;align-items:center;cursor:pointer;font-weight:600">Cobertura: o que falta e pode ser recuperado</summary>
      <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin:4px 0 10px">
        <div style="font-size:11.5px">Data Health Center · Recovery Engine v${VERSAO} · ${esc(r?.cobertura_real || 'Pronto para auditar Brasil (CVM/B3/FIIs) e EUA (SEC) em lotes.')}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="button" class="btn s" data-dhc-run="diag" ${ui.carregando ? 'disabled' : ''} style="touch-action:manipulation;cursor:pointer">🔍 Diagnóstico</button>
          <button type="button" class="btn an-conselho-cta" data-dhc-run="rec" ${ui.carregando ? 'disabled' : ''} style="padding:6px 12px;font-size:12px;touch-action:manipulation;cursor:pointer">⚡ Recuperar Ausentes</button>
          ${r && r.falhas_pendentes > 0 ? `<button type="button" class="btn s" data-dhc-run="pend" ${ui.carregando ? 'disabled' : ''} style="touch-action:manipulation;cursor:pointer">↻ Reprocessar Pendentes</button>` : ''}
          ${r ? '<button type="button" class="btn s" data-dhc-export="1" style="touch-action:manipulation;cursor:pointer">⬇ Exportar JSON</button>' : ''}
        </div>
      </div>

      ${ui.carregando ? `<div style="padding:10px;border-radius:8px;background:var(--bg2,rgba(128,128,128,.08));font-size:12.5px;margin-bottom:10px">⏳ ${esc(ui.progresso || 'Executando varredura em lotes…')}</div>` : ''}
      ${!ui.carregando && ui.alertaFontes ? `<div style="padding:9px 10px;border-radius:8px;background:rgba(245,158,11,.12);border:1px solid rgba(245,158,11,.35);font-size:12px;line-height:1.4;margin-bottom:8px">⚠️ ${esc(ui.alertaFontes)}</div>` : ''}
      ${!ui.carregando && ui.mensagem ? `<div style="padding:9px 10px;border-radius:8px;background:rgba(16,185,129,.10);border:1px solid rgba(16,185,129,.30);font-size:12px;line-height:1.4;margin-bottom:10px">✓ ${esc(ui.mensagem)}</div>` : ''}

      ${
        r
          ? `${fs ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">${badgeFonte('CVM', fs.cvm)}${badgeFonte('ITR 2026', fs.cvmDre2026)}${badgeFonte('FIIs', fs.fiis)}${badgeFonte('SEC', fs.sec)}${badgeFonte('Screener BR', fs.screenerBR)}${badgeFonte('Screener US', fs.screenerUS)}${fs.complementoBR ? badgeFonte('Complemento BR', fs.complementoBR) : ''}</div>` : ''}
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(132px,1fr));gap:8px;margin-bottom:12px;width:100%">
              <div style="padding:8px;border-radius:10px;background:var(--bg2,rgba(128,128,128,.07));border:1px solid var(--bd,rgba(128,128,128,.18))"><div style="font-size:10px;opacity:.75">COBERTURA REAL (${r.total_analisados})</div><b style="font-size:16px;color:#10b981">${fmtNum(r.taxa_cobertura_pct, 1, '%')}</b>${deltaBadge}</div>
              ${cardBtn('RECUPERADOS', 'RECUPERADOS', r.indicadores_recuperados, 'var(--ac,#9a6b16)')}
              ${cardBtn('ARMAZENADOS', 'ARMAZENADOS', r.indicadores_armazenados, '#10b981')}
              ${cardBtn('COMPLETO', 'COMPLETOS', r.completos, '#10b981')}
              ${cardBtn('PENDENTES', 'PENDENTES', r.falhas_pendentes, '#ef4444')}
              ${cardBtn('INDISPONIVEIS', 'INDISPONÍVEIS', r.indicadores_indisponiveis || 0, '#f59e0b')}
              ${cardBtn('NAO_APLICAVEIS', 'NÃO APLICÁVEIS', r.indicadores_nao_aplicaveis, 'inherit')}
              ${cardBtn('BASE_NEGATIVA', 'BASE NEGATIVA', r.indicadores_base_negativa || 0, 'inherit')}
              ${cardBtn('FALHAS_SYNC', 'FALHAS SYNC', r.falhas_sync || 0, (r.falhas_sync || 0) > 0 ? '#ef4444' : '#10b981')}
            </div>
            ${
              Object.keys(r.por_categoria || {}).length
                ? `<div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;font-size:11px;margin-bottom:8px"><b>Causas dos pendentes (${r.falhas_pendentes}):</b> ${Object.entries(r.por_categoria)
                    .sort((a, b) => b[1] - a[1])
                    .map(([k, v]) => `<button type="button" data-dhc-causa="${esc(k)}" style="padding:4px 9px;border-radius:10px;font-size:11px;line-height:1.3;white-space:normal;text-align:left;height:auto;max-width:100%;cursor:pointer;border:1px solid ${ui.filtroCausa === k ? '#ef4444' : 'var(--bd,rgba(128,128,128,.3))'};background:${ui.filtroCausa === k ? 'rgba(239,68,68,.14)' : 'transparent'};color:inherit">${esc(k)}: <b>${v}</b></button>`)
                    .join('')}</div>`
                : ''
            }
            ${
              Object.keys(r.por_insuficientes || {}).length
                ? `<div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;font-size:11px;opacity:.85;margin-bottom:10px"><b>Não significativos / insuficientes (${r.indicadores_insuficientes || 0}):</b> ${Object.entries(r.por_insuficientes)
                    .sort((a, b) => b[1] - a[1])
                    .map(([k, v]) => `<button type="button" data-dhc-causa="${esc(k)}" style="padding:4px 9px;border-radius:10px;font-size:11px;line-height:1.3;white-space:normal;text-align:left;height:auto;max-width:100%;cursor:pointer;border:1px solid ${ui.filtroCausa === k ? 'var(--ac,#9a6b16)' : 'var(--bd,rgba(128,128,128,.25))'};background:${ui.filtroCausa === k ? 'rgba(201,166,107,.16)' : 'transparent'};color:inherit">${esc(k)}: <b>${v}</b></button>`)
                    .join('')}</div>`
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
                <option value="HOLDING_FINANCEIRA" ${ui.filtroSetor === 'HOLDING_FINANCEIRA' ? 'selected' : ''}>Holdings / Fin.</option>
                <option value="INDUSTRIAL_GERAL" ${ui.filtroSetor === 'INDUSTRIAL_GERAL' ? 'selected' : ''}>Geral / Indústria</option>
              </select>
              <select data-dhc-f="status" style="padding:6px;border-radius:8px;border:1px solid var(--bd,rgba(128,128,128,.25));background:var(--bg2,transparent);color:inherit;font-size:12px">
                <option value="TODOS" ${ui.filtroStatus === 'TODOS' ? 'selected' : ''}>Todos Status</option>
                <option value="PENDENTES" ${ui.filtroStatus === 'PENDENTES' ? 'selected' : ''}>Somente Pendentes</option>
                <option value="RECUPERADOS" ${ui.filtroStatus === 'RECUPERADOS' ? 'selected' : ''}>Recuperados</option>
                <option value="ARMAZENADOS" ${ui.filtroStatus === 'ARMAZENADOS' ? 'selected' : ''}>Armazenados</option>
                <option value="INDISPONIVEIS" ${ui.filtroStatus === 'INDISPONIVEIS' ? 'selected' : ''}>Indisponíveis</option>
                <option value="NAO_APLICAVEIS" ${ui.filtroStatus === 'NAO_APLICAVEIS' ? 'selected' : ''}>Não Aplicáveis</option>
                <option value="BASE_NEGATIVA" ${ui.filtroStatus === 'BASE_NEGATIVA' ? 'selected' : ''}>Base Negativa</option>
                <option value="FALHAS_SYNC" ${ui.filtroStatus === 'FALHAS_SYNC' ? 'selected' : ''}>Falhas de Sync</option>
                <option value="COMPLETO" ${ui.filtroStatus === 'COMPLETO' ? 'selected' : ''}>Completos</option>
                <option value="PARCIAL" ${ui.filtroStatus === 'PARCIAL' ? 'selected' : ''}>Parciais</option>
                <option value="SEM_DADOS" ${ui.filtroStatus === 'SEM_DADOS' ? 'selected' : ''}>Sem Dados</option>
              </select>
            </div>

            ${
              detalhe
                ? `<div style="padding:10px;border-radius:10px;background:var(--bg2,rgba(128,128,128,.06));border:1px solid var(--bd,rgba(128,128,128,.2));margin-bottom:12px">
                    <div style="font-size:13px;font-weight:700;margin-bottom:6px">Auditoria do Ativo: ${esc(detalhe.ticker)} · ${esc(detalhe.empresa)} (${esc(detalhe.tipo_setor)})${detalhe.cnpj ? ` · CNPJ ${esc(detalhe.cnpj)}` : ''}</div>
                    <div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:11.5px">
                      <thead><tr style="border-bottom:1px solid var(--bd,rgba(128,128,128,.2));text-align:left"><th style="padding:5px">Indicador</th><th>Valor</th><th>Status</th><th>Período</th><th>Causa / Fonte / Metodologia</th></tr></thead>
                      <tbody>${Object.values(detalhe.indicadores || {})
                        .map(
                          (ind) => `<tr style="border-bottom:1px solid var(--bd,rgba(128,128,128,.1))">
                            <td style="padding:5px"><b>${esc(ind.label)}</b></td>
                            <td>${ind.valor == null ? '—' : esc(String(ind.valor) + (ind.unidade ? ' ' + ind.unidade : ''))}</td>
                            <td><b>${esc(ind.status)}</b>${ind.recuperado ? ' ⚡' : ''}</td>
                            <td>${esc(ind.periodo)}</td>
                            <td style="opacity:.85">${ind.causa ? `<b>${esc(ind.causa)}</b> · ` : ''}${esc(ind.fonte)} · ${esc(ind.metodologia)}</td>
                          </tr>`
                        )
                        .join('')}</tbody>
                    </table></div>
                  </div>`
                : ''
            }

            <div style="font-size:11px;opacity:.75;margin-bottom:4px">Exibindo ${Math.min(25, ativosFiltrados.length)} de ${ativosFiltrados.length} ativo(s)${ui.filtroCausa ? ` · causa: ${esc(ui.filtroCausa)}` : ''}</div>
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
          : '<p style="font-size:13px;opacity:.85">Clique em <b>⚡ Recuperar Ausentes</b> para varrer todo o universo cadastrado em lotes, classificar as causas das ausências e armazenar os indicadores automaticamente para o Research.</p>'
      }
      </details>
    </section>`;
  }

  // v1443: com esta aba aberta, o cabeçalho do Conselho mostra o título dela (não o do Graham)
  // e o conteúdo do especialista abaixo (ex.: Levantamento automático) fica oculto até ela fechar.
  const CONSELHO_PAINEIS_V1443 = ['aurea-inv-v1407', 'data-health-v1409'];
  function cabecalhoConselhoV1443(root, ativo) {
    const d = w.document;
    const marca = 'dhc';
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
      const html = '<span class="an-mono lg" aria-hidden="true">H</span><div><p class="an-kicker">O CONSELHO · SAÚDE DOS DADOS</p><h1 id="an-title">Diagnóstico e Recuperação de Dados Fundamentalistas</h1><p>Cobertura dos indicadores do Brasil e dos EUA, com a causa de cada ausência e a recuperação pelas fontes oficiais.</p></div>';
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

  function montarHealthCenter() {
    const d = w.document;
    if (!d) return;
    const root = d.getElementById('an-root');
    if (!root) return;
    if (!ui.ativo && !ui.carregando) agendarAtualizacaoSilenciosa();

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
      marcaUnicaConselho1647(bar, btn, !!ui.ativo);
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
    cabecalhoConselhoV1443(root, !!ui.ativo);
  }

  const doc = w.document;
  if (doc && doc.addEventListener) {
    doc.addEventListener('toggle', (e) => { if (e.target?.matches?.('[data-dhc-cob]')) ui.cobAberta = e.target.open; }, true); // v1699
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
        const modo = runBtn.getAttribute('data-dhc-run');
        void rodarDiagnosticoBrowser(modo !== 'diag', {
          forcarRede: true,
          somentePendentes: modo === 'pend',
        });
        return;
      }
      const stBtn = t?.closest?.('[data-dhc-status]');
      if (stBtn) {
        e.preventDefault();
        e.stopPropagation();
        const alvo = stBtn.getAttribute('data-dhc-status');
        ui.filtroCausa = '';
        ui.filtroStatus = ui.filtroStatus === alvo ? 'TODOS' : alvo;
        montarHealthCenter();
        return;
      }
      const causaBtn = t?.closest?.('[data-dhc-causa]');
      if (causaBtn) {
        e.preventDefault();
        e.stopPropagation();
        const alvo = causaBtn.getAttribute('data-dhc-causa');
        ui.filtroCausa = ui.filtroCausa === alvo ? '' : alvo;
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
      else if (f === 'status') { ui.filtroCausa = ''; ui.filtroStatus = e.target.value; montarHealthCenter(); }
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
    doc.addEventListener('diario:render', () => montarHealthCenter()); // v1723: no mesmo desenho; um quadro depois, piscava
    doc.addEventListener('diario:analises-render', () => montarHealthCenter()); // v1756: o Research troca a tela quando os dados chegam, sem diario:render; a caixa sumia até o próximo
    doc.addEventListener('click', (e) => {
      if (e.target?.closest?.('#data-health-v1409')) return;
      if (e.target?.closest?.('#an-root')) w.requestAnimationFrame(montarHealthCenter);
    });
  }

  return Object.freeze({
    versao: VERSAO,
    STORE_KEY,
    HISTORY_KEY,
    ESTADOS,
    CAUSAS,
    FALLBACK_CVM_OFICIAL,
    INDICADORES_ALVO,
    classificarSetorMetodologia,
    indicadorAplicavelAoSetor,
    indexarDocumentosCvmPorCnpj,
    construirIndicesIdentidade,
    resolverIdentidadeAtivo,
    validarIntegridadeStore,
    construirUrlFonte,
    salvarIndicadoresRecuperados,
    carregarStoreIndicadores,
    obterIndicadoresAtivo,
    mesclarComScreener,
    mesclarListaScreener,
    carregarHistoricoExecucoes,
    auditarERecuperarAtivo,
    montarListaUniverso,
    executarVarreduraEmLotes,
    sintetizarSaude,
    AUTO_REFRESH_TTL_MS,
    precisaAtualizacaoAutomatica,
    agendarAtualizacaoSilenciosa,
    hidratarStoreDeIndexedDB,
    rodarDiagnosticoBrowser,
  });
});
