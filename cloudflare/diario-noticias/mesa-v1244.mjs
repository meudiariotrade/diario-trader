/* v1244 — Mesa de notícias: em cima dos eventos já agrupados (/v2/eventos), dá uma NOTA de importância (0–100)
 * calculada por regras visíveis (código calcula) e pede à IA da Cloudflare só o texto (resumo, por que importa,
 * título em português). Nada no Supabase. Guarda em KV (diario:mesa:v1) e serve em /v1/mesa.
 * A nota nunca vem da IA; sem IA o card mostra só fatos e fontes. */

import { gravarQuente, lerQuente } from './kv-quente-v1791.mjs';
import { FONTES_V1448, inglesV1448 } from './noticias-fontes-v1448.mjs';
export const MESA_KV = 'diario:mesa:v1';
/** Corte padrão para notificação (o app permite mudar). */
export const CORTE_PUSH = 60;
const MODELO = '@cf/meta/llama-3.1-8b-instruct-fp8-fast';
const MAX_ITENS = 80, MAX_IA_POR_RODADA = 6, CORTE_IA = 35;

const sem = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const ts = x => { const v = Date.parse(x || ''); return Number.isFinite(v) ? v : 0; };
const curto = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);

/* Termos com peso e o motivo que aparece no card. Nível 1 = dado/decisão que move juros, câmbio e índice. */
export const REGRAS = Object.freeze([
  { p: 36, motivo: 'decisão ou dado macro de primeira linha', re: /\b(copom|selic|ipca|caged|pib|payroll|nonfarm|cpi|pce|fomc|decisao do fed|fed (?:sobe|corta|mantem)|juros nos eua|taxa de juros|rate decision|jobs report)\b/ },
  { p: 30, motivo: 'fala de autoridade monetária ou fiscal', re: /\b(galipolo|haddad|campos neto|powell|lagarde|banco central|bc do brasil|tesouro nacional|ministro da fazenda|arcabouco|meta fiscal|ldo|orcamento de 20\d\d)\b/ },
  { p: 20, motivo: 'fato relevante ou resultado de empresa', re: /\b(fato relevante|material fact|resultado trimestral|balanco do|lucro (?:liquido|de)|guidance|earnings|8 k|recompra|dividendos? extraordinario|oferta de acoes|follow on)\b/ },
  { p: 16, motivo: 'choque geopolítico ou de commodity', re: /\b(guerra|ataque|sancao|sancoes|tarifa|tarifas|opep|opec|embargo|cessar fogo|minerio de ferro|petroleo dispara|petroleo despenca|brent)\b/ },
  { p: 26, motivo: 'presidente de grande banco ou empresa falando', re: /\b(trabuco|milton maluhy|maluhy|marcelo noronha|noronha|andre esteves|tarciana|presidente d[oa] (?:itau|bradesco|santander|banco do brasil|btg|petrobras|vale)|ceo d[aoe] (?:itau|bradesco|santander|petrobras|vale|btg))\b/ },
  { p: 12, motivo: 'entrevista, coletiva ou conferência', re: /\b(entrevista|coletiva|conferencia|diz presidente|afirma presidente|ceo d[aoe])\b/ },
  { p: 12, motivo: 'rating, rebaixamento ou risco de crédito', re: /\b(rating|rebaixa|rebaixamento|eleva nota|grau de investimento|moody s|fitch|s p global|default|recuperacao judicial)\b/ },
  { p: 12, motivo: 'câmbio e juros', re: /\b(juros (?:altos|alta|baixos|em queda|vao cair|vao subir)|corte de juros|alta de juros|dolar (?:dispara|sobe|cai|recua|fecha)|real se (?:valoriza|desvaloriza)|di futuro|curva de juros|treasur(?:y|ies)|yield)\b/ },
]);
const AO_VIVO = /\b(ao vivo|live|fala agora|discursa|discurso|coletiva|entrevista|audiencia|depoimento|participa de|conferencia|painel)\b/;

/** Nota determinística (0–100) e os motivos que a explicam. */
export function notaEvento(e, agora = Date.now()) {
  const txt = ' ' + sem(e.titulo) + ' ';
  let nota = e.prioridade === 'alta' ? 30 : e.prioridade === 'media' ? 18 : 8;
  const motivos = [e.prioridade === 'alta' ? 'prioridade alta na coleta' : e.prioridade === 'media' ? 'tema de política econômica' : null].filter(Boolean);
  const usadas = new Set();
  for (const r of REGRAS) if (r.re.test(txt) && !usadas.has(r.motivo)) { nota += r.p; usadas.add(r.motivo); motivos.push(r.motivo); }
  const fontes = new Set((e.fontes || []).map(f => sem(f.nome || f.fonte || (String(f.url || '').match(/^https?:\/\/(?:www\.)?([^/]+)/) || [])[1] || '')).filter(Boolean));
  const extra = Math.min(24, Math.max(0, fontes.size - 1) * 6);
  if (extra) { nota += extra; motivos.push(fontes.size + ' fontes diferentes publicaram'); }
  const diretos = [...new Set([...(e.relacoes?.diretos || []), ...(e.tickers || [])].map(x => String(x).toUpperCase()))].filter(x => /^[A-Z0-9.^_-]{2,12}$/.test(x));
  if (diretos.length) { nota += Math.min(15, diretos.length * 5); motivos.push('cita ' + diretos.slice(0, 4).join(', ')); }
  const idade = agora - ts(e.ultimaAtualizacao);
  if (idade >= 0 && idade <= 30 * 60000) { nota += 10; motivos.push('publicado nos últimos 30 min'); }
  else if (idade >= 0 && idade <= 2 * 3600000) nota += 5;
  return { nota: Math.max(0, Math.min(100, Math.round(nota))), motivos, diretos, nFontes: fontes.size, aoVivo: AO_VIVO.test(txt) };
}

// Sem título e sem resumo = texto não veio; tenta de novo (até 3 vezes por notícia).
const PROMPT_V = 2; // muda quando as instruções da IA mudam: textos antigos são reescritos
function semIA(item) { if (!item.ia || item.ia.v !== PROMPT_V) return true; return !item.ia.titulo_pt && !item.ia.resumo && (item.ia.tentativas || 0) < 3; }
/** A Workers AI devolve o texto em formatos diferentes conforme o modelo/versão: string, objeto já em JSON ou no padrão OpenAI. */
export function lerJsonIA(r) {
  const cand = [r?.response, r?.result?.response, r?.choices?.[0]?.message?.content, r?.result?.choices?.[0]?.message?.content, r];
  for (const c of cand) {
    if (c && typeof c === 'object' && !Array.isArray(c) && ('titulo_pt' in c || 'resumo' in c || 'porque' in c)) return c;
    if (typeof c === 'string') { const m = c.match(/\{[\s\S]*\}/); if (m) { try { return JSON.parse(m[0]); } catch {} } }
  }
  return {};
}

async function interpretar(env, item) {
  if (!env.AI || typeof env.AI.run !== 'function') return null;
  const fontes = item.fontes.slice(0, 4).map(f => '- ' + (f.nome || '') + ': ' + (f.titulo || item.titulo)).join('\n');
  const sistema = 'Você é editor de uma mesa de notícias de mercado brasileira. Escreva em português do Brasil, frases curtas, sem adjetivos vagos e sem inventar números. Use só o que está no título e nas fontes. Se algo não estiver nas fontes, não afirme. Responda apenas JSON válido.\n' +
    'Glossário obrigatório: payroll/nonfarm payrolls = relatório oficial de emprego dos EUA (vagas criadas fora do setor agrícola), nunca "pagamento de salários"; CAGED = saldo de empregos formais do Brasil; Copom/Selic = juros do Banco Central do Brasil; FOMC/Fed funds = juros do Fed; CPI = inflação ao consumidor dos EUA; IPCA = inflação oficial do Brasil; DI = juros futuros brasileiros; Treasuries/yields = juros dos títulos do Tesouro americano; WIN = minicontrato de Ibovespa; WDO = minicontrato de dólar; fato relevante = comunicado obrigatório de empresa à CVM.\n' +
    'Em "porque", explique o canal concreto (ex.: emprego fraco nos EUA reduz a chance de alta de juros do Fed, o que costuma enfraquecer o dólar contra moedas como o real). Nunca escreva frases genéricas como "isso importa para quem opera" ou "afeta a rentabilidade dos investimentos".';
  const pedido = 'Notícia: ' + item.titulo + '\nTema: ' + (item.tema || '-') + '\nAtivos citados: ' + (item.ativos.join(', ') || '-') + '\nFontes:\n' + fontes +
    '\n\nDevolva JSON: {"titulo_pt":"título em português (até 110 caracteres)","resumo":"o que aconteceu, até 2 frases","porque":"por que importa para quem opera índice, dólar, juros ou ações brasileiras, até 2 frases, sem prever direção","acompanhar":"o que observar a seguir, 1 frase curta ou vazio"}';
  let timer;
  try {
    const r = await Promise.race([
      env.AI.run(MODELO, { messages: [{ role: 'system', content: sistema }, { role: 'user', content: pedido }], max_tokens: 420, temperature: 0.1 }),
      new Promise((_, rej) => { timer = setTimeout(() => rej(Error('tempo')), 12000); }),
    ]);
    const j = lerJsonIA(r);
    const limpa = (s, n) => curto(String(s || '').replace(/\d{1,3}(?:[.,]\d+)?\s?%/g, m => item.titulo.includes(m) ? m : ''), n);
    return { titulo_pt: curto(j.titulo_pt, 140) || null, resumo: limpa(j.resumo, 320), porque: limpa(j.porque, 320), acompanhar: limpa(j.acompanhar, 180), em: new Date().toISOString(), modelo: MODELO };
  } catch { return null; } finally { clearTimeout(timer); }
}

/* ---------- E2: reação medida (código calcula; nada estimado pela IA) ---------- */
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36';
export const SERIES = Object.freeze([{ k: 'ibov', nome: 'Ibovespa', sym: '^BVSP' }, { k: 'dolar', nome: 'Dólar', sym: 'BRL=X' }]);
async function velas(fetcher, sym) {
  const r = await fetcher('https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(sym) + '?range=5d&interval=5m', { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(9000) });
  const j = r.ok ? (await r.json())?.chart?.result?.[0] : null;
  const t = j?.timestamp || [], c = j?.indicators?.quote?.[0]?.close || [], out = [];
  for (let i = 0; i < t.length; i++) if (typeof c[i] === 'number' && c[i] > 0) out.push([t[i] * 1000, c[i]]);
  return out;
}
/** Retorno entre o último candle até o instante t0 e o último até t0+min. null se não houver candle no intervalo. */
export function retorno(v, t0, min) {
  let a = null, b = null;
  for (const [t, c] of v) { if (t <= t0) a = c; if (t <= t0 + min * 60000) b = [t, c]; }
  if (!a || !b || b[0] < t0 + (min - 5) * 60000) return null;
  return (b[1] / a - 1) * 100;
}
/** Percentil do |movimento de 15 min| dentro de todos os movimentos de 15 min da amostra (5 pregões). */
export function percentil15(v, r15) {
  if (r15 == null || v.length < 40) return null;
  const amostra = [];
  for (let i = 3; i < v.length; i++) if (v[i][0] - v[i - 3][0] <= 20 * 60000) amostra.push(Math.abs(v[i][1] / v[i - 3][1] - 1) * 100);
  if (amostra.length < 30) return null;
  const x = Math.abs(r15); return { p: Math.round(100 * amostra.filter(a => a <= x).length / amostra.length), n: amostra.length };
}
const pct = x => (x > 0 ? '+' : '') + x.toFixed(2).replace('.', ',') + '%';
export function medirReacao(series, t0, agora = Date.now()) {
  if (agora - t0 < 15 * 60000) return null;
  const out = { em: new Date(agora).toISOString(), ativos: {}, forte: false, texto: '' }, partes = [];
  for (const s of SERIES) {
    const v = series[s.k]; if (!v?.length) continue;
    const r5 = retorno(v, t0, 5), r15 = retorno(v, t0, 15), r60 = agora - t0 >= 60 * 60000 ? retorno(v, t0, 60) : null, p = percentil15(v, r15);
    if (r15 == null) continue;
    out.ativos[s.k] = { r5, r15, r60, percentil: p?.p ?? null, amostra: p?.n ?? 0 };
    if (p && p.p >= 90) out.forte = true;
    partes.push(s.nome + ' ' + pct(r15) + ' em 15 min' + (r60 != null ? ' (' + pct(r60) + ' em 60 min)' : '') + (p ? ', maior que ' + p.p + '% dos movimentos de 15 min dos últimos 5 pregões (' + p.n + ' janelas)' : ''));
  }
  if (!partes.length) return null;
  out.texto = partes.join('; ') + '. DI sem fonte intradiária aberta. Movimento na mesma janela não prova que a notícia foi a causa.';
  return out;
}

/* v1656: foto de cada notícia da Mesa. 1º a foto que o feed da matéria trouxe (snap.itens, ligada pelo link);
   sem ela, a og:image da página da matéria, poucas por rodada e uma tentativa a cada 6 h. Sem foto, fica vazio
   (o app mostra foto do tema e do país, ou nenhuma). */
export const OG_POR_RODADA_V1656 = 6;
const OG_RETENTA_MS_V1656 = 6 * 3600000;
const IMG_LIXO_V1656 = /feedburner|gravatar|s\.w\.org|\/emoji|pixel|tracking|doubleclick|\/ads?\/|profile_images|\/avatars?\/|logo|1x1|spacer|blank\.gif|default-?(?:og|share|image)|placeholder/i;
export function imgValidaV1656(u) {
  const x = String(u || '').trim().replace(/&amp;/g, '&');
  return /^https:\/\/[^\s"'<>]+$/.test(x) && x.length <= 400 && !IMG_LIXO_V1656.test(x) ? x : '';
}
export function fotoDoFeedV1656(e, porLink) {
  const fontes = (e?.fontes || []).slice().sort((a, b) => ts(b.publicadoEm) - ts(a.publicadoEm));
  for (const f of fontes) { const u = imgValidaV1656(porLink.get(f.url)); if (u) return u; }
  return '';
}
export function lerOgImageV1656(html) {
  const h = String(html || '').slice(0, 300000);
  for (const nome of ['og:image:secure_url', 'og:image', 'twitter:image', 'twitter:image:src']) {
    const n = nome.replace(/:/g, '\\:');
    const re1 = new RegExp('<meta\\b[^>]*(?:property|name)=["\']' + n + '["\'][^>]*\\bcontent=["\']([^"\']+)["\']', 'i');
    const re2 = new RegExp('<meta\\b[^>]*\\bcontent=["\']([^"\']+)["\'][^>]*(?:property|name)=["\']' + n + '["\']', 'i');
    const u = imgValidaV1656((re1.exec(h) || re2.exec(h) || [])[1]);
    if (u) return u;
  }
  return '';
}
function linkDaMateriaV1656(e) {
  return (e?.fontes || []).map(f => String(f.url || '')).find(u => /^https:\/\//.test(u) && !/^https:\/\/(?:news\.google\.com|(?:www\.)?(?:x|twitter)\.com|fxtwitter\.com)\//i.test(u)) || '';
}
async function ogImageV1656(fetcher, url) {
  const r = await fetcher(url, { headers: { Accept: 'text/html', 'User-Agent': 'Mozilla/5.0 (compatible; DiarioTraderPublicFeed/1.0)' }, redirect: 'follow', signal: AbortSignal.timeout(4000) });
  if (!r.ok || !/text\/html/i.test(r.headers.get('content-type') || 'text/html')) return '';
  return lerOgImageV1656(await r.text());
}

/* ---------- v1805: o mesmo fato em inglês e em português (Aemetis, Riot, Magnera…) virava dois cards ----------
   O agrupador junta por palavras iguais (64%), o que não acontece entre idiomas. Aqui junta o par que: vem de fontes de
   idiomas diferentes, cita o mesmo nome próprio que só esses dois citam, saiu em até 12 h e divide pelo menos 15% das
   palavras (depois da tradução) ou o mesmo número. Fica o card em português, com as fontes e a maior nota dos dois. */
const IDIOMA_FONTE_V1805 = new Map(FONTES_V1448.map(f => [sem(f.nome), inglesV1448(f) ? 'en' : 'pt']));
const COMUNS_V1805 = new Set(('the and for with from after over into amid says said will new how why what this that its are has have '
  + 'de da do das dos para com que por sobre apos mais menos como entre ate sem nao sua seu ao aos uma um em no na nos nas '
  + 'eua us usa brasil china fed bolsa bolsas ibovespa dolar ouro petroleo wall street mercado mercados acoes stocks shares market markets '
  + 'trump lula governo banco bank inc corp ltd sa nyse nasdaq').split(' '));
const PT_V1805 = /[ãõçáéíóúâêô]|\b(de|da|do|das|dos|para|com|que|apos|sobre|em|no|na)\b/i, EN_V1805 = /\b(the|and|for|with|from|after|amid|says|reports?|announces?|shares|stock|to|of|in|on)\b/i;
function idiomaItemV1805(it) {
  // Fonte conhecida diz o idioma; veículo do Google Notícias ou da Finnhub, pelo título.
  const s = new Set((it.fontes || []).map(f => IDIOMA_FONTE_V1805.get(sem(f.nome)) || (/^finnhub\b/i.test(f.nome || '') ? 'en' : '')).filter(Boolean));
  if (s.size === 1) return [...s][0];
  if (s.size > 1) return '';
  const t = String(it.titulo || '');
  return PT_V1805.test(t) && !EN_V1805.test(t) ? 'pt' : EN_V1805.test(t) && !PT_V1805.test(t) ? 'en' : '';
}
const palavrasV1805 = t => new Set(sem(t).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length >= 3 && !COMUNS_V1805.has(w)));
function nomesV1805(t) {
  const out = new Set();
  for (const w of String(t || '').split(/[\s,.;:!?()"'“”‘’\/]+/)) {
    const x = w.replace(/[^\p{L}\p{N}&-]/gu, '');
    if (x.length < 3 || !/^\p{Lu}/u.test(x)) continue;
    const k = sem(x);
    if (!COMUNS_V1805.has(k)) out.add(k);
  }
  return out;
}
export function juntarIdiomasV1805(itens) {
  const L = itens.map(it => ({ it, lang: idiomaItemV1805(it), nomes: nomesV1805(it.titulo), pal: palavrasV1805(it.ia?.titulo_pt || it.titulo), nums: new Set((String(it.titulo).match(/\d+(?:[.,]\d+)?/g) || []).filter(n => n.length >= 2)) }));
  const freq = new Map();
  for (const x of L) for (const n of x.nomes) freq.set(n, (freq.get(n) || 0) + 1);
  const fora = new Set();
  for (let i = 0; i < L.length; i++) {
    const a = L[i]; if (fora.has(i) || !a.lang) continue;
    for (let j = i + 1; j < L.length; j++) {
      const b = L[j]; if (fora.has(j) || !b.lang || b.lang === a.lang) continue;
      if (Math.abs(ts(a.it.primeira) - ts(b.it.primeira)) > 12 * 3600000) continue;
      if (![...a.nomes].some(n => b.nomes.has(n) && freq.get(n) === 2)) continue;
      const comum = [...a.pal].filter(w => b.pal.has(w)).length, uniao = new Set([...a.pal, ...b.pal]).size || 1;
      if (comum / uniao < 0.15 && ![...a.nums].some(n => b.nums.has(n))) continue;
      const [fica, sai] = a.lang === 'pt' ? [a.it, b.it] : [b.it, a.it];
      const urls = new Set((fica.fontes || []).map(f => f.url));
      fica.fontes = [...(fica.fontes || []), ...(sai.fontes || []).filter(f => !urls.has(f.url))].sort((x, y) => ts(x.publicadoEm) - ts(y.publicadoEm)).slice(-6);
      fica.nFontes = new Set(fica.fontes.map(f => sem(f.nome)).filter(Boolean)).size;
      if (sai.nota > fica.nota) { fica.nota = sai.nota; fica.motivos = sai.motivos; }
      fica.ativos = [...new Set([...(fica.ativos || []), ...(sai.ativos || [])])].slice(0, 8);
      fica.aoVivo = !!(fica.aoVivo || sai.aoVivo);
      if (ts(sai.primeira) && ts(sai.primeira) < ts(fica.primeira)) fica.primeira = sai.primeira;
      if (ts(sai.ultima) > ts(fica.ultima)) fica.ultima = sai.ultima;
      if (!fica.img && sai.img) fica.img = sai.img;
      fora.add(fica === a.it ? j : i);
      if (fica !== a.it) break;
    }
  }
  return itens.filter((_, k) => !fora.has(k));
}

/** Roda no cron depois que o snapshot de notícias é gravado. */
export async function mesaCronV1244(env, snap, agora = Date.now(), fetcher = globalThis.fetch) {
  if (!env?.NEWS_CACHE || !Array.isArray(snap?.eventos)) return null;
  const antes = await lerQuente(env, MESA_KV).catch(() => null);
  const velhos = new Map((antes?.itens || []).map(x => [x.id, x]));
  const porLink = new Map((Array.isArray(snap?.itens) ? snap.itens : []).filter(x => x?.l && x?.img).map(x => [x.l, x.img]));
  const itens = [];
  for (const e of snap.eventos) {
    if (!e?.id || !e.titulo || agora - ts(e.ultimaAtualizacao) > 36 * 3600000) continue;
    const n = notaEvento(e, agora), v = velhos.get(e.id);
    itens.push({
      id: e.id, titulo: curto(e.titulo, 240), tema: e.tema || '', prioridade: e.prioridade || 'normal',
      nota: n.nota, motivos: n.motivos, ativos: n.diretos.slice(0, 8), hipoteses: (e.relacoes?.hipoteses || []).slice(0, 6),
      nFontes: n.nFontes, aoVivo: n.aoVivo, primeira: e.primeiraPublicacao || e.ultimaAtualizacao, ultima: e.ultimaAtualizacao,
      fontes: (e.fontes || []).slice(-6).map(f => ({ nome: curto(f.nome || f.fonte || '', 60), url: f.url, publicadoEm: f.publicadoEm, titulo: curto(f.titulo || '', 200) })),
      ia: v?.ia && v.titulo === curto(e.titulo, 240) ? v.ia : null,
      reacao: v?.reacao || null,
      img: fotoDoFeedV1656(e, porLink) || imgValidaV1656(v?.img) || '',
      imgBusca: v?.imgBusca || null,
    });
  }
  const juntos = juntarIdiomasV1805(itens);
  itens.length = 0; itens.push(...juntos);
  itens.sort((a, b) => b.nota - a.nota || ts(b.ultima) - ts(a.ultima));
  // E2: reação para notas >= corte entre 15 min e 3 h depois (uma busca de candles por rodada, só se precisar).
  const precisam = itens.filter(it => it.nota >= CORTE_PUSH && agora - ts(it.primeira) >= 15 * 60000 && agora - ts(it.primeira) <= 3 * 3600000 && (!it.reacao || (it.reacao.ativos?.ibov?.r60 == null && agora - ts(it.primeira) >= 60 * 60000)));
  if (precisam.length && env.REACAO !== '0') {
    const series = {};
    await Promise.all(SERIES.map(async s => { series[s.k] = await velas(fetch, s.sym).catch(() => []); }));
    for (const it of precisam.slice(0, 10)) it.reacao = medirReacao(series, ts(it.primeira), agora) || it.reacao;
  }
  // v1656: og:image da matéria para as notícias da Mesa que o feed trouxe sem foto (as de maior nota primeiro).
  const semFoto = itens.slice(0, MAX_ITENS).filter(it => !it.img && agora - ts(it.imgBusca) >= OG_RETENTA_MS_V1656)
    .map(it => ({ it, url: linkDaMateriaV1656(it) })).filter(x => x.url).slice(0, OG_POR_RODADA_V1656);
  if (semFoto.length && env.FOTO_OG !== '0') {
    await Promise.all(semFoto.map(async ({ it, url }) => {
      it.imgBusca = new Date(agora).toISOString();
      try { it.img = await ogImageV1656(fetcher, url) || ''; } catch { /* sem foto: o app decide pelo tema */ }
    }));
  }
  for (const it of itens) { if (!it.img) delete it.img; if (!it.imgBusca) delete it.imgBusca; }
  let feitas = 0;
  for (const it of itens) {
    if (feitas >= MAX_IA_POR_RODADA) break;
    if (it.nota < CORTE_IA || !semIA(it)) continue;
    const tent = it.ia?.v === PROMPT_V ? (it.ia?.tentativas || 0) + 1 : 1;
    feitas++; it.ia = { ...(await interpretar(env, it) || { titulo_pt: null, falhou: true, em: new Date(agora).toISOString() }), tentativas: tent, v: PROMPT_V };
  }
  const saida = { versao: 1244, corte_push: CORTE_PUSH, atualizadoEm: new Date(agora).toISOString(), regras: REGRAS.map(r => ({ peso: r.p, motivo: r.motivo })), itens: itens.slice(0, MAX_ITENS) };
  await gravarQuente(env, MESA_KV, JSON.stringify(saida), { expirationTtl: 3 * 86400 }); // v1791: D1, não KV
  return saida;
}

/** GET /v1/mesa?min=0..100 — leitura pública, sem dado privado. */
export async function mesaRotaV1244(req, env, resp) {
  const d = await lerQuente(env, MESA_KV).catch(() => null);
  if (!d) return resp({ erro: 'aguardando_mesa' }, req, env, 503);
  const min = Math.max(0, Math.min(100, Number(new URL(req.url).searchParams.get('min')) || 0));
  return resp({ ...d, itens: d.itens.filter(x => x.nota >= min) }, req, env, 200, 'public, max-age=60');
}
