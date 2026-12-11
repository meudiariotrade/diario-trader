/* v1473 — Motor único da sazonalidade mensal (Terminal › HIST › Sazonalidade e contexto para os outros módulos).
 * Cálculo puro, sem rede e sem DOM. Entrada: o corpo da rota /v1/sazonalidade (meses fechados + mês parcial).
 *
 * Regras (documentadas na tela em "Como calculo"):
 * - Retorno do mês = fechamento do último pregão do mês ÷ fechamento do último pregão do mês anterior − 1.
 * - Só meses fechados entram na estatística. O mês em andamento aparece à parte e nunca entra na média.
 * - Janela de N anos = anos civis (ano atual − N + 1) até o ano atual, sem o mês parcial. Ex.: 10 anos em
 *   dezembro de 2026 = jan/2017 a nov/2026, então dezembro tem 9 observações e os outros meses 10.
 * - Mês sem dado fica fora do denominador. Nada é estimado.
 * - Frequência de alta = meses positivos ÷ meses válidos. "Estável" = variação exatamente zero.
 * - Mediana verdadeira (média dos dois do meio quando o número é par). Desvio-padrão amostral.
 * - Nada é arredondado no cálculo; só na exibição.
 * - Frequência do passado não é probabilidade do futuro.
 */
;(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioSazonalidadeMotor = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const VERSAO = 1473;
  const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const MESES_LONGO = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const JANELAS = [5, 10, 15, 20];
  const AMOSTRA_PEQUENA = 8;
  const fin = (x) => typeof x === 'number' && Number.isFinite(x);
  const ymAnterior = (ym) => { let [a, m] = ym.split('-').map(Number); m -= 1; if (!m) { m = 12; a -= 1; } return `${a}-${String(m).padStart(2, '0')}`; };
  const hojeBR = (agora = Date.now()) => new Date(agora - 3 * 3600 * 1000).toISOString().slice(0, 10);
  const serieIdx = (serie) => (serie === 'rt' ? 2 : 1);

  /** Meses válidos (com retorno) da série pedida, em ordem: [{ym, ano, mes, v, ultimo}]. Ignora o mês de hoje por segurança. */
  function validos(body, serie = 'rp', hoje = hojeBR()) {
    const k = serieIdx(serie), ymHoje = hoje.slice(0, 7), out = [];
    for (const f of body?.meses || []) {
      if (!Array.isArray(f) || !fin(f[k]) || f[0] >= ymHoje) continue;
      out.push({ ym: f[0], ano: +f[0].slice(0, 4), mes: +f[0].slice(5, 7), v: f[k], ultimo: f[3] || null });
    }
    return out;
  }

  /** Cobertura real: período, meses válidos e anos (em décimos, sem arredondar para cima). */
  function cobertura(body, serie = 'rp', hoje = hojeBR()) {
    const v = validos(body, serie, hoje);
    if (!v.length) return { meses: 0, anos: 0, de: null, ate: null, lacunas: body?.lacunas || [] };
    return { meses: v.length, anos: Math.floor((v.length / 12) * 10) / 10, de: v[0].ym, ate: v[v.length - 1].ym, lacunas: (body?.lacunas || []).filter((x) => x >= v[0].ym), primeiroPregao: body?.primeiroPregao || null };
  }

  /** Janela padrão: 20 anos quando a cobertura permite, senão o máximo. */
  function padrao(body, serie = 'rp', hoje = hojeBR()) {
    return cobertura(body, serie, hoje).anos >= 20 ? 20 : 'max';
  }

  function recorte(v, anos, hoje = hojeBR()) {
    if (anos === 'max' || !fin(+anos)) return v;
    const ini = +hoje.slice(0, 4) - +anos + 1;
    return v.filter((x) => x.ano >= ini);
  }

  /** Estatística de uma lista de retornos (com o ano de cada um). */
  function estat(itens) {
    const n = itens.length;
    if (!n) return { n: 0, media: null, mediana: null, dp: null, nPos: 0, nNeg: 0, nEst: 0, pctPos: null, pctNeg: null, pctEst: null, melhor: null, pior: null, anos: [] };
    const vs = itens.map((x) => x.v), ord = [...vs].sort((a, b) => a - b);
    const soma = vs.reduce((a, b) => a + b, 0), media = soma / n;
    const mediana = n % 2 ? ord[(n - 1) / 2] : (ord[n / 2 - 1] + ord[n / 2]) / 2;
    const dp = n > 1 ? Math.sqrt(vs.reduce((a, b) => a + (b - media) ** 2, 0) / (n - 1)) : null;
    const nPos = vs.filter((x) => x > 0).length, nNeg = vs.filter((x) => x < 0).length, nEst = n - nPos - nNeg;
    let melhor = itens[0], pior = itens[0];
    for (const x of itens) { if (x.v > melhor.v) melhor = x; if (x.v < pior.v) pior = x; }
    return { n, media, mediana, dp, nPos, nNeg, nEst, pctPos: (nPos / n) * 100, pctNeg: (nNeg / n) * 100, pctEst: (nEst / n) * 100, melhor: { v: melhor.v, ano: melhor.ano }, pior: { v: pior.v, ano: pior.ano }, anos: itens.map((x) => x.ano) };
  }

  /**
   * Tabela dos 12 meses para uma janela. opts: {serie:'rp'|'rt', anos:5|10|15|20|'max', hoje:'AAAA-MM-DD'}.
   * Cada linha diz também quais anos da janela ficaram sem dado naquele mês.
   */
  function tabela(body, opts = {}) {
    const hoje = opts.hoje || hojeBR(), serie = opts.serie === 'rt' ? 'rt' : 'rp';
    const anos = opts.anos == null ? padrao(body, serie, hoje) : opts.anos;
    const todos = validos(body, serie, hoje), v = recorte(todos, anos, hoje), cob = cobertura(body, serie, hoje);
    const anoHoje = +hoje.slice(0, 4), mesHoje = +hoje.slice(5, 7);
    const ini = anos === 'max' ? (v[0]?.ano ?? anoHoje) : anoHoje - +anos + 1;
    const linhas = MESES.map((nome, i) => {
      const doMes = v.filter((x) => x.mes === i + 1);
      const e = estat(doMes);
      // anos em que esse mês já fechou dentro da janela, mas não há dado
      const esperados = [];
      for (let a = Math.max(ini, v[0]?.ano ?? ini); a <= anoHoje; a++) if (a < anoHoje || i + 1 < mesHoje) esperados.push(a);
      const tem = new Set(e.anos);
      const faltam = cob.de ? esperados.filter((a) => { const ym = `${a}-${String(i + 1).padStart(2, '0')}`; return !tem.has(a) && ym >= cob.de && ym <= cob.ate; }) : [];
      return { mes: i + 1, nome, ...e, faltam, pequena: e.n > 0 && e.n < AMOSTRA_PEQUENA, atual: i + 1 === mesHoje };
    });
    const pedido = anos === 'max' ? null : +anos;
    const insuficiente = pedido != null && cob.anos < pedido;
    return {
      serie, anos, unidade: body?.unidade || '%', linhas,
      janela: v.length ? { de: v[0].ym, ate: v[v.length - 1].ym, meses: v.length, anos: Math.floor((v.length / 12) * 10) / 10 } : null,
      cobertura: cob, insuficiente,
      aviso: insuficiente ? `Só ${fmtAnos(cob.anos)} de histórico nesta fonte; a janela de ${pedido} anos usa tudo o que existe.` : !v.length ? 'Sem meses fechados com dado nesta janela.' : null,
    };
  }

  /** Mês em andamento, à parte. vivo = {px, at, fonte} do preço único do app (Profit primeiro), só para a série de preço. */
  function parcial(body, opts = {}) {
    const hoje = opts.hoje || hojeBR(), ymHoje = hoje.slice(0, 7), serie = opts.serie === 'rt' ? 'rt' : 'rp', pb = body?.unidade === 'pb';
    const p = body?.parcial && body.parcial.mes === ymHoje ? body.parcial : null;
    let base = p?.base || null;
    if (!base && body?.ultimo && body.ultimo.data.slice(0, 7) === ymAnterior(ymHoje)) base = { data: body.ultimo.data, c: body.ultimo.c, a: body.ultimo.a };
    if (!base) return null;
    const vivo = opts.vivo;
    const ultimoDoWorker = p ? p.ate : null;
    if (serie === 'rp' && !pb && vivo && fin(vivo.px) && vivo.px > 0) {
      const t = Date.parse(vivo.at || ''), dataVivo = Number.isFinite(t) ? hojeBR(t) : '';
      if (dataVivo && dataVivo.slice(0, 7) === ymHoje && (!ultimoDoWorker || dataVivo >= ultimoDoWorker)) return { mes: ymHoje, v: vivo.px / base.c - 1, ate: vivo.at || hoje, base: base.data, fonte: vivo.fonte || 'cotação do app', serie };
    }
    if (!p) return null;
    const v = serie === 'rt' ? p.rt : p.rp;
    return fin(v) ? { mes: ymHoje, v, ate: p.ate, base: base.data, fonte: 'Yahoo Finance', serie } : null;
  }

  /** O mesmo mês nas janelas 5/10/15/20/máximo, para ver se o padrão é estável. */
  function comparar(body, serie = 'rp', hoje = hojeBR()) {
    const jan = [...JANELAS, 'max'];
    const tabs = Object.fromEntries(jan.map((a) => [a, tabela(body, { serie, anos: a, hoje })]));
    return MESES.map((nome, i) => ({ mes: i + 1, nome, por: Object.fromEntries(jan.map((a) => { const l = tabs[a].linhas[i]; return [a, { n: l.n, media: l.media, mediana: l.mediana, pctPos: l.pctPos }]; })) }));
  }

  /* ------------------------------ Leituras (texto) ------------------------------ */
  const fmtAnos = (a) => (a >= 1 ? String(a).replace('.', ',') + (a === 1 ? ' ano' : ' anos') : 'menos de 1 ano');
  function fmt(v, unidade = '%', casas = 1) {
    if (!fin(v)) return '—';
    const pb = unidade === 'pb', x = pb ? v : v * 100;
    const s = Math.abs(x).toFixed(pb ? 0 : casas);
    const zero = +s === 0;
    return (zero ? '' : x > 0 ? '+' : '−') + s.replace('.', ',') + (pb ? ' pb' : '%');
  }
  const emDe = (l) => `em ${l.nPos} de ${l.n} anos`;

  /**
   * Leituras curtas, cada uma com amostra e período. Nunca falam em chance ou probabilidade.
   * Saída: [{tipo, texto, mes?}]
   */
  function leituras(body, opts = {}) {
    const hoje = opts.hoje || hojeBR(), serie = opts.serie === 'rt' ? 'rt' : 'rp';
    const t = tabela(body, { ...opts, hoje, serie }), u = t.unidade;
    const L = t.linhas.filter((l) => l.n >= 3);
    const out = [];
    if (!L.length || !t.janela) return out;
    const per = `${t.janela.de.slice(0, 4)}–${t.janela.ate.slice(0, 4)}`;
    
    const maior = (f) => L.reduce((a, b) => (f(b) > f(a) ? b : a));
    const forte = maior((l) => l.media), fraco = maior((l) => -l.media);
    out.push({ tipo: 'forte', mes: forte.mes, texto: `Mês mais forte: ${MESES_LONGO[forte.mes - 1]}, média ${fmt(forte.media, u)} e alta ${emDe(forte)} (${per}).` });
    out.push({ tipo: 'fraco', mes: fraco.mes, texto: `Mês mais fraco: ${MESES_LONGO[fraco.mes - 1]}, média ${fmt(fraco.media, u)} e alta ${emDe(fraco)} (${per}).` });
    const fAlta = maior((l) => l.pctPos), fQueda = maior((l) => l.pctNeg);
    if (fAlta.mes !== forte.mes) out.push({ tipo: 'freq_alta', mes: fAlta.mes, texto: `Subiu com mais frequência em ${MESES_LONGO[fAlta.mes - 1]}: ${emDe(fAlta)}.` });
    if (fQueda.mes !== fraco.mes) out.push({ tipo: 'freq_queda', mes: fQueda.mes, texto: `Caiu com mais frequência em ${MESES_LONGO[fQueda.mes - 1]}: em ${fQueda.nNeg} de ${fQueda.n} anos.` });
    const disp = L.filter((l) => fin(l.dp));
    if (disp.length) { const d = disp.reduce((a, b) => (b.dp > a.dp ? b : a)); out.push({ tipo: 'dispersao', mes: d.mes, texto: `Mais disperso: ${MESES_LONGO[d.mes - 1]} (desvio de ${fmt(d.dp, u).replace(/^\+/, '')}; pior ${fmt(d.pior.v, u)} em ${d.pior.ano}, melhor ${fmt(d.melhor.v, u)} em ${d.melhor.ano}).` }); }
    for (const l of L) {
      if (l.media > 0 && l.pctPos < 50) out.push({ tipo: 'divergencia', mes: l.mes, texto: `${MESES[l.mes - 1]}: média positiva (${fmt(l.media, u)}), mas subiu só ${emDe(l)}. Poucos anos fortes puxam a média.` });
      else if (l.media < 0 && l.pctPos > 50) out.push({ tipo: 'divergencia', mes: l.mes, texto: `${MESES[l.mes - 1]}: média negativa (${fmt(l.media, u)}), mas subiu ${emDe(l)}. Poucas quedas fortes puxam a média.` });
    }
    // consistência e mudança entre janelas (só com 15 anos ou mais)
    if (t.cobertura.anos >= 15) {
      const c = comparar(body, serie, hoje);
      let nCons = 0;
      for (const m of c) {
        const j = [5, 10, 15, 20].map((a) => m.por[a]).filter((x) => x.n >= 5);
        if (nCons >= 3) { /* no máximo 3 linhas de consistência */ }
        else if (j.length >= 3 && j.every((x) => x.pctPos >= 60) && ++nCons) out.push({ tipo: 'consistente', mes: m.mes, texto: `${MESES[m.mes - 1]} subiu em 60% ou mais dos anos em todas as janelas (5, 10, 15 e 20 anos): padrão estável até aqui.` });
        else if (j.length >= 3 && j.every((x) => x.pctNeg >= 60) && ++nCons) out.push({ tipo: 'consistente', mes: m.mes, texto: `${MESES[m.mes - 1]} caiu na maioria dos anos em todas as janelas (5, 10, 15 e 20 anos).` });
        const longo = m.por[20].n >= 15 ? m.por[20] : null, curto = m.por[5];
        if (longo && curto.n >= 4 && longo.pctPos >= 65 && curto.pctPos <= 40) out.push({ tipo: 'perdeu_forca', mes: m.mes, texto: `${MESES[m.mes - 1]} perdeu força: subiu em ${Math.round(longo.pctPos)}% dos últimos 20 anos, mas só em ${Math.round(curto.pctPos)}% dos últimos 5.` });
        else if (longo && curto.n >= 4 && longo.pctPos <= 40 && curto.pctPos >= 75) out.push({ tipo: 'mudou', mes: m.mes, texto: `${MESES[m.mes - 1]} mudou de comportamento: subiu em ${Math.round(longo.pctPos)}% dos últimos 20 anos e em ${Math.round(curto.pctPos)}% dos últimos 5.` });
      }
    }
    const pequenas = t.linhas.filter((l) => l.pequena).map((l) => MESES[l.mes - 1]);
    if (pequenas.length) out.push({ tipo: 'amostra', texto: `Amostra pequena (menos de ${AMOSTRA_PEQUENA} anos) em: ${pequenas.join(', ')}.` });
    out.push({ tipo: 'aviso', texto: 'Frequência do passado não é probabilidade do futuro. A sazonalidade complementa a análise, não substitui.' });
    return out;
  }

  /** Resumo estruturado para os outros módulos (Research, Áurea, Conselho, Monitor de Teses, Cérebro, Bom Dia, Jornal). */
  function contexto(body, opts = {}) {
    const hoje = opts.hoje || hojeBR(), serie = opts.serie === 'rt' ? 'rt' : 'rp';
    const anos = opts.anos == null ? padrao(body, serie, hoje) : opts.anos;
    const t = tabela(body, { serie, anos, hoje });
    if (!t.janela) return null;
    const mesAlvo = opts.mes || +hoje.slice(5, 7), l = t.linhas[mesAlvo - 1];
    const p = parcial(body, { hoje, serie, vivo: opts.vivo });
    return {
      tk: body.tk, nome: body.nome, serie: serie === 'rt' ? 'retorno total (com proventos)' : 'preço ajustado por eventos', unidade: t.unidade,
      janela: { anos, de: t.janela.de, ate: t.janela.ate, anosReais: t.cobertura.anos },
      mes: { numero: mesAlvo, nome: MESES_LONGO[mesAlvo - 1], n: l.n, media: l.media, mediana: l.mediana, pctAlta: l.pctPos, pctQueda: l.pctNeg, melhor: l.melhor, pior: l.pior, amostraPequena: l.pequena },
      parcial: p, leituras: leituras(body, { serie, anos, hoje }).map((x) => x.texto),
      fonte: body.fonte, atualizadoEm: body.geradoEm, natureza: 'evidencia_historica',
      aviso: 'Frequência do passado não é probabilidade do futuro. Complementa a análise, não substitui.',
    };
  }

  /** Texto de uma linha para quem só lê texto (Conselho, Jornal, Bom Dia). */
  function frase(ctx) {
    if (!ctx) return '';
    const m = ctx.mes;
    if (!m.n) return `Sazonalidade de ${ctx.tk}: sem dados de ${m.nome} na janela.`;
    return `Sazonalidade de ${ctx.tk} em ${m.nome} (${ctx.janela.de.slice(0, 4)}–${ctx.janela.ate.slice(0, 4)}, ${ctx.serie}): média ${fmt(m.media, ctx.unidade)}, mediana ${fmt(m.mediana, ctx.unidade)}, alta em ${Math.round((m.pctAlta / 100) * m.n)} de ${m.n} anos${m.amostraPequena ? ' (amostra pequena)' : ''}. Evidência histórica, não previsão.`;
  }

  return Object.freeze({ VERSAO, MESES, MESES_LONGO, JANELAS, AMOSTRA_PEQUENA, hojeBR, validos, cobertura, padrao, estat, tabela, parcial, comparar, leituras, contexto, frase, fmt, fmtAnos });
});
