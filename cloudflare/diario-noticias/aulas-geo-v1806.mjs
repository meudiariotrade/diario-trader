/* v1806 — Aulas automáticas de geopolítica (Financial Academy › Aulas).
 * A cada 30 min (minuto 14 e 44) olha os fatos que o agrupador de notícias já montou (/v1/noticias, campo eventos).
 * Fato geopolítico em 4 jornais diferentes ou mais (3 se a prioridade for alta), das últimas 24 h, e que ainda não
 * virou aula: pede a aula ao diario-screeners-quant (ligação CONSELHO.aulaGeopolitica, onde ficam as chaves das IAs)
 * e guarda no D1 (HISTORICO). No máximo 2 aulas por dia, com 3 h entre elas; cada fato tem 2 tentativas.
 * O texto é da IA; a tabela "como estavam os mercados" sai do mesmo retrato de /v1/mercado, feita por código.
 * Nada vai para o KV nem para o Supabase. A rota /v1/aulas-geo lista as aulas e entrega uma por id. */
import { lerQuente } from './kv-quente-v1791.mjs';

import { AULAS_INICIAIS_V1808 } from './aulas-geo-iniciais-v1808.mjs';
export const VERSAO = 1806;
const H = 36e5, DIA = 24 * H;
export const LIMITE_DIA = 2, INTERVALO = 3 * H, TENTATIVAS = 2;
export const aulasGeoDevida = (ms) => Math.floor(ms / 6e4) % 30 === 14;

const normal = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/* Lugar ou ator geopolítico (nome canônico → palavras). */
export const LUGARES = Object.freeze({
  cuba: ['cuba', 'cubano', 'cubana', 'havana', 'habana'], venezuela: ['venezuela', 'venezuelano', 'venezuelana', 'caracas', 'maduro', 'pdvsa'],
  panama: ['panama', 'canal do panama', 'panama canal'], groenlandia: ['groenlandia', 'greenland', 'dinamarca', 'denmark'],
  ira: ['irã', 'irão', 'iran', 'iraniano', 'iraniana', 'iranian', 'teera', 'tehran'], israel: ['israel', 'israelense', 'israeli', 'gaza', 'hamas', 'hezbollah', 'cisjordania', 'west bank'],
  oriente_medio: ['libano', 'lebanon', 'siria', 'syria', 'iemen', 'yemen', 'houthi', 'houthis', 'iraque', 'iraq', 'arabia saudita', 'saudi', 'catar', 'qatar'],
  ucrania: ['ucrania', 'ucraniano', 'ukraine', 'ukrainian', 'kiev', 'kyiv', 'zelensky'], russia: ['russia', 'russo', 'russa', 'russian', 'putin', 'kremlin', 'moscou', 'moscow'],
  china: ['china', 'chines', 'chinesa', 'chinese', 'pequim', 'beijing', 'xi jinping'], taiwan: ['taiwan', 'taipei'],
  coreia: ['coreia do norte', 'north korea', 'pyongyang', 'kim jong'], otan: ['otan', 'nato'],
  rotas: ['ormuz', 'hormuz', 'mar vermelho', 'red sea', 'mar do sul da china', 'south china sea', 'estreito', 'strait', 'suez', 'bab el-mandeb'],
  india_paquistao: ['caxemira', 'kashmir', 'paquistao', 'pakistan'], africa: ['sahel', 'sudao', 'sudan', 'etiopia', 'ethiopia', 'congo'],
  america_latina: ['colombia', 'nicaragua', 'haiti', 'guiana', 'guyana', 'essequibo', 'mexico', 'cartel', 'cartels'],
});
/* Ato geopolítico: força, sanção, acordo, território, rota, eleição contestada. */
const ATO = /\b(ameac\w*|threat\w*|tensao|tensoes|tensions?|ataque|ataca|atacam|atacou|bombarde\w*|guerra|war|militar\w*|military|tropas?|troops?|soldados?|invas\w*|invad\w*|invasion|sanc\w*|sanction\w*|embargo|bloqueio|blockade|tarifa\w*|tariffs?|acordo de seguranca|security (deal|pact|agreement)|cessar.fogo|ceasefire|truce|tregua|misse?is?|missiles?|drones?|captur\w*|captured|seiz\w*|apreend\w*|golpe|coup|referendo|anex\w*|annex\w*|tratado|treaty|base militar|bases militares|military bases?|portos?|ports?|navio\w*|frota|warships?|navy|marinha|nuclear|uranio|uranium|espionagem|espiao|spy|posto de escuta|listening post|strikes?|airstrikes?|retaliac\w*|retaliat\w*|ofensiva|offensive|fronteira|border|soberania|sovereignty|diplomat\w*|embaixada|embassy|cupula|summit|terras raras|rare earths?|minerais criticos|critical minerals)\b/;

/** Nomes canônicos dos lugares citados no título. */
export function lugares(t) {
  /* Sem acento para quase tudo; "irã" fica com acento porque "ira" e "irá" são outras palavras. */
  const lim = (x) => ' ' + x.replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ') + ' ', n = lim(normal(t)), c = lim(String(t || '').toLowerCase());
  return Object.entries(LUGARES).filter(([, ps]) => ps.some((p) => (/[^\x00-\x7f]/.test(p) ? c : n).includes(' ' + p + ' '))).map(([k]) => k).sort();
}
export const ehGeopolitico = (ev) => { const l = lugares(ev?.titulo); return ev?.tema === 'geopolitica' ? l.length > 0 || ATO.test(normal(ev.titulo)) : (l.length > 0 && ATO.test(normal(ev?.titulo))) || (l.includes('rotas') && l.length > 1); };
const PARADA = new Set('a o os as de da do das dos e em no na nos nas um uma para por com sem que se ao aos sobre apos diz dizem the of to in on and for with as is are by from at after says said'.split(' '));
const fichas = (t) => new Set(normal(t).replace(/[^a-z0-9 ]+/g, ' ').split(' ').filter((x) => x.length >= 4 && !PARADA.has(x)));
const jaccard = (a, b) => { const x = fichas(a), y = fichas(b); let c = 0; for (const v of x) if (y.has(v)) c++; return x.size + y.size - c ? c / (x.size + y.size - c) : 0; };
/** Jornais diferentes do fato (o agrupador guarda até 8 links; um jornal pode repetir). */
export const jornais = (ev) => new Set((Array.isArray(ev?.fontes) ? ev.fontes : []).map((f) => normal(f?.nome).replace(/\s*·.*$/, '').trim()).filter((x) => x && !/google (noticias|news)/.test(x))).size;

/** Já existe aula sobre o mesmo assunto nos últimos 3 dias? */
export function jaCoberto(ev, aulas, ms) {
  const lg = Array.isArray(ev.lugares) && ev.lugares.length ? ev.lugares : lugares(ev.titulo);
  return (aulas || []).some((a) => a.evento_id === ev.id || (ms - a.em < 3 * DIA && (() => { const l2 = String(a.lugares || '').split(',').filter(Boolean); const comum = lg.filter((x) => l2.includes(x)).length; return (comum && comum === lg.length && (comum === l2.length || ev.grupo)) || (comum && jaccard(ev.titulo, a.evento_titulo || a.titulo) >= 0.2); })()));
}

/* v1810 — Aula automática só para fato grave (pedido de 30/12/2026): ataque, captura ou prisão de líder, invasão, golpe,
 * bloqueio naval, teste nuclear. Ameaça, sanção e reunião não bastam. Assunto que já tem aula só volta com fato novo. */
export const GRAVE = /\b(ataca\w*|ataque\w*|atacou|bombarde\w*|strikes?|struck|airstrikes?|attack\w*|invas\w*|invad\w*|captur\w*|sequestr\w*|prend\w*|preso|presa|arrest\w*|assassin\w*|golpe de estado|coup|declara guerra|declares? war|bloqueio naval|naval blockade|quarentena|quarantine|teste nuclear|nuclear test|missil|misseis|missiles?)\b/;
export const MAIOR = /\b(captur\w*|sequestr\w*|prend\w*|preso|presa|arrest\w*|assassin\w*|invas\w*|invad\w*|golpe de estado|coup|declara guerra|declares? war|bloqueio naval|naval blockade|quarentena|quarantine|teste nuclear|nuclear test)\b/;
const NOVO = /\b(novo|nova|novos|novas|novamente|de novo|outra vez|again|new|second|segunda|segundo|renewed|retom\w*|resum\w*)\b/;
export const grave = (t) => GRAVE.test(normal(t));

/** v1809 — O agrupador de notícias quase sempre deixa um fato por manchete (um jornal cada), e nenhum chegava a 4 jornais.
 * Aqui as manchetes de geopolítica das últimas 24 h são juntadas pelo lugar: cada lugar vira um fato com os jornais
 * que falaram dele. Só entra manchete com lugar e ato (ataque, sanção, acordo...), para não juntar notícia de empresa. */
export function agruparGeo(itens, ms, aulas = []) {
  const g = new Map(), dia = new Date(ms - 3 * H).toISOString().slice(0, 10).replace(/-/g, '');
  /* v1810: lugar com aula recente de ataque (Cuba em 30/12): manchete que só repercute esse ataque não entra em lugar nenhum. */
  const quentes = new Set((aulas || []).filter((a) => ms - (a.em || 0) < 3 * DIA && grave(a.evento_titulo)).flatMap((a) => String(a.lugares || '').split(',').filter(Boolean)));
  for (const it of Array.isArray(itens) ? itens : []) {
    const d = Date.parse(it?.d), txt = String(it?.t || '') + ' ' + String(it?.tOrig || '');
    if (!(ms - d < DIA) || !(d <= ms + 6e5) || !it.fonte || !it.l || !grave(txt)) continue;
    const ls = lugares(txt), tx = normal(txt); if (ls.some((k) => quentes.has(k)) && !(MAIOR.test(tx) || NOVO.test(tx))) continue;
    for (const k of ls) if (k !== 'rotas') (g.get(k) || g.set(k, []).get(k)).push({ ...it, ms: d });
  }
  return [...g].map(([k, l]) => {
    l.sort((a, b) => b.ms - a.ms); const vistos = new Set(), fontes = [];
    for (const it of l) { const n = normal(it.fonte).replace(/\s*·.*$/, '').trim(); if (vistos.has(n)) continue; vistos.add(n); const tx = normal(String(it.t || '') + ' ' + String(it.tOrig || '')); fontes.push({ nome: String(it.fonte).slice(0, 60), url: it.l, publicadoEm: new Date(it.ms).toISOString(), ...(MAIOR.test(tx) || NOVO.test(tx) ? { novo: true } : {}) }); }
    return { id: 'grp-' + k + '-' + dia, grupo: true, lugares: [k], titulo: String(l[0].pt || l[0].t || l[0].tOrig).slice(0, 300), tema: 'geopolitica', prioridade: 'normal', primeiraPublicacao: new Date(l.at(-1).ms).toISOString(), ultimaAtualizacao: new Date(l[0].ms).toISOString(), fontes: fontes.slice(0, 8) };
  }).filter((ev) => jornais(ev) >= 2);
}

/** v1810 — Lugar com aula recente: só volta com 4 jornais depois da última aula, e ao menos 2 falando de fato novo
 * ("novo ataque", captura, invasão). Notícia que só repercute o ataque antigo não conta. */
export function fatoNovo(ev, aulas) {
  if (!ev?.grupo) return false; const lg = ev.lugares || [];
  const ant = (aulas || []).filter((a) => String(a.lugares || '').split(',').some((x) => lg.includes(x))).sort((a, b) => (b.em || 0) - (a.em || 0))[0];
  if (!ant) return true; const depois = (ev.fontes || []).filter((f) => Date.parse(f.publicadoEm) > (ant.em || 0));
  /* A aula anterior não era sobre ataque (Taiwan sob pressão, por exemplo): o primeiro ataque já é fato novo. */
  const novos = grave(ant.evento_titulo) ? depois.filter((f) => f.novo).length : depois.length;
  return jornais({ fontes: depois }) >= 4 && novos >= 2;
}

/** Fatos que podem virar aula agora, do mais forte ao mais fraco. */
export function candidatos(eventos, aulas, tentativas, ms) {
  const tent = new Map((tentativas || []).map((t) => [t.id, t]));
  return (Array.isArray(eventos) ? eventos : []).filter((ev) => {
    if (!ev?.id || !ev.titulo || !ehGeopolitico(ev)) return false;
    const ult = Date.parse(ev.ultimaAtualizacao || ev.primeiraPublicacao), pri = Date.parse(ev.primeiraPublicacao || ev.ultimaAtualizacao);
    if (!(ms - ult < DIA) || !(ms - pri < 3 * DIA)) return false;
    if (!ev.grupo && !grave(ev.titulo)) return false;
    if (jornais(ev) < (ev.prioridade === 'alta' ? 3 : 4)) return false;
    const t = tent.get(ev.id); if (t && (t.n >= TENTATIVAS || ms - t.em < 2 * H)) return false;
    return !jaCoberto(ev, aulas, ms) || fatoNovo(ev, aulas);
  }).map((ev) => ({ ev, nota: jornais(ev) * 2 + (ev.prioridade === 'alta' ? 3 : 0) + (ev.tema === 'geopolitica' ? 1 : 0) - (ms - Date.parse(ev.ultimaAtualizacao)) / (6 * H) }))
    .sort((a, b) => b.nota - a.nota).map((x) => x.ev);
}

/** Manchetes do fato, com a tradução quando o jornal é de fora. */
export function manchetes(ev, itens) {
  const porLink = new Map((Array.isArray(itens) ? itens : []).map((x) => [x?.l, x]));
  return (ev.fontes || []).map((f) => { const it = porLink.get(f.url); return { fonte: String(f.nome || '').slice(0, 60), em: f.publicadoEm, t: String(it?.pt || it?.t || ev.titulo).slice(0, 260) }; }).slice(0, 8);
}

/* Mercados da tabela: o mesmo retrato de /v1/mercado (TradingView com atraso). Taxa de juro fica de fora: a variação dela não é preço. */
export const MERCADOS = Object.freeze([['ICEEUR:BRN1!', 'Petróleo Brent', 'US$'], ['NYMEX:CL1!', 'Petróleo WTI', 'US$'], ['TVC:GOLD', 'Ouro', 'US$'], ['FX_IDC:USDBRL', 'Dólar (R$)', 'R$'], ['TVC:DXY', 'Dólar no mundo (DXY)', ''], ['SP:SPX', 'S&P 500', ''], ['AMEX:EWZ', 'EWZ (Brasil em NY)', 'US$']]);
export function retratoMercado(m) {
  const por = new Map(); for (const g of m?.mercados?.grupos || []) for (const x of g?.itens || []) if (x?.s) por.set(x.s, x);
  const linhas = MERCADOS.map(([s, nome, moeda]) => { const x = por.get(s); return x && Number.isFinite(x.px) && Number.isFinite(x.d1) ? { nome, moeda, px: x.px, d1: x.d1 } : null; }).filter(Boolean);
  return linhas.length ? { em: m.atualizadoEm || null, fonte: String(m.fonte || 'TradingView (atrasado)'), linhas } : null;
}

const num = (v, c = 2) => v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
const quando = (iso) => { const d = new Date(iso); return Number.isFinite(d.getTime()) ? d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', ' às') : ''; };
const palavras = (s) => (String(s).match(/[\p{L}\p{N}]+/gu) || []).length;
const sigla = (s) => normal(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
const marca = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.codePointAt(0), 16777619); return (h >>> 0).toString(36).slice(0, 5); };

/** Capítulo no mesmo formato dos cursos (cursos/<id>/*.md → secoes com blocos p, ul, h, av, tb, q). */
export function montarAula(g, ev, mercado, ms) {
  const r = g.resultado, s = [];
  const sec = (t, b) => { const bb = b.filter((x) => x && Object.values(x).some((v) => (Array.isArray(v) ? v.length : v))); if (bb.length) s.push({ t: (s.length + 1) + '. ' + t, b: bb }); };
  const n = Number.isInteger(ev.n) ? ev.n : jornais(ev); // v1808: aula pedida à mão traz n = 0 e o próprio aviso das fontes
  sec('O que aconteceu', [...r.aconteceu.map((p) => ({ p })), { av: ev.aviso ? String(ev.aviso).slice(0, 400) : 'Fato noticiado por ' + n + ' jornais diferentes entre ' + quando(ev.primeiraPublicacao) + ' e ' + quando(ev.ultimaAtualizacao) + '.' }]);
  sec('Como chegamos aqui', r.historico.flatMap((x) => [{ h: x.periodo }, { p: x.texto }]));
  sec('Quem está envolvido', [{ tb: [['Quem', 'O que diz querer', 'O que tem em jogo'], ...r.atores.map((a) => [a.nome, a.quer || '—', a.em_jogo || '—'])] }]);
  sec('O argumento de cada lado', [{ p: 'Cada argumento abaixo é de quem o defende. A aula não diz qual lado está certo.' }, { ul: r.argumentos.map((a) => '**' + a.lado + ':** ' + a.diz) }]);
  sec('Quem ganha e quem perde', [{ tb: [['Quem', 'Efeito', 'Por quê'], ...r.ganha_perde.map((x) => [x.quem, x.efeito === 'ganha' ? 'Ganha' : x.efeito === 'perde' ? 'Perde' : 'Incerto', x.porque || '—'])] },
    { av: 'É uma avaliação econômica e estratégica, não um fato. Ela pode mudar com o que acontecer depois.' }, ...(r.outras_leituras.length ? [{ h: 'Outras leituras' }, { ul: r.outras_leituras }] : [])]);
  const ret = retratoMercado(mercado);
  sec('O caminho até os mercados', [{ tb: [['Mercado', 'Por onde o fato chega', 'O que pode acontecer'], ...r.mercados.map((x) => [x.mercado, x.canal, x.pode || '—'])] },
    ...(ret ? [{ h: 'Como os mercados estavam quando a aula saiu' }, { tb: [['Ativo', 'Último preço', 'Variação no dia'], ...ret.linhas.map((x) => [x.nome, (x.moeda ? x.moeda + ' ' : '') + num(x.px, x.px >= 1000 ? 0 : 2), (x.d1 > 0 ? '+' : '') + num(x.d1) + '%'])] },
      { av: 'Preços de ' + quando(ret.em) + ', ' + ret.fonte + '. A variação é a do dia inteiro e soma todas as notícias: ela não mostra o efeito deste fato sozinho.' }] : [])]);
  sec('Fato, interpretação e dúvida', [{ h: 'Fatos confirmados' }, { ul: r.fatos }, ...(r.interpretacoes.length ? [{ h: 'Interpretações (de quem diz)' }, { ul: r.interpretacoes.map((x) => '**' + x.quem + ':** ' + x.diz) }] : []), { h: 'O que ainda não se sabe' }, { ul: r.duvidas }]);
  sec('Cenários e o que acompanhar', r.cenarios.flatMap((c) => [{ h: c.nome }, ...(c.se ? [{ p: c.se }] : []), ...(c.sinais.length ? [{ ul: c.sinais }] : [])]));
  s.push({ t: 'Revisão', b: r.revisao.map((x) => ({ q: x.q, a: x.a })) });
  s.push({ t: 'Resumo', b: [{ ul: r.resumo }] });
  const fon = [...(ev.fontes || []).map((f) => String(f.nome || '').trim() + ', ' + quando(f.publicadoEm) + '.'), ...r.fontes.map((f) => f.nome + (f.sobre ? '. ' + f.sobre : '') + '.'), ...(g.sites?.length ? ['Sites achados pela busca da IA: ' + g.sites.join(', ') + '.'] : [])];
  s.push({ t: 'Fontes', b: [{ ul: [...new Set(fon)] }, { av: 'Aula escrita por IA (' + g.modelo + ')' + (g.busca ? ', com busca na internet em ' + quando(new Date(ms).toISOString()) + '.' : ', sem busca na internet: os fatos antigos vêm do que o modelo já sabia.') + ' Confira nas fontes antes de usar um dado.' }] });
  const cap = { n: 1, id: 'geo-' + new Date(ms - 3 * H).toISOString().slice(0, 10).replace(/-/g, '') + '-' + (sigla(r.titulo).slice(0, 36).replace(/-+$/, '') || 'aula') + '-' + marca(ev.id), titulo: r.titulo, pre: r.pre || 'Nenhum capítulo anterior. A aula explica o fato do começo.', obj: r.objetivos.length ? r.objetivos : ['Entender o que aconteceu e por quê', 'Saber por onde o fato chega aos mercados'], secoes: s };
  cap.palavras = palavras(JSON.stringify(s).replace(/"[a-z]+":/g, ' ')); cap.paginas = Math.max(1, Math.round(cap.palavras / 400)); cap.horas = Math.max(10, Math.round(cap.palavras / 180 / 5) * 5) + ' min';
  return { versao: VERSAO, id: cap.id, em: ms, titulo: r.titulo, subtitulo: r.subtitulo, evento: { id: ev.id, titulo: ev.titulo, n, de: ev.primeiraPublicacao, ate: ev.ultimaAtualizacao, fontes: (ev.fontes || []).map((f) => ({ nome: String(f.nome || '').slice(0, 60), url: /^https:\/\//.test(f.url) ? String(f.url).slice(0, 900) : '', em: f.publicadoEm })) }, modelo: g.modelo, busca: !!g.busca, lugares: Array.isArray(ev.lugares) && ev.lugares.length ? ev.lugares : lugares(ev.titulo), cap };
}

const TAB = ['CREATE TABLE IF NOT EXISTS aulas_geo_v1806 (id TEXT PRIMARY KEY, em INTEGER NOT NULL, evento_id TEXT NOT NULL, evento_titulo TEXT NOT NULL, titulo TEXT NOT NULL, subtitulo TEXT NOT NULL, jornais INTEGER NOT NULL, minutos TEXT NOT NULL, busca INTEGER NOT NULL, lugares TEXT NOT NULL, json TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS aulas_geo_tentativa_v1806 (id TEXT PRIMARY KEY, em INTEGER NOT NULL, n INTEGER NOT NULL, erro TEXT)'];
let pronto = null;
async function prepara(db) { if (pronto === db) return; for (const t of TAB) await db.prepare(t).run(); pronto = db; }

/** v1808: as três primeiras aulas, pedidas à mão em 30/12/2026, entram no D1 uma vez só. Não contam no limite do dia. */
export async function semearAulasGeo(db, aulas = AULAS_INICIAIS_V1808) {
  if (!db?.prepare || !aulas?.length) return 0; await prepara(db);
  const tem = new Set(((await db.prepare('SELECT id FROM aulas_geo_v1806 WHERE evento_id LIKE ?1').bind('semente-%').all())?.results || []).map((x) => x.id)); let n = 0;
  for (const a of aulas) if (!tem.has(a.id)) { await db.prepare('INSERT OR IGNORE INTO aulas_geo_v1806 (id, em, evento_id, evento_titulo, titulo, subtitulo, jornais, minutos, busca, lugares, json) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)').bind(a.id, a.em, a.evento.id, String(a.evento.titulo).slice(0, 300), a.titulo, a.subtitulo || '', a.evento.n || 0, a.cap.horas, a.busca ? 1 : 0, a.lugares.join(','), JSON.stringify(a)).run(); n++; }
  return n;
}
const semente = (a) => String(a?.evento_id || '').startsWith('semente-');

/** Uma rodada: escolhe no máximo um fato, pede a aula e guarda. Devolve o que fez (para testes e diagnóstico). */
export async function cronAulasGeo(ms, env, deps = {}) {
  const db = env?.HISTORICO; if (!db?.prepare) return { status: 'sem_d1' };
  const ia = deps.ia || (env?.CONSELHO?.aulaGeopolitica ? (p) => env.CONSELHO.aulaGeopolitica(p) : null); if (!ia) return { status: 'sem_ia' };
  await prepara(db); if (deps.semear ?? !deps.ia) await semearAulasGeo(db).catch(() => 0); // nos testes, só quando pedido
  const aulas = (await db.prepare('SELECT id, em, evento_id, evento_titulo, titulo, lugares FROM aulas_geo_v1806 WHERE em >= ?1 ORDER BY em DESC').bind(ms - 7 * DIA).all())?.results || [], auto = aulas.filter((a) => !semente(a));
  const hoje = new Date(ms - 3 * H).toISOString().slice(0, 10), deHoje = auto.filter((a) => new Date(a.em - 3 * H).toISOString().slice(0, 10) === hoje);
  if (deHoje.length >= LIMITE_DIA) return { status: 'limite_do_dia' };
  if (auto[0] && ms - auto[0].em < INTERVALO) return { status: 'cedo' };
  const noticias = deps.noticias || await lerQuente(env, 'diario:noticias:v1').catch(() => null); if (!noticias?.eventos?.length) return { status: 'sem_noticias' };
  const tentativas = (await db.prepare('SELECT id, em, n FROM aulas_geo_tentativa_v1806 WHERE em >= ?1').bind(ms - 3 * DIA).all())?.results || [];
  const ev = candidatos([...noticias.eventos, ...agruparGeo(noticias.itens, ms, aulas)], aulas, tentativas, ms)[0]; if (!ev) return { status: 'sem_fato' };
  const ant = tentativas.find((t) => t.id === ev.id);
  await db.prepare('INSERT INTO aulas_geo_tentativa_v1806 (id, em, n, erro) VALUES (?1, ?2, ?3, NULL) ON CONFLICT(id) DO UPDATE SET em = ?2, n = ?3').bind(ev.id, ms, (ant?.n || 0) + 1).run();
  let g = null; try { g = await ia({ hoje: new Date(ms - 3 * H).toISOString().slice(0, 10), evento: { titulo: ev.titulo, n: jornais(ev) }, manchetes: manchetes(ev, noticias.itens) }); } catch (e) { g = { ok: false, motivo: String(e?.message || e).slice(0, 120) }; }
  if (!g?.ok || !g.resultado) { await db.prepare('UPDATE aulas_geo_tentativa_v1806 SET erro = ?2 WHERE id = ?1').bind(ev.id, String(g?.motivo || 'falhou').slice(0, 200) + ' | ' + (g?.tentativas || []).join('; ').slice(0, 600)).run(); return { status: 'ia_falhou', evento: ev.id, motivo: g?.motivo, tentativas: g?.tentativas }; }
  const mercado = deps.mercado !== undefined ? deps.mercado : await lerQuente(env, 'diario:mercado:v1').catch(() => null);
  const a = montarAula(g, ev, mercado, ms);
  await db.prepare('INSERT OR IGNORE INTO aulas_geo_v1806 (id, em, evento_id, evento_titulo, titulo, subtitulo, jornais, minutos, busca, lugares, json) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)').bind(a.id, ms, ev.id, String(ev.titulo).slice(0, 300), a.titulo, a.subtitulo || '', a.evento.n, a.cap.horas, a.busca ? 1 : 0, a.lugares.join(','), JSON.stringify(a)).run();
  return { status: 'aula', id: a.id, evento: ev.id, busca: a.busca, palavras: a.cap.palavras };
}

/** v1808 — GET /v1/aulas-geo?diag=1: por que saiu ou não saiu aula. Só títulos de notícia e o motivo de cada tentativa. */
export async function diagnostico(env, deps = {}, ms = Date.now()) {
  const o = { versao: 1810, agora: new Date(ms).toISOString(), ia: !!(deps.ia || env?.CONSELHO?.aulaGeopolitica), d1: !!env?.HISTORICO?.prepare };
  try {
    const db = env?.HISTORICO; let aulas = [], tent = [];
    if (db?.prepare) { await prepara(db); aulas = (await db.prepare('SELECT id, em, evento_id, evento_titulo, titulo, lugares FROM aulas_geo_v1806 WHERE em >= ?1 ORDER BY em DESC').bind(ms - 7 * DIA).all())?.results || []; tent = (await db.prepare('SELECT id, em, n, erro FROM aulas_geo_tentativa_v1806 WHERE em >= ?1 ORDER BY em DESC').bind(ms - 3 * DIA).all())?.results || []; }
    o.aulas7d = aulas.length; o.tentativas = tent.slice(0, 10).map((t) => ({ evento: t.id, em: new Date(t.em).toISOString(), n: t.n, erro: t.erro ? String(t.erro).slice(0, 300) : null }));
    const not = deps.noticias || await lerQuente(env, 'diario:noticias:v1').catch(() => null), evs = not?.eventos || [];
    o.eventos = evs.length; const grupos = agruparGeo(not?.itens, ms, aulas), todos = [...evs, ...grupos], geo = todos.filter(ehGeopolitico).sort((a, b) => jornais(b) - jornais(a)), cands = candidatos(todos, aulas, tent, ms); o.grupos = grupos.length;
    o.geopoliticos = geo.slice(0, 10).map((e) => ({ titulo: String(e.titulo || '').slice(0, 160), jornais: jornais(e), prioridade: e.prioridade || '', ultima: e.ultimaAtualizacao, candidato: cands.some((c) => c.id === e.id) }));
    o.candidatos = cands.length;
  } catch (e) { o.erro = String(e?.message || e).slice(0, 120); }
  return o;
}

/** GET /v1/aulas-geo (lista) e /v1/aulas-geo?id=... (a aula inteira). */
export async function rotaAulasGeo(req, env, E, deps = {}) {
  if (req.method === 'OPTIONS') return E({ ok: true }, req, env);
  const u = new URL(req.url), id = (u.searchParams.get('id') || '').slice(0, 80), db = env?.HISTORICO, cache = deps.cache === undefined ? globalThis.caches?.default : deps.cache;
  if (id && !/^geo-\d{8}-[a-z0-9-]+$/.test(id)) return E({ erro: 'id_invalido' }, req, env, 400, 'no-store');
  if (u.searchParams.get('diag') === '1') return E(await diagnostico(env, deps, Date.now()), req, env, 200, 'public, max-age=120');
  const k = new Request(u.origin + '/v1/aulas-geo?v=' + VERSAO + (id ? '&id=' + id : ''));
  if (cache) { const r = await cache.match(k).catch(() => null); if (r) return E(await r.json(), req, env, 200, 'public, max-age=300'); }
  try {
    if (!db?.prepare) return E({ erro: 'sem_d1' }, req, env, 503, 'no-store'); await prepara(db); let o;
    if (id) { const g = await db.prepare('SELECT json FROM aulas_geo_v1806 WHERE id = ?1').bind(id).first(); if (!g) return E({ erro: 'nao_achei' }, req, env, 404, 'public, max-age=120'); o = { versao: VERSAO, aula: JSON.parse(g.json) }; }
    else {
      if (deps.semear ?? deps.cache === undefined) await semearAulasGeo(db).catch(() => 0);
      const l = (await db.prepare('SELECT id, em, titulo, subtitulo, jornais, minutos, busca FROM aulas_geo_v1806 ORDER BY em DESC LIMIT 30').all())?.results || [];
      o = { versao: VERSAO, aulas: l.map((a) => ({ id: a.id, em: a.em, titulo: a.titulo, subtitulo: a.subtitulo, jornais: a.jornais, minutos: a.minutos, busca: !!a.busca })) };
    }
    if (cache) await cache.put(k, new Response(JSON.stringify(o), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' } })).catch(() => {});
    return E(o, req, env, 200, 'public, max-age=300');
  } catch (e) { return E({ erro: 'fora', detalhe: String(e?.message || e).slice(0, 80) }, req, env, 502, 'no-store'); }
}
