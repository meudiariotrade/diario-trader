'use strict';
/* Regras do curso Zonas, setups e rotina, escritas em código. Usado pelo confere.cjs e pelos gráficos.
 * Só dados até 18/12/2026. Bonificações ajustadas (preço dividido, volume multiplicado); dividendos não. */
const fs = require('node:fs'), path = require('node:path');
const A = JSON.parse(fs.readFileSync(path.join(__dirname, '../../dados-publicos/curso-casos-b3.json'), 'utf8')).ativos;
const B3 = Object.fromEntries(Object.entries(A).map(([k, v]) => [k, v.filter((x) => x[0] <= '20261218')]));
const EVENTOS = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
const AJ = Object.fromEntries(Object.entries(B3).map(([k, v]) => [k, v.map(([d, o, h, l, c, q]) => { let f = 1; for (const [ex, x] of EVENTOS[k] || []) if (d < ex) f *= x; return [d, o / f, h / f, l / f, c / f, q * f]; })]));
const [O, H, L, C] = [1, 2, 3, 4], EPS = 1e-9;
const soma = (l) => l.reduce((a, b) => a + b, 0), media = (l) => soma(l) / l.length;
/* Amplitude média dos 20 pregões anteriores ao pregão i. */
const amp = (v, i) => media(v.slice(i - 20, i).map((x) => x[H] - x[L]));
/* Topo ou fundo de 3: extremo maior (menor) que os 3 antes e não superado nos 3 depois. */
function pivos(v) {
  const p = [];
  for (let j = 3; j < v.length - 3; j++) {
    const antes = v.slice(j - 3, j), depois = v.slice(j + 1, j + 4);
    if (antes.every((x) => v[j][H] > x[H]) && depois.every((x) => v[j][H] >= x[H])) p.push({ j, p: v[j][H], tipo: 'topo' });
    if (antes.every((x) => v[j][L] < x[L]) && depois.every((x) => v[j][L] <= x[L])) p.push({ j, p: v[j][L], tipo: 'fundo' });
  }
  return p;
}
/* Zonas que já podiam ser desenhadas antes do pregão i (pivôs confirmados até i-1, janela de 120). */
function zonas(v, i, piv = pivos(v)) {
  const a = amp(v, i); let livres = piv.filter((q) => q.j >= i - 120 && q.j + 3 <= i - 1); const z = [];
  for (;;) {
    let melhor = null;
    for (const q of livres) { const g = livres.filter((x) => Math.abs(x.p - q.p) <= 0.5 * a + EPS), js = g.map((x) => x.j); if (g.length < 2 || Math.max(...js) - Math.min(...js) < 10) continue; if (!melhor || g.length > melhor.g.length || (g.length === melhor.g.length && q.j > melhor.q.j)) melhor = { q, g }; }
    if (!melhor) break;
    let de = Math.min(...melhor.g.map((x) => x.p)), ate = Math.max(...melhor.g.map((x) => x.p));
    if (ate - de < 0.5 * a) { const m = (de + ate) / 2; de = m - 0.25 * a; ate = m + 0.25 * a; }
    z.push({ de, ate, toques: melhor.g.length, datas: melhor.g.map((x) => v[x.j][0]).sort() });
    livres = livres.filter((x) => x.p < de - 0.5 * a || x.p > ate + 0.5 * a);
  }
  return z.sort((x, y) => x.de - y.de);
}
/* Resultado de uma entrada no fechamento do pregão i. s = 1 compra, -1 venda. Stop além do extremo do
 * pregão de sinal com folga de 0,1 amplitude média; alvo a 1 vez o risco; prazo de 10 pregões.
 * Se o mesmo candle toca stop e alvo, conta o stop. Abertura além do stop sai na abertura. */
function sair(v, i, s, { alvo = 1, prazo = 10, stop = null } = {}) {
  const e = v[i][C], st = stop ?? (s > 0 ? v[i][L] - 0.1 * amp(v, i) : v[i][H] + 0.1 * amp(v, i)), risco = s * (e - st), al = e + s * alvo * risco;
  for (let j = i + 1; j <= i + prazo; j++) {
    const x = v[j];
    if (s > 0 ? x[L] <= st : x[H] >= st) { const px = s > 0 ? Math.min(x[O], st) : Math.max(x[O], st); return { fim: 'stop', res: s * (px - e) / risco, j }; }
    if (s > 0 ? x[H] >= al : x[L] <= al) return { fim: 'alvo', res: alvo, j };
  }
  return { fim: 'prazo', res: s * (v[i + prazo][C] - e) / risco, j: i + prazo };
}
/* Corrida: do fechamento do pregão i, o que vem primeiro em até 10 pregões, 1 amplitude média a favor
 * ou 1 contra. Mesmo candle tocando os dois conta como contra. É a mesma régua para todo sinal. */
function corrida(v, i, s, dist = 1) {
  const e = v[i][C], d = dist * amp(v, i);
  for (let j = i + 1; j <= i + 10; j++) {
    const x = v[j];
    if (s > 0 ? x[L] <= e - d : x[H] >= e + d) return 'contra';
    if (s > 0 ? x[H] >= e + d : x[L] <= e - d) return 'favor';
  }
  return 'nenhum';
}
const terco = (x) => (x[C] - x[L]) / (x[H] - x[L] || 1);
/* Candle de rejeição: pavio do lado s com 60% ou mais da amplitude, fechamento nos 30% do outro lado
 * e amplitude de pelo menos 0,8 da média. */
function rejeicao(v, i, s) {
  const x = v[i], t = x[H] - x[L], pavio = s > 0 ? Math.min(x[O], x[C]) - x[L] : x[H] - Math.max(x[O], x[C]);
  return t >= 0.8 * amp(v, i) && pavio >= 0.6 * t - EPS && (s > 0 ? terco(x) >= 0.7 : terco(x) <= 0.3);
}
/* Candle grande: 1,3 amplitude média ou mais, fecha no terço a favor e além do extremo anterior. */
const grande = (v, i, s) => v[i][H] - v[i][L] >= 1.3 * amp(v, i) && (s > 0 ? terco(v[i]) >= 2 / 3 && v[i][C] > v[i - 1][H] : terco(v[i]) <= 1 / 3 && v[i][C] < v[i - 1][L]);
/* Toque: o preço vinha de fora (fechamento anterior do lado certo), entrou na zona e não fechou além dela. */
const tocou = (v, i, z, s) => (s > 0 ? v[i - 1][C] > z.ate && v[i][L] <= z.ate && v[i][C] >= z.de : v[i - 1][C] < z.de && v[i][H] >= z.de && v[i][C] <= z.ate);
/* Percorre os 6 ativos e devolve as listas de sinais de cada regra. */
let memo;
function sinais() {
  if (memo) return memo;
  const q = { comum: [], toque: [], deslocada: [], rompe: [], reteste: [], duplo: [], grandeZona: [], grandeFora: [], pavioZona: [], pavioFora: [] };
  for (const [k, v] of Object.entries(AJ)) {
    const piv = pivos(v), Z = v.map((x, i) => (i >= 130 ? zonas(v, i, piv) : [])), ult = {}, romp = [], primeiro = [];
    const poe = (nome, i, s, extra, intervalo = 5) => { const c = nome + s; if (i - (ult[c] ?? -99) < intervalo) return; ult[c] = i; q[nome].push({ k, i, s, d: v[i][0], c: corrida(v, i, s), ...sair(v, i, s), ...extra }); };
    for (let i = 130; i < v.length - 20; i++) {
      const a = amp(v, i);
      for (const s of [1, -1]) {
        q.comum.push({ k, i, s, d: v[i][0], c: corrida(v, i, s), ...sair(v, i, s) });
        const t = Z[i].find((z) => tocou(v, i, z, s));
        if (t) poe('toque', i, s, { z: t });
        /* zonas deslocadas: mesma largura, 1,5 amplitude acima e abaixo da zona real */
        const f = Z[i].flatMap((z) => [-1.5, 1.5].map((n) => ({ de: z.de + n * a, ate: z.ate + n * a }))).find((z) => !Z[i].some((r) => z.de <= r.ate && z.ate >= r.de) && tocou(v, i, z, s));
        if (f) poe('deslocada', i, s, {});
        for (const [nome, fn] of [['grande', grande], ['pavio', rejeicao]]) if (fn(v, i, s)) poe(nome + (Z[i].some((z) => (s > 0 ? v[i][L] <= z.ate && v[i][C] >= z.de : v[i][H] >= z.de && v[i][C] <= z.ate)) ? 'Zona' : 'Fora'), i, s, {});
        /* duplo toque: segundo toque de 3 a 20 pregões depois do primeiro; entra quando fecha além do meio do caminho */
        const par = primeiro.find((p) => p.s === s && !p.usado && i - p.i >= 4 && i - p.i <= 25);
        if (par) {
          const entre = v.slice(par.i + 1, i), topo = s > 0 ? Math.max(...entre.map((x) => x[H])) : Math.min(...entre.map((x) => x[L]));
          const segundo = entre.slice(2).some((x) => (s > 0 ? x[L] <= par.z.ate : x[H] >= par.z.de));
          if (s > 0 ? entre.some((x) => x[C] < par.z.de) : entre.some((x) => x[C] > par.z.ate)) par.usado = true;
          else if (segundo && (s > 0 ? v[i][C] > topo : v[i][C] < topo)) { par.usado = true; const ext = s > 0 ? Math.min(...v.slice(par.i, i + 1).map((x) => x[L])) - 0.1 * a : Math.max(...v.slice(par.i, i + 1).map((x) => x[H])) + 0.1 * a; poe('duplo', i, s, { ...sair(v, i, s, { stop: ext }), z: par.z, primeiro: v[par.i][0] }); }
        }
        if (t) primeiro.push({ i, s, z: t });
        /* rompimento: fechamento além da zona vindo de dentro ou de trás */
        const b = Z[i].find((z) => (s > 0 ? v[i][C] > z.ate && v[i - 1][C] <= z.ate : v[i][C] < z.de && v[i - 1][C] >= z.de));
        if (b && i - (ult['rompe' + s] ?? -99) >= 5) { poe('rompe', i, s, { z: b }); romp.push({ i, s, z: b }); }
      }
      for (const r of romp) if (!r.fim && i > r.i) {
        const x = v[i], { s, z } = r;
        if (i - r.i > 10) r.fim = 'sem';
        else if (s > 0 ? x[L] <= z.ate : x[H] >= z.de) { r.fim = (s > 0 ? x[C] > z.ate : x[C] < z.de) ? 'segurou' : 'voltou'; if (r.fim === 'segurou') poe('reteste', i, s, { z, rompeu: v[r.i][0] }, 1); }
      }
    }
    q.romp = (q.romp || []).concat(romp.filter((r) => r.fim || r.i < v.length - 31).map((r) => ({ k, ...r, fim: r.fim || 'sem' })));
  }
  return (memo = q);
}
const placar = (l) => { const f = l.filter((x) => x.c === 'favor').length, c = l.filter((x) => x.c === 'contra').length; return { n: l.length, favor: f, contra: c, nenhum: l.length - f - c, pct: l.length ? Math.round((100 * f) / l.length) : 0 }; };
const resumo = (l) => ({ n: l.length, alvo: l.filter((x) => x.fim === 'alvo').length, stop: l.filter((x) => x.fim === 'stop').length, prazo: l.filter((x) => x.fim === 'prazo').length, pos: l.filter((x) => x.res > 0).length, med: Math.round(100 * media(l.map((x) => x.res))) / 100 });
/* Saída alternativa: stop além da zona (folga de 0,25 amplitude), prazo de 20 pregões. Devolve o resultado em vezes o risco. */
function saida(e, { alvo = null, parcial = false, movel = false, zona = false, prazo = 20 } = {}) {
  const v = AJ[e.k], i = e.i, s = e.s, a = amp(v, i), p = v[i][C], z = e.z;
  let st = s > 0 ? Math.min(z.de, v[i][L]) - 0.25 * a : Math.max(z.ate, v[i][H]) + 0.25 * a;
  const risco = s * (p - st); let al = alvo ? p + s * alvo * risco : null;
  if (zona) { const f = zonas(v, i).filter((y) => (s > 0 ? y.de > p : y.ate < p)), t = s > 0 ? f[0] : f[f.length - 1]; al = t ? (s > 0 ? t.de : t.ate) : p + s * 2 * risco; }
  let parte = 1, ac = 0;
  for (let j = i + 1; j <= i + prazo; j++) {
    const x = v[j];
    if (s > 0 ? x[L] <= st : x[H] >= st) { const px = s > 0 ? Math.min(x[O], st) : Math.max(x[O], st); return ac + (parte * s * (px - p)) / risco; }
    if (parcial && parte === 1 && (s > 0 ? x[H] >= p + risco : x[L] <= p - risco)) { ac += 0.5; parte = 0.5; st = p; }
    if (al !== null && (s > 0 ? x[H] >= al : x[L] <= al)) return ac + (parte * s * (al - p)) / risco;
    if (movel) { const u = v.slice(j - 2, j + 1); st = s > 0 ? Math.max(st, Math.min(...u.map((y) => y[L]))) : Math.min(st, Math.max(...u.map((y) => y[H]))); }
  }
  return ac + (parte * s * (v[i + prazo][C] - p)) / risco;
}
/* Média simples de 200 fechamentos até o pregão i. */
const mm200 = (v, i) => (i >= 199 ? media(v.slice(i - 199, i + 1).map((x) => x[C])) : null);
/* Alvo na média: preço entre de e ate amplitudes da média; quantas vezes chegou nela e quantas chegou no ponto espelhado. */
function alvoMedia(de, ate, prazo) {
  let n = 0, na = 0, esp = 0;
  for (const v of Object.values(AJ)) for (let i = 199; i < v.length - 20; i++) {
    const m = mm200(v, i), c = v[i][C], d = Math.abs(m - c) / amp(v, i); if (d < de || d >= ate) continue;
    const s = m > c ? 1 : -1, w = v.slice(i + 1, i + 1 + prazo), o = c - (m - c); n++;
    if (w.some((x) => (s > 0 ? x[H] >= m : x[L] <= m))) na++;
    if (w.some((x) => (s > 0 ? x[L] <= o : x[H] >= o))) esp++;
  }
  return { n, na, esp };
}
function toqueMedia() {
  const l = [];
  for (const [k, v] of Object.entries(AJ)) { const u = {}; for (let i = 200; i < v.length - 20; i++) { const m = mm200(v, i - 1), x = v[i]; for (const s of [1, -1]) if (s > 0 ? v[i - 1][C] > m && x[L] <= m && x[C] >= m : v[i - 1][C] < m && x[H] >= m && x[C] <= m) { if (i - (u[s] ?? -99) < 5) continue; u[s] = i; l.push({ k, i, s, d: x[0], c: corrida(v, i, s) }); } } }
  return l;
}
/* Gap de abertura em amplitudes médias: três tamanhos; "fecha" = voltou ao fechamento anterior no mesmo pregão. */
function gaps(ativos = Object.keys(AJ)) {
  const b = [0, 1, 2].map(() => ({ n: 0, fecha: 0, segue: 0 }));
  for (const k of ativos) { const v = AJ[k]; for (let i = 20; i < v.length; i++) { const g = v[i][O] - v[i - 1][C]; if (Math.abs(g) < 1e-9) continue; const r = Math.abs(g) / amp(v, i), s = g > 0 ? 1 : -1, q = b[r < 0.25 ? 0 : r < 0.75 ? 1 : 2]; q.n++; if (s > 0 ? v[i][L] <= v[i - 1][C] : v[i][H] >= v[i - 1][C]) q.fecha++; if (s * (v[i][C] - v[i][O]) > 0) q.segue++; } }
  return b;
}
module.exports = { saida, mm200, alvoMedia, toqueMedia, gaps,  B3, AJ, EVENTOS, O, H, L, C, soma, media, amp, pivos, zonas, sair, rejeicao, grande, tocou, sinais, resumo, corrida, placar };
