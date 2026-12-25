'use strict';
// v1725 — Três leituras dos EUA num arquivo só (dados-publicos/radar-eua.json). Fonte que falhar mantém o que já estava.
//  prev: prévia diária da inflação do Fed de Cleveland e o quanto ela acertou. caro: bolsa cara ou barata (Shiller e Fed). red: ações mais citadas no Reddit (ApeWisdom).
const fs = require('node:fs');
const path = require('node:path');
const L = require('./fichas-lib.cjs');
const SAIDA = path.resolve(process.env.RADAR_SAIDA || 'dados-publicos/radar-eua.json');
const NAV = 'Mozilla/5.0 (compatible; DiarioTrader/1725)';
const txt = async (u, ua = NAV) => (await L.buscar(u, { ua, timeout: 90_000 }, 3)).text();
const media = (l) => l.reduce((s, x) => s + x, 0) / l.length, mediana = (l) => { const o = [...l].sort((a, b) => a - b), k = o.length >> 1; return o.length % 2 ? o[k] : (o[k - 1] + o[k]) / 2; };
const SER = { cpi: ['CPI Inflation', 'Actual CPI Inflation'], nucleo: ['Core CPI Inflation', 'Actual Core CPI Inflation'], pce: ['PCE Inflation', 'Actual PCE Inflation'], pcenucleo: ['Core PCE Inflation', 'Actual Core PCE Inflation'] };
/** Um mês do gráfico do Fed: última prévia antes do dado oficial, o oficial (se já saiu) e o caminho dia a dia. */
function lerMes(g) {
  const dias = (g.categories?.[0]?.category || []).filter((c) => c.vline !== 'true').map((c) => c.label), o = { mes: g.chart.subcaption };
  const acha = (n) => { const k = n.replace(' Inflation', ''); return g.dataset.find((s) => s.seriesname === n || s.seriesname === k)?.data.filter((x) => x.vline !== 'true') || []; };
  const num = (x) => (x?.value === '' || x?.value == null ? null : Number(x.value));
  for (const [k, [p, a]] of Object.entries(SER)) { const P = acha(p).map(num), A = acha(a).map(num), ia = A.findIndex(Number.isFinite), cam = P.map((v, i) => [dias[i], v]).filter(([, v], i) => Number.isFinite(v) && (ia < 0 || i < ia)); if (cam.length) o[k] = { p: cam.at(-1)[1], d: cam.at(-1)[0], cam, ...(ia >= 0 ? { a: A[ia] } : {}) }; }
  return o;
}
const zero = (m) => { const [a, b] = String(m).split('-'); return a + '-' + String(b).padStart(2, '0'); };
/** Acerto nos últimos n meses com dado oficial: erro médio e quantas vezes ficou a até 0,1 ponto. */
function acerto(meses, k, n = 24) { const l = meses.filter((m) => Number.isFinite(m[k]?.a)).slice(-n), e = l.map((m) => Math.abs(m[k].p - m[k].a)); return l.length < 12 ? null : { n: l.length, erro: L.r2(media(e)), perto: e.filter((x) => Math.round(x * 100) / 100 <= 0.1).length, de: l[0].mes, ate: l.at(-1).mes }; }
async function previa() {
  const B = 'https://www.clevelandfed.org/-/media/files/webcharts/inflationnowcasting/', le = async (f) => JSON.parse(await txt(B + f + '.json')).map(lerMes).map((m) => ({ ...m, mes: zero(m.mes) })).sort((a, b) => a.mes.localeCompare(b.mes));
  const M = await le('nowcast_month'), Y = await le('nowcast_year'), yDe = new Map(Y.map((m) => [m.mes, m])); if (M.length < 100) throw Error('prévia incompleta');
  const it = {}; for (const k of Object.keys(SER)) {
    const ab = M.filter((m) => m[k] && !Number.isFinite(m[k].a)).slice(-2).filter((m) => m.mes >= M.at(-2).mes), fe = M.filter((m) => Number.isFinite(m[k]?.a)).slice(-24), y = (m) => yDe.get(m.mes)?.[k];
    it[k] = { aberto: ab.map((m) => ({ mes: m.mes, p: L.r2(m[k].p), a12: L.r2(y(m)?.p), d: m[k].d, cam: m[k].cam.map(([d, v]) => [d, L.r2(v)]) })), saiu: fe.map((m) => [m.mes, L.r2(m[k].p), L.r2(m[k].a), L.r2(y(m)?.a)]), acerto: acerto(M, k) };
  }
  if (!it.cpi.aberto.length || !it.cpi.acerto) throw Error('prévia sem mês em aberto'); return { fonte: 'Fed de Cleveland, Inflation Nowcasting', ...it };
}
/** Série mensal → valor de agora, média, mediana e posição na própria história. */
function posicao(pts) { const v = pts.map((x) => x[1]), u = pts.at(-1); return { d: u[0], v: L.r2(u[1]), de: pts[0][0], media: L.r2(media(v)), mediana: L.r2(mediana(v)), pct: Math.round((v.filter((x) => x <= u[1]).length / v.length) * 100) }; }
const csv = (t) => t.split(/\r?\n/).slice(1).map((l) => l.split(','));
/** O que aconteceu depois de a bolsa ficar tão cara quanto hoje. Retorno acima da inflação e sem dividendos; os meses se sobrepõem. */
function depois(S, corte) {
  const r = (i, k) => (S[i + k] ? (Math.pow(S[i + k].real / S[i].real, 12 / k) - 1) * 100 : null), g = (f, k) => { const m = S.map((x, i) => [x.d, x.pe > 0 && f(x.pe) ? r(i, k) : null]).filter((x) => Number.isFinite(x[1])), l = m.map((x) => x[1]); return l.length ? { n: l.length, de: m[0][0], ate: m.at(-1)[0], med: L.r2(mediana(l)), sobe: Math.round((l.filter((x) => x > 0).length / l.length) * 100) } : null; };
  return { corte, caro1: g((p) => p >= corte, 12), resto1: g((p) => p < corte, 12), caro10: g((p) => p >= corte, 120), resto10: g((p) => p < corte, 120), de: S.find((x) => x.pe > 0).d };
}
async function caro() {
  const S = csv(await txt('https://raw.githubusercontent.com/datasets/s-and-p-500/main/data/data.csv')).filter((x) => /^\d{4}-\d\d/.test(x[0]) && +x[6] > 0).map((x) => ({ d: x[0].slice(0, 7), real: +x[6], pe: +x[9] || 0 }));
  const F = async (id) => csv(await txt('https://fred.stlouisfed.org/graph/fredgraph.csv?id=' + id, 'DiarioTrader/1551')).filter((x) => +x[1] > 0).map((x) => [x[0].slice(0, 7), +x[1]]);
  const A = await F('NCBEILQ027S'), G = new Map(await F('GDP')), cape = S.filter((x) => x.pe > 0).map((x) => [x.d, x.pe]), buf = A.filter(([d]) => G.has(d)).map(([d, v]) => [d, (v / 1000 / G.get(d)) * 100]);
  if (cape.length < 1500 || buf.length < 250) throw Error('séries curtas'); const c = posicao(cape), b = posicao(buf); if (c.v < 5 || c.v > 80 || b.v < 30 || b.v > 500) throw Error('valor fora da faixa: ' + c.v + ' ' + b.v);
  const tri = cape.filter(([d]) => /-(01|04|07|10)$/.test(d) && d >= '1950'), ult = cape.at(-1); if (tri.at(-1)[0] !== ult[0]) tri.push(ult);
  return { fonte: 'Robert Shiller (Yale), via DataHub; Federal Reserve e BEA, via FRED', cape: { ...c, s: tri.map(([d, v]) => [d, L.r2(v)]) }, buffett: { ...b, s: buf.map(([d, v]) => [d, Math.round(v)]) }, depois: depois(S, Math.max(25, Math.min(35, Math.floor(c.v / 5) * 5))) };
}
// Códigos que são palavras ou gírias do fórum (DTE = dias até o vencimento, IT, ALL, NOW...): a contagem deles não é da empresa.
const PALAVRA = new Set('A ALL AM AN ANY ARE AT ATH AI BE BIG BY CAN CASH COST CEO CFO DD DO DTE EDIT EOD ES EV FOR FUN FUND GDP GO GOOD HAS HE HOPE IMO IPO IT ITM JAN LINE LOVE LOW MAN ME NEW NEXT NOW OI ON ONE OP OPEN OR OTM OUT PC PM POST PUMP REAL RH RSI RUN SAVE SEE SO STAY TA TV UK US USA USD VERY WELL WAY YOLO YOU'.split(' '));
const sem = (t) => String(t || '').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/<[^>]*>/g, '');
function filtrar(res, inf) { const fora = []; const l = res.filter((x) => { if (PALAVRA.has(x.ticker)) { fora.push(x.ticker); return false; } return !!inf[x.ticker]; }).map((x) => { const i = inf[x.ticker], m = Number(x.mentions), a = Number(x.mentions_24h_ago); return L.limpa({ t: x.ticker, nome: sem(i.nome || x.name).slice(0, 42), m, a: a > 0 ? a : undefined, up: Number(x.upvotes) || undefined, r0: Number(x.rank_24h_ago) || undefined, d1: L.r2(i.d1), w: L.r2(i.w), vr: L.r2(i.vr), fundo: i.fundo }); }); return { l, fora }; }
async function reddit() {
  const j = await L.json('https://apewisdom.io/api/v1.0/filter/all-stocks', { ua: NAV, timeout: 40_000 }), res = j.results || []; if (res.length < 50) throw Error('lista curta');
  const s = await L.json('https://scanner.tradingview.com/america/scan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, timeout: 40_000, body: JSON.stringify({ filter: [{ left: 'name', operation: 'in_range', right: res.map((x) => x.ticker) }, { left: 'exchange', operation: 'in_range', right: ['NYSE', 'NASDAQ', 'AMEX'] }], columns: ['name', 'description', 'change', 'Perf.W', 'relative_volume_10d_calc', 'type'], range: [0, 400] }) });
  const inf = {}; for (const { d } of s.data || []) inf[d[0]] = { nome: d[1], d1: d[2], w: d[3], vr: d[4], fundo: d[5] === 'fund' ? 1 : undefined };
  const { l, fora } = filtrar(res, inf); if (l.length < 25) throw Error('poucas ações reconhecidas'); return { fonte: 'ApeWisdom (fóruns de ações do Reddit); variação pelo TradingView', em: new Date().toISOString(), total: l.reduce((x, y) => x + y.m, 0), l: l.slice(0, 40), fora: fora.slice(0, 12) };
}
async function main() {
  let ant = {}; try { ant = JSON.parse(fs.readFileSync(SAIDA, 'utf8')); } catch { /* primeira */ }
  const o = { versao: 1725, gerado_em: new Date().toISOString(), erros: {} }, usa = (process.env.RADAR || 'prev caro red').split(' ');
  for (const [k, f] of Object.entries({ prev: previa, caro, red: reddit })) try { if (!usa.includes(k)) { if (ant[k]) o[k] = ant[k]; continue; } o[k] = await f(); } catch (e) { o.erros[k] = String(e.message).slice(0, 140); if (ant[k]) o[k] = ant[k]; }
  console.log(JSON.stringify(o.erros), JSON.stringify({ prev: o.prev?.cpi && { ...o.prev.cpi, saiu: o.prev.cpi.saiu.slice(-4), aberto: o.prev.cpi.aberto.map((x) => ({ ...x, cam: x.cam.length })) }, nucleo: o.prev?.nucleo?.acerto, pce: o.prev?.pce?.acerto, pcen: o.prev?.pcenucleo?.acerto, cape: o.caro?.cape && { ...o.caro.cape, s: o.caro.cape.s.length }, buf: o.caro?.buffett && { ...o.caro.buffett, s: o.caro.buffett.s.length }, depois: o.caro?.depois, red: o.red?.l?.slice(0, 12), fora: o.red?.fora }, null, 1));
  if (!o.prev && !o.caro && !o.red) throw Error('nada lido'); fs.writeFileSync(SAIDA, JSON.stringify(o) + '\n'); console.log('Gravado', fs.statSync(SAIDA).size, 'bytes');
}
module.exports = { lerMes, acerto, posicao, depois, filtrar };
if (require.main === module) main().catch((e) => { console.error('Falha no radar:', e); process.exitCode = 1; });
