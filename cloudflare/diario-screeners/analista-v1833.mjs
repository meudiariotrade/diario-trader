/* v1833 — O que faz a leitura do Conselho ser cobrável: previsão com prazo, revisor e chance com fonte.
 * - Previsão: cada conselheiro diz, por empresa, o que espera contra o Ibovespa em 20 ou 60 pregões e o que provaria que errou
 *   (o Placar do Conselho confere depois, no aparelho). É leitura, não ordem de compra ou venda.
 * - Revisor: o código compara o parecer com as contas do app e aponta frase que contradiz a conta. Ele não reescreve o parecer.
 * - Chance: porcentagem de cenário só aparece quando o número veio dos dados (curva de juros, Focus, histórico); palpite da IA sai. */
const txt=(v,n)=>typeof v==='string'?v.replace(/\s+/g,' ').trim().slice(0,n):'';
const ESPERA=Object.freeze(['acima_do_ibov','abaixo_do_ibov','sem_vantagem']);

export const PROTOCOLO_PREVISAO_V1833='PREVISÃO QUE DÁ PARA COBRAR: em "previsoes", uma por empresa que você analisou: "espera" (acima_do_ibov|abaixo_do_ibov|sem_vantagem), "prazo_pregoes" (20 ou 60), "porque" (o mecanismo, com o número que sustenta), "confirma" e "invalida" (fato que dá para conferir: número do próximo balanço, decisão de juros, preço). Sem evidência suficiente, use sem_vantagem; não force um lado. Coerência: a postura não pode contradizer as previsões. Porcentagem de chance só se ela veio nos dados, com a fonte.';
export const PROTOCOLO_MEDIDAS_V1833='ECONOMIA MEDIDA: em contexto_macro, "medidas" traz contas do app: juro real esperado, inflação do Focus, chance embutida no preço do mercado e o que costumou acontecer, com a amostra. Comece por elas. Separe o que o mercado já espera do que seria surpresa: preço reage à surpresa. Diga por onde o efeito passa (juro → dívida, crédito, desconto do lucro; dólar → receita, custo, dívida) e qual empresa sente mais, com o número dela. Frequência do passado não é chance futura, e correlação não prova causa.';

export function normalizarPrevisoesV1833(lista,tickers=new Set()){
 const visto=new Set();
 return (Array.isArray(lista)?lista:[]).slice(0,8).flatMap(x=>{
  const ticker=txt(x?.ticker,12).toUpperCase(),espera=txt(x?.espera,20).toLowerCase();
  if(!tickers.has(ticker)||visto.has(ticker)||!ESPERA.includes(espera))return [];
  const invalida=txt(x?.invalida,260);if(espera!=='sem_vantagem'&&invalida.length<8)return []; // sem dizer o que provaria o erro, não é previsão
  visto.add(ticker);
  return [{ticker,espera,prazo_pregoes:Number(x?.prazo_pregoes)===20?20:60,porque:txt(x?.porque,300),confirma:txt(x?.confirma,260),invalida}];
 });
}

const frases=s=>String(s||'').split(/(?<=[.!?;])\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ0-9"])/);
/** O número está nos dados COMO chance ou frequência (não basta um "50%" de margem). */
const temNum=(fonte,n)=>{const F=String(fonte);return [...F.matchAll(new RegExp('(?<![\\d,.])'+String(n).replace('.','[.,]')+'(?:[.,]0+)?\\s?%','g'))].some(m=>{const a=F.slice(Math.max(0,m.index-170),m.index),k=Math.max(a.lastIndexOf('. '),a.lastIndexOf('\n'));return /chance|probabil|deles|dos (anos|meses|casos)|frequência/i.test(a.slice(k+1)+F.slice(m.index,m.index+40).split(/\.\s/)[0]);});};
/** Frases do parecer que contradizem as contas do app. empresas: [{ticker, contas_de_analista}]. */
export function revisarParecerV1833(leitura,empresas=[],fonte=''){
 const out=[],F=frases(leitura),com=empresas.filter(e=>e?.contas_de_analista?.origem_do_lucro);
 const fixo=/repet|recorrent|fora da opera|extraordin|normal|ciclo|pontual|distorc/i;
 for(const e of com){
  const c=e.contas_de_analista,o=c.origem_do_lucro,m=/Lucro de 12 meses: .*? → .*? \((\+|−)/.exec(o),sobe=m?m[1]==='+':null;
  const nos=F.filter(f=>f.toUpperCase().includes(e.ticker)||empresas.length===1);
  const acima=/passou do resultado da operação/.test(c.repete||'')||/está acima disso/.test(c.repete||''),queda=/mercado desconta queda/.test(c.preco_embute||''),cresce=/depende de crescer/.test(c.preco_embute||'');
  for(const f of nos){
   if(/\bnão\b|\bse o\b|\bse a\b|\bcaso\b|trimestre/i.test(f))continue;
   if(sobe===false&&/\blucro\b(?! por ação)[^,.;]{0,25}\b(cresceu|subiu|aumentou|avançou)\b/i.test(f))out.push(e.ticker+': o parecer diz que o lucro subiu; em 12 meses ele caiu.');
   if(sobe===true&&/\blucro\b(?! por ação)[^,.;]{0,25}\b(caiu|recuou|diminuiu|encolheu)\b/i.test(f))out.push(e.ticker+': o parecer diz que o lucro caiu; em 12 meses ele subiu.');
   if(queda&&/(preço|mercado)[^,.;]{0,40}\b(embute|precifica|espera|conta com)\b[^,.;]{0,20}\bcrescimento\b/i.test(f))out.push(e.ticker+': o parecer diz que o preço embute crescimento; pela conta do app, ele desconta queda do lucro.');
   if(cresce&&/(preço|mercado)[^,.;]{0,40}\b(embute|precifica|espera|desconta)\b[^,.;]{0,20}\bqueda\b/i.test(f))out.push(e.ticker+': o parecer diz que o preço desconta queda; pela conta do app, ele depende de crescimento.');
  }
  if(acima&&nos.some(f=>!/\bnão\b/i.test(f)&&/P\/L/i.test(f)&&/\bbarat|\bdesconto\b|subavaliad/i.test(f))&&!fixo.test(nos.join(' ')))out.push(e.ticker+': chama de barata pelo P/L sem avisar que parte do lucro de 12 meses está acima do normal.');
 }
 for(const m of String(leitura||'').matchAll(/(\d{1,3}(?:[.,]\d+)?)\s?%\s+de\s+(?:chance|probabilidade)/gi))if(!temNum(fonte,m[1].replace(',','.')))out.push('Chance de '+m[1]+'% sem fonte nos dados: desconsidere.');
 return [...new Set(out)].slice(0,6);
}

/** Cenários da resposta de economia: mantém a porcentagem só quando o número está nos dados; senão null. */
export function chancesComFonteV1833(cenarios,fonte){
 return (Array.isArray(cenarios)?cenarios:[]).map(c=>{const p=Number(c?.probabilidade_pct);return {...c,probabilidade_pct:c?.probabilidade_pct!=null&&p>0&&temNum(String(fonte||''),p)?p:null};});
}
