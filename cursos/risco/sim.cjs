'use strict';
/* Contas e simulações do curso de risco. Sempre com semente fixa: rodar de novo dá o mesmo número. */
const path = require('node:path');
const B3 = require(path.join(__dirname, '../../dados-publicos/curso-casos-b3.json')).ativos;
const ATE = '20261218';

function rng(semente) { let a = semente >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Chance exata de aparecer ao menos uma sequência de k perdas em n operações, com acerto a. */
function chanceSequencia(n, k, a) {
  let est = new Array(k).fill(0), caiu = 0; est[0] = 1;
  for (let i = 0; i < n; i++) {
    const nv = new Array(k).fill(0);
    est.forEach((p, j) => { nv[0] += p * a; if (j + 1 === k) caiu += p * (1 - a); else nv[j + 1] += p * (1 - a); });
    est = nv;
  }
  return caiu;
}

/** Risco em % do saldo atual. Devolve a chance de a conta cair `queda` abaixo do maior saldo. */
function chanceQueda({ risco, acerto = 0.4, alvo = 2, n = 200, queda = 0.3, vezes = 20000, semente = 11 }) {
  const r = rng(semente); let bateu = 0;
  for (let v = 0; v < vezes; v++) {
    let s = 1, topo = 1;
    for (let i = 0; i < n; i++) { s *= 1 + (r() < acerto ? alvo * risco : -risco); if (s > topo) topo = s; else if (s <= topo * (1 - queda)) { bateu++; break; } }
  }
  return bateu / vezes;
}

/** Mesma fila de acertos e erros aplicada com riscos diferentes. */
function curvas({ riscos, acerto = 0.4, alvo = 2, n = 100, semente = 5, inicio = 10000 }) {
  const r = rng(semente), fila = Array.from({ length: n }, () => r() < acerto);
  return { fila, series: riscos.map((f) => { let s = inicio; return [s, ...fila.map((g) => (s *= 1 + (g ? alvo * f : -f)))]; }) };
}

/* Tirar o stop. Preço em passeio aleatório, medido em "vezes o risco", em passos de um quarto.
 * Com stop: sai em +2 ou em -1. Sem stop: ao chegar em -1 fica esperando voltar ao zero a zero;
 * se antes disso chegar em -6, não aguenta e sai. */
const PASSO = 4, FUNDO = -6;
function umaOperacao(r, segura) {
  let p = 0, preso = false;
  for (;;) {
    p += r() < 0.5 ? 1 : -1;
    if (!preso && p >= 2 * PASSO) return 2;
    if (!preso && p <= -PASSO) { if (!segura) return -1; preso = true; }
    if (preso && p >= 0) return 0;
    if (preso && p <= FUNDO * PASSO) return FUNDO;
  }
}
function tiraStop({ n = 100000, semente = 23 } = {}) {
  const conta = (segura) => { const r = rng(semente), q = { 2: 0, 0: 0, '-1': 0, '-6': 0 }; let soma = 0; for (let i = 0; i < n; i++) { const x = umaOperacao(r, segura); q[x]++; soma += x; } return { q: Object.fromEntries(Object.entries(q).map(([k, v]) => [k, v / n])), media: soma / n }; };
  return { com: conta(false), sem: conta(true) };
}
/** Meses de 60 operações: risco de R$ 100 por operação. Devolve distribuição do resultado. */
function meses({ vezes = 5000, ops = 60, risco = 100, semente = 31 } = {}) {
  const calc = (segura) => {
    const r = rng(semente), fim = [], pior = [];
    for (let v = 0; v < vezes; v++) { let s = 0, topo = 0, q = 0; for (let i = 0; i < ops; i++) { s += umaOperacao(r, segura) * risco; topo = Math.max(topo, s); q = Math.max(q, topo - s); } fim.push(s); pior.push(q); }
    const parte = (v, f) => v.filter(f).length / v.length;
    return { positivo: parte(fim, (x) => x > 0), perde1000: parte(fim, (x) => x <= -1000), perde2000: parte(fim, (x) => x <= -2000), queda2000: parte(pior, (x) => x >= 2000), pior: Math.min(...fim) };
  };
  return { com: calc(false), sem: calc(true) };
}
/** Uma fila de operações para o gráfico: a mesma semente para os dois jeitos. */
function fila({ ops = 120, risco = 100, semente = 4 } = {}) {
  const f = (segura) => { const r = rng(semente); let s = 0; return [0, ...Array.from({ length: ops }, () => (s += umaOperacao(r, segura) * risco))]; };
  return { com: f(false), sem: f(true) };
}

/** Contas que caem 30% do topo quando cada decisão abre `juntas` posições do mesmo risco. Com `iguais`, todas ganham ou perdem juntas. */
function quedaEmBloco({ juntas = 3, iguais = false, risco = 0.01, acerto = 0.4, alvo = 2, n = 201, queda = 0.2, vezes = 20000, semente = 17 } = {}) {
  const r = rng(semente); let bateu = 0;
  for (let v = 0; v < vezes; v++) {
    let s = 1, topo = 1;
    for (let i = 0; i < n / juntas; i++) { let q = 0, g = false; for (let j = 0; j < juntas; j++) { if (j === 0 || !iguais) g = r() < acerto; q += g ? alvo * risco : -risco; } s *= 1 + q; if (s > topo) topo = s; else if (s <= topo * (1 - queda)) { bateu++; break; } }
  }
  return bateu / vezes;
}
/** Chance exata de n operações terminarem com resultado negativo. */
function chanceNegativo(n, acerto, alvo) {
  let p = (1 - acerto) ** n, soma = 0;
  for (let k = 0; k <= n; k++) { if (k * alvo - (n - k) < -1e-9) soma += p; p *= ((n - k) / (k + 1)) * (acerto / (1 - acerto)); }
  return soma;
}

/* Gaps de abertura: abertura de hoje contra o fechamento de ontem.
 * Dias em que a ação passou a valer sem direito à bonificação em ações ficam fora: o preço cai porque há mais ações, sem perda.
 * GGBR4: 1 nova para 5, posição de 17/04/2024 (aviso da Gerdau na SEC). ITUB4: 10%, ex em 18/03/2025 (fato relevante); 3% em dezembro de 2025. */
const BONIFICACAO = { GGBR4: ['20240418'], ITUB4: ['20250318', '20251226'] };
const ehBonus = (t, d) => (BONIFICACAO[t] || []).includes(d);
const pregoes = (t) => B3[t].filter((x) => x[0] <= ATE);
function gaps(t) {
  const v = pregoes(t), g = v.slice(1).map((x, i) => ({ d: x[0], g: x[1] / v[i][4] - 1 })).filter((x) => !ehBonus(t, x.d)), a = g.map((x) => Math.abs(x.g)).sort((p, q) => p - q), n = a.length;
  const q = (f) => a[Math.floor(f * n)];
  return { n, med: q(0.5), p90: q(0.9), p99: q(0.99), mais2: a.filter((x) => x > 0.02).length, pior: g.reduce((m, x) => (x.g < m.g ? x : m)) };
}
function correlacao(a, b) {
  const ret = (t) => { const v = pregoes(t); return new Map(v.slice(1).map((x, i) => [x[0], x[4] / v[i][4] - 1]).filter(([d]) => !ehBonus(t, d))); };
  const A = ret(a), B = ret(b), d = [...A.keys()].filter((k) => B.has(k)), x = d.map((k) => A.get(k)), y = d.map((k) => B.get(k));
  const m = (v) => v.reduce((s, z) => s + z, 0) / v.length, mx = m(x), my = m(y);
  const c = x.reduce((s, z, i) => s + (z - mx) * (y[i] - my), 0), vx = x.reduce((s, z) => s + (z - mx) ** 2, 0), vy = y.reduce((s, z) => s + (z - my) ** 2, 0);
  return c / Math.sqrt(vx * vy);
}
module.exports = { rng, chanceSequencia, chanceQueda, curvas, umaOperacao, tiraStop, meses, fila, pregoes, gaps, quedaEmBloco, chanceNegativo, BONIFICACAO, correlacao, B3 };
