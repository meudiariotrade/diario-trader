/* Pesquisa: exportação PDF local, sem alterar os relatórios editoriais existentes. */
(function(w){'use strict'
/* v1061: o motor técnico só roda no Web Worker da aba Técnico. Sem ele na página, os 4 gráficos
   do Livermore saíam sem análise (sem Fibonacci, topos/fundos e Elliott). Carrega uma vez, sob demanda. */
let motorTecnico=null;
function garantirMotorTecnico(){
 if(w.DiarioTecnicoEngine)return Promise.resolve(true);
 if(!motorTecnico)motorTecnico=(w.DiarioChunks?.load?w.DiarioChunks.load('tecnico-engine.js'):new Promise((ok,no)=>{const el=document.createElement('script');el.src='tecnico-engine.js';el.onload=ok;el.onerror=no;document.head.appendChild(el)}))
  .then(()=>!!w.DiarioTecnicoEngine).catch(()=>{motorTecnico=null;return false});
 return motorTecnico;
}
async function hashSnapshot(input){
 if(!globalThis.crypto?.subtle)throw Error('SHA-256 indisponível: PDF sem rastreabilidade não é emitido');
 const stable=x=>Array.isArray(x)?'['+x.map(stable).join(',')+']':
  x&&typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+stable(x[k])).join(',')+'}':
  JSON.stringify(x===undefined?null:x);
 const bytes=new TextEncoder().encode(stable(input));
 const hash=await crypto.subtle.digest('SHA-256',bytes);
 return [...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
;
// Gráfico editorial de Pesquisa: usa exclusivamente os 90 candles já coletados pelo backend.
// Preços teóricos são referências horizontais condicionais, NUNCA candles futuros ou previsões certas.
function candlesConferidos(asset){
 const raw=asset?.candles;
 if((!asset?.ajustado&&asset?.base_preco!=='sem_proventos')||!/^https:\/\/query1\.finance\.yahoo\.com\/v8\/finance\/chart\//.test(String(asset?.fonte||''))||
  !Array.isArray(raw)||raw.length<289||!asset.as_of||!Number.isFinite(Date.parse(asset.as_of)))return null;
 const c=raw.map(z=>Array.isArray(z)&&z.length===6?z.map(Number):null);
 if(c.some((z,i)=>!z||z.some(x=>!Number.isFinite(x))||z[0]<=0||z[1]<=0||z[3]<=0||
   z[4]<=0||z[2]<Math.max(z[1],z[3],z[4])||z[3]>Math.min(z[1],z[4])||z[5]<0||
   (i>0&&z[0]<=c[i-1][0])))return null;
 if(new Date(c.at(-1)[0]*1000).toISOString()!==asset.as_of)return null;
 return c;
}
function pivotsConfirmados(rows){
 const piv=[];
 for(let i=2;i<rows.length-2;i++){
  const H=[i-2,i-1,i+1,i+2].every(j=>rows[i][2]>rows[j][2]);
  const L=[i-2,i-1,i+1,i+2].every(j=>rows[i][3]<rows[j][3]);
  for(const [ok,dir,value] of [[H,1,rows[i][2]],[L,-1,rows[i][3]]]){
   if(!ok)continue;
   const last=piv.at(-1);
   if(last?.dir===dir){
    if(dir===1?value>last.price:value<last.price)piv[piv.length-1]={i,dir,price:value};
   }else piv.push({i,dir,price:value});
  }
 }
 return piv;
}
function graficoPDF(asset,kind){
 const all=candlesConferidos(asset);if(!all)return null;
 const c=all.slice(-90),indicator=asset.estudo||{},tech=indicator.tech||{};
 const W=1320,H=720,L=78,R=150,T=78,B=65,bottom=kind==='trend'?470:H-B,below=500;
 const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
 const ctx=canvas.getContext('2d');if(!ctx)return null;
 const fg='#111827',muted='#64748B',grid='#E5E7EB',up='#089981',down='#F23645';
 const text=(z,x,y,size=17,color=fg,align='left')=>{
  ctx.fillStyle=color;ctx.textAlign=align;ctx.font=size+'px Arial';ctx.fillText(String(z),x,y);
 };
 const pos=z=>typeof z==='number'&&Number.isFinite(z)&&z>0;
 const fPrice=z=>Number(z).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:z<1?4:2});
 const title={trend:'TENDÊNCIA · MM20/50/200 E OBV',fibo:'FIBONACCING · PLANO CONDICIONAL',
  elliott:'ELLIOTT · ZIGZAG E PIVÔS OBSERVADOS'}[kind];
 if(!title)return null;
 const side=tech.perna?.direcao==='baixa'?'baixa':'alta';
 const anchors=tech.perna||{},high=Math.max(Number(anchors.de),Number(anchors.ate)),
  low=Math.min(Number(anchors.de),Number(anchors.ate));
 const fibValid=pos(high)&&pos(low)&&high>low&&['alta','baixa'].includes(anchors.direcao);
 const amplitude=fibValid?high-low:null;
 const retrace=f=>!fibValid?null:side==='alta'?high-amplitude*f:low+amplitude*f;
 const fibRetr=[0,.236,.382,.5,.618,.764,1].map(f=>({label:(f*100).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%',v:retrace(f)})).filter(p=>pos(p.v));
 const projection=tech.elliott||{};
 const extensions=[
  {label:'100%',v:projection.ext100},
  {label:'161,8%',v:projection.ext1618}
 ].filter(p=>pos(p.v));
 const trigger=tech.elliott?.gatilho,stop=tech.invalidacao?.v;
 const piv=pivotsConfirmados(c),confirmed=piv.slice(-6);
 const extra=kind==='fibo'?[...fibRetr,...extensions,{v:trigger},{v:stop}].map(z=>z.v).filter(pos):
  kind==='elliott'?[tech.invalidacao?.v].filter(pos):[];
 const values=c.flatMap(v=>[v[2],v[3]]).concat(extra);
 const pmin=Math.min(...values),pmax=Math.max(...values),pad=Math.max((pmax-pmin)*.06,pmax*.005,.00001);
 const lo=Math.max(.000001,pmin-pad),hi=pmax+pad;
 const y=v=>bottom-(v-lo)/(hi-lo)*(bottom-T),x=i=>L+(i+.5)*(W-R-L)/90;
 const line=(points,color,width=2,dash=[])=>{
  if(points.length<2)return;
  ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);
  for(let i=0;i<points.length;i++)i?ctx.lineTo(points[i][0],points[i][1]):ctx.moveTo(points[i][0],points[i][1]);
  ctx.stroke();ctx.setLineDash([]);
 };
 const labelLine=(value,label,color,dashed=true)=>{
  if(!pos(value))return;
  const py=y(value);line([[L,py],[W-R,py]],color,2,dashed?[7,6]:[]);
  text(label+' '+fPrice(value),W-R-8,Math.max(T+18,Math.min(bottom-8,py-6)),16,color,'right');
 };
 ctx.fillStyle='#FFFFFF';ctx.fillRect(0,0,W,H);
 text(String(asset.ticker).slice(0,12)+' · 1D · '+title,L,34,23);
 text('Último candle '+String(asset.as_of).slice(0,10),W-R,34,16,muted,'right');
 for(let i=0;i<=5;i++){
  const v=lo+(hi-lo)*i/5,yy=y(v);
  line([[L,yy],[W-R,yy]],grid,1,[]);
  text(fPrice(v),W-R+12,yy+5,16,muted);
 }
 line([[W-R,T],[W-R,bottom]],'#94A3B8',1);
 for(let i=0;i<c.length;i++){
  const z=c[i],color=z[4]>=z[1]?up:down,bw=Math.max(3,(W-R-L)/90*.54);
  ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=1.8;
  ctx.beginPath();ctx.moveTo(x(i),y(z[2]));ctx.lineTo(x(i),y(z[3]));ctx.stroke();
  ctx.fillRect(x(i)-bw/2,Math.min(y(z[1]),y(z[4])),bw,Math.max(2,Math.abs(y(z[1])-y(z[4]))));
 }
 if(kind==='trend'){
  for(const [n,col] of [[20,'#2563EB'],[50,'#EA580C'],[200,'#9333EA']]){
   const points=[];
   for(let i=all.length-90;i<all.length;i++){
    let sum=0;for(let j=i-n+1;j<=i;j++)sum+=all[j][4];
    points.push([x(i-(all.length-90)),y(sum/n)]);
   }
   line(points,col,3);text('MM'+n,L+(n===20?0:n===50?205:410),T-24,18,col);
  }
  const obv=[0];
  for(let i=1;i<all.length;i++)obv.push(obv.at(-1)+Math.sign(all[i][4]-all[i-1][4])*all[i][5]);
  const series=obv.slice(-90),min=Math.min(...series),max=Math.max(...series),scale=Math.max(1,max-min);
  const oy=v=>H-B-(v-min+scale*.1)/(scale*1.2)*(H-B-below);
  line([[L,below],[W-R,below]],grid,1);
  text('OBV · rompimento somente com último valor acima/abaixo do intervalo anterior',L,below+22,16,muted);
  const prior=series.slice(-21,-1),hiPrior=Math.max(...prior),loPrior=Math.min(...prior);
  line(series.map((v,i)=>[x(i),oy(v)]),'#475569',3);
  const level=side==='alta'?hiPrior:loPrior;
  const broken=side==='alta'?series.at(-1)>hiPrior:series.at(-1)<loPrior;
  line([[L,oy(level)],[W-R,oy(level)]],broken?up:down,2,[7,5]);
  text('OBV '+(broken?'ROMPIDO':'não confirmado'),W-R,below+22,16,broken?up:down,'right');
 }
 if(kind==='fibo'){
  if(fibValid){
   const z1=retrace(.5),z2=retrace(.618),yy=Math.min(y(z1),y(z2)),hh=Math.abs(y(z1)-y(z2));
   ctx.fillStyle='rgba(8,153,129,0.13)';ctx.fillRect(L,yy,W-R-L,hh);
   text('ZONA 50–61,8% · DEFESA CONDICIONAL',L+8,yy+20,16,up);
   for(const v of fibRetr)labelLine(v.v,v.label,'#64748B',false);
   for(const v of extensions)labelLine(v.v,'Exp '+v.label,'#089981',true);
   if(pos(trigger))labelLine(trigger,'Gatilho','#1D4ED8');
   if(pos(stop))labelLine(stop,'Stop / invalidação',down);
  }else text('Sem pivô confirmado: retrações e alvos não calculáveis',L,T+24,19,down);
 }
 if(kind==='elliott'){
  if(confirmed.length>=4){
   line(confirmed.map(v=>[x(v.i),y(v.price)]),'#1D4ED8',3);
   confirmed.forEach((v,i)=>{
    ctx.fillStyle='#1D4ED8';ctx.beginPath();ctx.arc(x(v.i),y(v.price),5,0,Math.PI*2);ctx.fill();
    text('P'+(i+1),x(v.i)+9,y(v.price)-9,18,'#1D4ED8');
   });
   if(pos(tech.invalidacao?.v))labelLine(tech.invalidacao.v,'Invalidação estrutural',down);
  }else text('Pivôs insuficientes para hipótese de ondas 1–5 / A–C',L,T+24,19,down);
 }
 for(const i of [0,30,60,89])
  text(new Date(c[i][0]*1000).toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'}),
   x(i),H-24,16,muted,'center');
 const safe=v=>pos(v)?fPrice(v):'não calculável';
 const explanation=kind==='trend'?
  'MM20/50/200 calculadas sobre '+all.length+' candles '+(asset.base_preco==='sem_proventos'?'sem ajuste por proventos':'ajustados')+'. OBV acumulado do volume real; rompimento é comparado com as 20 barras anteriores. O alinhamento das médias e a confirmação devem ser conferidos no relatório técnico.':
  kind==='fibo'?'Retrações ancoradas na perna documentada de '+safe(anchors.de)+' a '+safe(anchors.ate)+
   '. Gatilho '+safe(trigger)+'; stop '+safe(stop)+
   '; base da projeção C '+safe(projection.baseC)+'; extensões da Pesquisa: '+(extensions.map(v=>v.label+' em '+safe(v.v)).join(' · ')||'não calculáveis')+'.':
   'Pivôs ZigZag confirmados com duas barras à direita. A hipótese Elliott é experimental: '+
   String(tech.elliott?.fase||'sem identificação de onda')+
   '. Invalidação '+safe(tech.invalidacao?.v)+'. Rótulos P1…P6 são pivôs observados, não contagem certificada.';
 return {png:canvas.toDataURL('image/png'),explanation,title};
}
/* v1696: a abertura usa o preço do próprio relatório. Antes cada parte buscava o seu e o mesmo PDF saía com três preços. */
function precoDoRelatorio(job,tk){const r=job?.resultado||{},p=r.precos?.[tk],g=(r.graficos_pdf||[]).find(x=>x?.ticker===tk);const px=Number(p?.px??g?.referencias?.preco);return px>0?{px,em:p?.em||r.consultado_em||null,fonte:p?.fonte||''}:null}
function noPrecoDoRelatorio(row,q){
 if(!q||!row)return row;const base=Number(row.preco_referencia),f=base>0?q.px/base:1,x=(v,k)=>v==null||!Number.isFinite(Number(v))?v:Number(v)*k;
 return {...row,preco_referencia:q.px,preco_fixo:true,preco_em:q.em,preco_fonte:q.fonte||null,pl:x(row.pl,f),pvp:x(row.pvp,f),dividend_yield:x(row.dividend_yield,1/f),dy:x(row.dy,1/f),valor_mercado_brl:x(row.valor_mercado_brl,f),dist_mm200_pct:row.dist_mm200_pct==null?null:((1+Number(row.dist_mm200_pct)/100)*f-1)*100};
}
async function build(job){
 const r=job?.resultado;
 if(!r?.texto)throw Error('Não confirmado / Não calculável: pesquisa sem relatório.');
 const hash=await hashSnapshot({tipo:'pesquisa',formula:'pesquisa/relatorio v768',id:job.id||null,resultado:r});
 const load=f=>w.DiarioChunks?.load?w.DiarioChunks.load(f):new Promise((ok,no)=>{const el=document.createElement('script');el.src=f;el.onload=ok;el.onerror=no;document.head.appendChild(el)});
 if(!w.PDFLib)await load('pdf-lib.min.js');
 if(!w.fontkit)await load('fontkit.umd.min.js');
 if(!w.PDFLib||!w.fontkit)throw Error('Motor PDF indisponível.');
 const P=w.PDFLib,doc=await P.PDFDocument.create();doc.registerFontkit(w.fontkit);
 const font=async f=>{const resp=await fetch(f,{cache:'force-cache'});if(!resp.ok)throw Error('Fonte PDF indisponível');return doc.embedFont(new Uint8Array(await resp.arrayBuffer()),{subset:true})};
 const [normal,bold,serif]=await Promise.all([font('pdf-sans.ttf'),font('pdf-sans-bold.ttf'),font('pdf-serif-bold.ttf').catch(()=>null)]);
 const W=595.28,H=841.89,M=43,dark=P.rgb(.07,.09,.12),gold=P.rgb(.83,.63,.09),ink=P.rgb(.11,.14,.18);
 let page,y,pages=0;
 /* v1528: com o kit visual, o estudo sai no mesmo desenho do PDF comparativo (cabeçalho, seções, tabelas reais e rodapé numerado). */
 const K=w.DiarioPDFKit?.criar?.(doc,P,{sans:normal,bold,serif:serif||bold},{kicker:'PESQUISA  /  RELATÓRIO DE ESTUDO'})||null;
 const tksTit=(Array.isArray(job?.comando?.tickers)?job.comando.tickers:[]).map(String).filter(Boolean);
 let primeira=true;
 function add(){if(K){if(primeira){primeira=false;K.pagina('Relatório de estudo'+(tksTit.length?' — '+tksTit.join(' × '):''),'Pesquisa B3 & EUA · '+new Date().toLocaleDateString('pt-BR')+' · Estudo educacional, não recomendação de investimento')}else K.pagina();pages++;return}
  page=doc.addPage([W,H]);pages++;page.drawRectangle({x:0,y:H-75,width:W,height:75,color:dark});
  page.drawText('DIÁRIO DE TRADER / PESQUISA',{x:M,y:H-39,font:bold,size:12,color:gold});
  page.drawText('RELATÓRIO DE ESTUDO · ANÁLISES B3 & EUA',{x:M,y:H-55,font:normal,size:8,color:P.rgb(.86,.87,.9)});y=H-100;}
 function line(text,heading=false){
  if(K){if(heading)K.secao(String(text),3);else K.paragrafo(String(text));return}
  const face=heading?bold:normal,size=heading?11:9,step=heading?18:13;
  const draw=s=>{if(y<65)add();page.drawText(s.slice(0,250),{x:M,y,size,font:face,color:heading?gold:ink});y-=step};
  let wordLine='';
  for(const word of String(text).split(/\s+/)){const next=wordLine?wordLine+' '+word:word;
   if(face.widthOfTextAtSize(next,size)>W-2*M&&wordLine){draw(wordLine);wordLine=word}else wordLine=next}
  if(wordLine)draw(wordLine);else y-=6;
 }
 const tksComp=Array.isArray(job?.comando?.tickers)?job.comando.tickers:[];
 if(job?.comando?.modo==='COMPARE'&&tksComp.length===2&&w.DiarioScreenersRelatorio?.desenharAberturaComparativaNoDoc){
  try{
   const rowsComp=Array.isArray(job.comparativoRows)&&job.comparativoRows.length===2
    ?job.comparativoRows
    :tksComp.map(tk=>{
     const av=w.DiarioAnalisesPlus?.avaliarAtivo?.(tk);
     if(!av)return null;
     // v1652: av.raw já vem com o preço único (DiarioDados.preco via aplicaProfit) e P/L, P/VP, DY refeitos por ele;
     // sem preço do Research, o preço único do módulo central; o retrato só como última reserva. O PDF (screeners-relatorio)
     // aplica DiarioDados.multiplos com os mesmos LIMITES antes de imprimir.
     return noPrecoDoRelatorio({...(av.raw||{}),ticker:av.ticker||tk,empresa:av.empresa||tk,setor:av.setor||'',preco_referencia:av.preco??w.DiarioDados?.px?.(av.ticker||tk,'BR',av.raw?.preco_referencia)??av.raw?.preco_referencia,
      pontos_positivos:av.graham?.fatos||[],pontos_negativos:av.munger?.riscos||[],tecnico:av.livermore||null},precoDoRelatorio(job,av.ticker||tk));
    }).filter(Boolean);
   if(rowsComp.length===2){
    const mkComp=rowsComp.every(x=>/^[A-Z]{4}\d{1,2}$/.test(String(x.ticker||'')))?'BR':'US';
    await w.DiarioScreenersRelatorio.desenharAberturaComparativaNoDoc(doc,P,{sans:normal,bold,serif:serif||bold},mkComp,rowsComp,job.comparativoOpts||{});
   }
  }catch{}
 }
 const inicioKit=doc.getPageCount();
 add();
 const charts=Array.isArray(r.graficos_pdf)?r.graficos_pdf.slice(0,5):[];
 const fitEditorial=job.comando?.modo==='TECNICO'&&charts.some(chart=>chart.mapa);
 const readings=new Set(charts.flatMap(chart=>Object.values(chart.mapa?.leituras||{})));
 const options=[];
 const content=String(r.texto).replace(/<[^>]+>/g,'').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1')
  .replace(/^.*(?:_IA:|Referências do Cérebro usadas:|Leitura automática do código|A leitura da IA não foi validada)[^\n]*$/gim,'');
 const partes=content.split(/(?=^# Dados e cálculos$)/m);
 function writeReport(markdown){
  if(K){K.markdown(markdown);return}
  for(const text of markdown.split('\n').slice(0,3500)){
   const heading=/^#{1,4}\s/.test(text),plain=text.replace(/^#{1,4}\s*/,'').replace(/^[>*-]\s*/,'').replace(/\*\*|[_`]/g,'').replace(/\|/g,'   ');
   if(plain.trim())line(plain,heading);else y-=5;
  }
 }
 if(fitEditorial)writeReport(partes[0]);
 else writeReport(job.comando?.modo==='TECNICO'?sanitizarDetalhesTecnicosV1543(content):content);
 if(charts.length&&w.DiarioLivermoreGraficos?.renderAll)await garantirMotorTecnico();
 let chartCount=0;
 const bundlesV1543=[];
 for(const chart of charts){
  if(!candlesConferidos(chart))continue;
  if(w.DiarioLivermoreGraficos?.renderAll){
   const bundle=w.DiarioLivermoreGraficos.renderAll({ticker:chart.ticker||'ATIVO',candles:chart.candles,analysis:chart.mapa?.analysis,tf:'1d',theme:'light'});
   bundlesV1543.push({chart,bundle});
   const ordered=fitEditorial?[...bundle.charts].sort((a,b)=>Number(b.kind==='projection')-Number(a.kind==='projection')):bundle.charts;
   for(const ch of ordered){
    if(!ch.png)continue;
    const picture=await doc.embedPng(ch.png);
    if(!fitEditorial||chartCount||(K?K.y>212:y<630))add();
    chartCount++;
    line(String(chart.ticker||'')+' · '+ch.title,true);
    if(bundle.central?.ultimoCandle)line('Livermore · Diário · Última barra da série: '+bundle.central.ultimoCandle);
    const width=W-2*M,height=width*ch.height/ch.width;
    if(K)K.imagem(picture,width,height,'');
    else{page.drawImage(picture,{x:M,y:y-height-6,width,height});y-=height+26;}
    line(chart.mapa?.leituras?.[ch.kind]||ch.reading);
   }
  }else if(!chart.mapa){
   for(const kind of ['trend','fibo','elliott']){
    const visual=graficoPDF(chart,kind);if(!visual)continue;
    const picture=await doc.embedPng(visual.png);
    add();chartCount++;
    line(String(chart.ticker||'')+' · '+visual.title,true);
    const width=W-2*M,height=width*720/1320;
    if(K)K.imagem(picture,width,height,'');
    else{page.drawImage(picture,{x:M,y:y-height-6,width,height});y-=height+26;}
    line('LEITURA TÉCNICA',true);
    line(visual.explanation);
    if(chart.as_of)line('Última barra: '+String(chart.as_of));
   }
  }
 }
 if(fitEditorial){
  const detalhesRaw=(partes[1]||'').replace(/^### Contexto para estruturação com opções\n[\s\S]*?(?=^#{1,4} |^Data dos dados:|$(?![\s\S]))/gm,section=>{
   options.push(section.trim());return '';
  });
  const resumoLimpo=resumoTecnicoLivermoreV1543(bundlesV1543);
  if(resumoLimpo)writeReport(resumoLimpo);
  const detalhesLimpos=sanitizarDetalhesTecnicosV1543(detalhesRaw);
  const linhasRestantes=detalhesLimpos.split('\n').filter(text=>!readings.has(text.trim())).join('\n').trim();
  if(linhasRestantes&&!/^# Dados e cálculos\s*$/i.test(linhasRestantes))writeReport(linhasRestantes);
  if(options.length)writeReport(options.join('\n\n'));
 }
 if(!chartCount){add();line('GRÁFICOS NÃO DISPONÍVEIS PARA ESTE ESTUDO',true);
  line('Este estudo ainda não possui histórico diário suficiente para desenhar os gráficos técnicos.');
 }
 if(w.DiarioFiboVisual?.appendPDF)await w.DiarioFiboVisual.appendPDF({doc,P,tickers:job?.comando?.tickers||[]});
 if(K)K.rodapes(inicioKit);
 else for(const pg of doc.getPages()){
  pg.drawText('Diário de Trader',{x:M,y:24,font:normal,size:6.5,color:P.rgb(.38,.42,.46)});
 }
  doc.setTitle('Pesquisa B3 e EUA — Diário de Trader');doc.setAuthor('Diário de Trader');
 return {blob:new Blob([await doc.save()],{type:'application/pdf'}),name:'Pesquisa-'+String(job.id||'analise').slice(0,8)+'.pdf',pages:doc.getPageCount()};
}

function DOSSIE_18_CAPITULOS(tipo='acao_br'){
 const t=String(tipo||'acao_br').toLowerCase();
 const macro=t==='acao_us'?'Ciclo Macro EUA (Fed, Treasuries e Dólar)':t==='cripto'?'Ciclo de Liquidez Global e Adoção':'Ciclo Macro Brasil (Selic, Curva DI e Câmbio)';
 const qualidade=t==='fii'?'Qualidade do Portfólio Imobiliário (Vacância, WAULT e Inquilinos)':t==='etf'?'Composição do Índice, Concentração e Tracking':t==='cripto'?'Tokenomics, Oferta e Segurança da Rede':'Qualidade Operacional, Margens e ROIC';
 const balanco=t==='fii'?'Estrutura de Alavancagem, CRI/LTV e Caixa':t==='etf'?'Taxa de Administração, Liquidez e Eficiência Fiscal':t==='cripto'?'Atividade On-Chain e Liquidez de Mercado':'Balanço, Liquidez, Dívida e Conversão em Caixa';
 const val=t==='fii'?'Valuation Imobiliário (P/VP, Spread sobre NTN-B e Cap Rate)':t==='etf'?'Custo-Benefício, Correlação e Papel na Carteira':t==='cripto'?'Métricas Relativas de Valor e Assimetria':'Valuation Condicional e Margem de Segurança (Graham)';
 const proventos=t==='fii'?'Distribuição Recorrente vs. Não Recorrente':t==='acao_us'?'Retorno ao Acionista (Recompras, FCF e Dividendos)':t==='etf'?'Política de Acumulação / Distribuição':'Dividendos, Payout e Sustentabilidade';
 return [
  '01 · Resumo Executivo e Veredito Condicional',
  '02 · Modelo de Negócio e Fontes de Receita',
  '03 · Vantagens Competitivas e Barreiras (Helmer)',
  '04 · '+macro+' (Schwartz e Dalio)',
  '05 · '+qualidade,
  '06 · '+balanco,
  '07 · '+val,
  '08 · '+proventos,
  '09 · Governança, Alocação de Capital e Catalisadores',
  '10 · Crítica de Inversão e Riscos Materiais (Munger)',
  '11 · Gráfico 01 · Tendência, Médias e OBV (Livermore)',
  '12 · Gráfico 02 · Retração de Fibonacci (Livermore)',
  '13 · Gráfico 03 · Projeção de Fibonacci (Livermore)',
  '14 · Gráfico 04 · Topos, Fundos, Dow, Elliott e Polaridade',
  '15 · Mapa de Confluências e Cenários Condicionais',
  '16 · Debate do Conselho (Convergências e Divergências)',
  '17 · Papel na Carteira e Gestão de Risco (Markowitz)',
  '18 · Condições de Confirmação, Invalidação e Acompanhamento'
 ];
}

async function createEditorialDoc(){
 const load=f=>w.DiarioChunks?.load?w.DiarioChunks.load(f):new Promise((ok,no)=>{const el=document.createElement('script');el.src=f;el.onload=ok;el.onerror=()=>no(Error(f+' indisponível'));document.head.appendChild(el)});
 if(!w.PDFLib)await load('pdf-lib.min.js');
 if(!w.fontkit)await load('fontkit.umd.min.js');
 if(!w.PDFLib||!w.fontkit)throw Error('Motor PDF indisponível.');
 const P=w.PDFLib,doc=await P.PDFDocument.create();doc.registerFontkit(w.fontkit);
 const font=async f=>{const resp=await fetch(f,{cache:'force-cache'});if(!resp.ok)throw Error('Fonte PDF indisponível');return doc.embedFont(new Uint8Array(await resp.arrayBuffer()),{subset:true})};
 const [normal,bold,serif]=await Promise.all([font('pdf-sans.ttf'),font('pdf-sans-bold.ttf'),font('pdf-serif-bold.ttf')]);
 return {P,doc,normal,bold,serif};
}

async function buildGraham(ativo,opts={}){
 const tk=String(ativo?.ticker||opts.ticker||'ATIVO').toUpperCase();
 const {P,doc,normal,bold,serif}=await createEditorialDoc();
 const W=595.28,H=841.89,M=43,dark=P.rgb(.067,.078,.106),gold=P.rgb(.83,.63,.09),ink=P.rgb(.09,.10,.13),muted=P.rgb(.39,.44,.50),paper=P.rgb(1,1,1);
 let page,y,pageNo=0;
 function newPage(title,sub,cover=false){
  page=doc.addPage([W,H]);pageNo++;
  page.drawRectangle({x:0,y:H-(cover?195:66),width:W,height:cover?195:66,color:dark});
  page.drawText('DIÁRIO DE TRADER',{x:M,y:H-26,font:bold,size:9,color:gold});
  page.drawText('GRAHAM · FUNDAMENTALISTA',{x:W-M-135,y:H-26,font:normal,size:8,color:paper});
  page.drawRectangle({x:M,y:H-(cover?184:63),width:56,height:2,color:gold});
  if(cover){
   page.drawText(tk,{x:M,y:H-98,font:serif,size:30,color:paper});
   page.drawText(title,{x:M,y:H-128,font:bold,size:13,color:gold});
   page.drawText(sub,{x:M,y:H-150,font:normal,size:9.5,color:paper});
   y=H-225;
  }else{
   page.drawText(title,{x:M,y:H-94,font:serif,size:15,color:ink});
   y=H-120;
  }
 }
 function para(txt,isHead=false){
  const f=isHead?bold:normal,sz=isHead?10:9.5,step=isHead?17:14;
  const words=String(txt||'Sem dado confirmado para esta seção.').replace(/\s+/g,' ').trim().split(' ');
  let line='';
  for(const wd of words){
   const nxt=line?line+' '+wd:wd;
   if(f.widthOfTextAtSize(nxt,sz)>W-2*M&&line){
    if(y<68)newPage('Graham · '+tk,'');
    page.drawText(line,{x:M,y,font:f,size:sz,color:isHead?gold:ink});y-=step;line=wd;
   }else line=nxt;
  }
  if(line){if(y<68)newPage('Graham · '+tk,'');page.drawText(line,{x:M,y,font:f,size:sz,color:isHead?gold:ink});y-=step}
  y-=isHead?2:8;
 }
 const secs=Array.isArray(ativo?.secoes)&&ativo.secoes.length?ativo.secoes:[
  ['TESE E VEREDITO CONDICIONAL',ativo?.resumo||'Tese fundamentalista condicional baseada nos demonstrativos e indicadores disponíveis.'],
  ['QUALIDADE, MARGENS E ROIC',ativo?.qualidade||'Avaliação de retorno sobre capital, margens operacionais e consistência de geração de caixa.'],
  ['BALANÇO, CAIXA E DÍVIDA',ativo?.balanco||'Estrutura de capital, liquidez e perfil de vencimentos da dívida.'],
  ['VALUATION E MARGEM DE SEGURANÇA',ativo?.valuation||'Comparação entre preço de mercado, múltiplos históricos e métodos intrínsecos quando os insumos são válidos.'],
  ['RISCOS E CONDIÇÃO DE INVALIDAÇÃO',ativo?.invalidacao||'Fatores que derrubam a tese e gatilhos objetivos para reavaliação.']
 ];
 /* v1528: mesmo desenho do PDF comparativo (cabeçalho, seções, tabelas reais, rodapé numerado). */
 const K=w.DiarioPDFKit?.criar?.(doc,P,{sans:normal,bold,serif:serif||bold},{kicker:'GRAHAM  /  FUNDAMENTALISTA',rodape:'Diário de Trader  •  Graham  •  '+tk})||null;
 if(K){
  K.pagina(tk+' — Relatório Fundamentalista · Margem de Segurança','Gerado em '+new Date().toLocaleDateString('pt-BR')+' · Estudo educacional, não recomendação de investimento');
  for(const [h,body] of secs){
   K.secao(String(h),2);
   const t=String(body||'Sem dado confirmado para esta seção.');
   if(/\n|\|/.test(t))K.markdown(t,{nivelBase:2});else K.paragrafo(t);
  }
  K.rodapes(0);
  doc.setTitle('Graham Fundamentalista '+tk+' · Diário de Trader');doc.setAuthor('Diário de Trader');
  return {blob:new Blob([await doc.save()],{type:'application/pdf'}),name:'Graham-Fundamentalista-'+tk+'-'+new Date().toISOString().slice(0,10)+'.pdf',pages:doc.getPageCount()};
 }
 newPage('Relatório Fundamentalista · Margem de Segurança','Gerado em '+new Date().toLocaleDateString('pt-BR'),true);
 for(const [h,body] of secs){para(h,true);para(body,false)}
 for(let i=0;i<doc.getPageCount();i++){
  const pg=doc.getPages()[i];
  pg.drawText('Diário de Trader · Graham · '+tk,{x:M,y:24,font:normal,size:7,color:muted});
  pg.drawText(String(i+1).padStart(2,'0'),{x:W-M-12,y:24,font:normal,size:7.5,color:muted});
 }
 doc.setTitle('Graham Fundamentalista '+tk+' · Diário de Trader');doc.setAuthor('Diário de Trader');
 return {blob:new Blob([await doc.save()],{type:'application/pdf'}),name:'Graham-Fundamentalista-'+tk+'-'+new Date().toISOString().slice(0,10)+'.pdf',pages:doc.getPageCount()};
}

async function buildDossie18(ativo,opts={}){
 const tk=String(ativo?.ticker||opts.ticker||'ATIVO').toUpperCase();
 const tipo=opts.tipo||ativo?.tipo||'acao_br';
 const capitulos=DOSSIE_18_CAPITULOS(tipo);
 const {P,doc,normal,bold,serif}=await createEditorialDoc();
 const W=595.28,H=841.89,M=43,dark=P.rgb(.067,.078,.106),gold=P.rgb(.83,.63,.09),ink=P.rgb(.09,.10,.13),muted=P.rgb(.39,.44,.50),paper=P.rgb(1,1,1);
 let page,y;
 function newPage(title,sub,cover=false){
  page=doc.addPage([W,H]);
  page.drawRectangle({x:0,y:H-(cover?205:66),width:W,height:cover?205:66,color:dark});
  page.drawText('DIÁRIO DE TRADER',{x:M,y:H-26,font:bold,size:9,color:gold});
  page.drawText('DOSSIÊ COMPLETO · 18 CAPÍTULOS',{x:W-M-165,y:H-26,font:normal,size:8,color:paper});
  page.drawRectangle({x:M,y:H-(cover?194:63),width:56,height:2,color:gold});
  if(cover){
   page.drawText(tk,{x:M,y:H-98,font:serif,size:30,color:paper});
   page.drawText(title,{x:M,y:H-128,font:bold,size:13,color:gold});
   page.drawText(sub,{x:M,y:H-150,font:normal,size:9.5,color:paper});
   y=H-235;
  }else{
   page.drawText(title,{x:M,y:H-92,font:serif,size:14.5,color:ink});
   y=H-118;
  }
 }
 function para(txt,isHead=false){
  const f=isHead?bold:normal,sz=isHead?9.5:9,step=isHead?16:13.5;
  const words=String(txt||'').replace(/\s+/g,' ').trim().split(' ');
  let line='';
  for(const wd of words){
   const nxt=line?line+' '+wd:wd;
   if(f.widthOfTextAtSize(nxt,sz)>W-2*M&&line){
    if(y<65)newPage('Dossiê Completo · '+tk,'');
    page.drawText(line,{x:M,y,font:f,size:sz,color:isHead?gold:ink});y-=step;line=wd;
   }else line=nxt;
  }
  if(line){if(y<65)newPage('Dossiê Completo · '+tk,'');page.drawText(line,{x:M,y,font:f,size:sz,color:isHead?gold:ink});y-=step}
  y-=isHead?2:7;
 }
 /* v1528: mesmo desenho do PDF comparativo (cabeçalho, seções, tabelas reais, rodapé numerado). */
 const K=w.DiarioPDFKit?.criar?.(doc,P,{sans:normal,bold,serif:serif||bold},{kicker:'DOSSIÊ COMPLETO  /  18 CAPÍTULOS',rodape:'Diário de Trader  •  Dossiê Completo  •  '+tk})||null;
 if(K){
  const textos=ativo?.capitulos||{};
  if(!ativo?.tecnico?.valid&&Array.isArray(ativo?.candles)&&ativo.candles.length>=20)await garantirMotorTecnico();
  const livBundle=w.DiarioLivermoreGraficos?.renderAll&&Array.isArray(ativo?.candles)&&ativo.candles.length>=20
   ?w.DiarioLivermoreGraficos.renderAll({ticker:tk,analysis:ativo.tecnico,candles:ativo.candles,tf:opts.tf||'1d',theme:'light'}):null;
  const texto=t=>{const v=String(t||'');if(/\n|\|/.test(v))K.markdown(v,{nivelBase:2});else K.paragrafo(v)};
  K.pagina(tk+' — Dossiê Completo Integrado · Áurea, Livermore e Conselho','Classe: '+tipo.toUpperCase()+' · Gerado em '+new Date().toLocaleDateString('pt-BR')+' · Estudo educacional, não recomendação de investimento');
  K.secao('Sumário dos 18 capítulos',2);
  K.tabela(['Cap.','Capítulo'],capitulos.map(c=>{const m=/^(\d+)\s*·\s*(.*)$/.exec(c);return m?[m[1],m[2]]:['',c]}),{larg:[1,12]});
  K.pagina('Fundamentos, Macro e Crítica · '+tk,'Capítulos 01 a 10');
  for(let i=0;i<10;i++){
   K.secao(capitulos[i],2);
   texto(textos[i+1]||textos[String(i+1)]||'Leitura estruturada conforme evidências disponíveis para '+tk+' nesta revisão.');
  }
  for(let g=0;g<4;g++){
   const ch=livBundle?.charts?.[g]||null;
   K.pagina(capitulos[10+g],ch?.subtitle||'Análise gráfica condicional');
   if(ch?.png){
    const pic=await doc.embedPng(ch.png);
    const wChart=K.CW,hChart=wChart*ch.height/ch.width;
    K.imagem(pic,wChart,hChart,'');
   }
   K.secao('Leitura técnica',2);
   texto(ch?.reading||textos[11+g]||'Histórico insuficiente para plotagem completa deste gráfico.');
  }
  K.pagina('Síntese Operacional, Conselho e Risco · '+tk,'Capítulos 15 a 18');
  K.secao(capitulos[14],2);
  texto(livBundle?.synthesis?.fechamento||textos[15]||'Confluências e cenários condicionais Comprador, Neutro e Vendedor.');
  K.secao(capitulos[15],2);
  texto(textos[16]||ativo?.debate||'Convergências e divergências materiais entre as lentes do Conselho, com réplica específica.');
  K.secao(capitulos[16],2);
  texto(textos[17]||'Adequação de peso, correlação e proteção de capital conforme perfil de risco.');
  K.secao(capitulos[17],2);
  texto(textos[18]||'Condições objetivas de confirmação por fechamento, invalidação estrutural e agenda de acompanhamento.');
  K.rodapes(0);
  doc.setTitle('Dossiê Completo '+tk+' · Diário de Trader');doc.setAuthor('Diário de Trader');
  return {blob:new Blob([await doc.save()],{type:'application/pdf'}),name:'Dossie-Completo-18Cap-'+tk+'-'+new Date().toISOString().slice(0,10)+'.pdf',pages:doc.getPageCount(),capitulos};
 }
 newPage('Dossiê Completo Integrado · Áurea, Livermore e Conselho','Classe: '+tipo.toUpperCase()+' · Gerado em '+new Date().toLocaleDateString('pt-BR'),true);
 para('SUMÁRIO DOS 18 CAPÍTULOS',true);
 for(const cap of capitulos)para(cap,false);

 const textos=ativo?.capitulos||{};
 if(!ativo?.tecnico?.valid&&Array.isArray(ativo?.candles)&&ativo.candles.length>=20)await garantirMotorTecnico();
 const livBundle=w.DiarioLivermoreGraficos?.renderAll&&Array.isArray(ativo?.candles)&&ativo.candles.length>=20
  ?w.DiarioLivermoreGraficos.renderAll({ticker:tk,analysis:ativo.tecnico,candles:ativo.candles,tf:opts.tf||'1d',theme:'light'}):null;

 newPage('Fundamentos, Macro e Crítica · '+tk,'Capítulos 01 a 10');
 for(let i=0;i<10;i++){
  para(capitulos[i],true);
  para(textos[i+1]||textos[String(i+1)]||'Leitura estruturada conforme evidências disponíveis para '+tk+' nesta revisão.',false);
 }

 // Capítulos 11 a 14: 1 página exclusiva por gráfico oficial do Livermore
 for(let g=0;g<4;g++){
  const ch=livBundle?.charts?.[g]||null;
  newPage(capitulos[10+g],ch?.subtitle||'Análise gráfica condicional');
  if(ch?.png){
   const pic=await doc.embedPng(ch.png);
   const wChart=W-2*M,hChart=wChart*ch.height/ch.width;
   page.drawImage(pic,{x:M,y:y-hChart,width:wChart,height:hChart});
   y-=hChart+22;
  }
  para('LEITURA TÉCNICA',true);
  para(ch?.reading||textos[11+g]||'Histórico insuficiente para plotagem completa deste gráfico.',false);
 }

 newPage('Síntese Operacional, Conselho e Risco · '+tk,'Capítulos 15 a 18');
 para(capitulos[14],true);
 para(livBundle?.synthesis?.fechamento||textos[15]||'Confluências e cenários condicionais Comprador, Neutro e Vendedor.',false);
 para(capitulos[15],true);
 para(textos[16]||ativo?.debate||'Convergências e divergências materiais entre as lentes do Conselho, com réplica específica.',false);
 para(capitulos[16],true);
 para(textos[17]||'Adequação de peso, correlação e proteção de capital conforme perfil de risco.',false);
 para(capitulos[17],true);
 para(textos[18]||'Condições objetivas de confirmação por fechamento, invalidação estrutural e agenda de acompanhamento.',false);

 for(let i=0;i<doc.getPageCount();i++){
  const pg=doc.getPages()[i];
  pg.drawText('Diário de Trader · Dossiê Completo · '+tk,{x:M,y:24,font:normal,size:7,color:muted});
  pg.drawText(String(i+1).padStart(2,'0'),{x:W-M-12,y:24,font:normal,size:7.5,color:muted});
 }
 doc.setTitle('Dossiê Completo '+tk+' · Diário de Trader');doc.setAuthor('Diário de Trader');
 return {blob:new Blob([await doc.save()],{type:'application/pdf'}),name:'Dossie-Completo-18Cap-'+tk+'-'+new Date().toISOString().slice(0,10)+'.pdf',pages:doc.getPageCount(),capitulos};
}

async function share(job,ticket=null){
 try{return await w.DiarioPDFiOS.deliver(await build(job),'Pesquisa B3 e EUA — Diário de Trader',ticket)}
 catch(e){ticket?.close?.();throw e}
}
async function shareGraham(ativo,opts={},ticket=null){
 try{return await w.DiarioPDFiOS.deliver(await buildGraham(ativo,opts),'Graham Fundamentalista — Diário de Trader',ticket)}
 catch(e){ticket?.close?.();throw e}
}
async function shareDossie18(ativo,opts={},ticket=null){
 try{return await w.DiarioPDFiOS.deliver(await buildDossie18(ativo,opts),'Dossiê Completo 18 Capítulos — Diário de Trader',ticket)}
 catch(e){ticket?.close?.();throw e}
}
function sanitizarDetalhesTecnicosV1543(markdown){
 return String(markdown||'')
  .replace(/^#{2,4}\s*(?:Indicadores\s*\(motor central\)|Fibonacci rotulado|Fibonacci do motor central[^\n]*|Confer[eê]ncia entre m[oó]dulos)\s*\n[\s\S]*?(?=^#{1,4}\s|^Data dos dados:|$(?![\s\S]))/gim,'')
  .replace(/^.*(?:_Assinatura da s[eé]rie:|https?:\/\/query[12]\.finance\.yahoo\.com\/\S+|\{"A"\s*:\s*[\d.-]+\s*,\s*"B"\s*:\s*[\d.-]+\}).*$/gim,'')
  .replace(/\n{3,}/g,'\n\n')
  .trim();
}
function resumoTecnicoLivermoreV1543(bundles){
 if(!Array.isArray(bundles)||!bundles.length)return '';
 const num=(v,d=2)=>Number.isFinite(Number(v))?Number(v).toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d}):null;
 const dt=(t)=>{if(!t)return '';const ms=Number(t)<1e11?Number(t)*1000:Number(t);if(!Number.isFinite(ms))return String(t);const d=new Date(ms);return Number.isFinite(d.getTime())?d.toLocaleDateString('pt-BR'):'';};
 const out=[];
 for(const item of bundles){
  const tk=String(item?.chart?.ticker||item?.bundle?.ticker||'ATIVO').toUpperCase();
  const isUS=/^[A-Z]{1,5}(?:\.[A-Z])?$/.test(tk)&&!/\d/.test(tk);
  const moeda=isUS?'US$ ':'R$ ';
  const px=(v)=>Number.isFinite(Number(v))&&Number(v)>0?moeda+num(v,2):'n/d';
  const an=item?.bundle?.analysis||item?.chart?.mapa?.analysis||{};
  const met=an.metrics||{},dow=an.structure?.dow||{},ic=an.structure?.impulseCorrection||{},syn=item?.bundle?.synthesis||{};
  const close=Number(an.price)||Number(syn.price)||Number(item?.bundle?.central?.preco)||null;
  const ult=item?.bundle?.central?.ultimoCandle||item?.chart?.mapa?.ultimoCandle||item?.chart?.as_of||'';
  const rows=[];
  if(Number.isFinite(close)&&close>0)rows.push(['Fechamento (diário)',px(close)+(ult?' · '+ult:'')]);
  const mm=[];
  if(Number.isFinite(met.sma20)&&met.sma20>0)mm.push('MM20 '+px(met.sma20));
  if(Number.isFinite(met.sma50)&&met.sma50>0)mm.push('MM50 '+px(met.sma50));
  if(Number.isFinite(met.sma200)&&met.sma200>0)mm.push('MM200 '+px(met.sma200));
  if(mm.length){
   const pos20=Number.isFinite(close)&&Number.isFinite(met.sma20)?(close>=met.sma20?'preço acima da MM20':'preço abaixo da MM20'):'';
   rows.push(['Médias diárias',mm.join(' · ')+(pos20?' ('+pos20+')':'')]);
  }
  const mmw=[];
  if(Number.isFinite(met.sma10w)&&met.sma10w>0)mmw.push('MM10s '+px(met.sma10w));
  if(Number.isFinite(met.sma40w)&&met.sma40w>0)mmw.push('MM40s '+px(met.sma40w));
  if(mmw.length)rows.push(['Médias semanais',mmw.join(' · ')]);
  const fase=ic.phase==='retomada'?'retomada confirmada':ic.phase==='impulso'?'impulso':ic.phase==='correcao'?'correção':'em definição';
  if(dow.primaryTrend)rows.push(['Tendência (Dow)',String(dow.primaryTrend)+' · estrutura em '+fase]);
  if(Number.isFinite(met.rsi14)){
   const r=Number(met.rsi14);
   const rLbl=r>=70?'sobrecomprado':r<=30?'sobrevendido':r>=55?'força compradora':r<=45?'pressão vendedora':'neutro';
   rows.push(['IFR 14 (Wilder)',num(r,1)+' · '+rLbl]);
  }
  if(Number.isFinite(met.atr14)&&met.atr14>0){
   const pctAtr=Number.isFinite(close)&&close>0?' ('+num(met.atr14/close*100,2)+'% do preço)':'';
   rows.push(['Volatilidade (ATR 14)',px(met.atr14)+pctAtr]);
  }
  const rvol=Number.isFinite(syn.rvol)?syn.rvol:Number.isFinite(met.rvol)?met.rvol:null;
  if(Number.isFinite(rvol)&&rvol>0){
   const rvLbl=rvol>=1.3?'volume forte (acima da média)':rvol<0.85?'volume fraco (abaixo da média)':'volume na média';
   rows.push(['Volume relativo (RVOL 20p)',num(rvol,2)+'x · '+rvLbl]);
  }
  if(syn.obvResumo)rows.push(['Fluxo / OBV',syn.obvResumo]);
  if(syn.polaridade&&Number.isFinite(syn.polaridade.price))rows.push(['Polaridade',String(syn.polaridade.kind||'Nível de polaridade')+' em '+px(syn.polaridade.price)]);
  if(syn.cenarios?.comprador)rows.push(['Cenário comprador','Gatilho: '+syn.cenarios.comprador.gatilho+' | Alvo: '+syn.cenarios.comprador.alvo+' | Invalidação: '+syn.cenarios.comprador.invalidacao]);
  if(syn.cenarios?.vendedor)rows.push(['Cenário vendedor','Gatilho: '+syn.cenarios.vendedor.gatilho+' | Alvo: '+syn.cenarios.vendedor.alvo+' | Invalidação: '+syn.cenarios.vendedor.invalidacao]);
  if(rows.length){
   out.push('### Painel Técnico Objetivo — '+tk+'\n\n| Indicador | Leitura técnica |\n|---|---|\n'+rows.map(([k,v])=>'| '+k+' | '+String(v).replace(/\|/g,'/')+' |').join('\n'));
  }
  const fib=an.fib||{},ret=fib.structuralRetracement||fib.retracement,proj=fib.projection;
  const fibRows=[];
  if(ret?.levels?.length){
   for(const n of ret.levels)if(Number.isFinite(n?.price)&&n.ratio>0&&n.ratio<1)fibRows.push(['Retração',n.label||num(n.ratio*100,1)+'%',px(n.price)]);
  }
  if(proj?.ready&&proj?.levels?.length){
   for(const n of proj.levels)if(Number.isFinite(n?.price))fibRows.push(['Projeção',n.label||num(n.ratio*100,1)+'%',px(n.price)]);
  }
  if(fibRows.length){
   const anc=[];
   if(ret?.anchors?.A)anc.push('A '+px(ret.anchors.A.price)+(dt(ret.anchors.A.time)?' ('+dt(ret.anchors.A.time)+')':''));
   if(ret?.anchors?.B)anc.push('B '+px(ret.anchors.B.price)+(dt(ret.anchors.B.time)?' ('+dt(ret.anchors.B.time)+')':''));
   const cAnc=proj?.anchors?.C||ret?.anchors?.C;
   if(cAnc)anc.push('C '+px(cAnc.price)+(dt(cAnc.time)?' ('+dt(cAnc.time)+')':''));
   out.push('### Níveis de Fibonacci (Leitura dos Gráficos — '+tk+')\n\n'+(anc.length?'Âncoras do gráfico diário: '+anc.join(' · ')+'.\n\n':'')+'| Tipo | Nível | Preço |\n|---|---|---|\n'+fibRows.map(r=>'| '+r.join(' | ')+' |').join('\n'));
  }
 }
 return out.join('\n\n');
}
w.DiarioPesquisaPDF={build,share,DOSSIE_18_CAPITULOS,buildGraham,shareGraham,buildDossie18,shareDossie18,sanitizarDetalhesTecnicosV1543,resumoTecnicoLivermoreV1543};
})(window);
