/* v1434 — Motor único de risco da carteira (Central de Risco, etapa 1).
 * Uma só fonte de cálculo para o Início (painel da carteira), o Laboratório Quant (estresse) e o
 * Comitê de Risco do Conselho. Regra §9: o código calcula, a IA só interpreta.
 *
 * O que calcula (tudo no aparelho, nada vai ao Supabase):
 *  - exposição por ativo, setor, país, moeda econômica e classe (sem rede);
 *  - com candles diários públicos (Yahoo via Cloudflare, cache de borda): volatilidade de cada ativo
 *    e da carteira, perda provável em 1 dia (95%) e perda média nos 5% piores dias, maior queda
 *    (drawdown) da carteira de hoje, correlação entre ativos, quanto cada ativo pesa no RISCO
 *    (e não só no valor), sensibilidade ao dólar, aos juros (IRFM11) e à inflação/juro real (IMAB11),
 *    liquidez (dias para zerar usando 20% do volume médio);
 *  - estresse com preços REAIS de crises (2008, Joesley Day, Covid, fim de 2024): só entra quem tinha
 *    preço na época; o resto aparece como "sem dado", nunca estimado.
 * Ativos cotados em dólar viram retornos em reais com o USDBRL do mesmo dia.
 * Sem timers, sem polling: só calcula quando a pessoa toca em "Calcular". */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioRiscoCarteira = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 'v1434';
  const BASE = 'https://diario-trader.lucianosilva43567.workers.dev/v1/candles';
  const LIMITES = Object.freeze({
    ativo: w.DiarioRiskHub?.LIMITES?.ativo ?? 20,
    top3: w.DiarioRiskHub?.LIMITES?.top3 ?? 60,
    setor: w.DiarioRiskHub?.LIMITES?.setor ?? 35, // v1520: limites unificados com o Motor Central de Risco
    corrAlta: 0.7, // correlação a partir da qual dois ativos "andam juntos"
    minRetornos: 120, // amostra mínima de retornos diários alinhados
    janela: 252, // até 1 ano de pregões
    r2Min: 0.1, // abaixo disso a sensibilidade é tratada como relação fraca
    participacao: 0.2, // fração do volume diário usada para medir liquidez
    liquidezDias: 1, // alerta quando zerar a posição levaria mais que isso
    riscoExtra: 10, // alerta quando a fatia no risco passa a fatia no valor em 10 pontos ou mais
    maxAtivos: 15,
  });
  /* Janelas reais de crise (do pico ao fundo do Ibovespa). Ids iguais aos do Laboratório Quant. */
  const CENARIOS = Object.freeze([
    { id: 'subprime', nome: 'Crise global (set–out/2008)', de: '2008-09-12', ate: '2008-10-27' },
    { id: 'joesley', nome: 'Joesley Day (17–18/mai/2017)', de: '2017-05-17', ate: '2017-05-18' },
    { id: 'covid', nome: 'Covid (fev–mar/2020)', de: '2020-02-19', ate: '2020-03-23' },
    { id: 'juros', nome: 'Estresse fiscal e juros (nov–dez/2024)', de: '2024-11-26', ate: '2024-12-18' },
  ]);
  /* Fatores de sensibilidade: preços de mercado usados como termômetro (não são a taxa em si). */
  const FATORES = Object.freeze([
    { id: 'dolar', tk: 'USDBRL', nome: 'Dólar (USDBRL)', leitura: 'quando o dólar sobe 1%' },
    { id: 'juros', tk: 'IRFM11', nome: 'Juros prefixados (IRFM11)', leitura: 'quando o IRFM11 sobe 1% (juros futuros caindo)' },
    { id: 'inflacao', tk: 'IMAB11', nome: 'Juro real e inflação (IMAB11)', leitura: 'quando o IMAB11 sobe 1% (juro real caindo)' },
    { id: 'juros_eua', tk: 'TLT', nome: 'Juros dos EUA (TLT)', leitura: 'quando o TLT sobe 1% (Treasuries longas com juros caindo)', soComUsd: 10 },
  ]);
  const CRIPTO_OK = /^(BTC|ETH|SOL|XRP)/;

  const fin = (x) => typeof x === 'number' && Number.isFinite(x);
  const r2 = (x) => (fin(x) ? Math.round(x * 100) / 100 : null);
  const r4 = (x) => (fin(x) ? Math.round(x * 10000) / 10000 : null);
  const soma = (a) => a.reduce((s, x) => s + x, 0);
  const media = (a) => (a.length ? soma(a) / a.length : NaN);
  const tkNorm = (t) => String(t || '').trim().toUpperCase().replace(/\.SA$/, '');

  /* ---------------- classificação e exposição (sem rede) ---------------- */
  function classificar(p) {
    const cl = String(p?.cl || '').toLowerCase(), mk = String(p?.mk || '').toUpperCase(), tk = tkNorm(p?.tk);
    if (cl === 'cripto' || mk === 'CR') return { classe: 'Cripto', pais: 'Global (cripto)', moeda: 'USD', converte: true, serie: CRIPTO_OK.test(tk) };
    if (cl === 'bdr') return { classe: 'BDR', pais: 'Exterior (via BDR)', moeda: 'USD', converte: false, serie: true };
    if (cl === 'acao_ext' || cl === 'etf_ext' || mk === 'US') return { classe: cl === 'etf_ext' ? 'ETF exterior' : 'Ação exterior', pais: 'EUA', moeda: 'USD', converte: true, serie: true };
    if (cl === 'tesouro' || cl === 'rf') return { classe: 'Renda fixa', pais: 'Brasil', moeda: 'BRL', converte: false, serie: false };
    if (cl === 'fii') return { classe: 'FII', pais: 'Brasil', moeda: 'BRL', converte: false, serie: true };
    if (cl === 'etf') return { classe: 'ETF Brasil', pais: 'Brasil', moeda: 'BRL', converte: false, serie: true };
    if (cl === 'acao' || /^[A-Z][A-Z0-9]{3}\d{1,2}$/.test(tk)) return { classe: 'Ação Brasil', pais: 'Brasil', moeda: 'BRL', converte: false, serie: true };
    return { classe: 'Não classificado', pais: 'Não classificado', moeda: 'BRL', converte: false, serie: false };
  }
  function normalizar(pos) {
    const L = (Array.isArray(pos) ? pos : []).map((p) => ({ ...p, tk: tkNorm(p?.tk), v: Number(p?.v ?? p?.val ?? p?.valor) }))
      .filter((p) => p.tk && fin(p.v) && p.v > 0);
    const tot = soma(L.map((p) => p.v));
    return L.map((p) => ({ ...p, peso: tot > 0 ? (p.v / tot) * 100 : 0, setor: p.setor || 'Sem setor', info: classificar(p) })).sort((a, b) => b.v - a.v);
  }
  function agrupa(L, f) {
    const m = new Map();
    for (const p of L) m.set(f(p), (m.get(f(p)) || 0) + p.peso);
    return [...m.entries()].map(([k, v]) => [k, r2(v)]).sort((a, b) => b[1] - a[1]);
  }
  function exposicao(pos) {
    const L = normalizar(pos);
    const total = soma(L.map((p) => p.v));
    if (!L.length) return { total: 0, n: 0, porAtivo: [], porSetor: [], porPais: [], porMoeda: [], porClasse: [], top1: null, top3: 0, usdPct: 0, alertas: [] };
    const porSetor = agrupa(L, (p) => p.setor), porMoeda = agrupa(L, (p) => p.info.moeda);
    const top3 = r2(soma(L.slice(0, 3).map((p) => p.peso)));
    const alertas = [];
    if (L[0].peso > LIMITES.ativo) alertas.push({ tipo: 'concentracao', nivel: 'alto', texto: `${L[0].tk} é ${r2(L[0].peso)}% da carteira (limite prudente: ${LIMITES.ativo}%).` });
    if (L.length > 3 && top3 > LIMITES.top3) alertas.push({ tipo: 'concentracao', nivel: 'medio', texto: `As 3 maiores posições somam ${top3}% (limite prudente: ${LIMITES.top3}%).` });
    const setorTop = porSetor.find(([k]) => k !== 'Sem setor');
    if (setorTop && setorTop[1] > LIMITES.setor) alertas.push({ tipo: 'setor', nivel: 'medio', texto: `O setor ${setorTop[0]} é ${setorTop[1]}% da carteira (limite prudente: ${LIMITES.setor}%).` });
    return {
      total, n: L.length,
      porAtivo: L.map((p) => ({ tk: p.tk, peso: r2(p.peso), classe: p.info.classe })),
      porSetor, porPais: agrupa(L, (p) => p.info.pais), porMoeda, porClasse: agrupa(L, (p) => p.info.classe),
      top1: { tk: L[0].tk, peso: r2(L[0].peso) }, top3,
      usdPct: r2((porMoeda.find(([k]) => k === 'USD') || [0, 0])[1]),
      alertas,
    };
  }

  /* ---------------- séries ---------------- */
  /* Dia do pregão em UTC somando 3 h: ações BR/EUA, cripto (00:00 UTC) e câmbio (23:00/00:00 UTC) caem no dia certo. */
  const diaDe = (t) => new Date((Number(t) < 1e12 ? Number(t) * 1000 : Number(t)) + 3 * 3600e3).toISOString().slice(0, 10);
  function porDia(candles) {
    const m = new Map();
    for (const b of Array.isArray(candles) ? candles : []) {
      const t = Array.isArray(b) ? b[0] : (b?.t ?? b?.time), c = Number(Array.isArray(b) ? b[4] : (b?.c ?? b?.close)), v = Number(Array.isArray(b) ? b[5] : (b?.v ?? b?.volume));
      if (t == null || !(c > 0)) continue;
      m.set(diaDe(t), { c, v: fin(v) ? v : 0 });
    }
    return m;
  }
  const retornos = (m, dias) => dias.slice(1).map((d, i) => m.get(d).c / m.get(dias[i]).c - 1);
  function estat(a, b) {
    const ma = media(a), mb = media(b);
    let c = 0, va = 0, vb = 0;
    for (let i = 0; i < a.length; i++) { c += (a[i] - ma) * (b[i] - mb); va += (a[i] - ma) ** 2; vb += (b[i] - mb) ** 2; }
    const n = a.length;
    return { cov: n > 1 ? c / (n - 1) : NaN, varA: n > 1 ? va / (n - 1) : NaN, varB: n > 1 ? vb / (n - 1) : NaN, corr: va > 0 && vb > 0 ? c / Math.sqrt(va * vb) : NaN };
  }
  const desvio = (a) => { const m = media(a); return a.length > 1 ? Math.sqrt(soma(a.map((x) => (x - m) ** 2)) / (a.length - 1)) : NaN; };

  /* ---------------- métricas com séries ---------------- */
  /* entrada: { pos, series: {TK: candles}, fx: candles USDBRL, fatores: {IRFM11: candles, ...} } */
  function metricas({ pos, series = {}, fx = null, fatores = {}, ibov = null } = {}) {
    const L = normalizar(pos);
    const totalCarteira = soma(L.map((p) => p.v));
    const fxM = fx ? porDia(fx) : null;
    const semSerie = [], semCambio = [], curtas = [];
    let cand = [];
    for (const p of L.slice(0, LIMITES.maxAtivos)) {
      if (!p.info.serie) { semSerie.push(p.tk); continue; }
      const m = porDia(series[p.tk]);
      if (m.size < LIMITES.minRetornos + 1) { curtas.push(p.tk); continue; }
      if (p.info.converte && !(fxM && fxM.size)) { semCambio.push(p.tk); continue; }
      cand.push({ p, m });
    }
    for (const p of L.slice(LIMITES.maxAtivos)) semSerie.push(p.tk);
    /* Datas comuns; se um ativo recente encurta demais a amostra, ele sai (e aparece como "histórico curto"). */
    let dias = [];
    for (;;) {
      const mapas = cand.map((x) => x.m).concat(cand.some((x) => x.p.info.converte) ? [fxM] : []);
      dias = mapas.length ? [...mapas[0].keys()].filter((d) => mapas.every((m) => m.has(d))).sort().slice(-(LIMITES.janela + 1)) : [];
      if (dias.length >= LIMITES.minRetornos + 1 || cand.length <= 2) break;
      cand.sort((a, b) => b.m.size - a.m.size);
      curtas.push(cand.pop().p.tk);
    }
    const base = { versao: VERSAO, totalCarteira, semSerie, semCambio, curtas, limites: LIMITES };
    if (cand.length < 1 || dias.length < LIMITES.minRetornos + 1) return { ...base, erro: `Amostra insuficiente: preciso de pelo menos ${LIMITES.minRetornos} retornos diários alinhados.` };
    const fxR = fxM && dias.every((d) => fxM.has(d)) ? retornos(fxM, dias) : null;
    const R = cand.map((x) => {
      const r = retornos(x.m, dias);
      return x.p.info.converte ? r.map((ri, t) => (1 + ri) * (1 + fxR[t]) - 1) : r;
    });
    const valorIncl = soma(cand.map((x) => x.p.v));
    const wts = cand.map((x) => x.p.v / valorIncl);
    const port = R[0].map((_, t) => soma(R.map((r, i) => r[t] * wts[i])));
    const n = port.length;
    /* perda provável e perda média nos piores dias */
    const ord = port.slice().sort((a, b) => a - b), k = Math.max(1, Math.floor(n * 0.05));
    const var95 = -ord[k - 1], cvar95 = -media(ord.slice(0, k));
    /* maior queda da carteira de hoje (pesos atuais) */
    let idx = 1, pico = 1, picoDia = dias[0], dd = 0, ddPico = dias[0], ddVale = dias[0];
    port.forEach((r, t) => { idx *= 1 + r; if (idx > pico) { pico = idx; picoDia = dias[t + 1]; } const q = idx / pico - 1; if (q < dd) { dd = q; ddPico = picoDia; ddVale = dias[t + 1]; } });
    /* volatilidade e quanto cada ativo pesa no risco */
    const sdP = desvio(port), varP = sdP ** 2;
    const ativos = cand.map((x, i) => {
      const e = estat(R[i], port), sd = desvio(R[i]);
      const contrib = varP > 0 ? (wts[i] * e.cov) / varP : NaN;
      return { tk: x.p.tk, classe: x.p.info.classe, pesoValor: r2(wts[i] * 100), pesoRisco: r2(contrib * 100), volAnual: r2(sd * Math.sqrt(252) * 100) };
    });
    const somaWsd = soma(ativos.map((a, i) => wts[i] * desvio(R[i])));
    /* correlação */
    const pares = [];
    let somaC = 0, pesoC = 0;
    for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
      const c = estat(R[i], R[j]).corr;
      if (!fin(c)) continue;
      somaC += c * wts[i] * wts[j]; pesoC += wts[i] * wts[j];
      if (c >= LIMITES.corrAlta) pares.push([cand[i].p.tk, cand[j].p.tk, r2(c)]);
    }
    pares.sort((a, b) => b[2] - a[2]);
    /* sensibilidade a fatores (beta da carteira no mesmo dia) */
    const usdPct = soma(L.filter((p) => p.info.moeda === 'USD').map((p) => p.peso));
    const sens = [];
    for (const f of FATORES) {
      if (f.soComUsd && usdPct < f.soComUsd) continue;
      const m = f.tk === 'USDBRL' ? fxM : (fatores[f.tk] ? porDia(fatores[f.tk]) : null);
      if (!m || !m.size) { sens.push({ id: f.id, nome: f.nome, erro: 'sem dados do fator agora' }); continue; }
      const pares2 = [];
      for (let t = 1; t < dias.length; t++) if (m.has(dias[t]) && m.has(dias[t - 1])) pares2.push([port[t - 1], m.get(dias[t]).c / m.get(dias[t - 1]).c - 1]);
      if (pares2.length < LIMITES.minRetornos) { sens.push({ id: f.id, nome: f.nome, erro: `amostra curta (${pares2.length} dias)` }); continue; }
      const e = estat(pares2.map((x) => x[0]), pares2.map((x) => x[1]));
      const beta = e.varB > 0 ? e.cov / e.varB : NaN, rq = fin(e.corr) ? e.corr ** 2 : NaN;
      sens.push({ id: f.id, nome: f.nome, leitura: f.leitura, beta: r2(beta), r2: r2(rq), n: pares2.length, fraca: !(rq >= LIMITES.r2Min) });
    }
    /* v1737: raio-X contra o Ibovespa, só nos dias em que os dois têm preço */
    let raioX = null; const ibM = ibov ? porDia(ibov) : null;
    if (ibM?.size) { const idxs = dias.map((d, i) => i).filter((i) => ibM.has(dias[i])), pr = [], ir = []; for (let k = 1; k < idxs.length; k++) { let v = 1; for (let t = idxs[k - 1]; t < idxs[k]; t++) v *= 1 + port[t]; pr.push(v - 1); ir.push(ibM.get(dias[idxs[k]]).c / ibM.get(dias[idxs[k - 1]]).c - 1); } raioX = (w.DiarioRaioX || (typeof require === 'function' ? require('../shared/raio-x-v1737.js') : null))?.carteira(pr, ir, idxs.map((i) => dias[i])) || null; }
    /* liquidez: 20% do volume financeiro médio dos últimos 60 pregões */
    const fxUlt = fxM && fxM.size ? [...fxM.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).at(-1)[1].c : null;
    const liquidez = cand.map((x) => {
      if (x.p.info.classe === 'Cripto') return { tk: x.p.tk, erro: 'volume da fonte não é comparável para cripto' };
      const ult = [...x.m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(-60).map(([, b]) => b).filter((b) => b.v > 0);
      if (ult.length < 20) return { tk: x.p.tk, erro: 'sem volume na fonte' };
      const mult = x.p.info.converte ? fxUlt : 1;
      if (!(mult > 0)) return { tk: x.p.tk, erro: 'sem câmbio' };
      const adv = media(ult.map((b) => b.c * b.v)) * mult;
      return { tk: x.p.tk, volumeMedioBRL: Math.round(adv), dias: r2(x.p.v / (LIMITES.participacao * adv)), amostra: ult.length };
    }).sort((a, b) => (b.dias ?? -1) - (a.dias ?? -1));
    /* alertas de risco que não aparecem na distribuição percentual */
    const alertas = [];
    for (const a of ativos) if (fin(a.pesoRisco) && a.pesoRisco - a.pesoValor >= LIMITES.riscoExtra) alertas.push({ tipo: 'risco_oculto', nivel: 'medio', texto: `${a.tk} é ${a.pesoValor}% do valor, mas responde por ${a.pesoRisco}% do risco da carteira.` });
    for (const [a, b, c] of pares.slice(0, 3)) alertas.push({ tipo: 'correlacao', nivel: 'medio', texto: `${a} e ${b} andam juntos (correlação ${String(c).replace('.', ',')} em ${n} pregões): na prática é a mesma aposta.` });
    for (const l of liquidez) if (fin(l.dias) && l.dias > LIMITES.liquidezDias) alertas.push({ tipo: 'liquidez', nivel: l.dias > 5 ? 'alto' : 'medio', texto: `Zerar ${l.tk} levaria cerca de ${String(r2(l.dias)).replace('.', ',')} pregões usando 20% do volume médio.` });
    return {
      ...base,
      em: Date.now(), ate: dias.at(-1), de: dias[0], amostra: n,
      n: cand.length, incluidos: cand.map((x) => x.p.tk),
      valorIncluido: valorIncl, coberturaPct: r2((valorIncl / totalCarteira) * 100),
      volCarteira: r2(sdP * Math.sqrt(252) * 100),
      var95Pct: r2(var95 * 100), var95: Math.round(var95 * valorIncl),
      cvar95Pct: r2(cvar95 * 100), cvar95: Math.round(cvar95 * valorIncl),
      drawdown: { pct: r2(dd * 100), pico: ddPico, vale: ddVale },
      diversificacaoPct: somaWsd > 0 ? r2((1 - sdP / somaWsd) * 100) : null,
      correlacaoMedia: pesoC > 0 ? r2(somaC / pesoC) : null,
      ativos, pares, sens, liquidez, alertas,
      retornos: port.map(r4), raioX,
      usdPct: r2(usdPct),
      base: 'Retornos diários em reais (ativos em dólar convertidos pelo USDBRL do dia); pesos atuais da carteira; fechamentos do Yahoo Finance via Cloudflare, sem ajuste por proventos.',
    };
  }

  /* ---------------- estresse com preços reais ---------------- */
  function precoAte(m, dia) {
    let melhor = null;
    for (const [d, b] of m) if (d <= dia && (!melhor || d > melhor[0])) melhor = [d, b.c];
    return melhor;
  }
  function variacao(m, c) {
    if (!m || !m.size) return null;
    const a = precoAte(m, c.de), b = precoAte(m, c.ate);
    if (!a || !b || a[0] === b[0] && c.de !== c.ate) return null;
    /* o preço de partida precisa estar perto do início (até 7 dias antes), senão o ativo não existia */
    if ((Date.parse(c.de) - Date.parse(a[0])) / 864e5 > 7) return null;
    return b[1] / a[1] - 1;
  }
  /* entrada: { pos, janelas: { [cenarioId]: { series: {TK: candles}, fx: candles, ibov: candles } } } */
  function estresse({ pos, janelas = {} } = {}) {
    const L = normalizar(pos);
    const total = soma(L.map((p) => p.v));
    return CENARIOS.map((c) => {
      const j = janelas[c.id] || {}, fxM = j.fx ? porDia(j.fx) : null, fxVar = variacao(fxM, c);
      let perda = 0, coberto = 0;
      const semDado = [], itens = [];
      for (const p of L) {
        if (!p.info.serie) { semDado.push(p.tk); continue; }
        let r = variacao(j.series?.[p.tk] ? porDia(j.series[p.tk]) : null, c);
        if (r != null && p.info.converte) r = fxVar == null ? null : (1 + r) * (1 + fxVar) - 1;
        if (r == null) { semDado.push(p.tk); continue; }
        perda += p.v * r; coberto += p.v;
        itens.push({ tk: p.tk, pct: r2(r * 100) });
      }
      const ibov = variacao(j.ibov ? porDia(j.ibov) : null, c);
      return {
        id: c.id, nome: c.nome, de: c.de, ate: c.ate,
        pct: coberto > 0 ? r2((perda / coberto) * 100) : null,
        valor: Math.round(perda),
        coberturaPct: total > 0 ? r2((coberto / total) * 100) : 0,
        ibovPct: ibov == null ? null : r2(ibov * 100),
        dolarPct: fxVar == null ? null : r2(fxVar * 100),
        itens: itens.sort((a, b) => a.pct - b.pct), semDado,
      };
    });
  }

  /* ---------------- mudanças desde o último cálculo ---------------- */
  function resumo(m, exp) {
    return { em: m.em, ate: m.ate, volCarteira: m.volCarteira, var95Pct: m.var95Pct, pares: (m.pares || []).map((p) => p[0] + '|' + p[1]), usdPct: exp?.usdPct ?? m.usdPct, top1: exp?.top1 || null };
  }
  function compararSnapshot(atual, anterior) {
    if (!atual || !anterior || anterior.ate === atual.ate && anterior.em === atual.em) return [];
    const out = [], data = anterior.ate ? anterior.ate.split('-').reverse().join('/') : 'o último cálculo';
    if (fin(atual.volCarteira) && fin(anterior.volCarteira) && anterior.volCarteira > 0) {
      const v = atual.volCarteira / anterior.volCarteira - 1;
      if (Math.abs(v) >= 0.25) out.push({ tipo: 'mudanca', nivel: v > 0 ? 'alto' : 'info', texto: `A volatilidade da carteira foi de ${String(anterior.volCarteira).replace('.', ',')}% para ${String(atual.volCarteira).replace('.', ',')}% ao ano desde ${data}.` });
    }
    const novos = (atual.pares || []).filter((p) => !(anterior.pares || []).includes(p));
    if (novos.length) out.push({ tipo: 'mudanca', nivel: 'medio', texto: `Novo par andando junto desde ${data}: ${novos.slice(0, 3).map((p) => p.replace('|', ' e ')).join(' · ')}.` });
    if (fin(atual.usdPct) && fin(anterior.usdPct) && Math.abs(atual.usdPct - anterior.usdPct) >= 10) out.push({ tipo: 'mudanca', nivel: 'info', texto: `A exposição ao dólar foi de ${String(anterior.usdPct).replace('.', ',')}% para ${String(atual.usdPct).replace('.', ',')}% desde ${data}.` });
    return out;
  }

  /* ---------------- camada do aparelho: busca, cache em memória e último resultado ---------------- */
  const cache = new Map();
  let ultimoCalc = null, ultimoEst = null;
  function dono() { try { return (typeof syncOwner === 'function' && syncOwner()) || (typeof SESS !== 'undefined' && SESS?.uid) || 'local'; } catch { return 'local'; } }
  const identidade = (pos) => JSON.stringify([dono(), normalizar(pos).map((p) => [p.tk, Math.round(p.v)]).sort()]);
  const SNAP = () => 'risco-carteira-v1434:' + dono();
  function posAtual() {
    try {
      if (typeof w.pfCalc === 'function') return (w.pfCalc().pos || []).filter((p) => +p.q > 0 && +p.v > 0);
    } catch {}
    return [];
  }
  async function buscar(ativo, q, signal) {
    const url = BASE + '?ativo=' + encodeURIComponent(ativo) + q;
    const hit = cache.get(url);
    if (hit && Date.now() - hit.em < 6 * 3600e3) return hit.c;
    const r = await fetch(url, { credentials: 'omit', mode: 'cors', signal, headers: { Accept: 'application/json' } });
    if (!r.ok) return null;
    const d = await r.json().catch(() => null);
    const c = Array.isArray(d?.candles) ? d.candles : null;
    if (c) cache.set(url, { em: Date.now(), c });
    return c;
  }
  async function emLotes(tarefas, n = 4) {
    const out = new Array(tarefas.length);
    for (let i = 0; i < tarefas.length; i += n) {
      const parte = await Promise.all(tarefas.slice(i, i + n).map((f) => f().catch(() => null)));
      parte.forEach((v, k) => { out[i + k] = v; });
    }
    return out;
  }
  async function calcular(pos = posAtual(), { signal } = {}) {
    const L = normalizar(pos);
    if (L.length < 1) return { erro: 'Cadastre posições na Carteira para calcular o risco.' };
    const id = identidade(pos);
    const alvo = L.slice(0, LIMITES.maxAtivos).filter((p) => p.info.serie);
    const usd = soma(L.filter((p) => p.info.moeda === 'USD').map((p) => p.peso));
    const fat = FATORES.filter((f) => f.tk !== 'USDBRL' && !(f.soComUsd && usd < f.soComUsd));
    const q = '&intervalo=1d';
    const res = await emLotes([...alvo.map((p) => () => buscar(p.tk, q, signal)), () => buscar('USDBRL', q, signal), ...fat.map((f) => () => buscar(f.tk, q, signal)), () => buscar('IBOV', q, signal)]);
    const series = {};
    alvo.forEach((p, i) => { if (res[i]) series[p.tk] = res[i]; });
    const fx = res[alvo.length], fatores = {};
    fat.forEach((f, i) => { if (res[alvo.length + 1 + i]) fatores[f.tk] = res[alvo.length + 1 + i]; });
    const m = metricas({ pos, series, fx, fatores, ibov: res[alvo.length + 1 + fat.length] });
    const exp = exposicao(pos);
    if (!m.erro) {
      const atual = resumo(m, exp);
      let ant = null;
      try { ant = JSON.parse(w.localStorage?.getItem(SNAP()) || 'null'); } catch {}
      m.mudancas = compararSnapshot(atual, ant);
      try { w.localStorage?.setItem(SNAP(), JSON.stringify(atual)); } catch {}
    }
    m.exposicao = exp;
    m.identidade = id;
    ultimoCalc = m;
    return m;
  }
  async function testarCrises(pos = posAtual(), { signal } = {}) {
    const L = normalizar(pos).filter((p) => p.info.serie);
    const janelas = {};
    for (const c of CENARIOS) {
      const q = '&de=' + c.de + '&ate=' + c.ate;
      const res = await emLotes([...L.map((p) => () => buscar(p.tk, q, signal)), () => buscar('USDBRL', q, signal), () => buscar('IBOV', q, signal)]);
      const series = {};
      L.forEach((p, i) => { if (res[i]) series[p.tk] = res[i]; });
      janelas[c.id] = { series, fx: res[L.length], ibov: res[L.length + 1] };
    }
    ultimoEst = { em: Date.now(), identidade: identidade(pos), cenarios: estresse({ pos, janelas }) };
    return ultimoEst;
  }
  const valido = (x) => x && !x.erro && x.identidade === identidade(posAtual()) && Date.now() - x.em < 864e5;
  const ultimo = () => (valido(ultimoCalc) ? ultimoCalc : null);
  const ultimoEstresse = () => (ultimoEst && ultimoEst.identidade === identidade(posAtual()) && Date.now() - ultimoEst.em < 864e5 ? ultimoEst : null);

  return Object.freeze({ VERSAO, LIMITES, CENARIOS, FATORES, classificar, exposicao, metricas, estresse, compararSnapshot, resumo, diaDe, calcular, testarCrises, ultimo, ultimoEstresse, posAtual });
});
