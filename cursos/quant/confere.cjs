'use strict';
/* Curso de Análise quantitativa: contas sobre dados-publicos/curso-casos-b3.json (pregões até 18/12/2026)
 * e conferência de cada número do texto. graficos.cjs usa as mesmas funções.
 * Uso: node cursos/quant/confere.cjs */
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert');
const RAIZ = path.join(__dirname, '..', '..');
const FIM = '20261218', INICIO = 50, SEMENTE = 20261218;
const BRUTO = JSON.parse(fs.readFileSync(path.join(RAIZ, 'dados-publicos/curso-casos-b3.json'), 'utf8')).ativos;
const ATIVOS = ['PETR4', 'VALE3', 'ITUB4', 'GGBR4', 'WEGE3', 'BOVA11'];
/* Bonificações em ações: preços anteriores à data ex são divididos pelo fator. Dividendos NÃO são ajustados. */
const EVENTOS = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
const D = {};
for (const a of ATIVOS) D[a] = BRUTO[a].filter((x) => x[0] <= FIM).map(([d, o, h, l, c]) => {
  let f = 1; for (const [ex, q] of EVENTOS[a] || []) if (d < ex) f *= q;
  return { d, o: o / f, h: h / f, l: l / f, c: c / f };
});
const N = D.PETR4.length;
for (const a of ATIVOS) { assert.equal(D[a].length, N); D[a].forEach((x, i) => assert.equal(x.d, D.PETR4[i].d)); }

/* ---------- estatística ---------- */
const soma = (v) => v.reduce((a, b) => a + b, 0), media = (v) => soma(v) / v.length;
const desvio = (v) => { const m = media(v); return Math.sqrt(soma(v.map((x) => (x - m) ** 2)) / (v.length - 1)); };
const erroPadrao = (v) => desvio(v) / Math.sqrt(v.length);
const curtose = (v) => { const m = media(v), s2 = soma(v.map((x) => (x - m) ** 2)) / v.length; return soma(v.map((x) => (x - m) ** 4)) / v.length / s2 ** 2; };
const correl = (x, y) => { const a = media(x), b = media(y); let n = 0, p = 0, q = 0; x.forEach((v, i) => { n += (v - a) * (y[i] - b); p += (v - a) ** 2; q += (y[i] - b) ** 2; }); return n / Math.sqrt(p * q); };
const beta = (x, m) => correl(x, m) * desvio(x) / desvio(m);
const mediana = (v) => { const s = [...v].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const percentil = (v, p) => { const s = [...v].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))]; };
function sorte(semente = SEMENTE) { let a = semente >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const ret = (a) => D[a].slice(1).map((x, i) => x.c / D[a][i].c - 1);

/* ---------- regras ---------- */
const mm = (a, i, n) => { let s = 0; for (let j = i - n + 1; j <= i; j++) s += D[a][j].c; return s / n; };
const maxAnt = (a, i, n) => { let m = -Infinity; for (let j = i - n; j < i; j++) m = Math.max(m, D[a][j].h); return m; };
const minAnt = (a, i, n) => { let m = Infinity; for (let j = i - n; j < i; j++) m = Math.min(m, D[a][j].l); return m; };
const tendencia = (n = 50) => ({ entra: (a, i) => D[a][i].c > mm(a, i, n), sai: (a, i) => D[a][i].c < mm(a, i, n) });
const volta = (q = 3) => ({ entra: (a, i) => { for (let j = 0; j < q; j++) if (!(D[a][i - j].c < D[a][i - j - 1].c)) return false; return true; }, sai: (a, i) => D[a][i].c > mm(a, i, 5) });
const rompe = (n = 20, s = 10) => ({ entra: (a, i) => D[a][i].c > maxAnt(a, i, n), sai: (a, i) => D[a][i].c < minAnt(a, i, s) });

/** Só compra. Sinal no fechamento de i, execução em i+atraso no preço `em` ('o' ou 'c'). custo = fração por operação completa.
 *  Posição aberta no fim é marcada no último fechamento. Devolve operações e retorno diário do ativo. */
function testar(a, regra, { ini = INICIO, fim = N - 1, custo = 0, atraso = 1, em = 'o' } = {}) {
  const k = D[a], ops = [], dia = new Array(N).fill(0); let pos = null;
  const fecha = (j, px, aberta) => { ops.push({ a, i: pos.i, j, e: pos.px, s: px, r: px / pos.px - 1 - custo, dias: j - pos.i, aberta }); pos = null; };
  for (let i = ini; i <= fim; i++) {
    const sinal = i - atraso; let saiu = false, entrou = false;
    if (sinal >= ini) {
      if (pos && sinal >= pos.i && regra.sai(a, sinal)) { const px = k[i][em]; dia[i] += px / k[i - 1].c - 1 - custo / 2; fecha(i, px); saiu = true; }
      else if (!pos && regra.entra(a, sinal)) { pos = { i, px: k[i][em] }; dia[i] += (em === 'o' ? k[i].c / k[i].o - 1 : 0) - custo / 2; entrou = true; }
    }
    if (pos && !entrou && !saiu) dia[i] += k[i].c / k[i - 1].c - 1;
  }
  if (pos) { dia[fim] -= custo / 2; fecha(fim, k[fim].c, true); }
  return { ops, dia: dia.slice(ini + 1, fim + 1) };
}
const carteira = (series) => series[0].map((_, i) => media(series.map((s) => s[i])));
const curva = (dia) => { let v = 1; return dia.map((r) => (v *= 1 + r)); };
function quedaMax(c) { let topo = 1, q = 0; for (const v of c) { topo = Math.max(topo, v); q = Math.min(q, v / topo - 1); } return q; }
const sharpe = (dia) => (desvio(dia) ? media(dia) / desvio(dia) * Math.sqrt(252) : 0);
function metricas(ops) {
  const g = ops.filter((o) => o.r > 0).map((o) => o.r), p = ops.filter((o) => o.r <= 0).map((o) => o.r), r = ops.map((o) => o.r);
  return { n: ops.length, ganhos: g.length, acerto: g.length / ops.length, ganho: g.length ? media(g) : 0, perda: p.length ? media(p) : 0, fator: soma(g) / -soma(p), media: media(r), mediana: mediana(r), soma: soma(r), dias: media(ops.map((o) => o.dias)) };
}
function sistema(regra, opt = {}) {
  const t = ATIVOS.map((a) => testar(a, regra, opt)), ops = t.flatMap((x) => x.ops), dia = carteira(t.map((x) => x.dia)), c = curva(dia);
  return { porAtivo: t, ops, dia, curva: c, total: c.at(-1) - 1, queda: quedaMax(c), sharpe: sharpe(dia), vol: desvio(dia) * Math.sqrt(252), exposto: soma(ops.map((o) => o.dias)) / (ATIVOS.length * dia.length), ...metricas(ops) };
}
function segurar(opt = {}) { return sistema({ entra: () => true, sai: () => false }, opt); }

/* ---------- sorteios (semente fixa) ---------- */
const reamostra = (v, rnd) => v.map(() => v[Math.floor(rnd() * v.length)]);
function bootstrap(v, n = 10000, semente = SEMENTE) { const rnd = sorte(semente); return Array.from({ length: n }, () => media(reamostra(v, rnd))); }
/** Entradas em dias sorteados do mesmo ativo, com a mesma duração de cada operação: média por operação em cada rodada. */
function entradasSorteadas(ops, custo, n = 10000, semente = SEMENTE) {
  const rnd = sorte(semente);
  return Array.from({ length: n }, () => soma(ops.map((q) => { const i = INICIO + 1 + Math.floor(rnd() * (N - q.dias - INICIO - 1)); const k = D[q.a]; const s = q.dias ? k[i + q.dias].o : k[i].c; return s / k[i].o - 1 - custo; })) / ops.length);
}
/** 200 regras sem nenhuma informação: fora da operação, entra com chance 1 em 10; segura h pregões (h sorteado por regra). */
function sorteadas(quantas = 200, semente = SEMENTE, custo = 0.001) {
  const rnd = sorte(semente), meio = 395;
  return Array.from({ length: quantas }, (_, n) => {
    const h = 2 + Math.floor(rnd() * 29);
    const sinais = Object.fromEntries(ATIVOS.map((a) => [a, Array.from({ length: N }, () => rnd() < 0.1)]));
    const regra = () => { let entrou = 0; return { entra: (a, i) => { if (sinais[a][i]) { entrou = i; return true; } return false; }, sai: (a, i) => i - entrou >= h }; };
    const rodar = (ini, fim) => { const t = ATIVOS.map((a) => testar(a, regra(), { ini, fim, custo })), dia = carteira(t.map((x) => x.dia)); return { sharpe: sharpe(dia), total: curva(dia).at(-1) - 1, n: soma(t.map((x) => x.ops.length)) }; };
    return { n: n + 1, h, a: rodar(INICIO, meio), b: rodar(meio, N - 1), tudo: rodar(INICIO, N - 1) };
  });
}
/* ---------- walk-forward ---------- */
const GRADE = []; for (const n of [5, 10, 20, 30, 40, 55, 70, 100]) for (const s of [5, 10, 20]) GRADE.push([n, s]);
const JANELAS = [[100, 351, 481], [230, 481, 611], [360, 611, 741]]; /* início do treino, fim do treino, fim do teste */
function walkforward(regraDe = (p) => rompe(...p), grade = GRADE) {
  const rodar = (p, ini, fim) => sistema(regraDe(p), { ini, fim, custo: 0.001 });
  const blocos = JANELAS.map(([a, b, c]) => {
    const treino = grade.map((p) => ({ p, m: rodar(p, a, b) })).sort((x, y) => y.m.sharpe - x.m.sharpe);
    const teste = grade.map((p) => ({ p, m: rodar(p, b, c) }));
    const escolhido = teste.find((q) => q.p === treino[0].p);
    const posicao = 1 + teste.filter((q) => q.m.sharpe > escolhido.m.sharpe).length;
    return { a, b, c, p: treino[0].p, treino: treino[0].m, teste: escolhido.m, posicao, medianaTeste: mediana(teste.map((q) => q.m.total)) };
  });
  const dia = blocos.flatMap((q) => q.teste.dia), c = curva(dia);
  return { blocos, dia, curva: c, total: c.at(-1) - 1, queda: quedaMax(c), sharpe: sharpe(dia) };
}
/* ---------- Monte Carlo ---------- */
function embaralha(v, rnd) { const s = [...v]; for (let i = s.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [s[i], s[j]] = [s[j], s[i]]; } return s; }
function maiorSequencia(v) { let m = 0, s = 0; for (const x of v) { s = x <= 0 ? s + 1 : 0; m = Math.max(m, s); } return m; }
/** f = fração do capital em cada operação, uma depois da outra. modo 'ordem' embaralha; 'sorteio' sorteia com reposição. */
function monteCarlo(rs, f, modo = 'sorteio', n = 10000, semente = SEMENTE) {
  const rnd = sorte(semente), fim = [], queda = [], seq = [];
  for (let q = 0; q < n; q++) { const s = modo === 'ordem' ? embaralha(rs, rnd) : reamostra(rs, rnd), c = curva(s.map((r) => f * r)); fim.push(c.at(-1) - 1); queda.push(quedaMax(c)); seq.push(maiorSequencia(s)); }
  return { fim, queda, seq };
}

/* ---------- CDI (Banco Central, via dados-publicos/rf-series.json) ---------- */
const CDI = JSON.parse(fs.readFileSync(path.join(RAIZ, 'dados-publicos/rf-series.json'), 'utf8')).cdi;
function cdiDia(d) { const t = Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6)) / 1000 + 43200; let v = CDI[0][1]; for (const [ts, r] of CDI) { if (ts <= t) v = r; else break; } return (1 + v / 100) ** (1 / 252) - 1; }
/** Resultado do sistema se a parte parada do capital rendesse CDI (aproximação, sem imposto). */
function comCDI(s) {
  const dia = s.dia.map((r, k) => { const i = INICIO + 1 + k, usados = s.ops.filter((o) => i >= o.i && i < o.j).length; return r + (1 - usados / ATIVOS.length) * cdiDia(D.PETR4[i].d); });
  return curva(dia).at(-1) - 1;
}
const cdiPeriodo = () => D.PETR4.slice(INICIO + 1).reduce((v, x) => v * (1 + cdiDia(x.d)), 1) - 1;

/* ---------- acréscimos da revisão v1690 ---------- */
const produto = (v) => v.reduce((q, r) => q * (1 + r), 1) - 1;
/** Intervalo de Wilson para uma taxa: mais exato que a fórmula simples em amostra pequena. */
const wilson = (k, n, z = 1.96) => { const p = k / n, d = 1 + z * z / n, c = (p + z * z / 2 / n) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / 4 / n / n) / d; return [c - h, c + h]; };
/** Chance de aparecer ao menos uma sequência de k perdas em n operações independentes, com chance q de perder. */
function chanceSequencia(n, q, k) { let st = new Array(k).fill(0), ja = 0; st[0] = 1; for (let t = 0; t < n; t++) { const ns = new Array(k).fill(0); ns[0] = soma(st) * (1 - q); for (let i = 0; i < k - 1; i++) ns[i + 1] = st[i] * q; ja += st[k - 1] * q; st = ns; } return ja; }
/** Volatilidade que dá mais peso ao recente: 94% do valor de ontem e 6% do quadrado do último retorno. Devolve o desvio conhecido ANTES de cada pregão. */
function volRecente(a, w = 0.94) { const r = ret(a), v = []; let q = soma(r.slice(0, 63).map((x) => x * x)) / 63; for (const x of r) { v.push(Math.sqrt(q)); q = w * q + (1 - w) * x * x; } v.push(Math.sqrt(q)); return v; }
/** Saída impossível: vende na maior máxima da operação. Média e acerto. */
function saidaPerfeita(ops, custo = 0.001) { const r = ops.map((o) => { let m = 0; for (let t = o.i; t < Math.max(o.j, o.i + 1); t++) m = Math.max(m, D[o.a][t].h); return m / o.e - 1 - custo; }); return { media: media(r), acerto: r.filter((x) => x > 0).length / r.length }; }
/** Um sexto para cada ativo no primeiro dia, sem reequilibrar nunca mais. */
const semRebalancear = (s) => media(s.porAtivo.map((t) => produto(t.dia)));
/** Todas as entradas empurradas pelo mesmo número de pregões (mantém as entradas agrupadas). Fração das posições em que a média iguala ou supera a real. */
function deslocadas(ops, custo = 0.001) {
  const real = media(ops.map((o) => o.r)), n = N - INICIO - 1, m = [];
  for (let d = 1; d < n; d++) { const v = []; for (const o of ops) { const i = INICIO + 1 + (o.i - INICIO - 1 + d) % n, k = D[o.a]; if (i + o.dias > N - 1) continue; v.push((o.dias ? k[i + o.dias].o : k[i].c) / k[i].o - 1 - custo); } m.push(media(v)); }
  return { media: media(m), p: m.filter((x) => x >= real).length / m.length };
}
/** Reamostra blocos de 21 pregões do resultado diário da carteira: mantém as posições simultâneas e os dias ruins em fila. */
function blocos(dia, n = 10000, tam = 21, semente = SEMENTE) {
  const rnd = sorte(semente), fim = [], queda = [];
  for (let q = 0; q < n; q++) { const s = []; while (s.length < dia.length) { const p = Math.floor(rnd() * dia.length); for (let h = 0; h < tam && s.length < dia.length; h++) s.push(dia[(p + h) % dia.length]); } const c = curva(s); fim.push(c.at(-1) - 1); queda.push(quedaMax(c)); }
  return { fim, queda };
}
const abertas = (s) => s.dia.map((_, k) => { const i = INICIO + 1 + k; return s.ops.filter((o) => i >= o.i && (i < o.j || (o.aberta && i === o.j))).length; });
/** Retorno diário acima do CDI, com o caixa parado rendendo CDI. */
const excesso = (s) => { const u = abertas(s); return s.dia.map((r, k) => r - u[k] / ATIVOS.length * cdiDia(D.PETR4[INICIO + 1 + k].d)); };
/** Volatilidade anual esperada com n ações iguais, usando a variância média e a covariância média das cinco. */
function volN(n) { const r = ATIVOS.slice(0, 5).map(ret), v = media(r.map((x) => desvio(x) ** 2)), c = []; for (let i = 0; i < 5; i++) for (let j = 0; j < i; j++) c.push(correl(r[i], r[j]) * desvio(r[i]) * desvio(r[j])); return Math.sqrt((v / n + (1 - 1 / n) * media(c)) * 252); }

module.exports = { produto, wilson, chanceSequencia, volRecente, saidaPerfeita, semRebalancear, deslocadas, blocos, abertas, excesso, volN, conferir: () => conferir(), cdiDia, comCDI, cdiPeriodo, reamostra, bootstrap, entradasSorteadas, sorteadas, walkforward, GRADE, JANELAS, embaralha, maiorSequencia, monteCarlo, D, N, ATIVOS, EVENTOS, INICIO, soma, media, desvio, erroPadrao, curtose, correl, beta, mediana, percentil, sorte, ret, mm, maxAnt, minAnt, tendencia, volta, rompe, testar, sistema, segurar, carteira, curva, quedaMax, sharpe, metricas };

/* ====================================================================== conferência do texto */
function conferir() {
  const Q = module.exports, G = require('./graficos.cjs'), TXT = {};
  for (const f of fs.readdirSync(__dirname).filter((x) => x.endsWith('.md'))) TXT[f.replace('.md', '')] = fs.readFileSync(path.join(__dirname, f), 'utf8');
  let feitas = 0; const falhas = [];
  const tem = (cap, ...trechos) => { for (const t of trechos) { if (!TXT[cap].includes(t)) falhas.push(cap + ": " + t); feitas++; } };
  const perto = (a, b, tol = 1e-9) => { assert.ok(Math.abs(a - b) <= tol, a + ' ≠ ' + b); feitas++; };
  const br = (v, d = 1) => { const s = Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }); return (v < 0 && +Math.abs(v).toFixed(d) !== 0 ? '−' : '') + s; };
  const sn = (v, d = 1) => (+v.toFixed(d) > 0 ? '+' : '') + br(v, d);
  const p = (v, d = 1) => br(100 * v, d) + '%', ps = (v, d = 1) => sn(100 * v, d) + '%', dt = (d) => d.slice(6) + '/' + d.slice(4, 6) + '/' + d.slice(0, 4);
  const R = { t: sistema(tendencia(50), { custo: 0.001 }), v: sistema(volta(3), { custo: 0.001 }), r: sistema(rompe(20, 10), { custo: 0.001 }), bh: segurar({ custo: 0.001 }) };
  const rets = ATIVOS.map(ret), K = ['t', 'v', 'r'];
  assert.equal(N, 742); assert.equal(rets[0].length, 741); tem('01', '02/01/2024 a 18/12/2026', '742 pregões', '741 variações');
  assert.equal(D.PETR4[INICIO + 1].d, '20240315');

  /* cap. 1 */
  const alta = rets.map((r) => r.filter((x) => x > 0).length);
  ATIVOS.forEach((a, i) => tem('01', `| ${a} | ${alta[i]} | 741 | ${p(alta[i] / 741)} |`));
  const moeda = (() => { const rnd = sorte(); let hi = 0, lo = 0; for (let k = 0; k < 1000; k++) { let w = 0; for (let j = 0; j < 20; j++) if (rnd() < 0.5) w++; if (w >= 13) hi++; if (w <= 7) lo++; } return [hi, lo]; })();
  tem('01', `Em ${moeda[0]} das mil séries`, `Em ${moeda[1]} séries saíram 7`);
  const comb = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return r; };
  tem('01', p([13, 14, 15, 16, 17, 18, 19, 20].reduce((s, k) => s + comb(20, k), 0) / 2 ** 20));
  const margem = (q, n) => 1.96 * Math.sqrt(q * (1 - q) / n);
  for (const n of [20, 50, 100, 200, 400, 1000]) tem('01', `| ${br(n, 0)} | ± ${br(100 * margem(0.5, n))} pontos |`);
  tem('01', `margem em torno de 50% é de ${br(100 * margem(0.5, 741))} pontos`, `${br(50 - 100 * margem(0.5, 741))}% a ${br(50 + 100 * margem(0.5, 741))}%`);
  perto(0.6 - margem(0.6, 20), 0.385, 5e-4); perto(0.6 + margem(0.6, 20), 0.815, 5e-4);
  const apos = rets.map((r) => { let n = 0, u = 0; for (let i = 1; i < r.length; i++) if (r[i - 1] < 0) { n++; if (r[i] > 0) u++; } return [u, n]; });
  ATIVOS.forEach((a, i) => tem('01', `| ${a} | ${apos[i][0]} | ${apos[i][1]} | ${p(apos[i][0] / apos[i][1])} |`));
  const somaAlta = soma(alta); tem('01', `${br(somaAlta, 0)} dias de alta em 4.446 observações, ou ${p(somaAlta / 4446, 2)}`);
  for (const [k, n] of [['t', 'Tendência'], ['v', 'Volta à média'], ['r', 'Rompimento']]) tem('01', `| ${n} | ${R[k].ganhos} | ${R[k].n} | ${p(R[k].acerto)} ± ${br(100 * margem(R[k].acerto, R[k].n))} |`);
  perto(0.4 * 300 - 0.6 * 150, 30); perto(0.3 * 300 - 0.7 * 150, -15); perto(0.6 ** 5, 0.078, 5e-4);
  assert.equal(Math.ceil(0.25 * (1.96 / 0.05) ** 2), 385); assert.equal(Math.ceil(0.25 * (1.96 / 0.03) ** 2), 1068); perto(margem(0.7, 10), 0.284, 1e-3); perto(0.45 ** 3, 0.091, 5e-4); perto(0.6 * 100 - 0.4 * 200, -20);

  /* cap. 2 */
  perto(40.8 / 40 - 1, 0.02); perto(40 / 40.8 - 1, -0.0196, 5e-5); perto(1.1 * 0.9, 0.99); perto(1.5 * 0.5, 0.75);
  for (const [q, v] of [[0.05, '5,3'], [0.1, '11,1'], [0.2, '25,0'], [0.5, '100,0']]) assert.equal(br(100 * (1 / (1 - q) - 1)), v);
  const bruto = (a, d) => BRUTO[a].find((x) => x[0] === d)[4];
  assert.equal(bruto('GGBR4', '20240417'), 22.51); assert.equal(bruto('GGBR4', '20240418'), 18.77); tem('02', 'tombo aparente de 16,6%', 'R$ 18,76', '0,1%');
  assert.equal(p(18.77 / 22.51 - 1), '−16,6%'); assert.equal(br(22.51 / 1.2, 2), '18,76'); assert.equal(p(18.77 / (22.51 / 1.2) - 1), '0,1%');
  assert.equal(EVENTOS.GGBR4[0][1], 1.2);
  const ex = [['50,00', 50], ['52,00', 52], ['49,40', 49.4], ['51,376', 51.376]].map((x) => x[1]), r3 = ex.slice(1).map((v, i) => 100 * (v / ex[i] - 1));
  [4, -5, 4].forEach((v, i) => perto(r3[i], v, 1e-9)); perto(media(r3), 1); perto(desvio(r3), Math.sqrt(27)); assert.equal(br(100 * (51.376 / 50 - 1), 2), '2,75');
  const m = rets.map(media), s = rets.map(desvio);
  ATIVOS.forEach((a, i) => tem('02', `| ${a} | ${br(100 * m[i], 3)}% | ${br(100 * s[i], 2)}% | ${p(s[i] * Math.sqrt(252))} |`));
  perto(m[0] - s[0] ** 2 / 2, 0.000101, 2e-6); assert.equal(br(100 * ((D.PETR4[741].c / D.PETR4[0].c) ** (1 / 741) - 1), 4), '0,0100');
  const ano = (i, y) => { const v = rets[i].filter((_, k) => D.PETR4[k + 1].d.startsWith(y)); return [v.reduce((q, x) => q * (1 + x), 1) - 1, desvio(v) * Math.sqrt(252)]; };
  for (const [y, rot] of [['2024', '2024'], ['2025', '2025'], ['2026', '2026 até 18/12']]) tem('02', `| ${rot} | ${ps(ano(5, y)[0])} | ${p(ano(5, y)[1])} |`);
  tem('02', `+${p(soma(rets[0]))}`, `só ${p(D.PETR4[741].c / D.PETR4[0].c - 1)}`, 'R$ 37,78 para R$ 40,69', `a soma deu ${p(soma(rets[1]))}`, `foi de ${p(-(D.VALE3[741].c / D.VALE3[0].c - 1))}`);
  const alem = (i, k) => rets[i].filter((x) => Math.abs(x - m[i]) > k * s[i]).length;
  assert.deepEqual(ATIVOS.map((_, i) => alem(i, 3)), [10, 10, 6, 5, 10, 5]); assert.deepEqual(ATIVOS.map((_, i) => alem(i, 4)), [5, 0, 3, 1, 6, 3]); feitas += 2;
  const b1 = 741 - alem(5, 1); tem('02', `${b1} dos 741 dias`, `ou ${br(100 * b1 / 741, 0)}%`);
  for (const [i, a] of [[5, 'BOVA11'], [2, 'ITUB4'], [4, 'WEGE3'], [0, 'PETR4']]) { const min = Math.min(...rets[i]); tem('02', `| ${a} | ${p(min)} | ${br((m[i] - min) / s[i])} |`); }
  assert.equal(D.BOVA11[rets[5].indexOf(Math.min(...rets[5])) + 1].d, '20261026'); assert.equal(D.BOVA11[rets[5].indexOf(Math.max(...rets[5])) + 1].d, '20261005');
  tem('02', `+${p(Math.max(...rets[5]))} no BOVA11`, p(-Math.min(...rets[5].filter((_, k) => D.PETR4[k + 1].d < '20261001'))).replace(/^/, '−'));
  for (const i of [1, 0, 2, 5]) tem('02', br(curtose(rets[i])));
  assert.equal(br(100 * curtose(rets[5]) / 100), '34,6'); perto(5000 * 0.2 * 4, 4000); perto(5000 * 1.2 * 0.8, 4800); perto(0.96 * 1.05 - 1, 0.008); perto(1 / 0.7 - 1, 0.429, 5e-4); perto(0.0005 - 0.02 ** 2 / 2, 0.0003);
  assert.equal(br(1.2 * Math.sqrt(252)), '19,0'); assert.equal(br(2 * Math.sqrt(252)), '31,7'); perto(20.4 / 20 - 1, 0.02);

  /* cap. 3 */
  const cinco = [800, -200, -200, -300, 900]; perto(media(cinco), 200); perto(desvio(cinco) ** 2, 355000, 1e-6); assert.equal(Math.round(desvio(cinco)), 596); assert.equal(Math.round(erroPadrao(cinco)), 266); assert.equal(Math.round(1.96 * erroPadrao(cinco)), 522);
  perto(media([900, 900, -200, 800, -300]), 420); perto(media([-300, -200, -200, -300, 800]), -40);
  const op = K.map((k) => R[k].ops.map((o) => o.r)), nomes = ['Tendência', 'Volta à média', 'Rompimento'];
  op.forEach((v, i) => { const e = 1.96 * erroPadrao(v), mu = media(v); tem('03', `| ${nomes[i]} | ${v.length} | ${ps(mu, 2)} | ${ps(mu - e, 2)} a ${ps(mu + e, 2)} |`); });
  tem('03', `de ${p(desvio(op[2]))} por operação, contra ${p(desvio(op[1]))}`);
  assert.equal(Math.round((1.96 * desvio(op[2]) / media(op[2])) ** 2 / 10) * 10, 180); tem('03', 'perto de 180 operações', '1,96 × 11,88 ÷ 1,74');
  const boot = op.map((v) => bootstrap(v));
  const lado = [boot[0].filter((x) => x <= 0).length / 1e4, boot[1].filter((x) => x >= 0).length / 1e4, boot[2].filter((x) => x <= 0).length / 1e4];
  boot.forEach((b, i) => tem('03', `| ${nomes[i]} | ${ps(percentil(b, 0.025), 2)} a ${ps(percentil(b, 0.975), 2)} | ${br(100 * lado[i], 0)}% ${i === 1 ? 'positivas' : 'negativas'} ou zero |`));
  const al = K.map((k) => entradasSorteadas(R[k].ops, 0.001));
  al.forEach((a, i) => { const mu = media(op[i]); tem('03', `| ${nomes[i]} | ${ps(mu, 2)} | ${ps(media(a), 2)} | ${br(100 * a.filter((x) => x >= mu).length / 1e4, 0)}% |`); });
  tem('03', `em média ${p(media(al[2]), 2)} por operação`, `Em ${br(al[2].filter((x) => x >= media(op[2])).length / 100, 0)} de cada 100`);
  const ord = [...op[2]].sort((a, b) => b - a);
  tem('03', `| Todas as 64 | ${ps(media(ord), 2)} |`, `| Sem a melhor | ${ps(media(ord.slice(1)), 2)} |`, `| Sem as 3 melhores | ${ps(media(ord.slice(3)), 2)} |`, `| Sem as 5 melhores | ${ps(media(ord.slice(5)), 2)} |`);
  perto(250 / Math.sqrt(100), 25); assert.equal(Math.ceil((1.96 * 250 / 30) ** 2), 267); perto(1 - 0.95 ** 20, 0.64, 5e-3); perto(0.05 / 8, 0.00625); perto(0.05 / 40, 0.00125);
  perto(1.5 - 1.96, -0.46); perto(1.5 + 1.96, 3.46);

  /* cap. 4 */
  const brinquedo = [[10, 10.5, 9.9, 10.2], [10.2, 10.8, 10.1, 10.4], [10.4, 10.6, 10.2, 10.3], [10.5, 11.1, 10.4, 11], [11.1, 11.6, 11, 11.5], [11.4, 11.5, 10.9, 10.95], [10.9, 11, 10.6, 10.7]];
  assert.ok(brinquedo[3][3] > Math.max(brinquedo[0][1], brinquedo[1][1], brinquedo[2][1]));
  const minB = (i) => Math.min(brinquedo[i - 1][2], brinquedo[i - 2][2]); assert.ok(brinquedo[4][3] >= minB(4) && brinquedo[5][3] >= minB(5) && brinquedo[6][3] < minB(6)); feitas += 2;
  assert.equal(p(10.65 / 11.1 - 1, 2), '−4,05%'); assert.equal(p(10.7 / 11 - 1, 2), '−2,73%'); assert.equal(p(11.3 / 11.1 - 1, 2), '1,80%');
  const i14 = D.PETR4.findIndex((x) => x.d === '20260114'), o = R.r.ops.find((q) => q.a === 'PETR4' && q.i === i14 + 1);
  assert.equal(D.PETR4[i14].c, 31.99); assert.equal(maxAnt('PETR4', i14, 20), 31.9); assert.equal(o.e, 31.5); assert.equal(o.s, 46.39); assert.equal(D.PETR4[o.j].d, '20260508'); assert.equal(o.dias, 76);
  assert.equal(D.PETR4[o.j - 1].c, 46.22); assert.equal(minAnt('PETR4', o.j - 1, 10), 46.45); assert.equal(p(46.39 / 31.5 - 1, 2), '47,27%'); assert.equal(p(o.r, 2), '47,17%');
  const exec = K.map((k, i) => [{ atraso: 0, em: 'c' }, { atraso: 1, em: 'o' }, { atraso: 1, em: 'c' }].map((q) => sistema([tendencia(50), volta(3), rompe(20, 10)][i], q).total));
  exec.forEach((v, i) => tem('04', `| ${nomes[i]} | ${v.map((x) => ps(x)).join(' | ')} |`));
  tem('04', `soma das 64 operações é +${br(100 * soma(op[2]), 0)}%`, `cresceu ${p(R.r.total)}`, `rendeu ${p(R.bh.total)}, com queda máxima de ${p(-R.bh.queda)}`, `cerca de ${br(100 * cdiPeriodo(), 0)}%`);
  perto(27 / 25.5 - 1 - 0.001, 0.0578, 5e-5); perto(27 / 25 - 1 - 0.001, 0.079);

  /* cap. 5 */
  const niveis = [['0%', 0], ['0,10%', 0.001], ['0,20%', 0.002], ['0,50%', 0.005]], regras = [tendencia(50), volta(3), rompe(20, 10)];
  for (const [rot, c] of niveis) tem('05', `| ${rot} | ${regras.map((g) => ps(sistema(g, { custo: c }).total)).join(' | ')} |`);
  regras.forEach((g, i) => { const b = sistema(g); tem('05', `| ${nomes[i]} | ${b.n} | ${ps(b.media, 2)} |`); });
  tem('05', `${p(218 * 0.001 / 6)} do capital`, `× 1/6 = ${p(64 * 0.001 / 6)}`);
  const custoWin = 10 * 0.2 * 4 + 4 * 0.5; perto(custoWin, 10);
  for (const [pts, ac] of [[50, '62,5%'], [200, '53,1%']]) { const g = pts * 0.2 * 4 - custoWin, q = pts * 0.2 * 4 + custoWin; tem('05', `| ${pts} pontos | R$ ${g} | R$ ${q} | ${ac} |`); assert.equal(p(q / (g + q)), ac); }
  perto(8000 * 0.0003 + 8200 * 0.0003, 4.86, 1e-9); perto(90 / 160, 0.5625); perto(150 * 0.002 * 0.5, 0.15); perto((10000 - 6000) * 0.15, 600); perto(0.02 / 40, 0.0005);

  /* cap. 6 */
  const esp = regras.map((g) => sistema(g, { custo: 0.001, atraso: 0, em: 'o' }));
  esp.forEach((e, i) => tem('06', `| ${nomes[i]} | ${ps(R[K[i]].total)} | ${ps(e.total)} |`));
  tem('06', `de ${p(R.t.acerto)} para ${p(esp[0].acerto)}`);
  const porAtivo = (k) => R[k].porAtivo.map((t) => curva(t.dia).at(-1) - 1);
  tem('06', `de ${ps(porAtivo('r')[0])} na PETR4 e de ${ps(porAtivo('r')[2])} no ITUB4`);
  const so = sorteadas(), sh = so.map((q) => q.tudo.sharpe), camp = [...so].sort((a, b) => b.tudo.sharpe - a.tudo.sharpe)[0];
  tem('06', `${so.filter((q) => q.tudo.total > 0).length} das 200 ganharam`, `${sh.filter((x) => x >= 0.5).length} tiveram`, `Sharpe ${br(camp.tudo.sharpe, 2)} e rendeu ${p(camp.tudo.total)}`,
    `${sh.filter((x) => x > R.r.sharpe).length} superaram o Sharpe do nosso rompimento, de ${br(R.r.sharpe, 2)}`, `${sh.filter((x) => x > R.t.sharpe).length} superaram o da tendência, de ${br(R.t.sharpe, 2)}`, `regra número ${camp.n}`, `${camp.tudo.n} operações`, `segurar ${camp.h} pregões`);
  assert.ok(sh.filter((x) => x > R.v.sharpe).length && camp.tudo.sharpe > Math.max(R.t.sharpe, R.v.sharpe, R.r.sharpe));
  assert.equal(D.PETR4[395].d, '20250731'); assert.equal(D.PETR4[396].d, '20250801');
  const topo = [...so].sort((a, b) => b.a.sharpe - a.a.sharpe).slice(0, 5);
  for (const q of topo) tem('06', `| nº ${q.n} | ${br(q.a.sharpe, 2)} | ${br(q.b.sharpe, 2)} | ${1 + so.filter((y) => y.b.sharpe > q.b.sharpe).length}ª |`);
  tem('06', `foi de ${br(correl(so.map((q) => q.a.sharpe), so.map((q) => q.b.sharpe)), 2)}`, `de ${br(mediana(so.map((q) => q.a.sharpe)), 2)} na primeira metade e de ${br(mediana(so.map((q) => q.b.sharpe)), 2)} na segunda`);
  perto(1 - 0.99 ** 50, 0.395, 5e-4); perto(50 * 0.01, 0.5); perto(100 * 0.05, 5);

  /* cap. 7 */
  { const x = [2, -1, 1, -2], y = [1, -2, 2, -1]; perto(correl(x, y), 0.8); }
  const c2 = (i, j) => br(correl(rets[i], rets[j]), 2), ix = (a) => ATIVOS.indexOf(a);
  for (const par of ['ITUB4 BOVA11', 'VALE3 GGBR4', 'VALE3 BOVA11', 'PETR4 BOVA11', 'GGBR4 BOVA11', 'WEGE3 BOVA11', 'ITUB4 GGBR4', 'PETR4 ITUB4', 'PETR4 VALE3', 'PETR4 WEGE3']) { const [a, b] = par.split(' '); tem('07', `| ${a} e ${b} | ${c2(ix(a), ix(b))} |`); }
  const parMedio = (idx) => { const v = rets.slice(0, 5).map((r) => idx.map((i) => r[i])), c = []; for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) c.push(correl(v[i], v[j])); return media(c); };
  const todos = rets[0].map((_, i) => i); tem('07', `dos dez pares é ${br(parMedio(todos), 2)}`);
  for (const a of ['ITUB4', 'GGBR4', 'PETR4', 'VALE3', 'WEGE3']) tem('07', `| ${a} | ${br(beta(rets[ix(a)], rets[5]), 2)} |`);
  let mx = -1, fimMx; for (let e = 63; e <= 741; e++) { const c = parMedio(todos.slice(e - 63, e)); if (c > mx) { mx = c; fimMx = D.PETR4[e].d; } }
  assert.equal(br(mx, 2), '0,40'); assert.equal(fimMx, '20250603');
  ATIVOS.slice(0, 5).forEach((a, i) => tem('07', `| ${a} | ${['2024', '2025', '2026'].map((y) => { const idx = todos.filter((k) => D.PETR4[k + 1].d.startsWith(y)); return br(beta(idx.map((k) => rets[i][k]), idx.map((k) => rets[5][k])), 2); }).join(' | ')} |`));
  const d26 = todos.find((k) => D.PETR4[k + 1].d === '20261026');
  for (const a of ['BOVA11', 'ITUB4', 'PETR4', 'GGBR4', 'VALE3', 'WEGE3']) tem('07', `| ${a} | ${ps(rets[ix(a)][d26])} |`);
  const sem2 = todos.filter((k) => !['20261005', '20261026'].includes(D.PETR4[k + 1].d));
  const bt = (i, idx) => br(beta(idx.map((k) => rets[i][k]), idx.map((k) => rets[5][k])), 2);
  for (const i of [1, 3, 4]) tem('07', `de ${bt(i, todos)} para ${bt(i, sem2)}`);
  for (const [rho, v] of [[1, '2,00'], [0.5, '1,73'], [0.2, '1,55'], [0, '1,41'], [-1, '0,00']]) assert.equal(br(2 * Math.sqrt(0.5 + 0.5 * rho), 2), v);
  const vols = rets.slice(0, 5).map((r) => desvio(r) * Math.sqrt(252)), volC = desvio(todos.map((k) => media(rets.slice(0, 5).map((r) => r[k])))) * Math.sqrt(252);
  tem('07', `foi de ${p(media(vols))} ao ano`, `teve ${p(volC)}`, `de ${p(desvio(rets[5]) * Math.sqrt(252))}`);
  tem('07', `| Tendência e rompimento | ${br(correl(R.t.dia, R.r.dia), 2)} |`, `| Tendência e volta à média | ${br(correl(R.t.dia, R.v.dia), 2)} |`, `| Rompimento e volta à média | ${br(correl(R.r.dia, R.v.dia), 2)} |`);
  const tres = carteira([R.t.dia, R.v.dia, R.r.dia]), dois = carteira([R.t.dia, R.r.dia]), va = (d) => p(desvio(d) * Math.sqrt(252));
  tem('07', `deu ${p(curva(tres).at(-1) - 1)} de resultado`, `dos ${p(curva(dois).at(-1) - 1)} de juntar`, `de ${va(dois)} para ${va(tres)}`);
  perto(80000 * 0.6, 48000); perto(160000 * 0.2, 32000); perto(250 * 0.2 * 4, 200); perto(0.6 * 3 / 1.5, 1.2); perto(50000 * 1.04, 52000);

  /* cap. 8 */
  const lin = (rot, f) => tem('08', `| ${rot} | ${K.map((k) => f(R[k])).join(' | ')} |`);
  lin('Operações', (x) => String(x.n)); lin('Acerto', (x) => p(x.acerto)); lin('Ganho médio', (x) => ps(x.ganho, 2)); lin('Perda média', (x) => ps(x.perda, 2));
  lin('Fator de lucro', (x) => br(x.fator, 2)); lin('Resultado total', (x) => ps(x.total)); lin('Queda máxima', (x) => p(x.queda)); lin('Sharpe', (x) => br(x.sharpe, 2));
  lin('Volatilidade anual', (x) => p(x.vol)); lin('Capital em uso', (x) => br(100 * x.exposto, 0) + '%'); lin('Duração média', (x) => br(x.dias, 0) + ' dias');
  lin('Perdas seguidas', (x) => String(maiorSequencia([...x.ops].sort((a, b) => a.j - b.j).map((q) => q.r))));
  const pior = [...R.v.ops].sort((a, b) => a.r - b.r)[0]; assert.equal(pior.a, 'ITUB4'); assert.equal(D.ITUB4[pior.i].d, '20260422'); assert.equal(pior.dias, 16); tem('08', 'comprada em 22/04/2026', p(pior.r));
  const melhor = [...R.r.ops].sort((a, b) => b.r - a.r)[0]; assert.equal(melhor.a, 'VALE3'); tem('08', `de ${dt(D.VALE3[melhor.i].d)} a ${dt(D.VALE3[melhor.j].d)}, com ${ps(melhor.r)}`);
  tem('08', `| Resultado total | ${ps(R.bh.total)} | ${ps(R.r.total)} |`, `| Queda máxima | ${p(R.bh.queda)} | ${p(R.r.queda)} |`, `| Sharpe | ${br(R.bh.sharpe, 2)} | ${br(R.r.sharpe, 2)} |`, `cerca de ${p(cdiPeriodo())}`);
  K.forEach((k, i) => tem('08', `| ${nomes[i]} | ${ps(R[k].total)} | ${ps(comCDI(R[k]))} |`));
  assert.ok(K.every((k) => R[k].total < cdiPeriodo()) && R.bh.total < cdiPeriodo() && comCDI(R.r) > cdiPeriodo() && comCDI(R.r) - cdiPeriodo() < 0.02 && comCDI(R.t) < cdiPeriodo());
  ATIVOS.forEach((a, i) => tem('08', `| ${a} | ${K.map((k) => ps(porAtivo(k)[i])).join(' | ')} |`));
  tem('08', `ganhou ${p(curva(R.bh.porAtivo[3].dia).at(-1) - 1)}`);
  for (const y of ['2024', '2025', '2026']) tem('08', `| ${y} | ${K.map((k) => ps(media(R[k].ops.filter((q) => D.PETR4[q.i].d.startsWith(y)).map((q) => q.r)), 2)).join(' | ')} |`);
  const fimMes = (mes) => { let k = -1; for (let i = 0; i < R.r.dia.length; i++) if (D.PETR4[INICIO + 1 + i].d.startsWith(mes)) k = i; return R.r.curva[k] - 1; };
  tem('08', `estava ${p(-fimMes('202507'))} abaixo do início`, `estava ${p(fimMes('202601'))} acima`);
  perto(98 / 112 - 1, -0.125); perto(110 / 118 - 1, -0.068, 5e-4); perto(9350 / 11000 - 1, -0.15); assert.equal(br(0.05 * Math.sqrt(252), 2), '0,79'); perto(0.61 * 1.78 - 0.39 * 3.51, -0.28, 5e-3); assert.equal(br(312 / 236, 2), '1,32');

  /* cap. 9 */
  const wf = walkforward();
  assert.deepEqual(JANELAS.map(([a, b, c]) => [D.PETR4[a].d, D.PETR4[b].d, D.PETR4[c].d]), [['20240527', '20250529', '20251201'], ['20241128', '20251201', '20260615'], ['20250611', '20260615', '20261218']]);
  wf.blocos.forEach((b, i) => tem('09', `| ${i + 1} | ${b.p[0]} e ${b.p[1]} | ${br(b.treino.sharpe, 2)} | ${br(b.teste.sharpe, 2)} |`));
  assert.deepEqual(wf.blocos.map((b) => b.posicao), [2, 16, 4]); assert.equal(wf.blocos[0].treino.n, 9); assert.equal(wf.dia.length, 390); assert.equal(GRADE.length, 24);
  tem('09', `${p(wf.blocos[2].treino.total)} de resultado, entregou ${p(wf.blocos[2].teste.total)}`, `rendeu ${p(wf.blocos[1].teste.total)}`, `de ${p(wf.blocos[1].medianaTeste)}`);
  const fx = sistema(rompe(20, 10), { ini: 351, custo: 0.001 }), bh2 = segurar({ ini: 351, custo: 0.001 });
  for (const [rot, x] of [['Walk-forward', wf], ['20 e 10 fixo', fx], ['Só segurar', bh2]]) tem('09', `| ${rot} | ${ps(x.total)} | ${p(x.queda)} | ${br(x.sharpe, 2)} |`);
  const grade = GRADE.map((g) => ({ g, s: sistema(rompe(...g), { ini: 100, custo: 0.001 }) })), gs = grade.map((q) => q.s.sharpe), gt = grade.map((q) => q.s.total), s10 = grade.filter((q) => q.g[1] === 10).map((q) => q.s.sharpe);
  assert.ok(gt.every((x) => x > 0)); assert.deepEqual(grade.find((q) => q.s.sharpe === Math.min(...gs)).g, [30, 20]); assert.deepEqual(grade.find((q) => q.s.sharpe === Math.max(...gs)).g, [5, 10]);
  tem('09', `de ${br(Math.min(...s10), 2)} a ${br(Math.max(...s10), 2)}`, `pior Sharpe foi ${br(Math.min(...gs), 2)}`, `o melhor ${br(Math.max(...gs), 2)}`, `de ${p(Math.min(...gt))} a ${p(Math.max(...gt))}`);
  const gT = [[10], [20], [30], [50], [70], [100]], wt = walkforward((q) => tendencia(...q), gT);
  wt.blocos.forEach((b, i) => tem('09', `| ${i + 1} | ${b.p[0]} | ${br(b.treino.sharpe, 2)} | ${br(b.teste.sharpe, 2)} |`));
  const f50 = sistema(tendencia(50), { ini: 351, custo: 0.001 }); tem('09', `rendeu ${p(wt.total)}, contra ${p(f50.total)}`);
  const tg = gT.map(([n]) => sistema(tendencia(n), { ini: 100, custo: 0.001 })); assert.ok(tg.every((x, i) => !i || x.sharpe < tg[i - 1].sharpe));
  tem('09', `de ${br(tg[0].sharpe, 2)} com 10 pregões a ${br(tg[5].sharpe, 2)} com 100`, `${tg[0].n} vezes com a de 10 contra ${tg[3].n}`);
  perto(1.04 * 1.11 * 1.01, 1.166, 5e-4);

  /* cap. 10 */
  { const c = curva([0.2, -0.1, -0.1]), c3 = curva([-0.1, 0.2, -0.1]); perto(c.at(-1), 0.972); perto(c3.at(-1), 0.972); perto(quedaMax(c), -0.19); perto(quedaMax(c3), -0.1); }
  const ops = op[2], fr = [1 / 6, 0.5, 1], rot = ['1/6', 'Metade', 'Tudo'], emb = fr.map((f) => monteCarlo(ops, f, 'ordem')), bo = fr.map((f) => monteCarlo(ops, f));
  const saida = [...R.r.ops].sort((a, b) => a.j - b.j).map((q) => q.r), real = curva(saida.map((r) => r / 6));
  tem('10', `o resultado é ${ps(real.at(-1) - 1)} e a queda máxima ${p(-quedaMax(real))}`);
  fr.forEach((f, i) => { tem('10', `| ${rot[i]} | ${ps(emb[i].fim[0])} | ${p(percentil(emb[i].queda, 0.5))} | ${p(percentil(emb[i].queda, 0.05))} |`); tem('10', `| ${rot[i]} | ${ps(percentil(bo[i].fim, 0.05))} | ${ps(percentil(bo[i].fim, 0.5))} | ${ps(percentil(bo[i].fim, 0.95))} |`); });
  const frac = (v, f) => v.filter(f).length / v.length;
  tem('10', `em ${br(100 * frac(emb[2].queda, (q) => q <= -0.3), 0)}% das ordens`, `Em ${br(100 * frac(emb[2].queda, (q) => q <= -0.5), 0)}%, mais de 50%`, `em ${br(100 * frac(bo[0].fim, (x) => x < 0), 0)} de cada 100 rodadas. Com tudo, em ${br(100 * frac(bo[2].fim, (x) => x < 0), 0)}`);
  assert.equal(percentil(bo[0].seq, 0.5), 7); assert.equal(percentil(bo[0].seq, 0.95), 12); assert.equal(maiorSequencia(saida), 7); assert.ok(frac(bo[0].seq, (x) => x >= 15) < 0.02); feitas += 4;
  assert.ok(Math.min(...[...ops].sort((a, b) => b - a).slice(0, 5)) > 0.25 && Math.max(...ops) < 0.48);
  assert.equal(br(100 * -R.r.perda, 2), '4,13'); perto(1 - (1 + R.r.perda / 6) ** 12, 0.08, 5e-3); perto(1 - (1 + R.r.perda) ** 12, 0.40, 5e-3);
  perto(400 / (300 * 0.2), 6.67, 5e-3); const kelly = media(ops) / desvio(ops) ** 2; assert.equal(br(kelly, 2), '1,23'); tem('10', br(media(ops), 5), br(desvio(ops), 5));
  assert.ok(sistema(volta(3)).total < 0); assert.ok(sistema(tendencia(50), { custo: 0.002 }).total > 0 && sistema(rompe(20, 10), { custo: 0.002 }).total > 0 && sistema(volta(3), { custo: 0.002 }).total < 0);
  perto(0.99 ** 12, 0.886, 5e-4); perto(250 / 60, 4.17, 5e-3); perto(0.55 ** 8, 0.0084, 5e-5); perto(180 / 40, 4.5); perto(1600 * 1.25, 2000); perto(2500 * 0.8, 2000);

  /* revisão v1690 */
  const pw = (a, n) => { const [x, y] = wilson(a, n); return `${br(100 * x)}% a ${br(100 * y)}%`; };
  tem('01', `de ${pw(12, 20)}`, `de ${pw(8, 10)}`, `de ${br(100 * chanceSequencia(50, 0.6, 5), 0)}% em 50 operações e de ${br(100 * chanceSequencia(100, 0.6, 5), 0)}% em 100`);
  assert.deepEqual(wilson(7, 10).map((x) => Math.round(100 * x)), [40, 89]); assert.ok(0.8 + margem(0.8, 10) > 1);
  perto(30 / 150, 0.2); perto(300 / 150, 2); perto(3 * 250 * 0.2, 150); perto(180 / 150, 1.2); perto(6 * 300 * 0.2, 360); perto(252 / 360, 0.7);
  const grandes = ATIVOS.flatMap((a, i) => rets[i].map((x, k) => [a, D[a][k + 1].d, x])).filter((x) => Math.abs(x[2]) > 0.1);
  assert.equal(grandes.length, 7); assert.equal(grandes.filter((x) => ['20261005', '20261026'].includes(x[1])).length, 3); assert.ok(grandes.filter((x) => x[1] < '20261001').every((x) => ['PETR4', 'WEGE3'].includes(x[0])));
  perto(1 - 1 / 1.1, 0.09, 1e-3); assert.equal(br(20 / Math.sqrt(42)), '3,1'); assert.equal(br(20 / Math.sqrt(252)), '1,3'); perto(20 - 1.96 * 20 / Math.sqrt(42), 14, 0.1); perto(20 + 1.96 * 20 / Math.sqrt(42), 26, 0.1); perto(20 / Math.sqrt(100), 2);
  const vRec = volRecente('BOVA11'), ate = (d) => vRec[D.BOVA11.findIndex((x) => x.d === d) - 1], q252 = Math.sqrt(252);
  tem('02', `dava ${p(ate('20261026'), 2)} ao dia, ou ${br(100 * ate('20261026') * q252, 0)}% ao ano`, `pulou para ${p(ate('20261027'), 2)}, ou ${br(100 * ate('20261027') * q252, 0)}%`, `voltado a ${br(100 * ate('20261218') * q252, 0)}%`);
  tem('02', `curtose do BOVA11 cai para ${br(curtose(sem2.map((k) => rets[5][k])))}`);
  { const k = D.BOVA11.findIndex((x) => x.d === '20261026'); tem('02', `abriu ${p(1 - D.BOVA11[k].o / D.BOVA11[k - 1].c)} abaixo`); assert.ok((1 - D.BOVA11[k].o / D.BOVA11[k - 1].c) / 0.03 > 5); }
  const nota = (v) => media(v) / erroPadrao(v); tem('03', `dá ${br(nota(op[2]), 2)}. Para a tendência, ${br(nota(op[0]), 2)}. Para a volta à média, ${br(nota(op[1]), 2)}`, `11,88 = ${br(media(op[2]) / desvio(op[2]), 3)}`);
  perto(0.15 * Math.sqrt(200), 2.1, 0.05); perto(0.3 * Math.sqrt(10), 0.9, 0.06);
  { const dt = (d) => Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6)), sem = new Set(R.r.ops.map((x) => Math.floor((dt(D.PETR4[x.i].d) / 864e5 + 3) / 7))); tem('03', `em ${sem.size} semanas diferentes`); }
  const des = K.map((k) => deslocadas(R[k].ops)); tem('03', `o rompimento em ${br(100 * des[2].p, 0)}% delas, a tendência em ${br(100 * des[0].p, 0)}% e a volta à média em ${br(100 * des[1].p, 0)}%`); assert.equal(N - INICIO - 2, 690);
  [['Só segurar', R.bh], ['Tendência', R.t], ['Volta à média', R.v], ['Rompimento', R.r]].forEach(([n, x]) => tem('04', `| ${n} | ${ps(x.total)} | ${ps(semRebalancear(x))} |`)); perto(0.5 * 2 + 0.5 * 0.5, 1.25);
  perto(0.005 + 0.0224 + 0.0026, 0.03); perto(0.005 + 0.018, 0.023); perto(10 / (50 * 0.2 * 4), 0.25); perto(10 / (200 * 0.2 * 4), 0.06, 3e-3); perto(0.2 - 10 / 160, 0.14, 3e-3); perto(12 / 60, 0.2);
  K.forEach((k, i) => { const x = saidaPerfeita(R[k].ops); tem('06', `| ${nomes[i]} | ${ps(R[k].media, 2)} | ${ps(x.media, 2)} |`); assert.ok(x.acerto > 0.94); }); perto(0.6 * 0.65, 0.39);
  for (const a of ['ITUB4', 'VALE3', 'PETR4', 'GGBR4', 'WEGE3']) { const q = correl(rets[ix(a)], rets[5]) ** 2; tem('07', `| ${a} | ${br(100 * q, 0)}% | ${br(100 - 100 * q, 0)}% |`); }
  { const bA = (i, y) => { const idx = todos.filter((k) => D.PETR4[k + 1].d.startsWith(y)); return beta(idx.map((k) => rets[i][k]), idx.map((k) => rets[5][k])); }; let melhor = 0;
    for (let i = 0; i < 5; i++) for (const [a, b] of [['2024', '2025'], ['2025', '2026']]) if (Math.abs(bA(i, a) * 2 / 3 + 1 / 3 - bA(i, b)) < Math.abs(bA(i, a) - bA(i, b))) melhor++; assert.equal(melhor, 2); }
  for (const [n, v] of [['1', 1], ['2', 2], ['5', 5], ['10', 10], ['20', 20], ['Infinitas', 1e9]]) tem('07', `| ${n} | ${p(volN(v))} |`);
  const anos = R.r.dia.length / 252, epS = Math.sqrt(1 / anos); assert.equal(R.r.dia.length, 691); assert.equal(br(anos, 2), '2,74'); assert.equal(br(epS, 2), '0,60'); assert.equal(br(1.96 * epS, 2), '1,18'); assert.equal(br(R.r.sharpe - 1.96 * epS, 2), '−0,53'); assert.equal(br(R.r.sharpe + 1.96 * epS, 2), '1,83'); perto((1.96 / 0.65) ** 2, 9, 0.2);
  [['Tendência', R.t], ['Volta à média', R.v], ['Rompimento', R.r], ['Só segurar', R.bh]].forEach(([n, x]) => tem('08', `| ${n} | ${br(x.sharpe, 2)} | ${br(sharpe(excesso(x)), 2)} |`));
  { const falta = (1 + cdiPeriodo()) / (1 + semRebalancear(R.bh)); perto(falta - 1, 0.17, 5e-3); perto(falta ** (1 / anos) - 1, 0.06, 3e-3); }
  { const df = fx.dia.map((x, i) => x - wf.dia[i]); assert.equal(br(media(df) / erroPadrao(df), 2), '0,80'); perto(media(df) * 252, 0.03, 2e-3); tem('09', `seriam ${p(semRebalancear(bh2))}`); }
  const u = abertas(R.r); tem('10', `em ${u.filter((x) => x >= 3).length} dos 691 pregões`);
  const bl = blocos(R.r.dia); tem('10', `| Operações embaralhadas | ${p(percentil(emb[0].queda, 0.5))} | ${p(percentil(emb[0].queda, 0.05))} |`, `| Operações reamostradas | ${p(percentil(bo[0].queda, 0.5))} | ${p(percentil(bo[0].queda, 0.05))} |`, `| Blocos de 21 pregões | ${p(percentil(bl.queda, 0.5))} | ${p(percentil(bl.queda, 0.05))} |`);
  tem('10', `queda ruim fica em ${p(-percentil(blocos(R.r.dia.map((x) => x * 0.6)).queda, 0.05))}`);
  for (const [n, f] of [['1/6', 1 / 6], ['1/3', 1 / 3], ['Metade', 0.5], ['Tudo', 1]]) { const x = monteCarlo(ops, f); tem('10', `| ${n} | ${br(100 * frac(x.fim, (q) => q >= 0.5), 0)}% | ${br(100 * frac(x.queda, (q) => q <= -0.3), 0)}% |`); }
  perto(20000 * 0.02 / 5, 80);

  /* provas e exercícios finais */
  perto(margem(0.6, 50), 0.136, 5e-4); perto(1.25 * 0.8, 1); perto(1 - 1.96, -0.96); perto(21 / 20 - 1 - 0.001, 0.049); perto(104 / 130 - 1, -0.2); perto(900 / 600, 1.5); perto(300 / (250 * 0.2), 6); perto(50 / 1.25, 40); perto(0.05 / 20, 0.0025);
  assert.ok(G['moeda-20'] && G['mc-seq']);
  assert.deepEqual(falhas, []);
  console.log('quant: conferido (' + feitas + ' verificações de texto e contas)');
}
if (require.main === module) conferir();
