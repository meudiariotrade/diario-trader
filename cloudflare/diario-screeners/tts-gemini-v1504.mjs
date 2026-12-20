/* v1504: o Google desligou o gemini-2.5-flash-preview-tts em 17/11/2026 e a voz da Rádio e das aulas
 * passou a falhar. Tenta os modelos de voz atuais em ordem, primeiro pelo generateContent (formato antigo)
 * e, se o modelo não aceitar, pela Interactions API. Devolve os bytes do áudio e se já vêm com cabeçalho WAV. */
export const MODELOS_TTS_V1504=['gemini-3.8-flash-tts','gemini-3.8-flash-lite-tts'];
const BASE='https://generativelanguage.googleapis.com/v1beta';
function b64ParaBytes(b64){const bin=atob(String(b64||''));const out=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);return out}
export function ehWavV1504(b){return b instanceof Uint8Array&&b.length>44&&b[0]===0x52&&b[1]===0x49&&b[2]===0x46&&b[3]===0x46&&b[8]===0x57&&b[9]===0x41&&b[10]===0x56&&b[11]===0x45}
function taxa(mime){return Number(/rate=(\d+)/i.exec(String(mime||''))?.[1]||24000)}
function acharAudioInteractions(out){
 const steps=Array.isArray(out?.steps)?out.steps:[];
 for(const s of steps){for(const c of (Array.isArray(s?.content)?s.content:[])){if(c&&c.data&&(c.type==='audio'||/^audio\//i.test(String(c.mime_type||c.mimeType||''))))return c}}
 for(const c of (Array.isArray(out?.outputs)?out.outputs:[])){if(c&&c.data&&(c.type==='audio'||/^audio\//i.test(String(c.mime_type||c.mimeType||''))))return c}
 return null;
}
/* v1649: a instrução de estilo ia no mesmo texto da fala e o modelo de voz novo lia tudo em voz alta
 * ("Você é comentarista titular da Rádio do Pregão..."). Agora a instrução vai como instrução de sistema;
 * se o modelo recusar esse campo, vai no formato de roteiro do Google (notas de direção + TRANSCRIPT),
 * e o modelo fica lembrado neste isolate para não gastar outro pedido. */
const semInstrucaoSistemaV1649=new Set();
export function promptRoteiroTtsV1649(instrucao,texto){
 const i=String(instrucao||'').trim(),t=String(texto||'').trim();
 return i?"### DIRECTOR'S NOTES\n"+i+'\n\n#### TRANSCRIPT\n'+t:t;
}
function partesTts(prompt){
 return prompt&&typeof prompt==='object'?{instrucao:String(prompt.instrucao||'').trim(),texto:String(prompt.texto||'').trim()}:{instrucao:'',texto:String(prompt||'')};
}
async function pedirGenerateContent(f,key,modelo,body,signal){
 const r=await f(BASE+'/models/'+modelo+':generateContent',{method:'POST',signal,
  headers:{'Content-Type':'application/json','x-goog-api-key':key},body:JSON.stringify(body)});
 const out=await r.json().catch(()=>({}));
 if(!r.ok)return {status:r.status};
 const d=(out?.candidates?.[0]?.content?.parts||[]).find(x=>x?.inlineData?.data)?.inlineData;
 if(!d?.data)return {status:502};
 return {bytes:b64ParaBytes(d.data),mime:String(d.mimeType||'')};
}
async function viaGenerateContent(f,key,modelo,prompt,voz,signal){
 const {instrucao,texto}=partesTts(prompt);
 const generationConfig={responseModalities:['AUDIO'],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:voz}}}};
 if(instrucao&&!semInstrucaoSistemaV1649.has(modelo)){
  const res=await pedirGenerateContent(f,key,modelo,{systemInstruction:{parts:[{text:instrucao}]},contents:[{parts:[{text:texto}]}],generationConfig},signal);
  if(res.status!==400)return res;
  semInstrucaoSistemaV1649.add(modelo);
 }
 return pedirGenerateContent(f,key,modelo,{contents:[{parts:[{text:promptRoteiroTtsV1649(instrucao,texto)}]}],generationConfig},signal);
}
async function viaInteractions(f,key,modelo,prompt,voz,signal){
 const {instrucao,texto}=partesTts(prompt);prompt=promptRoteiroTtsV1649(instrucao,texto);
 const r=await f(BASE+'/interactions',{method:'POST',signal,
  headers:{'Content-Type':'application/json','x-goog-api-key':key},
  body:JSON.stringify({model:modelo,input:[{type:'user_input',content:[{type:'text',text:prompt}]}],response_format:{type:'audio'},generation_config:{speech_config:[{voice:voz}]}})});
 const out=await r.json().catch(()=>({}));
 if(!r.ok)return {status:r.status};
 const c=acharAudioInteractions(out);
 if(!c)return {status:502};
 return {bytes:b64ParaBytes(c.data),mime:String(c.mime_type||c.mimeType||'')};
}
/** prompt: texto puro ou {instrucao, texto} (v1649: a instrução nunca vai junto da fala).
 * Devolve {bytes, wav:boolean, rate, modelo}. Lança erro só depois de tentar todos os caminhos. */
export async function sintetizarGeminiV1504(env,prompt,voz,opts={}){
 const f=opts.fetch||fetch;const key=env?.GEMINI_API_KEY;
 const modelos=Array.isArray(opts.modelos)&&opts.modelos.length?opts.modelos:(env?.GEMINI_TTS_MODEL?[String(env.GEMINI_TTS_MODEL),...MODELOS_TTS_V1504]:MODELOS_TTS_V1504);
 const ini=Date.now(),limite=Number(opts.timeoutMs)||100000;let ultimo='sem resposta';
 for(const modelo of [...new Set(modelos)]){
  for(const via of [viaGenerateContent,viaInteractions]){
   const resta=limite-(Date.now()-ini);if(resta<5000)throw Error('IA de voz demorou demais ('+ultimo+')');
   let res;
   try{res=await via(f,key,modelo,prompt,voz,AbortSignal.timeout(resta))}catch(e){ultimo=String(e?.name==='TimeoutError'?'tempo esgotado':e?.message||e);if(e?.name==='TimeoutError')throw Error('IA de voz demorou demais');continue}
   if(res.bytes&&res.bytes.length){
    if(res.bytes.length>20e6)throw Error('Áudio grande demais');
    return {bytes:res.bytes,wav:ehWavV1504(res.bytes)||/wav/i.test(res.mime),rate:taxa(res.mime),modelo};
   }
   ultimo=modelo+' respondeu '+res.status;
   // 429 (cota) e 5xx não melhoram trocando o formato do pedido: pula para o próximo modelo.
   if(res.status===429||res.status>=500)break;
  }
 }
 throw Error('IA de voz indisponível ('+ultimo+')');
}
/** Separa o PCM de um WAV procurando o bloco "data" (o cabeçalho pode ter mais de 44 bytes). */
export function pcmDeWavV1504(b){
 if(!ehWavV1504(b))return null;
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength);let rate=24000,bits=16,canais=1,off=12;
 while(off+8<=b.length){
  const id=String.fromCharCode(b[off],b[off+1],b[off+2],b[off+3]);let tam=v.getUint32(off+4,true);
  if(id==='fmt '&&off+24<=b.length){canais=v.getUint16(off+10,true);rate=v.getUint32(off+12,true)||24000;bits=v.getUint16(off+22,true)}
  if(id==='data'){if(tam===0||tam===0xFFFFFFFF||off+8+tam>b.length)tam=b.length-off-8;return {pcm:b.subarray(off+8,off+8+tam),rate,bits,canais}}
  off+=8+tam+(tam&1);
 }
 return null;
}
