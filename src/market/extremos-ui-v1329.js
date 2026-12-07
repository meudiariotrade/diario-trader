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
  const LS_KEY = 'diario-extremos-cache-v1340';
  const CACHE_MS = 15 * 60e3;
  const ST = { dados: null, loading: false, erro: '', selId: 'btc_cap', grp: 'todos' };

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nBr = (v, c = 1) => (Number.isFinite(Number(v)) ? Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }) : '—');
  const sinal = (v, c = 2) => (Number.isFinite(Number(v)) ? (Number(v) > 0 ? '+' : Number(v) < 0 ? '−' : '') + nBr(Math.abs(Number(v)), c) + '%' : '—');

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
  function graficoSvg(idx) {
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

    const legenda = `
      <line x1="${padL}" y1="22" x2="${padL + 16}" y2="22" stroke="${cor}" stroke-width="2.2"/>
      <text x="${padL + 22}" y="25.5" fill="#94A3B8" font-size="10.5" font-family="system-ui,sans-serif">Índice de Estresse</text>
      <circle cx="${padL + 132}" cy="22" r="3.5" fill="none" stroke="#CBD5E1" stroke-width="1.5"/>
      <text x="${padL + 141}" y="25.5" fill="#94A3B8" font-size="10.5" font-family="system-ui,sans-serif">Crises históricas</text>
      <circle cx="${padL + 244}" cy="22" r="4" fill="${corSt}" stroke="#FFF" stroke-width="1.2"/>
      <text x="${padL + 253}" y="25.5" fill="#94A3B8" font-size="10.5" font-family="system-ui,sans-serif">Leitura atual</text>`;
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
      <rect x="0" y="0" width="${W}" height="${H}" rx="14" fill="#04070D"/>
      ${legenda}${grid}${eixoX}
      <path d="${areaD}" fill="url(#extGrad-${esc(idx.id)})"/>
      <path d="${lineD}" fill="none" stroke="${cor}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>
      ${callouts}${curCallout}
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

  function conteudoHtml() {
    if (ST.loading && !ST.dados) {
      return '<div class="v4-card" style="padding:20px;text-align:center"><p class="mut">Calculando séries históricas (2007–hoje) de Cripto, Wall Street, Brasil e Moedas…</p></div>';
    }
    if (ST.erro && !ST.dados) {
      return `<div class="v4-card" style="padding:18px"><p>${esc(ST.erro)}</p><button type="button" class="btn s" data-ext-refresh="1">Tentar novamente</button></div>`;
    }
    const D = ST.dados || { indices: [], anomalias: [] };
    const indices = D.indices || [];
    const sel = indices.find((x) => x.id === ST.selId) || indices[0];
    if (!sel) return '<div class="v4-card" style="padding:18px"><p class="mut">Nenhum indicador disponível.</p></div>';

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
      <div class="ext1329-head">
        <div>
          <small class="ext1329-kick">RADAR DE EXTREMOS HISTÓRICOS · 2007–HOJE</small>
          <h2 style="margin:2px 0 4px">Crises, Capitulação &amp; Anomalias Multi-Ativos</h2>
          <p class="sm mut" style="margin:0">Compara hoje com Subprime 2008, Europa 2011, Recessão 2016, Inverno 2018, Covid Mar/2020, FTX/Fed 2022 e Carry Iene 2024.</p>
        </div>
        <button type="button" class="btn s" data-ext-refresh="1">${ST.loading ? 'Atualizando…' : '↻ Atualizar'}</button>
      </div>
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
        <div class="ext1329-chartbox">${graficoSvg(sel)}</div>
        <div class="ext1329-editorial">
          ${(sel.texto || []).map((p, i) => `<p class="${i === 2 ? 'sm mut' : ''}">${esc(p)}</p>`).join('')}
        </div>
        <div class="ext1329-acts">
          <button type="button" class="btn s" data-ext-png="${esc(sel.id)}">⬇ Baixar Card PNG</button>
          <button type="button" class="btn s" data-ext-tg="${esc(sel.id)}">✈ Enviar no Telegram</button>
          <button type="button" class="btn s" data-ext-copy="${esc(sel.id)}">📋 Copiar texto</button>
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

  d.addEventListener('click', async (ev) => {
    const el = ev.target?.closest?.('[data-ext-sel],[data-ext-grp],[data-ext-refresh],[data-ext-png],[data-ext-tg],[data-ext-copy]');
    if (!el) return;
    ev.preventDefault();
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
            await navigator.share({ files: [file], title: idx.titulo || 'Radar de Extremos' });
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
