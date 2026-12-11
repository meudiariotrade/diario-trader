/**
 * v1456 — Última decisão oficial de juros (Copom e FOMC), lida direto dos comunicados oficiais.
 *
 * Por que existe: a série diária da Selic (SGS 432) não muda quando o Copom MANTÉM a taxa, e a série do
 * Fed no FRED (DFEDTARU) só aparece um ou mais dias depois da reunião. Com isso a Máquina do Tempo
 * mostrava "próxima decisão 09/12" mesmo depois da reunião, e o Fed ficava na taxa antiga.
 *
 * Fontes (só oficiais, nada inventado):
 *  - Copom: feed oficial de comunicados do Banco Central
 *    https://www.bcb.gov.br/api/feed/sitebcb/sitefeeds/comunicadoscopom
 *    (título do tipo "Copom mantém a taxa Selic em 13,75% a.a.")
 *  - FOMC: feed oficial de notas do Federal Reserve https://www.federalreserve.gov/feeds/press_all.xml
 *    (item "Federal Reserve issues FOMC statement" → página do comunicado → frase da decisão:
 *    "decided to raise the target range for the federal funds rate by 1/4 percentage point to 4 to 4-1/4 percent")
 *
 * Zero Supabase. Se um feed falhar, devolve null para aquele banco e o resto segue como antes.
 */

import { COPOM } from './juros.mjs';

const UA = 'Mozilla/5.0 (compatible; diario-trader/1.0)';
export const FEED_COPOM = 'https://www.bcb.gov.br/api/feed/sitebcb/sitefeeds/comunicadoscopom';
export const FEED_FED = 'https://www.federalreserve.gov/feeds/press_all.xml';

// Calendário oficial do FOMC (dia do anúncio). O do Copom vem de juros.mjs.
export const FOMC_DATAS = Object.freeze(['2026-01-28', '2026-03-18', '2026-04-29', '2026-06-17', '2026-07-29', '2026-09-16', '2026-10-28', '2026-12-09',
  '2027-01-27', '2027-03-17', '2027-04-28', '2027-06-09', '2027-07-28', '2027-09-15', '2027-10-27', '2027-12-08']);

const decodeEnt = (s) => String(s || '')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#039;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&amp;/g, '&');
const textoPuro = (html) => decodeEnt(String(html || '').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

/** "4-1/4" → 4.25 · "3-3/4" → 3.75 · "1/2" → 0.5 · "4" → 4 */
export function fracaoNum(s) {
  const t = String(s || '').trim();
  let m = /^(\d+)-(\d+)\/(\d+)$/.exec(t);
  if (m) return Number(m[1]) + Number(m[2]) / Number(m[3]);
  m = /^(\d+)\/(\d+)$/.exec(t);
  if (m) return Number(m[1]) / Number(m[2]);
  m = /^\d+(?:\.\d+)?$/.exec(t);
  return m ? Number(t) : null;
}

/** Lê o título de um comunicado do Copom. Ex.: "BC - Copom Comunicado - 283ª Reunião - Copom mantém a taxa Selic em 13,75% a.a." */
export function lerTituloCopom(titulo) {
  const t = decodeEnt(titulo);
  const m = /Copom\s+(mant[ée]m|eleva|reduz|aumenta|corta)\s+a\s+taxa\s+Selic\s+(?:em|para)\s+(\d{1,2}(?:,\d{1,2})?)\s*%/i.exec(t);
  if (!m) return null;
  const verbo = m[1].toLowerCase();
  const acao = /mant/.test(verbo) ? 'manutencao' : /eleva|aumenta/.test(verbo) ? 'alta' : 'corte';
  const taxa = Number(m[2].replace(',', '.'));
  const r = /(\d{2,3})\s*ª\s*Reuni/i.exec(t);
  return Number.isFinite(taxa) ? { acao, taxa, reuniao: r ? Number(r[1]) : null } : null;
}

/** Feed Atom do BCB → decisão mais recente do Copom. */
export function lerFeedCopom(xml) {
  const entries = String(xml || '').split(/<entry[\s>]/i).slice(1);
  const lista = [];
  for (const e of entries) {
    const titulo = (/<title[^>]*>([\s\S]*?)<\/title>/i.exec(e) || [])[1];
    const upd = (/<updated>([^<]+)<\/updated>/i.exec(e) || [])[1] || (/<published>([^<]+)<\/published>/i.exec(e) || [])[1];
    const href = (/<link[^>]*href="([^"]+)"/i.exec(e) || [])[1];
    const dec = lerTituloCopom(titulo);
    const data = /^\d{4}-\d{2}-\d{2}/.test(upd || '') ? upd.slice(0, 10) : null;
    if (dec && data) {
      lista.push({ ...dec, data, url: href ? href.replace(/^https:\/\/www\.bcb\.gov\.br\/\//, 'https://www.bcb.gov.br/') : FEED_COPOM, fonte: 'Banco Central (comunicado do Copom)' });
    }
  }
  lista.sort((a, b) => b.data.localeCompare(a.data));
  return lista[0] || null;
}

/** Feed RSS do Fed → link do comunicado do FOMC mais recente. */
export function linkUltimoFomc(xml) {
  const itens = String(xml || '').split(/<item[\s>]/i).slice(1);
  let best = null;
  for (const it of itens) {
    const titulo = textoPuro((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(it) || [])[1] || '');
    if (!/FOMC statement/i.test(titulo)) continue;
    const link = textoPuro(((/<link[^>]*>([\s\S]*?)<\/link>/i.exec(it) || [])[1] || '').replace(/<!\[CDATA\[|\]\]>/g, ''));
    const m = /^https:\/\/www\.federalreserve\.gov\/newsevents\/pressreleases\/monetary(\d{4})(\d{2})(\d{2})[a-z]\.htm$/i.exec(link);
    if (!m) continue;
    const data = `${m[1]}-${m[2]}-${m[3]}`;
    if (!best || data > best.data) best = { data, url: link };
  }
  return best;
}

/** Texto do comunicado do FOMC → ação e nova faixa. */
export function lerComunicadoFomc(html) {
  const t = textoPuro(html);
  const m = /decided to (raise|lower|maintain|reduce|increase) the target range for the federal funds rate(?: by ([\d\-\/]+) percentage points?)?(?: to| at)? (\d+(?:-\d+\/\d+)?|\d+\/\d+) to (\d+(?:-\d+\/\d+)?|\d+\/\d+) percent/i.exec(t);
  if (!m) return null;
  const v = m[1].toLowerCase();
  const acao = v === 'maintain' ? 'manutencao' : (v === 'raise' || v === 'increase') ? 'alta' : 'corte';
  const min = fracaoNum(m[3]), max = fracaoNum(m[4]);
  if (!Number.isFinite(min) || !Number.isFinite(max) || max < min) return null;
  return { acao, min, max, taxa: max };
}

async function texto(buscar, url, accept) {
  const r = await buscar(url, { headers: { Accept: accept, 'User-Agent': UA }, signal: AbortSignal.timeout(10000) });
  return r && r.ok ? r.text() : null;
}

/** Busca as duas decisões em paralelo. Nunca lança erro. */
export async function buscarDecisoesOficiais(buscar = fetch) {
  const [copom, fed] = await Promise.allSettled([
    texto(buscar, FEED_COPOM, 'application/atom+xml, application/xml, text/xml').then(lerFeedCopom),
    (async () => {
      const lk = linkUltimoFomc(await texto(buscar, FEED_FED, 'application/rss+xml, application/xml, text/xml'));
      if (!lk) return null;
      const dec = lerComunicadoFomc(await texto(buscar, lk.url, 'text/html'));
      return dec ? { ...dec, data: lk.data, url: lk.url, fonte: 'Federal Reserve (comunicado do FOMC)' } : null;
    })(),
  ]);
  return {
    selic: copom.status === 'fulfilled' ? copom.value : null,
    fed: fed.status === 'fulfilled' ? fed.value : null,
  };
}

/** Junta a decisão oficial à série de mudanças [{d, v}] quando ela é mais nova que o último ponto. */
export function aplicarDecisao(muds, dec) {
  const base = Array.isArray(muds) ? muds.slice() : [];
  if (!dec || !/^\d{4}-\d{2}-\d{2}$/.test(dec.data || '') || !Number.isFinite(dec.taxa)) return base;
  const ult = base[base.length - 1];
  if (!ult) return base;
  if (dec.acao === 'manutencao') return base;
  if (ult.d >= dec.data) return base; // a série oficial já tem a mudança
  if (ult.v === dec.taxa) return base;
  base.push({ d: dec.data, v: dec.taxa });
  return base;
}

const pct2 = (v) => Number(v).toFixed(2).replace('.', ',') + '%';
const dm = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** Frase curta da última decisão para o card. */
export function fraseDecisao(id, dec) {
  if (!dec) return '';
  const quem = id === 'fed' ? 'FOMC' : 'Copom';
  const taxa = id === 'fed' && Number.isFinite(dec.min) ? `${pct2(dec.min)}–${pct2(dec.max)}` : pct2(dec.taxa);
  const verbo = dec.acao === 'manutencao' ? `manteve em ${taxa}` : dec.acao === 'alta' ? `subiu para ${taxa}` : `cortou para ${taxa}`;
  return `Última decisão ${dm(dec.data)}: ${quem} ${verbo}`;
}

/** Datas oficiais de anúncio já passadas (Copom ou FOMC) até `agora`. Anúncios saem à tarde/noite no Brasil. */
export function ultimaReuniaoPassada(id, agora = Date.now()) {
  const datas = id === 'fed' ? FOMC_DATAS : COPOM.map((r) => r[1]);
  let ult = null;
  for (const d of datas) if (Date.parse(d + 'T22:30:00Z') <= agora) ult = d;
  return ult;
}

/**
 * Os dados guardados ainda não mostram uma reunião que já aconteceu?
 * Só olha os 3 dias seguintes à reunião, para não ficar recalculando se a fonte oficial estiver fora.
 */
export function decisaoPendente(dados, agora = Date.now()) {
  for (const id of ['selic', 'fed']) {
    const r = ultimaReuniaoPassada(id, agora);
    if (!r) continue;
    if (agora - Date.parse(r + 'T22:30:00Z') > 3 * 864e5) continue;
    const vista = dados?.maquina?.ciclos?.[id]?.ultimaDecisao?.data || '';
    if (vista < r) return true;
  }
  return false;
}
