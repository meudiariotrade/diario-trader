/* v1732 — Aviões militares ao vivo (sinal ADS-B público), alarmes por região e busca de qualquer avião.
 * Fontes: adsb.fi e adsb.lol (uso pessoal, com crédito na tela). Uma leitura a cada 4 min no servidor e, com a tela aberta,
 * no máximo uma por minuto para todos os aparelhos. Avião com o localizador desligado não aparece: "zero no mapa" não é "zero no céu".
 * Alarme: em Cuba, qualquer avião militar novo; saindo da Flórida para o sul, os de ataque, vigia e reabastecimento;
 * nas outras regiões, só quando passa do normal da própria região (5 dias de contagem ou mais). O mesmo avião não repete por 6 h.
 * Guarda só contagem e alarmes no D1 de mercado. Nada pessoal. Sem Supabase. */
import { brasiliaPulso, reservarEnvio, fecharReserva } from './telegram-pulso-v1457.mjs';
import { chamarTelegram } from './telegram-jornal-v1451.mjs';

export const VERSAO_AVIOES = 1732;
const FI = 'https://opendata.adsb.fi/api', LOL = 'https://api.adsb.lol', UA = { 'User-Agent': 'DiarioTrader/1.0 (uso pessoal)', Accept: 'application/json' };
const H = 36e5, n = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null), r2 = (v, c = 3) => (v == null ? null : +v.toFixed(c));

/** Papel do avião pelo código de modelo. A ordem importa. */
const PAPEL = [
  ['bomb', /^(B52|B1|B1B|B2|B21|T95|T160|TU95|T22M|H6)$/], ['reab', /^(K35R|K35E|K35A|KC46|K46|KC10|KDC1|MRTT|KC30|KC2|I78|KJ1)$/],
  ['radar', /^(E3TF|E3CF|E3|E2|E737|E767|E7|A50|SB20|S100)$/], ['espia', /^(R135|RC35|WC35|P8|P3|P1|Q4|U2|E8|E11|EP3|C12J|DO28|IL20|IL38|ATL2|SENT)$/],
  ['comando', /^(E6|E4|E4B|VC25|C32|C37|C40)$/], ['caca', /^(F15|F16|F18|F18H|F18S|F22|F35|F35L|F35LTNG|A10|AV8B|EUFI|RFAL|TOR|MIR2|SB39|F4|F5|SU27|SU30|SU34|SU35|MG29|MG31|J10|J16)$/],
  ['drone', /^(Q9|Q1|MQ9|MQ1|TB2|HRON|RQ7|Q7|Q25)$/], ['carga', /^(C17|C5|C5M|C130|C30J|A400|C2|C27J|C295|CN35|A124|IL76|V22|C160|C390|KC39|E390)$/],
  ['heli', /^(H60|S70|H64|H47|H53|H53S|H1|UH1|UH1Y|AS65|EC45|EC35|LYNX|EH10|NH90|H500|B06|B407|B412|MI8|MI24|A139|A109|TIGR|AS32|S61|S92|H46)$/]
];
export const NOME_PAPEL = { bomb: 'bombardeiro', reab: 'avião de reabastecimento', radar: 'avião-radar', espia: 'avião de vigilância', comando: 'avião de comando', caca: 'caça', drone: 'drone', carga: 'cargueiro', heli: 'helicóptero', outro: 'outro avião militar' };
const PLURAL = { bomb: 'bombardeiros', reab: 'reabastecedores', radar: 'aviões-radar', espia: 'aviões de vigilância', comando: 'aviões de comando', caca: 'caças', drone: 'drones', carga: 'cargueiros', heli: 'helicópteros', outro: 'outros militares' };
export const FORTES = ['bomb', 'reab', 'radar', 'espia', 'comando', 'caca', 'drone'];
/** País pelo bloco oficial do código de 24 bits. */
const PAISES = [[0xa00000, 0xafffff, 'EUA'], [0x0b0000, 0x0b0fff, 'Cuba'], [0x0d0000, 0x0d7fff, 'México'], [0x0d8000, 0x0dffff, 'Venezuela'], [0x0ac000, 0x0acfff, 'Colômbia'], [0xc00000, 0xc3ffff, 'Canadá'], [0xe40000, 0xe7ffff, 'Brasil'], [0xe00000, 0xe3ffff, 'Argentina'], [0x100000, 0x1fffff, 'Rússia'], [0x300000, 0x33ffff, 'Itália'], [0x340000, 0x37ffff, 'Espanha'], [0x380000, 0x3bffff, 'França'], [0x3c0000, 0x3fffff, 'Alemanha'], [0x400000, 0x43ffff, 'Reino Unido'], [0x448000, 0x44ffff, 'Bélgica'], [0x468000, 0x46ffff, 'Grécia'], [0x480000, 0x487fff, 'Holanda'], [0x488000, 0x48ffff, 'Polônia'], [0x4a8000, 0x4affff, 'Suécia'], [0x4b8000, 0x4bffff, 'Turquia'], [0x508000, 0x50ffff, 'Ucrânia'], [0x710000, 0x717fff, 'Arábia Saudita'], [0x730000, 0x737fff, 'Irã'], [0x738000, 0x73ffff, 'Israel'], [0x780000, 0x7bffff, 'China'], [0x7c0000, 0x7fffff, 'Austrália'], [0x800000, 0x83ffff, 'Índia'], [0x840000, 0x87ffff, 'Japão'], [0x718000, 0x71ffff, 'Coreia do Sul'], [0x899000, 0x8993ff, 'Taiwan'], [0x896000, 0x896fff, 'Emirados Árabes']];
export function pais(hex) { const h = parseInt(String(hex).replace('~', ''), 16); return PAISES.find((p) => h >= p[0] && h <= p[1])?.[2] || ''; }
const milUS = (hex) => { const h = parseInt(hex, 16); return h >= 0xadf7c8 && h <= 0xafffff; };
/** O KC-46 aparece com o código do Boeing 767-200 e o KC-135 às vezes sem modelo. */
export function papel(t, hex, desc = '') { const c = String(t || '').toUpperCase(); for (const [k, re] of PAPEL) if (re.test(c)) return k; if (c === 'B762' && milUS(hex)) return 'reab'; if (/tanker|stratotanker|pegasus|MRTT/i.test(desc)) return 'reab'; if (['B742', 'B752', 'GLF5', 'B737', 'B738'].includes(c) && milUS(hex)) return c === 'B742' ? 'comando' : 'outro'; return 'outro'; }

/** Regiões: [id, nome, sul, oeste, norte, leste]. A ordem decide quando se cruzam. */
export const ZONAS = [['cuba', 'Cuba e entorno', 18.9, -85.6, 24.15, -73.6], ['florida', 'Flórida', 24.15, -87.6, 31, -78.6], ['caribe', 'Caribe e Venezuela', 8, -76, 18.9, -59], ['ormuz', 'Golfo Pérsico e Ormuz', 22, 46.5, 31, 61], ['levante', 'Israel, Líbano e Síria', 28.5, 31.5, 37.5, 46.5], ['marverm', 'Mar Vermelho e Iêmen', 11, 32, 28.5, 46.5], ['moldavia', 'Moldávia e Romênia', 43.6, 20.2, 48.6, 30.2], ['negro', 'Ucrânia e Mar Negro', 41, 22, 53, 41], ['caucaso', 'Geórgia e Cáucaso', 38, 40, 44.5, 50.5], ['baltico', 'Báltico e Polônia', 53, 13, 61, 31], ['norte', 'Finlândia e Ártico', 61, 4, 72, 45], ['taiwan', 'Taiwan e Mar da China', 15, 109, 27, 125], ['coreia', 'Coreias e Japão', 31, 123, 44, 146]];
export const zona = (lat, lon) => ZONAS.find((z) => lat >= z[2] && lat < z[4] && lon >= z[3] && lon < z[5])?.[0] || '';

/** Registro da fonte → o que a tela usa. Torre, carro de pista e parado no chão ficam de fora da lista militar. */
export function limpa(x, mil = false) {
  const hex = String(x?.hex || '').toLowerCase().trim(); if (!/^~?[0-9a-f]{6}$/.test(hex)) return null; const t = String(x.t || '').toUpperCase(), chao = x.alt_baro === 'ground'; if (t === 'TWR' || t === 'GND' || /^C[0-3]$/.test(x.category || '')) return null;
  const lat = n(x.lat) ?? n(x.lastPosition?.lat), lon = n(x.lon) ?? n(x.lastPosition?.lon), ehMil = mil || (Number(x.dbFlags) & 1) === 1;
  return { h: hex, f: String(x.flight || '').trim(), r: String(x.r || '').trim(), t, d: String(x.desc || '').slice(0, 60), p: ehMil ? papel(t, hex, x.desc) : 'civil', c: pais(hex), la: r2(lat), lo: r2(lon), a: chao ? 0 : n(x.alt_baro) ?? n(x.alt_geom), v: n(x.gs) == null ? null : Math.round(x.gs), k: n(x.track) == null ? null : Math.round(x.track), q: String(x.squawk || ''), s: Math.round(n(x.seen_pos) ?? n(x.lastPosition?.seen_pos) ?? n(x.seen) ?? 0), z: lat == null || lon == null ? '' : zona(lat, lon), m: ehMil ? 1 : 0, g: chao ? 1 : 0 };
}
export function lista(j, mil) { const vis = new Set(), o = []; for (const x of j?.ac || j?.aircraft || []) { const y = limpa(x, mil); if (y && !vis.has(y.h)) { vis.add(y.h); o.push(y); } } return o; }
async function pede(caminhos, buscar) {
  let erro = 'sem_fonte'; for (const [fonte, u] of caminhos) try { const r = await buscar(u, { headers: UA, signal: AbortSignal.timeout(12_000) }); if (!r.ok) { erro = fonte + ' ' + r.status; continue; } const j = await r.json(); if (Array.isArray(j?.ac) || Array.isArray(j?.aircraft)) return { fonte, j }; erro = fonte + ' formato'; } catch (e) { erro = fonte + ' ' + String(e?.name || 'erro'); }
  throw new Error(erro);
}
export async function lerMilitares(buscar = fetch, ms = Date.now()) { const { fonte, j } = await pede([['adsb.fi', FI + '/v2/mil'], ['adsb.lol', LOL + '/v2/mil']], buscar), l = lista(j, true); return { fonte, em: new Date(ms).toISOString(), lista: l }; }
/** v1734: a lista mundial às vezes é recusada ao nosso servidor por horas, mas a leitura por área continua. Reserva: Cuba e Flórida sempre, e uma das outras áreas por rodada.
 *  [zonas que o círculo cobre, latitude, longitude]. Só o que a área cobre entra na conta do normal. */
export const RESERVA = [[['negro', 'moldavia'], 46, 31], [['baltico'], 56, 22], [['ormuz'], 26, 54], [['norte'], 66, 27]];
/** v1735: as fontes recusam a Cloudflare por horas, mas respondem ao GitHub. o vigia (scripts/vigia.cjs) grava a lista mundial no ramo dados-avioes;
 *  aqui ela só vale se for de verdade recente e mais nova que a última leitura. */
export const COPIA = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/dados-avioes/avioes-mil.json';
export async function lerCopia(ms, buscar = fetch, antes = null) { const { j } = await pede([['github', COPIA + '?t=' + Math.floor(ms / 24e4)]], buscar), em = Date.parse(j.em); if (!(em > (Date.parse(antes?.em) || 0)) || ms - em > 25 * 6e4 || em - ms > 6e4) throw new Error('github velho'); return { fonte: j.fonte === 'adsb.lol' ? 'adsb.lol' : 'adsb.fi', em: new Date(em).toISOString(), copia: true, lista: lista(j, true) }; }
export async function lerReserva(ms, buscar = fetch, antes = null) {
  const alvo = [[['cuba', 'florida'], 24.5, -81], RESERVA[Math.floor(ms / 24e4) % RESERVA.length]], r = await Promise.allSettled(alvo.map((a) => pede([['adsb.lol', `${LOL}/v2/point/${a[1]}/${a[2]}/250`]], buscar))), ok = alvo.filter((_, i) => r[i].status === 'fulfilled'); if (!ok.length) throw r[0].reason;
  const zs = ok.flatMap((a) => a[0]), l = r.flatMap((x) => (x.status === 'fulfilled' ? lista(x.value.j, false).filter((y) => y.m && zs.includes(y.z)) : [])), vis = new Set(l.map((x) => x.h)), velho = (antes?.lista || []).filter((x) => x.z && !zs.includes(x.z) && !vis.has(x.h) && ms - (x.em || Date.parse(antes.em)) < 20 * 6e4).map((x) => ({ ...x, em: x.em || Date.parse(antes.em) }));
  return { fonte: 'adsb.lol', em: new Date(ms).toISOString(), parcial: zs, lista: [...l, ...velho] };
}

/* ---------- busca ---------- */
const CIA = { LA: 'TAM', JJ: 'TAM', G3: 'GLO', AD: 'AZU', AA: 'AAL', DL: 'DAL', UA: 'UAL', B6: 'JBU', WN: 'SWA', NK: 'NKS', AF: 'AFR', KL: 'KLM', LH: 'DLH', BA: 'BAW', IB: 'IBE', TP: 'TAP', EK: 'UAE', QR: 'QTR', TK: 'THY', AV: 'AVA', CM: 'CMP', AR: 'ARG', LX: 'SWR', AC: 'ACA', AM: 'AMX', CU: 'CUB' };
/** Texto digitado → caminhos nas duas fontes. Aceita voo (LA3456 ou TAM3456), prefixo (PR-XMA), código de 6 letras e modelo (B52). */
export function caminhosBusca(q0) {
  const q = String(q0 || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 10); if (q.length < 2) return []; const o = [], em = encodeURIComponent, voo = /^([A-Z]\d|\d[A-Z]|[A-Z]{2})(\d{1,4})$/.exec(q), cs = voo && CIA[voo[1]] ? CIA[voo[1]] + voo[2] : q.replace(/-/g, '');
  if (/^[0-9A-F]{6}$/.test(q)) o.push([['adsb.fi', FI + '/v2/hex/' + em(q)], ['adsb.lol', LOL + '/v2/hex/' + em(q)]]);
  if (/^[A-Z][A-Z0-9]{2,7}$/.test(cs) && /\d/.test(cs)) o.push([['adsb.fi', FI + '/v2/callsign/' + em(cs)], ['adsb.lol', LOL + '/v2/callsign/' + em(cs)]]);
  if (q.includes('-') || /^N\d/.test(q) || /^\d{2,}/.test(q)) o.push([['adsb.fi', FI + '/v2/registration/' + em(q)], ['adsb.lol', LOL + '/v2/reg/' + em(q)]]); else if (/^(P[PRSTU])[A-Z]{3}$/.test(q)) o.push([['adsb.fi', FI + '/v2/registration/' + q.slice(0, 2) + '-' + q.slice(2)], ['adsb.lol', LOL + '/v2/reg/' + q.slice(0, 2) + '-' + q.slice(2)]]);
  if (/^[A-Z][A-Z0-9]{1,3}$/.test(q)) o.push([['adsb.lol', LOL + '/v2/type/' + em(q)]]);
  return o.slice(0, 3);
}
export async function buscarAvioes(q, buscar = fetch) { const c = caminhosBusca(q), rs = await Promise.allSettled(c.map((x) => pede(x, buscar))), ok = rs.filter((r) => r.status === 'fulfilled').map((r) => r.value); if (c.length && !ok.length) throw new Error(String(rs[0]?.reason?.message || 'falhou')); const vis = new Set(), l = ok.flatMap((x) => lista(x.j, false)).filter((x) => !vis.has(x.h) && vis.add(x.h)); return { em: new Date().toISOString(), fonte: [...new Set(ok.map((x) => x.fonte))].join(' e '), total: l.length, lista: l.slice(0, 300) }; }
export async function avioesPerto(lat, lon, raio, buscar = fetch) { const { fonte, j } = await pede([['adsb.fi', `${FI}/v3/lat/${lat}/lon/${lon}/dist/${raio}`], ['adsb.lol', `${LOL}/v2/point/${lat}/${lon}/${raio}`]], buscar), l = lista(j, false); return { em: new Date().toISOString(), fonte, total: l.length, lista: l.sort((a, b) => b.m - a.m).slice(0, 400) }; }

/* ---------- alarmes ---------- */
export const media = (v) => { if (!v.length) return null; const m = v.reduce((a, b) => a + b, 0) / v.length; return { m, dp: Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length), n: v.length }; };
const MIN_HORAS = 120;
/** Normal da região: precisa de 120 horas contadas. Fora do normal = média + 2 desvios, e pelo menos 4 aviões acima da média. */
export function foraDoNormal(agora, b) { return !!b && b.n >= MIN_HORAS && agora >= Math.max(b.m + 2 * b.dp, b.m + 4); }
const conta = (l) => { const o = {}; for (const x of l) o[x.p] = (o[x.p] || 0) + 1; return Object.entries(o).sort((a, b) => FORTES.includes(b[0]) - FORTES.includes(a[0]) || b[1] - a[1]); };
export const resumo = (l) => conta(l).map(([k, v]) => (v === 1 ? '1 ' + NOME_PAPEL[k] : v + ' ' + PLURAL[k])).join(', ');
const quem = (x) => [x.f || x.r || x.h.toUpperCase(), x.d || x.t].filter(Boolean).join(', ') + (x.a > 0 ? ` a ${Math.round((x.a * 0.3048) / 100) / 10} km de altura`.replace('.', ',') : '') + (x.c && x.c !== 'EUA' ? ` (${x.c})` : '');
/** Da Flórida para o sul, na direção de Cuba. Abaixo de 5 mil pés é pouso ou decolagem nas bases de lá. */
export const rumoCuba = (x) => x.z === 'florida' && !x.g && x.la < 26.8 && x.a >= 5000 && x.k >= 135 && x.k <= 225 && x.v >= 120 && FORTES.includes(x.p);
/** l: lista de agora; vistos: Set("hex|zona") das últimas 6 h; bases: {zona: {m, dp, n}}; zonasAvisadas: Set de regiões com pico avisado nas últimas 6 h. */
export function alarmes(l, vistos, bases, zonasAvisadas, ms) {
  const ar = l.filter((x) => x.z && !x.g), o = [], novo = (x, z) => !vistos.has(x.h + '|' + z);
  const cuba = ar.filter((x) => x.z === 'cuba'), nc = cuba.filter((x) => novo(x, 'cuba')); if (nc.length) { const forte = nc.some((x) => ['bomb', 'caca', 'reab'].includes(x.p)) || cuba.filter((x) => FORTES.includes(x.p)).length >= 3; o.push({ id: 'cuba-' + Math.floor(ms / 6e4), zona: 'cuba', nivel: forte ? 'forte' : 'movimento', titulo: (forte ? '🚨' : '✈️') + ' Cuba: ' + resumo(nc) + (nc.length > 1 ? ' novos' : ' novo'), corpo: nc.slice(0, 4).map(quem).join(' · ') + `. Agora na região: ${cuba.length}.`, avioes: nc.map((x) => x.h) }); }
  const rumo = ar.filter((x) => rumoCuba(x) && novo(x, 'rumo')); if (rumo.length) o.push({ id: 'rumo-' + Math.floor(ms / 6e4), zona: 'florida', nivel: rumo.length >= 3 || rumo.some((x) => x.p === 'bomb') ? 'forte' : 'movimento', titulo: '✈️ Flórida para o sul: ' + resumo(rumo), corpo: rumo.slice(0, 4).map(quem).join(' · ') + '. Na direção de Cuba.', avioes: rumo.map((x) => x.h) });
  for (const z of ZONAS) { const q = ar.filter((x) => x.z === z[0]), b = bases[z[0]]; if (z[0] !== 'cuba' && !zonasAvisadas.has(z[0]) && foraDoNormal(q.length, b)) o.push({ id: 'pico-' + z[0] + '-' + Math.floor(ms / 6e4), zona: z[0], nivel: 'forte', titulo: `🚨 ${z[1]}: ${q.length} aviões militares`, corpo: `O normal da região é ${b.m.toFixed(0)}. ${resumo(q)}.`, avioes: q.map((x) => x.h) }); }
  return o;
}

/* ---------- D1 ---------- */
const TAB = ['CREATE TABLE IF NOT EXISTS avioes_visto (hex TEXT NOT NULL, zona TEXT NOT NULL, em INTEGER NOT NULL, PRIMARY KEY (hex, zona))', 'CREATE TABLE IF NOT EXISTS avioes_hora (h INTEGER NOT NULL, zona TEXT NOT NULL, n INTEGER NOT NULL, forte INTEGER NOT NULL, PRIMARY KEY (h, zona))', 'CREATE TABLE IF NOT EXISTS avioes_alerta (id TEXT PRIMARY KEY, em INTEGER NOT NULL, zona TEXT NOT NULL, nivel TEXT NOT NULL, titulo TEXT NOT NULL, corpo TEXT NOT NULL, avioes TEXT NOT NULL)', 'CREATE TABLE IF NOT EXISTS avioes_foto (k TEXT PRIMARY KEY, em INTEGER NOT NULL, json TEXT NOT NULL)'];
let pronto = false; export const prepara = async (db) => { if (pronto) return; await db.batch(TAB.map((t) => db.prepare(t))); pronto = true; }, todas = async (s) => (await s.all())?.results || [];
/** Normal de cada região nos últimos 30 dias. A conta é feita uma vez por hora e fica guardada (o plano grátis limita as linhas lidas). */
export async function basesDe(db, ms) {
  const h = Math.floor(ms / H), g = await db.prepare("SELECT em, json FROM avioes_foto WHERE k = 'base'").first(); if (g && +g.em === h) return JSON.parse(g.json);
  const l = await todas(db.prepare('SELECT zona, COUNT(*) AS n, AVG(n) AS m, AVG(n * n) AS q FROM avioes_hora WHERE h >= ?1 AND h < ?2 GROUP BY zona').bind(h - 24 * 30, h)), o = Object.fromEntries(l.map((x) => [x.zona, { n: x.n, m: +x.m.toFixed(2), dp: +Math.sqrt(Math.max(0, x.q - x.m * x.m)).toFixed(2) }]));
  await db.prepare("INSERT INTO avioes_foto (k, em, json) VALUES ('base', ?1, ?2) ON CONFLICT(k) DO UPDATE SET em = ?1, json = ?2").bind(h, JSON.stringify(o)).run(); return o;
}
export const noTg = async (a, env, ms, deps) => {
  if (String(env?.AVIOES_TELEGRAM || '') !== '1') return 'desligado'; const token = String(env?.TELEGRAM_BOT_TOKEN || '').trim(), chat = String(env?.TELEGRAM_CHAT_ID || '').trim(); if (!token || !chat) return 'nao_configurado';
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), chave = 'avioes:' + a.id, rs = await reservarEnvio(env, chave, ms, deps); if (!rs.ok) return 'ja_enviado'; const min = brasiliaPulso(ms).min, noite = min >= 1380 || min < 420;
  const r = await chamarTelegram(token, 'sendMessage', { chat_id: chat, text: `<b>${esc(a.titulo)}</b>\n${esc(a.corpo)}\n\n<i>${a.rodape || 'Sinal público de avião; muitos voam com ele desligado.'} Não é sinal de compra ou venda.</i>`, parse_mode: 'HTML', disable_web_page_preview: true, disable_notification: noite && a.nivel !== 'forte' }, { fetchFn: deps.fetchFn || fetch, dormir: deps.dormir, soRepeteSeguro: true });
  await fecharReserva(env, rs, chave, r.ok ? { estado: 'enviado', msgId: r.result?.message_id || null } : r.incerto ? { estado: 'incerto' } : { liberar: true }); return r.ok ? 'enviado' : 'erro';
};
export const avioesDevido = (ms) => Math.floor(ms / 6e4) % 4 === 0;
/** Rodada do servidor: lê, conta por região, compara com o normal, grava e avisa. */
export async function cronAvioes(ms, env, deps = {}) {
  try { return await rodada(ms, env, deps); } catch (e) { /* v1734: o motivo da falha fica guardado e aparece em /v1/avioes (campo servidor) */ try { await env.HISTORICO.prepare("INSERT INTO avioes_foto (k, em, json) VALUES ('falha', ?1, ?2) ON CONFLICT(k) DO UPDATE SET em = ?1, json = ?2").bind(ms, JSON.stringify(String(e?.message || e).slice(0, 120))).run(); } catch { /* sem banco */ } throw e; }
}
async function rodada(ms, env, deps) {
  const db = env?.HISTORICO; if (!db?.prepare) return { status: 'sem_d1' }; await prepara(db); const buscar = deps.buscar || fetch, foto = await lerMilitares(buscar, ms).catch(async (e) => { const g = await db.prepare("SELECT json FROM avioes_foto WHERE k = 'mil'").first(); const antes = g ? JSON.parse(g.json) : null; return { ...(await lerCopia(ms, buscar, antes).catch(() => lerReserva(ms, buscar, antes))), falha: String(e?.message || e).slice(0, 60) }; }), conta = (z) => !foto.parcial || foto.parcial.includes(z), ar = foto.lista.filter((x) => x.z && !x.g && conta(x.z)), h = Math.floor(ms / H), seis = ms - 6 * H;
  const [vis, av, bases, prim] = await Promise.all([todas(db.prepare('SELECT hex, zona FROM avioes_visto WHERE em >= ?1').bind(seis)), todas(db.prepare("SELECT zona FROM avioes_alerta WHERE em >= ?1 AND id LIKE 'pico-%'").bind(seis)), basesDe(db, ms), db.prepare("SELECT k FROM avioes_foto WHERE k = 'mil'").first()]);
  const as = prim ? alarmes(ar, new Set(vis.map((x) => x.hex + '|' + x.zona)), bases, new Set(av.map((x) => x.zona)), ms) : []; // a primeira rodada só aprende quem já está no ar
  const g = []; for (const x of ar.filter((y) => y.z === 'cuba')) g.push(db.prepare('INSERT INTO avioes_visto (hex, zona, em) VALUES (?1, ?2, ?3) ON CONFLICT(hex, zona) DO UPDATE SET em = ?3').bind(x.h, 'cuba', ms)); for (const x of ar.filter(rumoCuba)) g.push(db.prepare('INSERT INTO avioes_visto (hex, zona, em) VALUES (?1, ?2, ?3) ON CONFLICT(hex, zona) DO UPDATE SET em = ?3').bind(x.h, 'rumo', ms));
  for (const z of ZONAS.filter((y) => conta(y[0]))) { const q = ar.filter((x) => x.z === z[0]); g.push(db.prepare('INSERT INTO avioes_hora (h, zona, n, forte) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(h, zona) DO UPDATE SET n = MAX(n, ?3), forte = MAX(forte, ?4)').bind(h, z[0], q.length, q.filter((x) => FORTES.includes(x.p)).length)); }
  for (const a of as) g.push(db.prepare('INSERT OR IGNORE INTO avioes_alerta (id, em, zona, nivel, titulo, corpo, avioes) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)').bind(a.id, ms, a.zona, a.nivel, a.titulo, a.corpo, JSON.stringify(a.avioes)));
  g.push(db.prepare("INSERT INTO avioes_foto (k, em, json) VALUES ('mil', ?1, ?2) ON CONFLICT(k) DO UPDATE SET em = ?1, json = ?2").bind(ms, JSON.stringify(foto))); if (h % 24 === 3 && Math.floor(ms / 6e4) % 60 < 4) g.push(db.prepare('DELETE FROM avioes_visto WHERE em < ?1').bind(ms - 48 * H), db.prepare('DELETE FROM avioes_hora WHERE h < ?1').bind(h - 24 * 400)); await db.batch(g);
  const tg = []; for (const a of as) tg.push(await noTg(a, env, ms, deps).catch(() => 'erro')); return { status: 'ok', total: foto.lista.length, alarmes: as, tg };
}

/* ---------- rota /v1/avioes ---------- */
async function quadro(env, ms) { const db = env?.HISTORICO; if (!db?.prepare) return { normal: {}, alarmes: [], foto: null }; try { await prepara(db); const [normal, al, f, fa] = await Promise.all([basesDe(db, ms), todas(db.prepare('SELECT id, em, zona, nivel, titulo, corpo, avioes FROM avioes_alerta WHERE em >= ?1 ORDER BY em DESC LIMIT 40').bind(ms - 72 * H)), db.prepare("SELECT em, json FROM avioes_foto WHERE k = 'mil'").first(), db.prepare("SELECT em, json FROM avioes_foto WHERE k = 'falha'").first()]); return { servidor: { lido: f ? +f.em : null, falhou: fa ? +fa.em : null, motivo: fa ? JSON.parse(fa.json) : '' }, normal, alarmes: al.map((a) => ({ ...a, avioes: JSON.parse(a.avioes || '[]') })), foto: f ? { ...JSON.parse(f.json), antigo: true } : null }; } catch { return { normal: {}, alarmes: [], foto: null }; } }
export async function rotaAvioes(req, env, E, deps = {}) {
  if (req.method === 'OPTIONS') return E({ ok: true }, req, env); const u = new URL(req.url), q = u.searchParams, modo = q.get('modo') || 'mil', ms = deps.agora || Date.now(), buscar = deps.buscar || fetch, cache = deps.cache === undefined ? globalThis.caches?.default : deps.cache;
  let ck, ttl = 55; if (modo === 'busca') { const t = String(q.get('q') || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 10); if (!caminhosBusca(t).length) return E({ erro: 'busca_curta' }, req, env, 400); ck = 'busca&q=' + t; ttl = 30; } else if (modo === 'perto') { const la = Number(q.get('lat')), lo = Number(q.get('lon')); if (!q.get('lat') || !q.get('lon') || !(Math.abs(la) <= 85) || !(Math.abs(lo) <= 180)) return E({ erro: 'ponto_invalido' }, req, env, 400); ck = `perto&lat=${la.toFixed(1)}&lon=${lo.toFixed(1)}&raio=${Math.min(250, Math.max(25, Math.round((Number(q.get('raio')) || 150) / 25) * 25))}`; ttl = 45; } else if (modo === 'alarmes') { ck = 'alarmes'; ttl = 60; } else ck = 'mil';
  const k = new Request(u.origin + '/v1/avioes?modo=' + ck + '&v=' + VERSAO_AVIOES); if (cache) { const r = await cache.match(k); if (r) return E(await r.json(), req, env, 200, 'public, max-age=20'); }
  let o; try {
    if (modo === 'busca') o = await buscarAvioes(q.get('q'), buscar); else if (modo === 'perto') { const p = new URLSearchParams(ck); o = await avioesPerto(p.get('lat'), p.get('lon'), p.get('raio'), buscar); }
    else if (modo === 'alarmes') { const x = await quadro(env, ms); o = { agora: new Date(ms).toISOString(), alarmes: x.alarmes }; }
    else { let recusa = ''; const x = await quadro(env, ms), novo = x.foto && (x.foto.copia ? ms - x.servidor.lido < 3e5 : ms - Date.parse(x.foto.em) < (x.foto.parcial ? 3e5 : 1e5) && ms >= Date.parse(x.foto.em)), v = novo ? { ...x.foto, antigo: undefined } : await lerMilitares(buscar).catch((e) => { recusa = String(e?.message || e).slice(0, 60); return null; }), f = v || x.foto; /* v1733: a rodada do servidor acabou de ler? Usa ela: a adsb.lol tem limite diário */ if (!f) throw new Error('fontes_fora'); o = { versao: VERSAO_AVIOES, ...f, normal: x.normal, alarmes: x.alarmes, zonas: ZONAS, servidor: { ...x.servidor, recusa } }; }
  } catch (e) { return E({ erro: 'fontes_fora', detalhe: String(e?.message || e).slice(0, 80) }, req, env, 502, 'no-store'); }
  if (cache) await cache.put(k, new Response(JSON.stringify(o), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=' + ttl } })).catch(() => {}); return E(o, req, env, 200, 'public, max-age=20');
}
