/* v1806 — Aulas automáticas de geopolítica, dentro de Financial Academy › Aulas.
 * O servidor (cloudflare/diario-noticias/aulas-geo-v1806.mjs) escreve a aula quando um fato geopolítico aparece em
 * vários jornais. Aqui: a seção "Geopolítica e mercados" no alto de Aulas e a aula aberta (vista "geo", grupo Aulas),
 * com o mesmo desenho dos capítulos dos cursos (DiarioCursos.avulso).
 * Pedidos: a lista no máximo a cada 10 min (guardada no aparelho, é pequena); cada aula uma vez, guardada no cache de
 * arquivos (não no localStorage). Sem timer próprio. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioAulasGeo = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1808, ROTA = 'https://diario-trader.lucianosilva43567.workers.dev/v1/aulas-geo';
  const K_LISTA = 'diario-aulas-geo-lista-v1806', K_ABERTA = 'diario-aula-geo-aberta-v1806', K_LIDAS = 'diario-aulas-geo-lidas-v1806', CACHE = 'diario-aulas-geo-v1806', TTL = 10 * 60e3, NA_TELA = 6;
  const E = { lista: null, em: 0, erro: '', busca: null, aulas: new Map(), voo: new Map(), todas: false };
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ls = { get(k, d) { try { const v = w.localStorage?.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { w.localStorage?.setItem(k, JSON.stringify(v)); } catch {} } };
  const dia = (ms) => { try { return new Date(ms).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' }) + ' às ' + new Date(ms).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };
  const lidas = () => ls.get(K_LIDAS, {}) || {};
  const vista = () => { try { return typeof tab !== 'undefined' && tab === 'estudos' && typeof ESV !== 'undefined' ? ESV : ''; } catch { return ''; } }; // eslint-disable-line no-undef

  /* ---------- lista ---------- */
  function carregarLista(forcar) {
    if (E.busca || typeof w.fetch !== 'function') return E.busca;
    if (!forcar && E.lista && Date.now() - E.em < TTL) return null;
    E.busca = (async () => {
      try {
        const r = await w.fetch(ROTA, { credentials: 'omit' }); if (!r.ok) throw new Error('HTTP ' + r.status);
        const j = await r.json(); if (!Array.isArray(j?.aulas)) throw new Error('formato');
        E.lista = j.aulas.slice(0, 30); E.em = Date.now(); E.erro = ''; ls.set(K_LISTA, { em: E.em, aulas: E.lista });
      } catch (e) { E.erro = String(e?.message || e); E.em = Date.now(); }
      finally { E.busca = null; repintar(); }
    })();
    return E.busca;
  }
  /* v1808: a aula também em vídeo, com o player e a voz das videoaulas. O vídeo aparece quando a voz de todas as partes está pronta. */
  const V = () => w.DiarioVideoaula || null;
  const temVideo = (a) => { const v = V(); return !!(v?.geo && v.geo(a.id, a.titulo) && v.liberada(a.id)); };
  function videoHtml(a) {
    const v = V(); if (!v?.geo) return '';
    if (temVideo(a)) return '<div class="ag-video" data-ag-video="' + esc(a.id) + '">' + v.convite(a.id) + '</div>';
    return '<p class="cg-av ag-video" data-ag-video="' + esc(a.id) + '" data-ag-video-espera="1">O vídeo desta aula, com voz e legenda, fica pronto algumas horas depois do texto. Ele aparece aqui sozinho.</p>';
  }
  /** Quando o índice das vozes chega, troca o aviso pelo botão do vídeo e marca os cartões. */
  function conferirVideos() {
    const v = V(); if (!v?.indice) return; v.indice().then(() => {
      const doc = w.document; if (!doc?.querySelectorAll) return;
      doc.querySelectorAll('[data-ag-video-espera]').forEach((e) => { const id = e.getAttribute('data-ag-video'), a = E.aulas.get(id); if (a && temVideo(a)) e.outerHTML = videoHtml(a); });
      repintar();
    }).catch(() => {});
  }
  function cartao(a, lida) {
    return '<button type="button" class="ag-card' + (lida ? ' lida' : '') + '" data-aula-geo="' + esc(a.id) + '" aria-label="' + esc(a.titulo + ', ' + dia(a.em) + (lida ? ', lida' : '')) + '">'
      + '<small>' + esc(dia(a.em)) + (a.jornais ? ' · ' + esc(a.jornais) + ' jornais' : '') + (a.minutos ? ' · ' + esc(a.minutos) : '') + '</small>'
      + '<b>' + esc(a.titulo) + '</b>' + (a.subtitulo ? '<span>' + esc(a.subtitulo) + '</span>' : '') + (temVideo(a) ? '<em class="ag-tem-video">Tem vídeo</em>' : '') + (lida ? '<em>Lida</em>' : '') + '</button>';
  }
  /** HTML da seção, sem pedir nada. */
  function secaoHtml() {
    const l = E.lista || [], li = lidas(), ver = E.todas ? l : l.slice(0, NA_TELA);
    const corpo = l.length ? '<div class="ag-grid">' + ver.map((a) => cartao(a, !!li[a.id])).join('') + '</div>' + (l.length > NA_TELA ? '<button type="button" class="ag-mais" data-ag-mais="1" aria-expanded="' + E.todas + '">' + (E.todas ? 'Mostrar menos' : 'Ver as ' + l.length + ' aulas') + '</button>' : '')
      : E.lista ? '<p class="ag-vazio">Nenhuma aula ainda. A primeira sai quando um fato geopolítico aparecer em quatro jornais ou mais.</p>'
      : E.erro ? '<p class="ag-vazio">Não consegui buscar as aulas agora. <button type="button" class="ag-mais" data-ag-tentar="1">Tentar de novo</button></p>'
      : '<p class="ag-vazio" aria-busy="true">Buscando as aulas…</p>';
    return '<section class="ag-wrap" aria-label="Geopolítica e mercados">' + CSS + '<div class="fa-cv-head"><h3>Geopolítica e mercados</h3><small>Aulas automáticas' + (l.length ? ' · ' + l.length : '') + '</small></div>'
      + '<p class="ag-sub">Quando um fato geopolítico sai em vários jornais, o app monta uma aula: o que aconteceu, a história que leva até ele, o argumento de cada lado e por onde ele chega aos mercados.</p>' + corpo + '</section>';
  }
  /** Seção para o alto de Aulas. Pede a lista quando ela está velha. */
  function secao() {
    if (!E.lista) { const g = ls.get(K_LISTA, null); if (g && Array.isArray(g.aulas)) { E.lista = g.aulas; E.em = g.em || 0; } }
    carregarLista(false); w.setTimeout?.(conferirVideos, 0);
    return secaoHtml();
  }
  function repintar() {
    const el = w.document?.querySelector?.('.ag-wrap'); if (!el) return;
    const h = secaoHtml(); if (el.outerHTML !== h) el.outerHTML = h;
  }

  /* ---------- aula ---------- */
  const aberta = () => { const id = ls.get(K_ABERTA, ''); return typeof id === 'string' && /^geo-\d{8}-[a-z0-9-]+$/.test(id) ? id : ''; };
  async function buscarAula(id) {
    if (E.aulas.has(id)) return E.aulas.get(id); if (E.voo.has(id)) return E.voo.get(id);
    const u = ROTA + '?id=' + encodeURIComponent(id);
    const p = (async () => {
      const cx = w.caches ? await w.caches.open(CACHE).catch(() => null) : null;
      let r = cx ? await cx.match(u).catch(() => null) : null;
      if (!r) { r = await w.fetch(u, { credentials: 'omit' }); if (r.ok && cx) await cx.put(u, r.clone()).catch(() => {}); }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json(); if (!j?.aula?.cap) throw new Error('formato');
      E.aulas.set(id, j.aula); return j.aula;
    })().finally(() => E.voo.delete(id));
    E.voo.set(id, p); return p;
  }
  function telaAula(a) {
    const li = !!lidas()[a.id], ev = a.evento || {}, fontes = (ev.fontes || []).filter((f) => /^https:\/\/[^\s"'<>]+$/.test(f.url || ''));
    const cap = w.DiarioCursos?.avulso ? w.DiarioCursos.avulso(a.cap) : '<p>Não consegui abrir o leitor de aulas. Feche e abra o app.</p>';
    return '<div class="ca-root de-editorial cu-raiz" role="region" aria-label="Aula de geopolítica"><div class="ca-corpo">' + CSS + '<div class="cu cu-cap ag-aula" data-aula-geo-aberta="' + esc(a.id) + '">'
      + '<button type="button" class="cu-volta" data-dt397-view="aul"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>Todas as aulas</button>'
      + '<header class="cu-topo"><p class="cu-onde">Geopolítica e mercados · Aula automática</p><p class="cu-num">' + esc(dia(a.em)) + '</p><h2>' + esc(a.titulo) + '</h2>' + (a.subtitulo ? '<p>' + esc(a.subtitulo) + '</p>' : '') + '</header>'
      + '<p class="cg-av ag-ia">Aula escrita por IA a partir de ' + (ev.n ? esc(ev.n) + ' jornais' : esc(fontes.length) + ' fontes de notícias e de análise') + (a.busca ? ', com busca na internet' : ', sem busca na internet') + '. Fatos, interpretações e dúvidas estão separados; confira as fontes antes de usar um dado.</p>'
      + videoHtml(a) + cap
      + (fontes.length ? '<section class="ag-fontes"><h3>Notícias que deram origem à aula</h3><ul>' + fontes.map((f) => '<li><a href="' + esc(f.url) + '" target="_blank" rel="noopener noreferrer">' + esc(f.nome) + '</a> <small>' + esc(f.em ? dia(Date.parse(f.em)) : '') + '</small></li>').join('') + '</ul></section>' : '')
      + '<div class="cu-fim"><button type="button" class="cu-ir' + (li ? ' feito' : '') + '" data-ag-lida="' + esc(a.id) + '" aria-pressed="' + li + '">' + (li ? 'Aula lida. Desmarcar' : 'Marcar como lida') + '</button></div></div></div></div>';
  }
  const espera = (id, msg, botao) => '<div class="ca-root de-editorial cu-raiz" role="region" aria-label="Aula de geopolítica"><div class="ca-corpo"><div class="cu cu-cap" data-ag-espera="' + esc(id) + '"' + (botao ? '' : ' aria-busy="true"') + '><button type="button" class="cu-volta" data-dt397-view="aul">Todas as aulas</button><section><p>' + msg + '</p>' + (botao ? '<button type="button" class="cu-ir" data-ag-abrir-de-novo="' + esc(id) + '">Tentar de novo</button>' : '') + '</section></div></div></div>';
  /** Aula aberta (vista "geo"). Ainda não chegou: aviso, e troca sozinha quando chegar. */
  function tela() {
    const id = aberta(); if (!id) return '';
    w.setTimeout?.(conferirVideos, 0); if (E.aulas.has(id)) return telaAula(E.aulas.get(id));
    buscarAula(id).then((a) => { trocar(id, telaAula(a)); conferirVideos(); }, () => trocar(id, espera(id, 'Não consegui abrir a aula. Confira a internet e tente de novo.', true)));
    return espera(id, 'Abrindo a aula…', false);
  }
  function trocar(id, h) { w.document?.querySelectorAll?.('[data-ag-espera="' + id + '"]').forEach((e) => { const r = e.closest('.cu-raiz') || e; r.outerHTML = h; }); }
  function abrir(id) {
    ls.set(K_ABERTA, id);
    try { if (typeof ESV !== 'undefined') ESV = 'geo'; if (typeof tab !== 'undefined') tab = 'estudos'; if (typeof render === 'function') render(); w.scrollTo?.(0, 0); } catch {} // eslint-disable-line no-undef
  }
  function marcarLida(id) {
    const l = lidas(); if (l[id]) delete l[id]; else l[id] = Date.now(); ls.set(K_LIDAS, l);
    const b = w.document?.querySelector?.('[data-ag-lida="' + id + '"]'); if (b) { const on = !!l[id]; b.classList.toggle('feito', on); b.setAttribute('aria-pressed', String(on)); b.textContent = on ? 'Aula lida. Desmarcar' : 'Marcar como lida'; }
  }

  const CSS = '<style id="ag1806-css">.ag-video{margin:2px 0 16px}.ag-video .va-convite{width:100%}.ag-wrap{display:grid;gap:12px;margin:4px 0 20px;min-width:0}.ag-wrap .ag-sub{margin:0;font-size:14px;line-height:1.45;color:var(--gf-tx2,#b8b8b4)}'
    + '.ag-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:10px}@media(min-width:760px){.ag-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}}'
    + '.ag-card{display:grid;gap:6px;align-content:start;text-align:left;min-height:44px;padding:14px 16px;border-radius:16px;border:1px solid var(--gf-bd,rgba(148,163,184,.25));background:var(--gf-l1,rgba(255,255,255,.04));color:var(--gf-tx,#f3f2ee);font:inherit;cursor:pointer;min-width:0}'
    + '.ag-card:focus-visible{outline:2px solid var(--gf-ac,#f3f2ee);outline-offset:2px}.ag-card small{font-size:12px;color:var(--gf-tx2,#b8b8b4);font-variant-numeric:tabular-nums}.ag-card b{font-size:15px;line-height:1.3}'
    + '.ag-card span{font-size:13px;line-height:1.4;color:var(--gf-tx2,#b8b8b4);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.ag-card em{justify-self:start;font-style:normal;font-size:12px;font-weight:600;padding:2px 8px;border-radius:999px;border:1px solid var(--gf-bd,rgba(148,163,184,.25));color:var(--gf-tx2,#b8b8b4)}'
    + '.ag-mais{justify-self:start;min-height:40px;padding:0 14px;border-radius:10px;border:1px solid var(--gf-bd,rgba(148,163,184,.25));background:none;color:var(--gf-tx,#f3f2ee);font:inherit;cursor:pointer}.ag-vazio{margin:0;font-size:14px;color:var(--gf-tx2,#b8b8b4)}'
    /* As regras gerais de botão e de faixa rolável do celular (#app#app) deixavam o cartão numa linha só, cortado. */
    + 'html:root body #app#app .ag-wrap{width:100%;max-width:100%;overflow:visible}html:root body #app#app .ag-wrap .ag-grid{display:grid!important;grid-template-columns:minmax(0,1fr)!important;overflow:visible!important;flex-wrap:wrap;width:100%}'
    + '@media(min-width:760px){html:root body #app#app .ag-wrap .ag-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important}}'
    + 'html:root body #app#app .ag-wrap .ag-grid{gap:10px!important}html:root body #app#app .ag-wrap .ag-card{box-sizing:border-box!important;width:100%!important;max-width:100%!important;min-width:0!important;margin:0!important;white-space:normal!important;height:auto!important;min-height:44px!important;flex:none!important;border-radius:16px!important;padding:14px 16px!important;border:1px solid var(--gf-bd,rgba(148,163,184,.25))!important;background:var(--gf-l1,rgba(255,255,255,.04))!important;color:var(--gf-tx,#f3f2ee)!important;text-align:left!important;justify-content:stretch!important;align-items:stretch!important}html:root body #app#app .ag-wrap .ag-card :is(b,span,small){white-space:normal!important;overflow-wrap:anywhere;text-overflow:clip}'
    + 'html:root body #app#app .ag-wrap .fa-cv-head{flex-wrap:wrap;min-width:0;padding-right:2px}html:root body #app#app .ag-wrap{box-sizing:border-box}'
    + '.ag-aula .ag-ia{margin:0}.ag-fontes h3{font-size:18px;margin:0 0 8px}.ag-fontes ul{margin:0;padding-left:20px;display:grid;gap:6px}.ag-fontes a{color:var(--gf-tx,#f3f2ee);text-decoration:underline;text-underline-offset:3px}.ag-fontes small{color:var(--gf-tx2,#b8b8b4)}</style>';

  /* ---------- ligação com o app ---------- */
  if (w.document && w.document.addEventListener && !w.__ag1806) {
    w.__ag1806 = true;
    w.document.addEventListener('click', (e) => {
      const t = e.target?.closest?.('[data-aula-geo],[data-ag-lida],[data-ag-mais],[data-ag-tentar],[data-ag-abrir-de-novo]'); if (!t) return;
      if (t.dataset.aulaGeo) { e.preventDefault(); abrir(t.dataset.aulaGeo); }
      else if (t.dataset.agLida) marcarLida(t.dataset.agLida);
      else if (t.dataset.agMais) { E.todas = !E.todas; repintar(); }
      else if (t.dataset.agTentar) { E.erro = ''; E.lista = null; repintar(); carregarLista(true); }
      else if (t.dataset.agAbrirDeNovo) { const id = t.dataset.agAbrirDeNovo, r = t.closest('.cu-raiz'); if (r) r.outerHTML = espera(id, 'Abrindo a aula…', false); buscarAula(id).then((a) => trocar(id, telaAula(a)), () => trocar(id, espera(id, 'Não consegui abrir a aula. Confira a internet e tente de novo.', true))); }
    });
    /* Vista "geo": a aula ocupa a tela, como o capítulo de um curso. Sem aula escolhida, volta para Aulas. */
    if (typeof vEstudos === 'function') { // eslint-disable-line no-undef
      const original = vEstudos; // eslint-disable-line no-undef
      vEstudos = function () { // eslint-disable-line no-global-assign, no-undef
        if (vista() === 'geo') { const h = tela(); if (h) return '<h1>Estudos</h1>' + h; ESV = 'aul'; } // eslint-disable-line no-undef
        return original.apply(this, arguments);
      };
      if (vista() === 'geo' && typeof render === 'function') try { render(); } catch {} // eslint-disable-line no-undef
    }
  }
  return Object.freeze({ VERSAO, ROTA, secao, secaoHtml, tela, telaAula, abrir, aberta, buscarAula, carregarLista,
    usar(lista, aulas) { E.lista = lista || []; E.em = Date.now(); E.erro = ''; for (const a of aulas || []) E.aulas.set(a.id, a); repintar(); }, get estado() { return E; } });
});
