// v1048 — Qualidade dos pareceres da Áurea.
// Em vez de apagar o parágrafo inteiro quando há um número, confere cada número com os dados
// que a própria Áurea recebeu (dossiê técnico, fundamentos, simulações). Só o número sem
// lastro é substituído; o raciocínio é preservado.

const NUM_RX=/(?<![\w.,])-?\d{1,3}(?:\.\d{3})+(?:,\d+)?(?![\d])|(?<![\w.,])-?\d+(?:[.,]\d+)?(?![\d])/g;
const lerNumero=s=>{
 const t=String(s);
 const n=/^-?\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(t)?t.replace(/\./g,'').replace(',','.'):t.replace(',','.');
 return Number(n);
};
export function numerosDaFonteV1048(fonte){
 const out=[];
 for(const m of String(fonte||'').matchAll(NUM_RX)){const n=lerNumero(m[0]);if(Number.isFinite(n))out.push(n);}
 return out;
}
const PERIODOS=new Set([5,9,10,14,20,21,50,100,200,252]);
const CALC_VAL_RX=/\b(?:margem de seguran[çc]a|pre[çc]o[- ]justo|valor justo|valor presente|upside|subvalorizad\w*|sobrevalorizad\w*|dcf|fluxo de caixa descontado)\b/i;
/* v1545: bloqueia cálculos de valuation/margem de segurança que contenham premissas não conferidas na base. */
export function bloquearCalculoIncompletoV1545(texto){
 const s=typeof texto==='string'?texto.trim():'';
 if(!s||!s.includes('(nº não conferido)'))return s;
 if(CALC_VAL_RX.test(s)){
  return 'Cálculo de valuation / margem de segurança bloqueado por ausência de premissas verificáveis na base (FCF absoluto, número de ações ou preço justo auditado).';
 }
 return s;
}
/* v1549: corrige contradições matemáticas do tipo "preço 439,91 acima da MM200 (448,63)". */
export function corrigirRelacaoPrecoMediaV1549(texto,fonte){
 const s=typeof texto==='string'?texto:'';
 if(!s||typeof fonte!=='string'||!fonte)return s;
 const mClose=fonte.match(/Fechamento\s+(?:US\$|R\$)\s*(\d{1,3}(?:\.\d{3})*(?:,\d+)?|\d+(?:[.,]\d+)?)/i);
 if(!mClose)return s;
 const close=lerNumero(mClose[1]);
 if(!Number.isFinite(close)||close<=0)return s;
 const medias={};
 for(const m of fonte.matchAll(/\bMM(10s?|20|40s?|50|200)\s+(?:US\$|R\$)?\s*(\d{1,3}(?:\.\d{3})*(?:,\d+)?|\d+(?:[.,]\d+)?)/gi)){
  const k='MM'+m[1].toUpperCase();
  const v=lerNumero(m[2]);
  if(Number.isFinite(v)&&v>0&&!(k in medias))medias[k]=v;
 }
 if(!Object.keys(medias).length)return s;
 return s.replace(/\b(acima|abaixo)(\s+da\s+MM(?:10s?|20|40s?|50|200))\b/gi,(full,rel,resto)=>{
  const kMatch=resto.match(/MM(?:10s?|20|40s?|50|200)/i);
  if(!kMatch)return full;
  const mv=medias[kMatch[0].toUpperCase()];
  if(!Number.isFinite(mv))return full;
  const tol=mv*0.001;
  if(close<mv-tol&&rel.toLowerCase()==='acima')return 'abaixo'+resto;
  if(close>mv+tol&&rel.toLowerCase()==='abaixo')return 'acima'+resto;
  return full;
 });
}
export function conferirNumerosV1048(texto,fonte){
 const s=typeof texto==='string'?texto.trim():'';
 if(!s)return s;
 const base=Array.isArray(fonte)?fonte:numerosDaFonteV1048(fonte);
 const out=s.replace(NUM_RX,(m,off,full)=>{
  const n=lerNumero(m);if(!Number.isFinite(n))return m;
  const antes=full.slice(Math.max(0,off-4),off);
  if(/(?:MM|IFR|RSI|ATR|EMA|SMA)\s?$/i.test(antes))return m; // MM200, IFR14
  /* v1800: número do nome do índice ("S&P 500", "Nasdaq 100", "Russell 2000", "IBrX 100") não é valor a conferir. */
  if([500,100,2000,50,30,40,225].includes(n)&&/(?:S&P|S&amp;P|Nasdaq|Russell|IBrX|Dow|DAX|CAC|FTSE|Nikkei|Stoxx|SMLL)\s?$/i.test(full.slice(Math.max(0,off-12),off)))return m;
  if(Number.isInteger(n)&&n>=1990&&n<=2100)return m; // ano
  // v1425: contagem curta só fica isenta quando não é variação ("2%", "+2 p.p.", "3 bps" precisam de lastro).
 if(Number.isInteger(n)&&Math.abs(n)<=12&&!/^\s?(?:%|p\.\s?p\.?|pp\b|bps?\b|pontos?[- ]base)/i.test(full.slice(off+m.length,off+m.length+12)))return m; // contagens curtas
  if(PERIODOS.has(Math.abs(n))&&/\b(dias?|barras?|per[ií]odos?|semanas?|sess[õo]es|preg[õo]es)/i.test(full.slice(off,off+14)))return m;
  /* v1550: períodos de média móvel ("média móvel de 200 (448,63)", "médias de 20 (482,09), 50 (511,04) e 200 (448,63)") não são valores financeiros sem lastro. */
  if(PERIODOS.has(Math.abs(n))&&/m[eé]dias?(?:\s+m[oó]ve(?:l|is))?(?:\s+simples|\s+exponencia(?:l|is))?[^.;:\n]{0,55}$/i.test(full.slice(Math.max(0,off-65),off)))return m;
  const a=Math.abs(n);
  const inteiro=!/[.,]\d{1,2}$/.test(m)||/^\d{1,3}(?:\.\d{3})+$/.test(m);
  const ok=base.some(b=>{const d=Math.abs(Math.abs(b)-a);return d<=Math.max(inteiro?.5:.051,Math.abs(b)*.01);});
  return ok?m:'(nº não conferido)';
 });
 return corrigirRelacaoPrecoMediaV1549(bloquearCalculoIncompletoV1545(out),typeof fonte==='string'?fonte:'');
}

export const REGRA_UNIVERSAL_EVIDENCIAS_V1084=' REGRA UNIVERSAL DE EVIDÊNCIAS: Nenhum adjetivo relevante sem evidência. Nenhum número sem contexto. Nenhuma conclusão sem fundamentação. Nenhum cenário sem critérios de confirmação e invalidação. Nenhuma estatística sem amostra e período de referência. PROIBIDO usar expressões genéricas como "volume alto", "suporte importante", "resistência forte", "ativo esticado", "empresa barata", "dívida elevada", "fundamento forte" ou "risco elevado" sem quantificação (quanto, comparado com o quê, em qual período, percentil/amostra e evidências contrárias). Diferencie fato observado, cálculo matemático, evidência histórica/estatística, ensinamento metodológico e cenário condicional. Quando a amostra for pequena ou insuficiente, informe explicitamente e nunca trate frequência histórica como probabilidade garantida.';

export const PROTOCOLO_EDITORIAL_V1057=' COMUNICAÇÃO EDITORIAL OBRIGATÓRIA: conduza toda análise no fluxo natural Fato relevante → interpretação → consequência → condição de confirmação ou invalidação, sem rótulos mecânicos repetitivos. VISÃO OPERACIONAL BILATERAL OBRIGATÓRIA: pense como trader que opera na compra e na venda — apresente sempre cenários compradores, vendedores e neutros, com gatilhos, alvos, suportes, resistências, pullback, polaridade e invalidações para ambos os sentidos, explorando oportunidades condicionais em vez de apenas mandar aguardar. OBV: interprete antecipações, confirmações e divergências tanto na alta quanto na baixa, sem nunca tratar o OBV isoladamente como comprovação de fluxo institucional. Não insira metodologias opcionais como Fear-Setting a menos que o usuário peça explicitamente. Nunca mencione nomes de provedores ou fontes de cotação (Yahoo, TradingView, Brapi, Finnhub, Binance, Cloudflare, Twelve Data, Sina, Profit), modelos de IA (Gemini, Groq, Mistral, OpenRouter, IA gratuita), "calculado no aparelho", siglas OHLC/OHLCV, SHA-256, versões de fórmula, mesa proprietária ou avisos burocráticos.'+REGRA_UNIVERSAL_EVIDENCIAS_V1084;

export const PROTOCOLO_VEREDITO_V1048=' VEREDITO OBRIGATÓRIO: responda primeiro à pergunta real do usuário em resultado.veredito: {"decisao":"favoravel|desfavoravel|aguardar|inconclusivo","texto":"2 frases diretas com visão bilateral: qual lado tem vantagem condicional agora e qual rompimento ativa o lado oposto, citando preço, tendência e nível dos Dados","direcao":"alta|baixa|lateral|null","gatilho_preco":numero ou null,"invalidacao_preco":numero ou null}. gatilho_preco e invalidacao_preco só com níveis presentes nos Dados (suportes, resistências, pivôs, médias). Use os NÚMEROS do DOSSIÊ TÉCNICO e dos dados fornecidos como fatos: cite preço, médias, IFR, ATR, volatilidade histórica, suportes e resistências; não invente outros números. Opções: compare volatilidade histórica com a implícita só se a implícita for fornecida; sem ela, diga que a decisão depende dela e qual faixa tornaria a opção cara. Quando houver leitura de OBV × pivôs, avalie antecipação, confirmação ou divergência tanto na alta quanto na baixa (ex.: OBV perdendo fundo antes do preço antecipa risco de rompimento baixista e abre cenário vendedor se o preço confirmar), sem tratar o OBV isoladamente como prova de fluxo institucional. Considere theta, prazo até o vencimento e distância do strike ao suporte/resistência mais próximo. Sem notação R; fale em R$, % ou "vezes o risco".'+PROTOCOLO_EDITORIAL_V1057;

export function normalizarVereditoV1048(raw,fonte){
 if(!raw||typeof raw!=='object')return null;
 const decisao=['favoravel','desfavoravel','aguardar','inconclusivo'].includes(raw.decisao)?raw.decisao:null;
 const texto=conferirNumerosV1048(typeof raw.texto==='string'?raw.texto.slice(0,600):'',fonte);
 if(!decisao||texto.length<15)return null;
 const base=numerosDaFonteV1048(fonte);
 const preco=x=>{const n=Number(x);return Number.isFinite(n)&&n>0&&base.some(b=>Math.abs(b-n)<=Math.max(.051,b*.005))?n:null;};
 return {decisao,texto,direcao:['alta','baixa','lateral'].includes(raw.direcao)?raw.direcao:null,gatilho_preco:preco(raw.gatilho_preco),invalidacao_preco:preco(raw.invalidacao_preco)};
}

const GENERICOS_RX=/\b(?:volume (?:alto|elevado)|suporte importante|resist[êe]ncia forte|ativo esticado|empresa barata|d[ií]vida elevada|fundamento forte|risco elevado|tend[êe]ncia significativa)\b/gi;
const CERTEZA_RX=/\b(?:garantido|certeza absoluta|100%\s+de\s+chance|vai subir com certeza|vai cair com certeza)\b/gi;
const VAZAMENTO_RX=/\b(?:Yahoo Finance|Brapi|Finnhub|Twelve Data|OHLCV?|SHA-256|Gemini|Groq|Mistral|OpenRouter)\b/gi;

export function validarRespostaIAV1084(texto,fonte){
 const raw=typeof texto==='string'?texto.trim():'';
 if(!raw)return {ok:false,scoreQualidade:0,alertas:['Resposta vazia'],textoValidado:''};
 const alertas=[];
 let score=100;
 // 1. Conferência determinística de números contra os dados fornecidos
 const conferido=fonte?conferirNumerosV1048(raw,fonte):raw;
 const semLastro=(conferido.match(/\(nº não conferido\)/g)||[]).length;
 if(semLastro>0){alertas.push(semLastro+' número(s) sem lastro nos dados fornecidos');score-=Math.min(30,semLastro*8);}
 // 2. Adjetivos genéricos sem quantificação numérica na vizinhança (±70 caracteres)
 for(const m of raw.matchAll(GENERICOS_RX)){
  const trecho=raw.slice(Math.max(0,m.index-55),Math.min(raw.length,m.index+m[0].length+75));
  if(!/\d/.test(trecho)){alertas.push('Adjetivo sem quantificação: "'+m[0]+'"');score-=10;}
 }
 // 3. Afirmações categóricas / probabilidades inventadas
 CERTEZA_RX.lastIndex=0; // v1425: regex com /g guardava a posição entre chamadas e falhava na 2ª resposta
 if(CERTEZA_RX.test(raw)){alertas.push('Linguagem categórica indevida detectada');score-=20;}
 // 4. Critérios de confirmação ou invalidação em textos analíticos longos
 if(raw.length>=220&&!/(?:invalida[çc][ãa]o|invalida|perder|romper|fechamento|gatilho|stop)/i.test(raw)){
  alertas.push('Ausência de critério explícito de confirmação ou invalidação');score-=15;
 }
 // 5. Limpeza de vazamento de provedores/modelos internos
 let limpo=conferido.replace(VAZAMENTO_RX,(m)=>{alertas.push('Termo interno removido: '+m);score-=10;return 'base de dados';});
 return {ok:score>=60,scoreQualidade:Math.max(0,score),alertas,textoValidado:limpo};
}
