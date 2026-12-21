/* v1675 — Caixinha de cotação ao passar o mouse (só PC, com mouse).
 * Em qualquer linha, fita ou ícone que identifique um ativo (data-market-symbol, data-tv, data-s, data-ticker,
 * data-tk, data-ativo, .ta-avatar[data-ticker]) mostra: último, variação, abertura, máxima, mínima,
 * fechamento anterior, amplitude, volume e fonte/hora. Usa os mesmos dados da tela (DiarioMarketData,
 * DiarioPreco, Profit da ponte e listas da Cloudflare); não faz pedido novo. Enquanto aberta, segue o preço vivo.
 */
(function (w, d) {
  'use strict';
  if (!w || !d || w.DiarioHoverCotacao) return;
  const podeHover = () => { try { return w.matchMedia('(hover:hover) and (pointer:fine)').matches; } catch { return false; } };
  const SEL = '[data-market-symbol],[data-tv],.ti[data-s],[data-ticker],[data-tk],[data-ativo],[data-hc-tk]';
  const num = (x) => (x === null || x === undefined || x === '' ? null : (Number.isFinite(+x) && +x !== 0 ? +x : null));
  const fmt = (v, dp) => (v == null ? '—' : v.toLocaleString('pt-BR', { minimumFractionDigits: dp, maximumFractionDigits: dp }));
  const casas = (px) => (px == null ? 2 : px >= 1000 ? 2 : px >= 10 ? 2 : px >= 1 ? 3 : 4);
  const vol = (v) => { if (v == null) return '—'; const a = Math.abs(v); return a >= 1e9 ? fmt(v / 1e9, 2) + ' bi' : a >= 1e6 ? fmt(v / 1e6, 2) + ' mi' : a >= 1e3 ? fmt(v / 1e3, 1) + ' mil' : fmt(v, 0); };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function chaveDe(el) {
    const a = el.closest(SEL);
    if (!a) return null;
    const v = a.getAttribute('data-hc-tk') || a.getAttribute('data-market-symbol') || a.getAttribute('data-tv') || a.getAttribute('data-s') ||
      a.getAttribute('data-ticker') || a.getAttribute('data-tk') || a.getAttribute('data-ativo');
    if (!v || v.length > 24) return null;
    return { alvo: a, sym: String(v).trim(), nome: a.getAttribute('data-nome') || '' };
  }
  /** Junta os dados do ativo das fontes já carregadas. Função pura sobre o que recebe (para teste). */
  function dadosDe(sym, fontes = {}) {
    const md = fontes.md, preco = fontes.preco, cq = fontes.cq || {};
    const S = String(sym).toUpperCase();
    const curto = S.replace(/^[A-Z_]+:/, '');
    let q = null, extra = {};
    try { if (md?.has?.(S)) q = md.get(S); else if (md?.has?.(curto)) q = md.get(curto); } catch { q = null; }
    if (!q && /^[A-Z][A-Z0-9]{3}\d{1,2}$/.test(curto) && preco?.get) { const p = preco.get(curto, 'BR'); if (p) q = { px: p.px, d1: p.d1, fechamentoAnterior: p.ant, horarioPreco: p.at, fonte: p.fonte }; extra = preco._memo?.['BR:' + curto] || {}; }
    if (!q && /^[A-Z][A-Z0-9.-]{0,6}$/.test(curto) && preco?.get) { const p = preco.get(curto, 'US'); if (p) q = { px: p.px, d1: p.d1, fechamentoAnterior: p.ant, horarioPreco: p.at, fonte: p.fonte }; extra = preco._memo?.['US:' + curto] || {}; }
    // Linha das listas (TradingView/Cloudflare) e Profit da ponte completam abertura, máxima e mínima.
    let linha = null;
    for (const g of Object.values(cq.d || {})) { const r = (g?.itens || []).find((x) => x && (x.s === S || x.c === curto)); if (r) { linha = r; break; } }
    const pfK = [q?.tk, String(q?.simboloFonte || '').replace(/^[A-Z_]+:/, ''), curto, { '^BVSP': 'IBOV', BVSP: 'IBOV', 'WIN1!': 'WINFUT', 'WDO1!': 'WDOFUT', WIN: 'WINFUT', WDO: 'WDOFUT' }[curto]].filter(Boolean);
    const pf = pfK.map((k) => cq.pf?.[k]).find((r) => r && r.px > 0) || null;
    if (!q && linha) q = { px: linha.px, d1: linha.d1, fechamentoAnterior: linha.fechamentoAnterior, horarioPreco: linha.horarioPreco, fonte: linha.fonte, atrasoSeg: linha.atrasoSeg };
    if (!q || !(num(q.px) > 0)) return null;
    const px = num(q.px);
    const deProfit = /profit/i.test(String(q.fonte || q.source || '')) && pf;
    const base = deProfit ? pf : { ...extra, ...(linha || {}), ...q };
    const ant = num(q.fechamentoAnterior) ?? num(base.fec) ?? (num(q.d1) != null ? px / (1 + q.d1 / 100) : null);
    let max = num(base.max), min = num(base.min);
    if (max != null) max = Math.max(max, px);
    if (min != null) min = Math.min(min, px);
    return {
      sym: curto, px, d1: num(q.d1 ?? q.chg) ?? (ant ? (px / ant - 1) * 100 : null), ant,
      abe: num(base.abe), max, min, vol: num(base.vol), neg: num(base.neg),
      fonte: q.fonte || q.source || 'TradingView', em: q.horarioPreco || q.priceAt || q.dadoEm || q.at || null,
      atrasoSeg: num(q.atrasoSeg) || 0, fechado: !!q.fechado,
    };
  }
  let caixa = null, atual = null, timer = 0, vivo = 0;
  function garanteCaixa() {
    if (caixa) return caixa;
    caixa = d.createElement('div');
    caixa.id = 'hc1675';
    caixa.setAttribute('role', 'tooltip');
    caixa.hidden = true;
    d.body.appendChild(caixa);
    return caixa;
  }
  function html(x, nome) {
    const dp = casas(x.px), tom = x.d1 == null ? '' : x.d1 > 0 ? 'up' : x.d1 < 0 ? 'dn' : '';
    const sinal = x.d1 == null ? '—' : (x.d1 > 0 ? '+' : x.d1 < 0 ? '−' : '') + fmt(Math.abs(x.d1), 2) + '%';
    const amp = x.max && x.min ? fmt((x.max / x.min - 1) * 100, 2) + '%' : '—';
    const hora = x.em ? new Date(x.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }) : '';
    const estado = x.fechado ? 'FECHADO' : x.atrasoSeg > 0 ? 'atraso ' + Math.round(x.atrasoSeg / 60) + ' min' : /profit|binance|tempo real|finnhub/i.test(x.fonte) ? 'AO VIVO' : '';
    const pos = x.max && x.min && x.max > x.min ? Math.max(0, Math.min(100, ((x.px - x.min) / (x.max - x.min)) * 100)) : null;
    const lin = (k, v) => '<div><span>' + k + '</span><b>' + v + '</b></div>';
    return '<div class="hc-top"><b>' + esc(x.sym) + '</b>' + (nome ? '<small>' + esc(nome) + '</small>' : '') + '</div>' +
      '<div class="hc-px"><strong>' + fmt(x.px, dp) + '</strong><em class="' + tom + '">' + sinal + '</em></div>' +
      (pos != null ? '<div class="hc-faixa" aria-label="Posição do preço entre a mínima e a máxima do dia"><i style="left:' + pos.toFixed(1) + '%"></i></div>' : '') +
      '<div class="hc-kv">' + lin('Abertura', fmt(x.abe, dp)) + lin('Máxima', fmt(x.max, dp)) + lin('Mínima', fmt(x.min, dp)) + lin('Fech. anterior', fmt(x.ant, dp)) + lin('Amplitude', amp) + lin(x.vol != null ? 'Volume' : 'Negócios', x.vol != null ? vol(x.vol) : x.neg != null ? fmt(x.neg, 0) : '—') + '</div>' +
      '<div class="hc-pe">' + esc(x.fonte) + (hora ? ' · ' + hora : '') + (estado ? ' · <b>' + estado + '</b>' : '') + '</div>';
  }
  function fontes() { let cq = null; try { cq = typeof CQ !== 'undefined' ? CQ : w.CQ; } catch { cq = w.CQ; } return { md: w.DiarioMarketData, preco: w.DiarioPreco, cq: cq || {} }; }
  function pinta() {
    if (!atual) return false;
    const x = dadosDe(atual.sym, fontes());
    if (!x) { esconde(); return false; }
    const c = garanteCaixa();
    const h = html(x, atual.nome);
    if (c.__h !== h) { c.innerHTML = h; c.__h = h; }
    return true;
  }
  function posiciona(ev) {
    if (!caixa || caixa.hidden) return;
    const r = caixa.getBoundingClientRect(), m = 14;
    let x = ev.clientX + m, y = ev.clientY + m;
    if (x + r.width > w.innerWidth - 8) x = ev.clientX - r.width - m;
    if (y + r.height > w.innerHeight - 8) y = ev.clientY - r.height - m;
    caixa.style.transform = 'translate(' + Math.max(8, x) + 'px,' + Math.max(8, y) + 'px)';
  }
  function esconde() { atual = null; clearTimeout(timer); clearInterval(vivo); vivo = 0; if (caixa) caixa.hidden = true; }
  d.addEventListener('mouseover', (ev) => {
    if (!podeHover()) return;
    const k = chaveDe(ev.target);
    if (!k) { if (atual && !ev.target.closest?.('#hc1675')) esconde(); return; }
    if (atual && atual.alvo === k.alvo) return;
    esconde();
    atual = k;
    timer = setTimeout(() => {
      if (atual !== k || !pinta()) return;
      caixa.hidden = false; posiciona(ev);
      vivo = setInterval(() => { if (d.hidden || !k.alvo.isConnected) return esconde(); pinta(); }, 2000);
    }, 280);
  }, { passive: true });
  d.addEventListener('mousemove', (ev) => { if (atual) posiciona(ev); }, { passive: true });
  for (const ev of ['scroll', 'mousedown', 'keydown']) w.addEventListener(ev, esconde, { passive: true, capture: true });
  w.addEventListener('diario:tela', esconde); d.addEventListener('diario:tela', esconde);
  w.DiarioHoverCotacao = Object.freeze({ dadosDe, html, esconde, versao: 1675 });
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
