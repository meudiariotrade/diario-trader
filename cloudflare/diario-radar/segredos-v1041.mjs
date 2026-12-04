/**
 * v1041 — Chaves do app lidas SOMENTE dos bindings do Worker diario-radar (Cloudflare Secrets).
 * Etapa 2 da saída do Supabase (auditoria 2026-12-03), fechamento:
 * - O dono provisionou VAPID_PUBLIC, VAPID_PRIVATE, VAPID_SUBJECT e RESEND_API_KEY
 *   como secrets do Worker. Este módulo não lê mais a cópia em texto puro que
 *   ficava guardada numa tabela do D1, nem copia nada do Vault do Supabase
 *   (a RPC do Vault que alimentava aquela cópia não é mais chamada por aqui).
 * - A tabela antiga segue existindo no D1 até o dono apagá-la manualmente,
 *   depois de validar a entrega de push/e-mail; nenhum código deste módulo
 *   a lê ou a escreve.
 * - Nunca devolve valores por HTTP (o status mostra só nomes de bindings).
 * - Binding ausente: erro claro e log seguro só com o NOME da chave/binding,
 *   nunca com valor de segredo.
 * - Não lê Logs/Analytics do Supabase.
 */
export const SEGREDOS_V1041=Object.freeze([
 'diario_vapid_public','diario_vapid_private','diario_vapid_subject','diario_resend_api_key'
]);
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
/** Bindings do Worker (Cloudflare Secrets) aceitos por chave, em ordem de prioridade. */
const BINDINGS_V1041=Object.freeze({
 diario_vapid_public:['VAPID_PUBLIC','VAPID_PUBLIC_KEY'],
 diario_vapid_private:['VAPID_PRIVATE','VAPID_PRIVATE_KEY'],
 diario_vapid_subject:['VAPID_SUBJECT'],
 diario_resend_api_key:['RESEND_API_KEY']
});
function bindingDeV1041(env,nome){
 for(const k of BINDINGS_V1041[nome]||[]){
  const v=env&&env[k];
  if(typeof v==='string'&&v)return {binding:k,valor:v};
 }
 return null;
}

/** Valor de uma chave, somente do binding do Worker. Sem binding, lança erro nomeando o binding ausente. */
export async function segredoV1041(env,nome){
 if(!SEGREDOS_V1041.includes(nome))throw new Error('Chave não autorizada: '+nome);
 const achado=bindingDeV1041(env,nome);
 if(achado)return achado.valor;
 const esperado=(BINDINGS_V1041[nome]||[])[0]||nome;
 console.error('segredos-v1041: binding ausente no Worker: '+esperado+' (chave '+nome+')');
 throw new Error('Segredo indisponível: configure o binding '+esperado+' no Worker diario-radar (chave '+nome+').');
}

/** GET /v1/segredos/status — só nomes de bindings e presença; nunca valores. */
export async function statusSegredosV1041(env){
 const bindings=SEGREDOS_V1041.map(nome=>{
  const achado=bindingDeV1041(env,nome);
  return {chave:nome,binding:achado?achado.binding:(BINDINGS_V1041[nome]||[])[0],presente:!!achado};
 });
 return Response.json({ok:true,servico:'segredos-v1041',fonte:'bindings do Worker',bindings,
  faltando:bindings.filter(b=>!b.presente).map(b=>b.chave)},{headers});
}
