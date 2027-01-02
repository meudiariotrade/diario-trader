'use strict';
/* v1842 — Qual é o "ano corrente" da CVM. De janeiro a abril o arquivo do ano novo não existe ou tem meia dúzia de companhias (exercício que não
 * segue o ano civil). Enquanto menos de MINIMO companhias entregaram ITR no ano novo, o ano corrente continua sendo o anterior. */
const MINIMO = 100;
/** contar(ano): quantas companhias há no índice de ITR daquele ano; erro (404) conta como nenhuma. */
async function anoCorrenteCvm(contar, hoje = new Date()) {
  const ano = hoje.getUTCFullYear(); let n = 0;
  try { n = await contar(ano); } catch (e) { if (!/404/.test(String(e?.message || e))) throw e; }
  return n >= MINIMO ? ano : ano - 1;
}
/** Os últimos n anos que a companhia entregou (o ano novo entra quando ela publica; o mais velho só sai nessa hora). */
const ultimosAnos = (anos, n = 10) => Object.fromEntries(Object.keys(anos).sort().slice(-n).map((a) => [a, anos[a]]));
/** Último exercício que a maioria já entregou: janela que vale para o arquivo todo. */
function exercicioCheio(listas, minimo = 150) { const q = {}; for (const l of listas) for (const a of l) q[a] = (q[a] || 0) + 1; return Number(Object.keys(q).filter((a) => q[a] >= minimo).sort().at(-1)) || null; }
module.exports = { MINIMO, anoCorrenteCvm, ultimosAnos, exercicioCheio };
