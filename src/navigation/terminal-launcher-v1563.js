/* Diário de Trader v1565 — Lançador e Roteador Único do Terminal Bloomberg
 * Substitui 100% do modo antigo do Terminal (PC e celular/PWA):
 * - Oculta integralmente qualquer resquício do modo antigo (#v421-gp, #trm, #trgrid, #tf413, tm9-*).
 * - No celular e iOS PWA standalone, embute terminal.html diretamente dentro da aba Terminal
 *   via iframe integrado (#dt1563-embed-frame), sem sair do Diário nem perder a conta logada.
 * - No PC, abre em aba/janela dedicada para uso lado a lado com o Diário, com fallback seguro.
 */
(function (root, doc) {
  'use strict';
  if (!root || !doc || root.DiarioTerminalPro) return;

  const WIN_NAME = 'diario_terminal_bloomberg';
  const CHANNEL_NAME = 'diario-terminal-v1563';
  let termWin = null;
  let bc = null;
  let pendingEmbedOpts = null;
  try { bc = new BroadcastChannel(CHANNEL_NAME); } catch {}

  function isMobileOrPwa() {
    try {
      if (root.navigator && root.navigator.standalone === true) return true;
      if (root.matchMedia && (
        root.matchMedia('(display-mode: standalone)').matches ||
        root.matchMedia('(max-width: 900px)').matches
      )) return true;
    } catch {}
    return (root.innerWidth || 1024) <= 900;
  }

  function buildUrl(opts = {}) {
    const p = new URLSearchParams();
    if (opts.fn) p.set('fn', String(opts.fn).toUpperCase());
    if (opts.tk) p.set('tk', String(opts.tk).trim().toUpperCase());
    if (opts.est) p.set('est', String(opts.est).trim().toLowerCase());
    if (opts.a) p.set('a', String(opts.a).trim().toUpperCase());
    if (opts.b) p.set('b', String(opts.b).trim().toUpperCase());
    if (opts.op) p.set('op', String(opts.op));
    if (opts.cen) p.set('cen', String(opts.cen).trim());
    if (opts.tks) p.set('tks', String(opts.tks).trim().toUpperCase());
    if (opts.cmd) p.set('cmd', String(opts.cmd).trim());
    if (opts.embed) p.set('embed', String(opts.embed));
    const qs = p.toString();
    return 'terminal.html' + (qs ? '?' + qs : '?fn=GIP');
  }

  function markActiveCard(fnKey) {
    const key = String(fnKey || 'GIP').toUpperCase();
    doc.querySelectorAll('#dt1563-launcher .l-card[data-dt1563-open]').forEach((el) => {
      el.classList.toggle('is-active', el.getAttribute('data-dt1563-open') === key);
    });
  }

  function syncEmbedFrame(opts = {}, scrollIntoView = true) {
    const frame = doc.getElementById('dt1563-embed-frame');
    if (!frame) return false;
    const normalized = Object.assign({ fn: 'GIP' }, opts);
    markActiveCard(normalized.fn);
    const fsBtn = doc.querySelector('#dt1563-launcher [data-dt1563-fullscreen]');
    if (fsBtn) fsBtn.setAttribute('href', buildUrl(Object.assign({}, normalized, { embed: '' })));
    if (frame.dataset.loaded === '1' && frame.contentWindow) {
      try {
        frame.contentWindow.postMessage(Object.assign({ type: 'dt1563:navigate' }, normalized), root.location.origin);
      } catch {
        frame.src = buildUrl(Object.assign({}, normalized, { embed: '1' }));
      }
    } else {
      frame.src = buildUrl(Object.assign({}, normalized, { embed: '1' }));
    }
    if (scrollIntoView) {
      try {
        (doc.getElementById('dt1563-embed-wrap') || frame).scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch {}
    }
    return true;
  }

  function showPopupFallback(url) {
    let bar = doc.getElementById('dt1563-popup-bar');
    if (!bar) {
      bar = doc.createElement('div');
      bar.id = 'dt1563-popup-bar';
      bar.style.cssText = 'position:fixed;bottom:18px;right:18px;z-index:99999;background:#090b0f;border:1px solid #ffb000;color:#e8edf5;padding:10px 14px;border-radius:6px;box-shadow:0 12px 30px rgba(0,0,0,.7);display:flex;align-items:center;gap:10px;flex-wrap:wrap;font:600 12px/1.3 system-ui,-apple-system,sans-serif';
      doc.body.appendChild(bar);
    }
    bar.innerHTML = '<span>Terminal Bloomberg pronto:</span>' +
      '<a href="' + url + '" target="_blank" rel="noopener" style="background:#ffb000;color:#000;padding:6px 10px;border-radius:4px;font-weight:800;text-decoration:none">Nova aba ↗</a>' +
      '<a href="' + url + '" style="background:#1c2330;color:#e8edf5;border:1px solid #334155;padding:6px 10px;border-radius:4px;font-weight:700;text-decoration:none">Abrir aqui</a>' +
      '<button type="button" aria-label="Fechar" style="background:none;border:0;color:#94a3b8;font-size:15px;cursor:pointer;padding:2px 4px">✕</button>';
    bar.querySelector('button')?.addEventListener('click', () => bar.remove());
    setTimeout(() => { if (bar.isConnected) bar.remove(); }, 10000);
  }

  function abrir(opts = {}) {
    const url = buildUrl(opts);

    // No celular/PWA: manter sempre dentro da aba Terminal do Diário (sem perder a conta)
    if (isMobileOrPwa() && opts.fullscreen !== true) {
      if (syncEmbedFrame(opts, true)) return true;
      pendingEmbedOpts = Object.assign({ fn: 'GIP' }, opts);
      try {
        if (typeof root.irPara === 'function') {
          root.irPara('term');
        } else {
          root.tab = 'term';
          renderLauncher();
        }
        setTimeout(() => {
          if (pendingEmbedOpts && syncEmbedFrame(pendingEmbedOpts, true)) {
            pendingEmbedOpts = null;
          }
        }, 60);
        return true;
      } catch {}
    }

    // Pedido explícito de tela cheia (botão "Tela cheia ↗")
    if (opts.fullscreen === true || opts.sameTab === true) {
      try {
        root.location.assign(url);
        return true;
      } catch {
        root.location.href = url;
        return true;
      }
    }

    // Desktop: se já houver uma janela aberta, envia comando em tempo real via BroadcastChannel
    try {
      if (bc) bc.postMessage(Object.assign({ type: 'navigate' }, opts));
    } catch {}
    try {
      if (termWin && !termWin.closed) {
        termWin.focus();
        return true;
      }
    } catch {}
    try {
      const w = root.open(url, WIN_NAME);
      if (w) {
        termWin = w;
        try { w.focus(); } catch {}
        return true;
      }
    } catch {}
    showPopupFallback(url);
    return false;
  }

  /* ---------- Substitui 100% da aba `term` antiga por Launcher/Embed Bloomberg limpo ---------- */
  const style = doc.createElement('style');
  style.id = 'dt1563-launcher-style';
  style.textContent = [
    /* Especificidade superior a html:root:root body.trmon.tpro-mobile #app#app #v421-gp (app-theme.css:8337) */
    'html:root:root:root body.dt1563-term-clean.dt1563-term-clean #app#app > :not(#dt1563-launcher),',
    'html:root:root:root body.dt1563-term-clean.dt1563-term-clean #app#app #v421-gp,',
    'html:root:root:root body.dt1563-term-clean.dt1563-term-clean #app#app #trm,',
    'html:root:root:root body.dt1563-term-clean.dt1563-term-clean #app#app .trm,',
    'html:root:root:root body.dt1563-term-clean.dt1563-term-clean #app#app #trgrid,',
    'html:root:root:root body.dt1563-term-clean.dt1563-term-clean #app#app #tf413,',
    'html:root:root:root body.dt1563-term-clean.dt1563-term-clean #app#app #bbg-keys,',
    'html:root:root:root body.dt1563-term-clean.dt1563-term-clean #app#app #bbg-mobile,',
    'html:root:root:root body.dt1563-term-clean.dt1563-term-clean #app#app .trm-root,',
    'html:root:root:root body.dt1563-term-clean.dt1563-term-clean .tm9-sheet,',
    'html:root:root:root body.dt1563-term-clean.dt1563-term-clean .tm9-picker,',
    'html:root:root:root body.dt1563-term-clean.dt1563-term-clean .tm9-dock,',
    'html:root:root:root body.dt1563-term-clean.dt1563-term-clean .gp-mobile-dock{display:none!important;visibility:hidden!important}',

    'html:root:root:root body.dt1563-term-clean.dt1563-term-clean #app#app{padding:10px 10px calc(96px + env(safe-area-inset-bottom,0px))!important;box-sizing:border-box!important}',

    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher{display:block!important;box-sizing:border-box!important;width:100%!important;max-width:none!important;margin:4px auto 16px!important;padding:14px 12px!important;background:#07090d!important;border:1px solid #262e3d!important;border-radius:12px!important;color:#e8edf5!important;font-family:system-ui,-apple-system,sans-serif!important;overflow-x:hidden!important}',
    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher *{box-sizing:border-box!important}',
    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher .l-kicker{display:block!important;font:800 11px/1.2 monospace!important;letter-spacing:.08em!important;color:#ffb000!important;text-transform:uppercase!important;margin:0 0 8px!important}',
    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher h2{display:block!important;margin:0 0 8px!important;font:800 20px/1.25 system-ui,-apple-system,sans-serif!important;color:#fff!important;letter-spacing:-.01em!important;text-transform:none!important}',
    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher h3{display:block!important;margin:14px 0 10px!important;font:700 13px/1.25 monospace!important;letter-spacing:.05em!important;color:#94a3b8!important;text-transform:uppercase!important}',
    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher p{display:block!important;margin:0 0 16px!important;color:#94a3b8!important;font:400 13.5px/1.45 system-ui,-apple-system,sans-serif!important}',
    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher .l-embed-wrap{display:block!important;width:100%!important;margin:0 0 12px!important}',
    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher .l-embed-bar{display:flex!important;align-items:center!important;justify-content:space-between!important;gap:8px!important;margin:0 0 8px!important}',
    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher .l-fs-btn{display:inline-flex!important;align-items:center!important;gap:4px!important;padding:6px 10px!important;border-radius:6px!important;background:#141a24!important;border:1px solid #334155!important;color:#e8edf5!important;font:700 11px/1.1 system-ui,-apple-system,sans-serif!important;text-decoration:none!important;white-space:nowrap!important}',
    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher .l-embed-frame{display:block!important;width:100%!important;height:calc(100dvh - 118px)!important;min-height:540px!important;border:1px solid #262e3d!important;border-radius:10px!important;background:#000!important}',
    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher .l-cta-wrap{display:flex!important;flex-wrap:wrap!important;gap:10px!important;margin:0 0 16px!important}',
    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher .l-cta{display:inline-flex!important;align-items:center!important;justify-content:center!important;gap:8px!important;padding:12px 18px!important;min-height:44px!important;border-radius:8px!important;background:#ffb000!important;color:#000!important;font:800 13.5px/1.1 system-ui,-apple-system,sans-serif!important;border:0!important;cursor:pointer!important;text-decoration:none!important;white-space:normal!important;text-align:center!important}',
    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher .l-cta:hover{filter:brightness(1.08)}',
    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher .l-grid{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(210px,1fr))!important;gap:10px!important;margin:0!important;padding:0!important;overflow:visible!important;flex-wrap:wrap!important}',
    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher .l-card{display:flex!important;flex-direction:column!important;align-items:flex-start!important;justify-content:flex-start!important;gap:4px!important;width:100%!important;min-width:0!important;height:auto!important;min-height:64px!important;margin:0!important;padding:11px 12px!important;background:#0e1218!important;border:1px solid #262e3d!important;border-radius:8px!important;color:#e8edf5!important;text-align:left!important;white-space:normal!important;overflow:visible!important;cursor:pointer!important;transition:border-color .15s,background .15s!important;text-decoration:none!important}',
    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher .l-card:hover,html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher .l-card.is-active{border-color:#ffb000!important;background:#141a24!important}',
    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher .l-card b{display:block!important;font:800 12px/1.25 monospace!important;color:#ffb000!important;letter-spacing:.03em!important;white-space:normal!important}',
    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher .l-card span{display:block!important;font:400 12px/1.35 system-ui,-apple-system,sans-serif!important;color:#cbd5e1!important;white-space:normal!important}',
    '@media(max-width:980px){html:root:root:root body.dt1563-term-clean #dt393-global-head{display:none!important}html:root:root:root body.dt1563-term-clean.dt1563-term-clean #app#app{padding:0 0 calc(76px + env(safe-area-inset-bottom,0px))!important;max-width:none!important;width:100%!important}html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher{margin:0!important;padding:0!important;border:0!important;border-radius:0!important;max-width:none!important;background:#000!important}html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher .l-embed-wrap{margin:0!important}html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher .l-embed-bar{padding:5px 8px!important;margin:0!important;background:#05070a!important;border-bottom:1px solid #1f2633!important}html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher .l-embed-frame{border:0!important;border-radius:0!important;height:calc(100dvh - 152px)!important;min-height:480px!important}}',
    '@media(max-width:640px){html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher .l-cta{width:100%!important}html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher .l-grid{grid-template-columns:1fr!important}}'
  ].join('\n');
  (doc.head || doc.documentElement).appendChild(style);

  function renderLauncher() {
    const app = doc.getElementById('app');
    const tela = app?.dataset?.tela || '';
    const isTerm = tela ? tela === 'term' : (typeof root.tab !== 'undefined' && root.tab === 'term');
    doc.body.classList.toggle('dt1563-term-clean', !!isTerm);
    if (isTerm) {
      // Impede terminal-mobile-v1109.js de reativar #v421-gp / tm9-dock na aba Terminal
      doc.body.classList.remove('tpro-mobile');
      doc.querySelectorAll('.tm9-sheet,.tm9-picker').forEach((el) => el.remove());
    }
    const existing = doc.getElementById('dt1563-launcher');
    if (!isTerm) {
      existing?.remove();
      return;
    }
    if (!app) return;
    /* v1732/v1733: aviso de avião abre na tela AVIOES; o de tensão, na TENSAO */
    try { if (typeof GO !== 'undefined' && (GO.r === 'avioes' || GO.r === 'tensao')) { const fn = GO.r.toUpperCase(); GO.r = null; if (isMobileOrPwa()) pendingEmbedOpts = { fn }; else { root.location.assign(buildUrl({ fn })); return; } } } catch {}
    if (existing) {
      if (pendingEmbedOpts && isMobileOrPwa()) {
        syncEmbedFrame(pendingEmbedOpts, false);
        pendingEmbedOpts = null;
      }
      return;
    }

    const mobile = isMobileOrPwa();
    const targetAttr = mobile ? '' : ' target="' + WIN_NAME + '" rel="noopener"';
    const initOpts = pendingEmbedOpts || { fn: 'GIP', tk: root.DiarioBarraContexto?.focoAtual?.() || 'IBOV' };
    pendingEmbedOpts = null;
    const initEmbedUrl = buildUrl(Object.assign({}, initOpts, { embed: '1' }));
    const initFsUrl = buildUrl(Object.assign({}, initOpts, { embed: '' }));

    const cardsHtml =
      '<div class="l-grid">' +
        '<a class="l-card" href="terminal.html?fn=GIP&tk=IBOV"' + targetAttr + ' data-dt1563-open="GIP"><b>GIP · GRÁFICO DESTAQUE</b><span>Gráfico Bloomberg + Mapa Mundial + Monitor</span></a>' +
        '<a class="l-card" href="terminal.html?fn=LAUNCHPAD"' + targetAttr + ' data-dt1563-open="LAUNCHPAD"><b>LAUNCHPAD · 4 QUADRANTES</b><span>WEI, CMDS, WCRS e WB redimensionáveis</span></a>' +
        '<a class="l-card" href="terminal.html?fn=HS&tk=IBOV"' + targetAttr + ' data-dt1563-open="HS"><b>HS · ANÁLISE DE SPREAD</b><span>Dual-line, histograma, curva normal, Notícias e ECO</span></a>' +
        '<a class="l-card" href="terminal.html?fn=MAPA"' + targetAttr + ' data-dt1563-open="MAPA"><b>WMAP · MAPA MUNDIAL</b><span>Mapa macro completo + Raio-X BIS/FMI/Eurostat</span></a>' +
        '<a class="l-card" href="terminal.html?fn=PULSO"' + targetAttr + ' data-dt1563-open="PULSO"><b>PULSO · SENTIMENTO</b><span>Medo &amp; Ganância B3, EUA, Cripto e Fiscal</span></a>' +
        '<a class="l-card" href="terminal.html?fn=FICHA&tk=IBOV"' + targetAttr + ' data-dt1563-open="FICHA"><b>FICHA DO ATIVO</b><span>Gráfico + Múltiplos B3 + Notícias do papel</span></a>' +
        '<a class="l-card" href="terminal.html?fn=BIBLIOTECA"' + targetAttr + ' data-dt1563-open="BIBLIOTECA"><b>BIBLIOTECA · 14 ESTRATÉGIAS</b><span>Diagramas, mapas mentais, regras e gestão</span></a>' +
        '<a class="l-card" href="terminal.html?fn=COPOM"' + targetAttr + ' data-dt1563-open="COPOM"><b>COPOM / WIRP · JUROS</b><span>Curva DI Futuro, Selic e Boletim Focus</span></a>' +
        '<a class="l-card" href="terminal.html?fn=REL"' + targetAttr + ' data-dt1563-open="REL"><b>REL · RELAÇÕES</b><span>Regime atual e correlações entre mercados</span></a>' +
        '<a class="l-card" href="terminal.html?fn=HIST"' + targetAttr + ' data-dt1563-open="HIST"><b>HIST · BIBLIOTECA HISTÓRICA</b><span>Marcos históricos, crises e ciclos macro</span></a>' +
        '<a class="l-card" href="terminal.html?fn=CEN"' + targetAttr + ' data-dt1563-open="CEN"><b>CEN · CENÁRIOS CONDICIONAIS</b><span>Impacto histórico por choque de mercado</span></a>' +
        '<a class="l-card" href="terminal.html?fn=PESQ"' + targetAttr + ' data-dt1563-open="PESQ"><b>PESQ · PESQUISA COMPARATIVA</b><span>Comparação de múltiplos e performance</span></a>' +
      '</div>';

    const box = doc.createElement('section');
    box.id = 'dt1563-launcher';
    box.setAttribute('aria-label', 'Terminal Bloomberg');

    if (mobile) {
      box.innerHTML =
        '<div id="dt1563-embed-wrap" class="l-embed-wrap">' +
          '<div class="l-embed-bar">' +
            '<span class="l-kicker" style="margin:0!important">TERMINAL BLOOMBERG PRO · INTEGRADO</span>' +
            '<a class="l-fs-btn" href="' + initFsUrl + '" data-dt1563-fullscreen="1">Tela cheia ↗</a>' +
          '</div>' +
          '<iframe id="dt1563-embed-frame" class="l-embed-frame" title="Terminal Bloomberg" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" src="' + initEmbedUrl + '" loading="eager"></iframe>' +
        '</div>';
      app.prepend(box);
      const frame = doc.getElementById('dt1563-embed-frame');
      if (frame) {
        frame.addEventListener('load', () => {
          frame.dataset.loaded = '1';
          pushAccountSync();
        });
      }
      markActiveCard(initOpts.fn || 'GIP');
    } else {
      box.innerHTML =
        '<div class="l-kicker">TERMINAL BLOOMBERG PRO · TELA DEDICADA</div>' +
        '<h2>Terminal em tela dedicada (sem menus do Diário)</h2>' +
        '<p>O modo antigo foi removido. Clique abaixo para abrir o novo Terminal Bloomberg em janela dedicada com gráficos, Mapa Mundial, Spreads, Pulso, Fichas e a Biblioteca das 14 Estratégias.</p>' +
        '<div class="l-cta-wrap">' +
          '<a class="l-cta" href="terminal.html?fn=GIP&tk=IBOV"' + targetAttr + ' data-dt1563-open="GIP">Abrir Terminal Bloomberg (GIP) ↗</a>' +
        '</div>' +
        cardsHtml;
      app.prepend(box);
    }
  }

  doc.addEventListener('click', (e) => {
    const fsBtn = e.target?.closest?.('[data-dt1563-fullscreen]');
    if (fsBtn) {
      e.preventDefault();
      const href = fsBtn.getAttribute('href') || 'terminal.html?fn=GIP&tk=IBOV';
      try { root.location.assign(href); } catch { root.location.href = href; }
      return;
    }
    const btn = e.target?.closest?.('[data-dt1563-open]');
    if (btn) {
      e.preventDefault();
      const fn = btn.getAttribute('data-dt1563-open') || 'GIP';
      const tk = root.DiarioBarraContexto?.focoAtual?.() || 'IBOV';
      abrir({ fn, tk });
      return;
    }
    // No desktop, clicar no item de menu "Terminal" também abre a janela dedicada lado a lado;
    // no celular/PWA, abre direto na aba Terminal com o iframe integrado.
    const navTerm = e.target?.closest?.('[data-tab="term"], [data-dt393-route="term"], [data-rota="term"]');
    if (navTerm && !isMobileOrPwa()) {
      const tk = root.DiarioBarraContexto?.focoAtual?.() || 'IBOV';
      abrir({ fn: 'GIP', tk });
    }
  }, true);

  // Envolve trRoda legado para redirecionar comandos
  function wrapTrRoda() {
    if (typeof root.trRoda === 'function' && !root.trRoda.__dt1563) {
      const fn = function (cmd) {
        if (cmd && String(cmd).trim()) {
          abrir({ cmd: String(cmd).trim() });
          return true;
        }
        return abrir({ fn: 'GIP' });
      };
      fn.__dt1563 = true;
      root.trRoda = fn;
    }
  }

  doc.addEventListener('diario:tela', () => { wrapTrRoda(); renderLauncher(); });
  doc.addEventListener('diario:render', () => { wrapTrRoda(); renderLauncher(); });
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', () => { wrapTrRoda(); renderLauncher(); }, { once: true });
  else { wrapTrRoda(); renderLauncher(); }

  function handleAureaIntent(data) {
    if (!data || data.type !== 'dt1571:aurea' || !data.ticker) return;
    const tk = String(data.ticker).toUpperCase();
    try {
      if (root.DiarioBarraContexto?.selecionar) root.DiarioBarraContexto.selecionar(tk);
      if (typeof root.abrirAnalistaIA === 'function') { root.abrirAnalistaIA(tk); return; }
      if (root.DiarioAnalistaIA?.abrir) { root.DiarioAnalistaIA.abrir(tk); return; }
      const abre = doc.querySelector('[data-ia-topo]') || doc.querySelector('#economista-flutuante .wf-chat-launcher') || doc.querySelector('.wf-chat-launcher');
      const painel = doc.getElementById('wf-chat-panel');
      if (painel || abre) {
        if (painel && painel.hidden && abre) abre.click();
        else if (!painel && abre) abre.click();
        if (painel && painel.hidden) {
          painel.hidden = false;
          doc.body.classList.add('dt414-chat-open');
        }
        const perTxt = data.per ? ' (' + data.per + ')' : '';
        const pxTxt = data.px ? ' a ' + data.px : '';
        const promptTxt = 'Analise ' + tk + perTxt + pxTxt + ' considerando tendência de preço, valuation e cenário macro atual.';
        let tries = 0;
        const fillTa = () => {
          const ta = doc.querySelector('#wf-chat-panel textarea');
          if (ta) {
            ta.value = promptTxt;
            ta.dispatchEvent(new Event('input', { bubbles: true }));
            ta.focus();
            return;
          }
          if (++tries < 15 && root.requestAnimationFrame) root.requestAnimationFrame(fillTa);
        };
        fillTa();
        return;
      }
      if (typeof root.irPara === 'function') { root.irPara('analises'); return; }
      const btn = doc.querySelector('[data-tab="analises"], [data-dt393-route="analises"], [data-rota="analises"]');
      if (btn) btn.click();
    } catch {}
  }
  try {
    const qAurea = new URLSearchParams(root.location.search).get('aurea');
    if (qAurea) {
      setTimeout(() => handleAureaIntent({ type: 'dt1571:aurea', ticker: qAurea }), 450);
    }
  } catch {}
  /* v1705: SESS e CQ são globais do núcleo declarados com let/const e não viram window.SESS/window.CQ. Lidos pelo window, a conta e o Profit iam vazios para o Terminal. */
  const contaDoApp = () => { try { return typeof SESS !== 'undefined' && SESS ? SESS : root.SESS || null; } catch { return root.SESS || null; } };
  const cotacoesDoApp = () => { try { return typeof CQ !== 'undefined' && CQ ? CQ : root.CQ || null; } catch { return root.CQ || null; } };
  function buildAccountPayload() {
    let user = null, edgeAt = null, edgeExp = 0;
    const conta = contaDoApp(), cot = cotacoesDoApp();
    try {
      if (conta && conta.uid) {
        user = { uid: conta.uid, email: conta.email || '' };
        if (conta.at) { edgeAt = conta.at; edgeExp = Number(conta.exp || 0); }
      }
    } catch {}
    let profit = {}, profitSaved = {};
    try {
      if (cot?.pf && typeof cot.pf === 'object') profit = cot.pf;
      if (cot?.saved && typeof cot.saved === 'object') profitSaved = cot.saved;
    } catch {}
    // v1652: a grade de opções que a ponte do Profit manda vai junto, para o OMON do Terminal mostrar os mesmos números do Research.
    let opcoes = null;
    try {
      const rows = root.OPG?.rows || (typeof OPG !== 'undefined' ? OPG.rows : null);
      if (Array.isArray(rows) && rows.length) opcoes = rows.slice(0, 40).map((r) => ({ ativo: r.ativo, spot: r.spot, updated_at: r.updated_at, series: r.series }));
      else if (typeof root.opgCarrega === 'function' && conta) root.opgCarrega();
    } catch {}
    return { type: 'dt1575:account-sync', user, edgeAt, edgeExp, profit, profitSaved, carteira: carteiraDoApp(), alertas: alertasDoApp(), opcoes, ts: Date.now() };
  }
  /* v1730: carteira e alertas para o PORT e o ALRT do Terminal. Só entre janelas do próprio app, neste aparelho. */
  const estadoDoApp = () => { try { return typeof S !== 'undefined' && S ? S : root.S || null; } catch { return root.S || null; } };
  let cartMemo = null;
  function carteiraDoApp() {
    if (cartMemo && Date.now() - cartMemo.em < 20000) return cartMemo;
    try {
      const c = root.pfCalc?.(); if (!c) return cartMemo;
      cartMemo = { em: Date.now(), v: c.v, res: c.res, resPct: c.resPct, prov: c.prov, dia: c.dia, diaPct: c.diaPct, pos: (c.pos || []).map((p) => ({ tk: p.tk, nome: p.nome, q: p.q, pm: p.pm, pa: p.pa, d1: p.d1, v: p.v, pc: p.pc, peso: p.peso, setor: p.setor, mk: p.mk, cl: p.cl, moeda: p.moeda })) };
    } catch {}
    return cartMemo;
  }
  function alertasDoApp() { const e = estadoDoApp(); return e ? (e.ax?.alpx || []).map((a) => ({ id: a.id, s: a.s, c: a.c, op: a.op, v: a.v, dp: a.dp, fired: a.fired || null })) : null; }
  function alertaDoTerminal(m) {
    const e = estadoDoApp(); if (!e || typeof save !== 'function') return; const ax = e.ax ?? (e.ax = {}), l = ax.alpx ?? (ax.alpx = []);
    if (m.acao === 'apaga') { if (!l.some((a) => a.id === m.id)) return; ax.alpx = l.filter((a) => a.id !== m.id); }
    else if (m.acao === 'cria') {
      const tk = String(m.tk || '').toUpperCase(), v = Number(m.v); if (!/^[A-Z0-9.!]{2,12}$/.test(tk) || !(v > 0) || !['>', '<'].includes(m.op) || l.filter((a) => !a.fired).length >= 20) return;
      if (l.some((a) => !a.fired && a.c === tk && a.op === m.op && a.v === v)) return; // o mesmo pedido chega por mais de um canal
      l.push({ id: 't' + Date.now().toString(36), s: simboloDoAlerta(tk), c: tk, op: m.op, v, dp: v < 10 ? 4 : 2, em: Date.now(), orig: 'terminal' });
    } else return;
    save(); try { turnoPushSync(true); } catch {} pushAccountSync();
  }
  /** Símbolo que o vigia de preços entende: ação da B3 ou o mesmo código das listas de Cotações. */
  function simboloDoAlerta(tk) { if (/^[A-Z]{4}\d/.test(tk)) return 'BMFBOVESPA:' + tk; const c = cotacoesDoApp(); for (const l of Object.values(c?.d || {})) { const i = l?.itens?.find((x) => String(x.c || '').replace(/[^A-Z0-9]/gi, '').toUpperCase() === tk); if (i) return i.s; } return tk; }
  const ROTAS_TERM = ['ops', 'dia', 'carteiras', 'analises', 'estudos', 'imposto', 'mercado', 'home', 'mais'];
  function irPeloTerminal(r) { if (ROTAS_TERM.includes(r)) { root.DiarioRotas?.navigate?.(r); try { root.focus(); } catch {} } }
  try { const r = new URLSearchParams(root.location.search).get('ir'); if (r) { root.addEventListener('load', () => setTimeout(() => irPeloTerminal(r), 600), { once: true }); root.history.replaceState(null, '', root.location.pathname + root.location.hash); } } catch {}

  function pushAccountSync() {
    const payload = buildAccountPayload();
    try {
      const frame = doc.getElementById('dt1563-embed-frame');
      if (frame && frame.contentWindow) frame.contentWindow.postMessage(payload, root.location.origin);
    } catch {}
    try {
      if (termWin && !termWin.closed) termWin.postMessage(payload, root.location.origin);
    } catch {}
    try {
      if (bc) bc.postMessage(payload);
    } catch {}
  }

  function onBridgeMessage(data) {
    if (!data || typeof data !== 'object') return;
    if (data.type === 'dt1571:aurea') { handleAureaIntent(data); return; }
    if (data.type === 'dt1575:request-sync') { pushAccountSync(); }
    if (data.type === 'dt1730:alerta') alertaDoTerminal(data);
    if (data.type === 'dt1730:ir') irPeloTerminal(String(data.rota || ''));
  }

  doc.addEventListener('diario:profit-cotacoes', pushAccountSync);
  doc.addEventListener('diario:render', pushAccountSync);
  try { root.addEventListener('message', (e) => { if (e.origin === root.location.origin) onBridgeMessage(e.data); }); } catch {}
  try { if (bc) bc.addEventListener('message', (e) => onBridgeMessage(e.data)); } catch {}

  root.DiarioTerminalPro = Object.freeze({ VERSION: 'v1576', url: buildUrl, abrir, pushAccountSync });
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
