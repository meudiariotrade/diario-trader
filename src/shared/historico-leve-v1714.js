/* v1714 — Histórico do diário sem cópia repetida das regras.
 * Cada versão anterior guardava as 45 regras do dia (≈6,8 mil letras), até 50 vezes por dia: 4,5 MB em 30 dias.
 * Aqui sai SÓ a cópia igual à que o próprio registro já tem; na hora de restaurar ela volta do registro.
 * Versão com regras diferentes fica inteira. Nenhuma versão é apagada. Antes da primeira limpeza, cópia de segurança na nuvem. */
(function (w, f) { const a = f(w); if (typeof module === 'object' && module.exports) module.exports = a; else w.DiarioHistoricoLeve = a; })(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const K = '_rulesSnapshot', ord = (v) => JSON.stringify(v, (k, t) => (t && typeof t === 'object' && !Array.isArray(t) ? Object.fromEntries(Object.keys(t).sort().map((s) => [s, t[s]])) : t));
  const temGordo = (r) => (r?._history || []).some((h) => h?.data?.[K] || h?.data?.us?.[K]);
  /** Tira a repetição de um registro. Marca `regras: 1` (e `us`) para saber que a cópia existia. Devolve quantas saíram. */
  function enxugar(r) {
    if (!temGordo(r)) return 0; let n = 0; const base = r[K] ? ord(r[K]) : null, us = r.us?.[K] ? ord(r.us[K]) : null;
    for (const h of r._history) {
      if (base && h?.data?.[K] && ord(h.data[K]) === base) { delete h.data[K]; h.regras = 1; n++; }
      if (us && h?.data?.us?.[K] && ord(h.data.us[K]) === us) { delete h.data.us[K]; h.regrasUs = 1; n++; }
    }
    return n;
  }
  /** Dados completos de uma versão, para mostrar ou restaurar. */
  function inteira(h, r) {
    const d = JSON.parse(JSON.stringify(h?.data || {})), c = (x) => JSON.parse(JSON.stringify(x));
    if (h?.regras && !d[K] && r?.[K]) d[K] = c(r[K]);
    if (h?.regrasUs && d.us && !d.us[K] && r?.us?.[K]) d.us[K] = c(r.us[K]);
    return d;
  }
  const registros = (S) => [...Object.values(S?.days || {}), ...(S?.trades || []), ...(S?.ops || [])].filter((r) => r && typeof r === 'object');
  /** Só conta o que dá para tirar (v1715): versão com regras diferentes fica inteira para sempre e não pode pedir a cópia da nuvem a cada sincronização. */
  const tiravel = (r) => { if (!temGordo(r)) return false; const base = r[K] ? ord(r[K]) : null, us = r.us?.[K] ? ord(r.us[K]) : null; return r._history.some((h) => (base && h?.data?.[K] && ord(h.data[K]) === base) || (us && h?.data?.us?.[K] && ord(h.data.us[K]) === us)); };
  const precisa = (S) => registros(S).some(tiravel);
  const tudo = (S) => registros(S).reduce((n, r) => n + enxugar(r), 0);
  let rodando = false;
  /** Depois de sincronizar: só limpa com cópia de segurança de hoje confirmada na nuvem. */
  async function depoisDeSincronizar({ estado, token, dia, salvar, mesmaConta }) {
    const D = w.DiarioD1Principal; if (rodando || !token || !D?.backupFromCloud || !precisa(estado())) return 0; rodando = true;
    try {
      // Não basta existir: a cópia de hoje tem de abrir e ter os dias do diário.
      await D.backupFromCloud(token, dia); const copia = await D.backupGet(token, dia), dias = Object.keys(estado()?.days || {});
      if (!copia || Object.keys(copia.days || {}).length < dias.length - 1 || (copia.trades || []).length < (estado().trades || []).length - 5) return 0;
      if (!mesmaConta()) return 0;
      const n = tudo(estado()); if (n) salvar(); return n;
    } catch { return 0; } finally { rodando = false; }
  }
  return Object.freeze({ versao: 1714, enxugar, inteira, precisa, tudo, depoisDeSincronizar });
});
