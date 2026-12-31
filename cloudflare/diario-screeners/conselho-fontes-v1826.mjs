/* v1826 — Conselho da Áurea com os livros e com a opinião real do mercado.
 * Pedido do dono (31/12/2026): "treinar ela com opiniões reais de economistas e analistas" e "coloca o conselho pra usar os livros".
 * Não é treino de modelo: a cada pergunta o app junta e manda junto
 *  - biblioteca: trechos dos cursos que o app escreveu a partir dos livros do dono (cursos/<id>, com as obras de cada capítulo)
 *    e, se ele deixar, trechos dos livros da Biblioteca do aparelho. Cada conselheiro recebe os da sua escola.
 *  - opinioes: por empresa, o consenso das corretoras (TradingView: preço-alvo, recomendação), o último resultado publicado
 *    na CVM, fatos relevantes de 7 dias e manchetes que citam analistas, cada um com fonte e data; e o Focus do Banco Central.
 * O código calcula (distância até o preço-alvo, quem tem fonte); a IA só interpreta. Livro citado que não foi enviado sai.
 * Tudo aqui é puro (sem rede): o aparelho já baixou os dados. */

const txt = (v, max = 600) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');
const num = (v) => (v === null || v === undefined || v === '' || typeof v === 'boolean' || !Number.isFinite(Number(v)) ? null : Number(v));
const obj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const sem = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const data = (v) => (/^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : null);
const https = (u) => (typeof u === 'string' && /^https:\/\/[^\s"'<>]{4,600}$/i.test(u) ? u : null);
const TICKER = /^[A-Z][A-Z0-9]{2,5}(\d{1,2})?$/;

export const IDS_BIBLIOTECA_V1826 = Object.freeze(['graham', 'munger', 'helmer', 'markowitz', 'schwartz', 'dalio', 'livermore', 'dow']);
const REC = Object.freeze({ strong_buy: 'compra forte', buy: 'compra', hold: 'neutra', sell: 'venda', strong_sell: 'venda forte' });

/** Biblioteca vinda do aparelho: { graham:[{fonte:'curso'|'livro', obra, capitulo, obras:[...], texto}] }. Até 4 por conselheiro. */
export function normalizarBibliotecaV1826(raw) {
  if (!obj(raw)) return {};
  const out = {};
  for (const id of IDS_BIBLIOTECA_V1826) {
    const l = Array.isArray(raw[id]) ? raw[id] : [];
    const itens = l.slice(0, 4).flatMap((t) => {
      const texto = txt(t?.texto, 700), obra = txt(t?.obra, 140);
      if (texto.length < 60 || !obra) return [];
      const fonte = t?.fonte === 'livro' ? 'livro' : 'curso';
      return [{ fonte, obra, capitulo: txt(t?.capitulo, 140), obras: (Array.isArray(t?.obras) ? t.obras : []).slice(0, 4).map((x) => txt(x, 160)).filter(Boolean), texto }];
    });
    if (itens.length) out[id] = itens;
  }
  return out;
}

/** Nomes de obra aceitos para citação: o curso, o livro da Biblioteca e as obras listadas no capítulo. */
function obrasAceitas(bib, id) {
  const l = id && bib[id] ? bib[id] : Object.values(bib).flat();
  const s = new Set();
  for (const t of l) { s.add(sem(t.obra)); for (const o of t.obras || []) s.add(sem(o)); }
  return [...s].filter((x) => x.length >= 4);
}
const casa = (citada, aceitas) => {
  const c = sem(citada).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (c.length < 4) return false;
  return aceitas.some((a) => { const b = a.replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(); return b.includes(c) || c.includes(b.slice(0, Math.min(b.length, 40))); });
};

/** Livros que o conselheiro citou: só ficam os que vieram na biblioteca dele (ou de outro conselheiro desta rodada). */
export function normalizarLivrosCitadosV1826(lista, bib, id) {
  if (!Array.isArray(lista) || !bib || !Object.keys(bib).length) return [];
  const proprias = obrasAceitas(bib, id), todas = obrasAceitas(bib, null), vistos = new Set();
  return lista.slice(0, 4).flatMap((x) => {
    const obra = txt(typeof x === 'string' ? x : x?.obra, 160);
    if (!obra || vistos.has(sem(obra)) || !(casa(obra, proprias) || casa(obra, todas))) return [];
    vistos.add(sem(obra));
    return [{ obra, capitulo: txt(x?.capitulo, 140), ideia: txt(x?.ideia, 260) }];
  });
}

export const POSTURAS_V1826 = Object.freeze({ favoravel: 'favorável à tese', neutra: 'neutra', desfavoravel: 'contrária à tese' });
export const normalizarPosturaV1826 = (v) => { const s = sem(v).replace(/[^a-z]/g, ''); return s.startsWith('favor') ? 'favoravel' : s.startsWith('desfav') || s.startsWith('contra') ? 'desfavoravel' : s.startsWith('neutr') ? 'neutra' : null; };

/** Opiniões e expectativas do mercado, por empresa, com fonte e data. A distância até o alvo é refeita aqui. */
export function normalizarOpinioesV1826(raw) {
  const r = obj(raw) ? raw : {};
  const empresas = (Array.isArray(r.empresas) ? r.empresas : []).slice(0, 6).flatMap((e) => {
    const ticker = txt(e?.ticker, 12).toUpperCase();
    if (!TICKER.test(ticker)) return [];
    const preco = num(e?.preco), c = obj(e?.consenso) ? e.consenso : null;
    let consenso = null;
    if (c) {
      const alvo = num(c.alvo_medio), mn = num(c.alvo_min), mx = num(c.alvo_max);
      const okAlvo = alvo != null && alvo > 0 && (mn == null || mn <= alvo) && (mx == null || mx >= alvo);
      const rec = Object.hasOwn(REC, c.recomendacao) ? c.recomendacao : null;
      if (okAlvo || rec) consenso = {
        alvo_medio: okAlvo ? alvo : null, alvo_min: okAlvo ? mn : null, alvo_max: okAlvo ? mx : null,
        recomendacao: rec, recomendacao_texto: rec ? REC[rec] : null, nota: num(c.nota), n_analistas: num(c.n_analistas),
        revisao_30d_pct: num(c.revisao_30d_pct), cresc_lucro_pct: num(c.cresc_lucro_pct), surpresa_lucro_pct: num(c.surpresa_lucro_pct),
        proximo_balanco: data(c.proximo_balanco), fonte: txt(c.fonte, 80) || 'TradingView (consenso das corretoras)', data: data(c.data),
        distancia_alvo_pct: okAlvo && preco > 0 ? Math.round((alvo / preco - 1) * 1000) / 10 : null,
      };
    }
    const doc = (d) => { const t = txt(d?.titulo, 200), dt = data(d?.data); return t && dt ? [{ titulo: t, data: dt, link: https(d?.link), fonte: txt(d?.fonte, 60) || 'CVM' }] : []; };
    const resultado = (Array.isArray(e?.resultados) ? e.resultados : []).slice(0, 3).flatMap(doc);
    const fatos = (Array.isArray(e?.fatos) ? e.fatos : []).slice(0, 5).flatMap(doc);
    const publicadas = (Array.isArray(e?.publicadas) ? e.publicadas : []).slice(0, 5).flatMap((p) => {
      const t = txt(p?.titulo, 220), u = https(p?.url);
      return t && u ? [{ titulo: t, fonte: txt(p?.fonte, 80) || 'internet', data: data(p?.data), url: u }] : [];
    });
    if (!consenso && !resultado.length && !fatos.length && !publicadas.length) return [{ ticker, preco, consenso: null, resultado: [], fatos: [], publicadas: [], lacuna: 'Sem consenso de corretoras nem publicação recente encontrada para ' + ticker + '.' }];
    return [{ ticker, preco, consenso, resultado, fatos, publicadas }];
  });
  const f = obj(r.focus) ? r.focus : {};
  const item = (x) => (obj(x) && num(x.valor) != null ? { valor: num(x.valor), data: data(x.data), fonte: txt(x.fonte, 80) || 'Banco Central · Focus' } : null);
  const focus = { ipca_12m: item(f.ipca_12m), selic: item(f.selic), ipca_12m_realizado: item(f.ipca_12m_realizado) };
  return { empresas, focus: Object.values(focus).some(Boolean) ? focus : null, consultado_em: txt(r.consultado_em, 40) || null };
}

/** Resumo feito por código, para a tela mostrar mesmo quando a IA não responde (sem adjetivo, só número com fonte). */
export function resumoFontesV1826(bib, op) {
  const livros = {};
  for (const [id, l] of Object.entries(bib || {})) livros[id] = [...new Set(l.map((t) => t.obra + (t.capitulo ? ' · ' + t.capitulo : '')))].slice(0, 4);
  const consenso = (op?.empresas || []).map((e) => ({
    ticker: e.ticker, preco_app: e.preco ?? null,
    alvo_medio: e.consenso?.alvo_medio ?? null, alvo_min: e.consenso?.alvo_min ?? null, alvo_max: e.consenso?.alvo_max ?? null,
    distancia_alvo_pct: e.consenso?.distancia_alvo_pct ?? null, recomendacao: e.consenso?.recomendacao_texto ?? null,
    n_analistas: e.consenso?.n_analistas ?? null, fonte: e.consenso?.fonte || null, data: e.consenso?.data || null,
    ultimo_resultado: e.resultado?.[0] || null, fatos: (e.fatos || []).slice(0, 3), publicadas: (e.publicadas || []).slice(0, 4),
    lacuna: e.lacuna || (!e.consenso ? 'Nenhuma corretora com preço-alvo publicado no TradingView para ' + e.ticker + '.' : null),
  }));
  return { livros, consenso, focus: op?.focus || null, consultado_em: op?.consultado_em || null };
}

export const PROTOCOLO_FONTES_V1826 = 'PROTOCOLO DE FONTES DO CONSELHO (v1826): '
  + '1) LIVROS: em "biblioteca_conselho" cada especialista recebe trechos da sua escola (cursos escritos a partir dos livros do dono, com a obra e o capítulo, e trechos dos livros da Biblioteca do dono). '
  + 'Fundamente a leitura no método do livro: aplique o conceito aos números desta empresa e diga em "livros_citados" qual obra e capítulo usou e a ideia aplicada. '
  + 'Cite SOMENTE obras que vieram na biblioteca; não copie frases do trecho; livro não é dado atual (nunca tire preço, lucro ou notícia de livro). Se duas escolas discordam, mostre a divergência em vez de misturar os métodos. '
  + '2) OPINIÕES REAIS: em "opinioes_mercado" estão o consenso das corretoras (preço-alvo médio, mínimo, máximo, recomendação, revisão em 30 dias), o último resultado publicado na CVM, fatos relevantes e manchetes que citam analistas, todos com fonte e data, e o Focus do Banco Central. '
  + 'Trate consenso, preço-alvo, recomendação e manchete como OPINIÃO ou EXPECTATIVA de terceiros (diga quem e quando), nunca como fato. Fato é só o número do app (ficha, CVM, SEC). '
  + 'Compare sempre: o que o número do app mostra × o que os analistas esperam; onde concordam, onde divergem e o que explicaria a diferença. Preencha "fato_vs_opiniao" com isso. '
  + 'A distância até o preço-alvo já vem calculada (distancia_alvo_pct): use esse número, não refaça. Sem consenso para uma empresa, diga que não há opinião publicada encontrada; não invente analista, casa, alvo ou data. '
  + 'A surpresa do resultado só pode ser medida com consenso; sem ele, declare a lacuna. '
  + '3) POSTURA: em cada parecer informe "postura" (favoravel|neutra|desfavoravel) sobre a tese e "ativos" (tickers aos quais a leitura se aplica). Postura não é ordem de compra ou venda; ela será conferida depois contra o preço (placar do Conselho).';

/* Exemplos de formato e profundidade. Os números entre colchetes são marcadores: use os do payload, nunca os do exemplo. */
export const EXEMPLOS_CONSELHO_V1826 = 'EXEMPLOS DE PARECER BEM FEITO (formato e profundidade; não copie os textos nem use os marcadores como dado): '
  + 'EXEMPLO 1 (Graham, software): {"id":"graham","foco":"Retorno sobre o capital e preço pago","postura":"neutra","ativos":["XXXX3"],'
  + '"leitura":"O ROIC de [ROIC da ficha]% (ficha do app, 12 meses até [data]) supera o custo de capital que a ficha usa, e a margem de FCF de [margem]% mostra que o lucro vira caixa. '
  + 'Pelo critério de margem de segurança, o preço de [preço] está [x]% abaixo do preço justo do app, mas esse preço justo depende de crescimento de [y]% ao ano; com metade desse crescimento a margem some. '
  + 'As corretoras (TradingView, [data]) têm alvo médio [alvo] e recomendação [rec]: elas esperam mais crescimento que o histórico de 3 anos da CVM mostra. Essa diferença é a premissa a vigiar.",'
  + '"evidencias_citadas":["ROIC [x]% · ficha do app · 12m até [data]","Alvo médio R$ [alvo] · TradingView · [data] (opinião)"],'
  + '"livros_citados":[{"obra":"Damodaran, Valuation","capitulo":"Capítulo 3","ideia":"crescimento só cria valor quando o retorno do capital passa do custo"}],"lacunas":["consenso de lucro por ação de 2027"]} '
  + 'EXEMPLO 2 (Munger, mesma empresa): {"id":"munger","foco":"O que derruba a tese","postura":"desfavoravel","ativos":["XXXX3"],'
  + '"leitura":"Invertendo: a tese cai se o crescimento vier de aquisições pagas com ações. O número de ações subiu [z]% em [período] (CVM), e o lucro por ação cresceu menos que o lucro. '
  + 'O consenso das corretoras ([n] casas, [data]) não desconta essa diluição. Fato relevante de [data] (CVM) anuncia nova compra: o risco é atual, não hipotético.",'
  + '"livros_citados":[{"obra":"Gestão de risco (curso do app)","capitulo":"Capítulo 2","ideia":"procure primeiro o que faz perder dinheiro"}],"lacunas":[]} '
  + 'EXEMPLO 3 (fato_vs_opiniao): {"ticker":"XXXX3","fato_app":"P/L [x] e lucro de 12 meses [+y]% (CVM)","opiniao_mercado":"alvo médio [alvo] ([d]% acima do preço), recomendação [rec], TradingView [data]",'
  + '"leitura":"Os analistas projetam crescimento acima do que o lucro de 3 anos mostra; a diferença só se fecha se a margem subir.","natureza":"opiniao"}.';

/** fato_vs_opiniao da IA: só empresas que vieram nas opiniões; natureza fixa. */
export function normalizarFatoOpiniaoV1826(lista, op) {
  const tks = new Set((op?.empresas || []).map((e) => e.ticker));
  if (!Array.isArray(lista) || !tks.size) return [];
  return lista.slice(0, 6).flatMap((x) => {
    const ticker = txt(x?.ticker, 12).toUpperCase(), leitura = txt(x?.leitura, 500);
    if (!tks.has(ticker) || leitura.length < 15) return [];
    return [{ ticker, fato_app: txt(x?.fato_app, 300), opiniao_mercado: txt(x?.opiniao_mercado, 300), leitura }];
  });
}
