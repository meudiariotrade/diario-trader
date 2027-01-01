'use strict';
/* v1839 — Quanto cada ação costuma andar quando o dólar ou uma commodity anda, com a bolsa parada.
 * Regressão semanal de 5 anos (fechamento de sexta): retorno da ação = a + b·(índice) + c·(força). O que vale é c.
 * Só entra com |t| ≥ 3,5 (são muitas contas ao mesmo tempo; erro-padrão que aceita semanas mais agitadas) E com o mesmo sinal e |t| ≥ 1,5
 * em cada metade do período. Reprovou, não aparece: não baixe o corte para encher a tela. Mede preço da ação, não lucro. */
const fs = require('node:fs'), path = require('node:path'), PUB = path.join(__dirname, '../dados-publicos'), ler = (f) => JSON.parse(fs.readFileSync(path.join(PUB, f), 'utf8'));
const REGRA = Object.freeze({ t: 3.5, tMetade: 1.5, minSemanas: 180, minEfeito: 0.15 });
/* Cada força só é medida onde há motivo econômico, decidido antes de ver o resultado: soja contra loja de roupa dá ligação por acaso. Dólar e petróleo mexem com custo ou receita de qualquer setor. */
const METAL = /mineração|siderurg|^materiais$/i, AGRO = /consumo básico|indústria de base|distribui/i, ONDE = { MINERIO: METAL, OURO: METAL, COBRE: METAL, SOJA: AGRO, MILHO: AGRO, ACUCAR: AGRO, BOI: AGRO, GAS: /energia|petróleo|indústria de base|gás/i };
const cabe = (id, setor) => !ONDE[id] || ONDE[id].test(setor || '');
const FORCAS = { BR: [['USDBRL', 'dólar', 'BRL=X'], ['BRENT', 'petróleo Brent', 'BZ=F'], ['MINERIO', 'minério de ferro', 'TIO=F'], ['OURO', 'ouro', 'GC=F'], ['COBRE', 'cobre', 'HG=F'], ['SOJA', 'soja', 'ZS=F'], ['MILHO', 'milho', 'ZC=F'], ['ACUCAR', 'açúcar', 'SB=F'], ['BOI', 'boi gordo', 'LE=F']],
  US: [['DXY', 'dólar no mundo (DXY)', 'DX-Y.NYB'], ['BRENT', 'petróleo Brent', 'BZ=F'], ['GAS', 'gás natural', 'NG=F'], ['OURO', 'ouro', 'GC=F'], ['COBRE', 'cobre', 'HG=F']] };
/** Mínimos quadrados com constante e duas variáveis. Devolve o coeficiente e o t da segunda, com erro-padrão robusto (White, HC1). */
function regressao(y, m, x) {
  const L = []; for (let i = 0; i < y.length; i++) if ([y[i], m[i], x[i]].every((v) => v != null && Number.isFinite(v))) L.push([y[i], m[i], x[i]]);
  const n = L.length; if (n < 30) return null; const med = (k) => L.reduce((s, l) => s + l[k], 0) / n, [my, mm, mx] = [0, 1, 2].map(med);
  let smm = 0, sxx = 0, smx = 0, smy = 0, sxy = 0; for (const l of L) { const a = l[1] - mm, b = l[2] - mx, c = l[0] - my; smm += a * a; sxx += b * b; smx += a * b; smy += a * c; sxy += b * c; }
  const det = smm * sxx - smx * smx; if (!(det > 1e-18)) return null; const bm = (sxx * smy - smx * sxy) / det, bx = (smm * sxy - smx * smy) / det;
  let v = 0; for (const l of L) { const a = l[1] - mm, b = l[2] - mx, e = l[0] - my - bm * a - bx * b, h = (smm * b - smx * a) / det; v += h * h * e * e; } const ep = Math.sqrt(v * n / (n - 3)); return { b: bx, t: ep > 0 ? bx / ep : 0, n };
}
function medir(y, m, x, R = REGRA) {
  const g = regressao(y, m, x); if (!g || g.n < R.minSemanas || Math.abs(g.t) < R.t || Math.abs(g.b) < R.minEfeito) return null; const k = y.length >> 1, a = regressao(y.slice(0, k), m.slice(0, k), x.slice(0, k)), b = regressao(y.slice(k), m.slice(k), x.slice(k));
  if (!a || !b || Math.sign(a.b) !== Math.sign(g.b) || Math.sign(b.b) !== Math.sign(g.b) || Math.abs(a.t) < R.tMetade || Math.abs(b.t) < R.tMetade) return null; return { b: Math.round(g.b * 1000) / 1000, t: Math.round(g.t * 10) / 10, n: g.n };
}
/** Sextas-feiras do período e o último preço conhecido até cada uma (no máximo 6 dias antes). */
function sextas(mapa, fim, semanas = 261) { const o = []; let d = Date.parse(fim + 'T12:00:00Z'); while (new Date(d).getUTCDay() !== 5) d -= 864e5; for (let i = semanas - 1; i >= 0; i--) { const s = d - i * 7 * 864e5; let p = null; for (let k = 0; k < 6 && p == null; k++) p = mapa.get(new Date(s - k * 864e5).toISOString().slice(0, 10)) ?? null; o.push(p); } return o; }
const ret = (v) => v.slice(1).map((x, i) => (x > 0 && v[i] > 0 ? Math.log(x / v[i]) : null));
const pausa = (ms) => new Promise((f) => setTimeout(f, ms));
async function fecha(sym) { for (let i = 0; i < 4; i++) { try { const r = await fetch(`https://query${1 + (i % 2)}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=5y&interval=1d&events=div,splits`, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20000) }); if (r.status === 404) return null; if (r.ok) { const j = (await r.json()).chart?.result?.[0], c = j?.indicators?.adjclose?.[0]?.adjclose || j?.indicators?.quote?.[0]?.close || [], z = j?.meta?.gmtoffset || 0, m = new Map(); (j?.timestamp || []).forEach((t, k) => { if (c[k] > 0) m.set(new Date((t + z) * 1000).toISOString().slice(0, 10), c[k]); }); return m.size > 300 ? m : null; } } catch {} await pausa(800 * (i + 1)); } return null; }
async function varios(l, f) { const o = {}; let i = 0; await Promise.all(Array.from({ length: 6 }, async () => { while (i < l.length) { const x = l[i++], m = await f(x); if (m) o[x] = m; await pausa(120); } })); return o; }
async function main() {
  const br = ler('fundamentos-complemento-br.json').rows.filter((x) => /^[A-Z]{4}\d{1,2}$/.test(x.ticker) && x.liquidez_diaria_brl >= 5e6).sort((a, b) => b.liquidez_diaria_brl - a.liquidez_diaria_brl).slice(0, 170).map((x) => x.ticker), us = Object.entries(ler('teia-ativos.json').ativos).filter(([, v]) => v.b === 'US').map(([k]) => k);
  const ativos = {}, resumo = {}, setor = Object.fromEntries(Object.entries(ler('teia-ativos.json').ativos).map(([k, v]) => [k, v.s]));
  for (const [mk, idx, lista, sym] of [['BR', '^BVSP', br, (t) => t + '.SA'], ['US', '^GSPC', us, (t) => t.replace('.', '-')]]) {
    const ib = await fecha(idx); if (!ib) throw new Error('sem ' + idx); const fim = [...ib.keys()].sort().at(-1), m = ret(sextas(ib, fim)), F = []; for (const [id, , s] of FORCAS[mk]) { const x = await fecha(s); if (x) F.push([id, ret(sextas(x, fim))]); else console.log('sem', id); }
    if (F.length < FORCAS[mk].length - 2) throw new Error('faltam forças demais em ' + mk); const P = await varios(lista, (t) => fecha(sym(t))); let com = 0;
    for (const [t, mp] of Object.entries(P)) { const y = ret(sextas(mp, fim)), l = F.filter(([id]) => cabe(id, setor[t])).map(([id, x]) => { const r = medir(y, m, x); return r && [id, r.b, r.t, r.n]; }).filter(Boolean).sort((a, b) => Math.abs(b[2]) - Math.abs(a[2])).slice(0, 3); ativos[t] = l; if (l.length) com++; }
    resumo[mk] = { ate: fim, medidas: Object.keys(P).length, com_ligacao: com, contas: Object.keys(P).reduce((n, t) => n + F.filter(([id]) => cabe(id, setor[t])).length, 0) }; console.log(mk, resumo[mk]); if (Object.keys(P).length < lista.length * 0.7) throw new Error('poucas ações em ' + mk);
  }
  for (const t of ['PETR4', 'PRIO3', 'VALE3', 'SUZB3', 'KLBN11', 'EMBJ3', 'WEGE3', 'JBSS3', 'SLCE3', 'GGBR4', 'XOM', 'NEM', 'FCX']) console.log(t, JSON.stringify(ativos[t] || null));
  fs.writeFileSync(path.join(PUB, 'sensibilidade-ativos.json'), JSON.stringify({ versao: 1839, gerado_em: new Date().toISOString(), fonte: 'Yahoo Finance, 5 anos, fechamento semanal', regra: REGRA, resumo, forcas: Object.fromEntries(Object.entries(FORCAS).map(([k, l]) => [k, Object.fromEntries(l.map((x) => [x[0], x[1]]))])), ativos }) + '\n');
}
module.exports = { REGRA, FORCAS, regressao, medir, sextas, ret, cabe };
if (require.main === module) main().catch((e) => { console.error('Falha:', e.message); process.exit(1); });
