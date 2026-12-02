/* v1221 — Termômetro de Liquidez & Risco Sistêmico (FRED / Federal Reserve + Banco Central do Brasil).
 * Lê dados-publicos/macro-fiscal.json (reaproveitando window.DiarioMacroFiscal — zero duplicação e zero Supabase).
 * Casa principal: aba Mercado (Mundo/Macro). Alerta discreto no topo + notificação nativa somente em Atenção/Estresse.
 */
(function () {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const LS_DISMISS = 'dt-liq-sys-dismiss-v1';
  const LS_NOTIF = 'dt-liq-sys-notif-v1';
  let dados = null;
  let carregando = false;
  let ativoId = 'fed_repo';
  let agendado = 0;

  const META = [
    {
      id: 'fed_repo', reg: 'EUA', code: 'RPONTSYD', nome: 'Fed Overnight Repo (SRF)',
      fmt: (v) => 'US$ ' + v.toFixed(1) + ' bi', un: 'bi', refLine: 5,
      nivel: (v) => (v >= 15 ? 'estresse' : v >= 5 ? 'atencao' : 'normal'),
      desc: 'Injeção emergencial de caixa overnight do Fed nos bancos (Standing Repo Facility). Normal = US$ 0 bi.',
      impacto: 'Picos acima de US$ 5–15 bi sinalizam aperto de liquidez em Wall Street → aumenta volatilidade em S&P 500, Dólar, Ouro e Cripto.',
    },
    {
      id: 'fed_rrp', reg: 'EUA', code: 'RRPONTSYD', nome: 'Fed Reverse Repo (ON RRP)',
      fmt: (v) => 'US$ ' + v.toFixed(1) + ' bi', un: 'bi', refLine: 50,
      nivel: (v) => (v < 15 ? 'estresse' : v < 50 ? 'atencao' : 'normal'),
      desc: 'Colchão de liquidez ociosa estacionada no Fed. Quanto mais perto de zero, menor o amortecedor do sistema.',
      impacto: 'Com o RRP seco (< US$ 50 bi), qualquer emissão pesada do Tesouro (TGA) drena liquidez direto das bolsas.',
    },
    {
      id: 'sofr_iorb', reg: 'EUA', code: 'SOFR − IORB', nome: 'Spread SOFR − IORB',
      fmt: (v) => (v > 0 ? '+' : '') + v.toFixed(1) + ' bps', un: 'bps', refLine: 5,
      nivel: (v) => (v > 15 ? 'estresse' : v > 5 ? 'atencao' : 'normal'),
      desc: 'Diferença entre a taxa overnight de mercado (SOFR) e o juro pago pelo Fed às reservas bancárias (IORB).',
      impacto: 'Spread positivo acima de +5 bps indica escassez de dólar no interbancário (funding apertado).',
    },
    {
      id: 'hy_oas', reg: 'EUA', code: 'BAMLH0A0HYM2', nome: 'Crédito High Yield (HY OAS)',
      fmt: (v) => v.toFixed(2) + '%', un: '%', refLine: 4.5,
      nivel: (v) => (v >= 6 ? 'estresse' : v >= 4.5 ? 'atencao' : 'normal'),
      desc: 'Prêmio exigido sobre Treasuries para emprestar a empresas americanas de maior risco.',
      impacto: 'Termômetro nº 1 de estresse de crédito em Wall Street: acima de 4,5%–6% costuma pressionar bolsas globais.',
    },
    {
      id: 'us_10y2y', reg: 'EUA', code: 'T10Y2Y', nome: 'Curva de Juros EUA (10Y − 2Y)',
      fmt: (v) => (v > 0 ? '+' : '') + v.toFixed(2) + '%', un: '%', refLine: 0,
      nivel: (v) => (v < 0 ? 'atencao' : 'normal'),
      desc: 'Inclinação da curva de Treasuries (10 anos menos 2 anos).',
      impacto: 'Curva invertida (< 0%) sinaliza juro restritivo; desinversão rápida historicamente antecede desaceleração.',
    },
    {
      id: 'us_tga', reg: 'EUA', code: 'WTREGEN', nome: 'Conta do Tesouro EUA (TGA)',
      fmt: (v) => 'US$ ' + v.toFixed(0) + ' bi', un: 'bi', refLine: null,
      nivel: () => 'normal',
      desc: 'Saldo em caixa do Tesouro dos EUA no Fed. Subida rápida suga liquidez do mercado; queda injeta caixa.',
      impacto: 'Acompanhe em conjunto com o Reverse Repo: TGA subindo com RRP zerado aperta liquidez global.',
    },
    {
      id: 'br_fluxo_cambial', reg: 'BR', code: 'BCB SGS', nome: 'Fluxo Cambial Brasil',
      fmt: (v) => (v > 0 ? '+' : '') + 'US$ ' + v.toFixed(2) + ' bi', un: 'bi', refLine: 0,
      nivel: (v) => (v <= -8 ? 'estresse' : v <= -4 ? 'atencao' : 'normal'),
      desc: 'Saldo líquido de entrada/saída de dólares no Brasil (comercial + financeiro) reportado pelo Banco Central.',
      impacto: 'Fluxo fortemente negativo pressiona Dólar (WDO) para cima e abre a curva DI.',
    },
    {
      id: 'br_focus', reg: 'BR', code: 'BCB Olinda', nome: 'Boletim Focus (IPCA / Selic)',
      fmt: (v, item) => {
        const ip = item?.ipca?.valor != null ? 'IPCA ' + item.ipca.valor.toFixed(2) + '%' : '';
        const se = item?.selic?.valor != null ? 'Selic ' + item.selic.valor.toFixed(2) + '%' : '';
        return [ip, se].filter(Boolean).join(' · ') || '–';
      },
      un: '%', refLine: null,
      nivel: () => 'normal',
      desc: 'Mediana das expectativas de mercado coletadas semanalmente pelo Banco Central (IPCA e Selic do ano).',
      impacto: 'Revisões seguidas para cima no Focus deslocam a curva de juros futuros (DI1) e pesam sobre FIIs e small caps.',
    },
  ];

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function corNivel(n) {
    if (n === 'estresse') return { bg: 'rgba(239,68,68,.14)', bd: 'rgba(239,68,68,.45)', tx: '#f87171', lb: 'ESTRESSE' };
    if (n === 'atencao') return { bg: 'rgba(245,158,11,.14)', bd: 'rgba(245,158,11,.45)', tx: '#fbbf24', lb: 'ATENÇÃO' };
    return { bg: 'rgba(16,185,129,.12)', bd: 'rgba(16,185,129,.35)', tx: '#34d399', lb: 'NORMAL' };
  }

  function svgChart(hist, refLine, corStroke, W, H) {
    if (!Array.isArray(hist) || hist.length < 2) {
      return '<div style="padding:18px;text-align:center;font-size:12px;color:var(--mut)">Série histórica indisponível para este indicador.</div>';
    }
    const vals = hist.map((p) => Number(p[1])).filter(Number.isFinite);
    let min = Math.min(...vals);
    let max = Math.max(...vals);
    if (refLine != null) { min = Math.min(min, refLine); max = Math.max(max, refLine); }
    const pad = (max - min) * 0.08 || 1;
    min -= pad; max += pad;
    const span = max - min || 1;
    const xOf = (i) => 8 + (i * (W - 16)) / (hist.length - 1);
    const yOf = (v) => H - 18 - ((v - min) / span) * (H - 28);
    const dPath = hist.map((p, i) => (i ? 'L' : 'M') + xOf(i).toFixed(1) + ',' + yOf(Number(p[1])).toFixed(1)).join(' ');
    const areaPath = dPath + ` L${xOf(hist.length - 1).toFixed(1)},${(H - 18).toFixed(1)} L${xOf(0).toFixed(1)},${(H - 18).toFixed(1)} Z`;
    const refSvg = refLine != null
      ? `<line x1="8" y1="${yOf(refLine).toFixed(1)}" x2="${W - 8}" y2="${yOf(refLine).toFixed(1)}" stroke="#fbbf24" stroke-dasharray="4 3" stroke-width="1" opacity="0.75"/>`
      : '';
    const last = hist[hist.length - 1];
    const first = hist[0];
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:${H}px;display:block">
      <defs><linearGradient id="liqGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${corStroke}" stop-opacity="0.28"/><stop offset="100%" stop-color="${corStroke}" stop-opacity="0.01"/></linearGradient></defs>
      ${refSvg}
      <path d="${areaPath}" fill="url(#liqGrad)"/>
      <path d="${dPath}" fill="none" stroke="${corStroke}" stroke-width="2" stroke-linejoin="round"/>
      <circle cx="${xOf(hist.length - 1).toFixed(1)}" cy="${yOf(Number(last[1])).toFixed(1)}" r="3.5" fill="${corStroke}"/>
      <text x="8" y="${H - 4}" font-size="10" fill="var(--mut)">${esc(first[0])}</text>
      <text x="${W - 8}" y="${H - 4}" font-size="10" fill="var(--mut)" text-anchor="end">${esc(last[0])}</text>
    </svg>`;
  }

  function garantirEstilo() {
    if (document.getElementById('liq-sys-style')) return;
    const st = document.createElement('style');
    st.id = 'liq-sys-style';
    st.textContent = `
#liq-sys-panel,#liq-sys-panel *{box-sizing:border-box}
#liq-sys-panel .liq-grid{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:8px!important;margin-top:10px!important;overflow:visible!important}
@media (min-width:720px){#liq-sys-panel .liq-grid{grid-template-columns:repeat(4,minmax(0,1fr))!important}}
#liq-sys-panel .liq-card{display:flex!important;flex-direction:column!important;justify-content:space-between!important;gap:5px!important;padding:10px!important;border-radius:10px!important;height:auto!important;min-height:80px!important;max-height:none!important;overflow:visible!important;cursor:pointer;min-width:0!important;white-space:normal!important;text-align:left!important;user-select:none;-webkit-tap-highlight-color:transparent}
#liq-sys-panel .liq-card:focus-visible{outline:2px solid var(--ac,#d4af69);outline-offset:2px}
#liq-sys-panel .liq-top{display:flex;align-items:center;justify-content:space-between;gap:4px;min-width:0}
#liq-sys-panel .liq-code{font-size:9.5px;font-weight:700;letter-spacing:.03em;color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
#liq-sys-panel .liq-badge{font-size:8.5px;font-weight:700;padding:1px 5px;border-radius:999px;white-space:nowrap;flex-shrink:0;line-height:1.35}
#liq-sys-panel .liq-name{font-size:11.5px;font-weight:600;color:var(--tx);line-height:1.25;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
#liq-sys-panel .liq-bot{display:flex;align-items:center;justify-content:space-between;gap:4px;margin-top:2px;min-width:0}
#liq-sys-panel .liq-val{font-size:12.5px;font-weight:700;line-height:1.2;min-width:0;overflow-wrap:anywhere}
#liq-sys-panel .liq-spark{display:block;flex-shrink:0;width:54px;height:20px}
@media (max-width:400px){#liq-sys-panel .liq-card{padding:8px 9px!important}#liq-sys-panel .liq-val{font-size:12px}#liq-sys-panel .liq-spark{width:44px;height:18px}}
`;
    document.head.appendChild(st);
  }

  function svgSpark(hist, corStroke) {
    if (!Array.isArray(hist) || hist.length < 2) return '';
    const vals = hist.map((p) => Number(p[1]));
    const min = Math.min(...vals), max = Math.max(...vals), span = max - min || 1;
    const W = 54, H = 20;
    const d = vals.map((v, i) => (i ? 'L' : 'M') + ((i * (W - 2)) / (vals.length - 1) + 1).toFixed(1) + ',' + (H - 2 - ((v - min) / span) * (H - 4)).toFixed(1)).join(' ');
    return `<svg class="liq-spark" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><path d="${d}" fill="none" stroke="${corStroke}" stroke-width="1.6"/></svg>`;
  }

  function chaveAlerta(liq) {
    return (liq?.alertas || []).map((a) => a.id + ':' + a.nivel + ':' + a.data).sort().join('|');
  }

  function notificarSeNovo(liq) {
    if (!liq || !liq.alertas || !liq.alertas.length) return;
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const key = chaveAlerta(liq);
    try {
      if (localStorage.getItem(LS_NOTIF) === key) return;
      localStorage.setItem(LS_NOTIF, key);
      const top = liq.alertas[0];
      new Notification('⚠ Alerta de Liquidez · ' + top.titulo, {
        body: top.detalhe,
        icon: './icon-192.png',
        tag: 'diario-liquidez-sistemica',
      });
    } catch {}
  }

  const LS_CACHE = 'dt-liq-sys-cache-v1';
  const DATA_URLS = [
    'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/macro-fiscal.json',
    'https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/macro-fiscal',
    './dados-publicos/macro-fiscal.json',
  ];

  async function carregar() {
    if (dados) return dados;
    if (window.DIARIO_DEMO || /[?&]demo=1\b/.test(location.search)) return null;
    if (window.DiarioMacroFiscal?.liquidez_sistemica) {
      dados = window.DiarioMacroFiscal.liquidez_sistemica;
      if (dados.alertas?.length) ativoId = dados.alertas[0].id;
      notificarSeNovo(dados);
      return dados;
    }
    try {
      const c = JSON.parse(localStorage.getItem(LS_CACHE) || 'null');
      if (c && c.itens && Date.now() - (c._ts || 0) < 30 * 60 * 1000) {
        dados = c;
        if (dados.alertas?.length) ativoId = dados.alertas[0].id;
        notificarSeNovo(dados);
        return dados;
      }
    } catch {}
    if (carregando) return null;
    carregando = true;
    for (const url of DATA_URLS) {
      try {
        const r = await fetch(url, { cache: 'no-cache', credentials: 'omit' });
        if (!r.ok) continue;
        const j = await r.json();
        if (j && j.liquidez_sistemica && j.liquidez_sistemica.itens) {
          window.DiarioMacroFiscal = j;
          dados = j.liquidez_sistemica;
          if (dados.alertas?.length) ativoId = dados.alertas[0].id;
          try { localStorage.setItem(LS_CACHE, JSON.stringify({ ...dados, _ts: Date.now() })); } catch {}
          notificarSeNovo(dados);
          break;
        }
      } catch {}
    }
    carregando = false;
    agendar();
    return dados;
  }

  function renderPanelHtml() {
    if (!dados || !dados.itens) return '';
    garantirEstilo();
    const geral = corNivel(dados.nivel_geral || 'normal');
    const selMeta = META.find((m) => m.id === ativoId) || META[0];
    const selItem = dados.itens[selMeta.id];
    const selNiv = selItem && selItem.valor != null ? selMeta.nivel(selItem.valor) : 'normal';
    const selCor = corNivel(selNiv);
    const notifPerm = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';

    const cardsHtml = META.map((m) => {
      const it = dados.itens[m.id];
      const temVal = it && (it.valor != null || it.ipca?.valor != null);
      const niv = it && it.valor != null ? m.nivel(it.valor) : 'normal';
      const cor = corNivel(niv);
      const on = m.id === selMeta.id;
      const valTxt = temVal ? m.fmt(it.valor, it) : '–';
      return `<div role="button" tabindex="0" aria-pressed="${on ? 'true' : 'false'}" class="liq-card" data-liq-sel="${m.id}" style="border:1px solid ${on ? cor.tx : 'var(--bd)'};background:${on ? cor.bg : 'var(--bg)'}">
        <div class="liq-top">
          <span class="liq-code">${m.reg} · ${esc(m.code)}</span>
          <span class="liq-badge" style="background:${cor.bg};color:${cor.tx};border:1px solid ${cor.bd}">${cor.lb}</span>
        </div>
        <div class="liq-name">${esc(m.nome)}</div>
        <div class="liq-bot">
          <b class="mono liq-val" style="color:${niv === 'normal' ? 'var(--tx)' : cor.tx}">${esc(valTxt)}</b>
          ${svgSpark(it?.hist, cor.tx)}
        </div>
      </div>`;
    }).join('');

    const alertasHtml = (dados.alertas || []).length
      ? `<div style="display:grid;gap:6px;margin:10px 0">${dados.alertas.map((a) => {
          const c = corNivel(a.nivel);
          return `<div style="padding:8px 10px;border-radius:8px;background:${c.bg};border:1px solid ${c.bd};font-size:12px">
            <b style="color:${c.tx}">⚠ ${esc(a.titulo)}</b> <span style="color:var(--mut);font-size:11px">(${esc(a.data || '')})</span>
            <div style="color:var(--tx);margin-top:2px;line-height:1.35">${esc(a.detalhe)}</div>
          </div>`;
        }).join('')}</div>`
      : '';

    return `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
      <div>
        <div style="font-size:10.5px;font-weight:700;letter-spacing:.06em;color:var(--mut)">FRED / FEDERAL RESERVE · BANCO CENTRAL DO BRASIL</div>
        <b style="font-size:15px">🏦 Liquidez &amp; Risco Sistêmico</b>
      </div>
      <div style="display:flex;align-items:center;gap:6px">
        <span style="font-size:11px;font-weight:700;padding:3px 9px;border-radius:999px;background:${geral.bg};color:${geral.tx};border:1px solid ${geral.bd}">${geral.lb}${dados.alertas?.length ? ' · ' + dados.alertas.length : ''}</span>
        ${notifPerm === 'default' ? '<button type="button" class="btn s" data-liq-notif="1" style="font-size:11px;padding:4px 8px">🔔 Ativar alertas</button>' : ''}
      </div>
    </div>
    ${alertasHtml}
    <div class="liq-grid">${cardsHtml}</div>
    <div style="margin-top:12px;padding:12px;border-radius:10px;border:1px solid var(--bd);background:var(--bg)">
      <div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap">
        <div>
          <b style="font-size:13.5px">${esc(selMeta.nome)}</b>
          <span style="font-size:11px;color:var(--mut);margin-left:6px">${esc(selMeta.code)}</span>
        </div>
        <b class="mono" style="font-size:15px;color:${selCor.tx}">${selItem && (selItem.valor != null || selItem.ipca?.valor != null) ? esc(selMeta.fmt(selItem.valor, selItem)) : '–'}</b>
      </div>
      <div style="margin:8px 0 4px">${svgChart(selItem?.hist, selMeta.refLine, selCor.tx, 520, 130)}</div>
      <div style="font-size:12px;color:var(--mut);line-height:1.4"><b>O que mede:</b> ${esc(selMeta.desc)}</div>
      <div style="font-size:12px;color:var(--tx);margin-top:4px;line-height:1.4"><b>Impacto no mercado:</b> ${esc(selMeta.impacto)}</div>
    </div>`;
  }

  function montarBanner(app) {
    const existing = document.getElementById('liq-sys-banner');
    if (window.DIARIO_DEMO || /[?&]demo=1\b/.test(location.search) || !dados || !dados.alertas || !dados.alertas.length) {
      if (existing) existing.remove();
      return;
    }
    const key = chaveAlerta(dados);
    try { if (localStorage.getItem(LS_DISMISS) === key) { if (existing) existing.remove(); return; } } catch {}
    const t = typeof tab !== 'undefined' ? tab : '';
    if (!['inicio', 'mercado'].includes(t)) {
      if (existing) existing.remove();
      return;
    }
    const top = dados.alertas[0];
    const cor = corNivel(top.nivel);
    const el = existing || document.createElement('div');
    el.id = 'liq-sys-banner';
    const html = `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 12px;margin:0 0 10px;border-radius:10px;background:${cor.bg};border:1px solid ${cor.bd};font-size:12.5px">
      <div style="min-width:0;line-height:1.3">
        <b style="color:${cor.tx}">⚠ ${esc(top.titulo)}</b>${dados.alertas.length > 1 ? ` <span style="color:var(--mut)">(+${dados.alertas.length - 1})</span>` : ''}
      </div>
      <div style="display:flex;align-items:center;gap:6px;flex-shrink:0">
        <button type="button" class="btn s" data-liq-ir="1" style="padding:4px 9px;font-size:11.5px">Ver gráfico</button>
        <button type="button" class="btn s" data-liq-dismiss="1" aria-label="Dispensar alerta" style="padding:4px 8px;font-size:11.5px">✕</button>
      </div>
    </div>`;
    if (el.getAttribute('data-k') !== key) {
      el.innerHTML = html;
      el.setAttribute('data-k', key);
    }
    if (el.parentNode !== app) app.prepend(el);
  }

  function montarPainelMercado(app) {
    const t = typeof tab !== 'undefined' ? tab : '';
    const mktTab = typeof MKT !== 'undefined' ? MKT.tab : '';
    const host = app.querySelector('.dt395-native-mercado') || app;
    const existing = document.getElementById('liq-sys-panel');
    if (t !== 'mercado' || (mktTab && !['cq', 'lab', 'mu'].includes(mktTab))) {
      if (existing) existing.remove();
      return;
    }
    if (!dados) return;
    const el = existing || document.createElement('section');
    el.id = 'liq-sys-panel';
    el.className = 'card';
    el.style.marginTop = '12px';
    const key = (dados.atualizado_em || '') + '|' + ativoId + '|' + (typeof Notification !== 'undefined' ? Notification.permission : '');
    if (el.getAttribute('data-k') !== key) {
      el.innerHTML = renderPanelHtml();
      el.setAttribute('data-k', key);
    }
    if (el.parentNode !== host) host.appendChild(el);
  }

  function run() {
    agendado = 0;
    const app = document.querySelector('#app:not(.v503-fantasma)');
    if (!app) return;
    if (!dados) { void carregar(); return; }
    montarBanner(app);
    montarPainelMercado(app);
  }

  function agendar() {
    if (agendado) return;
    agendado = requestAnimationFrame(run);
  }

  document.addEventListener('click', (ev) => {
    const sel = ev.target.closest?.('[data-liq-sel]');
    if (sel) {
      ativoId = sel.getAttribute('data-liq-sel') || 'fed_repo';
      agendar();
      return;
    }
    if (ev.target.closest?.('[data-liq-dismiss]')) {
      if (dados) {
        try { localStorage.setItem(LS_DISMISS, chaveAlerta(dados)); } catch {}
      }
      document.getElementById('liq-sys-banner')?.remove();
      return;
    }
    if (ev.target.closest?.('[data-liq-ir]')) {
      try {
        if (typeof MKT !== 'undefined') MKT.tab = 'cq';
        if (typeof irPara === 'function') irPara('mercado');
        else if (typeof render === 'function') render();
      } catch {}
      setTimeout(() => {
        run();
        document.getElementById('liq-sys-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 140);
      return;
    }
    if (ev.target.closest?.('[data-liq-notif]')) {
      if (typeof Notification !== 'undefined' && Notification.requestPermission) {
        Notification.requestPermission().then((p) => {
          if (p === 'granted' && dados) notificarSeNovo(dados);
          agendar();
        }).catch(() => {});
      }
    }
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    const sel = ev.target.closest?.('[data-liq-sel]');
    if (!sel) return;
    ev.preventDefault();
    ativoId = sel.getAttribute('data-liq-sel') || 'fed_repo';
    agendar();
  });

  if (window.TraderUI?.onRender) window.TraderUI.onRender('liquidez-sistemica-v1221', agendar);
  document.addEventListener('diario:render', agendar);
  window.DiarioLiquidezSistemica = Object.freeze({ carregar, run, versao: 1226 });
  setTimeout(agendar, 400);
})();
