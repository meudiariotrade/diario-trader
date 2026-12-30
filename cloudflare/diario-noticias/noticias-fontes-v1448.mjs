/**
 * v1448 — Mais fontes de notícias (Brasil, exterior e cripto) num único feed da borda.
 *
 * Todas as abas do app (Notícias, Terminal, Início, Radar de eventos e pesquisa do Conselho)
 * leem o mesmo snapshot /v1/noticias e /v2/eventos. Aqui fica a lista de fontes e a coleta.
 *
 * Limites respeitados (Workers Free, mesmo cron de 2 min):
 *  - subrequisições: os 7 perfis do X vão em toda coleta; as demais fontes giram em lotes de
 *    LOTE_V1448 por coleta, então cada coleta busca no máximo 7 + LOTE_V1448 endereços;
 *  - CPU: só as manchetes novas passam pelo agrupador de eventos;
 *  - KV: continua uma gravação por coleta (a mesma chave de antes).
 * Manchetes de uma fonte que não foi buscada nesta coleta (ou falhou) continuam no feed até
 * completar 24 h. Nada vai para o Supabase. Só fontes gratuitas, sem chave.
 */
const normal = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const ent = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
function limpa(s) {
  return String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]*>/g, ' ')
    .replace(/&(?:amp|lt|gt|quot|apos|nbsp);/gi, (m) => ent[m.slice(1, -1).toLowerCase()] || m)
    .replace(/&#(x[0-9a-f]+|\d+);/gi, (_, n) => {
      const c = n[0].toLowerCase() === 'x' ? parseInt(n.slice(1), 16) : parseInt(n, 10);
      return c > 0 && c <= 0x10ffff ? String.fromCodePoint(c) : '';
    }).replace(/\s+/g, ' ').trim();
}
function tag(b, n) {
  const x = new RegExp('<' + n + '\\b[^>]*>([\\s\\S]*?)<\\/' + n + '>', 'i').exec(b);
  return limpa(x?.[1] || '');
}
function linkSeguro(s, hosts) {
  try {
    const u = new URL(String(s || '').trim());
    if (u.protocol !== 'https:' || u.port || u.username || u.password) return '';
    return (Array.isArray(hosts) ? hosts : [hosts]).some((h) => u.hostname === h || u.hostname.endsWith('.' + h)) ? u.href.slice(0, 900) : '';
  } catch { return ''; }
}

/** Tema da manchete (mesma regra do index.mjs v1406, com mais palavras de cripto). */
export function temaV1448(t) {
  const n = normal(t);
  if (/\b(bitcoin|ethereum|ether|solana|criptomoedas?|criptoativos?|cripto|crypto|btc|eth|xrp|ripple|stablecoins?|usdt|usdc|tether|blockchain|binance|coinbase|defi|altcoins?|memecoins?|dogecoin|doge|cardano|tokeniza\w*|nft)\b/.test(n)) return 'cripto';
  if (/\b(petroleo|brent|wti|crude|oil|opep|opec|petrobras|petr4|diesel)\b/.test(n)) return 'petroleo';
  if (/\b(minerio|iron ore|iron-ore|vale3|siderurgia|mining|steel)\b/.test(n)) return 'minerio';
  if (/\b(copom|selic|fed|fomc|powell|ipca|payroll|tarifa|tariff|congresso|congress|governo|government|eleicao|election|sancao|sanction|guerra|war|cpi|pce|gdp|pib|treasury|treasuries|yields?|juros|rates?|inflation|inflacao|ecb|bce|boj|pboc|dolar|dollar|desemprego|desocupacao|pnad|employment|unemployment|jobless|nonfarm|consumer price|producer price|gross domestic product|personal income|ism|pmi|arrecadacao|leilao|auction|tesouro|divida|fiscal|orcamento|balanca comercial|superavit|deficit|producao industrial|varejo|varejista|comercio|banco central|central bank)\b/.test(n)) return 'politica_economica';
  if (/\b(ira|iran|iranian|israel|israeli|missil|missile|ucrania|ukraine|russia|russian|china|chinese|taiwan|otan|nato|gaza|hormuz|ormuz|ataque militar|airstrike|military|militar|pentagon|pentagono)\b/.test(n)) return 'geopolitica';
  if (/\b(acoes|acao|stocks?|shares|equities|ibov|ibovespa|nasdaq|bolsa|earnings|balanco|resultado|lucro|prejuizo|dividendos?|wall street|ipo|fato relevante|guidance|s&p 500)\b/.test(n)) return 'acoes';
  return '';
}

const RUIDO = /\b(loterias?|mega.?sena|lotofacil|quina|dupla.sena|timemania|resultado do sorteio|horoscopo|horoscope|signo|moneyist|dear penny|conteudo patrocinado|publieditorial|patrocinado|advertorial|sponsored|bbb|novela|celebridade|fofoca|futebol|brasileirao|campeonato|receita de|cupom de desconto|podcast|quiz|crossword|recipe|despej\w*|goleiro|atacante|zagueiro|artilheiro|corinthians|palmeiras|flamengo|fluminense|vasco da gama|botafogo|gremio|libertadores|copa do brasil|soccer|nfl|nba)\b/;
/* v1805: portal de assunto geral (g1, Agência Brasil, CNN, Poder360, Folha, BBC, Guardian) só entra com tema de mercado;
   antes o tema vazio virava 'mercado' e passavam despejo de família e futebol. */
const GERAIS_V1805 = new Set(['g1', 'agenciabrasil', 'cnnbrasil', 'poder360', 'folha', 'bbc', 'guardian']);
/** v1805: manchete toda em maiúsculas vira frase normal (a tradução de texto em caixa alta saía errada). Siglas ficam. */
const SIGLAS_V1805 = /^(?:EUA|USA|US|UK|EU|UE|FED|FOMC|ECB|BCE|BOJ|PBOC|IMF|FMI|OPEC|OPEP|GDP|PIB|CPI|PCE|PPI|IPCA|IGP|IPO|CEO|CFO|ETF|SEC|CVM|B3|IBOV|S&P|NYSE|AI|IA|BTC|ETH|USD|BRL|DXY|WTI|PMI|ISM|BC|STF|TCU|INSS|FGTS|PETR\d|VALE\d)$/;
export function fraseDeCapsV1805(t) {
  const s = String(t || '');
  const letras = s.replace(/[^A-Za-zÀ-ÿ]/g, ''), maiusc = s.replace(/[^A-ZÀ-Ý]/g, '');
  if (letras.length < 12 || maiusc.length / letras.length <= 0.7) return s;
  const out = s.split(/(\s+)/).map((w) => (SIGLAS_V1805.test(w.replace(/[^\wÀ-ÿ&]/g, '')) ? w : w.toLowerCase())).join('');
  const i = out.search(/[A-Za-zÀ-ÿ]/);
  return i < 0 ? out : out.slice(0, i) + out.charAt(i).toUpperCase() + out.slice(i + 1);
}
const DIA = 86400000;

const gn = (q, lang = 'pt') => 'https://news.google.com/rss/search?q=' + encodeURIComponent(q) +
  (lang === 'en' ? '&hl=en-US&gl=US&ceid=US:en' : '&hl=pt-BR&gl=BR&ceid=BR:pt-419');

/* Grupos: brasil, exterior, cripto. formato: rss (padrão), atom (SEC), x, gnews, ibge.
   temaFixo: tudo da fonte vai para esse tema. Fonte fora do ar é ignorada e listada como indisponível. */
export const FONTES_V1448 = Object.freeze([
  // Brasil
  { id: 'infomoney', nome: 'InfoMoney', grupo: 'brasil', host: 'infomoney.com.br', url: 'https://www.infomoney.com.br/feed/' },
  { id: 'moneytimes', nome: 'Money Times', grupo: 'brasil', host: 'moneytimes.com.br', url: 'https://www.moneytimes.com.br/mercados/feed/' },
  { id: 'estadao', nome: 'Estadão Economia', grupo: 'brasil', host: 'estadao.com.br', url: 'https://www.estadao.com.br/arc/outboundfeeds/feeds/rss/sections/economia/' },
  { id: 'bloomberglinea', nome: 'Bloomberg Línea', grupo: 'brasil', host: 'bloomberglinea.com.br', url: 'https://www.bloomberglinea.com.br/arc/outboundfeeds/rss/?outputType=xml' },
  { id: 'investingbr', nome: 'Investing.com Brasil', grupo: 'brasil', host: 'investing.com', url: 'https://br.investing.com/rss/news.rss' },
  { id: 'valor', nome: 'Valor Econômico', grupo: 'brasil', host: 'globo.com', url: 'https://pox.globo.com/rss/valor' },
  { id: 'braziljournal', nome: 'Brazil Journal', grupo: 'brasil', host: 'braziljournal.com', url: 'https://braziljournal.com/feed/' },
  { id: 'agenciabrasil', nome: 'Agência Brasil', grupo: 'brasil', host: 'ebc.com.br', url: 'https://agenciabrasil.ebc.com.br/rss/economia/feed.xml' },
  { id: 'ibge', nome: 'IBGE', grupo: 'brasil', host: 'ibge.gov.br', url: 'https://servicodados.ibge.gov.br/api/v3/noticias/?qtd=15', formato: 'ibge' },
  { id: 'exame', nome: 'Exame', grupo: 'brasil', host: 'exame.com', url: 'https://exame.com/feed/' },
  { id: 'seudinheiro', nome: 'Seu Dinheiro', grupo: 'brasil', host: 'seudinheiro.com', url: 'https://www.seudinheiro.com/feed/' },
  { id: 'folha', nome: 'Folha Mercado', grupo: 'brasil', formato: 'gnews', url: gn('site:folha.uol.com.br mercado when:1d') },
  { id: 'g1', nome: 'g1 Economia', grupo: 'brasil', host: 'globo.com', url: 'https://g1.globo.com/rss/g1/economia/' },
  { id: 'cnnbrasil', nome: 'CNN Brasil Economia', grupo: 'brasil', formato: 'gnews', url: gn('site:cnnbrasil.com.br economia when:1d') },
  { id: 'poder360', nome: 'Poder360 Economia', grupo: 'brasil', formato: 'gnews', url: gn('site:poder360.com.br economia when:1d') },
  { id: 'bcb', nome: 'Banco Central', grupo: 'brasil', formato: 'gnews', url: gn('site:bcb.gov.br when:2d') },
  { id: 'gn-br', nome: 'Google Notícias · mercado BR', grupo: 'brasil', formato: 'gnews', agregador: true, url: gn('ibovespa OR "B3" OR dólar OR Copom OR Selic when:1d') },
  { id: 'gn-br-empresas', nome: 'Google Notícias · empresas BR', grupo: 'brasil', formato: 'gnews', agregador: true, url: gn('"fato relevante" OR balanço OR dividendos OR "resultado trimestral" when:1d') },
  // Exterior
  { id: 'cnbc', nome: 'CNBC', grupo: 'exterior', host: 'cnbc.com', url: 'https://www.cnbc.com/id/100003114/device/rss/rss.html' },
  { id: 'cnbc-eco', nome: 'CNBC Economia', grupo: 'exterior', host: 'cnbc.com', url: 'https://www.cnbc.com/id/20910258/device/rss/rss.html' },
  { id: 'cnbc-fin', nome: 'CNBC Finanças', grupo: 'exterior', host: 'cnbc.com', url: 'https://www.cnbc.com/id/10000664/device/rss/rss.html' },
  { id: 'cnbc-inv', nome: 'CNBC Investimentos', grupo: 'exterior', host: 'cnbc.com', url: 'https://www.cnbc.com/id/15839069/device/rss/rss.html' },
  { id: 'marketwatch', nome: 'MarketWatch', grupo: 'exterior', host: 'marketwatch.com', url: 'https://feeds.content.dowjones.io/public/rss/mw_topstories' },
  { id: 'wsj-mercados', nome: 'WSJ Mercados', grupo: 'exterior', host: 'wsj.com', url: 'https://feeds.content.dowjones.io/public/rss/RSSMarketsMain' },
  { id: 'wsj-negocios', nome: 'WSJ Negócios', grupo: 'exterior', host: 'wsj.com', url: 'https://feeds.content.dowjones.io/public/rss/WSJcomUSBusiness' },
  { id: 'yahoo', nome: 'Yahoo Finance', grupo: 'exterior', formato: 'gnews', url: gn('site:finance.yahoo.com when:1d', 'en') },
  { id: 'ft', nome: 'Financial Times', grupo: 'exterior', host: 'ft.com', url: 'https://www.ft.com/markets?format=rss' },
  { id: 'bbc', nome: 'BBC Negócios', grupo: 'exterior', host: ['bbc.com', 'bbc.co.uk'], url: 'https://feeds.bbci.co.uk/news/business/rss.xml' },
  { id: 'guardian', nome: 'The Guardian Negócios', grupo: 'exterior', host: 'theguardian.com', url: 'https://www.theguardian.com/business/rss' },
  { id: 'seekingalpha', nome: 'Seeking Alpha', grupo: 'exterior', host: 'seekingalpha.com', url: 'https://seekingalpha.com/market_currents.xml' },
  { id: 'investing', nome: 'Investing.com', grupo: 'exterior', host: 'investing.com', url: 'https://www.investing.com/rss/news.rss' },
  { id: 'nikkei', nome: 'Nikkei Asia', grupo: 'exterior', formato: 'gnews', url: gn('site:asia.nikkei.com when:2d', 'en') },
  { id: 'reuters', nome: 'Reuters', grupo: 'exterior', formato: 'gnews', url: gn('site:reuters.com when:1d', 'en') },
  { id: 'bloomberg', nome: 'Bloomberg', grupo: 'exterior', formato: 'gnews', url: gn('site:bloomberg.com when:1d', 'en') },
  { id: 'opep', nome: 'OPEP', grupo: 'exterior', formato: 'gnews', temaFixo: 'petroleo', url: gn('OPEC oil output when:3d', 'en') },
  { id: 'caixin', nome: 'Caixin', grupo: 'exterior', formato: 'gnews', url: gn('site:caixinglobal.com when:2d', 'en') },
  { id: 'gn-us', nome: 'Google News · Wall Street', grupo: 'exterior', formato: 'gnews', agregador: true, url: gn('"stock market" OR "wall street" OR "treasury yields" OR "S&P 500" when:1d', 'en') },
  { id: 'fed', nome: 'Federal Reserve', grupo: 'exterior', host: 'federalreserve.gov', url: 'https://www.federalreserve.gov/feeds/press_all.xml', temaFixo: 'politica_economica' },
  { id: 'ecb', nome: 'BCE', grupo: 'exterior', host: 'europa.eu', url: 'https://www.ecb.europa.eu/rss/press.html', temaFixo: 'politica_economica' },
  { id: 'sec', nome: 'SEC EDGAR', grupo: 'exterior', host: 'sec.gov', url: 'https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=8-K&output=atom', formato: 'atom' },
  { id: 'eia', nome: 'EIA', grupo: 'exterior', host: 'eia.gov', url: 'https://www.eia.gov/rss/todayinenergy.xml', temaFixo: 'petroleo' },
  { id: 'bea', nome: 'BEA', grupo: 'exterior', host: 'bea.gov', url: 'https://www.bea.gov/rss/rss.xml', temaFixo: 'politica_economica' },
  { id: 'bls-payroll', nome: 'BLS Payroll', grupo: 'exterior', formato: 'gnews', temaFixo: 'politica_economica', url: gn('site:bls.gov when:3d', 'en') },
  { id: 'cftc', nome: 'CFTC', grupo: 'exterior', host: 'cftc.gov', url: 'https://www.cftc.gov/RSS/RSSGP/rssgp.xml', temaFixo: 'politica_economica' },
  { id: 'usda', nome: 'USDA', grupo: 'exterior', formato: 'gnews', temaFixo: 'politica_economica', url: gn('USDA WASDE OR "USDA report" when:3d', 'en') },
  { id: 'cnbc-tech', nome: 'CNBC Tecnologia', grupo: 'exterior', host: 'cnbc.com', url: 'https://www.cnbc.com/id/19854910/device/rss/rss.html', temaFixo: 'acoes' },
  { id: 'barrons', nome: "Barron's", grupo: 'exterior', formato: 'gnews', url: gn('site:barrons.com stocks OR markets when:1d', 'en') },
  { id: 'nasdaq-us', nome: 'Nasdaq Markets', grupo: 'exterior', formato: 'gnews', temaFixo: 'acoes', url: gn('site:nasdaq.com/articles stocks OR earnings when:1d', 'en') },
  { id: 'benzinga', nome: 'Benzinga', grupo: 'exterior', formato: 'gnews', temaFixo: 'acoes', url: gn('site:benzinga.com stocks OR earnings when:1d', 'en') },
  { id: 'ibd-us', nome: "Investor's Business Daily", grupo: 'exterior', formato: 'gnews', temaFixo: 'acoes', url: gn('site:investors.com stock market when:1d', 'en') },
  { id: 'gn-us-earnings', nome: 'Google News · Wall Street & Big Tech', grupo: 'exterior', formato: 'gnews', agregador: true, temaFixo: 'acoes', url: gn('("NVDA" OR "AAPL" OR "MSFT" OR "TSLA" OR "S&P 500" OR "Nasdaq" OR "Fed") earnings OR stocks when:1d', 'en') },
  // Cripto
  { id: 'coindesk', nome: 'CoinDesk', grupo: 'cripto', host: 'coindesk.com', url: 'https://www.coindesk.com/arc/outboundfeeds/rss/', temaFixo: 'cripto' },
  { id: 'cointelegraph', nome: 'Cointelegraph', grupo: 'cripto', host: 'cointelegraph.com', url: 'https://cointelegraph.com/rss', temaFixo: 'cripto' },
  { id: 'decrypt', nome: 'Decrypt', grupo: 'cripto', host: 'decrypt.co', url: 'https://decrypt.co/feed', temaFixo: 'cripto' },
  { id: 'theblock', nome: 'The Block', grupo: 'cripto', host: 'theblock.co', url: 'https://www.theblock.co/rss.xml', temaFixo: 'cripto' },
  { id: 'bitcoinmagazine', nome: 'Bitcoin Magazine', grupo: 'cripto', host: 'bitcoinmagazine.com', url: 'https://bitcoinmagazine.com/feed', temaFixo: 'cripto' },
  { id: 'cryptoslate', nome: 'CryptoSlate', grupo: 'cripto', host: 'cryptoslate.com', url: 'https://cryptoslate.com/feed/', temaFixo: 'cripto' },
  { id: 'livecoins', nome: 'Livecoins', grupo: 'cripto', host: 'livecoins.com.br', url: 'https://livecoins.com.br/feed/', temaFixo: 'cripto' },
  { id: 'portaldobitcoin', nome: 'Portal do Bitcoin', grupo: 'cripto', host: 'uol.com.br', url: 'https://portaldobitcoin.uol.com.br/feed/', temaFixo: 'cripto' },
  { id: 'coinshares', nome: 'CoinShares', grupo: 'cripto', formato: 'gnews', temaFixo: 'cripto', url: gn('site:coinshares.com', 'en') },
  { id: 'gn-cripto-br', nome: 'Google Notícias · cripto', grupo: 'cripto', formato: 'gnews', agregador: true, temaFixo: 'cripto', url: gn('bitcoin OR criptomoedas OR ethereum when:1d') },
  { id: 'gn-cripto-us', nome: 'Google News · crypto', grupo: 'cripto', formato: 'gnews', agregador: true, temaFixo: 'cripto', url: gn('bitcoin OR ethereum OR crypto when:1d', 'en') },
  // Perfis do X (FxTwitter RSS), lidos em toda coleta.
  ...['FirstSquawk', 'DeItaone', 'LiveSquawk', 'financialjuice', 'KobeissiLetter', 'unusual_whales', 'WalterBloomberg']
    .map((p) => ({ id: 'x-' + p.toLowerCase(), nome: 'X · @' + p, grupo: 'exterior', host: 'x.com', perfil: p, formato: 'x', fixa: true, url: 'https://fxtwitter.com/' + p + '/feed.xml?count=25' })),
]);

/** Quantas fontes por grupo (relatório e teste). */
export function contagemFontesV1448(lista = FONTES_V1448) {
  const c = { brasil: 0, exterior: 0, cripto: 0, x: 0, total: lista.length };
  for (const f of lista) { if (f.formato === 'x') c.x++; c[f.grupo]++; }
  return c;
}

export const LOTE_V1448 = 15;
export const POR_FONTE_V1448 = 20;
export const COTAS_V1448 = Object.freeze({ brasil: 90, exterior: 100, cripto: 50 });

/** Fonte que publica em inglês: perfis do X, buscas do Google em inglês e portais de fora (menos os brasileiros de cripto). */
export function inglesV1448(fonte) {
  if (!fonte) return false;
  if (fonte.formato === 'x') return true;
  if (fonte.formato === 'gnews') return /[?&]hl=en/.test(fonte.url);
  return fonte.grupo !== 'brasil' && !['livecoins', 'portaldobitcoin'].includes(fonte.id);
}
/* v1656: foto da própria matéria. 1º media:content/thumbnail/enclosure; depois a 1ª <img> do texto do feed
   (InfoMoney, Money Times e outros WordPress põem a foto só dentro de description/content:encoded, às vezes escapada).
   Ignora pixel de rastreio, emoji, avatar e logo. */
const IMG_LIXO_V1656 = /feedburner|gravatar|s\.w\.org|\/emoji|pixel|tracking|doubleclick|\/ads?\/|profile_images|\/avatars?\/|logo|1x1|spacer|blank\.gif/i;
const desescapa = (s) => String(s || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&amp;/g, '&');
export function urlImagemV1656(u) {
  const x = desescapa(String(u || '').trim());
  if (!/^https:\/\/[^\s"'<>]+$/.test(x) || x.length > 400 || IMG_LIXO_V1656.test(x)) return '';
  return x;
}
export function extrairImgRss(b) {
  const bloco = String(b || '');
  const m = /<(?:media:content|media:thumbnail|enclosure)\b[^>]*\burl=["'](https:\/\/[^"'\s<>]+)["'][^>]*>/i.exec(bloco);
  if (m) {
    const tipo = /\btype=["']([^"']+)["']/i.exec(m[0])?.[1] || '';
    const u = urlImagemV1656(m[1]);
    if (u && (/^image\//i.test(tipo) || /\.(?:jpe?g|png|webp)(?:\?|$)|image|img|photo|cdn|static|media/i.test(u)) && !/^(?:audio|video)\//i.test(tipo)) return u;
  }
  const html = desescapa(bloco.replace(/<!\[CDATA\[|\]\]>/g, ''));
  for (const tag of (html.match(/<img\b[^>]*>/gi) || []).slice(0, 4)) {
    if (/\b(?:width|height)=["']?1["'\s>]/i.test(tag)) continue;
    const src = /\bsrc=["'](https:\/\/[^"'\s<>]+)["']/i.exec(tag)?.[1];
    const u = urlImagemV1656(src);
    if (u) return u;
  }
  return '';
}
function item(fonte, t, l, d, tm, extra, img) {
  const x = { t: fraseDeCapsV1805(t), l, fonte: extra || fonte.nome, d: new Date(d).toISOString(), tema: tm, fid: fonte.id };
  if (inglesV1448(fonte)) x.en = 1;
  if (img) x.img = img;
  return x;
}
function valido(t, l, d, agora) {
  return t.length >= 12 && l && Number.isFinite(d) && d <= agora + 300000 && d >= agora - DIA && !RUIDO.test(normal(t));
}
export function lerRSSV1448(xml, fonte, agora = Date.now()) {
  const out = [];
  for (const b of (String(xml || '').slice(0, 200000).match(/<item\b[^>]*>[\s\S]*?<\/item>/gi) || []).slice(0, 45)) {
    const t = tag(b, 'title').slice(0, 200);
    let l = linkSeguro(tag(b, 'link'), fonte.host);
    if (!l) l = linkSeguro(/<link\b[^>]*href=["']([^"']+)["']/i.exec(b)?.[1] || tag(b, 'guid'), fonte.host);
    const d = Date.parse(tag(b, 'pubDate') || tag(b, 'dc:date') || tag(b, 'published') || tag(b, 'updated'));
    if (!valido(t, l, d, agora) || (GERAIS_V1805.has(fonte.id) && !fonte.temaFixo && !temaV1448(t))) continue;
    out.push(item(fonte, t, l, d, fonte.temaFixo || temaV1448(t) || 'mercado', '', extrairImgRss(b)));
  }
  if (!out.length && /<entry\b/i.test(String(xml || ''))) return lerAtomV1448(xml, fonte, agora);
  return out;
}
export function lerAtomV1448(xml, fonte, agora = Date.now()) {
  const out = [];
  for (const b of (String(xml || '').slice(0, 200000).match(/<entry\b[^>]*>[\s\S]*?<\/entry>/gi) || []).slice(0, 35)) {
    const t = tag(b, 'title').slice(0, 200);
    const l = linkSeguro(/<link\b[^>]*href=["']([^"']+)["']/i.exec(b)?.[1] || '', fonte.host);
    const d = Date.parse(tag(b, 'updated') || tag(b, 'published'));
    if (!valido(t, l, d, agora)) continue;
    out.push(item(fonte, t, l, d, fonte.temaFixo || temaV1448(t) || (fonte.id === 'sec' ? 'acoes' : 'mercado'), fonte.id === 'sec' ? 'SEC' : '', extrairImgRss(b)));
  }
  return out;
}
/* Post do X só entra com link do próprio perfil e tema de mercado (mesma regra da v846). */
export function lerXV1448(xml, fonte, agora = Date.now()) {
  const out = [];
  for (const b of (String(xml || '').slice(0, 200000).match(/<item\b[^>]*>[\s\S]*?<\/item>/gi) || []).slice(0, 30)) {
    const t = tag(b, 'title').replace(/^R to @\w+:\s*/i, '').replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim().slice(0, 220);
    const l = tag(b, 'link').replace(/^https:\/\/(?:fxtwitter|fixupx|twitter)\.com\//i, 'https://x.com/');
    const d = Date.parse(tag(b, 'pubDate'));
    if (!new RegExp('^https://(?:www\\.)?x\\.com/' + fonte.perfil + '/status/[0-9]+', 'i').test(l)) continue;
    if (t.length < 15 || !Number.isFinite(d) || d > agora + 300000 || d < agora - DIA) continue;
    if (/\b(giveaway|subscribe|sign up|link in bio|promo|discount|webinar|sexual|assault|rape|migrant|murder|stabbing|celebrity|nfl|nba|soccer|football)\b/i.test(t)) continue;
    const tm = temaV1448(t); if (!tm) continue;
    out.push(item(fonte, t, l.slice(0, 300), d, tm, '', extrairImgRss(b)));
    if (out.length >= 12) break;
  }
  return out;
}
/* Google Notícias: o link é o redirecionamento do Google que cai na matéria original.
   Nos agregadores por assunto, a fonte mostrada é o veículo da matéria (tag <source>). */
export function lerGoogleNewsV1448(xml, fonte, agora = Date.now()) {
  const out = [];
  for (const b of (String(xml || '').slice(0, 200000).match(/<item\b[^>]*>[\s\S]*?<\/item>/gi) || []).slice(0, 40)) {
    const t = tag(b, 'title').replace(/\s+-\s+[^-]{2,60}$/, '').slice(0, 200);
    const l = linkSeguro(tag(b, 'link'), 'news.google.com');
    const d = Date.parse(tag(b, 'pubDate'));
    if (!valido(t, l, d, agora) || (GERAIS_V1805.has(fonte.id) && !fonte.temaFixo && !temaV1448(t))) continue;
    const veiculo = fonte.agregador ? tag(b, 'source').slice(0, 60) : '';
    out.push(item(fonte, t, l, d, fonte.temaFixo || temaV1448(t) || 'mercado', veiculo ? veiculo + ' (Google Notícias)' : ''));
  }
  return out;
}
/* API oficial de notícias do IBGE (JSON). Data dd/mm/aaaa hh:mm em horário de Brasília. */
export function lerIBGEV1448(txt, fonte, agora = Date.now()) {
  const out = [];
  let v; try { v = JSON.parse(String(txt || '')); } catch { return out; }
  for (const it of (Array.isArray(v?.items) ? v.items : []).slice(0, 15)) {
    const t = String(it?.titulo || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    const l = linkSeguro(String(it?.link || '').replace(/^http:\/\//i, 'https://'), fonte.host);
    const m = /^(\d{2})\/(\d{2})\/(\d{4})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(String(it?.data_publicacao || ''));
    const d = m ? Date.UTC(+m[3], +m[2] - 1, +m[1], +m[4] + 3, +m[5], +(m[6] || 0)) : NaN;
    const tm = temaV1448(t);
    if (!tm || !valido(t, l, d, agora)) continue;
    out.push(item(fonte, t, l, d, tm));
  }
  return out;
}
export function lerFonteV1448(txt, fonte, agora = Date.now()) {
  if (fonte.formato === 'atom') return lerAtomV1448(txt, fonte, agora);
  if (fonte.formato === 'x') return lerXV1448(txt, fonte, agora);
  if (fonte.formato === 'gnews') return lerGoogleNewsV1448(txt, fonte, agora);
  if (fonte.formato === 'ibge') return lerIBGEV1448(txt, fonte, agora);
  return lerRSSV1448(txt, fonte, agora);
}

/** Fontes desta coleta: as fixas (X) e um lote da roda das demais, intercalando os grupos. */
export function loteDaRodadaV1448(rodada = 0, lista = FONTES_V1448, tamanho = LOTE_V1448) {
  const fixas = lista.filter((f) => f.fixa);
  const grupos = ['brasil', 'exterior', 'cripto'].map((g) => lista.filter((f) => !f.fixa && f.grupo === g));
  const roda = [];
  for (let i = 0; grupos.some((g) => i < g.length); i++) for (const g of grupos) if (i < g.length) roda.push(g[i]);
  const voltas = Math.max(1, Math.ceil(roda.length / tamanho));
  const r = ((Number(rodada) || 0) % voltas + voltas) % voltas;
  return { fontes: [...fixas, ...roda.slice(r * tamanho, r * tamanho + tamanho)], proxima: (r + 1) % voltas, voltas };
}

const chaveTitulo = (t) => normal(t).replace(/[^a-z0-9]+/g, ' ').trim();
const grupoDe = (fid, porId) => porId.get(fid)?.grupo || 'exterior';

/** Junta as manchetes novas com as anteriores das fontes que não foram lidas agora. */
export function montarItensV1448(novosPorFonte, anteriores, agora = Date.now(), lista = FONTES_V1448) {
  const porId = new Map(lista.map((f) => [f.id, f]));
  const porNome = new Map(lista.map((f) => [f.nome, f]));
  const lidas = new Set(novosPorFonte.keys());
  const todos = [];
  for (const itens of novosPorFonte.values()) todos.push(...itens.slice().sort((a, b) => b.d.localeCompare(a.d)).slice(0, POR_FONTE_V1448));
  for (const x of Array.isArray(anteriores) ? anteriores : []) {
    if (!x || typeof x.t !== 'string' || typeof x.l !== 'string') continue;
    const fid = x.fid || porNome.get(x.fonte)?.id || (x.fonte === 'SEC' ? 'sec' : '');
    if (!fid || lidas.has(fid)) continue; // sem origem conhecida (ex.: Finnhub) volta pela própria coleta
    const d = Date.parse(x.d || '');
    if (!Number.isFinite(d) || d < agora - DIA || d > agora + 300000) continue;
    todos.push(fid ? { ...x, fid } : x);
  }
  const links = new Set(), titulos = new Set(), unicos = [];
  for (const x of todos.sort((a, b) => b.d.localeCompare(a.d))) {
    const k = chaveTitulo(x.t);
    if (links.has(x.l) || titulos.has(k)) continue;
    links.add(x.l); titulos.add(k); unicos.push(x);
  }
  const cont = { brasil: 0, exterior: 0, cripto: 0 }, out = [];
  for (const x of unicos) {
    const g = x.tema === 'cripto' ? 'cripto' : grupoDe(x.fid, porId) === 'cripto' ? 'cripto' : grupoDe(x.fid, porId);
    if (cont[g] >= COTAS_V1448[g]) continue;
    cont[g]++; out.push(x);
  }
  return out;
}

/* Tradução das manchetes em inglês, feita uma vez na borda para todas as abas.
   Gratuita (tradutor público do Google), em poucos lotes por coleta; o que falhar fica em inglês,
   tenta de novo na próxima coleta e o app ainda traduz no aparelho. */
export const TRADUCAO_LOTES_V1448 = 4;
export const TRADUCAO_POR_LOTE_V1448 = 15;
export const MODELO_TRADUCAO_V1451 = '@cf/meta/m2m100-1.2b';
export const MODELO_LOTE_V1452 = '@cf/meta/llama-3.1-8b-instruct-fast';
export function lerLoteNumeradoV1452(texto, linhas) {
  for (const l of String(texto || '').split('\n')) {
    const m = l.match(/^\s*\**\s*(\d{1,2})\s*[.)\-:]\s*(.+?)\s*$/);
    if (!m) continue;
    const i = Number(m[1]) - 1, t = m[2].replace(/^\*+|\*+$/g, '').replace(/^["“]|["”]$/g, '').trim();
    if (i >= 0 && i < linhas.length && !linhas[i] && t.length >= 3) linhas[i] = t.slice(0, 260);
  }
  return linhas;
}
export async function traduzirTitulosV1448(fetcher, titulos, ai = null, pularGoogle = false, registro = null) {
  const limpos = titulos.map((t) => t.replace(/\s+/g, ' ').trim());
  const erros = [];
  if (!pularGoogle) {
  // 1) Tradutor público do Google, várias manchetes por linha.
  try {
    const r = await fetcher('https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=pt&dt=t&q=' + encodeURIComponent(limpos.join('\n')),
      { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw Error('gtx HTTP ' + r.status);
    const corpo = await r.json();
    const texto = Array.isArray(corpo?.[0]) ? corpo[0].map((p) => String(p?.[0] || '')).join('') : '';
    const linhas = texto.split('\n').map((x) => x.trim());
    if (linhas.length !== limpos.length || linhas.some((x) => x.length < 3)) throw Error('gtx incompleta');
    return linhas;
  } catch (e) { erros.push(String(e?.message || e)); }
  // 2) Contingência: tradutor do Chrome, uma manchete por parâmetro.
  try {
    const r = await fetcher('https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=en&tl=pt&' + limpos.map((t) => 'q=' + encodeURIComponent(t)).join('&'),
      { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw Error('chrome HTTP ' + r.status);
    const corpo = await r.json();
    const linhas = (Array.isArray(corpo) ? corpo : []).map((x) => String(Array.isArray(x) ? x[0] : x || '').trim());
    if (linhas.length !== limpos.length || linhas.some((x) => x.length < 3)) throw Error('chrome incompleta');
    return linhas;
  } catch (e) { erros.push(String(e?.message || e)); }
  if (registro && erros.length) registro.google = erros.join('; ');
  }
  // 3) Contingência na própria Cloudflare (Workers AI, já ligado ao Worker). Cada chamada conta como
  //    subrequisição e a coleta já usa boa parte do limite, então o lote inteiro vai numa chamada só
  //    (v1452); só o que faltar vai ao tradutor m2m100, uma manchete por vez, parando no primeiro erro.
  if (ai && typeof ai.run === 'function') {
    const comPrazo = (p) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(Error('IA tempo esgotado')), 12000))]);
    const linhas = limpos.map(() => '');
    try {
      const r = await comPrazo(ai.run(MODELO_LOTE_V1452, {
        messages: [
          { role: 'system', content: 'Você traduz manchetes de notícias do inglês para o português do Brasil. Responda só com as traduções, uma por linha, cada uma começando pelo mesmo número da manchete original (formato "N. tradução"). Mantenha nomes próprios, siglas, tickers e números. Não comente nada.' },
          { role: 'user', content: limpos.map((t, i) => (i + 1) + '. ' + t).join('\n') },
        ],
        max_tokens: 2000, temperature: 0,
      }));
      lerLoteNumeradoV1452(String(r?.response || ''), linhas);
    } catch (e) { erros.push('IA lote: ' + String(e?.message || e)); }
    for (let i = 0; i < limpos.length; i++) {
      if (linhas[i]) continue;
      try {
        const r = await comPrazo(ai.run(MODELO_TRADUCAO_V1451, { text: limpos[i], source_lang: 'english', target_lang: 'portuguese' }));
        const t = String(r?.translated_text || '').trim();
        if (t.length >= 3) linhas[i] = t;
      } catch (e) { erros.push('IA: ' + String(e?.message || e)); break; }
    }
    const errosIa = erros.filter((x) => x.startsWith('IA'));
    if (registro && errosIa.length) registro.ia = errosIa.join('; ');
    if (linhas.some(Boolean)) return linhas;
    if (!erros.length) erros.push('IA incompleta');
  }
  throw Error(erros.join('; '));
}
export async function traduzirItensV1448(fetcher, itens, anteriores = [], lista = FONTES_V1448, diag = null, ai = null, pularGoogle = false) {
  const porId = new Map(lista.map((f) => [f.id, f]));
  const prev = new Map();
  for (const x of Array.isArray(anteriores) ? anteriores : []) if (x?.tOrig && x.l) prev.set(x.l, x);
  const pendentes = [];
  for (const x of itens) {
    if (!x.en && x.fid && inglesV1448(porId.get(x.fid))) x.en = 1; // manchetes gravadas antes da marca
    if (!x.en || x.tOrig) continue;
    const p = prev.get(x.l);
    if (p && p.tOrig === x.t) { x.tOrig = x.t; x.t = p.t; continue; }
    pendentes.push(x);
  }
  const lotes = [];
  for (let i = 0; i < pendentes.length && lotes.length < TRADUCAO_LOTES_V1448; i += TRADUCAO_POR_LOTE_V1448) lotes.push(pendentes.slice(i, i + TRADUCAO_POR_LOTE_V1448));
  const registro = {};
  const res = await Promise.allSettled(lotes.map((l) => traduzirTitulosV1448(fetcher, l.map((x) => x.t), ai, pularGoogle && !!ai, registro)));
  let feitas = 0, erro = null;
  res.forEach((r, i) => {
    if (r.status !== 'fulfilled') { erro = String(r.reason?.message || r.reason).slice(0, 160); return; }
    lotes[i].forEach((x, j) => { const pt = r.value[j]; if (pt && pt !== x.t) { x.tOrig = x.t; x.t = pt; feitas++; } });
  });
  if (diag) Object.assign(diag, { pendentes: pendentes.length, lotes: lotes.length, feitas, erro, ...(registro.google ? { google: registro.google.slice(0, 120) } : {}), ...(registro.ia ? { ia: registro.ia.slice(0, 160) } : {}), ...(pularGoogle && ai ? { googlePulado: 1 } : {}) });
  return feitas;
}

/** v1805: o evento guarda o título da manchete do momento em que foi agrupado. Se a tradução falhou ali e saiu
 *  depois, o evento (e a Mesa, que lê os eventos) ficava em inglês para sempre. Troca pelo título já traduzido. */
export function traduzirEventosV1805(eventos, itens) {
  if (!Array.isArray(eventos)) return eventos;
  const porLink = new Map();
  for (const x of Array.isArray(itens) ? itens : []) if (x?.l && x.tOrig && x.t && x.t !== x.tOrig) porLink.set(x.l, x);
  if (!porLink.size) return eventos;
  const igual = (a, b) => { a = String(a || '').trim(); b = String(b || '').trim(); return !!a && (a === b || (a.length >= 200 && b.startsWith(a))); };
  return eventos.map((e) => {
    if (!e?.titulo) return e;
    const x = (e.fontes || []).map((f) => porLink.get(f?.url)).find((y) => y && (igual(e.titulo, y.tOrig) || igual(e.titulo, fraseDeCapsV1805(y.tOrig))));
    return x ? { ...e, titulo: String(x.t).slice(0, 240), tituloOrig: String(e.titulo).slice(0, 240) } : e;
  });
}

/**
 * Coleta da v1448. `anterior` é o snapshot gravado na coleta passada; `agrupar` é o agrupador
 * de eventos do Worker de produção (recebe só as manchetes novas, para poupar CPU).
 */
export async function coletarNoticiasV1448(fetcher = fetch, agora = Date.now(), anterior = null, agrupar = null, lista = FONTES_V1448, opcoes = {}) {
  const { fontes, proxima } = loteDaRodadaV1448(anterior?.rodadaV1448 || 0, lista);
  const res = await Promise.allSettled(fontes.map(async (f) => {
    const r = await fetcher(f.url, {
      headers: f.formato === 'x' ? { Accept: 'application/rss+xml, application/xml, text/xml' }
        : f.formato === 'ibge' ? { Accept: 'application/json' }
        : { Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml', 'User-Agent': 'DiarioTraderPublicFeed/1.0 (GitHub meudiariotrade)' },
      signal: AbortSignal.timeout(5500),
    });
    if (!r.ok) throw Error('Feed HTTP ' + r.status);
    return lerFonteV1448(await r.text(), f, agora);
  }));
  const estado = { ...(anterior?.estadoFontesV1448 || {}) };
  const novos = new Map();
  res.forEach((r, i) => {
    const f = fontes[i];
    if (r.status === 'fulfilled') { novos.set(f.id, r.value); estado[f.id] = { ok: 1, em: new Date(agora).toISOString(), n: r.value.length }; }
    else estado[f.id] = { ok: 0, em: new Date(agora).toISOString(), n: 0, antes: estado[f.id]?.ok ? estado[f.id].em : estado[f.id]?.antes || null };
  });
  for (const id of Object.keys(estado)) if (!lista.some((f) => f.id === id)) delete estado[id];
  const itens = montarItensV1448(novos, anterior?.itens, agora, lista);
  let traduzidasV1448 = 0;
  const traducaoV1448 = { em: new Date(agora).toISOString() };
  // O Google recusa (429) os pedidos da Cloudflare: depois de uma recusa, vai direto ao Workers AI por 1 hora.
  const tAnt = anterior?.traducaoV1448;
  const recusou = /HTTP 4\d\d/.test(String(tAnt?.google || tAnt?.erro || ''));
  const desde = tAnt?.googlePulado ? tAnt.desde || tAnt.em : recusou ? tAnt.em : null;
  const pularGoogle = !!(desde && Date.parse(desde) > agora - 3600e3);
  if (pularGoogle) traducaoV1448.desde = desde;
  try { traduzidasV1448 = await traduzirItensV1448(fetcher, itens, anterior?.itens, lista, traducaoV1448, opcoes?.ai, pularGoogle); }
  catch (e) { traducaoV1448.erro = String(e?.message || e).slice(0, 160); /* segue em inglês */ }
  const vistos = new Set((Array.isArray(anterior?.itens) ? anterior.itens : []).map((x) => x?.l));
  const novosItens = itens.filter((x) => !vistos.has(x.l)).slice(0, 120);
  const eventos = traduzirEventosV1805(typeof agrupar === 'function' ? agrupar(novosItens, Array.isArray(anterior?.eventos) ? anterior.eventos : [], agora) : (anterior?.eventos || []), itens);
  const fontesOk = [], fontesIndisponiveis = [];
  for (const f of lista) { const e = estado[f.id]; if (!e) continue; (e.ok ? fontesOk : fontesIndisponiveis).push(f.nome); }
  return {
    atualizadoEm: new Date(agora).toISOString(),
    itens,
    eventos,
    fontesOk, fontesIndisponiveis,
    fontesTotalV1448: contagemFontesV1448(lista),
    rodadaV1448: proxima,
    traduzidasV1448,
    traducaoV1448,
    estadoFontesV1448: estado,
  };
}
