#!/usr/bin/env node
/* v1754 — Compara jeitos de montar a Nota do Brasil, mês a mês, só com o que já era público. Não grava nada no app: serve para decidir.
 * Mede: ordem (IC), as 10 maiores contra a média das ações e o Ibovespa, os quintos, e as duas metades do período. */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { baixarVarios } from './yahoo-mensal.mjs';
import { linhaNoMes, metricas, correlacao, cdiPorMes } from './backtest-nota-carteira.mjs';
const req = createRequire(import.meta.url), media = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null), dp = (a) => { const m = media(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1)); };
const mais = (t, n) => { const [a, m] = t.split('-').map(Number), k = a * 12 + m - 1 + n; return `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, '0')}`; };
const c = (n) => Math.max(0, Math.min(100, n)), e = (v, lo, hi, inv) => (v == null || !Number.isFinite(v) ? null : inv ? (v <= 0 ? 0 : 100 - c(((v - lo) / (hi - lo)) * 100)) : c(((v - lo) / (hi - lo)) * 100)), av = (...v) => { const a = v.filter((x) => x != null); return a.length ? media(a) : null; };
const P = {
  qual: (r) => av(e(r.roe, 0, 30), e(r.roic, 0, 25), e(r.margem_liquida, 0, 25)), qualC: (r) => av(e(r.roe, 0, 30), e(r.roic, 0, 25), e(r.roce, 0, 30), e(r.roa, 0, 12), e(r.margem_liquida, 0, 25), e(r.margem_ebit, 0, 30), e(r.margem_ebitda, 0, 40), e(r.margem_bruta, 10, 60), e(r.giro_ativo, 0.1, 1.2)),
  val: (r) => av(r.pl != null && r.pl < 0 ? 0 : e(r.pl, 4, 30, 1), e(r.ev_ebitda, 3, 18, 1)), valC: (r) => av(r.pl != null && r.pl < 0 ? 0 : e(r.pl, 4, 30, 1), e(r.ev_ebitda, 3, 18, 1), e(r.ev_ebit, 4, 25, 1), e(r.pvp, 0.5, 4, 1), e(r.p_receita, 0.2, 4, 1)),
  cx: (r) => (r.roe < 0 ? 0 : e(r.conversao_caixa, 0.2, 1.5)), cxC: (r) => (r.roe < 0 ? 0 : av(e(r.conversao_caixa, 0.2, 1.5), e(r.fcf_yield, 0, 15))),
  est: (r) => (r.volatilidade_12m == null ? null : 100 - e(r.volatilidade_12m, 18, 70)), div: (r) => e(r.dividend_yield, 0, 10), mom: (r) => e(r.momentum_12_1, -30, 50),
  sol: (r) => av(r.div_liq_ebitda == null ? null : 100 - e(r.div_liq_ebitda, 0, 4), r.div_liq_pl == null ? null : 100 - e(r.div_liq_pl, 0, 1.5), e(r.liq_corrente, 0.7, 2.2), e(r.pl_ativo, 0.15, 0.65)),
  cres: (r) => av(e(r.cresc_receita_12m, -10, 25), e(r.cresc_lucro_12m, -30, 50), e(r.cagr5_receita, -5, 20), e(r.cagr5_lucro, -10, 30)), fs: (r) => (r.f_score == null ? null : (r.f_score / r.f_score_de) * 100),
};
const V = { atual: ['qual', 'val', 'cx', 'est', 'div', 'mom'], completa8: ['qualC', 'valC', 'cxC', 'sol', 'cres', 'est', 'div', 'mom'], completa9_fscore: ['qualC', 'valC', 'cxC', 'sol', 'cres', 'fs', 'est', 'div', 'mom'], atual_mais_solidez: ['qual', 'val', 'cx', 'sol', 'est', 'div', 'mom'], atual_mais_solidez_cresc: ['qual', 'val', 'cx', 'sol', 'cres', 'est', 'div', 'mom'], completa_sem_cresc: ['qualC', 'valC', 'cxC', 'sol', 'est', 'div', 'mom'], completa_fs_sem_cresc: ['qualC', 'valC', 'cxC', 'sol', 'fs', 'est', 'div', 'mom'] };
for (const k of Object.keys(P)) V['so_' + k] = [k];
const ler = (f) => JSON.parse(fs.readFileSync('dados-publicos/' + f, 'utf8')), hist = ler('cvm-historico.json'), cdi = cdiPorMes(ler('rf-series.json').cdi);
const { dados } = await baixarVarios([...new Set(Object.keys(hist.tickers).filter((t) => !/11$/.test(t)).concat('BOVA11'))]), S = {}; for (const [t, x] of Object.entries(dados)) S[t] = { m: new Map(x.b.map((b) => [b.t, b])) };
const ref = S.BOVA11, fim = [...ref.m.keys()].sort().at(-1), ts = Object.entries(hist.tickers).filter(([t]) => !/11$/.test(t) && S[t]), R = Object.fromEntries(Object.keys(V).map((k) => [k, { ic: [], top: [], q: [], giro: [], ant: new Set() }])), uni = [], bova = [], CD = [];
for (let t = '2021-04'; t < fim; t = mais(t, 1)) {
  const px = mais(t, 1); if (!ref.m.get(t) || !ref.m.get(px)) continue;
  const ret = (x) => { const a = S[x].m.get(t), b = S[x].m.get(px); return b ? Math.max(-0.95, Math.min(1.5, b.a / a.a - 1)) : 0; };
  const L = ts.map(([tk, cn]) => linhaNoMes(tk, hist.empresas[cn], S[tk], t)).filter((r) => r && r.liquidez_diaria_brl >= 1e6), rs = L.map((r) => ret(r.ticker)); uni.push(media(rs)); bova.push(ref.m.get(px).a / ref.m.get(t).a - 1); CD.push(cdi(px) ?? 0);
  for (const [k, ps] of Object.entries(V)) {
    const x = L.map((r, i) => { const v = ps.map((p) => P[p](r)), ok = v.filter((z) => z != null); return { tk: r.ticker, r: rs[i], n: ok.length >= Math.ceil(ps.length * 0.6) ? media(ok) : null, liq: r.liquidez_diaria_brl }; }).filter((z) => z.n != null).sort((a, b) => b.n - a.n), o = R[k];
    o.ic.push(correlacao(x.map((z) => z.n), x.map((z) => z.r))); const g = Math.floor(x.length / 5); o.q.push([0, 1, 2, 3, 4].map((j) => media(x.slice(j * g, j === 4 ? undefined : (j + 1) * g).map((z) => z.r))));
    const raiz = new Set(), top = []; for (const z of x) { if (top.length >= 10 || z.liq < 5e6 || raiz.has(z.tk.slice(0, 4))) continue; raiz.add(z.tk.slice(0, 4)); top.push(z); } const novo = new Set(top.map((z) => z.tk)), gi = top.filter((z) => !o.ant.has(z.tk)).length * 2 / 10; o.ant = novo; o.giro.push(gi); o.top.push(media(top.map((z) => z.r)) - gi * 0.002);
  }
}
const f2 = (x) => (x == null ? null : Math.round(x * 1000) / 1000), t = (a) => f2(media(a) / (dp(a) / Math.sqrt(a.length))), out = {}, h = Math.floor(uni.length / 2);
for (const [k, o] of Object.entries(R)) { const parte = (a, b) => { const T = o.top.slice(a, b), u = uni.slice(a, b), ic = o.ic.slice(a, b); return { ic: f2(media(ic)), ic_t: t(ic), top10_ano: metricas(T).ao_ano, queda: metricas(T).maior_queda, t_media: t(T.map((x, i) => x - u[i])), t_bova: t(T.map((x, i) => x - bova[a + i])) }; }; out[k] = { tudo: parte(0, uni.length), metade1: parte(0, h), metade2: parte(h, uni.length), quintos: [0, 1, 2, 3, 4].map((j) => metricas(o.q.map((q) => q[j])).ao_ano), giro: f2(media(o.giro)) }; console.log(k, JSON.stringify(out[k])); }
out._base = { meses: uni.length, uni: metricas(uni).ao_ano, bova: metricas(bova).ao_ano, cdi: metricas(CD).ao_ano }; console.log(JSON.stringify(out._base)); if (process.env.NOTAS_SAIDA) fs.writeFileSync(process.env.NOTAS_SAIDA, JSON.stringify(out, null, 1));
