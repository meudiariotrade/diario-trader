#!/usr/bin/env node
/* v1707 — Séries econômicas dos EUA desde 1990 para o painel EUA do Terminal (dados-publicos/macro-eua-90.json).
 * A lista de séries é o catálogo da tela (src/shared/painel-eua-v1707.js). Fontes públicas, sem chave e sem Supabase:
 *  - FRED (St. Louis Fed): BLS, BEA, Census, Tesouro e Fed.
 *  - BEA, tabela 2.4.4U: preço de cada item do PCE, para contar quantos itens do núcleo sobem mais de 3% em 12 meses.
 *  - Shiller (Yale) pelo DataHub: lucro de 12 meses por ação do S&P 500. Yahoo: fechamento do S&P 500.
 *  - Federal Reserve: comunicados, atas e projeções (título e link).
 * Série diária ou semanal vale o último dia do mês, para bater com o resto do app; pedidos de seguro e gasolina são a média do mês. Fonte que falhar mantém o que já estava no arquivo. */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const P = createRequire(import.meta.url)('../src/shared/painel-eua-v1707.js');
const OUT = path.resolve('dados-publicos/macro-eua-90.json');
const UA = { 'User-Agent': 'DiarioTrader/1551', Accept: '*/*' };
const n6 = (v) => (Number.isFinite(v) ? Number(v.toPrecision(7)) : null);

/** [[AAAA-MM-DD, valor]] → { i: posição do 1º mês, s: valores por mês, u: último dia, dia: 1 se vale o último dia do mês }. */
const MEDIA = new Set(['ICSA', 'CCSA', 'GASREGW']);
export { MEDIA };
export function mensal(pts, modo = 'media') {
  const m = new Map();
  for (const [d, v] of pts || []) { if (!Number.isFinite(v)) continue; const i = P.idxDe(d); if (i < 0) continue; const o = m.get(i) || [0, 0, 0]; o[0] += v; o[1]++; o[2] = v; m.set(i, o); }
  if (!m.size) return null;
  const ks = [...m.keys()].sort((a, b) => a - b), i = ks[0], s = [];
  for (let k = i; k <= ks[ks.length - 1]; k++) { const o = m.get(k); s.push(o ? n6(modo === 'fim' ? o[2] : o[0] / o[1]) : null); }
  const u = pts[pts.length - 1];
  const dia = modo === 'fim' && [...m.values()].some((o) => o[1] > 1);
  return { i, s, u: u[0], ...(dia ? { dia: 1 } : {}) };
}
const junta = (a, b, f) => { const n = Math.max(a.i + a.s.length, b.i + b.s.length), s = []; let i0 = -1; for (let i = 0; i < n; i++) { const x = a.s[i - a.i], y = b.s[i - b.i], v = x != null && y != null ? f(x, y) : null; if (v != null && i0 < 0) i0 = i; if (i0 >= 0) s.push(n6(v)); } while (s.length && s[s.length - 1] == null) s.pop(); return i0 < 0 ? null : { i: i0, s }; };

/** Séries que o FRED não tem prontas. Só combinam números oficiais. */
export function montadas(b) {
  const M = (id, modo) => (b[id]?.length ? mensal(b[id], modo) : null), o = {};
  const une = (nova) => (b.DFEDTAR && b[nova] ? mensal([...b.DFEDTAR.filter((x) => x[0] < b[nova][0][0]), ...b[nova]], 'fim') : null);
  o.FEDTETO = une('DFEDTARU'); o.FEDPISO = une('DFEDTARL');
  if (b.JTSJOL && b.UNEMPLOY) o.VAGASDES = junta(M('JTSJOL'), M('UNEMPLOY'), (x, y) => x / y);
  if (b.FEDFUNDS && b.PCEPILFE) o.JUROREAL = junta(M('FEDFUNDS'), { i: 0, s: P.conta(M('PCEPILFE'), 'yoy') }, (x, y) => x - y);
  if (b.A091RC1Q027SBEA && b.FGRECPT) o.JUROSREC = junta(M('A091RC1Q027SBEA'), M('FGRECPT'), (x, y) => (x / y) * 100);
  if (b.DTWEXBGS && b.TWEXBMTH) { // índice antigo do dólar levado à escala do atual pela média dos 12 meses em comum de 2006
    const a = M('DTWEXBGS', 'fim'), v = M('TWEXBMTH'); let f = 0; for (let k = 0; k < 12; k++) f += a.s[k] / v.s[a.i + k - v.i] / 12;
    o.DOLAR = { ...a, i: v.i, s: [...v.s.slice(0, a.i - v.i).map((x) => n6(x * f)), ...a.s] };
  }
  for (const k of Object.keys(o)) if (!o[k]) delete o[k];
  return o;
}

/* ---------- BEA: itens do PCE ---------- */
/** Lê uma aba de um .xlsx sem dependência: devolve linhas de células (texto ou número). */
export function abaXlsx(buf, nome) {
  let p = buf.length - 22; while (p >= 0 && buf.readUInt32LE(p) !== 0x06054b50) p--; if (p < 0) throw new Error('xlsx inválido');
  const arq = new Map(); let i = buf.readUInt32LE(p + 16); const n = buf.readUInt16LE(p + 10);
  for (let k = 0; k < n; k++) { const nl = buf.readUInt16LE(i + 28), el = buf.readUInt16LE(i + 30), cl = buf.readUInt16LE(i + 32); arq.set(buf.toString('utf8', i + 46, i + 46 + nl), [buf.readUInt16LE(i + 10), buf.readUInt32LE(i + 20), buf.readUInt32LE(i + 42)]); i += 46 + nl + el + cl; }
  const le = (f) => { const [mt, tam, off] = arq.get(f) || []; if (off == null) return ''; const ini = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28), x = buf.subarray(ini, ini + tam); return (mt === 8 ? zlib.inflateRawSync(x) : x).toString('utf8'); };
  const sem = (t) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  const folha = [...le('xl/workbook.xml').matchAll(/<sheet\b[^>]*>/g)].map((m) => m[0]).find((s) => s.includes('name="' + nome + '"')); if (!folha) throw new Error('aba ' + nome + ' não existe');
  const rid = /r:id="([^"]+)"/.exec(folha)[1], alvo = [...le('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0]).find((s) => s.includes('Id="' + rid + '"')).match(/Target="([^"]+)"/)[1].replace(/^\/?(xl\/)?/, '');
  const txt = [...le('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => sem([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join('')));
  const col = (r) => { let c = 0; for (const ch of r) { const q = ch.charCodeAt(0) - 64; if (q < 1 || q > 26) break; c = c * 26 + q; } return c - 1; };
  return [...le('xl/' + alvo).matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map((m) => { const l = []; for (const c of m[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) { const v = /<v>([\s\S]*?)<\/v>/.exec(c[3] || '')?.[1], tp = /t="(\w+)"/.exec(c[2])?.[1]; l[col(c[1])] = tp === 's' ? txt[+v] : tp === 'inlineStr' ? sem(/<t[^>]*>([\s\S]*?)<\/t>/.exec(c[3])?.[1] || '') : v == null ? null : Number(v); } return l; });
}
const recuo = (t) => t.length - t.trimStart().length;
/** Itens do núcleo no nível mais detalhado: só folhas, sem alimentos em casa, sem energia e sem as linhas "Less". */
export function itensNucleo(linhas) {
  const cab = linhas.findIndex((l) => l[0] === 'Line'), meses = linhas[cab].slice(3).map((x) => String(x).replace('M', '-'));
  const L = linhas.slice(cab + 1).filter((l) => l[1] && l[2]).map((l) => ({ t: String(l[1]), r: recuo(String(l[1])), cod: l[2], v: l.slice(3) }));
  const acha = (re) => { const i = L.findIndex((l) => re.test(l.t.trim())); if (i < 0) throw new Error('BEA mudou a tabela: ' + re); return i; };
  const ramo = (i) => { let f = i + 1; while (f < L.length && L[f].r > L[i].r) f++; return [i, f]; };
  const fora = [/^Food and beverages purchased for off-premises/, /^Gasoline and other energy goods/, /^Electricity and gas$/].map((re) => ramo(acha(re))), casa = ramo(acha(/^Housing$/)), serv = acha(/^Services$/), fim = acha(/^Final consumption expenditures of nonprofit/);
  const itens = []; let menos = null;
  for (let i = 1; i < fim; i++) {
    if (menos != null && L[i].r <= menos) menos = null;
    if (/^Less:/.test(L[i].t.trim())) { menos = L[i].r; continue; }
    if (menos != null || (L[i + 1].r > L[i].r && i + 1 < fim) || fora.some(([a, b]) => i >= a && i < b)) continue;
    itens.push({ ...L[i], servico: i > serv, moradia: i >= casa[0] && i < casa[1] });
  }
  return { meses, itens };
}
export function difusao({ meses, itens }, lim = 3) {
  const f = (q) => { const pts = []; for (let k = 12; k < meses.length; k++) { let n = 0, c = 0; for (const x of q) { const a = x.v[k], b = x.v[k - 12]; if (typeof a === 'number' && typeof b === 'number' && b > 0) { n++; if ((a / b - 1) * 100 > lim) c++; } } if (n > q.length * 0.6) pts.push([meses[k] + '-01', (c / n) * 100]); } return mensal(pts); };
  return { PCEDIF: f(itens), PCEDIFSERV: f(itens.filter((x) => x.servico && !x.moradia)), PCEDIFBENS: f(itens.filter((x) => !x.servico)), n: itens.length };
}

/* ---------- Fed ---------- */
export function comunicados(html, rss) {
  const m = new Map(), add = (u, t) => { const x = /(\d{4})(\d{2})(\d{2})/.exec(u); if (x) m.set(u, { d: `${x[1]}-${x[2]}-${x[3]}`, t, u }); };
  const F = 'https://www.federalreserve.gov';
  for (const x of String(html || '').matchAll(/href="(\/newsevents\/pressreleases\/monetary\d{8}a\.htm)"/g)) add(F + x[1], 'Comunicado da decisão de juros');
  for (const x of String(html || '').matchAll(/href="(\/monetarypolicy\/fomcminutes\d{8}\.htm)"/g)) add(F + x[1], 'Ata da reunião (data da reunião)');
  for (const x of String(html || '').matchAll(/href="(\/monetarypolicy\/fomcprojtabl\d{8}\.htm)"/g)) add(F + x[1], 'Projeções do Fed (inflação, PIB, desemprego e juros)');
  for (const x of String(rss || '').matchAll(/<title>([^<]*)<\/title>\s*<link><!\[CDATA\[([^\]]+)\]\]>/g)) if (/FOMC statement/i.test(x[1])) add(x[2], 'Comunicado da decisão de juros');
  return [...m.values()].sort((a, b) => b.d.localeCompare(a.d) || a.t.localeCompare(b.t));
}

/* ---------- coleta ---------- */
const pega = async (u, tipo = 'text', ms = 40000, h = UA) => { let e; for (let k = 0; k < 3; k++) { try { const r = await fetch(u, { headers: h, signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error('HTTP ' + r.status); return tipo === 'buf' ? Buffer.from(await r.arrayBuffer()) : tipo === 'json' ? await r.json() : await r.text(); } catch (x) { e = x; await new Promise((s) => setTimeout(s, 1500 * (k + 1))); } } throw e; };
export const csv = (t) => String(t).split(/\r?\n/).slice(1).map((l) => l.split(',')).filter((x) => /^\d{4}-\d\d-\d\d$/.test(x[0]) && x[1] && x[1] !== '.' && Number.isFinite(+x[1])).map(([d, v]) => [d, +v]);
export const shiller = (t) => String(t).split(/\r?\n/).slice(1).map((l) => l.split(',')).filter((x) => x[0] >= '1988' && +x[3] > 0).map((x) => [x[0], +x[3]]);
export async function yahooDiario(s) {
  for (const h of ['query1', 'query2']) try { const r = (await pega(`https://${h}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?period1=536457600&period2=${Math.floor(Date.now() / 1000)}&interval=1d`, 'json', 40000, { 'User-Agent': 'DiarioTrader/1452', Accept: '*/*' })).chart.result[0], c = r.indicators.quote[0].close; const p = r.timestamp.map((t, i) => [new Date(t * 1000).toISOString().slice(0, 10), c[i]]).filter((x) => x[1] > 0); if (p.length > 1000) return p; } catch {}
  throw new Error('Yahoo sem dados para ' + s);
}
export const SHILLER = 'https://raw.githubusercontent.com/datasets/s-and-p-500/main/data/data.csv';

/** Junta tudo. Série nova com menos de 90% do tamanho da guardada é recusada (resposta cortada). */
export function finaliza(ant, novas, fed, erros, agora = new Date()) {
  const series = { ...(ant.series || {}) };
  for (const [id, x] of Object.entries(novas)) { if (!x?.s?.length) continue; const v = series[id]; if (v && x.s.length < v.s.length * 0.9) { erros[id] = 'veio menor que a guardada'; continue; } series[id] = x; }
  const uso = new Set([...P.ABAS.flatMap((a) => (a.g || []).flatMap((g) => g.s.map((y) => y[1]))), ...P.VISAO.map((v) => v[2]), 'USREC']);
  for (const k of Object.keys(series)) if (!uso.has(k)) delete series[k];
  return { versao: 1707, gerado_em: agora.toISOString(), base: P.BASE + '-01', total: Object.keys(series).length, faltam: [...uso].filter((k) => !series[k]), erros, fed: fed?.length ? fed : ant.fed || [], series };
}

async function main() {
  const ant = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {}, b = {}, erros = {}, novas = {};
  const tenta = async (n, f) => { try { await f(); } catch (e) { erros[n] = String(e?.message || e).slice(0, 140); } };
  for (const id of P.idsFred()) await tenta(id, async () => { b[id] = csv(await pega(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=1988-01-01`)); });
  for (const id of Object.keys(b)) novas[id] = mensal(b[id], MEDIA.has(id) ? 'media' : 'fim');
  await tenta('montadas', () => Object.assign(novas, montadas(b)));
  await tenta('bea', async () => { const { n, ...x } = difusao(itensNucleo(abaXlsx(await pega('https://apps.bea.gov/national/Release/XLS/Underlying/Section2All_xls.xlsx', 'buf', 120000), 'U20404-M'))); if (n < 150 || n > 230) throw new Error('itens do núcleo: ' + n); Object.assign(novas, x); });
  await tenta('sp500', async () => { novas.GSPC = mensal(await yahooDiario('^GSPC'), 'fim'); });
  await tenta('shiller', async () => { novas.LPA500 = mensal(shiller(await pega(SHILLER))); });
  const pr = novas.GSPC || ant.series?.GSPC, lp = novas.LPA500 || ant.series?.LPA500; if (pr && lp) novas.PL500 = junta(pr, lp, (x, y) => x / y);
  let fed = null; await tenta('fed', async () => { fed = comunicados(await pega('https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm'), await pega('https://www.federalreserve.gov/feeds/press_monetary.xml')); });
  const out = finaliza(ant, novas, fed, erros);
  if (out.faltam.length > 12) throw new Error('Faltam séries demais: ' + out.faltam.join(', '));
  const semHora = (o) => JSON.stringify({ ...o, gerado_em: 0, erros: 0 }); if (ant.series && semHora(ant) === semHora(out)) { console.log('[macro-eua] nada mudou'); return; }
  fs.writeFileSync(OUT, JSON.stringify(out) + '\n');
  console.log(`[macro-eua] ${out.total} séries, ${out.fed.length} documentos do Fed, ${(fs.statSync(OUT).size / 1e3).toFixed(0)} KB. Faltam: ${out.faltam.join(', ') || 'nenhuma'}. Erros:`, erros);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error('[macro-eua]', e); process.exit(1); });
