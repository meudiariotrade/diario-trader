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
  if (mesmaSecao(rotaAnterior, rotaNova)) return false;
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

/* v1723: telas que ficam atrás da mesma barra de abas (Trades; Rotina). Trocar entre elas é trocar de aba, não de página:
 * a tela nova entra direto. Antes a tela inteira apagava e voltava, com a barra de abas junto. */
const SECOES = Object.freeze([/^(ops|trades|swing|swbt|opc|opgrade|opfluxo|opcart|dtrpy|ativos|stats|dash|rev|import)$/, /^(dia|regras)$/]);
function mesmaSecao(a, b) {
  const x = String(a || '').split(':')[0], y = String(b || '').split(':')[0];
  return x === y || SECOES.some((r) => r.test(x) && r.test(y));
}

const EASE = 'cubic-bezier(.22,1,.36,1)';
const CARDS = '.card, .v4-card, .ui-card';
const NUMEROS = '.ui-kpi b, .dt975-ops-pl, .ib1301-k>b, [data-contar]';
const BARRAS = '.dt975-pbar>*, .v4-rbar>*, .v514-bar>*, .ib1301-amp>i, [role=progressbar]>*';
const TABLIST_SEL = '[role="tablist"], .m403-primary-tabs, .v4-tabs, .mt1341-subtabs, .jr-subtabs, .rtq-tabs, .mtv-modos, .an830-seg, .dt394-nav-list';
const SHARED_TRIGGERS = '[data-fa-abrir], [data-tech-detail], [data-mt-ev], [data-mtv-ab], [data-jrab], [data-c561]';
const GRAFICOS = 'svg[data-uim-vals], svg.v4-chart, svg.eco-plot, svg.m403-line-chart, svg.dt393-perf-svg, svg.pfsvg, svg.gp-spark, svg.dt966-spark, svg.m409-plot, svg.lvg-svg, svg.dt968-svg, svg.tf413-svg, svg.a691-svg, svg.scr-svg, svg.rd-svg, svg.m606-svg';
const MAX_CARDS = 10, MAX_NUMEROS = 12, MAX_BARRAS = 24, MAX_GRAFICOS = 6;

const API = { versao: 1650, numeroNoTexto, formatar, quadro, deveAnimar, mesmaSecao, direcaoRota, direcaoAba, suave, EASE, CARDS, NUMEROS, BARRAS, GRAFICOS, ORDEM_ROTAS };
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
  estadoRota.set(r, { abertos, selecoes: lerSelecoes(app), em: Date.now() });
  if (estadoRota.size > 20) estadoRota.delete(estadoRota.keys().next().value);
}
function restaurarEstadoRota(r) {
  const st = estadoRota.get(r);
  if (!st) return;
  const app = d.querySelector('#app:not(.v503-fantasma)');
  if (!app) return;
  if (st.selecoes && st.selecoes.length) aplicarSelecoes(app, st.selecoes);
  if (!st.abertos.length) return;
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
    { transform: trDe }, /* v1723: sem opacidade; a aba escura clareava e voltava, parecendo piscar */
    { transform: 'translate3d(0, 0, 0) scale(1)' },
  ], { duration: 200, easing: EASE });
}

/* ---------- listeners integrados ao ciclo de vida do app ---------- */
let rota = null;
d.addEventListener('diario:render', (e) => {
  const nova = String(e?.detail?.route || (typeof tab !== 'undefined' ? tab : '') || '');
  const anterior = rota;
  // v1650: o estado é guardado a cada clique/abertura (abaixo); aqui a tela nova já está desenhada.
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
let resumoTocado = null, resumoEm = 0;
d.addEventListener('click', (e) => { const s = e.target?.closest?.('summary'); if (s) { resumoTocado = s.parentElement; resumoEm = Date.now(); } }, true);
d.addEventListener('toggle', (e) => {
  const det = e.target;
  // v1723: bloco que já estava aberto e voltou num redesenho também avisa 'toggle'; só anima o que a pessoa tocou.
  if (det !== resumoTocado || Date.now() - resumoEm > 500) return;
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

/* ---------- 6) v1650: Crossfade, Skeleton, Morph de expansão e seleções dos gráficos ----------
 * Pedido do dono do app (v1650): troca de ativo/gráfico sem piscar, esqueleto enquanto carrega, morph ao
 * expandir gráficos/cartões/painéis e manter período, indicadores e zoom ao voltar para a tela.
 * Continua só opacity (crossfade) e View Transitions (morph); nada mede layout aqui. */
function ehGrafico(el) {
  if (!el || el.nodeType !== 1 || String(el.tagName).toLowerCase() !== 'svg' || el.ownerSVGElement) return false;
  if (el.classList.contains('mov1650-velho')) return true;
  if (el.closest('[data-gp-off], button, a, summary')) return false;
  const v = String(el.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  return v.length === 4 && v[2] >= 120 && v[3] >= 40;
}
function graficosEm(n) {
  if (!n || n.nodeType !== 1) return [];
  if (ehGrafico(n)) return [n];
  return n.querySelectorAll ? [...n.querySelectorAll('svg[viewBox]')].filter(ehGrafico).slice(0, 4) : [];
}
const RX_CARREGANDO = /^\s*(Carregando|Buscando|Atualizando|Consultando|Calculando|Gerando|Montando)\b/i;
function textoCarregando(n) {
  if (!n) return false;
  if (n.nodeType === 3) return RX_CARREGANDO.test(n.textContent || '');
  if (n.nodeType !== 1) return false;
  const t = (n.textContent || '').trim();
  return t.length <= 160 && RX_CARREGANDO.test(t) && !n.querySelector('svg, canvas, img, table, button, input, select, textarea');
}
const relacionados = (a, b) => a === b || a.contains(b) || b.contains(a);

/* Crossfade: antigo e novo empilhados no mesmo lugar; o antigo some enquanto o novo aparece. */
function empilhar(novo, velho, deOpacidade) {
  const pilha = d.createElement('div');
  pilha.className = 'mov1650-pilha'; // sem data-gp-off: o gráfico novo continua sendo ajustado ao PC
  velho.classList.add('mov1650-velho');
  velho.setAttribute('aria-hidden', 'true');
  velho.setAttribute('data-gp-off', '');
  novo.before(pilha);
  pilha.append(velho, novo);
  rodarAnim(velho, [{ opacity: deOpacidade }, { opacity: 0 }], { duration: 220, easing: EASE, fill: 'forwards' });
  rodarAnim(novo, [{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: EASE });
  w.setTimeout(() => { if (pilha.isConnected && novo.parentNode === pilha) { pilha.replaceWith(novo); moMov.takeRecords(); } else if (velho.isConnected) velho.remove(); }, 260);
}
function crossfade(novo, velho) {
  if (!novo.isConnected || novo.closest('.mov1650-pilha')) return false;
  const deVeu = velho.classList.contains('mov1650-veu');
  if (!deVeu && velho.innerHTML === novo.innerHTML) return false; // mesma imagem: nada a fazer
  velho.classList.remove('mov1650-veu');
  empilhar(novo, velho, deVeu ? 0.38 : 1);
  return true;
}
/* Carregando: o gráfico antigo fica no lugar, apagado, embaixo do aviso, até o novo chegar (máx. 15 s). */
function segurar(alvo, nos, velho) {
  const ficam = nos.filter((n) => n.parentNode === alvo);
  if (!ficam.length || alvo.closest('.mov1650-pilha')) return false;
  const pilha = d.createElement('div');
  pilha.className = 'mov1650-pilha';
  pilha.setAttribute('aria-busy', 'true');
  const lugar = d.createElement('div');
  ficam[0].before(pilha);
  ficam.forEach((n) => lugar.appendChild(n));
  velho.classList.add('mov1650-velho', 'mov1650-veu');
  velho.setAttribute('aria-hidden', 'true');
  velho.setAttribute('data-gp-off', '');
  pilha.append(velho, lugar);
  if (alvo.classList.contains('sk1650')) { alvo.classList.remove('sk1650'); alvo.removeAttribute('aria-busy'); } // o gráfico apagado já faz o papel do esqueleto
  w.setTimeout(() => {
    if (!pilha.isConnected) return;
    velho.remove();
    pilha.replaceWith(...lugar.childNodes);
    moMov.takeRecords();
  }, 15000);
  return true;
}
/* Skeleton: aviso de "Carregando…" vira bloco com barras (e brilho no PC); o texto continua lá para leitores de tela. */
function marcarEsqueleto(el) {
  if (!el || el.nodeType !== 1 || el.id === 'app' || el.classList.contains('sk1650')) return;
  if (/^(SPAN|SMALL|B|EM|I|STRONG)$/.test(el.tagName)) {
    const pai = el.parentElement;
    if (!pai || pai.childElementCount !== 1 || (pai.textContent || '').trim() !== (el.textContent || '').trim()) return;
    el = pai;
  }
  if (!/^(P|DIV|LI|SECTION)$/.test(el.tagName) || el.id === 'app') return;
  if (el.closest('.mov1650-pilha, header, summary, button, nav, [role="tablist"], #dt393-global-head, #v4-bnav') || el.querySelector('.sk1650')) return;
  const acima = el.parentElement ? el.parentElement.closest('.sk1650') : null; // o esqueleto fica no bloco mais justo
  if (acima) { if ((acima.textContent || '').trim() !== (el.textContent || '').trim()) return; acima.classList.remove('sk1650'); acima.removeAttribute('aria-busy'); }
  el.classList.add('sk1650');
  el.setAttribute('aria-busy', 'true');
}
/* Procura avisos "Carregando…" dentro de um bloco novo (só nós de texto, no máximo 3.000). */
function acharAvisos(raiz) {
  if (typeof d.createTreeWalker !== 'function') return;
  const tw = d.createTreeWalker(raiz, 4);
  let n, i = 0;
  while ((n = tw.nextNode()) && i++ < 3000) {
    if (RX_CARREGANDO.test(n.data) && n.parentElement && !n.parentElement.childElementCount && textoCarregando(n.parentElement)) marcarEsqueleto(n.parentElement);
  }
}
function revisarEsqueleto(el) {
  const sk = el && el.nodeType === 1 ? el.closest('.sk1650') : null;
  if (sk && !textoCarregando(sk)) { sk.classList.remove('sk1650'); sk.removeAttribute('aria-busy'); }
}

let trocaRotaEm = 0, abaVista = null;
w.addEventListener('diario:render', () => {
  const t = typeof tab !== 'undefined' ? String(tab) : '';
  if (t !== abaVista) { abaVista = t; trocaRotaEm = Date.now(); }
});

const moMov = new w.MutationObserver((ms) => {
  const removidos = [], novos = [], avisos = [];
  for (const m of ms) {
    if (m.type !== 'childList') continue;
    const alvo = m.target;
    if (!alvo || !alvo.isConnected) continue;
    revisarEsqueleto(alvo);
    for (const n of m.addedNodes) {
      if (textoCarregando(n)) {
        if (n.nodeType === 3) marcarEsqueleto(alvo); else marcarEsqueleto(n);
        avisos.push({ alvo, nos: [...m.addedNodes] });
      } else if (n.nodeType === 1 && n.firstChild) {
        acharAvisos(n);
      }
      graficosEm(n).forEach((g) => novos.push({ g, alvo }));
    }
    if (alvo === d.body || alvo.id === 'app' || alvo.contains(d.querySelector('#app'))) continue; // tela inteira: quem anima é a troca de tela
    for (const n of m.removedNodes) graficosEm(n).forEach((g) => removidos.push({ g, alvo }));
  }
  // Navegador automatizado (testes): sem crossfade, como a troca de tela do app (render pula a View Transition).
  if (removidos.length && !reduzir() && !(w.navigator && w.navigator.webdriver) && Date.now() - trocaRotaEm > 700) {
    let feitos = 0;
    const usados = new Set();
    for (const r of removidos) {
      if (feitos >= 4) break;
      const par = novos.find((x) => !usados.has(x) && x.g.isConnected && relacionados(r.alvo, x.alvo));
      if (par) { usados.add(par); if (crossfade(par.g, r.g)) feitos++; continue; }
      const av = avisos.find((x) => relacionados(r.alvo, x.alvo));
      if (av && segurar(av.alvo, av.nos, r.g)) feitos++;
    }
  }
  // seleções que chegaram depois (gráfico montado por fetch)
  if (pendentes.length) aplicarPendentes();
  moMov.takeRecords(); // as mudanças feitas acima não voltam para cá
});

/* Morph: expandir gráfico, cartão ou painel. Só o cartão muda de tamanho, numa View Transition. */
const MORPH_SEL = '[aria-expanded]:not([aria-haspopup]), [data-cp-expand-map], [data-m403-expand], [data-au361expand], [data-tf413-full], [data-scr-zoom], [data-liv-zoom], [data-liv-zoom-btn], [data-ca-zoom], [data-dt1563-fullscreen]';
const MORPH_FORA = '#dt393-global-head, #v4-bnav, nav, [role="menu"], [role="menubar"], [role="tablist"], .dt394-nav-list, [data-a="theme"], summary, #fab, #fabm';
const MORPH_CAIXA = '.ap-card, .ap-hist-card, .scr1390-cvm, .card, .v4-card, .ui-card, [data-fc], section, article';
const cssEsc = (v) => (w.CSS && typeof w.CSS.escape === 'function' ? w.CSS.escape(v) : String(v).replace(/["\\]/g, '\\$&'));
function chaveDe(el) {
  if (el.id) return '#' + cssEsc(el.id);
  const at = [...el.attributes].find((a) => /^data-/.test(a.name) && a.value.length <= 60);
  return at ? el.tagName.toLowerCase() + '[' + at.name + '="' + cssEsc(at.value) + '"]' : null;
}
let morphando = false, cliqueProprio = false;
d.addEventListener('click', (e) => {
  if (cliqueProprio || morphando || reenviando || e.defaultPrevented) return;
  const bt = e.target?.closest?.(MORPH_SEL);
  if (!bt || bt.closest(MORPH_FORA) || typeof d.startViewTransition !== 'function' || reduzir()) return;
  if ((w.navigator && w.navigator.webdriver) || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  const caixa = bt.closest(MORPH_CAIXA);
  if (!caixa || caixa.id === 'app' || caixa.contains(d.querySelector('#app'))) return;
  const chave = chaveDe(bt);
  e.stopImmediatePropagation(); e.preventDefault();
  morphando = true;
  const raiz = d.documentElement;
  caixa.style.viewTransitionName = 'dt-morph1650';
  raiz.classList.add('dt-morph1650');
  const fim = () => { morphando = false; raiz.classList.remove('dt-morph1650'); d.querySelectorAll('.mov1650-morph').forEach((el) => { el.style.viewTransitionName = ''; el.classList.remove('mov1650-morph'); }); caixa.style.viewTransitionName = ''; };
  const reenviar = () => { cliqueProprio = true; try { bt.click(); } finally { cliqueProprio = false; } };
  try {
    const t = d.startViewTransition(() => new Promise((ok) => {
      caixa.style.viewTransitionName = '';
      reenviar();
      const nova = caixa.isConnected ? caixa : (chave ? d.querySelector(chave)?.closest(MORPH_CAIXA) : null);
      if (nova) { nova.style.viewTransitionName = 'dt-morph1650'; nova.classList.add('mov1650-morph'); }
      w.setTimeout(ok, 60);
    }));
    t.finished.then(fim, fim);
  } catch (er) { fim(); reenviar(); }
}, true);

/* Seleções dos gráficos (período, intervalo, indicador, zoom, escala…) voltam ao reabrir a tela. */
const RX_SEL = /(jan|janela|per|periodo|prazo|tf|interv|range|escala|ind|zoom|graf|serie|modo|horiz)/i;
function chaveSelecao(el) {
  const ats = [...el.attributes].filter((a) => /^data-/.test(a.name) && a.value.length <= 40 && !/^data-(gp|mov|contando|uim)/.test(a.name));
  if (!ats.length || !ats.some((a) => RX_SEL.test(a.name))) return null;
  return el.tagName.toLowerCase() + ats.map((a) => '[' + a.name + '="' + cssEsc(a.value) + '"]').join('');
}
function lerSelecoes(app) {
  const out = [];
  app.querySelectorAll('button[aria-pressed], [role="button"][aria-pressed]').forEach((el) => {
    if (out.length >= 24 || el.closest(MORPH_FORA)) return;
    const k = chaveSelecao(el);
    if (k) out.push({ k, on: el.getAttribute('aria-pressed') === 'true' });
  });
  return out;
}
let pendentes = [], pendentesAte = 0;
/* Guarda depois de cada clique ou gaveta aberta/fechada (o app já atualizou a tela). Se o clique trocou de tela, não guarda. */
function guardarDepois() { const r = rota; if (r) w.setTimeout(() => { if (r === rota) salvarEstadoRota(r); }, 0); }
w.addEventListener('click', guardarDepois);
d.addEventListener('toggle', guardarDepois, true);
function clicarSelecao(app, s) {
  const el = app.querySelector(s.k);
  if (!el) return false;
  if ((el.getAttribute('aria-pressed') === 'true') !== s.on && !el.disabled) { cliqueProprio = true; try { el.click(); } finally { cliqueProprio = false; } }
  return true;
}
function aplicarSelecoes(app, sels) {
  pendentes = sels.filter((s) => !clicarSelecao(app, s));
  pendentesAte = Date.now() + 5000;
}
function aplicarPendentes() {
  if (Date.now() > pendentesAte) { pendentes = []; return; }
  const app = d.querySelector('#app:not(.v503-fantasma)');
  if (app) pendentes = pendentes.filter((s) => !clicarSelecao(app, s));
}

if (d.body) moMov.observe(d.body, { childList: true, subtree: true });
else d.addEventListener('DOMContentLoaded', () => moMov.observe(d.body, { childList: true, subtree: true }), { once: true });

return Object.freeze({ ...API, entrar, contar, desenharGrafico, animarAba, animarElementoCompartilhado, animarMorph, cancelarAtivas, crossfade, segurar, marcarEsqueleto, chaveSelecao });
});
