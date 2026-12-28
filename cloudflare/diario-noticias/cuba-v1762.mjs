/* v1762 — CUBA: lê o arquivo que o GitHub grava no ramo dados-cuba (scripts/cuba-dados.cjs), decide os alarmes e traduz as manchetes.
 * Navios do governo: Open Waters AIS, só para o alarme. A posição NÃO sai por esta rota (a licença da AISHub não deixa republicar);
 * a tela busca os navios direto na fonte. Pizzarias do Pentágono (v1767): PizzINT, que anuncia acesso por API, a cada 20 min;
 * fora do ar, a rodada só anota desde quando e volta sozinha quando ele responder. BestTime fica de reserva, só com o segredo BESTTIME_KEY (fonte paga).
 * Roda a cada 10 min (minuto 8). Usa as tabelas da v1732 no D1. Sem Supabase. */
import { prepara, noTg } from './avioes-v1732.mjs';
import { traduzirTitulosV1448 } from './noticias-fontes-v1448.mjs';

const H = 36e5, UA = { 'User-Agent': 'DiarioTrader/1.0 (uso pessoal; +https://github.com/meudiariotrade/diario-trader)', Accept: 'application/json' };
export const ARQUIVO = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/dados-cuba/cuba.json';
/** 35 militar, 55 polícia e guarda costeira, 51 busca e salvamento. aisstream fica de fora: não publica regra de uso. */
export const NAVIOS = 'https://ais.openwaters.io/v1/vessels?bbox=19,-85,24.6,-74&type=35,51,55';
const TIPO = { 35: 'navio militar', 55: 'navio de polícia ou guarda costeira', 51: 'navio de busca e salvamento' };
export const cubaDevida = (ms) => Math.floor(ms / 6e4) % 10 === 8;

/* ---------- pizzarias do Pentágono ---------- */
export const PIZZAS = [['Extreme Pizza', '1419 S Fern St, Arlington, VA 22202, USA'], ['District Pizza Palace', '2325 S Eads St, Arlington, VA 22202, USA'], ['We, The Pizza', '2100 Crystal Dr, Arlington, VA 22202, USA'], ["Domino's Pizza", '3535 S Ball St, Arlington, VA 22202, USA'], ['Papa Johns Pizza', '1014 S Glebe Rd, Arlington, VA 22204, USA']];
/** Movimento fora do normal: aberta, com 1,5 vez o previsto e 25 pontos acima dele. Um pico só não vale: precisa de duas leituras seguidas. */
export const cheia = (x) => x.aberta && x.fresco !== false && x.previsto > 0 && x.agora >= x.previsto * 1.5 && x.agora - x.previsto >= 25;
export function lerPizza(j, nome) { const a = j?.analysis || {}; if (j?.status !== 'OK' || !a.venue_live_busyness_available || !a.venue_forecast_busyness_available && a.venue_forecasted_busyness == null) return { nome, agora: null }; return { nome, agora: +a.venue_live_busyness, previsto: +a.venue_forecasted_busyness, aberta: j.venue_info?.venue_open !== 'Closed' }; }
export const PIZZINT = 'https://www.pizzint.watch/api/dashboard-data';
/** PizzINT (v1767): percentage_of_usual 100 = o normal da hora. O "costume" sai dele; sem base, fica vazio. Lista parada (stale) não vale como leitura. */
export function lerPizzint(j) {
  if (!j?.success || !Array.isArray(j.data) || !j.data.length) throw new Error('formato');
  const l = j.data.slice(0, 20).map((x) => { const agora = !x.no_live_signal && Number.isFinite(+x.current_popularity) && x.current_popularity !== null ? +x.current_popularity : null, pct = +x.percentage_of_usual > 0 ? +x.percentage_of_usual : null; return { nome: String(x.name || '').slice(0, 40), agora, previsto: agora != null && pct ? Math.round((agora * 100) / pct) : null, aberta: !x.is_closed_now, fresco: x.data_freshness !== 'stale' }; }).filter((x) => x.nome);
  if (!l.length) throw new Error('formato'); if (l.every((x) => !x.fresco)) throw new Error('dados parados'); return l;
}
export const horaPizzint = (ms) => Math.floor(ms / 6e4) % 20 === 8;
/** De 11 h à meia-noite em Washington, uma vez por hora: cada casa lida custa um crédito. */
export function horaPizza(ms) { const h = +new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(ms); return h >= 11 && Math.floor(ms / 6e4) % 60 === 8; }

/* ---------- sinais e alarmes ---------- */
const GRAVES = ['ataque', 'novo', 'tropas'], AVISA = [...GRAVES, 'resposta', 'acordo', 'apagao', 'vitimas'];
/** O que a TENSAO acende em Cuba. */
export function sinaisCuba(d, ms) {
  const o = {}; if (!d) return o; const vale = (k, h) => ms - (d.fontes?.[k] || 0) < h * H, g = (d.assuntos || []).filter((x) => GRAVES.includes(x.k)).sort((a, b) => b.v - a.v)[0], n = d.internet, q = Math.min(n?.ping?.pct ?? 100, n?.bgp?.pct ?? 100);
  if (vale('noticias', 2) && g?.v >= 4) o.noticias = `${g.nome}: ${g.v} veículos em 24 h`; if (vale('internet', 2) && q <= 75) o.internet = `Internet de Cuba em ${q}% do normal`; return o;
}
/** ids: {prefixo: último envio}; vistos: {mmsi: última vez}; primeira: a primeira leitura de navios só aprende quem já está lá. */
export function alarmesCuba({ d, navios = null, vistos = {}, pizzas = null, antesPizza = [] }, ids, ms) {
  const o = [], livre = (p, h) => !(ids[p] > ms - h * H), poe = (p, h, nivel, titulo, corpo, rodape) => { if (livre(p, h)) o.push({ id: p + '@' + Math.floor(ms / 6e4), zona: 'cuba', nivel, titulo, corpo, avioes: [], rodape }); }, vale = (k) => d && ms - (d.fontes?.[k] || 0) < 45 * 6e4;
  if (vale('noticias')) for (const x of (d.assuntos || []).filter((y) => y.novo && AVISA.includes(y.k))) { const l = (d.noticias || []).filter((y) => y.k === x.k && y.em > ms - 3 * H), vis = new Set(); poe('tensao-cuba-not-' + x.k, 12, GRAVES.includes(x.k) ? 'forte' : 'movimento', `📰 Cuba, assunto novo: ${x.nome.toLowerCase().replace('eua', 'EUA').replace('cuba', 'Cuba')}`, `${x.r} veículos em 3 horas: ${l.filter((y) => !vis.has(y.f) && vis.add(y.f)).slice(0, 5).map((y) => y.n).join(', ')}.`, 'Manchetes públicas dos jornais.'); }
  if (vale('internet')) { const n = d.internet, q = [['redes que respondem', n?.ping], ['rotas no ar', n?.bgp]].filter((x) => x[1]).sort((a, b) => a[1].pct - b[1].pct)[0]; if (q && q[1].pct <= 75) poe('tensao-cuba-net', 12, q[1].pct <= 50 ? 'forte' : 'movimento', `🌐 Internet de Cuba caiu para ${q[1].pct}% do normal`, `Medida: ${q[0]}, comparadas com os 2 dias anteriores. Pode ser apagão, corte ou ataque.`, 'Fonte: IODA, Georgia Tech.'); }
  if (vale('calor')) for (const x of (d.calor?.locais || []).filter((y) => y.novo).slice(0, 2)) poe('tensao-cuba-calor-' + x.id, 48, x.mw >= 40 ? 'forte' : 'movimento', `🔥 Calor novo: ${x.nome}`, `O satélite viu ${x.mw} MW de calor onde não havia nada nos 6 dias antes. Pode ser incêndio, queima de gás ou operação normal voltando.`, 'Fonte: NASA FIRMS. O satélite passa poucas vezes por dia.');
  if (vale('gps') && d.gps?.liga) poe('tensao-cuba-gps', 12, 'movimento', '🛰️ Cuba: aviões perdendo o GPS', `${d.gps.ruins.length} de ${d.gps.n} aviões da região perderam a posição boa na última hora.`, 'Conta sobre o sinal público dos aviões (adsb.lol).');
  if (navios) { const nv = navios.filter((x) => !(vistos[x.mmsi] > ms - 48 * H)); if (nv.length) poe('tensao-cuba-nav-' + nv[0].mmsi, 24, nv.some((x) => x.tipo === 35) ? 'forte' : 'movimento', `🚢 Cuba: ${nv.length === 1 ? TIPO[nv[0].tipo] + ' novo' : nv.length + ' navios do governo novos'}`, nv.slice(0, 4).map((x) => (x.nome || 'sem nome') + (x.pais ? ` (${x.pais})` : '')).join(' · ') + '. Muito navio de guerra anda com o sinal desligado.', 'Fonte: Open Waters AIS.'); }
  if (pizzas) { const c = pizzas.filter((x) => cheia(x) && antesPizza.some((y) => y.nome === x.nome && cheia(y))); if (c.length) { poe('tensao-pizza', 12, c.length >= 2 ? 'forte' : 'movimento', `🍕 Pentágono: ${c.length === 1 ? 'pizzaria cheia' : c.length + ' pizzarias cheias'} fora do normal`, c.map((x) => `${x.nome}: ${Math.round(x.agora)} contra ${Math.round(x.previsto)} do costume`).join(' · ') + '. É folclore: jogo e festa também enchem.', 'Movimento nas lojas: ' + (pizzas.fonte || 'BestTime') + '.'); if (o.at(-1)?.id.startsWith('tensao-pizza')) o.at(-1).zona = 'mundo'; } }
  return o;
}
export const lerNavios = (j) => { if (!Array.isArray(j?.features)) throw new Error('formato'); return j.features.map((x) => x.properties || {}).filter((p) => TIPO[p.type] && p.source !== 'aisstream' && p.kind !== 'aton').map((p) => ({ mmsi: String(p.mmsi), nome: String(p.name || '').slice(0, 30), pais: p.flag || '', tipo: +p.type })); };

/* ---------- rodada ---------- */
const pega = async (buscar, u, op = {}) => { const r = await buscar(u, { headers: UA, signal: AbortSignal.timeout(12_000), ...op }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };
async function traduz(d, pt, env, deps) {
  const o = {}, falta = []; for (const x of d.noticias || []) if (x.i !== 'pt') { if (pt[x.l]) o[x.l] = pt[x.l]; else falta.push(x); }
  const l = falta.slice(0, 12); if (l.length && (env.AI || deps.traduzir)) try { const r = await (deps.traduzir || ((t) => traduzirTitulosV1448(fetch, t, env.AI, true)))(l.map((x) => x.t)); l.forEach((x, i) => { if (r[i]) o[x.l] = r[i]; }); } catch { /* fica no idioma original e tenta na próxima */ } return o;
}
export async function cronCuba(ms, env, deps = {}) {
  const db = env?.HISTORICO; if (!db?.prepare) return { status: 'sem_d1' }; await prepara(db); const buscar = deps.buscar || fetch, g = await db.prepare("SELECT json FROM avioes_foto WHERE k = 'cuba'").first(), e = g ? JSON.parse(g.json) : { ids: {}, vistos: null, pt: {}, pizza: null }, falhas = {};
  let d = e.d || null, navios = null, pizzas = null; const passo = async (k, f) => { try { return await f(); } catch (x) { falhas[k] = String(x?.message || x).slice(0, 60); return null; } };
  const [nd, nv] = await Promise.all([passo('arquivo', async () => { const j = await pega(buscar, ARQUIVO + '?t=' + Math.floor(ms / 3e5)); if (!(j.em > 0) || !j.fontes) throw new Error('formato'); return j; }), passo('navios', async () => lerNavios(await pega(buscar, NAVIOS)))]); if (nd && !(d?.em > nd.em)) { d = nd; delete d.gps?.bons; } navios = nv;
  /* v1767: PizzINT primeiro. Fora do ar, guarda desde quando e tenta de novo na próxima vez; a BestTime só entra com a chave. */
  let pizzaFora = e.pizzaFora || null; if (deps.pizza || horaPizzint(ms)) { try { pizzas = lerPizzint(await pega(buscar, PIZZINT)); pizzas.fonte = 'PizzINT'; pizzaFora = null; } catch (x) { falhas.pizzint = String(x?.message || x).slice(0, 60); pizzaFora = { desde: pizzaFora?.desde || ms, tentou: ms, motivo: falhas.pizzint }; } }
  const chave = String(env.BESTTIME_KEY || '').trim(); if (!pizzas && chave && (deps.pizza || horaPizza(ms))) { const r = await Promise.all(PIZZAS.map(([n, a]) => passo('pizza', async () => lerPizza(await pega(buscar, 'https://besttime.app/api/v1/forecasts/live?' + new URLSearchParams({ api_key_private: chave, venue_name: n, venue_address: a }), { method: 'POST' }), n)))); if (r.some(Boolean)) { pizzas = r.filter(Boolean); pizzas.fonte = 'BestTime'; } }
  const pt = d ? await traduz(d, e.pt || {}, env, deps) : {}, prim = !e.vistos, vistos = Object.fromEntries(Object.entries(e.vistos || {}).filter((x) => ms - x[1] < 72 * H)), as = alarmesCuba({ d, navios: prim ? null : navios, vistos, pizzas, antesPizza: e.pizza && ms - e.pizza.em < 1.5 * H ? e.pizza.l : [] }, e.ids || {}, ms); for (const x of navios || []) vistos[x.mmsi] = ms;
  const ids = Object.fromEntries(Object.entries(e.ids || {}).filter((x) => ms - x[1] < 96 * H)), w = []; for (const a of as) { ids[a.id.split('@')[0]] = ms; w.push(db.prepare('INSERT OR IGNORE INTO avioes_alerta (id, em, zona, nivel, titulo, corpo, avioes) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)').bind(a.id, ms, a.zona, a.nivel, a.titulo, a.corpo, '[]')); }
  const novo = { d, pt, ids, vistos: navios || !prim ? vistos : null, navios: navios ? { em: ms, n: navios.length } : e.navios || null, pizza: pizzas ? { em: ms, l: [...pizzas], fonte: pizzas.fonte } : e.pizza || null, pizzaFora, chave: !!chave, falhas };
  w.push(db.prepare("INSERT INTO avioes_foto (k, em, json) VALUES ('cuba', ?1, ?2) ON CONFLICT(k) DO UPDATE SET em = ?1, json = ?2").bind(ms, JSON.stringify(novo))); await db.batch(w);
  const tg = []; for (const a of as) tg.push(await noTg(a, env, ms, deps).catch(() => 'erro')); return { status: 'ok', alarmes: as, tg, falhas };
}
/** Sinais para a rodada da TENSAO. Sem leitura, nenhum sinal. */
export async function sinaisGuardados(db, ms) { try { const g = await db.prepare("SELECT json FROM avioes_foto WHERE k = 'cuba'").first(); return g ? sinaisCuba(JSON.parse(g.json).d, ms) : {}; } catch { return {}; } }

/* ---------- rota /v1/cuba ---------- */
export async function rotaCuba(req, env, E, deps = {}) {
  if (req.method === 'OPTIONS') return E({ ok: true }, req, env); const ms = deps.agora || Date.now(), db = env?.HISTORICO, cache = deps.cache === undefined ? globalThis.caches?.default : deps.cache, k = new Request(new URL(req.url).origin + '/v1/cuba?v=1762'); if (cache) { const r = await cache.match(k); if (r) return E(await r.json(), req, env, 200, 'public, max-age=60'); }
  try {
    await prepara(db); const [g, al] = await Promise.all([db.prepare("SELECT em, json FROM avioes_foto WHERE k = 'cuba'").first(), db.prepare("SELECT id, em, zona, nivel, titulo, corpo FROM avioes_alerta WHERE em >= ?1 AND (zona IN ('cuba', 'florida') OR id LIKE 'tensao-pizza%') ORDER BY em DESC LIMIT 20").bind(ms - 72 * H).all()]); if (!g) return E({ erro: 'sem_leitura' }, req, env, 503, 'no-store');
    const j = JSON.parse(g.json), d = j.d || {}, o = { versao: 1762, em: g.em, lido: d.em || null, fontes: d.fontes || {}, falhas: { ...(d.falhas || {}), ...j.falhas }, sinais: sinaisCuba(j.d, ms), noticias: (d.noticias || []).slice(0, 80).map((x) => (j.pt?.[x.l] ? { ...x, pt: j.pt[x.l] } : x)), assuntos: d.assuntos || [], internet: d.internet || null, calor: d.calor || null, gps: d.gps ? { n: d.gps.n, ruins: d.gps.ruins, liga: d.gps.liga } : null, navios: j.navios, pizza: { ligada: true, reserva: !!j.chave, fora: j.pizzaFora || null, ...(j.pizza || {}) }, alarmes: al?.results || [] };
    if (cache) await cache.put(k, new Response(JSON.stringify(o), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=120' } })).catch(() => {}); return E(o, req, env, 200, 'public, max-age=60');
  } catch (e) { return E({ erro: 'fora', detalhe: String(e?.message || e).slice(0, 80) }, req, env, 502, 'no-store'); }
}
