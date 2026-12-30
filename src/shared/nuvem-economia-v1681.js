/* v1681 — Economia de pedidos à nuvem (Cloudflare grátis: 100 mil pedidos por dia, contando app, Terminal e ponte).
 * Fica na frente do fetch, só para os Workers do Diário e só para leituras (GET):
 *  1. Lote: listas de cotação pedidas juntas (idx, fx, fut…) viram um pedido só (/v1/macro?modo=lote), até 4 por vez.
 *  2. Pedido repetido: duas telas pedindo o mesmo endereço público ao mesmo tempo usam a mesma resposta.
 *  3. Disjuntor por rota: 3 falhas seguidas e ela descansa (1 min, 2 min… até 10 min). Com 3 rotas paradas,
 *     avisa uma vez que a nuvem está fora e volta sozinho. Gravações (POST/PUT/PATCH/DELETE) nunca são seguradas.
 *  4. Última leitura: listas e painéis públicos ficam guardados no aparelho; com a nuvem fora, a tela mostra essa
 *     leitura marcada como desatualizada (o horário de cada preço vai junto), em vez de "Carregando…" sem fim.
 *  5. Mercado fechado (v1683): com B3 e Nova York fechadas, cada leitura pública tem um intervalo mínimo (piso) e a
 *     resposta guardada atende quem pedir antes disso. Pregão aberto não muda. Botão de atualizar fura o piso.
 *     Se este aparelho passar de 30 mil pedidos no dia, as listas ficam em 30 s (60 s acima de 45 mil).
 * Sem timer próprio, sem guardar dado privado: pedido com sessão (Authorization) nunca é compartilhado. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.document && !root.DiarioNuvem) { root.DiarioNuvem = api; api.instalar(); }
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const HOST = /^https:\/\/[a-z0-9-]+\.lucianosilva43567\.workers\.dev$/;
  const B0 = 'https://diario-trader.lucianosilva43567.workers.dev';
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
    cont.rede++; contaDia(1);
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
  const GUARDA = /^\/v1\/(macro|noticias|mercado|panorama|juros|fluxo|agenda|adrs|sentimento|extras|candles|cotacoes-ativos|focus-ipca|pauta)\b/; /* v1815: pauta única */
  const guardavel = (u) => { const x = new URL(u); return GUARDA.test(x.pathname) && u.length < 600; };
  async function guarda(url, texto) {
    lembra(url, texto);
    try {
      if (!w.caches || !guardavel(url) || texto.length > 4e5 || Date.now() - (salvos.get(url) || 0) < 60000) return;
      salvos.set(url, Date.now());
      await (await w.caches.open(COFRE)).put(url, new Response(texto, { headers: { 'Content-Type': 'application/json', 'x-salvo': String(Date.now()) } }));
    } catch {}
  }
  /* ---- v1683: piso por rota com o mercado fechado ---- */
  const LISTA_PISO = { cri: [300, 600], fut: [120, 900], idx: [120, 900], fx: [120, 900], cmd: [120, 900] }; /* o resto: 15 min */
  const ROTA_PISO = { noticias: [120, 300], adrs: [300, 900], 'dados-saiu': [120, 900], 'cripto-tv': [300, 600], 'aulas-geo': [900, 1800], pauta: [300, 900], 'placar-jornal': [1800, 3600], 'cvm-docs': [900, 1800] }; /* v1805: cripto pelo TradingView; v1815: pauta única; v1816: velas do Placar do Jornal; v1817: CVM dos 7 dias na aba Empresa da ficha */
  const LONGAS = /^\/v1\/(cotacoes-ativos|candles|tecnico-candles|sentimento|juros|fluxo|agenda|panorama|mercado|extras|ewz|indices-b3|cripto|sazonalidade|series|historico-preco|macro-fiscal|extremos|focus-ipca)$/;
  const mem = new Map(), MAX_MEM = 90;
  let nCache = null, livreAte = 0, toque = Date.now();
  /** 0 = pregão (B3 ou Nova York); 1 = dia útil com as duas fechadas; 2 = fim de semana ou feriado nas duas. */
  function nivel(agora = Date.now()) {
    if (nCache && Math.abs(agora - nCache.t) < 15000) return nCache.v;
    let v = 0;
    try {
      const S = w.DiarioSessoes; if (!S?.session) return 0;
      const p = S.local(agora, 'America/Sao_Paulo'), aberto = (id) => {
        const s = S.session(id, agora), min = S.local(agora, id === 'NYSE' ? 'America/New_York' : 'America/Sao_Paulo').minute;
        if (s.state === 'desconhecido') return true;
        if (s.state === 'regular' || s.state === 'leilao') return true;
        /* 20 min antes da abertura e 10 min depois do fechamento (leilão e ajuste) ainda contam como pregão */
        return S.tradingDay(id === 'NYSE' ? 'US' : 'B3', s.date) === true && s.state !== 'overnight' && min >= s.open - 20 && min < s.close + 10;
      };
      if (['B3', 'WIN', 'WDO', 'NYSE'].some(aberto)) v = 0;
      else {
        const parado = (dia) => S.tradingDay('B3', dia) === false && S.tradingDay('US', dia) === false;
        /* domingo à noite os futuros de fora reabrem: já vale o piso de dia útil */
        v = parado(p.date) && !(p.minute >= 1200 && !parado(S.shift(p.date, 1))) ? 2 : 1;
      }
    } catch { v = 0; }
    nCache = { t: agora, v }; return v;
  }
  const DIA = 'diario-nuvem-dia', hojeUtc = () => new Date().toISOString().slice(0, 10);
  let dia = null, soma = 0;
  function contaDia(n) {
    try {
      const ls = w.localStorage; if (!ls) return 0;
      soma += n;
      if (!dia || dia.d !== hojeUtc() || soma >= 20) {
        let g = null; try { g = JSON.parse(ls.getItem(DIA) || 'null'); } catch {}
        dia = g && g.d === hojeUtc() ? { d: g.d, n: g.n + soma } : { d: hojeUtc(), n: soma };
        soma = 0; ls.setItem(DIA, JSON.stringify(dia));
      }
      return dia.n + soma;
    } catch { return 0; }
  }
  /** Intervalo mínimo em ms para este endereço agora (0 = sem piso). */
  function piso(url, agora = Date.now()) {
    let u; try { u = new URL(url); } catch { return 0; }
    const modo = u.searchParams.get('modo'), aba = u.searchParams.get('aba'), n = nivel(agora);
    const lista = u.pathname === '/v1/macro' && modo === 'cotacoes';
    if (!n) { if (!lista) return 0; const h = contaDia(0); return h > 45000 ? 60000 : h > 30000 ? 30000 : 0; }
    let s = 0;
    if (lista) s = (LISTA_PISO[aba] || [900, 900])[n - 1];
    else if (u.pathname === '/v1/macro') s = 900;
    else if (LONGAS.test(u.pathname)) s = /candles/.test(u.pathname) && /(BTC|ETH|SOL|USDT)/.test(u.search) ? 120 : 900;
    else s = (ROTA_PISO[u.pathname.replace('/v1/', '')] || [0, 0])[n - 1];
    return s * 1000 * (agora - toque > 600000 ? 3 : 1); /* ninguém mexe há 10 min: espaça mais */
  }
  function lembra(url, texto) {
    if (typeof texto !== 'string' || texto.length < 3 || texto.length > 2e6 || /^\{"(error|erro)"/.test(texto) || /"itens":(\[\]|\{\})/.test(texto)) return;
    mem.delete(url); mem.set(url, { t: Date.now(), texto });
    while (mem.size > MAX_MEM) mem.delete(mem.keys().next().value);
  }
  /** Resposta guardada que ainda vale pelo piso, ou null. Leitura feita durante o pregão só vale 1 min depois que ele fecha. */
  function noPiso(url, agora = Date.now()) {
    const p = piso(url, agora); if (!p || agora < livreAte) return null;
    const m = mem.get(url); if (!m) return null;
    const limite = nivel(agora) && nivelSem(m.t) === 0 ? Math.min(p, 60000) : p;
    return agora - m.t < limite ? m.texto : null;
  }
  const nivelSem = (t) => { const g = nCache; nCache = null; const v = nivel(t); nCache = g; return v; };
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
    try { const r = await p; if (r.ok) { if (guardavel(url) || piso(url)) void r.clone().text().then((t) => guarda(url, t)).catch(() => {}); return r; } if (r.status !== 429 && r.status < 500) return r; return (await salvo(url)) || r; }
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

  /** v1687: a pasta dados-publicos não vai para o site; quem pede por caminho relativo recebia 404. Lê do repositório, como o resto do app. */
  function dadoPublico(u, init) {
    if (!u.includes('dados-publicos/') || w.DIARIO_DEMO || String(init?.method || 'GET').toUpperCase() !== 'GET') return null;
    const l = w.location; if (!l?.hostname || /^(localhost|127\.|\[?::1)/.test(l.hostname)) return null;
    let x; try { x = new URL(u, l.href); } catch { return null; }
    const m = x.origin === l.origin && /\/(dados-publicos\/[\w./-]+\.json)$/.exec(x.pathname);
    return m ? 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/' + m[1] : null;
  }

  function pedir(input, init) {
    const ehReq = typeof Request !== 'undefined' && input instanceof Request;
    const bruto = ehReq ? input.url : String(input || '');
    if (!ehReq) { const pub = dadoPublico(bruto, init); if (pub) return nativo(pub, init); }
    if (!/\.workers\.dev\//.test(bruto)) return nativo(input, init);
    let u; try { u = new URL(bruto); } catch { return nativo(input, init); }
    if (!HOST.test(u.origin) || w.DIARIO_DEMO) return nativo(input, init);
    const h = u.origin, metodo = String(init?.method || (ehReq && input.method) || 'GET').toUpperCase();
    cont.total++;
    /* Gravação: passa sempre; se der certo, prova que a nuvem voltou. */
    if (metodo !== 'GET') { cont.rede++; contaDia(1); const p = nativo(input, init); p.then((r) => { if (r.status !== 429 && r.status < 520) ok(h + u.pathname); }, () => {}); return p; }
    if (ehReq) return rede(input, init, h);
    let auth = false; try { auth = new Headers(init?.headers || {}).has('authorization'); } catch {}
    const sinal = init?.signal || null;
    if (!auth) {
      const lista = u.pathname === '/v1/macro' && u.searchParams.get('modo') === 'cotacoes', chave = lista ? urlAba(h, u.searchParams.get('aba')) : bruto;
      const g = noPiso(chave); if (g !== null) { cont.economizados++; return comSinal(Promise.resolve(copia(g, 200)), sinal); }
    }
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
  const atualizarJa = (ms = 5000) => { livreAte = Date.now() + ms; };
  function instalar(f) {
    if (nativo) return api;
    nativo = f || (w.fetch && w.fetch.bind(w)); if (!nativo) return api;
    if (!f) {
      w.fetch = function (input, init) { return pedir(input, init); };
      const mexeu = () => { toque = Date.now(); };
      for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart']) w.addEventListener?.(ev, mexeu, { passive: true, capture: true });
      /* Botão de atualizar busca de verdade, mesmo com o mercado fechado. */
      w.addEventListener?.('click', (e) => { const b = e.target?.closest?.('button,[role=button]'); if (b && (b.dataset?.cqr || /atualizar|recarregar|↻/i.test((b.getAttribute('aria-label') || '') + ' ' + (b.title || '') + ' ' + (b.textContent || '').slice(0, 40)))) atualizarJa(); }, true);
    }
    return api;
  }
  const api = Object.freeze({
    versao: 1687, instalar, pedir, dadoPublico, volta, nivel, piso, atualizarJa,
    pisoLista: (aba) => piso(B0 + '/v1/macro?modo=cotacoes&aba=' + aba),
    fora: () => avisou,
    uso: () => ({ ...cont, hoje: contaDia(0), mercado: ['pregão', 'fechado', 'fim de semana ou feriado'][nivel()], em_pausa: [...disj].filter(([, d]) => d.vezes).map(([h, d]) => ({ rota: h.replace('https://', '').replace('.lucianosilva43567.workers.dev', ''), ate: new Date(d.ate).toISOString() })) })
  });
  return api;
});
