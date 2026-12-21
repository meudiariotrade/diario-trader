const test = require('node:test');
const assert = require('node:assert/strict');
const mod = import('../cloudflare/diario-noticias/producao-snapshot-v894.mjs');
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

test('v1022/v1673 cache de cotações é 10s no pregão e 5min com bolsa fechada, não altera cripto',async()=>{
 const {ttlCotacoesV1022}=await mod;
 assert.equal(ttlCotacoesV1022('br',Date.parse('2026-11-24T15:00:00Z')),10);
 assert.equal(ttlCotacoesV1022('br',Date.parse('2026-11-22T15:00:00Z')),300);
 assert.equal(ttlCotacoesV1022('us',Date.parse('2026-11-22T15:00:00Z')),300);
 assert.equal(ttlCotacoesV1022('cri',Date.parse('2026-11-22T15:00:00Z')),10);
});

/* v1501: os testes da v1406 apontavam para o index.mjs antigo (removido, nunca foi o Worker publicado).
   A regra da v1406 vive em produção no noticias-fontes-v1448.mjs; os mesmos casos agora testam esse módulo. */
const fontes1448=import('../cloudflare/diario-noticias/noticias-fontes-v1448.mjs');
test('v1406: tema cobre releases oficiais (emprego, CPI, PIB)',async()=>{
  const {temaV1448:tema}=await fontes1448;
  assert.equal(tema('Taxa de desemprego cai em outubro'),'politica_economica');
  assert.equal(tema('Employment Situation — November 2026'),'politica_economica');
  assert.equal(tema('Consumer Price Index rises 0.2%'),'politica_economica');
  assert.equal(tema('Gross Domestic Product, Third Quarter 2026'),'politica_economica');
  assert.equal(tema('IPCA de outubro fica em 0,25%'),'politica_economica');
});
const gnews1406='<rss><channel><item><title>Fed holds rates steady - Reuters</title><link>https://news.google.com/rss/articles/CBMiX</link><pubDate>Tue, 17 Nov 2026 13:58:00 GMT</pubDate></item><item><title>Noticia fora do Google News</title><link>https://www.reuters.com/markets/x/</link><pubDate>Tue, 17 Nov 2026 13:58:00 GMT</pubDate></item></channel></rss>';
const ibge1406=JSON.stringify({items:[
  {titulo:'IPCA de outubro fica em 0,25%',link:'http://agenciadenoticias.ibge.gov.br/agencia-noticias/2012-agencia-de-noticias/noticias/48900-ipca.html',data_publicacao:'17/11/2026 09:00:00'},
  {titulo:'IBGE lança nova edição do Atlas Nacional',link:'http://agenciadenoticias.ibge.gov.br/agencia-noticias/2012-agencia-de-noticias/noticias/48951-atlas.html',data_publicacao:'17/11/2026 02:00:00'},
]});
test('v1406: Google News tira o sufixo da fonte e usa o redirect do Google',async()=>{
  const {lerGoogleNewsV1448}=await fontes1448;
  const a=lerGoogleNewsV1448(gnews1406,{id:'reuters',nome:'Reuters',host:'reuters.com'},agora);
  assert.equal(a.length,1);assert.equal(a[0].t,'Fed holds rates steady');assert.equal(a[0].fonte,'Reuters');
  assert.equal(a[0].l,'https://news.google.com/rss/articles/CBMiX');
});
test('v1406: IBGE via API oficial, so entra o que tem tema de mercado',async()=>{
  const {lerIBGEV1448}=await fontes1448;
  const a=lerIBGEV1448(ibge1406,{id:'ibge',nome:'IBGE',host:'agenciadenoticias.ibge.gov.br'},agora);
  assert.equal(a.length,1);assert.equal(a[0].t,'IPCA de outubro fica em 0,25%');
  assert.equal(a[0].l,'https://agenciadenoticias.ibge.gov.br/agencia-noticias/2012-agencia-de-noticias/noticias/48900-ipca.html');
  assert.equal(a[0].d,'2026-11-17T12:00:00.000Z');
});
test('v1406: mesma materia em dois feeds (mesmo link) aparece uma vez',async()=>{
  const {lerRSSV1448,montarItensV1448}=await fontes1448;
  const xml2='<rss><channel><item><title>Brent avanca apos decisao da OPEP</title><link>https://www.infomoney.com.br/mercados/petroleo/</link><pubDate>Tue, 17 Nov 2026 13:58:00 GMT</pubDate></item><item><title>OPEP decide e Brent sobe forte hoje</title><link>https://www.infomoney.com.br/mercados/petroleo/</link><pubDate>Tue, 17 Nov 2026 13:58:00 GMT</pubDate></item></channel></rss>';
  const f={id:'infomoney',nome:'InfoMoney',host:'infomoney.com.br',grupo:'brasil'};
  const lidos=lerRSSV1448(xml2,f,agora);
  assert.equal(lidos.length,2);
  assert.equal(montarItensV1448(new Map([[f.id,lidos]]),[],agora,[f]).length,1);
});
test('v1406: Google News e IBGE entram na coleta',async()=>{
  const {FONTES_V1448,lerFonteV1448}=await fontes1448;
  const reuters=FONTES_V1448.find(f=>f.id==='reuters'),ibge=FONTES_V1448.find(f=>f.id==='ibge');
  assert.equal(reuters.formato,'gnews');assert.equal(ibge.formato,'ibge');
  const r=lerFonteV1448(gnews1406,reuters,agora);
  assert.equal(r[0].t,'Fed holds rates steady');
  const i=lerFonteV1448(ibge1406,ibge,agora);
  assert.equal(i[0].t,'IPCA de outubro fica em 0,25%');
  assert.equal(i[0].l,'https://agenciadenoticias.ibge.gov.br/agencia-noticias/2012-agencia-de-noticias/noticias/48900-ipca.html');
});

test('v1022 bundle de produção aplica a mesma política de TTL e rejeita categoria inválida',async()=>{
 const {default:worker,ttlCotacoesV1022}=await import('../cloudflare/diario-noticias/producao-snapshot-v894.mjs');
 assert.equal(ttlCotacoesV1022('br',Date.parse('2026-11-24T15:00:00Z')),10);
 assert.equal(ttlCotacoesV1022('br',Date.parse('2026-11-22T15:00:00Z')),300);
 const r=await worker.fetch(new Request('https://worker.test/v1/macro?modo=cotacoes&aba=privado'),{ALLOWED_ORIGIN:'https://meudiariotrade.github.io'});
 assert.equal(r.status,400);assert.equal(r.headers.get('cache-control'),'no-store');
});
