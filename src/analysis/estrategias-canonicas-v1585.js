/* v1585 — Motor Canônico Oficial de Estratégias (Manual Complementar v1.6)
 *
 * Arquitetura canônica (Seção 2 do Manual v1.6):
 * - Cada metodologia mantém identidade própria (sem fundir em score genérico).
 * - O motor central calcula o sinal uma única vez (contexto, setup, gatilho, invalidação, saída e estado).
 * - Research > Técnico, Swing Trade e Opções (em Teses) consomem o mesmo sinal canônico.
 * - Regras clássicas/documentadas ficam separadas de presets/adaptações do aplicativo (preset v1522).
 */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioEstrategiasCanonicas = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const VERSAO_MANUAL = 'v1.6';
  const VERSAO_MOTOR = 'v1585-onda3-oficial';

  const ESTADOS = Object.freeze({
    CONTEXTO_FAVORAVEL: 'contexto_favoravel',
    SETUP_EM_FORMACAO: 'setup_em_formacao',
    AGUARDANDO_GATILHO: 'aguardando_gatilho',
    ACIONADO: 'acionado',
    INVALIDADO: 'invalidado',
    EXPIRADO: 'expirado',
    NEUTRO: 'neutro'
  });

  const CONFIABILIDADE = Object.freeze({
    CLASSICA_DOCUMENTADA: 'classica_documentada',
    INTERPRETACAO_OPERACIONAL: 'interpretacao_operacional',
    PRESET_V1522: 'preset_v1522',
    PENDENTE: 'pendente'
  });

  /* ---------- Utilitários matemáticos puros (zero look-ahead) ---------- */
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);

  function normalizarCandles(raw) {
    if (!Array.isArray(raw)) return [];
    const out = [];
    for (let i = 0; i < raw.length; i++) {
      const r = raw[i];
      if (!r) continue;
      let t, o, h, l, c, v;
      if (Array.isArray(r)) {
        t = Number(r[0]); o = Number(r[1]); h = Number(r[2]); l = Number(r[3]); c = Number(r[4]); v = Number(r[5] || 0);
      } else {
        t = Number(r.t ?? r.time ?? i + 1);
        c = Number(r.c ?? r.close ?? 0);
        o = Number(r.o ?? r.open ?? c);
        h = Number(r.h ?? r.high ?? Math.max(o, c));
        l = Number(r.l ?? r.low ?? Math.min(o, c));
        v = Number(r.v ?? r.volume ?? 0);
      }
      if (!fin(c) || c <= 0) continue;
      if (!fin(o) || o <= 0) o = c;
      if (!fin(h) || h <= 0) h = Math.max(o, c);
      if (!fin(l) || l <= 0) l = Math.min(o, c);
      out.push({ t, o, h: Math.max(h, o, c), l: Math.min(l, o, c), c, v: fin(v) && v > 0 ? v : 0 });
    }
    return out;
  }

  function sma(arr, n, endIdx) {
    const end = endIdx == null ? arr.length - 1 : endIdx;
    if (end - n + 1 < 0 || n <= 0) return null;
    let s = 0;
    for (let i = end - n + 1; i <= end; i++) s += arr[i];
    return s / n;
  }

  function emaSeries(arr, n) {
    const out = new Array(arr.length).fill(null);
    if (arr.length < n || n <= 0) return out;
    let sum = 0;
    for (let i = 0; i < n; i++) sum += arr[i];
    let prev = sum / n;
    out[n - 1] = prev;
    const k = 2 / (n + 1);
    for (let i = n; i < arr.length; i++) {
      prev = arr[i] * k + prev * (1 - k);
      out[i] = prev;
    }
    return out;
  }

  function atr(candles, n, endIdx) {
    const end = endIdx == null ? candles.length - 1 : endIdx;
    if (end < n || n <= 0) return null;
    let s = 0;
    for (let i = end - n + 1; i <= end; i++) {
      const cur = candles[i], prev = candles[i - 1];
      const tr = Math.max(cur.h - cur.l, Math.abs(cur.h - prev.c), Math.abs(cur.l - prev.c));
      s += tr;
    }
    return s / n;
  }

  function stdev(arr, n, endIdx) {
    const end = endIdx == null ? arr.length - 1 : endIdx;
    const m = sma(arr, n, end);
    if (m == null) return null;
    let acc = 0;
    for (let i = end - n + 1; i <= end; i++) {
      const d = arr[i] - m;
      acc += d * d;
    }
    return Math.sqrt(acc / n);
  }

  function calcObvSeries(candles) {
    const out = new Array(candles.length).fill(0);
    for (let i = 1; i < candles.length; i++) {
      if (candles[i].c > candles[i - 1].c) out[i] = out[i - 1] + candles[i].v;
      else if (candles[i].c < candles[i - 1].c) out[i] = out[i - 1] - candles[i].v;
      else out[i] = out[i - 1];
    }
    return out;
  }

  function calcMacd(closes, fast = 12, slow = 26, sig = 9) {
    if (closes.length < slow + sig) return null;
    const ef = emaSeries(closes, fast);
    const es = emaSeries(closes, slow);
    const macdArr = [];
    for (let i = 0; i < closes.length; i++) {
      if (ef[i] != null && es[i] != null) macdArr.push(ef[i] - es[i]);
    }
    if (macdArr.length < sig) return null;
    const sigArr = emaSeries(macdArr, sig);
    const lastM = macdArr[macdArr.length - 1];
    const lastS = sigArr[sigArr.length - 1];
    return { macd: lastM, signal: lastS, hist: lastS != null ? lastM - lastS : null };
  }

  function criarSinalCanonico(base) {
    return Object.assign({
      versaoManual: VERSAO_MANUAL,
      versaoMotor: VERSAO_MOTOR,
      candleFechado: true,
      estado: ESTADOS.NEUTRO,
      direcao: 'neutro',
      confianca: 'media',
      contexto: '',
      setup: '',
      gatilho: null,
      stop: null,
      alvo: null,
      invalidacao: '',
      saida: '',
      horizonte: 'swing',
      evidencias: [],
      adaptacoes: [],
      checklist: [],
      bloqueios: [],
      timestamp: Date.now()
    }, base);
  }

  /* ---------- 1. Tchacabum (Manual Seção 29) ---------- */
  function avaliarTchacabum(candles, opts = {}) {
    const n = candles.length;
    if (n < 30) {
      return criarSinalCanonico({
        id: 'tchacabum', nome: 'Tchacabum · Fechamento-chave na MMA21', autor: 'Comunidade / Preset v1522',
        manualSecao: '29', familia: 'reversao', tipo: 'tecnica',
        confiabilidade: CONFIABILIDADE.PRESET_V1522, timeframe: opts.timeframe || '1d',
        bloqueios: ['Histórico insuficiente (mínimo 30 candles fechados).']
      });
    }
    const closes = candles.map((c) => c.c);
    const ema9 = emaSeries(closes, 9);
    const last = n - 1;
    const sma21Cur = sma(closes, 21, last);
    const sma21Prev = sma(closes, 21, last - 1);
    const sma21_5 = sma(closes, 21, last - 5);

    // Regra v1522: pelo menos 8 dos últimos 10 fechamentos anteriores estavam de um lado da MMA21
    let abaixoAntes = 0, acimaAntes = 0;
    for (let i = last - 10; i <= last - 1; i++) {
      const m = sma(closes, 21, i);
      if (m == null) continue;
      if (closes[i] < m) abaixoAntes++;
      else if (closes[i] > m) acimaAntes++;
    }

    const ladoAlta = abaixoAntes >= 8 && closes[last] > sma21Cur;
    const ladoBaixa = acimaAntes >= 8 && closes[last] < sma21Cur;
    const mme9InclinadaAlta = ema9[last] > ema9[last - 1] && ema9[last - 1] >= ema9[last - 2];
    const mme9InclinadaBaixa = ema9[last] < ema9[last - 1] && ema9[last - 1] <= ema9[last - 2];
    const cruzamentoAlta = ema9[last] > sma21Cur;
    const cruzamentoBaixa = ema9[last] < sma21Cur;
    const inclinacaoAlta = sma21Cur > sma21Prev && sma21Prev >= sma21_5;
    const inclinacaoBaixa = sma21Cur < sma21Prev && sma21Prev <= sma21_5;

    let estado = ESTADOS.NEUTRO, direcao = 'neutro';
    const etapas = [];
    if (mme9InclinadaAlta) etapas.push('1-Antecipação MME9 (alta)');
    if (mme9InclinadaBaixa) etapas.push('1-Antecipação MME9 (baixa)');
    if (ladoAlta) {
      etapas.push('2-Fechamento-chave acima da MMA21 (após ' + abaixoAntes + '/10 abaixo)');
      direcao = 'compra';
      estado = cruzamentoAlta && inclinacaoAlta ? ESTADOS.ACIONADO : ESTADOS.AGUARDANDO_GATILHO;
    } else if (ladoBaixa) {
      etapas.push('2-Fechamento-chave abaixo da MMA21 (após ' + acimaAntes + '/10 acima)');
      direcao = 'venda';
      estado = cruzamentoBaixa && inclinacaoBaixa ? ESTADOS.ACIONADO : ESTADOS.AGUARDANDO_GATILHO;
    } else if (mme9InclinadaAlta && closes[last] < sma21Cur && abaixoAntes >= 6) {
      direcao = 'compra';
      estado = ESTADOS.SETUP_EM_FORMACAO;
    } else if (mme9InclinadaBaixa && closes[last] > sma21Cur && acimaAntes >= 6) {
      direcao = 'venda';
      estado = ESTADOS.SETUP_EM_FORMACAO;
    }

    if (cruzamentoAlta && direcao === 'compra') etapas.push('3-Cruzamento MME9 > MMA21');
    if (cruzamentoBaixa && direcao === 'venda') etapas.push('3-Cruzamento MME9 < MMA21');
    if (inclinacaoAlta && direcao === 'compra') etapas.push('5-Inclinação ascendente da MMA21');
    if (inclinacaoBaixa && direcao === 'venda') etapas.push('5-Inclinação descendente da MMA21');

    const curBar = candles[last];
    const a = atr(candles, 14, last) || (curBar.c * 0.02);
    const stop = direcao === 'compra' ? Number((Math.min(curBar.l, sma21Cur) - a * 0.4).toFixed(4))
      : direcao === 'venda' ? Number((Math.max(curBar.h, sma21Cur) + a * 0.4).toFixed(4)) : null;
    const risco = stop != null ? Math.abs(curBar.c - stop) : a;
    const alvo = direcao === 'compra' ? Number((curBar.c + risco * 2).toFixed(4))
      : direcao === 'venda' ? Number((curBar.c - risco * 2).toFixed(4)) : null;

    return criarSinalCanonico({
      id: 'tchacabum', nome: 'Tchacabum · Fechamento-chave na MMA21', autor: 'Comunidade / Preset v1522',
      manualSecao: '29', familia: 'reversao', tipo: 'tecnica',
      confiabilidade: CONFIABILIDADE.PRESET_V1522, timeframe: opts.timeframe || '1d',
      estado, direcao,
      confianca: estado === ESTADOS.ACIONADO ? 'alta' : estado === ESTADOS.AGUARDANDO_GATILHO ? 'media' : 'baixa',
      contexto: 'Permanência prolongada de um lado da MMA21 com monitoramento de 5 estágios separados.',
      setup: etapas.join(' → ') || 'Sem fechamento-chave ou antecipação clara na MMA21.',
      gatilho: direcao === 'compra' ? Number(curBar.h.toFixed(4)) : direcao === 'venda' ? Number(curBar.l.toFixed(4)) : null,
      stop, alvo,
      invalidacao: 'Retorno e permanência do preço no lado anterior da MMA21 invalidam o alerta.',
      saida: 'Condução pela MME9 ou alvo 2× risco após confirmação de alinhamento.',
      evidencias: etapas,
      adaptacoes: ['Condição de >=8/10 fechamentos preservada como preset v1522 (não universal).']
    });
  }

  /* ---------- 2. Mário Pisani (Manual Seção 30) ---------- */
  function avaliarPisani(candles, opts = {}) {
    const n = candles.length;
    if (n < 210) {
      return criarSinalCanonico({
        id: 'pisani', nome: 'Mário Pisani · Pivô, Rompimento & Pullback', autor: 'Mário Pisani',
        manualSecao: '30', familia: 'price_action_rompimento', tipo: 'tecnica',
        confiabilidade: CONFIABILIDADE.PRESET_V1522, timeframe: opts.timeframe || '1d',
        bloqueios: ['Histórico insuficiente para MM200 (mínimo 210 candles).']
      });
    }
    const closes = candles.map((c) => c.c);
    const obv = calcObvSeries(candles);
    const last = n - 1;
    const mm20 = sma(closes, 20, last);
    const mm200 = sma(closes, 200, last);
    const a = atr(candles, 14, last) || closes[last] * 0.02;

    // Pivô de 8 barras (preset v1522) sem usar barra futura
    let hi8 = -Infinity, lo8 = Infinity;
    for (let i = last - 8; i <= last - 1; i++) {
      if (candles[i].h > hi8) hi8 = candles[i].h;
      if (candles[i].l < lo8) lo8 = candles[i].l;
    }
    const obvSma20 = sma(obv, 20, last);
    const obvOkAlta = obv[last] > obvSma20;
    const obvOkBaixa = obv[last] < obvSma20;
    const tendAlta = closes[last] > mm20 && mm20 > mm200;
    const tendBaixa = closes[last] < mm20 && mm20 < mm200;
    const distMm20Atr = Math.abs(closes[last] - mm20) / Math.max(1e-6, a);
    const pullbackProx = distMm20Atr <= 1.2;

    let estado = ESTADOS.NEUTRO, direcao = 'neutro';
    const ev = [];
    if (tendAlta) {
      direcao = 'compra';
      ev.push('Tendência compradora: Preço > MM20 > MM200');
      if (candles[last].c > hi8) {
        estado = obvOkAlta ? ESTADOS.ACIONADO : ESTADOS.AGUARDANDO_GATILHO;
        ev.push('Rompimento do pivô de 8 barras (' + hi8.toFixed(2) + ')');
      } else if (pullbackProx) {
        estado = ESTADOS.SETUP_EM_FORMACAO;
        ev.push('Pullback próximo à MM20 (' + distMm20Atr.toFixed(2) + ' ATR)');
      } else {
        estado = ESTADOS.CONTEXTO_FAVORAVEL;
      }
      if (obvOkAlta) ev.push('OBV auxiliar confirma fluxo comprador');
    } else if (tendBaixa) {
      direcao = 'venda';
      ev.push('Tendência vendedora: Preço < MM20 < MM200');
      if (candles[last].c < lo8) {
        estado = obvOkBaixa ? ESTADOS.ACIONADO : ESTADOS.AGUARDANDO_GATILHO;
        ev.push('Rompimento baixista do pivô de 8 barras (' + lo8.toFixed(2) + ')');
      } else if (pullbackProx) {
        estado = ESTADOS.SETUP_EM_FORMACAO;
        ev.push('Pullback na MM20 (' + distMm20Atr.toFixed(2) + ' ATR)');
      } else {
        estado = ESTADOS.CONTEXTO_FAVORAVEL;
      }
      if (obvOkBaixa) ev.push('OBV auxiliar confirma fluxo vendedor');
    }

    const stop = direcao === 'compra' ? Number(Math.min(candles[last].l, mm20 - a * 0.5).toFixed(4))
      : direcao === 'venda' ? Number(Math.max(candles[last].h, mm20 + a * 0.5).toFixed(4)) : null;
    const risco = stop != null ? Math.abs(closes[last] - stop) : a;
    const alvo = direcao === 'compra' ? Number((closes[last] + risco * 2).toFixed(4))
      : direcao === 'venda' ? Number((closes[last] - risco * 2).toFixed(4)) : null;

    return criarSinalCanonico({
      id: 'pisani', nome: 'Mário Pisani · Pivô, Rompimento & Pullback', autor: 'Mário Pisani',
      manualSecao: '30', familia: 'price_action_rompimento', tipo: 'tecnica',
      confiabilidade: CONFIABILIDADE.PRESET_V1522, timeframe: opts.timeframe || '1d',
      estado, direcao,
      confianca: estado === ESTADOS.ACIONADO ? 'alta' : 'media',
      contexto: 'Alinhamento MM20/MM200 com leitura separada de pivô/pullback e OBV auxiliar.',
      setup: ev.join(' · ') || 'Fora de tendência alinhada MM20/MM200.',
      gatilho: direcao === 'compra' ? Number(hi8.toFixed(4)) : direcao === 'venda' ? Number(lo8.toFixed(4)) : null,
      stop, alvo,
      invalidacao: 'Perda da MM20 com eliminação do pivô ou fechamento contrário ao rompimento.',
      saida: 'Parcial na razão de risco e condução pela MM9/MM20 ou pivô.',
      evidencias: ev,
      adaptacoes: ['Pivô de 8 barras, pullback <= 1,2 ATR e OBV como filtro formam o preset Pisani Breakout+OBV (v1522).']
    });
  }

  /* ---------- 3. Mark Minervini — SEPA (Manual v1.6 Seção 1 — Híbrida) ---------- */
  function avaliarMinerviniSepa(candles, opts = {}) {
    const n = candles.length;
    if (n < 252) {
      return criarSinalCanonico({
        id: 'minervini_sepa', nome: 'Mark Minervini · SEPA (Trend Template + VCP + Fundamentos)', autor: 'Mark Minervini',
        manualSecao: 'v1.6-1', familia: 'hibrida_lideranca', tipo: 'hibrida',
        confiabilidade: CONFIABILIDADE.PRESET_V1522, timeframe: opts.timeframe || '1d',
        bloqueios: ['Histórico insuficiente para 52 semanas (mínimo 252 candles).']
      });
    }
    const closes = candles.map((c) => c.c);
    const last = n - 1;
    const mm50 = sma(closes, 50, last);
    const mm150 = sma(closes, 150, last);
    const mm200 = sma(closes, 200, last);
    const mm200_1m = sma(closes, 200, last - 22);
    let hi52 = -Infinity, lo52 = Infinity;
    for (let i = last - 251; i <= last; i++) {
      if (candles[i].h > hi52) hi52 = candles[i].h;
      if (candles[i].l < lo52) lo52 = candles[i].l;
    }
    const rs = fin(opts.rs) ? opts.rs : null;
    const c1 = closes[last] > mm150 && closes[last] > mm200;
    const c2 = mm150 > mm200;
    const c3 = mm200 > mm200_1m;
    const c4 = mm50 > mm150 && mm50 > mm200;
    const c5 = closes[last] > mm50;
    const c6 = closes[last] >= lo52 * 1.30;
    const c7 = closes[last] >= hi52 * 0.75;
    const c8 = rs != null ? rs >= 70 : false;
    const ttScore = [c1, c2, c3, c4, c5, c6, c7, c8].filter(Boolean).length;

    // VCP preset v1522: 3 blocos de 20 barras com amplitudes e volumes decrescentes
    const rangeBloco = (ini, fim) => {
      let mx = -Infinity, mn = Infinity, vSum = 0;
      for (let i = ini; i <= fim; i++) {
        if (candles[i].h > mx) mx = candles[i].h;
        if (candles[i].l < mn) mn = candles[i].l;
        vSum += candles[i].v;
      }
      return { amp: mn > 0 ? (mx - mn) / mn : 0, vol: vSum / Math.max(1, fim - ini + 1), topo: mx, fundo: mn };
    };
    const b1 = rangeBloco(last - 60, last - 41);
    const b2 = rangeBloco(last - 40, last - 21);
    const b3 = rangeBloco(last - 20, last - 1);
    const vcpOk = b1.amp > b2.amp && b2.amp > b3.amp && (b1.vol === 0 || b3.vol <= b1.vol);
    const pivotVcp = b3.topo;
    const rompeuPivot = closes[last] > pivotVcp;

    // Filtro fundamentalista obrigatório da v1.6
    const f = opts.fundamentos || null;
    const bloqueios = [];
    const checklistFund = [];
    let fundAprovado = false;
    if (!f) {
      checklistFund.push('Fundamentos (EPS/Receita/Margens/ROE): nao_disponivel_nao_verificado');
      bloqueios.push('Dados fundamentalistas ausentes (não aprovado como SEPA completo).');
    } else {
      const epsOk = fin(f.epsCresc) ? f.epsCresc > 0 : null;
      const recOk = fin(f.receitaCresc) ? f.receitaCresc > 0 : null;
      const marOk = f.margemOk != null ? !!f.margemOk : (fin(f.roe) ? f.roe > 0 : null);
      if (epsOk === false || recOk === false || marOk === false) {
        bloqueios.push('Filtro fundamentalista SEPA reprovado (deterioração de lucro/receita/margens).');
      } else if (epsOk === true && recOk === true) {
        fundAprovado = true;
      } else {
        bloqueios.push('Critérios fundamentalistas incompletos (marcado não verificado).');
      }
      checklistFund.push(`EPS cresc.: ${epsOk == null ? 'não verificado' : f.epsCresc + '%'} (${f.periodo || 'N/D'})`);
      checklistFund.push(`Receita cresc.: ${recOk == null ? 'não verificado' : f.receitaCresc + '%'}`);
    }

    let estado = ESTADOS.NEUTRO, direcao = 'neutro';
    if (ttScore >= 7 && c1 && c2 && c3 && c4 && c5 && c6 && c7) {
      direcao = 'compra';
      if (bloqueios.length && f && (f.epsCresc < 0 || f.receitaCresc < 0)) {
        estado = ESTADOS.INVALIDADO;
      } else if (vcpOk && rompeuPivot && fundAprovado) {
        estado = ESTADOS.ACIONADO;
      } else if (vcpOk) {
        estado = ESTADOS.AGUARDANDO_GATILHO;
      } else {
        estado = ESTADOS.CONTEXTO_FAVORAVEL;
      }
    }

    const stop = direcao === 'compra' ? Number(b3.fundo.toFixed(4)) : null;
    const risco = stop != null ? Math.max(0.01, closes[last] - stop) : closes[last] * 0.05;
    const alvo = direcao === 'compra' ? Number((closes[last] + risco * 2.5).toFixed(4)) : null;

    return criarSinalCanonico({
      id: 'minervini_sepa', nome: 'Mark Minervini · SEPA (Trend Template + VCP + Fundamentos)', autor: 'Mark Minervini',
      manualSecao: 'v1.6-1', familia: 'hibrida_lideranca', tipo: 'hibrida',
      confiabilidade: CONFIABILIDADE.PRESET_V1522, timeframe: opts.timeframe || '1d',
      estado, direcao,
      confianca: estado === ESTADOS.ACIONADO ? 'alta' : fundAprovado ? 'media' : 'baixa',
      contexto: `Trend Template ${ttScore}/8${rs == null ? ' (RS proxy ausente)' : ` · RS ${rs}`}`,
      setup: vcpOk ? `VCP 3 blocos (${(b1.amp * 100).toFixed(1)}% > ${(b2.amp * 100).toFixed(1)}% > ${(b3.amp * 100).toFixed(1)}%)` : 'Sem contração progressiva VCP nos 3 blocos.',
      gatilho: direcao === 'compra' ? Number(pivotVcp.toFixed(4)) : null,
      stop, alvo,
      invalidacao: 'Perda do fundo da última contração VCP ou deterioração fundamental relevante.',
      saida: 'Stop técnico abaixo da base + proteção progressiva.',
      evidencias: [`Template ${ttScore}/8`, ...(vcpOk ? ['VCP válido (T1 > T2 > T3)'] : []), ...checklistFund],
      checklist: checklistFund,
      bloqueios,
      adaptacoes: ['Preset v1522: RS >= 70, VCP 3 blocos de 20 barras e 252 barras.']
    });
  }

  /* ---------- 4. William O'Neil — CAN SLIM Completo (Manual v1.6 Seção 2 — Híbrida) ---------- */
  function avaliarOneilCanslim(candles, opts = {}) {
    const n = candles.length;
    const f = opts.fundamentos || null;
    const hasFund = !!(f && fin(f.epsTrimCresc) && fin(f.epsAnualCresc));
    const nome = hasFund ? 'William O’Neil · CAN SLIM completo' : 'William O’Neil · CAN SLIM — módulo técnico adaptado';
    if (n < 120) {
      return criarSinalCanonico({
        id: 'oneil_canslim', nome, autor: 'William O’Neil',
        manualSecao: 'v1.6-2', familia: 'hibrida_lideranca', tipo: 'hibrida',
        confiabilidade: CONFIABILIDADE.INTERPRETACAO_OPERACIONAL, timeframe: opts.timeframe || '1d',
        bloqueios: ['Histórico insuficiente (mínimo 120 candles).']
      });
    }
    const closes = candles.map((c) => c.c);
    const vols = candles.map((c) => c.v);
    const last = n - 1;
    const mm50 = sma(closes, 50, last);
    const vol50 = sma(vols, 50, last - 1) || 0;

    // Flat Base / Cup breakout simplificado sem look-ahead (janela 35 barras anteriores)
    let topoBase = -Infinity, fundoBase = Infinity;
    for (let i = last - 35; i <= last - 1; i++) {
      if (candles[i].h > topoBase) topoBase = candles[i].h;
      if (candles[i].l < fundoBase) fundoBase = candles[i].l;
    }
    const profBase = topoBase > 0 ? (topoBase - fundoBase) / topoBase : 1;
    const baseValida = profBase <= 0.35 && profBase >= 0.04;
    const volConfirm = vol50 > 0 ? candles[last].v >= vol50 * 1.4 : false;
    const mercadoFavoravel = opts.marketDirection ? opts.marketDirection === 'alta' : closes[last] > mm50;

    const bloqueios = [];
    const checklist = [
      `C (EPS trimestral): ${f && fin(f.epsTrimCresc) ? f.epsTrimCresc + '%' : 'nao_disponivel_nao_verificado'}`,
      `A (EPS anual): ${f && fin(f.epsAnualCresc) ? f.epsAnualCresc + '%' : 'nao_disponivel_nao_verificado'}`,
      `N (Catalisador): ${f?.catalisador || 'nao_disponivel_nao_verificado'}`,
      `S (Oferta/Demanda): Volume ${volConfirm ? 'acima de +40% da média 50d' : 'normal'}`,
      `L (Líder): ${fin(opts.rs) ? 'RS ' + opts.rs : 'nao_disponivel_nao_verificado'}`,
      `I (Institucional): ${f?.institucional || 'nao_disponivel_nao_verificado'}`,
      `M (Direção do Mercado): ${mercadoFavoravel ? 'favorável' : 'cautela/correção'}`
    ];

    if (!hasFund) {
      bloqueios.push('Componentes C/A/N/I indisponíveis — classificado como módulo técnico adaptado (v1.6).');
    } else if (f.epsTrimCresc <= 0 || f.epsAnualCresc <= 0) {
      bloqueios.push('Filtros obrigatórios C/A reprovados — compra bloqueada.');
    }

    let estado = ESTADOS.NEUTRO, direcao = 'neutro';
    if (baseValida && mercadoFavoravel) {
      direcao = 'compra';
      if (hasFund && f.epsTrimCresc > 0 && f.epsAnualCresc > 0 && closes[last] > topoBase && volConfirm) {
        estado = ESTADOS.ACIONADO;
      } else if (closes[last] <= topoBase) {
        estado = ESTADOS.AGUARDANDO_GATILHO;
      } else {
        estado = ESTADOS.CONTEXTO_FAVORAVEL;
      }
    }

    const stop = direcao === 'compra' ? Number((closes[last] * 0.92).toFixed(4)) : null;
    const alvo = direcao === 'compra' ? Number((closes[last] * 1.20).toFixed(4)) : null;

    return criarSinalCanonico({
      id: 'oneil_canslim', nome, autor: 'William O’Neil',
      manualSecao: 'v1.6-2', familia: 'hibrida_lideranca', tipo: 'hibrida',
      confiabilidade: hasFund ? CONFIABILIDADE.CLASSICA_DOCUMENTADA : CONFIABILIDADE.INTERPRETACAO_OPERACIONAL,
      timeframe: opts.timeframe || '1d',
      estado, direcao,
      confianca: estado === ESTADOS.ACIONADO ? 'alta' : hasFund ? 'media' : 'baixa',
      contexto: `Base ${(profBase * 100).toFixed(1)}% · Mercado ${mercadoFavoravel ? 'favorável' : 'desfavorável'}`,
      setup: baseValida ? `Base construtiva com pivô em ${topoBase.toFixed(2)}` : 'Sem base construtiva válida (<=35%).',
      gatilho: direcao === 'compra' ? Number(topoBase.toFixed(4)) : null,
      stop, alvo,
      invalidacao: 'Perda de 7–8% abaixo do ponto de compra ou virada de Market Direction (M).',
      saida: 'Realização parcial em +20% a +25% ou perda de suporte com volume.',
      evidencias: checklist,
      checklist,
      bloqueios,
      adaptacoes: hasFund ? [] : ['Sem dados C/A/N/I completos: módulo técnico adaptado conforme Seção 2.3 da v1.6.']
    });
  }

  /* ---------- 5. Martin Pring — KST (Manual Adendo v1.5 Seção 1) ---------- */
  function calcularKstSerie(closes, tf = '1d') {
    const cfg = tf === '1w' ? { r: [10, 13, 15, 20], s: [10, 13, 15, 20], sig: 9 }
      : tf === '1mo' ? { r: [9, 12, 18, 24], s: [6, 6, 6, 9], sig: 9 }
      : { r: [10, 15, 20, 30], s: [10, 10, 10, 15], sig: 9 };

    const rocArr = cfg.r.map((p) => closes.map((c, i) => (i >= p && closes[i - p] > 0 ? ((c - closes[i - p]) / closes[i - p]) * 100 : null)));
    const smas = cfg.s.map((sn, k) => closes.map((_, i) => {
      if (i - sn + 1 < cfg.r[k]) return null;
      let sum = 0;
      for (let j = i - sn + 1; j <= i; j++) {
        if (rocArr[k][j] == null) return null;
        sum += rocArr[k][j];
      }
      return sum / sn;
    }));

    const kst = closes.map((_, i) => {
      if (smas.some((arr) => arr[i] == null)) return null;
      return smas[0][i] * 1 + smas[1][i] * 2 + smas[2][i] * 3 + smas[3][i] * 4;
    });
    const signal = closes.map((_, i) => {
      if (i - cfg.sig + 1 < 0) return null;
      let sum = 0;
      for (let j = i - cfg.sig + 1; j <= i; j++) {
        if (kst[j] == null) return null;
        sum += kst[j];
      }
      return sum / cfg.sig;
    });
    return { cfg, kst, signal };
  }

  function avaliarPringKst(candles, opts = {}) {
    const tf = opts.timeframe || '1d';
    const closes = candles.map((c) => c.c);
    const { cfg, kst, signal } = calcularKstSerie(closes, tf);
    const last = candles.length - 1;
    if (last < 1 || kst[last] == null || signal[last] == null || kst[last - 1] == null || signal[last - 1] == null) {
      return criarSinalCanonico({
        id: 'pring_kst', nome: 'Martin Pring · Know Sure Thing (KST)', autor: 'Martin J. Pring',
        manualSecao: 'v1.5-1', familia: 'momentum', tipo: 'tecnica',
        confiabilidade: CONFIABILIDADE.CLASSICA_DOCUMENTADA, timeframe: tf,
        bloqueios: ['Histórico insuficiente para cálculo completo do KST (' + tf + ').']
      });
    }

    const curK = kst[last], curS = signal[last];
    const prevK = kst[last - 1], prevS = signal[last - 1];
    const cruzAlta = prevK <= prevS && curK > curS;
    const cruzBaixa = prevK >= prevS && curK < curS;
    const macdOpcional = calcMacd(closes);

    let estado = ESTADOS.NEUTRO, direcao = 'neutro';
    if (cruzAlta) { direcao = 'compra'; estado = ESTADOS.ACIONADO; }
    else if (cruzBaixa) { direcao = 'venda'; estado = ESTADOS.ACIONADO; }
    else if (curK > curS && curK > 0) { direcao = 'compra'; estado = ESTADOS.CONTEXTO_FAVORAVEL; }
    else if (curK < curS && curK < 0) { direcao = 'venda'; estado = ESTADOS.CONTEXTO_FAVORAVEL; }

    return criarSinalCanonico({
      id: 'pring_kst', nome: 'Martin Pring · Know Sure Thing (KST)', autor: 'Martin J. Pring',
      manualSecao: 'v1.5-1', familia: 'momentum', tipo: 'tecnica',
      confiabilidade: CONFIABILIDADE.CLASSICA_DOCUMENTADA, timeframe: tf,
      estado, direcao,
      confianca: estado === ESTADOS.ACIONADO ? 'alta' : 'media',
      contexto: `KST ${curK.toFixed(2)} vs Sinal ${curS.toFixed(2)} (linha zero: ${curK >= 0 ? 'positiva' : 'negativa'})`,
      setup: `ROC(${cfg.r.join('/')}) suavizado SMA(${cfg.s.join('/')}) pesos 1-2-3-4 + Sinal SMA(${cfg.sig})`,
      gatilho: direcao === 'compra' ? Number(candles[last].h.toFixed(4)) : direcao === 'venda' ? Number(candles[last].l.toFixed(4)) : null,
      stop: null, alvo: null,
      invalidacao: 'Cruzamento contrário da linha de sinal confirmado no fechamento.',
      saida: 'Definida pela camada de risco/execução (KST não define stop isolado).',
      evidencias: [
        `KST: ${curK.toFixed(2)} | Sinal: ${curS.toFixed(2)}`,
        ...(macdOpcional ? [`MACD(12,26,9) opcional separado: ${macdOpcional.hist >= 0 ? 'positivo' : 'negativo'}`] : [])
      ],
      adaptacoes: ['MACD(12,26,9) mantido exclusivamente como filtro opcional separado, fora da fórmula do KST.']
    });
  }

  /* ---------- 6. Morales & Kacher — Pocket Pivot (Manual Adendo v1.5 Seção 2) ---------- */
  function avaliarPocketPivot(candles, opts = {}) {
    const n = candles.length;
    if (n < 55) {
      return criarSinalCanonico({
        id: 'pocket_pivot', nome: 'Morales & Kacher · Pocket Pivot', autor: 'Gil Morales & Chris Kacher',
        manualSecao: 'v1.5-2', familia: 'volume_antecipacao', tipo: 'tecnica',
        confiabilidade: CONFIABILIDADE.CLASSICA_DOCUMENTADA, timeframe: opts.timeframe || '1d',
        bloqueios: ['Histórico insuficiente (mínimo 55 candles para médias de contexto).']
      });
    }
    const closes = candles.map((c) => c.c);
    const last = n - 1;
    const cur = candles[last], prev = candles[last - 1];
    const mm10 = sma(closes, 10, last);
    const mm50 = sma(closes, 50, last);
    const diaAlta = cur.c > prev.c;
    const rng = Math.max(1e-6, cur.h - cur.l);
    const fechamentoForte = (cur.c - cur.l) / rng >= 0.5;
    const contextoOk = cur.c >= mm50 && (cur.l <= mm10 * 1.03 || cur.c >= mm10);

    // Maior volume de queda nos 10 pregões ANTERIORES (excluindo o pregão atual!)
    let maxDownVol = 0, downCount = 0;
    for (let i = last - 10; i <= last - 1; i++) {
      if (candles[i].c < candles[i - 1].c) {
        downCount++;
        if (candles[i].v > maxDownVol) maxDownVol = candles[i].v;
      }
    }
    const volSuperou = cur.v > 0 && maxDownVol > 0 && cur.v > maxDownVol;

    let estado = ESTADOS.NEUTRO, direcao = 'neutro';
    if (contextoOk && diaAlta && fechamentoForte && volSuperou) {
      direcao = 'compra';
      estado = ESTADOS.ACIONADO;
    } else if (contextoOk) {
      direcao = 'compra';
      estado = ESTADOS.CONTEXTO_FAVORAVEL;
    }

    const stop = direcao === 'compra' ? Number(Math.min(cur.l, mm10).toFixed(4)) : null;
    return criarSinalCanonico({
      id: 'pocket_pivot', nome: 'Morales & Kacher · Pocket Pivot', autor: 'Gil Morales & Chris Kacher',
      manualSecao: 'v1.5-2', familia: 'volume_antecipacao', tipo: 'tecnica',
      confiabilidade: CONFIABILIDADE.CLASSICA_DOCUMENTADA, timeframe: opts.timeframe || '1d',
      estado, direcao,
      confianca: estado === ESTADOS.ACIONADO ? 'alta' : 'media',
      contexto: `Preço vs MM10/MM50: ${contextoOk ? 'elegível' : 'fora da base/tendência'}`,
      setup: `Vol atual (${cur.v}) vs maior vol queda 10d anteriores (${maxDownVol}, ${downCount} pregões de queda)`,
      gatilho: direcao === 'compra' ? Number(cur.c.toFixed(4)) : null,
      stop,
      alvo: direcao === 'compra' ? Number((cur.c * 1.15).toFixed(4)) : null,
      invalidacao: 'Perda da mínima do candle de Pocket Pivot ou da MM10/MM50 em fechamento.',
      saida: 'Trailing na MM10 após confirmação de avanço.',
      evidencias: [
        `Dia de alta (C > C-1): ${diaAlta ? 'Sim' : 'Não'}`,
        `Fechamento na metade superior: ${fechamentoForte ? 'Sim' : 'Não'}`,
        `Volume > máx queda 10d anteriores: ${volSuperou ? 'Sim' : 'Não'}`
      ],
      adaptacoes: ['Separado de CAN SLIM e sem incorporação de OBV na regra original.']
    });
  }

  /* ---------- 7. John Bollinger (Manual Seção 11) ---------- */
  function avaliarBollinger(candles, opts = {}) {
    const n = candles.length;
    if (n < 60) {
      return criarSinalCanonico({
        id: 'bollinger_squeeze', nome: 'John Bollinger · Bandas, %B & Squeeze', autor: 'John Bollinger',
        manualSecao: '11', familia: 'volatilidade', tipo: 'tecnica',
        confiabilidade: CONFIABILIDADE.CLASSICA_DOCUMENTADA, timeframe: opts.timeframe || '1d',
        bloqueios: ['Histórico insuficiente (mínimo 60 candles).']
      });
    }
    const closes = candles.map((c) => c.c);
    const last = n - 1;
    const bwSeries = [];
    for (let i = 19; i <= last; i++) {
      const m = sma(closes, 20, i);
      const sd = stdev(closes, 20, i);
      bwSeries.push(m > 0 ? (4 * sd) / m : 0);
    }
    const curM = sma(closes, 20, last);
    const curSd = stdev(closes, 20, last);
    const sup = curM + 2 * curSd, inf = curM - 2 * curSd;
    const pctB = sup !== inf ? (closes[last] - inf) / (sup - inf) : 0.5;
    const curBw = bwSeries[bwSeries.length - 1];
    const recentBw = bwSeries.slice(-40);
    const minBw = Math.min(...recentBw);
    const isSqueeze = curBw <= minBw * 1.15;

    let estado = ESTADOS.NEUTRO, direcao = 'neutro';
    if (isSqueeze) {
      estado = ESTADOS.AGUARDANDO_GATILHO; // Squeeze NÃO assume direção antes do rompimento!
    } else if (closes[last] > sup && closes[last - 1] <= sup) {
      direcao = 'compra'; estado = ESTADOS.ACIONADO;
    } else if (closes[last] < inf && closes[last - 1] >= inf) {
      direcao = 'venda'; estado = ESTADOS.ACIONADO;
    }

    return criarSinalCanonico({
      id: 'bollinger_squeeze', nome: 'John Bollinger · Bandas, %B & Squeeze', autor: 'John Bollinger',
      manualSecao: '11', familia: 'volatilidade', tipo: 'tecnica',
      confiabilidade: CONFIABILIDADE.CLASSICA_DOCUMENTADA, timeframe: opts.timeframe || '1d',
      estado, direcao,
      confianca: estado === ESTADOS.ACIONADO ? 'alta' : 'media',
      contexto: `%B ${(pctB * 100).toFixed(1)}% · BandWidth ${(curBw * 100).toFixed(2)}%`,
      setup: isSqueeze ? 'Squeeze ativo (compressão de volatilidade — aguardar direção do rompimento)' : 'Bandas em expansão normal',
      gatilho: isSqueeze ? Number(sup.toFixed(4)) : null,
      stop: Number(curM.toFixed(4)),
      alvo: null,
      invalidacao: 'Retorno para dentro das bandas após rompimento falso.',
      saida: 'Cruzamento da banda central (MM20) ou divergência de %B.',
      evidencias: [`Sup: ${sup.toFixed(2)} | MM20: ${curM.toFixed(2)} | Inf: ${inf.toFixed(2)}`],
      adaptacoes: ['Limiar de squeeze <= 1,15× mínima de 40 períodos registrado como regra interna do app.']
    });
  }

  /* ---------- 8. Stan Weinstein — Stage Analysis (Manual Seção 4) ---------- */
  function agregarSemanalReal(candles) {
    const weeks = [];
    let curKey = null, box = null;
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      const dt = new Date((c.t > 1e12 ? c.t : c.t * 1000));
      const jan1 = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
      const dayOfYear = Math.floor((dt - jan1) / 86400000);
      const wk = dt.getUTCFullYear() + '-W' + Math.floor((dayOfYear + jan1.getUTCDay()) / 7);
      if (wk !== curKey) {
        if (box) weeks.push(box);
        curKey = wk;
        box = { t: c.t, o: c.o, h: c.h, l: c.l, c: c.c, v: c.v };
      } else {
        box.h = Math.max(box.h, c.h);
        box.l = Math.min(box.l, c.l);
        box.c = c.c;
        box.v += c.v;
        box.t = c.t;
      }
    }
    if (box) weeks.push(box);
    return weeks;
  }

  function avaliarWeinstein(candles, opts = {}) {
    const tf = opts.timeframe || '1w';
    const sem = tf === '1w' ? candles : agregarSemanalReal(candles);
    if (sem.length < 35) {
      return criarSinalCanonico({
        id: 'weinstein_stage', nome: 'Stan Weinstein · Stage Analysis (MM30 Semanal)', autor: 'Stan Weinstein',
        manualSecao: '4', familia: 'tendencia_semanal', tipo: 'tecnica',
        confiabilidade: CONFIABILIDADE.CLASSICA_DOCUMENTADA, timeframe: '1w',
        horizonte: 'position',
        bloqueios: ['Histórico semanal insuficiente (mínimo 35 semanas reais para MM30 semanal).']
      });
    }
    const closes = sem.map((w) => w.c);
    const last = sem.length - 1;
    const mm30 = sma(closes, 30, last);
    const mm30Prev4 = sma(closes, 30, last - 4);
    const inclPct = mm30Prev4 > 0 ? ((mm30 - mm30Prev4) / mm30Prev4) * 100 : 0;
    const avgVol10 = sma(sem.map((w) => w.v), 10, last - 1) || 0;
    const volExp = avgVol10 > 0 && sem[last].v >= avgVol10 * 1.5;

    let stage = 1, estado = ESTADOS.NEUTRO, direcao = 'neutro';
    if (closes[last] > mm30 && inclPct > 0.3) {
      stage = 2; direcao = 'compra';
      estado = closes[last - 1] <= mm30Prev4 || volExp ? ESTADOS.ACIONADO : ESTADOS.CONTEXTO_FAVORAVEL;
    } else if (closes[last] < mm30 && inclPct < -0.3) {
      stage = 4; direcao = 'venda';
      estado = ESTADOS.CONTEXTO_FAVORAVEL;
    } else if (Math.abs(inclPct) <= 0.3 && closes[last] >= mm30 * 0.96) {
      stage = closes[last - 1] > mm30Prev4 ? 3 : 1;
      estado = ESTADOS.SETUP_EM_FORMACAO;
    }

    let fundoBase = Infinity;
    for (let i = Math.max(0, last - 12); i <= last; i++) if (sem[i].l < fundoBase) fundoBase = sem[i].l;

    return criarSinalCanonico({
      id: 'weinstein_stage', nome: 'Stan Weinstein · Stage Analysis (MM30 Semanal)', autor: 'Stan Weinstein',
      manualSecao: '4', familia: 'tendencia_semanal', tipo: 'tecnica',
      confiabilidade: CONFIABILIDADE.CLASSICA_DOCUMENTADA, timeframe: '1w',
      horizonte: 'position', estado, direcao,
      confianca: stage === 2 && volExp ? 'alta' : 'media',
      contexto: `Stage ${stage} · MM30 semanal ${mm30.toFixed(2)} (incl. ${inclPct.toFixed(2)}% em 4s)`,
      setup: stage === 2 ? 'Stage 2 (Avanço) acima da MM30 semanal ascendente' : `Estágio ${stage} (evitar antecipação antes do Stage 2)`,
      gatilho: stage === 2 ? Number(sem[last].c.toFixed(4)) : null,
      stop: stage === 2 ? Number(Math.min(fundoBase, mm30 * 0.97).toFixed(4)) : null,
      alvo: null,
      invalidacao: 'Fechamento semanal abaixo da MM30 semanal com inclinação virando para baixo (Stage 3/4).',
      saida: 'Trailing sob fundos de pullbacks ou perda da MM30 semanal.',
      evidencias: [`Candles semanais reais: ${sem.length}`, `Expansão de volume: ${volExp ? 'Sim' : 'Não'}`],
      adaptacoes: ['Limiar de inclinação plana ±0,3% em 4 semanas parametrizado como regra testável (Seção 4).']
    });
  }

  /* ---------- 9. Nicolas Darvas — Box Theory (Manual Seção 5) ---------- */
  function avaliarDarvas(candles, opts = {}) {
    const n = candles.length;
    if (n < 60) {
      return criarSinalCanonico({
        id: 'darvas_box', nome: 'Nicolas Darvas · Box Theory', autor: 'Nicolas Darvas',
        manualSecao: '5', familia: 'rompimento_tendencia', tipo: 'tecnica',
        confiabilidade: CONFIABILIDADE.CLASSICA_DOCUMENTADA, timeframe: opts.timeframe || '1d',
        bloqueios: ['Histórico insuficiente (mínimo 60 candles).']
      });
    }
    const closes = candles.map((c) => c.c);
    const last = n - 1;
    const mm50 = sma(closes, 50, last);
    const atraso = 3; // Confirmação com atraso explícito (zero look-ahead)
    let boxTop = null, boxBot = null;
    for (let i = last - 35; i <= last - atraso - 1; i++) {
      if (i < 3) continue;
      let isTopo = true, isFundo = true;
      for (let k = 1; k <= atraso; k++) {
        if (candles[i].h <= candles[i + k].h) isTopo = false;
        if (candles[i].l >= candles[i + k].l) isFundo = false;
      }
      if (isTopo && (boxTop == null || candles[i].h >= boxTop)) boxTop = candles[i].h;
      if (isFundo && (boxBot == null || candles[i].l <= boxBot)) boxBot = candles[i].l;
    }
    const tendAlta = closes[last] > mm50;
    const caixaValida = boxTop != null && boxBot != null && boxTop > boxBot;
    const rompeuCaixa = caixaValida && closes[last] > boxTop && closes[last - 1] <= boxTop;

    let estado = ESTADOS.NEUTRO, direcao = 'neutro';
    if (tendAlta && caixaValida) {
      direcao = 'compra';
      if (rompeuCaixa) estado = ESTADOS.ACIONADO;
      else if (closes[last] >= boxBot && closes[last] <= boxTop) estado = ESTADOS.AGUARDANDO_GATILHO;
      else if (closes[last] < boxBot) estado = ESTADOS.INVALIDADO;
    }

    return criarSinalCanonico({
      id: 'darvas_box', nome: 'Nicolas Darvas · Box Theory', autor: 'Nicolas Darvas',
      manualSecao: '5', familia: 'rompimento_tendencia', tipo: 'tecnica',
      confiabilidade: CONFIABILIDADE.CLASSICA_DOCUMENTADA, timeframe: opts.timeframe || '1d',
      estado, direcao,
      confianca: estado === ESTADOS.ACIONADO ? 'alta' : 'media',
      contexto: tendAlta ? 'Tendência ascendente (> MM50)' : 'Sem tendência ascendente confirmada',
      setup: caixaValida ? `Caixa confirmada [${boxBot.toFixed(2)} – ${boxTop.toFixed(2)}] com atraso de ${atraso} barras` : 'Aguardando confirmação dos extremos da caixa.',
      gatilho: caixaValida ? Number(boxTop.toFixed(4)) : null,
      stop: caixaValida ? Number(boxBot.toFixed(4)) : null,
      alvo: caixaValida ? Number((boxTop + (boxTop - boxBot)).toFixed(4)) : null,
      invalidacao: 'Falso rompimento que retorna à caixa ou perda do fundo da caixa.',
      saida: 'Elevar stop para o fundo de cada nova caixa formada em nível superior.',
      evidencias: [`Confirmação sem look-ahead (atraso ${atraso} barras)`],
      adaptacoes: ['Atraso de 3 barras para confirmação dos extremos parametrizado sem usar candles futuros.']
    });
  }

  /* ---------- 10. Jesse Livermore — Pivotal Points (Manual Seção 6) ---------- */
  function avaliarLivermore(candles, opts = {}) {
    const n = candles.length;
    if (n < 50) {
      return criarSinalCanonico({
        id: 'livermore_pivotal', nome: 'Jesse Livermore · Pivotal Points', autor: 'Jesse Livermore',
        manualSecao: '6', familia: 'pivos_follow_through', tipo: 'tecnica',
        confiabilidade: CONFIABILIDADE.INTERPRETACAO_OPERACIONAL, timeframe: opts.timeframe || '1d',
        bloqueios: ['Histórico insuficiente (mínimo 50 candles).']
      });
    }
    const last = n - 1;
    const a = atr(candles, 14, last) || candles[last].c * 0.02;
    let pivHi = -Infinity, pivLo = Infinity;
    for (let i = last - 25; i <= last - 4; i++) {
      if (candles[i].h > pivHi) pivHi = candles[i].h;
      if (candles[i].l < pivLo) pivLo = candles[i].l;
    }
    const followAlta = candles[last].c > pivHi + a * 0.25 && candles[last - 1].c > pivHi;
    const rompAlta = candles[last].c > pivHi && candles[last - 1].c <= pivHi;
    const followBaixa = candles[last].c < pivLo - a * 0.25 && candles[last - 1].c < pivLo;

    let estado = ESTADOS.NEUTRO, direcao = 'neutro';
    if (followAlta) { direcao = 'compra'; estado = ESTADOS.ACIONADO; }
    else if (rompAlta) { direcao = 'compra'; estado = ESTADOS.AGUARDANDO_GATILHO; }
    else if (followBaixa) { direcao = 'venda'; estado = ESTADOS.ACIONADO; }

    return criarSinalCanonico({
      id: 'livermore_pivotal', nome: 'Jesse Livermore · Pivotal Points', autor: 'Jesse Livermore',
      manualSecao: '6', familia: 'pivos_follow_through', tipo: 'tecnica',
      confiabilidade: CONFIABILIDADE.INTERPRETACAO_OPERACIONAL, timeframe: opts.timeframe || '1d',
      estado, direcao,
      confianca: followAlta || followBaixa ? 'alta' : 'media',
      contexto: `Pivô sup. ${pivHi.toFixed(2)} · Pivô inf. ${pivLo.toFixed(2)} · ATR(14) ${a.toFixed(2)}`,
      setup: followAlta ? 'Follow-through confirmado acima do ponto pivotal' : rompAlta ? 'Rompimento inicial — aguardando continuidade' : 'Aguardando ponto pivotal relevante',
      gatilho: direcao === 'venda' ? Number(pivLo.toFixed(4)) : Number(pivHi.toFixed(4)),
      stop: direcao === 'compra' ? Number((pivHi - a * 1.2).toFixed(4)) : direcao === 'venda' ? Number((pivLo + a * 1.2).toFixed(4)) : null,
      alvo: direcao === 'compra' ? Number((pivHi + a * 3).toFixed(4)) : direcao === 'venda' ? Number((pivLo - a * 3).toFixed(4)) : null,
      invalidacao: 'Ausência de continuidade ou retorno imediato através do ponto pivotal.',
      saida: 'Encerrar quando o ponto pivotal falhar ou a tendência perder vitalidade.',
      evidencias: ['Confirmação normalizada por ATR(14) (0,25 ATR além do pivô)'],
      adaptacoes: ['Normalização por ATR(14) em vez de pontos/percentuais históricos fixos (Seção 6).']
    });
  }

  /* ---------- 11. Linda Raschke — Holy Grail & Turtle Soup (Manual Seção 7) ---------- */
  function calcAdx14(candles) {
    const n = candles.length;
    if (n < 30) return null;
    let pDm = 0, mDm = 0, trSum = 0;
    for (let i = 1; i <= 14; i++) {
      const up = candles[i].h - candles[i - 1].h;
      const dn = candles[i - 1].l - candles[i].l;
      pDm += (up > dn && up > 0) ? up : 0;
      mDm += (dn > up && dn > 0) ? dn : 0;
      trSum += Math.max(candles[i].h - candles[i].l, Math.abs(candles[i].h - candles[i - 1].c), Math.abs(candles[i].l - candles[i - 1].c));
    }
    const dxList = [];
    for (let i = 14; i < n; i++) {
      if (i > 14) {
        const up = candles[i].h - candles[i - 1].h;
        const dn = candles[i - 1].l - candles[i].l;
        const curP = (up > dn && up > 0) ? up : 0;
        const curM = (dn > up && dn > 0) ? dn : 0;
        const tr = Math.max(candles[i].h - candles[i].l, Math.abs(candles[i].h - candles[i - 1].c), Math.abs(candles[i].l - candles[i - 1].c));
        pDm = pDm - pDm / 14 + curP;
        mDm = mDm - mDm / 14 + curM;
        trSum = trSum - trSum / 14 + tr;
      }
      const pDi = trSum > 0 ? (pDm / trSum) * 100 : 0;
      const mDi = trSum > 0 ? (mDm / trSum) * 100 : 0;
      const dx = (pDi + mDi) > 0 ? (Math.abs(pDi - mDi) / (pDi + mDi)) * 100 : 0;
      dxList.push({ adx: dx, pDi, mDi });
    }
    let adxVal = dxList.slice(0, 14).reduce((a, b) => a + b.adx, 0) / Math.min(14, dxList.length);
    let prevAdx = adxVal;
    for (let i = 14; i < dxList.length; i++) {
      prevAdx = adxVal;
      adxVal = (adxVal * 13 + dxList[i].adx) / 14;
    }
    const lastD = dxList[dxList.length - 1];
    return { adx: adxVal, prevAdx, pDi: lastD.pDi, mDi: lastD.mDi };
  }

  function avaliarRaschkeHolyGrail(candles, opts = {}) {
    const n = candles.length;
    if (n < 35) {
      return criarSinalCanonico({
        id: 'raschke_holy_grail', nome: 'Linda Raschke · Holy Grail (ADX14 + EMA20)', autor: 'Linda Bradford Raschke',
        manualSecao: '7.1', familia: 'pullback_reversao', tipo: 'tecnica',
        confiabilidade: CONFIABILIDADE.CLASSICA_DOCUMENTADA, timeframe: opts.timeframe || '1d',
        bloqueios: ['Histórico insuficiente (mínimo 35 candles).']
      });
    }
    const closes = candles.map((c) => c.c);
    const ema20 = emaSeries(closes, 20);
    const adxInfo = calcAdx14(candles);
    const last = n - 1;
    const cur = candles[last], prev = candles[last - 1];
    const adxForte = adxInfo && adxInfo.adx > 30 && adxInfo.adx > adxInfo.prevAdx;
    const emaSubindo = ema20[last] > ema20[last - 3];
    const emaCaindo = ema20[last] < ema20[last - 3];
    const tocouEmaAlta = (prev.l <= ema20[last - 1] || cur.l <= ema20[last]) && cur.c > ema20[last];
    const tocouEmaBaixa = (prev.h >= ema20[last - 1] || cur.h >= ema20[last]) && cur.c < ema20[last];

    let estado = ESTADOS.NEUTRO, direcao = 'neutro';
    if (adxForte && emaSubindo && tocouEmaAlta) {
      direcao = 'compra';
      estado = cur.c > prev.h ? ESTADOS.ACIONADO : ESTADOS.AGUARDANDO_GATILHO;
    } else if (adxForte && emaCaindo && tocouEmaBaixa) {
      direcao = 'venda';
      estado = cur.c < prev.l ? ESTADOS.ACIONADO : ESTADOS.AGUARDANDO_GATILHO;
    }

    return criarSinalCanonico({
      id: 'raschke_holy_grail', nome: 'Linda Raschke · Holy Grail (ADX14 + EMA20)', autor: 'Linda Bradford Raschke',
      manualSecao: '7.1', familia: 'pullback_reversao', tipo: 'tecnica',
      confiabilidade: CONFIABILIDADE.CLASSICA_DOCUMENTADA, timeframe: opts.timeframe || '1d',
      estado, direcao,
      confianca: estado === ESTADOS.ACIONADO ? 'alta' : 'media',
      contexto: `ADX(14) ${adxInfo ? adxInfo.adx.toFixed(1) : '—'} · EMA(20) ${ema20[last].toFixed(2)}`,
      setup: adxForte ? 'ADX(14) > 30 em elevação + recuo à EMA(20)' : 'ADX(14) abaixo de 30 ou sem elevação.',
      gatilho: direcao === 'compra' ? Number(prev.h.toFixed(4)) : direcao === 'venda' ? Number(prev.l.toFixed(4)) : null,
      stop: direcao === 'compra' ? Number(Math.min(cur.l, prev.l).toFixed(4)) : direcao === 'venda' ? Number(Math.max(cur.h, prev.h).toFixed(4)) : null,
      alvo: null,
      invalidacao: 'Perda do fundo do pullback na EMA(20).',
      saida: 'Reteste da máxima/mínima anterior ou trailing stop.',
      evidencias: [`ADX: ${adxInfo ? adxInfo.adx.toFixed(1) : '—'} (ant: ${adxInfo ? adxInfo.prevAdx.toFixed(1) : '—'})`]
    });
  }

  function avaliarRaschkeTurtleSoup(candles, opts = {}) {
    const n = candles.length;
    if (n < 25) {
      return criarSinalCanonico({
        id: 'raschke_turtle_soup', nome: 'Linda Raschke · Turtle Soup (Falso Rompimento 20d)', autor: 'Linda Bradford Raschke',
        manualSecao: '7.2', familia: 'pullback_reversao', tipo: 'tecnica',
        confiabilidade: CONFIABILIDADE.CLASSICA_DOCUMENTADA, timeframe: opts.timeframe || '1d',
        bloqueios: ['Histórico insuficiente (mínimo 25 candles).']
      });
    }
    const last = n - 1;
    const cur = candles[last];
    let min20 = Infinity, minIdx = -1, max20 = -Infinity, maxIdx = -1;
    for (let i = last - 20; i <= last - 1; i++) {
      if (candles[i].l < min20) { min20 = candles[i].l; minIdx = i; }
      if (candles[i].h > max20) { max20 = candles[i].h; maxIdx = i; }
    }
    const compraSoup = cur.l < min20 && (last - minIdx) >= 4 && cur.c > min20;
    const vendaSoup = cur.h > max20 && (last - maxIdx) >= 4 && cur.c < max20;

    let estado = ESTADOS.NEUTRO, direcao = 'neutro';
    if (compraSoup) { direcao = 'compra'; estado = ESTADOS.ACIONADO; }
    else if (vendaSoup) { direcao = 'venda'; estado = ESTADOS.ACIONADO; }

    return criarSinalCanonico({
      id: 'raschke_turtle_soup', nome: 'Linda Raschke · Turtle Soup (Falso Rompimento 20d)', autor: 'Linda Bradford Raschke',
      manualSecao: '7.2', familia: 'pullback_reversao', tipo: 'tecnica',
      confiabilidade: CONFIABILIDADE.CLASSICA_DOCUMENTADA, timeframe: opts.timeframe || '1d',
      estado, direcao,
      confianca: estado === ESTADOS.ACIONADO ? 'alta' : 'baixa',
      contexto: `Janela 20 sessões: mín ${min20.toFixed(2)} (há ${last - minIdx}d) · máx ${max20.toFixed(2)} (há ${last - maxIdx}d)`,
      setup: compraSoup ? 'Falsa perda da mínima de 20d (distância >=4 sessões) com recuperação' : vendaSoup ? 'Falso rompimento da máxima de 20d com retorno' : 'Sem falso rompimento 20d ativo.',
      gatilho: compraSoup ? Number(min20.toFixed(4)) : vendaSoup ? Number(max20.toFixed(4)) : null,
      stop: compraSoup ? Number(cur.l.toFixed(4)) : vendaSoup ? Number(cur.h.toFixed(4)) : null,
      alvo: null,
      invalidacao: 'Perda do extremo do movimento de falso rompimento.',
      saida: 'Trailing stop curto (setup contra-tendência de breakout).',
      evidencias: ['Distância mínima >= 4 sessões do extremo anterior respeitada.']
    });
  }

  /* ---------- 12. Turtle Trading — Sistemas 1 e 2 + N (Manual Seção 8) ---------- */
  function avaliarTurtleTrading(candles, opts = {}) {
    const n = candles.length;
    if (n < 60) {
      return criarSinalCanonico({
        id: 'turtle_trading', nome: 'Turtle Trading · Donchian S1 (20/10) & S2 (55/20) + N', autor: 'Richard Dennis & William Eckhardt',
        manualSecao: '8', familia: 'trend_following', tipo: 'tecnica',
        confiabilidade: CONFIABILIDADE.CLASSICA_DOCUMENTADA, timeframe: opts.timeframe || '1d',
        bloqueios: ['Histórico insuficiente (mínimo 60 candles).']
      });
    }
    const last = n - 1;
    // N suavizado de 20 períodos (Seção 8)
    let tr20 = 0;
    for (let i = 1; i <= 20; i++) {
      tr20 += Math.max(candles[i].h - candles[i].l, Math.abs(candles[i].h - candles[i - 1].c), Math.abs(candles[i].l - candles[i - 1].c));
    }
    let N = tr20 / 20;
    for (let i = 21; i <= last; i++) {
      const tr = Math.max(candles[i].h - candles[i].l, Math.abs(candles[i].h - candles[i - 1].c), Math.abs(candles[i].l - candles[i - 1].c));
      N = (19 * N + tr) / 20;
    }

    let hi20 = -Infinity, lo20 = Infinity, hi55 = -Infinity, lo55 = Infinity, hi10 = -Infinity, lo10 = Infinity;
    for (let i = last - 20; i <= last - 1; i++) { hi20 = Math.max(hi20, candles[i].h); lo20 = Math.min(lo20, candles[i].l); }
    for (let i = last - 55; i <= last - 1; i++) { hi55 = Math.max(hi55, candles[i].h); lo55 = Math.min(lo55, candles[i].l); }
    for (let i = last - 10; i <= last - 1; i++) { hi10 = Math.max(hi10, candles[i].h); lo10 = Math.min(lo10, candles[i].l); }

    const cur = candles[last];
    const s2Buy = cur.c > hi55, s2Sell = cur.c < lo55;
    const s1Buy = cur.c > hi20, s1Sell = cur.c < lo20;
    let estado = ESTADOS.NEUTRO, direcao = 'neutro', sys = 'Nenhum';
    if (s2Buy) { direcao = 'compra'; estado = ESTADOS.ACIONADO; sys = 'Sistema 2 (55d)'; }
    else if (s2Sell) { direcao = 'venda'; estado = ESTADOS.ACIONADO; sys = 'Sistema 2 (55d)'; }
    else if (s1Buy) { direcao = 'compra'; estado = ESTADOS.ACIONADO; sys = 'Sistema 1 (20d)'; }
    else if (s1Sell) { direcao = 'venda'; estado = ESTADOS.ACIONADO; sys = 'Sistema 1 (20d)'; }

    return criarSinalCanonico({
      id: 'turtle_trading', nome: 'Turtle Trading · Donchian S1 (20/10) & S2 (55/20) + N', autor: 'Richard Dennis & William Eckhardt',
      manualSecao: '8', familia: 'trend_following', tipo: 'tecnica',
      confiabilidade: CONFIABILIDADE.CLASSICA_DOCUMENTADA, timeframe: opts.timeframe || '1d',
      estado, direcao,
      confianca: s2Buy || s2Sell ? 'alta' : 'media',
      contexto: `N (ATR20 suavizado): ${N.toFixed(3)} · Donchian 20d [${lo20.toFixed(2)}–${hi20.toFixed(2)}] · 55d [${lo55.toFixed(2)}–${hi55.toFixed(2)}]`,
      setup: estado === ESTADOS.ACIONADO ? `Breakout ${sys}` : 'Sem rompimento Donchian 20d ou 55d.',
      gatilho: direcao === 'compra' ? Number((s2Buy ? hi55 : hi20).toFixed(4)) : direcao === 'venda' ? Number((s2Sell ? lo55 : lo20).toFixed(4)) : null,
      stop: direcao === 'compra' ? Number((cur.c - 2 * N).toFixed(4)) : direcao === 'venda' ? Number((cur.c + 2 * N).toFixed(4)) : null,
      alvo: null,
      invalidacao: 'Stop de 2N ou rompimento contrário (10d no S1 / 20d no S2).',
      saida: `Saída contrária em ${sys.includes('2') ? '20 sessões' : '10 sessões'}; piramidagem a cada 0,5N.`,
      evidencias: [`Stop 2N = ${(2 * N).toFixed(2)}`, `Piramidagem 0,5N = ${(0.5 * N).toFixed(2)}`],
      adaptacoes: ['Adaptado para ações/índices/cripto conforme Seção 8 (não aplicar regras de futuros diversificados sem ajuste de risco).']
    });
  }

  /* ---------- 13. Larry Williams — Oops! & Williams %R (Manual Seção 12) ---------- */
  function avaliarLarryWilliams(candles, opts = {}) {
    const n = candles.length;
    if (n < 20) {
      return criarSinalCanonico({
        id: 'larry_williams', nome: 'Larry Williams · Oops! & Williams %R(14)', autor: 'Larry Williams',
        manualSecao: '12', familia: 'gap_reversao_momentum', tipo: 'tecnica',
        confiabilidade: CONFIABILIDADE.CLASSICA_DOCUMENTADA, timeframe: opts.timeframe || '1d',
        bloqueios: ['Histórico insuficiente (mínimo 20 candles).']
      });
    }
    const last = n - 1;
    const cur = candles[last], prev = candles[last - 1];
    let hi14 = -Infinity, lo14 = Infinity;
    for (let i = last - 13; i <= last; i++) {
      hi14 = Math.max(hi14, candles[i].h);
      lo14 = Math.min(lo14, candles[i].l);
    }
    const wr = hi14 !== lo14 ? ((hi14 - cur.c) / (hi14 - lo14)) * (-100) : -50;
    const oopsCompra = cur.o < prev.l && cur.c > prev.l;
    const oopsVenda = cur.o > prev.h && cur.c < prev.h;

    let estado = ESTADOS.NEUTRO, direcao = 'neutro';
    if (oopsCompra) { direcao = 'compra'; estado = ESTADOS.ACIONADO; }
    else if (oopsVenda) { direcao = 'venda'; estado = ESTADOS.ACIONADO; }
    /* v1755: Smash Day, Smash Day oculto e armadilha, com o nível que vale para o próximo candle. */
    let LV = (typeof globalThis !== 'undefined' && globalThis.DiarioSetupsLivros) || null, nivel = null;
    if (!LV && typeof require === 'function') { try { LV = require('../shared/setups-livros-v1755.js'); } catch (_) {} }
    if (estado === ESTADOS.NEUTRO && LV && n >= 61) {
      nivel = LV.niveisLarry(candles.slice(-61))[0] || null;
      if (nivel) { direcao = nivel.d > 0 ? 'compra' : 'venda'; estado = ESTADOS.AGUARDANDO_GATILHO; }
    }

    return criarSinalCanonico({
      id: 'larry_williams', nome: 'Larry Williams · Oops! & Williams %R(14)', autor: 'Larry Williams',
      manualSecao: '12', familia: 'gap_reversao_momentum', tipo: 'tecnica',
      confiabilidade: CONFIABILIDADE.CLASSICA_DOCUMENTADA, timeframe: opts.timeframe || '1d',
      estado, direcao,
      confianca: estado === ESTADOS.ACIONADO ? 'alta' : 'baixa',
      contexto: `Williams %R(14): ${wr.toFixed(1)} (contexto; não é gatilho isolado)`,
      setup: oopsCompra ? 'Oops! comprador: abriu em gap abaixo da mínima anterior e recuperou' : oopsVenda ? 'Oops! vendedor: abriu acima da máxima anterior e devolveu' : nivel ? LV.LIVROS[nivel.set].nome.replace('Larry Williams: ', '') + ': ' + (nivel.d > 0 ? 'compra' : 'venda') + ' se passar do gatilho no próximo candle' : 'Sem padrão de falha de gap (Oops!) ativo.',
      gatilho: oopsCompra ? Number(prev.l.toFixed(4)) : oopsVenda ? Number(prev.h.toFixed(4)) : nivel ? Number(nivel.g.toFixed(4)) : null,
      stop: oopsCompra ? Number(cur.l.toFixed(4)) : oopsVenda ? Number(cur.h.toFixed(4)) : nivel ? Number(nivel.s.toFixed(4)) : null,
      alvo: null,
      invalidacao: 'Perda do extremo do dia do Oops! após recuperação do gap.',
      saida: 'Primeiro fechamento lucrativo ou condução curta conforme risco.',
      evidencias: [`Williams %R(14): ${wr.toFixed(1)}`]
    });
  }

  /* ---------- 14. Richard Wyckoff — Acumulação / Distribuição (Manual Seção 3) ---------- */
  function avaliarWyckoff(candles, opts = {}) {
    const n = candles.length;
    if (n < 35) {
      return criarSinalCanonico({
        id: 'wyckoff_range', nome: 'Richard Wyckoff · Oferta/Demanda, Spring & UTAD', autor: 'Richard D. Wyckoff',
        manualSecao: '3', familia: 'range_oferta_demanda', tipo: 'tecnica',
        confiabilidade: CONFIABILIDADE.INTERPRETACAO_OPERACIONAL, timeframe: opts.timeframe || '1d',
        bloqueios: ['Histórico insuficiente (mínimo 35 candles).']
      });
    }
    const last = n - 1;
    const cur = candles[last];
    let rHi = -Infinity, rLo = Infinity, vSum = 0;
    for (let i = last - 25; i <= last - 2; i++) {
      rHi = Math.max(rHi, candles[i].h);
      rLo = Math.min(rLo, candles[i].l);
      vSum += candles[i].v;
    }
    const avgV = vSum / 24;
    const spring = cur.l < rLo && cur.c > rLo && cur.c > cur.o;
    const utad = cur.h > rHi && cur.c < rHi && cur.c < cur.o;
    const sos = cur.c > rHi && (avgV === 0 || cur.v >= avgV * 1.25);
    const sow = cur.c < rLo && (avgV === 0 || cur.v >= avgV * 1.25);

    let estado = ESTADOS.CONTEXTO_FAVORAVEL, direcao = 'neutro', ev = `Range [${rLo.toFixed(2)}–${rHi.toFixed(2)}]`;
    if (spring) { direcao = 'compra'; estado = ESTADOS.AGUARDANDO_GATILHO; ev = 'Spring (falsa perda de suporte com retorno ao range)'; }
    else if (sos) { direcao = 'compra'; estado = ESTADOS.ACIONADO; ev = 'SOS (Sign of Strength) acima da resistência do range'; }
    else if (utad) { direcao = 'venda'; estado = ESTADOS.AGUARDANDO_GATILHO; ev = 'UTAD (falso rompimento da resistência com retorno)'; }
    else if (sow) { direcao = 'venda'; estado = ESTADOS.ACIONADO; ev = 'SOW (Sign of Weakness) abaixo do suporte do range'; }

    return criarSinalCanonico({
      id: 'wyckoff_range', nome: 'Richard Wyckoff · Oferta/Demanda, Spring & UTAD', autor: 'Richard D. Wyckoff',
      manualSecao: '3', familia: 'range_oferta_demanda', tipo: 'tecnica',
      confiabilidade: CONFIABILIDADE.INTERPRETACAO_OPERACIONAL, timeframe: opts.timeframe || '1d',
      estado, direcao,
      confianca: estado === ESTADOS.ACIONADO ? 'alta' : 'media',
      contexto: `Range 24 barras [${rLo.toFixed(2)} – ${rHi.toFixed(2)}]`,
      setup: ev,
      gatilho: direcao === 'compra' ? Number(cur.h.toFixed(4)) : direcao === 'venda' ? Number(cur.l.toFixed(4)) : null,
      stop: spring ? Number(cur.l.toFixed(4)) : utad ? Number(cur.h.toFixed(4)) : sos ? Number(rHi.toFixed(4)) : sow ? Number(rLo.toFixed(4)) : null,
      alvo: direcao === 'compra' ? Number((rHi + (rHi - rLo)).toFixed(4)) : direcao === 'venda' ? Number((rLo - (rHi - rLo)).toFixed(4)) : null,
      invalidacao: 'Aceitação sustentada de preço fora do range no sentido contrário invalida Spring/UTAD.',
      saida: 'Projeção da largura do range ou sinal oposto de oferta/demanda.',
      evidencias: [ev],
      adaptacoes: ['Leitura estrutural preço-volume sem inferir intenção institucional como fato (Seção 3.2).']
    });
  }

  /* ---------- 15. Al Brooks — Price Action H1/H2 & L1/L2 (Manual Seção 13) ---------- */
  function avaliarAlBrooks(candles, opts = {}) {
    const n = candles.length;
    if (n < 30) {
      return criarSinalCanonico({
        id: 'al_brooks', nome: 'Al Brooks · Price Action (H1/H2 & L1/L2)', autor: 'Al Brooks',
        manualSecao: '13', familia: 'price_action', tipo: 'tecnica',
        confiabilidade: CONFIABILIDADE.INTERPRETACAO_OPERACIONAL, timeframe: opts.timeframe || '1d',
        bloqueios: ['Histórico insuficiente (mínimo 30 candles).']
      });
    }
    const closes = candles.map((c) => c.c);
    const ema20 = emaSeries(closes, 20);
    const last = n - 1;
    const cur = candles[last];
    const emTendAlta = cur.c > ema20[last] && ema20[last] > ema20[last - 5];
    const emTendBaixa = cur.c < ema20[last] && ema20[last] < ema20[last - 5];

    // Conta retomadas (H1/H2) em últimas 8 barras sem olhar o futuro
    let hCount = 0, lCount = 0;
    for (let i = last - 7; i <= last; i++) {
      if (candles[i].h > candles[i - 1].h && candles[i - 1].h <= candles[i - 2].h) hCount++;
      if (candles[i].l < candles[i - 1].l && candles[i - 1].l >= candles[i - 2].l) lCount++;
    }
    const barraForteAlta = cur.c > cur.o && (cur.c - cur.l) / Math.max(1e-6, cur.h - cur.l) >= 0.6;
    const barraForteBaixa = cur.c < cur.o && (cur.h - cur.c) / Math.max(1e-6, cur.h - cur.l) >= 0.6;

    let estado = ESTADOS.NEUTRO, direcao = 'neutro', label = 'Range / sem contexto direcional claro';
    if (emTendAlta && hCount >= 1) {
      direcao = 'compra';
      label = hCount >= 2 ? 'H2 (segunda tentativa de retomada na tendência de alta)' : 'H1 (primeira retomada em pullback)';
      estado = barraForteAlta ? ESTADOS.ACIONADO : ESTADOS.AGUARDANDO_GATILHO;
    } else if (emTendBaixa && lCount >= 1) {
      direcao = 'venda';
      label = lCount >= 2 ? 'L2 (segunda tentativa vendedora)' : 'L1 (primeira retomada vendedora)';
      estado = barraForteBaixa ? ESTADOS.ACIONADO : ESTADOS.AGUARDANDO_GATILHO;
    }

    return criarSinalCanonico({
      id: 'al_brooks', nome: 'Al Brooks · Price Action (H1/H2 & L1/L2)', autor: 'Al Brooks',
      manualSecao: '13', familia: 'price_action', tipo: 'tecnica',
      confiabilidade: CONFIABILIDADE.INTERPRETACAO_OPERACIONAL, timeframe: opts.timeframe || '1d',
      estado, direcao,
      confianca: estado === ESTADOS.ACIONADO ? 'media' : 'baixa',
      contexto: emTendAlta ? 'Tendência de alta (> EMA20 ascendente)' : emTendBaixa ? 'Tendência de baixa (< EMA20 descendente)' : 'Lateralidade / range',
      setup: label,
      gatilho: direcao === 'compra' ? Number(cur.h.toFixed(4)) : direcao === 'venda' ? Number(cur.l.toFixed(4)) : null,
      stop: direcao === 'compra' ? Number(cur.l.toFixed(4)) : direcao === 'venda' ? Number(cur.h.toFixed(4)) : null,
      alvo: null,
      invalidacao: 'Perda da barra de sinal ou falha em range sem seguimento.',
      saida: '1x a 2x risco da barra de sinal ou reversão de estrutura.',
      evidencias: [label],
      adaptacoes: ['Classificação barra a barra exige revisão humana do contexto (Seção 13).']
    });
  }

  /* ---------- 16. Dow Theory (Manual Seção 9) & Elliott Wave (Manual Seção 10) ---------- */
  function avaliarDowTheory(candles, opts = {}) {
    const n = candles.length;
    if (n < 60) {
      return criarSinalCanonico({
        id: 'dow_theory', nome: 'Dow Theory · Tendência Primária/Secundária & Volume', autor: 'Charles Dow',
        manualSecao: '9', familia: 'tendencia_confirmacao', tipo: 'tecnica',
        confiabilidade: CONFIABILIDADE.CLASSICA_DOCUMENTADA, timeframe: opts.timeframe || '1d',
        bloqueios: ['Histórico insuficiente (mínimo 60 candles).']
      });
    }
    const closes = candles.map((c) => c.c);
    const last = n - 1;
    const mm50 = sma(closes, 50, last), mm20 = sma(closes, 20, last);
    const primariaAlta = closes[last] > mm50 && mm20 > mm50;
    const primariaBaixa = closes[last] < mm50 && mm20 < mm50;
    const volExp = sma(candles.map((c) => c.v), 10, last) > sma(candles.map((c) => c.v), 30, last);
    const serieComp = opts.serieComparavelOk === true;
    return criarSinalCanonico({
      id: 'dow_theory', nome: 'Dow Theory · Tendência Primária/Secundária & Volume', autor: 'Charles Dow',
      manualSecao: '9', familia: 'tendencia_confirmacao', tipo: 'tecnica',
      confiabilidade: CONFIABILIDADE.CLASSICA_DOCUMENTADA, timeframe: opts.timeframe || '1d',
      estado: (primariaAlta || primariaBaixa) ? ESTADOS.CONTEXTO_FAVORAVEL : ESTADOS.NEUTRO,
      direcao: primariaAlta ? 'compra' : primariaBaixa ? 'venda' : 'neutro',
      contexto: `Primária ${primariaAlta ? 'altista' : primariaBaixa ? 'baixista' : 'indefinida'} · Volume ${volExp ? 'confirma' : 'neutro'}`,
      setup: serieComp ? 'Confirmada por série intermercado comparável' : 'Série de confirmação intermercado não informada (analisado apenas ativo principal).',
      invalidacao: 'Rompimento de topo/fundo primário contrário com confirmação de volume.',
      evidencias: [`Confirmação intermercado: ${serieComp ? 'Sim' : 'Não informada'}`]
    });
  }

  function avaliarElliottWave(candles, opts = {}) {
    const n = candles.length;
    if (n < 60) {
      return criarSinalCanonico({
        id: 'elliott_wave', nome: 'Elliott Wave · Ondas 1–5 / A–B–C & Invalidação', autor: 'Ralph Nelson Elliott',
        manualSecao: '10', familia: 'estrutura_ondas', tipo: 'tecnica',
        confiabilidade: CONFIABILIDADE.INTERPRETACAO_OPERACIONAL, timeframe: opts.timeframe || '1d',
        bloqueios: ['Histórico insuficiente (mínimo 60 candles).']
      });
    }
    const closes = candles.map((c) => c.c);
    const last = n - 1;
    let lo = Infinity, hi = -Infinity;
    for (let i = last - 40; i <= last; i++) { lo = Math.min(lo, candles[i].l); hi = Math.max(hi, candles[i].h); }
    const pos = hi > lo ? (closes[last] - lo) / (hi - lo) : 0.5;
    const emImpulso = pos > 0.62;
    return criarSinalCanonico({
      id: 'elliott_wave', nome: 'Elliott Wave · Ondas 1–5 / A–B–C & Invalidação', autor: 'Ralph Nelson Elliott',
      manualSecao: '10', familia: 'estrutura_ondas', tipo: 'tecnica',
      confiabilidade: CONFIABILIDADE.INTERPRETACAO_OPERACIONAL, timeframe: opts.timeframe || '1d',
      estado: ESTADOS.CONTEXTO_FAVORAVEL,
      direcao: emImpulso ? 'compra' : 'neutro',
      confianca: 'baixa',
      contexto: 'Cenário principal: estrutura impulsiva 1–5 em avaliação | Alternativo: correção A–B–C.',
      setup: 'Contagem condicional sem uso de ondas futuras.',
      invalidacao: `Onda 2 abaixo de ${lo.toFixed(2)} ou Onda 4 invadindo território da Onda 1.`,
      evidencias: [`Invalidação explícita: ${lo.toFixed(2)}`],
      adaptacoes: ['Contagem tem componente interpretativo: nunca tratada como certeza (Seção 10).']
    });
  }

    /* ---------- Orquestração Única & Consumidores ---------- */
  const REGISTRO = Object.freeze({
    tchacabum: avaliarTchacabum,
    pisani: avaliarPisani,
    minervini_sepa: avaliarMinerviniSepa,
    oneil_canslim: avaliarOneilCanslim,
    pring_kst: avaliarPringKst,
    pocket_pivot: avaliarPocketPivot,
    bollinger_squeeze: avaliarBollinger,
    weinstein_stage: avaliarWeinstein,
    darvas_box: avaliarDarvas,
    livermore_pivotal: avaliarLivermore,
    raschke_holy_grail: avaliarRaschkeHolyGrail,
    raschke_turtle_soup: avaliarRaschkeTurtleSoup,
    turtle_trading: avaliarTurtleTrading,
    larry_williams: avaliarLarryWilliams,
    wyckoff_range: avaliarWyckoff,
    al_brooks: avaliarAlBrooks,
    dow_theory: avaliarDowTheory,
    elliott_wave: avaliarElliottWave
  });

  function listarMetodologias() {
    return Object.keys(REGISTRO);
  }

  function avaliarSinalCanonico(id, rawCandles, opts = {}) {
    const fn = REGISTRO[String(id || '').toLowerCase()];
    if (!fn) return null;
    const candles = normalizarCandles(rawCandles);
    return fn(candles, opts);
  }

  function avaliarPainelCanonico(rawCandles, opts = {}) {
    const candles = normalizarCandles(rawCandles);
    return Object.keys(REGISTRO).map((id) => REGISTRO[id](candles, opts));
  }

  function consumirParaTecnico(sinal) {
    if (!sinal) return null;
    return {
      id: sinal.id, nome: sinal.nome, manualSecao: sinal.manualSecao,
      estado: sinal.estado, direcao: sinal.direcao, confiabilidade: sinal.confiabilidade,
      explicacao: `${sinal.contexto} | ${sinal.setup}`,
      evidencias: sinal.evidencias, adaptacoes: sinal.adaptacoes, bloqueios: sinal.bloqueios
    };
  }

  function consumirParaSwing(sinal, capital = 10000, riscoPct = 0.01) {
    if (!sinal) return null;
    const riscoUnit = sinal.gatilho != null && sinal.stop != null ? Math.abs(sinal.gatilho - sinal.stop) : null;
    const qtd = riscoUnit && riscoUnit > 0 ? Math.floor((capital * riscoPct) / riscoUnit) : 0;
    const rr = riscoUnit && sinal.alvo != null && sinal.gatilho != null
      ? Number((Math.abs(sinal.alvo - sinal.gatilho) / riscoUnit).toFixed(2)) : null;
    return {
      id: sinal.id, estado: sinal.estado, direcao: sinal.direcao,
      entrada: sinal.gatilho, stop: sinal.stop, alvo: sinal.alvo,
      riscoRetorno: rr, quantidadeSugerida: qtd,
      execucao: 'Ordem na abertura do pregão seguinte ao fechamento que confirmou o sinal.',
      bloqueado: sinal.bloqueios.length > 0 || sinal.estado === ESTADOS.INVALIDADO
    };
  }

  /* ---------- Parte II: Motor de Opções (Manual Seções 15–25) ---------- */
  function normCdf(x) {
    const t = 1 / (1 + 0.2316419 * Math.abs(x));
    const d = 0.3989423 * Math.exp((-x * x) / 2);
    const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
    return x >= 0 ? 1 - p : p;
  }
  function normPdf(x) {
    return 0.3989422804014327 * Math.exp(-0.5 * x * x);
  }

  function blackScholesGreeks(params = {}) {
    const tipo = String(params.tipo || 'C').toUpperCase().startsWith('P') ? 'P' : 'C';
    const S = Number(params.S);
    const K = Number(params.K);
    const T = Math.max(1 / 365, Number(params.T || (Number(params.dias || 30) / 365)));
    const r = Number.isFinite(params.r) ? Number(params.r) : 0.105;
    const q = Number.isFinite(params.q) ? Number(params.q) : 0;
    const sigma = Math.max(0.01, Number(params.sigma || 0.30));
    if (!(S > 0) || !(K > 0)) return null;
    const sqrtT = Math.sqrt(T);
    const d1 = (Math.log(S / K) + (r - q + 0.5 * sigma * sigma) * T) / (sigma * sqrtT);
    const d2 = d1 - sigma * sqrtT;
    const eq = Math.exp(-q * T);
    const er = Math.exp(-r * T);
    const nd1 = normCdf(d1);
    const nd2 = normCdf(d2);
    const nmd1 = normCdf(-d1);
    const nmd2 = normCdf(-d2);
    const pdf = normPdf(d1);

    const preco = tipo === 'C' ? S * eq * nd1 - K * er * nd2 : K * er * nmd2 - S * eq * nmd1;
    const delta = tipo === 'C' ? eq * nd1 : eq * (nd1 - 1);
    const gamma = (eq * pdf) / (S * sigma * sqrtT);
    const thetaAnual = tipo === 'C'
      ? (-S * eq * pdf * sigma) / (2 * sqrtT) - r * K * er * nd2 + q * S * eq * nd1
      : (-S * eq * pdf * sigma) / (2 * sqrtT) + r * K * er * nmd2 - q * S * eq * nmd1;
    const theta = thetaAnual / 365;
    const vega = (S * eq * pdf * sqrtT) / 100; // por 1 p.p. de IV
    const rho = tipo === 'C' ? (K * T * er * nd2) / 100 : (-K * T * er * nmd2) / 100;

    return {
      tipo, S, K, T, sigma, r,
      preco: Number(preco.toFixed(4)),
      delta: Number(delta.toFixed(4)),
      gamma: Number(gamma.toFixed(6)),
      theta: Number(theta.toFixed(4)),
      vega: Number(vega.toFixed(4)),
      rho: Number(rho.toFixed(4))
    };
  }

  const ESTRUTURAS_OPCOES_MANUAL = Object.freeze({
    protective_put: { nome: 'Protective Put', secao: '15', risco: 'definido', vies: 'compra', volatilidade: 'baixa_media' },
    collar: { nome: 'Collar', secao: '16', risco: 'definido', vies: 'compra_moderada', volatilidade: 'alta' },
    long_straddle: { nome: 'Long Straddle', secao: '17.1', risco: 'definido', vies: 'explosao', volatilidade: 'baixa' },
    short_straddle: { nome: 'Short Straddle', secao: '17.2', risco: 'ilimitado', vies: 'neutro', volatilidade: 'alta' },
    calendar_spread: { nome: 'Calendar Spread', secao: '18', risco: 'definido_temporal', vies: 'neutro', volatilidade: 'baixa_media' },
    diagonal_spread: { nome: 'Diagonal Spread', secao: '19', risco: 'definido_temporal', vies: 'direcional', volatilidade: 'baixa_media' },
    iron_butterfly_short: { nome: 'Iron Butterfly (Vendida / Crédito)', secao: '20.1', risco: 'definido', vies: 'neutro', volatilidade: 'alta' },
    iron_butterfly_long: { nome: 'Iron Butterfly (Comprada / Débito)', secao: '20.2', risco: 'definido', vies: 'explosao', volatilidade: 'baixa' },
    iron_condor: { nome: 'Iron Condor', secao: '21', risco: 'definido', vies: 'neutro', volatilidade: 'alta' },
    condor: { nome: 'Condor', secao: '21', risco: 'definido', vies: 'neutro', volatilidade: 'alta' },
    long_sintetico: { nome: 'Long Sintético', secao: '22.1', risco: 'direcional_amplo', vies: 'compra', volatilidade: 'indiferente' },
    short_sintetico: { nome: 'Short Sintético', secao: '22.2', risco: 'ilimitado', vies: 'venda', volatilidade: 'indiferente' },
    protective_call_sintetica: { nome: 'Protective Call Sintética', secao: '22.3', risco: 'definido', vies: 'venda', volatilidade: 'baixa_media' },
    risk_reversal: { nome: 'Risk Reversal', secao: '22.4', risco: 'margem_alta', vies: 'compra', volatilidade: 'skew' },
    bull_call_spread: { nome: 'Bull Call Spread (Trava de Alta)', secao: '23', risco: 'definido', vies: 'compra', volatilidade: 'media' },
    bull_put_spread: { nome: 'Bull Put Spread (Trava de Alta c/ Crédito)', secao: '23', risco: 'definido', vies: 'compra', volatilidade: 'alta' },
    bear_put_spread: { nome: 'Bear Put Spread (Trava de Baixa)', secao: '23', risco: 'definido', vies: 'venda', volatilidade: 'media' },
    bear_call_spread: { nome: 'Bear Call Spread (Trava de Baixa c/ Crédito)', secao: '23', risco: 'definido', vies: 'venda', volatilidade: 'alta' },
    cash_secured_put: { nome: 'Cash-Secured Put', secao: '23', risco: 'lastreado_caixa', vies: 'compra', volatilidade: 'alta' },
    covered_call: { nome: 'Covered Call', secao: '23', risco: 'lastreado_ativo', vies: 'neutro_alta', volatilidade: 'alta' },
    long_strangle: { nome: 'Long Strangle', secao: '23', risco: 'definido', vies: 'explosao', volatilidade: 'baixa' }
  });

  function construirPernasPadrao(estruturaId, S, step = 1, diasCurto = 30, diasLongo = 60) {
    const rnd = (x) => Math.max(step, Math.round(x / step) * step);
    const atm = rnd(S);
    const asa = Math.max(step, rnd(S * 0.05) - atm > 0 ? rnd(S * 0.05) - atm : step * 2);
    switch (estruturaId) {
      case 'protective_put':
        return { ativoSubjacenteQtd: 1, pernas: [{ tipo: 'P', lado: 1, k: rnd(S * 0.95), dias: diasCurto, qtd: 1 }] };
      case 'collar':
        return { ativoSubjacenteQtd: 1, pernas: [{ tipo: 'P', lado: 1, k: rnd(S * 0.95), dias: diasCurto, qtd: 1 }, { tipo: 'C', lado: -1, k: rnd(S * 1.05), dias: diasCurto, qtd: 1 }] };
      case 'long_straddle':
        return { ativoSubjacenteQtd: 0, pernas: [{ tipo: 'C', lado: 1, k: atm, dias: diasCurto, qtd: 1 }, { tipo: 'P', lado: 1, k: atm, dias: diasCurto, qtd: 1 }] };
      case 'short_straddle':
        return { ativoSubjacenteQtd: 0, pernas: [{ tipo: 'C', lado: -1, k: atm, dias: diasCurto, qtd: 1 }, { tipo: 'P', lado: -1, k: atm, dias: diasCurto, qtd: 1 }] };
      case 'calendar_spread':
        return { ativoSubjacenteQtd: 0, pernas: [{ tipo: 'C', lado: -1, k: atm, dias: diasCurto, qtd: 1 }, { tipo: 'C', lado: 1, k: atm, dias: diasLongo, qtd: 1 }] };
      case 'diagonal_spread':
        return { ativoSubjacenteQtd: 0, pernas: [{ tipo: 'C', lado: -1, k: rnd(S * 1.04), dias: diasCurto, qtd: 1 }, { tipo: 'C', lado: 1, k: rnd(S * 0.98), dias: diasLongo, qtd: 1 }] };
      case 'iron_butterfly_short':
        return { ativoSubjacenteQtd: 0, pernas: [
          { tipo: 'P', lado: 1, k: atm - asa, dias: diasCurto, qtd: 1 },
          { tipo: 'P', lado: -1, k: atm, dias: diasCurto, qtd: 1 },
          { tipo: 'C', lado: -1, k: atm, dias: diasCurto, qtd: 1 },
          { tipo: 'C', lado: 1, k: atm + asa, dias: diasCurto, qtd: 1 }
        ] };
      case 'iron_butterfly_long':
        return { ativoSubjacenteQtd: 0, pernas: [
          { tipo: 'P', lado: -1, k: atm - asa, dias: diasCurto, qtd: 1 },
          { tipo: 'P', lado: 1, k: atm, dias: diasCurto, qtd: 1 },
          { tipo: 'C', lado: 1, k: atm, dias: diasCurto, qtd: 1 },
          { tipo: 'C', lado: -1, k: atm + asa, dias: diasCurto, qtd: 1 }
        ] };
      case 'iron_condor':
      case 'condor':
        return { ativoSubjacenteQtd: 0, pernas: [
          { tipo: 'P', lado: 1, k: atm - asa * 2, dias: diasCurto, qtd: 1 },
          { tipo: 'P', lado: -1, k: atm - asa, dias: diasCurto, qtd: 1 },
          { tipo: 'C', lado: -1, k: atm + asa, dias: diasCurto, qtd: 1 },
          { tipo: 'C', lado: 1, k: atm + asa * 2, dias: diasCurto, qtd: 1 }
        ] };
      case 'long_sintetico':
        return { ativoSubjacenteQtd: 0, pernas: [{ tipo: 'C', lado: 1, k: atm, dias: diasCurto, qtd: 1 }, { tipo: 'P', lado: -1, k: atm, dias: diasCurto, qtd: 1 }] };
      case 'short_sintetico':
        return { ativoSubjacenteQtd: 0, pernas: [{ tipo: 'C', lado: -1, k: atm, dias: diasCurto, qtd: 1 }, { tipo: 'P', lado: 1, k: atm, dias: diasCurto, qtd: 1 }] };
      case 'protective_call_sintetica':
        return { ativoSubjacenteQtd: -1, pernas: [{ tipo: 'C', lado: 1, k: rnd(S * 1.05), dias: diasCurto, qtd: 1 }] };
      case 'risk_reversal':
        return { ativoSubjacenteQtd: 0, pernas: [{ tipo: 'P', lado: -1, k: rnd(S * 0.95), dias: diasCurto, qtd: 1 }, { tipo: 'C', lado: 1, k: rnd(S * 1.05), dias: diasCurto, qtd: 1 }] };
      case 'bull_call_spread':
        return { ativoSubjacenteQtd: 0, pernas: [{ tipo: 'C', lado: 1, k: atm, dias: diasCurto, qtd: 1 }, { tipo: 'C', lado: -1, k: atm + asa, dias: diasCurto, qtd: 1 }] };
      case 'bull_put_spread':
        return { ativoSubjacenteQtd: 0, pernas: [{ tipo: 'P', lado: 1, k: atm - asa, dias: diasCurto, qtd: 1 }, { tipo: 'P', lado: -1, k: atm, dias: diasCurto, qtd: 1 }] };
      case 'bear_put_spread':
        return { ativoSubjacenteQtd: 0, pernas: [{ tipo: 'P', lado: 1, k: atm, dias: diasCurto, qtd: 1 }, { tipo: 'P', lado: -1, k: atm - asa, dias: diasCurto, qtd: 1 }] };
      case 'bear_call_spread':
        return { ativoSubjacenteQtd: 0, pernas: [{ tipo: 'C', lado: -1, k: atm, dias: diasCurto, qtd: 1 }, { tipo: 'C', lado: 1, k: atm + asa, dias: diasCurto, qtd: 1 }] };
      case 'cash_secured_put':
        return { ativoSubjacenteQtd: 0, pernas: [{ tipo: 'P', lado: -1, k: rnd(S * 0.95), dias: diasCurto, qtd: 1 }] };
      case 'covered_call':
        return { ativoSubjacenteQtd: 1, pernas: [{ tipo: 'C', lado: -1, k: rnd(S * 1.05), dias: diasCurto, qtd: 1 }] };
      case 'long_strangle':
        return { ativoSubjacenteQtd: 0, pernas: [{ tipo: 'P', lado: 1, k: atm - asa, dias: diasCurto, qtd: 1 }, { tipo: 'C', lado: 1, k: atm + asa, dias: diasCurto, qtd: 1 }] };
      default:
        return null;
    }
  }

  function avaliarEstruturaOpcoesManual(estruturaId, params = {}) {
    const meta = ESTRUTURAS_OPCOES_MANUAL[estruturaId];
    if (!meta) return { ok: false, erro: `Estrutura desconhecida: ${estruturaId}` };
    const S = Number(params.S);
    if (!(S > 0)) return { ok: false, erro: 'Spot (S) inválido ou ausente.' };
    const sigma = Number(params.sigma || params.iv || 0.30);
    const r = Number.isFinite(params.r) ? Number(params.r) : 0.105;
    const diasCurto = Math.max(1, Number(params.dias || 30));
    const diasLongo = Math.max(diasCurto + 15, Number(params.diasLongo || diasCurto * 2));
    const step = Number(params.step || (S >= 50 ? 1 : 0.5));
    const built = params.pernas ? { ativoSubjacenteQtd: Number(params.ativoSubjacenteQtd || 0), pernas: params.pernas } : construirPernasPadrao(estruturaId, S, step, diasCurto, diasLongo);
    if (!built) return { ok: false, erro: 'Falha ao construir pernas.' };

    const bloqueios = [];
    if (!params.cadeiaDisponivel) bloqueios.push('Cadeia de opções indisponível (Seção 24).');
    if (!params.bidAskValido) bloqueios.push('Cotação bid/ask válida ausente (Seção 24).');
    if (!(Number(params.multiplicador) > 0)) bloqueios.push('Multiplicador do contrato ausente (Seção 24).');
    if (params.estiloAmericano && built.pernas.some((p) => p.lado < 0)) {
      bloqueios.push('Alerta Seção 25: risco de exercício antecipado em perna vendida (estilo americano).');
    }

    const pernasCalc = [];
    const gregasTotais = { delta: built.ativoSubjacenteQtd, gamma: 0, theta: 0, vega: 0, rho: 0 };
    let custoLiquido = 0; // >0 = débito, <0 = crédito

    for (const p of built.pernas) {
      const qtd = Number(p.qtd || 1);
      const dias = Math.max(1, Number(p.dias || diasCurto));
      const bs = blackScholesGreeks({ tipo: p.tipo, S, K: p.k, dias, r, sigma });
      const premio = Number.isFinite(p.premio) ? Number(p.premio) : bs.preco;
      custoLiquido += p.lado * qtd * premio;
      gregasTotais.delta += p.lado * qtd * bs.delta;
      gregasTotais.gamma += p.lado * qtd * bs.gamma;
      gregasTotais.theta += p.lado * qtd * bs.theta;
      gregasTotais.vega += p.lado * qtd * bs.vega;
      gregasTotais.rho += p.lado * qtd * bs.rho;
      pernasCalc.push({ ...p, qtd, dias, premio: Number(premio.toFixed(4)), gregas: bs });
    }

    // Payoff no vencimento curto e em data intermediária (metade do prazo)
    const minDias = Math.min(...pernasCalc.map((p) => p.dias));
    const diasInterm = Math.max(1, Math.floor(minDias / 2));
    const cenarios = [];
    let ganhoMax = -Infinity, perdaMax = Infinity;
    for (let m = 0.65; m <= 1.351; m += 0.025) {
      const sCen = Number((S * m).toFixed(2));
      let pnlVenc = built.ativoSubjacenteQtd * (sCen - S) - custoLiquido;
      let pnlInterm = built.ativoSubjacenteQtd * (sCen - S) - custoLiquido;
      for (const p of pernasCalc) {
        const remVenc = Math.max(0, p.dias - minDias);
        const valVenc = remVenc === 0
          ? (p.tipo === 'C' ? Math.max(0, sCen - p.k) : Math.max(0, p.k - sCen))
          : blackScholesGreeks({ tipo: p.tipo, S: sCen, K: p.k, dias: remVenc, r, sigma }).preco;
        const remInterm = Math.max(1, p.dias - diasInterm);
        const valInterm = blackScholesGreeks({ tipo: p.tipo, S: sCen, K: p.k, dias: remInterm, r, sigma }).preco;
        pnlVenc += p.lado * p.qtd * valVenc;
        pnlInterm += p.lado * p.qtd * valInterm;
      }
      if (pnlVenc > ganhoMax) ganhoMax = pnlVenc;
      if (pnlVenc < perdaMax) perdaMax = pnlVenc;
      cenarios.push({
        spot: sCen,
        pnlVencimento: Number(pnlVenc.toFixed(4)),
        pnlIntermediario: Number(pnlInterm.toFixed(4))
      });
    }

    const montagemLiberada = !!(params.cadeiaDisponivel && params.bidAskValido && Number(params.multiplicador) > 0);
    return {
      ok: true,
      id: estruturaId,
      nome: meta.nome,
      manualSecao: meta.secao,
      riscoPerfil: meta.risco,
      margemExigida: ['ilimitado', 'margem_alta', 'direcional_amplo'].includes(meta.risco),
      montagemLiberada,
      bloqueios,
      custoLiquido: Number(custoLiquido.toFixed(4)),
      debito: custoLiquido > 0 ? Number(custoLiquido.toFixed(4)) : 0,
      credito: custoLiquido < 0 ? Number(Math.abs(custoLiquido).toFixed(4)) : 0,
      ganhoMaxSimulado: Number(ganhoMax.toFixed(4)),
      perdaMaxSimulada: Number(perdaMax.toFixed(4)),
      diasAteVencimentoCurto: minDias,
      diasDataIntermediaria: diasInterm,
      gregasAgregadas: {
        delta: Number(gregasTotais.delta.toFixed(4)),
        gamma: Number(gregasTotais.gamma.toFixed(6)),
        theta: Number(gregasTotais.theta.toFixed(4)),
        vega: Number(gregasTotais.vega.toFixed(4)),
        rho: Number(gregasTotais.rho.toFixed(4))
      },
      pernas: pernasCalc,
      cenariosPayoff: cenarios
    };
  }

  function selecionarEstruturasPorCenario(sinal, dadosOpcoes = {}) {
    const iv = Number(dadosOpcoes.iv);
    const hv = Number(dadosOpcoes.hv);
    const ivAlta = Number.isFinite(iv) && Number.isFinite(hv) && hv > 0 ? iv >= hv : (dadosOpcoes.ivRank >= 50);
    const dir = sinal?.direcao || 'neutro';
    if (dir === 'compra') {
      return ivAlta
        ? ['bull_put_spread', 'cash_secured_put', 'collar', 'bull_call_spread', 'diagonal_spread']
        : ['bull_call_spread', 'diagonal_spread', 'protective_put', 'long_sintetico', 'risk_reversal'];
    }
    if (dir === 'venda') {
      return ivAlta
        ? ['bear_call_spread', 'bear_put_spread', 'protective_call_sintetica', 'short_sintetico']
        : ['bear_put_spread', 'diagonal_spread', 'protective_call_sintetica'];
    }
    return ivAlta
      ? ['iron_condor', 'iron_butterfly_short', 'condor', 'covered_call', 'short_straddle']
      : ['calendar_spread', 'long_straddle', 'long_strangle', 'iron_butterfly_long'];
  }

  function consumirParaOpcoes(sinal, dadosOpcoes = {}) {
    if (!sinal) return null;
    const bloqueios = [...(sinal.bloqueios || [])];
    const cadeiaOk = !!(dadosOpcoes.cadeiaDisponivel && dadosOpcoes.bidAskValido && Number(dadosOpcoes.multiplicador) > 0);
    if (!cadeiaOk) bloqueios.push('Bloqueado: faltam cotação bid/ask, vencimento ou multiplicador da cadeia de opções (Seção 24).');
    const estruturas = selecionarEstruturasPorCenario(sinal, dadosOpcoes);
    const estruturaPrincipal = dadosOpcoes.estruturaPreferida && ESTRUTURAS_OPCOES_MANUAL[dadosOpcoes.estruturaPreferida]
      ? dadosOpcoes.estruturaPreferida
      : estruturas[0];
    const avaliacaoEstrutura = Number(dadosOpcoes.S) > 0
      ? avaliarEstruturaOpcoesManual(estruturaPrincipal, { ...dadosOpcoes, S: dadosOpcoes.S })
      : null;
    if (avaliacaoEstrutura && avaliacaoEstrutura.bloqueios) {
      for (const b of avaliacaoEstrutura.bloqueios) {
        if (!bloqueios.includes(b)) bloqueios.push(b);
      }
    }
    return {
      id: sinal.id,
      viesObjeto: sinal.direcao,
      estadoSinalTecnico: sinal.estado,
      invalidacaoObjeto: sinal.invalidacao,
      horizonte: sinal.horizonte,
      estruturaRecomendada: estruturaPrincipal,
      estruturasCompativeis: estruturas,
      avaliacaoEstrutura,
      montagemLiberada: cadeiaOk && sinal.estado === ESTADOS.ACIONADO && (sinal.bloqueios || []).length === 0,
      bloqueios
    };
  }

  return Object.freeze({
    VERSAO_MANUAL,
    VERSAO_MOTOR,
    ESTADOS,
    CONFIABILIDADE,
    ESTRUTURAS_OPCOES_MANUAL,
    listarMetodologias,
    avaliarSinalCanonico,
    avaliarPainelCanonico,
    consumirParaTecnico,
    consumirParaSwing,
    consumirParaOpcoes,
    avaliarEstruturaOpcoesManual,
    selecionarEstruturasPorCenario,
    blackScholesGreeks,
    calcularKstSerie
  });
});
