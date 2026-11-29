/* v1135 — Gráfico Pro no PC no estilo Profit: barras compactas e o máximo de tela para o gráfico.
 * - Tempo gráfico/período num botão com relógio que abre a lista (períodos + Diário/Semanal/Mensal).
 * - Logo do ativo no cabeçalho.
 * Só atua no PC (sem body.tpro-mobile) e na aba Terminal; reaproveita os controles existentes (sem duplicar).
 * Sem timers: sincroniza por mutação do #v421-gp e por clique.
 */
(function (root, doc) {
  'use strict';
  if (!doc || root.DiarioTerminalDesktop) return;
  const g = (fn, fb) => { try { const v = fn(); return v === undefined ? fb : v; } catch { return fb; } };
  const ativo = () => g(() => tab, '') === 'term' && !doc.body.classList.contains('tpro-mobile') && !root.matchMedia?.('(max-width: 860px)').matches;
  const RELOGIO = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
  const FREQ = { D: 'Diário', S: 'Semanal', M: 'Mensal' };
  let agendado = false;

  function sync() {
    agendado = false;
    const gp = doc.getElementById('v421-gp');
    if (!gp || !ativo()) return;
    const bar2 = gp.querySelector(':scope > .gp-bar2');
    // Se o Gráfico Pro redesenhar a barra, os controles novos chegam como filhos diretos; os antigos saem do menu.
    const novoPer = bar2?.querySelector(':scope > .gp-per'), novoFreq = bar2?.querySelector(':scope > .gp-freq');
    if (novoPer) bar2.querySelector('.td9-tempo-pop .gp-per')?.remove();
    if (novoFreq) bar2.querySelector('.td9-tempo-pop .gp-freq')?.remove();
    const per = novoPer || bar2?.querySelector('.td9-tempo-pop .gp-per');
    const freq = novoFreq || bar2?.querySelector('.td9-tempo-pop .gp-freq');
    if (bar2 && per) {
      let wrap = bar2.querySelector('.td9-tempo');
      if (!wrap) {
        wrap = doc.createElement('div'); wrap.className = 'td9-tempo';
        wrap.innerHTML = '<button type="button" class="td9-tempo-btn" data-td9-tempo="1" aria-haspopup="true" aria-expanded="false" title="Tempo gráfico e período"></button><div class="td9-tempo-pop" role="menu" hidden><p class="td9-sec">Período</p></div>';
        bar2.prepend(wrap);
      }
      const pop = wrap.querySelector('.td9-tempo-pop');
      if (!pop.contains(per)) { pop.append(per); }
      if (freq && !pop.contains(freq)) { const s = doc.createElement('p'); s.className = 'td9-sec'; s.textContent = 'Tempo gráfico'; pop.append(s, freq); }
      const st = g(() => root.DIARIO_GP421.state(), {}) || {};
      const lbl = (st.per || '1A') + ' · ' + (FREQ[st.freq] || 'Diário');
      const btn = wrap.querySelector('.td9-tempo-btn');
      if (btn.dataset.lbl !== lbl) { btn.dataset.lbl = lbl; btn.innerHTML = RELOGIO + '<span>' + lbl + '</span><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>'; }
    }
    // quebra de linha entre a faixa do ativo e a faixa de indicadores (não move controles existentes)
    const b1 = gp.querySelector(':scope > .gp-bar1');
    if (b1 && !(b1.nextElementSibling?.classList.contains('td9-quebra'))) { gp.querySelector(':scope > .td9-quebra')?.remove(); const q = doc.createElement('div'); q.className = 'td9-quebra'; q.setAttribute('aria-hidden', 'true'); b1.after(q); }
    // logo do ativo no cabeçalho
    const l1 = gp.querySelector('.gp-head .gp-l1');
    const sym = g(() => root.DIARIO_GP421.state().a, '');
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
  doc.addEventListener('click', e => {
    const b = e.target?.closest?.('[data-td9-tempo]');
    const aberto = doc.querySelector('.td9-tempo-pop:not([hidden])');
    if (b) { e.preventDefault(); const pop = b.parentElement.querySelector('.td9-tempo-pop'); const abrir = pop.hidden; if (abrir) { const r = b.getBoundingClientRect(); pop.style.position = 'fixed'; pop.style.left = Math.max(8, r.left) + 'px'; pop.style.top = (r.bottom + 6) + 'px'; } pop.hidden = !abrir; b.setAttribute('aria-expanded', String(abrir)); return; }
    if (aberto && (!e.target.closest('.td9-tempo-pop') || e.target.closest('.gp-per button'))) { setTimeout(() => { aberto.hidden = true; aberto.parentElement.querySelector('[data-td9-tempo]')?.setAttribute('aria-expanded', 'false'); agenda(); }, 0); }
  }, true);
  doc.addEventListener('change', e => { if (e.target?.closest?.('.td9-tempo-pop')) agenda(); });
  doc.addEventListener('keydown', e => { if (e.key === 'Escape') { const p = doc.querySelector('.td9-tempo-pop:not([hidden])'); if (p) p.hidden = true; } });
  if (typeof MutationObserver !== 'undefined' && doc.body) {
    new MutationObserver(rs => { if (!ativo()) return; if (rs.some(r => r.target?.closest?.('#v421-gp') && !r.target.closest('.td9-tempo,.td9-logo,.td9-quebra'))) agenda(); }).observe(doc.body, { childList: true, subtree: true });
  }
  root.TraderUI?.onRender?.('terminal-desktop-v1135', agenda);
  root.DiarioTerminalDesktop = Object.freeze({ VERSION: 'v1135', sync });
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
