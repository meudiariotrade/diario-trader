/* v1526 — Dupla Confluência: regra única para Research › Técnico e Research › Teses & Quant
 * (escolha do dono do app: a do Teses & Quant). A parte técnica continua a de cada tela (setup armado);
 * aqui fica só a parte fundamentalista, que antes era nota ≥ 65 no Técnico e ≥ 62 + ROE + margem no Teses. */
;(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioDuplaConfluencia = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const NOTA_MIN = 62, ROE_MIN = 10, MARGEM_MIN = 1.1;
  const num = (v) => (v == null || v === '' ? null : Number.isFinite(+v) ? +v : null);
  /** Nota em 0–100: aceita a escala 0–4/0–5 da Nota Raio-X (×25), como normNota100 do Teses & Quant. */
  const nota100 = (v) => { const n = num(v); return n == null ? null : n <= 5 ? n * 25 : n; };
  /** Fundamento aprovado: nota ≥ 62, ROE ≥ 10% e, quando há preço justo e preço, justo > 1,1 × preço. */
  function fundamentoOk(o) {
    const n = nota100(o && o.nota), roe = num(o && o.roe), justo = num(o && o.justo), preco = num(o && o.preco);
    if (n == null || n < NOTA_MIN) return false;
    if (roe == null || roe < ROE_MIN) return false;
    return justo && preco ? justo > preco * MARGEM_MIN : true;
  }
  return Object.freeze({ versao: 1526, NOTA_MIN, ROE_MIN, MARGEM_MIN, nota100, fundamentoOk,
    descricao: 'Nota fundamentalista ≥ 62 (de 100), ROE ≥ 10% e preço justo pelo menos 10% acima do preço, com setup técnico armado.' });
});
