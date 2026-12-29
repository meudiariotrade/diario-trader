'use strict';
/* v1775 — "É topo?": calendário de Benner testado em 150 anos e oito sinais de exagero nos EUA → dados-publicos/bolha.json.
 * Fontes: Shiller via DataHub (bolsa, inflação, dividendo, CAPE) e FRED (Fed, BEA, Moody's). Sem Supabase e sem chave.
 * Regra única dos sinais: aceso quando está entre os 10% mais altos da PRÓPRIA história até aquela data (crédito: entre os 10% mais baixos).
 * Nada olha para a frente: dado trimestral só entra 5 meses depois do começo do trimestre, que é quando o Fed publica. */
const fs = require('node:fs'), path = require('node:path'), L = require('./fichas-lib.cjs');
const SAIDA = path.resolve(process.env.BOLHA_SAIDA || 'dados-publicos/bolha.json');
/** Anos do cartão que circula desde o século passado. A: pânico. B: preço alto, hora de vender. C: preço baixo, hora de comprar. */
const CARTAO = { A: [1927, 1945, 1965, 1981, 1999, 2019, 2035, 2053], B: [1926, 1935, 1945, 1953, 1962, 1972, 1980, 1989, 1999, 2007, 2016, 2026, 2034, 2043, 2053], C: [1924, 1931, 1942, 1951, 1958, 1969, 1978, 1985, 1996, 2005, 2012, 2023, 2032, 2039, 2050, 2059] };
const TOPOS = [['2000-03', 'Internet, mar/2000'], ['2007-10', 'Imóveis, out/2007'], ['2021-12', 'Pós-pandemia, dez/2021']], INICIO = '1976-01', ATRASO = 5;
const r1 = (v) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10) / 10), mediana = (l) => { const o = l.filter(Number.isFinite).sort((a, b) => a - b), k = o.length >> 1; return !o.length ? null : o.length % 2 ? o[k] : (o[k - 1] + o[k]) / 2; };
const soma = (ym, k) => { const t = +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1 + k; return Math.floor(t / 12) + '-' + String((t % 12) + 1).padStart(2, '0'); };
const linhas = (t) => String(t).trim().split(/\r?\n/).slice(1).map((l) => l.split(','));

/* ---------- bolsa ---------- */
/** Mês a mês: preço, preço real (sem inflação), CAPE e o total com dividendos, também sem inflação. Dividendo que ainda não saiu repete o último. */
function bolsa(csv) { let tr = 1, dv = 0; const o = []; for (const x of linhas(csv)) { if (!/^\d{4}-\d\d/.test(x[0]) || !(+x[6] > 0)) continue; const real = +x[6]; if (+x[7] > 0) dv = +x[7]; if (o.length) tr *= (real + dv / 12) / o.at(-1).real; o.push({ d: x[0].slice(0, 7), p: +x[1], real, pe: +x[9] || 0, tr }); } if (o.length < 1800) throw new Error('bolsa curta: ' + o.length); return o; }

/* ---------- Benner ---------- */
/** O mesmo padrão do cartão (vende a cada 9, 10 e 8 anos; compra a cada 7, 11 e 9), começando k anos depois. São 27 começos possíveis. */
function calendario(k) { const faz = (ini, iv) => { const o = []; for (let y = ini + k, i = 0; y <= 2060; y += iv[i++ % 3]) o.push(y); return o; }; return { B: faz(1818, [9, 10, 8]), C: faz(1816, [7, 11, 9]) }; }
/** Ganho por ano, acima da inflação e com dividendos, nos anos em que o calendário manda ficar dentro (de C até B) e fora (de B até C). */
function dentroFora(S, ix, cal, de, ate) { let a = 0, na = 0, b = 0, nb = 0; for (let y = de; y < ate; y++) { const i = ix.get(y + '-12'), j = ix.get(y + 1 + '-12'); if (i == null || j == null) continue; const ult = (l) => Math.max(...l.filter((x) => x <= y)), g = Math.log(S[j].tr / S[i].tr); if (ult(cal.C) > ult(cal.B)) { a += g; na++; } else { b += g; nb++; } } const pct = (s, n) => (Math.exp(s / n) - 1) * 100; return { dentro: pct(a, na), fora: pct(b, nb), nd: na, nf: nb }; }
function benner(S) {
  const ix = new Map(S.map((x, i) => [x.d, i])), fim = +S.at(-1).d.slice(0, 4) - (S.at(-1).d.endsWith('-12') ? 0 : 1);
  const dep = (y) => { const i = ix.get(y + '-12'); if (i == null) return null; const g = (k) => (S[i + k] ? (S[i + k].real / S[i].real - 1) * 100 : null); let q = 0; for (let j = i; j <= i + 36 && S[j]; j++) q = Math.min(q, S[j].real / S[i].real - 1); return { y, r1: r1(g(12)), r3: r1(g(36)), q3: S[i + 36] ? r1(q * 100) : null }; };
  const res = (l) => { const c = l.filter((x) => x?.q3 != null); return { n: c.length, caiu1: c.filter((x) => x.r1 < 0).length, caiu3: c.filter((x) => x.r3 < 0).length, tombo: c.filter((x) => x.q3 <= -20).length, med1: r1(mediana(c.map((x) => x.r1))), med3: r1(mediana(c.map((x) => x.r3))) }; };
  const anos = {}, resumo = {}; for (const k of 'ABC') { anos[k] = CARTAO[k].filter((y) => y < fim).map(dep).filter((x) => x && x.r1 != null); resumo[k] = res(anos[k]); } resumo.todos = res(Array.from({ length: fim - 1924 }, (_, i) => dep(1924 + i)));
  const sorte = [[1924, fim], [1872, 1924]].map(([de, ate]) => { const l = Array.from({ length: 27 }, (_, k) => ({ k, ...dentroFora(S, ix, calendario(k), de, ate) })), o = [...l].sort((a, b) => b.dentro - b.fora - (a.dentro - a.fora)), x = l[0]; return { de, ate, dentro: r1(x.dentro), fora: r1(x.fora), nd: x.nd, nf: x.nf, pos: o.findIndex((y) => y.k === 0) + 1, total: 27 }; });
  const prox = Object.fromEntries('ABC'.split('').map((k) => [k, CARTAO[k].find((y) => y > fim) ?? null])); return { cartao: CARTAO, ano: fim, tipo: 'ABC'.split('').filter((k) => CARTAO[k].includes(fim)), anos, resumo, sorte, prox };
}

/* ---------- sinais ---------- */
const DEF = [['cape', 'Preço contra o lucro (CAPE)', 'vezes', 'O preço da bolsa dividido pelo lucro médio de 10 anos.'], ['buffett', 'Bolsa contra a economia', '% do PIB', 'O valor de todas as empresas dividido pelo tamanho da economia. É o indicador que Warren Buffett popularizou.'], ['familias', 'Famílias com dinheiro em ações', '% das aplicações', 'Quanto do dinheiro aplicado das famílias americanas está em ações. Alto quer dizer que sobra pouca gente para entrar.'], ['margem', 'Compra com dinheiro emprestado', '% do PIB', 'Empréstimo das corretoras para comprar ações. Na queda, obriga a vender.'], ['fora', 'Ações na mão de estrangeiros', '% da bolsa', 'Testa a ideia de que os compradores novos vêm de fora dos EUA.'], ['divida', 'Dívida do governo', '% do PIB', 'Dívida pública total. Sobe há décadas, então fica acesa por muito tempo.'], ['alta', 'Alta em 3 anos, sem inflação', '%', 'Quanto a bolsa já subiu.'], ['credito', 'Prêmio de risco das empresas', 'pontos', 'Quanto as empresas pagam a mais que o governo. Baixo quer dizer que ninguém teme calote. Aqui o alarme é estar baixo.']];
/** Posição de cada valor na história que já existia naquela data, de 0 a 100. */
function posicoes(pts) { const v = []; return pts.map(([d, x]) => { v.push(x); return [d, x, v.length < 40 ? null : (v.filter((y) => y <= x).length / v.length) * 100]; }); }
function mensal(pts, atraso, meses) { let i = -1; const o = new Map(); for (const m of meses) { while (i + 1 < pts.length && soma(pts[i + 1][0], atraso) <= m) i++; if (i >= 0) o.set(m, pts[i]); } return o; }
function sinais(S, F) {
  const gdp = new Map(F.GDP), razao = (a, b, k) => a.filter(([d]) => b.has(d)).map(([d, v]) => [d, (v / b.get(d)) * k]), tot = new Map(F.BOGZ1LM893064105Q);
  const base = { cape: [S.filter((x) => x.pe > 0).map((x) => [x.d, x.pe]), 0], buffett: [razao(F.NCBEILQ027S, gdp, 0.1), ATRASO], familias: [F.BOGZ1FL153064486Q, ATRASO], margem: [razao(F.BOGZ1FL663067003Q, gdp, 0.1), ATRASO], fora: [razao(F.BOGZ1LM263064105Q, tot, 100), ATRASO], divida: [F.GFDEGDQ188S, ATRASO], alta: [S.slice(36).map((x, i) => [x.d, (x.real / S[i].real - 1) * 100]), 0], credito: [F.BAA10YM, 1] };
  const meses = S.map((x) => x.d).filter((m) => m >= INICIO), P = Object.fromEntries(Object.entries(base).map(([k, [p, a]]) => [k, mensal(posicoes(p), a, meses)])), aceso = (k, x) => (x?.[2] == null ? null : k === 'credito' ? x[2] <= 10 : x[2] >= 90);
  const conta = (m) => DEF.reduce((n, [k]) => n + (aceso(k, P[k].get(m)) ? 1 : 0), 0), linha = meses.map((m) => [m, conta(m)]), m0 = meses.at(-1);
  const itens = DEF.map(([k, nome, un, oque]) => { const x = P[k].get(m0), pts = base[k][0], q = pts.filter(([d]) => d >= '1976').filter(([d], i, l) => i === l.length - 1 || /-(01|04|07|10)$/.test(d)); return { k, nome, un, oque, v: r1(x[1]), d: x[0], pos: Math.round(x[2]), aceso: aceso(k, x), desde: pts[0][0].slice(0, 4), topos: TOPOS.map(([m]) => { const t = P[k].get(m); return { v: r1(t[1]), aceso: aceso(k, t) }; }), s: q.map(([d, v]) => [d, r1(v)]) }; });
  const ix = new Map(S.map((x, i) => [x.d, i])), hoje = conta(m0), g = (m, k) => { const i = ix.get(m); return S[i + k] ? (S[i + k].real / S[i].real - 1) * 100 : null; }, est = (f) => { const l = linha.filter((x) => f(x[1])).map((x) => [x[0], g(x[0], 12), g(x[0], 36)]).filter((x) => x[2] != null); let ep = 0, ant = ''; for (const x of l) { if (x[0] !== soma(ant || '1900-01', 1)) ep++; ant = x[0]; } return { n: l.length, ep, med1: r1(mediana(l.map((x) => x[1]))), med3: r1(mediana(l.map((x) => x[2]))), caiu1: l.length ? Math.round((l.filter((x) => x[1] < 0).length / l.length) * 100) : null, caiu3: l.length ? Math.round((l.filter((x) => x[2] < 0).length / l.length) * 100) : null }; };
  return { mes: m0, hoje, total: DEF.length, itens, topos: TOPOS.map(([m, n]) => ({ m, n, conta: conta(m) })), linha, corte: hoje, igual: est((n) => n >= hoje), resto: est((n) => n < hoje) };
}
async function coletar(ler) {
  const S = bolsa(await ler('https://raw.githubusercontent.com/datasets/s-and-p-500/main/data/data.csv')), F = {}; for (const id of ['GDP', 'NCBEILQ027S', 'BOGZ1FL153064486Q', 'BOGZ1FL663067003Q', 'BOGZ1LM263064105Q', 'BOGZ1LM893064105Q', 'GFDEGDQ188S', 'BAA10YM']) { F[id] = linhas(await ler('https://fred.stlouisfed.org/graph/fredgraph.csv?id=' + id)).filter((x) => x[1] !== '' && x[1] !== '.' && Number.isFinite(+x[1])).map((x) => [x[0].slice(0, 7), +x[1]]); if (F[id].length < 200) throw new Error(id + ' curta'); }
  const o = { versao: 1775, gerado_em: new Date().toISOString(), fonte: 'Robert Shiller (Yale), via DataHub; Federal Reserve, BEA, Tesouro e Moody\'s, via FRED', bolsa: S.filter((x, i) => x.d >= '1924' && (i === S.length - 1 || /-(01|04|07|10)$|-12$/.test(x.d))).map((x) => [x.d, r1(x.real)]), benner: benner(S), sinais: sinais(S, F) };
  const c = o.sinais.itens.find((x) => x.k === 'cape').v; if (c < 5 || c > 80 || o.sinais.itens.some((x) => x.v == null)) throw new Error('valor fora da faixa'); return o;
}
async function main() { const o = await coletar(async (u) => (await L.buscar(u, { ua: 'DiarioTrader/1551', timeout: 90_000 }, 3)).text()); fs.writeFileSync(SAIDA, JSON.stringify(o) + '\n'); console.log('bolha', o.sinais.mes, o.sinais.hoje + '/' + o.sinais.total, fs.statSync(SAIDA).size, 'bytes'); }
module.exports = { CARTAO, bolsa, benner, calendario, dentroFora, posicoes, mensal, sinais, coletar, soma };
if (require.main === module) main().catch((e) => { console.error('Falha na bolha:', e.message); process.exitCode = 1; });
