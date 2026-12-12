/* v1491 — Relações entre itens (Fase 3 do Projeto Master): ativo, empresa, setor, conceito, acontecimento, livro, indicador.
 * Não substitui nenhum motor: junta as ligações que o app já calcula em lugares diferentes
 *   - mesma empresa em vários códigos (DiarioCentralAtivos)
 *   - correlação medida entre ativos da carteira e beta com fatores (DiarioRiscoCarteira)
 *   - conceitos ligados entre si (DiarioHistoricoConceitos.RELACOES)
 *   - quem a mudança de juros/dólar afeta (central-modulos, via registrar)
 *   - livro → conceito → acontecimento → ativo (DiarioHistoricoMotor.ligacoes, via registrar)
 * e guarda tudo num formato só, com a NATUREZA de cada ligação para não confundir correlação com causa.
 * Guarda só no aparelho, separado por usuário (sem rede, sem KV, sem Supabase).
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (!root.DiarioRelacoes) root.DiarioRelacoes = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1491;
  const MAX = 500;
  const NATUREZAS = Object.freeze({
    identidade: 'mesmo item',
    causal: 'efeito direto conhecido',
    correlacao_medida: 'andam juntos (medido), sem indicar causa',
    evidencia_historica: 'aconteceu junto no passado',
    citacao: 'princípio do livro',
    hipotese: 'hipótese, não medida',
  });
  const TIPOS = new Set(['ativo', 'empresa', 'setor', 'conceito', 'evento', 'livro', 'indicador', 'fator', 'carteira']);
  const fin = (x) => typeof x === 'number' && Number.isFinite(x);
  const txt = (s, n = 160) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);

  function dono() {
    try { return (typeof w.syncOwner === 'function' && w.syncOwner()) || w.SESS?.uid || 'local'; } catch { return 'local'; }
  }
  const chaveLS = (u) => 'relacoes-v1491:' + (u || dono());
  const mem = new Map(); // dono → Map(chave → relação)

  /** Nó: "tipo:id" (ex.: ativo:PETR4, conceito:juros, fator:dolar). Aceita {tipo,id} ou texto. */
  function no(x) {
    if (!x) return null;
    if (typeof x === 'string') {
      const [t, ...r] = x.split(':');
      if (r.length && TIPOS.has(t)) return t + ':' + txt(r.join(':'), 80);
      return 'ativo:' + txt(x, 20).toUpperCase();
    }
    const t = TIPOS.has(x.tipo) ? x.tipo : null;
    const id = txt(x.id, 80);
    if (!t || !id) return null;
    return t + ':' + (t === 'ativo' ? id.toUpperCase() : id);
  }
  const rotulo = (n) => { const i = String(n).indexOf(':'); return i < 0 ? n : n.slice(i + 1); };

  function carregar(u = dono()) {
    if (mem.has(u)) return mem.get(u);
    const m = new Map();
    try {
      const L = JSON.parse(w.localStorage?.getItem(chaveLS(u)) || '[]');
      if (Array.isArray(L)) for (const r of L) if (r && r.k) m.set(r.k, r);
    } catch {}
    mem.set(u, m);
    return m;
  }
  const pendentes = new Map(); // dono → timer
  function gravar(u) { pendentes.delete(u); try { w.localStorage?.setItem(chaveLS(u), JSON.stringify([...carregar(u).values()])); } catch {} }
  function salvar(u = dono()) {
    // agrupa as gravações (no máximo uma a cada 2 s por usuário), para não escrever no aparelho a cada ligação
    if (pendentes.has(u)) return;
    if (typeof setTimeout === 'function' && !salvar.sincrono) pendentes.set(u, setTimeout(() => gravar(u), 2000)); else gravar(u);
  }

  /**
   * Registra (ou atualiza) uma ligação. {a, b, natureza, porque, forca, n, fonte, em, tipo}
   * - correlacao_medida exige força (−1..1) e amostra n; sem isso vira hipótese.
   * - a ordem a/b não importa (a ligação é a mesma), exceto em "causal" (a afeta b).
   */
  function registrar(o = {}, opts = {}) {
    const a = no(o.a), b = no(o.b);
    if (!a || !b || a === b) return null;
    let nat = NATUREZAS[o.natureza] ? o.natureza : 'hipotese';
    const forca = fin(o.forca) ? Math.max(-1, Math.min(1, Math.round(o.forca * 100) / 100)) : null;
    const n = Number.isInteger(o.n) && o.n > 0 ? o.n : null;
    if (nat === 'correlacao_medida' && (forca == null || n == null)) nat = 'hipotese';
    const [x, y] = nat === 'causal' ? [a, b] : [a, b].sort();
    const k = x + '|' + y + '|' + nat;
    const u = opts.dono || dono(), m = carregar(u);
    const r = {
      k, a: x, b: y, natureza: nat, porque: txt(o.porque, 200), forca, n,
      fonte: txt(o.fonte || 'app', 100), em: fin(o.em) ? o.em : Date.parse(o.em || '') || Date.now(),
    };
    m.delete(k);
    m.set(k, r);
    while (m.size > MAX) m.delete(m.keys().next().value);
    salvar(u);
    return r;
  }

  /** Ligações vindas do que o app já calculou (só lê; nada de rede). */
  function coletar(o = {}) {
    let n = 0;
    const reg = (x) => { if (registrar(x, o)) n++; };
    // correlação medida e beta da carteira
    try {
      const R = o.risco !== undefined ? o.risco : w.DiarioRiscoCarteira?.ultimo?.();
      const dias = R?.n || R?.dias || null;
      for (const [a, b, c] of R?.pares || []) reg({ a, b, natureza: 'correlacao_medida', forca: c, n: Number.isInteger(dias) ? dias : null, fonte: 'Risco da carteira (retornos diários)', em: R?.em || R?.calculadoEm });
      for (const s of R?.sens || []) if (fin(s.beta) && !s.fraca && Number.isInteger(s.n)) reg({ a: 'carteira:minha', b: 'fator:' + s.id, natureza: 'correlacao_medida', forca: fin(s.r2) ? Math.sign(s.beta) * Math.sqrt(s.r2) : null, n: s.n, porque: 'beta ' + s.beta + ' com ' + s.nome, fonte: 'Risco da carteira (beta por fator)' });
    } catch {}
    // mesma empresa em vários códigos
    try {
      const CA = w.DiarioCentralAtivos;
      for (const tk of o.tickers || []) {
        const L = CA?.tickersDe?.(tk) || [];
        for (const i of L) if (i?.tk && i.tk !== String(tk).toUpperCase()) reg({ a: tk, b: i.tk, natureza: 'identidade', porque: 'mesma empresa', fonte: 'Cadastro de ativos do app' });
      }
    } catch {}
    // conceitos ligados entre si (texto curado no app)
    try {
      const HC = w.DiarioHistoricoConceitos;
      if (o.conceitos !== false) for (const [a, b, porque] of HC?.RELACOES || []) reg({ a: 'conceito:' + a, b: 'conceito:' + b, natureza: 'causal', porque, fonte: 'Conceitos do Histórico do app' });
    } catch {}
    return n;
  }

  /** Ligações de um resultado do Histórico (livro → conceito → acontecimento → ativo). */
  function deLigacoes(lig = []) {
    let n = 0;
    for (const l of lig || []) {
      const ev = l?.evento?.id ? 'evento:' + l.evento.id : null;
      if (!ev) continue;
      if (l.obra_id || l.obra) if (registrar({ a: 'livro:' + (l.obra_id || l.obra), b: ev, natureza: 'citacao', porque: l.porque || 'o livro explica o princípio; não previu o acontecimento', fonte: l.obra || 'livro' })) n++;
      for (const tk of l.ativos || []) if (registrar({ a: ev, b: tk, natureza: 'evidencia_historica', porque: l.resultado || 'ativo afetado no acontecimento', fonte: (l.evento.fontes || [])[0] || 'Catálogo de acontecimentos' , em: l.evento.data })) n++;
      for (const c of l.conceitos || []) if (registrar({ a: 'conceito:' + c, b: ev, natureza: 'evidencia_historica', porque: 'conceito presente no acontecimento', fonte: 'Histórico do app' })) n++;
    }
    return n;
  }

  /** Quem a mudança macro afeta (afetadosMacro). natureza: causal / correlacao / hipotese. */
  function deMacro(mud, afetados = [], meta = {}) {
    let n = 0;
    for (const x of afetados || []) {
      const nat = x.natureza === 'correlacao' ? 'hipotese' /* beta sem amostra aqui */ : x.natureza;
      const b = x.tk ? x.tk : 'carteira:minha';
      if (registrar({ a: 'fator:' + (mud?.fator || mud?.k || 'macro'), b, natureza: nat, porque: x.texto, fonte: meta.fonte || 'Leitura macro do app', em: mud?.data })) n++;
    }
    return n;
  }

  /** Todas as ligações de um nó, mais fortes e mais recentes primeiro. */
  function de(x, o = {}) {
    const k = no(x);
    if (!k) return [];
    const ord = { identidade: 6, causal: 5, correlacao_medida: 4, evidencia_historica: 3, citacao: 2, hipotese: 1 };
    return [...carregar(o.dono).values()].filter((r) => r.a === k || r.b === k)
      .filter((r) => !o.natureza || r.natureza === o.natureza)
      .sort((p, q) => ord[q.natureza] - ord[p.natureza] || Math.abs(q.forca || 0) - Math.abs(p.forca || 0) || q.em - p.em)
      .slice(0, o.limite || 30)
      .map((r) => ({ ...r, outro: r.a === k ? r.b : r.a }));
  }

  /** Grafo de vizinhança (até 2 saltos). {nos:[{id,rotulo,tipo,nivel}], arestas:[{a,b,natureza,forca}]} */
  function grafo(x, o = {}) {
    const c = no(x);
    if (!c) return { nos: [], arestas: [] };
    const nos = new Map([[c, 0]]), arestas = new Map();
    const fila = [c], saltos = o.saltos || 1, lim = o.limite || 14;
    while (fila.length) {
      const atual = fila.shift(), nv = nos.get(atual);
      if (nv >= saltos) continue;
      for (const r of de(atual, { dono: o.dono, limite: lim })) {
        if (nos.size >= lim && !nos.has(r.outro)) continue;
        if (!nos.has(r.outro)) { nos.set(r.outro, nv + 1); fila.push(r.outro); }
        arestas.set(r.k, { a: r.a, b: r.b, natureza: r.natureza, forca: r.forca, n: r.n, porque: r.porque });
      }
    }
    return {
      centro: c,
      nos: [...nos].map(([id, nivel]) => ({ id, rotulo: rotulo(id), tipo: id.split(':')[0], nivel })),
      arestas: [...arestas.values()],
    };
  }

  /** Frase de uma ligação, sem transformar correlação em causa. */
  function texto(r) {
    if (!r) return '';
    const a = rotulo(r.a), b = rotulo(r.b);
    if (r.natureza === 'correlacao_medida') return `${a} e ${b} andam juntos (correlação ${String(r.forca).replace('.', ',')} em ${r.n} pregões), sem indicar causa.`;
    if (r.natureza === 'causal') return `${a} afeta ${b}${r.porque ? ': ' + r.porque : ''}.`;
    if (r.natureza === 'identidade') return `${a} e ${b} são a mesma empresa.`;
    if (r.natureza === 'evidencia_historica') return `${a} e ${b} aconteceram juntos no passado${r.porque ? ' (' + r.porque + ')' : ''}. Não é previsão.`;
    if (r.natureza === 'citacao') return `${a} explica o princípio por trás de ${b}; o livro não previu o acontecimento.`;
    return `${a} e ${b}: hipótese, não medida${r.porque ? ' (' + r.porque + ')' : ''}.`;
  }

  /* ---------- Desenho do grafo (SVG simples, sem biblioteca) ---------- */
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const COR = { identidade: '#7c8aa0', causal: '#2f8f5b', correlacao_medida: '#3b6fd4', evidencia_historica: '#b07a1f', citacao: '#8a5cc2', hipotese: '#9aa3ad' };
  function svg(x, o = {}) {
    const g = grafo(x, o);
    if (g.arestas.length === 0) return '';
    const W = o.largura || 340, H = o.altura || 260, cx = W / 2, cy = H / 2;
    const pos = new Map();
    const n1 = g.nos.filter((n) => n.nivel === 1), n2 = g.nos.filter((n) => n.nivel >= 2);
    pos.set(g.centro, [cx, cy]);
    n1.forEach((n, i) => { const t = (2 * Math.PI * i) / Math.max(1, n1.length) - Math.PI / 2; pos.set(n.id, [cx + Math.cos(t) * W * 0.32, cy + Math.sin(t) * H * 0.34]); });
    n2.forEach((n, i) => { const t = (2 * Math.PI * i) / Math.max(1, n2.length); pos.set(n.id, [cx + Math.cos(t) * W * 0.46, cy + Math.sin(t) * H * 0.46]); });
    const linhas = g.arestas.map((e) => {
      const [x1, y1] = pos.get(e.a) || [cx, cy], [x2, y2] = pos.get(e.b) || [cx, cy];
      const tr = e.natureza === 'hipotese' ? ' stroke-dasharray="4 3"' : '';
      return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${COR[e.natureza]}" stroke-width="${e.forca != null ? 1 + Math.abs(e.forca) * 2 : 1.5}"${tr}><title>${esc(texto(e))}</title></line>`;
    }).join('');
    const pontos = g.nos.map((n) => {
      const [px, py] = pos.get(n.id) || [cx, cy];
      const r = n.nivel === 0 ? 7 : 5, lab = esc(n.rotulo.length > 14 ? n.rotulo.slice(0, 13) + '…' : n.rotulo);
      return `<g><circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${r}" fill="currentColor"/><text x="${px.toFixed(1)}" y="${(py - r - 3).toFixed(1)}" font-size="10" text-anchor="middle" fill="currentColor">${lab}</text></g>`;
    }).join('');
    const leg = [...new Set(g.arestas.map((e) => e.natureza))].map((k) => `<span style="color:${COR[k]}">━</span> ${esc(NATUREZAS[k])}`).join(' · ');
    return `<figure class="rel-grafo" style="margin:0;max-width:100%"><svg viewBox="0 0 ${W} ${H}" width="100%" style="color:inherit" role="img" aria-label="Ligações de ${esc(rotulo(g.centro))}">${linhas}${pontos}</svg><figcaption style="font-size:11px;opacity:.8">${leg}</figcaption></figure>`;
  }

  return Object.freeze({
    VERSAO, NATUREZAS, MAX, no, registrar, coletar, deLigacoes, deMacro, de, grafo, texto, svg,
    _limpar: (u) => { mem.delete(u || dono()); try { w.localStorage?.removeItem(chaveLS(u)); } catch {} },
    _salvarAgora: (u = dono()) => { const t = pendentes.get(u); t && clearTimeout(t); gravar(u); },
    _sincrono: (v) => { salvar.sincrono = !!v; },
  });
});
