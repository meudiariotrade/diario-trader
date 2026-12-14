/* v1493 — Fase 5 do Projeto Master: contexto editorial compartilhado do Bom Dia, Fechamento e Revista no Telegram.
 * Não é outro motor: só lê o que o Worker já tem.
 *   - Medo e Ganância: /v1/sentimento (KV diario:sentimento:v1, coletado pelo cron que já existe).
 *   - Quem mexeu no Ibovespa em PONTOS: carteira teórica oficial (/v1/indices-b3) e preço único (cotarAtivos),
 *     a mesma conta do card do Pulso (calcularContribuicao). Pontos da ação ≠ variação % da ação.
 *   - Sazonalidade do mês: /v1/sazonalidade (KV de 6 h), só meses fechados; mês parcial nunca entra.
 * Regras: sem dado suficiente, a seção some (nada é estimado). Fonte e data em cada bloco. Estatística é contexto, não previsão.
 * O texto vai dentro da edição que já é enviada; nenhuma mensagem nova no Telegram (sem duplicar o card do Pulso).
 */
import { calcularContribuicao, carteiraIbov } from './telegram-pulso-v1457.mjs';
import { cotarAtivos } from './cotacoes-ativos-v1454.mjs';
import { obter as obterSazonalidade } from './sazonalidade-v1473.mjs';

export const VERSAO_CONTEXTO_EDITORIAL = 1493;
const COBERTURA_MIN = 90;    // % do Ibovespa com preço da mesma sessão
const AMOSTRA_SAZ = 10;      // anos mínimos para citar sazonalidade
const CONCENTRADO = 50;      // % do movimento nas 3 que mais mexeram
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const SAZ_ATIVOS = Object.freeze([
  { tk: 'IBOV', y: '^BVSP', nome: 'Ibovespa', tipo: 'indice' },
  { tk: 'USDBRL', y: 'BRL=X', nome: 'Dólar', tipo: 'moeda' },
  { tk: 'SPX', y: '^GSPC', nome: 'S&P 500', tipo: 'indice' },
]);

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const nBr = (v, c = 2) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
const sinal = (v, c = 2) => (v > 0 ? '+' : v < 0 ? '−' : '') + nBr(Math.abs(v), c);
const fin = (x) => typeof x === 'number' && Number.isFinite(x);
const diaSp = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const dataBr = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d || '') ? d.slice(8, 10) + '/' + d.slice(5, 7) : '');

/* ---------------- Quem mexeu no Ibovespa ---------------- */
/** Contribuição em pontos da última sessão com cobertura suficiente. Devolve { calc, dia, ultimo, fonte, altas, baixas } ou null. */
export function sessaoDaContribuicao(calc, carteira) {
  if (!calc || !carteira) return null;
  const dias = new Map();
  for (const x of calc.itens) { const t = Date.parse(x.at); if (!fin(t)) continue; const d = diaSp(t); dias.set(d, (dias.get(d) || 0) + x.part); }
  if (!dias.size) return null;
  const dia = [...dias.keys()].sort().pop();
  if (dias.get(dia) < COBERTURA_MIN) return null;
  if (carteira.data && (Date.parse(dia + 'T12:00:00Z') - Date.parse(carteira.data + 'T12:00:00Z')) / 864e5 > 6) return null;
  const altas = calc.itens.filter((x) => x.v > 0.005).length, baixas = calc.itens.filter((x) => x.v < -0.005).length;
  const abs = calc.itens.reduce((s, x) => s + Math.abs(x.pts), 0);
  const top3 = [...calc.itens].sort((a, b) => Math.abs(b.pts) - Math.abs(a.pts)).slice(0, 3);
  const ultimo = Math.max(...calc.itens.map((x) => Date.parse(x.at)).filter(fin));
  return { calc, dia, ultimo: new Date(ultimo).toISOString(), altas, baixas, concentracao3: abs > 0 ? top3.reduce((s, x) => s + Math.abs(x.pts), 0) / abs * 100 : null, top3: top3.map((x) => x.t) };
}
/** Pelas rotas do próprio Worker (cache de borda já existente); sem elas, como o Pulso faz. */
async function carteiraLocal(buscarLocal) {
  const r = await buscarLocal('/v1/indices-b3');
  const j = r && r.ok ? await r.json().catch(() => null) : null;
  const c = j?.indices?.IBOV;
  return c?.redutor > 0 && Array.isArray(c.itens) ? c : null;
}
async function cotacoesLocais(buscarLocal, br) {
  const itens = {};
  for (let i = 0; i < br.length; i += 60) {
    const r = await buscarLocal('/v1/cotacoes-ativos?br=' + encodeURIComponent(br.slice(i, i + 60).join(','))).catch(() => null);
    const j = r && r.ok ? await r.json().catch(() => null) : null;
    if (j?.itens) Object.assign(itens, j.itens);
  }
  return { itens };
}
export async function contribuicaoSessao(env, ms, deps = {}) {
  const carteira = deps.carteira || await (deps.buscarLocal ? carteiraLocal(deps.buscarLocal) : carteiraIbov(env)).catch(() => null);
  if (!carteira) return null;
  const br = carteira.itens.map((x) => x[0]);
  const cot = deps.cotacoes || await (deps.buscarLocal ? cotacoesLocais(deps.buscarLocal, br) : cotarAtivos({ br, us: [] }, deps.fetchFn || fetch, ms)).catch(() => null);
  const cotas = {}, fontes = new Set();
  for (const t of br) { const q = cot?.itens?.['BR:' + t]; if (q && q.px > 0 && q.ant > 0) { cotas[t] = { px: q.px, base: q.ant, at: q.at }; fontes.add(q.fonte || 'TradingView'); } }
  const s = sessaoDaContribuicao(calcularContribuicao(carteira, cotas), carteira);
  return s ? { ...s, fonte: [...fontes].join(' e ') || 'TradingView', carteiraData: carteira.data || null } : null;
}
const itemPts = (x) => `${esc(x.t)} ${sinal(x.pts, 0)} pts (${sinal(x.v, 1)}%)`;
/** Linhas do bloco. diaEsperado: no Fechamento, só vale a sessão de hoje. */
export function linhasContribuicao(c, { diaEsperado = null, rotuloSessao = '' } = {}) {
  if (!c || (diaEsperado && c.dia !== diaEsperado)) return [];
  const k = c.calc, L = [];
  L.push(`• ${rotuloSessao ? esc(rotuloSessao) + ': ' : ''}Ibovespa ${sinal(k.pts, 0)} pts (${sinal(k.var)}%), ${c.altas} ações em alta e ${c.baixas} em queda.`);
  if (k.pos.length) L.push('• Mais somaram: ' + k.pos.slice(0, 3).map(itemPts).join(', ') + '.');
  if (k.neg.length) L.push('• Mais tiraram: ' + k.neg.slice(0, 3).map(itemPts).join(', ') + '.');
  if (fin(c.concentracao3) && c.concentracao3 >= CONCENTRADO) L.push(`• Movimento concentrado: ${esc(c.top3.join(', '))} responderam por ${nBr(c.concentracao3, 0)}% dos pontos movimentados.`);
  if (k.pts > 0 && c.baixas > c.altas) L.push('• O índice subiu, mas a maioria das ações caiu: a alta veio de poucos papéis de peso.');
  if (k.pts < 0 && c.altas > c.baixas) L.push('• O índice caiu, mas a maioria das ações subiu: a queda veio de poucos papéis de peso.');
  L.push(`<i>Pontos = quantidade teórica × variação do preço ÷ redutor (carteira teórica da B3${c.carteiraData ? ' de ' + esc(dataBr(c.carteiraData)) : ''}; preços ${esc(c.fonte)}, com atraso). Ação que mais caiu em % não é a que mais tirou pontos.</i>`);
  return L;
}

/* ---------------- Medo e Ganância ---------------- */
const MERCADOS_SENT = [['b3', 'B3'], ['eua', 'EUA'], ['cripto', 'Cripto']];
export function linhasSentimento(s, { varIbov = null } = {}) {
  if (!s || s.erro) return [];
  const L = [];
  for (const [k, nome] of MERCADOS_SENT) {
    const m = s[k];
    if (!m || !fin(m.valor)) continue;
    const dif = fin(m.ontem) ? m.valor - m.ontem : null;
    L.push(`• ${nome}: <b>${nBr(m.valor, 0)}</b> (${esc(m.rotulo || '')})${dif != null ? (dif === 0 ? ', igual ao dia anterior' : `, ${sinal(dif, 0)} em relação ao dia anterior`) : ''}${m.data ? ` · ${esc(dataBr(m.data))}` : ''}`);
  }
  if (!L.length) return [];
  const ext = MERCADOS_SENT.filter(([k]) => fin(s[k]?.valor) && (s[k].valor < 25 || s[k].valor > 75)).map(([, n]) => n);
  if (ext.length) L.push(`• Nível extremo em ${esc(ext.join(' e '))}. Extremo de sentimento é contexto, não sinal de compra ou venda.`);
  const b3 = s.b3;
  if (fin(varIbov) && fin(b3?.valor) && fin(b3?.ontem)) {
    if (varIbov > 0.5 && b3.valor - b3.ontem <= -5) L.push('• O Ibovespa subiu, mas o sentimento da B3 piorou: a alta não veio acompanhada de mais confiança.');
    if (varIbov < -0.5 && b3.valor - b3.ontem >= 5) L.push('• O Ibovespa caiu, mas o sentimento da B3 melhorou.');
  }
  if (fin(s.b3?.valor) && fin(s.eua?.valor) && Math.abs(s.b3.valor - s.eua.valor) >= 25) L.push(`• Sentimento descolado: B3 em ${esc(s.b3.rotulo || '')} e EUA em ${esc(s.eua.rotulo || '')}.`);
  L.push(`<i>Fontes: ${esc([s.b3?.fonte, s.eua?.fonte, s.cripto?.fonte].filter(Boolean).join('; ') || 'índices de sentimento do app')}${s.desatualizado ? '. Atenção: leitura com mais de 12 horas' : ''}.</i>`);
  return L;
}

/* ---------------- Sazonalidade ---------------- */
const mediana = (v) => { const s = [...v].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
/** Estatística do mês do calendário mm (1..12) com os meses fechados da série. Retorna null com menos de 10 anos. */
export function estatMes(serie, mm) {
  const pb = serie?.unidade === 'pb';
  const v = (serie?.meses || []).filter((m) => +String(m[0]).slice(5, 7) === mm && fin(m[1])).map((m) => ({ ano: +String(m[0]).slice(0, 4), r: pb ? m[1] : m[1] * 100 }));
  if (v.length < AMOSTRA_SAZ) return null;
  const rs = v.map((x) => x.r), altas = rs.filter((x) => x > 0).length, media = rs.reduce((a, b) => a + b, 0) / rs.length;
  return { n: rs.length, altas, mediana: mediana(rs), media, desde: Math.min(...v.map((x) => x.ano)), ate: Math.max(...v.map((x) => x.ano)), unidade: pb ? 'pb' : '%' };
}
export function linhasSazonalidade(series, mm) {
  const L = [];
  for (const a of SAZ_ATIVOS) {
    const s = series?.[a.tk];
    const e = s && estatMes(s, mm);
    if (!e) continue;
    const u = e.unidade === 'pb' ? ' pb' : '%';
    L.push(`• ${esc(a.nome)}: subiu em ${e.altas} de ${e.n} ${MESES[mm - 1]}s (${e.desde} a ${e.ate}), mediana de ${sinal(e.mediana, 1)}${u} e média de ${sinal(e.media, 1)}${u}.`);
  }
  if (!L.length) return [];
  L.push('<i>Meses fechados do Yahoo Finance; o mês em andamento não entra. Frequência do passado, não previsão.</i>');
  return L;
}
/** Sazonalidade só na hora certa: nos 3 primeiros pregões do mês (Bom Dia) e no fim de semana (Revista). */
export function horaDaSazonalidade(tipo, dia) {
  if (tipo === 'fds') return true;
  if (tipo !== 'bomdia') return false;
  const d = new Date(dia + 'T12:00:00Z');
  let uteis = 0;
  for (let x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1, 12)); x <= d; x.setUTCDate(x.getUTCDate() + 1)) { const w = x.getUTCDay(); if (w && w !== 6) uteis++; }
  return uteis >= 1 && uteis <= 3;
}

/* ---------------- v1553: Extremos, Marcos Históricos (20a) e Índice de Surpresa 90d no Editorial ---------------- */
const URL_MARCOS_V1553 = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/marcos-historicos.json';

export function linhasExtremosEMarcosV1553(extremos, marcos, surp = null) {
  const L = [];
  const termosExt = (Array.isArray(extremos?.indices) ? extremos.indices : [])
    .filter((x) => fin(x?.percentil) && (x.percentil >= 85 || x.percentil <= 15))
    .slice(0, 3);
  for (const t of termosExt) {
    L.push(`• Termômetro ${esc(t.titulo || t.categoria)}: <b>${nBr(t.valor, 1)}</b> (percentil <b>P${nBr(t.percentil, 0)}</b> · ${esc(t.status?.rot || '')}).`);
  }
  const dest = (Array.isArray(marcos?.itens) ? marcos.itens : []).filter((x) => x?.destaque).slice(0, 4);
  for (const m of dest) {
    const seta = m.tipo_marco === 'minima' ? '⬇' : '⬆';
    const b3 = Array.isArray(m.b3) && m.b3.length ? ` <i>(B3: ${esc(m.b3.slice(0, 3).join(', '))})</i>` : '';
    L.push(`• ${seta} <b>${esc(m.n)}</b> (${esc(m.cur ? m.cur + ' ' : '')}${nBr(m.preco, m.casas ?? 2)}): ${esc(m.rotulo)} · P${nBr(m.percentil, 0)}${b3}.`);
  }
  const valsExt = (Array.isArray(marcos?.valuation_contexto) ? marcos.valuation_contexto : [])
    .filter((v) => fin(v?.percentil) && (v.percentil <= 15 || v.percentil >= 85))
    .slice(0, 2);
  for (const v of valsExt) {
    L.push(`• Valuation relativo 20a — ${esc(v.titulo)}: <b>P${nBr(v.percentil, 0)}</b> (${sinal(v.vs_media_pct, 1)}% vs. média de 20 anos).`);
  }
  if (surp && typeof surp === 'object') {
    const ps = Object.entries(surp).filter(([, o]) => fin(o?.v) && Math.abs(o.v) >= 0.4).slice(0, 3);
    if (ps.length) {
      L.push(`• Surpresa macro 90d: ${ps.map(([p, o]) => `${esc(p)} <b>${sinal(o.v, 2)}σ</b> (${o.n})`).join(' · ')}.`);
    }
  }
  if (!L.length) return [];
  L.push('<i>Contexto histórico calculado pelo Radar de Extremos e Marcos 20a (Yahoo/CVM/KV). Passado não garante retorno futuro.</i>');
  return L;
}

/** Junta tudo para uma edição. Falha de uma parte não derruba as outras nem a edição. */
export async function coletarContextoEditorial(env, ms, tipo, dia, deps = {}) {
  const out = { versao: VERSAO_CONTEXTO_EDITORIAL };
  try { const r = deps.buscarLocal ? await deps.buscarLocal('/v1/sentimento') : null; out.sentimento = r && r.ok ? await r.json() : null; } catch { out.sentimento = null; }
  if (tipo === 'fechamento' || tipo === 'bomdia') out.ibov = await contribuicaoSessao(env, ms, deps).catch(() => null);
  if (horaDaSazonalidade(tipo, dia)) {
    out.sazonalidade = {};
    await Promise.all(SAZ_ATIVOS.map(async (a) => {
      try {
        if (deps.buscarLocal) { const r = await deps.buscarLocal('/v1/sazonalidade?tk=' + a.tk); const j = r && r.ok ? await r.json() : null; if (j && Array.isArray(j.meses)) out.sazonalidade[a.tk] = j; }
        else out.sazonalidade[a.tk] = await obterSazonalidade(a, env, deps.fetchFn || fetch, ms);
      } catch { /* sem série, sem linha */ }
    }));
  }
  // v1553: reaproveita KVs existentes (Extremos + Marcos 20a) no Bom Dia, Fechamento e Revista, sem recálculo
  if (env?.NEWS_CACHE) {
    try { out.extremos = await env.NEWS_CACHE.get('diario:extremos:v1350', 'json'); } catch { out.extremos = null; }
  }
  if (deps.fetchFn || typeof fetch === 'function') {
    try {
      const f = deps.fetchFn || fetch;
      const rm = await f(URL_MARCOS_V1553, { signal: AbortSignal.timeout(4000), cf: { cacheTtl: 3600 } });
      if (rm && rm.ok) out.marcos = await rm.json();
    } catch { out.marcos = null; }
  }
  return out;
}

/** Blocos prontos, na ordem do produto. Cada bloco: [título, linhas]. */
export function blocosContexto(tipo, ctx, dia) {
  if (!ctx) return [];
  const B = [];
  if (tipo === 'fechamento') {
    const c = linhasContribuicao(ctx.ibov, { diaEsperado: dia });
    if (c.length) B.push(['📊 Quem mexeu no Ibovespa (pontos)', c]);
    const s = linhasSentimento(ctx.sentimento, { varIbov: ctx.ibov?.dia === dia ? ctx.ibov.calc.var : null });
    if (s.length) B.push(['🌡️ Medo e Ganância', s]);
  } else if (tipo === 'bomdia') {
    const c = ctx.ibov && ctx.ibov.dia < dia ? linhasContribuicao(ctx.ibov, { rotuloSessao: 'Pregão de ' + dataBr(ctx.ibov.dia) }) : [];
    if (c.length) B.push(['📊 Quem mexeu no Ibovespa no pregão anterior', c]);
    const s = linhasSentimento(ctx.sentimento);
    if (s.length) B.push(['🌡️ Medo e Ganância', s]);
  } else if (tipo === 'fds') {
    const s = linhasSentimento(ctx.sentimento);
    if (s.length) B.push(['🌡️ Medo e Ganância', s]);
  }
  const em = linhasExtremosEMarcosV1553(ctx.extremos, ctx.marcos, ctx.surpresa_90d);
  if (em.length) B.push(['🔥 Extremos & Marcos Históricos', em]);
  if (ctx.sazonalidade) {
    const mm = tipo === 'fds' && +dia.slice(8, 10) >= 24 ? (+dia.slice(5, 7) % 12) + 1 : +dia.slice(5, 7);
    const z = linhasSazonalidade(ctx.sazonalidade, mm);
    if (z.length) B.push([`🗓️ Sazonalidade de ${MESES[mm - 1]}`, z]);
  }
  return B;
}
export const htmlBlocos = (B) => B.map(([t, l]) => ['', `<b>${esc(t)}</b>`, ...l].join('\n')).join('\n');
