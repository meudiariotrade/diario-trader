/* v1826 — Fontes do Conselho da Áurea, juntadas no aparelho antes de cada rodada (DiarioConselhoFontes).
 * Pedido do dono (31/12/2026): Conselho com "opiniões reais de economistas e analistas" e "coloca o conselho pra usar os livros".
 * 1) Livros: cada conselheiro lê os capítulos da sua escola nos cursos do app (escritos a partir dos livros do dono; cada capítulo
 *    lista as obras usadas) e, com a chave "Usar meus livros" ligada (padrão), os trechos da Biblioteca do aparelho
 *    (DiarioCerebroIA.contextoConselho). A busca é toda no aparelho; só os trechos escolhidos vão junto da pergunta.
 * 2) Opiniões: por empresa, consenso das corretoras (consenso-btc.json: TradingView), último resultado publicado na CVM
 *    (cvm-releases.json), fatos relevantes de 7 dias (/v1/cvm-docs, um pedido) e manchetes que citam analistas
 *    (DiarioInteligenciaGlobal.contextoWebParaAgente, a mesma pesquisa da Áurea); Focus e Selic de DiarioDados.macro.
 * Arquivos públicos são lidos uma vez a cada 30 min (memória). Sem Supabase, sem KV, sem timer. Código calcula; a IA só interpreta. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.DiarioConselhoFontes = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1826, MEMO = 30 * 60e3, PREF = 'diario-conselho-livros-v1826';
  const RAW = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/';
  const PUB = 'https://diario-trader.lucianosilva43567.workers.dev';
  const sem = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const num = (v) => (v === null || v === undefined || v === '' || typeof v === 'boolean' || !Number.isFinite(Number(v)) ? null : Number(v));
  const limpaMd = (s) => String(s || '').replace(/\*\*|__|`/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\s+/g, ' ').trim();

  /* Escola de cada conselheiro: cursos do app e palavras do método (as mesmas lentes da Biblioteca, v1010). */
  const ESCOLA = Object.freeze({
    graham: { cursos: ['fundamentos', 'investimentos', 'evidencia'], termos: 'valuation margem segurança preço justo lucro caixa dívida roic roe múltiplo balanço desconto' },
    munger: { cursos: ['risco', 'crises', 'evidencia', 'investimentos'], termos: 'inversão risco viés erro perda armadilha diluição concorrência premissa frágil fracasso' },
    helmer: { cursos: ['fundamentos', 'investimentos', 'mercado'], termos: 'vantagem competitiva barreira escala rede marca custo troca concorrência margem retorno capital estratégia' },
    markowitz: { cursos: ['risco', 'quant', 'investimentos'], termos: 'carteira diversificação correlação alocação risco volatilidade peso rebalanceamento' },
    schwartz: { cursos: ['economia', 'mercado', 'investimentos'], termos: 'juros inflação selic copom política monetária câmbio expectativa focus crescimento' },
    dalio: { cursos: ['economia', 'crises'], termos: 'ciclo dívida crédito fiscal juros moeda crise desalavancagem geopolítica' },
    livermore: { cursos: ['tecnica', 'price_action', 'wyckoff', 'vpa', 'setups'], termos: 'tendência pivô topo fundo rompimento volume suporte resistência stop' },
    dow: { cursos: ['mercado', 'economia', 'tecnica'], termos: 'conceito mercado tendência teoria explicação' },
  });
  const NOMES = Object.freeze({ tecnica: 'Análise técnica', fundamentos: 'Fundamentalista e Valuation', price_action: 'Price Action', wyckoff: 'Wyckoff e fluxo institucional', risco: 'Gestão de risco e psicologia', quant: 'Análise quantitativa', investimentos: 'Investimentos e intermercados', mercado: 'Mercado e futuros', vpa: 'Volume e preço (VPA)', crises: 'Bolhas, pânicos e crises', setups: 'Zonas, setups e rotina', evidencia: 'Indicadores e evidência', economia: 'Economia' });
  const NAO_LIVRO = /^(cvm|b3|banco central|bcb|ibge|tesouro|lei\b|lei complementar|cpc|sec\b|fred|federal reserve|para ler mais:\s*(cvm|b3)|weg\.|gerdau\.|petrobras\.|release|transcri)/i;
  const PARAR = new Set('a o os as de da do das dos e em no na nos nas um uma por para com que se sua seu ao à é são ou mais menos como quando qual quais isso essa esse este esta também já não sim foi ser ter tem há'.split(' '));
  const palavras = (s) => sem(s).replace(/[^a-z0-9%]+/g, ' ').split(' ').filter((p) => p.length > 2 && !PARAR.has(p));

  /* ---------- preferência: usar os livros (padrão ligado) ---------- */
  const ls = () => { try { return w.localStorage || null; } catch { return null; } };
  function usarLivros() { const s = ls(); return !s || s.getItem(PREF) !== '0'; }
  function setUsarLivros(v) { const s = ls(); try { s?.setItem(PREF, v ? '1' : '0'); } catch {} return usarLivros(); }

  /* ---------- cursos: índice por seção, montado uma vez ---------- */
  const cursos = new Map();
  async function curso(id, fetcher) {
    const c = cursos.get(id);
    if (c && (c.ok || Date.now() - c.em < 5 * 60e3)) return c.p;
    const p = (async () => {
      const r = await fetcher('./src/studies/cursos/' + id + '.json', { credentials: 'omit' });
      if (!r.ok) throw Error('HTTP ' + r.status);
      return indexarCurso(id, await r.json());
    })();
    cursos.set(id, { p, em: Date.now(), ok: false });
    p.then(() => { const x = cursos.get(id); if (x) x.ok = true; }, () => {});
    return p;
  }
  /** Seções de um curso (o JSON de src/studies/cursos): texto, capítulo e obras do capítulo. Puro. */
  function indexarCurso(id, j) {
    const nome = String(j?.titulo || j?.nome || NOMES[id] || '').trim();
    const secoes = [];
    for (const cap of Array.isArray(j?.capitulos) ? j.capitulos : []) {
      const lista = Array.isArray(cap?.secoes) ? cap.secoes : [];
      const fontes = lista.find((s) => /^fontes$/i.test(String(s?.t || '').trim()));
      const obras = (fontes?.b || []).flatMap((b) => Array.isArray(b?.ul) ? b.ul : []).map((x) => limpaMd(x).replace(/^para ler mais:\s*/i, ''))
        .filter((x) => x.length > 8 && !NAO_LIVRO.test(x)).map((x) => x.slice(0, 160)).slice(0, 4);
      for (const s of lista) {
        const t = String(s?.t || '').trim();
        if (!t || /^(fontes|resumo|exerc|prova|para praticar)/i.test(t)) continue;
        const texto = (s.b || []).flatMap((b) => (b?.p ? [b.p] : Array.isArray(b?.ul) ? b.ul : [])).map(limpaMd).join(' ').trim();
        if (texto.length < 120) continue;
        secoes.push({ curso: id, cap: String(cap.titulo || '').trim(), n: cap.n ?? null, secao: t.replace(/^\d+\.\s*/, ''), obras, texto, pal: new Set(palavras(t + ' ' + texto)) });
      }
    }
    return { id, nome, secoes };
  }
  /** Melhores seções para a consulta (termos da escola + pergunta + setor). Puro. */
  function escolher(indices, consulta, termos, limite = 2) {
    const q = [...new Set(palavras(consulta))], esc = [...new Set(palavras(termos))];
    const todas = indices.flatMap((ix) => ix.secoes.map((s) => ({ s, nome: ix.nome })));
    const df = new Map();
    for (const { s } of todas) for (const p of s.pal) df.set(p, (df.get(p) || 0) + 1);
    const idf = (p) => Math.log(1 + todas.length / (1 + (df.get(p) || 0)));
    const pont = todas.map(({ s, nome }) => {
      let v = 0;
      for (const p of q) if (s.pal.has(p)) v += 1.6 * idf(p);
      for (const p of esc) if (s.pal.has(p)) v += idf(p);
      return { s, nome, v: v / Math.sqrt(3 + s.pal.size / 40) };
    }).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
    const out = [], caps = new Set();
    for (const x of pont) { const k = x.s.curso + '|' + x.s.cap; if (caps.has(k)) continue; caps.add(k); out.push(x); if (out.length >= limite) break; }
    return out.map(({ s, nome }) => ({
      fonte: 'curso', obra: (nome ? 'Curso ' + nome : 'Curso do app') + ' (escrito a partir dos seus livros)', capitulo: (s.n != null ? 'Cap. ' + s.n + ' · ' : '') + s.cap + ' · ' + s.secao,
      obras: s.obras, texto: s.texto.slice(0, 640),
    }));
  }

  /** Trechos por conselheiro: { graham:[...], munger:[...] }. Cursos sempre; livros do aparelho só com a chave ligada. */
  async function biblioteca(ids, pergunta, opts = {}) {
    const fetcher = opts.fetch || w.fetch?.bind(w);
    const consulta = String(pergunta || '').slice(0, 400) + ' ' + (opts.setor || '');
    const out = {}, usados = [];
    if (!fetcher) return { biblioteca: out, usados };
    const lista = [...new Set((ids || []).filter((id) => ESCOLA[id]))].slice(0, 8);
    const precisa = [...new Set(lista.flatMap((id) => ESCOLA[id].cursos))];
    const carregados = new Map();
    await Promise.all(precisa.map((c) => curso(c, fetcher).then((ix) => carregados.set(c, ix), () => {})));
    const livrosLigados = opts.livros ?? usarLivros();
    await Promise.all(lista.map(async (id) => {
      const ix = ESCOLA[id].cursos.map((c) => carregados.get(c)).filter(Boolean);
      const t = ix.length ? escolher(ix, consulta, ESCOLA[id].termos, 2) : [];
      if (livrosLigados && w.DiarioCerebroIA?.contextoConselho) {
        try {
          const prop = await w.DiarioCerebroIA.contextoConselho(id, consulta, true, opts.signal);
          for (const x of (prop || []).slice(0, 2)) if (x?.obra && String(x.trecho || '').length >= 60) t.push({ fonte: 'livro', obra: String(x.obra).slice(0, 140), capitulo: '', obras: [], texto: String(x.trecho).slice(0, 640) });
        } catch {}
      }
      if (t.length) { out[id] = t.slice(0, 4); usados.push(...t.map((x) => x.obra)); }
    }));
    return { biblioteca: out, usados: [...new Set(usados)] };
  }

  /* ---------- opiniões e expectativas do mercado ---------- */
  const memo = new Map();
  function publico(arq, fetcher) {
    const m = memo.get(arq);
    if (m && Date.now() - m.em < MEMO) return m.p;
    const p = fetcher(RAW + arq, { credentials: 'omit' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    memo.set(arq, { p, em: Date.now() });
    return p;
  }
  /** Linha do consenso-btc.json → formato do Conselho. Puro. */
  function consensoDe(c, data) {
    if (!c) return null;
    return { alvo_medio: num(c.alvoMedio), alvo_min: num(c.alvoMin), alvo_max: num(c.alvoMax), recomendacao: c.recChave || null, nota: num(c.recNota),
      n_analistas: num(c.nAnalistas), revisao_30d_pct: num(c.rev30dPct), cresc_lucro_pct: num(c.crescLucroPct), surpresa_lucro_pct: num(c.epsSurpresaPct),
      proximo_balanco: c.proxBalanco || null, fonte: 'TradingView (consenso das corretoras)', data: String(data || '').slice(0, 10) || null };
  }
  /** Distância até o preço-alvo médio, em %. Puro. */
  const distancia = (preco, alvo) => (num(preco) > 0 && num(alvo) > 0 ? Math.round((alvo / preco - 1) * 1000) / 10 : null);
  const raiz = (tk) => (String(tk || '').toUpperCase().match(/^([A-Z][A-Z0-9]{3})\d{1,2}$/) || [])[1] || '';

  async function cvmDocs(tks, fetcher, signal) {
    const rz = [...new Set(tks.map(raiz).filter(Boolean))].sort();
    if (!rz.length) return [];
    try {
      const r = await fetcher(PUB + '/v1/cvm-docs?r=' + encodeURIComponent(rz.join(',')), { credentials: 'omit', signal });
      const j = r.ok ? await r.json() : null;
      return Array.isArray(j?.itens) ? j.itens : [];
    } catch { return []; }
  }
  const casaRaiz = (it, tk) => { const r = raiz(tk); return !!r && String(it?.raiz || '').toUpperCase() === r; };

  async function publicadas(tk, empresa, signal) {
    const G = w.DiarioInteligenciaGlobal;
    if (!G?.contextoWebParaAgente) return [];
    try {
      const r = await G.contextoWebParaAgente('graham', ((empresa || '') + ' ' + tk + ' analistas recomendação preço-alvo corretora').trim(), { ativo: tk, timeoutMs: 9000, maxItens: 5, signal });
      return (r?.fontes || []).filter((f) => f?.url && f?.titulo).map((f) => ({ titulo: f.titulo, fonte: f.fonte, data: f.data, url: f.url }));
    } catch { return []; }
  }

  /** empresas: [{ticker, preco, empresa}]. Devolve { empresas:[...], focus, consultado_em }. Nunca lança. */
  async function opinioes(empresas, opts = {}) {
    const fetcher = opts.fetch || w.fetch?.bind(w);
    const lista = (empresas || []).filter((e) => /^[A-Z][A-Z0-9]{3}\d{1,2}$/.test(String(e?.ticker || ''))).slice(0, 5);
    const out = { empresas: [], focus: null, consultado_em: new Date().toISOString() };
    if (!fetcher) return out;
    const [cons, rel, docs, pubs] = await Promise.all([
      publico('consenso-btc.json', fetcher), publico('cvm-releases.json', fetcher), cvmDocs(lista.map((e) => e.ticker), fetcher, opts.signal),
      Promise.all(lista.slice(0, 3).map((e) => (opts.web === false ? [] : publicadas(e.ticker, e.empresa, opts.signal)))),
    ]);
    lista.forEach((e, i) => {
      const tk = String(e.ticker).toUpperCase(), c = consensoDe(cons?.consenso?.[tk], cons?.atualizado_em);
      const rr = rel?.itens?.[tk]?.releases || [];
      out.empresas.push({
        ticker: tk, preco: num(e.preco),
        consenso: c ? { ...c, distancia_alvo_pct: distancia(e.preco, c.alvo_medio) } : null,
        resultados: rr.slice().sort((a, b) => String(b.data).localeCompare(String(a.data))).slice(0, 2).map((x) => ({ titulo: x.titulo, data: x.data, link: x.link, fonte: 'CVM' })),
        fatos: docs.filter((d) => casaRaiz(d, tk)).slice(0, 4).map((d) => ({ titulo: (/fato/i.test(d.categoria || '') ? 'Fato relevante: ' : 'Comunicado: ') + String(d.assunto || d.titulo || 'documento').slice(0, 180), data: String(d.entrega || d.data || '').slice(0, 10), link: d.link || d.url, fonte: 'CVM' })),
        publicadas: pubs[i] || [],
      });
    });
    try {
      const M = w.DiarioDados?.macro, rd = (f) => { try { const t = typeof f === 'function' ? f() : null; return t && num(t.valor ?? t.v) != null ? { valor: num(t.valor ?? t.v), data: t.data || null, fonte: t.fonte || t.serie || null } : null; } catch { return null; } };
      if (M) out.focus = { ipca_12m: rd(M.focus12m), selic: rd(M.selic), ipca_12m_realizado: rd(M.ipca12) };
    } catch {}
    return out;
  }

  /** Tudo de uma vez, com teto de tempo: nada aqui pode atrasar a rodada além de ~12 s. */
  async function juntar({ ids = [], pergunta = '', empresas = [], setor = '', signal } = {}, opts = {}) {
    const teto = opts.tetoMs || 12000;
    const corrida = (p, vazio) => Promise.race([p.catch(() => vazio), new Promise((r) => setTimeout(() => r(vazio), teto))]);
    const [b, o] = await Promise.all([
      corrida(biblioteca(ids, pergunta, { setor, signal, fetch: opts.fetch, livros: opts.livros }), { biblioteca: {}, usados: [] }),
      corrida(opinioes(empresas, { signal, fetch: opts.fetch, web: opts.web }), { empresas: [], focus: null }),
    ]);
    return { biblioteca: b.biblioteca, livros_usados: b.usados, opinioes: o };
  }

  /* ---------- tela: o que o servidor devolveu em fontes_conselho_v1826 ---------- */
  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = (v, c = 2) => (num(v) == null ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }));
  const dt = (s) => (/^\d{4}-\d{2}-\d{2}/.test(String(s || '')) ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '');
  const link = (u, t) => (/^https:\/\/[^\s"'<>]+$/i.test(String(u || '')) ? '<a href="' + E(u) + '" target="_blank" rel="noopener noreferrer">' + E(t) + '</a>' : E(t));
  /** Linhas de texto para o chat da Áurea. Puro. */
  function linhasChat(f) {
    if (!f) return [];
    const L = [];
    for (const c of f.consenso || []) {
      if (c.alvo_medio != null) L.push(c.ticker + ' · analistas (' + (c.fonte || 'consenso') + (c.data ? ', ' + dt(c.data) : '') + '): alvo médio R$ ' + nf(c.alvo_medio) + (c.alvo_min != null ? ' (de ' + nf(c.alvo_min) + ' a ' + nf(c.alvo_max) + ')' : '') + (c.distancia_alvo_pct != null ? ', ' + (c.distancia_alvo_pct >= 0 ? '+' : '') + nf(c.distancia_alvo_pct, 1) + '% do preço do app (R$ ' + nf(c.preco_app) + ')' : '') + (c.recomendacao ? ', recomendação ' + c.recomendacao : '') + '. Opinião, não fato.');
      else if (c.lacuna) L.push(c.lacuna);
      if (c.ultimo_resultado) L.push(c.ticker + ' · último resultado na CVM: ' + c.ultimo_resultado.titulo + ' (' + dt(c.ultimo_resultado.data) + ').');
      for (const p of (c.publicadas || []).slice(0, 2)) L.push(c.ticker + ' · na imprensa: ' + p.titulo + ' (' + (p.fonte || 'internet') + (p.data ? ', ' + dt(p.data) : '') + ').');
    }
    const fo = f.focus;
    if (fo?.ipca_12m) L.push('Focus (Banco Central' + (fo.ipca_12m.data ? ', ' + dt(fo.ipca_12m.data) : '') + '): IPCA esperado em 12 meses ' + nf(fo.ipca_12m.valor) + '%' + (fo.selic ? '; Selic hoje ' + nf(fo.selic.valor) + '%' : '') + '.');
    const lv = Object.entries(f.livros || {}).filter(([, l]) => l.length);
    if (lv.length) L.push('Livros consultados: ' + lv.map(([id, l]) => id[0].toUpperCase() + id.slice(1) + ' (' + l.slice(0, 2).join('; ') + ')').join(' · ') + '.');
    return L;
  }
  /** Bloco HTML para Research › Conselho. Puro. */
  function html(f, fatoOpiniao = []) {
    if (!f) return '';
    const linhas = (f.consenso || []).map((c) => '<tr><td><b>' + E(c.ticker) + '</b></td><td data-l="Preço do app">' + nf(c.preco_app) + '</td><td data-l="Alvo médio">' + (c.alvo_medio != null ? nf(c.alvo_medio) + (c.alvo_min != null ? '<br><small>' + nf(c.alvo_min) + '–' + nf(c.alvo_max) + '</small>' : '') : 'sem alvo') + '</td><td data-l="Distância">' + (c.distancia_alvo_pct != null ? (c.distancia_alvo_pct >= 0 ? '+' : '') + nf(c.distancia_alvo_pct, 1) + '%' : '—') + '</td><td data-l="Recomendação">' + E(c.recomendacao || '—') + '</td><td data-l="Fonte" style="font-size:11px">' + E((c.fonte || '—') + (c.data ? ' · ' + dt(c.data) : '')) + '</td></tr>').join('');
    const docs = (f.consenso || []).flatMap((c) => [...(c.ultimo_resultado ? [{ ...c.ultimo_resultado, tk: c.ticker }] : []), ...(c.fatos || []).map((x) => ({ ...x, tk: c.ticker })), ...(c.publicadas || []).map((x) => ({ ...x, link: x.url, tk: c.ticker }))]);
    const fo = (fatoOpiniao || []).map((x) => '<li><b>' + E(x.ticker) + ':</b> ' + E(x.leitura) + (x.fato_app ? '<br><small>Fato: ' + E(x.fato_app) + '</small>' : '') + (x.opiniao_mercado ? '<br><small>Opinião: ' + E(x.opiniao_mercado) + '</small>' : '') + '</li>').join('');
    const lv = Object.entries(f.livros || {}).filter(([, l]) => l.length).map(([id, l]) => '<li><b>' + E(id[0].toUpperCase() + id.slice(1)) + ':</b> ' + l.map(E).join(' · ') + '</li>').join('');
    return '<div class="cf1826" style="padding:10px 12px;border-radius:10px;border:1px solid var(--gf-bd,rgba(255,255,255,.12));display:grid;gap:8px">'
      + '<div style="font-weight:700;font-size:13px">Analistas × números do app</div>'
      + (linhas ? '<div style="overflow-x:auto"><table class="inv-t" style="width:100%;font-size:12px;font-variant-numeric:tabular-nums"><thead><tr><th>Ativo</th><th>Preço do app</th><th>Alvo médio</th><th>Distância</th><th>Recomendação</th><th>Fonte</th></tr></thead><tbody>' + linhas + '</tbody></table></div>' : '<p style="margin:0;font-size:12px">Nenhum consenso de corretoras encontrado para estas empresas.</p>')
      + '<p style="margin:0;font-size:11px;opacity:.8">Preço-alvo e recomendação são opinião das corretoras, não fato. A distância é calculada pelo app sobre o preço da ficha.</p>'
      + (fo ? '<div style="font-size:12px"><b>Fato × opinião (leitura do Conselho)</b><ul style="margin:4px 0 0;padding-left:18px">' + fo + '</ul></div>' : '')
      + (docs.length ? '<div style="font-size:12px"><b>Publicado</b><ul style="margin:4px 0 0;padding-left:18px">' + docs.slice(0, 10).map((d) => '<li>' + E(d.tk) + ' · ' + link(d.link, d.titulo) + ' <small>(' + E(d.fonte || '') + (d.data ? ', ' + dt(d.data) : '') + ')</small></li>').join('') + '</ul></div>' : '')
      + (f.focus?.ipca_12m ? '<div style="font-size:12px"><b>Focus:</b> IPCA esperado em 12 meses ' + nf(f.focus.ipca_12m.valor) + '%' + (f.focus.ipca_12m.data ? ' (' + dt(f.focus.ipca_12m.data) + ')' : '') + (f.focus.selic ? ' · Selic ' + nf(f.focus.selic.valor) + '%' : '') + '</div>' : '')
      + (lv ? '<div style="font-size:12px"><b>Livros que o Conselho leu nesta rodada</b><ul style="margin:4px 0 0;padding-left:18px">' + lv + '</ul></div>' : '')
      + '</div>';
  }

  return Object.freeze({ VERSAO, ESCOLA, usarLivros, setUsarLivros, indexarCurso, escolher, biblioteca, consensoDe, distancia, opinioes, juntar, linhasChat, html });
});
