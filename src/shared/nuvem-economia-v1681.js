/* v1681 — Economia de pedidos à nuvem (Cloudflare grátis: 100 mil pedidos por dia, contando app, Terminal e ponte).
 * Fica na frente do fetch, só para os Workers do Diário e só para leituras (GET):
 *  1. Lote: listas de cotação pedidas juntas (idx, fx, fut…) viram um pedido só (/v1/macro?modo=lote), até 4 por vez.
 *  2. Pedido repetido: duas telas pedindo o mesmo endereço público ao mesmo tempo usam a mesma resposta.
 *  3. Disjuntor por rota: 3 falhas seguidas e ela descansa (1 min, 2 min… até 10 min). Com 3 rotas paradas,
 *     avisa uma vez que a nuvem está fora e volta sozinho. Gravações (POST/PUT/PATCH/DELETE) nunca são seguradas.
 *  4. Última leitura: listas e painéis públicos ficam guardados no aparelho; com a nuvem fora, a tela mostra essa
 *     leitura marcada como desatualizada (o horário de cada preço vai junto), em vez de "Carregando…" sem fim.
 * Sem timer próprio, sem guardar dado privado: pedido com sessão (Authorization) nunca é compartilhado. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.document && !root.DiarioNuvem) { root.DiarioNuvem = api; api.instalar(); }
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const HOST = /^https:\/\/[a-z0-9-]+\.lucianosilva43567\.workers\.dev$/;
  const ESPERA_LOTE = 25, MAX_LOTE = 4, FALHAS = 3, ROTAS_FORA = 3, BASE = 60000, TETO = 600000;
  const cont = { total: 0, rede: 0, economizados: 0, bloqueados: 0 };
  const disj = new Map(), voo = new Map();
  let nativo = null, fila = [], timerFila = 0, semLote = false;

  const erroRede = (m) => { const e = new TypeError(m); e.diarioNuvem = true; return e; };
  /* O disjuntor é por rota (host + caminho): uma rota com defeito não segura as outras. */
  const estado = (k) => { let d = disj.get(k); if (!d) disj.set(k, d = { falhas: 0, ate: 0, vezes: 0, sonda: false }); return d; };
  const paradas = () => [...disj.values()].filter((d) => d.vezes > 0).length;
  let avisou = false;
  /** Hora local em que o limite diário da Cloudflare zera (00:00 UTC). */
  function volta(agora = Date.now()) { const d = new Date(agora); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1)); }
  function avisa(tipo) {
    try { w.dispatchEvent?.(new CustomEvent('diario:nuvem', { detail: { estado: tipo } })); } catch {}
    try {
      if (typeof w.toast !== 'function') return;
      if (tipo === 'fora') w.toast('Nuvem fora do ar agora: mostrando os últimos preços salvos. Se for o limite do dia, volta às ' + volta().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) + '.');
      else w.toast('Nuvem de volta: preços ao vivo de novo.');
    } catch {}
  }
  function ok(k) {
    const d = estado(k); d.falhas = 0; d.ate = 0; d.vezes = 0; d.sonda = false;
    if (avisou) { avisou = false; disj.clear(); avisa('voltou'); } /* voltou uma, tenta todas já */
  }
  function falha(k, agora = Date.now()) {
    if (w.navigator && w.navigator.onLine === false) return;
    const d = estado(k); d.falhas++;
    if (d.sonda || d.falhas >= FALHAS) {
      d.ate = agora + Math.min(TETO, BASE * 2 ** d.vezes); d.vezes++; d.sonda = false; d.falhas = 0;
      if (!avisou && paradas() >= ROTAS_FORA) { avisou = true; avisa('fora'); }
    }
  }
  function liberado(h, agora = Date.now()) {
    const d = estado(h);
    if (!d.vezes) return true;
    if (agora < d.ate || d.sonda) return false;
    d.sonda = true; return true; /* um pedido só testa se voltou */
  }

  async function rede(url, init) {
    const x = new URL(typeof url === 'string' ? url : url.url), h = x.origin + x.pathname;
    if (!liberado(h)) { cont.bloqueados++; throw erroRede('Nuvem em pausa: limite do dia ou fora do ar'); }
    cont.rede++;
    try {
      const r = await nativo(url, init);
      if (r.status === 429 || r.status >= 520) falha(h); else ok(h);
      return r;
    } catch (e) {
      if (e?.name === 'AbortError') estado(h).sonda = false; else falha(h);
      throw e;
    }
  }
  const comSinal = (p, sinal) => {
    if (!sinal) return p;
    p.catch(() => {}); /* a tela já saiu: a falha da rede não vira erro solto */
    if (sinal.aborted) return Promise.reject(sinal.reason || new DOMException('Aborted', 'AbortError'));
    return new Promise((res, rej) => {
      const fim = () => rej(sinal.reason || new DOMException('Aborted', 'AbortError'));
      sinal.addEventListener('abort', fim, { once: true });
      p.then(res, rej).finally(() => sinal.removeEventListener('abort', fim));
    });
  };
  const limpo = () => ({ method: 'GET', credentials: 'omit', headers: { Accept: 'application/json' }, signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(25000) : undefined });

  /* ---- última leitura pública, no aparelho (nunca com sessão) ---- */
  const COFRE = 'diario-nuvem-v1681', VALIDADE = 4 * 864e5, salvos = new Map();
  const GUARDA = /^\/v1\/(macro|noticias|mercado|panorama|juros|fluxo|agenda|adrs|sentimento|extras|candles|cotacoes-ativos|focus-ipca)\b/;
  const guardavel = (u) => { const x = new URL(u); return GUARDA.test(x.pathname) && u.length < 600; };
  async function guarda(url, texto) {
    try {
      if (!w.caches || !guardavel(url) || texto.length > 4e5 || Date.now() - (salvos.get(url) || 0) < 60000) return;
      salvos.set(url, Date.now());
      await (await w.caches.open(COFRE)).put(url, new Response(texto, { headers: { 'Content-Type': 'application/json', 'x-salvo': String(Date.now()) } }));
    } catch {}
  }
  async function salvo(url) {
    try {
      if (!w.caches || !guardavel(url)) return null;
      const r = await (await w.caches.open(COFRE)).match(url); if (!r) return null;
      const em = +r.headers.get('x-salvo'); if (!(Date.now() - em < VALIDADE)) return null;
      const j = await r.json(); if (!j || typeof j !== 'object') return null;
      return copia(JSON.stringify(Array.isArray(j) ? j : { ...j, desatualizado: true, cacheOffline: true, salvo_em: new Date(em).toISOString() }), 200);
    } catch { return null; }
  }
  /** Rede; se falhar (menos cancelamento da tela), a última leitura guardada. */
  async function comReserva(url, p) {
    try { const r = await p; if (r.ok) { void r.clone().text().then((t) => guarda(url, t)).catch(() => {}); return r; } if (r.status !== 429 && r.status < 500) return r; return (await salvo(url)) || r; }
    catch (e) { if (e?.name === 'AbortError') throw e; const c = await salvo(url); if (c) return c; throw e; }
  }
  const urlAba = (h, aba) => h + '/v1/macro?modo=cotacoes&aba=' + aba;

  /* ---- lote de listas ---- */
  function despacha() {
    timerFila = 0; const itens = fila; fila = [];
    const porAba = new Map();
    for (const it of itens) { const k = it.h + '|' + it.aba; (porAba.get(k) || porAba.set(k, []).get(k)).push(it); }
    const hosts = new Map();
    for (const l of porAba.values()) (hosts.get(l[0].h) || hosts.set(l[0].h, []).get(l[0].h)).push(l);
    for (const [h, grupos] of hosts) for (let i = 0; i < grupos.length; i += MAX_LOTE) void busca(h, grupos.slice(i, i + MAX_LOTE));
  }
  async function umaAUma(h, grupos) {
    await Promise.all(grupos.map(async (l) => {
      try { const r = await comReserva(urlAba(h, l[0].aba), rede(urlAba(h, l[0].aba), limpo(), h)); const t = await r.text(); l.forEach((x) => x.res(copia(t, r.status))); } catch (e) { l.forEach((x) => x.rej(e)); }
    }));
  }
  const copia = (texto, status) => new Response(texto, { status, headers: { 'Content-Type': 'application/json' } });
  async function busca(h, grupos) {
    if (grupos.length < 2 || semLote) return umaAUma(h, grupos);
    let r, j;
    try { r = await rede(h + '/v1/macro?modo=lote&abas=' + grupos.map((l) => l[0].aba).join(','), limpo(), h); j = await r.json().catch(() => null); } catch (e) { await Promise.all(grupos.map(async (l) => { const c = await salvo(urlAba(h, l[0].aba)); if (!c) return l.forEach((x) => x.rej(e)); const t = await c.text(); l.forEach((x) => x.res(copia(t, 200))); })); return; }
    if (!r.ok || !j || !j.lote) { if (r.status === 400 || r.status === 404) semLote = true; return umaAUma(h, grupos); }
    cont.economizados += grupos.length - 1;
    for (const l of grupos) {
      const b = j.lote[l[0].aba], u = urlAba(h, l[0].aba), t = JSON.stringify(b?.body ?? { error: 'lista_indisponivel' });
      if (b?.status === 200) void guarda(u, t);
      const c = b?.status === 200 ? null : await salvo(u), tc = c ? await c.text() : t;
      l.forEach((x) => x.res(copia(tc, c ? 200 : b?.status || 502)));
    }
  }

  function pedir(input, init) {
    const ehReq = typeof Request !== 'undefined' && input instanceof Request;
    const bruto = ehReq ? input.url : String(input || '');
    if (!/\.workers\.dev\//.test(bruto)) return nativo(input, init);
    let u; try { u = new URL(bruto); } catch { return nativo(input, init); }
    if (!HOST.test(u.origin) || w.DIARIO_DEMO) return nativo(input, init);
    const h = u.origin, metodo = String(init?.method || (ehReq && input.method) || 'GET').toUpperCase();
    cont.total++;
    /* Gravação: passa sempre; se der certo, prova que a nuvem voltou. */
    if (metodo !== 'GET') { cont.rede++; const p = nativo(input, init); p.then((r) => { if (r.status !== 429 && r.status < 520) ok(h + u.pathname); }, () => {}); return p; }
    if (ehReq) return rede(input, init, h);
    let auth = false; try { auth = new Headers(init?.headers || {}).has('authorization'); } catch {}
    const sinal = init?.signal || null;
    if (!auth && u.pathname === '/v1/macro' && u.searchParams.get('modo') === 'cotacoes' && /^[a-z]{2,4}$/.test(u.searchParams.get('aba') || '')) {
      const p = new Promise((res, rej) => { fila.push({ h, aba: u.searchParams.get('aba'), res, rej }); });
      if (!timerFila) timerFila = setTimeout(despacha, ESPERA_LOTE);
      return comSinal(p, sinal);
    }
    if (auth) return rede(input, init, h);
    const viva = voo.get(bruto);
    if (viva) { cont.economizados++; return comSinal(viva.then((r) => r.clone()), sinal); }
    /* Quem compartilha não pode ser cancelado por outro: a rede usa prazo próprio e cada tela cancela só a sua espera. */
    const { signal: _s, ...resto } = init || {};
    const p = comReserva(bruto, rede(bruto, { ...resto, signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(30000) : undefined }, h));
    voo.set(bruto, p); p.catch(() => {}).finally(() => { if (voo.get(bruto) === p) voo.delete(bruto); });
    return comSinal(p.then((r) => r.clone()), sinal);
  }
  function instalar(f) {
    if (nativo) return api;
    nativo = f || (w.fetch && w.fetch.bind(w)); if (!nativo) return api;
    if (!f) w.fetch = function (input, init) { return pedir(input, init); };
    return api;
  }
  const api = Object.freeze({
    versao: 1681, instalar, pedir, volta,
    fora: () => avisou,
    uso: () => ({ ...cont, em_pausa: [...disj].filter(([, d]) => d.vezes).map(([h, d]) => ({ rota: h.replace('https://', '').replace('.lucianosilva43567.workers.dev', ''), ate: new Date(d.ate).toISOString() })) })
  });
  return api;
});
