/* v1245 — Leitura interna da grade de opções gravada pela ponte nova (D1), para o servidor de avisos (diario-radar).
 * Só é alcançável por ligação de serviço (entrypoint InternoV1245), nunca pela internet. Somente leitura,
 * só a coleção opcoes_grade, só os donos pedidos e só registros recentes. */
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function gradeOpcoesV1245(db,uids,desdeIso){
 const donos=[...new Set((Array.isArray(uids)?uids:[]).map(String).filter(u=>UUID.test(u)))].slice(0,20);
 const desde=Number.isFinite(Date.parse(desdeIso))?new Date(desdeIso).toISOString():new Date(Date.now()-30*60000).toISOString();
 if(!db||!donos.length)return [];
 const r=await db.prepare('SELECT owner,payload,updated_at FROM private_documents WHERE collection=? AND owner IN ('+donos.map(()=>'?').join(',')+') AND updated_at>=? ORDER BY updated_at DESC LIMIT 200')
  .bind('opcoes_grade',...donos,desde).all();
 const out=[];
 for(const row of r.results||[]){let v;try{v=JSON.parse(row.payload)}catch{continue}
  if(!v||typeof v!=='object'||!v.ativo)continue;
  out.push({user_id:row.owner,ativo:String(v.ativo),spot:Number(v.spot)||null,series:Array.isArray(v.series)?v.series:[],updated_at:row.updated_at});}
 return out;
}
/** Saúde da ponte: só o horário da última grade gravada (sem dono, sem conteúdo). */
export async function saudePonteV1245(db){
 if(!db)return {ok:false};
 const r=await db.prepare("SELECT max(updated_at) AS ultima, count(*) AS n FROM private_documents WHERE collection='opcoes_grade'").first();
 return {ok:true,grade_ultima_gravacao:r?.ultima||null};
}
