/* v1304 — Fluxo da B3 pelas 5 categorias de investidor (estrangeiro, institucional, pessoa física,
 * instituição financeira e outros), dentro do card "Fluxo estrangeiro na B3" (Mercado › Cotações).
 * Dados: /v1/fluxo (B3 via Dados de Mercado, R$ milhões, diário com defasagem). Só conta e desenha; sem rede.
 * O saldo das 5 categorias fecha em zero a cada pregão (quem vende para quem compra): o código confere e avisa se não fechar. */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioFluxo5 = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
'use strict';

const CATS = Object.freeze([
  ['est', 'Estrangeiro'], ['inst', 'Institucional'], ['pf', 'Pessoa física'], ['ifin', 'Instituição financeira'], ['out', 'Outros'],
]);
const JANELAS = Object.freeze([1, 5, 20]);
const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** R$ milhões → "+R$ 1,29 bi" / "−R$ 385 mi" (sinal sempre escrito). */
function mi(v) {
  if (v == null || !Number.isFinite(v)) return '—';
  const a = Math.abs(v), s = v > 0 ? '+' : v < 0 ? '−' : '';
  return s + 'R$ ' + (a >= 1000 ? (a / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' bi' : a.toLocaleString('pt-BR', { maximumFractionDigits: 0 }) + ' mi');
}

/** linhas (mais recente primeiro) → somas por categoria em 1, 5 e 20 pregões + contraparte e fechamento do dia. */
function resumo(linhas) {
  const L = (Array.isArray(linhas) ? linhas : []).filter((x) => x && /^\d{4}-\d{2}-\d{2}$/.test(x.d));
  if (!L.length) return null;
  const soma = (n, k) => L.slice(0, n).reduce((s, x) => s + (Number.isFinite(x[k]) ? x[k] : 0), 0);
  const janelas = {};
  for (const n of JANELAS) janelas[n] = { n: Math.min(n, L.length), valores: Object.fromEntries(CATS.map(([k]) => [k, soma(n, k)])) };
  const dia = L[0];
  const fechamento = CATS.reduce((s, [k]) => s + (Number.isFinite(dia[k]) ? dia[k] : 0), 0);
  const compras = CATS.filter(([k]) => dia[k] > 0), vendas = CATS.filter(([k]) => dia[k] < 0);
  const totalCompra = compras.reduce((s, [k]) => s + dia[k], 0);
  // Contraparte do estrangeiro: o lado oposto com maior valor, e quanto ele representa do lado oposto.
  let contraparte = null;
  if (Number.isFinite(dia.est) && dia.est !== 0) {
    const lado = dia.est < 0 ? compras : vendas;
    const tot = lado.reduce((s, [k]) => s + Math.abs(dia[k]), 0);
    const top = lado.filter(([k]) => k !== 'est').sort((a, b) => Math.abs(dia[b[0]]) - Math.abs(dia[a[0]]))[0];
    if (top && tot > 0) contraparte = { k: top[0], nome: top[1], valor: dia[top[0]], pct: Math.abs(dia[top[0]]) / tot * 100 };
  }
  return { d: dia.d, dia, janelas, fechamento, fechaZero: Math.abs(fechamento) < 1, totalCompra, contraparte, amostra: L.length };
}

/** v1778: dia publicado todo zerado ainda não foi divulgado: não é pregão com saldo zero. Tira o dia e refaz os totais do card. */
function limpar(e) {
  const L = Array.isArray(e?.linhas) ? e.linhas : [], R = L.filter((x) => x && CATS.some(([k]) => x[k]));
  if (R.length === L.length || !R.length) return e;
  const u = R[0], mes = R.filter((x) => x.d.slice(0, 7) === u.d.slice(0, 7)), sg = Math.sign(u.est);
  let seq = 0;
  for (const x of R) { if (sg && Math.sign(x.est) === sg) seq++; else break; }
  return { ...e, linhas: R, ultimo: u, mes: mes.reduce((s, x) => s + x.est, 0), dias_no_mes: mes.length, dias_seguidos: seq, sentido: sg > 0 ? 'entrada' : sg < 0 ? 'saída' : 'zero' };
}

const cls = (v) => (v > 0 ? 'g' : v < 0 ? 'r' : 'mut');

/** Bloco HTML (classes do card antigo + .fx1304). */
function html(e) {
  const r = resumo(e?.linhas);
  if (!r) return '';
  const max = Math.max(1, ...CATS.map(([k]) => Math.abs(r.dia[k] || 0)));
  const linhas = CATS.map(([k, nome]) => {
    const v = r.dia[k], w = Math.round(Math.abs(v || 0) / max * 50);
    return `<div class="fx1304-l" role="row"><span role="rowheader">${E(nome)}</span>` +
      `<span class="fx1304-bar" aria-hidden="true"><i class="${v >= 0 ? 'c' : 'v'}" style="width:${w}%"></i></span>` +
      JANELAS.map((n) => `<b role="cell" class="${cls(r.janelas[n].valores[k])}">${mi(r.janelas[n].valores[k])}</b>`).join('') + '</div>';
  }).join('');
  const cab = `<div class="fx1304-l fx1304-h" role="row"><span role="columnheader">Categoria</span><span class="fx1304-bar fx1304-vz" aria-hidden="true"></span>` +
    JANELAS.map((n) => `<b role="columnheader">${n === 1 ? 'No dia' : r.janelas[n].n + ' pregões'}</b>`).join('') + '</div>';
  const cp = r.contraparte
    ? `<p class="sm">Contraparte do estrangeiro em ${E(r.d.slice(8, 10) + '/' + r.d.slice(5, 7))}: <b>${E(r.contraparte.nome)}</b> ${r.contraparte.valor > 0 ? 'comprou' : 'vendeu'} ${mi(r.contraparte.valor)}, ${Math.round(r.contraparte.pct)}% do lado ${r.dia.est < 0 ? 'comprador' : 'vendedor'}.</p>`
    : '';
  const aviso = r.fechaZero ? '' : `<p class="sm am">As 5 categorias não fecham em zero neste pregão (sobra ${mi(r.fechamento)}): a fonte pode ter publicado o dia incompleto.</p>`;
  return `<div class="fx1304"><div class="fx1304-t" role="table" aria-label="Saldo por categoria de investidor (R$)">${cab}${linhas}</div>${cp}${aviso}` +
    `<p class="sm mut">Saldo comprador (+) ou vendedor (−) de cada categoria no mercado à vista da B3; a soma das 5 fecha em zero a cada pregão. Amostra: ${r.amostra} pregões.</p></div>`;
}

return Object.freeze({ versao: 1304, CATS, JANELAS, mi, resumo, limpar, html });
});
