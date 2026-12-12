/* v1501 — Previsões feitas antes do login.
 * Sem conta, a memória central, as hipóteses da Rádio e o placar da Áurea gravam numa área comum do aparelho
 * ('local' / 'anon'). Quando alguém entra na conta, essas previsões vão uma vez para a área do dono logado
 * (cada módulo confere duplicatas e só apaga a área comum depois de gravar na conta).
 * Sem login, cada módulo só lê a área comum: nada de uma conta aparece para quem não entrou.
 * Roda no aparelho, sem rede, sem timer: confere na carga e a cada troca de tela, e só age quando há conta e
 * há algo na área comum (leitura de 3 chaves do localStorage).
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (!root.DiarioPrevisoesLogin) root.DiarioPrevisoesLogin = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1501;
  const AREAS_COMUNS = Object.freeze(['central-memoria-v1446:local', 'radio-hipoteses-v1492:local', 'aurea_placar_v1048:anon']);
  const contaAtual = () => {
    try {
      const u = (typeof w.syncOwner === 'function' && w.syncOwner()) || (typeof syncOwner === 'function' && syncOwner()) || w.SESS?.uid || (typeof SESS !== 'undefined' && SESS?.uid) || null;
      return u && u !== 'local' && u !== 'anon' ? String(u) : null;
    } catch { return null; }
  };
  const temAlgo = () => {
    try { return AREAS_COMUNS.some((k) => { const v = w.localStorage?.getItem(k); return v && v !== '[]'; }); } catch { return false; }
  };
  let rodando = false;
  /** Move as previsões da área comum para a conta. Devolve o que cada módulo fez (ou null quando nada a fazer). */
  function migrar(uid = contaAtual()) {
    if (!uid || rodando || !temAlgo()) return null;
    rodando = true;
    const out = {};
    try {
      const passos = [
        ['memoria', () => w.DiarioCentralMemoria?.migrarDeLocal?.(uid)],
        ['radio', () => w.DiarioRadioHipoteses?.migrarDeLocal?.(uid)],
        ['aurea', () => w.DiarioPlacarAurea?.migrarDeLocal?.(uid)],
      ];
      for (const [k, f] of passos) { try { out[k] = f() || null; } catch (e) { out[k] = { ok: false, motivo: String(e?.message || e).slice(0, 80) }; } }
      const n = Object.values(out).reduce((s, r) => s + (r?.movidos || 0), 0);
      if (n) {
        try { w.dispatchEvent?.(new w.CustomEvent('diario:previsoes-migradas', { detail: { conta: uid, movidas: n } })); } catch {}
      }
      return out;
    } finally { rodando = false; }
  }
  if (w.document && typeof w.addEventListener === 'function') {
    const aoRender = () => { migrar(); };
    try { w.TraderUI?.onRender?.('previsoes-login-v1501', aoRender); } catch {}
    try { w.document.addEventListener('diario:render', aoRender); } catch {}
    w.addEventListener('load', aoRender, { once: true });
  }
  return Object.freeze({ VERSAO, AREAS_COMUNS, migrar, contaAtual });
});
