/* v1658 — Fase 2 da Academia: mesclagem de progresso de estudo entre aparelhos.
 * Problema confirmado: mergeInV1427 (src/domains/core/02) junta S.ax com {...antigo, ...novo}; cada chave
 * de estudo (ex.: todo o Inglês em S.ax.en) vencia inteira pelo último aparelho que gravou, apagando o que
 * o outro aparelho tinha feito antes de sincronizar.
 * Esta camada só JUNTA (nunca apaga): por item, fica a versão mais avançada; por dia, o maior valor
 * (os dois aparelhos partem da mesma base, então somar contaria em dobro). Ajustes (cfg) e qualquer
 * chave desconhecida seguem a regra antiga (vale quem gravou por último). Não grava nada fora de S.
 * Função pura: aplicar(S, lAntigo, lNovo) altera só S.ax.en, estReg, estRev, estFc e S.cnpi (r, sims).
 */
(function (w) {
  'use strict';
  const obj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : null);
  const num = (x) => (Number.isFinite(+x) ? +x : 0);
  const txt = (x) => String(x == null ? '' : x);
  // Registro de revisão (Inglês e CNPI): vence quem respondeu mais vezes; empate: a data mais recente.
  function maisAvancado(a, b) {
    if (!obj(a)) return b; if (!obj(b)) return a;
    if (num(a.n) !== num(b.n)) return num(a.n) > num(b.n) ? a : b;
    return txt(b.d) > txt(a.d) ? b : a;
  }
  function porChave(a, b, escolher) {
    const A = obj(a), B = obj(b); if (!A && !B) return a === undefined ? b : a;
    const out = { ...(A || {}) };
    for (const [k, v] of Object.entries(B || {})) out[k] = k in out ? escolher(out[k], v) : v;
    return out;
  }
  const maior = (a, b) => (num(b) > num(a) ? b : a);
  function mesclaIngles(antigo, novo) {
    const a = obj(antigo), b = obj(novo); if (!a || !b) return novo || antigo;
    const out = { ...a, ...b }; // cfg e chaves desconhecidas: vale o mais recente (regra antiga)
    out.r = porChave(a.r, b.r, maisAvancado);
    out.xp = porChave(a.xp, b.xp, maior);
    if (a.min || b.min) out.min = porChave(a.min, b.min, maior);
    if (a.dicaVista || b.dicaVista) out.dicaVista = porChave(a.dicaVista, b.dicaVista, (x, y) => x || y);
    if (a.duo || b.duo) {
      const da = obj(a.duo) || {}, db = obj(b.duo) || {};
      out.duo = { ...da, ...db, lic: porChave(da.lic, db.lic, maior), conv: porChave(da.conv, db.conv, maior) };
      if (!out.duo.lic) delete out.duo.lic; if (!out.duo.conv) delete out.duo.conv;
    }
    return out;
  }
  // Listas com id (registros e revisões): união por id; registros nunca são apagados no app (só acrescentados).
  function uniaoPorId(antigo, novo, escolher) {
    if (!Array.isArray(antigo) || !Array.isArray(novo)) return Array.isArray(novo) ? novo : antigo;
    const mapa = new Map(), ordem = [];
    const chave = (x) => (obj(x) && x.id != null ? 'id:' + x.id : 'js:' + JSON.stringify(x));
    for (const x of [...antigo, ...novo]) {
      const k = chave(x);
      if (!mapa.has(k)) { mapa.set(k, x); ordem.push(k); } else mapa.set(k, escolher(mapa.get(k), x));
    }
    return ordem.map((k) => mapa.get(k));
  }
  const registroMaisNovo = (a, b) => (num(b && b.em) > num(a && a.em) ? b : a);
  function revisaoMaisAvancada(a, b) {
    if (num(a && a.feita) || num(b && b.feita)) return num(b && b.feita) > num(a && a.feita) ? b : a;
    return txt(b && b.d) > txt(a && a.d) ? b : a; // adiada no outro aparelho
  }
  const cartaoMaisNovo = (a, b) => (num(b && b.u) > num(a && a.u) ? b : a);
  function mesclaCnpi(antigo, novo) {
    const a = obj(antigo), b = obj(novo); if (!a || !b) return novo || antigo;
    const out = { ...a, ...b };
    out.r = porChave(a.r, b.r, maisAvancado);
    if (Array.isArray(a.sims) || Array.isArray(b.sims)) {
      const sims = uniaoPorId((a.sims || []).map((s) => ({ ...s, id: 's' + num(s && s.d) })), (b.sims || []).map((s) => ({ ...s, id: 's' + num(s && s.d) })), (x) => x);
      out.sims = sims.map(({ id, ...s }) => s).sort((x, y) => num(y.d) - num(x.d)).slice(0, 40);
    }
    return out; // cnpi.ia segue a regra de poda/restauração já existente (preservaPodadosV1427)
  }
  /** lAntigo/lNovo = os dois estados mesclados por mergeInV1427 (d e l). Altera S no lugar e devolve S. */
  function aplicar(S, lAntigo, lNovo) {
    try {
      if (!obj(S) || !obj(lAntigo) || !obj(lNovo)) return S;
      const donos = [S.uid, lAntigo.uid, lNovo.uid].filter(Boolean);
      if (new Set(donos).size > 1) return S; // contas diferentes nunca se misturam
      const ax = obj(S.ax) ? S.ax : (S.ax = {}), da = obj(lAntigo.ax) || {}, dn = obj(lNovo.ax) || {};
      if (da.en || dn.en) ax.en = mesclaIngles(da.en, dn.en);
      if (da.estReg || dn.estReg) ax.estReg = uniaoPorId(da.estReg, dn.estReg, registroMaisNovo);
      if (da.estRev || dn.estRev) ax.estRev = uniaoPorId(da.estRev, dn.estRev, revisaoMaisAvancada);
      if (da.estFc || dn.estFc) ax.estFc = porChave(da.estFc, dn.estFc, cartaoMaisNovo);
      if (lAntigo.cnpi || lNovo.cnpi) S.cnpi = mesclaCnpi(lAntigo.cnpi, lNovo.cnpi);
    } catch (e) { /* em qualquer erro, mantém a mesclagem antiga */ }
    return S;
  }
  const api = Object.freeze({ versao: 1658, aplicar, mesclaIngles, mesclaCnpi, uniaoPorId });
  if (typeof module === 'object' && module.exports) module.exports = api;
  w.DiarioSyncEstudos = api;
})(typeof window !== 'undefined' ? window : globalThis);
