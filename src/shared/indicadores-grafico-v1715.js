/* v1715 — Indicadores do gráfico próprio (fórmulas usuais do Profit e do TradingView). Só conta: entra vela, sai série.
 * Vela: {t,o,h,l,c,v}. Série: vetor do tamanho das velas, com null onde ainda não há dado suficiente (nunca zero no lugar). */
(function (w, f) { const a = f(); if (typeof module === 'object' && module.exports) module.exports = a; else w.DiarioIndicadoresGrafico = a; })(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const ok = (v) => v != null && Number.isFinite(v), vazio = (n) => new Array(n).fill(null), par = (a, b, f) => a.map((x, i) => (ok(x) && ok(b[i]) ? f(x, b[i], i) : null));
  const FONTES = { c: 'Fechamento', o: 'Abertura', h: 'Máxima', l: 'Mínima', hl2: 'Média máx/mín', hlc3: 'Preço típico', ohlc4: 'Média OHLC' };
  const fonte = (L, k = 'c') => L.map((x) => (k === 'hl2' ? (x.h + x.l) / 2 : k === 'hlc3' ? (x.h + x.l + x.c) / 3 : k === 'ohlc4' ? (x.o + x.h + x.l + x.c) / 4 : x[k]));
  /** Janela de n valores seguidos sem buraco. */
  const janela = (v, n, f) => { const o = vazio(v.length); for (let i = n - 1; i < v.length; i++) { const j = v.slice(i - n + 1, i + 1); if (j.every(ok)) o[i] = f(j, i); } return o; };
  function sma(v, n) { const o = vazio(v.length); let s = 0, k = 0; for (let i = 0; i < v.length; i++) { if (!ok(v[i])) { s = 0; k = 0; continue; } s += v[i]; k++; if (k > n) { s -= v[i - n]; k = n; } if (k === n) o[i] = s / n; } return o; }
  /** Exponencial e Welles Wilder: a primeira média é a simples do primeiro período. */
  function suave(v, n, a) { const o = vazio(v.length); let e = null, s = 0, k = 0; for (let i = 0; i < v.length; i++) { if (!ok(v[i])) continue; if (e == null) { s += v[i]; if (++k === n) o[i] = e = s / n; } else o[i] = e = e + a * (v[i] - e); } return o; }
  const ema = (v, n) => suave(v, n, 2 / (n + 1)), rma = (v, n) => suave(v, n, 1 / n);
  const wma = (v, n) => janela(v, n, (j) => j.reduce((s, x, i) => s + x * (i + 1), 0) / (n * (n + 1) / 2));
  const hma = (v, n) => wma(par(wma(v, Math.max(1, Math.floor(n / 2))), wma(v, n), (a, b) => 2 * a - b), Math.max(1, Math.round(Math.sqrt(n))));
  const MEDIAS = { sma: ['Aritmética', sma], ema: ['Exponencial', ema], wma: ['Ponderada', wma], rma: ['Welles Wilder', rma], hma: ['Hull', hma] };
  const media = (v, n, tipo = 'sma') => (MEDIAS[tipo] || MEDIAS.sma)[1](v, n);
  const max = (v, n) => janela(v, n, (j) => Math.max(...j)), min = (v, n) => janela(v, n, (j) => Math.min(...j));
  const desvio = (v, n) => janela(v, n, (j) => { const m = j.reduce((a, b) => a + b, 0) / n; return Math.sqrt(j.reduce((a, b) => a + (b - m) ** 2, 0) / n); });
  const tr = (L) => L.map((x, i) => (i ? Math.max(x.h - x.l, Math.abs(x.h - L[i - 1].c), Math.abs(x.l - L[i - 1].c)) : x.h - x.l));
  const atr = (L, n) => rma(tr(L), n), c = (L) => L.map((x) => x.c);
  function rsi(v, n) { const g = v.map((x, i) => (i ? Math.max(0, x - v[i - 1]) : null)), p = v.map((x, i) => (i ? Math.max(0, v[i - 1] - x) : null)); return par(rma(g, n), rma(p, n), (a, b) => (b === 0 ? (a === 0 ? 50 : 100) : 100 - 100 / (1 + a / b))); }
  function estocastico(L, n, k, dd) { const H = max(L.map((x) => x.h), n), B = min(L.map((x) => x.l), n), r = L.map((x, i) => (ok(H[i]) ? (H[i] === B[i] ? 50 : (x.c - B[i]) / (H[i] - B[i]) * 100) : null)), K = sma(r, k); return [K, sma(K, dd)]; }
  function macd(v, a, b, s) { const m = par(ema(v, a), ema(v, b), (x, y) => x - y), g = ema(m, s); return [m, g, par(m, g, (x, y) => x - y)]; }
  function adx(L, n) { const m = L.map((x, i) => (i ? x.h - L[i - 1].h : 0)), q = L.map((x, i) => (i ? L[i - 1].l - x.l : 0)), T = rma(tr(L).map((x, i) => (i ? x : null)), n);
    const P = par(rma(m.map((x, i) => (i ? (x > q[i] && x > 0 ? x : 0) : null)), n), T, (a, b) => (b ? a / b * 100 : 0)), N = par(rma(q.map((x, i) => (i ? (x > m[i] && x > 0 ? x : 0) : null)), n), T, (a, b) => (b ? a / b * 100 : 0));
    return [rma(par(P, N, (a, b) => (a + b ? Math.abs(a - b) / (a + b) * 100 : 0)), n), P, N]; }
  const acum = (L, f) => { let s = 0; return L.map((x, i) => (s += f(x, L[i - 1], i))); };
  const obv = (L) => acum(L, (x, a) => (a ? Math.sign(x.c - a.c) * x.v : 0));
  const clv = (x) => (x.h === x.l ? 0 : ((x.c - x.l) - (x.h - x.c)) / (x.h - x.l));
  /** VWAP zera a cada dia de pregão; `dia` diz a que dia a vela pertence. */
  function vwap(L, dia) { let d = null, a = 0, b = 0; return L.map((x) => { const k = dia ? dia(x.t) : ''; if (k !== d) { d = k; a = 0; b = 0; } a += (x.h + x.l + x.c) / 3 * x.v; b += x.v; return b > 0 ? a / b : null; }); }
  function sar(L, passo, teto) { const o = vazio(L.length); if (L.length < 2) return o; let alta = L[1].c >= L[0].c, s = alta ? L[0].l : L[0].h, e = alta ? L[1].h : L[1].l, a = passo; o[1] = s;
    for (let i = 2; i < L.length; i++) { s += a * (e - s); s = alta ? Math.min(s, L[i - 1].l, L[i - 2].l) : Math.max(s, L[i - 1].h, L[i - 2].h);
      if (alta ? L[i].l < s : L[i].h > s) { alta = !alta; s = e; e = alta ? L[i].h : L[i].l; a = passo; } else if (alta ? L[i].h > e : L[i].l < e) { e = alta ? L[i].h : L[i].l; a = Math.min(teto, a + passo); } o[i] = s; } return o; }
  /** HiLo Activator: média das máximas e das mínimas anteriores; vira quando o fechamento atravessa. */
  function hilo(L, n) { const H = sma(L.map((x) => x.h), n), B = sma(L.map((x) => x.l), n); let d = 0; const alta = vazio(L.length), baixa = vazio(L.length); for (let i = 1; i < L.length; i++) { if (!ok(H[i - 1])) continue; if (L[i].c > H[i - 1]) d = 1; else if (L[i].c < B[i - 1]) d = -1; if (d > 0) alta[i] = B[i - 1]; else if (d < 0) baixa[i] = H[i - 1]; } return [alta, baixa]; }
  function supertrend(L, n, m) { const A = atr(L, n), alta = vazio(L.length), baixa = vazio(L.length); let u, b, d = 1; for (let i = 0; i < L.length; i++) { if (!ok(A[i])) continue; const p = (L[i].h + L[i].l) / 2, U = p + m * A[i], B = p - m * A[i], ant = L[i - 1]?.c; u = u == null || U < u || ant > u ? U : u; b = b == null || B > b || ant < b ? B : b; if (d < 0 && L[i].c > u) d = 1; else if (d > 0 && L[i].c < b) d = -1; if (d > 0) alta[i] = b; else baixa[i] = u; } return [alta, baixa]; }
  function regressao(v, n) { return janela(v, n, (j) => { const mx = (n - 1) / 2, my = j.reduce((a, b) => a + b, 0) / n; let q = 0, s = 0; j.forEach((y, i) => { q += (i - mx) * (y - my); s += (i - mx) ** 2; }); return my + (s ? q / s : 0) * mx; }); }
  /** Canal do Técnico: regressão dos últimos n fechamentos, com k desvios em volta da reta. */
  function canal(v, n, k) { const m = vazio(v.length), a = vazio(v.length), b = vazio(v.length), mx = (n - 1) / 2; for (let i = n - 1; i < v.length; i++) { const j = v.slice(i - n + 1, i + 1); if (!j.every(ok)) continue; const my = j.reduce((x, y) => x + y, 0) / n; let q = 0, s = 0; j.forEach((y, x) => { q += (x - mx) * (y - my); s += (x - mx) ** 2; }); const r = s ? q / s : 0, d = Math.sqrt(j.reduce((t, y, x) => t + (y - my - r * (x - mx)) ** 2, 0) / n); m[i] = my + r * mx; a[i] = m[i] + k * d; b[i] = m[i] - k * d; } return [m, a, b]; }
  /** Momento do Técnico: distância entre as exponenciais curta e longa contra o próprio sinal. */
  function forca(v, a, b, s) { const m = par(ema(v, a), ema(v, b), (x, y) => x - y), g = ema(m, s); return [m, g, par(m, g, (x, y) => x - y)]; }
  /** Viradas de sinal de uma série: 1 compra, −1 venda. */
  const viradas = (h) => h.flatMap((x, i) => (i && ok(x) && ok(h[i - 1]) ? (h[i - 1] <= 0 && x > 0 ? [{ i, s: 1 }] : h[i - 1] >= 0 && x < 0 ? [{ i, s: -1 }] : []) : []));
  const banda = (m, d, k) => [m, par(m, d, (a, b) => a + k * b), par(m, d, (a, b) => a - k * b)];
  const roc = (v, n) => v.map((x, i) => (i >= n && v[i - n] ? (x / v[i - n] - 1) * 100 : null));
  const desloca = (v, n) => v.map((_, i) => v[i - n] ?? null);
  const nInt = (n, d, nome = 'Períodos', mx = 500) => ({ n, d, nome, min: 1, max: mx }), nDec = (n, d, nome, mn = 0.01, mx = 20) => ({ n, d, nome, min: mn, max: mx, dec: true });
  const TIPO = { n: 'tipo', d: 'sma', nome: 'Tipo', op: Object.fromEntries(Object.entries(MEDIAS).map(([k, v]) => [k, v[0]])) }, FONTE = { n: 'fonte', d: 'c', nome: 'Preço', op: FONTES };
  const AZ = '#2962FF', LA = '#FF6D00', RO = '#7E57C2', VD = '#089981', VM = '#F23645', CZ = '#787B86', AM = '#F7A21B';
  const li = (nome, cor, o = {}) => ({ nome, cor, ...o });
  /** tela: 'preco' desenha sobre as velas; 'baixo' abre um painel. S: séries; niveis: linhas fixas do painel. */
  const CATALOGO = {
    media: { nome: 'Média móvel', curto: 'MM', grupo: 'Tendência', tela: 'preco', p: [nInt('n', 20), TIPO, FONTE], S: [li('Média', AZ)], f: (L, p) => [media(fonte(L, p.fonte), p.n, p.tipo)] },
    vwap: { nome: 'VWAP do dia', curto: 'VWAP', grupo: 'Tendência', tela: 'preco', p: [], S: [li('VWAP', LA)], f: (L, p, x) => [vwap(L, x?.dia)], intradia: true, volume: true },
    bollinger: { nome: 'Bandas de Bollinger', curto: 'BB', grupo: 'Volatilidade', tela: 'preco', p: [nInt('n', 20), nDec('k', 2, 'Desvios'), TIPO], S: [li('Média', LA), li('Superior', AZ), li('Inferior', AZ)], f: (L, p) => banda(media(c(L), p.n, p.tipo), desvio(c(L), p.n), p.k) },
    keltner: { nome: 'Canal de Keltner', curto: 'KC', grupo: 'Volatilidade', tela: 'preco', p: [nInt('n', 20), nDec('k', 2, 'Multiplicador'), nInt('a', 10, 'Períodos do ATR')], S: [li('Média', AZ), li('Superior', VD), li('Inferior', VM)], f: (L, p) => banda(ema(c(L), p.n), atr(L, p.a), p.k) },
    donchian: { nome: 'Canal de Donchian', curto: 'DC', grupo: 'Volatilidade', tela: 'preco', p: [nInt('n', 20)], S: [li('Meio', LA), li('Máxima', AZ), li('Mínima', AZ)], f: (L, p) => { const H = max(L.map((x) => x.h), p.n), B = min(L.map((x) => x.l), p.n); return [par(H, B, (a, b) => (a + b) / 2), H, B]; } },
    envelope: { nome: 'Envelope', curto: 'ENV', grupo: 'Volatilidade', tela: 'preco', p: [nInt('n', 20), nDec('k', 2.5, 'Distância %', 0.01, 100), TIPO], S: [li('Média', LA), li('Superior', AZ), li('Inferior', AZ)], f: (L, p) => { const m = media(c(L), p.n, p.tipo); return banda(m, m, p.k / 100); } },
    hilo: { nome: 'HiLo Activator', curto: 'HiLo', grupo: 'Tendência', tela: 'preco', p: [nInt('n', 8)], S: [li('Alta', VD, { degrau: true }), li('Baixa', VM, { degrau: true })], f: (L, p) => hilo(L, p.n) },
    supertrend: { nome: 'SuperTrend', curto: 'ST', grupo: 'Tendência', tela: 'preco', p: [nInt('n', 10), nDec('k', 3, 'Multiplicador')], S: [li('Alta', VD), li('Baixa', VM)], f: (L, p) => supertrend(L, p.n, p.k) },
    sar: { nome: 'SAR parabólico', curto: 'SAR', grupo: 'Tendência', tela: 'preco', p: [nDec('k', 0.02, 'Passo', 0.001, 1), nDec('m', 0.2, 'Limite', 0.01, 1)], S: [li('SAR', AZ, { pontos: true })], f: (L, p) => [sar(L, p.k, p.m)] },
    ichimoku: { nome: 'Ichimoku', curto: 'Ichi', grupo: 'Tendência', tela: 'preco', p: [nInt('a', 9, 'Tenkan'), nInt('b', 26, 'Kijun'), nInt('d', 52, 'Senkou B')], S: [li('Tenkan', AZ), li('Kijun', '#B71C1C'), li('Senkou A', VD), li('Senkou B', VM), li('Chikou', '#43A047')], f: (L, p) => { const H = L.map((x) => x.h), B = L.map((x) => x.l), m = (n) => par(max(H, n), min(B, n), (a, b) => (a + b) / 2), t = m(p.a), k = m(p.b); return [t, k, desloca(par(t, k, (a, b) => (a + b) / 2), p.b - 1), desloca(m(p.d), p.b - 1), L.map((_, i) => L[i + p.b - 1]?.c ?? null)]; } },
    regressao: { nome: 'Regressão linear', curto: 'LR', grupo: 'Tendência', tela: 'preco', p: [nInt('n', 50), FONTE], S: [li('Regressão', RO)], f: (L, p) => [regressao(fonte(L, p.fonte), p.n)] },
    canal: { nome: 'Canal de tendência', curto: 'Canal', grupo: 'Tendência', tela: 'preco', p: [nInt('n', 34), nDec('k', 1.8, 'Desvios')], S: [li('Meio', CZ, { tracejado: true }), li('Topo', VD), li('Fundo', VM)], f: (L, p) => canal(c(L), Math.max(5, p.n), p.k) },
    forca: { nome: 'Momento com setas de compra e venda', curto: 'Momento', grupo: 'Osciladores', tela: 'baixo', p: [nInt('a', 9, 'Curta'), nInt('b', 21, 'Longa'), nInt('s', 9, 'Sinal')], S: [li('Linha', VD), li('Sinal', CZ), li('Força', VD, { barras: 'sinal' })], niveis: [0], f: (L, p) => forca(c(L), p.a, p.b, p.s), setas: (v) => viradas(v[2]) },
    volume: { nome: 'Volume', curto: 'Vol', grupo: 'Volume', tela: 'volume', p: [nInt('n', 20, 'Média')], S: [li('Volume', CZ, { barras: 'vela' }), li('Média', AZ)], f: (L, p) => { const v = L.map((x) => x.v); return [v, sma(v, p.n)]; }, volume: true },
    financeiro: { nome: 'Volume financeiro (estimado)', curto: 'Vol $', grupo: 'Volume', tela: 'baixo', p: [nInt('n', 20, 'Média')], S: [li('Financeiro', CZ, { barras: 'vela' }), li('Média', AZ)], f: (L, p) => { const v = L.map((x) => x.v * (x.h + x.l + x.c) / 3); return [v, sma(v, p.n)]; }, volume: true },
    obv: { nome: 'OBV (saldo de volume)', curto: 'OBV', grupo: 'Volume', tela: 'baixo', p: [nInt('n', 20, 'Média')], S: [li('OBV', AZ), li('Média', AM)], f: (L, p) => { const o = obv(L); return [o, sma(o, p.n)]; }, volume: true },
    ad: { nome: 'Acumulação/Distribuição', curto: 'A/D', grupo: 'Volume', tela: 'baixo', p: [], S: [li('A/D', AZ)], f: (L) => [acum(L, (x) => clv(x) * x.v)], volume: true },
    cmf: { nome: 'Chaikin Money Flow', curto: 'CMF', grupo: 'Volume', tela: 'baixo', p: [nInt('n', 20)], S: [li('CMF', VD)], niveis: [0], f: (L, p) => [par(sma(L.map((x) => clv(x) * x.v), p.n), sma(L.map((x) => x.v), p.n), (a, b) => (b ? a / b : 0))], volume: true },
    mfi: { nome: 'Índice de fluxo de dinheiro (MFI)', curto: 'MFI', grupo: 'Volume', tela: 'baixo', p: [nInt('n', 14)], S: [li('MFI', RO)], niveis: [80, 20], f: (L, p) => { const t = fonte(L, 'hlc3'), a = L.map((x, i) => (i ? (t[i] > t[i - 1] ? t[i] * x.v : 0) : null)), b = L.map((x, i) => (i ? (t[i] < t[i - 1] ? t[i] * x.v : 0) : null)); return [par(sma(a, p.n), sma(b, p.n), (x, y) => (y ? 100 - 100 / (1 + x / y) : x ? 100 : 50))]; }, volume: true },
    ifr: { nome: 'IFR (RSI)', curto: 'IFR', grupo: 'Osciladores', tela: 'baixo', p: [nInt('n', 14), FONTE], S: [li('IFR', RO)], niveis: [70, 50, 30], f: (L, p) => [rsi(fonte(L, p.fonte), p.n)] },
    macd: { nome: 'MACD', curto: 'MACD', grupo: 'Osciladores', tela: 'baixo', p: [nInt('a', 12, 'Rápida'), nInt('b', 26, 'Lenta'), nInt('s', 9, 'Sinal')], S: [li('MACD', AZ), li('Sinal', LA), li('Histograma', VD, { barras: 'sinal' })], niveis: [0], f: (L, p) => macd(c(L), p.a, p.b, p.s) },
    estocastico: { nome: 'Estocástico lento', curto: 'Estoc', grupo: 'Osciladores', tela: 'baixo', p: [nInt('n', 14), nInt('k', 3, 'Suavização %K'), nInt('m', 3, 'Média %D')], S: [li('%K', AZ), li('%D', LA)], niveis: [80, 20], f: (L, p) => estocastico(L, p.n, p.k, p.m) },
    adx: { nome: 'ADX / DI+ DI−', curto: 'ADX', grupo: 'Tendência', tela: 'baixo', p: [nInt('n', 14)], S: [li('ADX', AZ), li('DI+', VD), li('DI−', VM)], niveis: [25, 35], f: (L, p) => adx(L, p.n) },
    didi: { nome: 'Didi Index', curto: 'Didi', grupo: 'Osciladores', tela: 'baixo', p: [nInt('a', 3, 'Curta'), nInt('b', 8, 'Média'), nInt('d', 20, 'Longa')], S: [li('Curta', VD), li('Longa', VM)], niveis: [1], f: (L, p) => { const v = c(L), m = sma(v, p.b); return [par(sma(v, p.a), m, (x, y) => x / y), par(sma(v, p.d), m, (x, y) => x / y)]; } },
    atr: { nome: 'ATR (amplitude média)', curto: 'ATR', grupo: 'Volatilidade', tela: 'baixo', p: [nInt('n', 14)], S: [li('ATR', '#B71C1C')], f: (L, p) => [atr(L, p.n)] },
    vh: { nome: 'Volatilidade histórica (% ao ano)', curto: 'VH', grupo: 'Volatilidade', tela: 'baixo', p: [nInt('n', 20)], S: [li('VH', AZ)], diario: true, f: (L, p) => [desvio(L.map((x, i) => (i ? Math.log(x.c / L[i - 1].c) : null)), p.n).map((x) => (ok(x) ? x * Math.sqrt(252 * p.n / Math.max(1, p.n - 1)) * 100 : null))] },
    dp: { nome: 'Desvio padrão', curto: 'DP', grupo: 'Volatilidade', tela: 'baixo', p: [nInt('n', 20)], S: [li('DP', AZ)], f: (L, p) => [desvio(c(L), p.n)] },
    cci: { nome: 'CCI', curto: 'CCI', grupo: 'Osciladores', tela: 'baixo', p: [nInt('n', 20)], S: [li('CCI', AZ)], niveis: [100, 0, -100], f: (L, p) => [janela(fonte(L, 'hlc3'), p.n, (j) => { const m = j.reduce((a, b) => a + b, 0) / p.n, d = j.reduce((a, b) => a + Math.abs(b - m), 0) / p.n; return d ? (j[p.n - 1] - m) / (0.015 * d) : 0; })] },
    williams: { nome: 'Williams %R', curto: '%R', grupo: 'Osciladores', tela: 'baixo', p: [nInt('n', 14)], S: [li('%R', RO)], niveis: [-20, -80], f: (L, p) => { const H = max(L.map((x) => x.h), p.n), B = min(L.map((x) => x.l), p.n); return [L.map((x, i) => (ok(H[i]) ? (H[i] === B[i] ? -50 : (H[i] - x.c) / (H[i] - B[i]) * -100) : null))]; } },
    roc: { nome: 'ROC (taxa de variação %)', curto: 'ROC', grupo: 'Osciladores', tela: 'baixo', p: [nInt('n', 9)], S: [li('ROC', AZ)], niveis: [0], f: (L, p) => [roc(c(L), p.n)] },
    momento: { nome: 'Momento', curto: 'MOM', grupo: 'Osciladores', tela: 'baixo', p: [nInt('n', 10)], S: [li('Momento', AZ)], niveis: [0], f: (L, p) => [L.map((x, i) => (i >= p.n ? x.c - L[i - p.n].c : null))] },
    trix: { nome: 'TRIX', curto: 'TRIX', grupo: 'Osciladores', tela: 'baixo', p: [nInt('n', 9), nInt('s', 4, 'Sinal')], S: [li('TRIX', AZ), li('Sinal', LA)], niveis: [0], f: (L, p) => { const e = ema(ema(ema(c(L), p.n), p.n), p.n), t = e.map((x, i) => (ok(x) && ok(e[i - 1]) ? (x / e[i - 1] - 1) * 100 : null)); return [t, sma(t, p.s)]; } },
    aroon: { nome: 'Aroon', curto: 'Aroon', grupo: 'Tendência', tela: 'baixo', p: [nInt('n', 14)], S: [li('Alta', LA), li('Baixa', AZ)], niveis: [70, 30], f: (L, p) => { const q = (v, f) => janela(v, p.n + 1, (j) => { const a = f(...j); return j.lastIndexOf(a) / p.n * 100; }); return [q(L.map((x) => x.h), Math.max), q(L.map((x) => x.l), Math.min)]; } }
  };
  const padrao = (id) => Object.fromEntries((CATALOGO[id]?.p || []).map((q) => [q.n, q.d]));
  /** Parâmetro fora da faixa volta para o padrão; nunca vai para a conta. */
  function limpa(id, v = {}) { const o = {}; for (const q of CATALOGO[id]?.p || []) { let x = v[q.n]; if (q.op) o[q.n] = q.op[x] ? x : q.d; else { x = Number(String(x).replace(',', '.')); if (!q.dec) x = Math.round(x); o[q.n] = Number.isFinite(x) && x >= q.min && x <= q.max ? x : q.d; } } return o; }
  const calcular = (id, L, v, x) => { const C = CATALOGO[id]; return C ? C.f(L, limpa(id, v), x) : []; };
  const titulo = (id, v) => { const C = CATALOGO[id], p = limpa(id, v), n = C.p.filter((q) => !q.op).map((q) => String(p[q.n]).replace('.', ',')); return C.curto + (p.tipo && p.tipo !== 'sma' ? ' ' + MEDIAS[p.tipo][0].toLowerCase() : '') + (n.length ? ' ' + n.join(' ') : ''); };
  const heikin = (L) => { let a = null; return L.map((x) => { const f = (x.o + x.h + x.l + x.c) / 4, o = a ? (a.o + a.c) / 2 : (x.o + x.c) / 2; return (a = { ...x, o, c: f, h: Math.max(x.h, o, f), l: Math.min(x.l, o, f) }); }); };
  /** Junta velas. chave(t) → grupo (30 min, semana, mês). */
  const agrupar = (L, chave) => { const o = []; let k = null; for (const x of L) { const q = chave(x.t), u = o[o.length - 1]; if (q !== k) { k = q; o.push({ ...x }); } else { u.h = Math.max(u.h, x.h); u.l = Math.min(u.l, x.l); u.c = x.c; u.v += x.v; } } return o; };
  return Object.freeze({ VERSAO: 1715, CATALOGO, FONTES, padrao, limpa, calcular, titulo, heikin, agrupar, sma, ema, rma, wma, rsi, atr });
});
