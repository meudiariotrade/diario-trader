/* v1733 — Tensão no mundo: junta aviões, apostas, avisos de espaço aéreo e navios por região e avisa quando dois ou mais ligam juntos.
 * Apostas: Polymarket, só leitura do preço público. Espaço aéreo: página de restrições e lista de áreas fechadas da FAA (EUA).
 * Navios (FMI) e o catálogo das apostas vêm prontos de dados-publicos/tensao-servidor.json (scripts/tensao-dados.cjs).
 * Roda a cada 10 min; a FAA, a cada 30. Fonte que cai não apaga a última leitura boa. Usa as tabelas da v1732 no D1. Sem Supabase. */
import { prepara, noTg } from './avioes-v1732.mjs';
import { sinaisGuardados } from './cuba-v1762.mjs';

const H = 36e5, UA = { 'User-Agent': 'DiarioTrader/1.0 (uso pessoal)', Accept: 'application/json, text/html' }, BASE = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/tensao-servidor.json';
/** [chave, nome, regiões dos aviões (v1732)]. 'russia' junta as apostas que não apontam um país só; ela olha as cinco vizinhas. */
export const VIZINHOS = ['negro', 'moldavia', 'baltico', 'norte', 'caucaso'];
export const REGIOES = [['cuba', 'Cuba e Flórida', ['cuba', 'florida']], ['caribe', 'Caribe e Venezuela', ['caribe']], ['ormuz', 'Golfo, Irã e Israel', ['ormuz', 'levante']], ['marverm', 'Mar Vermelho', ['marverm']], ['negro', 'Ucrânia e Mar Negro', ['negro']], ['moldavia', 'Moldávia e Romênia', ['moldavia']], ['baltico', 'Bálticos e Polônia', ['baltico']], ['norte', 'Finlândia e Ártico', ['norte']], ['caucaso', 'Geórgia e Cáucaso', ['caucaso']], ['russia', 'Rússia contra os vizinhos', []], ['taiwan', 'Taiwan e China', ['taiwan', 'coreia']]];
const nomeReg = (k) => REGIOES.find((r) => r[0] === k)?.[1] || '';
/** Salto: 8 pontos ou mais em 24 h para o lado da tensão, com pelo menos US$ 20 mil negociados no dia. */
export const SALTO = 8, VOL_MIN = 2e4;
const num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v)), r1 = (v) => (v == null ? null : +v.toFixed(1)), pct = (v) => String(Math.round(v)) + '%';

/* ---------- apostas ---------- */
/** hist: {id: [[ms, %]]}, uma leitura por hora. A variação usa a nossa leitura de 24 h atrás; sem ela, a que a própria fonte informa. */
export function lerApostas(cat, mercados, hist, ms) {
  const o = [], h2 = {}; for (const c of cat) {
    const m = mercados.find((x) => String(x.id) === c.id); let p = null; try { p = num(JSON.parse(m.outcomePrices)[0]); } catch { /* sem preço */ } if (!m || m.closed || p == null || p < 0 || p > 1 || Date.parse(c.fim) < ms) continue; p = r1(p * 100);
    const l = (hist[c.id] || []).filter((x) => ms - x[0] <= 30 * H), a = l.filter((x) => ms - x[0] >= 23 * H).at(-1), of = num(m.oneDayPriceChange), d = a ? r1(p - a[1]) : of == null ? null : r1(of * 100); if (!l.length || ms - l.at(-1)[0] >= 55 * 6e4) l.push([ms, p]); h2[c.id] = l.slice(-32);
    const vol = Math.round(num(m.volume24hr) || 0); o.push({ ...c, p, d, vol, liga: d != null && d * c.sent >= SALTO && vol >= VOL_MIN });
  } return { apostas: o, hist: h2 };
}

/* ---------- espaço aéreo ---------- */
const LUGAR = [['cuba', /havana|habana|\bcuba\b|MUFH/i], ['caribe', /san juan|curacao|curaçao|maiquetia|piarco|venezuela|haiti|santo domingo|kingston|caribbean|TJZS|TNCF|SVZM|TTZP|MDCS|MKJK/i], ['marverm', /jeddah|sana'?a|yemen|red sea|OEJD|OYSC|asmara|khartoum/i], ['ormuz', /tehran|baghdad|persian gulf|gulf of oman|kuwait|doha|bahrain|emirates|muscat|tel aviv|beirut|damascus|amman|israel|\biran\b|\biraq\b|OIIX|ORBB|OKAC|OTDF|OBBB|OMAE|OOMM|LLLL/i], ['moldavia', /chisinau|moldova|bucharest|romania|LUUU|LRBB/i], ['baltico', /minsk|belarus|kaliningrad|vilnius|riga|tallinn|warsaw|poland|UMMV|UMKK|EYVL|EVRR|EETT|EPWW/i], ['norte', /helsinki|finland|murmansk|norway|EFIN|ULMM|ENOR/i], ['caucaso', /tbilisi|georgia|yerevan|baku|azerbaijan|UGGG|UDDD|UBBA/i], ['negro', /ukraine|moscow|rostov|kyiv|simferopol|russia|UKBV|UUWV/i], ['taiwan', /taipei|taiwan|RCAA|shanghai|ZSHA|incheon|pyongyang/i]];
const onde = (t) => LUGAR.find((x) => x[1].test(t))?.[0] || '', ONDE = { cuba: 'Cuba', caribe: 'Caribe', marverm: 'Mar Vermelho', ormuz: 'Golfo e Oriente Médio', negro: 'Rússia e Ucrânia', moldavia: 'Moldávia e Romênia', baltico: 'Belarus, Bálticos e Polônia', norte: 'Finlândia e Ártico', caucaso: 'Geórgia e Cáucaso', taiwan: 'Taiwan e Coreias' };
/** Página da FAA → avisos por número. Proibição é mais grave que alerta. */
export function lerFaa(html) {
  const o = new Map(); for (const m of String(html).matchAll(/href="([^"]*KICZ[^"]*\.pdf)"[^>]*>([\s\S]{0,900}?)<\/a>/gi)) { const t = (m[2].replace(/<[^>]+>/g, ' ').replace(/&nbsp;|\s+/g, ' ') + ' ' + decodeURIComponent(m[1].replace(/%(?![0-9a-f]{2})/gi, '')).split('/').pop()).replace(/_/g, ' '), n = /\bA(\d{4})[/ -](\d{2})\b/.exec(t); if (!n) continue; const reg = onde(t), k = `A${n[1]}/${n[2]}`; if (reg && !o.has(k)) o.set(k, { k, reg, forte: /prohibit/i.test(t), nome: (/prohibit/i.test(t) ? 'EUA proíbem voos: ' : 'EUA pedem cautela aos voos: ') + ONDE[reg], ano: 2000 + +n[2], url: new URL(m[1], 'https://www.faa.gov/air_traffic/publications/us_restrictions/').href }); } return [...o.values()];
}
/** Áreas fechadas por segurança na Flórida e em Porto Rico. Autoridade viajando, foguete, show e parque da Disney ficam de fora. */
export const lerTfr = (j) => (Array.isArray(j) ? j : []).filter((x) => x.type === 'SECURITY' && ['FL', 'PR'].includes(x.state) && !/disney/i.test(x.description || '')).map((x) => ({ k: 'TFR ' + x.notam_id, reg: x.state === 'FL' ? 'cuba' : 'caribe', forte: false, nome: 'Área fechada por segurança: ' + String(x.description || '').split(/, (?:FL|PR)\b/)[0].toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase()) + (x.state === 'FL' ? ', Flórida' : ', Porto Rico'), url: 'https://tfr.faa.gov/' }));
/** visto: {numero: quando apareceu (0 = já estava lá na primeira leitura)}. */
export const marcaCeu = (l, visto, primeira, ms) => l.map((x) => ({ ...x, em: visto[x.k] ?? (primeira ? 0 : ms) }));

/* ---------- sinais e alarmes ---------- */
const TIPO = { avioes: 'aviões', aposta: 'apostas', ceu: 'espaço aéreo', navios: 'navios', noticias: 'notícias', internet: 'internet' };
/** al: alarmes fortes de avião das últimas 24 h [{zona, titulo}]. */
export function sinais({ apostas = [], ceu = [], navios = [], al = [], extra = {} }, ms) {
  return REGIOES.map(([k, nome, z0]) => { const o = {}, b = apostas.filter((x) => x.reg === k && x.liga).sort((x, y) => Math.abs(y.d) - Math.abs(x.d))[0], geral = k === 'russia' && b, zs = geral ? VIZINHOS : z0, a = al.find((x) => zs.includes(x.zona)), c = ceu.find((x) => (x.reg === k || (geral && VIZINHOS.includes(x.reg))) && x.em > ms - 24 * H), n = navios.find((x) => x.reg === k && x.liga);
    if (a) o.avioes = a.titulo.replace(/^[^\p{L}\d]+/u, ''); if (b) o.aposta = `${b.nome}: ${pct(b.p)} nas apostas, ${b.d > 0 ? '+' : '−'}${Math.round(Math.abs(b.d))} pontos em 24 h`; if (c) o.ceu = c.nome + ' (' + c.k + ')'; if (n) o.navios = `${n.nome}: ${Math.round(n.m7)} navios por dia, contra ${Math.round(n.m28)} nas 4 semanas antes`; /* v1762: internet e notícias só existem para Cuba */ Object.assign(o, extra[k]); return { k, nome, sinais: o, n: Object.keys(o).length }; });
}
/** ids: {prefixo do alarme: último envio em ms}. Dois ou mais sinais viram um aviso só, e os avulsos da mesma região não saem junto. */
export function alarmesTensao(regs, apostas, ceu, ids, ms) {
  const o = [], id = (p) => p + '@' + Math.floor(ms / 6e4), livre = (p, h) => !(ids[p] > ms - h * H), rodape = 'Aposta e aviso oficial são públicos.';
  for (const r of regs) {
    const j = 'tensao-juntos-' + r.k; if (r.n >= 2 && livre(j, 24)) { o.push({ id: id(j), zona: r.k, nivel: 'forte', titulo: `🚨 ${r.nome}: ${r.n} sinais juntos`, corpo: Object.entries(r.sinais).map(([k, v]) => TIPO[k][0].toUpperCase() + TIPO[k].slice(1) + ': ' + v).join('. ') + '.', avioes: [], rodape, cobre: [...apostas.filter((x) => x.reg === r.k && x.liga).map((x) => 'tensao-aposta-' + x.id), ...ceu.filter((x) => x.reg === r.k && x.em === ms).map((x) => 'tensao-ceu-' + x.k)] }); continue; }
    for (const b of apostas.filter((x) => x.reg === r.k && x.liga)) { const p = 'tensao-aposta-' + b.id; if (livre(p, 24)) o.push({ id: id(p), zona: r.k, nivel: 'movimento', titulo: `🎯 ${r.nome}: apostas ${b.d > 0 ? 'subiram' : 'caíram'} ${Math.round(Math.abs(b.d))} pontos em 24 h`, corpo: `${b.nome}: ${pct(b.p)} de chance no Polymarket (ontem, ${pct(b.p - b.d)}).`, avioes: [], rodape }); }
    const nv = ceu.filter((x) => x.reg === r.k && x.em === ms); if (nv.length) { const p = 'tensao-ceu-' + nv[0].k; if (livre(p, 72)) o.push({ id: id(p), zona: r.k, nivel: nv.some((x) => x.forte) ? 'forte' : 'movimento', titulo: `${nv.some((x) => x.forte) ? '🚨' : '🛑'} ${r.nome}: aviso novo de espaço aéreo`, corpo: nv.slice(0, 3).map((x) => `${x.nome} (${x.k})`).join('. ') + '.', avioes: [], rodape }); }
  } return o;
}

/* ---------- rodada ---------- */
const todas = async (s) => (await s.all())?.results || [], pega = async (buscar, u, tipo) => { const r = await buscar(u, { headers: UA, signal: AbortSignal.timeout(12_000) }); if (!r.ok) throw new Error('HTTP ' + r.status); return r[tipo](); };
/** Minutos 6, 16, 26…: o minuto 2 e o 32 são só da coleta do sentimento (v965). */
export const tensaoDevida = (ms) => Math.floor(ms / 6e4) % 10 === 6;
export async function cronTensao(ms, env, deps = {}) {
  const db = env?.HISTORICO; if (!db?.prepare) return { status: 'sem_d1' }; await prepara(db); const buscar = deps.buscar || fetch, g = await db.prepare("SELECT json FROM avioes_foto WHERE k = 'tensao'").first(), e = g ? JSON.parse(g.json) : { hist: {}, visto: null, ids: {}, fontes: {} }, fontes = { ...e.fontes }, min = Math.floor(ms / 6e4) % 60;
  let base = e.base; if (!base || min < 10) try { const b = await pega(buscar, BASE, 'json'); if (Array.isArray(b?.apostas) && Array.isArray(b?.navios)) { base = b; fontes.base = ms; } } catch { /* fica a anterior */ }
  let apostas = e.apostas || [], hist = e.hist || {}; if (base?.apostas?.length) try { const j = await pega(buscar, 'https://gamma-api.polymarket.com/markets?limit=60&' + base.apostas.map((x) => 'id=' + encodeURIComponent(x.id)).join('&'), 'json'); if (!Array.isArray(j)) throw new Error('formato'); ({ apostas, hist } = lerApostas(base.apostas, j, hist, ms)); fontes.apostas = ms; } catch (x) { fontes.erroApostas = String(x?.message || x).slice(0, 60); }
  let ceu = e.ceu || [], visto = e.visto; if (!visto || min % 30 === 6) { const [a, b] = await Promise.allSettled([pega(buscar, 'https://www.faa.gov/air_traffic/publications/us_restrictions', 'text').then(lerFaa), pega(buscar, 'https://tfr.faa.gov/tfrapi/getTfrList', 'json').then(lerTfr)]), v = visto || {};
    const usa = (x, t, chave) => { if (x.status !== 'fulfilled' || (chave === 'faa' && !x.value.length)) return ceu.filter(t); const prim = v['ok-' + chave] == null, l = marcaCeu(x.value, v, prim, ms); fontes[chave] = ms; v['ok-' + chave] = ms; for (const y of l) v[y.k] = y.em; return l; }; ceu = [...usa(a, (y) => !y.k.startsWith('TFR'), 'faa'), ...usa(b, (y) => y.k.startsWith('TFR'), 'tfr')]; visto = v; }
  const al = await todas(db.prepare("SELECT zona, titulo FROM avioes_alerta WHERE em >= ?1 AND nivel = 'forte' AND id NOT LIKE 'tensao-%' ORDER BY em DESC").bind(ms - 24 * H)), regioes = sinais({ apostas, ceu, navios: base?.navios || [], al, extra: { cuba: await sinaisGuardados(db, ms) } }, ms), as = alarmesTensao(regioes, apostas, ceu, e.ids || {}, ms), ids = Object.fromEntries(Object.entries(e.ids || {}).filter((x) => ms - x[1] < 96 * H));
  const w = []; for (const a of as) { ids[a.id.split('@')[0]] = ms; for (const c of a.cobre || []) ids[c] = ms; w.push(db.prepare('INSERT OR IGNORE INTO avioes_alerta (id, em, zona, nivel, titulo, corpo, avioes) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)').bind(a.id, ms, a.zona, a.nivel, a.titulo, a.corpo, '[]')); }
  w.push(db.prepare("INSERT INTO avioes_foto (k, em, json) VALUES ('tensao', ?1, ?2) ON CONFLICT(k) DO UPDATE SET em = ?1, json = ?2").bind(ms, JSON.stringify({ base, apostas, hist, ceu, visto, ids, fontes, regioes }))); await db.batch(w);
  const tg = []; for (const a of as) tg.push(await noTg(a, env, ms, deps).catch(() => 'erro')); return { status: 'ok', regioes, alarmes: as, tg, fontes };
}

/* ---------- rota /v1/tensao ---------- */
export async function rotaTensao(req, env, E, deps = {}) {
  if (req.method === 'OPTIONS') return E({ ok: true }, req, env); const ms = deps.agora || Date.now(), db = env?.HISTORICO, cache = deps.cache === undefined ? globalThis.caches?.default : deps.cache, k = new Request(new URL(req.url).origin + '/v1/tensao?v=1733'); if (cache) { const r = await cache.match(k); if (r) return E(await r.json(), req, env, 200, 'public, max-age=60'); }
  try {
    await prepara(db); const [g, al] = await Promise.all([db.prepare("SELECT em, json FROM avioes_foto WHERE k = 'tensao'").first(), todas(db.prepare("SELECT id, em, zona, nivel, titulo, corpo FROM avioes_alerta WHERE em >= ?1 AND (id LIKE 'tensao-%' OR nivel = 'forte') ORDER BY em DESC LIMIT 20").bind(ms - 72 * H))]); if (!g) return E({ erro: 'sem_leitura' }, req, env, 503, 'no-store'); const j = JSON.parse(g.json), o = { versao: 1733, em: g.em, regioes: j.regioes, apostas: j.apostas, ceu: j.ceu, fontes: j.fontes, alarmes: al };
    if (cache) await cache.put(k, new Response(JSON.stringify(o), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=120' } })).catch(() => {}); return E(o, req, env, 200, 'public, max-age=60');
  } catch (e) { return E({ erro: 'fora', detalhe: String(e?.message || e).slice(0, 80) }, req, env, 502, 'no-store'); }
}
