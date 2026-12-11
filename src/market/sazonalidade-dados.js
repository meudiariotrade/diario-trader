/* v1473 — Dados da sazonalidade no aparelho. Sem Supabase.
 * - Busca a série mensal no Cloudflare (GET /v1/sazonalidade), que já vem com meses fechados e mês parcial separados.
 * - Guarda no IndexedDB deste aparelho. Só volta à rede depois de 6 h ou quando o mês vira, e aí pede só os meses
 *   novos (?desde=). A cada 30 dias baixa a série inteira de novo para pegar correções da fonte.
 * - Se a rede ou a fonte falhar, mostra o último dado bom com a data dele.
 * - API única para os outros módulos (Research, Áurea, Conselho, Monitor de Teses, Cérebro, Bom Dia, Jornal):
 *   DiarioSazonalidade.obter / contexto / frase / atual. O cálculo é sempre o do DiarioSazonalidadeMotor.
 * Sem timers: só roda quando alguém abre a tela ou pede.
 */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioSazonalidade = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  const VERSAO = 1473;
  const PUB = 'https://diario-trader.lucianosilva43567.workers.dev';
  const DB = 'diario-sazonalidade-v1473';
  const TTL = 6 * 36e5, CHEIO = 30 * 864e5;
  const ESPECIAIS = ['IBOV', 'USDBRL', 'BRENT', 'US10Y', 'SPX', 'OURO', 'DXY', 'VIX', 'COBRE', 'BTC'];
  /* Ordem pedida: IBOV, VALE3, PETR4, ITUB4, BBAS3, BBDC4, WEGE3; depois as demais. */
  const PRIORIDADE = ['IBOV', 'VALE3', 'PETR4', 'ITUB4', 'BBAS3', 'BBDC4', 'WEGE3'];
  const MOT = () => root.DiarioSazonalidadeMotor || (typeof require === 'function' ? require('./sazonalidade-motor.js') : null);
  const mesBR = (agora = Date.now()) => new Date(agora - 3 * 3600e3).toISOString().slice(0, 7);
  const ymMenos = (ym, n) => { let [a, m] = ym.split('-').map(Number); m -= n; while (m < 1) { m += 12; a -= 1; } return `${a}-${String(m).padStart(2, '0')}`; };

  function norm(tk) {
    const t = String(tk || '').trim().toUpperCase().replace(/\.SA$/, '').replace(/^\^BVSP$/, 'IBOV').replace(/[^A-Z0-9]/g, '');
    if (t === 'IBOVESPA') return 'IBOV';
    if (ESPECIAIS.includes(t)) return t;
    const u = /\dF$/.test(t) ? t.slice(0, -1) : t;
    return /^[A-Z][A-Z0-9]{3}\d{1,2}$/.test(u) ? u : '';
  }

  /* ---------- IndexedDB (cai para memória quando não existe) ---------- */
  const mem = new Map();
  let dbp = null;
  function abrir() {
    if (!root.indexedDB) return Promise.resolve(null);
    if (!dbp) dbp = new Promise((ok) => {
      try {
        const r = root.indexedDB.open(DB, 1);
        r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('serie')) r.result.createObjectStore('serie', { keyPath: 'tk' }); };
        r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); r.onblocked = () => ok(null);
      } catch { ok(null); }
    });
    return dbp;
  }
  async function ler(tk) {
    const b = await abrir();
    if (!b) return mem.get(tk) || null;
    return new Promise((ok) => { try { const r = b.transaction('serie', 'readonly').objectStore('serie').get(tk); r.onsuccess = () => ok(r.result || null); r.onerror = () => ok(null); } catch { ok(null); } });
  }
  async function gravar(rec) {
    mem.set(rec.tk, rec);
    const b = await abrir();
    if (!b) return;
    await new Promise((ok) => { try { const tr = b.transaction('serie', 'readwrite'); tr.objectStore('serie').put(rec); tr.oncomplete = ok; tr.onerror = ok; tr.onabort = ok; } catch { ok(); } });
  }

  /** Junta a resposta incremental com o que já está guardado: meses a partir de "desde" vêm da resposta nova. */
  function juntar(velho, novo) {
    if (!novo?.incremental || !velho?.meses) return novo;
    const d = novo.incremental;
    return { ...novo, meses: velho.meses.filter((f) => f[0] < d).concat(novo.meses), incremental: undefined };
  }

  async function baixar(tk, desde, signal) {
    const u = `${PUB}/v1/sazonalidade?tk=${encodeURIComponent(tk)}${desde ? '&desde=' + desde : ''}`;
    const r = await root.fetch(u, { signal, headers: { Accept: 'application/json' } });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || j.erro || !Array.isArray(j.meses)) throw new Error(j?.erro || 'HTTP ' + r.status);
    return j;
  }

  const voando = new Map();
  const ultimos = new Map();
  /**
   * Série do ativo. Volta {body, em, cache, desatualizado, erro}. "em" é a data da última atualização bem-sucedida.
   * opts: {forcar, signal, agora}
   */
  async function obter(tk0, opts = {}) {
    const tk = norm(tk0);
    if (!tk) throw new Error('ativo inválido');
    if (voando.has(tk) && !opts.forcar) return voando.get(tk);
    const p = (async () => {
      const agora = opts.agora || Date.now();
      const rec = await ler(tk);
      const fresco = rec && agora - rec.em < TTL && rec.mes === mesBR(agora);
      if (fresco && !opts.forcar) { ultimos.set(tk, rec); return { ...rec, cache: true }; }
      const ultimoMes = rec?.body?.meses?.length ? rec.body.meses[rec.body.meses.length - 1][0] : null;
      const incremental = rec && ultimoMes && agora - (rec.cheioEm || 0) < CHEIO && rec.body.versao === VERSAO;
      try {
        const novo = await baixar(tk, incremental ? ymMenos(ultimoMes, 2) : '', opts.signal);
        const body = incremental ? juntar(rec.body, novo) : novo;
        const out = { tk, body, em: agora, mes: mesBR(agora), cheioEm: incremental ? rec.cheioEm : agora, desatualizado: !!novo.desatualizado };
        await gravar(out);
        ultimos.set(tk, out);
        registrarNoCerebro(tk, out);
        return out;
      } catch (e) {
        if (rec) { const v = { ...rec, desatualizado: true, erro: String(e?.message || e).slice(0, 120) }; ultimos.set(tk, v); return v; }
        throw e;
      }
    })();
    voando.set(tk, p);
    try { return await p; } finally { voando.delete(tk); }
  }

  /** O que já está na memória (para pintar a tela sem esperar). */
  const atual = (tk) => ultimos.get(norm(tk)) || null;

  /** Preço vivo do app (Profit primeiro) para o mês parcial, quando houver. */
  function vivo(tk) {
    try {
      if (ESPECIAIS.includes(tk)) return null; // índices, moedas e futuros usam o último fechamento da própria fonte
      const q = root.DiarioPreco?.get?.(tk, 'BR');
      return q && q.px > 0 ? { px: q.px, at: q.at || null, fonte: q.fonte || q.src || 'cotação do app' } : null;
    } catch { return null; }
  }

  /* v1489: cache próprio do contexto calculado. Conselho, Cérebro central e telas pedem o mesmo contexto várias
   * vezes por minuto; o cálculo só é refeito quando muda a série gravada, o preço vivo, o pedido ou o dia. */
  const memoCtx = new Map();
  const MEMO_MAX = 64, MEMO_TTL = 60e3;
  function calcular(tk, r, opts) {
    const v = opts.vivo === undefined ? vivo(norm(tk)) : opts.vivo;
    const hoje = opts.hoje ? String(opts.hoje).slice(0, 10) : new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
    const chave = [norm(tk), opts.serie || '', opts.anos || '', opts.mes || '', hoje, r.em || 0, v?.px ?? '-'].join('|');
    const m = memoCtx.get(chave);
    if (m && Date.now() - m.t < MEMO_TTL) return m.c;
    const c0 = MOT().contexto(r.body, { ...opts, vivo: v });
    const c = c0 ? { ...c0, atualizadoEm: new Date(r.em).toISOString(), desatualizado: !!r.desatualizado } : null;
    memoCtx.set(chave, { t: Date.now(), c });
    // v1491: o resultado também vai para a camada única de estudos (Rádio, Bom Dia, Fechamento, Jornal leem de lá).
    try { const E = root.DiarioEstudos; c && E && E.publicar(E.deContextoSazonal(c)); } catch {}
    if (memoCtx.size > MEMO_MAX) memoCtx.delete(memoCtx.keys().next().value);
    return c;
  }

  /** Contexto estruturado (mesmo motor da tela). opts: {serie, anos, mes, hoje} */
  async function contexto(tk, opts = {}) {
    const r = await obter(tk, opts).catch(() => atual(tk));
    if (!r?.body) return null;
    return calcular(tk, r, opts);
  }
  async function frase(tk, opts = {}) { return MOT().frase(await contexto(tk, opts)); }
  /** Versão sem espera, para pacotes montados na hora (Conselho, Cérebro central): usa o que já está na memória
   *  e, se ainda não houver, pede em segundo plano para a próxima vez. Nunca inventa nem bloqueia. */
  function contextoJa(tk, opts = {}) {
    const r = atual(tk);
    if (!r?.body) { try { obter(tk).catch(() => {}); } catch {} return null; }
    try { return calcular(tk, r, opts); } catch { return null; }
  }

  /** Grava um resumo no conhecimento do cérebro central (mesmo registro que Conselho, Áurea e teses leem). */
  function registrarNoCerebro(tk, rec) {
    try {
      const KB = root.DiarioCentralConhecimento;
      if (!KB?.registrar || !rec?.body) return;
      const c = MOT().contexto(rec.body, { vivo: null });
      if (!c) return;
      KB.registrar({
        tk, tipo: 'indicador', modulo: 'sazonalidade', chave: 'sazonalidade:' + tk,
        titulo: `Sazonalidade de ${tk} (${c.janela.de.slice(0, 4)}–${c.janela.ate.slice(0, 4)})`,
        resumo: MOT().frase(c),
        valor: { janela: c.janela, mes: c.mes, serie: c.serie, unidade: c.unidade, leituras: c.leituras.slice(0, 6) },
        natureza: 'dado_real', validacao: 'fonte_unica', confiabilidade: 'media',
        fonte: (rec.body.fonte || 'Yahoo Finance') + ' · cálculo do app (v' + VERSAO + ')', coletadoEm: new Date(rec.em).toISOString(),
      }, { agora: rec.em });
    } catch { /* o cérebro é opcional */ }
  }

  return Object.freeze({ VERSAO, PRIORIDADE, ESPECIAIS, norm, obter, atual, vivo, contexto, contextoJa, frase, juntar, _memoTamanho: () => memoCtx.size, _limpar: () => { mem.clear(); ultimos.clear(); memoCtx.clear(); } });
});
