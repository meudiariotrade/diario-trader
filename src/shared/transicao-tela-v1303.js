/* v1303 — Transição de tela (pedido do dono do app, inspirado no painel do vídeo de referência).
 * 1) Troca de ABA: os cards entram em cascata (opacidade + 8px de subida), os números grandes contam até o valor
 *    e as barras crescem da esquerda. Só quando a rota muda — atualização de cotação/re-render da mesma aba não anima nada.
 * 2) Troca de TEMA (botão de tema): a tela inteira se dissolve do tema antigo para o novo (View Transitions API;
 *    sem suporte no navegador, troca direto como antes).
 * Regras do CLAUDE.md respeitadas: só transform/opacity (sem reflow forçado, CLS 0), uma vez por troca (nada infinito),
 * `prefers-reduced-motion` desliga tudo, números com tabular-nums e o texto final é sempre o original exato. */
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
  if (/^term\b/.test(rotaNova)) return false; // Terminal: gráfico ocupa a tela, sem cascata
  return true;
}

const CARDS = '.card, .v4-card, .ui-card';
const NUMEROS = '.ui-kpi b, .dt975-ops-pl, .ib1301-k>b, [data-contar]';
const BARRAS = '.dt975-pbar>*, .v4-rbar>*, .v514-bar>*, .ib1301-amp>i, [role=progressbar]>*';
const MAX_CARDS = 10, MAX_NUMEROS = 12, MAX_BARRAS = 24;

const API = { versao: 1303, numeroNoTexto, formatar, quadro, deveAnimar, suave, CARDS, NUMEROS, BARRAS };
const d = w.document;
if (!d || !d.addEventListener || typeof w.matchMedia !== 'function') return API;

const reduzir = () => { try { return w.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

function contar(el, dur = 650) {
  const original = el.textContent;
  const info = numeroNoTexto(original);
  if (!info || info.valor === 0) return;
  let escrito = null;
  const t0 = performance.now();
  const passo = (t) => {
    // a tela foi repintada no meio (cotação nova, troca de aba): para e não mexe mais
    if (!el.isConnected || (escrito !== null && el.textContent !== escrito)) return;
    const q = quadro(info, (t - t0) / dur);
    if (q === null) { el.textContent = original; return; }
    el.textContent = escrito = q;
    w.requestAnimationFrame(passo);
  };
  w.requestAnimationFrame(passo);
}

function entrar(app) {
  const cards = [...app.querySelectorAll(CARDS)].filter((c) => !c.parentElement?.closest(CARDS)).slice(0, MAX_CARDS);
  cards.forEach((c, i) => {
    try { c.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay: i * 45, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' }); } catch (e) { /* navegador sem WAAPI */ }
  });
  [...app.querySelectorAll(NUMEROS)].slice(0, MAX_NUMEROS).forEach((el) => contar(el));
  [...app.querySelectorAll(BARRAS)].slice(0, MAX_BARRAS).forEach((b, i) => {
    try { b.animate([{ transform: 'scaleX(0)', transformOrigin: 'left center' }, { transform: 'scaleX(1)', transformOrigin: 'left center' }], { duration: 520, delay: 120 + i * 20, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' }); } catch (e) { /* segue */ }
  });
}

let rota = null;
d.addEventListener('diario:render', (e) => {
  const nova = String(e?.detail?.route || (typeof tab !== 'undefined' ? tab : '') || '');
  const anterior = rota; rota = nova;
  if (anterior === null) return; // primeira pintura do app: sem cascata (abre direto)
  if (!deveAnimar(anterior, nova, { reduzir: reduzir(), oculto: d.hidden })) return;
  const app = d.querySelector('#app:not(.v503-fantasma)');
  if (app) entrar(app);
});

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

return Object.freeze({ ...API, entrar, contar });
});
