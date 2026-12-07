/* v1361 — Cards Institucionais do Pulso (Sazonalidade BR/EUA estilo Research + Medo & Ganância Diário)
 * Gera PNG real via <canvas> no navegador com 1 toque para Baixar PNG ou Enviar direto para o Telegram.
 * Zero Supabase: consome apenas /v1/sentimento e /v1/macro?modo=sazonal|sazonal_us no Cloudflare Worker. */
;(function (w, d) {
  'use strict';
  if (!d || w.DiarioPulsoCards) return;

  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const EVENTOS = [
    { id: 'atual', label: 'Mês atual', mes: null, tag: '📊 Sazonalidade' },
    { id: 'rally_fim_ano', label: '🎄 Rally de Fim de Ano (Dez)', mes: 12, tag: '🎄 Rally de Fim de Ano' },
    { id: 'efeito_janeiro', label: '🎆 Efeito Janeiro (Jan)', mes: 1, tag: '🎆 Efeito Janeiro' },
    { id: 'sell_in_may', label: '📉 Sell in May (Mai)', mes: 5, tag: '📉 Sell in May' },
    { id: 'outubro_volatil', label: '⚡ Outubro Volátil (Out)', mes: 10, tag: '⚡ Outubro Volátil' },
  ];

  const fmtPct = (v, sinal = true) => {
    if (v == null || !Number.isFinite(Number(v))) return '—';
    const n = Number(v), abs = Math.abs(n).toFixed(2).replace('.', ',');
    return !sinal ? `${abs}%` : `${n > 0 ? '+' : n < 0 ? '−' : ''}${abs}%`;
  };
  const corSent = (v) => (v == null ? '#64748B' : v < 25 ? '#DC2626' : v < 45 ? '#F59E0B' : v <= 55 ? '#EAB308' : v <= 75 ? '#22C55E' : '#15803D');
  const rotSent = (v) => (v == null ? 'Indisponível' : v < 25 ? 'Medo Extremo' : v < 45 ? 'Medo' : v <= 55 ? 'Neutro' : v <= 75 ? 'Ganância' : 'Ganância Extrema');

  function statsSerie(pts) {
    const ok = (pts || []).filter((p) => Number.isFinite(p?.ano) && Number.isFinite(p?.val)).sort((a, b) => a.ano - b.ano);
    if (!ok.length) return null;
    const vs = ok.map((p) => p.val), n = vs.length;
    const media = vs.reduce((a, b) => a + b, 0) / n;
    const ord = [...vs].sort((a, b) => a - b), m = n >> 1;
    const mediana = n % 2 ? ord[m] : (ord[m - 1] + ord[m]) / 2;
    const pos = vs.filter((x) => x > 0).length, neg = n - pos;
    const desvio = Math.sqrt(vs.reduce((acc, x) => acc + (x - media) ** 2, 0) / (n > 1 ? n - 1 : 1));
    let melhor = ok[0], pior = ok[0];
    for (const p of ok) { if (p.val > melhor.val) melhor = p; if (p.val < pior.val) pior = p; }
    return { pontos: ok, n, media, mediana, pos, neg, pctPos: (pos / n) * 100, desvio, melhor, pior, ultimo: ok[n - 1] };
  }

  function roundRect(ctx, x, y, w0, h0, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w0, y, x + w0, y + h0, r); ctx.arcTo(x + w0, y + h0, x, y + h0, r);
    ctx.arcTo(x, y + h0, x, y, r); ctx.arcTo(x, y, x + w0, y, r); ctx.closePath();
  }

  function desenharCardSazonal({ mercado, titulo, stats, tag, fonte }) {
    const cv = d.createElement('canvas');
    cv.width = 1200; cv.height = 760;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, 1200, 760);

    // Topo: selo + marca
    roundRect(ctx, 40, 28, 360, 32, 16);
    ctx.fillStyle = '#F1F5F9'; ctx.fill(); ctx.strokeStyle = '#CBD5E1'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#1E293B'; ctx.font = '700 13px system-ui,-apple-system,sans-serif';
    ctx.fillText(`${mercado === 'US' ? '🇺🇸 S&P 500 · EUA' : '🇧🇷 IBOVESPA · BRASIL'} · ${tag}`, 56, 49);
    ctx.fillStyle = '#92400E'; ctx.textAlign = 'right'; ctx.font = '700 13px system-ui,-apple-system,sans-serif';
    ctx.fillText('DIÁRIO DE TRADER', 1160, 49); ctx.textAlign = 'left';

    // 4 KPI boxes
    roundRect(ctx, 40, 74, 1120, 96, 12);
    ctx.fillStyle = '#F8FAFC'; ctx.fill(); ctx.strokeStyle = '#E2E8F0'; ctx.stroke();
    const kpis = [
      ['RETORNO MÉDIO', fmtPct(stats.media), stats.media >= 0 ? '#166534' : '#991B1B'],
      ['MEDIANA', fmtPct(stats.mediana), stats.mediana >= 0 ? '#166534' : '#991B1B'],
      ['MESES POSITIVOS', `${stats.pctPos.toFixed(1).replace('.', ',')}%`, '#0F172A'],
      ['DESVIO-PADRÃO', fmtPct(stats.desvio, false), '#0F172A'],
    ];
    kpis.forEach(([lbl, val, cor], i) => {
      const kx = 40 + i * 280;
      if (i > 0) { ctx.beginPath(); ctx.moveTo(kx, 74); ctx.lineTo(kx, 170); ctx.strokeStyle = '#E2E8F0'; ctx.stroke(); }
      ctx.fillStyle = '#64748B'; ctx.font = '700 12px system-ui,-apple-system,sans-serif'; ctx.fillText(lbl, kx + 20, 102);
      ctx.fillStyle = cor; ctx.font = '800 32px system-ui,-apple-system,sans-serif'; ctx.fillText(val, kx + 20, 146);
    });

    // Faixa resumo altas/quedas + Melhor + Pior
    ctx.font = '700 15px system-ui,-apple-system,sans-serif';
    ctx.fillStyle = '#0F172A'; ctx.fillText(`${stats.pos} altas / ${stats.neg} quedas (${stats.n} anos)`, 42, 200);
    ctx.fillStyle = '#15803D'; ctx.textAlign = 'center';
    ctx.fillText(`Melhor: ${stats.melhor.ano} (${fmtPct(stats.melhor.val)})`, 600, 200);
    ctx.fillStyle = '#B91C1C'; ctx.textAlign = 'right';
    ctx.fillText(`Pior: ${stats.pior.ano} (${fmtPct(stats.pior.val)})`, 1158, 200);
    ctx.textAlign = 'left';
    ctx.beginPath(); ctx.moveTo(40, 214); ctx.lineTo(1160, 214); ctx.strokeStyle = '#E2E8F0'; ctx.stroke();

    // Título gráfico + legenda média
    ctx.fillStyle = '#0F172A'; ctx.font = '800 21px system-ui,-apple-system,sans-serif';
    ctx.fillText(titulo, 40, 250);
    ctx.textAlign = 'right'; ctx.fillStyle = '#1D4ED8'; ctx.font = '700 14px system-ui,-apple-system,sans-serif';
    ctx.fillText(`----  Média ${fmtPct(stats.media)}`, 1160, 250); ctx.textAlign = 'left';

    // Área do gráfico
    const PL = 92, PR = 1160, PT = 292, PB = 668;
    const pts = stats.pontos;
    const maxAbs = Math.max(10, ...pts.map((p) => Math.abs(p.val)));
    const yMax = Math.ceil((maxAbs * 1.18) / 5) * 5, yMin = -yMax;
    const yOf = (v) => PT + ((yMax - v) / (yMax - yMin)) * (PB - PT);
    const yZero = yOf(0), yMed = yOf(stats.media);
    const step = yMax <= 15 ? 5 : yMax <= 30 ? 10 : 15;

    for (let v = -yMax; v <= yMax; v += step) {
      const y = yOf(v);
      ctx.beginPath(); ctx.moveTo(PL, y); ctx.lineTo(PR, y);
      ctx.strokeStyle = v === 0 ? '#94A3B8' : '#E2E8F0'; ctx.lineWidth = v === 0 ? 1.5 : 1; ctx.stroke();
      ctx.fillStyle = '#64748B'; ctx.textAlign = 'right'; ctx.font = '500 13px system-ui,-apple-system,sans-serif';
      ctx.fillText(`${v}%`, PL - 12, y + 4);
    }

    const slot = (PR - PL) / Math.max(1, pts.length);
    const barW = Math.max(10, Math.min(28, slot * 0.68));
    ctx.textAlign = 'center';
    pts.forEach((p, i) => {
      const cx = PL + slot * i + slot / 2, x = cx - barW / 2, yv = yOf(p.val);
      const yTop = p.val >= 0 ? yv : yZero, bh = Math.max(2, Math.abs(yv - yZero));
      const fill = p.val >= 0 ? '#2E8B57' : '#B9382C';
      ctx.fillStyle = fill;
      roundRect(ctx, x, yTop, barW, bh, 2.5); ctx.fill();
      ctx.fillStyle = '#64748B'; ctx.font = '500 12px system-ui,-apple-system,sans-serif';
      ctx.fillText(String(p.ano).slice(-2), cx, PB + 20);
      if (p.ano === stats.melhor.ano || p.ano === stats.pior.ano || p.ano === stats.ultimo.ano) {
        ctx.fillStyle = fill; ctx.font = '700 12.5px system-ui,-apple-system,sans-serif';
        ctx.fillText(fmtPct(p.val), cx, p.val >= 0 ? yTop - 8 : yTop + bh + 15);
      }
    });

    // Linha tracejada da média
    ctx.save(); ctx.setLineDash([7, 5]); ctx.strokeStyle = '#1D4ED8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(PL, yMed); ctx.lineTo(PR, yMed); ctx.stroke(); ctx.restore();

    // Rodapé
    ctx.textAlign = 'left';
    ctx.beginPath(); ctx.moveTo(40, 712); ctx.lineTo(1160, 712); ctx.strokeStyle = '#E2E8F0'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#64748B'; ctx.font = '500 12.5px system-ui,-apple-system,sans-serif';
    ctx.fillText(fonte, 40, 736);
    ctx.textAlign = 'right';
    ctx.fillText(`Anos: ${pts[0].ano}–${pts[pts.length - 1].ano} · Passado não garante resultado futuro.`, 1160, 736);
    return cv.toDataURL('image/png');
  }

  function desenharCardMedoGanancia(snt) {
    const cv = d.createElement('canvas');
    cv.width = 1200; cv.height = 760;
    const ctx = cv.getContext('2d');
    const grd = ctx.createRadialGradient(600, 0, 80, 600, 380, 900);
    grd.addColorStop(0, '#161F32'); grd.addColorStop(1, '#090D16');
    ctx.fillStyle = grd; ctx.fillRect(0, 0, 1200, 760);

    const hoje = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date());
    ctx.fillStyle = '#F8FAFC'; ctx.font = '800 30px system-ui,-apple-system,sans-serif';
    ctx.fillText('🌡️ Medo & Ganância · Termômetro Diário', 44, 68);
    ctx.fillStyle = '#94A3B8'; ctx.font = '500 15px system-ui,-apple-system,sans-serif';
    ctx.fillText(`Humor dos mercados de 0 (Medo Extremo) a 100 (Ganância Extrema) · ${hoje}`, 44, 98);
    ctx.textAlign = 'right'; ctx.fillStyle = '#FDE68A'; ctx.font = '700 13px system-ui,-apple-system,sans-serif';
    ctx.fillText('DIÁRIO DE TRADER · PULSO', 1156, 66); ctx.textAlign = 'left';

    const blocos = [
      { titulo: '🇧🇷 Bolsa Brasil (B3)', d: snt?.b3 },
      { titulo: '🇺🇸 Bolsa EUA (CNN)', d: snt?.eua },
      { titulo: '₿ Cripto (Global)', d: snt?.cripto },
    ];
    const segs = [[0, 0.25, '#DC2626'], [0.25, 0.45, '#F59E0B'], [0.45, 0.55, '#EAB308'], [0.55, 0.75, '#22C55E'], [0.75, 1, '#15803D']];

    blocos.forEach((b, i) => {
      const cx0 = 44 + i * 378, cy0 = 134, cw = 356, ch = 436;
      roundRect(ctx, cx0, cy0, cw, ch, 20);
      ctx.fillStyle = 'rgba(22,30,46,.92)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.11)'; ctx.lineWidth = 1.5; ctx.stroke();

      ctx.textAlign = 'center'; ctx.fillStyle = '#E2E8F0'; ctx.font = '700 18px system-ui,-apple-system,sans-serif';
      ctx.fillText(b.titulo, cx0 + cw / 2, cy0 + 42);

      const gx = cx0 + cw / 2, gy = cy0 + 216, gr = 104;
      segs.forEach(([a, z, cor]) => {
        ctx.beginPath(); ctx.arc(gx, gy, gr, Math.PI + a * Math.PI, Math.PI + z * Math.PI);
        ctx.strokeStyle = cor; ctx.lineWidth = 20; ctx.lineCap = 'butt'; ctx.stroke();
      });

      const v = b.d?.valor != null && Number.isFinite(Number(b.d.valor)) ? Math.max(0, Math.min(100, Number(b.d.valor))) : null;
      const ang = Math.PI + (v == null ? 0.5 : v / 100) * Math.PI;
      ctx.beginPath(); ctx.arc(gx + gr * Math.cos(ang), gy + gr * Math.sin(ang), 12, 0, Math.PI * 2);
      ctx.fillStyle = '#0F172A'; ctx.fill(); ctx.strokeStyle = corSent(v); ctx.lineWidth = 5; ctx.stroke();

      ctx.fillStyle = '#F8FAFC'; ctx.font = '800 52px system-ui,-apple-system,sans-serif';
      ctx.fillText(v == null ? '—' : String(Math.round(v)), gx, gy - 14);
      ctx.fillStyle = corSent(v); ctx.font = '800 20px system-ui,-apple-system,sans-serif';
      ctx.fillText(b.d?.rotulo || rotSent(v), gx, cy0 + 280);

      ctx.beginPath(); ctx.moveTo(cx0 + 24, cy0 + 312); ctx.lineTo(cx0 + cw - 24, cy0 + 312);
      ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 1; ctx.stroke();

      [['ONTEM', b.d?.ontem], ['1 SEM', b.d?.semana], ['1 MÊS', b.d?.mes]].forEach(([lbl, val], j) => {
        const mx = cx0 + 62 + j * 116;
        ctx.fillStyle = '#94A3B8'; ctx.font = '700 11px system-ui,-apple-system,sans-serif'; ctx.fillText(lbl, mx, cy0 + 344);
        ctx.fillStyle = '#F8FAFC'; ctx.font = '700 17px system-ui,-apple-system,sans-serif'; ctx.fillText(val == null ? '—' : String(val), mx, cy0 + 372);
      });
    });

    const vals = blocos.map((b) => b.d?.valor).filter((x) => Number.isFinite(Number(x))).map(Number);
    const media = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
    const leitura = media == null ? 'Dados em atualização.'
      : media < 25 ? 'Medo extremo — volatilidade alta; aguarde confirmação técnica e reduza a mão.'
      : media < 45 ? 'Postura defensiva — priorize stops bem definidos e seletividade nas entradas.'
      : media <= 55 ? 'Sentimento neutro — foco total em preço, fluxo e plano operacional.'
      : media <= 75 ? 'Ganância construtiva — tendência favorável, evite perseguir rompimentos esticados.'
      : 'Euforia (ganância extrema) — proteja lucros e não aumente posição no topo.';

    roundRect(ctx, 44, 598, 1112, 86, 14);
    ctx.fillStyle = 'rgba(245,158,11,.1)'; ctx.fill();
    ctx.strokeStyle = 'rgba(245,158,11,.36)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.textAlign = 'left'; ctx.fillStyle = '#FEF3C7'; ctx.font = '700 16px system-ui,-apple-system,sans-serif';
    ctx.fillText(`Leitura do dia${media != null ? ` (média ${media}/100 · ${rotSent(media)})` : ''}: ${leitura}`, 66, 648);

    ctx.fillStyle = '#64748B'; ctx.font = '500 12.5px system-ui,-apple-system,sans-serif';
    ctx.fillText('Fontes: B3 (índice próprio Diário de Trader) · EUA (CNN Fear & Greed) · Cripto (Alternative.me)', 44, 728);
    ctx.textAlign = 'right'; ctx.fillText('Uso informativo · Não constitui recomendação', 1156, 728);
    return cv.toDataURL('image/png');
  }

  async function abrirCard(tipo, eventoId = 'atual') {
    const pub = w.DiarioPublico;
    if (!pub?.get) { alert('Fonte pública Cloudflare indisponível neste momento.'); return; }
    let dataUrl = '', caption = '', filename = 'pulso-card.png', tituloMod = 'Card do Pulso';
    try {
      if (tipo === 'medo') {
        const snt = await pub.get('/v1/sentimento', { ttl: 15 * 6e4 });
        dataUrl = desenharCardMedoGanancia(snt);
        tituloMod = 'Card Medo & Ganância Diário';
        filename = 'medo-ganancia-pulso.png';
        caption = [
          '🌡️ <b>Medo &amp; Ganância · Pulso do Mercado</b>',
          snt?.b3?.valor != null ? `🇧🇷 B3: <b>${Math.round(snt.b3.valor)}</b> (${snt.b3.rotulo || rotSent(snt.b3.valor)})` : '',
          snt?.eua?.valor != null ? `🇺🇸 EUA: <b>${Math.round(snt.eua.valor)}</b> (${snt.eua.rotulo || rotSent(snt.eua.valor)})` : '',
          snt?.cripto?.valor != null ? `₿ Cripto: <b>${Math.round(snt.cripto.valor)}</b> (${snt.cripto.rotulo || rotSent(snt.cripto.valor)})` : '',
        ].filter(Boolean).join('\n');
      } else {
        const mk = tipo === 'saz_us' ? 'US' : 'BR';
        const ev = EVENTOS.find((e) => e.id === eventoId) || EVENTOS[0];
        const mesNum = ev.mes || (new Date().getMonth() + 1);
        const dados = await pub.get(`/v1/macro?modo=${mk === 'US' ? 'sazonal_us' : 'sazonal'}`, { ttl: 36e5 });
        const matriz = Array.isArray(dados?.mes?.matriz) ? dados.mes.matriz : [];
        const pts = matriz.map((r) => ({ ano: Number(r.ano), val: Number(r.m?.[mesNum - 1]) })).filter((p) => Number.isFinite(p.ano) && Number.isFinite(p.val));
        const stats = statsSerie(pts);
        if (!stats) { alert('Série sazonal indisponível agora. Tente novamente em instantes.'); return; }
        const nomeAtivo = mk === 'US' ? 'S&P 500' : 'Ibovespa';
        const titulo = ev.mes ? `${ev.label.replace(/^[^\wÀ-ÿ]+\s*/, '')} · ${nomeAtivo}` : `Retorno de ${MESES[mesNum - 1]}, ano a ano · ${nomeAtivo}`;
        dataUrl = desenharCardSazonal({
          mercado: mk,
          titulo,
          stats,
          tag: ev.tag,
          fonte: mk === 'US' ? 'Fonte: Yahoo Finance (S&P 500 · fechamento ajustado em USD).' : 'Fonte: B3 / Yahoo Finance (Ibovespa · fechamento ajustado em reais).',
        });
        tituloMod = titulo;
        filename = `sazonalidade-${mk.toLowerCase()}-m${mesNum}.png`;
        caption = `${mk === 'US' ? '🇺🇸' : '🇧🇷'} <b>${titulo}</b>\nMédia: <b>${fmtPct(stats.media)}</b> · Mediana: <b>${fmtPct(stats.mediana)}</b> · Positivos: <b>${stats.pctPos.toFixed(1).replace('.', ',')}%</b> (${stats.pos} altas / ${stats.neg} quedas)\nMelhor: <b>${stats.melhor.ano} (${fmtPct(stats.melhor.val)})</b> · Pior: <b>${stats.pior.ano} (${fmtPct(stats.pior.val)})</b>`;
      }
      mostrarModal({ dataUrl, caption, filename, tituloMod, tipo, eventoId });
    } catch (err) {
      alert('Não foi possível gerar o card agora: ' + (err?.message || err));
    }
  }

  function mostrarModal({ dataUrl, caption, filename, tituloMod, tipo, eventoId }) {
    d.getElementById('dt1361-modal')?.remove();
    const wrap = d.createElement('div');
    wrap.id = 'dt1361-modal';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:9600;background:rgba(4,7,13,.82);backdrop-filter:blur(8px);display:grid;place-items:center;padding:16px';
    const selHtml = tipo !== 'medo'
      ? `<select id="dt1361-ev" style="padding:7px 10px;border-radius:10px;background:#0F172A;color:#F8FAFC;border:1px solid rgba(255,255,255,.16);font-size:12.5px">${EVENTOS.map((e) => `<option value="${e.id}"${e.id === eventoId ? ' selected' : ''}>${e.label}</option>`).join('')}</select>`
      : '';
    wrap.innerHTML = `<div style="width:min(760px,100%);max-height:92vh;overflow:auto;background:linear-gradient(180deg,#161E2E,#0C111C);border:1px solid rgba(255,255,255,.12);border-radius:18px;padding:16px;color:#F8FAFC;box-shadow:0 24px 60px rgba(0,0,0,.6)">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;flex-wrap:wrap">
        <b style="font-size:15px">${tituloMod}</b>
        <div style="display:flex;gap:8px;align-items:center">${selHtml}<button type="button" id="dt1361-x" class="btn s" style="min-height:34px;padding:4px 10px">✕</button></div>
      </div>
      <img src="${dataUrl}" alt="${tituloMod}" style="width:100%;height:auto;border-radius:12px;border:1px solid rgba(255,255,255,.1);display:block"/>
      <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;align-items:center">
        <a href="${dataUrl}" download="${filename}" class="btn s" style="text-decoration:none">⬇ Baixar PNG</a>
        <button type="button" id="dt1361-tg" class="btn" style="background:rgba(245,158,11,.18);border:1px solid rgba(245,158,11,.55);color:#FDE68A">✈ Enviar p/ Telegram</button>
        <span id="dt1361-st" style="font-size:12px;color:#94A3B8"></span>
      </div>
    </div>`;
    d.body.appendChild(wrap);
    wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.id === 'dt1361-x') wrap.remove(); });
    wrap.querySelector('#dt1361-ev')?.addEventListener('change', (e) => { wrap.remove(); void abrirCard(tipo, e.target.value); });
    wrap.querySelector('#dt1361-tg')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget, st = wrap.querySelector('#dt1361-st');
      if (!w.DiarioTelegram?.enviar) { st.textContent = 'Configure o Telegram em Conta → Alertas.'; return; }
      btn.disabled = true; st.textContent = 'Enviando card PNG…';
      try {
        await w.DiarioTelegram.enviar({ tipo: 'pulso_card', fotoBase64: dataUrl, caption, somenteFoto: true });
        st.style.color = '#34D399'; st.textContent = '✓ Card enviado no Telegram!';
      } catch (err) {
        st.style.color = '#F87171'; st.textContent = err?.message || 'Erro ao enviar.';
      } finally { btn.disabled = false; }
    });
  }

  function montarBarra() {
    const app = d.querySelector('#app:not(.v503-fantasma)');
    const alvo = app?.querySelector('.sw9hd, #sntbox');
    if (!alvo || app.querySelector('#dt1361-pulso-bar')) return;
    const bar = d.createElement('div');
    bar.id = 'dt1361-pulso-bar';
    bar.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 10px;padding:8px 10px;border-radius:14px;background:rgba(245,158,11,.08);border:1px solid rgba(245,158,11,.25);align-items:center';
    bar.innerHTML = `<span style="font-size:11.5px;font-weight:700;color:#FDE68A;margin-right:4px">✈ Cards p/ Telegram:</span>
      <button type="button" class="btn s" data-p1361="saz_br" style="min-height:32px;padding:4px 10px;font-size:12px">📊 Sazonalidade BR</button>
      <button type="button" class="btn s" data-p1361="saz_us" style="min-height:32px;padding:4px 10px;font-size:12px">🇺🇸 Sazonalidade EUA</button>
      <button type="button" class="btn s" data-p1361="medo" style="min-height:32px;padding:4px 10px;font-size:12px">🌡️ Medo &amp; Ganância</button>`;
    alvo.insertAdjacentElement('afterend', bar);
  }

  d.addEventListener('click', (e) => {
    const bt = e.target?.closest?.('[data-p1361]');
    if (!bt) return;
    void abrirCard(bt.dataset.p1361, 'atual');
  });
  d.addEventListener('diario:render', () => requestAnimationFrame(montarBarra));
  if (d.readyState !== 'loading') requestAnimationFrame(montarBarra);

  w.DiarioPulsoCards = Object.freeze({ abrirCard, desenharCardSazonal, desenharCardMedoGanancia, EVENTOS });
})(window, document);
