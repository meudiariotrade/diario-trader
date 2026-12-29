/* v1501 — Versão da Ponte Profit instalada no PC.
 * A ponte (bridge-profit/ponte_profit_cloudflare.py) manda "ponte.versao" junto com as cotações; o canal privado da
 * Cloudflare (/v1/profit-quotes) devolve essa versão ao app. Quando ela é mais antiga que a atual, Mercado › Cotações
 * mostra um aviso curto. Não bloqueia nada: as cotações seguem chegando como antes.
 * Sem rede própria e sem timer (a leitura já é feita por profit-cotacoes-v552.js).
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (!root.DiarioPonteVersao) root.DiarioPonteVersao = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  /** Versão atual da ponte (igual a PONTE_VERSAO em bridge-profit/ponte_profit_cloudflare.py). */
  const PONTE_ATUAL = 1778; // v1778: lê o Histórico de Ordens em Downloads e Documentos; v1741: opções de todos os ativos (lista da B3) e as que você tem abertas; v1681: envia menos fora do pregão (limite diário da nuvem); v1673: índices da B3 (IBOV, IBXX, SMLL, IFIX, IDIV) e IND/DOL/DI atuais
  let info = null;

  /** Situação da ponte. info: {versao:number|null} vindo do canal; sem info (canal antigo ou ponte desligada): nada a dizer. */
  function status(i = info, atual = PONTE_ATUAL) {
    if (!i || typeof i !== 'object') return { conhecida: false, desatualizada: false, texto: '' };
    const v = Number.isSafeInteger(i.versao) && i.versao > 0 ? i.versao : null;
    if (v != null && v >= atual) return { conhecida: true, desatualizada: false, versao: v, atual, texto: '' };
    const txt = 'Ponte Profit desatualizada — versão ' + (v == null ? 'antiga (sem número)' : v) + ', atual ' + atual + '. No PC, rode ATUALIZAR_PONTE.bat.';
    return { conhecida: true, desatualizada: true, versao: v, atual, texto: txt };
  }
  function registrar(i) { info = i && typeof i === 'object' ? { versao: i.versao ?? null, em: i.em || null } : null; pintar(); }

  const ID = 'pv1501-aviso';
  /** Coloca (ou tira) o aviso em Mercado › Cotações. Uma linha, role="status", sem botão nem bloqueio. */
  function pintar() {
    const d = w.document;
    if (!d) return;
    const box = d.getElementById('cotbox');
    const velho = d.getElementById(ID);
    const st = status();
    if (!box || !st.desatualizada) { if (velho) velho.remove(); return; }
    if (velho && velho.parentNode === box && velho.textContent === st.texto) return;
    if (velho) velho.remove();
    const p = d.createElement('p');
    p.id = ID; p.className = 'market-error pv1501'; p.setAttribute('role', 'status');
    p.textContent = st.texto;
    const alvo = box.querySelector('.market-results');
    box.insertBefore(p, alvo || null);
  }
  if (w.document && typeof w.addEventListener === 'function') {
    try { w.TraderUI?.onRender?.('ponte-versao-v1501', pintar); } catch {}
    try { w.document.addEventListener('diario:render', pintar); } catch {}
  }
  return Object.freeze({ PONTE_ATUAL, status, registrar, pintar, info: () => info });
});
