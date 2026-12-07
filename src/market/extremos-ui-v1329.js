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
  const LS_KEY = 'diario-extremos-cache-v1349';
  const CACHE_MS = 15 * 60e3;
  const ST = { dados: null, loading: false, erro: '', selId: 'btc_cap', grp: 'todos', modo: 'termometros', evCat: 'todos', evSel: '', cicloTab: 'selic', cicloSel: '', profit: {} };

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

  async function carregar(forcar = false) {
    if (ST.loading) return;
    if (!forcar) {
      const c = ST.dados || lerCache();
      if (c && (!c._cachedAt || Date.now() - c._cachedAt < CACHE_MS)) {
        ST.dados = c;
        return;
      }
    }
    ST.loading = true; ST.erro = '';
    repinta();
    try {
      const r = await fetch(API + '/v1/extremos', { credentials: 'omit', signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      if (!Array.isArray(j?.indices) || !j.indices.length) throw new Error('Série histórica vazia');
      ST.dados = { ...j, _cachedAt: Date.now() };
      salvarCache(ST.dados);
    } catch (e) {
      ST.dados = ST.dados || lerCache();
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

  function renderLinhaTempo(D) {
    const evs = D?.maquina?.eventos || [];
    if (!evs.length) return '<div class="v4-card" style="padding:18px"><p class="mut">Toque em <b>Atualizar</b> para carregar a Linha do Tempo (2008–hoje).</p></div>';
    if (ST.evSel) {
      const ev = evs.find((x) => x.id === ST.evSel);
      if (ev) {
        const cm = CAT_META[ev.cat] || { n: 'EVENTO', cor: '#94A3B8' };
        const nota = lerNotaEv(ev.id);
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
        </div>
      </button>`;
    }).join('');
    return `<section class="v4-card mt1341-tl-wrap">
      <div class="ext1329-fbar" role="group" aria-label="Filtrar eventos">${chips}</div>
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

    const ultHtml = (M.ultimaVez || []).map((u) => { pedirProfit(u); return `
      <div class="mt1341-ult-card">
        <div class="sm mut" style="letter-spacing:.05em;text-transform:uppercase">DA ÚLTIMA VEZ QUE… (${u.nCasos} casos)</div>
        <b style="display:block;margin:3px 0 2px">${esc(u.titulo)}</b>
        <div class="sm mut" style="margin-bottom:8px;white-space:normal">${esc(u.sub)}</div>
        <div class="v4-tablewrap" style="overflow-x:auto">
          <table class="v4-table ext1329-tbl">
            <thead><tr><th>Ativo</th><th class="num">1 sem</th><th class="num">1 mês</th></tr></thead>
            <tbody>${u.linhas.map((l) => `<tr><td>${esc(String(l.ativo || '').replace(' (proxy WIN)', ' (WIN)').replace(' (proxy WDO)', ' (WDO)'))}</td><td class="num ${corV(l.s1)}">${sinal(l.s1, 2)}</td><td class="num ${corV(l.s4)}">${sinal(l.s4, 1)}</td></tr>`).join('')}</tbody>
          </table>
        </div>
        ${profitHtml(u)}
      </div>`; }).join('');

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
          <button type="button" class="btn" data-mt-aurea="1">${ICO.aurea}Pedir leitura à Áurea</button>
        </div>
      </section>
      <section class="v4-card">
        <div class="mt1341-ult-grid">${ultHtml || '<p class="mut sm">Sem dados de choques macro.</p>'}</div>
      </section>`;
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
    if (!sel) return '<div class="v4-card" style="padding:18px"><p class="mut">Nenhum indicador disponível.</p></div>';

    const modoTabs = `
      <div class="mt1341-subtabs" role="tablist" aria-label="Visões da Máquina do Tempo">
        <button type="button" class="btn s ${ST.modo === 'termometros' ? 'on' : ''}" data-mt-modo="termometros">Termômetros</button>
        <button type="button" class="btn s ${ST.modo === 'timeline' ? 'on' : ''}" data-mt-modo="timeline">Linha do Tempo</button>
        <button type="button" class="btn s ${ST.modo === 'cenarios' ? 'on' : ''}" data-mt-modo="cenarios">Juros &amp; Cenários</button>
      </div>`;

    const cabecalho = `
      <div class="ext1329-head">
        <div>
          <small class="ext1329-kick">MÁQUINA DO TEMPO · 2007–HOJE</small>
          <h2 style="margin:2px 0 4px">O mercado já esteve assim?</h2>
          <p class="sm mut" style="margin:0">Termômetros de estresse, ${(D.maquina?.eventos || []).length || 'os'} eventos históricos (crises, guerras, juros, notícias e eleições), ciclos de Selic/Fed e comparador Hoje × Passado.</p>
        </div>
        <button type="button" class="btn s" data-ext-refresh="1">${ST.loading ? 'Atualizando…' : ICO.atualizar + 'Atualizar'}</button>
      </div>
      ${modoTabs}`;

    if (ST.modo === 'timeline') return cabecalho + renderLinhaTempo(D);
    if (ST.modo === 'cenarios') return cabecalho + renderJurosCenarios(D);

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

  d.addEventListener('click', async (ev) => {
    const el = ev.target?.closest?.('[data-ext-sel],[data-ext-grp],[data-ext-refresh],[data-ext-png],[data-ext-tg],[data-ext-copy],[data-mt-modo],[data-mt-cat],[data-mt-ev],[data-mt-back],[data-mt-ciclo],[data-mt-fase],[data-mt-aurea]');
    if (!el) return;
    ev.preventDefault();
    if (el.dataset.mtModo) { ST.modo = el.dataset.mtModo; ST.evSel = ''; repinta(); return; }
    if (el.dataset.mtCat) { ST.evCat = el.dataset.mtCat; ST.evSel = ''; repinta(); return; }
    if (el.dataset.mtEv) { ST.evSel = el.dataset.mtEv; repinta(); return; }
    if (el.dataset.mtBack) { ST.evSel = ''; repinta(); return; }
    if (el.dataset.mtCiclo) { ST.cicloTab = el.dataset.mtCiclo; ST.cicloSel = ''; repinta(); return; }
    if (el.dataset.mtFase) { ST.cicloSel = el.dataset.mtFase; repinta(); return; }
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
    if (el.dataset.extRefresh) { carregar(true); return; }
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
        const filename = `extremos-${idx.id}-${new Date().toISOString().slice(0, 10)}.png`;
        const blob = await (await fetch(dataUrl)).blob();
        const file = typeof File === 'function' ? new File([blob], filename, { type: 'image/png' }) : null;
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({ files: [file], title: idx.titulo || 'Máquina do Tempo' });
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
          ov.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(4,7,13,.94);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px;gap:12px';
          ov.innerHTML = `<div style="color:#E2E8F0;font:600 13px system-ui,sans-serif;text-align:center">Segure a imagem abaixo e toque em <b>Salvar em Fotos</b></div>
            <img src="${dataUrl}" alt="${esc(idx.titulo)}" style="max-width:100%;max-height:72vh;border-radius:12px;border:1px solid rgba(34,211,238,.35)"/>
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
