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
