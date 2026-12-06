/* v1302 — Preço justo do mini índice (WIN/IND) por cash and carry.
 * justo = Ibovespa à vista × (1 + DI)^(du/252)
 *  - Ibovespa à vista: conta exata da B3 (carteira teórica × cotações, DiarioIndicesB3, v1301).
 *  - DI: curva do Worker /v1/juros (vértices com taxa e dias úteis), interpolada em juros compostos (flat forward).
 *  - du: dias úteis de hoje (inclusive) até o vencimento (exclusive), calendário nacional (feriados da B3 sem 24/12 e 31/12),
 *    a mesma contagem da curva de DI.
 *  - Vencimento: quarta-feira mais próxima do dia 15 dos meses pares (G J M Q V Z); sem pregão → próximo dia de pregão.
 * Não desconta proventos previstos até o vencimento. Só conta; nada de rede aqui. */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioPrecoJusto = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
'use strict';

const LETRA = Object.freeze({ 2: 'G', 4: 'J', 6: 'M', 8: 'Q', 10: 'V', 12: 'Z' });
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const somaDias = (d, n) => iso(Date.parse(d + 'T12:00:00Z') + n * 86400000);
const diaSemana = (d) => new Date(d + 'T12:00:00Z').getUTCDay();

/** Pregão na B3? Usa DiarioSessoes (calendário 2026–2027); fora dele, só fim de semana. */
function pregaoB3(d, sess = root.DiarioSessoes) {
  const v = sess?.tradingDay?.('B3', d);
  if (v === true || v === false) return v;
  const w = diaSemana(d); return w !== 0 && w !== 6;
}
/** Dia útil para juros (calendário nacional): pregão da B3 + 24/12 e 31/12 em dia de semana. */
function diaUtil(d, sess) {
  if (pregaoB3(d, sess)) return true;
  const w = diaSemana(d);
  return w !== 0 && w !== 6 && /-12-(24|31)$/.test(d);
}
/** Dias úteis em [de, ate). */
function duEntre(de, ate, sess) {
  let n = 0;
  for (let d = de; d < ate; d = somaDias(d, 1)) if (diaUtil(d, sess)) n++;
  return n;
}

/** Vencimento do WIN/IND no mês (par): quarta mais próxima do dia 15; sem pregão → próximo pregão. */
function vencimentoNoMes(ano, mes, sess) {
  const d15 = `${ano}-${String(mes).padStart(2, '0')}-15`;
  const w = diaSemana(d15);
  let off = 3 - w; if (off > 3) off -= 7; if (off < -3) off += 7; // quarta = 3
  let v = somaDias(d15, off);
  for (let i = 0; i < 10 && !pregaoB3(v, sess); i++) v = somaDias(v, 1);
  return v;
}
/** Contrato vigente em `hoje` (AAAA-MM-DD): o próximo vencimento ainda não passado (o dia do vencimento ainda conta). */
function contratoVigente(hoje, sess) {
  let [a, m] = hoje.split('-').map(Number);
  for (let i = 0; i < 8; i++) {
    if (m % 2 === 0) {
      const v = vencimentoNoMes(a, m, sess);
      if (v >= hoje) return { codigo: 'WIN' + LETRA[m] + String(a).slice(2), letra: LETRA[m], vencimento: v };
    }
    m++; if (m > 12) { m = 1; a++; }
  }
  return null;
}

/** Taxa DI (% a.a., base 252) para `du` dias úteis, interpolada em juros compostos entre os vértices [{du, taxa}]. */
function taxaDI(curva, du) {
  const v = (Array.isArray(curva) ? curva : []).filter((x) => x && x.du > 0 && Number.isFinite(x.taxa)).sort((a, b) => a.du - b.du);
  if (!v.length || !(du >= 0)) return null;
  if (du <= v[0].du) return { taxa: v[0].taxa, metodo: 'primeiro vértice', vertices: [v[0].cod || v[0].du] };
  const ult = v.at(-1);
  if (du >= ult.du) return { taxa: ult.taxa, metodo: 'último vértice', vertices: [ult.cod || ult.du] };
  const i = v.findIndex((x) => x.du >= du), a = v[i - 1], b = v[i];
  const fa = Math.pow(1 + a.taxa / 100, a.du / 252), fb = Math.pow(1 + b.taxa / 100, b.du / 252);
  const f = fa * Math.pow(fb / fa, (du - a.du) / (b.du - a.du));
  return { taxa: (Math.pow(f, 252 / du) - 1) * 100, metodo: 'interpolação exponencial', vertices: [a.cod || a.du, b.cod || b.du] };
}

/** Justo e comparação com o preço do contrato. */
function calcular({ spot, taxa, du, futuro }) {
  if (!(spot > 0) || !Number.isFinite(taxa) || !(du >= 0)) return null;
  const fator = Math.pow(1 + taxa / 100, du / 252);
  const justo = spot * fator;
  const out = { spot, taxa, du, fator, justo, carrego: justo - spot };
  if (futuro > 0) {
    out.futuro = futuro;
    out.difJusto = futuro - justo;               // pontos acima (+) / abaixo (−) do justo
    out.difJustoPct = (futuro / justo - 1) * 100;
    out.basis = futuro - spot;                   // diferença observada contra o à vista
    out.taxaImplicita = du > 0 ? (Math.pow(futuro / spot, 252 / du) - 1) * 100 : null;
  }
  return out;
}

/** WIN é negociado em múltiplos de 5 pontos. */
const arred5 = (v) => Math.round(v / 5) * 5;

return Object.freeze({ versao: 1302, LETRA, pregaoB3, diaUtil, duEntre, vencimentoNoMes, contratoVigente, taxaDI, calcular, arred5 });
});
