#!/usr/bin/env node
/* v1695 — Teste da Carteira Mensal em vários anos: roda o MESMO código do app mês a mês, só com o que já era público na data.
 * Balanço do ano A vale a partir de abril de A+1. Grava dados-publicos/backtest-carteira.json (ou CARTEIRA_SAIDA). */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { baixarVarios } from './yahoo-mensal.mjs';
const require = createRequire(import.meta.url), SAIDA = path.resolve(process.env.CARTEIRA_SAIDA || 'dados-publicos/backtest-carteira.json');
const media = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null), r2 = (x, c = 2) => (Number.isFinite(x) ? Math.round(x * 10 ** c) / 10 ** c : null);
const mais = (t, n) => { const [a, m] = t.split('-').map(Number), k = a * 12 + m - 1 + n; return `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, '0')}`; };
const dp = (a) => { const m = media(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1)); };
const postos = (a) => { const s = [...a.keys()].sort((i, j) => a[i] - a[j]), r = []; for (let i = 0; i < s.length;) { let j = i; while (j + 1 < s.length && a[s[j + 1]] === a[s[i]]) j++; for (let k = i; k <= j; k++) r[s[k]] = (i + j) / 2; i = j + 1; } return r; };
/** Correlação de postos: +1 = quem tem nota maior sempre rende mais; 0 = nota não diz nada. */
export function correlacao(x, y) { const a = postos(x), b = postos(y), ma = media(a), mb = media(b); let n = 0, da = 0, db = 0; a.forEach((v, i) => { n += (v - ma) * (b[i] - mb); da += (v - ma) ** 2; db += (b[i] - mb) ** 2; }); return da && db ? n / Math.sqrt(da * db) : null; }

/** v1754: os indicadores da ficha completa, só com o que já era público na data. Mesmas fórmulas de dados-certificados-v1699.js. */
const Fiscal = require('../src/shared/dados-certificados-v1699.js');
export function completos(anual, ano, e, { cap, fin, ebitda, dl }) {
  const q = (a, b, k = 1) => (Number.isFinite(a) && b > 0 ? (a / b) * k : null), ate = Object.fromEntries(Object.entries(anual).filter(([y]) => +y <= ano)), ant = anual[ano - 1], c5 = Fiscal.cinco(ate), pio = Fiscal.piotroski(ate, fin), cg = (v) => (v && !c5.mudou && v[0] >= 1e7 && v[1] > 0 ? ((v[1] / v[0]) ** 0.2 - 1) * 100 : null), mudou = ant?.rec > 0 && e.rec > 0 && (e.rec / ant.rec > 2.2 || e.rec / ant.rec < 0.45), so = (v) => (fin ? null : v);
  return { roa: q(e.luc, e.at, 100), pl_ativo: q(e.pl, e.at), margem_bruta: so(e.cpv > 0 && e.rec > 0 ? (1 - e.cpv / e.rec) * 100 : null), margem_ebit: so(q(e.ebit, e.rec, 100)), margem_ebitda: so(q(ebitda, e.rec, 100)), roce: so(q(e.ebit, e.at - e.pc, 100)), giro_ativo: so(q(e.rec, e.at)), p_receita: so(q(cap, e.rec)), ev_ebit: so(dl != null && e.ebit > 0 ? (cap + dl) / e.ebit : null), div_liq_pl: so(q(dl, e.pl)), liq_corrente: so(q(e.ac, e.pc)), cresc_receita_12m: so(!mudou && ant ? q(e.rec - ant.rec, ant.rec, 100) : null), cagr5_receita: so(c5 ? cg(c5.rec) : null), cagr5_lucro: c5 ? cg(c5.luc) : null, f_score: pio?.t >= 8 ? pio.n : null, f_score_de: pio?.t ?? null };
}
/** Linha do screener como ela seria no fim do mês t. Devolve null sem balanço, preço ou histórico. */
export function linhaNoMes(tk, emp, serie, t) {
  const m = serie.m, p = m.get(t), ano = +t.slice(0, 4) - (+t.slice(5) >= 4 ? 1 : 2), e = emp?.a?.[ano]; if (!p || !e || !(e.acoes > 0) || !(e.pl > 0)) return null;
  const dez = m.get(`${ano}-12`), F = (dez || p).f, px = p.y * F; // preço na mesma base das ações do balanço
  const cap = px * e.acoes, atras = (n) => m.get(mais(t, -n)), l10 = Array.from({ length: 10 }, (_, i) => atras(i)?.y).filter((x) => x > 0), p1 = atras(1), p12 = atras(12), vol = [0, 1, 2].map((i) => atras(i)).filter(Boolean).map((b) => (b.v * b.y) / 21);
  if (l10.length < 10 || !vol.length) return null; const fin = /banc|segur/i.test(emp.s || ''), ebitda = Number.isFinite(e.ebit) && Number.isFinite(e.da) ? e.ebit + e.da : null, dl = Number.isFinite(e.div) && Number.isFinite(e.cx) ? e.div - e.cx : null, inv = dl != null ? e.pl + dl : null, div = (a, b, k = 100) => (Number.isFinite(a) && b > 0 ? (a / b) * k : null);
  const rm = Array.from({ length: 12 }, (_, i) => [atras(i), atras(i + 1)]).filter(([a, b]) => a && b).map(([a, b]) => a.a / b.a - 1), volat = rm.length >= 9 ? dp(rm) * Math.sqrt(12) * 100 : null;
  return { volatilidade_12m: volat, ticker: tk, empresa: emp.n, setor: emp.s || 'Outros', preco: p.y, preco_referencia: p.y, liquidez_diaria_brl: media(vol), valor_mercado_brl: cap, pl: e.luc > 0 ? cap / e.luc : e.luc < 0 ? cap / e.luc : null, pvp: cap / e.pl, roe: div(e.luc, e.pl), roic: fin ? null : div(e.ebit * 0.66, inv), margem_liquida: div(e.luc, e.rec), fcf_yield: fin || !Number.isFinite(e.capex) ? null : div(e.fco - e.capex, cap), ev_ebitda: fin || !(ebitda > 0) || dl == null ? null : (cap + dl) / ebitda, div_liq_ebitda: fin || !(ebitda > 0) || dl == null ? null : dl / ebitda, dividend_yield: Number.isFinite(e.dvd) ? div(e.dvd, cap) : null, conversao_caixa: !fin && e.luc > 0 && Number.isFinite(e.fco) ? e.fco / e.luc : null, cresc_lucro_12m: emp.a[ano - 1]?.luc > 0 && e.luc > 0 ? (e.luc / emp.a[ano - 1].luc - 1) * 100 : null, ...completos(emp.a, ano, e, { cap, fin, ebitda, dl }), oficial: true, payout_implicito: e.luc > 0 && Number.isFinite(e.dvd) ? (e.dvd / e.luc) * 100 : null, momentum_12_1: p1 && p12 ? (p1.y / p12.y - 1) * 100 : null, dist_mm200_pct: (p.y / media(l10) - 1) * 100, rsi_14: null, data_competencia_balanco: `${ano}-12-31` };
}

export function metricas(rs, cdi, ref) {
  let eq = 1, pico = 1, dd = 0; for (const r of rs) { eq *= 1 + r; pico = Math.max(pico, eq); dd = Math.min(dd, eq / pico - 1); } const n = rs.length, o = { acumulado: r2((eq - 1) * 100, 1), ao_ano: r2((eq ** (12 / n) - 1) * 100, 1), oscilacao: r2(dp(rs) * Math.sqrt(12) * 100, 1), maior_queda: r2(dd * 100, 1) };
  if (ref) { const d = rs.map((r, i) => r - ref[i]); o.meses_acima = d.filter((x) => x > 0).length; o.t = r2(media(d) / (dp(d) / Math.sqrt(n)), 2); } if (cdi) o.meses_acima_cdi = rs.filter((r, i) => r > cdi[i]).length; return o;
}

/** motor = research-teses-quant; nota = score do screener. Custo cobrado em cada compra e em cada venda. */
export function simular({ hist, px, cdiMes, motor, nota, inicio = '2021-04', custo = 0.002, guarda }) {
  const S = {}; for (const [t, x] of Object.entries(px)) S[t] = { m: new Map(x.b.map((b) => [b.t, b])) }; const ref = S.BOVA11; if (!ref) throw new Error('sem BOVA11');
  const ts = Object.entries(hist.tickers).filter(([t]) => !/11$/.test(t) && S[t]), fim = [...ref.m.keys()].sort().at(-1), RD = Date, meses = [], fatores = ['scoreMensal', 'saude5', 'magicScore', 'fscore', 'nota', 'mom', 'fcf', 'roe', 'barato'], ics = Object.fromEntries(fatores.map((k) => [k, []])), quintos = []; let ant = new Set();
  for (let t = inicio; t < fim; t = mais(t, 1)) {
    const agora = RD.parse(mais(t, 1) + '-01T12:00:00Z') - 2 * 864e5, prox = mais(t, 1); if (!ref.m.get(t) || !ref.m.get(prox)) continue;
    globalThis.Date = class extends RD { constructor(...a) { a.length ? super(...a) : super(agora); } static now() { return agora; } };
    try {
      const rows = ts.map(([tk, c]) => linhaNoMes(tk, hist.empresas[c], S[tk], t)).filter(Boolean); for (const r of rows) { const n = nota(r); if (n != null) r.score_quant_br = n; }
      const cd = cdiMes(prox), selic = cd != null ? ((1 + cd) ** 12 - 1) * 100 : 13; guarda?.(selic);
      const c = motor.rebalancearCarteiraMensal(rows, { market: 'BR', selicAnual: selic }), tk = c.posicoes.map((p) => p.ticker), semSaida = [], ret = (x) => { const a = S[x].m.get(t), b = S[x].m.get(prox); if (!b) semSaida.push(x); return b ? Math.max(-0.95, Math.min(1.5, b.a / a.a - 1)) : 0; };
      const novo = new Set(tk), trocas = tk.filter((x) => !ant.has(x)).length + [...ant].filter((x) => !novo.has(x)).length, giro = tk.length ? trocas / tk.length : 0; ant = novo;
      const uni = rows.filter((r) => r.liquidez_diaria_brl >= 1e6), av = uni.map((r) => ({ a: motor.avaliarQuantAcao(r, {}), n: r.score_quant_br ?? null, r: ret(r.ticker) })), base = av.filter((x) => Number.isFinite(x.a?.scoreMensal));
      const val = { scoreMensal: (x) => x.a.scoreMensal, saude5: (x) => x.a.saude5, magicScore: (x) => x.a.magicScore, fscore: (x) => x.a.fscore, nota: (x) => x.n, mom: (x) => x.a.mom, fcf: (x) => x.a.fcf, roe: (x) => x.a.roe, barato: (x) => (x.a.pl > 0 ? -x.a.pl : null) };
      for (const k of fatores) { const v = base.filter((x) => Number.isFinite(val[k](x))); if (v.length >= 40) { const i = correlacao(v.map(val[k]), v.map((x) => x.r)); if (i != null) ics[k].push(i); } }
      const so = [...base].sort((a, b) => b.a.scoreMensal - a.a.scoreMensal), q = Math.floor(so.length / 5); quintos.push([0, 1, 2, 3, 4].map((k) => media(so.slice(k * q, k === 4 ? undefined : (k + 1) * q).map((x) => x.r))));
      meses.push({ t: prox, cart: media(tk.map(ret)) - giro * custo, bruto: media(tk.map(ret)), bova: ref.m.get(prox).a / ref.m.get(t).a - 1, uni: media(uni.map((r) => ret(r.ticker))), cdi: cd ?? 0, n: tk.length, giro, universo: uni.length, tickers: tk, semSaida: [...new Set(semSaida)] });
    } finally { globalThis.Date = RD; }
  }
  if (!meses.length) throw new Error('nenhum mês simulado'); const s = (k) => meses.map((m) => m[k]), anos = {}; for (const m of meses) { const a = (anos[m.t.slice(0, 4)] ??= { cart: 1, bova: 1, uni: 1, cdi: 1, meses: 0 }); for (const k of ['cart', 'bova', 'uni', 'cdi']) a[k] *= 1 + m[k]; a.meses++; }
  const ic = (a) => (a.length > 5 ? { media: r2(media(a), 3), t: r2(media(a) / (dp(a) / Math.sqrt(a.length)), 2), positivos: a.filter((x) => x > 0).length, meses: a.length } : null), cresce = (k) => { let e = 100; return meses.map((m) => r2((e *= 1 + m[k]), 1)); };
  return { periodo: { de: meses[0].t, ate: meses.at(-1).t, meses: meses.length }, custo_por_troca_pct: custo * 100, carteira: metricas(s('cart'), s('cdi'), s('bova')), carteira_contra_media: metricas(s('cart'), null, s('uni')), sem_custo: metricas(s('bruto')), ibovespa: metricas(s('bova'), s('cdi')), media_das_acoes: metricas(s('uni'), s('cdi')), cdi: metricas(s('cdi')), por_ano: Object.entries(anos).map(([ano, a]) => ({ ano: +ano, meses: a.meses, ...Object.fromEntries(['cart', 'bova', 'uni', 'cdi'].map((k) => [k, r2((a[k] - 1) * 100, 1)])) })), quintos_ao_ano: [0, 1, 2, 3, 4].map((k) => metricas(quintos.map((q) => q[k])).ao_ano), poder: Object.fromEntries(fatores.map((k) => [k, ic(ics[k])])), giro_mensal_pct: r2(media(s('giro').slice(1)) * 50, 1), universo_medio: Math.round(media(s('universo'))), curva: { t: s('t'), cart: cresce('cart'), bova: cresce('bova'), cdi: cresce('cdi') }, ultima: meses.at(-1).tickers, sem_preco_na_saida: [...new Set(meses.flatMap((m) => m.semSaida))].length };
}

/** v1754: a nota e os pilares nascem juntos, como em DiarioDados.certificarLinha. */
export const notaUnica = (r) => { const d = globalThis.DiarioScreenersInteligencia.diagnostics('BR', r, Date.now(), null); r.pilares = Object.fromEntries((d?.parts || []).map((p) => [p.id, p.score])); return d?.modelScore ?? null; };

/** rf-series guarda [segundos, taxa ao ano] só quando a taxa muda. Devolve o CDI do mês pela média dos dias. */
export function cdiPorMes(pontos) { const p = [...pontos].sort((a, b) => a[0] - b[0]); return (t) => { const i = Date.parse(t + '-01T12:00:00Z') / 1000, f = Date.parse(mais(t, 1) + '-01T12:00:00Z') / 1000, xs = []; for (let d = i; d < f; d += 86400) { let v = null; for (const [s, x] of p) { if (s > d) break; v = x; } if (v != null) xs.push(v); } return xs.length ? (1 + media(xs) / 100) ** (1 / 12) - 1 : null; }; }

async function main() {
  const ler = (f) => JSON.parse(fs.readFileSync(path.resolve('dados-publicos', f), 'utf8')), hist = ler('cvm-historico.json'), rf = ler('rf-series.json');
  const st = new Map(); globalThis.localStorage = { getItem: (k) => st.get(k) ?? null, setItem: (k, v) => st.set(k, String(v)), removeItem: (k) => st.delete(k) };
  const SI = (globalThis.DiarioScreenersInteligencia = require('../src/analysis/screeners-inteligencia.js')), motor = require('../src/analysis/research-teses-quant.js');
  const tks = [...new Set(Object.keys(hist.tickers).filter((t) => !/11$/.test(t)).concat('BOVA11'))], { dados, sem } = await baixarVarios(tks); console.log(`[teste] ${Object.keys(dados).length} ações com preço, ${sem.length} sem`);
  if (Object.keys(dados).length < 150 || !dados.BOVA11) { console.warn('AVISO: poucos preços; arquivo anterior mantido.'); process.exitCode = 1; return; }
  const cdiMes = cdiPorMes(rf.cdi);
  const res = simular({ hist, px: dados, motor, cdiMes, nota: notaUnica, guarda: (s) => { globalThis.DiarioMacroFiscal = { brasil: { selic_meta: { valor: s } } }; } });
  const out = { versao: 1695, gerado_em: new Date().toISOString(), ...res, limites: ['Empresas que saíram da bolsa não têm preço na fonte: isso melhora um pouco todos os números, menos o do Ibovespa.', 'Balanço anual, não trimestral; consenso, insiders, aluguel e tom do release ficaram de fora porque não existem no passado.', 'Units (final 11) ficam fora. Imposto não entra.', 'As regras da carteira foram escritas em 2026, conhecendo parte desse período: o resultado futuro tende a ser pior que o do teste.'], fontes: ['CVM (balanços anuais)', 'Yahoo Finance (preços mensais com proventos)', 'Banco Central (CDI)'] };
  fs.mkdirSync(path.dirname(SAIDA), { recursive: true }); fs.writeFileSync(SAIDA, JSON.stringify(out) + '\n'); const { curva, ...log } = out; console.log('[teste]', JSON.stringify(log));
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error('Falha no teste da carteira:', e); process.exitCode = 1; });
