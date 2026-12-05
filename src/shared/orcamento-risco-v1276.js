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
