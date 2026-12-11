/* v1446 — Cérebro central, fase 2: identidade única por empresa/ativo.
 * Uma empresa = um id. Liga ON/PN/units, ADR (mapa oficial do motor de evidências), BDR (ligação inferida, marcada assim),
 * posições, teses, eventos e o preço justo oficial. Não cria cadastro paralelo: só lê o que os módulos já têm.
 * Zero rede, zero Supabase. Registro de tickers vistos fica no aparelho, por dono, com teto. */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioCentralAtivos = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1446;
  const MAX_REG = 600;
  const CLASSES_B3 = { 3: 'ON', 4: 'PN', 5: 'PNA', 6: 'PNB', 7: 'PNC', 8: 'PND', 11: 'Unit ou fundo' };
  const BDR = new Set([32, 33, 34, 35, 39]);
  const CRIPTO = /^(BTC|ETH|SOL|XRP|ADA|BNB|DOGE|LTC|DOT|AVAX|LINK|MATIC|TRX|USDT|USDC)(USDT|USD|BRL)?$/;

  const norm = (tk) => String(tk == null ? '' : tk).trim().toUpperCase().replace(/\.SA$/, '').replace(/\s+/g, '');
  function dono() { try { return (typeof syncOwner === 'function' && syncOwner()) || (typeof SESS !== 'undefined' && SESS?.uid) || 'local'; } catch { return 'local'; } }
  const LS = () => 'central-ativos-v1446:' + dono();
  const ls = () => { try { return w.localStorage || null; } catch { return null; } };

  function paresAdr(o) {
    const m = o?.adr || w.DiarioEvidenciasEngine?.PARES_ADR || {};
    const br = {}, us = {};
    for (const [k, v] of Object.entries(m)) { const a = norm(v?.adr || v); if (!a) continue; br[norm(k)] = a; (us[a] = us[a] || []).push(norm(k)); }
    return { br, us };
  }

  /* Classifica um ticker e devolve o id da empresa. ligacao: oficial (raiz B3), mapa (ADR conhecido), inferida (BDR pela raiz). */
  function identificar(tk, o = {}) {
    const t = norm(tk);
    if (!t) return null;
    const { br, us } = paresAdr(o);
    if (/^\^/.test(t) || /=X$|=F$/.test(t)) return { tk: t, id: 'IDX:' + t, tipo: 'indice', classe: 'Índice ou macro', ligacao: 'oficial', mercado: 'GLOBAL' };
    const c = CRIPTO.exec(t);
    if (c) return { tk: t, id: 'CR:' + c[1], tipo: 'cripto', classe: 'Cripto', ligacao: 'oficial', mercado: 'CR' };
    const b3 = /^([A-Z][A-Z0-9]{3})(\d{1,2})F?$/.exec(t);
    if (b3) {
      const raiz = b3[1], n = +b3[2];
      if (BDR.has(n)) return { tk: t, id: 'BDR:' + raiz, tipo: 'bdr', classe: 'BDR', ligacao: 'inferida', mercado: 'BR', raiz, eua: raiz };
      return { tk: t, id: 'BR:' + raiz, tipo: 'acao_br', classe: CLASSES_B3[n] || 'Classe ' + n, ligacao: 'oficial', mercado: 'BR', raiz, adr: br[t] || null };
    }
    if (us[t]) {
      const raiz = us[t][0].replace(/\d+$/, '');
      return { tk: t, id: 'BR:' + raiz, tipo: 'adr', classe: 'ADR', ligacao: 'mapa', mercado: 'US', raiz, origem: us[t].slice() };
    }
    if (/^[A-Z]{1,5}(\.[A-Z])?$/.test(t)) return { tk: t, id: 'US:' + t, tipo: 'acao_us', classe: 'Ação EUA', ligacao: 'oficial', mercado: 'US' };
    return { tk: t, id: 'OUT:' + t, tipo: 'outro', classe: 'Não classificado', ligacao: 'oficial', mercado: '?' };
  }
  const idDe = (tk, o) => identificar(tk, o)?.id || null;

  /* ---------- registro de tickers vistos (sem duplicar: chave = ticker) ---------- */
  function lerReg() { try { const v = JSON.parse(ls()?.getItem(LS()) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } }
  function gravarReg(r) {
    try {
      const ks = Object.keys(r);
      if (ks.length > MAX_REG) ks.sort((a, b) => (r[a].visto || 0) - (r[b].visto || 0)).slice(0, ks.length - MAX_REG).forEach((k) => delete r[k]);
      ls()?.setItem(LS(), JSON.stringify(r));
    } catch {}
  }
  function registrar(tk, extra = {}, o = {}) {
    const i = identificar(tk, o);
    if (!i) return null;
    const r = lerReg(), at = r[i.tk] || {};
    r[i.tk] = { id: i.id, nome: extra.nome || at.nome || null, setor: extra.setor || at.setor || null, visto: o.agora || Date.now() };
    gravarReg(r);
    return i;
  }

  /* Tickers conhecidos da mesma empresa: registro + posições + teses + mapa ADR. */
  function tickersDe(idOuTk, o = {}) {
    const id = String(idOuTk || '').includes(':') ? idOuTk : idDe(idOuTk, o);
    if (!id) return [];
    const set = new Map();
    const add = (tk) => { const i = identificar(tk, o); if (i && i.id === id && !set.has(i.tk)) set.set(i.tk, i); };
    if (!String(idOuTk).includes(':')) add(idOuTk);
    for (const [tk, v] of Object.entries(lerReg())) if (v.id === id) add(tk);
    for (const p of posicoes(o)) add(p.tk);
    for (const t of teses(o)) add(t.tk);
    const { br, us } = paresAdr(o);
    for (const [b, a] of Object.entries(br)) { if (idDe(b, o) === id) { add(b); add(a); } }
    void us;
    return [...set.values()].sort((a, b) => a.tk.localeCompare(b.tk));
  }

  /* ---------- ligações com os módulos existentes (somente leitura) ---------- */
  function posicoes(o = {}) {
    if (Array.isArray(o.pos)) return o.pos;
    try { return (typeof w.pfCalc === 'function' ? w.pfCalc().pos || [] : []).filter((p) => p && p.tk && +p.q > 0); } catch { return []; }
  }
  function teses(o = {}) {
    if (Array.isArray(o.teses)) return o.teses;
    try { const T = w.DiarioTeses; const m = typeof S !== 'undefined' ? S?.cart?.teses : null; return T?.listar ? T.listar(m) : []; } catch { return []; }
  }

  /* Perfil único da empresa: o que cada módulo já sabe, sem recalcular nada. */
  function perfil(tk, o = {}) {
    const i = identificar(tk, o);
    if (!i) return null;
    const tks = tickersDe(i.tk, o);
    const ids = new Set(tks.map((x) => x.tk));
    const pos = posicoes(o).filter((p) => ids.has(norm(p.tk))).map((p) => ({ tk: norm(p.tk), q: +p.q || 0, pm: Number.isFinite(+p.pm) ? +p.pm : null, v: +p.v || 0, peso: Number.isFinite(+p.peso) ? +p.peso : null }));
    const ts = teses(o).filter((t) => ids.has(norm(t.tk))).map((t) => ({ id: t.id, tk: norm(t.tk), status: t.status || 'ativa', revisada: t.revisada || null }));
    const reg = lerReg()[i.tk] || {};
    return { id: i.id, tk: i.tk, tipo: i.tipo, classe: i.classe, mercado: i.mercado, ligacao: i.ligacao, nome: reg.nome || null, setor: reg.setor || null, tickers: tks.map((x) => ({ tk: x.tk, classe: x.classe, ligacao: x.ligacao })), posicoes: pos, teses: ts };
  }

  /* Detecta registros que deveriam ser a mesma empresa (auditoria de duplicidade). */
  function duplicados(lista, o = {}) {
    const g = new Map();
    for (const tk of lista || []) { const i = identificar(tk, o); if (!i) continue; if (!g.has(i.id)) g.set(i.id, new Set()); g.get(i.id).add(i.tk); }
    return [...g.entries()].filter(([, s]) => s.size > 1).map(([id, s]) => ({ id, tickers: [...s].sort() }));
  }

  return Object.freeze({ VERSAO, norm, identificar, idDe, registrar, tickersDe, perfil, duplicados, posicoes, teses, _lerReg: lerReg });
});
