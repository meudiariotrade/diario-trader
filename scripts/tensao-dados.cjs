'use strict';
/* v1733 — Dados da tela TENSAO, sem Supabase e sem chave:
 *  - navios por dia nas passagens que mexem com petróleo e frete (FMI, PortWatch; chega com alguns dias de atraso);
 *  - termômetro de tensão no mundo (índice GPR diário, de notícias de jornal; atualiza na segunda) e o que os ativos fizeram depois de cada pico;
 *  - catálogo das apostas do Polymarket que o servidor acompanha (só leitura) e o histórico delas.
 * tensao.json vai para a tela; tensao-servidor.json é a versão curta que o Worker lê.
 * A regra do pico foi escolhida antes de medir. Não ajuste a regra para o resultado ficar bonito. */
const fs = require('node:fs'), path = require('node:path');
const PUB = path.join(__dirname, '../dados-publicos'), UA = { 'User-Agent': 'DiarioTrader/1.0 (uso pessoal)', Accept: '*/*' }, DIA = 864e5;
const med = (v) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null), dp = (v) => { const m = med(v); return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, v.length - 1)); }, r = (v, c = 1) => (v == null || !Number.isFinite(v) ? null : +v.toFixed(c));
async function pega(u, tipo = 'json') { let e; for (let i = 0; i < 4; i++) { try { const x = await fetch(u, { headers: UA, signal: AbortSignal.timeout(60000) }); if (x.ok) return await x[tipo](); e = new Error('HTTP ' + x.status + ' ' + u.slice(0, 100)); if (x.status >= 400 && x.status < 429) break; } catch (y) { e = y; } await new Promise((f) => setTimeout(f, 2500 * (i + 1))); } throw e; }

/* ---------- navios ---------- */
/** [id do FMI, chave, nome, região da tela, para que serve, latitude, longitude] */
const PASSAGENS = [
  ['chokepoint6', 'ormuz', 'Estreito de Ormuz', 'ormuz', 'saída do petróleo do Golfo Pérsico', 26.55, 56.4], ['chokepoint4', 'babel', 'Bab el-Mandeb', 'marverm', 'porta do Mar Vermelho', 12.6, 43.35], ['chokepoint1', 'suez', 'Canal de Suez', 'marverm', 'atalho entre a Ásia e a Europa', 30.6, 32.35],
  ['chokepoint7', 'boaesp', 'Cabo da Boa Esperança', 'marverm', 'desvio de quem foge do Mar Vermelho', -34.8, 18.4], ['chokepoint2', 'panama', 'Canal do Panamá', 'caribe', 'liga o Atlântico ao Pacífico', 9.1, -79.7], ['chokepoint3', 'bosforo', 'Estreito de Bósforo', 'negro', 'saída de grãos e petróleo do Mar Negro', 41.1, 29.05], ['chokepoint11', 'taiwan', 'Estreito de Taiwan', 'taiwan', 'rota dos chips e do comércio da China', 24.5, 119.5]
];
/** s: [[data, total, petroleiros]] em ordem. Queda ou alta só vira sinal com 30% de diferença e 10 navios por dia: com 4 navios, um a mais não quer dizer nada. */
function resumoNavios(s) {
  if (s.length < 420) return null; const f = (a, b, k) => med(s.slice(a, b).map((x) => x[k])), n = s.length, m7 = f(n - 7, n, 1), m28 = f(n - 35, n - 28 + 21, 1), ano = f(n - 372, n - 365, 1), a = s.filter((x) => x[0] >= '2019-01-01' && x[0] < '2023-01-01'), dif = m7 - m28;
  return { ate: s.at(-1)[0], m7: r(m7), t7: r(f(n - 7, n, 2)), m28: r(m28), ano: r(ano), antes: r(med(a.map((x) => x[1]))), tAntes: r(med(a.map((x) => x[2]))), sinal: Math.abs(dif) < 10 ? 0 : m7 <= m28 * 0.7 ? -1 : m7 >= m28 * 1.3 ? 1 : 0 };
}
const semanal = (s, k, desde) => { const o = []; for (let i = s.length - 1; i >= 6; i -= 7) if (s[i][0] >= desde) o.push([s[i][0], r(med(s.slice(i - 6, i + 1).map((x) => x[k])))]); return o.reverse(); };
async function navios() {
  const B = 'https://services9.arcgis.com/weJ1QsnbMYJlCHdG/arcgis/rest/services/Daily_Chokepoints_Data/FeatureServer/0/query?f=json&outFields=date,n_total,n_tanker&orderByFields=date&resultRecordCount=1000&where=', o = [];
  for (const [id, k, nome, reg, serve, la, lo] of PASSAGENS) {
    const s = []; for (let i = 0; i < 12; i++) { let j = null; for (let k = 0; k < 3; k++) { j = await pega(B + encodeURIComponent(`portid='${id}'`) + '&resultOffset=' + i * 1000).catch((e) => ({ error: e.message })); if (!j?.error && (i > 0 || (j.features || []).length)) break; await new Promise((ok) => setTimeout(ok, 5000 * (k + 1))); } /* v1791: o ArcGIS às vezes devolve erro com HTTP 200 ou lista vazia; tenta 3 vezes */ const l = j?.features || []; for (const { attributes: a } of l) if (/^\d{4}-\d\d-\d\d$/.test(a.date) && Number.isFinite(a.n_total)) s.push([a.date, a.n_total, a.n_tanker ?? 0]); if (l.length < 1000) break; }
    s.sort((a, b) => (a[0] < b[0] ? -1 : 1)); const x = resumoNavios(s); if (!x || Date.now() - Date.parse(x.ate) > 30 * DIA) { console.log('fora:', nome, s.length, x?.ate); continue; } o.push({ k, nome, reg, serve, la, lo, ...x, s: semanal(s, 1, '2023-01-01') });
  }
  if (o.length < 5) throw new Error('PortWatch: poucas passagens'); return o;
}

/* ---------- termômetro ---------- */
/** Pico: média de 7 dias acima da média dos 365 dias anteriores + 2 desvios, sem outro dia de pico nos 60 dias antes. s: [[data, valor]]. */
function picos(s) {
  const m7 = s.map((_, i) => (i < 6 ? null : med(s.slice(i - 6, i + 1).map((x) => x[1])))), o = []; let ult = -1e9;
  for (let i = 371; i < s.length; i++) { const j = m7.slice(i - 365, i), m = med(j), d = dp(j); if (m7[i] >= m + 2 * d) { if (i - ult > 60) o.push(s[i][0]); ult = i; } } return { m7, datas: o };
}
/** O que o ativo fez depois de cada pico, contra um período qualquer do mesmo tamanho. A compra é no 2º pregão depois do dia do pico. */
function depois(serie, datas, h) {
  const g = (i) => serie[i + h] && serie[i][1] > 0 ? (serie[i + h][1] / serie[i][1] - 1) * 100 : null, v = []; for (const x of datas) { if (x < serie[0][0]) continue; const i = serie.findIndex((y) => y[0] > x) + 1; if (i < 1) continue; const q = g(i); if (q != null) v.push(q); }
  const base = med(serie.map((_, i) => g(i)).filter((x) => x != null)); if (v.length < 20) return { n: v.length }; const m = med(v), meio = v.length >> 1;
  return { n: v.length, m: r(m), base: r(base), subiu: Math.round((v.filter((x) => x > 0).length / v.length) * 100), t: r((m - base) / (dp(v) / Math.sqrt(v.length))), a: r(med(v.slice(0, meio)) - base), b: r(med(v.slice(meio)) - base) };
}
/** São 24 contas (8 ativos × 3 prazos): com t = 2, uma ou duas passariam por sorte. Por isso o corte aqui é 3, com as duas metades do período do mesmo lado. */
const passou = (x) => x.n >= 20 && Math.abs(x.t) >= 3 && x.a * x.b > 0;
const ATIVOS = [['brent', 'Petróleo Brent', 'fred:DCOILBRENTEU', '1987'], ['ouro', 'Ouro', 'yahoo:GC=F', '2000'], ['dolar', 'Dólar em reais', 'fred:DEXBZUS', '1999-02'], ['ibov', 'Ibovespa', 'yahoo:^BVSP', '1995'], ['spx', 'S&P 500', 'yahoo:^GSPC', '1986'], ['petr4', 'PETR4', 'yahoo:PETR4.SA', '2000'], ['lmt', 'Lockheed Martin', 'yahoo:LMT', '1986'], ['noc', 'Northrop Grumman', 'yahoo:NOC', '1986']];
async function serieDe(f) {
  const [o, id] = f.split(':'); if (o === 'fred') return (await pega('https://fred.stlouisfed.org/graph/fredgraph.csv?id=' + id, 'text')).trim().split(/\r?\n/).slice(1).map((l) => l.split(',')).map((c) => [c[0], Number(c[1])]).filter((c) => c[1] > 0);
  const x = (await pega(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(id)}?period1=473385600&period2=${Math.floor(Date.now() / 1000)}&interval=1d`)).chart.result[0], c = x.indicators.adjclose?.[0]?.adjclose || x.indicators.quote[0].close; return x.timestamp.map((t, i) => [new Date(t * 1000).toISOString().slice(0, 10), c[i]]).filter((y) => y[1] > 0);
}
async function termometro(csv) {
  const s = fs.readFileSync(csv, 'utf8').trim().split(/\r?\n/).map((l) => l.split(',')).filter((c) => /^\d{4}-\d\d-\d\d$/.test(c[0]) && Number(c[1]) > 0).map((c) => [c[0], Number(c[1])]); if (s.length < 14000 || Date.now() - Date.parse(s.at(-1)[0]) > 25 * DIA) throw new Error('GPR velho ou curto: ' + s.length + ' ' + s.at(-1)?.[0]);
  const { m7, datas } = picos(s), n = s.length, ano = m7.slice(n - 366, n - 1), m = med(ano), d = dp(ano), est = [];
  for (const [k, nome, f, de] of ATIVOS) { try { const x = (await serieDe(f)).filter((y) => y[0] >= de), l = { k, nome, de: x[0][0].slice(0, 4), h: { 5: depois(x, datas, 5), 20: depois(x, datas, 20), 60: depois(x, datas, 60) } }; l.passou = Object.values(l.h).some(passou); est.push(l); console.log(nome, JSON.stringify(l.h)); } catch (e) { console.log('sem', nome, e.message); } } if (est.length < 5) throw new Error('Preços: poucos ativos');
  return { ate: s.at(-1)[0], m7: r(m7[n - 1], 0), ano: r(m, 0), corte: r(m + 2 * d, 0), alto: m7[n - 1] >= m + 2 * d, pos: Math.round((m7.slice(371).filter((x) => x <= m7[n - 1]).length / (n - 371)) * 100), desde: s[0][0].slice(0, 4), s: s.map((x, i) => [x[0], r(m7[i], 0)]).filter((x, i) => i >= n - 1100 && (n - 1 - i) % 4 === 0), picos: datas, estudo: est, perto: est.flatMap((l) => Object.entries(l.h).map(([h, x]) => ({ nome: l.nome, h: +h, ...x }))).filter((x) => x.t != null).sort((a, b) => Math.abs(b.t) - Math.abs(a.t))[0] };
}

/* ---------- apostas ---------- */
const MES = { january: 'janeiro', february: 'fevereiro', march: 'março', april: 'abril', may: 'maio', june: 'junho', july: 'julho', august: 'agosto', september: 'setembro', october: 'outubro', november: 'novembro', december: 'dezembro' };
/** "until December 31" em inglês → "31 de dezembro de 2026", pelo prazo do mercado (hora de Nova York). */
const prazo = (iso, agora = Date.now()) => { const t = new Date(Date.parse(iso) - 6 * 36e5).toISOString().slice(0, 10).split('-'); return `${+t[2]} de ${Object.values(MES)[+t[1] - 1]}` + (t[0] === String(new Date(agora).getUTCFullYear()) ? '' : ' de ' + t[0]); };
/** [chave, região, busca, pergunta aceita, texto em português, +1 = subir é mais tensão, −1 = subir é menos, quantos prazos (2 se não disser)] */
const TEMAS = [
  ['cuba-ataque', 'cuba', 'us strike cuba', /^(US|U\.S\.) (strike|military action) (on|against) Cuba by /i, 'EUA atacam Cuba', 1], ['cuba-invasao', 'cuba', 'us invade cuba', /^Will the (US|U\.S\.) invade Cuba\b/i, 'EUA invadem Cuba', 1],
  ['ira-invasao', 'ormuz', 'us invade iran', /^Will the (US|U\.S\.) invade Iran\b/i, 'EUA invadem o Irã', 1], ['ormuz-normal', 'ormuz', 'strait of hormuz traffic returns to normal', /^Strait of Hormuz traffic returns to normal by /i, 'Ormuz volta ao normal', -1],
  ['babel-fecha', 'marverm', 'bab el-mandeb closed', /^Bab el-Mandeb Strait effectively closed by /i, 'Bab el-Mandeb fecha', 1], ['taiwan-invasao', 'taiwan', 'china invade taiwan', /^Will China invade Taiwan by /i, 'China invade Taiwan', 1],
  ...[['Kramatorsk', 'Kramatorsk', 'Kramatorsk'], ['Zaporizh(?:zh)?ia', 'Zaporizhia', 'Zaporíjia'], ['Kharkiv', 'Kharkiv', 'Kharkiv']].map(([re, q, n]) => ['avanco-' + q.toLowerCase(), 'negro', 'will russia enter ' + q, new RegExp('^Will Russia enter ' + re + ' by ', 'i'), 'Rússia entra em ' + n, 1, 1]),
  ['russia-ue', 'russia', 'russia military action against an eu country', /^Russia military action against an EU country by /i, 'Rússia usa força contra país da União Europeia', 1], ['russia-outro', 'russia', 'will russia invade another country', /^Will Russia invade another country\b/i, 'Rússia invade outro país', 1], ['russia-otan', 'russia', 'will russia invade a nato country', /^Will Russia invade a NATO country\b/i, 'Rússia invade país da Otan', 1], ['otan-art4', 'russia', 'nato article 4', /^Another NATO Article 4 invocation by /i, 'País da Otan pede reunião de emergência (Artigo 4)', 1], ['missil-ue', 'russia', 'russian missile or drone impact in an eu country', /^Russian missile or drone impact in an EU country by /i, 'Míssil ou drone russo atinge a União Europeia', 1], ['russia-mobiliza', 'russia', 'will russia announce a new forced mobilization', /^Will Russia announce a new forced mobilization by /i, 'Rússia convoca nova mobilização', 1],
  ['ucrania-tregua', 'negro', 'russia ukraine ceasefire', /^Russia x Ukraine ceasefire by /i, 'Trégua entre Rússia e Ucrânia', -1], ['otan-russia', 'russia', 'nato russia military clash', /^NATO x Russia military clash by /i, 'Choque militar entre Otan e Rússia', 1]
];
const arr = (v) => { try { return Array.isArray(v) ? v : JSON.parse(v); } catch { return []; } };
/** Mercados abertos do tema: o de prazo mais perto (3 dias ou mais) e o seguinte. Mercado parado (menos de US$ 10 mil no total) não entra. */
function escolhe(tema, eventos, agora) {
  const v = new Map(); for (const e of eventos) for (const m of e.markets || []) if (tema[3].test(String(m.question || '').trim()) && !m.closed && m.active !== false && Date.parse(m.endDate) - agora > 3 * DIA && Number(m.volume) >= 1e4 && arr(m.outcomes)[0] === 'Yes' && Number.isFinite(Number(arr(m.outcomePrices)[0]))) v.set(String(m.id), { id: String(m.id), tok: arr(m.clobTokenIds)[0] || '', slug: e.slug, fim: m.endDate, p: r(Number(arr(m.outcomePrices)[0]) * 100), vol: Math.round(Number(m.volume)) });
  const porFim = new Map(); for (const m of [...v.values()].sort((a, b) => b.vol - a.vol)) if (!porFim.has(m.fim.slice(0, 10))) porFim.set(m.fim.slice(0, 10), m); const l = [...porFim.values()].sort((a, b) => Date.parse(a.fim) - Date.parse(b.fim)); /* um prazo só: o primeiro que ainda está em aberto (2% ou mais) */ return (tema[6] === 1 ? [l.find((m) => m.p >= 2) || l[0]].filter(Boolean) : l.slice(0, 2)).map((m) => ({ ...m, k: tema[0], reg: tema[1], nome: `${tema[4]} até ${prazo(m.fim, agora)}`, sent: tema[5] }));
}
/** Uma leitura por dia (vale a última), 180 dias. Se a fonte parar de dar o histórico, ele continua crescendo com as nossas leituras. */
const junta = (l) => [...new Map(l).entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(-180);
async function apostas(ant) {
  const o = []; for (const t of TEMAS) { try { const j = await pega('https://gamma-api.polymarket.com/public-search?limit_per_type=12&events_status=active&q=' + encodeURIComponent(t[2])), l = escolhe(t, j.events || [], Date.now()); if (!l.length) console.log('sem aposta aberta:', t[0]); for (const m of l) { let h = []; try { const x = await pega(`https://data-api.polymarket.com/v2/prices-history?token_id=${m.tok}&interval=max&bucket_seconds=43200`); h = (x.data || []).map((y) => [Number(y.t ?? y.timestamp ?? y.time), Number(y.p ?? y.price)]).filter((y) => y[0] > 1e9 && y[1] >= 0 && y[1] <= 1).sort((a, b) => a[0] - b[0]).map((y) => [new Date(y[0] * 1000).toISOString().slice(0, 10), r(y[1] * 100)]); if (!h.length) console.log('histórico vazio', JSON.stringify(x).slice(0, 200)); } catch (e) { console.log('histórico', e.message.slice(0, 60)); } m.s = junta([...(ant?.find((y) => y.id === m.id)?.s || []), ...h, [new Date().toISOString().slice(0, 10), m.p]]); delete m.tok; o.push(m); console.log(m.nome, m.p + '%', m.vol, m.s.length); } } catch (e) { console.log('sem', t[0], e.message); } } return o;
}
async function main() {
  const ant = (() => { try { return JSON.parse(fs.readFileSync(path.join(PUB, 'tensao.json'), 'utf8')); } catch { return {}; } })(), out = { versao: 1733, gerado_em: new Date().toISOString() }, falhas = [];
  for (const [k, f] of [['navios', navios], ['termometro', () => termometro(process.env.GPR_CSV || '/tmp/gpr.csv')], ['apostas', () => apostas(ant.apostas)]]) { try { out[k] = await f(); if (Array.isArray(out[k]) && !out[k].length) throw new Error('vazio'); } catch (e) { falhas.push(k + ': ' + e.message); if (ant[k]) out[k] = ant[k]; } } // fonte fora: fica a última leitura boa, com a data dela à vista
  if (!out.navios || !out.termometro) throw new Error(falhas.join(' | ')); fs.writeFileSync(path.join(PUB, 'tensao.json'), JSON.stringify(out));
  fs.writeFileSync(path.join(PUB, 'tensao-servidor.json'), JSON.stringify({ gerado_em: out.gerado_em, apostas: (out.apostas || []).map(({ id, k, reg, nome, sent, fim, slug }) => ({ id, k, reg, nome, sent, fim, slug })), navios: out.navios.map(({ k, nome, reg, sinal, m7, m28, ate }) => ({ k, nome, reg, m7, m28, ate, liga: k === 'boaesp' ? sinal > 0 : sinal < 0 })) /* mais navio no Cabo = gente fugindo do Mar Vermelho */ }));
  console.log('ok', fs.statSync(path.join(PUB, 'tensao.json')).size, 'bytes'); if (falhas.length) { const soNavios = falhas.every((x) => x.startsWith('navios:')), ate = Date.parse(out.navios?.[0]?.ate || ''); if (soNavios && Date.now() - ate < 10 * DIA) console.log('::warning::' + falhas.join(' | ') + ' (ficou a leitura de ' + out.navios[0].ate + ')'); else { console.error('Falhas:', falhas.join(' | ')); process.exitCode = 1; } } // v1791: só o PortWatch fora, com dado recente guardado, não deixa a rotina vermelha
}
module.exports = { PASSAGENS, TEMAS, ATIVOS, resumoNavios, picos, depois, passou, escolhe, prazo, junta };
if (require.main === module) main().catch((e) => { console.error('Falha:', e.message); process.exit(1); });
