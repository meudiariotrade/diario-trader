/**
 * v1473 — Datas oficiais e decisões de juros para a Biblioteca histórica do Terminal (abas Copom/Fed/payroll
 * e Ciclos da Selic). Antes a Selic vinha do Banco Central passando pelo Supabase e falhava; as datas do Copom,
 * do Fed e do payroll eram listas fixas dentro do app (com uma data errada e reuniões faltando).
 *
 * Fontes (só oficiais; nada estimado):
 *  - Decisões do Copom que mudaram a Selic: decisoesCopomOficiais() (histórico do Copom no site do BC, completo
 *    de 2014 em diante) + feed oficial de comunicados do Copom para as reuniões mais novas que a lista.
 *  - Calendário do Copom e do FOMC: as listas oficiais únicas do worker (juros.mjs e juros-decisoes-v1456.mjs),
 *    mais as reuniões de 2023 a 2025 que já estavam no app.
 *  - Payroll: datas de divulgação do Employment Situation conferidas no arquivo oficial do BLS.
 *
 * Rota pública GET /v1/biblioteca-eventos. Nada vai para o Supabase. Cache de 6 h na borda.
 */
import { COPOM } from './juros.mjs';
import { FOMC_DATAS, FEED_COPOM, lerTituloCopom } from './juros-decisoes-v1456.mjs';
import { decisoesCopomOficiais } from './copom-decisoes-v1457.mjs';
import { buscarCandles } from './candles.mjs';

export const VERSAO_BIBLIOTECA_EVENTOS = 1473;
const UA = 'Mozilla/5.0 (compatible; diario-trader/1.0)';
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/* Dia do anúncio (Copom sai depois do fechamento da B3; FOMC às 15h/16h de Brasília). */
const COPOM_2023_2025 = Object.freeze([
  '2023-02-01', '2023-03-22', '2023-05-03', '2023-06-21', '2023-08-02', '2023-09-20', '2023-11-01', '2023-12-13',
  '2024-01-31', '2024-03-20', '2024-05-08', '2024-06-19', '2024-07-31', '2024-09-18', '2024-11-06', '2024-12-11',
  '2025-01-29', '2025-03-19', '2025-05-07', '2025-06-18', '2025-07-30', '2025-09-17', '2025-11-05', '2025-12-10',
]);
const FOMC_2023_2025 = Object.freeze([
  '2023-02-01', '2023-03-22', '2023-05-03', '2023-06-14', '2023-07-26', '2023-09-20', '2023-11-01', '2023-12-13',
  '2024-01-31', '2024-03-20', '2024-05-01', '2024-06-12', '2024-07-31', '2024-09-18', '2024-11-07', '2024-12-18',
  '2025-01-29', '2025-03-19', '2025-05-07', '2025-06-18', '2025-07-30', '2025-09-17', '2025-10-29', '2025-12-10',
]);

/* Payroll: datas em que o BLS divulgou o Employment Situation. A regra "primeira sexta do mês" vale na maioria
 * dos meses; as exceções abaixo foram conferidas no arquivo oficial do BLS (bls.gov/bls/news-release/empsit.htm).
 * troca: data da regra → data real; sem: data da regra em que não houve divulgação. */
/* Payroll: a divulgação é a 3ª sexta depois da semana de referência (a que contém o dia 12 do mês anterior).
   Conferido contra o arquivo do BLS (empsit.htm) de 2016 a dez/2026: a regra acerta todos os meses
   fora dos ajustes abaixo. Janeiro que cairia de 1 a 3 vai para a sexta seguinte; 3 ou 4 de julho
   (feriado) vai para a quinta anterior. As trocas e o mês sem divulgação são da paralisação do
   governo dos EUA em out/2025–fev/2026. */
export const PAYROLL_EXCECOES = Object.freeze({
  troca: Object.freeze({ '2025-11-07': '2025-11-20', '2025-12-05': '2025-12-16', '2026-02-06': '2026-02-11' }),
  sem: Object.freeze(['2025-10-03']),
});

const iso = (t) => new Date(t).toISOString().slice(0, 10);
/** Data da regra para o mês de divulgação (mes 0–11). */
export function payrollRegra(ano, mes) {
  const ref = new Date(Date.UTC(ano, mes - 1, 12));
  const d = new Date(ref);
  d.setUTCDate(ref.getUTCDate() + (6 - ref.getUTCDay()) + 20);
  const m = d.getUTCMonth(), dia = d.getUTCDate();
  if (m === 0 && dia <= 3) d.setUTCDate(dia + 7);
  else if (m === 6 && (dia === 3 || dia === 4)) d.setUTCDate(dia - 1);
  return iso(d);
}

/** Datas de divulgação do payroll de 2016 até o fim do ano pedido, com as exceções oficiais aplicadas. */
export function datasPayrollOficiais(ateAno = new Date().getUTCFullYear() + 1) {
  const sem = new Set(PAYROLL_EXCECOES.sem), out = [];
  for (let a = 2016; a <= ateAno; a++) for (let m = 0; m < 12; m++) {
    const d = payrollRegra(a, m);
    if (sem.has(d)) continue;
    out.push(PAYROLL_EXCECOES.troca[d] || d);
  }
  return [...new Set(out)].sort();
}

/** Reuniões já anunciadas até agora. O Copom e o FOMC anunciam à tarde/noite: o dia só conta depois das 22h30 UTC. */
export function reunioesPassadas(agora = Date.now()) {
  const ok = (d, hUTC) => ISO.test(d) && Date.parse(`${d}T${hUTC}:00Z`) <= agora;
  const copom = [...new Set([...COPOM_2023_2025, ...COPOM.map((r) => r[1])])].filter((d) => ok(d, '22:30')).sort();
  const fomc = [...new Set([...FOMC_2023_2025, ...FOMC_DATAS])].filter((d) => ok(d, '19:00')).sort();
  const payroll = datasPayrollOficiais().filter((d) => ok(d, '13:30'));
  return { copom, fomc, payroll };
}

/** Todas as decisões do feed oficial do Copom (o leitor da v1456 devolve só a última). */
export function lerTodasCopom(xml) {
  const out = [];
  for (const e of String(xml || '').split(/<entry[\s>]/i).slice(1)) {
    const titulo = (/<title[^>]*>([\s\S]*?)<\/title>/i.exec(e) || [])[1];
    const upd = (/<updated>([^<]+)<\/updated>/i.exec(e) || [])[1] || (/<published>([^<]+)<\/published>/i.exec(e) || [])[1] || '';
    const dec = lerTituloCopom(titulo);
    if (dec && ISO.test(upd.slice(0, 10))) out.push({ ...dec, data: upd.slice(0, 10) });
  }
  return out.sort((a, b) => a.data.localeCompare(b.data));
}

/**
 * Junta o histórico oficial (decisões que mudaram a Selic) com as decisões do feed mais novas que ele.
 * Manutenções não entram (não mudam a taxa), mas a data da última reunião lida fica registrada.
 */
export function juntarSelic(hist, feed) {
  const base = hist.map((x) => ({ d: x.d, de: x.de, para: x.para, fonte: 'historico' }));
  const ult = base[base.length - 1];
  let nivel = ult ? ult.para : null, desde = ult ? ult.d : null;
  for (const f of feed || []) {
    if (!ult || f.data <= ult.d || !Number.isFinite(f.taxa)) continue;
    if (f.taxa !== nivel) { base.push({ d: f.data, de: nivel, para: f.taxa, fonte: 'comunicado' }); nivel = f.taxa; }
    desde = f.data;
  }
  return { decisoes: base, atual: nivel, conferidoAte: desde };
}

export async function montarBiblioteca(env, fetcher = fetch, agora = Date.now()) {
  const avisos = [];
  let feed = [];
  try {
    const r = await fetcher(FEED_COPOM, { headers: { Accept: 'application/atom+xml, application/xml, text/xml', 'User-Agent': UA }, signal: AbortSignal.timeout(10000) });
    feed = r && r.ok ? lerTodasCopom(await r.text()) : [];
    if (!feed.length) avisos.push('Feed oficial do Copom sem resposta agora: decisões depois da lista histórica podem faltar.');
  } catch { avisos.push('Feed oficial do Copom sem resposta agora: decisões depois da lista histórica podem faltar.'); }
  const sel = juntarSelic(decisoesCopomOficiais(), feed);
  const reun = reunioesPassadas(agora);
  const ultReuniao = reun.copom[reun.copom.length - 1] || null;
  if (ultReuniao && sel.conferidoAte && sel.conferidoAte < ultReuniao) {
    avisos.push(`A decisão do Copom de ${ultReuniao.split('-').reverse().join('/')} ainda não foi lida da fonte oficial.`);
  }
  let selicApp = null;
  try { selicApp = (await env?.NEWS_CACHE?.get('diario:juros:v1', 'json'))?.selic || null; } catch { selicApp = null; }
  const vApp = Number(selicApp?.v);
  if (Number.isFinite(vApp) && vApp > 0 && sel.atual != null && Math.abs(vApp - sel.atual) > 0.001) {
    avisos.push(`A Selic de hoje (${String(vApp).replace('.', ',')}%) difere da última decisão registrada (${String(sel.atual).replace('.', ',')}%): falta alguma decisão recente.`);
  }
  return {
    versao: VERSAO_BIBLIOTECA_EVENTOS, hoje: iso(agora - 3 * 3600e3), geradoEm: new Date(agora).toISOString(),
    selic: {
      decisoes: sel.decisoes, atual: sel.atual, conferidoAte: sel.conferidoAte, completaDesde: '2014-01-01',
      fonte: 'Banco Central do Brasil: histórico das decisões do Copom e comunicados oficiais',
    },
    eventos: {
      copom: { datas: reun.copom, fonte: 'Calendário oficial do Copom (Banco Central)' },
      fomc: { datas: reun.fomc, fonte: 'Calendário oficial do FOMC (Federal Reserve)' },
      payroll: { datas: reun.payroll.filter((d) => d >= '2016-01-01'), fonte: 'Datas de divulgação do Employment Situation (BLS)' },
    },
    avisos,
  };
}

/** GET /v1/biblioteca-eventos — 6 h na borda (as decisões só mudam em dia de reunião). */
export async function bibliotecaEventosRotaV1473(req, env, E, fetcher = fetch, agora = Date.now()) {
  const cache = globalThis.caches?.default;
  const bloco = Math.floor(agora / (6 * 3600e3));
  const ck = new Request(new URL(req.url).origin + '/v1/biblioteca-eventos?v=' + VERSAO_BIBLIOTECA_EVENTOS + '&b=' + bloco);
  if (cache) {
    const hit = await cache.match(ck).catch(() => null);
    if (hit) return E(await hit.json(), req, env, 200, 'public, max-age=1800');
  }
  const body = await montarBiblioteca(env, fetcher, agora);
  if (cache) await cache.put(ck, new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=21600' } })).catch(() => {});
  return E(body, req, env, 200, 'public, max-age=1800');
}

/* v1473: 1 ano de velas de 1 h (intervalo=60m1a). O código de candles da produção (snapshot v894) não conhece
   esse intervalo e devolvia 400; a volatilidade por horário e o estudo de reação da ficha do ativo dependem dele.
   Usa o mesmo leitor de candles.mjs, com cache de borda de 1 h. */
export async function velasHoraRotaV1473(req, env, E, fetcher = fetch, agora = Date.now()) {
  const u = new URL(req.url);
  /* v1527: a mesma rota atende '1d5a' (5 anos diários); qualquer outro valor continua '60m1a'. */
  const reqIv = u.searchParams.get('intervalo');
  const iv = ['1d20a', '1d10a', '1w20a', '1d5a'].includes(reqIv) ? reqIv : '60m1a';
  const p = { ativo: String(u.searchParams.get('ativo') || '').slice(0, 20), sub: String(u.searchParams.get('sub') || '').slice(0, 12), intervalo: iv };
  const cache = globalThis.caches?.default;
  const ck = new Request(`${u.origin}/v1/candles?ativo=${encodeURIComponent(p.ativo.toUpperCase())}&sub=${encodeURIComponent(p.sub.toUpperCase())}&intervalo=${iv}&h=${Math.floor(agora / 3600e3)}`);
  if (cache) {
    const hit = await cache.match(ck).catch(() => null);
    if (hit) return E(await hit.json(), req, env, 200, 'public, max-age=1800');
  }
  try {
    const r = await buscarCandles(p, fetcher, agora / 1000);
    if (r.status === 200 && cache) await cache.put(ck, new Response(JSON.stringify(r.body), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' } })).catch(() => {});
    return E(r.body, req, env, r.status, r.status === 200 ? 'public, max-age=1800' : 'no-store');
  } catch (e) {
    return E({ error: String(e?.message || e).slice(0, 160) }, req, env, 502, 'no-store');
  }
}
