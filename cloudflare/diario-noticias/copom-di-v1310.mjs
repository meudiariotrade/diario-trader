/* v1310 — Probabilidade do Copom implícita na curva de DI1 (TradingView, atraso de 15 min).
 * Roda no cron do Worker (sem Supabase, sem pedido do aparelho). Código calcula; a tela só mostra.
 *
 * Método (o mesmo das mesas de juros):
 * 1. O CDI é tratado como constante entre duas reuniões; a decisão vale a partir do dia útil seguinte.
 * 2. Para cada reunião, usa o contrato DI1 que vence por último antes da reunião seguinte
 *    (o que mais cobre o período) e isola a taxa desse trecho descontando o que já foi calculado antes.
 * 3. Movimento implícito = CDI do trecho − CDI do trecho anterior. A probabilidade é a divisão linear
 *    entre os dois múltiplos de 25 pb vizinhos (ex.: −10 pb = 40% de corte de 25 pb e 60% de manutenção).
 * Limites: a taxa futura embute prêmio de risco, que cresce com o prazo; não é previsão do Copom. */
import { COD_MES, COPOM, diaUtil, diasUteis, iso, vencimento } from './juros.mjs';

const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const DU_MIN = 15; // trecho com menos dias úteis amplifica o arredondamento da taxa (3 casas)
export const SPREAD_CDI_PB = 10; // CDI ≈ meta da Selic − 0,10 pp (diferença habitual), usado só sem o BC
export const TICKERS_TV_V1310 = Object.freeze({ selic: 'ECONOMICS:BRINTR', ipca12: 'ECONOMICS:BRIRYY' });

/** Os 15 vencimentos mensais seguintes do DI1 (todos têm negócio na B3). */
export function verticesMensais(hoje, n = 15) {
  const out = [];
  for (let k = 1; out.length < n && k <= n + 1; k++) {
    const t = hoje.getUTCMonth() + k, ano = hoje.getUTCFullYear() + Math.floor(t / 12), mes = t % 12;
    out.push({ tk: `BMFBOVESPA:DI1${COD_MES[mes]}${ano}`, cod: `DI1${COD_MES[mes]}${String(ano).slice(2)}`, rotulo: `${MES[mes]}/${String(ano).slice(2)}`, venc: iso(vencimento(ano, mes)) });
  }
  return out;
}

/** Leitura do scanner → [{cod, venc, du, taxa}] com dias úteis a partir de hoje. */
export function curvaMensal(m, vs, hoje) {
  const out = [];
  for (const v of vs) {
    const c = m?.get?.(v.tk.toUpperCase());
    if (!c || !(c.close > 0 && c.close < 100)) continue;
    const du = diasUteis(hoje, new Date(v.venc + 'T12:00:00Z'));
    if (du > 0) out.push({ cod: v.cod, rotulo: v.rotulo, venc: v.venc, du, taxa: c.close, atraso: !!c.atraso });
  }
  return out.sort((a, b) => a.du - b.du);
}

/** Dia útil seguinte à decisão (quando a nova meta passa a valer). */
export function vigencia(decisaoIso) {
  const d = new Date(decisaoIso + 'T12:00:00Z');
  do d.setUTCDate(d.getUTCDate() + 1); while (!diaUtil(d));
  return d;
}

/** Nome do Focus/BC: "R8/2026" = 8ª reunião de 2026. */
export function nomeReuniao(decisaoIso, lista = COPOM) {
  const ano = decisaoIso.slice(0, 4);
  return `R${lista.filter((r) => r[1].slice(0, 4) === ano && r[1] <= decisaoIso).length}/${ano}`;
}

/** Divide o movimento implícito entre os dois múltiplos de 25 pb vizinhos. */
export function cenarios(movPb) {
  if (!Number.isFinite(movPb)) return [];
  const lo = Math.floor(movPb / 25) * 25, hi = lo + 25;
  const pHi = Math.round(((movPb - lo) / 25) * 100), pLo = 100 - pHi;
  return [{ mov_pb: lo, prob: pLo }, { mov_pb: hi, prob: pHi }].filter((c) => c.prob > 0).sort((a, b) => b.prob - a.prob || Math.abs(a.mov_pb) - Math.abs(b.mov_pb));
}

/** Reuniões futuras com o CDI implícito de cada trecho. Precisa do CDI de hoje (% a.a.). */
export function copomImplicito(curva, cdi, hoje, { selic = null, lista = COPOM, max = 4 } = {}) {
  if (!Array.isArray(curva) || !curva.length || !(cdi > 0)) return null;
  const hj = iso(hoje);
  const futuras = lista.filter((r) => r[1] >= hj).slice(0, max + 1);
  const reunioes = [];
  let logAcum = 0, ponto = 0, taxaAtual = cdi;
  for (let k = 0; k < futuras.length && reunioes.length < max; k++) {
    const decisao = futuras[k][1], efe = vigencia(decisao), duE = diasUteis(hoje, efe);
    const duProx = futuras[k + 1] ? diasUteis(hoje, vigencia(futuras[k + 1][1])) : Infinity;
    const logE = logAcum + ((duE - ponto) / 252) * Math.log(1 + taxaAtual / 100);
    const cand = curva.filter((p) => p.du > duE && p.du <= duProx);
    const v = cand[cand.length - 1];
    if (!v) break; // sem contrato dentro do trecho: não dá para isolar esta reunião
    const r = (Math.exp(((v.du / 252) * Math.log(1 + v.taxa / 100) - logE) / ((v.du - duE) / 252)) - 1) * 100;
    if (!Number.isFinite(r)) break;
    const mov = (r - taxaAtual) * 100, acum = (r - cdi) * 100;
    reunioes.push({
      nome: nomeReuniao(decisao, lista), decisao, vigencia: iso(efe), vertice: v.cod, du_trecho: v.du - duE, fraco: v.du - duE < DU_MIN,
      cdi_impl: +r.toFixed(3), mov_pb: +mov.toFixed(1), acum_pb: +acum.toFixed(1),
      selic_impl: selic == null ? null : +(selic + acum / 100).toFixed(2), cenarios: cenarios(mov),
    });
    logAcum = logE; ponto = duE; taxaAtual = r;
  }
  if (!reunioes.length) return null;
  return {
    versao: 1310, cdi_base: cdi, reunioes, atraso: curva.some((p) => p.atraso),
    horizonte: (() => { const f = curva.filter((p) => /^DI1F/.test(p.cod))[1] || curva[curva.length - 1]; return { vertice: f.cod, taxa: f.taxa, vs_cdi_pb: +((f.taxa - cdi) * 100).toFixed(1) }; })(),
    metodo: 'CDI constante entre reuniões, decisão vale no dia útil seguinte; contrato DI1 que mais cobre cada trecho; movimento dividido entre os múltiplos de 25 pb vizinhos.',
    aviso: 'Taxa de mercado, não previsão: os vencimentos mais longos embutem prêmio de risco, então as reuniões distantes pesam mais esse viés.',
  };
}

/** Completa o quadro de juros: Selic/IPCA pelo TradingView quando o BC não responde e a probabilidade do Copom. */
export function enriquecerJurosV1310(o, m, hoje) {
  if (!o || typeof o !== 'object') return o;
  const tv = (k) => m?.get?.(TICKERS_TV_V1310[k]);
  const hj = iso(hoje), dBR = `${hj.slice(8, 10)}/${hj.slice(5, 7)}/${hj.slice(0, 4)}`;
  if (!o.selic && tv('selic')?.close > 0) o.selic = { v: tv('selic').close, d: dBR, desde: '', ant: null, mud_pb: null, completo: false, fonte: 'TradingView (meta da Selic)' };
  if (!o.ipca12 && Number.isFinite(tv('ipca12')?.close)) o.ipca12 = { v: tv('ipca12').close, d: '', fonte: 'TradingView (IPCA 12 meses)' };
  if (!o.cdi && o.selic?.v > 0) o.cdi = { v: +(o.selic.v - SPREAD_CDI_PB / 100).toFixed(2), d: '', estimado: true };
  if (o.real == null && o.selic && o.ipca12) o.real = ((1 + o.selic.v / 100) / (1 + o.ipca12.v / 100) - 1) * 100;
  if (o.curva_info && o.curva_info.curto_vs_cdi_pb == null && o.cdi && Array.isArray(o.curva) && o.curva[0]) o.curva_info.curto_vs_cdi_pb = Math.round((o.curva[0].taxa - o.cdi.v) * 100);
  if (m && o.cdi?.v > 0) {
    const p = copomImplicito(curvaMensal(m, verticesMensais(hoje), hoje), o.cdi.v, hoje, { selic: o.selic?.v ?? null });
    if (p) o.copom_prob = { ...p, cdi_estimado: !!o.cdi.estimado };
  }
  return o;
}

/** Tickers extras que o coletor de juros pede ao scanner. */
export function tickersV1310(hoje) {
  return [...verticesMensais(hoje).map((v) => v.tk), ...Object.values(TICKERS_TV_V1310)];
}
