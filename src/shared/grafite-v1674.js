/* v1674 — Grafite neutro: tira o âmbar que ficou escrito direto nas camadas antigas.
 * O CSS (grafite-v1674.css) troca os tokens e os componentes comuns. O que ainda sai âmbar porque a cor foi
 * escrita à mão em alguma camada é marcado aqui, a cada render da tela, com data-gf-c/-bg/-bd, e o CSS pinta
 * essas marcas com as cores neutras. Não mexe em layout, em verde/vermelho, em gráficos (canvas/svg) nem
 * no piscar dos tiques. Desliga com localStorage 'diario-grafite' = '0'.
 */
(function (w, d) {
  'use strict';
  if (!w || !d || w.DiarioGrafite) return;
  let ligado = true;
  try { ligado = localStorage.getItem('diario-grafite') !== '0'; } catch { /* padrão ligado */ }
  if (!ligado) { d.documentElement.classList.remove('gf1674'); w.DiarioGrafite = Object.freeze({ ligado: false }); return; }
  d.documentElement.classList.add('gf1674');

  const RGB = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/g;
  /** Âmbar/dourado: vermelho > verde > azul com folga, e saturado o bastante. */
  function ambar(r, g, b) { return r > 120 && r - g > 22 && g - b > 22 && r - b > 70; }
  function analisa(txt) {
    let achou = null;
    for (const m of String(txt || '').matchAll(RGB)) {
      const a = m[4] == null ? 1 : +m[4];
      if (a >= 0.06 && ambar(+m[1], +m[2], +m[3])) { achou = { a }; if (a >= 0.6) return achou; }
    }
    return achou;
  }
  const PULA = 'svg,canvas,img,video,iframe,.tv-lightweight-charts,[data-gf-keep]';
  const vistos = new WeakSet(); // cada elemento é olhado uma vez; render novo só custa os nós novos
  function marca(raiz) {
    if (!raiz) return 0;
    const todos = raiz.querySelectorAll('*');
    let n = 0;
    for (let i = 0; i < todos.length && i < 6000; i++) {
      const el = todos[i];
      if (vistos.has(el)) continue;
      vistos.add(el);
      if (el.closest(PULA)) continue;
      const cs = w.getComputedStyle(el);
      const c = analisa(cs.color) || analisa(cs.webkitTextFillColor);
      if (c) { el.setAttribute('data-gf-c', ''); n++; }
      const bg = analisa(cs.backgroundColor) || analisa(cs.backgroundImage);
      if (bg) { el.setAttribute('data-gf-bg', bg.a >= 0.6 ? 'cheio' : 'veu'); n++; }
      if (cs.borderTopWidth !== '0px' || cs.borderLeftWidth !== '0px') {
        const bd = analisa(cs.borderTopColor) || analisa(cs.borderLeftColor);
        if (bd) { el.setAttribute('data-gf-bd', ''); n++; }
      }
    }
    return n;
  }
  function agora() {
    marca(d.getElementById('app'));
    for (const id of ['hdr', 'dt393-global-head', 'bnav', 'side']) marca(d.getElementById(id));
  }
  // Vários renders no mesmo quadro viram uma varredura só, antes da pintura (sem piscar âmbar).
  let pedido = 0;
  function tudo() { if (pedido) return; pedido = (w.requestAnimationFrame || setTimeout)(() => { pedido = 0; agora(); }); }
  for (const alvo of [w, d]) for (const ev of ['diario:render', 'diario:tela']) alvo.addEventListener(ev, tudo);
  d.addEventListener('DOMContentLoaded', tudo);
  w.DiarioGrafite = Object.freeze({ ligado: true, marca, tudo, agora, ambar, analisa });
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
