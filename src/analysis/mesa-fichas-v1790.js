/* v1790 — Mesa de fichas: várias fichas abertas ao mesmo tempo, como janelas de uma área de trabalho (pedido do dono, 29/12/2026).
 * Toda ficha aberta no detalhe do Rankings entra na barra "Fichas abertas". "Lado a lado" mostra as janelas em 1, 2 ou 3 colunas
 * (ou 2×2); a janela troca de lugar arrastando o título ou pelos botões ← →. Minimizar tira da mesa e deixa na barra; fechar tira de vez.
 * O layout fica no aparelho (localStorage) até a pessoa fechar. Nada vai para a nuvem e não há pedido de rede próprio:
 * cada janela é desenhada com as mesmas funções da ficha (DiarioFichaCompleta) e a mesma linha certificada do Rankings,
 * que o analises-plus entrega por conectar(). A cor de cada janela é a do ativo (DiarioCorAtivo). */
(function (root, factory) {
  const api = factory(root); if (typeof module === 'object' && module.exports) module.exports = api; if (root) root.DiarioMesaFichas = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (w) {
  'use strict';
  const K = 'dt-mesa-fichas-v1790', MAX = 8, COLS = ['1', '2', '3', '2x2'];
  const ABAS = [['resumo', 'Resumo'], ['ind', 'Indicadores'], ['res', 'Resultados'], ['prov', 'Proventos'], ['emp', 'Empresa']];
  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (t) => String(t || '').trim().toUpperCase().replace(/^[A-Z_]+:/, '').replace(/\.SA$/, '').slice(0, 16);
  let A = {}; /* ponte com o analises-plus: linha, ctx, resumo, preco, nome, abrir, render */
  const vazio = () => ({ lista: [], modo: 'ficha', cols: '2' });

  /* ---------- estado (puro, testável) ---------- */
  function ler(ls) { try { const j = JSON.parse((ls || w.localStorage)?.getItem(K) || 'null'); return valido(j) ? j : vazio(); } catch { return vazio(); } }
  function valido(j) { return !!j && Array.isArray(j.lista) && j.lista.every((x) => x && typeof x.tk === 'string') && ['ficha', 'mesa'].includes(j.modo) && COLS.includes(j.cols); }
  function gravar(s, ls) { try { (ls || w.localStorage)?.setItem(K, JSON.stringify(s)); } catch {} return s; }
  /** Abre (ou traz para a frente) um ativo. Mais de MAX: sai o mais antigo que não é o atual. */
  function abrirEm(s, tk) {
    const t = norm(tk); if (!t) return s; const o = { ...s, lista: s.lista.map((x) => ({ ...x })) }, i = o.lista.findIndex((x) => x.tk === t);
    if (i >= 0) { o.lista[i].min = false; return o; }
    o.lista.push({ tk: t, aba: 'resumo', min: false });
    while (o.lista.length > MAX) { const j = o.lista.findIndex((x) => x.tk !== t); o.lista.splice(j, 1); }
    return o;
  }
  function fecharEm(s, tk) { return { ...s, lista: s.lista.filter((x) => x.tk !== norm(tk)) }; }
  function trocarEm(s, a, b) { const L = s.lista.map((x) => ({ ...x })), i = L.findIndex((x) => x.tk === a), j = L.findIndex((x) => x.tk === b); if (i < 0 || j < 0 || i === j) return s; [L[i], L[j]] = [L[j], L[i]]; return { ...s, lista: L }; }
  /** Anda uma casa entre as janelas visíveis (as minimizadas não contam). */
  function moverEm(s, tk, passo) { const vis = s.lista.filter((x) => !x.min), i = vis.findIndex((x) => x.tk === tk), alvo = vis[i + passo]; return i < 0 || !alvo ? s : trocarEm(s, tk, alvo.tk); }
  function ajustarEm(s, tk, campo, v) { return { ...s, lista: s.lista.map((x) => (x.tk === tk ? { ...x, [campo]: v } : x)) }; }

  let S = null; const st = () => (S ||= ler());
  function muda(novo) { S = gravar(novo); try { A.render?.(); } catch {} }

  /* ---------- desenho ---------- */
  const cor = (tk) => w.DiarioCorAtivo?.de?.(tk)?.cor || '#2F80ED';
  const logo = (tk, t = 18) => w.DiarioLogos?.html?.(tk, t) || '';
  function precoHtml(tk) {
    const p = A.preco?.(tk); if (!p || !(p.px > 0)) return '';
    const d1 = Number.isFinite(p.d1) ? p.d1 : null, cl = d1 == null ? '' : d1 > 0 ? 'ap-g' : d1 < 0 ? 'ap-r' : '';
    return '<span class="mf-px"><b>' + E(p.txt || p.px.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })) + '</b>' + (d1 == null ? '' : '<em class="' + cl + '">' + (d1 > 0 ? '+' : d1 < 0 ? '−' : '') + Math.abs(d1).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%</em>') + '</span>';
  }
  function barra(atual) {
    const s = st(), mesa = s.modo === 'mesa';
    const chips = s.lista.map((x) => '<span class="mf-chip' + (!mesa && x.tk === atual ? ' on' : '') + (x.min ? ' min' : '') + '" style="--ca:' + cor(x.tk) + '"><button type="button" data-mf-ir="' + E(x.tk) + '" aria-pressed="' + (!mesa && x.tk === atual) + '"' + (x.min ? ' title="Minimizada: toque para voltar à mesa"' : '') + '>' + logo(x.tk, 16) + '<b>' + E(x.tk) + '</b></button><button type="button" class="mf-x" data-mf-fechar="' + E(x.tk) + '" aria-label="Fechar a ficha de ' + E(x.tk) + '">×</button></span>').join('');
    const cols = mesa ? '<div class="mf-cols" role="group" aria-label="Colunas da mesa">' + COLS.map((c) => '<button type="button" data-mf-cols="' + c + '" aria-pressed="' + (s.cols === c) + '" class="' + (s.cols === c ? 'on' : '') + '">' + (c === '2x2' ? '2×2' : c) + '</button>').join('') + '</div>' : '';
    return '<div class="mf-dock" role="toolbar" aria-label="Fichas abertas">' +
      '<div class="mf-chips">' + (chips || '<span class="ap-mut">Nenhuma ficha aberta.</span>') + '</div>' +
      '<div class="mf-acoes">' + cols + (s.lista.length > 1 || mesa ? '<button type="button" class="mf-modo" data-mf-modo="' + (mesa ? 'ficha' : 'mesa') + '" aria-pressed="' + mesa + '">' + (mesa ? 'Uma ficha' : 'Lado a lado') + '</button>' : '') +
      (s.lista.length ? '<button type="button" class="mf-limpar" data-mf-limpar="1">Fechar todas</button>' : '') + '</div></div>';
  }
  function corpoJanela(x) {
    const r = A.linha?.(x.tk), FK = w.DiarioFichaCompleta;
    if (!r) return (A.resumo?.(x.tk, null) || '') + (w.DiarioFichaSemBase?.html?.(x.tk) || '') + '<p class="ap-mut">Este ativo não tem ficha da B3 com balanços. <button type="button" class="ap-link" data-mf-max="' + E(x.tk) + '">Abrir a ficha</button></p>';
    const cx = (() => { try { return A.ctx?.(r) || {}; } catch { return {}; } })();
    if (x.aba === 'ind' && FK) return FK.htmlIndicadores(r, cx);
    if (x.aba === 'res' && FK) return FK.htmlResultados(r, cx);
    if (x.aba === 'prov') return (w.DiarioProventos?.doAtivo?.(x.tk) ? '<section class="ap-card"><h3>Próximos proventos</h3>' + w.DiarioProventos.doAtivo(x.tk) + '</section>' : '') + (FK?.htmlProventos?.(x.tk, r.preco, cx.spl) || '<p class="ap-mut">Sem histórico de proventos.</p>');
    if (x.aba === 'emp') return (FK?.htmlEmpresa?.(x.tk, r) || '') || '<p class="ap-mut">Sem cadastro da empresa.</p>'; /* v1817: Sobre completo e linha do tempo, as mesmas da ficha */
    return A.resumo?.(x.tk, r) || '';
  }
  function janela(x, i, n) {
    const r = A.linha?.(x.tk), abas = r ? ABAS : ABAS.slice(0, 1), aba = abas.some((a) => a[0] === x.aba) ? x.aba : 'resumo', nome = A.nome?.(x.tk) || '';
    const id = 'mf-j-' + x.tk.replace(/[^A-Z0-9]/g, '');
    return '<section class="mf-jan" data-mf-jan="' + E(x.tk) + '" style="--ca:' + cor(x.tk) + '" aria-labelledby="' + id + '">' +
      '<header class="mf-jh" draggable="true" data-mf-arrasta="' + E(x.tk) + '" title="Arraste para trocar de lugar">' +
      '<div class="mf-jt">' + logo(x.tk, 22) + '<div><b id="' + id + '">' + E(x.tk) + '</b>' + (nome ? '<small>' + E(nome) + '</small>' : '') + '</div></div>' + precoHtml(x.tk) +
      '<div class="mf-jb">' + (n > 1 ? '<button type="button" data-mf-mover="' + E(x.tk) + ':-1" aria-label="Mover ' + E(x.tk) + ' para a esquerda"' + (i === 0 ? ' disabled' : '') + '>←</button><button type="button" data-mf-mover="' + E(x.tk) + ':1" aria-label="Mover ' + E(x.tk) + ' para a direita"' + (i === n - 1 ? ' disabled' : '') + '>→</button>' : '') +
      '<button type="button" data-mf-max="' + E(x.tk) + '" aria-label="Abrir a ficha completa de ' + E(x.tk) + '">⤢</button><button type="button" data-mf-min="' + E(x.tk) + '" aria-label="Minimizar ' + E(x.tk) + '">–</button><button type="button" data-mf-fechar="' + E(x.tk) + '" aria-label="Fechar ' + E(x.tk) + '">×</button></div></header>' +
      (abas.length > 1 ? '<div class="mf-abas" role="tablist" aria-label="Abas de ' + E(x.tk) + '">' + abas.map(([k, t]) => '<button type="button" role="tab" aria-selected="' + (aba === k) + '" class="' + (aba === k ? 'on' : '') + '" data-mf-aba="' + E(x.tk) + ':' + k + '">' + t + '</button>').join('') + '</div>' : '') +
      '<div class="mf-jc">' + corpoJanela({ ...x, aba }) + '</div></section>';
  }
  function mesa() {
    const s = st(), vis = s.lista.filter((x) => !x.min);
    if (!vis.length) return '<section class="ap-card"><p class="ap-mut">Todas as fichas estão minimizadas. Toque em uma na barra para voltar com ela à mesa.</p></section>';
    return '<div class="mf-mesa" data-cols="' + E(s.cols) + '">' + vis.map((x, i) => janela(x, i, vis.length)).join('') + '</div>';
  }
  /** Embrulha a ficha do ativo: barra das fichas abertas e, no modo "Lado a lado", a mesa no lugar da ficha única. */
  function envolver(htmlFicha, tk) {
    css(); const t = norm(tk); if (t && !st().lista.some((x) => x.tk === t)) S = gravar(abrirEm(st(), t));
    const s = st(), m = s.modo === 'mesa' && s.lista.length;
    return '<div class="mf90" data-mf90-modo="' + (m ? 'mesa' : 'ficha') + '" style="--ca:' + cor(t) + '">' + barra(t) + (m ? mesa() : htmlFicha) + '</div>';
  }

  /* ---------- ações ---------- */
  function clique(ev) {
    const b = ev.target?.closest?.('[data-mf-ir],[data-mf-fechar],[data-mf-modo],[data-mf-cols],[data-mf-limpar],[data-mf-max],[data-mf-min],[data-mf-aba],[data-mf-mover]'); if (!b || !b.closest('.mf90')) return;
    const ds = b.dataset, s = st(); ev.preventDefault();
    if (ds.mfIr) { if (s.modo === 'mesa') { muda(ajustarEm(s, ds.mfIr, 'min', false)); w.document?.querySelector?.('.mf-jan[data-mf-jan="' + ds.mfIr + '"]')?.scrollIntoView?.({ block: 'nearest' }); return; } return A.abrir?.(ds.mfIr); }
    if (ds.mfFechar) { const novo = fecharEm(s, ds.mfFechar); const eraAtual = A.atual?.() === ds.mfFechar && s.modo === 'ficha'; S = gravar(novo.lista.length ? novo : { ...novo, modo: 'ficha' }); if (eraAtual) { const prox = S.lista.at(-1)?.tk; return prox ? A.abrir?.(prox) : A.voltar?.(); } return muda(S); }
    if (ds.mfModo) return muda({ ...s, modo: ds.mfModo });
    if (ds.mfCols) return muda({ ...s, cols: ds.mfCols });
    if (ds.mfLimpar) { const atual = A.atual?.(); S = gravar({ ...vazio(), cols: s.cols }); if (atual) S = gravar(abrirEm(S, atual)); return muda(S); }
    if (ds.mfMax) { S = gravar({ ...s, modo: 'ficha' }); return A.abrir?.(ds.mfMax) || muda(S); }
    if (ds.mfMin) return muda(ajustarEm(s, ds.mfMin, 'min', true));
    if (ds.mfAba) { const [tk, aba] = ds.mfAba.split(':'); return muda(ajustarEm(s, tk, 'aba', aba)); }
    if (ds.mfMover) { const [tk, p] = ds.mfMover.split(':'); return muda(moverEm(s, tk, +p)); }
  }
  let arrastando = '';
  function liga(d) {
    if (!d?.addEventListener || d.__mf1790) return; d.__mf1790 = 1;
    d.addEventListener('click', clique);
    d.addEventListener('dragstart', (ev) => { const h = ev.target?.closest?.('[data-mf-arrasta]'); if (!h) return; arrastando = h.dataset.mfArrasta; try { ev.dataTransfer.setData('text/plain', arrastando); ev.dataTransfer.effectAllowed = 'move'; } catch {} h.closest('.mf-jan')?.classList.add('mf-sai'); });
    d.addEventListener('dragover', (ev) => { const j = ev.target?.closest?.('.mf-jan'); if (!arrastando || !j) return; ev.preventDefault(); d.querySelectorAll('.mf-jan.mf-alvo').forEach((x) => x !== j && x.classList.remove('mf-alvo')); if (j.dataset.mfJan !== arrastando) j.classList.add('mf-alvo'); });
    d.addEventListener('drop', (ev) => { const j = ev.target?.closest?.('.mf-jan'); if (!arrastando || !j) return; ev.preventDefault(); const a = arrastando; arrastando = ''; muda(trocarEm(st(), a, j.dataset.mfJan)); });
    d.addEventListener('dragend', () => { arrastando = ''; d.querySelectorAll('.mf-sai,.mf-alvo').forEach((x) => x.classList.remove('mf-sai', 'mf-alvo')); });
  }
  if (w?.document) liga(w.document);

  /* ---------- estilo (tokens do grafite; a cor do ativo só como fundo fraco e borda) ---------- */
  const R = 'html body #app .mf90';
  const ESTILO = `${R}{min-width:0}
${R} .mf-dock{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin:0 0 16px;padding:8px;border:1px solid var(--gf-bd);border-radius:12px;background:var(--gf-l1)}
${R} .mf-chips{display:flex;gap:8px;flex:1 1 320px;min-width:0;overflow-x:auto;touch-action:pan-x pan-y;scrollbar-width:thin}
${R} .mf-chip{display:inline-flex;align-items:center;flex:0 0 auto;border:1px solid var(--gf-bd);border-radius:10px;background:var(--gf-l2);overflow:hidden}
${R} .mf-chip.on{border-color:var(--ca);background:color-mix(in srgb,var(--ca) 22%,var(--gf-l2))}
${R} .mf-chip.min{opacity:.72}
${R} .mf-chip button{display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:0 10px;border:0;background:none;color:var(--gf-tx);font:inherit;font-size:13px;cursor:pointer}
${R} .mf-chip .mf-x{padding:0 10px;min-width:40px;justify-content:center;color:var(--gf-tx2);border-left:1px solid var(--gf-bd)}
${R} .mf-acoes{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
${R} .mf-acoes>button,${R} .mf-cols button{min-height:40px;padding:0 14px;border:1px solid var(--gf-bd);border-radius:10px;background:none;color:var(--gf-tx);font:inherit;font-size:13px;cursor:pointer}
${R} .mf-cols{display:inline-flex;gap:4px}
${R} .mf-cols button{padding:0 12px;min-width:40px}
${R} .mf-cols button.on,${R} .mf-modo[aria-pressed="true"]{background:var(--gf-ac);color:var(--gf-ac-ink);border-color:var(--gf-ac)}
${R}[data-mf90-modo="ficha"] .ap-hero{border-radius:16px;padding:16px;margin:0 0 12px;background:linear-gradient(180deg,color-mix(in srgb,var(--ca) 24%,var(--gf-l1)) 0,var(--gf-l1) 100%);border:1px solid color-mix(in srgb,var(--ca) 45%,var(--gf-bd))}
${R}[data-mf90-modo="ficha"] .ap-top-bar{border-bottom:2px solid var(--ca)}
${R}[data-mf90-modo="ficha"] .ap-subs button.on{box-shadow:inset 0 -2px 0 var(--ca)}
${R} .mf-mesa{display:grid;gap:16px;grid-template-columns:repeat(2,minmax(0,1fr));align-items:start}
${R} .mf-mesa[data-cols="1"]{grid-template-columns:minmax(0,1fr)}
${R} .mf-mesa[data-cols="3"]{grid-template-columns:repeat(3,minmax(0,1fr))}
${R} .mf-jan{min-width:0;display:flex;flex-direction:column;border:1px solid color-mix(in srgb,var(--ca) 45%,var(--gf-bd));border-radius:16px;background:linear-gradient(180deg,color-mix(in srgb,var(--ca) 22%,var(--gf-l1)) 0,var(--gf-l1) 220px);overflow:hidden}
${R} .mf-jan.mf-sai{opacity:.5}
${R} .mf-jan.mf-alvo{outline:2px dashed var(--ca);outline-offset:2px}
${R} .mf-jh{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:12px 12px 8px;cursor:grab}
${R} .mf-jt{display:flex;align-items:center;gap:8px;min-width:0;flex:1 1 140px}
${R} .mf-jt b{font-size:16px;display:block}
${R} .mf-jt small{display:block;color:var(--gf-tx2);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:220px}
${R} .mf-px{display:flex;gap:8px;align-items:baseline;font-variant-numeric:tabular-nums;font-family:var(--gf-mono,ui-monospace,monospace)}
${R} .mf-px b{font-size:16px}
${R} .mf-px em{font-style:normal;font-size:13px}
${R} .mf-jb{display:flex;gap:4px}
${R} .mf-jb button{min-width:40px;min-height:40px;border:1px solid var(--gf-bd);border-radius:10px;background:var(--gf-l2);color:var(--gf-tx);font:inherit;cursor:pointer}
${R} .mf-jb button:disabled{opacity:.4;cursor:default}
${R} .mf-abas{display:flex;gap:4px;padding:0 12px 8px;overflow-x:auto;touch-action:pan-x pan-y}
${R} .mf-abas button{flex:0 0 auto;min-height:40px;padding:0 12px;border:1px solid var(--gf-bd);border-radius:10px;background:none;color:var(--gf-tx);font:inherit;font-size:13px;cursor:pointer}
${R} .mf-abas button.on{background:var(--gf-ac);color:var(--gf-ac-ink);border-color:var(--gf-ac)}
${R} .mf-jc{min-width:0;padding:0 12px 12px;overflow:auto;max-height:calc(100vh - 260px)}
${R} .mf-mesa[data-cols="2x2"] .mf-jc{max-height:calc(50vh - 150px);min-height:240px}
${R} .mf-jc .ap-card{margin:0 0 12px}
${R} .mf-jc .ap-2,${R} .mf-jc .ap-2w{grid-template-columns:minmax(0,1fr)}
@media (max-width:899px){${R} .mf-mesa,${R} .mf-mesa[data-cols]{grid-template-columns:minmax(0,1fr)}${R} .mf-jc,${R} .mf-mesa[data-cols="2x2"] .mf-jc{max-height:none;min-height:0}${R} .mf-jh{cursor:default}${R} .mf-jt small{max-width:160px}}
@media (prefers-reduced-motion:no-preference){${R} .mf-jan{transition:outline-color .15s}}`;
  function css() { const d = w.document; if (!d || d.getElementById('mf1790')) return; const s = d.createElement('style'); s.id = 'mf1790'; s.textContent = ESTILO; d.head.appendChild(s); }

  return Object.freeze({ conectar: (o) => { A = o || {}; }, envolver, barra, mesa, estado: () => st(), abrir: (tk) => { S = gravar(abrirEm(st(), tk)); return S; },
    _puro: { ler, gravar, abrirEm, fecharEm, trocarEm, moverEm, ajustarEm, valido, vazio, norm, K, MAX }, versao: 1790 });
});
