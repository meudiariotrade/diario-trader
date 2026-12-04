// Notícias urgentes v649 — isolado da rotina de alertas já existente.
// O banco push_log reserva por inscrição+hash, com retry e deduplicação persistente.
export type NoticiaUrgente = {
  titulo: string; link: string; fonte: string; publicado: number; assinatura: string; resumo?: string;
};
type Fonte = { nome: string; urls: string[] };
type Fetcher = typeof fetch;
export const RSS_FINANCEIRO: Fonte[] = [
  { nome: 'InfoMoney', urls: ['https://www.infomoney.com.br/feed/'] },
  { nome: 'Money Times', urls: ['https://www.moneytimes.com.br/mercados/feed/', 'https://www.moneytimes.com.br/feed/'] },
  { nome: 'Investing.com', urls: ['https://br.investing.com/rss/news.rss'] },
  { nome: 'Bloomberg Línea', urls: ['https://www.bloomberglinea.com.br/arc/outboundfeeds/rss.xml'] },
  { nome: 'CNBC', urls: ['https://www.cnbc.com/id/100003114/device/rss/rss.html'] },
  // A Reuters não oferece um RSS oficial estável: Google Notícias limitado ao domínio.
  { nome: 'Reuters (Google Notícias)', urls: ['https://news.google.com/rss/search?q=when%3A24h%20site%3Areuters.com&hl=en-US&gl=US&ceid=US:en'] },
];
export const X_PERFIS = ['FirstSquawk', 'DeItaone'];
const PARAR = new Set(('a o as os um uma uns umas de da do das dos na no nas nos em por para com e ou que ao aos sua seu suas seus the an and or to from in on for of with by at this that is are was were has have after before amid about says said news mercado markets market sobre apos hoje ontem agora nova novo new latest update updates live breaking report reports shares stocks stock').split(' '));
const PORTAIS = '(?:InfoMoney|Money\\s*Times|Investing(?:\\.com)?|Bloomberg\\s*L[ií]nea|CNBC|Reuters|Finnhub|MarketWatch|Google\\s*News|FirstSquawk|DeItaone)';
const limpaHtml = (s: unknown) => String(s || '')
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&#(x[0-9a-f]+|\d+);/gi, (_, n: string) => {
    const v = n.toLowerCase().startsWith('x') ? parseInt(n.slice(1), 16) : parseInt(n, 10);
    return v > 0 && v <= 0x10ffff ? String.fromCodePoint(v) : '';
  })
  .replace(/&(?:amp|lt|gt|quot|apos|nbsp);/gi, (m) => ({ '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&nbsp;': ' ' } as Record<string,string>)[m.toLowerCase()] || m)
  .replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
export function tituloLimpo(t: unknown): string {
  let s = limpaHtml(t);
  s = s.replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\b(?:pic\.twitter\.com|t\.co)\/\S+/gi, ' ')
    .replace(new RegExp('\\s*\\(\\s*' + PORTAIS + '\\s*\\)\\s*$', 'i'), '')
    .replace(new RegExp('\\s*[-|–—]\\s*' + PORTAIS + '\\s*$', 'i'), '')
    .replace(/^\s*(?:BREAKING|URGENT|FLASH|PLANTÃO|JUST IN|ALERT)\s*[:\-–]\s*/i, '')
    .replace(/\s+/g, ' ').trim();
  return s.slice(0, 240);
}
export function resumoLimpo(desc: unknown, titulo = ''): string {
  let s = limpaHtml(desc)
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\b(?:pic\.twitter\.com|t\.co)\/\S+/gi, ' ')
    .replace(/(?:^|\s)@[a-z0-9_]{2,30}\b/gi, ' ')
    .replace(/^\s*(?:BREAKING|URGENT|FLASH|PLANTÃO|JUST IN|ALERT|RT)\s*[:\-–]?\s*/i, '')
    .replace(/\s+/g, ' ').trim();
  if (s.length < 25) return '';
  const nt = normal(titulo), ns = normal(s);
  if (nt && (ns === nt || ns.startsWith(nt.slice(0, 40)) || nt.startsWith(ns.slice(0, 40)))) return '';
  return s.length > 220 ? s.slice(0, 217).replace(/\s+\S*$/, '') + '…' : s;
}
export function pareceIngles(texto: string): boolean {
  const s = String(texto || '').trim();
  if (!s || /[áàâãéêíóôõúç]/i.test(s)) return false;
  const hits = s.match(/\b(?:the|and|with|after|amid|says|said|oil|crude|rates|shares|stocks|ministry|ukraine|russia|china|trump|fed|cuts|rises|falls|drops|jumps|reports|warns|plans|talks|deal|bank|market|price|inflation|tariff|tariffs|sanctions|attack|strikes|energy|gas|output|opec|treasury|dollar|yields|earnings|growth)\b/gi);
  return (hits?.length || 0) >= 2;
}
const normal = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const PESSOAL = /\b(?:moneyist|dear penny|husband|wife|wedding|horoscope|boyfriend|girlfriend|divorce|marriage|zodiac|astrology|mpox|monkeypox|measles|celebrity|fashion|relationship|retire at|should i marry|should i divorce|should i retire|personal advice|my spouse|my wife|my husband)\b/i;
export function temaPrioritario(titulo: string): 'petroleo' | 'minerio' | 'acoes' | 'politica' | '' {
  const n = normal(titulo);
  const petroleo = /\b(?:petroleo|brent|wti|oil|crude|opec|opep|petrobras|petr[34]|diesel|refinaria|refinery)\b/.test(n);
  const minerio = /\b(?:minerio|iron ore|iron-ore|siderurgia|steel|vale3|csn mineracao|mining)\b/.test(n);
  const acoes = /\b(?:acoes|acao|stocks|shares|equities|ibovespa|ibov|nasdaq|bolsa|earnings|balanco|dividendos|lucro|resultados|petrobras|vale3|b3)\b/.test(n);
  const politico = /\b(?:governo|congresso|senado|presidente|election|eleicoes|congress|senate|white house|trump|tarifa|tariff|sancoes|sanctions|guerra|war|orcamento|impostos|tax)\b/.test(n);
  const economico = /\b(?:fiscal|mercado|market|economia|economy|comercio|trade|export|import|tarif|tax|sanc|guerra|war|petroleo|oil|minerio|iron|bolsa|stocks|acoes|juros|rates|dolar|dollar|energia|energy|credito|debt)\b/.test(n);
  if (petroleo) return 'petroleo';
  if (minerio) return 'minerio';
  if (politico && economico) return 'politica';
  if (acoes) return 'acoes';
  return '';
}
export function mancheteUrgente(titulo: string): boolean {
  const n = normal(titulo);
  if (PESSOAL.test(n)) return false;
  if (/\b(?:copom|selic|fed|powell|fomc|payroll|cpi|ipca|tarifas?|tariffs?|petroleo|oil|crude|opep|opec|guerra|war|petrobras|petr[34]|bitcoin|btc)\b/.test(n)) return true;
  if (/\b(?:VALE3|mineradora\s+vale|minerio de ferro|iron ore)\b/i.test(titulo) || /\bVale\b/.test(titulo)) return true;
  const t = temaPrioritario(titulo);
  return (t === 'politica' || t === 'acoes') &&
    /\b(?:breaking|urgent|urgente|aprova|aprovou|decide|decidiu|anuncia|anunciou|ataque|attack|votacao|vote|suspende|corta|cuts|sanctions|sancoes|tarifas|tariffs|embargo|dividendo|earnings|balanco|lucro|revenue|receita|prejuizo|losses|regulacao|regulation|intervencao|intervention|crise|crisis)\b/.test(n);
}
export function assinaturaNoticia(titulo: string): string {
  const n = normal(tituloLimpo(titulo))
    .replace(/\bfederal reserve\b/g, 'fed')
    .replace(/\bbanco central (?:americano|dos estados unidos)\b/g, 'fed')
    .replace(/\bopec\b/g, 'opep')
    .replace(/\b(?:oil|crude)\b/g, 'petroleo')
    .replace(/\b(?:tariffs?|tarifas)\b/g, 'tarifa')
    .replace(/\b(?:war)\b/g, 'guerra')
    .replace(/\b(?:bitcoin)\b/g, 'btc')
    .replace(/\b(?:stocks|shares)\b/g, 'acoes')
    .replace(/\b(?:rates|rate)\b/g, 'juros');
  const palavras = n.replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/)
    .filter((p) => p.length >= 3 && !PARAR.has(p));
  return [...new Set(palavras)].sort().slice(0, 32).join('|');
}
export function mesmaNoticia(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const A = new Set(a.split('|')), B = new Set(b.split('|'));
  if (Math.min(A.size, B.size) < 3) return false;
  const inter = [...A].filter((x) => B.has(x)).length;
  const jaccard = inter / (A.size + B.size - inter);
  return jaccard >= 0.78 || (inter / Math.min(A.size, B.size) >= 0.90 && jaccard >= 0.60);
}
export function janelaNoticias(agora = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo', weekday: 'short', hour: '2-digit',
    minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(agora).map((x) => [x.type, x.value]));
  // Abrange o pregão brasileiro e a sessão americana regular, sem impedir feriados dos EUA.
  const pregao = !['Sat', 'Sun'].includes(p.weekday) && +p.hour >= 9 && +p.hour < 18;
  const intervalo = pregao ? 2 : 10;
  return { pregao, intervalo, consultar: +p.minute % intervalo === 0, idadeMaxMs: (intervalo + 7) * 60_000 };
}
function linkSeguro(link: unknown): string {
  try {
    const u = new URL(limpaHtml(link));
    if (u.protocol !== 'https:' || u.username || u.password || u.port || u.hostname === 'localhost') return '';
    return u.href.slice(0, 1200);
  } catch { return ''; }
}
function tag(xml: string, nome: string): string {
  const m = new RegExp('<' + nome + '\\b[^>]*>([\\s\\S]*?)<\\/' + nome + '>', 'i').exec(xml);
  return m ? limpaHtml(m[1]) : '';
}
export function lerRSS(xml: string, fonte: string): NoticiaUrgente[] {
  const entradas = xml.slice(0, 650_000).match(/<(?:item|entry)\b[^>]*>[\s\S]*?<\/(?:item|entry)>/gi) || [];
  const itens: NoticiaUrgente[] = [];
  for (const bloco of entradas.slice(0, 55)) {
    const titulo = tituloLimpo(tag(bloco, 'title'));
    const href = /<link\b[^>]*\bhref=["']([^"']+)["']/i.exec(bloco)?.[1] || '';
    const link = linkSeguro(tag(bloco, 'link') || href || tag(bloco, 'guid'));
    const pub = tag(bloco, 'pubDate') || tag(bloco, 'published') || tag(bloco, 'updated') || tag(bloco, 'dc:date');
    const publicado = Date.parse(pub);
    if (titulo.length < 12 || !link || !Number.isFinite(publicado)) continue;
    const resumo = resumoLimpo(tag(bloco, 'description') || tag(bloco, 'summary'), titulo);
    itens.push({ titulo, link, fonte, publicado, assinatura: assinaturaNoticia(titulo), ...(resumo ? { resumo } : {}) });
  }
  return itens;
}
async function baixarRSS(fonte: string, url: string, fetcher: Fetcher): Promise<NoticiaUrgente[]> {
  const r = await fetcher(url, { signal: AbortSignal.timeout(6500), headers: {
    Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml',
    // FxTwitter fornece RSS válido, mas pode rejeitar User-Agent de robô (404).
    ...(url.startsWith('https://fxtwitter.com/') ? {} : { 'User-Agent': 'DiarioTraderNewsMonitor/1.0' }),
  } });
  if (!r.ok) throw Error('RSS ' + r.status);
  const xml = await r.text();
  const itens = lerRSS(xml, fonte);
  if (!itens.length) throw Error('RSS vazio ou sem datas');
  return itens;
}
async function fonteRSS(fonte: Fonte, fetcher: Fetcher) {
  // Alternativas só quando o feed principal falha; nunca busca HTML protegido.
  for (const url of fonte.urls) {
    try { return await baixarRSS(fonte.nome, url, fetcher); } catch { /* próxima URL */ }
  }
  throw Error('Feed indisponível: ' + fonte.nome);
}
// O provedor FxEmbed documenta dois domínios RSS. Uma fonte fora do ar não
// impede as notícias dos portais e o próximo ciclo tenta novamente com intervalo seguro.
const X_FALHA_ATE = new Map<string, number>();
async function fonteX(perfil: string, fetcher: Fetcher) {
  if (Date.now() < (X_FALHA_ATE.get(perfil) || 0))
    throw Error('Feed X em recuperação: @' + perfil);
  const urls = [
    'https://fxtwitter.com/' + perfil + '/feed.xml?count=30',
    'https://fixupx.com/' + perfil + '/feed.xml?count=30',
  ];
  for (const url of urls) {
    try {
      const itens = await baixarRSS('X @' + perfil, url, fetcher);
      X_FALHA_ATE.delete(perfil);
      return itens;
    } catch { /* tentar apenas o outro domínio, sem fan-out paralelo */ }
  }
  X_FALHA_ATE.set(perfil, Date.now() + 5 * 60_000);
  throw Error('Feed X temporariamente indisponível: @' + perfil);
}
async function fonteFinnhub(categoria: string, chave: string, fetcher: Fetcher): Promise<NoticiaUrgente[]> {
  const r = await fetcher('https://finnhub.io/api/v1/news?category=' + categoria + '&token=' + encodeURIComponent(chave), {
    signal: AbortSignal.timeout(7000), headers: { Accept: 'application/json' },
  });
  if (!r.ok) throw Error('Finnhub ' + categoria + ' HTTP ' + r.status);
  const j = await r.json();
  if (!Array.isArray(j)) throw Error('Finnhub: resposta inválida');
  return j.slice(0, 100).map((x: any) => {
    const titulo = tituloLimpo(x.headline), link = linkSeguro(x.url);
    const publicado = Number(x.datetime) * 1000;
    const resumo = resumoLimpo(x.summary, titulo);
    return { titulo, link, fonte: 'Finnhub ' + categoria, publicado, assinatura: assinaturaNoticia(titulo), ...(resumo ? { resumo } : {}) };
  }).filter((x: NoticiaUrgente) => x.titulo.length >= 12 && x.link && Number.isFinite(x.publicado));
}
// Coleta RSS compartilhada do Cloudflare. Sem token, sem acesso ao banco.
// Se cache estiver velho, vazio ou indisponível, a rotina original permanece como reserva.
export async function buscarCloudflareNoticias(agora = new Date(), fetcher: Fetcher = fetch): Promise<NoticiaUrgente[]> {
  const r=await fetcher('https://diario-trader.lucianosilva43567.workers.dev/v1/noticias',{
    signal:AbortSignal.timeout(5500),headers:{Accept:'application/json'}
  });
  if(!r.ok)throw Error('Cloudflare '+r.status);
  const j=await r.json();
  const ts=Date.parse(j?.atualizadoEm||''),ms=agora.getTime();
  if(!Array.isArray(j?.itens)||j.desatualizado||!Array.isArray(j.fontesOk)||
     !j.fontesOk.length||!Number.isFinite(ts)||ts>ms+300000||ms-ts>15*60000)
    throw Error('Cloudflare sem cache válido');
  const validos:NoticiaUrgente[]=[];
  for(const n of j.itens.slice(0,50)){
    const titulo=tituloLimpo(n.t),link=linkSeguro(n.l),publicado=Date.parse(n.d);
    if(titulo.length<12||!link||!Number.isFinite(publicado)||publicado>ms+120000||
       publicado<ms-24*3600000)continue;
    const assinatura=assinaturaNoticia(titulo);
    const resumo=resumoLimpo(n.resumo||n.desc||n.summary||'',titulo);
    if(assinatura)validos.push({titulo,link,publicado,
      fonte:String(n.fonte||'Cloudflare').slice(0,60),assinatura,...(resumo?{resumo}:{})});
  }
  if(!validos.length)throw Error('Cloudflare sem notícias válidas');
  return validos;
}

/** v1244: notícias da Mesa (Cloudflare) com nota de importância calculada por regras; entram no push acima do corte. */
export async function buscarMesa(agora = new Date(), fetcher: Fetcher = fetch, corte = 60): Promise<NoticiaUrgente[]> {
  const r = await fetcher('https://diario-trader.lucianosilva43567.workers.dev/v1/mesa?min=' + corte, { signal: AbortSignal.timeout(5500), headers: { Accept: 'application/json' } });
  if (!r.ok) return [];
  const j = await r.json(), ms = agora.getTime(), out: NoticiaUrgente[] = [];
  for (const it of (Array.isArray(j?.itens) ? j.itens : []).slice(0, 20)) {
    const nota = Number(it?.nota), quando = Date.parse(it?.ultima || '');
    if (!(nota >= corte) || !Number.isFinite(quando) || quando > ms + 120000 || ms - quando > 4 * 3600000) continue;
    const recente = ms - quando <= 90 * 60000;
    const fonte = (it.fontes || []).find((f: any) => linkSeguro(f?.url));
    const link = fonte ? linkSeguro(fonte.url) : '';
    const titulo = tituloLimpo(it.ia?.titulo_pt || it.titulo);
    if (titulo.length < 12 || !link) continue;
    const partes = [it.ia?.resumo, it.ia?.porque ? 'Por que importa: ' + it.ia.porque : ''].filter(Boolean).join(' ');
    const resumo = resumoLimpo(partes || (it.motivos || []).slice(0, 2).join('; '), titulo);
    if (recente) out.push({ titulo, link, publicado: quando, fonte: 'Mesa · nota ' + Math.round(nota), assinatura: assinaturaNoticia(titulo), ...(resumo ? { resumo } : {}) });
    // E4: reação forte medida (|movimento de 15 min| no percentil >= 90 dos últimos 5 pregões) vira um segundo aviso.
    if (it.reacao?.forte && typeof it.reacao.texto === 'string') {
      // Título próprio (números da reação) para não ser descartado como repetição da notícia original.
      const t2 = tituloLimpo('Reação forte do mercado: ' + String(it.reacao.texto).split(';')[0].split(', maior')[0]), em = Date.parse(it.reacao.em || '');
      if (Number.isFinite(em) && ms - em <= 30 * 60000) out.push({ titulo: t2, link, publicado: em, fonte: 'Mesa · reação', assinatura: assinaturaNoticia(t2), resumo: resumoLimpo('Depois de: ' + titulo + '. ' + it.reacao.texto, t2) });
    }
  }
  return out;
}

export async function coletarNoticias(chave: string, agora = new Date(), fetcher: Fetcher = fetch, modo: 'completo' | 'leve' = 'completo') {
  // O cron coleta 3 RSS financeiros + 2 perfis X + Finnhub general; não gera Jornal nem IA.
  // O modo completo continua disponível para diagnóstico pontual, nunca no cron.
  // No cron leve, um único snapshot Cloudflare substitui três downloads RSS repetidos.
  // Os perfis X e o Finnhub continuam independentes; o modo completo mantém sua auditoria.
  let publicas:NoticiaUrgente[]=[];
  let cloudOK=false;
  if(modo==='leve')try{
    publicas=await buscarCloudflareNoticias(agora,fetcher);
    cloudOK=publicas.length>0;
  }catch{cloudOK=false;}
  const fontes = modo === 'leve'
    ? (cloudOK?[]:RSS_FINANCEIRO.filter((f) => ['InfoMoney', 'Money Times', 'CNBC'].includes(f.nome)))
    : RSS_FINANCEIRO;
  const categorias = modo === 'leve' ? ['general'] : ['general', 'forex', 'crypto'];
  // v940: Cloudflare já coletou os mesmos perfis do X e agora suporta Finnhub.
  // Não consultar novamente uma fonte com itens válidos no snapshot; se ausente
  // ou cache vencido, a fonte antiga continua como fallback independente.
  const fontesNoSnapshot = new Set(publicas.map((n) => n.fonte));
  const xPendentes = X_PERFIS.filter((p) =>
    !cloudOK || !fontesNoSnapshot.has('X · @' + p));
  const finnhubPendentes = categorias.filter((c) =>
    !cloudOK || !fontesNoSnapshot.has('Finnhub ' + c));
  const tarefas: { nome: string; executar: () => Promise<NoticiaUrgente[]> }[] = [
    ...(cloudOK?[{nome:'Cloudflare RSS e provedores compartilhados',executar:async()=>publicas}]:[]),
    ...fontes.map((f) => ({ nome: f.nome, executar: () => fonteRSS(f, fetcher) })),
    ...xPendentes.map((p) => ({ nome: 'X @' + p, executar: () => fonteX(p, fetcher) })),
    ...(chave ? finnhubPendentes.map((c) => ({ nome: 'Finnhub ' + c, executar: () => fonteFinnhub(c, chave, fetcher) })) : []),
  ];
  const respostas = await Promise.allSettled(tarefas.map((t) => t.executar()));
  const falhas = respostas.flatMap((r, i) => r.status === 'rejected' ? [tarefas[i].nome] : []);
  const intervalo = janelaNoticias(agora).idadeMaxMs, ms = agora.getTime();
  const todos = respostas.flatMap((r) => r.status === 'fulfilled' ? r.value : []);
  const mesa = await buscarMesa(agora, fetcher).catch(() => [] as NoticiaUrgente[]);
  const urgentes = [...mesa, ...todos.filter((x) =>
    x.publicado >= ms - intervalo && x.publicado <= ms + 120_000 && mancheteUrgente(x.titulo))];
  // A Mesa vem primeiro (texto explicado); manchete igual de outra fonte é descartada pela assinatura.
  urgentes.sort((a, b) => Number(/^Mesa ·/.test(b.fonte)) - Number(/^Mesa ·/.test(a.fonte)) || b.publicado - a.publicado);
  const unicos: NoticiaUrgente[] = [];
  for (const n of urgentes) if (n.assinatura && !unicos.some((x) => mesmaNoticia(x.assinatura, n.assinatura))) unicos.push(n);
  return { noticias: unicos, fontesOk: respostas.length - falhas.length, fontesFalhas: falhas, examinadas: todos.length };
}
async function hash(s: string): Promise<string> {
  const v = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  return [...v].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 32);
}
async function hashCompleto(s: string): Promise<string> {
  const v = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  return [...v].map(x => x.toString(16).padStart(2, '0')).join('');
}
const FONTE_INTERNACIONAL = /(?:Finnhub|X\s*[·\-]?\s*@|FirstSquawk|DeItaone|CNBC|Reuters|MarketWatch|Bloomberg\b(?!\s*L[ií]nea))/i;
async function traduzirTextoPT(texto: string, fonte: string, fetcher: Fetcher): Promise<string> {
  const s = String(texto || '').trim();
  if (!s || (!FONTE_INTERNACIONAL.test(fonte) && !pareceIngles(s))) return s;
  try {
    const url = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=pt&dt=t&q=' + encodeURIComponent(s);
    const r = await fetcher(url, { signal: AbortSignal.timeout(4000) });
    if (!r.ok) return s;
    const j = await r.json();
    const traduzido = Array.isArray(j?.[0]) ? j[0].map((x: any) => String(x?.[0] || '')).join('').trim() : '';
    return traduzido.length >= 10 ? tituloLimpo(traduzido) : s;
  } catch { return s; }
}
async function tituloEmPortugues(n: NoticiaUrgente, fetcher: Fetcher): Promise<string> {
  return traduzirTextoPT(n.titulo, n.fonte, fetcher);
}
export function formatarPushNoticia(op: {
  titulo: string; resumo?: string; tema?: string; ativos?: string[]; publicado?: number | string;
}): { title: string; body: string } {
  const titLimpo = tituloLimpo(op.titulo);
  const resLimpo = resumoLimpo(op.resumo || '', titLimpo);
  const nomesTema: Record<string, string> = {
    petroleo: 'Petróleo · Alerta de Mercado',
    minerio: 'Minério · Alerta de Mercado',
    acoes: 'Ações · Alerta de Mercado',
    politica: 'Macro & Política · Alerta',
  };
  const title = (Array.isArray(op.ativos) && op.ativos.length
    ? op.ativos.slice(0, 3).join(', ') + ' · Alerta de Ativo'
    : (nomesTema[String(op.tema || '')] || 'Alerta de Mercado')).slice(0, 64);
  const ts = typeof op.publicado === 'number' ? op.publicado : Date.parse(String(op.publicado || ''));
  const horaBRT = Number.isFinite(ts)
    ? new Date(ts).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }) + ' BRT'
    : '';
  let corpo = titLimpo;
  if (resLimpo) {
    const sep = /[.!?…]$/.test(corpo) ? ' ' : ' — ';
    corpo = corpo + sep + resLimpo;
  }
  if (corpo.length > 260) corpo = corpo.slice(0, 257).replace(/\s+\S*$/, '') + '…';
  if (horaBRT && corpo.length + horaBRT.length + 3 <= 290) corpo = corpo + ' · ' + horaBRT;
  return { title, body: corpo.slice(0, 290) };
}
/** Dados públicos agregados. A lista privada de ativos nunca é enviada à Cloudflare. */
export type EventoPublico = {
  id: string; titulo: string; prioridade: string; ultimaAtualizacao: string;
  relacoes?: {diretos?: string[]; hipoteses?: string[]};
  fontes?: { nome: string; url: string; publicadoEm: string }[];
};
export function eventosParaAtivo(eventos: EventoPublico[], ativos: string[], agora = Date.now()) {
  const interesse = new Set(ativos.map(x => String(x).toUpperCase()).filter(x => /^[A-Z0-9.^_-]{2,24}$/.test(x)));
  if (!interesse.size || !Array.isArray(eventos)) return [];
  return eventos.filter(e => {
    if (!e || e.prioridade !== 'alta' || !/^evt-[a-z0-9]{4,16}$/.test(e.id)) return false;
    const horario = Date.parse(e.ultimaAtualizacao);
    return Number.isFinite(horario) && horario <= agora + 120_000 && agora - horario <= 30 * 60_000 &&
      Array.isArray(e.fontes) && e.fontes.some(f => !!linkSeguro(f.url) && Number.isFinite(Date.parse(f.publicadoEm))) &&
      (e.relacoes?.diretos || []).some(t => interesse.has(String(t).toUpperCase()));
  }).slice(0, 4);
}
async function buscarEventosPublicos(agora: Date, fetcher: Fetcher): Promise<EventoPublico[]> {
  const r=await fetcher('https://diario-trader.lucianosilva43567.workers.dev/v2/eventos',{
    headers:{Accept:'application/json'},signal:AbortSignal.timeout(5500)
  });
  if(!r.ok)throw new Error('Eventos Cloudflare HTTP '+r.status);
  const j=await r.json(),ts=Date.parse(j?.atualizadoEm||'');
  if(j?.desatualizado || !Array.isArray(j?.eventos) || !Number.isFinite(ts) ||
    ts>agora.getTime()+120_000 || agora.getTime()-ts>15*60_000)
    throw new Error('Linha do tempo desatualizada');
  return j.eventos.slice(0, 65);
}

export async function dispararNoticias(op: {
  cliente: any; subs: any[]; enviar: (sub: any, payload: Record<string, unknown>, chave: string) => Promise<boolean>;
  token: string; agora?: Date; fetcher?: Fetcher;
}) {
  const agora = op.agora || new Date(), janela = janelaNoticias(agora);
  if (!janela.consultar) return { consultou: false, intervalo: janela.intervalo, enviados: 0 };
  if (!op.subs.length) return { consultou: false, intervalo: janela.intervalo, enviados: 0, semInscricoes: true };
  /* Um único GET público por ciclo. Falha opcional não interrompe o push original. */
  let eventosPublicos: EventoPublico[]=[];
  if (op.subs.some(s=>s.prefs?.on?.intel===true && Array.isArray(s.prefs?.intelAtivos) && s.prefs.intelAtivos.length))
    try {eventosPublicos=await buscarEventosPublicos(agora,op.fetcher||fetch);}catch{/* mantém notificações atuais */}
  const dados = await coletarNoticias(op.token, agora, op.fetcher || fetch, 'leve');
  // Traduz título e resumo uma vez por notícia (sem alterar a assinatura usada para deduplicar).
  const fetcher = op.fetcher || fetch;
  const titulos = await Promise.all(dados.noticias.map((n) => tituloEmPortugues(n, fetcher)));
  const resumos = await Promise.all(dados.noticias.map((n) => n.resumo ? traduzirTextoPT(n.resumo, n.fonte, fetcher) : Promise.resolve('')));
  const assinaturasPT = titulos.map(assinaturaNoticia);
  // Agrupa a mesma notícia também quando uma fonte a publicou em inglês e outra em português.
  const indices: number[] = [];
  for (let i = 0; i < dados.noticias.length; i++) {
    if (!indices.some((j) => mesmaNoticia(assinaturasPT[i], assinaturasPT[j]) ||
      mesmaNoticia(dados.noticias[i].assinatura, dados.noticias[j].assinatura))) indices.push(i);
  }
  // Reserva permanente por conta, compartilhada entre os aparelhos no mesmo ciclo.
  // A unicidade no Postgres impede dois cron jobs concorrentes de reenviar o mesmo evento.
  const reservas = new Map<string, Promise<boolean>>();
  let enviados = 0, falhasEnvio = 0;
  const resultados = await Promise.allSettled(op.subs.map(async (sub) => {
    // Falha fechada: se o histórico não puder ser lido, não envia (evita spam).
    const { data: anteriores, error } = await op.cliente.from('push_log')
      .select('chave,payload,status,em').like('chave', sub.id + '|urg|%')
      .gte('em', new Date(agora.getTime() - 48 * 3600_000).toISOString())
      .order('em', { ascending: false }).limit(250);
    if (error) throw Error('Histórico de notícias indisponível');
    const hoje = agora.toISOString().slice(0, 10);
    const jaEnviados = (anteriores || []).filter((x: any) =>
      x.status === 'enviado' && String(x.em || '').slice(0, 10) === hoje).length;
    // Limites de notificação por aparelho: 12 notícias/dia e 3 a cada ciclo, sem spam.
    if (jaEnviados >= 12) return { n: 0, erros: 0 };
    const assinaturas = (anteriores || []).flatMap((x: any) => [
      String(x.payload?.data?.assinatura || assinaturaNoticia(String(x.payload?.body || x.payload?.title || ''))),
      String(x.payload?.data?.assinatura_original || assinaturaNoticia(String(x.payload?.data?.titulo_original || ''))),
    ]).filter(Boolean);
    let n = 0, erros = 0;
    const ativosSub=sub.prefs?.on?.intel===true ? (Array.isArray(sub.prefs?.intelAtivos) ? sub.prefs.intelAtivos.slice(0,40) : []) : [];
    const relevantes=eventosParaAtivo(eventosPublicos,ativosSub,agora.getTime());
    const linksNotificados=new Set<string>();
    /* A mesma inscrição VAPID continua responsável por entregar em segundo plano.
       Reserva atômica por evento + aparelho previne 10 notificações sobre a mesma história. */
    for(const evento of relevantes.slice(0,2)) {
      if(n >= 3 || jaEnviados+n >= 12)break;
      const afetados=(evento.relacoes?.diretos||[]).filter(t=>ativosSub.includes(t));
      if(!afetados.length)continue;
      const fonte=evento.fontes?.find(f=>!!linkSeguro(f.url));
      if(!fonte)continue;
      const tituloPT = await traduzirTextoPT(evento.titulo, fonte.nome || '', fetcher);
      const fmt = formatarPushNoticia({ titulo: tituloPT, ativos: afetados, publicado: evento.ultimaAtualizacao });
      const payload={
        title:fmt.title,
        body:fmt.body,
        tag:'int-'+evento.id,
        data:{go:'mercado',r:'noticias',evento_id:evento.id,ativo:afetados[0],url:fonte.url}
      };
      try{
        if(await op.enviar(sub,payload,sub.id+'|int|'+evento.id)){
          n++;for(const f of evento.fontes||[])linksNotificados.add(f.url);
        }
      }catch{erros++;}
    }
    for (const i of indices) {
      if (n >= 3 || jaEnviados + n >= 12) break;
      const item = dados.noticias[i], assinatura = assinaturasPT[i];
      if(linksNotificados.has(item.link))continue;
      if (assinaturas.some((a: string) => mesmaNoticia(a, assinatura) || mesmaNoticia(a, item.assinatura))) continue;
      const identificador = assinatura + '|' + new Date(item.publicado).toISOString().slice(0, 10);
      const id = await hash(identificador);
      if (sub.user_id) {
        const hashLongo = await hashCompleto(identificador);
        const chave = String(sub.user_id) + '|' + hashLongo;
        if (!reservas.has(chave)) reservas.set(chave, (async () => {
          const { data, error: eReserva } = await op.cliente.from('noticias_urgentes_notificadas')
            .upsert({
              user_id: sub.user_id, noticia_hash: hashLongo,
              titulo: titulos[i].slice(0, 220), url: item.link,
              fonte: item.fonte, publicada_em: new Date(item.publicado).toISOString(),
            }, { onConflict: 'user_id,noticia_hash', ignoreDuplicates: true })
            .select('noticia_hash');
          if (eReserva) throw Error('Falha ao reservar notícia permanente');
          return !!data?.length;
        })());
        // Se o banco não puder confirmar a reserva, falha fechada em vez de gerar spam.
        if (!(await reservas.get(chave)!)) continue;
      }
      const tema = temaPrioritario(item.titulo);
      const fmt = formatarPushNoticia({ titulo: titulos[i], resumo: resumos[i], tema, publicado: item.publicado });
      const payload = {
        title: fmt.title,
        body: fmt.body,
        tag: 'urg-' + id,
        data: { go: 'mercado', r: 'noticias', url: item.link, noticia_id: id, tema, assinatura, assinatura_original: item.assinatura, titulo_original: item.titulo },
      };
      try { if (await op.enviar(sub, payload, sub.id + '|urg|' + id)) n++; else erros++; }
      catch { erros++; }
      assinaturas.push(assinatura, item.assinatura);
    }
    return { n, erros };
  }));
  for (const r of resultados) {
    if (r.status === 'fulfilled') { enviados += r.value.n; falhasEnvio += r.value.erros; }
    else falhasEnvio++;
  }
  return {
    consultou: true, intervalo: janela.intervalo, fontesOk: dados.fontesOk,
    fontesFalhas: dados.fontesFalhas, examinadas: dados.examinadas,
    urgentes: indices.length, enviados, falhasEnvio,
  };
}
