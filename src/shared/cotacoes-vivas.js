/* v1438 — Cotações vivas no Início e componentes de carregamento compartilhados.
 * 1. Os cards de mercado do Início (Ibovespa, Dólar, S&P 500, Nasdaq, EWZ, Bitcoin) passam a se
 *    atualizar sozinhos, com os mesmos números rolando de quando se puxa a tela para atualizar.
 *    Não faz rede: lê os mesmos caches da barra de cotações (tapeVivo / DiarioMarketData), no ciclo
 *    de desenho que já existe em tape-live.js. Só o texto que mudou é trocado (sem repintar a tela).
 * 2. Destaque discreto de alta/baixa: um véu verde ou vermelho que some em ~1 s (só opacity).
 * 3. Esqueleto com brilho (skeleton shimmer) reutilizável para cards de números ainda sem dado.
 * Respeita prefers-reduced-motion: sem brilho e sem véu; o número troca direto.
 */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioVivo = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
'use strict';

/* ---------- partes puras (testadas) ---------- */
const RX_NUM = /[-−]?\d{1,3}(?:\.\d{3})+(?:,\d+)?|[-−]?\d+(?:,\d+)?/;
/** Primeiro número em formato brasileiro do texto (1.234,56 · 5,7779 · 47.013,68) ou null. */
function numeroBr(txt) {
  const m = String(txt ?? '').match(RX_NUM);
  if (!m) return null;
  const v = Number(m[0].replace('−', '-').replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(v) ? v : null;
}
/** +1 subiu, −1 caiu, 0 igual ou indeterminado. */
function direcao(antes, agora) {
  const a = numeroBr(antes), b = numeroBr(agora);
  if (a == null || b == null || a === b) return 0;
  return b > a ? 1 : -1;
}
/** Lê uma lista de cards {rotulo, valor, tom, detalhe} a partir de um contêiner com .ui-kpi. */
function lerKpis(raiz) {
  return [...raiz.querySelectorAll('.ui-kpi')].map((k) => {
    const b = k.querySelector(':scope > b');
    return {
      rotulo: (k.querySelector(':scope > span')?.textContent || '').trim(),
      valor: b ? (b.getAttribute('data-uim-final') ?? b.textContent).trim() : null,
      tom: b ? b.className : '',
      detalhe: (k.querySelector(':scope > small')?.textContent || '').trim(),
      esqueleto: k.classList.contains('dv-skel'),
    };
  });
}
/** Decide como atualizar: 'nada', 'textos' (mesmos cards, só valores) ou 'trocar' (cards diferentes). */
function plano(antigos, novos) {
  if (!novos.length && !antigos.length) return { modo: 'nada', mudas: [] };
  if (antigos.length !== novos.length || antigos.some((a, i) => a.esqueleto || a.rotulo !== novos[i].rotulo))
    return { modo: 'trocar', mudas: [] };
  const mudas = [];
  novos.forEach((n, i) => {
    const a = antigos[i];
    if (a.valor !== n.valor || a.tom !== n.tom || a.detalhe !== n.detalhe)
      mudas.push({ i, dir: a.valor !== n.valor ? direcao(a.valor, n.valor) : 0 });
  });
  return { modo: mudas.length ? 'textos' : 'nada', mudas };
}
function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
/** Cards-esqueleto com os rótulos reais (o leitor de tela ouve "Carregando cotações"). */
function esqueletoKpis(rotulos) {
  const lista = Array.isArray(rotulos) ? rotulos : Array.from({ length: Math.max(1, +rotulos || 3) }, () => '');
  return '<div class="ui-kpis" aria-busy="true"><span class="dv-sr">Carregando cotações</span>' + lista.map((r) =>
    '<div class="ui-kpi dv-skel" aria-hidden="true"><span>' + esc(r) + '</span><i class="dv-sk dv-sk-v"></i><i class="dv-sk dv-sk-d"></i></div>').join('') + '</div>';
}

const API = { versao: 1444, numeroBr, direcao, plano, esqueletoKpis };
const d = w.document;
if (!d || !d.addEventListener || typeof w.matchMedia !== 'function') return Object.freeze({ ...API, lerKpis });

const reduzir = () => { try { return w.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

const CSS = [
  '.dv-sr{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}',
  /* véu de alta/baixa: pseudo-elemento, só opacity, uma vez */
  ':is(.ui-kpi,.cqr,.ti,.gp-head).dv-up,:is(.ui-kpi,.cqr,.ti,.gp-head).dv-down{position:relative}',
  ':is(.ui-kpi,.cqr,.ti,.gp-head).dv-up::after,:is(.ui-kpi,.cqr,.ti,.gp-head).dv-down::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;opacity:0;animation:dv-veu 1.1s ease-out 1}',
  ':is(.ui-kpi,.cqr,.ti,.gp-head).dv-up::after{background:rgba(16,185,129,.14)}',
  ':is(.ui-kpi,.cqr,.ti,.gp-head).dv-down::after{background:rgba(239,68,68,.14)}',
  '@keyframes dv-veu{0%{opacity:1}100%{opacity:0}}',
  /* esqueleto: blocos neutros nos dois temas; brilho finito (nada infinito no celular) */
  '.dv-sk{display:block;position:relative;overflow:hidden;border-radius:4px;background:rgba(127,127,127,.16)}',
  '.dv-sk-v{height:22px;width:72%;margin:6px 0 8px}',
  '.dv-sk-d{height:12px;width:44%}',
  '.dv-sk::after{content:"";position:absolute;inset:0;transform:translateX(-100%);background:linear-gradient(90deg,transparent,rgba(255,255,255,.22),transparent);animation:dv-brilho 1.3s ease-in-out 6}',
  '@keyframes dv-brilho{100%{transform:translateX(100%)}}',
  '@media (prefers-reduced-motion:reduce){.dv-sk::after,.dv-up::after,.dv-down::after{animation:none!important;opacity:0!important}}',
].join('\n');
function montarCss() {
  if (d.getElementById('dv-css')) return;
  const s = d.createElement('style');
  s.id = 'dv-css';
  s.textContent = CSS;
  (d.head || d.documentElement).appendChild(s);
}

function rotaAtual() {
  try { if (typeof tab !== 'undefined') return tab; } catch (e) { /* segue */ }
  return w.tab || d.body?.dataset?.v4route || '';
}
function destacar(card, dir) {
  if (!dir || reduzir()) return;
  card.classList.remove('dv-up', 'dv-down');
  // reinicia o véu sem reflow forçado: troca a classe no próximo quadro
  w.requestAnimationFrame(() => {
    card.classList.add(dir > 0 ? 'dv-up' : 'dv-down');
    w.setTimeout(() => card.classList.remove('dv-up', 'dv-down'), 1200);
  });
}

let ultimoHtml = '';
/** Atualiza os cards de mercado do Início a partir dos caches locais. Retorna o que fez. */
function atualizarInicio() {
  if (d.hidden || rotaAtual() !== 'home') return 'fora';
  const sec = d.querySelector('#app .v4-home section.v829-kpis');
  const gerar = w.DiarioInicioKpisV1438;
  if (!sec || typeof gerar !== 'function') return 'sem-tela';
  let html = '';
  try { html = String(gerar() || ''); } catch (e) { return 'erro'; }
  if (!html || html === ultimoHtml) return 'igual';
  const tpl = d.createElement('template');
  tpl.innerHTML = html.trim();
  const novo = tpl.content.firstElementChild;
  if (!novo) return 'erro';
  const cardsNovos = lerKpis(novo);
  // Sem nenhum dado novo, preserva o último dado válido na tela (nunca esvazia).
  if (!cardsNovos.some((c) => !c.esqueleto) && sec.querySelector('.ui-kpi:not(.dv-skel)')) { ultimoHtml = html; return 'preservado'; }
  const p = plano(lerKpis(sec), cardsNovos);
  if (p.modo === 'nada') { ultimoHtml = html; return 'igual'; }
  if (p.modo === 'trocar') {
    for (const a of [...sec.attributes]) if (!novo.hasAttribute(a.name)) sec.removeAttribute(a.name);
    for (const a of [...novo.attributes]) if (sec.getAttribute(a.name) !== a.value) sec.setAttribute(a.name, a.value);
    sec.replaceChildren(...novo.childNodes);
    ultimoHtml = html;
    return 'trocado';
  }
  const velhos = sec.querySelectorAll('.ui-kpi'), novos = novo.querySelectorAll('.ui-kpi');
  // Número no meio da rolagem ou da contagem de entrada: tenta de novo no próximo ciclo.
  if (p.mudas.some(({ i }) => { const b = velhos[i].querySelector(':scope > b'); return b && (b.hasAttribute('data-uim-final') || b.hasAttribute('data-contando')); })) return 'ocupado';
  for (const { i, dir } of p.mudas) {
    const card = velhos[i], fonte = novos[i];
    const b = card.querySelector(':scope > b'), nb = fonte.querySelector(':scope > b');
    if (b && nb) {
      if (b.className !== nb.className) b.className = nb.className;
      const txt = nb.textContent;
      if (b.textContent !== txt) b.textContent = txt; // o observador de ui-momentos rola os dígitos
    }
    const s = card.querySelector(':scope > small'), ns = fonte.querySelector(':scope > small');
    if (ns && s) { if (s.textContent !== ns.textContent) s.textContent = ns.textContent; }
    else if (ns) card.appendChild(ns.cloneNode(true));
    else if (s) s.remove();
    destacar(card, dir);
  }
  ultimoHtml = html;
  return 'atualizado';
}

/* v1444: qualquer número que rola no app (fita, Cotações, Terminal, cards) ganha o mesmo véu de alta/baixa. */
const ALVOS_VEU = '.ui-kpi,.cqr,.ti,.gp-head';
function veuNumero(ev) {
  const det = ev && ev.detail;
  const el = det && det.el;
  if (!el || !el.closest || d.hidden) return;
  const alvo = el.closest(ALVOS_VEU);
  if (!alvo) return;
  const c = alvo.classList;
  // Linha já sinalizada pelo próprio app (Binance) ou véu em curso: não sobrepõe.
  if (c.contains('bnc-up') || c.contains('bnc-dn') || c.contains('dv-up') || c.contains('dv-down')) return;
  destacar(alvo, direcao(det.antes, det.agora));
}

montarCss();
d.addEventListener('diario:render', () => { ultimoHtml = ''; });
d.addEventListener('diario:numero', veuNumero);

return Object.freeze({ ...API, lerKpis, atualizarInicio });
});
