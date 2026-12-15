/* Diário de Trader v1563 — Lançador e Roteador Único do Terminal Bloomberg Independente
 * Substitui 100% do modo antigo do Terminal: qualquer entrada do Diário (Menu, Ficha, Pulso, Biblioteca, Screeners)
 * abre o novo terminal.html em aba/janela dedicada para uso simultâneo com o Diário.
 */
(function (root, doc) {
  'use strict';
  if (!root || !doc || root.DiarioTerminalPro) return;

  const WIN_NAME = 'diario_terminal_bloomberg';
  const CHANNEL_NAME = 'diario-terminal-v1563';
  let termWin = null;
  let bc = null;
  try { bc = new BroadcastChannel(CHANNEL_NAME); } catch {}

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
      bar.style.cssText = 'position:fixed;bottom:18px;right:18px;z-index:99999;background:#090b0f;border:1px solid #ffb000;color:#e8edf5;padding:10px 14px;border-radius:6px;box-shadow:0 12px 30px rgba(0,0,0,.7);display:flex;align-items:center;gap:10px;font:600 12px/1.3 system-ui,-apple-system,sans-serif';
      doc.body.appendChild(bar);
    }
    bar.innerHTML = '<span>Terminal Bloomberg pronto em nova janela:</span>' +
      '<a href="' + url + '" target="' + WIN_NAME + '" rel="noopener" style="background:#ffb000;color:#000;padding:5px 10px;border-radius:4px;font-weight:800;text-decoration:none">Abrir agora ↗</a>' +
      '<button type="button" aria-label="Fechar" style="background:none;border:0;color:#94a3b8;font-size:15px;cursor:pointer;padding:2px 4px">✕</button>';
    bar.querySelector('button')?.addEventListener('click', () => bar.remove());
    setTimeout(() => { if (bar.isConnected) bar.remove(); }, 10000);
  }

  function abrir(opts = {}) {
    const url = buildUrl(opts);
    // Se já houver uma janela aberta, envia comando em tempo real via BroadcastChannel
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

  /* ---------- Substitui a aba `term` antiga por Launcher Bloomberg limpo ---------- */
  const style = doc.createElement('style');
  style.textContent = [
    '#dt1563-launcher{max-width:980px;margin:18px auto;padding:20px;background:#07090d;border:1px solid #262e3d;border-radius:10px;color:#e8edf5;font-family:system-ui,-apple-system,sans-serif}',
    '#dt1563-launcher .l-kicker{font:800 11px/1 monospace;letter-spacing:.08em;color:#ffb000;text-transform:uppercase;margin-bottom:6px}',
    '#dt1563-launcher h2{margin:0 0 8px;font-size:22px;color:#fff}',
    '#dt1563-launcher p{margin:0 0 16px;color:#94a3b8;font-size:13.5px;line-height:1.45}',
    '#dt1563-launcher .l-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin-bottom:16px}',
    '#dt1563-launcher .l-card{display:flex;flex-direction:column;align-items:flex-start;gap:4px;padding:12px 14px;background:#0e1218;border:1px solid #262e3d;border-radius:6px;color:#e8edf5;text-align:left;cursor:pointer;transition:border-color .15s,background .15s}',
    '#dt1563-launcher .l-card:hover{border-color:#ffb000;background:#141a24}',
    '#dt1563-launcher .l-card b{font:800 12px/1.2 monospace;color:#ffb000;letter-spacing:.04em}',
    '#dt1563-launcher .l-card span{font-size:12px;color:#cbd5e1}',
    '#dt1563-launcher .l-cta{display:inline-flex;align-items:center;gap:8px;padding:10px 18px;border-radius:6px;background:#ffb000;color:#000;font:800 13px/1 monospace;border:0;cursor:pointer;text-decoration:none}',
    '#dt1563-launcher .l-cta:hover{filter:brightness(1.08)}',
    'body.dt1563-term-clean #trm,body.dt1563-term-clean .trm,body.dt1563-term-clean #bbg-keys,body.dt1563-term-clean #v421-gp,body.dt1563-term-clean .trm-root{display:none!important}'
  ].join('\n');
  (doc.head || doc.documentElement).appendChild(style);

  function renderLauncher() {
    const app = doc.getElementById('app');
    const isTerm = (typeof root.tab !== 'undefined' && root.tab === 'term') || app?.dataset?.tela === 'term';
    doc.body.classList.toggle('dt1563-term-clean', !!isTerm);
    const existing = doc.getElementById('dt1563-launcher');
    if (!isTerm) {
      existing?.remove();
      return;
    }
    if (!app || existing) return;
    const box = doc.createElement('section');
    box.id = 'dt1563-launcher';
    box.setAttribute('aria-label', 'Terminal Bloomberg Independente');
    box.innerHTML =
      '<div class="l-kicker">TERMINAL BLOOMBERG PRO · JANELA INDEPENDENTE</div>' +
      '<h2>Terminal em tela dedicada (sem menus do Diário)</h2>' +
      '<p>O modo antigo foi aposentado. O novo Terminal abre em janela/aba separada para você acompanhar gráficos, Mapa Mundial, Spreads, Pulso, Fichas e a Biblioteca das 14 Estratégias lado a lado com o seu Diário — com divisórias arrastáveis em tela cheia.</p>' +
      '<div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:16px">' +
        '<a class="l-cta" href="terminal.html?fn=GIP&tk=IBOV" target="' + WIN_NAME + '" rel="noopener" data-dt1563-open="GIP">Abrir Terminal Bloomberg (GIP) ↗</a>' +
      '</div>' +
      '<div class="l-grid">' +
        '<button type="button" class="l-card" data-dt1563-open="GIP"><b>GIP · GRÁFICO DESTAQUE</b><span>Gráfico Bloomberg + Mapa Mundial + Monitor</span></button>' +
        '<button type="button" class="l-card" data-dt1563-open="LAUNCHPAD"><b>LAUNCHPAD · 4 QUADRANTES</b><span>WEI, CMDS, WCRS e WB redimensionáveis</span></button>' +
        '<button type="button" class="l-card" data-dt1563-open="HS"><b>HS · ANÁLISE DE SPREAD</b><span>Dual-line, histograma, curva normal, Notícias e ECO</span></button>' +
        '<button type="button" class="l-card" data-dt1563-open="MAPA"><b>WMAP · MAPA MUNDIAL</b><span>Mapa macro completo + Raio-X BIS/FMI/Eurostat</span></button>' +
        '<button type="button" class="l-card" data-dt1563-open="PULSO"><b>PULSO · SENTIMENTO</b><span>Medo &amp; Ganância B3, EUA, Cripto e Fiscal</span></button>' +
        '<button type="button" class="l-card" data-dt1563-open="FICHA"><b>FICHA DO ATIVO</b><span>Gráfico + Múltiplos B3 + Notícias do papel</span></button>' +
        '<button type="button" class="l-card" data-dt1563-open="BIBLIOTECA"><b>BIBLIOTECA · 14 ESTRATÉGIAS</b><span>Diagramas, mapas mentais, regras e gestão</span></button>' +
        '<button type="button" class="l-card" data-dt1563-open="COPOM"><b>COPOM / WIRP · JUROS</b><span>Curva DI Futuro, Selic e Boletim Focus</span></button>' +
        '<button type="button" class="l-card" data-dt1563-open="REL"><b>REL · RELAÇÕES</b><span>Regime atual e correlações entre mercados</span></button>' +
        '<button type="button" class="l-card" data-dt1563-open="HIST"><b>HIST · BIBLIOTECA HISTÓRICA</b><span>Marcos históricos, crises e ciclos macro</span></button>' +
        '<button type="button" class="l-card" data-dt1563-open="CEN"><b>CEN · CENÁRIOS CONDICIONAIS</b><span>Impacto histórico por choque de mercado</span></button>' +
        '<button type="button" class="l-card" data-dt1563-open="PESQ"><b>PESQ · PESQUISA COMPARATIVA</b><span>Comparação de múltiplos e performance</span></button>' +
      '</div>';
    app.prepend(box);
  }

  doc.addEventListener('click', (e) => {
    const btn = e.target?.closest?.('[data-dt1563-open]');
    if (btn) {
      e.preventDefault();
      const fn = btn.getAttribute('data-dt1563-open') || 'GIP';
      const tk = root.DiarioBarraContexto?.focoAtual?.() || 'IBOV';
      abrir({ fn, tk });
      return;
    }
    // Intercepta clique direto no item de menu "Terminal" para abrir imediatamente a janela independente
    const navTerm = e.target?.closest?.('[data-tab="term"], [data-dt393-route="term"], [data-rota="term"]');
    if (navTerm) {
      const tk = root.DiarioBarraContexto?.focoAtual?.() || 'IBOV';
      abrir({ fn: 'GIP', tk });
    }
  }, true);

  // Envolve trRoda legado para redirecionar comandos diretamente para o novo Terminal Bloomberg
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

  root.DiarioTerminalPro = Object.freeze({ VERSION: 'v1563', url: buildUrl, abrir });
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
