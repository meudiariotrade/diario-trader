/* v1415 — DATA RECOVERY ENGINE & DATA HEALTH CENTER (Diário de Trader)
 * Sistema permanente de auditoria, diagnóstico, classificação setorial, persistência
 * e recuperação automática em massa de dados fundamentalistas (Brasil CVM/B3 + EUA SEC EDGAR/NYSE/Nasdaq).
 *  - 7 estados semânticos: OK, MISSING, STALE, ERROR, NOT_APPLICABLE, INSUFFICIENT_DATA, PENDING
 *  - 13 categorias de causa (separando base negativa/prejuízo de fórmula incorreta)
 *  - Metodologia setorial BR + EUA (Bancos, Seguradoras, REITs/FIIs, Holdings Financeiras, Empresas Gerais)
 *  - Varredura em lotes com paginação, checkpoints, retomada idempotente e persistência local dedicada
 *    (fora do snapshot D1 de 1,95 MB para nunca disparar erro muito_grande)
 *  - API de leitura síncrona para Research (analises.js, research-teses-quant.js, aurea-investigacao-v1407.js)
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

  const VERSAO = 1415;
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
    BASE_NEGATIVA: '13. Base negativa ou prejuízo (não significativo)',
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
      /\breit\b|real estate investment trust|fundo imobili[aá]rio|\bfii\b|equity real estate|mortgage reit/i.test(s) ||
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
   * 1B. PERSISTÊNCIA LOCAL DEDICADA (FORA DO SYNC D1) + API PARA RESEARCH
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

  function _espelharIndexedDB(payload) {
    try {
      if (typeof w.indexedDB === 'undefined' || !w.indexedDB?.open) return;
      const req = w.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
      };
      req.onsuccess = () => {
        try {
          const db = req.result;
          const tx = db.transaction(IDB_STORE, 'readwrite');
          tx.objectStore(IDB_STORE).put(payload, 'latest');
          tx.oncomplete = () => db.close();
          tx.onerror = () => db.close();
        } catch {}
      };
    } catch {}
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
   * Persiste de forma deduplicada e compacta todos os indicadores válidos (OK)
   * em chave local dedicada (fora do estado pessoal sincronizado no D1).
   */
  function salvarIndicadoresRecuperados(ativos = [], storage = null) {
    const st = _getStorage(storage);
    const atual = carregarStoreIndicadores(storage);
    const mapa = { ...(atual.ativos || {}) };
    const agora = new Date().toISOString();
    let ativosAtualizados = 0;

    for (const a of Array.isArray(ativos) ? ativos : []) {
      if (!a || !a.chave || !a.indicadores) continue;
      const indCompacto = {};
      for (const [k, reg] of Object.entries(a.indicadores)) {
        if (reg && reg.status === ESTADOS.OK && reg.valor != null && Number.isFinite(Number(reg.valor))) {
          indCompacto[k] = {
            v: Number(reg.valor),
            p: String(reg.periodo || 'n/d'),
            f: String(reg.fonte || 'Base local').slice(0, 60),
            d: String(reg.data_divulgacao || 'n/d'),
            r: reg.recuperado ? 1 : 0,
          };
        }
      }
      if (Object.keys(indCompacto).length > 0) {
        mapa[a.chave] = {
          t: a.ticker,
          m: a.mercado,
          n: String(a.empresa || a.ticker).slice(0, 64),
          s: a.tipo_setor || 'INDUSTRIAL_GERAL',
          u: agora,
          i: indCompacto,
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
    if (st) {
      try {
        const serialized = JSON.stringify(payload);
        bytes = serialized.length;
        st.setItem(STORE_KEY, serialized);
        persistidoLocal = true;
      } catch {
        persistidoLocal = false;
      }
    }
    if (!storage) _espelharIndexedDB(payload);

    return {
      ativos_armazenados: Object.keys(mapa).length,
      ativos_atualizados: ativosAtualizados,
      indicadores_armazenados: totalIndicadores,
      bytes,
      persistido_local: persistidoLocal,
      atualizado_em: agora,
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
   * Audita e recupera os 8 indicadores-chave de um único ativo usando fontes reais
   * (CVM DFP/ITR, SEC EDGAR 10-K e Screeners BR/US) sem jamais inventar valores.
   */
  function auditarERecuperarAtivo({
    ticker,
    mercado = 'BR',
    cvm = null,
    sec = null,
    cvmDre2026 = null,
    cvmDem2026 = null,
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

    const docDre2026 = mkt === 'BR' && cnpj && cvmDre2026?.documentos ? cvmDre2026.documentos[cnpj] || null : null;
    const docDem2026 = mkt === 'BR' && cnpj && cvmDem2026?.documentos ? cvmDem2026.documentos[cnpj] || null : null;

    const empSec = mkt === 'US' && sec ? sec.tickers?.[tk] || null : null;
    const empresaNome = String(
      empCvm?.n || screenerRow?.empresa || screenerRow?.company_name || screenerRow?.nome || tk
    ).trim();
    const setorBruto = String(empCvm?.s || screenerRow?.setor || screenerRow?.sector || 'Não classificado').trim();
    const tipoSetor = classificarSetorMetodologia(setorBruto, empresaNome, tk);

    // Dados históricos CVM (se BR), preservando ordem cronológica e detectando lacunas
    const anosCvm = empCvm?.a
      ? Object.keys(empCvm.a)
          .map(Number)
          .filter(Number.isFinite)
          .sort((a, b) => a - b)
      : [];
    const temComplemento2026 = Boolean(docDre2026 || docDem2026);
    const anosComComplemento = temComplemento2026 && !anosCvm.includes(2026) ? [...anosCvm, 2026] : anosCvm;
    const lacunasCvm = detectarLacunasAnos(anosCvm);

    const ultAnoCvm = anosCvm.length ? anosCvm[anosCvm.length - 1] : null;
    const ultCvm = ultAnoCvm ? empCvm.a[String(ultAnoCvm)] || {} : null;
    const cvmData = cvm?.gerado_em ? String(cvm.gerado_em).slice(0, 10) : 'n/d';
    const secData = sec?.gerado_em ? String(sec.gerado_em).slice(0, 10) : 'n/d';
    const scrData = screenerRow?.fundamentais_em || screenerRow?.preco_referencia_em?.slice(0, 10) || screenerRow?.updated_at?.slice(0, 10) || null;
    const idadeBaseDias = diasDesde(mkt === 'BR' ? cvm?.gerado_em : sec?.gerado_em, agoraMs);
    const baseDesatualizada = idadeBaseDias != null && idadeBaseDias > 180;

    // Preço, ações e múltiplos auxiliares (somente insumos reais confirmados)
    const preco = num(screenerRow?.preco_referencia ?? screenerRow?.preco ?? screenerRow?.price ?? screenerRow?.c);
    const plScrRaw = num(screenerRow?.pl ?? screenerRow?.pe ?? screenerRow?.p_l);
    const pvpScrRaw = num(screenerRow?.pvp ?? screenerRow?.pb ?? screenerRow?.p_vp);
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

    // --- 1) HISTÓRICO FINANCEIRO ---
    if (mkt === 'BR') {
      const anosEfetivos = anosCvm.length >= 3 ? anosCvm : anosComComplemento;
      const usouComplemento = anosCvm.length < 3 && anosComComplemento.length >= 3;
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
          data_divulgacao: usouComplemento ? String(docDre2026?.publicado_em || docDem2026?.publicado_em || cvmData) : cvmData,
          fonte: usouComplemento
            ? 'CVM DFP + ITR 2026 (cvm-historico + cvm-dre-2026)'
            : 'CVM DFP (dados-publicos/cvm-historico.json)',
          metodologia: vinculoRecuperado
            ? `Série anual CVM recuperada via vínculo oficial CNPJ ${cnpj}${notaLacuna}`
            : usouComplemento
            ? `Série anual DFP CVM complementada com ITR 2026 oficial${notaLacuna}`
            : `Série anual DFP CVM (DRE + BP + DFC)${notaLacuna}`,
          status: baseDesatualizada ? ESTADOS.STALE : ESTADOS.OK,
          causa: baseDesatualizada ? CAUSAS.DESATUALIZADO : null,
          recuperado: vinculoRecuperado || usouComplemento,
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
        const anosS = serieRec.map((x) => Number(String(x?.fim || '').slice(0, 4))).filter(Number.isFinite).sort((a, b) => a - b);
        const lacunasSec = detectarLacunasAnos(anosS);
        const notaLacuna = lacunasSec.length ? ` (lacuna em ${lacunasSec.join(', ')})` : '';
        indicadores.historico = criarRegistroIndicador({
          ticker: tk,
          empresa: empresaNome,
          mercado: mkt,
          indicador: 'historico',
          valor: serieRec.length,
          moeda,
          unidade: 'anos',
          periodo: anosS.length ? `${anosS[0]}–${anosS[anosS.length - 1]}` : '10-K',
          data_divulgacao: secData,
          fonte: 'SEC EDGAR 10-K (dados-publicos/sec-fundamentos.json)',
          metodologia: `Série plurianual de receita 10-K SEC EDGAR${notaLacuna}`,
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
          metodologia: empSec
            ? `Apenas ${serieRec.length} exercício(s) no espelho SEC 10-K (mínimo 3)`
            : 'Ticker sem correspondência em sec-fundamentos.json',
        });
      }
    }

    // --- 2) ROE ---
    if (checkSetor('roe')) {
      const roeScr = num(screenerRow?.roe);
      const plCvmNum = num(ultCvm?.pl);
      const lucCvmNum = num(ultCvm?.luc);
      const roeCvm = ultCvm && lucCvmNum != null && plCvmNum > 0 ? round((lucCvmNum / plCvmNum) * 100, 2) : null;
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
          metodologia: `Lucro Líquido (${lucCvmNum}) / Patrimônio Líquido (${plCvmNum}) × 100`,
          status: ESTADOS.OK, recuperado: true,
        });
      } else if (ultCvm && plCvmNum != null && plCvmNum <= 0) {
        indicadores.roe = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'roe',
          status: ESTADOS.INSUFFICIENT_DATA,
          causa: CAUSAS.BASE_NEGATIVA,
          metodologia: 'Patrimônio Líquido negativo ou zero na DFP impede ROE economicamente significativo',
        });
      } else {
        indicadores.roe = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'roe',
          status: ESTADOS.MISSING,
          causa: screenerRow ? CAUSAS.REALMENTE_INDISPONIVEL : CAUSAS.DADO_EXISTENTE_NAO_ARMAZENADO,
          metodologia: screenerRow
            ? 'ROE ausente no Screener e sem PL positivo na base CVM/SEC'
            : 'Screener ausente para este ativo e sem PL positivo na base CVM/SEC',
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
          causa: screenerRow ? CAUSAS.REALMENTE_INDISPONIVEL : CAUSAS.DADO_EXISTENTE_NAO_ARMAZENADO,
          metodologia: screenerRow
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
      } else if ((lpaCvm != null && lpaCvm <= 0) || (plScrRaw != null && plScrRaw <= 0)) {
        indicadores.pl = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'pl',
          status: ESTADOS.INSUFFICIENT_DATA,
          causa: CAUSAS.BASE_NEGATIVA,
          metodologia: 'Empresa com prejuízo no exercício (LPA ≤ 0); P/L não é significativo',
        });
      } else {
        indicadores.pl = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'pl',
          status: ESTADOS.MISSING,
          causa: screenerRow ? CAUSAS.REALMENTE_INDISPONIVEL : CAUSAS.DADO_EXISTENTE_NAO_ARMAZENADO,
          metodologia: screenerRow
            ? 'P/L ausente no Screener e sem LPA positivo + cotação para derivação'
            : 'Requer cotação atual do Screener para calcular P/L',
        });
      }
    }

    // --- 5) DIVIDEND YIELD ---
    if (checkSetor('dy')) {
      const dyScr = num(screenerRow?.dividend_yield ?? screenerRow?.dy);
      const dySec = num(empSec?.dividendos_pagos_yield);
      const dpaCvm = ultCvm && num(ultCvm.dvd) != null && acoes > 0 ? ultCvm.dvd / acoes : null;
      const dyCalc = preco > 0 && dpaCvm != null && dpaCvm > 0 ? round((dpaCvm / preco) * 100, 2) : null;
      if (dyScr != null && dyScr >= 0) {
        indicadores.dy = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'dy',
          valor: round(dyScr, 2), moeda: '—', unidade: '%',
          periodo: scrData || '12M', data_divulgacao: scrData || cvmData,
          fonte: screenerRow?.fonte_principal || 'Screener Quant',
          metodologia: 'Dividend Yield 12M via Screener', status: ESTADOS.OK,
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
      } else {
        indicadores.dy = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'dy',
          status: ESTADOS.MISSING,
          causa: (ultCvm && ultCvm.dvd == null) || screenerRow ? CAUSAS.REALMENTE_INDISPONIVEL : CAUSAS.DADO_EXISTENTE_NAO_ARMAZENADO,
          metodologia: 'Sem pagamento de proventos no DFC CVM/SEC ou sem cotação para cálculo de yield',
        });
      }
    }

    // --- 6) CRESCIMENTO DOS LUCROS ---
    if (checkSetor('crescimento_lucros')) {
      const epsScr = num(screenerRow?.eps_growth_yoy);
      if (mkt === 'BR' && anosCvm.length >= 2) {
        const lucFim = num(ultCvm?.luc);
        // Tenta janela primária (5a) e, se base inicial <= 0 mas lucro final > 0, tenta janelas reais menores (3a, 2a, 1a)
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
          status: ESTADOS.OK, recuperado: false,
        });
      } else if (recuperar && epsScr != null) {
        indicadores.crescimento_lucros = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'crescimento_lucros',
          valor: round(epsScr, 2), moeda: '—', unidade: '% YoY',
          periodo: scrData || 'TTM', data_divulgacao: scrData || secData,
          fonte: screenerRow?.fonte_principal || 'Screener Quant',
          metodologia: 'Crescimento anual de EPS diluído TTM via Screener Quant',
          status: ESTADOS.OK, recuperado: true,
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
      const dlScr = num(screenerRow?.div_liq_ebitda ?? screenerRow?.net_debt_ebitda ?? screenerRow?.dl_ebitda ?? screenerRow?.divLiqEbitda ?? screenerRow?.divida_ebitda);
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
          status: ESTADOS.MISSING,
          causa: screenerRow ? CAUSAS.REALMENTE_INDISPONIVEL : CAUSAS.DADO_EXISTENTE_NAO_ARMAZENADO,
          metodologia: screenerRow
            ? 'DL/EBITDA não reportado no Screener e CVM/SEC compactos não trazem EBITDA'
            : 'CVM compacta traz Dívida Líq./PL mas não EBITDA; requer snapshot Screener',
        });
      }
    }

    // --- 8) PREÇO JUSTO (Graham condicional somente quando LPA > 0 e VPA > 0 em setores elegíveis) ---
    if (checkSetor('preco_justo')) {
      const grahamScreener =
        recuperar && preco > 0 && plScrRaw > 0 && pvpScrRaw > 0
          ? round(preco * Math.sqrt(22.5 / (plScrRaw * pvpScrRaw)), 2)
          : null;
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
      } else if (grahamScreener != null && grahamScreener > 0) {
        indicadores.preco_justo = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'preco_justo',
          valor: grahamScreener, moeda, unidade: moeda,
          periodo: scrData || 'TTM', data_divulgacao: scrData || secData,
          fonte: screenerRow?.fonte_principal || 'Screener Quant (Graham TTM)',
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
        indicadores.preco_justo = criarRegistroIndicador({
          ticker: tk, empresa: empresaNome, mercado: mkt, indicador: 'preco_justo',
          status: ESTADOS.INSUFFICIENT_DATA,
          causa: screenerRow ? CAUSAS.HISTORICO_INCOMPLETO : CAUSAS.DADO_EXISTENTE_NAO_ARMAZENADO,
          metodologia: 'Requer LPA > 0 e VPA > 0 (ou Preço + P/L + P/VP > 0) confirmados para valuation automático',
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
   * 3. EXECUÇÃO EM LOTES COM CHECKPOINT, RETOMADA, PERSISTÊNCIA E IDEMPOTÊNCIA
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
   * a cada lote, persistência real dos indicadores recuperados e log de erros.
   */
  async function executarVarreduraEmLotes({
    cvm = null,
    sec = null,
    cvmDre2026 = null,
    cvmDem2026 = null,
    screenerBR = [],
    screenerUS = [],
    fontesStatus = null,
    batchSize = 50,
    recuperar = true,
    retomar = false,
    persistir = true,
    maxLotes = Infinity,
    storage = null,
    onProgress = null,
  } = {}) {
    const st = _getStorage(storage);
    const lista = montarListaUniverso({ cvm, sec, screenerBR, screenerUS });
    let offset = 0;
    const resultadosMap = new Map();
    const errosLog = [];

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
        try {
          const res = auditarERecuperarAtivo({
            ticker: entry.ticker,
            mercado: entry.mercado,
            cvm,
            sec,
            cvmDre2026,
            cvmDem2026,
            screenerRow: entry.screenerRow,
            recuperar,
          });
          resultadosMap.set(res.chave, res);
        } catch (err) {
          if (errosLog.length < 100) {
            errosLog.push({ chave: `${entry.mercado}:${entry.ticker}`, erro: String(err?.message || err) });
          }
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
    });

    if (persistir && relatorio.concluido) {
      const persisted = salvarIndicadoresRecuperados(ativos, storage);
      relatorio.indicadores_armazenados = persisted.indicadores_armazenados;
      relatorio.ativos_armazenados = persisted.ativos_armazenados;
      relatorio.armazenamento_bytes = persisted.bytes;
      relatorio.persistido_local = persisted.persistido_local;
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
    let falhasPendentes = 0;
    const ativosSemDados = [];

    for (const a of ativos) {
      if (a.status_ativo === 'COMPLETO') completos++;
      else if (a.status_ativo === 'PARCIAL') parciais++;
      else {
        semDados++;
        if (ativosSemDados.length < 50) {
          ativosSemDados.push({ ticker: a.ticker, mercado: a.mercado, empresa: a.empresa, motivo: 'Sem indicadores OK nas fontes integradas' });
        }
      }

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
            const causaKey = reg.causa || CAUSAS.REALMENTE_INDISPONIVEL;
            porCategoria[causaKey] = (porCategoria[causaKey] || 0) + 1;
          } else if (reg.status === ESTADOS.INSUFFICIENT_DATA) {
            totalInsuficientes++;
            const causaKey = reg.causa || CAUSAS.HISTORICO_INCOMPLETO;
            porInsuficientes[causaKey] = (porInsuficientes[causaKey] || 0) + 1;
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
      falhas_pendentes: falhasPendentes,
      taxa_cobertura_pct: totalAplicaveis > 0 ? round((totalOk / totalAplicaveis) * 100, 1) : 0,
      taxa_recuperacao_pct: totalAplicaveis > 0 ? round((totalRecuperados / totalAplicaveis) * 100, 1) : 0,
      por_categoria: porCategoria,
      por_insuficientes: porInsuficientes,
      por_mercado: porMercado,
      por_indicador: porIndicador,
      ativos_sem_dados: ativosSemDados,
      fontes_status: extra.fontesStatus || null,
      erros_log: extra.errosLog || [],
      evolucao_cobertura: null,
      cobertura_real: 'Brasil (CVM DFP/ITR + Screener B3) e EUA (SEC EDGAR 10-K + Screener NYSE/Nasdaq). Dados recuperados persistidos localmente fora do sync D1.',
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
    alertaFontes: '',
    modoUltimo: 'rec',
    relatorio: null,
    filtroMercado: 'TODOS',
    filtroSetor: 'TODOS',
    filtroStatus: 'TODOS',
    buscaTicker: '',
    tickerDetalhe: 'BPAC11',
  };

  /**
   * Monta a URL respeitando a whitelist do worker Cloudflare `/v1/screeners`
   * (`market`, `v`, `snapshot`, `universe`) — evita HTTP 400 por `_dhc`.
   */
  function construirUrlFonte(url, forcarRede = false, nowMs = Date.now()) {
    if (!forcarRede || !url) return url;
    if (url.includes('/v1/screeners')) {
      return url + (url.includes('?') ? '&' : '?') + 'v=' + nowMs;
    }
    return url + (url.includes('?') ? '&' : '?') + '_dhc=' + nowMs;
  }

  async function fetchJsonSafe(localPath, fallbackUrl, forcarRede = false) {
    const opts = { cache: forcarRede ? 'no-store' : 'default' };
    let lastErr = null;
    try {
      const r = await fetch(construirUrlFonte(localPath, forcarRede), opts);
      if (r.ok) return { data: await r.json(), origem: 'primaria', status: r.status, ok: true };
      lastErr = `HTTP ${r.status}`;
    } catch (e) {
      lastErr = e?.message || 'erro de rede';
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
    ui.carregando = true;
    ui.modoUltimo = recuperar ? 'rec' : 'diag';
    if (!silencioso) {
      ui.mensagem = '';
      ui.alertaFontes = '';
      ui.progresso = forcarRede
        ? 'Buscando bases atualizadas (CVM, SEC EDGAR e Screeners)…'
        : 'Carregando bases CVM, SEC EDGAR e Screeners…';
      montarHealthCenter();
    }
    let ultimoPaint = 0;
    try {
      const [cvmRes, secRes, scrBrRes, scrUsRes, dre2026Res, dem2026Res] = await Promise.all([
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
        cvmDre2026: { ok: dre2026Res.ok && Boolean(dre2026Res.data), origem: dre2026Res.origem, registros: Object.keys(dre2026Res.data?.documentos || {}).length },
      };

      const fontesFalhas = Object.entries(fontesStatus)
        .filter(([k, v]) => k !== 'cvmDre2026' && !v.ok)
        .map(([k, v]) => `${k} (${v.erro || 'vazio'})`);
      if (fontesFalhas.length) {
        ui.alertaFontes = `Atenção: falha ao carregar ${fontesFalhas.join(', ')}. A cobertura pode estar reduzida temporariamente.`;
      }

      ui.relatorio = await executarVarreduraEmLotes({
        cvm,
        sec,
        cvmDre2026: dre2026Res.data,
        cvmDem2026: dem2026Res.data,
        screenerBR: listaBr,
        screenerUS: listaUs,
        fontesStatus,
        batchSize: silencioso ? 40 : 60,
        recuperar,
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
        ui.mensagem = r.falhas_pendentes > 0
          ? `Recuperação concluída às ${hora}: ${r.indicadores_recuperados} indicadores recuperados e ${r.indicadores_armazenados} armazenados para o Research (cobertura ${fmtNum(r.taxa_cobertura_pct, 1, '%')}${deltaTxt}). Restam ${r.falhas_pendentes} pendentes — toque em PENDENTES para inspecionar.`
          : `Recuperação concluída às ${hora}: 100% dos indicadores aplicáveis preenchidos e armazenados (${r.indicadores_armazenados} indicadores).`;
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
    const fs = r?.fontes_status;
    const badgeFonte = (nome, st) =>
      `<span style="display:inline-flex;align-items:center;gap:4px;padding:2px 7px;border-radius:999px;font-size:10.5px;background:${st?.ok ? 'rgba(16,185,129,.12)' : 'rgba(239,68,68,.14)'};color:${st?.ok ? '#10b981' : '#ef4444'};border:1px solid ${st?.ok ? 'rgba(16,185,129,.3)' : 'rgba(239,68,68,.35)'}">${st?.ok ? '●' : '▲'} ${esc(nome)}: ${st?.registros ?? 0}</span>`;
    const delta = r?.evolucao_cobertura?.delta_pct;
    const deltaBadge =
      delta != null && delta !== 0
        ? ` <span style="font-size:11px;font-weight:600;color:${delta > 0 ? '#10b981' : '#ef4444'}">${delta > 0 ? '+' : ''}${fmtNum(delta, 1, 'pp')}</span>`
        : '';

    return `<section id="data-health-v1409" style="margin-top:10px;padding:14px;border-radius:14px;background:var(--card,var(--bg2,#fff));border:1px solid var(--bd,rgba(128,128,128,.25));color:var(--tx,inherit);box-shadow:0 2px 12px rgba(0,0,0,.06)">
      <header style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;margin-bottom:10px">
        <div>
          <div style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--ac,#9a6b16);font-weight:700">DATA HEALTH CENTER · RECOVERY ENGINE v${VERSAO}</div>
          <h2 style="margin:2px 0 4px;font-size:17px">Central de Saúde dos Dados Fundamentalistas</h2>
          <div style="font-size:11.5px;opacity:.8">${esc(r?.cobertura_real || 'Pronto para auditar e recuperar Brasil (CVM/B3) e EUA (SEC EDGAR/NYSE/Nasdaq) em lotes.')}</div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="button" class="btn s" data-dhc-run="diag" ${ui.carregando ? 'disabled' : ''} style="touch-action:manipulation;cursor:pointer">🔍 Diagnóstico</button>
          <button type="button" class="btn an-conselho-cta" data-dhc-run="rec" ${ui.carregando ? 'disabled' : ''} style="padding:6px 12px;font-size:12px;touch-action:manipulation;cursor:pointer">⚡ Recuperar Ausentes</button>
          ${r ? '<button type="button" class="btn s" data-dhc-export="1" style="touch-action:manipulation;cursor:pointer">⬇ Exportar JSON</button>' : ''}
        </div>
      </header>

      ${ui.carregando ? `<div style="padding:10px;border-radius:8px;background:var(--bg2,rgba(128,128,128,.08));font-size:12.5px;margin-bottom:10px">⏳ ${esc(ui.progresso || 'Executando varredura em lotes…')}</div>` : ''}
      ${!ui.carregando && ui.alertaFontes ? `<div style="padding:9px 10px;border-radius:8px;background:rgba(245,158,11,.12);border:1px solid rgba(245,158,11,.35);font-size:12px;line-height:1.4;margin-bottom:8px">⚠️ ${esc(ui.alertaFontes)}</div>` : ''}
      ${!ui.carregando && ui.mensagem ? `<div style="padding:9px 10px;border-radius:8px;background:rgba(16,185,129,.10);border:1px solid rgba(16,185,129,.30);font-size:12px;line-height:1.4;margin-bottom:10px">✓ ${esc(ui.mensagem)}</div>` : ''}

      ${
        r
          ? `${fs ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">${badgeFonte('CVM', fs.cvm)}${badgeFonte('SEC', fs.sec)}${badgeFonte('Screener BR', fs.screenerBR)}${badgeFonte('Screener US', fs.screenerUS)}</div>` : ''}
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(112px,1fr));gap:8px;margin-bottom:12px">
              <div style="padding:8px;border-radius:10px;background:var(--bg2,rgba(128,128,128,.07));border:1px solid var(--bd,rgba(128,128,128,.18))"><div style="font-size:10px;opacity:.75">ATIVOS ANALISADOS</div><b style="font-size:16px">${r.total_analisados}</b></div>
              <div style="padding:8px;border-radius:10px;background:var(--bg2,rgba(128,128,128,.07));border:1px solid var(--bd,rgba(128,128,128,.18))"><div style="font-size:10px;opacity:.75">COMPLETOS</div><b style="font-size:16px;color:#10b981">${r.completos}</b></div>
              <div style="padding:8px;border-radius:10px;background:var(--bg2,rgba(128,128,128,.07));border:1px solid var(--bd,rgba(128,128,128,.18))"><div style="font-size:10px;opacity:.75">PARCIAIS / SEM DADOS</div><b style="font-size:16px">${r.parciais} / ${r.sem_dados}</b></div>
              <div style="padding:8px;border-radius:10px;background:var(--bg2,rgba(128,128,128,.07));border:1px solid var(--bd,rgba(128,128,128,.18))"><div style="font-size:10px;opacity:.75">COBERTURA REAL</div><b style="font-size:16px;color:#10b981">${fmtNum(r.taxa_cobertura_pct, 1, '%')}</b>${deltaBadge}</div>
              <div style="padding:8px;border-radius:10px;background:var(--bg2,rgba(128,128,128,.07));border:1px solid var(--bd,rgba(128,128,128,.18))"><div style="font-size:10px;opacity:.75">RECUP. / ARMAZENADOS</div><b style="font-size:16px;color:var(--ac,#9a6b16)">${r.indicadores_recuperados} / ${r.indicadores_armazenados}</b></div>
              <div style="padding:8px;border-radius:10px;background:var(--bg2,rgba(128,128,128,.07));border:1px solid var(--bd,rgba(128,128,128,.18))"><div style="font-size:10px;opacity:.75">NÃO APLICÁVEIS (SETOR)</div><b style="font-size:16px">${r.indicadores_nao_aplicaveis}</b></div>
              <div style="padding:8px;border-radius:10px;background:var(--bg2,rgba(128,128,128,.07));border:1px solid var(--bd,rgba(128,128,128,.18))"><div style="font-size:10px;opacity:.75">BASE NEG. / INSUF.</div><b style="font-size:16px">${r.indicadores_insuficientes || 0}</b></div>
              <button type="button" data-dhc-status="PENDENTES" title="Filtrar ativos com indicadores pendentes" style="text-align:left;padding:8px;border-radius:10px;background:${ui.filtroStatus === 'PENDENTES' ? 'rgba(239,68,68,.12)' : 'var(--bg2,rgba(128,128,128,.07))'};border:1px solid ${ui.filtroStatus === 'PENDENTES' ? '#ef4444' : 'var(--bd,rgba(128,128,128,.18))'};color:inherit;cursor:pointer;touch-action:manipulation"><div style="font-size:10px;opacity:.75">PENDENTES ▸</div><b style="font-size:16px;color:#ef4444">${r.falhas_pendentes}</b></button>
            </div>
            ${
              Object.keys(r.por_categoria || {}).length
                ? `<div style="font-size:11px;opacity:.85;margin-bottom:6px;line-height:1.45"><b>Causas dos pendentes (${r.falhas_pendentes}):</b> ${Object.entries(r.por_categoria)
                    .sort((a, b) => b[1] - a[1])
                    .slice(0, 5)
                    .map(([k, v]) => `${esc(k)}: <b>${v}</b>`)
                    .join(' · ')}</div>`
                : ''
            }
            ${
              Object.keys(r.por_insuficientes || {}).length
                ? `<div style="font-size:11px;opacity:.75;margin-bottom:10px;line-height:1.45"><b>Não significativos / insuficientes (${r.indicadores_insuficientes || 0}):</b> ${Object.entries(r.por_insuficientes)
                    .sort((a, b) => b[1] - a[1])
                    .map(([k, v]) => `${esc(k)}: <b>${v}</b>`)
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
                <option value="HOLDING_FINANCEIRA" ${ui.filtroSetor === 'HOLDING_FINANCEIRA' ? 'selected' : ''}>Holdings / Fin.</option>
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
          : '<p style="font-size:13px;opacity:.85">Clique em <b>⚡ Recuperar Ausentes</b> para varrer todo o universo cadastrado em lotes, classificar as causas das ausências e armazenar os indicadores automaticamente para o Research.</p>'
      }
    </section>`;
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
    STORE_KEY,
    HISTORY_KEY,
    ESTADOS,
    CAUSAS,
    FALLBACK_CVM_OFICIAL,
    INDICADORES_ALVO,
    classificarSetorMetodologia,
    indicadorAplicavelAoSetor,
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
    rodarDiagnosticoBrowser,
  });
});
