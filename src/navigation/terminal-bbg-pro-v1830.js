/* v1830 — Terminal Bloomberg Pro · Onda 1 (SKEW, CORR, YAS, BQL)
 * - SKEW: Smile/Skew de Volatilidade Implícita e Estrutura a Termo (opções reais B3).
 * - CORR: Matriz de Correlação Dinâmica (30d/90d/252d) com detector de quebra de correlação.
 * - YAS: Renda Fixa institucional (Macaulay/Modified Duration, Convexidade, DV01, choque de juros e spreads reais).
 * - BQL: Screener por fórmula livre com parser recursivo seguro (zero eval/Function) em Ações B3 e FIIs B3.
 * Zero chamadas novas à Cloudflare; zero dados simulados ou inventados. */
(function (root) {
  'use strict';

  const fin = Number.isFinite;

  /* ============================================================================
   * 1. MOTOR MATEMÁTICO — BLACK-SCHOLES & VOLATILIDADE IMPLÍCITA (SKEW / VOLC)
   * ============================================================================ */
  function normCdf(x) {
    const a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741, a4 = -1.453152027, a5 = 1.061405429, p = 0.3275911;
    const sign = x < 0 ? -1 : 1;
    const z = Math.abs(x) / Math.SQRT2;
    const t = 1 / (1 + p * z);
    const y = 1 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-z * z);
    return 0.5 * (1 + sign * y);
  }

  function bsPrice(tipo, S, K, T, r, sigma) {
    if (!(S > 0 && K > 0 && T > 0 && sigma > 0)) {
      return Math.max(0, tipo === 'P' ? K - S : S - K);
    }
    const sqrtT = Math.sqrt(T);
    const d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * sqrtT);
    const d2 = d1 - sigma * sqrtT;
    const disc = Math.exp(-r * T);
    if (tipo === 'P') return K * disc * normCdf(-d2) - S * normCdf(-d1);
    return S * normCdf(d1) - K * disc * normCdf(d2);
  }

  function solveImpliedVol(tipo, preco, S, K, T, r) {
    if (!(preco > 0 && S > 0 && K > 0 && T > 1 / 365)) return null;
    const disc = Math.exp(-r * T);
    const intr = tipo === 'P' ? Math.max(0, K * disc - S) : Math.max(0, S - K * disc);
    if (preco <= intr + 1e-6) return null;
    let lo = 0.03, hi = 2.5;
    const pLo = bsPrice(tipo, S, K, T, r, lo);
    const pHi = bsPrice(tipo, S, K, T, r, hi);
    if (preco < pLo || preco > pHi) return null;
    for (let i = 0; i < 48; i++) {
      const mid = (lo + hi) * 0.5;
      const pm = bsPrice(tipo, S, K, T, r, mid);
      if (Math.abs(pm - preco) < 1e-6) return mid;
      if (pm > preco) hi = mid;
      else lo = mid;
    }
    return (lo + hi) * 0.5;
  }

  function precoOpcao(s) {
    if (!s) return 0;
    if (s.b > 0 && s.a > 0) return (s.b + s.a) * 0.5;
    return s.u > 0 ? s.u : 0;
  }

  function analisarSkew(series, spot, taxaAnual, dataRefIso) {
    if (!Array.isArray(series) || !(spot > 0)) return { vencimentos: [], smile: [], termStructure: [] };
    const r = fin(taxaAnual) ? taxaAnual : 0;
    const refMs = dataRefIso ? Date.parse(String(dataRefIso).slice(0, 10) + 'T12:00:00Z') : Date.now();
    const porVenc = new Map();
    for (const s of series) {
      if (!s?.v || !(s.k > 0) || (s.t !== 'C' && s.t !== 'P')) continue;
      const vencMs = Date.parse(s.v + 'T20:00:00Z');
      const dias = Math.round((vencMs - refMs) / 864e5);
      if (!(dias >= 2 && dias <= 730)) continue;
      const px = precoOpcao(s);
      if (!(px > 0)) continue;
      const iv = solveImpliedVol(s.t, px, spot, s.k, dias / 365, r);
      if (iv == null || !fin(iv)) continue;
      if (!porVenc.has(s.v)) porVenc.set(s.v, { venc: s.v, dias, strikes: new Map() });
      const grp = porVenc.get(s.v);
      const kKey = s.k.toFixed(2);
      if (!grp.strikes.has(kKey)) grp.strikes.set(kKey, { k: s.k, moneyness: s.k / spot, call: null, put: null });
      const row = grp.strikes.get(kKey);
      const item = { c: s.c || '', px, iv: iv * 100, n: Number(s.n || 0) };
      if (s.t === 'C' && (!row.call || item.n >= row.call.n)) row.call = item;
      if (s.t === 'P' && (!row.put || item.n >= row.put.n)) row.put = item;
    }

    const vencimentos = [];
    const termStructure = [];
    for (const grp of [...porVenc.values()].sort((a, b) => a.dias - b.dias)) {
      const linhas = [...grp.strikes.values()]
        .filter((x) => x.moneyness >= 0.72 && x.moneyness <= 1.28 && (x.call || x.put))
        .sort((a, b) => a.k - b.k);
      if (!linhas.length) continue;
      const atmRow = linhas.reduce((best, x) => (!best || Math.abs(x.moneyness - 1) < Math.abs(best.moneyness - 1) ? x : best), null);
      const ivAtmVals = [atmRow?.call?.iv, atmRow?.put?.iv].filter(fin);
      const ivAtm = ivAtmVals.length ? ivAtmVals.reduce((a, b) => a + b, 0) / ivAtmVals.length : null;
      const otmPuts = linhas.filter((x) => x.moneyness >= 0.85 && x.moneyness <= 0.95 && x.put?.iv != null);
      const otmCalls = linhas.filter((x) => x.moneyness >= 1.05 && x.moneyness <= 1.15 && x.call?.iv != null);
      const media = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);
      const ivPutOtm = media(otmPuts.map((x) => x.put.iv));
      const ivCallOtm = media(otmCalls.map((x) => x.call.iv));
      const skewOtm = ivPutOtm != null && ivCallOtm != null ? ivPutOtm - ivCallOtm : null;
      vencimentos.push({
        venc: grp.venc,
        dias: grp.dias,
        ivAtm,
        ivPutOtm,
        ivCallOtm,
        skewOtm,
        linhas
      });
      if (ivAtm != null) termStructure.push({ venc: grp.venc, dias: grp.dias, ivAtm });
    }

    let estrutura = null;
    if (termStructure.length >= 2) {
      const diff = termStructure[termStructure.length - 1].ivAtm - termStructure[0].ivAtm;
      estrutura = {
        front: termStructure[0],
        back: termStructure[termStructure.length - 1],
        diff,
        regime: diff > 1.0 ? 'Contango' : diff < -1.0 ? 'Backwardation' : 'Neutra'
      };
    }

    return { vencimentos, termStructure, estrutura };
  }

  /* ============================================================================
   * 2. MOTOR MATEMÁTICO — CORRELAÇÃO DINÂMICA & QUEBRA DE CORRELAÇÃO (CORR)
   * ============================================================================ */
  function logReturnsByDate(candles, dateKeyFn) {
    const map = new Map();
    if (!Array.isArray(candles) || candles.length < 2) return map;
    let prev = null;
    for (const c of candles) {
      const px = Number(c?.c);
      if (!(px > 0)) continue;
      const dKey = dateKeyFn ? dateKeyFn(c) : String(c.d || c.t || '');
      if (prev != null && prev > 0) map.set(dKey, Math.log(px / prev));
      prev = px;
    }
    return map;
  }

  function pearson(xs, ys) {
    const n = Math.min(xs.length, ys.length);
    if (n < 10) return null;
    let sx = 0, sy = 0;
    for (let i = 0; i < n; i++) { sx += xs[i]; sy += ys[i]; }
    const mx = sx / n, my = sy / n;
    let num = 0, dx2 = 0, dy2 = 0;
    for (let i = 0; i < n; i++) {
      const dx = xs[i] - mx, dy = ys[i] - my;
      num += dx * dy;
      dx2 += dx * dx;
      dy2 += dy * dy;
    }
    const den = Math.sqrt(dx2 * dy2);
    if (!(den > 1e-12)) return null;
    return Math.max(-1, Math.min(1, num / den));
  }

  function pairCorrelation(retA, retB, janela) {
    const datas = [];
    for (const dKey of retA.keys()) {
      if (retB.has(dKey)) datas.push(dKey);
    }
    datas.sort();
    const slice = janela > 0 ? datas.slice(-janela) : datas;
    if (slice.length < Math.min(15, janela || 15)) return { r: null, n: slice.length };
    const xs = slice.map((k) => retA.get(k));
    const ys = slice.map((k) => retB.get(k));
    return { r: pearson(xs, ys), n: slice.length };
  }

  function calcularMatrizCorrelacao(seriesRetornos, janela = 90) {
    const tickers = Object.keys(seriesRetornos || {});
    const matriz = {};
    const quebras = [];
    for (let i = 0; i < tickers.length; i++) {
      const a = tickers[i];
      matriz[a] = {};
      for (let j = 0; j < tickers.length; j++) {
        const b = tickers[j];
        if (i === j) {
          matriz[a][b] = { r: 1, n: seriesRetornos[a]?.size || 0 };
          continue;
        }
        if (j < i) {
          matriz[a][b] = matriz[b][a];
          continue;
        }
        const res = pairCorrelation(seriesRetornos[a], seriesRetornos[b], janela);
        matriz[a][b] = res;
        const r30 = pairCorrelation(seriesRetornos[a], seriesRetornos[b], 30).r;
        const r252 = pairCorrelation(seriesRetornos[a], seriesRetornos[b], 252).r;
        if (r30 != null && r252 != null) {
          const delta = r30 - r252;
          if (Math.abs(delta) >= 0.35) {
            quebras.push({ a, b, r30, r252, delta });
          }
        }
      }
    }
    quebras.sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta));
    return { tickers, janela, matriz, quebras };
  }

  /* ============================================================================
   * 3. MOTOR MATEMÁTICO — RENDA FIXA: DURATION, CONVEXIDADE & DV01 (YAS)
   * ============================================================================ */
  function calcTituloRendaFixa({ pu, taxaAnualPct, anosAteVenc, cupomAnualPct = 0, freqAnual = 2 }) {
    if (!(pu > 0 && anosAteVenc > 0 && fin(taxaAnualPct))) return null;
    const y = taxaAnualPct / 100;
    const f = cupomAnualPct > 0 ? Math.max(1, freqAnual) : 1;
    const nPeriodos = Math.max(1, Math.round(anosAteVenc * f));

    // Fluxos normalizados para bater exatamente com o PU informado
    const fluxos = [];
    const cPer = cupomAnualPct > 0 ? (Math.pow(1 + cupomAnualPct / 100, 1 / f) - 1) : 0;
    for (let k = 1; k <= nPeriodos; k++) {
      const t = k === nPeriodos ? anosAteVenc : (anosAteVenc * k) / nPeriodos;
      const cf = (k === nPeriodos ? 1 : 0) + cPer;
      const pv = cf / Math.pow(1 + y, t);
      fluxos.push({ t, cf, pv });
    }
    const pvTotal = fluxos.reduce((s, x) => s + x.pv, 0);
    if (!(pvTotal > 0)) return null;
    const escala = pu / pvTotal;

    let macSum = 0;
    let convSum = 0;
    for (const fl of fluxos) {
      const pvReal = fl.pv * escala;
      macSum += fl.t * pvReal;
      convSum += fl.t * (fl.t + 1) * pvReal;
    }

    const durMacaulay = macSum / pu;
    const durModificada = durMacaulay / (1 + y);
    const convexidade = convSum / (pu * Math.pow(1 + y, 2));
    const dv01 = pu * durModificada * 0.0001; // R$ por +1 bp (queda no preço)

    const choques = [-200, -100, -50, 50, 100, 200].map((bps) => {
      const dy = bps / 10000;
      const pctAprox = (-durModificada * dy + 0.5 * convexidade * dy * dy) * 100;
      // Preço exato descontando os mesmos fluxos na nova taxa
      const novaTaxa = Math.max(-0.5, y + dy);
      const pvNovo = fluxos.reduce((s, fl) => s + (fl.cf * escala) / Math.pow(1 + novaTaxa, fl.t), 0);
      const pctExato = ((pvNovo / pu) - 1) * 100;
      return { bps, novaTaxaPct: (y + dy) * 100, puNovo: pvNovo, deltaReais: pvNovo - pu, pctExato, pctAprox };
    });

    return { pu, taxaAnualPct, anosAteVenc, cupomAnualPct, durMacaulay, durModificada, convexidade, dv01, choques };
  }

  /* ============================================================================
   * 4. MOTOR SEGURO — PARSER RECURSIVO DE FÓRMULAS BQL (ZERO eval / Function)
   * ============================================================================ */
  const BQL_TOKENS = /\s*(>=|<=|!=|==|&&|\|\||[()<>+\-*/=!]|(?:\d+(?:\.\d+)?)|(?:[A-Za-z_][A-Za-z0-9_]*))/gy;

  function tokenizeBql(expr) {
    const src = String(expr || '').trim();
    if (!src) throw new Error('Digite uma fórmula para filtrar.');
    if (src.length > 400) throw new Error('Fórmula muito longa (máximo 400 caracteres).');
    const tokens = [];
    BQL_TOKENS.lastIndex = 0;
    while (BQL_TOKENS.lastIndex < src.length) {
      const pos = BQL_TOKENS.lastIndex;
      const m = BQL_TOKENS.exec(src);
      if (!m || m.index !== pos) {
        const bad = src.slice(pos, pos + 12);
        throw new Error(`Símbolo não permitido na fórmula próximo de "${bad}".`);
      }
      const raw = m[1];
      if (/^\d/.test(raw)) tokens.push({ type: 'NUM', value: Number(raw) });
      else if (/^(AND|&&)$/i.test(raw)) tokens.push({ type: 'AND' });
      else if (/^(OR|\|\|)$/i.test(raw)) tokens.push({ type: 'OR' });
      else if (/^(NOT|!)$/i.test(raw)) tokens.push({ type: 'NOT' });
      else if (/^[A-Za-z_]/.test(raw)) tokens.push({ type: 'ID', value: raw.toUpperCase() });
      else if (/^(>=|<=|!=|==|=|<|>)$/.test(raw)) tokens.push({ type: 'CMP', value: raw === '==' ? '=' : raw });
      else tokens.push({ type: raw });
    }
    return tokens;
  }

  function parseBql(expr, allowedFields) {
    const tokens = tokenizeBql(expr);
    let idx = 0;
    const peek = () => tokens[idx] || null;
    const consume = () => tokens[idx++];

    function parseOr() {
      let node = parseAnd();
      while (peek()?.type === 'OR') {
        consume();
        node = { op: 'OR', left: node, right: parseAnd() };
      }
      return node;
    }

    function parseAnd() {
      let node = parseNot();
      while (peek()?.type === 'AND') {
        consume();
        node = { op: 'AND', left: node, right: parseNot() };
      }
      return node;
    }

    function parseNot() {
      if (peek()?.type === 'NOT') {
        consume();
        return { op: 'NOT', arg: parseNot() };
      }
      return parseComparison();
    }

    function parseComparison() {
      let left = parseAdditive();
      if (peek()?.type === 'CMP') {
        const cmp = consume().value;
        const right = parseAdditive();
        return { op: 'CMP', cmp, left, right };
      }
      return left;
    }

    function parseAdditive() {
      let node = parseMultiplicative();
      while (peek()?.type === '+' || peek()?.type === '-') {
        const op = consume().type;
        node = { op, left: node, right: parseMultiplicative() };
      }
      return node;
    }

    function parseMultiplicative() {
      let node = parseUnary();
      while (peek()?.type === '*' || peek()?.type === '/') {
        const op = consume().type;
        node = { op, left: node, right: parseUnary() };
      }
      return node;
    }

    function parseUnary() {
      if (peek()?.type === '-') {
        consume();
        return { op: 'NEG', arg: parseUnary() };
      }
      if (peek()?.type === '+') {
        consume();
        return parseUnary();
      }
      return parsePrimary();
    }

    function parsePrimary() {
      const tk = peek();
      if (!tk) throw new Error('Expressão incompleta no final da fórmula.');
      if (tk.type === 'NUM') { consume(); return { op: 'NUM', value: tk.value }; }
      if (tk.type === 'ID') {
        consume();
        if (allowedFields && !allowedFields.has(tk.value)) {
          throw new Error(`Campo desconhecido "${tk.value}". Veja a lista de campos aceitos.`);
        }
        return { op: 'ID', name: tk.value };
      }
      if (tk.type === '(') {
        consume();
        const inner = parseOr();
        if (peek()?.type !== ')') throw new Error('Faltou fechar parêntese ")".');
        consume();
        return inner;
      }
      throw new Error(`Token inesperado "${tk.value || tk.type}" na fórmula.`);
    }

    const ast = parseOr();
    if (idx < tokens.length) {
      throw new Error(`Sobrou texto não esperado próximo de "${tokens[idx].value || tokens[idx].type}".`);
    }
    return ast;
  }

  function evalBqlAst(node, row) {
    switch (node.op) {
      case 'NUM': return node.value;
      case 'ID': {
        const v = row[node.name];
        return fin(v) ? v : null;
      }
      case 'NEG': {
        const v = evalBqlAst(node.arg, row);
        return v == null ? null : -v;
      }
      case '+': case '-': case '*': case '/': {
        const a = evalBqlAst(node.left, row);
        const b = evalBqlAst(node.right, row);
        if (a == null || b == null) return null;
        if (node.op === '+') return a + b;
        if (node.op === '-') return a - b;
        if (node.op === '*') return a * b;
        return Math.abs(b) < 1e-12 ? null : a / b;
      }
      case 'CMP': {
        const a = evalBqlAst(node.left, row);
        const b = evalBqlAst(node.right, row);
        if (a == null || b == null) return false;
        if (node.cmp === '>') return a > b;
        if (node.cmp === '>=') return a >= b;
        if (node.cmp === '<') return a < b;
        if (node.cmp === '<=') return a <= b;
        if (node.cmp === '=') return Math.abs(a - b) < 1e-9;
        if (node.cmp === '!=') return Math.abs(a - b) >= 1e-9;
        return false;
      }
      case 'NOT': return !evalBqlAst(node.arg, row);
      case 'AND': return Boolean(evalBqlAst(node.left, row)) && Boolean(evalBqlAst(node.right, row));
      case 'OR': return Boolean(evalBqlAst(node.left, row)) || Boolean(evalBqlAst(node.right, row));
      default: return false;
    }
  }

  const BQL_CAMPOS_ACOES = new Set([
    'PL', 'PVP', 'EV_EBITDA', 'ROIC', 'ROE', 'DY', 'FCF_YIELD', 'PAYOUT',
    'DIV_EBITDA', 'MARGEM_LIQ', 'MARGEM_BRUTA', 'MARGEM_EBIT', 'LIQUIDEZ',
    'RSI', 'DIST_MM200', 'MOM_12M', 'VOL_12M', 'PRECO', 'VM'
  ]);

  const BQL_CAMPOS_FIIS = new Set([
    'DY', 'PVP', 'FFO', 'CAP_RATE', 'VACANCIA', 'SPREAD_NTNB', 'SCORE', 'LIQUIDEZ', 'PRECO', 'IMOVEIS', 'VM'
  ]);

  function mapAcaoRow(r) {
    const num = (v) => (v != null && fin(+v) ? +v : null);
    return {
      ticker: r.ticker,
      nome: r.empresa || r.ticker,
      setor: r.setor || '—',
      PL: num(r.pl),
      PVP: num(r.pvp),
      EV_EBITDA: num(r.ev_ebitda),
      ROIC: num(r.roic),
      ROE: num(r.roe),
      DY: num(r.dividend_yield),
      FCF_YIELD: num(r.fcf_yield),
      PAYOUT: num(r.payout_implicito),
      DIV_EBITDA: num(r.div_liq_ebitda),
      MARGEM_LIQ: num(r.margem_liquida),
      MARGEM_BRUTA: num(r.margem_bruta),
      MARGEM_EBIT: num(r.margem_operacional),
      LIQUIDEZ: num(r.liquidez_diaria_brl) != null ? num(r.liquidez_diaria_brl) / 1e6 : null, // em R$ milhões
      RSI: num(r.rsi_14),
      DIST_MM200: num(r.dist_mm200_pct),
      MOM_12M: num(r.momentum_12_1),
      VOL_12M: num(r.volatilidade_12m),
      PRECO: num(r.preco_referencia),
      VM: num(r.valor_mercado_brl) != null ? num(r.valor_mercado_brl) / 1e9 : null // em R$ bilhões
    };
  }

  function mapFiiRow(r) {
    const num = (v) => (v != null && fin(+v) ? +v : null);
    return {
      ticker: r.ticker,
      nome: r.segmento || r.tipo || r.ticker,
      setor: r.tipo || 'FII',
      DY: num(r.dy),
      PVP: num(r.p_vp),
      FFO: num(r.ffo_yield),
      CAP_RATE: num(r.cap_rate),
      VACANCIA: num(r.vacancia),
      SPREAD_NTNB: num(r.spread_ntnb),
      SCORE: num(r.score),
      LIQUIDEZ: num(r.liquidez) != null ? num(r.liquidez) / 1e6 : null,
      PRECO: num(r.cotacao),
      IMOVEIS: num(r.qtd_imoveis),
      VM: num(r.valor_mercado) != null ? num(r.valor_mercado) / 1e9 : null
    };
  }

  function filtrarBql(rows, expr, universo = 'acoes') {
    const campos = universo === 'fiis' ? BQL_CAMPOS_FIIS : BQL_CAMPOS_ACOES;
    const ast = parseBql(expr, campos);
    const out = [];
    for (const r of rows || []) {
      if (evalBqlAst(ast, r) === true) out.push(r);
    }
    return out;
  }

  const API_PURA = Object.freeze({
    normCdf,
    bsPrice,
    solveImpliedVol,
    analisarSkew,
    logReturnsByDate,
    pearson,
    calcularMatrizCorrelacao,
    calcTituloRendaFixa,
    tokenizeBql,
    parseBql,
    evalBqlAst,
    mapAcaoRow,
    mapFiiRow,
    filtrarBql,
    BQL_CAMPOS_ACOES,
    BQL_CAMPOS_FIIS
  });

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API_PURA;
  }
  root.DiarioTerminalBbgPro = API_PURA;

  /* ============================================================================
   * 5. CAMADA DE INTERFACE DO TERMINAL PRO (BROWSER ONLY)
   * ============================================================================ */
  const d = root.document;
  const NV = root.DiarioTerminalNovidades;
  if (!d || !NV) return;

  const E = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const N = (v, c = 2) => (v != null && fin(+v) ? (+v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }).replace('-', '−') : '—');
  const S = (v, c = 2, u = '%') => (v != null && fin(+v) ? (v > 0 ? '+' : '') + N(v, c) + u : '—');
  const cl = (v) => (v > 0 ? 'up' : v < 0 ? 'dn' : '');
  const dia = (x) => (x ? String(x).slice(0, 10).split('-').reverse().join('/') : '—');

  const CSS_BBG30 = `
.bbg30-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:end;margin-bottom:12px}
.bbg30-bar label{font-size:12px;color:var(--txt-dim);min-width:0}
.bbg30-bar :is(input,select){display:block;width:100%;min-height:40px;margin-top:4px;padding:0 10px;border:1px solid var(--line-hi);border-radius:4px;background:var(--panel2);color:var(--txt);font-size:14px}
.bbg30-formula{flex:1 1 340px}
.bbg30-formula input{font-family:var(--mono);color:var(--amber)}
.bbg30-err{padding:10px 12px;border:1px solid #ff6b61;border-radius:4px;background:rgba(255,107,97,.12);color:#ff9b93;font-size:13px;margin-bottom:12px}
.bbg30-presets{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}
.bbg30-presets button{min-height:34px;padding:0 10px;border:1px solid var(--line-hi);border-radius:4px;background:var(--panel2);color:var(--txt);font-size:12px;cursor:pointer}
.bbg30-presets button:hover{border-color:var(--amber);color:var(--amber)}
.bbg30-hm td{text-align:center!important;font-weight:700;min-width:58px}
.bbg30-hm th{text-align:center!important}
.bbg30-hm th:first-child,.bbg30-hm td:first-child{text-align:left!important}
.bbg30-tag{display:inline-block;padding:2px 6px;border-radius:3px;font:700 11px var(--mono);background:var(--panel2);border:1px solid var(--line-hi)}
.bbg30-tag.up{border-color:var(--green);color:var(--green)}
.bbg30-tag.dn{border-color:#ff6b61;color:#ff6b61}
.bbg30-tag.am{border-color:var(--amber);color:var(--amber)}
.bbg30-campos{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}
.bbg30-campos code{padding:2px 6px;border-radius:3px;background:var(--panel2);border:1px solid var(--line);font:11.5px var(--mono);color:var(--txt-dim);cursor:pointer}
.bbg30-campos code:hover{border-color:var(--amber);color:var(--amber)}
`;

  function ensureCss() {
    if (!d.getElementById('bbg30-css')) {
      const s = d.createElement('style');
      s.id = 'bbg30-css';
      s.textContent = CSS_BBG30;
      d.head.appendChild(s);
    }
  }

  function tela(tit, sub, corpo) {
    ensureCss();
    return NV.casca(tit, sub, '<div class="t30">' + corpo + '</div>');
  }

  const sec = (t, h) => `<section class="t30-s">${t ? `<h3>${t}</h3>` : ''}${h}</section>`;
  const dois = (a, b) => `<div class="t30-2">${a}${b}</div>`;
  const nota = (t) => `<p class="t30-n">${t}</p>`;
  const vazio = (t = 'Carregando…') => sec('', `<p class="t30-v" role="status">${t}</p>`);
  const kpis = (l) => `<div class="t30-k">${l.filter(Boolean).map(([t, v, s, c]) => `<div><small>${t}</small><b class="${c || ''}">${v}</b>${s ? `<small>${s}</small>` : ''}</div>`).join('')}</div>`;
  const tkBtn = (tk, fn = 'FICHA') => `<button type="button" data-x-fn="${fn}" data-x-tk="${E(tk)}">${E(tk)}</button>`;

  function tabela(nome, cab, lin, cls = '') {
    return `<div class="nv30-tb t30-t ${cls}" tabindex="0" role="region" aria-label="${E(nome)}"><table data-tab-off><thead><tr>${cab.map((c, i) => `<th scope="col" class="${i === 0 || c[1] ? 'e' : ''}">${c[0]}</th>`).join('')}</tr></thead><tbody>${lin.map((r) => {
      const l = Array.isArray(r) ? r : r.l;
      return `<tr class="${r.on ? 'on' : ''}">${l.map((x, i) => `<td class="${(i === 0 || cab[i]?.[1] ? 'e ' : '') + (x?.c || '')}"${x?.st ? ` style="${x.st}"` : ''}>${x?.h ?? x ?? '—'}</td>`).join('')}</tr>`;
    }).join('')}</tbody></table></div>`;
  }

  function svgLineChart(series, { xLabels = [], fmt = (v) => N(v, 1), alt = 220, marcaX = null, meio = false } = {}) {
    const W = root.innerWidth <= 860 ? 380 : meio ? 680 : 1260;
    const CORES = ['#ffa028', '#5aa2ff', '#00e676', '#ff6b61'];
    const list = series.map((s, i) => ({ ...s, c: s.c || CORES[i % CORES.length] }));
    const ys = list.flatMap((s) => s.pts.map((p) => p[1])).filter(fin);
    if (ys.length < 2) return '<p class="t30-n">Sem pontos suficientes para o gráfico.</p>';
    let a = Math.min(...ys), b = Math.max(...ys);
    if (a === b) { a -= 1; b += 1; }
    const pad = (b - a) * 0.08;
    a -= pad; b += pad;
    const ticks = [a, a + (b - a) * 0.33, a + (b - a) * 0.66, b];
    const mg = Math.max(...ticks.map((v) => fmt(v).length)) * 7 + 14;
    const X = (u) => mg + u * (W - mg - 12);
    const Y = (v) => 12 + (1 - (v - a) / (b - a)) * (alt - 38);
    const pathOf = (pts) => pts.filter((p) => fin(p[0]) && fin(p[1])).map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('');
    return `<div class="t30-g">${list.length > 1 ? `<div class="t30-l">${list.map((s) => `<span><i style="background:${s.c}"></i>${E(s.n)}</span>`).join('')}</div>` : ''}<svg viewBox="0 0 ${W} ${alt}" role="img" aria-label="${E(list.map((s) => s.n).join(' e '))}">${ticks.map((v) => `<path d="M${mg} ${Y(v).toFixed(1)}H${W - 12}" stroke="#1f2633"/><text x="${mg - 6}" y="${(Y(v) + 4).toFixed(1)}" font-size="11" text-anchor="end">${E(fmt(v))}</text>`).join('')}${marcaX != null ? `<path d="M${X(marcaX).toFixed(1)} 12V${alt - 26}" stroke="#94a3b8" stroke-dasharray="4 3"/>` : ''}${list.map((s) => `<path d="${pathOf(s.pts)}" fill="none" stroke="${s.c}" stroke-width="2" stroke-linejoin="round"/>${s.pts.filter((p) => fin(p[0]) && fin(p[1])).map((p) => `<circle cx="${X(p[0]).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="2.6" fill="${s.c}"/>`).join('')}`).join('')}${xLabels.map(([u, lbl]) => `<text x="${X(u).toFixed(1)}" y="${alt - 6}" font-size="11" text-anchor="${u < 0.05 ? 'start' : u > 0.95 ? 'end' : 'middle'}">${E(lbl)}</text>`).join('')}</svg></div>`;
  }

  const CACHE = {};
  async function pubJson(api, file) {
    if (!CACHE[file]) CACHE[file] = await api.fetchPublicJson(file);
    return CACHE[file];
  }

  const fns = [];

  /* ============================================================================
   * TELA 1: SKEW (VOLC / IVSKEW / SMILE)
   * ============================================================================ */
  const ST_SKEW = { tk: '', venc: '' };
  fns.push({
    fn: 'SKEW',
    tk: true,
    aliases: ['VOLC', 'IVSKEW', 'SMILE', 'VOLSURF'],
    titulo: 'Smile/Skew de Volatilidade Implícita e Estrutura a Termo (Opções B3)',
    load: async (api) => {
      const t = api.normTicker(api.state.tk || 'PETR4');
      await Promise.all([
        api.ensureOpcoesB3(t),
        api.isBRTicker(t) ? api.ensureB3Quotes([t]) : Promise.resolve(),
        api.ensureJuros(),
        pubJson(api, 'macro-fiscal.json').catch(() => null)
      ]);
    },
    render(api) {
      const t = api.normTicker(api.state.tk || 'PETR4');
      const g = api.state.cache.opcB3?.[t];
      const tit = 'SKEW · ' + t;
      if (!g?.series?.length) {
        return tela(tit, 'Volatilidade Implícita (B3)', vazio('Sem grade de opções da B3 para ' + E(t) + '. Tente PETR4 SKEW, VALE3 SKEW, ITUB4 SKEW ou BOVA11 SKEW.'));
      }
      const spot = api.b3Quote(t)?.px || g.spot;
      const selicVal = api.num(root.DiarioDados?.macro?.selic?.()?.v)
        ?? api.num(api.state.cache.juros?.selic?.v)
        ?? api.num(CACHE['macro-fiscal.json']?.brasil?.selic_meta?.valor);
      const res = analisarSkew(g.series, spot, (selicVal ?? 0) / 100, g.data);
      if (!res.vencimentos.length) {
        return tela(tit, 'Volatilidade Implícita (B3)', vazio('Não há contratos com liquidez e preço válidos para calcular IV implícita em ' + E(t) + '.'));
      }
      if (ST_SKEW.tk !== t || !res.vencimentos.some((v) => v.venc === ST_SKEW.venc)) {
        ST_SKEW.tk = t;
        const ideal = res.vencimentos.find((v) => v.dias >= 12) || res.vencimentos[0];
        ST_SKEW.venc = ideal.venc;
      }
      const atual = res.vencimentos.find((v) => v.venc === ST_SKEW.venc) || res.vencimentos[0];
      const ks = atual.linhas.map((l) => l.k);
      const kMin = Math.min(...ks), kMax = Math.max(...ks), span = Math.max(0.01, kMax - kMin);
      const posK = (k) => (k - kMin) / span;
      const ptsCall = atual.linhas.filter((l) => l.call?.iv != null).map((l) => [posK(l.k), l.call.iv]);
      const ptsPut = atual.linhas.filter((l) => l.put?.iv != null).map((l) => [posK(l.k), l.put.iv]);
      const spotU = spot >= kMin && spot <= kMax ? posK(spot) : null;

      const ts = res.termStructure;
      const dMin = ts.length ? ts[0].dias : 0;
      const dMax = ts.length ? ts[ts.length - 1].dias : 1;
      const dSpan = Math.max(1, dMax - dMin);
      const ptsTerm = ts.map((x) => [(x.dias - dMin) / dSpan, x.ivAtm]);

      const estTag = res.estrutura
        ? `<span class="bbg30-tag ${res.estrutura.regime === 'Contango' ? 'up' : res.estrutura.regime === 'Backwardation' ? 'dn' : 'am'}">${E(res.estrutura.regime)}</span>`
        : '—';

      const kpiHtml = kpis([
        ['Spot (' + E(t) + ')', 'R$ ' + N(spot), 'Grade ' + dia(g.data)],
        ['IV ATM (' + atual.dias + 'd)', atual.ivAtm != null ? N(atual.ivAtm, 1) + '%' : '—', 'Venc. ' + dia(atual.venc)],
        ['Skew OTM (Put − Call)', atual.skewOtm != null ? S(atual.skewOtm, 1, ' pts') : '—', atual.skewOtm > 2 ? 'Proteção cara (medo)' : atual.skewOtm < -2 ? 'Call mais cara' : 'Equilibrado', atual.skewOtm > 2 ? 'dn' : atual.skewOtm < -2 ? 'up' : ''],
        ['Estrutura a Termo', estTag, res.estrutura ? `Front ${N(res.estrutura.front.ivAtm, 1)}% → Back ${N(res.estrutura.back.ivAtm, 1)}%` : 'Poucos vencimentos'],
        ['Taxa Livre de Risco', selicVal != null ? N(selicVal, 2) + '%' : '—', 'Selic anual (BS)']
      ]);

      const seletor = `<div class="bbg30-bar"><label for="bbg30-skew-venc">Vencimento<select id="bbg30-skew-venc">${res.vencimentos.map((v) => `<option value="${E(v.venc)}"${v.venc === atual.venc ? ' selected' : ''}>${dia(v.venc)} (${v.dias}d · IV ATM ${v.ivAtm != null ? N(v.ivAtm, 1) + '%' : '—'})</option>`).join('')}</select></label></div>`;

      const smileChart = svgLineChart(
        [{ n: 'Call IV (%)', pts: ptsCall, c: '#ffa028' }, { n: 'Put IV (%)', pts: ptsPut, c: '#5aa2ff' }],
        {
          fmt: (v) => N(v, 0) + '%',
          marcaX: spotU,
          meio: true,
          xLabels: [[0, 'K ' + N(kMin)], ...(spotU != null ? [[spotU, 'Spot ' + N(spot)]] : []), [1, 'K ' + N(kMax)]]
        }
      );

      const termChart = ts.length >= 2
        ? svgLineChart([{ n: 'IV ATM por Prazo (%)', pts: ptsTerm, c: '#00e676' }], {
            fmt: (v) => N(v, 0) + '%',
            meio: true,
            xLabels: ts.filter((_, i) => i === 0 || i === ts.length - 1 || i === Math.floor(ts.length / 2)).map((x) => [(x.dias - dMin) / dSpan, x.dias + 'd'])
          })
        : '<p class="t30-n">Apenas um vencimento com IV válida neste ativo.</p>';

      const linhasTb = atual.linhas.map((l) => {
        const diff = l.put?.iv != null && l.call?.iv != null ? l.put.iv - l.call.iv : null;
        return {
          on: Math.abs(l.moneyness - 1) <= 0.015,
          l: [
            'R$ ' + N(l.k),
            N(l.moneyness * 100, 1) + '%',
            l.call ? E(l.call.c) : '—',
            l.call ? N(l.call.px) : '—',
            l.call ? { h: N(l.call.iv, 1) + '%', c: 'am' } : '—',
            l.put ? E(l.put.c) : '—',
            l.put ? N(l.put.px) : '—',
            l.put ? N(l.put.iv, 1) + '%' : '—',
            diff != null ? { h: S(diff, 1, ' pts'), c: cl(-diff) } : '—'
          ]
        };
      });

      return tela(
        tit,
        'Smile/Skew de Volatilidade Implícita e Estrutura a Termo · Black-Scholes sobre grade real B3',
        seletor
          + kpiHtml
          + dois(sec('Smile / Skew por Strike (' + dia(atual.venc) + ')', smileChart), sec('Estrutura a Termo da IV ATM', termChart))
          + sec('Grade de Volatilidade Implícita por Strike', tabela('IV por strike', [['Strike'], ['K/Spot'], ['Call', 1], ['Prêmio C'], ['IV Call'], ['Put', 1], ['Prêmio P'], ['IV Put'], ['Skew P−C']], linhasTb))
          + nota('Volatilidade implícita invertida por Black-Scholes (bisseção) usando preço médio bid/ask ou último negócio real da B3. Strikes fora da faixa 72%–128% do spot ou abaixo do valor intrínseco são omitidos.')
      );
    }
  });

  /* ============================================================================
   * TELA 2: CORR (MATRIZ DE CORRELAÇÃO DINÂMICA + QUEBRA DE CORRELAÇÃO)
   * ============================================================================ */
  const CORR_PRESETS = {
    macro: { nome: 'Macro BR & Global', tks: 'IBOV PETR4 VALE3 USDBRL SPX DXY OURO BTCUSD' },
    b3: { nome: 'Blue Chips B3', tks: 'IBOV PETR4 VALE3 ITUB4 BBAS3 WEGE3 ABEV3 PRIO3' },
    global: { nome: 'Global & Commodities', tks: 'SPX NDX DXY US10Y OURO BRENT COBRE BTCUSD' }
  };
  const ST_CORR = { janela: 90, tks: CORR_PRESETS.macro.tks, dados: null, loading: false };

  async function carregarCorr(api) {
    const lista = [...new Set(ST_CORR.tks.toUpperCase().split(/[\s,;]+/).map((x) => api.normTicker(x)).filter(Boolean))].slice(0, 10);
    if (lista.length < 2) { ST_CORR.dados = null; return; }
    ST_CORR.loading = true;
    const retMap = {};
    for (let i = 0; i < lista.length; i += 4) {
      await Promise.all(lista.slice(i, i + 4).map(async (tk) => {
        try {
          const res = await api.loadCandles(tk, '2A');
          const all = res?.all || [];
          if (all.length >= 25) retMap[tk] = logReturnsByDate(all, (c) => api.brtDateKey(c.t));
        } catch { /* sem histórico */ }
      }));
    }
    ST_CORR.dados = retMap;
    ST_CORR.loading = false;
  }

  function corCelulaCorr(r) {
    if (r == null || !fin(r)) return '';
    const a = Math.min(0.82, 0.1 + Math.abs(r) * 0.72).toFixed(2);
    if (r >= 0) return `background:rgba(0,180,95,${a});color:#fff`;
    return `background:rgba(220,60,55,${a});color:#fff`;
  }

  fns.push({
    fn: 'CORR',
    aliases: ['CORRELACAO', 'MATRIZ', 'CORRMATRIX'],
    titulo: 'Matriz de Correlação Dinâmica (30d / 90d / 252d) e Detector de Quebras',
    load: async (api) => {
      if (!ST_CORR.dados) await carregarCorr(api);
    },
    render(api) {
      const tit = 'CORR · Matriz de Correlação Dinâmica';
      const controles = `<div class="bbg30-presets">${Object.entries(CORR_PRESETS).map(([k, p]) => `<button type="button" data-corr-preset="${k}">${E(p.nome)}</button>`).join('')}</div>`
        + `<div class="bbg30-bar"><label class="bbg30-formula" for="bbg30-corr-tks">Cesta de Ativos (2 a 10 tickers)<input id="bbg30-corr-tks" autocomplete="off" value="${E(ST_CORR.tks)}"></label><button type="button" class="bt p" id="bbg30-corr-go">Calcular</button></div>`
        + `<div class="t30-seg" role="group" aria-label="Janela de correlação">${[30, 90, 252].map((j) => `<button type="button" data-corr-win="${j}" aria-pressed="${ST_CORR.janela === j}">${j} pregões</button>`).join('')}</div>`;

      if (ST_CORR.loading || !ST_CORR.dados) {
        return tela(tit, 'Retornos logarítmicos diários · Pearson', controles + vazio('Calculando retornos diários reais da cesta…'));
      }
      const res = calcularMatrizCorrelacao(ST_CORR.dados, ST_CORR.janela);
      if (res.tickers.length < 2) {
        return tela(tit, 'Retornos logarítmicos diários · Pearson', controles + vazio('Não foi possível obter histórico diário suficiente para pelo menos 2 ativos desta cesta.'));
      }

      const cab = [['Ativo'], ...res.tickers.map((tk) => [E(tk)])];
      const lin = res.tickers.map((a) => [
        tkBtn(a, 'GIP'),
        ...res.tickers.map((b) => {
          const cell = res.matriz[a][b];
          if (a === b) return { h: '1,00', st: 'background:rgba(148,163,184,.18);color:var(--txt-dim)' };
          return { h: cell?.r != null ? N(cell.r, 2) : '—', st: corCelulaCorr(cell?.r) };
        })
      ]);

      const quebrasHtml = res.quebras.length
        ? tabela('Quebras de correlação', [['Par'], ['30d'], ['252d'], ['Desvio (Δ)'], ['Leitura', 1]], res.quebras.map((q) => [
            `${E(q.a)} × ${E(q.b)}`,
            { h: N(q.r30, 2), c: cl(q.r30) },
            { h: N(q.r252, 2), c: cl(q.r252) },
            { h: S(q.delta, 2, ''), c: Math.abs(q.delta) >= 0.5 ? 'dn' : 'am' },
            q.delta > 0 ? 'Acoplamento recente (correlação subiu)' : 'Descolamento recente (correlação caiu)'
          ]))
        : '<p class="t30-n">Nenhuma quebra relevante de correlação detectada (|Δ 30d vs 252d| &lt; 0,35) nesta cesta.</p>';

      return tela(
        tit,
        `Correlação de Pearson (${res.janela} pregões) sobre retornos logarítmicos diários reais`,
        controles
          + sec(`Heatmap de Correlação (${res.janela}d)`, tabela('Matriz de correlação', cab, lin, 'bbg30-hm'))
          + sec('Detector de Quebra de Correlação (|30d − 252d| ≥ 0,35)', quebrasHtml)
          + nota('Correlação calculada sobre datas comuns entre cada par de ativos. Quebras de regime sinalizam mudança estrutural de risco ou oportunidade de arbitragem estatística.')
      );
    },
    click(api, t) {
      const wBtn = t.closest('[data-corr-win]');
      if (wBtn) { ST_CORR.janela = Number(wBtn.dataset.corrWin) || 90; api.renderWorkspace(); return true; }
      const pBtn = t.closest('[data-corr-preset]');
      if (pBtn && CORR_PRESETS[pBtn.dataset.corrPreset]) {
        ST_CORR.tks = CORR_PRESETS[pBtn.dataset.corrPreset].tks;
        ST_CORR.dados = null;
        api.renderWorkspace();
        carregarCorr(api).then(() => { if (api.state.fn === 'CORR') api.renderWorkspace(); });
        return true;
      }
      if (t.closest('#bbg30-corr-go')) {
        const inp = d.getElementById('bbg30-corr-tks');
        if (inp) ST_CORR.tks = inp.value;
        ST_CORR.dados = null;
        api.renderWorkspace();
        carregarCorr(api).then(() => { if (api.state.fn === 'CORR') api.renderWorkspace(); });
        return true;
      }
      return false;
    }
  });

  /* ============================================================================
   * TELA 3: YAS (RENDA FIXA — DURATION, CONVEXIDADE, DV01 & SPREADS REAIS)
   * ============================================================================ */
  const ST_YAS = { idx: 0, choqueCustom: '' };

  function ultimoSerieEua(me, key) {
    const arr = me?.series?.[key]?.s;
    if (!Array.isArray(arr) || !arr.length) return null;
    for (let i = arr.length - 1; i >= 0; i--) {
      if (arr[i] != null && fin(+arr[i])) return +arr[i];
    }
    return null;
  }

  fns.push({
    fn: 'YAS',
    aliases: ['CRVD', 'DURATION', 'RENDAFIXA', 'BOND', 'DV01'],
    titulo: 'Yield & Spread Analysis: Duration, Convexidade, DV01 e Spreads de Crédito',
    load: async (api) => {
      await Promise.all([
        pubJson(api, 'ntnb-tesouro.json'),
        pubJson(api, 'macro-fiscal.json'),
        pubJson(api, 'macro-eua-90.json'),
        api.ensureJuros()
      ]);
    },
    render(api) {
      const tit = 'YAS · Yield, Duration, Convexidade & Spreads';
      const nt = CACHE['ntnb-tesouro.json'];
      const mf = CACHE['macro-fiscal.json'];
      const me = CACHE['macro-eua-90.json'];
      if (!nt?.titulos?.length) return tela(tit, 'Tesouro Direto & Crédito', vazio('Carregando títulos do Tesouro Direto e curvas macro…'));

      const baseMs = Date.parse((nt.dataBase || new Date().toISOString().slice(0, 10)) + 'T12:00:00Z');
      const analisados = nt.titulos.map((x, idx) => {
        const vencMs = Date.parse(x.vencimento + 'T12:00:00Z');
        const anos = Math.max(0.25, (vencMs - baseMs) / (365.25 * 864e5));
        const temCupom = /Juros Semestrais/i.test(x.titulo || '') || x.codigo === 'NTN-B';
        const taxa = fin(+x.taxaCompra) ? +x.taxaCompra : +x.taxaVenda;
        const pu = fin(+x.puCompra) ? +x.puCompra : +x.puVenda;
        const calc = calcTituloRendaFixa({ pu, taxaAnualPct: taxa, anosAteVenc: anos, cupomAnualPct: temCupom ? 6 : 0, freqAnual: 2 });
        return { idx, raw: x, anos, temCupom, taxa, pu, calc };
      }).filter((x) => x.calc);

      if (!analisados.length) return tela(tit, 'Tesouro Direto', vazio('Nenhum título com taxa e PU válidos no arquivo do Tesouro.'));
      const sel = analisados[ST_YAS.idx] || analisados[0];
      const c = sel.calc;

      const baa10y = ultimoSerieEua(me, 'BAA10Y');
      const t10y2y = ultimoSerieEua(me, 'T10Y2Y');
      const t5yie = ultimoSerieEua(me, 'T5YIE');
      const dfii10 = ultimoSerieEua(me, 'DFII10');
      const selicBr = mf?.brasil?.selic_meta?.valor;
      const ipcaBr = mf?.brasil?.ipca_12m?.valor;
      const juroRealBr = mf?.brasil?.juro_real_exante?.valor ?? mf?.brasil?.juro_real_expost?.valor;

      const kpiTitulo = kpis([
        ['Título Selecionado', E(sel.raw.codigo) + ' ' + sel.raw.vencimento.slice(0, 4), E(sel.raw.titulo)],
        ['PU Compra / Taxa', 'R$ ' + N(c.pu), 'IPCA + ' + N(c.taxaAnualPct, 2) + '% a.a.'],
        ['Duration Modificada', N(c.durModificada, 2) + ' anos', 'Macaulay: ' + N(c.durMacaulay, 2) + ' a'],
        ['Convexidade', N(c.convexidade, 1), 'Ganho não-linear em quedas de juros'],
        ['DV01 (por 1 título)', 'R$ ' + N(c.dv01, 2), 'Impacto por +1 pb na taxa']
      ]);

      const tbTitulos = tabela(
        'Curva Tesouro IPCA+ com Duration e DV01',
        [['Título'], ['Vencimento', 1], ['Taxa Real'], ['PU (R$)'], ['Dur. Mod.'], ['Convex.'], ['DV01 (R$)'], ['Choque +100pb']],
        analisados.map((x) => {
          const ch100 = x.calc.choques.find((q) => q.bps === 100);
          return {
            on: x.idx === sel.idx,
            l: [
              `<button type="button" data-yas-idx="${x.idx}">${E(x.raw.titulo.replace('Tesouro ', '').replace(' com Juros Semestrais', ' c/ Cupom'))}</button>`,
              dia(x.raw.vencimento),
              N(x.taxa, 2) + '%',
              N(x.pu, 2),
              N(x.calc.durModificada, 2) + 'a',
              N(x.calc.convexidade, 1),
              N(x.calc.dv01, 2),
              { h: S(ch100?.pctExato, 2), c: cl(ch100?.pctExato) }
            ]
          };
        })
      );

      const tbChoques = tabela(
        'Simulador de Choque na Taxa Real',
        [['Choque (pb)'], ['Nova Taxa'], ['Novo PU (R$)'], ['Δ R$ / título'], ['Δ % Exato']],
        c.choques.map((q) => [
          (q.bps > 0 ? '+' : '') + q.bps + ' pb',
          'IPCA + ' + N(q.novaTaxaPct, 2) + '%',
          'R$ ' + N(q.puNovo, 2),
          { h: (q.deltaReais > 0 ? '+' : '') + 'R$ ' + N(q.deltaReais, 2), c: cl(q.deltaReais) },
          { h: S(q.pctExato, 2), c: cl(q.pctExato) }
        ])
      );

      const spreadsHtml = kpis([
        ['Crédito EUA (Baa − 10Y)', baa10y != null ? N(baa10y, 2) + '%' : '—', 'Moody’s BAA10Y (FRED)'],
        ['Inclinação EUA (10Y − 2Y)', t10y2y != null ? S(t10y2y * 100, 0, ' pb') : '—', t10y2y < 0 ? 'Invertida' : 'Normal', cl(t10y2y)],
        ['Inflação Implícita EUA 5A', t5yie != null ? N(t5yie, 2) + '%' : '—', 'Breakeven T5YIE'],
        ['Juro Real EUA 10A (TIPS)', dfii10 != null ? N(dfii10, 2) + '%' : '—', 'DFII10 (FRED)'],
        ['Brasil: Selic / IPCA / Real', selicBr != null ? `${N(selicBr, 2)}%` : '—', `IPCA ${N(ipcaBr, 2)}% · Real ${N(juroRealBr, 2)}%`]
      ]);

      return tela(
        tit,
        'Base Tesouro Nacional de ' + dia(nt.dataBase) + ' · Spreads FRED & BCB',
        kpiTitulo
          + dois(sec('Matriz de Choques de Taxa (' + E(sel.raw.codigo) + ' ' + sel.raw.vencimento.slice(0, 4) + ')', tbChoques), sec('Spreads de Crédito & Juros Reais (EUA × Brasil)', spreadsHtml))
          + sec('Todos os Títulos Tesouro IPCA+ (clique em um título para simular)', tbTitulos)
          + nota('Duration, Convexidade e DV01 calculados pelos fluxos reais (zero-cupom para NTN-B Principal; cupom semestral de 6% a.a. para NTN-B com Juros Semestrais) calibrados ao PU Compra oficial do Tesouro.')
      );
    },
    click(api, t) {
      const b = t.closest('[data-yas-idx]');
      if (!b) return false;
      ST_YAS.idx = Number(b.dataset.yasIdx) || 0;
      api.renderWorkspace();
      return true;
    }
  });

  /* ============================================================================
   * TELA 4: BQL (SCREENER POR FÓRMULA LIVRE — ZERO eval / new Function)
   * ============================================================================ */
  const BQL_PRESETS = {
    acoes: [
      { nome: 'Qualidade + Barato', expr: 'ROIC > 15 AND EV_EBITDA > 0 AND EV_EBITDA < 8 AND DIV_EBITDA < 2.5' },
      { nome: 'Dividendos Sustentáveis', expr: 'DY >= 6 AND PAYOUT > 0 AND PAYOUT <= 90 AND MARGEM_LIQ > 10 AND LIQUIDEZ > 5' },
      { nome: 'Deep Value (P/L & P/VP)', expr: 'PL > 0 AND PL < 7 AND PVP < 1.2 AND ROE > 12' },
      { nome: 'Momentum + Tendência', expr: 'MOM_12M > 15 AND DIST_MM200 > 0 AND RSI < 70 AND LIQUIDEZ > 10' }
    ],
    fiis: [
      { nome: 'FIIs Descontados + Yield', expr: 'PVP < 0.95 AND DY >= 9 AND VACANCIA < 10 AND LIQUIDEZ > 1' },
      { nome: 'Alta Qualidade (Score ≥ 70)', expr: 'SCORE >= 70 AND SPREAD_NTNB > 2 AND LIQUIDEZ > 1' },
      { nome: 'Tijolo com Cap Rate Alto', expr: 'CAP_RATE >= 9 AND VACANCIA < 8 AND PVP <= 1.05' }
    ]
  };

  const ST_BQL = {
    universo: 'acoes',
    expr: BQL_PRESETS.acoes[0].expr,
    sortCol: 'ROIC',
    sortDir: -1
  };

  function exportarCsvBql(cols, rows) {
    const head = ['TICKER', 'NOME', 'SETOR', ...cols].join(';');
    const body = rows.map((r) => [r.ticker, `"${String(r.nome).replace(/"/g, '""')}"`, `"${String(r.setor).replace(/"/g, '""')}"`, ...cols.map((c) => (r[c] != null ? String(r[c]).replace('.', ',') : ''))].join(';'));
    const csv = '\uFEFF' + [head, ...body].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = d.createElement('a');
    a.href = url;
    a.download = `bql-${ST_BQL.universo}-${new Date().toISOString().slice(0, 10)}.csv`;
    d.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  fns.push({
    fn: 'BQL',
    aliases: ['FORMULA', 'QUERY', 'SCREENERPRO'],
    titulo: 'Screener por Fórmula Livre (BQL) — Ações B3 e FIIs B3',
    load: async (api) => {
      await Promise.all([
        pubJson(api, 'fundamentos-complemento-br.json'),
        pubJson(api, 'fiis.json')
      ]);
    },
    render() {
      const tit = 'BQL · Formula Screener (' + (ST_BQL.universo === 'fiis' ? 'FIIs B3' : 'Ações B3') + ')';
      const rawAcoes = CACHE['fundamentos-complemento-br.json']?.rows;
      const rawFiis = CACHE['fiis.json']?.rows;
      if (!rawAcoes && !rawFiis) return tela(tit, 'Filtro por expressão matemática', vazio('Carregando base de fundamentos da B3…'));

      const isFii = ST_BQL.universo === 'fiis';
      const base = (isFii ? (rawFiis || []).map(mapFiiRow) : (rawAcoes || []).map(mapAcaoRow));
      const camposSet = isFii ? BQL_CAMPOS_FIIS : BQL_CAMPOS_ACOES;
      const cols = isFii
        ? ['PRECO', 'DY', 'PVP', 'FFO', 'CAP_RATE', 'VACANCIA', 'SPREAD_NTNB', 'SCORE', 'LIQUIDEZ']
        : ['PRECO', 'PL', 'PVP', 'EV_EBITDA', 'ROIC', 'ROE', 'DY', 'DIV_EBITDA', 'MARGEM_LIQ', 'LIQUIDEZ'];

      let filtrados = [];
      let erro = '';
      try {
        filtrados = filtrarBql(base, ST_BQL.expr, ST_BQL.universo);
      } catch (e) {
        erro = e.message || 'Erro de sintaxe na fórmula.';
      }

      if (!cols.includes(ST_BQL.sortCol)) ST_BQL.sortCol = isFii ? 'DY' : 'ROIC';
      filtrados.sort((a, b) => {
        const va = a[ST_BQL.sortCol] ?? -Infinity;
        const vb = b[ST_BQL.sortCol] ?? -Infinity;
        return (va - vb) * ST_BQL.sortDir;
      });

      const segUni = `<div class="t30-seg" role="group" aria-label="Universo"><button type="button" data-bql-uni="acoes" aria-pressed="${!isFii}">Ações B3 (${rawAcoes?.length || 0})</button><button type="button" data-bql-uni="fiis" aria-pressed="${isFii}">FIIs B3 (${rawFiis?.length || 0})</button></div>`;
      const presetsHtml = `<div class="bbg30-presets">${BQL_PRESETS[ST_BQL.universo].map((p, i) => `<button type="button" data-bql-preset="${i}">${E(p.nome)}</button>`).join('')}</div>`;
      const formBar = `<div class="bbg30-bar"><label class="bbg30-formula" for="bbg30-bql-expr">Fórmula BQL (operadores: &gt;, &gt;=, &lt;, &lt;=, =, !=, +, -, *, /, AND, OR, NOT, ())<input id="bbg30-bql-expr" autocomplete="off" spellcheck="false" value="${E(ST_BQL.expr)}"></label><button type="button" class="bt p" id="bbg30-bql-run">Executar</button><button type="button" class="bt" id="bbg30-bql-csv">Exportar CSV</button></div>`;
      const camposHtml = `<div class="bbg30-campos">${[...camposSet].map((c) => `<code data-bql-field="${c}" title="Inserir campo ${c}">${c}</code>`).join('')}</div>`;

      const cab = [
        ['Ticker'],
        ['Setor / Segmento', 1],
        ...cols.map((c) => [`<button type="button" data-bql-sort="${c}">${c}${ST_BQL.sortCol === c ? (ST_BQL.sortDir < 0 ? ' ↓' : ' ↑') : ''}</button>`])
      ];
      const lin = filtrados.slice(0, 120).map((r) => [
        tkBtn(r.ticker, 'FICHA'),
        E(String(r.setor || '—').slice(0, 26)),
        ...cols.map((c) => {
          const v = r[c];
          if (v == null) return '—';
          if (c === 'PRECO') return 'R$ ' + N(v, 2);
          if (c === 'LIQUIDEZ') return N(v, 1) + 'M';
          if (['DY', 'ROIC', 'ROE', 'MARGEM_LIQ', 'FFO', 'CAP_RATE', 'VACANCIA', 'SPREAD_NTNB'].includes(c)) return N(v, 1) + '%';
          return N(v, 2);
        })
      ]);

      return tela(
        tit,
        `${filtrados.length} de ${base.length} ativos passaram na fórmula · Parser seguro (sem eval)`,
        segUni
          + presetsHtml
          + formBar
          + (erro ? `<div class="bbg30-err" role="alert">${E(erro)}</div>` : '')
          + sec('Campos disponíveis (clique para inserir)', camposHtml)
          + sec(
              `Resultado (${filtrados.length} ativos${filtrados.length > 120 ? ', exibindo top 120' : ''})`,
              filtrados.length ? tabela('Resultado BQL', cab, lin) : '<p class="t30-n">Nenhum ativo atende a todos os critérios desta fórmula. Relaxe um filtro ou teste um preset acima.</p>'
            )
          + nota('LIQUIDEZ está em R$ milhões/dia; VM em R$ bilhões. Base oficial coletada via GitHub Actions (CVM / TradingView / B3).')
      );
    },
    click(api, t) {
      const uni = t.closest('[data-bql-uni]');
      if (uni) {
        ST_BQL.universo = uni.dataset.bqlUni === 'fiis' ? 'fiis' : 'acoes';
        ST_BQL.expr = BQL_PRESETS[ST_BQL.universo][0].expr;
        ST_BQL.sortCol = ST_BQL.universo === 'fiis' ? 'DY' : 'ROIC';
        ST_BQL.sortDir = -1;
        api.renderWorkspace();
        return true;
      }
      const pre = t.closest('[data-bql-preset]');
      if (pre) {
        const p = BQL_PRESETS[ST_BQL.universo]?.[Number(pre.dataset.bqlPreset)];
        if (p) { ST_BQL.expr = p.expr; api.renderWorkspace(); }
        return true;
      }
      const fld = t.closest('[data-bql-field]');
      if (fld) {
        const inp = d.getElementById('bbg30-bql-expr');
        const add = fld.dataset.bqlField;
        ST_BQL.expr = (inp ? inp.value.trim() : ST_BQL.expr.trim()) + (ST_BQL.expr.trim() ? ' AND ' : '') + add + ' > 0';
        api.renderWorkspace();
        return true;
      }
      const srt = t.closest('[data-bql-sort]');
      if (srt) {
        const col = srt.dataset.bqlSort;
        if (ST_BQL.sortCol === col) ST_BQL.sortDir *= -1;
        else { ST_BQL.sortCol = col; ST_BQL.sortDir = -1; }
        api.renderWorkspace();
        return true;
      }
      if (t.closest('#bbg30-bql-run')) {
        const inp = d.getElementById('bbg30-bql-expr');
        if (inp) ST_BQL.expr = inp.value;
        api.renderWorkspace();
        return true;
      }
      if (t.closest('#bbg30-bql-csv')) {
        const isFii = ST_BQL.universo === 'fiis';
        const base = (isFii ? (CACHE['fiis.json']?.rows || []).map(mapFiiRow) : (CACHE['fundamentos-complemento-br.json']?.rows || []).map(mapAcaoRow));
        const cols = isFii
          ? ['PRECO', 'DY', 'PVP', 'FFO', 'CAP_RATE', 'VACANCIA', 'SPREAD_NTNB', 'SCORE', 'LIQUIDEZ']
          : ['PRECO', 'PL', 'PVP', 'EV_EBITDA', 'ROIC', 'ROE', 'DY', 'DIV_EBITDA', 'MARGEM_LIQ', 'LIQUIDEZ'];
        try {
          const out = filtrarBql(base, ST_BQL.expr, ST_BQL.universo);
          exportarCsvBql(cols, out);
        } catch { /* fórmula inválida */ }
        return true;
      }
      return false;
    }
  });

  d.addEventListener('change', (e) => {
    if (e.target?.id === 'bbg30-skew-venc') {
      ST_SKEW.venc = e.target.value;
      root.DiarioTerminalProExt?.api?.renderWorkspace?.();
    }
  });

  d.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target?.id === 'bbg30-bql-expr') {
      e.preventDefault();
      ST_BQL.expr = e.target.value;
      root.DiarioTerminalProExt?.api?.renderWorkspace?.();
    } else if (e.key === 'Enter' && e.target?.id === 'bbg30-corr-tks') {
      e.preventDefault();
      ST_CORR.tks = e.target.value;
      ST_CORR.dados = null;
      const api = root.DiarioTerminalProExt?.api;
      if (api) {
        api.renderWorkspace();
        carregarCorr(api).then(() => { if (api.state.fn === 'CORR') api.renderWorkspace(); });
      }
    }
  });

  for (const def of fns) {
    if (root.DiarioTerminalProExt?.register) root.DiarioTerminalProExt.register(def);
    else (root.__dtProExtFila = root.__dtProExtFila || []).push(def);
  }
})(typeof window !== 'undefined' ? window : globalThis);
