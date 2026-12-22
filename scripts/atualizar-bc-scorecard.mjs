import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const JSON_PATH = path.resolve(__dirname, '../dados-publicos/bancos-centrais-scorecard.json');

/* ---------- v1693: preenchimento automático com o que o mercado espera ---------- */
const TV_HDR = { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json', Origin: 'https://www.tradingview.com', Referer: 'https://www.tradingview.com/' };
/* Nome do evento no calendário. O BCE usa a taxa de depósito, a que vale para o mercado. */
export const BCS = Object.freeze({
  COPOM: { pais: 'BR', iso: '076', meta: 3, tol: 1.5, rx: /^(BCB )?Interest Rate( Decision)?$/i },
  FOMC: { pais: 'US', iso: '840', meta: 2, tol: 0.5, rx: /^(Fed )?Interest Rate( Decision)?$/i },
  BCE: { pais: 'EU', iso: 'XM', meta: 2, tol: 0.5, rx: /^(ECB )?Deposit Facility Rate$/i, rx2: /^(ECB )?Interest Rate( Decision)?$/i },
  BOE: { pais: 'GB', iso: '826', meta: 2, tol: 1, rx: /^(BoE )?Interest Rate( Decision)?$/i },
  BOJ: { pais: 'JP', iso: '392', meta: 2, tol: 0.5, rx: /^(BoJ )?Interest Rate( Decision)?$/i },
});
/* Datas oficiais de 2027, para quando o calendário ainda não listou a reunião (BCE, Banco da Inglaterra e Banco do Japão). */
export const DATAS_OFICIAIS = Object.freeze({
  BCE: ['2027-02-04', '2027-03-18', '2027-04-29', '2027-06-10', '2027-07-22', '2027-09-09', '2027-10-28', '2027-12-16'],
  BOE: ['2027-02-04', '2027-03-18', '2027-04-29', '2027-06-17', '2027-07-29', '2027-09-16', '2027-11-04', '2027-12-16'],
  BOJ: ['2027-01-22', '2027-03-18', '2027-04-28', '2027-06-11', '2027-07-22', '2027-09-22', '2027-10-29', '2027-12-17'],
});
const nBr = (v, c = 2) => Number(v).toFixed(c).replace('.', ',').replace('-', '−'), perBr = (p) => (/^\d{4}-\d{2}$/.test(p || '') ? p.slice(5) + '/' + p.slice(0, 4) : p || '');
const fin = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
/** Texto único da decisão: serve para o previsto e para o realizado, então a comparação é exata. */
export function textoDecisao(movPb) { const m = Math.round(movPb); return Math.abs(m) < 3 ? 'manter' : `${m > 0 ? 'alta' : 'corte'} de ${Math.abs(m)} pb`; }
/** Eventos do calendário → decisões de um banco, em ordem. */
export function decisoesDoBanco(evs, def) {
  const le = (rx) => (evs || []).filter((e) => String(e?.country || def.pais) === def.pais && rx.test(String(e?.title || '').trim())).map((e) => ({ em: new Date(e.date).toISOString(), veio: fin(e.actual), esperado: fin(e.forecast), antes: fin(e.previous) }));
  let l = le(def.rx); if (!l.length && def.rx2) l = le(def.rx2);
  return [...new Map(l.map((x) => [x.em.slice(0, 10), x])).values()].sort((a, b) => a.em.localeCompare(b.em));
}
/** Placar do consenso publicado: só entra reunião com projeção, valor anterior e resultado na fonte. */
export function historicoConsenso(banco, l) {
  return l.filter((x) => x.veio != null && x.esperado != null && x.antes != null).map((x) => ({ banco, data: x.em.slice(0, 10), antes: x.antes, esperado: x.esperado, veio: x.veio, previsto: textoDecisao((x.esperado - x.antes) * 100), decisao: textoDecisao((x.veio - x.antes) * 100), acertou: Math.abs(x.esperado - x.veio) < 0.03 }));
}
/** Motivos, gatilhos e tom saem de contas sobre dados publicados, sem IA. */
export function leituraBanco(def, p, movPb = null) {
  const inf = p?.infl, real = p?.juroReal, ci = p?.ciclo, motivos = [], gatilhos = []; let nota = 0;
  if (Number.isFinite(inf?.v)) {
    const teto = def.meta + def.tol, dif = inf.v - def.meta; motivos.push(`Inflação em ${nBr(inf.v)}% em 12 meses (${perBr(inf.per)}), contra meta de ${nBr(def.meta, 0)}%`); nota += Math.max(-1, Math.min(1, dif / 1.5));
    if (Number.isFinite(inf.ant) && Math.abs(inf.v - inf.ant) >= 0.1) { motivos.push(`Inflação ${inf.v > inf.ant ? 'subindo' : 'caindo'}: era ${nBr(inf.ant)}% na leitura anterior`); nota += inf.v > inf.ant ? 0.3 : -0.3; }
    gatilhos.push(inf.v > teto ? `Inflação abaixo de ${nBr(teto, 1)}% abriria espaço para corte` : inf.v < def.meta ? `Inflação de volta acima de ${nBr(def.meta, 0)}% reduziria a chance de corte` : `Inflação acima de ${nBr(teto, 1)}% aumentaria a chance de alta`);
  }
  if (Number.isFinite(real?.v)) { motivos.push(`Juro acima da inflação: ${nBr(real.v)}% ao ano`); gatilhos.push(real.v >= 2 ? 'Atividade ou emprego fraco pesaria mais, porque o juro já está bem acima da inflação' : 'Atividade ou salários fortes pesariam mais, porque o juro está perto da inflação'); }
  if (ci?.ultima_decisao?.per) { const u = ci.ultima_decisao; motivos.push(`Último movimento: ${textoDecisao(u.pb)} em ${u.per.slice(5)}/${u.per.slice(0, 4)}`); if (ci.meses_sem_alteracao <= 3) nota += u.pb > 0 ? 0.4 : -0.4; }
  if (Number.isFinite(movPb)) nota += movPb > 5 ? 0.6 : movPb < -5 ? -0.6 : 0;
  return { motivos, gatilhos, tom: !motivos.length ? null : nota > 0.6 ? 'duro com a inflação' : nota < -0.6 ? 'aberto a cortes' : 'neutro, à espera de dados' };
}
/** Faixa-alvo oficial do Fed (FRED, diária): teto de hoje e a última mudança. */
export function fedOficial(series) {
  const s = (series?.DFEDTARU || []).filter((x) => Number.isFinite(x?.[1])); if (!s.length) return null; let i = s.length - 1; while (i > 0 && s[i - 1][1] === s[i][1]) i--;
  return { v: s.at(-1)[1], em: s.at(-1)[0], ...(i > 0 ? { mov: { pb: Math.round((s[i][1] - s[i - 1][1]) * 100), per: s[i][0].slice(0, 7) } } : {}) };
}
/** O arquivo por país é mensal e atrasa: juro acima da inflação e último movimento são refeitos com a taxa de hoje. */
function paisDeHoje(banco, pais, atual, l, fed) {
  if (!pais) return pais; const ef = banco === 'FOMC' ? atual - 0.125 : atual, inf = pais.infl?.v, u = [...l].reverse().find((x) => x.veio != null && x.antes != null && Math.abs(x.veio - x.antes) > 0.03), mov = banco === 'FOMC' && fed?.mov ? fed.mov : u ? { pb: Math.round((u.veio - u.antes) * 100), per: u.em.slice(0, 7) } : null, o = { ...pais };
  if (Number.isFinite(ef) && Number.isFinite(inf)) o.juroReal = { ...pais.juroReal, v: Math.round((((1 + ef / 100) / (1 + inf / 100)) - 1) * 10000) / 100 };
  if (mov && !(pais.ciclo?.ultima_decisao?.per > mov.per)) o.ciclo = { ...pais.ciclo, ultima_decisao: mov, meses_sem_alteracao: mov.per === pais.ciclo?.ultima_decisao?.per ? pais.ciclo.meses_sem_alteracao : 0 };
  return o;
}
/** Junta tudo para a próxima reunião de cada banco. */
export function proximaReuniao(banco, { l = [], pais = null, juros = null, agora = new Date(), datas = [], fed = null }) {
  const def = BCS[banco], hj = agora.toISOString().slice(0, 10), ev = l.find((x) => x.veio == null && Date.parse(x.em) > agora.getTime() - 6 * 36e5), data = ev?.em.slice(0, 10) || datas.find((d) => d >= hj) || null; if (!data) return null;
  const ultima = [...l].reverse().find((x) => x.veio != null), atual = (banco === 'FOMC' ? fed?.v : null) ?? ultima?.veio ?? ev?.antes ?? (banco === 'FOMC' ? fin(juros?.fed_prob?.faixa?.[1]) : null) ?? fin(pais?.juros?.v); let chances = null, mov = null, fonte = null;
  const pr = banco === 'COPOM' ? juros?.copom_prob?.reunioes?.find((r) => r.decisao === data) : banco === 'FOMC' ? juros?.fed_prob?.reunioes?.find((r) => r.decisao === data) : null;
  if (pr) { chances = (pr.cenarios || pr.chances || []).map((c) => ({ mov_pb: c.mov_pb, prob: c.prob })); mov = chances[0]?.mov_pb ?? null; fonte = banco === 'COPOM' ? 'Curva de DI da B3' : 'Futuros de fed funds (CBOT)'; }
  const cons = ev?.esperado != null && atual != null ? { taxa: ev.esperado, mov_pb: Math.round((ev.esperado - atual) * 100), fonte: 'Consenso de economistas (calendário do TradingView)' } : null;
  const fr = banco === 'COPOM' && juros?.focus?.reuniao && atual != null ? { taxa: juros.focus.reuniao.mediana, mov_pb: Math.round((juros.focus.reuniao.mediana - atual) * 100), data: juros.focus.reuniao.data, fonte: 'Focus, mediana dos economistas' } : null;
  if (mov == null && (cons || fr)) { mov = (cons || fr).mov_pb; fonte = (cons || fr).fonte; }
  const le = leituraBanco(def, paisDeHoje(banco, pais, atual, l, fed), mov);
  return { banco, data, em: ev?.em || null, taxa_atual: atual, decisao: mov == null ? null : textoDecisao(mov), mov_pb: mov, chance: chances?.[0]?.prob ?? null, chances, consenso: cons, focus: fr, fonte, ...le };
}
/** Trava a previsão até a decisão e confere depois. Nunca mexe em previsão de reunião que já passou. */
export function travarAutomatico(reunioes, proximas, porBanco, agora = new Date()) {
  const m = new Map((reunioes || []).map((r) => [r.id, r]));
  for (const p of Object.values(proximas)) { if (!p?.decisao) continue; const lim = Date.parse(p.em || p.data + 'T17:00:00Z'); if (agora.getTime() >= lim) continue; const id = `auto-${p.banco}-${p.data}`; m.set(id, { id, auto: true, banco: p.banco, dataReuniao: p.data, prev: { decisao: p.decisao, chance: p.chance, argumentos: p.motivos.join('. '), gatilhos: p.gatilhos.join('. '), tom: p.tom, fonte: p.fonte, travadoEm: agora.toISOString() } }); }
  for (const r of m.values()) { if (!r.auto || r.real) continue; const x = (porBanco[r.banco] || []).find((d) => d.em.slice(0, 10) === r.dataReuniao && d.veio != null && d.antes != null); if (x) r.real = { decisao: textoDecisao((x.veio - x.antes) * 100), taxa: x.veio, divulgadoEm: x.em, fonte: 'Resultado no calendário do TradingView' }; }
  return [...m.values()].sort((a, b) => String(b.dataReuniao).localeCompare(String(a.dataReuniao))).slice(0, 60);
}
async function calendarioBcs(agora = Date.now()) {
  const out = []; let ok = 0;
  /* A Selic não vem marcada como de alta importância: o Brasil é lido à parte, com todos os eventos. */
  for (const q of ['US,EU,GB,JP&minImportance=1', 'BR']) for (let t = agora - 560 * 864e5; t < agora + 130 * 864e5; t += 70 * 864e5) {
    try { const r = await fetch(`https://economic-calendar.tradingview.com/events?from=${encodeURIComponent(new Date(t).toISOString())}&to=${encodeURIComponent(new Date(t + 70 * 864e5).toISOString())}&countries=${q}`, { headers: TV_HDR, signal: AbortSignal.timeout(20000) }); if (!r.ok) continue; const j = await r.json(); ok++; out.push(...(Array.isArray(j?.result) ? j.result : [])); } catch { /* o próximo trecho segue */ }
  }
  return ok ? out : null;
}

export function normBcTxt(s) {
  return String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function pontuarBcPorCodigo(prev, real) {
  const tPrev = Date.parse(prev?.travadoEm || '');
  const tReal = Date.parse(real?.divulgadoEm || '');
  const valido = Number.isFinite(tPrev) && Number.isFinite(tReal) ? tPrev < tReal : false;
  const decPrev = normBcTxt(prev?.decisao);
  const decReal = normBcTxt(real?.decisao);
  const plcPrev = String(prev?.placar || '').replace(/\s+/g, '');
  const plcReal = String(real?.placar || '').replace(/\s+/g, '');
  const decisaoScore = (!decPrev || !decReal) ? 'pend' : (decPrev === decReal ? 'right' : 'wrong');
  const placarScore = (!plcPrev || !plcReal) ? 'pend' : (plcPrev === plcReal ? 'right' : 'wrong');
  return { valido, decisaoScore, placarScore };
}

/**
 * Pontuação determinística de texto (argumentos, gatilhos e tom) sem IA se auto-elogiando.
 * Compara palavras-chave relevantes (>= 4 letras) do previsto contra o texto oficial realizado.
 */
export function pontuarTextoPorPalavrasChave(prevTxt, realTxt) {
  const a = normBcTxt(prevTxt);
  const b = normBcTxt(realTxt);
  if (!a || !b) return 'pend';
  const stop = new Set(['para', 'com', 'que', 'uma', 'mais', 'menos', 'como', 'sobre', 'entre', 'apos', 'após', 'ante', 'pelo', 'pela', 'sendo', 'esta', 'está', 'esse', 'essa', 'isso']);
  const tokens = [...new Set(a.replace(/[^a-z0-9áéíóúâêôãõç\s-]/gi, ' ').split(/\s+/).filter((t) => t.length >= 4 && !stop.has(t)))];
  if (!tokens.length) return a === b ? 'right' : 'partly';
  const hits = tokens.filter((t) => b.includes(t)).length;
  const ratio = hits / tokens.length;
  if (ratio >= 0.6) return 'right';
  if (ratio >= 0.25) return 'partly';
  return 'wrong';
}

export function avaliarReuniaoAuto(rec) {
  if (!rec?.prev || !rec?.real) return rec;
  const sc = pontuarBcPorCodigo(rec.prev, rec.real);
  return {
    ...rec,
    valido: sc.valido,
    decisaoScore: sc.decisaoScore,
    placarScore: sc.placarScore,
    argScore: rec.argScore || pontuarTextoPorPalavrasChave(rec.prev?.argumentos, rec.real?.argumentos),
    gatScore: rec.gatScore || pontuarTextoPorPalavrasChave(rec.prev?.gatilhos, rec.real?.gatilhos || rec.real?.argumentos),
    tomScore: rec.tomScore || pontuarTextoPorPalavrasChave(rec.prev?.tom, rec.real?.tom),
    pontuadoPor: 'codigo-v1678',
  };
}

async function fetchSelicAtual() {
  try {
    const r = await fetch('https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados/ultimos/2?formato=json', { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const j = await r.json();
    const ult = Array.isArray(j) && j.length ? j[j.length - 1] : null;
    if (!ult?.valor) return null;
    return { valor: Number(String(ult.valor).replace(',', '.')), data: ult.data };
  } catch { return null; }
}

async function fetchFredUltimo(seriesId) {
  try {
    const r = await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(seriesId)}`, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const txt = await r.text();
    const lines = txt.trim().split('\n').slice(1).filter((l) => l && !l.endsWith(',.'));
    if (!lines.length) return null;
    const [data, val] = lines[lines.length - 1].split(',');
    const num = Number(val);
    return Number.isFinite(num) ? { valor: num, data } : null;
  } catch { return null; }
}

async function main() {
  const doc = JSON.parse(fs.readFileSync(JSON_PATH, 'utf8'));
  const antes = JSON.stringify(doc.reunioes);

  // Atualiza taxas oficiais de referência (COPOM/FOMC) e extras da Cadeia Macro (SLOOS / JGB 10Y)
  const [selic, fedHi, fedLo, sloos, jgb10y] = await Promise.all([
    fetchSelicAtual(),
    fetchFredUltimo('DFEDTARU'),
    fetchFredUltimo('DFEDTARL'),
    fetchFredUltimo('DRTSCILM'),
    fetchFredUltimo('IRLTLT01JPM156N'),
  ]);

  const taxas = { ...(doc.taxas_ref || {}) };
  if (selic) taxas.COPOM = { taxa: `${selic.valor.toFixed(2)}%`, data: selic.data, fonte: 'BCB SGS 432' };
  if (fedHi && fedLo) taxas.FOMC = { taxa: `${fedLo.valor.toFixed(2)}%–${fedHi.valor.toFixed(2)}%`, data: fedHi.data, fonte: 'FRED DFEDTARL/DFEDTARU' };
  if (Object.keys(taxas).length) doc.taxas_ref = taxas;

  const extras = { ...(doc.macro_extras || {}) };
  if (sloos) extras.sloos = { valor: sloos.valor, data: sloos.data, fonte: 'FRED DRTSCILM' };
  if (jgb10y) extras.jgb10y = { valor: jgb10y.valor, data: jgb10y.data, fonte: 'FRED IRLTLT01JPM156N' };
  if (Object.keys(extras).length) doc.macro_extras = extras;

  // v1693: próxima reunião, chances do mercado, consenso, placar e trava automática. Fonte fora do ar: fica o que já estava salvo.
  try {
    const { coletarJuros } = await import('../cloudflare/diario-noticias/juros.mjs'), { COPOM } = await import('../cloudflare/diario-noticias/juros.mjs'), { FOMC_DATAS } = await import('../cloudflare/diario-noticias/juros-decisoes-v1456.mjs');
    const [evs, juros] = await Promise.all([calendarioBcs(), coletarJuros().catch((e) => { console.log('juros:', e?.message || e); return null; })]);
    let paises = {}; try { paises = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../dados-publicos/macro-global.json'), 'utf8')).paises; } catch { /* segue sem os motivos */ }
    let fed = null; try { fed = fedOficial(JSON.parse(fs.readFileSync(path.resolve(__dirname, '../dados-publicos/fred-eua.json'), 'utf8')).series); } catch { /* segue com o calendário */ }
    const agora = new Date(), porBanco = {}, prox = {}; for (const [b, def] of Object.entries(BCS)) { porBanco[b] = evs ? decisoesDoBanco(evs, def) : []; prox[b] = proximaReuniao(b, { l: porBanco[b], pais: paises[def.iso], juros, agora, datas: b === 'COPOM' ? COPOM.map((r) => r[1]) : b === 'FOMC' ? FOMC_DATAS : DATAS_OFICIAIS[b] || [], fed }) || doc.proximas?.[b] || null; }
    const h = Object.entries(porBanco).flatMap(([b, l]) => historicoConsenso(b, l)); if (h.length) doc.historico = h.sort((a, b) => b.data.localeCompare(a.data)).slice(0, 80);
    doc.taxas_hoje = { ...(doc.taxas_hoje || {}), ...Object.fromEntries(Object.entries(porBanco).map(([b, l]) => [b, [...l].reverse().find((x) => x.veio != null)]).filter((x) => x[1]).map(([b, x]) => [b, { v: x.veio, em: x.em.slice(0, 10) }])), ...(fed ? { FOMC: { v: fed.v, em: fed.em } } : {}) };
    doc.proximas = prox; doc.reunioes = travarAutomatico(doc.reunioes, prox, porBanco, agora);
    for (const [b, def] of Object.entries(BCS)) if (evs && !porBanco[b].length) console.log(`[bc] ${b} sem evento. Títulos parecidos:`, [...new Set(evs.filter((e) => e.country === def.pais && /rate|selic|taxa/i.test(e.title || '')).map((e) => e.title))].slice(0, 12).join(' | '));
    for (const [b, p] of Object.entries(prox)) console.log(`[bc] ${b}: ${p ? `${p.data} · hoje ${p.taxa_atual}% · ${p.decisao || 'sem projeção ainda'} ${p.chance ?? ''} · ${p.fonte || ''}` : 'sem data'} · histórico ${(doc.historico || []).filter((x) => x.banco === b).length}`);
  } catch (e) { console.log('[bc] automático falhou:', e?.message || e); }

  // Recalcula pontuação determinística de todas as reuniões com prev + real
  doc.reunioes = (Array.isArray(doc.reunioes) ? doc.reunioes : []).map((rec) => avaliarReuniaoAuto(rec));

  const mudou = antes !== JSON.stringify(doc.reunioes) || Object.keys(taxas).length > 0 || Object.keys(extras).length > 0;
  if (mudou) {
    doc.atualizado_em = new Date().toISOString();
    fs.writeFileSync(JSON_PATH, JSON.stringify(doc, null, 2) + '\n', 'utf8');
    console.log(`Scorecard atualizado (${doc.bancos.length} BCs, ${doc.reunioes.length} reuniões).`);
  } else {
    console.log('Sem alterações no scorecard.');
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error('Erro ao atualizar scorecard de BCs:', err);
    process.exit(1);
  });
}
