/* v1816 — Velas diárias do WIN e do WDO para o Placar do Jornal do Pregão.
 * O plano do Jornal (viés, gatilhos e níveis) vem da função "mesa" do Supabase e só existe no aparelho que o abriu:
 * o servidor não tem cópia e o dono proibiu carga nova no Supabase. Por isso o aparelho guarda as previsões que
 * mostrou e o servidor guarda só o que o mercado fez: uma vela por pregão e por contrato, gravada UMA vez no D1
 * (HISTORICO), nunca no KV e nunca refeita.
 * Fonte: TradingView (BMFBOVESPA:WIN1! e WDO1!, contrato contínuo), a mesma da sessão que calcula os níveis do Jornal.
 * Quando: dias de pregão, das 18h40 às 19h40 de Brasília, em minutos múltiplos de 10 (7 tentativas; para na 1ª que gravar).
 * A vela só entra se o horário do último negócio for do próprio dia e se não repetir a vela do pregão anterior
 * (no modo atrasado o TradingView manda a hora da leitura, então a repetição é a prova de dado velho).
 * Rota pública: GET /v1/placar-jornal → as velas dos últimos 120 pregões (cache de 30 min na borda). */
import '../../src/shared/sessoes-mercado.js';
import '../../src/shared/placar-jornal-v1816.js';

export const VERSAO = 1816;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36';
const SIMBOLOS = Object.freeze({ win: 'BMFBOVESPA:WIN1!', wdo: 'BMFBOVESPA:WDO1!' });
const COLS = ['open', 'high', 'low', 'close', 'update_time'];
const PJ = () => globalThis.DiarioPlacarJornal;

/** Rodada devida: pregão da B3, 18h40–19h40 de Brasília, minuto múltiplo de 10. */
export function placarVelasDevida(ms) {
  const b = PJ().brasilia(ms);
  return b.min >= 1120 && b.min <= 1180 && b.min % 10 === 0 && PJ().ehPregao(b.dia);
}

const TAB = 'CREATE TABLE IF NOT EXISTS placar_velas_v1816 (dia TEXT NOT NULL, ativo TEXT NOT NULL, o REAL NOT NULL, h REAL NOT NULL, l REAL NOT NULL, c REAL NOT NULL, simbolo TEXT NOT NULL, fonte TEXT NOT NULL, negocio_em TEXT, gravado_em INTEGER NOT NULL, PRIMARY KEY (dia, ativo))';
let pronto = null;
async function prepara(db) { if (pronto === db) return; await db.prepare(TAB).run(); pronto = db; }

/** Linha do scanner → vela do dia, ou o motivo de não servir. */
export function velaDoScanner(row, dia) {
  const d = Array.isArray(row?.d) ? row.d : [];
  const g = (k) => { const v = d[COLS.indexOf(k)]; return typeof v === 'number' && Number.isFinite(v) ? v : null; };
  const a = /WIN/.test(String(row?.s || '')) ? 'win' : /WDO/.test(String(row?.s || '')) ? 'wdo' : '';
  if (!a) return { erro: 'simbolo' };
  const ts = g('update_time');
  if (!ts) return { erro: 'sem_horario', a };
  const diaNegocio = PJ().brasilia(ts * 1000).dia;
  if (diaNegocio !== dia) return { erro: 'dia_' + diaNegocio, a };
  const v = { d: dia, a, o: g('open'), h: g('high'), l: g('low'), c: g('close'), negocio_em: new Date(ts * 1000).toISOString() };
  return PJ().velaValida(v) ? v : { erro: 'vela_incoerente', a };
}

/** Rodada do cron: grava a vela do dia de cada contrato que ainda não tem. */
export async function cronPlacarVelas(ms, env, deps = {}) {
  const db = env?.HISTORICO; if (!db?.prepare) return { status: 'sem_d1' };
  const fetcher = deps.fetchFn || fetch, dia = PJ().brasilia(ms).dia;
  await prepara(db);
  const tem = new Set(((await db.prepare('SELECT ativo FROM placar_velas_v1816 WHERE dia = ?1').bind(dia).all())?.results || []).map((x) => x.ativo));
  const faltam = Object.keys(SIMBOLOS).filter((a) => !tem.has(a));
  if (!faltam.length) return { status: 'ja_gravado', dia };
  let dados;
  try {
    const r = await fetcher('https://scanner.tradingview.com/global/scan', {
      method: 'POST', signal: AbortSignal.timeout(10000),
      headers: { 'Content-Type': 'application/json', 'User-Agent': UA, Origin: 'https://www.tradingview.com', Referer: 'https://www.tradingview.com/' },
      body: JSON.stringify({ symbols: { tickers: faltam.map((a) => SIMBOLOS[a]), query: { types: [] } }, columns: COLS }),
    });
    if (!r.ok) return { status: 'fonte_' + r.status, dia };
    dados = await r.json();
  } catch (e) { return { status: 'fonte_fora', dia, erro: String(e?.message || e).slice(0, 80) }; }
  const gravadas = [], recusadas = [];
  for (const row of Array.isArray(dados?.data) ? dados.data : []) {
    const v = velaDoScanner(row, dia);
    if (v.erro) { recusadas.push((v.a || '?') + ':' + v.erro); continue; }
    if (!faltam.includes(v.a)) continue;
    const ant = await db.prepare('SELECT o, h, l, c FROM placar_velas_v1816 WHERE ativo = ?1 AND dia < ?2 ORDER BY dia DESC LIMIT 1').bind(v.a, dia).first();
    if (ant && ant.o === v.o && ant.h === v.h && ant.l === v.l && ant.c === v.c) { recusadas.push(v.a + ':repetida'); continue; }
    const ok = await db.prepare('INSERT OR IGNORE INTO placar_velas_v1816 (dia, ativo, o, h, l, c, simbolo, fonte, negocio_em, gravado_em) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)')
      .bind(dia, v.a, v.o, v.h, v.l, v.c, SIMBOLOS[v.a], 'TradingView', v.negocio_em, ms).run();
    if (ok?.meta?.changes) gravadas.push(v.a);
  }
  return { status: gravadas.length ? 'gravado' : 'nada', dia, gravadas, recusadas };
}

/** GET /v1/placar-jornal — velas gravadas (dado público, igual para todos). */
export async function rotaPlacarJornal(req, env, E, deps = {}) {
  if (req.method === 'OPTIONS') return E({ ok: true }, req, env);
  const db = env?.HISTORICO, cache = deps.cache === undefined ? globalThis.caches?.default : deps.cache;
  const u = new URL(req.url), k = new Request(u.origin + '/v1/placar-jornal?v=' + VERSAO);
  if (cache) { const r = await cache.match(k).catch(() => null); if (r) return E(await r.json(), req, env, 200, 'public, max-age=1800'); }
  try {
    if (!db?.prepare) return E({ erro: 'sem_d1' }, req, env, 503, 'no-store');
    await prepara(db);
    const L = (await db.prepare('SELECT dia, ativo, o, h, l, c, negocio_em FROM placar_velas_v1816 ORDER BY dia DESC, ativo LIMIT 240').all())?.results || [];
    const o = {
      versao: VERSAO, regras: PJ().REGRAS_VERSAO, fonte: 'TradingView (WIN1! e WDO1!, contrato contínuo), vela gravada uma vez depois do fechamento',
      velas: L.map((x) => ({ d: x.dia, a: x.ativo, o: x.o, h: x.h, l: x.l, c: x.c, em: x.negocio_em })),
    };
    if (cache) await cache.put(k, new Response(JSON.stringify(o), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=1800' } })).catch(() => {});
    return E(o, req, env, 200, 'public, max-age=1800');
  } catch (e) { return E({ erro: 'fora', detalhe: String(e?.message || e).slice(0, 80) }, req, env, 502, 'no-store'); }
}
