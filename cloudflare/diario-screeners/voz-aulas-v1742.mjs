/* v1742 — Voz das videoaulas, gerada uma vez e guardada para sempre.
 * GET /v1/voz-aula?id=<aula>&b=<parte>: só fala texto que está publicado no repositório, então dispensa login e não serve para outra coisa.
 * v1808: aula de geopolítica (id geo-...) fala o roteiro guardado no ramo aulas-voz (geo/<id>.json), feito do texto da aula por scripts/videoaula-geo.mjs.
 * O áudio fica 3 dias no KV, tempo de scripts/vozes-aulas.mjs convertê-lo e gravá-lo no ramo aulas-voz, de onde o app toca. */
const RAIZ='https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/src/studies/videoaulas/',RAIZ_GEO='https://raw.githubusercontent.com/meudiariotrade/diario-trader/aulas-voz/geo/',GUARDADAS='https://raw.githubusercontent.com/meudiariotrade/diario-trader/aulas-voz/indice.json',DIAS=3*86400,VOZ='Charon';
async function chave(texto,voz){const h=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(voz+'|'+texto));return 'vozaula:'+[...new Uint8Array(h)].slice(0,20).map(b=>b.toString(16).padStart(2,'0')).join('')}
/** A mesma marca de src/studies/videoaula-v1718.js (o teste confere as duas). */
export function marcaV1742(t){let a=0xdeadbeef,b=0x41c6ce57;for(let i=0;i<t.length;i++){const c=t.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677)}a=Math.imul(a^(a>>>16),2246822507)^Math.imul(b^(b>>>13),3266489909);b=Math.imul(b^(b>>>16),2246822507)^Math.imul(a^(a>>>13),3266489909);return (b>>>0).toString(16).padStart(8,'0')+(a>>>0).toString(16).padStart(8,'0')}
export async function guardarVozV1742(env,texto,voz,bytes){
 if(!env?.SCREENER_CACHE||!(bytes?.byteLength>1000)||bytes.byteLength>24e6)return false;
 const k=await chave(texto,voz);if(await env.SCREENER_CACHE.get(k+':ok'))return false;
 await env.SCREENER_CACHE.put(k,bytes,{expirationTtl:DIAS});await env.SCREENER_CACHE.put(k+':ok','1',{expirationTtl:DIAS});return true;
}
export async function vozAulaV1742(url,env,request,tts,json){
 const id=url.searchParams.get('id')||'',b=Number(url.searchParams.get('b'));
 const geo=/^geo-\d{8}-[a-z0-9-]{1,50}$/.test(id);
 if(request.method!=='GET'||!(geo||/^[a-z0-9-]{3,40}$/.test(id))||!Number.isInteger(b)||b<0||b>60)return json({error:'parte_invalida'},400);
 const r=await fetch((geo?RAIZ_GEO:RAIZ)+id+'.json',{signal:AbortSignal.timeout(10000)});if(!r.ok)return json({error:'aula_nao_publicada'},404);
 const f=(await r.json())?.blocos?.[b]?.f;if(!Array.isArray(f))return json({error:'parte_invalida'},404);
 const texto=f.map(x=>x.f||x.d).join(' ').replace(/\s+/g,' ').trim();if(texto.length<2||texto.length>2500)return json({error:'parte_invalida'},400);
 const h={'Content-Type':'audio/wav','Cache-Control':'no-store'},k=await chave(texto,VOZ),tem=env.SCREENER_CACHE?await env.SCREENER_CACHE.get(k,'arrayBuffer'):null;
 if(tem)return new Response(tem,{headers:{...h,'X-Voz':'guardada'}});
 if(url.searchParams.get('so')==='guardada')return json({error:'sem_voz'},404);
 if(!env.GEMINI_API_KEY)return json({error:'voz_nao_configurada'},503);
 // parte já guardada no repositório nunca é gerada de novo por aqui
 const i=await fetch(GUARDADAS,{signal:AbortSignal.timeout(10000)}).then(r=>r.ok?r.json():null).catch(()=>null);if(i?.aulas?.[id]?.v?.[marcaV1742(texto)])return json({error:'ja_guardada'},409);
 if(env.VOZ_LIMIT){const l=await env.VOZ_LIMIT.limit({key:'voz-aula'});if(!l.success)return json({error:'muitos_pedidos'},429)}
 try{const wav=await tts(env,texto,VOZ,'aula');await guardarVozV1742(env,texto,VOZ,wav instanceof Uint8Array?wav.buffer.slice(wav.byteOffset,wav.byteOffset+wav.byteLength):wav).catch(()=>{});return new Response(wav,{headers:{...h,'X-Voz':'nova'}})}
 catch(e){return json({error:'voz_indisponivel',detalhe:String(e?.message||e).slice(0,120)},503)}
}
