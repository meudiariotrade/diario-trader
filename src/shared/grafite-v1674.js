/* v1674/v1681 — Grafite neutro: cores da identidade sem custo por redesenho.
 * As folhas de estilo do app já usam var(--gf-amb-*, corAntiga) (veja CLAUDE.md §2). Aqui só entram os <style>
 * criados pelos módulos em JavaScript: cada regra é convertida UMA vez, quando a folha aparece. Nunca mede
 * elementos da tela (a versão anterior media todos a cada redesenho e travava o celular).
 * Desliga com localStorage 'diario-grafite' = '0'.
 */
(function (w, d) {
  'use strict';
  if (!w || !d || w.DiarioGrafite) return;
  let ligado = true;
  try { ligado = localStorage.getItem('diario-grafite') !== '0'; } catch { /* padrão ligado */ }
  d.documentElement.classList.toggle('gf1674', ligado);
  if (!ligado) { w.DiarioGrafite = Object.freeze({ ligado: false }); return; }

  const COR = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)/g;
  /** Âmbar/dourado (do creme ao marrom dourado): vermelho > verde > azul, com folga. */
  function ambar(r, g, b) { return r - g > 5 && g - b > 18 && r - b > 45 && r > 70; }
  /** Onde a cor tem significado (risco, alerta, calor) ou é marca do Terminal/capas, fica como está. */
  const SEM = /risk|risco|warn|aviso|alert|aten|perigo|gauge|termo|semaf|nota-|heat|calor|estres|extrem|terminal|bbg|\.tp-|v563|tpro|logo|capa|splash|livro|book|medal|trofe|estrela|star|duo|xp|streak|candle/i;
  function tipo(prop, r, g, b, a) {
    if (/^(color|-webkit-text-fill-color|fill|stroke|caret-color|text-decoration-color)$/.test(prop)) return 'tx';
    if (/shadow|^filter$/.test(prop)) return 'sh';
    if (/^background/.test(prop)) return a >= 0.6 && r - b > 70 && !(g > 225 && b > 150) ? 'bg' : 'veu';
    if (/border|outline|column-rule/.test(prop)) return 'bd';
    return '';
  }
  function converte(prop, valor) {
    if (valor.includes('--gf-')) return valor;
    return valor.replace(COR, (txt, r, g, b, a) => {
      const k = ambar(+r, +g, +b) ? tipo(prop, +r, +g, +b, a == null ? 1 : +a) : '';
      return k ? 'var(--gf-amb-' + k + ',' + txt + ')' : txt;
    });
  }
  function regras(lista) {
    for (const r of lista) {
      if (r.style && r.selectorText && !SEM.test(r.selectorText)) {
        for (const p of [...r.style]) {
          const v = r.style.getPropertyValue(p);
          if (!v.includes('rgb')) continue;
          const n = converte(p, v);
          if (n !== v) r.style.setProperty(p, n, r.style.getPropertyPriority(p));
        }
      }
      if (r.cssRules && r.cssRules.length) regras(r.cssRules);
    }
  }
  const feitas = new WeakSet();
  function folhas() {
    for (const s of d.styleSheets) {
      if (feitas.has(s) || !s.ownerNode || s.ownerNode.tagName !== 'STYLE') continue;
      feitas.add(s);
      try { regras(s.cssRules); } catch { /* folha de outra origem */ }
    }
  }
  let pedido = 0;
  const agenda = () => { if (!pedido) pedido = w.requestAnimationFrame(() => { pedido = 0; folhas(); }); };
  folhas();
  new MutationObserver(agenda).observe(d.head, { childList: true, subtree: true, characterData: true });
  w.DiarioGrafite = Object.freeze({ ligado: true, converte, ambar, folhas, versao: 1681 });
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
