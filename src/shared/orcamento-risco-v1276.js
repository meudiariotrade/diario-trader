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

let hojeOrig = null;
const COR = { verde: '#10B981', ambar: '#F59E0B', vermelho: '#EF4444' };
function cartao(dia) {
  const st = estado(dia); if (!st) return '';
  if (st.dia === hojeBR()) avisar(st);
  const c = cfg();
  const barra = (k) => k.lim == null ? `<div class="or1276-l"><span>${E(k.nome[0].toUpperCase() + k.nome.slice(1))}</span><small>sem limite definido</small></div>` :
    `<div class="or1276-l"><span>${E(k.nome[0].toUpperCase() + k.nome.slice(1))}</span><b>${BRL(k.pl)}</b><small>${N(k.consumoPct, 0)}% de ${BRL(k.lim)} · resta ${BRL(k.resta)}</small>` +
    `<div class="or1276-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(Math.min(100, k.consumoPct))}"><i style="width:${Math.min(100, k.consumoPct).toFixed(0)}%;background:${COR[k.cor]}"></i></div></div>`;
  return `<div class="card or1276" aria-label="Orçamento de risco"><b>Orçamento de risco</b>` +
    `<div class="or1276-g">${st.camadas.map(barra).join('')}</div>` +
    `<p class="or1276-m ${st.fator === 0 ? 'r' : st.fator < 1 ? 'a' : 'g'}"><b>Mão sugerida: ${st.fator === 0 ? 'pare' : Math.round(st.fator * 100) + '%'}</b> · ${E(st.motivo)}</p>` +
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
w.DiarioOrcamentoRisco = Object.freeze({ versao: 1276, estado, cartao, acoplar, plPeriodo });
})(typeof window !== 'undefined' ? window : globalThis);
