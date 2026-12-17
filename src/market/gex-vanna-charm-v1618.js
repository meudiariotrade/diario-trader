/* v1618 — Painel GEX · Vanna & Charm (Terminal Pro)
 * Visualização interativa no estilo QuantDesk:
 * - Perfil de GEX (barras), Vanna (lóbulo roxo) e Charm (lóbulo verde-água) por strike
 * - Níveis automáticos: Call Wall (+Γ1), Put Wall (-Γ1), Gamma Flip, Regime (LONG Γ / SHORT Γ)
 * - Fluxo do Relógio (Charm / Clock Flow) em US$/h e contratos equivalentes de ES/h
 * - Guia Didático completo da tabela Vanna & Charm + Regra da Virada + Modo Estudo interativo
 */
(function (w) {
  'use strict';

  const WORKER_DEFAULT = 'https://diario-trader.lucianosilva43567.workers.dev';
  const ATIVOS = [
    { id: 'SPX', nome: 'SPX · S&P 500' },
    { id: 'SPY', nome: 'SPY · ETF S&P' },
    { id: 'QQQ', nome: 'QQQ · Nasdaq' },
    { id: 'EWZ', nome: 'EWZ · Brasil NY' },
  ];
  const DTES = [
    { id: '0dte', label: '0DTE' },
    { id: '0-1', label: '0–1 DTE' },
    { id: '1-5', label: '1–5 DTE' },
    { id: 'all', label: 'Todos (≤45d)' },
  ];

  const GUIA_TABELA = [
    {
      strikeVsSpot: 'Acima do Spot',
      vanna: '+ direita',
      charm: '− esquerda',
      dealers: 'LONG opções (clientes venderam)',
      gex: '+ (Long Γ)',
      clock: '▲ COMPRA: puxa o spot pra cima até K',
      clockCls: 'up',
      acao: 'Ímã / Pin de cima: Long Gamma desacelera a aproximação e trava o preço ao encostar no strike (ex.: Call Wall).',
    },
    {
      strikeVsSpot: 'Acima do Spot',
      vanna: '− esquerda',
      charm: '+ direita',
      dealers: 'SHORT opções (clientes compraram)',
      gex: '− (Short Γ)',
      clock: '▼ VENDA: vende nos repiques abaixo de K',
      clockCls: 'dn',
      acao: 'Teto / Tampa (Lid) enquanto o preço fica abaixo; se romper com força, Short Gamma pode disparar squeeze e inverter para COMPRA.',
    },
    {
      strikeVsSpot: 'Abaixo do Spot',
      vanna: '− esquerda',
      charm: '+ direita',
      dealers: 'LONG opções (clientes venderam)',
      gex: '+ (Long Γ)',
      clock: '▼ VENDA: puxa o spot pra baixo até K',
      clockCls: 'dn',
      acao: 'Ímã / Pin de baixo: atrai o preço de volta para o strike e amortece a queda.',
    },
    {
      strikeVsSpot: 'Abaixo do Spot',
      vanna: '+ direita',
      charm: '− esquerda',
      dealers: 'SHORT opções (clientes compraram)',
      gex: '− (Short Γ)',
      clock: '▲ COMPRA: sustenta quedas acima de K',
      clockCls: 'up',
      acao: 'Piso / Suporte (Floor) enquanto segura; se perder o nível, vira teto (Regra da Virada) e Short Gamma acelera a queda.',
    },
  ];

  /** Exemplo didático fiel ao caso SPX 7.170 / Call Wall 7.200 / Piso Short Γ 7.160 para estudo offline ou pré-deploy do Worker. */
  function exemploEstudo() {
    const spot = 7170.04;
    const raw = [
      { k: 7140, gex: -2.1e9, vanna: 14e6, charm: -0.65e9, oiC: 1200, oiP: 4900 },
      { k: 7150, gex: -3.4e9, vanna: 26e6, charm: -1.15e9, oiC: 1850, oiP: 7400 },
      { k: 7155, gex: -1.9e9, vanna: 18e6, charm: -0.82e9, oiC: 1400, oiP: 4100 },
      { k: 7160, gex: -10.21e9, vanna: 58e6, charm: -2.45e9, oiC: 14800, oiP: 6200 },
      { k: 7165, gex: 1.85e9, vanna: -12e6, charm: 0.42e9, oiC: 5100, oiP: 2800 },
      { k: 7170, gex: 4.18e9, vanna: 4e6, charm: -0.15e9, oiC: 9400, oiP: 4200 },
      { k: 7175, gex: 2.3e9, vanna: 22e6, charm: -0.68e9, oiC: 6100, oiP: 2900 },
      { k: 7180, gex: 1.6e9, vanna: 34e6, charm: -0.95e9, oiC: 5300, oiP: 2100 },
      { k: 7185, gex: -4.23e9, vanna: -28e6, charm: 0.85e9, oiC: 8900, oiP: 1900 },
      { k: 7190, gex: 2.4e9, vanna: 48e6, charm: -1.35e9, oiC: 7200, oiP: 1500 },
      { k: 7195, gex: 2.85e9, vanna: 62e6, charm: -1.65e9, oiC: 8400, oiP: 1200 },
      { k: 7200, gex: 5.19e9, vanna: 84e6, charm: -2.35e9, oiC: 18200, oiP: 1100 },
      { k: 7205, gex: 1.95e9, vanna: 38e6, charm: -0.92e9, oiC: 6300, oiP: 800 },
      { k: 7210, gex: 1.2e9, vanna: 21e6, charm: -0.45e9, oiC: 4200, oiP: 600 },
    ];
    const strikes = raw.map((r) => ({
      ...r,
      distPts: +(r.k - spot).toFixed(2),
      distPct: +(((r.k - spot) / spot) * 100).toFixed(2),
      ...classificarStrike(r.k, spot, r.gex, r.vanna, r.charm),
    }));
    const pos = strikes.filter((s) => s.gex > 0).sort((a, b) => b.gex - a.gex);
    const neg = strikes.filter((s) => s.gex < 0).sort((a, b) => a.gex - b.gex);
    return {
      ok: true,
      modo_estudo: true,
      ativo: 'SPX',
      nome: 'S&P 500 (SPX) · Exemplo Didático',
      spot,
      chg: 0.42,
      regime: 'LONG Γ',
      base_calculo: 'estudo_didatico',
      fonte: 'Modo Estudo (Exemplo SPX 7.170 / 7.200 / 7.160)',
      gerado: new Date().toISOString(),
      vencimentos: ['0DTE (Estudo)'],
      net_gex: 4.98e9,
      net_vanna: 112.1e6,
      net_charm: -4.21e9,
      clock: { direcao: 'BUY', usd_hora: 647e6, es_hora: 1805 },
      niveis: {
        call_wall: pos[0],
        put_wall: neg[0],
        gamma_flip: 7165,
        pos1: pos[0],
        pos2: pos[1],
        neg1: neg[0],
        neg2: neg[1],
      },
      leitura_automatica:
        'Exemplo didático: Call Wall (+Γ1) em 7.200 (+$5,19B) com Charm à esquerda puxa o mercado devagar até colar nos 7.200 sem deixar romper. Abaixo, o 7.160 (-$10,21B, Short Γ) funciona como piso enquanto segura — mas se perder os 7.160, vira teto (Regra da Virada) e acelera a queda.',
      strikes,
    };
  }

  function classificarStrike(k, spot, gex, vanna, charm) {
    const distPct = spot > 0 ? (k - spot) / spot : 0;
    const atSpot = Math.abs(distPct) < 0.0012;
    const lado = atSpot ? 'AT_SPOT' : k > spot ? 'ABOVE' : 'BELOW';
    const dealer = gex >= 0 ? 'LONG' : 'SHORT';
    const fluxoRelogio = charm < 0 ? 'BUY' : charm > 0 ? 'SELL' : 'NEUTRAL';
    if (atSpot) {
      return { lado, dealer, fluxoRelogio, papel: 'No Spot (Meio da Virada)', resumo: 'Vanna e Charm zeram no cruzamento; leia o feixe de GEX.', cor: 'amb' };
    }
    if (lado === 'ABOVE' && dealer === 'LONG') {
      return { lado, dealer, fluxoRelogio: 'BUY', papel: 'Ímã / Pin de cima', resumo: 'Dealers LONG Γ: absorvem movimentos e puxam devagar até colar no strike.', cor: 'grn' };
    }
    if (lado === 'ABOVE' && dealer === 'SHORT') {
      return { lado, dealer, fluxoRelogio: 'SELL', papel: 'Teto / Tampa (Lid)', resumo: 'Dealers SHORT Γ: Charm vende nos repiques; se romper, risco de squeeze.', cor: 'red' };
    }
    if (lado === 'BELOW' && dealer === 'LONG') {
      return { lado, dealer, fluxoRelogio: 'SELL', papel: 'Ímã / Pin de baixo', resumo: 'Dealers LONG Γ: puxam o preço para baixo até o strike e amortecem quedas.', cor: 'grn' };
    }
    return { lado, dealer, fluxoRelogio: 'BUY', papel: 'Piso / Suporte (Floor)', resumo: 'Dealers SHORT Γ: sustenta quedas; se perder o nível, vira teto e acelera a queda.', cor: 'red' };
  }

  const E = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const fmtMoney = (v) => {
    if (v == null || !Number.isFinite(+v)) return '—';
    const n = +v, abs = Math.abs(n), sig = n >= 0 ? '+' : '-';
    if (abs >= 1e9) return `${sig}$${(abs / 1e9).toFixed(2).replace('.', ',')}B`;
    if (abs >= 1e6) return `${sig}$${(abs / 1e6).toFixed(1).replace('.', ',')}M`;
    if (abs >= 1e3) return `${sig}$${(abs / 1e3).toFixed(0)}k`;
    return `${sig}$${Math.round(abs)}`;
  };
  const fmtPx = (v) => (v != null && Number.isFinite(+v) ? (+v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—');
  const fmtK = (v) => (v != null && Number.isFinite(+v) ? (+v).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) : '—');

  function getWorkerBase() {
    try {
      const cfg = w.DIARIO_CONFIG || w.CONFIG || {};
      if (cfg.cloudflareUrl) return String(cfg.cloudflareUrl).replace(/\/+$/, '');
      if (cfg.workerUrl) return String(cfg.workerUrl).replace(/\/+$/, '');
      if (w.DiarioCloudflare?.base) return String(w.DiarioCloudflare.base).replace(/\/+$/, '');
    } catch {}
    return WORKER_DEFAULT;
  }

  function injectCss() {
    if (document.getElementById('gex-v1618-css')) return;
    const st = document.createElement('style');
    st.id = 'gex-v1618-css';
    st.textContent = `
      .gex18-wrap{display:flex;flex-direction:column;gap:10px;height:100%;min-height:540px;color:#e2e8f0;font-family:Inter,system-ui,-apple-system,sans-serif}
      .gex18-bar{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:8px 10px;background:#0d1320;border:1px solid #1e293b;border-radius:8px}
      .gex18-grp{display:inline-flex;gap:4px;align-items:center}
      .gex18-sep{width:1px;height:18px;background:#1e293b;margin:0 4px}
      .gex18-btn{background:#111827;color:#cbd5e1;border:1px solid #263248;border-radius:6px;padding:5px 10px;font-size:11px;font-weight:700;cursor:pointer;transition:.15s}
      .gex18-btn:hover{border-color:#60a5fa;color:#fff}
      .gex18-btn.on{background:#1d4ed8;border-color:#3b82f6;color:#fff}
      .gex18-btn.purp.on{background:#6d28d9;border-color:#8b5cf6;color:#fff}
      .gex18-btn.amb{border-color:#d97706;color:#fbbf24}
      .gex18-btn.amb.on{background:#b45309;color:#fff}
      .gex18-meta{margin-left:auto;font-size:11px;color:#94a3b8;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
      .gex18-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px}
      .gex18-kpi{background:#0b111e;border:1px solid #1e293b;border-radius:8px;padding:8px 10px}
      .gex18-kpi-l{font-size:10px;text-transform:uppercase;letter-spacing:.04em;color:#94a3b8;font-weight:700}
      .gex18-kpi-v{font-size:16px;font-weight:800;margin-top:2px;font-variant-numeric:tabular-nums}
      .gex18-kpi-s{font-size:10px;color:#64748b;margin-top:2px}
      .gex18-grn{color:#34d399}.gex18-red{color:#f87171}.gex18-amb{color:#fbbf24}.gex18-purp{color:#c084fc}.gex18-teal{color:#2dd4bf}
      .gex18-main{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(270px,1fr);gap:10px;align-items:stretch}
      @media (max-width:960px){.gex18-main{grid-template-columns:1fr}}
      .gex18-card{background:#0b111e;border:1px solid #1e293b;border-radius:8px;padding:10px;display:flex;flex-direction:column;gap:8px}
      .gex18-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:1px solid #1e293b;padding-bottom:6px;font-size:11px;font-weight:800;letter-spacing:.04em;color:#cbd5e1;text-transform:uppercase}
      .gex18-leg{display:flex;gap:10px;flex-wrap:wrap;font-size:10px;font-weight:600;text-transform:none;letter-spacing:0;color:#94a3b8}
      .gex18-dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:4px;vertical-align:middle}
      .gex18-svgwrap{position:relative;width:100%;overflow-x:auto}
      .gex18-tip{background:#0f172a;border:1px solid #334155;border-radius:6px;padding:7px 9px;font-size:11px;color:#e2e8f0;min-height:42px;display:flex;flex-wrap:wrap;gap:10px;align-items:center}
      .gex18-read{background:linear-gradient(135deg,#0f172a,#111827);border:1px solid #2d3b54;border-left:3px solid #38bdf8;border-radius:8px;padding:10px;font-size:12px;line-height:1.45;color:#e2e8f0}
      .gex18-lvl{background:#0f172a;border:1px solid #1e293b;border-radius:7px;padding:8px 10px;display:flex;flex-direction:column;gap:3px}
      .gex18-lvl.grn{border-left:3px solid #10b981}.gex18-lvl.red{border-left:3px solid #ef4444}
      .gex18-lvl-top{display:flex;align-items:center;justify-content:space-between;font-size:12px;font-weight:800}
      .gex18-lvl-sub{font-size:11px;color:#94a3b8;line-height:1.35}
      .gex18-banner{background:#1c1917;border:1px solid #d97706;border-radius:7px;padding:8px 10px;font-size:11px;color:#fde68a;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
      .gex18-guide{background:#0b111e;border:1px solid #334155;border-radius:8px;padding:12px;display:flex;flex-direction:column;gap:10px}
      .gex18-tbl{width:100%;border-collapse:collapse;font-size:11px}
      .gex18-tbl th{text-align:left;padding:6px 8px;background:#111827;color:#94a3b8;border-bottom:1px solid #1e293b;font-size:10px;text-transform:uppercase}
      .gex18-tbl td{padding:7px 8px;border-bottom:1px solid #162032;vertical-align:top;line-height:1.35}
      .gex18-hooks{display:grid;grid-template-columns:1fr 1fr;gap:10px}
      @media (max-width:760px){.gex18-hooks{grid-template-columns:1fr}}
      .gex18-box{background:#0f172a;border:1px solid #1e293b;border-radius:7px;padding:9px 11px;font-size:11.5px;line-height:1.45;color:#cbd5e1}
      .gex18-box b{color:#f8fafc}
    `;
    document.head.appendChild(st);
  }

  function renderChartSvg(data) {
    const strikes = Array.isArray(data?.strikes) ? data.strikes : [];
    if (!strikes.length) {
      return '<div style="padding:36px;text-align:center;color:#94a3b8;font-size:12px">Sem contratos com Open Interest ou volume nessa janela de vencimento. Tente selecionar <b>Todos (≤45d)</b> ou abrir o <b>Modo Estudo</b>.</div>';
    }
    // Mostra até 26 strikes centralizados no spot
    const spot = data.spot;
    const sorted = [...strikes].sort((a, b) => Math.abs(a.k - spot) - Math.abs(b.k - spot)).slice(0, 26).sort((a, b) => b.k - a.k);
    const W = 640;
    const rowH = 22;
    const padT = 18;
    const padB = 22;
    const H = Math.max(320, padT + padB + sorted.length * rowH);
    const xLbl = 58;
    const xRight = W - 18;
    const plotW = xRight - xLbl;
    const midX = xLbl + plotW / 2;
    const halfW = plotW / 2 - 10;

    const maxGex = Math.max(1, ...sorted.map((s) => Math.abs(s.gex || 0)));
    const maxVan = Math.max(1, ...sorted.map((s) => Math.abs(s.vanna || 0)));
    const maxCha = Math.max(1, ...sorted.map((s) => Math.abs(s.charm || 0)));

    const yOf = (i) => padT + i * rowH + rowH / 2;

    // Polígonos suaves para Vanna (roxo) e Charm (verde-água)
    const vanPts = sorted.map((s, i) => `${(midX + ((s.vanna || 0) / maxVan) * halfW * 0.92).toFixed(1)},${yOf(i).toFixed(1)}`);
    const chaPts = sorted.map((s, i) => `${(midX + ((s.charm || 0) / maxCha) * halfW * 0.92).toFixed(1)},${yOf(i).toFixed(1)}`);
    const yFirst = yOf(0).toFixed(1);
    const yLast = yOf(sorted.length - 1).toFixed(1);

    const vanPoly = `${midX.toFixed(1)},${yFirst} ${vanPts.join(' ')} ${midX.toFixed(1)},${yLast}`;
    const chaPoly = `${midX.toFixed(1)},${yFirst} ${chaPts.join(' ')} ${midX.toFixed(1)},${yLast}`;

    // Linha do Spot interpolada entre strikes
    let spotY = yOf(Math.floor(sorted.length / 2));
    for (let i = 0; i < sorted.length - 1; i++) {
      if (sorted[i].k >= spot && sorted[i + 1].k <= spot) {
        const frac = (sorted[i].k - spot) / Math.max(1e-6, sorted[i].k - sorted[i + 1].k);
        spotY = yOf(i) + frac * rowH;
        break;
      }
    }

    const cwK = data.niveis?.call_wall?.k;
    const pwK = data.niveis?.put_wall?.k;
    const flipK = data.niveis?.gamma_flip;

    const rowsSvg = sorted.map((s, i) => {
      const y = yOf(i);
      const bw = Math.max(2, (Math.abs(s.gex || 0) / maxGex) * halfW * 0.88);
      const isPos = (s.gex || 0) >= 0;
      const bx = isPos ? midX : midX - bw;
      const fill = isPos ? '#10b981' : '#ef4444';
      const isCW = cwK != null && s.k === cwK;
      const isPW = pwK != null && s.k === pwK;
      const isFl = flipK != null && s.k === flipK;
      const tag = isCW ? ' +Γ1' : isPW ? ' -Γ1' : isFl ? ' FLIP' : '';
      const tagCol = isCW ? '#34d399' : isPW ? '#f87171' : '#fbbf24';
      return `<g class="gex18-row" data-k="${s.k}" style="cursor:pointer">
        <rect x="0" y="${(y - rowH / 2).toFixed(1)}" width="${W}" height="${rowH}" fill="transparent"></rect>
        <line x1="${xLbl}" y1="${y.toFixed(1)}" x2="${xRight}" y2="${y.toFixed(1)}" stroke="#162032" stroke-width="1"></line>
        <text x="${xLbl - 6}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="${tag ? tagCol : '#94a3b8'}" font-size="10.5" font-weight="${tag ? '800' : '600'}">${fmtK(s.k)}</text>
        <rect x="${bx.toFixed(1)}" y="${(y - 6).toFixed(1)}" width="${bw.toFixed(1)}" height="12" rx="2" fill="${fill}" fill-opacity="0.82"></rect>
        ${tag ? `<text x="${(isPos ? bx + bw + 5 : bx - 5).toFixed(1)}" y="${(y + 3.5).toFixed(1)}" text-anchor="${isPos ? 'start' : 'end'}" fill="${tagCol}" font-size="9.5" font-weight="800">${tag.trim()} ${fmtMoney(s.gex)}</text>` : ''}
      </g>`;
    }).join('');

    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;background:#070c16;border-radius:6px;border:1px solid #162032">
      <line x1="${midX.toFixed(1)}" y1="${padT - 8}" x2="${midX.toFixed(1)}" y2="${H - padB + 4}" stroke="#334155" stroke-width="1" stroke-dasharray="3,3"></line>
      <text x="${(midX - 10).toFixed(1)}" y="12" text-anchor="end" fill="#f87171" font-size="9.5" font-weight="700">◀ SHORT Γ / CHARM COMPRA (−)</text>
      <text x="${(midX + 10).toFixed(1)}" y="12" text-anchor="start" fill="#34d399" font-size="9.5" font-weight="700">LONG Γ / CHARM VENDA (+) ▶</text>
      <polygon points="${vanPoly}" fill="#a855f7" fill-opacity="0.18" stroke="#c084fc" stroke-width="1.5"></polygon>
      <polygon points="${chaPoly}" fill="#14b8a6" fill-opacity="0.16" stroke="#2dd4bf" stroke-width="1.5"></polygon>
      ${rowsSvg}
      <line x1="${xLbl}" y1="${spotY.toFixed(1)}" x2="${xRight}" y2="${spotY.toFixed(1)}" stroke="#fbbf24" stroke-width="1.6" stroke-dasharray="5,3"></line>
      <rect x="${xLbl + 4}" y="${(spotY - 9).toFixed(1)}" width="112" height="16" rx="3" fill="#b45309"></rect>
      <text x="${xLbl + 10}" y="${(spotY + 2.5).toFixed(1)}" fill="#fff" font-size="10" font-weight="800">SPOT ${fmtPx(spot)}</text>
    </svg>`;
  }

  function renderGuiaHtml() {
    return `<div class="gex18-guide">
      <div class="gex18-hd">
        <span>📖 Guia Didático · LR Vanna &amp; Charm (Decodificando cada Strike)</span>
        <span style="font-size:10px;color:#94a3b8;text-transform:none">Baseado na tabela intraday de fluxo de dealers</span>
      </div>
      <div style="overflow-x:auto">
        <table class="gex18-tbl">
          <thead>
            <tr>
              <th>Strike vs Spot</th>
              <th>Vanna</th>
              <th>Charm</th>
              <th>Posição Dealers</th>
              <th>GEX</th>
              <th>Fluxo do Relógio (Charm)</th>
              <th>Como o preço tende a agir</th>
            </tr>
          </thead>
          <tbody>
            ${GUIA_TABELA.map((r) => `<tr>
              <td><b>${E(r.strikeVsSpot)}</b></td>
              <td class="gex18-purp"><b>${E(r.vanna)}</b></td>
              <td class="gex18-teal"><b>${E(r.charm)}</b></td>
              <td>${E(r.dealers)}</td>
              <td class="${r.gex.startsWith('+') ? 'gex18-grn' : 'gex18-red'}"><b>${E(r.gex)}</b></td>
              <td class="${r.clockCls === 'up' ? 'gex18-grn' : 'gex18-red'}"><b>${E(r.clock)}</b></td>
              <td>${E(r.acao)}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
      <div class="gex18-hooks">
        <div class="gex18-box">
          <b>Dois macetes de memória:</b><br>
          • <span class="gex18-purp"><b>VANNA</b></span> do <b>mesmo lado do strike</b> (direita/+ acima do spot; esquerda/− abaixo) → dealers <b>LONG</b> (ímã). Lado oposto → dealers <b>SHORT</b>.<br>
          • <span class="gex18-teal"><b>CHARM</b></span> à <b>esquerda (−)</b> → dealers <b>COMPRAM</b> conforme o relógio corre. À <b>direita (+)</b> → dealers <b>VENDEM</b>.<br>
          • Strikes onde dealers estão <b>SHORT</b> também têm <b>GEX negativo</b> (o hedge persegue o movimento).
        </div>
        <div class="gex18-box">
          <b>A Regra da Virada (Flip Rule) &amp; Como usar no pregão:</b><br>
          • Quando o preço cruza um strike, <b>os dois lóbulos invertem de lado</b> sem ninguém operar (a opção mudou de OTM para ITM).<br>
          • Um <b>Piso</b> de dealer-short vira <b>Teto</b> assim que o preço cai abaixo dele (e acelera a queda).<br>
          • Strike <b>em cima do Spot</b> zera Vanna/Charm no meio da virada — olhe o feixe de <b>GEX</b>.<br>
          • <i>Transparência:</i> no modo gratuito (OPRA 15 min) usamos Open Interest + Black-Scholes (sem tape pago tick-a-tick).
        </div>
      </div>
    </div>`;
  }

  function renderNivelCard(tag, item, cls) {
    if (!item) return '';
    const dist = item.distPts != null ? `${item.distPts >= 0 ? '+' : ''}${fmtK(item.distPts)} pts` : '';
    return `<div class="gex18-lvl ${cls}">
      <div class="gex18-lvl-top">
        <span><span class="${cls === 'grn' ? 'gex18-grn' : 'gex18-red'}">${E(tag)}</span> · Strike ${fmtK(item.k)} <span style="color:#94a3b8;font-weight:600;font-size:11px">(${E(dist)})</span></span>
        <span class="${cls === 'grn' ? 'gex18-grn' : 'gex18-red'}">${fmtMoney(item.gex)}</span>
      </div>
      <div class="gex18-lvl-sub"><b>${E(item.papel)}</b> · ${E(item.resumo)}</div>
    </div>`;
  }

  function mount(container, opts = {}) {
    if (!container) return;
    injectCss();

    const st = {
      ativo: (opts.ativo || 'SPX').toUpperCase(),
      dte: opts.dte || '0-1',
      showGuide: true,
      modoEstudo: false,
      loading: false,
      erro: null,
      data: null,
    };

    function draw() {
      const d = st.data;
      const clockDir = d?.clock?.direcao || 'NEUTRAL';
      const clockTxt = clockDir === 'BUY' ? '▲ COMPRA' : clockDir === 'SELL' ? '▼ VENDA' : 'NEUTRO';
      const clockCls = clockDir === 'BUY' ? 'gex18-grn' : clockDir === 'SELL' ? 'gex18-red' : 'gex18-amb';
      const esSub = d?.clock?.es_hora ? `~${d.clock.es_hora.toLocaleString('pt-BR')} ES/h` : d?.clock?.usd_hora ? `${fmtMoney(d.clock.usd_hora)}/h` : 'Fluxo por hora';

      container.innerHTML = `<div class="gex18-wrap">
        <div class="gex18-bar">
          <div class="gex18-grp">
            ${ATIVOS.map((a) => `<button type="button" class="gex18-btn${!st.modoEstudo && st.ativo === a.id ? ' on' : ''}" data-gex-ativo="${a.id}">${a.id}</button>`).join('')}
          </div>
          <span class="gex18-sep"></span>
          <div class="gex18-grp">
            ${DTES.map((t) => `<button type="button" class="gex18-btn purp${st.dte === t.id ? ' on' : ''}" data-gex-dte="${t.id}">${t.label}</button>`).join('')}
          </div>
          <span class="gex18-sep"></span>
          <button type="button" class="gex18-btn amb${st.modoEstudo ? ' on' : ''}" data-gex-estudo="1">🧪 Modo Estudo (7.200)</button>
          <button type="button" class="gex18-btn${st.showGuide ? ' on' : ''}" data-gex-guia="1">📖 Guia</button>
          <button type="button" class="gex18-btn" data-gex-refresh="1">${st.loading ? 'Carregando…' : '↻ Atualizar'}</button>
          <div class="gex18-meta">
            <span>${E(d?.fonte || 'OPRA · Black-Scholes')}</span>
            ${d?.vencimentos?.length ? `<span>Vencs: <b>${E(d.vencimentos.slice(0, 3).join(', '))}</b></span>` : ''}
          </div>
        </div>

        ${st.erro ? `<div class="gex18-banner">
          <span>⚠️ ${E(st.erro)}</span>
          <button type="button" class="gex18-btn amb" data-gex-estudo="1">Abrir Modo Estudo (Exemplo 7.200)</button>
        </div>` : ''}

        ${d ? `
        <div class="gex18-kpis">
          <div class="gex18-kpi"><div class="gex18-kpi-l">SPOT (${E(d.ativo)})</div><div class="gex18-kpi-v gex18-amb">${fmtPx(d.spot)}</div><div class="gex18-kpi-s">${d.modo_estudo ? 'Exemplo didático' : (d.base_calculo === 'open_interest' ? 'Base: Open Interest' : 'Base: Volume OPRA')}</div></div>
          <div class="gex18-kpi"><div class="gex18-kpi-l">REGIME</div><div class="gex18-kpi-v ${d.regime === 'LONG Γ' ? 'gex18-grn' : 'gex18-red'}">${E(d.regime)}</div><div class="gex18-kpi-s">Net GEX: ${fmtMoney(d.net_gex)}</div></div>
          <div class="gex18-kpi"><div class="gex18-kpi-l">CALL WALL (+Γ1)</div><div class="gex18-kpi-v gex18-grn">${fmtK(d.niveis?.call_wall?.k)}</div><div class="gex18-kpi-s">${d.niveis?.call_wall ? fmtMoney(d.niveis.call_wall.gex) : '—'}</div></div>
          <div class="gex18-kpi"><div class="gex18-kpi-l">PUT WALL (−Γ1)</div><div class="gex18-kpi-v gex18-red">${fmtK(d.niveis?.put_wall?.k)}</div><div class="gex18-kpi-s">${d.niveis?.put_wall ? fmtMoney(d.niveis.put_wall.gex) : '—'}</div></div>
          <div class="gex18-kpi"><div class="gex18-kpi-l">GAMMA FLIP</div><div class="gex18-kpi-v gex18-amb">${fmtK(d.niveis?.gamma_flip)}</div><div class="gex18-kpi-s">Divisor Long × Short Γ</div></div>
          <div class="gex18-kpi"><div class="gex18-kpi-l">NET VANNA</div><div class="gex18-kpi-v gex18-purp">${fmtMoney(d.net_vanna)}</div><div class="gex18-kpi-s">$/ponto de IV</div></div>
          <div class="gex18-kpi"><div class="gex18-kpi-l">RELÓGIO (CHARM)</div><div class="gex18-kpi-v ${clockCls}">${clockTxt}</div><div class="gex18-kpi-s">${E(esSub)} · ${fmtMoney(d.net_charm)}/d</div></div>
        </div>

        <div class="gex18-main">
          <div class="gex18-card">
            <div class="gex18-hd">
              <span>Perfil por Strike · GEX, Vanna &amp; Charm (${E(d.ativo)})</span>
              <div class="gex18-leg">
                <span><i class="gex18-dot" style="background:#10b981"></i>+GEX (Long Γ)</span>
                <span><i class="gex18-dot" style="background:#ef4444"></i>−GEX (Short Γ)</span>
                <span><i class="gex18-dot" style="background:#c084fc"></i>Vanna</span>
                <span><i class="gex18-dot" style="background:#2dd4bf"></i>Charm</span>
              </div>
            </div>
            <div class="gex18-svgwrap">${renderChartSvg(d)}</div>
            <div class="gex18-tip" id="gex18-tip">Passe o mouse ou toque em qualquer strike do gráfico para ver GEX, Vanna, Charm e o papel do nível.</div>
          </div>

          <div class="gex18-card">
            <div class="gex18-hd"><span>Leitura do Pregão &amp; Maiores Níveis</span></div>
            <div class="gex18-read">${E(d.leitura_automatica)}</div>
            ${renderNivelCard('+Γ1', d.niveis?.pos1, 'grn')}
            ${renderNivelCard('+Γ2', d.niveis?.pos2, 'grn')}
            ${renderNivelCard('−Γ1', d.niveis?.neg1, 'red')}
            ${renderNivelCard('−Γ2', d.niveis?.neg2, 'red')}
          </div>
        </div>` : `<div class="gex18-card" style="padding:36px;text-align:center;color:#94a3b8">${st.loading ? 'Calculando cadeia OPRA + Black-Scholes (GEX, Vanna e Charm)…' : 'Clique em Atualizar para carregar.'}</div>`}

        ${st.showGuide ? renderGuiaHtml() : ''}
      </div>`;

      // Bindings de botões
      container.querySelectorAll('[data-gex-ativo]').forEach((b) => {
        b.addEventListener('click', () => {
          st.modoEstudo = false;
          st.ativo = b.getAttribute('data-gex-ativo');
          loadLive();
        });
      });
      container.querySelectorAll('[data-gex-dte]').forEach((b) => {
        b.addEventListener('click', () => {
          st.modoEstudo = false;
          st.dte = b.getAttribute('data-gex-dte');
          loadLive();
        });
      });
      const bEst = container.querySelector('[data-gex-estudo]');
      if (bEst) {
        bEst.addEventListener('click', () => {
          st.modoEstudo = !st.modoEstudo;
          st.erro = null;
          if (st.modoEstudo) {
            st.data = exemploEstudo();
            draw();
          } else {
            loadLive();
          }
        });
      }
      const bGuia = container.querySelector('[data-gex-guia]');
      if (bGuia) {
        bGuia.addEventListener('click', () => {
          st.showGuide = !st.showGuide;
          draw();
        });
      }
      const bRef = container.querySelector('[data-gex-refresh]');
      if (bRef) {
        bRef.addEventListener('click', () => {
          st.modoEstudo = false;
          loadLive();
        });
      }

      // Hover / toque interativo nos strikes do gráfico
      const tip = container.querySelector('#gex18-tip');
      if (tip && d?.strikes?.length) {
        const byK = new Map(d.strikes.map((s) => [String(s.k), s]));
        container.querySelectorAll('.gex18-row').forEach((row) => {
          const show = () => {
            const s = byK.get(row.getAttribute('data-k'));
            if (!s) return;
            tip.innerHTML = `<b>Strike ${fmtK(s.k)}</b> (${s.distPts >= 0 ? '+' : ''}${fmtK(s.distPts)} pts) ·
              GEX <b class="${s.gex >= 0 ? 'gex18-grn' : 'gex18-red'}">${fmtMoney(s.gex)}</b> ·
              Vanna <b class="gex18-purp">${fmtMoney(s.vanna)}</b> ·
              Charm <b class="gex18-teal">${fmtMoney(s.charm)}</b> ·
              <span style="color:#fbbf24"><b>${E(s.papel)}</b></span>`;
          };
          row.addEventListener('mouseenter', show);
          row.addEventListener('click', show);
        });
      }
    }

    async function loadLive() {
      st.loading = true;
      st.erro = null;
      draw();
      try {
        const url = `${getWorkerBase()}/v1/gex-flow?ativo=${encodeURIComponent(st.ativo)}&dte=${encodeURIComponent(st.dte)}`;
        const r = await fetch(url, { signal: AbortSignal.timeout(12000) });
        const j = await r.json().catch(() => null);
        if (!r.ok || !j?.ok) {
          const msg = r.status === 404
            ? 'Rota /v1/gex-flow ainda não publicada no Worker da Cloudflare (rode wrangler deploy). Mostrando o Modo Estudo abaixo.'
            : (j?.erro || `Worker respondeu HTTP ${r.status}`);
          st.erro = msg;
          st.modoEstudo = true;
          st.data = exemploEstudo();
        } else {
          st.data = j;
        }
      } catch (err) {
        st.erro = `Sem resposta do Worker (${err?.message || 'rede'}). Mostrando o Modo Estudo para consulta.`;
        st.modoEstudo = true;
        st.data = exemploEstudo();
      } finally {
        st.loading = false;
        draw();
      }
    }

    loadLive();
  }

  w.DiarioGexFlow = {
    mount,
    classificarStrike,
    exemploEstudo,
    GUIA_TABELA,
  };
})(typeof window !== 'undefined' ? window : globalThis);
