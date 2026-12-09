const test = require('node:test');
const assert = require('node:assert/strict');
const mod = import('../cloudflare/diario-noticias/index.mjs');
const agora=Date.parse('2026-11-17T14:00:00Z');
const xml='<rss><channel><item><title>Brent avanca apos decisao da OPEP</title><link>https://www.infomoney.com.br/mercados/petroleo/</link><pubDate>Tue, 17 Nov 2026 13:58:00 GMT</pubDate></item><item><title>Noticia externa redirecionada</title><link>https://ataque.example.net/</link><pubDate>Tue, 17 Nov 2026 13:58:00 GMT</pubDate></item></channel></rss>';
test('classifica petroleo, minerio, acoes e politica economica',async()=>{
  const {tema}=await mod;
  assert.equal(tema('Brent sobe 2%'),'petroleo');
  assert.equal(tema('Minério de ferro em alta'),'minerio');
  assert.equal(tema('Congresso aprova tarifa'),'politica_economica');
  assert.equal(tema('Ações na bolsa'),'acoes');
  assert.equal(tema('Vendas de brinquedos'),'');
});
test('ignora URL externa ao domínio da fonte',async()=>{
  const {lerRSS}=await mod;
  const a=lerRSS(xml,{nome:'InfoMoney',host:'infomoney.com.br'},agora);
  assert.equal(a.length,1);assert.equal(a[0].tema,'petroleo');
});
test('agenda considera hora civil de Brasilia',async()=>{
  const {deveColetar}=await mod;
  assert.equal(deveColetar(new Date('2026-11-17T14:02:00Z')),true);
  assert.equal(deveColetar(new Date('2026-11-17T22:02:00Z')),false);
  assert.equal(deveColetar(new Date('2026-11-17T22:10:00Z')),true);
});
test('feeds todos fora do ar nao apagam ultimo cache',async()=>{
  const {default:worker}=await mod;
  const map=new Map([['diario:noticias:v1','{"atualizadoEm":"2026-11-17T14:00:00Z","itens":[]}']]);
  const cache={get:async k=>map.get(k),put:async(k,v)=>map.set(k,v)};
  const antigo=global.fetch;global.fetch=async()=>{throw Error('feed offline');};
  try{
    let tarefa;
    await worker.scheduled({scheduledTime:agora},{NEWS_CACHE:cache},{waitUntil:p=>{tarefa=p;}});
    await tarefa;
    assert.equal(map.get('diario:noticias:v1'),'{"atualizadoEm":"2026-11-17T14:00:00Z","itens":[]}');
  }finally{global.fetch=antigo;}
});
test('retorna JSON com CORS somente na origem autorizada',async()=>{
  const {default:worker}=await mod;
  const env={NEWS_CACHE:{get:async()=>JSON.stringify({atualizadoEm:'2026-11-17T14:00:00Z',itens:[]})},ALLOWED_ORIGIN:'https://meudiariotrade.github.io'};
  const bom=await worker.fetch(new Request('https://worker.test/v1/noticias',{headers:{origin:env.ALLOWED_ORIGIN}}),env);
  assert.equal(bom.status,200);
  assert.equal(bom.headers.get('access-control-allow-origin'),env.ALLOWED_ORIGIN);
  const ruim=await worker.fetch(new Request('https://worker.test/v1/noticias',{headers:{origin:'https://malicioso.example'}}),env);
  assert.equal(ruim.headers.get('access-control-allow-origin'),null);
});
test('publica manchetes filtradas sem importar materia completa',async()=>{
  const {coletarNoticias}=await mod;
  const p=await coletarNoticias(async()=>({ok:true,text:async()=>xml}),agora);
  assert.deepEqual(p.fontesIndisponiveis,[]);
  assert.equal(p.itens.length,1);
  assert.equal(p.itens[0].fonte,'InfoMoney');
});
test('v918: EWZ opções do Worker publicado não usa redirecionamento incompatível',()=>{
 const src=require('node:fs').readFileSync('cloudflare/diario-noticias/producao-snapshot-v894.mjs','utf8');
 assert.doesNotMatch(src,/redirect:"error"/);
 assert.match(src,/redirect:"manual"/);
});

test('v1022 cache de cotações é 30s no pregão e 5min com bolsa fechada, não altera cripto',async()=>{
 const {ttlCotacoesV1022}=await mod;
 assert.equal(ttlCotacoesV1022('br',Date.parse('2026-11-24T15:00:00Z')),30);
 assert.equal(ttlCotacoesV1022('br',Date.parse('2026-11-22T15:00:00Z')),300);
 assert.equal(ttlCotacoesV1022('us',Date.parse('2026-11-22T15:00:00Z')),300);
 assert.equal(ttlCotacoesV1022('cri',Date.parse('2026-11-22T15:00:00Z')),30);
});

test('v1406: tema cobre releases oficiais (emprego, CPI, PIB)',async()=>{
  const {tema}=await mod;
  assert.equal(tema('Taxa de desemprego cai em outubro'),'politica_economica');
  assert.equal(tema('Employment Situation — November 2026'),'politica_economica');
  assert.equal(tema('Consumer Price Index rises 0.2%'),'politica_economica');
  assert.equal(tema('Gross Domestic Product, Third Quarter 2026'),'politica_economica');
  assert.equal(tema('IPCA de outubro fica em 0,25%'),'politica_economica');
});
test('v1406: Google News tira o sufixo da fonte e usa o redirect do Google',async()=>{
  const {lerGoogleNews}=await mod;
  const gnews='<rss><channel><item><title>Fed holds rates steady - Reuters</title><link>https://news.google.com/rss/articles/CBMiX</link><pubDate>Tue, 17 Nov 2026 13:58:00 GMT</pubDate></item><item><title>Noticia fora do Google News</title><link>https://www.reuters.com/markets/x/</link><pubDate>Tue, 17 Nov 2026 13:58:00 GMT</pubDate></item></channel></rss>';
  const a=lerGoogleNews(gnews,{nome:'Reuters',host:'reuters.com'},agora);
  assert.equal(a.length,1);assert.equal(a[0].t,'Fed holds rates steady');assert.equal(a[0].fonte,'Reuters');
});
test('v1406: IBGE via API oficial, so entra o que tem tema de mercado',async()=>{
  const {lerIBGE}=await mod;
  const j=JSON.stringify({items:[
    {titulo:'IPCA de outubro fica em 0,25%',link:'http://agenciadenoticias.ibge.gov.br/agencia-noticias/2012-agencia-de-noticias/noticias/48900-ipca.html',data_publicacao:'17/11/2026 09:00:00'},
    {titulo:'IBGE lança nova edição do Atlas Nacional',link:'http://agenciadenoticias.ibge.gov.br/agencia-noticias/2012-agencia-de-noticias/noticias/48951-atlas.html',data_publicacao:'17/11/2026 02:00:00'},
  ]});
  const a=lerIBGE(j,{nome:'IBGE',host:'agenciadenoticias.ibge.gov.br'},agora);
  assert.equal(a.length,1);assert.equal(a[0].t,'IPCA de outubro fica em 0,25%');
  assert.equal(a[0].l,'https://agenciadenoticias.ibge.gov.br/agencia-noticias/2012-agencia-de-noticias/noticias/48900-ipca.html');
  assert.equal(a[0].d,'2026-11-17T12:00:00.000Z');
});
test('v1406: mesma materia em dois feeds (mesmo link) aparece uma vez',async()=>{
  const {coletarNoticias}=await mod;
  const xml2='<rss><channel><item><title>Brent avanca apos decisao da OPEP</title><link>https://www.infomoney.com.br/mercados/petroleo/</link><pubDate>Tue, 17 Nov 2026 13:58:00 GMT</pubDate></item><item><title>OPEP decide e Brent sobe forte hoje</title><link>https://www.infomoney.com.br/mercados/petroleo/</link><pubDate>Tue, 17 Nov 2026 13:58:00 GMT</pubDate></item></channel></rss>';
  const p=await coletarNoticias(async()=>({ok:true,text:async()=>xml2}),agora);
  assert.equal(p.itens.length,1);
});
test('v1406: Google News e IBGE entram na coleta',async()=>{
  const {coletarNoticias}=await mod;
  const gnews='<rss><channel><item><title>Fed holds rates steady - Reuters</title><link>https://news.google.com/rss/articles/CBMiX</link><pubDate>Tue, 17 Nov 2026 13:58:00 GMT</pubDate></item></channel></rss>';
  const ibge=JSON.stringify({items:[{titulo:'IPCA de outubro fica em 0,25%',link:'http://agenciadenoticias.ibge.gov.br/agencia-noticias/2012-agencia-de-noticias/noticias/48900-ipca.html',data_publicacao:'17/11/2026 09:00:00'}]});
  const p=await coletarNoticias(async url=>{
    const u=String(url);
    if(u.includes('news.google.com'))return {ok:true,text:async()=>gnews};
    if(u.includes('servicodados.ibge.gov.br'))return {ok:true,text:async()=>ibge};
    return {ok:false};
  },agora);
  const reuters=p.itens.find(i=>i.fonte==='Reuters');
  assert.equal(reuters.t,'Fed holds rates steady');
  const itemIbge=p.itens.find(i=>i.fonte==='IBGE');
  assert.equal(itemIbge.t,'IPCA de outubro fica em 0,25%');
  assert.equal(itemIbge.l,'https://agenciadenoticias.ibge.gov.br/agencia-noticias/2012-agencia-de-noticias/noticias/48900-ipca.html');
  assert.ok(p.fontesOk.includes('Reuters')&&p.fontesOk.includes('IBGE'));
});

test('v1022 bundle de produção aplica a mesma política de TTL e rejeita categoria inválida',async()=>{
 const {default:worker,ttlCotacoesV1022}=await import('../cloudflare/diario-noticias/producao-snapshot-v894.mjs');
 assert.equal(ttlCotacoesV1022('br',Date.parse('2026-11-24T15:00:00Z')),30);
 assert.equal(ttlCotacoesV1022('br',Date.parse('2026-11-22T15:00:00Z')),300);
 const r=await worker.fetch(new Request('https://worker.test/v1/macro?modo=cotacoes&aba=privado'),{ALLOWED_ORIGIN:'https://meudiariotrade.github.io'});
 assert.equal(r.status,400);assert.equal(r.headers.get('cache-control'),'no-store');
});

// v1407r2 — fallback individual por símbolo em coletarMercado: um símbolo ausente no scan em lote
// é tentado sozinho; a falha de um não inutiliza os demais; sem lote, não há retry em massa.
const agoraScan = Date.parse('2026-12-09T13:00:00Z');
function fetcherScanner(faltandoNoLote = []) {
  const chamadas = [];
  const fetcher = async (url, opt) => {
    const b = JSON.parse(opt.body || '{}');
    const tickers = b.symbols?.tickers || [];
    chamadas.push([...tickers]);
    const agoraS = Math.floor(agoraScan / 1000);
    const rows = tickers
      .filter((s) => !(tickers.length > 1 && faltandoNoLote.includes(s)))
      .map((s) => ({ s, d: [100, 1.5, 1.5, agoraS, 'streaming'] }));
    return Response.json({ data: rows });
  };
  return { fetcher, chamadas };
}
const simbolosColetados = (m) => m.mercados.grupos.flatMap((g) => g.itens.map((i) => i.s));

test('v1407r2: coletarMercado tenta sozinho o símbolo que faltou no lote', async () => {
  const { coletarMercado } = await mod;
  const { fetcher, chamadas } = fetcherScanner(['BMFBOVESPA:IBOV', 'TVC:NI225']);
  const m = await coletarMercado(fetcher, agoraScan);
  const todos = simbolosColetados(m);
  assert.ok(todos.includes('BMFBOVESPA:IBOV'), 'Ibovespa recuperado pelo fallback');
  assert.ok(todos.includes('TVC:NI225'), 'Nikkei recuperado pelo fallback');
  assert.ok(todos.includes('DCE:I1!'), 'Minério Dalian no scan');
  assert.ok(chamadas.some((t) => t.length === 1 && t[0] === 'BMFBOVESPA:IBOV'), 'retry individual do Ibovespa');
  assert.ok(chamadas.some((t) => t.length === 1 && t[0] === 'TVC:NI225'), 'retry individual do Nikkei');
  assert.ok(m.total >= 4);
});

test('v1407r2: coletarMercado sem lote não dispara retry em massa', async () => {
  const { coletarMercado } = await mod;
  let n = 0;
  const fetcher = async () => { n++; return { ok: false, status: 500 }; };
  await assert.rejects(() => coletarMercado(fetcher, agoraScan), /Mercado HTTP 500/);
  assert.equal(n, 1, 'só o lote; sem retry quando o scanner está fora');
});

test('v1407r2: falha do retry individual não derruba os demais símbolos', async () => {
  const { coletarMercado } = await mod;
  const { fetcher } = fetcherScanner(['TVC:HSI']);
  const flaky = async (url, opt) => {
    const b = JSON.parse(opt.body || '{}');
    const tickers = b.symbols?.tickers || [];
    if (tickers.length === 1 && tickers[0] === 'TVC:HSI') throw new Error('rede caiu');
    return fetcher(url, opt);
  };
  const m = await coletarMercado(flaky, agoraScan);
  const todos = simbolosColetados(m);
  assert.ok(!todos.includes('TVC:HSI'), 'Hang Seng ausente, sem quebrar os demais');
  assert.ok(todos.includes('BMFBOVESPA:IBOV'));
  assert.ok(todos.includes('TVC:NI225'));
  assert.ok(m.total >= 4);
});
