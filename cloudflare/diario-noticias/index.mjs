import {cronSentimento} from './sentimento-v964.mjs';
import {scanMercadoV954,cotacaoMetaV954,agendarDiagnosticoFinnhubV954} from './cotacoes-v954.mjs';
// Motor de notícias públicas. Não consulta Supabase, dados financeiros privados nem IA.
import '../../src/shared/sessoes-mercado.js';
import {buscarFinnhubV940,mesclarFinnhubV940} from './finnhub-v940.mjs';
import {FLOW_KEY,coletarFluxo} from './fluxo.mjs';
import {agruparEventos} from './eventos.mjs';
import {coletarAgenda,coletarSentimento,agendaAgora,sentimentoAgora} from './dados-publicos.mjs';
import {coletarJuros} from './juros.mjs';
import {seriePublica} from './series.mjs';
import {coletarAnalogia,analogiaAgora} from './analogia.mjs';
import {coletarExtras,extrasAgora,registrarReacoes} from './extras.mjs';
import {buscarPrecos,temChaves} from './precos.mjs';
import {buscarCandles} from './candles.mjs';
import {criptoMesa} from './cripto-v1277.mjs';
import {macroResponder} from './macro-gerado.mjs';
import {ewzColeta,ewzAgora} from './ewz.mjs';
import {resolveLogos} from './logos.mjs';
import {loadQuotes as adrsCotacoes,limpa as adrLimpa} from './adrs.mjs';
const AGENDA_KEY=s=>'diario:agenda:v1:'+s, SENT_KEY='diario:sentimento:v1', JUROS_KEY='diario:juros:v1';
/* v820: Juros e DI a cada 10 min no horário de mercado (08:30–18:30, dias úteis); de hora em hora fora dele. */
export function jurosAgora(date){const b=globalThis.DiarioSessoes.local(+date,'America/Sao_Paulo');return !b.weekend&&b.minute>=510&&b.minute<1110?b.minute%10===0:b.minute%60===0;}
export {agruparEventos} from './eventos.mjs';
const KEY = 'diario:noticias:v1';
const FONTES = [
  { nome: 'InfoMoney', host: 'infomoney.com.br', url: 'https://www.infomoney.com.br/feed/' },
  { nome: 'Money Times', host: 'moneytimes.com.br', url: 'https://www.moneytimes.com.br/mercados/feed/' },
  { nome: 'CNBC', host: 'cnbc.com', url: 'https://www.cnbc.com/id/100003114/device/rss/rss.html' },
  /* v836: mais fontes públicas (nacional e internacional); fonte fora do ar é ignorada e listada como indisponível. */
  { nome: 'Estadão Economia', host: 'estadao.com.br', url: 'https://www.estadao.com.br/arc/outboundfeeds/feeds/rss/sections/economia/' },
  { nome: 'Bloomberg Línea', host: 'bloomberglinea.com.br', url: 'https://www.bloomberglinea.com.br/arc/outboundfeeds/rss/?outputType=xml' },
  { nome: 'Investing.com Brasil', host: 'br.investing.com', url: 'https://br.investing.com/rss/news.rss' },
  { nome: 'CNBC Economia', host: 'cnbc.com', url: 'https://www.cnbc.com/id/20910258/device/rss/rss.html' },
  { nome: 'MarketWatch', host: 'marketwatch.com', url: 'https://feeds.content.dowjones.io/public/rss/mw_topstories' },
  { nome: 'Federal Reserve', host: 'federalreserve.gov', url: 'https://www.federalreserve.gov/feeds/press_all.xml' },
  { nome: 'SEC EDGAR', host: 'sec.gov', url: 'https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=8-K&output=atom', formato:'atom' },
  /* v1405: portais cripto em tempo real (RSS público, validados); tudo deles entra na aba Cripto. */
  { nome: 'CoinDesk', host: 'coindesk.com', url: 'https://www.coindesk.com/arc/outboundfeeds/rss/', temaFixo:'cripto' },
  { nome: 'Cointelegraph', host: 'cointelegraph.com', url: 'https://cointelegraph.com/rss', temaFixo:'cripto' },
  { nome: 'Decrypt', host: 'decrypt.co', url: 'https://decrypt.co/feed', temaFixo:'cripto' },
  { nome: 'The Block', host: 'theblock.co', url: 'https://www.theblock.co/rss.xml', temaFixo:'cripto' },
  { nome: 'Livecoins', host: 'livecoins.com.br', url: 'https://livecoins.com.br/feed/', temaFixo:'cripto' },
  { nome: 'Portal do Bitcoin', host: 'portaldobitcoin.uol.com.br', url: 'https://portaldobitcoin.uol.com.br/feed/', temaFixo:'cripto' },
  /* v1406: novas fontes pedidas pelo Luciano. RSS validado ao vivo; Google News (site:) p/ quem não tem RSS público; IBGE via API oficial (JSON). Fonte fora do ar é ignorada e listada como indisponível. */
  { nome: 'Valor Econômico', host: 'valor.globo.com', url: 'https://pox.globo.com/rss/valor' },
  { nome: 'Brazil Journal', host: 'braziljournal.com', url: 'https://braziljournal.com/feed/' },
  { nome: 'Agência Brasil', host: 'agenciabrasil.ebc.com.br', url: 'https://agenciabrasil.ebc.com.br/rss/economia/feed.xml' },
  { nome: 'EIA', host: 'eia.gov', url: 'https://www.eia.gov/rss/todayinenergy.xml', temaFixo:'petroleo' },
  { nome: 'BEA', host: 'bea.gov', url: 'https://www.bea.gov/rss/rss.xml', temaFixo:'politica_economica' },
  { nome: 'BLS Payroll', host: 'bls.gov', url: 'https://www.bls.gov/feed/empsit.rss', temaFixo:'politica_economica' },
  { nome: 'BLS CPI', host: 'bls.gov', url: 'https://www.bls.gov/feed/cpi.rss', temaFixo:'politica_economica' },
  { nome: 'CFTC', host: 'cftc.gov', url: 'https://www.cftc.gov/RSS/RSSGP/rssgp.xml', temaFixo:'politica_economica' },
  { nome: 'USDA', host: 'usda.gov', url: 'https://www.usda.gov/rss/latest-releases.xml', temaFixo:'politica_economica' },
  { nome: 'Nikkei Asia', host: 'asia.nikkei.com', url: 'https://asia.nikkei.com/rss/feed/nar' },
  { nome: 'Reuters', host: 'reuters.com', url: 'https://news.google.com/rss/search?q=site:reuters.com&hl=en-US&gl=US&ceid=US:en', formato:'gnews' },
  { nome: 'OPEP', host: 'opec.org', url: 'https://news.google.com/rss/search?q=site:opec.org&hl=en-US&gl=US&ceid=US:en', formato:'gnews' },
  { nome: 'Caixin', host: 'caixinglobal.com', url: 'https://news.google.com/rss/search?q=site:caixinglobal.com&hl=en-US&gl=US&ceid=US:en', formato:'gnews' },
  { nome: 'CoinShares', host: 'coinshares.com', url: 'https://news.google.com/rss/search?q=site:coinshares.com&hl=en-US&gl=US&ceid=US:en', formato:'gnews', temaFixo:'cripto' },
  { nome: 'IBGE', host: 'agenciadenoticias.ibge.gov.br', url: 'https://servicodados.ibge.gov.br/api/v3/noticias/?qtd=15', formato:'ibge' },
];
export const FONTES_CRIPTO = FONTES.filter(f=>f.temaFixo==='cripto').map(f=>f.nome);
/* v846: perfis do X (FxTwitter RSS) lidos na borda, com cache compartilhado; títulos em inglês são traduzidos no app. */
/* v852: @zerohedge saiu (muito conteúdo fora de mercado); post sem tema de mercado não entra. */
export const X_PERFIS = ['FirstSquawk','DeItaone','LiveSquawk','financialjuice','KobeissiLetter','unusual_whales','WalterBloomberg'];
FONTES.push(...X_PERFIS.map(p=>({nome:'X · @'+p, host:'x.com', perfil:p, formato:'x', url:'https://fxtwitter.com/'+p+'/feed.xml?count=25'})));
const normal = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const ent = { amp:'&', lt:'<', gt:'>', quot:'"', apos:"'", nbsp:' ' };
function limpa(s) {
  return String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/<[^>]*>/g,' ')
    .replace(/&(?:amp|lt|gt|quot|apos|nbsp);/gi,(m)=>ent[m.slice(1,-1).toLowerCase()] || m)
    .replace(/&#(x[0-9a-f]+|\d+);/gi,(_,n)=>{
      const c=n[0].toLowerCase()==='x'?parseInt(n.slice(1),16):parseInt(n,10);
      return c>0 && c<=0x10ffff ? String.fromCodePoint(c) : '';
    }).replace(/\s+/g,' ').trim();
}
function tag(b,n) {
  const x=new RegExp('<'+n+'\\b[^>]*>([\\s\\S]*?)<\\/'+n+'>','i').exec(b);
  return limpa(x?.[1]||'');
}
function linkSeguro(s,host) {
  try {
    const u=new URL(s);
    return u.protocol==='https:' && !u.port && !u.username && !u.password &&
      (u.hostname===host || u.hostname.endsWith('.'+host)) ? u.href.slice(0,900) : '';
  } catch { return ''; }
}
export function tema(t) {
  const n=normal(t);
  if(/\b(bitcoin|ethereum|solana|criptomoedas?|cripto|crypto|btc|eth|xrp|stablecoins?|blockchain|binance|coinbase|defi|altcoins?|memecoins?)\b/.test(n))return 'cripto';
  if(/\b(petroleo|brent|wti|crude|oil|opep|opec|petrobras|petr4|diesel)\b/.test(n))return 'petroleo';
  if(/\b(minerio|iron ore|iron-ore|vale3|siderurgia|mining|steel)\b/.test(n))return 'minerio';
  if(/\b(copom|selic|fed|fomc|powell|ipca|payroll|tarifa|tariff|congresso|congress|governo|government|eleicao|election|sancao|sanction|guerra|war|cpi|pce|gdp|pib|treasury|treasuries|yields?|juros|rates?|inflation|inflacao|ecb|boj|pboc|dolar|dollar|desemprego|desocupacao|pnad|employment|unemployment|jobless|nonfarm|consumer price|producer price|gross domestic product|personal income|ism|pmi|arrecadacao|leilao|auction|tesouro|divida|fiscal|orcamento|balanca comercial|superavit|deficit|producao industrial|varejo|varejista|comercio)\b/.test(n))return 'politica_economica';
  if(/\b(ira|iran|iranian|israel|israeli|missil|missile|ucrania|ukraine|russia|russian|china|chinese|taiwan|otan|nato|gaza|hormuz|ormuz|ataque militar|airstrike|military|militar|pentagon|pentagono)\b/.test(n))return 'geopolitica';
  if(/\b(acoes|acao|stock|shares|ibov|ibovespa|nasdaq|bolsa|earnings|balanco|resultado|lucro|dividendos|wall street)\b/.test(n))return 'acoes';
  return '';
}
export function lerRSS(xml,fonte,agora=Date.now()) {
  const out=[];
  const blocos=String(xml||'').slice(0,160000).match(/<item\b[^>]*>[\s\S]*?<\/item>/gi)||[];
  for(const b of blocos.slice(0,45)){
    const t=tag(b,'title').slice(0,200),l=linkSeguro(tag(b,'link'),fonte.host);
    const d=Date.parse(tag(b,'pubDate')||tag(b,'dc:date')),cat=fonte.temaFixo||tema(t);
    if(/\b(loterias?|mega.?sena|lotofacil|quina|dupla.sena|timemania|resultado do sorteio|horoscopo|horoscope|signo|moneyist|dear penny|conteudo patrocinado|publieditorial|patrocinado|advertorial|sponsored|bbb|novela|celebridade|fofoca|futebol|brasileirao|campeonato|receita de|cupom de desconto)\b/.test(normal(t)))continue; // v811: mesmo filtro de ruído do app
    if(!cat||t.length<12||!l||!Number.isFinite(d)||d>agora+300000||d<agora-86400000)continue;
    out.push({t,l,fonte:fonte.nome,d:new Date(d).toISOString(),tema:cat});
  }
  return out;
}
/* Feed Atom SEC: somente 8-K público. Validação de domínio e horário. */
export function lerSECAtom(xml,fonte,agora=Date.now()) {
  const out=[];
  for(const b of (String(xml||'').slice(0,160000).match(/<entry\b[^>]*>[\s\S]*?<\/entry>/gi)||[]).slice(0,30)) {
    const t=tag(b,'title').slice(0,200);
    const l=/<link\b[^>]*href=["']([^"']+)["']/i.exec(b)?.[1]||'';
    const seguro=linkSeguro(l,fonte.host),dt=Date.parse(tag(b,'updated')||tag(b,'published'));
    if(!seguro||!Number.isFinite(dt)||dt>agora+300000||dt<agora-86400000||t.length<12)continue;
    out.push({t,l:seguro,fonte:'SEC',d:new Date(dt).toISOString(),tema:tema(t)||'acoes'});
  }
  return out;
}
/* v846: post do X vira manchete só se o link for do próprio perfil; sem tema identificado, entra como macro. */
export function lerX(xml,fonte,agora=Date.now()) {
  const out=[];
  for(const b of (String(xml||'').slice(0,200000).match(/<item\b[^>]*>[\s\S]*?<\/item>/gi)||[]).slice(0,30)){
    const t=tag(b,'title').replace(/^R to @\w+:\s*/i,'').replace(/https?:\/\/\S+/g,'').replace(/\s+/g,' ').trim().slice(0,220);
    const l=tag(b,'link').replace(/^https:\/\/(?:fxtwitter|fixupx|twitter)\.com\//i,'https://x.com/');
    const d=Date.parse(tag(b,'pubDate'));
    if(!new RegExp('^https://(?:www\\.)?x\\.com/'+fonte.perfil+'/status/[0-9]+','i').test(l))continue;
    if(t.length<15||!Number.isFinite(d)||d>agora+300000||d<agora-86400000)continue;
    if(/\b(giveaway|subscribe|sign up|link in bio|promo|discount|webinar|sexual|assault|rape|migrant|murder|stabbing|celebrity|nfl|nba|soccer|football)\b/i.test(t))continue;
    const tm=tema(t);if(!tm)continue;
    out.push({t,l:l.slice(0,300),fonte:fonte.nome,d:new Date(d).toISOString(),tema:tm});
    if(out.length>=12)break;
  }
  return out;
}
/* v1406: Google News (site:) p/ fontes sem RSS público. O <source url> é só a home do veículo, então o link é o redirect do Google News, que cai na matéria original. */
export function lerGoogleNews(xml,fonte,agora=Date.now()) {
  const out=[];
  for(const b of (String(xml||'').slice(0,160000).match(/<item\b[^>]*>[\s\S]*?<\/item>/gi)||[]).slice(0,45)){
    const t=tag(b,'title').replace(/\s+-\s+[^-]{2,40}$/,'').slice(0,200);
    const l=linkSeguro(tag(b,'link'),'news.google.com');
    const d=Date.parse(tag(b,'pubDate')),cat=fonte.temaFixo||tema(t);
    if(!cat||t.length<12||!l||!Number.isFinite(d)||d>agora+300000||d<agora-86400000)continue;
    out.push({t,l,fonte:fonte.nome,d:new Date(d).toISOString(),tema:cat});
  }
  return out;
}
/* v1406: API oficial de notícias do IBGE (JSON; o RSS do site recusa robô). Data em dd/mm/aaaa, hora de Brasília; só entra o que tem tema de mercado. */
export function lerIBGE(txt,fonte,agora=Date.now()) {
  const out=[];
  let v;try{v=JSON.parse(String(txt||''));}catch{return out;}
  for(const it of (Array.isArray(v?.items)?v.items:[]).slice(0,15)){
    const t=String(it?.titulo||'').replace(/\s+/g,' ').trim().slice(0,200);
    const l=linkSeguro(String(it?.link||'').replace(/^http:\/\//i,'https://'),fonte.host);
    const m=/^(\d{2})\/(\d{2})\/(\d{4})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(String(it?.data_publicacao||''));
    const d=m?Date.UTC(+m[3],+m[2]-1,+m[1],+m[4]+3,+m[5],+(m[6]||0)):NaN;
    const cat=tema(t);
    if(!cat||t.length<12||!l||!Number.isFinite(d)||d>agora+300000||d<agora-86400000)continue;
    out.push({t,l,fonte:fonte.nome,d:new Date(d).toISOString(),tema:cat});
  }
  return out;
}
export function deveColetar(now=new Date()){
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{
    timeZone:'America/Sao_Paulo',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
  }).formatToParts(now).map(x=>[x.type,x.value]));
  const pregao=!['Sat','Sun'].includes(p.weekday)&&+p.hour>=9&&+p.hour<18;
  return +p.minute%(pregao?2:10)===0;
}
export async function coletarNoticias(fetcher=fetch,agora=Date.now(),anteriores=[]){
  const resultados=await Promise.allSettled(FONTES.map(async f=>{
    // FxTwitter recusa User-Agent de robô: o X segue sem ele.
    const r=await fetcher(f.url,{headers:f.formato==='x'?{Accept:'application/rss+xml, application/xml, text/xml'}:f.formato==='ibge'?{Accept:'application/json'}:{Accept:'application/rss+xml, application/atom+xml, application/xml, text/xml','User-Agent':'DiarioTraderPublicFeed/1.0 (GitHub meudiariotrade)'},signal:AbortSignal.timeout(5500)});
    if(!r.ok)throw Error('Feed HTTP '+r.status);
    const txt=await r.text();
    if(f.formato==='atom')return lerSECAtom(txt,f,agora);
    if(f.formato==='x')return lerX(txt,f,agora);
    if(f.formato==='gnews')return lerGoogleNews(txt,f,agora);
    if(f.formato==='ibge')return lerIBGE(txt,f,agora);
    return lerRSS(txt,f,agora);
  }));
  const map=new Map(),links=new Set(),fontesOk=[],fontesIndisponiveis=[];
  resultados.forEach((r,i)=>{
    if(r.status!=='fulfilled'){fontesIndisponiveis.push(FONTES[i].nome);return;}
    fontesOk.push(FONTES[i].nome);
    for(const item of r.value){
      if(links.has(item.l))continue;links.add(item.l); // v1406: mesma matéria em dois feeds (mesmo link) aparece uma vez
      const k=normal(item.t).replace(/[^a-z0-9]+/g,' ').trim();
      if(!map.has(k))map.set(k,item);
    }
  });
  return {atualizadoEm:new Date(agora).toISOString(),
    itens:(()=>{ /* v1405: garante espaço para cripto sem expulsar o resto */
      const todos=[...map.values()].sort((a,b)=>b.d.localeCompare(a.d));
      const cri=todos.filter(x=>x.tema==='cripto').slice(0,25),out=todos.filter(x=>x.tema!=='cripto').slice(0,70);
      return [...out,...cri].sort((a,b)=>b.d.localeCompare(a.d));
    })(),
    eventos:agruparEventos([...map.values()],anteriores,agora),
    fontesOk,fontesIndisponiveis};
}

// Radar público compartilhado sem consultar o Supabase e sem dados dos usuários.
const MARKET_KEY='diario:mercado:v1';
const MARKET_SYMBOLS=[
  ['AMEX:EWZ','Futuros e ADR','EWZ (Brasil em NY)'],
  ['NYSE:PBR','ADR','PBR'],['NYSE:VALE','ADR','VALE'],
  ['NYSE:ITUB','ADR','ITUB'],['NYSE:BBD','ADR','BBD'],
  ['NYSE:ABEV','ADR','ABEV'],['NYSE:GGB','ADR','GGB'],
  ['CME_MINI:ES1!','Futuros e ADR','S&P futuro'],
  ['CME_MINI:NQ1!','Futuros e ADR','Nasdaq futuro'],
  ['BMFBOVESPA:WIN1!','Futuros e ADR','WIN'],
  ['BMFBOVESPA:WDO1!','Futuros e ADR','WDO'],
  ['FX_IDC:USDBRL','Moedas','USD/BRL'],
  ['FX_IDC:USDZAR','Moedas','USD/ZAR'],
  ['FX_IDC:USDMXN','Moedas','USD/MXN'],
  ['TVC:DXY','Moedas','DXY'],['TVC:US10Y','Juros dos EUA','Treasury 10 anos'],
  ['ICEEUR:BRN1!','Commodities','Petróleo Brent'],
  ['NYMEX:CL1!','Commodities','Petróleo WTI'],
  ['SGX:FEF2!','Commodities','Minério SGX FEF2!'],
  // v1407r2 — mesmo símbolo do bundle de produção (DCE:I1!), que o /v1/mercado já serve ao vivo.
  ['DCE:I1!','Commodities','Minério Dalian (China)'],
  ['TVC:GOLD','Commodities','Ouro'],
  ['SP:SPX','Bolsas','S&P 500'],['NASDAQ:IXIC','Bolsas','Nasdaq'],
  // v1407 — Bom Dia Mercado: Ibovespa à vista e Ásia/Europa para o Cenário internacional.
  ['BMFBOVESPA:IBOV','Bolsas','Ibovespa'],['TVC:NI225','Bolsas','Nikkei (Japão)'],
  ['TVC:HSI','Bolsas','Hang Seng (HK)'],['XETR:DAX','Bolsas','DAX (Alemanha)']
];
export function coletarMercadoAgora(date=new Date()){
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Sao_Paulo',
    weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date).map(x=>[x.type,x.value]));
  return !['Sat','Sun'].includes(p.weekday)&&+p.hour>=6&&+p.hour<21&&+p.minute%10===0;
}
export async function coletarMercado(fetcher=fetch,agora=Date.now()){
  const scan=async(tickers,timeout=7000)=>{
    const r=await scanMercadoV954(fetcher,'https://scanner.tradingview.com/global/scan',{
      method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},
      body:JSON.stringify({symbols:{tickers},columns:['close','change','change_abs','update_time','update_mode']}),
      signal:AbortSignal.timeout(timeout)
    },agora);
    if(!r.ok)throw Error('Mercado HTTP '+r.status);
    return r.json();
  };
  const resposta=await scan(MARKET_SYMBOLS.map(x=>x[0]));
  const nomes=new Map(MARKET_SYMBOLS.map(x=>[x[0],x])),seen=new Set(),grupos=new Map(),adrs=[];
  const absorver=(data)=>{
    for(const item of (Array.isArray(data)?data:[])){
      const x=nomes.get(item?.s);
      if(!x||seen.has(item.s))continue;
      const px=item?.d?.[0],chp=item?.d?.[1];
      if(!Number.isFinite(px)||px<=0||!Number.isFinite(chp)||Math.abs(chp)>60)continue;
      seen.add(item.s);
      if(x[1]==='ADR')adrs.push({s:x[2],px,chp,state:'referencia',...cotacaoMetaV954(item,['close','change','change_abs','update_time','update_mode'],agora),source:'TradingView (atrasado)'});
      else { if(!grupos.has(x[1]))grupos.set(x[1],[]);
        grupos.get(x[1]).push({s:x[0],n:x[2],px,d1:chp,...cotacaoMetaV954(item,['close','change','change_abs','update_time','update_mode'],agora),source:'TradingView (atrasado)'}); }
    }
  };
  absorver(resposta?.data);
  // v1407r2 — fallback individual: um símbolo ausente no scan em lote é tentado sozinho (4 s);
  // a falha de um não inutiliza os demais. Só roda com o lote OK e ao menos 1 símbolo coletado.
  const faltando=MARKET_SYMBOLS.map(x=>x[0]).filter((s)=>!seen.has(s));
  if(faltando.length&&seen.size>0){
    const extras=await Promise.allSettled(faltando.map(async(s)=>{
      try{return (await scan([s],4000))?.data;}catch{return null;}
    }));
    for(const e of extras)if(e.status==='fulfilled')absorver(e.value);
  }
  if(seen.size<4)throw Error('Mercado sem dados suficientes');
  return {atualizadoEm:new Date(agora).toISOString(),fonte:'TradingView (atrasado)',total:seen.size,
    mercados:{grupos:[...grupos.entries()].map(([g,itens])=>({g,itens}))},adrs};
}
function cabecalhos(req,env){
  const o=req.headers.get('origin');
  return {'Content-Type':'application/json; charset=utf-8',
    'Cache-Control':'public, max-age=60, stale-while-revalidate=60',
    'Vary':'Origin',
    ...(o&&o===env.ALLOWED_ORIGIN?{'Access-Control-Allow-Origin':o}:{})};
}
function json(v,req,env,status=200,cacheControl=null){
  const body=JSON.stringify(v);let hash=2166136261;for(let i=0;i<body.length;i++)hash=Math.imul(hash^body.charCodeAt(i),16777619);
  const etag='W/"'+(hash>>>0).toString(16)+'"',headers={...cabecalhos(req,env),ETag:etag,...(cacheControl?{'Cache-Control':cacheControl}:{})};
  return req.headers.get('if-none-match')===etag&&status===200?new Response(null,{status:304,headers}):new Response(body,{status,headers});
}
// v1022 — apenas as listas de cotações mudam TTL. Sessões mistas conservam atualização regular.
export function ttlCotacoesV1022(aba,now=Date.now()){
 const bolsa=aba==='br'?'B3':aba==='us'||aba==='adr'?'NYSE':null;
 if(bolsa){const s=globalThis.DiarioSessoes.session(bolsa,now);if(s.verified&&['fechado','post'].includes(s.state))return 300;}
 return 30;
}
const cotacoesPendentesV1022=new Map();
export default {
  async scheduled(event,env,ctx){
    if(cronSentimento(event,env,ctx))return;
    ctx.waitUntil(agendarDiagnosticoFinnhubV954(event,env).catch(()=>{}));
    // Coleta diária limitada, inclusive quando B3 estiver fechada; conserva snapshot em falha.
    const b=globalThis.DiarioSessoes.local(event.scheduledTime,'America/Sao_Paulo');
    if(env.NEWS_CACHE&&!b.weekend&&[660,1020].includes(b.minute))ctx.waitUntil((async()=>{try{
      await env.NEWS_CACHE.put(FLOW_KEY,JSON.stringify(await coletarFluxo(fetch,event.scheduledTime)));
    }catch(_){/* último dado permanece identificável pela data efetiva */}})());
    /* v811: agenda e Medo & Ganância saem do Supabase e passam a ser coletados aqui, uma vez para todos. */
    if(env.NEWS_CACHE&&agendaAgora(new Date(event.scheduledTime)))ctx.waitUntil((async()=>{
      for(const s of [0,1])try{await env.NEWS_CACHE.put(AGENDA_KEY(s),JSON.stringify(await coletarAgenda(fetch,event.scheduledTime,s)));}catch(_){/* conserva a última agenda */}
    })());
    // Sentimento tem cron exclusivo v964.
    const ex835=extrasAgora(new Date(event.scheduledTime));
    if(env.NEWS_CACHE&&ex835.coleta)ctx.waitUntil((async()=>{
      try{const x=await coletarExtras();if(x&&x.pares)await env.NEWS_CACHE.put('diario:extras:v1',JSON.stringify(x));}catch(_){/* mantém o último */}
    })());
    if(env.NEWS_CACHE&&ex835.reacoes)ctx.waitUntil((async()=>{
      try{
        const x=JSON.parse(await env.NEWS_CACHE.get('diario:extras:v1')||'null'),ag=JSON.parse(await env.NEWS_CACHE.get(AGENDA_KEY(0))||'null');
        const hoje=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
        const evs=(ag?.eventos||[]).filter(e=>e&&e.imp>=1&&/^(BR|US)$/.test(e.p)&&e.em&&new Date(e.em).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'})===hoje);
        if(x?.ibovHoje?.data===hoje&&evs.length){const r=JSON.parse(await env.NEWS_CACHE.get('diario:reacoes:v1')||'{}');await env.NEWS_CACHE.put('diario:reacoes:v1',JSON.stringify(registrarReacoes(r,evs,x.ibovHoje)));}
      }catch(_){/* segue */}
    })());
    if(env.NEWS_CACHE&&analogiaAgora(new Date(event.scheduledTime)))ctx.waitUntil((async()=>{
      try{const a=await coletarAnalogia();if(a&&a.hoje)await env.NEWS_CACHE.put('diario:analogia:v1',JSON.stringify(a));}catch(_){/* mantém o último quadro */}
    })());
    if(env.NEWS_CACHE&&jurosAgora(new Date(event.scheduledTime)))ctx.waitUntil((async()=>{
      try{const j=await coletarJuros();if(j&&(j.selic||j.curva))await env.NEWS_CACHE.put(JUROS_KEY,JSON.stringify(j));}catch(_){/* conserva o último quadro */}
    })());
    /* v836: EWZ — uma escrita no KV a cada ~6 min só no pregão americano. */
    if(env.NEWS_CACHE)ctx.waitUntil(ewzColeta(env,fetch,new Date(event.scheduledTime)).catch(()=>null));
    if(!env.NEWS_CACHE||!deveColetar(new Date(event.scheduledTime)))return;
    ctx.waitUntil((async()=>{
      let anteriores=[];
      try{const antigo=await env.NEWS_CACHE.get(KEY,'json');anteriores=Array.isArray(antigo?.eventos)?antigo.eventos:[];}catch(_){/* historico opcional */}
      let data=await coletarNoticias(fetch,event.scheduledTime,anteriores);
      if(env.FINNHUB_API_KEY)try{
        const extra=await buscarFinnhubV940(fetch,env.FINNHUB_API_KEY,tema,event.scheduledTime);
        data=mesclarFinnhubV940(data,extra);
      }catch(_){/* conserva snapshot RSS e X */}
      // Falha de todas as fontes não substitui o último snapshot.
      if(data.fontesOk.length)await env.NEWS_CACHE.put(KEY,JSON.stringify(data));
    })());
    if(coletarMercadoAgora(new Date(event.scheduledTime)))
      ctx.waitUntil((async()=>{try{
        const m=await coletarMercado(fetch,event.scheduledTime);
        await env.NEWS_CACHE.put(MARKET_KEY,JSON.stringify(m));
      }catch(_){/* conserva último snapshot, sem preço inventado */}})());
  },
  async fetch(request,env){
    const path=new URL(request.url).pathname;
    if(request.method!=='GET')return json({erro:'metodo_nao_permitido'},request,env,405);
    if(path==='/health')return json({ok:Boolean(env.NEWS_CACHE),servico:'diario-noticias',modo:'independente'},request,env,env.NEWS_CACHE?200:503);
    /* v876: espelho público do Análises+ (lucro CVM e retornos diários por ticker), cache de borda de 1 h. */
    if(path==='/v1/analises-plus'){
      const u=new URL(request.url),cache=globalThis.caches?.default,chave=new Request(u.origin+'/v1/analises-plus');
      if(cache){const hit=await cache.match(chave);if(hit)return json(await hit.json(),request,env);}
      try{const r=await fetch('https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/analises-plus.json');
        if(!r.ok)return json({error:'analises_plus_indisponivel'},request,env,503);
        const v=await r.json();if(v?.versao!==1||!v.crescimento||!v.retornos)return json({error:'esquema_invalido'},request,env,502);
        if(cache)await cache.put(chave,new Response(JSON.stringify(v),{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=3600'}}));
        return json(v,request,env);
      }catch(e){return json({error:String(e?.message||e)},request,env,502);}
    }
    /* v824: ADRs brasileiras (TradingView com Yahoo de reserva), cache de borda de 20 s. */
    if(path==='/v1/adrs'){
      const u=new URL(request.url),lista=[...new Set(String(u.searchParams.get('s')||'').split(',').map(adrLimpa).filter(Boolean))].slice(0,40);
      if(!lista.length)return json({itens:[],erros:[]},request,env);
      const cache=globalThis.caches?.default,chave=new Request(u.origin+'/v1/adrs?s='+lista.join(','));
      if(cache){const hit=await cache.match(chave);if(hit)return json(await hit.json(),request,env);}
      try{const v=await adrsCotacoes(lista);
        if(cache&&v.itens?.length)await cache.put(chave,new Response(JSON.stringify(v),{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=20'}}));
        return json(v,request,env);
      }catch(e){return json({error:String(e?.message||e)},request,env,502);}
    }
    /* v823: logotipos (até 120 tickers) com cache de borda de 7 dias por lote; dado público. */
    if(path==='/v1/logos'){
      const u=new URL(request.url),lista=[...new Set(String(u.searchParams.get('t')||'').toUpperCase().split(',').map(x=>x.trim()).filter(x=>/^[A-Z0-9.^_=!:-]{1,24}$/.test(x)))].sort().slice(0,120);
      if(!lista.length)return json({erro:'informe t=TICKER1,TICKER2'},request,env,400);
      const cache=globalThis.caches?.default,chave=new Request(u.origin+'/v1/logos?t='+lista.join(','));
      if(cache){const hit=await cache.match(chave);if(hit)return json(await hit.json(),request,env);}
      try{const v={versao:'v823',itens:await resolveLogos(lista)};
        if(cache)await cache.put(chave,new Response(JSON.stringify(v),{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=604800'}}));
        return json(v,request,env);
      }catch(e){return json({error:String(e?.message||e)},request,env,502);}
    }
    /* v823: séries do Banco Central sob demanda, com cache de borda de 6 h (dado público, sem usuário). */
    if(path==='/v1/series'){
      const u=new URL(request.url),cache=globalThis.caches?.default,chave=new Request(u.origin+'/v1/series?serie='+encodeURIComponent((u.searchParams.get('serie')||'').toLowerCase())+'&desde='+encodeURIComponent(u.searchParams.get('desde')||''));
      if(cache){const hit=await cache.match(chave);if(hit){const v=await hit.json();return json(v,request,env);}}
      try{const r=await seriePublica(u.searchParams.get('serie'),u.searchParams.get('desde'));
        if(r.status===200&&cache)await cache.put(chave,new Response(JSON.stringify(r.body),{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=21600'}}));
        return json(r.body,request,env,r.status);
      }catch(e){return json({error:String(e?.message||e)},request,env,502);}
    }
    /* v836: preços sob demanda com as chaves guardadas no Worker; cache de borda de 60 s por lista. */
    if(path==='/v1/precos'){
      if(!temChaves(env))return json({erro:'sem_chave'},request,env,503);
      const u=new URL(request.url),br=(u.searchParams.get('br')||'').split(',').filter(Boolean),us=(u.searchParams.get('us')||'').split(',').filter(Boolean);
      const cache=globalThis.caches?.default,chave=new Request(u.origin+'/v1/precos?br='+[...br].sort().join(',')+'&us='+[...us].sort().join(','));
      if(cache){const hit=await cache.match(chave);if(hit)return json(await hit.json(),request,env);}
      const v=await buscarPrecos(env,br,us);
      if(cache&&(Object.keys(v.br).length||Object.keys(v.us).length))await cache.put(chave,new Response(JSON.stringify(v),{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=60'}}));
      return json(v,request,env);
    }
    /* v1277: mesa de cripto (OI, funding, long/short, liquidações, prêmio, basis, DVOL, stablecoins, livro) com cache de borda de 5 min. */
    if(path==='/v1/cripto'){
      const u=new URL(request.url),a=(u.searchParams.get('ativo')||'BTC').toUpperCase().replace(/[^A-Z]/g,'').slice(0,5);
      const cache=globalThis.caches?.default,chave=new Request(u.origin+'/v1/cripto?ativo='+a);
      if(cache){const hit=await cache.match(chave);if(hit)return json(await hit.json(),request,env);}
      try{const r=await criptoMesa(a);
        if(r.status===200&&cache)await cache.put(chave,new Response(JSON.stringify(r.body),{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age='+r.ttl}}));
        return json(r.body,request,env,r.status);
      }catch(e){return json({error:String(e?.message||e)},request,env,502);}
    }
    /* v836: candles públicos do Yahoo (gráfico e janela do trade) com cache de borda; o Replay segue no Supabase. */
    if(path==='/v1/candles'){
      const u=new URL(request.url),q=u.searchParams,p={ativo:q.get('ativo'),sub:q.get('sub'),intervalo:q.get('intervalo'),de:q.get('de'),ate:q.get('ate')};
      const cache=globalThis.caches?.default,chave=new Request(u.origin+'/v1/candles?'+['ativo','sub','intervalo','de','ate'].map(k=>k+'='+encodeURIComponent(String(p[k]||'').toUpperCase())).join('&'));
      if(cache){const hit=await cache.match(chave);if(hit)return json(await hit.json(),request,env);}
      try{const r=await buscarCandles(p);
        if(r.status===200&&cache)await cache.put(chave,new Response(JSON.stringify(r.body),{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age='+r.ttl}}));
        return json(r.body,request,env,r.status);
      }catch(e){return json({error:String(e?.message||e)},request,env,502);}
    }
    /* v836: candles diários crus do Yahoo para o Radar do Supabase (mesmos tickers para todos → cache de borda de 10 min). */
    if(path==='/v1/diario'){
      const u=new URL(request.url),t=(u.searchParams.get('t')||'').toUpperCase(),range=u.searchParams.get('range')||'1y';
      if(!/^[A-Z0-9.^=\-]{1,16}$/.test(t)||!/^(5d|1mo|3mo|6mo|1y|2y|3y|5y)$/.test(range))return json({error:'parametros'},request,env,400);
      const cache=globalThis.caches?.default,chave=new Request(u.origin+'/v1/diario?t='+encodeURIComponent(t)+'&range='+range);
      if(cache){const hit=await cache.match(chave);if(hit)return json(await hit.json(),request,env);}
      for(const h of ['query1','query2']){try{const r=await fetch('https://'+h+'.finance.yahoo.com/v8/finance/chart/'+encodeURIComponent(t)+'?range='+range+'&interval=1d',{headers:{'User-Agent':'Mozilla/5.0'},signal:AbortSignal.timeout(9000)});
        if(r.ok){const v=await r.json();if(cache)await cache.put(chave,new Response(JSON.stringify(v),{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=600'}}));return json(v,request,env);}}catch(_){}}
      return json({error:'yahoo'},request,env,502);
    }
    /* v836: painéis do Macro (dados públicos) com cache de borda por modo; o app volta ao Supabase se falhar. */
    if(path==='/v1/macro'){
      const u=new URL(request.url),q=u.searchParams,c={modo:q.get('modo')||'',aba:q.get('aba')||'',semana:q.get('semana')||''};
      const TTL={painel:60,cotacoes:ttlCotacoesV1022(c.aba),setores:300,ranking:600,fluxo:1800,agenda:1800,balancos:900,sazonal:43200,sazonal_us:43200,'':120};
      const ttl=TTL[c.modo],cache=globalThis.caches?.default,chave=new Request(u.origin+'/v1/macro?modo='+encodeURIComponent(c.modo)+'&aba='+encodeURIComponent(c.aba)+'&semana='+encodeURIComponent(c.semana)+'&qv='+(c.modo==='balancos'?'1168':'1029'));
      if(ttl==null)return json({error:'modo_nao_suportado'},request,env,400);
      const cot=c.modo==='cotacoes',cacheControl=cot?'public, max-age='+Math.min(ttl,30)+', must-revalidate':null;
      if(cot&&!['fut','idx','br','us','adr','fx','cmd','cri','jur'].includes(c.aba))return json({error:'categoria_nao_suportada'},request,env,400,'no-store');
      if(cache){const hit=await cache.match(chave);if(hit)return json(await hit.json(),request,env,200,cacheControl);}
      const load=async()=>{const r=await macroResponder(c);
        if(r.status===200&&cache&&(!cot||Array.isArray(r.body?.itens)&&r.body.itens.length))await cache.put(chave,new Response(JSON.stringify(r.body),{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age='+((c.modo==='balancos'&&r.body?.fontes?.some(x=>String(x.nome).startsWith('CVM')&&!x.ok))?900:ttl)}}));
        return r;};
      let r;
      if(cot){
        const k=chave.url;
        if(!cotacoesPendentesV1022.has(k))cotacoesPendentesV1022.set(k,load().finally(()=>cotacoesPendentesV1022.delete(k)));
        r=await cotacoesPendentesV1022.get(k);
      }else r=await load();
      return json(r.body,request,env,r.status,r.status===200?cacheControl:cot?'no-store':null);
    }
    /* v836: fluxo de opções do EWZ (coletado no cron do Worker e guardado no KV). */
    if(path==='/v1/ewz'){
      const u=new URL(request.url),venc=(u.searchParams.get('venc')||'').slice(0,10),cache=globalThis.caches?.default,chave=new Request(u.origin+'/v1/ewz?venc='+encodeURIComponent(venc));
      if(cache){const hit=await cache.match(chave);if(hit)return json(await hit.json(),request,env);}
      try{const v=await ewzAgora(env,venc);
        if(cache)await cache.put(chave,new Response(JSON.stringify(v),{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=60'}}));
        return json(v,request,env);
      }catch(e){return json({error:String(e?.message||e)},request,env,502);}
    }
    if(!['/v1/noticias','/v1/mercado','/v1/panorama','/v2/eventos','/v1/fluxo','/v1/sessoes','/v1/agenda','/v1/sentimento','/v1/juros','/v1/analogia','/v1/extras'].includes(path))
      return json({erro:'rota_nao_encontrada'},request,env,404);
    if(path==='/v1/sessoes')return json(globalThis.DiarioSessoes.context(),request,env);
    if(!env.NEWS_CACHE)return json({erro:'cache_nao_configurado'},request,env,503);
    if(path==='/v1/agenda'){
      const semana=new URL(request.url).searchParams.get('semana')==='1'?1:0;
      const raw=await env.NEWS_CACHE.get(AGENDA_KEY(semana));if(!raw)return json({erro:'aguardando_agenda'},request,env,503);
      const a=JSON.parse(raw);return json({...a,desatualizado:Date.now()-Date.parse(a.em)>6*3600000},request,env);
    }
    /* v835: correlação quebrada, gap de amanhã e reação histórica por evento (KV; na primeira vez calcula). */
    if(path==='/v1/extras'){
      let raw=await env.NEWS_CACHE.get('diario:extras:v1');
      if(!raw){try{const x=await coletarExtras();if(x&&x.pares){raw=JSON.stringify(x);await env.NEWS_CACHE.put('diario:extras:v1',raw);}}catch(_){}}
      if(!raw)return json({erro:'aguardando_extras'},request,env,503);
      const reacoes=JSON.parse(await env.NEWS_CACHE.get('diario:reacoes:v1')||'{}');
      return json({...JSON.parse(raw),reacoes},request,env);
    }
    /* v833: última vez parecida entre mercados (KV; na primeira vez calcula e guarda). */
    if(path==='/v1/analogia'){
      let raw=await env.NEWS_CACHE.get('diario:analogia:v1');
      if(!raw){try{const a=await coletarAnalogia();if(a&&a.hoje){raw=JSON.stringify(a);await env.NEWS_CACHE.put('diario:analogia:v1',raw);}}catch(_){}}
      if(!raw)return json({erro:'aguardando_analogia'},request,env,503);
      return json(JSON.parse(raw),request,env);
    }
    if(path==='/v1/juros'){
      const raw=await env.NEWS_CACHE.get(JUROS_KEY);if(!raw)return json({erro:'aguardando_juros'},request,env,503);
      const v=JSON.parse(raw);return json({...v,desatualizado:Date.now()-Date.parse(v.gerado)>3*3600000},request,env);
    }
    if(path==='/v1/sentimento'){
      const raw=await env.NEWS_CACHE.get(SENT_KEY);if(!raw)return json({erro:'aguardando_sentimento'},request,env,503);
      const v=JSON.parse(raw);return json({...v,desatualizado:Date.now()-Date.parse(v.gerado)>12*3600000},request,env);
    }
    if(path==='/v1/fluxo'){
      const raw=await env.NEWS_CACHE.get(FLOW_KEY);if(!raw)return json({erro:'aguardando_fluxo'},request,env,503);
      const f=JSON.parse(raw);return json({...f,desatualizado:Date.now()-Date.parse(f.atualizadoEm)>36*3600000},request,env);
    }
    if(path==='/v1/mercado'||path==='/v1/panorama'){
      const salvoMercado=await env.NEWS_CACHE.get(MARKET_KEY);
      if(!salvoMercado)return json({erro:'aguardando_cotacoes'},request,env,503);
      const m=JSON.parse(salvoMercado),idade=Date.now()-Date.parse(m.atualizadoEm);
      if(!Number.isFinite(idade)||idade < -300000||idade > 30*60000)
        return json({erro:'cotacoes_desatualizadas',atualizadoEm:m.atualizadoEm},request,env,503);
      return json(path==='/v1/panorama'?
        {geradoEm:m.atualizadoEm,fonte:m.fonte,mdo:{mercados:m.mercados},
         ad:{ts:Date.parse(m.atualizadoEm),itens:m.adrs,fonte:m.fonte},ag:{eventos:[]}}:m,
        request,env);
    }
    const salvo=await env.NEWS_CACHE.get(KEY);
    if(!salvo)return json({erro:'ainda_sem_coleta',itens:[]},request,env,503);
    const data=JSON.parse(salvo);
    const desatualizado=Date.now()-Date.parse(data.atualizadoEm)>15*60000;
    if(path==='/v2/eventos')return json({atualizadoEm:data.atualizadoEm,desatualizado,
      eventos:Array.isArray(data.eventos)?data.eventos:[],fontesOk:data.fontesOk||[],fontesIndisponiveis:data.fontesIndisponiveis||[]},request,env);
    return json({...data,desatualizado},request,env);
  }
};