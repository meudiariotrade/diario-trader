/* DIÁRIO TERMINAL PRO — ETAPAS 5, 6 e 7 (v1092)
   Enriquece EXCLUSIVAMENTE o gráfico existente (#v421-gp) dentro do único Terminal (.trm).
   Zero segundo Terminal. Zero segundo gráfico principal. Zero polling no Supabase.
   Zero inline handlers (CSP estrita). Zero emojis (ícones limpos e tipografia institucional). */
(function (root, doc) {
  'use strict';
  if (root.DiarioTerminalGpPaineis) return;

  const K_PREF = 'diario-gp-paineis-v1092';
  const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = (v, d = 2) => (v == null || !Number.isFinite(Number(v)) ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const g = (fn, fb) => { try { const v = fn(); return v === undefined ? fb : v; } catch { return fb; } };

  const TEMPLATES = {
    meu_operacional: { nome: 'Meu operacional', ma: [20, 50, 200], obv: true, rsi: true },
    limpo: { nome: 'Gráfico limpo', ma: [], obv: false, rsi: false },
    pisani: { nome: 'Pisani', ma: [20, 200], obv: true, rsi: false },
    fibonaccing: { nome: 'Fibonaccing', ma: [20], obv: true, rsi: true },
    minervini: { nome: 'Minervini', ma: [50, 200], obv: false, rsi: false },
    lemos: { nome: 'Lemos', ma: [20], obv: false, rsi: false },
    oneil: { nome: "O'Neil", ma: [50, 200], obv: false, rsi: false },
    pring: { nome: 'Pring', ma: [50], obv: true, rsi: true },
    bollinger: { nome: 'Bollinger', ma: [20], obv: false, rsi: false },
    completa: { nome: 'Análise técnica completa', ma: [20, 50, 200], obv: true, rsi: true },
    daytrade: { nome: 'Day trade', ma: [20], obv: true, rsi: false },
    swing: { nome: 'Swing trade', ma: [20, 50], obv: true, rsi: true },
    macro: { nome: 'Análise macroeconômica', ma: [50, 200], obv: false, rsi: false }
  };

  const MONITOR_BASE = [
    ['IBOV', 'Ibovespa', 'Índice'],
    ['USDBRL', 'Dólar / Real', 'FX'],
    ['PETR4', 'Petrobras PN', 'B3'],
    ['VALE3', 'Vale ON', 'B3'],
    ['ITUB4', 'Itaú PN', 'B3'],
    ['BBAS3', 'Banco do Brasil', 'B3'],
    ['WEGE3', 'WEG ON', 'B3'],
    ['SPX', 'S&P 500', 'EUA'],
    ['NDX', 'Nasdaq 100', 'EUA'],
    ['DXY', 'Índice Dólar', 'FX'],
    ['BRENT', 'Petróleo Brent', 'Comm'],
    ['OURO', 'Ouro', 'Comm'],
    ['BTCUSD', 'Bitcoin', 'Cripto']
  ];

  const DEFAULT_PREF = {
    sideOpen: false,
    sideTab: 'noticias',
    bottomState: 'collapsed', // collapsed | partial | expanded (Seção 16: inicia recolhido)
    bottomTab: 'fundamentos',
    obv: false,
    rsi: false,
    template: 'meu_operacional'
  };

  let pref = (() => {
    try {
      const saved = JSON.parse(localStorage.getItem(K_PREF) || 'null');
      if (saved && typeof saved === 'object') return { ...DEFAULT_PREF, ...saved };
      const isDesk = typeof innerWidth === 'number' && innerWidth >= 1100;
      return { ...DEFAULT_PREF, sideOpen: isDesk };
    } catch {
      return { ...DEFAULT_PREF };
    }
  })();
  const savePref = () => { try { localStorage.setItem(K_PREF, JSON.stringify(pref)); } catch {} };

  function classifyAsset(sym) {
    const t = String(sym || '').toUpperCase().trim();
    if (/USDT$|USD$|BTC|ETH|SOL|BNB|XRP/.test(t) && !/^USDBRL$/.test(t)) return 'cripto';
    if (/^(IBOV|SPX|NDX|DJI|VIX|EWZ|WIN|WINFUT)$/.test(t)) return 'indice';
    if (/^(USDBRL|DXY|EURUSD|WDO|WDOFUT)$/.test(t) || t.startsWith('BC:')) return 'moeda';
    if (/^(BRENT|WTI|OURO|COBRE|PRATA|GC=F|CL=F)$/.test(t)) return 'commodity';
    if (/^[A-Z]{4}11$/.test(t)) {
      if (/^(BOVA|IVVB|SMAL|HASH|DIVO|GOLD|IMAB|IRFM|FIXA)11$/.test(t)) return 'etf';
      return 'fii';
    }
    if (/^[A-Z]{4}\d{1,2}$/.test(t)) return 'acao_br';
    return 'acao_us';
  }

  function bottomTabsForClass(classe) {
    if (classe === 'cripto') return [['estatisticas', 'Estatísticas'], ['evidencias', 'Evidências'], ['teses', 'Teses'], ['conselho', 'Conselho IA']];
    if (classe === 'fii') return [['fii', 'FII · P/VP & DY'], ['evidencias', 'Evidências'], ['teses', 'Teses'], ['conselho', 'Conselho IA']];
    if (classe === 'etf') return [['etf', 'ETF · Benchmark'], ['evidencias', 'Evidências'], ['teses', 'Teses'], ['conselho', 'Conselho IA']];
    if (['moeda', 'indice', 'commodity'].includes(classe)) return [['macro', 'Contexto Macro'], ['evidencias', 'Evidências'], ['teses', 'Teses'], ['conselho', 'Conselho IA']];
    return [['fundamentos', 'Fundamentos'], ['evidencias', 'Evidências'], ['teses', 'Teses'], ['conselho', 'Conselho IA']];
  }

  function getActiveState() {
    const s = g(() => root.DIARIO_GP421?.state?.(), null) || g(() => root.DIARIO_V421?.get?.(), null);
    return s && s.a ? s : { a: 'IBOV', per: '1A', freq: 'D', ma: [] };
  }

  function getBars(sym) {
    const L = g(() => root.TRM?.tec?.velas?.(sym, '1d')?.L, null);
    if (!Array.isArray(L) || L.length < 2) return [];
    return L.filter(x => Array.isArray(x) && Number.isFinite(x[4]) && x[4] > 0);
  }

  function computeObv(bars) {
    const out = new Array(bars.length).fill(0);
    let acc = 0;
    for (let i = 1; i < bars.length; i++) {
      const vol = Number(bars[i][5]) || 0;
      if (bars[i][4] > bars[i - 1][4]) acc += vol;
      else if (bars[i][4] < bars[i - 1][4]) acc -= vol;
      out[i] = acc;
    }
    return out;
  }

  function computeRsi(bars, period = 14) {
    const out = new Array(bars.length).fill(null);
    if (bars.length <= period) return out;
    let gain = 0, loss = 0;
    for (let i = 1; i <= period; i++) {
      const d = bars[i][4] - bars[i - 1][4];
      if (d > 0) gain += d; else loss -= d;
    }
    let ag = gain / period, al = loss / period;
    out[period] = al === 0 ? 100 : 100 - 100 / (1 + ag / al);
    for (let i = period + 1; i < bars.length; i++) {
      const d = bars[i][4] - bars[i - 1][4];
      ag = (ag * (period - 1) + (d > 0 ? d : 0)) / period;
      al = (al * (period - 1) + (d < 0 ? -d : 0)) / period;
      out[i] = al === 0 ? 100 : 100 - 100 / (1 + ag / al);
    }
    return out;
  }

  function renderSubchartSvg(title, series, opts) {
    const slice = series.slice(-120);
    const valid = slice.filter(v => v != null && Number.isFinite(v));
    if (valid.length < 3) return '';
    const W = 800, H = 74, padL = 6, padR = 54, cw = W - padL - padR;
    const mn = opts.fixedMin != null ? opts.fixedMin : Math.min(...valid);
    const mx = opts.fixedMax != null ? opts.fixedMax : Math.max(...valid);
    const sp = mx - mn || 1;
    const xAt = i => padL + (i / Math.max(1, slice.length - 1)) * cw;
    const yAt = v => 10 + ((mx - v) / sp) * (H - 18);
    let path = '';
    for (let i = 0; i < slice.length; i++) {
      const v = slice[i];
      if (v == null || !Number.isFinite(v)) continue;
      path += (path ? 'L' : 'M') + xAt(i).toFixed(1) + ',' + yAt(v).toFixed(1);
    }
    const last = valid[valid.length - 1];
    const refs = (opts.refs || []).map(r => `<line x1="${padL}" x2="${W - padR}" y1="${yAt(r).toFixed(1)}" y2="${yAt(r).toFixed(1)}" stroke="#262C3A" stroke-dasharray="3 3"/><text x="${W - padR + 4}" y="${(yAt(r) + 3).toFixed(1)}" fill="#8B94A6" font-size="9.5">${r}</text>`).join('');
    return `<div class="gp-sub-card"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-label="${E(title)}">${refs}<path d="${path}" fill="none" stroke="${opts.color}" stroke-width="1.5"/><text x="8" y="13" fill="#CBD5E1" font-size="10.5" font-weight="600">${E(title)}: ${E(opts.fmt ? opts.fmt(last) : nf(last, 1))}</text></svg></div>`;
  }

  function getContextualNews(sym) {
    const raw = g(() => root.TRM?.trGet?.('noticias', {})?.v?.itens, null) || g(() => root.NT?.v?.itens, null) || [];
    if (!Array.isArray(raw) || !raw.length) return { direta: [], macro: [] };
    const kwMap = {
      PETR4: ['petrobras', 'petroleo', 'brent', 'wti', 'combustivel', 'diesel'],
      VALE3: ['vale', 'minerio', 'china', 'siderurgia', 'ferro'],
      ITUB4: ['itau', 'banco', 'credito', 'selic', 'juros'],
      BBAS3: ['banco do brasil', 'banco', 'agro', 'selic'],
      BTCUSD: ['bitcoin', 'btc', 'cripto', 'etf', 'fed'],
      IBOV: ['ibovespa', 'b3', 'copom', 'selic', 'fiscal'],
      USDBRL: ['dolar', 'cambio', 'ptax', 'fiscal', 'fed']
    };
    const kws = kwMap[sym] || [sym.toLowerCase()];
    const direta = raw.filter(it => {
      const txt = (String(it.t || '') + ' ' + (it.tags || []).join(' ')).toLowerCase();
      return kws.some(k => txt.includes(k));
    }).slice(0, 8);
    const seen = new Set(direta.map(x => x.t));
    const macro = raw.filter(it => !seen.has(it.t)).slice(0, 8);
    return { direta, macro };
  }

  function buildEvidencias(sym, bars) {
    if (!root.DiarioEvidenciasEngine?.analyzeTechnicalEvidence || bars.length < 30) return null;
    try {
      const norm = bars.map(b => ({ t: b[0] * 1000, o: b[1], h: b[2], l: b[3], c: b[4], v: b[5] || 0 }));
      return root.DiarioEvidenciasEngine.analyzeTechnicalEvidence({ ticker: sym, market: classifyAsset(sym) === 'cripto' ? 'CRYPTO' : /^[A-Z]{4}\d{1,2}$/.test(sym) ? 'BR' : 'US', tf: '1d', candles: norm });
    } catch { return null; }
  }

  function renderSideHtml(sym, bars) {
    const tabs = [['noticias', 'Notícias'], ['monitor', 'Monitor'], ['teses', 'Teses'], ['alertas', 'Alertas'], ['aurea', 'Áurea']];
    let body = '';
    if (pref.sideTab === 'noticias') {
      const { direta, macro } = getContextualNews(sym);
      const itemHtml = it => `<article class="gp-news-it"><a href="${E(it.l || '#')}" target="_blank" rel="noopener">${E(it.t)}</a><div><small>${E(it.f || it.fonte || 'Fonte')}</small><button type="button" data-gpp-newsai="${E(it.t)}">Analisar</button></div></article>`;
      body = `<div class="gp-side-sec"><h4>Diretas e Setor · ${E(sym)}</h4>${direta.length ? direta.map(itemHtml).join('') : '<p class="gp-muted">Sem manchetes diretas recentes para ' + E(sym) + '.</p>'}</div>` +
        `<div class="gp-side-sec"><h4>Macro e Mercado</h4>${macro.length ? macro.map(itemHtml).join('') : '<p class="gp-muted">Abra Notícias ou atualize o feed do mercado.</p>'}</div>`;
    } else if (pref.sideTab === 'monitor') {
      body = `<div class="gp-mon">${MONITOR_BASE.map(([tk, nm, mk]) => `<button type="button" class="gp-mon-r${tk === sym ? ' on' : ''}" data-gpp-pick="${E(tk)}"><b>${E(tk)}</b><span>${E(nm)}</span><small>${E(mk)}</small></button>`).join('')}</div>`;
    } else if (pref.sideTab === 'teses') {
      const html = g(() => root.DiarioResearchTeses?.renderCentralTeses?.(sym), '');
      body = html || '<p class="gp-muted">Nenhuma tese ativa para ' + E(sym) + '. Acesse Research para gerar e acompanhar teses.</p>';
    } else if (pref.sideTab === 'alertas') {
      const last = bars.length ? bars[bars.length - 1][4] : null;
      const list = (g(() => root.S?.ax?.alpx, []) || []).filter(a => !a.fired).slice(-8).reverse();
      body = `<div class="gp-al-box"><p class="gp-muted">Ativo em foco: <b>${E(sym)}</b> (${nf(last)})</p><button type="button" class="gp-btn" data-gpp-alert="${E(sym)}">Criar alerta no nível atual</button><button type="button" class="gp-btn" data-gpp-cmd="ALRT">Abrir Central de Alertas</button></div>` +
        (list.length ? `<div class="gp-side-sec"><h4>Alertas ativos (${list.length})</h4>${list.map(a => `<div class="gp-al-row"><b>${E(a.c || a.s)}</b><span>${E(a.op)} ${nf(a.v)}</span></div>`).join('')}</div>` : '<p class="gp-muted">Sem alertas ativos.</p>');
    } else {
      body = `<div class="gp-aurea-list">
        <button type="button" data-gpp-ask="livermore" data-gpp-q="Análise técnica completa (Dow, OBV, RSI, S/R e Fibonacci)">Análise técnica completa (${E(sym)})</button>
        <button type="button" data-gpp-ask="livermore" data-gpp-q="Identifique cenários compradores e vendedores com gatilho, stop, alvos e invalidação">Cenários comprador e vendedor</button>
        <button type="button" data-gpp-ask="graham" data-gpp-q="Avalie fundamentos, valuation e margem de segurança">Fundamentos e valuation</button>
        <button type="button" data-gpp-ask="munger" data-gpp-q="Aplique inversão de risco: o que pode dar errado nesta tese?">Inversão de risco (Munger)</button>
        <button type="button" data-gpp-ask="dalio" data-gpp-q="Avalie regime macroeconômico e sensibilidade do ativo">Contexto macro (Dalio)</button>
      </div>`;
    }
    return `<aside class="gp-ctx-side" aria-label="Painel lateral contextual">
      <div class="gp-ctx-tabs">${tabs.map(([k, l]) => `<button type="button" class="${pref.sideTab === k ? 'on' : ''}" data-gpp-sidetab="${k}">${l}</button>`).join('')}</div>
      <div class="gp-ctx-sbody">${body}</div>
    </aside>`;
  }

  function renderBottomHtml(sym, bars) {
    const classe = classifyAsset(sym);
    const tabs = bottomTabsForClass(classe);
    if (!tabs.some(t => t[0] === pref.bottomTab)) pref.bottomTab = tabs[0][0];
    const collapsed = pref.bottomState === 'collapsed';
    let body = '';
    if (!collapsed) {
      if (pref.bottomTab === 'evidencias') {
        const ev = buildEvidencias(sym, bars);
        body = ev && root.DiarioEvidenciasEngine?.renderEvidenceHtml
          ? root.DiarioEvidenciasEngine.renderEvidenceHtml(ev)
          : '<p class="gp-muted">Histórico insuficiente para estudo estatístico de evidências.</p>';
      } else if (pref.bottomTab === 'teses') {
        body = g(() => root.DiarioResearchTeses?.renderCentralTeses?.(sym), '') || '<p class="gp-muted">Sem teses registradas para ' + E(sym) + '.</p>';
      } else if (pref.bottomTab === 'conselho') {
        body = `<div class="gp-bot-acts">
          <button type="button" class="gp-btn" data-gpp-ask="livermore" data-gpp-q="Parecer técnico bilateral completo">Livermore (Técnico)</button>
          <button type="button" class="gp-btn" data-gpp-ask="graham" data-gpp-q="Parecer fundamentalista">Graham (Fundamentos)</button>
          <button type="button" class="gp-btn" data-gpp-ask="munger" data-gpp-q="Inversão de risco">Munger (Crítico)</button>
          <button type="button" class="gp-btn" data-gpp-ask="dalio" data-gpp-q="Regime macroeconômico">Dalio (Macro)</button>
        </div>`;
      } else {
        const last = bars.length ? bars[bars.length - 1][4] : null;
        const ret21 = bars.length > 21 ? ((bars[bars.length - 1][4] / bars[bars.length - 22][4]) - 1) * 100 : null;
        const ret250 = bars.length > 250 ? ((bars[bars.length - 1][4] / bars[bars.length - 251][4]) - 1) * 100 : null;
        const rsi = computeRsi(bars).at(-1);
        const hi = bars.length ? Math.max(...bars.slice(-252).map(b => b[2])) : null;
        const dd = last && hi ? ((last / hi) - 1) * 100 : null;
        body = `<div class="gp-bot-grid">
          <div><small>Ativo / Classe</small><b>${E(sym)} · ${E(classe.replace('_', ' ').toUpperCase())}</b></div>
          <div><small>Último fechamento</small><b>${nf(last)}</b></div>
          <div><small>Retorno 1M / 12M</small><b>${ret21 != null ? (ret21 >= 0 ? '+' : '') + nf(ret21, 1) + '%' : '—'} / ${ret250 != null ? (ret250 >= 0 ? '+' : '') + nf(ret250, 1) + '%' : '—'}</b></div>
          <div><small>Drawdown 52s</small><b>${dd != null ? nf(dd, 1) + '%' : '—'}</b></div>
          <div><small>RSI(14)</small><b>${nf(rsi, 1)}</b></div>
        </div>
        <div class="gp-bot-acts">
          ${classe.startsWith('acao') || classe === 'fii' ? `<button type="button" class="gp-btn" data-fa-abrir="${E(sym)}">Abrir Ficha Completa</button><button type="button" class="gp-btn" data-gpp-cmd="${E(sym)} FA">Comando ${E(sym)} FA</button><button type="button" class="gp-btn" data-gpp-cmd="${E(sym)} DVD">Dividendos</button>` : ''}
          <button type="button" class="gp-btn" data-gpp-cmd="${E(sym)} HP">Histórico (HP)</button>
          <button type="button" class="gp-btn" data-gpp-cmd="WMAP">Mapa Mundial (WMAP)</button>
          <button type="button" class="gp-btn" data-eb-open="fibo">Biblioteca de Estratégias</button>
        </div>`;
      }
    }
    return `<section class="gp-ctx-bottom gp-bot-${pref.bottomState}" aria-label="Painel inferior contextual">
      <div class="gp-ctx-bbar">
        <div class="gp-ctx-tabs">${tabs.map(([k, l]) => `<button type="button" class="${pref.bottomTab === k && !collapsed ? 'on' : ''}" data-gpp-bottab="${k}">${l}</button>`).join('')}</div>
        <div class="gp-ctx-bctrls">
          <button type="button" data-gpp-botstate="collapsed" title="Recolher">_</button>
          <button type="button" data-gpp-botstate="partial" title="Parcial">◫</button>
          <button type="button" data-gpp-botstate="expanded" title="Expandir">□</button>
        </div>
      </div>
      ${collapsed ? '' : `<div class="gp-ctx-bbody">${body}</div>`}
    </section>`;
  }

  let lastSig = '';
  let queued = false;

  function sync() {
    queued = false;
    if (g(() => tab, '') !== 'term') return;
    const gp = doc.getElementById('v421-gp');
    if (!gp) return;
    const st = getActiveState();
    const sym = st.a;
    const bars = getBars(sym);

    // 1. Barra compacta de recursos Pro integrada ao #v421-gp (sem duplicar .gp-bar1/2/3)
    let bar = gp.querySelector('.gp-pro-bar');
    if (!bar) {
      bar = doc.createElement('div');
      bar.className = 'gp-pro-bar';
      const nav = gp.querySelector('.gp-navigation');
      if (nav) nav.after(bar); else gp.prepend(bar);
    }
    bar.innerHTML =
      `<select class="gp-pro-tpl" data-gpp-tpl="1" aria-label="Template operacional">${Object.entries(TEMPLATES).map(([k, v]) => `<option value="${k}"${pref.template === k ? ' selected' : ''}>${E(v.nome)}</option>`).join('')}</select>` +
      `<button type="button" class="gp-btn${pref.obv ? ' on' : ''}" data-gpp-toggle="obv">OBV</button>` +
      `<button type="button" class="gp-btn${pref.rsi ? ' on' : ''}" data-gpp-toggle="rsi">RSI</button>` +
      `<button type="button" class="gp-btn${pref.sideOpen ? ' on' : ''}" data-gpp-toggle="sideOpen">Lateral</button>` +
      `<button type="button" class="gp-btn${pref.bottomState !== 'collapsed' ? ' on' : ''}" data-gpp-bottoggle="1">Fundamentos &amp; Evidências</button>` +
      `<button type="button" class="gp-btn" data-gpp-ask="livermore" data-gpp-q="Analise o gráfico completo com evidências">Áurea</button>` +
      `<button type="button" class="gp-btn" data-gpp-cmd="WMAP">Mapa Mundial</button>`;

    // 2. Envolve o próprio .gp-plot em .gp-pro-stage (75% gráfico + 25% lateral recolhível)
    const plot = gp.querySelector('.gp-plot');
    if (!plot) return;
    let stage = gp.querySelector('.gp-pro-stage');
    if (!stage) {
      stage = doc.createElement('div');
      stage.className = 'gp-pro-stage';
      const main = doc.createElement('div');
      main.className = 'gp-pro-main';
      const subs = doc.createElement('div');
      subs.className = 'gp-pro-subs';
      const sideHost = doc.createElement('div');
      sideHost.className = 'gp-pro-sidehost';
      plot.before(stage);
      main.append(plot, subs);
      stage.append(main, sideHost);
    }

    // 3. Subpainéis sincronizados OBV / RSI abaixo do gráfico principal
    const subs = stage.querySelector('.gp-pro-subs');
    let subHtml = '';
    if (pref.obv && bars.length >= 10) {
      subHtml += renderSubchartSvg('OBV · ' + sym, computeObv(bars), { color: '#D4A017', fmt: v => Math.abs(v) >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : Math.round(v).toLocaleString('pt-BR') });
    }
    if (pref.rsi && bars.length >= 16) {
      subHtml += renderSubchartSvg('RSI(14) · ' + sym, computeRsi(bars), { color: '#60A5FA', fixedMin: 0, fixedMax: 100, refs: [70, 30] });
    }
    if (subs.dataset.html !== subHtml) { subs.dataset.html = subHtml; subs.innerHTML = subHtml; }

    // 4. Painel Lateral Multifuncional (preserva scroll ao atualizar)
    const sideHost = stage.querySelector('.gp-pro-sidehost');
    stage.classList.toggle('has-side', Boolean(pref.sideOpen));
    const sig = [sym, bars.length, pref.sideOpen, pref.sideTab, pref.bottomState, pref.bottomTab].join('|');
    if (sig !== lastSig) {
      lastSig = sig;
      const prevScroll = sideHost.querySelector('.gp-ctx-sbody')?.scrollTop || 0;
      sideHost.innerHTML = pref.sideOpen ? renderSideHtml(sym, bars) : '';
      const sb = sideHost.querySelector('.gp-ctx-sbody');
      if (sb && prevScroll) sb.scrollTop = prevScroll;

      // 5. Painel Inferior Recolhível e Adaptativo
      let botHost = gp.querySelector('.gp-pro-bothost');
      if (!botHost) {
        botHost = doc.createElement('div');
        botHost.className = 'gp-pro-bothost';
        stage.after(botHost);
      }
      botHost.innerHTML = renderBottomHtml(sym, bars);
    }
  }

  const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(sync); } };

  doc.addEventListener('click', e => {
    const t = e.target?.closest?.('[data-gpp-toggle],[data-gpp-bottoggle],[data-gpp-sidetab],[data-gpp-bottab],[data-gpp-botstate],[data-gpp-pick],[data-gpp-cmd],[data-gpp-ask],[data-gpp-newsai],[data-gpp-alert]');
    if (!t) return;
    e.preventDefault();
    if (t.dataset.gppToggle) { pref[t.dataset.gppToggle] = !pref[t.dataset.gppToggle]; savePref(); lastSig = ''; sync(); return; }
    if (t.dataset.gppBottoggle) { pref.bottomState = pref.bottomState === 'collapsed' ? 'partial' : 'collapsed'; savePref(); lastSig = ''; sync(); return; }
    if (t.dataset.gppSidetab) { pref.sideTab = t.dataset.gppSidetab; savePref(); lastSig = ''; sync(); return; }
    if (t.dataset.gppBottab) { pref.bottomTab = t.dataset.gppBottab; if (pref.bottomState === 'collapsed') pref.bottomState = 'partial'; savePref(); lastSig = ''; sync(); return; }
    if (t.dataset.gppBotstate) { pref.bottomState = t.dataset.gppBotstate; savePref(); lastSig = ''; sync(); return; }
    if (t.dataset.gppPick) { root.DIARIO_V421?.set?.({ a: t.dataset.gppPick }); lastSig = ''; schedule(); return; }
    if (t.dataset.gppCmd) {
      root.TraderTerminalV413?.view?.('advanced');
      setTimeout(() => root.DiarioTerminalTools?.run?.(t.dataset.gppCmd) || root.TRM?.roda?.(t.dataset.gppCmd), 40);
      return;
    }
    if (t.dataset.gppAlert) {
      const sym = t.dataset.gppAlert, bars = getBars(sym), last = bars.length ? bars[bars.length - 1][4] : null;
      if (last && root.TRM?.tec?.criaAlerta) root.TRM.tec.criaAlerta(sym, last, 'terminal');
      else if (typeof toast === 'function') toast('Sem cotação carregada para criar alerta em ' + sym + '.');
      lastSig = ''; sync(); return;
    }
    if (t.dataset.gppAsk && typeof root.DiarioConselhoIA === 'function') {
      const st = getActiveState(), bars = getBars(st.a), ev = buildEvidencias(st.a, bars);
      const brief = ev && root.DiarioEvidenciasEngine?.buildEvidenceBrief ? root.DiarioEvidenciasEngine.buildEvidenceBrief(ev) : '';
      root.DiarioConselhoIA(t.dataset.gppAsk, 'Terminal · ' + st.a, (t.dataset.gppQ || 'Análise completa') + ' para ' + st.a + '.\n' + brief);
      return;
    }
    if (t.dataset.gppNewsai && typeof root.DiarioConselhoIA === 'function') {
      const st = getActiveState();
      root.DiarioConselhoIA('schwartz', 'Impacto de Notícia · ' + st.a, 'Avalie o impacto condicional da manchete para ' + st.a + ': "' + t.dataset.gppNewsai + '". Diferencie fato observado de hipótese.');
    }
  });

  doc.addEventListener('change', e => {
    const sel = e.target?.closest?.('[data-gpp-tpl]');
    if (!sel) return;
    const tpl = TEMPLATES[sel.value];
    if (!tpl) return;
    pref.template = sel.value;
    pref.obv = Boolean(tpl.obv);
    pref.rsi = Boolean(tpl.rsi);
    savePref();
    root.DIARIO_V421?.set?.({ ma: [...tpl.ma] });
    lastSig = '';
    schedule();
  });

  if (typeof MutationObserver !== 'undefined' && doc.body) {
    new MutationObserver(records => {
      if (records.some(r => r.target?.id === 'v421-gp' || r.target?.closest?.('#v421-gp .gp-head'))) schedule();
    }).observe(doc.body, { childList: true, subtree: true });
  }
  root.TraderUI?.onRender?.('terminal-gp-paineis-v1092', schedule);
  root.DiarioColorLink?.registrar?.('gp-paineis', { nome: 'Gráfico Terminal', aplicar(tk) { if (g(() => tab, '') === 'term' && tk) { root.DIARIO_V421?.set?.({ a: tk }); lastSig = ''; schedule(); } } });

  const api = Object.freeze({ VERSION: 'v1092', sync, classifyAsset, bottomTabsForClass, TEMPLATES, computeObv, computeRsi });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioTerminalGpPaineis = api;
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : {});
