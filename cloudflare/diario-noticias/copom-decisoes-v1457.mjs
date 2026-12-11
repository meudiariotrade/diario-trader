/**
 * v1457 — Decisões do Copom que mudaram a Selic, para a Sazonalidade › Copom quando o Banco Central
 * recusa o Worker (o SGS 432 costuma não responder à borda). Só datas e taxas oficiais já guardadas no app:
 *  - SELIC_ANTIGA (historico-v1447): completa de 2014 em diante;
 *  - JUROS_RESERVA.selic (maquina-tempo-v1341): de 2018 em diante.
 * Fonte das duas listas: histórico das taxas de juros do Copom no site do Banco Central.
 */
import { JUROS_RESERVA } from './maquina-tempo-v1341.mjs';
import { SELIC_ANTIGA } from './historico-v1447.mjs';

/* A lista antiga só é completa a partir de 2014; antes disso faltam reuniões e a taxa "de" sairia errada. */
const COMPLETA_DESDE = '2014-01-01';

/** [{ d: data da decisão, de: taxa anterior, para: taxa nova }], em ordem de data. */
export function decisoesCopomOficiais() {
  const todas = [...SELIC_ANTIGA.map(([d, v]) => [d, v]), ...JUROS_RESERVA.selic]
    .filter(([d], i, a) => a.findIndex(([x]) => x === d) === i)
    .sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const out = [];
  for (let i = 1; i < todas.length; i++) {
    const [d, para] = todas[i], [d0, de] = todas[i - 1];
    if (d0 < COMPLETA_DESDE || para === de) continue;
    out.push({ d, de, para });
  }
  return out;
}

/** Série em degraus que o cálculo da Sazonalidade entende: a meta antiga vale até o dia da decisão e a nova a partir do dia seguinte. */
export function serieSelicDasDecisoes(decs = decisoesCopomOficiais()) {
  const pts = [];
  const dia = (d) => new Date(Date.parse(d + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10);
  for (const x of decs) { pts.push({ d: x.d, v: x.de }, { d: dia(x.d), v: x.para }); }
  return pts;
}
