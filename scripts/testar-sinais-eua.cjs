'use strict';
// v1727 — Teste dos sinais dos EUA: compra de diretores (Formulário 4), compra de grandes fundos (13F) e preço acima da média de 200 dias.
// Todo fim de mês, com o que já era público naquele dia, junta as ações com o sinal, compra no pregão seguinte e compara com a média de todas as ações do mesmo dia.
// Limite conhecido: a lista é a das empresas que existem hoje; quem quebrou não aparece. Por isso a comparação é com a mesma lista, não com o índice.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), { execFileSync } = require('node:child_process');
const L = require('./fichas-lib.cjs'), F = require('./fundos-13f.cjs');
const SAIDA = path.resolve(process.env.TESTE_SAIDA || 'dados-publicos/sinais-eua-teste.json'), UA = 'DiarioTraderQuant/1.0 (contato@diariotrader.app)', DE = 2016, MIN_CAP = 1e9, MIN_USD = 1e5, JANELA = 30;
const MES = { JAN: '01', FEB: '02', MAR: '03', APR: '04', MAY: '05', JUN: '06', JUL: '07', AUG: '08', SEP: '09', OCT: '10', NOV: '11', DEC: '12' }, dataSec = (t) => { const m = /^(\d\d)-([A-Z]{3})-(\d{4})$/.exec(String(t || '').toUpperCase()); return m ? `${m[3]}-${MES[m[2]]}-${m[1]}` : ''; };
const mais = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10), media = (l) => l.reduce((a, x) => a + x, 0) / l.length;
const tsv = (t, quer) => { const l = t.split('\n'), c = l[0].trim().split('\t'), ix = quer.map((k) => c.indexOf(k)); if (ix.includes(-1)) throw Error('coluna: ' + quer[ix.indexOf(-1)] + ' em ' + c.slice(0, 12)); return l.slice(1).filter(Boolean).map((x) => { const v = x.split('\t'); return ix.map((i) => (v[i] || '').trim()); }); };
/** Resumo de uma série mensal de retorno a mais: média, estatística t e as duas metades. */
function resumo(serie) {
  const v = serie.map((x) => x.e); if (v.length < 12) return null; const m = media(v), dp = Math.sqrt(v.reduce((a, x) => a + (x - m) ** 2, 0) / (v.length - 1)), h = v.length >> 1;
  return { meses: v.length, acoes: L.r0(media(serie.map((x) => x.n))), mes: L.r2(m), ano: L.r2((Math.pow(1 + m / 100, 12) - 1) * 100), t: L.r2(m / (dp / Math.sqrt(v.length))), ganhou: Math.round((v.filter((x) => x > 0).length / v.length) * 100), metades: [L.r2(media(v.slice(0, h))), L.r2(media(v.slice(h)))] };
}
/** Só passa com 12 meses ou mais, t de 2 ou mais e resultado positivo nas duas metades. */
const passa = (r) => !!r && r.meses >= 12 && r.t >= 2 && r.metades.every((x) => x > 0);
async function universo() {
  const j = await L.json('https://scanner.tradingview.com/america/scan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, timeout: 60_000, body: JSON.stringify({ filter: [{ left: 'type', operation: 'in_range', right: ['stock', 'dr'] }, { left: 'exchange', operation: 'in_range', right: ['NYSE', 'NASDAQ', 'AMEX'] }, { left: 'market_cap_basic', operation: 'greater', right: MIN_CAP }, { left: 'is_primary', operation: 'equal', right: true }], columns: ['name'], range: [0, 6000] }) });
  return (j.data || []).map((x) => x.d[0]).filter((t) => /^[A-Z]{1,5}([.][A-Z])?$/.test(t));
}
async function velas(t) {
  for (const h of ['query1', 'query2']) try { const j = await L.json(`https://${h}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(t.replace('.', '-'))}?period1=${Date.parse(DE - 1 + '-01-01') / 1000}&period2=${Math.floor(Date.now() / 1000)}&interval=1d`, { ua: 'Mozilla/5.0', timeout: 30_000 }); const r = j.chart.result[0], a = r.indicators.adjclose?.[0]?.adjclose || r.indicators.quote[0].close, c = r.indicators.quote[0].close; const m = new Map(); r.timestamp.forEach((x, i) => { if (a[i] > 0 && c[i] > 0) m.set(new Date(x * 1000).toISOString().slice(0, 10), [a[i], c[i]]); }); return m; } catch { await L.espera(400); }
  return null;
}
async function diretores(tem) {
  const out = [], fim = new Date(), pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'f345-')), falhas = [];
  for (let a = DE; a <= fim.getUTCFullYear(); a++) for (let q = 1; q <= 4; q++) { if (Date.parse(`${a}-${String(q * 3 - 2).padStart(2, '0')}-01`) > fim) continue; try {
    const arq = path.join(pasta, `${a}q${q}.zip`), r = await L.buscar(`https://www.sec.gov/files/structureddata/data/insider-transactions-data-sets/${a}q${q}_form345.zip`, { ua: UA, timeout: 120_000 }, 3); fs.writeFileSync(arq, Buffer.from(await r.arrayBuffer()));
    const le = (n, c) => tsv(execFileSync('unzip', ['-p', arq, n], { maxBuffer: 1 << 30 }).toString('utf8'), c);
    const S = new Map(le('SUBMISSION.tsv', ['ACCESSION_NUMBER', 'FILING_DATE', 'ISSUERTRADINGSYMBOL', 'DOCUMENT_TYPE']).filter((x) => x[3] === '4').map((x) => [x[0], [dataSec(x[1]), x[2].toUpperCase().replace(/[-/]/, '.')]])), O = new Map();
    for (const [ac, cik, rel] of le('REPORTINGOWNER.tsv', ['ACCESSION_NUMBER', 'RPTOWNERCIK', 'RPTOWNER_RELATIONSHIP'])) if (/director|officer/i.test(rel) && !O.has(ac)) O.set(ac, cik);
    const soma = new Map(); for (const [ac, cod, q1, p] of le('NONDERIV_TRANS.tsv', ['ACCESSION_NUMBER', 'TRANS_CODE', 'TRANS_SHARES', 'TRANS_PRICEPERSHARE'])) if (cod === 'P' && S.has(ac) && O.has(ac)) soma.set(ac, (soma.get(ac) || 0) + (+q1 || 0) * (+p || 0));
    let n = 0; for (const [ac, usd] of soma) { const [d, t] = S.get(ac); if (usd >= 25e3 && usd < 5e9 && d && tem.has(t)) { out.push({ t, d, quem: O.get(ac), usd }); n++; } } console.log('diretores', a + 'q' + q, n); fs.unlinkSync(arq);
  } catch (e) { falhas.push(a + 'q' + q + ' ' + e.message.slice(0, 80)); } }
  if (falhas.length) console.log('falhas diretores:', falhas.join(' | ')); return out;
}
/** Por trimestre: quais ações 2 fundos ou mais compraram, com mais compradores do que vendedores, e a data em que isso já era público. */
async function fundos(tem) {
  const cod = await F.codigos(), Q = new Map(), nome = (x) => { const t = cod.cus.get(x.c) || cod.nom.get(F.chave(x.nome)); return t || null; };
  for (const [id, [cik, , , , robo]] of Object.entries(F.FUNDOS)) { if (robo) continue; try {
    const x = await F.sec(`https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${cik}&type=13F-HR&count=100&output=atom`), l = [...x.matchAll(/<filing-date>([^<]+)<[\s\S]*?<filing-href>([^<]+)<[\s\S]*?<filing-type>([^<]+)/g)].filter((m) => m[3] === '13F-HR' && m[1] >= DE - 1 + '-10-01').reverse(); let an = null, n = 0;
    for (const m of l) { let g; try { g = await F.entrega(m[2].replace(/[^/]+$/, '')); } catch { an = null; continue; } await L.espera(120); const por = new Map(); for (const y of g.papeis) { const t = nome(y); if (!t || !tem.has(t)) continue; const o = por.get(t); if (o) { o.q += y.q; o.v += y.v; } else por.set(t, { ...y, c: t }); } const ag = { tri: g.tri, l: [...por.values()] };
      if (an && ag.tri > an.tri && Date.parse(ag.tri) - Date.parse(an.tri) < 100 * 864e5 && ag.l.length) { const c = F.comparar(ag.l, an.l), k = Q.get(ag.tri) || { m: new Map(), ent: [] }; Q.set(ag.tri, k); k.ent.push(m[1]); n++; for (const y of [...c.l, ...c.saiu]) { const s = y.novo || y.d >= 10 ? 1 : y.saiu || y.d <= -10 ? -1 : 0; if (!s) continue; const o = k.m.get(y.c) || [0, 0]; o[s > 0 ? 0 : 1]++; k.m.set(y.c, o); } } an = ag; }
    console.log('fundo', id, n, 'trimestres');
  } catch (e) { console.log('fundo', id, 'falhou', e.message); } }
  return [...Q].map(([tri, k]) => ({ tri, d: k.ent.sort()[Math.floor(k.ent.length * 0.8)], n: k.ent.length, l: new Set([...k.m].filter(([, [c, v]]) => c >= 2 && c > v).map(([t]) => t)) })).filter((x) => x.n >= 8).sort((a, b) => a.d.localeCompare(b.d));
}
async function main() {
  const uni = await universo(), P = new Map(); for (let i = 0; i < uni.length; i += 8) await Promise.all(uni.slice(i, i + 8).map(async (t) => { const v = await velas(t); if (v && v.size > 260) P.set(t, v); })); const spy = await velas('SPY'); console.log('ações', uni.length, 'com preço', P.size, 'SPY', spy?.size);
  if (P.size < uni.length * 0.6 || !spy) throw Error('preços incompletos'); const dir = await diretores(P), fun = await fundos(P); console.log('compras de diretores', dir.length, 'trimestres de fundos', fun.length, fun.at(-1)?.tri);
  const dias = [...spy.keys()].sort(), ix = new Map(dias.map((d, i) => [d, i])), fimMes = dias.filter((d, i) => dias[i + 1] && d.slice(0, 7) !== dias[i + 1].slice(0, 7) && d >= DE + '-02');
  const serie = {}; for (const [t, m] of P) { const a = new Float64Array(dias.length).fill(NaN), c = new Float64Array(dias.length).fill(NaN); for (const [d, [x, y]] of m) { const i = ix.get(d); if (i != null) { a[i] = x; c[i] = y; } } const s = new Float64Array(dias.length).fill(NaN); let soma = 0, n = 0; const fila = []; for (let i = 0; i < dias.length; i++) { if (a[i] > 0) { fila.push(a[i]); soma += a[i]; n++; if (n > 200) { soma -= fila[n - 201]; } if (n >= 200) s[i] = soma / 200; } } serie[t] = { a, c, s }; }
  const REG = { diretor: (x) => x.d1, diretores2: (x) => x.d2, fundos: (x) => x.f, tendencia: (x) => x.m, diretor_tendencia: (x) => x.d1 && x.m, diretores2_tendencia: (x) => x.d2 && x.m, fundos_tendencia: (x) => x.f && x.m, diretor_fundos: (x) => x.d1 && x.f, tres: (x) => x.d1 && x.f && x.m };
  const H = { 1: 21, 6: 126, 12: 252 }, R = {}; for (const k in REG) R[k] = { 1: [], 6: [], 12: [] }; const uniN = [];
  for (const d of fimMes) { const i = ix.get(d), de = mais(d, -JANELA), D = new Map(); for (const x of dir) if (x.d <= d && x.d > de) { const o = D.get(x.t) || { usd: 0, q: new Set() }; o.usd += x.usd; o.q.add(x.quem); D.set(x.t, o); } const fq = fun.filter((q) => q.d <= d).at(-1), F1 = fq && Date.parse(d) - Date.parse(fq.d) < 120 * 864e5 ? fq.l : null, linhas = [];
    for (const t in serie) { const s = serie[t]; if (!(s.c[i] >= 5) || !(s.s[i] > 0) || !(s.a[i + 1] > 0)) continue; const o = D.get(t); linhas.push({ t, d1: !!o && o.usd >= MIN_USD, d2: !!o && o.usd >= MIN_USD && o.q.size >= 2, f: !!F1?.has(t), m: s.a[i] > s.s[i], r: Object.fromEntries(Object.entries(H).map(([k, n]) => [k, s.a[i + 1 + n] > 0 ? (s.a[i + 1 + n] / s.a[i + 1] - 1) * 100 : NaN])) }); } uniN.push(linhas.length);
    for (const h in H) { const ok = linhas.filter((x) => Number.isFinite(x.r[h])); if (ok.length < 300) continue; const b = media(ok.map((x) => x.r[h])); for (const k in REG) { if (/fundos|tres/.test(k) && !F1) continue; const g = ok.filter(REG[k]); if (g.length >= 3) R[k][h].push({ d, n: g.length, e: media(g.map((x) => x.r[h])) - b }); } } }
  const sinais = {}; for (const k in R) { const r = resumo(R[k][1]); const lg = (h) => { const l = R[k][h]; return l.length < 24 ? null : { mais: L.r2(media(l.map((x) => x.e))), ganhou: Math.round((l.filter((x) => x.e > 0).length / l.length) * 100), meses: l.length }; }; sinais[k] = r && { ...r, passa: passa(r), m6: lg(6), m12: lg(12) }; }
  const out = { versao: 1727, gerado_em: new Date().toISOString(), fonte: 'SEC (Formulários 4 e 13F) e Yahoo Finance', de: fimMes[0], ate: fimMes.at(-1), acoes: L.r0(media(uniN)), regra: { janela: JANELA, minimo: MIN_USD, cap: MIN_CAP }, sinais }; console.log(JSON.stringify(out, null, 1));
  if (!sinais.diretor || !sinais.fundos || !sinais.tendencia) throw Error('teste incompleto'); fs.writeFileSync(SAIDA, JSON.stringify(out) + '\n'); console.log('Gravado');
}
module.exports = { resumo, passa, tsv, dataSec };
if (require.main === module) main().catch((e) => { console.error('Falha no teste:', e); process.exitCode = 1; });
