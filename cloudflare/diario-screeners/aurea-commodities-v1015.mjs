// v1015 — especialização por commodity; fonte existente, sem novas APIs.
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const URL_COMMODITIES_INTEL_V1556='https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/commodities-intel.json';
const map=[
 ['BRENT',/\bbrent\b/,'energia','petróleo Brent','ICEEUR:BRN1!','brent'],
 ['WTI',/\bwti\b/,'energia','petróleo WTI','NYMEX:CL1!','wti'],
 ['NG',/\b(gas natural|henry hub)\b/,'energia','gás natural','NYMEX:NG1!','gas_natural'],
 ['FEF',/\b(minerio|iron ore|fef2?)\b/,'industrial','minério Singapura (SGX)','SGX:FEF2!','minerio_sgx'],
 ['DCE',/\b(dalian|dce|minerio)\b/,'industrial','minério Dalian (DCE)','DCE:I1!','minerio_dalian'],
 ['OURO',/\b(ouro|gold|xauusd)\b/,'precioso','ouro','TVC:GOLD','ouro'],
 ['PRATA',/\b(prata|silver|xagusd)\b/,'precioso','prata','TVC:SILVER','prata'],
 ['COBRE',/\b(cobre|copper)\b/,'industrial','cobre (COMEX)','COMEX:HG1!','cobre'],
 ['SOJA',/\b(soja|soybeans?)\b/,'agricola','soja (Chicago CBOT)','CBOT:ZS1!','soja_cbot'],
 ['MILHO',/\b(milho|corn|zc1)\b/,'agricola','milho (Chicago CBOT)','CBOT:ZC1!','milho_cbot'],
 ['MILHO_B3',/\b(milho|ccm1?|b3)\b/,'agricola','milho (B3 Brasil)','BMFBOVESPA:CCM1!','milho_b3'],
 ['TRIGO',/\b(trigo|wheat)\b/,'agricola','trigo (Chicago CBOT)','CBOT:ZW1!','trigo_cbot'],
 ['CAFÉ',/\b(cafe|coffee|kc1)\b/,'agricola','café (ICE NY)','ICEUS:KC1!','cafe_ny'],
 ['CAFÉ_B3',/\b(cafe|icf1?)\b/,'agricola','café (B3 Brasil)','BMFBOVESPA:ICF1!','cafe_b3'],
 ['AÇÚCAR',/\b(acucar|sugar)\b/,'agricola','açúcar (ICE NY)','ICEUS:SB1!','acucar_ny'],
 ['ALGODÃO',/\b(algodao|cotton)\b/,'agricola','algodão (ICE NY)','ICEUS:CT1!','algodao_ny'],
 ['BOI',/\b(boi vivo|live cattle|boi gordo|boi)\b/,'pecuaria','boi vivo (Chicago CME)','CME:LE1!','boi_cme'],
 ['BOI_B3',/\b(boi gordo|bgi1?|boi)\b/,'pecuaria','boi gordo (B3 Brasil)','BMFBOVESPA:BGI1!','boi_b3']
];
const rules={energia:['Oferta OPEP+ e não OPEP, estoques EIA, demanda, refino e transporte','Curva de futuros, spread Brent−WTI, CFTC COT, sazonalidade e riscos geopolíticos'],precioso:['Juros reais EUA (Fisher), USD (DXY), Fed Watch, fluxos de ETFs e reservas de bancos centrais','Razão Ouro/Prata e posicionamento COMEX (CFTC COT), sem presumir correlação constante'],industrial:['China (juros/inflação/PIB/estímulos), atividade industrial, estoques portuários, produção de aço e custos marginais','SGX (USD/t) e Dalian (CNY/t) são bolsas, moedas e contratos distintos — nunca misturar'],agricola:['Safra, clima, estoques mundiais (USDA WASDE), safra Brasil (CONAB), exportações e calendário de colheita','Chicago (¢/bu USD) e B3 (R$/saca) não são equivalentes; usar razão Soja/Milho, Trigo/Milho e CFTC COT'],pecuaria:['Ciclo pecuário, oferta de animais, custo de ração (milho), demanda e exportações','Chicago CME (¢/lb USD) não equivale ao boi gordo B3 (R$/@); explicitar bolsa, unidade, moeda e vencimento']};
export function alvosCommoditiesV1015(q){
 const n=norm(q),general=/\b(commodit(?:y|ies|es)|commodities|commodit)\b/.test(n);
 const out=map.filter(x=>x[1].test(n));
 if(/\b(petroleo|crude oil|oil)\b/.test(n)&&!out.some(x=>['BRENT','WTI'].includes(x[0])))out.unshift(...map.slice(0,2));
 if(general&&!out.length)return map;
 return out;
}
const number=x=>typeof x==='number'&&Number.isFinite(x);
const str=(x,n)=>typeof x==='string'?x.slice(0,n):'';
function time(x,now){let t=typeof x==='number'?(x<1e11?x*1000:x):typeof x==='string'?Date.parse(x):NaN;return Number.isFinite(t)&&t>946684800000&&t<=now+60000?t:null}
export function normalizarCommoditiesV1015(q,data,now=Date.now(),intel=null){
 const rows=Array.isArray(data?.itens)?data.itens:[],targets=alvosCommoditiesV1015(q);
 const intelPorId=Object.fromEntries((intel?.commodities||[]).map(c=>[c.id,c]));
 const spreadsTodos=Array.isArray(intel?.spreads)?intel.spreads:[];
 return targets.map(([id,rx,grupo,nome,symbol,intelId])=>{
  const row=rows.find(x=>(x?.c===id||x?.s===symbol)&&x?.s===symbol),p=row&&number(row.px)&&row.px>0?row:null;
  const t=time(p?.horarioPreco,now),valid=p&&t&&now-t<=7*86400000;
  const ic=intelPorId[intelId]||null;
  const cotIntel=ic?.cotacao&&number(ic.cotacao.preco)?{preco:ic.cotacao.preco,unidade:ic.unidade,moeda:ic.moeda,bolsa:ic.bolsa,tipo_mercado:ic.tipo_mercado,tipo_rotulo:ic.tipo_rotulo,vencimento:ic.vencimento_ref,simbolo:ic.simbolo,contrato:ic.cotacao.simbolo_fonte||ic.simbolo,fonte:ic.cotacao.fonte,data:ic.cotacao.data,variacao_pct:ic.cotacao.var_pct}:null;
  const cotFinal=valid?{preco:p.px,unidade:ic?.unidade||str(p.un,32),moeda:ic?.moeda||'',bolsa:ic?.bolsa||'',tipo_mercado:ic?.tipo_mercado||'futuro_continuo',tipo_rotulo:ic?.tipo_rotulo||'Futuro contínuo',vencimento:ic?.vencimento_ref||symbol,simbolo:symbol,contrato:str(p.simboloFonte,45)||symbol,fonte:str(p.fonte,60)||'TradingView',data:new Date(t).toISOString(),defasada:now-t>900000,modo:str(p.modoAtualizacao,40)||'não confirmado',variacao_pct:number(p.d1)?p.d1:null,base_variacao:str(p.baseVariacao,60)||'não confirmada'}:cotIntel;
  const spreadsRel=spreadsTodos.filter(s=>Array.isArray(s.ids)&&s.ids.includes(intelId));
  const lacunas=[];
  if(!ic?.referencia_fisica_spot)lacunas.push('Sem série física oficial integrada para este contrato — não confundir preço futuro com preço físico');
  if(!ic?.cftc)lacunas.push(ic?.cftc_nota||'Sem relatório CFTC COT dos EUA para este contrato');
  lacunas.push('Estoques atuais, clima em tempo real e balanço de safra exigem consulta aos relatórios oficiais (EIA/USDA WASDE/CONAB); não inferir da cotação');
  if(!cotFinal)lacunas.push('Cotação com símbolo e horário de origem não confirmados');
  return {
   id,nome:ic?.nome||nome,grupo,classe:ic?.classe||grupo,bolsa:ic?.bolsa||'',tipo_mercado:ic?.tipo_mercado||'',vencimento_ref:ic?.vencimento_ref||'',unidade:ic?.unidade||'',moeda:ic?.moeda||'',
   criterios:rules[grupo],cotacao:cotFinal,
   referencia_fisica_spot:ic?.referencia_fisica_spot||null,
   cftc:ic?.cftc||null,
   spreads:spreadsRel,
   marco_20a:ic?.marco_20a||null,
   painel_macro:intel?.painel_macro||null,
   lacunas,
  };
 });
}
export async function carregarCommoditiesV1015(q,fetcher=fetch,intelFetcher=(fetcher===fetch?fetch:null)){
 if(!alvosCommoditiesV1015(q).length)return [];
 const getJson=async (fn,u)=>{if(!fn)return null;try{const r=await fn(u,{method:'GET',redirect:'error',signal:AbortSignal.timeout(7000),headers:{Accept:'application/json'}});return r.ok?await r.json():null;}catch{return null;}};
 const [vivo,intel]=await Promise.all([
  getJson(fetcher,'https://diario-trader.lucianosilva43567.workers.dev/v1/macro?modo=cotacoes&aba=cmd'),
  getJson(intelFetcher,URL_COMMODITIES_INTEL_V1556),
 ]);
 return normalizarCommoditiesV1015(q,vivo,Date.now(),intel);
}
export const PROTOCOLO_COMMODITIES_V1015='Commodities (3 classes distintas: Energia, Metais/Minério e Agrícolas/Pecuária): NUNCA aplique critérios de balanço de ação (P/L, ROE) a uma commodity. REGRAS OBRIGATÓRIAS: (1) NUNCA confunda preço futuro com preço físico — cite explicitamente tipo_mercado (Futuro contínuo vs Spot/Físico); (2) NUNCA misture contratos de Chicago (CBOT/CME/NYMEX/COMEX), NY (ICEUS), Londres (ICEEUR), Singapura (SGX), Dalian (DCE) e B3 como equivalentes — cada bolsa tem unidade, moeda e padrão próprios; (3) Sempre informe data, fonte, unidade, moeda e vencimento de cada cotação e de cada dado CFTC COT / EIA / IMF. Schwartz lidera oferta/demanda, spreads e macro; Dalio trata ciclo, China, geopolítica, dólar e juros reais; Livermore usa CFTC COT e Marcos 20a (só define níveis técnicos se houver OHLC/gráfico); Munger testa extremos de posicionamento e lacunas; Graham e Helmer avaliam impacto em empresas produtoras/consumidoras sem misturar commodity com balanço. Nunca invente estoques, safras ou números ausentes.';
