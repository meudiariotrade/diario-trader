/* v1607 — Ficha de Ativos de Criptomoedas (Binance 24/7 + TradingView + contexto).
 * Padrão visual escuro/dourado alinhado ao app (mobile-first). Sem chaves no cliente.
 * Cobre qualquer par *USDT da Binance (36+ criptos do Mapa de Calor + busca livre).
 */
(function (root) {
  'use strict';

  const META = {
    BTC: { nome: 'Bitcoin', cat: 'Reserva de Valor · L1', rede: 'Bitcoin', supply: '21M máx.', nota: 'Principal termômetro de liquidez global 24/7 e risco cripto.' },
    ETH: { nome: 'Ethereum', cat: 'Contratos Inteligentes · L1', rede: 'Ethereum', supply: 'Dinâmico (burn)', nota: 'Infraestrutura central de DeFi, L2s e tokenização.' },
    SOL: { nome: 'Solana', cat: 'Alta Performance · L1', rede: 'Solana', supply: 'Dinâmico', nota: 'Forte sensibilidade a fluxo de varejo, DeFi e memecoins.' },
    BNB: { nome: 'BNB', cat: 'Exchange · Ecossistema', rede: 'BNB Chain', supply: 'Queima trimestral', nota: 'Ativo âncora da Binance e da BNB Smart Chain.' },
    XRP: { nome: 'XRP', cat: 'Pagamentos Globais · L1', rede: 'XRP Ledger', supply: '100B máx.', nota: 'Foco em liquidação transfronteiriça; alto peso regulatório.' },
    ADA: { nome: 'Cardano', cat: 'Contratos Inteligentes · L1', rede: 'Cardano', supply: '45B máx.', nota: 'Desenvolvimento acadêmico e staking nativo.' },
    DOGE: { nome: 'Dogecoin', cat: 'Meme · Liquidez', rede: 'Dogecoin', supply: 'Inflacionário', nota: 'Termômetro de apetite a risco especulativo e redes sociais.' },
    AVAX: { nome: 'Avalanche', cat: 'Contratos Inteligentes · L1', rede: 'Avalanche', supply: '720M máx.', nota: 'Arquitetura de subnets voltada a DeFi e instituições.' },
    LINK: { nome: 'Chainlink', cat: 'Oráculos · Infra DeFi', rede: 'Multi-chain', supply: '1B máx.', nota: 'Infraestrutura líder de dados on-chain e RWA.' },
    DOT: { nome: 'Polkadot', cat: 'Interoperabilidade · L0', rede: 'Polkadot', supply: 'Dinâmico', nota: 'Conecta blockchains especializadas (parachains).' },
    SUI: { nome: 'Sui', cat: 'Contratos Inteligentes · L1', rede: 'Sui', supply: '10B máx.', nota: 'Linguagem Move e execução paralela de alto throughput.' },
    TON: { nome: 'Toncoin', cat: 'Ecossistema Social · L1', rede: 'TON', supply: 'Dinâmico', nota: 'Distribuição integrada ao ecossistema Telegram.' },
    NEAR: { nome: 'NEAR Protocol', cat: 'L1 · IA & Sharding', rede: 'NEAR', supply: 'Dinâmico', nota: 'Narrativa forte em agentes de IA e abstração de conta.' },
    ARB: { nome: 'Arbitrum', cat: 'Escala · Layer 2', rede: 'Ethereum L2', supply: '10B máx.', nota: 'Principal rollup otimista por TVL em DeFi.' },
    OP: { nome: 'Optimism', cat: 'Escala · Layer 2', rede: 'Ethereum L2', supply: '4.29B máx.', nota: 'Base da Superchain (OP Stack / Base).' },
    AAVE: { nome: 'Aave', cat: 'Empréstimos · DeFi', rede: 'Multi-chain', supply: '16M máx.', nota: 'Protocolo líder de mercado monetário on-chain.' },
    UNI: { nome: 'Uniswap', cat: 'DEX · DeFi', rede: 'Multi-chain', supply: '1B máx.', nota: 'Maior exchange descentralizada por volume spot.' },
    LTC: { nome: 'Litecoin', cat: 'Pagamentos · L1', rede: 'Litecoin', supply: '84M máx.', nota: 'Ativo clássico de pagamentos com ciclos de halving próprios.' },
    BCH: { nome: 'Bitcoin Cash', cat: 'Pagamentos · L1', rede: 'Bitcoin Cash', supply: '21M máx.', nota: 'Fork do Bitcoin focado em blocos maiores e taxas baixas.' },
    ATOM: { nome: 'Cosmos', cat: 'Interoperabilidade · L0', rede: 'Cosmos IBC', supply: 'Dinâmico', nota: 'Hub central do ecossistema IBC de appchains.' },
    PEPE: { nome: 'Pepe', cat: 'Meme · Alta Volatilidade', rede: 'Ethereum', supply: '420.69T máx.', nota: 'Beta elevado sobre Ethereum e sentimento cripto.' },
    SHIB: { nome: 'Shiba Inu', cat: 'Meme · Ecossistema', rede: 'Ethereum', supply: 'Deflacionário (burn)', nota: 'Memecoin consolidada com camada L2 própria (Shibarium).' },
    RENDER: { nome: 'Render', cat: 'IA & GPU · DePIN', rede: 'Solana', supply: 'Dinâmico', nota: 'Rede descentralizada de processamento GPU para 3D e IA.' },
    FET: { nome: 'Fetch.ai (ASI)', cat: 'IA & Agentes · L1', rede: 'Multi-chain', supply: 'Dinâmico', nota: 'Um dos principais proxies de inteligência artificial cripto.' },
  };

  const ST = { open: false, coin: '', par: '', ticker: null, loading: false, err: '', timer: null, aba: 'visao' };

  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (v) => { if (v === null || v === undefined || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };

  function normCoin(raw) {
    let s = String(raw || '').trim().toUpperCase().replace(/^BINANCE:/, '').replace(/-USD$/, '').replace(/USDT$/, '').replace(/USD$/, '');
    s = s.replace(/[^A-Z0-9]/g, '');
    return s || 'BTC';
  }

  function fmtPx(v) {
    const n = num(v);
    if (n === null) return '—';
    const dp = n >= 1000 ? 2 : n >= 10 ? 2 : n >= 1 ? 3 : n >= 0.01 ? 4 : 6;
    return '$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits: dp, maximumFractionDigits: dp });
  }

  function fmtUsdCompact(v) {
    const n = num(v);
    if (n === null) return '—';
    if (n >= 1e9) return '$ ' + (n / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' bi';
    if (n >= 1e6) return '$ ' + (n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' mi';
    if (n >= 1e3) return '$ ' + (n / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil';
    return '$ ' + n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  }

  function fmtPct(v) {
    const n = num(v);
    if (n === null) return '—';
    return (n >= 0 ? '+' : '') + n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%';
  }

  function ensureCss() {
    if (typeof document === 'undefined' || document.getElementById('cf1607-css')) return;
    const st = document.createElement('style');
    st.id = 'cf1607-css';
    st.textContent = `
#cf1607-ov{position:fixed;inset:0;z-index:9990;background:rgba(4,8,14,.86);backdrop-filter:blur(6px);display:flex;justify-content:center;align-items:flex-end;padding:0}
@media(min-width:720px){#cf1607-ov{align-items:center;padding:20px}}
.cf16-sheet{width:100%;max-width:680px;max-height:92vh;background:var(--gf-l1,#0c121b);color:var(--gf-tx,#e8edf5);border:1px solid var(--gf-bd,#223045);border-radius:16px 16px 0 0;overflow-y:auto;box-shadow:0 20px 50px rgba(0,0,0,.6);font-family:inherit}
@media(min-width:720px){.cf16-sheet{border-radius:16px;max-height:88vh}}
.cf16-hd{position:sticky;top:0;z-index:10;background:var(--gf-l1,rgba(12,18,27,.97));backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;border-bottom:1px solid var(--gf-bd,#1e293b)}
.cf16-hd-l{display:flex;align-items:center;gap:10px;min-width:0}
.cf16-back{background:var(--gf-l2,#121b28);border:1px solid var(--gf-bd,#2a3950);color:var(--gf-tx,#e2e8f0);border-radius:9px;padding:6px 12px;min-height:40px;min-width:40px;font-size:12px;font-weight:700;cursor:pointer;flex-shrink:0}
.cf16-tit{font-size:16px;font-weight:800;line-height:1.15;display:flex;align-items:center;gap:7px}
.cf16-sub{font-size:11px;color:var(--gf-tx2,#94a3b8);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cf16-body{padding:14px}
.cf16-hero{background:linear-gradient(135deg,var(--gf-l2,#121b28) 0%,var(--gf-l2,#0f1722) 100%);border:1px solid var(--gf-bd,#223045);border-radius:12px;padding:12px 14px;margin-bottom:12px}
.cf16-px-row{display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap}
.cf16-px{font-size:26px;font-weight:800;font-variant-numeric:tabular-nums;letter-spacing:-.02em}
.cf16-chg{font-size:14px;font-weight:800;padding:3px 9px;border-radius:999px;font-variant-numeric:tabular-nums}
.cf16-chg.up{background:rgba(34,197,94,.16);color:#4ade80;border:1px solid rgba(34,197,94,.32)}
.cf16-chg.dn{background:rgba(239,68,68,.16);color:#f87171;border:1px solid rgba(239,68,68,.32)}
.cf16-rng{margin-top:10px}
.cf16-rng-bar{position:relative;height:6px;background:var(--gf-bd,#1e293b);border-radius:999px;overflow:hidden}
.cf16-rng-fill{position:absolute;top:0;bottom:0;left:0;background:linear-gradient(90deg,#ef4444,#f59e0b,#22c55e)}
.cf16-rng-dot{position:absolute;top:50%;width:10px;height:10px;background:var(--gf-tx,#f8fafc);border:2px solid var(--gf-l1,#0c121b);border-radius:50%;transform:translate(-50%,-50%)}
.cf16-rng-lbl{display:flex;justify-content:space-between;font-size:10px;color:var(--gf-tx2,#94a3b8);margin-top:4px;font-variant-numeric:tabular-nums}
.cf16-kpis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:12px}
@media(min-width:520px){.cf16-kpis{grid-template-columns:repeat(4,minmax(0,1fr))}}
.cf16-kpi{background:var(--gf-l2,#121b28);border:1px solid var(--gf-bd,#1e293b);border-radius:10px;padding:8px 10px}
.cf16-kpi small{display:block;font-size:10px;color:var(--gf-tx2,#94a3b8);text-transform:uppercase;letter-spacing:.03em}
.cf16-kpi b{display:block;font-size:13px;font-weight:800;margin-top:3px;font-variant-numeric:tabular-nums;color:var(--gf-tx,#f1f5f9)}
.cf16-tabs{display:flex;gap:6px;margin-bottom:10px}
.cf16-tabs button{flex:1;min-height:40px;padding:7px 10px;border-radius:9px;border:1px solid var(--gf-bd,#223045);background:var(--gf-l2,#121b28);color:var(--gf-tx2,#94a3b8);font-size:12px;font-weight:700;cursor:pointer}
.cf16-tabs button.on{background:var(--gf-ac,#f59e0b)!important;border-color:var(--gf-ac,#f59e0b)!important;color:var(--gf-ac-ink,#111)!important}
.cf16-card{background:var(--gf-l2,#121b28);border:1px solid var(--gf-bd,#1e293b);border-radius:12px;padding:12px;margin-bottom:10px;font-size:13px;line-height:1.45;color:var(--gf-tx2,#cbd5e1)}
.cf16-card b{color:var(--gf-tx,#f8fafc)}
.cf16-tv{width:100%;height:340px;border-radius:10px;overflow:hidden;border:1px solid var(--gf-bd,#1e293b);background:#090d14}
.cf16-acts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:10px}
.cf16-acts button{min-height:40px;padding:9px 10px;border-radius:9px;border:1px solid var(--gf-bd,#2a3950);background:var(--gf-l2,#141e2e);color:var(--gf-tx,#f1f5f9);font-size:12px;font-weight:700;cursor:pointer}
.cf16-acts button.pri{background:var(--gf-ac,#f59e0b)!important;border-color:var(--gf-ac,#f59e0b)!important;color:var(--gf-ac-ink,#111)!important}
.cf16-src{font-size:10px;color:var(--gf-tx2,#64748b);margin-top:8px;text-align:center}
html[data-v427-tema=claro] .cf16-chg.up{color:#166534}html[data-v427-tema=claro] .cf16-chg.dn{color:#991b1b}
`;
    document.head.appendChild(st);
  }

  function logoHtml(coin) {
    try {
      if (root.DiarioLogos && typeof root.DiarioLogos.html === 'function') {
        const h = root.DiarioLogos.html(coin, 28);
        if (h) return h;
      }
    } catch (_) {}
    return `<span style="display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:50%;background:rgba(245,158,11,.18);color:var(--gf-amb-tx,#fbbf24);font-size:11px;font-weight:800;border:1px solid rgba(245,158,11,.35)">${E(coin.slice(0, 2))}</span>`;
  }

  async function carregarBinance() {
    if (!ST.par) return;
    ST.loading = true;
    try {
      const r = await fetch(`https://data-api.binance.vision/api/v3/ticker/24hr?symbol=${encodeURIComponent(ST.par)}`, {
        credentials: 'omit',
        signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(7000) : undefined,
      });
      if (!r.ok) throw new Error('Binance HTTP ' + r.status);
      const j = await r.json();
      if (j && j.symbol === ST.par) {
        ST.ticker = j;
        ST.err = '';
      }
    } catch (e) {
      ST.err = 'sem conexão com a Binance agora; tentando de novo';
    } finally {
      ST.loading = false;
      if (ST.open) render();
    }
  }

  function tvUrl(par) {
    return `https://s.tradingview.com/widgetembed/?symbol=${encodeURIComponent('BINANCE:' + par)}&interval=D&hidesidetoolbar=1&symboledit=0&saveimage=0&theme=${document.documentElement.dataset.v427Tema === 'claro' ? 'light' : 'dark'}&style=1&timezone=America%2FSao_Paulo&locale=br`;
  }

  function render() {
    if (typeof document === 'undefined' || !ST.open) return;
    ensureCss();
    let ov = document.getElementById('cf1607-ov');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'cf1607-ov';
      ov.setAttribute('role', 'dialog');
      ov.setAttribute('aria-modal', 'true');
      ov.setAttribute('aria-label', 'Ficha do Ativo Cripto');
      ov.addEventListener('click', (ev) => {
        if (ev.target === ov || ev.target.closest('[data-cf-close]')) fechar();
        const tb = ev.target.closest('[data-cf-tab]');
        if (tb) { ST.aba = tb.dataset.cfTab; render(); return; }
        if (ev.target.closest('[data-cf-rf]')) { carregarBinance(); return; }
        if (ev.target.closest('[data-cf-motor]')) {
          fechar();
          try { if (typeof root.irPara === 'function') root.irPara('analises'); } catch (_) {}
          return;
        }
        if (ev.target.closest('[data-cf-cot]')) {
          fechar();
          try {
            if (typeof root.MKT !== 'undefined') root.MKT.tab = 'cq';
            if (typeof root.CQ !== 'undefined') root.CQ.aba = 'cri';
            if (typeof root.irPara === 'function') root.irPara('mercado');
          } catch (_) {}
        }
      });
      document.body.appendChild(ov);
    }

    const coin = ST.coin;
    const meta = META[coin] || { nome: coin, cat: 'Criptoativo · Spot 24/7', rede: 'Mercado Cripto', supply: 'Variável', nota: 'Ativo negociado 24/7 na Binance.' };
    const t = ST.ticker;
    const px = num(t?.lastPrice);
    const chg = num(t?.priceChangePercent);
    const hi = num(t?.highPrice);
    const lo = num(t?.lowPrice);
    const open = num(t?.openPrice);
    const vwap = num(t?.weightedAvgPrice);
    const volUsd = num(t?.quoteVolume);
    const volCoin = num(t?.volume);
    const pos = hi !== null && lo !== null && hi > lo && px !== null ? Math.max(0, Math.min(100, ((px - lo) / (hi - lo)) * 100)) : 50;
    const volat = hi !== null && lo !== null && lo > 0 ? ((hi - lo) / lo) * 100 : null;

    const chgCls = chg === null ? '' : chg >= 0 ? 'up' : 'dn';
    const corpo = ST.aba === 'grafico'
      ? `<div class="cf16-tv"><iframe title="Gráfico ${E(ST.par)}" src="${tvUrl(ST.par)}" style="width:100%;height:100%;border:0" loading="lazy" referrerpolicy="no-referrer"></iframe></div>`
      : `<div class="cf16-card" data-cf-visao>
          <div style="margin-bottom:6px"><b>Perfil:</b> ${E(meta.cat)}</div>
          <div style="margin-bottom:6px"><b>Rede:</b> ${E(meta.rede)} · <b>Oferta:</b> ${E(meta.supply)}</div>
          <div style="color:var(--gf-tx2,#94a3b8)">${E(meta.nota)}</div>
        </div>
        <div class="cf16-card" data-cf-leitura>
          <b>Leitura rápida 24h:</b>
          ${px !== null && vwap !== null
            ? ` Preço negociando <b>${px >= vwap ? 'acima' : 'abaixo'}</b> do VWAP de 24h (${fmtPx(vwap)}). `
            : ' Aguardando stream da Binance. '}
          ${volat !== null ? `Amplitude intraday de <b>${volat.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%</b>.` : ''}
        </div>`;

    const tela = `<div class="cf16-sheet">
      <div class="cf16-hd">
        <div class="cf16-hd-l">
          <button type="button" class="cf16-back" data-cf-close>← Voltar</button>
          ${logoHtml(coin)}
          <div style="min-width:0">
            <div class="cf16-tit">${E(coin)} <span style="font-size:11px;font-weight:700;color:var(--gf-amb-tx,#fbbf24);background:rgba(245,158,11,.14);border:1px solid rgba(245,158,11,.35);padding:1px 6px;border-radius:6px">CRIPTO 24/7</span></div>
            <div class="cf16-sub">${E(meta.nome)} · ${E(ST.par)}</div>
          </div>
        </div>
        <button type="button" class="cf16-back" data-cf-rf aria-label="Atualizar">↻</button>
      </div>
      <div class="cf16-body">
        <div class="cf16-hero">
          <div class="cf16-px-row">
            <div class="cf16-px">${ST.loading && px === null ? 'Carregando…' : fmtPx(px)}</div>
            <span class="cf16-chg ${chgCls}">${fmtPct(chg)} (24h)</span>
          </div>
          <div class="cf16-rng">
            <div class="cf16-rng-bar">
              <div class="cf16-rng-fill" style="width:${pos.toFixed(1)}%"></div>
              <div class="cf16-rng-dot" style="left:${pos.toFixed(1)}%"></div>
            </div>
            <div class="cf16-rng-lbl"><span>Mín 24h: ${fmtPx(lo)}</span><span>Máx 24h: ${fmtPx(hi)}</span></div>
          </div>
        </div>
        <div class="cf16-kpis">
          <div class="cf16-kpi"><small>Abertura 24h</small><b>${fmtPx(open)}</b></div>
          <div class="cf16-kpi"><small>VWAP 24h</small><b>${fmtPx(vwap)}</b></div>
          <div class="cf16-kpi"><small>Volume (USD)</small><b>${fmtUsdCompact(volUsd)}</b></div>
          <div class="cf16-kpi"><small>Vol. (${E(coin)})</small><b>${volCoin !== null ? volCoin.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : '—'}</b></div>
        </div>
        <div class="cf16-tabs">
          <button type="button" class="${ST.aba === 'visao' ? 'on' : ''}" data-cf-tab="visao">Visão Geral</button>
          <button type="button" class="${ST.aba === 'grafico' ? 'on' : ''}" data-cf-tab="grafico">Gráfico ao Vivo</button>
        </div>
        ${corpo}
        <div data-cf-extra></div>
        <div class="cf16-acts">
          <button type="button" class="pri" data-cf-motor>⚡ Ver no Motor Vivo</button>
          <button type="button" data-cf-cot>📊 Cotações Cripto</button>
        </div>
        <div class="cf16-src">Fonte ao vivo: Binance Spot API (${E(ST.par)}) · Gráfico: TradingView${ST.err ? ' · ' + E(ST.err) : ''}</div>
      </div>
    </div>`;
    /* v1683: a cada leitura troca só o que mudou. Refazer tudo perdia a rolagem e recarregava o gráfico a cada 15 s. */
    const chave = coin + '|' + ST.aba;
    if (ov.__chave === chave) {
      const t2 = document.createElement('template'); t2.innerHTML = tela;
      for (const q of ['.cf16-hero', '.cf16-kpis', '[data-cf-leitura]', '.cf16-src']) { const de = t2.content.querySelector(q), em = ov.querySelector(q); if (de && em && em.innerHTML !== de.innerHTML) em.innerHTML = de.innerHTML; }
      return;
    }
    ov.innerHTML = tela; ov.__chave = chave;
    const F = root.DiarioFichaExtras1593, ex = ov.querySelector('[data-cf-extra]');
    if (ex && ST.aba === 'visao' && F?.htmlSlot) { ex.innerHTML = F.htmlSlot(coin, 'cripto'); F.hidratar?.(ex); }
    ov.querySelector('[data-cf-tab].on')?.setAttribute('aria-pressed', 'true');
  }

  function abrir(rawTk) {
    const coin = normCoin(rawTk);
    ST.coin = coin;
    ST.par = coin + 'USDT';
    ST.ticker = null;
    ST.err = '';
    ST.aba = 'visao';
    ST.open = true;
    ST.volta = typeof document !== 'undefined' ? document.activeElement : null;
    render();
    try { document.querySelector('#cf1607-ov [data-cf-close]')?.focus({ preventScroll: true }); } catch (_) {}
    carregarBinance();
    if (ST.timer) clearInterval(ST.timer);
    ST.timer = setInterval(() => {
      if (ST.open && (typeof document === 'undefined' || !document.hidden)) carregarBinance();
    }, 15_000);
    return true;
  }

  function fechar() {
    ST.open = false;
    if (ST.timer) { clearInterval(ST.timer); ST.timer = null; }
    const ov = typeof document !== 'undefined' ? document.getElementById('cf1607-ov') : null;
    if (ov) { ov.remove(); try { if (ST.volta?.isConnected) ST.volta.focus({ preventScroll: true }); } catch (_) {} }
  }
  /* v1683: fecha no Esc e ao trocar de tela (antes ficava por cima de tudo). */
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ST.open) { e.stopPropagation(); fechar(); } }, true);
    document.addEventListener('diario:tela', () => { if (ST.open) fechar(); });
  }

  root.DiarioCriptoFicha = Object.freeze({ abrir, fechar, ehCripto: (tk) => !!META[normCoin(tk)], normCoin, META });
})(typeof window !== 'undefined' ? window : globalThis);
