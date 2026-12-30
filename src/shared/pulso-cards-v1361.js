/* v1362 — Cards Editoriais & Institucionais do Pulso e Agenda
 * 1) Sazonalidade BR (Ibovespa) e EUA (S&P 500) estilo Research + Eventos Famosos
 * 2) Medo & Ganância Diário (B3 · EUA · Cripto)
 * 3) Calendário Macro da Semana em formato Folha de Jornal (Seg–Sex + Super Quarta)
 * 4) Expectativas IPCA (Boletim Focus · Banco Central Olinda) estilo Terminal Bloomberg
 * Download nativo iPhone (Share Sheet) + Desktop (Blob) + Envio direto p/ Telegram em 1 toque. */
;(function (w, d) {
  'use strict';
  if (!d || w.DiarioPulsoCards) return;

  const WORKER_BASE = 'https://diario-trader.lucianosilva43567.workers.dev';
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const MESES_CURTO = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
  const DIAS_SEM = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const PAIS_ROT = { BR: 'Brasil', US: 'EUA', EU: 'Z. Euro', CN: 'China' };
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

  async function lerPublico(path, ttl = 900000) {
    if (w.DiarioPublico?.get) {
      try { return await w.DiarioPublico.get(path, { ttl }); } catch (_) { /* fallback fetch direto */ }
    }
    const r = await fetch(WORKER_BASE + path, { method: 'GET', mode: 'cors', credentials: 'omit' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  }

  function extrairSerieMes(dados, mesNum, maxAnos = 30) {
    const idx = Math.max(0, Math.min(11, (Number(mesNum) || 1) - 1));
    const pts = [];
    if (Array.isArray(dados?.mes?.matriz)) {
      for (const r of dados.mes.matriz) {
        const val = r?.m?.[idx];
        if (r?.ano && val != null && Number.isFinite(Number(val))) pts.push({ ano: Number(r.ano), val: Number(val) });
      }
    } else if (Array.isArray(dados?.ativos)) {
      const spx = dados.ativos.find((a) => a?.k === 'spx') || dados.ativos[0];
      const obs = spx?.mensal?.[idx]?.observacoes;
      if (Array.isArray(obs)) {
        for (const o of obs) {
          if (o?.ano != null && o?.valor != null && Number.isFinite(Number(o.valor))) pts.push({ ano: Number(o.ano), val: Number(o.valor) });
        }
      }
    }
    pts.sort((a, b) => a.ano - b.ano);
    return maxAnos && pts.length > maxAnos ? pts.slice(-maxAnos) : pts;
  }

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
    const cv = d.createElement('canvas'); cv.width = 1200; cv.height = 760;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, 1200, 760);

    roundRect(ctx, 40, 28, 390, 32, 16);
    ctx.fillStyle = '#F1F5F9'; ctx.fill(); ctx.strokeStyle = '#CBD5E1'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#1E293B'; ctx.font = '700 13px system-ui,-apple-system,sans-serif';
    ctx.fillText(`${mercado === 'US' ? '🇺🇸 S&P 500 · EUA' : '🇧🇷 IBOVESPA · BRASIL'} · ${tag}`, 56, 49);
    ctx.fillStyle = '#92400E'; ctx.textAlign = 'right'; ctx.fillText('DIÁRIO DE TRADER', 1160, 49); ctx.textAlign = 'left';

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

    ctx.font = '700 15px system-ui,-apple-system,sans-serif';
    ctx.fillStyle = '#0F172A'; ctx.fillText(`${stats.pos} altas / ${stats.neg} quedas (${stats.n} anos)`, 42, 200);
    ctx.fillStyle = '#15803D'; ctx.textAlign = 'center'; ctx.fillText(`Melhor: ${stats.melhor.ano} (${fmtPct(stats.melhor.val)})`, 600, 200);
    ctx.fillStyle = '#B91C1C'; ctx.textAlign = 'right'; ctx.fillText(`Pior: ${stats.pior.ano} (${fmtPct(stats.pior.val)})`, 1158, 200);
    ctx.textAlign = 'left';
    ctx.beginPath(); ctx.moveTo(40, 214); ctx.lineTo(1160, 214); ctx.strokeStyle = '#E2E8F0'; ctx.stroke();

    ctx.fillStyle = '#0F172A'; ctx.font = '800 21px system-ui,-apple-system,sans-serif'; ctx.fillText(titulo, 40, 250);
    ctx.textAlign = 'right'; ctx.fillStyle = '#1D4ED8'; ctx.font = '700 14px system-ui,-apple-system,sans-serif';
    ctx.fillText(`----  Média ${fmtPct(stats.media)}`, 1160, 250); ctx.textAlign = 'left';

    const PL = 92, PR = 1160, PT = 292, PB = 668, pts = stats.pontos;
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

    const slot = (PR - PL) / Math.max(1, pts.length), barW = Math.max(10, Math.min(28, slot * 0.68));
    ctx.textAlign = 'center';
    pts.forEach((p, i) => {
      const cx = PL + slot * i + slot / 2, x = cx - barW / 2, yv = yOf(p.val);
      const yTop = p.val >= 0 ? yv : yZero, bh = Math.max(2, Math.abs(yv - yZero));
      const fill = p.val >= 0 ? '#2E8B57' : '#B9382C';
      ctx.fillStyle = fill; roundRect(ctx, x, yTop, barW, bh, 2.5); ctx.fill();
      ctx.fillStyle = '#64748B'; ctx.font = '500 12px system-ui,-apple-system,sans-serif'; ctx.fillText(String(p.ano).slice(-2), cx, PB + 20);
      if (p.ano === stats.melhor.ano || p.ano === stats.pior.ano || p.ano === stats.ultimo.ano) {
        ctx.fillStyle = fill; ctx.font = '700 12.5px system-ui,-apple-system,sans-serif';
        ctx.fillText(fmtPct(p.val), cx, p.val >= 0 ? yTop - 8 : yTop + bh + 15);
      }
    });

    ctx.save(); ctx.setLineDash([7, 5]); ctx.strokeStyle = '#1D4ED8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(PL, yMed); ctx.lineTo(PR, yMed); ctx.stroke(); ctx.restore();

    ctx.textAlign = 'left'; ctx.beginPath(); ctx.moveTo(40, 712); ctx.lineTo(1160, 712); ctx.strokeStyle = '#E2E8F0'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#64748B'; ctx.font = '500 12.5px system-ui,-apple-system,sans-serif'; ctx.fillText(fonte, 40, 736);
    ctx.textAlign = 'right'; ctx.fillText(`Anos: ${pts[0].ano}–${pts[pts.length - 1].ano} · Passado não garante resultado futuro.`, 1160, 736);
    return cv.toDataURL('image/png');
  }

  function desenharCardMedoGanancia(snt) {
    const cv = d.createElement('canvas'); cv.width = 1200; cv.height = 760;
    const ctx = cv.getContext('2d');
    const grd = ctx.createRadialGradient(600, 0, 80, 600, 380, 900);
    grd.addColorStop(0, '#161F32'); grd.addColorStop(1, '#090D16');
    ctx.fillStyle = grd; ctx.fillRect(0, 0, 1200, 760);

    const hoje = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date());
    ctx.fillStyle = '#F8FAFC'; ctx.font = '800 30px system-ui,-apple-system,sans-serif'; ctx.fillText('🌡️ Medo & Ganância · Termômetro Diário', 44, 68);
    ctx.fillStyle = '#94A3B8'; ctx.font = '500 15px system-ui,-apple-system,sans-serif'; ctx.fillText(`Humor dos mercados de 0 (Medo Extremo) a 100 (Ganância Extrema) · ${hoje}`, 44, 98);
    ctx.textAlign = 'right'; ctx.fillStyle = '#FDE68A'; ctx.font = '700 13px system-ui,-apple-system,sans-serif'; ctx.fillText('DIÁRIO DE TRADER · PULSO', 1156, 66); ctx.textAlign = 'left';

    const blocos = [{ titulo: '🇧🇷 Bolsa Brasil (B3)', d: snt?.b3 }, { titulo: '🇺🇸 Bolsa EUA (CNN)', d: snt?.eua }, { titulo: '₿ Cripto (Global)', d: snt?.cripto }];
    const segs = [[0, 0.25, '#DC2626'], [0.25, 0.45, '#F59E0B'], [0.45, 0.55, '#EAB308'], [0.55, 0.75, '#22C55E'], [0.75, 1, '#15803D']];

    blocos.forEach((b, i) => {
      const cx0 = 44 + i * 378, cy0 = 134, cw = 356, ch = 436;
      roundRect(ctx, cx0, cy0, cw, ch, 20);
      ctx.fillStyle = 'rgba(22,30,46,.92)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.11)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.textAlign = 'center'; ctx.fillStyle = '#E2E8F0'; ctx.font = '700 18px system-ui,-apple-system,sans-serif'; ctx.fillText(b.titulo, cx0 + cw / 2, cy0 + 42);
      const gx = cx0 + cw / 2, gy = cy0 + 216, gr = 104;
      segs.forEach(([a, z, cor]) => { ctx.beginPath(); ctx.arc(gx, gy, gr, Math.PI + a * Math.PI, Math.PI + z * Math.PI); ctx.strokeStyle = cor; ctx.lineWidth = 20; ctx.stroke(); });
      const v = b.d?.valor != null && Number.isFinite(Number(b.d.valor)) ? Math.max(0, Math.min(100, Number(b.d.valor))) : null;
      const ang = Math.PI + (v == null ? 0.5 : v / 100) * Math.PI;
      ctx.beginPath(); ctx.arc(gx + gr * Math.cos(ang), gy + gr * Math.sin(ang), 12, 0, Math.PI * 2);
      ctx.fillStyle = '#0F172A'; ctx.fill(); ctx.strokeStyle = corSent(v); ctx.lineWidth = 5; ctx.stroke();
      ctx.fillStyle = '#F8FAFC'; ctx.font = '800 52px system-ui,-apple-system,sans-serif'; ctx.fillText(v == null ? '—' : String(Math.round(v)), gx, gy - 14);
      ctx.fillStyle = corSent(v); ctx.font = '800 20px system-ui,-apple-system,sans-serif'; ctx.fillText(b.d?.rotulo || rotSent(v), gx, cy0 + 280);
      ctx.beginPath(); ctx.moveTo(cx0 + 24, cy0 + 312); ctx.lineTo(cx0 + cw - 24, cy0 + 312); ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 1; ctx.stroke();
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
    roundRect(ctx, 44, 598, 1112, 86, 14); ctx.fillStyle = 'rgba(245,158,11,.1)'; ctx.fill(); ctx.strokeStyle = 'rgba(245,158,11,.36)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.textAlign = 'left'; ctx.fillStyle = '#FEF3C7'; ctx.font = '700 16px system-ui,-apple-system,sans-serif';
    ctx.fillText(`Leitura do dia${media != null ? ` (média ${media}/100 · ${rotSent(media)})` : ''}: ${leitura}`, 66, 648);
    ctx.fillStyle = '#64748B'; ctx.font = '500 12.5px system-ui,-apple-system,sans-serif'; ctx.fillText('Fontes: B3 (índice próprio Diário de Trader) · EUA (CNN Fear & Greed) · Cripto (Alternative.me)', 44, 728);
    return cv.toDataURL('image/png');
  }

  function desenharCalendarioJornal(agenda) {
    const cv = d.createElement('canvas'); cv.width = 1200; cv.height = 860;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#FAF8F4'; ctx.fillRect(0, 0, 1200, 860);

    const ruidoRe = /\bMBA\b|Baker Hughes|EIA (?:Cushing|Heating|Distillate|Gasoline|Ethanol|Product|Refinery|Crude Oil Exports)|Interest Rate Projection|Reserve Balances|3-Month Bill|6-Month Bill|4-Week Bill|8-Week Bill|52-Week Bill|CPI-W\b|Consumer Price Index\b|s\.a\.\b/i;
    const macroTopRe = /\b(payroll|cpi|ipca|pce|pib|gdp|igp-?di|igp-?m|ibc-?br|relat[oó]rio focus|fomc|copom|selic|taxa de juros|decis[aã]o de juros|interest rate|bce|ecb|infla[cç][aã]o)\b/i;
    const limparTit = (t, codP) => t
      .replace(/^N[úu]cleo da infla[cç][aã]o\s*\(CPI\)\s*/i, 'Núcleo CPI ')
      .replace(/^Infla[cç][aã]o ao consumidor\s*\(CPI\)\s*/i, codP === 'BR' ? 'IPCA ' : 'CPI ')
      .replace(/^IPCA\s+Infla[cç][aã]o ao consumidor.*/i, 'IPCA (Brasil)')
      .replace(/^Infla[cç][aã]o ao produtor\s*\(PPI\)\s*/i, 'PPI ')
      .replace(/^IBC-Br\s*\(pr[ée]via do PIB\)/i, 'IBC-Br (Prévia PIB)')
      .replace(/\s+/g, ' ').trim();
    const famKey = (t) => t.toLowerCase()
      .replace(/\b(mensal|anual|tri\/tri|mom|yoy|qoq|3rd est|2nd est|final|pr[ée]via|prelim|s\.a\.|sa|nsa)\b/g, '')
      .replace(/[^a-z0-9]/g, '').slice(0, 14);
    const evs = (Array.isArray(agenda?.eventos) ? agenda.eventos : [])
      .filter((e) => e && e.em && PAIS_ROT[String(e.p || '').toUpperCase()])
      .map((e) => {
        const dt = new Date(e.em);
        const codP = String(e.p).toUpperCase();
        const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(dt);
        const hora = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false }).format(dt);
        const rawT = String(e.t || e.orig || '').replace(/^United States-|^Brazil-/i, '').trim();
        const rawOrig = String(e.orig || e.t || '').trim();
        const combo = `${rawT} ${rawOrig}`;
        // v1803: TJLP ("Long-Term Interest Rate") e atas não são decisão de juros; antes a TJLP de 31/12 saiu como Copom.
        const isProjOrRes = /projection|reserve balance|bill|auction|tjlp|\btlp\b|long[- ]term|mortgage|loan|minutes|\bata\b/i.test(combo);
        const isFed = codP === 'US' && !isProjOrRes && /(?:^|\b)(interest rate|fed\b.*(?:rate|juros|decis)|fomc|decis[aã]o de juros)\b/i.test(combo);
        const isCopom = codP === 'BR' && !isProjOrRes && /(decis[aã]o de juros|interest rate decision|copom|selic)/i.test(combo);
        const isBce = codP === 'EU' && !isProjOrRes && /(decis[aã]o de juros|interest rate|deposit facility|ecb|bce)/i.test(combo);
        const titulo = isFed ? 'Decisão de juros (Fed · FOMC)' : isCopom ? 'Decisão de juros (Copom · Selic)' : limparTit(rawT, codP).slice(0, 31);
        const impBase = Number(e.imp || 0);
        const imp = (isFed || isCopom || isBce) ? 2 : impBase;
        const val = e.proj != null && e.proj !== '' ? String(e.proj) : (e.ant != null && e.ant !== '' ? String(e.ant) : '—');
        // Rebaixa índices de nível puro de CPI/IPCA (ex.: 335,89 ou 7.706,59 sem %) quando já existem variações %
        const isNivelIdx = /\b(cpi|ipca|infla[cç][aã]o)\b/i.test(combo) && !/%/.test(val) && val !== '—';
        const peso = (isFed || isCopom) ? 100 : isBce ? 90 : (ruidoRe.test(combo) || isNivelIdx) ? 1 : (imp >= 1 ? 70 : 0) + (macroTopRe.test(combo) ? 35 : 0) + (codP === 'BR' || codP === 'US' ? 10 : 5);
        return { dia, hora, codP, pais: PAIS_ROT[codP], titulo, imp, peso, isFed, isCopom, fam: famKey(titulo), val };
      })
      .sort((a, b) => (a.dia + a.hora).localeCompare(b.dia + b.hora));

    const porDia = new Map();
    for (const e of evs) {
      const dow = new Date(`${e.dia}T12:00:00Z`).getUTCDay();
      if (dow === 0 || dow === 6) continue;
      if (!porDia.has(e.dia)) porDia.set(e.dia, []);
      porDia.get(e.dia).push(e);
    }
    const dias = [...porDia.keys()].sort().slice(0, 5);
    const cols = dias.map((iso) => {
      const dt = new Date(`${iso}T12:00:00Z`), lst = porDia.get(iso) || [];
      const ord = [...lst].sort((a, b) => (b.peso - a.peso) || a.hora.localeCompare(b.hora));
      const vistosTit = new Set(), contFam = new Map(), sel = [];
      for (const it of ord) {
        if (sel.length >= 8) break;
        const kTit = `${it.hora}|${it.codP}|${it.titulo.toLowerCase()}`;
        if (vistosTit.has(kTit)) continue;
        const kFam = `${it.hora}|${it.codP}|${it.fam}`;
        const limFam = it.imp >= 1 ? 2 : 1;
        if ((contFam.get(kFam) || 0) >= limFam) continue;
        vistosTit.add(kTit);
        contFam.set(kFam, (contFam.get(kFam) || 0) + 1);
        sel.push(it);
      }
      const top8 = sel.sort((a, b) => a.hora.localeCompare(b.hora));
      const fed = lst.find((x) => x.isFed) || null;
      const copom = lst.find((x) => x.isCopom) || null;
      return {
        nome: DIAS_SEM[dt.getUTCDay()], num: dt.getUTCDate(), mes: MESES_CURTO[dt.getUTCMonth()], ano: dt.getUTCFullYear(),
        sq: Boolean(fed && copom), fed, copom,
        itens: top8,
      };
    });

    const faixa = cols.length ? `${String(cols[0].num).padStart(2, '0')}${cols[0].mes !== cols[cols.length - 1].mes ? ' ' + cols[0].mes : ''}–${String(cols[cols.length - 1].num).padStart(2, '0')} ${cols[cols.length - 1].mes} ${cols[cols.length - 1].ano}` : 'SEMANA ATUAL';
    ctx.fillStyle = '#78716C'; ctx.font = '700 12px system-ui,sans-serif'; ctx.fillText(`AGENDA DA SEMANA · ${faixa}`, 40, 44);
    ctx.fillStyle = '#14171F'; ctx.font = '700 40px Georgia,serif'; ctx.fillText('Calendário macro', 40, 90);
    ctx.beginPath(); ctx.arc(1048, 82, 4.5, 0, Math.PI * 2); ctx.fillStyle = '#DC2626'; ctx.fill();
    ctx.fillStyle = '#57534E'; ctx.font = '600 13px system-ui,sans-serif'; ctx.fillText('alta relevância', 1060, 86);
    ctx.beginPath(); ctx.moveTo(40, 106); ctx.lineTo(1160, 106); ctx.strokeStyle = '#14171F'; ctx.lineWidth = 2; ctx.stroke();

    const colW = 1120 / Math.max(1, cols.length);
    cols.forEach((c, ci) => {
      const x0 = 40 + ci * colW;
      ctx.save();
      ctx.beginPath(); ctx.rect(x0 + 2, 116, colW - 4, 642); ctx.clip();
      if (c.sq) { roundRect(ctx, x0 + 2, 118, colW - 4, 636, 10); ctx.fillStyle = '#F5EBE6'; ctx.fill(); }
      if (ci > 0) { ctx.beginPath(); ctx.moveTo(x0, 118); ctx.lineTo(x0, 754); ctx.strokeStyle = '#E7E5E4'; ctx.lineWidth = 1; ctx.stroke(); }
      ctx.fillStyle = '#1C1917'; ctx.font = '800 17px system-ui,sans-serif'; ctx.fillText(c.nome, x0 + 14, 144);
      const nomeW = ctx.measureText(c.nome).width;
      ctx.fillStyle = '#78716C'; ctx.font = '600 14px system-ui,sans-serif'; ctx.fillText(String(c.num), x0 + 22 + nomeW, 144);
      ctx.beginPath(); ctx.moveTo(x0 + 14, 154); ctx.lineTo(x0 + colW - 14, 154); ctx.strokeStyle = '#D6D3D1'; ctx.stroke();
      let y = 176;
      if (c.sq) {
        roundRect(ctx, x0 + 14, y - 14, 118, 20, 4); ctx.fillStyle = '#C2410C'; ctx.fill();
        ctx.fillStyle = '#FFFFFF'; ctx.font = '800 10px system-ui,sans-serif'; ctx.fillText('★ SUPER QUARTA', x0 + 21, y);
        ctx.fillStyle = '#7C2D12'; ctx.font = 'italic 600 10.5px system-ui,sans-serif'; ctx.fillText('Fed + Copom no mesmo dia', x0 + 14, y + 18);
        y += 38;
      }
      c.itens.forEach((ev) => {
        if (y > 730) return;
        let tx = x0 + 14;
        if (ev.imp >= 1) { ctx.beginPath(); ctx.arc(tx + 4, y - 4, 3.5, 0, Math.PI * 2); ctx.fillStyle = '#DC2626'; ctx.fill(); tx += 12; }
        ctx.fillStyle = '#78716C'; ctx.font = '700 11.5px system-ui,sans-serif'; ctx.fillText(`${ev.hora} ${ev.pais}`, tx, y);
        ctx.textAlign = 'right'; ctx.fillStyle = ev.imp >= 1 ? '#B91C1C' : '#57534E'; ctx.fillText(ev.val, x0 + colW - 14, y); ctx.textAlign = 'left';
        ctx.fillStyle = ev.imp >= 1 ? '#0F172A' : '#292524'; ctx.font = `${ev.imp >= 1 ? '800' : '500'} 12.5px system-ui,sans-serif`;
        ctx.fillText(ev.titulo.slice(0, 31), x0 + 14, y + 17);
        y += 58;
      });
      ctx.restore();
    });

    const fedCol = cols.find((c) => c.fed), copomCol = cols.find((c) => c.copom);
    roundRect(ctx, 40, 774, 910, 58, 10); ctx.fillStyle = '#161A23'; ctx.fill();
    if (fedCol || copomCol) {
      ctx.fillStyle = '#E2E8F0'; ctx.font = 'italic 700 17px Georgia,serif'; ctx.fillText(fedCol && copomCol ? 'Super Quarta' : 'Juros da semana', 62, 809);
      const partes = [];
      if (fedCol) partes.push(`FED ${fedCol.fed.hora} (${fedCol.fed.val})`);
      if (copomCol) partes.push(`COPOM / SELIC ${copomCol.copom.hora} (${copomCol.copom.val})`);
      ctx.fillStyle = '#F59E0B'; ctx.font = '800 17px system-ui,sans-serif'; ctx.fillText(`${partes.join('  ·  ')}  ·  ${(fedCol || copomCol).nome.slice(0, 3)} ${(fedCol || copomCol).num}`, 225, 809);
    } else {
      ctx.fillStyle = '#E2E8F0'; ctx.font = 'italic 700 17px Georgia,serif'; ctx.fillText('Agenda macro', 62, 809);
      ctx.fillStyle = '#F59E0B'; ctx.font = '800 18px system-ui,sans-serif'; ctx.fillText(`${evs.length} indicadores monitorados (BR · EUA · Zona do Euro · China)`, 220, 809);
    }
    ctx.textAlign = 'right'; ctx.fillStyle = '#14171F'; ctx.font = '800 15px system-ui,sans-serif'; ctx.fillText('Diário de Trader', 1160, 798);
    ctx.fillStyle = '#57534E'; ctx.font = '500 13px system-ui,sans-serif'; ctx.fillText('consenso de mercado', 1160, 818);
    return cv.toDataURL('image/png');
  }

  function desenharFocusBloomberg(seriesPorAno) {
    const cv = d.createElement('canvas'); cv.width = 1200; cv.height = 740;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#070B12'; ctx.fillRect(0, 0, 1200, 740);
    const anos = Object.keys(seriesPorAno).sort(), cores = ['#EF4444', '#F8FAFC', '#84CC16'];
    const allPts = anos.flatMap((a) => seriesPorAno[a]);
    const allDates = [...new Set(allPts.map((p) => p.d))].sort();
    const vals = allPts.map((p) => p.v);
    const yMin = Math.floor((Math.min(...vals) - 0.3) * 2) / 2, yMax = Math.ceil((Math.max(...vals) + 0.3) * 2) / 2;
    const PL = 44, PR = 1084, PT = 96, PB = 638;
    const xOf = (i) => PL + (i / Math.max(1, allDates.length - 1)) * (PR - PL);
    const yOf = (v) => PT + ((yMax - v) / Math.max(0.5, yMax - yMin)) * (PB - PT);
    const dateIdx = new Map(allDates.map((d0, i) => [d0, i]));

    ctx.fillStyle = '#38BDF8'; ctx.font = '700 16px system-ui,sans-serif'; ctx.fillText('Brazil CPI IPCA Median Market Expectation YoY · Boletim Focus (BCB)', 40, 40);
    ctx.textAlign = 'right'; ctx.fillStyle = '#F59E0B'; ctx.font = '700 13px ui-monospace,monospace'; ctx.fillText('DIÁRIO DE TRADER TERMINAL', 1160, 40); ctx.textAlign = 'left';
    ctx.fillStyle = '#94A3B8'; ctx.font = '500 13px ui-monospace,monospace'; ctx.fillText(`Últimos 6 meses · Mediana das expectativas anuais (% a.a.) · ${anos.join(' / ')}`, 40, 64);

    ctx.save(); ctx.setLineDash([3, 4]); ctx.strokeStyle = 'rgba(148,163,184,.18)';
    for (let v = yMin; v <= yMax + 0.01; v += 0.5) {
      const y = yOf(v);
      ctx.beginPath(); ctx.moveTo(PL, y); ctx.lineTo(PR, y); ctx.stroke();
      ctx.fillStyle = '#94A3B8'; ctx.font = '500 13px ui-monospace,monospace'; ctx.fillText(v.toFixed(2), PR + 10, y + 4);
    }
    const seenM = new Set();
    allDates.forEach((d0, i) => {
      const ym = d0.slice(0, 7);
      if (!seenM.has(ym)) {
        seenM.add(ym); const x = xOf(i);
        ctx.beginPath(); ctx.moveTo(x, PT); ctx.lineTo(x, PB); ctx.stroke();
        ctx.textAlign = 'center'; ctx.fillStyle = '#94A3B8'; ctx.fillText(MESES_CURTO[Number(d0.slice(5, 7)) - 1], x, PB + 24); ctx.textAlign = 'left';
      }
    });
    ctx.restore();

    anos.forEach((ano, idx) => {
      const arr = seriesPorAno[ano] || []; if (!arr.length) return;
      const cor = cores[idx % cores.length];
      ctx.beginPath();
      arr.forEach((p, i) => { const x = xOf(dateIdx.get(p.d)), y = yOf(p.v); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
      ctx.strokeStyle = cor; ctx.lineWidth = 2.8; ctx.stroke();
      const ult = arr[arr.length - 1], ly = yOf(ult.v), lx = xOf(dateIdx.get(ult.d));
      ctx.fillStyle = cor; ctx.font = '800 18px system-ui,sans-serif'; ctx.fillText(ano, Math.max(PL + 30, lx - 70), ly - 10);
      roundRect(ctx, PR + 6, ly - 11, 64, 22, 4); ctx.fillStyle = cor; ctx.fill();
      ctx.textAlign = 'center'; ctx.fillStyle = idx === 1 ? '#0F172A' : '#FFFFFF'; ctx.font = '800 13px ui-monospace,monospace';
      ctx.fillText(ult.v.toFixed(2), PR + 38, ly + 4); ctx.textAlign = 'left';
    });

    ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(248,250,252,.85)'; ctx.font = '800 19px system-ui,sans-serif';
    ctx.fillText('BRAZIL MEDIAN INFLATION EXPECTATIONS', 580, PB - 34);
    ctx.textAlign = 'left'; ctx.fillStyle = '#64748B'; ctx.font = '500 12px ui-monospace,monospace';
    ctx.fillText('Fonte: Banco Central do Brasil (API Olinda · ExpectativasMercadoAnuais / IPCA)', 40, 712);
    return cv.toDataURL('image/png');
  }

  function desenharArcaboucoFiscal(dados) {
    const cv = d.createElement('canvas'); cv.width = 1200; cv.height = 1360;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, 1200, 1360);

    const rtn = dados?.rtn || {};
    const bcb = dados?.realidade_bcb || {};
    const focus = dados?.focus || {};
    const prop = dados?.proposta_2027 || null;
    const term = dados?.termometro_fiscal || null;
    const imp = dados?.impacto_mercado || null;
    const cens = Array.isArray(dados?.cenarios_futuros) ? dados.cenarios_futuros : [];
    const serie = Array.isArray(rtn.despesa_real_anual) ? rtn.despesa_real_anual : [];
    const placar = Array.isArray(dados?.placar) ? dados.placar : [];
    const ult = serie[serie.length - 1] || {};
    const ultComp = [...serie].reverse().find((x) => !x.parcial) || {};
    const teto = Number(dados?.metas?.despesa_teto_arcabouco ?? 2.5);
    const gatilho27 = Number(prop?.gatilho_despesa_real ?? 1.8);
    const anoAtual = String(ult.ano || new Date().getFullYear());
    const anoFim = String((ult.ano || new Date().getFullYear()) + 2);
    const primCur = focus?.primario?.[anoAtual]?.mediana;
    const divObs = bcb?.divida_bruta_pib?.valor;
    const divObsPer = bcb?.divida_bruta_pib?.periodo || 'Obs.';
    const divFim = focus?.divida_bruta?.[anoFim]?.mediana;
    const dtFocus = focus?.data_focus ? focus.data_focus.split('-').reverse().join('/') : '';
    const mm4Val = rtn.mm4_completos_total ?? ultComp.mm4;
    const mm4Jan = rtn.mm4_janela_completa || (ultComp.ano ? `${ultComp.ano - 3}–${ultComp.ano}` : '4 anos');
    const sujVal = ult.sujeita_cresc_real;

    /* Cabeçalho */
    roundRect(ctx, 40, 20, 620, 32, 16);
    ctx.fillStyle = '#FEF2F2'; ctx.fill(); ctx.strokeStyle = '#FECACA'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#991B1B'; ctx.font = '800 12.5px system-ui,-apple-system,sans-serif';
    ctx.fillText('🇧🇷 MONITOR DO ARCABOUÇO FISCAL · SUSTENTABILIDADE & IMPACTO NO MERCADO', 56, 41);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#92400E'; ctx.font = '800 13px system-ui,-apple-system,sans-serif';
    ctx.fillText('DIÁRIO DE TRADER', 1160, 34);
    ctx.fillStyle = '#64748B'; ctx.font = '600 11.5px system-ui,-apple-system,sans-serif';
    ctx.fillText(`RTN ${rtn.rtn_label || '—'} · BCB ${divObsPer}${dtFocus ? ` · Focus ${dtFocus}` : ''}`, 1160, 52);
    ctx.textAlign = 'left';

    /* Bloco Termômetro Fiscal (0–100, 5 pilares × 20%) */
    let dy = 64;
    if (term) {
      roundRect(ctx, 40, dy, 1120, 116, 12);
      ctx.fillStyle = '#F8FAFC'; ctx.fill(); ctx.strokeStyle = '#E2E8F0'; ctx.stroke();
      ctx.fillStyle = '#64748B'; ctx.font = '800 11px system-ui,-apple-system,sans-serif';
      ctx.fillText('TERMÔMETRO FISCAL (5 PILARES · 20% CADA · ZERO OPINIÃO SUBJETIVA)', 56, dy + 22);
      ctx.fillStyle = term.cor || '#DC2626'; ctx.font = '900 19px system-ui,-apple-system,sans-serif';
      ctx.fillText(`${term.score}/100 · ${term.faixa}`, 520, dy + 24);
      ctx.textAlign = 'right'; ctx.fillStyle = '#475569'; ctx.font = '600 11px system-ui,-apple-system,sans-serif';
      ctx.fillText('0 = Saudável · 100 = Crítico', 1144, dy + 22); ctx.textAlign = 'left';

      const bx = 56, by = dy + 36, bwT = 1088, segW = bwT / 4;
      ['#16A34A', '#EAB308', '#F97316', '#DC2626'].forEach((c, idx) => {
        ctx.fillStyle = c; ctx.fillRect(bx + idx * segW, by, segW, 11);
      });
      const pinX = bx + (Math.max(2, Math.min(98, term.score)) / 100) * bwT;
      ctx.fillStyle = '#0F172A'; ctx.beginPath(); ctx.arc(pinX, by + 5.5, 9, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 3; ctx.stroke();

      ctx.fillStyle = '#64748B'; ctx.font = '700 10px system-ui,-apple-system,sans-serif';
      ctx.fillText('Saudável (0–25)', bx, by + 24);
      ctx.fillText('Atenção (26–50)', bx + segW + 20, by + 24);
      ctx.fillText('Em deterioração (51–75)', bx + segW * 2 + 10, by + 24);
      ctx.textAlign = 'right'; ctx.fillText('Crítico (76–100)', bx + bwT, by + 24); ctx.textAlign = 'left';

      (term.componentes || []).slice(0, 5).forEach((c, idx) => {
        const cx = 56 + idx * 219, cy = dy + 70;
        roundRect(ctx, cx, cy, 211, 40, 8);
        ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.strokeStyle = '#E2E8F0'; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = '#475569'; ctx.font = '700 9.5px system-ui,-apple-system,sans-serif';
        const fullLbl = `${String(c.nome || '')} (${c.peso}%)`;
        const maxLblW = 166;
        if (ctx.measureText(fullLbl).width <= maxLblW) {
          ctx.fillText(fullLbl, cx + 8, cy + 23);
        } else {
          const words = fullLbl.split(/\s+/);
          let l1 = '', l2 = '';
          for (const wd of words) {
            const t1 = l1 ? `${l1} ${wd}` : wd;
            if (!l2 && ctx.measureText(t1).width <= maxLblW) l1 = t1;
            else l2 = l2 ? `${l2} ${wd}` : wd;
          }
          ctx.fillText(l1, cx + 8, cy + 16);
          if (l2) ctx.fillText(l2, cx + 8, cy + 29);
        }
        const col = c.score <= 25 ? '#16A34A' : c.score <= 50 ? '#D97706' : c.score <= 75 ? '#EA580C' : '#DC2626';
        ctx.textAlign = 'right'; ctx.fillStyle = col; ctx.font = '900 13px ui-monospace,monospace';
        ctx.fillText(String(c.score), cx + 203, cy + 25); ctx.textAlign = 'left';
      });
      dy += 126;
    }

    /* 4 KPIs no topo */
    roundRect(ctx, 40, dy, 1120, 86, 12);
    ctx.fillStyle = '#F8FAFC'; ctx.fill(); ctx.strokeStyle = '#E2E8F0'; ctx.stroke();
    const kpis = [
      [`SUJEITA LC 200 (${ult.parcial ? `${ult.meses}M PARCIAL` : anoAtual})`, fmtPct(sujVal ?? ult.cresc_real), `Total: ${fmtPct(ult.cresc_real)} · Teto LC 200: +${teto.toFixed(1).replace('.', ',')}%`, (sujVal ?? ult.cresc_real ?? 0) > teto ? (ult.parcial ? '#B45309' : '#B91C1C') : '#15803D'],
      ['MÉDIA 4 ANOS COMPLETOS', fmtPct(mm4Val), `Total ${mm4Jan} · exclui ${anoAtual} parcial`, (mm4Val ?? 0) > 3.5 ? '#B45309' : '#0F172A'],
      [`PRIMÁRIO ${anoAtual} (CONSOLIDADO)`, primCur != null ? `${fmtPct(primCur)} PIB` : '—', 'Focus BCB · Meta: 0,00% (piso −0,25%)', (primCur ?? 0) < 0 ? '#B91C1C' : '#15803D'],
      [`DÍVIDA BRUTA (OBS. → ${anoFim})`, divObs != null && divFim != null ? `${divObs.toFixed(2).replace('.', ',')}% → ${divFim.toFixed(2).replace('.', ',')}%` : '—', `Obs. BCB ${divObsPer} · DLSP: ${imp?.dlsp_obs_pib != null ? `${imp.dlsp_obs_pib.toFixed(2).replace('.', ',')}%` : '—'}`, '#C2410C'],
    ];
    kpis.forEach(([lbl, val, sub, cor], i) => {
      const kx = 40 + i * 280;
      if (i > 0) { ctx.beginPath(); ctx.moveTo(kx, dy); ctx.lineTo(kx, dy + 86); ctx.strokeStyle = '#E2E8F0'; ctx.stroke(); }
      ctx.fillStyle = '#64748B'; ctx.font = '700 10.5px system-ui,-apple-system,sans-serif'; ctx.fillText(lbl, kx + 16, dy + 22);
      ctx.fillStyle = cor; ctx.font = '800 24px system-ui,-apple-system,sans-serif'; ctx.fillText(val, kx + 16, dy + 54);
      ctx.fillStyle = '#475569'; ctx.font = '600 10.5px system-ui,-apple-system,sans-serif'; ctx.fillText(sub, kx + 16, dy + 74);
    });

    /* Gráfico: Despesa total do Governo Central */
    const GY = dy + 110;
    ctx.fillStyle = '#0F172A'; ctx.font = '800 16px system-ui,-apple-system,sans-serif';
    ctx.fillText(`Despesa do Governo Central (real IPCA): Total ${anoAtual} ${ult.parcial ? `(${ult.meses}m)` : ''} ${fmtPct(ult.cresc_real)} · Sujeita LC 200 ${fmtPct(sujVal)} · MM4 (${mm4Jan}) ${fmtPct(mm4Val)}`, 40, GY);

    const legY = GY + 20;
    const drawLeg = (x, cor, txt, tipo = 'box') => {
      if (tipo === 'box') { ctx.fillStyle = cor; ctx.fillRect(x, legY - 9, 11, 11); }
      else if (tipo === 'dash') { ctx.save(); ctx.strokeStyle = cor; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(x, legY - 4); ctx.lineTo(x + 16, legY - 4); ctx.stroke(); ctx.restore(); }
      else { ctx.strokeStyle = cor; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, legY - 4); ctx.lineTo(x + 16, legY - 4); ctx.stroke(); }
      ctx.fillStyle = '#475569'; ctx.font = '600 11px system-ui,-apple-system,sans-serif';
      ctx.fillText(txt, x + (tipo === 'box' ? 16 : 21), legY);
    };
    drawLeg(40, '#2563EB', 'Total Realizado (anos completos)', 'box');
    drawLeg(260, '#EA580C', `${anoAtual}* parcial (${ult.meses || 10}m · fora da MM4)`, 'box');
    drawLeg(520, '#10B981', 'MM4 completos', 'line');
    drawLeg(655, '#DC2626', `Teto LC 200 (+${teto.toFixed(1).replace('.', ',')}%)`, 'dash');
    drawLeg(835, '#D97706', `Proposta PEC 2027 (+${gatilho27.toFixed(1).replace('.', ',')}%)`, 'dash');

    const PL = 78, PR = 1084, PT = GY + 34, PB = GY + 230;
    const minY = -30, maxY = 36;
    const toY = (v) => PT + ((maxY - Math.max(minY, Math.min(maxY, v))) / (maxY - minY)) * (PB - PT);
    const y0 = toY(0);

    for (const g of [-30, -20, -10, 0, 10, 20, 30]) {
      const gy = toY(g);
      ctx.strokeStyle = g === 0 ? '#64748B' : '#E2E8F0'; ctx.lineWidth = g === 0 ? 1.5 : 1;
      ctx.beginPath(); ctx.moveTo(PL, gy); ctx.lineTo(PR, gy); ctx.stroke();
      ctx.fillStyle = '#64748B'; ctx.font = '600 10.5px ui-monospace,monospace'; ctx.textAlign = 'right';
      ctx.fillText(`${g > 0 ? '+' : ''}${g}%`, PL - 10, gy + 4);
    }
    ctx.textAlign = 'left';

    const n = Math.max(1, serie.length), slot = (PR - PL) / n, bw = Math.max(8, Math.min(26, slot * 0.68));
    serie.forEach((p, i) => {
      const cx = PL + i * slot + slot / 2, yv = toY(p.cresc_real);
      ctx.fillStyle = p.parcial ? '#EA580C' : '#2563EB';
      ctx.fillRect(cx - bw / 2, Math.min(yv, y0), bw, Math.max(2, Math.abs(yv - y0)));
      if (i % 2 === 0 || i === n - 1) {
        ctx.fillStyle = p.parcial ? '#C2410C' : '#475569';
        ctx.font = p.parcial ? '800 10.5px ui-monospace,monospace' : '600 10.5px ui-monospace,monospace';
        ctx.textAlign = 'center'; ctx.fillText(p.parcial ? `${p.ano}*` : String(p.ano), cx, PB + 15);
      }
    });
    ctx.textAlign = 'left';

    const yTeto = toY(teto);
    ctx.save(); ctx.strokeStyle = '#DC2626'; ctx.lineWidth = 2; ctx.setLineDash([7, 5]);
    ctx.beginPath(); ctx.moveTo(PL, yTeto); ctx.lineTo(PR, yTeto); ctx.stroke(); ctx.restore();
    roundRect(ctx, PR + 6, yTeto - 9, 68, 18, 4); ctx.fillStyle = '#DC2626'; ctx.fill();
    ctx.fillStyle = '#FFFFFF'; ctx.font = '800 10.5px ui-monospace,monospace'; ctx.textAlign = 'center';
    ctx.fillText(`+${teto.toFixed(1).replace('.', ',')}%`, PR + 40, yTeto + 4); ctx.textAlign = 'left';

    const yProp = toY(gatilho27);
    ctx.save(); ctx.strokeStyle = '#D97706'; ctx.lineWidth = 1.6; ctx.setLineDash([3, 4]);
    ctx.beginPath(); ctx.moveTo(PL, yProp); ctx.lineTo(PR, yProp); ctx.stroke(); ctx.restore();

    const ptsMm = serie.map((p, i) => ({ p, i })).filter((x) => !x.p.parcial && x.p.mm4 != null);
    if (ptsMm.length > 1) {
      ctx.strokeStyle = '#10B981'; ctx.lineWidth = 3; ctx.beginPath();
      ptsMm.forEach(({ p, i }, idx) => { const cx = PL + i * slot + slot / 2, cy = toY(p.mm4); if (idx === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy); });
      ctx.stroke();
      const ultMm = ptsMm[ptsMm.length - 1], lastX = PL + ultMm.i * slot + slot / 2, lastY = toY(ultMm.p.mm4);
      ctx.fillStyle = '#10B981'; ctx.beginPath(); ctx.arc(lastX, lastY, 5, 0, Math.PI * 2); ctx.fill();
      /* Pill branca destacada acima da área das barras (nunca sobrepõe a barra de 2023!) */
      const lblMm = `MM4 (${ultMm.p.ano}): ${fmtPct(ultMm.p.mm4)}`;
      ctx.font = '800 11px system-ui,-apple-system,sans-serif';
      const pw = ctx.measureText(lblMm).width + 16;
      const pillY = toY(24);
      const pillX = Math.min(PR - pw - 2, Math.max(PL + 4, lastX - pw / 2));
      ctx.strokeStyle = '#10B981'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(lastX, lastY - 6); ctx.lineTo(lastX, pillY + 20); ctx.stroke();
      roundRect(ctx, pillX, pillY, pw, 20, 6); ctx.fillStyle = '#ECFDF5'; ctx.fill(); ctx.strokeStyle = '#10B981'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.fillStyle = '#065F46'; ctx.textAlign = 'center';
      ctx.fillText(lblMm, pillX + pw / 2, pillY + 14); ctx.textAlign = 'left';
    }

    /* Tabela Placar Fiscal */
    const TY = PB + 42;
    ctx.fillStyle = '#0F172A'; ctx.font = '800 14.5px system-ui,-apple-system,sans-serif';
    ctx.fillText('PLACAR FISCAL · LC 200/2023 VIGENTE (REALIDADE · PROMESSA · EXPECTATIVA)', 40, TY);

    const cols = [
      { x: 40, w: 326, lbl: 'INDICADOR / CATEGORIA', align: 'left' },
      { x: 366, w: 214, lbl: 'PROMESSA / REGRA', align: 'left' },
      { x: 580, w: 238, lbl: 'REALIDADE / EXPECT.', align: 'left' },
      { x: 818, w: 164, lbl: 'DESVIO', align: 'left' },
      { x: 982, w: 178, lbl: 'STATUS', align: 'center' },
    ];
    roundRect(ctx, 40, TY + 8, 1120, 30, 8); ctx.fillStyle = '#0F172A'; ctx.fill();
    ctx.fillStyle = '#E2E8F0'; ctx.font = '800 11px system-ui,-apple-system,sans-serif';
    cols.forEach((c) => { ctx.textAlign = c.align; ctx.fillText(c.lbl, c.align === 'center' ? c.x + c.w / 2 : c.x + 12, TY + 27); });
    ctx.textAlign = 'left';

    const rowH = 44;
    placar.slice(0, 6).forEach((row, idx) => {
      const ry = TY + 40 + idx * rowH;
      ctx.fillStyle = idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC'; ctx.fillRect(40, ry, 1120, rowH);
      ctx.strokeStyle = '#E2E8F0'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(40, ry + rowH); ctx.lineTo(1160, ry + rowH); ctx.stroke();

      ctx.fillStyle = '#0F172A'; ctx.font = '700 11.5px system-ui,-apple-system,sans-serif'; ctx.fillText(String(row.indicador || ''), cols[0].x + 12, ry + 20);
      ctx.fillStyle = '#64748B'; ctx.font = '700 9.5px system-ui,-apple-system,sans-serif'; ctx.fillText(String(row.categoria || ''), cols[0].x + 12, ry + 35);
      ctx.fillStyle = '#475569'; ctx.font = '600 11px system-ui,-apple-system,sans-serif'; ctx.fillText(String(row.promessa || ''), cols[1].x + 10, ry + 27);
      ctx.fillStyle = '#0F172A'; ctx.font = '800 10.5px ui-monospace,monospace'; ctx.fillText(String(row.realizado || ''), cols[2].x + 10, ry + 27);

      const st = String(row.status || '').toUpperCase();
      const isOk = /DENTRO DO LIMITE/.test(st);
      const isRed = !isOk && /DESCUMPRIMENTO CONFIRMADO|FORA DA REGRA|ACIMA DA META/.test(st);
      const isAmb = !isOk && !isRed;
      ctx.fillStyle = isRed ? '#B91C1C' : isAmb ? '#B45309' : '#15803D';
      ctx.font = '800 10.5px ui-monospace,monospace'; ctx.fillText(String(row.desvio || ''), cols[3].x + 10, ry + 27);

      roundRect(ctx, cols[4].x + 8, ry + 10, cols[4].w - 16, 24, 12);
      ctx.fillStyle = isRed ? '#FEE2E2' : isAmb ? '#FEF3C7' : '#DCFCE7'; ctx.fill();
      ctx.strokeStyle = isRed ? '#FCA5A5' : isAmb ? '#FCD34D' : '#86EFAC'; ctx.stroke();
      ctx.fillStyle = isRed ? '#991B1B' : isAmb ? '#92400E' : '#166534';
      ctx.font = '800 9.5px system-ui,-apple-system,sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(st || '—', cols[4].x + cols[4].w / 2, ry + 26); ctx.textAlign = 'left';
    });

    /* Helper word-wrap sem cortar palavras no meio */
    const drawWrapCard = (txt, x, y, maxW, lh, maxLines = 2) => {
      const words = String(txt || '').split(/\s+/);
      let line = '', row = 0;
      for (const wd of words) {
        const test = line ? `${line} ${wd}` : wd;
        if (ctx.measureText(test).width > maxW && line) {
          ctx.fillText(line, x, y + row * lh);
          line = wd; row += 1;
          if (row >= maxLines) break;
        } else line = test;
      }
      if (line && row < maxLines) ctx.fillText(line, x, y + row * lh);
    };

    /* Bloco Nova Regra Fiscal — Proposta 2027 */
    const PY = TY + 40 + 6 * rowH + 14;
    roundRect(ctx, 40, PY, 1120, 204, 12);
    ctx.fillStyle = '#FFFBEB'; ctx.fill(); ctx.strokeStyle = '#FCD34D'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#92400E'; ctx.font = '800 13px system-ui,-apple-system,sans-serif';
    ctx.fillText('NOVA REGRA FISCAL — PROPOSTA 2027 (2ª ETAPA DO PLANO DO EQUILÍBRIO DAS CONTAS)', 56, PY + 24);
    const stLeg = String(prop?.status_legislativo || 'ANUNCIADA');
    roundRect(ctx, 962, PY + 8, 182, 22, 11); ctx.fillStyle = '#FEF3C7'; ctx.fill(); ctx.strokeStyle = '#D97706'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#92400E'; ctx.font = '800 10px system-ui,-apple-system,sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`PROPOSTA · ${stLeg}`, 1053, PY + 23); ctx.textAlign = 'left';
    ctx.fillStyle = '#78350F'; ctx.font = '600 10.5px system-ui,-apple-system,sans-serif';
    ctx.fillText(`${String(prop?.abrangencia || 'Despesas primárias da União sujeitas a limite')}. LC 200 (+2,5%) segue vigente até PEC e regulamentação.`, 56, PY + 43);

    (prop?.medidas || []).slice(0, 4).forEach((m, i) => {
      const mx = 56 + i * 274, my = PY + 54, mw = 264, mh = 94;
      roundRect(ctx, mx, my, mw, mh, 8); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.strokeStyle = '#FDE68A'; ctx.stroke();
      ctx.fillStyle = '#0F172A'; ctx.font = '800 10.5px system-ui,-apple-system,sans-serif';
      drawWrapCard(m.nome || '', mx + 10, my + 18, mw - 20, 14, 2);
      ctx.fillStyle = '#64748B'; ctx.font = '600 9.5px system-ui,-apple-system,sans-serif';
      drawWrapCard(m.detalhe || '', mx + 10, my + 44, mw - 20, 12, 3);
      ctx.fillStyle = '#B45309'; ctx.font = '800 9.5px system-ui,-apple-system,sans-serif';
      ctx.fillText(String(m.status || 'ANUNCIADA (PEC)'), mx + 10, my + 87);
    });
    roundRect(ctx, 56, PY + 158, 1088, 34, 8); ctx.fillStyle = '#FEF3C7'; ctx.fill();
    ctx.fillStyle = '#78350F'; ctx.font = '700 10px system-ui,-apple-system,sans-serif';
    const fBi = (v) => Number(v).toFixed(1).replace('.', ',');
    ctx.fillText(`2027: R$ ${fBi(prop?.impacto_potencial_bi ?? 161.2)} bi (R$ ${fBi(prop?.etapa1_estimada_bi ?? 60.8)} bi 1ª + R$ ${fBi(prop?.etapa2_estimada_bi ?? 100.4)} bi 2ª: PEC R$ ${fBi(prop?.etapa2_pec_bi ?? 78.4)} + PL/Dec R$ ${fBi(prop?.etapa2_pl_decreto_bi ?? 22.0)})  |  2027–30: R$ ${fBi(prop?.acumulado_2027_2030_bi ?? 645.9)} bi  |  Realizado: R$ ${prop?.economia_realizada_bi ?? 0}`, 66, PY + 179);

    /* Bloco Impacto no Mercado Financeiro & Sustentabilidade Fiscal */
    const MY = PY + 214;
    roundRect(ctx, 40, MY, 1120, 138, 12);
    ctx.fillStyle = '#F8FAFC'; ctx.fill(); ctx.strokeStyle = '#CBD5E1'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#0F172A'; ctx.font = '800 12px system-ui,-apple-system,sans-serif';
    ctx.fillText('IMPACTO NO MERCADO & SUSTENTABILIDADE', 56, MY + 24);
    const pills = [
      imp?.dolar_ptax != null ? `PTAX: R$ ${imp.dolar_ptax.toFixed(2).replace('.', ',')}` : '',
      imp?.selic_meta != null ? `Selic: ${imp.selic_meta.toFixed(2).replace('.', ',')}%` : '',
      imp?.juro_real_expost != null ? `Juro Real: ${imp.juro_real_expost.toFixed(2).replace('.', ',')}%` : '',
      imp?.juros_nominais_12m_pib != null ? `Juros Nom. 12m: ${imp.juros_nominais_12m_pib.toFixed(2).replace('.', ',')}% PIB` : '',
      imp?.resultado_nominal_12m_pib != null ? `Nominal 12m: ${imp.resultado_nominal_12m_pib.toFixed(2).replace('.', ',')}% PIB` : '',
    ].filter(Boolean).join(' · ');
    ctx.textAlign = 'right'; ctx.fillStyle = '#1E293B'; ctx.font = '800 10.5px ui-monospace,monospace';
    ctx.fillText(pills, 1144, MY + 24); ctx.textAlign = 'left';

    cens.slice(0, 3).forEach((c, idx) => {
      const cx = 56 + idx * 366, cy = MY + 36, cw = 354, ch = 90;
      roundRect(ctx, cx, cy, cw, ch, 8); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.strokeStyle = '#E2E8F0'; ctx.stroke();
      const barC = /Otimista/i.test(c.nome) ? '#16A34A' : /Estressado/i.test(c.nome) ? '#DC2626' : '#2563EB';
      ctx.fillStyle = barC; ctx.fillRect(cx, cy + 4, 4, ch - 8);
      const tagC = c.tipo || (/Focus/i.test(c.nome) ? 'PROJEÇÃO FOCUS' : 'SIMULAÇÃO');
      ctx.fillStyle = '#0F172A'; ctx.font = '800 11px system-ui,-apple-system,sans-serif'; ctx.fillText(`${String(c.nome || '')} [${tagC}]`, cx + 14, cy + 20);
      ctx.textAlign = 'right'; ctx.fillStyle = barC; ctx.font = '800 10.5px ui-monospace,monospace'; ctx.fillText(`DBGG 28: ${c.divida_2028}`, cx + cw - 10, cy + 20); ctx.textAlign = 'left';
      ctx.fillStyle = '#334155'; ctx.font = '700 10.5px system-ui,-apple-system,sans-serif'; ctx.fillText(`Prim. 27: ${c.primario_2027} · IPCA 27: ${c.ipca_2027}`, cx + 14, cy + 38);
      ctx.fillStyle = '#475569'; ctx.font = '600 9.5px system-ui,-apple-system,sans-serif'; ctx.fillText(String(c.premissas || ''), cx + 14, cy + 54);
      ctx.fillStyle = '#64748B'; ctx.font = '600 9.5px system-ui,-apple-system,sans-serif';
      drawWrapCard(c.mercado || '', cx + 14, cy + 70, cw - 24, 13, 2);
    });

    /* Rodapé */
    ctx.fillStyle = '#64748B'; ctx.font = '500 11px system-ui,-apple-system,sans-serif';
    ctx.fillText('*2026 parcial (Jan–Out vs. Jan–Out/25). Fontes: Tesouro Nacional (RTN IPCA), BCB (SGS + Focus), IBGE e Min. Fazenda (07/12/2026) · Zero Supabase', 40, 1344);
    return cv.toDataURL('image/png');
  }

  function htmlAbaImpactoMercado(dados, claro) {
    /* v1818: de quando é cada número fiscal (mês de referência e atualização do arquivo); passou do prazo, VELHO. */
    const MD1818 = w.DiarioMacroData, ref1818 = (id, o) => (MD1818 ? '<div style="font-size:11px;margin-top:2px">' + MD1818.html(MD1818.rotulo({ id, ref: o?.iso ?? o?.data ?? null, atualizado: dados?.gerado_em })) + '</div>' : '');
    const escH = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const bcb = dados?.realidade_bcb || {};
    const imp = dados?.impacto_mercado || {};
    const dec = imp?.decomposicao_fiscal_12m || {};
    const corr = imp?.correlacoes || null;
    const term = dados?.termometro_fiscal || {};
    const prop = dados?.proposta_2027 || {};
    const lc = dados?.lc200_analise || {};
    const cens = Array.isArray(dados?.cenarios_futuros) ? dados.cenarios_futuros : [];
    const bg = claro ? '#F8FAFC' : 'rgba(15,23,42,.72)';
    const bd = claro ? '#CBD5E1' : 'rgba(255,255,255,.12)';
    const cardBg = claro ? '#FFFFFF' : '#0F172A';
    const txt = claro ? '#0F172A' : '#F8FAFC';
    const mut = claro ? '#475569' : '#94A3B8';
    const codeBg = claro ? '#E2E8F0' : 'rgba(148,163,184,.15)';
    const fmtS = (v, suf = '%') => (v == null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2).replace('.', ',')}${suf}`);
    const fmtN = (v, suf = '%') => (v == null ? '—' : `${Number(v).toFixed(2).replace('.', ',')}${suf}`);

    const estagios = Array.isArray(prop.estagios_legislativos) ? prop.estagios_legislativos : ['Anunciada', 'Protocolada', 'Em tramitação', 'Aprovada', 'Regulamentada', 'Em vigor'];
    const stAtual = String(prop.status_legislativo || 'ANUNCIADA').toLowerCase();
    const estHtml = estagios.map((e) => {
      const ativo = e.toLowerCase() === stAtual;
      const stStyle = ativo
        ? (claro ? 'background:#FEF3C7;border:1px solid #D97706;color:#92400E;font-weight:800' : 'background:rgba(245,158,11,.22);border:1px solid #F59E0B;color:#FDE68A;font-weight:800')
        : `background:${cardBg};border:1px solid ${bd};color:${mut};font-weight:600`;
      return `<span style="padding:3px 8px;border-radius:999px;font-size:11px;${stStyle}">${ativo ? '● ' : ''}${escH(e)}</span>`;
    }).join('<span aria-hidden="true" style="opacity:.75">→</span>');

    /* 1. Metodologia Auditável do Termômetro */
    const metRows = (term.componentes || []).map((c) => `
      <div style="background:${cardBg};border:1px solid ${bd};border-radius:8px;padding:8px 10px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:3px">
          <b>${escH(c.nome)} (${c.peso}%)</b>
          <span style="font-family:ui-monospace,monospace;font-weight:900;color:${c.disponivel === false ? mut : claro ? (c.score <= 25 ? '#166534' : c.score <= 75 ? '#9A3412' : '#B91C1C') : (c.score <= 25 ? (claro ? '#16A34A' : '#4ADE80') : c.score <= 50 ? '#D97706' : c.score <= 75 ? (claro ? '#EA580C' : '#FB923C') : (claro ? '#DC2626' : '#F87171'))}">${c.score != null ? `${c.score}/100 · ${escH(c.faixa_pilar || '')}` : 'Indisponível'}</span>
        </div>
        <div style="font-size:11px;color:${mut};margin-bottom:3px"><b>Fórmula:</b> <code style="background:${codeBg};padding:1px 4px;border-radius:4px;font-size:10.5px">${escH(c.formula || '—')}</code></div>
        <div style="font-size:11px;color:${mut};margin-bottom:2px"><b>Cálculo:</b> <span style="font-family:ui-monospace,monospace">${escH(c.calculo || '—')}</span></div>
        <div style="font-size:10.5px;color:${mut}"><b>Indicadores:</b> ${escH((c.indicadores || []).join(' · ') || c.dado || '—')} · <b>Ref.:</b> ${escH(c.data_referencia || c.fonte || '—')}</div>
      </div>`).join('');

    /* 2. Decomposição Fiscal 12m + Distinção de Taxas */
    const distHtml = (imp.distincao_taxas || []).map((t) => `<li style="margin:2px 0"><b>${escH(t.conceito)}:</b> ${escH(t.definicao)}</li>`).join('');

    /* 3. Cenários + Memória de Cálculo (2026–2028) */
    const censRows = cens.map((c) => {
      const isFocus = /FOCUS/i.test(String(c.tipo || c.nome));
      const badgeCss = isFocus
        ? (claro ? 'background:#DBEAFE;color:#1E40AF' : 'background:rgba(59,130,246,.22);color:#93C5FD')
        : (claro ? 'background:#F1F5F9;color:#475569' : 'background:rgba(148,163,184,.18);color:#CBD5E1');
      return `<tr>
        <td style="padding:7px 8px;border-bottom:1px solid ${bd};font-weight:700">${escH(c.nome)}<div><span style="display:inline-block;margin-top:2px;padding:1px 6px;border-radius:4px;font-size:9.5px;font-weight:800;${badgeCss}">${escH(c.tipo || 'SIMULAÇÃO')}</span></div></td>
        <td style="padding:7px 8px;border-bottom:1px solid ${bd};font-size:11.5px;color:${mut}">${escH(c.premissas || '—')}</td>
        <td style="padding:7px 8px;border-bottom:1px solid ${bd};font-family:ui-monospace,monospace;font-weight:700">${escH(c.primario_2027)}</td>
        <td style="padding:7px 8px;border-bottom:1px solid ${bd};font-family:ui-monospace,monospace;font-weight:700">${escH(c.divida_2028)}</td>
        <td style="padding:7px 8px;border-bottom:1px solid ${bd};font-size:11.5px;color:${mut}">${escH(c.mercado)}</td>
      </tr>`;
    }).join('');

    const memHtml = cens.map((c) => {
      const mRows = (c.memoria_calculo || []).map((m) => `<tr>
        <td style="padding:4px 4px;border-bottom:1px solid ${bd};font-weight:700">${m.ano}</td>
        <td style="padding:4px 4px;border-bottom:1px solid ${bd};font-family:ui-monospace,monospace">${fmtN(m.divida_inicial, '')}</td>
        <td style="padding:4px 4px;border-bottom:1px solid ${bd};font-family:ui-monospace,monospace">${fmtN(m.juros_nominais_taxa)}</td>
        <td style="padding:4px 4px;border-bottom:1px solid ${bd};font-family:ui-monospace,monospace">${fmtN(m.pib_nominal)}</td>
        <td style="padding:4px 4px;border-bottom:1px solid ${bd};font-family:ui-monospace,monospace">${fmtS(m.primario_pib, '')}</td>
        <td style="padding:4px 4px;border-bottom:1px solid ${bd};font-family:ui-monospace,monospace;font-weight:700;color:${m.ajustes_pib ? (claro ? '#B45309' : '#FBBF24') : mut}">${fmtS(m.ajustes_pib, '')}</td>
        <td style="padding:4px 4px;border-bottom:1px solid ${bd};font-family:ui-monospace,monospace;font-weight:800">${fmtN(m.divida_final)}</td>
      </tr>`).join('');
      return `<div style="margin-top:8px">
        <div style="font-size:11px;font-weight:800;margin-bottom:3px">${escH(c.nome)} [${escH(c.tipo || 'SIMULAÇÃO')}] — <span style="font-weight:600;color:${mut}">${escH(c.gatilho || '')}</span></div>
        <div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:10.5px;white-space:nowrap">
          <thead><tr style="text-align:left;color:${mut};border-bottom:1px solid ${bd}">
            <th style="padding:4px 4px">ANO</th><th style="padding:4px 4px">INI</th><th style="padding:4px 4px">i_DBGG</th><th style="padding:4px 4px">PIB NOM</th><th style="padding:4px 4px">PRIM.</th><th style="padding:4px 4px">AJUSTE</th><th style="padding:4px 4px">FINAL</th>
          </tr></thead>
          <tbody>${mRows}</tbody>
        </table></div>
      </div>`;
    }).join('');

    /* 4. Correlações Históricas Reais (30/60/90d) + Regimes Fiscais */
    const corrRows = (corr?.pares_observados || []).map((p) => `<tr>
      <td style="padding:5px 6px;border-bottom:1px solid ${bd};font-weight:700">${escH(p.par)}</td>
      <td style="padding:5px 6px;border-bottom:1px solid ${bd};font-family:ui-monospace,monospace">${p.d30 != null ? p.d30.toFixed(2).replace('.', ',') : '—'}</td>
      <td style="padding:5px 6px;border-bottom:1px solid ${bd};font-family:ui-monospace,monospace">${p.d60 != null ? p.d60.toFixed(2).replace('.', ',') : '—'}</td>
      <td style="padding:5px 6px;border-bottom:1px solid ${bd};font-family:ui-monospace,monospace">${p.d90 != null ? p.d90.toFixed(2).replace('.', ',') : '—'}</td>
      <td style="padding:5px 6px;border-bottom:1px solid ${bd};font-size:10.5px;color:${mut}">${p.observacoes || 0} pregões · ${escH(p.data_fim || '')}</td>
    </tr>`).join('');
    const reg = corr?.regimes_fiscais_12m || null;
    const canaisHtml = (corr?.canais_transmissao || []).map((x) => `<li style="margin:2px 0"><b>${escH(x.ativo)}:</b> ${escH(x.canal)}</li>`).join('');
    const indispHtml = (corr?.series_indisponiveis || []).map((x) => `<li style="margin:2px 0"><b>${escH(x.ativo)}:</b> ${escH(x.motivo)}</li>`).join('');

    return `<div style="display:flex;flex-direction:column;gap:10px;color:${txt};font-size:12.5px">
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px">
        <div style="background:${bg};border:1px solid ${bd};border-radius:10px;padding:10px 12px">
          <div style="font-size:10px;font-weight:800;color:${mut};text-transform:uppercase">Resultado Nominal (12m · BCB)</div>
          <div style="font-size:19px;font-weight:900;color:${claro ? '#DC2626' : '#F87171'};margin:3px 0">${fmtS(bcb?.resultado_nominal_12m_pib?.valor)} PIB</div>
          <div style="font-size:11px;color:${mut}">Primário SP (12m): ${fmtS(bcb?.primario_sp_12m_pib?.valor)} · ${escH(bcb?.resultado_nominal_12m_pib?.periodo || '')}</div>
        </div>
        <div style="background:${bg};border:1px solid ${bd};border-radius:10px;padding:10px 12px">
          <div style="font-size:10px;font-weight:800;color:${mut};text-transform:uppercase">Juros Nominais (12m · BCB)</div>
          <div style="font-size:19px;font-weight:900;color:var(--gf-amb-tx,#EA580C);margin:3px 0">${fmtN(bcb?.juros_nominais_12m_pib?.valor)} PIB</div>
          <div style="font-size:11px;color:${mut}">Var. 12m: ${fmtS(bcb?.juros_nominais_12m_pib?.var_12m, ' p.p.')} · Juro real: ${fmtN(imp?.juro_real_expost)}</div>
        </div>
        <div style="background:${bg};border:1px solid ${bd};border-radius:10px;padding:10px 12px">
          <div style="font-size:10px;font-weight:800;color:${mut};text-transform:uppercase">DBGG (% PIB · SGS 13762)</div>
          <div style="font-size:19px;font-weight:900;color:var(--gf-amb-tx,#D97706);margin:3px 0">${fmtN(bcb?.divida_bruta_pib?.valor)}</div>
          <div style="font-size:11px;color:${mut}">Mês: ${fmtS(bcb?.divida_bruta_pib?.var_mensal, ' p.p.')} · 12m: ${fmtS(bcb?.divida_bruta_pib?.var_12m, ' p.p.')}</div>${ref1818('divida_bruta', bcb?.divida_bruta_pib)}
        </div>
        <div style="background:${bg};border:1px solid ${bd};border-radius:10px;padding:10px 12px">
          <div style="font-size:10px;font-weight:800;color:${mut};text-transform:uppercase">DLSP (% PIB · SGS 4513)</div>
          <div style="font-size:19px;font-weight:900;color:${claro ? '#2563EB' : '#60A5FA'};margin:3px 0">${fmtN(bcb?.divida_liquida_pib?.valor)}</div>
          <div style="font-size:11px;color:${mut}">Mês: ${fmtS(bcb?.divida_liquida_pib?.var_mensal, ' p.p.')} · 12m: ${fmtS(bcb?.divida_liquida_pib?.var_12m, ' p.p.')}</div>${ref1818('divida_liquida', bcb?.divida_liquida_pib)}
        </div>
      </div>

      <details id="dt1361-det-met" style="background:${bg};border:1px solid ${bd};border-radius:10px;padding:10px 12px">
        <summary style="cursor:pointer;font-size:11.5px;font-weight:800;letter-spacing:.02em">📐 METODOLOGIA DO TERMÔMETRO FISCAL (${term.score ?? '—'}/100 · ${escH(term.faixa || '')} · ${term.pilares_validos ?? 5}/${term.total_pilares ?? 5} PILARES · ZERO IA)</summary>
        <div style="margin-top:8px;display:flex;flex-direction:column;gap:6px">
          <div style="font-size:11.5px;color:${mut};line-height:1.45">
            ${escH(term.metodologia || '')}<br>
            <b>Faixas:</b> Saudável (0–25) · Atenção (26–50) · Em deterioração (51–75) · Crítico (76–100).<br>
            <b>Dados ausentes:</b> ${escH(term.regra_dados_ausentes || '')}
          </div>
          ${metRows}
        </div>
      </details>

      <details style="background:${bg};border:1px solid ${bd};border-radius:10px;padding:10px 12px">
        <summary style="cursor:pointer;font-size:11.5px;font-weight:800;letter-spacing:.02em">💰 DECOMPOSIÇÃO FISCAL 12M (PRIMÁRIO · JUROS NOMINAIS · NOMINAL) &amp; DISTINÇÃO DE TAXAS</summary>
        <div style="margin-top:8px;display:flex;flex-direction:column;gap:8px">
          <div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:11.5px">
            <thead><tr style="text-align:left;color:${mut};border-bottom:1px solid ${bd}">
              <th style="padding:5px 6px">COMPONENTE (% PIB · 12M · ${escH(dec.periodo || '')})</th><th style="padding:5px 6px">ATUAL</th><th style="padding:5px 6px">12M ATRÁS</th><th style="padding:5px 6px">VAR. 12M</th>
            </tr></thead>
            <tbody>
              <tr><td style="padding:5px 6px;border-bottom:1px solid ${bd};font-weight:700">Resultado Primário (Setor Público · SGS 5793)</td><td style="padding:5px 6px;border-bottom:1px solid ${bd};font-family:ui-monospace,monospace">${fmtS(dec.primario_sp_pib)}</td><td style="padding:5px 6px;border-bottom:1px solid ${bd};font-family:ui-monospace,monospace">${fmtS(dec.primario_sp_ant_12m)}</td><td style="padding:5px 6px;border-bottom:1px solid ${bd};font-family:ui-monospace,monospace">${fmtS(dec.primario_sp_var_12m, ' p.p.')}</td></tr>
              <tr><td style="padding:5px 6px;border-bottom:1px solid ${bd};font-weight:700">Juros Nominais Apropriados (SGS 5727 − 5793)</td><td style="padding:5px 6px;border-bottom:1px solid ${bd};font-family:ui-monospace,monospace;font-weight:800;color:var(--gf-amb-tx,#EA580C)">${fmtN(dec.juros_nominais_pib)}</td><td style="padding:5px 6px;border-bottom:1px solid ${bd};font-family:ui-monospace,monospace">${fmtN(dec.juros_nominais_ant_12m)}</td><td style="padding:5px 6px;border-bottom:1px solid ${bd};font-family:ui-monospace,monospace">${fmtS(dec.juros_nominais_var_12m, ' p.p.')}</td></tr>
              <tr><td style="padding:5px 6px;border-bottom:1px solid ${bd};font-weight:700">Resultado Nominal (Setor Público · SGS 5727)</td><td style="padding:5px 6px;border-bottom:1px solid ${bd};font-family:ui-monospace,monospace;font-weight:800;color:${claro ? '#DC2626' : '#F87171'}">${fmtS(dec.resultado_nominal_pib)}</td><td style="padding:5px 6px;border-bottom:1px solid ${bd};font-family:ui-monospace,monospace">${fmtS(dec.resultado_nominal_ant_12m)}</td><td style="padding:5px 6px;border-bottom:1px solid ${bd};font-family:ui-monospace,monospace">${fmtS(dec.resultado_nominal_var_12m, ' p.p.')}</td></tr>
            </tbody>
          </table></div>
          <div style="font-size:11.5px;color:${mut};line-height:1.45"><b>Como os juros pressionam a dívida:</b> ${escH(imp.explicacao_juros_divida || '')}</div>
          <ul style="margin:0;padding-left:16px;font-size:11px;color:${mut};line-height:1.45">${distHtml}</ul>
        </div>
      </details>

      <div style="background:${bg};border:1px solid ${bd};border-radius:10px;padding:10px 12px">
        <div style="font-size:11px;font-weight:800;letter-spacing:.03em;margin-bottom:5px">⚖️ ENQUADRAMENTO JURÍDICO · LC 200/2023 VIGENTE vs. PROPOSTA 2027</div>
        <div style="font-size:11.5px;color:${mut};line-height:1.45;margin-bottom:8px">
          <b>LC 200/2023 (${escH(lc.status || 'ALERTA DE EXECUÇÃO')}):</b> ${escH(lc.nota || '')}<br>
          <b>Proposta 2027 (${escH(prop.status_legislativo || 'ANUNCIADA')}):</b> ${escH(prop.condicao_acionamento || '')} · <b>Ref. DBGG 2025:</b> ${escH(prop.referencia_divida_2025_label || 'Dez/2025')}.<br>
          <b>Poderes alcançados:</b> ${escH(prop.poderes_alcancados || prop.abrangencia || '')} · <b>Situação:</b> ${escH(prop.situacao_pec || 'ANUNCIADA')}.<br>
          <b>Impacto anunciado vs. realizado:</b> ${escH(prop.nota_impacto || '')} (<b>Realizado: R$ ${escH(prop.economia_realizada_bi ?? 0)}</b>).<br>
          <b>Destinação da economia (50% / 50%):</b> ${escH(prop.regra_destinacao || 'Até a estabilização da DBGG/PIB, 50% da economia de despesa da PEC (R$ 78,4 bi em 2027) vai para o resultado primário e 50% para o Fundo de Investimento (despesas de capital; em 2027, parte vai para compromissos Lula 4), limitando o alívio fiscal imediato.')}
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:5px;align-items:center">${estHtml}</div>
      </div>

      <div style="background:${bg};border:1px solid ${bd};border-radius:10px;padding:10px 12px">
        <div style="font-size:11px;font-weight:800;letter-spacing:.03em;margin-bottom:6px">📊 SUSTENTABILIDADE FISCAL &amp; CENÁRIOS (2026–2028)</div>
        <div style="font-size:11.5px;color:${mut};margin-bottom:8px">${escH(imp.leitura || '')}</div>
        <div style="overflow-x:auto">
          <table style="width:100%;border-collapse:collapse;font-size:12px">
            <thead>
              <tr style="text-align:left;color:${mut};font-size:10.5px;border-bottom:1px solid ${bd}">
                <th style="padding:6px 8px">CENÁRIO</th><th style="padding:6px 8px">PREMISSAS</th><th style="padding:6px 8px">PRIM. 27</th><th style="padding:6px 8px">DBGG 28</th><th style="padding:6px 8px">IMPACTO MERCADO</th>
              </tr>
            </thead>
            <tbody>${censRows}</tbody>
          </table>
        </div>
        <details style="margin-top:8px;background:${cardBg};border:1px solid ${bd};border-radius:8px;padding:8px 10px">
          <summary style="cursor:pointer;font-size:11.5px;font-weight:800">🧮 Abrir memória de cálculo dos 3 cenários (dinâmica Dívida/PIB)</summary>
          <div style="margin-top:6px;font-size:11px;color:${mut}">
            <b>Equação Dívida/PIB:</b> <code style="background:${codeBg};padding:2px 5px;border-radius:4px">${escH(cens[0]?.formula || 'd_t = d_{t-1} × (1 + i_DBGG,t) / [(1 + g_t) × (1 + π_t)] − Primário_t + Ajustes_t')}</code>
            ${cens[0]?.nota_juros ? `<div style="margin-top:5px;line-height:1.4"><b>Nota de juros e ajustes:</b> ${escH(cens[0].nota_juros)}</div>` : ''}
            ${memHtml}
          </div>
        </details>
      </div>

      ${corr ? `<details style="background:${bg};border:1px solid ${bd};border-radius:10px;padding:10px 12px">
        <summary style="cursor:pointer;font-size:11.5px;font-weight:800;letter-spacing:.02em">📡 CONEXÃO COM O MERCADO (CORRELAÇÕES 30/60/90D · REGIMES FISCAIS · CANAIS)</summary>
        <div style="margin-top:8px;display:flex;flex-direction:column;gap:8px">
          <div style="font-size:11px;color:${mut};line-height:1.4"><b>Aviso estatístico:</b> ${escH(corr.nota_metodologica || '')}</div>
          <div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:11.5px">
            <thead><tr style="text-align:left;color:${mut};border-bottom:1px solid ${bd}">
              <th style="padding:5px 6px">PAR DE ATIVOS (RETORNOS DIÁRIOS)</th><th style="padding:5px 6px">30D</th><th style="padding:5px 6px">60D</th><th style="padding:5px 6px">90D</th><th style="padding:5px 6px">AMOSTRA</th>
            </tr></thead>
            <tbody>${corrRows}</tbody>
          </table></div>
          ${reg ? `<div style="background:${cardBg};border:1px solid ${bd};border-radius:8px;padding:8px 10px;font-size:11.5px">
            <b>Regimes Fiscais (últimos 12m · DBGG/PIB):</b> <span style="color:${mut}">${escH(reg.criterio || '')}</span><br>
            • <b>Deterioração (n = ${reg.meses_deterioracao} meses):</b> Dólar <b>${fmtS(reg.dolar_media_deterioracao_pct)}/mês</b> · Ibovespa <b>${fmtS(reg.ibov_media_deterioracao_pct)}/mês</b><br>
            • <b>Estabilidade/Melhora (n = ${reg.meses_estabilidade_melhora} meses):</b> Dólar <b>${fmtS(reg.dolar_media_melhora_pct)}/mês</b> · Ibovespa <b>${fmtS(reg.ibov_media_melhora_pct)}/mês</b>
            ${reg.aviso_amostra ? `<div style="margin-top:4px;font-size:10.5px;color:var(--gf-amb-tx,#B45309)">⚠️ ${escH(reg.aviso_amostra)}</div>` : ''}
          </div>` : ''}
          <ul style="margin:0;padding-left:16px;font-size:11px;color:${mut};line-height:1.45">${canaisHtml}</ul>
          ${indispHtml ? `<div style="font-size:10.5px;color:${mut}"><b>Séries sem base diária pública (não estimadas):</b><ul style="margin:2px 0 0;padding-left:16px">${indispHtml}</ul></div>` : ''}
        </div>
      </details>` : ''}
    </div>`;
  }

  function desenharImpactoMercadoFiscal(dados) {
    const W = 1200, H = 924, scale = 2;
    const cv = d.createElement('canvas'); cv.width = W * scale; cv.height = H * scale;
    const ctx = cv.getContext('2d'); ctx.scale(scale, scale);
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H);

    const bcb = dados?.realidade_bcb || {};
    const imp = dados?.impacto_mercado || {};
    const prop = dados?.proposta_2027 || {};
    const lc = dados?.lc200_analise || {};
    const rtn = dados?.rtn || {};
    const cens = Array.isArray(dados?.cenarios_futuros) ? dados.cenarios_futuros : [];
    const dtFocus = dados?.focus?.data_focus ? dados.focus.data_focus.split('-').reverse().join('/') : '';
    const divObsPer = bcb?.divida_bruta_pib?.periodo || 'Obs.';
    const fmtS = (v, suf = '%') => (v == null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2).replace('.', ',')}${suf}`);
    const fmtN = (v, suf = '%') => (v == null ? '—' : `${Number(v).toFixed(2).replace('.', ',')}${suf}`);

    /* Cabeçalho institucional */
    roundRect(ctx, 40, 22, 470, 32, 16);
    ctx.fillStyle = '#EFF6FF'; ctx.fill(); ctx.strokeStyle = '#BFDBFE'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#1E40AF'; ctx.font = '800 12.5px system-ui,-apple-system,sans-serif';
    ctx.fillText('📈 IMPACTO NO MERCADO & SUSTENTABILIDADE FISCAL', 58, 43);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#92400E'; ctx.font = '800 13px system-ui,-apple-system,sans-serif'; ctx.fillText('DIÁRIO DE TRADER', W - 40, 34);
    ctx.fillStyle = '#64748B'; ctx.font = '600 11.5px system-ui,-apple-system,sans-serif';
    ctx.fillText(`RTN ${rtn.rtn_label || '—'} · BCB ${divObsPer}${dtFocus ? ` · Focus ${dtFocus}` : ''}`, W - 40, 52);
    ctx.textAlign = 'left';

    /* 4 KPIs fiscais e de dívida (BCB oficial) */
    const KY = 72;
    roundRect(ctx, 40, KY, 1120, 96, 12);
    ctx.fillStyle = '#F8FAFC'; ctx.fill(); ctx.strokeStyle = '#E2E8F0'; ctx.lineWidth = 1; ctx.stroke();
    /* v1818: no PNG, o mês de referência no lugar da variação do mês (a do ano fica); VELHO quando passou do prazo. */
    const ref1818t = (id, o) => { const M = w.DiarioMacroData; if (!M) return 'Mês: ' + fmtS(o?.var_mensal, ' p.p.'); const r = M.rotulo({ id, ref: o?.iso ?? o?.data ?? null }); return r.st === 'sem_data' ? 'data a conferir' : 'Ref. ' + r.refTxt + (r.velho ? ' · VELHO' : ''); };
    const kpis = [
      ['RESULTADO NOMINAL (12M · BCB)', `${fmtS(bcb?.resultado_nominal_12m_pib?.valor)} PIB`, `Primário SP (12m): ${fmtS(bcb?.primario_sp_12m_pib?.valor)} · ${bcb?.resultado_nominal_12m_pib?.periodo || ''}`, '#DC2626'],
      ['JUROS NOMINAIS (12M · BCB)', `${fmtN(bcb?.juros_nominais_12m_pib?.valor)} PIB`, `Var. 12m: ${fmtS(bcb?.juros_nominais_12m_pib?.var_12m, ' p.p.')} · Juro real: ${fmtN(imp?.juro_real_expost)}`, '#EA580C'],
      ['DBGG (% PIB · SGS 13762)', fmtN(bcb?.divida_bruta_pib?.valor), `${ref1818t('divida_bruta', bcb?.divida_bruta_pib)} · 12m: ${fmtS(bcb?.divida_bruta_pib?.var_12m, ' p.p.')}`, '#D97706'],
      ['DLSP (% PIB · SGS 4513)', fmtN(bcb?.divida_liquida_pib?.valor), `${ref1818t('divida_liquida', bcb?.divida_liquida_pib)} · 12m: ${fmtS(bcb?.divida_liquida_pib?.var_12m, ' p.p.')}`, '#2563EB'],
    ];
    kpis.forEach(([lbl, val, sub, cor], i) => {
      const kx = 40 + i * 280;
      if (i > 0) { ctx.beginPath(); ctx.moveTo(kx, KY); ctx.lineTo(kx, KY + 96); ctx.strokeStyle = '#E2E8F0'; ctx.stroke(); }
      ctx.fillStyle = '#64748B'; ctx.font = '800 10.5px system-ui,-apple-system,sans-serif'; ctx.fillText(lbl, kx + 16, KY + 24);
      ctx.fillStyle = cor; ctx.font = '900 26px system-ui,-apple-system,sans-serif'; ctx.fillText(val, kx + 16, KY + 58);
      ctx.fillStyle = '#475569'; ctx.font = '600 10.5px system-ui,-apple-system,sans-serif'; ctx.fillText(sub, kx + 16, KY + 80);
    });

    /* Helper de quebra de texto simples */
    const drawWrap = (txt, x, y, maxW, lh, maxLines = 2) => {
      const words = String(txt || '').split(/\s+/);
      let line = '', row = 0;
      for (const w of words) {
        const test = line ? `${line} ${w}` : w;
        if (ctx.measureText(test).width > maxW && line) {
          ctx.fillText(line, x, y + row * lh);
          line = w; row += 1;
          if (row >= maxLines) break;
        } else line = test;
      }
      if (line && row < maxLines) ctx.fillText(line, x, y + row * lh);
    };

    /* Bloco Enquadramento Jurídico · LC 200/2023 & Proposta 2027 */
    const JY = 186;
    roundRect(ctx, 40, JY, 1120, 238, 12);
    ctx.fillStyle = '#FFFBEB'; ctx.fill(); ctx.strokeStyle = '#FCD34D'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#92400E'; ctx.font = '800 13.5px system-ui,-apple-system,sans-serif';
    ctx.fillText('⚖️ ENQUADRAMENTO JURÍDICO · LC 200/2023 & PROPOSTA 2027 (PLANO_PEC_V3)', 58, JY + 26);

    ctx.fillStyle = '#0F172A'; ctx.font = '800 11.5px system-ui,-apple-system,sans-serif';
    ctx.fillText(`LC 200/2023 (${lc.status || 'ALERTA DE EXECUÇÃO'}):`, 58, JY + 50);
    ctx.fillStyle = '#475569'; ctx.font = '600 11.5px system-ui,-apple-system,sans-serif';
    drawWrap(lc.nota || '', 58, JY + 68, 1080, 16, 2);

    ctx.fillStyle = '#0F172A'; ctx.font = '800 11.5px system-ui,-apple-system,sans-serif';
    ctx.fillText(`Proposta 2027 (${prop.status_legislativo || 'ANUNCIADA'} · Min. Fazenda 07/12/2026):`, 58, JY + 106);
    ctx.fillStyle = '#475569'; ctx.font = '600 11px system-ui,-apple-system,sans-serif';
    const resumoProp = prop.resumo_curto || 'Gatilhos acionados se a DBGG/PIB subir: corte de 30% em custeio, emendas e fundos, 20% em benefícios tributários e regra < 1,8% real (R$ 17,3 bi em 2027 · R$ 75,5 bi em 2027–2030). Impacto total: R$ 161,2 bi em 2027 (R$ 60,8 bi LC 239 + R$ 78,4 bi PEC Despesas + R$ 22,0 bi PL/Decreto) e R$ 645,9 bi em 2027–2030. Até estabilizar a DBGG/PIB, 50% da economia da PEC vai para o primário e 50% para o Fundo de Investimento.';
    drawWrap(resumoProp, 58, JY + 124, 1080, 16, 5);

    /* Esteira legislativa (6 estágios) */
    const estagios = Array.isArray(prop.estagios_legislativos) ? prop.estagios_legislativos : ['Anunciada', 'Protocolada', 'Em tramitação', 'Aprovada', 'Regulamentada', 'Em vigor'];
    const stAtual = String(prop.status_legislativo || 'ANUNCIADA').toLowerCase();
    let ex = 58;
    const ey = JY + 198;
    estagios.forEach((est, idx) => {
      const ativo = est.toLowerCase() === stAtual;
      const lbl = ativo ? `● ${est}` : est;
      ctx.font = ativo ? '800 11.5px system-ui,-apple-system,sans-serif' : '600 11.5px system-ui,-apple-system,sans-serif';
      const pw = ctx.measureText(lbl).width + 24;
      roundRect(ctx, ex, ey, pw, 26, 13);
      ctx.fillStyle = ativo ? '#FEF3C7' : '#FFFFFF'; ctx.fill();
      ctx.strokeStyle = ativo ? '#D97706' : '#E2E8F0'; ctx.lineWidth = ativo ? 1.5 : 1; ctx.stroke();
      ctx.fillStyle = ativo ? '#92400E' : '#64748B';
      ctx.fillText(lbl, ex + 12, ey + 17);
      ex += pw + 8;
      if (idx < estagios.length - 1) {
        ctx.fillStyle = '#94A3B8'; ctx.font = '700 12px system-ui,-apple-system,sans-serif';
        ctx.fillText('→', ex, ey + 17);
        ex += 18;
      }
    });

    /* Bloco Sustentabilidade Fiscal & Transmissão de Mercado */
    const SY = 440;
    roundRect(ctx, 40, SY, 1120, 430, 12);
    ctx.fillStyle = '#F8FAFC'; ctx.fill(); ctx.strokeStyle = '#CBD5E1'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#0F172A'; ctx.font = '800 13px system-ui,-apple-system,sans-serif';
    ctx.fillText('📊 SUSTENTABILIDADE FISCAL & MERCADO', 58, SY + 28);

    const pills = [
      imp?.dolar_ptax != null ? `Dólar PTAX: R$ ${imp.dolar_ptax.toFixed(2).replace('.', ',')}` : '',
      imp?.selic_meta != null ? `Selic: ${imp.selic_meta.toFixed(2).replace('.', ',')}%` : '',
      imp?.juro_real_expost != null ? `Juro Real: ${imp.juro_real_expost.toFixed(2).replace('.', ',')}%` : '',
      imp?.juros_nominais_12m_bi != null ? `Juros 12m: R$ ${Math.round(Math.abs(imp.juros_nominais_12m_bi)).toLocaleString('pt-BR')} bi` : '',
    ].filter(Boolean).join(' · ');
    ctx.textAlign = 'right'; ctx.fillStyle = '#1E293B'; ctx.font = '800 11px ui-monospace,monospace';
    ctx.fillText(pills, 1142, SY + 28); ctx.textAlign = 'left';

    ctx.fillStyle = '#475569'; ctx.font = '600 12px system-ui,-apple-system,sans-serif';
    drawWrap(imp.leitura || '', 58, SY + 54, 1080, 18, 2);

    /* Tabela de 3 cenários */
    const TY = SY + 96;
    const cols = [
      { x: 58, w: 200, lbl: 'CENÁRIO' },
      { x: 258, w: 230, lbl: 'PREMISSAS' },
      { x: 488, w: 110, lbl: 'PRIM. 27' },
      { x: 598, w: 110, lbl: 'IPCA 27' },
      { x: 708, w: 120, lbl: 'DBGG 28' },
      { x: 828, w: 314, lbl: 'IMPACTO NO MERCADO' },
    ];
    roundRect(ctx, 58, TY, 1084, 32, 8); ctx.fillStyle = '#0F172A'; ctx.fill();
    ctx.fillStyle = '#E2E8F0'; ctx.font = '800 11px system-ui,-apple-system,sans-serif';
    cols.forEach((c) => ctx.fillText(c.lbl, c.x + 10, TY + 20));

    const rowH = 92;
    cens.slice(0, 3).forEach((c, idx) => {
      const ry = TY + 34 + idx * rowH;
      const barC = /Otimista/i.test(c.nome) ? '#16A34A' : /Estressado/i.test(c.nome) ? '#DC2626' : '#2563EB';
      ctx.fillStyle = idx % 2 === 0 ? '#FFFFFF' : '#F1F5F9'; ctx.fillRect(58, ry, 1084, rowH);
      ctx.fillStyle = barC; ctx.fillRect(58, ry, 4, rowH);
      ctx.strokeStyle = '#E2E8F0'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(58, ry + rowH); ctx.lineTo(1142, ry + rowH); ctx.stroke();

      ctx.fillStyle = '#0F172A'; ctx.font = '800 13px system-ui,-apple-system,sans-serif';
      ctx.fillText(String(c.nome || ''), cols[0].x + 14, ry + 34);
      const isFocus = /FOCUS/i.test(String(c.tipo || c.nome));
      const tag = String(c.tipo || (isFocus ? 'PROJEÇÃO FOCUS' : 'SIMULAÇÃO'));
      roundRect(ctx, cols[0].x + 14, ry + 46, ctx.measureText(tag).width + 16, 20, 5);
      ctx.fillStyle = isFocus ? '#DBEAFE' : '#E2E8F0'; ctx.fill();
      ctx.fillStyle = isFocus ? '#1E40AF' : '#475569'; ctx.font = '800 9.5px system-ui,-apple-system,sans-serif';
      ctx.fillText(tag, cols[0].x + 22, ry + 60);

      ctx.fillStyle = '#334155'; ctx.font = '600 11.5px system-ui,-apple-system,sans-serif';
      drawWrap(c.premissas || '—', cols[1].x + 10, ry + 38, cols[1].w - 18, 18, 2);

      ctx.fillStyle = '#0F172A'; ctx.font = '800 13px ui-monospace,monospace';
      ctx.fillText(String(c.primario_2027 || '—'), cols[2].x + 10, ry + 48);
      ctx.fillText(String(c.ipca_2027 || '—'), cols[3].x + 10, ry + 48);
      ctx.fillStyle = barC; ctx.fillText(String(c.divida_2028 || '—'), cols[4].x + 10, ry + 48);

      ctx.fillStyle = '#475569'; ctx.font = '600 11.5px system-ui,-apple-system,sans-serif';
      drawWrap(c.mercado || '—', cols[5].x + 10, ry + 34, cols[5].w - 18, 18, 3);
    });

    /* Rodapé */
    ctx.fillStyle = '#64748B'; ctx.font = '500 11px system-ui,-apple-system,sans-serif';
    ctx.fillText('Fontes oficiais: BCB SGS (13762 DBGG · 4513 DLSP · 5727 NFSP Nominal · 5793 NFSP Primário), Boletim Focus, Tesouro Nacional (RTN) e Min. Fazenda · Zero Supabase', 40, H - 22);
    return cv.toDataURL('image/png');
  }

  function desenharUs10yHistoria(dados) {
    const W = 1200, H = 760, scale = 2;
    const cv = d.createElement('canvas'); cv.width = W * scale; cv.height = H * scale;
    const ctx = cv.getContext('2d'); ctx.scale(scale, scale);

    /* Fundo creme editorial */
    ctx.fillStyle = '#FFF1E5'; ctx.fillRect(0, 0, W, H);

    const pts = Array.isArray(dados?.pontos) ? dados.pontos : [];
    const recs = Array.isArray(dados?.recessoes) ? dados.recessoes : [];
    const at = dados?.atual || {};
    const iniYm = dados?.inicio || pts[0]?.[0] || '1965-01';
    const fimYm = dados?.fim || pts[pts.length - 1]?.[0] || '2026-12';
    const anoIni = iniYm.slice(0, 4);
    const anoFim = fimYm.slice(0, 4);

    const fmtPct2 = (v) => (v == null || !Number.isFinite(Number(v)) ? '—' : `${Number(v).toFixed(2).replace('.', ',')}%`);
    const fmtS2 = (v) => (v == null || !Number.isFinite(Number(v)) ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2).replace('.', ',')}%`);
    const fmtDtBr = (iso) => {
      if (!iso) return '—';
      const p = String(iso).split('-');
      return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : p.length === 2 ? `${p[1]}/${p[0]}` : iso;
    };

    /* Cabeçalho editorial */
    ctx.fillStyle = '#1A1A1A'; ctx.font = '900 30px Georgia, "Times New Roman", serif';
    ctx.fillText('O juro que governa o mundo', 40, 44);
    ctx.fillStyle = '#5C4D42'; ctx.font = '600 13px system-ui,-apple-system,sans-serif';
    ctx.fillText(`US 10-Year Treasury Yield (%) vs. Inflação EUA (CPI 12m) e Recessões NBER · ${anoIni}–${anoFim}`, 40, 68);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#92400E'; ctx.font = '800 13px system-ui,-apple-system,sans-serif';
    ctx.fillText('DIÁRIO DE TRADER', W - 40, 36);
    ctx.fillStyle = '#5C4D42'; ctx.font = '600 11.5px system-ui,-apple-system,sans-serif';
    ctx.fillText(`FRED · US10Y ${fmtDtBr(at.us10y_data)} · CPI ${fmtDtBr(at.cpi_data)}`, W - 40, 56);
    ctx.textAlign = 'left';

    /* 4 KPIs no topo */
    const KY = 82;
    roundRect(ctx, 40, KY, 1120, 84, 12);
    ctx.fillStyle = '#FFF8F1'; ctx.fill(); ctx.strokeStyle = '#E6D5C3'; ctx.lineWidth = 1.2; ctx.stroke();

    const realCor = at.juro_real != null && at.juro_real < 0 ? '#B91C1C' : '#15803D';
    const kpis = [
      ['US 10Y ATUAL', fmtPct2(at.us10y), `Ref.: ${fmtDtBr(at.us10y_data)} (${at.us10y_fonte || 'DGS10'})`, '#0D7680'],
      ['INFLAÇÃO EUA (CPI 12M)', fmtPct2(at.cpi_yoy), `Ref.: ${fmtDtBr(at.cpi_data)} · CPIAUCSL YoY`, '#C68A18'],
      ['JURO REAL IMPLÍCITO', fmtS2(at.juro_real), 'Equação de Fisher (ex-post)', realCor],
      [`PERCENTIL ${anoIni}–${anoFim}`, at.percentil_us10y != null ? `${at.percentil_us10y}º` : '—', `Média ${fmtPct2(at.media_historica_us10y)} · Pico ${fmtPct2(at.pico_us10y?.valor)} · Mín ${fmtPct2(at.minimo_us10y?.valor)}`, '#1A1A1A'],
    ];
    kpis.forEach(([lbl, val, sub, cor], i) => {
      const kx = 40 + i * 280;
      if (i > 0) { ctx.beginPath(); ctx.moveTo(kx, KY + 10); ctx.lineTo(kx, KY + 74); ctx.strokeStyle = '#E6D5C3'; ctx.lineWidth = 1; ctx.stroke(); }
      ctx.fillStyle = '#6B5B4E'; ctx.font = '800 10.5px system-ui,-apple-system,sans-serif'; ctx.fillText(lbl, kx + 16, KY + 22);
      ctx.fillStyle = cor; ctx.font = '900 25px system-ui,-apple-system,sans-serif'; ctx.fillText(val, kx + 16, KY + 53);
      ctx.fillStyle = '#5C4D42'; ctx.font = '600 10.5px system-ui,-apple-system,sans-serif'; ctx.fillText(sub, kx + 16, KY + 72);
    });

    /* Área do gráfico */
    const PL = 58, PR = 1104, PT = 194, PB = 678;
    const plotW = PR - PL, plotH = PB - PT;
    const yMin = -3, yMax = 16.5;

    const ymToMonths = (ym) => {
      const [y, m] = String(ym || '1965-01').split('-').map(Number);
      return y * 12 + (m - 1);
    };
    const mIni = ymToMonths(iniYm);
    const mFim = Math.max(mIni + 12, ymToMonths(fimYm));
    const xOfYm = (ym) => PL + ((ymToMonths(ym) - mIni) / (mFim - mIni)) * plotW;
    const yOf = (v) => PT + ((yMax - v) / (yMax - yMin)) * plotH;

    /* Faixas de recessão (NBER) */
    ctx.fillStyle = 'rgba(148, 138, 128, 0.24)';
    for (const [rIni, rFim] of recs) {
      const x1 = Math.max(PL, xOfYm(rIni));
      const x2 = Math.min(PR, Math.max(x1 + 2, xOfYm(rFim)));
      if (x2 > PL && x1 < PR) ctx.fillRect(x1, PT, x2 - x1, plotH);
    }

    /* Grade horizontal */
    for (const v of [-3, 0, 5, 10, 15]) {
      const y = yOf(v);
      ctx.beginPath(); ctx.moveTo(PL, y); ctx.lineTo(PR, y);
      ctx.strokeStyle = v === 0 ? '#BCA996' : '#E5D6C5';
      ctx.lineWidth = v === 0 ? 1.4 : 1;
      ctx.stroke();
      ctx.textAlign = 'right';
      ctx.fillStyle = '#5C4D42'; ctx.font = '600 11px ui-monospace,monospace';
      ctx.fillText(`${v}%`, PL - 8, y + 4);
    }
    ctx.textAlign = 'left';

    /* Eixo X a cada 5 anos */
    const yStartTick = Math.ceil(Number(anoIni) / 5) * 5;
    const yEndTick = Number(anoFim);
    ctx.fillStyle = '#5C4D42'; ctx.font = '600 11px ui-monospace,monospace';
    ctx.textAlign = 'center';
    for (let yr = yStartTick; yr <= yEndTick; yr += 5) {
      const x = xOfYm(`${yr}-01`);
      if (x >= PL && x <= PR) {
        ctx.beginPath(); ctx.moveTo(x, PB); ctx.lineTo(x, PB + 5); ctx.strokeStyle = '#BCA996'; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillText(String(yr), x, PB + 19);
      }
    }
    ctx.textAlign = 'left';

    /* Linha Inflação EUA (CPI YoY) — Ocre */
    ctx.beginPath();
    let startedCpi = false;
    for (const [ym, , cpiVal] of pts) {
      if (cpiVal == null || !Number.isFinite(cpiVal)) { startedCpi = false; continue; }
      const x = xOfYm(ym), y = yOf(cpiVal);
      if (!startedCpi) { ctx.moveTo(x, y); startedCpi = true; }
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = '#D99B26'; ctx.lineWidth = 1.9; ctx.stroke();

    /* Linha US 10Y Treasury Yield — Azul petróleo FT */
    ctx.beginPath();
    let startedY = false;
    for (const [ym, yVal] of pts) {
      if (yVal == null || !Number.isFinite(yVal)) continue;
      const x = xOfYm(ym), y = yOf(yVal);
      if (!startedY) { ctx.moveTo(x, y); startedY = true; }
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = '#0D7680'; ctx.lineWidth = 2.3; ctx.stroke();

    /* Legenda no canto superior direito */
    roundRect(ctx, PR - 216, PT + 6, 210, 62, 8);
    ctx.fillStyle = 'rgba(255, 241, 229, 0.94)'; ctx.fill(); ctx.strokeStyle = '#E2D0BC'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#0D7680'; ctx.fillRect(PR - 204, PT + 20, 14, 3);
    ctx.fillStyle = '#1A1A1A'; ctx.font = '700 11px system-ui,-apple-system,sans-serif'; ctx.fillText('US 10Y Treasury Yield (%)', PR - 184, PT + 25);
    ctx.fillStyle = '#D99B26'; ctx.fillRect(PR - 204, PT + 37, 14, 3);
    ctx.fillStyle = '#1A1A1A'; ctx.fillText('Inflação EUA (CPI 12m %)', PR - 184, PT + 42);
    ctx.fillStyle = 'rgba(148, 138, 128, 0.45)'; ctx.fillRect(PR - 204, PT + 50, 14, 10);
    ctx.fillStyle = '#5C4D42'; ctx.font = '600 11px system-ui,-apple-system,sans-serif'; ctx.fillText('Período de recessão (NBER)', PR - 184, PT + 59);

    /* Marcos históricos (posicionados sem colisão) */
    const ptMap = new Map(pts.map((p) => [p[0], p]));
    const marcos = [
      { ym: '1971-08', idx: 1, dx: -16, dy: 122, align: 'left', l1: 'Fim Bretton Woods', l2: '(1971 · fim do ouro)' },
      { ym: '1974-09', idx: 2, dx: -12, dy: -98, align: 'left', l1: '1º Choque Petróleo', l2: '(1973–74 · alta inflação)' },
      { ym: '1981-09', idx: 1, dx: 26, dy: -2, align: 'left', l1: 'Choque Volcker (1981)', l2: `Pico histórico: ${fmtPct2(at.pico_us10y?.valor)}` },
      { ym: '1994-06', idx: 1, dx: -24, dy: -76, align: 'center', l1: 'Grande Moderação', l2: '(desinflação anos 90)' },
      { ym: '2001-06', idx: 1, dx: 6, dy: -104, align: 'center', l1: 'Bolha Dotcom', l2: '(cortes 2001–03)' },
      { ym: '2009-03', idx: 2, dx: -36, dy: 24, align: 'center', l1: 'Crise 2008', l2: '(CPI negativo + QE)' },
      { ym: '2013-09', idx: 1, dx: -12, dy: 96, align: 'center', l1: 'Taper Tantrum', l2: '(2013)' },
      { ym: '2020-07', idx: 1, dx: -22, dy: 62, align: 'center', l1: 'Covid-19 (2020)', l2: `Piso: ${fmtPct2(at.minimo_us10y?.valor)}` },
      { ym: '2023-10', idx: 1, dx: -74, dy: -116, align: 'center', l1: 'Pós-Covid & Ciclo Atual', l2: '(2022–26 · emissão + IA)' },
    ];
    for (const m of marcos) {
      const p = ptMap.get(m.ym);
      const val = p?.[m.idx] ?? p?.[1];
      if (val == null) continue;
      const ax = xOfYm(m.ym), ay = yOf(val);
      const tx = Math.max(PL + 48, Math.min(PR - 55, ax + m.dx));
      const ty = Math.max(PT + 18, Math.min(PB - 24, ay + m.dy));
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(tx, ty + (m.dy > 0 ? -10 : 6));
      ctx.strokeStyle = 'rgba(92, 77, 66, 0.55)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.beginPath(); ctx.arc(ax, ay, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = m.idx === 2 ? '#C68A18' : '#0D7680'; ctx.fill();
      ctx.textAlign = m.align;
      ctx.fillStyle = '#1A1A1A'; ctx.font = '700 10px system-ui,-apple-system,sans-serif';
      ctx.fillText(m.l1, tx, ty);
      if (m.l2) { ctx.fillStyle = '#5C4D42'; ctx.font = '600 9.5px system-ui,-apple-system,sans-serif'; ctx.fillText(m.l2, tx, ty + 12); }
    }
    ctx.textAlign = 'left';

    /* v1402: marcos automáticos detectados por regra fixa em séries FRED (zero IA) */
    const autos = Array.isArray(dados.marcos_automaticos) ? dados.marcos_automaticos.slice(-2) : [];
    autos.forEach((m, i) => {
      const p = ptMap.get(m.ym) || pts[pts.length - 1];
      const val = m.serie === 'cpi' ? (p?.[2] ?? p?.[1]) : (p?.[1] ?? p?.[2]);
      if (val == null || !m.titulo) return;
      const ax = Math.min(PR, xOfYm(m.ym)), ay = yOf(val);
      const tx = PR - 14, ty = PT + 96 + i * 38;
      ctx.font = '800 10px system-ui,-apple-system,sans-serif';
      const wTxt = Math.max(ctx.measureText(m.titulo).width, ctx.measureText(m.detalhe || '').width) + 16;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(tx - wTxt / 2, ty + 10);
      ctx.strokeStyle = 'rgba(146, 64, 14, 0.7)'; ctx.lineWidth = 1; ctx.stroke();
      roundRect(ctx, tx - wTxt, ty - 4, wTxt, 30, 6);
      ctx.fillStyle = '#FEF3C7'; ctx.fill(); ctx.strokeStyle = '#92400E'; ctx.stroke();
      ctx.beginPath(); ctx.arc(ax, ay, 4, 0, Math.PI * 2); ctx.fillStyle = '#92400E'; ctx.fill();
      ctx.textAlign = 'right'; ctx.fillStyle = '#92400E';
      ctx.fillText(m.titulo, tx - 8, ty + 9);
      ctx.font = '600 9px system-ui,-apple-system,sans-serif';
      ctx.fillText(`${m.detalhe || ''} · auto ${m.fonte || 'FRED'}`, tx - 8, ty + 21);
    });
    ctx.textAlign = 'left';

    /* Badges da leitura mais recente na margem direita */
    let yUs = at.us10y != null ? yOf(at.us10y) : null;
    let yCp = at.cpi_yoy != null ? yOf(at.cpi_yoy) : null;
    if (yUs != null && yCp != null && Math.abs(yUs - yCp) < 22) {
      if (yUs <= yCp) { yUs -= 11; yCp += 11; } else { yCp -= 11; yUs += 11; }
    }
    if (yUs != null) {
      roundRect(ctx, PR + 6, yUs - 10, 56, 20, 4); ctx.fillStyle = '#0D7680'; ctx.fill();
      ctx.textAlign = 'center'; ctx.fillStyle = '#FFFFFF'; ctx.font = '800 11px ui-monospace,monospace';
      ctx.fillText(fmtPct2(at.us10y), PR + 34, yUs + 4);
    }
    if (yCp != null) {
      roundRect(ctx, PR + 6, yCp - 10, 56, 20, 4); ctx.fillStyle = '#C68A18'; ctx.fill();
      ctx.textAlign = 'center'; ctx.fillStyle = '#FFFFFF'; ctx.font = '800 11px ui-monospace,monospace';
      ctx.fillText(fmtPct2(at.cpi_yoy), PR + 34, yCp + 4);
    }
    ctx.textAlign = 'left';

    /* Rodapé */
    ctx.fillStyle = '#5C4D42'; ctx.font = '600 11px system-ui,-apple-system,sans-serif';
    ctx.fillText('Fontes oficiais: FRED / St. Louis Fed (GS10, DGS10, CPIAUCSL, USREC · NBER) · Atualização automática em dias úteis · Zero Supabase', 40, H - 22);
    return cv.toDataURL('image/png');
  }

  async function baixarOuCompartilhar(dataUrl, filename, titulo) {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const file = new File([blob], filename, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: titulo }); return; } catch (_) { /* usuário cancelou ou fallback */ }
    }
    const url = URL.createObjectURL(blob);
    const a = d.createElement('a'); a.href = url; a.download = filename; d.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  async function abrirCard(tipo, eventoId = 'atual') {
    let dataUrl = '', caption = '', filename = 'pulso-card.png', tituloMod = 'Card do Pulso', arcDados = null;
    let mktDataUrl = '', mktCaption = '';
    try {
      if (tipo === 'medo') {
        const snt = await lerPublico('/v1/sentimento', 15 * 6e4);
        dataUrl = desenharCardMedoGanancia(snt);
        tituloMod = 'Card Medo & Ganância Diário'; filename = 'medo-ganancia-pulso.png';
        caption = ['🌡️ <b>Medo &amp; Ganância · Pulso do Mercado</b>', snt?.b3?.valor != null ? `🇧🇷 B3: <b>${Math.round(snt.b3.valor)}</b> (${snt.b3.rotulo || rotSent(snt.b3.valor)})` : '', snt?.eua?.valor != null ? `🇺🇸 EUA: <b>${Math.round(snt.eua.valor)}</b> (${snt.eua.rotulo || rotSent(snt.eua.valor)})` : '', snt?.cripto?.valor != null ? `₿ Cripto: <b>${Math.round(snt.cripto.valor)}</b> (${snt.cripto.rotulo || rotSent(snt.cripto.valor)})` : ''].filter(Boolean).join('\n');
      } else if (tipo === 'calendario') {
        const semParam = new Date().getDay() === 6 ? '?semana=1' : '';
        const ag = await lerPublico('/v1/agenda' + semParam, 30 * 6e4);
        dataUrl = desenharCalendarioJornal(ag);
        tituloMod = 'Calendário Macro da Semana (Folha de Jornal)'; filename = 'calendario-macro-semana.png';
        caption = '📰 <b>Calendário Macro da Semana</b>\nOs principais indicadores de Brasil, EUA, Zona do Euro e China em formato folha de jornal.\n<i>Diário de Trader</i>';
      } else if (tipo === 'focus') {
        let resp = null;
        for (const u of [
          'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/focus-ipca.json',
          './dados-publicos/focus-ipca.json',
        ]) {
          try {
            const r = await fetch(u, { cache: 'no-cache' });
            if (r.ok) { const j = await r.json(); if (j?.series && Object.keys(j.series).length) { resp = j; break; } }
          } catch {}
        }
        const series = resp?.series || {};
        if (!Object.keys(series).length) throw new Error('Série Focus indisponível agora.');
        dataUrl = desenharFocusBloomberg(series);
        tituloMod = 'Boletim Focus · Expectativas IPCA'; filename = 'focus-ipca-bloomberg.png';
        const ult = Object.keys(series).sort().map((a) => { const u = series[a]?.[series[a].length - 1]; return u ? `${a}: <b>${u.v.toFixed(2).replace('.', ',')}%</b>` : ''; }).filter(Boolean).join(' · ');
        caption = `📈 <b>Boletim Focus · Expectativas IPCA</b>\n${ult}\n<i>Fonte: Banco Central do Brasil</i>`;
      } else if (tipo === 'arcabouco') {
        let dados = null;
        for (const u of [
          'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/arcabouco-fiscal.json',
          './dados-publicos/arcabouco-fiscal.json',
        ]) {
          try {
            const r = await fetch(u, { cache: 'no-cache' });
            if (r.ok) { const j = await r.json(); if (j?.rtn?.despesa_real_anual?.length) { dados = j; break; } }
          } catch {}
        }
        if (!dados) throw new Error('Dados do Monitor Fiscal indisponíveis agora.');
        arcDados = dados;
        dataUrl = desenharArcaboucoFiscal(dados);
        mktDataUrl = desenharImpactoMercadoFiscal(dados);
        tituloMod = 'Monitor do Arcabouço Fiscal (Promessa, Realidade e Expectativa)'; filename = 'monitor-arcabouco-fiscal.png';
        const ult = dados.rtn.despesa_real_anual[dados.rtn.despesa_real_anual.length - 1];
        const mm4 = dados.rtn.mm4_completos_total;
        const mm4Jan = dados.rtn.mm4_janela_completa || '2022–2025';
        const imp = dados.impacto_mercado;
        const prop = dados.proposta_2027;
        const nomStr = imp?.resultado_nominal_12m_pib != null && imp?.juros_nominais_12m_pib != null
          ? `Nominal 12m: <b>${imp.resultado_nominal_12m_pib.toFixed(2).replace('.', ',')}% PIB</b> · Juros Nominais: <b>${imp.juros_nominais_12m_pib.toFixed(2).replace('.', ',')}% PIB</b> · DBGG: <b>${imp.dbgg_obs_pib?.toFixed(2).replace('.', ',')}%</b> · DLSP: <b>${imp.dlsp_obs_pib?.toFixed(2).replace('.', ',')}%</b>\n`
          : '';
        const linhas = (dados.placar || []).slice(0, 4).map((p) => `• [${p.categoria}] ${p.indicador}: <b>${p.realizado}</b> → <b>${p.status}</b>`).join('\n');
        caption = `🏛️ <b>Monitor do Arcabouço Fiscal · Sustentabilidade &amp; Mercado</b>\nDespesa Sujeita LC 200 (${ult?.meses || 10}m): <b>${fmtPct(ult?.sujeita_cresc_real)}</b> (teto +2,5%) · Total: <b>${fmtPct(ult?.cresc_real)}</b> · MM4 (${mm4Jan}): <b>${fmtPct(mm4)}</b>\n${nomStr}${linhas}\n📌 <i>Proposta 2027 (${prop?.status_legislativo || 'ANUNCIADA'} · Plano_PEC_v3): R$ 161,2 bi em 2027 (LC 239 R$ 60,8 + PEC R$ 78,4 + PL/Dec R$ 22,0) · R$ 645,9 bi (2027–2030) · 50%/50% Primário/Fundo Inv. · R$ 0 realizado</i>\n<i>Fontes: Tesouro Nacional (RTN ${dados.rtn.rtn_label}), BCB (SGS + Focus), IBGE e Min. Fazenda</i>`;
        mktCaption = `📈 <b>Impacto no Mercado &amp; Sustentabilidade Fiscal</b>\n${nomStr}Dólar PTAX: <b>R$ ${imp?.dolar_ptax?.toFixed(2).replace('.', ',') || '—'}</b> · Selic: <b>${imp?.selic_meta?.toFixed(2).replace('.', ',') || '—'}%</b> · Juro Real: <b>${imp?.juro_real_expost?.toFixed(2).replace('.', ',') || '—'}%</b>\n⚖️ LC 200: <b>${dados.lc200_analise?.status || 'ALERTA DE EXECUÇÃO'}</b> · Proposta 2027: <b>${prop?.status_legislativo || 'ANUNCIADA'}</b>\n<i>Fontes: BCB (SGS + Focus), Tesouro Nacional e Min. Fazenda</i>`;
      } else if (tipo === 'us10y') {
        let dados = null;
        for (const u of [
          'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/us10y-historia.json',
          './dados-publicos/us10y-historia.json',
        ]) {
          try {
            const r = await fetch(u, { cache: 'no-cache' });
            if (r.ok) { const j = await r.json(); if (Array.isArray(j?.pontos) && j.pontos.length) { dados = j; break; } }
          } catch {}
        }
        if (!dados) throw new Error('Série histórica US 10Y indisponível agora.');
        dataUrl = desenharUs10yHistoria(dados);
        tituloMod = 'O Juro Que Governa o Mundo · US 10Y × Inflação EUA (1965–Hoje)';
        filename = 'us10y-historia-1965.png';
        const at = dados.atual || {};
        const fmtN2 = (v) => (v == null ? '—' : `${Number(v).toFixed(2).replace('.', ',')}%`);
        const fmtS2 = (v) => (v == null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2).replace('.', ',')}%`);
        caption = `🇺🇸 <b>O Juro Que Governa o Mundo · US 10Y (${dados.inicio?.slice(0, 4) || '1965'}–${dados.fim?.slice(0, 4) || 'Hoje'})</b>\nUS 10Y atual: <b>${fmtN2(at.us10y)}</b> (${at.us10y_data || ''}) · CPI 12m: <b>${fmtN2(at.cpi_yoy)}</b> (${at.cpi_data || ''})\nJuro Real implícito: <b>${fmtS2(at.juro_real)}</b> · Percentil histórico: <b>${at.percentil_us10y ?? '—'}º</b> (Média ${fmtN2(at.media_historica_us10y)})\n${(() => { const ma = (dados.marcos_automaticos || []).slice(-1)[0]; return ma ? `📌 Último marco auto (${ma.fonte || 'FRED'}): <b>${ma.titulo}</b> · ${ma.detalhe || ma.ym}\n` : ''; })()}<i>Fonte: FRED / St. Louis Fed (GS10, DGS10, CPIAUCSL, USREC · NBER)</i>`;
      } else {
        const mk = tipo === 'saz_us' ? 'US' : 'BR';
        const ev = EVENTOS.find((e) => e.id === eventoId) || EVENTOS[0];
        const mesNum = ev.mes || (new Date().getMonth() + 1);
        const dados = await lerPublico(`/v1/macro?modo=${mk === 'US' ? 'sazonal_us' : 'sazonal'}`, 36e5);
        const stats = statsSerie(extrairSerieMes(dados, mesNum, 30));
        if (!stats) { alert('Série sazonal indisponível agora. Tente novamente em instantes.'); return; }
        const nomeAtivo = mk === 'US' ? 'S&P 500' : 'Ibovespa';
        const titulo = ev.mes ? `${ev.label.replace(/^[^\wÀ-ÿ]+\s*/, '')} · ${nomeAtivo}` : `Retorno de ${MESES[mesNum - 1]}, ano a ano · ${nomeAtivo}`;
        dataUrl = desenharCardSazonal({ mercado: mk, titulo, stats, tag: ev.tag, fonte: mk === 'US' ? 'Fonte: Yahoo Finance (S&P 500 · últimos 30 anos em USD).' : 'Fonte: B3 / Yahoo Finance (Ibovespa · fechamento ajustado em reais).' });
        tituloMod = titulo; filename = `sazonalidade-${mk.toLowerCase()}-m${mesNum}.png`;
        caption = `${mk === 'US' ? '🇺🇸' : '🇧🇷'} <b>${titulo}</b>\nMédia: <b>${fmtPct(stats.media)}</b> · Mediana: <b>${fmtPct(stats.mediana)}</b> · Positivos: <b>${stats.pctPos.toFixed(1).replace('.', ',')}%</b> (${stats.pos} altas / ${stats.neg} quedas)\nMelhor: <b>${stats.melhor.ano} (${fmtPct(stats.melhor.val)})</b> · Pior: <b>${stats.pior.ano} (${fmtPct(stats.pior.val)})</b>`;
      }
      mostrarModal({ dataUrl, caption, filename, tituloMod, tipo, eventoId, arcDados, mktDataUrl, mktCaption });
    } catch (err) {
      alert('Não foi possível gerar o card agora: ' + (err?.message || err));
    }
  }

  function mostrarModal({ dataUrl, caption, filename, tituloMod, tipo, eventoId, arcDados, mktDataUrl, mktCaption }) {
    d.getElementById('dt1361-modal')?.remove();
    const claro = d.documentElement.getAttribute('data-v427-tema') === 'claro';
    const wrap = d.createElement('div');
    wrap.id = 'dt1361-modal';
    wrap.setAttribute('data-noclaro', '1');
    wrap.style.cssText = `position:fixed;inset:0;z-index:9600;background:${claro ? 'rgba(15,23,42,.56)' : 'rgba(4,7,13,.84)'};backdrop-filter:blur(8px);display:grid;place-items:center;padding:16px`;
    const optCss = claro ? 'background:#FFFFFF;color:#0F172A' : 'background:#0F172A;color:#F8FAFC';
    const selHtml = (tipo === 'saz_br' || tipo === 'saz_us')
      ? `<select id="dt1361-ev" style="padding:7px 10px;border-radius:10px;${claro ? 'background:#F8FAFC;color:#0F172A;border:1px solid #CBD5E1' : 'background:rgb(var(--gf-nvb,15 23 42)/1);color:#F8FAFC;border:1px solid rgba(255,255,255,.16)'};font-size:12.5px;font-weight:600">${EVENTOS.map((e) => `<option value="${e.id}" style="${optCss}"${e.id === eventoId ? ' selected' : ''}>${e.label}</option>`).join('')}</select>`
      : '';
    const tabOnCss = claro
      ? 'background:#0F172A;color:#FFFFFF;border:1px solid #0F172A'
      : 'background:#F59E0B;color:#0F172A;border:1px solid #F59E0B';
    const tabOffCss = claro
      ? 'background:#F1F5F9;color:#334155;border:1px solid #CBD5E1'
      : 'background:rgba(255,255,255,.06);color:#CBD5E1;border:1px solid rgba(255,255,255,.16)';
    const tabBarHtml = (tipo === 'arcabouco' && arcDados)
      ? `<div id="dt1361-tabs" style="display:flex;gap:6px;margin-bottom:10px;flex-wrap:wrap;align-items:center">
          <button type="button" data-p1361-tab="card" style="min-height:34px;padding:5px 12px;border-radius:10px;font-size:12px;font-weight:800;cursor:pointer;${tabOnCss}">🏛️ Monitor Fiscal</button>
          <button type="button" data-p1361-tab="mkt" style="min-height:34px;padding:5px 12px;border-radius:10px;font-size:12px;font-weight:800;cursor:pointer;${tabOffCss}">📈 Impacto no Mercado</button>
          <button type="button" id="dt1361-btn-met" style="margin-left:auto;min-height:30px;padding:4px 10px;border-radius:8px;font-size:11px;font-weight:700;cursor:pointer;background:transparent;border:1px dashed ${claro ? '#94A3B8' : 'rgba(148,163,184,.45)'};color:${claro ? '#475569' : '#94A3B8'}">📐 Metodologia do Termômetro</button>
        </div>`
      : '';
    const cardCss = claro
      ? 'background:#FFFFFF;border:1px solid #CBD5E1;color:#0F172A;box-shadow:0 24px 60px rgba(15,23,42,.24)'
      : 'background:linear-gradient(180deg,#161E2E,#0C111C);border:1px solid rgba(255,255,255,.12);color:#F8FAFC;box-shadow:0 24px 60px rgba(0,0,0,.6)';
    wrap.innerHTML = `<div class="dt1361-card" style="width:min(820px,100%);max-height:92vh;overflow:auto;${cardCss};border-radius:18px;padding:16px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap">
        <b style="font-size:15px">${tituloMod}</b>
        <div style="display:flex;gap:8px;align-items:center">${selHtml}<button type="button" id="dt1361-x" class="btn s" aria-label="Fechar" style="min-height:40px;min-width:40px;padding:4px 10px">✕</button></div>
      </div>
      ${tabBarHtml}
      <div id="dt1361-pane-card"><img src="${dataUrl}" alt="${tituloMod}" style="width:100%;height:auto;border-radius:12px;border:1px solid ${claro ? '#E2E8F0' : 'rgba(255,255,255,.1)'};display:block"/></div>
      ${(tipo === 'arcabouco' && arcDados) ? `<div id="dt1361-pane-mkt" style="display:none">${htmlAbaImpactoMercado(arcDados, claro)}</div>` : ''}
      <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;align-items:center">
        <button type="button" id="dt1361-dl" class="btn s">⬇ Salvar / Compartilhar PNG</button>
        <button type="button" id="dt1361-tg" class="btn">✈ Enviar p/ Telegram</button>
        <span id="dt1361-st" style="font-size:12px;color:${claro ? '#475569' : '#94A3B8'}"></span>
      </div>
    </div>`;
    d.body.appendChild(wrap);
    let abaAtiva = 'card';
    const getAtivo = () => (abaAtiva === 'mkt' && mktDataUrl
      ? { url: mktDataUrl, file: 'impacto-mercado-fiscal.png', tit: 'Impacto no Mercado & Sustentabilidade Fiscal', cap: mktCaption || caption }
      : { url: dataUrl, file: filename, tit: tituloMod, cap: caption });
    const ativarAba = (alvo) => {
      abaAtiva = alvo;
      wrap.querySelectorAll('#dt1361-tabs button[data-p1361-tab]').forEach((b) => {
        const on = b.getAttribute('data-p1361-tab') === abaAtiva;
        b.style.cssText = `min-height:34px;padding:5px 12px;border-radius:10px;font-size:12px;font-weight:800;cursor:pointer;${on ? tabOnCss : tabOffCss}`;
      });
      const pc = wrap.querySelector('#dt1361-pane-card'), pm = wrap.querySelector('#dt1361-pane-mkt');
      if (pc) pc.style.display = abaAtiva === 'card' ? '' : 'none';
      if (pm) pm.style.display = abaAtiva === 'mkt' ? '' : 'none';
    };
    wrap.querySelectorAll('#dt1361-tabs button[data-p1361-tab]').forEach((bt) => {
      bt.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        ativarAba(bt.getAttribute('data-p1361-tab') || 'card');
      });
    });
    wrap.querySelector('#dt1361-btn-met')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      ativarAba('mkt');
      const det = wrap.querySelector('#dt1361-det-met');
      if (det) { det.open = true; det.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
    });
    wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.id === 'dt1361-x') wrap.remove(); });
    wrap.querySelector('#dt1361-ev')?.addEventListener('change', (e) => { wrap.remove(); void abrirCard(tipo, e.target.value); });
    wrap.querySelector('#dt1361-dl')?.addEventListener('click', () => { const a = getAtivo(); void baixarOuCompartilhar(a.url, a.file, a.tit); });
    wrap.querySelector('#dt1361-tg')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget, st = wrap.querySelector('#dt1361-st'), a = getAtivo();
      btn.disabled = true; st.style.color = claro ? '#475569' : '#94A3B8'; st.textContent = 'Enviando card PNG…';
      try {
        const r = await fetch(`${WORKER_BASE}/v1/telegram/foto`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: `pulso-${tipo}-${abaAtiva}-${Date.now()}`,
            tipo: 'pulso_card',
            somenteFoto: true,
            forcar: true,
            filename: a.file,
            caption: a.cap,
            pngBase64: a.url.replace(/^data:image\/\w+;base64,/, ''),
          }),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || j?.ok === false) throw new Error(j?.erro || j?.error || `HTTP ${r.status}`);
        st.style.color = claro ? '#15803D' : '#34D399'; st.textContent = '✓ Card enviado no Telegram!';
      } catch (err) {
        st.style.color = claro ? '#B91C1C' : '#F87171'; st.textContent = err?.message || 'Erro ao enviar no Telegram.';
      } finally { btn.disabled = false; }
    });
  }

  function montarBarra() {
    const app = d.querySelector('#app:not(.v503-fantasma)');
    if (!app || app.querySelector('#dt1361-pulso-bar')) return;
    const alvoPulso = app.querySelector('.sw9hd, #sntbox');
    const alvoAgenda = app.querySelector('#dt970-ag-bar, #agbox');
    const alvo = alvoPulso || alvoAgenda;
    if (!alvo) return;
    const bar = d.createElement('div');
    bar.id = 'dt1361-pulso-bar';
    bar.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 10px;padding:8px 10px;border-radius:14px;background:rgba(245,158,11,.08);border:1px solid rgba(245,158,11,.25);align-items:center';
    bar.innerHTML = alvoPulso
      ? `<span class="dt1361-bar-lbl" style="font-size:11.5px;font-weight:700;color:var(--gf-amb-tx,#FDE68A);margin-right:4px">✈ Cards p/ Telegram:</span>
        <button type="button" class="btn s" data-p1361="saz_br" style="min-height:32px;padding:4px 10px;font-size:12px">📊 Sazonal BR</button>
        <button type="button" class="btn s" data-p1361="saz_us" style="min-height:32px;padding:4px 10px;font-size:12px">🇺🇸 Sazonal EUA</button>
        <button type="button" class="btn s" data-p1361="medo" style="min-height:32px;padding:4px 10px;font-size:12px">🌡️ Medo &amp; Ganância</button>
        <button type="button" class="btn s" data-p1361="focus" style="min-height:32px;padding:4px 10px;font-size:12px">📈 Focus IPCA</button>
        <button type="button" class="btn s" data-p1361="us10y" style="min-height:32px;padding:4px 10px;font-size:12px">🇺🇸 Treasury 10Y (1965)</button>
        <button type="button" class="btn s" data-p1361="arcabouco" style="min-height:32px;padding:4px 10px;font-size:12px">🏛️ Arcabouço Fiscal</button>
        <button type="button" class="btn s" data-p1361="calendario" style="min-height:32px;padding:4px 10px;font-size:12px">📰 Calendário Jornal</button>`
      : `<span class="dt1361-bar-lbl" style="font-size:11.5px;font-weight:700;color:var(--gf-amb-tx,#FDE68A);margin-right:4px">✈ Card da Semana:</span>
        <button type="button" class="btn s" data-p1361="calendario" style="min-height:32px;padding:4px 10px;font-size:12px">📰 Gerar Folha de Jornal (PNG / Telegram)</button>`;
    alvo.insertAdjacentElement('afterend', bar);
  }

  d.addEventListener('click', (e) => {
    const bt = e.target?.closest?.('[data-p1361]');
    if (!bt) return;
    void abrirCard(bt.dataset.p1361, 'atual');
  });
  /* v1457: a barra entra no mesmo quadro da tela (antes vinha um quadro depois e empurrava os cards do Pulso, que pareciam piscar). */
  w.TraderUI?.onRender?.('pulso-cards-v1361', montarBarra);
  d.addEventListener('diario:render', montarBarra);
  if (d.readyState !== 'loading') montarBarra();

  w.DiarioPulsoCards = Object.freeze({ abrirCard, desenharCardSazonal, desenharCardMedoGanancia, desenharCalendarioJornal, desenharFocusBloomberg, desenharArcaboucoFiscal, desenharImpactoMercadoFiscal, desenharUs10yHistoria, EVENTOS });
})(window, document);
