'use strict';
/* v1762 — Dados da tela CUBA, lidos pelo GitHub (vigia, a cada 8 min) e gravados no ramo dados-cuba. Sem Supabase e sem chave.
 * Notícias: feeds dos próprios jornais (só título, link e hora). Internet: IODA (Georgia Tech). Calor: NASA FIRMS (VIIRS).
 * GPS: conta nossa em cima do que cada avião informa (adsb.lol). Navio NÃO passa por aqui: a licença não deixa republicar a posição.
 * Uma fonte que cai não apaga a última leitura boa dela. */
const fs = require('node:fs'), path = require('node:path'), H = 36e5;
const UA = { 'User-Agent': 'DiarioTrader/1.0 (uso pessoal; +https://github.com/meudiariotrade/diario-trader)' };
const COPIA = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/dados-cuba/cuba.json';
const LOCAIS = path.join(__dirname, '../dados-publicos/cuba-locais.json');

/* ---------- notícias ---------- */
/** [id, nome, endereço, idioma, local?]. "local" = jornal cubano: só entra o título que fala de um dos temas. */
const JORNAIS = [['g1', 'g1', 'https://g1.globo.com/rss/g1/mundo/', 'pt'], ['bbcbr', 'BBC Brasil', 'https://feeds.bbci.co.uk/portuguese/rss.xml', 'pt'], ['dw', 'DW Brasil', 'https://rss.dw.com/xml/rss-br-all', 'pt'], ['rfi', 'RFI', 'https://www.rfi.fr/br/rss', 'pt'], ['folha', 'Folha', 'https://feeds.folha.uol.com.br/mundo/rss091.xml', 'pt'],
  ['bbc', 'BBC', 'https://feeds.bbci.co.uk/news/world/rss.xml', 'en'], ['aj', 'Al Jazeera', 'https://www.aljazeera.com/xml/rss/all.xml', 'en'], ['npr', 'NPR', 'https://feeds.npr.org/1004/rss.xml', 'en'], ['guardian', 'The Guardian', 'https://www.theguardian.com/world/cuba/rss', 'en'], ['cbs', 'CBS', 'https://www.cbsnews.com/latest/rss/world', 'en'], ['nyt', 'New York Times', 'https://rss.nytimes.com/services/xml/rss/nyt/Americas.xml', 'en'], ['f24', 'France 24', 'https://www.france24.com/en/americas/rss', 'en'],
  ['ciber', 'CiberCuba', 'https://www.cibercuba.com/rss.xml', 'es', 1], ['14ymedio', '14ymedio', 'https://www.14ymedio.com/rss/', 'es', 1]];
const CUBA = /\bcub(a|an|ans|ano|anos|ana|anas)\b|havana|habana|guant[aá]namo|d[ií]az-canel/i;
/** Ordem importa: o primeiro tema que casa é o do título. */
const TEMAS = [
  ['novo', 'Novo ataque', /\b(second|new|fresh|another) (us |u\.s\. )?(\w+ )?(strikes?|attacks?|airstrikes?)\b|\bnov[oa]s? (onda|ataques?|bombardeios?|explos)|\bsegund[oa] (ataque|onda|bombardeio)|\bnuev[oa]s? (ataques?|bombardeos?|explosi)|\bsegundo (ataque|bombardeo)/i],
  ['tropas', 'Tropas em solo ou invasão', /ground troops|invasion|\binva(de|são|sión|dir|dem)|tropas terrestres|desembar(que|co)|marines (land|desembar)/i],
  ['resposta', 'Resposta de Cuba', /retaliat|\brespond|\bretali|respond(er|erá|erão)|revid|repres[aá]li|contra-?ataqu/i],
  ['acordo', 'Negociação ou cessar-fogo', /ceasefire|truce|cessar-fogo|alto el fuego|negotiat|negocia|\btalks\b|di[aá]logo|\bacordo\b|\bacuerdo\b|\btr[eé]gua\b|tregua/i],
  ['apagao', 'Falta de luz', /blackout|power (cut|outage|grid)|apag[aãó]|sin (corriente|electricidad)|sem (luz|energia)/i],
  ['vitimas', 'Mortos e feridos', /\bkilled\b|\bdead\b|casualt|\bwounded\b|\binjured\b|\bmort[oe]s?\b|\bmuert|\bferid|\bherid/i],
  ['ataque', 'Ataque dos EUA', /strikes?\b|\bstruck\b|\battack|airstrike|bomb(ing|ed|s)\b|\bataqu|\bataca|bombarde|\bexplos|m[ií]ssil|misil|missile/i],
  ['bloqueio', 'Bloqueio e sanções', /blockade|bloque(io|o)\b|sanction|san[cç][oõ]es|sanciones|embargo/i],
  ['saida', 'Saída de cubanos', /refugee|migra(nts?|tion|ção|ntes)|balser|exodus|[eê]xod/i]];
/** Ameaça, pergunta e negação não contam como fato: "ameaçam com novos ataques" e "não envolveu tropas" não são novo ataque nem invasão. */
const TALVEZ = /amea[cç]|threat|\bwarn|adviert|advert|further|\bcould\b|\bmight\b|\bpode(m|ria|riam)?\b|podr[ií]a|n[aã]o envolveu|without|\bsem tropas|\bno ground|descarta|rules? out|\?/i;
const tema = (t) => TEMAS.find((x) => x[2].test(t) && !(['novo', 'tropas'].includes(x[0]) && TALVEZ.test(t)))?.[0] || '';
const limpa = (s) => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ').replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&(quot|apos|lt|gt|nbsp|amp);/g, (_, k) => ({ quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', amp: '&' })[k]).replace(/\s+/g, ' ').trim();
function lerFeed(xml, j, ms) {
  const o = []; for (const m of String(xml).matchAll(/<item[\s>]([\s\S]*?)<\/item>/g)) { const c = (n) => limpa(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`).exec(m[1])?.[1]), t = c('title'), l = c('link') || c('guid'), em = Date.parse(c('pubDate') || c('dc:date')); if (!t || !/^https?:\/\//.test(l) || !(em > ms - 72 * H) || em > ms + H || !CUBA.test(t)) continue; const k = tema(t); if (j[4] && !k) continue; o.push({ t: t.slice(0, 220), l, f: j[0], n: j[1], i: j[3], em: Math.min(em, ms), k }); } return o;
}
/** Quantos veículos diferentes contam cada assunto em 24 h e nas últimas 3 h. "novo" = assunto que ninguém (ou um só) contava antes disso. */
function assuntos(l, ms) {
  return TEMAS.map(([k, nome]) => { const x = l.filter((y) => y.k === k && y.em > ms - 24 * H), q = (f) => new Set(x.filter(f).map((y) => y.f)).size, r = q((y) => y.em > ms - 3 * H); return { k, nome, v: q(() => true), r, novo: r >= 3 && q((y) => y.em <= ms - 3 * H) <= 1, em: Math.max(0, ...x.map((y) => y.em)) }; }).filter((x) => x.v).sort((a, b) => b.v - a.v || b.em - a.em);
}

/* ---------- internet ---------- */
const med = (v) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
/** Redes que respondem agora (mediana das 3 últimas leituras) contra a mediana dos 2 dias anteriores. */
function lerInternet(j) {
  const o = {}, l = (j?.data || []).flat(); for (const [k, ds] of [['ping', 'ping-slash24'], ['bgp', 'bgp']]) { const s = l.find((x) => x.datasource === ds); if (!s || !Array.isArray(s.values)) continue; const p = s.values.map((v, i) => [(s.from + i * s.step) * 1000, v]).filter((x) => typeof x[1] === 'number'); if (p.length < 60) continue; const u = p.at(-1)[0], agora = med(p.slice(-3).map((x) => x[1])), normal = med(p.filter((x) => x[0] < u - 3 * H).map((x) => x[1])); if (!normal) continue; o[k] = { agora: Math.round(agora), normal: Math.round(normal), pct: Math.round((agora / normal) * 100), em: u, s: p.filter((_, i) => i % 4 === (p.length - 1) % 4).slice(-73).map((x) => [x[0], Math.round((x[1] / normal) * 100)]) }; }
  if (!o.ping && !o.bgp) throw new Error('IODA sem série'); return o;
}

/* ---------- calor ---------- */
const km = (a, b, c, e) => { const r = Math.PI / 180, x = (e - b) * r * Math.cos(((a + c) / 2) * r), y = (c - a) * r; return Math.sqrt(x * x + y * y) * 6371; };
const naIlha = (la, lo) => la > 19.75 && la < 23.35 && lo > -85.05 && lo < -74.05 && !(lo > -80 && la > 22.9);
function lerCalor(csvs, ms) { const o = []; for (const c of csvs) { const l = String(c).trim().split('\n'), h = l[0].split(','), i = (k) => h.indexOf(k); if (i('frp') < 0) continue; for (const x of l.slice(1).map((y) => y.split(','))) { const la = +x[i('latitude')], lo = +x[i('longitude')], hh = x[i('acq_time')].padStart(4, '0'), em = Date.parse(`${x[i('acq_date')]}T${hh.slice(0, 2)}:${hh.slice(2)}:00Z`); if (naIlha(la, lo) && x[i('confidence')] !== 'low' && em > ms - 7 * 24 * H) o.push({ la, lo, em, mw: +x[i('frp')] }); } } return o; }
/** Só usina, refinaria e porto viram "novo": perto de quartel, nesta época, o comum é queimada de cana. */
function calorNosLocais(p, locais, ms) {
  return locais.filter((x) => ['usina', 'refinaria', 'porto'].includes(x.c)).map((x) => { const q = p.filter((y) => km(x.la, x.lo, y.la, y.lo) <= 1.5), a = q.filter((y) => y.em > ms - 24 * H), dias = new Set(q.filter((y) => y.em <= ms - 24 * H).map((y) => Math.floor(y.em / 864e5))).size, mw = Math.max(0, ...a.map((y) => y.mw)); return { id: x.id, nome: x.nome, c: x.c, n: a.length, mw: Math.round(mw), dias, em: Math.max(0, ...a.map((y) => y.em)), novo: a.length > 0 && dias === 0 && mw >= 10 }; }).filter((x) => x.n || x.dias);
}

/* ---------- GPS ---------- */
/** Avião que tinha posição boa há menos de 1 h e agora informa posição ruim (NIC abaixo de 6). Um só pode ser defeito dele. */
function lerGps(j, bons, ms) {
  const b = Object.fromEntries(Object.entries(bons || {}).filter((x) => ms - x[1] < H)), ruins = []; let n = 0; for (const x of j?.ac || []) { if (!/^adsb/.test(x.type || '') || typeof x.nic !== 'number' || x.alt_baro === 'ground' || !(x.lat > 19 && x.lat < 25.2 && x.lon > -86 && x.lon < -73.5)) continue; n++; if (x.nic >= 7) b[x.hex] = ms; else if (x.nic < 6 && b[x.hex]) ruins.push([+x.lat.toFixed(2), +x.lon.toFixed(2)]); } return { n, ruins, liga: ruins.length >= 2 && ruins.length / n >= 0.1, bons: b };
}

/* ---------- rodada ---------- */
const pega = async (u, tipo = 'text', ms = 30000) => { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error('HTTP ' + r.status); if (tipo !== 'text') return r[tipo](); /* a Folha manda em Latin-1 */ const b = Buffer.from(await r.arrayBuffer()), cs = /charset=([\w-]+)/i.exec(r.headers.get('content-type') || '')?.[1] || /encoding=["']([\w-]+)/i.exec(b.subarray(0, 200).toString('latin1'))?.[1] || 'utf-8'; return new TextDecoder(/8859-1|1252/i.test(cs) ? 'windows-1252' : 'utf-8').decode(b); };
async function coletar(ms = Date.now(), antes = null, ler = pega) {
  const o = { em: ms, fontes: { ...(antes?.fontes || {}) }, falhas: {} }, t = Math.floor(ms / 1000), F = 'https://firms.modaps.eosdis.nasa.gov/data/active_fire/', passo = async (k, f) => { try { o[k] = await f(); o.fontes[k] = ms; } catch (e) { o.falhas[k] = String(e?.message || e).slice(0, 80); if (antes?.[k]) o[k] = antes[k]; } };
  await Promise.all([
    passo('noticias', async () => { const r = await Promise.allSettled(JORNAIS.map((j) => ler(j[2]).then((x) => lerFeed(x, j, ms)))), fora = JORNAIS.filter((_, i) => r[i].status === 'rejected').map((j) => j[0]); if (fora.length > JORNAIS.length / 2) throw new Error('jornais fora: ' + fora.join(' ')); if (fora.length) o.falhas.jornais = fora.join(' '); const vis = new Set(); return [...r.flatMap((x) => (x.status === 'fulfilled' ? x.value : [])), ...(antes?.noticias || []).filter((x) => x.em > ms - 72 * H)].filter((x) => !vis.has(x.l) && vis.add(x.l)).sort((a, b) => b.em - a.em).slice(0, 140); }),
    passo('internet', async () => lerInternet(await ler(`https://api.ioda.inetintel.cc.gatech.edu/v2/signals/raw/country/CU?from=${t - 51 * 3600}&until=${t}&maxPoints=300`, 'json', 45000))),
    passo('calor', async () => { if (antes?.calor && ms - (antes.fontes?.calor || 0) < 25 * 6e4) { return antes.calor; } const c = await Promise.allSettled([['noaa-20', 'J1'], ['noaa-21', 'J2']].map(([s, p]) => ler(`${F}${s}-viirs-c2/csv/${p}_VIIRS_C2_Central_America_7d.csv`, 'text', 60000))), ok = c.filter((x) => x.status === 'fulfilled').map((x) => x.value); if (!ok.length) throw c[0].reason; const p = lerCalor(ok, ms); return { pontos: p.filter((x) => x.em > ms - 24 * H).sort((a, b) => b.mw - a.mw).slice(0, 150).map((x) => ({ ...x, mw: Math.round(x.mw) })), locais: calorNosLocais(p, JSON.parse(fs.readFileSync(LOCAIS, 'utf8')).locais, ms) }; }),
    passo('gps', async () => lerGps(await ler('https://api.adsb.lol/v2/point/22.3/-79.8/250', 'json'), antes?.gps?.bons, ms))
  ]);
  if (o.calor && o.calor === antes?.calor) o.fontes.calor = antes.fontes.calor; o.assuntos = assuntos(o.noticias || [], ms); if (!Object.values(o.fontes).includes(ms)) throw new Error('todas as fontes falharam: ' + JSON.stringify(o.falhas)); return o;
}
async function main(saida) { const antes = await pega(COPIA + '?t=' + Date.now(), 'json').catch(() => null), o = await coletar(Date.now(), antes); fs.writeFileSync(saida, JSON.stringify(o)); console.log('cuba', (o.noticias || []).length, 'notícias; internet', o.internet?.ping?.pct, o.internet?.bgp?.pct, '; calor', o.calor?.pontos.length, '; gps', o.gps?.n, o.gps?.ruins.length, JSON.stringify(o.falhas)); }
module.exports = { JORNAIS, TEMAS, tema, lerFeed, assuntos, lerInternet, lerCalor, calorNosLocais, lerGps, coletar, km, naIlha };
if (require.main === module) main(process.argv[2] || 'cuba.json').catch((e) => { console.error(e.message); process.exit(1); });
