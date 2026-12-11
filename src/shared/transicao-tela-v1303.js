/* v1353 — Sistema Unificado de Animações e Transições de Tela (evolução do motor v1303).
 * Implementa as 5 categorias com identidade visual financeira (Bloomberg / TradingView / Liquid Glass):
 *  1) Smooth Page Transitions: fade + deslocamento direcional suave + cascata de cards + contagem de KPIs.
 *  2) SPA Navigation Transitions: zero reload, preservação de estado/filtros por rota, cancelamento limpo de animações,
 *     nunca re-anima em atualizações de cotação na mesma tela.
 *  3) Shared Element Transitions: continuidade visual ao abrir ficha de ativo, detalhes técnicos, eventos e matérias.
 *  4) Morphing Transitions: expansão/recolhimento suave de cards, gavetas (<details>), painéis e submenus.
 *  5) Animated Tab Navigation: destaque direcional suave em abas horizontais e menus verticais + entrada do painel.
 *
 * Regras do CLAUDE.md rigorosamente respeitadas:
 *  - Apenas transform e opacity (GPU-composited, CLS 0, sem reflow forçado, sem polling contínuo, sem loops).
 *  - prefers-reduced-motion desliga todas as animações imediatamente.
 *  - Números preservam tabular-nums e devolvem o texto original exato no final.
 */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioTransicao = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
'use strict';

/* ---------- partes puras (testadas) ---------- */
const RX_NUM = /\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?/; // 1.234.567,89 · 1234 · 12,5

/** Acha o primeiro número em formato brasileiro no texto → {antes, valor, casas, milhar, depois} ou null. */
function numeroNoTexto(txt) {
  const s = String(txt ?? '');
  const m = s.match(RX_NUM);
  if (!m) return null;
  const tok = m[0], casas = tok.includes(',') ? tok.split(',')[1].length : 0;
  const valor = Number(tok.replace(/\./g, '').replace(',', '.'));
  if (!Number.isFinite(valor)) return null;
  return { antes: s.slice(0, m.index), valor, casas, milhar: tok.includes('.') || valor >= 1000, depois: s.slice(m.index + tok.length) };
}
/** Formata o valor intermediário no mesmo formato do original. */
function formatar(v, casas, milhar) {
  return Number(v).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas, useGrouping: !!milhar });
}
const suave = (p) => 1 - Math.pow(1 - Math.min(1, Math.max(0, p)), 3); // ease-out cúbico
/** Texto do quadro `p` (0..1) da contagem. */
function quadro(info, p) {
  if (p >= 1) return null; // o chamador devolve o texto original exato
  return info.antes + formatar(info.valor * suave(p), info.casas, info.milhar) + info.depois;
}
/** Só anima quando a rota muda (não em re-render da mesma tela). */
function deveAnimar(rotaAnterior, rotaNova, ctx = {}) {
  if (!rotaNova || rotaNova === rotaAnterior) return false;
  if (ctx.reduzir || ctx.oculto) return false;
  // v1454: troca de sub-aba dentro da mesma tela (ex.: mercado:cq → mercado:jornal) não é troca de página.
  // Antes refazia o esmaecer da tela inteira, a cascata dos cards e a contagem dos números: era o "piscar".
  if (String(rotaAnterior || '').split(':')[0] === String(rotaNova).split(':')[0]) return false;
  if (/^term\b/.test(rotaNova)) return false; // Terminal: gráfico ocupa a tela, sem cascata
  return true;
}

const ORDEM_ROTAS = Object.freeze({
  home: 0, dia: 1, ops: 2, mercado: 3, analises: 4, estudos: 5,
  carteira: 6, stats: 7, imposto: 8, regras: 9, conta: 10, mais: 11,
});
/** Calcula direção semântica da navegação entre rotas (-1 voltar, +1 avançar, 0 neutro). */
function direcaoRota(anterior, nova) {
  const baseA = String(anterior || '').split(':')[0];
  const baseB = String(nova || '').split(':')[0];
  const ia = ORDEM_ROTAS[baseA], ib = ORDEM_ROTAS[baseB];
  if (ia == null || ib == null || ia === ib) return 0;
  return ib > ia ? 1 : -1;
}
/** Calcula direção entre índices de abas (-1 esquerda/cima, +1 direita/baixo, 0 sem mudança). */
function direcaoAba(antIdx, novoIdx) {
  if (!Number.isFinite(antIdx) || !Number.isFinite(novoIdx) || antIdx === novoIdx) return 0;
  return novoIdx > antIdx ? 1 : -1;
}

const EASE = 'cubic-bezier(.22,1,.36,1)';
const CARDS = '.card, .v4-card, .ui-card';
const NUMEROS = '.ui-kpi b, .dt975-ops-pl, .ib1301-k>b, [data-contar]';
const BARRAS = '.dt975-pbar>*, .v4-rbar>*, .v514-bar>*, .ib1301-amp>i, [role=progressbar]>*';
const TABLIST_SEL = '[role="tablist"], .m403-primary-tabs, .v4-tabs, .mt1341-subtabs, .jr-subtabs, .rtq-tabs, .mtv-modos, .an830-seg, .dt394-nav-list';
const SHARED_TRIGGERS = '[data-fa-abrir], [data-tech-detail], [data-mt-ev], [data-mtv-ab], [data-jrab], [data-c561]';
const GRAFICOS = 'svg[data-uim-vals], svg.v4-chart, svg.eco-plot, svg.m403-line-chart, svg.dt393-perf-svg, svg.pfsvg, svg.gp-spark, svg.dt966-spark, svg.m409-plot, svg.lvg-svg, svg.dt968-svg, svg.tf413-svg, svg.a691-svg, svg.scr-svg, svg.rd-svg, svg.m606-svg';
const MAX_CARDS = 10, MAX_NUMEROS = 12, MAX_BARRAS = 24, MAX_GRAFICOS = 6;

const API = { versao: 1454, numeroNoTexto, formatar, quadro, deveAnimar, direcaoRota, direcaoAba, suave, EASE, CARDS, NUMEROS, BARRAS, GRAFICOS, ORDEM_ROTAS };
const d = w.document;
if (!d || !d.addEventListener || typeof w.matchMedia !== 'function') return API;

const reduzir = () => { try { return w.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

/* ---------- controle de animações ativas (cancelamento limpo em trocas rápidas) ---------- */
const ativas = new Set();
function rodarAnim(el, keyframes, opts) {
  if (!el || typeof el.animate !== 'function' || reduzir()) return null;
  try {
    const a = el.animate(keyframes, opts);
    ativas.add(a);
    const limpa = () => ativas.delete(a);
    a.onfinish = limpa;
    a.oncancel = limpa;
    return a;
  } catch (e) { return null; }
}
function cancelarAtivas() {
  for (const a of ativas) { try { a.cancel(); } catch (e) { /* segue */ } }
  ativas.clear();
}

/* ---------- 1) Smooth Page Transitions + contagem de KPIs ---------- */
function contar(el, dur = 520) {
  // v1438: só número puro (sem filhos), para nunca apagar marcação interna.
  if (!el || el.childElementCount || el.hasAttribute('data-contando') || el.hasAttribute('data-uim-final')) return;
  const original = el.textContent;
  const info = numeroNoTexto(original);
  if (!info || info.valor === 0) return;
  // data-contando avisa ui-momentos (números rolando) e as cotações vivas para não mexerem durante a contagem.
  el.setAttribute('data-contando', original);
  const fim = () => el.removeAttribute('data-contando');
  let escrito = null;
  const t0 = performance.now();
  const passo = (t) => {
    // a tela foi repintada no meio (cotação nova, troca de aba): para e não mexe mais
    if (!el.isConnected || (escrito !== null && el.textContent !== escrito)) { fim(); return; }
    const q = quadro(info, (t - t0) / dur);
    if (q === null) { el.textContent = original; w.setTimeout(fim, 80); return; }
    el.textContent = escrito = q;
    w.requestAnimationFrame(passo);
  };
  w.requestAnimationFrame(passo);
}
/* v1438: gráficos de linha entram desenhando da esquerda para a direita (uma vez por troca de tela).
 * clip-path não mexe no layout (CLS 0); tudo some com prefers-reduced-motion. */
function desenharGrafico(svg, i = 0) {
  rodarAnim(svg, [
    { clipPath: 'inset(0 100% 0 0)', opacity: 0.4 },
    { clipPath: 'inset(0 0 0 0)', opacity: 1 },
  ], { duration: 520, delay: 80 + i * 40, easing: EASE, fill: 'backwards' });
}

function entrar(app, dir = 0) {
  cancelarAtivas();
  // v1454: o esmaecer da página já é feito pela transição de tela do app (View Transition ou dt1325-page-enter).
  // Somar outro esmaecer no #app e a cascata dos cards saindo de opacidade zero fazia a tela piscar duas vezes.
  if (opcoesEntrada.semCascata) { if (!reduzir()) { [...app.querySelectorAll(NUMEROS)].slice(0, MAX_NUMEROS).forEach((el) => contar(el)); [...app.querySelectorAll(GRAFICOS)].slice(0, MAX_GRAFICOS).forEach((g, i) => desenharGrafico(g, i)); } return; }
  // v1373: apenas opacity no #app (sem translate3d no contêiner inteiro para evitar promoção de camada GPU gigante no PC)
  rodarAnim(app, [
    { opacity: 0.35 },
    { opacity: 1 },
  ], { duration: 140, easing: EASE });

  // Telas pesadas com iframe (ex.: TradingView no Técnico) ou tabelas grandes: entrada limpa sem cascata nem contagem rAF
  if (app.querySelector('iframe') || app.querySelectorAll('tr').length > 25) return;

  const cards = [...app.querySelectorAll(CARDS)].filter((c) => !c.parentElement?.closest(CARDS)).slice(0, 6);
  cards.forEach((c, i) => {
    rodarAnim(c, [
      { opacity: 0, transform: 'translateY(6px)' },
      { opacity: 1, transform: 'none' },
    ], { duration: 180, delay: i * 24, easing: EASE, fill: 'backwards' });
  });
  [...app.querySelectorAll(BARRAS)].slice(0, 12).forEach((b, i) => {
    rodarAnim(b, [
      { transform: 'scaleX(0)', transformOrigin: 'left center' },
      { transform: 'scaleX(1)', transformOrigin: 'left center' },
    ], { duration: 280, delay: 40 + i * 14, easing: EASE, fill: 'backwards' });
  });
  if (reduzir()) return;
  // v1438: indicadores principais contam até o valor real (devolvendo o texto exato no fim)
  [...app.querySelectorAll(NUMEROS)].slice(0, MAX_NUMEROS).forEach((el) => contar(el));
  [...app.querySelectorAll(GRAFICOS)].slice(0, MAX_GRAFICOS).forEach((g, i) => desenharGrafico(g, i));
}

const opcoesEntrada = { semCascata: true };

/* ---------- 2) SPA Navigation State Preservation (sem manter múltiplas telas montadas) ---------- */
const estadoRota = new Map();
function salvarEstadoRota(r) {
  if (!r) return;
  const app = d.querySelector('#app:not(.v503-fantasma)');
  if (!app) return;
  const abertos = [...app.querySelectorAll('details[open]')].map((el) => el.id || el.dataset.detKey || el.querySelector('summary')?.textContent?.trim().slice(0, 40)).filter(Boolean).slice(0, 12);
  estadoRota.set(r, { abertos, em: Date.now() });
  if (estadoRota.size > 20) estadoRota.delete(estadoRota.keys().next().value);
}
function restaurarEstadoRota(r) {
  const st = estadoRota.get(r);
  if (!st || !st.abertos.length) return;
  const app = d.querySelector('#app:not(.v503-fantasma)');
  if (!app) return;
  const set = new Set(st.abertos);
  app.querySelectorAll('details').forEach((el) => {
    const k = el.id || el.dataset.detKey || el.querySelector('summary')?.textContent?.trim().slice(0, 40);
    if (k && set.has(k) && !el.open) el.open = true;
  });
}

/* ---------- 3) Shared Element Transitions (continuidade visual ativo/evento/notícia) ---------- */
let ultimoCompartilhado = null;
function animarElementoCompartilhado(alvo) {
  if (!alvo || reduzir()) return;
  rodarAnim(alvo, [
    { opacity: 0.01, transform: 'translate3d(0, 8px, 0) scale(0.982)' },
    { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
  ], { duration: 220, easing: EASE });
}

/* ---------- 4) Morphing Transitions (expansão de cards, painéis e <details>) ---------- */
function animarMorph(el, invertido = false) {
  if (!el || reduzir()) return;
  rodarAnim(el, [
    { opacity: 0.01, transform: invertido ? 'translate3d(0, -6px, 0) scale(0.99)' : 'translate3d(0, 6px, 0) scale(0.988)' },
    { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
  ], { duration: 190, easing: EASE });
}

/* ---------- 5) Animated Tab Navigation (indicador direcional horizontal e vertical) ---------- */
const ultimoIndiceAba = new WeakMap();
function animarAba(lista, btn) {
  if (!lista || !btn || reduzir()) return;
  const botoes = [...lista.querySelectorAll('button, [role="tab"]')];
  const novoIdx = botoes.indexOf(btn);
  if (novoIdx < 0) return;
  const antIdx = ultimoIndiceAba.has(lista) ? ultimoIndiceAba.get(lista) : botoes.findIndex((b) => b !== btn && (b.classList.contains('on') || b.getAttribute('aria-selected') === 'true'));
  ultimoIndiceAba.set(lista, novoIdx);
  const dir = direcaoAba(antIdx, novoIdx);
  const vertical = lista.getAttribute('aria-orientation') === 'vertical' || lista.classList.contains('dt394-nav-list');
  const shift = dir === 0 ? 0 : dir * -12;
  const trDe = vertical ? `translate3d(0, ${shift}px, 0) scale(0.97)` : `translate3d(${shift}px, 0, 0) scale(0.97)`;
  rodarAnim(btn, [
    { opacity: 0.65, transform: trDe },
    { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
  ], { duration: 200, easing: EASE });
}

/* ---------- listeners integrados ao ciclo de vida do app ---------- */
let rota = null;
d.addEventListener('diario:render', (e) => {
  const nova = String(e?.detail?.route || (typeof tab !== 'undefined' ? tab : '') || '');
  const anterior = rota;
  if (anterior && anterior !== nova) salvarEstadoRota(anterior);
  rota = nova;
  if (anterior === null) return; // primeira pintura do app: sem cascata (abre direto)
  if (nova && nova !== anterior) restaurarEstadoRota(nova);
  if (!deveAnimar(anterior, nova, { reduzir: reduzir(), oculto: d.hidden })) return;
  // v1454: com View Transition o conteúdo novo entra um quadro depois deste aviso; espera dois quadros
  // para contar os números da tela nova (e não os da tela que está saindo).
  const ir = () => { const app = d.querySelector('#app:not(.v503-fantasma)'); if (app && rota === nova) entrar(app, direcaoRota(anterior, nova)); };
  if (typeof w.requestAnimationFrame === 'function') w.requestAnimationFrame(() => w.requestAnimationFrame(ir)); else ir();
});

// Clique em abas, sub-abas e elementos compartilhados
d.addEventListener('click', (e) => {
  if (reduzir()) return;
  const tabBtn = e.target?.closest?.('button, [role="tab"]');
  if (tabBtn) {
    const lista = tabBtn.closest(TABLIST_SEL);
    if (lista) animarAba(lista, tabBtn);
  }
  const shared = e.target?.closest?.(SHARED_TRIGGERS);
  if (shared) {
    ultimoCompartilhado = { ts: Date.now(), tipo: shared.dataset.mtEv ? 'mt-ev' : shared.dataset.faAbrir ? 'ficha' : 'det' };
    w.requestAnimationFrame(() => {
      if (!ultimoCompartilhado || Date.now() - ultimoCompartilhado.ts > 400) return;
      const alvo = d.querySelector('#ficha-ativo:not([hidden]), #tech-detail, .mt1341-det, #c561:not([hidden])');
      if (alvo) animarElementoCompartilhado(alvo);
    });
  }
}, true);

// Morph suave ao expandir <details> (gavetas do Jornal, Evidências, Fontes, etc.)
d.addEventListener('toggle', (e) => {
  const det = e.target;
  if (!det || det.tagName !== 'DETAILS' || !det.open || reduzir()) return;
  const corpo = [...det.children].find((ch) => ch.tagName !== 'SUMMARY');
  if (corpo) animarMorph(corpo, true);
}, true);

/* Tema: dissolve da tela inteira. O clique é segurado, a foto da tela antiga é tirada e o mesmo clique
 * é reenviado dentro da transição, então o tema troca pelo caminho original do app. */
let reenviando = false;
d.addEventListener('click', (e) => {
  const bt = e.target.closest?.('[data-a="theme"]');
  if (!bt || reenviando || typeof d.startViewTransition !== 'function' || reduzir()) return;
  e.stopImmediatePropagation(); e.preventDefault();
  try {
    d.startViewTransition(() => new Promise((ok) => {
      reenviando = true;
      try { bt.click(); } finally { reenviando = false; }
      w.setTimeout(ok, 80); // o app aplica a folha do tema claro 30 ms depois do clique
    }));
  } catch (er) { reenviando = true; try { bt.click(); } finally { reenviando = false; } }
}, true);

return Object.freeze({ ...API, entrar, contar, desenharGrafico, animarAba, animarElementoCompartilhado, animarMorph, cancelarAtivas });
});
