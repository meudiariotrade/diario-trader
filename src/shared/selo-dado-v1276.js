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
