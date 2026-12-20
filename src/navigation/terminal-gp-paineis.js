/* DIÁRIO TERMINAL PRO — ESTAÇÃO GRÁFICO PRO NO #v421-gp (v1094)
   Fiel às referências visuais (Profit Pro + TradingView + Bloomberg + Economatica):
   - Barra vertical esquerda SVG (ferramentas gráficas)
   - Gráfico principal (#v421-gp .gp-plot) + OBV (dourado) + Volume Financeiro (barras verde/vermelho) + RSI
   - Painel direito 3-cards empilhados (Monitor + Notícias com filtros + Áurea Análise do Ativo / Mapa Global)
   - Painel inferior horizontal compacto (Fundamentos / Resultados / Dividendos / Valuation / Teses / Evidências + Dossiê Completo)
   Zero segundo Terminal. Zero segundo gráfico principal. Zero inline handlers. Zero emojis. */
(function (root, doc) {
  'use strict';
  if (root.DiarioTerminalGpPaineis) return;

  const K_PREF = 'diario-gp-paineis-v1096';
  const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = (v, d = 2) => (v == null || !Number.isFinite(Number(v)) ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const fmtVol = v => {
    if(v==null)return '—';
    const n = Number(v);
    if (!Number.isFinite(n)) return '—';
    const a = Math.abs(n);
    if (a >= 1e12) return (n / 1e12).toFixed(2).replace('.', ',') + 'T';
    if (a >= 1e9) return (n / 1e9).toFixed(2).replace('.', ',') + 'B';
    if (a >= 1e6) return (n / 1e6).toFixed(1).replace('.', ',') + 'M';
    if (a >= 1e3) return (n / 1e3).toFixed(1).replace('.', ',') + 'K';
    return n.toLocaleString('pt-BR',{maximumFractionDigits:a<1?6:2});
  };
  const g = (fn, fb) => { try { const v = fn(); return v === undefined ? fb : v; } catch { return fb; } };

  const TOOLS_SVG = [
    ['cursor', 'Cursor / Mira', '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 3l14 9-7 1-3 7z"/></svg>'],
    ['cross', 'Mira', '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><line x1="12" y1="3" x2="12" y2="21"/><line x1="3" y1="12" x2="21" y2="12"/></svg>'],
    ['trend', 'Linha de tendência', '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><line x1="4" y1="18" x2="20" y2="6"/><circle cx="4" cy="18" r="1.8"/><circle cx="20" cy="6" r="1.8"/></svg>'],
    ['hline', 'Linha horizontal', '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><line x1="3" y1="12" x2="21" y2="12"/><circle cx="12" cy="12" r="2"/></svg>'],
    ['rect', 'Retângulo / Zona S/R', '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="6" width="16" height="12" rx="1.5"/></svg>'],
    ['fibo', 'Retração de Fibonacci', '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><line x1="3" y1="5" x2="21" y2="5"/><line x1="3" y1="10" x2="21" y2="10" stroke-dasharray="3 2"/><line x1="3" y1="15" x2="21" y2="15" stroke-dasharray="3 2"/><line x1="3" y1="20" x2="21" y2="20"/></svg>'],
    ['projection', 'Projeção de Fibonacci (3 pontos)', '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 19L9 7l5 7 7-11M15 3h6v6"/></svg>'],
    ['measure', 'Medição %', '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 17l14-14 4 4-14 14H3z"/></svg>'],
    ['magnet', 'Ímã nos candles', '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 5v7a6 6 0 0 0 12 0V5"/><line x1="6" y1="9" x2="9" y2="9"/><line x1="15" y1="9" x2="18" y2="9"/></svg>']
  ];

  const TEMPLATES = {
    meu_operacional: { nome: 'Meu operacional', ma: [20, 50, 200], obv: true, vol: true, rsi: false },
    limpo: { nome: 'Gráfico limpo', ma: [], obv: false, vol: false, rsi: false },
    pisani: { nome: 'Pisani', ma: [20, 200], obv: true, vol: true, rsi: false },
    fibonaccing: { nome: 'Fibonaccing', ma: [20], obv: true, vol: true, rsi: true },
    minervini: { nome: 'Minervini', ma: [50, 200], obv: false, vol: true, rsi: false },
    lemos: { nome: 'Lemos', ma: [20], obv: false, vol: true, rsi: false },
    oneil: { nome: "O'Neil", ma: [50, 200], obv: false, vol: true, rsi: false },
    pring: { nome: 'Pring', ma: [50], obv: true, vol: false, rsi: true },
    bollinger: { nome: 'Bollinger', ma: [20], obv: false, vol: true, rsi: false },
    completa: { nome: 'Análise técnica completa', ma: [20, 50, 200], obv: true, vol: true, rsi: true },
    daytrade: { nome: 'Day trade', ma: [20], obv: true, vol: true, rsi: false },
    swing: { nome: 'Swing trade', ma: [20, 50], obv: true, vol: true, rsi: true },
    macro: { nome: 'Análise macroeconômica', ma: [50, 200], obv: false, vol: false, rsi: false }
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
    ['BRENT', 'Petróleo Brent', 'Comm'],
    ['BTCUSD', 'Bitcoin', 'Cripto']
  ];

  const isDeskInit = typeof innerWidth === 'number' && innerWidth >= 1024;
  const DEFAULT_PREF = {
    sideOpen: isDeskInit,
    topSideTab: isDeskInit ? 'monitor' : 'noticias', // monitor | noticias | aurea | alertas
    sideWidth: isDeskInit ? 360 : 290,
    newsFilter: 'todas',   // todas | empresa | setor | macro
    bottomState: isDeskInit ? 'partial' : 'collapsed',
    bottomTab: 'fundamentos',
    obv: true,
    vol: true,
    rsi: false,
    tool: 'cursor',
    template: 'meu_operacional'
  };

  let pref = (() => {
    try {
      const saved = JSON.parse(localStorage.getItem(K_PREF) || 'null');
      if (saved && typeof saved === 'object') return { ...DEFAULT_PREF, ...saved };
      return { ...DEFAULT_PREF };
    } catch { return { ...DEFAULT_PREF }; }
  })();
  const savePref = () => { try { localStorage.setItem(K_PREF, JSON.stringify(pref)); } catch {} };

  function classifyAsset(sym) {
    const t = String(sym || '').toUpperCase().trim();
    if (/^(IBOV|SPX|NDX|DJI|VIX|WIN|WINFUT|WIN[A-Z]\d{2})$/.test(t)) return 'indice';
    if (/^(DXY|WDO|WDOFUT|WDO[A-Z]\d{2})$/.test(t) || /^(USD|EUR|GBP|JPY|BRL|CAD|AUD|CHF|CNY|CNH|NZD|MXN|ZAR|SEK|NOK)(USD|EUR|GBP|JPY|BRL|CAD|AUD|CHF|CNY|CNH|NZD|MXN|ZAR|SEK|NOK)$/.test(t) || t.startsWith('BC:')) return 'moeda';
    if (/^(BTC|ETH|SOL|BNB|XRP|ADA|DOGE|AVAX|DOT|LINK|LTC|BCH|TRX|XLM|SUI|TON|HBAR|UNI|AAVE)(USD|USDT|USDC|BRL)?$/.test(t)) return 'cripto';
    if (/^(EWZ|SPY|QQQ|IVV|VOO|VTI|DIA|IWM|GLD|TLT|IEF|BND)$/.test(t)) return 'etf';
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
    return [['fundamentos', 'Fundamentos'], ['resultados', 'Resultados'], ['dividendos', 'Dividendos'], ['valuation', 'Valuation'], ['teses', 'Teses'], ['evidencias', 'Evidências']];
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
    if(!bars.every(b=>Number.isFinite(b[4])&&Number.isFinite(b[5])&&b[5]>=0))return new Array(bars.length).fill(null);
    const out = new Array(bars.length).fill(0);
    let acc = 0;
    for (let i = 1; i < bars.length; i++) {
      const vol = bars[i][5];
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
    out[period] = al === 0 ? (ag === 0 ? 50 : 100) : 100 - 100 / (1 + ag / al);
    for (let i = period + 1; i < bars.length; i++) {
      const d = bars[i][4] - bars[i - 1][4];
      ag = (ag * (period - 1) + (d > 0 ? d : 0)) / period;
      al = (al * (period - 1) + (d < 0 ? -d : 0)) / period;
      out[i] = al === 0 ? (ag === 0 ? 50 : 100) : 100 - 100 / (1 + ag / al);
    }
    return out;
  }

  function renderLineSubchart(title, series, opts) {
    const slice = series;
    const valid = slice.filter(v => v != null && Number.isFinite(v));
    if (valid.length < 3) return '';
    const W = opts.geometry.width, H = 68, padL = opts.geometry.left, padR = opts.geometry.right, cw = W - padL - padR;
    const mn = opts.fixedMin != null ? opts.fixedMin : Math.min(...valid);
    const mx = opts.fixedMax != null ? opts.fixedMax : Math.max(...valid);
    const sp = mx - mn || 1;
    const xAt = i => padL + i * (opts.geometry.step || cw / Math.max(1, slice.length - 1));
    const yAt = v => 10 + ((mx - v) / sp) * (H - 18);
    let path = '', pen=false;
    for (let i = 0; i < slice.length; i++) {
      const v = slice[i];
      if (v == null || !Number.isFinite(v)){pen=false;continue;}
      path += (pen ? 'L' : 'M') + xAt(i).toFixed(1) + ',' + yAt(v).toFixed(1);pen=true;
    }
    const last = slice.at(-1);
    const lbl = opts.fmt ? opts.fmt(last) : nf(last, 1);
    const ly = Number.isFinite(last)?Math.max(12, Math.min(H - 10, yAt(last))):24;
    const refs = (opts.refs || []).map(r => `<line x1="${padL}" x2="${W - padR}" y1="${yAt(r).toFixed(1)}" y2="${yAt(r).toFixed(1)}" stroke="#262C3A" stroke-dasharray="3 3"/>`).join('');
    return `<div class="gp-sub-card"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-label="${E(title)}">${refs}<path d="${path}" fill="none" stroke="${opts.color}" stroke-width="1.5"/><text x="8" y="13" fill="#CBD5E1" font-size="10.5" font-weight="600">${E(title)}  <tspan fill="${opts.color}">${E(lbl)}</tspan></text><rect x="${W - padR + 2}" y="${(ly - 8).toFixed(1)}" width="${padR - 6}" height="16" rx="3" fill="${opts.color}"/><text x="${W - padR + 6}" y="${(ly + 3.5).toFixed(1)}" fill="#0A0C10" font-size="9.5" font-weight="800">${E(lbl)}</text></svg></div>`;
  }

  function volumePresentation(bars,geometry){
    const kind=geometry?.volume?.kind||'raw',currency=geometry?.volume?.currency||'';
    const source=Array.isArray(geometry?.volumeValues)&&geometry.volumeValues.length===bars.length?geometry.volumeValues:bars.map(b=>b[5]);
    const vals=source.map(v=>Number.isFinite(v)&&v>=0?v:null);
    const financial=kind==='quote'||kind==='estimate';
    const title=kind==='estimate'?'Volume Financeiro estim.':kind==='quote'?'Volume Financeiro':'Volume';
    return {vals,title,aria:financial?'Volume financeiro':'Volume',currency,estimated:kind==='estimate'};
  }
  function renderVolSubchart(bars, geometry) {
    const slice = bars;
    if (slice.length < 3) return '';
    const view=volumePresentation(slice,geometry),vols=view.vals;
    const mx = Math.max(0,...vols.filter(Number.isFinite));
    if (mx <= 0) return '';
    const W = geometry.width, H = 64, padL = geometry.left, padR = geometry.right, cw = W - padL - padR;
    const bw = geometry.step || cw / Math.max(1,slice.length - 1);
    const rects = slice.map((b, i) => {
      if(vols[i]==null)return '';
      const h = (vols[i] / mx) * (H - 16);
      const up = b[4] >= b[1];
      return `<rect x="${(padL + i * bw - Math.min(14,bw * 0.68)/2).toFixed(1)}" y="${(H - 4 - h).toFixed(1)}" width="${Math.min(14,bw * 0.68).toFixed(1)}" height="${h.toFixed(1)}" fill="${up ? '#10B981' : '#EF4444'}" opacity="0.72"/>`;
    }).join('');
    const lastV = vols[vols.length - 1];
    const lbl = fmtVol(lastV);const full=lastV==null?'—':lastV.toLocaleString('pt-BR',{maximumFractionDigits:6});
    return `<div class="gp-sub-card"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-label="${view.aria}"><title>${E(view.title+(view.currency?' · '+view.currency:'')+' · '+full+(view.estimated?' (fechamento × quantidade)':''))}</title>${rects}<text x="8" y="13" fill="#CBD5E1" font-size="10.5" font-weight="600">${E(view.title+(view.currency?' · '+view.currency:''))}  <tspan fill="#10B981">${E(lbl)}</tspan></text><rect x="${W - padR + 2}" y="24" width="${padR - 6}" height="16" rx="3" fill="#10B981"/><text x="${W - padR + 6}" y="35.5" fill="#0A0C10" font-size="9.5" font-weight="800">${E(lbl)}</text></svg></div>`;
  }

  // v1135: o painel só lia manchetes já carregadas por outra tela; agora pede o feed público (Cloudflare) ao abrir,
  // no máximo 1 vez a cada 3 min, e redesenha quando chega. Sem polling.
  let newsAt=0,newsBusy=false;
  function ensureNews(){
    if(newsBusy||Date.now()-newsAt<18e4||typeof root.TRM?.trFn!=='function')return;
    newsAt=Date.now();newsBusy=true;
    Promise.resolve().then(()=>root.TRM.trFn('noticias',{},18e4)).catch(()=>{}).finally(()=>{newsBusy=false;if(g(()=>tab,'')==='term')schedule()});
  }
  function getContextualNews(sym) {
    const raw = g(() => root.TRM?.trGet?.('noticias', {})?.v?.itens, null) || g(() => root.NT?.v?.itens, null) || [];
    if (!Array.isArray(raw) || !raw.length) { ensureNews(); return []; }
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
    if (pref.newsFilter === 'empresa') {
      const d = raw.filter(it => (String(it.t || '') + ' ' + (it.tags || []).join(' ')).toLowerCase().includes(kws[0]));
      return d.slice(0, 6);
    }
    if (pref.newsFilter === 'setor') {
      const d = raw.filter(it => kws.some(k => (String(it.t || '') + ' ' + (it.tags || []).join(' ')).toLowerCase().includes(k)));
      return d.slice(0, 6);
    }
    if (pref.newsFilter === 'macro') {
      return raw.filter(it => /\b(copom|fed|selic|infla[cç][aã]o|juros|payroll|pib|cpi|pce|banco central|tesouro|treasury|macroeconomia)\b/i.test(String(it.t||'')+' '+(Array.isArray(it.tags)?it.tags.join(' '):''))).slice(0, 6);
    }
    const direta = raw.filter(it => kws.some(k => (String(it.t || '') + ' ' + (it.tags || []).join(' ')).toLowerCase().includes(k))).slice(0, 4);
    const seen = new Set(direta.map(x => x.t));
    return [...direta, ...raw.filter(it => !seen.has(it.t))].slice(0, 6);
  }

  function quoteOf(tk) {
    // v1652: TRM.melhorPx já devolve o preço único (DiarioPreco) para ações; sem TRM, o próprio DiarioPreco.
    const q=g(()=>root.TRM?.melhorPx?.(tk),null)||g(()=>{const u=root.DiarioPreco?.get?.(tk);return u&&u.px>0?u:null},null);
    if(q&&Number.isFinite(q.px)&&q.px>0)return {px:q.px,chg:Number.isFinite(q.d1)?q.d1:null,label:'Cotação disponível; consulte o status de mercado'};
    const b = getBars(tk);
    if (b.length >= 2) {
      const last = b[b.length - 1][4], prev = b[b.length - 2][4];
      return { px: last, chg: prev > 0 ? ((last / prev) - 1) * 100 : null,label:'Último candle diário disponível' };
    }
    const p = g(() => root.TRM?.TR?.profit?.[tk]?.px, null);
    return { px: p, chg: null,label:'Último dado disponível' };
  }

  function buildEvidencias(sym, bars) {
    if (!root.DiarioEvidenciasEngine?.analyzeTechnicalEvidence || bars.length < 30) return null;
    try {
      const norm = bars.map(b => ({ t: b[0] * 1000, o: b[1], h: b[2], l: b[3], c: b[4], v: b[5] || 0 }));
      return root.DiarioEvidenciasEngine.analyzeTechnicalEvidence({ ticker: sym, market: classifyAsset(sym) === 'cripto' ? 'CRYPTO' : /^[A-Z]{4}\d{1,2}$/.test(sym) ? 'BR' : 'US', tf: '1d', candles: norm });
    } catch { return null; }
  }

  const SIDE_TABS=[['noticias','Notícias'],['monitor','Monitor'],['aurea','Áurea'],['alertas','Alertas']];
  const sideTab=()=>SIDE_TABS.some(([k])=>k===pref.topSideTab)?pref.topSideTab:'noticias';
  const sideWidth=()=>[240,290,360,420].includes(Number(pref.sideWidth))?Number(pref.sideWidth):290;
  function safeNewsUrl(value){try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)?u.href:''}catch{return ''}}
  function renderSideHtml(sym,bars,onlyBody){
    const selected=onlyBody||sideTab();let body='';
    if(selected==='monitor'){
      body='<p class="gp-muted">Cotações disponíveis no app; sem garantia de tempo real.</p><table class="gp-mon-tbl"><thead><tr><th>Ativo</th><th class="num">Último</th><th class="num">Var. %</th></tr></thead><tbody>'+MONITOR_BASE.map(([tk,nm])=>{
        const q=quoteOf(tk),cl=q.chg==null?'':q.chg>=0?'up':'dn';
        return '<tr class="'+(tk===sym?'on':'')+'"><td><button type="button" class="gp-monitor-pick" data-gpp-pick="'+E(tk)+'" title="'+E(nm)+'">'+(g(()=>root.TraderAssetIdentity.avatar(tk,{small:true})?.outerHTML,'')||'')+E(tk)+'</button></td><td class="num" title="'+E(q.label)+'">'+nf(q.px,q.px>=1000?0:2)+'</td><td class="num '+cl+'">'+(q.chg==null?'—':(q.chg>=0?'+':'')+nf(q.chg,2)+'%')+'</td></tr>';
      }).join('')+'</tbody></table>';
    }else if(selected==='noticias'){
      const news=getContextualNews(sym);
      body='<div class="gp-nfilt">'+[['todas','Todas'],['empresa','Ativo'],['setor','Relacionadas'],['macro','Macro']].map(([k,l])=>'<button type="button" class="'+(pref.newsFilter===k?'on':'')+'" aria-pressed="'+(pref.newsFilter===k)+'" data-gpp-nfilt="'+k+'">'+l+'</button>').join('')+'</div><div class="gp-news-scroll">'+(news.length?news.map(it=>{
        const url=safeNewsUrl(it.l),date=it.d?new Date(it.d):null,hr=date&&Number.isFinite(date.getTime())?date.toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'';
        return '<article class="gp-news-it"><span class="gp-news-hr">'+E(hr)+'</span><div>'+(url?'<a href="'+E(url)+'" target="_blank" rel="noopener noreferrer">'+E(it.t)+'</a>':'<strong>'+E(it.t)+'</strong>')+'<small>'+E(it.f||it.fonte||'Mercado')+' · <button type="button" data-gpp-newsai="'+E(it.t)+'">Analisar</button></small></div></article>';
      }).join(''):'<p class="gp-muted">'+(newsBusy?'Carregando manchetes…':'Nenhuma manchete disponível neste filtro.')+'</p>')+'</div><button type="button" class="gp-btn" data-gpp-cmd="NEWS">Central de notícias</button>';
    }else if(selected==='aurea'){
      const last=bars.at(-1)?.[4],sma20=bars.length>=20?bars.slice(-20).reduce((s,b)=>s+b[4],0)/20:null,hi20=bars.length>=20?Math.max(...bars.slice(-20).map(b=>b[2])):null,lo20=bars.length>=20?Math.min(...bars.slice(-20).map(b=>b[3])):null;
      body='<p class="gp-muted">Contexto diário calculado · não é parecer da IA.</p><p class="gp-aurea-txt">'+(last?E(sym)+' · último fechamento '+nf(last)+(sma20?' · '+(last>=sma20?'acima':'abaixo')+' da MM20 ('+nf(sma20)+')':'')+'<br>Máxima / mínima dos últimos 20 candles: '+nf(hi20)+' / '+nf(lo20):'Histórico diário indisponível.')+'</p><button type="button" class="gp-gold-cta" data-gpp-ask="livermore" data-gpp-q="Análise técnica bilateral completa com Dow, OBV, Fibonacci, gatilhos, alvos e invalidação">Análise técnica completa</button><button type="button" class="gp-btn" data-gpp-cmd="WMAP">Mapa mundial</button>';
    }else{
      const list=(g(()=>root.S?.ax?.alpx,[])||[]).filter(a=>!a.fired).slice(-6).reverse();
      body='<div class="gp-al-box"><button type="button" class="gp-btn" data-gpp-cmd="ALRT">Abrir central de alertas</button>'+ (list.map(a=>'<div class="gp-al-row"><b>'+E(a.c||a.s)+'</b><span>'+E(a.op)+' '+nf(a.v)+'</span></div>').join('')||'<p class="gp-muted">Nenhum alerta ativo disponível.</p>')+'</div>';
    }
    if(onlyBody)return body;
    const desktop=doc.body.classList.contains('tpro-clean-chrome')&&!doc.body.classList.contains('tpro-mobile');
    const extras=desktop?['monitor','noticias','aurea'].filter(k=>k!==selected).map(k=>'<section class="gp-scard gp-side-extra"><h3 class="gp-scard-tit">'+E(k==='monitor'?'Monitor':k==='noticias'?'Notícias · '+sym:'Áurea · Contexto do ativo')+'</h3><div class="gp-scard-body">'+renderSideHtml(sym,bars,k)+'</div></section>').join(''):'';
    return '<aside class="gp-ctx-side gp-side-single" aria-label="Painel lateral contextual"><div class="gp-side-head"><b>'+E(sym)+'</b><label class="gp-side-size">Largura <select data-gpp-width aria-label="Largura do painel lateral">'+[240,290,360,420].map(n=>'<option value="'+n+'"'+(sideWidth()===n?' selected':'')+'>'+n+' px</option>').join('')+'</select></label><button type="button" class="gp-side-x" data-gpp-toggle="sideOpen" aria-label="Recolher lateral">×</button></div><div class="gp-ctx-tabs">'+SIDE_TABS.map(([k,l])=>'<button type="button" class="'+(selected===k?'on':'')+'" aria-pressed="'+(selected===k)+'" data-gpp-topside="'+k+'">'+l+'</button>').join('')+'</div><section class="gp-scard gp-side-content" data-gpp-side-view="'+selected+'"><div class="gp-scard-body gp-side-scroll">'+body+'</div></section>'+extras+'</aside>';
  }

  // Somente snapshot local já utilizado pela ficha. Sem fetch, polling ou novas fontes.
  const fundTabs=new Set(['fundamentos','resultados','dividendos','valuation','fii','etf']);
  let localFund={symbol:'',state:'idle',data:null,token:0};
  function requestLocalFund(sym){
    if(localFund.symbol===sym&&localFund.state!=='idle')return;
    const token=localFund.token+1;
    localFund={symbol:sym,state:'loading',data:null,token};
    const read=root.DiarioFicha?.fundamentosLocais;
    if(!read){localFund.state='unavailable';return}
    Promise.resolve().then(()=>read(sym)).then(data=>{
      if(localFund.token!==token)return;
      localFund={symbol:sym,state:data?'ready':'unavailable',data:data||null,token};
      if(g(()=>tab,'')==='term'&&getActiveState().a===sym)schedule();
    }).catch(()=>{if(localFund.token===token){localFund.state='unavailable';if(g(()=>tab,'')==='term'&&getActiveState().a===sym)schedule()}});
  }
  function fundBody(sym,classe,key){
    const row=localFund.symbol===sym?localFund.data:null;
    const pct=v=>nf(v,1)+'%',mult=v=>nf(v,2)+'x';
    const fields={
      fundamentos:[['roe','ROE',pct],['roic','ROIC',pct],['fcf_margin','Margem FCF',pct],['revenue_growth_yoy','Crescimento receita a/a',pct]],
      resultados:[['revenue_growth_yoy','Crescimento receita a/a',pct],['fcf_margin','Margem FCF',pct],['documento_balanco_publicado_em','Último balanço',v=>String(v).slice(0,10)]],
      dividendos:[['dividend_yield','Dividend yield',pct],['total_shareholder_yield','Total yield (inclui recompras)',pct]],
      valuation:[['pl','P/L',mult],['forward_pe','Forward P/E',mult],['pvp','P/VP',mult],['ev_ebitda','EV/EBITDA',mult]],
      fii:[['pvp','P/VP',mult],['dividend_yield','Dividend yield',pct]],
      etf:[['momentum_12_1','Momentum 12-1 meses',pct]]
    }[key]||[];
    const items=fields.filter(([k])=>row?.[k]!=null&&(k==='documento_balanco_publicado_em'||Number.isFinite(Number(row[k])))).map(([k,l,fmt])=>'<div><small>'+E(l)+'</small><b>'+E(fmt(row[k]))+'</b></div>').join('');
    const msg=localFund.state==='loading'?'Lendo snapshot local…':!row?'Snapshot local indisponível para este ativo.':!items?'O snapshot não contém métricas desta seção.':'Snapshot local do Research · não é cotação ao vivo.';
    return '<p class="gp-muted">'+E(msg)+'</p><div class="gp-bot-strip">'+items+'</div><div class="gp-bot-acts"><button type="button" class="gp-btn" data-gpp-fundreload="1">Recarregar snapshot local</button><button type="button" class="gp-gold-cta" data-fa-abrir="'+E(sym)+'">Dossiê completo</button></div>';
  }

  function renderBottomHtml(sym, bars) {
    const classe = classifyAsset(sym);
    const tabs = bottomTabsForClass(classe);
    if (!tabs.some(t => t[0] === pref.bottomTab)) pref.bottomTab = tabs[0][0];
    const collapsed = pref.bottomState === 'collapsed';
    let body = '';
    if (!collapsed) {
      if (fundTabs.has(pref.bottomTab)) {
        requestLocalFund(sym);body=fundBody(sym,classe,pref.bottomTab);
      } else if (pref.bottomTab === 'evidencias') {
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
        const prev = bars.length >= 2 ? bars[bars.length - 2][4] : null;
        const chg = last && prev ? ((last / prev) - 1) * 100 : null;
        const ret250 = bars.length > 250 ? ((bars[bars.length - 1][4] / bars[bars.length - 251][4]) - 1) * 100 : null;
        const rsi = computeRsi(bars).at(-1);
        const hi = bars.length ? Math.max(...bars.slice(-252).map(b => b[2])) : null;
        const dd = last && hi ? ((last / hi) - 1) * 100 : null;
        const vol = bars.length ? bars[bars.length - 1][5] : null;
        body = `<div class="gp-bot-strip">
          <div class="gp-bot-id"><b>${E(sym)}</b><small>${E(classe.replace('_', ' ').toUpperCase())}</small></div>
          <div><small>Último fechamento</small><b class="${chg == null ? '' : chg >= 0 ? 'up' : 'dn'}">${nf(last)} ${chg != null ? `<em>${chg >= 0 ? '+' : ''}${nf(chg, 2)}%</em>` : ''}</b></div>
          <div><small>Variação (250 pregões)</small><b class="${ret250 == null ? '' : ret250 >= 0 ? 'up' : 'dn'}">${ret250 != null ? (ret250 >= 0 ? '+' : '') + nf(ret250, 1) + '%' : '—'}</b></div>
          <div><small>Volume</small><b>${fmtVol(vol)}</b></div>
          <div><small>Distância da máxima (252 pregões)</small><b>${dd != null ? nf(dd, 1) + '%' : '—'}</b></div>
          <div><small>RSI diário(14)</small><b>${nf(rsi, 1)}</b></div>
          <div class="gp-bot-cta">
            ${classe.startsWith('acao') || classe === 'fii' ? `<button type="button" class="gp-gold-cta" data-fa-abrir="${E(sym)}">Dossiê Completo ›</button>` : `<button type="button" class="gp-gold-cta" data-gpp-cmd="${E(sym)} HP">Histórico (HP) ›</button>`}
          </div>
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
  let observedPlot=null,plotObserver=null,plotSize='';
  function observePlot(plot){
    if(observedPlot===plot)return;
    plotObserver?.disconnect();observedPlot=plot;plotSize='';
    if(!plot||typeof root.ResizeObserver!=='function')return;
    plotObserver=new root.ResizeObserver(()=>{
      if(!plot.isConnected||g(()=>tab,'')!=='term')return;
      const size=plot.clientWidth+'x'+plot.clientHeight;
      if(size===plotSize||!plot.clientWidth||!plot.clientHeight)return;
      plotSize=size;requestAnimationFrame(()=>{if(plot.isConnected&&observedPlot===plot&&g(()=>tab,'')==='term')root.DIARIO_GP421?.paint?.()});
    });
    plotObserver.observe(plot);
  }

  // Move os controles originais para gavetas no mobile; não clona botões nem gráficos.
  let mobileSheet='';
  function mobileControls(gp,bar,stage){
    const mobile=doc.body.classList.contains('tpro-mobile');
    let wrap=gp.querySelector('.gp-mobile-controls');
    const selectors=['.gp-bar1','.gp-bar2','.gp-bar3','.gp-navigation','.gp-pro-bar'];
    if(!mobile){
      if(wrap){for(const [sel,anchor] of [['.gp-foot','.gp-mobile-foot-anchor'],['.gp533-status','.gp-mobile-status-anchor']]){const n=wrap.querySelector(sel),marker=gp.querySelector(anchor);if(n&&marker)marker.replaceWith(n);else if(n)gp.append(n)}
      const asset=wrap.querySelector('.gp-a'),freq=wrap.querySelector('.gp-freq'),periods=wrap.querySelector('.gp-per');if(asset)wrap.querySelector('.gp-mobile-asset-anchor')?.replaceWith(asset);if(freq)wrap.querySelector('.gp-mobile-freq-anchor')?.replaceWith(freq);if(periods)wrap.querySelector('.gp-mobile-per-anchor')?.replaceWith(periods);for(const sel of selectors){const n=wrap.querySelector(sel);if(n)wrap.before(n)}const tools=wrap.querySelector('.gp-pro-tools');if(tools)stage.prepend(tools);wrap.remove()}
      gp.querySelector('.gp-mobile-dock')?.remove();mobileSheet='';delete gp.dataset.gpSheet;
      if(doc.body.classList.contains('tpro-clean-chrome')&&!gp.querySelector('.gp-desktop-more')){
        const more=doc.createElement('details');more.className='gp-desktop-more';
        const summary=doc.createElement('summary');summary.textContent='Comparar · Ajustes';more.append(summary);
        const compare=gp.querySelector('.gp-bar3'),nav=gp.querySelector('.gp-navigation');
        if(compare)more.append(compare);if(nav)more.append(nav);bar.after(more);
      }
      return;
    }
    if(!wrap){
      const more=gp.querySelector('.gp-desktop-more');if(more){for(const sel of ['.gp-bar3','.gp-navigation']){const n=more.querySelector(sel);if(n)more.before(n)}more.remove()}
      wrap=doc.createElement('div');wrap.className='gp-mobile-controls';
      const compact=doc.createElement('div');compact.className='gp-mobile-primary';
      const asset=gp.querySelector('.gp-bar1 .gp-a');const freq=gp.querySelector('.gp-bar2 .gp-freq');
      // Guardar os pais para restaurar o desktop ao redimensionar.
      if(asset){const marker=doc.createElement('span');marker.className='gp-mobile-asset-anchor';asset.before(marker);compact.append(asset)}
      if(freq){const marker=doc.createElement('span');marker.className='gp-mobile-freq-anchor';freq.before(marker);compact.append(freq)}
      const quote=doc.createElement('div');quote.className='gp-mobile-quote';quote.setAttribute('aria-label','Cotação do ativo');compact.append(quote);
      const full=doc.createElement('button');full.type='button';full.dataset.gp='full';full.className='gp-mobile-full';full.setAttribute('aria-label','Tela cheia');full.title='Tela cheia';full.innerHTML='<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/></svg>';wrap.append(compact);
      const grid=doc.createElement('div');grid.className='gp-mobile-actions';
      const periods=gp.querySelector('.gp-bar2 .gp-per');
      if(periods){const marker=doc.createElement('span');marker.className='gp-mobile-per-anchor';periods.before(marker);grid.append(periods)}
      // Frequência continua acessível dentro da gaveta de períodos.
      if(freq)gp.querySelector('.gp-bar2')?.append(freq);
      const glyphs={period:'<rect x="4" y="6" width="16" height="14" rx="2"/><path d="M8 3v6m8-6v6M4 11h16"/>',chart:'<path d="M3 19h18M6 15V9m6 6V4m6 10V7"/><path d="M4 11h4v3H4zm6-4h4v5h-4zm6 2h4v3h-4z"/>',ind:'<path d="M3 17l5-6 5 3 8-9M3 21h18"/>',draw:'<path d="m4 20 3-7L17 3l4 4-10 10-7 3Zm3-7 4 4m3-11 4 4"/>'};
      const section=(label,key,nodes)=>{const d=doc.createElement('details');d.className='gp-mobile-drawer';d.dataset.gpMobileDrawer=key;const s=doc.createElement('summary');s.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+glyphs[key]+'</svg>';const caption=doc.createElement('span');caption.textContent=label;s.append(caption);d.append(s);const panel=doc.createElement('div');panel.className='gp-mobile-popover';panel.setAttribute('aria-label',label);for(const n of nodes)if(n)panel.append(n);d.append(panel);grid.append(d);return d};
      section('Período','period',[gp.querySelector('.gp-bar2')]);
      section('Gráfico','chart',[gp.querySelector('.gp-bar1'),gp.querySelector('.gp-bar3'),gp.querySelector('.gp-navigation')]);
      section('Indicadores','ind',[bar]);
      section('Desenhos','draw',[stage.querySelector('.gp-pro-tools')]);
      grid.append(full);wrap.append(grid);gp.querySelector('.gp-head')?.after(wrap);
      grid.addEventListener('toggle',e=>{const d=e.target;if(d.tagName==='DETAILS'&&d.open)for(const other of grid.querySelectorAll('details[open]'))if(other!==d)other.open=false},true);
      grid.addEventListener('keydown',e=>{if(e.key!=='Escape')return;const active=grid.querySelector('details[open]');if(active){active.open=false;active.querySelector('summary')?.focus({preventScroll:true});e.stopPropagation()}});
    }
    const chartDrawer=wrap.querySelector('[data-gp-mobile-drawer="chart"]');
    if(chartDrawer){
      for(const [sel,cls] of [['.gp-foot','gp-mobile-foot-anchor'],['.gp533-status','gp-mobile-status-anchor']]){
        const n=gp.querySelector(sel);
        if(n&&!chartDrawer.contains(n)){const marker=doc.createElement('span');marker.className=cls;marker.hidden=true;n.before(marker);chartDrawer.querySelector('.gp-mobile-popover').append(n)}
      }
      if(!chartDrawer.querySelector('[data-gpp-single]')){
        const one=doc.createElement('button');one.type='button';one.dataset.gppSingle='1';one.className='gp-btn gp-mobile-single';one.textContent='Somente ativo';chartDrawer.querySelector('.gp-mobile-popover').prepend(one);
      }
      const one=chartDrawer.querySelector('[data-gpp-single]');if(one)one.setAttribute('aria-pressed',String(!getActiveState().b));
    }
    const quote=wrap.querySelector('.gp-mobile-quote');
    const head=gp.querySelector('.gp-head'),px=head?.querySelector('.gp-px'),chg=head?.querySelector('.gp-ch');
    const quoteHtml='<b>'+E(px?.textContent||'—')+'</b><small class="'+(chg?.classList.contains('up')?'up':chg?.classList.contains('dn')?'dn':'')+'">'+E(chg?.textContent||'')+'</small>';
    if(quote&&quote.dataset.html!==quoteHtml){quote.dataset.html=quoteHtml;quote.innerHTML=quoteHtml}
    const main=stage.querySelector('.gp-pro-main');
    if(main&&!main.querySelector('.gp-mobile-dock')){
      const dock=doc.createElement('div');dock.className='gp-mobile-dock';
      dock.innerHTML='<button type="button" data-gpp-sheet="menu" aria-label="Menu do Terminal"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>Menu</button><button type="button" data-gpp-sheet="news">Notícias</button><button type="button" data-gpp-sheet="context">Fundamentos</button>';
      main.querySelector('.gp-pro-bothost')?.before(dock);
    }
    gp.dataset.gpSheet=mobileSheet;
    gp.querySelectorAll('[data-gpp-sheet]').forEach(b=>{const active=b.dataset.gppSheet===mobileSheet;if(b.getAttribute('aria-expanded')!==String(active))b.setAttribute('aria-expanded',String(active))});
  }
  let activePanel = null;
  const resizeGraph=()=>requestAnimationFrame(()=>root.DIARIO_GP421?.paint?.());
  function closePanel() {
    activePanel = null;
    root.TRM?.setProPanel?.('');
    const gp = doc.getElementById('v421-gp');
    gp?.removeAttribute('data-gp-panel');
    gp?.querySelector('.gp-pro-command')?.remove();
  }

  function openPanel(command, entries) {
    const api = root.TRM;
    if (!api?.setProPanel) return false;
    if (g(() => tab, '') !== 'term') return false;
    if (root.DIARIO_V428?.page !== 'GP' || doc.body.classList.contains('tf413-advanced')) {
      if (!root.TerminalCommandPolicy?.openGraph?.('GP')) return false;
    }
    activePanel = { command, entries, remount:true };
    sync();
    return true;
  }

  function syncPanel(gp, main) {
    if (!activePanel) return;
    if (main.querySelector('.gp-pro-command')?.dataset.command === activePanel.command && !activePanel.remount) return;
    main.querySelector('.gp-pro-command')?.remove();
    activePanel.remount = false;
    gp.dataset.gpPanel = '1';
    const pane = doc.createElement('section');
    pane.className = 'gp-pro-command';
    pane.dataset.command = activePanel.command;
    const parsed = root.TRM.parse(activePanel.command);
    const names = {WMAP:'Mapa Mundial',MON:'Monitor de Ativos',GLOBAL:'Radar Global',GC:'Economia e Juros',PESQ:'Research',FX:'Moedas e Dólar',ADR:'ADRs Brasileiras'};
    const title = names[parsed.f] || String(root.TRM.FN[parsed.f] || root.TRM.FN_TK[parsed.f] || parsed.f).split(':')[0];
    const options = activePanel.entries?.length > 1 ? '<select data-gpp-panel-entry aria-label="Painel do workspace">'+activePanel.entries.map(cmd=>'<option'+(cmd===activePanel.command?' selected':'')+'>'+E(cmd)+'</option>').join('')+'</select>' : '';
    pane.innerHTML = '<header class="gp-command-head"><h2>'+E(title)+'</h2><div>'+options+
      '<button class="gp-btn" type="button" data-gpp-panel-action="menu">Menu</button>'+
      '<button class="gp-btn" type="button" data-gpp-panel-action="graph">Voltar ao gráfico</button>'+
      '<button class="gp-btn" type="button" data-tr="att" data-i="-1">Atualizar</button>'+
      '<button class="gp-btn" type="button" data-tr="csv" data-i="-1">CSV</button>'+
      '</div></header><div class="trpb gp-command-content" id="trb-1"></div>';
    main.prepend(pane);
    root.TRM.setProPanel(activePanel.command);
  }

  function sync() {
    queued = false;
    if (g(() => tab, '') !== 'term') {if(activePanel)closePanel();observePlot(null);return;}
    const gp = doc.getElementById('v421-gp');
    if (!gp) {observePlot(null);return;}
    const st = getActiveState();
    const sym = st.a;
    const bars = getBars(sym);

    // 1. Barra compacta de indicadores/templates integrada ao #v421-gp
    let bar = gp.querySelector('.gp-pro-bar');
    if (!bar) {
      bar = doc.createElement('div');
      bar.className = 'gp-pro-bar';
      const nav = gp.querySelector('.gp-navigation');
      if (nav) nav.after(bar); else gp.prepend(bar);
    }
    const guides=root.DIARIO_GP421?.guides?.()||{vertical:false,horizontal:false,gridVertical:true,gridHorizontal:true};
    const barHtml =
      `<select class="gp-pro-tpl" data-gpp-tpl="1" aria-label="Template operacional">${Object.entries(TEMPLATES).map(([k, v]) => `<option value="${k}"${pref.template === k ? ' selected' : ''}>${E(v.nome)}</option>`).join('')}</select>` +
      `<button type="button" class="gp-btn${pref.obv ? ' on' : ''}" data-gpp-toggle="obv">OBV</button>` +
      `<button type="button" class="gp-btn${pref.vol ? ' on' : ''}" data-gpp-toggle="vol">Volume</button>` +
      `<button type="button" class="gp-btn${pref.rsi ? ' on' : ''}" data-gpp-toggle="rsi">RSI</button>` +
      `<button type="button" class="gp-btn${pref.sideOpen ? ' on' : ''}" data-gpp-toggle="sideOpen">Lateral</button>` +
      `<button type="button" class="gp-btn${pref.bottomState !== 'collapsed' ? ' on' : ''}" data-gpp-bottoggle="1">Fundamentos</button>` +
      '<details class="gp-guide-settings"><summary>Cursor e grade</summary><div class="gp-guide-options">'+[['vertical','Guia vertical'],['horizontal','Guia horizontal'],['gridVertical','Grade vertical'],['gridHorizontal','Grade horizontal']].map(([key,label])=>'<button type="button" data-gpp-guide="'+key+'" aria-pressed="'+Boolean(guides[key])+'" class="gp-btn'+(guides[key]?' on':'')+'">'+label+' · '+(guides[key]?'Ligada':'Desligada')+'</button>').join('')+'</div></details>'+ 
      `<button type="button" class="gp-btn" data-gpp-cmd="WMAP">Mapa Mundial</button>`;

    if (bar.dataset.html !== barHtml) { const open=bar.querySelector('.gp-guide-settings')?.open;bar.dataset.html = barHtml; bar.innerHTML = barHtml;if(open)bar.querySelector('.gp-guide-settings').open=true; }

    // 2. Estrutura única: Barra de Ferramentas SVG (esq) + Gráfico+Subpainéis+Rodapé (centro) + Lateral 3-cards (dir)
    const plot = gp.querySelector('.gp-plot');
    if (!plot) return;
    let stage = gp.querySelector('.gp-pro-stage');
    if (!stage) {
      lastSig = '';
      stage = doc.createElement('div');
      stage.className = 'gp-pro-stage';
      const tools = doc.createElement('aside');
      tools.className = 'gp-pro-tools';
      tools.setAttribute('aria-label', 'Ferramentas gráficas');
      const main = doc.createElement('div');
      main.className = 'gp-pro-main';
      const subs = doc.createElement('div');
      subs.className = 'gp-pro-subs';
      const botHost = doc.createElement('div');
      botHost.className = 'gp-pro-bothost';
      const sideHost = doc.createElement('div');
      sideHost.className = 'gp-pro-sidehost';
      plot.before(stage);
      main.append(plot, subs, botHost);
      stage.append(tools, main, sideHost);
    }

    mobileControls(gp,bar,stage);
    syncPanel(gp,stage.querySelector('.gp-pro-main'));
    observePlot(plot);
    const tools = gp.querySelector('.gp-pro-tools');
    if (tools) {
      const drawing=root.DIARIO_GP421?.drawing?.state?.();
      const selected=drawing?.items?.find(d=>d.index===drawing.selected);
      const names={hline:'Horizontal',trend:'Linha de tendência',rect:'Retângulo',fibo:'Retração',projection:'Projeção',measure:'Medida'};
      const trash='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 10v7m4-7v7"/></svg>';
      const toolHtml = TOOLS_SVG.map(([id, tit, svg]) => {
        const disabled=!drawing||(!drawing.allowed&&!['cursor','cross','magnet'].includes(id));
        const active=id==='magnet'?drawing?.magnet:drawing?.tool===id;
        return `<button type="button" class="${active?'on':''}" data-gpp-tool="${id}" aria-pressed="${Boolean(active)}" title="${tit}${disabled?' — indisponível neste gráfico':''}"${disabled?' disabled aria-disabled="true"':''}>${svg}</button>`;
      }).join('')+`<button type="button" data-gpp-drawaction="undo" title="Desfazer último desenho"${drawing?.undo?'':' disabled'}>↶</button><button type="button" data-gpp-drawaction="redo" title="Refazer desenho"${drawing?.redo?'':' disabled'}>↷</button><button type="button" data-gpp-drawaction="delete" aria-label="Excluir selecionado" title="Excluir selecionado"${selected&&!selected.locked?'':' disabled'}>${trash}</button><button type="button" data-gpp-drawaction="clear" title="Limpar desenhos"${drawing?.count?'':' disabled'}>Limpar</button><div class="gp-draw-list">${(drawing?.items||[]).map(d=>'<button type="button" data-gpp-choose="'+d.index+'" aria-pressed="'+(d.index===drawing.selected)+'">'+E(names[d.type]||d.type)+' '+(d.index+1)+(d.hidden?' · Oculto':'')+(d.locked?' · Bloqueado':'')+'</button>').join('')}</div>`;
      const info=gp.querySelector('.gp-drawing-status')||doc.createElement('div');
      info.className='gp-drawing-status';info.setAttribute('role','status');
      const fibSteps={fibo:['A — início do impulso','B — fim do impulso'],projection:['A — início do impulso','B — fim do impulso','C — fim da correção']};
      const msg=drawing?.message||(drawing?.needed?(fibSteps[drawing.tool]?.[drawing.pending]||('Desenho: ponto '+(drawing.pending+1)+' de '+drawing.needed)):selected?names[selected.type]||'Desenho selecionado':'');
      const levelPanel=selected?.levels&&!selected.locked?'<details class="gp-fib-config"><summary>Níveis</summary><label>Percentuais (separados por ponto e vírgula)<input data-gpp-fib-levels type="text" value="'+E(selected.levels.map(v=>Math.round(v*100000)/1000).join('; '))+'"></label><button type="button" data-gpp-drawaction="fib-config">Aplicar níveis</button></details>':'';
      const statusText=E(msg)+(drawing?.needed?'<button type="button" data-gpp-drawaction="cancel" aria-label="Cancelar desenho">Cancelar</button>':selected?'<span class="gp-draw-selection-actions"><button type="button" data-gpp-drawaction="hide">'+(selected.hidden?'Mostrar':'Ocultar')+'</button><button type="button" data-gpp-drawaction="lock">'+(selected.locked?'Desbloquear':'Bloquear')+'</button><button type="button" data-gpp-drawaction="delete" aria-label="Excluir desenho"'+(selected.locked?' disabled':'')+'>'+trash+'</button><button type="button" data-gpp-drawaction="cancel" aria-label="Fechar seleção">×</button></span>':'');
      if(info.dataset.html!==statusText+levelPanel){info.dataset.html=statusText+levelPanel;info.innerHTML=statusText+levelPanel}
      info.hidden=!msg;
      // A instrução fica visível mesmo depois de fechar a gaveta de desenhos.
      const anchor=gp.querySelector('.gp-mobile-controls')||bar;
      if(anchor.nextElementSibling!==info)anchor.after(info);
      if (tools.dataset.html !== toolHtml) { tools.dataset.html = toolHtml; tools.innerHTML = toolHtml; }
    }

    // 3. Subpainéis sincronizados OBV (dourado) + Volume Financeiro (barras) + RSI
    const subs = stage.querySelector('.gp-pro-subs');
    let subHtml = '';
    const geometry = root.DIARIO_GP421?.indicatorData?.();
    if (geometry && geometry.symbol === sym && geometry.visible.length >= 3) {
      const {visible,history,start}=geometry;
      const end=start+visible.length;
      const hasVolume=!geometry.isEconomic && visible.some(b=>Number.isFinite(b[5])&&b[5]>0);
      const validVolume=hasVolume && history.every(b=>Number.isFinite(b[5])&&b[5]>=0);
      if(pref.obv && validVolume)subHtml+=renderLineSubchart(geometry.volume?.kind==='quote'?'OBV financeiro':'OBV',computeObv(history).slice(start,end),{geometry,color:'#D4A017',fmt:fmtVol});
      if(pref.vol && hasVolume)subHtml+=renderVolSubchart(visible,geometry);
      if(pref.rsi && history.length>=15)subHtml+=renderLineSubchart('RSI(14)',computeRsi(history).slice(start,end),{geometry,color:'#60A5FA',fixedMin:0,fixedMax:100,refs:[70,30]});
      if((pref.obv||pref.vol)&&!hasVolume)subHtml+='<p class="gp-muted">Volume indisponível para este ativo/período.</p>';
      else if(pref.obv&&!validVolume)subHtml+='<p class="gp-muted">OBV indisponível: histórico de volume incompleto.</p>';
    } else if ((pref.obv||pref.vol||pref.rsi) && !st.table) {
      subHtml='<p class="gp-muted">Aguardando histórico do gráfico para os indicadores.</p>';
    }
    if (subs.dataset.html !== subHtml) { subs.dataset.html = subHtml; subs.innerHTML = subHtml; }

    // 4. Painel Lateral 3-cards e Painel Inferior horizontal
    const sideHost = stage.querySelector('.gp-pro-sidehost');
    const botHost = stage.querySelector('.gp-pro-bothost');
    const mobile=doc.body.classList.contains('tpro-mobile');
    const showSide=mobile?mobileSheet==='news':Boolean(pref.sideOpen);
    if(stage.classList.contains('has-side')!==showSide)stage.classList.toggle('has-side',showSide);
    stage.style.setProperty('--gp-side-width',sideWidth()+'px');
    const sideHtml=showSide?renderSideHtml(sym,bars):'';
    if(sideHost.dataset.html!==sideHtml){
      const old=sideHost.querySelector('.gp-side-scroll'),prev=old&&sideHost.querySelector('[data-gpp-side-view]')?.dataset.gppSideView===sideTab()?old.scrollTop:0;
      const active=doc.activeElement,focus=active&&sideHost.contains(active)?Array.from(active.attributes).find(a=>a.name.startsWith('data-gpp-')):null;
      sideHost.dataset.html=sideHtml;sideHost.innerHTML=sideHtml;
      const next=sideHost.querySelector('.gp-side-scroll');if(next)next.scrollTop=prev;
      if(focus){const match=Array.from(sideHost.querySelectorAll('button,select')).find(n=>n.getAttribute(focus.name)===focus.value);match?.focus({preventScroll:true})}
    }
    if(botHost){
      const lastBar=bars.at(-1)||[],sig=[sym,bars.length,lastBar.join(','),pref.bottomState,pref.bottomTab,localFund.symbol,localFund.state,localFund.token].join('|');
      if(sig!==lastSig||!botHost.firstChild){lastSig=sig;const prev=botHost.querySelector('.gp-ctx-bbody')?.scrollTop||0;botHost.innerHTML=renderBottomHtml(sym,bars);const next=botHost.querySelector('.gp-ctx-bbody');if(next)next.scrollTop=prev;}
    }

  }

  const schedule = () => { if (g(() => tab, '') !== 'term' && !observedPlot) return; if (!queued) { queued = true; requestAnimationFrame(sync); } };

  doc.addEventListener('diario:gp-cursor',e=>{
    const x=e.detail?.x;for(const svg of doc.querySelectorAll('#v421-gp .gp-pro-subs svg')){
      let line=svg.querySelector('.gp-sub-cross');if(!Number.isFinite(x)){line?.remove();continue;}
      if(!line){line=doc.createElementNS('http://www.w3.org/2000/svg','line');line.setAttribute('class','gp-sub-cross');line.setAttribute('y1','0');line.setAttribute('y2',svg.getAttribute('viewBox').split(' ')[3]);svg.append(line)}
      line.setAttribute('x1',String(x));line.setAttribute('x2',String(x));
    }
  });
  doc.addEventListener('pointerdown',e=>{
    for(const active of doc.querySelectorAll('#v421-gp .gp-mobile-actions details[open],#v421-gp .gp-guide-settings[open]'))if(!active.contains(e.target))active.open=false;
  },true);
  doc.addEventListener('click', e => {
    if(activePanel&&e.target?.closest?.('[data-tf415-nav="GP"]')){closePanel();resizeGraph();}
    const action=e.target?.closest?.('[data-gpp-panel-action]')?.dataset.gppPanelAction;
    if(action==='menu'){root.DiarioTerminalInicio?.open?.();return;}
    if(action==='graph'){closePanel();resizeGraph();return;}
    const t = e.target?.closest?.('[data-gpp-guide],[data-gpp-single],[data-gpp-sheet],[data-gpp-toggle],[data-gpp-bottoggle],[data-gpp-topside],[data-gpp-nfilt],[data-gpp-bottab],[data-gpp-botstate],[data-gpp-pick],[data-gpp-cmd],[data-gpp-ask],[data-gpp-newsai],[data-gpp-alert],[data-gpp-choose],[data-gpp-tool],[data-gpp-drawaction],[data-gpp-fundreload]');
    if (!t) return;
    e.preventDefault();
    if(t.dataset.gppGuide){const key=t.dataset.gppGuide,api=root.DIARIO_GP421;if(api?.guides&&Object.hasOwn(api.guides(),key)){api.setGuides({[key]:!api.guides()[key]});sync();}return;}
    if(t.dataset.gppSingle){root.DIARIO_V421?.set?.({b:'',mode:'single'});const d=t.closest('details');if(d)d.open=false;lastSig='';schedule();return;}
    if(t.dataset.gppSheet){const key=t.dataset.gppSheet;if(key==='menu'){root.DiarioTerminalInicio?.open?.();return}mobileSheet=mobileSheet===key?'':key;if(mobileSheet==='news')pref.topSideTab='noticias';if(mobileSheet==='context'&&pref.bottomState==='collapsed')pref.bottomState='partial';lastSig='';sync();return;}
    if(t.dataset.gppFundreload){localFund={symbol:'',state:'idle',data:null,token:localFund.token+1};lastSig='';sync();return;}
    if (t.dataset.gppTool) { root.DIARIO_GP421?.drawing?.select?.(t.dataset.gppTool); const drawer=t.closest('details');if(drawer)drawer.open=false;sync(); return; }
    if(t.dataset.gppChoose!=null){root.DIARIO_GP421?.drawing?.choose?.(Number(t.dataset.gppChoose));const drawer=t.closest('details');if(drawer)drawer.open=false;sync();return;}
    if (t.dataset.gppDrawaction) { const action=t.dataset.gppDrawaction;if(action==='fib-config'){const input=doc.querySelector('#v421-gp [data-gpp-fib-levels]');const values=input?.value.split(';').map(v=>v.trim().replace(',','.')).map(v=>v===''?NaN:Number(v)/100)||[];if(values.length&&values.every(v=>Number.isFinite(v)&&v>=0&&v<=5)&&root.DIARIO_GP421?.drawing?.configure?.(values)){sync()}else if(input){input.setCustomValidity('Informe percentuais entre 0 e 500, separados por ponto e vírgula.');input.reportValidity();input.setCustomValidity('')}return;}if(action==='clear'&&!root.confirm('Apagar todos os desenhos deste ativo e período?'))return;root.DIARIO_GP421?.drawing?.action?.(action); sync(); return; }
    if(t.dataset.gppToggle==='sideOpen'&&doc.body.classList.contains('tpro-mobile')){mobileSheet=mobileSheet==='news'?'':'news';sync();return;}
    if(t.dataset.gppBottoggle&&doc.body.classList.contains('tpro-mobile')){mobileSheet=mobileSheet==='context'?'':'context';if(mobileSheet&&pref.bottomState==='collapsed')pref.bottomState='partial';lastSig='';sync();return;}
    if (t.dataset.gppToggle) { pref[t.dataset.gppToggle] = !pref[t.dataset.gppToggle]; savePref(); lastSig = ''; sync(); if (t.dataset.gppToggle === 'sideOpen') requestAnimationFrame(() => root.DIARIO_GP421?.paint?.()); return; }
    if (t.dataset.gppBottoggle) { pref.bottomState = pref.bottomState === 'collapsed' ? 'partial' : 'collapsed'; savePref(); lastSig = ''; sync(); return; }
    if (t.dataset.gppTopside && SIDE_TABS.some(([k])=>k===t.dataset.gppTopside)) { pref.topSideTab = t.dataset.gppTopside; savePref(); lastSig = ''; sync(); return; }
    if (t.dataset.gppNfilt) { pref.newsFilter = t.dataset.gppNfilt; savePref(); lastSig = ''; sync(); return; }
    if (t.dataset.gppBottab) { pref.bottomTab = t.dataset.gppBottab; if (pref.bottomState === 'collapsed') pref.bottomState = 'partial'; savePref(); lastSig = ''; sync(); return; }
    if(t.dataset.gppBotstate==='collapsed'&&doc.body.classList.contains('tpro-mobile'))mobileSheet='';
    if (t.dataset.gppBotstate) { pref.bottomState = t.dataset.gppBotstate; savePref(); lastSig = ''; sync(); return; }
    if (t.dataset.gppPick) { root.DIARIO_V421?.set?.({ a: t.dataset.gppPick }); lastSig = ''; schedule(); return; }
    if (t.dataset.gppCmd) {
      root.TerminalCommandPolicy?.open?.(t.dataset.gppCmd);
      return;
    }
    if (t.dataset.gppAlert) {
      const sym = t.dataset.gppAlert, bars = getBars(sym), last = bars.length ? bars[bars.length - 1][4] : null;
      if (last && root.TRM?.tec?.criaAlerta) root.TRM.tec.criaAlerta(sym, last, 'terminal');
      else if (typeof toast === 'function') toast('Sem cotação carregada para criar alerta em ' + sym + '.');
      lastSig = ''; sync(); return;
    }
    if (t.dataset.gppAsk && typeof root.DiarioConselhoIA === 'function') {
      const st = getActiveState();
      if (t.dataset.gppAsk === 'livermore') {
        const series = root.DIARIO_GP421?.indicatorData?.();
        const tf = series?.interval === '1d' ? ({S:'1w',M:'1mo'}[series.frequency] || '1d') : series?.interval;
        const charts = { ticker: st.a, tf, candles: series?.symbol === st.a && !series.isEconomic ? series.history : [], style: 'candles' };
        const analysis = root.DiarioLivermoreGraficos?.analise?.(charts);
        if (!analysis?.ok) {
          if (typeof toast === 'function') toast('Carregue pelo menos 20 barras do ativo no período selecionado para analisar.');
          return;
        }
        const summary = analysis.sintese;
        root.DiarioConselhoIA('livermore', 'Áurea · ' + st.a + ' · ' + tf,
          (t.dataset.gppQ || 'Análise técnica completa') + ' para ' + st.a + ' em ' + tf +
          '. Use somente os níveis e cenários do recorte exibido no Gráfico Pro. Explique os dois lados sem recalcular as marcações.\n' +
          summary.fechamento + '\n' + analysis.orquestrador.texto + '\n' + JSON.stringify(summary.cenarios),
          {...charts, central: analysis});
        return;
      }
      const bars = getBars(st.a), ev = buildEvidencias(st.a, bars);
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
    if(e.target.matches?.('[data-gpp-panel-entry]')){root.TerminalCommandPolicy?.open?.(e.target.value,activePanel?.entries);return;}
    const width=e.target?.closest?.('[data-gpp-width]');if(width){const n=Number(width.value);if([240,290,360,420].includes(n)){pref.sideWidth=n;savePref();sync();requestAnimationFrame(()=>root.DIARIO_GP421?.paint?.())}return;}
    const sel = e.target?.closest?.('[data-gpp-tpl]');
    if (!sel) return;
    const tpl = TEMPLATES[sel.value];
    if (!tpl) return;
    pref.template = sel.value;
    pref.obv = Boolean(tpl.obv);
    pref.vol = Boolean(tpl.vol);
    pref.rsi = Boolean(tpl.rsi);
    savePref();
    root.DIARIO_V421?.set?.({ ma: [...tpl.ma] });
    lastSig = '';
    schedule();
  });

  if (typeof MutationObserver !== 'undefined' && doc.body) {
    new MutationObserver(records => {
      if (g(() => tab, '') !== 'term' && !observedPlot) return;
      if (records.some(r => r.target?.id === 'v421-gp' || r.target?.closest?.('#v421-gp .gp-head,#v421-gp .gp-plot') || Array.from(r.addedNodes||[]).some(n=>n.nodeType===1&&n.matches?.('.gp533-status')&&n.closest('#v421-gp')))) schedule();
    }).observe(doc.body, { childList: true, subtree: true });
  }
  root.TraderUI?.onRender?.('terminal-gp-paineis-v1094', schedule);
  root.matchMedia?.('(max-width: 860px)').addEventListener?.('change',schedule);
  root.DiarioColorLink?.registrar?.('gp-paineis', { nome: 'Gráfico Terminal', aplicar(tk) { if (g(() => tab, '') === 'term' && tk) { root.DIARIO_V421?.set?.({ a: tk }); lastSig = ''; schedule(); } } });

  const api = Object.freeze({ VERSION: 'v1094', sync, openPanel, closePanel, classifyAsset, bottomTabsForClass, TEMPLATES, computeObv, computeRsi, volumePresentation, fmtVol });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioTerminalGpPaineis = api;
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : {});
