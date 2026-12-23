/* v1711 — Título da coluna na mesma reta do conteúdo, em toda tabela do app e do Terminal.
 * Causa: a regra geral manda toda célula para a direita e dezenas de regras de tela mexiam só no título.
 * Aqui a coluna inteira (título e células) recebe UMA regra: número segue o alinhamento das células; texto vai para a esquerda.
 * A decisão é por coluna (nth-child), então vale também quando só as linhas são trocadas. */
(function (w, fabrica) {
  const api = fabrica(w);
  if (typeof module === 'object' && module.exports) module.exports = api; else { w.DiarioTabelas = api; api.iniciar(); }
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const d = w.document, COLS = 24, LADOS = { e: 'left', d: 'right', c: 'center' };
  /** Só números, datas, horas e traços: "+1,2%", "R$ 5,65", "10:30", "—". */
  const NUM = /^[\s+\-−–—~≈<>≤≥=(]*(?:R\$|US\$|\$|€)?\s*[+\-−]?\s*\d[\d.,:/\s]*(?:%|p\.?p\.?|pb|bps|x|×|k|m|b|mi|mil|bi|tri|pts?|pontos|d|h|min|anos?)?[\s)]*$|^[—–\-\s·]+$|^n\/?d$/i;
  const ehNumero = (t) => NUM.test(String(t || '').trim());
  /** Lado da coluna: textos das células e o alinhamento que elas já têm na tela. */
  function lado(textos, atual) {
    const v = textos.map((t) => String(t || '').trim()).filter(Boolean), a = /center/.test(atual) ? 'c' : /right|end/.test(atual) ? 'd' : 'e';
    if (!v.length) return a;
    const uteis = v.filter((t) => !/^[—–\-\s·]+$/.test(t)), base = uteis.length ? uteis : v, n = base.filter(ehNumero).length / base.length;
    if (n >= 0.6 || a !== 'd') return a;
    return base.some((t) => /\d/.test(t)) && base.every((t) => t.length <= 24 && !/^(?!R\$|US\$)[a-zà-ú]/i.test(t)) ? a : 'e';
  }
  const linhaTitulo = (t) => { const L = t.tHead ? [...t.tHead.rows] : t.rows.length ? [t.rows[0]] : [], r = L[L.length - 1]; return r && r.cells.length > 1 && r.cells.length <= COLS && [...r.cells].filter((c) => c.tagName === 'TH').length >= 2 && ![...r.cells].some((c) => c.colSpan > 1 || c.rowSpan > 1) ? r : null; };
  function ler(t) {
    const h = linhaTitulo(t); if (!h || t.closest('[data-tab-off],.v503-fantasma')) return null;
    const L = []; for (const r of t.rows) { if (r === h || r.cells.length !== h.cells.length || [...r.cells].some((c) => c.colSpan > 1)) continue; L.push(r); if (L.length >= 12) break; }
    if (!L.length) return null;
    const sig = h.cells.length + '|' + h.textContent.trim().length + '|' + (L.length > 2 ? 3 : L.length);
    return t.__al1711 === sig ? null : { t, h, L, sig };
  }
  function medir(x) {
    const C = [...x.L[0].cells].map((c) => w.getComputedStyle(c)); if (C.some((c) => c.display !== 'table-cell' && c.display !== 'none') || C.every((c) => c.display === 'none')) return null; // no celular algumas viram cartão
    return C.map((c, i) => ({ l: lado(x.L.map((r) => r.cells[i].textContent), c.textAlign), e: c.paddingLeft, d: c.paddingRight }));
  }
  function aplicar(x, m) {
    x.t.__al1711 = x.sig; if (!m) return;
    for (const c of [...x.t.classList]) if (/^al1711/.test(c)) x.t.classList.remove(c);
    x.t.classList.add('al1711', ...m.map((q, i) => 'al1711-' + (i + 1) + q.l));
    m.forEach((q, i) => { const h = x.h.cells[i]; h.style.setProperty('padding-left', q.e, 'important'); h.style.setProperty('padding-right', q.d, 'important'); h.classList.toggle('al1711-dir', q.l !== 'e'); });
  }
  /** Lê tudo antes de escrever: nada de medir e pintar alternado. */
  function varrer(raiz) { const T = [...(raiz || d).querySelectorAll('table')].map(ler).filter(Boolean), M = T.map(medir); T.forEach((x, i) => aplicar(x, M[i])); if (T.length && !raiz) reconfere(T); return T.length; }
  /** Uma segunda leitura, só das tabelas novas: o estilo da aba pode chegar depois da tabela. */
  let depois = 0; const novas = new Set();
  function reconfere(T) { for (const x of T) if (!x.t.__al1711b) { x.t.__al1711b = 1; novas.add(x.t); } if (!novas.size) return; w.clearTimeout(depois); depois = w.setTimeout(() => { for (const t of novas) t.__al1711 = ''; novas.clear(); varrer(); }, 700); }
  function css() {
    const R = 'html:root:root:root body table.al1711.al1711.al1711.al1711.al1711', r = [];
    for (let i = 1; i <= COLS; i++) for (const k of Object.keys(LADOS)) r.push(`${R}.al1711-${i}${k}>*>tr>:nth-child(${i}):not([colspan])`);
    const por = (k) => r.filter((s) => s.includes(k + '>*')).join(',');
    // #app#app nas regras de tela tem peso de id: o :is(#x,*) iguala sem depender de onde a tabela está.
    const peso = (s) => s.split(',html').map((p, i) => (i ? 'html' : '') + p).map((p) => p.replace(' body ', ' body:not(#a#b#c#d#e) ')).join(',');
    return Object.entries(LADOS).map(([k, v]) => `${peso(por(k))}{text-align:${v}!important}`).join('')
      // A seta de ordenar reservava 12 px à direita e empurrava o título: na coluna da direita ou do centro ela fica antes do texto.
      + 'table.uim-ord th.uim-th.al1711-dir::after{content:none!important}table.uim-ord th.uim-th.al1711-dir[aria-sort]::before{display:inline-block;margin-right:4px;font-size:10px;color:var(--gf-amb-tx,#F59E0B)}table.uim-ord th.al1711-dir[aria-sort=ascending]::before{content:"▲"}table.uim-ord th.al1711-dir[aria-sort=descending]::before{content:"▼"}';
  }
  function iniciar() {
    if (!d || w.__tabelas1711) return; w.__tabelas1711 = true;
    const s = d.createElement('style'); s.id = 'al1711-css'; s.textContent = css(); d.head.appendChild(s);
    let marcado = false; const agenda = () => { if (marcado) return; marcado = true; w.requestAnimationFrame(() => { marcado = false; varrer(); }); };
    const liga = () => { new w.MutationObserver((ms) => { if (ms.some((m) => m.addedNodes.length)) agenda(); }).observe(d.body, { childList: true, subtree: true }); let t = 0; w.addEventListener('resize', () => { w.clearTimeout(t); t = w.setTimeout(() => { d.querySelectorAll('table.al1711').forEach((x) => { x.__al1711 = ''; }); varrer(); }, 200); }); varrer(); };
    if (d.body) liga(); else d.addEventListener('DOMContentLoaded', liga, { once: true });
  }
  return Object.freeze({ versao: 1711, iniciar, varrer, lado, ehNumero, css });
});
