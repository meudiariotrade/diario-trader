/* v1363 — Mesa Quantitativa Integrada (Ondas 2 e 3 · Zero Python · Zero Supabase):
 *  1) Tearsheet QuantStats (Sharpe, Sortino, Calmar, Max Drawdown, Underwater, Heatmap Mensal)
 *  2) Backtest Trade-a-Trade com Taxas B3 + Slippage (MM9x21, RSI14, Donchian 20, Pullback MM20)
 *  3) Stress Test + CVaR 95% da Carteira (Covid, Joesley Day, Choque de Juros, Subprime)
 *  4) Paper Trade "Execução Seca" (acompanha stop/alvo com custos sem arriscar capital real)
 *  5) Placar de Alfa por Estratégia (Expectância, Profit Factor, Payoff e Veredito)
 *  6) Precificador Black-Scholes + Gregas (Delta, Gamma, Theta, Vega) + IV vs HV */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioQuantLab = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';

  const r2 = (x) => (Number.isFinite(Number(x)) ? Math.round(Number(x) * 100) / 100 : 0);
  const ouNada = (x) => (x == null || !Number.isFinite(x) ? null : r2(x));
  const RX = () => w.DiarioRaioX || require('./raio-x-v1737.js');
  const r4 = (x) => (Number.isFinite(Number(x)) ? Math.round(Number(x) * 10000) / 10000 : 0);
  const fmtBrl = (v) => `R$ ${Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const fmtPct = (v, s = true) => `${s && v > 0 ? '+' : ''}${Number(v || 0).toFixed(2).replace('.', ',')}%`;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ==================== 1) TEARSHEET QUANTSTATS ==================== */
  function calcularTearsheet(trades, capitalInicial = 50000) {
    const cap0 = Math.max(1, Number(capitalInicial) || 50000);
    const lista = (Array.isArray(trades) ? trades : [])
      .map((t) => ({ d: String(t.d || t.data || t.em || '').slice(0, 10), pnl: Number(t.res ?? t.pnl ?? t.pl) }))
      .filter((t) => Number.isFinite(t.pnl))
      .sort((a, b) => a.d.localeCompare(b.d));
    if (!lista.length) return null;

    let eq = cap0, pico = cap0, maxDdPct = 0, ganhos = 0, perdas = 0, wins = 0;
    const curva = [{ d: lista[0].d, eq: cap0, dd: 0 }];
    const rets = [];
    const mensal = new Map();

    for (const t of lista) {
      const r = t.pnl / Math.max(1, eq);
      rets.push(r);
      eq += t.pnl;
      if (t.pnl > 0) { ganhos += t.pnl; wins++; } else if (t.pnl < 0) perdas += Math.abs(t.pnl);
      if (eq > pico) pico = eq;
      const dd = pico > 0 ? ((eq / pico) - 1) * 100 : 0;
      if (dd < maxDdPct) maxDdPct = dd;
      curva.push({ d: t.d, eq: r2(eq), dd: r2(dd) });
      const ym = t.d.slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(ym)) mensal.set(ym, (mensal.get(ym) || 0) + t.pnl);
    }

    const n = rets.length;
    const media = rets.reduce((a, b) => a + b, 0) / n;
    const retTotalPct = ((eq / cap0) - 1) * 100;
    /* v1737: por dia, com o dia parado valendo zero. Antes a conta era por trade e a anualização dependia de quantos trades havia. */
    const { sharpe, sortino } = RX().sharpeConta(lista.map((t, i) => [t.d, rets[i]]));
    /* Calmar é retorno por ano ÷ maior queda: só existe com um ano de histórico. */
    const anos = (Date.parse(lista[n - 1].d) - Date.parse(lista[0].d)) / 31557600000;
    const calmar = anos >= 1 && maxDdPct < 0 && eq > 0 ? ((Math.pow(eq / cap0, 1 / anos) - 1) * 100) / Math.abs(maxDdPct) : null;
    const profitFactor = perdas > 0 ? ganhos / perdas : ganhos > 0 ? 9.99 : 0;
    const winRate = (wins / n) * 100;
    const mediaGain = wins > 0 ? ganhos / wins : 0;
    const mediaLoss = (n - wins) > 0 ? perdas / (n - wins) : 0;
    const payoff = mediaLoss > 0 ? mediaGain / mediaLoss : 0;
    const expectancia = (ganhos - perdas) / n;

    return {
      n, capitalInicial: cap0, capitalFinal: r2(eq), pnlTotal: r2(eq - cap0),
      retTotalPct: r2(retTotalPct), maxDdPct: r2(maxDdPct),
      sharpe: ouNada(sharpe), sortino: ouNada(sortino), calmar: ouNada(calmar),
      profitFactor: r2(profitFactor), winRate: r2(winRate), payoff: r2(payoff), expectancia: r2(expectancia),
      curva, mensal: [...mensal.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([ym, pnl]) => ({ ym, pnl: r2(pnl) })),
    };
  }

  /* ==================== 2) BACKTEST TRADE-A-TRADE COM TAXAS, SLIPPAGE, SPREAD & OOS (v1520) ==================== */
  function smaSerie(arr, p) {
    if (typeof w.DiarioTecnicoEngine?.sma === 'function') {
      try { const res = w.DiarioTecnicoEngine.sma(arr, p); if (Array.isArray(res)) return res; } catch (_) {}
    }
    const out = new Array(arr.length).fill(null);
    let sum = 0;
    for (let i = 0; i < arr.length; i++) {
      sum += arr[i];
      if (i >= p) sum -= arr[i - p];
      if (i + 1 >= p) out[i] = sum / p;
    }
    return out;
  }
  function rsiSerieWilder(closes, p = 14) {
    // v1531: IFR de Wilder do motor central. Antes chamava DiarioTecnicoEngine.rsi(números), que espera candles e devolve escalar.
    if (typeof w.DiarioIndicadoresCentrais?.rsiSerie === 'function') {
      try { const res = w.DiarioIndicadoresCentrais.rsiSerie(closes, p); if (Array.isArray(res)) return res; } catch (_) {}
    }
    const out = new Array(closes.length).fill(null);
    if (closes.length <= p) return out;
    let avgG = 0, avgL = 0;
    for (let i = 1; i <= p; i++) {
      const d0 = closes[i] - closes[i - 1];
      if (d0 > 0) avgG += d0; else avgL -= d0;
    }
    avgG /= p; avgL /= p;
    out[p] = avgL === 0 ? 100 : 100 - 100 / (1 + avgG / avgL);
    for (let i = p + 1; i < closes.length; i++) {
      const d0 = closes[i] - closes[i - 1];
      const g = d0 > 0 ? d0 : 0, l = d0 < 0 ? -d0 : 0;
      avgG = (avgG * (p - 1) + g) / p;
      avgL = (avgL * (p - 1) + l) / p;
      out[i] = avgL === 0 ? 100 : 100 - 100 / (1 + avgG / avgL);
    }
    return out;
  }

  function rodarBacktest(candles, { estrategia = 'cruzamento_mm', capital = 20000, taxaBps = 5, slippageBps = 5, spreadBps = 10, stopPct = 3, alvoPct = 6 } = {}) {
    const cs = (Array.isArray(candles) ? candles : [])
      .map((c) => ({ d: String(c.d || c.t || ''), o: Number(c.o ?? c.c), h: Number(c.h ?? c.c), l: Number(c.l ?? c.c), c: Number(c.c) }))
      .filter((c) => Number.isFinite(c.c) && c.c > 0 && Number.isFinite(c.o) && c.o > 0);
    if (cs.length < 30) return null;
    const closes = cs.map((x) => x.c);
    const mm9 = smaSerie(closes, 9);
    const mm20 = smaSerie(closes, 20);
    const mm21 = smaSerie(closes, 21);
    const mm50 = smaSerie(closes, 50);
    const rsi14s = rsiSerieWilder(closes, 14);
    const capInicial = Number(capital) || 20000;
    const custoFator = (Number(taxaBps) + Number(slippageBps) + Number(spreadBps)) / 10000;
    let eq = capInicial, pico = eq, maxDd = 0, pos = null, pendingEntry = false;
    const trades = [], curva = [];
    const oosIdx = Math.max(22, Math.floor(cs.length * 0.7));

    for (let i = 21; i < cs.length; i++) {
      const bar = cs[i];
      // v1520: execução sem look-ahead — sinal no fechamento de i-1 entra na abertura da barra i
      if (!pos && pendingEntry) {
        const entryPx = bar.o > 0 ? bar.o : bar.c;
        const qtd = Math.max(1, Math.floor(eq / entryPx));
        pos = { d: bar.d, idx: i, inPx: entryPx, qtd };
        pendingEntry = false;
      }

      if (pos) {
        const stopPx = pos.inPx * (1 - stopPct / 100);
        const alvoPx = pos.inPx * (1 + alvoPct / 100);
        let outPx = null, motivo = '';
        if (bar.l <= stopPx) { outPx = stopPx; motivo = 'Stop'; }
        else if (bar.h >= alvoPx) { outPx = alvoPx; motivo = 'Alvo'; }
        else if (i > pos.idx && estrategia === 'cruzamento_mm' && mm9[i] != null && mm21[i] != null && mm9[i] < mm21[i]) { outPx = bar.c; motivo = 'Cruzamento MM'; }
        else if (i > pos.idx && estrategia === 'rsi_reversao' && (rsi14s[i] ?? 50) >= 65) { outPx = bar.c; motivo = 'RSI Alvo'; }
        else if (i === cs.length - 1) { outPx = bar.c; motivo = 'Fim série'; }

        if (outPx != null) {
          const bruto = (outPx - pos.inPx) * pos.qtd;
          const custos = (pos.inPx * pos.qtd + outPx * pos.qtd) * custoFator;
          const liquido = bruto - custos;
          eq += liquido;
          if (eq > pico) pico = eq;
          const dd = ((eq / pico) - 1) * 100;
          if (dd < maxDd) maxDd = dd;
          trades.push({ entrada: pos.d, saida: bar.d, idxEntrada: pos.idx, oos: pos.idx >= oosIdx, precoIn: r2(pos.inPx), precoOut: r2(outPx), qtd: pos.qtd, bruto: r2(bruto), custos: r2(custos), liquido: r2(liquido), retPct: r2((liquido / (pos.inPx * pos.qtd)) * 100), motivo });
          pos = null;
        }
      } else if (i < cs.length - 1) {
        let sinal = false;
        if (estrategia === 'cruzamento_mm') {
          sinal = mm9[i] != null && mm21[i] != null && mm9[i - 1] != null && mm21[i - 1] != null && mm9[i - 1] <= mm21[i - 1] && mm9[i] > mm21[i];
        } else if (estrategia === 'rsi_reversao') {
          sinal = rsi14s[i] != null && rsi14s[i] < 32;
        } else if (estrategia === 'rompimento_20') {
          const max20 = Math.max(...cs.slice(i - 20, i).map((x) => x.h));
          sinal = bar.c > max20;
        } else if (estrategia === 'pullback_mm20') {
          sinal = mm20[i] != null && mm50[i] != null && mm20[i] > mm50[i] && bar.l <= mm20[i] * 1.005 && bar.c > mm20[i];
        }
        if (sinal) pendingEntry = true;
      }
      curva.push({ d: bar.d, eq: r2(eq) });
    }

    const wins = trades.filter((t) => t.liquido > 0).length;
    const totalCustos = trades.reduce((a, t) => a + t.custos, 0);
    const totalLiquido = trades.reduce((a, t) => a + t.liquido, 0);
    // v1520: estatística Out-Of-Sample (30% finais da série)
    const oosTrades = trades.filter((t) => t.oos);
    const oosWins = oosTrades.filter((t) => t.liquido > 0).length;
    const oosLiq = oosTrades.reduce((a, t) => a + t.liquido, 0);
    const eqInicioOos = curva[Math.max(0, oosIdx - 21)]?.eq || capInicial;
    const oosRetPct = eqInicioOos > 0 ? r2((oosLiq / eqInicioOos) * 100) : 0;

    return {
      estrategia, nTrades: trades.length, wins, winRate: trades.length ? r2((wins / trades.length) * 100) : 0,
      capitalInicial: capInicial, capitalFinal: r2(eq),
      retornoLiquidoPct: r2(((eq / capInicial) - 1) * 100),
      totalLiquido: r2(totalLiquido), totalCustos: r2(totalCustos), maxDdPct: r2(maxDd),
      execucao: 'abertura_barra_seguinte',
      custoTotalBps: Number(taxaBps) + Number(slippageBps) + Number(spreadBps),
      oos: {
        inicio: cs[oosIdx]?.d || null,
        proporcaoPct: 30,
        nTrades: oosTrades.length,
        wins: oosWins,
        winRate: oosTrades.length ? r2((oosWins / oosTrades.length) * 100) : 0,
        retornoLiquidoPct: oosRetPct,
      },
      trades: trades.slice(-40), rets: trades.map((t) => t.retPct), curva, // v1730: todos os trades, para a prova do BTST
    };
  }

  /* ==================== 3) STRESS TEST & CVAR 95% DA CARTEIRA ==================== */
  const CENARIOS_STRESS = Object.freeze([
    { id: 'covid', nome: 'Covid Crash (Mar/2020)', choques: { acao: -0.42, fii: -0.28, acao_ext: -0.32, cripto: -0.52, rf: -0.02 } },
    { id: 'joesley', nome: 'Joesley Day (Mai/2017)', choques: { acao: -0.14, fii: -0.08, acao_ext: 0.06, cripto: 0.04, rf: -0.03 } },
    { id: 'juros', nome: 'Choque de Juros (+200 bps)', choques: { acao: -0.18, fii: -0.15, acao_ext: -0.08, cripto: -0.15, rf: -0.05 } },
    { id: 'subprime', nome: 'Crise Global (2008)', choques: { acao: -0.48, fii: -0.25, acao_ext: -0.38, cripto: -0.55, rf: 0.02 } },
  ]);

  function calcularStressECvar(carteiraPos, retornosDiarios = []) {
    const pos = Array.isArray(carteiraPos) ? carteiraPos : [];
    const total = pos.reduce((s, p) => s + (Number(p.val ?? p.valor ?? p.v ?? 0) || 0), 0);
    const cenarios = CENARIOS_STRESS.map((c) => {
      let impacto = 0;
      for (const p of pos) {
        const v = Number(p.val ?? p.valor ?? p.v ?? 0) || 0;
        const cl = String(p.cl || p.classe || (p.mk === 'US' ? 'acao_ext' : 'acao')).toLowerCase();
        const k = cl.includes('fii') ? 'fii' : cl.includes('cripto') ? 'cripto' : cl.includes('rf') || cl.includes('tesouro') ? 'rf' : cl.includes('ext') || cl.includes('bdr') || p.mk === 'US' ? 'acao_ext' : 'acao';
        impacto += v * (c.choques[k] ?? -0.2);
      }
      return { id: c.id, nome: c.nome, impacto: r2(impacto), impactoPct: total > 0 ? r2((impacto / total) * 100) : 0 };
    });

    const rs = (Array.isArray(retornosDiarios) ? retornosDiarios : []).filter((x) => Number.isFinite(Number(x))).map(Number).sort((a, b) => a - b);
    let var95 = null, cvar95 = null;
    if (rs.length >= 10) {
      const k = Math.max(1, Math.floor(rs.length * 0.05));
      var95 = r2(rs[k - 1] * 100);
      cvar95 = r2((rs.slice(0, k).reduce((a, b) => a + b, 0) / k) * 100);
    }
    return { total: r2(total), var95, cvar95, cenarios };
  }

  /* ==================== 4) PAPER TRADE ("EXECUÇÃO SECA") ==================== */
  const K_PAPER = 'diario-paper-trades-v1';
  function listarPaper() {
    try { const raw = w.localStorage?.getItem(K_PAPER); const arr = JSON.parse(raw || '[]'); return Array.isArray(arr) ? arr : []; } catch (_) { return []; }
  }
  function salvarPaper(lista) {
    try { w.localStorage?.setItem(K_PAPER, JSON.stringify((lista || []).slice(0, 60))); } catch (_) {}
  }
  function adicionarPaper({ ticker, dir = 'buy', entrada, stop, alvo, qtd = 100, estrategia = 'Setup' }) {
    const item = {
      id: 'pp-' + Date.now().toString(36),
      em: new Date().toISOString(),
      ticker: String(ticker || '').toUpperCase(),
      dir: dir === 'sell' ? 'sell' : 'buy',
      entrada: Number(entrada) || 0,
      stop: Number(stop) || 0,
      alvo: Number(alvo) || 0,
      qtd: Math.max(1, Number(qtd) || 100),
      estrategia: String(estrategia || 'Setup'),
      status: 'aberto',
    };
    const arr = [item, ...listarPaper()];
    salvarPaper(arr);
    return item;
  }
  function avaliarPaper(item, precoAtual, taxaBps = 5) {
    if (!item || !(precoAtual > 0) || !(item.entrada > 0)) return { status: item?.status || 'aberto', liquido: 0, retPct: 0 };
    const mult = item.dir === 'sell' ? -1 : 1;
    const bruto = (precoAtual - item.entrada) * mult * item.qtd;
    const custos = (item.entrada + precoAtual) * item.qtd * (taxaBps / 10000);
    const liquido = r2(bruto - custos);
    const retPct = r2((liquido / (item.entrada * item.qtd)) * 100);
    let status = item.status;
    if (status === 'aberto') {
      if (item.stop > 0 && ((mult > 0 && precoAtual <= item.stop) || (mult < 0 && precoAtual >= item.stop))) status = 'stop';
      else if (item.alvo > 0 && ((mult > 0 && precoAtual >= item.alvo) || (mult < 0 && precoAtual <= item.alvo))) status = 'alvo';
    }
    return { status, liquido, custos: r2(custos), retPct };
  }

  /* ==================== 5) PLACAR DE ALFA POR ESTRATÉGIA ==================== */
  function placarEstrategias(trades) {
    const mapa = new Map();
    for (const t of (Array.isArray(trades) ? trades : [])) {
      const pnl = Number(t?.res ?? t?.pnl ?? t?.pl);
      if (!Number.isFinite(pnl)) continue;
      const nome = String(t.est || t.setup || t.estrategia || 'Sem estratégia').trim() || 'Sem estratégia';
      if (!mapa.has(nome)) mapa.set(nome, { nome, n: 0, wins: 0, ganhos: 0, perdas: 0 });
      const g = mapa.get(nome);
      g.n++;
      if (pnl > 0) { g.wins++; g.ganhos += pnl; } else if (pnl < 0) g.perdas += Math.abs(pnl);
    }
    return [...mapa.values()].map((g) => {
      const liquido = r2(g.ganhos - g.perdas);
      const winRate = r2((g.wins / g.n) * 100);
      const pf = g.perdas > 0 ? r2(g.ganhos / g.perdas) : (g.ganhos > 0 ? 9.99 : 0);
      const exp = r2(liquido / g.n);
      const veredito = g.n < 3 ? 'Amostra pequena' : (exp > 0 && pf >= 1.3) ? 'Manter / Escalar' : exp >= 0 ? 'Ajustar alvo/stop' : 'Desligar neste regime';
      return { ...g, liquido, winRate, pf, expectancia: exp, veredito };
    }).sort((a, b) => b.expectancia - a.expectancia);
  }

  /* ==================== 6) BLACK-SCHOLES + GREGAS (QUANTLIB LIGHT) ==================== */
  function normCdf(x) {
    const a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741, a4 = -1.453152027, a5 = 1.061405429, p = 0.3275911;
    const sign = x < 0 ? -1 : 1;
    const ax = Math.abs(x) / Math.SQRT2;
    const t = 1 / (1 + p * ax);
    const y = 1 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-ax * ax);
    return 0.5 * (1 + sign * y);
  }
  function normPdf(x) { return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI); }

  function blackScholes({ tipo = 'call', S, K, dias = 21, base = 'corridos', r = 0.1375, sigma = 0.35, hv = null }) {
    const baseDias = base === 'uteis' ? 252 : 365;
    const s = Number(S), k = Number(K), T = Math.max(1 / baseDias, Number(dias) / baseDias), v = Math.max(0.01, Number(sigma));
    if (!(s > 0) || !(k > 0)) return null;
    const sqrtT = Math.sqrt(T);
    const d1 = (Math.log(s / k) + (r + 0.5 * v * v) * T) / (v * sqrtT);
    const d2 = d1 - v * sqrtT;
    const ehPut = String(tipo).toLowerCase() === 'put';
    const preco = ehPut ? k * Math.exp(-r * T) * normCdf(-d2) - s * normCdf(-d1) : s * normCdf(d1) - k * Math.exp(-r * T) * normCdf(d2);
    const delta = ehPut ? normCdf(d1) - 1 : normCdf(d1);
    const gamma = normPdf(d1) / (s * v * sqrtT);
    const vega = (s * normPdf(d1) * sqrtT) / 100; // por +1 p.p. de IV
    const thetaAnual = ehPut
      ? -(s * normPdf(d1) * v) / (2 * sqrtT) + r * k * Math.exp(-r * T) * normCdf(-d2)
      : -(s * normPdf(d1) * v) / (2 * sqrtT) - r * k * Math.exp(-r * T) * normCdf(d2);
    const thetaDia = thetaAnual / baseDias;
    const leituraIv = hv != null && Number(hv) > 0
      ? (v > Number(hv) * 1.15 ? 'IV cara vs HV (favorece venda/trava)' : v < Number(hv) * 0.85 ? 'IV barata vs HV (favorece compra)' : 'IV justa vs HV')
      : 'Compare IV com a volatilidade histórica (HV20).';
    return {
      tipo: ehPut ? 'put' : 'call', preco: r4(preco), delta: r4(delta), gamma: r4(gamma), thetaDia: r4(thetaDia), vega: r4(vega),
      leituraIv, baseDias, convencaoTempo: baseDias === 252 ? 'dias_uteis_252' : 'dias_corridos_365'
    };
  }

  /* ==================== UI MODAL INTEGRADO (MESA QUANT LAB) ==================== */
  const d = w.document;
  if (d && d.addEventListener) {
    function abrirLab(aba = 'tearsheet') {
      d.getElementById('dt1363-quant-modal')?.remove();
      const wrap = d.createElement('div');
      wrap.id = 'dt1363-quant-modal';
      wrap.style.cssText = 'position:fixed;inset:0;z-index:9610;background:rgba(4,7,13,.84);backdrop-filter:blur(8px);display:grid;place-items:center;padding:14px';
      const st = w.S || (typeof S !== 'undefined' ? S : {});
      const trades = Array.isArray(st?.trades) ? st.trades : (Array.isArray(st?.ops) ? st.ops : []);
      /* v1434: posições em reais do motor único de risco (pfCalc converte o dólar); carCalc fica de reserva. */
      const RC = w.DiarioRiscoCarteira;
      const posRC = RC?.posAtual?.() || [];
      const calc = !posRC.length && typeof w.carCalc === 'function' ? w.carCalc() : null;
      const pos = posRC.length ? posRC : [...(calc?.BR?.pos || []), ...(calc?.US?.pos || [])];
      /* v1452: precedente próprio do Quant — os maiores ativos da carteira, do mesmo registro da Máquina do Tempo. */
      const tksQuant = pos.slice().sort((a, b) => (Number(b.v ?? b.valor) || 0) - (Number(a.v ?? a.valor) || 0)).map((p) => String(p.tk || p.ticker || '').toUpperCase().replace(/\.SA$/, '')).filter(Boolean);
      const precQuant = aba === 'stress' && tksQuant.length ? (w.DiarioCentralUI?.htmlPrecedentes?.(tksQuant.slice(0, 10), { modulo: 'quant', titulo: 'Já aconteceu antes? (seus ativos em crises parecidas)', vazio: 'Nenhum ativo da carteira foi investigado na Máquina do Tempo ainda. A investigação mostra como cada um reagiu a acontecimentos parecidos.' }) || '') : '';
      const ts = calcularTearsheet(trades, Number(st?.cap || 50000));
      const riscoRC = RC?.ultimo?.() || null;
      const crises = RC?.ultimoEstresse?.() || null;
      const stress = calcularStressECvar(pos, riscoRC?.retornos || []);
      const alfa = placarEstrategias(trades);
      const papers = listarPaper();
      const bsDef = blackScholes({ tipo: 'call', S: 38, K: 40, dias: 21, sigma: 0.35, hv: 0.28 });

      const bodyHtml = aba === 'tearsheet'
        ? (ts
          ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-bottom:12px">
              ${[['Retorno', fmtPct(ts.retTotalPct)], ['Sharpe', ts.sharpe ?? 'faltam dias'], ['Sortino', ts.sortino ?? 'faltam dias'], ['Calmar', ts.calmar ?? 'falta 1 ano'], ['Max DD', fmtPct(ts.maxDdPct)], ['Profit Factor', ts.profitFactor], ['Acerto', fmtPct(ts.winRate, false)], ['Expectância', fmtBrl(ts.expectancia)]].map(([k, v]) => `<div style="padding:10px;border-radius:10px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08)"><div style="font-size:11px;color:#94A3B8">${k}</div><b style="font-size:16px">${v}</b></div>`).join('')}
            </div>
            <h4 style="margin:10px 0 6px;font-size:13px;color:var(--gf-amb-tx,#FDE68A)">📊 Placar de Alfa por Estratégia</h4>
            <div style="overflow:auto"><table style="width:100%;font-size:12.5px"><thead><tr><th style="text-align:left">Estratégia</th><th style="text-align:right">Trades</th><th style="text-align:right">Acerto</th><th style="text-align:right">PF</th><th style="text-align:right">Expectância</th><th style="text-align:left">Veredito</th></tr></thead><tbody>${alfa.map((a) => `<tr><td>${a.nome}</td><td style="text-align:right">${a.n}</td><td style="text-align:right">${a.winRate}%</td><td style="text-align:right">${a.pf}</td><td style="text-align:right">${fmtBrl(a.expectancia)}</td><td>${a.veredito}</td></tr>`).join('')}</tbody></table></div>`
          : '<p style="color:#94A3B8">Registre trades encerrados no Diário para gerar o Tearsheet QuantStats e o Placar de Alfa.</p>')
        : aba === 'stress'
        ? `<p style="font-size:13px;color:#94A3B8;margin-bottom:10px">Patrimônio mapeado na Carteira: <b style="color:#F8FAFC">${fmtBrl(stress.total)}</b></p>
           ${stress.var95 != null ? `<p style="font-size:13px;color:#94A3B8;margin-bottom:10px">Perda provável em 1 dia (95%): <b style="color:#F87171">${fmtPct(stress.var95)}</b> · média nos 5% piores dias: <b style="color:#F87171">${fmtPct(stress.cvar95)}</b><br><small>${riscoRC.amostra} pregões até ${String(riscoRC.ate).split('-').reverse().join('/')}, cobrindo ${String(riscoRC.coberturaPct).replace('.', ',')}% do valor. Mesmo cálculo do cartão de risco do Início.</small></p>` : '<p style="font-size:12.5px;color:#94A3B8;margin-bottom:10px">Perda provável em 1 dia: toque em "Calcular risco da carteira" no Início para ver com o histórico real.</p>'}
           <h4 style="margin:10px 0 6px;font-size:13px;color:var(--gf-amb-tx,#FDE68A)">Crises reais (preços históricos)</h4>
           ${crises ? `<div style="display:grid;gap:8px">${crises.cenarios.map((c) => `<div style="padding:10px 12px;border-radius:10px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08)"><div style="display:flex;justify-content:space-between;gap:8px"><b>${esc(c.nome)}</b>${c.pct == null ? '<span style="color:#94A3B8">sem preço histórico dos seus ativos</span>' : `<b style="color:${c.pct < 0 ? '#F87171' : '#34D399'}">${fmtBrl(c.valor)} (${fmtPct(c.pct)})</b>`}</div><small style="color:#94A3B8">${c.ibovPct != null ? 'Ibovespa ' + fmtPct(c.ibovPct) + ' · ' : ''}cobre ${String(c.coberturaPct).replace('.', ',')}% do valor${c.semDado.length ? ' · sem dado: ' + esc(c.semDado.slice(0, 5).join(', ')) : ''}</small></div>`).join('')}</div>
              <p style="font-size:11.5px;color:#94A3B8;margin-top:6px">Fechamentos reais (Yahoo Finance via Cloudflare). Só entram ativos que já tinham preço na época, sem estimativa para os demais.</p>`
             : `<button type="button" class="btn s" data-ql-crises="1" style="min-height:40px">Testar crises reais</button><p style="font-size:12px;color:#94A3B8;margin-top:6px">Aplica à carteira de hoje a queda real de cada ativo em 2008, Joesley Day, Covid e fim de 2024.</p>`}
           ${precQuant}
           <h4 style="margin:14px 0 6px;font-size:13px;color:var(--gf-amb-tx,#FDE68A)">Cenários hipotéticos (choque fixo por classe)</h4>
           <div style="display:grid;gap:8px">${stress.cenarios.map((c) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-radius:10px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08)"><span><b>${c.nome}</b></span><b style="color:${c.impacto < 0 ? '#F87171' : '#34D399'}">${fmtBrl(c.impacto)} (${fmtPct(c.impactoPct)})</b></div>`).join('')}</div>
           <p style="font-size:11.5px;color:#94A3B8;margin-top:6px">Choques fixos por classe de ativo, iguais para todos os ativos da mesma classe. Servem de referência rápida; as crises reais acima usam os preços de cada ativo.</p>`
        : aba === 'bs'
        ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(115px,1fr));gap:8px;margin-bottom:10px">
            <label style="font-size:11.5px;color:#94A3B8">Tipo<select id="ql-tp" style="width:100%;margin-top:4px"><option value="call">Call</option><option value="put">Put</option></select></label>
            <label style="font-size:11.5px;color:#94A3B8">Ativo (R$)<input id="ql-s" type="number" step="0.1" value="38" style="width:100%;margin-top:4px"/></label>
            <label style="font-size:11.5px;color:#94A3B8">Strike (R$)<input id="ql-k" type="number" step="0.1" value="40" style="width:100%;margin-top:4px"/></label>
            <label style="font-size:11.5px;color:#94A3B8">Dias corridos (DTE)<input id="ql-d" type="number" value="21" style="width:100%;margin-top:4px"/></label>
            <label style="font-size:11.5px;color:#94A3B8">IV (%)<input id="ql-iv" type="number" value="35" style="width:100%;margin-top:4px"/></label>
            <label style="font-size:11.5px;color:#94A3B8">HV20 (%)<input id="ql-hv" type="number" value="28" style="width:100%;margin-top:4px"/></label>
          </div>
          <div id="ql-bs-out" style="padding:12px;border-radius:12px;background:rgba(245,158,11,.1);border:1px solid rgba(245,158,11,.35);font-size:13px">Preço justo: <b>R$ ${bsDef.preco}</b> · Delta <b>${bsDef.delta}</b> · Theta/dia <b>${bsDef.thetaDia}</b> · Vega <b>${bsDef.vega}</b><div style="margin-top:4px;color:var(--gf-amb-tx,#FDE68A)">${bsDef.leituraIv}</div></div>`
        : aba === 'backtest'
        ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px;margin-bottom:10px">
            <label style="font-size:11.5px;color:#94A3B8">Ativo (B3/EUA)<input id="ql-bt-tk" type="text" value="PETR4" maxlength="10" style="width:100%;margin-top:4px;text-transform:uppercase"/></label>
            <label style="font-size:11.5px;color:#94A3B8">Estratégia<select id="ql-bt-est" style="width:100%;margin-top:4px"><option value="cruzamento_mm">Cruzamento MM 9×21</option><option value="rsi_reversao">RSI 14 Reversão (Wilder)</option><option value="rompimento_20">Rompimento 20p</option><option value="pullback_mm20">Pullback MM20</option></select></label>
            <label style="font-size:11.5px;color:#94A3B8">Capital (R$)<input id="ql-bt-cap" type="number" value="20000" style="width:100%;margin-top:4px"/></label>
            <div style="display:flex;align-items:flex-end"><button type="button" id="ql-bt-run" class="btn" style="width:100%;min-height:36px">Rodar OOS</button></div>
          </div>
          <p style="font-size:11.5px;color:#94A3B8;margin:0 0 10px">Execução sem look-ahead (abertura da barra seguinte) · Custo líquido padrão <b>20 bps</b> (emolumentos + slippage + spread) · Validação Out-Of-Sample nos <b>30% finais</b>.</p>
          <div id="ql-bt-out" style="padding:12px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.10);font-size:12.5px;color:#CBD5E1">Digite um ticker e clique em <b>Rodar OOS</b> para testar a estratégia sobre candles reais.</div>`
        : `<p style="font-size:12.5px;color:#94A3B8;margin-bottom:8px">Operações simuladas em execução seca (com emolumentos + slippage):</p>
           ${papers.length ? papers.map((p) => `<div style="display:flex;justify-content:space-between;padding:8px 10px;border-radius:10px;background:rgba(255,255,255,.04);margin-bottom:6px;font-size:12.5px"><span><b>${p.ticker}</b> · ${p.dir.toUpperCase()} · Ent ${p.entrada} / Stop ${p.stop} / Alvo ${p.alvo}</span><span style="color:var(--gf-amb-tx,#FDE68A)">${p.status}</span></div>`).join('') : '<p style="color:#94A3B8">Nenhum paper trade salvo ainda.</p>'}`;

      wrap.innerHTML = `<div style="width:min(760px,100%);max-height:90vh;overflow:auto;background:linear-gradient(180deg,rgb(var(--gf-nv3,22 30 46)/1),rgb(var(--gf-nv2,12 17 28)/1));border:1px solid rgba(255,255,255,.12);border-radius:18px;padding:16px;color:#F8FAFC">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px">
          <b style="font-size:16px">🧪 Mesa Quant Lab · Ferramentas Institucionais</b>
          <button type="button" id="ql-x" class="btn s" style="min-height:32px;padding:4px 10px">✕</button>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px">
          ${[['tearsheet', '📊 QuantStats & Alfa'], ['backtest', '🔁 Backtest OOS'], ['stress', '💥 Stress Test Carteira'], ['bs', '⚙️ Black-Scholes Opções'], ['paper', '🧪 Paper Trade']].map(([k, l]) => `<button type="button" data-ql-aba="${k}" class="btn s" style="${aba === k ? 'background:rgba(245,158,11,.18);border-color:rgba(245,158,11,.55);color:var(--gf-amb-tx,#FDE68A)' : ''}">${l}</button>`).join('')}
        </div>
        ${bodyHtml}
      </div>`;
      d.body.appendChild(wrap);
      const ctrlCrises = new AbortController();
      wrap.addEventListener('click', (e) => {
        if (e.target === wrap || e.target.id === 'ql-x') { ctrlCrises.abort(); wrap.remove(); return; }
        const cr = e.target.closest?.('[data-ql-crises]');
        if (cr && RC?.testarCrises) {
          cr.disabled = true; cr.textContent = 'Buscando os preços das crises…';
          RC.testarCrises(undefined, { signal: ctrlCrises.signal })
            .then(() => { if (!ctrlCrises.signal.aborted && wrap.isConnected) abrirLab('stress'); })
            .catch(() => { if (wrap.isConnected) { cr.disabled = false; cr.textContent = 'Tentar de novo'; } });
          return;
        }
        const ab = e.target.closest?.('[data-ql-aba]');
        if (ab) abrirLab(ab.dataset.qlAba);
      });
      if (aba === 'backtest') {
        const btnRun = wrap.querySelector('#ql-bt-run');
        const outEl = wrap.querySelector('#ql-bt-out');
        if (btnRun && outEl) {
          btnRun.addEventListener('click', async () => {
            const tk = String(wrap.querySelector('#ql-bt-tk')?.value || 'PETR4').trim().toUpperCase();
            const estrategia = wrap.querySelector('#ql-bt-est')?.value || 'cruzamento_mm';
            const capital = Number(wrap.querySelector('#ql-bt-cap')?.value) || 20000;
            btnRun.disabled = true; btnRun.textContent = 'Calculando…';
            outEl.innerHTML = 'Buscando candles reais de <b>' + esc(tk) + '</b>…';
            try {
              const url = 'https://diario-trader.lucianosilva43567.workers.dev/v1/candles?ticker=' + encodeURIComponent(tk) + '&range=2y';
              const resp = await fetch(url);
              const json = await resp.json();
              const raw = Array.isArray(json?.candles) ? json.candles : Array.isArray(json) ? json : [];
              const res = rodarBacktest(raw, { estrategia, capital });
              if (!res) {
                outEl.innerHTML = '<span style="color:#F87171">Série insuficiente para rodar o backtest de ' + esc(tk) + ' (mínimo 30 pregões).</span>';
              } else {
                const oosCor = res.oos.retornoLiquidoPct >= 0 ? '#34D399' : '#F87171';
                outEl.innerHTML =
                  '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:8px;margin-bottom:10px">' +
                  [['Retorno Líquido', fmtPct(res.retornoLiquidoPct)], ['Acerto Total', fmtPct(res.winRate, false)], ['Max DD', fmtPct(res.maxDdPct)], ['Trades', res.nTrades], ['Custos (' + res.custoTotalBps + ' bps)', fmtBrl(res.totalCustos)], ['Execução', 'Abertura t+1']].map(([k, v]) => '<div style="padding:8px;border-radius:8px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08)"><div style="font-size:10.5px;color:#94A3B8">' + k + '</div><b style="font-size:14px">' + v + '</b></div>').join('') +
                  '</div>' +
                  '<div style="padding:10px;border-radius:10px;background:rgba(245,158,11,.10);border:1px solid rgba(245,158,11,.35)"><b>Validação Out-Of-Sample (30% finais' + (res.oos.inicio ? ' · desde ' + esc(res.oos.inicio) : '') + '):</b> ' +
                  '<span style="color:' + oosCor + ';font-weight:700">' + fmtPct(res.oos.retornoLiquidoPct) + '</span> · ' + res.oos.nTrades + ' trade(s) · Acerto <b>' + fmtPct(res.oos.winRate, false) + '</b></div>';
              }
            } catch (_) {
              outEl.innerHTML = '<span style="color:#F87171">Não foi possível carregar candles de ' + esc(tk) + ' agora.</span>';
            } finally {
              btnRun.disabled = false; btnRun.textContent = 'Rodar OOS';
            }
          });
        }
      }
      if (aba === 'bs') {
        const recalc = () => {
          const out = wrap.querySelector('#ql-bs-out');
          const res = blackScholes({
            tipo: wrap.querySelector('#ql-tp').value,
            S: Number(wrap.querySelector('#ql-s').value),
            K: Number(wrap.querySelector('#ql-k').value),
            dias: Number(wrap.querySelector('#ql-d').value),
            sigma: Number(wrap.querySelector('#ql-iv').value) / 100,
            hv: Number(wrap.querySelector('#ql-hv').value) / 100,
          });
          if (res && out) out.innerHTML = `Preço justo: <b>R$ ${res.preco}</b> · Delta <b>${res.delta}</b> · Gamma <b>${res.gamma}</b> · Theta/dia <b>${res.thetaDia}</b> · Vega <b>${res.vega}</b><div style="margin-top:4px;color:var(--gf-amb-tx,#FDE68A)">${res.leituraIv}</div>`;
        };
        wrap.querySelectorAll('input,select').forEach((el) => el.addEventListener('input', recalc));
      }
    }

    function montarBotaoLab() {
      const app = d.querySelector('#app:not(.v503-fantasma)');
      if (!app || app.querySelector('[data-open-ql1363]')) return;
      const alvo = app.querySelector('.pf .pftabs, #ap-root .rtq-tabs')
        || [...app.querySelectorAll('.v4-tabs')].find((el) => !el.closest('#v4-subnav'));
      if (!alvo) return;
      const bt = d.createElement('button');
      bt.type = 'button';
      bt.className = 'btn s';
      bt.dataset.openQl1363 = '1';
      bt.style.cssText = 'margin:6px 0 10px;background:rgba(245,158,11,.12);border:1px solid rgba(245,158,11,.42);color:#FDE68A;font-size:12px;min-height:34px;padding:4px 12px';
      bt.textContent = '🧪 Mesa Quant Lab (QuantStats · Stress Test · Black-Scholes · Paper)';
      alvo.insertAdjacentElement('afterend', bt);
    }

    d.addEventListener('click', (e) => {
      if (e.target?.closest?.('[data-open-ql1363]')) { e.preventDefault(); abrirLab('tearsheet'); }
    });
    d.addEventListener('diario:render', () => montarBotaoLab()); // v1723: no mesmo desenho; um quadro depois, piscava
  }

  return Object.freeze({
    versao: 1363,
    calcularTearsheet,
    rodarBacktest,
    calcularStressECvar,
    listarPaper,
    adicionarPaper,
    avaliarPaper,
    placarEstrategias,
    blackScholes,
  });
});
