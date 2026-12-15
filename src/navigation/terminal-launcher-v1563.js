/* Diário de Trader v1564 — Lançador e Roteador Único do Terminal Bloomberg Independente
 * Substitui 100% do modo antigo do Terminal (PC e celular/PWA):
 * - Oculta integralmente qualquer resquício do modo antigo (#v421-gp, #trm, #trgrid, #tf413, tm9-*).
 * - No celular e iOS PWA standalone, abre terminal.html diretamente na tela cheia via location.assign
 *   (evitando bloqueio silencioso de window.open no iOS Home Screen PWA).
 * - No PC, abre em aba/janela dedicada para uso lado a lado com o Diário, com fallback seguro.
 */
(function (root, doc) {
  'use strict';
  if (!root || !doc || root.DiarioTerminalPro) return;

  const WIN_NAME = 'diario_terminal_bloomberg';
  const CHANNEL_NAME = 'diario-terminal-v1563';
  let termWin = null;
  let bc = null;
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
    const qs = p.toString();
    return 'terminal.html' + (qs ? '?' + qs : '?fn=GIP');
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
    const allowSameTab = opts.allowSameTab !== false;

    // No celular ou iOS PWA standalone, window.open falha silenciosamente: navegar direto para terminal.html
    if (opts.sameTab === true || (allowSameTab && isMobileOrPwa())) {
      try {
        root.location.assign(url);
        return true;
      } catch {
        root.location.href = url;
        return true;
      }
    }

    // Se já houver uma janela aberta no desktop, envia comando em tempo real via BroadcastChannel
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

  /* ---------- Substitui 100% da aba `term` antiga por Launcher Bloomberg limpo ---------- */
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

    'html:root:root:root body.dt1563-term-clean.dt1563-term-clean #app#app{padding:14px 12px calc(96px + env(safe-area-inset-bottom,0px))!important;box-sizing:border-box!important}',

    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher{display:block!important;box-sizing:border-box!important;width:100%!important;max-width:980px!important;margin:6px auto 18px!important;padding:18px 16px!important;background:#07090d!important;border:1px solid #262e3d!important;border-radius:12px!important;color:#e8edf5!important;font-family:system-ui,-apple-system,sans-serif!important;overflow:visible!important}',
    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher *{box-sizing:border-box!important}',
    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher .l-kicker{display:block!important;font:800 11px/1.2 monospace!important;letter-spacing:.08em!important;color:#ffb000!important;text-transform:uppercase!important;margin:0 0 8px!important}',
    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher h2{display:block!important;margin:0 0 8px!important;font:800 20px/1.25 system-ui,-apple-system,sans-serif!important;color:#fff!important;letter-spacing:-.01em!important;text-transform:none!important}',
    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher p{display:block!important;margin:0 0 16px!important;color:#94a3b8!important;font:400 13.5px/1.45 system-ui,-apple-system,sans-serif!important}',
    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher .l-cta-wrap{display:flex!important;flex-wrap:wrap!important;gap:10px!important;margin:0 0 16px!important}',
    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher .l-cta{display:inline-flex!important;align-items:center!important;justify-content:center!important;gap:8px!important;padding:12px 18px!important;min-height:44px!important;border-radius:8px!important;background:#ffb000!important;color:#000!important;font:800 13.5px/1.1 system-ui,-apple-system,sans-serif!important;border:0!important;cursor:pointer!important;text-decoration:none!important;white-space:normal!important;text-align:center!important}',
    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher .l-cta:hover{filter:brightness(1.08)}',
    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher .l-grid{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(210px,1fr))!important;gap:10px!important;margin:0!important;padding:0!important;overflow:visible!important;flex-wrap:wrap!important}',
    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher .l-card{display:flex!important;flex-direction:column!important;align-items:flex-start!important;justify-content:flex-start!important;gap:4px!important;width:100%!important;min-width:0!important;height:auto!important;min-height:68px!important;margin:0!important;padding:12px 14px!important;background:#0e1218!important;border:1px solid #262e3d!important;border-radius:8px!important;color:#e8edf5!important;text-align:left!important;white-space:normal!important;overflow:visible!important;cursor:pointer!important;transition:border-color .15s,background .15s!important;text-decoration:none!important}',
    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher .l-card:hover{border-color:#ffb000!important;background:#141a24!important}',
    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher .l-card b{display:block!important;font:800 12px/1.25 monospace!important;color:#ffb000!important;letter-spacing:.03em!important;white-space:normal!important}',
    'html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher .l-card span{display:block!important;font:400 12px/1.35 system-ui,-apple-system,sans-serif!important;color:#cbd5e1!important;white-space:normal!important}',
    '@media(max-width:640px){html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher .l-cta{width:100%!important}html:root:root:root body.dt1563-term-clean #app#app #dt1563-launcher .l-grid{grid-template-columns:1fr!important}}'
  ].join('\n');
  (doc.head || doc.documentElement).appendChild(style);

  function renderLauncher() {
    const app = doc.getElementById('app');
    const isTerm = (typeof root.tab !== 'undefined' && root.tab === 'term') || app?.dataset?.tela === 'term';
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
    if (!app || existing) return;
    const mobile = isMobileOrPwa();
    const targetAttr = mobile ? '' : ' target="' + WIN_NAME + '" rel="noopener"';
    const box = doc.createElement('section');
    box.id = 'dt1563-launcher';
    box.setAttribute('aria-label', 'Terminal Bloomberg Independente');
    box.innerHTML =
      '<div class="l-kicker">TERMINAL BLOOMBERG PRO · TELA DEDICADA</div>' +
      '<h2>Terminal em tela dedicada (sem menus do Diário)</h2>' +
      '<p>O modo antigo foi removido. Toque abaixo para abrir o novo Terminal Bloomberg em tela cheia com gráficos, Mapa Mundial, Spreads, Pulso, Fichas e a Biblioteca das 14 Estratégias.</p>' +
      '<div class="l-cta-wrap">' +
        '<a class="l-cta" href="terminal.html?fn=GIP&tk=IBOV"' + targetAttr + ' data-dt1563-open="GIP">Abrir Terminal Bloomberg (GIP) ↗</a>' +
      '</div>' +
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
    app.prepend(box);
  }

  doc.addEventListener('click', (e) => {
    const btn = e.target?.closest?.('[data-dt1563-open]');
    if (btn) {
      e.preventDefault();
      const fn = btn.getAttribute('data-dt1563-open') || 'GIP';
      const tk = root.DiarioBarraContexto?.focoAtual?.() || 'IBOV';
      abrir({ fn, tk, allowSameTab: true });
      return;
    }
    // No desktop, clicar no item de menu "Terminal" também abre a janela dedicada lado a lado;
    // no celular/PWA, exibe o launcher limpo da aba Terminal sem bloquear a navegação.
    const navTerm = e.target?.closest?.('[data-tab="term"], [data-dt393-route="term"], [data-rota="term"]');
    if (navTerm && !isMobileOrPwa()) {
      const tk = root.DiarioBarraContexto?.focoAtual?.() || 'IBOV';
      abrir({ fn: 'GIP', tk, allowSameTab: false });
    }
  }, true);

  // Envolve trRoda legado para redirecionar comandos no desktop sem sair da página em testes/mobile
  function wrapTrRoda() {
    if (typeof root.trRoda === 'function' && !root.trRoda.__dt1563) {
      const fn = function (cmd) {
        if (cmd && String(cmd).trim()) {
          abrir({ cmd: String(cmd).trim(), allowSameTab: false });
          return true;
        }
        return abrir({ fn: 'GIP', allowSameTab: false });
      };
      fn.__dt1563 = true;
      root.trRoda = fn;
    }
  }

  doc.addEventListener('diario:tela', () => { wrapTrRoda(); renderLauncher(); });
  doc.addEventListener('diario:render', () => { wrapTrRoda(); renderLauncher(); });
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', () => { wrapTrRoda(); renderLauncher(); }, { once: true });
  else { wrapTrRoda(); renderLauncher(); }

  root.DiarioTerminalPro = Object.freeze({ VERSION: 'v1564', url: buildUrl, abrir });
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
