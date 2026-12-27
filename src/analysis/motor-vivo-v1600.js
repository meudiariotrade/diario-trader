/* v1600 — Research > Técnico: Motor Vivo (Oportunidades + Central do Motor)
 * - Duas visões limpas e alternáveis (sem empilhar telas): Oportunidades | Central do Motor | Scanner Clássico.
 * - Compra (Long) e Venda (Short) com as 10 estratégias canônicas (estrategias-canonicas-v1585.js)
 *   + mecânicas de Price Action (Pin Bar, Engolfo, Armadilha Spring/Upthrust, Bipolaridade),
 *   filtro Anti-FOMO 2σ ("Vela Amarela") e hierarquia 1D (T1/T2/T3 a favor vs. 1 alvo repique contra).
 * - Disparo automático de sinais confirmados (A+/A, sem conflito, não esticado) para
 *   Teses & Quant > Swing e Teses & Quant > Opções (via DiarioResearchTeses.guardarSinaisTecnico).
 * - Cotações ao vivo reaproveitando Profit, Binance WS, Finnhub e cache do app. Zero Supabase.
 * - v1640 (ideias do ChiuAlgo): Grade ao vivo de 4/6/9 gráficos, Placar dos sinais por tempo gráfico e,
 *   na Central, plano do sinal com Monte Carlo do preço e estatística histórica do sinal (tudo no aparelho).
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioMotorVivo = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';

  const VERSAO = 'v1600';

  const ESTRATEGIAS_META = Object.freeze([
    { id: 'tchacabum', nome: 'Tchacabum', curto: 'MMA21' },
    { id: 'pisani', nome: 'Mário Pisani', curto: 'Pivô/PB' },
    { id: 'minervini_sepa', nome: 'Minervini SEPA', curto: 'SEPA' },
    { id: 'oneil_canslim', nome: "O'Neil CAN SLIM", curto: 'CANSLIM' },
    { id: 'pring_kst', nome: 'Martin Pring KST', curto: 'KST' },
    { id: 'pocket_pivot', nome: 'Pocket Pivot', curto: 'PP' },
    { id: 'bollinger_squeeze', nome: 'Bollinger Squeeze', curto: 'BB/Sqz' },
    { id: 'weinstein_stage', nome: 'Weinstein MM30S', curto: 'Estágio' },
    { id: 'darvas_box', nome: 'Nicolas Darvas (caixa)', curto: 'Darvas' },
    { id: 'larry_williams', nome: 'Larry Williams', curto: 'Larry W.' }
  ]);

  const MODULOS_NEURAIS = Object.freeze([
    { id: 'canalA', label: '01 · Zonas / BB', sub: 'bordas e desvio' },
    { id: 'canalB', label: '02 · Tendência', sub: 'MM200 / fluxo' },
    { id: 'zonas1d', label: '03 · 1D / 1S', sub: 'hierarquia' },
    { id: 'nuvem', label: '04 · Anti-FOMO', sub: 'filtro 2σ' },
    { id: 'momento', label: '05 · Momento', sub: 'IFR / aceleração' },
    { id: 'conv', label: '06 · Convergência', sub: 'MACD / cruzam.' },
    { id: 'forca', label: '07 · Força', sub: 'volume / OBV' },
    { id: 'canon', label: '08 · Canônicas', sub: '10 estratégias' }
  ]);

  const ST = {
    modo: 'oportunidades', // 'oportunidades' | 'central' | 'classico'
    dirFiltro: 'todos',    // 'todos' | 'buy' | 'sell' | 'conflito'
    notaFiltro: 'todas',   // 'todas' | 'aplus' | 'a' | 'confirmadas'
    estFiltro: 'todas',
    busca: '',
    focoKey: '',
    roleta: true,
    pausado: false,
    _roletaTimer: 0,
    _log: [],
    _despachados: new Set(),
    _market: '',
    _ultimaSyncEm: '',
    // v1640
    gradeN: 6,
    mcH: 48,
    mcModo: 'regime',
    esH: 10,
    _fonte: null,
    _velas: new Map(),
    _pedindo: new Set(),
    _calc: new Map(),
    _placarConferido: '',
    _conferindo: false,
    _conferirMsg: ''
  };

  const E = x => String(x ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
  const num = v => (v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v))) ? Number(v) : null;
  const fmt = (v, n = 2) => {
    const x = num(v);
    return x === null ? '—' : x.toLocaleString('pt-BR', { minimumFractionDigits: n, maximumFractionDigits: n });
  };
  const fmtPct = v => {
    const x = num(v);
    if (x === null) return '—';
    return (x > 0 ? '+' : '') + x.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%';
  };
  const horaAgora = () => {
    const d = new Date();
    return [d.getHours(), d.getMinutes(), d.getSeconds()].map(n => String(n).padStart(2, '0')).join(':');
  };

  function normCandle(c) {
    if (!c) return null;
    if (Array.isArray(c)) {
      const o = num(c[1]), h = num(c[2]), l = num(c[3]), cl = num(c[4]), v = num(c[5]) ?? 0;
      return (o !== null && h !== null && l !== null && cl !== null) ? { t: c[0], o, h, l, c: cl, v } : null;
    }
    const o = num(c.o ?? c.open), h = num(c.h ?? c.high), l = num(c.l ?? c.low), cl = num(c.c ?? c.close), v = num(c.v ?? c.volume) ?? 0;
    return (o !== null && h !== null && l !== null && cl !== null) ? { t: c.t ?? c.time, o, h, l, c: cl, v } : null;
  }

  function sma(arr, n) {
    if (arr.length < n) return null;
    let s = 0;
    for (let i = arr.length - n; i < arr.length; i++) s += arr[i];
    return s / n;
  }

  function stdev(arr, n, media) {
    if (arr.length < n) return null;
    let s = 0;
    for (let i = arr.length - n; i < arr.length; i++) {
      const d = arr[i] - media;
      s += d * d;
    }
    return Math.sqrt(s / n);
  }

  /* ---------- 1. Price Action determinístico (Compra & Venda) ---------- */
  function detectarPriceAction(rawCandles) {
    const empty = {
      compra: [], venda: [],
      pinBarCompra: false, pinBarVenda: false,
      engolfoAlta: false, engolfoBaixa: false,
      armadilhaSpring: false, armadilhaUpthrust: false,
      bipolaridadeAlta: false, bipolaridadeBaixa: false
    };
    const cs = (Array.isArray(rawCandles) ? rawCandles : []).map(normCandle).filter(Boolean);
    if (cs.length < 6) return empty;
    const u = cs[cs.length - 1];
    const p = cs[cs.length - 2];
    const rangeU = Math.max(u.h - u.l, 1e-9);
    const corpoU = Math.abs(u.c - u.o);
    const corpoP = Math.abs(p.c - p.o);
    const pavioInf = Math.min(u.o, u.c) - u.l;
    const pavioSup = u.h - Math.max(u.o, u.c);

    // Pin Bar (Martelo / Estrela Cadente)
    const pinBarCompra = corpoU <= rangeU * 0.35 && pavioInf >= Math.max(corpoU * 2, rangeU * 0.55) && u.c >= u.l + rangeU * 0.6;
    const pinBarVenda = corpoU <= rangeU * 0.35 && pavioSup >= Math.max(corpoU * 2, rangeU * 0.55) && u.c <= u.h - rangeU * 0.6;

    // Engolfo de alta / baixa
    const engolfoAlta = p.c < p.o && u.c > u.o && corpoU > corpoP * 1.05 && u.c >= p.o && u.o <= p.c;
    const engolfoBaixa = p.c > p.o && u.c < u.o && corpoU > corpoP * 1.05 && u.c <= p.o && u.o >= p.c;

    // Armadilha (Spring / Upthrust) sobre últimos 20 candles (excluindo atual)
    const win = cs.slice(Math.max(0, cs.length - 21), cs.length - 1);
    let armadilhaSpring = false, armadilhaUpthrust = false;
    let bipolaridadeAlta = false, bipolaridadeBaixa = false;
    if (win.length >= 10) {
      const fundo = Math.min(...win.map(x => x.l));
      const topo = Math.max(...win.map(x => x.h));
      armadilhaSpring = u.l < fundo && u.c > fundo && u.c >= u.o;
      armadilhaUpthrust = u.h > topo && u.c < topo && u.c <= u.o;

      // Bipolaridade + respiro: preço cruza nível de referência e segura acima/abaixo com vela de rejeição
      const refAlta = Math.max(...win.slice(0, Math.floor(win.length * 0.7)).map(x => x.h));
      const refBaixa = Math.min(...win.slice(0, Math.floor(win.length * 0.7)).map(x => x.l));
      const tolAlta = refAlta * 0.012;
      const tolBaixa = refBaixa * 0.012;
      bipolaridadeAlta = u.l <= refAlta + tolAlta && u.l >= refAlta - tolAlta && u.c > refAlta && u.c >= u.o;
      bipolaridadeBaixa = u.h >= refBaixa - tolBaixa && u.h <= refBaixa + tolBaixa && u.c < refBaixa && u.c <= u.o;
    }

    const compra = [];
    const venda = [];
    if (pinBarCompra) compra.push('Pin Bar fundo');
    if (engolfoAlta) compra.push('Engolfo de alta');
    if (armadilhaSpring) compra.push('Armadilha (Spring)');
    if (bipolaridadeAlta) compra.push('Bipolaridade + respiro');

    if (pinBarVenda) venda.push('Pin Bar topo');
    if (engolfoBaixa) venda.push('Engolfo de baixa');
    if (armadilhaUpthrust) venda.push('Armadilha (Upthrust)');
    if (bipolaridadeBaixa) venda.push('Bipolaridade (resist.)');

    return {
      compra, venda,
      pinBarCompra, pinBarVenda,
      engolfoAlta, engolfoBaixa,
      armadilhaSpring, armadilhaUpthrust,
      bipolaridadeAlta, bipolaridadeBaixa
    };
  }

  /* ---------- 2. Filtro Anti-FOMO ("Vela Amarela" 2σ) ---------- */
  function avaliarAntiFomo(rawCandles, dir) {
    const cs = (Array.isArray(rawCandles) ? rawCandles : []).map(normCandle).filter(Boolean);
    if (cs.length < 20) return { esticado: false, direcaoEsticado: null, motivo: '', pctB: null, distMm20Pct: null };
    const closes = cs.map(x => x.c);
    const m20 = sma(closes, 20);
    const sd = stdev(closes, 20, m20);
    if (m20 === null || sd === null || sd === 0) {
      return { esticado: false, direcaoEsticado: null, motivo: '', pctB: null, distMm20Pct: null };
    }
    const sup = m20 + 2 * sd;
    const inf = m20 - 2 * sd;
    const last = closes[closes.length - 1];
    const pctB = (last - inf) / (sup - inf);
    const distMm20Pct = ((last - m20) / m20) * 100;

    if (dir === 'buy' && (last > sup || pctB > 1.02 || distMm20Pct > 9)) {
      return {
        esticado: true,
        direcaoEsticado: 'alta',
        pctB: Number(pctB.toFixed(2)),
        distMm20Pct: Number(distMm20Pct.toFixed(2)),
        motivo: 'Vela amarela (+2σ): esticado acima da banda. Aguarde respiro.'
      };
    }
    if (dir === 'sell' && (last < inf || pctB < -0.02 || distMm20Pct < -9)) {
      return {
        esticado: true,
        direcaoEsticado: 'baixa',
        pctB: Number(pctB.toFixed(2)),
        distMm20Pct: Number(distMm20Pct.toFixed(2)),
        motivo: 'Vela amarela (−2σ): esticado abaixo da banda. Não venda no fundo.'
      };
    }
    return {
      esticado: false,
      direcaoEsticado: null,
      pctB: Number(pctB.toFixed(2)),
      distMm20Pct: Number(distMm20Pct.toFixed(2)),
      motivo: ''
    };
  }

  /* ---------- 3. Hierarquia 1D (3 alvos a favor vs. 1 alvo repique contra) ---------- */
  function avaliarHierarquiaAlvos(sig, dir, trend1d) {
    const pl = sig?.plan || {};
    const entry = num(pl.entry ?? sig?.price);
    const stop = num(pl.stop);
    const t1 = num(pl.target1);
    const t2 = num(pl.target2a ?? pl.target2);
    const t3 = num(pl.target3) ?? (entry !== null && stop !== null ? entry + (dir === 'sell' ? -1 : 1) * Math.abs(entry - stop) * 3 : null);
    const aFavor1D = trend1d === 'neutro' || !trend1d ? true : (dir === 'buy' ? trend1d === 'alta' : trend1d === 'baixa');

    if (!aFavor1D) {
      return {
        aFavor1D: false,
        modoAlvo: '1_ALVO_REPIQUE',
        label: 'Contra o 1D · 1 alvo (repique)',
        alvos: t1 !== null ? [{ tag: 'T1', valor: t1 }] : []
      };
    }
    const alvos = [];
    if (t1 !== null) alvos.push({ tag: 'T1', valor: t1 });
    if (t2 !== null) alvos.push({ tag: 'T2', valor: t2 });
    if (t3 !== null && (alvos.length < 3)) alvos.push({ tag: 'T3', valor: t3 });
    return {
      aFavor1D: true,
      modoAlvo: '3_ALVOS',
      label: 'A favor do 1D · plano completo',
      alvos
    };
  }

  function inferirTrend1D(row) {
    const b = row?.buy, s = row?.sell;
    if (b?.mtf === true || b?.regime === 'tendencia_alta' || (b?.flags || []).some(f => /acima da mm200|alta/i.test(String(f)))) return 'alta';
    if (s?.mtf === true || s?.regime === 'tendencia_baixa' || (s?.flags || []).some(f => /abaixo da mm200|baixa/i.test(String(f)))) return 'baixa';
    const bs = num(b?.score) ?? 0, ss = num(s?.score) ?? 0;
    if (bs >= ss + 1.5) return 'alta';
    if (ss >= bs + 1.5) return 'baixa';
    return 'neutro';
  }

  // v1652: ações da B3 e dos EUA usam o preço único do app (DiarioPreco: Profit fresco → o mais novo entre
  // Profit salvo, Cotações e a rota pública), o mesmo do gráfico, Ranking, Research e Carteira.
  const CRIPTO = /^(BTC|ETH|SOL|BNB|XRP|ADA|DOGE|LTC|DOT|AVAX|LINK|MATIC|TRX|SHIB)(USDT?|BRL)?$/;
  function precoUnico(tk) {
    if (!tk || CRIPTO.test(tk) || /USDT$/.test(tk) || /^(WIN|WDO|IND|DOL)/.test(tk)) return null;
    const mk = /^[A-Z][A-Z0-9]{3}\d{1,2}[A-Z]?$/.test(tk) ? 'BR' : /^[A-Z]{1,5}(\.[A-Z])?$/.test(tk) ? 'US' : '';
    if (!mk) return null;
    try { const q = w.DiarioPreco?.get?.(tk, mk); return q && num(q.px) > 0 ? { px: Number(q.px), src: q.fonte === 'Profit' ? 'Profit' : (q.fonte || 'Preço único'), at: q.at || null } : null; } catch (_) { return null; }
  }
  function precoVivo(ticker, fallback) {
    const tk = String(ticker || '').toUpperCase();
    const pu = precoUnico(tk); // v1652
    if (pu) return pu;
    try {
      const pf = w.CQ?.pf?.[tk]?.px ?? w.TRM?.TR?.profit?.[tk]?.px;
      if (num(pf) > 0) return { px: Number(pf), src: 'Profit' };
      const bn = w.TRM?.TR?.px?.[tk] ?? w.TRM?.TR?.px?.[tk + 'USDT'];
      if (num(bn) > 0) return { px: Number(bn), src: 'Binance' };
      const fh = w.TRM?.TR?.px?.['FH:' + tk];
      if (num(fh) > 0) return { px: Number(fh), src: 'Finnhub' };
      const cq = w.CQ?.d?.[tk]?.px ?? w.DiarioMarketData?.get?.(tk)?.px ?? w.DiarioMarketData?.get?.(tk)?.price; // v1652: o campo é px
      if (num(cq) > 0) return { px: Number(cq), src: 'Mercado' };
    } catch (_) {}
    return { px: num(fallback), src: 'Candle' };
  }

  /* ---------- 4. Constrói lista de Oportunidades (Compra + Venda + Conflito) ---------- */
  function classificarOportunidade(row, rawCandles, tf = '1d') {
    if (!row || !row.ticker) return null;
    const bScore = num(row.buy?.score) ?? 0;
    const sScore = num(row.sell?.score) ?? 0;
    const bValid = !!(row.buy?.valid && row.buy?.plan);
    const sValid = !!(row.sell?.valid && row.sell?.plan);
    if (!bValid && !sValid && bScore < 4 && sScore < 4) return null;

    // Canônicas já embutidas em row.manualV16 ou recalculadas se houver candles
    let canonPainel = Array.isArray(row.manualV16?.painel) ? row.manualV16.painel : [];
    if (!canonPainel.length && Array.isArray(rawCandles) && rawCandles.length >= 25 && w.DiarioEstrategiasCanonicas?.avaliarPainelCanonico) {
      try { canonPainel = w.DiarioEstrategiasCanonicas.avaliarPainelCanonico(rawCandles, { timeframe: tf }); } catch (_) {}
    }

    // v1640: o painel canônico devolve estado e direção em minúsculas ('acionado', 'compra'); a comparação antiga em
    // maiúsculas nunca casava, e as 8 estratégias não entravam na nota nem no filtro do Motor Vivo.
    const up = v => String(v || '').toUpperCase();
    const canonBuy = canonPainel.filter(x => x && up(x.direcao) === 'COMPRA' && (up(x.estado) === 'ACIONADO' || up(x.estado) === 'AGUARDANDO_GATILHO'));
    const canonSell = canonPainel.filter(x => x && up(x.direcao) === 'VENDA' && (up(x.estado) === 'ACIONADO' || up(x.estado) === 'AGUARDANDO_GATILHO'));
    const pa = Array.isArray(rawCandles) && rawCandles.length >= 6 ? detectarPriceAction(rawCandles) : { compra: [], venda: [] };

    // v1755: Larry Williams aparece na Central, mas não soma na nota: no teste com custos os padrões dele deram prejuízo.
    const soma = l => l.filter(x => (x.estrategiaId || x.id) !== 'larry_williams').length;
    const pesoBuy = bScore + soma(canonBuy) * 0.45 + pa.compra.length * 0.35;
    const pesoSell = sScore + soma(canonSell) * 0.45 + pa.venda.length * 0.35;
    const conflito = bValid && sValid && bScore >= 5 && sScore >= 5 && Math.abs(pesoBuy - pesoSell) < 1.2;

    const dir = pesoBuy >= pesoSell ? 'buy' : 'sell';
    const sig = dir === 'buy' ? row.buy : row.sell;
    const baseScore = dir === 'buy' ? bScore : sScore;
    const canonAtivas = dir === 'buy' ? canonBuy : canonSell;
    const paAtivos = dir === 'buy' ? pa.compra : pa.venda;
    const antiFomo = Array.isArray(rawCandles) && rawCandles.length >= 20
      ? avaliarAntiFomo(rawCandles, dir)
      : { esticado: false, direcaoEsticado: null, motivo: '', pctB: null, distMm20Pct: null };

    const trend1d = inferirTrend1D(row);
    const hier = avaliarHierarquiaAlvos(sig, dir, trend1d);

    // Nota 0..100 + Letra (A+ / A / B / C)
    const rawPts = Math.round(Math.min(100, Math.max(0, baseScore * 9 + soma(canonAtivas) * 6 + paAtivos.length * 5 + (sig?.obv ? 4 : 0) + (hier.aFavor1D ? 4 : -6) - (conflito ? 18 : 0) - (antiFomo.esticado ? 14 : 0))));
    const letra = conflito ? 'C' : (rawPts >= 82 ? 'A+' : rawPts >= 68 ? 'A' : rawPts >= 52 ? 'B' : 'C');
    const confirmado = !conflito && !antiFomo.esticado && !!(sig?.valid && sig?.plan) && (letra === 'A+' || letra === 'A');

    const vivo = precoVivo(row.ticker, sig?.price ?? row.price);
    const pl = sig?.plan || {};
    const entry = num(pl.entry ?? vivo.px);
    const stop = num(pl.stop);
    const target1 = num(pl.target1);
    const rr = num(pl.rr) ?? (entry !== null && stop !== null && target1 !== null && Math.abs(entry - stop) > 0
      ? Number((Math.abs(target1 - entry) / Math.abs(entry - stop)).toFixed(2))
      : null);

    const estIds = [...new Set(canonAtivas.map(x => x.estrategiaId || x.id).filter(Boolean))];
    const estNomes = estIds.map(id => ESTRATEGIAS_META.find(e => e.id === id)?.curto || id);

    return {
      key: `${String(row.ticker).toUpperCase()}|${dir}`,
      ticker: String(row.ticker).toUpperCase(),
      market: String(row.market || 'BR').toUpperCase(),
      tf,
      dir,
      conflito,
      confirmado,
      letra,
      pontos: rawPts,
      nota10: Number(baseScore.toFixed(1)),
      stage: String(sig?.stage || (confirmado ? 'confirmado' : 'monitorando')),
      preco: vivo.px,
      fontePreco: vivo.src,
      varDia: num(row.varDia ?? row.chg ?? sig?.chg),
      entry, stop, target1,
      rr,
      alvos: hier.alvos,
      modoAlvo: hier.modoAlvo,
      modoAlvoLabel: hier.label,
      aFavor1D: hier.aFavor1D,
      trend1d,
      antiFomo,
      paAtivos,
      estIds,
      estNomes,
      obv: !!sig?.obv,
      mtf: !!sig?.mtf,
      rowRef: row
    };
  }

  function montarChecklistPiloto(op) {
    if (!op) return [];
    return [
      { id: 'lugar', nome: '1. Lugar / Borda', ok: /pullback|pre|romp|confirm|suporte|resist/i.test(op.stage) || op.paAtivos.length > 0, det: op.paAtivos[0] || op.stage },
      { id: 'gatilho', nome: '2. Cruzamento / Gatilho', ok: op.confirmado || op.estIds.length > 0, det: op.estNomes.slice(0, 2).join(' · ') || 'Aguardando' },
      { id: 'forca', nome: '3. Força / Volume', ok: op.obv || op.nota10 >= 6, det: op.obv ? 'OBV confirmado' : 'Nota ' + fmt(op.nota10, 1) },
      { id: 'correnteza', nome: '4. Correnteza 1D', ok: op.aFavor1D, det: op.aFavor1D ? 'A favor (' + op.trend1d + ')' : 'Contra (1 alvo)' },
      { id: 'antifomo', nome: '5. Anti-FOMO (2σ)', ok: !op.antiFomo.esticado, det: op.antiFomo.esticado ? 'Esticado' : 'Zona saudável' },
      { id: 'rr', nome: '6. Retorno / Risco ≥ 1,5x', ok: op.rr !== null && op.rr >= 1.5, det: op.rr !== null ? fmt(op.rr, 2) + 'x' : 'N/D' }
    ];
  }

  const ordemOps = (a, b) => {
    if (a.confirmado !== b.confirmado) return a.confirmado ? -1 : 1;
    if (a.conflito !== b.conflito) return a.conflito ? 1 : -1;
    return b.pontos - a.pontos;
  };

  function listarOportunidades(rows, tf = '1d') {
    const out = [];
    for (const r of (Array.isArray(rows) ? rows : [])) {
      const op = classificarOportunidade(r, r?.candles || r?.rawCandles || null, tf);
      if (op) out.push(op);
    }
    return out.sort(ordemOps);
  }

  // v1628: na aba EUA, as ações do S&P 500 que passam nas 8 do Trend Template entram como cards (setup SEPA 8/8)
  // e giram na roleta da Central. Se o scanner já tem o ativo, o card dele ganha a etiqueta SEPA 8/8.
  // v1755: os sinais do robô para Darvas, Weinstein, O'Neil e Minervini entram do mesmo jeito, no Brasil e nos EUA.
  function listarComExtras(rows, tf = '1d', market = ST._market) {
    // o card do SEPA completo entra primeiro: o sinal do robô só acrescenta a etiqueta, nunca toma o lugar dele.
    const base = listarOportunidades(rows, tf);
    const mm = market === 'US' && w.DiarioMinerviniSP500?.oportunidades ? w.DiarioMinerviniSP500 : null;
    if (!mm) return comLivros(base, market).sort(ordemOps);
    let extras = [];
    try { extras = mm.oportunidades() || []; } catch (_) {}
    if (!extras.length) return comLivros(base, market).sort(ordemOps);
    const porKey = new Map(base.map(o => [o.key, o]));
    for (const x of extras) {
      const o = porKey.get(x.key);
      if (o) {
        if (!o.estIds.includes('minervini_sepa')) o.estIds = [...o.estIds, 'minervini_sepa'];
        o.estNomes = [...o.estNomes.filter(n => n !== 'SEPA'), 'SEPA 8/8'];
        continue;
      }
      const vivo = precoVivo(x.ticker, x.preco);
      base.push({ ...x, preco: vivo.px, fontePreco: vivo.src === 'Candle' ? 'Fechamento' : vivo.src });
    }
    return comLivros(base, market).sort(ordemOps);
  }

  function comLivros(base, market) {
    let L = [];
    try { L = w.DiarioMesasTecnico?.oportunidades?.(market) || []; } catch (_) {}
    for (const x of L) {
      const o = base.find(y => y.key === x.key);
      if (o) {
        o.estIds = [...new Set([...o.estIds, ...x.estIds])];
        o.estNomes = [...new Set([...o.estNomes, ...x.estNomes])];
        continue;
      }
      const vivo = precoVivo(x.ticker, x.preco);
      base.push({ ...x, preco: vivo.px, fontePreco: vivo.src === 'Candle' ? 'Fechamento' : vivo.src });
    }
    return base;
  }

  function registrarLog(tipo, msg) {
    ST._log.unshift({ hora: horaAgora(), tipo, msg });
    if (ST._log.length > 18) ST._log.length = 18;
  }

  /* ---------- 5. Disparo Automático para Teses & Quant (Swing & Opções) ---------- */
  function despacharConfirmados(oportunidades, opts = {}) {
    // v1629: os cards do S&P 500 (sem linha do scanner) não vão para Teses; só registram envio quem tem a linha.
    const lista = (Array.isArray(oportunidades) ? oportunidades : []).filter(o => o && o.rowRef && o.confirmado && !o.conflito && !o.antiFomo?.esticado);
    const novos = [];
    for (const o of lista) {
      if (!opts.forcar && ST._despachados.has(o.key)) continue;
      if (o.rowRef) novos.push(o.rowRef);
      ST._despachados.add(o.key);
      registrarLog(o.dir, `${o.dir === 'buy' ? '▲ COMPRA' : '▼ VENDA'} ${o.ticker} (${o.letra}·${o.pontos}) → Swing & Opções`);
    }
    let salvos = 0;
    if (novos.length && w.DiarioResearchTeses?.guardarSinaisTecnico) {
      try {
        const res = w.DiarioResearchTeses.guardarSinaisTecnico(novos, { tf: opts.tf || '1d' });
        salvos = Number(res?.salvos ?? res?.total ?? novos.length);
        ST._ultimaSyncEm = horaAgora();
      } catch (_) {}
    }
    return { enviados: novos.length, salvos, totalConfirmados: lista.length };
  }

  /* ---------- 6. CSS Responsivo (Mobile edge-to-edge + Desktop 2 colunas) ---------- */
  function ensureCss() {
    if (typeof document === 'undefined' || document.getElementById('mv1600-css')) return;
    const st = document.createElement('style');
    st.id = 'mv1600-css';
    st.textContent = `
.mv16{--mv-bg:#0c121b;--mv-card:#121b28;--mv-bd:#223045;--mv-tx:#e8edf5;--mv-mut:#94a3b8;--mv-gold:#f59e0b;--mv-up:#22c55e;--mv-dn:#ef4444;--mv-up2:#4ade80;--mv-dn2:#f87171;--mv-gd2:#fbbf24;color:var(--mv-tx);font-family:inherit;width:100%}
html[data-v427-tema=claro] .mv16{--mv-mut:var(--gf-tx2,#3a3b40);--mv-up:#0b7a53;--mv-dn:#b8322b;--mv-up2:#0b7a53;--mv-dn2:#b8322b;--mv-gd2:#3a3b40} /* v1704: no claro as cores do escuro sumiam (contraste 2,2) */
.mv16-sw{position:relative;inset:auto!important;bottom:auto!important;z-index:2!important;display:flex!important;flex-wrap:wrap!important;align-items:center!important;gap:8px!important;width:100%!important;box-sizing:border-box!important;padding:8px 10px!important;margin:0 0 10px!important;background:var(--card,#121b28)!important;border:1px solid var(--bd,#223045)!important;border-radius:10px!important;overflow-x:auto!important;-webkit-overflow-scrolling:touch;scrollbar-width:none;visibility:visible!important;opacity:1!important}
.mv16-sw::-webkit-scrollbar{display:none}
.mv16-sw button{position:static!important;flex:0 0 auto!important;min-height:36px!important;border:1px solid var(--bd,#2e3d54)!important;background:var(--bg,#0f1722)!important;color:var(--tx,#e8edf5)!important;padding:7px 14px!important;border-radius:999px!important;font-size:12.5px!important;font-weight:700!important;line-height:1.2!important;cursor:pointer!important;white-space:nowrap!important;transition:border-color .15s,background .15s,color .15s!important}
.mv16-sw button:hover{border-color:#d97706!important}
.mv16-sw button.on{background:#f59e0b!important;border-color:#f59e0b!important;color:#0b1119!important}
.mv16-kpis{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;margin-bottom:8px}
.mv16-kpi{background:var(--mv-card);border:1px solid var(--mv-bd);border-radius:10px;padding:7px 6px;text-align:center}
.mv16-kpi span{display:block;font-size:9px;color:var(--mv-mut);text-transform:uppercase;letter-spacing:.01em;white-space:nowrap;overflow:hidden;text-overflow:clip}
.mv16-kpi b{display:block;font-size:15px;font-weight:800;margin-top:2px;font-variant-numeric:tabular-nums}
.mv16-kpi.up b{color:var(--mv-up)}.mv16-kpi.dn b{color:var(--mv-dn)}.mv16-kpi.gd b{color:var(--mv-gd2)}
.mv16-bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:8px}
.mv16-bar input,.mv16-bar select{background:var(--mv-card);border:1px solid var(--mv-bd);color:var(--mv-tx);border-radius:8px;padding:6px 8px;font-size:12px;min-width:0}
.mv16-bar input[type=search]{flex:1 1 130px}
.mv16-chips{display:flex;gap:5px;overflow-x:auto;scrollbar-width:none}
.mv16-chip{border:1px solid var(--mv-bd);background:#0f1722;color:var(--mv-mut);border-radius:999px;padding:5px 10px;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap}
.mv16-chip.on{border-color:var(--mv-gold);color:var(--mv-gd2);background:rgba(245,158,11,.12)}
.mv16-chip.up.on{border-color:var(--mv-up);color:var(--mv-up2);background:rgba(34,197,94,.12)}
.mv16-chip.dn.on{border-color:var(--mv-dn);color:var(--mv-dn2);background:rgba(239,68,68,.12)}
.mv16-grid{display:grid;grid-template-columns:1fr;gap:8px}
@media(min-width:680px){.mv16-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(min-width:1100px){.mv16-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
.mv16-card{background:var(--mv-card);border:1px solid var(--mv-bd);border-radius:12px;padding:10px 11px;cursor:pointer;transition:border-color .15s,transform .15s}
.mv16-card:hover{border-color:rgba(245,158,11,.55)}
.mv16-card.buy{border-left:3px solid var(--mv-up)}.mv16-card.sell{border-left:3px solid var(--mv-dn)}.mv16-card.conf{border-left:3px solid var(--mv-gold)}
.mv16-hd{display:flex;justify-content:space-between;align-items:center;gap:6px}
.mv16-tk{font-size:14px;font-weight:800;letter-spacing:.02em}
.mv16-mk{font-size:10px;color:var(--mv-mut);margin-left:5px;font-weight:600}
.mv16-nota{font-size:11px;font-weight:800;padding:2px 7px;border-radius:999px;background:rgba(245,158,11,.16);color:var(--mv-gd2);border:1px solid rgba(245,158,11,.35);white-space:nowrap}
.mv16-nota.ok{background:rgba(34,197,94,.16);color:var(--mv-up2);border-color:rgba(34,197,94,.38)}
.mv16-nota.dn{background:rgba(239,68,68,.16);color:var(--mv-dn2);border-color:rgba(239,68,68,.38)}
.mv16-mid{display:flex;justify-content:space-between;align-items:baseline;margin:6px 0 4px;gap:8px}
.mv16-dir{font-size:12px;font-weight:700}
.mv16-dir.buy{color:var(--mv-up2)}.mv16-dir.sell{color:var(--mv-dn2)}.mv16-dir.conf{color:var(--mv-gd2)}
.mv16-px{font-size:13px;font-weight:700;font-variant-numeric:tabular-nums}
.mv16-tags{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0 6px}
.mv16-tag{font-size:10px;padding:2px 6px;border-radius:6px;background:#0e1621;border:1px solid #223045;color:#cbd5e1}
.mv16-tag.fomo{background:rgba(245,158,11,.16);border-color:rgba(245,158,11,.45);color:#fcd34d}
.mv16-tag.teses{background:rgba(34,197,94,.12);border-color:rgba(34,197,94,.35);color:#86efac}
.mv16-plan{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;background:#0b1119;border-radius:8px;padding:6px;font-size:11px;font-variant-numeric:tabular-nums}
.mv16-plan span{display:block;font-size:9px;color:var(--mv-mut);text-transform:uppercase}
.mv16-ft{display:flex;justify-content:space-between;align-items:center;margin-top:6px;font-size:11px;color:var(--mv-mut)}
.mv16-ft button{background:none;border:1px solid var(--mv-bd);color:var(--mv-gd2);border-radius:6px;padding:3px 7px;font-size:10px;font-weight:700;cursor:pointer}
.mv16-log{margin-top:10px;background:#0a0f17;border:1px solid var(--mv-bd);border-radius:10px;padding:8px 10px;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11px;max-height:140px;overflow-y:auto}
.mv16-log div{padding:2px 0;color:#cbd5e1;border-bottom:1px solid rgba(34,48,69,.4)}
.mv16-log div:last-child{border-bottom:0}
.mv16-log .buy{color:var(--mv-up2)}.mv16-log .sell{color:var(--mv-dn2)}
.mv16-central{display:grid;grid-template-columns:1fr;gap:10px}
@media(min-width:1024px){.mv16-central{grid-template-columns:minmax(0,1.65fr) minmax(300px,1fr);align-items:start}}
.mv16-hub-wrap{background:radial-gradient(circle at 50% 45%,rgba(245,158,11,.10),#090e16 70%);border:1px solid var(--mv-bd);border-radius:14px;padding:10px;overflow:hidden}
html:root:root:root:root[data-v427-tema] body #app#app .mv16-tit.mv16-tit.mv16-tit{color:#e8edf5!important;-webkit-text-fill-color:#e8edf5!important} /* v1755: o quadro é escuro nos dois temas */
.mv16-hub-top{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px;margin-bottom:8px}
.mv16-hub-ctrls{display:flex;flex-wrap:wrap;gap:5px}
.mv16-hub-ctrls button{border:1px solid var(--mv-bd);background:#121b28;color:var(--mv-tx);border-radius:8px;padding:5px 9px;font-size:11px;font-weight:700;cursor:pointer}
.mv16-hub-ctrls button.on{border-color:var(--mv-gold);color:var(--mv-gd2);background:rgba(245,158,11,.14)}
.mv16-faixa{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;background:#0e1622;border:1px solid var(--mv-bd);border-radius:10px;padding:8px;margin-bottom:8px;font-size:12px}
@media(min-width:640px){.mv16-faixa{grid-template-columns:repeat(5,minmax(0,1fr))}}
.mv16-faixa span{display:block;font-size:10px;color:var(--mv-mut);text-transform:uppercase}
.mv16-svg{width:100%;height:auto;display:block;max-height:360px}
@keyframes mv16Pulse{0%{stroke-dashoffset:120;opacity:.35}50%{opacity:1}100%{stroke-dashoffset:0;opacity:.35}}
@keyframes mv16Core{0%,100%{transform:scale(1);opacity:.85}50%{transform:scale(1.07);opacity:1}}
.mv16-wire{fill:none;stroke-width:2;stroke-dasharray:8 10;animation:mv16Pulse 2.4s linear infinite}
.mv16-paused .mv16-wire,.mv16-paused .mv16-core-anim{animation-play-state:paused!important}
.mv16-core-anim{transform-origin:center;animation:mv16Core 2s ease-in-out infinite}
.mv16-side{display:flex;flex-direction:column;gap:8px}
.mv16-box{background:var(--mv-card);border:1px solid var(--mv-bd);border-radius:12px;padding:10px}
.mv16-box h4{margin:0 0 8px;font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:var(--mv-gd2)}
.mv16-ck{display:grid;gap:4px}
.mv16-ck-row{display:flex;justify-content:space-between;align-items:center;font-size:11px;padding:4px 6px;border-radius:6px;background:#0c131d}
.mv16-ck-row.ok b{color:var(--mv-up2)}.mv16-ck-row.no b{color:var(--mv-dn2)}
.mv16-fila{display:flex;flex-direction:column;gap:5px;max-height:220px;overflow-y:auto}
.mv16-fila button{display:flex;justify-content:space-between;align-items:center;text-align:left;width:100%;background:#0c131d;border:1px solid var(--mv-bd);color:var(--mv-tx);border-radius:8px;padding:6px 8px;font-size:11px;cursor:pointer}
.mv16-fila button.on{border-color:var(--mv-gold);background:rgba(245,158,11,.1)}
.mv16-empty{padding:20px;text-align:center;color:var(--mv-mut);background:var(--mv-card);border:1px dashed var(--mv-bd);border-radius:12px;font-size:13px}
/* v1640 — Grade ao vivo, Placar dos sinais e Plano do sinal */
.mv16-gr{display:grid;grid-template-columns:minmax(0,1fr);gap:8px}
@media(min-width:620px){.mv16-gr{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(min-width:1100px){.mv16-gr.g6,.mv16-gr.g9{grid-template-columns:repeat(3,minmax(0,1fr))}}
.mv16-gr-card{background:var(--mv-card);border:1px solid var(--mv-bd);border-radius:12px;padding:8px 10px;cursor:pointer;min-width:0}
.mv16-gr-card:hover,.mv16-gr-card:focus-visible{border-color:rgba(245,158,11,.55)}
.mv16-gr-card.buy{border-left:3px solid var(--mv-up)}.mv16-gr-card.sell{border-left:3px solid var(--mv-dn)}
.mv16-gr-svg{width:100%;height:auto;display:block;margin:6px 0 4px;background:#0b1119;border-radius:8px}
.mv16-gr-vazio{display:flex;align-items:center;justify-content:center;min-height:96px;margin:6px 0 4px;background:#0b1119;border-radius:8px;color:var(--mv-mut);font-size:11px;text-align:center;padding:8px}
.mv16-gr-ft{display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:11px}
.mv16-gr-ft small{color:var(--mv-mut);font-weight:600}
.mv16-gr-zona{font-weight:800;white-space:nowrap;color:#cbd5e1}
.mv16-gr-zona.gd{color:var(--mv-gd2)}.mv16-gr-zona.up{color:var(--mv-up2)}.mv16-gr-zona.dn{color:var(--mv-dn2)}
.mv16-gr-info{font-size:11px;color:var(--mv-mut)}
.mv16-pl-nota{margin:6px 0 8px;font-size:11.5px;line-height:1.45;color:#9aa6b8}
.mv16-pl-h{margin:12px 0 6px;font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:var(--mv-gd2)}
.mv16-pl-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch;border:1px solid var(--mv-bd);border-radius:10px}
.mv16-pl{width:100%;min-width:640px;border-collapse:collapse;font-size:12px}
.mv16-pl th,.mv16-pl td{padding:6px 8px;border-bottom:1px solid rgba(34,48,69,.55);white-space:nowrap}
.mv16-pl thead th{text-align:left;color:#9aa6b8;font-size:10.5px;text-transform:uppercase;font-weight:700}
.mv16-pl tbody th{text-align:left;font-weight:800}
.mv16-pl td{text-align:right;font-variant-numeric:tabular-nums}
.mv16-pl td.up{color:var(--mv-up2)}.mv16-pl td.dn{color:var(--mv-dn2)}
.mv16-rg{position:relative;height:38px;margin:4px 6px 8px}
.mv16-rg-l{position:absolute;left:0;right:0;top:12px;height:2px;background:#223045;border-radius:2px}
.mv16-rg-p{position:absolute;top:8px;width:10px;height:10px;border-radius:50%;transform:translateX(-50%)}
.mv16-rg-t{position:absolute;top:22px;font-size:10px;font-weight:800;transform:translateX(-50%);white-space:nowrap}
.mv16-box select{background:#0c131d;border:1px solid var(--mv-bd);color:var(--mv-tx);border-radius:8px;padding:5px 8px;font-size:12px}
@media(max-width:900px){.mv16 [data-mv-grade],.mv16 [data-mv-conferir],.mv16 [data-mv-mc],.mv16 [data-mv-es],.mv16-box select{min-height:40px}.mv16-box select{font-size:16px}}
`;
    document.head.appendChild(st);
  }

  /* ---------- 7. Renderização SVG da Central Neural Animada ---------- */
  function renderNeuralSvg(op) {
    const cor = !op ? '#f59e0b' : (op.conflito ? '#f59e0b' : (op.dir === 'buy' ? '#22c55e' : '#ef4444'));
    const statusTxt = !op ? 'AGUARDANDO DADOS' : (op.conflito ? 'CONFLITO · ESPERAR' : (op.antiFomo?.esticado ? 'ESTICADO 2σ · RESPIRO' : (op.dir === 'buy' ? 'COMPRA ' + op.letra : 'VENDA ' + op.letra)));
    const leftNodes = MODULOS_NEURAIS.slice(0, 4);
    const rightNodes = MODULOS_NEURAIS.slice(4, 8);

    const nodeXml = (m, idx, side) => {
      const y = 46 + idx * 66;
      const x = side === 'L' ? 14 : 526;
      const tx = side === 'L' ? 164 : 526;
      const wirePath = side === 'L'
        ? `M ${tx} ${y + 18} C 240 ${y + 18}, 250 165, 320 165`
        : `M ${x} ${y + 18} C 450 ${y + 18}, 430 165, 380 165`;
      return `<path class="mv16-wire" d="${wirePath}" stroke="${cor}" style="animation-delay:${(idx * 0.25).toFixed(2)}s"/>
        <rect x="${x}" y="${y}" width="150" height="36" rx="8" fill="#101824" stroke="${cor}" stroke-opacity="0.55" stroke-width="1.2"/>
        <text x="${x + 10}" y="${y + 15}" fill="#e8edf5" font-size="11" font-weight="700">${E(m.label)}</text>
        <text x="${x + 10}" y="${y + 28}" fill="#94a3b8" font-size="9.5">${E(m.sub)}</text>`;
    };

    return `<svg class="mv16-svg" viewBox="0 0 690 320" role="img" aria-label="Central neural animada do motor">
      <defs>
        <radialGradient id="mv16CoreGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="${cor}" stop-opacity="0.55"/>
          <stop offset="100%" stop-color="${cor}" stop-opacity="0"/>
        </radialGradient>
      </defs>
      ${leftNodes.map((m, i) => nodeXml(m, i, 'L')).join('')}
      ${rightNodes.map((m, i) => nodeXml(m, i, 'R')).join('')}
      <circle class="mv16-core-anim" cx="345" cy="165" r="72" fill="url(#mv16CoreGlow)"/>
      <circle cx="345" cy="165" r="46" fill="#0b121c" stroke="${cor}" stroke-width="2.4"/>
      <text x="345" y="158" text-anchor="middle" fill="#e8edf5" font-size="14" font-weight="800">${E(op ? op.ticker : 'MOTOR')}</text>
      <text x="345" y="175" text-anchor="middle" fill="${cor}" font-size="10.5" font-weight="800">${E(op ? op.letra + ' · ' + op.pontos : 'ATIVO')}</text>
      <rect x="245" y="264" width="200" height="28" rx="14" fill="#101824" stroke="${cor}" stroke-width="1.3"/>
      <text x="345" y="282" text-anchor="middle" fill="${cor}" font-size="10.5" font-weight="800">${E(statusTxt)}</text>
    </svg>`;
  }

  function filtrarOportunidades(ops) {
    const q = ST.busca.trim().toUpperCase();
    return ops.filter(o => {
      if (ST.dirFiltro === 'buy' && (o.dir !== 'buy' || o.conflito)) return false;
      if (ST.dirFiltro === 'sell' && (o.dir !== 'sell' || o.conflito)) return false;
      if (ST.dirFiltro === 'conflito' && !o.conflito) return false;
      if (ST.notaFiltro === 'aplus' && o.letra !== 'A+') return false;
      if (ST.notaFiltro === 'a' && !['A+', 'A'].includes(o.letra)) return false;
      if (ST.notaFiltro === 'confirmadas' && !o.confirmado) return false;
      if (ST.estFiltro !== 'todas' && !o.estIds.includes(ST.estFiltro)) return false;
      if (q && !o.ticker.includes(q) && !o.estNomes.join(' ').toUpperCase().includes(q)) return false;
      return true;
    });
  }

  /* ---------- 8. View Principal (injetada em Research > Técnico) ---------- */
  function mvLogo(tk, sz = 22) {
    try {
      if (w.DiarioLogos && typeof w.DiarioLogos.html === 'function') {
        const h = w.DiarioLogos.html(String(tk || '').replace(/USDT$/i, ''), sz);
        if (h) return `<span class="mv16-logo" style="display:inline-flex;align-items:center;justify-content:center;width:${sz}px;height:${sz}px;flex:0 0 ${sz}px;border-radius:50%;overflow:hidden;vertical-align:middle">${h}</span>`;
      }
    } catch (_) {}
    const txt = String(tk || '?').replace(/[^A-Z0-9]/gi, '').slice(0, 2).toUpperCase() || '?';
    return `<span class="mv16-logo" style="display:inline-flex;align-items:center;justify-content:center;width:${sz}px;height:${sz}px;flex:0 0 ${sz}px;border-radius:50%;background:rgba(245,158,11,.18);color:var(--gf-amb-tx,#fbbf24);font-size:${Math.max(8, Math.floor(sz * 0.42))}px;font-weight:800;border:1px solid rgba(245,158,11,.35)">${E(txt)}</span>`;
  }


  /* ---------- v1640. Fonte de candles (IndexedDB do Técnico), Grade, Placar e Plano do sinal ---------- */
  function configurar(fonte) { ST._fonte = fonte || null; }
  const chaveVelas = (tk, tf) => String(tk || '').toUpperCase() + '|' + String(tf || '1d');
  function velasDe(o, tf) {
    const rc = o?.rowRef?.candles;
    if (Array.isArray(rc) && rc.length >= 30) return rc;
    return ST._velas.get(chaveVelas(o?.ticker, tf)) || null;
  }
  function pedirVelas(ops, tf) {
    const f = ST._fonte;
    if (!f || typeof f.getCandles !== 'function') return;
    const falta = ops.filter(o => o && !velasDe(o, tf) && !ST._pedindo.has(chaveVelas(o.ticker, tf)));
    if (!falta.length) return;
    if (ST._velas.size > 60) ST._velas.clear();
    for (const o of falta) ST._pedindo.add(chaveVelas(o.ticker, tf));
    Promise.all(falta.map(o => {
      const k = chaveVelas(o.ticker, tf);
      return Promise.resolve().then(() => f.getCandles(o.ticker, o.market, tf))
        .then(cs => { ST._velas.set(k, Array.isArray(cs) ? cs : []); })
        .catch(() => { ST._velas.set(k, []); })
        .finally(() => { ST._pedindo.delete(k); });
    })).then(() => { try { f.render?.(); } catch (_) {} });
  }

  function situacaoZona(o) {
    const px = num(o.preco), e = num(o.entry), st = num(o.stop);
    if (px === null || e === null || st === null || e <= 0 || e === st) return { txt: 'Sem plano', cls: '', ordem: 99, distPct: null };
    const risco = Math.abs(e - st);
    const venda = o.dir === 'sell';
    const favor = (venda ? e - px : px - e) / risco; // em vezes o risco
    const distPct = (px / e - 1) * 100;
    if (venda ? px >= st : px <= st) return { txt: 'Passou do stop', cls: 'dn', ordem: 9, distPct };
    if (Math.abs(favor) <= 0.25) return { txt: 'Tocando a entrada', cls: 'gd', ordem: Math.abs(favor), distPct };
    if (favor < -0.7) return { txt: 'Perto do stop', cls: 'dn', ordem: 5 + Math.abs(favor), distPct };
    if (favor > 0) return { txt: 'Já andou ' + fmt(favor, 1) + 'x o risco', cls: 'up', ordem: 2 + favor, distPct };
    return { txt: 'A ' + fmt(Math.abs(distPct), 2) + '% da entrada', cls: '', ordem: 1 + Math.abs(favor), distPct };
  }

  /* v1643: mais altura, candles afastados da borda direita e rótulos com valor numa coluna própria, sem encavalar. */
  function miniGrafico(o, cs) {
    const W = 340, H = 200, PT = 14, PB = 14, PL = 6, COL = 92; // COL = coluna dos rótulos à direita
    const v = (Array.isArray(cs) ? cs : []).map(normCandle).filter(Boolean).slice(-45);
    if (v.length < 10) return `<div class="mv16-gr-vazio">${ST._pedindo.size ? 'Carregando candles…' : 'Rode a varredura para guardar os candles deste ativo.'}</div>`;
    const niveis = [
      { rot: 'Stop', p: num(o.stop), cor: '#f87171' },
      { rot: 'Entrada', p: num(o.entry), cor: '#fbbf24' },
      ...(o.alvos || []).slice(0, 2).map(a => ({ rot: a.tag, p: num(a.valor), cor: '#4ade80' }))
    ].filter(x => x.p !== null);
    if (!(o.alvos || []).length && num(o.target1) !== null) niveis.push({ rot: 'T1', p: num(o.target1), cor: '#4ade80' });
    const hi = Math.max(...v.map(x => x.h), ...niveis.map(x => x.p)), lo = Math.min(...v.map(x => x.l), ...niveis.map(x => x.p));
    const folga = (hi - lo) * 0.04 || hi * 0.01;
    const top = hi + folga, bot = lo - folga;
    const y = p => PT + (top - p) / Math.max(top - bot, 1e-9) * (H - PT - PB);
    const xFim = W - COL - 8;
    const bw = (xFim - PL) / v.length;
    const velas = v.map((x, i) => {
      const cx = PL + i * bw + bw / 2, up = x.c >= x.o, cor = up ? '#22c55e' : '#ef4444';
      const yo = y(Math.max(x.o, x.c)), yc = y(Math.min(x.o, x.c));
      return `<line x1="${cx.toFixed(1)}" x2="${cx.toFixed(1)}" y1="${y(x.h).toFixed(1)}" y2="${y(x.l).toFixed(1)}" stroke="${cor}" stroke-width="1"/><rect x="${(cx - bw * 0.32).toFixed(1)}" y="${yo.toFixed(1)}" width="${Math.max(1.2, bw * 0.64).toFixed(1)}" height="${Math.max(1, yc - yo).toFixed(1)}" fill="${cor}"/>`;
    }).join('');
    // Rótulos: ordena pela altura e afasta no mínimo 13px um do outro, dentro do quadro.
    const rot = niveis.map(n => ({ ...n, yl: y(n.p), yt: y(n.p) })).sort((a, b) => a.yl - b.yl);
    for (let i = 1; i < rot.length; i++) if (rot[i].yt - rot[i - 1].yt < 13) rot[i].yt = rot[i - 1].yt + 13;
    const excesso = rot.length ? rot[rot.length - 1].yt - (H - 4) : 0;
    if (excesso > 0) for (const r of rot) r.yt -= excesso;
    for (let i = rot.length - 2; i >= 0; i--) if (rot[i + 1].yt - rot[i].yt < 13) rot[i].yt = rot[i + 1].yt - 13;
    const linhas = rot.map(r => `<line x1="${PL}" x2="${xFim + 4}" y1="${r.yl.toFixed(1)}" y2="${r.yl.toFixed(1)}" stroke="${r.cor}" stroke-width="1" stroke-dasharray="4 3" opacity=".9"/><path d="M${xFim + 4} ${r.yl.toFixed(1)} L${xFim + 10} ${r.yt.toFixed(1)}" stroke="${r.cor}" stroke-width="1" fill="none"/><text x="${xFim + 12}" y="${(r.yt + 3.5).toFixed(1)}" fill="${r.cor}" font-size="10" font-weight="700">${E(r.rot)} ${fmt(r.p)}</text>`).join('');
    const ult = v[v.length - 1].c;
    const marca = `<circle cx="${(PL + (v.length - 0.5) * bw).toFixed(1)}" cy="${y(num(o.preco) ?? ult).toFixed(1)}" r="2.6" fill="#e8edf5"/>`;
    return `<svg class="mv16-gr-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Últimos ${v.length} candles de ${E(o.ticker)} com ${rot.map(r => r.rot + ' ' + fmt(r.p)).join(', ')}">${velas}${linhas}${marca}</svg>`;
  }

  function renderGrade(ops, tf) {
    const fil = filtrarOportunidades(ops).filter(o => !o.conflito);
    const lista = fil.map(o => ({ o, z: situacaoZona(o) })).sort((a, b) => a.z.ordem - b.z.ordem).slice(0, ST.gradeN);
    pedirVelas(lista.map(x => x.o), tf);
    const tocando = lista.filter(x => x.z.txt === 'Tocando a entrada').length;
    const chips = [4, 6, 9].map(n => `<button type="button" class="mv16-chip ${ST.gradeN === n ? 'on' : ''}" data-mv-grade="${n}" aria-pressed="${ST.gradeN === n}">${n} gráficos</button>`).join('');
    const cards = lista.map(({ o, z }) => `<article class="mv16-gr-card ${o.dir}" data-mv-abrir="${E(o.key)}" tabindex="0" aria-label="${E(o.ticker)}: ${E(z.txt)}">
        <div class="mv16-hd"><div style="display:flex;align-items:center;gap:7px;min-width:0">${mvLogo(o.ticker, 20)}<span class="mv16-tk">${E(o.ticker)}</span><span class="mv16-mk">${E(o.tf)} · ${o.dir === 'buy' ? '▲ Compra' : '▼ Venda'}</span></div><span class="mv16-nota ${o.dir === 'buy' ? 'ok' : 'dn'}">${E(o.letra)} · ${o.pontos}</span></div>
        ${miniGrafico(o, velasDe(o, tf))}
        <div class="mv16-gr-ft"><span class="mv16-px">${fmt(o.preco)} <small>${E(o.fontePreco)}</small></span><span class="mv16-gr-zona ${z.cls}">${E(z.txt)}</span></div>
      </article>`).join('');
    return `<div class="mv16-bar"><div class="mv16-chips">${chips}</div><span class="mv16-gr-info">${lista.length ? tocando + ' tocando a entrada · ordenado pela distância da entrada · candles fechados + preço ao vivo' : ''}</span></div>
      ${lista.length ? `<div class="mv16-gr g${ST.gradeN}">${cards}</div>` : `<div class="mv16-empty">${ops.length ? 'Nenhum ativo bate com os filtros atuais.' : 'Rode a varredura em "Atualizar" ou "Varrer" para montar a grade.'}</div>`}`;
  }

  /* v1643: o Placar é o das carteiras Swing e Opções do Teses & Quant (uma fonte só). Os sinais do Motor Vivo só viram
   * operação quando o Teses & Quant abre a posição, e toda operação encerrada nas duas carteiras entra aqui. */
  function textoConferencia(r) {
    if (!r) return '';
    if (r.erro) return 'Não consegui conferir agora: ' + r.erro;
    const enc = (r.alvo || 0) + (r.stop || 0) + (r.prazo || 0);
    const partes = [`Conferi ${r.conferidas} operação(ões) de Swing abertas com os candles diários`];
    partes.push(enc ? `${enc} encerrou(aram) agora (${r.alvo || 0} no alvo, ${r.stop || 0} no stop${r.prazo ? ', ' + r.prazo + ' por prazo' : ''})` : 'nenhuma bateu stop ou alvo');
    if (r.semCandles) partes.push(`${r.semCandles} sem candles guardados (rode a varredura do Técnico)`);
    return partes.join('; ') + '.';
  }

  function renderPlacar() {
    const ev = w.DiarioEvidenciasEngine;
    const RT = w.DiarioResearchTeses;
    const mkts = ST._market === 'BR' ? ['BR'] : ST._market === 'US' ? ['US', 'CRYPTO'] : null;
    if (!ev?.placarOperacoes || !RT?.placarCarteiras) return '<div class="mv16-empty">Placar indisponível: as mesas ainda não carregaram.</div>';
    const base = RT.placarCarteiras(mkts ? { markets: mkts } : {});
    const p = ev.placarOperacoes(base.itens);
    const msg = ST._conferirMsg ? `<p class="mv16-pl-nota" role="status" aria-live="polite">${E(ST._conferirMsg)}</p>` : '';
    const botao = `<div class="mv16-bar"><button type="button" class="mv16-chip on" data-mv-conferir="1"${ST._conferindo ? ' disabled' : ''}>${ST._conferindo ? 'Conferindo…' : '↻ Conferir com os candles'}</button><span class="mv16-gr-info">Fecha no Swing as operações abertas que já bateram stop ou alvo nos candles diários, com as mesmas regras do monitor. Opções fecham no vencimento.</span></div>`;
    if (!p.total) return botao + msg + `<div class="mv16-empty">Ainda não há operações nas carteiras Swing e Opções deste mercado. Os sinais confirmados vão para as mesas Swing e Opções, e o placar conta cada operação que a carteira abre e encerra.</div>`;
    const vr = v => (v === null || v === undefined) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + fmt(Math.abs(v), 2) + 'x';
    const pc = v => (v === null || v === undefined) ? '—' : fmtPct(v);
    const fat = g => g.fatorLucro !== null ? fmt(g.fatorLucro, 2) : (g.perdas === 0 && g.ganhos > 0 ? 'sem perdas' : '—');
    const cor = v => v === null || v === undefined ? '' : (v > 0 ? ' class="up"' : v < 0 ? ' class="dn"' : '');
    const cab = '<thead><tr><th scope="col">Grupo</th><th scope="col">Encerradas</th><th scope="col">Acerto</th><th scope="col">Soma (vezes o risco)</th><th scope="col">Média (vezes o risco)</th><th scope="col">Média ganho</th><th scope="col">Média perda</th><th scope="col">Fator de lucro</th><th scope="col">Abertas</th></tr></thead>';
    const linha = (rot, g) => `<tr><th scope="row">${E(rot)}</th><td>${g.encerradas}</td><td>${g.acertoPct !== null ? fmt(g.acertoPct, 1) + '%' : '—'}</td><td${cor(g.somaRisco)}>${vr(g.somaRisco)}</td><td${cor(g.mediaRisco)}>${vr(g.mediaRisco)}</td><td class="up">${pc(g.mediaGanhoPct)}</td><td class="dn">${pc(g.mediaPerdaPct)}</td><td>${fat(g)}</td><td>${g.abertas}</td></tr>`;
    const mkNome = { BR: 'Brasil', US: 'EUA', CRYPTO: 'Cripto' };
    const g = p.geral;
    const desde = p.desde ? new Date(p.desde).toLocaleDateString('pt-BR') : '—';
    const dt = iso => iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
    const pior = p.porCarteira.filter(x => x.encerradas >= 5 && x.fatorLucro !== null && x.fatorLucro < 1).map(x => x.carteira);
    const motivoTxt = x => ({ alvo: 'Alvo', stop: 'Stop', gap_stop: 'Stop (gap)', prazo: 'Prazo' }[x.motivo] || x.motivo || '—') + (x.porCandle ? ' · candle' : '');
    return `<div class="mv16-kpis">
        <div class="mv16-kpi"><span>Operações</span><b>${p.total}</b></div>
        <div class="mv16-kpi"><span>Encerradas</span><b>${g.encerradas}</b></div>
        <div class="mv16-kpi gd"><span>Acerto</span><b>${g.acertoPct !== null ? fmt(g.acertoPct, 1) + '%' : '—'}</b></div>
        <div class="mv16-kpi ${g.somaRisco > 0 ? 'up' : g.somaRisco < 0 ? 'dn' : ''}"><span>Soma</span><b>${vr(g.somaRisco)}</b></div>
        <div class="mv16-kpi"><span>Fator</span><b>${fat(g)}</b></div>
      </div>
      <p class="mv16-pl-nota">${E(p.nota)} Desde ${E(desde)}. ${E(g.qualidade?.aviso || '')}${base.foraPregao ? ' ' + base.foraPregao + ' operação(ões) abertas fora do pregão ficaram fora da conta.' : ''}${pior.length ? ' <b>Atenção:</b> o fator de lucro está abaixo de 1 em ' + E(pior.join(' e ')) + ' (perde mais do que ganha).' : ''}</p>
      ${botao}${msg}
      <h4 class="mv16-pl-h">Por carteira</h4>
      <div class="mv16-pl-wrap"><table class="mv16-pl">${cab}<tbody>${p.porCarteira.map(x => linha(x.carteira, x)).join('')}</tbody></table></div>
      ${p.porMercado.length > 1 ? `<h4 class="mv16-pl-h">Por mercado</h4><div class="mv16-pl-wrap"><table class="mv16-pl">${cab}<tbody>${p.porMercado.map(x => linha(mkNome[x.market] || x.market, x)).join('')}</tbody></table></div>` : ''}
      ${p.encerradas.length ? `<h4 class="mv16-pl-h">Últimas encerradas</h4><div class="mv16-pl-wrap"><table class="mv16-pl"><thead><tr><th scope="col">Ativo</th><th scope="col">Carteira</th><th scope="col">Lado</th><th scope="col">Entrada em</th><th scope="col">Saída em</th><th scope="col">Como saiu</th><th scope="col">Resultado</th><th scope="col">Vezes o risco</th></tr></thead><tbody>${p.encerradas.map(x => `<tr><th scope="row">${E(x.ticker)}</th><td>${E(x.carteira)}</td><td>${x.dir === 'sell' ? 'Venda' : 'Compra'}</td><td>${E(dt(x.abertaEm))}</td><td>${E(dt(x.encerradaEm))}</td><td>${E(motivoTxt(x))}</td><td${cor(x.resultadoPct)}>${pc(x.resultadoPct)}</td><td${cor(x.resultadoRisco)}>${vr(x.resultadoRisco)}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
  }

  async function conferirPlacar(render) {
    if (ST._conferindo) return;
    if (!ST._fonte?.conferirPlacar) { ST._conferirMsg = 'Abra o Research › Técnico para conferir com os candles guardados.'; try { render?.(); } catch (_) {} return; }
    ST._conferindo = true;
    try { render?.(); } catch (_) {}
    try {
      const r = await ST._fonte.conferirPlacar();
      ST._conferirMsg = textoConferencia(r) || 'Conferência feita.';
    } catch (e) {
      ST._conferirMsg = textoConferencia({ erro: String(e?.message || e).slice(0, 120) });
    } finally {
      ST._conferindo = false;
      try { render?.(); } catch (_) {}
    }
  }

  const PA_FLAG = Object.freeze({
    'Pin Bar fundo': 'pinBarCompra', 'Engolfo de alta': 'engolfoAlta', 'Armadilha (Spring)': 'armadilhaSpring', 'Bipolaridade + respiro': 'bipolaridadeAlta',
    'Pin Bar topo': 'pinBarVenda', 'Engolfo de baixa': 'engolfoBaixa', 'Armadilha (Upthrust)': 'armadilhaUpthrust', 'Bipolaridade (resist.)': 'bipolaridadeBaixa'
  });
  /** O "sinal" medido no passado = os mesmos gatilhos que o motor vê hoje no ativo (Price Action e estratégias canônicas).
   * Sem gatilho nomeado, mede o rompimento da máxima (compra) ou mínima (venda) dos 20 candles anteriores, e diz isso. */
  function predicadoDoSinal(op, tf) {
    const pa = (op.paAtivos || []).filter(n => PA_FLAG[n]);
    const est = new Set((op.estIds || []).filter(id => id !== 'minervini_sepa'));
    const canon = w.DiarioEstrategiasCanonicas?.avaliarPainelCanonico;
    const dirTxt = op.dir === 'buy' ? 'COMPRA' : 'VENDA';
    if (pa.length || (est.size && canon)) {
      const nomes = [...pa, ...[...est].map(id => ESTRATEGIAS_META.find(e => e.id === id)?.nome || id)];
      return {
        rotulo: nomes.join(' ou '),
        pred: (c, i) => {
          const win = c.slice(Math.max(0, i - 259), i + 1);
          if (pa.length) { const r = detectarPriceAction(win); if (pa.some(n => r[PA_FLAG[n]])) return true; }
          if (est.size && canon && win.length >= 60) {
            try { return canon(win, { timeframe: tf }).some(x => x && est.has(x.id) && String(x.estado || '').toUpperCase() === 'ACIONADO' && String(x.direcao || '').toUpperCase() === dirTxt); } catch (_) {}
          }
          return false;
        }
      };
    }
    return {
      rotulo: op.dir === 'buy' ? 'rompimento da máxima dos 20 candles anteriores (referência)' : 'perda da mínima dos 20 candles anteriores (referência)',
      pred: (c, i) => {
        if (i < 21) return false;
        let hi = -Infinity, lo = Infinity;
        for (let j = i - 20; j < i; j++) { if (c[j].h > hi) hi = c[j].h; if (c[j].l < lo) lo = c[j].l; }
        return op.dir === 'buy' ? (c[i].c > hi && c[i - 1].c <= hi) : (c[i].c < lo && c[i - 1].c >= lo);
      }
    };
  }

  async function calcularSetup(tipo, op, tf, render) {
    const ev = w.DiarioEvidenciasEngine;
    if (!op || !ev) return;
    const k = tipo === 'mc' ? `mc|${op.key}|${tf}|${ST.mcH}|${ST.mcModo}` : `es|${op.key}|${tf}`;
    ST._calc.set(k, { carregando: true });
    try { render?.(); } catch (_) {}
    let cs = velasDe(op, tf);
    if ((!cs || cs.length < 120) && ST._fonte?.getCandles) {
      try { cs = await ST._fonte.getCandles(op.ticker, op.market, tf); if (Array.isArray(cs)) ST._velas.set(chaveVelas(op.ticker, tf), cs); } catch (_) {}
    }
    let res;
    if (!Array.isArray(cs) || cs.length < 120) res = { valido: false, motivo: 'Sem candles suficientes guardados para ' + op.ticker + ' neste tempo gráfico. Rode a varredura e tente de novo.' };
    else if (tipo === 'mc') res = ev.monteCarloSetup({ candles: cs, entry: op.entry, stop: op.stop, alvos: (op.alvos || []).map(a => a.valor), dir: op.dir, horizonte: ST.mcH, sims: 1000, modo: ST.mcModo });
    else {
      const pr = predicadoDoSinal(op, tf);
      const st = ev.estatisticaSinal(cs.slice(-700), pr.pred, { dir: op.dir, horizons: [1, 3, 5, 10, 20] });
      res = { valido: true, rotulo: pr.rotulo, ...st };
    }
    if (ST._calc.size > 40) ST._calc.clear();
    ST._calc.set(k, res);
    try { render?.(); } catch (_) {}
  }

  function renderPlanoSetup(op, tf) {
    if (!op || op.conflito) return '';
    const e = num(op.entry), st = num(op.stop);
    if (e === null || st === null || e === st) return '';
    const risco = Math.abs(e - st);
    const alvos = (op.alvos || []).filter(a => num(a.valor) !== null);
    const pts = [{ tag: 'Stop', v: st, c: '#f87171' }, { tag: 'Entrada', v: e, c: '#fbbf24' }, ...alvos.map(a => ({ tag: a.tag, v: num(a.valor), c: '#4ade80' }))];
    const lo = Math.min(...pts.map(x => x.v)), hi = Math.max(...pts.map(x => x.v));
    const pos = v => ((v - lo) / Math.max(hi - lo, 1e-9) * 92 + 4).toFixed(1);
    const regua = `<div class="mv16-rg" aria-hidden="true"><i class="mv16-rg-l"></i>${pts.map(x => `<span class="mv16-rg-p" style="left:${pos(x.v)}%;background:${x.c}"></span><span class="mv16-rg-t" style="left:${pos(x.v)}%;color:${x.c}">${E(x.tag)}</span>`).join('')}</div>`;
    const linhas = [`<div class="mv16-ck-row no"><span>Stop ${fmt(st)}</span><b>${fmtPct((st / e - 1) * 100)}</b></div>`]
      .concat(alvos.map(a => `<div class="mv16-ck-row ok"><span>${E(a.tag)} ${fmt(a.valor)}</span><b>${fmtPct((num(a.valor) / e - 1) * 100)} · ${fmt(Math.abs(num(a.valor) - e) / risco, 1)}x o risco</b></div>`)).join('');
    const mc = ST._calc.get(`mc|${op.key}|${tf}|${ST.mcH}|${ST.mcModo}`);
    const es = ST._calc.get(`es|${op.key}|${tf}`);
    const sel = (attr, val, opts) => `<select ${attr} aria-label="${attr === 'data-mv-mch' ? 'Prazo da simulação' : attr === 'data-mv-mcm' ? 'Modelo da simulação' : 'Horizonte da estatística'}">${opts.map(([v, t]) => `<option value="${v}"${String(val) === String(v) ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
    let mcHtml = '';
    if (mc?.carregando) mcHtml = '<p class="mv16-pl-nota">Simulando 1.000 caminhos…</p>';
    else if (mc && !mc.valido) mcHtml = `<p class="mv16-pl-nota">${E(mc.motivo)}</p>`;
    else if (mc) mcHtml = `<div class="mv16-ck">${mc.alvos.map(a => `<div class="mv16-ck-row ok"><span>Chance de ${E(a.tag)} antes do stop</span><b>${fmt(a.chancePct, 1)}%</b></div>`).join('')}
        <div class="mv16-ck-row no"><span>Stop antes do T1</span><b>${fmt(mc.stopAntesPct, 1)}%</b></div>
        <div class="mv16-ck-row"><span>Nem T1 nem stop em ${mc.horizonte} candles</span><b>${fmt(mc.nenhumNoPrazoPct, 1)}%</b></div>
        <div class="mv16-ck-row"><span>Resultado no fim do prazo (10% · mediana · 90%)</span><b>${fmtPct(mc.p10FinalPct)} · ${fmtPct(mc.medianaFinalPct)} · ${fmtPct(mc.p90FinalPct)}</b></div>
        ${mc.medianaCandlesT1 !== null ? `<div class="mv16-ck-row"><span>Candles até o T1 (mediana)</span><b>${fmt(mc.medianaCandlesT1, 0)}</b></div>` : ''}</div>
        <p class="mv16-pl-nota">${mc.simulacoes} caminhos com ${mc.amostraPassos} candles reais de ${E(op.ticker)}${mc.modoPedido === 'regime' && mc.modoUsado !== 'regime' ? ' (poucos candles no mesmo regime, usei o histórico completo)' : ''}. ${E(mc.aviso)}</p>`;
    let esHtml = '';
    if (es?.carregando) esHtml = '<p class="mv16-pl-nota">Procurando o sinal no histórico…</p>';
    else if (es && !es.valido) esHtml = `<p class="mv16-pl-nota">${E(es.motivo)}</p>`;
    else if (es) {
      const h = es.horizontes?.[ST.esH] || null;
      esHtml = (!es.ocorrencias || !h || !h.amostra)
        ? `<p class="mv16-pl-nota">O sinal (${E(es.rotulo)}) não apareceu no histórico guardado de ${E(op.ticker)} com prazo suficiente para medir. ${E(es.qualidade?.aviso || '')}</p>`
        : `<div class="mv16-ck">
          <div class="mv16-ck-row"><span>Vezes que o sinal apareceu</span><b>${es.ocorrencias}</b></div>
          <div class="mv16-ck-row"><span>Movimento a favor em ${ST.esH} candle(s): média · mediana</span><b>${fmtPct(h.retornoMedioPct)} · ${fmtPct(h.retornoMedianoPct)}</b></div>
          <div class="mv16-ck-row"><span>Vezes que andou a favor</span><b>${h.positivosPct !== null ? fmt(h.positivosPct, 1) + '%' : '—'}</b></div>
          <div class="mv16-ck-row"><span>Desvio padrão</span><b>${h.dispersaoPct !== null ? fmt(h.dispersaoPct, 2) + ' p.p.' : '—'}</b></div>
          <div class="mv16-ck-row"><span>Comparado a um dia qualquer do ativo</span><b>${fmtPct(h.vantagemVsNormalPct)}</b></div>
          <div class="mv16-ck-row"><span>Melhor a favor · pior recuo no caminho (médias)</span><b>${fmtPct(h.mfeMedioPct)} · ${fmtPct(h.maeMedioPct)}</b></div>
        </div>
        <p class="mv16-pl-nota">Sinal medido: ${E(es.rotulo)}. ${es.recentes?.length ? 'Últimas vezes: ' + E(es.recentes.join(', ')) + '. ' : ''}${E(es.qualidade?.aviso || '')} Só candles fechados, com intervalo mínimo entre ocorrências.</p>`;
    }
    return `<div class="mv16-box">
        <h4>Plano do sinal · ${E(op.ticker)}</h4>
        ${regua}
        <div class="mv16-ck">${linhas}</div>
      </div>
      <div class="mv16-box">
        <h4>Monte Carlo do preço</h4>
        <div class="mv16-bar">${sel('data-mv-mch', ST.mcH, [[24, '24 candles'], [48, '48 candles'], [72, '72 candles'], [120, '120 candles']])}${sel('data-mv-mcm', ST.mcModo, [['regime', 'Mesmo regime'], ['completo', 'Histórico completo']])}<button type="button" class="mv16-chip on" data-mv-mc="1">▶ Simular</button></div>
        ${mcHtml || '<p class="mv16-pl-nota">Mostra a chance de bater cada alvo antes do stop, reamostrando os candles reais do próprio ativo.</p>'}
      </div>
      <div class="mv16-box">
        <h4>Estatística do sinal</h4>
        <div class="mv16-bar">${sel('data-mv-esh', ST.esH, [[1, '1 candle'], [3, '3 candles'], [5, '5 candles'], [10, '10 candles'], [20, '20 candles']])}<button type="button" class="mv16-chip on" data-mv-es="1">▶ Calcular</button></div>
        ${esHtml || '<p class="mv16-pl-nota">Mostra quantas vezes este sinal já apareceu no ativo e o que o preço fez depois.</p>'}
      </div>`;
  }

  function renderSwitcher(modo) {
    ensureCss();
    const m = modo || ST.modo;
    return `<div class="mv16-sw" role="tablist" aria-label="Visões do Técnico">
      <button type="button" role="tab" aria-selected="${m === 'oportunidades'}" class="${m === 'oportunidades' ? 'on' : ''}" data-mv-modo="oportunidades">⚡ Oportunidades</button>
      <button type="button" role="tab" aria-selected="${m === 'central'}" class="${m === 'central' ? 'on' : ''}" data-mv-modo="central">🧠 Central do Motor</button>
      <button type="button" role="tab" aria-selected="${m === 'grade'}" class="${m === 'grade' ? 'on' : ''}" data-mv-modo="grade">▦ Grade ao vivo</button>
      <button type="button" role="tab" aria-selected="${m === 'placar'}" class="${m === 'placar' ? 'on' : ''}" data-mv-modo="placar">🎯 Placar dos sinais</button>
      <button type="button" role="tab" aria-selected="${m === 'classico'}" class="${m === 'classico' ? 'on' : ''}" data-mv-modo="classico">📊 Scanner Clássico</button>
    </div>`;
  }

  function renderPanel(rows, opts = {}) {
    ensureCss();
    const tf = opts.tf || '1d';
    ST._market = String(opts.market || '').toUpperCase();
    const ops = listarComExtras(rows, tf);
    const compra = ops.filter(o => o.dir === 'buy' && !o.conflito).length;
    const venda = ops.filter(o => o.dir === 'sell' && !o.conflito).length;
    const conflitos = ops.filter(o => o.conflito).length;
    const confirmados = ops.filter(o => o.confirmado).length;
    // v1628: Trend Template de Minervini no S&P 500 inteiro (só na aba EUA; dados públicos do GitHub, zero Supabase).
    const mm = ST._market === 'US' && w.DiarioMinerviniSP500 ? w.DiarioMinerviniSP500 : null;

    const kpis = `<div class="mv16-kpis">
      <div class="mv16-kpi"><span>Ativos</span><b>${ops.length}</b></div>
      <div class="mv16-kpi up"><span>Compra</span><b>▲ ${compra}</b></div>
      <div class="mv16-kpi dn"><span>Venda</span><b>▼ ${venda}</b></div>
      <div class="mv16-kpi gd"><span>Conf.</span><b>${confirmados}</b></div>
      <div class="mv16-kpi"><span>Conflito</span><b>${conflitos}</b></div>
    </div>`;

    if (ST.modo === 'grade') {
      return `<section class="mv16" data-mv-root="1">${opts.hideSwitcher ? '' : renderSwitcher('grade')}${kpis}${renderGrade(ops, tf)}</section>`;
    }
    if (ST.modo === 'placar') {
      if (ST._placarConferido !== ST._market && ST._fonte?.conferirPlacar) {
        ST._placarConferido = ST._market;
        Promise.resolve().then(() => conferirPlacar(ST._fonte.render)).catch(() => {});
      }
      return `<section class="mv16" data-mv-root="1">${opts.hideSwitcher ? '' : renderSwitcher('placar')}${renderPlacar()}</section>`;
    }

    if (ST.modo === 'oportunidades') {
      const fil = filtrarOportunidades(ops);
      const cards = fil.length
        ? `<div class="mv16-grid">${fil.map(o => {
          const cls = o.conflito ? 'conf' : o.dir;
          const notaCls = o.conflito ? '' : (o.dir === 'buy' ? 'ok' : 'dn');
          const desp = ST._despachados.has(o.key);
          return `<article class="mv16-card ${cls}" data-mv-abrir="${E(o.key)}">
            <div class="mv16-hd">
              <div style="display:flex;align-items:center;gap:7px;min-width:0">${mvLogo(o.ticker, 24)}<div style="min-width:0"><span class="mv16-tk">${E(o.ticker)}</span><span class="mv16-mk">${E(o.market)} · ${E(o.tf)}</span></div></div>
              <span class="mv16-nota ${notaCls}">${E(o.letra)} · ${o.pontos}</span>
            </div>
            <div class="mv16-mid">
              <span class="mv16-dir ${cls}">${o.conflito ? '⚠ Conflito (aguardar)' : (o.dir === 'buy' ? '▲ Compra' : '▼ Venda')}${o.confirmado ? ' confirmada' : ''}</span>
              <span class="mv16-px">${fmt(o.preco)} ${o.varDia !== null ? `<small style="color:${o.varDia >= 0 ? 'var(--mv-up2)' : 'var(--mv-dn2)'}">${fmtPct(o.varDia)}</small>` : ''}</span>
            </div>
            <div class="mv16-tags">
              ${o.estNomes.slice(0, 3).map(n => `<span class="mv16-tag">${E(n)}</span>`).join('')}
              ${o.paAtivos.slice(0, 2).map(n => `<span class="mv16-tag">${E(n)}</span>`).join('')}
              ${o.antiFomo.esticado ? '<span class="mv16-tag fomo">⚠ Esticado 2σ</span>' : ''}
              ${desp ? '<span class="mv16-tag teses">✓ Swing/Opções</span>' : ''}
            </div>
            <div class="mv16-plan">
              <div><span>Entrada</span><b>${fmt(o.entry)}</b></div>
              <div><span>Stop</span><b>${fmt(o.stop)}</b></div>
              <div><span>${E(o.alvoLabel || (o.aFavor1D ? 'Alvo 1 (3)' : 'Repique (1)'))}</span><b>${fmt(o.target1)}</b></div>
            </div>
            <div class="mv16-ft">
              <span>${E(o.fontePreco)} · ${o.rr !== null ? fmt(o.rr, 1) + 'x risco' : '—'}</span>
              <button type="button" data-mv-tv="${E(o.ticker)}">Gráfico TV</button>
            </div>
          </article>`;
        }).join('')}</div>`
        : `<div class="mv16-empty">${ops.length ? 'Nenhum ativo bate com os filtros atuais.' : 'Rode a varredura em "Atualizar" ou "Varrer" para alimentar o Motor Vivo com candles reais.'}</div>`;

      const logHtml = ST._log.length
        ? `<div class="mv16-log" aria-label="Fluxo de execução do motor">${ST._log.slice(0, 8).map(l => `<div class="${E(l.tipo)}">[${E(l.hora)}] ${E(l.msg)}</div>`).join('')}</div>`
        : '';

      return `<section class="mv16" data-mv-root="1">${opts.hideSwitcher ? '' : renderSwitcher('oportunidades')}${kpis}
        <div class="mv16-bar">
          <div class="mv16-chips">
            <button type="button" class="mv16-chip ${ST.dirFiltro === 'todos' ? 'on' : ''}" data-mv-dir="todos">Todos</button>
            <button type="button" class="mv16-chip up ${ST.dirFiltro === 'buy' ? 'on' : ''}" data-mv-dir="buy">▲ Compra</button>
            <button type="button" class="mv16-chip dn ${ST.dirFiltro === 'sell' ? 'on' : ''}" data-mv-dir="sell">▼ Venda</button>
            <button type="button" class="mv16-chip ${ST.dirFiltro === 'conflito' ? 'on' : ''}" data-mv-dir="conflito">⚠ Conflito</button>
          </div>
          <select data-mv-nota aria-label="Filtro de nota">
            <option value="todas"${ST.notaFiltro === 'todas' ? ' selected' : ''}>Todas notas</option>
            <option value="confirmadas"${ST.notaFiltro === 'confirmadas' ? ' selected' : ''}>Confirmadas</option>
            <option value="aplus"${ST.notaFiltro === 'aplus' ? ' selected' : ''}>Só A+</option>
            <option value="a"${ST.notaFiltro === 'a' ? ' selected' : ''}>A+ e A</option>
          </select>
          <select data-mv-est aria-label="Estratégia canônica">
            <option value="todas"${ST.estFiltro === 'todas' ? ' selected' : ''}>Todas estratégias</option>
            ${ESTRATEGIAS_META.map(e => `<option value="${e.id}"${ST.estFiltro === e.id ? ' selected' : ''}>${E(e.nome)}</option>`).join('')}
          </select>
          <input type="search" data-mv-busca value="${E(ST.busca)}" placeholder="Buscar ticker..." autocomplete="off">
          <button type="button" class="mv16-chip on" data-mv-sync="1" title="Enviar confirmados (Compra e Venda) para Swing & Opções">⇄ Teses${ST._ultimaSyncEm ? ' · ' + E(ST._ultimaSyncEm) : ''}</button>
        </div>
        ${cards}${logHtml}
      </section>`;
    }

    // Modo: Central do Motor (Neural Hub animado + Pilha de Decisão + Checklist do Piloto)
    const foco = ops.find(o => o.key === ST.focoKey) || ops[0] || null;
    if (foco) ST.focoKey = foco.key;
    const ck = montarChecklistPiloto(foco);

    const faixa = foco ? `<div class="mv16-faixa">
      <div><span>Direção</span><b style="color:${foco.conflito ? 'var(--mv-gd2)' : (foco.dir === 'buy' ? 'var(--mv-up2)' : 'var(--mv-dn2)')}">${foco.conflito ? 'CONFLITO' : (foco.dir === 'buy' ? '▲ COMPRA' : '▼ VENDA')}</b></div>
      <div><span>Entrada</span><b>${fmt(foco.entry)}</b></div>
      <div><span>Stop</span><b>${fmt(foco.stop)}</b></div>
      <div><span>${E(foco.aFavor1D ? 'Alvos (1D favor)' : 'Alvo (Repique)')}</span><b>${foco.alvos.map(a => a.tag + ' ' + fmt(a.valor)).join(' · ') || '—'}</b></div>
      <div><span>Nota / Fonte</span><b>${E(foco.letra)} (${foco.pontos}) · ${E(foco.fontePreco)}</b></div>
    </div>` : '';

    return `<section class="mv16${ST.pausado ? ' mv16-paused' : ''}" data-mv-root="1">${opts.hideSwitcher ? '' : renderSwitcher('central')}${kpis}
      <div class="mv16-central">
        <div class="mv16-hub-wrap">
          <div class="mv16-hub-top">
            <strong class="mv16-tit" style="font-size:13px">Central Neural Ao Vivo ${foco ? '· ' + E(foco.ticker) : ''}</strong>
            <div class="mv16-hub-ctrls">
              <button type="button" class="${ST.roleta ? 'on' : ''}" data-mv-roleta="1">Roleta: ${ST.roleta ? 'ON' : 'OFF'}</button>
              <button type="button" data-mv-pause="1">${ST.pausado ? '▶ Retomar' : '⏸ Pausar'}</button>
              <button type="button" data-mv-next="1">⏭ Próximo</button>
              <button type="button" data-mv-sync="1">⇄ Enviar Teses</button>
            </div>
          </div>
          ${faixa}
          ${foco?.antiFomo?.esticado ? `<p style="margin:0 0 8px;padding:6px 8px;border-radius:8px;background:rgba(245,158,11,.14);border:1px solid rgba(245,158,11,.45);color:var(--gf-amb-tx,#fcd34d);font-size:12px">⚠ ${E(foco.antiFomo.motivo)}</p>` : ''}
          ${renderNeuralSvg(foco)}
        </div>
        <div class="mv16-side">
          ${renderPlanoSetup(foco, tf)}
          <div class="mv16-box">
            <h4>Pilha de decisão (${ops.length})</h4>
            <div class="mv16-fila">
              ${ops.slice(0, 14).map(o => `<button type="button" class="${foco && foco.key === o.key ? 'on' : ''}" data-mv-foco="${E(o.key)}">
                <span><b style="color:${o.conflito ? 'var(--mv-gd2)' : (o.dir === 'buy' ? 'var(--mv-up2)' : 'var(--mv-dn2)')}">${o.conflito ? '⚠' : (o.dir === 'buy' ? '▲' : '▼')}</b> ${E(o.ticker)}</span>
                <span>${E(o.letra)} · ${o.pontos}</span>
              </button>`).join('') || '<p style="margin:0;color:#94a3b8;font-size:11px">Sem sinais carregados.</p>'}
            </div>
          </div>
          <div class="mv16-box">
            <h4>Checklist do Piloto (6 itens)</h4>
            <div class="mv16-ck">
              ${ck.map(item => `<div class="mv16-ck-row ${item.ok ? 'ok' : 'no'}"><span>${E(item.nome)}</span><b>${item.ok ? '✓' : '✕'} ${E(item.det)}</b></div>`).join('') || '<p style="margin:0;color:#94a3b8;font-size:11px">Selecione um ativo.</p>'}
            </div>
          </div>
          ${mm ? mm.renderCentral(foco ? foco.ticker : '') : ''}
        </div>
      </div>
    </section>`;
  }

  function startRoleta(getRows, getTf, onTick) {
    stopRoleta();
    ST._roletaTimer = setInterval(() => {
      if (!ST.roleta || ST.pausado || ST.modo !== 'central') return;
      const ops = listarComExtras(getRows(), getTf());
      if (ops.length < 2) return;
      const i = ops.findIndex(o => o.key === ST.focoKey);
      ST.focoKey = ops[(i + 1) % ops.length].key;
      onTick();
    }, 6000);
  }

  function stopRoleta() {
    if (ST._roletaTimer) {
      clearInterval(ST._roletaTimer);
      ST._roletaTimer = 0;
    }
  }

  function handleAction(ev, ctx) {
    const t = ev.target;
    if (!t || typeof t.closest !== 'function') return false;
    if (w.DiarioMinerviniSP500?.handleAction?.(ev, ctx)) return true;
    const sw = t.closest('[data-mv-modo]');
    if (sw) {
      ST.modo = sw.dataset.mvModo;
      ctx?.render?.();
      return true;
    }
    const gr = t.closest('[data-mv-grade]');
    if (gr) {
      const n = Number(gr.dataset.mvGrade);
      if ([4, 6, 9].includes(n)) ST.gradeN = n;
      ctx?.render?.();
      return true;
    }
    if (t.closest('[data-mv-conferir]')) {
      void conferirPlacar(ctx?.render);
      return true;
    }
    const calc = t.closest('[data-mv-mc],[data-mv-es]');
    if (calc) {
      const tf = ctx?.getTf?.() || '1d';
      const ops = listarComExtras(ctx?.getRows?.() || [], tf);
      const op = ops.find(o => o.key === ST.focoKey) || ops[0];
      void calcularSetup(calc.hasAttribute('data-mv-mc') ? 'mc' : 'es', op, tf, ctx?.render);
      return true;
    }
    const dir = t.closest('[data-mv-dir]');
    if (dir) {
      ST.dirFiltro = dir.dataset.mvDir;
      ctx?.render?.();
      return true;
    }
    const abrir = t.closest('[data-mv-abrir]');
    if (abrir && !t.closest('[data-mv-tv]')) {
      ST.focoKey = abrir.dataset.mvAbrir;
      ST.modo = 'central';
      ctx?.render?.();
      return true;
    }
    const foco = t.closest('[data-mv-foco]');
    if (foco) {
      ST.focoKey = foco.dataset.mvFoco;
      ctx?.render?.();
      return true;
    }
    const tv = t.closest('[data-mv-tv]');
    if (tv) {
      ev.stopPropagation();
      ctx?.abrirGrafico?.(tv.dataset.mvTv);
      return true;
    }
    if (t.closest('[data-mv-roleta]')) {
      ST.roleta = !ST.roleta;
      ctx?.render?.();
      return true;
    }
    if (t.closest('[data-mv-pause]')) {
      ST.pausado = !ST.pausado;
      ctx?.render?.();
      return true;
    }
    if (t.closest('[data-mv-next]')) {
      const ops = listarComExtras(ctx?.getRows?.() || [], ctx?.getTf?.() || '1d');
      if (ops.length) {
        const i = ops.findIndex(o => o.key === ST.focoKey);
        ST.focoKey = ops[(i + 1) % ops.length].key;
      }
      ctx?.render?.();
      return true;
    }
    if (t.closest('[data-mv-sync]')) {
      const ops = listarComExtras(ctx?.getRows?.() || [], ctx?.getTf?.() || '1d');
      despacharConfirmados(ops, { tf: ctx?.getTf?.() || '1d', forcar: true });
      ctx?.render?.();
      return true;
    }
    return false;
  }

  function handleChange(ev, ctx) {
    const t = ev.target;
    if (!t) return false;
    if (w.DiarioMinerviniSP500?.handleChange?.(ev, ctx)) return true;
    if (t.matches?.('[data-mv-nota]')) { ST.notaFiltro = t.value; ctx?.render?.(); return true; }
    if (t.matches?.('[data-mv-mch]')) { const v = Number(t.value); if ([24, 48, 72, 120].includes(v)) ST.mcH = v; ctx?.render?.(); return true; }
    if (t.matches?.('[data-mv-mcm]')) { if (['regime', 'completo'].includes(t.value)) ST.mcModo = t.value; ctx?.render?.(); return true; }
    if (t.matches?.('[data-mv-esh]')) { const v = Number(t.value); if ([1, 3, 5, 10, 20].includes(v)) ST.esH = v; ctx?.render?.(); return true; }
    if (t.matches?.('[data-mv-est]')) { ST.estFiltro = t.value; ctx?.render?.(); return true; }
    if (t.matches?.('[data-mv-busca]')) { ST.busca = t.value; ctx?.render?.(); return true; }
    return false;
  }

  return Object.freeze({
    VERSAO,
    ESTRATEGIAS_META,
    MODULOS_NEURAIS,
    state: ST,
    getModo: () => ST.modo,
    setModo: m => { if (['oportunidades', 'central', 'classico', 'grade', 'placar'].includes(m)) ST.modo = m; },
    configurar,
    situacaoZona,
    predicadoDoSinal,
    renderPlacar,
    conferirPlacar,
    textoConferencia,
    renderGrade,
    renderPlanoSetup,
    calcularSetup,
    detectarPriceAction,
    avaliarAntiFomo,
    avaliarHierarquiaAlvos,
    classificarOportunidade,
    listarOportunidades,
    listarComExtras,
    montarChecklistPiloto,
    despacharConfirmados,
    renderSwitcher,
    renderPanel,
    startRoleta,
    stopRoleta,
    handleAction,
    handleChange
  });
});
