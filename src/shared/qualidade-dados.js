/* v1490 — Central de Qualidade de Dados (Fase 2 do Projeto Master).
 * Não cria outro motor de cotações nem outro painel: junta o que já existe.
 *  - Registro único de fontes (estende DiarioFeedContrato.SOURCES; prioridade Profit → TradingView → Yahoo → brapi).
 *  - Seis estados padronizados e um tradutor dos vocabulários antigos (selo, contrato de feed, estado do mercado,
 *    recuperação de fundamentos, DATA CENTER).
 *  - Validação de cotações, fundamentos e macro, e um único portão para a IA (o que é divergente, indisponível
 *    ou em verificação não segue; atrasado só segue com o horário).
 *  - Histórico local: agregado diário por fonte (chamadas, falhas, latência, divergências, atrasos) no IndexedDB
 *    do aparelho, 90 dias, gravação no máximo a cada 60 s. Sem rede, sem KV, sem Supabase.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (!root.DiarioQualidadeDados) root.DiarioQualidadeDados = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1490;

  const ESTADOS = Object.freeze({
    OPERACIONAL: 'OPERACIONAL',
    ATENCAO: 'ATENCAO',
    ATRASADO: 'ATRASADO',
    DIVERGENTE: 'DIVERGENTE',
    INDISPONIVEL: 'INDISPONIVEL',
    EM_VERIFICACAO: 'EM_VERIFICACAO',
  });
  const ROTULO = Object.freeze({
    OPERACIONAL: 'OPERACIONAL', ATENCAO: 'ATENÇÃO', ATRASADO: 'ATRASADO',
    DIVERGENTE: 'DIVERGENTE', INDISPONIVEL: 'INDISPONÍVEL', EM_VERIFICACAO: 'EM VERIFICAÇÃO',
  });
  const COR = Object.freeze({
    OPERACIONAL: 'tg', ATENCAO: 'am', ATRASADO: 'am', DIVERGENTE: 'tr', INDISPONIVEL: 'tr', EM_VERIFICACAO: 'am',
  });
  // Ordem de gravidade (maior = pior), para resumir um conjunto.
  const PESO = Object.freeze({ OPERACIONAL: 0, ATRASADO: 1, ATENCAO: 2, EM_VERIFICACAO: 3, DIVERGENTE: 4, INDISPONIVEL: 5 });

  /* ---------------- Registro único de fontes ---------------- */
  // ttl: idade máxima (ms) com mercado aberto para o dado ser considerado em dia.
  const MIN = 60000, H = 3600000, D = 86400000;
  const FONTES = Object.freeze({
    profit:      { nome: 'Profit (ponte local)', tipo: 'cotacao', mercados: ['BR'], prioridade: 1, ttl: 3 * MIN, entraPor: 'ponte no computador', tempoReal: true },
    tradingview: { nome: 'TradingView', tipo: 'cotacao', mercados: ['BR', 'US', 'CRYPTO'], prioridade: 2, ttl: 20 * MIN, entraPor: 'Cloudflare', atrasoMin: 15 },
    yahoo:       { nome: 'Yahoo Finance', tipo: 'cotacao', mercados: ['BR', 'US'], prioridade: 3, ttl: 20 * MIN, entraPor: 'Cloudflare', atrasoMin: 15 },
    brapi:       { nome: 'brapi', tipo: 'cotacao', mercados: ['BR'], prioridade: 4, ttl: 30 * MIN, entraPor: 'Cloudflare' },
    finnhub:     { nome: 'Finnhub', tipo: 'cotacao', mercados: ['US'], prioridade: 2, ttl: 2 * MIN, entraPor: 'Cloudflare', tempoReal: true },
    binance:     { nome: 'Binance', tipo: 'cotacao', mercados: ['CRYPTO'], prioridade: 1, ttl: MIN, entraPor: 'conexão direta', tempoReal: true },
    twelve:      { nome: 'Twelve Data', tipo: 'cotacao', mercados: ['US', 'FX'], prioridade: 5, ttl: 30 * MIN, entraPor: 'Cloudflare' },
    cloudflare:  { nome: 'Cloudflare (cotações)', tipo: 'cotacao', mercados: ['BR', 'US', 'CRYPTO'], prioridade: 3, ttl: 15 * MIN, entraPor: 'Cloudflare' },
    candles:     { nome: 'Candles (gráficos)', tipo: 'historico', mercados: ['BR', 'US'], prioridade: 3, ttl: 15 * MIN, entraPor: 'Cloudflare' },
    bcb:         { nome: 'Banco Central (SGS/Focus)', tipo: 'macro', mercados: ['BR'], prioridade: 1, ttl: 2 * D, entraPor: 'Cloudflare' },
    cvm:         { nome: 'CVM (balanços)', tipo: 'fundamento', mercados: ['BR'], prioridade: 1, ttl: 120 * D, entraPor: 'Cloudflare' },
    sec:         { nome: 'SEC (balanços EUA)', tipo: 'fundamento', mercados: ['US'], prioridade: 1, ttl: 120 * D, entraPor: 'Cloudflare' },
    screeners:   { nome: 'Screeners (indicadores)', tipo: 'fundamento', mercados: ['BR', 'US'], prioridade: 2, ttl: 7 * D, entraPor: 'Cloudflare' },
    noticias:    { nome: 'Notícias', tipo: 'noticia', mercados: ['BR', 'US'], prioridade: 1, ttl: 2 * H, entraPor: 'Cloudflare' },
  });
  // Feed-contract (v787) usa 'profit-local'; o DATA CENTER grava 'srv:<função>'. Tudo cai no mesmo registro.
  const APELIDO = {
    'profit-local': 'profit', 'profit local': 'profit', pf: 'profit', tv: 'tradingview', 'trading view': 'tradingview',
    'yahoo finance': 'yahoo', 'twelve data': 'twelve', twelvedata: 'twelve', bacen: 'bcb', 'banco central': 'bcb',
    sgs: 'bcb', focus: 'bcb', 'srv:precos': 'cloudflare', 'srv:cotacoes': 'cloudflare', 'srv:macro': 'bcb', 'srv:juros': 'bcb',
    'srv:noticias': 'noticias', 'srv:candles': 'candles', 'srv:screeners': 'screeners', 'srv:balancos': 'cvm',
  };
  function idFonte(x) {
    const s = String(x || '').trim().toLowerCase();
    if (!s) return '';
    if (FONTES[s]) return s;
    if (APELIDO[s]) return APELIDO[s];
    const t = s.replace(/^srv:/, '');
    if (FONTES[t]) return t;
    return s.slice(0, 40);
  }
  function fonte(x) { const id = idFonte(x); return FONTES[id] ? { id, ...FONTES[id] } : null; }
  /** Fontes de um tipo/mercado, em ordem de prioridade (Profit primeiro no Brasil). */
  function fontesPor(tipo, mercado) {
    return Object.entries(FONTES)
      .filter(([, f]) => (!tipo || f.tipo === tipo) && (!mercado || f.mercados.includes(mercado)))
      .sort((a, b) => a[1].prioridade - b[1].prioridade)
      .map(([id]) => id);
  }

  /* ---------------- Tradutor de vocabulários ---------------- */
  const MAPA = [
    [/^(operacional|ok|vivo|ao vivo|em tempo real|tempo real|verificado|corroborado|online|ativo|ativa|valid[ao])$/, 'OPERACIONAL'],
    [/^(fechado)$/, 'OPERACIONAL'],
    [/^(atrasado|atraso|indicativo|antigo|stale|sem horário|delayed)$/, 'ATRASADO'],
    [/^(divergente|diverg[eê]ncia|divergencia_fontes|contraditorio|fora do consenso|fora)$/, 'DIVERGENTE'],
    [/^(indispon[ií]vel|missing|error|erro|falha|offline|sem dados|parado|bloqueado|instrumento_incompativel|horario_incompativel)$/, 'INDISPONIVEL'],
    [/^(em verifica[cç][aã]o|pending|verificando|hipotese|outlier)$/, 'EM_VERIFICACAO'],
    [/^(aten[cç][aã]o|insufficient_data|fonte_unica|parcial|lento|instavel|instável)$/, 'ATENCAO'],
  ];
  /** Converte qualquer rótulo antigo para um dos seis estados. Desconhecido vira EM_VERIFICACAO. */
  function normalizar(rotulo) {
    if (rotulo && typeof rotulo === 'object') rotulo = rotulo.estado || rotulo.status || rotulo.nivel || rotulo.rotulo || rotulo.quality || '';
    const s = String(rotulo || '').trim().toLowerCase();
    if (!s) return ESTADOS.EM_VERIFICACAO;
    const up = s.toUpperCase();
    if (ESTADOS[up]) return up;
    for (const [re, est] of MAPA) if (re.test(s)) return est;
    return ESTADOS.EM_VERIFICACAO;
  }
  const pior = (lista) => (lista || []).reduce((a, b) => (PESO[b] > PESO[a] ? b : a), ESTADOS.OPERACIONAL);

  /* ---------------- Validações ---------------- */
  const num = (x) => { if (x == null || typeof x === 'boolean') return null; const n = typeof x === 'string' && x.trim() === '' ? NaN : Number(x); return Number.isFinite(n) ? n : null; };
  const ts = (x) => {
    if (x == null || x === '') return null;
    if (typeof x === 'number') return x < 1e11 ? x * 1000 : x;
    const t = Date.parse(x);
    return Number.isFinite(t) ? t : null;
  };
  const r2 = (x) => Math.round(x * 100) / 100;

  /**
   * Avalia uma cotação, opcionalmente contra leituras de outras fontes.
   * q = {px, d1?, at?, fonte?, cripto?, mercadoAberto?}; outras = [{px, fonte, at?}].
   * Tolerância igual à do DATA CENTER: 0,4% (1,5% quando alguma fonte é atrasada).
   */
  function avaliarCotacao(q, outras = [], agora = Date.now()) {
    const motivos = [];
    const px = num(q?.px ?? q?.preco ?? q?.price);
    if (!(px > 0)) return { estado: ESTADOS.INDISPONIVEL, motivos: ['Sem preço válido'], px: null };
    const f = fonte(q?.fonte);
    const t = ts(q?.at ?? q?.horarioPreco ?? q?.timestamp);
    if (t != null && t > agora + 5 * MIN) return { estado: ESTADOS.INDISPONIVEL, motivos: ['Horário da cotação no futuro'], px };
    let estado = ESTADOS.OPERACIONAL;
    const d1 = num(q?.d1 ?? q?.change_pct);
    if (d1 != null && Math.abs(d1) >= 15 && !q?.cripto) { estado = ESTADOS.EM_VERIFICACAO; motivos.push('Variação de ' + r2(d1) + '% no dia: conferir antes de usar'); }
    const aberto = q?.mercadoAberto !== false;
    if (t == null) { estado = pior([estado, ESTADOS.ATRASADO]); motivos.push('Fonte sem horário'); }
    else if (aberto && f && agora - t > f.ttl) { estado = pior([estado, ESTADOS.ATRASADO]); motivos.push('Dado de ' + Math.round((agora - t) / MIN) + ' min'); }
    let difMax = null;
    const validas = (outras || []).map((o) => ({ px: num(o?.px ?? o?.preco), f: fonte(o?.fonte), nome: o?.fonte })).filter((o) => o.px > 0);
    if (validas.length) {
      const atrasada = (f && f.atrasoMin) || validas.some((o) => o.f && o.f.atrasoMin);
      const tol = atrasada ? 1.5 : 0.4;
      for (const o of validas) {
        const d = Math.abs(o.px / px - 1) * 100;
        if (difMax == null || d > difMax) difMax = d;
      }
      if (difMax > tol) { estado = pior([estado, ESTADOS.DIVERGENTE]); motivos.push('Diferença de ' + r2(difMax) + '% entre fontes (tolerância ' + tol + '%)'); }
    }
    return { estado, motivos, px, difMax: difMax == null ? null : r2(difMax), fonte: f?.id || idFonte(q?.fonte) || null };
  }

  // Faixas plausíveis (fora delas = EM_VERIFICACAO) e periodicidade (para atraso).
  const MACRO = Object.freeze({
    selic:   { nome: 'Selic', min: 0, max: 40, per: 50 * D },
    cdi:     { nome: 'CDI', min: 0, max: 40, per: 4 * D },
    di:      { nome: 'DI futuro', min: 0, max: 40, per: 4 * D },
    ipca:    { nome: 'IPCA (mês)', min: -3, max: 5, per: 40 * D },
    ipca12m: { nome: 'IPCA 12 meses', min: -5, max: 30, per: 40 * D },
    igpm:    { nome: 'IGP-M (mês)', min: -5, max: 8, per: 40 * D },
    usdbrl:  { nome: 'Dólar', min: 2, max: 15, per: 4 * D },
    eurbrl:  { nome: 'Euro', min: 2, max: 16, per: 4 * D },
    pib:     { nome: 'PIB (tri)', min: -15, max: 15, per: 100 * D },
    desemprego: { nome: 'Desemprego', min: 2, max: 25, per: 40 * D },
    fedfunds: { nome: 'Fed Funds', min: 0, max: 20, per: 50 * D },
    treasury10: { nome: 'Treasury 10 anos', min: 0, max: 15, per: 4 * D },
    cpi:     { nome: 'CPI EUA (12m)', min: -5, max: 20, per: 40 * D },
    payroll: { nome: 'Payroll (mil vagas)', min: -25000, max: 10000, per: 40 * D },
  });
  function avaliarMacro(id, valor, data, agora = Date.now()) {
    const k = String(id || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const def = MACRO[k];
    const v = num(valor);
    if (v == null) return { estado: ESTADOS.INDISPONIVEL, motivos: ['Sem valor'], id: k };
    if (!def) return { estado: ESTADOS.EM_VERIFICACAO, motivos: ['Indicador sem faixa cadastrada'], id: k, valor: v };
    const motivos = [];
    let estado = ESTADOS.OPERACIONAL;
    if (v < def.min || v > def.max) { estado = ESTADOS.EM_VERIFICACAO; motivos.push(def.nome + ' = ' + v + ' fora da faixa plausível (' + def.min + ' a ' + def.max + ')'); }
    const t = ts(data);
    if (t == null) { estado = pior([estado, ESTADOS.ATENCAO]); motivos.push('Sem data de referência'); }
    else if (agora - t > def.per * 1.5) { estado = pior([estado, ESTADOS.ATRASADO]); motivos.push('Última leitura de ' + new Date(t).toISOString().slice(0, 10)); }
    return { estado, motivos, id: k, valor: v };
  }

  /** Fundamentos: compara o mesmo indicador em várias fontes. leituras=[{fonte, valor, periodo?}]. */
  function avaliarFundamento(indicador, leituras = [], tolPct = 5) {
    const v = (leituras || []).map((l) => ({ ...l, v: num(l?.valor) })).filter((l) => l.v != null);
    if (!v.length) return { estado: ESTADOS.INDISPONIVEL, motivos: ['Sem leitura'], indicador };
    const periodos = new Set(v.map((l) => l.periodo).filter(Boolean));
    if (periodos.size > 1) return { estado: ESTADOS.ATENCAO, motivos: ['Fontes com períodos diferentes: ' + [...periodos].join(', ')], indicador };
    if (v.length === 1) return { estado: ESTADOS.ATENCAO, motivos: ['Fonte única'], indicador, valor: v[0].v };
    const ord = v.map((l) => l.v).sort((a, b) => a - b);
    const med = ord[Math.floor(ord.length / 2)];
    const base = Math.max(Math.abs(med), 1e-9);
    const dif = Math.max(...v.map((l) => Math.abs(l.v - med) / base * 100));
    if (dif > tolPct) {
      const fora = v.filter((l) => Math.abs(l.v - med) / base * 100 > tolPct).map((l) => l.fonte).filter(Boolean);
      return { estado: ESTADOS.DIVERGENTE, motivos: ['Diferença de ' + r2(dif) + '% entre fontes' + (fora.length ? ' (' + fora.join(', ') + ')' : '')], indicador, valor: med };
    }
    return { estado: ESTADOS.OPERACIONAL, motivos: [], indicador, valor: med };
  }

  /** Saúde de uma fonte a partir das estatísticas que o DATA CENTER já guarda ({n, falhas, ts, ok, ms}). */
  function avaliarFonte(id, st, agora = Date.now(), mercadoAberto = true) {
    const f = fonte(id);
    if (!st || !st.n) return { estado: ESTADOS.INDISPONIVEL, motivos: ['Sem chamadas registradas'], fonte: f?.id || idFonte(id) };
    const motivos = [];
    let estado = ESTADOS.OPERACIONAL;
    const taxa = st.falhas / st.n;
    if (st.ok === false && taxa >= 0.5) { estado = ESTADOS.INDISPONIVEL; motivos.push('Última chamada falhou' + (st.err ? ': ' + String(st.err).slice(0, 80) : '')); }
    else if (taxa > 0.2) { estado = ESTADOS.ATENCAO; motivos.push(Math.round(taxa * 100) + '% das chamadas falharam'); }
    if (mercadoAberto && f && st.ts && agora - st.ts > f.ttl * 2) { estado = pior([estado, ESTADOS.ATRASADO]); motivos.push('Sem resposta nova há ' + Math.round((agora - st.ts) / MIN) + ' min'); }
    const media = st.n ? Math.round((st.tot || 0) / st.n) : null;
    if (media != null && media > 8000) { estado = pior([estado, ESTADOS.ATENCAO]); motivos.push('Resposta lenta (' + (media / 1000).toFixed(1) + ' s)'); }
    return { estado, motivos, fonte: f?.id || idFonte(id), latenciaMedia: media, taxaFalha: r2(taxa * 100) };
  }

  /* ---------------- Portão único para a IA e para os produtos ---------------- */
  const BLOQUEIA = new Set([ESTADOS.DIVERGENTE, ESTADOS.INDISPONIVEL, ESTADOS.EM_VERIFICACAO]);
  /** true se o dado pode ser usado em texto. Atrasado só com horário. */
  function podeUsar(item) {
    const e = normalizar(item?.estado ?? item);
    if (BLOQUEIA.has(e)) return false;
    if (e === ESTADOS.ATRASADO) return !!(item && (item.at || item.horario || item.horarioPreco || item.dadoEm));
    return true;
  }
  /** Separa itens utilizáveis dos bloqueados, com o motivo de cada bloqueio. Não altera os itens. */
  function filtrarParaIA(itens) {
    const usar = [], bloqueados = [];
    for (const it of Array.isArray(itens) ? itens : []) {
      if (podeUsar(it)) usar.push(it);
      else bloqueados.push({ item: it, estado: normalizar(it?.estado ?? it), motivo: (it?.motivos || [])[0] || 'Dado sem confiança suficiente' });
    }
    for (const b of bloqueados) registrarBloqueio(b);
    return { usar, bloqueados };
  }

  /* ---------------- Histórico local (IndexedDB, 90 dias) ---------------- */
  const DB = 'diario-qualidade-v1490', STORE = 'dias', DIAS = 90, FLUSH = 60000;
  const mem = new Map(); // 'AAAA-MM-DD|fonte' → agregado
  let sujo = false, ultimoFlush = 0, agendado = null, carregado = null;
  const dia = (t = Date.now()) => new Date(t - 3 * H).toISOString().slice(0, 10); // dia de Brasília
  const vazio = (d, f) => ({ dia: d, fonte: f, n: 0, falhas: 0, ms: 0, msN: 0, div: 0, atr: 0, bloq: 0, estados: {} });
  function agregado(f, t) {
    const d = dia(t), k = d + '|' + f;
    let a = mem.get(k);
    if (!a) { a = vazio(d, f); mem.set(k, a); }
    return a;
  }
  /** Registra uma chamada ou leitura. Barato: só memória; grava no aparelho no máximo a cada 60 s. */
  function registrar(f, info = {}, agora = Date.now()) {
    const id = idFonte(f);
    if (!id) return;
    const a = agregado(id, agora);
    if (info.ok !== undefined) { a.n++; if (!info.ok) a.falhas++; }
    const ms = num(info.ms);
    if (ms != null && ms >= 0 && ms < 120000) { a.ms += ms; a.msN++; }
    if (info.estado) {
      const e = normalizar(info.estado);
      a.estados[e] = (a.estados[e] || 0) + 1;
      if (e === ESTADOS.DIVERGENTE) a.div++;
      if (e === ESTADOS.ATRASADO) a.atr++;
    }
    sujo = true;
    agendar(agora);
  }
  function registrarBloqueio(b) {
    const f = idFonte(b?.item?.fonte) || 'ia';
    agregado(f).bloq++;
    sujo = true;
    agendar();
  }
  function agendar(agora = Date.now()) {
    if (agendado || !w || typeof w.setTimeout !== 'function' || !w.indexedDB) return;
    const espera = Math.max(1000, FLUSH - (agora - ultimoFlush));
    agendado = w.setTimeout(() => { agendado = null; gravar(); }, espera);
  }
  function abrir() {
    return new Promise((ok, erro) => {
      try {
        const r = w.indexedDB.open(DB, 1);
        r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE); };
        r.onsuccess = () => ok(r.result);
        r.onerror = () => erro(r.error);
      } catch (e) { erro(e); }
    });
  }
  const somar = (a, b) => {
    const o = { ...a };
    for (const k of ['n', 'falhas', 'ms', 'msN', 'div', 'atr', 'bloq']) o[k] = (a[k] || 0) + (b[k] || 0);
    o.estados = { ...(a.estados || {}) };
    for (const [k, v] of Object.entries(b.estados || {})) o.estados[k] = (o.estados[k] || 0) + v;
    return o;
  };
  /** Grava os agregados pendentes somando aos já salvos e apaga o que passou de 90 dias. */
  async function gravar() {
    if (!sujo || !w?.indexedDB) return false;
    const lote = [...mem.values()];
    mem.clear(); sujo = false; ultimoFlush = Date.now();
    try {
      const db = await abrir();
      await new Promise((ok, erro) => {
        const tx = db.transaction(STORE, 'readwrite'), st = tx.objectStore(STORE);
        for (const a of lote) {
          const k = a.dia + '|' + a.fonte;
          const g = st.get(k);
          g.onsuccess = () => st.put(g.result ? somar(g.result, a) : a, k);
        }
        const limite = dia(Date.now() - DIAS * D);
        const c = st.openCursor();
        c.onsuccess = () => { const cur = c.result; if (!cur) return; if (String(cur.key).slice(0, 10) < limite) cur.delete(); cur.continue(); };
        tx.oncomplete = () => ok();
        tx.onerror = () => erro(tx.error);
      });
      db.close();
      carregado = null;
      return true;
    } catch {
      for (const a of lote) { const k = a.dia + '|' + a.fonte; mem.set(k, mem.has(k) ? somar(mem.get(k), a) : a); }
      sujo = true;
      return false;
    }
  }
  async function lerTudo() {
    if (carregado) return carregado;
    if (!w?.indexedDB) return (carregado = []);
    try {
      const db = await abrir();
      const out = await new Promise((ok) => {
        const tx = db.transaction(STORE, 'readonly'), r = tx.objectStore(STORE).getAll();
        r.onsuccess = () => ok(r.result || []);
        r.onerror = () => ok([]);
      });
      db.close();
      return (carregado = out);
    } catch { return (carregado = []); }
  }
  /** Métricas por fonte nos últimos `dias` dias (inclui o que ainda está só na memória). */
  async function metricas(dias = 7, agora = Date.now()) {
    const desde = dia(agora - (dias - 1) * D);
    const linhas = [...(await lerTudo()), ...mem.values()].filter((a) => a.dia >= desde);
    const porFonte = {};
    for (const a of linhas) porFonte[a.fonte] = porFonte[a.fonte] ? somar(porFonte[a.fonte], a) : { ...a };
    const out = {};
    for (const [f, a] of Object.entries(porFonte)) {
      out[f] = {
        fonte: f,
        nome: FONTES[f]?.nome || f,
        chamadas: a.n,
        disponibilidade: a.n ? r2((1 - a.falhas / a.n) * 100) : null,
        latenciaMedia: a.msN ? Math.round(a.ms / a.msN) : null,
        divergencias: a.div,
        atrasos: a.atr,
        bloqueios: a.bloq,
        dias: new Set(linhas.filter((l) => l.fonte === f).map((l) => l.dia)).size,
      };
    }
    return out;
  }

  /* ---------------- Painel ---------------- */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const selo = (e) => '<b class="' + COR[e] + '">' + ROTULO[e] + '</b>';
  /**
   * HTML do painel de qualidade. estadoAtual = { fonte: {n, falhas, ts, ok, ms, tot, err} } (o que o DATA CENTER
   * já guarda); hist = resultado de metricas(). mobile=true desenha cartões em vez de tabela.
   */
  function painelHtml(estadoAtual = {}, hist = {}, opts = {}) {
    const agora = opts.agora || Date.now();
    const aberto = opts.mercadoAberto !== false;
    const atual = {};
    for (const [k, st] of Object.entries(estadoAtual || {})) {
      const id = idFonte(k);
      atual[id] = atual[id] ? { ...atual[id], n: atual[id].n + st.n, falhas: atual[id].falhas + st.falhas, ts: Math.max(atual[id].ts || 0, st.ts || 0), tot: (atual[id].tot || 0) + (st.tot || 0), ok: st.ok, err: st.err } : { ...st };
    }
    const ids = [...new Set([...Object.keys(atual), ...Object.keys(hist || {})])]
      .sort((a, b) => (FONTES[a]?.prioridade ?? 9) - (FONTES[b]?.prioridade ?? 9) || a.localeCompare(b));
    const linhas = ids.map((id) => {
      const av = atual[id] ? avaliarFonte(id, atual[id], agora, aberto) : { estado: ESTADOS.EM_VERIFICACAO, motivos: ['Sem chamada nesta sessão'] };
      const h = hist[id] || {};
      return { id, nome: FONTES[id]?.nome || id, av, h };
    });
    const cont = {};
    for (const l of linhas) cont[l.av.estado] = (cont[l.av.estado] || 0) + 1;
    let html = '<div class="trnote">Estado de cada fonte agora e nos últimos ' + (opts.dias || 7) + ' dias, gravado só neste aparelho. Dado divergente, indisponível ou em verificação não vai para a IA nem para os textos; atrasado só vai com o horário.</div>';
    html += '<div class="trkv">' + Object.keys(ESTADOS).map((e) => '<span>' + ROTULO[e] + ' <b class="' + (cont[e] ? COR[e] : '') + '">' + (cont[e] || 0) + '</b></span>').join('') + '</div>';
    if (!linhas.length) return html + '<div class="trnote">Nenhuma fonte consultada ainda nesta sessão.</div>';
    const pct = (x) => (x == null ? '—' : String(x).replace('.', ',') + '%');
    const ms = (x) => (x == null ? '—' : x < 1000 ? x + ' ms' : (x / 1000).toFixed(1).replace('.', ',') + ' s');
    if (opts.mobile) {
      return html + '<div class="g9cards">' + linhas.map((l) => '<div class="g9card"><div class="g9c1"><b>' + esc(l.nome) + '</b><span>' + selo(l.av.estado) + '</span></div><div class="g9c3">' + esc(l.av.motivos[0] || 'Sem problema') + '</div><div class="g9c2">disponível ' + pct(l.h.disponibilidade) + ' · resposta ' + ms(l.h.latenciaMedia) + ' · divergências ' + (l.h.divergencias || 0) + ' · atrasos ' + (l.h.atrasos || 0) + ' · bloqueios ' + (l.h.bloqueios || 0) + '</div></div>').join('') + '</div>';
    }
    return html + '<div class="trtab"><table class="trt"><thead><tr><th>Fonte</th><th>Agora</th><th>Motivo</th><th>Disponível</th><th>Resposta</th><th>Divergências</th><th>Atrasos</th><th>Bloqueios</th></tr></thead><tbody>' +
      linhas.map((l) => '<tr><td><b>' + esc(l.nome) + '</b></td><td>' + selo(l.av.estado) + '</td><td class="mut" style="white-space:normal">' + esc(l.av.motivos[0] || 'Sem problema') + '</td><td class="num">' + pct(l.h.disponibilidade) + '</td><td class="num">' + ms(l.h.latenciaMedia) + '</td><td class="num">' + (l.h.divergencias || 0) + '</td><td class="num">' + (l.h.atrasos || 0) + '</td><td class="num">' + (l.h.bloqueios || 0) + '</td></tr>').join('') +
      '</tbody></table></div>';
  }

  if (w && typeof w.addEventListener === 'function') {
    // Grava o que estiver pendente quando o app vai para segundo plano (sem timer novo).
    try { w.addEventListener('pagehide', () => { gravar(); }); } catch {}
  }

  return Object.freeze({
    versao: VERSAO, ESTADOS, ROTULO, FONTES, MACRO,
    idFonte, fonte, fontesPor, normalizar, pior,
    avaliarCotacao, avaliarMacro, avaliarFundamento, avaliarFonte,
    podeUsar, filtrarParaIA,
    registrar, gravar, metricas, painelHtml,
    _limpar: () => { mem.clear(); sujo = false; carregado = null; if (agendado && w?.clearTimeout) w.clearTimeout(agendado); agendado = null; },
  });
});
