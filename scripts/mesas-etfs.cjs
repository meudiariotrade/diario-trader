/* v1752 — Teste da carteira de ETFs (All Weather) mês a mês, com o regime que o app teria lido em cada data.
 * Começa quando todos os ETFs do modelo já existiam; ETF que ainda não existia fica fora e o peso é dividido entre os outros. */
'use strict';
const fs = require('fs'), path = require('path'), ler = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'dados-publicos', f), 'utf8'));
async function testar(motor) {
  const Y = await import('./yahoo-mensal.mjs'), B = await import('./backtest-nota-carteira.mjs'), hist = ler('cvm-historico.json'), cdi = B.cdiPorMes(ler('rf-series.json').cdi);
  const MOD = {}; for (const k of ['risco_on', 'neutro', 'defensivo']) MOD[k] = motor.rebalancearCarteiraEtfs([], { regime: { codigo: k, rotulo: k } }).posicoes.map((p) => [p.ticker, p.pesoPct]);
  const etfs = [...new Set(Object.values(MOD).flat().map((x) => x[0]).concat('BOVA11'))], acoes = Object.keys(hist.tickers).filter((t) => !/11$/.test(t)), { dados } = await Y.baixarVarios([...etfs, ...acoes]), S = Object.fromEntries(Object.entries(dados).map(([k, v]) => [k, { m: new Map(v.b.map((b) => [b.t, b])) }]));
  if (!S.BOVA11) return null; const hoje = new Date().toISOString().slice(0, 7), ms = [...S.BOVA11.m.keys()].sort().filter((t) => t >= '2021-04' && t < hoje), xs = [], reg = {}; let ant = {};
  for (let i = 0; i < ms.length - 1; i++) {
    const t = ms[i], p = ms[i + 1], rows = acoes.map((tk) => S[tk] && B.linhaNoMes(tk, hist.empresas[hist.tickers[tk]], S[tk], t)).filter(Boolean), g = motor.detectarRegimeMercado(rows).codigo; reg[g] = (reg[g] || 0) + 1;
    const L = MOD[g].filter(([tk]) => S[tk]?.m.get(t) && S[tk].m.get(p)), soma = L.reduce((s, x) => s + x[1], 0); if (soma < 60) continue; const w = Object.fromEntries(L.map(([tk, q]) => [tk, q / soma])), giro = [...new Set([...Object.keys(w), ...Object.keys(ant)])].reduce((s, k) => s + Math.abs((w[k] || 0) - (ant[k] || 0)), 0); ant = w; const f = (tk) => S[tk].m.get(p).a / S[tk].m.get(t).a - 1;
    xs.push({ t: p, c: Object.entries(w).reduce((s, [tk, q]) => s + q * f(tk), 0) - giro * 0.001, b: f('BOVA11'), d: cdi(p) ?? 0 });
  }
  if (xs.length < 24) return null; const s = (k) => xs.map((x) => x[k]), c = B.metricas(s('c'), s('d'), s('b')), d = B.metricas(s('c'), null, s('d')); return { periodo: { de: xs[0].t, ate: xs.at(-1).t, meses: xs.length }, carteira: { ...c, t_cdi: d.t }, ibovespa: B.metricas(s('b')), cdi: B.metricas(s('d')), regimes: reg };
}
module.exports = { testar };
