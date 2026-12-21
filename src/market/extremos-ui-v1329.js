/* v1329 — Radar de Extremos Históricos & Estresse de Mercado (Mercado › Extremos).
 * Gráfico institucional estilo terminal dark com marcos de crises (Subprime 2008, Europa 2011,
 * Recessão 2016, Inverno 2018, Covid 2020, FTX/Fed 2022, Carry Iene 2024), texto editorial
 * automático, exportação PNG 1600×900, envio ao Telegram e Scanner de Anomalias Multi-Ativos.
 * Zero Supabase; lê exclusivamente GET /v1/extremos no Cloudflare Worker (cache local 15 min).
 */
;(function (w, d) {
  'use strict';
  if (!d || w.DiarioExtremos) return;

  const API = 'https://diario-trader.lucianosilva43567.workers.dev';
  const LS_KEY = 'diario-extremos-cache-v1456';
  const CACHE_MS = 15 * 60e3;
  const ST = { dados: null, loading: false, erro: '', selId: 'btc_cap', grp: 'todos', modo: 'termometros', evCat: 'todos', evSel: '', cicloTab: 'selic', cicloSel: '', profit: {}, marcosDados: null, marcosLoad: false, marcosGrp: 'destaques', marcosAjuste: 'descontado', valSel: 'eem_spy', cvmDados: null, cvmLoad: false, setPreset: 'educacao', setTickers: 'CSED3, VTRU3, YDUQ3, COGN3', setMetricaBarra: 'rec', setMetricaLinha: 'margem_ebit', vcDados: null, vcLoad: false, vcErro: '', cmDados: null, cmLoad: false, cmErro: '', cmStep: 1, bcTab: 'COPOM', bcDados: null, bcLoad: false, bcForm: '' };

  if (d.head && !d.getElementById('ext1557-fix-css')) {
    const st = d.createElement('style');
    st.id = 'ext1557-fix-css';
    st.textContent = `
      .ext1329-fbar{display:flex!important;flex-wrap:wrap!important;gap:6px!important;max-width:100%}
      .v4-tablewrap:has(.ext1329-tbl){overflow-x:auto!important;-webkit-overflow-scrolling:touch;max-width:100%;border-radius:10px}
      .ext1329-tbl{width:100%;min-width:560px;border-collapse:collapse;table-layout:auto}
      .ext1329-tbl th,.ext1329-tbl td{position:static!important;white-space:nowrap;padding:8px 10px;vertical-align:middle}
      .ext1329-tbl th:first-child,.ext1329-tbl td:first-child{position:static!important;white-space:normal;min-width:165px;max-width:220px}
      .ext1329-tbl td.num,.ext1329-tbl th.num{text-align:right;font-variant-numeric:tabular-nums}
    `;
    d.head.appendChild(st);
  }

  // v1347: ícones em traço (sem emoji), herdam a cor do botão.
  const ico = (d) => `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-2px;margin-right:6px">${d}</svg>`;
  const ICO = {
    baixar: ico('<path d="M12 4v12M7 11l5 5 5-5M5 20h14"/>'),
    enviar: ico('<path d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/>'),
    copiar: ico('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>'),
    aurea: ico('<path d="M12 3l2.2 5.6L20 11l-5.8 2.4L12 19l-2.2-5.6L4 11l5.8-2.4z"/>'),
    atualizar: ico('<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>'),
  };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // v1348: null/'' não viram 0 (Number(null) === 0); sem dado mostra "—".
  const temNum = (v) => v != null && v !== '' && Number.isFinite(Number(v));
  const nBr = (v, c = 1) => (temNum(v) ? Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }) : '—');
  const sinal = (v, c = 2) => (temNum(v) ? (Number(v) > 0 ? '+' : Number(v) < 0 ? '−' : '') + nBr(Math.abs(Number(v)), c) + '%' : '—');
  const corV = (v) => (temNum(v) ? (Number(v) >= 0 ? 'g' : 'r') : 'mut');

  /** v1456: "11/12 às 03:20" a partir do geradoEm do Worker (horário de Brasília). */
  function geradoTxt(iso) {
    const t = Date.parse(iso || '');
    if (!Number.isFinite(t)) return '';
    const o = { timeZone: 'America/Sao_Paulo' };
    return new Date(t).toLocaleDateString('pt-BR', { ...o, day: '2-digit', month: '2-digit' }) + ' às ' + new Date(t).toLocaleTimeString('pt-BR', { ...o, hour: '2-digit', minute: '2-digit' });
  }

  function lerCache() {
    try {
      const raw = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
      if (raw && Array.isArray(raw.indices) && raw.indices.length) return raw;
    } catch {}
    return null;
  }
  function salvarCache(j) {
    try { localStorage.setItem(LS_KEY, JSON.stringify({ ...j, _cachedAt: Date.now() })); } catch {}
  }

  let PROX_GATILHO = null, PROX_BUSCOU = false;
  async function carregarProximoGatilho() {
    if (PROX_BUSCOU) return;
    PROX_BUSCOU = true;
    try {
      const [r0, r1] = await Promise.all([
        fetch(API + '/v1/agenda?semana=0', { credentials: 'omit', signal: AbortSignal.timeout(8000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch(API + '/v1/agenda?semana=1', { credentials: 'omit', signal: AbortSignal.timeout(8000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);
      const evs = [...(r0?.eventos || []), ...(r1?.eventos || [])];
      const agora = Date.now(), lim = agora + 14 * 86400e3;
      const reAlvo = /\b(payroll|non[- ]?farm|cpi|infla[çc][aã]o|copom|selic|fomc|fed|interest rate)\b/i;
      const prox = evs
        .filter((e) => e?.em && /^(BR|US)$/.test(String(e.p || '')) && reAlvo.test(String(e.t || '') + ' ' + String(e.orig || '')))
        .map((e) => ({ ...e, ts: Date.parse(e.em) }))
        .filter((e) => Number.isFinite(e.ts) && e.ts >= agora - 3600e3 && e.ts <= lim)
        .sort((a, b) => a.ts - b.ts)[0];
      if (prox) {
        const dias = Math.max(0, Math.round((prox.ts - agora) / 86400e3));
        const t = String(prox.t || prox.orig || '').toLowerCase();
        const tag = /payroll|non[- ]?farm/.test(t) ? 'payroll' : /cpi|infla/.test(t) ? 'cpi' : /copom|selic/.test(t) ? 'copom' : 'fed';
        const dataBr = new Date(prox.ts).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' });
        const horaBr = new Date(prox.ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
        PROX_GATILHO = { titulo: prox.t || prox.orig, pais: prox.p === 'BR' ? '🇧🇷' : '🇺🇸', dataBr, horaBr, dias, tag };
        repinta();
      }
    } catch {}
  }

  async function carregar(forcar = false) {
    if (ST.loading) return;
    if (!forcar) {
      const c = ST.dados || lerCache();
      if (c && (!c._cachedAt || Date.now() - c._cachedAt < CACHE_MS)) {
        ST.dados = c;
        w.__mt1341Cache = ST.dados;
        void carregarProximoGatilho();
        return;
      }
    }
    ST.loading = true; ST.erro = '';
    repinta();
    try {
      // v1456: o botão Atualizar pede dado novo ao Worker (?fresh=1) e ignora o cache do navegador.
      const r = await fetch(API + '/v1/extremos' + (forcar ? '?fresh=1' : ''), { credentials: 'omit', cache: forcar ? 'no-store' : 'default', signal: AbortSignal.timeout(forcar ? 45000 : 20000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      if (!Array.isArray(j?.indices) || !j.indices.length) throw new Error('Série histórica vazia');
      ST.dados = { ...j, _cachedAt: Date.now() };
      w.__mt1341Cache = ST.dados;
      salvarCache(ST.dados);
      void carregarProximoGatilho();
    } catch (e) {
      ST.dados = ST.dados || lerCache();
      if (ST.dados) w.__mt1341Cache = ST.dados;
      ST.erro = ST.dados ? '' : 'Não foi possível carregar o Radar de Extremos agora (' + (e?.message || 'rede') + ').';
    } finally {
      ST.loading = false;
      repinta();
    }
  }

  function repinta() {
    const box = d.getElementById('ext1329-root');
    if (box) box.innerHTML = conteudoHtml();
  }

  /** Gráfico SVG institucional com eixo X proporcional à data real, picos exatos e zero sobreposição de balões. */
  function graficoSvg(idx, marcas = []) {
    const S = Array.isArray(idx?.serie) ? idx.serie : [];
    if (S.length < 4) return '<div class="sm mut" style="padding:20px">Série insuficiente para o gráfico.</div>';
    const W = 920, H = 370, padL = 22, padR = 54, padT = 56, padB = 34;
    const pw = W - padL - padR, ph = H - padT - padB;
    const vals = S.map((p) => Number(p.v) || 0);
    const maxV = Math.max(10, Math.ceil(Math.max(...vals, 30) * 1.16 / 5) * 5);
    const times = S.map((p) => Date.parse(p.d || '') || 0);
    const tMin = times[0], tMax = Math.max(tMin + 86400e3, times[times.length - 1]);
    const xOfT = (t) => padL + ((t - tMin) / (tMax - tMin)) * pw;
    const yOf = (v) => padT + ph - (Math.max(0, v) / maxV) * ph;
    const pts = S.map((p, i) => [xOfT(times[i]), yOf(Number(p.v) || 0)]);
    const lineD = pts.map(([x, y], i) => (i === 0 ? 'M' : 'L') + x.toFixed(1) + ',' + y.toFixed(1)).join(' ');
    const areaD = lineD + ` L${pts[pts.length - 1][0].toFixed(1)},${(padT + ph).toFixed(1)} L${pts[0][0].toFixed(1)},${(padT + ph).toFixed(1)} Z`;
    const cor = idx.cor || '#22D3EE';
    const corSt = idx.status?.cor || '#EC4899';

    // Posição do badge atual no eixo Y (para não cobrir número do eixo direito)
    const [lx, ly] = pts[pts.length - 1];
    const badgeY = Math.max(12, Math.min(ly - 10, padT + ph - 22));

    // Grid horizontal + rótulos no eixo direito (omite rótulo se colidir com badge atual)
    const steps = 4;
    let grid = '';
    for (let k = 0; k <= steps; k++) {
      const val = Math.round((maxV / steps) * k);
      const y = yOf(val);
      grid += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="rgba(148,163,184,0.12)" stroke-dasharray="3,4"/>`;
      if (Math.abs(y - (badgeY + 10)) > 15) {
        grid += `<text x="${W - padR + 8}" y="${(y + 4).toFixed(1)}" fill="#64748B" font-size="11" font-family="ui-monospace,monospace">${val}</text>`;
      }
    }

    // Eixo X com anos espaçados proporcionalmente pela data real (1º de janeiro de cada ano)
    const anoMin = new Date(tMin).getUTCFullYear();
    const anoMax = new Date(tMax).getUTCFullYear();
    const totalAnos = Math.max(1, anoMax - anoMin);
    const passoAno = totalAnos > 14 ? 2 : 1;
    let eixoX = '';
    let lastTickX = -999;
    for (let ano = anoMin; ano <= anoMax; ano += passoAno) {
      const tJan = Date.UTC(ano, 0, 1);
      if (tJan < tMin || tJan > tMax) continue;
      const x = xOfT(tJan);
      if (x > padL + 12 && x < W - padR - 14 && x - lastTickX >= 38) {
        lastTickX = x;
        eixoX += `<text x="${x.toFixed(1)}" y="${H - 10}" fill="#64748B" font-size="11" text-anchor="middle" font-family="ui-monospace,monospace">${ano}</text>`;
      }
    }

    // Caixas já ocupadas (colisão 2D) — começa reservando a caixa do ponto atual se P85+
    const placed = [];
    const collides = (x, y, w, h) => placed.some((b) => !(x + w + 6 < b.x || x > b.x + b.w + 6 || y + h + 4 < b.y || y > b.y + b.h + 4));

    let curBox = '';
    if ((idx.percentil || 0) >= 85) {
      const lbl = String(idx.status?.rot || 'ESTRESSE ELEVADO');
      const sub = `Leitura atual: ${nBr(idx.valor, 1)}${idx.unidade || ''} · P${nBr(idx.percentil, 0)}`;
      const bw = Math.max(176, lbl.length * 7.8 + 26, sub.length * 6.5 + 24);
      const bx = Math.max(padL + 10, lx - bw - 22);
      const by = Math.max(36, Math.min(ly - 18, padT + ph - 46));
      placed.push({ x: bx, y: by, w: bw, h: 36 });
      curBox = `
        <line x1="${lx.toFixed(1)}" y1="${ly.toFixed(1)}" x2="${(bx + bw).toFixed(1)}" y2="${(by + 17).toFixed(1)}" stroke="${corSt}" stroke-width="1.2" opacity="0.7"/>
        <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(0)}" height="36" rx="8" fill="rgba(10,12,24,0.94)" stroke="${corSt}" stroke-width="1.4"/>
        <text x="${(bx + 10).toFixed(1)}" y="${(by + 14.5).toFixed(1)}" fill="${corSt}" font-size="10.5" font-weight="800" font-family="system-ui,sans-serif">${esc(lbl)}</text>
        <text x="${(bx + 10).toFixed(1)}" y="${(by + 28).toFixed(1)}" fill="#CBD5E1" font-size="9.5" font-family="ui-monospace,monospace">${esc(sub)}</text>`;
    }

    // Callouts de crises históricas (até 5 marcos, âncora exata no pico + solver 2D sem sobreposição)
    let callouts = '';
    const crises = (idx.crises || []).slice(0, 5);
    crises.forEach((cr) => {
      const target = Date.parse(cr.d || '');
      let bestI = 0, bestDiff = Infinity;
      S.forEach((p, i) => {
        const df = Math.abs(times[i] - target);
        if (df < bestDiff) { bestDiff = df; bestI = i; }
      });
      const [cx, cy] = pts[bestI];
      const subTxt = `${cr.d.slice(0, 7)} · ${nBr(cr.v, 1)}`;
      const boxW = Math.max(114, cr.label.length * 7.1 + 22, subTxt.length * 6.3 + 20);
      const boxH = 32;
      const rightX = Math.min(W - padR - boxW - 6, cx + 14);
      const leftX = Math.max(padL + 6, cx - boxW - 14);
      const preferLeft = cx > W - padR - boxW - 32;
      const xCands = preferLeft ? [leftX, rightX] : [rightX, leftX];
      const yOffsets = [-16, 18, -54, 54, -90, 90];
      let chosen = null;
      for (const bx of xCands) {
        for (const dy of yOffsets) {
          const by = Math.max(36, Math.min(cy + dy, padT + ph - boxH - 8));
          if (!collides(bx, by, boxW, boxH)) {
            chosen = { bx, by };
            break;
          }
        }
        if (chosen) break;
      }
      if (!chosen) return;
      placed.push({ x: chosen.bx, y: chosen.by, w: boxW, h: boxH });
      const anchorX = chosen.bx > cx ? chosen.bx : chosen.bx + boxW;
      callouts += `
        <line x1="${cx.toFixed(1)}" y1="${cy.toFixed(1)}" x2="${anchorX.toFixed(1)}" y2="${(chosen.by + 16).toFixed(1)}" stroke="rgba(148,163,184,0.45)" stroke-width="1"/>
        <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="6" fill="${cor}" opacity="0.24"/>
        <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="3.2" fill="#E2E8F0" stroke="${cor}" stroke-width="1.5"/>
        <rect x="${chosen.bx.toFixed(1)}" y="${chosen.by.toFixed(1)}" width="${boxW.toFixed(0)}" height="${boxH}" rx="7" fill="rgba(8,14,26,0.92)" stroke="rgba(148,163,184,0.35)"/>
        <text x="${(chosen.bx + 8).toFixed(1)}" y="${(chosen.by + 13).toFixed(1)}" fill="#F8FAFC" font-size="10.5" font-weight="700" font-family="system-ui,sans-serif">${esc(cr.label)}</text>
        <text x="${(chosen.bx + 8).toFixed(1)}" y="${(chosen.by + 25).toFixed(1)}" fill="#94A3B8" font-size="9.5" font-family="ui-monospace,monospace">${esc(subTxt)}</text>`;
    });

    // v1349: semanas parecidas (Hoje × Passado) marcadas no gráfico, numeradas 1–3.
    let marcasSvg = '';
    (Array.isArray(marcas) ? marcas : []).forEach((dt, i) => {
      const t = Date.parse(dt || '');
      if (!Number.isFinite(t) || t < tMin || t > tMax) return;
      const x = xOfT(t);
      marcasSvg += `<line x1="${x.toFixed(1)}" y1="${padT}" x2="${x.toFixed(1)}" y2="${(padT + ph).toFixed(1)}" stroke="#A5B4FC" stroke-width="1.2" stroke-dasharray="4,4" opacity="0.75"/>
        <circle cx="${x.toFixed(1)}" cy="${(padT - 9).toFixed(1)}" r="8" fill="#1E1B4B" stroke="#A5B4FC" stroke-width="1.2"/>
        <text x="${x.toFixed(1)}" y="${(padT - 5.5).toFixed(1)}" fill="#E0E7FF" font-size="10" font-weight="700" text-anchor="middle" font-family="ui-monospace,monospace">${i + 1}</text>`;
    });
    const legenda = `
      <line x1="${padL}" y1="22" x2="${padL + 16}" y2="22" stroke="${cor}" stroke-width="2.2"/>
      <text x="${padL + 22}" y="25.5" fill="#94A3B8" font-size="10.5" font-family="system-ui,sans-serif">Índice de Estresse</text>
      <circle cx="${padL + 132}" cy="22" r="3.5" fill="none" stroke="#CBD5E1" stroke-width="1.5"/>
      <text x="${padL + 141}" y="25.5" fill="#94A3B8" font-size="10.5" font-family="system-ui,sans-serif">Crises históricas</text>
      <circle cx="${padL + 244}" cy="22" r="4" fill="${corSt}" stroke="#FFF" stroke-width="1.2"/>
      <text x="${padL + 253}" y="25.5" fill="#94A3B8" font-size="10.5" font-family="system-ui,sans-serif">Leitura atual</text>${marcasSvg ? `
      <line x1="${padL + 340}" y1="16" x2="${padL + 340}" y2="28" stroke="#A5B4FC" stroke-width="1.2" stroke-dasharray="3,3"/>
      <text x="${padL + 348}" y="25.5" fill="#94A3B8" font-size="10.5" font-family="system-ui,sans-serif">Semanas parecidas com hoje (1–3)</text>` : ''}`;
    const curCallout = `
      ${curBox}
      <circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="13" fill="${corSt}" opacity="0.24"/>
      <circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="5.2" fill="${corSt}" stroke="#FFF" stroke-width="1.8"/>
      <rect x="${W - padR + 2}" y="${badgeY.toFixed(1)}" width="48" height="20" rx="5" fill="${corSt}"/>
      <text x="${W - padR + 26}" y="${(badgeY + 13.5).toFixed(1)}" fill="#04070D" font-size="11" font-weight="800" text-anchor="middle" font-family="ui-monospace,monospace">${nBr(idx.valor, 1)}</text>`;

    return `<svg viewBox="0 0 ${W} ${H}" class="ext1329-svg" role="img" aria-label="${esc(idx.titulo)}">
      <defs>
        <linearGradient id="extGrad-${esc(idx.id)}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${cor}" stop-opacity="0.34"/>
          <stop offset="100%" stop-color="${cor}" stop-opacity="0.01"/>
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="${W}" height="${H}" rx="12" fill="#04070D"/>
      ${legenda}${grid}${eixoX}
      <path d="${areaD}" fill="url(#extGrad-${esc(idx.id)})"/>
      <path d="${lineD}" fill="none" stroke="${cor}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>
      ${marcasSvg}${callouts}${curCallout}
    </svg>`;
  }

  /** Renderiza Card PNG 1600×900 em Canvas (estilo IMG_2211.png) para download ou envio ao Telegram. */
  async function gerarCardPng(idx) {
    const cv = d.createElement('canvas');
    cv.width = 1600; cv.height = 900;
    const ctx = cv.getContext('2d');
    // Fundo institucional dark com borda luminosa
    ctx.fillStyle = '#04070D';
    ctx.fillRect(0, 0, 1600, 900);
    const cor = idx.cor || '#22D3EE';
    const corSt = idx.status?.cor || '#EC4899';
    ctx.strokeStyle = cor;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, 1564, 864);
    ctx.globalAlpha = 1;

    // Cabeçalho
    ctx.fillStyle = cor;
    ctx.font = '700 20px system-ui,sans-serif';
    ctx.fillText('DIÁRIO DE TRADER · RADAR DE EXTREMOS HISTÓRICOS · ' + String(idx.categoria || '').toUpperCase(), 54, 68);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '800 40px system-ui,sans-serif';
    ctx.fillText(idx.titulo || 'Extremos Históricos', 54, 118);
    ctx.fillStyle = '#94A3B8';
    ctx.font = '400 21px system-ui,sans-serif';
    ctx.fillText(idx.subtitulo || '', 54, 152);

    // 3 KPIs no topo direito com auto-fit (nunca corta texto nem vaza fora da borda)
    const kpis = [
      { k: 'LEITURA ATUAL', v: nBr(idx.valor, 1) + (idx.unidade || ''), c: corSt, x: 882, w: 184 },
      { k: 'STATUS · P' + nBr(idx.percentil, 0), v: idx.status?.rot || 'NORMAL', c: corSt, x: 1078, w: 226 },
      { k: idx.precoLabel || 'REFERÊNCIA', v: idx.precoTxt || '—', c: '#F8FAFC', x: 1316, w: 230 },
    ];
    kpis.forEach((kp) => {
      const ky = 46;
      ctx.fillStyle = 'rgba(15,23,42,0.88)';
      ctx.fillRect(kp.x, ky, kp.w, 92);
      ctx.strokeStyle = 'rgba(148,163,184,0.28)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(kp.x, ky, kp.w, 92);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '700 13px system-ui,sans-serif';
      ctx.fillText(kp.k, kp.x + 12, ky + 28);
      ctx.fillStyle = kp.c;
      const valTxt = String(kp.v || '—');
      let fs = 20;
      ctx.font = `800 ${fs}px ui-monospace,monospace`;
      while (fs > 10 && ctx.measureText(valTxt).width > kp.w - 22) {
        fs -= 1;
        ctx.font = `800 ${fs}px ui-monospace,monospace`;
      }
      ctx.fillText(valTxt, kp.x + 12, ky + 66);
    });

    // Desenhar SVG no centro
    const svgStr = graficoSvg(idx).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="1492" height="580" ');
    const img = new Image();
    const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
    ctx.drawImage(img, 54, 180, 1492, 600);

    // Rodapé
    ctx.fillStyle = '#64748B';
    ctx.font = '500 18px system-ui,sans-serif';
    ctx.fillText('Fonte: Yahoo Finance (séries semanais históricas) · Mede estresse estatístico, não é recomendação financeira.', 54, 848);
    ctx.fillStyle = '#C9A66B';
    ctx.font = '700 20px system-ui,sans-serif';
    ctx.fillText('Diário de Trader', 1385, 848);

    return cv.toDataURL('image/png');
  }

  const CAT_META = {
    crise: { n: 'CRISE', cor: '#EF4444' },
    juros: { n: 'JUROS', cor: '#38BDF8' },
    guerra: { n: 'GUERRA', cor: '#A855F7' },
    noticia: { n: 'NOTÍCIA', cor: '#F59E0B' },
    eleicao: { n: 'ELEIÇÃO', cor: '#10B981' },
  };
  const fmtMesAno = (dStr) => {
    const meses = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
    const p = String(dStr || '').split('-');
    if (p.length < 2) return dStr || '';
    return `${meses[Math.max(0, Number(p[1]) - 1)] || p[1]}/${p[0]}`;
  };
  const lerNotaEv = (id) => {
    try { return String((w.S?.ax || {})['mt.nota.' + id] || localStorage.getItem('mt-nota-' + id) || ''); } catch { return ''; }
  };
  const salvarNotaEv = (id, txt) => {
    try {
      localStorage.setItem('mt-nota-' + id, txt);
      if (w.S) { (w.S.ax ?? (w.S.ax = {}))['mt.nota.' + id] = txt; typeof w.save === 'function' && w.save(); }
    } catch {}
  };

  /** Mini gráfico SVG antes/depois do evento selecionado na Linha do Tempo. */
  function graficoEventoSvg(ev) {
    const C = Array.isArray(ev?.curva) ? ev.curva : [];
    if (C.length < 5) return '';
    const W = 720, H = 210, padL = 16, padR = 46, padT = 22, padB = 26;
    const pw = W - padL - padR, ph = H - padT - padB;
    const vals = C.map((p) => Number(p.v) || 0);
    const minV = Math.min(-5, Math.floor(Math.min(...vals) * 1.15));
    const maxV = Math.max(5, Math.ceil(Math.max(...vals) * 1.15));
    const xOf = (i) => padL + (i / (C.length - 1)) * pw;
    const yOf = (v) => padT + ph - ((v - minV) / Math.max(1, maxV - minV)) * ph;
    const pts = C.map((p, i) => [xOf(i), yOf(Number(p.v) || 0)]);
    const dLine = pts.map(([x, y], i) => (i === 0 ? 'M' : 'L') + x.toFixed(1) + ',' + y.toFixed(1)).join(' ');
    const evI = Math.max(0, C.findIndex((p) => p.ev));
    const [ex, ey] = pts[evI] || pts[0];
    const yZero = yOf(0);
    let piorI = evI, piorV = Infinity;
    for (let i = evI; i < C.length; i++) if (C[i].v < piorV) { piorV = C[i].v; piorI = i; }
    const [px, py] = pts[piorI] || pts[evI];
    return `<svg viewBox="0 0 ${W} ${H}" class="ext1329-svg" role="img" aria-label="Antes e depois de ${esc(ev.titulo)}">
      <rect x="0" y="0" width="${W}" height="${H}" rx="12" fill="#04070D"/>
      <line x1="${padL}" y1="${yZero.toFixed(1)}" x2="${W - padR}" y2="${yZero.toFixed(1)}" stroke="rgba(148,163,184,0.22)" stroke-dasharray="3,4"/>
      <line x1="${ex.toFixed(1)}" y1="${padT}" x2="${ex.toFixed(1)}" y2="${H - padB}" stroke="rgba(245,158,11,0.55)" stroke-dasharray="3,3"/>
      <path d="${dLine}" fill="none" stroke="#F59E0B" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="4.5" fill="#EF4444" stroke="#FFF" stroke-width="1.4"/>
      <text x="${W - padR + 6}" y="${(yZero + 4).toFixed(1)}" fill="#64748B" font-size="10" font-family="ui-monospace,monospace">0%</text>
      <text x="${W - padR + 6}" y="${(padT + 8).toFixed(1)}" fill="#64748B" font-size="10" font-family="ui-monospace,monospace">+${maxV}%</text>
      <text x="${W - padR + 6}" y="${(H - padB).toFixed(1)}" fill="#64748B" font-size="10" font-family="ui-monospace,monospace">${minV}%</text>
      <text x="${padL + 4}" y="${H - 8}" fill="#64748B" font-size="10" font-family="ui-monospace,monospace">${esc(fmtMesAno(C[0].d))}</text>
      <text x="${ex.toFixed(1)}" y="${H - 8}" fill="#F59E0B" font-size="10" text-anchor="middle" font-family="ui-monospace,monospace">${esc(fmtMesAno(ev.d))}</text>
      <text x="${W - padR - 4}" y="${H - 8}" fill="#64748B" font-size="10" text-anchor="end" font-family="ui-monospace,monospace">${esc(fmtMesAno(C[C.length - 1].d))}</text>
    </svg>`;
  }

  /** Gráfico SVG de ciclos de juros (Selic / Fed Funds) com fases sombreadas e marcador "estamos aqui". */
  function graficoCicloSvg(ciclo) {
    const P = ciclo?.pontos || [];
    if (P.length < 2) return '';
    const W = 740, H = 200, padL = 18, padR = 48, padT = 22, padB = 28;
    const pw = W - padL - padR, ph = H - padT - padB;
    const tMin = Date.parse(P[0].d), tMax = Math.max(tMin + 86400e3, Date.parse(P[P.length - 1].d));
    const maxV = Math.max(6, Math.ceil(Math.max(...P.map((x) => x.v)) * 1.15));
    const xOf = (dStr) => padL + ((Date.parse(dStr) - tMin) / (tMax - tMin)) * pw;
    const yOf = (v) => padT + ph - (v / maxV) * ph;
    const bands = (ciclo.fases || []).map((f) => {
      const x1 = Math.max(padL, xOf(f.de)), x2 = Math.min(W - padR, xOf(f.ate));
      const cor = f.tipo === 'alta' ? 'rgba(239,68,68,0.13)' : f.tipo === 'corte' ? 'rgba(16,185,129,0.13)' : 'rgba(148,163,184,0.08)';
      return `<rect x="${x1.toFixed(1)}" y="${padT}" width="${Math.max(2, x2 - x1).toFixed(1)}" height="${ph}" fill="${cor}"/>`;
    }).join('');
    const pts = P.map((p) => [xOf(p.d), yOf(p.v)]);
    const lineD = pts.map(([x, y], i) => (i === 0 ? 'M' : 'L') + x.toFixed(1) + ',' + y.toFixed(1)).join(' ');
    const [lx, ly] = pts[pts.length - 1];
    const anos = [2019, 2021, 2023, 2025, 2026].map((a) => {
      const x = xOf(`${a}-01-01`);
      return x >= padL && x <= W - padR ? `<text x="${x.toFixed(1)}" y="${H - 8}" fill="#64748B" font-size="10" text-anchor="middle" font-family="ui-monospace,monospace">${a}</text>` : '';
    }).join('');
    return `<svg viewBox="0 0 ${W} ${H}" class="ext1329-svg" role="img" aria-label="Ciclos ${esc(ciclo.nome)}">
      <rect x="0" y="0" width="${W}" height="${H}" rx="12" fill="#04070D"/>
      ${bands}
      <path d="${lineD}" fill="none" stroke="#F59E0B" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="8" fill="#F59E0B" opacity="0.24"/>
      <circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="4" fill="#FFF" stroke="#F59E0B" stroke-width="2"/>
      <text x="${W - padR + 6}" y="${(ly + 4).toFixed(1)}" fill="#F59E0B" font-size="10.5" font-weight="700" font-family="ui-monospace,monospace">${esc(ciclo.taxaAtual)}</text>
      ${anos}
    </svg>`;
  }

  function resumoTradesPeriodo(dataIso) {
    try {
      const t0 = Date.parse(String(dataIso || '') + 'T12:00:00Z');
      if (!Number.isFinite(t0)) return null;
      const de = t0 - 2 * 86400e3, ate = t0 + 7 * 86400e3;
      const trades = Array.isArray(w.S?.trades) ? w.S.trades : [];
      let n = 0, pl = 0;
      for (const tr of trades) {
        const dStr = String(tr?.dt || tr?.data || '').slice(0, 10);
        const ts = Date.parse(dStr + 'T12:00:00Z');
        if (!Number.isFinite(ts) || ts < de || ts > ate) continue;
        n++;
        pl += Number(tr.pl ?? tr.res ?? 0) || 0;
      }
      if (!n) return null;
      const plTxt = (pl >= 0 ? '+' : '−') + 'R$ ' + Math.abs(pl).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      return { n, pl, plTxt };
    } catch { return null; }
  }

  function renderLinhaTempo(D) {
    const evs = D?.maquina?.eventos || [];
    if (!evs.length) return '<div class="v4-card" style="padding:18px"><p class="mut">Toque em <b>Atualizar</b> para carregar a Linha do Tempo (2008–hoje).</p></div>';
    if (ST.evSel) {
      const ev = evs.find((x) => x.id === ST.evSel);
      if (ev) {
        const cm = CAT_META[ev.cat] || { n: 'EVENTO', cor: '#94A3B8' };
        const nota = lerNotaEv(ev.id);
        const meus = resumoTradesPeriodo(ev.d);
        const linhas = (ev.reacoes || []).map((r) => `<tr>
          <td><b>${esc(r.n)}</b></td>
          <td class="num ${corV(r.s1)}">${sinal(r.s1, 1)}</td>
          <td class="num ${corV(r.s4)}">${sinal(r.s4, 1)}</td>
          <td class="num ${corV(r.s12)}">${sinal(r.s12, 1)}</td>
          <td class="num ${temNum(r.pior) && Number(r.pior) !== 0 ? 'r' : 'mut'}">${sinal(r.pior, 1)}</td>
          <td class="num">${esc(r.voltou)}</td>
        </tr>`).join('');
        return `<section class="v4-card mt1341-det">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px">
            <button type="button" class="btn s" data-mt-back="1">← Linha do Tempo</button>
            <span class="mt1341-badge" style="color:${cm.cor};border-color:${cm.cor}44;background:${cm.cor}14">${cm.n} · ${esc(fmtMesAno(ev.d))}</span>
          </div>
          <h3 style="margin:0 0 6px;font-size:20px">${esc(ev.titulo)}</h3>
          <p class="sm mut" style="margin:0 0 12px;line-height:1.5">${esc(ev.resumo)}</p>
          ${meus ? `<div class="mt1347-meu-trade ${meus.pl >= 0 ? 'g' : 'r'}">📓 <b>Você operou nessa semana:</b> ${meus.n} trade${meus.n > 1 ? 's' : ''} · <b>${esc(meus.plTxt)}</b></div>` : ''}
          ${ev.curva?.length ? `<div class="sm mut" style="margin-bottom:6px;letter-spacing:.05em;text-transform:uppercase">${esc(ev.refNome || 'Ibovespa')} · antes e depois (semanas)</div><div class="ext1329-chartbox" style="margin-bottom:12px">${graficoEventoSvg(ev)}</div>` : ''}
          <div class="v4-tablewrap" style="overflow-x:auto;margin-bottom:12px">
            <table class="v4-table ext1329-tbl">
              <thead><tr><th>Ativo</th><th class="num">1 sem</th><th class="num">1 mês</th><th class="num">3 meses</th><th class="num">Pior mov.</th><th class="num">Voltou em</th></tr></thead>
              <tbody>${linhas}</tbody>
            </table>
          </div>
          <div class="mt1341-nota">
            <label for="mt1341-nota-inp" class="sm mut" style="display:block;margin-bottom:6px"><b>MINHA ANOTAÇÃO</b> · O que eu faria diferente se acontecesse hoje?</label>
            <textarea id="mt1341-nota-inp" data-mt-nota="${esc(ev.id)}" rows="3" placeholder="Registre sua regra de defesa, tamanho de mão ou oportunidade para eventos parecidos…">${esc(nota)}</textarea>
          </div>
          <div class="ext1329-acts" style="margin-top:10px">
            <button type="button" class="btn s" data-mt-ev-png="${esc(ev.id)}">⬇ Card PNG</button>
            <button type="button" class="btn s" data-mt-ev-tg="${esc(ev.id)}">✈ Enviar no Telegram</button>
            ${window.DiarioHistoricoUI ? `<button type="button" class="btn s" data-hist-ev="${esc(ev.id)}">🔎 Investigar: já aconteceu antes?</button>` : ''}
            <button type="button" class="btn" data-mt-modo="cenarios">Comparar com hoje →</button>
          </div>
        </section>`;
      }
    }
    const filtrados = ST.evCat === 'todos' ? evs : evs.filter((x) => x.cat === ST.evCat);
    const chips = [['todos', 'Todos'], ['crise', 'Crises'], ['juros', 'Juros'], ['guerra', 'Guerras'], ['noticia', 'Notícias'], ['eleicao', 'Eleições']].map(([k, n]) =>
      `<button type="button" class="btn s ${ST.evCat === k ? 'on' : ''}" data-mt-cat="${k}">${n}</button>`
    ).join('');
    const itens = filtrados.map((ev) => {
      const cm = CAT_META[ev.cat] || { n: 'EVENTO', cor: '#94A3B8' };
      const ib = ev.reacoes?.find((r) => r.k === 'ibov');
      const sp = ev.reacoes?.find((r) => r.k === 'spx');
      // Sem 1 mês de dados ainda: mostra a 1ª semana; sem nada, omite.
      const rot = (n, r) => (!r ? '' : temNum(r.s4) ? `${n} ${sinal(r.s4, 1)} (1m)` : temNum(r.s1) ? `${n} ${sinal(r.s1, 1)} (1 sem)` : '');
      const resumeNums = [rot('IBOV', ib), rot('S&P', sp)].filter(Boolean).join(' · ') || (ib || sp ? 'Reação ainda em formação' : '');
      const meus = resumoTradesPeriodo(ev.d);
      return `<button type="button" class="mt1341-ev" data-mt-ev="${esc(ev.id)}">
        <span class="mt1341-dot" style="border-color:${cm.cor}"></span>
        <div class="mt1341-ev-body">
          <div class="mt1341-ev-top">
            <small class="mut">${esc(fmtMesAno(ev.d))}</small>
            <span class="mt1341-tag" style="color:${cm.cor}">${cm.n}</span>
          </div>
          <b>${esc(ev.titulo)}</b>
          <p class="sm mut">${esc(ev.resumo)}</p>
          ${resumeNums ? `<small class="mt1341-nums">${esc(resumeNums)}</small>` : ''}
          ${meus ? `<small class="mt1347-ev-tr ${meus.pl >= 0 ? 'g' : 'r'}">📓 Você operou aqui: ${meus.n} trade${meus.n > 1 ? 's' : ''} (${esc(meus.plTxt)})</small>` : ''}
        </div>
      </button>`;
    }).join('');
    return `<section class="v4-card mt1341-tl-wrap">
      <div class="ext1329-fbar" role="group" aria-label="Filtrar eventos">${chips}</div>
      ${window.DiarioHistoricoUI ? '<div style="margin:8px 0"><button type="button" class="btn s" data-hist-geral="1">🔎 Perguntar à memória histórica</button></div>' : ''}
      <div class="mt1341-tl">${itens}</div>
    </section>`;
  }

  function renderJurosCenarios(D) {
    const M = D?.maquina || {};
    const ciclos = M.ciclos || {};
    const ciclo = ciclos[ST.cicloTab] || ciclos.selic;
    const fasesHtml = (ciclo?.fases || []).map((f) => {
      const isSel = ST.cicloSel === f.id || (!ST.cicloSel && f.atual);
      const cor = f.tipo === 'alta' ? '#EF4444' : f.tipo === 'corte' ? '#10B981' : '#94A3B8';
      const perfHtml = isSel && f.perf?.length
        ? `<div class="mt1341-perf">${f.perf.map((p) => `<span><small>${esc(p.n)}</small><b class="${corV(p.ret)}">${sinal(p.ret, 1)}</b></span>`).join('')}</div>`
        : '';
      return `<button type="button" class="mt1341-fase ${isSel ? 'on' : ''}" data-mt-fase="${esc(f.id)}">
        <div class="mt1341-fase-row">
          <b style="color:${cor}">${f.tipo.toUpperCase()}${f.atual ? ' · HOJE' : ''}</b>
          <small class="mut">${esc(fmtMesAno(f.de))} → ${esc(fmtMesAno(f.ate))}</small>
          <span>${esc(f.txt)}</span>
        </div>
        ${perfHtml}
      </button>`;
    }).join('');

    const proxBanner = PROX_GATILHO
      ? `<div class="mt1347-prox-banner">⏱️ <b>Próximo gatilho na agenda${PROX_GATILHO.dias === 0 ? ' (HOJE)' : PROX_GATILHO.dias === 1 ? ' (amanhã)' : ` (em ${PROX_GATILHO.dias} dias)`}:</b> ${PROX_GATILHO.pais} ${esc(PROX_GATILHO.titulo)} · ${esc(PROX_GATILHO.dataBr)} às ${esc(PROX_GATILHO.horaBr)}</div>`
      : '';

    const ultHtml = (M.ultimaVez || []).map((u) => {
      pedirProfit(u);
      const ehProx = PROX_GATILHO && new RegExp(PROX_GATILHO.tag, 'i').test(String(u.id || '') + ' ' + String(u.titulo || ''));
      return `
      <div class="mt1341-ult-card${ehProx ? ' mt1347-ult-prox' : ''}">
        <div class="sm mut" style="letter-spacing:.05em;text-transform:uppercase;display:flex;justify-content:space-between;align-items:center;gap:6px">
          <span>DA ÚLTIMA VEZ QUE… (${u.nCasos} casos)</span>
          ${ehProx ? '<span class="mt1347-prox-pill">PRÓXIMO NA AGENDA</span>' : ''}
        </div>
        <b style="display:block;margin:3px 0 2px">${esc(u.titulo)}</b>
        <div class="sm mut" style="margin-bottom:8px;white-space:normal">${esc(u.sub)}</div>
        <div class="v4-tablewrap" style="overflow-x:auto">
          <table class="v4-table ext1329-tbl">
            <thead><tr><th>Ativo</th><th class="num">1 sem</th><th class="num">1 mês</th></tr></thead>
            <tbody>${u.linhas.map((l) => `<tr><td>${esc(String(l.ativo || '').replace(' (proxy WIN)', ' (WIN)').replace(' (proxy WDO)', ' (WDO)'))}</td><td class="num ${corV(l.s1)}">${sinal(l.s1, 2)}</td><td class="num ${corV(l.s4)}">${sinal(l.s4, 1)}</td></tr>`).join('')}</tbody>
          </table>
        </div>
        ${profitHtml(u)}
      </div>`;
    }).join('');

    const compHtml = (M.hojeVsPassado || []).map((c, i) => {
      const chips = Object.values(c.depois || {}).map((x) =>
        `<span><small>${esc(x.n)} (1m)</small><b class="${corV(x.s4)}">${sinal(x.s4, 1)}</b></span>`
      ).join('');
      return `<div class="mt1341-comp-row">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <b><span class="mt1349-num" aria-label="Marca ${i + 1} no gráfico">${i + 1}</span> Semana de ${esc(fmtMesAno(c.d))} <small class="mut">(${esc(c.d)})</small></b>
          <span class="mt1341-sim">${c.sim}% parecido${c.distPct != null ? ` <small class="mut">(±${nBr(c.distPct, 1)} p.p.)</small>` : ''}</span>
        </div>
        <div class="mt1341-perf" style="margin-top:6px">${chips || '<small class="mut">Sem dados posteriores suficientes.</small>'}</div>
      </div>`;
    }).join('');

    // v1349: placar da amostra (quantas das semanas parecidas subiram/caíram 1 mês depois), sem virar probabilidade.
    const HVP = M.hojeVsPassado || [];
    const placar = [['ibov', 'Ibov'], ['spx', 'S&P'], ['brl', 'Dólar'], ['ouro', 'Ouro'], ['btc', 'BTC']].map(([k, n]) => {
      const v = HVP.map((c) => c.depois?.[k]?.s4).filter(temNum).map(Number);
      if (!v.length) return '';
      const sub = v.filter((x) => x > 0).length, cai = v.filter((x) => x < 0).length;
      return `<span><small>${n} (1m)</small><b>${sub} ↑ · ${cai} ↓</b></span>`;
    }).filter(Boolean).join('');
    const placarHtml = placar ? `<div class="mt1341-placar">
        <div class="sm mut" style="margin-bottom:6px">Placar das ${HVP.length} semanas (1 mês depois): quantas subiram ↑ e quantas caíram ↓</div>
        <div class="mt1341-perf">${placar}</div>
        <p class="sm mut" style="margin:8px 0 0">Amostra de ${HVP.length} casos: mostra o que já aconteceu, não é probabilidade. As linhas tracejadas 1–3 no gráfico dos Termômetros mostram onde cada semana fica.</p>
      </div>` : '';

    return `
      <section class="v4-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px">
          <div>
            <small class="ext1329-kick">CICLOS DE JUROS</small>
            <h3 style="margin:2px 0 0">${esc(ciclo?.nome || 'Selic / Fed')}</h3>
            <small class="mut">${esc(ciclo?.statusAtual || '')}</small>
            ${ciclo?.fonte ? `<small class="mut" style="display:block">Fonte: ${esc(ciclo.fonte)}</small>` : ''}
          </div>
          <div class="ext1329-fbar" style="margin:0">
            <button type="button" class="btn s ${ST.cicloTab === 'selic' ? 'on' : ''}" data-mt-ciclo="selic">Selic</button>
            <button type="button" class="btn s ${ST.cicloTab === 'fed' ? 'on' : ''}" data-mt-ciclo="fed">Fed</button>
          </div>
        </div>
        ${ciclo ? `<div class="ext1329-chartbox" style="margin-bottom:10px">${graficoCicloSvg(ciclo)}</div>` : ''}
        <div class="mt1341-fases">${fasesHtml || '<p class="mut sm">Toque em Atualizar para calcular os ciclos.</p>'}</div>
      </section>
      <section class="v4-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">
          <div>
            <small class="ext1329-kick">HOJE × PASSADO</small>
            <h3 style="margin:2px 0 0">3 semanas históricas mais parecidas com hoje</h3>
            <small class="mut">Compara o percentil de cada termômetro com o de hoje (só semanas com todos eles) · semelhança = 100 − distância média em pontos de percentil · o que veio 1 mês depois</small>
          </div>
        </div>
        <div class="mt1341-comp">${compHtml || '<p class="mut sm">Sem semanas comparáveis ainda.</p>'}</div>
        ${placarHtml}
        <div class="ext1329-acts" style="margin-top:10px">
          <button type="button" class="btn s" data-mt-an-png="1">⬇ Card PNG</button>
          <button type="button" class="btn s" data-mt-an-tg="1">✈ Telegram</button>
          <button type="button" class="btn s" data-c561="analogia">🗞 Capa Revista</button>
          <button type="button" class="btn" data-mt-aurea="1">${ICO.aurea}Pedir leitura à Áurea</button>
        </div>
      </section>
      <section class="v4-card">
        ${proxBanner}
        <div class="mt1341-ult-grid">${ultHtml || '<p class="mut sm">Sem dados de choques macro.</p>'}</div>
      </section>
      ${renderBcScorecard()}`;
  }

  /* ---------- v1677: Placar dos Bancos Centrais (Pré-Reunião × Pós-Reunião · Zero Supabase) ---------- */
  const BC_LS_KEY = 'dt-bc-scorecard-v1677';
  const BC_JSON_URLS = [
    'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/bancos-centrais-scorecard.json',
    './dados-publicos/bancos-centrais-scorecard.json',
  ];
  const BC_SCORE_META = {
    right:  { lbl: 'Certo',   cor: '#10b981', bg: 'rgba(16,185,129,.12)', bd: 'rgba(16,185,129,.42)' },
    partly: { lbl: 'Parcial', cor: '#f59e0b', bg: 'rgba(245,158,11,.12)', bd: 'rgba(245,158,11,.42)' },
    wrong:  { lbl: 'Errado',  cor: '#f43f5e', bg: 'rgba(244,63,94,.12)',  bd: 'rgba(244,63,94,.42)' },
    pend:   { lbl: 'Pendente', cor: '#94a3b8', bg: 'rgba(148,163,184,.10)', bd: 'rgba(148,163,184,.30)' },
  };

  function normBcTxt(s) {
    return String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function pontuarBcPorCodigo(prev, real) {
    const tPrev = Date.parse(prev?.travadoEm || '');
    const tReal = Date.parse(real?.divulgadoEm || '');
    const valido = Number.isFinite(tPrev) && Number.isFinite(tReal) ? tPrev < tReal : false;
    const decPrev = normBcTxt(prev?.decisao);
    const decReal = normBcTxt(real?.decisao);
    const plcPrev = String(prev?.placar || '').replace(/\s+/g, '');
    const plcReal = String(real?.placar || '').replace(/\s+/g, '');
    const decisaoScore = (!decPrev || !decReal) ? 'pend' : (decPrev === decReal ? 'right' : 'wrong');
    const placarScore = (!plcPrev || !plcReal) ? 'pend' : (plcPrev === plcReal ? 'right' : 'wrong');
    return { valido, decisaoScore, placarScore };
  }

  function lerBcLocal() {
    try {
      const a = JSON.parse(localStorage.getItem(BC_LS_KEY) || '[]');
      return Array.isArray(a) ? a : [];
    } catch { return []; }
  }

  function salvarBcLocal(arr) {
    try { localStorage.setItem(BC_LS_KEY, JSON.stringify(arr.slice(0, 40))); } catch {}
  }

  async function carregarBcScorecard(force = false) {
    if (ST.bcLoad) return ST.bcDados;
    if (!force && ST.bcDados) return ST.bcDados;
    ST.bcLoad = true;
    try {
      for (const u of BC_JSON_URLS) {
        try {
          const url = force ? u + (u.includes('?') ? '&' : '?') + '_t=' + Date.now() : u;
          const r = await fetch(url, { cache: force ? 'no-store' : 'default' });
          if (!r.ok) continue;
          const j = await r.json();
          if (Array.isArray(j?.reunioes)) {
            ST.bcDados = j;
            return ST.bcDados;
          }
        } catch {}
      }
      if (!ST.bcDados) ST.bcDados = { schema: 1, reunioes: [] };
    } finally {
      ST.bcLoad = false;
      if (ST.modo === 'cenarios') repinta();
    }
    return ST.bcDados;
  }

  function bcListaBanco(bc) {
    const pub = Array.isArray(ST.bcDados?.reunioes) ? ST.bcDados.reunioes : [];
    const loc = lerBcLocal();
    return [...loc, ...pub]
      .filter((r) => String(r?.banco || '').toUpperCase() === bc)
      .sort((a, b) => String(b?.dataReuniao || '').localeCompare(String(a?.dataReuniao || '')));
  }

  function pontuarTextoBc(prevTxt, realTxt) {
    const a = normBcTxt(prevTxt);
    const b = normBcTxt(realTxt);
    if (!a || !b) return 'pend';
    const stop = new Set(['para', 'com', 'que', 'uma', 'mais', 'menos', 'como', 'sobre', 'entre', 'apos', 'após', 'ante', 'pelo', 'pela', 'sendo', 'esta', 'está', 'esse', 'essa', 'isso']);
    const tokens = [...new Set(a.replace(/[^a-z0-9áéíóúâêôãõç\s-]/gi, ' ').split(/\s+/).filter((t) => t.length >= 4 && !stop.has(t)))];
    if (!tokens.length) return a === b ? 'right' : 'partly';
    const ratio = tokens.filter((t) => b.includes(t)).length / tokens.length;
    return ratio >= 0.6 ? 'right' : ratio >= 0.25 ? 'partly' : 'wrong';
  }

  const BC_NOMES = {
    COPOM: 'Copom (BCB)',
    FOMC: 'FOMC (Fed)',
    BOJ: 'BoJ (Japão)',
    BCE: 'BCE (Europa)',
    BOE: 'BoE (Reino Unido)',
  };

  function renderBcScorecard() {
    if (!ST.bcDados && !ST.bcLoad) setTimeout(() => carregarBcScorecard(false), 0);
    const bc = BC_NOMES[ST.bcTab] ? ST.bcTab : 'COPOM';
    const nomeBc = BC_NOMES[bc];
    const lista = bcListaBanco(bc);
    const rec = lista[0] || null;
    const taxaRef = ST.bcDados?.taxas_ref?.[bc] || null;

    let resumoHtml = '';
    let tabelaHtml = '';
    if (rec) {
      const sc = rec.real ? pontuarBcPorCodigo(rec.prev, rec.real) : null;
      const argSc = rec.argScore || (rec.real ? pontuarTextoBc(rec.prev?.argumentos, rec.real?.argumentos) : 'pend');
      const gatSc = rec.gatScore || (rec.real ? pontuarTextoBc(rec.prev?.gatilhos, rec.real?.gatilhos || rec.real?.argumentos) : 'pend');
      const tomSc = rec.tomScore || (rec.real ? pontuarTextoBc(rec.prev?.tom, rec.real?.tom) : 'pend');
      const linhas = [
        ['Decisão', rec.prev?.decisao || '—', rec.real?.decisao || 'Aguardando divulgação', sc ? sc.decisaoScore : 'pend', 'por código'],
        ['Placar de votos', rec.prev?.placar || '—', rec.real?.placar || 'Aguardando ata/comunicado', sc ? sc.placarScore : 'pend', 'por código'],
      ];
      if (rec.prev?.argumentos || rec.real?.argumentos) {
        linhas.push(['Argumentos centrais', rec.prev?.argumentos || '—', rec.real?.argumentos || 'Aguardando', argSc, 'texto']);
      }
      if (rec.prev?.gatilhos || rec.real?.gatilhos) {
        linhas.push(['Gatilhos de mudança', rec.prev?.gatilhos || '—', rec.real?.gatilhos || 'Aguardando', gatSc, 'texto']);
      }
      if (rec.prev?.tom || rec.real?.tom) {
        linhas.push(['Tom / Guidance', rec.prev?.tom || '—', rec.real?.tom || 'Aguardando', tomSc, 'texto']);
      }
      const cont = { right: 0, partly: 0, wrong: 0 };
      linhas.forEach((l) => { if (cont[l[3]] != null) cont[l[3]] += 1; });
      resumoHtml = `<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:8px 0">
        <span style="font-size:11.5px;font-weight:700">Reunião ${esc(rec.dataReuniao || '—')}</span>
        ${sc ? `<span style="font-size:10.5px;padding:2px 7px;border-radius:99px;border:1px solid ${sc.valido ? 'rgba(16,185,129,.4)' : 'rgba(244,63,94,.4)'};color:${sc.valido ? '#10b981' : '#f43f5e'}">${sc.valido ? '✓ Travado antes da decisão' : '⚠ Pós-data (não conta no histórico)'}</span>` : '<span class="mut" style="font-size:11px">Pré-reunião travada — aguardando resultado</span>'}
        <small class="mut">${cont.right} certo(s) · ${cont.partly} parcial(is) · ${cont.wrong} errado(s)</small>
      </div>`;
      tabelaHtml = `<div class="v4-tablewrap"><table class="ext1329-tbl">
        <thead><tr><th>Ponto</th><th>O que dissemos antes</th><th>O que aconteceu</th><th>Placar</th></tr></thead>
        <tbody>${linhas.map(([p, dito, real, k, tipo]) => {
          const m = BC_SCORE_META[k] || BC_SCORE_META.pend;
          return `<tr>
            <td><b>${esc(p)}</b><small class="mut" style="display:block;font-size:10px">${esc(tipo)}</small></td>
            <td class="sm">${esc(dito)}</td>
            <td class="sm mut">${esc(real)}</td>
            <td><span style="font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:99px;color:${m.cor};background:${m.bg};border:1px solid ${m.bd}">${m.lbl}</span></td>
          </tr>`;
        }).join('')}</tbody>
      </table></div>`;
    } else {
      tabelaHtml = `<p class="sm mut" style="margin:8px 0 0">Nenhuma previsão travada ainda para <b>${esc(nomeBc)}</b>. Clique em <b>+ Pré-reunião</b> para registrar antes da próxima decisão — nenhuma previsão passada é inventada.</p>`;
    }

    const formPre = ST.bcForm === 'pre' ? `
      <div style="margin-top:10px;padding:12px;border-radius:10px;border:1px solid var(--bd,rgba(148,163,184,.25));display:grid;gap:8px">
        <b style="font-size:12.5px">Travar pré-reunião · ${esc(nomeBc)}</b>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px">
          <label class="sm">Data da reunião<input id="bc-pre-data" type="date" value="${new Date().toISOString().slice(0, 10)}"></label>
          <label class="sm">Decisão esperada<input id="bc-pre-dec" placeholder="ex.: manter, corte 25 bps"></label>
          <label class="sm">Placar esperado<input id="bc-pre-plc" placeholder="ex.: 7-2 ou 9-0"></label>
        </div>
        <label class="sm">Argumentos centrais<input id="bc-pre-arg" placeholder="Resumo curto do porquê"></label>
        <label class="sm">Gatilhos de mudança<input id="bc-pre-gat" placeholder="ex.: CPI > 3,8% ou IPCA serviços"></label>
        <label class="sm">Tom esperado do comunicado<input id="bc-pre-tom" placeholder="ex.: neutro, hawkish, dovish"></label>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="button" class="btn s" data-bc-pre-save="1">Salvar e travar agora</button>
          <button type="button" class="btn s" data-bc-form="">Cancelar</button>
        </div>
      </div>` : '';

    const formPos = (ST.bcForm === 'pos' && rec) ? `
      <div style="margin-top:10px;padding:12px;border-radius:10px;border:1px solid var(--bd,rgba(148,163,184,.25));display:grid;gap:8px">
        <b style="font-size:12.5px">Conferir resultado oficial · ${esc(nomeBc)} (${esc(rec.dataReuniao || '')})</b>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px">
          <label class="sm">Decisão real<input id="bc-pos-dec" value="${esc(rec.real?.decisao || '')}" placeholder="ex.: manter, corte 25 bps"></label>
          <label class="sm">Placar real<input id="bc-pos-plc" value="${esc(rec.real?.placar || '')}" placeholder="ex.: 5-4"></label>
          <label class="sm">Data/hora oficial (UTC)<input id="bc-pos-dt" type="text" value="${esc(rec.real?.divulgadoEm || new Date().toISOString())}"></label>
        </div>
        <label class="sm">Resumo do comunicado / argumentos<input id="bc-pos-arg" value="${esc(rec.real?.argumentos || '')}" placeholder="O que o BC enfatizou de fato"></label>
        <label class="sm">Tom / Guidance real<input id="bc-pos-tom" value="${esc(rec.real?.tom || '')}" placeholder="ex.: manteve porta aberta para alta"></label>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="button" class="btn s" data-bc-pos-save="1">Pontuar por código</button>
          <button type="button" class="btn s" data-bc-form="">Cancelar</button>
        </div>
      </div>` : '';

    const tabsBc = [
      ['COPOM', 'Copom'],
      ['FOMC', 'FOMC'],
      ['BOJ', 'BoJ'],
      ['BCE', 'BCE'],
      ['BOE', 'BoE'],
    ].map(([id, lbl]) => `<button type="button" class="btn s ${bc === id ? 'on' : ''}" data-bc-tab="${id}" style="${bc === id ? 'background:#d97706;color:#fff;border-color:#b45309;font-weight:700' : 'color:var(--fg,#1e293b);border-color:var(--bd,rgba(100,116,139,.45))'}">${lbl}</button>`).join('');

    return `
      <section class="v4-card" style="padding:16px">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:8px">
          <div>
            <small class="ext1329-kick">PRESTAÇÃO DE CONTAS · 5 BANCOS CENTRAIS</small>
            <h3 style="margin:2px 0 3px;font-size:15.5px">Placar dos Bancos Centrais · ${esc(nomeBc)}</h3>
            <small class="mut">Decisão e placar são pontuados por código; argumentos, gatilhos e tom por palavras-chave oficiais.${taxaRef ? ` · Taxa ref.: <b>${esc(taxaRef.taxa)}</b> (${esc(taxaRef.data || '')})` : ''}</small>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px">${tabsBc}</div>
        </div>
        ${resumoHtml}
        ${tabelaHtml}
        ${formPre}
        ${formPos}
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px">
          <button type="button" class="btn s" data-bc-form="pre" style="color:var(--fg,#1e293b);border-color:var(--bd,rgba(100,116,139,.45));font-weight:600">+ Pré-reunião</button>
          ${rec ? '<button type="button" class="btn s" data-bc-form="pos" style="color:var(--fg,#1e293b);border-color:var(--bd,rgba(100,116,139,.45))">Conferir resultado</button>' : ''}
          ${rec ? `<button type="button" class="btn s" data-bc-png="1" style="color:var(--fg,#1e293b);border-color:var(--bd,rgba(100,116,139,.45))">${ICO.baixar}Baixar card</button><button type="button" class="btn s" data-bc-tg="1" style="color:var(--fg,#1e293b);border-color:var(--bd,rgba(100,116,139,.45))">${ICO.enviar}Telegram</button>` : ''}
          ${rec && rec.local ? `<button type="button" class="btn s" data-bc-del="${esc(rec.id)}">Remover</button>` : ''}
        </div>
      </section>`;
  }

  function gerarCardBcScorecardPng(bc, rec) {
    const W = 1080, H = 1350;
    const cv = d.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    const g = c.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#0b1020'); g.addColorStop(1, '#131d33');
    c.fillStyle = g; c.fillRect(0, 0, W, H);

    const sc = rec.real ? pontuarBcPorCodigo(rec.prev, rec.real) : null;
    c.fillStyle = '#c9a66b'; c.font = '700 22px ui-monospace,monospace';
    c.fillText(`DIÁRIO DE TRADER · ${bc} · PLACAR AUDITÁVEL`, 64, 86);
    c.fillStyle = '#f8fafc'; c.font = '800 46px system-ui,sans-serif';
    c.fillText(`${bc === 'FOMC' ? 'FOMC (Fed)' : 'Copom (BCB)'} · ${rec.dataReuniao || ''}`, 64, 150);
    c.fillStyle = '#94a3b8'; c.font = '600 22px system-ui,sans-serif';
    c.fillText(sc ? (sc.valido ? '✓ Pré-reunião travada antes da decisão' : '⚠ Registro pós-data') : 'Pré-reunião travada — aguardando decisão', 64, 194);

    const rows = [
      ['Decisão', rec.prev?.decisao || '—', rec.real?.decisao || 'Aguardando', sc ? sc.decisaoScore : 'pend'],
      ['Placar', rec.prev?.placar || '—', rec.real?.placar || 'Aguardando', sc ? sc.placarScore : 'pend'],
      ['Argumentos', rec.prev?.argumentos || '—', rec.real?.argumentos || 'Aguardando', rec.argScore || 'pend'],
      ['Tom', rec.prev?.tom || '—', rec.real?.tom || 'Aguardando', rec.tomScore || 'pend'],
    ];
    let y = 250;
    rows.forEach(([pt, dito, real, sk]) => {
      const m = BC_SCORE_META[sk] || BC_SCORE_META.pend;
      c.fillStyle = 'rgba(22,32,51,.92)'; c.fillRect(64, y, W - 128, 210);
      c.strokeStyle = m.bd; c.lineWidth = 2; c.strokeRect(64, y, W - 128, 210);
      c.fillStyle = '#c9a66b'; c.font = '700 22px ui-monospace,monospace';
      c.fillText(pt.toUpperCase(), 94, y + 42);
      c.fillStyle = m.cor; c.font = '700 22px ui-monospace,monospace';
      c.textAlign = 'right'; c.fillText(m.lbl.toUpperCase(), W - 94, y + 42); c.textAlign = 'left';
      c.fillStyle = '#cbd5e1'; c.font = '600 21px system-ui,sans-serif';
      c.fillText(`Previsto: ${String(dito).slice(0, 62)}`, 94, y + 102);
      c.fillStyle = '#f8fafc'; c.font = '600 21px system-ui,sans-serif';
      c.fillText(`Realizado: ${String(real).slice(0, 62)}`, 94, y + 150);
      y += 238;
    });
    c.fillStyle = '#64748b'; c.font = '500 19px ui-monospace,monospace';
    c.fillText('Decisão e placar pontuados por código · Zero Supabase', 64, H - 56);
    return cv.toDataURL('image/png');
  }

  /* v1349 — WIN/WDO reais do Profit (ponte → D1 privado, 1 min) no caso mais recente de cada choque.
   * Só para quem está logado e tem a ponte ligada; cálculo no aparelho; cache local de 6 h. Nada no Supabase. */
  const SYNC = 'https://diario-sync.lucianosilva43567.workers.dev';
  const PROFIT_TTL = 6 * 3600e3;
  const brtData = (tsSeg) => new Date(tsSeg * 1000 - 3 * 3600e3).toISOString().slice(0, 10);
  const dtBr = (iso) => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '');
  async function velasProfit(nomes, desdeSeg, sig) {
    try { if (typeof tok === 'function') await tok(); } catch {}
    const at = typeof SESS !== 'undefined' && SESS ? SESS.at : null;
    if (!at) return { semConta: true };
    for (const nome of nomes) {
      const q = new URLSearchParams({ ticker: nome, from: String(Math.floor(desdeSeg)), limit: '1000', offset: '0' });
      const r = await fetch(SYNC + '/v1/profit-candles?' + q, { headers: { Authorization: 'Bearer ' + at, Accept: 'application/json' }, credentials: 'omit', cache: 'no-store', signal: sig });
      if (!r.ok) continue;
      const j = await r.json().catch(() => ({}));
      const L = (Array.isArray(j.candles) ? j.candles : []).map((x) => ({ t: +x.t, o: +x.o, c: +x.c })).filter((x) => x.t > 0 && x.c > 0);
      if (L.length >= 5) return { velas: L, nome };
    }
    return { velas: [] };
  }
  async function reacaoProfit(raiz, data, sig) {
    const d0 = Date.parse(data + 'T00:00:00-03:00') / 1000;
    const a = await velasProfit([raiz + 'FUT', raiz], d0 - 4 * 86400, sig);
    if (a.semConta) return { semConta: true };
    const dias = {};
    for (const v of a.velas || []) (dias[brtData(v.t)] = dias[brtData(v.t)] || []).push(v);
    const doDia = dias[data];
    if (!doDia?.length) return null;
    const antes = Object.keys(dias).filter((k) => k < data).sort().pop();
    const base = antes ? dias[antes][dias[antes].length - 1].c : doDia[0].o;
    const baseRot = antes ? 'fechamento de ' + dtBr(antes) : 'abertura do dia';
    const out = { raiz, base, baseRot, d0: doDia[doDia.length - 1].c, fonte: a.nome };
    const b = await velasProfit([a.nome], d0 + 7 * 86400, sig).catch(() => null);
    const dSem = (b?.velas || []).length ? brtData(b.velas[0].t) : null;
    if (dSem) {
      const doSem = b.velas.filter((v) => brtData(v.t) === dSem);
      out.sem = doSem[doSem.length - 1].c; out.semData = dSem;
    }
    return out;
  }
  function pedirProfit(u) {
    const data = u?.ultimaData;
    if (!data || ST.profit[u.id]) return;
    const k = 'mt1349-profit-' + u.id + '-' + data;
    try {
      const c = JSON.parse(localStorage.getItem(k) || 'null');
      if (c && Date.now() - c.em < PROFIT_TTL) { ST.profit[u.id] = c; return; }
    } catch {}
    ST.profit[u.id] = { status: 'carregando', data };
    const ac = new AbortController();
    const tm = setTimeout(() => ac.abort(), 20000);
    Promise.all([reacaoProfit('WIN', data, ac.signal), reacaoProfit('WDO', data, ac.signal)])
      .then(([win, wdo]) => {
        const semConta = win?.semConta || wdo?.semConta;
        const r = { status: semConta ? 'semConta' : win || wdo ? 'ok' : 'vazio', data, win: win?.semConta ? null : win, wdo: wdo?.semConta ? null : wdo, em: Date.now() };
        ST.profit[u.id] = r;
        if (r.status !== 'semConta') { try { localStorage.setItem(k, JSON.stringify(r)); } catch {} }
      })
      .catch(() => { ST.profit[u.id] = { status: 'erro', data }; })
      .finally(() => { clearTimeout(tm); if (ST.modo === 'cenarios') repinta(); });
  }
  function profitHtml(u) {
    const P = ST.profit[u.id];
    if (!u?.ultimaData || !P) return '';
    const cab = `<div class="sm mut" style="margin:10px 0 6px">Seu WIN/WDO real no caso mais recente (${esc(dtBr(u.ultimaData))}) · Profit 1 min</div>`;
    if (P.status === 'carregando') return cab + '<p class="sm mut" style="margin:0">Buscando no histórico da ponte do Profit…</p>';
    if (P.status === 'semConta') return cab + '<p class="sm mut" style="margin:0">Entre na conta para ver o WIN/WDO gravado pela sua ponte do Profit.</p>';
    if (P.status !== 'ok') return cab + '<p class="sm mut" style="margin:0">A ponte do Profit não gravou WIN/WDO nesse dia. Os números acima usam Ibovespa e dólar à vista como referência.</p>';
    const linha = (x, n, dec) => {
      if (!x) return `<tr><td>${n}</td><td class="num mut">—</td><td class="num mut">—</td></tr>`;
      const pct = (v) => (v / x.base - 1) * 100;
      const pts = (v) => { const d = v - x.base; return (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(d).toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + ' pts'; };
      const cel = (v) => (temNum(v) ? `<td class="num ${corV(pct(v))}">${pts(v)} <small>(${sinal(pct(v), 2)})</small></td>` : '<td class="num mut">—</td>');
      return `<tr><td>${n} <small class="mut">desde o ${esc(x.baseRot)}</small></td>${cel(x.d0)}${cel(x.sem)}</tr>`;
    };
    return cab + `<div class="v4-tablewrap" style="overflow-x:auto"><table class="v4-table ext1329-tbl">
      <thead><tr><th>Contrato</th><th class="num">No dia</th><th class="num">1 sem</th></tr></thead>
      <tbody>${linha(P.win, 'WIN', 0)}${linha(P.wdo, 'WDO', 1)}</tbody></table></div>
      <p class="sm mut" style="margin:6px 0 0">1 caso real seu, não é média.</p>`;
  }

  /* v1349 — Aviso no Início em dia de payroll, CPI dos EUA ou Copom: mostra o "Da última vez que…" do dado.
   * Lê a agenda pública (Cloudflare, cache local 15 min) e só baixa a Máquina do Tempo se houver dado hoje. */
  const REGRAS_HOJE = [
    { id: 'payroll_fraco', nome: 'Payroll dos EUA', p: 'US', re: /non ?farm payrolls?|payroll|folha de pagamento n[ãa]o agr[íi]cola/i, nao: /productivity|produtividade|private|privad|adp/i },
    { id: 'cpi_quente', nome: 'CPI dos EUA', p: 'US', re: /^(cpi|infla[çc][ãa]o ao consumidor \(cpi\)( mensal| anual)?)$/i, nao: /cleveland|n[úu]cleo|core/i },
    { id: 'copom_hawk', nome: 'Decisão do Copom', p: 'BR', re: /decis[ãa]o de juros|copom|taxa selic/i, nao: null },
  ];
  const LS_HOJE_FECHOU = 'mt1349-hoje-fechado';
  let agendaHoje = null, agendaCarregando = false;
  const hojeBrt = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  async function carregarAgendaHoje() {
    if (agendaCarregando) return;
    agendaCarregando = true;
    try {
      const j = w.DiarioPublico?.get
        ? await w.DiarioPublico.get('/v1/agenda?semana=0', { ttl: 15 * 6e4 })
        : await fetch(API + '/v1/agenda?semana=0', { credentials: 'omit', signal: AbortSignal.timeout(15000) }).then((r) => (r.ok ? r.json() : null));
      const hoje = hojeBrt();
      const evs = Array.isArray(j?.eventos) ? j.eventos : [];
      const achados = [];
      for (const R of REGRAS_HOJE) {
        const e = evs.find((x) => x?.p === R.p && String(x?.em || '') && new Date(Date.parse(x.em) - 3 * 3600e3).toISOString().slice(0, 10) === hoje &&
          (R.re.test(String(x.t || '')) || R.re.test(String(x.orig || ''))) && !(R.nao && (R.nao.test(String(x.t || '')) || R.nao.test(String(x.orig || '')))));
        if (e) achados.push({ ...R, em: e.em });
      }
      agendaHoje = { dia: hoje, achados };
      if (achados.length && !ST.dados) await carregar(false);
    } catch { agendaHoje = { dia: hojeBrt(), achados: [] }; }
    finally { agendaCarregando = false; montarAvisoHoje(); }
  }
  function montarAvisoHoje() {
    const app = d.querySelector('#app:not(.v503-fantasma)');
    const ex = d.getElementById('mt1349-hoje');
    const t = typeof tab !== 'undefined' ? tab : '';
    if (!app || t !== 'inicio' || w.DIARIO_DEMO) { ex?.remove(); return; }
    if (!agendaHoje || agendaHoje.dia !== hojeBrt()) { ex?.remove(); void carregarAgendaHoje(); return; }
    const ult = ST.dados?.maquina?.ultimaVez || [];
    const itens = agendaHoje.achados.map((a) => ({ a, u: ult.find((u) => u.id === a.id) })).filter((x) => x.u);
    let fechado = '';
    try { fechado = localStorage.getItem(LS_HOJE_FECHOU) || ''; } catch {}
    if (!itens.length || fechado === agendaHoje.dia) { ex?.remove(); return; }
    const key = agendaHoje.dia + '|' + itens.map((x) => x.a.id).join(',');
    const el = ex || d.createElement('section');
    if (el.getAttribute('data-k') !== key) {
      el.id = 'mt1349-hoje';
      el.className = 'v4-card mt1349-hoje';
      el.setAttribute('aria-label', 'Dado econômico importante hoje');
      el.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
          <div style="min-width:0"><small class="ext1329-kick">HOJE · MÁQUINA DO TEMPO</small>
          <h3 style="margin:2px 0 0">${itens.map((x) => esc(x.a.nome) + ' às ' + new Date(Date.parse(x.a.em)).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })).join(' · ')}</h3></div>
          <button type="button" class="btn s" data-mt-hoje-fechar="1" aria-label="Dispensar aviso de hoje">${ico('<path d="M6 6l12 12M18 6L6 18"/>').replace('margin-right:6px', 'margin:0')}</button>
        </div>
        ${itens.map(({ u }) => `<div style="margin-top:10px"><div class="sm mut" style="white-space:normal">Se repetir o padrão “${esc(u.titulo)}”: média de ${u.nCasos} casos anteriores (não é probabilidade)</div>
          <div class="mt1341-perf" style="margin-top:6px">${u.linhas.map((l) => `<span><small>${esc(String(l.ativo || '').replace(/ \(proxy (WIN|WDO)\)/, ''))} 1 sem</small><b class="${corV(l.s1)}">${sinal(l.s1, 2)}</b></span>`).join('')}</div></div>`).join('')}
        <div class="ext1329-acts" style="margin-top:10px"><button type="button" class="btn s" data-navroute="mercado:ext" data-mt-hoje-ir="1">Ver na Máquina do Tempo</button></div>`;
      el.setAttribute('data-k', key);
    }
    if (el.parentNode !== app) {
      const liq = d.getElementById('liq-sys-banner');
      if (liq && liq.parentNode === app) liq.after(el); else app.prepend(el);
    }
  }
  // Roda junto com a renderização (síncrono) — §10.4.
  if (w.TraderUI?.onRender) w.TraderUI.onRender('mt1349-hoje', montarAvisoHoje);
  setTimeout(montarAvisoHoje, 600);
  d.addEventListener('diario:render', montarAvisoHoje);
  // Captura: escolhe a sub-aba antes de o roteador desenhar a Máquina do Tempo.
  d.addEventListener('click', (ev) => {
    if (ev.target?.closest?.('[data-mt-hoje-ir]')) { ST.modo = 'cenarios'; ST.evSel = ''; return; }
    if (ev.target?.closest?.('[data-mt-hoje-fechar]')) {
      try { localStorage.setItem(LS_HOJE_FECHOU, hojeBrt()); } catch {}
      d.getElementById('mt1349-hoje')?.remove();
    }
  }, true);

  /* ---------- v1552: Marcos Históricos ("Nível Não Visto Desde..."), Valuation em Contexto 20a e Comparativo Setorial CVM ---------- */
  const PRESETS_SETORIAIS = Object.freeze({
    educacao: { n: 'Educação', tks: 'CSED3, VTRU3, YDUQ3, COGN3' },
    mineracao: { n: 'Mineração & Siderurgia', tks: 'VALE3, CSNA3, GGBR4, USIM5' },
    petroleo: { n: 'Petróleo & Gás', tks: 'PETR4, PRIO3, RECV3, BRAV3' },
    bancos: { n: 'Bancos', tks: 'ITUB4, BBAS3, BBDC4, SANB11' },
    varejo: { n: 'Varejo & Consumo', tks: 'LREN3, RADL3, ABEV3, MGLU3' },
    eletricas: { n: 'Elétricas', tks: 'AXIA3, EGIE3, EQTL3, TAEE11' },
  });
  const CORES_SET = ['#22C55E', '#38BDF8', '#F97316', '#A78BFA', '#F43F5E', '#EAB308'];

  const RAW_BASE_V1554 = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/';
  async function fetchPublicJsonV1554(relPath, timeoutMs = 14000) {
    for (const url of [RAW_BASE_V1554 + relPath, relPath]) {
      try {
        const r = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(timeoutMs) });
        if (r.ok) return await r.json();
      } catch {}
    }
    return null;
  }

  async function carregarMarcosV1552(forcar = false) {
    if ((ST.marcosDados && !forcar) || ST.marcosLoad) return;
    ST.marcosLoad = true;
    ST.marcosErro = '';
    if (forcar) repinta();
    try {
      const j = await fetchPublicJsonV1554('dados-publicos/marcos-historicos.json', 14000);
      if (j && Array.isArray(j.itens)) ST.marcosDados = j;
      else ST.marcosErro = 'Não foi possível carregar os Marcos Históricos agora.';
    } catch { ST.marcosErro = 'Erro de rede ao carregar Marcos Históricos.'; }
    finally { ST.marcosLoad = false; if (ST.modo === 'marcos') repinta(); }
  }

  async function carregarValuationCrisesV1579(forcar = false) {
    if ((ST.vcDados && !forcar) || ST.vcLoad) return;
    ST.vcLoad = true;
    ST.vcErro = '';
    if (forcar) repinta();
    try {
      const j = await fetchPublicJsonV1554('dados-publicos/valuation-crises-b3.json', 14000);
      if (j && j.base_atual) ST.vcDados = j;
      else ST.vcErro = 'Não foi possível carregar o Estudo Vivo P/L agora.';
    } catch { ST.vcErro = 'Erro de rede ao carregar o Estudo Vivo P/L.'; }
    finally { ST.vcLoad = false; if (ST.modo === 'valuation_crises') repinta(); }
  }

  function calcValuationLiveV1579(vc) {
    if (!vc || !vc.base_atual) return null;
    const b = vc.base_atual;
    const pfIbov = Number(ST.profit?.IBOV?.px || ST.profit?.['IBOV.SA']?.px || 0);
    const ibov = pfIbov > 50000 ? pfIbov : b.ibov;
    const factor = ibov / b.ibov;
    const plCheio = b.pl_cheio_1y * factor;
    const plEx = b.pl_ex_comm_mid * factor;
    const ey = 100 / Math.max(0.1, plCheio);
    const ntnb = b.ntnb_real;
    const erp = ey - ntnb;
    const topo = Math.max(vc.topo_historico?.ibov || 209067, ibov);
    const dd = ((ibov - topo) / topo) * 100;
    return { ibov, selic: b.selic, ntnb, plCheio, plEx, ey, erp, dd };
  }

  function renderValuationCrisesV1579() {
    if (!ST.vcDados) {
      if (!ST.vcErro) void carregarValuationCrisesV1579(false);
      return `<div class="v4-card" style="padding:18px;margin-top:12px">
        <p class="mut">${ST.vcLoad ? 'Carregando Estudo Vivo de Valuation & Crises B3…' : esc(ST.vcErro || 'Preparando Estudo Vivo P/L…')}</p>
        ${ST.vcErro ? '<button type="button" class="btn s" data-vc-retry="1">Tentar novamente</button>' : ''}
      </div>`;
    }
    const vc = ST.vcDados;
    const lv = calcValuationLiveV1579(vc);
    const pontos = vc.serie_historica_pontos || [];
    const marcos = vc.marcos_evolutivos || [];
    const corr = vc.correlacoes_historicas || [];
    const crises = vc.crises || [];
    return `
      <div class="v4-card" style="padding:12px 10px;margin-top:10px;min-width:0;overflow:hidden">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px">
          <div style="min-width:0">
            <small class="ext1329-kick">ESTUDO VIVO · VALUATION & CRISES B3 (1994–2026+)</small>
            <h3 style="margin:2px 0;font-size:16px">P/L Cheio vs. Ex-Commodities ao Longo das Crises</h3>
            <small class="mut">${pontos.length} ponto(s) diário(s) gravado(s) · ${marcos.length} marco(s) evolutivo(s) · Atualiza todo dia às 19h15 BRT</small>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn s" data-vc-png="1">🖼 Gerar Card PNG</button>
            <button type="button" class="btn s on" data-vc-tg="1">✈ Enviar Telegram</button>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:12px">
          <div class="v4-card" style="padding:10px;margin:0;min-width:0;background:rgba(255,255,255,0.03)">
            <small class="mut" style="display:block;font-size:10px;letter-spacing:.3px">IBOV AO VIVO</small>
            <div style="font-size:17px;font-weight:700;color:var(--gf-amb-tx,#F59E0B);margin:2px 0">${nBr(lv.ibov, 0)}</div>
            <small class="r" style="font-size:11px">${nBr(lv.dd, 1)}% do topo</small>
          </div>
          <div class="v4-card" style="padding:10px;margin:0;min-width:0;background:rgba(255,255,255,0.03)">
            <small class="mut" style="display:block;font-size:10px;letter-spacing:.3px">P/L CHEIO (1Y)</small>
            <div style="font-size:17px;font-weight:700;color:#38BDF8;margin:2px 0">${nBr(lv.plCheio, 2)}x</div>
            <small class="mut" style="font-size:11px">Selic ${nBr(lv.selic, 2)}%</small>
          </div>
          <div class="v4-card" style="padding:10px;margin:0;min-width:0;background:rgba(255,255,255,0.03)">
            <small class="mut" style="display:block;font-size:10px;letter-spacing:.3px">P/L EX-COMM</small>
            <div style="font-size:17px;font-weight:700;color:#22C55E;margin:2px 0">${nBr(lv.plEx, 2)}x</div>
            <small class="mut" style="font-size:11px">Piso: 8,2x–8,8x</small>
          </div>
          <div class="v4-card" style="padding:10px;margin:0;min-width:0;background:rgba(255,255,255,0.03)">
            <small class="mut" style="display:block;font-size:10px;letter-spacing:.3px">EY · ERP</small>
            <div style="font-size:17px;font-weight:700;color:#22C55E;margin:2px 0">${nBr(lv.ey, 2)}%</div>
            <small class="g" style="font-size:11px">+${nBr(lv.erp, 2)} p.p. NTN-B</small>
          </div>
        </div>

        ${corr.length ? `<div style="display:grid;grid-template-columns:1fr;gap:6px;margin-bottom:12px">
          ${corr.map((c) => `<div style="display:flex;flex-direction:column;gap:2px;padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.08);background:rgba(255,255,255,0.025)"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px"><b>${esc(c.label)}</b><span style="color:var(--gf-amb-tx,#F59E0B);font-weight:700;white-space:nowrap">${esc(c.afinidade_pct)}% correlação</span></div><small class="mut" style="font-size:11px;line-height:1.3">${esc(c.motivo)}</small></div>`).join('')}
        </div>` : ''}

        <div class="v4-tablewrap" style="overflow-x:auto;-webkit-overflow-scrolling:touch;max-width:100%">
          <table class="ext1329-tbl" style="min-width:430px;width:100%">
            <thead>
              <tr>
                <th>Episódio / Fundo</th>
                <th class="num">Selic</th>
                <th class="num">P/L Cheio</th>
                <th class="num">Ex-Comm</th>
                <th>Pós-12m</th>
              </tr>
            </thead>
            <tbody>
              <tr style="background:rgba(245,158,11,0.12)">
                <td><b style="color:var(--gf-amb-tx,#F59E0B)">HOJE (Ao Vivo)</b><small class="mut" style="display:block;font-size:11px">Base evolutiva 15/12/2026</small></td>
                <td class="num">${nBr(lv.selic, 2)}%</td>
                <td class="num"><b>${nBr(lv.plCheio, 2)}x</b></td>
                <td class="num"><b style="color:#22C55E">${nBr(lv.plEx, 2)}x</b></td>
                <td class="mut">Em acompanhamento</td>
              </tr>
              ${crises.slice().reverse().map((c) => `<tr>
                <td><b>${esc(c.label)}</b><small class="mut" style="display:block;font-size:11px">${esc(c.sell_side || '')}</small></td>
                <td class="num">${nBr(c.selic, 2)}%</td>
                <td class="num">${nBr(c.pl_cheio, 1)}x</td>
                <td class="num">${nBr(c.pl_ex, 1)}x</td>
                <td class="g"><b>${esc(c.pos_12m)}</b></td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  function gerarCardValuationCrisesPng(vc, lv) {
    const cv = d.createElement('canvas');
    cv.width = 1080; cv.height = 1080;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#070A10'; ctx.fillRect(0, 0, 1080, 1080);

    // Header
    ctx.fillStyle = '#F59E0B'; ctx.font = 'bold 24px Inter, sans-serif';
    ctx.fillText('DIÁRIO DE TRADER · ESTUDO VIVO DE VALUATION B3', 56, 72);
    ctx.fillStyle = '#F8FAFC'; ctx.font = 'bold 40px Inter, sans-serif';
    ctx.fillText('P/L Ibovespa: Hoje × Piores Crises (1994–2026)', 56, 124);
    ctx.fillStyle = '#94A3B8'; ctx.font = '22px Inter, sans-serif';
    ctx.fillText(`Atualizado em ${new Date().toLocaleDateString('pt-BR')} · ${(vc.serie_historica_pontos || []).length} pontos gravados · ${(vc.marcos_evolutivos || []).length} marcos`, 56, 162);

    // 4 KPIs
    const kpis = [
      ['IBOV AO VIVO', nBr(lv.ibov, 0), `${nBr(lv.dd, 1)}% do topo`, '#F59E0B'],
      ['P/L CHEIO (1Y)', `${nBr(lv.plCheio, 2)}x`, `Selic ${nBr(lv.selic, 2)}%`, '#38BDF8'],
      ['P/L EX-COMM.', `${nBr(lv.plEx, 2)}x`, 'Piso década: 8,2x–8,8x', '#22C55E'],
      ['EARNINGS YIELD', `${nBr(lv.ey, 2)}%`, `ERP +${nBr(lv.erp, 2)} p.p. s/ NTN-B`, '#22C55E']
    ];
    kpis.forEach(([t, v, s, cor], i) => {
      const x = 56 + i * 244;
      ctx.fillStyle = '#0F1520'; ctx.fillRect(x, 196, 228, 134);
      ctx.strokeStyle = '#1E293B'; ctx.strokeRect(x, 196, 228, 134);
      ctx.fillStyle = '#94A3B8'; ctx.font = 'bold 17px Inter, sans-serif'; ctx.fillText(t, x + 16, 228);
      ctx.fillStyle = cor; ctx.font = 'bold 36px Inter, sans-serif'; ctx.fillText(v, x + 16, 276);
      ctx.fillStyle = '#CBD5E1'; ctx.font = '16px Inter, sans-serif'; ctx.fillText(s, x + 16, 308);
    });

    // Gráfico de barras P/L Cheio vs Ex-Comm
    const itens = [...(vc.crises || []).filter((c) => c.era === 'pos2003'), { label: 'HOJE', pl_cheio: lv.plCheio, pl_ex: lv.plEx, hoje: true }];
    const gx = 56, gy = 376, gw = 968, gh = 430;
    ctx.fillStyle = '#0B1019'; ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = '#1E293B'; ctx.strokeRect(gx, gy, gw, gh);
    ctx.fillStyle = '#E2E8F0'; ctx.font = 'bold 20px Inter, sans-serif';
    ctx.fillText('Múltiplo P/L Projetado (Pós-2003 Comparáveis): Cheio (Azul) × Ex-Commodities (Verde/Âmbar)', gx + 20, gy + 36);

    const step = (gw - 60) / itens.length;
    const baseLine = gy + gh - 64;
    const scaleY = (v) => Math.min(14, Math.max(0, v)) * 21;
    itens.forEach((it, idx) => {
      const cx = gx + 38 + idx * step;
      const h1 = scaleY(it.pl_cheio);
      const h2 = scaleY(it.pl_ex);
      ctx.fillStyle = it.hoje ? '#EF4444' : '#2563EB';
      ctx.fillRect(cx, baseLine - h1, 24, h1);
      ctx.fillStyle = it.hoje ? '#F59E0B' : '#10B981';
      ctx.fillRect(cx + 28, baseLine - h2, 24, h2);
      ctx.fillStyle = it.hoje ? '#F59E0B' : '#CBD5E1';
      ctx.font = 'bold 14px Inter, sans-serif';
      ctx.fillText(nBr(it.pl_ex, 1) + 'x', cx + 10, baseLine - Math.max(h1, h2) - 8);
      ctx.fillStyle = it.hoje ? '#F8FAFC' : '#94A3B8';
      ctx.font = '13px Inter, sans-serif';
      ctx.fillText(String(it.label || '').slice(0, 10), cx - 2, baseLine + 22);
    });

    // Rodapé de correlação
    ctx.fillStyle = '#0F1520'; ctx.fillRect(56, 836, 968, 176);
    ctx.strokeStyle = '#1E293B'; ctx.strokeRect(56, 836, 968, 176);
    ctx.fillStyle = '#38BDF8'; ctx.font = 'bold 22px Inter, sans-serif';
    ctx.fillText('CORRELAÇÕES HISTÓRICAS MAIS PRÓXIMAS', 78, 876);
    (vc.correlacoes_historicas || []).slice(0, 3).forEach((c, i) => {
      ctx.fillStyle = '#E2E8F0'; ctx.font = '20px Inter, sans-serif';
      ctx.fillText(`• ${c.label}: ${c.afinidade_pct}% de afinidade (${c.motivo})`, 78, 916 + i * 32);
    });
    return cv.toDataURL('image/png');
  }

  async function carregarCvmSetorialV1552(forcar = false) {
    if ((ST.cvmDados && !forcar) || ST.cvmLoad) return;
    ST.cvmLoad = true;
    ST.cvmErro = '';
    if (forcar) repinta();
    try {
      const j = await fetchPublicJsonV1554('dados-publicos/cvm-historico.json', 18000);
      if (j && j.empresas) ST.cvmDados = j;
      else ST.cvmErro = 'Não foi possível carregar a base CVM agora.';
    } catch { ST.cvmErro = 'Erro de rede ao carregar a base CVM.'; }
    finally { ST.cvmLoad = false; if (ST.modo === 'setorial') repinta(); }
  }

  function graficoRazao20aSvg(obj) {
    const S = Array.isArray(obj?.serie) ? obj.serie : [];
    if (S.length < 6) return '';
    const W = 760, H = 250, pL = 54, pR = 24, pT = 20, pB = 34;
    const vals = S.map((x) => x[1]);
    const minV = Math.min(...vals, obj.media || vals[0]) * 0.94;
    const maxV = Math.max(...vals, obj.media || vals[0]) * 1.04;
    const span = Math.max(1e-6, maxV - minV);
    const xOf = (i) => pL + (i / Math.max(1, S.length - 1)) * (W - pL - pR);
    const yOf = (v) => pT + (1 - (v - minV) / span) * (H - pT - pB);
    const pts = S.map((x, i) => `${xOf(i).toFixed(1)},${yOf(x[1]).toFixed(1)}`).join(' ');
    const yMed = yOf(obj.media);
    const yAtu = yOf(obj.atual);
    const anos = [];
    for (let i = 0; i < S.length; i += Math.max(1, Math.floor(S.length / 6))) {
      anos.push(`<text x="${xOf(i).toFixed(1)}" y="${H - 10}" fill="#94A3B8" font-size="11" text-anchor="middle">${esc(String(S[i][0]).slice(0, 4))}</text>`);
    }
    const fmtR = (v) => (v < 0.1 ? Number(v).toFixed(4) : v < 10 ? Number(v).toFixed(2) : Math.round(v).toLocaleString('pt-BR'));
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;background:rgb(var(--gf-nv2,11 18 32)/1);border-radius:10px">
      <line x1="${pL}" y1="${yMed.toFixed(1)}" x2="${W - pR}" y2="${yMed.toFixed(1)}" stroke="#94A3B8" stroke-dasharray="5 5" stroke-width="1.3"/>
      <text x="${W - pR - 4}" y="${(yMed - 5).toFixed(1)}" fill="#94A3B8" font-size="11" text-anchor="end">Média 20a: ${fmtR(obj.media)}</text>
      <line x1="${pL}" y1="${yAtu.toFixed(1)}" x2="${W - pR}" y2="${yAtu.toFixed(1)}" stroke="#F472B6" stroke-width="1.4" opacity="0.85"/>
      <polyline fill="none" stroke="#38BDF8" stroke-width="2" points="${pts}"/>
      <circle cx="${xOf(S.length - 1).toFixed(1)}" cy="${yAtu.toFixed(1)}" r="4.2" fill="#F472B6"/>
      <text x="${pL - 6}" y="${pT + 6}" fill="#94A3B8" font-size="10" text-anchor="end">${fmtR(maxV)}</text>
      <text x="${pL - 6}" y="${H - pB}" fill="#94A3B8" font-size="10" text-anchor="end">${fmtR(minV)}</text>
      ${anos.join('')}
    </svg>`;
  }

  function precoVivoQualquerFonte(it) {
    if (!it) return null;
    const raw = String(it.ticker || it.id || it.simbolo || '').toUpperCase().replace(/\.SA$/, '');
    const aliasMap = {
      FEF2: ['TIO=F', 'SGX:FEF2!', 'FEF2!', 'FEF'],
      'FEF2!': ['TIO=F', 'SGX:FEF2!', 'FEF2!', 'FEF'],
      'SGX:FEF2!': ['TIO=F', 'SGX:FEF2!', 'FEF2!', 'FEF'],
      DXY: ['DX-Y.NYB', 'TVC:DXY', 'DXY'],
      USDBRL: ['BRL=X', 'USD/BRL', 'USDBRL'],
      IBOV: ['^BVSP', 'IBOV', 'BVSP', 'IBOVESPA'],
      SPX: ['^GSPC', 'SPX'],
      NDX: ['^NDX', '^IXIC', 'NDX'],
      WTI: ['CL=F', 'WTI'],
      BRENT: ['BZ=F', 'BRENT'],
      OURO: ['GC=F', 'GOLD', 'OURO'],
      GOLD: ['GC=F', 'GOLD', 'OURO'],
      BTC: ['BTC-USD', 'BTCUSDT', 'BTC'],
      ETH: ['ETH-USD', 'ETHUSDT', 'ETH'],
    };
    const chaves = aliasMap[raw] || [raw];
    for (const k of chaves) {
      // 1) Profit
      try {
        const pf = ST.profit?.[k] || w.TRM?.profitDe?.(k);
        if (pf && Number(pf.px || pf.ult) > 0) return { px: Number(pf.px || pf.ult), fonte: 'Profit' };
      } catch {}
      // 2) Binance
      try {
        const b = w.bncQ?.(k.replace(/-USD$|USDT$/, ''));
        if (b && Number(b.px) > 0) return { px: Number(b.px), fonte: 'Binance' };
      } catch {}
      // 3) Finnhub
      try {
        const fh = w.useFinnhubTicker?.get?.(k);
        if (fh && Number(fh.px) > 0) return { px: Number(fh.px), fonte: 'Finnhub' };
      } catch {}
      // 4) iTick
      try {
        const itk = w.DiarioItickVivo?.get?.(k);
        if (itk && Number(itk.px) > 0) return { px: Number(itk.px), fonte: itk.fonte || 'iTick' };
      } catch {}
      // 5) DiarioMarketData (TradingView / Cloudflare / cache unificado)
      try {
        const md = w.DiarioMarketData?.get?.(k);
        if (md && Number(md.px) > 0) return { px: Number(md.px), fonte: md.fonte || 'TradingView' };
      } catch {}
      // 6) tapeVivo
      try {
        const tv = w.tapeVivo?.(k);
        if (tv && Number(tv.px) > 0) return { px: Number(tv.px), fonte: tv.fonte || 'Ao vivo' };
      } catch {}
    }
    return null;
  }

  function marcosListaAtiva(M) {
    if (!M) return [];
    const base = ST.marcosAjuste === 'nominal' && Array.isArray(M.itens_nominal) && M.itens_nominal.length
      ? M.itens_nominal
      : (Array.isArray(M.itens) ? M.itens : []);
    return base.map((it) => {
      const vivo = precoVivoQualquerFonte(it);
      if (vivo && vivo.px > 0) return { ...it, preco: vivo.px, _vivoFonte: vivo.fonte };
      return it;
    });
  }

  function gerarCardMarcosPng(M) {
    const lista = marcosListaAtiva(M);
    const destAll = lista.filter((x) => x.destaque);
    const modoLbl = ST.marcosAjuste === 'nominal' ? 'Gráfico não descontado (nominal)' : 'Gráfico descontado (proventos)';
    const W = 1600, H = 900;
    const cv = d.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    const bg = c.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#090D16'); bg.addColorStop(1, '#111827');
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    c.fillStyle = '#38BDF8'; c.font = '700 22px ui-monospace,monospace';
    c.fillText('DIÁRIO DE TRADER · RADAR DE MARCOS HISTÓRICOS (20 ANOS)', 64, 72);
    c.fillStyle = '#F8FAFC'; c.font = '800 44px system-ui,sans-serif';
    c.fillText('Ativos em nível não visto há anos', 64, 130);
    c.fillStyle = '#94A3B8'; c.font = '500 22px system-ui,sans-serif';
    c.fillText(`${lista.length} ativos monitorados · ${destAll.length} em mínima ou máxima de ≥ 18 meses · ${modoLbl}`, 64, 168);

    const dest = destAll.slice(0, 6);
    let y = 212;
    for (const x of dest) {
      c.fillStyle = '#111827'; c.fillRect(64, y, W - 128, 76);
      c.strokeStyle = x.tipo_marco === 'minima' ? 'rgba(248,113,113,0.45)' : 'rgba(52,211,153,0.45)';
      c.lineWidth = 2; c.strokeRect(64, y, W - 128, 76);
      c.fillStyle = '#F8FAFC'; c.font = '800 24px system-ui,sans-serif';
      c.fillText(x.n, 88, y + 34, 490);
      c.fillStyle = '#94A3B8'; c.font = '500 17px system-ui,sans-serif';
      const sub = x.b3?.length ? `${x.grp} · Impacto B3: ${x.b3.slice(0, 4).join(', ')}` : x.grp;
      c.fillText(sub, 88, y + 60, 490);
      c.fillStyle = x.tipo_marco === 'minima' ? '#F87171' : '#34D399'; c.font = '700 21px system-ui,sans-serif';
      c.fillText(`${x.tipo_marco === 'minima' ? '⬇' : '⬆'} ${x.rotulo}`, 600, y + 46, 560);
      c.textAlign = 'right'; c.fillStyle = '#F8FAFC'; c.font = '800 24px ui-monospace,monospace';
      c.fillText(`${x.cur ? x.cur + ' ' : ''}${nBr(x.preco, x.casas)} · P${x.percentil}`, W - 88, y + 46, 330);
      c.textAlign = 'left';
      y += 90;
    }
    const vals = (M.valuation_contexto || []).slice(0, 3);
    if (vals.length) {
      const bw = (W - 128 - 32) / vals.length;
      vals.forEach((v, i) => {
        const bx = 64 + i * (bw + 16);
        c.fillStyle = '#0B1220'; c.fillRect(bx, 764, bw, 86);
        c.strokeStyle = 'rgba(56,189,248,0.35)'; c.strokeRect(bx, 764, bw, 86);
        c.fillStyle = '#94A3B8'; c.font = '600 16px system-ui,sans-serif';
        c.fillText(v.titulo, bx + 16, 794, bw - 32);
        c.fillStyle = v.percentil <= 15 ? '#F472B6' : '#38BDF8'; c.font = '800 20px ui-monospace,monospace';
        c.fillText(`P${v.percentil} · ${sinal(v.vs_media_pct, 1)} vs média 20a`, bx + 16, 832, bw - 32);
      });
    }
    c.fillStyle = '#64748B'; c.font = '500 18px ui-monospace,monospace';
    c.fillText('diariodetrader · Yahoo Finance / TradingView / CVM · passado não garante retorno futuro', 64, H - 20);
    return cv.toDataURL('image/png');
  }

  function gerarCardSetorialPng(empresas, anos, metricaBarra, metricaLinha) {
    // Retrocompatibilidade: se chamado com 3 args (empresas, anos, metricaLinha)
    if (!metricaLinha && metricaBarra) { metricaLinha = metricaBarra; metricaBarra = ST.setMetricaBarra || 'rec'; }
    metricaBarra = metricaBarra || 'rec';
    metricaLinha = metricaLinha || 'margem_ebit';
    const W = 1600, H = 1080;
    const cv = d.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    const bg = c.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#090D16'); bg.addColorStop(1, '#111827');
    c.fillStyle = bg; c.fillRect(0, 0, W, H);

    const rotBar = metricaBarra === 'rec' ? 'Receita (R$ bi)' : metricaBarra === 'luc' ? 'Lucro Líquido (R$ bi)' : 'Caixa Op. FCO (R$ bi)';
    const rotLin = metricaLinha === 'margem_ebit' ? 'Margem EBIT (%)' : metricaLinha === 'margem_liq' ? 'Margem Líquida (%)' : 'ROE (%)';

    c.fillStyle = '#38BDF8'; c.font = '700 22px ui-monospace,monospace';
    c.fillText('DIÁRIO DE TRADER · COMPARATIVO SETORIAL OFICIAL CVM (2021–2025)', 64, 66);
    c.fillStyle = '#F8FAFC'; c.font = '800 40px system-ui,sans-serif';
    c.fillText(`${empresas.map((e) => e.tk).join(' × ')}`, 64, 120, W - 128);

    // Legenda colorida
    let lx = 64;
    empresas.forEach((emp, ei) => {
      const cor = CORES_SET[ei % CORES_SET.length];
      c.fillStyle = cor; c.fillRect(lx, 140, 18, 18);
      c.fillStyle = '#E2E8F0'; c.font = '700 20px ui-monospace,monospace';
      c.fillText(emp.tk, lx + 26, 156);
      lx += 135;
    });

    // ── PAINEL 1: BARRAS AGRUPADAS (Escala financeira R$ bi) ──────────────────
    const bT = 225, bH = 320, bL = 110, bR = 80;
    c.fillStyle = '#0B1220'; c.fillRect(64, 180, W - 128, 395);
    c.strokeStyle = 'rgba(148,163,184,0.22)'; c.lineWidth = 1.5; c.strokeRect(64, 180, W - 128, 395);
    c.fillStyle = '#FBBF24'; c.font = '700 20px system-ui,sans-serif';
    c.fillText(`1 · Escala financeira por exercício — ${rotBar}`, 88, 212);

    const bVals = [];
    for (const a of anos) for (const e of empresas) { const v = e.dados[a]?.[metricaBarra]; if (Number.isFinite(v)) bVals.push(v); }
    const bMin = Math.min(0, ...(bVals.length ? bVals : [0])), bMax = Math.max(0.5, ...(bVals.length ? bVals : [1])) * 1.15;
    const bSpan = Math.max(1e-6, bMax - bMin);
    const byOf = (v) => bT + (1 - (v - bMin) / bSpan) * bH;
    const by0 = byOf(0);

    c.strokeStyle = 'rgba(148,163,184,0.25)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(bL, by0); c.lineTo(W - bR, by0); c.stroke();
    const grpW = (W - bL - bR) / Math.max(1, anos.length);
    const barW = Math.min(46, (grpW - 30) / Math.max(1, empresas.length));
    anos.forEach((ano, ai) => {
      const gx = bL + ai * grpW + (grpW - barW * empresas.length) / 2;
      empresas.forEach((emp, ei) => {
        const v = emp.dados[ano]?.[metricaBarra];
        if (!Number.isFinite(v)) return;
        const bx = gx + ei * barW;
        const yv = byOf(v);
        const top = Math.min(by0, yv), h = Math.max(3, Math.abs(yv - by0));
        c.fillStyle = CORES_SET[ei % CORES_SET.length];
        c.fillRect(bx, top, barW - 4, h);
        c.fillStyle = '#E2E8F0'; c.font = '700 15px ui-monospace,monospace'; c.textAlign = 'center';
        c.fillText(nBr(v, 1), bx + (barW - 4) / 2, top - 6, barW + 10);
      });
      c.fillStyle = '#CBD5E1'; c.font = '700 18px ui-monospace,monospace'; c.textAlign = 'center';
      c.fillText(ano, bL + ai * grpW + grpW / 2, bT + bH + 24);
    });
    c.textAlign = 'left';

    // ── PAINEL 2: LINHAS (Margens / ROE %) ────────────────────────────────────
    const pT = 645, pH = 315, pL = 120, pR = 240;
    c.fillStyle = '#0B1220'; c.fillRect(64, 598, W - 128, 415);
    c.strokeStyle = 'rgba(148,163,184,0.22)'; c.lineWidth = 1.5; c.strokeRect(64, 598, W - 128, 415);
    c.fillStyle = '#22D3EE'; c.font = '700 20px system-ui,sans-serif';
    c.fillText(`2 · Evolução de margens e rentabilidade — ${rotLin}`, 88, 630);

    const vals = [];
    for (const a of anos) for (const e of empresas) { const v = e.dados[a]?.[metricaLinha]; if (Number.isFinite(v)) vals.push(v); }
    const minV = vals.length ? Math.min(...vals) - 4 : 0, maxV = vals.length ? Math.max(...vals) + 4 : 50;
    const span = Math.max(1e-6, maxV - minV);
    const xOf = (i) => pL + (i / Math.max(1, anos.length - 1)) * (W - pL - pR);
    const yOf = (v) => pT + (1 - (v - minV) / span) * pH;

    c.strokeStyle = 'rgba(148,163,184,0.18)'; c.lineWidth = 1;
    for (let g = 0; g <= 4; g++) {
      const v = minV + (g / 4) * span, y = yOf(v);
      c.beginPath(); c.moveTo(pL, y); c.lineTo(W - pR, y); c.stroke();
      c.fillStyle = '#94A3B8'; c.font = '600 17px ui-monospace,monospace'; c.textAlign = 'right';
      c.fillText(nBr(v, 0) + '%', pL - 14, y + 6);
    }
    c.textAlign = 'center';
    anos.forEach((a, i) => { c.fillStyle = '#CBD5E1'; c.font = '700 18px ui-monospace,monospace'; c.fillText(a, xOf(i), pT + pH + 34); });
    c.textAlign = 'left';

    empresas.forEach((emp, ei) => {
      const cor = CORES_SET[ei % CORES_SET.length];
      c.strokeStyle = cor; c.fillStyle = cor; c.lineWidth = 4;
      c.beginPath();
      let started = false, ult = null;
      anos.forEach((a, i) => {
        const v = emp.dados[a]?.[metricaLinha];
        if (!Number.isFinite(v)) return;
        const x = xOf(i), y = yOf(v);
        if (!started) { c.moveTo(x, y); started = true; } else c.lineTo(x, y);
        ult = { x, y, v };
      });
      c.stroke();
      anos.forEach((a, i) => {
        const v = emp.dados[a]?.[metricaLinha];
        if (!Number.isFinite(v)) return;
        c.beginPath(); c.arc(xOf(i), yOf(v), 6, 0, Math.PI * 2); c.fill();
      });
      if (ult) {
        c.font = '800 20px ui-monospace,monospace';
        c.fillText(`${emp.tk} ${nBr(ult.v, 1)}%`, ult.x + 14, ult.y + 7, pR - 30);
      }
    });

    c.fillStyle = '#64748B'; c.font = '500 18px ui-monospace,monospace';
    c.fillText('diariodetrader · Demonstrações Financeiras Padronizadas (CVM DFP 2021–2025) · informativo', 64, H - 24);
    return cv.toDataURL('image/png');
  }

  function renderMarcosValuation() {
    if (!ST.marcosDados) {
      if (!ST.marcosErro) void carregarMarcosV1552(false);
      return `<div class="v4-card" style="padding:20px;text-align:center"><p class="mut">${ST.marcosLoad ? 'Carregando 46 ativos globais e ações BR/EUA (20 anos)…' : esc(ST.marcosErro || 'Dados de Marcos Históricos indisponíveis no momento.')}</p>${ST.marcosErro ? '<button type="button" class="btn s" data-mh-retry="1">Tentar novamente</button>' : ''}</div>`;
    }
    const M = ST.marcosDados;
    const temNominal = Array.isArray(M.itens_nominal) && M.itens_nominal.length > 0;
    const listaAtiva = marcosListaAtiva(M);
    const totalDest = listaAtiva.filter((x) => x.destaque).length;
    const grupos = [
      ['destaques', `Destaques ≥18m (${totalDest})`],
      ['todos', `Todos (${listaAtiva.length})`],
      ['Commodities', 'Commodities'],
      ['Cripto', 'Cripto'],
      ['Índices', 'Índices'],
      ['Moedas & Juros', 'Moedas & Juros'],
      ['Ações BR', 'Ações BR'],
      ['Ações EUA', 'Ações EUA'],
    ];
    const chips = grupos.map(([k, rot]) => `<button type="button" class="btn s ${ST.marcosGrp === k ? 'on' : ''}" data-mh-grp="${esc(k)}">${esc(rot)}</button>`).join('');
    const ajusteBtns = temNominal
      ? `<div class="ext1329-fbar" role="group" aria-label="Tipo de ajuste do gráfico" style="margin-bottom:8px">
          <button type="button" class="btn s ${ST.marcosAjuste !== 'nominal' ? 'on' : ''}" data-mh-aj="descontado">Gráfico descontado (proventos)</button>
          <button type="button" class="btn s ${ST.marcosAjuste === 'nominal' ? 'on' : ''}" data-mh-aj="nominal">Não descontado (nominal)</button>
        </div>`
      : '';
    const filtrados = listaAtiva.filter((x) => {
      if (ST.marcosGrp === 'destaques') return x.destaque;
      if (ST.marcosGrp === 'todos') return true;
      return x.grp === ST.marcosGrp;
    });
    const linhas = filtrados.map((x) => {
      const corBadge = x.tipo_marco === 'minima' ? '#F87171' : x.tipo_marco === 'maxima' ? '#34D399' : '#94A3B8';
      const icone = x.tipo_marco === 'minima' ? '⬇' : x.tipo_marco === 'maxima' ? '⬆' : '•';
      const b3Html = Array.isArray(x.b3) && x.b3.length ? `<small class="mut" style="display:block;font-size:11px">Impacto B3: ${esc(x.b3.join(' · '))}</small>` : '';
      return `<tr class="${x.destaque ? 'ext1329-row-ext' : ''}">
        <td><b>${esc(x.n)}</b><small class="mut" style="display:block;font-size:11px">${esc(x.grp)} · desde ${esc(String(x.desde_serie || '').slice(0, 4))}</small>${b3Html}</td>
        <td class="num"><b>${esc(x.cur ? x.cur + ' ' : '')}${nBr(x.preco, x.casas)}</b></td>
        <td><span style="color:${corBadge};font-weight:700">${icone} ${esc(x.rotulo)}</span></td>
        <td class="num"><b>P${nBr(x.percentil, 0)}</b></td>
        <td class="num ${x.dist_topo_pct <= -25 ? 'r' : ''}">${sinal(x.dist_topo_pct, 1)}</td>
      </tr>`;
    }).join('');

    const vals = M.valuation_contexto || [];
    const valObj = vals.find((v) => v.id === ST.valSel) || vals[0];
    const valBtns = vals.map((v) => `<button type="button" class="btn s ${valObj && v.id === valObj.id ? 'on' : ''}" data-mh-val="${esc(v.id)}">${esc(v.titulo.split(' (')[0])}</button>`).join('');

    const topCx = (M.top_caixa_cvm || []).slice(0, 12).map((c) => `<tr>
      <td><b>${esc(c.ticker)}</b><small class="mut" style="display:block;font-size:11px">${esc(String(c.nome || '').slice(0, 34))}</small></td>
      <td class="num">R$ ${nBr(c.receita_mi / 1000, 1)} bi</td>
      <td class="num g">R$ ${nBr(c.fco_mi / 1000, 2)} bi</td>
      <td class="num"><b>${nBr(c.fco_sobre_pl_pct, 1)}%</b></td>
      <td class="num">${nBr(c.margem_fco_pct, 1)}%</td>
      <td><small class="${/Checar/.test(c.alerta) ? 'r' : 'g'}">${esc(c.alerta)}</small></td>
    </tr>`).join('');

    return `
      <section class="v4-card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;margin-bottom:8px">
          <div>
            <small class="ext1329-kick">RADAR DE MARCOS HISTÓRICOS · 20 ANOS</small>
            <h3 style="margin:2px 0 4px">Ativos em nível não visto há anos</h3>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn s" data-mh-png="1">${ICO.baixar}Baixar Card PNG</button>
            <button type="button" class="btn s on" data-mh-tg="1">${ICO.enviar}Enviar no Telegram</button>
          </div>
        </div>
        <p class="sm mut" style="margin:0 0 10px">Monitoramento automático de <b>${listaAtiva.length} ativos</b> (Minério FEF2!, Petróleo Brent/WTI, Cobre, Ouro, BTC, ETH, Índices, Moedas e Ações líderes BR/EUA) considerando mínimas e máximas reais negociadas. Envio automático no Telegram quando surge marco ≥ 18 meses.</p>
        ${ajusteBtns}
        <div class="ext1329-fbar" role="group" aria-label="Filtrar marcos históricos">${chips}</div>
        <div class="v4-tablewrap" style="overflow-x:auto">
          <table class="v4-table ext1329-tbl">
            <thead><tr><th>Ativo</th><th class="num">Preço</th><th>Marco Histórico</th><th class="num">Percentil</th><th class="num">Vs. Topo</th></tr></thead>
            <tbody>${linhas || '<tr><td colspan="5" class="mut">Nenhum ativo neste filtro.</td></tr>'}</tbody>
          </table>
        </div>
      </section>
      ${valObj ? `<section class="v4-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">
          <div>
            <small class="ext1329-kick">VALUATION RELATIVO EM CONTEXTO · 20 ANOS</small>
            <h3 style="margin:2px 0 0">${esc(valObj.titulo)}</h3>
            <small class="mut">${esc(valObj.sub)} · Atual: <b>P${valObj.percentil}</b> (${sinal(valObj.vs_media_pct, 1)} vs. média 20a)</small>
          </div>
          <div class="ext1329-fbar" style="margin:0">${valBtns}</div>
        </div>
        ${graficoRazao20aSvg(valObj)}
      </section>` : ''}
      ${topCx ? `<section class="v4-card">
        <small class="ext1329-kick">GERAÇÃO DE CAIXA NO SPOT · CVM B3</small>
        <h3 style="margin:2px 0 4px">Top geradoras de caixa operacional (FCO / PL · CVM)</h3>
        <p class="sm mut" style="margin:0 0 8px">Empresas da B3 com receita ≥ R$ 500M e maior caixa operacional sobre patrimônio líquido no último exercício auditado CVM.</p>
        <div class="v4-tablewrap" style="overflow-x:auto">
          <table class="v4-table ext1329-tbl">
            <thead><tr><th>Empresa</th><th class="num">Receita</th><th class="num">FCO</th><th class="num">FCO/PL</th><th class="num">Margem FCO</th><th>Qualidade</th></tr></thead>
            <tbody>${topCx}</tbody>
          </table>
        </div>
      </section>` : ''}`;
  }

  function graficoSetorialBarrasSvg(anos, empresas, metrica) {
    const W = 760, H = 230, pL = 56, pR = 16, pT = 22, pB = 34;
    const vals = [];
    for (const a of anos) for (const e of empresas) { const v = e.dados[a]?.[metrica]; if (Number.isFinite(v)) vals.push(v); }
    if (!vals.length) return '<p class="sm mut">Sem dados numéricos suficientes para barras.</p>';
    const minV = Math.min(0, ...vals), maxV = Math.max(0.1, ...vals) * 1.12;
    const span = Math.max(1e-6, maxV - minV);
    const yOf = (v) => pT + (1 - (v - minV) / span) * (H - pT - pB);
    const y0 = yOf(0);
    const grpW = (W - pL - pR) / Math.max(1, anos.length);
    const barW = Math.min(26, (grpW - 14) / Math.max(1, empresas.length));
    const bars = [];
    anos.forEach((ano, ai) => {
      const gx = pL + ai * grpW + (grpW - barW * empresas.length) / 2;
      empresas.forEach((emp, ei) => {
        const v = emp.dados[ano]?.[metrica];
        if (!Number.isFinite(v)) return;
        const bx = gx + ei * barW;
        const yv = yOf(v);
        const top = Math.min(y0, yv), h = Math.max(2, Math.abs(yv - y0));
        bars.push(`<rect x="${bx.toFixed(1)}" y="${top.toFixed(1)}" width="${(barW - 2).toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${CORES_SET[ei % CORES_SET.length]}"/>`);
        bars.push(`<text x="${(bx + barW / 2 - 1).toFixed(1)}" y="${(top - 4).toFixed(1)}" fill="#CBD5E1" font-size="9" text-anchor="middle">${nBr(v, 1)}</text>`);
      });
      bars.push(`<text x="${(pL + ai * grpW + grpW / 2).toFixed(1)}" y="${H - 10}" fill="#94A3B8" font-size="11" text-anchor="middle">${esc(ano)}</text>`);
    });
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;background:rgb(var(--gf-nv2,11 18 32)/1);border-radius:10px">
      <line x1="${pL}" y1="${y0.toFixed(1)}" x2="${W - pR}" y2="${y0.toFixed(1)}" stroke="#334155" stroke-width="1"/>
      ${bars.join('')}
    </svg>`;
  }

  function graficoSetorialLinhasSvg(anos, empresas, metrica) {
    const W = 760, H = 230, pL = 52, pR = 64, pT = 22, pB = 34;
    const vals = [];
    for (const a of anos) for (const e of empresas) { const v = e.dados[a]?.[metrica]; if (Number.isFinite(v)) vals.push(v); }
    if (!vals.length) return '<p class="sm mut">Sem dados numéricos suficientes para linhas.</p>';
    const minV = Math.min(...vals) - 3, maxV = Math.max(...vals) + 3;
    const span = Math.max(1e-6, maxV - minV);
    const xOf = (i) => pL + (i / Math.max(1, anos.length - 1)) * (W - pL - pR);
    const yOf = (v) => pT + (1 - (v - minV) / span) * (H - pT - pB);
    const linhas = [];
    empresas.forEach((emp, ei) => {
      const cor = CORES_SET[ei % CORES_SET.length];
      const pts = [];
      let ult = null;
      anos.forEach((ano, ai) => {
        const v = emp.dados[ano]?.[metrica];
        if (!Number.isFinite(v)) return;
        const px = xOf(ai), py = yOf(v);
        pts.push(`${px.toFixed(1)},${py.toFixed(1)}`);
        ult = { px, py, v };
      });
      if (pts.length >= 2) linhas.push(`<polyline fill="none" stroke="${cor}" stroke-width="2.2" points="${pts.join(' ')}"/>`);
      anos.forEach((ano, ai) => {
        const v = emp.dados[ano]?.[metrica];
        if (Number.isFinite(v)) linhas.push(`<circle cx="${xOf(ai).toFixed(1)}" cy="${yOf(v).toFixed(1)}" r="3.4" fill="${cor}"/>`);
      });
      if (ult) linhas.push(`<text x="${(ult.px + 6).toFixed(1)}" y="${(ult.py + 3).toFixed(1)}" fill="${cor}" font-size="10.5" font-weight="700">${esc(emp.tk)} ${nBr(ult.v, 1)}%</text>`);
    });
    const xLbls = anos.map((ano, ai) => `<text x="${xOf(ai).toFixed(1)}" y="${H - 10}" fill="#94A3B8" font-size="11" text-anchor="middle">${esc(ano)}</text>`).join('');
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;background:rgb(var(--gf-nv2,11 18 32)/1);border-radius:10px">
      <text x="${pL - 6}" y="${pT + 6}" fill="#94A3B8" font-size="10" text-anchor="end">${nBr(maxV, 0)}%</text>
      <text x="${pL - 6}" y="${H - pB}" fill="#94A3B8" font-size="10" text-anchor="end">${nBr(minV, 0)}%</text>
      ${linhas.join('')}
      ${xLbls}
    </svg>`;
  }

  function resolverEmpresasSetoriaisV1554() {
    const H = ST.cvmDados;
    const anos = ['2021', '2022', '2023', '2024', '2025'];
    if (!H) return { anos, empresas: [] };
    const tks = String(ST.setTickers || '').toUpperCase().split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean).slice(0, 6);
    const empresas = tks.map((tk) => {
      const cnpj = H.tickers?.[tk] || H.tickers?.[tk.replace(/\d+$/, '3')] || H.tickers?.[tk.replace(/\d+$/, '4')];
      const emp = cnpj ? H.empresas?.[cnpj] : null;
      if (!emp?.a) return null;
      const dados = {};
      for (const a of anos) {
        const d = emp.a[a];
        if (!d) continue;
        dados[a] = {
          rec: d.rec != null ? d.rec / 1e9 : null,
          luc: d.luc != null ? d.luc / 1e9 : null,
          fco: d.fco != null ? d.fco / 1e9 : null,
          margem_ebit: d.rec > 0 && d.ebit != null ? (d.ebit / d.rec) * 100 : null,
          margem_liq: d.rec > 0 && d.luc != null ? (d.luc / d.rec) * 100 : null,
          roe: d.pl > 0 && d.luc != null ? (d.luc / d.pl) * 100 : null,
        };
      }
      return { tk, nome: emp.n, dados };
    }).filter(Boolean);
    return { anos, empresas };
  }

  function renderComparativoSetorial() {
    if (!ST.cvmDados) {
      if (!ST.cvmErro) void carregarCvmSetorialV1552(false);
      return `<div class="v4-card" style="padding:20px;text-align:center"><p class="mut">${ST.cvmLoad ? 'Carregando base oficial CVM (2016–2025)…' : esc(ST.cvmErro || 'Base CVM indisponível no momento.')}</p>${ST.cvmErro ? '<button type="button" class="btn s" data-set-retry="1">Tentar novamente</button>' : ''}</div>`;
    }
    const { anos, empresas } = resolverEmpresasSetoriaisV1554();

    const presetsHtml = Object.entries(PRESETS_SETORIAIS).map(([k, p]) =>
      `<button type="button" class="btn s ${ST.setPreset === k ? 'on' : ''}" data-set-preset="${esc(k)}">${esc(p.n)}</button>`
    ).join('');
    const legenda = empresas.map((e, i) => `<span style="display:inline-flex;align-items:center;gap:5px;margin-right:12px;font-size:12px"><i style="width:10px;height:10px;border-radius:2px;background:${CORES_SET[i % CORES_SET.length]};display:inline-block"></i><b>${esc(e.tk)}</b></span>`).join('');
    const mbarBtns = [['rec', 'Receita (R$ bi)'], ['luc', 'Lucro Líq. (R$ bi)'], ['fco', 'Caixa Op. FCO (R$ bi)']].map(([k, rot]) =>
      `<button type="button" class="btn s ${ST.setMetricaBarra === k ? 'on' : ''}" data-set-mbar="${k}">${rot}</button>`
    ).join('');
    const mlinBtns = [['margem_ebit', 'Margem EBIT (%)'], ['margem_liq', 'Margem Líquida (%)'], ['roe', 'ROE (%)']].map(([k, rot]) =>
      `<button type="button" class="btn s ${ST.setMetricaLinha === k ? 'on' : ''}" data-set-mlin="${k}">${rot}</button>`
    ).join('');

    return `
      <section class="v4-card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;margin-bottom:6px">
          <div>
            <small class="ext1329-kick">COMPARATIVO SETORIAL · DADOS OFICIAIS CVM (2021–2025)</small>
            <h3 style="margin:2px 0 0">Evolução comparada por empresa</h3>
          </div>
          ${empresas.length ? `<div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn s" data-set-png="1">${ICO.baixar}Baixar Card PNG</button>
            <button type="button" class="btn s on" data-set-tg="1">${ICO.enviar}Enviar no Telegram</button>
          </div>` : ''}
        </div>
        <div class="ext1329-fbar" role="group" aria-label="Setores prontos">${presetsHtml}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0 12px">
          <input id="set1552-inp" type="text" value="${esc(ST.setTickers)}" placeholder="Ex.: CSED3, VTRU3, YDUQ3, COGN3" style="flex:1;min-width:200px;padding:7px 10px;border-radius:8px;border:1px solid var(--bd);background:var(--bg2);color:var(--tx)"/>
          <button type="button" class="btn s on" data-set-go="1">Comparar</button>
        </div>
        <div style="margin-bottom:10px">${legenda || '<span class="sm mut">Digite 2 a 6 tickers da B3 presentes na CVM.</span>'}</div>
        ${empresas.length ? `
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin:10px 0 6px">
            <b class="sm">1 · Escala financeira por exercício (R$ bi)</b>
            <div class="ext1329-fbar" style="margin:0">${mbarBtns}</div>
          </div>
          ${graficoSetorialBarrasSvg(anos, empresas, ST.setMetricaBarra)}
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin:16px 0 6px">
            <b class="sm">2 · Evolução de margens e rentabilidade (%)</b>
            <div class="ext1329-fbar" style="margin:0">${mlinBtns}</div>
          </div>
          ${graficoSetorialLinhasSvg(anos, empresas, ST.setMetricaLinha)}
          <p class="sm mut" style="margin:10px 0 0">Fonte: Demonstrações Financeiras Padronizadas oficiais (CVM DFP 2021–2025).</p>
        ` : '<p class="sm mut">Nenhuma das empresas digitadas foi encontrada na base CVM.</p>'}
      </section>`;
  }

  /* ---------- v1675: Cadeia de Transmissão Macro (6 degraus + 5 Forças + Card Telegram) ---------- */
  const CM_URLS = [
    'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/macro-fiscal.json',
    'https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/macro-fiscal',
    './dados-publicos/macro-fiscal.json',
  ];
  const CM_ST = {
    folgado: { lbl: 'Folgada', short: 'FOLGADO', cor: '#10b981', bg: 'rgba(16,185,129,.12)', bd: 'rgba(16,185,129,.42)' },
    normal:  { lbl: 'Neutra',  short: 'NEUTRO',  cor: '#f59e0b', bg: 'rgba(245,158,11,.12)', bd: 'rgba(245,158,11,.42)' },
    aperto:  { lbl: 'Apertando', short: 'APERTO', cor: '#f43f5e', bg: 'rgba(244,63,94,.12)', bd: 'rgba(244,63,94,.42)' },
    nd:      { lbl: 'Sem dado', short: 'N/D',    cor: '#94a3b8', bg: 'rgba(148,163,184,.10)', bd: 'rgba(148,163,184,.30)' },
  };

  async function carregarCadeiaMacro(force = false) {
    if (ST.cmLoad) return ST.cmDados;
    if (!force && ST.cmDados) return ST.cmDados;
    ST.cmLoad = true;
    ST.cmErro = '';
    if (ST.modo === 'cadeia_macro') repinta();
    try {
      if (!force && w.DiarioLiquidezSistemica?.carregar) {
        const lq = await w.DiarioLiquidezSistemica.carregar();
        if (lq?.itens) {
          ST.cmDados = lq;
          return ST.cmDados;
        }
      }
      for (const u of CM_URLS) {
        try {
          const url = force ? u + (u.includes('?') ? '&' : '?') + '_t=' + Date.now() : u;
          const r = await fetch(url, { cache: force ? 'no-store' : 'default' });
          if (!r.ok) continue;
          const j = await r.json();
          const lq = j?.liquidez_sistemica || (j?.itens ? j : null);
          if (lq?.itens) {
            ST.cmDados = lq;
            return ST.cmDados;
          }
        } catch {}
      }
      if (!ST.cmDados) ST.cmErro = 'Não foi possível carregar os indicadores de liquidez agora.';
    } catch {
      if (!ST.cmDados) ST.cmErro = 'Erro ao atualizar a Cadeia Macro.';
    } finally {
      ST.cmLoad = false;
      if (ST.modo === 'cadeia_macro') repinta();
    }
    return ST.cmDados;
  }

  function anomPorRe(D, re) {
    const arr = D?.anomalias || [];
    return arr.find((a) => re.test(`${a.id || ''} ${a.nome || ''} ${a.simbolo || ''}`)) || null;
  }

  function precoVivoAnom(a) {
    if (!a) return { px: null, fonte: '' };
    try {
      const ov = typeof precoVivoQualquerFonte === 'function' ? precoVivoQualquerFonte({ id: a.id, s: a.simbolo || a.nome, n: a.nome }) : null;
      if (ov && temNum(ov.px)) return { px: Number(ov.px), fonte: ov.fonte || 'Ao vivo' };
    } catch {}
    return { px: temNum(a.px) ? Number(a.px) : null, fonte: a.fonte || 'Snapshot' };
  }

  function piorStatus(lista) {
    const ok = lista.filter((s) => s && s !== 'nd');
    if (!ok.length) return 'nd';
    if (ok.filter((s) => s === 'aperto').length >= 1) return ok.filter((s) => s === 'aperto').length >= Math.ceil(ok.length / 2) ? 'aperto' : 'normal';
    if (ok.includes('normal')) return 'normal';
    return 'folgado';
  }

  function calcCadeiaMacro(D) {
    const lq = ST.cmDados || {};
    const it = lq.itens || {};
    const rrp = it.fed_rrp || null;
    const tga = it.us_tga || null;
    const repo = it.fed_repo || null;
    const sofr = it.sofr_iorb || null;
    const hy = it.hy_oas || null;
    const y102 = it.us_10y2y || null;
    const fxBr = it.br_fluxo_cambial || null;
    const extras = ST.bcDados?.macro_extras || {};
    const sloos = extras.sloos || null;
    const jgb = extras.jgb10y || null;

    const aDxy = anomPorRe(D, /dxy|d[oó]lar.*index|usdx/i);
    const aVix = anomPorRe(D, /\bvix\b/i);
    const aSp = anomPorRe(D, /s&p|sp500|spx|\bspy\b/i);
    const aIbov = anomPorRe(D, /ibov|bvsp/i);
    const aBtc = anomPorRe(D, /bitcoin|\bbtc\b/i);
    const aOuro = anomPorRe(D, /ouro|gold|xau/i);
    const aJpy = anomPorRe(D, /usdjpy|usd\/jpy|iene/i);
    const aUs10 = anomPorRe(D, /us10y|10.*ano|treasury.*10|\btnx\b/i);

    const vDxy = precoVivoAnom(aDxy), vVix = precoVivoAnom(aVix), vSp = precoVivoAnom(aSp),
          vIbov = precoVivoAnom(aIbov), vBtc = precoVivoAnom(aBtc), vOuro = precoVivoAnom(aOuro),
          vJpy = precoVivoAnom(aJpy), vUs10 = precoVivoAnom(aUs10);

    const stRrp = !temNum(rrp?.valor) ? 'nd' : rrp.valor < 15 ? 'aperto' : rrp.valor < 100 ? 'normal' : 'folgado';
    const stTga = !temNum(tga?.valor) ? 'nd' : (temNum(tga.anterior) && tga.valor > tga.anterior + 25 ? 'aperto' : tga.valor > 850 ? 'normal' : 'folgado');
    const stRepo = !temNum(repo?.valor) ? 'nd' : repo.valor > 15 ? 'aperto' : repo.valor > 5 ? 'normal' : 'folgado';
    const stSofr = !temNum(sofr?.valor) ? 'nd' : sofr.valor >= 5 ? 'aperto' : sofr.valor >= 1 ? 'normal' : 'folgado';
    const stHy = !temNum(hy?.valor) ? 'nd' : hy.valor >= 4.5 ? 'aperto' : hy.valor >= 3.5 ? 'normal' : 'folgado';
    const stSloos = !temNum(sloos?.valor) ? 'nd' : sloos.valor >= 20 ? 'aperto' : sloos.valor > 0 ? 'normal' : 'folgado';
    const stJgb = !temNum(jgb?.valor) ? 'nd' : jgb.valor >= 1.5 ? 'aperto' : jgb.valor >= 1.0 ? 'normal' : 'folgado';
    const st102 = !temNum(y102?.valor) ? 'nd' : y102.valor < 0 ? 'aperto' : y102.valor < 0.25 ? 'normal' : 'folgado';
    const stDxy = !aDxy ? 'nd' : (aDxy.ret4s || 0) >= 2.5 ? 'aperto' : (aDxy.ret4s || 0) >= 0.5 ? 'normal' : 'folgado';
    const stVix = !temNum(vVix.px) ? 'nd' : vVix.px >= 25 ? 'aperto' : vVix.px >= 18 ? 'normal' : 'folgado';
    const stFxBr = !temNum(fxBr?.valor) ? 'nd' : fxBr.valor < -2 ? 'aperto' : fxBr.valor < 1 ? 'normal' : 'folgado';
    const stSp = !aSp ? 'nd' : (aSp.dd52 || 0) <= -10 ? 'aperto' : (aSp.dd52 || 0) <= -4 ? 'normal' : 'folgado';
    const stIbov = !aIbov ? 'nd' : (aIbov.dd52 || 0) <= -12 ? 'aperto' : (aIbov.dd52 || 0) <= -5 ? 'normal' : 'folgado';
    const stBtc = !aBtc ? 'nd' : (aBtc.dd52 || 0) <= -25 ? 'aperto' : (aBtc.dd52 || 0) <= -10 ? 'normal' : 'folgado';

    const steps = [
      {
        num: 1, title: 'Política do BC', short: 'BC',
        status: piorStatus([stRrp, stTga, stRepo]),
        desc: 'Colchão de liquidez do Fed (ON RRP), conta do Tesouro (TGA) e uso da janela de Repo.',
        conselho: 'Dalio & Schwartz',
        source: 'FRED · liquidez-sistemica-v1221',
        metrics: [
          { name: 'ON RRP (RRPONTSYD)', val: temNum(rrp?.valor) ? `US$ ${nBr(rrp.valor, 1)} bi` : '—', sub: rrp?.data ? `Data: ${rrp.data}` : 'Aguardando', st: stRrp },
          { name: 'Conta Tesouro (TGA)', val: temNum(tga?.valor) ? `US$ ${nBr(tga.valor, 1)} bi` : '—', sub: tga?.anterior != null ? `Ant.: ${nBr(tga.anterior, 1)} bi (${tga.data || ''})` : (tga?.data || ''), st: stTga },
          { name: 'Standing Repo', val: temNum(repo?.valor) ? `US$ ${nBr(repo.valor, 2)} bi` : '—', sub: repo?.data ? `Data: ${repo.data}` : '', st: stRepo },
        ],
      },
      {
        num: 2, title: 'Financiamento', short: 'Funding',
        status: piorStatus([stSofr, st102, stJgb]),
        desc: 'Custo do dinheiro no overnight (SOFR − IORB), curva americana (10Y − 2Y) e JGB 10Y (carry do iene).',
        conselho: 'Schwartz',
        source: 'FRED · Cotação ao vivo',
        metrics: [
          { name: 'SOFR − IORB', val: temNum(sofr?.valor) ? `${sofr.valor > 0 ? '+' : ''}${nBr(sofr.valor, 0)} bps` : '—', sub: sofr?.anterior != null ? `Ant.: ${nBr(sofr.anterior, 0)} bps (${sofr.data || ''})` : (sofr?.data || ''), st: stSofr },
          { name: 'Curva EUA (10Y − 2Y)', val: temNum(y102?.valor) ? `${y102.valor > 0 ? '+' : ''}${nBr(y102.valor, 2)} p.p.` : '—', sub: y102?.data ? `Data: ${y102.data}` : '', st: st102 },
          { name: 'JGB 10Y (Japão)', val: temNum(jgb?.valor) ? `${nBr(jgb.valor, 2)}%` : (temNum(vUs10.px) ? `${nBr(vUs10.px, 2)}% (US10Y)` : '—'), sub: jgb?.data ? `FRED · ${jgb.data}` : (vUs10.fonte || 'Atualiza via Action'), st: stJgb },
        ],
      },
      {
        num: 3, title: 'Balanços & USD', short: 'Balanços',
        status: piorStatus([stDxy, stVix]),
        desc: 'Pressão do dólar global (DXY) e volatilidade implícita (VIX) refletindo apetite dos intermediários.',
        conselho: 'Dalio & Markowitz',
        source: 'Cotações ao vivo',
        metrics: [
          { name: 'DXY (Dólar Global)', val: temNum(vDxy.px) ? nBr(vDxy.px, 2) : '—', sub: aDxy ? `4s: ${sinal(aDxy.ret4s, 1)} · ${vDxy.fonte}` : 'Sem feed', st: stDxy },
          { name: 'VIX (Volatilidade)', val: temNum(vVix.px) ? nBr(vVix.px, 1) : '—', sub: aVix ? `P${nBr(aVix.percentil, 0)} · ${vVix.fonte}` : 'Sem feed', st: stVix },
          { name: 'USD/JPY (Carry)', val: temNum(vJpy.px) ? nBr(vJpy.px, 2) : '—', sub: aJpy ? `4s: ${sinal(aJpy.ret4s, 1)} · ${vJpy.fonte}` : 'Opcional', st: 'nd' },
        ],
      },
      {
        num: 4, title: 'Crédito', short: 'Crédito',
        status: piorStatus([stHy, stSloos]),
        desc: 'Spreads de alto risco (HY OAS) e pesquisa SLOOS de critérios bancários. Historicamente o crédito se move antes das ações.',
        conselho: 'Dalio & Munger',
        source: 'FRED (BAMLH0A0HYM2 · DRTSCILM)',
        metrics: [
          { name: 'High Yield OAS', val: temNum(hy?.valor) ? `${nBr(hy.valor, 2)}%` : '—', sub: hy?.anterior != null ? `Ant.: ${nBr(hy.anterior, 2)}% (${hy.data || ''})` : (hy?.data || ''), st: stHy },
          { name: 'SLOOS (DRTSCILM)', val: temNum(sloos?.valor) ? `${sloos.valor > 0 ? '+' : ''}${nBr(sloos.valor, 1)}%` : '—', sub: sloos?.data ? `FRED · ${sloos.data}` : 'Atualiza via Action', st: stSloos },
        ],
      },
      {
        num: 5, title: 'Fluxo de Capital', short: 'Fluxo',
        status: piorStatus([stFxBr, stVix]),
        desc: 'Fluxo cambial Brasil e sinal de apetite global por risco.',
        conselho: 'Markowitz',
        source: 'BCB · Mercado',
        metrics: [
          { name: 'Fluxo Cambial BR', val: temNum(fxBr?.valor) ? `${fxBr.valor > 0 ? '+' : ''}US$ ${nBr(fxBr.valor, 2)} bi` : '—', sub: fxBr?.data ? `Data: ${fxBr.data}` : '', st: stFxBr },
          { name: 'Ouro (Abrigo)', val: temNum(vOuro.px) ? nBr(vOuro.px, 0) : '—', sub: aOuro ? `4s: ${sinal(aOuro.ret4s, 1)} · ${vOuro.fonte}` : '', st: 'nd' },
        ],
      },
      {
        num: 6, title: 'Preço dos Ativos', short: 'Preço',
        status: piorStatus([stSp, stIbov, stBtc]),
        desc: 'Desempenho das classes de risco frente às máximas de 52 semanas (atualização ao vivo).',
        conselho: 'Dow & Livermore',
        source: 'Profit · TradingView · Binance',
        metrics: [
          { name: 'S&P 500', val: temNum(vSp.px) ? nBr(vSp.px, 0) : '—', sub: aSp ? `DD 52s: ${nBr(aSp.dd52, 1)}% · ${vSp.fonte}` : '', st: stSp },
          { name: 'Ibovespa', val: temNum(vIbov.px) ? nBr(vIbov.px, 0) : '—', sub: aIbov ? `DD 52s: ${nBr(aIbov.dd52, 1)}% · ${vIbov.fonte}` : '', st: stIbov },
          { name: 'Bitcoin', val: temNum(vBtc.px) ? `US$ ${nBr(vBtc.px, 0)}` : '—', sub: aBtc ? `DD 52s: ${nBr(aBtc.dd52, 1)}% · ${vBtc.fonte}` : '', st: stBtc },
        ],
      },
    ];

    const sBc = steps[0].status, sFund = steps[1].status, sCred = steps[3].status, sPx = steps[5].status;
    let regime = 'Transição neutra', regSt = 'normal',
        headline = 'Os degraus estão mistos — sem sinal extremo de expansão nem de estresse sistêmico.',
        flip = 'SOFR − IORB voltar abaixo de 0 bps e HY OAS comprimir abaixo de 3,5%.';
    if (sCred === 'aperto' && (sFund === 'aperto' || stVix === 'aperto') && sPx !== 'folgado') {
      regime = 'BC apagando incêndio'; regSt = 'aperto';
      headline = 'Estresse simultâneo em financiamento, crédito e risco — atenção à correlação próxima de 1.';
      flip = 'HY OAS recuar abaixo de 4,0% e VIX fechar abaixo de 22.';
    } else if ((sFund === 'aperto' || sCred === 'aperto' || sBc === 'aperto') && sPx === 'folgado') {
      regime = 'Divergência silenciosa'; regSt = 'aperto';
      headline = 'O preço ainda parece forte, mas os degraus anteriores (liquidez/funding/crédito) já pedem cautela.';
      flip = 'Liquidez estabilizar (RRP/TGA) e SOFR − IORB recuar para ≤ 0 bps.';
    } else if (sBc === 'folgado' && sFund === 'folgado' && sCred === 'folgado') {
      regime = 'Expansão saudável'; regSt = 'folgado';
      headline = 'Liquidez, financiamento e crédito sustentam os ativos de risco sem sinal de aperto.';
      flip = 'SOFR − IORB superar +5 bps ou HY OAS romper +3,8%.';
    }

    const forces = [
      ['Liquidez', 'O dinheiro está expandindo ou contraindo?', piorStatus([sBc, sFund]), 'Todos os mercados'],
      ['Juros', 'Quanto vale o dinheiro no tempo?', st102, 'Títulos e ações de crescimento'],
      ['Crédito / Risco', 'Os spreads estão comprimindo ou abrindo?', piorStatus([sCred, stVix]), 'Ações, FX e crédito'],
      ['Dólar Global', 'O financiamento em USD está apertando?', stDxy, 'Emergentes e commodities'],
      ['Preço', 'O mercado já refletiu os degraus acima?', sPx, 'Índices e cripto'],
    ];
    return { steps, regime, regSt, headline, flip, forces, atualizadoEm: lq.atualizado_em || D?.geradoEm || '' };
  }

  function renderCadeiaMacro(D) {
    if (!ST.cmDados && !ST.cmLoad && !ST.cmErro) {
      setTimeout(() => carregarCadeiaMacro(false), 0);
    }
    if (!ST.bcDados && !ST.bcLoad) {
      setTimeout(() => carregarBcScorecard(false), 0);
    }
    const cm = calcCadeiaMacro(D);
    const rs = CM_ST[cm.regSt] || CM_ST.normal;
    const selIdx = Math.max(0, Math.min(cm.steps.length - 1, Number(ST.cmStep) || 0));
    const sel = cm.steps[selIdx];
    const sst = CM_ST[sel.status] || CM_ST.nd;

    const stepsHtml = cm.steps.map((s, idx) => {
      const st = CM_ST[s.status] || CM_ST.nd;
      const on = idx === selIdx;
      return `<button type="button" data-cm-step="${idx}" style="text-align:left;padding:10px 12px;border-radius:10px;border:1.5px solid ${on ? 'var(--acc,#d97706)' : 'var(--bd,rgba(148,163,184,.25))'};background:${on ? 'rgba(217,119,6,.08)' : 'transparent'};cursor:pointer;display:flex;flex-direction:column;gap:6px;min-width:0">
        <div style="display:flex;justify-content:space-between;align-items:center;width:100%;font-size:11px;opacity:.75">
          <span>${s.num}/6</span>
          <span style="width:9px;height:9px;border-radius:50%;background:${st.cor}"></span>
        </div>
        <b style="font-size:12.5px;line-height:1.25">${esc(s.title)}</b>
        <span style="font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:99px;align-self:flex-start;color:${st.cor};background:${st.bg};border:1px solid ${st.bd}">${st.lbl}</span>
      </button>`;
    }).join('');

    const metricsHtml = sel.metrics.map((m) => {
      const ms = CM_ST[m.st] || CM_ST.nd;
      return `<div style="padding:10px 12px;border-radius:10px;border:1px solid var(--bd,rgba(148,163,184,.22));display:flex;justify-content:space-between;gap:8px;align-items:flex-start">
        <div style="min-width:0">
          <small class="mut" style="display:block;font-size:11px">${esc(m.name)}</small>
          <b style="font-size:14px;font-variant-numeric:tabular-nums">${esc(m.val)}</b>
          ${m.sub ? `<small class="mut" style="display:block;font-size:10.5px;margin-top:2px">${esc(m.sub)}</small>` : ''}
        </div>
        <span style="font-size:10px;font-weight:700;padding:2px 6px;border-radius:6px;white-space:nowrap;color:${ms.cor};background:${ms.bg};border:1px solid ${ms.bd}">${ms.short}</span>
      </div>`;
    }).join('');

    const forcesHtml = cm.forces.map(([nome, perg, sk, sens]) => {
      const fst = CM_ST[sk] || CM_ST.nd;
      return `<tr>
        <td><b>${esc(nome)}</b></td>
        <td class="sm mut">${esc(perg)}</td>
        <td><span style="font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:99px;color:${fst.cor};background:${fst.bg};border:1px solid ${fst.bd}">${fst.lbl}</span></td>
        <td class="sm mut">${esc(sens)}</td>
      </tr>`;
    }).join('');

    return `
      <section class="v4-card" style="padding:16px;margin-top:10px">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:12px">
          <div style="min-width:0;flex:1 1 260px">
            <span style="display:inline-flex;align-items:center;gap:6px;font-size:11px;font-weight:700;padding:3px 9px;border-radius:99px;color:${rs.cor};background:${rs.bg};border:1px solid ${rs.bd}">● ${esc(cm.regime)}</span>
            <h3 style="margin:6px 0 3px;font-size:16px">Cadeia de Transmissão Macro</h3>
            <p class="sm mut" style="margin:0">${esc(cm.headline)}</p>
            <small class="mut" style="display:block;margin-top:4px">Virada: <b>${esc(cm.flip)}</b>${cm.atualizadoEm ? ` · Base liquidez: ${esc(geradoTxt(cm.atualizadoEm) || String(cm.atualizadoEm).slice(0, 10))}` : ''}</small>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px">
            <button type="button" class="btn s" data-cm-refresh="1">${ST.cmLoad ? 'Atualizando…' : ICO.atualizar + 'Atualizar'}</button>
            <button type="button" class="btn s" data-cm-png="1">${ICO.baixar}Baixar card</button>
            <button type="button" class="btn s" data-cm-tg="1">${ICO.enviar}Telegram</button>
          </div>
        </div>
        ${ST.cmErro && !ST.cmDados ? `<p class="sm" style="color:#f43f5e">${esc(ST.cmErro)}</p>` : ''}
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-bottom:12px">${stepsHtml}</div>
        <div style="border-top:1px solid var(--bd,rgba(148,163,184,.22));padding-top:12px">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px;margin-bottom:8px">
            <div>
              <b style="font-size:14px">Degrau ${sel.num}/6 · ${esc(sel.title)}</b>
              <span style="margin-left:6px;font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:99px;color:${sst.cor};background:${sst.bg};border:1px solid ${sst.bd}">${sst.lbl}</span>
              <p class="sm mut" style="margin:2px 0 0">${esc(sel.desc)}</p>
            </div>
            <small class="mut">Conselho: <b>${esc(sel.conselho)}</b> · ${esc(sel.source)}</small>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px">${metricsHtml}</div>
        </div>
      </section>
      <section class="v4-card" style="padding:16px;margin-top:10px">
        <h3 style="margin:0 0 8px;font-size:14.5px">As 5 Forças Macro</h3>
        <div class="v4-tablewrap">
          <table class="ext1329-tbl">
            <thead><tr><th>Força</th><th>Pergunta-chave</th><th>Leitura</th><th>Mais sensível</th></tr></thead>
            <tbody>${forcesHtml}</tbody>
          </table>
        </div>
        <p class="sm mut" style="margin:8px 0 0">Zero Supabase: liquidez via FRED/BCB (<code>macro-fiscal.json</code>) + preços ao vivo (Profit, TradingView, Finnhub e Binance).</p>
      </section>
      ${renderEstagioEconomiaCard(D)}`;
  }

  /* ---------- v1676: Curva de Estágio da Economia (Estágios 1–6 · Modelo de Pring) ---------- */
  const PRING_ESTAGIOS = [
    { n: 1, nome: 'Contração inicial', sub: 'Bonds ▲ · Ações ▼ · Comm ▼', bonds: 1, stocks: -1, comm: -1, up: ['Títulos'], dn: ['Ações', 'Commodities'], resumo: 'Atividade desacelera e juros começam a ceder: títulos lideram antes das bolsas.' },
    { n: 2, nome: 'Fundo do ciclo', sub: 'Bonds ▲ · Ações ▲ · Comm ▼', bonds: 1, stocks: 1, comm: -1, up: ['Títulos', 'Ações'], dn: ['Commodities'], resumo: 'Queda nos juros ajuda ações a antecipar a retomada; commodities ainda fracas.' },
    { n: 3, nome: 'Expansão inicial', sub: 'Bonds ▲ · Ações ▲ · Comm ▲', bonds: 1, stocks: 1, comm: 1, up: ['Títulos', 'Ações', 'Commodities'], dn: [], resumo: 'Recuperação ampla: liquidez e crescimento sustentam todas as três classes.' },
    { n: 4, nome: 'Expansão madura', sub: 'Bonds ▼ · Ações ▲ · Comm ▲', bonds: -1, stocks: 1, comm: 1, up: ['Ações', 'Commodities'], dn: ['Títulos'], resumo: 'Inflação e juros pressionam títulos, mas lucros e commodities ainda sobem.' },
    { n: 5, nome: 'Topo do ciclo', sub: 'Bonds ▼ · Ações ▼ · Comm ▲', bonds: -1, stocks: -1, comm: 1, up: ['Commodities'], dn: ['Títulos', 'Ações'], resumo: 'Juros altos apertam múltiplos das ações; commodities costumam ser as últimas a virar.' },
    { n: 6, nome: 'Desaceleração', sub: 'Bonds ▼ · Ações ▼ · Comm ▼', bonds: -1, stocks: -1, comm: -1, up: [], dn: ['Títulos', 'Ações', 'Commodities'], resumo: 'Aperto monetário cobra o preço em tudo até o ciclo voltar para o Estágio 1.' },
  ];

  function calcEstagioEconomia(D) {
    const it = ST.cmDados?.itens || {};
    const y102 = it.us_10y2y || null;
    const aSp = anomPorRe(D, /s&p|sp500|spx|\bspy\b/i);
    const aNdx = anomPorRe(D, /nasdaq|ndx|qqq/i);
    const aIbov = anomPorRe(D, /ibov|bvsp/i);
    const aTlt = anomPorRe(D, /\btlt\b|treasury.*20|bond/i);
    const aUs10 = anomPorRe(D, /us10y|10.*ano|treasury.*10|\btnx\b/i);
    const aOuro = anomPorRe(D, /ouro|gold|xau/i);
    const aOil = anomPorRe(D, /brent|wti|petr[oó]leo|oil/i);
    const aCop = anomPorRe(D, /cobre|copper/i);

    // Títulos: preço de TLT (ret4s) OU inverso da variação de US10Y (ret4s) OU inclinação 10Y-2Y
    let bDir = 0, bTxt = 'Sem dado';
    if (aTlt && temNum(aTlt.ret4s)) {
      bDir = aTlt.ret4s >= 0 ? 1 : -1;
      bTxt = `TLT 4s: ${sinal(aTlt.ret4s, 1)}`;
    } else if (aUs10 && temNum(aUs10.ret4s)) {
      bDir = aUs10.ret4s <= 0 ? 1 : -1;
      bTxt = `US10Y 4s: ${sinal(aUs10.ret4s, 1)} (inverso)`;
    } else if (temNum(y102?.valor) && temNum(y102?.anterior)) {
      bDir = y102.valor >= y102.anterior ? 1 : -1;
      bTxt = `10Y−2Y: ${nBr(y102.valor, 2)} (ant. ${nBr(y102.anterior, 2)})`;
    } else if (temNum(y102?.valor)) {
      bDir = y102.valor >= 0 ? 1 : -1;
      bTxt = `10Y−2Y: ${nBr(y102.valor, 2)} p.p.`;
    }

    // Ações: S&P 500 (ou IBOV como fallback)
    const eqRef = aSp || aNdx || aIbov;
    let sDir = 0, sTxt = 'Sem dado';
    if (eqRef && temNum(eqRef.ret4s)) {
      sDir = eqRef.ret4s >= 0 ? 1 : -1;
      sTxt = `${eqRef.nome || 'S&P 500'} 4s: ${sinal(eqRef.ret4s, 1)}`;
    } else if (eqRef && temNum(eqRef.dd52)) {
      sDir = eqRef.dd52 > -6 ? 1 : -1;
      sTxt = `${eqRef.nome || 'S&P 500'} DD52: ${nBr(eqRef.dd52, 1)}%`;
    }

    // Commodities: média das disponíveis (petróleo, cobre, ouro)
    const commArr = [aOil, aCop, aOuro].filter((x) => x && temNum(x.ret4s));
    let cDir = 0, cTxt = 'Sem dado';
    if (commArr.length) {
      const avg = commArr.reduce((acc, x) => acc + Number(x.ret4s), 0) / commArr.length;
      cDir = avg >= 0 ? 1 : -1;
      cTxt = `Cesta (${commArr.length}) 4s: ${sinal(avg, 1)}`;
    }

    const match = (bDir && sDir && cDir)
      ? PRING_ESTAGIOS.find((e) => e.bonds === bDir && e.stocks === sDir && e.comm === cDir)
      : null;
    // Se faltar um dos 3 ou combinação fora dos 6 clássicos, usa aproximação mais próxima (sem esconder o motivo)
    const estagio = match || (sDir > 0 && bDir <= 0 ? PRING_ESTAGIOS[3] : sDir > 0 ? PRING_ESTAGIOS[2] : cDir > 0 ? PRING_ESTAGIOS[4] : PRING_ESTAGIOS[5]);
    const exato = !!match;
    const assimetria = aNdx && aIbov && temNum(aNdx.ret4s) && temNum(aIbov.ret4s) && (aNdx.ret4s * aIbov.ret4s < 0);
    return { estagio, exato, bDir, bTxt, sDir, sTxt, cDir, cTxt, assimetria };
  }

  function renderEstagioEconomiaCard(D) {
    const ec = calcEstagioEconomia(D);
    const W = 720, H = 290, padX = 24, topY = 44, botY = 238, midY = (topY + botY) / 2;
    const colW = (W - padX * 2) / 6;
    const amp = 74;

    // Senóide contínua: começa em midY (início da contração), vale no meio do Estágio 2, cruza midY no Estágio 3/4, topo no Estágio 5
    const pts = [];
    const N = 120;
    for (let i = 0; i <= N; i++) {
      const t = i / N; // 0..1 ao longo dos 6 estágios
      const x = padX + t * (W - padX * 2);
      const y = midY + Math.sin(t * Math.PI * 2) * amp;
      pts.push(`${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`);
    }
    const curvaD = pts.join(' ');

    const colsSvg = PRING_ESTAGIOS.map((e, i) => {
      const x0 = padX + i * colW;
      const cx = x0 + colW / 2;
      const on = e.n === ec.estagio.n;
      const tx = (i + 0.5) / 6;
      const cy = midY + Math.sin(tx * Math.PI * 2) * amp;
      const dnLbls = e.dn.map((lbl, k) => `<text x="${cx}" y="${topY + 14 + k * 14}" text-anchor="middle" fill="#f87171" font-size="10.5" font-weight="700">${esc(lbl)}</text>`).join('');
      const dnArrow = e.dn.length ? `<text x="${cx}" y="${topY + 14 + e.dn.length * 14 + 3}" text-anchor="middle" fill="#f87171" font-size="13" font-weight="900">▼</text>` : '';
      const upArrow = e.up.length ? `<text x="${cx}" y="${botY - 10 - e.up.length * 14}" text-anchor="middle" fill="#34d399" font-size="13" font-weight="900">▲</text>` : '';
      const upLbls = e.up.map((lbl, k) => `<text x="${cx}" y="${botY - 6 - (e.up.length - 1 - k) * 14}" text-anchor="middle" fill="#34d399" font-size="10.5" font-weight="700">${esc(lbl)}</text>`).join('');
      return `
        <rect x="${x0.toFixed(1)}" y="${topY - 8}" width="${colW.toFixed(1)}" height="${(botY - topY + 18).toFixed(1)}" fill="${on ? 'rgba(245,158,11,0.16)' : 'transparent'}" stroke="${on ? 'rgba(245,158,11,0.65)' : 'rgba(148,163,184,0.22)'}" stroke-dasharray="${on ? 'none' : '3 3'}" stroke-width="${on ? '1.6' : '1'}"/>
        ${dnLbls}${dnArrow}${upArrow}${upLbls}
        <text x="${cx}" y="${botY + 26}" text-anchor="middle" fill="${on ? '#f59e0b' : 'currentColor'}" font-size="11.5" font-weight="${on ? '800' : '600'}" opacity="${on ? '1' : '0.75'}">Estágio ${e.n}</text>
        ${on ? `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="7" fill="#f59e0b" stroke="#0b1020" stroke-width="2.2"/><text x="${cx.toFixed(1)}" y="${(cy - 13).toFixed(1)}" text-anchor="middle" fill="#f59e0b" font-size="10" font-weight="800">HOJE</text>` : ''}`;
    }).join('');

    const dirBadge = (dir, nome, txt) => {
      const cor = dir > 0 ? '#10b981' : dir < 0 ? '#f43f5e' : '#94a3b8';
      const bg = dir > 0 ? 'rgba(16,185,129,.12)' : dir < 0 ? 'rgba(244,63,94,.12)' : 'rgba(148,163,184,.10)';
      const seta = dir > 0 ? '▲ Alta' : dir < 0 ? '▼ Queda' : '— N/D';
      return `<div style="padding:9px 11px;border-radius:10px;border:1px solid var(--bd,rgba(148,163,184,.22));display:flex;justify-content:space-between;align-items:center;gap:8px">
        <div><small class="mut" style="display:block;font-size:11px">${esc(nome)}</small><b style="font-size:12.5px">${esc(txt)}</b></div>
        <span style="font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:99px;color:${cor};background:${bg};white-space:nowrap">${seta}</span>
      </div>`;
    };

    const hojeStr = new Date().toLocaleDateString('pt-BR');
    return `
      <section class="v4-card" style="padding:16px;margin-top:10px">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:10px">
          <div>
            <small class="ext1329-kick">CICLO ECONÔMICO · MODELO DE 6 ESTÁGIOS (PRING)</small>
            <h3 style="margin:2px 0 3px;font-size:15.5px">Curva de Estágio da Economia · <span style="color:var(--gf-amb-tx,#f59e0b)">Estágio ${ec.estagio.n} (${esc(ec.estagio.nome)})</span></h3>
            <p class="sm mut" style="margin:0">${esc(ec.estagio.resumo)}</p>
          </div>
          <small class="mut">Atualizado: <b>${esc(hojeStr)}</b> · ${ec.exato ? 'correspondência exata' : 'aproximação'}</small>
        </div>
        <div style="overflow-x:auto;-webkit-overflow-scrolling:touch">
          <svg viewBox="0 0 ${W} ${H}" style="width:100%;min-width:540px;height:auto;display:block" role="img" aria-label="Curva de Estágio da Economia com 6 estágios">
            <text x="${padX + 6}" y="${midY - 8}" fill="#10b981" font-size="10.5" font-weight="700">Expansão</text>
            <text x="${padX + 6}" y="${midY + 15}" fill="#f43f5e" font-size="10.5" font-weight="700">Contração</text>
            <line x1="${padX}" y1="${midY}" x2="${W - padX}" y2="${midY}" stroke="currentColor" stroke-opacity="0.35" stroke-width="1.2"/>
            <path d="${curvaD}" fill="none" stroke="currentColor" stroke-opacity="0.82" stroke-width="2.4"/>
            ${colsSvg}
          </svg>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(195px,1fr));gap:8px;margin-top:10px">
          ${dirBadge(ec.bDir, 'Títulos (Bonds)', ec.bTxt)}
          ${dirBadge(ec.sDir, 'Ações (Stocks)', ec.sTxt)}
          ${dirBadge(ec.cDir, 'Commodities', ec.cTxt)}
        </div>
        ${ec.assimetria ? '<p class="sm" style="margin:8px 0 0;color:var(--gf-amb-tx,#f59e0b)"><b>Nota de assimetria:</b> Nasdaq e Ibovespa apontam direções opostas na janela de 4 semanas — típico de transição entre Estágios 5, 6 e 1.</p>' : ''}
        <p class="sm mut" style="margin:8px 0 0">A posição <b>HOJE</b> recalcula automaticamente conforme os preços diários (Profit, TradingView, Finnhub e Binance) e a curva de juros evoluem.</p>
      </section>`;
  }

  function gerarCardCadeiaMacroPng(D, cm) {
    const W = 1080, H = 1350;
    const cv = d.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    const g = c.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#0b1020'); g.addColorStop(0.55, '#131d33'); g.addColorStop(1, '#0a0f1c');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    const rs = CM_ST[cm.regSt] || CM_ST.normal;

    c.fillStyle = '#c9a66b'; c.font = '700 22px ui-monospace,monospace';
    c.fillText('DIÁRIO DE TRADER · MERCADO › TEMPO', 64, 86);
    c.fillStyle = '#f8fafc'; c.font = '800 50px system-ui,sans-serif';
    c.fillText('Cadeia de Transmissão Macro', 64, 152);
    c.fillStyle = rs.cor; c.font = '700 26px ui-monospace,monospace';
    c.fillText(`● REGIME: ${cm.regime.toUpperCase()}`, 64, 200);

    // Grid 2x3 dos 6 degraus
    const cw = (W - 128 - 28) / 2, ch = 178;
    cm.steps.forEach((s, i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const x = 64 + col * (cw + 28), y = 248 + row * (ch + 24);
      const st = CM_ST[s.status] || CM_ST.nd;
      c.fillStyle = 'rgba(22,32,51,.92)'; c.fillRect(x, y, cw, ch);
      c.strokeStyle = st.bd; c.lineWidth = 2; c.strokeRect(x, y, cw, ch);
      c.fillStyle = '#94a3b8'; c.font = '700 20px ui-monospace,monospace';
      c.fillText(`${s.num}/6`, x + 26, y + 40);
      c.fillStyle = st.cor; c.beginPath(); c.arc(x + cw - 36, y + 32, 10, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#f8fafc'; c.font = '800 29px system-ui,sans-serif';
      c.fillText(s.title, x + 26, y + 86);
      c.fillStyle = st.cor; c.font = '700 20px ui-monospace,monospace';
      c.fillText(st.short, x + 26, y + 122);
      const m0 = s.metrics[0];
      if (m0) {
        c.fillStyle = '#cbd5e1'; c.font = '500 20px system-ui,sans-serif';
        c.fillText(`${m0.name}: ${m0.val}`.slice(0, 34), x + 26, y + 156);
      }
    });

    // Bloco leitura
    const ly = 874;
    c.fillStyle = 'rgba(26,36,56,.88)'; c.fillRect(64, ly, W - 128, 178);
    c.strokeStyle = 'rgba(201,166,107,.4)'; c.lineWidth = 2; c.strokeRect(64, ly, W - 128, 178);
    c.fillStyle = '#c9a66b'; c.font = '700 21px ui-monospace,monospace';
    c.fillText('LEITURA PRINCIPAL', 94, ly + 44);
    c.fillStyle = '#e2e8f0'; c.font = '500 25px system-ui,sans-serif';
    const words = cm.headline.split(' '); let line = '', ty = ly + 88;
    for (const wd of words) {
      const tst = line ? line + ' ' + wd : wd;
      if (c.measureText(tst).width > W - 196 && line) { c.fillText(line, 94, ty); ty += 34; line = wd; } else line = tst;
    }
    if (line) c.fillText(line, 94, ty);

    // Virada + rodapé
    c.fillStyle = '#94a3b8'; c.font = '600 21px system-ui,sans-serif';
    c.fillText('Condição de virada:', 64, 1126);
    c.fillStyle = '#f8fafc'; c.font = '700 23px system-ui,sans-serif';
    c.fillText(cm.flip.slice(0, 76), 64, 1164);
    c.fillStyle = '#64748b'; c.font = '500 19px ui-monospace,monospace';
    c.fillText('FRED · BCB · Profit · TradingView · Binance · Zero Supabase', 64, H - 56);
    return cv.toDataURL('image/png');
  }

  function conteudoHtml() {
    if (ST.loading && !ST.dados) {
      return '<div class="v4-card" style="padding:20px;text-align:center"><p class="mut">Calculando Máquina do Tempo (2007–hoje): termômetros, eventos e ciclos de juros…</p></div>';
    }
    if (ST.erro && !ST.dados) {
      return `<div class="v4-card" style="padding:18px"><p>${esc(ST.erro)}</p><button type="button" class="btn s" data-ext-refresh="1">Tentar novamente</button></div>`;
    }
    const D = ST.dados || { indices: [], anomalias: [] };
    const indices = D.indices || [];
    const sel = indices.find((x) => x.id === ST.selId) || indices[0];
    if (!sel && ST.modo !== 'marcos' && ST.modo !== 'setorial' && ST.modo !== 'valuation_crises' && ST.modo !== 'cadeia_macro') return '<div class="v4-card" style="padding:18px"><p class="mut">Nenhum indicador disponível.</p></div>';

    const modoTabs = `
      <div class="mt1341-subtabs" role="tablist" aria-label="Visões da Máquina do Tempo">
        <button type="button" class="btn s ${ST.modo === 'termometros' ? 'on' : ''}" data-mt-modo="termometros">Termômetros</button>
        <button type="button" class="btn s ${ST.modo === 'timeline' ? 'on' : ''}" data-mt-modo="timeline">Linha do Tempo</button>
        <button type="button" class="btn s ${ST.modo === 'cenarios' ? 'on' : ''}" data-mt-modo="cenarios">Juros &amp; Cenários</button>
        <button type="button" class="btn s ${ST.modo === 'marcos' ? 'on' : ''}" data-mt-modo="marcos">Marcos &amp; Valuation</button>
        <button type="button" class="btn s ${ST.modo === 'setorial' ? 'on' : ''}" data-mt-modo="setorial">Comparativo Setorial</button>
        <button type="button" class="btn s ${ST.modo === 'valuation_crises' ? 'on' : ''}" data-mt-modo="valuation_crises">Estudo Vivo P/L</button>
        <button type="button" class="btn s ${ST.modo === 'cadeia_macro' ? 'on' : ''}" data-mt-modo="cadeia_macro">Cadeia Macro</button>
      </div>`;

    const cabecalho = `
      <div class="ext1329-head">
        <div>
          <small class="ext1329-kick">MÁQUINA DO TEMPO · 2007–HOJE</small>
          <h2 style="margin:2px 0 4px">O mercado já esteve assim?</h2>
          <p class="sm mut" style="margin:0">Termômetros de estresse, ${(D.maquina?.eventos || []).length || 'os'} eventos históricos (crises, guerras, juros, notícias e eleições), ciclos de Selic/Fed e comparador Hoje × Passado.</p>
          ${geradoTxt(D.geradoEm) ? `<small class="mut" data-mt-gerado style="display:block;margin-top:4px">Dados de ${esc(geradoTxt(D.geradoEm))} · atualiza sozinho após cada reunião do Copom e do Fed</small>` : ''}
        </div>
        <button type="button" class="btn s" data-ext-refresh="1">${ST.loading ? 'Atualizando…' : ICO.atualizar + 'Atualizar'}</button>
      </div>
      ${modoTabs}`;

    if (ST.modo === 'timeline') return cabecalho + renderLinhaTempo(D);
    if (ST.modo === 'cenarios') return cabecalho + renderJurosCenarios(D);
    if (ST.modo === 'marcos') return cabecalho + renderMarcosValuation();
    if (ST.modo === 'setorial') return cabecalho + renderComparativoSetorial();
    if (ST.modo === 'valuation_crises') return cabecalho + renderValuationCrisesV1579();
    if (ST.modo === 'cadeia_macro') return cabecalho + renderCadeiaMacro(D);

    const tabs = indices.map((x) =>
      `<button type="button" class="ext1329-tab ${x.id === sel.id ? 'on' : ''}" data-ext-sel="${esc(x.id)}">
        <span>${esc(x.categoria)}</span>
        <b style="color:${esc(x.status?.cor || '#E2E8F0')}">${nBr(x.valor, 1)}</b>
        <small>P${nBr(x.percentil, 0)}</small>
      </button>`
    ).join('');

    const anoms = (D.anomalias || []).filter((a) => {
      if (ST.grp === 'todos') return true;
      if (ST.grp === 'acoes') return /Ações|Volatilidade|Crédito/i.test(a.grupo);
      if (ST.grp === 'moedas') return a.grupo === 'Moedas';
      if (ST.grp === 'cripto') return a.grupo === 'Cripto';
      return /Commodities|Juros/i.test(a.grupo);
    });

    const linhasAnom = anoms.map((a) => {
      const zCls = Math.abs(a.z || 0) >= 2 ? 'ext1329-z-ext' : '';
      const rCls = (a.ret1s || 0) >= 0 ? 'g' : 'r';
      return `<tr class="${a.extremo ? 'ext1329-row-ext' : ''}">
        <td><b>${esc(a.nome)}</b><small class="mut" style="display:block;font-size:11px">${esc(a.grupo)}</small></td>
        <td class="num">${esc(a.cur ? a.cur + ' ' : '')}${nBr(a.px, a.casas)}</td>
        <td class="num ${rCls}">${sinal(a.ret1s, 2)}</td>
        <td class="num">${sinal(a.ret4s, 1)}</td>
        <td class="num ${a.dd52 <= -20 ? 'r' : ''}">${nBr(a.dd52, 1)}%</td>
        <td class="num ${zCls}">${a.z > 0 ? '+' : ''}${nBr(a.z, 2)}σ</td>
        <td class="num"><b>P${nBr(a.percentil, 0)}</b></td>
      </tr>`;
    }).join('');

    return `
      ${cabecalho}
      <div class="ext1329-tabs" role="tablist">${tabs}</div>
      <section class="v4-card ext1329-stage">
        <div class="ext1329-topmeta">
          <div>
            <b style="font-size:17px">${esc(sel.titulo)}</b>
            <div class="sm mut">${esc(sel.subtitulo)}</div>
          </div>
          <div class="ext1329-kpis">
            <div><small>ÍNDICE</small><b style="color:${esc(sel.status?.cor || '#22D3EE')}">${nBr(sel.valor, 1)}${esc(sel.unidade || '')}</b></div>
            <div><small>STATUS · P${nBr(sel.percentil, 0)}</small><b style="color:${esc(sel.status?.cor || '#22D3EE')}">${esc(sel.status?.rot || 'NORMAL')}</b></div>
            <div><small>${esc(sel.precoLabel || 'REF')}</small><b>${esc(sel.precoTxt || '—')}</b></div>
          </div>
        </div>
        <div class="ext1329-chartbox">${graficoSvg(sel, (D.maquina?.hojeVsPassado || []).map((c) => c.d))}</div>
        <div class="ext1329-editorial">
          ${(sel.texto || []).map((p, i) => `<p class="${i === 2 ? 'sm mut' : ''}">${esc(p)}</p>`).join('')}
        </div>
        <div class="ext1329-acts">
          <button type="button" class="btn s" data-ext-png="${esc(sel.id)}">${ICO.baixar}Baixar Card PNG</button>
          <button type="button" class="btn s" data-ext-tg="${esc(sel.id)}">${ICO.enviar}Enviar no Telegram</button>
          <button type="button" class="btn s" data-ext-copy="${esc(sel.id)}">${ICO.copiar}Copiar texto</button>
        </div>
      </section>
      <section class="v4-card ext1329-anom">
        <div class="v4-head" style="margin-bottom:8px">
          <h3>Scanner de Anomalias · Ações, Moedas, Cripto, Commodities &amp; Juros</h3>
          <span class="sm mut">Z-Score semanal histórico</span>
        </div>
        <div class="ext1329-fbar" role="group" aria-label="Filtrar classe de ativo">
          ${[['todos', 'Todos'], ['cripto', 'Cripto'], ['acoes', 'Ações & Crédito'], ['moedas', 'Moedas'], ['comm', 'Commodities & Juros']].map(([k, n]) =>
            `<button type="button" class="btn s ${ST.grp === k ? 'on' : ''}" data-ext-grp="${k}">${n}</button>`
          ).join('')}
        </div>
        <div class="v4-tablewrap" style="overflow-x:auto">
          <table class="v4-table ext1329-tbl">
            <thead><tr><th>Ativo</th><th class="num">Preço</th><th class="num">1 sem</th><th class="num">4 sem</th><th class="num">DD 52s</th><th class="num">Z-Score</th><th class="num">Percentil</th></tr></thead>
            <tbody>${linhasAnom || '<tr><td colspan="7" class="mut">Sem ativos neste filtro.</td></tr>'}</tbody>
          </table>
        </div>
      </section>`;
  }

  function view() {
    if (!ST.dados && !ST.loading) setTimeout(() => carregar(false), 0);
    return '<div id="ext1329-root" class="ext1329-root">' + conteudoHtml() + '</div>';
  }

  d.addEventListener('input', (ev) => {
    const ta = ev.target?.closest?.('[data-mt-nota]');
    if (!ta) return;
    salvarNotaEv(ta.dataset.mtNota, ta.value);
  });

  async function baixarOuCompartilharPng(dataUrl, filename, titulo) {
    const blob = await (await fetch(dataUrl)).blob();
    const file = typeof File === 'function' ? new File([blob], filename, { type: 'image/png' }) : null;
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: titulo || 'Máquina do Tempo' });
        w.toast?.('Card PNG pronto!');
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    const isIOS = /iPad|iPhone|iPod/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (isIOS) {
      let ov = d.getElementById('ext1338-png-ov');
      if (ov) ov.remove();
      ov = d.createElement('div');
      ov.id = 'ext1338-png-ov';
      ov.style.cssText = 'position:fixed;inset:0;z-index:2147483500;background:rgba(4,7,13,.94);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px;gap:12px';
      ov.innerHTML = `<div style="color:#E2E8F0;font:600 13px system-ui,sans-serif;text-align:center">Segure a imagem abaixo e toque em <b>Salvar em Fotos</b></div>
        <img src="${dataUrl}" alt="${esc(titulo || 'Máquina do Tempo')}" style="max-width:100%;max-height:72vh;border-radius:12px;border:1px solid rgba(34,211,238,.35)"/>
        <button type="button" class="btn s" style="min-width:140px">Fechar</button>`;
      ov.querySelector('button').onclick = () => ov.remove();
      ov.onclick = (e2) => { if (e2.target === ov) ov.remove(); };
      d.body.appendChild(ov);
      return;
    }
    const burl = URL.createObjectURL(blob);
    const a = d.createElement('a');
    a.href = burl; a.download = filename; a.style.display = 'none';
    d.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(burl); }, 1500);
    w.toast?.('Card PNG baixado!');
  }

  function wrapLines(ctx, txt, maxW, maxL) {
    const words = String(txt || '').split(/\s+/).filter(Boolean), out = [];
    let cur = '';
    for (const wd of words) {
      const t = cur ? cur + ' ' + wd : wd;
      if (ctx.measureText(t).width > maxW && cur) { out.push(cur); cur = wd; } else cur = t;
    }
    if (cur) out.push(cur);
    if (out.length > maxL) { out.length = maxL; out[maxL - 1] = out[maxL - 1].replace(/\s+\S*$/, '') + '…'; }
    return out;
  }

  function gerarCardEventoPng(ev) {
    const W = 1080, H = 1350, cv = d.createElement('canvas');
    cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    const cm = CAT_META[ev.cat] || { n: 'EVENTO', cor: '#22D3EE' };
    const bg = c.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0B0F17'); bg.addColorStop(1, '#06080E');
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(148,163,184,0.18)'; c.lineWidth = 2; c.strokeRect(24, 24, W - 48, H - 48);

    c.fillStyle = '#22D3EE'; c.font = '700 22px ui-monospace,monospace';
    c.fillText('DIÁRIO DE TRADER · MÁQUINA DO TEMPO', 64, 88);
    c.fillStyle = cm.cor; c.font = '700 22px ui-monospace,monospace';
    c.textAlign = 'right'; c.fillText(`${cm.n} · ${fmtMesAno(ev.d).toUpperCase()}`, W - 64, 88);
    c.textAlign = 'left';

    c.fillStyle = '#F8FAFC'; c.font = '800 50px system-ui,-apple-system,sans-serif';
    let y = 162;
    for (const ln of wrapLines(c, ev.titulo, W - 128, 3)) { c.fillText(ln, 64, y); y += 60; }
    c.fillStyle = '#94A3B8'; c.font = '500 26px system-ui,-apple-system,sans-serif';
    y += 8;
    for (const ln of wrapLines(c, ev.resumo, W - 128, 4)) { c.fillText(ln, 64, y); y += 36; }

    const meus = resumoTradesPeriodo(ev.d);
    if (meus) {
      y += 14;
      c.fillStyle = meus.pl >= 0 ? 'rgba(16,185,129,0.14)' : 'rgba(239,68,68,0.14)';
      c.fillRect(64, y, W - 128, 56);
      c.fillStyle = meus.pl >= 0 ? '#34D399' : '#F87171';
      c.font = '700 24px system-ui,-apple-system,sans-serif';
      c.fillText(`Você operou nessa semana: ${meus.n} trade(s) · ${meus.plTxt}`, 84, y + 36);
      y += 74;
    }

    y += 28;
    c.fillStyle = '#111827'; c.fillRect(64, y, W - 128, 56 + (ev.reacoes || []).length * 64);
    c.strokeStyle = 'rgba(148,163,184,0.18)'; c.strokeRect(64, y, W - 128, 56 + (ev.reacoes || []).length * 64);
    c.fillStyle = '#94A3B8'; c.font = '700 18px ui-monospace,monospace';
    c.fillText('ATIVO', 86, y + 36);
    c.textAlign = 'right';
    c.fillText('1 SEM', 480, y + 36); c.fillText('1 MÊS', 630, y + 36);
    c.fillText('3 MESES', 785, y + 36); c.fillText('PIOR', 915, y + 36); c.fillText('VOLTOU', W - 82, y + 36);

    (ev.reacoes || []).forEach((r, i) => {
      const ry = y + 96 + i * 64;
      c.strokeStyle = 'rgba(148,163,184,0.1)'; c.beginPath(); c.moveTo(80, ry - 38); c.lineTo(W - 80, ry - 38); c.stroke();
      c.textAlign = 'left'; c.fillStyle = '#F8FAFC'; c.font = '700 24px system-ui,sans-serif'; c.fillText(r.n, 86, ry);
      c.textAlign = 'right'; c.font = '700 22px ui-monospace,monospace';
      c.fillStyle = r.s1 >= 0 ? '#34D399' : '#F87171'; c.fillText(sinal(r.s1, 1), 480, ry);
      c.fillStyle = r.s4 >= 0 ? '#34D399' : '#F87171'; c.fillText(sinal(r.s4, 1), 630, ry);
      c.fillStyle = r.s12 >= 0 ? '#34D399' : '#F87171'; c.fillText(sinal(r.s12, 1), 785, ry);
      c.fillStyle = '#F87171'; c.fillText(sinal(r.pior, 1), 915, ry);
      c.fillStyle = '#CBD5E1'; c.fillText(String(r.voltou || '—'), W - 82, ry);
    });

    c.textAlign = 'left'; c.fillStyle = '#64748B'; c.font = '500 20px ui-monospace,monospace';
    c.fillText('diariodetrader · dados semanais históricos (Yahoo Finance) · não é recomendação', 64, H - 56);
    return cv.toDataURL('image/png');
  }

  function gerarCardAnalogiaPng(D) {
    const W = 1080, H = 1350, cv = d.createElement('canvas');
    cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    const bg = c.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0B0F17'); bg.addColorStop(1, '#06080E');
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(148,163,184,0.18)'; c.lineWidth = 2; c.strokeRect(24, 24, W - 48, H - 48);

    const an0 = (D?.maquina?.hojeVsPassado || [])[0];
    const anoAn = an0?.d ? String(an0.d).slice(0, 4) : 'PASSADO';
    const anoHj = String(new Date().getFullYear());

    c.fillStyle = '#22D3EE'; c.font = '700 22px ui-monospace,monospace';
    c.fillText('DIÁRIO DE TRADER · MÁQUINA DO TEMPO', 64, 88);
    c.fillStyle = '#F8FAFC'; c.font = '900 72px system-ui,-apple-system,sans-serif';
    c.fillText(`HOJE × PASSADO (${anoAn} × ${anoHj})`, 64, 174);
    c.fillStyle = '#94A3B8'; c.font = '500 25px system-ui,-apple-system,sans-serif';
    c.fillText('Os 5 termômetros de estresse hoje e as 3 semanas históricas mais parecidas', 64, 218);

    // 5 termômetros
    const inds = (D?.indices || []).slice(0, 5);
    let y = 260;
    if (inds.length) {
      const colW = (W - 128) / inds.length;
      inds.forEach((x, i) => {
        const bx = 64 + i * colW, bw = colW - 12;
        c.fillStyle = '#111827'; c.fillRect(bx, y, bw, 150);
        c.strokeStyle = 'rgba(148,163,184,0.2)'; c.strokeRect(bx, y, bw, 150);
        c.fillStyle = '#94A3B8'; c.font = '700 16px ui-monospace,monospace';
        c.fillText(String(x.categoria || '').toUpperCase().slice(0, 12), bx + 14, y + 34);
        c.fillStyle = x.status?.cor || '#22D3EE'; c.font = '800 44px ui-monospace,monospace';
        c.fillText(nBr(x.valor, 1), bx + 14, y + 92);
        c.fillStyle = '#CBD5E1'; c.font = '600 16px ui-monospace,monospace';
        c.fillText(`P${nBr(x.percentil, 0)} · ${String(x.status?.rot || '').slice(0, 10)}`, bx + 14, y + 130);
      });
      y += 186;
    }

    // 3 semanas parecidas
    for (const an of (D?.maquina?.hojeVsPassado || []).slice(0, 3)) {
      c.fillStyle = '#111827'; c.fillRect(64, y, W - 128, 224);
      c.strokeStyle = 'rgba(34,211,238,0.26)'; c.strokeRect(64, y, W - 128, 224);
      c.fillStyle = '#F8FAFC'; c.font = '800 30px system-ui,sans-serif';
      c.fillText(`Semana de ${fmtMesAno(an.d)} (${an.d})`, 88, y + 48);
      c.textAlign = 'right'; c.fillStyle = '#22D3EE'; c.font = '700 26px ui-monospace,monospace';
      c.fillText(`${an.sim}% parecido`, W - 88, y + 48);
      c.textAlign = 'left'; c.fillStyle = '#94A3B8'; c.font = '600 18px ui-monospace,monospace';
      c.fillText('O QUE VEIO 1 MÊS DEPOIS:', 88, y + 92);
      const deps = Object.values(an.depois || {}).slice(0, 5);
      const dw = (W - 176) / Math.max(1, deps.length);
      deps.forEach((p, idx) => {
        const px = 88 + idx * dw;
        c.fillStyle = '#94A3B8'; c.font = '700 18px system-ui,sans-serif'; c.fillText(p.n, px, y + 138);
        c.fillStyle = p.s4 >= 0 ? '#34D399' : '#F87171'; c.font = '800 32px ui-monospace,monospace';
        c.fillText(sinal(p.s4, 1), px, y + 184);
      });
      y += 248;
    }

    c.fillStyle = '#64748B'; c.font = '500 20px ui-monospace,monospace';
    c.fillText('diariodetrader · máquina do tempo · passado não garante retorno futuro', 64, H - 56);
    return cv.toDataURL('image/png');
  }

  d.addEventListener('click', async (ev) => {
    const el = ev.target?.closest?.('[data-ext-sel],[data-ext-grp],[data-ext-refresh],[data-ext-png],[data-ext-tg],[data-ext-copy],[data-mt-modo],[data-mt-cat],[data-mt-ev],[data-mt-back],[data-mt-ciclo],[data-mt-fase],[data-mt-aurea],[data-mt-ev-png],[data-mt-ev-tg],[data-mt-an-png],[data-mt-an-tg],[data-mh-grp],[data-mh-aj],[data-mh-val],[data-mh-png],[data-mh-tg],[data-mh-retry],[data-set-preset],[data-set-mbar],[data-set-mlin],[data-set-go],[data-set-png],[data-set-tg],[data-set-retry],[data-vc-png],[data-vc-tg],[data-vc-retry],[data-cm-step],[data-cm-refresh],[data-cm-png],[data-cm-tg],[data-bc-tab],[data-bc-form],[data-bc-pre-save],[data-bc-pos-save],[data-bc-del],[data-bc-png],[data-bc-tg]');
    if (!el) return;
    ev.preventDefault();
    if (el.dataset.mtModo) { ST.modo = el.dataset.mtModo; ST.evSel = ''; repinta(); return; }
    if (el.dataset.bcTab) { ST.bcTab = BC_NOMES[el.dataset.bcTab] ? el.dataset.bcTab : 'COPOM'; ST.bcForm = ''; repinta(); return; }
    if ('bcForm' in el.dataset) { ST.bcForm = el.dataset.bcForm || ''; repinta(); return; }
    if (el.dataset.bcPreSave) {
      const bc = BC_NOMES[ST.bcTab] ? ST.bcTab : 'COPOM';
      const dataReuniao = d.getElementById('bc-pre-data')?.value || new Date().toISOString().slice(0, 10);
      const decisao = (d.getElementById('bc-pre-dec')?.value || '').trim();
      const placar = (d.getElementById('bc-pre-plc')?.value || '').trim();
      if (!decisao) { w.toast?.('Informe a decisão esperada (ex.: manter).'); return; }
      const novo = {
        id: `${bc.toLowerCase()}-${Date.now()}`, banco: bc, local: true, dataReuniao,
        prev: {
          decisao, placar,
          argumentos: (d.getElementById('bc-pre-arg')?.value || '').trim(),
          gatilhos: (d.getElementById('bc-pre-gat')?.value || '').trim(),
          tom: (d.getElementById('bc-pre-tom')?.value || '').trim(),
          travadoEm: new Date().toISOString(),
        },
        real: null,
      };
      const arr = lerBcLocal().filter((x) => !(x.banco === bc && x.dataReuniao === dataReuniao));
      arr.unshift(novo); salvarBcLocal(arr); ST.bcForm = ''; repinta();
      w.toast?.('Pré-reunião travada com data/hora atual.');
      return;
    }
    if (el.dataset.bcPosSave) {
      const bc = BC_NOMES[ST.bcTab] ? ST.bcTab : 'COPOM';
      const decisao = (d.getElementById('bc-pos-dec')?.value || '').trim();
      const placar = (d.getElementById('bc-pos-plc')?.value || '').trim();
      const divulgadoEm = (d.getElementById('bc-pos-dt')?.value || '').trim() || new Date().toISOString();
      const arr = lerBcLocal();
      const alvo = arr.find((x) => x.banco === bc);
      if (!alvo) { w.toast?.('Salve primeiro a pré-reunião.'); return; }
      alvo.real = {
        decisao, placar, divulgadoEm,
        argumentos: (d.getElementById('bc-pos-arg')?.value || '').trim(),
        tom: (d.getElementById('bc-pos-tom')?.value || '').trim(),
      };
      salvarBcLocal(arr); ST.bcForm = ''; repinta();
      const sc = pontuarBcPorCodigo(alvo.prev, alvo.real);
      w.toast?.(`Pontuado por código: decisão ${BC_SCORE_META[sc.decisaoScore].lbl} · placar ${BC_SCORE_META[sc.placarScore].lbl}.`);
      return;
    }
    if (el.dataset.bcDel) {
      salvarBcLocal(lerBcLocal().filter((x) => x.id !== el.dataset.bcDel));
      ST.bcForm = ''; repinta(); w.toast?.('Registro local removido.'); return;
    }
    if (el.dataset.bcPng || el.dataset.bcTg) {
      const bc = BC_NOMES[ST.bcTab] ? ST.bcTab : 'COPOM';
      const rec = bcListaBanco(bc)[0];
      if (!rec) { w.toast?.('Nenhum registro para gerar card.'); return; }
      const txt0 = el.textContent; el.disabled = true; el.textContent = el.dataset.bcTg ? 'Enviando…' : 'Gerando…';
      try {
        const dataUrl = gerarCardBcScorecardPng(bc, rec);
        const nomeArq = `placar-${bc.toLowerCase()}-${rec.dataReuniao || new Date().toISOString().slice(0, 10)}.png`;
        if (el.dataset.bcPng) {
          await baixarOuCompartilharPng(dataUrl, nomeArq, `Placar ${bc}`);
        } else {
          const sc = rec.real ? pontuarBcPorCodigo(rec.prev, rec.real) : null;
          const cap = `🏛 <b>Placar ${bc} · ${esc(rec.dataReuniao || '')}</b>\nPrevisto: ${esc(rec.prev?.decisao || '—')} (${esc(rec.prev?.placar || '—')})${rec.real ? `\nRealizado: ${esc(rec.real.decisao || '—')} (${esc(rec.real.placar || '—')})\nDecisão: <b>${BC_SCORE_META[sc.decisaoScore].lbl}</b> · Placar: <b>${BC_SCORE_META[sc.placarScore].lbl}</b>` : '\n<i>Pré-reunião travada — aguardando decisão.</i>'}`;
          const r = await fetch(API + '/v1/telegram/foto', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              id: `bc-card-${Date.now()}`, tipo: 'placar_bc', somenteFoto: true, forcar: true,
              pngBase64: dataUrl.replace(/^data:image\/png;base64,/, ''),
              filename: nomeArq, caption: cap.slice(0, 980),
            }),
          }).then((res) => res.json());
          w.toast?.(r?.ok ? `Card ${bc} enviado no Telegram!` : 'Falha ao enviar ao Telegram.');
        }
      } catch { w.toast?.('Erro ao gerar card do placar.'); }
      finally { el.disabled = false; el.textContent = txt0; }
      return;
    }
    if (el.dataset.cmStep != null) { ST.cmStep = Number(el.dataset.cmStep) || 0; repinta(); return; }
    if (el.dataset.cmRefresh) { await carregarCadeiaMacro(true); return; }
    if (el.dataset.cmPng || el.dataset.cmTg) {
      if (!ST.cmDados) await carregarCadeiaMacro(false);
      const cm = calcCadeiaMacro(ST.dados || { indices: [], anomalias: [] });
      const txt0 = el.textContent; el.disabled = true; el.textContent = el.dataset.cmTg ? 'Enviando…' : 'Gerando…';
      try {
        const dataUrl = gerarCardCadeiaMacroPng(ST.dados || {}, cm);
        const nomeArq = `cadeia-macro-${new Date().toISOString().slice(0, 10)}.png`;
        if (el.dataset.cmPng) {
          await baixarOuCompartilharPng(dataUrl, nomeArq, 'Cadeia de Transmissão Macro');
        } else {
          const ic = (s) => (s === 'folgado' ? '🟢' : s === 'normal' ? '🟡' : s === 'aperto' ? '🔴' : '⚪');
          const linhas = cm.steps.map((s) => `${ic(s.status)} ${s.num}. ${s.title}: ${(CM_ST[s.status] || CM_ST.nd).lbl}`).join('\n');
          const r = await fetch(API + '/v1/telegram/foto', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              id: `cm-card-${Date.now()}`, tipo: 'cadeia_macro', somenteFoto: true, forcar: true,
              pngBase64: dataUrl.replace(/^data:image\/png;base64,/, ''),
              filename: nomeArq,
              caption: `📡 <b>Cadeia de Transmissão Macro</b>\nRegime: <b>${esc(cm.regime)}</b>\n\n${linhas}\n\n💡 ${esc(cm.headline)}\n🎯 Virada: ${esc(cm.flip)}`.slice(0, 980),
            }),
          }).then((res) => res.json());
          w.toast?.(r?.ok ? 'Card da Cadeia Macro enviado no Telegram!' : 'Falha ao enviar ao Telegram.');
        }
      } catch { w.toast?.('Erro ao gerar card da Cadeia Macro.'); }
      finally { el.disabled = false; el.textContent = txt0; }
      return;
    }
    if (el.dataset.mhGrp) { ST.marcosGrp = el.dataset.mhGrp; repinta(); return; }
    if (el.dataset.mhAj) { ST.marcosAjuste = el.dataset.mhAj === 'nominal' ? 'nominal' : 'descontado'; repinta(); return; }
    if (el.dataset.mhVal) { ST.valSel = el.dataset.mhVal; repinta(); return; }
    if (el.dataset.mhRetry) { carregarMarcosV1552(true); return; }
    if (el.dataset.vcRetry) { carregarValuationCrisesV1579(true); return; }
    if (el.dataset.vcPng || el.dataset.vcTg) {
      const vc = ST.vcDados;
      const lv = calcValuationLiveV1579(vc);
      if (!vc || !lv) { w.toast?.('Estudo Vivo ainda carregando.'); return; }
      const txt0 = el.textContent; el.disabled = true; el.textContent = el.dataset.vcTg ? 'Enviando…' : 'Gerando…';
      try {
        const dataUrl = gerarCardValuationCrisesPng(vc, lv);
        const nomeArq = `estudo-vivo-pl-b3-${new Date().toISOString().slice(0, 10)}.png`;
        if (el.dataset.vcPng) {
          await baixarOuCompartilharPng(dataUrl, nomeArq, 'Estudo Vivo Valuation B3');
        } else {
          const r = await fetch(API + '/v1/telegram/foto', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              id: `vc-card-${Date.now()}`, tipo: 'valuation_crises_b3', somenteFoto: true, forcar: true,
              pngBase64: dataUrl.replace(/^data:image\/png;base64,/, ''),
              filename: nomeArq,
              caption: `📊 <b>Estudo Vivo P/L & Crises B3</b>\nIBOV ${nBr(lv.ibov, 0)} (${nBr(lv.dd, 1)}%) · P/L Cheio ${nBr(lv.plCheio, 2)}x · Ex-Comm ${nBr(lv.plEx, 2)}x · ERP +${nBr(lv.erp, 2)} p.p.`.slice(0, 980),
            }),
          }).then((res) => res.json());
          w.toast?.(r?.ok ? 'Card do Estudo Vivo enviado no Telegram!' : 'Falha ao enviar ao Telegram.');
        }
      } catch { w.toast?.('Erro ao gerar card do Estudo Vivo.'); }
      finally { el.disabled = false; el.textContent = txt0; }
      return;
    }
    if (el.dataset.setRetry) { carregarCvmSetorialV1552(true); return; }
    if (el.dataset.mhPng || el.dataset.mhTg) {
      if (!ST.marcosDados) return;
      const txt0 = el.textContent; el.disabled = true; el.textContent = el.dataset.mhTg ? 'Enviando…' : 'Gerando…';
      try {
        const dataUrl = gerarCardMarcosPng(ST.marcosDados);
        const nomeArq = `marcos-historicos-${ST.marcosAjuste}-${new Date().toISOString().slice(0, 10)}.png`;
        if (el.dataset.mhPng) {
          await baixarOuCompartilharPng(dataUrl, nomeArq, 'Marcos Históricos & Valuation');
        } else {
          const top = marcosListaAtiva(ST.marcosDados).filter((a) => a.destaque).slice(0, 5);
          const modoTg = ST.marcosAjuste === 'nominal' ? 'Não descontado (nominal)' : 'Descontado (proventos)';
          const resumo = top.map((a) => `• <b>${esc(a.n)}</b>: ${esc(a.rotulo)}`).join('\n');
          const r = await fetch(API + '/v1/telegram/foto', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              id: `mh-card-${Date.now()}`, tipo: 'marcos_historicos', somenteFoto: true, forcar: true,
              pngBase64: dataUrl.replace(/^data:image\/png;base64,/, ''),
              filename: nomeArq,
              caption: `🎯 <b>Marcos Históricos & Valuation</b> · ${modoTg}${resumo ? `\n${resumo}` : ''}`.slice(0, 980),
            }),
          }).then((res) => res.json());
          w.toast?.(r?.ok ? 'Card de Marcos enviado no Telegram!' : 'Falha ao enviar ao Telegram.');
        }
      } catch { w.toast?.('Erro ao gerar card de Marcos.'); }
      finally { el.disabled = false; el.textContent = txt0; }
      return;
    }
    if (el.dataset.setPng || el.dataset.setTg) {
      const { anos, empresas } = resolverEmpresasSetoriaisV1554();
      if (!empresas.length) { w.toast?.('Nenhuma empresa encontrada para gerar card.'); return; }
      const txt0 = el.textContent; el.disabled = true; el.textContent = el.dataset.setTg ? 'Enviando…' : 'Gerando…';
      try {
        const dataUrl = gerarCardSetorialPng(empresas, anos, ST.setMetricaBarra, ST.setMetricaLinha);
        const slug = empresas.map((e) => e.tk).join('-').toLowerCase().slice(0, 40);
        const nomeArq = `comparativo-setorial-${slug || 'cvm'}.png`;
        if (el.dataset.setPng) {
          await baixarOuCompartilharPng(dataUrl, nomeArq, 'Comparativo Setorial CVM');
        } else {
          const listaTks = empresas.map((e) => e.tk).join(', ');
          const r = await fetch(API + '/v1/telegram/foto', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              id: `set-card-${Date.now()}`, tipo: 'comparativo_setorial', somenteFoto: true, forcar: true,
              pngBase64: dataUrl.replace(/^data:image\/png;base64,/, ''),
              filename: nomeArq,
              caption: `📊 <b>Comparativo Setorial CVM (${esc(listaTks)})</b>\nBalanços oficiais CVM DFP (2021–2025).`.slice(0, 980),
            }),
          }).then((res) => res.json());
          w.toast?.(r?.ok ? 'Comparativo enviado no Telegram!' : 'Falha ao enviar ao Telegram.');
        }
      } catch { w.toast?.('Erro ao gerar card setorial.'); }
      finally { el.disabled = false; el.textContent = txt0; }
      return;
    }
    if (el.dataset.setPreset) { const p = PRESETS_SETORIAIS[el.dataset.setPreset]; if (p) { ST.setPreset = el.dataset.setPreset; ST.setTickers = p.tks; repinta(); } return; }
    if (el.dataset.setMbar) { ST.setMetricaBarra = el.dataset.setMbar; repinta(); return; }
    if (el.dataset.setMlin) { ST.setMetricaLinha = el.dataset.setMlin; repinta(); return; }
    if (el.dataset.setGo) { const inp = d.getElementById('set1552-inp'); if (inp) { ST.setTickers = inp.value; ST.setPreset = ''; repinta(); } return; }
    if (el.dataset.mtCat) { ST.evCat = el.dataset.mtCat; ST.evSel = ''; repinta(); return; }
    if (el.dataset.mtEv) { ST.evSel = el.dataset.mtEv; repinta(); return; }
    if (el.dataset.mtBack) { ST.evSel = ''; repinta(); return; }
    if (el.dataset.mtCiclo) { ST.cicloTab = el.dataset.mtCiclo; ST.cicloSel = ''; repinta(); return; }
    if (el.dataset.mtFase) { ST.cicloSel = el.dataset.mtFase; repinta(); return; }
    if (el.dataset.mtEvPng || el.dataset.mtEvTg) {
      const evObj = (ST.dados?.maquina?.eventos || []).find((x) => x.id === (el.dataset.mtEvPng || el.dataset.mtEvTg));
      if (!evObj) return;
      const txt0 = el.textContent; el.disabled = true; el.textContent = el.dataset.mtEvTg ? 'Enviando…' : 'Gerando…';
      try {
        const dataUrl = gerarCardEventoPng(evObj);
        if (el.dataset.mtEvPng) {
          await baixarOuCompartilharPng(dataUrl, `maquina-tempo-${evObj.id}.png`, evObj.titulo);
        } else {
          const r = await fetch(API + '/v1/telegram/foto', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              id: `mt-ev-${evObj.id}-${Date.now()}`, tipo: 'maquina_tempo', somenteFoto: true, forcar: true,
              pngBase64: dataUrl.replace(/^data:image\/png;base64,/, ''),
              filename: `maquina-tempo-${evObj.id}.png`,
              caption: `⏳ <b>Máquina do Tempo · ${esc(evObj.titulo)}</b> (${esc(fmtMesAno(evObj.d))})\n${esc(evObj.resumo)}`.slice(0, 980),
            }),
          }).then((res) => res.json());
          w.toast?.(r?.ok ? 'Evento enviado no Telegram!' : 'Falha ao enviar ao Telegram.');
        }
      } catch { w.toast?.('Erro ao gerar card.'); }
      finally { el.disabled = false; el.textContent = txt0; }
      return;
    }
    if (el.dataset.mtAnPng || el.dataset.mtAnTg) {
      if (!ST.dados) return;
      const txt0 = el.textContent; el.disabled = true; el.textContent = el.dataset.mtAnTg ? 'Enviando…' : 'Gerando…';
      try {
        const dataUrl = gerarCardAnalogiaPng(ST.dados);
        if (el.dataset.mtAnPng) {
          await baixarOuCompartilharPng(dataUrl, `hoje-vs-passado-${new Date().toISOString().slice(0, 10)}.png`, 'Máquina do Tempo · Hoje × Passado');
        } else {
          const an0 = ST.dados?.maquina?.hojeVsPassado?.[0];
          const r = await fetch(API + '/v1/telegram/foto', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              id: `mt-an-${Date.now()}`, tipo: 'maquina_tempo', somenteFoto: true, forcar: true,
              pngBase64: dataUrl.replace(/^data:image\/png;base64,/, ''),
              filename: `hoje-vs-passado-${new Date().toISOString().slice(0, 10)}.png`,
              caption: `⏳ <b>Máquina do Tempo · Hoje × Passado</b>${an0?.d ? `\nSemana mais parecida: <b>${esc(an0.d)}</b> (${esc(an0.sim)}%)` : ''}`,
            }),
          }).then((res) => res.json());
          w.toast?.(r?.ok ? 'Comparativo enviado no Telegram!' : 'Falha ao enviar ao Telegram.');
        }
      } catch { w.toast?.('Erro ao gerar card.'); }
      finally { el.disabled = false; el.textContent = txt0; }
      return;
    }
    if (el.dataset.mtAurea) {
      // v1348: o atalho antigo (aureaAbrirComPrompt) não existe; usa o mesmo painel da Áurea do resto do app.
      const D = ST.dados || {};
      const M = D.maquina || {};
      const linhasT = (D.indices || []).map((x) => `- ${x.titulo}: ${nBr(x.valor, 1)} pts, percentil ${nBr(x.percentil, 0)} da série desde ${String(x.serie?.[0]?.d || '').slice(0, 4) || '?'} (${x.status?.rot || ''})`).join('\n');
      const linhasC = ['selic', 'fed'].map((k) => M.ciclos?.[k]).filter(Boolean).map((c) => `- ${c.nome}: ${c.taxaAtual} · ${c.statusAtual} (fonte: ${c.fonte || 'n/d'})`).join('\n');
      const linhasH = (M.hojeVsPassado || []).map((c) => `- Semana ${c.d}: ${c.sim}% parecida (distância média ${nBr(c.distPct, 1)} p.p. de percentil). 1 mês depois: ` +
        Object.values(c.depois || {}).map((x) => `${x.n} ${sinal(x.s4, 1)}`).join(', ')).join('\n');
      const linhasU = (M.ultimaVez || []).map((u) => `- ${u.titulo} (${u.nCasos} casos): ` + u.linhas.map((l) => `${l.ativo} 1 sem ${sinal(l.s1, 2)}, 1 mês ${sinal(l.s4, 1)}`).join('; ')).join('\n');
      const prompt = `Leitura da Máquina do Tempo (dados calculados pelo app; use só estes números).\n\nTermômetros de estresse hoje:\n${linhasT}\n\nJuros:\n${linhasC}\n\n` +
        `Semanas históricas mais parecidas (amostra de 3, não é probabilidade):\n${linhasH || '- indisponível'}\n\nReação média a choques macro:\n${linhasU || '- indisponível'}\n\n` +
        `Explique em português simples: 1) o que o regime atual indica para WIN/WDO e para a gestão de risco; 2) o que as semanas parecidas mostram e o que as diferencia de hoje; ` +
        `3) cenários condicionais com o que confirmaria e o que invalidaria cada um. Deixe claro que a amostra é pequena e não invente números.`;
      if (typeof w.DiarioConselhoIA === 'function') w.DiarioConselhoIA('dalio', 'Máquina do Tempo · Áurea', prompt);
      else {
        try { await navigator.clipboard.writeText(prompt); w.toast?.('A Áurea não carregou: a leitura foi copiada para colar no chat.'); }
        catch { w.toast?.('A Áurea não carregou agora. Tente de novo em instantes.'); }
      }
      return;
    }
    if (el.dataset.extSel) { ST.selId = el.dataset.extSel; repinta(); return; }
    if (el.dataset.extGrp) { ST.grp = el.dataset.extGrp; repinta(); return; }
    if (el.dataset.extRefresh) {
      el.disabled = true;
      el.textContent = 'Atualizando…';
      try {
        await Promise.all([carregar(true), carregarMarcosV1552(true), carregarCvmSetorialV1552(true), carregarValuationCrisesV1579(true)]);
        w.toast?.('Dados atualizados!');
      } catch {
        w.toast?.('Falha ao atualizar alguns dados.');
      } finally {
        el.disabled = false;
        repinta();
      }
      return;
    }
    const idx = (ST.dados?.indices || []).find((x) => x.id === (el.dataset.extPng || el.dataset.extTg || el.dataset.extCopy));
    if (!idx) return;
    if (el.dataset.extCopy) {
      const txt = `${idx.titulo.toUpperCase()}\n\n${(idx.texto || []).join('\n\n')}`;
      try { await navigator.clipboard.writeText(txt); w.toast?.('Análise copiada!'); } catch { w.toast?.('Não foi possível copiar.'); }
      return;
    }
    if (el.dataset.extPng) {
      const txt0 = el.textContent; el.disabled = true; el.textContent = 'Gerando PNG…';
      try {
        const dataUrl = await gerarCardPng(idx);
        await baixarOuCompartilharPng(dataUrl, `extremos-${idx.id}-${new Date().toISOString().slice(0, 10)}.png`, idx.titulo);
      } catch { w.toast?.('Erro ao gerar PNG.'); }
      finally { el.disabled = false; el.textContent = txt0; }
      return;
    }
    if (el.dataset.extTg) {
      const txt0 = el.textContent; el.disabled = true; el.textContent = 'Enviando…';
      try {
        const dataUrl = await gerarCardPng(idx);
        const pngBase64 = dataUrl.replace(/^data:image\/png;base64,/, '');
        const r = await fetch(API + '/v1/telegram/foto', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: `ext-${idx.id}-${Date.now()}`,
            tipo: 'extremo_historico',
            forcar: true,
            pngBase64,
            filename: `extremos-${idx.id}.png`,
            caption: `<b>🔥 ${esc(idx.titulo)}</b> · ${nBr(idx.valor, 1)}${esc(idx.unidade || '')} (${esc(idx.status?.rot || '')})`,
            payload: { titulo: idx.titulo, valor: idx.valor, unidade: idx.unidade, status: idx.status?.rot, percentil: idx.percentil, precoTxt: idx.precoTxt, texto: idx.texto },
          }),
        }).then((res) => res.json());
        el.textContent = r?.ok ? '✓ Enviado!' : 'Erro';
        w.toast?.(r?.ok ? 'Gráfico e análise enviados no Telegram!' : 'Falha ao enviar ao Telegram.');
      } catch { el.textContent = 'Erro'; }
      finally { setTimeout(() => { el.disabled = false; el.textContent = txt0; }, 2600); }
    }
  });

  w.DiarioExtremos = Object.freeze({ view, carregar, repinta });
})(window, document);
