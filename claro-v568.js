/* v568 — tema claro sem blocos pretos.
   Depois de cada troca de tela, procura fundos escuros (e textos claros) que vieram do tema escuro
   e troca pelos tokens do tema claro. Seleção (.on, ativo, pressionado) vira âmbar claro. Só roda no tema claro. */
(function (root, doc) {
  'use strict';
  if (root.DiarioClaro568) return;
  var visto = new WeakMap(), vtx = new WeakSet();
  var PULA = '.trm,#tf413,#terminal-inicio,img,svg,canvas,video,iframe,picture,#wf-demo-banner,.wf-chat-launcher,#capa,#c561,#splash,.v503-fantasma,[class*="tradingview"],.c561-arte,.jr561-arte,.dt397-cover,.pf-logo,.dl-logo,.cqm-logo,.ta-avatar,.m606-mxc,.m623-fat,.dt962-cart-btn,.dt962-pulso,#netbar,#tape,.tp-player,.tp-chart,[data-noclaro]';
  var SEL = '.on,.active,.ativo,.sel,.pri,[aria-pressed="true"],[aria-current],[aria-selected="true"]';
  function claro() { return doc.documentElement.getAttribute('data-v427-tema') === 'claro'; }
  function lum(c) {
    var m = c && c.match(/[\d.]+/g); if (!m || m.length < 3) return null;
    var a = m.length > 3 ? +m[3] : 1; if (a < 0.5) return null;
    return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255;
  }
  // v1374: 2 fases (leitura pura -> escrita em lote) para eliminar layout thrashing no PC em tema claro
  function passa(raiz) {
    if (!raiz) return;
    var todos = raiz.getElementsByTagName('*');
    var addBg = [], addOn = [], addTx = [];
    for (var i = 0; i < todos.length; i++) {
      var e = todos[i];
      var k = e.className && e.className.baseVal === undefined ? e.className : '';
      if (visto.get(e) === k) continue;
      if (e.matches(PULA) || e.closest(PULA)) { visto.set(e, k); continue; }
      var s = getComputedStyle(e);
      if (s.display === 'none') continue;
      var bg = lum(s.backgroundColor);
      if (bg !== null && bg < 0.32 && !/url\(/.test(s.backgroundImage)) {
        (e.matches(SEL) ? addOn : addBg).push(e);
      } else if (/gradient/.test(s.backgroundImage) && !/url\(/.test(s.backgroundImage) && e.matches('button,a,[role=button],.chip,.btn')) {
        (e.matches(SEL) ? addOn : addBg).push(e);
      } else {
        visto.set(e, k);
      }
      if (!vtx.has(e) && e.firstChild && e.childElementCount <= 3) {
        var tx = false;
        for (var n = e.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && n.nodeValue.trim()) { tx = true; break; }
        if (tx) {
          var l = lum(s.color);
          if (l !== null && l > 0.78) addTx.push(e);
        }
        vtx.add(e);
      }
    }
    for (var a = 0; a < addBg.length; a++) {
      var eb = addBg[a];
      eb.classList.remove('cl568-on'); eb.classList.add('cl568');
      visto.set(eb, eb.className && eb.className.baseVal === undefined ? eb.className : '');
    }
    for (var b = 0; b < addOn.length; b++) {
      var eo = addOn[b];
      eo.classList.remove('cl568'); eo.classList.add('cl568-on');
      visto.set(eo, eo.className && eo.className.baseVal === undefined ? eo.className : '');
    }
    for (var c = 0; c < addTx.length; c++) addTx[c].classList.add('cl568-tx');
  }
  var fila = 0;
  function roda() {
    fila = 0;
    if (!claro()) return;
    passa(doc.getElementById('app'));
    passa(doc.getElementById('dt394-drawer'));
    passa(doc.getElementById('wf-chat-panel'));
    passa(doc.getElementById('v4-bnav'));
  }
  function agenda() {
    if (fila || !claro()) return;
    fila = (root.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); })(roda);
  }
  function gancho() {
    if (typeof root.render0 !== 'function' || root.render0.__cl568) return;
    var prev = root.render0;
    var f = function () { var r = prev.apply(this, arguments); try { if (claro()) agenda(); } catch (e) { /* segue */ } return r; };
    Object.assign(f, prev); f.__cl568 = 1; root.render0 = f; // v1681
  }
  gancho();
  var _gInt = setInterval(function () { gancho(); if (root.render0 && root.render0.__cl568) clearInterval(_gInt); }, 1000);
  // v1374: coalesce mutações no próximo rAF (zero varredura síncrona por nó adicionado)
  // v1723: o que acabou de entrar é clareado antes de pintar. Esperar o quadro seguinte fazia os botões nascerem pretos e clarearem.
  new MutationObserver(function (lista) {
    if (!claro()) return;
    var onde = [];
    for (var i = 0; i < lista.length; i++) {
      var alvo = lista[i].addedNodes && lista[i].addedNodes.length && lista[i].target;
      if (alvo && alvo.isConnected && onde.indexOf(alvo) < 0) onde.push(alvo);
    }
    if (!onde.length) return;
    if (onde.length > 8) passa(doc.getElementById('app'));
    else for (var j = 0; j < onde.length; j++) if (!onde.some(function (o) { return o !== onde[j] && o.contains(onde[j]); })) passa(onde[j]);
    agenda();
  }).observe(doc.getElementById('app') || doc.body, { childList: true, subtree: true });
  new MutationObserver(function () { visto = new WeakMap(); vtx = new WeakSet(); agenda(); }).observe(doc.documentElement, { attributes: true, attributeFilter: ['data-v427-tema'] });
  agenda();
  root.DiarioClaro568 = { roda: roda };
})(window, document);
