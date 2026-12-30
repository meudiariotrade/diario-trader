/* v1244/v1250 — Central de Notícias nível Bloomberg (10/10) + Balanços da B3 na Agenda + TV flutuante persistente.
 * - Lê /v1/mesa e /v1/agenda da Cloudflare (cache de borda de 60 s). Nada no Supabase.
 * - Sem polling: busca ao entrar no Início ou em Mercado › Notícias, no máximo a cada 2 min, e só com a aba visível.
 * - Nota de importância calculada no servidor por regras visíveis; a IA só escreve resumo e "por que importa".
 * - TV: no PC abre tocando sem som; no celular mostra o card AO VIVO e toca ao tocar. Mini-player flutuante mantém
 *   vídeo e áudio ativos ao trocar de aba. Canais personalizados ficam salvos no localStorage.
 */
(function (root, doc) {
  'use strict';
  if (!doc || root.DiarioMesaTV) return;
  const BASE = 'https://diario-trader.lucianosilva43567.workers.dev';
  const g = (fn, fb) => { try { const v = fn(); return v === undefined ? fb : v; } catch { return fb; } };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hora = x => { const d = new Date(x); return Number.isFinite(+d) ? d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }) : ''; };
  const sem = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const celular = () => !!root.matchMedia?.('(max-width: 860px)').matches;
  const SVG_SOM = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
  const SVG_STOP = '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>';
  const SVG_LUPA = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>';
  const CANAIS_BASE = [
    { id: 'bmc', nome: 'BM&C News', lingua: 'Português', canal: 'UCoja0MNI4SIvXqJR3szbSfw', link: 'https://www.youtube.com/c/BMCNEWStv/live' },
    { id: 'bloomberg', nome: 'Bloomberg TV', lingua: 'Inglês', canal: 'UCIALMKvObZNtJ6AmdCLP7Lg', link: 'https://www.youtube.com/@markets/live' },
    { id: 'times', nome: 'Times Brasil | CNBC', lingua: 'Português', canal: '', link: 'https://www.youtube.com/@otimesbrasil/live' },
  ];
  const CANAIS = CANAIS_BASE;

  /* v1805: manchete que a borda não traduziu usa a tradução que o aparelho já fez para o Wire (MK_TRADUCOES do núcleo). */
  const traduzidaNoAparelho = (t) => { try { return typeof MK_TRADUCOES !== 'undefined' && MK_TRADUCOES.get ? MK_TRADUCOES.get(t) || '' : ''; } catch { return ''; } };
  function fmtTit(raw) {
    const s = String(traduzidaNoAparelho(String(raw || '').trim()) || raw || '').trim();
    if (!s) return '';
    const letters = s.replace(/[^A-Za-zÀ-ÿ]/g, '');
    const uppers = s.replace(/[^A-ZÀ-Ý]/g, '');
    if (letters.length >= 16 && uppers.length / letters.length > 0.72) {
      const low = s.toLowerCase();
      return low.charAt(0).toUpperCase() + low.slice(1).replace(/\b(eua|fed|fomc|cpi|pce|pib|ipca|bc|copom|caged|ibov|b3|cvm|sec|stf|opep|wti|dxy|usd|brl|etf|btc|eth|petr4|vale3|itub4|bbdc4|bbas3|wege3)\b/gi, m => m.toUpperCase());
    }
    return s;
  }

  function extrairYoutubeId(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
    try {
      const u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s);
      const h = u.hostname.replace(/^www\./i, '').toLowerCase();
      if (h === 'youtu.be') { const id = u.pathname.split('/').filter(Boolean)[0] || ''; return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : ''; }
      if (h.endsWith('youtube.com')) {
        const v = u.searchParams.get('v');
        if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
        const parts = u.pathname.split('/').filter(Boolean);
        if (['live', 'embed', 'shorts'].includes(parts[0]) && /^[A-Za-z0-9_-]{11}$/.test(parts[1] || '')) return parts[1];
      }
    } catch {}
    return '';
  }

  const st = {
    mesa: null, mesaPend: null, pendNovas: 0, agenda: null, em: 0, carregando: null,
    tocando: false, comSom: false, dock: false, dockMin: false, dockKey: '',
    canal: 'bmc', corte: 60, aberto: '',
    salvos: [], overrides: {}, editando: false, linkErr: '', lidas: [],
    // Central Editorial (Mercado > Notícias) e Agenda (Econômica | Balanços da B3)
    ntModo: 'mesa', // mesa | jornal | bomdia | fechamento | carteira | cvm | wire
    ntDrawer: null, // v1561: painel lateral desktop ('bomdia'|'fechamento'|'jornal'|'revista'|'item:<id>')
    ntDriver: '',   // '' | macro | fiscal | vivo | comm | emp | forte
    ntFiltro: '',   // '' | crit | forte | vivo
    ntTicker: '',   // filtro por ticker quente
    ntBusca: '', ntBuscaOn: false, sinteseOn: false,
    ntOrdem: 'tempo', // v1647: tempo (Ao Vivo) | nota
    ntLimite: 60,
    agModo: 'econ', // econ | balancos
    falando: false,
  };
  try {
    const c = JSON.parse(localStorage.getItem('diario-mesa-v1244') || '{}');
    if (c.corte >= 40 && c.corte <= 90) st.corte = c.corte;
    if (Array.isArray(c.salvos)) st.salvos = c.salvos.filter(x => x && x.id && x.nome && x.vid).slice(0, 8);
    if (c.overrides && typeof c.overrides === 'object') st.overrides = c.overrides;
    if (Array.isArray(c.lidas)) st.lidas = c.lidas.slice(-120);
    if (typeof c.customUrl === 'string' && !st.salvos.length) {
      const vid = extrairYoutubeId(c.customUrl);
      if (vid) st.salvos.push({ id: 'u1', nome: 'Minha Live', vid, url: c.customUrl.slice(0, 300), custom: true });
    }
    const todos = [...CANAIS_BASE, ...st.salvos];
    if (todos.some(x => x.id === c.canal)) st.canal = c.canal;
  } catch {}
  const salva = () => {
    try { localStorage.setItem('diario-mesa-v1244', JSON.stringify({ canal: st.canal, corte: st.corte, salvos: st.salvos, overrides: st.overrides, lidas: st.lidas.slice(-120) })); } catch {}
  };
  const marcarLida = id => { if (id && !st.lidas.includes(id)) { st.lidas.push(id); if (st.lidas.length > 140) st.lidas = st.lidas.slice(-120); salva(); } };
  const listaCanais = () => [...CANAIS_BASE, ...st.salvos];
  const canalAtivo = () => listaCanais().find(x => x.id === st.canal) || CANAIS_BASE[0];

  async function carrega(forca) {
    if (doc.hidden || root.DIARIO_DEMO) return;
    // Com dados: no máximo a cada 2 min. Depois de falha: espera 1 min (nunca repete em laço).
    if (!forca && Date.now() - st.em < (st.mesa ? 120000 : 60000)) return;
    if (st.carregando) return st.carregando;
    st.em = Date.now();
    const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 12000);
    st.carregando = (async () => {
      try {
        const [m, a] = await Promise.all([
          fetch(BASE + '/v1/mesa', { credentials: 'omit', signal: ac.signal }).then(r => r.ok ? r.json() : null).catch(() => null),
          fetch(BASE + '/v1/agenda', { credentials: 'omit', signal: ac.signal }).then(r => r.ok ? r.json() : null).catch(() => null),
        ]);
        if (m && Array.isArray(m.itens)) {
          if (!forca && st.mesa && tabAtual() === 'mercado' && g(() => MKT.tab, '') === 'nt') {
            const velhos = new Set((st.mesa.itens || []).map(x => x.id));
            const novas = m.itens.filter(x => x && x.id && !velhos.has(x.id)).length;
            if (novas > 0) { st.mesaPend = m; st.pendNovas = novas; }
            else { st.mesa = m; st.mesaPend = null; st.pendNovas = 0; }
          } else {
            st.mesa = m; st.mesaPend = null; st.pendNovas = 0;
          }
        }
        if (a && Array.isArray(a.eventos)) st.agenda = a;
        st.em = Date.now();
      } finally { clearTimeout(t); st.carregando = null; pinta(); }
    })();
    return st.carregando;
  }

  /* ---------- carteira real (leitura local, zero rede) ---------- */
  function meusAtivos() {
    const out = new Set();
    try {
      const pf = root.pfCalc?.();
      for (const p of pf?.pos || []) {
        const tk = String(p?.tk || p?.ticker || '').toUpperCase().trim();
        if (tk) out.add(tk);
      }
    } catch {}
    return out;
  }

  /* ---------- v1647: Mesa + Wire numa lista só ----------
   * O Wire (Mercado › Notícias, portais, X, Finnhub, CVM…) entra na mesma lista da Mesa, sem repetir a
   * mesma manchete. Nenhuma fonte fica de fora: tudo que o Wire trouxe aparece aqui, com o símbolo da fonte. */
  const chaveTit = t => sem(t).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 2).slice(0, 12).join(' ');
  const hashTxt = t => { let h = 2166136261; for (const c of String(t)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h.toString(36); };
  const TICKER_ALIAS = [[/\bpetrobras\b/i, 'PETR4'], [/\bvale\b/i, 'VALE3'], [/\bita[uú]\b/i, 'ITUB4'], [/\bbradesco\b/i, 'BBDC4'], [/\bbanco do brasil\b/i, 'BBAS3'], [/\bweg\b/i, 'WEGE3'], [/\bambev\b/i, 'ABEV3'], [/\bsuzano\b/i, 'SUZB3'], [/\blocaliza\b/i, 'RENT3'], [/\bbitcoin\b|\bbtc\b/i, 'BTC']];
  function tickersDoTitulo(t) {
    const set = new Set((String(t || '').match(/\b[A-Z]{4}(?:3|4|5|6|11)\b/g) || []));
    for (const [re, tk] of TICKER_ALIAS) if (re.test(t)) set.add(tk);
    return [...set].slice(0, 3);
  }
  let wireCache = { ref: null, chaves: '', itens: [] };
  function wireItens(mesaItens) {
    const lista = g(() => MKT.items, null);
    if (!Array.isArray(lista) || !lista.length) return [];
    const chavesMesa = new Set();
    for (const it of mesaItens) { chavesMesa.add(chaveTit(it.titulo)); if (it.ia?.titulo_pt) chavesMesa.add(chaveTit(it.ia.titulo_pt)); }
    const assinatura = mesaItens.length + ':' + (mesaItens[0]?.id || '');
    if (wireCache.ref === lista && wireCache.chaves === assinatura) return wireCache.itens;
    const vistos = new Set(), out = [];
    for (const n of lista) {
      const t = String(n?.t || '').trim();
      if (!t) continue;
      const k = chaveTit(t);
      if (!k || chavesMesa.has(k) || vistos.has(k)) continue;
      vistos.add(k);
      const ms = typeof n.d === 'number' ? n.d : Date.parse(n.d);
      const quando = Number.isFinite(ms) ? new Date(ms).toISOString() : '';
      const url = /^https:\/\//.test(String(n.l || '')) ? String(n.l) : '';
      const fonte = String(n.a || 'Wire').trim();
      const cats = Array.isArray(n.c) ? n.c.map(String) : [];
      out.push({ id: 'w:' + hashTxt(k), titulo: t, fonte, wire: true, ultima: quando, primeira: quando, nota: 0, cats,
        urgente: cats.some(c => sem(c) === 'urgente'), img: n.img, ativos: tickersDoTitulo(t),
        fontes: url ? [{ nome: fonte, url }] : [] });
    }
    wireCache = { ref: lista, chaves: assinatura, itens: out };
    return out;
  }
  /* Lista da Central: Mesa + Wire, a mais recente primeiro (ou por nota, se você escolher). */
  function todosItens() {
    const mesa = st.mesa?.itens || [];
    const lista = mesa.concat(wireItens(mesa));
    const t = it => Date.parse(it.ultima || it.primeira || 0) || 0;
    return st.ntOrdem === 'nota'
      ? lista.slice().sort((a, b) => (b.nota | 0) - (a.nota | 0) || t(b) - t(a))
      : lista.slice().sort((a, b) => t(b) - t(a));
  }
  const acharItem = id => todosItens().find(x => String(x.id) === String(id));
  /* Símbolo da fonte (o mesmo do Wire): InfoMoney, Investing, CNBC, X, CVM… */
  function fonteDe(it) {
    if (it.wire) return it.fonte || 'Wire';
    const f = (it.fontes || []).find(x => x && x.nome) || null;
    return (f && f.nome) || it.fonte || '';
  }
  function seloFonte(it) {
    const nome = fonteDe(it);
    if (!nome) return '';
    const logo = g(() => root.mkNewsLogoBadge?.(nome), '') || '';
    const extras = !it.wire && it.nFontes > 1 ? ` <small>+${it.nFontes - 1}</small>` : '';
    return `<span class="mtv-efonte">${logo}<span>${esc(nome)}</span>${extras}</span>`;
  }

  /* ---------- números do dado (código calcula) ---------- */
  const num = s => { const m = /^([+-]?\d+(?:[.,]\d+)?)\s*([KMB%]?)/i.exec(String(s ?? '').replace(/\./g, m2 => m2).trim()); if (!m) return null; const v = Number(m[1].replace(',', '.')); return Number.isFinite(v) ? v : null; };
  function surpresa(ev) {
    const a = num(ev.atual), p = num(ev.proj);
    if (a == null || p == null) return null;
    const dif = a - p;
    return { dif, txt: (dif > 0 ? '+' : '') + dif.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' vs. projeção' };
  }
  function agendaAgora(agora = Date.now()) {
    const ev = st.agenda?.eventos || [];
    const prox = ev.filter(e => (e.imp | 0) >= 2 && Date.parse(e.em) - agora <= 30 * 60000 && agora - Date.parse(e.em) <= 45 * 60000)
      .sort((x, y) => Date.parse(x.em) - Date.parse(y.em));
    return prox.slice(0, 3);
  }
  function dadosHoje(agora = Date.now()) {
    const ev = st.agenda?.eventos || [];
    return ev.filter(e => (e.imp | 0) >= 2 && e.atual != null && e.atual !== '' && agora - Date.parse(e.em) <= 18 * 3600000 && Date.parse(e.em) <= agora)
      .sort((x, y) => Date.parse(y.em) - Date.parse(x.em)).slice(0, 6);
  }

  /* v1247: contexto ao vivo da Agenda (/v1/agenda) e Mesa (/v1/mesa) para a Áurea / Schwartz / Dalio. */
  async function contextoAoVivo(signal) {
    if (root.DIARIO_DEMO) return '';
    try {
      const fresco = st.mesa && st.agenda && (Date.now() - st.em < 120000);
      if (!fresco) {
        const ac = new AbortController();
        const tm = setTimeout(() => ac.abort(), 4500);
        const sig = signal && typeof AbortSignal?.any === 'function' ? AbortSignal.any([signal, ac.signal]) : ac.signal;
        try {
          const [m, a] = await Promise.all([
            fetch(BASE + '/v1/mesa', { credentials: 'omit', signal: sig }).then(r => r.ok ? r.json() : null).catch(() => null),
            fetch(BASE + '/v1/agenda', { credentials: 'omit', signal: sig }).then(r => r.ok ? r.json() : null).catch(() => null),
          ]);
          if (m && Array.isArray(m.itens)) st.mesa = m;
          if (a && Array.isArray(a.eventos)) st.agenda = a;
          st.em = Date.now();
        } finally { clearTimeout(tm); }
      }
      /* v1815: os números da pauta única (os mesmos do Bom Dia, do Jornal e da Rádio) vão primeiro; sem ela, segue como antes. */
      let pautaTxt = '';
      try { const P = root.DiarioPauta; if (P?.garantir) { await P.garantir(signal); pautaTxt = P.contextoIA() || ''; } } catch {}
      const agora = Date.now();
      const dtBr = new Date(agora).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
      const evs = (st.agenda?.eventos || []).filter(e => (e.imp | 0) >= 2 && Math.abs(agora - Date.parse(e.em)) <= 36 * 3600000);
      const divulgados = evs.filter(e => e.atual != null && String(e.atual).trim() !== '' && Date.parse(e.em) <= agora)
        .sort((x, y) => Date.parse(y.em) - Date.parse(x.em)).slice(0, 10);
      const proximos = evs.filter(e => (e.atual == null || String(e.atual).trim() === '') && Date.parse(e.em) >= agora - 30 * 60000)
        .sort((x, y) => Date.parse(x.em) - Date.parse(y.em)).slice(0, 5);
      const noticias = (st.mesa?.itens || []).filter(it => (it.nota | 0) >= 45).slice(0, 6);
      if (!divulgados.length && !proximos.length && !noticias.length) return pautaTxt;
      const linhas = [`[DADOS AO VIVO DO APP (${dtBr} BRT) — Agenda Econômica (/v1/agenda) e Mesa de Notícias (/v1/mesa) da Cloudflare. Use os valores já divulgados abaixo como fatos reais publicados hoje; NÃO diga que não tem acesso à internet se o dado estiver listado aqui.]`];
      if (divulgados.length) {
        linhas.push('Indicadores já divulgados: ' + divulgados.map(e => {
          const s = surpresa(e);
          return `${e.p || ''} ${e.t} (${hora(e.em)}): Atual=${e.atual}` + (e.proj ? ` | Proj=${e.proj}` : '') + (e.ant ? ` | Ant=${e.ant}` : '') + (s ? ` [${s.txt}]` : '');
        }).join(' ; '));
      }
      if (proximos.length) {
        linhas.push('Próximos na agenda: ' + proximos.map(e => `${hora(e.em)} ${e.p || ''} ${e.t}` + (e.proj ? ` (proj. ${e.proj})` : '')).join(' ; '));
      }
      if (noticias.length) {
        linhas.push('Manchetes da Mesa hoje: ' + noticias.map(it => {
          const t = fmtTit(it.ia?.titulo_pt || it.titulo);
          const res = it.ia?.resumo ? ' — ' + String(it.ia.resumo).slice(0, 140) : '';
          const reac = it.reacao?.texto ? ' [' + String(it.reacao.texto).slice(0, 90) + ']' : '';
          return `(${it.nota}) ${t}${res}${reac}`;
        }).join(' | '));
      }
      const vivo = linhas.join('\n').slice(0, 2200);
      return pautaTxt ? pautaTxt + '\n' + vivo : vivo;
    } catch { return ''; }
  }

  /* ---------- classificação de drivers e pulso ---------- */
  const DRIVERS = [
    { id: 'macro', rot: 'Juros & Macro', re: /\b(copom|selic|ipca|caged|pib|payroll|nonfarm|cpi|pce|fomc|fed|juros|inflacao|dolar|treasur|yield)\b/ },
    { id: 'eua', rot: 'EUA · Wall St', re: /\b(eua|wall street|nasdaq|s&p ?500|sp500|dow jones|fed|fomc|powell|treasur|nyse|nvda|nvidia|aapl|apple|msft|microsoft|amzn|amazon|meta|googl|tsla|tesla|cpi|pce|payroll|barrons|cnbc|wsj|sec|earnings|benzinga)\b/ },
    { id: 'fiscal', rot: 'Fiscal & BC', re: /\b(galipolo|haddad|banco central|tesouro|fazenda|arcabouco|fiscal|orcamento|divida|ldo)\b/ },
    { id: 'comm', rot: 'Commodities', re: /\b(petroleo|brent|wti|opep|opec|minerio|ouro|soja|petrobras|vale)\b/ },
    { id: 'emp', rot: 'Empresas & CVM', test: it => /\b(fato relevante|balanco|resultado|lucro|dividendo|guidance|recompra|earnings|8 k|cvm|sec)\b/.test(sem(it.titulo + ' ' + (it.motivos || []).join(' '))) || (it.fontes || []).some(f => /^(CVM|SEC)$/i.test(f.nome || '')) },
  ];
  function casaDriver(it, d) {
    if (!d) return true;
    if (d.test) return d.test(it);
    return d.re.test(sem((it.ia?.titulo_pt || '') + ' ' + it.titulo + ' ' + (it.tema || '')));
  }
  const RE_POS = /\b(alta|sobe|avanca|recorde|lucro|supera|corte de juros|queda da inflacao|desacelera inflacao|eleva|otimismo|positivo|dividendo|recompra|acordo|rally)\b/;
  const RE_NEG = /\b(queda|cai|recua|despenca|prejuizo|inflacao acelera|alta de juros|tarifa|guerra|ataque|sancao|rebaixa|default|crise|pressao|deficit|risco fiscal|temor|perdas)\b/;
  function pulsoRedacao(itens) {
    let pos = 0, neg = 0, neu = 0, topReac = null;
    for (const it of itens.slice(0, 40)) {
      const ib = it.reacao?.ativos?.ibov?.r15;
      const t = sem((it.ia?.titulo_pt || '') + ' ' + it.titulo);
      if (ib != null && Math.abs(ib) >= 0.2) { if (ib > 0) pos++; else neg++; }
      else if (RE_POS.test(t) && !RE_NEG.test(t)) pos++;
      else if (RE_NEG.test(t) && !RE_POS.test(t)) neg++;
      else neu++;
      if (it.reacao?.forte && !topReac) topReac = it;
    }
    const tot = Math.max(1, pos + neg + neu);
    return { pos: Math.round(pos * 100 / tot), neg: Math.round(neg * 100 / tot), neu: Math.max(0, 100 - Math.round(pos * 100 / tot) - Math.round(neg * 100 / tot)), topReac };
  }

  /* v1255: WIN / WDO / DI ao vivo da ponte (leitura local, zero rede), Tickers em Alta e Síntese 10s */
  function mercadoVivoChips() {
    if (root.DIARIO_DEMO) return '';
    try {
      const tape = root.tapeDados?.() || {};
      const pegar = lista => {
        for (const k of lista) {
          const md = root.DiarioMarketData?.has?.(k) ? root.DiarioMarketData.get(k) : null;
          const v = md || root.tapeVivo?.(k) || tape[k];
          if (v && v.chg != null && v.chg !== '' && Number.isFinite(+v.chg)) return { v: +v.chg, k };
          if (v && v.d1 != null && v.d1 !== '' && Number.isFinite(+v.d1)) return { v: +v.d1, k };
        }
        return null;
      };
      /* v1486: sem o futuro, o chip mostra o nome do que foi lido (IBOV, USD) em vez de chamar o índice à vista de WIN. */
      const rotulo = { '^BVSP': 'IBOV', 'BRL=X': 'USD' };
      const diKeys = Object.keys(tape).filter(k => /^DI1F\d{2}$/i.test(k)).sort();
      const itens = [
        ['WIN', pegar(['WINFUT', 'WIN', '^BVSP'])],
        ['WDO', pegar(['WDOFUT', 'WDO', 'BRL=X'])],
        ['DI', pegar([...diKeys, 'DI1F27', 'DI1F28', 'DI1F29'])],
      ].filter(([, r]) => r != null).map(([nm, r]) => [rotulo[r.k] || nm, r.v]);
      if (!itens.length) return '';
      return itens.map(([nm, v]) => `<span class="mtv-rc ${v > 0 ? 'g' : v < 0 ? 'r' : ''}">${nm} ${esc(pc(v))}</span>`).join('');
    } catch { return ''; }
  }
  function topTickers(itens) {
    const cnt = new Map();
    for (const it of itens.slice(0, 50)) {
      for (const a of (it.ativos || []).slice(0, 5)) {
        const k = String(a || '').toUpperCase().trim();
        if (k) cnt.set(k, (cnt.get(k) || 0) + 1);
      }
    }
    return [...cnt.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 5);
  }
  function sintese10sHtml(todos, dados, cart, pulso) {
    if (!st.sinteseOn || !todos.length) return '';
    const top1 = todos[0];
    const d0 = dados[0];
    const s0 = d0 ? surpresa(d0) : null;
    const driverTxt = (d0 ? `${d0.p || ''} ${d0.t} veio ${d0.atual}${s0 ? ' (' + s0.txt + ')' : ''} · ` : '') + fmtTit(top1.ia?.titulo_pt || top1.titulo);
    const reacIt = pulso?.topReac || todos.find(x => x.reacao?.ativos);
    const reacTxt = reacIt?.reacao?.ativos
      ? fmtTit(reacIt.ia?.titulo_pt || reacIt.titulo).slice(0, 72) + ' → ' + Object.entries(reacIt.reacao.ativos).map(([k, v]) => `${k === 'ibov' ? 'IBOV' : 'USD'} ${pc(v.r15)}`).join(' · ')
      : 'Sem reação estatística forte registrada nas últimas janelas de 15 min.';
    const tksCart = [...new Set(todos.flatMap(it => (it.ativos || []).filter(a => cart.has(a))))];
    const cartTxt = tksCart.length ? `${tksCart.length} ativo(s) da sua Carteira citados hoje: ${tksCart.slice(0, 6).join(', ')}.` : 'Nenhuma notícia recente citou diretamente seus ativos em carteira.';
    return `<div class="mtv-sintese" aria-label="Síntese do pregão em 10 segundos">
  <div><b>Principal driver:</b> ${esc(driverTxt)}</div>
  <div><b>Maior reação medida:</b> ${esc(reacTxt)}</div>
  <div><b>Sua Carteira Real:</b> ${esc(cartTxt)}</div>
</div>`;
  }

  /* ---------- cards ---------- */
  const pc = x => (x == null ? '' : (x > 0 ? '+' : '') + x.toFixed(2).replace('.', ',') + '%');
  const corNota = n => (n >= 75 ? 'r' : n >= 60 ? 'am' : 'mut');
  function tempoRel(x) {
    const ms = Date.now() - Date.parse(x || 0);
    if (!Number.isFinite(ms) || ms < 0) return hora(x);
    const m = Math.round(ms / 60000);
    if (m < 1) return 'agora';
    if (m < 60) return `há ${m} min`;
    const h = Math.floor(m / 60);
    if (h < 24) return `há ${h}h`;
    return hora(x);
  }
  /* v1656: foto da notícia. 1º a imagem da própria matéria (feed ou og:image, vinda da Cloudflare).
     Sem ela, uma foto do mesmo tema e do mesmo país (B3 só para Brasil, Wall Street só para mercado dos EUA).
     Sem tema claro, nenhuma foto: nunca uma imagem aleatória ou de outro país. */
  const FOTO_TEMA_V1656 = [
    [/\b(petroleo|brent|wti|opep|opec|petrobras|petr[34]|prio3|brav3|recv3|diesel|gasolina|pre[- ]sal|refinaria|crude|oil)\b/, 'assets/setores/petroleo-offshore.jpg'],
    [/\b(minerio|vale3|mineradora|mineracao|siderurg\w*|ggbr4|goau4|csna3|usim5|cmin3|iron ore|cobre|copper|ouro|gold)\b/, 'assets/setores/mineracao.jpg'],
    [/\b(eletrobras|elet[36]|axia\w*|sabesp|sbsp3|eqtl3|equatorial|cpfl|cpfe3|cemig|cmig4|copel|cple[36]|engie|egie3|taee11|aneel|hidreletrica|energia eletrica|setor eletrico|saneamento)\b/, 'assets/setores/energia.jpg'],
    [/\b(nvidia|nvda|apple|aapl|microsoft|msft|google|googl|alphabet|meta platforms|openai|tsmc|chips?|semicondutor\w*|ia|inteligencia artificial|big techs?|data ?centers?|software|bitcoin|btc|ethereum|eth|cripto\w*|crypto|stablecoins?|blockchain|solana)\b/, 'assets/setores/tecnologia.jpg'],
    [/\b(varejo|varejista\w*|magalu|mglu3|renner|lren3|assai|asai3|ambev|abev3|americanas|casas bahia|bhia3|walmart|costco|black friday)\b/, 'assets/setores/varejo.jpg'],
    [/\b(wall street|nyse|nasdaq|s&p ?500|sp500|dow jones|fed|fomc|powell|warsh|treasur\w*|payroll|earnings|sec)\b/, 'assets/editorial/mundo.jpg'],
    [/\b(itau|itub[34]|bradesco|bbdc[34]|banco do brasil|bbas3|btg|bpac11|santander|sanb11|nubank|bancos?|bancari\w*|febraban)\b/, 'assets/setores/bancos.jpg'],
    [/\b(ibovespa|ibov|b3|bolsa brasileira|copom|selic|banco central|galipolo|ipca|igp-?m|di futuro|tesouro direto)\b/, 'assets/editorial/diario.jpg'],
    [/\b(fato relevante|cvm|balanco|dividendos?|jcp|recompra|resultado trimestral|lucro liquido)\b/, 'assets/editorial/empresas.jpg'],
  ];
  function fotoNoticiaV1656(it) {
    const rawImg = String(it?.img || '').trim();
    if (/^https:\/\/[^\s"'<>]+$/.test(rawImg) && rawImg.length <= 500) return rawImg;
    const txt = ' ' + sem((it?.ia?.titulo_pt || '') + ' ' + (it?.titulo || it?.t || '') + ' ' + (it?.ativos || []).join(' ')).replace(/[^a-z0-9&\- ]+/g, ' ') + ' ';
    for (const [re, src] of FOTO_TEMA_V1656) if (re.test(txt)) return src;
    return '';
  }
  function thumbEditorialV1599(it) { return fotoNoticiaV1656(it); }
  const NOTA_TOM = 35; // mesmo corte da IA na Mesa (CORTE_IA em mesa-v1244.mjs)
  function badgeLeituraV1599(it) {
    const txt = sem((it?.ia?.titulo_pt || '') + ' ' + (it?.titulo || ''));
    if (it.nota >= 75 || /\b(guerra|tarifa|fed|copom|cpi|ipca|payroll|surpresa|dispara|despenca|urgente|breaking)\b/.test(txt)) {
      return { cls: 'vol', txt: '⚡ Gatilho de Volatilidade' };
    }
    // v1805: a seta de alta com nota 18 parecia impacto alto. A seta é só o tom das palavras e sai em notícia de nota baixa.
    if (!it.wire && (it.nota | 0) < NOTA_TOM) return null;
    if (RE_POS.test(txt) && !RE_NEG.test(txt)) return { cls: 'up', txt: '▲ Tom positivo' };
    if (RE_NEG.test(txt) && !RE_POS.test(txt)) return { cls: 'dn', txt: '▼ Tom negativo' };
    return { cls: 'neu', txt: 'Leitura Neutra' };
  }
  function injetarCssNoticiasV1599() {
    if (doc.getElementById('mtv-v1599-css')) return;
    const stEl = doc.createElement('style');
    stEl.id = 'mtv-v1599-css';
    stEl.textContent = `
.mtv-ecard-row{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
.mtv-ecard-body{flex:1;min-width:0}
.mtv-ethumb{width:68px;height:68px;border-radius:8px;object-fit:cover;flex-shrink:0;border:1px solid rgba(148,163,184,.18);background:#111827}
.mtv-ebadge{font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;display:inline-flex;align-items:center;gap:3px;line-height:1.2}
.mtv-ebadge.vol{background:rgba(234,179,8,.16);color:#facc15;border:1px solid rgba(234,179,8,.36)}
.mtv-ebadge.up{background:rgba(34,197,94,.14);color:#4ade80;border:1px solid rgba(34,197,94,.32)}
.mtv-ebadge.dn{background:rgba(239,68,68,.14);color:#f87171;border:1px solid rgba(239,68,68,.32)}
.mtv-ebadge.neu{background:rgba(148,163,184,.14);color:#cbd5e1;border:1px solid rgba(148,163,184,.24)}
@media(min-width:1024px){
  .mtv-ethumb{width:88px;height:68px}
  #mtv-hub .mtv-lista, #mknews{display:grid!important;grid-template-columns:1fr;gap:10px}
@media(min-width:720px){#mtv-hub .mtv-lista, #mknews{grid-template-columns:repeat(2,minmax(0,1fr))}}
#mknews .wire1599-card{display:block!important;white-space:normal!important;overflow:hidden!important;line-height:1.35!important}
#mknews .wire1599-card .mtv-ecard-row{display:flex!important;flex-direction:row!important;align-items:flex-start!important;gap:10px!important}
#mknews .wire1599-card .mtv-ecard-body{flex:1 1 auto!important;min-width:0!important}
#mknews .wire1599-card .mtv-ethumb{width:76px!important;height:76px!important;object-fit:cover!important;border-radius:8px!important;flex:0 0 76px!important}
#mknews .wire1599-card header{display:flex!important;flex-wrap:wrap!important;align-items:center!important;gap:5px!important;margin-bottom:5px!important}
#mknews .wire1599-card header svg{width:20px!important;height:20px!important;flex:0 0 20px!important}
#mknews .wire1599-title{font-size:14px!important;font-weight:650!important;line-height:1.35!important;color:var(--tx,#f1f5f9)!important;margin:4px 0!important;word-break:break-word!important}
  #mtv-hub .mtv-lista > .warn, #mknews > .warn, #mknews > .sm.mut{grid-column:1 / -1}
}
@media(max-width:639px){
  #mtv-hub.card{padding:8px 6px!important;border-left:0;border-right:0;border-radius:0}
  #mtv-hub .mtv-ecard, #mknews .wire1599-card{padding:9px 8px!important;margin-bottom:6px!important;border-radius:8px!important}
}
`;
    doc.head.appendChild(stEl);
  }
  function card(it, aberto, carteiraSet, comAcoes) {
    injetarCssNoticiasV1599();
    const thumb = thumbEditorialV1599(it);
    const leitura = badgeLeituraV1599(it);
    const t = fmtTit(it.ia?.titulo_pt || it.titulo), ativos = (it.ativos || []).slice(0, 4);
    const fontes = (it.fontes || []).filter(f => /^https:\/\//.test(f.url || '')).slice(0, 4);
    const naCart = carteiraSet && ativos.some(a => carteiraSet.has(a));
    const tkPri = ativos.find(a => /^[A-Z]{4}\d{1,2}$|^[A-Z]{1,5}$/.test(a)) || '';
    const idadeMin = Math.max(0, (Date.now() - Date.parse(it.ultima || 0)) / 60000);
    const lida = st.lidas.includes(it.id);
    const nova = idadeMin <= 20 && !lida;
    // v1647: notícia do Wire mostra a editoria (Ações, Macro…) no lugar da nota da Mesa.
    const catWire = it.wire ? (it.urgente ? 'URGENTE' : String((it.cats || []).find(c => sem(c) !== 'urgente') || 'WIRE').toUpperCase().slice(0, 18)) : '';
    const tagCls = it.wire ? (it.urgente ? 'r' : 'bl') : it.nota >= 75 ? 'r' : it.nota >= 60 ? 'am' : 'bl';
    const tagTxt = it.wire ? catWire : it.nota >= 75 ? `${it.nota} · BREAKING` : it.nota >= 60 ? `${it.nota} · DESTAQUE` : `${it.nota} · MESA`;
    const reacChips = it.reacao?.ativos
      ? Object.entries(it.reacao.ativos).map(([k, v]) => `<span class="mtv-rc ${v.r15 > 0 ? 'g' : v.r15 < 0 ? 'r' : ''}">${k === 'ibov' ? 'IBOV' : 'USD'} ${esc(pc(v.r15))}</span>`).join('')
      : '';
    return `<article class="mtv-ecard${aberto ? ' on' : ''}${naCart ? ' is-cart' : ''}${lida && !aberto ? ' is-lida' : ''}" data-mtv-item="${esc(it.id)}">
<div class="mtv-ecard-tap" role="button" tabindex="0" data-mtv-abre="${esc(it.id)}" aria-expanded="${aberto ? 'true' : 'false'}">
  <div class="mtv-ecard-row">
    <div class="mtv-ecard-body">
      <div class="mtv-ecard-tags">
        ${leitura ? `<span class="mtv-ebadge ${leitura.cls}">${leitura.txt}</span>` : ''}
        <span class="mtv-etag ${tagCls}">${nova ? '<i class="mtv-dot-nova"></i>' : ''}${esc(tagTxt)}</span>
        ${it.aoVivo ? '<span class="mtv-etag r">AO VIVO</span>' : ''}
        ${naCart ? '<span class="mtv-etag am">🛡 CARTEIRA</span>' : ''}
        ${reacChips}
      </div>
      ${seloFonte(it)}
      <h4 class="mtv-ecard-tit">${esc(t)}</h4>
      <div class="mtv-ecard-foot">
        <span class="mtv-ecard-meta">${esc(tempoRel(it.ultima))}${it.nFontes > 1 ? ' · ' + it.nFontes + ' fontes' : ''}${ativos.length ? ' · ' + ativos.slice(0, 3).map(a => `<b class="mtv-mtk${carteiraSet?.has(a) ? ' g' : ''}">${esc(a)}</b>`).join(' ') : ''}</span>
        ${comAcoes ? `<button type="button" class="mtv-eia" data-mtv-aurea="${esc(it.id)}" aria-label="Analisar com Áurea">✦ IA</button>` : ''}
      </div>
    </div>
    ${thumb ? `<img class="mtv-ethumb" src="${esc(thumb)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ''}
  </div>
</div>
${aberto ? `<div class="mtv-ecorpo">
${it.ia?.resumo ? `<p><b>O que aconteceu.</b> ${esc(it.ia.resumo)}</p>` : `<p class="mut">${esc(fmtTit(it.titulo))}</p>`}
${it.ia?.porque ? `<p><b>Por que importa.</b> ${esc(it.ia.porque)}</p>` : ''}
${it.ia?.acompanhar ? `<p><b>Acompanhar.</b> ${esc(it.ia.acompanhar)}</p>` : ''}
${it.reacao ? `<p class="mtv-reacao"><b>Reação medida.</b> ${esc(it.reacao.texto || '')}</p>` : ''}
${ativos.length ? `<div class="mtv-chips">${ativos.map(a => `<button type="button" class="chip${carteiraSet?.has(a) ? ' g' : ''}" data-mtv-tk="${esc(a)}" title="Abrir ${esc(a)} no Research">${esc(a)}</button>`).join('')}</div>` : ''}
${comAcoes ? `<div class="mtv-acts"><button type="button" class="mtv-act pri" data-mtv-aurea="${esc(it.id)}">✦ Perguntar à Áurea</button>${tkPri ? `<button type="button" class="mtv-act" data-mtv-tk="${esc(tkPri)}">📈 Ver ${esc(tkPri)}</button>` : ''}<button type="button" class="mtv-act" data-mtv-diario="${esc(it.id)}">📌 Salvar no Diário</button></div>` : ''}
${it.wire ? `<p class="sm mut"><b>Fonte:</b> ${esc(fonteDe(it))} · chegou pelo Wire, sem nota da Mesa. Toque no link para ler a matéria.</p>` : `<p class="sm mut"><b>Por que essa nota:</b> ${esc((it.motivos || []).join(' · ') || 'sem sinais fortes')}.${it.ia?.resumo ? ' Texto escrito por IA a partir das fontes; confira nos links.' : ''}</p>`}
<div class="mtv-fontes">${fontes.map(f => `<a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">${esc(f.nome || 'Fonte')}</a>`).join('')}</div>
</div>` : ''}</article>`;
  }

  /* E4: linha do tempo do dia — dados da agenda e notícias com nota alta, com a reação medida pelo servidor. */
  function linhaDoTempo(agora = Date.now()) {
    const hoje = new Date(agora).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }), doDia = x => new Date(x).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }) === hoje;
    const L = [];
    for (const e of st.agenda?.eventos || []) if ((e.imp | 0) >= 2 && doDia(e.em) && Date.parse(e.em) <= agora) L.push({ t: Date.parse(e.em), tipo: 'dado', txt: e.p + ' · ' + e.t + (e.atual ? ' ' + e.atual + (e.proj ? ' (proj. ' + e.proj + ')' : '') : '') });
    for (const it of st.mesa?.itens || []) if (it.nota >= st.corte && doDia(it.primeira || it.ultima)) L.push({ t: Date.parse(it.primeira || it.ultima), tipo: 'notícia', txt: fmtTit(it.ia?.titulo_pt || it.titulo), r: it.reacao });
    L.sort((a, b) => a.t - b.t);
    if (!L.length) return '';
    return `<div class="mtv-linha"><b>Linha do tempo de hoje</b><ol>${L.slice(-8).map(x => `<li><span class="mtv-hora">${esc(hora(x.t))}</span> <span class="mtv-tipo">${esc(x.tipo)}</span> ${esc(x.txt)}${x.r?.ativos ? ' ' + Object.entries(x.r.ativos).map(([k, v]) => `<span class="chip ${v.r15 > 0 ? 'g' : v.r15 < 0 ? 'r' : ''}" title="variação em 15 min; percentil ${v.percentil ?? '—'} dos últimos 5 pregões">${k === 'ibov' ? 'IBOV' : 'Dólar'} ${esc(pc(v.r15))}</span>`).join(' ') + (x.r.forte ? ' <b class="mtv-forte">reação forte</b>' : '') : ''}</li>`).join('')}</ol><p class="sm mut">Reação = variação em 15 min depois do horário, comparada com os últimos 5 pregões. Mesma janela não prova causa.</p></div>`;
  }

  function blocoMesa(limite, titulo) {
    const itens = (st.mesa?.itens || []).slice(0, limite);
    if (!st.mesa) return `<section class="card mtv-mesa" id="mtv-mesa"><b>${esc(titulo)}</b><p class="sm mut">Carregando a mesa de notícias…</p></section>`;
    const cart = meusAtivos();
    return `<section class="card mtv-mesa" id="mtv-mesa"><div class="mtv-topo"><b>${esc(titulo)}</b><div class="mtv-topo-r"><span class="sm mut">${esc(hora(st.mesa.atualizadoEm))}</span><button type="button" class="mtv-plink" data-mtv-ir-mkt="nt">Ver todas ›</button></div></div>
${itens.length ? itens.map(it => card(it, st.aberto === it.id, cart, true)).join('') : '<p class="sm mut">Nenhuma notícia com nota relevante agora.</p>'}
</section>`;
  }

  /* ---------- Central Editorial Bloomberg 10/10 (Mercado > Notícias) ---------- */
  function narrarBoletim() {
    const sp = root.speechSynthesis;
    if (!sp) return;
    if (st.falando) { sp.cancel(); st.falando = false; pinta(); return; }
    const dados = dadosHoje().slice(0, 4).map(e => `${e.p || ''} ${e.t}, divulgado ${e.atual}${e.proj ? ', projeção ' + e.proj : ''}.`).join(' ');
    const news = (st.mesa?.itens || []).slice(0, 5).map((it, i) => `Notícia ${i + 1}: ${fmtTit(it.ia?.titulo_pt || it.titulo)}. ${it.ia?.resumo || ''}`).join(' ');
    const texto = `Boletim da Mesa de Notícias. ${dados} ${news}`.trim();
    if (!texto) return;
    sp.cancel();
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = 'pt-BR'; u.rate = 1.06;
    u.onend = u.onerror = () => { st.falando = false; pinta(); };
    st.falando = true; pinta();
    sp.speak(u);
  }

  function gerarEdicaoJornal() {
    const brutos = (st.mesa?.itens || []).filter(Boolean);
    if (!brutos.length) return null;
    const STOP = new Set(['para', 'com', 'sem', 'por', 'das', 'dos', 'que', 'uma', 'uns', 'mais', 'como', 'sobre', 'entre', 'apos', 'antes', 'pelo', 'pela', 'ante', 'hoje', 'ontem', 'mercado', 'mercados', 'brasil']);
    const toks = s => new Set(sem(s).replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length >= 4 && !STOP.has(w)));
    const parecido = (a, b) => {
      const ta = toks(a), tb = toks(b);
      if (!ta.size || !tb.size) return sem(a).slice(0, 28) === sem(b).slice(0, 28);
      let c = 0;
      for (const w of ta) if (tb.has(w)) c++;
      return c / Math.min(ta.size, tb.size) >= 0.55;
    };
    const itens = [];
    for (const it of brutos) {
      const tit = fmtTit(it.ia?.titulo_pt || it.titulo);
      if (!tit || tit.length < 10) continue;
      if (itens.some(p => parecido(p._tit, tit))) continue;
      itens.push({ ...it, _tit: tit });
      if (itens.length >= 16) break;
    }
    if (!itens.length) return null;
    const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
    const hBr = Number(new Date().toLocaleTimeString('en-GB', { hour: '2-digit', hour12: false, timeZone: 'America/Sao_Paulo' })) || 9;
    const edicao = hBr < 12 ? 'manha' : hBr < 18 ? 'tarde' : 'noite';
    const nome = edicao === 'manha' ? 'Edição da manhã · ao vivo' : edicao === 'tarde' ? 'Edição do pregão · ao vivo' : 'Edição da noite · ao vivo';
    const editoriaInfo = it => {
      const t = sem((it.ia?.titulo_pt || '') + ' ' + it.titulo);
      if (/\b(copom|selic|ipca|caged|pib|payroll|fed|fomc|cpi|juros)\b/.test(t)) return ['Juros e política monetária', 'JUROS & MACRO'];
      if (/\b(dolar|cambio|ptax|wdo|dxy)\b/.test(t)) return ['Câmbio', 'CÂMBIO & FLUXO'];
      if (/\b(haddad|galipolo|fiscal|orcamento|tesouro|banco central)\b/.test(t)) return ['Contas públicas', 'POLÍTICA & FISCAL'];
      if (/\b(petroleo|brent|minerio|ouro|opep|petrobras|vale)\b/.test(t)) return ['Commodities', 'ENERGIA & MINÉRIO'];
      if (/\b(wall street|nasdaq|s&p|eua|china|europa|tarifa|guerra)\b/.test(t)) return ['Internacional', 'MERCADOS GLOBAIS'];
      return ['Empresas', 'BOLSA & COMPANHIAS'];
    };
    const toMat = it => {
      const [editoria, chapeu] = editoriaInfo(it);
      return {
        editoria,
        chapeu,
        caderno: editoria,
        titulo: it._tit,
        linha_fina: it.ia?.porque || (it.ativos?.length ? 'Ativos em foco: ' + it.ativos.slice(0, 5).join(', ') : ''),
        texto: [it.ia?.resumo || it._tit, it.ia?.porque ? 'Por que importa: ' + it.ia.porque : '', it.ia?.acompanhar ? 'Acompanhar: ' + it.ia.acompanhar : '', it.reacao?.texto ? 'Reação medida: ' + it.reacao.texto : ''].filter(Boolean).join('\n\n'),
        por_que_importa: it.ia?.porque || '',
        // v1451: dados de procedência para a validação editorial (aditivos; o layout não usa).
        fonte: (it.fontes || []).map(f => f.nome).filter(Boolean).slice(0, 3).join(', '),
        fonte_url: ((it.fontes || []).find(f => /^https:\/\//.test(f.url || '')) || {}).url || '',
        fontes: (it.fontes || []).filter(f => f && f.nome).slice(0, 6).map(f => ({ nome: f.nome, url: /^https:\/\//.test(f.url || '') ? f.url : '', publicado_em: f.publicadoEm || '', titulo: f.titulo || '' })),
        publicado_em: it.primeira || it.ultima || '',
        titulo_original: it.ia?.titulo_pt && it.titulo && it.ia.titulo_pt !== it.titulo ? it.titulo : (((it.fontes || []).find(f => f.titulo && f.titulo !== it.titulo) || {}).titulo || ''),
        ativos: (it.ativos || []).slice(0, 8),
        tema: it.tema || '',
        n_fontes: it.nFontes || (it.fontes || []).length || 0,
        reacao_medida: it.reacao?.texto || '',
      };
    };
    const dados = dadosHoje();
    const materiasItens = itens.slice(1, 9);
    const extrasPoucas = itens.slice(9, 15).map(it => it._tit);
    const emPoucas = [
      ...dados.slice(0, 4).map(e => `${e.p || ''} ${e.t}: ${e.atual}${e.proj ? ' (proj. ' + e.proj + ')' : ''}${e.ant ? ' · ant. ' + e.ant : ''}`),
      ...extrasPoucas,
    ].slice(0, 6);
    const ag = [...dados, ...agendaAgora()].slice(0, 8).map(e => ({
      quando: hora(e.em),
      evento: `${e.p || ''} · ${e.t}` + (e.atual ? ` — ${e.atual}` : ''),
      por_que: e.proj ? `Projeção ${e.proj}` + (e.ant ? ` · anterior ${e.ant}` : '') : '',
    }));
    /* v1815: cotações da pauta única (as mesmas do Bom Dia e da Rádio), com estado e hora; sem pauta, a edição sai sem elas, como antes. */
    const P = root.DiarioPauta, pauta = P?.atual?.() || null;
    const cotacoes = pauta && pauta.dia === hoje ? P.cotacoesJornal(8) : [];
    return {
      dia: hoje, edicao, nome,
      gerado: st.mesa?.atualizadoEm || new Date().toISOString(),
      manchete: toMat(itens[0]), em_poucas_linhas: emPoucas, materias: materiasItens.map(toMat), agenda: ag, fonte_cloudflare: true,
      ...(cotacoes.length ? { cotacoes, pauta: { versao: pauta.versao, gerado: pauta.gerado } } : {}),
    };
  }

  function resumoBulletsEditorial(todos, tipo) {
    const lista = [];
    if (tipo === 'bomdia') {
      const top = todos.filter(it => (it.nota | 0) >= 70).slice(0, 4);
      top.forEach(it => lista.push(fmtTit(it.ia?.titulo_pt || it.titulo)));
      if (!lista.length) lista.push('Resumo de abertura, juros, ADRs e o que vigiar no pregão.');
    } else if (tipo === 'fechamento') {
      const top = todos.filter(it => /ibov|d[oó]lar|fech|juro|di |b3/i.test((it.titulo || '') + ' ' + (it.ativos || []).join(' '))).slice(0, 3);
      top.forEach(it => lista.push(fmtTit(it.ia?.titulo_pt || it.titulo)));
      if (!lista.length) lista.push('Balanço do último pregão, volume financeiro e maiores altas/baixas.');
    } else {
      const top = todos.slice(0, 4);
      top.forEach(it => lista.push((it.fonte ? esc(it.fonte) + ': ' : '') + esc(fmtTit(it.ia?.titulo_pt || it.titulo))));
      if (!lista.length) lista.push('Destaques da imprensa nacional, internacional e estudos técnicos.');
      return lista.map(t => `<li>${t}</li>`).join('');
    }
    return lista.map(t => `<li>${esc(t)}</li>`).join('');
  }

  function blocoDrawerDesktop(todos, cart, fds) {
    if (!st.ntDrawer) return '';
    let titulo = 'Leitura Completa';
    let corpo = '';
    if (st.ntDrawer === 'bomdia' || st.ntDrawer === 'fechamento') {
      titulo = st.ntDrawer === 'bomdia' ? 'Bom Dia Mercado' : 'Fechamento do Pregão';
      root.DiarioResearchTeses?.carregarDadosBomDia?.(false);
      corpo = typeof jrRenderEstudio === 'function'
        ? `<div class="mtv-jr-inline" id="mtv-estudio-inline">${jrRenderEstudio(st.ntDrawer)}</div>`
        : '<p class="sm mut">Carregando estúdio editorial…</p>';
    } else if (st.ntDrawer === 'jornal') {
      titulo = 'Jornal do Pregão';
      const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
      const edVivo = gerarEdicaoJornal();
      if (edVivo && typeof JRN !== 'undefined' && (!JRN.v || JRN.v.dia < hoje || (JRN.v.fonte_cloudflare && edVivo.pauta && !JRN.v.pauta))) JRN.v = edVivo; /* v1815: a reserva ganha as cotações da pauta quando ela chega */
      corpo = typeof jrCorpo === 'function'
        ? `<div class="mtv-jr-inline">${jrCorpo()}</div>`
        : '<p class="sm mut">Carregando edição de hoje do Jornal do Pregão…</p>';
    } else if (st.ntDrawer === 'revista') {
      titulo = fds ? '✦ Revista de Fim de Semana' : 'Revista Técnica';
      corpo = typeof root.RevistaTecnica?.shell === 'function'
        ? `<div class="mtv-jr-inline mtv-rv-inline">${root.RevistaTecnica.shell()}</div>`
        : '<p class="sm mut">Carregando Revista Técnica…</p>';
    } else if (String(st.ntDrawer).startsWith('item:')) {
      const id = String(st.ntDrawer).slice(5);
      const it = todos.find(x => String(x.id) === id);
      if (it) {
        titulo = fmtTit(it.ia?.titulo_pt || it.titulo);
        corpo = card(it, true, cart, true);
      }
    }
    return `<div class="mtv-drawer-bg" data-mtv-drawer-x="1"></div>
<aside class="mtv-drawer" role="dialog" aria-label="${esc(titulo)}">
  <div class="mtv-drawer-hd">
    <b>${esc(titulo)}</b>
    <div class="mtv-drawer-acts">
      <button type="button" class="mtv-ic${st.falando ? ' on' : ''}" data-mtv-audio="1">${st.falando ? SVG_STOP : SVG_SOM}<span>${st.falando ? 'Parar' : 'Ouvir'}</span></button>
      <button type="button" class="mtv-ic" data-mtv-drawer-x="1" aria-label="Fechar leitura">✕</button>
    </div>
  </div>
  <div class="mtv-drawer-bd">${corpo}</div>
</aside>`;
  }

  /* v1815: bloco "Fatos do dia" da pauta única (DiarioPauta) dentro das telas que já existem. Sem pauta, não aparece. */
  const pautaNt = () => g(() => root.DiarioPauta?.bloco?.({ areas: ['exterior', 'brasil', 'juros'], max: 10 }), '') || '';
  const pautaPulso = () => g(() => root.DiarioPauta?.bloco?.({ ids: ['es', 'nq', 'ewz', 'win', 'usdbrl', 'us10y'], manchete: false, titulo: 'Fatos do dia · bolsa e câmbio' }), '') || '';

  function blocoCentralNoticiasDesktop(ctx) {
    const { todos, filtrados, cart, dados, prox, nCart, nCvm, fds } = ctx;
    const empDrv = DRIVERS.find(x => x.id === 'emp');
    const cvmItens = empDrv ? todos.filter(it => casaDriver(it, empDrv)).slice(0, 6) : [];
    const cartItens = todos.filter(it => (it.ativos || []).some(a => cart.has(a))).slice(0, 6);
    const destaque = filtrados.find(it => it.id === st.aberto) || filtrados[0] || todos[0] || null;

    const colFeed = `<div class="mtv-dcard mtv-dcard-feed">
  <div class="mtv-dcard-hd">
    <b><span class="mtv-dot-vivo"></span> Ao Vivo · Mesa &amp; Wire (${filtrados.length})</b>
    <span class="mtv-dord" role="group" aria-label="Ordem das notícias"><button type="button" data-mtv-ordem="tempo" aria-pressed="${st.ntOrdem !== 'nota'}" class="${st.ntOrdem !== 'nota' ? 'on' : ''}">Recentes</button><button type="button" data-mtv-ordem="nota" aria-pressed="${st.ntOrdem === 'nota'}" class="${st.ntOrdem === 'nota' ? 'on' : ''}">Relevância</button><span class="sm mut">${st.mesa ? esc(hora(st.mesa.atualizadoEm)) : ''}</span></span>
  </div>
  ${(dados.length || prox.length) ? `<div class="mtv-dados mtv-dados-desk">${dados.map(e => { const s = surpresa(e); return `<div class="mtv-dado"><span class="mtv-pais">${esc(e.p)}</span> <b>${esc(e.t)}</b> <span class="num">${esc(e.atual)}</span>${s ? ` <span class="chip ${s.dif > 0 ? 'g' : s.dif < 0 ? 'r' : ''}">${esc(s.txt)}</span>` : ''}</div>`; }).join('')}${prox.map(e => `<div class="mtv-dado is-prox"><span class="mtv-pais">⏰ ${esc(hora(e.em))}</span> <b>${esc(e.p)} · ${esc(e.t)}</b></div>`).join('')}</div>` : ''}
  <div class="mtv-dfeed-list">
    ${!st.mesa && !filtrados.length ? '<p class="sm mut">Carregando a redação de notícias…</p>' : filtrados.length ? filtrados.slice(0, st.ntLimite || 60).map(it => card(it, st.aberto === it.id, cart, true)).join('') + (filtrados.length > (st.ntLimite || 60) ? `<button type="button" class="mtv-dmais" data-mtv-mais="1">Mostrar mais ${Math.min(60, filtrados.length - (st.ntLimite || 60))} notícias</button>` : '') : '<p class="sm mut">Nenhuma notícia encontrada para este filtro.</p>'}
  </div>
</div>`;

    const colEditorial = `<div class="mtv-dcol">
  ${pautaNt()}
  <div class="mtv-dcard">
    <div class="mtv-dcard-hd"><b>Bom Dia Mercado</b><span class="sm mut">Abertura</span></div>
    <ul class="mtv-dbullets">${resumoBulletsEditorial(todos, 'bomdia')}</ul>
    <button type="button" class="mtv-dlink" data-mtv-drawer="bomdia">Ler completo ›</button>
  </div>
  <div class="mtv-dcard">
    <div class="mtv-dcard-hd"><b>Jornal &amp; Revista</b><span class="sm mut">${fds ? '✦ Edição FDS' : 'Imprensa &amp; Estudos'}</span></div>
    <ul class="mtv-dbullets">${resumoBulletsEditorial(todos, 'jornal')}</ul>
    <div class="mtv-dlinks-row">
      <button type="button" class="mtv-dlink" data-mtv-drawer="jornal">Ler Jornal ›</button>
      <button type="button" class="mtv-dlink" data-mtv-drawer="revista">${fds ? '✦ Abrir Revista FDS ›' : 'Abrir Revista ›'}</button>
    </div>
  </div>
  <div class="mtv-dcard">
    <div class="mtv-dcard-hd"><b>Fechamento do Pregão</b><span class="sm mut">Resumo B3</span></div>
    <ul class="mtv-dbullets">${resumoBulletsEditorial(todos, 'fechamento')}</ul>
    <button type="button" class="mtv-dlink" data-mtv-drawer="fechamento">Ler completo ›</button>
  </div>
</div>`;

    const impactoHtml = destaque
      ? `<div class="mtv-dimp-tit">${esc(fmtTit(destaque.ia?.titulo_pt || destaque.titulo))}</div>
         <p class="mtv-dimp-txt">${esc(destaque.ia?.resumo || destaque.resumo || 'Toque em qualquer manchete ao lado ou em + IA para detalhar o impacto nos ativos.')}</p>
         ${(destaque.ativos || []).length ? `<div class="mtv-dtks">${(destaque.ativos || []).slice(0, 6).map(a => `<button type="button" class="mtv-chip" data-mtv-tk="${esc(a)}">${esc(a)}</button>`).join('')}</div>` : ''}
         <div class="mtv-dlinks-row" style="margin-top:8px">
           <button type="button" class="mtv-dlink" data-mtv-drawer-item="${esc(destaque.id)}">Abrir detalhe ›</button>
           <button type="button" class="mtv-dlink" data-mtv-aurea="${esc(destaque.id)}">+ Analisar na IA ›</button>
         </div>`
      : '<p class="sm mut">Aguardando manchetes para cruzar impacto por ativo.</p>';

    const cvmHtml = cvmItens.length
      ? `<div class="mtv-dlist">${cvmItens.map(it => `<button type="button" class="mtv-drow" data-mtv-drawer-item="${esc(it.id)}"><span class="mtv-dtag">${esc((it.ativos && it.ativos[0]) || 'CVM')}</span><span class="mtv-drow-t"><b>${esc(fmtTit(it.ia?.titulo_pt || it.titulo))}</b><small>${esc(tempoRel(it.em || it.ts))} · ${esc(it.fonte || 'CVM')}</small></span></button>`).join('')}</div>`
      : '<p class="sm mut">Nenhum fato relevante recente no radar.</p>';

    const cartHtml = cartItens.length
      ? `<div class="mtv-dlist">${cartItens.map(it => `<button type="button" class="mtv-drow" data-mtv-drawer-item="${esc(it.id)}"><span class="mtv-dtag">${esc((it.ativos && it.ativos.find(a => cart.has(a))) || 'CAR')}</span><span class="mtv-drow-t"><b>${esc(fmtTit(it.ia?.titulo_pt || it.titulo))}</b><small>${esc(tempoRel(it.em || it.ts))}</small></span></button>`).join('')}</div>`
      : '<div class="mtv-dempty"><p class="sm mut">Nenhuma notícia recente citou ativos da sua Carteira Real.</p><button type="button" class="mtv-dlink" data-mtv-ir-tab="carteira">+ Ver ou adicionar ativos ›</button></div>';

    const colDireita = `<div class="mtv-dcol">
  <div class="mtv-dcard">
    <div class="mtv-dcard-hd"><b>Impacto por Acontecimento e Ativo</b><span class="sm mut">Por que importa</span></div>
    ${impactoHtml}
  </div>
  <div class="mtv-dcard">
    <div class="mtv-dcard-hd"><b>CVM · Fatos Relevantes (${nCvm})</b></div>
    ${cvmHtml}
  </div>
  <div class="mtv-dcard">
    <div class="mtv-dcard-hd"><b>Sua Carteira (${nCart})</b></div>
    ${cartHtml}
  </div>
</div>`;

    return `<div class="mtv-desk-grid" aria-label="Central de Notícias Unificada">${colFeed}${colEditorial}${colDireita}</div>${blocoDrawerDesktop(todos, cart, fds)}`;
  }

  function blocoCentralNoticias() {
    // v1647: Wire e CVM saíram do submenu: o Wire entrou na lista Ao Vivo e o CVM virou filtro ao lado de Commodities.
    if (st.ntModo === 'wire' || st.ntModo === 'cvm') { if (st.ntModo === 'cvm') st.ntDriver = 'emp'; st.ntModo = 'mesa'; }
    const todos = todosItens();
    const cart = meusAtivos();
    const dados = dadosHoje();
    const prox = agendaAgora();
    const q = sem(st.ntBusca);

    const drvObj = DRIVERS.find(x => x.id === st.ntDriver) || null;
    const filtrados = todos.filter(it => {
      if (st.ntModo === 'carteira' && !(it.ativos || []).some(a => cart.has(a))) return false;
      if (drvObj && !casaDriver(it, drvObj)) return false;
      if (st.ntFiltro === 'crit' && (it.nota | 0) < 75) return false;
      if (st.ntFiltro === 'forte' && !it.reacao?.forte) return false;
      if (st.ntFiltro === 'vivo' && !it.aoVivo) return false;
      if (st.ntTicker && !(it.ativos || []).some(a => String(a || '').toUpperCase() === st.ntTicker)) return false;
      if (q && !sem((it.ia?.titulo_pt || '') + ' ' + it.titulo + ' ' + (it.ia?.resumo || '') + ' ' + (it.ativos || []).join(' ')).includes(q)) return false;
      return true;
    });

    const nCart = todos.filter(it => (it.ativos || []).some(a => cart.has(a))).length;
    const nCvm = todos.filter(it => casaDriver(it, DRIVERS.find(x => x.id === 'emp'))).length;
    const pulso = todos.length ? pulsoRedacao(todos) : null;
    const vivoChips = mercadoVivoChips();
    const quentesChips = topTickers(todos).map(([tk, n]) => `<button type="button" class="mtv-chip${st.ntTicker === tk ? ' on' : ''}" data-mtv-ftk="${esc(tk)}">${esc(tk)} <b>${n}</b></button>`).join('');

    const fds = (() => {
      try {
        const wd = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short' }).format(new Date());
        return wd === 'Sat' || wd === 'Sun';
      } catch { return false; }
    })();
    const modos = [
      ['mesa', `Mesa (${todos.length})`],
      ['jornal', 'Jornal'],
      ['revista', fds ? '✦ Revista FDS' : 'Revista'],
      ['bomdia', 'Bom Dia'],
      ['fechamento', 'Fechamento'],
      ['carteira', `Carteira (${nCart})`],
    ];

    const ehFeed = ['mesa', 'carteira'].includes(st.ntModo);
    let corpoHtml = '';
    if (st.ntModo === 'revista') {
      corpoHtml = typeof root.RevistaTecnica?.shell === 'function'
        ? `<div class="mtv-jr-inline mtv-rv-inline">${root.RevistaTecnica.shell()}</div>`
        : '<p class="sm mut">Carregando Revista de Fim de Semana…</p>';
    } else if (st.ntModo === 'jornal') {
      const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
      const edVivo = gerarEdicaoJornal();
      if (edVivo && typeof JRN !== 'undefined' && (!JRN.v || JRN.v.dia < hoje || (JRN.v.fonte_cloudflare && edVivo.pauta && !JRN.v.pauta))) JRN.v = edVivo; /* v1815: a reserva ganha as cotações da pauta quando ela chega */
      const bannerFds = fds
        ? '<div class="card" style="margin-bottom:10px;border-color:rgba(245,158,11,.38);background:linear-gradient(135deg,rgba(245,158,11,.12),rgb(var(--gf-nv3,15 23 42)/0.4))"><div class="top"><div><b>✦ Revista de Fim de Semana</b><p class="sm mut" style="margin:2px 0 0">Estudos técnicos, cenários para a abertura e PDF completo.</p></div><button type="button" class="btn s" data-mtv-modo="revista">Abrir Revista</button></div></div>'
        : '';
      corpoHtml = typeof jrCorpo === 'function'
        ? `${bannerFds}<div class="mtv-jr-inline">${jrCorpo()}</div>`
        : `${bannerFds}<p class="sm mut">Carregando edição de hoje do Jornal do Pregão…</p>`;
    } else if (st.ntModo === 'bomdia' || st.ntModo === 'fechamento') {
      root.DiarioResearchTeses?.carregarDadosBomDia?.(false);
      corpoHtml = typeof jrRenderEstudio === 'function'
        ? `<div class="mtv-jr-inline" id="mtv-estudio-inline">${jrRenderEstudio(st.ntModo)}</div>`
        : '<p class="sm mut">Carregando estúdio editorial…</p>';
    } else if (!st.mesa && !filtrados.length) {
      corpoHtml = '<p class="sm mut">Carregando a redação de notícias…</p>';
    } else if (filtrados.length) {
      corpoHtml = filtrados.slice(0, st.ntLimite || 60).map(it => card(it, st.aberto === it.id, cart, true)).join('') + (filtrados.length > (st.ntLimite || 60) ? `<button type="button" class="mtv-dmais" data-mtv-mais="1">Mostrar mais ${Math.min(60, filtrados.length - (st.ntLimite || 60))} notícias</button>` : '');
    } else {
      corpoHtml = `<p class="sm mut">${st.ntModo === 'carteira' ? 'Nenhuma notícia recente citou diretamente os ativos da sua Carteira Real.' : 'Nenhuma notícia encontrada para este filtro.'}</p>`;
    }

    const driversChips = DRIVERS.map(d => {
      const n = todos.filter(it => casaDriver(it, d)).length;
      // v1647: o CVM fica sempre à vista, logo depois de Commodities (antes era uma aba do submenu).
      if (d.id === 'emp') return `<button type="button" class="mtv-chip${st.ntDriver === d.id ? ' on' : ''}" data-mtv-drv="emp" title="Fatos relevantes, balanços e comunicados (CVM e SEC)">CVM <b>${n}</b></button>`;
      if (!n) return '';
      return `<button type="button" class="mtv-chip${st.ntDriver === d.id ? ' on' : ''}" data-mtv-drv="${d.id}">${esc(d.rot)} <b>${n}</b></button>`;
    }).filter(Boolean).join('');

    return `<section class="card mtv-mesa mtv-hub" id="mtv-hub">
<div class="mtv-hd1">
  <div class="mtv-hd1-t"><b>Central de Notícias</b>${st.mesa ? `<span>${esc(hora(st.mesa.atualizadoEm))}</span>` : ''}</div>
  <div class="mtv-tools">
    <button type="button" class="mtv-ic${st.falando ? ' on' : ''}" data-mtv-audio="1" title="Ouvir boletim em voz alta">${st.falando ? SVG_STOP : SVG_SOM}<span>${st.falando ? 'Parar' : 'Ouvir'}</span></button>
    <select class="mtv-corte" data-mtv-corte="1" aria-label="Sensibilidade de alertas" title="Nota mínima para alertas">
      ${[55, 60, 75].map(v => `<option value="${v}"${st.corte === v ? ' selected' : ''}>≥${v}</option>`).join('')}
    </select>
    <button type="button" class="mtv-ic" data-mtv-rf="1" title="Atualizar agora">${st.carregando ? '…' : '↻'}</button>
  </div>
</div>
<div class="mtv-modos" role="tablist" aria-label="Seções de Notícias">${modos.map(([id, rot]) => `<button type="button" role="tab" aria-selected="${st.ntModo === id}" class="${st.ntModo === id ? 'on' : ''}" data-mtv-modo="${id}">${rot}</button>`).join('')}</div>
${ehFeed && st.pendNovas > 0 ? `<button type="button" class="mtv-novas-pill" data-mtv-aplicar-novas="1">↑ ${st.pendNovas} nova${st.pendNovas > 1 ? 's notícias' : ' notícia'} — tocar para atualizar</button>` : ''}
${ehFeed && pulso ? `<div class="mtv-pulso" aria-label="Pulso da redação"><span class="g">▲ ${pulso.pos}%</span><span class="mut">● ${pulso.neu}%</span><span class="r">▼ ${pulso.neg}%</span>${vivoChips}${chipPulsoNoticias()}<button type="button" class="mtv-s10-btn${st.sinteseOn ? ' on' : ''}" data-mtv-sintese="1">⚡ 10s</button></div>` : ''}
${ehFeed ? sintese10sHtml(todos, dados, cart, pulso) : ''}
${ehFeed ? `<div class="mtv-strip">
  <button type="button" class="mtv-chip${st.ntBuscaOn || st.ntBusca ? ' on' : ''}" data-mtv-busca-tog="1" aria-label="Buscar">${SVG_LUPA}</button>
  <button type="button" class="mtv-chip${st.ntFiltro === 'crit' ? ' on' : ''}" data-mtv-flt="crit">🔴 ≥75</button>
  <button type="button" class="mtv-chip${st.ntFiltro === 'forte' ? ' on' : ''}" data-mtv-flt="forte">⚡ Reação</button>
  <button type="button" class="mtv-chip${st.ntFiltro === 'vivo' ? ' on' : ''}" data-mtv-flt="vivo">🎙 Vivo</button>
  ${quentesChips}
  ${driversChips}
</div>` : ''}
${ehFeed && (st.ntBuscaOn || st.ntBusca) ? `<div class="mtv-fbar"><input type="search" class="mtv-busca" data-mtv-busca="1" value="${esc(st.ntBusca)}" placeholder="Buscar ticker, Copom, Payroll, Trabuco…" autocomplete="off">${st.ntBusca ? '<button type="button" data-mtv-busca-clr="1">✕</button>' : ''}</div>` : ''}
<div class="mtv-mob-body">
${['mesa', 'carteira', 'jornal', 'bomdia', 'fechamento'].includes(st.ntModo) ? pautaNt() : ''}
${ehFeed && (dados.length || prox.length) ? `<div class="mtv-dados">${dados.map(e => { const s = surpresa(e); return `<div class="mtv-dado"><span class="mtv-pais">${esc(e.p)}</span> <b>${esc(e.t)}</b> <span class="num">${esc(e.atual)}</span>${e.proj ? ` <span class="sm mut">proj. ${esc(e.proj)}</span>` : ''}${e.ant ? ` <span class="sm mut">ant. ${esc(e.ant)}</span>` : ''}${s ? ` <span class="chip ${s.dif > 0 ? 'g' : s.dif < 0 ? 'r' : ''}">${esc(s.txt)}</span>` : ''} <span class="sm mut">${esc(hora(e.em))}</span></div>`; }).join('')}${prox.map(e => `<div class="mtv-dado is-prox"><span class="mtv-pais">⏰ ${esc(hora(e.em))}</span> <b>${esc(e.p)} · ${esc(e.t)}</b>${e.proj ? ` <span class="sm mut">proj. ${esc(e.proj)}</span>` : ''}</div>`).join('')}</div>` : ''}
${corpoHtml}
${ehFeed ? linhaDoTempo() : ''}
</div>
${blocoCentralNoticiasDesktop({ todos, filtrados, cart, dados, prox, nCart, nCvm, fds })}
</section>`;
  }

  /* ---------- TV + Mini-Player Flutuante Persistente ---------- */
  function urlCanal(c, comSom) {
    const mute = comSom ? '0' : '1';
    const ov = st.overrides[c.id];
    const vid = c.vid || (ov ? extrairYoutubeId(ov) : '');
    if (vid) return 'https://www.youtube.com/embed/' + encodeURIComponent(vid) + '?autoplay=1&mute=' + mute + '&playsinline=1&rel=0';
    return c.canal ? 'https://www.youtube.com/embed/live_stream?channel=' + encodeURIComponent(c.canal) + '&autoplay=1&mute=' + mute + '&playsinline=1&rel=0' : '';
  }
  function urlCanalBase(c) { return urlCanal(c, false); } // mantém contrato 'autoplay=1&mute=1&playsinline=1'
  void urlCanalBase;

  function pintaDock() {
    let dock = doc.getElementById('mtv-dock');
    if (!st.dock) { if (dock) dock.remove(); st.dockKey = ''; return; }
    const c = canalAtivo();
    const src = urlCanal(c, true);
    if (!src) { st.dock = false; if (dock) dock.remove(); st.dockKey = ''; return; }
    if (!dock) {
      dock = doc.createElement('aside');
      dock.id = 'mtv-dock';
      dock.className = 'mtv-dock';
      dock.setAttribute('aria-label', 'TV de Mercado em mini-tela');
      dock.setAttribute('data-noclaro', '1');
      doc.body.appendChild(dock);
    }
    dock.classList.toggle('is-min', !!st.dockMin);
    const key = c.id + '|' + src;
    if (st.dockKey !== key || !dock.querySelector('iframe')) {
      st.dockKey = key;
      dock.innerHTML = `<div class="mtv-dock-hd"><b class="mtv-vivo">AO VIVO</b><span class="mtv-dock-nm">${esc(c.nome)}</span><button type="button" data-mtv-dock-min="1" title="Minimizar ou expandir">${st.dockMin ? '⤢' : '▬'}</button><button type="button" data-mtv-dock-off="1" title="Fechar mini-tela">✕</button></div><div class="mtv-dock-vid"><iframe src="${esc(src)}" title="${esc(c.nome)} ao vivo" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`;
    } else {
      const btn = dock.querySelector('[data-mtv-dock-min]');
      if (btn) btn.textContent = st.dockMin ? '⤢' : '▬';
    }
  }

  /* v1805: "AO VIVO" da Mesa também pega cobertura minuto a minuto (live blog do Guardian: "Kering shares… – business live").
     A legenda "Fala/coletiva" só sai quando o título fala de discurso, coletiva, entrevista ou depoimento. */
  const FALA_V1805 = /\b(fala|falou|discursa|discurso|coletiva|entrevista|depoimento|audiencia|sabatina|pronunciamento|speech|speaks|spoke|press conference|testimony|testifies|remarks)\b/;
  const LIVEBLOG_V1805 = /\b(business live|live blog|live updates?|as it happened|markets live|minuto a minuto|acompanhe)\b/;
  const ehFalaV1805 = (x) => { const t = sem((x?.titulo || '') + ' ' + (x?.ia?.titulo_pt || '')); return FALA_V1805.test(t) && !LIVEBLOG_V1805.test(t); };
  function blocoTV() {
    const canais = listaCanais(), c = canalAtivo(), agora = agendaAgora();
    const vivo = (st.mesa?.itens || []).find(x => x.aoVivo && ehFalaV1805(x) && Date.now() - Date.parse(x.ultima) < 3 * 3600000);
    const faixa = (st.mesa?.itens || []).filter(x => x.nota >= 50).slice(0, 6).map(x => esc(fmtTit(x.ia?.titulo_pt || x.titulo))).join('   •   ');
    const tocar = st.tocando || !celular();
    const src = urlCanal(c, st.comSom);
    const mostrarForm = st.editando || !src;
    const linkVal = c.url || st.overrides[c.id] || '';
    const linkBar = mostrarForm
      ? `<form class="mtv-linkbar" data-mtv-linkform="1"><input type="text" name="nome" value="${esc(c.custom ? c.nome : '')}" placeholder="Nome (ex.: Bloomberg)" class="mtv-lnm" autocomplete="off"><input type="url" name="yt" value="${esc(linkVal)}" placeholder="Cole o link do YouTube para salvar no app…" autocomplete="off" spellcheck="false"><button type="submit">💾 Salvar e abrir</button></form>${st.linkErr ? `<p class="sm r" style="margin:4px 0 0">${esc(st.linkErr)}</p>` : ''}`
      : '';
    const tvMin = (() => { try { return localStorage.getItem('diario:tv:min') === '1'; } catch { return false; } })();
    return `<section class="card mtv-tv${tvMin ? ' is-min' : ''}" id="mtv-tv" aria-label="TV de Mercado ao vivo">
<div class="mtv-tvtopo"><b class="mtv-vivo">AO VIVO</b> <b>TV de Mercado</b>
<div class="mtv-canais" role="group" aria-label="Canais de TV">${canais.map(x => `<button type="button" data-mtv-canal="${esc(x.id)}" aria-pressed="${x.id === c.id}"${x.id === c.id ? ' class="on"' : ''}>${esc(x.nome)}${x.custom ? `<i class="mtv-delc" data-mtv-delc="${esc(x.id)}" title="Remover canal">×</i>` : ''}</button>`).join('')}<button type="button" class="mtv-addc${st.editando ? ' on' : ''}" data-mtv-edit="1" title="Salvar link permanente neste canal ou criar novo">＋ Salvar link</button>${src ? `<button type="button" class="mtv-pipb${st.dock ? ' on' : ''}" data-mtv-dock="1" title="Continuar assistindo com som enquanto navega pelo app">${st.dock ? '📌 Na mini-tela' : '📌 Mini-tela'}</button>` : ''}<button type="button" class="mtv-addc" data-mtv-tv-min="1" title="${tvMin ? 'Expandir player' : 'Recolher TV para economizar tela'}">${tvMin ? '▸ Abrir' : '▾ Recolher'}</button></div></div>
${agora.length ? `<div class="mtv-noar"><b>Agora/próximo:</b> ${agora.map(e => `${esc(hora(e.em))} ${esc(e.p)} · ${esc(e.t)}`).join(' · ')}</div>` : ''}
${vivo ? `<div class="mtv-noar"><b>Fala/coletiva:</b> ${esc(fmtTit(vivo.ia?.titulo_pt || vivo.titulo))}</div>` : ''}
${linkBar}
<div class="mtv-tela">${st.dock ? `<div class="mtv-play"><b>📺 ${esc(c.nome)} tocando na mini-tela</b><span>Continue navegando nas abas — o vídeo e o som continuam ativos.</span><button type="button" class="mtv-act pri" data-mtv-dock-off="1" style="margin-top:6px">Trazer de volta para cá</button></div>` : (src ? (tocar ? `<iframe src="${esc(src)}" title="${esc(c.nome)} ao vivo" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" loading="lazy"></iframe>` : `<button type="button" class="mtv-play" data-mtv-play="1">▶ Assistir ${esc(c.nome)} com som <span>(abre em mini-tela flutuante · continua falando ao trocar de aba)</span></button>`) : `<div class="mtv-play"><span>Cole o link da live acima e toque em <b>Salvar e abrir</b> — fica salvo no app.</span></div>`)}</div>
${faixa ? `<div class="mtv-faixa" aria-label="Manchetes"><div>${faixa}</div></div>` : ''}</section>`;
  }

  /* ---------- montagem ---------- */
  const tabAtual = () => g(() => tab, '');
  function pinta() {
    pintaDock();
    const app = doc.querySelector('#app:not(.v503-fantasma)') || doc.getElementById('app'); if (!app) return;

    // 1) Início — TV de Mercado + Mais importantes agora logo abaixo das Cotações
    if (tabAtual() === 'home') {
      const split = app.querySelector('.v829-home > .v829-split');
      const host = split ? split.parentElement : app.querySelector('.dt395-native-home');
      if (!host) return;
      let wrap = doc.getElementById('mtv-inicio');
      if (!wrap) { wrap = doc.createElement('div'); wrap.id = 'mtv-inicio'; wrap.className = 'mtv-inicio'; }
      if (split) { if (wrap.nextElementSibling !== split) split.before(wrap); }
      else if (wrap.parentElement !== host) host.prepend(wrap);
      if (!wrap.querySelector(':scope > .mtv-tvslot')) wrap.innerHTML = '<div class="mtv-tvslot"></div><div class="mtv-mesaslot"></div>';
      const tv = blocoTV(), tela = (/<div class="mtv-tela">([\s\S]*?)<\/div>\n/.exec(tv) || [])[1] || '';
      const slotTv = wrap.querySelector('.mtv-tvslot');
      if (slotTv.dataset.tela !== tela) { slotTv.dataset.tela = tela; slotTv.dataset.h = tv; slotTv.innerHTML = tv; }
      else if (slotTv.dataset.h !== tv) {
        slotTv.dataset.h = tv; const tmp = doc.createElement('div'); tmp.innerHTML = tv;
        const velho = slotTv.querySelector('.mtv-tela'), novo = tmp.querySelector('.mtv-tela');
        if (velho && novo) novo.replaceWith(velho);
        slotTv.replaceChildren(...tmp.childNodes);
      }
      const slotMesa = wrap.querySelector('.mtv-mesaslot'), mesa = blocoMesa(3, 'Mais importantes agora');
      if (slotMesa.dataset.h !== mesa) { slotMesa.dataset.h = mesa; slotMesa.innerHTML = mesa; }
      const phHtml = blocoPulsoHome();
      let ph = doc.getElementById('mtv-pulso-home');
      if (phHtml) {
        if (!ph) { ph = doc.createElement('div'); ph.id = 'mtv-pulso-home'; }
        if (ph.nextElementSibling !== wrap) wrap.before(ph);
        if (ph.dataset.h !== phHtml) { ph.dataset.h = phHtml; ph.innerHTML = phHtml; }
      } else ph?.remove();
      // v1693: as duas próximas decisões de juros, logo acima do Pulso
      const bcH = root.DiarioBancosCentrais?.resumo?.() || ''; let bcE = doc.getElementById('mtv-bcs');
      if (bcH) { if (!bcE) { bcE = doc.createElement('div'); bcE.id = 'mtv-bcs'; } const anc = doc.getElementById('mtv-pulso-home') || wrap; if (bcE.nextElementSibling !== anc) anc.before(bcE); if (bcE.dataset.h !== bcH) { bcE.dataset.h = bcH; bcE.innerHTML = bcH; } } else bcE?.remove();
      carrega(false);
    } else doc.getElementById('mtv-inicio')?.remove();
    if (tabAtual() !== 'home') doc.getElementById('mtv-bcs')?.remove();
    if (tabAtual() === 'dia' && !app.classList.contains('org-hist')) { // v1723: em Trades › Histórico o Pulso empurrava as abas para baixo
      const diaHost = app.querySelector('.v4-page') || app;
      const phHtml = blocoPulsoHome();
      let ph = doc.getElementById('mtv-pulso-home');
      if (phHtml && diaHost) {
        if (!ph) { ph = doc.createElement('div'); ph.id = 'mtv-pulso-home'; }
        if (ph.parentElement !== diaHost || diaHost.firstElementChild !== ph) diaHost.prepend(ph);
        if (ph.dataset.h !== phHtml) { ph.dataset.h = phHtml; ph.innerHTML = phHtml; }
      } else ph?.remove();
      carrega(false);
    } else if (tabAtual() !== 'home') doc.getElementById('mtv-pulso-home')?.remove();

    // 2) Mercado > Notícias — Central Editorial Única (oculta a barra redundante .m406-section-switch via classe no body)
    const emNt = tabAtual() === 'mercado' && g(() => MKT.tab, '') === 'nt';
    doc.body?.classList.toggle('mtv-nt-active', !!emNt);
    // v1815: um pedido da pauta por abertura de Notícias ou do Pulso (a DiarioNuvem segura com o mercado fechado).
    const emPulsoTela = tabAtual() === 'mercado' && ['lab', 'saz', 'se', 'sazus'].includes(g(() => MKT.tab, ''));
    const PA = root.DiarioPauta;
    if (PA) { if (emNt) PA.abrir('mercado:nt'); else PA.fechar('mercado:nt'); if (emPulsoTela) PA.abrir('mercado:pulso'); else PA.fechar('mercado:pulso'); }
    if (emNt) {
      // v1467: quem pediu o Jornal (Radar da Mesa, menus, aviso) chega na aba Jornal da Central.
      const pedido = root.__dtNtModo;
      if (pedido) { root.__dtNtModo = ''; if (pedido === 'jornal') st.ntModo = 'jornal'; }
      const mkCard = app.querySelector('#mknews')?.closest('.card, .v4-card');
      const alvo = mkCard || app.querySelector('.m406-content-host') || app.querySelector('.m406-section-switch');
      if (!alvo) return;
      let box = doc.getElementById('mtv-nt');
      if (!box) { box = doc.createElement('div'); box.id = 'mtv-nt'; }
      if (mkCard) { if (box.nextElementSibling !== mkCard) mkCard.before(box); }
      else if (!box.isConnected || box.parentElement !== alvo.parentElement) alvo.after(box);
      const html = blocoCentralNoticias();
      const focusedBusca = doc.activeElement?.matches?.('[data-mtv-busca]');
      if (box.dataset.h !== html && !focusedBusca) { box.dataset.h = html; box.innerHTML = html; }
      const showWire = st.ntModo === 'wire';
      if (mkCard) mkCard.style.display = showWire ? '' : 'none';
      const pulse = doc.getElementById('dt968-nt-pulse');
      if (pulse) pulse.style.display = showWire ? '' : 'none';
      const ntHead = doc.getElementById('dt968-nt-head');
      if (ntHead) ntHead.style.display = showWire ? '' : 'none';
      const ntSearch = doc.getElementById('dt968-nt-search');
      if (ntSearch) ntSearch.style.display = showWire ? '' : 'none';
      carrega(false);
    } else {
      doc.getElementById('mtv-nt')?.remove();
    }

    // 3) Mercado > Agenda — sub-abas [📅 Econômica | 📊 Balanços da B3 | 📆 Vencimentos B3] (preservando 100% o layout nativo da Agenda Econômica)
    if (tabAtual() === 'mercado' && g(() => MKT.tab, '') === 'ag') {
      const mktWrap = app.querySelector('.dt395-native-mercado') || app.querySelector('.v4-page') || app;
      const head = mktWrap.querySelector(':scope > .m403-section-header') || mktWrap.querySelector('nav.m403-primary-tabs');
      if (!head || !head.parentElement) return;
      const parent = head.parentElement;
      let bar = doc.getElementById('mtv-agbar');
      if (!bar) { bar = doc.createElement('div'); bar.id = 'mtv-agbar'; bar.className = 'mtv-agbar'; }
      let hostExtra = doc.getElementById('mtv-ag-extra');
      if (!hostExtra) { hostExtra = doc.createElement('div'); hostExtra.id = 'mtv-ag-extra'; }
      if (head.nextElementSibling !== bar) head.after(bar);
      if (bar.nextElementSibling !== hostExtra) bar.after(hostExtra);

      const agAbas = [['econ', '📅 Econômica'], ['bcs', '🏦 Bancos centrais'], ['prov', '💰 Proventos'], ['dados', '🧠 Saiu o dado'], ['balancos', '📊 Balanços B3'], ['venc', '📆 Vencimentos B3']];
      const bHtml = `<div class="mtv-modos" role="tablist" aria-label="Seções da Agenda">${agAbas.map(([id, rot]) => `<button type="button" role="tab" aria-selected="${st.agModo === id}" class="${st.agModo === id ? 'on' : ''}" data-mtv-ag="${id}">${rot}</button>`).join('')}</div>`;
      if (bar.dataset.h !== bHtml) { const x0 = bar.firstElementChild?.scrollLeft || 0; bar.dataset.h = bHtml; bar.innerHTML = bHtml; if (bar.firstElementChild) bar.firstElementChild.scrollLeft = x0; }

      const showEcon = st.agModo === 'econ';
      doc.body.classList.toggle('mtv-ag-sub', !showEcon);
      let afterHost = false;
      for (const ch of [...parent.children]) {
        if (ch === hostExtra) { afterHost = true; continue; }
        if (!afterHost) continue;
        ch.style.display = showEcon ? '' : 'none';
      }

      if (showEcon) {
        // Placar compacto de Surpresas divulgadas (com ✦ IA) acima do layout nativo da Agenda Econômica
        const divul = dadosHoje().slice(0, 4);
        const sHtml = divul.length
          ? `<div class="mtv-ag-surp"><div class="mtv-ag-surp-hd"><b>Placar de surpresas</b><span>divulgados hoje</span></div><div class="mtv-ag-surp-ls">${divul.map((e, i) => {
              const s = surpresa(e);
              return `<div class="mtv-ag-surp-it"><div class="mtv-ag-surp-l"><span class="mtv-pais">${esc(e.p)}</span> <b>${esc(e.t)}</b> <span class="num">${esc(e.atual)}</span>${e.proj ? ` <span class="sm mut">proj. ${esc(e.proj)}</span>` : ''}${s ? ` <span class="mtv-rc ${s.dif > 0 ? 'g' : s.dif < 0 ? 'r' : ''}">${esc(s.txt)}</span>` : ''}</div><button type="button" class="mtv-eia" data-mtv-ag-ia="${i}" aria-label="Analisar indicador com Áurea">✦ IA</button></div>`;
            }).join('')}</div></div>`
          : '';
        hostExtra.hidden = !sHtml;
        if (hostExtra.dataset.h !== sHtml) { hostExtra.dataset.h = sHtml; hostExtra.innerHTML = sHtml; }
        carrega(false);
      } else if (st.agModo === 'balancos') {
        hostExtra.hidden = false;
        const cart = meusAtivos();
        const cb = root.DiarioConsensoBtc?.dados?.() || null;
        const meusBals = [];
        if (cart.size && cb) {
          for (const tk of cart) {
            const it = cb.consenso_br?.[tk] || cb.consenso_us?.[tk];
            if (it && (it.proxBalanco || it.epsSurpresaPct != null)) meusBals.push({ tk, prox: it.proxBalanco, eps: it.epsSurpresaPct, up: it.upsidePct });
          }
        }
        const radarCartHtml = meusBals.length
          ? `<div class="mtv-ag-surp"><div class="mtv-ag-surp-hd"><b>🛡 Balanços da sua Carteira Real</b><span>Consenso &amp; EPS</span></div><div class="mtv-ag-surp-ls">${meusBals.slice(0, 8).map(x => `<div class="mtv-ag-surp-it"><div class="mtv-ag-surp-l"><b class="mtv-mtk g">${esc(x.tk)}</b>${x.prox ? ` <span class="sm mut">próx. ${esc(x.prox.slice(5).split('-').reverse().join('/'))}</span>` : ''}${x.eps != null ? ` <span class="mtv-rc ${x.eps >= 0 ? 'g' : 'r'}">EPS ${x.eps >= 0 ? '+' : ''}${Number(x.eps).toFixed(1).replace('.', ',')}%</span>` : ''}${x.up != null ? ` <span class="mtv-rc ${x.up >= 0 ? 'g' : 'r'}">Alvo ${x.up >= 0 ? '+' : ''}${Number(x.up).toFixed(0)}%</span>` : ''}</div><button type="button" class="mtv-eia" data-mtv-tk="${esc(x.tk)}">Abrir</button></div>`).join('')}</div></div>`
          : '';
        const bKey = 'bal|' + meusBals.length;
        if (hostExtra.dataset.h !== bKey || !hostExtra.querySelector('#balbox')) {
          hostExtra.dataset.h = bKey;
          let htmlBal = '<div class="card"><p class="sm mut">Calendário de balanços indisponível.</p></div>';
          try { if (typeof balHtml === 'function') htmlBal = balHtml(); } catch {}
          hostExtra.innerHTML = (root.DiarioCalendarioEmpresas?.balancos?.() || '') + radarCartHtml + htmlBal; /* v1790: mês com os logos, Brasil e EUA */
          try { if (typeof balCarrega === 'function') balCarrega(); } catch {}
        }
      } else if (st.agModo === 'dados') {
        // v1316: alertas "Saiu o dado" (Worker /v1/dados-saiu) com a leitura do Schwartz e o placar
        hostExtra.hidden = false;
        const DS = root.DiarioDadosSaiu;
        const dHtml = DS ? DS.html() : '<div class="card"><p class="sm mut">Módulo de dados indisponível.</p></div>';
        if (hostExtra.dataset.h !== dHtml) { hostExtra.dataset.h = dHtml; hostExtra.innerHTML = dHtml; }
        if (DS) DS.carregar(false);
      } else if (st.agModo === 'prov') {
        // v1695: proventos confirmados pela B3 e data com estimada
        hostExtra.hidden = false;
        if (hostExtra.dataset.h !== 'prov' || !hostExtra.querySelector('[data-pv95]')) { hostExtra.dataset.h = 'prov'; hostExtra.innerHTML = root.DiarioProventos?.html?.() || '<div class="card"><p class="sm mut">Agenda indisponível.</p></div>'; }
      } else if (st.agModo === 'bcs') {
        // v1693: Fed Watch, Copom e os outros três bancos, com o placar do consenso
        hostExtra.hidden = false;
        if (hostExtra.dataset.h !== 'bcs' || !hostExtra.querySelector('[data-bc93]')) { hostExtra.dataset.h = 'bcs'; hostExtra.innerHTML = root.DiarioBancosCentrais?.html?.() || '<div class="card"><p class="sm mut">Quadro indisponível.</p></div>'; }
      } else if (st.agModo === 'venc') {
        hostExtra.hidden = false;
        const vHtml = blocoVencimentosB3();
        if (hostExtra.dataset.h !== vHtml) { hostExtra.dataset.h = vHtml; hostExtra.innerHTML = vHtml; }
      }
    } else {
      doc.body.classList.remove('mtv-ag-sub');
      doc.getElementById('mtv-agbar')?.remove();
      doc.getElementById('mtv-ag-extra')?.remove();
    }

    // 4) Mercado > Pulso — Veredito 5s + ✦ IA + Alertas de Medo & Ganância (Mobile + Desktop)
    const emPulso = tabAtual() === 'mercado' && ['lab', 'saz', 'se', 'sazus'].includes(g(() => MKT.tab, ''));
    if (emPulso) {
      const alvoP = app.querySelector('.sw9 > .sw9ks') || app.querySelector('.us-seasonality');
      if (alvoP) {
        let hero = doc.getElementById('mtv-pulso-hero');
        if (!hero) { hero = doc.createElement('div'); hero.id = 'mtv-pulso-hero'; }
        if (hero.nextElementSibling !== alvoP) alvoP.before(hero);
        const hHtml = blocoPulsoHero();
        if (hero.dataset.h !== hHtml) { hero.dataset.h = hHtml; hero.innerHTML = hHtml; }
      }
    } else {
      doc.getElementById('mtv-pulso-hero')?.remove();
    }

    // 5) Alerta cross-tab de Medo/Ganância Extremos em Carteiras e Trades (zero ruído em dias normais)
    const emCart = ['carteiras', 'trades', 'ops', 'swing', 'opc'].includes(tabAtual());
    const xHtml = emCart ? blocoPulsoAlerta() : '';
    let xBar = doc.getElementById('mtv-pulso-alerta');
    if (xHtml) {
      if (!xBar) { xBar = doc.createElement('div'); xBar.id = 'mtv-pulso-alerta'; }
      if (xBar.parentElement !== app || app.firstElementChild !== xBar) app.prepend(xBar);
      if (xBar.dataset.h !== xHtml) { xBar.dataset.h = xHtml; xBar.innerHTML = xHtml; }
    } else {
      xBar?.remove();
    }
  }

  function blocoVencimentosB3() {
    const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
    const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    const fmtD = d => (d && d.length >= 10 ? d.slice(8, 10) + '/' + d.slice(5, 7) : '—');
    const diffD = d => Math.round((Date.parse(d + 'T12:00:00Z') - Date.parse(hoje + 'T12:00:00Z')) / 864e5);
    const acoes = g(() => VENC.acoes, []);
    const ibov = g(() => VENC.ibov, []);
    const proxA = acoes.find(d => d >= hoje);
    const proxI = ibov.find(d => d >= hoje);
    const proxWin = ibov.find(d => d >= hoje && (+d.slice(5, 7) % 2 === 0));
    const dolFn = root.VencB3?.dolar;
    const proxWdo = (() => {
      if (!dolFn) return null;
      const y = +hoje.slice(0, 4), m = +hoje.slice(5, 7);
      for (let i = 0; i < 3; i++) {
        const dt = new Date(Date.UTC(y, m - 1 + i, 1));
        const ym = dt.toISOString().slice(0, 7);
        const d = dolFn(ym);
        if (d && d >= hoje) return d;
      }
      return null;
    })();
    const kpi = (rot, d) => {
      if (!d) return '';
      const r = diffD(d);
      const cls = r <= 1 ? 'r' : r <= 5 ? 'am' : 'mut';
      const lbl = r === 0 ? 'hoje' : r === 1 ? 'amanhã' : `em ${r}d`;
      return `<div class="mtv-vkpi"><span>${rot}</span><b>${fmtD(d)}</b><em class="${cls}">${lbl}</em></div>`;
    };
    const tabelaAno = ano => {
      const aL = acoes.filter(d => d.startsWith(ano));
      const iL = ibov.filter(d => d.startsWith(ano));
      if (!aL.length) return '';
      return `<div class="mtv-vano"><h4>Calendário B3 · ${ano}</h4><table class="mtv-vtab"><thead><tr><th>Mês</th><th>Ações</th><th>Ibov · WIN</th><th>WDO</th></tr></thead><tbody>${aL.map((s, idx) => {
        const r = iL[idx] || '';
        const ym = s.slice(0, 7);
        const wd = dolFn ? dolFn(ym) : '';
        const par = r && (+r.slice(5, 7) % 2 === 0);
        const pas = s < hoje && (!r || r < hoje);
        return `<tr${pas ? ' class="is-pas"' : ''}><td>${MESES[+s.slice(5, 7) - 1]}</td><td>${fmtD(s)}</td><td>${fmtD(r)}${par ? ' <i class="mtv-win">WIN</i>' : ''}</td><td>${fmtD(wd)}</td></tr>`;
      }).join('')}</tbody></table></div>`;
    };
    return `<section class="card mtv-venc-card">
<div class="mtv-hd1"><div class="mtv-hd1-t"><b>📆 Vencimentos Oficiais B3</b><span>2026–2027</span></div></div>
<div class="mtv-vgrid">${kpi('Opções Ações', proxA)}${kpi('Opções Ibov', proxI)}${kpi('Índice WIN', proxWin)}${kpi('Dólar WDO', proxWdo)}</div>
${tabelaAno('2026')}${tabelaAno('2027')}
<p class="sm mut" style="margin-top:8px">Fonte: B3 (já ajustado para feriados). Ações: 3ª sexta-feira · Ibovespa/WIN (meses pares): 4ª mais próxima do dia 15 · Dólar WDO: 1º dia útil.</p>
</section>`;
  }

  /* ---------- v1260: Pulso do Mercado — Veredito, Alertas Medo & Ganância e links entre abas ---------- */
  const PULSO_AL_KEY = 'diario:pulso:alertas';
  const PULSO_X_KEY = 'diario:pulso:alerta-disp';
  const pulsoAlertasOn = () => { try { return localStorage.getItem(PULSO_AL_KEY) !== '0'; } catch { return true; } };
  const hojeBr = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  const pulsoDispHoje = () => { try { return localStorage.getItem(PULSO_X_KEY) === hojeBr(); } catch { return false; } };

  function lerPulso() {
    let p = root.__pulsoSnap || null;
    if (!p) {
      try {
        const raw = JSON.parse(localStorage.getItem('diario:pulso:v1') || 'null');
        if (raw && raw.ts && Date.now() - raw.ts < 12 * 3600e3) p = raw;
      } catch {}
    }
    const sv = g(() => root.SENT?.v, null);
    if (sv) {
      p = Object.assign({}, p || {}, {
        b3: p?.b3 ?? (sv.br?.valor != null ? Math.round(sv.br.valor) : null),
        us: p?.us ?? (sv.us?.valor != null ? Math.round(sv.us.valor) : null),
        cr: p?.cr ?? (sv.cr?.valor != null ? Math.round(sv.cr.valor) : null),
      });
    }
    return p;
  }

  function analisarPulso(p) {
    if (!p) return null;
    /* v1748: o veredito é da bolsa (B3 e EUA) e diz quem acendeu. Cripto em extremo vira aviso à parte: antes, um 15 em cripto mandava ficar defensivo na B3.
       O texto só diz o que o índice mede; nada de fundo ou topo sem teste. */
    const extremos = [];
    const chk = (nome, v, onde = extremos) => {
      if (v == null || !isFinite(v)) return;
      if (v <= 25) onde.push({ nome, v, tipo: 'medo', cls: 'r', rot: `Medo Extremo (${nome} ${v})`, dica: 'o preço costuma andar mais, para os dois lados. Mão menor e stop definido. Não é sinal de fundo.' });
      else if (v >= 75) onde.push({ nome, v, tipo: 'ganancia', cls: 'am', rot: `Ganância Extrema (${nome} ${v})`, dica: 'otimismo muito acima do comum. Não entre só porque já subiu. Não é sinal de topo.' });
    };
    const cripto = [];
    chk('B3', p.b3); chk('EUA', p.us); chk('Cripto', p.cr, cripto);
    const quem = (tipo) => extremos.filter((x) => x.tipo === tipo).map((x) => (x.nome === 'B3' ? 'na B3' : 'nos EUA')).join(' e ');
    const temMedo = extremos.some(x => x.tipo === 'medo');
    const temGan = extremos.some(x => x.tipo === 'ganancia');
    const rg = p.regime || 'neutro';
    const volAlta = p.vol != null && p.vol >= 22;
    let badge = 'Neutro · Seletivo', cls = 'am', postura = volAlta
      ? 'Bolsa sem extremo, mas com volatilidade alta — mão menor, stop definido e só os melhores setups.'
      : 'Sem direção extrema — priorize setups A+, respeite os horários de maior liquidez e evite overtrading.';
    if (rg === 'risk-off' || temMedo) {
      badge = temMedo ? `Medo Extremo ${quem('medo')} · Defensivo` : 'Risk-Off · Defensivo';
      cls = 'r';
      postura = volAlta
        ? 'Aversão a risco com volatilidade alta — reduza o tamanho de mão, use stops objetivos e atenção a repiques violentos.'
        : 'Fluxo global defensivo — prefira operações seletivas, mão controlada e proteção de capital.';
    } else if (temGan) {
      badge = `Ganância Extrema ${quem('ganancia')} · Cautela`;
      cls = 'am';
      postura = 'Mercado esticado em euforia — favoreça realização parcial, trailing stop e evite entradas atrasadas.';
    } else if (rg === 'risk-on') {
      badge = 'Risk-On · Construtivo';
      cls = 'g';
      postura = 'Apetite a risco alinhado — cenário favorável a continuidade de tendência e rompimentos com volume.';
    }
    return { extremos, cripto: cripto[0] || null, badge, cls, postura, rg };
  }

  function chipPulsoNoticias() {
    const p = lerPulso(), an = analisarPulso(p);
    if (!p || !an) return '<button type="button" class="mtv-pchip" data-mtv-ir-pulso="1">⚡ Pulso</button>';
    const ext = an.extremos[0];
    if (ext) return `<button type="button" class="mtv-pchip ${ext.cls}" data-mtv-ir-pulso="1" title="Abrir Mercado → Pulso">⚠ ${esc(ext.nome)} ${ext.v}</button>`;
    const lbl = p.b3 != null ? `⚡ Pulso · B3 ${p.b3}` : `⚡ ${an.rg}`;
    return `<button type="button" class="mtv-pchip" data-mtv-ir-pulso="1" title="Abrir Mercado → Pulso">${esc(lbl)}</button>`;
  }

  /** v1747: a aula desta aba. Só aparece com a voz completa; se a lista de vozes chegar depois da tela, redesenha uma vez. */
  let aulaPulsoPedida = false;
  function botaoAulaPulso() {
    const V = root.DiarioVideoaula; if (!V?.liberada) return '';
    if (V.liberada('tela-pulso')) return '<button type="button" class="mtv-pbtn" data-videoaula="tela-pulso">▶ Entender esta tela</button>';
    if (!aulaPulsoPedida) { aulaPulsoPedida = true; Promise.resolve(V.indice?.()).then(() => { if (V.liberada('tela-pulso')) pinta(); }).catch(() => {}); }
    return '';
  }

  function blocoPulsoHero() {
    const p = lerPulso(), an = analisarPulso(p);
    const alOn = pulsoAlertasOn();
    const bdg = an ? `<span class="mtv-pbdg ${an.cls}">${esc(an.badge)}</span>` : '<span class="mtv-pbdg am">Carregando</span>';
    const txt = an ? an.postura : 'Consolidando Sentimento B3, Medo & Ganância EUA, Cripto e Regime global…';
    const alertasHtml = alOn && an?.extremos?.length
      ? an.extremos.map(x => `<div class="mtv-palerta ${x.cls}"><b>⚠ Alerta · ${esc(x.rot)}</b><span>${esc(x.dica)}</span></div>`).join('')
      : '';
    const criptoHtml = alOn && an?.cripto
      ? `<div class="mtv-palerta am"><b>Cripto à parte · ${esc(an.cripto.rot)}</b><span>vale para Bitcoin e Ethereum. Não entra no veredito da bolsa.</span></div>`
      : '';
    return `<section class="mtv-phero" aria-label="Veredito do Pulso">
<div class="mtv-phero-top">
  <div class="mtv-phero-l">
    <div class="mtv-phero-hd"><b>⚡ Veredito do Pulso</b>${bdg}</div>
    <p class="mtv-phero-txt">${esc(txt)}</p>
  </div>
  <div class="mtv-phero-acts">
    ${botaoAulaPulso()}<button type="button" class="mtv-eia" data-mtv-pulso-ia="1" title="Pedir plano operacional à Áurea com os números do Pulso">✦ IA</button>
    <button type="button" class="mtv-pbtn${alOn ? ' on' : ''}" data-mtv-pulso-alerta-tog="1" title="Alertar quando B3, EUA ou Cripto cruzarem ≤25 ou ≥75">${alOn ? '🔔 Alertas ON' : '🔕 Alertas OFF'}</button>
  </div>
</div>
${alertasHtml}${criptoHtml}
${pautaPulso()}
<div class="mtv-plinks"><span>Ir para</span><button type="button" class="mtv-plink" data-dt1563-open="PULSO">Pulso no Terminal ↗</button><button type="button" class="mtv-plink" data-dt1563-open="MAPA">Mapa Mundial ↗</button><button type="button" class="mtv-plink" data-mtv-ir-mkt="nt">Notícias ›</button><button type="button" class="mtv-plink" data-mtv-ir-mkt="ag">Agenda ›</button><button type="button" class="mtv-plink" data-mtv-ir-mkt="ls">Long &amp; Short ›</button></div>
</section>`;
  }

  function proxVencCurto() {
    const hoje = hojeBr();
    const diff = d => Math.round((Date.parse(d + 'T12:00:00Z') - Date.parse(hoje + 'T12:00:00Z')) / 864e5);
    const acoes = g(() => VENC.acoes, []), ibov = g(() => VENC.ibov, []);
    const cands = [];
    const pA = acoes.find(d => d >= hoje); if (pA) cands.push({ rot: 'Opções Ações', d: pA, r: diff(pA) });
    const pI = ibov.find(d => d >= hoje); if (pI) cands.push({ rot: +pI.slice(5, 7) % 2 === 0 ? 'Ibov/WIN' : 'Opções Ibov', d: pI, r: diff(pI) });
    const dolFn = root.VencB3?.dolar;
    if (dolFn) {
      const y = +hoje.slice(0, 4), m = +hoje.slice(5, 7);
      for (let i = 0; i < 2; i++) {
        const ym = new Date(Date.UTC(y, m - 1 + i, 1)).toISOString().slice(0, 7);
        const dw = dolFn(ym);
        if (dw && dw >= hoje) { cands.push({ rot: 'Dólar WDO', d: dw, r: diff(dw) }); break; }
      }
    }
    cands.sort((a, b) => a.r - b.r);
    return cands[0] && cands[0].r <= 3 ? cands[0] : null;
  }

  function proxBalancoCarteira() {
    const cart = meusAtivos();
    const cb = root.DiarioConsensoBtc?.dados?.() || null;
    if (!cart.size || !cb) return null;
    const hoje = hojeBr();
    const diff = d => Math.round((Date.parse(d + 'T12:00:00Z') - Date.parse(hoje + 'T12:00:00Z')) / 864e5);
    let best = null;
    for (const tk of cart) {
      const it = cb.consenso_br?.[tk] || cb.consenso_us?.[tk];
      const pb = it?.proxBalanco;
      if (!pb || pb < hoje) continue;
      const r = diff(pb);
      if (r >= 0 && r <= 3 && (!best || r < best.r)) best = { tk, d: pb, r };
    }
    return best;
  }

  function blocoPulsoHome() {
    const p = lerPulso(), an = analisarPulso(p);
    const ext = an?.extremos?.[0];
    const chips = [];
    if (!p || !an) {
      chips.push(`<button type="button" class="mtv-rchip" data-mtv-ir-pulso="1">⚡ Pulso · Regime &amp; Sentimento ›</button>`);
    } else {
      const metas = [p.b3 != null ? `B3 ${p.b3}` : '', p.us != null ? `EUA ${p.us}` : ''].filter(Boolean).join(' · ');
      const rot = ext ? `⚠ ${ext.rot}` : `⚡ Pulso · ${an.rg}${metas ? ' · ' + metas : ''}`;
      chips.push(`<button type="button" class="mtv-rchip ${an.cls}" data-mtv-ir-pulso="1" title="Abrir Mercado → Pulso">${esc(rot)}</button>`);
    }
    const agProx = agendaAgora()[0] || dadosHoje()[0] || null;
    if (agProx) {
      const lbl = agProx.atual ? `📊 ${agProx.p || ''} ${agProx.t}: ${agProx.atual}` : `⏰ ${hora(agProx.em)} ${agProx.p || ''} ${agProx.t}`;
      chips.push(`<button type="button" class="mtv-rchip" data-mtv-ir-ag="econ" title="Abrir Mercado → Agenda">${esc(lbl.trim())}</button>`);
    }
    const vProx = proxVencCurto();
    if (vProx) {
      const q = vProx.r === 0 ? 'hoje' : vProx.r === 1 ? 'amanhã' : `em ${vProx.r}d`;
      chips.push(`<button type="button" class="mtv-rchip am" data-mtv-ir-ag="venc" title="Abrir Vencimentos B3">📆 ${esc(vProx.rot)} ${q}</button>`);
    }
    const bProx = proxBalancoCarteira();
    if (bProx) {
      const q = bProx.r === 0 ? 'hoje' : bProx.r === 1 ? 'amanhã' : `em ${bProx.r}d`;
      chips.push(`<button type="button" class="mtv-rchip am" data-mtv-ir-ag="balancos" title="Abrir Balanços B3">🛡 Balanço ${esc(bProx.tk)} ${q}</button>`);
    }
    try {
      const sp = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' }).formatToParts(new Date());
      const pMap = Object.fromEntries(sp.map(x => [x.type, x.value]));
      const diaNum = Number(pMap.day || 0);
      const util = pMap.weekday !== 'Sat' && pMap.weekday !== 'Sun';
      const ultDia = new Date(Number(pMap.year), Number(pMap.month), 0).getDate();
      if (util && ultDia - diaNum <= 3) {
        chips.push(`<button type="button" class="mtv-rchip am" data-mtv-ir-tab="imposto" title="Conferir apuração mensal e DARF em Imposto de Renda">🧾 Conferir DARF do mês ›</button>`);
      }
    } catch {}
    return `<div class="mtv-radar${ext ? ' is-ext' : ''}" role="region" aria-label="Radar do pregão">${chips.join('')}</div>`;
  }

  function blocoPulsoAlerta() {
    if (!pulsoAlertasOn() || pulsoDispHoje()) return '';
    const p = lerPulso(), an = analisarPulso(p);
    const ext = an?.extremos?.[0];
    if (!ext) return '';
    return `<div class="mtv-pxbar ${ext.cls}" role="status"><button type="button" class="mtv-pxbar-go" data-mtv-ir-pulso="1">⚠ Pulso em <b>${esc(ext.rot)}</b> — revisar gestão de risco e ver cenários ›</button><button type="button" class="mtv-pxbar-x" data-mtv-pulso-alerta-x="1" aria-label="Dispensar alerta hoje">✕</button></div>`;
  }

  function irParaPulso() {
    try {
      if (typeof MKT !== 'undefined') MKT.tab = 'lab';
      if (typeof irPara === 'function') irPara('mercado');
      else { root.tab = 'mercado'; if (typeof render === 'function') render(); }
    } catch {}
  }

  /* ---------- ações operacionais das notícias ---------- */
  function abrirNaAurea(it) {
    if (!it) return;
    const t = fmtTit(it.ia?.titulo_pt || it.titulo);
    const resumo = it.ia?.resumo || '';
    const prompt = `Analise o impacto prático desta notícia no mercado brasileiro (WIN, WDO, DI e ações): "${t}". ${resumo ? 'Resumo: ' + resumo : ''}`;
    try {
      if (typeof ECO !== 'undefined') ECO.rascunho = prompt;
      const btnChat = doc.querySelector('[data-v4-chat], button[aria-label*="Áurea"], #v4-aurea');
      if (btnChat) {
        btnChat.click();
        const inp = doc.getElementById('wf-chat-input') || doc.getElementById('eco_tx');
        if (inp) { inp.value = prompt; inp.focus(); }
        return;
      }
      if (typeof MKT !== 'undefined' && typeof render === 'function') { MKT.tab = 'eco'; render(); }
    } catch {}
  }

  function salvarNoDiario(it) {
    if (!it) return;
    try {
      const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
      const linha = `[${hora(it.ultima)}] ${fmtTit(it.ia?.titulo_pt || it.titulo)}${it.ia?.porque ? ' — ' + it.ia.porque : ''}`;
      if (typeof S !== 'undefined') {
        S.dias = S.dias || {};
        S.dias[hoje] = S.dias[hoje] || {};
        const ant = String(S.dias[hoje].obs || '').trim();
        if (!ant.includes(linha.slice(0, 45))) S.dias[hoje].obs = (ant ? ant + '\n' : '') + linha;
        if (typeof save === 'function') save();
      }
      if (typeof toast === 'function') toast('📌 Notícia anexada ao seu Diário de hoje.');
    } catch {}
  }

  doc.addEventListener('submit', e => {
    const fm = e.target.closest?.('[data-mtv-linkform]');
    if (!fm) return;
    e.preventDefault();
    const raw = String(fm.querySelector('input[name="yt"]')?.value || '').trim();
    const nome = String(fm.querySelector('input[name="nome"]')?.value || '').trim().slice(0, 28);
    const vid = extrairYoutubeId(raw);
    if (!vid) { st.linkErr = 'Link inválido — cole uma URL do YouTube (ex.: youtube.com/watch?v=... ou youtube.com/live/...).'; pinta(); return; }
    st.linkErr = '';
    const c = canalAtivo();
    if (nome && nome.toLowerCase() !== c.nome.toLowerCase()) {
      const id = 'c' + Date.now().toString(36);
      st.salvos.push({ id, nome, vid, url: raw, custom: true, lingua: 'Salvo no app' });
      st.canal = id;
    } else if (c.custom) {
      c.vid = vid; c.url = raw; if (nome) c.nome = nome;
    } else {
      st.overrides[c.id] = raw;
    }
    st.editando = false; st.tocando = true; st.comSom = true; st.dock = true;
    salva(); pinta();
  });

  doc.addEventListener('change', e => {
    const sel = e.target.closest?.('[data-mtv-corte]');
    if (sel) { st.corte = Number(sel.value) || 60; salva(); pinta(); }
  });

  doc.addEventListener('input', e => {
    const inp = e.target.closest?.('[data-mtv-busca]');
    if (!inp) return;
    st.ntBusca = inp.value || '';
    const box = doc.getElementById('mtv-nt');
    if (box) {
      const pos = inp.selectionStart;
      box.dataset.h = ''; box.innerHTML = blocoCentralNoticias();
      const novo = box.querySelector('[data-mtv-busca]');
      if (novo) { novo.focus(); try { novo.setSelectionRange(pos, pos); } catch {} }
    }
  });

  // v1316: repinta a sub-aba quando os dados que saíram chegam (uma vez por pedido, sem timer)
  root.addEventListener?.('diario:dados-saiu', () => { if (st.agModo === 'dados') pinta(); });
  // v1647: quando o Wire termina de buscar (portais, X, Finnhub), a lista Ao Vivo já inclui as notícias novas.
  doc.addEventListener('diario:noticias', () => { if (tabAtual() === 'mercado' && g(() => MKT.tab, '') === 'nt') pinta(); });
  /* v1815: chegou a pauta única: redesenha Notícias e Pulso (uma vez por leitura nova). */
  root.addEventListener?.('diario:pauta', () => { if (tabAtual() === 'mercado' && ['nt', 'lab', 'saz', 'se', 'sazus'].includes(g(() => MKT.tab, ''))) pinta(); });
  doc.addEventListener('click', e => {
    const delc = e.target.closest?.('[data-mtv-delc]');
    if (delc) {
      e.preventDefault(); e.stopPropagation();
      const id = delc.dataset.mtvDelc;
      st.salvos = st.salvos.filter(x => x.id !== id);
      if (st.canal === id) st.canal = 'bmc';
      salva(); pinta(); return;
    }
    const au = e.target.closest?.('[data-mtv-aurea]');
    if (au) { e.preventDefault(); e.stopPropagation(); abrirNaAurea(acharItem(au.dataset.mtvAurea)); return; }
    const ab = e.target.closest?.('[data-mtv-abre]');
    if (ab) {
      e.preventDefault();
      const id = ab.dataset.mtvAbre;
      st.aberto = st.aberto === id ? '' : id;
      if (st.aberto) marcarLida(id);
      pinta(); return;
    }
    const ca = e.target.closest?.('[data-mtv-canal]');
    if (ca) { e.preventDefault(); st.canal = ca.dataset.mtvCanal; st.linkErr = ''; st.editando = false; salva(); pinta(); return; }
    if (e.target.closest?.('[data-mtv-edit]')) { e.preventDefault(); st.editando = !st.editando; st.linkErr = ''; pinta(); return; }
    if (e.target.closest?.('[data-mtv-play]')) { e.preventDefault(); st.tocando = true; st.comSom = true; st.dock = true; pinta(); return; }
    if (e.target.closest?.('[data-mtv-dock]')) { e.preventDefault(); st.dock = !st.dock; if (st.dock) { st.tocando = true; st.comSom = true; st.dockMin = false; } pinta(); return; }
    if (e.target.closest?.('[data-mtv-dock-off]')) { e.preventDefault(); st.dock = false; st.dockMin = false; pinta(); return; }
    if (e.target.closest?.('[data-mtv-dock-min]')) { e.preventDefault(); st.dockMin = !st.dockMin; pintaDock(); return; }

    // Central de Notícias & Agenda
    const drwX = e.target.closest?.('[data-mtv-drawer-x]');
    if (drwX) { e.preventDefault(); st.ntDrawer = null; pinta(); return; }
    const drw = e.target.closest?.('[data-mtv-drawer]');
    if (drw) {
      e.preventDefault();
      st.ntDrawer = drw.dataset.mtvDrawer;
      if (st.ntDrawer === 'revista') {
        root.RevistaTecnica?.garantirDados?.();
        root.RevistaTecnica?.ativar?.();
      }
      pinta(); return;
    }
    const drwItem = e.target.closest?.('[data-mtv-drawer-item]');
    if (drwItem) { e.preventDefault(); st.ntDrawer = 'item:' + drwItem.dataset.mtvDrawerItem; pinta(); return; }
    const modo = e.target.closest?.('[data-mtv-modo]');
    if (modo) {
      e.preventDefault();
      st.ntModo = modo.dataset.mtvModo;
      pinta();
      if (st.ntModo === 'revista') {
        try { root.RevistaTecnica?.load?.(false); } catch {}
      }
      return;
    }
    const revDaily = e.target.closest?.('[data-revista="daily"]');
    if (revDaily && st.ntModo === 'revista') {
      e.preventDefault();
      st.ntModo = 'jornal';
      pinta();
      return;
    }
    const agm = e.target.closest?.('[data-mtv-ag]');
    if (agm) { e.preventDefault(); st.agModo = agm.dataset.mtvAg; pinta(); return; }
    const agia = e.target.closest?.('[data-mtv-ag-ia]');
    if (agia) {
      e.preventDefault();
      const ev = dadosHoje()[Number(agia.dataset.mtvAgIa)];
      if (ev) abrirNaAurea({ titulo: `${ev.p || ''} ${ev.t}: divulgado ${ev.atual}${ev.proj ? ' (projeção ' + ev.proj + ')' : ''}${ev.ant ? ' · anterior ' + ev.ant : ''}`, ia: { resumo: 'Indicador econômico divulgado hoje na Agenda.' } });
      return;
    }
    const ord = e.target.closest?.('[data-mtv-ordem]');
    if (ord) { e.preventDefault(); st.ntOrdem = ord.dataset.mtvOrdem === 'nota' ? 'nota' : 'tempo'; st.ntLimite = 60; pinta(); return; }
    if (e.target.closest?.('[data-mtv-mais]')) { e.preventDefault(); st.ntLimite = (st.ntLimite || 60) + 60; pinta(); return; }
    const drv = e.target.closest?.('[data-mtv-drv]');
    if (drv) { e.preventDefault(); st.ntDriver = st.ntDriver === drv.dataset.mtvDrv ? '' : drv.dataset.mtvDrv; pinta(); return; }
    const flt = e.target.closest?.('[data-mtv-flt]');
    if (flt) { e.preventDefault(); st.ntFiltro = st.ntFiltro === flt.dataset.mtvFlt ? '' : flt.dataset.mtvFlt; pinta(); return; }
    const ftk = e.target.closest?.('[data-mtv-ftk]');
    if (ftk) { e.preventDefault(); st.ntTicker = st.ntTicker === ftk.dataset.mtvFtk ? '' : ftk.dataset.mtvFtk; pinta(); return; }
    if (e.target.closest?.('[data-mtv-sintese]')) { e.preventDefault(); st.sinteseOn = !st.sinteseOn; pinta(); return; }
    if (e.target.closest?.('[data-mtv-busca-tog]')) {
      e.preventDefault(); st.ntBuscaOn = !st.ntBuscaOn; if (!st.ntBuscaOn) st.ntBusca = ''; pinta();
      if (st.ntBuscaOn) doc.querySelector('[data-mtv-busca]')?.focus();
      return;
    }
    if (e.target.closest?.('[data-mtv-busca-clr]')) { e.preventDefault(); st.ntBusca = ''; st.ntBuscaOn = false; pinta(); return; }
    if (e.target.closest?.('[data-mtv-aplicar-novas]')) {
      e.preventDefault();
      if (st.mesaPend) { st.mesa = st.mesaPend; st.mesaPend = null; st.pendNovas = 0; }
      pinta(); return;
    }
    if (e.target.closest?.('[data-mtv-rf]')) { e.preventDefault(); carrega(true); pinta(); return; }
    if (e.target.closest?.('[data-mtv-audio]')) { e.preventDefault(); narrarBoletim(); return; }

    if (e.target.closest?.('[data-mtv-tv-min]')) {
      e.preventDefault();
      try { localStorage.setItem('diario:tv:min', localStorage.getItem('diario:tv:min') === '1' ? '0' : '1'); } catch {}
      pinta(); return;
    }
    const irag = e.target.closest?.('[data-mtv-ir-ag]');
    if (irag) {
      e.preventDefault();
      const m = irag.dataset.mtvIrAg;
      if (['econ', 'dados', 'balancos', 'venc', 'bcs', 'prov'].includes(m)) st.agModo = m;
      try {
        if (typeof MKT !== 'undefined') MKT.tab = 'ag';
        if (typeof irPara === 'function') irPara('mercado');
        else { root.tab = 'mercado'; if (typeof render === 'function') render(); }
      } catch {}
      pinta(); return;
    }
    if (e.target.closest?.('[data-mtv-ir-pulso]')) { e.preventDefault(); irParaPulso(); return; }
    const irt = e.target.closest?.('[data-mtv-ir-tab]');
    if (irt) {
      e.preventDefault();
      try {
        const dest = irt.dataset.mtvIrTab;
        if (dest && typeof irPara === 'function') irPara(dest);
        else if (dest) { root.tab = dest; if (typeof render === 'function') render(); }
      } catch {}
      return;
    }
    const irm = e.target.closest?.('[data-mtv-ir-mkt]');
    if (irm) {
      e.preventDefault();
      try {
        if (typeof MKT !== 'undefined') MKT.tab = irm.dataset.mtvIrMkt;
        if (typeof irPara === 'function') irPara('mercado');
        else { root.tab = 'mercado'; if (typeof render === 'function') render(); }
      } catch {}
      return;
    }
    if (e.target.closest?.('[data-mtv-pulso-alerta-tog]')) {
      e.preventDefault();
      try { localStorage.setItem(PULSO_AL_KEY, pulsoAlertasOn() ? '0' : '1'); } catch {}
      pinta(); return;
    }
    if (e.target.closest?.('[data-mtv-pulso-alerta-x]')) {
      e.preventDefault();
      try { localStorage.setItem(PULSO_X_KEY, hojeBr()); } catch {}
      pinta(); return;
    }
    if (e.target.closest?.('[data-mtv-pulso-ia]')) {
      e.preventDefault();
      const p = lerPulso(), an = analisarPulso(p);
      const det = p ? `Sentimento B3: ${p.b3 ?? '—'} · Medo & Ganância EUA: ${p.us ?? '—'} · Cripto: ${p.cr ?? '—'} · Regime: ${p.regime || 'neutro'} · Correlação Ibov×Dólar (60d): ${p.corr ?? '—'} · Vol Ibov 20d: ${p.vol != null ? p.vol + '%' : '—'}${an?.extremos?.length ? ' · Alertas: ' + an.extremos.map(x => x.rot).join(', ') : ''}${an?.cripto ? ` · Cripto à parte, fora do veredito da bolsa: ${an.cripto.rot}` : ''}.` : 'Dados atuais do Pulso do Mercado.';
      abrirNaAurea({ titulo: `Pulso do Mercado hoje (${an?.badge || 'Regime'})`, ia: { resumo: det + ' Monte um plano operacional prático (gestão de risco, tamanho de mão e viés em WIN, WDO, DI e ações).' } });
      return;
    }

    const di = e.target.closest?.('[data-mtv-diario]');
    if (di) { e.preventDefault(); salvarNoDiario(acharItem(di.dataset.mtvDiario)); return; }
    const tk = e.target.closest?.('[data-mtv-tk]');
    if (tk) {
      e.preventDefault();
      const sym = tk.dataset.mtvTk;
      try {
        if (typeof root.DiarioAnalises?.command === 'function') {
          if (typeof irPara === 'function') irPara('analises');
          root.DiarioAnalises.command('ANALISE ' + sym);
        }
      } catch {}
    }
  });

  doc.addEventListener('keydown', (e) => { if (e.key === 'Escape' && st.ntDrawer) { st.ntDrawer = null; pinta(); } });
  // v1805: o CSP do app bloqueia onerror inline; a miniatura que não carrega aparecia quebrada (Central e Wire).
  doc.addEventListener('error', (e) => { const im = e.target; if (im && im.tagName === 'IMG' && im.classList?.contains('mtv-ethumb')) im.style.display = 'none'; }, true);
  doc.addEventListener('visibilitychange', () => { if (!doc.hidden && (tabAtual() === 'home' || tabAtual() === 'mercado')) carrega(false); });
  // §10.4: decora a tela de forma síncrona nos ganchos de render do app (sem atrasos nem quadros adiados).
  const aoRender = () => { if (tabAtual() !== 'home' && !st.dock) st.tocando = false; pinta(); };
  root.TraderUI?.onRender?.('mesa-tv-v1244', aoRender);
  doc.addEventListener('diario:render', aoRender);
  root.addEventListener?.('diario:render', aoRender);
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', aoRender, { once: true }); else aoRender();

  const irAgendaModo = m => { if (['econ', 'balancos', 'venc', 'bcs', 'prov'].includes(m)) { st.agModo = m; pinta(); } };
  root.DiarioMesaTV = Object.freeze({ VERSION: 'v1262', pinta, irAgendaModo, irParaPulso, contextoAoVivo, analisarPulso, lerPulso, extrairYoutubeId, gerarEdicaoJornal, estado: () => ({ itens: st.mesa?.itens?.length || 0, ntModo: st.ntModo, canal: st.canal, corte: st.corte, dock: st.dock, salvos: st.salvos.length }), _surpresa: surpresa, _card: card, fotoNoticia: fotoNoticiaV1656, CANAIS });
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
