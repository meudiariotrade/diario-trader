/* v1694 — Ciclo econômico em 6 estágios (ideia de Martin Pring), com quatro verificações independentes:
 *  1. ciclo econômico: atividade e emprego contra a própria tendência, mais os indicadores antecedentes (sem duplicar bolsa/NFCI);
 *  2. ciclo monetário: juros, inflação, crédito e condições financeiras viram uma nota de aperto (−1 frouxo, +1 apertado);
 *  3. intermercado: títulos, ações e commodities contra a média de 12 meses (tendência longa, não 4 semanas);
 *  4. transição: escore relativo de cada estágio e o que aconteceu 6 meses depois nas outras vezes (só mercado).
 * Funções puras: o coletor (scripts/atualizar-ciclo-economico.mjs) e a tela usam as mesmas contas.
 * Os números por estágio são ESCORES RELATIVOS do modelo (média geométrica / pool logarítmico temperado), não probabilidade calibrada. */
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
  const norma = (a) => { const t = a.reduce((x, y) => x + y, 0); return t > 0 ? a.map((x) => x / t) : a.map(() => 1 / a.length); };

  /** Arredondamento pelo método do maior resto (Hamilton) para que percentuais exibidos sempre somem exatamente 100%. */
  function arredondar100(pesos) {
    if (!Array.isArray(pesos) || !pesos.length) return [];
    const n = norma(pesos.map((x) => (Number.isFinite(x) && x > 0 ? x : 0)));
    const exatos = n.map((x) => x * 100);
    const pisos = exatos.map((x) => Math.floor(x));
    let falta = 100 - pisos.reduce((a, b) => a + b, 0);
    const ordem = exatos.map((x, i) => ({ i, resto: x - pisos[i] })).sort((a, b) => b.resto - a.resto || a.i - b.i);
    for (let k = 0; k < ordem.length && falta > 0; k++) { pisos[ordem[k].i]++; falta--; }
    return pisos;
  }

  /** Calcula defasagem aproximada em dias entre um mês AAAA-MM (fim do mês) e uma data ISO de referência. */
  function defasagemDias(mesRef, refIso) {
    const m = /^(\d{4})-(\d{2})$/.exec(String(mesRef || ''));
    if (!m) return null;
    const ref = refIso ? new Date(refIso) : new Date();
    if (!Number.isFinite(ref.getTime())) return null;
    const fimMes = new Date(Date.UTC(Number(m[1]), Number(m[2]), 0)); // último dia do mês
    return Math.max(0, Math.round((ref.getTime() - fimMes.getTime()) / 86400000));
  }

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
  const gauss = (d2, sg) => Math.exp(-d2 / (2 * sg * sg));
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

  /** Combina distribuições pelos métodos disponíveis para auditoria:
   *  - 'geometrica' (padrão v1694): média geométrica temperada (Logarithmic Opinion Pool com peso 1/K).
   *    Evita superconfiança artificial do produto Naive Bayes quando as verificações são incertas ou correlacionadas.
   *  - 'aritmetica': média simples dos escores.
   *  - 'produto_naive': multiplicação direta da v1693 (mantida só para comparação). */
  function combinarDistribuicoes(vetores, metodo = 'geometrica') {
    const k = vetores.length;
    if (!k) return [];
    if (metodo === 'aritmetica') return norma(ESTAGIOS.map((_, i) => vetores.reduce((a, p) => a + p[i], 0) / k));
    if (metodo === 'produto_naive') return norma(ESTAGIOS.map((_, i) => vetores.reduce((a, p) => a * Math.max(p[i], 1e-9), 1)));
    return norma(ESTAGIOS.map((_, i) => Math.pow(vetores.reduce((a, p) => a * Math.max(p[i], 1e-9), 1), 1 / k)));
  }

  /** Junta as três leituras. Cada uma vota sozinha; o escore final usa pool geométrico temperado (v1694). Falta uma: segue com as outras e avisa. */
  function juntar({ eco = null, mon = null, mercado = null }) {
    const v = [];
    if (eco) v.push(['economia', porEconomia(eco.nivel, eco.dir)]);
    if (mon) v.push(['monetario', porMonetario(mon.aperto)]);
    if (mercado) v.push(['mercado', porMercado(mercado.b, mercado.s, mercado.c).pesos]);
    if (!v.length) return null;
    const matriz = v.map(([, p]) => p);
    const pesosGeo = combinarDistribuicoes(matriz, 'geometrica');
    const pesosAri = combinarDistribuicoes(matriz, 'aritmetica');
    const pesosNaive = combinarDistribuicoes(matriz, 'produto_naive');
    const n = topo(pesosGeo);
    const votos = Object.fromEntries(v.map(([k, p]) => [k, { estagio: aponta(p), combina: p[n - 1] >= 0.75 * Math.max(...p), peso: r(p[n - 1]), pesos: p.map((x) => r(x)) }]));
    const seg = [...pesosGeo.keys()].sort((a, b) => pesosGeo[b] - pesosGeo[a])[1] + 1;
    const aFavor = Object.values(votos).filter((x) => x.combina).length;
    const divergentes = Object.values(votos).map((x) => x.estagio).filter((x) => x !== null);
    const vencedoresClaros = divergentes.length;
    const insuficiente = v.length < 2; // S1: 1 verificação não configura divergência, mas insuficiência de evidências
    const conflitoDireto = !insuficiente && divergentes.length >= 2 && new Set(divergentes).size >= 2 && aFavor < v.length;
    const divergencia = !insuficiente && (conflitoDireto || aFavor < 2);
    const margem = pesosGeo[n - 1] - pesosGeo[seg - 1];
    const firmeza = insuficiente
      ? 'insuficiente'
      : (aFavor < 2 || conflitoDireto)
        ? 'dividida'
        : (pesosGeo[n - 1] >= 0.35 && aFavor === v.length && margem >= 0.08 && vencedoresClaros >= 1)
          ? 'firme'
          : (pesosGeo[n - 1] >= 0.24)
            ? 'provável'
            : 'indefinida';
    return {
      estagio: n,
      nome: ESTAGIOS[n - 1].nome,
      pesos: pesosGeo.map((x) => r(x)),
      pct: arredondar100(pesosGeo),
      segundo: seg,
      margem: r(margem),
      votos,
      a_favor: aFavor,
      de: v.length,
      vencedores_claros: vencedoresClaros,
      insuficiente,
      firmeza,
      divergencia,
      metodo_combinacao: 'geometrica_temperada',
      comparacao: {
        geometrica: pesosGeo.map((x) => r(x)),
        aritmetica: pesosAri.map((x) => r(x)),
        produto_naive_v1693: pesosNaive.map((x) => r(x)),
      },
    };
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
  /** O que precisa acontecer para o quadro virar o estágio seguinte (texto fiel à posição real contra a MM12). */
  function gatilhos(n, tr, eco, mon) {
    const e = ESTAGIOS[n - 1], p = ESTAGIOS[proximo(n) - 1], o = [], nomes = { b: 'Títulos', s: 'Ações', c: 'Commodities' };
    for (const k of ['b', 's', 'c']) {
      if (e[k] === p[k]) continue;
      const t = tr?.[k]; if (!t) continue;
      const virou = t.dir === p[k];
      const distTxt = Number.isFinite(t.dist) ? `${Math.abs(t.dist).toFixed(2).replace('.', ',')}%` : null;
      let txt;
      if (virou) {
        if (t.modo === 'taxa') {
          txt = nomes[k] + (p[k] > 0 ? ' já apontam alta (juro abaixo ou em queda frente à MM12)' : ' já apontam queda (juro acima ou em alta frente à MM12)');
        } else {
          const acimaReal = Number.isFinite(t.dist) && t.dist >= 0;
          if (p[k] > 0) txt = acimaReal ? `${nomes[k]} já estão acima da média de 12 meses${distTxt ? ` (+${distTxt})` : ''}` : `${nomes[k]} ganham inclinação para cima (ainda ${distTxt} abaixo da MM12)`;
          else txt = !acimaReal ? `${nomes[k]} já estão abaixo da média de 12 meses${distTxt ? ` (−${distTxt})` : ''}` : `${nomes[k]} perdem inclinação (ainda +${distTxt} acima da MM12)`;
        }
      } else {
        txt = nomes[k] + ' precisam ' + (p[k] > 0 ? 'sustentar alta acima' : 'passar para baixo') + ' da média de 12 meses';
      }
      o.push({ k, nome: nomes[k], quer: p[k], virou, txt });
    }
    if (eco && p.dir < e.dir - 0.3) o.push({ k: 'eco', nome: 'Atividade', quer: -1, virou: eco.dir < -0.2, txt: eco.dir < -0.2 ? 'Atividade já perde força' : 'Atividade ainda não perdeu força' });
    if (eco && p.dir > e.dir + 0.3) o.push({ k: 'eco', nome: 'Atividade', quer: 1, virou: eco.dir > 0.2, txt: eco.dir > 0.2 ? 'Atividade já melhora' : 'Atividade ainda não melhorou' });
    if (mon && p.aperto > e.aperto + 0.3) o.push({ k: 'mon', nome: 'Juros', quer: 1, virou: mon.aperto > 0.5, txt: mon.aperto > 0.5 ? 'Política monetária já está apertada' : 'Política monetária ainda não está apertada o bastante' });
    return o;
  }

  /** Nova camada explícita de confiança (v1694): separa concordância, qualidade/atualidade dos dados, método e risco de transição. */
  function avaliarConfianca(j, d, gats, freq, refIso) {
    const defasadas = [];
    let maxDias = 0;
    const checar = (nome, mes) => {
      const dias = defasagemDias(mes, refIso);
      if (dias != null) { if (dias > maxDias) maxDias = dias; if (dias > 60) defasadas.push({ nome, mes, dias }); }
    };
    if (d?.economia?.mes) checar('Atividade', d.economia.mes);
    for (const c of d?.componentes || []) if (c?.mes) checar(c.nome, c.mes);
    for (const x of d?.monetario?.itens || []) if (x?.mes) checar(x.nome, x.mes);
    for (const k of ['b', 's', 'c']) if (d?.tendencias?.[k]?.mes && !d.tendencias[k].vivo) checar(d.tendencias[k].nome || k, d.tendencias[k].mes);

    const ecoOk = d?.economia && Number.isFinite(d.economia.usados) && Number.isFinite(d.economia.total) ? d.economia.usados / Math.max(1, d.economia.total) : null;
    const faltaVerif = j.de < 3;
    const qualRotulo = (faltaVerif || defasadas.length >= 2 || (ecoOk != null && ecoOk < 0.7)) ? 'limitada' : (defasadas.length === 1 || (ecoOk != null && ecoOk < 1)) ? 'parcial' : 'boa';
    const concRotulo = j.insuficiente
      ? 'insuficiente'
      : (j.a_favor === j.de && !j.divergencia)
        ? ((j.vencedores_claros ?? 0) === 0 ? 'sem_vencedor_isolado' : 'alta')
        : (j.a_favor >= 2 && !j.divergencia)
          ? 'moderada'
          : 'baixa';

    const gVirou = gats.filter((x) => x.virou).length;
    const razaoG = gats.length ? gVirou / gats.length : 0;
    const riscoTrans = (j.margem < 0.05 || razaoG >= 0.66 || (freq && freq.avancou >= 0.35)) ? 'alto' : (j.margem < 0.1 || razaoG >= 0.33 || (freq && freq.avancou >= 0.2)) ? 'moderado' : 'baixo';

    return {
      estagio_predominante: j.estagio,
      escore_relativo: j.pesos[j.estagio - 1],
      concordancia: { a_favor: j.a_favor, de: j.de, vencedores_claros: j.vencedores_claros ?? 0, insuficiente: !!j.insuficiente, rotulo: concRotulo, divergencia: j.divergencia },
      qualidade_dados: {
        rotulo: qualRotulo,
        verificacoes: `${j.de}/3`,
        atividade_completude: d?.economia ? `${d.economia.usados}/${d.economia.total}` : 'sem dado',
        series_defasadas: defasadas,
        max_defasagem_dias: maxDias,
      },
      confianca_metodologica: 'escore_relativo_nao_calibrado',
      risco_transicao: { rotulo: riscoTrans, gatilhos_ativos: `${gVirou}/${gats.length}`, margem_1_2: j.margem, avanco_hist_6m: freq?.avancou ?? null },
    };
  }

  /** Leitura completa de uma região (d = bloco do arquivo). vivo = { b, s, c } com preços de agora, quando houver. */
  function ler(d, vivo = {}, opts = {}) {
    if (!d) return null;
    const tr = {};
    for (const k of ['b', 's', 'c']) if (d.tendencias?.[k]) tr[k] = vivo[k] ? aoVivo(d.tendencias[k], vivo[k]) : d.tendencias[k];
    const mercado = tr.b && tr.s && tr.c ? { b: tr.b.p, s: tr.s.p, c: tr.c.p } : null;
    const j = juntar({ eco: d.economia, mon: d.monetario, mercado });
    if (!j) return null;
    const freq = d.frequencias?.[j.estagio] || null;
    const gats = gatilhos(j.estagio, tr, d.economia, d.monetario);
    const confianca = avaliarConfianca(j, d, gats, freq, opts.refIso || d.gerado_em);
    return {
      ...j,
      tr,
      economia: d.economia || null,
      monetario: d.monetario || null,
      fora: mercado ? r(porMercado(mercado.b, mercado.s, mercado.c).fora) : null,
      freq,
      proximo: proximo(j.estagio),
      gatilhos: gats,
      confianca,
      perfil_commodities: d.perfil_commodities || null,
      cesta_commodities: d.cesta_commodities || null,
      dupla_contagem_removida: !!d.dupla_contagem_removida,
    };
  }

  /** Consolidado: média dos escores das regiões pelo tamanho da economia (Nominal ou PPP), com cobertura efetiva do PIB mundial. */
  function consolidar(leituras, tamanhos, opts = {}) {
    const v = Object.entries(leituras || {}).filter(([, x]) => x);
    const t = v.reduce((a, [k]) => a + (tamanhos?.[k] || 0), 0);
    if (!t) return null;
    const bruto = ESTAGIOS.map((_, i) => v.reduce((a, [k, x]) => a + x.pesos[i] * (tamanhos[k] || 0), 0) / t);
    const pesos = bruto.map((x) => r(x));
    const n = topo(bruto);
    const refMundial = opts.pibMundial > 0 ? opts.pibMundial : null;
    return {
      estagio: n,
      nome: ESTAGIOS[n - 1].nome,
      pesos,
      pct: arredondar100(bruto),
      regioes: v.map(([k, x]) => [k, x.estagio]),
      modo_peso: opts.modoPeso || 'nominal',
      soma_pib: r(t, 1),
      cobertura_pib_pct: refMundial ? r((t / refMundial) * 100, 1) : null,
    };
  }

  return Object.freeze({
    ESTAGIOS,
    arredondar100,
    defasagemDias,
    tendencia,
    aoVivo,
    porMercado,
    porEconomia,
    porMonetario,
    economia,
    monetario,
    combinarDistribuicoes,
    juntar,
    historico,
    frequencia,
    gatilhos,
    avaliarConfianca,
    ler,
    consolidar,
    proximo,
  });
});
