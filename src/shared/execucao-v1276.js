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
