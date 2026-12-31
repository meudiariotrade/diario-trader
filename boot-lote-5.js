/* Lote de boot (18 módulos) · SHA256 cfafedee85bcf43d7c545f5386e6ffd3d2ad626c89f1ea6fd5cee3569de20489 */
/* === src/shared/execucao-v1276.js === */
/* v1276 — Qualidade de execução (Trades › Estatísticas › Risco).
 * 1) Custo dos erros: operações fora do plano × dentro do plano, em R e R$.
 * 2) Edge por setup com faixa de 95% (reamostragem) e veredito, em vez de um número solto.
 * 3) MAE/MFE de cada operação real, medido sob demanda (botão), com candles de 1 min do Profit (WIN/WDO,
 *    D1 privado na Cloudflare) ou de 5 min públicos (ações, USTEC, ouro); nunca com preço aproximado.
 *    O resultado fica gravado na própria operação (campo exc) e vai junto no diário sincronizado.
 * Cálculos no motor central (DiarioEvidenciasEngine). Sem timers e sem Supabase. */
;(function (w) {
'use strict';
const d = w.document;
if (!d) return;
const PUB = 'https://diario-trader.lucianosilva43567.workers.dev', SYNC = 'https://diario-sync.lucianosilva43567.workers.dev';
const EV = () => w.DiarioEvidenciasEngine;
const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const N = (v, c = 2) => (v == null || !isFinite(v) ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }));
const RR = (v) => (v == null || !isFinite(v) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), 2) + ' R');
const BRL = (v) => (v == null || !isFinite(v) ? '—' : (v < 0 ? '−' : '') + 'R$ ' + N(Math.abs(v), 2));
const cls = (v) => (v > 0 ? 'g' : v < 0 ? 'r' : '');
let medindo = false, msg = '';

/* Horário do diário (Brasília, "AAAA-MM-DDTHH:MM") → segundos. */
const seg = (s) => { const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(String(s || '')); return m ? Date.parse(`${m[1]}T${m[2]}:${m[3]}:00-03:00`) / 1000 : NaN; };
const raizFut = (tk) => { const m = /^(WIN|WDO|IND|DOL)/.exec(String(tk || '').toUpperCase()); return m ? m[1] : ''; };
const ativoLimpo = (tk) => String(tk || '').toUpperCase().replace(/\s*·.*$/, '').trim();

async function candlesProfit(raiz, ativo, desde, sig) {
  try { if (typeof tok === 'function') await tok(); } catch (e) { /* segue */ }
  const at = typeof SESS !== 'undefined' && SESS ? SESS.at : null;
  if (!at) return null;
  for (const nome of [raiz, raiz + 'FUT', ativo]) {
    const q = new URLSearchParams({ ticker: nome, from: String(Math.floor(desde)), limit: '1000', offset: '0' });
    const r = await fetch(SYNC + '/v1/profit-candles?' + q, { headers: { Authorization: 'Bearer ' + at, Accept: 'application/json' }, credentials: 'omit', cache: 'no-store', signal: sig });
    if (!r.ok) continue;
    const j = await r.json().catch(() => ({}));
    const L = (Array.isArray(j.candles) ? j.candles : []).map((x) => [+x.t, +x.o, +x.h, +x.l, +x.c]);
    if (L.length >= 5) return { candles: L, dur: 60, fonte: 'Profit 1 min (' + nome + ')' };
  }
  return null;
}
async function candlesPublicos(ativo, de, ate, sig) {
  const q = new URLSearchParams({ ativo, de, ate });
  const r = await fetch(PUB + '/v1/candles?' + q, { signal: sig });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !Array.isArray(j.candles) || j.proxy) return null;
  const dur = j.intervalo === '5m' ? 300 : j.intervalo === '60m' ? 3600 : 86400;
  if (dur > 300) return null; // candle grande demais para medir MAE/MFE com honestidade
  return { candles: j.candles, dur, fonte: 'Yahoo ' + (dur === 60 ? '1' : '5') + ' min (' + (j.simbolo || ativo) + ')' };
}

/* Mede até 30 operações fechadas dos últimos 58 dias que ainda não têm MAE/MFE. */
async function medir() {
  if (medindo || typeof S === 'undefined' || !Array.isArray(S.trades)) return;
  const eng = EV(); if (!eng?.excursaoTrade) return;
  medindo = true; msg = 'Medindo…'; repinta();
  const lim = Date.now() / 1000 - 58 * 86400, ctrl = new AbortController();
  const alvo = S.trades.filter((t) => !t.exc && t.dt && t.dtx && t.stop !== '' && t.stop != null && t.exit !== '' && t.exit != null && seg(t.dt) >= lim)
    .sort((a, b) => String(b.dt).localeCompare(String(a.dt))).slice(0, 30);
  let ok = 0, sem = 0;
  for (const t of alvo) {
    const t0 = seg(t.dt), t1 = seg(t.dtx), ativo = ativoLimpo(t.ativo), raiz = raizFut(ativo);
    if (!isFinite(t0) || !isFinite(t1) || t1 < t0) { sem++; continue; }
    let src = null;
    try {
      src = raiz ? await candlesProfit(raiz, ativo, t0 - 120, ctrl.signal) : await candlesPublicos(ativo, t.dt, t.dtx, ctrl.signal);
    } catch (e) { src = null; }
    if (!src) { sem++; continue; }
    const fimDia = Date.parse(String(t.dt).slice(0, 10) + 'T18:30:00-03:00') / 1000;
    const r = eng.excursaoTrade({ candles: src.candles, side: t.side, entry: +t.entry, stop: +t.stop, exit: +t.exit, t0, t1, fimDia: Math.max(fimDia, t1), dur: src.dur });
    if (!r.valido) { sem++; continue; }
    t.exc = { maeR: +r.maeR.toFixed(3), mfeR: +r.mfeR.toFixed(3), resR: +r.resR.toFixed(3), deixouR: +r.deixouR.toFixed(3), aposR: r.aposR == null ? null : +r.aposR.toFixed(3), fonte: src.fonte, em: Date.now() };
    ok++;
  }
  try { if (ok && typeof save === 'function') save(); } catch (e) { /* segue */ }
  medindo = false;
  msg = alvo.length ? `${ok} operação(ões) medida(s)` + (sem ? `; ${sem} sem candles confiáveis (sem stop/saída, fora da janela de 58 dias, WIN/WDO sem histórico do Profit ou só preço aproximado).` : '.') : 'Nenhuma operação nova para medir (precisa de stop, saída e horário, nos últimos 58 dias).';
  repinta();
}
function repinta() { try { if (typeof render === 'function') render(); } catch (e) { /* segue */ } }

function htmlExecucao(rows) {
  const eng = EV(); if (!eng?.custoErros) return '';
  const linhas = rows.map((o) => ({ r: o.c && o.c.r, pl: o.c && o.c.pl, rules: o.rules, err: o.err, setup: String(o.setup || '').trim() || '(sem setup)', exc: o.exc }));
  let h = '<section class="ex1276" aria-label="Qualidade de execução"><h2>Qualidade de execução</h2>';
  // 1) custo dos erros
  const ce = eng.custoErros(linhas);
  if (ce.valido && ce.erro.n) {
    h += '<div class="card ex1276-card"><b>Custo dos erros</b><div class="ex1276-kv">' +
      `<div><span>Fora do plano (${ce.erro.n})</span><b class="${cls(ce.erro.r)}">${RR(ce.erro.r)}</b><small>${BRL(ce.erro.pl)} · média ${RR(ce.erro.media)}</small></div>` +
      `<div><span>Dentro do plano (${ce.plano.n})</span><b class="${cls(ce.plano.r)}">${RR(ce.plano.r)}</b><small>${BRL(ce.plano.pl)} · média ${RR(ce.plano.media)}</small></div></div>` +
      (ce.tipos.length ? '<table class="ex1276-t"><tr><th>Erro</th><th>Trades</th><th>Soma</th></tr>' + ce.tipos.slice(0, 5).map((x) => `<tr><td>${E(x.tipo)}</td><td>${x.n}</td><td class="${cls(x.r)}">${RR(x.r)}</td></tr>`).join('') + '</table>' : '') +
      `<p class="sm mut">Fora do plano = "Segui as regras: não" ou um erro marcado. ${ce.amostraPequena ? 'Amostra pequena (menos de 5 de um dos lados): use como sinal, não como conclusão.' : ''}</p></div>`;
  } else if (ce.valido) {
    h += `<div class="card ex1276-card"><b>Custo dos erros</b><p class="sm mut">Nenhuma das ${ce.n} operações com stop está marcada como fora do plano.</p></div>`;
  }
  // 2) edge por setup com faixa de 95%
  const grupos = {};
  linhas.forEach((x) => { if (x.r != null && isFinite(x.r)) (grupos[x.setup] ??= []).push(+x.r); });
  const eds = Object.entries(grupos).filter(([, v]) => v.length >= 5).map(([k, v]) => ({ k, ...eng.edgeReamostrado(v) })).filter((x) => x.valido).sort((a, b) => b.media - a.media);
  if (eds.length) {
    const tag = (v) => `<span class="ex1276-v ex1276-${v === 'edge comprovado' ? 'ok' : v === 'edge negativo' ? 'neg' : 'inc'}">${E(v)}</span>`;
    h += '<div class="card ex1276-card"><b>Edge por setup com margem de erro</b><table class="ex1276-t"><tr><th>Setup</th><th>Trades</th><th>Expectativa</th><th>Faixa de 95%</th><th>Veredito</th></tr>' +
      eds.map((x) => `<tr><td>${E(x.k)}</td><td>${x.n}</td><td class="${cls(x.media)}">${RR(x.media)}</td><td>${RR(x.ic[0])} a ${RR(x.ic[1])}</td><td>${tag(x.veredito)}</td></tr>`).join('') +
      '</table><p class="sm mut">Faixa calculada reamostrando seus próprios trades 2.000 vezes. "Edge comprovado" só quando a faixa inteira fica acima de zero e há 20+ trades. Frequência passada não garante o futuro.</p></div>';
  }
  // 3) MAE/MFE
  const med = linhas.map((x) => x.exc).filter(Boolean).map((x) => ({ valido: true, ...x }));
  const rs = eng.resumoExcursao(med);
  h += '<div class="card ex1276-card"><b>Quanto o preço andou contra e a favor (MAE/MFE)</b>';
  if (rs.valido) {
    h += '<div class="ex1276-kv">' +
      `<div><span>Ganhadores: pior recuo (90% ficaram até)</span><b>${rs.maeGanhP90 == null ? '—' : N(rs.maeGanhP90, 2) + ' R'}</b><small>${rs.ganhadores} ganhadores medidos</small></div>` +
      `<div><span>Ganhadores: melhor ponto × saída (medianas)</span><b>${rs.mfeGanhMed == null ? '—' : N(rs.mfeGanhMed, 2) + ' R × ' + N(rs.resGanhMed, 2) + ' R'}</b><small>deixou na mesa ${rs.deixouMed == null ? '—' : N(rs.deixouMed, 2) + ' R'} por trade (mediana)</small></div>` +
      `<div><span>Estopados que voltaram 1 R a favor no mesmo dia</span><b>${rs.estopados ? rs.voltaram + ' de ' + rs.estopados : '—'}</b><small>se for muitos, o stop pode estar curto</small></div></div>` +
      `<p class="sm mut">${rs.n} operações medidas${rs.amostraPequena ? ' (amostra pequena, menos de 20)' : ''}. MAE = maior recuo contra a entrada; MFE = maior avanço a favor; em vezes o risco (distância até o stop).</p>`;
  } else {
    h += `<p class="sm mut">${med.length ? 'Medidas ' + med.length + ' operação(ões); são precisas 3 para o resumo.' : 'Ainda não medido.'} Usa candles de 1 min do Profit (WIN/WDO) ou de 5 min públicos (ações, USTEC, ouro) dos últimos 58 dias.</p>`;
  }
  h += `<button type="button" class="btn s" data-ex1276-medir${medindo ? ' disabled' : ''}>${medindo ? 'Medindo…' : 'Medir operações recentes'}</button>${msg ? `<p class="sm mut" role="status">${E(msg)}</p>` : ''}</div></section>`;
  return h;
}

d.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('[data-ex1276-medir]')) medir(); });

/* Acopla ao painel de risco das Estatísticas (mesma lista de operações e mesmo cálculo de R do app). */
function acoplar() {
  if (typeof w.stExtrasRisco !== 'function' || w.stExtrasRisco.__v1276) return;
  const antes = w.stExtrasRisco;
  const novo = function (rows) { let h = antes.apply(this, arguments); try { h += htmlExecucao(rows || []); } catch (e) { /* segue */ } return h; };
  novo.__v1276 = 1;
  w.stExtrasRisco = novo;
}
acoplar();
w.DiarioExecucaoV1276 = Object.freeze({ versao: 1276, htmlExecucao, medir, acoplar, seg });
})(typeof window !== 'undefined' ? window : globalThis);
;
/* === src/shared/orcamento-risco-v1276.js === */
/* v1276 — Orçamento de risco em camadas (Meu dia): limite do dia (já existente) + semana + mês.
 * O cartão entra no Meu dia pela camada de apresentação (ie(), abaixo dos números do dia).
 * Regra no motor central (DiarioEvidenciasEngine.orcamentoRisco). Limites da semana e do mês ficam em S.ax.orc
 * (vão junto no diário sincronizado). O risco disponível de DiarioRisco.hoje() passa a respeitar as três camadas,
 * então a ficha e as outras telas que já leem esse valor obedecem sem mudança. Sem timers e sem Supabase. */
;(function (w) {
'use strict';
const d = w.document;
if (!d) return;
const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const N = (v, c = 2) => (v == null || !isFinite(v) ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }));
const BRL = (v) => (v == null || !isFinite(v) ? '—' : (v < 0 ? '−' : '') + 'R$ ' + N(Math.abs(v)));
const hojeBR = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const cfg = () => { try { return (typeof S !== 'undefined' && S.ax && S.ax.orc) || {}; } catch (e) { return {}; } };
function segunda(dia) { const t = new Date(dia + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7)); return t.toISOString().slice(0, 10); }

/* Soma o resultado fechado (R$) dos dias entre "de" e "ate" com as funções do próprio app. */
function plPeriodo(de, ate) {
  if (typeof S === 'undefined' || !Array.isArray(S.trades) || typeof dayFech !== 'function' || typeof dayPL !== 'function') return 0;
  const dias = new Set();
  S.trades.forEach((t) => { const x = String(t.dt || '').slice(0, 10); if (x >= de && x <= ate) dias.add(x); });
  let s = 0; dias.forEach((x) => { try { s += dayPL(dayFech(x)) || 0; } catch (e) { /* segue */ } });
  return s;
}
function estado(dia) {
  const eng = w.DiarioEvidenciasEngine; if (!eng?.orcamentoRisco) return null;
  dia = dia || hojeBR();
  const c = cfg();
  let limDia = 0;
  try { const D = (S.days || {})[dia] || {}; limDia = typeof limPerda === 'function' ? limPerda(D) : 0; } catch (e) { limDia = 0; }
  /* Hoje: o mesmo limite que o Início e a ficha usam (DiarioRisco original, antes desta camada). */
  if (dia === hojeBR() && hojeOrig) { try { const o = hojeOrig(); if (o && o.limite > 0) limDia = +o.limite; } catch (e) { /* segue */ } }
  const r = eng.orcamentoRisco({
    plDia: plPeriodo(dia, dia), plSem: plPeriodo(segunda(dia), dia), plMes: plPeriodo(dia.slice(0, 8) + '01', dia),
    limDia, limSem: +c.sem || 0, limMes: +c.mes || 0, corte: +c.corte || 50
  });
  return { ...r, dia, semanaDe: segunda(dia), configurado: +c.sem > 0 || +c.mes > 0 };
}


/* ---------- Exposição combinada (posições abertas) com correlação de 60 dias ---------- */
const PUB = 'https://diario-trader.lucianosilva43567.workers.dev';
const REFS = ['WIN', 'WDO', 'USTEC', 'XAUUSD'];
/* Série diária de referência para medir correlação (só retornos diários; nunca para preço). */
function refDiaria(tk) {
  const t = String(tk || '').toUpperCase().replace(/\s*·.*$/, '').trim();
  if (/^(WIN|IND)/.test(t)) return { k: 'WIN', a: 'WIN' };
  if (/^(WDO|DOL)/.test(t)) return { k: 'WDO', a: 'WDO' };
  if (/^(USTEC|NAS100|US100|NQ)/.test(t)) return { k: 'USTEC', a: 'NQ1!' };
  if (/^(XAU|GOLD$|OURO$|GC)/.test(t)) return { k: 'XAUUSD', a: 'GC1!' };
  return t ? { k: t, a: t } : null;
}
const serie = new Map(); let medindoCorr = false, corrMsg = '';
const LS = 'orc1276.corr';
try { const c = JSON.parse(localStorage.getItem(LS) || 'null'); if (c && Date.now() - c.ts < 6 * 3600e3) Object.entries(c.s || {}).forEach(([k, v]) => serie.set(k, v)); } catch (e) { /* segue */ }
async function medirCorr(chaves) {
  if (medindoCorr) return; medindoCorr = true; corrMsg = 'Medindo correlação…'; repinta();
  const ctrl = new AbortController(); let falhas = 0;
  try {
    for (const k of chaves) {
      if (serie.has(k)) continue;
      const ref = refDiaria(k); if (!ref) continue;
      try {
        const r = await fetch(PUB + '/v1/candles?ativo=' + encodeURIComponent(ref.a) + '&intervalo=1d', { signal: ctrl.signal });
        const j = await r.json().catch(() => ({}));
        if (r.ok && Array.isArray(j.candles) && j.candles.length > 30) serie.set(ref.k, { c: j.candles.slice(-90).map((x) => [+x[0], 0, 0, 0, +x[4]]), f: String(j.simbolo || ref.a), px: !!j.proxy });
        else falhas++;
      } catch (e) { falhas++; }
    }
    try { localStorage.setItem(LS, JSON.stringify({ ts: Date.now(), s: Object.fromEntries(serie) })); } catch (e) { /* segue */ }
    corrMsg = falhas ? falhas + ' série(s) sem histórico diário agora.' : '';
  } finally { medindoCorr = false; repinta(); }
}
function repinta() { try { if (typeof render === 'function') render(); } catch (e) { /* segue */ } }
const corrDe = (a, b) => { const A = serie.get(refDiaria(a)?.k), B = serie.get(refDiaria(b)?.k); const eng = w.DiarioEvidenciasEngine; return A && B && eng ? eng.correlacaoRetornos(A.c, B.c) : null; };
function abertas() {
  if (typeof S === 'undefined' || !Array.isArray(S.trades) || typeof calc !== 'function') return [];
  return S.trades.filter((t) => (t.exit == null || t.exit === '') && t.entry != null && t.entry !== '' && t.stop != null && t.stop !== '').map((t) => {
    let risco = 0; try { risco = calc(t).risk || 0; if (typeof emBRL === 'function' && typeof moedaT === 'function') risco = emBRL(risco, moedaT(t)); } catch (e) { risco = 0; }
    return { ativo: refDiaria(t.ativo)?.k || String(t.ativo || ''), nome: String(t.ativo || ''), risco, lado: t.side === 'V' ? -1 : 1 };
  }).filter((p) => p.risco > 0);
}
const rhoTxt = (c) => (c && c.rho != null ? 'ρ ' + (c.rho < 0 ? '−' : '') + N(Math.abs(c.rho), 2) + ' em ' + c.n + ' dias' : 'sem medida');
function blocoExposicao(st) {
  const eng = w.DiarioEvidenciasEngine; if (!eng?.exposicaoCorrelacionada) return '';
  const P = abertas(), chaves = [...new Set([...P.map((p) => p.ativo), ...REFS])];
  const falta = chaves.filter((k) => !serie.has(k));
  let h = '';
  if (P.length >= 2) {
    const x = eng.exposicaoCorrelacionada(P, corrDe);
    const resta = st && st.disponivel != null ? st.disponivel : null;
    h += `<div class="or1276-ex"><b>Posições abertas: ${P.length}</b>` +
      `<div class="or1276-kv"><span>Risco somado até os stops</span><b>${BRL(x.soma)}</b></div>` +
      `<div class="or1276-kv"><span>Risco combinado (com correlação)</span><b>${BRL(x.efetiva)}</b></div>` +
      (resta != null ? `<div class="or1276-kv"><span>Do que resta no orçamento</span><b>${resta > 0 ? N(x.efetiva / resta * 100, 0) + '%' : 'sem saldo'}</b></div>` : '') +
      (x.somam.length ? `<p class="sm or1276-alerta">Andam juntos contra você: ${x.somam.map((p) => E(p.a + ' + ' + p.b) + ' (' + (p.rho == null ? 'sem medida, pior caso' : rhoTxt(p)) + ')').join('; ')}.</p>` : '') +
      (x.semMedida ? `<p class="sm mut">${x.semMedida} par(es) sem correlação medida: considerado o pior caso (riscos somados).</p>` : '') + '</div>';
  }
  /* Matriz de referência dos seus mercados (60 dias), sob demanda. */
  const M = REFS.filter((k) => serie.has(k));
  let tab = '';
  if (M.length >= 2) {
    tab = '<div class="or1276-mat" role="table"><div role="row"><span></span>' + M.map((k) => `<span role="columnheader">${E(k === 'XAUUSD' ? 'XAU' : k)}</span>`).join('') + '</div>' +
      M.map((a) => `<div role="row"><span role="rowheader">${E(a === 'XAUUSD' ? 'XAU' : a)}</span>` + M.map((b) => { const c = a === b ? { rho: 1 } : corrDe(a, b); const v = c && c.rho != null ? c.rho : null;
        return `<span role="cell" class="${v == null || a === b ? '' : Math.abs(v) >= 0.5 ? (v > 0 ? 'p' : 'n') : ''}">${v == null ? '—' : (v < 0 ? '−' : '') + N(Math.abs(v), 2)}</span>`; }).join('') + '</div>').join('') + '</div>';
    const ex = corrDe(M[0], M[1]);
    tab += `<p class="sm mut">Correlação dos retornos diários, últimos ${ex?.n || 60} pregões em comum. WIN e WDO medidos pelo Ibovespa e pelo dólar à vista (mesmo movimento diário; não servem para preço). USTEC e XAU pelos futuros NQ e GC. Correlação muda com o regime: não é garantia.</p>`;
  }
  h += `<details class="or1276-cfg"${P.length >= 2 ? ' open' : ''}><summary>Correlação entre seus mercados (60 dias)</summary>${tab}` +
    (falta.length ? `<button type="button" class="btn s or1276-btn" data-or1276-corr="1"${medindoCorr ? ' disabled' : ''}>${medindoCorr ? 'Medindo…' : 'Medir correlação agora'}</button>` : '') +
    (corrMsg ? `<p class="sm mut">${E(corrMsg)}</p>` : '') + '</details>';
  return h;
}
d.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-or1276-corr]'); if (!b) return;
  const P = abertas(); medirCorr([...new Set([...P.map((p) => p.ativo), ...REFS])]);
});

let hojeOrig = null;
const COR = { verde: '#10B981', ambar: '#F59E0B', vermelho: '#EF4444' };
function cartao(dia) {
  const st = estado(dia); if (!st) return '';
  if (st.dia === hojeBR()) avisar(st);
  const c = cfg();
  const barra = (k) => k.lim == null ? `<div class="or1276-l"><span>${E(k.nome[0].toUpperCase() + k.nome.slice(1))}</span><small>sem limite definido</small></div>` :
    `<div class="or1276-l"><span>${E(k.nome[0].toUpperCase() + k.nome.slice(1))}</span><b>${BRL(k.pl)}</b><small>${N(k.consumoPct, 0)}% de ${BRL(k.lim)} · resta ${BRL(k.resta)}</small>` +
    `<div class="or1276-bar" role="progressbar" aria-label="Risco consumido do período" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(Math.min(100, k.consumoPct))}"><i style="width:${Math.min(100, k.consumoPct).toFixed(0)}%;background:${COR[k.cor]}"></i></div></div>`;
  return `<div class="card or1276" aria-label="Orçamento de risco"><b>Orçamento de risco</b>` +
    `<div class="or1276-g">${st.camadas.map(barra).join('')}</div>` +
    `<p class="or1276-m ${st.fator === 0 ? 'r' : st.fator < 1 ? 'a' : 'g'}"><b>Mão sugerida: ${st.fator === 0 ? 'pare' : Math.round(st.fator * 100) + '%'}</b> · ${E(st.motivo)}</p>` +
    blocoExposicao(st) +
    `<details class="or1276-cfg"${st.configurado ? '' : ' open'}><summary>Ajustar limites</summary><div class="or1276-in"><label>Limite da semana (R$)<input type="number" inputmode="decimal" min="0" step="any" data-or1276="sem" value="${+c.sem > 0 ? +c.sem : ''}"></label>` +
    `<label>Limite do mês (R$)<input type="number" inputmode="decimal" min="0" step="any" data-or1276="mes" value="${+c.mes > 0 ? +c.mes : ''}"></label>` +
    `<label>Meia mão a partir de (% do mês)<input type="number" inputmode="numeric" min="10" max="95" step="5" data-or1276="corte" value="${+c.corte > 0 ? +c.corte : 50}"></label></div>` +
    `<p class="sm mut">O limite do dia vem da sua perda máxima do dia (Rotina › Regras). Semana começa na segunda. Perda = resultado fechado das operações (R$).</p></details></div>`;
}

d.addEventListener('change', (e) => {
  const el = e.target.closest && e.target.closest('[data-or1276]'); if (!el || typeof S === 'undefined') return;
  const ax = S.ax ?? (S.ax = {}), o = ax.orc ?? (ax.orc = {}), v = Number(String(el.value).replace(',', '.'));
  o[el.dataset.or1276] = v > 0 ? v : 0;
  try { if (typeof save === 'function') save(); } catch (er) { /* segue */ }
  try { if (typeof render === 'function') render(); } catch (er) { /* segue */ }
});

/* Aviso único por período quando a semana ou o mês estoura. */
function avisar(st) {
  if (!st || st.fator !== 0 || typeof S === 'undefined') return;
  const k = /mês/.test(st.motivo) ? 'orc.m.' + st.dia.slice(0, 7) : /semana/.test(st.motivo) ? 'orc.s.' + st.semanaDe : '';
  if (!k) return;
  const ax = S.ax ?? (S.ax = {}); if (ax[k]) return;
  ax[k] = 1; try { if (typeof save === 'function') save(); } catch (e) { /* segue */ }
  try { if (typeof w.toast === 'function') w.toast('⛔ ' + st.motivo, 8000); } catch (e) { /* segue */ }
}

function acoplar() {
  const R = w.DiarioRisco;
  if (R && typeof R.hoje === 'function' && !R.hoje.__v1276) {
    const hoje = R.hoje; hojeOrig = hoje;
    const novo = function () {
      const r = hoje.apply(this, arguments);
      try {
        const st = estado(); if (!r || !st || !st.configurado) return r;
        const resto = [r.disponivel, ...st.camadas.slice(1).map((k) => k.resta)].filter((v) => v != null);
        return { ...r, disponivel: resto.length ? Math.min(...resto) * st.fator : r.disponivel, orcamento: st };
      } catch (e) { return r; }
    };
    novo.__v1276 = 1; R.hoje = novo;
  }
}
acoplar();
w.DiarioOrcamentoRisco = Object.freeze({ versao: 1276, estado, cartao, acoplar, plPeriodo, abertas, medirCorr, refDiaria });
})(typeof window !== 'undefined' ? window : globalThis);
;
/* === src/shared/selo-dado-v1276.js === */
/* v1276 — Selo de procedência e idade do dado. Todo preço mostrado diz de onde veio, há quanto tempo e se o mercado está aberto.
 * Entrada: objeto de cotação do app ({px, fonte, ts, rt, atraso}) como o TRM.melhorPx devolve.
 * Estados: AO VIVO (≤ 2 min com fonte em tempo real), ATRASADO (fonte com atraso declarado ou 2–20 min),
 * PARADO (> 20 min com o mercado aberto: a fonte parou), FECHADO (sessão fechada: mostra a hora do último preço).
 * Função pura + HTML; sem timers, sem rede. */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioSelo = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
'use strict';
const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* Grade de sessão que vale para o ativo (DiarioSessoes): B3, CME (futuros dos EUA, ouro), bolsa dos EUA, cripto 24/7. */
function grade(ativo) {
  const t = String(ativo || '').toUpperCase().replace(/\s*·.*$/, '').trim();
  if (/^(BTC|ETH|SOL|XRP|BNB|DOGE|ADA)(USD|USDT)?$/.test(t)) return 'CRYPTO';
  if (/^(WIN|IND)/.test(t)) return 'WIN';
  if (/^(WDO|DOL)/.test(t)) return 'WDO';
  if (/^(USTEC|NAS100|US100|NQ|XAU|GOLD$|OURO$|GC|ES|US500|SPX500)/.test(t)) return 'NQ';
  if (/^[A-Z]{4}\d{1,2}$/.test(t) || /\.SA$/.test(t)) return 'B3';
  if (/^[A-Z]{1,5}(\.[A-Z])?$/.test(t)) return 'US';
  return '';
}
function idadeTxt(s) {
  if (s < 60) return 'há ' + s + ' s';
  if (s < 3600) return 'há ' + Math.round(s / 60) + ' min';
  if (s < 86400) return 'há ' + Math.round(s / 3600) + ' h';
  return 'há ' + Math.round(s / 86400) + ' d';
}
function quando(ms) {
  try { return new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }); } catch (e) { return ''; }
}
/** Classifica a cotação. sessao(inst, agora) → {tradable} é opcional (DiarioSessoes.session). */
function classificar(q, { ativo = '', agora = Date.now(), sessao } = {}) {
  if (!q || !(q.px > 0)) return null;
  const fonte = String(q.fonte || '').trim() || 'fonte não informada';
  const ts = +q.ts > 0 ? (+q.ts < 1e12 ? +q.ts * 1000 : +q.ts) : 0;
  const idade = ts ? Math.max(0, Math.round((agora - ts) / 1000)) : null;
  const inst = grade(ativo);
  let aberto = null;
  let estendida = null;
  try { const f = sessao || root.DiarioSessoes?.session; if (inst && f) { const s = f(inst, agora); aberto = s && s.state !== 'desconhecido' ? !!s.tradable : null; if (s && !s.tradable && s.negociando && ['overnight', 'pre', 'pos'].includes(s.sessao)) estendida = s.sessao; } } catch (e) { aberto = null; }
  let nivel, rotulo;
  // v1297: bolsa dos EUA 23/5 — preço recente fora do pregão regular aparece com a sessão (OVERNIGHT, PRÉ, PÓS), nunca como "ao vivo" do regular.
  const ROT_EST = { overnight: 'OVERNIGHT', pre: 'PRÉ-MERCADO', pos: 'PÓS-MERCADO' };
  if (aberto === false && estendida && idade != null && idade <= 1200) { nivel = q.rt && !q.atraso && idade <= 120 ? 'vivo' : 'atraso'; rotulo = ROT_EST[estendida]; }
  else if (aberto === false) { nivel = 'fechado'; rotulo = 'FECHADO'; }
  else if (idade == null) { nivel = 'atraso'; rotulo = 'SEM HORÁRIO'; }
  else if (q.rt && !q.atraso && idade <= 120) { nivel = 'vivo'; rotulo = 'AO VIVO'; }
  else if (idade <= 1200 || (q.atraso && idade <= 1800)) { nivel = 'atraso'; rotulo = 'ATRASADO'; }
  else { nivel = 'parado'; rotulo = aberto ? 'PARADO' : 'ANTIGO'; }
  const detalhe = nivel === 'fechado' ? (ts ? 'último ' + quando(ts) : '') : idade == null ? 'sem horário do preço' : idadeTxt(idade) + (q.atraso && nivel !== 'parado' ? ' · fonte com atraso' : '');
  return { nivel, rotulo, fonte, idade, detalhe, aberto, sessao: estendida || undefined, grade: inst };
}
function html(q, opts) {
  const c = classificar(q, opts || {});
  if (!c) return '';
  return '<span class="selo1276 ' + c.nivel + '" title="' + E('Fonte: ' + c.fonte + (c.detalhe ? ' · ' + c.detalhe : '')) + '"><b>' + E(c.rotulo) + '</b> ' +
    E(c.fonte) + (c.detalhe ? ' · ' + E(c.detalhe) : '') + '</span>';
}
return Object.freeze({ versao: 1276, classificar, html, grade });
});
;
/* === src/shared/cripto-mesa-v1277.js === */
/* v1277 — Mesa cripto (Mercado › Mundo/Cotações/Laboratório, logo abaixo do Termômetro de Liquidez).
 * Dados: Worker público /v1/cripto (Cloudflare, cache de 5 min), um pedido ao abrir a aba e outro só pelo botão Atualizar.
 * Contas no aparelho pelo motor central (DiarioEvidenciasEngine): quadrante preço×contratos, funding ponderado com percentil,
 * zonas de liquidação ESTIMADAS. Cada número diz de qual corretora veio. Sem Supabase, sem timers; sai da aba → cancela o pedido. */
;(function (w) {
'use strict';
const d = w.document;
if (!d) return;
const PUB = 'https://diario-trader.lucianosilva43567.workers.dev';
const ABAS = ['mu', 'lab']; // v1312: só em Pulso (antes também em Cotações)
const LS = 'cr1277.ativo';
const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const N = (v, c = 2) => (v == null || !isFinite(v) ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }));
const S = (v, c = 2) => (v == null || !isFinite(v) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), c));
const USD = (v) => { if (v == null || !isFinite(v)) return '—'; const a = Math.abs(v); return 'US$ ' + (a >= 1e9 ? N(a / 1e9, 2) + ' bi' : a >= 1e6 ? N(a / 1e6, 1) + ' mi' : a >= 1e3 ? N(a / 1e3, 0) + ' mil' : N(a, 0)); };
const PX = (v) => (v == null || !isFinite(v) ? '—' : 'US$ ' + N(v, v >= 1000 ? 0 : 2));
const cls = (v) => (v > 0 ? 'g' : v < 0 ? 'r' : '');
const hora = (t) => { try { return new Date(t * 1000).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }); } catch (e) { return ''; } };
const EV = () => w.DiarioEvidenciasEngine;

let ativo = 'BTC';
try { const a = localStorage.getItem(LS); if (a === 'ETH' || a === 'BTC') ativo = a; } catch (e) { /* segue */ }
const memo = new Map(); // ativo → {ts, j}
let ctrl = null, carregando = false, erro = '', ultimoClique = 0;

async function carregar(forcar) {
  const m = memo.get(ativo);
  if (!forcar && m && Date.now() - m.ts < 300e3) return;
  if (carregando) return;
  carregando = true; erro = ''; pinta();
  ctrl = new AbortController();
  const a = ativo;
  try {
    const r = await fetch(PUB + '/v1/cripto?ativo=' + a, { signal: ctrl.signal, credentials: 'omit' });
    const j = await r.json().catch(() => null);
    if (!j || !Array.isArray(j.fontes)) throw new Error(r.ok ? 'resposta inválida' : 'HTTP ' + r.status);
    memo.set(a, { ts: Date.now(), j });
  } catch (e) {
    if (e?.name !== 'AbortError') erro = 'Não deu para buscar agora (' + String(e?.message || e).slice(0, 60) + ').';
  } finally { carregando = false; ctrl = null; pinta(); }
}

/* ---------- blocos ---------- */
const bloco = (tit, corpo, fonte, extra = '') => `<div class="cr1277-b${extra}"><b>${E(tit)}</b>${corpo}${fonte ? `<small class="cr1277-f">${E(fonte)}</small>` : ''}</div>`;
const kv = (k, v, c = '') => `<div class="cr1277-kv"><span>${E(k)}</span><b class="${c}">${v}</b></div>`;
const vazio = (txt) => `<p class="cr1277-v">${E(txt)}</p>`;
const ultimo = (L) => (Array.isArray(L) && L.length ? L.at(-1) : null);

function blocoQuadrante(j) {
  const eng = EV(); if (!eng?.quadranteOI || !j.preco) return bloco('Preço × contratos em aberto', vazio('Sem preço do perpétuo agora.'), '');
  const q4 = eng.quadranteOI(j.preco.h1, j.oi, 4), q24 = eng.quadranteOI(j.preco.h1, j.oi, 24);
  const linha = (q, h) => q ? `<div class="cr1277-q"><span class="cr1277-tag">${h} h</span><b>${E(q.rotulo)}</b><small>Preço <i class="${cls(q.dPreco)}">${S(q.dPreco)}%</i> · contratos <i class="${cls(q.dOi)}">${S(q.dOi)}%</i> (${USD(q.oi1)})</small></div>` : `<div class="cr1277-q"><span class="cr1277-tag">${h} h</span><small>sem contratos em aberto suficientes</small></div>`;
  const ex = [...new Set([...(q4?.corretoras || []), ...(q24?.corretoras || [])])];
  return bloco('Preço × contratos em aberto', linha(q4, 4) + linha(q24, 24) + (q4 ? `<p class="cr1277-n">${E(q4.texto)}</p>` : ''),
    'Preço: perpétuo ' + j.preco.ex + ' · contratos: ' + (ex.length ? ex.join(' + ') : '—'));
}
function blocoFunding(j) {
  const eng = EV(); const f = eng?.fundingCripto?.(j.funding, j.oiAtual);
  if (!f) return bloco('Funding', vazio('Nenhuma corretora devolveu o funding agora.'), '');
  const linhas = f.corretoras.map((c) => kv(c.ex, `${S(c.atual * 100, 4)}%${c.pct != null ? ` · <span class="cr1277-p">percentil ${N(c.pct, 0)}</span>` : ''}`, cls(c.atual))).join('');
  const amostra = f.corretoras.filter((c) => c.n).map((c) => `${c.ex}: ${c.n} taxas em ${N(c.dias, 0)} dias`).join(' · ');
  const alto = f.corretoras.filter((c) => c.pct != null && c.pct >= 90).map((c) => c.ex), baixo = f.corretoras.filter((c) => c.pct != null && c.pct <= 10).map((c) => c.ex);
  return bloco('Funding (por 8 h)', kv(f.ponderadoPorOi ? 'Média ponderada pelos contratos' : 'Média simples', `${S(f.ponderado * 100, 4)}% · ${S(f.anualizado, 1)}% ao ano`, cls(f.ponderado)) + linhas +
    (alto.length ? `<p class="cr1277-n a">Funding entre os 10% mais altos do período em ${E(alto.join(', '))}: comprados pagando caro para manter posição.</p>` : '') +
    (baixo.length ? `<p class="cr1277-n a">Funding entre os 10% mais baixos do período em ${E(baixo.join(', '))}: vendidos pagando para manter posição.</p>` : ''),
    'Percentil contra o histórico de cada corretora (' + (amostra || 'sem histórico') + ').' + (f.corretoras.some((c) => c.ex === 'Hyperliquid') ? ' Hyperliquid cobra por hora: taxa ×8 para comparar.' : '') + ' Frequência passada não é probabilidade.');
}
function blocoLS(j) {
  const L = j.ls || {}, top = ultimo(L.topBinance), vb = ultimo(L.varejoBinance);
  const soma4 = (S) => { if (!Array.isArray(S) || !S.length) return null; const fim = S.at(-1)[0], x = S.filter((r) => r[0] > fim - 4 * 3600); const b = x.reduce((s, r) => s + (r[1] || 0), 0), v = x.reduce((s, r) => s + (r[2] || 0), 0); return b > 0 && v > 0 ? b / v : null; };
  /* Só as corretoras que responderam agora; as que não responderam vão para a nota (nunca linha vazia). */
  const razoes = [['Grandes contas (Binance, por posição)', top], ['Varejo Binance (contas)', vb], ['Varejo Bybit (contas)', ultimo(L.varejoBybit)], ['Varejo OKX (contas)', ultimo(L.varejoOkx)], ['Varejo Bitget (contas)', ultimo(L.varejoBitget)]];
  const agr = [['Binance', soma4(L.takerBinance)], ['OKX', soma4(L.takerOkx)], ['Bitget', soma4(L.takerBitget)]];
  const tem = razoes.filter(([, x]) => x && Number.isFinite(x[1])), temA = agr.filter(([, x]) => x);
  const faltam = [...razoes.filter(([, x]) => !(x && Number.isFinite(x[1]))).map(([k]) => k.replace(/ \(.*\)/, '')), ...agr.filter(([, x]) => !x).map(([k]) => 'Agressão ' + k)];
  if (!tem.length && !temA.length) return bloco('Comprados ÷ vendidos', vazio('Nenhuma corretora devolveu long/short agora.'), '');
  const corpo = tem.map(([k, x]) => kv(k, N(x[1], 2), cls(x[1] - 1))).join('') + temA.map(([k, x]) => kv('Agressão compra ÷ venda, 4 h · ' + k, N(x, 2), cls(x - 1))).join('');
  const div = top && vb ? (top[1] - 1) * (vb[1] - 1) < 0 : false;
  return bloco('Comprados ÷ vendidos', corpo + (div ? `<p class="cr1277-n a">Grandes contas e varejo em lados opostos na Binance (${N(top[1], 2)} × ${N(vb[1], 2)}).</p>` : ''),
    'Razão > 1 = mais comprados. Leitura das últimas horas (1 h por ponto).' + (faltam.length ? ' Sem resposta agora: ' + faltam.join(', ') + '.' : ''));
}
function blocoPremio(j) {
  const p = j.premio, b = j.basis;
  const corpo = (p ? kv('Prêmio Coinbase (US$) × ' + (p?.usdtFonte || 'Binance') + ' (USDT)', `${S(p.pct, 3)}%`, cls(p.pct)) : kv('Prêmio Coinbase', 'sem as duas cotações agora')) +
    (b ? kv('Basis CME (futuro ÷ spot)', `${S(b.pct, 2)}%`, cls(b.pct)) + kv('Basis anualizado', b.anual != null ? `${S(b.anual, 1)}% ao ano` : 'vencimento próximo') + `<p class="cr1277-n">${N(b.dias, 0)} dias até o vencimento estimado.</p>` : kv('Basis CME', 'sem o futuro agora'));
  return bloco('Prêmio dos EUA e basis', corpo, [p ? 'Coinbase ' + PX(p.coinbase) + ' · ' + (p.usdtFonte || 'Binance') + ' ' + PX(p.usdt ?? p.binance) + '. ' + p.nota : '', b ? b.fonte + ' (contrato contínuo) contra spot ' + b.spotFonte + '; vencimento estimado na última sexta-feira do mês.' : ''].filter(Boolean).join(' '));
}
function blocoLiq(j) {
  const l = j.liq, eng = EV(), z = j.preco && eng?.zonasLiquidacao ? eng.zonasLiquidacao(j.preco.h1, j.oi) : null;
  let corpo = l && l.n ? kv('Comprados liquidados', USD(l.longUsd), 'r') + kv('Vendidos liquidados', USD(l.shortUsd), 'g') + `<p class="cr1277-n">${l.n} ordens desde ${E(hora(l.desde))}. Maior: ${USD(l.maiores[0]?.usd)} (${l.maiores[0]?.lado === 'long' ? 'comprado' : 'vendido'} a ${PX(l.maiores[0]?.px)}).</p>` : vazio('A OKX não devolveu liquidações agora.');
  if (z && (z.abaixo.length || z.acima.length)) {
    const li = (x) => `<li><span>${PX(x.px)}</span><b>${USD(x.usd)}</b></li>`;
    corpo += `<div class="cr1277-z"><span class="cr1277-tag est">ESTIMATIVA</span><div><small>Acima (vendidos)</small><ul>${z.acima.map(li).join('') || '<li>—</li>'}</ul></div><div><small>Abaixo (comprados)</small><ul>${z.abaixo.map(li).join('') || '<li>—</li>'}</ul></div></div>` +
      `<p class="cr1277-n">Hipótese: cada aumento de contratos nas últimas ${z.horas} h dividido meio a meio entre compra e venda, com alavancagem de ${z.alavancagens.join('×, ')}×. Não é dado observado.</p>`;
  }
  return bloco('Liquidações', corpo, 'Executadas: OKX (últimas 100 da API). Zonas: cálculo do app com contratos em aberto de ' + ((j.oi || []).map((x) => x.ex).join(' + ') || '—') + '.');
}
function blocoLivro(j) {
  if (!j.prof || !j.prof.length) return bloco('Profundidade do livro', vazio('Livro indisponível agora.'), '');
  const linhas = j.prof.map((p) => `<div class="cr1277-lv"><span>${E(p.ex)} <small>${E(p.par)}</small></span>` +
    kv('±1%: compra · venda', `${USD(p.bid1)} · ${USD(p.ask1)}`) + kv('±2%: compra · venda', `${USD(p.bid2)} · ${USD(p.ask2)}`) +
    kv('Desequilíbrio ±1% (compra ÷ venda)', p.ask1 > 0 ? N(p.bid1 / p.ask1, 2) : '—', p.ask1 > 0 ? cls(p.bid1 / p.ask1 - 1) : '') + '</div>').join('');
  const inc = j.prof.filter((p) => !p.completo).map((p) => p.ex);
  return bloco('Profundidade do livro (spot)', `<div class="cr1277-wg">${linhas}</div>` +
    (inc.length ? `<p class="cr1277-n">${E(inc.join(', '))}: a API não devolveu o livro até ±2%; o valor de ±2% pode estar subestimado.</p>` : ''), 'Soma em dólar das ordens a até 1% e 2% do preço médio.', ' cr1277-w');
}
function blocoTermometro(j) {
  const eng = EV(), st = j.stable, dv = j.dvol, sk = j.skew;
  const varN = (L, dias) => { if (!Array.isArray(L) || L.length < 2) return null; const fim = L.at(-1); const a = L.filter((x) => x[0] <= fim[0] - dias * 86400).at(-1); return a && a[1] > 0 ? (fim[1] / a[1] - 1) * 100 : null; };
  let corpo = '';
  if (st && st.length) { const u = st.at(-1); corpo += kv('Stablecoins em circulação', USD(u[1])) + kv('Variação 7 dias · 30 dias', `<i class="${cls(varN(st, 7))}">${S(varN(st, 7))}%</i> · <i class="${cls(varN(st, 30))}">${S(varN(st, 30))}%</i>`); }
  else corpo += kv('Stablecoins', 'sem dado agora');
  if (dv && dv.length) { const u = dv.at(-1), h = dv.map((x) => x[1]), pc = eng?.percentilDe?.(h, u[1]); corpo += kv('DVOL (vol. implícita 30 dias)', `${N(u[1], 1)}${pc != null ? ` · <span class="cr1277-p">percentil ${N(pc, 0)} em ${h.length} dias</span>` : ''}`); }
  else corpo += kv('DVOL', (j.fontes || []).some((f) => f.id === 'deribit.dvol' && !f.ok) ? 'a Deribit não respondeu ao servidor agora' : 'sem dado agora');
  if (sk) corpo += kv('Inclinação (put −10% menos call +10%)', `${S(sk.rr, 1)} pts de vol.`, sk.rr > 0 ? 'r' : 'g') + `<p class="cr1277-n">Vencimento de ${N(sk.dias, 0)} dias: put ${PX(sk.put.k)} a ${N(sk.put.iv, 1)}% · call ${PX(sk.call.k)} a ${N(sk.call.iv, 1)}%. Positivo = proteção contra queda mais cara.</p>`;
  return bloco('Termômetro de liquidez cripto', `<div class="cr1277-wg">${corpo}</div>`, 'Stablecoins: DefiLlama (oferta total em dólar). DVOL e inclinação: Deribit.', ' cr1277-w');
}

function html() {
  const m = memo.get(ativo), j = m?.j;
  const seg = `<div class="cr1277-seg" role="tablist" aria-label="Ativo">${['BTC', 'ETH'].map((a) => `<button type="button" role="tab" aria-selected="${a === ativo}" class="${a === ativo ? 'on' : ''}" data-cr1277-ativo="${a}">${a}</button>`).join('')}</div>`;
  const topo = `<div class="cr1277-top"><b>Mesa cripto</b>${seg}<button type="button" class="btn s cr1277-at" data-cr1277-atualizar="1"${carregando ? ' disabled' : ''}>${carregando ? 'Buscando…' : 'Atualizar'}</button></div>`;
  if (!j) return topo + (erro ? `<p class="cr1277-v">${E(erro)}</p>` : `<p class="cr1277-v">${carregando ? 'Buscando contratos, funding e livro nas corretoras…' : 'Toque em Atualizar para buscar.'}</p>`);
  const ok = j.fontes.filter((f) => f.ok).length, falhas = j.fontes.filter((f) => !f.ok);
  const fx = [...new Set(falhas.map((f) => f.id.split('.')[0]))];
  /* v1805: diz quem bloqueou o servidor (HTTP 451/403) e de onde vieram os blocos, em vez de só listar quem falhou. */
  const NOME = { binance: 'Binance', bybit: 'Bybit', deribit: 'Deribit', bitget: 'Bitget', okx: 'OKX', coinbase: 'Coinbase', kraken: 'Kraken', hyperliquid: 'Hyperliquid', defillama: 'DefiLlama', yahoo: 'Yahoo' };
  const nm = (x) => NOME[x] || x;
  const bloq = fx.filter((x) => falhas.some((f) => f.id.split('.')[0] === x && /HTTP (451|403)/.test(f.erro || '')));
  const outras = fx.filter((x) => !bloq.includes(x));
  const okEx = [...new Set(j.fontes.filter((f) => f.ok).map((f) => f.id.split('.')[0]))];
  const selo = `<p class="cr1277-selo">Dados de ${E(hora(Date.parse(j.em) / 1000))} · ${ok} de ${j.fontes.length} consultas responderam${okEx.length ? ' (' + E(okEx.map(nm).join(', ')) + ')' : ''}${bloq.length ? ' · ' + E(bloq.map(nm).join(', ')) + ' bloqueiam o servidor do app neste país' : ''}${outras.length ? ' · sem resposta: ' + E(outras.map(nm).join(', ')) : ''}${erro ? ' · ' + E(erro) : ''}</p>`;
  return topo + selo + `<div class="cr1277-g">${blocoQuadrante(j)}${blocoFunding(j)}${blocoLS(j)}${blocoPremio(j)}${blocoLiq(j)}${blocoLivro(j)}${blocoTermometro(j)}</div>`;
}

function pinta() {
  const el = d.getElementById('cr1277');
  if (!el) return;
  w.DiarioScrollAbas?.capture?.(el);
  el.innerHTML = html();
  w.DiarioScrollAbas?.restore?.(el);
}
function montar() {
  const t = typeof tab !== 'undefined' ? tab : '', mk = typeof MKT !== 'undefined' ? MKT.tab : '';
  const existe = d.getElementById('cr1277');
  if (t !== 'mercado' || (mk && !ABAS.includes(mk))) {
    if (ctrl) { try { ctrl.abort(); } catch (e) { /* segue */ } }
    if (existe) existe.remove();
    return;
  }
  const app = d.querySelector('#app:not(.v503-fantasma)'); if (!app) return;
  const host = app.querySelector('.dt395-native-mercado') || app;
  const el = existe || d.createElement('section');
  if (!existe) { el.id = 'cr1277'; el.className = 'card cr1277'; el.setAttribute('aria-label', 'Mesa cripto'); el.innerHTML = html(); }
  /* v1301: o card de Índices B3 entra logo depois do Termômetro; a mesa cripto vem em seguida. */
  /* v1306: o EWZ 24h entra depois dos Índices B3; a mesa cripto fica depois dele. */
  const pp = d.getElementById('pp1306'), ib0 = d.getElementById('ib1301'), ib = pp && pp.parentNode === host ? pp : ib0, liq = ib && ib.parentNode === host ? ib : d.getElementById('liq-sys-panel');
  if (liq && liq.parentNode === host) { if (liq.nextSibling !== el) liq.after(el); }
  else if (el.parentNode !== host) host.appendChild(el);
  if (!memo.has(ativo) && !carregando && !erro) carregar(false);
}

d.addEventListener('click', (e) => {
  const a = e.target.closest?.('[data-cr1277-ativo]');
  if (a) { ativo = a.dataset.cr1277Ativo; erro = ''; try { localStorage.setItem(LS, ativo); } catch (er) { /* segue */ } pinta(); carregar(false); return; }
  if (e.target.closest?.('[data-cr1277-atualizar]')) {
    if (Date.now() - ultimoClique < 60e3 && memo.has(ativo)) { erro = 'Espere 1 minuto entre atualizações (o servidor guarda 5 min).'; pinta(); return; }
    ultimoClique = Date.now(); carregar(true);
  }
});
if (w.TraderUI?.onRender) w.TraderUI.onRender('cripto-mesa-v1277', montar);
d.addEventListener('diario:render', montar);
w.DiarioCriptoMesa = Object.freeze({ versao: 1277, montar, carregar, html });
})(typeof window !== 'undefined' ? window : globalThis);
;
/* === src/studies/videoaula-v1718.js === */
/* v1718 — Videoaula: a voz neural (AulaVozIA, com cache) manda no tempo; o palco desenha os gráficos em cada fala.
 * Aula: src/studies/videoaulas/<id>.json (feita por scripts/gerar-videoaula.cjs). O quadro depende só da fala e do tempo,
 * então avançar, voltar e repetir dão sempre o mesmo desenho. Sem Supabase. */
(function (w, f) { const a = f(w); if (typeof module === 'object' && module.exports) module.exports = a; else w.DiarioVideoaula = a; })(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const d = w.document, AULAS = { 'tela-eua-1': 'EUA 1: recessão, atividade e emprego', 'tela-eua-2': 'EUA 2: inflação, juros e o Fed', 'tela-eua-3': 'EUA 3: famílias, moradia, dívida e comércio', 'tela-tempo': 'Mercado › Tempo: o mercado já esteve assim?', 'tela-pulso': 'Mercado › Pulso: medo, força e dinheiro', 'tela-fluxo': 'Mercado › Fluxo: quem compra e quem vende', 'tela-empresa': 'Terminal: como ler uma empresa', 'tela-mundo': 'Terminal: o mundo na sua ação', 'mercado-ativos': 'Ações e tickers: ON, PN, 11 e a fração', 'candles-anatomia': 'O corpo do candle: quem mandou no dia', 'candles-contexto': 'Contexto: movimento anterior, tempo gráfico e gap', 'candles-fundo': 'Padrões de fundo: o que segura e o que engana', 'candles-topo': 'Padrões de topo: por que não são o fundo ao contrário', 'candles-tres-candles': 'Três candles: estrelas, soldados, corvos e bebê abandonado', 'candles-continuacao': 'Continuação e pausas', 'candles-indecisao': 'Indecisão: doji, piões e o dia seguinte', 'candles-confirmacao': 'Confirmação: volume, suporte e sinais repetidos', 'candles-estatistica': 'Estatística: os padrões contra um dia comum', 'candles-plano': 'O plano: entrada, stop, tamanho e checklist', 'tecnica-base': 'O que é análise técnica e o que é tendência', 'tecnica-dow': 'Teoria de Dow', 'tecnica-pivos': 'Topos, fundos e pivôs', 'tecnica-impulso': 'Impulso, correção e rompimento', 'tecnica-polaridade': 'Suporte, resistência e polaridade', 'tecnica-falso': 'Falsos rompimentos', 'tecnica-medias': 'Médias móveis simples e exponenciais', 'tecnica-alinhamento': 'Alinhamento e efeito elástico', 'tecnica-retracao': 'Retração de Fibonacci', 'tecnica-projecao': 'Projeção de Fibonacci', 'tecnica-obv': 'Volume, OBV e divergências', 'tecnica-rsi': 'RSI e força do movimento', 'tecnica-elliott': 'Ondas de Elliott e o plano completo', 'risco-stop': 'Stop: onde sair quando a ideia falha', 'risco-tamanho': 'Tamanho da posição', 'risco-retorno': 'Relação risco-retorno', 'risco-expectativa': 'Expectativa matemática', 'risco-sequencias': 'Sequências de perdas e risco de ruína', 'risco-drawdown': 'Queda da conta, limites e redução de mão', 'risco-carteira': 'Riscos somados, correlação e gap', 'psicologia-fomo': 'A entrada por medo de ficar de fora', 'psicologia-tilt': 'Perseguir a perda, tirar o stop, dobrar a mão', 'psicologia-vies': 'Vieses de decisão', 'psicologia-diario': 'Diário, revisão, regras se-então e rotina', 'risco-plano': 'O plano completo, do zero', 'opcoes-call-put': 'Calls, puts e prêmio', 'opcoes-payoff': 'Os quatro lados no vencimento', 'opcoes-premio': 'Do que o prêmio é feito', 'opcoes-vol': 'Volatilidade histórica e implícita', 'opcoes-modelo': 'O modelo por dentro: árvore e Black-Scholes', 'opcoes-gregas': 'Delta, gama, teta, vega e rô', 'opcoes-coberta': 'Venda coberta e venda de put com caixa', 'opcoes-travas': 'Travas de alta e de baixa', 'opcoes-volatilidade': 'Straddle, strangle, borboleta, condor e calendário', 'opcoes-protecao': 'Put protetora, colar e proteção de carteira', 'opcoes-rolagem': 'Vencimento, exercício, rolagem e gestão', 'opcoes-b3': 'Regras da B3, imposto e um plano para começar pequeno', 'opcoes-eua': 'Opções nos Estados Unidos', 'price_action-estrutura': 'Contexto e estrutura do mercado', 'price_action-candles': 'O que um candle diz e não diz', 'price_action-sinal': 'Candle de sinal e candle de entrada', 'price_action-tendencias': 'Força de tendência e dias de tendência', 'price_action-pullback': 'Pullback: entrar a favor depois da correção', 'price_action-contagem': 'Primeira e segunda entrada', 'price_action-rompimentos': 'Rompimento saudável e armadilha', 'price_action-lateral': 'Lateralidade: comprar embaixo e vender em cima', 'price_action-canais': 'Canais, cunhas, linhas de tendência e exaustão', 'price_action-reversoes': 'Reversões: topo duplo, fundo duplo e reversão principal', 'price_action-intradia': 'O pregão: abertura, almoço, fechamento e WIN em 5 minutos', 'price_action-plano': 'Plano: gestão, checklist e revisão' }, LETRAS_S = 14.2, POS = 'va1718:pos', DUR = 'va1718:dur:';
  /* v1808: aulas de geopolítica (id geo-...) entram pelo nome que a tela delas registra; o roteiro e a voz ficam no ramo aulas-voz. */
  const GEO = {}, nome = (id) => AULAS[id] || GEO[id], ehGeo = (id) => /^geo-\d{8}-[a-z0-9-]+$/.test(String(id || ''));
  const geo = (id, titulo) => { if (ehGeo(id) && titulo) GEO[id] = String(titulo).slice(0, 160); return !!GEO[id]; };
  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LS = { le: (k, p) => { try { return JSON.parse(w.localStorage.getItem(k)) ?? p; } catch { return p; } }, poe: (k, v) => { try { w.localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
  const rel = (s) => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }, suave = (p) => (p <= 0 ? 0 : p >= 1 ? 1 : 1 - (1 - p) ** 3), lim = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------- telas: junta o que cada fala acrescenta ---------- */
  const SOMA = ['m', 'l', 'x', 'i', 'ma', 'mb'];
  function telas(aula) {
    let cur = null; return aula.blocos.map((b) => b.f.map(({ t }) => {
      const nasce = (v, novo) => (v || []).map((q) => ({ q, novo }));
      if (t.k) { const mesmo = t.k === 'des' && cur?.k === 'des' ? t.p.findIndex((q, i) => String(q) !== String(cur.p[i])) : 0; const o = { ...t, ini: mesmo < 0 ? t.p.length : mesmo, ateAnt: null }; for (const s of SOMA) o[s] = nasce(t[s], true); return (cur = o); }
      const o = { ...cur, ...t, ini: cur.p?.length, ateAnt: cur.ate }; for (const s of SOMA) o[s] = [...cur[s].map((z) => ({ q: z.q, novo: false })), ...nasce(t[s], true)]; return (cur = o);
    }));
  }
  /* ---------- sincronia: acha as pausas da voz e encaixa o começo de cada fala na pausa certa ---------- */
  function pausas(pcm, taxa) {
    const n = Math.round(taxa * 0.02), e = []; let pico = 0; for (let i = 0; i + n <= pcm.length; i += n) { let s = 0; for (let j = i; j < i + n; j += 2) s += Math.abs(pcm[j]); s = s / (n / 2); e.push(s); pico = Math.max(pico, s); }
    const corte = Math.max(60, pico * 0.035), o = []; let a = -1; e.forEach((v, i) => { if (v < corte) { if (a < 0) a = i; } else { if (a > 0 && i - a >= 9) o.push([((a + i) / 2) * 0.02, (i - a) * 0.02]); a = -1; } }); return o;
  }
  function alinhar(pesos, dur, sil) {
    const tot = pesos.reduce((a, b) => a + b, 0) || 1, prev = []; let ac = 0; for (const p of pesos) { prev.push((ac / tot) * dur); ac += p; } if (pesos.length < 2) return prev;
    const n = pesos.length - 1; let ant = [{ c: 0, t: 0, de: null }];
    for (let k = 1; k <= n; k++) { const alvo = prev[k], jan = Math.max(3, dur * 0.06), cand = sil.filter((s) => Math.abs(s[0] - alvo) <= jan).map((s) => [s[0], Math.abs(s[0] - alvo) / jan - Math.min(1, s[1]) * 1.6]); cand.push([alvo, 1.2]); const novo = []; for (const [t, c] of cand) { let m = null; for (const a of ant) if (t > a.t + 0.4 && (!m || a.c < m.c)) m = a; if (m) novo.push({ c: m.c + c, t, de: m }); } if (!novo.length) return prev; ant = novo; }
    let m = ant.reduce((a, b) => (b.c < a.c ? b : a)); const o = []; while (m) { o.unshift(m.t); m = m.de; } return o;
  }
  async function pcmDe(blob) { const b = await blob.arrayBuffer(), v = new DataView(b); let taxa = 24000, off = 12; while (off + 8 <= b.byteLength) { const id = String.fromCharCode(v.getUint8(off), v.getUint8(off + 1), v.getUint8(off + 2), v.getUint8(off + 3)), tam = v.getUint32(off + 4, true); if (id === 'fmt ') taxa = v.getUint32(off + 12, true) || taxa; if (id === 'data') { const fim = Math.min(b.byteLength, off + 8 + (tam || b.byteLength)); return { pcm: new Int16Array(b.slice(off + 8, fim - ((fim - off - 8) % 2))), taxa }; } off += 8 + tam + (tam & 1); } throw Error('áudio sem som'); }
  /** Legenda em pedaços curtos, cortada na pontuação. */
  function legendas(t) { const o = []; let c = ''; for (const p of t.split(/(?<=[.!?:;,])\s+/)) { if (c && (c + ' ' + p).length > 96) { o.push(c); c = p; } else c = c ? c + ' ' + p : p; } if (c) o.push(c); return o; }

  /* ---------- v1742: áudio guardado de vez (ramo aulas-voz, feito por scripts/vozes-aulas.mjs). Não gasta cota nem depende do aparelho ---------- */
  const VOZES = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/aulas-voz/', CVOZ = 'aulas-voz-v1742';
  /** Marca do texto falado: mudou uma letra, muda o nome do arquivo e a voz antiga não toca por engano. */
  function marca(t) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (b >>> 0).toString(16).padStart(8, '0') + (a >>> 0).toString(16).padStart(8, '0'); }
  let idx = null, idxT = 0;
  const indice = () => { if (!idx || Date.now() - idxT > 6e5) { idxT = Date.now(); idx = w.fetch(VOZES + 'indice.json', { credentials: 'omit' }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => { if (j?.aulas) { pronto = j.aulas; LS.poe('va1718:vozes', j.aulas); } return pronto; }); } return idx; };
  let pronto = LS.le('va1718:vozes', {});
  /** Aula nova só aparece quando todas as partes já têm voz. As três primeiras têm a reserva antiga. */
  const ANTIGAS = ['tecnica-base', 'tecnica-dow', 'tecnica-pivos'], liberada = (id) => !!nome(id) && (ANTIGAS.includes(id) || pronto[id]?.ok === true);
  /** v1743: `r` é a aula inteira na voz reserva (Antônio); só existe enquanto a do Gemini não está completa. */
  const vozes_ = (a) => a?.r || a?.v || {};
  async function guardada(id, t) {
    const m = marca(t), a = (await indice())?.[id], v = vozes_(a)[m]; if (!v) return null; const u = VOZES + id + '/' + (a.r ? 'r-' : '') + m + '.mp3'; let c = null; try { c = await w.caches.open(CVOZ); const h = await c.match(u); if (h) return { blob: await h.blob(), dur: v[0], sil: v[1] }; } catch {}
    const r = await w.fetch(u, { credentials: 'omit' }); if (!r.ok) return null; const blob = new Blob([await r.arrayBuffer()], { type: 'audio/mpeg' }); try { await c?.put(u, new Response(blob, { headers: { 'Content-Type': 'audio/mpeg' } })); } catch {} return { blob, dur: v[0], sil: v[1] };
  }
  async function vozDe(id, t) { const g = await guardada(id, t).catch(() => null); if (g) return g; if (!w.AulaVozIA) throw Error('voz'); const blob = await voz(t), { pcm, taxa } = await pcmDe(blob); return { blob, dur: pcm.length / taxa, sil: pausas(pcm, taxa) }; }
  /** A voz falha uma vez ou outra (1 em 21 na medição da v1718): tenta de novo uma única vez. */
  const voz = (t) => w.AulaVozIA.obter(t).catch(() => new Promise((r) => w.setTimeout(r, 2500)).then(() => w.AulaVozIA.obter(t)));

  /* ---------- palco ---------- */
  const claro = () => { const t = LS.le('diario-theme', 'dark'); return t === 'light' || (t === 'auto' && !!w.matchMedia?.('(prefers-color-scheme: light)').matches); };
  const PAL = () => (claro() ? { bg: '#FBFAF6', tx: '#17181C', mut: '#5A5E66', gr: '#E4E2DA', up: '#08806C', dn: '#C92A3A', az: '#1E53E5', am: '#8A5A00', veu: 'rgba(30,83,229,.10)' } : { bg: '#131417', tx: '#F1EFEA', mut: '#A3A7AF', gr: '#2A2C32', up: '#2BB59A', dn: '#F2606E', az: '#7FA4FF', am: '#E0AE4B', veu: 'rgba(127,164,255,.14)' });
  const FONTE = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif', num = (v) => { const c = v < 100 ? 2 : Math.abs(v - Math.round(v)) < 1e-6 ? 0 : 1; return v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }); };
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  function quebra(g, t, lar) { const o = ['']; for (const p of String(t).split(' ')) { const s = (o.at(-1) + ' ' + p).trim(); if (g.measureText(s).width > lar && o.at(-1)) o.push(p); else o[o.length - 1] = s; } return o; }
  /** Desenha a tela no instante dt (s) da fala, que dura `dur`. */
  function quadro(g, W, H, t, dt, dur, velas, P, mac) {
    const u = lim(Math.min(W / 24, H / 17), 13, 30), M = u * 1.1; g.setTransform(g.__dpr || 1, 0, 0, g.__dpr || 1, 0, 0); g.globalAlpha = 1; g.fillStyle = P.bg; g.fillRect(0, 0, W, H); g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineCap = 'round';
    const letra = (px, peso = 400) => { g.font = `${peso} ${px}px ${FONTE}`; }, entra = (atraso, q = 0.5) => suave((dt - atraso) / q);
    const caixa = (txt, x, y, cor, ocup, px = u * 0.82) => { letra(px, 600); const l = g.measureText(txt).width + px * 0.9, a = px * 1.65; let X = lim(x - l / 2, 4, W - l - 4), Y = lim(y - a / 2, 4, H - a - 4); for (let k = 0; k < 6; k++) { const c = ocup.find((o) => X < o[0] + o[2] && X + l > o[0] && Y < o[1] + o[3] && Y + a > o[1]); if (!c) break; Y = y >= c[1] + c[3] / 2 ? c[1] + c[3] + 3 : c[1] - a - 3; Y = lim(Y, 4, H - a - 4); } ocup.push([X, Y, l, a]); g.fillStyle = P.bg; g.strokeStyle = cor; g.lineWidth = 1.2; g.beginPath(); g.roundRect ? g.roundRect(X, Y, l, a, 5) : g.rect(X, Y, l, a); g.fill(); g.stroke(); g.fillStyle = cor; g.textAlign = 'left'; g.fillText(txt, X + px * 0.45, Y + a / 2 + 0.5); };
    if (t.k === 'tit') { let px = lim(W / 13, 26, 62); letra(px, 700); let ls = quebra(g, t.t, W - M * 2); while (ls.length > 4 && px > 20) { px *= 0.88; letra(px, 700); ls = quebra(g, t.t, W - M * 2); } const ps = px * 0.5; letra(ps); const s2 = t.s ? quebra(g, t.s, W - M * 2) : [], alt = ls.length * px * 1.18 + (s2.length ? px * 0.5 + s2.length * ps * 1.35 : 0); let y = (H - alt) / 2 + px * 0.6; g.textAlign = 'left'; letra(px, 700); g.fillStyle = P.tx; ls.forEach((x, i) => { g.globalAlpha = entra(i * 0.12); g.fillText(x, M, y + (1 - entra(i * 0.12)) * 14); y += px * 1.18; }); y += px * 0.2; letra(ps); g.fillStyle = P.mut; g.globalAlpha = entra(0.5); s2.forEach((x) => { g.fillText(x, M, y); y += ps * 1.35; }); g.globalAlpha = 1; return; }
    if (t.k === 'lis') { let px = lim(W / 19, 17, 34); const monta = () => { letra(px * 1.12, 700); const c = quebra(g, t.t, W - M * 2); letra(px); return { c, i: t.i.map((z) => ({ ...z, ls: quebra(g, z.q, W - M * 2 - px * 1.1) })) }; }; let o = monta(); const alt = () => o.c.length * px * 1.4 + px * 0.8 + o.i.reduce((s, z) => s + z.ls.length * px * 1.3 + px * 0.55, 0); while (alt() > H - M * 1.6 && px > 12) { px *= 0.94; o = monta(); }
      let y = Math.max(M, (H - alt()) / 2) + px * 0.6; g.textAlign = 'left'; letra(px * 1.12, 700); g.fillStyle = P.tx; o.c.forEach((x) => { g.fillText(x, M, y); y += px * 1.4; }); y += px * 0.6; letra(px); const nv = o.i.filter((z) => z.novo).length; let k = 0; o.i.forEach((z) => { const at = z.novo ? 0.3 + (k++ * Math.max(0.5, dur * 0.8)) / Math.max(1, nv) : -9, a = entra(at); if (a > 0) { g.globalAlpha = a; g.fillStyle = P.az; g.fillRect(M, y - px * 0.42, px * 0.2, px * 0.84 + (z.ls.length - 1) * px * 1.3); g.fillStyle = P.tx; z.ls.forEach((x, i) => g.fillText(x, M + px * 0.95 + (1 - a) * 12, y + i * px * 1.3)); } y += z.ls.length * px * 1.3 + px * 0.55; }); g.globalAlpha = 1; return; }
    if (t.k === 'bar') { letra(u * 1.05, 700); g.fillStyle = P.tx; g.textAlign = 'left'; const c = quebra(g, t.t, W - M * 2); c.forEach((x, i) => g.fillText(x, M, M + u * 0.4 + i * u * 1.4)); const y0 = M + c.length * u * 1.4 + u * 1.6, max = Math.max(...t.i.map((z) => z.q[1])), h = (H - y0 - M) / t.i.length; letra(u * 1.25, 700); const rot = Math.max(u * 5, u * 0.6 + Math.max(...t.i.map(({ q }) => g.measureText(q[2]).width))); /* v1759: o rótulo mais comprido cabe inteiro */ letra(u * 0.95); const lado = h < u * 2.7, nx = lado ? Math.max(...t.i.map(({ q }) => g.measureText(q[0]).width)) + u * 0.8 : 0; /* v1762: com muitas barras, o nome vai ao lado e não em cima */ t.i.forEach(({ q }, i) => { const a = entra(0.4 + i * 0.7, 1.1), y = y0 + i * h, hb = Math.min(h * (lado ? 0.6 : 0.42), u * 2.6), yb = lado ? y : y + u * 0.9, cor = q[3] > 0 ? P.up : q[3] < 0 ? P.dn : P.mut; letra(u * 0.95); g.fillStyle = P.tx; g.fillText(q[0], M, lado ? yb + hb / 2 : y); g.fillStyle = cor; const lar = (W - M * 2 - rot - nx) * (q[1] / max) * a; g.fillRect(M + nx, yb, lar, hb); letra(u * 1.25, 700); g.globalAlpha = a; g.fillText(q[2], M + nx + lar + u * 0.5, yb + hb / 2); g.globalAlpha = 1; }); return; }
    if (t.k === 'des') {
      const xs = t.p.map((q) => q[0]), hs = (t.h || []).map((q) => q[0]), ys = [...t.p.map((q) => q[1]), ...hs], X0 = Math.min(...xs), X1 = t.w ? t.w[0] : Math.max(...xs), Y0 = t.y ? t.y[0] : Math.min(...ys), Y1 = t.y ? t.y[1] : t.w ? t.w[1] : Math.max(...ys), px = (x) => M * 1.3 + ((x - X0) / (X1 - X0)) * (W - M * 2.8), py = (y) => H - M * 2.4 - ((y - Y0) / (Y1 - Y0 || 1)) * (H - M * 5), cor = t.c === 'alta' ? P.up : t.c === 'baixa' ? P.dn : P.az, n = t.p.length, ini = Math.max(0, (t.ini || 0) - 1), tempo = lim(dur * 0.72, 1.2, 14), ate = ini + (n - 1 - ini) * lim(dt / tempo, 0, 1), oc = [];
      (t.h || []).forEach(([y, r], i) => { g.globalAlpha = entra(0.2 + i * 0.4); g.setLineDash([7, 6]); g.strokeStyle = P.am; g.lineWidth = 1.5; g.beginPath(); g.moveTo(M, py(y)); g.lineTo(W - M, py(y)); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; });
      /* Nome da linha tracejada: vai para o canto em que o desenho e as etiquetas não passam por cima (v1719). */
      const nomeLinha = ([y, r], i) => { letra(u * 0.82, 600); const et = (t.r || []).map(([j, s]) => { const q = t.p[j], alto = [t.p[j - 1], t.p[j + 1]].filter(Boolean).every((v) => v[1] <= q[1]), l = g.measureText(s).width + u; return [lim(px(q[0]) - l / 2, 4, W - l - 4), py(q[1]) + (alto ? -u * 2.05 : u * 0.65), l, u * 1.4]; }); letra(u * 0.8); const l = g.measureText(r).width, a = u * 1.05; let m = null;
        for (const [k, x] of [M, W - M - l, (W - l) / 2].entries()) for (const [z, yy] of (i ? [u * 0.75, -u * 0.7] : [-u * 0.7, u * 0.75]).entries()) { const c = [x, py(y) + yy - a / 2, l, a]; let n = k * 0.2 + z * 0.1; for (let j = 1; j < t.p.length; j++) for (let f = 0; f <= 1; f += 0.04) { const X = px(t.p[j - 1][0] + (t.p[j][0] - t.p[j - 1][0]) * f), Y = py(t.p[j - 1][1] + (t.p[j][1] - t.p[j - 1][1]) * f); if (X > c[0] - 4 && X < c[0] + l + 4 && Y > c[1] && Y < c[1] + a) { n += 1; break; } } n += 2 * et.filter((e) => e[0] < c[0] + l && e[0] + e[2] > c[0] && e[1] < c[1] + a && e[1] + e[3] > c[1]).length; if (!m || n < m.n) m = { n, c }; }
        g.globalAlpha = entra(0.2 + i * 0.4); if (m.n >= 1) { g.fillStyle = P.bg; g.fillRect(m.c[0] - 3, m.c[1], l + 6, a); } g.fillStyle = P.am; g.textAlign = 'left'; g.fillText(r, m.c[0], m.c[1] + a / 2); g.globalAlpha = 1; };
      g.strokeStyle = cor; g.lineWidth = Math.max(3, u * 0.2); g.beginPath(); for (let i = 0; i <= Math.floor(ate); i++) { const q = t.p[i]; i ? g.lineTo(px(q[0]), py(q[1])) : g.moveTo(px(q[0]), py(q[1])); } const fr = ate % 1, a = t.p[Math.floor(ate)], b = t.p[Math.min(n - 1, Math.floor(ate) + 1)], pt = [px(a[0] + (b[0] - a[0]) * fr), py(a[1] + (b[1] - a[1]) * fr)]; g.lineTo(...pt); g.stroke(); g.fillStyle = cor; g.beginPath(); g.arc(...pt, u * 0.28, 0, 7); g.fill(); (t.h || []).forEach(nomeLinha);
      if (t.reta && ate >= t.reta[1]) { const [p, q] = t.reta.map((i) => t.p[i]), k = (q[1] - p[1]) / (q[0] - p[0]), ex = t.p[Math.floor(ate)][0]; g.setLineDash([7, 5]); g.strokeStyle = P.am; g.lineWidth = 2; g.beginPath(); g.moveTo(px(p[0]), py(p[1])); g.lineTo(px(ex), py(p[1] + k * (ex - p[0]))); g.stroke(); g.setLineDash([]); }
      (t.r || []).forEach(([i, r]) => { if (ate < i) return; const q = t.p[i], viz = [t.p[i - 1], t.p[i + 1]].filter(Boolean), alto = viz.every((v) => v[1] <= q[1]); g.fillStyle = cor; g.beginPath(); g.arc(px(q[0]), py(q[1]), u * 0.24, 0, 7); g.fill(); caixa(r, px(q[0]), py(q[1]) + (alto ? -u * 1.35 : u * 1.35), alto ? P.tx : P.mut, oc); }); return;
    }
    if (t.k === 'lin') {
      const mi = (x) => (+x.slice(0, 4) - 1988) * 12 + +x.slice(5, 7) - 1, i0 = mi(t.de), i1 = mi(t.ate), L = t.g.map((q) => { const [a, v] = mac.s[q[1] + '|' + q[2] + '|' + (q[3] || 1)]; return { n: q[0], at: (i) => v[i - a] ?? null }; }), fim = Math.max(...L.map((l) => { let i = i1; while (i > i0 && l.at(i) == null) i--; return i; }));
      const novo = t.ateAnt === null, ate = novo ? i0 + (fim - i0) * suave(lim(dt / lim(dur * 0.6, 1.2, 9), 0, 1)) : fim, vs = L.flatMap((l) => Array.from({ length: fim - i0 + 1 }, (_, j) => l.at(i0 + j)).filter((x) => x != null)); let lo = Math.min(...vs, t.ref ?? Infinity), hi = Math.max(...vs, t.ref ?? -Infinity); if (t.corte) { lo = Math.max(lo, t.corte[0]); hi = Math.min(hi, t.corte[1]); }
      const lg = t.log && lo > 0, F = lg ? Math.log : (x) => x, a0 = F(lo), b0 = F(hi), fo = (b0 - a0) * 0.13 || 1, A0 = a0 - fo, B0 = b0 + fo, xR = W - u * 4, topo = u * 3.1 + (L.length > 1 ? u * 1.2 : 0), base = H - u * 2, X = (i) => M * 0.7 + ((i - i0) / Math.max(1, fim - i0)) * (xR - M * 0.7), Y = (x) => base - ((F(lim(x, lo, hi)) - A0) / (B0 - A0)) * (base - topo), CO = [P.az, P.am];
      letra(u * 0.98, 700); g.fillStyle = P.tx; g.textAlign = 'left'; const ls = quebra(g, t.t, W - M * 1.4); g.fillText(ls[0] + (ls[1] ? '…' : ''), M * 0.7, u * 1.15); letra(u * 0.78); let lx = M * 0.7; if (L.length > 1) L.forEach((l, k) => { g.fillStyle = CO[k]; g.fillRect(lx, u * 2.5, u * 0.9, u * 0.22); g.fillText(l.n, lx + u * 1.2, u * 2.6); lx += g.measureText(l.n).width + u * 2.2; });
      for (const [a, b] of mac.rec) { if (b < i0 || a > ate) continue; const x1 = X(Math.max(i0, a)), x2 = Math.max(x1 + 3, X(Math.min(ate, b))); g.fillStyle = P.mut; g.globalAlpha = 0.24; g.fillRect(x1, topo, x2 - x1, base - topo); g.globalAlpha = 1; }
      const lgT = (m) => m.flatMap((x) => [10, 100, 1e3, 1e4].map((q) => x * q)).filter((x) => F(x) > A0 && F(x) < B0), br = (hi - lo) / 4, m10 = 10 ** Math.floor(Math.log10(br || 1)), ps = [1, 2, 2.5, 5, 10].map((z) => z * m10).find((z) => z >= br) || 1, tk = lg ? (lgT([1, 2, 5]).length > 2 ? lgT([1, 2, 5]) : lgT([1, 1.25, 1.5, 2, 3, 4, 5, 6, 8])) : Array.from({ length: 12 }, (_, j) => (Math.ceil(lo / ps) + j) * ps).filter((x) => x <= hi + 1e-9), cs = lg ? 0 : ps % 1 ? (ps * 10) % 1 ? 2 : 1 : 0;
      letra(u * 0.72); for (const x of tk) { g.strokeStyle = P.gr; g.lineWidth = 1; g.beginPath(); g.moveTo(M * 0.7, Y(x)); g.lineTo(xR, Y(x)); g.stroke(); g.fillStyle = P.mut; g.textAlign = 'left'; g.fillText(x.toLocaleString('pt-BR', { minimumFractionDigits: cs, maximumFractionDigits: cs }).replace('-', '−') + (t.u === '%' ? '%' : ''), xR + 6, Y(x)); }
      const anos = (fim - i0) / 12, pa = [1, 2, 5, 10].find((z) => (anos / z) * u * 3 < xR - M) || 10; g.textAlign = 'center'; g.fillStyle = P.mut; if (anos <= 3) { const pm = [1, 2, 3, 6].find((z) => ((fim - i0) / z) * u * 3.4 < xR - M) || 6; for (let i = i0; i <= fim; i++) if ((i - i0) % pm === 0 && X(i) < xR - u) g.fillText(MES[i % 12] + '/' + String(1988 + Math.floor(i / 12)).slice(2), Math.max(X(i), M * 0.7 + u), H - u * 0.9); } else for (let i = i0; i <= fim; i++) if (i % 12 === 0 && (1988 + i / 12) % pa === 0) g.fillText(String(1988 + i / 12), lim(X(i), M * 0.7 + u, xR), H - u * 0.9);
      let rotulo = null; if (t.ref != null) { g.setLineDash([7, 5]); g.strokeStyle = t.refT ? P.dn : P.mut; g.lineWidth = 1.4; g.beginPath(); g.moveTo(M * 0.7, Y(t.ref)); g.lineTo(xR, Y(t.ref)); g.stroke(); g.setLineDash([]); if (t.refT) { rotulo = () => { letra(u * 0.76, 600); const l = g.measureText(t.refT).width; g.fillStyle = P.bg; g.fillRect(M * 0.7 + 1, Y(t.ref) - u * 1.15, l + 6, u); g.fillStyle = P.dn; g.textAlign = 'left'; g.fillText(t.refT, M * 0.7 + 4, Y(t.ref) - u * 0.65); }; } }
      const barra = t.g[0][2] === 'dif'; g.save(); g.beginPath(); g.rect(M * 0.7 - 2, topo - 2, xR - M * 0.7 + 6, base - topo + 4); g.clip();
      L.forEach((l, k) => { if (barra && !k) { const lb = Math.max(1, ((xR - M) / (fim - i0 + 1)) * 0.66); for (let i = i0; i <= ate; i++) { const x = l.at(i); if (x == null) continue; g.fillStyle = x < 0 ? P.dn : P.up; g.globalAlpha = L.length > 1 ? 0.55 : 0.9; g.fillRect(X(i) - lb / 2, Math.min(Y(0), Y(x)), lb, Math.max(1, Math.abs(Y(x) - Y(0)))); } g.globalAlpha = 1; return; } g.strokeStyle = CO[k]; g.lineWidth = Math.max(2, u * 0.15); g.beginPath(); let on = 0, px = 0, pv = 0; for (let i = i0; i <= ate; i++) { const x = l.at(i); if (x == null) continue; on ? g.lineTo(X(i), Y(x)) : g.moveTo(X(i), Y(x)); on = 1; px = X(i); pv = Y(x); } g.stroke(); if (on && ate >= fim) { g.fillStyle = CO[k]; g.beginPath(); g.arc(px, pv, u * 0.22, 0, 7); g.fill(); } }); g.restore(); rotulo?.();
      const oc = [], nv = t.m.filter((z) => z.novo).length; let ord = 0; for (const { q, novo: nn } of t.m) { const i = mi(q.d), a = nn ? entra((novo ? lim(dur * 0.6, 1.2, 9) * 0.9 : 0.3) + (ord++ * Math.max(0.4, dur * 0.25)) / Math.max(1, nv)) : 1; if (a <= 0) continue; const y = Y(q.p), cor = q.s > 0 ? P.up : P.dn, c2 = barra ? P.tx : cor; g.globalAlpha = a; g.fillStyle = c2; g.beginPath(); g.arc(X(i), y, u * 0.2, 0, 7); g.fill(); caixa(q.t, X(i), y - q.s * u * 1.35, c2, oc, u * 0.78); g.globalAlpha = 1; } return;
    }
    const painel = (at, de, ate, ateAnt, marcas, linhas, faixas, vol, y0, alt, nome) => {
      const L = velas[at], i0 = Math.max(0, L.findIndex((x) => x[0] >= de)), acha = (q) => { let i = L.length - 1; while (i > 0 && L[i][0] > q) i--; return i; }, fim = acha(ate), ant = ateAnt && ateAnt >= de ? acha(ateAnt) : i0 + Math.round((fim - i0) * 0.12), tempo = lim(dur * 0.7, 1.2, 12), cur = ant + (fim - ant) * suave(lim(dt / tempo, 0, 1)), ult = Math.floor(cur), xR = W - u * 3.4, hv = vol ? alt * 0.17 : 0, topo = y0 + u * 2.1, base = y0 + alt - u * 1.7 - hv, cab = Math.max(18, cur - i0 + 1.5), larg = (xR - M * 0.6) / cab, X = (i) => M * 0.6 + (i - i0 + 0.5) * larg;
      let hi = -Infinity, lo = Infinity; for (let i = i0; i <= ult; i++) { hi = Math.max(hi, L[i][2]); lo = Math.min(lo, L[i][3]); } for (const { q } of linhas) if (!q.a) { hi = Math.max(hi, q.p); lo = Math.min(lo, q.p); } const fol = (hi - lo) * 0.14 || 1; hi += fol; lo -= fol; const Y = (v) => base - ((v - lo) / (hi - lo)) * (base - topo);
      letra(u * 0.95, 700); g.fillStyle = P.tx; g.textAlign = 'left'; g.fillText(nome, M * 0.6, y0 + u * 0.95); letra(u * 0.8); g.fillStyle = P.mut; const dd = L[ult][0]; g.textAlign = 'right'; g.fillText(`${+dd.slice(6)} ${MES[+dd.slice(4, 6) - 1]} ${dd.slice(0, 4)}`, W - M * 0.6, y0 + u * 0.95);
      const bruto = (hi - lo) / 4, m10 = 10 ** Math.floor(Math.log10(bruto)), passo = [1, 2, 2.5, 5, 10].map((z) => z * m10).find((z) => z >= bruto); letra(u * 0.72); g.textAlign = 'left'; for (let v = Math.ceil(lo / passo) * passo; v < hi; v += passo) { g.strokeStyle = P.gr; g.lineWidth = 1; g.beginPath(); g.moveTo(M * 0.6, Y(v)); g.lineTo(xR, Y(v)); g.stroke(); g.fillStyle = P.mut; g.fillText(num(v), xR + 6, Y(v)); }
      let ux = -99; for (let i = i0; i <= ult; i++) { const a = L[i][0].slice(0, 6); if (i > i0 && a !== L[i - 1][0].slice(0, 6) && X(i) - ux > u * 3.1 && X(i) < xR - u) { ux = X(i); g.fillStyle = P.mut; g.textAlign = 'center'; g.fillText(a.slice(4) === '01' ? a.slice(0, 4) : MES[+a.slice(4) - 1], ux, y0 + alt - u * 0.8); } }
      for (const { q, novo } of faixas) { if (q.de > dd) continue; const a = novo ? entra(0.3, 0.8) : 1, x1 = X(acha(q.de)) - larg / 2, x2 = X(Math.min(ult, acha(q.ate))) + larg / 2; g.globalAlpha = a; g.fillStyle = P.veu; g.fillRect(x1, Y(q.b), x2 - x1, Y(q.a) - Y(q.b)); g.strokeStyle = P.az; g.lineWidth = 1.2; g.strokeRect(x1, Y(q.b), x2 - x1, Y(q.a) - Y(q.b)); g.globalAlpha = 1; }
      if (vol) { let mv = 0; for (let i = i0; i <= ult; i++) mv = Math.max(mv, L[i][5]); for (let i = i0; i <= ult; i++) { const sb = L[i][4] >= (L[i - 1]?.[4] ?? L[i][1]); g.fillStyle = sb ? P.up : P.dn; g.globalAlpha = 0.55; const h = (L[i][5] / mv) * hv; g.fillRect(X(i) - larg * 0.36, y0 + alt - u * 1.5 - h, Math.max(1, larg * 0.72), h); } g.globalAlpha = 1; }
      for (let i = i0; i <= ult; i++) { const [, o, h, l, c] = L[i], cor = c >= o ? P.up : P.dn; g.strokeStyle = g.fillStyle = cor; g.lineWidth = Math.max(1, Math.min(1.6, larg * 0.2)); g.beginPath(); g.moveTo(X(i), Y(h)); g.lineTo(X(i), Y(l)); g.stroke(); if (larg > 2.4) g.fillRect(X(i) - larg * 0.35, Y(Math.max(o, c)), larg * 0.7, Math.max(1, Math.abs(Y(o) - Y(c)))); }
      const oc = []; for (const { q, novo } of linhas) { const a = novo ? entra(0.4, 0.9) : 1; if (q.a) { const ia = acha(q.a[0]), k = (q.b[1] - q.a[1]) / (acha(q.b[0]) - ia), e = ia + Math.max(0, ult - ia) * a; if (ult > ia) { g.setLineDash([7, 5]); g.strokeStyle = P.am; g.lineWidth = 2; g.beginPath(); g.moveTo(X(ia), Y(q.a[1])); g.lineTo(X(e), Y(q.a[1] + k * (e - ia))); g.stroke(); g.setLineDash([]); } continue; } g.setLineDash([7, 5]); g.strokeStyle = P.am; g.lineWidth = 1.6; g.beginPath(); g.moveTo(M * 0.6, Y(q.p)); g.lineTo(M * 0.6 + (xR - M * 0.6) * a, Y(q.p)); g.stroke(); g.setLineDash([]); if (a > 0.6) { letra(u * 0.78, 600); const l = g.measureText(q.t).width; caixa(q.t, M * 0.6 + l / 2 + u * 0.4, Y(q.p) + u * 1.05, P.am, oc, u * 0.78); } }
      for (const { q } of faixas) if (q.t && q.de <= dd) caixa(q.t, (X(acha(q.de)) + X(Math.min(ult, acha(q.ate)))) / 2, Y(q.b) - u * 0.95, P.az, oc);
      for (const { q } of marcas) { if (q.d > dd) continue; const i = acha(q.d), y = Y(q.p), cor = q.s > 0 ? P.up : P.dn; g.fillStyle = cor; g.beginPath(); g.arc(X(i), y, u * 0.2, 0, 7); g.fill(); caixa(q.t, X(i), y - q.s * u * 1.25, cor, oc, u * 0.76); }
    };
    if (t.k === 'graf') painel(t.a, t.de, t.ate, t.ateAnt, t.m, t.l, t.x, t.v, 0, H, t.a);
    else if (t.k === 'duo') { painel(t.a, t.de, t.ate, t.ateAnt, t.ma, [], [], 0, 0, H / 2, t.a); painel(t.b, t.de, t.ate, t.ateAnt, t.mb, [], [], 0, H / 2, H / 2, t.b); }
  }

  /* ================= player ================= */
  let A = null; const dados = {};
  async function carregar(id) { if (dados[id]) return dados[id]; const r = await w.fetch(ehGeo(id) ? VOZES + 'geo/' + id + '.json' : './src/studies/videoaulas/' + id + '.json?v=' + encodeURIComponent(w.DIARIO_RELEASE?.version || '1718'), ehGeo(id) ? { credentials: 'omit' } : undefined); if (!r.ok) throw Error('Não consegui abrir a aula. Confira a internet.'); return (dados[id] = await r.json()); }
  const texto = (b) => b.f.map((x) => x.f || x.d).join(' ');
  const ICO = { x: 'M6 6l12 12M18 6L6 18', toca: 'M8 5l11 7-11 7z', para: 'M8 5v14M16 5v14', lista: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', volta: 'M11 7l-5 5 5 5M18 7l-5 5 5 5', vai: 'M13 7l5 5-5 5M6 7l5 5-5 5' }, ico = (k, t = 22) => `<svg viewBox="0 0 24 24" width="${t}" height="${t}" fill="${k === 'toca' ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICO[k]}"/></svg>`;
  /** Som de 0,05 s: o iPhone só deixa tocar depois se o primeiro som nascer do toque. */
  const mudo = () => { const n = 1200, b = new Uint8Array(44 + n), v = new DataView(b.buffer), s = (o, t) => [...t].forEach((c, i) => { b[o + i] = c.charCodeAt(0); }); s(0, 'RIFF'); v.setUint32(4, 36 + n, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 24000, true); v.setUint32(28, 48000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n, true); return URL.createObjectURL(new Blob([b], { type: 'audio/wav' })); };
  async function abrir(id, parte = '') {
    if (!d || !nome(id)) return; fechar(); const foco = d.activeElement, s = d.createElement('section'); s.id = 'va1718'; s.setAttribute('role', 'dialog'); s.setAttribute('aria-modal', 'true'); s.setAttribute('aria-label', 'Videoaula: ' + nome(id)); s.className = claro() ? 'va-claro' : ''; s.setAttribute('data-noclaro', '');
    s.innerHTML = `<header><button type="button" data-va="x" aria-label="Fechar aula">${ico('x')}</button><div><b>${E(nome(id))}</b><span data-va-bloco></span></div><button type="button" data-va="lista" aria-expanded="false" aria-label="Partes da aula">${ico('lista')}</button></header><div class="va-palco"><canvas role="img"></canvas><div class="va-msg" role="status">Abrindo a aula…</div><div class="va-q" hidden></div><div class="va-lista" hidden></div></div><p class="va-leg"></p><div class="va-ctl"><input type="range" min="0" max="10000" value="0" step="1" aria-label="Posição na aula" data-va-pos><div><span data-va-tempo>0:00</span><button type="button" data-va="menos" aria-label="Voltar 10 segundos">${ico('volta')}</button><button type="button" class="va-toca" data-va="toca" aria-label="Tocar">${ico('toca', 26)}</button><button type="button" data-va="mais" aria-label="Avançar 10 segundos">${ico('vai')}</button><button type="button" data-va="vel" aria-label="Velocidade">1×</button></div></div>`;
    d.body.appendChild(s); d.body.classList.add('va1718-on'); const a = new w.Audio(); a.preload = 'auto'; a.src = mudo(); a.play?.().catch?.(() => {});
    A = { id, s, foco, a, i: -1, t: 0, toca: false, mudo: false, vel: 1, notas: {}, marcos: [], dur: [], raf: 0, vez: 0 }; const X = A; s.querySelector('[data-va="x"]').focus({ preventScroll: true });
    s.addEventListener('click', clique); s.querySelector('[data-va-pos]').addEventListener('input', (e) => irPara((+e.target.value / 1e4) * total())); w.addEventListener('keydown', tecla, true); a.addEventListener('ended', () => { if (A === X && X.pronto) fimBloco(); }); X.ro = w.ResizeObserver ? new w.ResizeObserver(() => pinta()) : null; X.ro?.observe(s.querySelector('.va-palco'));
    try { X.aula = await carregar(id); } catch (e) { return A === X && msg(E(e.message), [['tenta0', 'Tentar de novo']]); } if (A !== X) return;
    X.telas = telas(X.aula); const g = LS.le(DUR + id, {}); X.dur = X.aula.blocos.map((b, i) => g[i] || vozes_(pronto[id])[marca(texto(b))]?.[0] || texto(b).length / LETRAS_S); const ini = parte ? X.aula.blocos.findIndex((b) => b.t === parte) : -1, p = ini >= 0 ? { i: ini, t: 0 } : LS.le(POS, {})[id]; /* v1776: o botão da aba abre já na parte dela */ bloco(p && X.aula.blocos[p.i] ? p.i : 0, p?.t || 0, true);
    try { X.trava = await w.navigator?.wakeLock?.request?.('screen'); } catch {}
  }
  const q = (x) => A?.s.querySelector(x), total = () => A.dur.reduce((x, y) => x + y, 0), antes = (i) => A.dur.slice(0, i).reduce((x, y) => x + y, 0);
  function msg(h, bts = []) { const e = q('.va-msg'); if (!e) return; e.hidden = !h; e.innerHTML = h ? `<p>${h}</p>${bts.map(([k, n]) => `<button type="button" data-va="${k}">${n}</button>`).join('')}` : ''; }
  const agora = () => (A.mudo ? A.t + (A.toca ? ((w.performance.now() - A.rel) / 1000) * A.vel : 0) : A.pronto ? A.a.currentTime : A.t);
  /** Abre um bloco no segundo t. O áudio do seguinte já vai sendo preparado. */
  async function bloco(i, t = 0, tocar = true) {
    const X = A, vez = ++X.vez, b = X.aula.blocos[i]; X.i = i; X.t = t; X.pronto = false; X.fim = false; X.a.pause(); q('.va-q').hidden = true; q('[data-va-bloco]').textContent = `${i + 1} de ${X.aula.blocos.length} · ${b.t}`; X.quer = tocar; X.toca = false; X.marcos = alinhar(b.f.map((x) => (x.f || x.d).length), X.dur[i], []); msg(''); pinta(); botao();
    if (X.mudo) { X.toca = tocar; X.rel = w.performance.now(); botao(); return laco(); }
    const aviso = w.setTimeout(() => A === X && X.vez === vez && msg('Preparando a voz desta parte. Na primeira vez pode levar até um minuto.'), 500);
    try {
      const { blob, dur, sil } = await vozDe(X.id, texto(b)); if (A !== X || X.vez !== vez) return;
      X.dur[i] = dur; const g = LS.le(DUR + X.id, {}); g[i] = Math.round(X.dur[i] * 10) / 10; LS.poe(DUR + X.id, g); X.marcos = alinhar(b.f.map((x) => (x.f || x.d).length), X.dur[i], sil);
      if (X.url) URL.revokeObjectURL(X.url); X.url = URL.createObjectURL(blob); X.a.src = X.url; X.a.playbackRate = X.vel; await new Promise((ok, no) => { X.a.onloadedmetadata = ok; X.a.onerror = () => no(Error('som')); X.a.load(); }); if (A !== X || X.vez !== vez) return; X.a.currentTime = Math.min(t, X.dur[i] - 0.2); X.a.playbackRate = X.vel; X.pronto = true; w.clearTimeout(aviso); msg('');
      const pr = X.aula.blocos[i + 1]; if (pr) vozDe(X.id, texto(pr)).catch(() => {}); if (X.quer) await tocar_(); else pinta();
    } catch (e) { if (A === X && X.vez === vez) msg('A voz não respondeu agora. O limite grátis do dia pode ter acabado. O que já foi gerado fica guardado.', [['tenta', 'Tentar de novo'], ['mudo', 'Seguir só com legenda']]); } finally { w.clearTimeout(aviso); }
  }
  async function tocar_() { const X = A; if (X.mudo) { X.rel = w.performance.now(); X.toca = true; } else { if (!X.pronto) { X.quer = true; return; } try { await X.a.play(); if (A !== X) return; X.toca = true; } catch { X.toca = false; msg('Toque para começar.', [['toca', 'Tocar a aula']]); } } if (X.toca) msg(''); botao(); laco(); }
  function pausar() { if (!A) return; A.t = agora(); A.toca = false; A.quer = false; A.a.pause(); guardar(); botao(); pinta(); }
  function botao() { const b = q('[data-va="toca"].va-toca'); if (!b) return; const on = A.toca || (A.quer && !A.pronto && !A.mudo); b.innerHTML = ico(on ? 'para' : 'toca', 26); b.setAttribute('aria-label', on ? 'Pausar' : 'Tocar'); }
  const guardar = () => { if (!A?.aula || A.i < 0) return; const p = LS.le(POS, {}); if (A.acabou) delete p[A.id]; else p[A.id] = { i: A.i, t: Math.round(agora()) }; LS.poe(POS, p); };
  function laco() { const X = A; if (!X || X.raf) return; let g = 0; const passo = (n) => { X.raf = 0; if (A !== X || !X.toca) return; pinta(); if (n - g > 4000) { g = n; guardar(); } if (X.mudo && agora() >= X.dur[X.i]) return fimBloco(); X.raf = w.requestAnimationFrame(passo); }; X.raf = w.requestAnimationFrame(passo); }
  function pinta() {
    const X = A; if (!X?.telas || X.i < 0) return; const cv = q('canvas'), W = cv.parentElement.clientWidth, H = cv.parentElement.clientHeight; if (!W || !H) return; const dpr = Math.min(2.5, w.devicePixelRatio || 1); if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const t = X.fim ? X.dur[X.i] : agora(), m = X.marcos; let k = m.length - 1; while (k > 0 && t < m[k]) k--; const ini = m[k], dur = (m[k + 1] ?? X.dur[X.i]) - ini, g = cv.getContext('2d'); g.__dpr = dpr; try { quadro(g, W, H, X.telas[X.i][k], Math.max(0, t - ini), dur, X.aula.velas, PAL(), X.aula.mac); } catch (e) { if (!X.erro) { X.erro = e; w.console?.error?.(e); } }
    const fala = X.aula.blocos[X.i].f[k].d, ls = legendas(fala), tot = ls.reduce((s, x) => s + x.length, 0); let p = lim((t - ini) / dur, 0, 0.999) * tot, j = 0; while (j < ls.length - 1 && p >= ls[j].length) p -= ls[j++].length; const lg = q('.va-leg'); if (lg.textContent !== ls[j]) lg.textContent = ls[j]; if (X.k !== X.i + '.' + k) { X.k = X.i + '.' + k; cv.setAttribute('aria-label', fala); }
    const pos = antes(X.i) + t, tt = total(), tx = rel(pos) + ' / ' + rel(tt), et = q('[data-va-tempo]'); if (et.textContent !== tx) { et.textContent = tx; const r = q('[data-va-pos]'); if (d.activeElement !== r || X.toca) r.value = Math.round((pos / tt) * 1e4); r.setAttribute('aria-valuetext', rel(pos) + ' de ' + rel(tt)); }
  }
  function fimBloco() { const X = A, b = X.aula.blocos[X.i]; X.t = X.dur[X.i]; X.toca = false; X.fim = true; botao(); if (b.q) return pergunta(b.q); seguir(); }
  function seguir() { const X = A; if (X.i + 1 < X.aula.blocos.length) return bloco(X.i + 1, 0, true); X.acabou = true; guardar(); X.quer = false; botao(); const n = Object.values(X.notas), c = n.filter(Boolean).length; msg(`<b>Aula concluída</b><br>${n.length ? `Você acertou ${c} de ${n.length} perguntas.` : ''}`, [['x', ehGeo(X.id) ? 'Ir para o texto da aula' : 'Ir para o texto do capítulo'], ['denovo', 'Assistir de novo']]); }
  function pergunta(p) { const e = q('.va-q'); q('.va-leg').textContent = ''; e.innerHTML = `<div><p>${E(p.p)}</p>${p.o.map((o, i) => `<button type="button" data-va-op="${i}">${E(o)}</button>`).join('')}<div class="va-r" role="status"></div></div>`; e.hidden = false; e.querySelector('button').focus({ preventScroll: true }); }
  function responder(b) { const p = A.aula.blocos[A.i].q, i = +b.dataset.vaOp, ok = i === p.c; A.notas[A.i] = ok; q('.va-q').querySelectorAll('[data-va-op]').forEach((x) => { const j = +x.dataset.vaOp; x.disabled = true; if (j === p.c) { x.classList.add('ok'); x.textContent = '✓ ' + x.textContent; } else if (j === i) { x.classList.add('nao'); x.textContent = '✕ ' + x.textContent; } }); q('.va-r').innerHTML = `<p><b>${ok ? 'Isso mesmo.' : 'Não foi dessa vez.'}</b> ${E(p.e)}</p><button type="button" class="va-seg" data-va="seguir">Continuar</button>`; q('.va-seg').focus({ preventScroll: true }); }
  function irPara(s) { const X = A; if (!X?.aula) return; X.acabou = false; let i = 0; s = lim(s, 0, total() - 0.5); while (i < X.dur.length - 1 && s >= X.dur[i]) s -= X.dur[i++]; if (i === X.i && (X.pronto || X.mudo)) { q('.va-q').hidden = true; msg(''); const volta = X.fim; X.fim = false; X.t = s; X.rel = w.performance.now(); if (!X.mudo) X.a.currentTime = s; if (volta && X.quer !== false) tocar_(); pinta(); } else bloco(i, s, X.toca || X.quer); }
  function lista() { const e = q('.va-lista'), b = q('[data-va="lista"]'); e.hidden = !e.hidden; b.setAttribute('aria-expanded', String(!e.hidden)); if (!e.hidden) { e.innerHTML = A.aula.blocos.map((x, i) => `<button type="button" data-va-ir="${i}" ${i === A.i ? 'aria-current="step"' : ''}><span>${rel(antes(i))}</span>${E(x.t)}</button>`).join('') + `<p>Fontes: ${E(A.aula.fontes.join('; '))}. ${ehGeo(A.id) ? 'Texto escrito por IA' : 'Texto próprio'}. Voz gerada por IA.</p>`; e.querySelector('button').focus({ preventScroll: true }); } }
  const VEL = [1, 1.25, 1.5, 1.75, 0.85];
  function clique(ev) { const b = ev.target.closest('button'); if (!b || !A) return; const k = b.dataset.va; if (b.dataset.vaOp !== undefined) return responder(b); if (b.dataset.vaIr) { lista(); A.quer = true; return bloco(+b.dataset.vaIr, 0, true); }
    if (k === 'x') fechar(); else if (!A.aula) { if (k === 'tenta0') abrir(A.id); } else if (k === 'toca') { if (A.toca || (A.quer && !A.pronto && !A.mudo)) pausar(); else if (A.fim) irPara(antes(A.i)); else tocar_(); } else if (k === 'menos' || k === 'mais') irPara(antes(A.i) + agora() + (k === 'mais' ? 10 : -10)); else if (k === 'vel') { const n = agora(); A.vel = VEL[(VEL.indexOf(A.vel) + 1) % VEL.length]; A.t = n; A.rel = w.performance.now(); A.a.playbackRate = A.vel; b.textContent = String(A.vel).replace('.', ',') + '×'; } else if (k === 'lista') lista(); else if (k === 'tenta') bloco(A.i, A.t, true); else if (k === 'mudo') { A.mudo = true; bloco(A.i, A.t, true); } else if (k === 'seguir') seguir(); else if (k === 'denovo') { A.acabou = false; A.notas = {}; bloco(0, 0, true); } }
  function tecla(e) { if (!A) return; const n = /^(INPUT|BUTTON)$/.test(e.target?.tagName || ''); if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (!q('.va-lista').hidden) { lista(); q('[data-va="lista"]').focus(); } else fechar(); } else if (!n && e.key === ' ') { e.preventDefault(); q('.va-toca').click(); } else if (!n && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); q(e.key === 'ArrowRight' ? '[data-va="mais"]' : '[data-va="menos"]').click(); } else if (e.key === 'Tab') { const L = [...A.s.querySelectorAll('button:not(:disabled),input')].filter((x) => x.offsetParent), a = L[0], z = L.at(-1); if (e.shiftKey && d.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && d.activeElement === z) { e.preventDefault(); a.focus(); } } }
  function fechar() { const X = A; if (!X) return; guardar(); A = null; X.vez++; X.a.pause(); X.a.removeAttribute('src'); if (X.url) URL.revokeObjectURL(X.url); w.cancelAnimationFrame(X.raf); X.ro?.disconnect(); X.trava?.release?.().catch?.(() => {}); w.removeEventListener('keydown', tecla, true); X.s.remove(); d.body.classList.remove('va1718-on'); try { X.foco?.isConnected && X.foco.focus({ preventScroll: true }); } catch {} }
  /** Convite no alto do capítulo. */
  function convite(id, n) { if (!liberada(id)) return ''; const p = LS.le(POS, {})[id]; if (ehGeo(id)) { const min = Math.max(1, Math.round(Object.values(vozes_(pronto[id])).reduce((s, v) => s + (v[0] || 0), 0) / 60)); return `<button type="button" class="va-convite" data-videoaula="${id}"><span data-noclaro>${ico('toca', 24)}</span><span><b>${p ? 'Continuar o vídeo da aula' : 'Assistir à aula em vídeo'}</b><small>${p ? 'Continuar de onde parou. ' : ''}Cerca de ${min} ${min === 1 ? 'minuto' : 'minutos'}, com voz e legenda</small></span></button>`; } return `<button type="button" class="va-convite" data-videoaula="${id}"><span data-noclaro>${ico('toca', 24)}</span><span><b>${n ? `Videoaula ${n}: ${E(nome(id))}` : p ? 'Continuar a videoaula' : 'Assistir à videoaula'}</b><small>${n && p ? 'Continuar de onde parou. ' : ''}Cerca de ${id.startsWith('tela-') ? '10 minutos, com voz, gráficos reais e ' + (id === 'tela-tempo' ? 4 : 3) : '30 minutos, com voz, gráficos e 4'} perguntas</small></span></button>`; }
  /** v1742: aulas das telas do app, no alto de Aulas. Vazio enquanto nenhuma tem a voz completa. */
  const telasHtml = () => { void indice(); const h = Object.keys(AULAS).filter((id) => id.startsWith('tela-') && liberada(id)).map((id, i) => convite(id, i + 1)).join(''); return h ? `<section class="cu" aria-label="Entenda as telas"><div class="fa-cv-head"><h3>Entenda as telas</h3><small>o que cada dado significa e como usar</small></div>${h}</section>` : ''; };
  /** Capítulo com mais de uma videoaula: na ordem em que se assiste. */
  const DO_CAPITULO = { 'tecnica-dow': ['tecnica-base', 'tecnica-dow'], 'opcoes-b3': ['opcoes-b3', 'opcoes-eua'] };
  const convites = (cap) => { const v = DO_CAPITULO[cap]; return v ? v.map((id, i) => convite(id, i + 1)).join('') : convite(cap); };
  if (d) { d.addEventListener('click', (e) => { const b = e.target.closest?.('[data-videoaula]'); if (b) { e.preventDefault(); e.stopPropagation(); abrir(b.dataset.videoaula, b.dataset.videoaulaParte); } }); d.addEventListener('visibilitychange', () => { if (d.hidden) guardar(); else pinta(); }); }
  return Object.freeze({ VERSAO: 1718, AULAS, geo, nome, abrir, fechar, convite, convites, telasHtml, telas, alinhar, pausas, legendas, quadro, texto, marca, indice, liberada, ANTIGAS, get estado() { return A; } });
});
;
/* === src/studies/aulas-geo-v1806.js === */
/* v1806 — Aulas automáticas de geopolítica, dentro de Financial Academy › Aulas.
 * O servidor (cloudflare/diario-noticias/aulas-geo-v1806.mjs) escreve a aula quando um fato geopolítico aparece em
 * vários jornais. Aqui: a seção "Geopolítica e mercados" no alto de Aulas e a aula aberta (vista "geo", grupo Aulas),
 * com o mesmo desenho dos capítulos dos cursos (DiarioCursos.avulso).
 * Pedidos: a lista no máximo a cada 10 min (guardada no aparelho, é pequena); cada aula uma vez, guardada no cache de
 * arquivos (não no localStorage). Sem timer próprio. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioAulasGeo = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1808, ROTA = 'https://diario-trader.lucianosilva43567.workers.dev/v1/aulas-geo';
  const K_LISTA = 'diario-aulas-geo-lista-v1806', K_ABERTA = 'diario-aula-geo-aberta-v1806', K_LIDAS = 'diario-aulas-geo-lidas-v1806', CACHE = 'diario-aulas-geo-v1806', TTL = 10 * 60e3, NA_TELA = 6;
  const E = { lista: null, em: 0, erro: '', busca: null, aulas: new Map(), voo: new Map(), todas: false };
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ls = { get(k, d) { try { const v = w.localStorage?.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { w.localStorage?.setItem(k, JSON.stringify(v)); } catch {} } };
  const dia = (ms) => { try { return new Date(ms).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' }) + ' às ' + new Date(ms).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };
  const lidas = () => ls.get(K_LIDAS, {}) || {};
  const vista = () => { try { return typeof tab !== 'undefined' && tab === 'estudos' && typeof ESV !== 'undefined' ? ESV : ''; } catch { return ''; } }; // eslint-disable-line no-undef

  /* ---------- lista ---------- */
  function carregarLista(forcar) {
    if (E.busca || typeof w.fetch !== 'function') return E.busca;
    if (!forcar && E.lista && Date.now() - E.em < TTL) return null;
    E.busca = (async () => {
      try {
        const r = await w.fetch(ROTA, { credentials: 'omit' }); if (!r.ok) throw new Error('HTTP ' + r.status);
        const j = await r.json(); if (!Array.isArray(j?.aulas)) throw new Error('formato');
        E.lista = j.aulas.slice(0, 30); E.em = Date.now(); E.erro = ''; ls.set(K_LISTA, { em: E.em, aulas: E.lista });
      } catch (e) { E.erro = String(e?.message || e); E.em = Date.now(); }
      finally { E.busca = null; repintar(); }
    })();
    return E.busca;
  }
  /* v1808: a aula também em vídeo, com o player e a voz das videoaulas. O vídeo aparece quando a voz de todas as partes está pronta. */
  const V = () => w.DiarioVideoaula || null;
  const temVideo = (a) => { const v = V(); return !!(v?.geo && v.geo(a.id, a.titulo) && v.liberada(a.id)); };
  function videoHtml(a) {
    const v = V(); if (!v?.geo) return '';
    if (temVideo(a)) return '<div class="ag-video" data-ag-video="' + esc(a.id) + '">' + v.convite(a.id) + '</div>';
    return '<p class="cg-av ag-video" data-ag-video="' + esc(a.id) + '" data-ag-video-espera="1">O vídeo desta aula, com voz e legenda, fica pronto algumas horas depois do texto. Ele aparece aqui sozinho.</p>';
  }
  /** Quando o índice das vozes chega, troca o aviso pelo botão do vídeo e marca os cartões. */
  function conferirVideos() {
    const v = V(); if (!v?.indice) return; v.indice().then(() => {
      const doc = w.document; if (!doc?.querySelectorAll) return;
      doc.querySelectorAll('[data-ag-video-espera]').forEach((e) => { const id = e.getAttribute('data-ag-video'), a = E.aulas.get(id); if (a && temVideo(a)) e.outerHTML = videoHtml(a); });
      repintar();
    }).catch(() => {});
  }
  function cartao(a, lida) {
    return '<button type="button" class="ag-card' + (lida ? ' lida' : '') + '" data-aula-geo="' + esc(a.id) + '" aria-label="' + esc(a.titulo + ', ' + dia(a.em) + (lida ? ', lida' : '')) + '">'
      + '<small>' + esc(dia(a.em)) + (a.jornais ? ' · ' + esc(a.jornais) + ' jornais' : '') + (a.minutos ? ' · ' + esc(a.minutos) : '') + '</small>'
      + '<b>' + esc(a.titulo) + '</b>' + (a.subtitulo ? '<span>' + esc(a.subtitulo) + '</span>' : '') + (temVideo(a) ? '<em class="ag-tem-video">Tem vídeo</em>' : '') + (lida ? '<em>Lida</em>' : '') + '</button>';
  }
  /** HTML da seção, sem pedir nada. */
  function secaoHtml() {
    const l = E.lista || [], li = lidas(), ver = E.todas ? l : l.slice(0, NA_TELA);
    const corpo = l.length ? '<div class="ag-grid">' + ver.map((a) => cartao(a, !!li[a.id])).join('') + '</div>' + (l.length > NA_TELA ? '<button type="button" class="ag-mais" data-ag-mais="1" aria-expanded="' + E.todas + '">' + (E.todas ? 'Mostrar menos' : 'Ver as ' + l.length + ' aulas') + '</button>' : '')
      : E.lista ? '<p class="ag-vazio">Nenhuma aula ainda. A primeira sai quando um fato geopolítico aparecer em quatro jornais ou mais.</p>'
      : E.erro ? '<p class="ag-vazio">Não consegui buscar as aulas agora. <button type="button" class="ag-mais" data-ag-tentar="1">Tentar de novo</button></p>'
      : '<p class="ag-vazio" aria-busy="true">Buscando as aulas…</p>';
    return '<section class="ag-wrap" aria-label="Geopolítica e mercados">' + CSS + '<div class="fa-cv-head"><h3>Geopolítica e mercados</h3><small>Aulas automáticas' + (l.length ? ' · ' + l.length : '') + '</small></div>'
      + '<p class="ag-sub">Quando um fato geopolítico sai em vários jornais, o app monta uma aula: o que aconteceu, a história que leva até ele, o argumento de cada lado e por onde ele chega aos mercados.</p>' + corpo + '</section>';
  }
  /** Seção para o alto de Aulas. Pede a lista quando ela está velha. */
  function secao() {
    if (!E.lista) { const g = ls.get(K_LISTA, null); if (g && Array.isArray(g.aulas)) { E.lista = g.aulas; E.em = g.em || 0; } }
    carregarLista(false); w.setTimeout?.(conferirVideos, 0);
    return secaoHtml();
  }
  function repintar() {
    const el = w.document?.querySelector?.('.ag-wrap'); if (!el) return;
    const h = secaoHtml(); if (el.outerHTML !== h) el.outerHTML = h;
  }

  /* ---------- aula ---------- */
  const aberta = () => { const id = ls.get(K_ABERTA, ''); return typeof id === 'string' && /^geo-\d{8}-[a-z0-9-]+$/.test(id) ? id : ''; };
  async function buscarAula(id) {
    if (E.aulas.has(id)) return E.aulas.get(id); if (E.voo.has(id)) return E.voo.get(id);
    const u = ROTA + '?id=' + encodeURIComponent(id);
    const p = (async () => {
      const cx = w.caches ? await w.caches.open(CACHE).catch(() => null) : null;
      let r = cx ? await cx.match(u).catch(() => null) : null;
      if (!r) { r = await w.fetch(u, { credentials: 'omit' }); if (r.ok && cx) await cx.put(u, r.clone()).catch(() => {}); }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json(); if (!j?.aula?.cap) throw new Error('formato');
      E.aulas.set(id, j.aula); return j.aula;
    })().finally(() => E.voo.delete(id));
    E.voo.set(id, p); return p;
  }
  function telaAula(a) {
    const li = !!lidas()[a.id], ev = a.evento || {}, fontes = (ev.fontes || []).filter((f) => /^https:\/\/[^\s"'<>]+$/.test(f.url || ''));
    const cap = w.DiarioCursos?.avulso ? w.DiarioCursos.avulso(a.cap) : '<p>Não consegui abrir o leitor de aulas. Feche e abra o app.</p>';
    return '<div class="ca-root de-editorial cu-raiz" role="region" aria-label="Aula de geopolítica"><div class="ca-corpo">' + CSS + '<div class="cu cu-cap ag-aula" data-aula-geo-aberta="' + esc(a.id) + '">'
      + '<button type="button" class="cu-volta" data-dt397-view="aul"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>Todas as aulas</button>'
      + '<header class="cu-topo"><p class="cu-onde">Geopolítica e mercados · Aula automática</p><p class="cu-num">' + esc(dia(a.em)) + '</p><h2>' + esc(a.titulo) + '</h2>' + (a.subtitulo ? '<p>' + esc(a.subtitulo) + '</p>' : '') + '</header>'
      + '<p class="cg-av ag-ia">Aula escrita por IA a partir de ' + (ev.n ? esc(ev.n) + ' jornais' : esc(fontes.length) + ' fontes de notícias e de análise') + (a.busca ? ', com busca na internet' : ', sem busca na internet') + '. Fatos, interpretações e dúvidas estão separados; confira as fontes antes de usar um dado.</p>'
      + videoHtml(a) + cap
      + (fontes.length ? '<section class="ag-fontes"><h3>Notícias que deram origem à aula</h3><ul>' + fontes.map((f) => '<li><a href="' + esc(f.url) + '" target="_blank" rel="noopener noreferrer">' + esc(f.nome) + '</a> <small>' + esc(f.em ? dia(Date.parse(f.em)) : '') + '</small></li>').join('') + '</ul></section>' : '')
      + '<div class="cu-fim"><button type="button" class="cu-ir' + (li ? ' feito' : '') + '" data-ag-lida="' + esc(a.id) + '" aria-pressed="' + li + '">' + (li ? 'Aula lida. Desmarcar' : 'Marcar como lida') + '</button></div></div></div></div>';
  }
  const espera = (id, msg, botao) => '<div class="ca-root de-editorial cu-raiz" role="region" aria-label="Aula de geopolítica"><div class="ca-corpo"><div class="cu cu-cap" data-ag-espera="' + esc(id) + '"' + (botao ? '' : ' aria-busy="true"') + '><button type="button" class="cu-volta" data-dt397-view="aul">Todas as aulas</button><section><p>' + msg + '</p>' + (botao ? '<button type="button" class="cu-ir" data-ag-abrir-de-novo="' + esc(id) + '">Tentar de novo</button>' : '') + '</section></div></div></div>';
  /** Aula aberta (vista "geo"). Ainda não chegou: aviso, e troca sozinha quando chegar. */
  function tela() {
    const id = aberta(); if (!id) return '';
    w.setTimeout?.(conferirVideos, 0); if (E.aulas.has(id)) return telaAula(E.aulas.get(id));
    buscarAula(id).then((a) => { trocar(id, telaAula(a)); conferirVideos(); }, () => trocar(id, espera(id, 'Não consegui abrir a aula. Confira a internet e tente de novo.', true)));
    return espera(id, 'Abrindo a aula…', false);
  }
  function trocar(id, h) { w.document?.querySelectorAll?.('[data-ag-espera="' + id + '"]').forEach((e) => { const r = e.closest('.cu-raiz') || e; r.outerHTML = h; }); }
  function abrir(id) {
    ls.set(K_ABERTA, id);
    try { if (typeof ESV !== 'undefined') ESV = 'geo'; if (typeof tab !== 'undefined') tab = 'estudos'; if (typeof render === 'function') render(); w.scrollTo?.(0, 0); } catch {} // eslint-disable-line no-undef
  }
  function marcarLida(id) {
    const l = lidas(); if (l[id]) delete l[id]; else l[id] = Date.now(); ls.set(K_LIDAS, l);
    const b = w.document?.querySelector?.('[data-ag-lida="' + id + '"]'); if (b) { const on = !!l[id]; b.classList.toggle('feito', on); b.setAttribute('aria-pressed', String(on)); b.textContent = on ? 'Aula lida. Desmarcar' : 'Marcar como lida'; }
  }

  const CSS = '<style id="ag1806-css">.ag-video{margin:2px 0 16px}.ag-video .va-convite{width:100%}.ag-wrap{display:grid;gap:12px;margin:4px 0 20px;min-width:0}.ag-wrap .ag-sub{margin:0;font-size:14px;line-height:1.45;color:var(--gf-tx2,#b8b8b4)}'
    + '.ag-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:10px}@media(min-width:760px){.ag-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}}'
    + '.ag-card{display:grid;gap:6px;align-content:start;text-align:left;min-height:44px;padding:14px 16px;border-radius:16px;border:1px solid var(--gf-bd,rgba(148,163,184,.25));background:var(--gf-l1,rgba(255,255,255,.04));color:var(--gf-tx,#f3f2ee);font:inherit;cursor:pointer;min-width:0}'
    + '.ag-card:focus-visible{outline:2px solid var(--gf-ac,#f3f2ee);outline-offset:2px}.ag-card small{font-size:12px;color:var(--gf-tx2,#b8b8b4);font-variant-numeric:tabular-nums}.ag-card b{font-size:15px;line-height:1.3}'
    + '.ag-card span{font-size:13px;line-height:1.4;color:var(--gf-tx2,#b8b8b4);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.ag-card em{justify-self:start;font-style:normal;font-size:12px;font-weight:600;padding:2px 8px;border-radius:999px;border:1px solid var(--gf-bd,rgba(148,163,184,.25));color:var(--gf-tx2,#b8b8b4)}'
    + '.ag-mais{justify-self:start;min-height:40px;padding:0 14px;border-radius:10px;border:1px solid var(--gf-bd,rgba(148,163,184,.25));background:none;color:var(--gf-tx,#f3f2ee);font:inherit;cursor:pointer}.ag-vazio{margin:0;font-size:14px;color:var(--gf-tx2,#b8b8b4)}'
    /* As regras gerais de botão e de faixa rolável do celular (#app#app) deixavam o cartão numa linha só, cortado. */
    + 'html:root body #app#app .ag-wrap{width:100%;max-width:100%;overflow:visible}html:root body #app#app .ag-wrap .ag-grid{display:grid!important;grid-template-columns:minmax(0,1fr)!important;overflow:visible!important;flex-wrap:wrap;width:100%}'
    + '@media(min-width:760px){html:root body #app#app .ag-wrap .ag-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important}}'
    + 'html:root body #app#app .ag-wrap .ag-grid{gap:10px!important}html:root body #app#app .ag-wrap .ag-card{box-sizing:border-box!important;width:100%!important;max-width:100%!important;min-width:0!important;margin:0!important;white-space:normal!important;height:auto!important;min-height:44px!important;flex:none!important;border-radius:16px!important;padding:14px 16px!important;border:1px solid var(--gf-bd,rgba(148,163,184,.25))!important;background:var(--gf-l1,rgba(255,255,255,.04))!important;color:var(--gf-tx,#f3f2ee)!important;text-align:left!important;justify-content:stretch!important;align-items:stretch!important}html:root body #app#app .ag-wrap .ag-card :is(b,span,small){white-space:normal!important;overflow-wrap:anywhere;text-overflow:clip}'
    + 'html:root body #app#app .ag-wrap .fa-cv-head{flex-wrap:wrap;min-width:0;padding-right:2px}html:root body #app#app .ag-wrap{box-sizing:border-box}'
    + '.ag-aula .ag-ia{margin:0}.ag-fontes h3{font-size:18px;margin:0 0 8px}.ag-fontes ul{margin:0;padding-left:20px;display:grid;gap:6px}.ag-fontes a{color:var(--gf-tx,#f3f2ee);text-decoration:underline;text-underline-offset:3px}.ag-fontes small{color:var(--gf-tx2,#b8b8b4)}</style>';

  /* ---------- ligação com o app ---------- */
  if (w.document && w.document.addEventListener && !w.__ag1806) {
    w.__ag1806 = true;
    w.document.addEventListener('click', (e) => {
      const t = e.target?.closest?.('[data-aula-geo],[data-ag-lida],[data-ag-mais],[data-ag-tentar],[data-ag-abrir-de-novo]'); if (!t) return;
      if (t.dataset.aulaGeo) { e.preventDefault(); abrir(t.dataset.aulaGeo); }
      else if (t.dataset.agLida) marcarLida(t.dataset.agLida);
      else if (t.dataset.agMais) { E.todas = !E.todas; repintar(); }
      else if (t.dataset.agTentar) { E.erro = ''; E.lista = null; repintar(); carregarLista(true); }
      else if (t.dataset.agAbrirDeNovo) { const id = t.dataset.agAbrirDeNovo, r = t.closest('.cu-raiz'); if (r) r.outerHTML = espera(id, 'Abrindo a aula…', false); buscarAula(id).then((a) => trocar(id, telaAula(a)), () => trocar(id, espera(id, 'Não consegui abrir a aula. Confira a internet e tente de novo.', true))); }
    });
    /* Vista "geo": a aula ocupa a tela, como o capítulo de um curso. Sem aula escolhida, volta para Aulas. */
    if (typeof vEstudos === 'function') { // eslint-disable-line no-undef
      const original = vEstudos; // eslint-disable-line no-undef
      vEstudos = function () { // eslint-disable-line no-global-assign, no-undef
        if (vista() === 'geo') { const h = tela(); if (h) return '<h1>Estudos</h1>' + h; ESV = 'aul'; } // eslint-disable-line no-undef
        return original.apply(this, arguments);
      };
      if (vista() === 'geo' && typeof render === 'function') try { render(); } catch {} // eslint-disable-line no-undef
    }
  }
  return Object.freeze({ VERSAO, ROTA, secao, secaoHtml, tela, telaAula, abrir, aberta, buscarAula, carregarLista,
    usar(lista, aulas) { E.lista = lista || []; E.em = Date.now(); E.erro = ''; for (const a of aulas || []) E.aulas.set(a.id, a); repintar(); }, get estado() { return E; } });
});
;
/* === src/shared/pauta-v1815.js === */
/* v1815 — DiarioPauta: a pauta única do dia (/v1/pauta) no aparelho.
 * Os mesmos fatos conferidos que escrevem o Bom Dia do Telegram aparecem no Jornal, na Rádio, no Pulso, nas Notícias e
 * no contexto da Áurea. Lê pela DiarioNuvem (o fetch do app), um pedido por abertura de tela, sem timer.
 * Sem pauta (nuvem fora, modo demo), nada muda: cada tela continua como antes. Não guarda nada além da memória da aba. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.document && !root.DiarioPauta) root.DiarioPauta = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const BASE = 'https://diario-trader.lucianosilva43567.workers.dev';
  const ROTA = '/v1/pauta';
  const MIN_ENTRE = 30000;      /* duas aberturas seguidas dentro de 30 s usam a mesma leitura */
  const VALE_IA = 10 * 60000;   /* a Áurea usa a pauta de até 10 min sem pedir outra */
  let dado = null, em = 0, voo = null, aberta = '';

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fin = (v) => v != null && v !== '' && Number.isFinite(Number(v));
  const nBr = (v, c = 2) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
  const sinal = (v, c = 2) => (v > 0 ? '+' : v < 0 ? '−' : '') + nBr(Math.abs(v), c);
  const hora = (x) => { const t = Date.parse(x || ''); return Number.isFinite(t) ? new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }) : ''; };

  /** A resposta é uma pauta de verdade (versão, dia e lista de fatos)? */
  function valida(p) { return !!(p && typeof p === 'object' && Number(p.versao) >= 1815 && /^\d{4}-\d{2}-\d{2}$/.test(String(p.dia || '')) && Array.isArray(p.fatos)); }

  function avisa() { try { w.dispatchEvent?.(new CustomEvent('diario:pauta', { detail: { gerado: dado?.gerado || null } })); } catch {} }
  function carregar(signal) {
    if (voo) return voo;
    if (w.DIARIO_DEMO || typeof w.fetch !== 'function') return Promise.resolve(dado);
    const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const t = ac ? setTimeout(() => ac.abort(), 12000) : 0;
    const fim = () => ac?.abort();
    signal?.addEventListener?.('abort', fim, { once: true });
    em = Date.now();
    voo = w.fetch(BASE + ROTA, { credentials: 'omit', headers: { Accept: 'application/json' }, signal: ac?.signal })
      .then((r) => (r.ok ? r.json() : null)).catch(() => null)
      .then((p) => {
        const novo = valida(p) && (!dado || dado.gerado !== p.gerado);
        if (valida(p)) dado = p;
        return { novo, falhou: !dado };
      })
      .finally(() => { clearTimeout(t); signal?.removeEventListener?.('abort', fim); voo = null; })
      .then((r) => { if (r.novo || r.falhou) avisa(); return dado; }); /* falhou: as telas tiram o lugar guardado */
    return voo;
  }
  /** Uma tela abriu (chave = qual tela). Um pedido por abertura; desenhar de novo a mesma tela não pede outro. */
  function abrir(chave) {
    const k = String(chave || '');
    if (k === aberta) return dado;
    aberta = k;
    if (!voo && !(dado && Date.now() - em < MIN_ENTRE)) void carregar();
    return dado;
  }
  /** A tela saiu: a próxima abertura dela pede de novo. */
  function fechar(chave) { if (aberta === String(chave || '')) aberta = ''; }
  /** Para a Áurea: a pauta recente (até 10 min) ou uma leitura nova. */
  function garantir(signal) {
    if (dado && Date.now() - em < VALE_IA) return Promise.resolve(dado);
    return carregar(signal).catch(() => dado);
  }
  const atual = () => dado;
  const fato = (id) => (dado?.fatos || []).find((f) => f && f.id === id) || null;
  const COTAS = ['es', 'nq', 'spx', 'ixic', 'ewz', 'win', 'usdbrl', 'wdo', 'dxy', 'us10y', 'brent', 'minerio', 'ouro'];

  /** Texto da variação na unidade certa: taxa em pontos-base, o resto em %. */
  function variacaoTxt(f) {
    if (!f || !fin(f.variacao)) return '';
    return f.unidade === 'pb' ? sinal(Number(f.variacao), 0) + ' pb' : sinal(Number(f.variacao)) + '%';
  }
  function valorTxt(f) { return fin(f?.valor) ? (f.pre || '') + nBr(f.valor, f.casas ?? 2) + (f.suf || '') : 'Conferir'; }
  function estadoTxt(f) {
    if (!f) return '';
    if (f.area === 'agenda') return f.valor != null ? 'divulgado' : 'previsto';
    if (f.estado === 'pre') return 'pré-mercado';
    if (f.estado === 'fechado') return 'fech.' + (f.ref ? ' ' + f.ref : '');
    return 'agora' + (f.ref ? ' (desde ' + f.ref + ')' : '');
  }
  const fonteCurta = (f) => String(f?.fonte || '').split(/\s*[(:]/)[0].trim();

  /** Cotações para a edição de reserva do Jornal (mesmo formato das edições do servidor). Taxa fica de fora: o Jornal mostra %. */
  function cotacoesJornal(max = 8) {
    if (!dado) return [];
    const por = new Map(dado.fatos.map((f) => [f.id, f]));
    return COTAS.filter((k) => por.has(k) && por.get(k).unidade !== 'pb').map((k) => por.get(k)).filter((f) => fin(f.valor)).slice(0, max)
      .map((f) => ({ k: f.id, n: f.nome, px: Number(f.valor), d1: fin(f.variacao) ? Number(f.variacao) : null, estado: f.estado, fonte: f.fonte, hora: f.hora || null, ref: f.ref || '' }));
  }
  /** Linhas de contexto para a Áurea: os números da pauta, com estado, fonte e hora. */
  function contextoIA() {
    if (!dado) return '';
    const fatos = dado.fatos.filter((f) => f && f.area !== 'agenda' && f.area !== 'adr' && fin(f.valor)).slice(0, 16);
    const adrs = dado.fatos.filter((f) => f && f.area === 'adr' && f.estado === 'pre' && fin(f.variacao)).slice(0, 6);
    if (!fatos.length) return '';
    const L = [`[PAUTA ÚNICA DO APP v${dado.versao} (${dado.dia}, montada às ${hora(dado.gerado)} de Brasília pelo código, sem IA). Use estes números como os oficiais do app; "fech." é fechamento anterior, não preço de agora; Treasury varia em pontos-base.]`];
    L.push('Fatos: ' + fatos.map((f) => `${f.nome} ${valorTxt(f)}${variacaoTxt(f) ? ' (' + variacaoTxt(f) + ')' : ''} [${estadoTxt(f)}; ${fonteCurta(f)}]`).join(' ; '));
    if (adrs.length) L.push('ADRs no pré-mercado: ' + adrs.map((f) => `${f.nome} ${variacaoTxt(f)}`).join(' ; '));
    const man = (dado.manchetes || []).slice(0, 4);
    if (man.length) L.push('Manchetes (jornais que publicaram): ' + man.map((m) => `${m.titulo} (${m.jornais || 1})`).join(' | '));
    if ((dado.avisos || []).length) L.push('Avisos: ' + dado.avisos.slice(0, 3).join(' '));
    return L.join('\n').slice(0, 1800);
  }

  let css = false;
  function estilo() {
    if (css || !w.document?.head) return;
    css = true;
    const st = w.document.createElement('style');
    st.id = 'pauta-v1815-css';
    st.textContent = '.pt1815{min-height:120px;box-sizing:border-box;margin:8px 0;padding:10px 12px;border:1px solid var(--gf-bd,rgba(128,128,128,.28));border-radius:12px;background:var(--gf-l2,transparent);min-width:0}' +
      '.pt1815-hd{display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap;margin-bottom:6px}.pt1815-hd b{font-size:13px}' +
      '.pt1815-sub{font-size:11.5px;color:var(--gf-tx2,inherit)}' +
      '.pt1815-ls{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,170px),1fr));gap:2px 14px;margin:0;padding:0;list-style:none}' +
      '.pt1815-it{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:0 8px;min-width:0;padding:4px 0;border-top:1px solid var(--gf-bd2,rgba(128,128,128,.18));font-size:12.5px}' +
      '.pt1815-n{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.pt1815-v,.pt1815-d{font-family:var(--gf-mono,ui-monospace,monospace);font-variant-numeric:tabular-nums;text-align:right;white-space:nowrap}' +
      '.pt1815-d{font-size:11.5px}.pt1815-d.g{color:var(--gf-ganho,#22c55e)}.pt1815-d.r{color:var(--gf-perda,#f87171)}' +
      '.pt1815-e{font-size:11px;color:var(--gf-tx2,inherit);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.pt1815-av,.pt1815-man{margin:6px 0 0;font-size:11.5px;color:var(--gf-tx2,inherit)}.pt1815-man b{color:var(--gf-tx,inherit)}';
    w.document.head.appendChild(st);
  }

  /** Bloco compacto "Fatos do dia". opts: areas, ids, max, manchete, avisos, titulo. Sem pauta: ''. */
  function bloco(opts = {}) {
    /* Enquanto a primeira leitura chega, guarda o lugar do bloco (menos salto de tela); sem pauta, nada. */
    if (!dado && voo) { estilo(); return `<section class="pt1815 pt1815-espera" aria-label="Fatos do dia" aria-busy="true"><div class="pt1815-hd"><b>${esc(opts.titulo || 'Fatos do dia')}</b><span class="pt1815-sub">lendo a pauta única…</span></div></section>`; }
    if (!dado || !dado.fatos.length) return '';
    estilo();
    const areas = opts.areas || ['exterior', 'brasil', 'juros'];
    const ids = opts.ids || null;
    const por = new Map(dado.fatos.map((f) => [f.id, f]));
    let fatos = ids ? ids.map((k) => por.get(k)).filter(Boolean) : dado.fatos.filter((f) => areas.includes(f.area) && f.id !== 'copom');
    fatos = fatos.filter((f) => fin(f.valor)).slice(0, opts.max || 10);
    if (!fatos.length) return '';
    const itens = fatos.map((f) => {
      const v = variacaoTxt(f), up = Number(f.variacao) > 0, dn = Number(f.variacao) < 0;
      const h = f.estado === 'fechado' && f.ref ? '' : hora(f.hora);
      return `<li class="pt1815-it" data-pauta="${esc(f.id)}"><span class="pt1815-n">${esc(f.nome)}</span><span class="pt1815-v">${esc(valorTxt(f))}</span>` +
        `<span class="pt1815-e">${esc(estadoTxt(f))} · ${esc(fonteCurta(f))}${h ? ' ' + esc(h) : ''}</span>` +
        `<span class="pt1815-d${up ? ' g' : dn ? ' r' : ''}">${v ? (up ? '▲ ' : dn ? '▼ ' : '') + esc(v) : ''}</span></li>`;
    }).join('');
    const man = opts.manchete !== false ? (dado.manchetes || [])[0] : null;
    const av = opts.avisos !== false ? (dado.avisos || [])[0] : '';
    return `<section class="pt1815" aria-label="Fatos do dia"><div class="pt1815-hd"><b>${esc(opts.titulo || 'Fatos do dia')}</b>` +
      `<span class="pt1815-sub">pauta única · ${esc(hora(dado.gerado))}${dado.desatualizado ? ' · salva, sem nuvem agora' : ''}</span></div>` +
      `<ul class="pt1815-ls">${itens}</ul>` +
      (man ? `<p class="pt1815-man"><b>${esc(man.titulo)}</b>${Number(man.jornais) >= 2 ? ' · ' + esc(man.jornais) + ' jornais' : ''}</p>` : '') +
      (av ? `<p class="pt1815-av">${esc(av)}</p>` : '') + '</section>';
  }

  /* Testes: injeta a pauta sem rede. */
  function _definir(p) { dado = valida(p) ? p : null; em = dado ? Date.now() : 0; aberta = ''; return dado; }

  return Object.freeze({ versao: 1815, ROTA, abrir, fechar, garantir, atual, fato, valida, bloco, cotacoesJornal, contextoIA, variacaoTxt, estadoTxt, _definir });
});
;
/* === src/shared/indicadores-grafico-v1715.js === */
/* v1715 — Indicadores do gráfico próprio (fórmulas usuais do Profit e do TradingView). Só conta: entra vela, sai série.
 * Vela: {t,o,h,l,c,v}. Série: vetor do tamanho das velas, com null onde ainda não há dado suficiente (nunca zero no lugar). */
(function (w, f) { const a = f(); if (typeof module === 'object' && module.exports) module.exports = a; else w.DiarioIndicadoresGrafico = a; })(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const ok = (v) => v != null && Number.isFinite(v), vazio = (n) => new Array(n).fill(null), par = (a, b, f) => a.map((x, i) => (ok(x) && ok(b[i]) ? f(x, b[i], i) : null));
  const FONTES = { c: 'Fechamento', o: 'Abertura', h: 'Máxima', l: 'Mínima', hl2: 'Média máx/mín', hlc3: 'Preço típico', ohlc4: 'Média OHLC' };
  const fonte = (L, k = 'c') => L.map((x) => (k === 'hl2' ? (x.h + x.l) / 2 : k === 'hlc3' ? (x.h + x.l + x.c) / 3 : k === 'ohlc4' ? (x.o + x.h + x.l + x.c) / 4 : x[k]));
  /** Janela de n valores seguidos sem buraco. */
  const janela = (v, n, f) => { const o = vazio(v.length); for (let i = n - 1; i < v.length; i++) { const j = v.slice(i - n + 1, i + 1); if (j.every(ok)) o[i] = f(j, i); } return o; };
  function sma(v, n) { const o = vazio(v.length); let s = 0, k = 0; for (let i = 0; i < v.length; i++) { if (!ok(v[i])) { s = 0; k = 0; continue; } s += v[i]; k++; if (k > n) { s -= v[i - n]; k = n; } if (k === n) o[i] = s / n; } return o; }
  /** Exponencial e Welles Wilder: a primeira média é a simples do primeiro período. */
  function suave(v, n, a) { const o = vazio(v.length); let e = null, s = 0, k = 0; for (let i = 0; i < v.length; i++) { if (!ok(v[i])) continue; if (e == null) { s += v[i]; if (++k === n) o[i] = e = s / n; } else o[i] = e = e + a * (v[i] - e); } return o; }
  const ema = (v, n) => suave(v, n, 2 / (n + 1)), rma = (v, n) => suave(v, n, 1 / n);
  const wma = (v, n) => janela(v, n, (j) => j.reduce((s, x, i) => s + x * (i + 1), 0) / (n * (n + 1) / 2));
  const hma = (v, n) => wma(par(wma(v, Math.max(1, Math.floor(n / 2))), wma(v, n), (a, b) => 2 * a - b), Math.max(1, Math.round(Math.sqrt(n))));
  const MEDIAS = { sma: ['Aritmética', sma], ema: ['Exponencial', ema], wma: ['Ponderada', wma], rma: ['Welles Wilder', rma], hma: ['Hull', hma] };
  const media = (v, n, tipo = 'sma') => (MEDIAS[tipo] || MEDIAS.sma)[1](v, n);
  const max = (v, n) => janela(v, n, (j) => Math.max(...j)), min = (v, n) => janela(v, n, (j) => Math.min(...j));
  const desvio = (v, n) => janela(v, n, (j) => { const m = j.reduce((a, b) => a + b, 0) / n; return Math.sqrt(j.reduce((a, b) => a + (b - m) ** 2, 0) / n); });
  const tr = (L) => L.map((x, i) => (i ? Math.max(x.h - x.l, Math.abs(x.h - L[i - 1].c), Math.abs(x.l - L[i - 1].c)) : x.h - x.l));
  const atr = (L, n) => rma(tr(L), n), c = (L) => L.map((x) => x.c);
  function rsi(v, n) { const g = v.map((x, i) => (i ? Math.max(0, x - v[i - 1]) : null)), p = v.map((x, i) => (i ? Math.max(0, v[i - 1] - x) : null)); return par(rma(g, n), rma(p, n), (a, b) => (b === 0 ? (a === 0 ? 50 : 100) : 100 - 100 / (1 + a / b))); }
  function estocastico(L, n, k, dd) { const H = max(L.map((x) => x.h), n), B = min(L.map((x) => x.l), n), r = L.map((x, i) => (ok(H[i]) ? (H[i] === B[i] ? 50 : (x.c - B[i]) / (H[i] - B[i]) * 100) : null)), K = sma(r, k); return [K, sma(K, dd)]; }
  function macd(v, a, b, s) { const m = par(ema(v, a), ema(v, b), (x, y) => x - y), g = ema(m, s); return [m, g, par(m, g, (x, y) => x - y)]; }
  function adx(L, n) { const m = L.map((x, i) => (i ? x.h - L[i - 1].h : 0)), q = L.map((x, i) => (i ? L[i - 1].l - x.l : 0)), T = rma(tr(L).map((x, i) => (i ? x : null)), n);
    const P = par(rma(m.map((x, i) => (i ? (x > q[i] && x > 0 ? x : 0) : null)), n), T, (a, b) => (b ? a / b * 100 : 0)), N = par(rma(q.map((x, i) => (i ? (x > m[i] && x > 0 ? x : 0) : null)), n), T, (a, b) => (b ? a / b * 100 : 0));
    return [rma(par(P, N, (a, b) => (a + b ? Math.abs(a - b) / (a + b) * 100 : 0)), n), P, N]; }
  const acum = (L, f) => { let s = 0; return L.map((x, i) => (s += f(x, L[i - 1], i))); };
  const obv = (L) => acum(L, (x, a) => (a ? Math.sign(x.c - a.c) * x.v : 0));
  const clv = (x) => (x.h === x.l ? 0 : ((x.c - x.l) - (x.h - x.c)) / (x.h - x.l));
  /** VWAP zera a cada dia de pregão; `dia` diz a que dia a vela pertence. */
  function vwap(L, dia) { let d = null, a = 0, b = 0; return L.map((x) => { const k = dia ? dia(x.t) : ''; if (k !== d) { d = k; a = 0; b = 0; } a += (x.h + x.l + x.c) / 3 * x.v; b += x.v; return b > 0 ? a / b : null; }); }
  function sar(L, passo, teto) { const o = vazio(L.length); if (L.length < 2) return o; let alta = L[1].c >= L[0].c, s = alta ? L[0].l : L[0].h, e = alta ? L[1].h : L[1].l, a = passo; o[1] = s;
    for (let i = 2; i < L.length; i++) { s += a * (e - s); s = alta ? Math.min(s, L[i - 1].l, L[i - 2].l) : Math.max(s, L[i - 1].h, L[i - 2].h);
      if (alta ? L[i].l < s : L[i].h > s) { alta = !alta; s = e; e = alta ? L[i].h : L[i].l; a = passo; } else if (alta ? L[i].h > e : L[i].l < e) { e = alta ? L[i].h : L[i].l; a = Math.min(teto, a + passo); } o[i] = s; } return o; }
  /** HiLo Activator: média das máximas e das mínimas anteriores; vira quando o fechamento atravessa. */
  function hilo(L, n) { const H = sma(L.map((x) => x.h), n), B = sma(L.map((x) => x.l), n); let d = 0; const alta = vazio(L.length), baixa = vazio(L.length); for (let i = 1; i < L.length; i++) { if (!ok(H[i - 1])) continue; if (L[i].c > H[i - 1]) d = 1; else if (L[i].c < B[i - 1]) d = -1; if (d > 0) alta[i] = B[i - 1]; else if (d < 0) baixa[i] = H[i - 1]; } return [alta, baixa]; }
  function supertrend(L, n, m) { const A = atr(L, n), alta = vazio(L.length), baixa = vazio(L.length); let u, b, d = 1; for (let i = 0; i < L.length; i++) { if (!ok(A[i])) continue; const p = (L[i].h + L[i].l) / 2, U = p + m * A[i], B = p - m * A[i], ant = L[i - 1]?.c; u = u == null || U < u || ant > u ? U : u; b = b == null || B > b || ant < b ? B : b; if (d < 0 && L[i].c > u) d = 1; else if (d > 0 && L[i].c < b) d = -1; if (d > 0) alta[i] = b; else baixa[i] = u; } return [alta, baixa]; }
  function regressao(v, n) { return janela(v, n, (j) => { const mx = (n - 1) / 2, my = j.reduce((a, b) => a + b, 0) / n; let q = 0, s = 0; j.forEach((y, i) => { q += (i - mx) * (y - my); s += (i - mx) ** 2; }); return my + (s ? q / s : 0) * mx; }); }
  /** Canal do Técnico: regressão dos últimos n fechamentos, com k desvios em volta da reta. */
  function canal(v, n, k) { const m = vazio(v.length), a = vazio(v.length), b = vazio(v.length), mx = (n - 1) / 2; for (let i = n - 1; i < v.length; i++) { const j = v.slice(i - n + 1, i + 1); if (!j.every(ok)) continue; const my = j.reduce((x, y) => x + y, 0) / n; let q = 0, s = 0; j.forEach((y, x) => { q += (x - mx) * (y - my); s += (x - mx) ** 2; }); const r = s ? q / s : 0, d = Math.sqrt(j.reduce((t, y, x) => t + (y - my - r * (x - mx)) ** 2, 0) / n); m[i] = my + r * mx; a[i] = m[i] + k * d; b[i] = m[i] - k * d; } return [m, a, b]; }
  /** Momento do Técnico: distância entre as exponenciais curta e longa contra o próprio sinal. */
  function forca(v, a, b, s) { const m = par(ema(v, a), ema(v, b), (x, y) => x - y), g = ema(m, s); return [m, g, par(m, g, (x, y) => x - y)]; }
  /** Viradas de sinal de uma série: 1 compra, −1 venda. */
  const viradas = (h) => h.flatMap((x, i) => (i && ok(x) && ok(h[i - 1]) ? (h[i - 1] <= 0 && x > 0 ? [{ i, s: 1 }] : h[i - 1] >= 0 && x < 0 ? [{ i, s: -1 }] : []) : []));
  const banda = (m, d, k) => [m, par(m, d, (a, b) => a + k * b), par(m, d, (a, b) => a - k * b)];
  const roc = (v, n) => v.map((x, i) => (i >= n && v[i - n] ? (x / v[i - n] - 1) * 100 : null));
  const desloca = (v, n) => v.map((_, i) => v[i - n] ?? null);
  const nInt = (n, d, nome = 'Períodos', mx = 500) => ({ n, d, nome, min: 1, max: mx }), nDec = (n, d, nome, mn = 0.01, mx = 20) => ({ n, d, nome, min: mn, max: mx, dec: true });
  const TIPO = { n: 'tipo', d: 'sma', nome: 'Tipo', op: Object.fromEntries(Object.entries(MEDIAS).map(([k, v]) => [k, v[0]])) }, FONTE = { n: 'fonte', d: 'c', nome: 'Preço', op: FONTES };
  const AZ = '#2962FF', LA = '#FF6D00', RO = '#7E57C2', VD = '#089981', VM = '#F23645', CZ = '#787B86', AM = '#F7A21B';
  const li = (nome, cor, o = {}) => ({ nome, cor, ...o });
  /** tela: 'preco' desenha sobre as velas; 'baixo' abre um painel. S: séries; niveis: linhas fixas do painel. */
  const CATALOGO = {
    media: { nome: 'Média móvel', curto: 'MM', grupo: 'Tendência', tela: 'preco', p: [nInt('n', 20), TIPO, FONTE], S: [li('Média', AZ)], f: (L, p) => [media(fonte(L, p.fonte), p.n, p.tipo)] },
    vwap: { nome: 'VWAP do dia', curto: 'VWAP', grupo: 'Tendência', tela: 'preco', p: [], S: [li('VWAP', LA)], f: (L, p, x) => [vwap(L, x?.dia)], intradia: true, volume: true },
    bollinger: { nome: 'Bandas de Bollinger', curto: 'BB', grupo: 'Volatilidade', tela: 'preco', p: [nInt('n', 20), nDec('k', 2, 'Desvios'), TIPO], S: [li('Média', LA), li('Superior', AZ), li('Inferior', AZ)], f: (L, p) => banda(media(c(L), p.n, p.tipo), desvio(c(L), p.n), p.k) },
    keltner: { nome: 'Canal de Keltner', curto: 'KC', grupo: 'Volatilidade', tela: 'preco', p: [nInt('n', 20), nDec('k', 2, 'Multiplicador'), nInt('a', 10, 'Períodos do ATR')], S: [li('Média', AZ), li('Superior', VD), li('Inferior', VM)], f: (L, p) => banda(ema(c(L), p.n), atr(L, p.a), p.k) },
    donchian: { nome: 'Canal de Donchian', curto: 'DC', grupo: 'Volatilidade', tela: 'preco', p: [nInt('n', 20)], S: [li('Meio', LA), li('Máxima', AZ), li('Mínima', AZ)], f: (L, p) => { const H = max(L.map((x) => x.h), p.n), B = min(L.map((x) => x.l), p.n); return [par(H, B, (a, b) => (a + b) / 2), H, B]; } },
    envelope: { nome: 'Envelope', curto: 'ENV', grupo: 'Volatilidade', tela: 'preco', p: [nInt('n', 20), nDec('k', 2.5, 'Distância %', 0.01, 100), TIPO], S: [li('Média', LA), li('Superior', AZ), li('Inferior', AZ)], f: (L, p) => { const m = media(c(L), p.n, p.tipo); return banda(m, m, p.k / 100); } },
    hilo: { nome: 'HiLo Activator', curto: 'HiLo', grupo: 'Tendência', tela: 'preco', p: [nInt('n', 8)], S: [li('Alta', VD, { degrau: true }), li('Baixa', VM, { degrau: true })], f: (L, p) => hilo(L, p.n) },
    supertrend: { nome: 'SuperTrend', curto: 'ST', grupo: 'Tendência', tela: 'preco', p: [nInt('n', 10), nDec('k', 3, 'Multiplicador')], S: [li('Alta', VD), li('Baixa', VM)], f: (L, p) => supertrend(L, p.n, p.k) },
    sar: { nome: 'SAR parabólico', curto: 'SAR', grupo: 'Tendência', tela: 'preco', p: [nDec('k', 0.02, 'Passo', 0.001, 1), nDec('m', 0.2, 'Limite', 0.01, 1)], S: [li('SAR', AZ, { pontos: true })], f: (L, p) => [sar(L, p.k, p.m)] },
    ichimoku: { nome: 'Ichimoku', curto: 'Ichi', grupo: 'Tendência', tela: 'preco', p: [nInt('a', 9, 'Tenkan'), nInt('b', 26, 'Kijun'), nInt('d', 52, 'Senkou B')], S: [li('Tenkan', AZ), li('Kijun', '#B71C1C'), li('Senkou A', VD), li('Senkou B', VM), li('Chikou', '#43A047')], f: (L, p) => { const H = L.map((x) => x.h), B = L.map((x) => x.l), m = (n) => par(max(H, n), min(B, n), (a, b) => (a + b) / 2), t = m(p.a), k = m(p.b); return [t, k, desloca(par(t, k, (a, b) => (a + b) / 2), p.b - 1), desloca(m(p.d), p.b - 1), L.map((_, i) => L[i + p.b - 1]?.c ?? null)]; } },
    regressao: { nome: 'Regressão linear', curto: 'LR', grupo: 'Tendência', tela: 'preco', p: [nInt('n', 50), FONTE], S: [li('Regressão', RO)], f: (L, p) => [regressao(fonte(L, p.fonte), p.n)] },
    canal: { nome: 'Canal de tendência', curto: 'Canal', grupo: 'Tendência', tela: 'preco', p: [nInt('n', 34), nDec('k', 1.8, 'Desvios')], S: [li('Meio', CZ, { tracejado: true }), li('Topo', VD), li('Fundo', VM)], f: (L, p) => canal(c(L), Math.max(5, p.n), p.k) },
    forca: { nome: 'Momento com setas de compra e venda', curto: 'Momento', grupo: 'Osciladores', tela: 'baixo', p: [nInt('a', 9, 'Curta'), nInt('b', 21, 'Longa'), nInt('s', 9, 'Sinal')], S: [li('Linha', VD), li('Sinal', CZ), li('Força', VD, { barras: 'sinal' })], niveis: [0], f: (L, p) => forca(c(L), p.a, p.b, p.s), setas: (v) => viradas(v[2]) },
    volume: { nome: 'Volume', curto: 'Vol', grupo: 'Volume', tela: 'volume', p: [nInt('n', 20, 'Média')], S: [li('Volume', CZ, { barras: 'vela' }), li('Média', AZ)], f: (L, p) => { const v = L.map((x) => x.v); return [v, sma(v, p.n)]; }, volume: true },
    financeiro: { nome: 'Volume financeiro (estimado)', curto: 'Vol $', grupo: 'Volume', tela: 'baixo', p: [nInt('n', 20, 'Média')], S: [li('Financeiro', CZ, { barras: 'vela' }), li('Média', AZ)], f: (L, p) => { const v = L.map((x) => x.v * (x.h + x.l + x.c) / 3); return [v, sma(v, p.n)]; }, volume: true },
    obv: { nome: 'OBV (saldo de volume)', curto: 'OBV', grupo: 'Volume', tela: 'baixo', p: [nInt('n', 20, 'Média')], S: [li('OBV', AZ), li('Média', AM)], f: (L, p) => { const o = obv(L); return [o, sma(o, p.n)]; }, volume: true },
    ad: { nome: 'Acumulação/Distribuição', curto: 'A/D', grupo: 'Volume', tela: 'baixo', p: [], S: [li('A/D', AZ)], f: (L) => [acum(L, (x) => clv(x) * x.v)], volume: true },
    cmf: { nome: 'Chaikin Money Flow', curto: 'CMF', grupo: 'Volume', tela: 'baixo', p: [nInt('n', 20)], S: [li('CMF', VD)], niveis: [0], f: (L, p) => [par(sma(L.map((x) => clv(x) * x.v), p.n), sma(L.map((x) => x.v), p.n), (a, b) => (b ? a / b : 0))], volume: true },
    mfi: { nome: 'Índice de fluxo de dinheiro (MFI)', curto: 'MFI', grupo: 'Volume', tela: 'baixo', p: [nInt('n', 14)], S: [li('MFI', RO)], niveis: [80, 20], f: (L, p) => { const t = fonte(L, 'hlc3'), a = L.map((x, i) => (i ? (t[i] > t[i - 1] ? t[i] * x.v : 0) : null)), b = L.map((x, i) => (i ? (t[i] < t[i - 1] ? t[i] * x.v : 0) : null)); return [par(sma(a, p.n), sma(b, p.n), (x, y) => (y ? 100 - 100 / (1 + x / y) : x ? 100 : 50))]; }, volume: true },
    ifr: { nome: 'IFR (RSI)', curto: 'IFR', grupo: 'Osciladores', tela: 'baixo', p: [nInt('n', 14), FONTE], S: [li('IFR', RO)], niveis: [70, 50, 30], f: (L, p) => [rsi(fonte(L, p.fonte), p.n)] },
    macd: { nome: 'MACD', curto: 'MACD', grupo: 'Osciladores', tela: 'baixo', p: [nInt('a', 12, 'Rápida'), nInt('b', 26, 'Lenta'), nInt('s', 9, 'Sinal')], S: [li('MACD', AZ), li('Sinal', LA), li('Histograma', VD, { barras: 'sinal' })], niveis: [0], f: (L, p) => macd(c(L), p.a, p.b, p.s) },
    estocastico: { nome: 'Estocástico lento', curto: 'Estoc', grupo: 'Osciladores', tela: 'baixo', p: [nInt('n', 14), nInt('k', 3, 'Suavização %K'), nInt('m', 3, 'Média %D')], S: [li('%K', AZ), li('%D', LA)], niveis: [80, 20], f: (L, p) => estocastico(L, p.n, p.k, p.m) },
    adx: { nome: 'ADX / DI+ DI−', curto: 'ADX', grupo: 'Tendência', tela: 'baixo', p: [nInt('n', 14)], S: [li('ADX', AZ), li('DI+', VD), li('DI−', VM)], niveis: [25, 35], f: (L, p) => adx(L, p.n) },
    didi: { nome: 'Didi Index', curto: 'Didi', grupo: 'Osciladores', tela: 'baixo', p: [nInt('a', 3, 'Curta'), nInt('b', 8, 'Média'), nInt('d', 20, 'Longa')], S: [li('Curta', VD), li('Longa', VM)], niveis: [1], f: (L, p) => { const v = c(L), m = sma(v, p.b); return [par(sma(v, p.a), m, (x, y) => x / y), par(sma(v, p.d), m, (x, y) => x / y)]; } },
    atr: { nome: 'ATR (amplitude média)', curto: 'ATR', grupo: 'Volatilidade', tela: 'baixo', p: [nInt('n', 14)], S: [li('ATR', '#B71C1C')], f: (L, p) => [atr(L, p.n)] },
    vh: { nome: 'Volatilidade histórica (% ao ano)', curto: 'VH', grupo: 'Volatilidade', tela: 'baixo', p: [nInt('n', 20)], S: [li('VH', AZ)], diario: true, f: (L, p) => [desvio(L.map((x, i) => (i ? Math.log(x.c / L[i - 1].c) : null)), p.n).map((x) => (ok(x) ? x * Math.sqrt(252 * p.n / Math.max(1, p.n - 1)) * 100 : null))] },
    dp: { nome: 'Desvio padrão', curto: 'DP', grupo: 'Volatilidade', tela: 'baixo', p: [nInt('n', 20)], S: [li('DP', AZ)], f: (L, p) => [desvio(c(L), p.n)] },
    cci: { nome: 'CCI', curto: 'CCI', grupo: 'Osciladores', tela: 'baixo', p: [nInt('n', 20)], S: [li('CCI', AZ)], niveis: [100, 0, -100], f: (L, p) => [janela(fonte(L, 'hlc3'), p.n, (j) => { const m = j.reduce((a, b) => a + b, 0) / p.n, d = j.reduce((a, b) => a + Math.abs(b - m), 0) / p.n; return d ? (j[p.n - 1] - m) / (0.015 * d) : 0; })] },
    williams: { nome: 'Williams %R', curto: '%R', grupo: 'Osciladores', tela: 'baixo', p: [nInt('n', 14)], S: [li('%R', RO)], niveis: [-20, -80], f: (L, p) => { const H = max(L.map((x) => x.h), p.n), B = min(L.map((x) => x.l), p.n); return [L.map((x, i) => (ok(H[i]) ? (H[i] === B[i] ? -50 : (H[i] - x.c) / (H[i] - B[i]) * -100) : null))]; } },
    roc: { nome: 'ROC (taxa de variação %)', curto: 'ROC', grupo: 'Osciladores', tela: 'baixo', p: [nInt('n', 9)], S: [li('ROC', AZ)], niveis: [0], f: (L, p) => [roc(c(L), p.n)] },
    momento: { nome: 'Momento', curto: 'MOM', grupo: 'Osciladores', tela: 'baixo', p: [nInt('n', 10)], S: [li('Momento', AZ)], niveis: [0], f: (L, p) => [L.map((x, i) => (i >= p.n ? x.c - L[i - p.n].c : null))] },
    trix: { nome: 'TRIX', curto: 'TRIX', grupo: 'Osciladores', tela: 'baixo', p: [nInt('n', 9), nInt('s', 4, 'Sinal')], S: [li('TRIX', AZ), li('Sinal', LA)], niveis: [0], f: (L, p) => { const e = ema(ema(ema(c(L), p.n), p.n), p.n), t = e.map((x, i) => (ok(x) && ok(e[i - 1]) ? (x / e[i - 1] - 1) * 100 : null)); return [t, sma(t, p.s)]; } },
    aroon: { nome: 'Aroon', curto: 'Aroon', grupo: 'Tendência', tela: 'baixo', p: [nInt('n', 14)], S: [li('Alta', LA), li('Baixa', AZ)], niveis: [70, 30], f: (L, p) => { const q = (v, f) => janela(v, p.n + 1, (j) => { const a = f(...j); return j.lastIndexOf(a) / p.n * 100; }); return [q(L.map((x) => x.h), Math.max), q(L.map((x) => x.l), Math.min)]; } }
  };
  const padrao = (id) => Object.fromEntries((CATALOGO[id]?.p || []).map((q) => [q.n, q.d]));
  /** Parâmetro fora da faixa volta para o padrão; nunca vai para a conta. */
  function limpa(id, v = {}) { const o = {}; for (const q of CATALOGO[id]?.p || []) { let x = v[q.n]; if (q.op) o[q.n] = q.op[x] ? x : q.d; else { x = Number(String(x).replace(',', '.')); if (!q.dec) x = Math.round(x); o[q.n] = Number.isFinite(x) && x >= q.min && x <= q.max ? x : q.d; } } return o; }
  const calcular = (id, L, v, x) => { const C = CATALOGO[id]; return C ? C.f(L, limpa(id, v), x) : []; };
  const titulo = (id, v) => { const C = CATALOGO[id], p = limpa(id, v), n = C.p.filter((q) => !q.op).map((q) => String(p[q.n]).replace('.', ',')); return C.curto + (p.tipo && p.tipo !== 'sma' ? ' ' + MEDIAS[p.tipo][0].toLowerCase() : '') + (n.length ? ' ' + n.join(' ') : ''); };
  const heikin = (L) => { let a = null; return L.map((x) => { const f = (x.o + x.h + x.l + x.c) / 4, o = a ? (a.o + a.c) / 2 : (x.o + x.c) / 2; return (a = { ...x, o, c: f, h: Math.max(x.h, o, f), l: Math.min(x.l, o, f) }); }); };
  /** Junta velas. chave(t) → grupo (30 min, semana, mês). */
  const agrupar = (L, chave) => { const o = []; let k = null; for (const x of L) { const q = chave(x.t), u = o[o.length - 1]; if (q !== k) { k = q; o.push({ ...x }); } else { u.h = Math.max(u.h, x.h); u.l = Math.min(u.l, x.l); u.c = x.c; u.v += x.v; } } return o; };
  return Object.freeze({ VERSAO: 1715, CATALOGO, FONTES, padrao, limpa, calcular, titulo, heikin, agrupar, sma, ema, rma, wma, rsi, atr });
});
;
/* === src/shared/grafico-pro-v1715.js === */
/* v1715 — Gráfico completo do app (menos o do Terminal): indicadores do Profit, estudos de desenho e eixos no padrão do TradingView.
 * Motor: Lightweight Charts, biblioteca aberta do TradingView (Apache 2.0) que já vinha no app; o selo dela fica, como a licença pede.
 * Contas em indicadores-grafico-v1715.js. Velas do Worker (/v1/candles, com cache). Sem Supabase. Estudos guardados neste aparelho, por ativo. */
(function (w, f) { const a = f(w); if (typeof module === 'object' && module.exports) module.exports = a; else w.DiarioGraficoPro = a; })(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const d = w.document, I = () => w.DiarioIndicadoresGrafico, PUB = 'https://diario-trader.lucianosilva43567.workers.dev';
  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])), ok = (v) => v != null && Number.isFinite(v);
  const casas = (v) => { const a = Math.abs(v); return a >= 10000 ? 0 : a >= 1 ? 2 : a >= 0.01 ? 4 : 6; }, N = (v, c) => (ok(v) ? v.toLocaleString('pt-BR', { minimumFractionDigits: c ?? casas(v), maximumFractionDigits: c ?? casas(v) }).replace('-', '−') : '—');
  const curto = (v) => { const a = Math.abs(v), q = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']].find((x) => a >= x[0]); return q ? N(v / q[0], 2) + q[1] : N(v, a < 10 ? 2 : 0); };
  const SP = 10800, diaU = (t) => Math.floor(t / 86400) * 86400;
  /* ---------- tempos gráficos ---------- */
  const semana = (t) => { const x = diaU(t), k = new Date(x * 1000).getUTCDay(); return x - ((k + 6) % 7) * 86400; }, mes = (t) => { const x = new Date(t * 1000); return Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), 1) / 1000; };
  const TF = { '5m': ['5m', '5m', 300], '15m': ['15m', '15m', 900], '30m': ['30m', '15m', 1800, (t) => Math.floor(t / 1800)], '1h': ['1h', '60m1a', 3600], '4h': ['4h', '60m1a', 14400], D: ['D', '1d10a', 86400], S: ['S', '1d20a', 604800, semana], M: ['M', '1d20a', 2629800, mes] };
  const NOME_TF = { '5m': '5 minutos', '15m': '15 minutos', '30m': '30 minutos', '1h': '1 hora', '4h': '4 horas', D: 'Diário', S: 'Semanal', M: 'Mensal' }, intra = (k) => /m$|h$/.test(k);
  const FAIXA = [['1D', 1, '5m'], ['5D', 5, '15m'], ['1M', 31, '1h'], ['3M', 92, 'D'], ['6M', 183, 'D'], ['Ano', 0, 'D'], ['1A', 366, 'D'], ['5A', 1827, 'S'], ['Tudo', 1e5, 'M']];
  const VELA = { candles: 'Candles', vazada: 'Candles vazados', barras: 'Barras', heikin: 'Heikin Ashi', linha: 'Linha', area: 'Área' };
  /* ---------- estudos ---------- */
  const F0 = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618, 2.618], CORF = { 0: '#787B86', 0.236: '#F23645', 0.382: '#FF9800', 0.5: '#4CAF50', 0.618: '#089981', 0.786: '#00BCD4', 1: '#787B86', 1.618: '#2962FF', 2.618: '#F23645', 3.618: '#9C27B0', 4.236: '#E91E63' };
  const T = {
    tendencia: ['Linha de tendência', 2, 'M4 19L20 5'], semirreta: ['Semirreta', 2, 'M4 18L21 6M4 18h.01'], reta: ['Reta', 2, 'M2 20L22 4'], canal: ['Canal paralelo', 3, 'M3 15L17 4M7 20L21 9'],
    horizontal: ['Linha horizontal', 1, 'M2 12h20'], suporte: ['Suporte', 1, 'M2 18h20M6 6l4 8 4-6 4 6'], resistencia: ['Resistência', 1, 'M2 6h20M6 18l4-8 4 6 4-6'], vertical: ['Linha vertical', 1, 'M12 2v20'],
    fibo: ['Retração de Fibonacci', 2, 'M3 4h18M3 9h18M3 14h18M3 20h18'], expansao: ['Expansão de Fibonacci (2 pontos)', 2, 'M3 5h18M3 11h18M3 20h18M6 20L13 11'], extensao: ['Extensão de Fibonacci (3 pontos)', 3, 'M3 19L9 8l5 7 7-11'],
    retangulo: ['Retângulo', 2, 'M4 6h16v12H4z'], seta: ['Seta', 2, 'M5 19L19 5M10 5h9v9'], setaCima: ['Seta para cima', 1, 'M12 21V4M6 10l6-6 6 6'], setaBaixo: ['Seta para baixo', 1, 'M12 3v17M6 14l6 6 6-6'], texto: ['Texto', 1, 'M5 6V4h14v2M12 4v16M9 20h6'],
    compra: ['Posição comprada', 1, 'M4 12h16M4 4h16v8M4 18h16'], venda: ['Posição vendida', 1, 'M4 12h16M4 20h16v-8M4 6h16'], medir: ['Medir', 2, 'M3 17L17 3l4 4L7 21zM8 12l2 2M12 8l2 2']
  };
  const FIB = /^(fibo|expansao|extensao)$/, CORES = ['#2962FF', '#F23645', '#089981', '#FF9800', '#9C27B0', '#00BCD4', '#FFEB3B', '#787B86', '#FFFFFF', '#131722'], COR0 = { suporte: '#089981', resistencia: '#F23645', setaCima: '#089981', setaBaixo: '#F23645' };
  const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  /** Preços dos níveis. Retração: 100% no 1º ponto e 0% no 2º. Expansão: 0% no 1º e 100% no 2º (mesma conta do resto do app). Extensão: soma a perna A→B ao ponto C. */
  function niveisFib(k, p, niv) { const [a, b, c] = p.map((x) => x.v), L = (niv && niv.length ? niv : k === 'fibo' ? F0 : [0.618, 1, 1.618, 2.618]); return L.map((r) => ({ r, v: k === 'fibo' ? b + (a - b) * r : k === 'expansao' ? a + (b - a) * r : c + (b - a) * r })); }
  const lerNiveis = (s) => [...new Set(String(s || '').split(/[;\s]+/).map((x) => Number(x.replace('%', '').replace(',', '.')) / 100).filter((x) => Number.isFinite(x) && Math.abs(x) <= 20).map((x) => +x.toFixed(4)))].sort((a, b) => a - b).slice(0, 14);
  /** Posição: alvo e stop em % e quantas vezes o alvo paga o risco. */
  const conta = (p) => { const [e, s, a] = p.map((x) => x.v), r = Math.abs(e - s); return { stop: (s / e - 1) * 100, alvo: (a / e - 1) * 100, vezes: r ? Math.abs(a - e) / r : null }; };
  function limpaDes(L) { return (Array.isArray(L) ? L : []).filter((x) => x && T[x.k] && Array.isArray(x.p) && x.p.length && x.p.every((q) => ok(q?.t) && ok(q?.v))).slice(-300); }
  /* ---------- guardar ---------- */
  const LS = { le: (k, p) => { try { return JSON.parse(w.localStorage.getItem(k)) ?? p; } catch { return p; } }, poe: (k, v) => { try { w.localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } } };
  const PREF = 'gp1715.pref', base = { tf: 'D', tipo: 'candles', escala: 'normal', ima: true, dobra: !!w.matchMedia?.('(max-width:760px)').matches, inds: [{ i: 'media', p: { n: 20 } }, { i: 'media', p: { n: 50 }, S: [{ cor: '#FF6D00' }] }, { i: 'media', p: { n: 200 }, S: [{ cor: '#7E57C2' }] }, { i: 'volume' }] };
  /** Setup do Técnico: canal com setas, volume, momento, convergência (MACD) e força (ADX). Guardado à parte do gráfico comum. */
  const SETUP = { tecnico: { inds: [{ i: 'canal' }, { i: 'volume' }, { i: 'forca' }, { i: 'macd', S: [{ cor: '#089981' }, { cor: '#F23645' }] }, { i: 'adx', S: [{ cor: '#F7A21B' }] }] } };
  const chavePref = (su) => PREF + (SETUP[su] ? '.' + su : '');
  function pref(su) { const p = { ...base, ...SETUP[su], ...LS.le(chavePref(su), {}) }; if (!TF[p.tf]) p.tf = 'D'; if (!VELA[p.tipo]) p.tipo = 'candles'; p.inds = (Array.isArray(p.inds) ? p.inds : (SETUP[su] || base).inds).filter((x) => I()?.CATALOGO[x?.i]).slice(0, 20).map((x) => ({ id: x.id || novoId(), i: x.i, p: I().limpa(x.i, x.p), S: x.S || [], off: !!x.off })); return p; }
  const simb = (s) => String(s || '').toUpperCase().replace(/^(?:BMFBOVESPA|BOVESPA|B3|NASDAQ|NYSE|AMEX|BINANCE|TVC|FX_IDC):/, '').trim();
  /* ---------- velas ---------- */
  const memo = new Map(), guardaVelas = (k, j) => { memo.set(k, { em: Date.now(), j }); if (memo.size > 24) memo.delete(memo.keys().next().value); };
  /** Vela pronta: hora de Brasília no intradiário, data do pregão no diário. */
  function preparar(c, tf) {
    const M = new Map();
    for (const x of c || []) { const o = +x[1], h = +x[2], l = +x[3], f = +x[4]; if (![o, h, l, f].every((v) => v > 0)) continue; const t = intra(tf) ? +x[0] - SP : diaU(+x[0]); M.set(t, { t, o, h: Math.max(h, o, f), l: Math.min(l, o, f), c: f, v: +x[5] || 0 }); } // a mesma sessão pode vir duas vezes: vale a última leitura
    const L = [...M.values()].sort((a, b) => a.t - b.t); if (tf === '4h') { const ini = new Map(); for (const x of L) if (!ini.has(diaU(x.t))) ini.set(diaU(x.t), x.t); return I().agrupar(L, (t) => { const a = ini.get(diaU(t)); return a + Math.floor((t - a) / 14400) * 14400; }); } // conta da abertura do pregão
    const g = TF[tf][3]; return g ? I().agrupar(L, g) : L;
  }
  const criptos = (s) => /USDT$/.test(simb(s)) || !!w.DiarioCriptoFicha?.ehCripto?.(simb(s));
  async function deBinance(sym, tf, sinal) { const iv = { '5m': '5m', '15m': '15m', '30m': '15m', '1h': '1h', '4h': '1h', D: '1d', S: '1d', M: '1d' }[tf], r = await w.fetch(`https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(simb(sym).replace(/USDT$/, '') + 'USDT')}&interval=${iv}&limit=1000`, { signal: sinal, credentials: 'omit' }), j = await r.json().catch(() => null); if (!r.ok || !Array.isArray(j) || !j.length) throw Error('Sem histórico para este ativo.'); return { candles: j.map((k) => [k[0] / 1000, +k[1], +k[2], +k[3], +k[4], +k[5]]), fonte: 'Binance' }; }
  async function buscar(sym, tf, sinal, mkt) {
    const iv = TF[tf][1], k = sym + '|' + iv, m = memo.get(k); if (m && Date.now() - m.em < (intra(tf) ? 12e4 : 6e5)) return m.j;
    const r = await w.fetch(PUB + '/v1/candles?ativo=' + encodeURIComponent(sym) + '&intervalo=' + iv, { signal: sinal, credentials: 'omit' }), j = await r.json().catch(() => ({}));
    if (!r.ok || !Array.isArray(j.candles) || !j.candles.length) { if (mkt === 'CRYPTO' || criptos(sym)) { const b = await deBinance(sym, tf, sinal); guardaVelas(k, b); return b; } throw Error(j.error || 'HTTP ' + r.status); } guardaVelas(k, j); return j;
  }
  let libP = null;
  function lib() {
    if (w.LightweightCharts?.createChart) return Promise.resolve(w.LightweightCharts);
    return (libP ||= new Promise((sim, nao) => { const s = d.createElement('script'); s.src = 'lightweight-charts-v5.js?v=' + encodeURIComponent(w.DIARIO_RELEASE?.version || '1715'); s.onload = () => (w.LightweightCharts?.createChart ? sim(w.LightweightCharts) : nao(Error('gráfico'))); s.onerror = () => { libP = null; nao(Error('Não consegui carregar o gráfico. Confira a internet.')); }; d.head.appendChild(s); }));
  }
  const claro = () => { const t = LS.le('diario-theme', 'dark'); return t === 'light' || (t === 'auto' && !!w.matchMedia?.('(prefers-color-scheme: light)').matches); };
  const PAL = () => (claro() ? { bg: '#FFFFFF', tx: '#131722', mut: '#5D606B', gr: 'rgba(42,46,57,.06)', bd: '#E0E3EB', up: '#089981', dn: '#F23645', cx: '#9598A1', et: '#131722' } : { bg: '#131722', tx: '#D1D4DC', mut: '#9598A1', gr: 'rgba(240,243,250,.06)', bd: '#2A2E39', up: '#089981', dn: '#F23645', cx: '#9598A1', et: '#363A45' });
  const alfa = (h, a) => { const m = /^#(..)(..)(..)$/.exec(h); return m ? `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})` : h; };
  const ico = (p, t = 20) => `<svg viewBox="0 0 24 24" width="${t}" height="${t}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${p}"/></svg>`;
  const IC = { cheia: 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5', x: 'M6 6l12 12M18 6L6 18', olho: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7zM12 9a3 3 0 100 6 3 3 0 000-6z', eng: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6', lixo: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', cad: 'M6 11h12v9H6zM9 11V8a3 3 0 016 0v3', volta: 'M9 7L4 12l5 5M4 12h11a5 5 0 010 10h-2', lapis: 'M4 20l4-1L19 8l-3-3L5 16z', ima: 'M6 4v8a6 6 0 0012 0V4M6 8h4M14 8h4', baixo: 'M6 9l6 6 6-6', fx: 'M4 18l5-7 4 4 7-10', copia: 'M8 8h11v12H8zM5 16V4h11' };

  /* ================= o gráfico ================= */
  function montar(raiz, info, op = {}) {
    const P = pref(op.setup), sym = info.sym, chave = 'gp1715.des:' + simb(sym), G = { chart: null, ser: null, L: [], times: [], des: limpaDes(LS.le(chave, [])), sel: null, tool: null, novo: null, hist: [], inds: [], fim: false, mira: null, j: null };
    if (TF[op.tf]) P.tf = op.tf; let ctrl = null, rel = 0, arr = null, host = null, fora = 0; const q = (s) => raiz.querySelector(s), pal = PAL();
    raiz.classList.add('gpr'); raiz.classList.toggle('gpr-claro', claro()); raiz.classList.toggle('gpr-emb', !!op.embutido); const temaIni = claro();
    raiz.innerHTML = `<div class="gpr-top"><div class="gpr-nome"><b>${E(info.nome || simb(sym))}</b><span data-gpr-px></span></div><div class="gpr-tfs" role="group" aria-label="Tempo gráfico"></div><div class="gpr-acoes">
      <button type="button" data-gpr="tipo" aria-haspopup="dialog">Candles</button><button type="button" data-gpr="ind" aria-haspopup="dialog">${ico(IC.fx, 18)}<span>Indicadores</span></button><button type="button" data-gpr="des" class="gpr-so-cel" aria-haspopup="dialog">${ico(IC.lapis, 18)}<span>Estudos</span></button>
      <button type="button" data-gpr="ima" class="gpr-ic" aria-label="Ímã: prende o ponto na vela">${ico(IC.ima, 18)}</button><button type="button" data-gpr="desfaz" class="gpr-ic" aria-label="Desfazer">${ico(IC.volta, 18)}</button>${op.embutido ? `<button type="button" data-gpr="cheia" class="gpr-ic" aria-label="Abrir em tela cheia">${ico(IC.cheia, 18)}</button>` : ''}${op.fechar ? `<button type="button" data-gpr="fechar" class="gpr-ic" aria-label="${op.minimiza ? 'Minimizar gráfico' : 'Fechar gráfico'}">${ico(op.minimiza ? IC.baixo : IC.x, 20)}</button>` : ''}</div></div>
      <p class="gpr-ref" hidden></p><div class="gpr-meio"><div class="gpr-rail" role="group" aria-label="Estudos"></div><div class="gpr-area"><div class="gpr-tela"></div><div class="gpr-legs"></div><div class="gpr-barra" hidden></div><div class="gpr-dica" role="status" hidden></div><div class="gpr-msg">Carregando velas…</div></div></div>
      <div class="gpr-pe"><div class="gpr-faixas" role="group" aria-label="Período na tela">${FAIXA.map(([n]) => `<button type="button" data-gpr-faixa="${n}">${n}</button>`).join('')}</div><div class="gpr-esc" role="group" aria-label="Escala de preço"><button type="button" data-gpr-esc="pct" aria-label="Escala em porcentagem">%</button><button type="button" data-gpr-esc="log" aria-label="Escala logarítmica">log</button><button type="button" data-gpr-esc="auto">auto</button></div></div>${op.rodape || ''}`;
    const guarda = () => LS.poe(chavePref(op.setup), { tf: P.tf, tipo: P.tipo, escala: P.escala, ima: P.ima, dobra: P.dobra, inds: P.inds });
    const guardaDes = () => { if (!LS.poe(chave, G.des)) dica('Sem espaço neste aparelho para guardar o estudo.'); };
    const foto = () => { G.hist.push(JSON.stringify(G.des)); if (G.hist.length > 60) G.hist.shift(); };
    const redes = () => { prim.pede?.(); barra(); };
    function dica(t) { const e = q('.gpr-dica'); if (!e) return; e.hidden = !t; e.textContent = t || ''; w.clearTimeout(G.td); if (t && !G.tool) G.td = w.setTimeout(() => dica(''), 4000); }
    /* ----- tempo e preço ↔ tela ----- */
    const passo = () => TF[P.tf][2];
    function xDe(t) { const A = G.times, n = A.length; if (!n) return null; let l; if (t >= A[n - 1]) l = n - 1 + (t - A[n - 1]) / passo(); else if (t <= A[0]) l = (t - A[0]) / passo(); else { let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (A[m] <= t) a = m; else b = m; } l = intra(P.tf) ? a + (t - A[a]) / (A[b] - A[a]) : A[b] === t ? b : a; } return G.chart.timeScale().logicalToCoordinate(l); }
    function tDe(x) { const l = G.chart.timeScale().coordinateToLogical(x), A = G.times, n = A.length; if (l == null || !n) return null; return l < 0 ? A[0] + l * passo() : l >= n ? A[n - 1] + (l - n + 1) * passo() : A[l]; }
    const yDe = (v) => G.ser.priceToCoordinate(v), vDe = (y) => G.ser.coordinateToPrice(y);
    function pontoDe(ev) { const r = q('.gpr-tela').getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top; return { x, y, W: G.chart.timeScale().width(), H: G.chart.panes()[0].getHeight() }; }
    function ponto(m) { const t = tDe(m.x); let v = vDe(m.y); if (t == null || v == null) return null; if (P.ima) { const c = G.L[G.times.indexOf(t)]; if (c) { const perto = [c.h, c.l, c.o, c.c].map((p) => [Math.abs(yDe(p) - m.y), p]).sort((a, b) => a[0] - b[0])[0]; if (perto[0] <= 14) v = perto[1]; } } return { t, v: +v.toPrecision(9) }; }
    /* ----- desenho dos estudos ----- */
    const segs = (x) => { const p = x.p.map((a) => [xDe(a.t), yDe(a.v)]); return p.some((a) => a[0] == null || a[1] == null) ? null : p; };
    function pinta(g, W, H) {
      g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip(); g.font = '12px -apple-system,BlinkMacSystemFont,"Trebuchet MS",Roboto,sans-serif'; g.textBaseline = 'middle';
      for (const x of G.novo ? [...G.des, G.novo] : G.des) { const p = segs(x); if (!p) continue; um(g, x, p, W, H); if (x.id === G.sel || x === G.novo) for (const a of p) { g.setLineDash([]); g.beginPath(); g.arc(a[0], a[1], 5, 0, 7); g.fillStyle = pal.bg; g.fill(); g.lineWidth = 2; g.strokeStyle = '#2962FF'; g.stroke(); } }
      g.restore();
    }
    const linha = (g, a, b, c, e) => { g.beginPath(); g.moveTo(a, b); g.lineTo(c, e); g.stroke(); };
    /** Estica a reta que passa em a e b até a borda. */
    function estica(a, b, W, tras) { const dx = b[0] - a[0], dy = b[1] - a[1]; if (Math.abs(dx) < 0.01) return [tras ? [a[0], -1e4] : a, [a[0], dy >= 0 ? 1e4 : -1e4]]; const m = dy / dx, em = (x) => [x, a[1] + m * (x - a[0])], dir = dx > 0; return [tras ? em(dir ? 0 : W) : a, em(dir ? W : 0)]; }
    function etiqueta(g, t, x, y, cor, lado = 'left') { const l = g.measureText(t).width + 10; const a = Math.max(2, Math.min(lado === 'right' ? x - l : x, G.chart.timeScale().width() - l - 2)); g.fillStyle = cor; g.beginPath(); g.roundRect ? g.roundRect(a, y - 9, l, 18, 3) : g.rect(a, y - 9, l, 18); g.fill(); g.fillStyle = contraste(cor); g.textAlign = 'left'; g.fillText(t, a + 5, y + 0.5); }
    const contraste = (h) => { const m = /^#(..)(..)(..)$/.exec(h); if (!m) return '#FFFFFF'; const [r, v, b] = [1, 2, 3].map((i) => parseInt(m[i], 16)); return r * 0.299 + v * 0.587 + b * 0.114 > 160 ? '#131722' : '#FFFFFF'; };
    function um(g, x, p, W, H) {
      const [a, b, c] = p, cor = x.cor, lg = x.larg || 2; g.strokeStyle = cor; g.fillStyle = cor; g.lineWidth = lg; g.setLineDash(x.est === 'trac' ? [6, 4] : x.est === 'pont' ? [2, 3] : []); g.textAlign = 'left';
      if (x.k === 'horizontal' || x.k === 'suporte' || x.k === 'resistencia') { linha(g, 0, a[1], W, a[1]); g.setLineDash([]); const n = x.txt || (x.k === 'suporte' ? 'Suporte' : x.k === 'resistencia' ? 'Resistência' : ''); etiqueta(g, (n ? n + ' ' : '') + N(x.p[0].v), W - 2, a[1] < 12 ? a[1] + 12 : a[1], cor, 'right'); return; }
      if (x.k === 'vertical') { linha(g, a[0], 0, a[0], H); if (x.txt) { g.setLineDash([]); etiqueta(g, x.txt, a[0] + 4, 14, cor); } return; }
      if (x.k === 'texto') { g.setLineDash([]); g.font = `${12 + (lg - 1) * 3}px -apple-system,BlinkMacSystemFont,"Trebuchet MS",Roboto,sans-serif`; String(x.txt || 'Texto').split('\n').forEach((s, i) => g.fillText(s, a[0], a[1] + i * (15 + lg * 3))); return; }
      if (x.k === 'setaCima' || x.k === 'setaBaixo') { const s = x.k === 'setaCima' ? 1 : -1, z = 7 + lg * 2; g.setLineDash([]); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(a[0] - z, a[1] + s * z); g.lineTo(a[0] - z / 2.4, a[1] + s * z); g.lineTo(a[0] - z / 2.4, a[1] + s * z * 2.1); g.lineTo(a[0] + z / 2.4, a[1] + s * z * 2.1); g.lineTo(a[0] + z / 2.4, a[1] + s * z); g.lineTo(a[0] + z, a[1] + s * z); g.closePath(); g.fill(); if (x.txt) { g.textAlign = 'center'; g.fillText(x.txt, a[0], a[1] + s * (z * 2.1 + 11)); } return; }
      if (x.k === 'compra' || x.k === 'venda') { if (!c) return; const x0 = Math.min(a[0], b[0], c[0]), l = Math.max(24, Math.max(a[0], b[0], c[0]) - x0), k = conta(x.p); g.setLineDash([]); g.fillStyle = 'rgba(8,153,129,.2)'; g.fillRect(x0, Math.min(a[1], c[1]), l, Math.abs(c[1] - a[1])); g.fillStyle = 'rgba(242,54,69,.2)'; g.fillRect(x0, Math.min(a[1], b[1]), l, Math.abs(b[1] - a[1])); g.strokeStyle = pal.mut; g.lineWidth = 1; linha(g, x0, a[1], x0 + l, a[1]); const s = (v) => (v > 0 ? '+' : '') + N(v, 2) + '%';
        etiqueta(g, `Alvo ${N(x.p[2].v)} (${s(k.alvo)})`, x0, c[1] + (c[1] < a[1] ? -11 : 11), '#089981'); etiqueta(g, `Stop ${N(x.p[1].v)} (${s(k.stop)})`, x0, b[1] + (b[1] < a[1] ? -11 : 11), '#F23645'); etiqueta(g, `Entrada ${N(x.p[0].v)} · alvo paga ${N(k.vezes, 1)}× o risco`, x0, a[1], pal.et); return; }
      if (!b) return;
      if (x.k === 'tendencia') return linha(g, a[0], a[1], b[0], b[1]);
      if (x.k === 'semirreta' || x.k === 'reta') { const [m, n] = estica(a, b, W, x.k === 'reta'); return linha(g, m[0], m[1], n[0], n[1]); }
      if (x.k === 'seta') { linha(g, a[0], a[1], b[0], b[1]); const an = Math.atan2(b[1] - a[1], b[0] - a[0]), z = 8 + lg * 2; g.setLineDash([]); g.beginPath(); for (const s of [2.6, -2.6]) { g.moveTo(b[0], b[1]); g.lineTo(b[0] + z * Math.cos(an + s), b[1] + z * Math.sin(an + s)); } g.stroke(); return; }
      if (x.k === 'retangulo') { g.fillStyle = alfa(cor, 0.15); const r = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])]; g.fillRect(...r); g.strokeRect(...r); if (x.txt) { g.fillStyle = cor; g.fillText(x.txt, r[0] + 6, r[1] + 11); } return; }
      if (x.k === 'medir') { const va = x.p[0].v, vb = x.p[1].v, up = vb >= va, co = up ? '#2962FF' : '#F23645', n = Math.round(idx(x.p[1].t) - idx(x.p[0].t)), r = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])]; g.setLineDash([]); g.fillStyle = alfa(co, 0.18); g.fillRect(...r); const y = up ? r[1] - 12 : r[1] + r[3] + 12; etiqueta(g, `${up ? '+' : '−'}${N(Math.abs(vb - va))} (${up ? '+' : '−'}${N(Math.abs(vb / va - 1) * 100, 2)}%) · ${N(Math.abs(n), 0)} velas`, Math.max(2, Math.min(r[0], W - 210)), Math.max(10, Math.min(H - 10, y)), co); return; }
      if (x.k === 'canal') { linha(g, a[0], a[1], b[0], b[1]); if (!c) return; const m = b[0] === a[0] ? 0 : (b[1] - a[1]) / (b[0] - a[0]), dy = c[1] - (a[1] + m * (c[0] - a[0])); linha(g, a[0], a[1] + dy, b[0], b[1] + dy); g.fillStyle = alfa(cor, 0.1); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(b[0], b[1] + dy); g.lineTo(a[0], a[1] + dy); g.fill(); g.setLineDash([5, 4]); g.lineWidth = 1; linha(g, a[0], a[1] + dy / 2, b[0], b[1] + dy / 2); return; }
      if (FIB.test(x.k)) { g.setLineDash([5, 4]); g.lineWidth = 1; g.strokeStyle = pal.mut; linha(g, a[0], a[1], b[0], b[1]); if (x.k === 'extensao') { if (!c) return; linha(g, b[0], b[1], c[0], c[1]); }
        const ini = x.k === 'extensao' ? Math.min(b[0], c[0]) : Math.min(a[0], b[0]), fim = x.estende ? W : Math.max(ini + 90, x.k === 'extensao' ? Math.max(b[0], c[0]) : Math.max(a[0], b[0])); g.lineWidth = lg === 2 ? 1 : lg; g.setLineDash(x.est === 'trac' ? [6, 4] : x.est === 'pont' ? [2, 3] : []); let ant = null;
        for (const n of niveisFib(x.k, x.p, x.niv)) { const y = yDe(n.v); if (y == null) continue; const co = CORF[n.r] || cor; if (ant != null) { g.fillStyle = alfa(co, 0.1); g.fillRect(ini, Math.min(y, ant), fim - ini, Math.abs(y - ant)); } g.strokeStyle = co; linha(g, ini, y, fim, y); g.fillStyle = co; g.textAlign = 'left'; g.fillText(`${N(n.r * 100, 1).replace(',0', '')}% (${N(n.v)})`, Math.max(4, ini + 4), y - 8); ant = y; } }
    }
    const idx = (t) => { const i = G.times.indexOf(t), n = G.times.length; return i >= 0 ? i : t > G.times[n - 1] ? n - 1 + (t - G.times[n - 1]) / passo() : 0; };
    const prim = { attached(p) { this.pede = p.requestUpdate; }, detached() { this.pede = null; }, updateAllViews() {}, paneViews: () => [{ zOrder: () => 'top', renderer: () => ({ draw(t) { t.useMediaCoordinateSpace((s) => { try { pinta(s.context, s.mediaSize.width, s.mediaSize.height); } catch {} }); } }) }] };
    /* ----- toque e arrasto ----- */
    const dist = (m, a, b) => { const l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, k = l ? Math.max(0, Math.min(1, ((m.x - a[0]) * (b[0] - a[0]) + (m.y - a[1]) * (b[1] - a[1])) / l)) : 0; return Math.hypot(m.x - a[0] - k * (b[0] - a[0]), m.y - a[1] - k * (b[1] - a[1])); };
    function acerta(m, folga) {
      for (let i = G.des.length - 1; i >= 0; i--) { const x = G.des[i], p = segs(x); if (!p) continue; const h = p.findIndex((a) => Math.hypot(a[0] - m.x, a[1] - m.y) <= folga + 4); if (h >= 0 && (x.id === G.sel || p.length > 1 || !/^(horizontal|suporte|resistencia|vertical)$/.test(x.k))) return { x, h };
        const [a, b, c] = p; let dd = 1e9; if (/^(horizontal|suporte|resistencia)$/.test(x.k)) dd = Math.abs(m.y - a[1]); else if (x.k === 'vertical') dd = Math.abs(m.x - a[0]); else if (x.k === 'texto') dd = m.x >= a[0] - 4 && m.x <= a[0] + 14 + 8 * String(x.txt || 'Texto').length && Math.abs(m.y - a[1]) < 14 ? 0 : 1e9; else if (/^seta(Cima|Baixo)$/.test(x.k)) dd = Math.hypot(m.x - a[0], m.y - a[1] - (x.k === 'setaCima' ? 12 : -12)) < 18 ? 0 : 1e9;
        else if (/^(retangulo|medir|compra|venda)$/.test(x.k)) { const X = p.map((z) => z[0]), Y = p.map((z) => z[1]); dd = m.x >= Math.min(...X) - 4 && m.x <= Math.max(...X, Math.min(...X) + 24) + 4 && m.y >= Math.min(...Y) - 4 && m.y <= Math.max(...Y) + 4 ? 0 : 1e9; }
        else if (FIB.test(x.k)) { const X = [a, b, c].filter(Boolean).map((z) => z[0]), e = Math.min(...X), f = x.estende ? 1e5 : Math.max(e + 90, ...X); dd = Math.min(dist(m, a, b), ...(m.x >= e && m.x <= f ? niveisFib(x.k, x.p, x.niv).map((n) => Math.abs((yDe(n.v) ?? 1e9) - m.y)) : [1e9])); }
        else if (x.k === 'semirreta' || x.k === 'reta') dd = dist(m, ...estica(a, b, m.W, x.k === 'reta')); else if (b) { dd = dist(m, a, b); if (x.k === 'canal' && c) { const s = b[0] === a[0] ? 0 : (b[1] - a[1]) / (b[0] - a[0]), dy = c[1] - (a[1] + s * (c[0] - a[0])); dd = Math.min(dd, dist(m, [a[0], a[1] + dy], [b[0], b[1] + dy])); } }
        if (dd <= folga) return { x, h: -1 }; } return null;
    }
    const rola = op.embutido ? { handleScroll: { mouseWheel: false, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false }, handleScale: { mouseWheel: false, pinch: true, axisPressedMouseMove: true, axisDoubleClickReset: true } } : { handleScroll: true, handleScale: true };
    const trava = (v) => G.chart.applyOptions(v ? rola : { handleScroll: false, handleScale: false });
    function comecar(k) { G.tool = k; G.novo = null; G.sel = null; raiz.classList.toggle('gpr-des', !!k); if (G.chart) trava(!k); dica(k ? `${T[k][0]}: toque ${T[k][1] === 1 ? 'no ponto' : 'no 1º ponto'}` : ''); trilho(); redes(); }
    function concluir() { const x = G.novo; G.novo = null; foto(); G.des.push(x); G.sel = x.id; guardaDes(); const k = x.k; comecar(null); G.sel = x.id; redes(); if (k === 'texto') ajuste(x); }
    function novo(k, p) { const x = { id: novoId(), k, p: [p], cor: COR0[k] || (k === 'texto' ? pal.tx : '#2962FF'), larg: k === 'texto' ? 2 : FIB.test(k) ? 1 : 2, est: 'cheia' };
      if (k === 'compra' || k === 'venda') { const at = I().atr(G.L, 14).at(-1) || p.v * 0.02, s = k === 'compra' ? 1 : -1, f = p.t + passo() * 20; x.p = [p, { t: f, v: +(p.v - s * at * 1.5).toPrecision(9) }, { t: f, v: +(p.v + s * at * 3).toPrecision(9) }]; } return x; }
    function desce(ev) {
      if (!G.chart || ev.button > 0 || ev.target.closest('button,.gpr-barra,.gpr-legs')) return; const m = pontoDe(ev); if (m.x > m.W || m.y > m.H || m.x < 0 || m.y < 0) return;
      if (G.tool) { ev.preventDefault(); ev.stopPropagation(); const p = ponto(m); if (!p) return; const n = T[G.tool][1]; if (!G.novo) { G.novo = novo(G.tool, p); if (n === 1) return concluir(); G.novo.p.push({ ...p }); arr = { novo: true, x0: m.x, y0: m.y, i: 1 }; dica(`${T[G.tool][0]}: toque no 2º ponto (ou arraste)`); } else { const i = G.novo.p.length - 1; G.novo.p[i] = p; arr = { novo: true, x0: m.x, y0: m.y, i, toque: true }; } try { q('.gpr-tela').setPointerCapture(ev.pointerId); } catch {} return redes(); }
      const h = acerta(m, ev.pointerType === 'mouse' ? 6 : 13); if (!h) { if (G.sel) { G.sel = null; redes(); } return; }
      const jaEra = G.sel === h.x.id; G.sel = h.x.id; redes(); if (h.x.trava || (ev.pointerType !== 'mouse' && !jaEra)) return; ev.preventDefault(); ev.stopPropagation(); trava(false); arr = { x: h.x, h: h.h, ini: ponto(m), p0: JSON.parse(JSON.stringify(h.x.p)), antes: JSON.stringify(G.des), m0: m }; try { q('.gpr-tela').setPointerCapture(ev.pointerId); } catch {}
    }
    function move(ev) {
      if (!G.chart) return; if (!arr) { if (G.novo && ev.pointerType === 'mouse') { const p = ponto(pontoDe(ev)); if (p) { G.novo.p[G.novo.p.length - 1] = p; prim.pede?.(); } } return; }
      ev.preventDefault(); ev.stopPropagation(); const m = pontoDe(ev), p = ponto(m); if (!p) return;
      if (arr.novo) { G.novo.p[arr.i] = p; arr.mexeu ||= Math.hypot(m.x - arr.x0, m.y - arr.y0) > 8; return prim.pede?.(); }
      arr.mexeu ||= Math.hypot(m.x - arr.m0.x, m.y - arr.m0.y) > 3; if (!arr.mexeu) return; const x = arr.x;
      if (arr.h >= 0) x.p[arr.h] = p; else { const di = Math.round(idx(tDe(m.x)) - idx(tDe(arr.m0.x))), y0 = arr.m0.y; x.p = arr.p0.map((a) => { const i = Math.round(idx(a.t)) + di, A = G.times, n = A.length, t = i < 0 ? A[0] + i * passo() : i >= n ? A[n - 1] + (i - n + 1) * passo() : A[i], y = arr.ys ? 0 : yDe(a.v); return { t, v: a.v, y }; }); const dv = vDe(m.y) - vDe(y0); x.p = x.p.map((a) => ({ t: a.t, v: +(a.v + dv).toPrecision(9) })); }
      prim.pede?.();
    }
    function sobe(ev) {
      if (!arr) return; const a = arr; arr = null; if (a.novo) { ev.preventDefault(); ev.stopPropagation(); const n = T[G.tool][1]; if (a.mexeu || a.toque) { if (G.novo.p.length >= n) return concluir(); G.novo.p.push({ ...G.novo.p.at(-1) }); dica(`${T[G.tool][0]}: toque no 3º ponto`); redes(); } return; }
      trava(true); if (a.mexeu) { G.hist.push(a.antes); guardaDes(); } redes();
    }
    /* ----- barra do estudo selecionado ----- */
    function barra() { const e = q('.gpr-barra'), x = G.des.find((z) => z.id === G.sel); if (!e) return; const h = !x || G.tool ? '' : `<button type="button" data-gpr-b="aj" aria-label="Ajustar ${E(T[x.k][0])}"><i style="background:${x.cor}"></i>${ico(IC.eng, 18)}</button><button type="button" data-gpr-b="trava" aria-pressed="${!!x.trava}" aria-label="Travar posição">${ico(IC.cad, 18)}</button><button type="button" data-gpr-b="copia" aria-label="Duplicar">${ico(IC.copia, 18)}</button><button type="button" data-gpr-b="apaga" aria-label="Apagar">${ico(IC.lixo, 18)}</button>`; if (e.__h !== h) { e.__h = h; e.innerHTML = h; } e.hidden = !h; }
    function apaga(id) { foto(); G.des = G.des.filter((z) => z.id !== id); G.sel = null; guardaDes(); redes(); }
    function trilho() { const e = q('.gpr-rail'); e.innerHTML = Object.entries(T).map(([k, v]) => `<button type="button" data-gpr-tool="${k}" aria-pressed="${G.tool === k}" aria-label="${E(v[0])}" title="${E(v[0])}">${ico(v[2], 19)}</button>`).join('') + `<button type="button" data-gpr="limpa" aria-label="Apagar todos os estudos deste ativo" title="Apagar todos os estudos">${ico(IC.lixo, 19)}</button>`; const b = q('[data-gpr="des"]'); b?.classList.toggle('on', !!G.tool); }
    /* ----- painel (folha) ----- */
    let voltaFoco = null;
    function folha(tit, html) { fechaFolha(); voltaFoco = d.activeElement; const s = d.createElement('div'); s.className = 'gpr-folha'; s.innerHTML = `<div class="gpr-cx" role="dialog" aria-modal="true" aria-label="${E(tit)}"><header><b>${E(tit)}</b><button type="button" data-gpr-x aria-label="Fechar">${ico(IC.x)}</button></header><div class="gpr-corpo">${html}</div></div>`; if (op.embutido) { host = d.createElement('div'); host.className = 'gpr gpr-host' + (claro() ? ' gpr-claro' : ''); host.appendChild(s); host.addEventListener('click', (e) => { if (e.target === s || e.target.closest('[data-gpr-x]')) fechaFolha(); }); d.body.appendChild(host); } else raiz.appendChild(s); s.querySelector('[data-gpr-x]').focus({ preventScroll: true }); return s; }
    function fechaFolha() { const s = host || q('.gpr-folha'); if (!s) return false; s.remove(); host = null; try { voltaFoco?.isConnected && voltaFoco.focus(); } catch {} return true; }
    const campoCor = (n, v) => `<span class="gpr-cores" role="group" aria-label="${E(n)}">${CORES.map((c) => `<button type="button" data-gpr-cor="${c}" aria-pressed="${c === v}" aria-label="Cor ${c}" style="background:${c}"></button>`).join('')}</span>`;
    const campoLarg = (v) => `<span class="gpr-seg" role="group" aria-label="Espessura">${[1, 2, 3, 4].map((n) => `<button type="button" data-gpr-larg="${n}" aria-pressed="${n === v}" aria-label="Espessura ${n}"><i style="height:${n}px"></i></button>`).join('')}</span>`;
    function ajuste(x) {
      const comTxt = /^(texto|horizontal|suporte|resistencia|vertical|retangulo|setaCima|setaBaixo)$/.test(x.k), pos = /^(compra|venda)$/.test(x.k), nv = FIB.test(x.k) ? niveisFib(x.k, x.p.length < 3 && x.k === 'extensao' ? [...x.p, x.p[1]] : x.p, x.niv).map((n) => String(+(n.r * 100).toFixed(2)).replace('.', ',')).join('  ') : '';
      const s = folha(T[x.k][0], `${comTxt ? `<label>Texto<textarea rows="2" maxlength="200" data-gpr-txt>${E(x.txt || '')}</textarea></label>` : ''}${pos ? '' : `<div class="gpr-l"><span>Cor</span>${campoCor('Cor', x.cor)}</div><div class="gpr-l"><span>${x.k === 'texto' ? 'Tamanho' : 'Espessura'}</span>${campoLarg(x.larg)}</div>`}${/^(texto|seta|medir|compra|venda)/.test(x.k) && x.k !== 'seta' ? '' : `<div class="gpr-l"><span>Traço</span><span class="gpr-seg" role="group" aria-label="Traço">${[['cheia', 'Cheio'], ['trac', 'Tracejado'], ['pont', 'Pontilhado']].map(([k, n]) => `<button type="button" data-gpr-est="${k}" aria-pressed="${x.est === k}">${n}</button>`).join('')}</span></div>`}${nv ? `<label>Níveis em %<input type="text" inputmode="text" data-gpr-niv value="${E(nv)}"></label><label class="gpr-ck"><input type="checkbox" data-gpr-esten ${x.estende ? 'checked' : ''}>Estender até a direita</label>` : ''}<div class="gpr-precos">${x.p.map((p, i) => `<label>${pos ? ['Entrada', 'Stop', 'Alvo'][i] : x.p.length > 1 ? 'Preço ' + (i + 1) : 'Preço'}<input type="text" inputmode="decimal" data-gpr-pv="${i}" value="${E(N(p.v).replace(/\./g, ''))}"></label>`).join('')}</div>`);
      foto(); const muda = () => { guardaDes(); redes(); };
      s.addEventListener('input', (e) => { const t = e.target; if (t.matches('[data-gpr-txt]')) x.txt = t.value; else if (t.matches('[data-gpr-niv]')) { const n = lerNiveis(t.value); if (n.length) x.niv = n; } else if (t.matches('[data-gpr-esten]')) x.estende = t.checked; else if (t.matches('[data-gpr-pv]')) { const v = Number(t.value.replace(/\./g, '').replace(',', '.')); if (v > 0) x.p[+t.dataset.gprPv].v = v; } muda(); });
      s.addEventListener('click', (e) => { const b = e.target.closest('[data-gpr-cor],[data-gpr-larg],[data-gpr-est]'); if (!b) return; if (b.dataset.gprCor) x.cor = b.dataset.gprCor; if (b.dataset.gprLarg) x.larg = +b.dataset.gprLarg; if (b.dataset.gprEst) x.est = b.dataset.gprEst; b.parentElement.querySelectorAll('button').forEach((z) => z.setAttribute('aria-pressed', String(z === b))); muda(); }); if (x.k === 'texto') s.querySelector('[data-gpr-txt]').focus();
    }
    function telaInd() {
      const C = I().CATALOGO, gr = [...new Set(Object.values(C).map((c) => c.grupo))], temV = G.L.some((x) => x.v > 0);
      const s = folha('Indicadores', `<input type="search" class="gpr-busca" placeholder="Buscar indicador" aria-label="Buscar indicador"><div class="gpr-lista">${P.inds.length ? `<h4>No gráfico</h4>${P.inds.map((x) => `<div class="gpr-li"><span>${E(I().titulo(x.i, x.p))}</span><button type="button" data-gpr-cfg="${x.id}" aria-label="Ajustar ${E(C[x.i].nome)}">${ico(IC.eng, 18)}</button><button type="button" data-gpr-tira="${x.id}" aria-label="Tirar ${E(C[x.i].nome)}">${ico(IC.x, 18)}</button></div>`).join('')}` : ''}${gr.map((g) => `<h4 data-g>${g}</h4>${Object.entries(C).filter(([, c]) => c.grupo === g).map(([k, c]) => { const m = c.volume && !temV ? 'sem volume neste ativo' : c.intradia && !intra(P.tf) ? 'só no intradiário' : c.diario && intra(P.tf) ? 'só do diário para cima' : ''; return `<button type="button" class="gpr-add" data-gpr-add="${k}" ${m ? 'disabled' : ''}>${E(c.nome)}${m ? `<small>${m}</small>` : ''}</button>`; }).join('')}`).join('')}</div>`);
      const semAc = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      s.addEventListener('input', (e) => { if (!e.target.matches('.gpr-busca')) return; const k = semAc(e.target.value); s.querySelectorAll('.gpr-add').forEach((b) => { b.hidden = !semAc(b.textContent).includes(k); }); s.querySelectorAll('[data-g]').forEach((h) => { let z = h.nextElementSibling, v = false; while (z?.matches('.gpr-add')) { v ||= !z.hidden; z = z.nextElementSibling; } h.hidden = !v; }); });
      s.addEventListener('click', (e) => { const a = e.target.closest('[data-gpr-add]'), c = e.target.closest('[data-gpr-cfg]'), t = e.target.closest('[data-gpr-tira]'); if (a) { if (P.inds.length >= 20) return fechaFolha(), dica('Limite de 20 indicadores por gráfico.'); const n = { id: novoId(), i: a.dataset.gprAdd, p: I().padrao(a.dataset.gprAdd), S: [] }; if (n.i === 'media') { const k = P.inds.filter((x) => x.i === 'media').length; n.S = [{ cor: CORES[k % 6] }]; } P.inds.push(n); guarda(); fechaFolha(); indicadores(); } else if (c) cfgInd(P.inds.find((x) => x.id === c.dataset.gprCfg)); else if (t) { tira(t.dataset.gprTira); telaInd(); } });
    }
    const tira = (id) => { P.inds = P.inds.filter((x) => x.id !== id); guarda(); indicadores(); };
    function cfgInd(x) {
      if (!x) return; const C = I().CATALOGO[x.i];
      const s = folha(C.nome, C.p.map((f) => `<label>${E(f.nome)}${f.op ? `<select data-gpr-par="${f.n}">${Object.entries(f.op).map(([k, n]) => `<option value="${k}" ${x.p[f.n] === k ? 'selected' : ''}>${E(n)}</option>`).join('')}</select>` : `<input type="text" inputmode="decimal" data-gpr-par="${f.n}" value="${String(x.p[f.n]).replace('.', ',')}">`}</label>`).join('') + C.S.map((z, i) => `<div class="gpr-bl" data-gpr-s="${i}"><b>${E(z.nome)}</b>${z.barras ? '' : campoCor('Cor de ' + z.nome, x.S[i]?.cor || z.cor) + campoLarg(x.S[i]?.larg || 1)}<label class="gpr-ck"><input type="checkbox" data-gpr-vis ${x.S[i]?.off ? '' : 'checked'}>Mostrar</label></div>`).join('') + '<button type="button" class="gpr-pad" data-gpr-pad>Voltar ao padrão</button>');
      const S = (i) => (x.S[i] ||= {}), muda = () => { guarda(); indicadores(); };
      s.addEventListener('change', (e) => { const t = e.target; if (t.dataset.gprPar) { x.p = I().limpa(x.i, { ...x.p, [t.dataset.gprPar]: t.value }); t.value = t.tagName === 'SELECT' ? x.p[t.dataset.gprPar] : String(x.p[t.dataset.gprPar]).replace('.', ','); muda(); } else if (t.matches('[data-gpr-vis]')) { S(+t.closest('[data-gpr-s]').dataset.gprS).off = !t.checked; muda(); } });
      s.addEventListener('click', (e) => { const b = e.target.closest('[data-gpr-cor],[data-gpr-larg]'); if (b) { const o = S(+b.closest('[data-gpr-s]').dataset.gprS); if (b.dataset.gprCor) o.cor = b.dataset.gprCor; else o.larg = +b.dataset.gprLarg; b.parentElement.querySelectorAll('button').forEach((z) => z.setAttribute('aria-pressed', String(z === b))); muda(); } if (e.target.closest('[data-gpr-pad]')) { x.p = I().padrao(x.i); x.S = []; muda(); cfgInd(x); } });
    }
    function telaTipo() { const s = folha('Tipo de gráfico', Object.entries(VELA).map(([k, n]) => `<button type="button" class="gpr-add" data-gpr-tipo="${k}" aria-pressed="${P.tipo === k}">${n}</button>`).join('')); s.addEventListener('click', (e) => { const b = e.target.closest('[data-gpr-tipo]'); if (!b) return; P.tipo = b.dataset.gprTipo; guarda(); fechaFolha(); serie(); }); }
    function telaDes() { const s = folha('Estudos', `<div class="gpr-grade">${Object.entries(T).map(([k, v]) => `<button type="button" data-gpr-tool="${k}">${ico(v[2], 22)}<span>${E(v[0])}</span></button>`).join('')}</div>${G.des.length ? `<button type="button" class="gpr-pad" data-gpr-limpa>Apagar os ${G.des.length} estudos deste ativo</button>` : ''}`); s.addEventListener('click', (e) => { const b = e.target.closest('[data-gpr-tool]'); if (b) { e.stopPropagation(); fechaFolha(); comecar(b.dataset.gprTool); } else if (e.target.closest('[data-gpr-limpa]')) { fechaFolha(); limpaTudo(); } }); }
    function limpaTudo() { if (!G.des.length || !w.confirm(`Apagar os ${G.des.length} estudos de ${simb(sym)}? Dá para desfazer enquanto o gráfico estiver aberto.`)) return; foto(); G.des = []; G.sel = null; guardaDes(); redes(); }
    /* ----- séries ----- */
    let LW = null; const HOJE = () => Math.floor(Date.now() / 1000) - SP;
    function dadosVela(L) { return P.tipo === 'linha' || P.tipo === 'area' ? L.map((x) => ({ time: x.t, value: x.c })) : L.map((x) => ({ time: x.t, open: x.o, high: x.h, low: x.l, close: x.c })); }
    const visto = () => (P.tipo === 'heikin' ? I().heikin(G.L) : G.L);
    function serie() {
      const c = G.chart; if (!c) return; const v = c.timeScale().getVisibleLogicalRange(); if (G.ser) { try { G.ser.detachPrimitive(prim); } catch {} c.removeSeries(G.ser); }
      const cs = casas(G.L.at(-1)?.c || 1), pf = { priceFormat: { type: 'custom', minMove: 10 ** -cs, formatter: (p) => N(p, cs) }, priceLineWidth: 1, priceLineStyle: 1 };
      G.ser = P.tipo === 'linha' ? c.addSeries(LW.LineSeries, { ...pf, color: '#2962FF', lineWidth: 2 }) : P.tipo === 'area' ? c.addSeries(LW.AreaSeries, { ...pf, lineColor: '#2962FF', topColor: 'rgba(41,98,255,.28)', bottomColor: 'rgba(41,98,255,0)', lineWidth: 2 }) : P.tipo === 'barras' ? c.addSeries(LW.BarSeries, { ...pf, upColor: pal.up, downColor: pal.dn, thinBars: false }) : c.addSeries(LW.CandlestickSeries, { ...pf, upColor: P.tipo === 'vazada' ? 'rgba(0,0,0,0)' : pal.up, downColor: pal.dn, borderVisible: true, borderUpColor: pal.up, borderDownColor: pal.dn, wickUpColor: pal.up, wickDownColor: pal.dn });
      G.ser.setData(dadosVela(visto())); G.ser.attachPrimitive(prim); try { G.ser.setSeriesOrder(50); } catch {} escala(); if (G.setas) marcas(G.setas); if (v) c.timeScale().setVisibleLogicalRange(v); q('[data-gpr="tipo"]').textContent = VELA[P.tipo]; legenda();
    }
    const ctx = () => ({ dia: (t) => diaU(t) });
    function vale(x) { const C = I().CATALOGO[x.i]; return !(C.volume && !G.L.some((z) => z.v > 0)) && !(C.intradia && !intra(P.tf)) && !(C.diario && intra(P.tf)); }
    function indicadores() {
      const c = G.chart; if (!c) return; const v = c.timeScale().getVisibleLogicalRange(); for (const x of G.inds) for (const s of x.s) try { c.removeSeries(s); } catch {} G.inds = []; let pane = 1; const setas = [];
      for (const x of P.inds) { const C = I().CATALOGO[x.i]; if (!vale(x)) { G.inds.push({ x, s: [], v: [], fora: true }); continue; } const V = I().calcular(x.i, G.L, x.p, ctx()), baixo = C.tela === 'baixo', pn = baixo && !x.off ? pane++ : 0, item = { x, s: [], v: V, pane: pn }; G.inds.push(item); if (x.off) continue;
        C.S.forEach((z, i) => { const o = x.S[i] || {}; if (o.off) return; const cor = o.cor || z.cor, com = { priceLineVisible: false, lastValueVisible: baixo && !z.barras, crosshairMarkerVisible: false, priceFormat: { type: 'custom', minMove: 0.0001, formatter: (p) => (C.volume && x.i !== 'mfi' && x.i !== 'cmf' ? curto(p) : N(p, C.tela === 'preco' ? undefined : Math.abs(p) >= 1000 ? 0 : 2)) } }; let s;
          if (z.barras) s = c.addSeries(LW.HistogramSeries, { ...com, ...(C.tela === 'volume' ? { priceScaleId: 'vol' } : {}) }, pn); else s = c.addSeries(LW.LineSeries, { ...com, color: cor, lineWidth: o.larg || 1, lineType: z.degrau ? 1 : 0, lineStyle: z.tracejado ? 2 : 0, lineVisible: !z.pontos, pointMarkersVisible: !!z.pontos, pointMarkersRadius: z.pontos ? 1.6 : undefined, ...(C.tela === 'volume' ? { priceScaleId: 'vol' } : {}) }, pn);
          s.setData(V[i].map((a, k) => { const t = G.times[k]; if (!ok(a)) return { time: t }; if (!z.barras) return { time: t, value: a }; const sb = z.barras === 'vela' ? G.L[k].c >= G.L[k].o : a >= 0, forte = z.barras === 'vela' || !ok(V[i][k - 1]) || (a >= 0 ? a >= V[i][k - 1] : a <= V[i][k - 1]); return { time: t, value: a, color: alfa(sb ? pal.up : pal.dn, z.barras === 'vela' ? 0.5 : forte ? 0.95 : 0.45) }; })); item.s.push(s);
          if (!i) for (const n of C.niveis || []) s.createPriceLine({ price: n, color: pal.mut, lineWidth: 1, lineStyle: 2, axisLabelVisible: false }); });
        if (C.setas) setas.push(...C.setas(V)); }
      marcas(setas);
      try { c.priceScale('vol').applyOptions({ scaleMargins: { top: 0.8, bottom: 0 }, visible: false }); } catch {}
      const ps = c.panes(); ps.forEach((p, i) => { try { p.setStretchFactor(i ? 1 : Math.max(3, ps.length)); } catch {} }); if (v) c.timeScale().setVisibleLogicalRange(v); legenda();
      // A altura de cada painel só existe depois que o gráfico se desenha: sem isto os nomes ficavam empilhados (v1717).
      w.requestAnimationFrame(() => w.requestAnimationFrame(() => { if (!G.fim) legenda(); }));
    }
    /** Setas de compra e venda sobre as velas (virada do momento). */
    function marcas(L) { const m = L.map((x) => ({ time: G.times[x.i], position: x.s > 0 ? 'belowBar' : 'aboveBar', shape: x.s > 0 ? 'arrowUp' : 'arrowDown', color: x.s > 0 ? pal.up : pal.dn, size: 1 })); G.setas = L; try { if (G.mk && G.mkS === G.ser) G.mk.setMarkers(m); else { G.mk = LW.createSeriesMarkers(G.ser, m); G.mkS = G.ser; } } catch {} }
    function legenda() {
      const e = q('.gpr-legs'); if (!e || !G.L.length) return; const k = G.mira ?? G.L.length - 1, x = G.L[k], a = G.L[k - 1]; if (!x) return; const va = a ? (x.c / a.c - 1) * 100 : null, cl = va == null ? '' : va >= 0 ? 'g' : 'r', dt = new Date(x.t * 1000), dd = dt.toLocaleDateString('pt-BR', { timeZone: 'UTC', day: '2-digit', month: 'short', year: '2-digit' }) + (intra(P.tf) ? ' ' + dt.toLocaleTimeString('pt-BR', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit' }) : '');
      const alt = []; let y = 0; for (const p of G.chart.panes()) { alt.push(y); y += p.getHeight() + 1; } const v = (n, z, c) => `<span>${n} <b class="${c || ''}">${z}</b></span>`;
      const lin = (o) => { const C = I().CATALOGO[o.x.i], C2 = (n, i) => o.x.S[i]?.cor || n.cor; return `<div class="gpr-il${o.x.off ? ' off' : ''}" data-id="${o.x.id}"><span>${E(I().titulo(o.x.i, o.x.p))}</span>${o.fora ? '<em>não se aplica aqui</em>' : o.x.off ? '' : C.S.map((s, i) => (o.x.S[i]?.off ? '' : `<b style="color:${s.barras ? 'inherit' : C2(s, i)}">${ok(o.v[i]?.[k]) ? (C.volume && !/^(mfi|cmf|vwap)$/.test(o.x.i) ? curto(o.v[i][k]) : N(o.v[i][k], C.tela === 'preco' ? undefined : 2)) : '—'}</b>`)).join('')}<button type="button" data-gpr-olho="${o.x.id}" aria-label="${o.x.off ? 'Mostrar' : 'Esconder'} ${E(C.nome)}">${ico(IC.olho, 15)}</button><button type="button" data-gpr-cfg="${o.x.id}" aria-label="Ajustar ${E(C.nome)}">${ico(IC.eng, 15)}</button><button type="button" data-gpr-tira="${o.x.id}" aria-label="Tirar ${E(C.nome)}">${ico(IC.x, 15)}</button></div>`; };
      const h = `<div class="gpr-leg" style="top:4px"><div class="gpr-oh"><span>${dd}</span>${v('A', N(x.o), cl)}${v('Máx', N(x.h), cl)}${v('Mín', N(x.l), cl)}${v('F', N(x.c), cl)}${va == null ? '' : `<b class="${cl}">${va >= 0 ? '+' : '−'}${N(Math.abs(va), 2)}%</b>`}</div>${P.dobra ? '' : G.inds.filter((o) => !o.pane).map(lin).join('')}${G.inds.some((o) => !o.pane) ? `<button type="button" class="gpr-dobra" data-gpr="dobra" aria-expanded="${!P.dobra}" aria-label="${P.dobra ? 'Mostrar' : 'Esconder'} a lista de indicadores">${P.dobra ? '▾ ' + G.inds.filter((o) => !o.pane).length : '▴'}</button>` : ''}</div>` + G.inds.filter((o) => o.pane).map((o) => `<div class="gpr-leg" style="top:${alt[o.pane] + 3}px">${lin(o)}</div>`).join('');
      if (e.__h !== h) { e.__h = h; e.innerHTML = h; }
    }
    function escala() { const e = G.chart.priceScale('right'); e.applyOptions({ mode: P.escala === 'log' ? 1 : P.escala === 'pct' ? 2 : 0 }); raiz.querySelectorAll('[data-gpr-esc]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.gprEsc === 'auto' ? !!e.options().autoScale : b.dataset.gprEsc === P.escala))); }
    function tfs() { q('.gpr-tfs').innerHTML = Object.keys(TF).map((k) => `<button type="button" data-gpr-tf="${k}" aria-pressed="${P.tf === k}" aria-label="${NOME_TF[k]}">${TF[k][0]}</button>`).join(''); q('[data-gpr="ima"]').setAttribute('aria-pressed', String(P.ima)); }
    /** Período na tela: conta os dias a partir da última vela. */
    function faixa(n) { const f = FAIXA.find((x) => x[0] === n); if (!f) return; const vai = () => { const u = G.times.at(-1), ini = n === 'Ano' ? Date.UTC(new Date(u * 1000).getUTCFullYear(), 0, 1) / 1000 : n === '1D' || n === '5D' ? [...new Set(G.times.map(diaU))].slice(-f[1])[0] : u - f[1] * 86400; let i = G.times.findIndex((t) => t >= ini); if (i < 0) i = 0; G.chart.timeScale().setVisibleLogicalRange({ from: i - 0.5, to: G.times.length + 3 }); G.chart.priceScale('right').applyOptions({ autoScale: true }); escala(); }; if (P.tf !== f[2]) { P.tf = f[2]; guarda(); carregar(vai); } else vai(); }
    function criar(L) {
      LW = L; const el = q('.gpr-tela'); G.chart = L.createChart(el, { autoSize: true, layout: { background: { type: 'solid', color: pal.bg }, textColor: pal.tx, fontSize: 12, fontFamily: '-apple-system,BlinkMacSystemFont,"Trebuchet MS",Roboto,Ubuntu,sans-serif', attributionLogo: true, panes: { separatorColor: pal.bd, separatorHoverColor: alfa('#2962FF', 0.2), enableResize: true } }, grid: { vertLines: { color: pal.gr }, horzLines: { color: pal.gr } }, crosshair: { mode: 0, vertLine: { color: pal.cx, style: 3, labelBackgroundColor: pal.et }, horzLine: { color: pal.cx, style: 3, labelBackgroundColor: pal.et } },
        rightPriceScale: { borderColor: pal.bd, scaleMargins: { top: 0.1, bottom: 0.08 }, minimumWidth: 56 }, timeScale: { borderColor: pal.bd, barSpacing: 6, minBarSpacing: 0.3, rightOffset: 10, timeVisible: true, secondsVisible: false }, localization: { locale: 'pt-BR', timeFormatter: (t) => { const x = new Date(t * 1000), o = { timeZone: 'UTC' }; return x.toLocaleDateString('pt-BR', { ...o, weekday: 'short', day: '2-digit', month: 'short', year: '2-digit' }).replace(/\./g, '') + (intra(P.tf) ? '  ' + x.toLocaleTimeString('pt-BR', { ...o, hour: '2-digit', minute: '2-digit' }) : ''); } }, ...rola });
      G.chart.subscribeCrosshairMove((m) => { const k = m.logical == null || !m.point ? null : Math.max(0, Math.min(G.L.length - 1, m.logical)); if (k !== G.mira) { G.mira = k; legenda(); } });
      for (const [n, f] of [['pointerdown', desce], ['pointermove', move], ['pointerup', sobe], ['pointercancel', sobe]]) el.addEventListener(n, f, true);
      // Enquanto um estudo é desenhado ou arrastado, o gráfico não rola junto.
      for (const n of ['touchstart', 'touchmove', 'mousedown']) el.addEventListener(n, (e) => { if (G.tool || arr) { e.stopPropagation(); if (e.cancelable && n !== 'mousedown') e.preventDefault(); } }, { capture: true, passive: false });
      if (w.ResizeObserver) { G.ro = new w.ResizeObserver(() => legenda()); G.ro.observe(el); }
    }
    async function carregar(depois) {
      tfs(); ctrl?.abort(); const c = (ctrl = new AbortController()), tf = P.tf, ms = q('.gpr-msg'); ms.hidden = !!G.L.length; ms.textContent = 'Carregando velas…';
      try { const [L, j] = await Promise.all([lib(), buscar(sym, tf, c.signal, info.market)]); if (G.fim || c.signal.aborted) return; const V = preparar(j.candles, tf); if (V.length < 2) throw Error('Sem velas neste tempo gráfico. Escolha outro.');
        G.j = j; G.setas = null; G.L = V; G.times = V.map((x) => x.t); G.mira = null; ms.hidden = true; if (!G.chart) criar(L); const r = q('.gpr-ref'); r.hidden = !j.proxy; r.innerHTML = j.proxy ? `<b>REFERÊNCIA</b> ${E(j.simbolo || '')}: ${E(j.nota || 'não é o preço do contrato.')}` : '';
        G.chart.applyOptions({ timeScale: { timeVisible: intra(tf) } }); serie(); indicadores(); if (depois) depois(); else { const n = V.length, lar = Math.max(40, Math.round((q('.gpr-tela').clientWidth - 66) / 6) - 10); G.chart.timeScale().setVisibleLogicalRange({ from: Math.max(-0.5, n - lar), to: n + 9 }); } op.aoMudar?.(V, tf, j); vivo();
      } catch (e) { if (e?.name === 'AbortError' || G.fim) return; ms.hidden = false; ms.innerHTML = `${E(String(e?.message || e).slice(0, 140))}<button type="button" data-gpr="tenta">Tentar de novo</button>`; }
    }
    /** Último preço do app (sem rede própria) na vela aberta. Referência de outro ativo não recebe o preço do contrato. */
    function vivo() {
      if (G.fim) return; if (!raiz.isConnected) { if (++fora > 4) api.destruir(); return; } fora = 0; if (d.hidden) return; if (op.embutido && claro() !== temaIni) return op.refaz?.(); if (!G.L.length) return; const k = simb(sym); let p = null; try { const le = (z) => w.DiarioMarketData?.get?.(z) || w.DiarioPreco?.get?.(z) || null; p = le(k) || (criptos(sym) ? le(k.replace(/USDT$/, '') + 'USDT') : null); } catch {} const u = G.L.at(-1), px = Number(p?.px), e = q('[data-gpr-px]');
      if (px > 0 && e) { const d1 = p.d1 == null || p.d1 === '' ? null : Number(p.d1), h = `<b>${N(px)}</b>${ok(d1) ? ` <i class="${d1 >= 0 ? 'g' : 'r'}">${d1 >= 0 ? '+' : '−'}${N(Math.abs(d1), 2)}%</i>` : ''}`; if (e.__h !== h) { e.__h = h; e.innerHTML = h; } }
      const at = Date.parse(p?.horarioPreco || p?.at || p?.priceAt || '') / 1000 - SP; if (!(px > 0) || G.j?.proxy || !ok(at) || Math.abs(px / u.c - 1) > 0.15) return; const g = TF[P.tf][3], dentro = intra(P.tf) ? at >= u.t && at < u.t + passo() : g ? g(at) === g(u.t) : diaU(at) === u.t; if (!dentro || px === u.c) return;
      u.c = px; u.h = Math.max(u.h, px); u.l = Math.min(u.l, px); try { G.ser.update(dadosVela([visto().at(-1)])[0]); } catch {} if (G.mira == null) legenda(); op.aoMudar?.(G.L, P.tf);
    }
    function clique(ev) {
      const t = ev.target, b = t.closest('button'); if (t.classList.contains('gpr-folha') || t.closest('[data-gpr-x]')) return void fechaFolha(); if (!b || t.closest('.gpr-folha')) return; const D = b.dataset;
      if (D.gprTf) { if (P.tf !== D.gprTf) { P.tf = D.gprTf; guarda(); carregar(); } } else if (D.gprFaixa) faixa(D.gprFaixa); else if (D.gprTool) comecar(G.tool === D.gprTool ? null : D.gprTool); else if (D.gprCfg) cfgInd(P.inds.find((x) => x.id === D.gprCfg)); else if (D.gprTira) tira(D.gprTira); else if (D.gprOlho) { const x = P.inds.find((z) => z.id === D.gprOlho); x.off = !x.off; guarda(); indicadores(); }
      else if (D.gprEsc) { if (!G.chart) return; if (D.gprEsc === 'auto') { const s = G.chart.priceScale('right'); s.applyOptions({ autoScale: !s.options().autoScale }); } else { P.escala = P.escala === D.gprEsc ? 'normal' : D.gprEsc; guarda(); } escala(); }
      else if (D.gprB) { const x = G.des.find((z) => z.id === G.sel); if (!x) return; if (D.gprB === 'aj') ajuste(x); else if (D.gprB === 'apaga') apaga(x.id); else if (D.gprB === 'trava') { foto(); x.trava = !x.trava; guardaDes(); redes(); } else { foto(); const y = { ...JSON.parse(JSON.stringify(x)), id: novoId(), trava: false }; const s = (G.chart.priceScale('right').getVisibleRange?.() || { from: 0, to: 0 }); y.p.forEach((p) => { p.v = +(p.v - (s.to - s.from) * 0.04).toPrecision(9); }); G.des.push(y); G.sel = y.id; guardaDes(); redes(); } }
      else if (D.gpr === 'ind') telaInd(); else if (D.gpr === 'dobra') { P.dobra = !P.dobra; guarda(); legenda(); } else if (D.gpr === 'tipo') telaTipo(); else if (D.gpr === 'des') (G.tool ? comecar(null) : telaDes()); else if (D.gpr === 'limpa') limpaTudo(); else if (D.gpr === 'tenta') carregar(); else if (D.gpr === 'ima') { P.ima = !P.ima; guarda(); tfs(); } else if (D.gpr === 'desfaz') { const h = G.hist.pop(); if (h) { G.des = JSON.parse(h); G.sel = null; guardaDes(); redes(); } else dica('Nada para desfazer.'); } else if (D.gpr === 'fechar') op.fechar(); else if (D.gpr === 'cheia') { guarda(); abrir(info, { setup: op.setup, tf: P.tf, aoFechar: () => op.refaz?.() }); }
    }
    function tecla(e) { if (!raiz.isConnected || (aberto && aberto.s !== raiz)) return; const dig = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || ''); if (e.key === 'Escape') { if (fechaFolha()) e.stopImmediatePropagation(); else if (G.tool || G.sel) { G.sel = null; comecar(null); e.stopImmediatePropagation(); } else if (op.fechar) { op.fechar(); e.stopImmediatePropagation(); } } else if (!dig && (e.key === 'Delete' || e.key === 'Backspace') && G.sel) { e.preventDefault(); apaga(G.sel); } else if (!dig && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); q('[data-gpr="desfaz"]').click(); } }
    raiz.addEventListener('click', clique); w.addEventListener('keydown', tecla, true); trilho(); carregar(); const api = { morto: () => G.fim, tempo(k) { if (TF[k] && P.tf !== k) { P.tf = k; guarda(); carregar(); } }, destruir() { if (G.fim) return; G.fim = true; ctrl?.abort(); w.clearInterval(rel); w.clearTimeout(G.td); w.removeEventListener('keydown', tecla, true); raiz.removeEventListener('click', clique); host?.remove(); G.ro?.disconnect(); try { G.chart?.remove(); } catch {} raiz.innerHTML = ''; }, _G: G, _P: P, _x: xDe, _y: (v) => yDe(v) }; rel = w.setInterval(vivo, 2000); return api;
  }
  /* ---------- dentro da ficha e do Técnico ---------- */
  const embs = new Map();
  /** Põe o gráfico no lugar pedido. A tela que se redesenha recebe o MESMO gráfico de volta: não pisca, não baixa de novo e não perde o zoom. */
  function embutir(lugar, info, op = {}) {
    if (!lugar || !info?.sym || !I()) return null; const k = (op.setup || '') + '|' + simb(info.sym); let e = embs.get(k);
    if (e && !e.g.morto()) { if (e.el.parentNode !== lugar) { lugar.textContent = ''; lugar.appendChild(e.el); } e.op.aoMudar = op.aoMudar; if (e.g._G.L.length) op.aoMudar?.(e.g._G.L, e.g._P.tf, e.g._G.j); return e.g; }
    for (const [q, x] of embs) if (x.g.morto()) embs.delete(q);
    const el = d.createElement('div'); el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Gráfico de ' + (info.nome || simb(info.sym))); el.setAttribute('data-noclaro', ''); lugar.textContent = ''; lugar.appendChild(el);
    e = { el, op: { ...op, embutido: true } }; e.op.refaz = () => { if (e.g.morto()) return; const tf = e.g._P.tf; e.g.destruir(); e.g = montar(el, info, { ...e.op, tf: LS.le(chavePref(op.setup), {}).tf || tf, aoMudar: (...a) => e.op.aoMudar?.(...a) }); }; e.g = montar(el, info, { ...e.op, aoMudar: (...a) => e.op.aoMudar?.(...a) }); embs.set(k, e); return e.g;
  }
  /* ---------- tela cheia ---------- */
  let aberto = null;
  function abrir(info, op = {}) {
    if (!d || !info?.sym || !I()) return false; fechar(); const s = d.createElement('section'), foco = d.activeElement; s.id = 'gp1715'; s.setAttribute('role', 'dialog'); s.setAttribute('aria-modal', 'true'); s.setAttribute('aria-label', 'Gráfico de ' + (info.nome || simb(info.sym))); s.setAttribute('data-noclaro', ''); d.body.appendChild(s); d.body.classList.add('gp1715-on');
    aberto = { s, foco, g: montar(s, info, { minimiza: op.minimiza, rodape: op.rodape, setup: op.setup, tf: op.tf, fechar: () => { fechar(); op.aoFechar?.(); } }) }; s.querySelector('[data-gpr="fechar"]')?.focus({ preventScroll: true }); return true;
  }
  function fechar() { if (!aberto) return; const a = aberto; aberto = null; a.g.destruir(); a.s.remove(); d.body.classList.remove('gp1715-on'); try { a.foco?.isConnected && a.foco.focus({ preventScroll: true }); } catch {} }
  if (d) d.addEventListener('click', (e) => { const b = e.target.closest?.('[data-abrir-grafico]'); if (!b) return; e.preventDefault(); e.stopPropagation(); abrir({ sym: b.dataset.abrirGrafico, nome: b.dataset.nome || '' }); });
  return Object.freeze({ VERSAO: 1715, montar, embutir, abrir, fechar, preparar, niveisFib, lerNiveis, conta, limpaDes, TF, T, get aberto() { return aberto?.g || null; } });
});
;
/* === src/shared/grafico-rapido-v1278.js === */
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
;
/* === src/shared/mesas-v1300.js === */
/* v1300 — Mesas e Mapa do app (Fase 1).
 * Índice único das ferramentas que JÁ existem no app, agrupadas por mesa (Ações, Opções, Futuros,
 * Notícias & Macro, Cripto) e pelo momento do dia (antes da abertura, no pregão, depois do fechamento).
 * Não muda layout nem tira nada do lugar: aparece dentro da busca global (lupa do topo / Ctrl+K)
 * e cada item abre a tela original pelo roteador do app. Sem rede, sem timers, sem gravação.
 */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioMesas = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
'use strict';

const MESAS = Object.freeze([
  ['acoes', 'Ações'],
  ['opcoes', 'Opções'],
  ['futuros', 'Futuros e day trade'],
  ['macro', 'Notícias, agenda e macro'],
  ['cripto', 'Cripto'],
]);
const MOMENTOS = Object.freeze({ antes: 'Antes da abertura', durante: 'No pregão', depois: 'Depois do fechamento', qualquer: 'A qualquer hora' });

/* Cada ferramenta: [id, mesa, momento, nome, descrição, palavras-chave, destino].
 * Destino: rota do roteador (DiarioRotas) + opcional: clique num seletor da tela, sub-aba das Carteiras
 * (localStorage diario-teses-subtab-v1083) ou botão pelo texto. */
const T = (id, mesa, momento, nome, desc, chaves, destino) => Object.freeze({ id, mesa, momento, nome, desc, chaves, destino: Object.freeze(destino) });
const CATALOGO = Object.freeze([
  // Ações
  T('acoes-rankings', 'acoes', 'antes', 'Rankings de ações, FIIs e ETFs', 'Brasil e EUA com nota fundamentalista', 'ranking screener acoes fiis etfs fundamentos', { rota: 'analises', clique: '[data-an-sub="rankpro"]' }),
  T('acoes-radar', 'acoes', 'antes', 'Radar e distorções', 'Dispersão visual e ativos fora do padrão', 'radar distorcao dispersao', { rota: 'analises', clique: '[data-an-sub="radar"]' }),
  T('acoes-tecnico', 'acoes', 'antes', 'Técnico Brasil', 'Varredura com nota, gatilho, stop, alvo e retorno sobre o risco', 'tecnico screener sinais pullback rompimento nota setup', { rota: 'analises', clique: '[data-an-sub="tecnico-br"]' }),
  T('acoes-tecnico-eua', 'acoes', 'antes', 'Técnico EUA e cripto', 'A mesma varredura para EUA e cripto', 'tecnico eua stocks cripto', { rota: 'analises', clique: '[data-an-sub="tecnico-world"]' }),
  T('acoes-cotacoes', 'acoes', 'durante', 'Cotações e Panorama do mercado', 'Monitor de cotações; toque no ativo abre a ficha', 'cotacoes monitor panorama ibov b3 ficha ativo', { rota: 'mercado:cq' }),
  T('acoes-panorama-img', 'acoes', 'qualquer', 'Gerar imagem do Panorama', 'A imagem do Panorama do Mercado para compartilhar', 'imagem png panorama compartilhar print', { rota: 'mercado:cq', clique: '[data-imgger="1"]' }),
  T('acoes-indices', 'acoes', 'durante', 'Índices B3: quem move os pontos', 'Contribuição de cada ação em pontos e amplitude por índice (Ibov, Small, Financeiro…)', 'contribuicao pontos ibov ibovespa indice amplitude altas baixas smll ifnc idiv termometro', { rota: 'mercado:cq', rolar: '#ib1301' }),
  T('acoes-ls', 'acoes', 'durante', 'Long & Short', 'Pares, razão, z-score e regras da operação', 'long short pares par razao', { rota: 'mercado:ls' }),
  T('acoes-swing', 'acoes', 'durante', 'Swing Trade (mesa)', 'Sinais do Técnico, setups armados e posições', 'swing trade setups sinais armar', { rota: 'analises', clique: '[data-an-sub="teses"]', sub: 'tec' }),
  T('acoes-carteira-br', 'acoes', 'depois', 'Carteira BR', 'Ações da carteira com teses e acompanhamento', 'carteira acoes br teses mensal', { rota: 'analises', clique: '[data-an-sub="teses"]', sub: 'mensal' }),
  T('acoes-conselho', 'acoes', 'depois', 'O Conselho', 'Graham, Livermore, Munger, Markowitz, Schwartz e Dow', 'conselho graham livermore munger dossie empresa', { rota: 'analises', clique: '[data-an-sub="pesquisa"]' }),
  T('acoes-patrimonio', 'acoes', 'depois', 'Patrimônio e carteiras', 'Visão geral, renda fixa, EUA, FIIs, ETFs', 'patrimonio carteiras renda fixa visao geral rebalanceamento', { rota: 'analises', clique: '[data-an-sub="teses"]', sub: 'geral' }),
  // Opções
  T('opcoes-grade', 'opcoes', 'durante', 'Grade de opções ao vivo', 'Grade do Profit com IV Rank e vencimentos', 'opcoes grade profit iv rank volatilidade strike', { rota: 'analises', clique: '[data-an-sub="opcoes"]' }),
  T('opcoes-travas', 'opcoes', 'antes', 'Travas e carteira de opções', 'Radar de travas e as sugeridas pelos sinais do Técnico', 'travas trava alta baixa carteira opcoes radar', { rota: 'analises', clique: '[data-an-sub="teses"]', sub: 'opcoes' }),
  T('opcoes-fluxo-ewz', 'opcoes', 'durante', 'Fluxo de opções do EWZ', 'Calls × puts e prêmio negociado no EWZ', 'fluxo opcoes ewz calls puts', { rota: 'mercado:fl' }),
  T('opcoes-operacoes', 'opcoes', 'depois', 'Minhas operações de opções', 'Posições abertas, vencimentos e resultado', 'operacoes opcoes posicoes vencimento resultado', { rota: 'opc' }),
  // Futuros e day trade
  T('fut-termometro', 'futuros', 'antes', 'Termômetro de abertura WIN e WDO', 'Abertura teórica pelos mercados de fora', 'termometro abertura win wdo indice dolar teorica', { rota: 'home' }),
  T('fut-justo', 'futuros', 'antes', 'Preço justo do WIN', 'Cash and carry: Ibovespa à vista × DI até o vencimento, contra o preço do contrato', 'preco justo win ind cash carry carrego vencimento di ibovespa a vista agio desagio', { rota: 'mercado:cq', ficha: 'WIN' }),
  T('fut-preparo', 'futuros', 'antes', 'Preparo do pregão e checklist', 'Plano do dia, limites e "Posso operar agora?"', 'preparo checklist plano limites posso operar rotina', { rota: 'dia' }),
  T('fut-terminal', 'futuros', 'durante', 'Terminal', 'Gráfico avançado, comandos e contexto do ativo', 'terminal grafico comandos win wdo', { rota: 'term' }),
  T('fut-daytrade', 'futuros', 'durante', 'Day trade B3', 'Registrar e acompanhar as operações do dia', 'day trade operacoes registrar win wdo', { rota: 'ops' }),
  T('fut-posicao', 'futuros', 'durante', 'Tamanho de posição pelo risco', 'Contratos pelo risco em R$, parcial e risco zero', 'calculadora posicao risco contratos parcial', { rota: 'ops' }) /* v1478: a calculadora fica em Trades (antes abria Desempenho) */,
  T('fut-importar', 'futuros', 'depois', 'Importar do Profit', 'Subir o relatório de operações', 'importar profit csv relatorio', { rota: 'import' }),
  T('fut-desempenho', 'futuros', 'depois', 'Desempenho e revisão', 'Estatísticas, curva de capital e revisão', 'desempenho estatisticas revisao curva capital', { rota: 'stats' }),
  // Notícias, agenda e macro
  T('macro-noticias', 'macro', 'qualquer', 'Notícias, Jornal e Revista', 'Mesa de notícias, Bom Dia, Jornal do Pregão, Fechamento e Revista de fim de semana', 'noticias jornal revista bom dia fechamento cvm fato relevante', { rota: 'mercado:nt' }),
  T('macro-agenda', 'macro', 'antes', 'Agenda econômica', 'Indicadores, balanços e vencimentos da B3', 'agenda calendario economico balancos vencimentos copom payroll', { rota: 'mercado:ag' }),
  T('macro-juros', 'macro', 'antes', 'Juros e DI', 'Selic, curva de juros e DI futuro', 'juros di selic curva copom', { rota: 'juros' }),
  T('macro-graficos', 'macro', 'qualquer', 'Gráficos TradingView', 'Atalhos para abrir gráficos no TradingView', 'graficos tradingview grafico macro', { rota: 'graf' }),
  T('macro-pulso', 'macro', 'durante', 'Pulso do mercado', 'Leitura do pregão em tempo real', 'pulso sessao leitura', { rota: 'mercado:lab' }),
  // Cripto
  T('cripto-mesa', 'cripto', 'qualquer', 'Cripto ao vivo', 'BTC e ETH, funding, posições em aberto e liquidações', 'cripto btc eth bitcoin funding liquidacoes', { rota: 'mercado:cq', clique: '[data-cqa="cripto"]' }),
]);

const ROTAS_VALIDAS = new Set(['home', 'dia', 'ops', 'analises', 'carteiras', 'opc', 'swing', 'mercado', 'graf', 'term', 'juros', 'stats', 'import', 'imposto', 'estudos', 'conta', 'mais', 'status']);

function semAcento(v) { return String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
function esc(v) { return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

/** Momento do dia pelo relógio de Brasília (§4: antes das 9h, 9h–17h, depois das 17h). */
function momentoAgora(agora = Date.now()) {
  let h = 12, dia = 'Mon';
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', hour: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(new Date(agora)).map((x) => [x.type, x.value]));
    h = +p.hour; dia = p.weekday;
  } catch (e) {}
  if (dia === 'Sat' || dia === 'Sun') return 'antes'; // fim de semana: preparação da semana
  return h < 9 ? 'antes' : h < 17 ? 'durante' : 'depois';
}

function buscar(q, limite = 8) {
  const termos = semAcento(q).trim().split(/\s+/).filter(Boolean);
  if (!termos.length) return [];
  const pont = (t) => {
    const nome = semAcento(t.nome), resto = semAcento(t.desc + ' ' + t.chaves + ' ' + (MESAS.find((m) => m[0] === t.mesa) || [])[1]);
    let s = 0;
    for (const x of termos) { if (nome.includes(x)) s += 3; else if (resto.includes(x)) s += 1; else return 0; }
    return s;
  };
  return CATALOGO.map((t) => [t, pont(t)]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, limite).map((x) => x[0]);
}

/** Ferramentas da hora (momento atual + "a qualquer hora"), uma por mesa primeiro. */
function agora(m = momentoAgora(), limite = 6) {
  const daHora = CATALOGO.filter((t) => t.momento === m);
  const ordem = [];
  for (const [mesa] of MESAS) { const t = daHora.find((x) => x.mesa === mesa); if (t) ordem.push(t); }
  for (const t of daHora) if (!ordem.includes(t)) ordem.push(t);
  return ordem.slice(0, limite);
}

const botao = (t) => '<button type="button" class="b-it" data-b949-tipo="mesa" data-b949-go="' + esc(t.id) + '"><b>' + esc(t.nome) + '</b><small>' + esc(t.desc) + '</small></button>';

/** HTML para a busca global: sem texto = Mapa do app (agora + mesas); com texto = ferramentas encontradas. */
function htmlBusca(q, opts = {}) {
  const termo = String(q ?? '').trim();
  if (termo) {
    const achou = buscar(termo, opts.limite || 6);
    return achou.length ? '<div class="b-grp">Ferramentas das mesas</div>' + achou.map(botao).join('') : '';
  }
  const m = opts.momento || momentoAgora(opts.agora);
  let h = '<div class="b-grp">Agora · ' + esc(MOMENTOS[m]) + '</div>' + agora(m).map(botao).join('');
  for (const [mesa, nome] of MESAS) {
    const itens = CATALOGO.filter((t) => t.mesa === mesa);
    h += '<details class="b-mesa"><summary class="b-grp">Mesa · ' + esc(nome) + ' <small>(' + itens.length + ')</small></summary>' +
      ['antes', 'durante', 'depois', 'qualquer'].map((mo) => {
        const l = itens.filter((t) => t.momento === mo);
        return l.length ? '<p class="b-mom">' + esc(MOMENTOS[mo]) + '</p>' + l.map(botao).join('') : '';
      }).join('') + '</details>';
  }
  return h;
}

/** Abre a ferramenta pela rota original. Executa o clique de sub-aba logo após o render síncrono. */
function abrir(id, env = root) {
  const t = CATALOGO.find((x) => x.id === id);
  if (!t) return false;
  const d = env.document, x = t.destino;
  try {
    if (x.sub) env.localStorage?.setItem('diario-teses-subtab-v1083', JSON.stringify(x.sub));
  } catch (e) {}
  try {
    if (env.DiarioRotas?.navigate) env.DiarioRotas.navigate(x.rota);
    else if (typeof env.irPara === 'function') env.irPara(String(x.rota).split(':')[0]);
  } catch (e) { return false; }
  /* v1478: a troca de tela usa startViewTransition, então a tela nova ainda não existe logo após navegar.
     O clique de sub-aba e a rolagem esperam a tela aparecer (algumas tentativas curtas, sem polling contínuo). */
  const acha = (sel) => d && (d.querySelector('#app:not(.v503-fantasma) ' + sel) || d.querySelector(sel));
  let clicou = !x.clique, rolou = !x.rolar;
  const tenta = () => {
    if (!clicou) {
      const alvo = acha(x.clique);
      if (alvo) {
        clicou = true;
        if (!alvo.classList.contains('selected') && !alvo.classList.contains('on')) alvo.click();
        else if (x.clique.includes('imgger')) alvo.click();
      }
    }
    if (!rolou) {
      const alvo = acha(x.rolar);
      if (alvo) { rolou = true; try { alvo.scrollIntoView?.({ block: 'start' }); } catch (e) {} }
    }
    return clicou && rolou;
  };
  if (!tenta() && d) {
    const st = env.setTimeout ? env.setTimeout.bind(env) : setTimeout;
    [60, 160, 320, 600, 1000, 1600].forEach((ms) => st(() => { if (!(clicou && rolou)) tenta(); }, ms));
  }
  if (x.ficha) { try { env.DiarioFicha?.abrir?.(x.ficha); } catch (e) {} } // v1302: abre a ficha do ativo por cima da tela
  return true;
}

return Object.freeze({ versao: 1300, MESAS, MOMENTOS, CATALOGO, ROTAS_VALIDAS, momentoAgora, buscar, agora, htmlBusca, abrir });
});
;
/* === src/shared/indices-b3-v1301.js === */
/* v1301 — Índices B3: contribuição de cada ação em pontos e amplitude por índice (Mercado › Cotações e Pulso).
 * Composição: carteira teórica oficial da B3 servida pela borda (Cloudflare /v1/indices-b3, cache de 6 h; aqui mais 12 h no aparelho).
 * Cotações: Profit aberto primeiro; senão /v1/cotacoes-ativos (TradingView, Yahoo) e /v1/adrs de reserva. Conta exata da B3, feita no aparelho:
 *   nível = Σ(quantidade teórica × preço) ÷ redutor  →  pontos da ação = quantidade × (preço − fechamento anterior) ÷ redutor.
 * Sem Supabase, sem timers: um pedido ao abrir a aba e outro só pelo botão Atualizar (mínimo 1 min). Sair da aba cancela o pedido.
 * v1472: preço de cada ação na ordem Profit (aberto e fresco, ≤3 min, sem rede) → TradingView → Yahoo (/v1/cotacoes-ativos,
 * com /v1/adrs de reserva). Com o Profit aberto, a conta se refaz no ciclo da barra de cotações (tape-live), sem pedido novo. */
;(function (w) {
'use strict';

/* ---------- conta pura (também usada nos testes) ---------- */
const LIMIAR_ESTAVEL = 0.005; // variação em % abaixo disso conta como estável

/** carteira {redutor, itens:[[ticker, quantidade, participação%]]} + cotas {TICKER:{px, base}} → leitura do índice. */
function calcIndice(carteira, cotas) {
  if (!carteira || !(carteira.redutor > 0) || !Array.isArray(carteira.itens)) return null;
  const R = carteira.redutor, itens = [], sem = [];
  let soma = 0, somaAnt = 0, cobertura = 0, altas = 0, baixas = 0, estaveis = 0;
  for (const [t, q, part] of carteira.itens) {
    const c = cotas?.[t];
    if (!c || !(c.px > 0) || !(c.base > 0) || !(q > 0)) { sem.push(t); continue; }
    const pts = q * (c.px - c.base) / R, v = (c.px / c.base - 1) * 100;
    soma += q * c.px; somaAnt += q * c.base; cobertura += part || 0;
    if (v > LIMIAR_ESTAVEL) altas++; else if (v < -LIMIAR_ESTAVEL) baixas++; else estaveis++;
    itens.push({ t, q, part: part || 0, px: c.px, base: c.base, v, pts });
  }
  if (!itens.length) return null;
  itens.sort((a, b) => b.pts - a.pts);
  const nivel = soma / R, anterior = somaAnt / R, pts = nivel - anterior;
  const abs = itens.reduce((s, x) => s + Math.abs(x.pts), 0);
  const top3 = [...itens].sort((a, b) => Math.abs(b.pts) - Math.abs(a.pts)).slice(0, 3);
  return {
    nivel, anterior, pts, var: (nivel / anterior - 1) * 100,
    altas, baixas, estaveis, n: itens.length, total: carteira.itens.length, sem,
    cobertura: Math.min(100, cobertura),
    itens,
    pos: itens.filter((x) => x.pts > 0).slice(0, 5),
    neg: itens.filter((x) => x.pts < 0).reverse().slice(0, 5),
    top3, concentracao3: abs > 0 ? top3.reduce((s, x) => s + Math.abs(x.pts), 0) / abs * 100 : null,
  };
}

/** Respostas do /v1/adrs → {TICKER:{px, base, at, estado}} (sem o ".SA"). */
function cotasDeAdrs(respostas) {
  const out = {};
  for (const j of respostas || []) for (const it of j?.itens || []) {
    const t = String(it?.s || '').replace(/\.SA$/, '').toUpperCase();
    const px = Number(it?.px), base = Number(it?.base);
    if (t && px > 0 && base > 0) out[t] = { px, base, at: it?.regular?.at || null, estado: it?.state || it?.phase || '', atraso: it?.atraso !== false };
  }
  return out;
}

/** v1472: resposta do /v1/cotacoes-ativos → {TICKER:{px, base, at, estado, fonte}} (só B3). */
function cotasDeAtivos(j) {
  const out = {};
  for (const [k, q] of Object.entries(j?.itens || {})) {
    if (!/^BR:/.test(k)) continue;
    const t = k.slice(3), px = Number(q?.px), base = Number(q?.ant);
    if (t && px > 0 && base > 0) out[t] = { px, base, at: q?.at || null, estado: q?.modo || '', fonte: q?.fonte === 'Yahoo' ? 'Yahoo' : 'TradingView' };
  }
  return out;
}

const PROFIT_FRESCO = 180e3;
const horaDe = (o) => { const t = Date.parse(o?.at || o?.horarioPreco || o?.priceAt || o?.em || ''); return Number.isFinite(t) ? t : null; };
/** v1472: põe por cima o preço do Profit (aberto e fresco). pf = CQ.pf. Fechamento anterior do Profit; sem ele, o da outra fonte. */
function mesclarProfit(mapa, pf, agora = Date.now()) {
  const out = { ...(mapa || {}) };
  let n = 0;
  for (const [t, p] of Object.entries(pf || {})) {
    if (!/^[A-Z][A-Z0-9]{3}\d{1,2}$/.test(t) || (/^[A-Z][A-Z0-9]{2}[FGHJKMNQUVXZ]\d{2}$/.test(t) && !/11$/.test(t))) continue; // fora: futuros (WINZ26, DI1F27)
    const h = horaDe(p), px = Number(p?.px);
    if (!(px > 0) || !h || h > agora + 60e3 || agora - h >= PROFIT_FRESCO) continue;
    const bp = Number(p?.fechamentoAnterior ?? p?.pc), base = bp > 0 ? bp : out[t]?.base;
    if (!(base > 0)) continue;
    out[t] = { px, base, at: new Date(h).toISOString(), estado: 'regular', fonte: 'Profit' };
    n++;
  }
  return { mapa: out, n };
}

/** Lista única de tickers de todas as carteiras, em lotes de até 40 (limite do /v1/adrs). */
function lotes(indices, tam = 40) {
  const s = [...new Set(Object.values(indices || {}).flatMap((x) => (x?.itens || []).map((i) => i[0])))].sort();
  const out = [];
  for (let i = 0; i < s.length; i += tam) out.push(s.slice(i, i + tam));
  return out;
}

/** v1652: cotas {TICKER:{px, base, at, estado, fonte}} lidas do preço único do app (DiarioPreco), o mesmo das
 *  outras telas. base = fechamento anterior do preço único; sem ele, o da cota que já estava (reserva). */
function cotasDoPrecoUnico(tks, P, reserva) {
  const out = {};
  if (!P || typeof P.get !== 'function') return out;
  for (const t of tks || []) {
    let q = null;
    try { q = P.get(t, 'BR'); } catch (e) { q = null; }
    const px = Number(q?.px);
    if (!(px > 0)) continue;
    let base = Number(q?.ant);
    if (!(base > 0) && Number.isFinite(Number(q?.d1)) && q.d1 !== null) base = px / (1 + Number(q.d1) / 100);
    if (!(base > 0)) base = Number(reserva?.[t]?.base);
    if (!(base > 0)) continue;
    out[t] = { px, base, at: q.at || null, estado: q.fonte === 'Profit' ? 'regular' : '', fonte: q.fonte || 'TradingView' };
  }
  return out;
}

const API = { versao: 1472, calcIndice, cotasDeAdrs, cotasDeAtivos, cotasDoPrecoUnico, mesclarProfit, lotes, LIMIAR_ESTAVEL };
if (typeof module !== 'undefined' && module.exports) module.exports = API;

const d = w.document;
if (!d || !d.addEventListener) { w.DiarioIndicesB3 = Object.freeze(API); return; }

/* ---------- tela ---------- */
const PUB = 'https://diario-trader.lucianosilva43567.workers.dev';
const cqPf = () => { try { return (typeof CQ !== 'undefined' && CQ ? CQ : w.CQ)?.pf || null; } catch (e) { return w.CQ?.pf || null; } };
/** Mapa da rede com o Profit por cima, na hora de desenhar.
 *  v1652: antes, cada ação relê o preço único (DiarioPreco), para o índice usar o mesmo preço das outras telas. */
const mapaAtual = (base) => mesclarProfit({ ...(base || {}), ...cotasDoPrecoUnico(Object.keys(base || {}), w.DiarioPreco, base) }, cqPf());
const ABAS = ['lab']; // v1311: um lugar só (Mercado › Pulso), antes também em Cotações
const LS_CART = 'ib1301.carteiras', LS_SEL = 'ib1301.indice';
const TTL_CART = 12 * 3600e3, TTL_COT = 60e3;
const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const N = (v, c = 2) => (v == null || !isFinite(v) ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }));
const S = (v, c = 2) => (v == null || !isFinite(v) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), c));
const cls = (v) => (v > 0 ? 'g' : v < 0 ? 'r' : '');
const seta = (v) => (v > 0 ? '▲' : v < 0 ? '▼' : '■');
const dataBR = (iso) => (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '—');
const hora = (t) => { try { return new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }); } catch (e) { return ''; } };

let sel = 'IBOV';
try { const s = localStorage.getItem(LS_SEL); if (/^[A-Z]{4}$/.test(s || '')) sel = s; } catch (e) { /* segue */ }
let cart = null;      // {ts, j}
let cot = null;       // {ts, mapa}
let ctrl = null, carregando = false, erro = '', ultimoClique = 0;

function lerCartLocal(permitirVencido) {
  try {
    const c = JSON.parse(localStorage.getItem(LS_CART) || 'null');
    if (c?.j?.indices?.IBOV && (permitirVencido || Date.now() - c.ts < TTL_CART)) return c;
  } catch (e) { /* segue */ }
  return null;
}

async function garantirCarteira(sinal) {
  if (!cart) cart = lerCartLocal(false);
  if (cart) return cart;
  try {
    const r = await fetch(PUB + '/v1/indices-b3', { signal: sinal, credentials: 'omit' });
    const j = await r.json().catch(() => null);
    if (!j?.indices?.IBOV) throw new Error(r.ok ? 'composição inválida' : 'HTTP ' + r.status);
    cart = { ts: Date.now(), j };
    try { localStorage.setItem(LS_CART, JSON.stringify(cart)); } catch (e) { /* segue */ }
    return cart;
  } catch (e) {
    if (e?.name === 'AbortError') throw e;
    const vencido = lerCartLocal(true);
    if (vencido) { cart = vencido; return cart; }
    throw e;
  }
}
async function buscarCotas(indices, sinal) {
  // v1472: TradingView primeiro (Yahoo de reserva na própria rota); o que faltar vai ao /v1/adrs.
  const out = {};
  // v1652: com o preço único carregado, pede por DiarioPreco.garantir (mesma rota e memória das outras telas)
  // e lê de DiarioPreco.get; o pedido próprio a /v1/cotacoes-ativos fica só como reserva sem o módulo.
  const P = w.DiarioPreco;
  if (P && typeof P.garantir === 'function' && typeof P.get === 'function') {
    for (const l of lotes(indices, 60)) { // um lote por vez para não pressionar o Worker
      if (sinal?.aborted) { const e = new Error('cancelado'); e.name = 'AbortError'; throw e; }
      try { await P.garantir(l, 'BR'); } catch (e) { /* segue */ }
      Object.assign(out, cotasDoPrecoUnico(l, P));
    }
  } else for (const l of lotes(indices, 60)) { // um lote por vez para não pressionar o Worker
    try {
      const r = await fetch(PUB + '/v1/cotacoes-ativos?br=' + encodeURIComponent(l.join(',')), { signal: sinal, credentials: 'omit' });
      if (r.ok) Object.assign(out, cotasDeAtivos(await r.json().catch(() => null)));
    } catch (e) { if (e?.name === 'AbortError') throw e; }
  }
  const faltam = lotes(indices, 1e4).flat().filter((t) => !out[t]);
  for (let i = 0; i < faltam.length; i += 40) {
    const l = faltam.slice(i, i + 40);
    try {
      const r = await fetch(PUB + '/v1/adrs?s=' + encodeURIComponent(l.map((t) => t + '.SA').join(',')), { signal: sinal, credentials: 'omit' });
      if (r.ok) { const m = cotasDeAdrs([await r.json().catch(() => null)]); for (const t of l) if (m[t]) out[t] = { ...m[t], fonte: 'Yahoo' }; }
    } catch (e) { if (e?.name === 'AbortError') throw e; }
  }
  return out;
}

/** v1302: nível do Ibovespa à vista pela conta da B3 (usado no preço justo do WIN). Reaproveita as cotações do card se tiverem < 1 min. */
async function nivelIbov(sinal) {
  const c = await garantirCarteira(sinal);
  let mapa = cot && Date.now() - cot.ts < TTL_COT ? cot.mapa : null;
  if (!mapa) mapa = await buscarCotas({ IBOV: c.j.indices.IBOV }, sinal);
  mapa = mapaAtual(mapa).mapa; // v1472: Profit primeiro
  const x = calcIndice(c.j.indices.IBOV, mapa);
  if (!x) return null;
  const st = estadoCotas(mapa);
  return { nivel: x.nivel, anterior: x.anterior, var: x.var, cobertura: x.cobertura, n: x.n, sem: x.sem, at: st.at, rotulo: st.rot, data: c.j.indices.IBOV.data };
}

/** v1493: contribuição do Ibovespa para os produtos (Rádio). Reaproveita as cotações do card se tiverem < 1 min. */
async function contribuicaoIbov(sinal) {
  const c = await garantirCarteira(sinal);
  let mapa = cot && Date.now() - cot.ts < TTL_COT ? cot.mapa : null;
  if (!mapa) mapa = await buscarCotas({ IBOV: c.j.indices.IBOV }, sinal);
  mapa = mapaAtual(mapa).mapa; // Profit primeiro
  const x = calcIndice(c.j.indices.IBOV, mapa);
  if (!x) return null;
  const st = estadoCotas(mapa);
  return { calc: x, at: st.at, rotulo: st.rot, data: c.j.indices.IBOV.data };
}

async function carregar(forcar) {
  if (carregando) return;
  if (!forcar && cot && Date.now() - cot.ts < TTL_COT && cart) return;
  carregando = true; erro = ''; pinta();
  ctrl = new AbortController();
  const sinal = ctrl.signal;
  try {
    await garantirCarteira(sinal);
    const mapa = await buscarCotas(cart.j.indices, sinal);
    if (!Object.keys(mapa).length) throw new Error('sem cotações');
    cot = { ts: Date.now(), mapa };
  } catch (e) {
    if (e?.name !== 'AbortError') erro = 'Não deu para buscar agora (' + String(e?.message || e).slice(0, 60) + ').';
  } finally { carregando = false; ctrl = null; pinta(); }
}

const b3Fechada = (agora = Date.now()) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(agora)).map((x) => [x.type, x.value]));
  const min = +p.hour * 60 + +p.minute;
  return ['Sat', 'Sun'].includes(p.weekday) || min < 10 * 60 || min > 18 * 60 + 30;
};
function estadoCotas(mapa) {
  const v = Object.values(mapa || {});
  if (!v.length) return { rot: '', at: null };
  const ats = v.map((x) => Date.parse(x.at)).filter(Number.isFinite);
  const at = ats.length ? Math.max(...ats) : null;
  if (v.some((x) => x.fonte === 'Profit')) return { rot: 'AO VIVO', at };
  const fechado = v.every((x) => /closed|post|pre/i.test(x.estado)) || b3Fechada();
  return { rot: fechado ? 'FECHADO' : 'ATRASADO', at };
}
/** v1472: de onde veio o preço das ações do índice escolhido, em palavras. */
function fontesTexto(c, mapa) {
  const n = { Profit: 0, TradingView: 0, Yahoo: 0 };
  for (const x of c?.itens || []) { const f = mapa[x.t]?.fonte || 'Yahoo'; n[f] = (n[f] || 0) + 1; }
  const partes = [];
  if (n.Profit) partes.push(`Profit ao vivo em ${n.Profit}`);
  if (n.TradingView) partes.push(`TradingView em ${n.TradingView}`);
  if (n.Yahoo) partes.push(`Yahoo em ${n.Yahoo}`);
  return partes.length ? 'preços: ' + partes.join(', ') + ' ações' : '';
}

// v1313: logo da empresa em toda linha de ação (DiarioLogos; sem logo, mostra as iniciais).
const logo = (t) => { try { return w.DiarioLogos?.html?.(t, 22) || ''; } catch (e) { return ''; } };
const linhaAcao = (x) => `<li><button type="button" class="ib1301-tk" data-ib1301-tk="${E(x.t)}" aria-label="Abrir a ficha de ${E(x.t)}"><span class="ib1301-t">${logo(x.t)}<span>${E(x.t)}</span></span><span class="ib1301-v ${cls(x.v)}">${S(x.v)}%</span><b class="${cls(x.pts)}">${S(x.pts, 1)} pts</b></button></li>`;

function blocoResumo(id, c, info) {
  const pa = c.n ? c.altas / c.n * 100 : 0, pb = c.n ? c.baixas / c.n * 100 : 0;
  const parcial = c.cobertura < 99.5;
  return `<div class="ib1301-b ib1301-res"><b>${E(info.nome || id)} <small>${E(id)}</small></b>
    <div class="ib1301-kpis">
      <div class="ib1301-k"><span>Pontos do dia</span><b class="${cls(c.pts)}">${seta(c.pts)} ${S(c.pts, c.nivel >= 1000 ? 0 : 2)}</b></div>
      <div class="ib1301-k"><span>Variação</span><b class="${cls(c.var)}">${S(c.var)}%</b></div>
      <div class="ib1301-k"><span>Nível calculado</span><b>${N(c.nivel, c.nivel >= 1000 ? 0 : 2)}</b></div>
      <div class="ib1301-k"><span>Cobertura</span><b>${N(c.cobertura, 1)}%</b></div>
    </div>
    <div class="ib1301-amp" role="img" aria-label="${c.altas} em alta, ${c.baixas} em baixa e ${c.estaveis} estáveis de ${c.n} ações">
      <i class="g" style="width:${pa.toFixed(1)}%"></i><i class="r" style="width:${pb.toFixed(1)}%"></i>
    </div>
    <p class="ib1301-n"><span class="g">▲ ${c.altas} em alta</span> · <span class="r">▼ ${c.baixas} em baixa</span> · ${c.estaveis} estáveis, de ${c.n} ações.</p>
    ${c.concentracao3 != null ? `<p class="ib1301-n">${E(c.top3.map((x) => x.t).join(', '))} respondem por ${N(c.concentracao3, 0)}% da soma dos pontos movidos (altas + baixas em módulo).</p>` : ''}
    ${parcial ? `<p class="ib1301-n a">Sem cotação agora: ${E(c.sem.join(', ') || '—')}. Os pontos somam só as ${c.n} ações cotadas (${N(c.cobertura, 1)}% do índice).</p>` : ''}
  </div>`;
}

function html() {
  const topo = `<div class="ib1301-top"><b>Índices B3 · quem move os pontos</b><button type="button" class="btn s ib1301-at" data-ib1301-atualizar="1"${carregando ? ' disabled' : ''}>${carregando ? 'Buscando…' : 'Atualizar'}</button></div>`;
  const j = cart?.j, pf = mapaAtual(cot?.mapa), mapa = (cot?.mapa || pf.n) ? pf.mapa : null;
  if (!j || !mapa) return topo + `<p class="ib1301-v">${E(erro || (carregando ? 'Buscando a composição oficial da B3 e as cotações…' : 'Toque em Atualizar para buscar.'))}</p>`;
  const ids = Object.keys(j.indices);
  if (!j.indices[sel]) sel = 'IBOV';
  const calc = {}; for (const id of ids) calc[id] = calcIndice(j.indices[id], mapa);
  const c = calc[sel], info = j.indices[sel];
  const st = estadoCotas(mapa);
  const selo = `<p class="ib1301-selo"><span class="ib1301-tag${st.rot === 'FECHADO' ? '' : ' at'}">${E(st.rot)}</span> Composição B3 de ${E(dataBR(info.data))}${info.antiga || j.antiga ? ' (última leitura guardada)' : ''} · ${E(fontesTexto(c, mapa))}${st.at ? ' · de ' + E(hora(st.at)) : ''}${st.rot === 'ATRASADO' ? ', com atraso' : ''}${erro ? ' · ' + E(erro) : ''}</p>`;
  if (!c) return topo + selo + `<p class="ib1301-v">Nenhuma ação do ${E(sel)} veio cotada agora. Toque em Atualizar em 1 minuto.</p>`;
  const lista = (tit, L, vaz) => `<div class="ib1301-b"><b>${E(tit)}</b>${L.length ? `<ol class="ib1301-l">${L.map(linhaAcao).join('')}</ol>` : `<p class="ib1301-v">${E(vaz)}</p>`}</div>`;
  const amp = ids.filter((id) => calc[id]).map((id) => {
    const x = calc[id], on = id === sel;
    return `<li><button type="button" class="ib1301-ix${on ? ' on' : ''}" data-ib1301-ix="${E(id)}" aria-pressed="${on}"><span class="ib1301-t">${E(id)}<small>${E(j.indices[id].nome || '')}</small></span><span class="ib1301-v ${cls(x.var)}">${S(x.var)}%</span><span class="ib1301-ab"><i class="g">▲${x.altas}</i> <i class="r">▼${x.baixas}</i></span><b>${N(x.n ? x.altas / x.n * 100 : 0, 0)}% em alta</b></button></li>`;
  }).join('');
  const todas = `<details class="ib1301-todas"><summary>Todas as ${c.n} ações do ${E(sel)} por pontos</summary><ol class="ib1301-l">${c.itens.map(linhaAcao).join('')}</ol></details>`;
  return topo + selo + `<div class="ib1301-g">${blocoResumo(sel, c, info)}${lista('Mais somaram (pts)', c.pos, 'Nenhuma ação somou pontos agora.')}${lista('Mais tiraram (pts)', c.neg, 'Nenhuma ação tirou pontos agora.')}
    <div class="ib1301-b ib1301-w"><b>Amplitude por índice</b><p class="ib1301-n">Toque num índice para ver quem move os pontos dele.</p><ul class="ib1301-amps">${amp}</ul></div></div>${todas}
    <p class="ib1301-f">Pontos = quantidade teórica × (preço − fechamento anterior) ÷ redutor, a mesma conta da B3. Estável = variação entre −0,005% e +0,005%.</p>`;
}

function pinta() {
  const el = d.getElementById('ib1301');
  if (!el) return;
  const h = html();
  if (el.dataset.h === h) return; // v1472: nada mudou, não redesenha (sem piscar)
  const aberto = el.querySelector('.ib1301-todas')?.open;
  w.DiarioScrollAbas?.capture?.(el);
  el.dataset.h = h;
  el.innerHTML = h;
  if (aberto) { const t = el.querySelector('.ib1301-todas'); if (t) t.open = true; }
  w.DiarioScrollAbas?.restore?.(el);
}

/** v1472: chamado no ciclo da barra de cotações; com o Profit aberto, refaz a conta sem rede. */
let vivoAntes = false, vivoEm = 0;
function vivo() {
  if (!d.getElementById('ib1301') || !cart) return;
  const n = mapaAtual(cot?.mapa).n;
  /* v1805: sem Profit, a conta segue o preço único a cada 10 s (o mesmo da fita); antes ficava "ATRASADO de 10:03" às 10:39. */
  if (!n && !vivoAntes && Date.now() - vivoEm < 10e3) return;
  vivoEm = Date.now();
  vivoAntes = n > 0; // quando o Profit fecha, redesenha uma vez com a outra fonte
  pinta();
}

function montar() {
  const t = typeof tab !== 'undefined' ? tab : '', mk = typeof MKT !== 'undefined' ? MKT.tab : '';
  const existe = d.getElementById('ib1301');
  if (t !== 'mercado' || (mk && !ABAS.includes(mk))) {
    if (ctrl) { try { ctrl.abort(); } catch (e) { /* segue */ } }
    if (existe) existe.remove();
    return;
  }
  const app = d.querySelector('#app:not(.v503-fantasma)'); if (!app) return;
  const host = app.querySelector('.dt395-native-mercado') || app;
  const el = existe || d.createElement('section');
  if (!existe) { el.id = 'ib1301'; el.className = 'card ib1301'; el.setAttribute('aria-label', 'Índices B3: contribuição e amplitude'); el.innerHTML = html(); }
  const liq = d.getElementById('liq-sys-panel');
  if (liq && liq.parentNode === host) { if (liq.nextSibling !== el) liq.after(el); }
  else if (el.parentNode !== host) host.appendChild(el);
  if ((!cot || !cart) && !carregando && !erro) carregar(false);
}

d.addEventListener('click', (e) => {
  const tk = e.target.closest?.('[data-ib1301-tk]');
  if (tk) { try { w.DiarioFicha?.abrir?.(tk.dataset.ib1301Tk); } catch (er) { /* segue */ } return; }
  const ix = e.target.closest?.('[data-ib1301-ix]');
  if (ix) { sel = ix.dataset.ib1301Ix; try { localStorage.setItem(LS_SEL, sel); } catch (er) { /* segue */ } pinta(); return; }
  if (e.target.closest?.('[data-ib1301-atualizar]')) {
    if (Date.now() - ultimoClique < 60e3 && cot) { erro = 'Espere 1 minuto entre atualizações.'; pinta(); return; }
    ultimoClique = Date.now(); erro = ''; carregar(true);
  }
});
if (w.TraderUI?.onRender) w.TraderUI.onRender('indices-b3-v1301', montar);
d.addEventListener('diario:render', montar);
w.DiarioIndicesB3 = Object.freeze({ ...API, montar, carregar, html, vivo, nivelIbov, contribuicaoIbov, selecionado: () => sel });
})(typeof window !== 'undefined' ? window : globalThis);
;
/* === src/shared/macro-global-v1315.js === */
/* v1315 — Macro global por país no mapa do Terminal (WMAP).
 * Dados: dados-publicos/macro-global.json, gerado no GitHub Actions (BIS, Eurostat, FMI; OCDE quando responde).
 * Cada valor traz fonte e período. Sem Supabase e sem timers: um pedido ao abrir o mapa, cache de 6 h no aparelho.
 * Também completa indicadores que a fonte principal do Terminal não devolveu (ex.: desemprego da zona do euro). */
;(function (w) {
'use strict';

const URLS = [
  'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/macro-global.json',
  './dados-publicos/macro-global.json',
];
const CHAVE = 'diario-macro-global-v1315';
const TTL = 6 * 3600e3;

/* Modos novos do mapa: chave do indicador e rótulos. */
const MODOS = Object.freeze({
  jreal: { n: 'Juro real', k: 'juroReal', un: '%', baixo: 'juro real menor', alto: 'juro real maior' },
  infl: { n: 'Inflação', k: 'infl', un: '%', baixo: 'inflação menor', alto: 'inflação maior' },
  des: { n: 'Desemprego', k: 'des', un: '%', baixo: 'desemprego menor', alto: 'desemprego maior' },
  pib: { n: 'PIB', k: 'pib', un: '%', baixo: 'cresce menos', alto: 'cresce mais' },
  ciclo: { n: 'Ciclo de juros' },
  surp: { n: 'Surpresa' },
});
/* Cores neutras (não são ganho/perda): índigo em escala para níveis; ciclo em três tons com rótulo escrito. */
const COR_CICLO = Object.freeze({ cortando: 'rgba(45,212,191,0.72)', subindo: 'rgba(129,140,248,0.85)', parado: 'rgba(100,116,139,0.6)' });
const NOME_FASE = Object.freeze({ cortando: 'cortando', subindo: 'subindo', parado: 'parado' });
/* v1317: índice de surpresa (Worker /v1/dados-saiu). Acima do consenso em verde-azulado, abaixo em índigo; sempre com número. */
const COR_SURP = Object.freeze({ acima: '45,212,191', abaixo: '129,140,248', neutro: 'rgba(100,116,139,0.55)' });
const surpDe = (d) => d?.surpresa || w.DiarioDadosSaiu?._estado?.()?.dados?.surpresa || null;
/* Países do euro usam o BCE para os juros. */
const EURO = new Set(['276', '250', '380', '724', '528', '620']);
/* Códigos da fonte principal do Terminal (função macro) → código numérico do mapa. */
const MAC_PARA_NUM = Object.freeze({ BR: '076', US: '840', XM: 'XM', GB: '826', JP: '392', CN: '156' });

const nf = (v, c = 2) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
const sinal = (v, c = 2) => (v > 0 ? '+' : v < 0 ? '−' : '') + nf(Math.abs(v), c);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
/** "2026-10" → "out/2026"; "2026-Q3" → "3º tri/2026"; "2025" → "2025". */
function periodo(p) {
  const s = String(p || '');
  let m = /^(\d{4})-(\d{2})$/.exec(s); if (m) return MESES[+m[2] - 1] + '/' + m[1];
  m = /^(\d{4})-Q(\d)$/.exec(s); if (m) return m[2] + 'º tri/' + m[1];
  return s;
}

/* ---------- conta pura (testada) ---------- */
/* v1652: os Estados Unidos usam o Fed do módulo central (DiarioDados.macro.fed(): faixa do FOMC no FRED),
 * o mesmo das outras telas, em vez do valor mensal do BIS: ponto médio nas contas, faixa no texto.
 * O juro real dos EUA é refeito por Fisher com esse ponto médio. Os outros países seguem o BIS. */
let pediuFed = false;
function fedCentral(D) {
  try { const f = (D || w.DiarioDados)?.macro?.fed?.(); const m = Number(f?.meio ?? f?.v); return f && Number.isFinite(m) ? { ...f, meio: m } : null; } catch (e) { return null; }
}
function comFed(num, p, D) {
  if (num !== '840' || !p) return p;
  const f = fedCentral(D);
  if (!f) return p;
  const out = { ...p, juros: { ...(p.juros || {}), v: f.meio, texto: f.texto, per: String(f.data || '').slice(0, 7) || p.juros?.per, fonte: 'Fed (FRED), faixa ' + f.texto + ' · contas pelo ponto médio', antigo: false } };
  if (p.infl && Number.isFinite(p.infl.v)) out.juroReal = { ...(p.juroReal || {}), v: Math.round(((1 + f.meio / 100) / (1 + p.infl.v / 100) - 1) * 10000) / 100, per: p.infl.per, fonte: 'cálculo Fisher: Fed (ponto médio) vs inflação 12 meses' };
  return out;
}
/** Valor do indicador do modo para o país. */
function valor(d, num, modo) {
  const p = comFed(num, d?.paises?.[num]), m = MODOS[modo]; // v1652: EUA com o Fed central
  if (!p || !m) return null;
  if (modo === 'ciclo') return p.ciclo || null;
  if (modo === 'surp') {
    const s = surpDe(d); if (!s) return null;
    const x = s[p.iso2] || (EURO.has(num) && num !== '276' ? s.EU : null) || (num === 'XM' ? s.EU : null);
    return x && Number.isFinite(x.v) ? { ...x, ze: !s[p.iso2] } : null;
  }
  const x = p[m.k];
  return x && Number.isFinite(x.v) ? x.v : null;
}
/** Posição relativa (0 a 1) do valor entre os países com dado no mesmo modo. */
function escala(d, modo) {
  const vs = Object.keys(d?.paises || {}).filter((k) => k !== 'XM').map((k) => valor(d, k, modo)).filter((v) => typeof v === 'number');
  if (!vs.length) return null;
  vs.sort((a, b) => a - b);
  return { min: vs[0], max: vs[vs.length - 1], n: vs.length, ord: vs };
}
/** Cor e texto do país no modo pedido. Retorna null se o modo não é deste módulo. */
function cor(d, num, modo, esc0) {
  if (!MODOS[modo]) return null;
  const v = valor(d, num, modo);
  if (v == null) return { c: '#262626', v: null, txt: 'sem dado', curto: '—' };
  if (modo === 'ciclo') { const f = v.movimento_atual || v.fase; return { c: COR_CICLO[f] || COR_CICLO.parado, v: null, txt: (NOME_FASE[f] || f) + (v.m6 ? ` (${sinal(v.m6.pb, 0)} pb em 6 meses)` : ''), curto: v.m6 ? sinal(v.m6.pb, 0) : '0' }; }
  if (modo === 'surp') {
    const lado = v.v >= 0.25 ? 'acima' : v.v <= -0.25 ? 'abaixo' : null;
    const c = lado ? `rgba(${COR_SURP[lado]},${(0.3 + 0.6 * Math.min(1, Math.abs(v.v) / 1.5)).toFixed(2)})` : COR_SURP.neutro;
    return { c, v: v.v, txt: `${sinal(v.v)} (${lado ? 'dados ' + lado + ' do consenso' : 'perto do consenso'}; ${v.n} divulgações em 90 dias${v.ze ? ', Zona do Euro' : ''})`, curto: sinal(v.v, 1) };
  }
  const e = esc0 || escala(d, modo);
  // posição pelo ranking (não pela distância), para a Turquia ou a Argentina não apagarem o resto
  const idx = e ? e.ord.findIndex((x) => x >= v) : 0, t = e && e.n > 1 ? Math.max(0, idx) / (e.n - 1) : 0.5;
  return { c: `rgba(129,140,248,${(0.16 + 0.74 * t).toFixed(2)})`, v, txt: nf(v, 1) + '%', curto: nf(v, 1) };
}
/** Placar do ciclo de juros (exclui a zona do euro como agregado para não contar o BCE várias vezes). */
function placarCiclo(d) {
  const out = { cortando: [], subindo: [], parado: [], total: 0, ate: '' };
  const vistos = new Set();
  for (const [k, p] of Object.entries(d?.paises || {})) {
    if (!p.ciclo) continue;
    const chave = EURO.has(k) ? 'XM' : k;
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    const nome = EURO.has(k) || k === 'XM' ? 'Zona do Euro' : p.n;
    const fCiclo = p.ciclo.movimento_atual || p.ciclo.fase;
    (out[fCiclo] || out.parado).push({ num: chave, n: nome, pb: p.ciclo.m6?.pb ?? 0 });
    out.total++;
    if (p.ciclo.ate > out.ate) out.ate = p.ciclo.ate;
  }
  for (const f of ['cortando', 'subindo', 'parado']) out[f].sort((a, b) => Math.abs(b.pb) - Math.abs(a.pb));
  return out;
}
/** Ranking do juro real (juros básicos − inflação 12 meses), do maior para o menor. */
function rankingJuroReal(d, D) {
  return Object.entries(d?.paises || {})
    .map(([k, p]) => [k, comFed(k, p, D)]) // v1652: EUA com o Fed central
    .filter(([k, p]) => !EURO.has(k) && p.juroReal && Number.isFinite(p.juroReal.v))
    .map(([k, p]) => ({ num: k, n: p.n, v: p.juroReal.v, juros: p.juros?.v, jurosTxt: p.juros?.texto || null, infl: p.infl?.v, per: p.infl?.per }))
    .sort((a, b) => b.v - a.v);
}
/** Linhas do país para a tabela: [nome, atual, anterior, período, fonte]. */
function linhasPais(d, num) {
  const p = comFed(num, d?.paises?.[num]); // v1652: EUA com o Fed central
  if (!p) return [];
  const L = [];
  const add = (nome, x, extra = '') => { if (x && Number.isFinite(x.v)) L.push([nome, nf(x.v) + '%' + extra, x.ant != null ? nf(x.ant) : '—', periodo(x.per), x.fonte || '']); };
  if (p.juros?.texto && Number.isFinite(p.juros.v)) L.push(['Juros básicos', p.juros.texto, p.juros.ant != null ? nf(p.juros.ant) : '—', periodo(p.juros.per), p.juros.fonte || '']); // v1652: faixa do Fed
  else add(EURO.has(num) ? 'Juros do BCE' : 'Juros básicos', p.juros, p.juros?.antigo ? ' (série parada)' : '');
  if (p.ciclo) {
    const fCiclo = p.ciclo.movimento_atual || p.ciclo.fase;
    const fonteCiclo = p.ciclo.tendencia_6m ? ('6m: ' + p.ciclo.tendencia_6m + ' · BIS') : 'saldo dos movimentos, série do BIS';
    L.push(['Ciclo: ' + (NOME_FASE[fCiclo] || fCiclo), p.ciclo.m6 ? sinal(p.ciclo.m6.pb, 0) + ' pb (6m)' : '—', p.ciclo.m12 ? sinal(p.ciclo.m12.pb, 0) + ' pb (12m)' : '—', periodo(p.ciclo.ate), fonteCiclo]);
  }
  add('Inflação (12 meses)', p.infl);
  if (p.juroReal && Number.isFinite(p.juroReal.v)) {
    L.push(['Juro real', sinal(p.juroReal.v) + '%', p.juroReal.ant != null ? sinal(p.juroReal.ant) : '—', periodo(p.juroReal.per), p.juroReal.fonte || 'juros − inflação 12 meses']);
  }
  if (p.juroRealExAnte?.disponivel && Number.isFinite(p.juroRealExAnte.v)) {
    L.push(['Juro real Ex-Ante (12m)', sinal(p.juroRealExAnte.v) + '%', '—', periodo(p.juroRealExAnte.per), p.juroRealExAnte.fonte || 'Expectativa 12m']);
  }
  add('Desemprego', p.des);
  add('PIB (crescimento)', p.pib);
  add('Dívida bruta / PIB', p.divida);
  return L;
}
/** Completa os itens sem valor da fonte principal do Terminal (função macro) com o macro global. */
function hidratar(E, d) {
  if (!E || !Array.isArray(E.paises) || !d?.paises) return E;
  const resolvidos = new Set();
  const qual = (nome) => { const s = String(nome || '').toLowerCase(); return /desemprego/.test(s) ? 'des' : /infla/.test(s) && !/n[uú]cleo/.test(s) ? 'infl' : /^pib/.test(s) ? 'pib' : /^juros (do|b[aá]sicos)/.test(s) ? 'juros' : null; };
  for (const G of E.paises) {
    const p = d.paises[MAC_PARA_NUM[G.id]];
    if (!p) continue;
    for (const it of G.itens || []) {
      if (it.atual != null) continue;
      const k = qual(it.nome), x = k && p[k];
      if (!x || !Number.isFinite(x.v)) continue;
      it.atual = x.v; if (it.anterior == null) it.anterior = x.ant; it.periodo = it.periodo || periodo(x.per);
      it.fonte = x.fonte + ' (reserva)'; it.erro = null;
      resolvidos.add(G.nome + '|' + it.nome);
    }
  }
  if (resolvidos.size && Array.isArray(E.falhas)) E.falhas = E.falhas.filter((f) => !resolvidos.has(f.pais + '|' + f.nome));
  return E;
}
/** Legenda do modo (cor nunca sozinha: sempre com texto). */
function legenda(d, modo) {
  const m = MODOS[modo];
  if (!m) return '';
  if (modo === 'ciclo') {
    const pl = placarCiclo(d);
    return ['cortando', 'subindo', 'parado'].map((f) => `<i style="background:${COR_CICLO[f]}"></i>${NOME_FASE[f]} (${pl[f].length})`).join(' ') + ' · saldo dos últimos 6 meses · toque num país';
  }
  if (modo === 'surp') {
    const s = surpDe(d);
    if (!s) return 'Carregando o índice de surpresa…';
    return `<i style="background:rgba(${COR_SURP.abaixo},0.85)"></i>abaixo do consenso <i style="background:${COR_SURP.neutro}"></i>perto (±0,25) <i style="background:rgba(${COR_SURP.acima},0.85)"></i>acima · média das surpresas em desvios, 90 dias, peso maior às recentes; mín. 5 divulgações · países do euro sem dado próprio usam a Zona do Euro`;
  }
  const e = escala(d, modo);
  return `<i style="background:rgba(129,140,248,0.2)"></i>${m.baixo}${e ? ' (' + nf(e.min, 1) + '%)' : ''} <i style="background:rgba(129,140,248,0.9)"></i>${m.alto}${e ? ' (' + nf(e.max, 1) + '%)' : ''} · toque num país`;
}
/** Bloco "Juros no mundo": placar do ciclo + ranking do juro real com o Brasil sempre visível. */
function resumoJuros(d, sel) {
  if (!d?.paises) return '';
  // v1652: sem o Fed central na memória, pede uma vez ao módulo central (sem timer); a tela do mapa também
  // o carrega ao abrir. Até lá, os EUA seguem com o BIS.
  try { const D = w.DiarioDados; if (D && !fedCentral(D) && typeof D.carregar === 'function' && !pediuFed) { pediuFed = true; D.carregar().catch(() => {}); } } catch (e) { /* segue com o BIS */ }
  const pl = placarCiclo(d), rk = rankingJuroReal(d);
  if (!pl.total && !rk.length) return '';
  const lista = (arr) => arr.slice(0, 6).map((x) => `${esc(x.n)} <span class="mg-num">${sinal(x.pb, 0)} pb</span>`).join(' · ');
  const posBr = rk.findIndex((x) => x.num === '076');
  const top = rk.slice(0, 8);
  if (posBr >= 8) top.push(rk[posBr]);
  const linhas = top.map((x) => {
    const pos = rk.indexOf(x) + 1;
    return `<tr class="${x.num === sel ? 'mg-sel' : ''}${x.num === '076' ? ' mg-br' : ''}"><td class="mg-num">${pos}º</td><td>${esc(x.n)}</td><td class="num mg-num">${sinal(x.v)}%</td><td class="num mg-num mut">${x.jurosTxt ? esc(x.jurosTxt) : x.juros != null ? nf(x.juros) : '—'}</td><td class="num mg-num mut">${x.infl != null ? nf(x.infl) : '—'}</td></tr>`;
  }).join('');
  return `<div class="mg1315" aria-label="Juros no mundo">
  <div class="trsec">Ciclo de juros no mundo</div>
  <p class="mg-placar"><b class="mg-num">${pl.cortando.length}</b> cortando · <b class="mg-num">${pl.subindo.length}</b> subindo · <b class="mg-num">${pl.parado.length}</b> parados <span class="mut">(de ${pl.total} bancos centrais; saldo dos últimos 6 meses até ${esc(periodo(pl.ate))}; BIS)</span></p>
  ${pl.cortando.length ? `<p class="mg-lin"><b>Cortando:</b> ${lista(pl.cortando)}</p>` : ''}
  ${pl.subindo.length ? `<p class="mg-lin"><b>Subindo:</b> ${lista(pl.subindo)}</p>` : ''}
  ${rk.length ? `<div class="trsec">Juro real comparado</div>
  <div class="mg-tab"><table class="mg-t"><thead><tr><th>#</th><th>País</th><th class="num">Juro real</th><th class="num">Juros</th><th class="num">Inflação</th></tr></thead><tbody>${linhas}</tbody></table></div>
  <p class="mg-nota mut">Juro real Ex-Post (Fisher) entre juros básicos e inflação observada em 12 meses (inflação passada, não a esperada). ${rk.length} economias${posBr >= 0 ? `; o Brasil está em ${posBr + 1}º` : ''}. Países do euro aparecem uma vez, como Zona do Euro.</p>` : ''}
</div>`;
}

/* ---------- carga (navegador) ---------- */
let dados = null, carregando = null;
function lerCache() {
  try { const j = JSON.parse(w.localStorage?.getItem(CHAVE) || 'null'); if (j?.d?.paises) return j; } catch (e) { /* sem armazenamento */ }
  return null;
}
function carregar(f = w.fetch) {
  if (dados && Date.now() - (dados._em || 0) < TTL) return Promise.resolve(dados);
  const c = lerCache();
  if (c) { dados = c.d; dados._em = c.em; if (Date.now() - c.em < TTL) return Promise.resolve(dados); }
  if (carregando || typeof f !== 'function') return carregando || Promise.resolve(dados);
  carregando = (async () => {
    for (const u of URLS) {
      try {
        const r = await f(u, { cache: 'no-cache' });
        if (!r.ok) continue;
        const j = await r.json();
        if (!j?.paises) continue;
        const em = Date.now();
        dados = j; dados._em = em;
        try { w.localStorage?.setItem(CHAVE, JSON.stringify({ em, d: j })); } catch (e) { /* cheio ou bloqueado */ }
        try { w.dispatchEvent?.(new CustomEvent('diario:macro-global')); } catch (e) { /* sem DOM */ }
        return dados;
      } catch (e) { /* tenta a próxima */ }
    }
    return dados;
  })().finally(() => { carregando = null; });
  return carregando;
}

const api = {
  versao: 1315, MODOS, EURO, URLS, periodo, valor, escala, cor, placarCiclo, rankingJuroReal, linhasPais, hidratar, legenda, resumoJuros, carregar, comFed,
  dados: () => dados,
};
if (typeof module === 'object' && module.exports) module.exports = api;
if (w && typeof w === 'object') w.DiarioMacroGlobal = Object.freeze(api);
})(typeof window !== 'undefined' ? window : globalThis);
;
/* === src/shared/terminal-snapshot-v1571.js === */
/**
 * DiarioTerminalSnapshot (v1571)
 * Camada compartilhada única de dados de mercado (Workers + dados-publicos).
 * Não depende de terminal.html, iframe ou DOM.
 * Regra de ouro: dado ausente NUNCA vira 0; dado vencido é marcado explicitamente.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.DiarioTerminalSnapshot = factory(root);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const CF_V1 = 'https://diario-trader.lucianosilva43567.workers.dev/v1/';
  const CACHE_TTL_MS = 60 * 1000;

  const TTL = {
    AO_VIVO: 20 * 60 * 1000,       // 20 min para cotações / sentimento intradia
    DIARIO: 36 * 3600 * 1000,      // 36h para DI, fluxo B3, EWZ
    OFICIAL: 45 * 86400 * 1000     // 45d para Focus, IPCA, Arcabouço Fiscal
  };

  let memCache = null;
  let memCacheAt = 0;
  let inflight = null;

  function toNum(v) {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  function parseTsMs(ts) {
    if (ts == null || ts === '') return null;
    if (typeof ts === 'number' && Number.isFinite(ts)) {
      return ts > 1e12 ? ts : ts * 1000;
    }
    const s = String(ts).trim();
    if (!s) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return Date.parse(s + 'T18:00:00-03:00');
    if (/^\d{4}-\d{2}$/.test(s)) return Date.parse(s + '-15T18:00:00-03:00');
    const p = Date.parse(s);
    return Number.isFinite(p) ? p : null;
  }

  function avaliarSinal(valor, opts) {
    const o = opts || {};
    const agoraMs = Number.isFinite(o.agoraMs) ? o.agoraMs : Date.now();
    const ttlMs = Number.isFinite(o.ttlMs) ? o.ttlMs : TTL.AO_VIVO;
    const num = toNum(valor);
    const tsMs = parseTsMs(o.ts);
    const tsIso = tsMs ? new Date(tsMs).toISOString() : (o.ts ? String(o.ts) : null);

    if (num === null) {
      return {
        disponivel: false,
        valido: false,
        vencido: false,
        divergente: false,
        valor: null,
        varPct: toNum(o.varPct),
        fonte: o.fonte || null,
        ts: tsIso,
        idadeSeg: tsMs ? Math.max(0, Math.round((agoraMs - tsMs) / 1000)) : null,
        motivo: 'indisponivel'
      };
    }

    const idadeMs = tsMs ? Math.max(0, agoraMs - tsMs) : null;
    const vencido = idadeMs !== null ? idadeMs > ttlMs : false;

    return {
      disponivel: true,
      valido: !vencido,
      vencido,
      divergente: false,
      valor: num,
      varPct: toNum(o.varPct),
      fonte: o.fonte || null,
      ts: tsIso,
      idadeSeg: idadeMs !== null ? Math.round(idadeMs / 1000) : null,
      motivo: vencido ? 'vencido' : 'ok'
    };
  }

  function reconciliarFontes(primaria, secundaria, opts) {
    const o = opts || {};
    const tol = Number.isFinite(o.tolerancia) ? o.tolerancia : 0.05;
    const a = primaria && typeof primaria === 'object' ? primaria : avaliarSinal(null);
    const b = secundaria && typeof secundaria === 'object' ? secundaria : avaliarSinal(null);

    if (!a.disponivel && !b.disponivel) return a;
    if (a.disponivel && !b.disponivel) return a;
    if (!a.disponivel && b.disponivel) return b;

    const tsA = parseTsMs(a.ts) || 0;
    const tsB = parseTsMs(b.ts) || 0;
    const diff = Math.abs(a.valor - b.valor);
    const rel = Math.max(Math.abs(a.valor), Math.abs(b.valor), 1);
    const divergente = (diff / rel) > tol && diff > 1e-4;

    const vencedor = (b.valido && !a.valido) || (tsB > tsA && b.valido) ? b : a;
    return Object.assign({}, vencedor, {
      divergente,
      divergencia: divergente ? {
        valorA: a.valor, fonteA: a.fonte, tsA: a.ts,
        valorB: b.valor, fonteB: b.fonte, tsB: b.ts,
        diferenca: Number(diff.toFixed(4))
      } : null
    });
  }

  function acharCotacao(lista, nomes) {
    if (!Array.isArray(lista)) return null;
    const alvos = nomes.map((n) => String(n).toUpperCase());
    return lista.find((it) => {
      const s = String(it?.s || it?.simbolo || it?.ticker || '').toUpperCase();
      const n = String(it?.n || it?.nome || '').toUpperCase();
      return alvos.includes(s) || alvos.includes(n);
    }) || null;
  }

  function normalizarSnapshot(raw, agoraMs) {
    const now = Number.isFinite(agoraMs) ? agoraMs : Date.now();
    const r = raw || {};
    const cotIdx = r.cotIdx?.itens || r.cotIdx?.dados || r.cotIdx || [];
    const cotFx = r.cotFx?.itens || r.cotFx?.dados || r.cotFx || [];
    const cotCmd = r.cotCmd?.itens || r.cotCmd?.dados || r.cotCmd || [];
    const cotJur = r.cotJur?.itens || r.cotJur?.dados || r.cotJur || [];
    const cotCri = r.cotCri?.itens || r.cotCri?.dados || r.cotCri || [];

    const tsMacro = r.cotFx?.consultadoEm || r.cotIdx?.consultadoEm || r.cotCmd?.consultadoEm || null;

    const pick = (arr, nomes, fonte, ttlMs, tsFallback) => {
      const it = acharCotacao(arr, nomes);
      if (!it) return avaliarSinal(null, { agoraMs: now, fonte, ttlMs });
      return avaliarSinal(it.p ?? it.preco ?? it.valor ?? it.ultimo, {
        agoraMs: now,
        ttlMs,
        varPct: it.v ?? it.var_pct ?? it.varPct,
        fonte: it.fonte || fonte,
        ts: it.ts || it.consultadoEm || tsFallback || tsMacro
      });
    };

    // Macro Global
    const dxy = pick(cotFx, ['DXY', 'DX-Y.NYB'], 'Cloudflare /v1/macro', TTL.AO_VIVO);
    const us10yLive = pick(cotJur, ['US10Y', 'US10A', '^TNX'], 'Cloudflare /v1/macro', TTL.AO_VIVO);
    const sp500 = pick(cotIdx, ['SPX', 'S&P 500', '^GSPC'], 'Cloudflare /v1/macro', TTL.AO_VIVO);
    const vix = pick(cotIdx, ['VIX', '^VIX'], 'Cloudflare /v1/macro', TTL.AO_VIVO);
    const ibov = pick(cotIdx, ['IBOV', '^BVSP'], 'Cloudflare /v1/macro', TTL.AO_VIVO);
    const usdbrl = pick(cotFx, ['USD/BRL', 'USDBRL', 'BRL=X'], 'Cloudflare /v1/macro', TTL.AO_VIVO);

    // Brasil: Selic, DI, NTN-B, IPCA, Focus
    const juros = r.juros || {};
    const mfBr = r.macroFiscal?.brasil || {};
    const selicJuros = avaliarSinal(juros.selic?.v ?? juros.selic?.valor, {
      agoraMs: now, ttlMs: TTL.OFICIAL, fonte: 'Cloudflare /v1/juros', ts: juros.selic?.data || juros.consultadoEm
    });
    const selicMf = avaliarSinal(mfBr.selic_meta?.valor, {
      agoraMs: now, ttlMs: TTL.OFICIAL, fonte: 'macro-fiscal.json', ts: mfBr.selic_meta?.data || r.macroFiscal?.gerado_em
    });
    if (mfBr.selic_meta?.vigente_ate) selicMf.vigenteAte = mfBr.selic_meta.vigente_ate;
    const selic = reconciliarFontes(selicJuros, selicMf, { tolerancia: 0.01 });

    const ipcaBcb = avaliarSinal(mfBr.ipca_12m?.valor, {
      agoraMs: now, ttlMs: TTL.OFICIAL, fonte: 'macro-fiscal.json (BCB)', ts: mfBr.ipca_12m?.data || r.macroFiscal?.gerado_em
    });
    const brMg = r.macroGlobal?.paises?.['076'] || null;
    const ipcaBis = brMg?.infl ? avaliarSinal(brMg.infl.v, {
      agoraMs: now, ttlMs: TTL.OFICIAL, fonte: 'macro-global.json (BIS)', ts: brMg.infl.per
    }) : avaliarSinal(null, { agoraMs: now, fonte: 'macro-global.json (BIS)' });
    const ipca12 = reconciliarFontes(ipcaBcb, ipcaBis, { tolerancia: 0.01 });

    const jrExPostBcb = avaliarSinal(mfBr.juro_real_expost, {
      agoraMs: now, ttlMs: TTL.OFICIAL, fonte: 'Fisher (BCB Selic/IPCA)', ts: mfBr.ipca_12m?.data || r.macroFiscal?.gerado_em
    });
    const jrExPostBis = brMg?.juroReal ? avaliarSinal(brMg.juroReal.v, {
      agoraMs: now, ttlMs: TTL.OFICIAL, fonte: brMg.juroReal.fonte || 'macro-global.json (BIS)', ts: brMg.juroReal.per
    }) : avaliarSinal(null, { agoraMs: now, fonte: 'macro-global.json (BIS)' });
    const juroRealExPost = reconciliarFontes(jrExPostBcb, jrExPostBis, { tolerancia: 0.01 });

    const exAnteRaw = mfBr.juro_real_exante;
    const juroRealExAnte = (exAnteRaw && exAnteRaw.disponivel && exAnteRaw.valor != null)
      ? avaliarSinal(exAnteRaw.valor, {
          agoraMs: now, ttlMs: TTL.OFICIAL, fonte: exAnteRaw.fonte || 'Focus 12m (Fisher)', ts: exAnteRaw.data_expectativa || r.macroFiscal?.gerado_em
        })
      : avaliarSinal(null, { agoraMs: now, fonte: 'Focus 12m (Fisher)' });
    const ntnb = avaliarSinal(mfBr.ntnb_real?.valor, {
      agoraMs: now, ttlMs: TTL.OFICIAL, fonte: 'macro-fiscal.json', ts: mfBr.ntnb_real?.data || r.macroFiscal?.gerado_em
    });

    const curva = Array.isArray(juros.curva) ? juros.curva : [];
    const diCurto = curva[0] ? avaliarSinal(curva[0].taxa, {
      agoraMs: now, ttlMs: TTL.DIARIO, fonte: 'Cloudflare /v1/juros', ts: juros.consultadoEm
    }) : avaliarSinal(null, { agoraMs: now, fonte: 'Cloudflare /v1/juros' });
    const diLongo = curva.length > 1 ? avaliarSinal(curva[curva.length - 1].taxa, {
      agoraMs: now, ttlMs: TTL.DIARIO, fonte: 'Cloudflare /v1/juros', ts: juros.consultadoEm
    }) : avaliarSinal(null, { agoraMs: now, fonte: 'Cloudflare /v1/juros' });
    const inclinacaoPb = (diCurto.disponivel && diLongo.disponivel)
      ? avaliarSinal(Math.round((diLongo.valor - diCurto.valor) * 100), {
          agoraMs: now, ttlMs: TTL.DIARIO, fonte: 'Curva DI', ts: juros.consultadoEm
        })
      : avaliarSinal(null, { agoraMs: now, fonte: 'Curva DI' });

    const focusSeries = r.focusIpca?.series || {};
    const focusLast = (yr) => {
      const arr = Array.isArray(focusSeries[yr]) ? focusSeries[yr] : [];
      const u = arr[arr.length - 1];
      return u ? avaliarSinal(u.v ?? u.valor ?? u[1], {
        agoraMs: now, ttlMs: TTL.OFICIAL, fonte: 'focus-ipca.json', ts: u.d || u.data || r.focusIpca?.gerado
      }) : avaliarSinal(null, { agoraMs: now, fonte: 'focus-ipca.json' });
    };

    // Commodities
    const brent = pick(cotCmd, ['BRENT', 'BZ=F'], 'Cloudflare /v1/macro', TTL.AO_VIVO);
    const wti = pick(cotCmd, ['WTI', 'CL=F'], 'Cloudflare /v1/macro', TTL.AO_VIVO);
    const minerio = pick(cotCmd, ['FEF', 'MINERIO', 'MINÉRIO'], 'Cloudflare /v1/macro', TTL.AO_VIVO);
    const ouro = pick(cotCmd, ['OURO', 'GOLD', 'GC=F'], 'Cloudflare /v1/macro', TTL.AO_VIVO);
    const cobre = pick(cotCmd, ['COBRE', 'COPPER', 'HG=F'], 'Cloudflare /v1/macro', TTL.AO_VIVO);

    // Fiscal (5 pilares)
    const arc = r.arcabouco || {};
    const tf = arc.termometro_fiscal || {};
    const fiscalScore = avaliarSinal(tf.score, {
      agoraMs: now, ttlMs: TTL.OFICIAL, fonte: 'arcabouco-fiscal.json', ts: arc.gerado_em || arc.atualizado_em
    });
    const fiscalPilares = Array.isArray(tf.componentes) ? tf.componentes.map((p) => ({
      nome: p.nome || '',
      dado: p.dado || '',
      score: toNum(p.score),
      faixa: p.faixa_pilar || ''
    })) : [];

    // Sentimento & Extremos
    const snt = r.sentimento || {};
    const tsSnt = snt.consultadoEm || snt.atualizado_em || null;
    const sentB3 = avaliarSinal(snt.b3?.score ?? snt.b3, { agoraMs: now, ttlMs: TTL.AO_VIVO, fonte: 'Cloudflare /v1/sentimento', ts: tsSnt });
    const sentEua = avaliarSinal(snt.eua?.score ?? snt.eua, { agoraMs: now, ttlMs: TTL.AO_VIVO, fonte: 'Cloudflare /v1/sentimento', ts: tsSnt });
    const sentCripto = avaliarSinal(snt.cripto?.score ?? snt.cripto, { agoraMs: now, ttlMs: TTL.AO_VIVO, fonte: 'Cloudflare /v1/sentimento', ts: tsSnt });

    // Fluxo Estrangeiro B3 & EWZ
    const fl = r.fluxo || {};
    const flUlt = fl.ultimo || {};
    const flEstDia = avaliarSinal(flUlt.est, {
      agoraMs: now, ttlMs: TTL.DIARIO, fonte: 'Cloudflare /v1/fluxo', ts: flUlt.data || fl.consultadoEm
    });
    const flEstMes = avaliarSinal(fl.mes, {
      agoraMs: now, ttlMs: TTL.DIARIO, fonte: 'Cloudflare /v1/fluxo', ts: flUlt.data || fl.consultadoEm
    });
    const ewz = r.ewz || {};
    const ewzSpot = avaliarSinal(ewz.spot ?? ewz.preco, {
      agoraMs: now, ttlMs: TTL.AO_VIVO, fonte: 'Cloudflare /v1/ewz', ts: ewz.consultadoEm
    });
    const ewzIv30 = avaliarSinal(ewz.vol?.iv30 != null ? Number(ewz.vol.iv30) * 100 : null, {
      agoraMs: now, ttlMs: TTL.DIARIO, fonte: 'Cloudflare /v1/ewz', ts: ewz.consultadoEm
    });

    // Eventos (Agenda)
    const agEvs = Array.isArray(r.agenda?.eventos) ? r.agenda.eventos.slice(0, 12) : [];

    const sinaisMonitorados = [
      dxy, us10yLive, sp500, vix, ibov, usdbrl,
      selic, ipca12, diCurto, diLongo, ntnb,
      brent, minerio, ouro,
      fiscalScore, sentB3, sentEua, sentCripto,
      flEstDia, ewzSpot
    ];
    const sinaisDisponiveis = sinaisMonitorados.filter((s) => s.disponivel).length;
    const sinaisVencidos = sinaisMonitorados.filter((s) => s.vencido).length;
    const sinaisDivergentes = sinaisMonitorados.filter((s) => s.divergente).length;
    const coberturaPct = Math.round((sinaisDisponiveis / sinaisMonitorados.length) * 100);
    const confianca = coberturaPct >= 75 && sinaisVencidos === 0 ? 'alta' : (coberturaPct >= 45 ? 'media' : 'baixa');

    const snap = {
      versao: 'v1571',
      geradoEm: new Date(now).toISOString(),
      qualidade: {
        coberturaPct,
        sinaisDisponiveis,
        sinaisEsperados: sinaisMonitorados.length,
        sinaisVencidos,
        sinaisDivergentes,
        confianca
      },
      macroGlobal: { dxy, us10y: us10yLive, sp500, vix, ibov, usdbrl },
      brasil: {
        selic, ipca12, ntnb,
        juroRealExPost,
        juroRealExAnte,
        diCurto: Object.assign({}, diCurto, { vertice: curva[0]?.rotulo || curva[0]?.contrato || null }),
        diLongo: Object.assign({}, diLongo, { vertice: curva[curva.length - 1]?.rotulo || curva[curva.length - 1]?.contrato || null }),
        inclinacaoPb,
        focusIpca: { y2026: focusLast('2026'), y2027: focusLast('2027'), y2028: focusLast('2028') }
      },
      commodities: { brent, wti, minerio, ouro, cobre },
      fiscal: {
        score: fiscalScore,
        faixa: tf.faixa || null,
        rtnMudou: Boolean(arc.rtn_mudou),
        pilares: fiscalPilares
      },
      sentimento: {
        b3: Object.assign({}, sentB3, { label: snt.b3?.label || null }),
        eua: Object.assign({}, sentEua, { label: snt.eua?.label || null }),
        cripto: Object.assign({}, sentCripto, { label: snt.cripto?.label || null }),
        extremos: Array.isArray(r.extremos?.indices) ? r.extremos.indices : []
      },
      fluxo: {
        estrangeiroUltimo: flEstDia,
        estrangeiroMes: flEstMes,
        diasSeguidos: toNum(fl.dias_seguidos),
        sentido: fl.sentido || null,
        ewzSpot,
        ewzIv30
      },
      eventos: {
        disponivel: Array.isArray(r.agenda?.eventos),
        ts: r.agenda?.consultadoEm || null,
        proximos: agEvs
      },
      bruto: {
        sentimento: r.sentimento || null,
        agenda: r.agenda || null,
        juros: r.juros || null,
        fluxo: r.fluxo || null,
        ewz: r.ewz || null,
        arcabouco: r.arcabouco || null
      }
    };

    snap.resumoCompacto = function () {
      const fmtS = (lbl, s, suf) => {
        if (!s || !s.disponivel) return `${lbl}: INDISPONÍVEL`;
        const tag = s.vencido ? ' [VENCIDO]' : (s.divergente ? ' [DIVERGENTE]' : '');
        const vp = s.varPct != null ? ` (${s.varPct >= 0 ? '+' : ''}${s.varPct.toFixed(2)}%)` : '';
        return `${lbl}: ${s.valor}${suf || ''}${vp}${tag}`;
      };
      return {
        geradoEm: snap.geradoEm,
        confianca: snap.qualidade.confianca,
        coberturaPct: snap.qualidade.coberturaPct,
        linhas: [
          [fmtS('DXY', dxy, ''), fmtS('US10Y', us10yLive, '%'), fmtS('S&P 500', sp500, ''), fmtS('VIX', vix, '')].join(' | '),
          [fmtS('IBOV', ibov, ''), fmtS('USD/BRL', usdbrl, ''), fmtS('Selic', selic, '%'), fmtS('DI Curto', diCurto, '%'), fmtS('DI Longo', diLongo, '%')].join(' | '),
          [fmtS('Brent', brent, ''), fmtS('Minério', minerio, ''), fmtS('Ouro', ouro, '')].join(' | '),
          `Fiscal: ${fiscalScore.disponivel ? `${fiscalScore.valor}/100 (${snap.fiscal.faixa || 'N/D'}${snap.fiscal.rtnMudou ? ' · NOVIDADE RTN' : ''})` : 'INDISPONÍVEL'} | Sentimento B3=${sentB3.disponivel ? sentB3.valor : 'N/D'} EUA=${sentEua.disponivel ? sentEua.valor : 'N/D'} Cripto=${sentCripto.disponivel ? sentCripto.valor : 'N/D'}`,
          `Fluxo Estrangeiro B3: ${flEstDia.disponivel ? `${flEstDia.valor} mi (mês ${flEstMes.disponivel ? flEstMes.valor + ' mi' : 'N/D'}, ${snap.fluxo.diasSeguidos ?? '?'}d ${snap.fluxo.sentido || ''})` : 'INDISPONÍVEL'} | ${fmtS('EWZ', ewzSpot, ' USD')}`
        ]
      };
    };

    return snap;
  }

  async function safeFetchJson(url, timeoutMs) {
    if (typeof fetch !== 'function') return null;
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const t = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs || 9000) : null;
    try {
      const res = await fetch(url, { signal: ctrl ? ctrl.signal : undefined, cache: 'no-store' });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    } finally {
      if (t) clearTimeout(t);
    }
  }

  async function carregar(opts) {
    const force = Boolean(opts && opts.force);
    const now = Date.now();
    if (!force && memCache && (now - memCacheAt) < CACHE_TTL_MS) return memCache;
    if (!force && inflight) return inflight;

    inflight = (async () => {
      const [cotIdx, cotFx, cotCmd, cotJur, juros, sentimento, extremos, fluxo, ewz, agenda, arcabouco, focusIpca, macroFiscal] = await Promise.all([
        safeFetchJson(CF_V1 + 'macro?modo=cotacoes&aba=idx', 9000),
        safeFetchJson(CF_V1 + 'macro?modo=cotacoes&aba=fx', 9000),
        safeFetchJson(CF_V1 + 'macro?modo=cotacoes&aba=cmd', 9000),
        safeFetchJson(CF_V1 + 'macro?modo=cotacoes&aba=jur', 9000),
        safeFetchJson(CF_V1 + 'juros', 9000),
        safeFetchJson(CF_V1 + 'sentimento', 9000),
        safeFetchJson(CF_V1 + 'extremos', 9000),
        safeFetchJson(CF_V1 + 'fluxo', 9000),
        safeFetchJson(CF_V1 + 'ewz', 9000),
        safeFetchJson(CF_V1 + 'agenda?semana=0', 9000),
        safeFetchJson('dados-publicos/arcabouco-fiscal.json', 6000),
        safeFetchJson('dados-publicos/focus-ipca.json', 6000),
        safeFetchJson('dados-publicos/macro-fiscal.json', 6000)
      ]);
      const snap = normalizarSnapshot({
        cotIdx, cotFx, cotCmd, cotJur, juros, sentimento, extremos, fluxo, ewz, agenda, arcabouco, focusIpca, macroFiscal
      }, Date.now());
      memCache = snap;
      memCacheAt = Date.now();
      return snap;
    })();

    try {
      return await inflight;
    } finally {
      inflight = null;
    }
  }

  function peek() {
    return memCache;
  }

  return Object.freeze({
    VERSION: 'v1571',
    TTL,
    avaliarSinal,
    reconciliarFontes,
    normalizarSnapshot,
    carregar,
    peek
  });
});
;
/* === src/shared/taxas-registro-v1699.js === */
/* v1699 — Registro único de taxas e indicadores de juros e inflação.
 * Taxa nova no app entra AQUI, com fonte, série, unidade, faixa plausível, idade máxima e conferência cruzada.
 * Ninguém mais escreve taxa fixa no código nem lê o arquivo por conta própria (tests/v1699-taxas-registro.test.cjs trava).
 * Situação de cada taxa:
 *   conferida  → dentro da faixa, no prazo e batendo com a outra conta;
 *   vencida    → último valor oficial, mas passou do prazo (o app mostra a data);
 *   divergente → duas contas não batem (o app avisa);
 *   ausente / fora_da_faixa → sem valor. Nunca vira número inventado.
 * Sem rede e sem DOM: recebe os arquivos já lidos. Roda no app, no Terminal, no Worker e no GitHub Actions. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.DiarioTaxas = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const VERSAO = '1699.1';
  const DIA = 864e5;
  const num = (x) => { if (x === null || x === undefined || x === '' || typeof x === 'boolean') return null; const n = Number(x); return Number.isFinite(n) ? n : null; };
  const r2 = (x) => Math.round(x * 100) / 100;
  /** Aceita 22/12/2026, 2026-12-22 e data com hora. Devolve AAAA-MM-DD. */
  function dataIso(d) {
    if (d == null || d === '') return null;
    if (typeof d === 'number') { const t = new Date(d > 1e12 ? d : d * 1000); return Number.isFinite(+t) ? t.toISOString().slice(0, 10) : null; }
    const s = String(d), b = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s); if (b) return b[3] + '-' + b[2] + '-' + b[1];
    if (/^\d{4}-\d{2}$/.test(s)) return s + '-01';
    return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
  }
  const ult = (s) => (Array.isArray(s) && s.length ? s[s.length - 1] : null);
  const par = (v, data, fonte) => { const n = num(v); return n == null ? null : { v: n, data: dataIso(data), fonte }; };
  const serie = (a, id) => { const p = ult((a.fred?.series || a.fred || {})[id]); return p ? { v: num(p[1]), data: dataIso(p[0]) } : null; };
  const br = (a) => a.macroFiscal?.brasil || a.mf?.brasil || {};
  /** Título IPCA+ com vencimento mais perto de 10 anos: a régua do juro real longo em todo o app. */
  function tituloLongo(ntnb, agora) {
    const L = (ntnb?.titulos || []).map((t) => ({ ...t, anos: (Date.parse(t.vencimento) - agora) / (365.25 * DIA), v: num(t.taxaCompra) ?? num(t.taxaVenda) })).filter((t) => t.v != null && t.anos > 4 && t.anos < 25);
    return L.sort((x, y) => Math.abs(x.anos - 10) - Math.abs(y.anos - 10) || (/semestrais/i.test(x.titulo || '') - /semestrais/i.test(y.titulo || '')))[0] || null;
  }
  const cotacao = (a, nomes) => {
    const l = a.jur?.itens || a.jur?.dados || (Array.isArray(a.jur) ? a.jur : []);
    for (const it of l || []) {
      const k = String(it?.s ?? it?.n ?? it?.nome ?? it?.c ?? '').toUpperCase();
      if (!nomes.some((n) => k === n || k.endsWith(':' + n))) continue;
      return par(it.p ?? it.px ?? it.preco ?? it.valor ?? it.close, it.at ?? it.em ?? it.data ?? a.jur?.em ?? a.jur?.gerado_em ?? null, 'TradingView (dia)');
    }
    return null;
  };

  /* id → { nome, un, serie, faixa:[min,max], idade: dias corridos, ler: [leituras em ordem], confere } */
  const REGISTRO = Object.freeze({
    selic: { nome: 'Selic (meta)', un: '% ao ano', serie: 'Banco Central · SGS 432', faixa: [1, 30], idade: 8,
      ler: [(a) => par(a.juros?.selic?.v ?? a.juros?.selic?.valor, a.juros?.selic?.d ?? a.juros?.selic?.data ?? a.juros?.consultadoEm, 'Banco Central (SGS 432)'), (a) => par(br(a).selic_meta?.valor, br(a).selic_meta?.data, 'Banco Central (SGS 432)')], tolerancia: 0.001 },
    cdi: { nome: 'CDI', un: '% ao ano', serie: 'Banco Central · SGS 4389', faixa: [1, 30], idade: 10,
      ler: [(a) => par(a.juros?.cdi?.v ?? a.juros?.cdi?.valor, a.juros?.cdi?.d ?? a.juros?.cdi?.data, 'Banco Central (SGS 4389)'), (a, L) => (L.selic?.v != null ? { v: r2(L.selic.v - 0.10), data: L.selic.data, fonte: 'Selic − 0,10 (sem o CDI do dia)', calculado: true } : null)], alternativa: true,
      confere: (t, L) => (L.selic?.v == null || (t.v <= L.selic.v + 0.01 && t.v >= L.selic.v - 0.3) ? null : 'CDI fora do intervalo da Selic') },
    ipca12: { nome: 'IPCA em 12 meses', un: '%', serie: 'IBGE · SGS 13522', faixa: [-2, 25], idade: 78,
      ler: [(a) => par(br(a).ipca_12m?.valor, br(a).ipca_12m?.data, 'IBGE via Banco Central'), (a) => par(a.juros?.ipca12?.v, a.juros?.ipca12?.d, 'IBGE via Banco Central')], tolerancia: 0.011 },
    focus12m: { nome: 'IPCA esperado em 12 meses (Focus)', un: '%', serie: 'Banco Central · Olinda', faixa: [0, 20], idade: 16,
      ler: [(a) => par(br(a).focus_ipca_12m?.valor ?? br(a).focus_ipca_12m, br(a).focus_ipca_12m?.data, 'Focus (12 meses)'), (a) => par(a.juros?.focus?.ipca12m?.v, a.juros?.focus?.ipca12m?.data, 'Focus (12 meses)')], alternativa: true },
    juroReal: { nome: 'Juro real (Selic sobre IPCA de 12 meses)', un: '% ao ano', serie: 'Calculado · Fisher', faixa: [-5, 20], idade: 78,
      ler: [(a, L) => (L.selic?.v != null && L.ipca12?.v != null ? { v: r2(((1 + L.selic.v / 100) / (1 + L.ipca12.v / 100) - 1) * 100), data: L.ipca12.data, fonte: 'Selic e IPCA 12 m (Fisher)', calculado: true } : null)],
      confere: (t, L, a) => { const o = num(br(a).juro_real_expost), igual = num(br(a).selic_meta?.valor) === L.selic?.v; return o == null || !igual || Math.abs(o - t.v) <= 0.06 ? null : 'Juro real calculado não bate com o do arquivo oficial'; } },
    ntnb: { nome: 'Tesouro IPCA+ de 10 anos', un: '% real ao ano', serie: 'Tesouro Transparente · vencimento mais perto de 10 anos', faixa: [1, 15], idade: 8,
      ler: [(a, L, agora) => { const t = tituloLongo(a.ntnb, agora); return t ? { v: t.v, data: dataIso(a.ntnb.dataBase || a.ntnb.atualizadoEm), fonte: 'Tesouro IPCA+ ' + String(t.vencimento).slice(0, 4) } : null; }, (a) => par(br(a).ntnb_real?.valor ?? br(a).ntnb_real, br(a).ntnb_real?.data, 'Tesouro (NTN-B)')], alternativa: true },
    fed: { nome: 'Juro básico dos EUA (meio da faixa)', un: '% ao ano', serie: 'FRED · DFEDTARL e DFEDTARU', faixa: [0, 15], idade: 8,
      ler: [(a) => { const u = serie(a, 'DFEDTARU'), l = serie(a, 'DFEDTARL'); if (u?.v == null || l?.v == null) return null; const e = serie(a, 'EFFR'); return { v: (u.v + l.v) / 2, meio: (u.v + l.v) / 2, piso: l.v, teto: u.v, efetiva: e?.v ?? null, data: u.data, fonte: 'Fed (FRED)', texto: fmt(l.v) + '–' + fmt(u.v) + '%' }; }],
      confere: (t) => (Math.abs(t.teto - t.piso - 0.25) > 0.001 ? 'Faixa do Fed sem 0,25 ponto' : t.efetiva != null && (t.efetiva < t.piso - 0.05 || t.efetiva > t.teto + 0.05) ? 'Taxa efetiva fora da faixa do Fed' : null) },
    us10y: { nome: 'Treasury de 10 anos', un: '% ao ano', serie: 'FRED · DGS10', faixa: [0, 15], idade: 8,
      ler: [(a) => cotacao(a, ['US10Y', 'US10A', '^TNX']), (a) => { const p = serie(a, 'DGS10'); return p ? par(p.v, p.data, 'FRED (fechamento)') : null; }], tolerancia: 0.6 },
    us2y: { nome: 'Treasury de 2 anos', un: '% ao ano', serie: 'FRED · DGS2', faixa: [0, 15], idade: 8,
      ler: [(a) => cotacao(a, ['US02Y', 'US2Y', 'US02A']), (a) => { const p = serie(a, 'DGS2'); return p ? par(p.v, p.data, 'FRED (fechamento)') : null; }], tolerancia: 0.6 },
    igpm12: { nome: 'IGP-M em 12 meses', un: '%', serie: 'FGV · SGS 189', faixa: [-12, 45], idade: 78, ler: [(a) => par(br(a).igpm_12m?.valor, br(a).igpm_12m?.data, 'FGV via Banco Central')] },
    ptax: { nome: 'Dólar PTAX', un: 'R$', serie: 'Banco Central · PTAX', faixa: [2, 15], idade: 8, ler: [(a) => par(br(a).dolar_ptax?.valor, br(a).dolar_ptax?.data, 'Banco Central (PTAX)')] },
  });
  const IDS = Object.freeze(Object.keys(REGISTRO));
  function fmt(v, d = 2) { const n = num(v); return n == null ? '—' : n.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }); }

  /** Lê e confere todas as taxas. arquivos: {juros, macroFiscal, fred, jur, ntnb}. */
  function ler(arquivos = {}, agora = Date.now()) {
    const L = {};
    for (const id of IDS) {
      const R = REGISTRO[id], base = { id, nome: R.nome, un: R.un, serie: R.serie };
      const lidas = R.ler.map((f) => { try { return f(arquivos, L, agora); } catch { return null; } }).filter((x) => x && num(x.v) != null);
      const dentro = lidas.filter((x) => x.v >= R.faixa[0] && x.v <= R.faixa[1]);
      if (!dentro.length) { L[id] = { ...base, v: null, data: lidas[0]?.data || null, fonte: lidas[0]?.fonte || null, st: lidas.length ? 'fora_da_faixa' : 'ausente', motivo: lidas.length ? 'Valor ' + fmt(lidas[0].v) + ' fora do possível (' + R.faixa.join(' a ') + ')' : 'A fonte não respondeu' }; continue; }
      // Preferência é a ordem do registro, a não ser que a primeira esteja vencida e a outra não.
      const velho = (x) => x.data == null || agora - Date.parse(x.data) > R.idade * DIA;
      const x = dentro.find((q) => !velho(q)) || dentro.slice().sort((p, q) => String(q.data || '').localeCompare(String(p.data || '')))[0];
      let st = 'conferida', motivo = '';
      if (velho(x)) { st = 'vencida'; motivo = x.data ? 'Último dado de ' + x.data.split('-').reverse().join('/') : 'Fonte sem data'; }
      else {
        const outra = R.alternativa ? null : dentro.find((q) => q !== x && !velho(q) && Math.abs(q.v - x.v) > (R.tolerancia ?? 0.01));
        const c = R.confere ? R.confere(x, L, arquivos) : null;
        // Duas leituras no prazo com valor diferente: vale a de data mais nova; se a data é igual, avisa.
        if (outra && String(outra.data) > String(x.data)) { Object.assign(x, outra); }
        else if (outra && outra.data === x.data) { st = 'divergente'; motivo = 'Duas fontes no mesmo dia: ' + fmt(x.v) + ' e ' + fmt(outra.v); }
        if (c) { st = 'divergente'; motivo = c; }
      }
      L[id] = { ...base, ...x, st, motivo };
    }
    return L;
  }
  const resumo = (L) => { const v = Object.values(L); return { total: v.length, conferidas: v.filter((x) => x.st === 'conferida').length, problemas: v.filter((x) => x.st !== 'conferida').map((x) => ({ id: x.id, nome: x.nome, st: x.st, motivo: x.motivo })) }; };
  return Object.freeze({ VERSAO, REGISTRO, IDS, ler, resumo, tituloLongo, dataIso, fmt });
});
;
/* === src/shared/macro-data-v1818.js === */
/* v1818 — Data de todo número macro, num lugar só.
 * Cada número macro mostra "referente a <mês/ano ou dia>" e "atualizado em <data>". Passou do prazo normal da série
 * (diária, semanal, mensal, trimestral, decisão de juros), ganha o selo VELHO. Sem data conhecida: "data a conferir",
 * nunca a data de hoje.
 * Prazo: o mesmo `idade` do registro de taxas (taxas-registro-v1699.js) quando a série está lá; as outras, abaixo.
 * A conta é a do registro: dias corridos desde a data de referência (mês = dia 1 do mês; trimestre = dia 1 do trimestre).
 * Sem rede, sem timer. Roda no app, no Terminal e no node (testes). */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.DiarioMacroData = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  const VERSAO = 1818;
  const DIA = 864e5;
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const MES_LONGO = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  /* Prazo normal de cada frequência, em dias corridos desde a referência. Mensal = o do IPCA no registro (78). */
  /* Trimestral: o 3º trimestre (julho) só fica velho quando o 4º já devia ter saído (início de março no IBGE). */
  const PRAZO_FREQ = Object.freeze({ diaria: 8, semanal: 16, mensal: 78, trimestral: 250, anual: 500, reuniao: 60 });
  const NOME_FREQ = Object.freeze({ diaria: 'diária', semanal: 'semanal', mensal: 'mensal', trimestral: 'trimestral', anual: 'anual', reuniao: 'por reunião' });
  /* Séries que não estão no registro de taxas (ou que têm prazo próprio). idade em dias. */
  const SERIES = Object.freeze({
    selic: { freq: 'diaria' }, cdi: { freq: 'diaria' }, ipca12: { freq: 'mensal' }, focus12m: { freq: 'semanal' }, juroReal: { freq: 'mensal' },
    ntnb: { freq: 'diaria' }, fed: { freq: 'diaria' }, us10y: { freq: 'diaria' }, us2y: { freq: 'diaria' }, igpm12: { freq: 'mensal' }, ptax: { freq: 'diaria' },
    ipca_mes: { freq: 'mensal', idade: 78 },
    cdi_mensal: { freq: 'mensal', idade: 78 },
    juro_real_exante: { freq: 'semanal', idade: 16 },
    desemprego: { freq: 'mensal', idade: 78 },
    reservas: { freq: 'mensal', idade: 78 },
    /* O Banco Central publica a dívida e o IBC-Br cerca de 6 semanas depois do mês: o mês de outubro sai no fim de dezembro. */
    divida_bruta: { freq: 'mensal', idade: 105 }, divida_liquida: { freq: 'mensal', idade: 105 }, ibc_br: { freq: 'mensal', idade: 105 },
    di1a: { freq: 'diaria' }, dolar: { freq: 'diaria' },
    politica: { freq: 'reuniao', idade: 60 },
    pib: { freq: 'trimestral', idade: 250 },
  });
  const TX = () => root.DiarioTaxas || (typeof require === 'function' ? (() => { try { return require('./taxas-registro-v1699.js'); } catch { return null; } })() : null);
  const fin = (x) => typeof x === 'number' && Number.isFinite(x);
  const pad = (n) => String(n).padStart(2, '0');

  /** Prazo (dias) da série: registro de taxas → catálogo daqui → frequência. */
  function prazo(id, freq) {
    const R = TX()?.REGISTRO?.[id];
    if (R && fin(R.idade)) return R.idade;
    const s = SERIES[id];
    if (s && fin(s.idade)) return s.idade;
    return PRAZO_FREQ[freq || s?.freq || 'mensal'] ?? PRAZO_FREQ.mensal;
  }
  const freqDe = (id, freq) => freq || SERIES[id]?.freq || 'mensal';

  /** Data de referência em AAAA-MM-DD. Mês vira dia 1; trimestre, o dia 1 do trimestre. Aceita 01/10/2026, 2026-10,
   * 10/2026, out/2026, out/26, outubro de 2026, 3º tri/2026, 2026-Q3, T3 2026, 2026, ISO com hora e milissegundos. */
  function refIso(d, freq) {
    if (d == null || d === '' || d === true || d === false) return null;
    let a = null, m = null, di = null;
    if (typeof d === 'number') {
      if (!Number.isFinite(d)) return null;
      const t = new Date(d > 1e12 ? d : d * 1000); if (!Number.isFinite(+t)) return null;
      [a, m, di] = [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()];
    } else {
      const s = String(d).trim().toLowerCase();
      let x;
      if ((x = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s))) [di, m, a] = [+x[1], +x[2], +x[3]];
      else if ((x = /^(\d{4})-(\d{2})-(\d{2})/.exec(s))) [a, m, di] = [+x[1], +x[2], +x[3]];
      else if ((x = /^(\d{4})-(\d{2})$/.exec(s))) [a, m] = [+x[1], +x[2]];
      else if ((x = /^(\d{2})\/(\d{4})$/.exec(s))) [m, a] = [+x[1], +x[2]];
      else if ((x = /^([1-4])\s*[ºo°]?\s*(?:tri(?:mestre)?|t)\s*[/ de]*\s*(\d{2,4})$/.exec(s)) || (x = /^t([1-4])\s*[/ -]?\s*(\d{2,4})$/.exec(s))) { a = +x[2] < 100 ? 2000 + +x[2] : +x[2]; m = (+x[1] - 1) * 3 + 1; }
      else if ((x = /^(\d{4})\s*[-/ ]?\s*q([1-4])$/.exec(s))) { a = +x[1]; m = (+x[2] - 1) * 3 + 1; }
      else if ((x = /^([a-zç]{3,9})\.?\s*(?:\/|de\s+|\s)\s*(\d{2,4})$/.exec(s))) {
        const k = MES.indexOf(x[1].slice(0, 3)); if (k < 0 || (x[1].length > 3 && MES_LONGO[k] !== x[1])) return null;
        m = k + 1; a = +x[2] < 100 ? 2000 + +x[2] : +x[2];
      } else if ((x = /^(\d{4})$/.exec(s))) { a = +x[1]; m = 1; }
      else return null;
    }
    if (!(a > 1900 && a < 2200 && m >= 1 && m <= 12)) return null;
    const f = freq || 'diaria';
    if (f === 'mensal' || di == null) di = 1;
    if (f === 'trimestral') { m = Math.floor((m - 1) / 3) * 3 + 1; di = 1; }
    if (f === 'anual') { m = 1; di = 1; }
    return a + '-' + pad(m) + '-' + pad(di);
  }
  /** "Atualizado em": dia no fuso de São Paulo, de um ISO com hora, de milissegundos ou de uma data simples. */
  function diaSp(x) {
    if (x == null || x === '') return null;
    if (typeof x === 'string' && !/T\d{2}:/.test(x)) return refIso(x, 'diaria');
    const t = typeof x === 'number' ? (x > 1e12 ? x : x * 1000) : Date.parse(x);
    if (!Number.isFinite(t)) return null;
    return new Date(t - 3 * 3600e3).toISOString().slice(0, 10);
  }
  const br = (iso) => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '');
  /** Referência por extenso, do jeito da frequência. */
  function refTexto(iso, freq, curto = false) {
    if (!iso) return '';
    const a = iso.slice(0, 4), m = +iso.slice(5, 7);
    if (freq === 'mensal') return MES[m - 1] + '/' + (curto ? a.slice(2) : a);
    if (freq === 'trimestral') return Math.floor((m - 1) / 3) + 1 + (curto ? 'T' + a.slice(2) : 'º tri/' + a);
    if (freq === 'anual') return a;
    return curto ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + a.slice(2) : br(iso);
  }

  /**
   * Rótulo de data de um número macro.
   * o = { id, freq, ref | data, atualizado, idade } (idade sobrepõe o prazo).
   * Volta { st: 'ok' | 'velho' | 'sem_data', ref, refTxt, refCurto, atualizado, atualizadoTxt, idadeDias, prazo, freq, texto, selo }.
   */
  function rotulo(o = {}, agora = Date.now()) {
    const freq = freqDe(o.id, o.freq), ref = refIso(o.ref !== undefined ? o.ref : o.data, freq), at = diaSp(o.atualizado);
    const p = fin(o.idade) ? o.idade : prazo(o.id, freq);
    const atTxt = at ? 'atualizado em ' + br(at) : '';
    if (!ref) return { st: 'sem_data', ref: null, refTxt: '', refCurto: '', atualizado: at, atualizadoTxt: atTxt, idadeDias: null, prazo: p, freq, velho: false, texto: 'data a conferir' + (atTxt ? ' · ' + atTxt : ''), selo: 'data a conferir' };
    const idadeDias = Math.floor((agora - Date.parse(ref)) / DIA);
    const velho = agora - Date.parse(ref) > p * DIA;
    const refTxt = refTexto(ref, freq);
    const texto = 'referente a ' + refTxt + (atTxt ? ' · ' + atTxt : '');
    return { st: velho ? 'velho' : 'ok', ref, refTxt, refCurto: refTexto(ref, freq, true), atualizado: at, atualizadoTxt: atTxt, idadeDias, prazo: p, freq, velho, texto, selo: velho ? 'VELHO' : '',
      motivo: velho ? 'Passou do prazo normal da série ' + (NOME_FREQ[freq] || freq) + ' (' + p + ' dias depois da referência). Último dado: ' + refTxt + '.' : '' };
  }
  /** Taxa do registro (DiarioDados.macro.*() ou DiarioTaxas.ler) → rótulo. */
  const daTaxa = (t, atualizado, agora) => rotulo({ id: t?.id, ref: t?.data ?? null, atualizado }, agora);
  /** Item do macro-fiscal.json ({valor, data}) → rótulo. */
  const doItem = (id, o, atualizado, agora) => rotulo({ id, ref: o && typeof o === 'object' ? o.data ?? null : null, atualizado }, agora);

  /* Frequência pelo nome do indicador, para tabelas que só têm nome e período (Economia e Juros). */
  const PELO_NOME = [
    [/selic|cdi|ptax|c[aâ]mbio|d[oó]lar|treasury|juros? (de )?\d+ ?anos|10 ?anos|2 ?anos|t[ií]tulo|taxa b[aá]sica|fed funds|policy rate|deposit rate|bank rate/i, 'diaria'],
    [/d[ií]vida|resultado (prim|nomin)|\/ ?pib|% do pib|ibc-?br/i, 'mensal'], // razão sobre o PIB sai todo mês
    [/pib|gdp|trimestr/i, 'trimestral'],
    [/focus|seguro-desemprego|pedidos iniciais|jobless/i, 'semanal'],
  ];
  const freqPeloNome = (nome) => { for (const [re, f] of PELO_NOME) if (re.test(String(nome || ''))) return f; return 'mensal'; };

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /** HTML do rótulo. opts: { curto: só a referência curta (tabela densa), sem: texto quando não há data }. */
  function html(r, opts = {}) {
    css();
    if (!r || r.st === 'sem_data') return '<span class="md1818 md1818-conferir" title="Sem a data de referência da fonte: confira antes de usar.">data a conferir</span>';
    const corpo = opts.curto ? r.refCurto : r.texto;
    const selo = r.velho ? ' <b class="md1818-velho" title="' + esc(r.motivo) + '">VELHO</b>' : '';
    return '<span class="md1818" data-md1818="' + r.st + '" title="' + esc(r.texto + (r.motivo ? '. ' + r.motivo : '')) + '">' + esc(corpo) + '</span>' + selo;
  }
  /** Texto puro (IA, PDF, Telegram): "referente a out/2026 · atualizado em 30/12/2026 · VELHO". */
  const texto = (r) => (!r || r.st === 'sem_data' ? 'data a conferir' : r.texto + (r.velho ? ' · VELHO' : ''));

  const ESTILO = '.md1818{color:var(--gf-tx2,inherit);font-variant-numeric:tabular-nums}.md1818-conferir{font-style:italic}'
    + '.md1818-velho{display:inline-block;margin-left:4px;padding:0 5px;border:1px solid var(--gf-amb-tx,#D97706);border-radius:6px;color:var(--gf-tx,inherit);font-size:11px;font-weight:800;letter-spacing:.04em;line-height:16px;vertical-align:1px}';
  function css() {
    const d = root.document; if (!d?.head || d.getElementById('md1818')) return;
    const s = d.createElement('style'); s.id = 'md1818'; s.textContent = ESTILO; d.head.appendChild(s);
  }

  return Object.freeze({ VERSAO, PRAZO_FREQ, SERIES, prazo, freqDe, refIso, refTexto, diaSp, rotulo, daTaxa, doItem, freqPeloNome, html, texto, css, ESTILO });
});
;
/* === src/shared/dados-certificados-v1699.js === */
/* v1699 — Fiscal dos Dados: ficha única, motor único de indicadores, provas e certificado.
 * CLAUDE.md §9.1. Um número só chega a um PDF, a um ranking ou a uma nota depois de passar por aqui.
 *   ficha()        junta as fontes oficiais de um ativo, já com moeda, período e origem
 *   indicadores()  uma fórmula por indicador (FORMULAS); ninguém mais calcula por conta própria
 *   provar()       provas de matemática, tempo, moeda e coerência; o que falha não aparece e não vota
 *   certificar()   foto congelada: mesmos dados + mesma versão das fórmulas = mesmo resultado e mesmo código
 *   aplicar()      põe o resultado na linha que Rankings, Comparativo, Duelo e fichas já usam
 * Situações: ok · na (não se aplica: prejuízo, banco) · conf (em conferência: prova falhou) · cob (faltam dados)
 *            · unica (uma fonte só, sem segunda conta). "desf" marca número válido e ruim (caixa negativo): vale e vota.
 * Fluxo = 12 meses. Saldo = último balanço. ROE e ROIC usam o saldo final. Anual nunca entra no lugar de 12 meses.
 * Funções puras, sem rede e sem DOM. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.DiarioFiscal = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const FORMULAS_VERSAO = 'F1758.1';
  const DIA = 864e5, IR = 0.34, IR_US = 0.21;
  const num = (x) => { if (x === null || x === undefined || x === '' || typeof x === 'boolean') return null; const n = Number(x); return Number.isFinite(n) ? n : null; };
  const r = (x, d = 2) => (num(x) == null ? null : Number(Number(x).toFixed(d)));
  const difere = (a, b) => (num(a) == null || num(b) == null ? null : a === b ? 0 : Math.abs(a - b) / Math.max(Math.abs(a), Math.abs(b), 1e-9));
  /** Uso do caixa depois do caixa livre (linhas próprias do fluxo de caixa da CVM). */
  const DESTINO = Object.freeze(['jurf', 'jurop', 'jurad', 'arrop', 'jmix', 'arr', 'dvd', 'rcp', 'aq', 'vd']);
  const br = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : 'sem data');
  /** Ações que formam cada unit. IGTI11 fica fora: a PN tem direito econômico diferente da ON. */
  const UNITS = Object.freeze({ BPAC11: 3, SANB11: 2, KLBN11: 5, TAEE11: 3, ALUP11: 3, ENGI11: 5, SAPR11: 5, BRBI11: 3 });

  const FORMULAS = Object.freeze({
    lpa: 'lucro do controlador em 12 meses ÷ ações', vpa: 'patrimônio do controlador ÷ ações',
    pl: 'cotação ÷ lucro por ação de 12 meses', pvp: 'cotação ÷ patrimônio por ação',
    roe: 'lucro do controlador em 12 meses ÷ patrimônio do controlador no último balanço',
    roic: 'EBIT de 12 meses × (1 − 34%) ÷ (patrimônio + dívida bruta − caixa)',
    margem_liquida: 'lucro do controlador ÷ receita, 12 meses', margem_ebitda: '(EBIT + depreciação) ÷ receita, 12 meses',
    ev_ebitda: '(valor de mercado + dívida bruta − caixa) ÷ EBITDA de 12 meses', div_liq_ebitda: '(dívida bruta − caixa) ÷ EBITDA de 12 meses',
    fcf_yield: '(caixa das operações − investimento) ÷ valor de mercado, 12 meses', conversao: 'caixa das operações ÷ lucro, 12 meses',
    dividend_yield: 'proventos com data com nos últimos 12 meses ÷ cotação', payout: 'proventos de 12 meses ÷ lucro por ação de 12 meses',
    dividendo_pago: 'dividendos e juros sobre capital pagos em 12 meses, pelo fluxo de caixa ÷ número de ações ÷ preço',
    cresc_receita: 'receita dos 4 últimos trimestres ÷ 4 anteriores − 1', cresc_lucro: 'lucro dos 4 últimos trimestres ÷ 4 anteriores − 1',
    graham: '√(22,5 × lucro por ação × patrimônio por ação)', bazin: 'proventos de 12 meses, na quantidade de ações de hoje, ÷ 6%',
    /* v1754: a ficha completa. Mesma regra: fluxo de 12 meses, saldo do último balanço, preço da própria classe. */
    margem_bruta: '(receita − custo das vendas) ÷ receita, 12 meses', margem_ebit: 'EBIT ÷ receita, 12 meses',
    roa: 'lucro do controlador em 12 meses ÷ ativo total', roce: 'EBIT de 12 meses ÷ (ativo total − passivo circulante)', giro_ativo: 'receita de 12 meses ÷ ativo total',
    p_receita: 'cotação ÷ receita por ação de 12 meses', p_ebitda: 'cotação ÷ EBITDA por ação de 12 meses', p_ebit: 'cotação ÷ EBIT por ação de 12 meses', p_ativo: 'cotação ÷ ativo por ação', p_cap_giro: 'cotação ÷ (ativo circulante − passivo circulante) por ação',
    ev_ebit: '(valor de mercado + dívida bruta − caixa) ÷ EBIT de 12 meses', div_liq_ebit: '(dívida bruta − caixa) ÷ EBIT de 12 meses',
    div_liq_pl: '(dívida bruta − caixa) ÷ patrimônio', div_bruta_pl: 'dívida bruta ÷ patrimônio', liq_corrente: 'ativo circulante ÷ passivo circulante',
    pl_ativo: 'patrimônio ÷ ativo total', passivo_ativo: '(ativo total − patrimônio) ÷ ativo total',
    cagr5_receita: 'crescimento médio anual da receita nos 5 últimos exercícios fechados', cagr5_lucro: 'crescimento médio anual do lucro nos 5 últimos exercícios fechados',
    f_score: 'pontos de Piotroski: 9 perguntas de lucro, caixa, dívida e eficiência entre os 2 últimos exercícios fechados',
  });
  /** v1754: o que entrou com a ficha completa. */
  const NOVOS = Object.freeze(['margem_bruta', 'margem_ebit', 'roa', 'roce', 'giro_ativo', 'p_receita', 'p_ebitda', 'p_ebit', 'p_ativo', 'p_cap_giro', 'ev_ebit', 'div_liq_ebit', 'div_liq_pl', 'div_bruta_pl', 'liq_corrente', 'pl_ativo', 'passivo_ativo', 'cagr5_receita', 'cagr5_lucro', 'f_score']);
  const NOMES = Object.freeze({ lpa: 'Lucro por ação', vpa: 'Patrimônio por ação', pl: 'P/L', pvp: 'P/VP', roe: 'ROE', roic: 'ROIC', margem_liquida: 'Margem líquida', margem_ebitda: 'Margem EBITDA', ev_ebitda: 'EV/EBITDA', div_liq_ebitda: 'Dívida líquida ÷ EBITDA', fcf_yield: 'Caixa livre ÷ valor de mercado', conversao: 'Caixa ÷ lucro', dividend_yield: 'Dividendo anunciado', dividendo_pago: 'Dividendo pago', payout: 'Payout', cresc_receita: 'Crescimento da receita', cresc_lucro: 'Crescimento do lucro', graham: 'Graham', bazin: 'Bazin', ev_fcf: 'EV/caixa livre', fcf_margin: 'Margem de caixa livre', peg_ratio: 'PEG', margem_bruta: 'Margem bruta', margem_ebit: 'Margem EBIT', roa: 'ROA', roce: 'ROCE', giro_ativo: 'Giro do ativo', p_receita: 'P/Receita', p_ebitda: 'P/EBITDA', p_ebit: 'P/EBIT', p_ativo: 'P/Ativo', p_cap_giro: 'P/Capital de giro', ev_ebit: 'EV/EBIT', div_liq_ebit: 'Dívida líquida ÷ EBIT', div_liq_pl: 'Dívida líquida ÷ patrimônio', div_bruta_pl: 'Dívida bruta ÷ patrimônio', liq_corrente: 'Liquidez corrente', pl_ativo: 'Patrimônio ÷ ativos', passivo_ativo: 'Passivos ÷ ativos', cagr5_receita: 'Receita em 5 anos (ao ano)', cagr5_lucro: 'Lucro em 5 anos (ao ano)', f_score: 'F-Score (Piotroski)' });
  const INDICADORES = Object.freeze(Object.keys(FORMULAS));

  /* ------------------------------------------------------------------ FICHA */
  const seguidos = (tri, n) => { if (!Array.isArray(tri) || tri.length < n) return false; for (let i = 1; i < n; i++) { const d = (Date.parse(tri[i - 1].t) - Date.parse(tri[i].t)) / DIA; if (d < 80 || d > 100) return false; } return true; };
  const soma = (tri, de, ate, k) => { let s = 0; for (let i = de; i < ate; i++) { const v = num(tri[i]?.[k]); if (v == null) return null; s += v; } return s; };
  /** Proventos por ação, pela data com, 12 meses até hoje. */
  function proventosDoCodigo(lista, tk) {
    const cl = (/^[A-Z0-9]{4}(\d{1,2})$/.exec(tk) || [])[1], NUM = { ON: '3', PN: '4', PNA: '5', PNB: '6', PNC: '7', PND: '8', UNT: '11', UNIT: '11' }, classe = (x) => NUM[String(x).toUpperCase()] || String(x);
    const T = (lista || []).filter((p) => p && p.com && num(p.v) > 0), da = (c) => T.filter((p) => p.cl && classe(p.cl) === c);
    // Linha sem classe é de outro papel da companhia (recibo) e repete o valor: só vale quando não há a da classe.
    let L = da(cl); if (!L.length && cl === '11' && UNITS[tk]) L = da('3').map((p) => ({ ...p, v: num(p.v) * UNITS[tk], cl: '11' })); if (!L.length) L = T.filter((p) => !p.cl);
    // A B3 às vezes repete a linha. Igual em tudo, inclusive no pagamento, conta uma vez; sem data de pagamento pode ser parcela e fica.
    const vistos = new Set();
    return L.filter((p) => { if (!p.pag) return true; const k = [p.tipo, p.com, p.pag, p.ap, p.v, p.ref].join('|'); if (vistos.has(k)) return false; vistos.add(k); return true; });
  }
  /** v1758: eventos que mudam a quantidade de ações: [{com, m}], sem repetição (a B3 repete a linha para cada papel).
   * Grupamento vem como razão (0,1 = dez viraram uma); desdobramento e bonificação, como percentual de ações novas (400 = uma virou cinco). */
  const multEvento = (s) => (/GRUPA/i.test(s.tipo) ? num(s.f) : /DESDOB|BONIF/i.test(s.tipo) ? 1 + num(s.f) / 100 : null);
  function eventosAcoes(spl, tk) { const cl = (/^[A-Z0-9]{4}(\d{1,2})$/.exec(tk) || [])[1], v = new Set(); return (spl || []).filter((s) => s.com && multEvento(s) > 0 && (!s.cl || s.cl === cl)).filter((s) => { const k = s.tipo + s.com + s.f; if (v.has(k)) return false; v.add(k); return true; }).map((s) => ({ com: s.com, m: multEvento(s), tipo: s.tipo })); }
  /** v1758: proventos do código com vj, o valor na quantidade de ações de hoje. A cotação já cai no desdobramento; o provento antigo tem de cair junto. */
  function proventosCorrigidos(lista, tk, spl, hoje) {
    const h = hoje || new Date().toISOString().slice(0, 10), ev = eventosAcoes(spl, tk);
    return proventosDoCodigo(lista, tk).map((p) => ({ ...p, vj: num(p.v) / ev.filter((e) => e.com >= p.com && e.com < h).reduce((f, e) => f * e.m, 1) }));
  }
  function proventos12m(lista, tk, hoje, spl) {
    const de = new Date(Date.parse(hoje) - 365 * DIA).toISOString().slice(0, 10), L = proventosCorrigidos(lista, tk, spl, hoje);
    return { itens: L.filter((p) => p.com > de && p.com <= hoje), total: L.length };
  }
  /** v1754: contas que a ficha completa usa. Só viajam quando a CVM traz. */
  const BASE_NOVA = Object.freeze(['cpv', 'ir', 'fci', 'fcn', 'ac', 'pc', 'pnc']);
  /** Exercício mais novo e o de 5 anos antes. Salto de receita no caminho = outra empresa (fusão, cisão): não se compara. */
  function cinco(anual) {
    const A = anual || {}, u = Math.max(...Object.keys(A).filter((y) => num(A[y]?.rec) != null || num(A[y]?.luc) != null).map(Number)); if (!Number.isFinite(u) || !A[u - 5]) return null;
    let mudou = false; for (let i = 0; i < 5; i++) { const x = num(A[u - i]?.rec), y = num(A[u - i - 1]?.rec); if (x > 0 && y > 0 && (x / y > 2.2 || x / y < 0.45)) mudou = true; }
    return { a: u, rec: [num(A[u - 5].rec), num(A[u]?.rec)], luc: [num(A[u - 5].luc), num(A[u]?.luc)], ...(mudou ? { mudou: 1 } : {}) };
  }
  /** Piotroski com os balanços anuais. b: 1 sim, 0 não, null sem dado, na ordem das perguntas (PIO). Menos de 8 respostas = sem nota. */
  const PIO = Object.freeze(['Lucro no ano', 'Caixa das operações positivo', 'Lucro sobre ativos subiu', 'Caixa maior que o lucro', 'Dívida sobre ativos não subiu', 'Liquidez corrente subiu', 'Não emitiu ações', 'Margem bruta subiu', 'Giro do ativo subiu']);
  function piotroski(anual, fin) {
    if (fin) return null; const A = anual || {}, u = Math.max(...Object.keys(A).map(Number)), h = A[u], o = A[u - 1]; if (!h || !o) return null;
    const dv = (x, y) => (num(x) != null && num(y) > 0 ? x / y : null), mais = (x, y) => (x == null || y == null ? null : x > y ? 1 : 0), mb = (e) => (num(e.cpv) > 0 && num(e.rec) > 0 ? 1 - e.cpv / e.rec : null);
    const na = num(h.acoes), nb = num(o.acoes), q = na > 0 && nb > 0 ? na / nb : null; // desdobramento e grupamento mudam a conta sem emitir: sem resposta
    const da = dv(h.div, h.at), db = dv(o.div, o.at), b = [
      num(h.luc) == null ? null : h.luc > 0 ? 1 : 0, num(h.fco) == null ? null : h.fco > 0 ? 1 : 0, mais(dv(h.luc, h.at), dv(o.luc, o.at)), num(h.fco) == null || num(h.luc) == null ? null : h.fco > h.luc ? 1 : 0,
      da == null || db == null ? null : da <= db ? 1 : 0, mais(dv(h.ac, h.pc), dv(o.ac, o.pc)), q == null || q > 1.45 || q < 0.6 ? null : q <= 1.01 ? 1 : 0, mais(mb(h), mb(o)), mais(dv(h.rec, h.at), dv(o.rec, o.at))];
    const t = b.filter((x) => x != null).length; return { a: u, n: b.reduce((s, x) => s + (x || 0), 0), t, b };
  }
  /** Ficha de uma ação da B3. a: {cvm12, completa, extra, proventos (opcional, já do código)}. Tudo em reais. */
  function fichaBR(tk, a = {}, o = {}) {
    const c = a.cvm12 || null, x = a.extra || {}, f = a.completa || {}, hoje = o.hoje || new Date().toISOString().slice(0, 10);
    // Trimestre todo zerado é demonstração em branco, não resultado zero.
    const tri = (f.tri || []).slice(0, 8).filter((q) => num(q.rec) || num(q.luc)), t4 = seguidos(tri, 4), t8 = seguidos(tri, 8);
    const F = { tk, mk: 'BR', moeda: 'BRL', cnpj: a.cnpj || null, ate: c?.ate || null, form: c?.form || null, doc_v: c?.v ?? null, doc_em: c?.em || null, link: c?.link || null, grupo: c?.g || null, fin: !!o.financeiro, unit: UNITS[tk] || (/11$/.test(tk) ? null : 1) };
    for (const k of ['rec', 'ebit', 'luc', 'lucc', 'fco', 'capex', 'da', 'at', 'pl', 'plm', 'cx', 'div']) F[k] = num(c?.[k]);
    for (const k of BASE_NOVA) if (num(c?.[k]) != null) F[k] = num(c[k]);
    { const q = cinco(a.anual); if (q) F.c5 = q; const t = piotroski(a.anual, F.fin); if (t) F.pio = t; }
    F.plc = F.pl == null ? null : F.pl - (F.plm || 0);
    if (F.div == null && F.pl != null && !F.fin) F.div = null;
    F.acoes = num(x.acoes?.n); F.acoes_em = x.acoes?.data || null;
    F.acoes_fre = num(x.ff?.acoes) > 0 && num(x.ff?.pct) > 0 ? x.ff.acoes / (x.ff.pct / 100) : null;
    F.tri = tri.map((q) => ({ t: q.t, rec: num(q.rec), luc: num(q.luc), pl: num(q.pl) }));
    F.rec_tri = t4 ? soma(tri, 0, 4, 'rec') : null; F.luc_tri = t4 ? soma(tri, 0, 4, 'luc') : null;
    F.rec_ant = t8 ? soma(tri, 4, 8, 'rec') : null; F.luc_ant = t8 ? soma(tri, 4, 8, 'luc') : null;
    /* v1704: total digitado errado pela companhia (Tenda, Santander): vale a soma das partes quando os quatro trimestres confirmam. */
    if (num(c?.alt?.luc) != null && num(c.alt.lucc) != null && F.luc_tri && F.luc != null) { const d = (v) => Math.abs(v / F.luc_tri - 1), n = d(c.alt.luc); if (n <= 0.01 && n < d(F.luc) / 3 && d(F.luc) > 0.02) { F.luc = c.alt.luc; F.lucc = c.alt.lucc; F.partes = 1; } }
    if (Array.isArray(a.proventos ?? f.prov)) { const p = proventos12m(a.proventos ?? f.prov, tk, hoje, a.spl ?? f.spl); F.prov12 = r(p.itens.reduce((s, q) => s + q.vj, 0), 6); F.prov_n = p.itens.length; F.prov_hist = p.total; } else { F.prov12 = null; F.prov_n = 0; F.prov_hist = 0; }
    // Exercícios fechados, do mais antigo ao mais novo: só servem de histórico (mediana), nunca de 12 meses.
    F.anos = Object.keys(a.anual || {}).sort().slice(-5).map((y) => { const q = a.anual[y]; return { a: Number(y), rec: num(q.rec), luc: num(q.luc), fcl: num(q.fco) != null && num(q.capex) != null ? q.fco - q.capex : null }; });
    F.reap = c?.reap || null; if (c?.ret) F.ret = c.ret; if (a.cf || c?.cf) F.cf = a.cf || c.cf;
    // v1700: destino do caixa e rastro de cada conta. Só entram quando a CVM traz; ausente não vira zero.
    for (const k of DESTINO) if (num(c?.[k]) != null && c[k] >= 0) F[k] = num(c[k]);
    for (const k of ['doc', 'dfp', 'pc', 'ct', 'fz']) if (c?.[k]) F[k] = c[k];
    F.fontes = { resultado: 'CVM ' + (F.form || '') + ' · 12 meses até ' + br(F.ate), balanco: 'CVM ' + (F.form || '') + ' de ' + br(F.ate), proventos: 'B3, pela data com', acoes: F.acoes_em ? 'CVM, ' + br(F.acoes_em) : null };
    return F;
  }

  /** Banco, corretora e seguradora pelo código SIC da SEC. Bolsa, bandeira de cartão e gestora ficam como empresa comum. */
  const finUS = (sic) => { const n = num(sic); return n != null && ((n >= 6020 && n <= 6199) || n === 6211 || (n >= 6300 && n <= 6399)); };
  /** Ficha de uma ação dos EUA. x: conta de 12 meses do sec-12m.json (10-K e 10-Q). Tudo em dólares. */
  function fichaUS(tk, x, o = {}) {
    if (!x || !x.ate) return null;
    const F = { tk, mk: 'US', moeda: 'USD', cnpj: null, cik: x.cik || null, ate: x.ate, form: x.form || null, doc_v: null, doc_em: x.em || null, doc: x.doc || null, grupo: 'con', sic: num(x.sic), fin: o.financeiro === true || finUS(x.sic), unit: 1 };
    for (const k of ['rec', 'ebit', 'luc', 'lucc', 'fco', 'capex', 'da', 'at', 'pl', 'plm', 'pref', 'imp', 'cx', 'div', 'arro', 'desc', 'sbc']) F[k] = num(x[k]);
    F.plc = F.pl == null ? null : F.pl - (F.plm || 0) - (F.pref || 0);
    F.acoes = num(x.acoes) > 0 ? x.acoes : null; F.acoes_em = x.acoes_em || null; F.acoes_fre = num(x.dil) > 0 ? x.dil : null;
    const tri = (x.tri || []).slice(0, 8), t4 = seguidos(tri, 4), t8 = seguidos(tri, 8);
    F.tri = tri.map((q) => ({ t: q.t, rec: num(q.rec), luc: num(q.luc), pl: num(q.pl) }));
    F.rec_tri = t4 ? soma(tri, 0, 4, 'rec') : null; F.luc_tri = t4 ? soma(tri, 0, 4, 'luc') : null; F.rec_ant = t8 ? soma(tri, 4, 8, 'rec') : null; F.luc_ant = t8 ? soma(tri, 4, 8, 'luc') : null;
    F.prov12 = num(x.dpa) != null && x.dpa >= 0 ? x.dpa : null; F.prov_n = 0; F.prov_hist = 0;
    F.anos = Object.keys(x.anos || {}).sort().slice(-5).map((y) => { const q = x.anos[y]; return { a: Number(y), rec: num(q.rec), luc: num(q.luc), fcl: num(q.fco) != null && num(q.capex) != null ? q.fco - q.capex : null }; });
    F.reap = x.reap || null; for (const k of ['jurop', 'dvd', 'rcp', 'aq']) if (num(x[k]) != null && x[k] >= 0) F[k] = num(x[k]);
    if (x.ret) F.ret = x.ret; if (x.cf) F.cf = x.cf; if (x.pc) F.pc = x.pc; if (x.ct) F.ct = x.ct; if (x.anual) F.dfp = x.anual;
    F.fontes = { resultado: 'SEC ' + (F.form || '') + ' · 12 meses até ' + br(F.ate), balanco: 'SEC ' + (F.form || '') + ' de ' + br(F.ate), proventos: 'SEC, declarados em 12 meses', acoes: F.acoes_em ? 'SEC, ' + br(F.acoes_em) : null };
    return F;
  }

  /* v1703: trava de mudança brusca. Número que muda muito sem documento novo é erro de leitura até prova em contrário: fica o
   * anterior, marcado, e o novo só entra depois de aparecer igual em 3 rondas. Documento novo ou coletor novo (coleta) passa direto. */
  const TRAVADOS = Object.freeze(['rec', 'ebit', 'luc', 'lucc', 'fco', 'capex', 'da', 'pl', 'plm', 'cx', 'div', 'acoes', 'dpa']), TRAVA_PCT = 0.15, TRAVA_RONDAS = 3;
  function travar(ant, nov, o = {}) {
    if (!ant || !nov || o.mesmaColeta === false || ant.ate !== nov.ate || ant.doc !== nov.doc || (ant.v ?? null) !== (nov.v ?? null)) return nov;
    const base = at(nov), m = {}; for (const k of TRAVADOS) { const a = num(ant[k]), b = num(nov[k]); if (a == null && b == null) continue; const d = a == null || b == null ? 1 : difere(a, b), peso = Math.max(Math.abs(a || 0), Math.abs(b || 0)); if (d > TRAVA_PCT && (k === 'acoes' || k === 'dpa' || !(base > 0) || peso > base * 0.002)) m[k] = [a, b]; }
    if (!Object.keys(m).length) return nov;
    const igual = ant.ret && JSON.stringify(ant.ret.m) === JSON.stringify(m), n = igual ? ant.ret.n + 1 : 1; if (n >= TRAVA_RONDAS) return nov;
    return { ...ant, ret: { n, em: igual ? ant.ret.em : o.hoje || null, m } };
  }
  const at = (x) => num(x?.at);

  /* ---------------------------------------------------------------- PROVAS */
  const P = (id, grupo, nome, ok, detalhe, afeta = [], grave = true) => ({ id, grupo, nome, ok, detalhe: detalhe || '', afeta, grave });
  const FLUXO = ['margem_bruta', 'margem_ebit', 'roa', 'roce', 'giro_ativo', 'p_receita', 'p_ebitda', 'p_ebit', 'ev_ebit', 'div_liq_ebit', 'lpa', 'pl', 'roe', 'roic', 'margem_liquida', 'margem_ebitda', 'ev_ebitda', 'div_liq_ebitda', 'fcf_yield', 'conversao', 'payout', 'graham', 'cresc_receita', 'cresc_lucro'];
  const SALDO = ['p_ativo', 'p_cap_giro', 'div_liq_pl', 'div_bruta_pl', 'liq_corrente', 'pl_ativo', 'passivo_ativo', 'vpa', 'pvp', 'roe', 'roic', 'ev_ebitda', 'div_liq_ebitda', 'graham'];
  /** Quantas ações valem para dividir lucro e patrimônio: três contas têm de apontar para o mesmo número. */
  function escolheAcoes(F, preco, tv) {
    const cap = num(tv?.cap), n = F.acoes, vota = [];
    const perto = (a, b, tol = 0.2) => a > 0 && b > 0 && Math.abs(a / b - 1) <= tol;
    if (F.mk === 'US') { // v1702: capa do 10-Q ou 10-K; desdobramento depois do balanço e empresa sem contagem única usam o valor de mercado
      const m = cap > 0 && preco > 0 ? cap / preco : null, pelaVp = num(tv?.pvp) > 0 && F.plc > 0 && preco > 0 ? F.plc / (preco / tv.pvp) : null, peloPl = num(tv?.pl) > 0 && F.lucc > 0 && preco > 0 ? F.lucc * tv.pl / preco : null;
      if (n > 0 && (perto(n, m) || perto(n, peloPl, 0.1) || perto(n, pelaVp, 0.1))) return { n, fonte: 'SEC, capa do documento', ok: true, capOk: false };
      if (m && (perto(m, pelaVp, 0.12) || perto(m, peloPl, 0.12))) return { n: m, fonte: 'TradingView, valor de mercado ÷ cotação', ok: true, capOk: true, sec: true };
      return { n: n || m, fonte: 'SEC, capa do documento', ok: n > 0 && (m || pelaVp || peloPl) ? false : null, capOk: false };
    }
    const peloCap = cap > 0 && preco > 0 ? cap / preco : null, u = F.unit;
    const pelaVpa = num(tv?.pvp) > 0 && F.plc > 0 && preco > 0 && u ? F.plc / (preco / tv.pvp) * u : null;
    const cand = [[n, 'CVM'], [F.acoes_fre, 'CVM, formulário de referência']].filter((c) => c[0] > 0);
    for (const [v, fonte] of cand) {
      const oks = [perto(v, peloCap, 0.3) && u === 1, perto(v, pelaVpa), cand.some((q) => q[0] !== v && perto(q[0], v, 0.1))].filter(Boolean).length;
      vota.push({ v, fonte, oks });
    }
    vota.sort((a, b) => b.oks - a.oks);
    const w = vota[0]; if (!w) return { n: null, fonte: null, ok: null, capOk: false };
    /* v1701: as duas fontes da CVM concordarem entre si não basta quando valor de mercado e P/VP dizem outra coisa: há companhia em
     * que a ON tem direito econômico menor que o da PN (Track & Field: P/L saía 54,9 e é perto de 9). A exceção é a ação de quem
     * tem unit: ali a segunda fonte conta units no lugar de ações. */
    const temUnit = !!UNITS[String(F.tk || '').slice(0, 4) + '11'];
    if (!temUnit && peloCap && pelaVpa && !perto(w.v, peloCap, 0.3) && !perto(w.v, pelaVpa, 0.3)) return { n: w.v, fonte: w.fonte, ok: false, capOk: false };
    return { n: w.v, fonte: w.fonte, ok: w.oks > 0 ? true : (peloCap || pelaVpa ? false : null), capOk: u === 1 && perto(w.v, peloCap, 0.3) };
  }
  function mediaPeriodo(F, hoje) { return F.ate ? (Date.parse(hoje) - Date.parse(F.ate)) / DIA : null; }
  /** Calcula os indicadores e roda as provas. tv: segunda fonte {cap, pl, pvp, roe, margem_liquida, fcf_yield, ev_ebitda}. */
  function provar(F, preco, tv = {}, o = {}) {
    const hoje = o.hoje || new Date().toISOString().slice(0, 10), pv = [], A = escolheAcoes(F, preco, tv), I = {};
    const poe = (k, v, st = 'ok', motivo = '', extra = {}) => { I[k] = { v: v == null ? null : r(v, Math.abs(v) < 1 ? 4 : 2), st: v == null && st === 'ok' ? 'cob' : st, motivo: v == null && st === 'ok' ? motivo || 'Faltam dados oficiais' : st === 'ok' ? '' : motivo, ...extra }; };
    const n = A.n, u = F.unit, porAcao = n > 0 && u ? u / n : null;
    const cap = A.capOk ? num(tv.cap) : n > 0 && u ? preco * n / u : num(tv.cap);
    const lpa = F.lucc != null && porAcao ? F.lucc * porAcao : null, vpa = F.plc != null && porAcao ? F.plc * porAcao : null;
    const us = F.mk === 'US', IRx = us ? IR_US : IR, pref = F.pref || 0; // nos EUA a baixa contábil de ágio volta no EBITDA: não é caixa
    const ebitda = F.ebit != null && F.da != null ? F.ebit + F.da + (F.imp || 0) : null, dl = F.div != null && F.cx != null ? F.div - F.cx : null;
    const fcl = F.fco != null && F.capex != null ? F.fco - F.capex : null, holding = F.lucc > 0 && F.rec != null && F.rec < F.lucc;
    const semN = !u ? 'Unit com direitos diferentes entre as ações' : 'Número de ações não encontrado';
    const semAnual = 'A companhia não abriu esse número no balanço';

    poe('lpa', lpa, 'ok', F.lucc == null ? 'Lucro de 12 meses do controlador não fecha' : semN); poe('vpa', vpa, 'ok', semN);
    if (F.lucc != null && F.lucc <= 0) poe('pl', null, 'na', 'Prejuízo em 12 meses'); else poe('pl', lpa > 0 ? preco / lpa : null, 'ok', I.lpa.motivo);
    if (F.plc != null && F.plc <= 0) { for (const k of ['pvp', 'roe', 'graham']) poe(k, null, 'na', 'Patrimônio negativo'); } else {
      poe('pvp', vpa > 0 ? preco / vpa : null, 'ok', I.vpa.motivo);
      poe('roe', F.lucc != null && F.plc > 0 ? F.lucc / F.plc * 100 : null, 'ok', I.lpa.motivo, F.lucc < 0 ? { desf: true } : {});
      if (F.lucc != null && F.lucc <= 0) poe('graham', null, 'na', 'Prejuízo em 12 meses'); else poe('graham', lpa > 0 && vpa > 0 ? Math.sqrt(22.5 * lpa * vpa) : null, 'ok', I.lpa.motivo || I.vpa.motivo);
    }
    if (F.fin) { for (const k of ['roic', 'margem_liquida', 'margem_ebitda', 'ev_ebitda', 'div_liq_ebitda', 'fcf_yield', 'conversao']) poe(k, null, 'na', 'Não se aplica a banco e seguradora'); } else {
      if (holding) for (const k of ['margem_liquida', 'margem_ebitda', 'roic', 'ev_ebitda', 'div_liq_ebitda']) poe(k, null, 'na', 'Holding: o lucro vem das empresas em que tem participação'); else {
        const inv = F.pl != null && dl != null ? F.pl + dl : null;
        if (inv != null && inv <= 0) poe('roic', null, 'na', 'Capital investido negativo'); else poe('roic', F.ebit != null && inv > 0 ? F.ebit * (1 - IRx) / inv * 100 : null, 'ok', semAnual, F.ebit < 0 ? { desf: true } : {});
        poe('margem_liquida', F.lucc != null && F.rec > 0 ? F.lucc / F.rec * 100 : null, 'ok', I.lpa.motivo, F.lucc < 0 ? { desf: true } : {});
        poe('margem_ebitda', ebitda != null && F.rec > 0 ? ebitda / F.rec * 100 : null, 'ok', semAnual);
        if (ebitda != null && ebitda <= 0) for (const k of ['ev_ebitda', 'div_liq_ebitda']) poe(k, null, 'na', 'EBITDA negativo'); else {
          poe('ev_ebitda', cap > 0 && dl != null && ebitda > 0 ? (cap + (F.plm || 0) + pref + dl) / ebitda : null, 'ok', semAnual);
          poe('div_liq_ebitda', dl != null && ebitda > 0 ? dl / ebitda : null, 'ok', semAnual);
        }
      }
      poe('fcf_yield', fcl != null && cap > 0 ? fcl / cap * 100 : null, 'ok', semAnual, fcl < 0 ? { desf: true } : {});
      if (F.luc != null && F.luc <= 0) poe('conversao', null, 'na', 'Prejuízo em 12 meses'); else poe('conversao', F.fco != null && F.luc > 0 ? F.fco / F.luc : null, 'ok', semAnual, F.fco < 0 ? { desf: true } : {});
    }
    if (F.prov12 == null) { const sp = us ? 'Dividendo por ação não encontrado nos documentos da SEC' : 'Proventos da B3 não encontrados'; if (!us && num(tv.dy) != null && tv.dy >= 0 && tv.dy <= 35) poe('dividend_yield', tv.dy, 'unica', sp + ': vale o yield da segunda fonte'); else poe('dividend_yield', null, 'cob', sp); poe('payout', null, 'cob', sp); poe('bazin', null, 'cob', sp); } else {
      poe('dividend_yield', preco > 0 ? F.prov12 / preco * 100 : null);
      if (F.lucc != null && F.lucc <= 0) poe('payout', null, 'na', 'Prejuízo em 12 meses'); else poe('payout', lpa > 0 ? F.prov12 / lpa * 100 : null, 'ok', I.lpa.motivo);
      if (F.prov12 > 0) poe('bazin', F.prov12 / 0.06); else poe('bazin', null, 'na', 'Sem proventos em 12 meses');
    }
    /* v1751: o anunciado usa a data com; o pago sai do caixa. No fim de 2025 muita empresa antecipou dividendo, e um ano depois o anunciado
     * caiu a zero em quem continuava pagando. O caixa consolidado inclui o que vai para sócios de controladas: com muita parte deles, não serve. */
    if (!us) { const minor = F.pl > 0 ? (F.plm || 0) / F.pl : 0, pg = F.dvd == null ? null : porAcao && A.ok !== false && preco > 0 ? F.dvd * porAcao / preco * 100 : cap > 0 ? F.dvd / cap * 100 : null; // por ação, no preço da própria classe, como o P/L
      if (pg > 0 && minor > 0.15) poe('dividendo_pago', null, 'na', 'O caixa junta o que foi pago a sócios de empresas controladas');
      else if (pg > 45) poe('dividendo_pago', null, 'conf', 'Pagamento acima de 45% do valor de mercado');
      else poe('dividendo_pago', pg, 'ok', 'A companhia não separou o pagamento no fluxo de caixa'); }
    const salto = F.rec_ant > 0 && F.rec_tri > 0 ? F.rec_tri / F.rec_ant : null;
    poe('cresc_receita', salto != null && !F.fin ? (salto - 1) * 100 : null, F.fin ? 'na' : 'ok', F.fin ? 'Não se aplica a banco e seguradora' : 'Faltam 8 trimestres seguidos');
    if (F.luc_tri != null && F.luc_ant != null && (F.luc_tri <= 0 || F.luc_ant <= 0)) poe('cresc_lucro', null, 'na', F.luc_tri <= 0 ? 'Prejuízo em 12 meses' : 'Vinha de prejuízo: não há porcentagem que se leia'); else poe('cresc_lucro', F.luc_tri > 0 && F.luc_ant > 0 ? (F.luc_tri / F.luc_ant - 1) * 100 : null, 'ok', 'Faltam 8 trimestres seguidos');

    /* v1754: ficha completa. Nos EUA só entra o que a ficha da SEC permite calcular; o resto não ocupa a linha. */
    { const nf = 'Não se aplica a banco e seguradora', hm = 'Holding: o lucro vem das empresas em que tem participação', pa = (v) => (v != null && porAcao && preco > 0 && v * porAcao ? preco / (v * porAcao) : null), dv = (a, b) => (a != null && b > 0 ? a / b : null), pe = (k, v, m, x) => { if (us && v == null) return; poe(k, v, 'ok', m || semAnual, x); };
      if (F.at > 0) { pe('roa', F.lucc != null ? F.lucc / F.at * 100 : null, I.lpa.motivo, F.lucc < 0 ? { desf: true } : {}); pe('pl_ativo', F.pl != null ? F.pl / F.at : null, '', F.pl < 0 ? { desf: true } : {}); pe('passivo_ativo', F.pl != null ? (F.at - F.pl) / F.at : null); } else for (const k of ['roa', 'pl_ativo', 'passivo_ativo']) pe(k, null);
      const SO_EMPRESA = ['margem_bruta', 'margem_ebit', 'roce', 'giro_ativo', 'p_receita', 'p_ebitda', 'p_ebit', 'p_ativo', 'p_cap_giro', 'ev_ebit', 'div_liq_ebit', 'div_liq_pl', 'div_bruta_pl', 'liq_corrente'];
      if (F.fin) { if (!us) for (const k of [...SO_EMPRESA, 'f_score', 'cagr5_receita']) poe(k, null, 'na', nf); } else {
        const op = !holding, oper = (k, v, m, x) => { if (!op) { if (!us) poe(k, null, 'na', hm); } else pe(k, v, m, x); };
        oper('margem_bruta', F.cpv > 0 && F.rec > 0 ? (F.rec - F.cpv) / F.rec * 100 : null, 'A companhia não abre o custo das vendas'); oper('margem_ebit', F.rec > 0 && F.ebit != null ? F.ebit / F.rec * 100 : null, '', F.ebit < 0 ? { desf: true } : {});
        oper('roce', F.ebit != null && F.at != null && F.pc != null && F.at > F.pc ? F.ebit / (F.at - F.pc) * 100 : null, '', F.ebit < 0 ? { desf: true } : {}); oper('giro_ativo', dv(F.rec, F.at)); oper('p_receita', F.rec > 0 ? pa(F.rec) : null, semN);
        for (const [k, v, m] of [['p_ebitda', ebitda, 'EBITDA negativo'], ['p_ebit', F.ebit, 'EBIT negativo']]) if (op && v != null && v <= 0) { if (!us) poe(k, null, 'na', m); } else oper(k, pa(v));
        if (op && F.ebit != null && F.ebit <= 0) { if (!us) for (const k of ['ev_ebit', 'div_liq_ebit']) poe(k, null, 'na', 'EBIT negativo'); } else { oper('ev_ebit', cap > 0 && dl != null && F.ebit > 0 ? (cap + (F.plm || 0) + pref + dl) / F.ebit : null); oper('div_liq_ebit', dl != null && F.ebit > 0 ? dl / F.ebit : null); }
        pe('p_ativo', pa(F.at), semN); { const g = F.ac != null && F.pc != null ? F.ac - F.pc : null; pe('p_cap_giro', pa(g), '', g < 0 ? { desf: true } : {}); }
        if (F.pl != null && F.pl <= 0) { if (!us) for (const k of ['div_liq_pl', 'div_bruta_pl']) poe(k, null, 'na', 'Patrimônio negativo'); } else { pe('div_liq_pl', dv(dl, F.pl)); pe('div_bruta_pl', dv(F.div, F.pl)); }
        pe('liq_corrente', dv(F.ac, F.pc)); if (!us) poe('f_score', F.pio?.t >= 8 ? F.pio.n : null, 'ok', 'Faltam dados para responder pelo menos 8 das 9 perguntas', { de: F.pio?.t });
      }
      if (!us) for (const [k, c, m] of [['cagr5_receita', 'rec', 'Receita'], ['cagr5_lucro', 'luc', 'Lucro']]) { if (F.fin && c === 'rec') continue; const q = F.c5?.[c];
        if (!q || q[0] == null || q[1] == null) poe(k, null, 'cob', 'Faltam 6 exercícios na CVM'); else if (F.c5.mudou) poe(k, null, 'na', 'A receita mudou de tamanho no período (fusão, venda ou cisão)'); else if (!(q[1] > 0)) poe(k, null, 'na', m + ' sem valor positivo no último exercício'); else if (!(q[0] >= 1e7)) poe(k, null, 'na', m + ' perto de zero ou negativo cinco anos antes: não há porcentagem que se leia'); else poe(k, ((q[1] / q[0]) ** 0.2 - 1) * 100); } }

    /* Provas. ok:null = não deu para testar. */
    const idade = mediaPeriodo(F, hoje), dT = (a, b) => (difere(a, b) == null ? null : difere(a, b) <= 0.04);
    pv.push(P('T1', 'tempo', 'Balanço dentro do prazo', idade == null ? null : idade <= 190 && idade >= 0, F.ate ? 'Último balanço de ' + br(F.ate) : 'Sem balanço', [...FLUXO, ...SALDO]));
    pv.push(P('T2', 'tempo', 'Quatro trimestres seguidos', F.tri.length >= 4 ? F.luc_tri != null || F.rec_tri != null : null, F.tri.length >= 4 && F.luc_tri == null ? 'Falta trimestre na sequência' : '', ['cresc_receita', 'cresc_lucro']));
    pv.push(P('T3', 'tempo', 'Trimestres e balanço do mesmo período', F.tri[0] && F.ate ? F.tri[0].t === F.ate : null, F.tri[0] && F.ate && F.tri[0].t !== F.ate ? 'Trimestre de ' + br(F.tri[0].t) + ' e balanço de ' + br(F.ate) : '', ['cresc_receita', 'cresc_lucro']));
    const mesmo = F.tri[0]?.t === F.ate;
    pv.push(P('M1', 'matemática', 'Lucro de 12 meses por dois caminhos', mesmo ? dT(F.luc, F.luc_tri) : null, 'Exercício + acumulado − ano anterior contra a soma dos 4 trimestres', ['lpa', 'pl', 'roe', 'margem_liquida', 'payout', 'graham', 'conversao', 'cresc_lucro', 'roa']));
    pv.push(P('M2', 'matemática', 'Receita de 12 meses por dois caminhos', mesmo ? dT(F.rec, F.rec_tri) : null, 'Exercício + acumulado − ano anterior contra a soma dos 4 trimestres', ['margem_liquida', 'margem_ebitda', 'cresc_receita', 'margem_bruta', 'margem_ebit', 'giro_ativo', 'p_receita']));
    pv.push(P('M3', 'matemática', 'Patrimônio igual nas duas leituras', mesmo && !us ? dT(F.pl, F.tri[0].pl) : null, '', SALDO));
    pv.push(P('M4', 'matemática', 'Número de ações confirmado', A.ok, A.ok === false ? 'Ações ' + (us ? 'da SEC' : 'da CVM') + ' não batem com o valor de mercado nem com o P/VP da segunda fonte' : A.fonte || '', ['lpa', 'vpa', 'pl', 'pvp', 'payout', 'graham', 'ev_ebitda', 'fcf_yield', 'p_receita', 'p_ebitda', 'p_ebit', 'p_ativo', 'p_cap_giro', 'ev_ebit']));
    const idn = I.pl.v > 0 && I.pvp.v > 0 && I.roe.v != null ? Math.abs(I.pvp.v / I.pl.v * 100 - I.roe.v) <= Math.max(0.3, Math.abs(I.roe.v) * 0.02) : null;
    pv.push(P('M5', 'matemática', 'P/VP ÷ P/L = ROE', idn, '', ['pl', 'pvp', 'roe']));
    pv.push(P('M6', 'matemática', 'Lucro por ação × P/L = cotação', I.pl.v > 0 ? Math.abs(lpa * (preco / lpa) / preco - 1) < 1e-6 && Math.abs(I.lpa.v * I.pl.v / preco - 1) < 0.02 + 0.01 / Math.max(0.01, I.lpa.v) : null, '', ['pl', 'lpa']));
    pv.push(P('C1', 'coerência', 'Lucro não passa da receita', F.fin || holding || F.rec == null || F.lucc == null ? null : F.rec > 0 && Math.abs(F.lucc) <= F.rec * 3, '', ['margem_liquida']));
    pv.push(P('C2', 'coerência', 'EBITDA maior que EBIT e menor que a receita', F.fin || holding || ebitda == null || !(F.rec > 0) ? null : F.da >= 0 && ebitda <= F.rec * 1.5, '', ['margem_ebitda', 'ev_ebitda', 'div_liq_ebitda']));
    pv.push(P('C3', 'coerência', 'Caixa livre em tamanho possível', fcl == null || !(cap > 0) || F.fin ? null : Math.abs(fcl / cap) <= 0.8 && F.capex >= 0, '', ['fcf_yield']));
    pv.push(P('C4', 'coerência', 'Caixa e dívida cabem no ativo', F.at > 0 ? (F.cx || 0) <= F.at && (F.div || 0) <= F.at * (us ? 4 : 1.5) : null, '', ['roic', 'ev_ebitda', 'div_liq_ebitda', 'ev_ebit', 'div_liq_ebit', 'div_liq_pl', 'div_bruta_pl']));
    pv.push(P('C5', 'coerência', 'Proventos em tamanho possível', F.prov12 == null || !(preco > 0) ? null : F.prov12 <= preco * 0.45, F.prov12 > preco * 0.45 ? 'Soma de proventos acima de 45% da cotação: evento extraordinário ou preço antes de desdobramento' : '', ['dividend_yield', 'payout', 'bazin']));
    pv.push(P('C6', 'coerência', 'Base comparável com o ano anterior', salto == null ? null : salto < 2.2 && salto > 0.45, salto != null && !(salto < 2.2 && salto > 0.45) ? 'A receita mudou de tamanho (fusão, venda ou cisão): crescimento não compara a mesma empresa' : '', ['cresc_receita', 'cresc_lucro']));
    if (!us) { /* v1754 */
      pv.push(P('C7', 'coerência', 'Ativo e passivo circulantes cabem no ativo', F.at > 0 && F.ac != null && F.pc != null ? F.ac >= 0 && F.pc >= 0 && F.ac <= F.at * 1.001 && (F.pnc == null || F.pl == null || Math.abs(F.pc + F.pnc + F.pl - F.at) <= F.at * 0.01) : null, 'Circulante, não circulante e patrimônio não somam o ativo', ['liq_corrente', 'p_cap_giro', 'roce']));
      pv.push(P('C8', 'coerência', 'Custo das vendas menor que a receita e EBIT menor que o lucro bruto', F.cpv > 0 && F.rec > 0 && !F.fin ? F.cpv <= F.rec * 2 : null, '', ['margem_bruta'])); }
    pv.push(P('F1', 'fontes', 'Demonstração consolidada', F.grupo == null ? null : true, F.grupo === 'ind' ? 'A companhia só entrega a demonstração individual' : 'Consolidado', [], false));
    pv.push(P('F2', 'fontes', us ? 'Moeda única (dólar)' : 'Moeda única (real)', F.ate ? F.moeda === (us ? 'USD' : 'BRL') : null, '', []));
    pv.push(P('F3', 'fontes', 'Sem reapresentação relevante', F.ate ? !F.reap : null, F.reap ? us ? 'A companhia vendeu ou separou um negócio e refez o ano anterior: crescimento compara bases diferentes' : 'A companhia mudou números do ano anterior ao entregar o balanço novo' + (F.reap.luc ? ' (lucro ' + (F.reap.luc > 0 ? '+' : '') + String(F.reap.luc).replace('.', ',') + '%)' : '') : '', [], false));
    if (us) { /* v1702: o XBRL às vezes traz só uma parte da linha. Diferença de definição passa; diferença de tamanho não. */
      const longe = (a, b, abs, rel) => (a == null || b == null ? null : Math.abs(a - b) <= Math.max(abs, Math.max(Math.abs(a), Math.abs(b)) * rel));
      pv.push(P('U7', 'fontes', 'Caixa livre do mesmo tamanho na segunda fonte', F.fin ? null : longe(I.fcf_yield?.v, num(tv.fcf_yield), 2, 0.4), 'Investimento informado em linhas que não somam o total', ['fcf_yield']));
      const ar = ebitda > 0 && dl != null ? (dl + (F.arro || 0)) / ebitda : null; // a segunda fonte soma o arrendamento à dívida
      pv.push(P('U8', 'fontes', 'Dívida do mesmo tamanho na segunda fonte', F.fin || ar == null || num(tv.dl) == null ? null : longe(ar, tv.dl, 1, 0.4) || longe(dl / ebitda, tv.dl, 1, 0.4), 'Dívida ou EBITDA informados em linhas que não somam o total', ['roic', 'ev_ebitda', 'div_liq_ebitda', 'margem_ebitda']));
      pv.push(P('U9', 'fontes', 'Receita do mesmo tamanho na segunda fonte', F.fin || F.lucc == null || !(F.rec > 0) || num(tv.margem_liquida) == null || !num(tv.ps) || !(tv.cap > 0) ? null : longe(F.lucc / F.rec * 100, tv.margem_liquida, 2, 0.35) || longe(F.rec, tv.cap / tv.ps, 0, 0.2), 'Receita informada em linhas que não somam o total', ['margem_liquida', 'margem_ebitda', 'cresc_receita']));
    }
    /* Segunda fonte: não troca o número oficial, só avisa quando a diferença é grande. */
    const seg = [['pl', 'P/L'], ['pvp', 'P/VP'], ['roe', 'ROE'], ['margem_liquida', 'Margem líquida']].filter(([k]) => I[k].v != null && num(tv[k]) != null);
    const fora = seg.filter(([k]) => difere(I[k].v, tv[k]) > (k === 'pl' ? 0.12 : 0.25)); // P/L tem uma definição só: 22% de folga escondeu o erro do BBAS3
    pv.push(P('F4', 'fontes', 'Segunda fonte concorda', seg.length ? !fora.length : null, fora.length ? fora.map(([k, nome]) => nome + ' ' + String(r(tv[k])).replace('.', ',') + ' na segunda fonte').join('; ') + '. Vale a conta feita com o balanço oficial' : '', [], false));
    /* v1703: duas fontes independentes juntas contra o oficial = leitura nossa sob suspeita (scripts/conferencia-geral.mjs). */
    const cf = F.cf || {}, AF = { lucc: ['lpa', 'pl', 'roe', 'margem_liquida', 'payout', 'graham', 'conversao', 'cresc_lucro', 'roa'], plc: ['vpa', 'pvp', 'roe', 'graham', 'pl_ativo', 'passivo_ativo'], rec: ['margem_liquida', 'margem_ebitda', 'cresc_receita', 'margem_bruta', 'margem_ebit', 'giro_ativo', 'p_receita'], div: ['ev_ebitda', 'div_liq_ebitda', 'roic', 'ev_ebit', 'div_liq_ebit', 'div_liq_pl', 'div_bruta_pl'] }, NC = { lucc: 'Lucro', plc: 'Patrimônio', rec: 'Receita', div: 'Dívida' };
    for (const k of Object.keys(AF)) if (cf[k] && !(F.fin && k === 'rec')) pv.push(P('F5' + k, 'fontes', NC[k] + ' igual na terceira fonte', cf[k] === 'sozinho' ? false : cf[k] === 'igual' ? true : null, cf[k] === 'sozinho' ? 'TradingView e Yahoo concordam entre si e o número lido do balanço não' : '', AF[k]));
    if (F.ret) pv.push(P('F6', 'fontes', 'Sem mudança brusca sem documento novo', false, 'Leitura nova diferente da anterior no mesmo documento: vale a anterior até confirmar', [], false));
    for (const q of pv) if (q.ok === false && q.grave) for (const k of q.afeta) if (I[k] && I[k].st === 'ok') I[k] = { v: null, st: 'conf', motivo: q.nome + ': ' + (q.detalhe || 'não confere'), prova: q.id };
    if (!us) for (const [k, v] of [['pl', tv.pl], ['pvp', tv.pvp], ['roe', tv.roe], ['margem_liquida', tv.margem_liquida], ['lpa', num(tv.pl) > 0 ? preco / tv.pl : null], ['vpa', num(tv.pvp) > 0 ? preco / tv.pvp : null]]) if ((I[k]?.st === 'conf' && /^F5/.test(I[k].prova || '') || I[k]?.st === 'cob' && F.lucc == null && F.luc > 0) && num(v) != null) I[k] = { v: r(v), st: 'ok', motivo: '', sec: true };
    return { I, provas: pv, base: { acoes: n, acoes_fonte: A.fonte, cap: r(cap, 0), acoes_sec: !!A.sec, cap_fonte: A.capOk || !(n > 0 && u) ? 'TradingView' : us ? 'cotação × ações da SEC' : 'cotação × ações da CVM', lpa, vpa, ebitda, dl, fcl, ebit: F.ebit } };
  }

  /* ------------------------------------------------------------ EUA (linha) */
  /** Ação dos EUA: a coleta é de uma fonte; aqui as contas dela têm de fechar entre si e com o balanço anual da SEC. */
  const tvUS = (row) => { const g = (k) => num(row?.[k]); return { cap: g('market_cap_usd'), pl: g('pl'), pvp: g('pvp'), roe: g('roe'), margem_liquida: g('margem_liquida'), fcf_yield: g('fcf_yield'), ev_ebitda: g('ev_ebitda'), dy: g('dividend_yield'), dl: g('net_debt_ebitda'), ps: g('price_sales') }; };
  /** v1702: a ficha serve? Precisa ser tão nova quanto o último balanço que a coleta conhece. */
  const fichaServe = (F, row) => !!(F?.ate && F.mk === 'US' && !(row?.data_competencia_balanco && (Date.parse(row.data_competencia_balanco) - Date.parse(F.ate)) / DIA > 20));
  /** Ação dos EUA. Com a ficha da SEC, os indicadores saem dela, em 12 meses; o que a SEC não traz vem da coleta, marcado (sec). */
  /* v1704: PEG do app = P/L ÷ crescimento médio do lucro nos 3 últimos exercícios da SEC, a mesma conta do Brasil. Sem 4 exercícios, null (vale o da coleta). */
  function pegProprio(F, pl) {
    const A = (F.anos || []).filter((x) => num(x.luc) != null), z = A.at(-1), a = z && A.find((x) => x.a === z.a - 3); if (!a || pl?.st !== 'ok' || pl.sec) return null;
    if (A.some((x) => x.a >= a.a && x.luc <= 0)) return { v: null, st: 'na', motivo: 'Prejuízo em algum dos 4 últimos exercícios' }; const g = ((z.luc / a.luc) ** (1 / 3) - 1) * 100;
    return g <= 0 ? { v: null, st: 'na', motivo: 'O lucro não cresceu em 3 anos' } : g > 50 ? { v: null, st: 'na', motivo: 'Lucro cresceu mais de 50% ao ano: ritmo que não se repete, o PEG enganaria' } : { v: r(pl.v / g), st: 'ok', motivo: '' };
  }
  function provarUS(row, sec, F = null, preco = null, o = {}) {
    const L = provarColetaUS(row, sec), px = num(preco) ?? num(row?.preco_referencia); if (!fichaServe(F, row) || !(px > 0)) return L;
    const res = provar(F, px, tvUS(row), o), B = res.base, I = { ...res.I }, cl = B.fcl, st = I.fcf_yield;
    const der = (k, v, faltou) => { if (st.st !== 'ok') I[k] = { v: null, st: st.st, motivo: st.motivo, ...(st.prova ? { prova: st.prova } : {}) }; else I[k] = v == null ? { v: null, st: 'na', motivo: faltou } : { v: r(v), st: 'ok', motivo: '', ...(cl < 0 ? { desf: true } : {}) }; };
    der('fcf_margin', F.rec > 0 && I.margem_liquida.st === 'ok' ? cl / F.rec * 100 : null, 'Receita em conferência'); der('ev_fcf', cl > 0 && B.dl != null && B.cap > 0 && I.ev_ebitda.st !== 'conf' ? (B.cap + (F.plm || 0) + (F.pref || 0) + B.dl) / cl : null, cl <= 0 ? 'Caixa livre negativo em 12 meses' : 'Dívida em conferência');
    I.peg_ratio = F.lucc <= 0 ? { v: null, st: 'na', motivo: 'Prejuízo em 12 meses' } : pegProprio(F, I.pl) || { ...L.I.peg_ratio, sec: true };
    const CAP = ['pl', 'pvp', 'lpa', 'vpa', 'ev_ebitda', 'fcf_yield', 'ev_fcf', 'dividend_yield', 'payout', 'graham'];
    /* v1704: oficial sozinho contra duas fontes que concordam: mostra o número delas, marcado como fonte secundária. */
    for (const k of Object.keys(I)) { if (I[k].st === 'conf' && /^F5/.test(I[k].prova || '') && L.I[k]?.st === 'ok') I[k] = { ...L.I[k], sec: true }; else if (I[k].st === 'cob' && L.I[k]?.st === 'ok' && !(F.fin && I[k].st === 'na')) I[k] = { ...L.I[k], sec: true }; else if (B.acoes_sec && I[k].st === 'ok' && CAP.includes(k)) I[k] = { ...I[k], sec: true }; }
    return { I, provas: res.provas, base: B, ficha: true };
  }
  function provarColetaUS(row, sec) {
    const g = (k) => num(row?.[k]), I = {}, pv = [], B = sec?.balanco || {}, cap = g('market_cap_usd');
    const pl = g('pl'), pvp = g('pvp'), roe = g('roe'), ml = g('margem_liquida'), ps = g('price_sales'), fy = g('fcf_yield'), fm = g('fcf_margin');
    const poe = (k, v, st, motivo) => { I[k] = { v, st: st || (v == null ? 'cob' : 'ok'), motivo: motivo || (v == null ? 'Faltam dados na fonte' : '') }; };
    for (const k of ['pl', 'pvp', 'roe', 'roic', 'margem_liquida', 'ev_ebitda', 'fcf_yield', 'fcf_margin', 'ev_fcf', 'dividend_yield', 'peg_ratio']) poe(k, g(k));
    poe('div_liq_ebitda', g('net_debt_ebitda')); poe('payout', g('payout_implicito'));
    const prej = ml != null && ml < 0 || roe != null && roe < 0 && !(pvp < 0);
    if (prej) { if (!(pl > 0)) poe('pl', null, 'na', 'Prejuízo em 12 meses'); poe('payout', null, 'na', 'Prejuízo em 12 meses'); poe('peg_ratio', null, 'na', 'Prejuízo em 12 meses'); }
    const entre = (a, b, lo, hi) => (a == null || !b ? null : a / b >= lo && a / b <= hi);
    pv.push(P('U1', 'matemática', 'P/VP ÷ P/L = ROE', pl > 0 && pvp > 0 && roe > 0 ? entre(pvp / pl * 100, roe, 0.55, 1.6) : null, '', ['roe']));
    pv.push(P('U2', 'matemática', 'P/Receita ÷ P/L = margem líquida', pl > 0 && ps > 0 && ml > 0 ? entre(ps / pl * 100, ml, 0.75, 1.3) : null, '', ['margem_liquida']));
    pv.push(P('U3', 'coerência', 'Prejuízo não tem P/L', prej ? !(pl > 0) : null, 'A fonte trouxe P/L positivo com prejuízo em 12 meses', ['pl', 'peg_ratio']));
    const fcfDev = fy != null && fm != null && ps > 0 ? fm / ps : null;
    pv.push(P('U4', 'coerência', 'Caixa livre igual nas duas contas', fcfDev == null || fy === 0 ? null : (fy > 0) === (fcfDev > 0) && (Math.abs(fy - fcfDev) <= 1.5 || entre(fcfDev, fy, 0.5, 2)), 'Caixa livre ÷ valor de mercado e margem de caixa não apontam para o mesmo caixa', ['fcf_yield', 'fcf_margin', 'ev_fcf']));
    pv.push(P('U5', 'fontes', 'Patrimônio perto do balanço da SEC', pvp > 0 && cap > 0 && num(B.patrimonio_liquido) > 0 ? entre(cap / pvp, B.patrimonio_liquido, 0.4, 2.6) : null, 'Último balanço anual entregue à SEC', ['pvp']));
    pv.push(P('U6', 'tempo', 'Balanço dentro do prazo', row?.data_competencia_balanco ? (Date.now() - Date.parse(row.data_competencia_balanco)) / DIA <= 240 : null, 'Último balanço de ' + br(row?.data_competencia_balanco), [], false));
    for (const q of pv) if (q.ok === false && q.grave) for (const k of q.afeta) if (I[k] && I[k].st === 'ok') I[k] = { v: null, st: 'conf', motivo: q.nome + ': ' + (q.detalhe || 'não confere'), prova: q.id };
    return { I, provas: pv };
  }

  /* ---------------------------------------------------- LINHA E CERTIFICADO */
  const CAMPO = Object.freeze({ pl: 'pl', pvp: 'pvp', roe: 'roe', roic: 'roic', margem_liquida: 'margem_liquida', margem_ebitda: 'margem_ebitda', ev_ebitda: 'ev_ebitda', div_liq_ebitda: 'div_liq_ebitda', fcf_yield: 'fcf_yield', dividend_yield: 'dividend_yield', payout: 'payout_implicito', dividendo_pago: 'dividendo_pago', lpa: 'lpa', vpa: 'vpa', conversao: 'conversao_caixa', cresc_receita: 'cresc_receita_12m', cresc_lucro: 'cresc_lucro_12m', ...Object.fromEntries(NOVOS.map((k) => [k, k])) });
  /** Volta a linha ao que veio da coleta. Aplicar duas vezes dá o mesmo resultado que aplicar uma. */
  function desfazer(row) { if (!row?._bruto1699) return row; const { _bruto1699: b, fiscal: _f, ...o } = row; return { ...o, ...b }; }
  /** Guarda só o que mudou: o snapshot americano tem limite de tamanho na borda. */
  const mudou = (bruto, out) => Object.fromEntries(Object.entries(bruto).filter(([k, v]) => v !== (out[k] ?? null)));
  const segundaFonte = (linha) => { const row = desfazer(linha), g = (k, c) => num(row?.[c || k]); return { cap: g('cap', 'valor_mercado_brl'), pl: g('pl'), pvp: g('pvp'), roe: g('roe'), margem_liquida: g('margem_liquida'), fcf_yield: g('fcf_yield'), ev_ebitda: g('ev_ebitda'), dy: g('dy', 'dividend_yield') }; };
  /** v1751: o dividendo da ação, dos dois jeitos. difere: distância que muda a leitura. texto: a explicação que as telas mostram. */
  function dividendos(row) {
    const an = num(row?.dividend_yield), pg = num(row?.dividendo_pago), P1 = (v) => v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
    const difere = an != null && pg != null && Math.abs(an - pg) >= 1.5 && Math.max(an, pg) >= 1.5 * Math.min(an, pg);
    const semPago = pg == null && row?.fiscal?.st?.dividendo_pago === 'na' && /controladas/.test(row.fiscal.mot?.dividendo_pago || '');
    const texto = semPago ? 'Dividendo pago sem número: o caixa da empresa junta o que foi pago a sócios de empresas controladas.' : !difere ? '' : pg > an ? `Pagou ${P1(pg)} do preço em 12 meses, mas anunciou só ${P1(an)}: parte do que entrou na conta foi anunciada antes e pode não se repetir.` : `Anunciou ${P1(an)} do preço em 12 meses, mas pagou só ${P1(pg)}: parte ainda vai ser paga ou foi anunciada há pouco.`;
    return { an, pg, difere, texto };
  }
  const nOk = (I) => Object.values(I).filter((x) => x.st === 'ok').length;
  /** Resumo que viaja com a linha: situação e motivo só do que não está liberado. */
  function selo(res, F) {
    const st = {}, mot = {}, av = res.provas.filter((p) => p.ok === false && !p.grave).map((p) => p.nome + (p.detalhe ? ': ' + p.detalhe : ''));
    for (const [k, x] of Object.entries(res.I)) { if (x.st !== 'ok') { st[k] = x.st; mot[k] = x.motivo; } else if (x.desf) st[k] = 'desf'; }
    return { v: FORMULAS_VERSAO, ate: F?.ate || null, ok: nOk(res.I), fora: Object.values(res.I).filter((x) => x.st === 'conf').length, provas: res.provas.filter((p) => p.ok !== null).length, falhas: res.provas.filter((p) => p.ok === false).map((p) => p.id), st, mot, avisos: av };
  }
  /** Aplica o resultado na linha dos Rankings. Reprovado e não aplicável ficam sem valor: não aparecem e não votam. */
  function aplicar(row, F, o = {}) {
    if (!row) return row;
    row = desfazer(row);
    const tv = segundaFonte(row), preco = num(o.preco) ?? num(row.preco_referencia) ?? num(row.preco);
    if (!F || !F.ate || !(preco > 0)) return { ...row, fiscal: { v: FORMULAS_VERSAO, ate: null, ok: 0, fora: 0, provas: 0, falhas: [], st: { tudo: 'unica' }, mot: { tudo: 'Sem balanço oficial ligado a este código: os números vêm de uma fonte só' }, avisos: [] } };
    const res = provar(F, preco, tv, o), out = { ...row }, bruto = {};
    for (const c of [...Object.values(CAMPO), 'dpa_12m', 'valor_mercado_brl', 'data_competencia_balanco']) bruto[c] = row[c] ?? null;
    for (const [k, c] of Object.entries(CAMPO)) if (res.I[k]) out[c] = res.I[k].v;
    if (res.I.f_score?.v != null) out.f_score_de = F.pio.t;
    out.dpa_12m = F.prov12 > 0 && res.I.dividend_yield.st === 'ok' ? F.prov12 : null;
    if (!(num(out.valor_mercado_brl) > 0) || (res.base.cap > 0 && res.provas.some((p) => p.id === 'M4' && p.ok) && difere(out.valor_mercado_brl, res.base.cap) > 0.3)) out.valor_mercado_brl = res.base.cap;
    out.data_competencia_balanco = F.ate; out._bruto1699 = mudou(bruto, out); out.fiscal = selo(res, F);
    out.fiscal.cap = res.base.cap; out.fiscal.cap_fonte = res.base.cap_fonte; out.fiscal.cap_preco = preco; // valor de mercado que entrou no FCF Yield e no EV/EBITDA
    /* v1701: EV/EBITDA de ciclo usa o balanço, com a parte dos sócios minoritários; antes a dívida era deduzida dos múltiplos. */
    if (!F.fin && res.base.ebitda != null && res.base.dl != null) { out.ebitda_brl = res.base.ebitda; out.divida_liquida_brl = res.base.dl; out.minoritarios_brl = F.plm || 0; }
    /* v1701: o provento anual da CVM é por ação; a unit soma várias. Sem isto, o Bazin histórico da unit saía 3 a 5 vezes menor. */
    if (F.unit > 1 && Array.isArray(row.dividendos_anuais) && /por ação|÷ ações/.test(String(row.dividendos_anuais_fonte || ''))) { out._bruto1699.dividendos_anuais = row.dividendos_anuais; out.dividendos_anuais = row.dividendos_anuais.map((x) => ({ ...x, dpa: r(x.dpa * F.unit, 4) })); }
    if (out.margem_ebitda != null) out.margem_ebitda_fonte = 'CVM · 12 meses até ' + br(F.ate) + ' · (EBIT + D&A) ÷ receita';
    return out;
  }
  function aplicarUS(row, sec, F = null, o = {}) {
    if (!row) return row;
    const base = desfazer(row), res = provarUS(base, sec, F, o.preco, o), out = { ...base }, of = !!res.ficha;
    const C = of ? { ...CAMPO, div_liq_ebitda: 'net_debt_ebitda', fcf_margin: 'fcf_margin', ev_fcf: 'ev_fcf', peg_ratio: 'peg_ratio' } : { div_liq_ebitda: 'net_debt_ebitda', payout: 'payout_implicito' };
    /* v1754: a ficha completa dos EUA é calculada no aparelho (o arquivo da coleta tem teto de 3 MB). */
    const ks = Object.keys(res.I).filter((k) => (!of || C[k]) && (o.completa || !NOVOS.includes(k))), DOC = of ? { data_competencia_balanco: F.ate, documento_balanco_tipo: F.form, ...(F.doc && (F.cik || base.cik) && F.doc !== base.documento_balanco_id ? { documento_balanco_id: F.doc, documento_balanco_url: 'https://www.sec.gov/Archives/edgar/data/' + Number(F.cik || base.cik) + '/' + F.doc.replace(/-/g, '') + '/', documento_balanco_publicado_em: F.doc_em } : {}) } : {};
    out._bruto1699 = Object.fromEntries([...ks.map((k) => C[k] || k), ...Object.keys(DOC)].map((c) => [c, base[c] ?? null]));
    for (const k of ks) { const x = res.I[k], c = C[k] || k; if (of) out[c] = x.v; else if (x.st !== 'ok') out[c] = null; }
    Object.assign(out, DOC); out._bruto1699 = mudou(out._bruto1699, out);
    { const s = selo(res, { ate: of ? F.ate : base.data_competencia_balanco || null }); if (of) { s.of = 1; s.cap = res.base.cap; s.cap_fonte = res.base.cap_fonte; s.cap_preco = num(o.preco) ?? num(base.preco_referencia); const q = ks.filter((k) => res.I[k].sec && res.I[k].st === 'ok'); if (q.length) s.sec = q; } if (!Object.keys(s.st).length) { delete s.st; delete s.mot; } if (!s.falhas.length) delete s.falhas; if (!s.avisos.length) delete s.avisos; out.fiscal = s; }
    return out;
  }

  /** Mediana dos exercícios, só quando a empresa é a mesma (sem salto de receita). k: 'luc' ou 'fcl'. */
  function medianaAnos(F, k) {
    const A = F?.anos || []; if (A.length < 3) return null;
    for (let i = 1; i < A.length; i++) if (A[i].rec > 0 && A[i - 1].rec > 0 && (A[i].rec / A[i - 1].rec > 2.2 || A[i].rec / A[i - 1].rec < 0.45)) return null;
    const v = A.map((x) => num(x[k])).filter((x) => x != null).sort((p, q) => p - q); if (v.length < 3) return null;
    return v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
  }
  /** Limpa uma ficha que veio de fora (aparelho → servidor): só campos conhecidos, número finito e texto curto. */
  function limparFicha(x) {
    if (!x || typeof x !== 'object') return null;
    const o = {}, T = ['tk', 'mk', 'moeda', 'cnpj', 'ate', 'form', 'doc_em', 'grupo', 'acoes_em'], N = ['doc_v', 'rec', 'ebit', 'luc', 'lucc', 'fco', 'capex', 'da', 'at', 'pl', 'plm', 'cx', 'div', 'plc', 'acoes', 'acoes_fre', 'rec_tri', 'luc_tri', 'rec_ant', 'luc_ant', 'prov12', 'prov_n', 'prov_hist', 'unit', ...(x.mk === 'US' ? ['pref', 'imp', 'arro', 'desc', 'sic'] : [])], US = x.mk === 'US';
    for (const k of T) o[k] = typeof x[k] === 'string' && x[k].length <= 24 ? x[k] : null;
    for (const k of N) o[k] = typeof x[k] === 'number' && Number.isFinite(x[k]) && Math.abs(x[k]) < 1e14 ? x[k] : null;
    const L = (l, n, f) => (Array.isArray(l) ? l.slice(0, n).map(f) : []), n = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
    o.tri = L(x.tri, 8, (q) => ({ t: /^\d{4}-\d{2}-\d{2}$/.test(String(q?.t)) ? q.t : '', rec: n(q?.rec), luc: n(q?.luc), pl: n(q?.pl) })).filter((q) => q.t);
    o.anos = L(x.anos, 5, (q) => ({ a: n(q?.a), rec: n(q?.rec), luc: n(q?.luc), fcl: n(q?.fcl) }));
    o.fin = x.fin === true; o.reap = x.reap && typeof x.reap === 'object' ? { luc: n(x.reap.luc), rec: n(x.reap.rec) } : null;
    // v1700: campos novos só entram quando existem, para a foto antiga continuar com o mesmo código.
    if (US && n(x.sbc) > 0) o.sbc = x.sbc;
    for (const k of DESTINO) if (n(x[k]) != null && x[k] >= 0 && x[k] < 1e14) o[k] = x[k];
    for (const k of BASE_NOVA) if (n(x[k]) != null && Math.abs(x[k]) < 1e14) o[k] = x[k]; // v1754
    if (x.c5 && typeof x.c5 === 'object') o.c5 = { a: n(x.c5.a), rec: L(x.c5.rec, 2, n), luc: L(x.c5.luc, 2, n), ...(x.c5.mudou ? { mudou: 1 } : {}) };
    if (x.pio && typeof x.pio === 'object') o.pio = { a: n(x.pio.a), n: n(x.pio.n), t: n(x.pio.t), b: L(x.pio.b, 9, n) };
    const C = (c) => (c && typeof c === 'object' ? Object.fromEntries(Object.entries(c).filter(([k, v]) => /^[a-z0-9]{2,6}$/.test(k) && (US ? /^[\w:+>÷ çõ-]{1,170}$/ : /^[\d.+]{1,60}$/).test(String(v))).slice(0, 30)) : null), D = (d) => ((US ? /^\d{10}-\d{2}-\d{6}$/ : /^\d{1,10}$/).test(String(d ?? '')) ? String(d) : null);
    if (US && /^\d{1,10}$/.test(String(x.cik ?? ''))) o.cik = String(x.cik);
    if (x.cf && typeof x.cf === 'object') o.cf = Object.fromEntries(Object.entries(x.cf).filter(([k, v]) => /^(rec|lucc|plc|fco|div)$/.test(k) && /^(igual|confirma|sozinho|cada_um|sem)$/.test(String(v)))); if (x.ret) o.ret = { n: n(x.ret.n), em: /^\d{4}-\d{2}-\d{2}$/.test(String(x.ret.em)) ? x.ret.em : null, m: {} };
    if (x.fz === 1) o.fz = 1; if (D(x.doc)) o.doc = D(x.doc); if (x.ct) o.ct = C(x.ct);
    if (x.dfp && /^\d{4}-\d{2}-\d{2}$/.test(x.dfp.ate || '')) o.dfp = { ate: x.dfp.ate, v: n(x.dfp.v), ...(D(x.dfp.doc) ? { doc: D(x.dfp.doc) } : {}), ...(x.dfp.ct ? { ct: C(x.dfp.ct) } : {}) };
    if (x.pc && typeof x.pc === 'object') o.pc = Object.fromEntries(['fco', 'capex'].filter((k) => Array.isArray(x.pc[k])).map((k) => [k, x.pc[k].slice(0, 3).map(n)]));
    return /^\d{4}-\d{2}-\d{2}$/.test(o.ate || '') ? o : null;
  }

  /* ------------------------------------------ CAIXA: GERAR, REDUZIR DÍVIDA E DISTRIBUIR (v1700) */
  /** Memória do FCF Yield e o que sobra depois das obrigações. São três perguntas diferentes: quanto o negócio gera,
   *  quanto sobra para reduzir dívida e quanto dá para distribuir. Yield alto responde só à primeira. */
  function memoriaCaixa(F, cap) {
    if (!F || F.fin || F.fco == null || F.capex == null) return null;
    const fcl = F.fco - F.capex, c = num(cap), junto = F.jmix > 0, us = F.mk === 'US', sabe = us || (!junto && (F.jurf != null || F.jurop != null)); // nos EUA a regra contábil (ASC 230) põe todo juro pago nas operações
    const juros = sabe ? F.jurf || 0 : null, arr = F.arr ?? null, sobra = sabe ? fcl - juros - (arr || 0) : null;
    const A = (F.anos || []).filter((x) => num(x.fcl) != null), pos = A.filter((x) => x.fcl > 0).length, dl = F.div != null && F.cx != null ? F.div - F.cx : null, pago = F.dvd != null || F.rcp != null ? (F.dvd || 0) + (F.rcp || 0) : null;
    const recorrente = A.length >= 4 ? pos >= A.length - 1 : null;
    const divida = dl == null || sobra == null ? 'sem dado' : dl <= 0 ? 'caixa líquido' : sobra <= 0 ? 'sem folga' : 'com folga';
    const distrib = sobra == null ? 'sem dado' : sobra <= 0 ? 'não demonstrada' : recorrente !== true || (F.lucc != null && F.lucc <= 0) ? 'não comprovada' : pago != null && pago > sobra ? 'acima do que sobrou' : 'coberta no período';
    /* Dupla contagem: só se desconta do caixa livre o que foi pago no financiamento (6.03). Juro pago nas operações já
     * saiu de lá e não é descontado de novo. "provado" exige que as linhas do 6.01 somem o total, sem nada escondido. */
    const juroNoCaixa = us && !(F.jurop > 0) ? 'dentro' : F.jurop > 0 ? 'parte' : F.fz === 1 && F.jurf != null ? 'não' : 'sem prova';
    return { juroNoCaixa, contadoUmaVez: juroNoCaixa === 'não' && !(F.arrop > 0), jurosDevolvidos: F.jurad ?? null, ate: F.ate, fco: F.fco, capex: F.capex, fcl, cap: c, yield: c > 0 ? fcl / c * 100 : null, juros, jurosNasOperacoes: F.jurop ?? null, jurosJuntos: junto, arr, sobra, dvd: F.dvd ?? null, rcp: F.rcp ?? null, pago, aq: F.aq ?? null, vd: F.vd ?? null, dl, anosParaPagar: dl > 0 && sobra > 0 ? dl / sobra : null, positivos: pos, exercicios: A.length, recorrente, divida, distrib, pc: F.pc || null, ct: F.ct || {}, dfp: F.dfp || null, doc: F.doc || null };
  }

  /* ------------------------------------------------- PROVENIÊNCIA DE CADA INDICADOR (v1700) */
  /** Parcelas de cada indicador. cotação e valor de mercado são dado de mercado, não documento. */
  const PARCELAS = Object.freeze({ lpa: ['lucc', 'acoes'], vpa: ['pl', 'acoes'], pl: ['cotacao', 'lucc', 'acoes'], pvp: ['cotacao', 'pl', 'acoes'], roe: ['lucc', 'pl'], roic: ['ebit', 'pl', 'div', 'cx'], margem_liquida: ['lucc', 'rec'], margem_ebitda: ['ebit', 'da', 'rec'], ev_ebitda: ['cap', 'div', 'cx', 'ebit', 'da'], div_liq_ebitda: ['div', 'cx', 'ebit', 'da'], fcf_yield: ['fco', 'capex', 'cap'], conversao: ['fco', 'luc'], dividend_yield: ['prov', 'cotacao'], dividendo_pago: ['dvd', 'acoes', 'cotacao'], payout: ['prov', 'lucc', 'acoes'], cresc_receita: ['tri'], cresc_lucro: ['tri'], graham: ['lucc', 'pl', 'acoes'], bazin: ['prov'], margem_bruta: ['cpv', 'rec'], margem_ebit: ['ebit', 'rec'], roa: ['lucc', 'at'], roce: ['ebit', 'at', 'pc'], giro_ativo: ['rec', 'at'], p_receita: ['cotacao', 'rec', 'acoes'], p_ebitda: ['cotacao', 'ebit', 'da', 'acoes'], p_ebit: ['cotacao', 'ebit', 'acoes'], p_ativo: ['cotacao', 'at', 'acoes'], p_cap_giro: ['cotacao', 'ac', 'pc', 'acoes'], ev_ebit: ['cap', 'div', 'cx', 'ebit'], div_liq_ebit: ['div', 'cx', 'ebit'], div_liq_pl: ['div', 'cx', 'pl'], div_bruta_pl: ['div', 'pl'], liq_corrente: ['ac', 'pc'], pl_ativo: ['pl', 'at'], passivo_ativo: ['pl', 'at'], cagr5_receita: ['anual'], cagr5_lucro: ['anual'], f_score: ['anual'], fcf_margin: ['fco', 'capex', 'rec'], ev_fcf: ['cap', 'div', 'cx', 'fco', 'capex'], peg_ratio: ['cotacao', 'lucc', 'acoes'] });
  const FALTA_RASTRO = Object.freeze({ acoes: 'nº de ações sem conta', cotacao: 'cotação de mercado', cap: 'valor de mercado do TradingView', prov: 'proventos da B3 sem protocolo', tri: 'trimestres anteriores sem documento guardado', anual: 'balanços anuais sem protocolo guardado' });
  /** Um indicador aprovado: a parte contábil é oficial? Cada parcela tem documento e conta? */
  function rastro(a, k) {
    const x = a?.indicadores?.[k], F = a?.entrada?.ficha; if (!x || x.st !== 'ok') return null;
    if (!F || x.sec) return { oficial: false, completa: false, falta: [F ? 'número do TradingView: o balanço não traz a linha ou não bateu com duas fontes' : 'coleta de uma fonte secundária'] };
    const us = a.mk === 'US', falta = [], capTv = !/^cotação ×/.test(a.base?.cap_fonte || ''), fluxo = ['lucc', 'luc', 'ebit', 'da', 'rec', 'fco', 'capex', 'dvd', 'cpv'];
    let oficial = true;
    for (const p of PARCELAS[k] || []) {
      if (us && ((p === 'acoes' && F.ct?.acoes) || (p === 'prov' && F.ct?.dpa))) continue; // nos EUA o próprio documento traz ações e dividendo
      if (p === 'cap') { if (capTv) oficial = false; falta.push(capTv ? FALTA_RASTRO.cap : FALTA_RASTRO.cotacao); } else if (FALTA_RASTRO[p]) falta.push(FALTA_RASTRO[p]);
      else if (!F.ct?.[p] || !F.doc || (fluxo.includes(p) && F.form !== 'DFP' && F.form !== '10-K' && !F.dfp?.doc)) falta.push('conta não gravada');
    }
    return { oficial, completa: !falta.length, falta: [...new Set(falta)] };
  }
  /** Nível de origem de um indicador aprovado. Exclusivo: cada indicador cai em um só.
   *  completo = documento e conta da CVM em cada parcela · oficial = parte contábil da CVM ou da B3, mas alguma parcela
   *  sem protocolo ou conta · secundario = alguma parcela além da cotação vem de fonte secundária. */
  function nivel(a, k) { const q = rastro(a, k); return !q ? null : q.completa ? 'completo' : q.oficial ? 'oficial' : 'secundario'; }
  /** Conta dos níveis. aprovados = completos + soOficiais + secundarios. oficiais = completos + soOficiais; parciais = soOficiais + secundarios. */
  function proveniencia(foto) {
    const n = { previstos: 0, aprovados: 0, retirados: 0, naoSeAplica: 0, semDado: 0, completos: 0, soOficiais: 0, secundarios: 0 };
    for (const a of foto?.ativos || []) for (const [k, x] of Object.entries(a.indicadores)) {
      n.previstos++;
      if (x.st === 'ok') { n.aprovados++; n[{ completo: 'completos', oficial: 'soOficiais', secundario: 'secundarios' }[nivel(a, k)]]++; }
      else if (x.st === 'conf') n.retirados++; else if (x.st === 'na') n.naoSeAplica++; else n.semDado++;
    }
    n.oficiais = n.completos + n.soOficiais; n.parciais = n.soOficiais + n.secundarios;
    n.fecha = n.completos + n.soOficiais + n.secundarios === n.aprovados && n.aprovados + n.retirados + n.naoSeAplica + n.semDado === n.previstos;
    return n;
  }

  /* ------------------------------------------------------- PREÇO JUSTO (DCF) */
  /** Conta do valor justo refeita do zero, para conferir quem calculou. d: {fcl,wacc,cresc,perp,anos,dl,acoes,preco,faixa}. */
  function provarValorJusto(d, F = null) {
    const pv = [], ok = (v) => num(v) != null;
    const conta = (fcl) => { let pvp = 0, fl = fcl; for (let i = 1; i <= d.anos; i++) { fl *= 1 + d.cresc; pvp += fl / (1 + d.wacc) ** i; } const t = fl * (1 + d.perp) / (d.wacc - d.perp) / (1 + d.wacc) ** d.anos; return { ev: pvp + t, t, preco: (pvp + t - d.dl) / d.acoes }; };
    if (![d.fcl, d.wacc, d.cresc, d.perp, d.anos, d.dl, d.acoes, d.preco].every(ok)) return { ok: false, provas: [P('V0', 'valor justo', 'Todas as premissas presentes', false, 'Falta premissa')], premissas: 'insuficientes' };
    const taxas = d.wacc > d.perp; pv.push(P('V1', 'valor justo', 'Taxa de desconto maior que o crescimento eterno', taxas));
    const x = taxas ? conta(d.fcl) : null;
    pv.push(P('V2', 'valor justo', 'Valor terminal e dívida descontada uma vez', x ? Math.abs(x.preco / d.preco - 1) <= 0.005 : false));
    if (F?.acoes_ok) pv.push(P('V3', 'valor justo', 'Mesmo número de ações da ficha', Math.abs(d.acoes / F.acoes_ok - 1) <= 0.02));
    if (F?.dl != null) pv.push(P('V4', 'valor justo', 'Mesma dívida líquida do balanço', Math.abs(d.dl - F.dl) <= Math.max(1e6, Math.abs(F.dl) * 0.02)));
    if (F?.fcl != null && !d.outraBase) pv.push(P('V5', 'valor justo', 'Caixa livre de 12 meses da ficha', Math.abs(d.fcl - F.fcl) <= Math.max(1e6, Math.abs(F.fcl) * 0.02)));
    const f = d.faixa; if (f) pv.push(P('V6', 'valor justo', 'Cenários em ordem', [f.conservador, f.base, f.otimista].filter(ok).every((v, i, a) => !i || v >= a[i - 1])));
    pv.push(P('V7', 'valor justo', 'Balanço e cotação na mesma moeda', d.moeda_ok !== false));
    /* Matemática certa não é premissa boa: a sensibilidade fica separada. */
    const menos = x ? conta(d.fcl * 0.9).preco : null, queda = x && x.preco > 0 ? r((menos / x.preco - 1) * 100, 1) : null, terminal = x && x.ev > 0 ? r(x.t / x.ev * 100, 0) : null;
    return { ok: pv.every((p) => p.ok !== false), provas: pv, sensibilidade: { menos10: r(menos), queda, terminal }, premissas: queda != null && (queda <= -18 || terminal >= 75) ? 'frágeis' : 'razoáveis' };
  }

  /* ------------------------------------------------------------ CERTIFICADO */
  /** Texto canônico: chaves em ordem, para o mesmo conteúdo dar sempre o mesmo código. */
  const canon = (x) => (x === undefined ? 'null' : x === null || typeof x !== 'object' ? JSON.stringify(x) : Array.isArray(x) ? '[' + x.map(canon).join(',') + ']' : '{' + Object.keys(x).filter((k) => x[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + canon(x[k])).join(',') + '}');
  function codigo(x) { const s = canon(x); let a = 0x811c9dc5, b = 0x1000193; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ (c + i), 0x85ebca6b); } return ((a >>> 0).toString(36) + (b >>> 0).toString(36)).toUpperCase().slice(0, 10); }
  const congela = (o) => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(congela); } return o; };
  /** ativos: [{tk, mk, preco, preco_em, preco_fonte, ficha|row, sec, tv}]. Devolve a foto congelada de uma geração. */
  function certificar(ativos, o = {}) {
    const em = o.em || new Date().toISOString(), hoje = o.hoje || new Date(Date.parse(em) - 3 * 36e5).toISOString().slice(0, 10); // dia de Brasília
    const A = (ativos || []).map((a) => {
      const us = a.mk === 'US', fu = us && fichaServe(a.ficha, a.row) ? a.ficha : null, res = us ? provarUS(a.row || {}, a.sec, fu, a.preco, { hoje }) : a.ficha?.ate ? provar(a.ficha, a.preco, a.tv || {}, { hoje }) : null;
      return { tk: a.tk, mk: us ? 'US' : 'BR', moeda: us ? 'USD' : 'BRL', preco: num(a.preco), preco_em: a.preco_em || null, preco_fonte: a.preco_fonte || null, balanco: us ? fu?.ate || a.row?.data_competencia_balanco || null : a.ficha?.ate || null, documento: us ? fu?.form || a.row?.documento_balanco_tipo || null : a.ficha?.form ? a.ficha.form + (a.ficha.doc_v > 1 ? ' versão ' + a.ficha.doc_v : '') : null, entrada: us ? { row: a.row || null, sec: a.sec?.balanco || null, ...(fu ? { ficha: fu } : {}) } : { ficha: a.ficha || null, tv: a.tv || {} }, indicadores: o.completa ? res?.I || {} : Object.fromEntries(Object.entries(res?.I || {}).filter(([k]) => !NOVOS.includes(k))), // v1754: o certificado do duelo lista só o que o duelo imprime
        provas: res?.provas || [], base: res?.base || null };
    });
    const taxas = o.taxas ? Object.fromEntries(Object.entries(o.taxas).map(([k, t]) => [k, { v: t.v, data: t.data, st: t.st }])) : null;
    const corpo = { formulas: FORMULAS_VERSAO, hoje, ativos: A, taxas, ...(o.completa ? { completa: true } : {}) };
    return congela({ id: 'DT-' + hoje.replace(/-/g, '').slice(2) + '-' + codigo(corpo), em, ...corpo });
  }
  /** Refaz a conta com a entrada guardada. Igual = o relatório pode ser reproduzido. */
  function reproduz(foto) {
    if (!foto) return false;
    const A = foto.ativos.map((a) => ({ tk: a.tk, mk: a.mk, preco: a.preco, preco_em: a.preco_em, preco_fonte: a.preco_fonte, ...(a.mk === 'US' ? { row: a.entrada.row, sec: a.entrada.sec ? { balanco: a.entrada.sec } : null, ficha: a.entrada.ficha || null } : { ficha: a.entrada.ficha, tv: a.entrada.tv }) }));
    return certificar(A, { em: foto.em, hoje: foto.hoje, taxas: foto.taxas, completa: foto.completa === true }).id === foto.id;
  }
  /** Mínimo para gerar: cotação de cada ativo e pelo menos 4 indicadores aprovados em cada um. */
  function minimo(foto) {
    const falta = [];
    for (const a of foto?.ativos || []) {
      if (!(a.preco > 0)) falta.push(a.tk + ': sem cotação');
      const l = Object.values(a.indicadores), ok = l.filter((x) => x.st === 'ok').length; if (l.length && ok < 4) falta.push(a.tk + ': só ' + ok + ' indicadores conferidos');
    }
    return { ok: !falta.length, falta };
  }
  const ROTULO = Object.freeze({ na: 'não se aplica', conf: 'em conferência', cob: 'faltam dados', unica: 'uma fonte só' });
  /** Linhas prontas do certificado, iguais em todos os PDFs. */
  function textoCertificado(foto) {
    if (!foto) return null;
    const A = foto.ativos, cont = (f) => A.reduce((s, a) => s + Object.values(a.indicadores).filter(f).length, 0), hora = (t) => { const d = new Date(t); return Number.isFinite(+d) ? d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '') : 'sem hora'; };
    const ok = cont((x) => x.st === 'ok'), fora = cont((x) => x.st === 'conf'), sem = A.filter((a) => !a.provas.length).map((a) => a.tk), taxas = Object.values(foto.taxas || {}), tx = taxas.filter((t) => t.st === 'conferida').length;
    const pv = proveniencia(foto), temBR = A.some((a) => a.mk === 'BR'), temUS = A.some((a) => a.mk === 'US'), usOf = A.some((a) => a.mk === 'US' && a.entrada?.ficha), org = [temBR ? 'da CVM ou da B3' : '', temUS ? 'da SEC' : ''].filter(Boolean).join(', ');
    const linhas = [
      ['Código da foto', foto.id], ['Gerado em', hora(foto.em)],
      ['Previstos', pv.previstos + ' indicadores = ' + pv.aprovados + ' aprovados + ' + pv.retirados + ' retirados + ' + pv.naoSeAplica + ' não se aplicam + ' + pv.semDado + ' sem dado'],
      ['Aprovados', pv.aprovados + ' com a conta refeita = ' + pv.completos + ' (A) + ' + pv.soOficiais + ' (B) + ' + pv.secundarios + ' (C). Cada um está em um nível só'],
      ['A · Completo', pv.completos + ': documento e conta oficial em cada parcela'],
      ['B · Oficial', pv.soOficiais + ': parte contábil ' + org + ', com alguma parcela sem protocolo (' + (temBR ? 'número de ações, proventos, ' : '') + 'trimestres antigos) ou com cotação de mercado'],
      ['C · Secundária', pv.secundarios + ': usam valor de mercado ou número de fonte secundária'],
      ['Somas', 'fonte oficial = A + B = ' + pv.oficiais + ' · rastro parcial = B + C = ' + pv.parciais + '. O nível B entra nas duas, por isso elas não se somam'],
      ...A.map((a) => [a.tk, (a.preco > 0 ? 'cotação de ' + hora(a.preco_em || foto.em) : 'sem cotação') + ' · ' + (a.balanco ? 'balanço de ' + br(a.balanco) + (a.documento ? ' (' + a.documento + (a.entrada?.ficha?.doc ? ', documento ' + a.entrada.ficha.doc : '') + ')' : '') : 'sem balanço oficial') + ' · ' + a.moeda]),
      ['Resultado', 'soma de 12 meses; saldos do último balanço'], ['Fontes', [A.some((a) => a.mk === 'BR') ? 'CVM (balanços e ações), B3 (proventos), TradingView (cotação e valor de mercado)' : '', A.some((a) => a.mk === 'US') ? usOf ? 'SEC (10-K e 10-Q, 12 meses) e TradingView (cotação e o que está no nível C)' : 'SEC (balanço anual) e TradingView' : ''].filter(Boolean).join('; ')],
      ...(taxas.length ? [['Taxas', tx + ' de ' + taxas.length + ' conferidas']] : []), ['Fórmulas', foto.formulas]];
    const excl = []; for (const a of A) { for (const [k, x] of Object.entries(a.indicadores)) if (x.st !== 'ok') excl.push({ tk: a.tk, k, nome: NOMES[k] || k, st: x.st, rotulo: ROTULO[x.st] || x.st, motivo: x.motivo }); }
    const avisos = []; for (const a of A) for (const p of a.provas) if (p.ok === false && !p.grave) avisos.push(a.tk + ' · ' + p.nome + ': ' + p.detalhe);
    for (const tk of sem) avisos.push(tk + ' · sem balanço oficial ligado ao código: números de uma fonte só');
    return { titulo: fora || sem.length || !pv.fecha ? 'Cálculo conferido, com ressalvas' : 'Cálculo conferido', linhas, proveniencia: pv, excluidos: excl, avisos, nota: 'Este selo garante que a conta foi refeita e passou nas provas. Não é comprovação documental de todos os números: só os do nível A têm documento e conta em cada parcela. Também não diz se o método ou as premissas servem para a empresa.' };
  }
  /** Texto de um indicador: valor formatado ou o motivo de não ter valor. */
  function mostra(fiscal, k, texto) { const s = fiscal?.st?.[k]; return s && s !== 'desf' && s !== 'unica' ? ROTULO[s] || s : texto; }

  /* --------------------------------------------------------------- TEXTO IA */
  /** Afirmações da IA que os dados certificados desmentem. Devolve o motivo ou null. ctx: {ativos:{tk:{fiscal, ind, corr}}}. */
  function contradiz(texto, ctx) {
    const A = ctx?.ativos || {}, tks = Object.keys(A), frases = String(texto || '').split(/(?<=[.!?])\s+|\n+/);
    for (const f of frases) {
      if (/\b(gest[aã]o de custos|controle de custos|disciplina de capital|vantagem competitiva|qualidade da gest[aã]o)\b/i.test(f) && !/\b(não|sem|falta)\b/i.test(f) && !/\?$/.test(f)) return 'O texto afirma algo que os dados do relatório não mostram.';
      const cit = tks.filter((t) => f.toUpperCase().includes(t)), alvo = cit.length ? cit : tks.length === 1 ? tks : []; if (!alvo.length) continue;
      const neg = /\b(não|nem|sem|apesar|embora|contra|falta|ausência|menos)\b/i.test(f);
      for (const t of alvo) {
        const a = A[t], v = (k) => num(a.ind?.[k]?.v ?? a.ind?.[k]);
        if (!neg && a.corr != null && a.corr < 0 && /(prote[cç][aã]o|hedge|defesa|blindagem)[^.]{0,40}(cambi|d[oó]lar)|(cambi|d[oó]lar)[^.]{0,30}(prote[cç][aã]o|hedge)/i.test(f)) return t + ' cai quando o dólar sobe: não é proteção cambial.';
        if (!neg && v('roe') != null && v('roe') < 0 && /(lucrativ|rentabilidade (s[oó]lida|alta|elevada|robusta)|bom retorno)/i.test(f)) return t + ' teve prejuízo em 12 meses.';
        if (!neg && v('fcf_yield') != null && v('fcf_yield') > 0 && /(queima|consumo) de caixa|caixa livre negativ/i.test(f)) return t + ' gerou caixa livre em 12 meses.';
        if (!neg && v('fcf_yield') != null && v('fcf_yield') < 0 && /(forte|s[oó]lida|boa|robusta) gera[cç][aã]o de caixa/i.test(f)) return t + ' teve caixa livre negativo em 12 meses.';
        if (!neg && v('div_liq_ebitda') != null && v('div_liq_ebitda') > 3 && /(baixo endividamento|pouca d[ií]vida|d[ií]vida (baixa|confort[aá]vel|controlada))/i.test(f)) return t + ' tem dívida alta para o EBITDA.';
      }
    }
    return null;
  }
  return Object.freeze({ FORMULAS_VERSAO, FORMULAS, NOVOS, PIO, cinco, piotroski, CAMPO, NOMES, INDICADORES, UNITS, ROTULO, fichaBR, travar, TRAVA_RONDAS, fichaUS, fichaServe, finUS, tvUS, proventos12m, proventosDoCodigo, proventosCorrigidos, eventosAcoes, provar, provarUS, aplicar, aplicarUS, dividendos, selo, desfazer, segundaFonte, medianaAnos, limparFicha, provarValorJusto, certificar, reproduz, minimo, memoriaCaixa, rastro, nivel, proveniencia, PARCELAS, textoCertificado, mostra, contradiz, codigo, difere });
});
;
/* === src/shared/dados-unicos-v1652.js === */
/* v1652 — Dados únicos: uma fonte e uma regra para cada tipo de dado, usadas por todas as telas
 * (app, Terminal, Research, Screener, fichas, PDFs, carteira). Se duas telas mostram o mesmo dado,
 * as duas chamam a mesma função daqui e mostram o mesmo número.
 *
 * Preço: Profit ao vivo (≤ 3 min) → entre Profit salvo, leituras de Cotações e a rota pública
 *   /v1/cotacoes-ativos (TradingView), fica a mais nova. Empate de até 1 s: Profit.
 * Fundamentos: P/L, P/VP, DY e valor de mercado da coleta, refeitos pelo preço único
 *   (P/L e P/VP sobem com o preço, DY cai). Limites iguais em todas as telas: P/L > 200,
 *   P/VP > 50, EV/EBITDA > 100 e DY > 35% viram "sem dado".
 * Macro: taxas-registro-v1699.js (uma entrada por taxa: fonte, faixa, prazo e conferência). Sem valor fixo de reserva.
 * Fundamentos certificados: dados-certificados-v1699.js com a ficha oficial de dados-publicos/fiscal-dados.json.
 * Sem Supabase e sem timer: carrega sob demanda e guarda a última leitura no aparelho.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && !root.DiarioDados) root.DiarioDados = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1652;
  const CF = 'https://diario-trader.lucianosilva43567.workers.dev/v1/';
  const PROFIT_FRESCO = 180000;
  const num = (x) => { if (x === null || x === undefined || x === '') return null; const n = Number(x); return Number.isFinite(n) ? n : null; };
  const hora = (o) => {
    if (!o) return null;
    const v = o.at ?? o.em ?? o.horarioPreco ?? o.priceAt ?? o.dado_em ?? o.data ?? null;
    if (typeof v === 'number') return v > 1e12 ? v : v * 1000;
    const t = Date.parse(v || '');
    return Number.isFinite(t) ? t : null;
  };

  /* ------------------------------------------------------------------ PREÇO */
  /** Regra única de preço. c = {profit, profitSalvo, outros:[...]} com {px, at|em, d1, ant, fonte}. */
  function escolherPreco(c, agora = Date.now()) {
    const ok = (q) => q && num(q.px ?? q.preco ?? q.ult) > 0;
    const norm = (q, fonte) => {
      const px = num(q.px ?? q.preco ?? q.ult), ant = num(q.ant ?? q.fechamentoAnterior ?? q.pc);
      const d1 = num(q.d1 ?? q.var ?? q.chg) ?? (ant > 0 ? (px / ant - 1) * 100 : null);
      const h = hora(q);
      return { px, d1, ant: ant ?? (d1 != null ? px / (1 + d1 / 100) : null), at: h ? new Date(h).toISOString() : null, fonte: fonte || q.fonte || 'TradingView', src: (fonte || q.fonte) === 'Profit' ? 'Profit' : (q.src || 'TV') };
    };
    const pf = c?.profit;
    if (ok(pf)) { const h = hora(pf); if (h && h <= agora + 60000 && agora - h < PROFIT_FRESCO) return Object.assign(norm(pf, 'Profit'), { aoVivo: true }); }
    const lista = [];
    if (ok(c?.profitSalvo)) lista.push(norm(c.profitSalvo, 'Profit'));
    if (ok(pf)) lista.push(norm(pf, 'Profit'));
    for (const q of c?.outros || []) if (ok(q)) lista.push(norm(q));
    if (!lista.length) return null;
    lista.sort((a, b) => {
      const ha = hora(a), hb = hora(b);
      if (ha && hb && Math.abs(ha - hb) > 1000) return hb - ha;
      if (ha && !hb) return -1;
      if (hb && !ha) return 1;
      return (b.fonte === 'Profit') - (a.fonte === 'Profit');
    });
    return lista[0];
  }
  /** Preço único do ativo (app e Terminal). Usa DiarioPreco quando existe. */
  function preco(tk, mk, agora = Date.now()) {
    try { return w.DiarioPreco?.get?.(tk, mk, agora) || null; } catch { return null; }
  }
  function px(tk, mk, reserva) { const q = preco(tk, mk); return q && q.px > 0 ? q.px : (num(reserva) > 0 ? num(reserva) : null); }
  /** Garante o preço de uma lista de ativos (um pedido em lotes de 60). */
  function garantirPrecos(tks, mk) {
    try { return w.DiarioPreco?.garantir ? w.DiarioPreco.garantir(tks, mk) : Promise.resolve(false); } catch { return Promise.resolve(false); }
  }

  /* ----------------------------------------------------------- FUNDAMENTOS */
  const LIMITES = Object.freeze({ pl: 200, pvp: 50, ev_ebitda: 100, dy: 35 });
  const precoBase = (r) => num(r?.preco_base1652 ?? r?.preco_referencia ?? r?.preco_coleta ?? r?.close ?? r?.preco);
  /** Múltiplos refeitos pelo preço único. row: linha da coleta; pxAgora: preço único (opcional). */
  function multiplos(row, pxAgora) {
    if (!row) return null;
    const base = precoBase(row);
    const p = num(pxAgora) > 0 ? num(pxAgora) : base;
    const f = base > 0 && p > 0 ? p / base : 1;
    const pl0 = num(row.pl ?? row.p_l ?? row.price_earnings_ttm), pvp0 = num(row.pvp ?? row.p_vp ?? row.price_book_fq);
    const dy0 = num(row.dividend_yield ?? row.dy ?? row.dividends_yield_current), cap0 = num(row.valor_mercado_brl ?? row.market_cap_usd ?? row.market_cap ?? row.cap);
    const ev0 = num(row.ev_ebitda);
    const corta = (v, lim, k) => (v == null ? null : (k === 'dy' ? (v < 0 || v > lim ? null : v) : (Math.abs(v) > lim ? null : v)));
    return {
      preco: p, precoBase: base, fator: f,
      pl: corta(pl0 == null ? null : pl0 * f, LIMITES.pl, 'pl'),
      pvp: corta(pvp0 == null ? null : pvp0 * f, LIMITES.pvp, 'pvp'),
      dy: corta(dy0 == null ? null : dy0 / f, LIMITES.dy, 'dy'),
      ev_ebitda: corta(ev0, LIMITES.ev_ebitda, 'ev'),
      cap: cap0 == null ? null : cap0 * f
    };
  }
  /** v1654: fundamentos de uma ação dos EUA, iguais no Research e no Terminal. row: linha do screener US
   * (/v1/screeners?market=US); cons: consenso (consenso-btc.json, consenso_us[tk]) quando houver.
   * P/L projetado: consenso refeito pelo preço único (P/L × preço ÷ preço do consenso); sem consenso, o
   * forward da coleta refeito do mesmo jeito. Yields caem quando o preço sobe. */
  function fundamentosUS(row, pxAgora, cons) {
    if (!row) return null;
    const m = multiplos(row, pxAgora);
    const p = m.preco, f = m.fator;
    const fc = cons && num(cons.close) > 0 && p > 0 ? p / num(cons.close) : null;
    const fwdC = num(cons?.forwardPE), fwdR = num(row.forward_pe);
    let peProj = fwdC != null && fc ? fwdC * fc : (fwdR != null ? fwdR * f : null);
    if (peProj != null && Math.abs(peProj) > LIMITES.pl) peProj = null;
    const yieldF = (v) => { const n = num(v); return n == null ? null : n / f; };
    const tsy = yieldF(row.total_shareholder_yield ?? row.dividend_yield);
    return {
      preco: p, fator: f, pl: m.pl, peProj, pvp: m.pvp, dy: m.dy, cap: m.cap, ev_ebitda: m.ev_ebitda,
      fcf_yield: yieldF(row.fcf_yield), tsy: tsy != null && (tsy < 0 || tsy > LIMITES.dy) ? null : tsy,
      roe: num(row.roe), roic: num(row.roic), margem_liquida: num(row.margem_liquida), fcf_margin: num(row.fcf_margin),
      peg: num(row.peg_ratio), divida_ebitda: num(row.net_debt_ebitda), receita_cresc: num(row.revenue_growth_yoy), lpa_cresc: num(row.eps_growth_yoy),
      empresa: row.empresa || row.company_name || null, setor: row.setor || row.sector || null
    };
  }
  /* v1754: os outros múltiplos que andam com o preço. EV anda só pela parte do valor de mercado. */
  const COM_PRECO = Object.freeze(['p_receita', 'p_ebitda', 'p_ebit', 'p_ativo', 'p_cap_giro']);
  /** Aplica multiplos() na própria linha (guarda a base uma vez para não refazer em cima de refeito). */
  function reprecificar(row, pxAgora) {
    if (!row) return row;
    if (row.preco_base1652 == null) row.preco_base1652 = precoBase(row);
    if (row._fund1652 == null) row._fund1652 = { pl: row.pl, pvp: row.pvp, dy: row.dividend_yield ?? row.dy, cap: row.valor_mercado_brl, ev: row.ev_ebitda, dp: row.dividendo_pago, v1754: Object.fromEntries([...COM_PRECO, 'ev_ebit'].filter((k) => num(row[k]) != null).map((k) => [k, row[k]])) };
    const b = row._fund1652;
    const m = multiplos({ preco_base1652: row.preco_base1652, pl: b.pl, pvp: b.pvp, dividend_yield: b.dy, valor_mercado_brl: b.cap, ev_ebitda: b.ev }, pxAgora);
    if (!m) return row;
    row.pl = m.pl; row.pvp = m.pvp; if ('dividend_yield' in row || b.dy != null) row.dividend_yield = m.dy; if ('dy' in row) row.dy = m.dy;
    if (num(b.dp) != null) row.dividendo_pago = num(b.dp) / m.fator; // v1751: o pago também anda com o preço
    if (b.cap != null) row.valor_mercado_brl = m.cap; row.ev_ebitda = m.ev_ebitda;
    for (const [k, v] of Object.entries(b.v1754 || {})) if (k !== 'ev_ebit') row[k] = v * m.fator; else if (num(b.ev) > 0 && num(m.ev_ebitda) > 0) row[k] = v * (m.ev_ebitda / b.ev); // o numerador é o mesmo do EV/EBITDA
    return row;
  }

  /* ----------------------------------------------------------------- MACRO */
  const LS = 'diario-dados-unicos-v1652';
  const cache = { mf: null, juros: null, fred: null, jur: null, ntnb: null, fiscal: null, em: 0 };
  try { const s = JSON.parse(w.localStorage?.getItem(LS) || 'null'); if (s && typeof s === 'object') Object.assign(cache, s); } catch {}
  const guarda = () => { try { w.localStorage?.setItem(LS, JSON.stringify({ mf: cache.mf, juros: cache.juros, fred: cache.fred, jur: cache.jur, ntnb: cache.ntnb, em: cache.em })); } catch {} };
  const mf = () => { try { const g = typeof w.DiarioMacroFiscal === 'function' ? w.DiarioMacroFiscal() : w.DiarioMacroFiscal; return (g && g.brasil) ? g : cache.mf; } catch { return cache.mf; } };
  /* v1699: toda taxa vem do registro único (taxas-registro-v1699.js), que confere faixa, prazo e uma segunda conta.
   * Sem fonte, a taxa fica vazia. O valor fixo que existia aqui escondia a falha e envelhecia calado. */
  const TX = () => w.DiarioTaxas || (typeof require === 'function' ? require('./taxas-registro-v1699.js') : null);
  let memo = null;
  function taxas(agora = Date.now()) {
    const T = TX(); if (!T) return {};
    const m = mf(), k = [cache.em, cache.juros, cache.fred, cache.jur, cache.ntnb, m];
    if (memo && Math.abs(agora - memo.em) < 60000 && memo.k.every((x, i) => x === k[i])) return memo.L;
    memo = { em: agora, k, L: T.ler({ juros: cache.juros, macroFiscal: m, fred: cache.fred, jur: cache.jur, ntnb: cache.ntnb }, agora) };
    return memo.L;
  }
  /** Taxa com valor, data, fonte e situação (st). Sem valor confiável: null. */
  const taxa = (id) => { const t = taxas()[id]; return t && num(t.v) != null ? t : null; };
  const selic = () => taxa('selic'), cdi = () => taxa('cdi'), ipca12 = () => taxa('ipca12'), focus12m = () => taxa('focus12m'), ntnb = () => taxa('ntnb');
  const juroReal = () => taxa('juroReal'), fed = () => taxa('fed'), us10y = () => taxa('us10y'), us2y = () => taxa('us2y');
  /** Só o número. Sem fonte oficial: undefined, para Number() não virar zero (a tela mostra que falta). */
  function valor(nome) { const t = taxa(nome); return t ? t.v : undefined; }
  function fmt(v, d = 2) { const n = num(v); return n == null ? '—' : n.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }); }

  /* v1699: ficha oficial de cada ação (ronda do Fiscal dos Dados, dias úteis). Um arquivo, uma leitura por 6 horas. */
  let vooF = null;
  const fiscal = () => cache.fiscal;
  const fichaFiscal = (tk) => cache.fiscal?.br?.[String(tk || '').toUpperCase()] || null;
  function carregarFiscal() {
    if (cache.fiscal && Date.now() - (cache.fiscalEm || 0) < 6 * 3600e3) return Promise.resolve(cache.fiscal);
    if (vooF) return vooF;
    vooF = jget('dados-publicos/fiscal-dados.json', 15000).then((j) => { if (j?.br) { cache.fiscal = j; cache.fiscalEm = Date.now(); } return cache.fiscal; }).finally(() => { vooF = null; });
    return vooF;
  }
  /* v1702: 12 meses da SEC das ações dos EUA. Só carrega quando um relatório ou um duelo americano pede. */
  let vooUS = null;
  function carregarFiscalUS() {
    if (cache.sec12 && Date.now() - (cache.sec12Em || 0) < 6 * 3600e3) return Promise.resolve(cache.sec12);
    if (vooUS) return vooUS;
    vooUS = jget('dados-publicos/sec-12m.json', 20000).then((j) => { if (j?.empresas) { cache.sec12 = j; cache.sec12Em = Date.now(); } return cache.sec12 || null; }).finally(() => { vooUS = null; });
    return vooUS;
  }
  const fichaFiscalUS = (tk) => { const t = String(tk || '').toUpperCase(), x = cache.sec12?.empresas?.[t]; return x && w.DiarioFiscal?.fichaUS ? w.DiarioFiscal.fichaUS(t, x) : null; };
  /** Linha de Ranking com os números conferidos. Brasil: ficha da CVM; EUA: contas da coleta entre si e com a SEC. */
  function certificarLinha(row, mk = 'BR') {
    const F = w.DiarioFiscal; if (!F || !row) return row;
    try { if (mk === 'US') { const f = fichaFiscalUS(row.ticker), L = row.fiscal && !(f && !row.fiscal.of) ? row : F.aplicarUS(row, null, f); if (!f || L.margem_ebit !== undefined || !F.NOVOS) return L; const c = F.aplicarUS(L, null, f, { completa: true }), n = {}; for (const k of F.NOVOS) if (c[k] != null) n[k] = c[k]; return { ...L, ...n }; } /* v1754: ficha completa também nos EUA */ const f = fichaFiscal(row.ticker); return comNota(f || !row.fiscal?.ate ? F.aplicar(row, f, { preco: row.preco_referencia }) : row); } catch { return row; }
  }
  /** v1754: a nota nasce aqui, junto com a linha certificada. Quem lê a linha lê a mesma nota: ficha, Rankings, carteiras, PDF e Terminal. */
  function comNota(row) {
    if (row.fiscal?.ate && row.pl_ativo === undefined) return row; // linha de coleta antiga, sem a ficha completa: fica a nota que veio com ela
    const d = w.DiarioScreenersInteligencia?.diagnostics?.('BR', row); if (!d) return row;
    return { ...row, score_quant_br: d.modelScore, score_model_version: d.expectedVersion, pilares: Object.fromEntries(d.parts.map((p) => [p.id, p.score])) };
  }

  let voo = null;
  async function jget(url, ms = 9000) {
    if (typeof fetch !== 'function') return null;
    const ac = typeof AbortController === 'function' ? new AbortController() : null;
    const t = ac ? setTimeout(() => ac.abort(), ms) : null;
    try { const r = await fetch(url, { signal: ac?.signal, credentials: 'omit' }); return r.ok ? await r.json() : null; } catch { return null; } finally { if (t) clearTimeout(t); }
  }
  /** Carrega as fontes de macro (uma vez a cada 10 min, ou forçado). */
  function carregar(forcar = false) {
    if (voo) return voo;
    if (!forcar && Date.now() - (cache.em || 0) < 600000 && cache.juros && cache.fred) return Promise.resolve(api);
    voo = Promise.all([jget(CF + 'juros'), jget('dados-publicos/fred-eua.json'), jget(CF + 'macro?modo=cotacoes&aba=jur'), jget('dados-publicos/macro-fiscal.json'), jget('dados-publicos/ntnb-tesouro.json')])
      .then(([j, f, jur, m, nt]) => {
        if (j) cache.juros = j; if (f?.series) cache.fred = { versao: f.versao, gerado_em: f.gerado_em, series: Object.fromEntries(Object.entries(f.series).map(([k, s]) => [k, (s || []).slice(-400)])) };
        if (jur) cache.jur = jur; if (m?.brasil) cache.mf = m; if (nt?.titulos) cache.ntnb = nt;
        cache.em = Date.now(); guarda();
        try { w.dispatchEvent?.(new CustomEvent('diario:dados', { detail: { versao: VERSAO } })); } catch {}
        return api;
      }).finally(() => { voo = null; });
    return voo;
  }
  /** Para testes e para o Terminal, que já tem os arquivos carregados: injeta as fontes. */
  function alimentar(o = {}) {
    if (o.juros) cache.juros = o.juros; if (o.fred) cache.fred = o.fred.series ? o.fred : { series: o.fred }; if (o.jur) cache.jur = o.jur; if (o.macroFiscal) cache.mf = o.macroFiscal; if (o.ntnb) cache.ntnb = o.ntnb; if (o.sec12) { cache.sec12 = o.sec12; cache.sec12Em = Date.now(); } if (o.fiscal) { cache.fiscal = o.fiscal; cache.fiscalEm = Date.now(); } memo = null;
    cache.em = Date.now();
    return api;
  }

  const api = Object.freeze({
    versao: VERSAO, escolherPreco, preco, px, garantirPrecos,
    LIMITES, multiplos, reprecificar, fundamentosUS,
    macro: Object.freeze({ selic, cdi, ipca12, focus12m, ntnb, juroReal, fed, us10y, us2y, valor, taxas, taxa }),
    fiscal, fichaFiscal, carregarFiscal, carregarFiscalUS, fichaFiscalUS, certificarLinha,
    carregar, alimentar, fmt, _cache: cache
  });
  return api;
});
;
