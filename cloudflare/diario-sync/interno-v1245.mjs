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
/** v1728 — Fluxo por ação do dia gravado pela ponte (D1), para o aviso "fluxo forte": a tabela do Supabase parou com a ponte nova. */
export async function fluxoAcoesV1728(db,uids,dia){
 const donos=[...new Set((Array.isArray(uids)?uids:[]).map(String).filter(u=>UUID.test(u)))].slice(0,20);
 if(!db||!donos.length||!/^\d{4}-\d{2}-\d{2}$/.test(String(dia||'')))return [];
 const r=await db.prepare('SELECT owner,payload FROM private_documents WHERE collection=? AND owner IN ('+donos.map(()=>'?').join(',')+') AND updated_at>=? ORDER BY updated_at DESC LIMIT 300')
  .bind('fluxo_acoes',...donos,dia+'T03:00:00.000Z').all();
 const out=[];
 for(const row of r.results||[]){let v;try{v=JSON.parse(row.payload)}catch{continue}
  if(!v||typeof v!=='object'||!v.ativo||String(v.dia||'').slice(0,10)!==dia)continue;
  const n=k=>Number(v[k])||0;
  out.push({user_id:row.owner,ativo:String(v.ativo),dia,est_compra:n('est_compra'),est_venda:n('est_venda'),ag_compra:n('ag_compra'),ag_venda:n('ag_venda')});}
 return out;
}
/** v1741 — Avisos do fiscal do stop que a ponte da Exness gravou na conta (só os recentes; nada de saldo ou posição sai daqui). */
export async function alertasStopV1741(db,uids,desdeIso){
 const donos=[...new Set((Array.isArray(uids)?uids:[]).map(String).filter(u=>UUID.test(u)))].slice(0,20);
 const desde=Number.isFinite(Date.parse(desdeIso))?new Date(desdeIso).toISOString():new Date(Date.now()-15*60000).toISOString();
 if(!db||!donos.length)return [];
 const r=await db.prepare('SELECT owner,payload FROM private_documents WHERE collection=? AND owner IN ('+donos.map(()=>'?').join(',')+') AND updated_at>=? LIMIT 50')
  .bind('conta_mt5',...donos,desde).all();
 const out=[];
 for(const row of r.results||[]){let v;try{v=JSON.parse(row.payload)}catch{continue}
  for(const a of Array.isArray(v?.alertas)?v.alertas.slice(-5):[]){
   if(!/^[0-9a-f]{14}$/.test(String(a?.id))||!(Date.parse(a.em)>=Date.parse(desde))||!a.titulo)continue;
   out.push({user_id:row.owner,id:a.id,em:a.em,titulo:String(a.titulo).slice(0,100),corpo:String(a.corpo||'').slice(0,220)});}}
 return out;
}
/** Saúde da ponte: só horários das últimas gravações e o tamanho do banco (sem dono, sem conteúdo).
 * v1256 — inclui fluxo e candles e o tamanho do D1, para separar "ponte parada" de "banco recusando escrita". */
export async function saudePonteV1245(db){
 if(!db)return {ok:false};
 const r=await db.prepare("SELECT max(updated_at) AS ultima, count(*) AS n FROM private_documents WHERE collection='opcoes_grade'").first();
 const out={ok:true,grade_ultima_gravacao:r?.ultima||null};
 try{
  const f=await db.prepare("SELECT max(updated_at) AS ultima FROM private_documents WHERE collection='fluxo_acoes'").all();
  out.fluxo_ultima_gravacao=f?.results?.[0]?.ultima||null;
  const c=await db.prepare('SELECT max(ts) AS ultimo FROM profit_candles_private').first();
  out.candles_ultimo_ts=c?.ultimo??null;
  const mb=Number(f?.meta?.size_after);if(Number.isFinite(mb)&&mb>0)out.banco_mb=Math.round(mb/1048576*10)/10;
 }catch(_){}
 return out;
}

/** v1256 — Motivo curto de uma falha de gravação no D1 (sem dados do usuário): só a mensagem do banco, limpa e cortada. */
export function motivoFalhaD1(e){
 return String(e?.cause?.message||e?.message||e||'').replace(/[^\w .:,()'=-]/g,' ').replace(/\s+/g,' ').trim().slice(0,160)||'desconhecido';
}
