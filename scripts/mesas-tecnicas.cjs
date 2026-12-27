#!/usr/bin/env node
/* v1752 — Robô das mesas do Técnico. Depois do fechamento calcula os sinais de Swing, Opções e Day trade (B3, EUA e cripto), acompanha
 * cada um pelos candles e grava o placar. Não depende do app aberto. Só candle fechado; o que já foi gravado como encerrado não muda.
 *   node scripts/mesas-tecnicas.cjs           → dados-publicos/mesas-tecnicas.json
 *   node scripts/mesas-tecnicas.cjs teste     → dados-publicos/mesas-teste.json (a mesma regra no passado) */
'use strict';
const fs = require('fs'), path = require('path'), RAIZ = path.join(__dirname, '..'), DP = (f) => path.join(RAIZ, 'dados-publicos', f), ler = (f) => { try { return JSON.parse(fs.readFileSync(DP(f), 'utf8')); } catch { return null; } };
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.DiarioIndicadoresCentrais = require('../src/shared/indicadores-centrais-v1531.js');
const M = require('../src/analysis/tecnico-engine.js'), T = require('../src/analysis/research-teses-quant.js'), R = require('../src/shared/mesas-regras-v1752.js');
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36', Accept: 'application/json' }, espera = (ms) => new Promise((r) => setTimeout(r, ms));
const CRIPTO = ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'ADA', 'DOGE', 'LINK', 'AVAX', 'DOT', 'LTC', 'BCH', 'TRX', 'XLM', 'ATOM', 'NEAR'], NOTA_MIN = 6;
const simb = (tk, mk) => (mk === 'BR' ? tk + '.SA' : mk === 'US' ? tk.replace('.', '-') : tk + '-USD');
async function json(url, vezes = 3) { for (let t = 0; t < vezes; t++) { try { const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(30000) }); if (r.ok) return await r.json(); if (r.status === 404) return null; } catch { /* tenta de novo */ } await espera(1500 * (t + 1)); } return null; }
/** Yahoo → candles ajustados só por desdobramento, como no gráfico; só os fechados. */
function candles(j, { ajusta = false, agora = Date.now(), iv = 864e5 } = {}) {
  const x = j?.chart?.result?.[0], q = x?.indicators?.quote?.[0], ts = x?.timestamp, ad = x?.indicators?.adjclose?.[0]?.adjclose, fuso = (x?.meta?.gmtoffset || 0) * 1000; if (!ts || !q?.close) return []; const o = [], diario = iv >= 864e5, reg = x.meta?.currentTradingPeriod?.regular?.end * 1000;
  for (let i = 0; i < ts.length; i++) { const c = q.close[i], t = ts[i] * 1000; if (!(c > 0 && q.high[i] > 0 && q.low[i] > 0 && q.open[i] > 0)) continue; const f = ajusta && ad?.[i] > 0 ? ad[i] / c : 1; if (diario ? (new Date(t + fuso).toISOString().slice(0, 10) === new Date(agora + fuso).toISOString().slice(0, 10) && !(reg <= agora && x.meta.instrumentType !== 'CRYPTOCURRENCY')) : t + iv > agora) continue; o.push({ t, dia: new Date(t + fuso).toISOString().slice(0, 10), o: q.open[i] * f, h: Math.max(q.high[i], c, q.open[i]) * f, l: Math.min(q.low[i], c, q.open[i]) * f, c: c * f, v: q.volume?.[i] || 0 }); }
  const m = new Map(); for (const b of o) m.set(diario ? b.dia : b.t, b); return [...m.values()].sort((a, b) => a.t - b.t);
}
async function baixar(lista, mk, range, interval, opt) { const d = {}; let i = 0; await Promise.all(Array.from({ length: 6 }, async () => { while (i < lista.length) { const tk = lista[i++]; for (const h of ['query1', 'query2']) { const c = candles(await json(`https://${h}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(simb(tk, mk))}?range=${range}&interval=${interval}&events=div,split`, 2), opt); if (c.length) { d[tk] = c; break; } } } })); return d; }
/** Quem entra na varredura: o que dá para comprar e vender de verdade. */
function universo(mk, maxN) {
  if (mk === 'CRYPTO') return CRIPTO; const raiz = new Set(), so = (L) => L.filter((r) => { const k = mk === 'BR' ? r.tk.slice(0, 4) : r.tk; return raiz.has(k) ? false : raiz.add(k); });
  if (mk === 'BR') return so((ler('fundamentos-complemento-br.json')?.rows || []).filter((r) => +r.liquidez_diaria_brl >= 2e7).sort((a, b) => b.liquidez_diaria_brl - a.liquidez_diaria_brl).map((r) => ({ tk: r.ticker }))).slice(0, maxN || 100).map((r) => r.tk);
  return so((ler('minervini-sp500.json')?.ativos || []).map((x) => ({ tk: x.t })).sort((a, b) => a.tk.localeCompare(b.tk))).slice(0, maxN || 503).map((r) => r.tk); // ordem alfabética: a amostra do teste não pode pegar só as que subiram
}
/** Os sinais de um ativo no último candle de cs. escala: preço pequeno vira grande, porque a regra do pullback arredonda em centavos. */
function sinais(cs, { tf = '1d', mk, so = null } = {}) {
  const out = [], u = cs.at(-1), esc = u.c < 20 ? 10 ** Math.ceil(Math.log10(20 / u.c)) : 1, k = R.casas(u.c), v = (x) => +(x).toFixed(k);
  if (so !== 'rompimento') { const w = cs.slice(-260).map((b) => ({ t: b.t, o: b.o * esc, h: b.h * esc, l: b.l * esc, c: b.c * esc, v: b.v })); for (const [f, d] of [[T.detectarPullbackCompra, 1], [T.detectarPullbackVenda, -1]]) { const x = f(w); if (x?.ok) out.push({ set: 'pullback', d, g: v(x.gatilho / esc), s: v(x.stop / esc), a1: v(x.alvo1 / esc), a2: v(x.alvo2 / esc), pq: x.confluencias.slice(0, 3).map((s) => s.replace(/ \([\d.,]+\)/, '')) }); } }
  if (so !== 'pullback') { const w = cs.slice(-420), e = M.examine(w.map(({ t, o, h, l, c, v }) => ({ t, o, h, l, c, v })), { tf, daily: tf === '1d' ? w : null, higher: tf === '1d' ? M.aggregateWeekly(w) : null, rs: null, market: mk });
    for (const [q, d] of [['buy', 1], ['sell', -1]]) { const x = e?.[q]; if (!x?.valid || !x.plan || !['confirmado', 'pre_rompimento'].includes(x.stage) || !(x.score >= NOTA_MIN)) continue; const p = x.plan, a2 = p.target2a ?? p.target2 ?? p.target1; out.push({ set: 'rompimento', d, g: v(p.entry), s: v(p.stop), a1: v(p.target1), a2: v((a2 - p.target1) * d >= 0 ? a2 : p.target1), nota: +x.score.toFixed(1), pq: [x.metrics?.obvConfirmed && 'Volume confirma (OBV)', x.stage === 'confirmado' ? 'Rompimento já confirmado' : 'Perto de romper'].filter(Boolean) }); } }
  return out.filter((x) => R.planoOk(x) && Math.abs(x.g - x.s) / x.g >= (tf === '1d' ? 0.008 : 0.002) && Math.abs(x.g - x.s) / x.g <= (mk === 'CRYPTO' ? 0.2 : 0.12) && Math.abs(x.a2 - x.g) >= 1.5 * Math.abs(x.g - x.s));
}
const id = (mk, m, tk, x, t) => [mk, m, tk, x.set, x.d, t].join('|');
/** Day trade de um dia já encerrado: varre candle a candle de 15 minutos e segue até o fim do mesmo dia. Uma operação por vez em cada ativo. */
function dayTrade(cs, dia, mk) {
  const ini = cs.findIndex((b) => b.dia === dia); if (ini < 210) return []; let fim = ini; while (fim + 1 < cs.length && cs[fim + 1].dia === dia) fim++; const out = []; let livre = ini;
  for (let i = ini + 1; i < fim - 3; i++) { if (i < livre) continue; for (const x of sinais(cs.slice(Math.max(0, i - 419), i + 1), { tf: '15m', mk })) { const s = R.seguir(x, cs.slice(i + 1, fim + 1), { custo: R.CUSTO_DT[mk], espera: R.ESPERA_DT, prazo: 999, zera: true }); if (!R.encerrada(s.st)) continue; out.push({ ...x, t: cs[i].t, ...s }); livre = cs.findIndex((b) => b.t === s.saiEm) + 1; break; } }
  return out;
}
/* ---------- grades de opções com preço de mercado ---------- */
async function grade(tk, mk) {
  if (mk === 'BR') { const j = ler('opcoes-b3/' + tk + '.json'); return j ? { fonte: 'B3, último negócio', data: j.data, series: j.series.filter((s) => s.n > 0) } : null; }
  if (mk === 'US') { const j = await json(`https://cdn.cboe.com/api/global/delayed_quotes/options/${tk.replace('.', '')}.json`, 2), L = j?.data?.options; if (!L) return null; return { fonte: 'Cboe, compra e venda', data: String(j.timestamp || '').slice(0, 10), series: L.map((o) => { const m = /(\d{6})([CP])(\d{8})$/.exec(o.option); return m && { c: o.option, t: m[2], k: +m[3] / 1000, v: `20${m[1].slice(0, 2)}-${m[1].slice(2, 4)}-${m[1].slice(4)}`, b: o.bid || 0, a: o.ask || 0, u: (o.volume > 0 && o.last_trade_price) || 0, n: o.open_interest }; }).filter((o) => o && (o.b > 0 && o.a > 0 ? (o.a - o.b) / ((o.a + o.b) / 2) <= 0.35 : o.u > 0)) }; }
  if (!['BTC', 'ETH'].includes(tk)) return null; const j = await json(`https://www.deribit.com/api/v2/public/get_book_summary_by_currency?currency=${tk}&kind=option`, 2), MES = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
  return j?.result ? { fonte: 'Deribit, compra e venda em dólar', data: new Date().toISOString().slice(0, 10), series: j.result.map((o) => { const m = /-(\d{1,2})([A-Z]{3})(\d{2})-(\d+)-([CP])$/.exec(o.instrument_name), S = o.underlying_price; return m && { c: o.instrument_name, t: m[5], k: +m[4], v: `20${m[3]}-${String(MES[m[2]]).padStart(2, '0')}-${m[1].padStart(2, '0')}`, b: (o.bid_price || 0) * S, a: (o.ask_price || 0) * S, n: o.open_interest }; }).filter((o) => o && o.b > 0 && o.a > 0) } : null;
}
const placar = (L, dt) => { const e = L.filter((x) => R.encerrada(x.st)), r = R.resumo(e.map((x) => ({ t: x.em, rr: x.rr, ret: x.ret })), dt ? { grupo: (t) => new Date(t).toISOString().slice(0, 10) } : {}); return { total: L.length, aguardando: L.filter((x) => x.st === 'aguardando').length, abertas: L.filter((x) => x.st === 'aberta').length, canceladas: L.filter((x) => x.st === 'cancelado').length, ...r }; };
async function dia() {
  const ant = ler('mesas-tecnicas.json') || {}, livro = new Map((ant.regras === R.REGRAS_VERSAO ? ant.livro || [] : []).map((x) => [x.id, x])), out = { versao: 1752, regras: R.REGRAS_VERSAO, gerado_em: new Date().toISOString(), mercados: {}, placar: {} };
  for (const mk of ['BR', 'US', 'CRYPTO']) {
    const uni = universo(mk), D = await baixar(uni, mk, '2y', '1d'), tks = Object.keys(D), ultimo = tks.map((t) => D[t].at(-1).dia).sort().at(-1); if (tks.length < Math.min(10, uni.length * 0.5)) { console.warn('AVISO: poucos candles em', mk, tks.length, '/', uni.length); if (ant.mercados?.[mk]) out.mercados[mk] = ant.mercados[mk]; continue; }
    /* 1) sinais do último fechamento */
    for (const tk of tks) { const cs = D[tk]; if (cs.length < 260 || cs.at(-1).dia !== ultimo) continue; for (const x of sinais(cs, { mk })) { const k = id(mk, 'swing', tk, x, ultimo); if (!livro.has(k)) livro.set(k, { id: k, mk, m: 'swing', tk, dia: ultimo, ...x, px: +cs.at(-1).c.toFixed(R.casas(cs.at(-1).c)), st: 'aguardando' }); } }
    /* 2) acompanha os que não terminaram */
    const dono = new Map(); // uma operação por vez em cada ativo, lado e tipo: o sinal que nasce no meio de outra é descartado, como no teste
    for (const x of [...livro.values()].filter((y) => y.mk === mk && y.m === 'swing').sort((a, b) => a.dia.localeCompare(b.dia))) { const q = [x.tk, x.set, x.d].join('|'), o = dono.get(q); if (o && x.st === 'aguardando' && (!o.saiEm || x.dia <= new Date(o.saiEm).toISOString().slice(0, 10))) { x.st = 'cancelado'; x.mot = 'já havia operação aberta'; continue; } if ((x.st === 'aguardando' || x.st === 'aberta') && D[x.tk]) { const s = R.seguir(x, D[x.tk].filter((b) => b.dia > x.dia), { custo: R.CUSTO[mk] }); for (const c of ['e', 'em', 'sai', 'saiEm', 'n', 'ret', 'rr', 'mot']) delete x[c]; Object.assign(x, s); x.px = +D[x.tk].at(-1).c.toFixed(R.casas(D[x.tk].at(-1).c)); for (const c of Object.keys(x)) if (x[c] === undefined) delete x[c]; } if (x.em) dono.set(q, x); }
    const vivos = [...livro.values()].filter((x) => x.mk === mk && x.m === 'swing'), novos = vivos.filter((x) => x.dia === ultimo && x.st === 'aguardando').sort((a, b) => Math.abs(a.g / a.px - 1) - Math.abs(b.g / b.px - 1));
    /* 3) travas com preço de mercado, a partir dos sinais novos */
    const opcoes = []; let semGrade = 0, semTrava = 0; for (const x of novos.slice(0, 40)) { const g = await grade(x.tk, mk), tr = g && R.travaReal(x, g.series, ultimo); if (!g?.series.length) semGrade++; else if (!tr) semTrava++; if (tr) opcoes.push({ tk: x.tk, d: x.d, set: x.set, g: x.g, s: x.s, a1: x.a1, px: x.px, ...tr, fonte: g.fonte, data: g.data }); if (mk !== 'BR') await espera(150); if (opcoes.length >= 14) break; }
    /* 4) day trade do último pregão completo */
    const uDt = mk === 'US' ? uni.filter((t) => D[t]).sort((a, b) => D[b].slice(-20).reduce((s, x) => s + x.v * x.c, 0) - D[a].slice(-20).reduce((s, x) => s + x.v * x.c, 0)).slice(0, 60) : uni.slice(0, 60), I = await baixar(uDt, mk, '1mo', '15m', { ajusta: false, iv: 9e5 }), ops = []; for (const tk of Object.keys(I)) for (const x of dayTrade(I[tk], ultimo, mk)) { const k = id(mk, 'dt', tk, x, x.t); const y = { id: k, mk, m: 'dt', tk, dia: ultimo, ...x }; if (!livro.has(k)) livro.set(k, y); ops.push(y); }
    out.mercados[mk] = { dia: ultimo, varridos: tks.length, swing: novos.slice(0, 40).map((x) => x.id), abertas: vivos.filter((x) => x.st === 'aberta').map((x) => x.id), opcoes, dt: ops.sort((a, b) => a.t - b.t).map((x) => x.id), dt_ativos: Object.keys(I).length };
    console.log(mk, ultimo, 'ativos', tks.length, 'novos', novos.length, 'abertas', out.mercados[mk].abertas.length, 'travas', opcoes.length, 'sem grade', semGrade, 'sem trava', semTrava, 'day trade', ops.length);
  }
  /* Livro: tudo o que está vivo e as 1.500 últimas; o resumo antigo não se perde porque o placar guarda o total. */
  const L = [...livro.values()]; for (const mk of ['BR', 'US', 'CRYPTO']) { out.placar[mk] = {}; for (const m of ['swing', 'dt']) out.placar[mk][m] = placar(L.filter((x) => x.mk === mk && x.m === m), m === 'dt'); }
  out.livro = L.sort((a, b) => a.dia.localeCompare(b.dia)).slice(-1500); fs.writeFileSync(DP('mesas-tecnicas.json'), JSON.stringify(out)); console.log('placar', JSON.stringify(out.placar), 'bytes', fs.statSync(DP('mesas-tecnicas.json')).size);
}
/** A mesma regra no passado. Swing: 10 anos de diário. Day trade: os 60 dias de candles de 15 minutos que a fonte guarda. */
async function teste() {
  const t0 = Date.now(), out = { versao: 1752, regras: R.REGRAS_VERSAO, gerado_em: new Date().toISOString(), swing: {}, opcoes: {}, dt: {}, etfs: null, limites: ['Só ações que ainda existem e são negociadas hoje: isso deixa o resultado um pouco melhor do que seria de verdade.', 'Venda descoberta sem a taxa de aluguel.', 'Opções no passado: preço calculado pela oscilação de 20 dias, não o negociado, com 5% de perda em cada ponta.', 'Day trade: só 60 dias de histórico, um mercado só. É pouco para concluir.'] };
  for (const mk of ['BR', 'US', 'CRYPTO']) {
    const uni = universo(mk, mk === 'US' ? 503 : 100), lista = mk === 'US' ? uni.filter((_, i) => i % 4 === 0) : uni, D = await baixar(lista, mk, '10y', '1d'), S = [], O = [], B = [], cs0 = Object.keys(D);
    for (const tk of cs0) { const cs = D[tk], livre = {}; for (let i = 260; i < cs.length - 1; i++) { const w = cs.slice(Math.max(0, i - 419), i + 1), L = sinais(w, { mk, so: 'pullback' }); if (i % 2 === 0) L.push(...sinais(w, { mk, so: 'rompimento' })); for (const x of L) { const k = x.set + x.d; if (i < (livre[k] || 0)) continue; const s = R.seguir(x, cs.slice(i + 1, i + 40), { custo: R.CUSTO[mk] }); if (!R.encerrada(s.st)) continue; livre[k] = cs.findIndex((b) => b.t === s.saiEm) + 1; S.push({ t: s.em, set: x.set, d: x.d, rr: s.rr, ret: s.ret }); const f = R.seguir(x, cs.slice(i + 1, i + 40), { custo: R.CUSTO[mk] / 2, folga: true }); if (R.encerrada(f.st)) B.push({ t: f.em, set: x.set, d: x.d, rr: f.rr, ret: f.ret }); const iv = R.volHist(w, 20, mk === 'CRYPTO' ? 365 : 252), tr = R.travaTeorica(x, s, iv); if (tr != null) O.push({ t: s.em, set: x.set, d: x.d, rr: tr, ret: tr * 100 }); } } }
    const abre = (L, o) => ({ geral: R.resumo(L, o), ...Object.fromEntries(['pullback', 'rompimento'].flatMap((q) => [1, -1].map((d) => [q + (d > 0 ? '_compra' : '_venda'), R.resumo(L.filter((x) => x.set === q && x.d === d), o)]))) });
    out.swing[mk] = { ativos: cs0.length, ...abre(S), favoravel: abre(B) }; out.opcoes[mk] = { ativos: cs0.length, ...abre(O) }; console.log('swing', mk, JSON.stringify(out.swing[mk])); console.log('opcoes', mk, JSON.stringify(out.opcoes[mk]));
    const I = await baixar(mk === 'US' ? lista.slice(0, 60) : uni.slice(0, 60), mk, '60d', '15m', { ajusta: false, iv: 9e5 }), W = []; for (const tk of Object.keys(I)) for (const dia of [...new Set(I[tk].map((b) => b.dia))].slice(0, -1)) for (const x of dayTrade(I[tk], dia, mk)) W.push({ t: x.em, set: x.set, d: x.d, rr: x.rr, ret: x.ret });
    out.dt[mk] = { ativos: Object.keys(I).length, ...abre(W, { grupo: (t) => new Date(t).toISOString().slice(0, 10) }) }; if (out.dt[mk].geral.selo === 'passou') out.dt[mk].geral.selo = 'sem_prova'; for (const v of Object.values(out.dt[mk])) if (v?.selo === 'passou') v.selo = 'sem_prova'; console.log('dt', mk, JSON.stringify(out.dt[mk]), Math.round((Date.now() - t0) / 1000) + 's');
  }
  out.etfs = await require('./mesas-etfs.cjs').testar(T).catch((e) => (console.warn('etfs', e), null)); console.log('etfs', JSON.stringify(out.etfs)); fs.writeFileSync(DP('mesas-teste.json'), JSON.stringify(out)); console.log('fim', Math.round((Date.now() - t0) / 1000) + 's');
}
if (require.main === module) (process.argv[2] === 'teste' ? teste() : dia()).catch((e) => { console.error(e); process.exitCode = 1; });
module.exports = { candles, sinais, dayTrade, universo, grade };
