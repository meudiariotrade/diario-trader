/* Lote de boot (9 módulos) · SHA256 c8ce64bce978a6ab47e98ebdb68d7c33c982160bdd6a022e516889619a982f56 */
/* === src/shared/ui-base.js === */
/* v828 — Componentes base do redesign (todas as abas menos o Terminal).
 * Só montam HTML com as classes .ui-*; não guardam estado, não fazem rede.
 * Os botões e atributos data-* das telas continuam sendo passados por quem chama,
 * então os handlers existentes seguem funcionando.
 */
(function (root) {
  'use strict';
  if (root.DiarioUI) return;
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  /* Card: { titulo, acao: {rotulo, attrs}, corpo (HTML já seguro), span: 3|4|6|8|9|12, classe } */
  function card(o) {
    o = o || {};
    var span = o.span ? ' ui-s' + o.span : '';
    var acao = o.acao ? '<button type="button" class="ui-act" ' + (o.acao.attrs || '') + '>' + esc(o.acao.rotulo) + '</button>' : '';
    var head = o.titulo ? '<header><h2>' + esc(o.titulo) + '</h2>' + acao + '</header>' : '';
    return '<section class="ui-card' + span + (o.classe ? ' ' + esc(o.classe) : '') + '"' + (o.attrs ? ' ' + o.attrs : '') + '>' + head + (o.corpo || '') + '</section>';
  }
  /* KpiCard: { rotulo, valor, detalhe, tom: 'g'|'r'|'' } — valor e detalhe já formatados. */
  function kpi(o) {
    o = o || {};
    var tom = o.tom === 'g' ? ' class="ui-g"' : o.tom === 'r' ? ' class="ui-r"' : '';
    return '<div class="ui-kpi"><span>' + esc(o.rotulo) + '</span><b' + tom + '>' + esc(o.valor) + '</b>' + (o.detalhe ? '<small>' + esc(o.detalhe) + '</small>' : '') + '</div>';
  }
  function kpis(lista) { return '<div class="ui-kpis">' + (lista || []).map(kpi).join('') + '</div>'; }
  /* StatusBadge: texto + tom 'ok' | 'warn' | 'err' | '' (neutro). */
  function badge(texto, tom) { return '<span class="ui-badge' + (tom ? ' ' + esc(tom) : '') + '">' + esc(texto) + '</span>'; }
  function bento(html) { return '<div class="ui-bento">' + (html || '') + '</div>'; }
  function split(principal, lateral) { return '<div class="ui-split"><div class="ui-main">' + (principal || '') + '</div><aside class="ui-aside">' + (lateral || '') + '</aside></div>'; }
  root.DiarioUI = Object.freeze({ esc: esc, card: card, kpi: kpi, kpis: kpis, badge: badge, bento: bento, split: split });
})(typeof window !== 'undefined' ? window : globalThis);
;
/* === src/shared/ui-momentos.js === */
/* v1033 — Microinterações (inspiradas no UI Moments, MIT · guanmo-ai/ui-moments).
 * Camada só de interface: não faz rede, não guarda dados e não muda as telas.
 * 1. Segurar para confirmar (Encerrar / Excluir)   2. Números rolando nos KPIs
 * 3. Checklist riscando                             4. Puxar para atualizar (celular)
 * 5. Anel de progresso nas exportações              6. Loader discreto nos "Carregando…"
 */
(function () {
  'use strict';
  if (window.DiarioMomentos) return;
  var doc = document;
  var reduz = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  var CSS = [
    /* 1 — segurar para confirmar */
    '.uim-hold{position:relative;overflow:hidden;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;touch-action:manipulation}',
    '.uim-fill{position:absolute;inset:0;transform-origin:left center;transform:scaleX(0);background:rgba(245,158,11,.28);pointer-events:none}',
    '.uim-holding .uim-fill{transform:scaleX(1);transition:transform var(--uim-hold,650ms) linear}',
    '.uim-held{box-shadow:inset 0 0 0 1px #F59E0B}',
    '.uim-toast{position:fixed;left:50%;bottom:calc(88px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:2147483000;background:#181C28;color:#E2E8F0;border:1px solid rgba(255,255,255,.08);border-radius:4px;padding:8px 12px;font-size:13px;pointer-events:none;opacity:0;transition:opacity .15s}',
    '.uim-toast.on{opacity:1}',
    '@media (min-width:761px){.uim-toast{bottom:24px}}',
    /* 2 — números rolando */
    /* v1265: blindado contra estilos de rótulo da tela (ex.: ".ui-kpi span{display:block}") — a coluna 0–9 nunca pode aparecer inteira. */
    '.uim-odw,b .uim-odw,[data-odo] .uim-odw{display:inline-flex!important;align-items:flex-end;white-space:pre;font:inherit;color:inherit;margin:0!important;padding:0!important}',
    '.uim-odw .uim-od{display:inline-block!important;height:1.2em!important;line-height:1.2em!important;overflow:hidden!important;vertical-align:bottom;margin:0!important;padding:0!important;font:inherit;color:inherit}',
    '.uim-odw .uim-ods{display:flex!important;flex-direction:column!important;margin:0!important;padding:0!important;font:inherit;color:inherit;transition:transform .6s cubic-bezier(.2,.8,.2,1)}',
    '.uim-odw .uim-ods>i{display:block!important;font-style:normal;height:1.2em!important;line-height:1.2em!important}',
    '.ui-kpi>b,[data-odo]{font-variant-numeric:tabular-nums}',
    /* 3 — checklist riscando */
    '.gchk input[type=checkbox]+span{background:linear-gradient(currentColor,currentColor) 0 58%/0 1px no-repeat;transition:background-size .35s ease,color .2s}',
    '.gchk input[type=checkbox]:checked+span{background-size:100% 1px;color:#64748B}',
    /* 4 — puxar para atualizar */
    '.uim-ptr{position:fixed;left:50%;top:calc(env(safe-area-inset-top) + 8px);z-index:2147482000;width:32px;height:32px;margin-left:-16px;border-radius:50%;background:#12151E;border:1px solid rgba(255,255,255,.08);display:flex;align-items:center;justify-content:center;opacity:0;transform:translateY(-40px);pointer-events:none}',
    '.uim-ptr svg{width:18px;height:18px;stroke:#64748B;transition:stroke .15s}',
    '.uim-ptr.pronto svg{stroke:#F59E0B}',
    '.uim-ptr.girando svg{stroke:#F59E0B;animation:uim-gira .8s linear infinite}',
    /* 5 — anel de exportação */
    '.uim-dl{position:relative}',
    '.uim-ring{display:inline-block;width:14px;height:14px;margin-left:8px;vertical-align:-2px;border-radius:50%;border:2px solid rgba(245,158,11,.25);border-top-color:#F59E0B;animation:uim-gira .8s linear infinite}',
    /* 6 — loader discreto (sinal indo e voltando) */
    '.uim-loader{display:inline-flex;gap:2px;align-items:flex-end;height:10px;margin-right:8px;vertical-align:-1px}',
    '.uim-loader>i{width:2px;height:100%;background:#F59E0B;border-radius:1px;animation:uim-sinal 1s ease-in-out infinite}',
    '.uim-loader>i:nth-child(2){animation-delay:.15s}.uim-loader>i:nth-child(3){animation-delay:.3s}',
    '@keyframes uim-gira{to{transform:rotate(360deg)}}',
    '@keyframes uim-sinal{0%,100%{transform:scaleY(.3);opacity:.5}50%{transform:scaleY(1);opacity:1}}',
    '@media (prefers-reduced-motion:reduce){.uim-ods,.gchk input+span,.uim-holding .uim-fill{transition:none!important}.uim-ring,.uim-loader>i,.uim-ptr.girando svg{animation:none!important}}'
  ].join('\n');

  function montarCss() {
    if (doc.getElementById('uim-css')) return;
    var s = doc.createElement('style');
    s.id = 'uim-css';
    s.textContent = CSS;
    doc.head.appendChild(s);
  }

  var toastEl = null, toastT = 0;
  function toast(msg) {
    if (!toastEl) { toastEl = doc.createElement('div'); toastEl.className = 'uim-toast'; toastEl.setAttribute('role', 'status'); doc.body.appendChild(toastEl); }
    toastEl.textContent = msg;
    toastEl.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(function () { toastEl.classList.remove('on'); }, 1400);
  }

  /* ---------- 1. Segurar para confirmar ---------- */
  var HOLD_MS = 650;
  var SEL_HOLD = '[data-a="enc"],[data-fx="encerrar"],[data-a="deltrade"],[data-a="delw"],[data-a="delbook"],[data-a="delnote"],[data-hold]';
  /* Excluir regra já tem "Desfazer" (v554): segurar ali só atrapalharia. */
  var SEM_HOLD = '[data-a="delrule"],[data-no-hold],[data-no-hold] *';
  var RE_HOLD = /^(Excluir|Apagar|Encerrar)(\s|$)/i;
  var passando = false, silencioAte = 0, ativo = null;

  function alvoHold(el) {
    var b = el && el.closest ? el.closest('button,[role="button"]') : null;
    if (!b || b.disabled || b.matches(SEM_HOLD)) return null;
    if (b.matches(SEL_HOLD)) return b;
    if (b.closest('#app,#sh') && RE_HOLD.test((b.textContent || '').trim())) return b;
    return null;
  }
  function disparar(b) {
    var original = window.confirm;
    window.confirm = function () { return true; };
    passando = true;
    try {
      /* Excluir trade era em 2 toques (Excluir → Confirmar exclusão); segurar já confirma. */
      if (b.getAttribute('data-a') === 'deltrade') { try { if (typeof delArm !== 'undefined') delArm = 1; } catch (e) {} }
      b.click();
    } finally { passando = false; window.confirm = original; }
  }
  function cancelar() {
    if (!ativo) return;
    clearTimeout(ativo.t);
    ativo.b.classList.remove('uim-holding');
    var f = ativo.b.querySelector(':scope > .uim-fill');
    if (f && !ativo.ok) f.remove();
    ativo = null;
  }
  function iniciarHold(e) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    var b = alvoHold(e.target);
    if (!b) return;
    cancelar();
    b.classList.add('uim-hold');
    if (!b.title) b.title = 'Segure para confirmar';
    var f = doc.createElement('span');
    f.className = 'uim-fill';
    f.setAttribute('aria-hidden', 'true');
    b.appendChild(f);
    b.style.setProperty('--uim-hold', HOLD_MS + 'ms');
    void f.offsetWidth;
    b.classList.add('uim-holding');
    b.addEventListener('pointerleave', cancelar, { once: true });
    ativo = { b: b, ok: false, t: setTimeout(function () {
      if (!ativo || ativo.b !== b) return;
      ativo.ok = true;
      b.classList.remove('uim-holding');
      b.classList.add('uim-held');
      try { navigator.vibrate && navigator.vibrate(15); } catch (er) {}
      silencioAte = Date.now() + 800;
      f.remove();
      ativo = null;
      setTimeout(function () { b.classList.remove('uim-held'); }, 500);
      disparar(b);
    }, HOLD_MS) };
  }
  function cliqueHold(e) {
    if (passando) return;
    var b = alvoHold(e.target);
    if (!b) return;
    if (e.detail === 0) return; /* teclado (Enter/Espaço): segue o fluxo de confirmação que já existia */
    e.preventDefault();
    e.stopImmediatePropagation();
    if (Date.now() > silencioAte) toast('Segure para confirmar');
  }

  /* ---------- 2. Números rolando ---------- */
  /* v1444: além dos cards, rolam os preços da fita, das Cotações do Mercado e do cabeçalho do Terminal. */
  var SEL_ODO = '.ui-kpi>b,.dt975-ops-pl,[data-odo],#tape .ti-px,#cotbox .cqr .cqp>b,#cotbox .cqr .cqv,#v421-gp .gp-px';
  var ultimos = new Map(), animando = new WeakSet();
  function limparOdo(el) {
    var final = el.getAttribute('data-uim-final');
    if (final != null) { el.textContent = final; el.removeAttribute('data-uim-final'); }
  }
  function chaveOdo(el) {
    if (el.dataset.odo) return 'o:' + el.dataset.odo;
    if (el.classList.contains('dt975-ops-pl')) return 'c:ops-pl';
    if (el.classList.contains('ti-px')) {
      var ti = el.closest('.ti'); if (!ti || !ti.dataset.s) return null;
      var iguais = ti.parentNode ? ti.parentNode.querySelectorAll('.ti[data-s="' + ti.dataset.s + '"]') : [];
      return 't:' + ti.dataset.s + ':' + Array.prototype.indexOf.call(iguais, ti);
    }
    var cq = el.closest('#cotbox .cqr[data-market-symbol]');
    if (cq) return 'q:' + cq.getAttribute('data-market-symbol') + ':' + (el.classList.contains('cqv') ? 'v' : 'p');
    if (el.classList.contains('gp-px')) {
      var tk = el.parentNode && el.parentNode.querySelector('.gp-tk');
      return tk ? 'g:' + tk.textContent.trim() : null;
    }
    var k = el.closest('.ui-kpi');
    var r = k && k.querySelector('span');
    return r ? 'k:' + (window.tab || '') + ':' + r.textContent.trim() : null;
  }
  function rolar(el, antes, agora) {
    if (reduz || !/\d/.test(agora) || antes.length > 24 || agora.length > 24) return;
    var a = antes.split('').reverse(), n = agora.split('');
    el.setAttribute('data-uim-final', agora);
    var frag = doc.createElement('span'), pares = [];
    frag.className = 'uim-odw';
    n.forEach(function (ch, i) {
      if (!/\d/.test(ch)) { frag.appendChild(doc.createTextNode(ch)); return; }
      var ant = a[n.length - 1 - i];
      var de = /\d/.test(ant || '') ? +ant : 0;
      if (de === +ch) { frag.appendChild(doc.createTextNode(ch)); return; }
      var w = doc.createElement('span'); w.className = 'uim-od'; w.setAttribute('aria-hidden', 'true');
      var s = doc.createElement('span'); s.className = 'uim-ods';
      for (var d = 0; d < 10; d++) { var x = doc.createElement('i'); x.textContent = d; s.appendChild(x); }
      s.style.transform = 'translateY(' + (-1.2 * de) + 'em)';
      w.appendChild(s); frag.appendChild(w); pares.push([s, +ch]);
    });
    if (!pares.length) return;
    el.textContent = '';
    el.appendChild(frag);
    animando.add(el);
    requestAnimationFrame(function () { requestAnimationFrame(function () {
      pares.forEach(function (p) { p[0].style.transform = 'translateY(' + (-1.2 * p[1]) + 'em)'; });
    }); });
    setTimeout(function () {
      animando.delete(el);
      if (el.isConnected) limparOdo(el);
      /* Se a tela foi redesenhada copiando o nó no meio da animação, devolve o número limpo. */
      doc.querySelectorAll('[data-uim-final]').forEach(function (x) { if (!animando.has(x)) limparOdo(x); });
    }, 700);
  }
  function verOdo(el) {
    if (el.hasAttribute('data-uim-final')) { if (!animando.has(el)) limparOdo(el); return; }
    var k = chaveOdo(el); if (!k) return;
    /* v1438: durante a contagem de entrada (transicao-tela) só guarda o valor final, sem rolar. */
    var contando = el.getAttribute('data-contando');
    if (contando != null) { ultimos.set(k, contando.trim()); return; }
    var agora = (el.textContent || '').trim(), antes = ultimos.get(k);
    ultimos.set(k, agora);
    if (antes == null || antes === agora) return;
    /* v1444: avisa quem destaca alta/baixa (cotacoes-vivas.js); só rola texto puro, sem marcação interna. */
    try { doc.dispatchEvent(new CustomEvent('diario:numero', { detail: { el: el, antes: antes, agora: agora } })); } catch (e) {}
    if (el.childElementCount === 0) rolar(el, antes, agora);
  }

  /* ---------- 4. Puxar para atualizar (só toque) ---------- */
  var ptr = null, toque = null, LIMIAR = 72;
  function indicador() {
    if (ptr) return ptr;
    ptr = doc.createElement('div');
    ptr.className = 'uim-ptr';
    ptr.setAttribute('aria-hidden', 'true');
    ptr.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>';
    doc.body.appendChild(ptr);
    return ptr;
  }
  function noTopo(t) {
    if ((window.scrollY || doc.documentElement.scrollTop || 0) > 0) return false;
    for (var n = t; n && n !== doc.body; n = n.parentElement) {
      if (n.scrollTop > 0) return false;
    }
    return true;
  }
  function bloqueado(t) {
    return !!(t.closest && t.closest('#sh .ov,#sh .sh,dialog,.wf-chat-panel,input,textarea,select,canvas,iframe,[data-no-ptr],.trp,.trbar')) ||
      !!doc.querySelector('#sh .ov,dialog[open],.wf-chat-panel:not([hidden]),#mdr2');
  }
  function botaoAtualizar() {
    var bs = doc.querySelectorAll('#app button');
    for (var i = 0; i < bs.length; i++) {
      var b = bs[i];
      if (!b.disabled && b.offsetParent && /^(↻\s*)?Atualizar(\s|$)/i.test((b.textContent || '').trim())) return b;
    }
    return null;
  }
  function tStart(e) {
    if (e.touches.length !== 1 || bloqueado(e.target) || !noTopo(e.target)) { toque = null; return; }
    toque = { y: e.touches[0].clientY, x: e.touches[0].clientX, dy: 0 };
  }
  function tMove(e) {
    if (!toque) return;
    var dy = e.touches[0].clientY - toque.y, dx = Math.abs(e.touches[0].clientX - toque.x);
    if (dy <= 0 || dx > dy) { if (toque.dy) esconderPtr(); toque.dy = 0; if (dy < -4) toque = null; return; }
    toque.dy = dy;
    var p = indicador(), k = Math.min(dy, LIMIAR * 1.4);
    p.style.transition = 'none';
    p.style.opacity = String(Math.min(1, dy / LIMIAR));
    p.style.transform = 'translateY(' + (k * 0.6) + 'px) rotate(' + (k * 3) + 'deg)';
    p.classList.toggle('pronto', dy >= LIMIAR);
  }
  function esconderPtr() {
    if (!ptr) return;
    ptr.style.transition = 'transform .2s, opacity .2s';
    ptr.style.opacity = '0';
    ptr.style.transform = 'translateY(-40px)';
    ptr.classList.remove('pronto', 'girando');
  }
  function tEnd(e) {
    if (!toque) return;
    var fim = e && e.changedTouches && e.changedTouches[0];
    var dy = Math.max(toque.dy, fim ? fim.clientY - toque.y : 0);
    if (fim && Math.abs(fim.clientX - toque.x) > dy) dy = 0;
    toque = null;
    if (dy < LIMIAR) { esconderPtr(); return; }
    var p = indicador();
    p.style.transition = 'transform .2s';
    p.style.transform = 'translateY(' + (LIMIAR * 0.6) + 'px)';
    p.classList.remove('pronto'); p.classList.add('girando');
    try { navigator.vibrate && navigator.vibrate(10); } catch (er) {}
    var b = botaoAtualizar();
    try {
      if (b) b.click();
      else if (typeof render === 'function') render();
      window.dispatchEvent(new CustomEvent('diario:atualizar', { detail: { origem: 'puxar' } }));
    } catch (er) {}
    setTimeout(esconderPtr, 900);
  }

  /* ---------- 5. Anel nas exportações ---------- */
  var RE_EXP = /(Exportar|Baixar|Gerar PDF|^PDF\b|Planilha|\bCSV\b|\bXLSX\b|Relatório em imagem)/i;
  function cliqueExport(e) {
    var b = e.target.closest && e.target.closest('button,a[download]');
    if (!b || b.querySelector('.uim-ring') || !(b.hasAttribute('data-export') || RE_EXP.test((b.textContent || '').trim()))) return;
    if (alvoHold(b)) return;
    var r = doc.createElement('span');
    r.className = 'uim-ring';
    r.setAttribute('aria-hidden', 'true');
    setTimeout(function () { if (b.isConnected) { b.classList.add('uim-dl'); b.setAttribute('aria-busy', 'true'); b.appendChild(r); } }, 0);
    setTimeout(function () { r.remove(); if (b.isConnected) { b.classList.remove('uim-dl'); b.removeAttribute('aria-busy'); } }, 1400);
  }

  /* ---------- 6. Loader nos textos de carregamento ---------- */
  var RE_CARREGA = /^(Carregando|Buscando|Atualizando|Preparando|Gerando|Consultando|Áurea (está|encaminhou))\b.*(…|\.\.\.)$/;
  function verLoader(el) {
    if (el.firstElementChild && el.firstElementChild.classList.contains('uim-loader')) return;
    var tn = el.firstChild;
    while (tn && tn.nodeType === 3 && !tn.nodeValue.trim()) tn = tn.nextSibling;
    if (!tn || tn.nodeType !== 3) return; /* só quem tem o texto direto, para não duplicar no pai */
    var t = (el.textContent || '').trim();
    if (!RE_CARREGA.test(t) || el.children.length > 1 || t.length > 120) return;
    var l = doc.createElement('span');
    l.className = 'uim-loader';
    l.setAttribute('aria-hidden', 'true');
    l.innerHTML = '<i></i><i></i><i></i>';
    el.insertBefore(l, el.firstChild);
  }

  /* ---------- Observador único (só nós adicionados) ---------- */
  var fila = new Set(), agendado = false;
  function processar() {
    agendado = false;
    if (doc.hidden) { fila.clear(); return; }
    fila.forEach(function (n) {
      if (!n.isConnected || n.nodeType !== 1) return;
      if (n.matches(SEL_ODO)) verOdo(n);
      n.querySelectorAll && n.querySelectorAll(SEL_ODO).forEach(verOdo);
      var cands = [n].concat(Array.prototype.slice.call(n.querySelectorAll ? n.querySelectorAll('p,small,span,div,b,[role="status"]') : []));
      for (var i = 0; i < cands.length && i < 400; i++) {
        var c = cands[i];
        if (c.childElementCount <= 1 && /^(Carregando|Buscando|Atualizando|Preparando|Gerando|Consultando|Áurea)/.test((c.textContent || '').trim())) verLoader(c);
      }
    });
    fila.clear();
  }
  function observar() {
    var RE_PRE = /^(Carregando|Buscando|Atualizando|Preparando|Gerando|Consultando|Áurea)/;
    new MutationObserver(function (ms) {
      if (doc.hidden) return;
      for (var i = 0; i < ms.length; i++) {
        var m = ms[i];
        if (m.type === 'characterData') {
          var p = m.target.parentElement;
          if (p && ((p.matches && p.matches(SEL_ODO)) || RE_PRE.test((m.target.nodeValue || '').trim()))) fila.add(p);
          continue;
        }
        for (var j = 0; j < m.addedNodes.length; j++) {
          var n = m.addedNodes[j];
          if (n.nodeType === 1 && !(n.classList && (n.classList.contains('uim-od') || n.classList.contains('uim-odw') || n.classList.contains('uim-loader') || n.classList.contains('uim-fill') || n.classList.contains('uim-ring')))) fila.add(n);
          else if (n.nodeType === 3 && n.parentElement) {
            var pe = n.parentElement;
            if ((pe.matches && pe.matches(SEL_ODO)) || RE_PRE.test((n.nodeValue || '').trim())) fila.add(pe);
          }
        }
      }
      if (fila.size && !agendado) { agendado = true; requestAnimationFrame(processar); }
    }).observe(doc.body, { childList: true, subtree: true, characterData: true });
  }

  function iniciar() {
    montarCss();
    window.addEventListener('pointerdown', iniciarHold, true);
    window.addEventListener('pointerup', function () { if (ativo && !ativo.ok) cancelar(); }, true);
    window.addEventListener('pointercancel', cancelar, true);
    window.addEventListener('scroll', function () { if (ativo) cancelar(); }, { passive: true, capture: true });
    window.addEventListener('click', cliqueHold, true);
    doc.addEventListener('click', cliqueExport, true);
    if ('ontouchstart' in window) {
      doc.addEventListener('touchstart', tStart, { passive: true });
      doc.addEventListener('touchmove', tMove, { passive: true });
      doc.addEventListener('touchend', tEnd, { passive: true });
      doc.addEventListener('touchcancel', function () { toque = null; esconderPtr(); }, { passive: true });
    }
    observar();
    doc.querySelectorAll(SEL_ODO).forEach(verOdo);
  }

  window.DiarioMomentos = Object.freeze({ toast: toast, versao: 1 });
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
;
/* === src/shared/cotacoes-vivas.js === */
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
;
/* === src/shared/ui-navegacao.js === */
/* v1034 — Etapa 2: navegação e operações (inspirado no UI Moments / Astryx, MIT).
 * Só interface: não faz rede e não grava dados.
 * 1. Paleta Ctrl+K: grupo "Ações" + setas ↑/↓ na busca global que já existe (dt949)
 * 2. Painel de baixo (#sh): alça e arrastar para baixo para fechar (celular)
 * 3. Arrastar para registrar: Salvar de trade novo no celular
 * 4. Tabelas: ordenar tocando no cabeçalho + 1ª coluna fixa quando rola de lado
 */
(function () {
  'use strict';
  if (window.DiarioNavegacao) return;
  var doc = document;
  var celular = function () { return window.matchMedia && matchMedia('(max-width:760px)').matches; };

  var CSS = [
    /* 1 — paleta */
    '#dt949-busca .uim-cmd{width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 10px;min-height:44px;border:0;border-radius:4px;background:transparent;color:inherit;text-align:left;cursor:pointer;font-size:13.5px}',
    '#dt949-busca .uim-cmd small{color:#64748B;font-size:12px}',
    '#dt949-busca .uim-cmd kbd{font:11px/1 inherit;color:#64748B;border:1px solid rgba(255,255,255,.1);border-radius:4px;padding:3px 5px}',
    '#dt949-busca .uim-cmd:hover,#dt949-busca .uim-sel{background:rgba(245,158,11,.12)!important;outline:0}',
    /* 2 — alça do painel */
    '.uim-grab{display:none}',
    '@media (max-width:760px){.uim-grab{display:block;width:36px;height:4px;border-radius:2px;background:rgba(255,255,255,.18);margin:8px auto 4px;flex-shrink:0}.uim-grab-area{touch-action:pan-x}}',
    /* 3 — arrastar para registrar */
    '.uim-swipe{position:relative;height:48px;border-radius:4px;background:#181C28;border:1px solid rgba(255,255,255,.08);overflow:hidden;-webkit-user-select:none;user-select:none;touch-action:pan-y}',
    '.uim-swipe>span{position:absolute;inset:0 0 0 48px;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:600;color:#64748B;pointer-events:none}',
    '.uim-swipe>.uim-trilho{position:absolute;left:0;top:0;bottom:0;width:0;background:rgba(245,158,11,.18)}',
    '.uim-swipe>button{position:absolute;left:4px;top:4px;width:40px;height:38px;border:0;border-radius:4px;background:#F59E0B;color:#08090D;font-size:18px;font-weight:700;touch-action:none}',
    '.uim-swipe.ok>button{background:#10B981}',
    /* 4 — tabelas */
    'table.uim-ord th.uim-th{cursor:pointer;-webkit-user-select:none;user-select:none;white-space:nowrap}',
    'table.uim-ord th.uim-th::after{content:"";display:inline-block;width:8px;margin-left:4px;color:#64748B;font-size:10px}',
    'table.uim-ord th[aria-sort="ascending"]::after{content:"▲";color:#F59E0B}',
    'table.uim-ord th[aria-sort="descending"]::after{content:"▼";color:#F59E0B}',
    'table.uim-fixa th:first-child,table.uim-fixa td:first-child{position:sticky;left:0;z-index:1;background:var(--ui-card,#12151E);box-shadow:1px 0 0 rgba(255,255,255,.06)}'
  ].join('\n');

  function montarCss() {
    if (doc.getElementById('uim-nav-css')) return;
    var s = doc.createElement('style'); s.id = 'uim-nav-css'; s.textContent = CSS; doc.head.appendChild(s);
  }
  function semAc(v) { return String(v || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function irRota(r) {
    try {
      if (window.DiarioRotas && window.DiarioRotas.navigate) { window.DiarioRotas.navigate(r); return; }
      var b = doc.querySelector('[data-dt393-route="' + r + '"]');
      if (b) { b.click(); return; }
      if (typeof irPara === 'function') { tab = r; irPara(r); }
    } catch (e) {}
  }
  function clicar(sel) { var b = doc.querySelector(sel); if (b) { b.click(); return true; } return false; }

  /* ---------- 1. Paleta de comandos ---------- */
  var ACOES = [
    ['Novo day trade', 'registrar trade novo operacao day win wdo', function () { clicar('#fabm [data-a="new"][data-tp="D"]'); }],
    ['Novo swing trade', 'registrar swing novo posicao', function () { clicar('#fabm [data-a="new"][data-tp="S"]'); }],
    ['Nova operação com opções', 'registrar opcao opcoes call put novo', function () { clicar('#fabm [data-a="new"][data-tp="O"]'); }],
    ['Perguntar à Áurea', 'aurea ia chat assistente perguntar analisar', function () { clicar('[data-ia-topo]') || clicar('#economista-flutuante .wf-chat-launcher'); }],
    ['Checklist do dia', 'checklist regras rotina pre mercado preparo', function () {
      irRota('dia');
      setTimeout(function () { clicar('[data-rotina-preparo]'); }, 350);
    }],
    ['Importar do Profit', 'importar profit csv relatorio ordens', function () { irRota('import'); }]
  ];
  function acoesPara(q) {
    q = semAc(q).trim();
    if (!q) return ACOES.slice(0, 4);
    var t = q.split(/\s+/);
    return ACOES.filter(function (a) { var s = semAc(a[0] + ' ' + a[1]); return t.every(function (p) { return s.indexOf(p) >= 0; }); });
  }
  function desenharAcoes(dlg) {
    var res = dlg.querySelector('#dt949-res');
    if (!res) return;
    var velho = res.querySelector('[data-uim-acoes]');
    var q = (dlg.querySelector('#dt949-q') || {}).value || '';
    var lista = acoesPara(q);
    var html = lista.length ? '<div class="b-grp">Ações</div>' + lista.map(function (a) {
      return '<button type="button" class="uim-cmd" data-uim-cmd="' + ACOES.indexOf(a) + '"><span>' + esc(a[0]) + '</span><kbd>↵</kbd></button>';
    }).join('') : '';
    if (velho && velho.innerHTML === html) return;
    if (velho) velho.remove();
    if (!html) return;
    var box = doc.createElement('div');
    box.setAttribute('data-uim-acoes', '');
    box.innerHTML = html;
    res.insertBefore(box, res.firstChild);
  }
  function itensPaleta(dlg) { return Array.prototype.slice.call(dlg.querySelectorAll('.uim-cmd,[data-b949-go]')).filter(function (b) { return b.offsetParent; }); }
  function ligarPaleta(dlg) {
    if (dlg.dataset.uimPaleta) return;
    dlg.dataset.uimPaleta = '1';
    var res = dlg.querySelector('#dt949-res');
    if (res) new MutationObserver(function () { desenharAcoes(dlg); }).observe(res, { childList: true });
    dlg.addEventListener('input', function () { setTimeout(function () { desenharAcoes(dlg); }, 0); });
    dlg.addEventListener('click', function (e) {
      var b = e.target.closest('[data-uim-cmd]');
      if (!b) return;
      e.stopPropagation();
      var a = ACOES[+b.dataset.uimCmd];
      dlg.close();
      if (a) setTimeout(a[2], 0);
    }, true);
    dlg.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter') return;
      var itens = itensPaleta(dlg);
      if (!itens.length) return;
      var atual = dlg.querySelector('.uim-sel');
      var i = itens.indexOf(atual);
      if (e.key === 'Enter') {
        if (atual) { e.preventDefault(); e.stopImmediatePropagation(); atual.click(); }
        else if (e.target.id === 'dt949-q' && itens[0] && itens[0].classList.contains('uim-cmd') && !dlg.querySelector('[data-b949-go]')) { e.preventDefault(); e.stopImmediatePropagation(); itens[0].click(); }
        return;
      }
      e.preventDefault();
      if (atual) atual.classList.remove('uim-sel');
      i = e.key === 'ArrowDown' ? (i + 1) % itens.length : (i <= 0 ? itens.length - 1 : i - 1);
      itens[i].classList.add('uim-sel');
      itens[i].scrollIntoView({ block: 'nearest' });
    }, true);
    dlg.addEventListener('input', function () { var s = dlg.querySelector('.uim-sel'); if (s) s.classList.remove('uim-sel'); }, true);
    desenharAcoes(dlg);
  }

  /* ---------- 2. Painel de baixo: alça + arrastar para fechar ---------- */
  var arrasto = null;
  function prepararSheet(sh) {
    if (sh.querySelector(':scope > .uim-grab')) return;
    var g = doc.createElement('div');
    g.className = 'uim-grab';
    g.setAttribute('aria-hidden', 'true');
    sh.insertBefore(g, sh.firstChild);
  }
  function shStart(e) {
    if (!celular() || e.touches.length !== 1) return;
    var sh = e.target.closest && e.target.closest('#sh .sh');
    if (!sh) return;
    var rolo = sh.closest('.ov') || sh;
    if (rolo.scrollTop > 0 || sh.scrollTop > 0 || e.target.closest('input,textarea,select,canvas,[contenteditable],.uim-swipe')) return;
    arrasto = { sh: sh, rolo: rolo, y: e.touches[0].clientY, x: e.touches[0].clientX, dy: 0 };
  }
  function shMove(e) {
    if (!arrasto) return;
    var dy = e.touches[0].clientY - arrasto.y, dx = Math.abs(e.touches[0].clientX - arrasto.x);
    if (arrasto.rolo.scrollTop > 0 || dx > Math.abs(dy) || dy < 0) { if (arrasto.dy) soltar(arrasto.sh); arrasto = dy < -4 || dx > 12 ? null : arrasto; return; }
    arrasto.dy = dy;
    arrasto.sh.style.transition = 'none';
    arrasto.sh.style.transform = 'translateY(' + dy + 'px)';
  }
  function soltar(sh) { sh.style.transition = 'transform .2s ease'; sh.style.transform = ''; }
  function shEnd(e) {
    if (!arrasto) return;
    var a = arrasto; arrasto = null;
    var fim = e.changedTouches && e.changedTouches[0];
    var dy = Math.max(a.dy, fim ? fim.clientY - a.y : 0);
    if (dy > 110) {
      a.sh.style.transition = 'transform .18s ease';
      a.sh.style.transform = 'translateY(100%)';
      setTimeout(function () { if (typeof closeSheet === 'function') closeSheet(); else a.sh.style.transform = ''; }, 160);
    } else soltar(a.sh);
  }

  /* ---------- 3. Arrastar para registrar (trade novo no celular) ---------- */
  function prepararSwipe(btn) {
    if (btn.dataset.uimSwipe || !celular()) return;
    var novo = false;
    try { novo = typeof isNew !== 'undefined' && !!isNew; } catch (er) {}
    if (!novo) return;
    btn.dataset.uimSwipe = '1';
    var trilho = doc.createElement('div');
    trilho.className = 'uim-swipe';
    trilho.setAttribute('role', 'group');
    trilho.innerHTML = '<div class="uim-trilho"></div><span>Arraste para registrar →</span><button type="button" aria-label="Registrar trade (toque duas vezes)">›</button>';
    btn.hidden = true;
    btn.parentNode.insertBefore(trilho, btn);
    var knob = trilho.querySelector('button'), fill = trilho.querySelector('.uim-trilho');
    var x0 = 0, max = 0, cur = 0, ativo = false;
    function por(x) { cur = Math.max(0, Math.min(max, x)); knob.style.transform = 'translateX(' + cur + 'px)'; fill.style.width = (cur + 44) + 'px'; }
    function voltar() { knob.style.transition = fill.style.transition = 'transform .2s, width .2s'; por(0); setTimeout(function () { knob.style.transition = fill.style.transition = ''; }, 220); }
    knob.addEventListener('pointerdown', function (e) {
      ativo = true; x0 = e.clientX - cur; max = trilho.clientWidth - 48;
      knob.setPointerCapture && knob.setPointerCapture(e.pointerId);
    });
    knob.addEventListener('pointermove', function (e) { if (ativo) por(e.clientX - x0); });
    function fim() {
      if (!ativo) return; ativo = false;
      if (cur >= max * 0.9) {
        por(max); trilho.classList.add('ok');
        try { navigator.vibrate && navigator.vibrate(15); } catch (er) {}
        setTimeout(function () {
          btn.click();
          /* Se a validação segurou o formulário aberto, o trilho volta para tentar de novo. */
          setTimeout(function () { if (trilho.isConnected) { trilho.classList.remove('ok'); voltar(); } }, 400);
        }, 120);
      } else voltar();
    }
    knob.addEventListener('pointerup', fim);
    knob.addEventListener('pointercancel', fim);
    /* Acessibilidade: com leitor de tela (toque duplo = clique sem arrasto) registra direto. */
    knob.addEventListener('click', function (e) { if (e.detail === 0) btn.click(); });
  }

  /* ---------- 4. Tabelas ordenáveis + 1ª coluna fixa ---------- */
  function numero(t) {
    t = String(t || '').replace(/[\s ]/g, '');
    if (!t || /^[—–-]$/.test(t)) return null;
    if (!/^[+−-]?(R\$|US\$|\$)?[+−-]?\d[\d.]*(,\d+)?(%|x|pts?|k|mi|bi)?$/i.test(t)) return NaN;
    var neg = /^[+]?(R\$|US\$|\$)?[−-]/.test(t) || /^[−-]/.test(t);
    var v = parseFloat(t.replace(/[^\d,]/g, '').replace(',', '.'));
    return isNaN(v) ? NaN : (neg ? -v : v);
  }
  function ordenar(th) {
    var tabela = th.closest('table'), tb = tabela.tBodies[0];
    if (!tb) return;
    var idx = Array.prototype.indexOf.call(th.parentNode.children, th);
    var dir = th.getAttribute('aria-sort') === 'descending' ? 'ascending' : 'descending';
    tabela.querySelectorAll('th[aria-sort]').forEach(function (x) { x.removeAttribute('aria-sort'); });
    th.setAttribute('aria-sort', dir);
    var linhas = Array.prototype.slice.call(tb.rows).filter(function (r) { return r.cells.length > idx; });
    var vals = linhas.map(function (r) { return (r.cells[idx].textContent || '').trim(); });
    var numerica = vals.filter(function (v) { var n = numero(v); return n !== null && !isNaN(n); }).length >= Math.max(1, vals.filter(function (v) { return numero(v) !== null; }).length * 0.6);
    var sinal = dir === 'ascending' ? 1 : -1;
    linhas.map(function (r, i) { return [r, vals[i], i]; }).sort(function (a, b) {
      if (numerica) {
        var x = numero(a[1]), y = numero(b[1]);
        if (x === null || isNaN(x)) return 1; if (y === null || isNaN(y)) return -1;
        return (x - y) * sinal || a[2] - b[2];
      }
      return a[1].localeCompare(b[1], 'pt-BR', { numeric: true }) * sinal || a[2] - b[2];
    }).forEach(function (p) { tb.appendChild(p[0]); });
  }
  function prepararTabela(t) {
    if (t.dataset.uimTab || t.closest('[data-no-sort],.trp,.trbar,#wf-chat-panel,.v503-fantasma') || !t.tHead || !t.tBodies[0]) return;
    t.dataset.uimTab = '1';
    if (t.tBodies[0].rows.length >= 3) {
      t.classList.add('uim-ord');
      Array.prototype.forEach.call(t.tHead.rows[t.tHead.rows.length - 1].cells, function (th) {
        if (th.tagName !== 'TH' || !(th.textContent || '').trim() || th.colSpan > 1) return;
        th.classList.add('uim-th');
        th.setAttribute('tabindex', '0');
        if (!th.title) th.title = 'Ordenar';
      });
    }
    var w = t.parentElement;
    if (w && w.scrollWidth > w.clientWidth + 4 && t.rows[0] && t.rows[0].cells.length > 3) t.classList.add('uim-fixa');
  }
  function cliqueTabela(e) {
    var th = e.target.closest && e.target.closest('table.uim-ord th.uim-th');
    if (!th || e.target.closest('button,a,input,select,[data-hlp]')) return;
    if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
    if (e.type === 'keydown') e.preventDefault();
    ordenar(th);
  }

  /* ---------- Observador ---------- */
  var agendado = false;
  function varrer() {
    agendado = false;
    var dlg = doc.getElementById('dt949-busca'); if (dlg) ligarPaleta(dlg);
    doc.querySelectorAll('#sh .sh').forEach(prepararSheet);
    doc.querySelectorAll('#sh [data-a="savetrade"]:not([data-uim-swipe])').forEach(prepararSwipe);
    doc.querySelectorAll('#app table:not([data-uim-tab])').forEach(prepararTabela);
  }
  function iniciar() {
    montarCss();
    new MutationObserver(function () { if (!agendado) { agendado = true; requestAnimationFrame(varrer); } })
      .observe(doc.body, { childList: true, subtree: true });
    doc.addEventListener('touchstart', shStart, { passive: true });
    doc.addEventListener('touchmove', shMove, { passive: true });
    doc.addEventListener('touchend', shEnd, { passive: true });
    doc.addEventListener('touchcancel', function () { if (arrasto) { soltar(arrasto.sh); arrasto = null; } }, { passive: true });
    doc.addEventListener('click', cliqueTabela);
    doc.addEventListener('keydown', cliqueTabela);
    varrer();
  }
  window.DiarioNavegacao = Object.freeze({ acoes: function () { return ACOES.map(function (a) { return a[0]; }); }, versao: 1 });
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
;
/* === src/shared/tabelas-alinhadas-v1711.js === */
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
;
/* === src/shared/ui-graficos.js === */
/* v1035 — Etapa 3: gráficos (inspirado no UI Moments / Astryx, MIT).
 * 1. Curva de resultados (svg[data-uim-vals]): passar o dedo/mouse mostra o ponto;
 *    arrastar seleciona um trecho e mostra a variação; "Ampliar" dá zoom no trecho.
 * 2. DiarioGraficos.faixa(plano, fmt): régua S2–R2 com a faixa máxima–mínima e o fechamento
 *    (usada no Plano do pregão WIN/WDO).
 * Só interface: sem rede, sem timers contínuos.
 */
(function () {
  'use strict';
  if (window.DiarioGraficos) return;
  var doc = document, NS = 'http://www.w3.org/2000/svg';

  var CSS = [
    '.uim-brush{position:relative;touch-action:pan-y}',
    '.uim-brush svg{cursor:crosshair}',
    '.uim-tip{position:absolute;top:6px;left:8px;z-index:2;background:#181C28;border:1px solid rgba(255,255,255,.08);border-radius:4px;padding:6px 8px;font-size:12px;color:#E2E8F0;font-variant-numeric:tabular-nums;pointer-events:none;white-space:nowrap}',
    '.uim-tip b.g{color:#10B981}.uim-tip b.r{color:#EF4444}',
    '.uim-gbar{display:flex;gap:4px;justify-content:flex-end;margin-top:4px;min-height:0}',
    '.uim-gbar button{min-height:32px;padding:0 10px;border-radius:4px;border:1px solid rgba(255,255,255,.08);background:#12151E;color:#E2E8F0;font-size:12px}',
    '@media (max-width:760px){.uim-gbar button{min-height:40px}}',
    '.uim-faixa{margin:8px 0 4px}',
    '.uim-faixa svg{width:100%;height:56px;display:block;overflow:visible}',
    '.uim-faixa text{font:10px system-ui,sans-serif;fill:#64748B;font-variant-numeric:tabular-nums}',
    '.uim-faixa .lg{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:11px;color:#64748B;margin-top:2px}',
    '.uim-faixa .lg span{white-space:nowrap}',
    '.uim-faixa .lg i{display:inline-block;width:10px;height:6px;margin-right:4px;vertical-align:middle;border-radius:1px}'
  ].join('\n');
  function montarCss() {
    if (doc.getElementById('uim-graf-css')) return;
    var s = doc.createElement('style'); s.id = 'uim-graf-css'; s.textContent = CSS; doc.head.appendChild(s);
  }
  function brl(v) {
    var s = Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return (v > 0 ? '+' : v < 0 ? '−' : '') + 'R$ ' + s;
  }
  function dm(d) { var p = String(d || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] : d; }
  function el(tag, attrs) { var e = doc.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); return e; }

  /* ---------- 1. Curva com seleção e zoom ---------- */
  function prepararCurva(svg) {
    if (svg.dataset.uimBrush) return;
    var vals = (svg.dataset.uimVals || '').split(',').map(Number), datas = (svg.dataset.uimDatas || '').split(',');
    if (vals.length < 2 || vals.some(isNaN)) return;
    svg.dataset.uimBrush = '1';
    var x0 = +svg.dataset.uimX0 || 5, xw = +svg.dataset.uimXw || 590, y0 = +svg.dataset.uimY0 || 180, yh = +svg.dataset.uimYh || 155;
    var mn = +svg.dataset.uimMin || 0, rg = +svg.dataset.uimRng || 1;
    var n = vals.length, vb = svg.viewBox.baseVal, vbOrig = [vb.x, vb.y, vb.width, vb.height];
    var px = function (i) { return x0 + (i / (n - 1)) * xw; }, py = function (v) { return y0 - ((v - mn) / rg) * yh; };
    var wrap = doc.createElement('div');
    wrap.className = 'uim-brush';
    svg.parentNode.insertBefore(wrap, svg);
    wrap.appendChild(svg);
    var g = el('g', { 'pointer-events': 'none' });
    var faixa = el('rect', { y: 0, height: vbOrig[3], fill: 'rgba(245,158,11,.12)', visibility: 'hidden' });
    var linha = el('line', { y1: 0, y2: vbOrig[3], stroke: '#64748B', 'stroke-width': 1, 'stroke-dasharray': '3 3', 'vector-effect': 'non-scaling-stroke', visibility: 'hidden' });
    var ponto = el('circle', { r: 4, fill: '#F59E0B', visibility: 'hidden', 'vector-effect': 'non-scaling-stroke' });
    g.appendChild(faixa); g.appendChild(linha); g.appendChild(ponto); svg.appendChild(g);
    var tip = doc.createElement('div'); tip.className = 'uim-tip'; tip.hidden = true; tip.setAttribute('aria-live', 'polite');
    wrap.appendChild(tip);
    var bar = doc.createElement('div'); bar.className = 'uim-gbar';
    var bZoom = doc.createElement('button'); bZoom.type = 'button'; bZoom.textContent = 'Ampliar trecho'; bZoom.hidden = true;
    var bTudo = doc.createElement('button'); bTudo.type = 'button'; bTudo.textContent = 'Ver tudo'; bTudo.hidden = true;
    bar.appendChild(bZoom); bar.appendChild(bTudo);
    wrap.insertAdjacentElement('afterend', bar);
    var sel = null, ini = null, arrastou = false, zoom = null;

    function idx(e) {
      var r = svg.getBoundingClientRect(), v = svg.viewBox.baseVal;
      var x = v.x + ((e.clientX - r.left) / r.width) * v.width;
      return Math.max(0, Math.min(n - 1, Math.round(((x - x0) / xw) * (n - 1))));
    }
    function mostrarPonto(i) {
      linha.setAttribute('x1', px(i)); linha.setAttribute('x2', px(i)); linha.setAttribute('visibility', 'visible');
      ponto.setAttribute('cx', px(i)); ponto.setAttribute('cy', py(vals[i])); ponto.setAttribute('visibility', 'visible');
      var d = i ? vals[i] - vals[i - 1] : vals[0];
      tip.innerHTML = 'Trade ' + (i + 1) + ' · ' + dm(datas[i]) + ' · acumulado <b class="' + (vals[i] >= 0 ? 'g' : 'r') + '">' + brl(vals[i]) + '</b> · no trade <b class="' + (d >= 0 ? 'g' : 'r') + '">' + brl(d) + '</b>';
      tip.hidden = false;
    }
    function mostrarSel(a, b) {
      var i = Math.min(a, b), j = Math.max(a, b);
      sel = [i, j];
      faixa.setAttribute('x', px(i)); faixa.setAttribute('width', Math.max(1, px(j) - px(i))); faixa.setAttribute('visibility', 'visible');
      var base = i ? vals[i - 1] : 0, d = vals[j] - base, k = j - i + 1;
      tip.innerHTML = dm(datas[i]) + ' a ' + dm(datas[j]) + ' · ' + k + ' trade' + (k > 1 ? 's' : '') + ' · <b class="' + (d >= 0 ? 'g' : 'r') + '">' + brl(d) + '</b>';
      tip.hidden = false;
      bZoom.hidden = j - i < 1;
    }
    function limpar() {
      sel = null; faixa.setAttribute('visibility', 'hidden'); linha.setAttribute('visibility', 'hidden'); ponto.setAttribute('visibility', 'hidden');
      tip.hidden = true; bZoom.hidden = true;
    }
    svg.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      ini = idx(e); arrastou = false;
      if (e.pointerType === 'mouse') svg.setPointerCapture && svg.setPointerCapture(e.pointerId);
      mostrarPonto(ini);
    });
    svg.addEventListener('pointermove', function (e) {
      var i = idx(e);
      if (ini != null && (e.pointerType === 'mouse' ? e.buttons & 1 : true) && i !== ini) { arrastou = true; linha.setAttribute('visibility', 'hidden'); ponto.setAttribute('visibility', 'hidden'); mostrarSel(ini, i); return; }
      if (ini == null && !sel && e.pointerType === 'mouse') mostrarPonto(i);
    });
    svg.addEventListener('pointerup', function () { if (!arrastou && ini != null) { sel = null; faixa.setAttribute('visibility', 'hidden'); bZoom.hidden = true; } ini = null; });
    svg.addEventListener('pointercancel', function () { ini = null; });
    svg.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse' && ini == null && !sel) limpar(); });
    /* Toque: segurar e arrastar na horizontal seleciona; rolar na vertical continua rolando a página. */
    svg.style.touchAction = 'pan-y';
    bZoom.addEventListener('click', function () {
      if (!sel) return;
      var a = px(sel[0]), b = px(sel[1]), pad = (b - a) * 0.04;
      zoom = [a - pad, b + pad];
      svg.setAttribute('viewBox', (a - pad) + ' ' + vbOrig[1] + ' ' + (b - a + 2 * pad) + ' ' + vbOrig[3]);
      bTudo.hidden = false; bZoom.hidden = true;
    });
    bTudo.addEventListener('click', function () {
      zoom = null; svg.setAttribute('viewBox', vbOrig.join(' ')); bTudo.hidden = true; limpar();
    });
  }

  /* ---------- 2. Régua de faixa x pivôs ---------- */
  function faixa(o, fmt) {
    try {
      if (!o || ![o.S2, o.S1, o.P, o.R1, o.R2, o.H, o.L, o.C].every(function (v) { return typeof v === 'number' && isFinite(v); })) return '';
      fmt = typeof fmt === 'function' ? fmt : function (v) { return v.toLocaleString('pt-BR'); };
      var lo = Math.min(o.S2, o.L), hi = Math.max(o.R2, o.H), W = 300, pad = 8;
      if (!(hi > lo)) return '';
      var X = function (v) { return (pad + ((v - lo) / (hi - lo)) * (W - 2 * pad)).toFixed(1); };
      var niv = [['S2', o.S2, '#10B981'], ['S1', o.S1, '#10B981'], ['P', o.P, '#E2E8F0'], ['R1', o.R1, '#EF4444'], ['R2', o.R2, '#EF4444']];
      var s = '<svg viewBox="0 0 ' + W + ' 56" preserveAspectRatio="none" role="img" aria-label="Faixa do pregão de referência: mínima ' + fmt(o.L) + ', máxima ' + fmt(o.H) + ', fechamento ' + fmt(o.C) + ', entre S2 ' + fmt(o.S2) + ' e R2 ' + fmt(o.R2) + '">';
      s += '<line x1="' + pad + '" x2="' + (W - pad) + '" y1="22" y2="22" stroke="rgba(255,255,255,.12)" stroke-width="2"/>';
      s += '<rect x="' + X(o.L) + '" width="' + Math.max(1, X(o.H) - X(o.L)).toFixed(1) + '" y="17" height="10" rx="1" fill="rgba(245,158,11,.35)"/>';
      niv.forEach(function (n) {
        s += '<line x1="' + X(n[1]) + '" x2="' + X(n[1]) + '" y1="12" y2="32" stroke="' + n[2] + '" stroke-width="1.5"/>';
        s += '<text x="' + X(n[1]) + '" y="44" text-anchor="middle">' + n[0] + '</text>';
      });
      s += '<path d="M' + X(o.C) + ' 10 l-4 -6 h8 z" fill="#F59E0B"/>';
      s += '</svg>';
      return '<div class="uim-faixa">' + s + '<div class="lg"><span><i style="background:rgba(245,158,11,.35)"></i>Mín. ' + fmt(o.L) + ' – Máx. ' + fmt(o.H) + '</span><span><i style="background:#F59E0B;width:6px"></i>Fech. ' + fmt(o.C) + '</span></div></div>';
    } catch (e) { return ''; }
  }

  var agendado = false;
  function varrer() { agendado = false; doc.querySelectorAll('svg[data-uim-vals]:not([data-uim-brush])').forEach(prepararCurva); }
  function iniciar() {
    montarCss();
    new MutationObserver(function () { if (!agendado) { agendado = true; requestAnimationFrame(varrer); } }).observe(doc.body, { childList: true, subtree: true });
    varrer();
  }
  window.DiarioGraficos = Object.freeze({ faixa: faixa, versao: 1 });
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
;
/* === src/shared/ui-rotina.js === */
/* v1036 — Etapa 4: Meu dia, Estudos e Inglês (inspirado no UI Moments, MIT).
 * 1. Régua com marcas (Notch Slider): sliders 0–10 (ex.: Nota do dia) ganham marcas e o valor ao lado.
 * 2. Botão giratório com cliques (Detent Dial): "Máx. de trades" — girar, rolar o mouse ou setas mudam de 1 em 1.
 * 3. Barra maré (Tide Progress): barras de progresso de estudo/checklist sobem da base e têm a borda viva.
 * Só interface: o valor continua no mesmo campo de sempre (dispara input/change), sem rede.
 */
(function () {
  'use strict';
  if (window.DiarioRotinaUI) return;
  var doc = document;
  var reduz = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  var CSS = [
    /* 1 — régua com marcas */
    'input[type=range].uim-notch{-webkit-appearance:none;appearance:none;width:100%;height:40px;background:transparent!important;border:0!important;box-shadow:none!important;padding:0!important;margin:0;touch-action:pan-y}',
    'input[type=range].uim-notch::-webkit-slider-runnable-track{height:6px;border-radius:3px;background:repeating-linear-gradient(90deg,rgba(255,255,255,.28) 0 1px,transparent 1px calc((100% - 1px)/10)),#181C28}',
    'input[type=range].uim-notch::-moz-range-track{height:6px;border-radius:3px;background:repeating-linear-gradient(90deg,rgba(255,255,255,.28) 0 1px,transparent 1px calc((100% - 1px)/10)),#181C28}',
    'input[type=range].uim-notch::-webkit-slider-thumb{-webkit-appearance:none;width:22px;height:22px;margin-top:-8px;border-radius:4px;background:#F59E0B;border:2px solid #08090D}',
    'input[type=range].uim-notch::-moz-range-thumb{width:20px;height:20px;border-radius:4px;background:#F59E0B;border:2px solid #08090D}',
    '.uim-notch-v{display:inline-block;min-width:2ch;margin-left:6px;color:#F59E0B;font-weight:700;font-variant-numeric:tabular-nums}',
    '.uim-notch-esc{display:flex;justify-content:space-between;font-size:10px;color:#64748B;font-variant-numeric:tabular-nums;padding:0 6px}',
    /* 2 — botão giratório */
    '.uim-dial-w{display:flex;align-items:center;gap:10px}',
    '.uim-dial{position:relative;width:44px;height:44px;flex-shrink:0;border-radius:50%;background:#181C28;border:1px solid rgba(255,255,255,.08);cursor:grab;touch-action:none;outline-offset:2px}',
    '.uim-dial:focus-visible{outline:2px solid #F59E0B}',
    '.uim-dial i{position:absolute;left:50%;top:4px;width:2px;height:12px;margin-left:-1px;border-radius:1px;background:#F59E0B;transform-origin:1px 18px;transition:transform .12s}',
    '.uim-dial b{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:13px;color:#E2E8F0;font-variant-numeric:tabular-nums;pointer-events:none}',
    /* 3 — barra maré */
    '.uim-tide{position:relative;overflow:hidden}',
    '.uim-tide::after{content:"";position:absolute;top:0;bottom:0;right:0;width:10px;background:linear-gradient(90deg,transparent,rgba(255,255,255,.35));animation:uim-mare 2.4s ease-in-out infinite}',
    '@keyframes uim-mare{0%,100%{opacity:.15}50%{opacity:.6}}',
    '@media (prefers-reduced-motion:reduce){.uim-tide::after{animation:none;opacity:.3}.uim-dial i{transition:none}}'
  ].join('\n');
  function montarCss() {
    if (doc.getElementById('uim-rot-css')) return;
    var s = doc.createElement('style'); s.id = 'uim-rot-css'; s.textContent = CSS; doc.head.appendChild(s);
  }
  function avisar(inp) {
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function vibrar(ms) { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} }

  /* ---------- 1. Régua com marcas ---------- */
  function prepararRegua(r) {
    if (r.dataset.uimNotch) return;
    var min = +r.min || 0, max = r.max === '' ? 100 : +r.max, passo = +r.step || 1;
    if (min !== 0 || max !== 10 || passo !== 1) return;
    r.dataset.uimNotch = '1';
    r.classList.add('uim-notch');
    var esc = doc.createElement('div');
    esc.className = 'uim-notch-esc'; esc.setAttribute('aria-hidden', 'true');
    esc.innerHTML = '<span>0</span><span>5</span><span>10</span>';
    r.insertAdjacentElement('afterend', esc);
    var ult = r.value;
    r.addEventListener('input', function () { if (r.value !== ult) { ult = r.value; vibrar(5); } });
  }

  /* ---------- 2. Botão giratório (Máx. de trades) ---------- */
  var SEL_DIAL = 'input[type=number][data-d="maxT"],input[type=number][data-v789-field="max"],input[type=number][data-uim-dial]';
  function prepararDial(inp) {
    if (inp.dataset.uimDial === '1') return;
    inp.dataset.uimDial = '1';
    var min = inp.min !== '' ? +inp.min : 0, max = inp.max !== '' ? +inp.max : 20;
    if (min < 1) min = 1;
    var w = doc.createElement('span');
    w.className = 'uim-dial-w';
    var d = doc.createElement('span');
    d.className = 'uim-dial';
    d.setAttribute('role', 'slider');
    d.setAttribute('tabindex', '0');
    d.setAttribute('aria-label', 'Girar para ajustar ' + ((inp.closest('label') || {}).textContent || 'valor').replace(/\s+/g, ' ').trim().slice(0, 40));
    d.setAttribute('aria-valuemin', min); d.setAttribute('aria-valuemax', max);
    d.innerHTML = '<i></i><b></b>';
    inp.parentNode.insertBefore(w, inp);
    w.appendChild(d); w.appendChild(inp);
    var ponteiro = d.querySelector('i'), txt = d.querySelector('b');
    function atual() { var v = parseInt(inp.value, 10); return isNaN(v) ? null : v; }
    function desenhar() {
      var v = atual();
      txt.textContent = v == null ? '–' : v;
      d.setAttribute('aria-valuenow', v == null ? '' : v);
      var f = v == null ? 0 : (Math.min(max, Math.max(min, v)) - min) / Math.max(1, max - min);
      ponteiro.style.transform = 'rotate(' + (-135 + f * 270) + 'deg)';
    }
    function por(v) {
      v = Math.min(max, Math.max(min, v));
      if (v === atual()) return;
      inp.value = v; desenhar(); vibrar(6); avisar(inp);
    }
    var ang0 = null, base = 0;
    function angulo(e) { var r = d.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI; }
    d.addEventListener('pointerdown', function (e) { ang0 = angulo(e); base = atual() == null ? min : atual(); d.setPointerCapture && d.setPointerCapture(e.pointerId); e.preventDefault(); });
    d.addEventListener('pointermove', function (e) {
      if (ang0 == null) return;
      var delta = angulo(e) - ang0;
      if (delta > 180) delta -= 360; if (delta < -180) delta += 360;
      por(base + Math.round(delta / 27)); /* 1 clique a cada ~27° */
      if (Math.abs(delta) > 150) { ang0 = angulo(e); base = atual(); }
    });
    d.addEventListener('pointerup', function () { ang0 = null; });
    d.addEventListener('pointercancel', function () { ang0 = null; });
    d.addEventListener('wheel', function (e) { e.preventDefault(); por((atual() == null ? min - 1 : atual()) + (e.deltaY < 0 ? 1 : -1)); }, { passive: false });
    d.addEventListener('keydown', function (e) {
      var v = atual() == null ? min - 1 : atual();
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); por(v + 1); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); por(v - 1); }
      else if (e.key === 'Home') { e.preventDefault(); por(min); }
      else if (e.key === 'End') { e.preventDefault(); por(max); }
    });
    inp.addEventListener('input', desenhar);
    desenhar();
  }

  /* ---------- 3. Barra maré ---------- */
  var SEL_TIDE = '.v514-bar>i,.dt975-pbar.ok>i,.v4-rbar>b,[data-uim-tide]>*';
  function prepararMare(f) {
    if (f.dataset.uimTide) return;
    f.dataset.uimTide = '1';
    var alvo = f.style.width;
    if (!alvo || parseFloat(alvo) <= 0) return;
    f.classList.add('uim-tide');
    if (reduz) return;
    f.style.transition = 'none';
    f.style.width = '0%';
    requestAnimationFrame(function () { requestAnimationFrame(function () {
      f.style.transition = 'width .9s cubic-bezier(.2,.8,.2,1)';
      f.style.width = alvo;
    }); });
  }

  var agendado = false;
  function varrer() {
    agendado = false;
    doc.querySelectorAll('#app input[type=range]:not([data-uim-notch])').forEach(prepararRegua);
    Array.prototype.filter.call(doc.querySelectorAll(SEL_DIAL), function (i) { return i.dataset.uimDial !== '1' && i.offsetParent; }).forEach(prepararDial);
    doc.querySelectorAll(SEL_TIDE).forEach(prepararMare);
  }
  function iniciar() {
    montarCss();
    new MutationObserver(function () { if (!agendado) { agendado = true; requestAnimationFrame(varrer); } }).observe(doc.body, { childList: true, subtree: true });
    varrer();
  }
  window.DiarioRotinaUI = Object.freeze({ versao: 1 });
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
;
/* === src/shared/ui-aurea.js === */
/* v1037 — Etapa 5: Áurea (inspirado no kit de chat do Astryx/UI Moments, MIT).
 * Camada sobre o chat que já existe (#wf-chat-panel); não muda o envio nem o backend.
 *  1. Resposta revelada aos poucos (o servidor ainda entrega tudo de uma vez)
 *  2. Etapas visíveis enquanto ela trabalha (estado real: anexos, contexto, encaminhamento)
 *  3. Fontes numeradas, links clicáveis e atalho "Fontes (n)" no topo da resposta
 *  4. Tickers clicáveis (abrem a busca) e variações % em verde/vermelho
 *  5. Tabelas em texto "| a | b |" viram tabela compacta
 *  6. Sugestões da caixa "Você pode começar por aqui" passam a mudar com o horário (pré, pregão, pós)
 *  7. @trade, @hoje e @plano: inserem o dado do diário na pergunta
 *  8. Ditado por voz (quando o navegador permite)
 *  9. "Ir para o fim" quando a conversa está rolada para cima
 * 10. "Bastidores da análise": o que foi usado (membro, anexos, contexto, fontes, tempo)
 */
(function () {
  'use strict';
  if (window.DiarioAureaUI) return;
  var doc = document;
  var reduz = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function painel() { return doc.getElementById('wf-chat-panel'); }

  var CSS = [
    '#wf-chat-panel .uim-etapas{list-style:none;margin:6px 0;padding:8px 10px;border-left:2px solid #F59E0B;background:#12151E;font-size:12.5px;color:#64748B}',
    '#wf-chat-panel .uim-etapas li{display:flex;gap:8px;align-items:center;min-height:22px}',
    '#wf-chat-panel .uim-etapas li.ok{color:#E2E8F0}',
    '#wf-chat-panel .uim-etapas li.ok::before{content:"✓";color:#10B981;width:12px}',
    '#wf-chat-panel .uim-etapas li.vez::before{content:"";width:8px;height:8px;margin:0 2px;border-radius:50%;background:#F59E0B;animation:uim-pulso 1s ease-in-out infinite}',
    '#wf-chat-panel .uim-etapas li.err{color:#EF4444}',
    '@keyframes uim-pulso{50%{opacity:.25}}',
    '#wf-chat-panel .uim-chatbar{display:flex;justify-content:flex-end;min-height:0}',
    '#wf-chat-panel .uim-chatbar button{min-height:32px;padding:0 10px;border-radius:4px;border:1px solid rgba(255,255,255,.08);background:#181C28;color:#E2E8F0;font-size:12px}',
    '#wf-chat-panel .uim-tk{all:unset;cursor:pointer;color:#F59E0B;font-weight:600;font-variant-numeric:tabular-nums;border-bottom:1px dotted rgba(245,158,11,.5)}',
    '#wf-chat-panel .uim-tk:focus-visible{outline:2px solid #F59E0B}',
    '#wf-chat-panel .uim-pg{color:#10B981;font-variant-numeric:tabular-nums}#wf-chat-panel .uim-pr{color:#EF4444;font-variant-numeric:tabular-nums}',
    '#wf-chat-panel .uim-fontes-chip{all:unset;cursor:pointer;display:inline-block;margin:2px 0 6px;font-size:12px;color:#64748B;border:1px solid rgba(255,255,255,.08);border-radius:4px;padding:2px 8px}',
    '#wf-chat-panel .uim-tab{width:100%;border-collapse:collapse;margin:6px 0;font-size:12.5px;font-variant-numeric:tabular-nums}',
    '#wf-chat-panel .uim-tab th{text-align:left;color:#64748B;font-weight:600;border-bottom:1px solid #1E232E;padding:4px 6px}',
    '#wf-chat-panel .uim-tab td{border-bottom:1px solid #1E232E;padding:4px 6px}',
    '#wf-chat-panel .uim-tab td.n{text-align:right}',
    '#wf-chat-panel .uim-revela{opacity:0;transform:translateY(4px)}',
    '#wf-chat-panel .uim-revela.on{opacity:1;transform:none;transition:opacity .25s,transform .25s}',
    '#wf-chat-panel .uim-mencao{position:absolute;left:8px;right:8px;bottom:100%;margin-bottom:4px;z-index:5;background:#181C28;border:1px solid rgba(255,255,255,.08);border-radius:4px;padding:4px}',
    '#wf-chat-panel .uim-mencao button{display:flex;width:100%;justify-content:space-between;gap:8px;min-height:40px;padding:0 10px;border:0;border-radius:4px;background:transparent;color:#E2E8F0;font-size:13px;text-align:left}',
    '#wf-chat-panel .uim-mencao button small{color:#64748B}',
    '#wf-chat-panel .uim-mencao button.sel,#wf-chat-panel .uim-mencao button:hover{background:rgba(245,158,11,.12)}',
    '#wf-chat-panel [data-uim-mic]{display:inline-flex;align-items:center;justify-content:center}',
    '#wf-chat-panel [data-uim-mic][aria-pressed="true"]{color:#EF4444}',
    '@media (max-width:760px){#wf-chat-panel .uim-com-texto [data-uim-mic][aria-pressed="false"]{display:none}}',
    '#wf-chat-panel .uim-bast summary{color:#64748B}',
    '#wf-chat-panel .uim-bast li{font-variant-numeric:tabular-nums}',
    '@media (prefers-reduced-motion:reduce){#wf-chat-panel .uim-etapas li.vez::before{animation:none}#wf-chat-panel .uim-revela{opacity:1;transform:none}}'
  ].join('\n');
  function montarCss() {
    if (doc.getElementById('uim-aurea-css')) return;
    var s = doc.createElement('style'); s.id = 'uim-aurea-css'; s.textContent = CSS; doc.head.appendChild(s);
  }

  /* ---------- dados do diário para @menções ---------- */
  function hoje() { try { return typeof loc === 'function' ? loc().slice(0, 10) : new Date().toISOString().slice(0, 10); } catch (e) { return new Date().toISOString().slice(0, 10); } }
  function brl(v) { return (v < 0 ? '−' : '') + 'R$ ' + Math.abs(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function resultado(t) { try { var c = calc(t); return c && typeof c.pl === 'number' ? c.pl : null; } catch (e) { return null; } }
  function trades() { try { return (S.trades || []).slice(); } catch (e) { return []; } }
  var MENCOES = {
    trade: ['Último trade', function () {
      var t = trades().filter(function (x) { return x.dt; }).sort(function (a, b) { return String(b.dt).localeCompare(String(a.dt)); })[0];
      if (!t) return null;
      var r = resultado(t);
      return 'Último trade: ' + (t.ativo || '?') + ' · ' + (t.side === 'V' ? 'venda' : 'compra') + ' ' + (t.qty || 1) + ' · entrada ' + (t.entry || '—') + ' · stop ' + (t.stop || '—') +
        ' · alvo ' + (t.target || '—') + ' · saída ' + (t.exit || 'em aberto') + (r != null ? ' · resultado ' + brl(r) : '') + (t.setup ? ' · setup ' + t.setup : '') +
        (t.err && t.err !== 'Nenhum' ? ' · erro marcado: ' + t.err : '') + ' · ' + String(t.dt).replace('T', ' ');
    }],
    hoje: ['Meu dia de hoje', function () {
      var d = hoje(), ts = trades().filter(function (x) { return String(x.dt || '').slice(0, 10) === d; });
      var fech = ts.filter(function (x) { return resultado(x) != null; }), soma = 0, ganhos = 0;
      fech.forEach(function (x) { var r = resultado(x); soma += r; if (r > 0) ganhos++; });
      return 'Meu dia (' + d.split('-').reverse().join('/') + '): ' + ts.length + ' trade(s), ' + fech.length + ' encerrado(s), resultado ' + brl(soma) +
        (fech.length ? ', acerto ' + Math.round((ganhos / fech.length) * 100) + '%' : '') + '.';
    }],
    plano: ['Plano do dia', function () {
      try { var p = (S.days && S.days[hoje()] && S.days[hoje()].plano) || ''; return p ? 'Meu plano do dia: ' + String(p).slice(0, 600) : null; } catch (e) { return null; }
    }]
  };
  function expandir(txt) {
    return String(txt).replace(/(^|\s)@(trade|hoje|plano)\b/g, function (m, sp, k) {
      var v = MENCOES[k][1]();
      return sp + (v ? '[' + v + ']' : '@' + k);
    });
  }

  /* ---------- 6. Sugestões por horário ---------- */
  function sugestoes() {
    var h = new Date().getHours();
    /* A 1ª pergunta sempre parte da agenda econômica (compromisso do navegacao-simples). */
    if (h < 9) return ['Como interpretar a agenda econômica de hoje?', 'Plano do pregão WIN e WDO hoje', 'Riscos do dia para o meu plano @plano'];
    if (h < 17) return ['O que da agenda econômica ainda pode mexer no pregão?', 'Como está meu dia? @hoje', 'Analise meu último trade @trade'];
    return ['O que a agenda econômica de amanhã pode trazer?', 'Revise meus trades de hoje @hoje', 'O que aprendi com meu último trade? @trade'];
  }
  /* Usa a caixa "Você pode começar por aqui" que já existe (navegacao-simples) e troca as perguntas
   * fixas pelas do horário, sem criar uma segunda fileira. */
  function desenharSug(p) {
    var ta = p.querySelector('textarea'), box = p.querySelector('.simple-questions');
    if (!ta || !box) return;
    var lista = sugestoes(), chave = lista.join('|');
    if (box.dataset.uimSug === chave) return;
    box.dataset.uimSug = chave;
    box.querySelectorAll('button').forEach(function (b) { b.remove(); });
    lista.forEach(function (q) {
      var b = doc.createElement('button');
      b.type = 'button'; b.textContent = q; b.dataset.uimQ = q;
      box.appendChild(b);
    });
    if (!box.dataset.uimLig) {
      box.dataset.uimLig = '1';
      box.addEventListener('click', function (e) {
        var b = e.target.closest('[data-uim-q]'); if (!b) return;
        ta.value = expandir(b.dataset.uimQ);
        ta.dispatchEvent(new Event('input', { bubbles: true }));
        ta.focus();
      });
    }
  }

  /* ---------- 7. Menções com @ ---------- */
  var menu = null, menuSel = 0;
  function fecharMenu() { if (menu) { menu.remove(); menu = null; } }
  function tokenAtual(ta) {
    var ate = ta.value.slice(0, ta.selectionStart), m = ate.match(/(^|\s)@([a-z]*)$/i);
    return m ? { ini: ate.length - m[2].length - 1, txt: m[2].toLowerCase() } : null;
  }
  function abrirMenu(ta) {
    var tk = tokenAtual(ta);
    if (!tk) { fecharMenu(); return; }
    var itens = Object.keys(MENCOES).filter(function (k) { return k.indexOf(tk.txt) === 0; });
    if (!itens.length) { fecharMenu(); return; }
    var comp = ta.closest('.wf-chat-composer');
    if (!menu) { menu = doc.createElement('div'); menu.className = 'uim-mencao'; menu.setAttribute('role', 'listbox'); comp.style.position = 'relative'; comp.appendChild(menu); }
    menuSel = Math.min(menuSel, itens.length - 1);
    menu.innerHTML = itens.map(function (k, i) { return '<button type="button" role="option" data-k="' + k + '" class="' + (i === menuSel ? 'sel' : '') + '"><span>@' + k + '</span><small>' + esc(MENCOES[k][0]) + '</small></button>'; }).join('');
    menu.onclick = function (e) { var b = e.target.closest('[data-k]'); if (b) escolher(ta, b.dataset.k); };
  }
  function escolher(ta, k) {
    var tk = tokenAtual(ta); if (!tk) { fecharMenu(); return; }
    var v = MENCOES[k][1]();
    var ins = v ? '[' + v + '] ' : '@' + k + ' ';
    ta.value = ta.value.slice(0, tk.ini) + ins + ta.value.slice(ta.selectionStart);
    var pos = tk.ini + ins.length; ta.setSelectionRange(pos, pos);
    fecharMenu();
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.focus();
    if (!v) avisar('Sem dados para @' + k + ' ainda.');
  }
  function avisar(m) { if (window.DiarioMomentos) window.DiarioMomentos.toast(m); }

  /* ---------- 8. Ditado ---------- */
  var Rec = window.SpeechRecognition || window.webkitSpeechRecognition, rec = null;
  function prepararMic(p) {
    if (!Rec || p.querySelector('[data-uim-mic]')) return;
    var cam = p.querySelector('[data-chat-camera]'); if (!cam) return;
    var b = doc.createElement('button');
    b.type = 'button'; b.setAttribute('data-uim-mic', ''); b.setAttribute('aria-pressed', 'false');
    b.setAttribute('aria-label', 'Ditar pergunta'); b.title = 'Ditar pergunta';
    b.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
    cam.parentNode.insertBefore(b, cam);
    b.addEventListener('click', function () {
      if (rec) { rec.stop(); return; }
      var ta = p.querySelector('textarea'), base = ta.value ? ta.value.replace(/\s*$/, ' ') : '';
      try {
        rec = new Rec(); rec.lang = 'pt-BR'; rec.interimResults = true; rec.continuous = false;
        rec.onresult = function (e) {
          var t = ''; for (var i = 0; i < e.results.length; i++) t += e.results[i][0].transcript;
          ta.value = base + t; ta.dispatchEvent(new Event('input', { bubbles: true }));
        };
        rec.onend = function () { rec = null; b.setAttribute('aria-pressed', 'false'); };
        rec.onerror = function (e) { if (e.error === 'not-allowed') avisar('Permita o microfone para ditar.'); };
        rec.start(); b.setAttribute('aria-pressed', 'true');
      } catch (er) { rec = null; avisar('Ditado indisponível neste navegador.'); }
    });
  }

  /* ---------- 2 e 10. Etapas e bastidores ---------- */
  var pedido = null, mensagensVistas = new Set();
  function capturarEnvio(p) {
    var ta = p.querySelector('textarea'), q = (ta && ta.value.trim()) || '';
    var nImg = p.querySelectorAll('.wf-chat-preview-item').length;
    var ops = Array.prototype.slice.call(p.querySelectorAll('.wf-chat-options input[type=checkbox]:checked')).map(function (c) {
      return ((c.closest('label') || {}).textContent || c.name).replace(/\s+/g, ' ').trim();
    });
    if (q.length < 3 && !nImg) return;
    if (ta && /(^|\s)@(trade|hoje|plano)\b/.test(ta.value)) ta.value = expandir(ta.value);
    pedido = { t0: Date.now(), nImg: nImg, ops: ops, rota: '', menc: (ta.value.match(/\[(Último trade|Meu dia|Meu plano)/g) || []).length };
    p.querySelectorAll('.wf-chat-history [data-aurea-message]').forEach(function (a) { mensagensVistas.add(a.getAttribute('data-aurea-message')); });
    desenharEtapas(p);
  }
  function desenharEtapas(p) {
    if (!pedido) return;
    var st = p.querySelector('.wf-chat-status'); if (!st) return;
    var ul = p.querySelector('.uim-etapas');
    if (!ul) { ul = doc.createElement('ul'); ul.className = 'uim-etapas'; ul.setAttribute('aria-hidden', 'true'); st.parentNode.insertBefore(ul, st); }
    var txt = (st.textContent || '').trim(), m = txt.match(/encaminhou para (.+?)…/);
    if (m) pedido.rota = m[1];
    if (/Conselho/.test(txt)) pedido.rota = pedido.rota || 'o Conselho';
    var e = [['ok', 'Pergunta recebida']];
    if (pedido.nImg) e.push(['ok', pedido.nImg + ' gráfico(s) enviado(s)']);
    if (pedido.menc) e.push(['ok', 'Dados do diário anexados (' + pedido.menc + ')']);
    if (pedido.ops.length) e.push(['ok', 'Contexto: ' + pedido.ops.join(', ')]);
    if (pedido.rota) e.push(['ok', 'Encaminhada para ' + pedido.rota]);
    if (pedido.fim) e.push([pedido.erro ? 'err' : 'ok', pedido.erro ? 'Não concluiu: ' + pedido.erro : 'Resposta pronta em ' + Math.max(1, Math.round((pedido.fim - pedido.t0) / 1000)) + ' s']);
    else e.push(['vez', pedido.rota ? 'Montando a resposta' : 'Analisando']);
    ul.innerHTML = e.map(function (x) { return '<li class="' + x[0] + '">' + esc(x[1]) + '</li>'; }).join('');
  }
  function encerrarEtapas(p, erro) {
    if (!pedido || pedido.fim) return;
    pedido.fim = Date.now(); pedido.erro = erro || '';
    desenharEtapas(p);
    var ref = pedido;
    setTimeout(function () { var ul = p.querySelector('.uim-etapas'); if (ul && pedido === ref) ul.remove(); }, erro ? 6000 : 2500);
  }

  /* ---------- 1, 3, 4, 5, 10. Tratamento de cada resposta ---------- */
  var RE_TK = /\b((?:WIN|WDO)[FGHJKMNQUVXZ]\d{2}|[A-Z]{4}(?:3|4|5|6|11)|IBOV|BOVA11)\b/g;
  var RE_PCT = /([+−-]\s?\d{1,3}(?:[.,]\d+)?\s?%)/g;
  function marcarTexto(raiz) {
    var w = doc.createTreeWalker(raiz, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        var p = n.parentElement;
        if (!p || p.closest('.wf-chat-question,button,a,summary,.uim-tk,small,script,style,svg,figure')) return NodeFilter.FILTER_REJECT;
        RE_TK.lastIndex = 0; RE_PCT.lastIndex = 0;
        return RE_TK.test(n.nodeValue) || RE_PCT.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    var nos = []; while (w.nextNode()) nos.push(w.currentNode);
    nos.forEach(function (n) {
      var h = esc(n.nodeValue)
        .replace(RE_TK, '<button type="button" class="uim-tk" data-uim-tk="$1" title="Abrir $1">$1</button>')
        .replace(RE_PCT, function (m) { return '<span class="' + (/^[−-]/.test(m) ? 'uim-pr' : 'uim-pg') + '">' + m + '</span>'; });
      var s = doc.createElement('span'); s.innerHTML = h;
      n.parentNode.replaceChild(s, n);
    });
  }
  function tabelas(raiz) {
    raiz.querySelectorAll('p,li').forEach(function (p) {
      var linhas = (p.textContent || '').split(/\n/).map(function (l) { return l.trim(); }).filter(function (l) { return /^\|.*\|$/.test(l); });
      if (linhas.length < 2) return;
      linhas = linhas.filter(function (l) { return !/^\|[\s:|-]+\|$/.test(l); });
      var cel = function (l) { return l.slice(1, -1).split('|').map(function (c) { return c.trim(); }); };
      var cab = cel(linhas[0]), corpo = linhas.slice(1).map(cel);
      var num = function (c) { return /^[+−-]?(R\$\s?)?[\d.,]+%?$/.test(c); };
      var t = '<table class="uim-tab"><thead><tr>' + cab.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        corpo.map(function (r) { return '<tr>' + r.map(function (c) { return '<td' + (num(c) ? ' class="n"' : '') + '>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>';
      var d = doc.createElement('div'); d.innerHTML = t; p.replaceWith(d.firstChild);
    });
  }
  function fontes(a) {
    Array.prototype.slice.call(a.querySelectorAll('details')).forEach(function (d) {
      var s = d.querySelector('summary');
      if (s && /^Fontes/i.test(s.textContent || '')) d.remove();
    });
  }
  function bastidores() {
    // Removido na v1061: sem informações de bastidores, fontes ou modelos na interface das IAs.
  }
  function revelar(a) {
    if (reduz) return;
    var blocos = Array.prototype.slice.call(a.children).filter(function (c) { return !c.classList.contains('wf-chat-question'); });
    blocos.forEach(function (b, i) {
      b.classList.add('uim-revela');
      setTimeout(function () { b.classList.add('on'); }, 60 + i * 110);
    });
  }
  var infoPorMsg = {};
  function tratarResposta(a, nova) {
    if (a.dataset.uimOk) return;
    a.dataset.uimOk = '1';
    var id = a.getAttribute('data-aurea-message');
    tabelas(a); fontes(a); marcarTexto(a);
    if (nova && pedido) { infoPorMsg[id] = pedido; }
    bastidores(a, infoPorMsg[id]);
    if (nova) revelar(a);
  }

  /* ---------- 9. Ir para o fim ---------- */
  function prepararBarra(p) {
    var hist = p.querySelector('.wf-chat-history'), st = p.querySelector('.wf-chat-status');
    if (!hist || !st || p.querySelector('.uim-chatbar')) return;
    var bar = doc.createElement('div'); bar.className = 'uim-chatbar';
    bar.innerHTML = '<button type="button" hidden>↓ Ir para o fim</button>';
    st.parentNode.insertBefore(bar, st);
    var seg = doc.createElement('div');
    seg.className = 'uim-modo-conselho';
    seg.style.cssText = 'display:inline-flex;gap:4px;margin-right:auto;align-items:center';
    var atual = modoConselho();
    seg.innerHTML = '<button type="button" data-uim-modo="objetivo" aria-pressed="' + (atual === 'objetivo') + '" style="min-height:30px;padding:0 10px;border-radius:999px;font-size:11.5px;border:1px solid rgba(255,255,255,.12);background:' + (atual === 'objetivo' ? 'rgba(245,158,11,.18);color:var(--gf-amb-tx,#FBBF24)' : 'transparent;color:#94A3B8') + '">Objetivo</button>' +
      '<button type="button" data-uim-modo="completo" aria-pressed="' + (atual === 'completo') + '" style="min-height:30px;padding:0 10px;border-radius:999px;font-size:11.5px;border:1px solid rgba(255,255,255,.12);background:' + (atual === 'completo' ? 'rgba(245,158,11,.18);color:var(--gf-amb-tx,#FBBF24)' : 'transparent;color:#94A3B8') + '">Completo</button>';
    bar.insertBefore(seg, bar.firstChild);
    seg.addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-uim-modo]'); if (!btn) return;
      var m = btn.dataset.uimModo === 'completo' ? 'completo' : 'objetivo';
      try { localStorage.setItem('diario_conselho_modo', m); } catch (e) {}
      seg.querySelectorAll('[data-uim-modo]').forEach(function (x) {
        var on = x.dataset.uimModo === m;
        x.setAttribute('aria-pressed', String(on));
        x.style.background = on ? 'rgba(245,158,11,.18)' : 'transparent';
        x.style.color = on ? '#FBBF24' : '#94A3B8';
      });
    });
    var b = bar.querySelector('button:not([data-uim-modo])');
    var ver = function () { b.hidden = hist.scrollHeight - hist.clientHeight - hist.scrollTop < 80; };
    hist.addEventListener('scroll', ver, { passive: true });
    b.addEventListener('click', function () { hist.scrollTo({ top: hist.scrollHeight, behavior: reduz ? 'auto' : 'smooth' }); });
    new MutationObserver(ver).observe(hist, { childList: true });
  }
  function modoConselho() {
    try { return localStorage.getItem('diario_conselho_modo') === 'completo' ? 'completo' : 'objetivo'; } catch (e) { return 'objetivo'; }
  }
  function anexarGraficosLivermore(host, opts) {
    if (!host || !window.DiarioLivermoreGraficos || !opts || !opts.candles) return false;
    var box = doc.createElement('div');
    box.innerHTML = window.DiarioLivermoreGraficos.renderHtmlPanel({ ...opts, theme: 'dark' });
    host.appendChild(box);
    return true;
  }

  /* ---------- ligação com o painel ---------- */
  function ligar(p) {
    if (p.dataset.uimAurea) return;
    p.dataset.uimAurea = '1';
    var ta = p.querySelector('textarea'), form = p.querySelector('form'), st = p.querySelector('.wf-chat-status');
    form.addEventListener('submit', function () { capturarEnvio(p); fecharMenu(); if (rec) rec.stop(); }, true);
    ta.addEventListener('input', function () {
      abrirMenu(ta);
      var c = ta.closest('.wf-chat-composer'); if (c) c.classList.toggle('uim-com-texto', !!ta.value.trim());
    });
    ta.addEventListener('keydown', function (e) {
      if (!menu) return;
      var bs = menu.querySelectorAll('[data-k]');
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); menuSel = (menuSel + (e.key === 'ArrowDown' ? 1 : bs.length - 1)) % bs.length; abrirMenu(ta); }
      else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopImmediatePropagation(); escolher(ta, bs[menuSel].dataset.k); menuSel = 0; }
      else if (e.key === 'Escape') { e.stopPropagation(); fecharMenu(); }
    }, true);
    ta.addEventListener('blur', function () { setTimeout(fecharMenu, 150); });
    new MutationObserver(function () {
      desenharEtapas(p);
      var t = (st.textContent || '').trim(), ocupado = false;
      try { ocupado = !!ECO.busy; } catch (e) {}
      if (pedido && !pedido.fim && !ocupado && t && !/Áurea/.test(t)) encerrarEtapas(p, t);
      desenharSug(p);
    }).observe(st, { childList: true, characterData: true, subtree: true });
    var hist = p.querySelector('.wf-chat-history');
    new MutationObserver(function () {
      hist.querySelectorAll('[data-aurea-message]').forEach(function (a) {
        var id = a.getAttribute('data-aurea-message');
        var nova = !!pedido && !mensagensVistas.has(id);
        if (nova) { mensagensVistas.add(id); encerrarEtapas(p, a.hasAttribute('data-aurea-falhou') ? 'sem resposta' : ''); } // v1806
        tratarResposta(a, nova);
      });
    }).observe(hist, { childList: true });
    p.addEventListener('click', function (e) {
      var b = e.target.closest('[data-uim-tk]'); if (!b) return;
      var tk = b.dataset.uimTk;
      try {
        if (window.DiarioBuscaGlobal) {
          window.DiarioBuscaGlobal.abrir();
          var q = doc.getElementById('dt949-q');
          if (q) { q.value = tk; q.dispatchEvent(new Event('input', { bubbles: true })); }
        }
      } catch (er) {}
    });
    new MutationObserver(function () { desenharSug(p); }).observe(p, { childList: true });
    prepararMic(p); prepararBarra(p); desenharSug(p);
    hist.querySelectorAll('[data-aurea-message]').forEach(function (a) { mensagensVistas.add(a.getAttribute('data-aurea-message')); tratarResposta(a, false); });
  }
  function iniciar() {
    montarCss();
    var agendado = false;
    new MutationObserver(function () {
      if (agendado) return; agendado = true;
      requestAnimationFrame(function () { agendado = false; var p = painel(); if (p) ligar(p); });
    }).observe(doc.body, { childList: true });
    var p = painel(); if (p) ligar(p);
  }
  window.DiarioAureaUI = Object.freeze({ expandir: expandir, modoConselho: modoConselho, anexarGraficosLivermore: anexarGraficosLivermore, versao: 2 });
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
;
/* === src/shared/aurea-placar.js === */
/* v1048 — Placar da Áurea: guarda no aparelho o gatilho e a invalidação de cada veredito
 * e confere depois, com o histórico diário já carregado, qual dos dois o preço atingiu primeiro.
 * Nada vai para o servidor; não há polling (só confere quando o ativo é consultado de novo). */
(function () {
  "use strict";
  const LIMITE = 120, PRAZO_DIAS = 60;
  const chave = (u) => {
    let dono = u || "anon";
    if (!u) try { dono = (typeof syncOwner === "function" && syncOwner()) || "anon"; } catch {}
    return "aurea_placar_v1048:" + dono;
  };
  const ler = (u) => { try { const v = JSON.parse(localStorage.getItem(chave(u)) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
  const salvar = (l, u) => { try { localStorage.setItem(chave(u), JSON.stringify(l.slice(-LIMITE))); return true; } catch { return false; } };

  function registrar(resposta, lente, dossie) {
    const v = resposta && resposta.veredito;
    if (!v || !dossie || !["alta", "baixa"].includes(v.direcao)) return;
    const g = Number(v.gatilho_preco), inv = Number(v.invalidacao_preco), p = Number(dossie.fechamento);
    if (!(g > 0 && inv > 0 && p > 0)) return;
    // Gatilho e invalidação precisam estar em lados opostos coerentes com a direção.
    if (v.direcao === "alta" ? !(g > inv) : !(g < inv)) return;
    const l = ler();
    if (l.some((x) => x.ticker === dossie.ticker && x.lente === lente && x.em === dossie.data && x.status === "aberto")) return;
    // v1492: id com sufixo aleatório (dois vereditos no mesmo milissegundo tinham o mesmo id).
    l.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ticker: dossie.ticker, lente: lente || "conselho", em: dossie.data, preco: p, direcao: v.direcao, gatilho: g, invalidacao: inv, status: "aberto" });
    salvar(l);
    // v1492 (Fase 4): cópia congelada no registro de cenários (1, 5 e 30 pregões). Este placar continua como estava.
    try {
      window.DiarioCentralMemoria?.registrarCenario?.({ origem: "aurea:" + (lente || "conselho"), tk: dossie.ticker, chave: "aurea:" + (lente || "conselho"), direcao: v.direcao === "alta" ? "alta" : "queda", referencia: { preco: p, data: dossie.data, fonte: "dossiê da Áurea" }, afirmacao: (v.direcao === "alta" ? "Alta" : "Queda") + " com gatilho em " + g + " e invalidação em " + inv });
    } catch {}
  }

  function avaliar(ticker, rows) {
    if (!Array.isArray(rows) || !rows.length) return;
    const l = ler();
    let mudou = false;
    const hoje = Date.now();
    for (const x of l) {
      if (x.status !== "aberto" || x.ticker !== ticker) continue;
      const desde = Date.parse(x.em + "T23:59:59Z");
      for (const r of rows) {
        if (!Array.isArray(r) || r[0] * 1000 <= desde) continue;
        const h = r[2], lo = r[3];
        const bateu = x.direcao === "alta" ? h >= x.gatilho : lo <= x.gatilho;
        const invalidou = x.direcao === "alta" ? lo <= x.invalidacao : h >= x.invalidacao;
        // Barra que toca os dois lados não define quem veio primeiro.
        if (bateu && invalidou) { x.status = "indefinido"; x.ate = new Date(r[0] * 1000).toISOString().slice(0, 10); mudou = true; break; }
        if (bateu || invalidou) { x.status = bateu ? "acerto" : "erro"; x.ate = new Date(r[0] * 1000).toISOString().slice(0, 10); mudou = true; break; }
      }
      if (x.status === "aberto" && hoje - desde > PRAZO_DIAS * 864e5) { x.status = "sem_desfecho"; mudou = true; }
    }
    if (mudou) salvar(l);
  }

  function resumo(lente) {
    const l = ler().filter((x) => !lente || x.lente === lente);
    const ac = l.filter((x) => x.status === "acerto").length, er = l.filter((x) => x.status === "erro").length;
    return { acertos: ac, erros: er, abertos: l.filter((x) => x.status === "aberto").length, total: l.length };
  }

  /* v1501: vereditos registrados antes do login (área comum "anon") vão uma vez para a conta que entrou.
   * Sem duplicar (mesmo id, ou mesmo ativo + lente + data) e sem perder: a área comum só é apagada depois que a conta
   * gravou. Com mais de 120 vereditos somados, ficam os 120 mais recentes, como já acontecia numa conta só. */
  function migrarDeLocal(uid) {
    if (!uid || uid === "anon" || uid === "local") return { ok: false, motivo: "sem_conta" };
    const origem = ler("anon");
    if (!origem.length) return { ok: true, movidos: 0, ignorados: 0 };
    const destino = ler(uid);
    const k = (x) => x.ticker + "|" + x.lente + "|" + x.em;
    const ids = new Set(destino.map((x) => x.id)), chaves = new Set(destino.map(k));
    const novos = origem.filter((x) => x && !ids.has(x.id) && !chaves.has(k(x))).map((x) => ({ ...x, migrado: "local" }));
    const junto = [...destino, ...novos].sort((a, b) => String(a.em).localeCompare(String(b.em)));
    if (!salvar(junto, uid)) return { ok: false, motivo: "sem_espaco" };
    try { localStorage.removeItem(chave("anon")); } catch {}
    return { ok: true, movidos: novos.length, ignorados: origem.length - novos.length };
  }

  window.DiarioPlacarAurea = Object.freeze({ registrar, avaliar, resumo, migrarDeLocal });
})();
;
