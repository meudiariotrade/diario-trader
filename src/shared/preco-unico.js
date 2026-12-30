/* v1454 — Preço único: uma leitura de cotação para todas as telas.
 * Ordem: Profit conectado e fresco (≤3 min) → mesma leitura da barra/Mercado (DiarioMarketData e listas
 * de Cotações) → rota pública /v1/cotacoes-ativos no Cloudflare (qualquer ação B3 ou EUA). Fica o dado
 * com horário mais novo. Sem Supabase, sem timer próprio: o ciclo roda junto do desenho da barra (2 s)
 * e só busca a rede para ativos que estão na tela, a cada 30 s com bolsa aberta e 5 min fechada.
 * Elementos com data-pu-tk são atualizados no lugar (sem redesenhar a tela).
 */
(function (root) {
  'use strict';
  if (root.DiarioPreco) return;
  const ROTA = 'https://diario-trader.lucianosilva43567.workers.dev/v1/cotacoes-ativos';
  const PROFIT_FRESCO = 180000;
  const ESQUECE = 180000; // ativo some da lista de busca 3 min depois de sair da tela
  const memo = Object.create(null); // 'BR:ABEV3' → {px,d1,ant,at,fonte,lido}
  const quer = Object.create(null); // 'BR:ABEV3' → último pedido
  const naTela = Object.create(null); // v1634: 'US:IT' → última vez que apareceu na tela
  let ultima = 0, emVoo = null, falhas = 0;

  const BR_RE = /^[A-Z][A-Z0-9]{3}\d{1,2}[A-Z]?$/; // v1455: aceita B3SA3
  const limpa = (tk) => String(tk || '').toUpperCase().trim().replace(/^(?:BMFBOVESPA|BOVESPA|B3|NASDAQ|NYSE|AMEX|OTC|ARCA|BATS):/, '').replace(/\.SA$/, '');
  function mercado(tk, mk) {
    const m = String(mk || '').toUpperCase();
    if (m === 'BR' || m === 'B3' || m === 'FII') return 'BR';
    if (m === 'US' || m === 'EUA' || m === 'USA' || m === 'NYSE' || m === 'NASDAQ' || m === 'ETF-US') return 'US';
    return BR_RE.test(limpa(tk)) ? 'BR' : 'US';
  }
  const chave = (tk, mk) => { const t = limpa(tk); return t ? mercado(t, mk) + ':' + t : ''; };
  const num = (x) => { const n = Number(x); return Number.isFinite(n) ? n : null; };
  const hora = (o) => { const t = Date.parse(o?.at || o?.horarioPreco || o?.priceAt || o?.em || o?.dado_em || ''); return Number.isFinite(t) ? t : null; };
  const cq = () => { try { return typeof CQ !== 'undefined' && CQ ? CQ : root.CQ || null; } catch { return root.CQ || null; } };
  /* v1805: cotação mais velha nunca substitui a mais nova. Vale para a memória da rota, as listas de Cotações
   * (CQ.d) e as do Terminal: a borda pode responder de um cache mais antigo e o número voltava no tempo. */
  /** true se `nova` pode entrar no lugar de `atual`: só fica a antiga quando as duas têm horário e a nova é mais velha. */
  function maisNova(atual, nova) {
    if (!atual || !(num(atual.px) > 0)) return true;
    if (!nova || !(num(nova.px) > 0)) return false;
    const ha = hora(atual), hn = hora(nova);
    return !(ha && hn && hn < ha - 1000);
  }
  /** Lista nova de cotações com cada item mais velho trocado pelo da lista anterior (mesmo símbolo). */
  function mesclarItens(antigos, novos) {
    if (!Array.isArray(novos) || !Array.isArray(antigos) || !antigos.length) return novos;
    const id = (x) => String(x?.s || x?.c || x?.tk || '').toUpperCase();
    const ant = new Map(antigos.filter((x) => id(x)).map((x) => [id(x), x]));
    return novos.map((x) => { const a = ant.get(id(x)); return a && !maisNova(a, x) ? a : x; });
  }

  function deProfit(tk, agora) {
    const p = cq()?.pf?.[tk];
    const h = hora(p);
    if (p && num(p.px) > 0 && h && h <= agora + 60000 && agora - h < PROFIT_FRESCO) return { px: num(p.px), d1: num(p.d1), ant: num(p.fechamentoAnterior ?? p.pc), at: new Date(h).toISOString(), src: 'Profit', fonte: 'Profit' };
    return null;
  }
  function daLeitura(mk, tk) {
    // Mesma leitura que a barra de cotações e o Início usam (inclui sobreposição do Profit).
    if (mk === 'BR') {
      try {
        const md = root.DiarioMarketData;
        const q = md?.has?.(tk) ? md.get(tk) : null;
        if (q && num(q.px) > 0) return { px: num(q.px), d1: num(q.d1), ant: num(q.fechamentoAnterior), at: q.horarioPreco || null, src: q.fonte === 'Profit' ? 'Profit' : 'TV', fonte: q.fonte || 'TradingView' };
      } catch {}
    }
    try {
      const d = cq()?.d || {};
      for (const aba of mk === 'BR' ? ['br'] : ['us', 'adr']) {
        const row = (d[aba]?.itens || []).find((r) => r && (String(r.s || '').split(':').pop() === tk || r.c === tk) && num(r.px) > 0);
        if (row) return { px: num(row.px), d1: num(row.d1 ?? row.chg), ant: num(row.fechamentoAnterior), at: row.horarioPreco || null, src: 'TV', fonte: 'TradingView' };
      }
    } catch {}
    return null;
  }
  function daRota(k) {
    const m = memo[k];
    return m ? { px: m.px, d1: m.d1, ant: m.ant, at: m.at, src: m.fonte === 'Yahoo' ? 'Yahoo' : m.fonte === 'Finnhub' ? 'Finnhub' : 'TV', fonte: m.fonte } : null; // v1475: Finnhub nas ações dos EUA
  }

  /** Cotação atual do ativo, ou null. Registra o ativo para a próxima busca. */
  function get(tk, mk, agora = Date.now()) {
    const k = chave(tk, mk);
    if (!k || root.DIARIO_DEMO) return null;
    quer[k] = agora;
    const [m, t] = k.split(':');
    const pf = deProfit(t, agora);
    if (pf) return pf;
    /* v1705: leitura guardada no aparelho com mais de 7 dias não é preço de hoje (a Apple abria com o valor de novembro). */
    const recente = (q) => { const h = hora(q); return q && h && agora - h > 7 * 864e5 ? null : q; };
    const a = recente(daLeitura(m, t)), b = daRota(k);
    if (a?.src === 'Profit' && hora(a) && agora - hora(a) < PROFIT_FRESCO) return a;
    // v1652: a mesma regra de DiarioDados.escolherPreco — entre Profit salvo, Cotações e a rota, fica o mais novo.
    const D = root.DiarioDados;
    if (D?.escolherPreco) {
      const sv = recente(cq()?.saved?.[t]);
      return D.escolherPreco({ profitSalvo: sv && num(sv.px) > 0 ? { px: num(sv.px), d1: num(sv.d1), em: sv.em } : null, outros: [a, b].filter(Boolean) }, agora);
    }
    if (a && b) { const ha = hora(a), hb = hora(b); return hb && (!ha || hb > ha + 1000) ? b : a; }
    return a || b || null;
  }

  /** v1652: garante o preço de uma lista de ativos já (lotes de 60), para telas que montam tabelas inteiras. */
  function garantir(tks, mk) {
    const agora = Date.now(), lista = [];
    for (const tk of tks || []) { const k = chave(tk, mk); if (k) { quer[k] = agora; if (!memo[k] || agora - (memo[k].lido || 0) > intervalo(agora)) lista.push(k); } }
    if (!lista.length || root.DIARIO_DEMO || (typeof navigator !== 'undefined' && navigator.onLine === false)) return Promise.resolve(false);
    const lotes = [];
    for (let i = 0; i < lista.length; i += 60) lotes.push(lista.slice(i, i + 60));
    return Promise.all(lotes.map((l) => {
      const br = l.filter((k) => k.startsWith('BR:')).map((k) => k.slice(3)), us = l.filter((k) => k.startsWith('US:')).map((k) => k.slice(3));
      return fetch(ROTA + '?br=' + br.join(',') + '&us=' + us.join(','), { credentials: 'omit' })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => { const lido = Date.now(); for (const [k, q] of Object.entries(j?.itens || {})) if (num(q?.px) > 0) { if (!maisNova(memo[k], q)) { memo[k].lido = lido; continue; } memo[k] = { px: num(q.px), d1: num(q.d1), ant: num(q.ant), at: q.at || null, fonte: q.fonte || 'TradingView', lido, abe: num(q.abe), max: num(q.max), min: num(q.min), vol: num(q.vol) }; } /* v1675: dia completo para a caixinha; v1805: resposta mais velha não volta o preço */ return true; })
        .catch(() => false);
    })).then((r) => r.some(Boolean));
  }

  const aberta = (agora = Date.now()) => {
    // Janela larga (B3 9h55 e EUA até o fim do pós-mercado, em horário de Brasília).
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(agora)).map((x) => [x.type, x.value]));
    const min = +p.hour * 60 + +p.minute;
    // v1486: feriado na B3 e nos EUA ao mesmo tempo = mercado fechado (busca a cada 5 min, não 30 s).
    try { const S = root.DiarioSessoes; if (S?.tradingDay) { const d = S.local(agora, 'America/Sao_Paulo').date; if (S.tradingDay('B3', d) === false && S.tradingDay('US', d) === false) return false; } } catch {}
    return !['Sat', 'Sun'].includes(p.weekday) && min >= 9 * 60 + 55 && min <= 22 * 60;
  };
  /* v1683: B3 e Nova York fechadas = preço não muda; 15 min. Ativo novo na tela é buscado na hora, só ele. */
  const parado = (agora) => (root.DiarioNuvem?.nivel?.(agora) || 0) > 0;
  const tentou = {};
  const intervalo = (agora) => (parado(agora) ? 900000 : aberta(agora) ? 30000 : 300000) * Math.min(8, 2 ** falhas);

  function pedidos(agora) {
    // v1634: o que está na tela vem primeiro, depois o pedido mais recente. Antes a lista ia em ordem alfabética
    // e cortava em 60: com muitos ativos registrados pelos motores, IT e DECK da Carteira EUA ficavam sem preço.
    const br = [], us = [];
    for (const k of Object.keys(quer)) {
      if (agora - quer[k] > ESQUECE) { delete quer[k]; delete naTela[k]; continue; }
      (k.startsWith('BR:') ? br : us).push(k);
    }
    const peso = (k) => (agora - (naTela[k] || 0) < 10000 ? 1e15 : 0) + quer[k];
    const corta = (l) => l.sort((a, b) => peso(b) - peso(a) || (a < b ? -1 : 1)).slice(0, 60).map((k) => k.slice(3)).sort();
    return { br: corta(br), us: corta(us) };
  }

  function buscar(agora = Date.now(), forcar = false) {
    if (emVoo) return emVoo;
    if (root.DIARIO_DEMO || root.document?.hidden || (typeof navigator !== 'undefined' && navigator.onLine === false)) return Promise.resolve(false);
    let { br, us } = pedidos(agora);
    if (!forcar && agora - ultima < intervalo(agora)) {
      if (!parado(agora) || agora - ultima < 5000) return Promise.resolve(false);
      const falta = (m) => (t) => { const k = m + ':' + t; if (memo[k] || agora - (tentou[k] || 0) < 900000) return false; tentou[k] = agora; return true; };
      br = br.filter(falta('BR')); us = us.filter(falta('US'));
    }
    if (!br.length && !us.length) return Promise.resolve(false);
    ultima = agora;
    const url = ROTA + '?br=' + br.join(',') + '&us=' + us.join(',');
    emVoo = fetch(url, { credentials: 'omit' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status))))
      .then((j) => {
        const lido = Date.now();
        for (const [k, q] of Object.entries(j?.itens || {})) if (num(q?.px) > 0) { if (!maisNova(memo[k], q)) { memo[k].lido = lido; continue; } memo[k] = { px: num(q.px), d1: num(q.d1), ant: num(q.ant), at: q.at || null, fonte: q.fonte || 'TradingView', lido, abe: num(q.abe), max: num(q.max), min: num(q.min), vol: num(q.vol) }; } // v1675: dia completo para a caixinha; v1805: resposta mais velha não volta o preço
        falhas = 0;
        return true;
      })
      .catch(() => { falhas = Math.min(falhas + 1, 3); return false; })
      .finally(() => { emVoo = null; });
    return emVoo;
  }

  const fmt = (n, d = 2) => (num(n) === null ? '—' : Number(n).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }));

  const moeda = (n, estilo) => (estilo === 'usd'
    ? Number(n).toLocaleString('en-US', { style: 'currency', currency: 'USD' })
    : Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));

  function variacao(el, q) {
    const base = num(el.getAttribute('data-pu-base'));
    const sinal = el.getAttribute('data-pu-sinal') === '-1' ? -1 : 1;
    if (base > 0) return ((q.px / base) - 1) * 100 * sinal;
    return q.d1;
  }

  /** Atualiza no lugar os elementos marcados. Só mexe no texto quando muda. */
  function pintar(alvo = root.document) {
    if (!alvo?.querySelectorAll) return 0;
    const els = alvo.querySelectorAll('[data-pu-tk]');
    let mudou = 0;
    const agora = Date.now();
    els.forEach((el) => {
      const q = get(el.getAttribute('data-pu-tk'), el.getAttribute('data-pu-mk'), agora);
      if (!q) return;
      const campo = el.getAttribute('data-pu-campo') || 'px';
      const estilo = el.getAttribute('data-pu-fmt');
      let txt;
      if (campo === 'px') {
        const cur = el.getAttribute('data-pu-cur');
        txt = estilo ? moeda(q.px, estilo) : (cur ? cur + ' ' : '') + fmt(q.px, +(el.getAttribute('data-pu-dec') || 2));
      } else if (campo === 'calc') {
        // Valor, resultado e rentabilidade de uma posição: quantidade × preço (× câmbio) contra o custo.
        const qtd = num(el.getAttribute('data-pu-qtd')), fx = num(el.getAttribute('data-pu-fx')) || 1, custo = num(el.getAttribute('data-pu-custo'));
        if (!(qtd > 0)) return;
        const valor = qtd * q.px * fx, modo = el.getAttribute('data-pu-modo');
        const v = modo === 'lucro' ? (custo === null ? null : valor - custo) : modo === 'rent' ? (custo > 0 ? (valor / custo - 1) * 100 : null) : valor;
        if (v === null) return;
        txt = modo === 'rent' ? (v > 0 ? '+' : '') + fmt(v, 2) + '%' : moeda(v, estilo || 'brl');
        if (modo !== 'valor' && el.hasAttribute('data-pu-classe')) { el.classList.toggle('up', v > 1e-9); el.classList.toggle('dn', v < -1e-9); }
      } else if (campo === 'dia') {
        if (q.d1 === null || q.d1 === undefined) return;
        txt = (q.d1 > 0 ? '+' : '') + fmt(q.d1, 2) + '%';
        if (el.hasAttribute('data-pu-classe')) { el.classList.toggle('up', q.d1 > 1e-9); el.classList.toggle('dn', q.d1 < -1e-9); }
      } else if (campo === 'var') {
        const v = variacao(el, q);
        if (v === null) return;
        txt = (v >= 0 ? '+' : '') + fmt(v, +(el.getAttribute('data-pu-dec') || 1)) + '%';
        if (el.hasAttribute('data-pu-pill')) { el.classList.toggle('ativa', v >= 0); el.classList.toggle('stopada', v < 0); } // v1475: selo do Research troca de cor junto
        else el.style.color = v >= 0 ? '#34d399' : '#f87171';
      } else if (campo === 'src') {
        txt = q.src ? '· ' + q.src : '';
      } else return;
      if (el.textContent === txt) return;
      const antes = num(el.getAttribute('data-pu-ult'));
      el.textContent = txt;
      if (campo === 'px') {
        el.setAttribute('data-pu-ult', String(q.px));
        if (antes !== null && antes !== q.px && !root.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
          el.classList.remove('pu-up', 'pu-down');
          void el.offsetWidth;
          el.classList.add(q.px > antes ? 'pu-up' : 'pu-down');
        }
      }
      mudou++;
    });
    if (mudou) { try { root.dispatchEvent(new CustomEvent('diario:preco', { detail: { mudou } })); } catch {} }
    return mudou;
  }

  /** Chamado a cada desenho da barra: registra o que está na tela, busca se for a hora e repinta. */
  function ciclo() {
    const doc = root.document;
    if (!doc || doc.hidden) return;
    const agora = Date.now();
    doc.querySelectorAll('[data-pu-tk]').forEach((el) => { const k = chave(el.getAttribute('data-pu-tk'), el.getAttribute('data-pu-mk')); if (k) { quer[k] = agora; naTela[k] = agora; } });
    pintar(doc);
    buscar(agora).then((novo) => { if (novo) pintar(doc); });
  }

  /** Atributos para marcar um valor que deve seguir o preço ao vivo. */
  function attrs(tk, mk, campo = 'px', extra = {}) {
    const esc = (s) => String(s).replace(/[&"<>]/g, (c) => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' }[c]));
    let s = ' data-pu-tk="' + esc(limpa(tk)) + '" data-pu-mk="' + esc(mercado(tk, mk)) + '" data-pu-campo="' + esc(campo) + '"';
    for (const [k, v] of Object.entries(extra)) if (v !== undefined && v !== null && v !== '') s += ' data-pu-' + k + '="' + esc(v) + '"';
    return s;
  }

  try {
    const doc = root.document;
    if (doc && !doc.getElementById('pu-css')) {
      const st = doc.createElement('style');
      st.id = 'pu-css';
      st.textContent = '[data-pu-campo]{font-variant-numeric:tabular-nums}.pu-up{animation:pu-up 1.2s ease-out 1}.pu-down{animation:pu-down 1.2s ease-out 1}@keyframes pu-up{0%{background:rgba(16,185,129,.28)}100%{background:transparent}}@keyframes pu-down{0%{background:rgba(239,68,68,.28)}100%{background:transparent}}@media (prefers-reduced-motion:reduce){.pu-up,.pu-down{animation:none}}';
      (doc.head || doc.documentElement).appendChild(st);
    }
  } catch {}

  root.DiarioPreco = Object.freeze({ get, garantir, ciclo, pintar, buscar, attrs, chave, mercado, maisNova, mesclarItens, _memo: memo, _quer: quer, _pedidos: pedidos, _naTela: naTela, versao: 1652 });
})(typeof window !== 'undefined' ? window : globalThis);
