/* v1447 — Motor da memória histórica (funções puras, sem rede e sem armazenamento).
 * Responde, com números calculados pelo app e não por IA:
 *  Isso já aconteceu antes? Quando? Quais ativos? Como o mercado reagiu? O que se pensava antes?
 *  Qual foi o resultado? Algum livro explica? O cenário de hoje é parecido ou há diferenças importantes?
 * Regras (CLAUDE.md §9): sem olhar o futuro (cenário da época usa só pregões anteriores à data),
 * amostra sempre exibida, frequência histórica nunca vira promessa.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioHistoricoMotor = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  const VERSAO = 1452;
  const JANELAS = Object.freeze([1, 5, 30]);
  const AMOSTRA_MIN = 5;
  const fin = (x) => typeof x === 'number' && Number.isFinite(x);
  const r2 = (x) => (fin(x) ? Math.round(x * 100) / 100 : null);
  const pct = (a, b) => (fin(a) && fin(b) && b !== 0 ? (a / b - 1) * 100 : null);
  const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const diaUTC = (ms) => new Date(ms).toISOString().slice(0, 10);

  /* Candles do /v1/candles: [ts(s), o, h, l, c, v] → [{t, d, o, h, l, c}] em ordem, sem buracos de NaN. */
  function normCandles(rows) {
    const out = [];
    for (const x of Array.isArray(rows) ? rows : []) {
      const a = Array.isArray(x) ? x : [x?.t, x?.o, x?.h, x?.l, x?.c];
      let t = +a[0]; const o = +a[1], h = +a[2], l = +a[3], c = +a[4];
      if (!fin(t) || ![o, h, l, c].every(fin) || c <= 0) continue;
      if (t < 1e12) t *= 1000;
      out.push({ t, d: diaUTC(t), o, h, l, c });
    }
    out.sort((a, b) => a.t - b.t);
    const uniq = [];
    for (const b of out) if (!uniq.length || uniq[uniq.length - 1].d !== b.d) uniq.push(b); else uniq[uniq.length - 1] = b;
    return uniq;
  }

  /* Reação de um ativo: preço antes = fechamento do pregão anterior à data; dia da data = pregão 1.
   * Devolve variação no fechamento de 1, 5 e 30 pregões, pior e melhor ponto em 30 pregões e se voltou ao preço de antes. */
  function reacao(candles, data, { janelas = JANELAS } = {}) {
    const C = normCandles(candles);
    const i0 = C.findIndex((b) => b.d >= data);
    if (i0 < 1) return null;
    const antes = C[i0 - 1], max = Math.max(...janelas);
    if ((Date.parse(C[i0].d) - Date.parse(data)) / 864e5 > 5) return null; /* buraco nos dados: não é o pregão do evento */
    const out = { data, antes: { d: antes.d, c: r2(antes.c) }, pregao1: C[i0].d, janelas: {}, completo: C.length >= i0 + max };
    for (const n of janelas) { const b = C[i0 + n - 1]; out.janelas[n] = b ? { d: b.d, c: r2(b.c), pct: r2(pct(b.c, antes.c)) } : null; }
    const jan = C.slice(i0, i0 + max);
    out.pior = r2(pct(Math.min(...jan.map((b) => b.l)), antes.c));
    out.melhor = r2(pct(Math.max(...jan.map((b) => b.h)), antes.c));
    const k = jan.findIndex((b, j) => j > 0 && (C[i0].c < antes.c ? b.c >= antes.c : false));
    out.voltouEm = C[i0].c >= antes.c ? 0 : k > 0 ? k + 1 : null;
    out.pregoes = jan.length;
    return out;
  }

  const mm = (arr, n, fim) => { if (fim + 1 < n) return null; let s = 0; for (let i = fim - n + 1; i <= fim; i++) s += arr[i]; return s / n; };

  /* Cenário de mercado na véspera da data, só com pregões ANTERIORES a ela. */
  function cenario(ibovRows, dolarRows, data, selic = null) {
    const I = normCandles(ibovRows).filter((b) => b.d < data), D = normCandles(dolarRows).filter((b) => b.d < data);
    const out = { data, base: I.length ? I[I.length - 1].d : null, selic: selic && fin(selic.valor) ? { valor: selic.valor, direcao: selic.direcao || null } : null };
    if (I.length >= 60) {
      const c = I.map((b) => b.c), f = c.length - 1;
      const m200 = mm(c, Math.min(200, c.length), f), m200a = c.length > 220 ? mm(c, 200, f - 20) : null;
      out.distMM200 = r2(pct(c[f], m200));
      out.inclinacao = r2(pct(m200, m200a));
      const topo = Math.max(...c.slice(-230));
      out.drawdown = r2(pct(c[f], topo));
      const rets = []; for (let i = Math.max(1, f - 19); i <= f; i++) rets.push(Math.log(c[i] / c[i - 1]));
      const med = rets.reduce((a, b) => a + b, 0) / rets.length;
      out.vol20 = r2(Math.sqrt(rets.reduce((a, b) => a + (b - med) ** 2, 0) / Math.max(1, rets.length - 1)) * Math.sqrt(252) * 100);
      out.tendencia = out.distMM200 > 2 && (out.inclinacao ?? 0) >= 0 ? 'alta' : out.distMM200 < -2 && (out.inclinacao ?? 0) <= 0 ? 'baixa' : 'lateral';
      out.amostraMM = Math.min(200, c.length);
    }
    if (D.length >= 22) out.dolar30 = r2(pct(D[D.length - 1].c, D[D.length - 22].c));
    return out;
  }

  const faixa = {
    dd: (x) => (!fin(x) ? null : x > -5 ? 'perto do topo' : x > -15 ? 'correção' : 'queda forte'),
    vol: (x) => (!fin(x) ? null : x < 20 ? 'calma' : x < 35 ? 'agitada' : 'muito agitada'),
    dol: (x) => (!fin(x) ? null : x > 2 ? 'dólar subindo' : x < -2 ? 'dólar caindo' : 'dólar estável'),
    selic: (x) => (!fin(x) ? null : x < 7 ? 'juros baixos' : x <= 11 ? 'juros médios' : 'juros altos'),
  };
  const ORD = { vol: ['calma', 'agitada', 'muito agitada'], dd: ['perto do topo', 'correção', 'queda forte'] };

  /* Compara o cenário de hoje com o da época. Diferença importante = muda a leitura (direção dos juros, tendência oposta, volatilidade em outro patamar). */
  function comparar(hoje, passado) {
    if (!hoje || !passado) return null;
    const sem = [], dif = [], imp = [];
    let pontos = 0, total = 0;
    const item = (nome, a, b, peso, importante) => {
      if (a == null || b == null) return;
      total += peso;
      if (a === b) { pontos += peso; sem.push(`${nome}: ${a} nos dois momentos`); }
      else { const t = `${nome}: hoje ${a}, na época ${b}`; (importante ? imp : dif).push(t); }
    };
    item('Tendência do Ibovespa', hoje.tendencia, passado.tendencia, 2, hoje.tendencia && passado.tendencia && hoje.tendencia !== 'lateral' && passado.tendencia !== 'lateral');
    item('Distância do topo', faixa.dd(hoje.drawdown), faixa.dd(passado.drawdown), 1, false);
    const va = faixa.vol(hoje.vol20), vb = faixa.vol(passado.vol20);
    item('Volatilidade', va, vb, 1, va && vb && Math.abs(ORD.vol.indexOf(va) - ORD.vol.indexOf(vb)) >= 2);
    item('Câmbio (30 dias)', faixa.dol(hoje.dolar30), faixa.dol(passado.dolar30), 1, false);
    item('Nível da Selic', faixa.selic(hoje.selic?.valor), faixa.selic(passado.selic?.valor), 1, false);
    item('Direção dos juros', hoje.selic?.direcao === 'alta' ? 'subindo' : hoje.selic?.direcao === 'corte' ? 'caindo' : null,
      passado.selic?.direcao === 'alta' ? 'subindo' : passado.selic?.direcao === 'corte' ? 'caindo' : null, 2, true);
    if (!total) return { semelhancas: [], diferencas: [], importantes: [], score: null, leitura: 'Sem dados suficientes para comparar os dois momentos.' };
    const score = Math.round((pontos / total) * 100);
    const leitura = imp.length ? 'Há diferenças importantes: o mesmo tipo de acontecimento pode ter outro efeito hoje.' : score >= 70 ? 'O cenário de hoje é parecido com o da época.' : score >= 40 ? 'Parecido em parte.' : 'O cenário de hoje é bem diferente do da época.';
    return { semelhancas: sem, diferencas: dif, importantes: imp, score, leitura };
  }

  /* Lê a pergunta livre: tipo do acontecimento, tickers citados e palavras para buscar. */
  const REGRAS_TIPO = [
    ['juros', /\b(juros?|selic|copom|fomc|fed|banco central|taxa basica|aperto monetario|corte de juros|alta de juros)\b/],
    ['guerra', /\b(guerra|conflito|ataque|missil|invasao|geopolitic|ira|israel|ucrania|russia|oriente medio)\b/],
    ['eleicao', /\b(eleicao|eleicoes|eleitoral|impeachment|presidente eleito|segundo turno|referendo)\b/],
    ['fato', /\b(fraude|rombo|contabil|barragem|desastre|acidente|recuperacao judicial|troca (do|de) (ceo|presidente)|fato relevante|interferencia)\b/],
    ['crise', /\b(crise|crash|panico|quebra|falencia|colapso|circuit breaker|derrocada|contagio|corrida bancaria|recessao)\b/],
    ['noticia', /\b(tarifa|payroll|inflacao|cpi|ipca|emprego|petroleo|opep|rebaixamento|grau de investimento)\b/],
  ];
  function interpretarPergunta(texto) {
    const t = String(texto || ''), n = norm(t);
    const tipos = REGRAS_TIPO.filter(([, re]) => re.test(n)).map(([k]) => k);
    const tickers = [...new Set((t.toUpperCase().match(/\b[A-Z]{4}\d{1,2}\b/g) || []).concat(/\bIBOV(ESPA)?\b/i.test(t) ? ['IBOV'] : [], /\bD[OÓ]LAR\b/i.test(t) ? ['USDBRL'] : [], /\bBITCOIN|BTC\b/i.test(t) ? ['BTC'] : []))];
    const ano = (t.match(/\b(19[89]\d|20[0-3]\d)\b/) || [])[1] || null;
    const palavras = [...new Set((n.match(/[a-z0-9]{4,}/g) || []).filter((w) => !['isso', 'isto', 'esse', 'essa', 'aconteceu', 'antes', 'quando', 'como', 'mercado', 'reagiu', 'qual', 'quais', 'ativos', 'hoje', 'parecido', 'existe', 'algum', 'livro', 'sobre', 'depois', 'resultado', 'pensavam'].includes(w)))];
    return { tipos, tipo: tipos[0] || null, tickers, ano, palavras };
  }

  /* Memória associativa: acontecimentos do catálogo mais ligados ao ativo, ao tipo e às palavras da pergunta. */
  function buscarParecidos(catalogo, { tk = null, tipo = null, tipos = null, texto = '', setor = null, palavras = null, excluirId = null, limite = 6 } = {}) {
    const lista = Array.isArray(catalogo?.eventos) ? catalogo.eventos : Array.isArray(catalogo) ? catalogo : [];
    const ws = palavras || interpretarPergunta(texto).palavras;
    const tset = new Set([tipo, ...(tipos || [])].filter(Boolean));
    const T = String(tk || '').toUpperCase();
    const achados = [];
    for (const e of lista) {
      if (!e || e.id === excluirId) continue;
      let s = 0; const porque = [];
      if (tset.size && tset.has(e.tipo)) { s += 3; porque.push('mesmo tipo de acontecimento'); }
      if (T && (e.ativos || []).includes(T)) { s += 3; porque.push(T + ' estava entre os mais expostos'); }
      if (setor && (e.setores || []).some((x) => norm(x) === norm(setor))) { s += 2; porque.push('mesmo setor'); }
      const alvo = norm([e.titulo, e.resumo, ...(e.temas || [])].join(' '));
      const hit = ws.filter((w) => alvo.includes(w)).slice(0, 4);
      if (hit.length) { s += hit.length; porque.push('fala de ' + hit.join(', ')); }
      if (s > 0) achados.push({ ev: e, score: s, porque });
    }
    achados.sort((a, b) => b.score - a.score || String(b.ev.d).localeCompare(String(a.ev.d)));
    return achados.slice(0, limite);
  }

  const mediana = (v) => { const a = v.filter(fin).sort((x, y) => x - y); if (!a.length) return null; const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };

  /* Estatística de um ativo em vários acontecimentos parecidos (amostra sempre junto). */
  function estatistica(reacoes, janela = 5) {
    const v = reacoes.map((r) => r?.janelas?.[janela]?.pct).filter(fin);
    if (!v.length) return { n: 0, janela };
    const pos = v.filter((x) => x > 0).length;
    return { n: v.length, janela, media: r2(v.reduce((a, b) => a + b, 0) / v.length), mediana: r2(mediana(v)), positivos: pos, pctPositivos: Math.round((pos / v.length) * 100), pior: r2(Math.min(...v)), melhor: r2(Math.max(...v)), amostraPequena: v.length < AMOSTRA_MIN };
  }

  /* Resultado de uma opinião registrada antes: a previsão está no livro de registros do cérebro central. */
  function opiniaoComResultado(op, registros) {
    const res = (registros || []).find((x) => x.tipo === 'resultado' && x.ref === op.ref);
    return { ...op, resultado: res ? { status: res.status, em: res.em ? new Date(res.em).toISOString().slice(0, 10) : null, valor: res.valor || null } : null };
  }

  /* Junta tudo nas oito respostas. Cada resposta diz de onde veio e o que falta. */
  function responder({ pergunta = '', alvo = null, parecidos = [], reacoes = {}, cenarios = {}, hoje = null, opinioes = {}, livros = [], contexto = null, macro = null, agora = Date.now() } = {}) {
    const macroHoje = macro ? macroNaData(macro, new Date(agora + 864e5).toISOString().slice(0, 10)) : null;
    if (!contexto) { const q = interpretarPergunta(pergunta); contexto = { causa: CAUSA_POR_TIPO[q.tipo] || null, tk: alvo }; }
    const lac = [];
    const evs = parecidos.map((p) => p.ev);
    const linhas = evs.map((e) => {
      const rs = reacoes[e.id] || {}, cmp = comparar(hoje, cenarios[e.id]);
      const porque = parecidos.find((p) => p.ev === e)?.porque || [];
      const completa = compararCenarios(hoje, cenarios[e.id], { evento: e, contexto, reacaoAlvo: rs[alvo || (e.ativos || [])[0] || 'IBOV'] || rs.IBOV || null, macro: macro ? { hoje: macroHoje, epoca: macroNaData(macro, e.d) } : null });
      return { id: e.id, data: e.d, titulo: e.titulo, tipo: e.tipo, porque, ativos: e.ativos || [], setores: e.setores || [], fontes: e.fontes || [], antesConsenso: e.antes || null, reacoes: rs, cenario: cenarios[e.id] || null, comparacao: cmp, opinioes: opinioes[e.id] || [],
        selic: e.selic || null, classificacao: classificar(e), resumo: e.resumo || '', comparacaoCompleta: completa,
        evidencias: { aFavor: [...porque.map((x) => x[0].toUpperCase() + x.slice(1)), ...(completa?.semelhancas || [])], contra: [...(completa?.importantes || []), ...(completa?.diferencas || [])], limitacoes: completa?.limitacoes || [] },
        resultadoDepois: resultadoDepois(rs, alvo || (e.ativos || [])[0] || 'IBOV') };
    });
    if (!linhas.length) lac.push('Nenhum acontecimento parecido no catálogo. Tente outras palavras ou o nome do ativo.');
    const tkAlvo = alvo || (linhas[0]?.ativos || [])[0] || 'IBOV';
    const doAlvo = linhas.map((l) => l.reacoes[tkAlvo]).filter(Boolean);
    const est = { 1: estatistica(doAlvo, 1), 5: estatistica(doAlvo, 5), 30: estatistica(doAlvo, 30) };
    // v1491: memória de 1, 5 e 30 pregões na camada única de estudos (com amostra e data do cálculo).
    try { const E = typeof globalThis !== 'undefined' ? globalThis.DiarioEstudos : null; if (E && doAlvo.length) E.publicar([1, 5, 30].map((j) => E.deMemoria(est[j], { ativo: tkAlvo, janela: j + (j === 1 ? ' pregão' : ' pregões'), fonte: 'Catálogo de acontecimentos do app · preços Yahoo Finance', extra: { eventos: linhas.slice(0, 8).map((l) => l.id) } })).filter(Boolean)); } catch {}
    if (linhas.length && !doAlvo.length) lac.push(`Sem preços de ${tkAlvo} nessas datas (o ativo pode não ter histórico gratuito).`);
    if (est[5].n && est[5].amostraPequena) lac.push(`Só ${est[5].n} caso${est[5].n > 1 ? 's' : ''} com preço: é frequência do passado, não probabilidade.`);
    const comOp = linhas.filter((l) => l.opinioes.length || l.antesConsenso);
    if (linhas.length && !comOp.length) lac.push('Não há opinião registrada antes desses acontecimentos (o arquivo de opiniões começa quando o Conselho e a Áurea passam a registrar).');
    if (!livros.length) lac.push('Nenhum trecho da sua biblioteca ligado a esse tema neste aparelho.');
    if (!hoje) lac.push('Cenário de hoje indisponível agora (sem conexão com os preços).');
    const melhor = linhas[0]?.comparacao || null;
    const out = {
      versao: VERSAO, pergunta, alvo: tkAlvo,
      jaAconteceu: linhas.length ? `Sim: ${linhas.length} acontecimento${linhas.length > 1 ? 's' : ''} parecido${linhas.length > 1 ? 's' : ''} no catálogo.` : 'Não encontrei nada parecido no catálogo.',
      quando: linhas.map((l) => ({ data: l.data, titulo: l.titulo })),
      ativos: [...new Set(linhas.flatMap((l) => l.ativos))].slice(0, 10),
      reacao: { alvo: tkAlvo, estatistica: est },
      antes: linhas.map((l) => ({ data: l.data, titulo: l.titulo, consenso: l.antesConsenso, opinioes: l.opinioes })).filter((x) => x.consenso || x.opinioes.length),
      livros,
      cenario: { hoje, maisParecido: melhor ? { id: linhas[0].id, titulo: linhas[0].titulo, ...melhor } : null },
      linhas, lacunas: lac,
      nota: 'Números calculados pelo app com candles diários públicos. Frequência do passado não garante o futuro.',
    };
    /* v1450: respostas por pergunta, caso mais parecido pela comparação completa e divergências. */
    out.maisParecido = maisParecido(linhas);
    out.foco = foco(pergunta);
    out.respostas = respostasFoco(out);
    out.divergencias = divergencias(out);
    out.camadas = CAMADAS_TXT;
    return out;
  }


  /* ======================= v1450: comparação completa, foco das perguntas e qualidade ======================= */
  const CAUSA_POR_TIPO = Object.freeze({ juros: 'monetaria', guerra: 'geopolitica', eleicao: 'politica', fato: 'empresa', crise: 'financeira', noticia: 'macro' });
  const CAUSA_NOME = Object.freeze({ monetaria: 'política monetária', geopolitica: 'geopolítica', politica: 'política', empresa: 'problema de empresa', financeira: 'crise financeira', macro: 'dado macroeconômico', fiscal: 'risco fiscal', commodities: 'choque de commodities', desastre: 'desastre', mercado: 'funcionamento do mercado' });
  const CAMADAS_TXT = Object.freeze({
    principio_teorico: 'Princípio teórico: o que o livro ensina, sem prever nada.',
    evidencia_historica: 'Evidência histórica: fato datado com fonte e preço medido pelo app.',
    aplicacao_atual: 'Aplicação ao cenário de hoje: comparação dimensão por dimensão, com limitações.',
    interpretacao: 'Interpretação do app: leitura que junta as camadas; pode estar errada.',
  });
  function classificar(e) {
    const causa = e?.classificacao?.causa || CAUSA_POR_TIPO[e?.tipo] || 'macro';
    return { causa, causaNome: CAUSA_NOME[causa] || causa, tipo: e?.tipo || null, alcance: e?.classificacao?.alcance || null, canal: e?.classificacao?.canal || null };
  }
  /* O que veio depois para o ativo, medido pelo app (não é previsão). */
  function resultadoDepois(rs, tk) {
    const r = rs?.[tk] || rs?.IBOV;
    if (!r) return null;
    const t = r === rs?.[tk] ? tk : 'IBOV', j30 = r.janelas?.[30], j5 = r.janelas?.[5];
    const partes = [];
    if (j5 && fin(j5.pct)) partes.push(`${t} ${j5.pct > 0 ? '+' : ''}${String(j5.pct).replace('.', ',')}% em 5 pregões`);
    if (j30 && fin(j30.pct)) partes.push(`${j30.pct > 0 ? '+' : ''}${String(j30.pct).replace('.', ',')}% em 30`);
    if (fin(r.pior)) partes.push(`pior ponto ${String(r.pior).replace('.', ',')}%`);
    partes.push(r.voltouEm === 0 ? 'não ficou abaixo do preço de antes no fechamento do 1º pregão' : r.voltouEm ? `voltou ao preço de antes em ${r.voltouEm} pregões` : r.completo ? 'não voltou ao preço de antes em 30 pregões' : 'janela de 30 pregões ainda incompleta');
    return { tk: t, texto: partes.join('; ') + '.', completo: !!r.completo };
  }
  /* v1452 — Macro da época x macro de hoje (dados-publicos/macro-historica.json: BCB, Tesouro, FRED, Yahoo).
   * Sem olhar o futuro: mercado usa o fechamento do mês anterior à data; IPCA, dívida e crédito usam dois meses antes,
   * porque saem com atraso. Se o mês exato faltar, aceita até 3 meses antes; depois disso fica sem dado. */
  const ymMenos = (ym, n) => { let [a, m] = ym.split('-').map(Number); m -= n; while (m < 1) { m += 12; a--; } return `${a}-${String(m).padStart(2, '0')}`; };
  function valorAte(serie, ym) {
    if (!Array.isArray(serie) || !serie.length) return null;
    const lim = ymMenos(ym, 3);
    for (let i = serie.length - 1; i >= 0; i--) { const [m, v] = serie[i]; if (m <= ym) return m >= lim && fin(v) ? { valor: v, mes: m } : null; }
    return null;
  }
  /* v1509: fase do ciclo econômico (dados-publicos/ciclo-economico.json) conhecida na data, com 2 meses de atraso. */
  const CICLO = () => (typeof globalThis !== 'undefined' ? globalThis : {}).DiarioCicloEconomico;
  function cicloNaData(ciclo, d, mk) {
    if (!ciclo || !d) return null;
    const f = CICLO()?.faseNaData?.(ciclo, mk, d);
    return f ? { valor: f.fase, nome: f.nome, mes: f.mes } : null;
  }
  function macroNaData(dados, d) {
    if (!d || (!dados?.series && !dados?.ciclo)) return null;
    const S = dados.series || {};
    const ym = String(d).slice(0, 7), mkt = ymMenos(ym, 1), lento = ymMenos(ym, 2);
    const cred = valorAte(S.credPJ, lento), cred12 = cred ? valorAte(S.credPJ, ymMenos(cred.mes, 12)) : null;
    const pc = valorAte(S.preCurto, mkt), pl = valorAte(S.preLongo, mkt);
    return {
      ipca12: valorAte(S.ipca12, lento), cpiEua: valorAte(S.cpiEua, lento), divBruta: valorAte(S.divBruta, lento),
      credPJ: cred, credPJ12m: cred && cred12 && cred12.mes === ymMenos(cred.mes, 12) ? { valor: r2(cred.valor - cred12.valor), mes: cred.mes } : null,
      preCurto: pc, preLongo: pl, inclinacao: pc && pl && pc.mes === pl.mes ? { valor: r2(pl.valor - pc.valor), mes: pc.mes } : null,
      nfci: valorAte(S.nfci, mkt), vix: valorAte(S.vix, mkt), ibovUsd: valorAte(S.ibovUsdMedia5a, mkt),
      cicloBrasil: cicloNaData(dados.ciclo, d, 'brasil'), cicloEua: cicloNaData(dados.ciclo, d, 'eua'),
    };
  }
  const pctBR = (x, casas = 1) => (fin(x) ? x.toFixed(casas).replace('.', ',') : '—');
  /* [chave, nome, faixa(valor), texto(valor), ordem das faixas] */
  const MACRO_DIMS = Object.freeze([
    ['ipca12', 'Inflação no Brasil (IPCA 12 meses)', (x) => (x < 4 ? 'baixa' : x <= 6.5 ? 'moderada' : 'alta'), (x) => pctBR(x) + '%', ['baixa', 'moderada', 'alta']],
    ['cpiEua', 'Inflação nos EUA (CPI 12 meses)', (x) => (x < 2.5 ? 'controlada' : x <= 4 ? 'acima da meta' : 'alta'), (x) => pctBR(x) + '%', ['controlada', 'acima da meta', 'alta']],
    ['inclinacao', 'Curva de juros prefixada (5 anos menos 1 ano)', (x) => (x < -0.25 ? 'invertida' : x <= 1 ? 'plana' : 'inclinada'), (x) => (x > 0 ? '+' : '') + pctBR(x, 2) + ' p.p.', ['invertida', 'plana', 'inclinada']],
    ['divBruta', 'Dívida pública bruta (% do PIB)', (x) => (x < 60 ? 'abaixo de 60%' : x <= 75 ? '60% a 75%' : 'acima de 75%'), (x) => pctBR(x) + '%', ['abaixo de 60%', '60% a 75%', 'acima de 75%']],
    ['credPJ12m', 'Endividamento das empresas (crédito bancário, % do PIB, em 12 meses)', (x) => (x > 1 ? 'subindo' : x < -1 ? 'caindo' : 'estável'), (x) => (x > 0 ? '+' : '') + pctBR(x) + ' p.p.', ['caindo', 'estável', 'subindo']],
    ['nfci', 'Liquidez global (condições financeiras, NFCI)', (x) => (x > 0 ? 'apertada' : x >= -0.4 ? 'normal' : 'folgada'), (x) => pctBR(x, 2), ['folgada', 'normal', 'apertada']],
    ['vix', 'Medo no mercado global (VIX)', (x) => (x < 15 ? 'baixo' : x <= 25 ? 'normal' : 'alto'), (x) => pctBR(x), ['baixo', 'normal', 'alto']],
    ['ibovUsd', 'Preço do Ibovespa em dólar contra a média de 5 anos (não é P/L)', (x) => (x < -15 ? 'abaixo da média' : x <= 15 ? 'perto da média' : 'acima da média'), (x) => (x > 0 ? '+' : '') + pctBR(x) + '%', ['abaixo da média', 'perto da média', 'acima da média']],
  ]);
  const NOTA_MACRO = 'Macro: fechamento do mês anterior ao acontecimento; IPCA, dívida e crédito de dois meses antes, porque saem com atraso. Fontes: Banco Central, Tesouro Nacional, FRED e Yahoo Finance.';
  const CICLO_DIMS = Object.freeze([['cicloBrasil', 'Fase do ciclo econômico no Brasil'], ['cicloEua', 'Fase do ciclo econômico nos EUA']]);
  const NOTA_CICLO = 'Ciclo econômico: fase de dois meses antes do acontecimento, porque emprego, indústria e varejo saem com atraso. Fontes: FRED e Banco Central.';
  const NOTA_VALUATION = 'Valuation: o P/L histórico do índice não tem fonte pública gratuita; o app compara o preço do Ibovespa em dólar contra a média de 5 anos, que não é P/L.';
  const LIMITACOES_FIXAS = Object.freeze([
    ['Inflação, curva de juros, dívida, liquidez e valuation', 'a série macro histórica do app não carregou agora (sem conexão)'],
  ]);
  /* Comparação completa: causa, condições macro, juros, câmbio, tendência, volatilidade, exposição do setor,
   * intensidade e duração. O que não tem dado vira LIMITAÇÃO explícita e não entra na nota. */
  function compararCenarios(hoje, passado, { evento = null, contexto = null, reacaoAlvo = null, macro = null } = {}) {
    const base = comparar(hoje, passado) || { semelhancas: [], diferencas: [], importantes: [] };
    const sem = [...base.semelhancas], dif = [...base.diferencas], imp = [...base.importantes], lim = [];
    const dims = [];
    let pontos = 0, total = 0;
    const conta = (nome, a, b, peso) => { if (a == null || b == null) { dims.push({ nome, status: 'sem_dado' }); return; } total += peso; if (a === b) pontos += peso; dims.push({ nome, hoje: a, epoca: b, status: a === b ? 'igual' : 'diferente' }); };
    if (hoje && passado) {
      conta('Tendência do Ibovespa', hoje.tendencia, passado.tendencia, 2);
      conta('Humor do mercado (distância do topo)', faixa.dd(hoje.drawdown), faixa.dd(passado.drawdown), 1);
      conta('Volatilidade', faixa.vol(hoje.vol20), faixa.vol(passado.vol20), 1);
      conta('Câmbio (30 dias)', faixa.dol(hoje.dolar30), faixa.dol(passado.dolar30), 1);
      conta('Nível da Selic', faixa.selic(hoje.selic?.valor), faixa.selic(passado.selic?.valor), 1);
      const dj = (x) => (x?.direcao === 'alta' ? 'subindo' : x?.direcao === 'corte' ? 'caindo' : null);
      conta('Direção dos juros', dj(hoje.selic), dj(passado.selic), 2);
    } else lim.push(!hoje ? 'Cenário de hoje sem preços agora: tendência, volatilidade, câmbio e juros não foram comparados.' : 'Sem preços da época para medir o cenário anterior ao acontecimento.');
    /* Causa: o que provocou o acontecimento parecido x o que a pergunta descreve. */
    const ce = classificar(evento).causa, cq = contexto?.causa || null;
    if (evento && cq) {
      total += 2;
      if (ce === cq) { pontos += 2; sem.push(`Causa: ${CAUSA_NOME[ce] || ce} nos dois casos`); dims.push({ nome: 'Causa', hoje: CAUSA_NOME[cq] || cq, epoca: CAUSA_NOME[ce] || ce, status: 'igual' }); }
      else { imp.push(`Causa: hoje ${CAUSA_NOME[cq] || cq}, na época ${CAUSA_NOME[ce] || ce}`); dims.push({ nome: 'Causa', hoje: CAUSA_NOME[cq] || cq, epoca: CAUSA_NOME[ce] || ce, status: 'diferente' }); }
    } else dims.push({ nome: 'Causa', status: 'sem_dado' });
    /* Exposição: o ativo ou o setor perguntado estava entre os mais expostos? */
    const T = String(contexto?.tk || '').toUpperCase();
    if (evento && T && T !== 'IBOV') {
      total += 1;
      if ((evento.ativos || []).includes(T)) { pontos += 1; sem.push(`${T} estava entre os mais expostos`); dims.push({ nome: 'Exposição do ativo', status: 'igual', hoje: T, epoca: T }); }
      else if (contexto?.setor && (evento.setores || []).some((x) => norm(x) === norm(contexto.setor))) { pontos += 1; sem.push(`Mesmo setor exposto (${contexto.setor})`); dims.push({ nome: 'Exposição do setor', status: 'igual' }); }
      else { dif.push(`${T} não estava entre os mais expostos na época`); dims.push({ nome: 'Exposição do ativo', status: 'diferente' }); }
    }
    if (macro && (macro.hoje || macro.epoca)) {
      let algum = 0;
      for (const [k, nome, fx, txt, ordem] of MACRO_DIMS) {
        const a = macro.hoje?.[k], b = macro.epoca?.[k];
        if (!a || !b) {
          dims.push({ nome, status: 'sem_dado' });
          const ini = { divBruta: ['2007-02', 'a série do Banco Central começa em dezembro de 2006'], credPJ12m: ['2008-05', 'a série de crédito às empresas começa em 2007 e a variação pede 12 meses'], inclinacao: ['2002-03', 'as taxas do Tesouro Direto começam em 2002'] }[k];
          const antes = !b && ini && evento?.d && String(evento.d).slice(0, 7) < ini[0];
          lim.push(`${nome}: sem dado ${!b ? 'da época' + (antes ? ` (${ini[1]})` : '') : 'de hoje'}.`);
          continue;
        }
        algum++;
        const fa = fx(a.valor), fb = fx(b.valor), igual = fa === fb;
        total += 1; if (igual) pontos += 1;
        dims.push({ nome, hoje: `${fa} (${txt(a.valor)})`, epoca: `${fb} (${txt(b.valor)})`, status: igual ? 'igual' : 'diferente', macro: k });
        if (igual) sem.push(`${nome}: ${fa} nos dois casos`);
        else if (Math.abs(ordem.indexOf(fa) - ordem.indexOf(fb)) >= 2) imp.push(`${nome}: hoje ${fa}, na época ${fb}`);
        else dif.push(`${nome}: hoje ${fa}, na época ${fb}`);
      }
      if (algum) lim.push(NOTA_MACRO);
      lim.push(NOTA_VALUATION);
      /* v1509: fase do ciclo econômico (Brasil e EUA). Fases vizinhas contam como diferença; opostas, como diferença importante. */
      for (const [k, nome] of CICLO_DIMS) {
        const a = macro.hoje?.[k], b = macro.epoca?.[k];
        if (!a || !b) { dims.push({ nome, status: 'sem_dado' }); lim.push(`${nome}: sem dado ${!b ? 'da época (antes do início da série ou faltou dado)' : 'de hoje'}.`); continue; }
        const igual = a.valor === b.valor; total += 1; if (igual) pontos += 1;
        dims.push({ nome, hoje: a.nome, epoca: b.nome, status: igual ? 'igual' : 'diferente', macro: k });
        if (igual) sem.push(`${nome}: ${a.nome} nos dois casos`);
        else if ((CICLO()?.distancia?.(a.valor, b.valor) ?? 1) >= 2) imp.push(`${nome}: hoje ${a.nome}, na época ${b.nome}`);
        else dif.push(`${nome}: hoje ${a.nome}, na época ${b.nome}`);
      }
      if (macro.hoje?.cicloBrasil || macro.hoje?.cicloEua) lim.push(NOTA_CICLO);
    } else for (const [nome, porque] of LIMITACOES_FIXAS) { lim.push(`${nome}: ${porque}.`); dims.push({ nome, status: 'sem_dado' }); }
    /* Intensidade e duração do choque da época (medidas). O choque de hoje ainda não tem reação fechada. */
    let intensidade = null;
    if (reacaoAlvo && fin(reacaoAlvo.pior)) {
      const forte = reacaoAlvo.pior <= -15 ? 'forte' : reacaoAlvo.pior <= -5 ? 'moderada' : 'leve';
      intensidade = { pior: reacaoAlvo.pior, voltouEm: reacaoAlvo.voltouEm ?? null, completo: !!reacaoAlvo.completo, texto: `Na época a queda máxima foi ${forte} (${String(reacaoAlvo.pior).replace('.', ',')}% em até 30 pregões) e ${reacaoAlvo.voltouEm === 0 ? 'o 1º pregão fechou acima do preço de antes' : reacaoAlvo.voltouEm ? `voltou ao preço de antes em ${reacaoAlvo.voltouEm} pregões` : 'não voltou ao preço de antes em 30 pregões'}.` };
      lim.push('Intensidade e duração: só a da época é medida; a de hoje depende do que ainda vai acontecer.');
    }
    const comparadas = dims.filter((d) => d.status !== 'sem_dado').length;
    const score = total ? Math.round((pontos / total) * 100) : null;
    let grau = comparadas < 3 || score == null ? 'insuficiente' : score >= 70 ? 'alta' : score >= 45 ? 'media' : 'baixa';
    if (grau === 'alta' && imp.length) grau = 'media';
    const GRAU = { alta: 'alta', media: 'média', baixa: 'baixa', insuficiente: 'insuficiente' };
    const conclusao = grau === 'insuficiente'
      ? `Comparabilidade insuficiente: só ${comparadas} dimens${comparadas === 1 ? 'ão' : 'ões'} com dado dos dois lados.`
      : `Comparabilidade histórica ${GRAU[grau]}: ${comparadas} dimensões comparadas, ${dims.filter((d) => d.status === 'igual').length} iguais${imp.length ? `, ${imp.length} diferença${imp.length > 1 ? 's' : ''} que muda${imp.length > 1 ? 'm' : ''} a leitura` : ''}. Mede o quanto os cenários se parecem, não a chance de o resultado se repetir.`;
    return { semelhancas: sem, diferencas: dif, importantes: imp, limitacoes: lim, dimensoes: dims, comparadas, score, grau, grauTexto: GRAU[grau], conclusao, intensidade, leitura: base.leitura || null };
  }
  const ORD_GRAU = { alta: 3, media: 2, baixa: 1, insuficiente: 0 };
  function maisParecido(linhas) {
    let melhor = null;
    for (const [i, l] of (linhas || []).entries()) {
      const c = l.comparacaoCompleta; if (!c) continue;
      const k = [ORD_GRAU[c.grau] || 0, c.score ?? -1, -i];
      if (!melhor || k[0] > melhor.k[0] || (k[0] === melhor.k[0] && (k[1] > melhor.k[1] || (k[1] === melhor.k[1] && k[2] > melhor.k[2])))) melhor = { k, l };
    }
    if (!melhor) return null;
    const { l } = melhor;
    return { id: l.id, titulo: l.titulo, data: l.data, grau: l.comparacaoCompleta.grau, grauTexto: l.comparacaoCompleta.grauTexto, score: l.comparacaoCompleta.score, conclusao: l.comparacaoCompleta.conclusao, aFavor: l.evidencias.aFavor.slice(0, 5), contra: l.evidencias.contra.slice(0, 5) };
  }

  /* As dez perguntas da investigação conversacional. */
  const FOCOS = Object.freeze([
    ['ja_aconteceu', /\b(ja aconteceu|aconteceu antes|ja houve|ja teve|precedente|outra vez|de novo)\b/, 'Isso já aconteceu antes?'],
    ['mais_parecido', /\b(mais parecid\w*|mais semelhant\w*|casos? parecidos?|parecid\w* com hoje)\b/, 'Qual o caso mais parecido?'],
    ['empresas', /\b(quais (empresas|acoes|ativos)|empresas? (que )?(mais )?(sofre|sofreu|sofreram|cai|caiu|cairam|perde)|mais afetad|mais sofre)/, 'Quais empresas sofreram mais?'],
    ['ibov', /\b(ibovespa|ibov|a bolsa) (reag|fez|caiu|subiu|se comport)|como (o ibovespa|a bolsa|o ibov)/, 'Como o Ibovespa reagiu?'],
    ['juros_dolar', /\b(o que aconteceu com|como (ficaram|ficou|reagiram|reagiu)|e (os )?)\s*(os )?(juros|dolar|cambio)|\bjuros e (o )?dolar\b|\bdolar e (os )?juros\b/, 'O que aconteceu com juros e dólar?'],
    ['especialistas', /\b(especialistas?|analistas?|conselho|consenso|o que (se )?pensava|pensavam|opinioes? (de )?antes)\b/, 'O que os especialistas pensavam antes?'],
    ['confirmadas', /\b(previs\w*|apostas?) .*(confirm|acert|deram certo|erraram|erros?)|(confirm|acert)\w* .*previs/, 'Quais previsões se confirmaram?'],
    ['previsoes', /\b(quais previs|previsoes (foram )?feitas|o que foi previsto|previsoes registradas)\b/, 'Quais previsões foram feitas?'],
    ['livro', /\b(livros?|autor|leitura|teoria|principio|biblioteca|o que ensina)\b/, 'Qual livro ajuda a entender?'],
    ['diferente', /\b(diferente|diferenca|diferencas|o que mudou|mudou de la|e igual)\b/, 'O que é diferente hoje?'],
  ]);
  function foco(pergunta) {
    const n = norm(pergunta);
    const achados = FOCOS.filter(([, re]) => re.test(n)).map(([k]) => k);
    if (achados.includes('confirmadas')) return [...new Set(['confirmadas', ...achados.filter((k) => k !== 'previsoes')])];
    return achados.length ? achados : ['ja_aconteceu'];
  }
  function empresasMaisAfetadas(linhas, janela = 5) {
    const por = new Map();
    for (const l of linhas || []) for (const [tk, r] of Object.entries(l.reacoes || {})) {
      if (tk === 'IBOV' || tk === 'USDBRL' || !fin(r?.janelas?.[janela]?.pct)) continue;
      if (!por.has(tk)) por.set(tk, []);
      por.get(tk).push({ ...r, evento: l.titulo, eventoId: l.id, data: l.data });
    }
    return [...por.entries()].map(([tk, rs]) => { const e = estatistica(rs, janela); return { tk, ...e, casos: rs.map((x) => ({ data: x.data, titulo: x.evento, pct: x.janelas[janela].pct })) }; })
      .sort((a, b) => (a.mediana ?? 0) - (b.mediana ?? 0)).slice(0, 8);
  }
  function jurosDolar(linhas) {
    const dol = (linhas || []).map((l) => l.reacoes?.USDBRL).filter(Boolean);
    return {
      dolar: { 1: estatistica(dol, 1), 5: estatistica(dol, 5), 30: estatistica(dol, 30) },
      juros: (linhas || []).map((l) => ({ data: l.data, titulo: l.titulo, selic: l.selic?.valor ?? null, direcao: l.selic?.direcao || null, completo: l.selic?.completo !== false })).filter((x) => fin(x.selic)),
      lacuna: 'Curva de juros futuros (DI) da época não está no app; aparece só a Selic vigente e a direção da última decisão.',
    };
  }
  function previsoesResumo(linhas) {
    const todas = (linhas || []).flatMap((l) => (l.opinioes || []).map((o) => ({ ...o, evento: l.titulo, eventoData: l.data })));
    const prev = todas.filter((o) => o.tipo === 'previsao');
    const cont = { acerto: 0, erro: 0, neutro: 0, inconclusivo: 0, sem_resultado: 0 };
    for (const o of prev) cont[o.resultado?.status || 'sem_resultado'] = (cont[o.resultado?.status || 'sem_resultado'] || 0) + 1;
    return { total: prev.length, contagem: cont, confirmadas: prev.filter((o) => o.resultado?.status === 'acerto'), lista: prev.slice(0, 12) };
  }
  function divergencias(resp) {
    const out = [];
    const v = (resp.linhas || []).map((l) => ({ l, p: l.reacoes?.[resp.alvo]?.janelas?.[5]?.pct })).filter((x) => fin(x.p));
    const sobe = v.filter((x) => x.p > 0), cai = v.filter((x) => x.p < 0);
    if (sobe.length && cai.length) out.push({ tema: `Reação de ${resp.alvo}`, leituras: [`Subiu em ${sobe.length} caso${sobe.length > 1 ? 's' : ''} (${sobe.slice(0, 3).map((x) => x.l.data.slice(0, 4)).join(', ')})`, `Caiu em ${cai.length} caso${cai.length > 1 ? 's' : ''} (${cai.slice(0, 3).map((x) => x.l.data.slice(0, 4)).join(', ')})`], nota: 'Os casos não apontam para um lado só; a resposta depende do cenário de cada época.' });
    const ops = (resp.linhas || []).flatMap((l) => l.opinioes || []).filter((o) => o.direcao);
    const dirs = [...new Set(ops.map((o) => o.direcao))];
    if (dirs.length > 1) out.push({ tema: 'Opiniões registradas antes', leituras: dirs.map((d) => `${ops.filter((o) => o.direcao === d).length} apontavam ${d}`), nota: 'Houve opiniões em direções opostas antes dos acontecimentos.' });
    const graus = [...new Set((resp.linhas || []).map((l) => l.comparacaoCompleta?.grau).filter((g) => g && g !== 'insuficiente'))];
    if (graus.includes('alta') && graus.includes('baixa')) out.push({ tema: 'Comparação com hoje', leituras: ['Alguns casos têm cenário bem parecido com o de hoje', 'Outros têm cenário bem diferente'], nota: 'Pese mais os casos de comparabilidade alta.' });
    return out;
  }
  /* Uma resposta para cada uma das dez perguntas, sempre com a camada e o que falta. */
  function respostasFoco(resp) {
    const est = resp.reacao?.estatistica?.[5], L = resp.linhas || [];
    const ib = L.map((l) => l.reacoes?.IBOV).filter(Boolean), eib = { 1: estatistica(ib, 1), 5: estatistica(ib, 5), 30: estatistica(ib, 30) };
    const emp = empresasMaisAfetadas(L), jd = jurosDolar(L), pv = previsoesResumo(L);
    const n2 = (x) => String(x).replace('.', ',');
    const txtEst = (e, tk) => (e?.n ? `${tk}: mediana de ${n2(e.mediana)}% em ${e.janela} pregões, ${e.positivos} de ${e.n} subiram${e.amostraPequena ? ' (amostra pequena)' : ''}.` : `Sem preços de ${tk} nesses casos.`);
    return {
      ja_aconteceu: { titulo: 'Isso já aconteceu antes?', texto: resp.jaAconteceu, camada: 'evidencia_historica' },
      mais_parecido: { titulo: 'Qual o caso mais parecido?', texto: resp.maisParecido ? `${resp.maisParecido.titulo} (${resp.maisParecido.data}). ${resp.maisParecido.conclusao}` : 'Sem dados para comparar os cenários.', camada: 'aplicacao_atual' },
      empresas: { titulo: 'Quais empresas sofreram mais?', texto: emp.length ? emp.slice(0, 4).map((x) => `${x.tk} ${n2(x.mediana)}% (mediana em ${x.n} caso${x.n > 1 ? 's' : ''})`).join('; ') + '.' : 'Sem preços de empresas nesses casos (só índice e câmbio).', lista: emp, camada: 'evidencia_historica' },
      ibov: { titulo: 'Como o Ibovespa reagiu?', texto: [1, 5, 30].map((j) => txtEst(eib[j], 'IBOV')).filter((x, i, a) => a.indexOf(x) === i).join(' '), estatistica: eib, camada: 'evidencia_historica' },
      juros_dolar: { titulo: 'O que aconteceu com juros e dólar?', texto: `${txtEst(jd.dolar[5], 'Dólar')} ${jd.juros.length ? 'Selic na véspera: ' + jd.juros.slice(0, 4).map((x) => `${x.data.slice(0, 4)} ${n2(x.selic)}%${x.direcao ? ' (' + (x.direcao === 'alta' ? 'subindo' : 'caindo') + ')' : ''}`).join('; ') + '.' : ''}`.trim(), dados: jd, camada: 'evidencia_historica' },
      especialistas: { titulo: 'O que os especialistas pensavam antes?', texto: (resp.antes || []).length ? (resp.antes || []).slice(0, 3).map((a) => `${a.data}: ${a.consenso?.texto || a.opinioes.map((o) => o.titulo).slice(0, 2).join('; ')}`).join(' | ') : 'Nenhuma opinião registrada antes desses acontecimentos.', camada: 'evidencia_historica' },
      previsoes: { titulo: 'Quais previsões foram feitas?', texto: pv.total ? `${pv.total} ${pv.total > 1 ? 'previsões' : 'previsão'} registrada${pv.total > 1 ? 's' : ''} antes desses acontecimentos.` : 'Nenhuma previsão do livro de registros antes desses acontecimentos.', dados: pv, camada: 'evidencia_historica' },
      confirmadas: { titulo: 'Quais previsões se confirmaram?', texto: pv.total ? `${pv.contagem.acerto} acerto${pv.contagem.acerto === 1 ? '' : 's'}, ${pv.contagem.erro} erro${pv.contagem.erro === 1 ? '' : 's'}, ${pv.contagem.inconclusivo + pv.contagem.neutro} sem conclusão e ${pv.contagem.sem_resultado} ainda sem resultado.${pv.total < 10 ? ' Amostra pequena: não vale como taxa de acerto.' : ''}` : 'Sem previsões registradas antes desses acontecimentos para conferir.', dados: pv, camada: 'evidencia_historica' },
      livro: { titulo: 'Qual livro ajuda a entender?', texto: (resp.livros || []).length ? resp.livros.slice(0, 3).map((b) => `${b.obra}${b.autor ? ' (' + b.autor + ')' : ''}${b.pagina ? ', p. ' + b.pagina : ''}`).join('; ') + '.' : 'Nenhum trecho da sua biblioteca ligado a esse tema neste aparelho.', camada: 'principio_teorico' },
      diferente: { titulo: 'O que é diferente hoje?', texto: resp.maisParecido ? (resp.maisParecido.contra.length ? resp.maisParecido.contra.slice(0, 3).join('; ') + '.' : 'Nas dimensões medidas, nada muda a leitura.') + ' ' + (L.find((l) => l.id === resp.maisParecido.id)?.comparacaoCompleta?.limitacoes?.length ? 'Sem dado: inflação, dívida, liquidez e valuation da época.' : '') : 'Sem cenário de hoje para comparar.', camada: 'aplicacao_atual' },
      _ordem: resp.foco || ['ja_aconteceu'],
      _nota: est?.n ? 'Frequência do passado não é probabilidade do futuro.' : null,
    };
  }

  /* Ligações rastreáveis livro → conceito → acontecimento → ativo → análise da época → resultado. */
  function ligacoes(resp) {
    const out = [];
    for (const b of resp?.livros || []) for (const l of (resp.linhas || []).slice(0, 3)) {
      if (b.eventoId && b.eventoId !== l.id) continue;
      out.push({
        id: 'lg_' + String(l.id) + '_' + String(b.obra_id || b.obra).slice(0, 40) + '_' + (b.indice ?? ''),
        obra: b.obra, obra_id: b.obra_id || null, autor: b.autor || null, capitulo: b.capitulo || null, pagina: b.pagina || null, trecho: String(b.trecho || '').slice(0, 300),
        conceitos: b.conceitos || [], porque: b.porque || '',
        evento: { id: l.id, data: l.data, titulo: l.titulo, fontes: (l.fontes || []).slice(0, 2) },
        ativos: (l.ativos || []).slice(0, 5),
        analiseAntes: (l.opinioes || []).slice(0, 3).map((o) => ({ id: o.id, em: o.em, origem: o.origem, titulo: o.titulo })),
        resultado: l.resultadoDepois?.texto || null,
        camadas: { principio: 'livro', evidencia: 'acontecimento e preço', interpretacao: 'ligação feita pelo app' },
        aviso: 'O livro explica o princípio; não previu o acontecimento.',
      });
    }
    const fim = out.slice(0, 9);
    try { const RL = typeof globalThis !== 'undefined' ? globalThis.DiarioRelacoes : null; RL && fim.length && RL.deLigacoes(fim); } catch {}
    return fim;
  }

  /* Qualidade das análises: por especialista, tipo de acontecimento, classe de ativo, horizonte, tipo de previsão e confiança.
   * Usa TODAS as previsões (sem escolher as boas), só resultados conferidos com dado POSTERIOR ao registro,
   * e separa o que não dá para avaliar (sem horizonte ou sem critério). Taxa só com amostra mínima. */
  const AMOSTRA_QUALIDADE = 10;
  function classeAtivo(tk) {
    const t = String(tk || '').toUpperCase();
    if (!t) return 'sem ativo';
    if (/^(IBOV|SMLL|IFIX|SPX|NDX|DJI|IDIV)$/.test(t)) return 'índice';
    if (/^(USDBRL|EURBRL|DXY)$/.test(t)) return 'câmbio';
    if (/^(BTC|ETH|SOL|XRP|BNB)/.test(t)) return 'cripto';
    if (/^[A-Z]{4}11$/.test(t)) return 'fundo ou unit';
    if (/^[A-Z]{4}\d{1,2}$/.test(t)) return 'ação';
    return 'outro';
  }
  const horizonte = (d) => (!(+d > 0) ? 'sem horizonte' : d <= 5 ? 'até 5 dias' : d <= 30 ? 'até 30 dias' : d <= 180 ? 'até 6 meses' : 'mais de 6 meses');
  function qualidade(registros, { agora = Date.now(), eventoDe = null } = {}) {
    const L = Array.isArray(registros) ? registros : [];
    const prevs = L.filter((x) => x.tipo === 'previsao');
    const res = new Map();
    const invalidos = [];
    for (const r of L.filter((x) => x.tipo === 'resultado')) {
      const p = prevs.find((x) => x.id === r.ref);
      if (!p) continue;
      /* Sem olhar o futuro ao contrário: resultado precisa usar dado posterior ao registro da previsão. */
      /* v1491: dadoEm é gravado como texto ISO pela memória central; converte antes de comparar (antes a checagem nunca rodava). */
      const tDado = fin(r.dadoEm) ? r.dadoEm : typeof r.dadoEm === 'string' ? Date.parse(r.dadoEm) : NaN;
      if ((fin(tDado) && fin(p.em) && tDado < p.em) || (fin(r.em) && r.em < p.em)) { invalidos.push(r.ref); continue; }
      if (!res.has(r.ref)) res.set(r.ref, r);
    }
    const dims = { especialista: (p) => String(p.origem || 'sem origem').split(':')[0] === 'conselho' ? p.origem : String(p.origem || 'sem origem'), tipoEvento: (p) => p.tipoEvento || eventoDe?.(p) || 'sem acontecimento ligado', classe: (p) => classeAtivo(p.tk), horizonte: (p) => (p.categoria === 'cenario' && +p.horizonte > 0 ? p.horizonte + (+p.horizonte === 1 ? ' pregão' : ' pregões') : horizonte(p.horizonteDias)), /* v1492: cenários por pregões */ tipoPrevisao: (p) => p.categoria || 'sem tipo', confianca: (p) => p.confianca || 'não informada' };
    const grupos = Object.fromEntries(Object.keys(dims).map((k) => [k, new Map()]));
    const total = { acerto: 0, erro: 0, neutro: 0, inconclusivo: 0, em_aberto: 0, sem_dados: 0, nao_avaliavel: 0 };
    for (const p of prevs) {
      const r = res.get(p.id);
      let st;
      if (r) st = r.status;
      else if (!(+p.horizonteDias > 0) || (p.categoria === 'preco' && !p.referencia)) st = 'nao_avaliavel';
      else if (fin(p.fim) && p.fim > agora) st = 'em_aberto';
      else st = 'sem_dados';
      total[st] = (total[st] || 0) + 1;
      for (const [k, f] of Object.entries(dims)) {
        const chave = f(p), g = grupos[k];
        const x = g.get(chave) || { chave, acerto: 0, erro: 0, neutro: 0, inconclusivo: 0, em_aberto: 0, sem_dados: 0, nao_avaliavel: 0 };
        x[st] = (x[st] || 0) + 1; g.set(chave, x);
      }
    }
    const fecha = (x) => { const n = x.acerto + x.erro; return { ...x, decididas: n, taxa: n >= AMOSTRA_QUALIDADE ? Math.round((x.acerto / n) * 1000) / 10 : null, aviso: n < AMOSTRA_QUALIDADE ? `Amostra pequena: ${n} de ${AMOSTRA_QUALIDADE} previsões decididas` : null }; };
    return {
      versao: VERSAO, total: fecha(total), previsoes: prevs.length, invalidadas: invalidos.length,
      por: Object.fromEntries(Object.entries(grupos).map(([k, g]) => [k, [...g.values()].map(fecha).sort((a, b) => (b.decididas - a.decididas) || String(a.chave).localeCompare(String(b.chave)))])),
      regras: [
        'Todas as previsões entram, inclusive as que deram errado.',
        'A previsão original e a data de registro nunca mudam; o resultado é um registro novo.',
        'Só vale resultado conferido com dado posterior ao registro.',
        'Sem horizonte ou sem critério verificável: não avaliável (não conta como erro).',
        `Taxa de acerto só com ${AMOSTRA_QUALIDADE} ou mais previsões decididas.`,
        'Acerto mostra coincidência entre previsão e resultado, não prova que a análise causou o resultado.',
      ],
    };
  }

  /* Uma linha para o cérebro central: o mesmo resumo em qualquer aba. */
  function resumoCentral(resp) {
    const e = resp?.reacao?.estatistica?.[5];
    if (!resp || !e?.n) return null;
    return `${resp.alvo}: em ${e.n} acontecimento${e.n > 1 ? 's' : ''} parecido${e.n > 1 ? 's' : ''}, mediana de ${String(e.mediana).replace('.', ',')}% em 5 pregões (${e.positivos} de ${e.n} subiram).`;
  }

  return Object.freeze({ VERSAO, JANELAS, MACRO_DIMS, macroNaData, AMOSTRA_MIN, AMOSTRA_QUALIDADE, CAUSA_POR_TIPO, CAUSA_NOME, CAMADAS: CAMADAS_TXT, normCandles, reacao, cenario, comparar, compararCenarios, classificar, interpretarPergunta, buscarParecidos, estatistica, opiniaoComResultado, responder, resumoCentral, faixa, foco, respostasFoco, empresasMaisAfetadas, jurosDolar, previsoesResumo, divergencias, maisParecido, ligacoes, qualidade, classeAtivo });
});
