/* v1693 — Fed implícito nos futuros de fed funds (CBOT ZQ), as próximas 4 reuniões, para /v1/juros e o placar dos bancos centrais.
 * Mesmo método da CME: no mês da reunião, média do mês = parte antes da decisão + parte depois. Mês sem reunião mostra a taxa limpa.
 * Puro, sem rede: quem chama já pediu os preços ao TradingView junto com os outros símbolos de juros. */
import { FOMC_DATAS } from './juros-decisoes-v1456.mjs';
const COD = 'FGHJKMNQUVXZ';
export const zqSimbolo = (ano, mes0) => `CBOT:ZQ${COD[mes0]}${ano}`;
const soma = (a, m, k) => { const t = a * 12 + m + k; return [Math.floor(t / 12), t % 12]; };
const iso = (d) => new Date(d).toISOString().slice(0, 10);
/** Contratos do mês passado até 7 meses à frente. */
export function tickersFedV1693(hoje = new Date()) { return Array.from({ length: 9 }, (_, i) => zqSimbolo(...soma(hoje.getUTCFullYear(), hoje.getUTCMonth(), i - 1))); }
/** Divide o movimento entre os dois múltiplos de 25 pb vizinhos. */
export function chancesV1693(movPb) {
  const lo = Math.floor(movPb / 25 + 1e-9) * 25, p = Math.round(((movPb - lo) / 25) * 1000) / 10;
  return [{ mov_pb: lo, prob: Math.round((100 - p) * 10) / 10 }, { mov_pb: lo + 25, prob: p }].filter((c) => c.prob >= 0.5).sort((a, b) => b.prob - a.prob);
}
export function fedImplicitoV1693(precos, hoje = new Date(), { datas = FOMC_DATAS, max = 4 } = {}) {
  const imp = (a, m) => { const p = Number(precos?.[zqSimbolo(a, m)]); return p > 80 && p < 101 ? 100 - p : null; }, tem = (a, m) => datas.some((d) => d.startsWith(`${a}-${String(m + 1).padStart(2, '0')}`));
  const hj = iso(hoje), prox = datas.filter((d) => d >= hj).slice(0, max), out = []; let antes = null, base = null;
  for (const d of prox) {
    const a = +d.slice(0, 4), m = +d.slice(5, 7) - 1, dia = +d.slice(8), N = new Date(Date.UTC(a, m + 1, 0)).getUTCDate(), f = dia / N, media = imp(a, m), [pa, pm] = soma(a, m, -1), [na, nm] = soma(a, m, 1);
    let depois = tem(na, nm) ? null : imp(na, nm);
    if (antes == null) antes = !tem(pa, pm) && imp(pa, pm) != null ? imp(pa, pm) : media != null && depois != null ? (media - depois * (1 - f)) / f : imp(pa, pm);
    if (antes == null) break; if (base == null) base = antes;
    if (depois == null) { if (media == null || 1 - f < 0.1) break; depois = (media - antes * f) / (1 - f); }
    const mov = Math.round((depois - antes) * 1000) / 10; out.push({ decisao: d, mov_pb: mov, taxa_implicita: Math.round(depois * 1000) / 1000, chances: chancesV1693(mov) }); antes = depois;
  }
  if (!out.length) return null; const piso = Math.floor((base + 0.02) / 0.25) * 0.25;
  return { versao: 1693, faixa: [piso, piso + 0.25], efetiva: Math.round(base * 1000) / 1000, reunioes: out, fonte: 'Futuros de fed funds (CBOT) pelo TradingView, método do CME FedWatch' };
}
