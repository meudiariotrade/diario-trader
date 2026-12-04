/* v1244 — Mesa de notícias: em cima dos eventos já agrupados (/v2/eventos), dá uma NOTA de importância (0–100)
 * calculada por regras visíveis (código calcula) e pede à IA da Cloudflare só o texto (resumo, por que importa,
 * título em português). Nada no Supabase. Guarda em KV (diario:mesa:v1) e serve em /v1/mesa.
 * A nota nunca vem da IA; sem IA o card mostra só fatos e fontes. */

export const MESA_KV = 'diario:mesa:v1';
/** Corte padrão para notificação (o app permite mudar). */
export const CORTE_PUSH = 60;
const MODELO = '@cf/meta/llama-3.1-8b-instruct-fp8-fast';
const MAX_ITENS = 80, MAX_IA_POR_RODADA = 4, CORTE_IA = 55;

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

function semIA(item) { return !item.ia || item.ia.titulo_pt == null; }

async function interpretar(env, item) {
  if (!env.AI || typeof env.AI.run !== 'function') return null;
  const fontes = item.fontes.slice(0, 4).map(f => '- ' + (f.nome || '') + ': ' + (f.titulo || item.titulo)).join('\n');
  const sistema = 'Você é editor de uma mesa de notícias de mercado brasileira. Escreva em português do Brasil, frases curtas, sem adjetivos vagos e sem inventar números. Use só o que está no título e nas fontes. Se algo não estiver nas fontes, não afirme. Responda apenas JSON válido.';
  const pedido = 'Notícia: ' + item.titulo + '\nTema: ' + (item.tema || '-') + '\nAtivos citados: ' + (item.ativos.join(', ') || '-') + '\nFontes:\n' + fontes +
    '\n\nDevolva JSON: {"titulo_pt":"título em português (até 110 caracteres)","resumo":"o que aconteceu, até 2 frases","porque":"por que importa para quem opera índice, dólar, juros ou ações brasileiras, até 2 frases, sem prever direção","acompanhar":"o que observar a seguir, 1 frase curta ou vazio"}';
  let timer;
  try {
    const r = await Promise.race([
      env.AI.run(MODELO, { messages: [{ role: 'system', content: sistema }, { role: 'user', content: pedido }], max_tokens: 420, temperature: 0.1 }),
      new Promise((_, rej) => { timer = setTimeout(() => rej(Error('tempo')), 12000); }),
    ]);
    const txt = String(r?.response ?? r?.result?.response ?? '');
    const j = JSON.parse((txt.match(/\{[\s\S]*\}/) || ['{}'])[0]);
    const limpa = (s, n) => curto(String(s || '').replace(/\d{1,3}(?:[.,]\d+)?\s?%/g, m => item.titulo.includes(m) ? m : ''), n);
    return { titulo_pt: curto(j.titulo_pt, 140) || null, resumo: limpa(j.resumo, 320), porque: limpa(j.porque, 320), acompanhar: limpa(j.acompanhar, 180), em: new Date().toISOString(), modelo: MODELO };
  } catch { return null; } finally { clearTimeout(timer); }
}

/** Roda no cron depois que o snapshot de notícias é gravado. */
export async function mesaCronV1244(env, snap, agora = Date.now()) {
  if (!env?.NEWS_CACHE || !Array.isArray(snap?.eventos)) return null;
  const antes = await env.NEWS_CACHE.get(MESA_KV, 'json').catch(() => null);
  const velhos = new Map((antes?.itens || []).map(x => [x.id, x]));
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
    });
  }
  itens.sort((a, b) => b.nota - a.nota || ts(b.ultima) - ts(a.ultima));
  let feitas = 0;
  for (const it of itens) {
    if (feitas >= MAX_IA_POR_RODADA) break;
    if (it.nota < CORTE_IA || !semIA(it)) continue;
    feitas++; it.ia = await interpretar(env, it) || { titulo_pt: null, falhou: true, em: new Date(agora).toISOString() };
  }
  const saida = { versao: 1244, corte_push: CORTE_PUSH, atualizadoEm: new Date(agora).toISOString(), regras: REGRAS.map(r => ({ peso: r.p, motivo: r.motivo })), itens: itens.slice(0, MAX_ITENS) };
  await env.NEWS_CACHE.put(MESA_KV, JSON.stringify(saida), { expirationTtl: 3 * 86400 });
  return saida;
}

/** GET /v1/mesa?min=0..100 — leitura pública, sem dado privado. */
export async function mesaRotaV1244(req, env, resp) {
  const d = await env.NEWS_CACHE.get(MESA_KV, 'json').catch(() => null);
  if (!d) return resp({ erro: 'aguardando_mesa' }, req, env, 503);
  const min = Math.max(0, Math.min(100, Number(new URL(req.url).searchParams.get('min')) || 0));
  return resp({ ...d, itens: d.itens.filter(x => x.nota >= min) }, req, env, 200, 'public, max-age=60');
}
