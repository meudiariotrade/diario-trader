import {autenticarUsuario} from './auth-jwks-v924.mjs';
import {generate} from './aurea-resumao-v904.mjs';
import {LENTES} from './aurea-debate-v1013.mjs';
import {carregarGrahamV1014,PROTOCOLO_GRAHAM_V1014} from './graham-fundamentos-v1014.mjs';
import {PROTOCOLO_EDITORIAL_V1057} from './aurea-qualidade-v1048.mjs';
import {semOrdemV1439} from './aurea-tese-v1439.mjs';

const ORIGIN='https://meudiariotrade.github.io';
const MAX_BODY=48000;
const CORS={
 'Access-Control-Allow-Origin':ORIGIN,
 'Access-Control-Allow-Methods':'POST, OPTIONS',
 'Access-Control-Allow-Headers':'authorization,content-type',
 'Vary':'Origin'
};
const json=(data,status=200)=>Response.json(data,{
 status,
 headers:{...CORS,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
});
const txt=(v,max=600)=>typeof v==='string'?v.trim().slice(0,max):'';
const clean=(v,max=600)=>semOrdemV1439(txt(v,max));
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v);
const fin=v=>typeof v==='number'&&Number.isFinite(v);
const IDS_VALIDOS=Object.keys(LENTES);

export const VEREDITOS_EVIDENCIA_V1513=Object.freeze({
 sustentada:'Tese sustentada pelas evidências',
 parcialmente_sustentada:'Tese parcialmente sustentada',
 inconclusiva:'Tese inconclusiva',
 enfraquecida:'Tese enfraquecida pelas evidências'
});

const NATUREZAS_VALIDAS=new Set(['fato_confirmado','estimativa','hipotese','lacuna']);

const ALIAS_EMPRESAS_V1513=Object.freeze([
 [/\bmeta(?:\s+platforms)?\b/i,{ticker:'META',mercado:'US'}],
 [/\bnvidia\b/i,{ticker:'NVDA',mercado:'US'}],
 [/\bmicrosoft\b/i,{ticker:'MSFT',mercado:'US'}],
 [/\bapple\b/i,{ticker:'AAPL',mercado:'US'}],
 [/\b(?:alphabet|google)\b/i,{ticker:'GOOGL',mercado:'US'}],
 [/\bamazon\b/i,{ticker:'AMZN',mercado:'US'}],
 [/\bamd\b|\badvanced\s+micro\b/i,{ticker:'AMD',mercado:'US'}],
 [/\bbroadcom\b/i,{ticker:'AVGO',mercado:'US'}],
 [/\btsmc\b|\btaiwan\s+semiconductor\b/i,{ticker:'TSM',mercado:'US'}],
 [/\bqualcomm\b/i,{ticker:'QCOM',mercado:'US'}],
 [/\bintel\b/i,{ticker:'INTC',mercado:'US'}],
 [/\brealty\s+income\b/i,{ticker:'O',mercado:'US'}],
 [/\bprologis\b/i,{ticker:'PLD',mercado:'US'}],
 [/\bamerican\s+tower\b/i,{ticker:'AMT',mercado:'US'}],
 [/\bita[uú](?:\s+unibanco)?\b/i,{ticker:'ITUB4',mercado:'BR'}],
 [/\bbradesco\b/i,{ticker:'BBDC4',mercado:'BR'}],
 [/\bbanco\s+do\s+brasil\b/i,{ticker:'BBAS3',mercado:'BR'}],
 [/\bbtg(?:\s+pactual)?\b/i,{ticker:'BPAC11',mercado:'BR'}],
 [/\bpetrobras\b/i,{ticker:'PETR4',mercado:'BR'}],
 [/\bvale\b/i,{ticker:'VALE3',mercado:'BR'}],
 [/\bweg\b/i,{ticker:'WEGE3',mercado:'BR'}],
 [/\bambev\b/i,{ticker:'ABEV3',mercado:'BR'}],
 [/\bsabesp\b/i,{ticker:'SBSP3',mercado:'BR'}],
 [/\beletrobras\b/i,{ticker:'ELET3',mercado:'BR'}]
]);

/** Resolve até 3 alvos prioritários (BR/US) para consulta real no módulo carregarGrahamV1014. */
export function resolverAlvosInvestigacaoV1513({pergunta='',finalistas=[],ativos=[]}={}){
 const alvos=[];
 const seen=new Set();
 const add=(ticker,mercado)=>{
  const tk=txt(ticker,12).toUpperCase();
  if(!tk||seen.has(tk)||alvos.length>=3)return;
  const mkt=mercado==='BR'||/^[A-Z]{4}(?:3|4|5|6|7|8|11B?)$/.test(tk)?'BR':'US';
  seen.add(tk);
  alvos.push({ticker:tk,mercado:mkt});
 };

 for(const a of (Array.isArray(ativos)?ativos:[])){
  if(typeof a==='string')add(a);
  else if(obj(a)&&a.ticker)add(a.ticker,a.mercado);
 }
 const pStr=String(pergunta||'');
 for(const m of (pStr.match(/\b[A-Za-z]{4}(?:3|4|5|6|7|8|11B?)\b/g)||[]))add(m,'BR');
 for(const m of pStr.matchAll(/(?:^|\s)\$([A-Z]{1,5}(?:\.[A-Z])?)\b|\b(?:ticker|NASDAQ|NYSE|AMEX)\s*:\s*([A-Za-z]{1,5}(?:\.[A-Za-z])?)\b/gi)){
  add(m[1]||m[2],'US');
 }
 for(const [rx,info] of ALIAS_EMPRESAS_V1513){
  if(rx.test(pStr))add(info.ticker,info.mercado);
 }
 for(const f of (Array.isArray(finalistas)?finalistas:[]).slice(0,3)){
  if(f?.ticker)add(f.ticker,f.mercado);
 }

 const consulta=alvos.map(a=>a.mercado==='BR'?a.ticker:`$${a.ticker}`).join(' ');
 return {alvos,consulta};
}

/** Constrói lista de fontes rastreáveis diretamente dos perfis Graham (CVM/SEC/Snapshots) e finalistas. */
export function extrairFontesRastreaveisV1513(perfisGraham=[],finalistas=[]){
 const out=[];
 const seen=new Set();
 const push=(fonte,periodo,dataRef,natureza)=>{
  const f=txt(fonte,180);if(!f)return;
  const key=`${f}|${periodo||''}|${dataRef||''}`;
  if(seen.has(key))return;seen.add(key);
  out.push({
   fonte:f,
   periodo:txt(periodo,80)||'Não informado',
   data_referencia:txt(dataRef,40)||'Não informada',
   natureza:NATUREZAS_VALIDAS.has(natureza)?natureza:'fato_confirmado'
  });
 };

 for(const p of (Array.isArray(perfisGraham)?perfisGraham:[])){
  push(`${p.ticker} · ${p.fonte||'Research público'} (modelo ${p.modelo?.tipo||'geral'})`,p.referencia_indicadores?'Snapshot '+p.referencia_indicadores:'Snapshot público',p.referencia_indicadores||String(p.data||'').slice(0,10),'fato_confirmado');
  if(p.documento?.competencia){
   push(`${p.ticker} · CVM ${p.documento.tipo||'DFP/ITR'} (${p.documento.url||'documento oficial'})`,p.documento.competencia,p.documento.publicado_em||p.documento.competencia,'fato_confirmado');
  }
  if(p.historico_cvm?.ano){
   push(`${p.ticker} · ${p.historico_cvm.fonte||'CVM DFP oficial'}`,'Exercício '+p.historico_cvm.ano,p.historico_cvm.ano+'-12-31','fato_confirmado');
  }
  const secDoc=(p.dados||[]).find(d=>d?.documento?.documento_id);
  if(secDoc?.documento){
   push(`${p.ticker} · SEC EDGAR XBRL (${secDoc.documento.documento_id})`,secDoc.documento.competencia,secDoc.documento.publicado_em,'fato_confirmado');
  }
  if(Array.isArray(p.lacunas)&&p.lacunas.length){
   push(`${p.ticker} · Lacunas auditadas (${p.lacunas.slice(0,2).join('; ')})`,'Auditoria atual',p.referencia_indicadores||new Date().toISOString().slice(0,10),'lacuna');
  }
 }
 if(!out.length){
  for(const f of (Array.isArray(finalistas)?finalistas:[]).slice(0,4)){
   push(`${f.ticker} (${f.mercado||'BR/US'}) · ${f.mercado==='US'?'SEC EDGAR / Screener EUA':'CVM / Screener BR'}`,f.periodo||'Último exercício disponível',f.periodo||'Snapshot atual','fato_confirmado');
  }
 }
 return out.slice(0,12);
}

/** Normaliza contexto opcional de carteira (sem credenciais ou PII) para o Markowitz. */
function normalizarCarteiraV1513(raw){
 if(!obj(raw))return null;
 const posicoes=(Array.isArray(raw.posicoes)?raw.posicoes:[]).slice(0,12).flatMap(p=>{
  const tk=txt(p?.ticker,12).toUpperCase();
  if(!tk)return [];
  return [{ticker:tk,peso_pct:fin(p.peso_pct)?Math.round(p.peso_pct*100)/100:null,setor:txt(p.setor,60),mercado:txt(p.mercado,8)}];
 });
 const pesoAtivo=fin(raw.peso_ativo_pct)?Math.round(raw.peso_ativo_pct*100)/100:null;
 const pesoSetor=fin(raw.peso_setor_pct)?Math.round(raw.peso_setor_pct*100)/100:null;
 const usdPct=fin(raw.usd_pct)?Math.round(raw.usd_pct*100)/100:null;
 const totalPosicoes=fin(raw.total_posicoes)?raw.total_posicoes:posicoes.length||null;
 if(!posicoes.length&&pesoAtivo===null&&pesoSetor===null&&!totalPosicoes)return null;
 return {total_posicoes:totalPosicoes,peso_ativo_pct:pesoAtivo,peso_setor_pct:pesoSetor,usd_pct:usdPct,posicoes};
}

/** Seleciona apenas especialistas relevantes para a pergunta, filtros e estágio (nunca todos sem necessidade). */
export function selecionarEspecialistasV1407({pergunta='',filtros=[],estagio='triagem',finalistas=[],solicitados=[],carteira=null}={}){
 const escolhidos=new Set();
 const q=(String(pergunta)+' '+filtros.map(f=>f?.label||f?.campo||'').join(' ')).toLowerCase();
 const add=id=>{if(IDS_VALIDOS.includes(id))escolhidos.add(id)};

 // Solicitação explícita do usuário
 for(const s of (Array.isArray(solicitados)?solicitados:[]))add(String(s).toLowerCase());

 // Base fundamentalista + crítica de teses
 add('graham');
 if(estagio==='debate'||estagio==='final'||estagio==='equity_research'||finalistas.length<=10||/risco|armadilha|contest|munger|duvid|pior|subestim|monetiz|capex|tese/i.test(q)){
  add('munger');
 }
 if(/vantag|fosso|moat|margem|poder|helmer|concorr|marca|escala|setor|qualidade|distribui|eficienc|monetiz|ia\b|intelig[eê]ncia/i.test(q)||estagio==='final'||estagio==='equity_research'){
  add('helmer');
 }
 if(carteira||/carteira|diversif|correlac|peso|alocac|risco|markowitz|concentrac|portfol/i.test(q)){
  add('markowitz');
 }
 if(/macro|juro|selic|fed|infla|cambio|dolar|dxy|agenda|schwartz|cpi|ipca|copom/i.test(q)){
  add('schwartz');
 }
 if(/ciclo|divida|geopolit|global|eua|brasil|dalio|moeda|pais|emergent/i.test(q)||(finalistas.some(f=>f?.mercado==='BR')&&finalistas.some(f=>f?.mercado==='US'))){
  add('dalio');
 }
 if(/preco|tecnic|tenden|momento|grafico|pivo|entrada|suporte|resist|livermore|mm200|rsi/i.test(q)){
  add('livermore');
 }
 if(/explic|conceit|como funciona|ensina|estudo|dow|formula|metodo/i.test(q)){
  add('dow');
 }

 // Garante pelo menos 2 e no máximo 5 especialistas focados
 if(escolhidos.size<2)add('munger');
 return [...escolhidos].slice(0,5);
}

function normalizarDescobertasV1513(arr){
 return (Array.isArray(arr)?arr:[]).slice(0,5).flatMap(d=>{
  if(!obj(d))return [];
  const oq=clean(d.o_que_identificado||d.titulo,320);
  if(oq.length<10)return [];
  const nat=NATUREZAS_VALIDAS.has(d.natureza)?d.natureza:'hipotese';
  return [{
   o_que_identificado:oq,
   evidencia:clean(d.evidencia,450)||'Evidência ainda incompleta na base pública.',
   por_que_gera_valor:clean(d.por_que_gera_valor,400),
   impacto_financeiro:clean(d.impacto_financeiro,360),
   prazo_condicao:clean(d.prazo_condicao,320),
   como_invalidar:clean(d.como_invalidar,360),
   natureza:nat
  }];
 });
}

function normalizarRelatorioGestoraV1513(rawRel,fallbackBase){
 const r=obj(rawRel)?rawRel:{};
 const pick=(k,max=1100)=>clean(r[k],max)||fallbackBase[k]||'';
 const list=(k,max=320)=>{
  const a=(Array.isArray(r[k])?r[k]:[]).slice(0,6).map(x=>clean(x,max)).filter(Boolean);
  return a.length?a:(fallbackBase[k]||[]);
 };
 const vereditoKey=Object.hasOwn(VEREDITOS_EVIDENCIA_V1513,r.veredito_evidencia)?r.veredito_evidencia:fallbackBase.veredito_evidencia;
 return {
  titulo:pick('titulo',180),
  resumo_executivo:pick('resumo_executivo',1200),
  tese_em_uma_frase:pick('tese_em_uma_frase',320),
  o_que_esta_acontecendo:pick('o_que_esta_acontecendo',1000),
  o_que_os_numeros_revelam:pick('o_que_os_numeros_revelam',1100),
  o_que_o_mercado_pode_ignorar:pick('o_que_o_mercado_pode_ignorar',1000),
  por_que_gera_valor:pick('por_que_gera_valor',900),
  analise_graham:pick('analise_graham',1200),
  contestacao_munger:pick('contestacao_munger',1200),
  vantagem_helmer:pick('vantagem_helmer',1000),
  debate_mesa_redonda:pick('debate_mesa_redonda',1100),
  valuation_e_premissas:pick('valuation_e_premissas',1000),
  catalisadores:list('catalisadores',280),
  riscos_e_invalidacao:list('riscos_e_invalidacao',300),
  indicadores_acompanhar:list('indicadores_acompanhar',260),
  conclusao:pick('conclusao',900),
  veredito_evidencia:vereditoKey,
  veredito_label:VEREDITOS_EVIDENCIA_V1513[vereditoKey]
 };
}

/** Normaliza e valida a saída estruturada da IA para evitar alucinações ou formato quebrado. */
export function normalizarInvestigacaoV1407(raw,especialistasSelecionados=[],ctx={}){
 if(!obj(raw))return null;
 const sintese=clean(raw.sintese_aurea,1800);
 if(sintese.length<20)return null;
 const permitidos=new Set(especialistasSelecionados.length?especialistasSelecionados:IDS_VALIDOS);

 const pareceres=(Array.isArray(raw.pareceres)?raw.pareceres:[]).slice(0,8).flatMap(p=>{
  const id=String(p?.id||'').toLowerCase();
  if(!permitidos.has(id))return [];
  const leitura=clean(p.leitura,1100);
  if(leitura.length<15)return [];
  return [{
   id,
   especialista:LENTES[id]||id,
   foco:clean(p.foco,120)||'Análise especializada',
   leitura,
   evidencias_citadas:(Array.isArray(p.evidencias_citadas)?p.evidencias_citadas:[]).slice(0,6).map(x=>clean(x,240)).filter(Boolean),
   lacunas:(Array.isArray(p.lacunas)?p.lacunas:[]).slice(0,5).map(x=>clean(x,240)).filter(Boolean)
  }];
 });
 if(!pareceres.length)return null;

 const mRaw=obj(raw.contestacao_munger)?raw.contestacao_munger:(obj(raw.etapa_c_munger)?raw.etapa_c_munger:null);
 const contestacaoMunger=mRaw?{
  tese_mais_fragil:clean(mRaw.tese_mais_fragil,500),
  argumentos_contrarios:(Array.isArray(mRaw.argumentos_contrarios)?mRaw.argumentos_contrarios:[]).slice(0,6).map(x=>clean(x,320)).filter(Boolean),
  riscos_ocultos:(Array.isArray(mRaw.riscos_ocultos)?mRaw.riscos_ocultos:[]).slice(0,6).map(x=>clean(x,280)).filter(Boolean),
  premissas_frageis:(Array.isArray(mRaw.premissas_frageis)?mRaw.premissas_frageis:[]).slice(0,5).map(x=>clean(x,280)).filter(Boolean),
  condicao_invalidacao:clean(mRaw.condicao_invalidacao,450)
 }:null;

 const concordancias=(Array.isArray(raw.concordancias)?raw.concordancias:[]).slice(0,6).map(x=>clean(x,350)).filter(Boolean);
 const divergencias=(Array.isArray(raw.divergencias)?raw.divergencias:[]).slice(0,6).flatMap(d=>{
  if(typeof d==='string'&&d.trim().length>=15)return [{tema:'Divergência de leitura',lado_a:'',lado_b:'',resumo:clean(d,400)}];
  if(!obj(d))return [];
  const resumo=clean(d.resumo||d.motivo,400);
  if(resumo.length<12)return [];
  return [{
   tema:clean(d.tema,140)||'Ponto de divergência',
   lado_a:clean(d.lado_a,280),
   lado_b:clean(d.lado_b,280),
   resumo
  }];
 });

 const riscosNaoResolvidos=(Array.isArray(raw.riscos_nao_resolvidos)?raw.riscos_nao_resolvidos:[]).slice(0,6).map(x=>clean(x,280)).filter(Boolean);
 const comparativo=(Array.isArray(raw.comparativo_dimensoes)?raw.comparativo_dimensoes:[]).slice(0,8).flatMap(c=>{
  const ticker=txt(c?.ticker,16).toUpperCase();
  if(!ticker)return [];
  return [{
   ticker,
   qualidade_empresa:clean(c.qualidade_empresa,220)||'Sem dados suficientes',
   qualidade_financeira:clean(c.qualidade_financeira,220)||'Sem dados suficientes',
   preco_acao:clean(c.preco_acao,220)||'Sem dados suficientes',
   potencial_crescimento:clean(c.potencial_crescimento,220)||'Sem dados suficientes',
   atratividade:clean(c.atratividade,220)||'Inconclusiva sem dados completos'
  }];
 });

 const perguntas=(Array.isArray(raw.perguntas_sugeridas)?raw.perguntas_sugeridas:[]).slice(0,5).map(x=>clean(x,180)).filter(s=>s.length>=8);

 // Etapas A, B, C, D + Relatório Gestora (16 seções)
 const pGraham=pareceres.find(p=>p.id==='graham');
 const pMunger=pareceres.find(p=>p.id==='munger');
 const pHelmer=pareceres.find(p=>p.id==='helmer');
 const etapaAGraham=obj(raw.etapa_a_graham)?{
  modelo_setorial:clean(raw.etapa_a_graham.modelo_setorial,140)||(ctx.perfisGraham?.[0]?.modelo?.tipo||'geral'),
  resumo_fundamentalista:clean(raw.etapa_a_graham.resumo_fundamentalista,1200)||(pGraham?.leitura||''),
  pontos_fortes:(Array.isArray(raw.etapa_a_graham.pontos_fortes)?raw.etapa_a_graham.pontos_fortes:[]).slice(0,6).map(x=>clean(x,260)).filter(Boolean),
  pontos_atencao:(Array.isArray(raw.etapa_a_graham.pontos_atencao)?raw.etapa_a_graham.pontos_atencao:[]).slice(0,6).map(x=>clean(x,260)).filter(Boolean),
  valuation:clean(raw.etapa_a_graham.valuation,600),
  lacunas:(Array.isArray(raw.etapa_a_graham.lacunas)?raw.etapa_a_graham.lacunas:pGraham?.lacunas||[]).slice(0,6).map(x=>clean(x,240)).filter(Boolean)
 }:{
  modelo_setorial:ctx.perfisGraham?.[0]?.modelo?.tipo||'geral',
  resumo_fundamentalista:pGraham?.leitura||sintese,
  pontos_fortes:pGraham?.evidencias_citadas||[],
  pontos_atencao:[],
  valuation:'Avaliar preço e margem de segurança à luz do modelo setorial e dos dados confirmados.',
  lacunas:pGraham?.lacunas||[]
 };

 const etapaBDescobertas=normalizarDescobertasV1513(raw.etapa_b_descobertas);

 const mesaRaw=obj(raw.etapa_d_mesa)?raw.etapa_d_mesa:{};
 const etapaDMesa={
  concordancias:(Array.isArray(mesaRaw.concordancias)?mesaRaw.concordancias:concordancias).slice(0,6).map(x=>clean(x,320)).filter(Boolean),
  divergencias:divergencias,
  evidencias_mais_fortes:(Array.isArray(mesaRaw.evidencias_mais_fortes)?mesaRaw.evidencias_mais_fortes:[]).slice(0,6).map(x=>clean(x,300)).filter(Boolean),
  premissas_nao_comprovadas:(Array.isArray(mesaRaw.premissas_nao_comprovadas)?mesaRaw.premissas_nao_comprovadas:[]).slice(0,6).map(x=>clean(x,300)).filter(Boolean),
  riscos_abertos:(Array.isArray(mesaRaw.riscos_abertos)?mesaRaw.riscos_abertos:riscosNaoResolvidos).slice(0,6).map(x=>clean(x,300)).filter(Boolean),
  condicoes_confirmacao:(Array.isArray(mesaRaw.condicoes_confirmacao)?mesaRaw.condicoes_confirmacao:[]).slice(0,5).map(x=>clean(x,300)).filter(Boolean),
  condicoes_invalidacao:(Array.isArray(mesaRaw.condicoes_invalidacao)?mesaRaw.condicoes_invalidacao:(contestacaoMunger?.condicao_invalidacao?[contestacaoMunger.condicao_invalidacao]:[])).slice(0,5).map(x=>clean(x,300)).filter(Boolean)
 };

 const vereditoKey=Object.hasOwn(VEREDITOS_EVIDENCIA_V1513,raw.conclusao_evidencia)
  ?raw.conclusao_evidencia
  :(Object.hasOwn(VEREDITOS_EVIDENCIA_V1513,raw.relatorio_gestora?.veredito_evidencia)?raw.relatorio_gestora.veredito_evidencia:'parcialmente_sustentada');

 const fallbackRel={
  titulo:clean(ctx.pergunta,140)||'Investigação de Equity Research — Conselho da Áurea',
  resumo_executivo:sintese,
  tese_em_uma_frase:sintese.split(/(?<=[.!?])\s+/)[0]||sintese,
  o_que_esta_acontecendo:etapaAGraham.resumo_fundamentalista||sintese,
  o_que_os_numeros_revelam:(pGraham?.evidencias_citadas||[]).join(' · ')||'Consultar Matriz de Evidências e perfis CVM/SEC.',
  o_que_o_mercado_pode_ignorar:etapaBDescobertas[0]?.o_que_identificado||'Sem hipótese estrutural adicional confirmada nesta rodada.',
  por_que_gera_valor:etapaBDescobertas[0]?.por_que_gera_valor||'Geração de valor condicionada à conversão de vantagens operacionais em FCF e ROIC sustentáveis.',
  analise_graham:etapaAGraham.resumo_fundamentalista,
  contestacao_munger:contestacaoMunger?.tese_mais_fragil||pMunger?.leitura||'',
  vantagem_helmer:pHelmer?.leitura||'Avaliação de poder de mercado e barreiras competitivas condicionada aos dados disponíveis.',
  debate_mesa_redonda:divergencias.length?divergencias.map(d=>`${d.tema}: ${d.resumo}`).join(' '):(concordancias.join(' ')||sintese),
  valuation_e_premissas:etapaAGraham.valuation,
  catalisadores:etapaDMesa.condicoes_confirmacao,
  riscos_e_invalidacao:[...(contestacaoMunger?.riscos_ocultos||[]),...(etapaDMesa.condicoes_invalidacao||[])].slice(0,6),
  indicadores_acompanhar:etapaDMesa.premissas_nao_comprovadas.slice(0,5),
  conclusao:`${VEREDITOS_EVIDENCIA_V1513[vereditoKey]}. Estudo informativo baseado nas evidências disponíveis; não constitui recomendação de compra ou venda.`,
  veredito_evidencia:vereditoKey
 };

 const relatorioGestora=normalizarRelatorioGestoraV1513(raw.relatorio_gestora,fallbackRel);

 const fontesIA=(Array.isArray(raw.fontes_rastreaveis)?raw.fontes_rastreaveis:[]).slice(0,10).flatMap(f=>{
  if(!obj(f)||!txt(f.fonte,180))return [];
  return [{
   fonte:clean(f.fonte,180),
   periodo:clean(f.periodo,80)||'Não informado',
   data_referencia:clean(f.data_referencia,40)||'Não informada',
   natureza:NATUREZAS_VALIDAS.has(f.natureza)?f.natureza:'fato_confirmado'
  }];
 });
 const fontesBase=extrairFontesRastreaveisV1513(ctx.perfisGraham||[],ctx.finalistas||[]);
 const fontesRastreaveis=[...fontesBase,...fontesIA].slice(0,14);

 const revisaoComparativa=obj(raw.revisao_comparativa)?{
  o_que_confirmou:(Array.isArray(raw.revisao_comparativa.o_que_confirmou)?raw.revisao_comparativa.o_que_confirmou:[]).slice(0,5).map(x=>clean(x,260)).filter(Boolean),
  o_que_falhou:(Array.isArray(raw.revisao_comparativa.o_que_falhou)?raw.revisao_comparativa.o_que_falhou:[]).slice(0,5).map(x=>clean(x,260)).filter(Boolean),
  segue_inconclusivo:(Array.isArray(raw.revisao_comparativa.segue_inconclusivo)?raw.revisao_comparativa.segue_inconclusivo:[]).slice(0,5).map(x=>clean(x,260)).filter(Boolean)
 }:null;

 return {
  sintese_aurea:sintese,
  especialistas_acionados:pareceres.map(p=>p.id),
  pareceres,
  contestacao_munger:contestacaoMunger,
  concordancias,
  divergencias,
  riscos_nao_resolvidos:riscosNaoResolvidos,
  comparativo_dimensoes:comparativo,
  perguntas_sugeridas:perguntas,
  etapa_a_graham:etapaAGraham,
  etapa_b_descobertas:etapaBDescobertas,
  etapa_c_munger:contestacaoMunger,
  etapa_d_mesa:etapaDMesa,
  relatorio_gestora:relatorioGestora,
  conclusao_evidencia:relatorioGestora.veredito_evidencia,
  conclusao_evidencia_label:relatorioGestora.veredito_label,
  fontes_rastreaveis:fontesRastreaveis,
  ...(revisaoComparativa?{revisao_comparativa:revisaoComparativa}:{}),
  rotulo_interpretacao:'INTERPRETAÇÃO DA IA'
 };
}

/** Fallback determinístico quando provedores de IA estão fora do ar — 100% baseado nos dados reais. */
export function gerarFallbackDeterministicoV1407({pergunta='',filtros=[],finalistas=[],especialistas=[],cobertura={},perfisGraham=[],carteira=null}={}){
 const n=finalistas.length;
 const nomes=finalistas.slice(0,5).map(f=>`${f.ticker} (${f.mercado})`).join(', ');
 const filtrosTxt=filtros.length?filtros.map(f=>f.label||f.campo).join(' · '):'nenhum filtro restritivo aplicado';
 const mercadosTxt=cobertura?.descricao||'Brasil (CVM/B3) e Estados Unidos (SEC EDGAR/NYSE/Nasdaq)';
 const p0=perfisGraham[0]||null;
 const modeloSetorial=p0?.modelo?.tipo||'geral';
 const fontesRastreaveis=extrairFontesRastreaveisV1513(perfisGraham,finalistas);

 const pareceres=especialistas.map(id=>{
  if(id==='graham'){
   const comPl=finalistas.filter(f=>Number.isFinite(f.pl));
   const detalhePerfil=p0?` Perfil Graham carregado para ${p0.ticker} (modelo setorial: ${modeloSetorial}, moeda ${p0.modelo?.moeda||'BRL'}; checagens: ${(p0.modelo?.check||[]).slice(0,2).join('; ')}).`:'';
   return {
    id,especialista:LENTES[id],foco:'Fundamentos e margem de segurança',
    leitura:n?`Triagem quantitativa local encontrou ${n} finalista(s) (${nomes}) dentro de ${mercadosTxt}.${detalhePerfil} ${comPl.length} empresa(s) possuem P/L informado para checagem de valuation; onde múltiplos ou caixa estiverem ausentes, tratar como lacuna antes de concluir margem de segurança.`:`Nenhuma empresa atendeu simultaneamente aos filtros ativos.${detalhePerfil} Considere flexibilizar um critério para comparar candidatas.`,
    evidencias_citadas:finalistas.slice(0,3).map(f=>`${f.ticker}: ROE ${f.roe!=null?f.roe+'%':'n/d'}, Margem Líq. ${f.margem_liquida!=null?f.margem_liquida+'%':'n/d'}`),
    lacunas:[...(p0?.lacunas||[]).slice(0,3),'Síntese qualitativa de IA indisponível no momento; leitura baseada nos indicadores quantitativos reais.']
   };
  }
  if(id==='munger'){
   return {
    id,especialista:LENTES[id],foco:'Inversão e riscos ocultos',
    leitura:n?`Mesmo entre as ${n} finalistas filtradas, consistência histórica de lucros não garante persistência futura. Verifique se há concentração setorial, premissas não comprovadas sobre CAPEX/eficiência, dados incompletos (DADO INCOMPLETO) ou alavancagem oculta antes de avançar.`:'Sem candidatas restantes; valide se o filtro não eliminou empresas por ausência de dado (DADO INDISPONÍVEL) em vez de fundamento fraco.',
    evidencias_citadas:[`Filtros ativos: ${filtrosTxt}`],
    lacunas:['Análise qualitativa de governança, execução e concorrência depende de reativação do provedor de IA ou leitura manual de RI.']
   };
  }
  if(id==='helmer'){
   return {
    id,especialista:LENTES[id],foco:'Vantagem competitiva (7 Powers)',
    leitura:`Sem leitura qualitativa da IA nesta rodada, não é possível confirmar qual dos 7 Powers (escala, efeito de rede, custo de troca, marca, recurso exclusivo, processo ou contraposição) sustenta as margens observadas em ${nomes||'esta pesquisa'}.`,
    evidencias_citadas:finalistas.slice(0,2).map(f=>`${f.ticker}: Margem Líq. ${f.margem_liquida!=null?f.margem_liquida+'%':'n/d'}`),
    lacunas:['Barreiras de entrada e poder de precificação exigem confirmação qualitativa em 10-K/DFP e RI.']
   };
  }
  if(id==='markowitz'){
   return {
    id,especialista:LENTES[id],foco:'Risco financeiro e impacto na carteira',
    leitura:carteira?`Carteira informada com ${carteira.total_posicoes||carteira.posicoes?.length||0} posição(ões)${carteira.peso_ativo_pct!=null?` e peso atual do ativo em ${carteira.peso_ativo_pct}%`:''}. Avaliar concentração setorial e correlação antes de qualquer mudança de alocação.`:'Dados de carteira não fornecidos nesta rodada; impacto de correlação e concentração permanece como lacuna.',
    evidencias_citadas:carteira?[`Total de posições informadas: ${carteira.total_posicoes||carteira.posicoes?.length||0}`]:['Carteira não informada'],
    lacunas:carteira?[]:['Informar carteira para avaliação de risco marginal e concentração.']
   };
  }
  return {
   id,especialista:LENTES[id]||id,foco:'Leitura condicional',
   leitura:`Provedor de IA temporariamente indisponível para aprofundamento qualitativo sob a lente ${LENTES[id]||id}. Os dados quantitativos reais do dossiê permanecem íntegros para filtragem progressiva.`,
   evidencias_citadas:[`Universo auditado: ${mercadosTxt}`],
   lacunas:['Aprofundamento narrativo pendente de reconexão da IA.']
  };
 });

 const contestacaoMunger={
  tese_mais_fragil:'Risco de confundir consistência passada ou narrativa de mercado com geração futura de caixa livre, ou eliminar boas empresas por lacuna de dados.',
  argumentos_contrarios:[
   'Premissas qualitativas mencionadas na pergunta (monetização, eficiência, CAPEX) ainda não foram validadas em documentos oficiais nesta rodada determinística.',
   'Indicadores ausentes ou marcados como DADO INCOMPLETO impedem confirmar margem de segurança intrínseca.'
  ],
  riscos_ocultos:['Ausência de avaliação qualitativa de IA durante a indisponibilidade temporária.','Verificar dados marcados como DADO INCOMPLETO ou DADO INDISPONÍVEL na Matriz de Evidências.'],
  premissas_frageis:['Assumir retorno elevado sobre CAPEX sem evidência auditada de ROIC incremental.'],
  condicao_invalidacao:'Deterioração de margens operacionais, aumento relevante da dívida líquida ou perda de geração de caixa livre.'
 };

 const sintese=n
  ? `Investigação preservada em modo determinístico (IA temporariamente indisponível). ${n} empresa(s) seguem ativas (${nomes}) sob os critérios: ${filtrosTxt}. Todas as métricas exibidas na Matriz de Evidências vêm diretamente das bases CVM, SEC EDGAR e Screeners do app.`
  : `Nenhuma empresa permaneceu após os filtros ativos (${filtrosTxt}). Você pode desfazer o último filtro ou remover um critério para recuperar candidatas.`;

 const relatorioGestora={
  titulo:txt(pergunta,160)||`Investigação determinística: ${nomes||'Universo BR + EUA'}`,
  resumo_executivo:sintese,
  tese_em_uma_frase:`Investigação em modo determinístico sobre ${nomes||'o universo filtrado'}: dados quantitativos preservados, mas conclusão qualitativa inconclusiva sem o motor de IA.`,
  o_que_esta_acontecendo:`Leitura factual restrita aos dados públicos carregados (${mercadosTxt}).${p0?` Modelo setorial identificado para ${p0.ticker}: ${modeloSetorial}.`:''}`,
  o_que_os_numeros_revelam:finalistas.slice(0,3).map(f=>`${f.ticker} (${f.mercado}): ROE ${f.roe!=null?f.roe+'%':'n/d'}, Margem Líq. ${f.margem_liquida!=null?f.margem_liquida+'%':'n/d'}, P/L ${f.pl!=null?f.pl+'x':'n/d'}`).join(' | ')||'Sem finalistas numéricas ativas.',
  o_que_o_mercado_pode_ignorar:'Hipóteses estruturais dependem de validação qualitativa em 10-K/10-Q/DFP e reativação da IA; nenhuma hipótese foi assumida como fato.',
  por_que_gera_valor:'Qualquer tese estrutural só gera valor sustentável quando se traduz em expansão de FCF por ação e ROIC acima do custo de capital.',
  analise_graham:pareceres.find(p=>p.id==='graham')?.leitura||sintese,
  contestacao_munger:contestacaoMunger.tese_mais_fragil,
  vantagem_helmer:pareceres.find(p=>p.id==='helmer')?.leitura||'Análise dos 7 Powers indisponível no modo determinístico.',
  debate_mesa_redonda:'Sem consenso artificial: o modo determinístico preserva apenas concordâncias factuais e marca divergências qualitativas como pendentes de IA.',
  valuation_e_premissas:p0?.modelo?.metodo||'Checar múltiplos adequados ao modelo setorial sem presumir WACC ou crescimento futuro.',
  catalisadores:['Divulgação de novos balanços oficiais (DFP/ITR na CVM ou 10-K/10-Q na SEC) com evidência de execução.'],
  riscos_e_invalidacao:[...contestacaoMunger.riscos_ocultos,contestacaoMunger.condicao_invalidacao],
  indicadores_acompanhar:p0?.modelo?.check||['Evolução de margens','Geração de caixa livre (FCF)','Alavancagem e retorno sobre capital'],
  conclusao:`${VEREDITOS_EVIDENCIA_V1513.inconclusiva}. Rodada executada em modo determinístico (IA indisponível); reexecute o Conselho para completar o debate qualitativo.`,
  veredito_evidencia:'inconclusiva',
  veredito_label:VEREDITOS_EVIDENCIA_V1513.inconclusiva
 };

 return {
  sintese_aurea:sintese,
  especialistas_acionados:especialistas,
  pareceres,
  contestacao_munger:contestacaoMunger,
  concordancias:['Triagem executada exclusivamente sobre dados reais disponíveis nas bases do aplicativo.'],
  divergencias:[],
  riscos_nao_resolvidos:['Reexecutar o debate qualitativo do Conselho quando o provedor de IA estiver disponível.'],
  comparativo_dimensoes:finalistas.slice(0,5).map(f=>({
   ticker:f.ticker,
   qualidade_empresa:f.setor?`Setor ${f.setor} (${f.mercado})`:`Mercado ${f.mercado}`,
   qualidade_financeira:`ROE ${f.roe!=null?f.roe+'%':'n/d'} · Margem Líq. ${f.margem_liquida!=null?f.margem_liquida+'%':'n/d'}`,
   preco_acao:`P/L ${f.pl!=null?f.pl+'x':'n/d'} · P/VP ${f.pvp!=null?f.pvp+'x':'n/d'}`,
   potencial_crescimento:`Cresc. Receita ${f.crescimento_receita!=null?f.crescimento_receita+'%':'n/d'} · Anos lucro cresc. ${f.anos_lucro_crescente!=null?f.anos_lucro_crescente:'n/d'}`,
   atratividade:'Requer leitura qualitativa + checagem de preço justo (sem recomendação automática).'
  })),
  perguntas_sugeridas:[
   'Filtrar apenas empresas com dívida líquida controlada ou baixa alavancagem?',
   'Comparar as top 3 finalistas separando qualidade financeira e preço?',
   'Ver quais empresas foram eliminadas no último filtro e por quê?'
  ],
  etapa_a_graham:{
   modelo_setorial:modeloSetorial,
   resumo_fundamentalista:pareceres.find(p=>p.id==='graham')?.leitura||sintese,
   pontos_fortes:finalistas.slice(0,3).map(f=>`${f.ticker}: ROE ${f.roe!=null?f.roe+'%':'n/d'}`),
   pontos_atencao:p0?.lacunas?.slice(0,3)||[],
   valuation:relatorioGestora.valuation_e_premissas,
   lacunas:p0?.lacunas||['IA indisponível nesta rodada.']
  },
  etapa_b_descobertas:[],
  etapa_c_munger:contestacaoMunger,
  etapa_d_mesa:{
   concordancias:['Triagem executada exclusivamente sobre dados reais disponíveis nas bases do aplicativo.'],
   divergencias:[],
   evidencias_mais_fortes:fontesRastreaveis.slice(0,3).map(x=>`${x.fonte} (${x.periodo})`),
   premissas_nao_comprovadas:['Validação qualitativa pendente de reativação do motor de IA.'],
   riscos_abertos:['Reexecutar o debate qualitativo do Conselho quando o provedor de IA estiver disponível.'],
   condicoes_confirmacao:relatorioGestora.catalisadores,
   condicoes_invalidacao:[contestacaoMunger.condicao_invalidacao]
  },
  relatorio_gestora:relatorioGestora,
  conclusao_evidencia:'inconclusiva',
  conclusao_evidencia_label:VEREDITOS_EVIDENCIA_V1513.inconclusiva,
  fontes_rastreaveis:fontesRastreaveis,
  rotulo_interpretacao:'MODO DETERMINÍSTICO (IA INDISPONÍVEL)',
  fallback_deterministico:true
 };
}

async function lerCorpoLimitado(request){
 if(Number(request.headers.get('Content-Length')||0)>MAX_BODY)throw Error('size');
 const reader=request.body?.getReader();if(!reader)throw Error('json');
 const dec=new TextDecoder();let total=0,out='';
 try{
  for(;;){
   const r=await reader.read();if(r.done)break;
   total+=r.value.byteLength;
   if(total>MAX_BODY){await reader.cancel();throw Error('size');}
   out+=dec.decode(r.value,{stream:true});
  }
  return JSON.parse(out+dec.decode());
 }finally{reader.releaseLock();}
}

const SYS_INVESTIGACAO='Você é Áurea, estrategista-chefe do Conselho do Diário de Trader, conduzindo uma Investigação de Equity Research padrão de gestora (4 etapas: A-Graham, B-Descoberta de Oportunidades, C-Munger independente, D-Mesa Redonda). Responda EXCLUSIVAMENTE em português do Brasil e SOMENTE um JSON válido {"resultado":{...}}. '
 +'REGRAS INEGOCIÁVEIS: '
 +'1) NUNCA invente números, receitas, lucros, usuários, custos de inferência, CAPEX, múltiplos, margens, ROE, ROIC, dívida, datas ou cobertura de mercado. Use APENAS os dados fornecidos no payload (finalistas, perfis_graham da CVM/SEC/Snapshots e carteira). '
 +'2) Quando um indicador estiver nulo, ausente ou marcado como DADO INDISPONÍVEL / DADO INCOMPLETO, declare explicitamente a lacuna — nunca preencha com memória nem assuma como verdadeiras as premissas citadas na pergunta do usuário sem evidência. '
 +'3) Separe explicitamente FATO CONFIRMADO (com fonte e período), ESTIMATIVA e HIPÓTESE. Nunca confunda correlação com causalidade. '
 +'4) ETAPA A (Graham): respeite o modelo setorial de perfis_graham e o PROTOCOLO_GRAHAM_V1014 (ex.: em bancos use ROE/P/VP/CET1, nunca EV/EBITDA; em REITs use FFO/AFFO/ocupação; em semicondutores/tech avalie ROIC, margem bruta, FCF, CAPEX e SBC/diluição). '
 +'5) ETAPA B (Descoberta de Oportunidades): conecte dados financeiros a mudanças estruturais que o mercado pode subestimar, informando para cada descoberta o que foi identificado, evidência, por que gera valor, impacto financeiro, prazo/condição, como invalidar e natureza (fato_confirmado|estimativa|hipotese). '
 +'6) ETAPA C (Munger): contestação INDEPENDENTE tentando invalidar a tese de Graham — não resuma Graham. Traga argumentos contrários específicos com evidências, premissas frágeis, riscos ocultos (execução, concorrência, CAPEX sem retorno, margens insustentáveis, valuation esticado, regulação) e condição objetiva de invalidação. '
 +'7) ETAPA D (Mesa Redonda): integre Graham (qualidade/valuation), Munger (inversão/riscos), Helmer (7 Powers/vantagem competitiva) e Markowitz (risco/carteira, se houver dados de carteira). Nunca faça votação artificial nem force consenso. '
 +'8) RELATÓRIO GESTORA (16 seções): redação editorial profunda, objetiva e rastreável. Em veredito_evidencia use EXATAMENTE uma das 4 chaves: "sustentada", "parcialmente_sustentada", "inconclusiva" ou "enfraquecida". '
 +'9) NUNCA recomende compra, venda, aumento ou redução de posição nem prometa retorno. '
 +'10) Nas perguntas_sugeridas, sugira 3 a 4 próximos passos coerentes com os filtros JÁ aplicados — NUNCA repita filtros ativos. '
 +PROTOCOLO_GRAHAM_V1014+' '+PROTOCOLO_EDITORIAL_V1057;

export async function investigacaoAureaV1407(request,env,deps={}){
 if(request.headers.get('Origin')!==ORIGIN)return json({erro:'Origem não autorizada'},403);
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...CORS,'Access-Control-Max-Age':'600'}});
 if(request.method!=='POST')return json({erro:'Use POST'},405);
 if(!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||''))return json({erro:'Envie JSON'},415);

 let user;
 try{user=await (deps.auth||autenticarUsuario)(env,request)}catch{return json({erro:'Login indisponível'},503)}
 if(!user)return json({erro:'Entre na sua conta novamente'},401);

 let body;
 try{body=await lerCorpoLimitado(request)}catch(e){return json({erro:'Corpo inválido ou grande demais'},e.message==='size'?413:400)}

 const pergunta=txt(body?.pergunta,1800);
 if(pergunta.length<3)return json({erro:'Pergunta obrigatória'},400);

 const filtros=Array.isArray(body?.filtros)?body.filtros.slice(0,12).map(f=>({
  id:txt(f?.id,40),campo:txt(f?.campo,40),label:txt(f?.label,120)
 })):[];
 const finalistas=Array.isArray(body?.finalistas)?body.finalistas.slice(0,10):[];
 const estagio=['triagem','refinamento','debate','final','equity_research'].includes(body?.estagio)?body.estagio:'triagem';
 const cobertura=obj(body?.cobertura)?body.cobertura:{descricao:'Brasil (CVM/B3) e EUA (SEC EDGAR/NYSE/Nasdaq)'};
 const carteira=normalizarCarteiraV1513(body?.carteira);
 const teseAnterior=obj(body?.tese_anterior)?{
  data:txt(body.tese_anterior.data,40),
  veredito:txt(body.tese_anterior.veredito,40),
  tese_em_uma_frase:txt(body.tese_anterior.tese_em_uma_frase,320),
  premissas:Array.isArray(body.tese_anterior.premissas)?body.tese_anterior.premissas.slice(0,6).map(x=>txt(x,220)):[]
 }:null;

 const especialistas=selecionarEspecialistasV1407({
  pergunta,filtros,estagio,finalistas,solicitados:body?.especialistas,carteira
 });

 // Rate limit diário em SCREENER_CACHE
 if(env.SCREENER_CACHE){
  try{
   const h=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(user+':inv:v1407'));
   const id=[...new Uint8Array(h)].slice(0,12).map(v=>v.toString(16).padStart(2,'0')).join('');
   const key='aurea-inv:v1407:'+id+':'+new Date().toISOString().slice(0,10);
   const n=Number(await env.SCREENER_CACHE.get(key)||0);
   if(n>=24)return json({erro:'Limite diário de rodadas de investigação atingido (24/dia)'},429);
   await env.SCREENER_CACHE.put(key,String(n+1),{expirationTtl:86400});
  }catch{}
 }

 // Etapa A (infraestrutura real): carrega perfis oficiais via carregarGrahamV1014 (CVM, SEC EDGAR, snapshots, modelo setorial)
 const {consulta}=resolverAlvosInvestigacaoV1513({pergunta,finalistas,ativos:body?.ativos});
 let perfisGraham=[];
 if(consulta&&!deps.skipGraham){
  try{
   const loader=deps.carregarGraham||carregarGrahamV1014;
   const carregados=await loader(env,deps.ctx,consulta,deps.snapshot,deps.fiis);
   if(Array.isArray(carregados))perfisGraham=carregados.slice(0,3);
  }catch{perfisGraham=[];}
 }

 const perfisResumo=perfisGraham.map(p=>({
  ticker:p.ticker,market:p.market,classe:p.classe||'ACAO',empresa:p.empresa,setor:p.setor,
  modelo:p.modelo,fonte:p.fonte,referencia_indicadores:p.referencia_indicadores,defasado:p.defasado,
  metricas:p.metricas,documento:p.documento,
  ...(p.historico_cvm?{historico_cvm:p.historico_cvm}:{}),
  ...(p.serie_receita_sec?{serie_receita_sec:p.serie_receita_sec,cagr_receita_3a_sec:p.cagr_receita_3a_sec}:{}),
  pares:(p.pares||[]).slice(0,5),amostra:p.amostra,lacunas:p.lacunas
 }));

 const payload={
  pergunta,
  estagio,
  cobertura_real:cobertura,
  filtros_ativos:filtros,
  total_encontradas:Number(body?.total_encontradas||finalistas.length),
  total_eliminadas:Number(body?.total_eliminadas||0),
  especialistas_acionados:especialistas.map(id=>({id,nome:LENTES[id]})),
  perfis_graham_v1014:perfisResumo,
  finalistas:finalistas.slice(0,8),
  ...(carteira?{carteira}:{}),
  ...(teseAnterior?{tese_anterior:teseAnterior}:{})
 };

 const contrato='Contrato JSON obrigatório em "resultado": {'
  +'"sintese_aurea":"síntese executiva da Áurea integrando cobertura real, evidências e divergências",'
  +'"pareceres":[{"id":"graham|munger|helmer|schwartz|dalio|livermore|markowitz|dow","foco":"tema","leitura":"análise aprofundada no papel do especialista","evidencias_citadas":["fato real com fonte/período"],"lacunas":["dado ausente"]}],'
  +'"etapa_a_graham":{"modelo_setorial":"geral|banco|imobiliario|semicondutores|software|tecnologia|ciclico|fii","resumo_fundamentalista":"modelo de negócio, receita, margens, ROE/ROIC aplicáveis, caixa/FCF, CAPEX, dívida, diluição, valuation e retorno ao acionista","pontos_fortes":["..."],"pontos_atencao":["..."],"valuation":"leitura condicional de valuation","lacunas":["..."]},'
  +'"etapa_b_descobertas":[{"o_que_identificado":"mudança estrutural","evidencia":"fato ou lacuna","por_que_gera_valor":"mecanismo econômico","impacto_financeiro":"efeito potencial","prazo_condicao":"horizonte/condição","como_invalidar":"critério de refutação","natureza":"fato_confirmado|estimativa|hipotese"}],'
  +'"contestacao_munger":{"tese_mais_fragil":"...","argumentos_contrarios":["argumento contrário com evidência"],"riscos_ocultos":["..."],"premissas_frageis":["..."],"condicao_invalidacao":"..."},'
  +'"etapa_d_mesa":{"concordancias":["..."],"evidencias_mais_fortes":["..."],"premissas_nao_comprovadas":["..."],"riscos_abertos":["..."],"condicoes_confirmacao":["..."],"condicoes_invalidacao":["..."]},'
  +'"concordancias":["ponto convergente com base nos dados"],'
  +'"divergencias":[{"tema":"...","lado_a":"especialista A + argumento","lado_b":"especialista B + argumento","resumo":"por que divergem"}],'
  +'"riscos_nao_resolvidos":["..."],'
  +'"comparativo_dimensoes":[{"ticker":"...","qualidade_empresa":"...","qualidade_financeira":"...","preco_acao":"...","potencial_crescimento":"...","atratividade":"..."}],'
  +'"relatorio_gestora":{"titulo":"descoberta principal","resumo_executivo":"...","tese_em_uma_frase":"...","o_que_esta_acontecendo":"...","o_que_os_numeros_revelam":"...","o_que_o_mercado_pode_ignorar":"...","por_que_gera_valor":"...","analise_graham":"...","contestacao_munger":"...","vantagem_helmer":"...","debate_mesa_redonda":"...","valuation_e_premissas":"...","catalisadores":["..."],"riscos_e_invalidacao":["..."],"indicadores_acompanhar":["..."],"conclusao":"...","veredito_evidencia":"sustentada|parcialmente_sustentada|inconclusiva|enfraquecida"},'
  +'"fontes_rastreaveis":[{"fonte":"SEC EDGAR / CVM / RI","periodo":"exercício/trimestre","data_referencia":"YYYY-MM-DD","natureza":"fato_confirmado|estimativa|hipotese|lacuna"}],'
  +(teseAnterior?'"revisao_comparativa":{"o_que_confirmou":["..."],"o_que_falhou":["..."],"segue_inconclusivo":["..."]},':'')
  +'"perguntas_sugeridas":["próxima pergunta contextual que NÃO repete filtros já ativos"]'
  +'}.';

 const ctxNorm={pergunta,perfisGraham,finalistas};
 const validar=raw=>normalizarInvestigacaoV1407(raw,especialistas,ctxNorm);
 let gen=null;
 try{
  gen=await (deps.generate||generate)(
   env,
   SYS_INVESTIGACAO+'\n'+contrato+'\nDados da Investigação (use APENAS estes dados):\n'+JSON.stringify(payload),
   'central',
   validar,
   {json:true}
  );
 }catch{gen=null;}

 if(!gen||gen.error||!gen.text){
  const fb=gerarFallbackDeterministicoV1407({pergunta,filtros,finalistas,especialistas,cobertura,perfisGraham,carteira});
  return json({ok:true,resultado:fb,perfis_graham:perfisResumo,modelo:'deterministico-local',fallback_deterministico:true});
 }

 let rawObj=null;
 try{rawObj=JSON.parse(gen.text)?.resultado}catch{}
 const resultado=validar(rawObj);
 if(!resultado){
  const fb=gerarFallbackDeterministicoV1407({pergunta,filtros,finalistas,especialistas,cobertura,perfisGraham,carteira});
  return json({ok:true,resultado:fb,perfis_graham:perfisResumo,modelo:'deterministico-local',fallback_deterministico:true});
 }

 return json({
  ok:true,
  resultado,
  perfis_graham:perfisResumo,
  modelo:txt(gen.model,100),
  fallback_deterministico:false
 });
}
