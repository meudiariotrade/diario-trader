'use strict';
/* Estudos do curso "Indicadores e evidência". Tudo sai dos pregões da B3 (até 18/12/2026) ou de sorteio com semente fixa. */
const fs = require('node:fs'), path = require('node:path'), L = require('../../src/studies/curso-leitor-v1686.js');
const A = JSON.parse(fs.readFileSync(path.join(__dirname, '../../dados-publicos/curso-casos-b3.json'), 'utf8')).ativos;
const NOMES = ['PETR4', 'VALE3', 'ITUB4', 'GGBR4', 'WEGE3', 'BOVA11'];
const B3 = Object.fromEntries(NOMES.map((k) => [k, A[k].filter((x) => x[0] <= '20261218')]));
const EVENTOS = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
const AJ = Object.fromEntries(NOMES.map((k) => [k, B3[k].map(([d, o, h, l, c, q]) => { let f = 1; for (const [ex, x] of EVENTOS[k] || []) if (d < ex) f *= x; return [d, o / f, h / f, l / f, c / f, q * f]; })]));
const soma = (l) => l.reduce((a, b) => a + b, 0), media = (l) => soma(l) / l.length;
const desvio = (l) => { const m = media(l); return Math.sqrt(soma(l.map((x) => (x - m) ** 2)) / (l.length - 1)); };
const quantil = (l, q) => { const s = [...l].sort((a, b) => a - b), p = (s.length - 1) * q, i = Math.floor(p); return s[i] + (p - i) * ((s[Math.min(i + 1, s.length - 1)]) - s[i]); };
const mediana = (l) => quantil(l, 0.5);
const sorteio = (s) => () => (s = (s * 48271) % 2147483647) / 2147483647;
const normal = (rnd) => () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
const fech = (k) => AJ[k].map((x) => x[4]);
const RSI = {}; const rsiDe = (k, n = 14) => (RSI[k + n] ||= L.rsi(fech(k), n));

/* ---------- capítulo 1: faixas do RSI por regime ---------- */
const INICIO = 119;
function regime(c, i) { const m = (j) => media(c.slice(j - 99, j + 1)), a = m(i), b = m(i - 20); return c[i] > a && a > b ? 'alta' : c[i] < a && a < b ? 'baixa' : 'resto'; }
function faixas(n = 14) {
  const q = { alta: [], baixa: [], resto: [] }, por = {};
  for (const k of NOMES) { const c = fech(k), r = rsiDe(k, n); por[k] = { alta: [], baixa: [], resto: [] }; for (let i = INICIO; i < c.length; i++) { const g = regime(c, i); q[g].push(r[i]); por[k][g].push(r[i]); } }
  const res = (l) => ({ n: l.length, p10: quantil(l, 0.1), med: mediana(l), p90: quantil(l, 0.9), ab30: 100 * l.filter((x) => x < 30).length / l.length, ab40: 100 * l.filter((x) => x < 40).length / l.length, ac60: 100 * l.filter((x) => x > 60).length / l.length, ac70: 100 * l.filter((x) => x > 70).length / l.length });
  return { total: { alta: res(q.alta), baixa: res(q.baixa), resto: res(q.resto) }, por: Object.fromEntries(Object.entries(por).map(([k, v]) => [k, { alta: v.alta.length ? res(v.alta) : null, baixa: v.baixa.length ? res(v.baixa) : null }])), bruto: q };
}
/* recuo até a faixa 40-50 em alta: primeiro dia abaixo de 50 vindo de cima; retorno em H pregões */
function eventos(cond, h = 10) {
  const ev = [], base = [];
  for (const k of NOMES) { const c = fech(k); let ult = -999; for (let i = INICIO; i < c.length - h; i++) { const ret = 100 * (c[i + h] / c[i] - 1); base.push({ k, i, ret }); if (cond(k, i) && i - ult > h) { ult = i; ev.push({ k, i, d: AJ[k][i][0], ret }); } } }
  return { ev, base };
}
const resumo = (l) => { const r = l.map((e) => e.ret); return { n: r.length, ganhos: r.filter((x) => x > 0).length, media: media(r), mediana: mediana(r), desvio: desvio(r) }; };
const recuo = (h = 10, nivel = 50, n = 14) => eventos((k, i) => { const r = rsiDe(k, n); return r[i] < nivel && r[i - 1] >= nivel && regime(fech(k), i) === 'alta'; }, h);

/* ---------- capítulo 2: período e ciclos ---------- */
function periodos(ns = [5, 14, 28]) {
  return ns.map((n) => { let tot = 0, fora = 0, ent = 0, todos = []; for (const k of NOMES) { const r = rsiDe(k, n); for (let i = INICIO; i < r.length; i++) { tot++; todos.push(r[i]); const f = r[i] > 70 || r[i] < 30, a = r[i - 1] > 70 || r[i - 1] < 30; if (f) fora++; if (f && !a) ent++; } } return { n, tot, pct: 100 * fora / tot, porAno: ent / (tot / 250), entradas: ent, p05: quantil(todos, 0.05), p95: quantil(todos, 0.95) }; });
}
/* pernas de pelo menos pct% em fechamentos */
function pernas(c, pct) {
  const piv = []; let dir = 0, ex = 0, hi = 0, lo = 0;
  for (let i = 1; i < c.length; i++) {
    if (dir === 0) { if (c[i] > c[hi]) hi = i; if (c[i] < c[lo]) lo = i; if (c[i] >= c[lo] * (1 + pct / 100)) { piv.push({ i: lo, t: 'f', conf: i }); dir = 1; ex = i; } else if (c[i] <= c[hi] * (1 - pct / 100)) { piv.push({ i: hi, t: 't', conf: i }); dir = -1; ex = i; } }
    else if (dir === 1) { if (c[i] > c[ex]) ex = i; else if (c[i] <= c[ex] * (1 - pct / 100)) { piv.push({ i: ex, t: 't', conf: i }); dir = -1; ex = i; } }
    else if (c[i] < c[ex]) ex = i; else if (c[i] >= c[ex] * (1 + pct / 100)) { piv.push({ i: ex, t: 'f', conf: i }); dir = 1; ex = i; }
  }
  return piv;
}
function ciclos(pct = 8) {
  const alta = [], queda = [], entre = [], por = {};
  for (const k of NOMES) { const p = pernas(fech(k), pct); por[k] = []; for (let j = 1; j < p.length; j++) (p[j].t === 't' ? alta : queda).push(p[j].i - p[j - 1].i); const f = p.filter((x) => x.t === 'f'); for (let j = 1; j < f.length; j++) { entre.push(f[j].i - f[j - 1].i); por[k].push(f[j].i - f[j - 1].i); } }
  const r = (l) => ({ n: l.length, min: Math.min(...l), med: mediana(l), max: Math.max(...l), media: media(l) });
  return { alta: r(alta), queda: r(queda), entre: r(entre), por, lista: entre };
}

/* ---------- capítulo 3: divergência e reversão ---------- */
const W = 5;
function pivos(k, tipo) { const x = AJ[k], col = tipo === 't' ? 2 : 3, out = []; for (let i = W; i < x.length - W; i++) { const v = x.slice(i - W, i + W + 1).map((y) => y[col]); if (tipo === 't' ? x[i][col] >= Math.max(...v) : x[i][col] <= Math.min(...v)) out.push(i); } return out; }
function sinais(n = 14) {
  const q = { divAlta: [], divBaixa: [], revAlta: [], revBaixa: [] };
  for (const k of NOMES) { const c = fech(k), r = rsiDe(k, n);
    for (const tipo of ['f', 't']) { const p = pivos(k, tipo); for (let j = 1; j < p.length; j++) { const a = p[j - 1], b = p[j]; if (b - a < 6 || b - a > 60 || a < n) continue; const col = tipo === 't' ? 2 : 3, dp = AJ[k][b][col] - AJ[k][a][col], dr = r[b] - r[a]; let nome = null;
      if (tipo === 'f') nome = dp < 0 && dr > 0 ? 'divAlta' : dp > 0 && dr < 0 ? 'revAlta' : null; else nome = dp > 0 && dr < 0 ? 'divBaixa' : dp < 0 && dr > 0 ? 'revBaixa' : null;
      if (nome) q[nome].push({ k, a, b, i: b + W, d: AJ[k][b + W]?.[0] }); } } }
  return q;
}
function medeSinais(h = 10, n = 14) {
  const s = sinais(n), base = []; for (const k of NOMES) { const c = fech(k); for (let i = INICIO; i < c.length - h; i++) base.push({ ret: 100 * (c[i + h] / c[i] - 1) }); }
  const o = { base: resumo(base) };
  for (const [nome, l] of Object.entries(s)) { const v = l.filter((e) => e.i >= INICIO && e.i < fech(e.k).length - h).map((e) => ({ ...e, ret: 100 * (fech(e.k)[e.i + h] / fech(e.k)[e.i] - 1) })); o[nome] = { ...resumo(v), lista: v }; }
  return o;
}

/* ---------- capítulo 4: preço inverso do RSI, alvo por reversão e confluência ---------- */
function wilder(c, n = 14) { let g = 0, l = 0; return c.map((x, i) => { if (!i) return null; const d = x - c[i - 1], u = Math.max(d, 0), q = Math.max(-d, 0); if (i <= n) { g += u / n; l += q / n; } else { g = (g * (n - 1) + u) / n; l = (l * (n - 1) + q) / n; } return i < n ? null : [g, l]; }); }
function precoParaRsi(c, alvo, n = 14) { const [g, l] = wilder(c, n)[c.length - 1], rs = alvo / (100 - alvo), sobe = (n - 1) * (rs * l - g); return c.at(-1) + (sobe >= 0 ? sobe : -(n - 1) * (g / rs - l)); }
/* alvo da reversão escondida: W e X são os pivôs do RSI; Y é o fechamento do extremo oposto entre eles */
function alvos(prazo = 40) {
  const s = sinais(), out = [];
  for (const [nome, sinal] of [['revAlta', 1], ['revBaixa', -1]]) for (const e of s[nome]) {
    const c = fech(e.k), r = rsiDe(e.k); if (e.i < INICIO || e.i >= c.length - prazo) continue; let y = e.a; for (let j = e.a; j <= e.b; j++) if (sinal > 0 ? r[j] > r[y] : r[j] < r[y]) y = j;
    const dif = sinal * (c[e.b] - c[e.a]), alvo = c[y] + sinal * dif, ent = c[e.i]; if (dif < 0 || sinal * (alvo - ent) <= 0) continue; const dist = sinal * (alvo / ent - 1);
    let hit = false; for (let j = e.i + 1; j <= e.i + prazo; j++) if (sinal > 0 ? AJ[e.k][j][2] >= alvo : AJ[e.k][j][3] <= alvo) { hit = true; break; }
    let t = 0, ok = 0; for (let i = INICIO; i < c.length - prazo; i++) { t++; const a = c[i] * (1 + sinal * dist); for (let j = i + 1; j <= i + prazo; j++) if (sinal > 0 ? AJ[e.k][j][2] >= a : AJ[e.k][j][3] <= a) { ok++; break; } }
    out.push({ ...e, sinal, y, alvo, ent, hit, base: ok / t, dist });
  }
  return { n: out.length, hit: out.filter((x) => x.hit).length, base: 100 * media(out.map((x) => x.base)), lista: out };
}
/* suporte: retrações de 38, 50 e 62% das duas últimas altas confirmadas (pernas de 8%). Toque vindo de cima: segurou se subiu 1 amplitude média antes de cair 1. */
function confluencia(pct = 8, junto = 0.01) {
  const q = { zona: [], solo: [] };
  for (const k of NOMES) { const x = AJ[k], c = fech(k), p = pernas(c, pct), ult = {};
    for (let i = INICIO; i < x.length - 1; i++) {
      const conf = p.filter((v) => v.conf < i), altas = []; for (let j = conf.length - 1; j > 0 && altas.length < 2; j--) if (conf[j].t === 't') altas.push([x[conf[j - 1].i][3], x[conf[j].i][2], conf[j].i]);
      const nv = []; altas.forEach(([lo, hi, id], g) => [0.382, 0.5, 0.618].forEach((f) => nv.push({ v: hi - f * (hi - lo), g, id: id + ':' + f })));
      const amp = media(x.slice(i - 14, i).map((y) => y[2] - y[3]));
      for (const a of nv) { if (!(x[i - 1][4] > a.v && x[i][3] <= a.v) || i - (ult[a.id] ?? -99) < 10) continue; ult[a.id] = i; const zona = nv.some((b) => b.g !== a.g && Math.abs(b.v / a.v - 1) <= junto);
        let res = null; for (let j = i + 1; j < x.length && j <= i + 20; j++) { const sobe = x[j][2] >= a.v + amp, cai = x[j][3] <= a.v - amp; if (sobe || cai) { res = cai ? 0 : 1; break; } }
        if (res !== null) q[zona ? 'zona' : 'solo'].push({ k, i, d: x[i][0], v: a.v, res }); }
    }
  }
  /* níveis sorteados: mesma regra num preço qualquer a até 1 amplitude abaixo do fechamento anterior */
  const rnd = sorteio(2026), solto = [];
  for (const k of NOMES) { const x = AJ[k]; for (let i = INICIO; i < x.length - 1; i++) { const amp = media(x.slice(i - 14, i).map((y) => y[2] - y[3])), v = x[i - 1][4] - rnd() * amp; if (x[i][3] > v) continue; for (let j = i + 1; j < x.length && j <= i + 20; j++) { const sobe = x[j][2] >= v + amp, cai = x[j][3] <= v - amp; if (sobe || cai) { solto.push(cai ? 0 : 1); break; } } } }
  const r = (l) => ({ n: l.length, seg: soma(l.map((v) => v.res ?? v)) });
  return { zona: r(q.zona), solo: r(q.solo), sorteado: r(solto) };
}

/* ---------- capítulo 5: regras objetivas e retorno sem tendência ---------- */
const logs = (k) => { const c = fech(k); return c.map((x, i) => (i ? Math.log(x / c[i - 1]) : 0)); };
/* posição do dia i (decidida no fechamento de i, vale para o retorno de i+1) */
const REGRAS = {
  'RSI acima de 50': (k) => rsiDe(k).map((v) => (v > 50 ? 1 : 0)),
  'RSI abaixo de 30 até passar de 50': (k) => flip(rsiDe(k), (v) => v < 30, (v) => v > 50),
  'Acima da média de 100': (k) => { const c = fech(k); return c.map((x, i) => (i >= 99 && x > media(c.slice(i - 99, i + 1)) ? 1 : 0)); },
  'Sempre comprado': (k) => fech(k).map(() => 1),
};
function flip(v, entra, sai) { let p = 0; return v.map((x) => { if (x === null) return 0; if (!p && entra(x)) p = 1; else if (p && sai(x)) p = 0; return p; }); }
function mede(pos, inicio = INICIO, fim = null) {
  const bruto = [], limpo = []; let dias = 0, comp = 0;
  for (const k of NOMES) { const l = logs(k), ate = fim ?? l.length - 1, m = media(l.slice(inicio + 1, ate + 1)), p = pos(k); for (let i = inicio; i < ate; i++) { dias++; comp += p[i]; bruto.push(p[i] * l[i + 1]); limpo.push(p[i] * (l[i + 1] - m)); } }
  return { dias, comprado: 100 * comp / dias, bruto: 100 * 250 * media(bruto), limpo: 100 * 250 * media(limpo) };
}
const tabelaRegras = () => Object.fromEntries(Object.entries(REGRAS).map(([n, f]) => [n, mede(f)]));
const medias = () => Object.fromEntries(NOMES.map((k) => [k, 100 * 250 * media(logs(k).slice(INICIO + 1))]));

/* ---------- capítulo 6: gráficos aleatórios ---------- */
function passeio(seed, n = 250, ini = 30, vol = 0.018) { const z = normal(sorteio(seed)); let p = ini; return Array.from({ length: n }, () => (p *= Math.exp(vol * z()))); }
function aleatorios(qtd = 1000, n = 250) {
  let topo = 0, comTend = 0, div = 0, alta = 0, seg = 0, rsi70 = 0;
  for (let s = 1; s <= qtd; s++) {
    const c = passeio(s * 7919, n), r = L.rsi(c), varia = c.at(-1) / c[0] - 1; if (Math.abs(varia) >= 0.2) comTend++; if (r.some((v) => v > 70)) rsi70++;
    let temDiv = false; const fundos = []; for (let i = W; i < n - W; i++) if (c[i] === Math.min(...c.slice(i - W, i + W + 1))) fundos.push(i);
    for (let j = 1; j < fundos.length; j++) { const a = fundos[j - 1], b = fundos[j]; if (a < 14 || b - a > 60 || b + W + 10 >= n) continue; if (c[b] < c[a] && r[b] > r[a]) { temDiv = true; div++; if (c[b + W + 10] > c[b + W]) alta++; } }
    if (temDiv) seg++;
  }
  return { qtd, comTend, div, alta, comDiv: seg, rsi70 };
}

/* ---------- capítulos 7 a 10 ---------- */
function teste(l, base) { const r = resumo(l), ep = r.desvio / Math.sqrt(r.n), t = (r.media - base) / ep; return { ...r, ep, t, ic: [r.media - 1.96 * ep, r.media + 1.96 * ep], p: 2 * (1 - phi(Math.abs(t))) }; }
function phi(z) { const k = 1 / (1 + 0.2316419 * z), d = Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI); return 1 - d * k * (0.31938153 + k * (-0.356563782 + k * (1.781477937 + k * (-1.821255978 + k * 1.330274429)))); }
/* quantas regras sem valor bastam para parecer bom */
function campeas(ns = [1, 10, 100, 1000], meses = 24, vezes = 2000, vol = 5) {
  const z = normal(sorteio(12345));
  return ns.map((n) => { const v = vezes * n > 2e6 ? Math.round(2e6 / n) : vezes, best = []; for (let t = 0; t < v; t++) { let m = -1e9; for (let j = 0; j < n; j++) { let s = 0; for (let i = 0; i < meses; i++) s += vol * z(); m = Math.max(m, s / meses); } best.push(m); } return { n, meses, media: media(best), p95: quantil(best, 0.95) }; });
}
/* universo de regras de RSI: compra quando o RSI cai abaixo de baixo, sai quando passa de alto */
const PER = [2, 3, 4, 5, 7, 9, 11, 14, 18, 21, 25, 30], BAIXO = [20, 25, 30, 35, 40, 45], ALTO = [50, 55, 60, 65, 70, 75];
const UNIVERSO = PER.flatMap((n) => BAIXO.flatMap((ent) => ALTO.map((sai) => ({ n, ent, sai }))));
const posRsi = ({ n, ent, sai }) => (k) => flip(rsiDe(k, n), (v) => v < ent, (v) => v > sai);
const corte = () => Math.floor((INICIO + B3.PETR4.length - 1) / 2);
let cacheU;
function universo() {
  if (cacheU) return cacheU; const m = corte();
  return (cacheU = UNIVERSO.map((r) => { const f = posRsi(r), P = Object.fromEntries(NOMES.map((k) => [k, f(k)])), p = (k) => P[k]; return { ...r, P, tudo: mede(p), a: mede(p, INICIO, m), b: mede(p, m) }; }));
}
/* matriz diária: retorno sem tendência da regra, somado nos seis ativos (em % ao ano) */
function diario(pos, inicio = INICIO) { const L6 = NOMES.map((k) => { const l = logs(k), m = media(l.slice(inicio + 1)); return { l, m, p: pos(k) }; }), n = L6[0].l.length - 1 - inicio; return Array.from({ length: n }, (_, t) => { const i = inicio + t; let s = 0; for (const x of L6) s += x.p[i] * (x.l[i + 1] - x.m); return 100 * 250 * s / 6; }); }
/* teste de realidade: sorteia blocos de dias (bootstrap) e guarda o melhor desvio de todas as regras juntas */
function realidade(regras, vezes = 1000, bloco = 10, seed = 99) {
  const M = regras.map((r) => diario((k) => r.P[k])), n = M[0].length, mm = M.map(media), rnd = sorteio(seed), maxU = [], um = [], best = mm.indexOf(Math.max(...mm));
  for (let v = 0; v < vezes; v++) { const idx = []; while (idx.length < n) { const s = Math.floor(rnd() * n); for (let j = 0; j < bloco && idx.length < n; j++) idx.push((s + j) % n); } let mx = -1e9; for (let r = 0; r < M.length; r++) { let s = 0; for (const i of idx) s += M[r][i]; const d = s / n - mm[r]; if (d > mx) mx = d; if (r === best) um.push(d); } maxU.push(mx); }
  return { best, obs: mm[best], n, pUma: um.filter((d) => d >= mm[best]).length / vezes, pTodas: maxU.filter((d) => d >= mm[best]).length / vezes, q95um: quantil(um, 0.95), q95max: quantil(maxU, 0.95), maxMed: media(maxU) };
}
/* permutação: desloca a série de posições em relação aos retornos, mantendo quanto tempo fica comprado */
function permuta(pos, vezes = 2000, seed = 5) {
  const P = Object.fromEntries(NOMES.map((k) => [k, pos(k)])), obs = mede((k) => P[k]).limpo, rnd = sorteio(seed), sims = [];
  for (let v = 0; v < vezes; v++) sims.push(mede((k) => { const n = P[k].length, faixa = P[k].slice(INICIO, n - 1), d = 1 + Math.floor(rnd() * (faixa.length - 1)), r = P[k].slice(); for (let i = 0; i < faixa.length; i++) r[INICIO + i] = faixa[(i + d) % faixa.length]; return r; }).limpo);
  return { obs, p: sims.filter((x) => x >= obs).length / vezes, q95: quantil(sims, 0.95), med: media(sims), sims };
}
function bootstrap(l, vezes = 5000, seed = 17) { const rnd = sorteio(seed), m = []; for (let v = 0; v < vezes; v++) { let s = 0; for (let j = 0; j < l.length; j++) s += l[Math.floor(rnd() * l.length)]; m.push(s / l.length); } return { lo: quantil(m, 0.025), hi: quantil(m, 0.975), neg: m.filter((x) => x <= 0).length / vezes, m }; }

module.exports = { NOMES, B3, AJ, L, soma, media, desvio, quantil, mediana, sorteio, fech, rsiDe, logs, regime, faixas, eventos, resumo, recuo, periodos, pernas, ciclos, pivos, sinais, medeSinais, wilder, precoParaRsi, alvos, confluencia, REGRAS, mede, tabelaRegras, medias, passeio, aleatorios, teste, phi, campeas, UNIVERSO, universo, posRsi, corte, diario, realidade, permuta, bootstrap, INICIO };
