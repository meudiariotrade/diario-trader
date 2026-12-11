/* v1450 — Busca associativa na biblioteca (funções puras, sem rede e sem armazenamento).
 * Acha trechos por CONCEITO, não só pela palavra igual: "empresas que sofrem com alta de juros" encontra
 * trechos sobre alavancagem, custo de capital, taxa de desconto e ciclo monetário, mesmo sem a palavra "juros".
 * Como funciona (híbrido, tudo no aparelho):
 *  1. Léxico: as palavras da pergunta, pesadas pela raridade na biblioteca (BM25 simplificado).
 *  2. Conceitual: uma ontologia fixa de conceitos de mercado (termos em português e inglês) e um grafo de relações
 *     com o motivo de cada ligação. A pergunta vira conceitos diretos + conceitos relacionados (peso menor).
 *  3. Nota final = 45% léxico + 55% conceitual. Cada trecho diz POR QUE apareceu.
 * Privacidade: este arquivo não faz fetch, não usa IA e não guarda nada. Os livros nunca saem do aparelho.
 * Camadas (CLAUDE.md §9): trecho de livro = princípio teórico. Nunca "o livro previu o acontecimento".
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioHistoricoConceitos = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const VERSAO = 1452;
  const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  /* Grupos pedidos: economia, princípios de investimento, comportamento do mercado, ciclos, psicologia,
   * gestão de risco, valuation, dívida, liquidez, política monetária, crises e oportunidades. */
  const GRUPOS = Object.freeze({
    economia: 'Conceitos econômicos', principios: 'Princípios de investimento', comportamento: 'Comportamento do mercado',
    ciclos: 'Ciclos econômicos e de mercado', psicologia: 'Psicologia do investidor', risco: 'Gestão de risco', valuation: 'Valuation',
    divida: 'Endividamento', liquidez: 'Liquidez', monetaria: 'Política monetária', crises: 'Crises e oportunidades',
  });

  /* Termos = radicais normalizados (sem acento). Casam no início da palavra: "alavanc" pega alavancagem e alavancada. */
  const CONCEITOS = Object.freeze([
    { id: 'juros', nome: 'juros e política monetária', grupo: 'monetaria', termos: ['juro', 'selic', 'copom', 'fomc', 'fed funds', 'banco central', 'bancos centrais', 'taxa basica', 'aperto monetario', 'afrouxamento', 'politica monetaria', 'interest rate', 'monetary polic', 'central bank', 'rate hike', 'rate cut', 'tightening', 'federal reserve'] },
    { id: 'inflacao', nome: 'inflação', grupo: 'economia', termos: ['inflac', 'ipca', 'igp-m', 'indice de precos', 'poder de compra', 'inflation', 'consumer price', 'deflac', 'deflation', 'hiperinflac'] },
    { id: 'ciclo_economico', nome: 'ciclo econômico', grupo: 'ciclos', termos: ['recessao', 'recessoes', 'expansao economica', 'ciclo economico', 'ciclos economicos', 'desaceleracao', 'crescimento economico', 'pib', 'recession', 'business cycle', 'economic cycle', 'boom', 'depressao', 'depression', 'slowdown'] },
    { id: 'ciclo_mercado', nome: 'ciclo e tendência de mercado', grupo: 'ciclos', termos: ['mercado em alta', 'mercado em baixa', 'mercado de alta', 'mercado de baixa', 'tendencia de alta', 'tendencia de baixa', 'bull market', 'bear market', 'ciclo de mercado', 'reversao', 'topo de mercado', 'fundo de mercado', 'market cycle', 'secular'] },
    { id: 'alavancagem', nome: 'alavancagem e endividamento', grupo: 'divida', termos: ['alavanc', 'endivid', 'divida liquida', 'dividas', 'leverage', 'indebted', 'debt', 'emprestimo', 'borrowing', 'passivo', 'debenture', 'covenant', 'refinanc'] },
    { id: 'custo_capital', nome: 'custo de capital', grupo: 'valuation', termos: ['custo de capital', 'custo do capital', 'wacc', 'taxa de desconto', 'cost of capital', 'discount rate', 'taxa minima de atratividade', 'premio de risco', 'risk premium', 'custo da divida', 'custo do dinheiro'] },
    { id: 'valuation', nome: 'valuation e preço justo', grupo: 'valuation', termos: ['valuation', 'valor intrinseco', 'intrinsic value', 'preco justo', 'margem de seguranca', 'margin of safety', 'fluxo de caixa descontado', 'discounted cash', 'preco/lucro', 'p/l', 'multiplo', 'price-to-earnings', 'earnings yield', 'valor presente', 'present value', 'subavaliad', 'sobrevaloriz', 'undervalued', 'overvalued'] },
    { id: 'liquidez', nome: 'liquidez e caixa', grupo: 'liquidez', termos: ['liquidez', 'liquidity', 'caixa', 'cash', 'funding', 'capital de giro', 'working capital', 'falta de credito', 'resgate', 'redemption', 'margin call', 'chamada de margem', 'iliquid'] },
    { id: 'credito', nome: 'crédito e inadimplência', grupo: 'divida', termos: ['credito', 'credit', 'inadimpl', 'default', 'calote', 'spread de credito', 'credit spread', 'rating', 'classificacao de risco', 'rebaixament', 'downgrade', 'grau de investimento', 'investment grade', 'junk'] },
    { id: 'crise', nome: 'crise e pânico', grupo: 'crises', termos: ['crise', 'crises', 'crash', 'panico', 'panic', 'colapso', 'collapse', 'quebra', 'falencia', 'bankrupt', 'contagio', 'contagion', 'corrida bancaria', 'bank run', 'circuit breaker', 'meltdown', 'turbulencia'] },
    { id: 'bolha', nome: 'bolha e euforia', grupo: 'comportamento', termos: ['bolha', 'bubble', 'euforia', 'euphoria', 'mania', 'especulac', 'speculat', 'exuberancia', 'exuberance', 'frenesi'] },
    { id: 'psicologia', nome: 'psicologia do investidor', grupo: 'psicologia', termos: ['medo', 'fear', 'ganancia', 'greed', 'manada', 'herd', 'vies', 'bias', 'emoc', 'emotion', 'sentimento', 'sentiment', 'otimism', 'pessimism', 'mr. market', 'sr. mercado', 'aversao a perda', 'loss aversion', 'excesso de confianca', 'overconfidence', 'disciplina', 'paciencia', 'patience', 'comportamental', 'behavioral'] },
    { id: 'risco', nome: 'gestão de risco', grupo: 'risco', termos: ['gestao de risco', 'gerenciamento de risco', 'risk management', 'diversific', 'stop loss', 'stop-loss', 'drawdown', 'tamanho da posicao', 'position siz', 'hedge', 'protecao', 'perda maxima', 'controle de risco', 'preservar capital', 'preservacao de capital'] },
    { id: 'volatilidade', nome: 'volatilidade', grupo: 'comportamento', termos: ['volatil', 'oscilac', 'vix', 'desvio padrao', 'standard deviation', 'turbulen', 'instabilidade'] },
    { id: 'cambio', nome: 'câmbio e moeda', grupo: 'economia', termos: ['cambio', 'cambial', 'dolar', 'moeda', 'currency', 'exchange rate', 'desvaloriz', 'devaluation', 'real brasileiro', 'divisas', 'fx'] },
    { id: 'fiscal', nome: 'política fiscal e dívida pública', grupo: 'economia', termos: ['fiscal', 'divida publica', 'deficit', 'superavit', 'gasto publico', 'gastos publicos', 'teto de gastos', 'arcabouco', 'austeridade', 'austerity', 'government debt', 'public debt', 'orcamento', 'budget', 'risco pais', 'soberan', 'sovereign'] },
    { id: 'commodities', nome: 'commodities', grupo: 'economia', termos: ['commodit', 'petroleo', 'oil', 'minerio', 'iron ore', 'opep', 'opec', 'brent', 'soja', 'ouro', 'gold', 'materias-primas', 'materias primas'] },
    { id: 'lucros', nome: 'lucros e margens', grupo: 'principios', termos: ['lucro', 'lucros', 'earnings', 'profit', 'margem', 'margin', 'receita', 'revenue', 'rentabilidade', 'roe', 'retorno sobre', 'resultado operacional', 'balanco'] },
    { id: 'dividendos', nome: 'dividendos e proventos', grupo: 'principios', termos: ['dividend', 'provento', 'juros sobre capital', 'yield', 'payout', 'renda passiva'] },
    { id: 'oportunidade', nome: 'oportunidade e visão contrária', grupo: 'crises', termos: ['oportunidade', 'opportunit', 'barganha', 'bargain', 'pechincha', 'contrarian', 'contrari', 'comprar barato', 'buy low', 'quando todos estao vendendo', 'liquidacao', 'desconto'] },
    { id: 'longo_prazo', nome: 'horizonte de longo prazo', grupo: 'principios', termos: ['longo prazo', 'long term', 'long-term', 'paciencia', 'juros compostos', 'compound', 'buy and hold', 'manter por anos'] },
    { id: 'politica', nome: 'política e intervenção', grupo: 'economia', termos: ['eleic', 'election', 'governo', 'government', 'intervenc', 'intervention', 'regulac', 'regulation', 'populis', 'impeachment', 'estatal', 'estatais', 'state-owned', 'nacionaliz'] },
    { id: 'geopolitica', nome: 'geopolítica e guerra', grupo: 'crises', termos: ['guerra', 'war', 'conflito', 'conflict', 'sanc', 'sanction', 'invasao', 'invasion', 'geopolit', 'terroris', 'embargo'] },
    { id: 'governanca', nome: 'governança e fraude', grupo: 'principios', termos: ['governanca', 'governance', 'fraude', 'fraud', 'contabil', 'accounting', 'auditoria', 'audit', 'conflito de interesse', 'administracao da empresa', 'gestores', 'management', 'transparencia', 'corrupc', 'corruption'] },
    { id: 'bancos', nome: 'sistema bancário', grupo: 'liquidez', termos: ['banco', 'bancos', 'bank', 'banking', 'deposit', 'sistema financeiro', 'financial system', 'instituicoes financeiras', 'basileia', 'basel', 'reservas bancarias'] },
    { id: 'tamanho_choque', nome: 'choques e eventos extremos', grupo: 'crises', termos: ['cisne negro', 'black swan', 'choque', 'shock', 'evento extremo', 'cauda', 'tail risk', 'imprevis', 'catastrof', 'desastre'] },
  ]);
  const POR_ID = Object.freeze(Object.fromEntries(CONCEITOS.map((c) => [c.id, c])));

  /* Grafo de relações: cada ligação tem o motivo, para a explicação do trecho. Simétrico na busca. */
  const RELACOES = Object.freeze([
    ['juros', 'alavancagem', 'juros altos pesam mais em quem deve muito'],
    ['juros', 'custo_capital', 'juros sobem o custo de capital das empresas'],
    ['juros', 'valuation', 'juros maiores aumentam a taxa de desconto e reduzem o valor presente'],
    ['juros', 'credito', 'aperto monetário encarece e restringe o crédito'],
    ['juros', 'inflacao', 'o banco central mexe nos juros para conter a inflação'],
    ['juros', 'ciclo_economico', 'o ciclo monetário acompanha o ciclo econômico'],
    ['juros', 'cambio', 'diferença de juros entre países mexe no câmbio'],
    ['juros', 'liquidez', 'juros altos drenam a liquidez do mercado'],
    ['inflacao', 'lucros', 'inflação aperta margens de quem não repassa preços'],
    ['inflacao', 'valuation', 'inflação alta corrói o valor real dos fluxos futuros'],
    ['alavancagem', 'credito', 'dívida alta depende de crédito disponível'],
    ['alavancagem', 'risco', 'alavancagem amplia perdas e ganhos'],
    ['alavancagem', 'crise', 'empresas e bancos alavancados quebram primeiro nas crises'],
    ['alavancagem', 'liquidez', 'dívida curta exige caixa para rolar'],
    ['custo_capital', 'valuation', 'o custo de capital é a taxa usada para descontar o valor'],
    ['crise', 'liquidez', 'nas crises o dinheiro some e a liquidez seca'],
    ['crise', 'psicologia', 'crises são movidas por medo e efeito manada'],
    ['crise', 'oportunidade', 'crises costumam criar preços abaixo do valor'],
    ['crise', 'bancos', 'crises financeiras passam pelo sistema bancário'],
    ['crise', 'volatilidade', 'crises vêm com volatilidade extrema'],
    ['crise', 'tamanho_choque', 'crises nascem de choques inesperados'],
    ['bolha', 'psicologia', 'bolhas são euforia coletiva'],
    ['bolha', 'valuation', 'na bolha o preço se descola do valor'],
    ['bolha', 'crise', 'bolhas costumam terminar em crise'],
    ['psicologia', 'volatilidade', 'emoções exageram os movimentos de preço'],
    ['psicologia', 'oportunidade', 'o pessimismo alheio abre oportunidades'],
    ['psicologia', 'longo_prazo', 'disciplina e paciência protegem do impulso'],
    ['risco', 'volatilidade', 'volatilidade é uma medida de risco'],
    ['risco', 'longo_prazo', 'gestão de risco mantém o investidor no jogo'],
    ['valuation', 'oportunidade', 'comprar abaixo do valor é a margem de segurança'],
    ['valuation', 'lucros', 'o valor depende dos lucros futuros'],
    ['lucros', 'dividendos', 'dividendos saem dos lucros'],
    ['cambio', 'commodities', 'commodities são cotadas em dólar'],
    ['cambio', 'fiscal', 'risco fiscal pressiona a moeda'],
    ['fiscal', 'juros', 'dívida pública alta pressiona os juros longos'],
    ['fiscal', 'credito', 'risco soberano mexe no crédito do país'],
    ['politica', 'fiscal', 'decisões de governo mudam as contas públicas'],
    ['politica', 'governanca', 'interferência política afeta a gestão das estatais'],
    ['geopolitica', 'commodities', 'guerras mexem na oferta de commodities'],
    ['geopolitica', 'tamanho_choque', 'guerras são choques externos'],
    ['governanca', 'crise', 'fraudes revelam riscos escondidos e derrubam a confiança'],
    ['bancos', 'liquidez', 'bancos dependem de depósitos e liquidez'],
    ['bancos', 'credito', 'bancos são o canal do crédito'],
    ['ciclo_economico', 'lucros', 'recessões derrubam lucros'],
    ['ciclo_economico', 'ciclo_mercado', 'o mercado costuma antecipar o ciclo econômico'],
    ['ciclo_mercado', 'psicologia', 'tendências se alimentam do humor dos investidores'],
  ]);
  const VIZ = (() => {
    const m = new Map(CONCEITOS.map((c) => [c.id, []]));
    for (const [a, b, porque] of RELACOES) { m.get(a).push({ id: b, porque }); m.get(b).push({ id: a, porque }); }
    return m;
  })();

  /* Um regex só para todos os termos (mais longos primeiro), começando em limite de palavra. */
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  const TERMO_PARA = new Map();
  for (const c of CONCEITOS) for (const t of c.termos) if (!TERMO_PARA.has(t)) TERMO_PARA.set(t, c.id);
  const RE_SRC = '(?:^|[^a-z0-9])(' + [...TERMO_PARA.keys()].sort((a, b) => b.length - a.length).map(esc).join('|') + ')';

  /* Conta os conceitos de um texto: {id: ocorrências}. */
  function conceitosDoTexto(texto) {
    const n = norm(texto), out = {};
    if (!n) return out;
    const re = new RegExp(RE_SRC, 'g');
    let m;
    while ((m = re.exec(n))) { const id = TERMO_PARA.get(m[1]); if (id) out[id] = (out[id] || 0) + 1; re.lastIndex = m.index + m[0].length; }
    return out;
  }

  /* Pergunta → conceitos diretos (peso 1) + relacionados (peso 0,5), com o motivo da relação. */
  function expandir(diretos) {
    const pesos = {}, motivos = {};
    for (const id of diretos) { pesos[id] = 1; motivos[id] = null; }
    for (const id of diretos) for (const v of VIZ.get(id) || []) {
      if (pesos[v.id] >= 0.5) continue;
      pesos[v.id] = 0.5; motivos[v.id] = { de: id, porque: v.porque };
    }
    return { pesos, motivos };
  }
  function conceitosDaPergunta(pergunta) {
    const diretos = Object.keys(conceitosDoTexto(pergunta));
    return { diretos, ...expandir(diretos) };
  }

  /* Conceitos de um acontecimento do catálogo (título, resumo, temas, setores e causa). */
  function conceitosDoEvento(ev) {
    if (!ev) return [];
    const extra = { juros: ['juros'], crise: ['crise'], guerra: ['guerra'], eleicao: ['eleição'], fato: ['governança'], noticia: [] }[ev.tipo] || [];
    const c = conceitosDoTexto([ev.titulo, ev.resumo, ...(ev.temas || []), ...(ev.setores || []), ev.classificacao?.causa || '', ...extra].join(' . '));
    return Object.keys(c).sort((a, b) => c[b] - c[a]);
  }

  /* ---------- Índice de uma obra ---------- */
  const palavras = (t) => (norm(t).match(/[a-z0-9]{3,}/g) || []);
  const PARADAS = new Set(['para', 'como', 'uma', 'com', 'das', 'dos', 'por', 'que', 'qual', 'quais', 'mais', 'menos', 'onde', 'entre', 'esse', 'essa', 'esta', 'sobre', 'aqui', 'meu', 'meus', 'seus', 'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'nao', 'sao', 'foi', 'ser', 'tem', 'quando', 'isso', 'isto', 'mercado', 'empresas', 'empresa', 'sofreram', 'sofrem', 'ajuda', 'explica', 'livro', 'livros', 'trecho']);

  /* Páginas: offsets de início de cada página no texto normalizado (gravados na importação do PDF).
   * Capítulo: títulos "Capítulo X", "Chapter X" ou "Parte X" achados no próprio texto (marcados como detectados).
   * Sem dado, fica "não disponível": nunca inventamos página. */
  const RE_CAP = /(?:^|\n)[ \t]*((?:cap[ií]tulo|chapter|parte|part)[ \t]+(?:[0-9]{1,3}|[ivxlc]{1,7}|um|dois|tres|três|quatro|cinco|seis|sete|oito|nove|dez|one|two|three|four|five|six|seven|eight|nine|ten)\b[^\n]{0,70})/gi;
  function capitulos(textoNorm) {
    const out = []; let m;
    const re = new RegExp(RE_CAP.source, 'gi');
    while ((m = re.exec(textoNorm))) out.push({ at: m.index, titulo: m[1].replace(/\s+/g, ' ').trim().slice(0, 80) });
    return out;
  }
  function paginaEm(paginas, at) {
    if (!Array.isArray(paginas) || !paginas.length || at < 0) return null;
    let lo = 0, hi = paginas.length - 1, r = 0;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (paginas[mid] <= at) { r = mid; lo = mid + 1; } else hi = mid - 1; }
    return r + 1;
  }
  const normalWs = (t) => String(t || '').replace(/\r/g, '').replace(/[^\S\n]+/g, ' ');

  /* v1452 — Recupera o número da página de um PDF importado antes da v1450, sem reimportar a obra.
   * O usuário escolhe de novo o mesmo PDF; o app extrai o texto no aparelho e só grava as páginas se o texto
   * conferir com o que já está salvo. Se não conferir, devolve ok:false e nenhuma página é inventada.
   * textoSalvo = obra.texto; partes = texto de cada página do PDF escolhido, na ordem. */
  function recuperarPaginas(textoSalvo, partes) {
    const full = normalWs(textoSalvo);
    const ps = Array.isArray(partes) ? partes.map((p) => normalWs(p)) : [];
    if (!full || !ps.length) return { ok: false, motivo: 'Sem texto para conferir.' };
    const ini = []; let pos = 0;
    for (const p of ps) { ini.push(pos); pos += p.length + 2; }
    if (normalWs(ps.join('\n\n')) === full) return { ok: true, modo: 'exato', paginas: ini, total: ps.length };
    /* Texto quase igual (outra versão do leitor de PDF): ancora o começo de cada página no texto salvo, em ordem. */
    const out = []; let cursor = 0, comTexto = 0, achadas = 0;
    for (const p of ps) {
      const t = p.trim();
      if (t.length < 24) { out.push(cursor); continue; }
      comTexto++;
      const sonda = t.slice(0, 60);
      const at = full.indexOf(sonda, cursor);
      if (at < 0) return { ok: false, motivo: 'O PDF escolhido não confere com o texto salvo desta obra (página ' + (out.length + 1) + ').', total: ps.length };
      achadas++; out.push(at); cursor = at + 1;
    }
    if (!comTexto) return { ok: false, motivo: 'O PDF não tem texto legível (pode ser digitalizado como imagem).', total: ps.length };
    return { ok: true, modo: 'ancora', paginas: out, total: ps.length, conferidas: achadas };
  }

  /* obra = {id, titulo, autor, texto?, paginas?, trechosLocais?}; partes = [{texto, indice}] (os mesmos trechos da busca antiga). */
  function indexarObra(obra, partes) {
    const full = obra?.texto ? normalWs(obra.texto) : '';
    const caps = full ? capitulos(full) : [];
    const docs = []; let cursor = 0;
    const df = new Map();
    for (const p of partes || []) {
      const texto = String(p.texto || '');
      if (texto.length < 50) continue;
      let at = -1;
      if (full) {
        const sonda = texto.length > 260 ? texto.slice(170, 230) : texto.slice(0, 60);
        at = full.indexOf(sonda, Math.max(0, cursor - 2000));
        if (at < 0) at = full.indexOf(sonda);
        if (at >= 0) { cursor = at; if (texto.length > 260) at = Math.max(0, at - 170); }
      }
      const cap = at >= 0 ? caps.filter((c) => c.at <= at).pop() : null;
      const ws = palavras(texto).filter((x) => !PARADAS.has(x));
      const tf = new Map(); for (const x of ws) tf.set(x, (tf.get(x) || 0) + 1);
      for (const x of tf.keys()) df.set(x, (df.get(x) || 0) + 1);
      docs.push({ indice: p.indice, texto, len: ws.length || 1, tf, conceitos: conceitosDoTexto(texto),
        pagina: at >= 0 ? paginaEm(obra.paginas, at) : null, capitulo: cap ? cap.titulo : null });
    }
    const media = docs.reduce((a, d) => a + d.len, 0) / Math.max(1, docs.length);
    return { obra_id: obra?.id, titulo: obra?.titulo || 'Livro', autor: obra?.autor || '', docs, df, n: docs.length, media, temPaginas: Array.isArray(obra?.paginas) && obra.paginas.length > 0 };
  }

  /* Trecho curto em volta do primeiro termo encontrado (o leitor vê a frase certa, não o começo do bloco). */
  function recorte(texto, alvos, max = 420) {
    const n = norm(texto);
    let at = -1;
    for (const a of alvos) { const i = n.indexOf(a); if (i >= 0 && (at < 0 || i < at)) at = i; }
    const ini = at < 0 ? 0 : Math.max(0, at - 140);
    const s = texto.replace(/\s+/g, ' ').slice(ini, ini + max).trim();
    return (ini > 0 ? '…' : '') + s + (ini + max < texto.length ? '…' : '');
  }

  /* Busca híbrida em vários índices. Devolve trechos com obra, autor, capítulo, página, conceitos e o motivo. */
  function buscar(indices, pergunta, { limite = 6, porObra = 2, minimo = 0.12, conceitosExtra = [] } = {}) {
    const qws = [...new Set(palavras(pergunta).filter((x) => !PARADAS.has(x)))].slice(0, 24);
    const qc = conceitosDaPergunta(pergunta);
    for (const id of conceitosExtra) if (POR_ID[id] && !(qc.pesos[id] >= 1)) { qc.pesos[id] = Math.max(qc.pesos[id] || 0, 0.8); qc.motivos[id] = qc.motivos[id] || { de: null, porque: 'tema do acontecimento' }; }
    const totalPeso = Object.values(qc.pesos).reduce((a, b) => a + b, 0);
    if (!qws.length && !totalPeso) return [];
    const res = [];
    for (const ix of indices || []) {
      const N = Math.max(1, ix.n);
      for (const d of ix.docs) {
        /* Léxico (BM25 simplificado, k1=1,2 b=0,75), normalizado pelo máximo possível da pergunta. */
        let lex = 0, maxLex = 0; const comuns = [];
        for (const w of qws) {
          const idf = Math.log(1 + (N - (ix.df.get(w) || 0) + 0.5) / ((ix.df.get(w) || 0) + 0.5));
          maxLex += idf * 2.2 / (1 + 1.2);
          let f = d.tf.get(w) || 0;
          if (!f) for (const [k, v] of d.tf) if (k.length > 4 && w.length > 4 && (k.startsWith(w.slice(0, 5)))) { f = v; break; }
          if (f) { lex += idf * (f * 2.2) / (f + 1.2 * (0.25 + 0.75 * d.len / ix.media)); comuns.push(w); }
        }
        const sLex = maxLex ? Math.min(1, lex / maxLex) : 0;
        /* Conceitual: quanto do "peso" da pergunta o trecho cobre (2 ocorrências = cobertura cheia). */
        let con = 0; const hits = [];
        for (const [id, p] of Object.entries(qc.pesos)) { const k = d.conceitos[id]; if (k) { con += p * Math.min(1, k / 2); hits.push(id); } }
        const sCon = totalPeso ? Math.min(1, con / Math.min(totalPeso, 2.5)) : 0;
        const score = 0.45 * sLex + 0.55 * sCon;
        if (score < minimo || (!comuns.length && !hits.some((id) => qc.pesos[id] >= 0.8) && hits.length < 2)) continue;
        res.push({ ix, d, score, sLex, sCon, comuns, hits });
      }
    }
    res.sort((a, b) => b.score - a.score);
    const out = [], cont = new Map();
    for (const r of res) {
      const k = r.ix.obra_id || r.ix.titulo;
      if ((cont.get(k) || 0) >= porObra) continue;
      cont.set(k, (cont.get(k) || 0) + 1);
      const diretos = r.hits.filter((id) => qc.pesos[id] >= 1), rel = r.hits.filter((id) => qc.pesos[id] < 1);
      const porque = [];
      if (diretos.length) porque.push('Trata de ' + diretos.map((id) => POR_ID[id].nome).join(', ') + ', o tema da pergunta.');
      for (const id of rel.slice(0, 2)) { const mv = qc.motivos[id]; porque.push(`Fala de ${POR_ID[id].nome}${mv?.de ? `, ligado a ${POR_ID[mv.de].nome}: ${mv.porque}` : mv?.porque ? ` (${mv.porque})` : ''}.`); }
      if (r.comuns.length) porque.push('Palavras em comum: ' + r.comuns.slice(0, 4).join(', ') + '.');
      const alvos = [...r.comuns, ...r.hits.flatMap((id) => POR_ID[id].termos)].map(norm);
      out.push({
        obra: r.ix.titulo, obra_id: r.ix.obra_id, autor: r.ix.autor || null,
        capitulo: r.d.capitulo, pagina: r.d.pagina,
        referencia: [r.ix.titulo, r.ix.autor || null, r.d.capitulo ? r.d.capitulo + ' (detectado no texto)' : null, r.d.pagina ? 'p. ' + r.d.pagina : 'página não disponível'].filter(Boolean).join(' · '),
        trecho: recorte(r.d.texto, alvos), indice: r.d.indice,
        conceitos: r.hits.map((id) => POR_ID[id].nome), conceitosIds: r.hits,
        semPalavraIgual: !r.comuns.length,
        relevancia: Math.round(r.score * 100), lexical: Math.round(r.sLex * 100), conceitual: Math.round(r.sCon * 100),
        porque: porque.join(' '), camada: 'principio_teorico',
        aviso: 'Princípio teórico do livro. O livro não previu nenhum acontecimento; a ligação é uma interpretação do app.',
      });
      if (out.length >= limite) break;
    }
    return out;
  }

  const CAMADAS = Object.freeze({
    principio_teorico: 'Princípio teórico (livro)',
    evidencia_historica: 'Evidência histórica (fato datado e preço medido)',
    aplicacao_atual: 'Aplicação ao cenário de hoje',
    interpretacao: 'Interpretação do app',
  });

  return Object.freeze({ VERSAO, GRUPOS, CONCEITOS, RELACOES, CAMADAS, conceitosDoTexto, conceitosDaPergunta, expandir, conceitosDoEvento, indexarObra, buscar, paginaEm, capitulos, recuperarPaginas, recorte, nome: (id) => POR_ID[id]?.nome || id });
});
