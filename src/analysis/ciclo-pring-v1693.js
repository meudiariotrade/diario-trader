/* v1693 — Ciclo econômico em 6 estágios (ideia de Martin Pring), com quatro verificações independentes:
 *  1. ciclo econômico: atividade e emprego contra a própria tendência, mais os indicadores antecedentes;
 *  2. ciclo monetário: juros, inflação, crédito e condições financeiras viram uma nota de aperto (−1 frouxo, +1 apertado);
 *  3. intermercado: títulos, ações e commodities contra a média de 12 meses (tendência longa, não 4 semanas);
 *  4. transição: quanto o quadro pesa para cada estágio e o que aconteceu 6 meses depois nas outras vezes.
 * Funções puras: o coletor (scripts/atualizar-ciclo-economico.mjs) e a tela usam as mesmas contas.
 * Os pesos por estágio são do modelo, não probabilidade garantida. Os nomes dos estágios seguem Pring; as réguas são nossas. */
(function (root, factory) {
  const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; else root.DiarioCicloPring = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  /* b, s, c: direção de títulos, ações e commodities. nivel/dir: atividade. aperto: política monetária. */
  const ESTAGIOS = Object.freeze([
    { n: 1, nome: 'Contração', b: 1, s: -1, c: -1, nivel: -0.5, dir: -0.6, aperto: -0.3, resumo: 'Atividade cai e os juros começam a ceder: títulos sobem antes da bolsa.' },
    { n: 2, nome: 'Fundo do ciclo', b: 1, s: 1, c: -1, nivel: -0.8, dir: 0.1, aperto: -0.7, resumo: 'Juros em queda puxam a bolsa, que antecipa a retomada. Commodities ainda fracas.' },
    { n: 3, nome: 'Expansão inicial', b: 1, s: 1, c: 1, nivel: -0.1, dir: 0.8, aperto: -0.4, resumo: 'Retomada ampla: títulos, ações e commodities sobem juntos.' },
    { n: 4, nome: 'Expansão madura', b: -1, s: 1, c: 1, nivel: 0.6, dir: 0.4, aperto: 0.4, resumo: 'Inflação e juros pesam nos títulos; lucros e commodities ainda sobem.' },
    { n: 5, nome: 'Topo do ciclo', b: -1, s: -1, c: 1, nivel: 0.6, dir: -0.4, aperto: 0.8, resumo: 'Juro alto derruba a bolsa; commodities costumam ser as últimas a virar.' },
    { n: 6, nome: 'Desaceleração', b: -1, s: -1, c: -1, nivel: 0.0, dir: -0.8, aperto: 0.6, resumo: 'O aperto pega em tudo, até o ciclo voltar ao Estágio 1.' },
  ]);
  const lim = (v, a = -1, b = 1) => Math.max(a, Math.min(b, v)), r = (v, c = 3) => (Number.isFinite(v) ? Math.round(v * 10 ** c) / 10 ** c : null);
  const media = (a) => a.reduce((x, y) => x + y, 0) / a.length, dp = (a) => { const m = media(a); return Math.sqrt(media(a.map((x) => (x - m) ** 2))); };
  const logis = (x) => 1 / (1 + Math.exp(-1.7 * x));

  /* ---------- 3. tendência longa ---------- */
  const conta = (modo, v, mm, mm3) => (modo === 'taxa' ? { dist: -(v - mm), incl: -(mm - mm3) } : { dist: Math.log(v / mm) * 100, incl: Math.log(mm / mm3) * 100 });
  const direcao = (p) => (p >= 0.6 ? 1 : p <= 0.4 ? -1 : 0);
  /** serie: [[AAAA-MM, valor]] sem buraco. modo 'taxa' = juro: juro subindo é título caindo. Devolve a leitura de hoje, a base para recalcular ao vivo e o histórico mês a mês. */
  function tendencia(serie, modo = 'preco', janela = 120) {
    const s = (serie || []).filter((x) => Number.isFinite(x?.[1]) && (modo === 'taxa' || x[1] > 0)); if (s.length < 36) return null;
    const mm = s.map((_, i) => (i < 11 ? null : media(s.slice(i - 11, i + 1).map((x) => x[1])))), d = [], hist = [];
    for (let i = 14; i < s.length; i++) {
      const c = conta(modo, s[i][1], mm[i], mm[i - 3]); d.push(c); if (d.length < 21) continue;
      const w = d.slice(-janela), dd = dp(w.map((x) => x.dist)) || 1, di = dp(w.map((x) => x.incl)) || 1, p = logis(0.65 * c.dist / dd + 0.35 * c.incl / di);
      hist.push([s[i][0], p, dd, di]);
    }
    const u = hist.at(-1), i = s.length - 1, c = conta(modo, s[i][1], mm[i], mm[i - 3]);
    return { modo, mes: s[i][0], valor: r(s[i][1], 4), mm12: r(mm[i], 4), dist: r(c.dist, 2), incl3m: r(c.incl, 2), p: r(u[1]), dir: direcao(u[1]), base: { soma11: r(s.slice(-11).slice(0, -1).reduce((a, x) => a + x[1], 0) + s.at(-12)[1], 6), mm3: r(mm[i - 3], 6), dd: r(u[2], 5), di: r(u[3], 5) }, hist: hist.map((x) => [x[0], x[1]]) };
  }
  /** Refaz a leitura com o preço de agora no lugar do último mês. */
  function aoVivo(t, px) {
    if (!t?.base || !(px > 0) || (t.modo === 'taxa' ? Math.abs(px - t.valor) > 1.5 : Math.abs(px / t.valor - 1) > 0.35)) return t;
    const mm = (t.base.soma11 + px) / 12, c = conta(t.modo, px, mm, t.base.mm3), p = logis(0.65 * c.dist / t.base.dd + 0.35 * c.incl / t.base.di);
    return { ...t, valor: px, mm12: r(mm, 4), dist: r(c.dist, 2), incl3m: r(c.incl, 2), p: r(p), dir: direcao(p), vivo: true };
  }
  /** Peso de cada estágio só pelos três mercados. fora = combinações que o modelo não tem (ex.: ações caindo com os outros dois subindo). */
  function porMercado(pb, ps, pc) {
    const bruto = ESTAGIOS.map((e) => (e.b > 0 ? pb : 1 - pb) * (e.s > 0 ? ps : 1 - ps) * (e.c > 0 ? pc : 1 - pc)), t = bruto.reduce((a, b) => a + b, 0);
    return { pesos: bruto.map((x) => x / t), fora: 1 - t };
  }
  const gauss = (d2, sg) => Math.exp(-d2 / (2 * sg * sg)), norma = (a) => { const t = a.reduce((x, y) => x + y, 0); return t > 0 ? a.map((x) => x / t) : a.map(() => 1 / a.length); };
  /* ---------- 1 e 2 ---------- */
  const porEconomia = (nivel, dir) => norma(ESTAGIOS.map((e) => gauss((nivel - e.nivel) ** 2 + (dir - e.dir) ** 2, 0.7)));
  const porMonetario = (aperto) => norma(ESTAGIOS.map((e) => gauss((aperto - e.aperto) ** 2, 0.6)));
  /** Atividade em régua −1..+1: nível contra a tendência e direção (metade coincidentes, metade antecedentes). */
  function economia(m) {
    if (!m?.atual) return null; const a = m.antecedentes?.direcao, nivel = lim(m.atual.nivel / 0.8), dir = lim((Number.isFinite(a) ? (m.atual.direcao + a) / 2 : m.atual.direcao) / 0.3);
    return { nivel: r(nivel), dir: r(dir), mes: m.atual.mes, fase: m.atual.nome, antecedentes: m.antecedentes?.leitura || null, usados: m.atual.componentes_usados, total: m.atual.componentes_total };
  }
  /** itens: [{ nome, voto (−1 a +1), txt }] → nota de aperto. Precisa de 2 itens. */
  function monetario(itens) { const v = (itens || []).filter((x) => Number.isFinite(x?.voto)); return v.length < 2 ? null : { aperto: r(media(v.map((x) => lim(x.voto)))), itens: v.map((x) => ({ ...x, voto: r(lim(x.voto), 2) })) }; }

  const topo = (p) => { let k = 0; p.forEach((x, i) => { if (x > p[k]) k = i; }); return k + 1; };
  /** Estágio que a verificação aponta sozinha; empate técnico (menos de 5 pontos) não aponta nenhum. */
  const aponta = (p) => { const o = [...p].sort((a, b) => b - a); return o[0] - o[1] < 0.05 ? null : topo(p); };
  /** Junta as três leituras. Cada uma vota sozinha; o peso final é o produto delas. Falta uma: segue com as outras e avisa. */
  function juntar({ eco = null, mon = null, mercado = null }) {
    const v = []; if (eco) v.push(['economia', porEconomia(eco.nivel, eco.dir)]); if (mon) v.push(['monetario', porMonetario(mon.aperto)]); if (mercado) v.push(['mercado', porMercado(mercado.b, mercado.s, mercado.c).pesos]);
    if (!v.length) return null; const pesos = norma(ESTAGIOS.map((_, i) => v.reduce((a, [, p]) => a * p[i], 1))), n = topo(pesos), votos = Object.fromEntries(v.map(([k, p]) => [k, { estagio: aponta(p), combina: p[n - 1] >= 0.75 * Math.max(...p), peso: r(p[n - 1]), pesos: p.map((x) => r(x)) }]));
    const seg = [...pesos.keys()].sort((a, b) => pesos[b] - pesos[a])[1] + 1, aFavor = Object.values(votos).filter((x) => x.combina).length;
    return { estagio: n, nome: ESTAGIOS[n - 1].nome, pesos: pesos.map((x) => r(x)), segundo: seg, votos, a_favor: aFavor, de: v.length, firmeza: aFavor < 2 ? 'dividida' : pesos[n - 1] >= 0.6 && aFavor === v.length ? 'firme' : pesos[n - 1] >= 0.4 ? 'provável' : 'indefinida' };
  }

  /* ---------- 4. transição ---------- */
  const proximo = (n) => (n % 6) + 1;
  /** Estágio de cada mês do passado, só com o que os três mercados mostravam naquele mês. Mudança só vale com 2 meses seguidos. */
  function historico(tb, ts, tc) {
    const S = new Map(ts?.hist || []), C = new Map(tc?.hist || []), out = []; let at = null, cand = null;
    for (const [m, pb] of tb?.hist || []) { if (!S.has(m) || !C.has(m)) continue; const n = topo(porMercado(pb, S.get(m), C.get(m)).pesos); if (at === null) at = n; else if (n !== at) { if (cand === n) { at = n; cand = null; } else cand = n; } else cand = null; out.push([m, at]); }
    return out;
  }
  /** Das vezes em que o quadro era o estágio n, onde estava k meses depois. Conta meses e episódios (meses seguidos são um episódio só). */
  function frequencia(hist, n, k = 6) {
    const c = [0, 0, 0, 0, 0, 0]; let meses = 0, ep = 0; hist.forEach(([, e], i) => { if (e !== n) return; if (i === 0 || hist[i - 1][1] !== n) ep++; const d = hist[i + k]; if (d) { c[d[1] - 1]++; meses++; } });
    return meses ? { meses, episodios: ep, k, dist: c.map((x) => r(x / meses)), ficou: r(c[n - 1] / meses), avancou: r(c[proximo(n) - 1] / meses) } : null;
  }
  /** O que precisa acontecer para o quadro virar o estágio seguinte. */
  function gatilhos(n, tr, eco, mon) {
    const e = ESTAGIOS[n - 1], p = ESTAGIOS[proximo(n) - 1], o = [], nomes = { b: 'Títulos', s: 'Ações', c: 'Commodities' };
    for (const k of ['b', 's', 'c']) if (e[k] !== p[k]) { const t = tr?.[k]; if (!t) continue; const virou = t.dir === p[k]; o.push({ k, nome: nomes[k], quer: p[k], virou, txt: virou ? nomes[k] + (p[k] > 0 ? ' já passaram para cima' : ' já passaram para baixo') + ' da média de 12 meses' : nomes[k] + ' precisam ' + (p[k] > 0 ? 'subir' : 'cair') + ' para ' + (p[k] > 0 ? 'cima' : 'baixo') + ' da média de 12 meses' }); }
    if (eco && p.dir < e.dir - 0.3) o.push({ k: 'eco', nome: 'Atividade', quer: -1, virou: eco.dir < -0.2, txt: eco.dir < -0.2 ? 'Atividade já perde força' : 'Atividade ainda não perdeu força' });
    if (eco && p.dir > e.dir + 0.3) o.push({ k: 'eco', nome: 'Atividade', quer: 1, virou: eco.dir > 0.2, txt: eco.dir > 0.2 ? 'Atividade já melhora' : 'Atividade ainda não melhorou' });
    if (mon && p.aperto > e.aperto + 0.3) o.push({ k: 'mon', nome: 'Juros', quer: 1, virou: mon.aperto > 0.5, txt: mon.aperto > 0.5 ? 'Política monetária já está apertada' : 'Política monetária ainda não está apertada o bastante' });
    return o;
  }
  /** Leitura completa de uma região (d = bloco do arquivo). vivo = { b, s, c } com preços de agora, quando houver. */
  function ler(d, vivo = {}) {
    if (!d) return null; const tr = {}; for (const k of ['b', 's', 'c']) if (d.tendencias?.[k]) tr[k] = vivo[k] ? aoVivo(d.tendencias[k], vivo[k]) : d.tendencias[k];
    const mercado = tr.b && tr.s && tr.c ? { b: tr.b.p, s: tr.s.p, c: tr.c.p } : null, j = juntar({ eco: d.economia, mon: d.monetario, mercado }); if (!j) return null;
    return { ...j, tr, economia: d.economia || null, monetario: d.monetario || null, fora: mercado ? r(porMercado(mercado.b, mercado.s, mercado.c).fora) : null, freq: d.frequencias?.[j.estagio] || null, proximo: proximo(j.estagio), gatilhos: gatilhos(j.estagio, tr, d.economia, d.monetario) };
  }
  /** Consolidado: média dos pesos das regiões pelo tamanho da economia. */
  function consolidar(leituras, tamanhos) {
    const v = Object.entries(leituras).filter(([, x]) => x); const t = v.reduce((a, [k]) => a + (tamanhos[k] || 0), 0); if (!t) return null;
    const pesos = ESTAGIOS.map((_, i) => r(v.reduce((a, [k, x]) => a + x.pesos[i] * tamanhos[k], 0) / t)), n = topo(pesos); return { estagio: n, nome: ESTAGIOS[n - 1].nome, pesos, regioes: v.map(([k, x]) => [k, x.estagio]) };
  }
  return Object.freeze({ ESTAGIOS, tendencia, aoVivo, porMercado, porEconomia, porMonetario, economia, monetario, juntar, historico, frequencia, gatilhos, ler, consolidar, proximo });
});
