/* v1650 — Gráficos proporcionais no PC e linhas suaves.
 *
 * O problema: quase todos os gráficos do app são SVG desenhados num viewBox fixo (ex.: 320×100, 680×200)
 * com width:100% e height:auto. No PC o cartão tem 1.200–1.700 px, então o desenho inteiro cresce 3 a 5×:
 * barras gigantes, rótulos de 30 px e linhas grossas.
 *
 * O que este módulo faz, sem mexer em cada gráfico:
 *  1) Proporção (só em telas ≥ 901 px; o celular não muda): quando o SVG ficaria mais de 1,2× maior que o
 *     desenhado, só a geometria estica na largura (preserveAspectRatio="none") e a altura fica limitada.
 *     Textos, pontos, legendas e etiquetas recebem a escala inversa e ficam no tamanho de letra do app
 *     (≈ 12 px); os traços não engrossam (vector-effect: non-scaling-stroke).
 *  2) Linhas suaves: séries desenhadas como "M … L …" (ou <polyline>) com 4 ou mais pontos em x crescente
 *     viram curva monotônica: passa exatamente por todos os pontos e não cria picos nem vales que não
 *     existem nos dados.
 *
 * Sem rede e sem timers: MutationObserver + ResizeObserver, que rodam antes da pintura (sem pisca).
 * Para um gráfico ficar de fora, marque o SVG (ou um ancestral) com data-gp-off.
 */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioGraficosProporcionais = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
'use strict';

/* ---------- partes puras (testadas em tests/v1650-graficos-proporcionais.test.cjs) ---------- */
const LIMIAR = 1.2;        // acima disso o gráfico está "crescendo" demais
const FONTE_ALVO = 12.5;   // px de letra no PC (padrão do app)
const ESCALA_SEM_TEXTO = 1.25;
const ALTURA_MIN_EIXOS = 170; // gráfico com eixos não fica achatado
const ALTURA_MAX = 460;
const MIN_PONTOS = 4;

const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
const f2 = (v) => { const s = (Math.round(v * 100) / 100).toFixed(2); return s.replace(/\.?0+$/, '') || '0'; };

/** Lê um "d" feito só de M/L (absolutos ou relativos) e Z. Devolve [{pts:[[x,y]…], fechado}] ou null. */
function lerCaminho(d) {
  const s = String(d || '').trim();
  if (!s || /[^MLZmlz0-9eE.,+\-\s]/.test(s)) return null;
  const tk = s.match(/[MLZmlz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g);
  if (!tk) return null;
  const subs = [];
  let cmd = null, atual = null, x = 0, y = 0, i = 0;
  while (i < tk.length) {
    const t = tk[i];
    if (/^[MLZmlz]$/.test(t)) {
      cmd = t; i++;
      if (cmd === 'Z' || cmd === 'z') { if (!atual) return null; atual.fechado = true; if (atual.pts.length) { x = atual.pts[0][0]; y = atual.pts[0][1]; } atual = null; cmd = null; }
      continue;
    }
    if (!cmd || i + 1 >= tk.length || /^[MLZmlz]$/.test(tk[i + 1])) return null;
    const a = Number(t), b = Number(tk[i + 1]); i += 2;
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    const rel = cmd === 'm' || cmd === 'l';
    x = rel ? x + a : a; y = rel ? y + b : b;
    if (cmd === 'M' || cmd === 'm') { atual = { pts: [[x, y]], fechado: false }; subs.push(atual); cmd = cmd === 'M' ? 'L' : 'l'; }
    else { if (!atual) { atual = { pts: [], fechado: false }; subs.push(atual); } atual.pts.push([x, y]); }
  }
  return subs.length ? subs : null;
}

/** Curva monotônica (Fritsch–Butland) para pontos com x estritamente crescente: devolve os trechos "C …". */
function curvaMonotona(p) {
  const n = p.length, dx = [], m = [], t = new Array(n);
  for (let i = 0; i < n - 1; i++) { dx[i] = p[i + 1][0] - p[i][0]; m[i] = (p[i + 1][1] - p[i][1]) / dx[i]; }
  t[0] = m[0]; t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (m[i - 1] * m[i] <= 0) t[i] = 0;
    else { const w1 = 2 * dx[i] + dx[i - 1], w2 = dx[i] + 2 * dx[i - 1]; t[i] = (w1 + w2) / (w1 / m[i - 1] + w2 / m[i]); }
  }
  const segs = [];
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    segs.push('C' + f2(p[i][0] + h) + ',' + f2(p[i][1] + t[i] * h) + ' ' + f2(p[i + 1][0] - h) + ',' + f2(p[i + 1][1] - t[i + 1] * h) + ' ' + f2(p[i + 1][0]) + ',' + f2(p[i + 1][1]));
  }
  return segs;
}
/** Mesma curva para x estritamente decrescente (espelha em x). */
function curvaRun(run) {
  if (run[1][0] > run[0][0]) return curvaMonotona(run);
  const esp = run.map(([x, y]) => [-x, y]);
  return curvaMonotona(esp).map((s) => s.replace(/(^C|\s)(-?[\d.]+),/g, (_, a, xv) => a + f2(-Number(xv)) + ','));
}
/** Quebra os pontos em trechos com x sempre andando no mesmo sentido. */
function trechos(pts) {
  const out = [];
  let cur = [pts[0]], dir = 0;
  for (let i = 1; i < pts.length; i++) {
    const dd = Math.sign(pts[i][0] - pts[i - 1][0]);
    if (dd === 0) { out.push(cur, [pts[i - 1], pts[i]]); cur = [pts[i]]; dir = 0; continue; } // degrau vertical: reto
    if (dir && dd !== dir) { out.push(cur); cur = [pts[i - 1], pts[i]]; dir = dd; continue; }
    cur.push(pts[i]); dir = dd;
  }
  out.push(cur);
  return out.filter((r) => r.length >= 2);
}
/** "d" com as séries suavizadas, ou null quando não há nada para suavizar. */
function suavizarD(d) {
  const subs = lerCaminho(d);
  if (!subs) return null;
  let mudou = false;
  const partes = subs.map((sp) => {
    if (!sp.pts.length) return '';
    let s = 'M' + f2(sp.pts[0][0]) + ',' + f2(sp.pts[0][1]);
    for (const run of trechos(sp.pts)) {
      if (run.length >= MIN_PONTOS && Math.abs(run[1][0] - run[0][0]) > 0) { s += curvaRun(run).join(''); mudou = true; }
      else for (let k = 1; k < run.length; k++) s += 'L' + f2(run[k][0]) + ',' + f2(run[k][1]);
    }
    return s + (sp.fechado ? 'Z' : '');
  });
  return mudou ? partes.join('') : null;
}
/** "points" de <polyline> → "d" suavizado (ou null). */
function suavizarPontos(points) {
  const n = String(points || '').trim().split(/[\s,]+/).map(Number);
  if (n.length < MIN_PONTOS * 2 || n.some((v) => !Number.isFinite(v))) return null;
  let d = '';
  for (let i = 0; i + 1 < n.length; i += 2) d += (i ? 'L' : 'M') + n[i] + ',' + n[i + 1];
  return suavizarD(d);
}

/**
 * Escalas do gráfico no PC.
 * W,H: viewBox · largura: px na tela · fonte: tamanho mediano das letras no desenho (unidades do viewBox)
 * textos: quantos <text> (eixos). Devolve null quando o gráfico não está crescendo demais.
 * st = escala final das letras e pontos · sx/sy = estica da geometria · altura em px.
 */
function escalas({ W, H, largura, fonte = 0, textos = 0 }) {
  if (!(W > 0 && H > 0 && largura > 0)) return null;
  const s = largura / W;
  if (s <= LIMIAR) return null;
  const st = fonte > 0 ? Math.min(s, Math.max(1, FONTE_ALVO / fonte)) : Math.min(s, ESCALA_SEM_TEXTO);
  let altura = H * st;
  if (textos >= 3 && altura < ALTURA_MIN_EIXOS) altura = Math.min(ALTURA_MIN_EIXOS, H * s, altura * 1.8);
  altura = Math.min(altura, ALTURA_MAX);
  if (altura > H * s) altura = H * s; // nunca maior do que já era
  return { sx: s, sy: altura / H, st, altura: Math.round(altura * 10) / 10 };
}

const API = { versao: 1650, lerCaminho, suavizarD, suavizarPontos, curvaMonotona, escalas, LIMIAR, FONTE_ALVO };
const d = w.document;
if (!d || typeof w.MutationObserver !== 'function' || typeof w.matchMedia !== 'function') return API;

/* ---------- DOM ---------- */
const PC = w.matchMedia('(min-width: 901px)');
const FORA = 'button, a, summary, [data-gp-off], defs, marker, symbol, pattern, clipPath, mask';
const INTERNO = 'defs, marker, symbol, pattern, clipPath, mask';
const estado = new WeakMap();
const vistos = new Set();

function css() {
  if (d.getElementById('gp1650-css')) return;
  const s = d.createElement('style');
  s.id = 'gp1650-css';
  s.textContent = 'svg.gp1650 :is(path,line,polyline,polygon,rect,circle,ellipse){vector-effect:non-scaling-stroke}';
  (d.head || d.documentElement).appendChild(s);
}

function viewBox(svg) {
  const v = String(svg.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  return v.length === 4 && v.every(Number.isFinite) ? { x: v[0], y: v[1], W: v[2], H: v[3] } : null;
}
function candidato(svg) {
  if (!svg || svg.namespaceURI !== 'http://www.w3.org/2000/svg' || svg.tagName.toLowerCase() !== 'svg') return false;
  if (svg.ownerSVGElement) return false; // só o SVG de fora
  const vb = viewBox(svg);
  if (!vb || vb.W < 120 || vb.H < 40) return false; // ícones
  if ((svg.getAttribute('preserveAspectRatio') || '') === 'none' && !estado.get(svg)?.aplicado) return false; // já estica de propósito
  if (svg.closest(FORA)) return false;
  return true;
}

/* Desenho que não pode esticar só na largura: quase quadrado, com arcos ou com círculo grande (rosca). */
function redondo(svg, vb) {
  if (vb.H / vb.W >= 0.55) return true;
  if ([...svg.querySelectorAll('path')].some((p) => /[Aa]/.test(p.getAttribute('d') || ''))) return true;
  const lim = 0.25 * Math.min(vb.W, vb.H);
  return [...svg.querySelectorAll('circle')].some((c) => num(c.getAttribute('r')) >= lim);
}
/* Letras no tamanho do app: mediana do font-size de até 8 textos (unidades do viewBox). */
function medirFonte(svg) {
  const ts = [...svg.querySelectorAll('text')].filter((t) => !t.closest(INTERNO));
  const fs = ts.slice(0, 8).map((t) => num(w.getComputedStyle(t).fontSize)).filter((v) => v > 0).sort((a, b) => a - b);
  return { fonte: fs.length ? fs[Math.floor(fs.length / 2)] : 0, textos: ts.length };
}

/* Escala inversa em volta de (x,y), no sistema do próprio elemento (vai no fim da lista de transform). */
function contra(el, x, y, a, b) {
  if (!el.hasAttribute('data-gp-t')) el.setAttribute('data-gp-t', el.getAttribute('transform') || '');
  const orig = el.getAttribute('data-gp-t');
  const rot = /rotate\(\s*[-+]?(90|270)\b/.test(orig);
  const ax = rot ? b : a, by = rot ? a : b;
  el.setAttribute('transform', (orig ? orig + ' ' : '') + 'translate(' + f2(x) + ' ' + f2(y) + ') scale(' + ax.toFixed(4) + ' ' + by.toFixed(4) + ') translate(' + f2(-x) + ' ' + f2(-y) + ')');
}
function ancoraTexto(t) {
  let x = t.getAttribute('x'), y = t.getAttribute('y');
  if (x == null || y == null) { const sp = t.querySelector('tspan[x],tspan[y]'); if (sp) { x = x ?? sp.getAttribute('x'); y = y ?? sp.getAttribute('y'); } }
  return [num(String(x ?? 0).split(/[\s,]+/)[0]), num(String(y ?? 0).split(/[\s,]+/)[0])];
}
function ajustarElemento(el, a, b, textos, fonte) {
  if (el.closest(INTERNO) || el.hasAttribute('data-gp-livre')) return;
  const tag = el.tagName.toLowerCase();
  if (tag === 'text') { const [x, y] = ancoraTexto(el); contra(el, x, y, a, b); return; }
  if (tag === 'circle' || tag === 'ellipse') { contra(el, num(el.getAttribute('cx')), num(el.getAttribute('cy')), a, b); return; }
  if (tag === 'rect') {
    const x = num(el.getAttribute('x')), y = num(el.getAttribute('y')), rw = num(el.getAttribute('width')), rh = num(el.getAttribute('height'));
    if (rw <= 14 && rh <= 14 && rw > 0 && rh > 0 && rw / rh <= 2 && rh / rw <= 2) { contra(el, x + rw / 2, y + rh / 2, a, b); return; } // quadradinho de legenda
    const lim = Math.max(30, (fonte || 10) * 3);
    if (rh > 0 && rh <= lim && textos) {
      const dentro = textos.find((p) => p.pai === el.parentNode && p.x >= x - 2 && p.x <= x + rw + 2 && p.y >= y - 2 && p.y <= y + rh + 2);
      if (dentro) contra(el, dentro.x, dentro.y, a, b); // fundo de etiqueta acompanha o texto
    }
  }
}
function contraEscalar(svg, a, b, fonte) {
  const textos = [...svg.querySelectorAll('text')].filter((t) => !t.closest(INTERNO)).map((t) => { const [x, y] = ancoraTexto(t); return { x, y, pai: t.parentNode }; });
  svg.querySelectorAll('text, circle, ellipse, rect').forEach((el) => ajustarElemento(el, a, b, textos, fonte));
}
function desfazer(svg) {
  const st = estado.get(svg);
  if (!st || !st.aplicado) return;
  svg.querySelectorAll('[data-gp-t]').forEach((el) => { const o = el.getAttribute('data-gp-t'); if (o) el.setAttribute('transform', o); else el.removeAttribute('transform'); el.removeAttribute('data-gp-t'); });
  if (st.uniforme) {
    svg.style.removeProperty('max-width'); if (st.mw) svg.style.setProperty('max-width', st.mw, st.mwPri);
    svg.style.removeProperty('margin-inline'); if (st.mi) svg.style.setProperty('margin-inline', st.mi);
    svg.classList.remove('gp1650u'); st.aplicado = false; st.largura = 0; return;
  }
  if (st.par == null) svg.removeAttribute('preserveAspectRatio'); else svg.setAttribute('preserveAspectRatio', st.par);
  svg.style.removeProperty('height');
  if (st.h) svg.style.setProperty('height', st.h, st.hPri);
  svg.classList.remove('gp1650');
  st.aplicado = false; st.largura = 0;
}
function aplicar(svg, largura, alturaVista) {
  if (!svg.isConnected || !candidato(svg)) return;
  const vb = viewBox(svg);
  let st = estado.get(svg);
  if (!st) { st = { aplicado: false, largura: 0, vb: '' }; estado.set(svg, st); }
  const chave = vb.W + 'x' + vb.H;
  // Rosca/radar já limitado: a largura disponível é a do contêiner, não a do próprio SVG (evita vai e volta).
  if (st.aplicado && st.uniforme) { const pw = svg.parentElement ? svg.parentElement.clientWidth : 0; if (pw > 0) largura = pw; }
  if (!PC.matches || !(largura > 0)) { desfazer(svg); return; }
  if (st.aplicado && Math.abs(st.largura - largura) < 1 && st.vb === chave) return;
  if (!st.aplicado) {
    // Só gráficos que crescem com a largura (altura = largura × H/W). Altura fixa no CSS: o autor decidiu.
    const esperado = largura * vb.H / vb.W;
    if (!(alturaVista > 0) || Math.abs(alturaVista / esperado - 1) > 0.06) return;
  }
  const { fonte, textos } = medirFonte(svg);
  const e = escalas({ W: vb.W, H: vb.H, largura, fonte, textos });
  if (!e) { desfazer(svg); return; }
  if (!st.aplicado) {
    st.par = svg.getAttribute('preserveAspectRatio');
    st.h = svg.style.getPropertyValue('height'); st.hPri = svg.style.getPropertyPriority('height');
    st.mw = svg.style.getPropertyValue('max-width'); st.mwPri = svg.style.getPropertyPriority('max-width');
    st.mi = svg.style.getPropertyValue('margin-inline');
    st.uniforme = redondo(svg, vb);
  }
  if (st.uniforme) {
    // Pizza, rosca, radar, medidor ou desenho quase quadrado: esticar deformaria. Fica com a escala das letras, centralizado.
    svg.style.setProperty('max-width', Math.round(vb.W * e.st) + 'px', 'important');
    svg.style.setProperty('margin-inline', 'auto');
    svg.classList.add('gp1650u');
    st.aplicado = true; st.largura = largura; st.vb = chave;
    return;
  }
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.style.setProperty('height', e.altura + 'px', 'important');
  svg.classList.add('gp1650');
  st.a = e.st / e.sx; st.b = e.st / e.sy; st.fonte = fonte;
  contraEscalar(svg, st.a, st.b, fonte);
  st.aplicado = true; st.largura = largura; st.vb = chave;
}

/* ---------- linhas suaves ---------- */
function suavizar(svg) {
  if (!svg || svg.closest('[data-gp-off], [data-gp-reto]')) return;
  svg.querySelectorAll('path:not([data-gp-d]):not([data-gp-reto])').forEach((p) => {
    if (p.closest(INTERNO)) return;
    const orig = p.getAttribute('d');
    const novo = suavizarD(orig);
    if (!novo) return;
    p.setAttribute('data-gp-d', orig);
    p.setAttribute('d', novo);
  });
  svg.querySelectorAll('polyline:not([data-gp-pl]):not([data-gp-reto])').forEach((pl) => {
    if (pl.closest(INTERNO)) return;
    const dd = suavizarPontos(pl.getAttribute('points'));
    if (!dd) return;
    const p = d.createElementNS('http://www.w3.org/2000/svg', 'path');
    for (const at of pl.attributes) if (at.name !== 'points') p.setAttribute(at.name, at.value);
    if (!p.hasAttribute('fill')) p.setAttribute('fill', 'none');
    p.setAttribute('d', dd);
    p.setAttribute('data-gp-de-polyline', '1');
    pl.setAttribute('data-gp-pl', '1');
    pl.style.setProperty('visibility', 'hidden');
    pl.after(p);
    pl.__gpPath = p;
  });
}
function polylineMudou(pl) {
  const p = pl.__gpPath;
  if (!p || !p.isConnected) return;
  const dd = suavizarPontos(pl.getAttribute('points'));
  if (dd) p.setAttribute('d', dd);
  else { const n = String(pl.getAttribute('points') || '').trim().split(/[\s,]+/).map(Number); let s = ''; for (let i = 0; i + 1 < n.length; i += 2) s += (i ? 'L' : 'M') + n[i] + ',' + n[i + 1]; p.setAttribute('d', s); }
}

/* ---------- observadores ---------- */
const ro = typeof w.ResizeObserver === 'function' ? new w.ResizeObserver((es) => {
  for (const en of es) {
    // getBoundingClientRect (layout já pronto aqui): o contentRect de SVG pode vir do getBBox.
    try { const r = en.target.getBoundingClientRect(); aplicar(en.target, r.width, r.height); } catch (er) { /* um gráfico com erro não derruba os outros */ }
  }
}) : null;

function registrar(svg) {
  if (!svg || !svg.tagName || svg.tagName.toLowerCase() !== 'svg' || svg.ownerSVGElement || svg.closest('[data-gp-off]')) return;
  try { suavizar(svg); } catch (er) { /* segue */ }
  if (!ro || !candidato(svg)) return;
  // Já visto e movido de lugar (ex.: empilhado no crossfade): observa de novo para receber a medida atual.
  if (vistos.has(svg)) { try { ro.unobserve(svg); } catch (er) { /* segue */ } }
  vistos.add(svg);
  ro.observe(svg);
}
function varrer(raiz) {
  if (!raiz || raiz.nodeType !== 1) return;
  if (raiz.tagName && raiz.tagName.toLowerCase() === 'svg') { registrar(raiz); return; }
  if (raiz.ownerSVGElement) { // nó novo dentro de um gráfico (cursor, ponto de hover, etiqueta)
    const svg = raiz.ownerSVGElement.ownerSVGElement || raiz.ownerSVGElement;
    const st = estado.get(svg);
    if (st && st.aplicado) {
      const els = [raiz, ...raiz.querySelectorAll('text, circle, ellipse, rect')];
      els.forEach((el) => /^(text|circle|ellipse|rect)$/i.test(el.tagName) && ajustarElemento(el, st.a, st.b, null, st.fonte));
    }
    return;
  }
  if (raiz.querySelector) raiz.querySelectorAll('svg[viewBox]').forEach(registrar);
}
function limparDesligados() {
  for (const svg of vistos) if (!svg.isConnected) { try { ro && ro.unobserve(svg); } catch (er) { /* segue */ } vistos.delete(svg); }
}

const mo = new w.MutationObserver((ms) => {
  for (const m of ms) {
    if (m.type === 'attributes') {
      const t = m.target;
      if (m.attributeName === 'points' && t.__gpPath) { polylineMudou(t); continue; }
      if (m.attributeName === 'viewBox' && vistos.has(t)) { const st = estado.get(t); if (st) st.largura = 0; const r = t.getBoundingClientRect(); aplicar(t, r.width, r.height); }
      continue;
    }
    m.addedNodes.forEach(varrer);
  }
});

function iniciar() {
  css();
  varrer(d.body);
  mo.observe(d.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['viewBox', 'points'] });
  w.addEventListener('diario:render', limparDesligados);
  const troca = () => { for (const svg of vistos) { if (!svg.isConnected) continue; const st = estado.get(svg); if (st) st.largura = 0; if (!PC.matches) desfazer(svg); else { const r = svg.getBoundingClientRect(); aplicar(svg, r.width, r.height); } } };
  if (typeof PC.addEventListener === 'function') PC.addEventListener('change', troca); else if (typeof PC.addListener === 'function') PC.addListener(troca);
}
if (d.body) iniciar(); else d.addEventListener('DOMContentLoaded', iniciar, { once: true });

return Object.freeze({ ...API, aplicar, desfazer, suavizar, registrar });
});
