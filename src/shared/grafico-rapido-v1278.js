/* v1278 — Gráfico rápido (Mercado › Cotações, celular): tocar num ativo abre o gráfico em tela cheia, como no TradingView.
 * A seta ⌄ minimiza para a barrinha de baixo (dt966); tocar na barrinha reabre. Botões para a ficha do ativo e para o Terminal.
 * Candles públicos do Worker (/v1/candles, cache na borda). Médias e desenho calculados no aparelho (canvas). Quando o Worker
 * devolve uma referência (WIN → Ibovespa, WDO → dólar à vista), o gráfico diz isso em destaque. Sem timers, sem Supabase;
 * minimizar ou sair da aba cancela o pedido em andamento. */
;(function (w) {
'use strict';
const d = w.document;
if (!d) return;
const PUB = 'https://diario-trader.lucianosilva43567.workers.dev';
const LS = 'gr1278.per';
const PER = [
  { k: '1D', iv: '5m', dias: 1, rot: '1 dia · 5 min' },
  { k: '5D', iv: '15m', dias: 5, rot: '5 dias · 15 min' },
  { k: '1M', iv: '60m', dias: 22, rot: '1 mês · 1 h' },
  { k: '6M', iv: '1d', n: 126, rot: '6 meses · diário' },
  { k: '1A', iv: '1d', n: 252, rot: '1 ano · diário' },
  { k: '2A', iv: '1d', n: 600, rot: '2 anos · diário' }
];
const MED = [[20, '#F59E0B'], [50, '#60A5FA'], [200, '#A78BFA']];
const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const casas = (v) => (Math.abs(v) >= 1000 ? 0 : Math.abs(v) >= 10 ? 2 : Math.abs(v) >= 1 ? 3 : 4);
const N = (v, c) => (v == null || !isFinite(v) ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c ?? casas(v), maximumFractionDigits: c ?? casas(v) }));
const fmtData = (t, op) => { try { return new Date(t * 1000).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', ...op }); } catch (e) { return ''; } };
const diaSP = (t) => fmtData(t, { year: 'numeric', month: '2-digit', day: '2-digit' });

let per = '6M';
try { const p = localStorage.getItem(LS); if (PER.some((x) => x.k === p)) per = p; } catch (e) { /* segue */ }
const memo = new Map(); // sym|iv → {ts, j}
let atual = null; // {sym, nome, px, pct, dir}
let ctrl = null, dados = null, erro = '', mira = -1;

/* ---------- dados ---------- */
async function buscar(sym, iv) {
  const k = sym + '|' + iv, m = memo.get(k);
  if (m && Date.now() - m.ts < 120e3) return m.j;
  if (ctrl) { try { ctrl.abort(); } catch (e) { /* segue */ } }
  ctrl = new AbortController();
  const r = await fetch(PUB + '/v1/candles?ativo=' + encodeURIComponent(sym) + '&intervalo=' + encodeURIComponent(iv), { signal: ctrl.signal, credentials: 'omit' });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !Array.isArray(j.candles)) throw new Error(j.error || 'HTTP ' + r.status);
  memo.set(k, { ts: Date.now(), j });
  return j;
}
/** Recorta a série para o período: intradiário por dias de pregão (data de Brasília), diário pelos últimos N candles. */
function recorte(c, p) {
  const L = (c || []).filter((x) => x && x[4] > 0);
  if (p.n) return L.slice(-p.n);
  const dias = [...new Set(L.map((x) => diaSP(x[0])))];
  const manter = new Set(dias.slice(-p.dias));
  return L.filter((x) => manter.has(diaSP(x[0])));
}
function media(L, n) {
  const out = new Array(L.length).fill(null); let s = 0;
  for (let i = 0; i < L.length; i++) { s += L[i][4]; if (i >= n) s -= L[i - n][4]; if (i >= n - 1) out[i] = s / n; }
  return out;
}

/* ---------- desenho ---------- */
function desenhar() {
  const cv = d.getElementById('gr1278-cv'); if (!cv) return;
  const box = cv.parentElement, W = box.clientWidth, H = box.clientHeight;
  if (!W || !H) return;
  const dpr = Math.min(3, w.devicePixelRatio || 1);
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const p = PER.find((x) => x.k === per);
  const tudo = dados?.candles || [], L = recorte(tudo, p);
  if (L.length < 2) return;
  /* Médias calculadas na série inteira (para a de 200 existir no começo do recorte) e depois alinhadas ao recorte. */
  const ini = tudo.indexOf(L[0]);
  const meds = MED.map(([n, cor]) => ({ n, cor, v: media(tudo, n).slice(ini, ini + L.length) }));
  const AX = 62, BX = 22, TOP = 8, pw = W - AX, ph = H - BX - TOP;
  let hi = -Infinity, lo = Infinity;
  L.forEach((x) => { hi = Math.max(hi, x[2]); lo = Math.min(lo, x[3]); });
  const fol = (hi - lo) * 0.06 || hi * 0.01; hi += fol; lo -= fol;
  const y = (v) => TOP + (hi - v) / (hi - lo) * ph, passo = pw / L.length, cw = Math.max(1, Math.min(12, passo * 0.68));
  const x = (i) => i * passo + passo / 2;
  /* grade + eixo de preço */
  g.font = '11px -apple-system, system-ui, sans-serif'; g.textBaseline = 'middle';
  const niveis = 6, c = casas((hi + lo) / 2);
  for (let k = 0; k <= niveis; k++) {
    const v = lo + (hi - lo) * k / niveis, yy = y(v);
    g.strokeStyle = 'rgba(255,255,255,.05)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, yy); g.lineTo(pw, yy); g.stroke();
    g.fillStyle = '#64748B'; g.textAlign = 'left'; g.fillText(N(v, c), pw + 6, yy);
  }
  /* eixo de tempo */
  const intr = p.iv !== '1d', umDia = intr && new Set(L.map((q) => diaSP(q[0]))).size === 1;
  const marcas = Math.min(5, L.length);
  g.textAlign = 'center'; g.fillStyle = '#64748B';
  for (let k = 0; k < marcas; k++) {
    const i = Math.round((L.length - 1) * (k + 0.5) / marcas), t = L[i][0];
    const txt = umDia ? fmtData(t, { hour: '2-digit', minute: '2-digit' }) : intr || p.n <= 130 ? fmtData(t, { day: '2-digit', month: '2-digit' }) : fmtData(t, { month: 'short', year: '2-digit' }).replace('.', '');
    g.fillText(txt, Math.min(pw - 20, Math.max(20, x(i))), H - BX / 2);
  }
  /* médias */
  meds.forEach((m) => {
    if (!m.v.some((v) => v != null)) return;
    g.strokeStyle = m.cor; g.lineWidth = 1.2; g.globalAlpha = 0.9; g.beginPath(); let on = false;
    m.v.forEach((v, i) => { if (v == null) { on = false; return; } if (!on) { g.moveTo(x(i), y(v)); on = true; } else g.lineTo(x(i), y(v)); });
    g.stroke(); g.globalAlpha = 1;
  });
  /* candles */
  L.forEach((q, i) => {
    const sobe = q[4] >= q[1], cor = sobe ? '#10B981' : '#EF4444';
    g.strokeStyle = cor; g.fillStyle = cor; g.lineWidth = 1;
    g.beginPath(); g.moveTo(Math.round(x(i)) + 0.5, y(q[2])); g.lineTo(Math.round(x(i)) + 0.5, y(q[3])); g.stroke();
    const top = y(Math.max(q[1], q[4])), alt = Math.max(1, Math.abs(y(q[1]) - y(q[4])));
    g.fillRect(x(i) - cw / 2, top, cw, alt);
  });
  /* último preço */
  const u = L.at(-1), yu = y(u[4]), corU = u[4] >= u[1] ? '#10B981' : '#EF4444';
  g.setLineDash([2, 3]); g.strokeStyle = corU; g.beginPath(); g.moveTo(0, yu); g.lineTo(pw, yu); g.stroke(); g.setLineDash([]);
  g.fillStyle = corU; g.fillRect(pw + 2, yu - 9, AX - 4, 18); g.fillStyle = '#FFFFFF'; g.textAlign = 'left'; g.fillText(N(u[4], c), pw + 6, yu);
  /* mira */
  if (mira >= 0 && mira < L.length) {
    const q = L[mira];
    g.strokeStyle = 'rgba(226,232,240,.45)'; g.setLineDash([3, 3]);
    g.beginPath(); g.moveTo(x(mira), TOP); g.lineTo(x(mira), TOP + ph); g.stroke();
    g.beginPath(); g.moveTo(0, y(q[4])); g.lineTo(pw, y(q[4])); g.stroke(); g.setLineDash([]);
  }
  cv.__geo = { n: L.length, passo, pw, L, meds };
}
function leitura() {
  const el = d.getElementById('gr1278-ohlc'); if (!el) return;
  const geo = d.getElementById('gr1278-cv')?.__geo;
  if (!geo || mira < 0 || mira >= geo.n) { el.innerHTML = medLegenda(geo); return; }
  const q = geo.L[mira], p = PER.find((x) => x.k === per), c = casas(q[4]);
  const quando = p.iv === '1d' ? fmtData(q[0], { day: '2-digit', month: '2-digit', year: '2-digit' }) : fmtData(q[0], { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const var_ = (q[4] / q[1] - 1) * 100;
  el.innerHTML = `<span>${E(quando)}</span><span>A <b>${N(q[1], c)}</b></span><span>Máx <b>${N(q[2], c)}</b></span><span>Mín <b>${N(q[3], c)}</b></span><span>F <b>${N(q[4], c)}</b></span><span class="${var_ >= 0 ? 'g' : 'r'}">${var_ >= 0 ? '+' : '−'}${N(Math.abs(var_), 2)}%</span>`;
}
function medLegenda(geo) {
  if (!geo) return '';
  return geo.meds.filter((m) => m.v.some((v) => v != null)).map((m) => `<span><i style="background:${m.cor}"></i>MM ${m.n} <b>${N(m.v.filter((v) => v != null).at(-1))}</b></span>`).join('') || '<span>Médias precisam de mais candles</span>';
}

/* ---------- tela ---------- */
function cabecalho() {
  const a = atual || {}, p = PER.find((x) => x.k === per);
  const L = recorte(dados?.candles || [], p), varP = L.length > 1 ? (L.at(-1)[4] / L[0][1] - 1) * 100 : null;
  const aviso = dados?.proxy ? `<p class="gr1278-ref"><b>REFERÊNCIA</b> ${E(dados.simbolo || '')}: ${E(dados.nota || 'não é o preço do contrato.')}</p>` : '';
  const ult = L.at(-1);
  const fonte = dados ? `${E(dados.fonte || 'Yahoo Finance')} · ${E(dados.simbolo || '')}${ult ? ' · último candle ' + E(fmtData(ult[0], { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })) : ''}` : '';
  return `<div class="gr1278-top"><div class="gr1278-id"><b>${E(a.nome || a.sym || '')}</b><span class="gr1278-px">${E(a.px || '')} <i class="${a.dir === 'up' ? 'g' : a.dir === 'dn' ? 'r' : ''}">${E(a.pct || '')}</i></span>` +
    `<small>${E(p.rot)}${varP != null ? ` · no período <i class="${varP >= 0 ? 'g' : 'r'}">${varP >= 0 ? '+' : '−'}${N(Math.abs(varP), 2)}%</i>` : ''}</small></div>` +
    `<button type="button" class="gr1278-min" data-gr1278="min" aria-label="Minimizar gráfico" title="Minimizar"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button></div>` +
    aviso + `<div class="gr1278-ohlc" id="gr1278-ohlc"></div>` + (fonte ? `<p class="gr1278-fonte">${fonte}</p>` : '');
}
function corpo() {
  if (erro) return `<div class="gr1278-msg">${E(erro)}<button type="button" class="btn s" data-gr1278="tentar">Tentar de novo</button></div>`;
  if (!dados) return '<div class="gr1278-msg">Carregando candles…</div>';
  if (recorte(dados.candles, PER.find((x) => x.k === per)).length < 2) return '<div class="gr1278-msg">Sem candles neste período (fim de semana, feriado ou fora do pregão). Escolha outro período.</div>';
  return '<canvas id="gr1278-cv" aria-label="Gráfico de candles"></canvas>';
}
function pintar() {
  const s = d.getElementById('gr1278'); if (!s) return;
  s.querySelector('.gr1278-head').innerHTML = cabecalho();
  s.querySelector('.gr1278-per').innerHTML = PER.map((p) => `<button type="button" role="tab" aria-selected="${p.k === per}" class="${p.k === per ? 'on' : ''}" data-gr1278-per="${p.k}">${p.k}</button>`).join('');
  s.querySelector('.gr1278-area').innerHTML = corpo();
  mira = -1; desenhar(); leitura();
}
async function carregar() {
  if (!atual) return;
  const p = PER.find((x) => x.k === per), sym = atual.sym;
  erro = ''; dados = memo.get(sym + '|' + p.iv)?.j || null; pintar();
  try {
    const j = await buscar(sym, p.iv);
    if (!atual || atual.sym !== sym || PER.find((x) => x.k === per).iv !== p.iv) return;
    dados = j; pintar();
  } catch (e) {
    if (e?.name === 'AbortError') return;
    erro = 'Não deu para buscar os candles agora (' + String(e?.message || e).slice(0, 80) + ').'; dados = null; pintar();
  }
}
function abrir(info) {
  atual = info; dados = null; erro = '';
  /* v1715: o gráfico completo assume; este fica de reserva se ele não abrir. Minimizar continua na barrinha de baixo. */
  if (w.DiarioGraficoPro?.abrir(info, { minimiza: true, rodape: '<div class="gr1278-acts gpr-acts"><button type="button" class="gr1278-b" data-gr1278="ficha">Ficha do ativo</button><button type="button" class="gr1278-b" data-gr1278="term">Abrir no Terminal</button></div>' })) return;
  let s = d.getElementById('gr1278');
  if (!s) {
    s = d.createElement('section');
    s.id = 'gr1278'; s.className = 'gr1278'; s.setAttribute('role', 'dialog'); s.setAttribute('aria-label', 'Gráfico do ativo'); s.setAttribute('data-noclaro', '1');
    s.innerHTML = '<div class="gr1278-head"></div><div class="gr1278-per" role="tablist" aria-label="Período"></div><div class="gr1278-area"></div>' +
      '<div class="gr1278-acts"><button type="button" class="gr1278-b" data-gr1278="ficha">Ficha do ativo</button><button type="button" class="gr1278-b" data-gr1278="term">Abrir no Terminal</button></div>';
    d.body.append(s);
  }
  s.hidden = false; d.body.classList.add('gr1278-on');
  carregar();
}
function minimizar() {
  w.DiarioGraficoPro?.fechar();
  const s = d.getElementById('gr1278'); if (s) s.hidden = true;
  d.body.classList.remove('gr1278-on');
  if (ctrl) { try { ctrl.abort(); } catch (e) { /* segue */ } ctrl = null; }
}
function fechar() { minimizar(); d.getElementById('gr1278')?.remove(); atual = null; dados = null; }

/* Dados da linha tocada (mesmos campos que a barrinha dt966 usa). */
function infoDaLinha(row) {
  const fav = row.querySelector('[data-cqfav]');
  const sym = fav?.getAttribute('data-cqfav') || row.getAttribute('data-market-symbol') || row.getAttribute('data-adr-symbol') || '';
  const isAdr = row.classList.contains('adr-quote');
  const b = isAdr ? row.querySelector('.adr-quote-heading b') : row.querySelector('.cqn b');
  const nome = (b?.childNodes?.[0]?.textContent || b?.textContent || sym).trim().split('\n')[0].trim();
  const px = ((isAdr ? row.querySelector('.adr-regular b') : row.querySelector('.cqp b'))?.textContent || '').trim();
  const pct = ((isAdr ? row.querySelector('.adr-regular span') : row.querySelector('.cqv'))?.textContent || '').trim();
  const dir = /^\+/.test(pct) ? 'up' : /^[-−]/.test(pct) ? 'dn' : '';
  return sym ? { sym, nome, px: px === '—' ? '' : px, pct: pct === '–' ? '' : pct, dir } : null;
}

d.addEventListener('click', (e) => {
  const t = e.target;
  const bp = t.closest?.('[data-gr1278-per]');
  if (bp) { per = bp.dataset.gr1278Per; try { localStorage.setItem(LS, per); } catch (er) { /* segue */ } carregar(); return; }
  const b = t.closest?.('[data-gr1278]');
  if (b) {
    const a = b.dataset.gr1278;
    if (a === 'min') minimizar();
    else if (a === 'tentar') carregar();
    else if (a === 'ficha' && atual) { const nome = atual.nome; minimizar(); try { w.DiarioFicha?.abrir?.(nome); } catch (er) { /* segue */ } }
    else if (a === 'term' && atual) { const nome = atual.nome; fechar(); d.getElementById('dt966-tv-dock')?.remove(); try { if (w.DiarioTerminalPro?.abrir) { w.DiarioTerminalPro.abrir({ fn: 'GIP', tk: nome }); } else { w.irPara?.('term'); w.trRoda?.(nome + ' G'); } } catch (er) { /* segue */ } }
    return;
  }
  /* Barrinha de baixo: fechar (×) fecha o gráfico; tocar fora dos botões reabre o gráfico. */
  const dock = t.closest?.('#dt966-tv-dock');
  if (dock) {
    if (t.closest('[data-dt966-dact="x"]')) { fechar(); return; }
    if (!t.closest('button') && atual) { const s = d.getElementById('gr1278'); if (s) { s.hidden = false; d.body.classList.add('gr1278-on'); carregar(); } else abrir(atual); }
    return;
  }
  /* Linha de cotação no celular: a camada dt966 já mostrou a barrinha; abrimos o gráfico por cima. */
  const row = t.closest?.('.cqr, .adr-quote');
  if (row && d.body.classList.contains('dt966-tv-mob') && !t.closest('button, a, input, select')) {
    const info = infoDaLinha(row); if (info) abrir(info);
  }
});
/* Mira: arrastar o dedo no gráfico mostra abertura, máxima, mínima e fechamento do candle. */
function mover(e) {
  const cv = e.target.closest?.('#gr1278-cv'); if (!cv || !cv.__geo) return;
  const r = cv.getBoundingClientRect(), px = e.clientX - r.left, geo = cv.__geo;
  if (px > geo.pw) return;
  const i = Math.max(0, Math.min(geo.n - 1, Math.floor(px / geo.passo)));
  if (i !== mira) { mira = i; desenhar(); leitura(); }
}
d.addEventListener('pointerdown', mover);
d.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons || e.pressure > 0) mover(e); });
d.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse' && e.target.closest?.('#gr1278-cv')) { mira = -1; desenhar(); leitura(); } });
w.addEventListener('resize', () => { if (d.body.classList.contains('gr1278-on')) desenhar(); });
/* Sair de Mercado fecha o gráfico na hora (tela única). */
function aoRender() { const t = typeof tab !== 'undefined' ? tab : ''; if (t !== 'mercado' && d.getElementById('gr1278')) fechar(); }
if (w.TraderUI?.onRender) w.TraderUI.onRender('grafico-rapido-v1278', aoRender);
d.addEventListener('diario:render', aoRender);
w.DiarioGraficoRapido = Object.freeze({ versao: 1278, abrir, minimizar, fechar, recorte, media });
})(typeof window !== 'undefined' ? window : globalThis);
