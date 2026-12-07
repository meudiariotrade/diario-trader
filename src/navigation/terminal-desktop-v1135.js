/* v1135/v1137 — Terminal no PC no estilo Profit: uma faixa de menu e uma faixa do gráfico, com menus suspensos.
 * - Faixa de cima: categorias (MERCADOS, GRÁFICOS…) + "Painéis ▾" (Gráfico Pro, Macro Global, workspaces) + "⋯".
 * - Faixa do gráfico: ativo, ⏱ tempo gráfico, Linha/Candles, "fx Indicadores ▾", Ferramentas ▾ e "Comparar ▾".
 * - Logo do ativo no cabeçalho.
 * Só atua no PC (sem body.tpro-mobile) e na aba Terminal. Move os controles existentes para dentro dos menus
 * (não duplica nem recria); os cliques continuam nos mesmos atributos data-*. Sem timers.
 */
(function (root, doc) {
  'use strict';
  if (!doc || root.DiarioTerminalDesktop) return;
  const g = (fn, fb) => { try { const v = fn(); return v === undefined ? fb : v; } catch { return fb; } };
  const ativo = () => g(() => tab, '') === 'term' && !doc.body.classList.contains('tpro-mobile') && !root.matchMedia?.('(max-width: 860px)').matches;
  const SVG = d => '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const IC = {
    tempo: SVG('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    fx: SVG('<path d="M14 4h-2.5A2.5 2.5 0 0 0 9 6.5V20M6 10h7"/><path d="M14 13l6 7m0-7l-6 7"/>'),
    comparar: SVG('<path d="M4 17l5-6 4 3 7-8"/><path d="M4 20h16"/>'),
    paineis: SVG('<rect x="3" y="4" width="7" height="7" rx="1.5"/><rect x="14" y="4" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
    mais: SVG('<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>'),
    seta: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>'
  };
  const FREQ = { D: 'Diário', S: 'Semanal', M: 'Mensal' };
  let agendado = false;

  /* Menu suspenso genérico: botão + painel; os itens são controles existentes movidos para dentro. */
  function menu(host, id, titulo, icone, antesDe) {
    let wrap = host.querySelector(':scope > [data-td9-menu="' + id + '"]');
    if (!wrap) {
      wrap = doc.createElement('div'); wrap.className = 'td9-menu'; wrap.dataset.td9Menu = id;
      wrap.innerHTML = '<button type="button" class="td9-menu-btn" data-td9-abre="' + id + '" aria-haspopup="true" aria-expanded="false" title="' + titulo + '"></button><div class="td9-pop" role="menu" hidden></div>';
      if (antesDe && antesDe.parentElement === host) antesDe.before(wrap); else host.append(wrap);
    }
    return { wrap, pop: wrap.querySelector('.td9-pop'), btn: wrap.querySelector('.td9-menu-btn'), rotulo(txt) { const h = icone + (txt ? '<span>' + txt + '</span>' : '') + IC.seta; if (this.btn.dataset.h !== h) { this.btn.dataset.h = h; this.btn.innerHTML = h; } } };
  }
  /* Move para o painel o elemento atual (o mais novo, se a tela redesenhou) e descarta a cópia antiga. */
  function recolhe(gpOuRaiz, pop, chave, el, secao) {
    if (!el) return;
    if (pop.contains(el)) return;
    pop.querySelectorAll('[data-td9-item="' + chave + '"]').forEach(x => x.remove());
    el.dataset.td9Item = chave;
    if (secao && !pop.querySelector('[data-td9-sec="' + chave + '"]')) { const s = doc.createElement('p'); s.className = 'td9-sec'; s.dataset.td9Sec = chave; s.textContent = secao; pop.append(s); }
    const ref = pop.querySelector('[data-td9-sec="' + chave + '"]');
    if (ref) ref.after(el); else pop.append(el);
  }
  const fora = (raiz, sel) => [...raiz.querySelectorAll(sel)].find(x => !x.closest('.td9-pop'));

  function syncGrafico(gp) {
    const bar1 = gp.querySelector(':scope > .gp-bar1'), bar2 = gp.querySelector(':scope > .gp-bar2');
    if (!bar1) return;
    // ⏱ tempo gráfico
    const tempo = menu(bar1, 'tempo', 'Tempo gráfico e período', IC.tempo);
    recolhe(gp, tempo.pop, 'per', fora(gp, '.gp-per'), 'Período');
    recolhe(gp, tempo.pop, 'freq', fora(gp, '.gp-freq'), 'Tempo gráfico');
    const st = g(() => root.DIARIO_GP421.state(), {}) || {};
    tempo.rotulo((st.per || '1A') + ' · ' + (FREQ[st.freq] || 'Diário'));
    // Linha/Candles logo depois do relógio
    const estilo = fora(bar1, ':scope > .gp-style-seg'); if (estilo && tempo.wrap.nextElementSibling !== estilo) tempo.wrap.after(estilo);
    // fx Indicadores
    const ind = menu(bar1, 'ind', 'Indicadores e camadas', IC.fx);
    ind.rotulo('Indicadores');
    recolhe(gp, ind.pop, 'tpl', fora(gp, '.gp-pro-tpl'), 'Modelo');
    recolhe(gp, ind.pop, 'ma', fora(gp, '.gp-ma-group'), 'Médias móveis');
    for (const [k, sel] of [['obv', '[data-gpp-toggle="obv"]'], ['vol', '[data-gpp-toggle="vol"]'], ['rsi', '[data-gpp-toggle="rsi"]']]) recolhe(gp, ind.pop, k, fora(gp, sel), k === 'obv' ? 'Painéis do gráfico' : null);
    for (const [k, sel] of [['ev', '[data-gp="ev"]'], ['tabela', '[data-gp="table"]'], ['lateral', '[data-gpp-toggle="sideOpen"]'], ['fund', '[data-gpp-bottoggle]'], ['guia', '.gp-guide-settings'], ['wmap', '[data-gpp-cmd="WMAP"]']]) recolhe(gp, ind.pop, k, fora(gp, sel), k === 'ev' ? 'Exibir' : null);
    // Ferramentas ▾ (já é um menu próprio) ao lado
    const ferr = fora(gp, '.v430-ferr-bt'); if (ferr && ferr.parentElement !== bar1) ind.wrap.after(ferr);
    // Comparar ▾ (eixo duplo, base 100, razão, adicionar dado, navegação)
    const cmp = menu(bar1, 'cmp', 'Comparar e ajustes', IC.comparar);
    cmp.rotulo('Comparar');
    const modos = [...bar1.querySelectorAll(':scope > .gp-seg')].find(x => x.querySelector('[data-gp-mode]'));
    recolhe(gp, cmp.pop, 'modos', modos, 'Modo');
    recolhe(gp, cmp.pop, 'bar3', fora(gp, '.gp-bar3'), 'Comparar com');
    recolhe(gp, cmp.pop, 'nav', fora(gp, '.gp-navigation'), 'Navegação');
    // ordem: … ⏱ | Linha/Candles | fx | Ferramentas | Comparar (no fim da faixa)
    if (cmp.wrap.nextElementSibling) bar1.append(cmp.wrap);
    gp.classList.toggle('td9-compacto', !!bar2);
  }

  function syncTopo() {
    const t = doc.getElementById('tf413'), keys = t?.querySelector(':scope > .bbg-keys'), ws = t?.querySelector(':scope > .bbg-wsbar');
    if (!keys) return;
    const cmdw = keys.querySelector(':scope > .bbg-cmdw');
    const pa = menu(keys, 'paineis', 'Painéis e workspaces', IC.paineis, cmdw);
    if (ws) {
      const aurea = ws.querySelector('.bbg-ws-aurea'); if (aurea) { aurea.dataset.td9Item = 'aurea'; keys.querySelectorAll(':scope > [data-td9-item="aurea"]').forEach(x => x !== aurea && x.remove()); keys.append(aurea); }
      if (ws.children.length) { pa.pop.querySelectorAll('[data-td9-item^="ws"]').forEach(x => x.remove()); [...ws.children].forEach((c, i) => { c.dataset.td9Item = 'ws' + i; pa.pop.append(c); }); }
    }
    const atual = pa.pop.querySelector('.bbg-wst.on')?.textContent?.trim() || 'Painéis';
    pa.rotulo(atual);
    const mais = menu(keys, 'mais', 'Mais opções', IC.mais, keys.querySelector(':scope > .bbg-win') || keys.querySelector(':scope > .bbg-cheia'));
    mais.rotulo('');
    for (const [k, sel] of [['dens', ':scope > .bbg-dens'], ['copy', ':scope > .bbg-copy']]) recolhe(keys, mais.pop, k, keys.querySelector(sel));
    t.classList.add('td9-topo');
  }

  function sync() {
    agendado = false;
    if (!ativo()) return;
    const gp = doc.getElementById('v421-gp');
    syncTopo();
    if (!gp) return;
    syncGrafico(gp);
    // logo do ativo no cabeçalho
    const l1 = gp.querySelector('.gp-head .gp-l1'), sym = g(() => root.DIARIO_GP421.state().a, '');
    if (l1 && sym) {
      let lg = l1.querySelector('.td9-logo');
      if (!lg || lg.dataset.sym !== sym) {
        lg?.remove(); lg = doc.createElement('span'); lg.className = 'td9-logo'; lg.dataset.sym = sym;
        const av = g(() => root.TraderAssetIdentity.avatar(sym, { small: true }), null);
        if (av) { lg.append(av); l1.prepend(lg); }
      }
    }
  }
  const agenda = () => { if (!agendado) { agendado = true; requestAnimationFrame(sync); } };
  const fecha = (exceto) => doc.querySelectorAll('.td9-pop:not([hidden])').forEach(p => { if (p !== exceto) { p.hidden = true; p.parentElement.querySelector('.td9-menu-btn')?.setAttribute('aria-expanded', 'false'); } });
  doc.addEventListener('click', e => {
    const b = e.target?.closest?.('[data-td9-abre]');
    if (b) {
      e.preventDefault(); const pop = b.parentElement.querySelector('.td9-pop'), abrir = pop.hidden; fecha(pop);
      if (abrir) { const r = b.getBoundingClientRect(); pop.style.left = Math.max(8, Math.min(r.left, innerWidth - 340)) + 'px'; pop.style.top = (r.bottom + 6) + 'px'; }
      pop.hidden = !abrir; b.setAttribute('aria-expanded', String(abrir)); return;
    }
    const dentro = e.target?.closest?.('.td9-pop');
    if (!dentro) { fecha(); return; }
    // escolher período, tempo gráfico ou painel fecha o menu; ligar/desligar indicadores mantém aberto
    if (e.target.closest('.gp-per button,[data-bbg-ws]')) setTimeout(() => { fecha(); agenda(); }, 0);
  }, true);
  doc.addEventListener('change', e => { if (e.target?.closest?.('.td9-pop')) agenda(); });
  doc.addEventListener('keydown', e => { if (e.key === 'Escape') fecha(); });
  if (typeof MutationObserver !== 'undefined' && doc.body) {
    new MutationObserver(rs => { if (!ativo()) return; if (rs.some(r => r.target?.closest?.('#v421-gp,#tf413') && !r.target.closest('.td9-menu-btn,.td9-logo'))) agenda(); }).observe(doc.body, { childList: true, subtree: true });
  }
  root.TraderUI?.onRender?.('terminal-desktop-v1135', agenda);
  root.DiarioTerminalDesktop = Object.freeze({ VERSION: 'v1137', sync });
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
