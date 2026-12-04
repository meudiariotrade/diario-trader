'use strict';
// v1244 — Mesa de notícias (nota por regras + texto da IA) e TV de Mercado no Início.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('nota de importância é do código e explica o motivo',async()=>{
 const {notaEvento,CORTE_PUSH}=await import('../cloudflare/diario-noticias/mesa-v1244.mjs');
 const agora=Date.parse('2026-12-04T11:40:00Z');
 const caged=notaEvento({titulo:'Caged registra criação de 85 mil vagas',prioridade:'media',ultimaAtualizacao:'2026-12-04T11:30:00Z',fontes:[{nome:'InfoMoney'},{nome:'Estadão'},{nome:'Money Times'}]},agora);
 const trabuco=notaEvento({titulo:'Trabuco diz em conferência que juros altos travam crédito',prioridade:'normal',ultimaAtualizacao:'2026-12-04T11:35:00Z',fontes:[{nome:'Valor'}],relacoes:{diretos:['BBDC4']}},agora);
 const comum=notaEvento({titulo:'Empresa lança novo produto',prioridade:'normal',ultimaAtualizacao:'2026-12-03T10:00:00Z',fontes:[{nome:'A'}]},agora);
 assert.ok(caged.nota>=CORTE_PUSH&&trabuco.nota>=CORTE_PUSH,'CAGED e fala do Trabuco passam do corte');
 assert.ok(comum.nota<CORTE_PUSH);assert.equal(trabuco.aoVivo,true);
 assert.ok(caged.motivos.includes('decisão ou dado macro de primeira linha'));
});
test('cron grava a mesa, pede texto à IA só acima do corte e nunca usa nota da IA',async()=>{
 const {mesaCronV1244,MESA_KV}=await import('../cloudflare/diario-noticias/mesa-v1244.mjs');
 const kv=new Map(),env={NEWS_CACHE:{get:async(k)=>kv.has(k)?JSON.parse(kv.get(k)):null,put:async(k,v)=>kv.set(k,v)},AI:{run:async()=>({response:'{"titulo_pt":"CAGED cria vagas","resumo":"r","porque":"p","nota":100}'})}};
 const agora=Date.parse('2026-12-04T11:40:00Z');
 const r=await mesaCronV1244(env,{eventos:[{id:'evt-1',titulo:'Caged registra criação de vagas',prioridade:'media',ultimaAtualizacao:'2026-12-04T11:30:00Z',fontes:[{nome:'A',url:'https://a'}]},{id:'evt-2',titulo:'Empresa lança produto',prioridade:'normal',ultimaAtualizacao:'2026-12-04T11:30:00Z',fontes:[{nome:'B',url:'https://b'}]}]},agora);
 assert.ok(kv.has(MESA_KV));const [a,b]=r.itens;assert.equal(a.ia.titulo_pt,'CAGED cria vagas');assert.equal(b.ia,null);assert.notEqual(a.nota,100);
});
test('Worker liga rota /v1/mesa e cron; notificação usa a mesa acima do corte',()=>{
 const b=fs.readFileSync('cloudflare/diario-noticias/producao-snapshot-v894.mjs','utf8'),n=fs.readFileSync('supabase/functions/notificar/noticias-urgentes.ts','utf8');
 assert.match(b,/import \{mesaCronV1244,mesaRotaV1244\} from '\.\/mesa-v1244\.mjs';/);
 assert.match(b,/await mesaCronV1244\(t,r\)\.catch\(\(\)=>null\)/);assert.match(b,/if\(o==="\/v1\/mesa"&&t\.NEWS_CACHE\)return mesaRotaV1244\(e,t,E\);/);
 assert.match(n,/export async function buscarMesa\(/);assert.match(n,/const mesa = await buscarMesa\(agora, fetcher\)/);
 const m=fs.readFileSync('cloudflare/diario-noticias/mesa-v1244.mjs','utf8');assert.doesNotMatch(m,/supabase\.co|SUPABASE_URL|rest\/v1/);
});
test('TV no Início: sem polling, PC toca mudo, celular só ao tocar, sai ao trocar de aba',()=>{
 const s=fs.readFileSync('src/navigation/mesa-tv-v1244.js','utf8');
 assert.doesNotMatch(s,/setInterval|supabase\.co|rest\/v1/);
 assert.match(s,/autoplay=1&mute=1&playsinline=1/);assert.match(s,/const tocar = st\.tocando \|\| !celular\(\);/);
 assert.match(s,/else doc\.getElementById\('mtv-inicio'\)\?\.remove\(\);/);
 assert.match(s,/Date\.now\(\) - st\.em < \(st\.mesa \? 120000 : 60000\)/,'falha não vira laço de tentativas');
});
test('E2: reação medida em 15/60 min com percentil dos últimos 5 pregões; nunca afirma causa',async()=>{
 const {medirReacao,percentil15,retorno}=await import('../cloudflare/diario-noticias/mesa-v1244.mjs');
 const t0=Date.parse('2026-12-04T12:30:00Z'),v=[];let px=100;
 for(let i=0;i<300;i++){const t=t0-200*300000+i*300000;px*=(i===201?1.004:1+Math.sin(i)*0.0005);v.push([t,px])}
 const r=medirReacao({ibov:v},t0,t0+70*60000);
 assert.ok(r.ativos.ibov.r15>0.3&&r.forte);assert.match(r.texto,/não prova que a notícia foi a causa/);assert.match(r.texto,/DI sem fonte intradiária aberta/);
 assert.equal(medirReacao({ibov:v},t0,t0+5*60000),null,'antes de 15 min não mede');
 assert.equal(percentil15(v.slice(0,10),0.5),null,'amostra pequena não gera percentil');
 assert.equal(retorno([],t0,15),null);
});
test('E4/E5: aviso de reação forte, linha do tempo e jornais alimentados pela mesa',()=>{
 const n=fs.readFileSync('supabase/functions/notificar/noticias-urgentes.ts','utf8'),c=fs.readFileSync('src/navigation/mesa-tv-v1244.js','utf8'),a=fs.readFileSync('supabase/functions/analise/index.ts','utf8');
 assert.match(n,/Reação forte do mercado: /);assert.match(n,/it\.reacao\?\.forte/);
 assert.match(c,/function linhaDoTempo\(/);assert.match(c,/Mesma janela não prova causa/);
 assert.match(a,/const mesa = await jrMesa\(desde\)/);assert.match(a,/v1\/mesa\?min=55/);
});
test('Cboe pelo Supabase continua desligada por padrão (cota grátis no limite)',()=>{
 const b=fs.readFileSync('cloudflare/diario-noticias/producao-snapshot-v894.mjs','utf8');
 assert.match(b,/if\(t\.EWZ_SUPABASE!=="1"\|\|!t\.NEWS_CACHE/);
});
test('IA: lê a resposta em qualquer formato da Workers AI e tenta de novo quando vem vazia',async()=>{
 const {lerJsonIA}=await import('../cloudflare/diario-noticias/mesa-v1244.mjs');
 const j={titulo_pt:'T',resumo:'R'};
 assert.deepEqual(lerJsonIA({response:JSON.stringify(j)}),j);
 assert.deepEqual(lerJsonIA({response:j}),j,'objeto já em JSON');
 assert.deepEqual(lerJsonIA({choices:[{message:{content:'texto ```json\n'+JSON.stringify(j)+'\n```'}}]}),j,'padrão OpenAI');
 assert.deepEqual(lerJsonIA({response:'sem json'}),{});
});
test('IA da mesa recebe glossário do mercado e proíbe frase genérica',()=>{
 const m=fs.readFileSync('cloudflare/diario-noticias/mesa-v1244.mjs','utf8');
 assert.match(m,/payroll\/nonfarm payrolls = relatório oficial de emprego dos EUA/);assert.match(m,/nunca "pagamento de salários"/);
 assert.match(m,/Nunca escreva frases genéricas/);
});
test('§10.4: TV/mesa decoram a tela de forma síncrona (sem setTimeout/rAF/observer)',()=>{
 const c=fs.readFileSync('src/navigation/mesa-tv-v1244.js','utf8');
 assert.doesNotMatch(c,/requestAnimationFrame|MutationObserver|setTimeout\(pinta|setTimeout\(depois/);
 assert.match(c,/TraderUI\?\.onRender\?\.\('mesa-tv-v1244', aoRender\)/);assert.match(c,/addEventListener\('diario:render', aoRender\)/);
});
test('egress: grade de opções lida no máximo a cada 15 min pelo aviso',()=>{
 const n=fs.readFileSync('supabase/functions/notificar/index.ts','utf8');
 assert.match(n,/if \(util && agora >= 615 && agora <= 1020 && agora % 15 < 5\) \{/);
 assert.match(n,/from\('opcoes_grade'\)\.select\('user_id,ativo,spot,series'\)\.in\('user_id', ids\)\.gte\('updated_at'/,'só grade recente');
});
