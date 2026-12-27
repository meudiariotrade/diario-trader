/* v1753 — Regras de Darvas, Weinstein, O'Neil, Minervini e Larry Williams, das folhas de 1 página do dono, escritas como conta.
 * Uma regra só para o teste no passado, o robô e a tela. Nada aqui olha candle futuro. Funções puras.
 * O que não dá para medir no passado fica fora e é dito: fundos comprando, novidade da empresa e lucro por trimestre na data. */
(function (root, factory) {
  const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; if (root) root.DiarioSetupsLivros = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const VERSAO = 'L1753.1';
  const LIVROS = Object.freeze({
    darvas: { nome: 'Darvas', oque: 'Rompe o topo da caixa, perto da máxima do ano', prazo: 'swing' },
    weinstein: { nome: 'Weinstein', oque: 'Rompe a pausa no estágio 2, com volume', prazo: 'swing' },
    oneil: { nome: "O'Neil", oque: 'Sai da base com volume, em mercado de alta', prazo: 'swing' },
    minervini: { nome: 'Minervini', oque: 'Tendência forte com contrações cada vez menores', prazo: 'swing' },
    lw_volatilidade: { nome: 'Larry Williams: rompimento de volatilidade', oque: 'Abertura mais metade da amplitude de ontem', prazo: 'curto' },
    lw_smash: { nome: 'Larry Williams: Smash Day', oque: 'Fechou abaixo da mínima de ontem e o dia seguinte passa da máxima', prazo: 'curto' },
    lw_oculto: { nome: 'Larry Williams: Smash Day oculto', oque: 'Alta que fechou na parte de baixo; o dia seguinte passa da máxima', prazo: 'curto' },
    lw_armadilha: { nome: 'Larry Williams: armadilha', oque: 'Perdeu a caixa e voltou acima da máxima do dia que rompeu', prazo: 'curto' },
    lw_oops: { nome: 'Larry Williams: Oops!', oque: 'Abre abaixo da mínima de ontem e volta até ela', prazo: 'curto' },
    lw_outside: { nome: 'Larry Williams: outside day', oque: 'Dia engolfa o anterior, fecha na mínima e o seguinte abre mais baixo', prazo: 'curto' },
    lw_gsv: { nome: 'Larry Williams: maior oscilação', oque: 'Abertura mais 180% da média das altas que falharam', prazo: 'curto' },
    lw_recuo: { nome: 'Larry Williams: recuo na tendência', oque: 'Acima de 30 dias atrás e abaixo de 9 dias atrás', prazo: 'curto' },
  });
  const media = (a, i, n, k = 'c') => { if (i - n + 1 < 0) return null; let s = 0; for (let j = i - n + 1; j <= i; j++) s += a[j][k]; return s / n; };
  const maxH = (a, i, j) => { let m = -Infinity; for (let k = Math.max(0, i); k <= j; k++) if (a[k].h > m) m = a[k].h; return m; }, minL = (a, i, j) => { let m = Infinity; for (let k = Math.max(0, i); k <= j; k++) if (a[k].l < m) m = a[k].l; return m; };
  /** Mercado em alta: índice acima da média de 200 e essa média sem cair. ind: candles do índice até o mesmo dia. */
  const mercadoAlta = (ind) => { const u = ind.length - 1, m = media(ind, u, 200), p = media(ind, u - 21, 200); return m != null && p != null && ind[u].c > m && m >= p; };
  /** Força contra o índice: ação ÷ índice acima da própria média de 52 semanas. fr: série alinhada da razão. */
  const forca = (fr) => { const n = fr.length; if (n < 252) return false; let s = 0; for (let i = n - 252; i < n; i++) s += fr[i]; return fr[n - 1] > s / 252; };
  /** Caixa de Darvas viva no fim de a: topo que 3 dias não passam e, depois dele, fundo que 3 dias não perdem. */
  function caixa(a) {
    const u = a.length - 1; for (let k = u - 6; k >= Math.max(0, u - 90); k--) {
      const T = a[k].h; if (!(a[k + 1].h < T && a[k + 2].h < T && a[k + 3].h < T) || (k > 0 && a[k - 1].h > T)) continue; if (maxH(a, k + 1, u) >= T) return null;
      for (let m = k + 1; m <= u - 3; m++) { const B = a[m].l; if (a[m + 1].l > B && a[m + 2].l > B && a[m + 3].l > B && minL(a, k + 1, m) >= B) return minL(a, m + 1, u) >= B ? { T, B, k, m } : null; }
      return null;
    }
    return null;
  }
  function darvas(a, ctx) {
    const u = a.length - 1; if (u < 260 || !ctx.alta) return null; const hi = maxH(a, u - 251, u), lo = minL(a, u - 251, u); if (hi < 2 * lo) return null; const x = caixa(a); if (!x || x.T < hi * 0.97) return null;
    const g = x.T * 1.0025, s = Math.max(x.B * 0.9975, g * 0.9); return { set: 'darvas', d: 1, tipo: 'stop', g, s, saida: 'caixa', espera: 1 };
  }
  /** Semanas fechadas a partir do diário. A semana só fecha quando aparece um dia da semana seguinte ou é sexta. */
  function semanas(a) { const o = []; let w = null, id = null; for (const b of a) { const d = new Date(b.t), k = Math.floor((b.t / 864e5 + 3) / 7); if (k !== id) { if (w) o.push(w); w = { t: b.t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, fim: d.getUTCDay() === 5 }; id = k; } else { w.h = Math.max(w.h, b.h); w.l = Math.min(w.l, b.l); w.c = b.c; w.v += b.v; w.fim = d.getUTCDay() === 5; } } return { fechadas: w?.fim ? [...o, w] : o, nova: !!w?.fim }; }
  function weinstein(a, ctx) {
    const u = a.length - 1; if (u < 260 || !ctx.alta || !ctx.fr) return null; if (new Date(a[u].t).getUTCDay() !== 5) return null; const w = semanas(a.slice(-420)).fechadas, n = w.length - 1; if (n < 40) return null; const m = media(w, n, 30), m4 = media(w, n - 4, 30); if (!(m > m4 * 1.002) || !(w[n].c > m)) return null;
    const topo = maxH(w, n - 10, n - 1), v4 = media(w, n - 1, 4, 'v'); if (!(w[n].c > topo && w[n - 1].c <= topo) || !(w[n].v >= 2 * v4) || w[n].c > topo * 1.08) return null; const s = Math.max(minL(w, n - 5, n) * 0.995, 0); if ((w[n].c - s) / w[n].c > 0.15) return null;
    return { set: 'weinstein', d: 1, tipo: 'abertura', g: w[n].c, s, saida: 'mm30s', espera: 1 };
  }
  function oneil(a, ctx) {
    const u = a.length - 1; if (u < 260 || !ctx.alta || !ctx.fr) return null; const v50 = media(a, u - 1, 50, 'v'), m50 = media(a, u, 50); if (!(a[u].v >= 1.4 * v50) || !(a[u].c > m50) || !(a[u].c > a[u].o)) return null; let piv = null, base = '';
    /* xícara com alça: 7 a 40 semanas, fundo de 12 a 33%, alça na metade de cima */
    for (let h = 5; h <= 20 && !piv; h++) { const ha = maxH(a, u - h, u - 1), hb = minL(a, u - h, u - 1); if (!(a[u].c > ha && a[u - 1].c <= ha) || (ha - hb) / ha > 0.12 || hb < media(a, u - 1, 50)) continue; for (let L = 35; L <= 200; L += 5) { const k = u - h - L; if (k < 60) break; const P = maxH(a, k, k + 5), f = minL(a, k + 6, u - h), dep = (P - f) / P; if (maxH(a, k, u - h - 1) > P * 1.005 || dep < 0.12 || dep > 0.33 || ha < P * 0.9 || hb < (P + f) / 2) continue; const lo = minL(a, k - 60, k); if (P / lo < 1.3) continue; piv = ha; base = 'xícara com alça'; break; } }
    /* base plana: 5 a 7 semanas, até 15%, depois de subir 20% */
    if (!piv) for (const n of [25, 30, 35]) { const t = maxH(a, u - n, u - 1), f = minL(a, u - n, u - 1); if (a[u].c > t && a[u - 1].c <= t && (t - f) / t <= 0.15 && t / minL(a, u - n - 100, u - n) >= 1.2) { piv = t; base = 'base plana'; break; } }
    if (!piv || a[u].c > piv * 1.05) return null; return { set: 'oneil', d: 1, tipo: 'abertura', g: a[u].c, lim: piv * 1.05, sp: 0.075, s: a[u].c * 0.925, alvo: 0.22, saida: 'mm50', espera: 1, base };
  }
  function minervini(a, ctx) {
    const u = a.length - 1; if (u < 260 || !ctx.fr || !ctx.alta) return null; const c = a[u].c, m50 = media(a, u, 50), m150 = media(a, u, 150), m200 = media(a, u, 200), hi = maxH(a, u - 251, u), lo = minL(a, u - 251, u);
    if (!(c > m50 && m50 > m150 && m150 > m200 && m200 > media(a, u - 21, 200) && c >= lo * 1.3 && c >= hi * 0.75)) return null;
    /* contrações: quedas de topo a fundo dentro da base, cada uma perto da metade da anterior */
    const pv = []; for (let i = Math.max(5, u - 160); i <= u - 3; i++) { if (a[i].h === maxH(a, i - 5, Math.min(u, i + 3))) pv.push(['t', i, a[i].h]); if (a[i].l === minL(a, i - 5, Math.min(u, i + 3))) pv.push(['f', i, a[i].l]); }
    const q = []; for (let i = 0; i < pv.length; i++) if (pv[i][0] === 't') { let f = null; for (let j = i + 1; j < pv.length && pv[j][0] === 'f'; j++) if (!f || pv[j][2] < f[2]) f = pv[j]; if (f) q.push({ i: pv[i][1], T: pv[i][2], j: f[1], F: f[2], q: 1 - f[2] / pv[i][2] }); }
    if (q.length < 2) return null; const z = q.at(-1); if (z.q > 0.1 || z.q < 0.015 || maxH(a, z.i + 1, u) >= z.T || minL(a, z.j, u) < z.F) return null; let n = 1; for (let i = q.length - 2; i >= 0 && q[i].q >= q[i + 1].q * 1.3 && q[i].q <= 0.35 && q[i].T <= z.T * 1.08; i--) n++; if (n < 2) return null;
    if (media(a, u, 5, 'v') > media(a, u, 50, 'v')) return null; const g = z.T * 1.001, s = Math.max(z.F * 0.998, g * 0.9); return { set: 'minervini', d: 1, tipo: 'stop', g, s, saida: 'mm50', empata: 3, espera: 1 };
  }
  /** Espelha os candles: a venda é a compra de cabeça para baixo. */
  const espelho = (a) => a.map((b) => ({ t: b.t, dia: b.dia, o: -b.o, h: -b.l, l: -b.h, c: -b.c, v: b.v }));
  /** Larry Williams, sempre no sentido da compra. a: diário até ONTEM. Devolve ordens que valem só para o dia seguinte; as que dependem da abertura vêm em função. */
  function larry(a) {
    const u = a.length - 1, o = []; if (u < 40) return o; const y = a[u], x = a[u - 1], am = y.h - y.l; if (!(am > 0)) return o; const alta = y.c > a[u - 30].c, pos = (y.c - y.l) / am;
    o.push({ set: 'lw_volatilidade', alta, abre: (ab) => ({ tipo: 'stop', g: ab + am * 0.5, s: ab }) });
    if (y.c < x.l) o.push({ set: 'lw_smash', alta, abre: (ab) => (ab < y.h ? { tipo: 'stop', g: y.h, s: y.l } : null) });
    if (y.c > x.c && pos <= 0.25) o.push({ set: 'lw_oculto', alta, abre: (ab) => (ab < y.h ? { tipo: 'stop', g: y.h, s: y.l } : null) });
    for (let k = 1; k <= 3; k++) { const r = u - k + 1; if (r < 41) break; let ok = false; for (let n = 5; n <= 10 && !ok; n++) { const B = minL(a, r - n, r - 1), T = maxH(a, r - n, r - 1), md = (a[r].h - a[r].l); if ((T - B) <= 3.5 * (md || 1) && a[r].c < B && a[r - n].c < a[r - n - 10]?.c) ok = true; } if (ok && maxH(a, r + 1, u) < a[r].h) { const H = a[r].h, S = minL(a, r, u); o.push({ set: 'lw_armadilha', alta, abre: (ab) => (ab < H ? { tipo: 'stop', g: H, s: S } : null) }); break; } }
    o.push({ set: 'lw_oops', alta, abre: (ab) => (ab < y.l ? { tipo: 'stop', g: y.l, sMin: true, s: null } : null) });
    if (y.h > x.h && y.l < x.l && y.c < x.l) o.push({ set: 'lw_outside', alta, abre: (ab) => (ab < y.c ? { tipo: 'mercado', g: ab, s: ab - am * 0.5 } : null) });
    if (y.c < a[u - 5].c) { const f = [0, 1, 2, 3].reduce((s, k) => s + a[u - k].h - a[u - k].o, 0) / 4; if (f > 0) o.push({ set: 'lw_gsv', alta, abre: (ab) => ({ tipo: 'stop', g: ab + 1.8 * f, s: ab }) }); }
    if (alta && y.c < a[u - 9].c) o.push({ set: 'lw_recuo', alta, abre: (ab) => ({ tipo: 'mercado', g: ab, s: ab - am }), dias: 2 });
    return o;
  }
  /* ---------- acompanhamento ---------- */
  /** Setups de tendência no diário. a: candles; i: dia do sinal. Stop primeiro; sai pela regra do autor. */
  function seguirTendencia(x, a, i, { custo = 0, max = 400 } = {}) {
    let j = i + 1; if (j >= a.length) return { st: 'aguardando' }; let e = null, s = x.s; const b0 = a[j];
    if (x.tipo === 'abertura') { if (x.lim && b0.o > x.lim) return { st: 'cancelado' }; e = b0.o; if (x.sp) s = e * (1 - x.sp); } else { if (b0.o >= x.g) { if (b0.o > x.g * 1.03) return { st: 'cancelado' }; e = b0.o; } else if (b0.h >= x.g) e = x.g; else return { st: 'cancelado' }; }
    if (s >= e) return { st: 'cancelado' }; const s0 = s, risco = e - s, alvo = x.alvo ? e * (1 + x.alvo) : null, ie = j, fim = (st, p, k) => { const ret = p / e - 1 - custo; return { st, e, em: a[ie].t, sai: p, saiEm: a[k].t, n: k - ie + 1, ret: ret * 100, rr: ret * e / risco, s: s0 }; };
    for (; j < a.length; j++) {
      const b = a[j]; if (j > ie && b.o <= s) return fim('stop', b.o, j); if (b.l <= s) return fim(s > s0 ? 'movel' : 'stop', s, j); if (alvo && b.h >= alvo) return fim('alvo', Math.max(alvo, j > ie ? b.o : alvo), j);
      if (x.empata && b.h >= e + x.empata * risco) s = Math.max(s, e); if (j + 1 >= a.length) break; const sai = () => fim('regra', a[j + 1].o, j + 1);
      if (x.saida === 'caixa') { const q = caixa(a.slice(Math.max(0, ie - 3, j - 95), j + 1)); if (q && q.T > e) s = Math.max(s, q.B * 0.9975); }
      else if (x.saida === 'mm50') { const m = media(a, j, 50); if (j > ie + 1 && b.c < m) return sai(); }
      else if (x.saida === 'mm30s' && new Date(b.t).getUTCDay() === 5) { const m = media(a, j, 150); if (b.c < m) return sai(); if (b.c > e * 1.1) s = Math.max(s, minL(a, j - 40, j) * 0.995); }
      if (j - ie + 1 >= max) return sai();
    }
    return { st: 'aberta', e, em: a[ie].t, s, n: a.length - ie, ret: (a.at(-1).c / e - 1 - custo) * 100 };
  }
  /** Larry: h = barras de 1 hora do dia da entrada em diante, já no sentido da compra. zera: sai no fim do dia (day trade); senão bailout, na 1ª abertura com lucro, até 5 dias. */
  function seguirCurto(ord, h, { custo = 0, zera = false, dias = 5 } = {}) {
    const d0 = h[0].dia; let e = null, s = ord.s, min = Infinity, ie = 0, nd = 1; const nivel = Math.abs(ord.g); const fim = (st, p, k, pe) => { const risco = e - s0, ret = (p - e) / Math.abs(e) - custo; return risco / nivel < 0.0015 ? { st: 'cancelado' } : { st, em: h[ie].t, e: pe ?? e, sai: p, saiEm: h[k].t, ret: ret * 100, rr: ret * Math.abs(e) / risco, dias: nd, amb, pior: amb ? { ret: ((s0 - e) / Math.abs(e) - custo) * 100, rr: ((s0 - e) / Math.abs(e) - custo) * Math.abs(e) / risco } : null }; }; let s0 = null, amb = false;
    for (let i = 0; i < h.length; i++) {
      const b = h[i]; if (b.dia !== d0 && e == null) return { st: 'cancelado' };
      if (e == null) {
        const sAnt = ord.sMin ? Math.min(min, i ? min : b.o) : s; let entrou = false; if (ord.tipo === 'mercado') { e = b.o; entrou = true; } else if (b.o >= ord.g && i > 0) { e = b.o; entrou = true; } else if (b.h >= ord.g) { e = ord.g; entrou = true; }
        if (ord.sMin) { if (entrou) s = i ? sAnt : b.l; min = Math.min(min, b.l); } if (!entrou) { continue; } s0 = s; ie = i; if (s >= e) return { st: 'cancelado' };
        /* na barra da entrada, o stop só conta se ela fecha além dele: a ordem dentro da hora não é conhecida. Quando a dúvida existe, a operação leva também o pior caso. */
        amb = ord.tipo !== 'mercado' ? b.l <= s : false; if (ord.tipo === 'mercado' && b.l <= s) return fim('stop', s, i);
        if (b.c <= s) return fim('stop', s, i);
      } else {
        if (b.dia !== h[i - 1].dia) { nd++; if (b.o > e) return fim('lucro', b.o, i); if (nd > dias) return fim('prazo', b.o, i); }
        if (b.o <= s) return fim('stop', b.o, i); if (b.l <= s) return fim('stop', s, i);
      }
      if (zera && (i + 1 >= h.length || h[i + 1].dia !== d0)) return fim('zerado', b.c, i);
    }
    return { st: 'aberta' };
  }
  /** Trava a partir de um sinal de tendência: compra a call da entrada e vende a que fica a 2 riscos. bs: Black-Scholes. Leva até 30 dias corridos. */
  function travaTeorica(e, s, a, ie, saiEm, sai, iv, bs) { if (!(iv > 0)) return null; const alvo = e + 2 * (e - s), t0 = a[ie].t, T = 30 / 365, v = (S, t) => Math.max(0, bs(S, e, t, iv, true) - bs(S, alvo, t, iv, true)), deb = v(e, T) * 1.05; if (!(deb > 0)) return null; let S = sai, t = saiEm; if (saiEm - t0 >= 30 * 864e5) { let k = ie; while (k + 1 < a.length && a[k + 1].t - t0 < 30 * 864e5) k++; S = a[k].c; t = t0 + 30 * 864e5; } return v(S, Math.max(0, T - (t - t0) / (365 * 864e5))) * 0.95 / deb - 1; }
  /** Níveis de Larry já conhecidos antes da abertura do próximo pregão, compra e venda, só a favor da tendência. */
  function niveisLarry(a) { const y = a.at(-1), o = []; for (const d of [1, -1]) for (const x of larry(d > 0 ? a : espelho(a))) { if (!x.alta || !['lw_smash', 'lw_oculto', 'lw_armadilha'].includes(x.set)) continue; const p = x.abre(y.c * d); if (p && Math.abs(p.g - p.s) / Math.abs(p.g) >= 0.003) o.push({ set: x.set, d, g: p.g * d, s: p.s * d }); } return o; }
  return Object.freeze({ travaTeorica, niveisLarry, VERSAO, LIVROS, mercadoAlta, forca, caixa, darvas, weinstein, oneil, minervini, espelho, larry, seguirTendencia, seguirCurto, semanas });
});
