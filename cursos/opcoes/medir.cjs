'use strict';
/* Contas comuns às videoaulas do curso de Opções (v1777).
 * Cotação real: cursos/videoaulas/dados/opcoes-b3-dias.json (B3, fechamento de 5 pregões de dezembro de 2026).
 * Histórico: dados-publicos/curso-casos-b3.json. Sem cotação antiga de opção, o prêmio do passado é CALCULADO por Black-Scholes. */
const fs = require('node:fs'), path = require('node:path'), le = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, '../..', f), 'utf8'));
const DIAS = le('cursos/videoaulas/dados/opcoes-b3-dias.json'), H = le('dados-publicos/curso-casos-b3.json').ativos, ATIVOS = ['PETR4', 'VALE3', 'ITUB4', 'GGBR4', 'WEGE3', 'BOVA11'];
const R = Math.log(1.1365); /* Selic de 13,65% ao ano, a mesma do curso */
/* bonificações: o preço antes da data é dividido pelo fator */
const AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
const serie = (a) => H[a].map((x) => { let f = 1; for (const [d, k] of AJ[a] || []) if (x[0] < d) f *= k; return { d: x[0], a: x[1] / f, x: x[2] / f, n: x[3] / f, c: x[4] / f }; });
const N = (x) => { const t = 1 / (1 + 0.2316419 * Math.abs(x)), p = 0.3989422804014327 * Math.exp((-x * x) / 2) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return x > 0 ? 1 - p : p; };
/* d = pregões até o vencimento, s = volatilidade anual (0.30), tp = 'C' ou 'P' */
function bs(S, K, d, s, tp) {
  const T = d / 252, q = s * Math.sqrt(T), a = (Math.log(S / K) + (R + (s * s) / 2) * T) / q, b = a - q, df = Math.exp(-R * T), f = Math.exp((-a * a) / 2) / Math.sqrt(2 * Math.PI), c = tp === 'C';
  return { p: c ? S * N(a) - K * df * N(b) : K * df * N(-b) - S * N(-a), delta: c ? N(a) : N(a) - 1, gama: f / (S * q), vega: (S * f * Math.sqrt(T)) / 100, teta: (-(S * f * s) / (2 * Math.sqrt(T)) + (c ? -R * K * df * N(b) : R * K * df * N(-b))) / 252, chance: c ? N(b) : N(-b) };
}
const iv = (P, S, K, d, tp) => { let a = 0.001, b = 5; for (let i = 0; i < 100; i++) { const m = (a + b) / 2; if (bs(S, K, d, m, tp).p > P) b = m; else a = m; } return a; };
const media = (v) => v.reduce((a, b) => a + b, 0) / v.length, desvio = (v) => { const m = media(v); return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1)); }, mediana = (v) => { const o = [...v].sort((a, b) => a - b), n = o.length; return n % 2 ? o[(n - 1) / 2] : (o[n / 2 - 1] + o[n / 2]) / 2; };
/* volatilidade anual dos n retornos que terminam no pregão i, inclusive */
const hv = (s, i, n = 21) => desvio(Array.from({ length: n }, (_, j) => Math.log(s[i - j].c / s[i - j - 1].c))) * Math.sqrt(252);
/* uma entrada a cada `prazo` pregões, sem sobrepor, em cada ativo; S = 100 na entrada, F = preço no vencimento em base 100, v = volatilidade dos 21 pregões anteriores */
const entradas = (prazo = 15, ativos = ATIVOS) => ativos.flatMap((a) => { const s = serie(a), r = []; for (let i = 21; i + prazo < s.length; i += prazo) { const k = 100 / s[i].c; r.push({ a, d: s[i].d, fim: s[i + prazo].d, v: hv(s, i), F: s[i + prazo].c * k, dias: s.slice(i + 1, i + prazo + 1).map((x) => ({ a: x.a * k, x: x.x * k, n: x.n * k, c: x.c * k })) }); } return r; });
/* cadeia real: series do dia já com nome nos campos. O exercício muda com o dividendo (PETR4 em 22/12/2026): leia k no dia. */
const cadeia = (a, d) => ({ spot: DIAS.dias[a][d].spot, series: DIAS.dias[a][d].s.map(([c, t, k, v, n, u, b, o]) => ({ c, t, k, v, n, u, b, a: o })) });
const opcao = (a, d, c) => cadeia(a, d).series.find((x) => x.c === c) || null, historia = (a, c) => Object.keys(DIAS.dias[a]).map((d) => ({ d, spot: DIAS.dias[a][d].spot, ...(opcao(a, d, c) || {}) }));
/* pregões depois de `de` até `ate`: sem 24, 25 e 31/12, 1/1 e carnaval (8 e 9/2/2027) */
const FECHADA = new Set(['2026-12-24', '2026-12-25', '2026-12-31', '2027-01-01', '2027-02-08', '2027-02-09']);
const pregoes = (de, ate) => { let n = 0; for (let t = Date.parse(de) + 864e5; t <= Date.parse(ate); t += 864e5) { const w = new Date(t).getUTCDay(), i = new Date(t).toISOString().slice(0, 10); if (w && w < 6 && !FECHADA.has(i)) n++; } return n; };
module.exports = { DIAS, H, ATIVOS, R, N, serie, bs, iv, hv, media, mediana, desvio, entradas, cadeia, opcao, historia, pregoes };
