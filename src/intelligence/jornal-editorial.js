/* v1451 — Jornal do Pregão 2.0: validação editorial, inteligência econômica, confronto com os dados,
 * prioridade, memória no Cérebro Central e distribuição pelo Telegram já existente.
 *
 * Regras (Luciano, projeto Jornal do Pregão 2.0):
 *  - Não inventa valores nem completa campo vazio: o que falta vira "indisponível" ou "não confirmado".
 *  - Não liga notícia a WIN, WDO, Ibovespa, dólar, Selic ou DI sem um mecanismo econômico escrito.
 *  - Separa o que a notícia diz, o que os dados do app mostram e o que não dá para concluir.
 *  - Trabalha numa CÓPIA da edição (a original e o arquivo de edições anteriores não mudam).
 *  - Telegram: reaproveita o bot e o chat já configurados no worker (nenhum token no aparelho).
 *  - Envio automático só com a edição aprovada e só se o usuário ligar; sem polling (roda em eventos).
 */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioJornalEditorial = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1451;
  const TG_API = 'https://diario-trader.lucianosilva43567.workers.dev';

  /* ---------- texto ---------- */
  const sem = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const limpa = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
  const PARADAS = new Set('para com sem por das dos que uma uns mais como sobre entre apos antes pelo pela ante hoje ontem diz dizem segundo apos ainda deve pode podem sera seria este esta esse essa isso seus suas the and for with from after amid over into will says said that this have has are was were its their than more'.split(' '));
  const tokens = (s) => new Set(sem(s).replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((x) => x.length >= 4 && !PARADAS.has(x)));
  function jaccard(a, b) {
    const A = tokens(a), B = tokens(b);
    if (!A.size || !B.size) return 0;
    let c = 0; for (const x of A) if (B.has(x)) c++;
    return c / Math.min(A.size, B.size);
  }
  const EN = /\b(the|of|to|and|in|for|on|with|as|after|amid|says|said|will|from|its|is|are|over|rates?|cuts?|hikes?|stocks?|shares?|bank|prices?|oil|week|year|record|falls?|rises?|jumps?|slips?|surges?)\b/g;
  const PT = /\b(de|do|da|dos|das|em|para|com|que|os|as|no|na|nos|nas|por|sobre|apos|alta|queda|juros|bolsa|dolar|governo|empresa|acoes)\b/g;
  function ehIngles(t) {
    const s = sem(t);
    const en = (s.match(EN) || []).length, pt = (s.match(PT) || []).length;
    return en >= 2 && en > pt;
  }
  const frases = (t) => String(t || '').split(/(?<=[.!?;])\s+|\n+/).map(limpa).filter(Boolean);
  const NUM = /[-+−]?\d+(?:[.,]\d+)*(?:\s?%|\s?(?:bi|mi|tri|bilh|milh|pontos|pts|bps|p\.p\.))?/g;
  const numerosDe = (t) => (String(t || '').match(NUM) || []).map((x) => x.replace(/\s/g, '').replace('−', '-')).filter((x) => /\d/.test(x) && !/^(19|20)\d\d$/.test(x));
  const COMUNS = new Set(['O', 'A', 'Os', 'As', 'Em', 'No', 'Na', 'Do', 'Da', 'De', 'Com', 'Para', 'Por', 'Após', 'Apos', 'Sobre', 'Entre', 'Brasil', 'EUA', 'China', 'Japão', 'Europa', 'Governo', 'Bolsa', 'Ibovespa', 'Dólar', 'Fed', 'BC', 'Banco', 'Central', 'Copom', 'Selic', 'Petróleo', 'Mercado', 'Mercados', 'Juros', 'The', 'Wall', 'Street', 'Ações', 'Empresas', 'Hoje', 'Reuters', 'Bloomberg']);
  /** Nomes próprios do título (pessoa, empresa, órgão) que não são palavras de mercado comuns. */
  function nomesProprios(t) {
    const out = [];
    const ps = String(t || '').replace(/[“”"'():,;!?]/g, ' ').split(/\s+/).filter(Boolean);
    // Título Em Maiúsculas Em Cada Palavra: não dá para separar nomes próprios com segurança.
    if (ps.length >= 4 && ps.filter((p) => /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(p)).length / ps.length > 0.6) return [];
    ps.forEach((p, i) => {
      const x = p.replace(/[.]+$/, '');
      if (x.length < 4 || COMUNS.has(x)) return;
      if (/^[A-ZÁÉÍÓÚÂÊÔÃÕÇ][a-záéíóúâêôãõç]+$/.test(x) && i > 0) out.push(x);
      else if (/^[A-Z]{4}\d{1,2}$/.test(x)) out.push(x);
    });
    return [...new Set(out)];
  }

  /* ---------- dados de mercado do próprio app (nada novo é coletado) ---------- */
  function cotacaoApp(k) {
    try {
      const md = w.DiarioMarketData;
      const q = md?.has?.(k) ? md.get(k) : null;
      if (q && Number.isFinite(+q.px)) return { k, px: +q.px, d1: q.d1 == null || q.d1 === '' ? null : +q.d1, fonte: q.fonte || q.source || 'cotações do app', em: q.horarioPreco || q.priceAt || null };
    } catch { /* sem dados */ }
    return null;
  }
  const CHAVES_COT = { dolar: ['BRL=X', 'WDO'], dxy: ['DX-Y.NYB'], ibov: ['^BVSP', 'WIN'], sp: ['^GSPC', 'ES=F'], nasdaq: ['^IXIC', 'NQ=F'], brent: ['BZ=F'], wti: ['CL=F'], ouro: ['GC=F'], minerio: ['TIO=F'], ewz: ['EWZ'], nikkei: ['^N225'], dax: ['^GDAXI'], hsi: ['^HSI'] };
  /** Cotação para um tema: primeiro a da própria edição (mesma hora), depois o cache do app. */
  function cotacaoTema(tema, ed, ctx = {}) {
    const lista = ed?.cotacoes || [];
    const RX = { dolar: /usd.?brl|d[oó]lar|wdo/i, dxy: /dxy/i, ibov: /ibov|win/i, sp: /s&p|spx|es1/i, nasdaq: /nasdaq|nq1/i, brent: /brent/i, wti: /wti/i, ouro: /ouro|gold/i, minerio: /min[eé]rio/i, ewz: /ewz/i, nikkei: /nikkei/i, dax: /dax/i, hsi: /hang|hsi/i };
    const r = lista.find((c) => RX[tema]?.test(String(c.k || '') + ' ' + String(c.n || '')));
    if (r && Number.isFinite(+r.px)) return { k: r.k || r.n, px: +r.px, d1: r.d1 == null ? null : +r.d1, fonte: 'cotações da edição', em: ed?.gerado || null };
    const ler = ctx.cotacao || cotacaoApp;
    // v1474: prefere a cotação da sessão corrente (ex.: futuro do S&P às 7h) e marca o fechamento anterior como tal.
    const E = w.DiarioEstadoMercado;
    let reserva = null;
    for (const k of CHAVES_COT[tema] || []) {
      const q = ler(k);
      if (!q) continue;
      let cl = null;
      try { cl = E?.classificar?.(k, { px: q.px, d1: q.d1, priceAt: q.em, fonte: q.fonte }); } catch { cl = null; }
      if (!cl) return q;
      const qq = { ...q, sessao: cl.sessao, rotulo: cl.rotulo, atual: cl.atual };
      if (cl.atual) return qq;
      if (!reserva && cl.usavelNarrativa !== false) reserva = qq;
    }
    return reserva;
  }

  /* ---------- direção afirmada no texto ---------- */
  const SOBE = /\b(sobe|subiu|subindo|alta|avanca|avancou|valoriza|valorizou|dispara|disparou|fortalece|fortaleceu|ganha|ganhou|rises?|rose|gains?|jumps?|surges?|climbs?|strengthens?|firmer)\b/;
  const CAI = /\b(cai|caiu|caindo|queda|recua|recuou|desvaloriza|desvalorizou|despenca|despencou|enfraquece|enfraqueceu|perde|perdeu|falls?|fell|drops?|slips?|slides?|weakens?|weaker|declines?)\b/;
  /** Direção do dólar dita numa frase: +1 / -1 / 0. "Real se valoriza" = dólar cai. Usa a moeda que é sujeito do verbo. */
  function direcaoDolar(fr) {
    const votos = [];
    for (const cl of sem(fr).split(/,|;|\s+e\s+|\s+mas\s+|\s+enquanto\s+/)) {
      const ms = SOBE.exec(cl), mc = CAI.exec(cl);
      if (!ms === !mc) continue;
      const v = ms || mc, dir = ms ? 1 : -1;
      const moedas = [];
      const re = /\b(dolar|dollar|usd|cambio|wdo|dxy|real|reais)\b/g; let m;
      while ((m = re.exec(cl))) moedas.push({ i: m.index, real: /^rea/.test(m[1]) });
      if (!moedas.length) continue;
      const antes = moedas.filter((x) => x.i < v.index);
      const suj = antes.length ? antes[antes.length - 1] : moedas[0];
      votos.push(suj.real ? -dir : dir);
    }
    if (!votos.length) return 0;
    const soma = votos.reduce((a, b) => a + b, 0);
    return soma > 0 ? 1 : soma < 0 ? -1 : 0;
  }
  /** O que a frase diz sobre o Fed: 'corte', 'alta' ou 'pausa'. */
  function sinalFed(fr) {
    const s = sem(fr);
    if (!/\b(fed|fomc|powell|federal reserve|banco central americano|bc americano)\b/.test(s)) return null;
    if (/\b(corte|cortes|cortar|reduzir os juros|reducao (dos|de) juros|afrouxamento|dovish|rate cuts?|cut rates)\b/.test(s) && !/\b(adia|adiar|adie|adiem|adiamento|posterga\w*|sem pressa|descarta|afasta|menos cortes)\b/.test(s)) return 'corte';
    if (/\b(alta de juros|elevar os juros|aperto|hawkish|rate hikes?|hike|subir os juros)\b/.test(s)) return 'alta';
    if (/\b(manter|manutencao|pausa|adia|adiar|adie|adiem|adiamento|posterga\w*|sem pressa|descarta|afasta|menos cortes|hold)\b/.test(s)) return 'pausa';
    return null;
  }

  /* ---------- inteligência econômica (regras do app; rotulada como interpretação) ---------- */
  const REGRAS = [
    { id: 'fed', re: /\b(fed|fomc|powell|treasur|juros americanos|juros nos eua|payroll|cpi|pce)\b/, tema: 'Juros nos EUA',
      mecanismo: 'Juros mais altos nos EUA atraem capital para títulos americanos e para o dólar; com isso, moedas emergentes como o real tendem a perder valor e o custo de capital sobe para empresas que dependem de crédito. Juros mais baixos fazem o caminho inverso.',
      setores: ['Bancos', 'Exportadoras', 'Empresas de crescimento'], ativos: [['Dólar (USD/BRL)', 'indireto', 'diferencial de juros e fluxo de capital'], ['DI futuro', 'indireto', 'juros externos puxam a curva local'], ['Ibovespa', 'potencial', 'fluxo estrangeiro e taxa de desconto']],
      positivos: 'Sinal de cortes tende a aliviar dólar e juros futuros e a favorecer ações domésticas.', negativos: 'Sinal de juros altos por mais tempo tende a pressionar real, DI e ações sensíveis a juros.', acompanhar: 'Treasuries de 2 e 10 anos, DXY, falas de dirigentes do Fed e o próximo dado de inflação americana.' },
    { id: 'selic', re: /\b(copom|selic|banco central|galipolo|focus|juros futuros|curva de juros)\b/, tema: 'Política monetária no Brasil',
      mecanismo: 'A Selic define o custo do crédito e a taxa de desconto dos ativos. Selic mais alta encarece financiamento e pesa sobre varejo, construção e empresas endividadas; ao mesmo tempo aumenta a atratividade do real pelo diferencial de juros.',
      setores: ['Varejo', 'Construção civil', 'Bancos', 'Empresas endividadas'], ativos: [['DI futuro', 'direto', 'expectativa para a Selic'], ['Dólar (USD/BRL)', 'indireto', 'diferencial de juros'], ['Ibovespa', 'indireto', 'taxa de desconto e crédito']],
      positivos: 'Sinal de cortes tende a favorecer setores ligados a crédito e consumo.', negativos: 'Sinal de alta ou de pausa longa tende a pressionar varejo, construção e small caps.', acompanhar: 'Ata e comunicado do Copom, Focus, IPCA e a curva de DI.' },
    { id: 'inflacao', re: /\b(ipca|inflacao|igp|precos ao consumidor|cpi|pce)\b/, tema: 'Inflação',
      mecanismo: 'Inflação acima do esperado eleva a chance de juros maiores por mais tempo; isso passa para a curva de juros e, por ela, para câmbio e bolsa.',
      setores: ['Varejo', 'Bancos', 'Consumo'], ativos: [['DI futuro', 'indireto', 'expectativa de juros'], ['Dólar (USD/BRL)', 'potencial', 'diferencial de juros']],
      positivos: 'Inflação abaixo do esperado tende a aliviar juros futuros.', negativos: 'Inflação acima do esperado tende a pressionar juros futuros e ações sensíveis a juros.', acompanhar: 'Núcleos de inflação, serviços e as projeções do Focus.' },
    { id: 'petroleo', re: /\b(petroleo|brent|wti|opep|opec|oil|combustive|gasolina|diesel)\b/, tema: 'Petróleo',
      mecanismo: 'O preço do petróleo muda a receita das petroleiras e o custo de combustível de aéreas, transportadoras e da economia; também entra na inflação pelos combustíveis.',
      setores: ['Petróleo e gás', 'Aéreas', 'Transporte', 'Químico'], ativos: [['PETR4', 'direto', 'receita com o preço do barril'], ['PRIO3', 'direto', 'receita com o preço do barril'], ['AZUL4', 'indireto', 'custo de querosene']],
      positivos: 'Petróleo em alta tende a favorecer petroleiras.', negativos: 'Petróleo em alta tende a pesar sobre aéreas, transporte e inflação.', acompanhar: 'Brent, decisões da Opep+, estoques nos EUA e política de preços da Petrobras.' },
    { id: 'minerio', re: /\b(minerio|iron ore|vale|siderurg|aco)\b/, tema: 'Minério e siderurgia',
      mecanismo: 'O minério de ferro define boa parte da receita da Vale e das siderúrgicas; a Vale tem peso relevante no Ibovespa, então o efeito pode chegar ao índice.',
      setores: ['Mineração', 'Siderurgia'], ativos: [['VALE3', 'direto', 'receita com o preço do minério'], ['Ibovespa', 'indireto', 'peso da Vale no índice']],
      positivos: 'Minério em alta tende a favorecer Vale e siderúrgicas.', negativos: 'Minério em queda tende a pesar sobre Vale e sobre o índice.', acompanhar: 'Minério em Dalian e Singapura e dados de aço e construção na China.' },
    { id: 'china', re: /\b(china|chines|pequim|beijing|yuan|pboc)\b/, tema: 'China',
      mecanismo: 'A China é a maior compradora de minério, soja e celulose do Brasil; sinais de demanda chinesa passam para os preços dessas commodities e para as empresas que as exportam.',
      setores: ['Mineração', 'Agronegócio', 'Papel e celulose'], ativos: [['VALE3', 'indireto', 'demanda por minério'], ['SUZB3', 'potencial', 'demanda por celulose'], ['Dólar (USD/BRL)', 'potencial', 'termos de troca']],
      positivos: 'Estímulo ou dados fortes na China tendem a favorecer exportadoras de commodities.', negativos: 'Desaceleração chinesa tende a pesar sobre minério e exportadoras.', acompanhar: 'PMIs, crédito, medidas de estímulo e preços de minério.' },
    { id: 'fiscal', re: /\b(fiscal|arcabouco|orcamento|haddad|tesouro|divida publica|gasto|meta fiscal|precatorio)\b/, tema: 'Contas públicas',
      mecanismo: 'Dúvida sobre as contas públicas aumenta o prêmio de risco exigido para financiar o governo; isso aparece primeiro nos juros longos e no dólar e depois nas ações domésticas e estatais.',
      setores: ['Bancos', 'Estatais', 'Varejo'], ativos: [['DI futuro', 'direto', 'prêmio de risco nos vencimentos longos'], ['Dólar (USD/BRL)', 'indireto', 'risco país'], ['Ibovespa', 'indireto', 'taxa de desconto']],
      positivos: 'Medidas críveis de controle de gastos tendem a reduzir o prêmio de risco.', negativos: 'Sinais de gasto acima da meta tendem a pressionar juros longos e dólar.', acompanhar: 'Resultado primário, votações no Congresso e leilões do Tesouro.' },
    { id: 'japao', re: /\b(japao|japan|boj|banco do japao|jgb|iene|yen|nikkei)\b/, tema: 'Juros no Japão',
      mecanismo: 'Juros japoneses mais altos podem desmontar operações de carry trade, em que se toma dinheiro em iene para aplicar em moedas que pagam mais; a saída dessas posições pode pressionar moedas emergentes, entre elas o real.',
      setores: ['Exportadoras', 'Bancos'], ativos: [['Dólar (USD/BRL)', 'potencial', 'desmonte de carry trade'], ['Ibovespa', 'potencial', 'aversão a risco global']],
      positivos: 'Estabilidade no Japão reduz o risco de saída rápida de capital de emergentes.', negativos: 'Alta rápida de juros no Japão pode gerar saída de capital de emergentes.', acompanhar: 'Rendimento do JGB de 10 anos, iene e reuniões do BoJ.' },
    { id: 'comercio', re: /\b(tarifa|tarifas|tariff|guerra comercial|exportac|importac|sancao|sancoes)\b/, tema: 'Comércio exterior',
      mecanismo: 'Tarifas mudam preço e volume do que um país vende ao outro; exportadoras afetadas perdem receita e a incerteza costuma fortalecer o dólar contra moedas emergentes.',
      setores: ['Exportadoras', 'Agronegócio', 'Siderurgia'], ativos: [['Dólar (USD/BRL)', 'indireto', 'aversão a risco e balança comercial'], ['Ibovespa', 'potencial', 'exportadoras e risco global']],
      positivos: 'Acordos ou redução de tarifas tendem a aliviar exportadoras.', negativos: 'Novas tarifas tendem a pesar sobre exportadoras e a pressionar o real.', acompanhar: 'Anúncios oficiais, listas de produtos e respostas dos parceiros.' },
    { id: 'resultado', re: /\b(lucro|prejuizo|balanco|resultado|receita|ebitda|guidance|dividendo|jcp|recompra|earnings)\b/, tema: 'Resultado de empresa',
      mecanismo: 'Resultado acima ou abaixo do esperado muda a estimativa de lucro futuro e, com ela, o preço justo da ação da própria empresa; pares do mesmo setor podem reagir por comparação.',
      setores: ['Setor da empresa citada'], ativos: [],
      positivos: 'Números acima do consenso tendem a favorecer a ação.', negativos: 'Números abaixo do consenso ou revisão de projeções tendem a pesar sobre a ação.', acompanhar: 'Teleconferência, projeções da empresa e revisão de analistas.' },
  ];
  const ATIVOS_MACRO = /\b(win|wdo|ibovespa|ibov|indice|dolar|cambio|selic|di futuro|juros futuros|curva de juros)\b/;
  const MECANISMO = /\b(porque|pois|via|por meio|devido|em razao|reflete|pressiona|encarece|barateia|reduz|aumenta|eleva|fluxo|custo|receita|margem|demanda|oferta|expectativa|diferencial|premio de risco|taxa de desconto|carry|exporta|importa|credito|financiamento|peso no indice)\b/;
  const TICKER = /\b[A-Z]{4}(3|4|5|6|11)\b/g;

  function textoMat(m) { return [m?.titulo, m?.linha_fina, m?.texto, m?.por_que_importa].filter(Boolean).join(' \n'); }
  function regrasDe(m) { const s = sem(textoMat(m)); return REGRAS.filter((r) => r.re.test(s)); }

  /** As 10 perguntas do projeto, com o impacto separado em direto/indireto/potencial/indeterminado. */
  function fichaEconomica(m) {
    const regras = regrasDe(m);
    const txt = textoMat(m);
    const empresas = [...new Set([...(String(txt).match(TICKER) || []), ...(m?.ativos || []).filter((a) => /^[A-Z]{4}\d{1,2}$/.test(String(a)))])].slice(0, 8);
    const ativos = [];
    const add = (nome, impacto, canal) => { if (!ativos.some((a) => a.ativo === nome)) ativos.push({ ativo: nome, impacto, canal }); };
    empresas.forEach((tk) => add(tk, 'direto', 'empresa citada na notícia'));
    regras.forEach((r) => r.ativos.forEach(([n, i, c]) => add(n, i, c)));
    const primeira = frases(m?.texto || m?.linha_fina || m?.titulo)[0] || '';
    const r0 = regras[0];
    return {
      origem: 'interpretacao_app', versao: VERSAO,
      o_que: primeira || 'Não informado na fonte.',
      por_que: m?.por_que_importa || (r0 ? r0.mecanismo : 'A fonte não explica a causa.'),
      importancia: null,
      setores: [...new Set(regras.flatMap((r) => r.setores))].slice(0, 6),
      empresas,
      ativos: ativos.length ? ativos : [{ ativo: 'Mercado em geral', impacto: 'indeterminado', canal: 'o app não encontrou relação econômica clara' }],
      mecanismo: regras.length ? regras.map((r) => r.mecanismo).join(' ') : 'O app não identificou um mecanismo econômico claro; nenhum ativo foi ligado à notícia.',
      positivos: regras.map((r) => r.positivos).join(' ') || 'Não determinado.',
      negativos: regras.map((r) => r.negativos).join(' ') || 'Não determinado.',
      acompanhar: regras.map((r) => r.acompanhar).join(' ') || 'Novas informações da fonte original.',
      cenarios: r0 ? [
        { nome: 'Se o fato se confirmar como descrito', texto: r0.positivos.startsWith('Sinal') ? r0.negativos : r0.positivos },
        { nome: 'Se o fato for revisto ou desmentido', texto: 'O efeito descrito tende a se desfazer; acompanhe a fonte original e a reação dos preços.' },
        { nome: 'O que não dá para concluir', texto: 'A direção dos preços depende de outros fatores do dia; a ligação acima é hipótese, não previsão.' },
      ] : [],
      temas: regras.map((r) => r.tema),
    };
  }

  /* ---------- prioridade ---------- */
  const CRITICO = /\b(copom|fomc|decisao de juros|payroll|ipca|cpi|pib|guerra|ataque|invasao|default|calote|intervencao|circuit breaker|impeachment|renuncia|tarifa|sancao|falencia|recuperacao judicial|fato relevante)\b/;
  const FONTE_FORTE = /\b(banco central|bcb|ibge|cvm|b3|tesouro|fed|federal reserve|sec|reuters|bloomberg|valor|estadao|folha|infomoney|broadcast|wsj|financial times|ft)\b/;
  function relevancia(m, agora = Date.now()) {
    const s = sem(textoMat(m)), f = [];
    let p = 20;
    if (CRITICO.test(s)) { p += 30; f.push('tema de alto impacto'); }
    const regras = regrasDe(m);
    if (regras.length) { p += Math.min(20, regras.length * 8); f.push('mecanismo econômico identificado'); }
    const nAtivos = (m?.ativos || []).length + (String(textoMat(m)).match(TICKER) || []).length;
    if (nAtivos) { p += Math.min(12, nAtivos * 3); f.push('ativos expostos'); }
    if (ATIVOS_MACRO.test(s)) { p += 6; f.push('afeta índice, câmbio ou juros'); }
    const nf = +m?.n_fontes || (m?.fontes || []).length || 0;
    if (nf >= 3) { p += 6; f.push(nf + ' fontes'); }
    if (FONTE_FORTE.test(sem(m?.fonte || (m?.fontes || []).map((x) => x.nome).join(' ')))) { p += 6; f.push('fonte de alta confiança'); }
    const t = Date.parse(m?.publicado_em || '');
    if (Number.isFinite(t) && agora - t < 12 * 3600000) { p += 6; f.push('recente'); }
    if (Number.isFinite(t) && agora - t > 48 * 3600000) { p -= 10; f.push('antiga'); }
    p = Math.max(0, Math.min(100, p));
    const nivel = p >= 75 ? 'Crítica' : p >= 55 ? 'Alta' : p >= 35 ? 'Moderada' : 'Baixa';
    return { nivel, pontos: p, fatores: f };
  }
  const ORDEM_NIVEL = { 'Crítica': 0, Alta: 1, Moderada: 2, Baixa: 3 };

  /* ---------- validação ---------- */
  function campoIncompleto(linha) {
    const s = String(linha ?? '');
    if (/\b(undefined|null|NaN)\b/.test(s)) return true;
    const i = s.indexOf(':');
    if (i < 0) return false;
    const v = s.slice(i + 1).trim();
    if (!v) return true;
    if (/^[(·\-–—,;]/.test(v)) return true;
    if (/[,(\-–—:]$/.test(v) || /\d[.,]$/.test(v)) return true;
    return false;
  }
  function materias(ed) { return [ed?.manchete, ...(ed?.materias || [])].filter(Boolean); }
  function fontesTxt(m) { return m?.fonte || (m?.fontes || []).map((f) => f.nome).filter(Boolean).join(', ') || ''; }

  /**
   * Valida a edição (sem alterar). Retorna pendências com gravidade:
   *  critica  → bloqueia o envio automático;  alta → bloqueia o automático se não resolvida;
   *  moderada / baixa → avisa, não bloqueia.
   */
  function validar(ed, ctx = {}) {
    const pend = [], contr = [], agora = ctx.agora || Date.now();
    const P = (tipo, grav, txt, onde, extra) => pend.push({ tipo, gravidade: grav, texto: txt, onde: onde || null, ...(extra || {}) });
    if (!ed || !ed.manchete) return { status: 'em_preparacao', pendencias: [{ tipo: 'sem_edicao', gravidade: 'critica', texto: 'Edição ainda não carregada.' }], contradicoes: [], bloqueiaAuto: true, motivos: ['Edição ainda não carregada.'] };
    const ms = materias(ed);
    ms.forEach((m, i) => {
      const onde = i === 0 ? 'manchete' : 'materia:' + (i - 1);
      const corpo = [m.linha_fina, m.texto, m.por_que_importa].filter(Boolean).join(' ');
      // 1. manchete x texto: nomes e números da manchete precisam aparecer no texto.
      const semCorpo = sem(corpo);
      const faltaNome = nomesProprios(m.titulo).filter((n) => !semCorpo.includes(sem(n)));
      if (corpo.length > 60 && faltaNome.length) P('manchete_texto', 'alta', `A manchete cita ${faltaNome.join(', ')}, mas o texto não fala disso.`, onde, { titulo: m.titulo });
      const numsCorpo = numerosDe(corpo).map((x) => x.replace(/[^\d,.%-]/g, ''));
      const faltaNum = numerosDe(m.titulo).filter((n) => !numsCorpo.some((c) => c.includes(n.replace(/[^\d,.%-]/g, ''))));
      if (corpo.length > 60 && faltaNum.length) P('manchete_numero', 'alta', `O número ${faltaNum.join(', ')} da manchete não aparece no texto.`, onde, { titulo: m.titulo });
      // 2. idioma
      if (ehIngles(m.titulo)) P('titulo_ingles', 'baixa', 'Manchete em inglês sem tradução confirmada.', onde, { titulo: m.titulo });
      // 3. completude
      if (!limpa(m.texto) || limpa(m.texto) === limpa(m.titulo)) P('materia_incompleta', 'moderada', 'Matéria sem resumo próprio.', onde, { titulo: m.titulo });
      if (!fontesTxt(m) && !(ed.fontes || []).length) P('sem_fonte', 'moderada', 'Fonte original não informada.', onde, { titulo: m.titulo });
      if (!m.publicado_em && !ed.gerado) P('sem_data', 'baixa', 'Data de publicação não informada.', onde, { titulo: m.titulo });
      // 4. vínculo com WIN/WDO/Ibovespa/dólar/Selic sem mecanismo
      frases(corpo).forEach((fr) => {
        const s = sem(fr);
        if (ATIVOS_MACRO.test(s) && /\b(impact|afeta|afetar|mexe|pesa|pressiona|beneficia|favorece|prejudica|reflexo|efeito)\w*/.test(s) && !MECANISMO.test(s.replace(/\b(pressiona|pesa)\b/g, '')))
          P('vinculo_sem_mecanismo', 'moderada', 'Liga a notícia a índice, câmbio ou juros sem explicar o mecanismo.', onde, { trecho: fr.slice(0, 220), titulo: m.titulo });
      });
      // 5. preço sem variação
      frases(corpo).forEach((fr) => {
        const s = sem(fr);
        if (/\b(petroleo|brent|wti|ouro|minerio)\b/.test(s) && /(us\$|\$)\s?\d/.test(s) && !/%/.test(fr)) P('preco_sem_variacao', 'moderada', 'Preço citado sem a variação do dia.', onde, { trecho: fr.slice(0, 220), titulo: m.titulo });
      });
    });
    // 6. Em poucas linhas: campos incompletos
    (ed.em_poucas_linhas || []).forEach((l, i) => { if (campoIncompleto(l)) P('campo_incompleto', 'moderada', `Campo incompleto: "${limpa(l).slice(0, 80)}".`, 'poucas:' + i); });
    // 7. Cotações sem variação
    (ed.cotacoes || []).forEach((c) => { if (c && c.px != null && (c.d1 == null || c.d1 === '')) P('cotacao_sem_variacao', 'baixa', `${c.n || c.k}: preço sem a variação do dia.`, 'cotacoes'); });
    // 8. Contradições entre matérias e com os dados do app
    const ditos = { dolar: [], fed: [] };
    ms.forEach((m, i) => frases(textoMat(m)).forEach((fr) => {
      const d = direcaoDolar(fr); if (d) ditos.dolar.push({ d, fr, i, m });
      const f = sinalFed(fr); if (f) ditos.fed.push({ f, fr, i, m });
    }));
    let sobe = null, cai = null;
    for (const a of ditos.dolar) for (const b of ditos.dolar) if (!sobe && a.d > 0 && b.d < 0 && a.i !== b.i) { sobe = a; cai = b; }
    if (sobe && cai) contr.push({ tema: 'Direção do dólar', gravidade: 'alta', a: { diz: sobe.fr.slice(0, 200), fonte: fontesTxt(sobe.m) || 'fonte não informada', titulo: sobe.m.titulo }, b: { diz: cai.fr.slice(0, 200), fonte: fontesTxt(cai.m) || 'fonte não informada', titulo: cai.m.titulo }, conclusao: 'As matérias divergem sobre a direção do dólar. Não dá para afirmar uma das duas sem conferir a cotação.' });
    let fc = null, fp = null;
    for (const a of ditos.fed) for (const b of ditos.fed) if (!fc && a.f === 'corte' && b.f !== 'corte' && a.i !== b.i) { fc = a; fp = b; }
    if (fc && fp) contr.push({ tema: 'Expectativa para o Fed', gravidade: 'alta', a: { diz: fc.fr.slice(0, 200), fonte: fontesTxt(fc.m) || 'fonte não informada', titulo: fc.m.titulo }, b: { diz: fp.fr.slice(0, 200), fonte: fontesTxt(fp.m) || 'fonte não informada', titulo: fp.m.titulo }, conclusao: 'As matérias divergem sobre o próximo passo do Fed. Trate como expectativa em disputa, não como fato.' });
    // Confronto com os dados: notícia x cotação
    const q = cotacaoTema('dolar', ed, ctx), qd = cotacaoTema('dxy', ed, ctx);
    for (const x of ditos.dolar) {
      const ref = /\b(dxy|global|moedas fortes|euro|iene)\b/.test(sem(x.fr)) ? qd : q;
      if (ref && ref.d1 != null && Math.abs(ref.d1) >= 0.15 && Math.sign(ref.d1) !== x.d) {
        contr.push({ tema: 'Notícia x dados: dólar', gravidade: 'alta', a: { diz: x.fr.slice(0, 200), fonte: fontesTxt(x.m) || 'fonte não informada', titulo: x.m.titulo }, b: { diz: `${ref.k}: ${ref.d1 > 0 ? '+' : ''}${ref.d1.toFixed(2).replace('.', ',')}% no dia`, fonte: ref.fonte, em: ref.em }, conclusao: 'A notícia descreve uma direção diferente da que os dados mostram agora. Pode ser texto antigo ou outro horário; não dá para concluir sem a hora da notícia.' });
        break;
      }
    }
    const contrPend = contr.map((c) => ({ tipo: 'contradicao', gravidade: c.gravidade, texto: c.tema + ': ' + c.conclusao }));
    const todas = [...pend, ...contrPend];
    const bloqueiam = todas.filter((p) => p.gravidade === 'critica' || p.gravidade === 'alta');
    // Pendência de baixa relevância (item secundário marcado como indisponível) não bloqueia a edição inteira.
    const status = bloqueiam.length ? 'com_pendencias' : 'aprovada';
    return { versao: VERSAO, status, pendencias: todas, contradicoes: contr, bloqueiaAuto: bloqueiam.length > 0, motivos: bloqueiam.map((p) => p.texto), validadoEm: new Date(agora).toISOString() };
  }

  /* ---------- cópia corrigida da edição ---------- */
  const CACHE = new WeakMap();
  function aplicar(ed, ctx = {}) {
    if (!ed || typeof ed !== 'object' || !ed.manchete) return ed;
    if (ed._editorial && ed._editorial.versao === VERSAO) return ed;
    if (CACHE.has(ed)) return CACHE.get(ed);
    let v;
    try { v = JSON.parse(JSON.stringify(ed)); } catch { return ed; }
    const val = validar(ed, ctx), agora = ctx.agora || Date.now();
    const porOnde = (onde) => val.pendencias.filter((p) => p.onde === onde);
    const ajusta = (m, onde) => {
      if (!m) return m;
      // Manchete em português; o título original fica como referência.
      if (ehIngles(m.titulo)) {
        const pt = (m.fontes || []).map((f) => f.titulo).find((t) => t && !ehIngles(t) && t.length > 15);
        if (!m.titulo_original) m.titulo_original = m.titulo;
        if (pt) { m.titulo = pt; m.titulo_traduzido = 'título de outra fonte em português'; } else m.titulo_idioma = 'en';
      }
      m.relevancia = relevancia(m, agora);
      m.ficha = fichaEconomica(m);
      m.ficha.importancia = `${m.relevancia.nivel}: ${m.relevancia.fatores.join(', ') || 'sem fatores de destaque'}`;
      m.pendencias = porOnde(onde).map((p) => p.texto);
      if (!m.fonte && !(m.fontes || []).length) m.fonte = '';
      m.fonte_exibida = fontesTxt(m) || ((ed.fontes || []).length ? 'Fontes da edição (lista no fim)' : 'Fonte não informada');
      m.data_exibida = m.publicado_em || ed.gerado || '';
      return m;
    };
    v.manchete = ajusta(v.manchete, 'manchete');
    const mats = (v.materias || []).map((m, i) => ajusta(m, 'materia:' + i));
    // Duplicadas: mantém a mais relevante e junta as fontes das duas.
    const unicas = [];
    for (const m of mats) {
      if (jaccard(m.titulo, v.manchete.titulo) >= 0.6) { (v.manchete.fontes_extra = v.manchete.fontes_extra || []).push(fontesTxt(m)); continue; }
      const igual = unicas.find((u) => jaccard(u.titulo, m.titulo) >= 0.6);
      if (igual) { (igual.fontes_extra = igual.fontes_extra || []).push(fontesTxt(m)); continue; }
      // Matéria sem texto próprio não entra para preencher espaço.
      if (!limpa(m.texto) || limpa(m.texto) === limpa(m.titulo)) continue;
      unicas.push(m);
    }
    unicas.sort((a, b) => ORDEM_NIVEL[a.relevancia.nivel] - ORDEM_NIVEL[b.relevancia.nivel] || b.relevancia.pontos - a.relevancia.pontos);
    v.materias = unicas;
    v.em_poucas_linhas = (v.em_poucas_linhas || []).map((l) => {
      if (!campoIncompleto(l)) return l;
      const i = String(l).indexOf(':');
      return (i > 0 ? String(l).slice(0, i).trim() : limpa(l)) + ': dado indisponível';
    });
    (v.cotacoes || []).forEach((c) => { if (c && c.px != null && (c.d1 == null || c.d1 === '')) c.variacao_indisponivel = true; });
    v._editorial = { versao: VERSAO, status: val.status, pendencias: val.pendencias, contradicoes: val.contradicoes, bloqueiaAuto: val.bloqueiaAuto, motivos: val.motivos, validadoEm: val.validadoEm, duplicadas: mats.length - unicas.length };
    if (envioDe(v)) v._editorial.status = 'enviada';
    CACHE.set(ed, v);
    try { w.dispatchEvent?.(new CustomEvent('diario:jornal-validado', { detail: { dia: v.dia, edicao: v.edicao, status: v._editorial.status } })); } catch { /* sem DOM */ }
    setTimeout(() => { try { registrarNoCerebro(v); } catch { /* opcional */ } try { autoTalvez(v); } catch { /* opcional */ } }, 0);
    return v;
  }

  /* ---------- resumo para o Telegram (texto montado e escapado no worker) ---------- */
  const SECAO = (m) => {
    const s = sem((m.editoria || '') + ' ' + (m.caderno || '') + ' ' + (m.ficha?.temas || []).join(' '));
    if (/empresa|resultado|companhia|bolsa/.test(s)) return 'empresas';
    if (/internacional|global|eua|china|europa|juros nos eua|japao|comercio/.test(s)) return 'internacional';
    return 'economia';
  };
  function resumoTelegram(v) {
    const ed = aplicar(v);
    const ms = ed.materias || [];
    const linha = (m) => ({ titulo: m.titulo, porque: m.por_que_importa || '', nivel: m.relevancia?.nivel || '', fonte: m.fonte_exibida || '' });
    const por = (sec) => ms.filter((m) => SECAO(m) === sec).slice(0, 3).map(linha);
    const riscos = [];
    (ed._editorial?.contradicoes || []).forEach((c) => riscos.push(c.tema + ': ' + c.conclusao));
    ms.filter((m) => m.relevancia?.nivel === 'Crítica').slice(0, 2).forEach((m) => riscos.push(m.titulo + (m.ficha?.negativos ? ' — ' + m.ficha.negativos.split('. ')[0] : '')));
    return {
      versao: VERSAO, dia: ed.dia, periodo: ed.edicao, nome: ed.nome || '', status: ed._editorial?.status || '',
      manchete: linha(ed.manchete),
      economia: por('economia'), empresas: por('empresas'), internacional: por('internacional'),
      agenda: (ed.agenda || []).slice(0, 6).map((a) => ({ quando: a.quando || '', evento: a.evento || '' })),
      riscos: riscos.slice(0, 4),
      poucas: (ed.em_poucas_linhas || []).slice(0, 5),
    };
  }

  /* ---------- Cérebro Central e memória do jornal (no aparelho) ---------- */
  const K_MEM = 'diario-jr-memoria-v1451';
  const lerJ = (k, d) => { try { return JSON.parse(w.localStorage?.getItem(k) || 'null') ?? d; } catch { return d; } };
  const gravaJ = (k, v) => { try { w.localStorage?.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
  const chaveMat = (ed, m) => (ed.dia || '') + '|' + sem(m.titulo).replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 90);
  function registrarNoCerebro(ed) {
    if (!ed?._editorial) return 0;
    const mem = lerJ(K_MEM, []);
    const ja = new Set(mem.map((x) => x.chave));
    let novos = 0;
    for (const m of materias(ed)) {
      const chave = chaveMat(ed, m);
      const parecido = mem.find((x) => x.dia === ed.dia && jaccard(x.titulo, m.titulo) >= 0.6);
      if (ja.has(chave) || parecido) {
        // Mesma notícia de outra fonte: só acrescenta a fonte (o registro e a análise não mudam).
        const alvo = parecido || mem.find((x) => x.chave === chave);
        const f = fontesTxt(m);
        if (alvo && f && !(alvo.fontes || []).includes(f)) { (alvo.fontes = alvo.fontes || []).push(f); }
        if (alvo && m.reacao_medida && !alvo.observado) alvo.observado = { texto: String(m.reacao_medida).slice(0, 240), em: new Date().toISOString() };
        continue;
      }
      const reg = {
        chave, dia: ed.dia, edicao: ed.edicao, titulo: m.titulo, titulo_original: m.titulo_original || '',
        fontes: [fontesTxt(m)].filter(Boolean), link: m.fonte_url || '', publicado_em: m.publicado_em || '',
        empresas: m.ficha?.empresas || [], ativos: (m.ficha?.ativos || []).map((a) => a.ativo + ' (' + a.impacto + ')'), setores: m.ficha?.setores || [],
        interpretacao: m.ficha?.mecanismo || '', hipoteses: (m.ficha?.cenarios || []).map((c) => c.nome + ': ' + c.texto),
        contra: (ed._editorial.contradicoes || []).filter((c) => c.a?.titulo === m.titulo || c.b?.titulo === m.titulo).map((c) => c.conclusao),
        relevancia: m.relevancia?.nivel || '', confianca: (m.pendencias || []).length ? 'baixa' : (m.n_fontes >= 2 ? 'média' : 'baixa'),
        observado: m.reacao_medida ? { texto: String(m.reacao_medida).slice(0, 240), em: new Date().toISOString() } : null,
        registradoEm: new Date().toISOString(),
      };
      mem.push(reg); ja.add(chave); novos++;
      // Cérebro Central: só notícias relevantes, uma vez (o próprio Cérebro ignora repetidas).
      if (/Crítica|Alta/.test(reg.relevancia) && w.DiarioCentralEventos?.publicar) {
        const tks = (m.ficha?.empresas || []).slice(0, 6);
        w.DiarioCentralEventos.publicar({ titulo: m.titulo, ativos: tks, quando: m.publicado_em || ed.gerado, origem: 'jornal', conf: 'imprensa', fonte: fontesTxt(m) || 'Jornal do Pregão', link: /^https:\/\//.test(m.fonte_url || '') ? m.fonte_url : undefined, nota: (m.ficha?.mecanismo || '').slice(0, 400), tipo: tks.length ? undefined : 'macro' }).catch(() => {});
      }
    }
    while (mem.length > 600) mem.shift();
    gravaJ(K_MEM, mem);
    return novos;
  }
  /** Quando o mesmo assunto apareceu antes (só edições anteriores; nada do futuro). */
  function precedentes(m, dia) {
    const mem = lerJ(K_MEM, []);
    return mem.filter((x) => x.dia < (dia || '9999') && jaccard(x.titulo, m.titulo) >= 0.35).slice(-4).reverse();
  }
  async function precedentesCompletos(m, dia) {
    const r = { jornal: precedentes(m, dia), historia: [], livros: [] };
    try {
      const D = w.DiarioHistoricoDados, M = w.DiarioHistoricoMotor;
      if (D?.catalogo && M?.buscarParecidos) { const cat = await D.catalogo(); r.historia = (M.buscarParecidos(cat, { texto: m.titulo + ' ' + (m.texto || ''), limite: 3 }) || []).slice(0, 3); }
    } catch { /* sem catálogo */ }
    try {
      const D = w.DiarioHistoricoDados, C = w.DiarioHistoricoConceitos;
      if (D?.buscarLivros) { const conceitos = C?.conceitosDoTexto ? Object.keys(C.conceitosDoTexto(textoMat(m))).slice(0, 4) : []; r.livros = (await D.buscarLivros(m.titulo + ' ' + (m.ficha?.mecanismo || ''), { conceitos, limite: 2 })) || []; }
    } catch { /* sem biblioteca */ }
    return r;
  }

  /* ---------- envio pelo Telegram ---------- */
  const K_TG = 'diario-jr-tg-v1451';
  const config = () => ({ auto: false, modo: 'completo', hora: '', ...lerJ(K_TG + ':cfg', {}) });
  const salvarConfig = (c) => gravaJ(K_TG + ':cfg', { auto: !!c.auto, modo: ['resumo', 'pdf', 'completo'].includes(c.modo) ? c.modo : 'completo', hora: /^\d{2}:\d{2}$/.test(c.hora || '') ? c.hora : '' });
  const idEdicao = (ed) => 'jr-' + (ed.dia || 'sem-dia') + '-' + (ed.edicao || 'ed');
  const envios = () => lerJ(K_TG + ':envios', {});
  function envioDe(ed) { const e = envios()[idEdicao(ed)]; return e && e.ok ? e : null; }
  function marcaEnvio(ed, modo, r) {
    const m = envios(); const id = idEdicao(ed);
    m[id] = { ...(m[id] || {}), [modo]: { ok: !!r.ok, em: new Date().toISOString(), motivo: r.motivo || r.erro || '' }, ok: !!(m[id]?.ok || r.ok) };
    const ks = Object.keys(m).sort(); while (ks.length > 60) delete m[ks.shift()];
    gravaJ(K_TG + ':envios', m);
  }
  async function base64Pdf(ed) {
    const H = w.DiarioJornalHost;
    if (!H?.pdfBytes) throw new Error('Gerador de PDF indisponível.');
    const { bytes } = await H.pdfBytes(ed);
    let bin = ''; const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return w.btoa(bin);
  }
  /** Envia pelo worker. modo: resumo | pdf | completo. origem: manual | auto. */
  async function enviar(edIn, { modo = 'completo', origem = 'manual', forcar = false, fetchFn } = {}) {
    const ed = aplicar(edIn);
    const st = ed._editorial || {};
    if (origem === 'auto' && st.bloqueiaAuto) return { ok: false, motivo: 'bloqueado_validacao', motivos: st.motivos };
    const corpo = { edicao: { id: idEdicao(ed), dia: ed.dia, periodo: ed.edicao, nome: ed.nome || '' }, modo, origem, validacao: { status: st.status, pendencias: (st.pendencias || []).length }, forcar: !!forcar };
    if (modo !== 'pdf') corpo.resumo = resumoTelegram(ed);
    if (modo !== 'resumo') {
      corpo.pdfBase64 = await base64Pdf(ed);
      if (corpo.pdfBase64.length > 8000000) return { ok: false, motivo: 'pdf_grande_demais' };
      corpo.filename = `jornal-do-pregao-${ed.dia}-${ed.edicao}.pdf`;
    }
    const f = fetchFn || w.fetch?.bind(w);
    let r;
    try {
      const res = await f(TG_API + '/v1/telegram/jornal/enviar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
      r = await res.json().catch(() => ({ ok: false, motivo: 'resposta_invalida' }));
    } catch (e) { r = { ok: false, motivo: 'sem_conexao', erro: String(e?.message || e).slice(0, 120) }; }
    marcaEnvio(ed, modo, r);
    if (!r.ok) { const fila = lerJ(K_TG + ':pendentes', []); if (!fila.some((x) => x.id === corpo.edicao.id && x.modo === modo)) fila.push({ id: corpo.edicao.id, modo, em: Date.now() }); gravaJ(K_TG + ':pendentes', fila.slice(-10)); }
    else gravaJ(K_TG + ':pendentes', lerJ(K_TG + ':pendentes', []).filter((x) => !(x.id === corpo.edicao.id && x.modo === modo)));
    return r;
  }
  async function historico(fetchFn) {
    const f = fetchFn || w.fetch?.bind(w);
    try { const r = await f(TG_API + '/v1/telegram/jornal/historico'); return await r.json(); } catch (e) { return { ok: false, motivo: 'sem_conexao' }; }
  }
  /** Automático: só se o usuário ligou, depois do horário escolhido, com a edição aprovada e sem envio anterior. */
  let autoEmCurso = false;
  function autoTalvez(ed) {
    const c = config();
    if (!c.auto || autoEmCurso || !ed?._editorial || envioDe(ed)) return;
    if (ed._editorial.bloqueiaAuto) { marcaEnvio(ed, 'auto', { ok: false, motivo: 'Não enviado: ' + (ed._editorial.motivos[0] || 'pendências') }); return; }
    const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
    if (ed.dia !== hoje) return;
    if (c.hora) { const h = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Sao_Paulo' }); if (h < c.hora) return; }
    autoEmCurso = true;
    enviar(ed, { modo: c.modo, origem: 'auto' }).finally(() => { autoEmCurso = false; });
  }

  /* ---------- interface (discreta, dentro do cartão do Jornal) ---------- */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const NOME_STATUS = { em_preparacao: 'Em preparação', em_validacao: 'Em validação', aprovada: 'Aprovada', com_pendencias: 'Com pendências', enviada: 'Enviada' };
  const dataBr = (iso) => { const t = Date.parse(iso || ''); return Number.isFinite(t) ? new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }) : 'data não informada'; };
  /** Bloco aberto da matéria: ficha econômica, fonte, data e alertas. */
  function blocoMateria(m) {
    if (!m?.ficha) return '';
    const f = m.ficha;
    const ativos = f.ativos.map((a) => `<li><b>${esc(a.ativo)}</b> · ${esc(a.impacto)} <span class="mut">(${esc(a.canal)})</span></li>`).join('');
    return `<div class="jre-ficha"><div class="jre-lin"><span class="jre-niv jre-${esc(sem(m.relevancia?.nivel || ''))}">${esc(m.relevancia?.nivel || '')}</span><span class="sm mut">${esc(m.fonte_exibida || '')} · ${esc(dataBr(m.data_exibida))}${m.titulo_original ? ' · original: ' + esc(m.titulo_original) : ''}${m.titulo_idioma === 'en' ? ' · título em inglês, sem tradução confirmada' : ''}</span></div>
${(m.pendencias || []).length ? `<div class="jre-alerta sm">${m.pendencias.map((p) => '⚠ ' + esc(p)).join('<br>')}</div>` : ''}
<details class="jre-det"><summary>Leitura econômica</summary><div class="sm"><p><b>Mecanismo.</b> ${esc(f.mecanismo)}</p><p><b>Ativos e setores</b></p><ul>${ativos}</ul>${f.setores.length ? `<p class="mut">Setores: ${esc(f.setores.join(', '))}</p>` : ''}<p><b>Efeitos positivos.</b> ${esc(f.positivos)}</p><p><b>Efeitos negativos.</b> ${esc(f.negativos)}</p><p><b>O que acompanhar.</b> ${esc(f.acompanhar)}</p>${f.cenarios.length ? `<p><b>Cenários</b></p><ul>${f.cenarios.map((c) => `<li><b>${esc(c.nome)}.</b> ${esc(c.texto)}</li>`).join('')}</ul>` : ''}<p class="mut">Interpretação do app por regras econômicas; não é fato nem recomendação.</p><button type="button" class="btn s" data-jre-prec="${esc(m.titulo).slice(0, 180)}">Quando isso aconteceu antes</button><div class="jre-prec"></div></div></details></div>`;
  }
  function painel(edIn) {
    const ed = aplicar(edIn);
    if (!ed?._editorial) return '';
    const st = { ...ed._editorial }, c = config(), env = envios()[idEdicao(ed)];
    if (env?.ok) st.status = 'enviada';
    const contr = (st.contradicoes || []).map((x) => `<li><b>${esc(x.tema)}.</b> ${esc(x.conclusao)}<br><span class="mut">Notícia: “${esc(x.a.diz)}” (${esc(x.a.fonte)})</span><br><span class="mut">${x.b.titulo ? 'Outra notícia' : 'Dados do app'}: “${esc(x.b.diz)}” (${esc(x.b.fonte)}${x.b.em ? ', ' + esc(dataBr(x.b.em)) : ''})</span></li>`).join('');
    const outras = (st.pendencias || []).filter((p) => p.tipo !== 'contradicao').slice(0, 12).map((p) => `<li>${esc(p.texto)}${p.titulo ? ` <span class="mut">(${esc(String(p.titulo).slice(0, 70))})</span>` : ''}</li>`).join('');
    const ult = env ? Object.entries(env).filter(([k, v]) => v && typeof v === 'object').map(([k, v]) => `${k}: ${v.ok ? 'enviado' : 'falhou'} ${esc(dataBr(v.em))}${v.motivo && !v.ok ? ' (' + esc(v.motivo) + ')' : ''}`).join(' · ') : 'Nenhum envio desta edição.';
    return `<details class="jre-painel"><summary><span class="jre-st jre-st-${esc(st.status)}">${esc(NOME_STATUS[st.status] || st.status)}</span><span class="sm mut">${(st.pendencias || []).length ? (st.pendencias.length + ' pendência' + (st.pendencias.length > 1 ? 's' : '')) : 'sem pendências'} · Telegram</span></summary>
<div class="jre-corpo sm">${contr ? `<p><b>Divergências</b></p><ul>${contr}</ul>` : ''}${outras ? `<p><b>Pendências</b></p><ul>${outras}</ul>` : ''}${st.duplicadas ? `<p class="mut">${st.duplicadas} matéria(s) repetida(s) ou sem texto próprio saíram desta edição.</p>` : ''}
<div class="jre-tg" role="group" aria-label="Distribuição pelo Telegram"><button type="button" class="btn s" data-jre-tg="resumo">Enviar resumo</button><button type="button" class="btn s" data-jre-tg="pdf">Enviar PDF</button><button type="button" class="btn s" data-jre-tg="completo">Enviar completo</button><button type="button" class="btn s" data-jre-hist="1">Histórico</button></div>
<p class="mut jre-ult">${ult}</p>
<label class="jre-cfg"><input type="checkbox" data-jre-auto="1"${c.auto ? ' checked' : ''}> Enviar sozinho quando a edição estiver aprovada</label>
<div class="jre-cfg"><label>Modo <select data-jre-modo="1"><option value="completo"${c.modo === 'completo' ? ' selected' : ''}>Resumo + PDF</option><option value="resumo"${c.modo === 'resumo' ? ' selected' : ''}>Só resumo</option><option value="pdf"${c.modo === 'pdf' ? ' selected' : ''}>Só PDF</option></select></label> <label>A partir de <input type="time" data-jre-hora="1" value="${esc(c.hora)}"></label></div>
<p class="mut">Vai para o chat do Telegram já configurado no app. Com pendência grave, o envio automático fica parado e o motivo aparece aqui; o envio manual continua possível.</p><div class="jre-hist"></div></div></details>`;
  }
  const CSS = '.jre-host{margin:6px 0 2px}.jre-painel{border:1px solid var(--line,#ffffff1f);border-radius:var(--ds-radius,12px);padding:4px 10px}.jre-painel>summary{display:flex;gap:8px;align-items:center;min-height:40px;cursor:pointer;list-style:none}.jre-painel>summary::-webkit-details-marker{display:none}.jre-st{font-size:12px;font-weight:600;padding:2px 8px;border-radius:999px;border:1px solid var(--ds-amber,#c9a227);color:var(--ds-amber,#c9a227)}.jre-st-com_pendencias{border-color:#d9822b;color:#d9822b}.jre-st-aprovada,.jre-st-enviada{border-color:var(--ds-amber,#c9a227)}.jre-corpo ul{margin:4px 0 8px 18px;padding:0}.jre-corpo li{margin:3px 0}.jre-tg{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}.jre-tg .btn,.jre-det .btn{min-height:40px}.jre-cfg{display:flex;flex-wrap:wrap;gap:10px;align-items:center;min-height:40px}.jre-cfg input[type=checkbox]{width:20px;height:20px}.jre-cfg select,.jre-cfg input[type=time]{min-height:36px}.jre-ficha{margin-top:var(--s-3,10px);padding-top:6px;border-top:1px dashed var(--line,#ffffff1f)}.jre-lin{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.jre-niv{font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--ds-amber,#c9a227)}.jre-niv.jre-critica{color:#e5484d}.jre-alerta{margin:6px 0;padding:6px 8px;border-left:2px solid #d9822b;background:#d9822b14;border-radius:0 8px 8px 0}.jre-det>summary{min-height:40px;display:flex;align-items:center;cursor:pointer;color:var(--ds-amber,#c9a227)}.jre-det ul{margin:4px 0 8px 18px;padding:0}';
  function estilo() { const d = w.document; if (!d?.head || d.getElementById('jre-css')) return; const st = d.createElement('style'); st.id = 'jre-css'; st.textContent = CSS; d.head.appendChild(st); }
  function liga() {
    estilo();
    const d = w.document;
    if (!d?.addEventListener || liga.ok) return; liga.ok = true;
    d.addEventListener('click', async (ev) => {
      const t = ev.target?.closest?.('[data-jre-tg],[data-jre-hist],[data-jre-prec]');
      if (!t) return;
      const H = w.DiarioJornalHost, ed = H?.edicao?.();
      if (!ed) return;
      if (t.dataset.jreTg) {
        const modo = t.dataset.jreTg, v = aplicar(ed), st = v._editorial || {};
        if (st.bloqueiaAuto && !w.confirm?.('Esta edição tem pendências: ' + (st.motivos || []).slice(0, 2).join(' ') + '\n\nEnviar mesmo assim?')) return;
        const ja = envioDe(v)?.[modo]?.ok;
        if (ja && !w.confirm?.('Esta edição já foi enviada nesse formato. Enviar de novo?')) return;
        t.disabled = true; const rot = t.textContent; t.textContent = 'Enviando…';
        const r = await enviar(ed, { modo, origem: 'manual', forcar: !!ja });
        t.disabled = false; t.textContent = rot;
        w.toast?.(r.ok ? (r.duplicado ? 'Já tinha sido enviado; nada repetido.' : 'Enviado pelo Telegram.') : 'Telegram: ' + (r.motivo === 'telegram_nao_configurado' ? 'bot não configurado no servidor.' : r.motivo === 'sem_conexao' ? 'sem conexão. Fica na fila para reenviar.' : (r.motivo || 'falhou')));
        H.repinta?.();
      } else if (t.dataset.jreHist) {
        const box = t.closest('.jre-corpo')?.querySelector('.jre-hist');
        if (box) box.textContent = 'Carregando…';
        const h = await historico();
        if (box) box.innerHTML = h?.ok && (h.envios || []).length ? '<ul>' + h.envios.slice(0, 20).map((x) => `<li>${esc(dataBr(x.em))} · ${esc(x.edicao || '')} · ${esc(x.modo || '')} · ${x.ok ? 'enviado' : 'falhou'}${x.origem ? ' · ' + esc(x.origem) : ''}${x.motivo && !x.ok ? ' (' + esc(x.motivo) + ')' : ''}</li>`).join('') + '</ul>' : '<p class="mut">' + (h?.ok ? 'Nenhum envio registrado ainda.' : 'Histórico indisponível agora.') + '</p>';
      } else if (t.dataset.jrePrec) {
        const v = aplicar(ed), m = materias(v).find((x) => esc(x.titulo).slice(0, 180) === t.dataset.jrePrec);
        const box = t.parentElement?.querySelector('.jre-prec');
        if (!m || !box) return;
        box.textContent = 'Procurando…';
        const r = await precedentesCompletos(m, v.dia);
        const j = r.jornal.map((x) => `<li>${esc(x.dia)}: ${esc(x.titulo)}${x.observado ? ' · depois: ' + esc(x.observado.texto) : ''}</li>`).join('');
        const hs = r.historia.map((x) => `<li>${esc(x.data || x.dia || '')} ${esc(x.titulo || x.nome || '')}</li>`).join('');
        const lv = r.livros.map((x) => `<li>${esc(x.obra || x.titulo_obra || 'Livro')}${x.autor ? ', ' + esc(x.autor) : ''}${x.capitulo ? ', ' + esc(x.capitulo) : ''}${x.pagina ? ', p. ' + esc(x.pagina) : ''}</li>`).join('');
        box.innerHTML = (j ? `<p><b>No Jornal</b></p><ul>${j}</ul>` : '') + (hs ? `<p><b>Máquina do Tempo</b></p><ul>${hs}</ul>` : '') + (lv ? `<p><b>Na biblioteca</b></p><ul>${lv}</ul>` : '') || '<p class="mut">Nada parecido encontrado nas edições anteriores, na Máquina do Tempo ou nos livros.</p>';
      }
    });
    d.addEventListener('change', (ev) => {
      const t = ev.target; if (!t?.closest?.('.jre-painel')) return;
      const c = config();
      if (t.dataset.jreAuto) c.auto = !!t.checked;
      if (t.dataset.jreModo) c.modo = t.value;
      if (t.dataset.jreHora) c.hora = t.value;
      salvarConfig(c);
      w.toast?.(c.auto ? 'Envio automático ligado.' : 'Envio automático desligado.');
    });
    // Reenvio do que ficou na fila: só quando o app volta à tela (sem polling).
    d.addEventListener('visibilitychange', () => {
      if (d.hidden) return;
      const fila = lerJ(K_TG + ':pendentes', []), ed = w.DiarioJornalHost?.edicao?.();
      if (!fila.length || !ed || !config().auto) return;
      const p = fila.find((x) => x.id === idEdicao(ed) && Date.now() - x.em > 120000);
      if (p) enviar(ed, { modo: p.modo, origem: 'auto' });
    });
  }
  liga();

  return Object.freeze({ VERSAO, REGRAS, ehIngles, nomesProprios, campoIncompleto, direcaoDolar, sinalFed, jaccard, relevancia, fichaEconomica, validar, aplicar, resumoTelegram, registrarNoCerebro, precedentes, precedentesCompletos, config, salvarConfig, idEdicao, enviar, historico, envioDe, blocoMateria, painel, NOME_STATUS });
});
