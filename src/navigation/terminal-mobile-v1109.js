/* v1109 — Terminal no celular conforme as referências do dono do app.
 * Só atua com body.tpro-mobile na aba Terminal; o PC não muda.
 * - Cabeçalho do ativo: logo, ticker com seletor (busca de qualquer ativo), nome, preço e variação.
 * - Linha de cotação: "TICKER · 1D · B3 ● A … M … m … F … variação".
 * - Barra: períodos 1D 5D 1M 3M 6M 1A + ícones (candles/linha, fx, camadas, desenho, tela cheia),
 *   usando as gavetas e botões que já existem (não duplica controles nem gráficos).
 * - Puxador inferior: Menu do Terminal em blocos; Notícias/Fundamentos abrem a gaveta do ativo
 *   (Notícias, Fundamentos, Fluxo) com dados reais do app — o que não existir aparece como indisponível.
 * Sem timers recorrentes; atualização por mutação do #v421-gp e por ação do usuário.
 */
(function (root, doc) {
  'use strict';
  if (!doc || root.DiarioTerminalMobile) return;
  const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const g = (fn, fb) => { try { const v = fn(); return v === undefined ? fb : v; } catch { return fb; } };
  const nf = (v, d = 2) => (v == null || !Number.isFinite(Number(v)) ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const ativo = () => g(() => tab, '') === 'term' && doc.body.classList.contains('tpro-mobile');
  const state = () => g(() => root.DIARIO_GP421?.state?.(), null) || g(() => root.DIARIO_V421?.get?.(), null) || { a: 'IBOV', per: '1A', freq: 'D' };
  const setA = sym => { g(() => root.DIARIO_V421?.set?.({ a: sym, b: '', mode: 'single' })); };
  const B3 = /^[A-Z][A-Z0-9]{2}[A-Z]\d{1,2}F?$/;
  const INDICES = new Set(['IBOV', 'SPX', 'NDX', 'DXY', 'VIX', 'USDBRL', 'BRENT', 'WTI', 'OURO', 'COBRE', 'PRATA', 'EWZ', 'BTCUSD']);
  const ICON = {
    down: '<path d="M6 9l6 6 6-6"/>', candle: '<path d="M8 4v3m0 10v3M16 4v6m0 8v2"/><rect x="5.5" y="7" width="5" height="10" rx="1"/><rect x="13.5" y="10" width="5" height="8" rx="1"/>',
    line: '<path d="M3 17l5-6 4 3 8-9"/>', fx: '<path d="M14 4h-2.5a2.5 2.5 0 0 0-2.5 2.5V20M6 10h7"/><path d="M14 13l6 7m0-7l-6 7"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>', pen: '<path d="M4 20l4-1 11-11-3-3L5 16l-1 4z"/><path d="M14 6l3 3"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>', right: '<path d="M9 6l6 6-6 6"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
    mercados: '<path d="M4 20V10m5 10V4m5 16v-8m5 8V7"/>', graficos: '<path d="M6 5v3m0 8v3M12 3v4m0 10v4M18 6v3m0 6v3"/><rect x="4" y="8" width="4" height="8" rx="1"/><rect x="10" y="7" width="4" height="10" rx="1"/><rect x="16" y="9" width="4" height="6" rx="1"/>',
    economia: '<path d="M3 21h18M5 21V10m4 11V10m6 11V10m4 11V10M2 10l10-6 10 6"/>', research: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    ferramentas: '<path d="M14.5 6.5a4 4 0 0 0-5 5L4 17l3 3 5.5-5.5a4 4 0 0 0 5-5l-2.5 2.5-3-3 2.5-2.5z"/>', globo: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    monitor: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>', moeda: '<path d="M7 7h9l-3-3M17 17H8l3 3"/><path d="M12 9v6"/>', adr: '<rect x="3" y="6" width="18" height="12" rx="3"/><path d="M7 14l1.5-4L10 14m-2.5-1.5h2M12 10v4h1.5a2 2 0 0 0 0-4H12zM16 14v-4h1.5a1.2 1.2 0 0 1 0 2.4H16l2 1.6"/>',
    grafico: '<path d="M3 17l5-6 4 3 8-9"/><path d="M15 5h5v5"/>', pct: '<path d="M19 5L5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',
    noticia: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>', barras: '<path d="M4 20h16M7 17V11m5 6V7m5 10v-4"/>',
    sino: '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16z"/><path d="M10 20a2 2 0 0 0 4 0"/>', baixar: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    fluxo: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/>'
  };
  const ic = (n, s = 18) => '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICON[n] || '') + '</svg>';
  const nomeDe = sym => g(() => root.TraderAssetIdentity?.resolve?.(sym)?.name, '') || g(() => ({ IBOV: 'Ibovespa', SPX: 'S&P 500', NDX: 'Nasdaq 100', USDBRL: 'Dólar (USD/BRL)', DXY: 'Índice do dólar', VIX: 'VIX', BRENT: 'Petróleo Brent', WTI: 'Petróleo WTI', OURO: 'Ouro', COBRE: 'Cobre', PRATA: 'Prata', EWZ: 'iShares MSCI Brazil', BTCUSD: 'Bitcoin' })[sym], '') || sym;
  const CRIPTO = /^(BTC|ETH|SOL|XRP|BNB|ADA|DOGE|LTC|LINK|AVAX)(USD|USDT)?$/;
  const MOEDA = new Set(['USDBRL', 'DXY', 'EURUSD', 'EURBRL']), COMMOD = new Set(['BRENT', 'WTI', 'OURO', 'COBRE', 'PRATA']);
  const bolsa = sym => B3.test(sym) ? 'B3' : CRIPTO.test(sym) ? 'Cripto' : MOEDA.has(sym) ? 'Câmbio' : COMMOD.has(sym) ? 'Commodity' : INDICES.has(sym) ? 'Índice' : /^[A-Z.]{1,6}$/.test(sym) ? 'EUA' : '';
  // v1139: mostra o período escolhido e o tamanho de cada candle ("3M · diário"), em vez de só "1D", que confundia com o período 1D.
  const intervalo = () => { const s = state(); const per = s.per || '1A'; const iv = g(() => ({ '1D': '5m', '3D': '15m', '5D': '15m', '1M': '60m' })[per], '1d') || '1d'; const vela = iv === '1d' ? (s.freq === 'S' ? 'semanal' : s.freq === 'M' ? 'mensal' : 'diário') : iv === '60m' ? '1 h' : iv.replace('m', ' min'); return (per === '1D' ? 'Hoje' : per) + ' · ' + vela; };

  /* ---------- leitura do cabeçalho original (mesmos números do gráfico) ---------- */
  function cotacao(gp) {
    const h = gp.querySelector('.gp-hdr'); const r = { px: '—', ch: '', pct: '', dir: '' , o: '—', hi: '—', lo: '—' };
    if (!h) return r;
    const px = h.querySelector('.gp-px'), ch = h.querySelector('.gp-ch');
    r.px = (px?.textContent || '—').trim();
    if (ch) { const sm = ch.querySelector('small'); r.pct = (sm?.textContent || '').trim(); r.ch = (ch.textContent || '').replace(r.pct, '').trim(); r.dir = ch.classList.contains('up') ? 'up' : ch.classList.contains('dn') ? 'dn' : ''; }
    for (const em of h.querySelectorAll('.gp-l2 em')) { const k = (em.querySelector('span')?.textContent || '').trim(), v = (em.textContent || '').replace(k, '').trim(); if (k === 'O') r.o = v; if (k === 'H') r.hi = v; if (k === 'L') r.lo = v; }
    // variação com 2 casas (o cabeçalho original pode trazer 4 casas)
    const n = Number(String(r.ch).replace(/[^\d,+\-−]/g, '').replace('−', '-').replace(/\./g, '').replace(',', '.'));
    if (r.ch && Number.isFinite(n)) r.ch = (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (r.pct) r.pct = r.pct.replace(/^-/, '−');
    return r;
  }

  /* ---------- montagem no #v421-gp (idempotente) ---------- */
  function sync() {
    agendado = false;
    const gp = doc.getElementById('v421-gp');
    if (!gp || !ativo()) { if (sheet) fecharSheet(); return; }
    const prim = gp.querySelector('.gp-mobile-primary'), actions = gp.querySelector('.gp-mobile-actions');
    const s = state(), sym = s.a, q = cotacao(gp);
    // 1) cabeçalho do ativo
    if (prim) {
      let head = prim.querySelector('.tm9-head');
      if (!head) { head = doc.createElement('div'); head.className = 'tm9-head'; prim.prepend(head); }
      const sig = [sym, q.px, q.ch, q.pct, q.dir].join('|');
      if (head.dataset.sig !== sig) {
        head.dataset.sig = sig;
        head.innerHTML = '<button type="button" class="tm9-asset" data-tm9-picker="1" aria-haspopup="dialog" aria-label="Trocar ativo: ' + E(sym) + '"><span class="tm9-logo"></span><span class="tm9-id"><b>' + E(sym) + ' ' + ic('down', 16) + '</b><small>' + E(nomeDe(sym)) + '</small></span></button>' +
          '<div class="tm9-quote"><b>' + E(q.px) + '</b><span class="' + q.dir + '">' + E(q.ch) + (q.pct ? ' (' + E(q.pct.replace(/^\+/, '+')) + ')' : '') + '</span></div>';
        const logo = head.querySelector('.tm9-logo'), av = g(() => root.TraderAssetIdentity?.avatar?.(sym, {}), null);
        if (av) logo.append(av); else logo.textContent = sym.slice(0, 2);
      }
    }
    // 2) barra: períodos + ícones (reusa os controles originais)
    if (actions) {
      const drawers = actions.querySelectorAll('details[data-gp-mobile-drawer]');
      const per = actions.querySelector('[data-gp-mobile-drawer="period"]'), chart = actions.querySelector('[data-gp-mobile-drawer="chart"]');
      const bar2 = per?.querySelector('.gp-bar2'); if (bar2 && chart && !chart.contains(bar2)) chart.append(bar2);
      for (const d of drawers) { const k = d.dataset.gpMobileDrawer, sm = d.querySelector('summary'); const want = { ind: 'fx', chart: 'layers', draw: 'pen' }[k];
        if (sm && want && sm.dataset.tm9 !== want) { sm.dataset.tm9 = want; sm.innerHTML = ic(want, 20) + '<span class="sr">' + ({ fx: 'Indicadores', layers: 'Camadas e comparação', pen: 'Desenhos' })[want] + '</span>'; sm.setAttribute('aria-label', ({ fx: 'Indicadores', layers: 'Camadas e comparação', pen: 'Desenhos' })[want]); } }
      let tipo = actions.querySelector('[data-tm9-style]');
      if (!tipo) { tipo = doc.createElement('button'); tipo.type = 'button'; tipo.dataset.tm9Style = '1'; tipo.className = 'tm9-style'; }
      const ind = actions.querySelector('[data-gp-mobile-drawer="ind"]');
      if (ind && chart && ind.nextElementSibling !== chart) chart.before(ind);
      const ancora = ind || chart || actions.querySelector('.gp-mobile-full');
      if (ancora && tipo.nextElementSibling !== ancora) ancora.before(tipo);
      const candles = (s.style || 'line') === 'candles', label = candles ? 'Candles (tocar para linha)' : 'Linha (tocar para candles)';
      if (tipo.dataset.on !== String(candles)) { tipo.dataset.on = String(candles); tipo.innerHTML = ic(candles ? 'candle' : 'line', 20); tipo.setAttribute('aria-label', label); tipo.title = label; tipo.setAttribute('aria-pressed', String(candles)); }
    }
    // 3) linha de cotação
    const ctl = gp.querySelector('.gp-mobile-controls');
    if (ctl) {
      let ln = gp.querySelector('.tm9-line');
      if (!ln) { ln = doc.createElement('div'); ln.className = 'tm9-line'; ln.setAttribute('aria-label', 'Resumo do candle'); ctl.after(ln); }
      const sig = [sym, intervalo(), q.o, q.hi, q.lo, q.px, q.ch, q.pct].join('|');
      if (ln.dataset.sig !== sig) {
        ln.dataset.sig = sig; const ex = bolsa(sym);
        ln.innerHTML = '<b>' + E(sym) + ' · ' + E(intervalo()) + (ex ? ' · ' + E(ex) : '') + '</b><i class="tm9-dot" aria-hidden="true"></i>' +
          '<span><em>A</em>' + E(q.o) + '</span><span><em>M</em>' + E(q.hi) + '</span><span><em>m</em>' + E(q.lo) + '</span><span><em>F</em>' + E(q.px) + '</span><span class="' + q.dir + '">' + E(q.ch) + (q.pct ? ' (' + E(q.pct) + ')' : '') + '</span>';
      }
    }
    // 4) puxador inferior (substitui o dock de 3 botões; mesmo lugar)
    const dock = gp.querySelector('.gp-mobile-dock');
    if (dock && !dock.querySelector('[data-tm9-handle]')) {
      dock.classList.add('tm9-dock');
      dock.innerHTML = '<button type="button" class="tm9-handle" data-tm9-handle="1" aria-label="Abrir Menu do Terminal" aria-haspopup="dialog"><i></i></button>';
    }
    // 5) candles por padrão no celular (uma vez; o usuário pode voltar à linha)
    try { if (!localStorage.getItem('diario-tm9-candles') && (s.style || 'line') !== 'candles') { localStorage.setItem('diario-tm9-candles', '1'); root.DIARIO_V421?.set?.({ style: 'candles' }); } } catch (_) {}
    if (sheet) pintaSheet();
  }

  /* ---------- seletor de ativo com busca ---------- */
  const RK = 'diario-tm9-recentes';
  const recentes = () => { try { return JSON.parse(localStorage.getItem(RK) || '[]').filter(x => typeof x === 'string').slice(0, 8); } catch { return []; } };
  const lembrar = sym => { try { localStorage.setItem(RK, JSON.stringify([sym].concat(recentes().filter(x => x !== sym)).slice(0, 8))); } catch (_) {} };
  const SUGESTOES = ['PETR4', 'VALE3', 'ITUB4', 'BBDC4', 'BBAS3', 'WEGE3', 'PRIO3', 'ABEV3', 'B3SA3', 'BOVA11', 'IBOV', 'USDBRL', 'SPX', 'NDX', 'DXY', 'VIX', 'BRENT', 'OURO', 'EWZ', 'BTCUSD'];
  let picker = null;
  function abrirPicker() {
    fecharPicker(); fecharSheet();
    const el = doc.createElement('div'); el.className = 'tm9-picker'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Escolher ativo');
    el.innerHTML = '<div class="tm9-pk-in"><div class="tm9-pk-top"><label class="tm9-pk-busca">' + ic('search', 18) + '<input type="search" inputmode="search" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="Buscar ativo (ex.: ITUB4, AAPL, BTCUSD)" aria-label="Buscar ativo" data-tm9-q></label><button type="button" data-tm9-pk-close="1" aria-label="Fechar">' + ic('close', 20) + '</button></div><div class="tm9-pk-list" data-tm9-list></div></div>';
    doc.body.append(el); picker = el; listar(''); el.querySelector('[data-tm9-q]').focus({ preventScroll: true });
  }
  function fecharPicker() { picker?.remove(); picker = null; }
  function listar(q) {
    if (!picker) return;
    const t = String(q || '').trim().toUpperCase().replace(/[^A-Z0-9.=^\-]/g, '').slice(0, 14);
    const base = [...new Set(recentes().concat(SUGESTOES))];
    const achados = t ? base.filter(s => s.includes(t) || nomeDe(s).toUpperCase().includes(t)) : base;
    const novo = t && /^[A-Z0-9.=^\-]{1,14}$/.test(t) && !achados.includes(t) ? [t] : [];
    const item = (s, extra) => '<button type="button" data-tm9-pick="' + E(s) + '"><b>' + E(s) + '</b><small>' + E(extra || nomeDe(s)) + (bolsa(s) ? ' · ' + E(bolsa(s)) : '') + '</small></button>';
    picker.querySelector('[data-tm9-list]').innerHTML =
      (!t && recentes().length ? '<p class="tm9-pk-sec">Recentes</p>' + recentes().map(s => item(s)).join('') + '<p class="tm9-pk-sec">Sugestões</p>' + SUGESTOES.filter(s => !recentes().includes(s)).map(s => item(s)).join('') :
        (achados.length ? '<p class="tm9-pk-sec">' + (t ? 'Ativos encontrados' : 'Sugestões') + '</p>' + achados.map(s => item(s)).join('') : '')) +
      (novo.length ? '<p class="tm9-pk-sec">Abrir o ticker digitado</p>' + item(novo[0], 'Qualquer ativo da B3 ou dos EUA') : '');
  }

  /* ---------- gaveta: Menu do Terminal e Ativo ---------- */
  let sheet = null, sheetView = 'menu', aba = 'noticias';
  const MENU = [
    ['Mercados', 'mercados', [['Radar Global', 'globo', 'cmd:GLOBAL'], ['Monitor de Ativos', 'monitor', 'cmd:MON'], ['Moedas e Dólar', 'moeda', 'cmd:FX'], ['ADRs Brasileiras', 'adr', 'cmd:ADR']]],
    ['Gráficos', 'graficos', [['Gráfico Pro', 'grafico', 'gp']]],
    ['Economia', 'economia', [['Macro Global', 'globo', 'ws:macro'], ['Economia e Juros', 'pct', 'ws:eco']]],
    ['Research', 'research', [['Notícias', 'noticia', 'ativo:noticias'], ['Fundamentos', 'barras', 'ativo:fundamentos']]],
    ['Ferramentas', 'ferramentas', [['Alertas', 'sino', 'cmd:ALRT'], ['Exportar', 'baixar', 'exportar']]]
  ];
  function abrirSheet(view) { fecharPicker(); sheetView = view || 'menu'; if (!sheet) { sheet = doc.createElement('div'); sheet.className = 'tm9-sheet'; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); doc.body.append(sheet); } pintaSheet(); }
  function fecharSheet() { sheet?.remove(); sheet = null; }
  let ntTentativa = 0, ntCarregando = false;
  function pedirNoticias() {
    // Só por ação do usuário (abrir a aba) e no máximo 1 vez a cada 3 min; o feed público vem da Cloudflare.
    if (ntCarregando || Date.now() - ntTentativa < 18e4 || typeof root.TRM?.trFn !== 'function') return;
    ntTentativa = Date.now(); ntCarregando = true;
    Promise.resolve().then(() => root.TRM.trFn('noticias', {}, 18e4)).catch(() => {}).finally(() => { ntCarregando = false; if (sheet && sheetView === 'ativo' && aba === 'noticias') pintaSheet(); });
  }
  function noticias(sym, n) {
    const raw = g(() => root.TRM?.trGet?.('noticias', {})?.v?.itens, null) || g(() => root.NT?.v?.itens, null) || [];
    if (!Array.isArray(raw) || !raw.length) { pedirNoticias(); return []; }
    const k = [sym.toLowerCase(), nomeDe(sym).toLowerCase().split(' ')[0]].filter(x => x && x.length > 2);
    const diretas = raw.filter(it => k.some(w => String(it.t || '').toLowerCase().includes(w)));
    return (diretas.length ? diretas : raw).slice(0, n);
  }
  const quando = d => { const t = Date.parse(d); if (!Number.isFinite(t)) return ''; const m = Math.round((Date.now() - t) / 6e4); return m < 60 ? 'há ' + Math.max(1, m) + ' min' : m < 1440 ? 'há ' + Math.round(m / 60) + ' h' : new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }); };
  const urlOk = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : ''; } catch { return ''; } };
  function barrasDiarias(sym) { const L = g(() => root.TRM?.tec?.velas?.(sym, '1d')?.L, null); return Array.isArray(L) ? L.filter(x => Array.isArray(x) && Number.isFinite(x[4]) && x[4] > 0) : []; }
  let fundCache = { sym: '', data: null, estado: 'idle' };
  function pedirFund(sym) {
    if (fundCache.sym === sym && fundCache.estado !== 'idle') return;
    fundCache = { sym, data: null, estado: 'carregando' };
    const read = root.DiarioFicha?.fundamentosLocais; if (!read) { fundCache.estado = 'indisponivel'; return; }
    Promise.resolve().then(() => read(sym)).then(d => { if (fundCache.sym !== sym) return; fundCache = { sym, data: d || null, estado: d ? 'ok' : 'indisponivel' }; if (sheet) pintaSheet(); }).catch(() => { if (fundCache.sym === sym) { fundCache.estado = 'indisponivel'; if (sheet) pintaSheet(); } });
  }
  function resumoFund(sym, completo) {
    pedirFund(sym); const d = fundCache.sym === sym ? fundCache.data : null;
    const pct = v => nf(v, 1) + '%', mult = v => nf(v, 1) + 'x', bi = v => 'R$ ' + nf(Number(v) / 1e9, 1) + ' Bi';
    const mc = d ? (Number.isFinite(Number(d.valor_mercado_brl)) ? ['valor_mercado_brl', 'Mkt Cap', bi, 'monitor'] : ['market_cap_usd', 'Mkt Cap', v => 'US$ ' + nf(v / 1e9, 1) + ' Bi', 'monitor']) : ['valor_mercado_brl', 'Mkt Cap', bi, 'monitor'];
    const campos = [mc, ['pl', 'P/L', mult, 'barras'], ['pvp', 'P/VP', mult, 'noticia'], ['dividend_yield', 'Dividendo anunciado 12m', pct, 'pct'], ...(d?.dividendo_pago != null ? [['dividendo_pago', 'Dividendo pago 12m', pct, 'pct']] : []), ['roe', 'ROE', pct, 'info']]
      .concat(completo ? [['roic', 'ROIC', pct, 'info'], ['ev_ebitda', 'EV/EBITDA', mult, 'barras'], ['fcf_margin', 'Margem FCF', pct, 'pct'], ['revenue_growth_yoy', 'Receita a/a', pct, 'grafico']] : []);
    const linhas = campos.map(([k, l, f, i]) => { const v = d?.[k]; const ok = v != null && Number.isFinite(Number(v)); return '<div class="tm9-fl">' + ic(i, 16) + '<span>' + l + '</span><b>' + (ok ? E(f(Number(v))) : '—') + '</b></div>'; }).join('');
    const nota = fundCache.estado === 'carregando' ? 'Lendo dados do Research…' : !d ? 'Fundamentos indisponíveis para este ativo.' : 'Snapshot do Research · não é cotação ao vivo.';
    return linhas + '<p class="tm9-nota">' + E(nota) + '</p>';
  }
  function fluxo(sym) {
    const L = barrasDiarias(sym); if (L.length < 21 || !L.some(b => Number(b[5]) > 0)) return '<p class="tm9-nota">Fluxo indisponível: o histórico deste ativo não traz volume.</p>';
    const fin = b => (Number(b[5]) || 0) * b[4], ult = L.at(-1), med = L.slice(-21, -1).reduce((s, b) => s + fin(b), 0) / 20;
    let obv = 0; const obvs = []; for (let i = 1; i < L.length; i++) { obv += L[i][4] > L[i - 1][4] ? (L[i][5] || 0) : L[i][4] < L[i - 1][4] ? -(L[i][5] || 0) : 0; obvs.push(obv); }
    const d20 = obvs.at(-1) - obvs.at(-21), rel = med > 0 ? fin(ult) / med : null;
    const row = (i, l, v, cls) => '<div class="tm9-fl">' + ic(i, 16) + '<span>' + l + '</span><b class="' + (cls || '') + '">' + E(v) + '</b></div>';
    return row('barras', 'Volume financeiro (último pregão)', 'R$ ' + Math.round(fin(ult)).toLocaleString('pt-BR')) + row('grafico', 'Média 20 pregões', 'R$ ' + Math.round(med).toLocaleString('pt-BR')) +
      row('pct', 'Último / média', rel ? nf(rel, 2) + 'x' : '—', rel > 1.2 ? 'up' : rel < 0.8 ? 'dn' : '') + row('fluxo', 'OBV em 20 pregões', (d20 > 0 ? '+' : '') + Math.round(d20).toLocaleString('pt-BR'), d20 > 0 ? 'up' : d20 < 0 ? 'dn' : '') +
      '<p class="tm9-nota">Calculado do histórico diário (volume × fechamento). Fluxo por investidor (estrangeiro, institucional) não está disponível aqui.</p>';
  }
  function pintaSheet() {
    if (!sheet) return;
    const sym = state().a, gp = doc.getElementById('v421-gp'), q = gp ? cotacao(gp) : { px: '—', ch: '', pct: '', dir: '' };
    let html = '<button type="button" class="tm9-sh-handle" data-tm9-close="1" aria-label="Fechar"><i></i></button>';
    if (sheetView === 'menu') {
      html += '<div class="tm9-sh-head"><h2>Menu do Terminal</h2><button type="button" class="tm9-sh-busca" data-tm9-palette="1" aria-label="Buscar no Terminal">' + ic('search', 20) + '</button></div><div class="tm9-menu">' +
        MENU.map(([t, i, itens]) => '<section class="tm9-blk"><button type="button" class="tm9-blk-h" data-tm9-palette="' + E(t) + '">' + ic(i, 20) + '<b>' + E(t) + '</b>' + ic('right', 16) + '</button>' +
          itens.map(([l, ii, a]) => '<button type="button" class="tm9-it" data-tm9-act="' + E(a) + '">' + ic(ii, 18) + '<span>' + E(l) + '</span>' + ic('right', 15) + '</button>').join('') + '</section>').join('') + '</div>';
    } else {
      const abas = [['noticias', 'Notícias', 'noticia'], ['fundamentos', 'Fundamentos', 'barras'], ['fluxo', 'Fluxo', 'fluxo']];
      html += '<div class="tm9-sh-ativo"><div><b>' + E(sym) + '</b><small>' + E(nomeDe(sym)) + '</small></div><div class="tm9-quote"><b>' + E(q.px) + '</b><span class="' + q.dir + '">' + E(q.ch) + (q.pct ? ' (' + E(q.pct) + ')' : '') + '</span></div></div>' +
        '<div class="tm9-abas" role="tablist">' + abas.map(([k, l, i]) => '<button type="button" role="tab" data-tm9-aba="' + k + '" aria-selected="' + (aba === k) + '" class="' + (aba === k ? 'on' : '') + '">' + ic(i, 18) + l + '</button>').join('') + '</div>';
      if (aba === 'noticias') {
        const ns = noticias(sym, 4);
        html += '<div class="tm9-cols"><section class="tm9-card"><div class="tm9-card-h"><b>Últimas notícias</b><button type="button" data-tm9-act="cmd:NEWS">Ver mais ' + ic('right', 14) + '</button></div>' +
          (ns.length ? ns.map(n => { const u = urlOk(n.l); return '<article class="tm9-news">' + (u ? '<a href="' + E(u) + '" target="_blank" rel="noopener noreferrer">' + E(n.t) + '</a>' : '<b>' + E(n.t) + '</b>') + '<small>' + E(n.f || n.fonte || 'Mercado') + (quando(n.d) ? ' · ' + E(quando(n.d)) : '') + '</small></article>'; }).join('') : '<p class="tm9-nota">' + (ntCarregando ? 'Carregando manchetes…' : 'Nenhuma manchete disponível agora.') + '</p>') +
          '</section><section class="tm9-card"><div class="tm9-card-h"><b>Resumo dos fundamentos</b><span title="Snapshot do Research">' + ic('info', 16) + '</span></div>' + resumoFund(sym, false) + '</section></div>';
      } else if (aba === 'fundamentos') html += '<section class="tm9-card">' + resumoFund(sym, true) + '<button type="button" class="tm9-cta" data-fa-abrir="' + E(sym) + '">Dossiê completo</button></section>';
      else html += '<section class="tm9-card">' + fluxo(sym) + '</section>';
    }
    if (sheet.dataset.html !== html) { sheet.dataset.html = html; sheet.innerHTML = '<div class="tm9-sh-in">' + html + '</div>'; }
  }
  function exportarCsv() {
    const z = g(() => root.DIARIO_GP421?.indicatorData?.(), null), sym = state().a;
    const linhas = z?.visible?.length ? z.visible : barrasDiarias(sym);
    if (!linhas.length) { g(() => toast('Sem candles carregados para exportar.')); return; }
    const csv = 'data;abertura;maxima;minima;fechamento;volume\n' + linhas.map(b => [new Date(b[0] * 1000).toISOString().slice(0, 16).replace('T', ' '), b[1], b[2], b[3], b[4], b[5] ?? ''].map(v => String(v).replace('.', ',')).join(';')).join('\n');
    const a = doc.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' })); a.download = 'diario-trader-' + sym + '.csv'; doc.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }
  function executar(a) {
    if (a === 'gp') { fecharSheet(); root.TerminalCommandPolicy?.openGraph?.('GP'); return; }
    if (a === 'exportar') { exportarCsv(); return; }
    if (a === 'ativo:noticias') a = 'cmd:N ' + state().a;
    if (a === 'ativo:fundamentos') a = 'cmd:' + state().a + ' FA';
    fecharSheet();
    if (a.startsWith('ws:')) { if (root.DiarioTerminalBBG?.openWorkspace?.(a.slice(3))) return; a = 'cmd:' + (a === 'ws:macro' ? 'WMAP' : 'GC'); }
    const code = a.slice(4);
    root.TerminalCommandPolicy?.open?.(code);
  }

  /* ---------- eventos ---------- */
  doc.addEventListener('click', e => {
    const t = e.target?.closest?.('[data-tm9-picker],[data-tm9-pick],[data-tm9-pk-close],[data-tm9-style],[data-tm9-handle],[data-tm9-close],[data-tm9-palette],[data-tm9-act],[data-tm9-aba]');
    if (!t) { if (picker && e.target === picker) fecharPicker(); if (sheet && e.target === sheet) fecharSheet(); return; }
    e.preventDefault(); e.stopPropagation();
    const d = t.dataset;
    if (d.tm9Picker) { abrirPicker(); return; }
    if (d.tm9PkClose) { fecharPicker(); return; }
    if (d.tm9Pick) { const s = d.tm9Pick.toUpperCase(); lembrar(s); fecharPicker(); setA(s); return; }
    if (d.tm9Style) { const s = state(); root.DIARIO_V421?.set?.({ style: (s.style || 'line') === 'candles' ? 'line' : 'candles' }); return; }
    if (d.tm9Handle) { abrirSheet('menu'); return; }
    if (d.tm9Close) { fecharSheet(); return; }
    if (d.tm9Palette != null) { fecharSheet(); root.DiarioTerminalInicio?.open?.(); return; }
    if (d.tm9Act) { executar(d.tm9Act); return; }
    if (d.tm9Aba) { aba = d.tm9Aba; pintaSheet(); return; }
  }, true);
  doc.addEventListener('input', e => { if (e.target?.matches?.('[data-tm9-q]')) listar(e.target.value); });
  doc.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (picker) { fecharPicker(); e.stopPropagation(); } else if (sheet) { fecharSheet(); e.stopPropagation(); } }
    if (e.key === 'Enter' && e.target?.matches?.('[data-tm9-q]')) { const b = picker?.querySelector('[data-tm9-pick]'); if (b) b.click(); }
  });
  // Arrastar o puxador para cima abre o menu; para baixo fecha a gaveta.
  let y0 = null;
  doc.addEventListener('touchstart', e => { if (e.target?.closest?.('[data-tm9-handle],.tm9-sh-handle')) y0 = e.touches[0].clientY; }, { passive: true });
  doc.addEventListener('touchend', e => { if (y0 == null) return; const dy = e.changedTouches[0].clientY - y0; y0 = null; if (dy < -30 && !sheet) abrirSheet('menu'); else if (dy > 30 && sheet) fecharSheet(); }, { passive: true });

  let agendado = false;
  const agenda = () => { if (!agendado) { agendado = true; requestAnimationFrame(sync); } };
  if (typeof MutationObserver !== 'undefined' && doc.body) {
    new MutationObserver(rs => { if (!ativo() && !sheet) return; if (rs.some(r => r.target?.closest?.('#v421-gp') && !r.target.closest('.tm9-head,.tm9-line,.tm9-dock'))) agenda(); }).observe(doc.body, { childList: true, subtree: true, characterData: true });
  }
  root.TraderUI?.onRender?.('terminal-mobile-v1109', () => { if (!ativo()) { fecharSheet(); fecharPicker(); } agenda(); });
  root.matchMedia?.('(max-width: 860px)').addEventListener?.('change', agenda);
  root.DiarioTerminalMobile = Object.freeze({ VERSION: 'v1109', sync, abrirPicker, abrirSheet, fecharSheet });
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
