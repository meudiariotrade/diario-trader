/* v1245 — Leitura interna das cotações do Profit gravadas pela ponte nova (objeto privado por usuário), para o
 * servidor de avisos (diario-radar). Só por ligação de serviço (entrypoint InternoV1245). Somente leitura. */
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function cotacoesProfitV1245(ns,uids){
 const donos=[...new Set((Array.isArray(uids)?uids:[]).map(String).filter(u=>UUID.test(u)))].slice(0,20);
 if(!ns||!donos.length)return [];
 const out=[];
 await Promise.all(donos.map(async uid=>{
  try{
   const r=await ns.get(ns.idFromName(uid)).fetch('https://profit.internal/snapshot',{method:'GET'});
   if(!r.ok)return;
   const j=await r.json();
   for(const c of j?.cotacoes||[])if(c&&c.ticker&&Number(c.ult)>0)out.push({user_id:uid,ticker:String(c.ticker),ult:Number(c.ult),updated_at:c.updated_at||j.received_at,var:c.var??null,abe:c.abe??null,fec:c.fec??null,neg:c.neg??null,dat:c.dat??null,hor:c.hor??null});
  }catch{}
 }));
 return out;
}
