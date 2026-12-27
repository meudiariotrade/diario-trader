/* v1752 — Mesas do Técnico (Swing, Opções e Day trade): uma regra só para o robô, o teste no passado e a tela.
 * Funções puras, sem rede e sem DOM. Entrada só depois do sinal; no candle que toca stop e alvo, vale o stop; custo dos dois lados descontado.
 * Resultado em "vezes o risco": 1 = ganhou o que arriscava; −1 = perdeu o que arriscava. */
(function (root, factory) {
  const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; if (root) root.DiarioMesasRegras = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const REGRAS_VERSAO = 'T1752.1', CUSTO = { BR: 0.004, US: 0.0026, CRYPTO: 0.0054 }, CUSTO_DT = { BR: 0.0012, US: 0.0008, CRYPTO: 0.002 };
  const ESPERA = 3, PRAZO = 25, ESPERA_DT = 4, RR_MIN = 1.5;
  const SETUPS = Object.freeze({ pullback: 'Pullback', rompimento: 'Rompimento' });
  const media = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null), r = (x, c = 2) => (Number.isFinite(x) ? Math.round(x * 10 ** c) / 10 ** c : null);
  const casas = (p) => (p >= 100 ? 2 : p >= 1 ? 2 : p >= 0.01 ? 4 : 8);
  /** Plano válido: stop de um lado, alvos do outro. */
  const planoOk = (x) => x && [x.g, x.s, x.a1, x.a2].every((v) => v > 0) && (x.g - x.s) * x.d > 0 && (x.a1 - x.g) * x.d > 0 && (x.a2 - x.a1) * x.d >= 0;
  /** Acompanha um sinal nos candles que vieram DEPOIS dele. barras: [{t,o,h,l,c}]. Devolve o estado de hoje. */
  function seguir(x, barras, { custo = 0, espera = ESPERA, prazo = PRAZO, zera = false, folga = false } = {}) {
    if (!planoOk(x)) return { st: 'invalido' }; const d = x.d; let e = null, ie = -1;
    const fim = (st, sai, i) => { const risco = Math.abs(e - x.s), ret = (sai - e) * d / e - custo; return { st, e: r(e, casas(e)), em: barras[ie].t, sai: r(sai, casas(sai)), saiEm: barras[i].t, n: i - ie + 1, ret: r(ret * 100), rr: r(ret * e / risco) }; };
    for (let i = 0; i < barras.length; i++) {
      const b = barras[i];
      if (e == null) {
        if (i >= espera) return { st: 'cancelado', mot: 'não acionou no prazo' };
        if ((b.o - x.s) * d <= 0) return { st: 'cancelado', mot: 'abriu além do stop' };
        if ((b.o - x.g) * d >= 0) { if ((x.a2 - b.o) * d < RR_MIN * Math.abs(b.o - x.s)) return { st: 'cancelado', mot: 'abriu longe demais da entrada' }; e = b.o; }
        else if ((d > 0 ? b.h : -b.l) >= x.g * d) e = x.g;
        else { if ((d > 0 ? -b.l : b.h) >= -x.s * d) return { st: 'cancelado', mot: 'bateu no stop antes de entrar' }; continue; }
        /* No candle da entrada não dá para saber se o stop veio antes ou depois. A regra conta como stop; folga (só para conferir o teste) conta só se fechou além dele. */
        ie = i; if (folga ? (b.c - x.s) * d <= 0 : (d > 0 ? -b.l : b.h) >= -x.s * d) return fim('stop', x.s, i);
        if ((d > 0 ? b.h : -b.l) >= x.a2 * d) return fim('alvo', x.a2, i);
      } else {
        if ((b.o - x.s) * d <= 0) return fim('stop', b.o, i);
        if ((d > 0 ? -b.l : b.h) >= -x.s * d) return fim('stop', x.s, i);
        if ((d > 0 ? b.h : -b.l) >= x.a2 * d) return fim('alvo', x.a2, i);
      }
      if (i - ie + 1 >= prazo) return fim('prazo', b.c, i);
    }
    if (e == null) return { st: zera ? 'cancelado' : 'aguardando', mot: zera ? 'não acionou no dia' : undefined };
    const u = barras.length - 1; if (zera) return fim('zerado', barras[u].c, u);
    return { ...fim('aberta', barras[u].c, u), sai: undefined, saiEm: undefined };
  }
  const encerrada = (st) => st === 'alvo' || st === 'stop' || st === 'prazo' || st === 'zerado';
  /** Resumo com prova. ops: [{t, rr, ret}]. A prova é mês a mês (ou dia a dia no day trade): operações da mesma época não contam como provas separadas. */
  function resumo(ops, { grupo = (t) => new Date(t).toISOString().slice(0, 7), minimo = 100 } = {}) {
    const a = ops.filter((o) => Number.isFinite(o.rr)).sort((x, y) => x.t - y.t); if (!a.length) return { n: 0, selo: 'sem_prova' };
    const g = new Map(); for (const o of a) { const k = grupo(o.t); if (!g.has(k)) g.set(k, []); g.get(k).push(o.rr); }
    const ms = [...g.values()].map(media), m = media(ms), dp = ms.length > 1 ? Math.sqrt(ms.reduce((s, x) => s + (x - m) ** 2, 0) / (ms.length - 1)) : 0, t = dp > 0 ? m / (dp / Math.sqrt(ms.length)) : null;
    const meio = (a[0].t + a.at(-1).t) / 2, h = [a.filter((o) => o.t < meio), a.filter((o) => o.t >= meio)].map((x) => r(media(x.map((o) => o.rr)), 3)), med = media(a.map((o) => o.rr));
    const selo = a.length < minimo ? 'sem_prova' : med <= 0 ? 'nao_passou' : t >= 2 && h.every((x) => x > 0) ? 'passou' : 'sem_prova';
    return { n: a.length, acerto: r(a.filter((o) => o.rr > 0).length / a.length * 100, 1), media: r(med, 3), ret: r(media(a.map((o) => o.ret)), 2), t: r(t), metades: h, periodos: ms.length, positivos: ms.filter((x) => x > 0).length, de: new Date(a[0].t).toISOString().slice(0, 10), ate: new Date(a.at(-1).t).toISOString().slice(0, 10), selo };
  }
  /** Selo de carteira: média das ações e Ibovespa. b: {acumulado, t_media}. */
  function seloCarteira(b, ibov) { if (!b || !Number.isFinite(b.acumulado)) return 'sem_teste'; if (b.acumulado < ibov) return 'nao_passou'; return b.t_media >= 2 ? 'passou' : 'sem_prova'; }
  const SELOS = Object.freeze({ passou: ['Passou', '✓'], sem_prova: ['Sem prova', '?'], nao_passou: ['Não passou', '✕'], sem_teste: ['Sem teste', '–'] });
  /* ---------- Opções: trava com risco travado ---------- */
  const N01 = (x) => { const k = 1 / (1 + 0.2316419 * Math.abs(x)), p = 0.3989422804 * Math.exp(-x * x / 2) * k * (0.31938153 + k * (-0.356563782 + k * (1.781477937 + k * (-1.821255978 + k * 1.330274429)))); return x > 0 ? 1 - p : p; };
  function bs(S, K, T, iv, call, taxa = 0) { if (!(T > 0) || !(iv > 0)) return Math.max(0, call ? S - K : K - S); const q = iv * Math.sqrt(T), d1 = (Math.log(S / K) + (taxa + iv * iv / 2) * T) / q, d2 = d1 - q, f = Math.exp(-taxa * T); return call ? S * N01(d1) - K * f * N01(d2) : K * f * N01(-d2) - S * N01(-d1); }
  const volHist = (cs, n = 20, ano = 252) => { const a = cs.slice(-n - 1), l = []; for (let i = 1; i < a.length; i++) l.push(Math.log(a[i].c / a[i - 1].c)); if (l.length < n) return null; const m = media(l); return Math.sqrt(l.reduce((s, x) => s + (x - m) ** 2, 0) / (l.length - 1)) * Math.sqrt(ano); };
  /** Trava com preço calculado (só para o teste no passado): 30 dias, da entrada ao alvo 1, 5% de perda em cada ponta. */
  function travaTeorica(x, res, iv, dias = 30) { if (!encerrada(res.st) || !(iv > 0)) return null; const call = x.d > 0, T = dias / 365, corr = Math.min(dias, (res.saiEm - res.em) / 864e5 + 1), v = (S, t) => Math.max(0, bs(S, x.g, t, iv, call) - bs(S, x.a1, t, iv, call)), deb = v(res.e, T) * 1.05; if (!(deb > 0)) return null; return v(res.sai, Math.max(0, T - corr / 365)) * 0.95 / deb - 1; }
  /** Trava com preços da grade. series: [{c,t:'C'|'P',k,v,b,a,u}] → escolhe vencimento de 15 a 65 dias, compra perto da entrada e vende perto do alvo 1. */
  function travaReal(x, series, hoje, { minDias = 15, maxDias = 65, minN = 0 } = {}) {
    const tp = x.d > 0 ? 'C' : 'P', dias = (v) => Math.round((Date.parse(v) - Date.parse(hoje)) / 864e5), px = (o, lado) => (lado === 'a' ? (o.a > 0 ? o.a : o.u) : (o.b > 0 ? o.b : o.u)), L = (series || []).filter((o) => o.t === tp && o.k > 0 && dias(o.v) >= minDias && dias(o.v) <= maxDias && (o.u > 0 || o.b > 0) && (o.n ?? Infinity) >= minN); // série com um negócio só no dia não tem preço de verdade
    for (const v of [...new Set(L.map((o) => o.v))].sort((a, b) => Math.abs(dias(a) - 32) - Math.abs(dias(b) - 32))) {
      const g = L.filter((o) => o.v === v), perto = (p) => g.slice().sort((a, b) => Math.abs(a.k - p) - Math.abs(b.k - p))[0], c = perto(x.g), s = perto(x.a1); if (!c || !s || (s.k - c.k) * x.d <= 0) continue;
      const larg = Math.abs(s.k - c.k), deb = px(c, 'a') - px(s, 'b'); if (!(deb > 0.01 * larg) || deb >= larg * 0.75) continue;
      return { v, dias: dias(v), cc: c.c, cv: s.c, kc: c.k, kv: s.k, deb: r(deb), max: r(larg - deb), pay: r((larg - deb) / deb), eq: r(c.k + deb * x.d), n: Math.min(c.n ?? Infinity, s.n ?? Infinity), dupla: !!(c.a > 0 && s.b > 0) };
    }
    return null;
  }
  /** Trava sem preço, para mercado sem fonte aberta de opções: strikes redondos e a terceira sexta-feira de 20 a 55 dias à frente. */
  function roteiro(x, hoje) {
    const p = x.g, passo = p < 25 ? 0.5 : p < 100 ? 1 : p < 250 ? 2.5 : p < 1000 ? 5 : 10, k = (v) => r(Math.round(v / passo) * passo), kc = k(x.g), kv = k(x.a1); if ((kv - kc) * x.d <= 0) return null;
    for (let m = 0; m < 3; m++) { const b = new Date(hoje + 'T00:00:00Z'), f = new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth() + m, 1)), v = new Date(Date.UTC(f.getUTCFullYear(), f.getUTCMonth(), 1 + ((12 - f.getUTCDay()) % 7) + 14)), dias = Math.round((v - b) / 864e5); if (dias >= 20 && dias <= 55) return { semPreco: true, v: v.toISOString().slice(0, 10), dias, kc, kv, max: r(Math.abs(kv - kc)) }; }
    return null;
  }
  return Object.freeze({ roteiro, REGRAS_VERSAO, CUSTO, CUSTO_DT, ESPERA, PRAZO, ESPERA_DT, SETUPS, SELOS, planoOk, seguir, encerrada, resumo, seloCarteira, bs, volHist, travaTeorica, travaReal, casas });
});
