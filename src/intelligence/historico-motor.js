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
  const VERSAO = 1447;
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
    return { n: v.length, janela, mediana: r2(mediana(v)), positivos: pos, pctPositivos: Math.round((pos / v.length) * 100), pior: r2(Math.min(...v)), melhor: r2(Math.max(...v)), amostraPequena: v.length < AMOSTRA_MIN };
  }

  /* Resultado de uma opinião registrada antes: a previsão está no livro de registros do cérebro central. */
  function opiniaoComResultado(op, registros) {
    const res = (registros || []).find((x) => x.tipo === 'resultado' && x.ref === op.ref);
    return { ...op, resultado: res ? { status: res.status, em: res.em ? new Date(res.em).toISOString().slice(0, 10) : null, valor: res.valor || null } : null };
  }

  /* Junta tudo nas oito respostas. Cada resposta diz de onde veio e o que falta. */
  function responder({ pergunta = '', alvo = null, parecidos = [], reacoes = {}, cenarios = {}, hoje = null, opinioes = {}, livros = [] } = {}) {
    const lac = [];
    const evs = parecidos.map((p) => p.ev);
    const linhas = evs.map((e) => {
      const rs = reacoes[e.id] || {}, cmp = comparar(hoje, cenarios[e.id]);
      return { id: e.id, data: e.d, titulo: e.titulo, tipo: e.tipo, porque: parecidos.find((p) => p.ev === e)?.porque || [], ativos: e.ativos || [], fontes: e.fontes || [], antesConsenso: e.antes || null, reacoes: rs, cenario: cenarios[e.id] || null, comparacao: cmp, opinioes: opinioes[e.id] || [] };
    });
    if (!linhas.length) lac.push('Nenhum acontecimento parecido no catálogo. Tente outras palavras ou o nome do ativo.');
    const tkAlvo = alvo || (linhas[0]?.ativos || [])[0] || 'IBOV';
    const doAlvo = linhas.map((l) => l.reacoes[tkAlvo]).filter(Boolean);
    const est = { 1: estatistica(doAlvo, 1), 5: estatistica(doAlvo, 5), 30: estatistica(doAlvo, 30) };
    if (linhas.length && !doAlvo.length) lac.push(`Sem preços de ${tkAlvo} nessas datas (o ativo pode não ter histórico gratuito).`);
    if (est[5].n && est[5].amostraPequena) lac.push(`Só ${est[5].n} caso${est[5].n > 1 ? 's' : ''} com preço: é frequência do passado, não probabilidade.`);
    const comOp = linhas.filter((l) => l.opinioes.length || l.antesConsenso);
    if (linhas.length && !comOp.length) lac.push('Não há opinião registrada antes desses acontecimentos (o arquivo de opiniões começa quando o Conselho e a Áurea passam a registrar).');
    if (!livros.length) lac.push('Nenhum trecho da sua biblioteca ligado a esse tema neste aparelho.');
    if (!hoje) lac.push('Cenário de hoje indisponível agora (sem conexão com os preços).');
    const melhor = linhas[0]?.comparacao || null;
    return {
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
  }

  /* Uma linha para o cérebro central: o mesmo resumo em qualquer aba. */
  function resumoCentral(resp) {
    const e = resp?.reacao?.estatistica?.[5];
    if (!resp || !e?.n) return null;
    return `${resp.alvo}: em ${e.n} acontecimento${e.n > 1 ? 's' : ''} parecido${e.n > 1 ? 's' : ''}, mediana de ${String(e.mediana).replace('.', ',')}% em 5 pregões (${e.positivos} de ${e.n} subiram).`;
  }

  return Object.freeze({ VERSAO, JANELAS, AMOSTRA_MIN, normCandles, reacao, cenario, comparar, interpretarPergunta, buscarParecidos, estatistica, opiniaoComResultado, responder, resumoCentral, faixa });
});
