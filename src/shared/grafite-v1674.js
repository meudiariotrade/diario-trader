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
  /** Azul-marinho de fundo/borda: mesma regra usada nas folhas .css (o tom sai de --gf-nv0…4, --gf-nvb). */
  function marinho(r, g, b) { return Math.max(r, g, b) <= 76 && b - r >= 5 && b >= g && g - r >= -2 && b >= 12; }
  /** Texto cinza-azulado escuro (#64748B e parentes): apagava no fundo novo. */
  function ardosia(r, g, b) { const m = Math.max(r, g, b); return m >= 70 && m <= 150 && b - r >= 8 && b - r <= 50 && b >= g && g >= r; }
  /** Texto cinza-claro: só escurece no tema claro (--gf-cz existe apenas lá). */
  function cinza(r, g, b) { const m = Math.max(r, g, b); return m > 140 && m <= 212 && m - Math.min(r, g, b) <= 48 && b >= r - 4; }
  /** Verde e vermelho de variação: iguais no escuro; no claro escurecem para dar leitura. */
  const VAR_FIN = { '16,185,129': 'ganho', '52,211,153': 'ganho', '34,197,94': 'ganho', '74,222,128': 'ganho', '239,68,68': 'perda', '248,113,113': 'perda', '244,63,94': 'perda', '235,127,111': 'perda' };
  const nivel = (m) => (m <= 16 ? 0 : m <= 26 ? 1 : m <= 38 ? 2 : m <= 52 ? 3 : 4);
  function converte(prop, valor) {
    if (valor.includes('--gf-')) return valor;
    return valor.replace(COR, (txt, r, g, b, a) => {
      if (/^background|border|outline/.test(prop) && marinho(+r, +g, +b) && (a == null || +a > 0))
        return 'rgb(var(--gf-nv' + (/^background/.test(prop) ? nivel(Math.max(+r, +g, +b)) : 'b') + ',' + r + ' ' + g + ' ' + b + ')/' + (a == null ? 1 : +a) + ')';
      if (/^(color|-webkit-text-fill-color)$/.test(prop) && ardosia(+r, +g, +b) && (a == null || +a >= 0.5)) return 'var(--gf-mut,' + txt + ')';
      if (prop === 'color' && (a == null || +a > 0.99)) { const c = VAR_FIN[r + ',' + g + ',' + b]; if (c) return 'var(--gf-' + c + ',' + txt + ')'; }
      if (/^(color|-webkit-text-fill-color)$/.test(prop) && cinza(+r, +g, +b) && (a == null || +a >= 0.5)) return 'var(--gf-cz,' + txt + ')';
      if (/^background/.test(prop) && (a == null || +a >= 0.5) && Math.min(+r, +g, +b) >= 222 && b - r >= 2) return 'var(--gf-cla,' + txt + ')';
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
  w.addEventListener('diario:render', agenda); /* módulos que põem o <style> fora do <head> */
  w.DiarioGrafite = Object.freeze({ ligado: true, converte, ambar, marinho, folhas, versao: 1681 });
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
