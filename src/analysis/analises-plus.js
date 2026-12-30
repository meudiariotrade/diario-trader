/* v873/v874 — Análises+: Rankings completos, Radar & Distorções, Página do ativo e Teses.
 * Layout inspirado em telas de stock picking, na identidade escura do Diário (CLAUDE.md).
 * Tudo calculado no aparelho a partir do snapshot público do Screener (Cloudflare/IndexedDB).
 * Sem Supabase, sem polling: séries só sob ação do usuário ou 1x por entrada (cache 12 h). */
;(function(w,d){'use strict';
const E=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const N=x=>x==null||x===''?null:Number.isFinite(Number(x))?Number(x):null;
const fmt=(n,dg=2)=>n==null||!Number.isFinite(Number(n))?'—':Number(n).toLocaleString('pt-BR',{minimumFractionDigits:dg,maximumFractionDigits:dg});
const pct=(n,dg=1)=>n==null?'—':fmt(n,dg)+'%';
// v1475: setores do screener vêm em inglês (classificação do TradingView); a tela mostra em português.
const SETOR_PT={'Finance':'Financeiro','Energy Minerals':'Petróleo e gás','Non-Energy Minerals':'Mineração e siderurgia','Utilities':'Energia e saneamento','Retail Trade':'Varejo','Consumer Non-Durables':'Consumo básico','Consumer Durables':'Bens duráveis','Consumer Services':'Serviços ao consumidor','Process Industries':'Indústria de base','Producer Manufacturing':'Bens de capital','Transportation':'Transporte e logística','Technology Services':'Tecnologia','Electronic Technology':'Tecnologia (hardware)','Health Services':'Saúde','Health Technology':'Saúde (farma)','Communications':'Telecom','Industrial Services':'Serviços industriais','Commercial Services':'Serviços','Distribution Services':'Distribuição','Miscellaneous':'Outros','Government':'Governo'};
const setorPT=s=>SETOR_PT[s]||s;
/* v1805: o TradingView põe construtora, locadora e holding em "Finance" (CYRE3 saía "Financeiro"). Na linha do ativo, o setor
 * da CVM decide o nome; o agrupamento por setor (médias, pares, rotação) continua o do TradingView. */
const SETOR_CVM_PT=[[/Constr/i,'Construção e imóveis'],[/Transporte|Log[ií]stica/i,'Transporte e logística'],[/Com[ée]rcio/i,'Comércio e shoppings'],[/Extra[çc][ãa]o Mineral/i,'Mineração e siderurgia']];
const setorRow=r=>{const s=r?.setor;if(s==='Finance'&&r?.setorCvm&&!/Banco|Segurad|Intermedia[çc][ãa]o Financeira|Bolsa/i.test(r.setorCvm)){const m=SETOR_CVM_PT.find(([re])=>re.test(r.setorCvm));if(m)return m[1]}return setorPT(s)};
/* v1805: nome curto em português. A coleta traz o nome do TradingView ("Itausa SA Non-Cum Perp Pfd Registered Shs"): vale o nome
 * da lista de ativos do app (TraderAssetIdentity: "Itaúsa"); sem ele, sai a classe da ação e o "SA" do fim. */
function nomeEmpresa(tk,nome){
 try{const id=w.TraderAssetIdentity?.resolve?.(tk);if(id?.name&&id.group==='acao'&&id.market==='BR')return id.name}catch{}
 const raiz=String(tk||'').replace(/\d+[A-Z]?$/,'');
 let n=String(nome||'').trim().replace(/(S\.A\.)(?=[A-Z])/,'$1 ').replace(/\s+(?:\d+(?:[.,]\d+)?\s*%\s+)?(?:Conv\s+)?(?:Non-Cum\b|Cum\b|Perp\b|Pfd\b|Pref\b|Ord\b|Units?\b|Registered\b|Shs\b|Class\s+[A-Z]\b|Series\s+[A-Z]\b|-144A-).*$/i,'').trim();
 if(raiz&&n.split(/\s+/).length>1)n=n.replace(new RegExp('\\s+'+raiz+'$','i'),'');
 n=n.replace(/\s+S\.?A\.?\s+[A-Z]{2,5}$/,'');
 n=n.replace(/[\s,-]+(?:S\.?A\.?|S\/A)$/i,'').trim();
 return n||String(nome||'');
}
const sinal=(n,dg=1)=>n==null?'—':(n>0?'+':'')+fmt(n,dg)+'%';
const sinalN=(n,dg=1)=>n==null?'—':(n>0?'+':n<0?'−':'')+fmt(Math.abs(n),dg);
const brl=n=>n==null?'—':'R$ '+fmt(n,2);
const cmp=n=>n==null?'—':new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL',notation:'compact',maximumFractionDigits:2}).format(n);
const cor=n=>n==null?'':n>=0?'ap-g':'ap-r';
const logo=tk=>w.DiarioLogos?.html?.(tk,20)||'';
const ls={get(k,f){try{return JSON.parse(localStorage.getItem(k))??f}catch{return f}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};
const K_EXTRA='ap874-extra',URL_EXTRA='https://diario-trader.lucianosilva43567.workers.dev/v1/analises-plus',K_COLS='ap874-colunas',K_MODE='ap881-colmode',K_ROT='ap873-rotacao',K_TESES='diario-teses-v873',K_FILT='ap873-filtros',K_FIIS='ap896-fiis',URL_FIIS='https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/fiis';

/* ---------- estado ---------- */
const st={tab:'rankpro',rankTipo:'acoes',rows:null,loading:false,erro:'',ref:null,tk:'',sub:'visao',per:'1A',ibov:false,showJusto:false,colMode:ls.get(K_MODE,'essencial'),
 f:Object.assign({q:'',preset:'',setor:'',porte:'',nota:0,liq:0,sort:'nota',dir:-1,pg:30,page:0},ls.get(K_FILT,{})),
 fiis:ls.get(K_FIIS,null),fiiLoading:false,fiiErr:'',fiiF:{q:'',tipo:'',preset:'score',liq:500000},fiiSel:'',
 radarPorte:'',radarSetor:'',rot:ls.get(K_ROT,null),rotLoading:false,serie:{},teseEdit:null,excluir:''};
/* v1699: uma NTN-B só no app inteiro (Tesouro IPCA+ de 10 anos do registro de taxas). O arquivo dos FIIs ficou meses preso em 6,8%. */
function ntnbRef(){const v=N(w.DiarioDados?.macro?.valor?.('ntnb'));return v>0?v:N(st.fiis?.ntnb_ref)}
function comNtnb(f){const n=N(w.DiarioDados?.macro?.valor?.('ntnb'));if(!(n>0)||!Array.isArray(f?.rows))return f;return {...f,ntnb_ref:n,rows:f.rows.map(r=>N(r.dy)==null?r:{...r,spread_ntnb:+(r.dy-n).toFixed(2)})}}
async function carregarFiis(force){
 if(st.fiiLoading)return st.fiis;
 if(!force&&st.fiis?.rows?.length&&Date.now()-(st.fiis._at||0)<4*3600000)return st.fiis;
 st.fiiLoading=true;st.fiiErr='';render();
 const urls=[URL_FIIS,'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/fiis.json'];
 for(const u of urls){
  try{const r=await fetch(u,{signal:AbortSignal.timeout(12000)});if(!r.ok)continue;const j=await r.json();
   if(Array.isArray(j?.rows)&&j.rows.length){st.fiis=comNtnb({...j,_at:Date.now()});ls.set(K_FIIS,st.fiis);fcAjustarListaFii();st.fiiLoading=false;render();try{d.dispatchEvent(new CustomEvent('diario:busca-pronta'))}catch(_){}return st.fiis;}}catch(_){}
 }
 st.fiiLoading=false;if(!st.fiis?.rows?.length)st.fiiErr='Não foi possível carregar os FIIs agora.';render();return st.fiis;
}
w.DiarioFiis=()=>st.fiis;
/* v1699: se as taxas ou a ficha oficial chegam depois dos Rankings, as linhas são refeitas uma vez só. */
w.addEventListener?.('diario:dados',()=>{const L=st.rows?.rows;if(!L?.length||!st.linhasBase||st.loading)return;const semTaxa=L.some(r=>/Sem a Selic/.test(r.valDin?.metodoLabel||''))&&w.DiarioDados?.macro?.valor?.('selic')!=null&&w.DiarioDados?.macro?.valor?.('juroReal')!=null;
 if(semTaxa||(w.DiarioDados?.fiscal?.()&&!L.some(r=>r.fiscal?.ate))){st.rows=montarBase1754(st.linhasBase);render()}});
const ESSENTIAL_COLS=['nota','cons','plroe','preco','justo','pl','dy','roe','div_liq_ebitda','crowded'];
const COLS=[
 ['nota','Nota',1],['cons','Consolidado',1],['plroe','P/L × ROE',1],['rkMag','F. Mágica',0],['setor','Setor',1],['porte','Porte',1],['crowded','Crowded',1],['preco','Preço',1],
 ['graham','Justo Graham',1],['bazin','Justo Bazin',1],['gordon','Justo Gordon',1],['justo','Justo médio',1],['proprio','Teto próprio',1],
 ['pl','P/L',1],['pvp','P/VP',1],['ev_ebitda','EV/EBITDA',1],['dy','DY',1],['payout','Payout',0],['roe','ROE',1],['roic','ROIC',1],
 ['margem_liquida','Margem líq.',1],['fcf_yield','FCF yield',0],['div_liq_ebitda','DL/EBITDA',1],['momentum','Momentum 12m',1],['g1','Cresc. lucro',1],['cagr3','CAGR lucro 3a',0],['anosLucro','Anos com lucro',0],['pegC','PEG',0],
 ['mm200','Dist. MM200',0],['rsi','RSI 14',0],['lpa','LPA',0],['vpa','VPA',0],['dpa','DPA',0],['liquidez','Liquidez diária',1],
 ['cap','Valor de mercado',1],['balanco','Balanço',0]];
/* v1754: o resto das colunas vem do catálogo único. Indicador novo no catálogo já nasce como coluna e com explicação. */
for(const x of w.DiarioCatalogo?.ITENS||[])if(!COLS.some(c=>c[0]===x.k||c[0]==='g1'&&x.k==='cresc_lucro_12m')&&x.k!=='dyPago')COLS.push([x.k,x.nome,0]);
let vis=ls.get(K_COLS,null)||COLS.filter(c=>c[2]).map(c=>c[0]);
const COLS_RK={anosLucro:['anosLucro'],cresc5:['cagr5_receita','cagr5_lucro']};
const colsAtivas=()=>{const x=COLS_RK[st.f?.sort]||[],l=COLS.filter(c=>(st.colMode==='essencial'?ESSENTIAL_COLS:vis).includes(c[0])&&!x.includes(c[0]));return x.length?[...l.slice(0,1),...x.map(k=>COLS.find(c=>c[0]===k)),...l.slice(1)]:l};
/* v1695: regularidade e crescimento pelos balanços anuais da CVM (2016 em diante). */
function historicoLucro(tk,CVM){
 const a=CVM?.empresas?.[CVM?.tickers?.[tk]]?.a;if(!a)return {};
 const anos=Object.keys(a).filter(y=>a[y]?.luc!=null).sort();if(anos.length<3)return {};
 const u=anos[anos.length-1],com=anos.filter(y=>a[y].luc>0).length;
 return {anosLucro:com,anosBal:anos.length,nuncaPrej:com===anos.length&&anos.length>=8};
}
const PRESETS={
 lucro:{n:'Nunca deu prejuízo',d:'Lucro em todos os balanços anuais desde 2016 (no mínimo 8 anos de dados)',f:r=>r.nuncaPrej===true},
 deep:{n:'Deep Value Raiz',d:'P/L < 10, P/VP < 1,5 e DL/EBITDA < 2,5',f:r=>r.pl>0&&r.pl<10&&r.pvp>0&&r.pvp<1.5&&(r.div_liq_ebitda==null||r.div_liq_ebitda<2.5)},
 div:{n:'Dividendos Saudáveis',d:'DY > 6%, payout < 90%, ROE > 12% e DL/EBITDA < 3',f:r=>r.dy>6&&(r.payout==null||r.payout<90)&&r.roe>12&&(r.div_liq_ebitda==null||r.div_liq_ebitda<3)},
 quality:{n:'Quality Compounders',d:'ROE > 15%, ROIC > 12%, margem > 10% e DL/EBITDA < 2',f:r=>r.roe>15&&r.roic>12&&r.margem_liquida>10&&(r.div_liq_ebitda==null||r.div_liq_ebitda<2)},
 bancos:{n:'Bancos & Seguros',d:'Setor financeiro com ROE > 0 e P/VP informado',f:r=>r.roe>0&&r.pvp!=null&&ehBancoPerfilV1425(r.setorPerfil,String(r.setor||''),r)},
 small:{n:'Small Caps Ocultas',d:'Small/Micro, nota ≥ 60, crowded < 100% e liquidez > R$ 1 mi',f:r=>(r.porte==='Small'||r.porte==='Micro')&&r.nota>=2.4&&r.crowded!=null&&r.crowded<100&&r.liquidez>1e6}};

/* ---------- dados ---------- */
const median=a=>{const v=a.filter(x=>x!=null&&Number.isFinite(x)).sort((x,y)=>x-y);return v.length?v[Math.floor((v.length-1)/2)]:null};
// v1425 (auditoria 360): percentil com empates resolvidos pela média (antes dependia da ordem do array: 117 empresas
// com DY 0 recebiam notas de 0 a 1,28) e com filtro de validade (múltiplo ≤ 0 não pode virar "o mais barato").
const nt=n=>n==null||!Number.isFinite(+n)?'—':String(Math.round(+n*25)); // v1754: nota única, mostrada de 0 a 100
function rankPct(rows,key,desc,valido){const v=rows.filter(r=>r[key]!=null&&Number.isFinite(r[key])&&(!valido||valido(r[key],r))).sort((a,b)=>desc?a[key]-b[key]:b[key]-a[key]),n=v.length,m=new Map();
 for(let i=0;i<n;){let j=i;while(j+1<n&&v[j+1][key]===v[i][key])j++;const p=n>1?((i+j)/2)/(n-1):.5;for(let k=i;k<=j;k++)m.set(v[k].ticker,p);i=j+1}return m}
const ehBancoPerfilV1425=(perfil,texto,row)=>Boolean((row&&w.DiarioScreenersInteligencia?.financialSubtype?.(row))||(perfil?.id?/^bancos/.test(perfil.id):/banc|segur|intermediarios financeiros|previdencia e seguros/i.test(texto)));
function porte(cap){return cap==null?null:cap>=2e10?'Large':cap>=5e9?'Mid':cap>=1e9?'Small':'Micro'}
function cvmRecuperarLinha(tk,r,CVM){
 /* v1754: do balanço anual só saem o nome, o setor e o crescimento de 3 anos. Os remendos antigos (P/VP estimado e crescimento de outra base) saíram: número vem da ficha oficial ou aparece o motivo. */
 const cnpj=CVM?.tickers?.[tk],emp=cnpj?CVM?.empresas?.[cnpj]:null;if(!emp?.a)return null;
 const anos=Object.keys(emp.a).sort(),n=anos.length;if(!n)return null;
 const e=i=>emp.a[anos[n-1-i]]||{},salto=[0,1,2].some(i=>{const x=e(i).rec,y=e(i+1).rec;return x>0&&y>0&&(x/y>2.2||x/y<.45)}),luc=[0,1,2,3].map(i=>e(i).luc);
 return {ano:anos[n-1],setorCvm:emp.s||'',nomeCvm:emp.n||'',prejuizo4:n>=4&&luc.some(v=>v<0),emDia:Number(anos[n-1])>=new Date().getFullYear()-2,cagr3:n>=4&&!salto&&luc[0]>0&&luc[3]>0?+((Math.pow(luc[0]/luc[3],1/3)-1)*100).toFixed(1):null};
}
/* v1519: Rankings P/L × ROE, Fórmula Mágica, DY e Consolidado (mesma fórmula v1518 para BR e EUA)
 * + carregador sob demanda do backtest anual do preço justo (dados-publicos/backtest-preco-justo.json). */
function calcularRankingsV1519(uni,tipo){
 const us=tipo==='us',lista=(Array.isArray(uni)?uni:[]).filter(r=>r&&r.ticker);
 const pos=(arr,val,desc=true)=>{const ok=arr.filter(r=>val(r)!=null).sort((a,b)=>(desc?val(b)-val(a):val(a)-val(b))||String(a.ticker).localeCompare(String(b.ticker)));const mp=new Map();ok.forEach((r,i)=>mp.set(String(r.ticker).toUpperCase(),i+1));return mp};
 const rk=pos(lista,r=>us?N(r.score_quant_us??r.score_total??r.score):N(r.nota??r.raw?.score_quant_br??r.raw?.score_total??r.raw?.score));
 const rdy=pos(lista,r=>{const v=us?N(r.total_shareholder_yield??r.dividend_yield):N(r.dy??r.dividend_yield);return v>0?v:null});
 /* v1694: a fonte chama construtora, shopping e locadora de "Finance"; o filtro antigo tirava todas da Fórmula Mágica. */
 const ehFin=r=>typeof r.isBanco==='boolean'?r.isBanco:/banc|financ|segur|bank|insur/i.test(String(r.setor||r.sector||'')+' '+String(r.segmento||''));
 const elegiveis=lista.filter(r=>!ehFin(r));
 const roicVal=r=>{const v=N(r.roic)??N(r.roe);return v!=null?v:null};
 const eyVal=r=>{const e=us?N(r.forward_pe??r.pl):(N(r.ev_ebitda)>0?N(r.ev_ebitda):N(r.pl));return e>0?1/e:null};
 const rr=pos(elegiveis,roicVal),re=pos(elegiveis,eyVal);
 const somaMag=elegiveis.map(r=>String(r.ticker).toUpperCase()).filter(t=>rr.has(t)&&re.has(t)).map(t=>({t,s:rr.get(t)+re.get(t)})).sort((a,b)=>a.s-b.s||a.t.localeCompare(b.t));
 const mag=new Map(somaMag.map((x,i)=>[x.t,i+1]));
 const plVal=r=>{const v=us?N(r.forward_pe??r.pl):N(r.pl);return v>0?v:null};
 const roeVal=r=>{const v=N(r.roe);return v>0?v:null};
 const rpl=pos(lista,plVal,false),rroe=pos(lista,roeVal);
 const somaPlRoe=lista.map(r=>String(r.ticker).toUpperCase()).filter(t=>rpl.has(t)&&rroe.has(t)).map(t=>({t,s:rpl.get(t)+rroe.get(t)})).sort((a,b)=>a.s-b.s||a.t.localeCompare(b.t));
 const plroe=new Map(somaPlRoe.map((x,i)=>[x.t,i+1]));
 const listas=[rk,mag,rdy,plroe].map(mp=>({mp,N:mp.size})).filter(x=>x.N>0);
 const medias=lista.map(r=>{const t=String(r.ticker).toUpperCase();const ps=listas.filter(x=>x.mp.has(t)).map(x=>(x.N-x.mp.get(t)+1)/x.N);return ps.length>=3?{t,m:ps.reduce((a,b)=>a+b,0)/ps.length,k:ps.length}:null}).filter(Boolean).sort((a,b)=>b.m-a.m||a.t.localeCompare(b.t));
 const cons=new Map(medias.map((x,i)=>[x.t,{p:i+1,m:x.m,k:x.k}]));
 const totais={rk:rk.size,mag:mag.size,rdy:rdy.size,plroe:plroe.size,cons:cons.size};
 const map=new Map(lista.map(r=>{const t=String(r.ticker).toUpperCase(),c=cons.get(t);return [t,{rk:rk.get(t)||null,mag:mag.get(t)||null,rdy:rdy.get(t)||null,plroe:plroe.get(t)||null,cons:c?c.p:null,consPct:c?c.m:null,consListas:c?c.k:null,totais}]}));
 return {map,totais};
}
const rankUsMemoV1519=new WeakMap();
function rankingsUSV1519(rows){
 if(!Array.isArray(rows)||!rows.length)return {map:new Map(),totais:{rk:0,mag:0,rdy:0,plroe:0,cons:0}};
 if(!rankUsMemoV1519.has(rows))rankUsMemoV1519.set(rows,calcularRankingsV1519(rows,'us'));
 return rankUsMemoV1519.get(rows);
}
function aplicarRankingsBRV1519(box){
 if(!box?.rows?.length)return;
 const rkRes=calcularRankingsV1519(box.rows,'br');
 box.ranks=rkRes;
 box.rows.forEach(r=>{
  const info=rkRes.map.get(r.ticker)||null;
  r.rkGeral=info?.rk??null;r.rkMag=info?.mag??null;r.rkDy=info?.rdy??null;
  r.plroe=info?.plroe??null;r.cons=info?.cons??null;r.consPct=info?.consPct??null;r.consListas=info?.consListas??null;
  r._ranks=info;
 });
}
const BT19={j:null,busy:false,done:false,err:false};
function bt19Carregar(){
 if(BT19.busy||BT19.done)return;
 BT19.busy=true;BT19.err=false;
 fetch('dados-publicos/backtest-preco-justo.json',{cache:'no-cache',credentials:'omit'})
  .then(r=>r.status===404?null:r.ok?r.json():Promise.reject(Error('HTTP '+r.status)))
  .then(j=>{BT19.j=j&&j.metodos?j:null;BT19.done=true;})
  .catch(()=>{BT19.j=null;BT19.done=true;BT19.err=true;})
  .finally(()=>{BT19.busy=false;render();});
}
function bt19AparicoesAtivo(j,tk){
 const T=String(tk||'').toUpperCase();if(!j?.metodos||!T)return [];
 const labels={bazin:'Bazin (6%)',bazinDinamico:'Bazin dinâmico',proprio:'Novo Bazin (7%)',graham:'Graham'};
 const out=[];
 for(const k of ['bazin','bazinDinamico','proprio','graham']){
  const anos=j.metodos[k]?.anos||[];
  const hits=[];
  for(const a of anos){
   const item=(a.carteira||[]).find(x=>String(x.ticker||'').toUpperCase()===T);
   if(item)hits.push({ano:a.ano,parcial:!!a.parcial,margem:item.margem,retorno:item.retorno});
  }
  if(hits.length)out.push({k,nome:labels[k]||k,hits});
 }
 return out;
}
function bt19CorpoHtml(opts){
 const M=w.DiarioBacktestPrecoJusto;
 if(BT19.busy)return '<p class="ap-mut">Carregando backtest anual do preço justo…</p>';
 if(!BT19.done)return '<p class="ap-mut">Abra para carregar o backtest histórico (Bazin, Bazin dinâmico, Novo Bazin e Graham vs BOVA11).</p>';
 if(M?.html)return M.html(BT19.j,opts||{});
 return '<p class="ap-mut">Módulo do backtest do preço justo indisponível nesta versão.</p>';
}
function bt19RankBlocoHtml(){
 return '<details class="ap-card ap-bt19" id="ap-bt19-rank" data-ap-bt19><summary data-ap-bt19-sum><span>Backtest do preço justo</span><small class="ap-mut">Bazin · Bazin dinâmico · Novo Bazin · Graham vs BOVA11</small></summary><div class="ap-bt19-body">'+bt19CorpoHtml({aberto:false})+'</div></details>';
}
function bt19FichaBlocoHtml(tk){
 const T=String(tk||'').toUpperCase();
 const j=BT19.j;
 const pFmt=x=>x==null||!Number.isFinite(Number(x))?'—':(x>=0?'+':'')+(Number(x)*100).toFixed(1).replace('.',',')+'%';
 let resumo='';
 if(j?.metodos){
  const bova=j.referencia?.bova11?.metricas||null;
  const defs=[['bazin','Bazin 6%'],['bazinDinamico','Bazin din.'],['proprio','Novo Bazin'],['graham','Graham']];
  const cards=defs.map(([k,lbl])=>{
   const m=j.metodos[k]?.metricas||{};
   const ab=m.acimaBova?m.acimaBova.x+'/'+m.acimaBova.y+' anos > BOVA':'—';
   return '<div class="ap-rk-tile"><span>'+lbl+'</span><b class="'+cor(m.cagr)+'">'+(m.cagr!=null?pFmt(m.cagr)+' a.a.':'—')+'</b><small class="ap-mut">Acum. '+pFmt(m.acumulado)+' · '+ab+'</small></div>';
  }).join('');
  const hits=bt19AparicoesAtivo(j,T);
  const histTk=hits.length
   ?'<p class="ap-mut" style="margin:8px 0 0;font-size:12px"><b>'+E(T)+' no backtest ('+E(j.periodo?.de||'')+'–'+E(j.periodo?.ate||'')+'):</b> '+hits.map(h=>E(h.nome)+': '+h.hits.map(x=>x.ano+(x.parcial?'*':'')+' ('+pFmt(x.retorno)+')').join(', ')).join(' · ')+'.</p>'
   :'<p class="ap-mut" style="margin:8px 0 0;font-size:12px">'+E(T)+' não entrou nas carteiras top 10 dos métodos no recorte '+E(j.periodo?.de||'')+'–'+E(j.periodo?.ate||'')+'.</p>';
  resumo='<div class="ap-rk-grid">'+cards+'</div>'+
   (bova?'<p class="ap-mut" style="margin:6px 0 0;font-size:11.5px">Referência BOVA11 no período: <b>'+pFmt(bova.cagr)+' a.a.</b> (acum. '+pFmt(bova.acumulado)+').</p>':'')+
   histTk;
 }else if(BT19.busy){
  resumo='<p class="ap-mut">Carregando resultados históricos dos métodos…</p>';
 }else if(BT19.done){
  resumo='<p class="ap-mut">Backtest histórico indisponível no momento.</p>';
 }else{
  resumo='<p class="ap-mut">Compare quanto Bazin, Bazin dinâmico, Novo Bazin e Graham renderam ano a ano na B3 vs BOVA11 e veja se '+E(T)+' entrou nas carteiras.</p>';
 }
 return '<section class="ap-card ap-bt19-ficha" data-ap-bt19-ficha="'+E(T)+'"><div class="ap-inst-head"><div><h4>📊 Backtest histórico do preço justo</h4><p class="ap-mut" style="margin:2px 0 0">Desempenho anual das carteiras top 10 (Bazin, Bazin dinâmico, Novo Bazin e Graham) na B3</p></div>'+
  (!BT19.done&&!BT19.busy?'<button type="button" class="btn s" data-ap-bt19-load>Carregar backtest</button>':'')+
  '</div>'+resumo+
  '<details class="ap-bt19-det" id="ap-bt19-ficha-det" data-ap-bt19><summary data-ap-bt19-sum>Ver tabela completa ano a ano, carteiras e advertências</summary><div class="ap-bt19-body">'+bt19CorpoHtml({aberto:false})+'</div></details></section>';
}
function cardConfluenciaMacroV1520(r){
 if(!r?.ticker||typeof w.DiarioConfluenciaMaster?.avaliar!=='function')return '';
 try{
  const macro=typeof w.DiarioMacroContext?.snapshot==='function'?w.DiarioMacroContext.snapshot():null;
  const conf=w.DiarioConfluenciaMaster.avaliar(r.ticker,{macro});
  if(!conf)return '';
  const scoreTxt=conf.scoreTotal!=null?conf.scoreTotal+'/100':'N/D';
  const cls=conf.scoreTotal>=70?'pos':conf.scoreTotal!=null&&conf.scoreTotal<45?'neg':'';
  const pilares=(conf.pilares||[]).map(p=>'<span class="ap-chip" style="white-space:normal;max-width:100%">'+E(p.nome)+': <b>'+E(p.score)+'/100</b> ('+E(p.sinal)+')</span>').join(' ');
  const macroLine=macro?'Regime macro: <b>'+E(macro.regime)+'</b> (estresse '+E(macro.estressePts)+'/100 · cobertura '+E(macro.coberturaPct)+'%)':'Regime macro sem dados nesta sessão.';
  const divHtml=conf.divergencias?.length?'<p class="ap-mut" style="margin:6px 0 0;color:var(--warn,var(--gf-amb-tx,#d4a017))">⚠ '+E(conf.divergencias.join(' · '))+'</p>':'';
  const limHtml=conf.limitacoes?.length?'<p class="ap-mut" style="margin:4px 0 0">Lacunas: '+E(conf.limitacoes.slice(0,2).join(' · '))+'</p>':'';
  return '<section class="ap-card ap-conf-v1520" style="overflow-wrap:anywhere"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap;min-width:0"><h3>Confluência &amp; Regime Macro</h3><span class="ap-chip '+cls+'" style="white-space:normal;max-width:100%;word-break:break-word;line-height:1.3">'+E(scoreTxt)+' · '+E(conf.leitura)+' · Cobertura '+E(conf.coberturaPct)+'%</span></div><p class="ap-mut" style="margin:4px 0 6px">'+macroLine+'</p>'+(pilares?'<div style="display:flex;flex-wrap:wrap;gap:6px">'+pilares+'</div>':'')+divHtml+limHtml+'</section>';
 }catch(_){return ''}
}
function cardRankingsAtivoV1519(r,tipo){
 const us=tipo==='us',tk=String(r?.ticker||'').toUpperCase();
 const info=us?rankingsUSV1519(st.usRows).map.get(tk):r?._ranks;
 if(!info)return '';
 const T=info.totais||{};
 const posTxt=(p,n)=>p!=null?'#'+p+' <small class="ap-mut">de '+n+'</small>':'—';
 const consSub=info.cons!=null?(Math.round((info.consPct||0)*100)+'% · '+info.consListas+' listas'):'Fora (< 3 listas)';
 const plVal=us?N(r.forward_pe??r.pl):N(r.pl),roeVal=N(r.roe);
 const plroeSub=info.plroe!=null?((us?'Fwd P/E ':'P/L ')+(plVal!=null?fmt(plVal,1)+'x':'—')+' · ROE '+(roeVal!=null?pct(roeVal):'—')):'P/L ou ROE ≤ 0';
 const isB=!us&&(typeof r.isBanco==='boolean'?r.isBanco:/banc|financ|segur/i.test(String(r.setor||'')));
 const magSub=info.mag!=null?'ROIC/ROE + Earnings Yield':(isB?'N/A · Banco/Seguradora':'Sem dados elegíveis');
 const notaSub=us?(N(r.score_quant_us??r.score_total??r.score)!=null?'Score EUA':'Sem score'):(r.nota!=null?'Nota '+nt(r.nota)+' / 100':'Sem nota');
 return '<section class="ap-card ap-rk-card" data-ap-rk-ficha="'+E(tipo)+'"><div class="ap-inst-head"><div><h3>🏆 Posição nos Rankings'+(us?' (EUA)':' (B3)')+'</h3><p class="ap-mut" style="margin:2px 0 0">Comparativo do ativo nas 4 listas do Research · Consolidado exige presença em 3+ listas</p></div></div>'+
  '<div class="ap-rk-grid">'+
   '<div class="ap-rk-tile'+(info.cons!=null&&info.cons<=15?' top':'')+'"><span>Consolidado</span><b>'+posTxt(info.cons,T.cons)+'</b><small class="ap-mut">'+E(consSub)+'</small></div>'+
   '<div class="ap-rk-tile'+(info.plroe!=null&&info.plroe<=15?' top':'')+'"><span>P/L × ROE</span><b>'+posTxt(info.plroe,T.plroe)+'</b><small class="ap-mut">'+E(plroeSub)+'</small></div>'+
   '<div class="ap-rk-tile'+(info.rk!=null&&info.rk<=15?' top':'')+'"><span>Ranking geral</span><b>'+posTxt(info.rk,T.rk)+'</b><small class="ap-mut">'+E(notaSub)+'</small></div>'+
   '<div class="ap-rk-tile'+(info.mag!=null&&info.mag<=15?' top':'')+'"><span>Fórmula Mágica</span><b>'+posTxt(info.mag,T.mag)+'</b><small class="ap-mut">'+E(magSub)+'</small></div>'+
  '</div></section>';
}
function enrich(raw,X,CVM){
 const SI=w.DiarioScreenersInteligencia;
 const macro=w.DiarioMacroFiscal||{};
 const rows=raw.filter(r=>r&&r.ticker).map(r=>{
  const tkU=String(r.ticker).toUpperCase();
  r=w.DiarioDados?.certificarLinha?w.DiarioDados.certificarLinha({...r,ticker:tkU},'BR'):r; // v1699: Fiscal dos Dados
  const recCvm=CVM?cvmRecuperarLinha(tkU,r,CVM):null;
  const preco=N(r.preco_referencia),cap=N(r.valor_mercado_brl),liq=N(r.liquidez_diaria_brl);
  const pl=N(r.pl);
  const pvp=N(r.pvp);
  const dy=N(r.dividend_yield),roeVal=N(r.roe),mlVal=N(r.margem_liquida),payVal=N(r.payout_implicito);
  const lpa=N(r.lpa)??(preco&&pl>0?preco/pl:null),vpa=N(r.vpa)??(preco&&pvp>0?preco/pvp:null),dpa=N(r.dpa_12m)??(preco&&dy>0?preco*dy/100:null);
  const prof=SI?.sectorProfile?SI.sectorProfile(r):null;
  const isBanco=ehBancoPerfilV1425(prof,String(r.setor||r.sector||'')+' '+String(recCvm?.setorCvm||'')+' '+String(r.empresa||r.company_name||''),r);
  /* v1429: preço justo da fonte única (DiarioScreenersInteligencia.precoJustoAcao), o mesmo dos PDFs e das Análises. */
  const pj=SI?.precoJustoAcao?SI.precoJustoAcao(r,macro,{isBanco}):null;
  const vd=pj?{keNominalPct:pj.keNominalPct,yieldBazinPct:pj.yieldBazinPct,metodoLabel:pj.metodo,justo:pj.justo,motivoIndisponivel:pj.motivoIndisponivel||null,periodo:pj.periodo||null}:null;
  const graham=pj?pj.graham:(SI?.grahamValor?SI.grahamValor(lpa,vpa):null);
  const bazin=pj?pj.bazin:null,gordon=pj?pj.gordon:null;
  const justo=pj?pj.justo:graham;
  const precoJustoPB=pj?.precoJustoPB??null,justifiedPB=pj?.justifiedPB??null;
  const proprio=pj?.proprio??null;
  const evEb=N(r.ev_ebitda),dlEb=N(r.div_liq_ebitda??r.divida_liquida_ebitda);
  return {...historicoLucro(tkU,CVM),raw:r,ticker:tkU,empresa:nomeEmpresa(tkU,r.empresa||r.company_name||recCvm?.nomeCvm||''),setor:r.setor||r.sector||recCvm?.setorCvm||'Outros',setorCvm:recCvm?.setorCvm||'',segmento:r.segmento||'',
   setorPerfil:prof,isBanco,cvmAno:recCvm?.ano||null,
   preco,pl,pvp,dy,dyPago:N(r.dividendo_pago),dyNota:N(r.dividendo_pago)??dy,cap,liquidez:liq,lpa,vpa,dpa,graham,bazin,gordon,justo,proprio,
   justifiedPB,precoJustoPB,keNominalPct:vd?.keNominalPct??null,valDin:vd,motivoIndisponivel:pj?.motivoIndisponivel||null,margemSeguranca:pj?.margemSeguranca??null,upside:pj?.upside??null,
   ev_ebitda:evEb,payout:payVal,
   roe:roeVal,roic:N(r.roic),margem_liquida:mlVal,fcf_yield:N(r.fcf_yield),div_liq_ebitda:dlEb,
   periodoNota:r.fiscal?.ate?'12 meses até '+r.fiscal.ate.split('-').reverse().join('/')+' (CVM)':'12 meses (uma fonte só)',fiscal:r.fiscal||null,
   momentum:N(r.momentum_12_1),mm200:N(r.dist_mm200_pct),rsi:N(r.rsi_14),peg:N(r.peg_ratio),balanco:r.data_competencia_balanco||r.fundamentais_em||(recCvm?.ano?recCvm.ano+'-12-31':''),porte:porte(cap),
   giro:cap>0&&liq!=null?liq/cap:null,...(()=>{const cagr3=recCvm?.cagr3??null,pegC=pl>0&&cagr3>0&&!recCvm.prejuizo4&&recCvm.emDia?+(pl/cagr3).toFixed(3):null;
   return {g1:N(r.cresc_lucro_12m),cagr3,pegC}})(),
   ...Object.fromEntries((w.DiarioFiscal?.NOVOS||[]).map(k=>[k,N(r[k])])),margem_ebitda:N(r.margem_ebitda),conversao_caixa:N(r.conversao_caixa),cresc_receita_12m:N(r.cresc_receita_12m),f_score_de:N(r.f_score_de),cresc5:N(r.cagr5_lucro)>0?N(r.cagr5_receita):null,cnpj:r.emissor_cnpj||CVM?.tickers?.[tkU]||null};
 });
 const mg=median(rows.map(r=>r.giro));rows.forEach(r=>r.crowded=r.giro!=null&&mg?r.giro/mg*100:null);
 /* v1754: nota única do app. A nota, os pilares e o radar vêm da mesma conta (DiarioScreenersInteligencia), já gravada na linha certificada:
  * é o número da ficha, dos Rankings, das carteiras, dos PDFs e do Terminal. `nota` guarda o valor em 0 a 4; na tela sai de 0 a 100 (nt). */
 rows.forEach(r=>{const d=SI?.diagnostics?SI.diagnostics('BR',r.raw):null;r.pilares=d?.parts||[];r.nota=d?.modelScore!=null?d.modelScore/25:null;
  r.eixos=Object.fromEntries(r.pilares.map(p=>[p.name.replace(' financeira','').replace(' financeiro',''),p.score==null?null:p.score/25]));
  r.reguaDura=SI?.sectorRiskAssessment?SI.sectorRiskAssessment(r,macro):null;
 });
 const porSetor={};rows.forEach(r=>(porSetor[r.setor]=porSetor[r.setor]||[]).push(r));
 const medPL={},medEV={};
 for(const[s,l]of Object.entries(porSetor)){
  medPL[s]=median(l.map(r=>r.pl>0?r.pl:null));
  medEV[s]=median(l.map(r=>!r.isBanco&&r.ev_ebitda>0?r.ev_ebitda:null));
  l.forEach(r=>{
   r.descontoPLSetorPct=r.pl>0&&medPL[s]>0?+(((r.pl/medPL[s])-1)*100).toFixed(1):null;
   r.descontoEVSetorPct=!r.isBanco&&r.ev_ebitda>0&&medEV[s]>0?+(((r.ev_ebitda/medEV[s])-1)*100).toFixed(1):null;
  });
  const comNota=l.filter(r=>r.nota!=null).sort((a,b)=>a.nota-b.nota);
  comNota.forEach((r,i)=>{r.notaSetor=comNota.length>1?(i/(comNota.length-1))*4:r.nota});
 }
 const res={rows,porSetor,medPL,medEV,map:new Map(rows.map(r=>[r.ticker,r]))};
 aplicarSinaisExternosRanking(res);
 aplicarRankingsBRV1519(res);
 return res;
}
/* v1754: ação fora dos Rankings (pouco negociada) ganha a mesma ficha, a mesma nota e as mesmas contas. Não entra na lista nem nas carteiras: só no mapa, que é
 * de onde a ficha, a busca, o PDF e o Técnico leem. */
let _compMem=null;
async function complementoBr(){if(_compMem)return _compMem;try{const r=await fetch('dados-publicos/fundamentos-complemento-br.json',{credentials:'omit',cache:'no-cache'});const j=r.ok?await r.json():null;if(Array.isArray(j?.rows))_compMem=j.rows}catch{}return _compMem||[]}
function montarBase1754(rows){
 const B=enrich(rows,st.X,st.CVM),fora=(st.COMP||[]).filter(r=>r?.ticker&&!B.map.has(r.ticker));
 if(fora.length)for(const r of enrich(fora,st.X,st.CVM).rows){r.foraRanking=true;r.crowded=null;r.notaSetor=null;r._ranks=null;B.map.set(r.ticker,r)}
 return B;
}
function aplicarSinaisExternosRanking(box){
 const B=box||st.rows;
 if(!B?.rows?.length)return;
 const btcMap=w.DiarioConsensoBtc?.btc||null; // v1754: consenso, aluguel e tom do release são sinais ao lado da nota; não entram na conta dela
 if(!btcMap)return;
 for(const r of B.rows){
  const b=btcMap[r.ticker];
  if(b&&b.volBrl>0&&r.cap>0)r.btcShortPct=+((b.volBrl/r.cap)*100).toFixed(2);
 }
}
let _cvmMem=null;
async function cvmHistorico(){
 if(_cvmMem)return _cvmMem;
 const urls=['dados-publicos/cvm-historico.json','https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/cvm-historico.json'];
 for(const u of urls){
  try{const r=await fetch(u,{credentials:'omit',signal:AbortSignal.timeout(12000)});if(!r.ok)continue;const j=await r.json();if(j&&j.tickers&&j.empresas){_cvmMem=j;return j;}}catch{}
 }
 return null;
}
async function extra(){const c=ls.get(K_EXTRA,null);if(c&&Date.now()-c.at<12*3600000)return c.d;
 try{const r=await fetch(URL_EXTRA);if(!r.ok)throw 0;const j=await r.json();ls.set(K_EXTRA,{at:Date.now(),d:j});return j}catch{return c?.d||null}}
/* v875: cotações ao vivo da ponte do Profit (mesmo CQ.pf do app: {px,d1,em}); só leitura, sem rede extra. */
/* v946 — Screener é base fundamentalista, Profit é fonte de preço negociado.
 * Um upload repetido não é negócio novo; sobreposições nunca ficam persistidas.
 */
function ponteCache(tipo){
 try{
  if(typeof CQ==='undefined'||!CQ)return {};
  if(CQ.owner && (typeof SESS==='undefined'||CQ.owner!==SESS?.uid))return {};
  return tipo==='live'?(CQ.pf||{}):(CQ.saved||{});
 }catch{return {}}
}
function pf(){return ponteCache('live')}
function validoNegocio(q,now,age){
 const ts=Date.parse(q?.em||'');
 return q&&Number(q.px)>0&&Number.isFinite(ts)&&
  ts<=now+60000&&now-ts>=-60000&&now-ts<age;
}
function pregaoB3(now){
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{
  timeZone:'America/Sao_Paulo',weekday:'short',hour:'2-digit',
  minute:'2-digit',hourCycle:'h23'
 }).formatToParts(new Date(now)).map(x=>[x.type,x.value]));
 const minutos=Number(p.hour)*60+Number(p.minute);
 // v1486: feriado da B3 (calendário único) conta como pregão fechado; fora da cobertura vale só o horário.
 try{const S=w.DiarioSessoes;if(S?.tradingDay&&S.tradingDay('B3',S.local(now,'America/Sao_Paulo').date)===false)return false}catch{}
 return !['Sat','Sun'].includes(p.weekday)&&minutos>=540&&minutos<1110;
}
/* v1651: preço único também no Research. Antes, sem Profit salvo para o ativo, o ranking ficava no retrato do
 * screener (ex.: "Base 18/12, 14:46", PETR3 45,71) enquanto Mercado e a barra mostravam o fechamento (45,86).
 * Agora: Profit ao vivo → o mais novo entre Profit salvo e a rota pública /v1/cotacoes-ativos (TradingView, a mesma
 * do Mercado) → retrato do screener. P/L, P/VP, DY e valor de mercado acompanham o preço usado. Sem timer: busca ao
 * abrir, no "↻ Preços" e no redesenho quando a leitura passa de 60 s (pregão) ou 5 min (fechado). */
// v1652: sem busca e sem mapa próprios — o Research pede os preços ao módulo central (DiarioDados.garantirPrecos →
// DiarioPreco.garantir, a mesma rota pública em lotes de 60) e lê DiarioDados.preco, a mesma regra do app e do Terminal.
const PX1651={at:0,busy:null};
function precosPublicos1651(forcar){
 if(!st.rows?.rows?.length||w.DIARIO_DEMO)return Promise.resolve(false);
 const now=Date.now(),ttl=pregaoB3(now)?60000:300000;
 if(PX1651.busy)return PX1651.busy;
 if(!forcar&&now-PX1651.at<ttl)return Promise.resolve(false);
 PX1651.at=now;
 const tks=[...new Set(st.rows.rows.map(r=>String(r.ticker||'').toUpperCase()).filter(t=>/^[A-Z][A-Z0-9]{3}\d{1,2}[A-Z]?$/.test(t)))];
 const D=dd1652();
 PX1651.busy=Promise.resolve(D?.garantirPrecos?D.garantirPrecos(tks,'BR'):false).then(x=>!!x).catch(()=>false).finally(()=>{PX1651.busy=null});
 return PX1651.busy;
}
// v1652: preço único do ativo (DiarioDados.preco) com a mesma marcação de antes: Profit ao vivo / Profit · FECHADO / TradingView.
function dd1652(){try{return typeof w!=='undefined'&&w?w.DiarioDados||null:null}catch{return null}}
function precoUnico1652(tk,mk){try{return dd1652()?.preco?.(tk,mk||'BR')||null}catch{return null}}
// v1652: mesmos LIMITES de exibição de todas as telas (P/L > 200, P/VP > 50, EV/EBITDA > 100, DY > 35% → "—").
function lim1652(v,k){const n=N(v);if(n==null)return null;const L=dd1652()?.LIMITES;if(!L||L[k]==null)return n;return k==='dy'?(n<0||n>L.dy?null:n):(Math.abs(n)>L[k]?null:n)}
function pxUnico1652(tk,mk,reserva){const q=precoUnico1652(tk,mk);return q&&Number(q.px)>0?Number(q.px):(N(reserva)>0?N(reserva):null)}
function aplicaProfit(){
 if(!st.rows)return 0;
 const D=dd1652(),now=Date.now(),aberto=pregaoB3(now);
 // Reserva só sem o módulo central (testes antigos): o caminho de antes (Profit ao vivo → Profit salvo → Mercado).
 const P=D?.preco?null:ponteCache('live'),F=D?.preco?null:ponteCache('saved'),M=D?.preco?null:((typeof CQ!=='undefined'&&CQ?.d)?CQ.d:{});
 let vivos=0,fechados=0;
 for(const r of st.rows.rows){
  // Restaurar sempre o preço do snapshot em vez de perpetuar um overlay antigo.
  if(!r._base1651)r._base1651={pl:r.pl,pvp:r.pvp,dy:r.dy,cap:r.cap,ev:r.ev_ebitda,mm200:r.mm200};
  r.preco=N(r.raw?.preco_referencia);
  r.d1=null;r.profit=0;r.profitFechado=0;r.precoEm=null;r.precoFonte='Screener';
  if(D?.preco){
   // v1652: preço = DiarioDados.preco (Profit ao vivo → o mais novo entre Profit salvo, Cotações e a rota pública).
   const q=precoUnico1652(r.ticker,'BR');
   if(q&&Number(q.px)>0){
    r.preco=Number(q.px);r.d1=N(q.d1);r.precoEm=q.at||null;
    if(q.fonte==='Profit'){
     const t=Date.parse(q.at||''),fresco=q.aoVivo||(Number.isFinite(t)&&now-t<180000);
     if(aberto&&fresco){r.profit=1;r.precoFonte='Profit';vivos++}
     else{r.profitFechado=1;r.precoFonte='Profit · FECHADO';fechados++}
    }else r.precoFonte=q.fonte==='TradingView'||!q.fonte?'TradingView':q.fonte;
   }
  }else{
   const vivo=P[r.ticker],ultimo=F[r.ticker]||vivo,mkt=M[r.ticker];
   if(aberto&&validoNegocio(vivo,now,180000)){
    r.preco=Number(vivo.px);r.d1=N(vivo.d1);
    r.profit=1;r.precoEm=vivo.em;r.precoFonte='Profit';vivos++;
   }else if(validoNegocio(ultimo,now,6*86400000)){
    r.preco=Number(ultimo.px);r.d1=N(ultimo.d1);
    r.profitFechado=1;r.precoEm=ultimo.em;r.precoFonte='Profit · FECHADO';fechados++;
   }else if(mkt&&Number(mkt.px??mkt.ult)>0){
    r.preco=Number(mkt.px??mkt.ult);r.d1=N(mkt.d1??mkt.var);
    r.precoEm=mkt.em||null;r.precoFonte='Mercado / TV';
   }
  }
  // v1652: múltiplos refeitos pela regra central (DiarioDados.multiplos, com os mesmos LIMITES de todas as telas).
  const p0=N(r.raw?.preco_referencia),b=r._base1651;
  // v1696: a distância da média de 200 também anda com o preço; a média da coleta não muda durante o dia.
  r.mm200=b.mm200!=null&&p0>0&&r.preco>0?((1+b.mm200/100)*(r.preco/p0)-1)*100:b.mm200;
  const m=D?.multiplos?D.multiplos({preco_base1652:p0,pl:b.pl,pvp:b.pvp,dividend_yield:b.dy,valor_mercado_brl:b.cap,ev_ebitda:b.ev},r.preco):null;
  if(m?.fator>0&&r.raw?.dividendo_pago!=null)r.dyPago=r.raw.dividendo_pago/m.fator; // v1751
  if(m){r.pl=m.pl;r.pvp=m.pvp;r.dy=m.dy;r.cap=m.cap;r.ev_ebitda=m.ev_ebitda;r.dyNota=r.dyPago??r.dy}
  else if(p0>0&&r.preco>0){const f=r.preco/p0;r.pl=b.pl!=null?b.pl*f:b.pl;r.pvp=b.pvp!=null?b.pvp*f:b.pvp;r.dy=b.dy!=null?b.dy/f:b.dy;r.cap=b.cap!=null?b.cap*f:b.cap;r.ev_ebitda=b.ev}
 }
 st.nProfit=vivos;st.nProfitFechado=fechados;
 st.precoMaisNovo1651=st.rows.rows.reduce((m,r)=>{const t=Date.parse(r.precoEm||'');return Number.isFinite(t)&&t>m?t:m},0)||null;
 if(st.X&&(st.tab==='radar'||!st.rot)){const ra=rotacaoArquivo(st.rows,st.X);if(ra)st.rot=ra}
 return vivos;
}
// v1475/v1541: o 1D da rotação é do dia. Cache de Intl.DateTimeFormat evita recriar centenas de formatadores por render.
function diaSP(t){const x=Date.parse(t||'');if(!Number.isFinite(x))return '';const f=diaSP._f||(diaSP._f=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}));return f.format(x)}
function rotacaoArquivo(D,X){const R=X?.retornos;if(!R||!Object.keys(R).length)return null;const s={};let data='';const aberto=pregaoB3(Date.now());
 for(const[setor,l]of Object.entries(D.porSetor)){const v=l.filter(r=>r.cap&&R[r.ticker]);if(!v.length)continue;const o={n:l.length};
  const val=(r,k)=>{if(k!=='1D')return R[r.ticker]?.[k];if(r.d1!=null&&(r.profit||((r.profitFechado||r.precoFonte==='Mercado / TV')&&diaSP(r.precoEm)>(R[r.ticker]?.data||''))))return r.d1;return aberto?null:R[r.ticker]?.[k]};for(const[k]of PER){const q=v.filter(r=>val(r,k)!=null),tw=q.reduce((a,r)=>a+r.cap,0);o[k]=tw?q.reduce((a,r)=>a+r.cap*val(r,k),0)/tw:null}
  v.forEach(r=>{if(R[r.ticker].data>data)data=R[r.ticker].data});s[setor]=o}
 return {at:Date.parse(X.gerado_em)||Date.now(),s,arquivo:1,data}}
const URL_SCREENER_US='https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/screeners?market=US&snapshot=1&universe=1';
const URL_SCREENER_US_BACKUP='https://raw.githubusercontent.com/meudiariotrade/diario-trader/screeners-dados/dados-publicos/screeners-US.json';
let usPromise=null;
function validarUniversoUS(j,now=Date.now()){
 const at=Date.parse(j?.last_update||'');
 if(j?.ok!==true||j.market!=='US'||j.universe_complete!==true||j.pipeline_origin!=='github-actions-public'||!Array.isArray(j.universe_rows)||!j.universe_rows.length||j.user_id!==undefined||!Number.isFinite(at)||at>now+60000||now-at>7*86400000)throw Error('Base americana inválida ou desatualizada.');
 const contrato=w.DiarioSnapshotContrato?.check(j,{market:'US'});if(contrato&&!contrato.valid)throw Error(contrato.reason);
 return j;
}
function estadoUS(){return {loading:!!st.usLoading,error:st.usErr||'',rows:st.usRows?.length||0,reference:st.usReference||null,eligible:st.usEligible??null,comPrecoPL:st.usRows?.filter(r=>N(r.preco_referencia??r.preco??r.price)>0&&N(r.pl)>0).length??0}}
async function carregarUS(forcar=false){
 if(usPromise)return usPromise;
 if(!forcar&&st.usRows?.length&&Date.now()-(st.usLoadedAt||0)<30*60000)return estadoUS();
 st.usLoading=true;st.usErr='';
 usPromise=(async()=>{
  let j=null,erro='';
  for(const url of [URL_SCREENER_US+'&v=v1169-'+Math.floor(Date.now()/(30*60000)),URL_SCREENER_US_BACKUP]){
   try{const res=await fetch(url,{method:'GET',mode:'cors',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(15000)});
    if(!res.ok)throw Error('HTTP '+res.status);
    j=validarUniversoUS(await res.json());break;
   }catch(e){erro=e.message||'Falha de consulta';j=null}
  }
  if(!j)throw Error(erro||'Base americana indisponível');
  if(typeof w.DiarioScreeners?.enriquecerSEC==='function'){try{j=await w.DiarioScreeners.enriquecerSEC(j);}catch{}}
  const motor=w.DiarioResearchTeses?.rebalancearCarteiraUS;if(typeof motor!=='function')throw Error('Motor de seleção indisponível');
  if(w.DiarioDados?.certificarLinha)j.universe_rows=j.universe_rows.map(r=>w.DiarioDados.certificarLinha(r,'US')); // v1699
  const carteira=motor(j.universe_rows,{forcar,reference:j.last_update});
  st.usRows=j.universe_rows;st.usReference=j.last_update;st.usLoadedAt=Date.now();st.usEligible=carteira?.posicoes?.length||0;if(carteira?.ultimaFalha)st.usErr=carteira.ultimaFalha;
  return carteira;
 })().catch(e=>{st.usErr=e.message||'Falha ao carregar base americana';return null}).finally(()=>{st.usLoading=false;usPromise=null;if((st.tab==='teses'||(st.tab==='rankpro'&&st.rankTipo==='us'))&&!st.tk)render()});
 return usPromise;
}
const URL_SCREENER_BR='https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/screeners?market=BR&snapshot=1&universe=1';
async function screenerCloudflare(){
 // Revalida em nova entrada após 30 min ou toque do usuário, sem timer nem Supabase.
 const url=URL_SCREENER_BR+'&v=v946-'+Math.floor(Date.now()/(30*60000));
 const res=await fetch(url,{method:'GET',mode:'cors',credentials:'omit',
  cache:'no-store',signal:AbortSignal.timeout(16000)});
 if(!res.ok)throw Error('Base de Rankings indisponível (HTTP '+res.status+')');
 const j=await res.json();
 if(j?.ok!==true||j.market!=='BR'||j.universe_complete!==true||
  !Array.isArray(j.universe_rows)||j.universe_rows.length<150||
  j.pipeline_origin!=='github-actions-public'||!j.last_update||j.user_id!==undefined)
  throw Error('Snapshot público inválido ou incompleto');
 return {rows:j.universe_rows,reference:j.last_update,last_update:j.last_update};
}
async function carregar(force){
 if(st.rows&&!force&&Date.now()-(st.loadedAt||0)<30*60000)return;
 if(st.loading)return;
 st.loading=true;st.erro='';render();
 try{
  let res;
  try{res=await screenerCloudflare()}
  catch(edgeError){
   const fn=w.DiarioScreeners?.universo;
   if(!fn)throw edgeError;
   res=await fn('br'); // contingência já existente, sem fallback ao Supabase
  }
  if(!res?.rows?.length)throw Error('Snapshot dos Rankings indisponível');
  st.ref=res.reference||res.last_update||null;
  st.snapshotEm=res.last_update||(typeof st.ref==='string'?st.ref:null);
  const [X,CVM,COMP]=await Promise.all([extra(),cvmHistorico(),complementoBr(),w.DiarioDados?.carregarFiscal?.().catch(()=>null),Promise.race([w.DiarioDados?.carregar?.().catch(()=>null),new Promise(ok=>setTimeout(ok,4000))])]);st.X=X;st.CVM=CVM;st.COMP=COMP;st.linhasBase=res.rows;st.rows=montarBase1754(res.rows);
  st.loadedAt=Date.now();
  const ra=rotacaoArquivo(st.rows,X);if(ra)st.rot=ra;
 }catch(e){st.erro=e.message||String(e)}
 st.loading=false;render();
 try{if(st.rows?.rows?.length)d.dispatchEvent(new CustomEvent('diario:busca-pronta'))}catch(_){}
}

/* v879: Entenda os dados — "?" em cada métrica abre um cartão explicando o que é, como calcula e como ler. */
const GLOS={
 nota:['Nota','A nota do app, de 0 a 100. É a mesma na ficha, nos Rankings, nas carteiras, nos PDFs e no Terminal.','Oito pilares de peso igual, com os dados do balanço oficial da CVM: Qualidade, Valuation, Caixa, Solidez, Crescimento, Estabilidade, Dividendos e Momentum. Banco e seguradora não têm o pilar Caixa. Falta de dado em Caixa, Solidez, Crescimento ou Estabilidade tira o pilar da conta e os outros dividem o peso.','Acima de 65 é nota alta; abaixo de 40, baixa. Nota alta não é ordem de compra: ela ordena as empresas, e nem todo ano a melhor nota rende mais.'],
 setor:['Setor','O ramo de atuação da empresa (bancos, energia, varejo…).','Vem do cadastro dos Rankings.','Compare sempre a empresa com outras do mesmo setor: um P/L de 6 é barato no varejo, mas normal em bancos.'],
 porte:['Porte','Tamanho da empresa pelo valor de mercado.','Large: acima de R$ 20 bi · Mid: R$ 5 a 20 bi · Small: R$ 1 a 5 bi · Micro: abaixo de R$ 1 bi.','Empresas menores costumam oscilar mais e ter menos liquidez (mais difícil comprar/vender sem mexer no preço).'],
 crowded:['Crowded (negociação)','Mostra se a ação é muito ou pouco negociada para o tamanho dela.','Volume financeiro diário ÷ valor de mercado, comparado com a mediana da bolsa. 100% = normal.','Acima de 150%: ação "lotada", muita gente operando (mais volátil). Abaixo de 80%: fora do radar do mercado — pode haver oportunidade ou falta de interesse.'],
 preco:['Preço','Última cotação da ação.','Do snapshot dos Rankings ou, com a ponte ligada, ao vivo pelo Profit (aparece a variação do dia ao lado).','É a base de comparação com o preço justo.'],
 graham:['Preço justo de Graham','Quanto a ação valeria pelo método de Benjamin Graham, que junta lucro e patrimônio.','√(22,5 × LPA × VPA). LPA = lucro por ação; VPA = patrimônio por ação.','O % ao lado compara o valor de Graham com o preço atual: +30% = o valor de Graham está 30% acima do preço (espaço para subir); negativo = preço acima do valor. Funciona mal em empresas de tecnologia e com prejuízo.'],
 bazin:['Preço justo de Bazin','Preço máximo para receber o yield mínimo em dividendos (método de Décio Bazin).','Dividendos pagos por ação em 12 meses ÷ yield mínimo: o maior entre 6% e o juro real + 1,5 p.p. (teto de 11%).','Se o preço atual está abaixo, você compra com yield acima do mínimo. Só faz sentido para empresas que pagam dividendos de forma estável.'],
 gordon:['Preço justo de Gordon','Valor da ação pelo fluxo de dividendos futuros que crescem com o tempo.','DPA × (1 + g) ÷ (k − g), com retorno exigido k = Selic + 3,5 p.p. e crescimento g = 4% ao ano.','Bom para pagadoras estáveis (energia, saneamento, bancos). Pequenas mudanças em k e g mudam muito o resultado — ajuste na página do ativo.'],
 justo:['Preço justo médio','Média dos métodos que servem ao setor. É o mesmo número dos PDFs e das Análises.','Maioria dos setores: Graham, Bazin e Gordon. Varejo, construção e tecnologia: só Graham. Bancos: P/VP justificado com Bazin e Gordon. Cíclicas (commodities): Graham e Bazin pesando 35% e EV/EBITDA de ciclo (5x) pesando 65%. Usa só os métodos que têm dado.','Visão rápida de desconto ou ágio. Positivo (verde) = preço atual abaixo do justo. Sempre confira se os lucros e dividendos são recorrentes.'],
 proprio:['Teto próprio (Novo Bazin)','O seu método: preço teto pelo lucro projetado.','(lucro projetado × payout ÷ nº de ações) ÷ yield desejado (7%).','Abaixo do teto = margem de segurança. Edite lucro, payout e yield na aba Dividendos da página do ativo.'],
 pl:['P/L (Preço/Lucro)','Quantos anos de lucro atual você paga pela empresa.','Preço da ação ÷ lucro por ação dos últimos 12 meses.','Menor = mais barato. P/L 5 = paga 5 anos de lucro. Negativo = empresa com prejuízo. Compare com o setor.'],
 pvp:['P/VP (Preço/Valor Patrimonial)','Quanto você paga por cada R$ 1 de patrimônio da empresa.','Preço ÷ patrimônio líquido por ação.','Abaixo de 1 = paga menos que o patrimônio (pode ser barganha ou empresa com problema). Bancos costumam ficar entre 1 e 2.'],
 ev_ebitda:['EV/EBITDA','Quantos anos de geração de caixa operacional pagam a empresa inteira (incluindo a dívida).','(Valor de mercado + dívida líquida) ÷ EBITDA.','Menor = mais barato. Abaixo de 6 costuma ser barato; acima de 12, caro. Não se aplica a bancos.'],
 dy:['DY (Dividend Yield)','Quanto a empresa pagou de dividendos em 12 meses, em % do preço.','Dividendos por ação 12m ÷ preço × 100.','Acima de 6% é alto. A tabela mostra os dois: o anunciado (pela data com) e o pago (pelo caixa da empresa). Quando são muito diferentes, houve pagamento extraordinário ou antecipado, que pode não se repetir. A nota usa o pago; o preço justo usa o anunciado.'],
 payout:['Payout','Quanto do lucro virou dividendo.','Dividendos ÷ lucro × 100.','Entre 25% e 80% é saudável. Acima de 100% = pagou mais do que lucrou (não se sustenta).'],
 roe:['ROE (Retorno sobre o Patrimônio)','Quanto a empresa lucra com o dinheiro dos sócios.','Lucro líquido ÷ patrimônio líquido × 100.','Acima de 15% é bom; acima de 20%, excelente. Muito alto com muita dívida pode ser enganoso.'],
 roic:['ROIC (Retorno sobre o Capital Investido)','Quanto a empresa lucra com todo o capital aplicado no negócio (sócios + dívida).','Lucro operacional após impostos ÷ capital investido × 100.','Acima de 10% indica negócio que cria valor. É um dos melhores sinais de qualidade.'],
 margem_liquida:['Margem líquida','Quanto sobra de lucro a cada R$ 100 vendidos.','Lucro líquido ÷ receita × 100.','Quanto maior, melhor. Varia muito por setor: varejo tem margem baixa, software tem alta.'],
 fcf_yield:['FCF yield (rendimento do fluxo de caixa livre)','Caixa que sobra de verdade depois dos investimentos, em % do valor de mercado.','Fluxo de caixa livre ÷ valor de mercado × 100.','Acima de 8% é muito bom. Negativo = a empresa está queimando caixa.'],
 div_liq_ebitda:['DL/EBITDA (Dívida líquida/EBITDA)','Quantos anos de geração de caixa seriam precisos para pagar a dívida.','(Dívida − caixa) ÷ EBITDA.','Abaixo de 2 é confortável. Acima de 3,5 é risco elevado. Negativo = a empresa tem mais caixa que dívida (ótimo).'],
 momentum:['Momentum 12 meses','Quanto a ação subiu ou caiu no último ano (sem o último mês).','Variação do preço de 12 meses atrás até 1 mês atrás.','Positivo = tendência de alta. Ações com momentum forte tendem a continuar subindo por um tempo.'],
 g1:['Crescimento do lucro','Quanto o lucro anual cresceu do penúltimo para o último ano.','Lucro do último balanço anual (CVM) ÷ lucro do ano anterior − 1.','Acima de 10% = lucro crescendo bem. Lucro crescendo com P/L baixo costuma levar à reprecificação (alta) da ação.'],
 cagr3:['CAGR do lucro em 3 anos','Crescimento médio anual do lucro nos últimos 3 anos.','(Lucro último ano ÷ lucro de 3 anos antes)^(1/3) − 1.','Mostra se o crescimento é consistente, não só de um ano. Acima de 10% ao ano é forte.'],
 pegC:['PEG','Compara o preço (P/L) com a velocidade de crescimento do lucro.','P/L ÷ CAGR do lucro em 3 anos (%). Fica de fora quem teve prejuízo em algum dos 4 anos ou está com balanço desatualizado.','Abaixo de 1 = barato para o ritmo em que cresce. Acima de 2 = caro. Crescimento passado não garante o futuro.'],
 mm200:['Distância da média de 200 dias','Quanto o preço está acima ou abaixo da média dos últimos 200 pregões.','(Preço ÷ média de 200 dias − 1) × 100.','Acima de 0 = tendência de longo prazo de alta. Muito acima (+30%) = esticado. Abaixo = tendência de baixa.'],
 rsi:['RSI 14 (Índice de Força Relativa)','Mede se a ação subiu ou caiu demais em pouco tempo.','Média de altas vs quedas nos últimos 14 pregões, de 0 a 100.','Acima de 70 = sobrecomprada (pode corrigir). Abaixo de 30 = sobrevendida (pode repicar).'],
 lpa:['LPA (Lucro por Ação)','Quanto de lucro cabe a cada ação.','Lucro 12 meses ÷ nº de ações (estimado = preço ÷ P/L).','Usado no Graham e no P/L. Crescendo ano a ano é bom sinal.'],
 vpa:['VPA (Valor Patrimonial por Ação)','Quanto de patrimônio cabe a cada ação.','Patrimônio ÷ nº de ações (estimado = preço ÷ P/VP).','Usado no Graham e no P/VP.'],
 dpa:['DPA (Dividendo por Ação)','Quanto cada ação recebeu de dividendos em 12 meses.','Preço × DY.','Usado no Bazin e no Gordon.'],
 liquidez:['Liquidez diária','Quanto dinheiro é negociado por dia na ação.','Volume financeiro médio diário.','Abaixo de R$ 1 milhão/dia: difícil entrar e sair sem mexer no preço. Para swing, prefira acima de R$ 5 mi.'],
 cap:['Valor de mercado','Quanto a bolsa diz que a empresa inteira vale.','Preço × total de ações.','Define o porte (Large, Mid, Small, Micro).'],
 balanco:['Balanço','Data do último balanço usado nos números.','Do snapshot dos Rankings (CVM).','Se estiver antigo, os indicadores podem não refletir a situação atual.'],
 rot:['Rotação setorial','Mostra para onde o dinheiro está indo: quais setores sobem e quais caem.','Retorno de cada setor ponderado pelo valor de mercado das ações, em 1 dia, 7 dias, 1 mês, 6 meses, 12 meses e no ano. Verde = alta, vermelho = queda; cor mais forte = movimento maior.','Setores verdes em vários prazos estão em tendência de alta. Toque num setor para ver só as ações dele no Radar.'],
 op:['Oportunidades claras','Ações que aparecem em mais de um radar ao mesmo tempo.','Estão em Distorções de valuation e também em Reprecificação, PEG ou Small caps ignoradas, sem risco elevado.','Vários sinais juntos reduzem o alarme falso. É a melhor lista para começar a estudar.'],
 rep:['Reprecificação','Empresas com lucro crescendo e preço ainda baixo.','Crescimento do lucro > 10%, ROIC > 10% e P/L < 20.','O mercado pode ainda não ter percebido a melhora: possível alta de preço à frente.'],
 dist:['Distorções de valuation','Ações muito mais baratas que as do próprio setor.','P/L abaixo da metade da mediana do setor.','Pode ser barganha ou problema sério (lucro que vai cair). Investigue o motivo antes de comprar.'],
 peg:['PEG < 1','Ações baratas para o ritmo em que o lucro cresce.','P/L ÷ crescimento médio do lucro em 3 anos menor que 1.','Combina preço baixo com crescimento. Crescimento passado não garante o futuro.'],
 ign:['Small caps ignoradas','Empresas pequenas e pouco negociadas, mas com boa nota.','Small/Micro, Crowded < 80% e nota ≥ 50.','Pouca gente acompanha, então preços podem estar errados. Atenção à liquidez.'],
 ris:['Riscos elevados','Empresas com dívida alta ou piorando.','DL/EBITDA > 3,5x, ou queda de mais de 10% no ano com DL/EBITDA > 2x.','Lista de alerta: evite ou exija desconto muito maior. Ficam fora dos Top 20.'],
 eixos:['Pilares da nota','As 8 áreas que formam a nota.','Qualidade: ROE, ROIC, ROCE, ROA, margens e giro · Valuation: P/L, EV/EBITDA, EV/EBIT, P/VP e P/Receita · Caixa: geração sobre o lucro e FCF yield · Solidez: dívida, liquidez e patrimônio · Crescimento: receita e lucro em 12 meses e em 5 anos · Estabilidade: volatilidade · Dividendos: o que foi pago em 12 meses · Momentum: 12 meses sem o último.','Quanto mais o desenho está cheio, mais equilibrada é a empresa. Um pilar murcho mostra o ponto fraco. A linha tracejada é a mediana do setor.'],
 pos:['Posição no setor','Em que percentil a empresa está entre os pares do setor.','Percentual de pares que ela supera naquela métrica.','100º pct = melhor do setor; 50º = no meio; 0º = pior.']};
const q=k=>GLOS[k]?'<button type="button" class="ap-q" data-ap-q="'+k+'" aria-label="O que é '+E(GLOS[k][0])+'">?</button>':'';
function cartaoQ(k){const g=GLOS[k];if(!g)return '';return '<div class="ap-qbox" role="dialog" aria-label="'+E(g[0])+'"><div class="ap-qcard"><header><h4>'+E(g[0])+'</h4><button type="button" class="ap-link" data-ap-qx>Fechar ✕</button></header>'+
 '<p><b>O que é</b>'+E(g[1])+'</p><p><b>Como é calculado</b>'+E(g[2])+'</p><p><b>Como ler</b>'+E(g[3])+'</p><button type="button" class="ap-link" data-ap-guia>Ver todos os termos</button></div></div>'}
/* v1478: a explicação do "?" abre no body, fora do #ap-root. Dentro da tela ela ficava atrás da barra inferior e o fim do texto era cortado. */
function qPortal(){let p=d.getElementById('ap-qportal');const root=d.getElementById('ap-root');if(!st.q||!GLOS[st.q]||!root){if(p){p.remove();const o=p._de;if(o&&d.contains(o))try{o.focus()}catch{}}return}if(!p){p=d.createElement('div');p.id='ap-qportal';p._de=d.activeElement;d.body.appendChild(p)}const cs=getComputedStyle(root);['--b','--b2','--ln','--am','--mu','--tx'].forEach(v=>{const x=cs.getPropertyValue(v);if(x)p.style.setProperty(v,x.trim())});const h=cartaoQ(st.q);if(p._h!==h){p.innerHTML=h;p._h=h;try{p.querySelector('[data-ap-qx]')?.focus({preventScroll:true})}catch{}}}
d.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&st.q&&d.getElementById('ap-qportal')){st.q='';render()}});
/* v1501 (§11): na ficha aberta de outra tela, Esc faz o mesmo que "← Voltar" (só sem nada por cima e fora de campo de texto). */
/* Captura na janela: confere antes que outra tela por cima (folha, Áurea, gráfico rápido…) se feche com o mesmo Esc. */
w.addEventListener('keydown',ev=>{if(ev.key!=='Escape'||!st.tk||!st.origem||st.q)return;
 if(ev.target?.closest?.('input,textarea,select,[contenteditable="true"]'))return;
 if([...d.querySelectorAll('#fa-sheet,[role="dialog"],[aria-modal="true"],.cxr-ov,#ap-qportal')].some(x=>x.getClientRects().length))return;
 const b=d.querySelector('#ap-root [data-ap-origem]');if(b&&b.getClientRects().length){ev.preventDefault();b.click()}},true);
d.addEventListener('diario:render',()=>{if(!d.getElementById('ap-root'))d.getElementById('ap-qportal')?.remove()});
function viewGuia(){const grupos=[['Comece por aqui',['nota','justo','pl','dy','roe','div_liq_ebitda']],['Preço justo',['graham','bazin','gordon','proprio']],['Valuation (preço)',['pvp','ev_ebitda','pegC','lpa','vpa','dpa']],
 ['Qualidade e crescimento',['roic','margem_liquida','fcf_yield','payout','g1','cagr3']],['Técnico e mercado',['momentum','mm200','rsi','crowded','liquidez','cap','porte']],['Radar',['rot','op','rep','dist','peg','ign','ris']],['Página do ativo',['eixos','pos','balanco']]];
 return '<div class="ap-guia"><section class="ap-card"><div class="ap-bar" style="justify-content:space-between;margin-bottom:8px"><h3 style="margin:0">Entenda os dados</h3><button type="button" class="btn s" data-an-sub="voltar_guia">← Fechar guia</button></div><p class="ap-mut">Como ler cada número das Análises, em linguagem simples. No Radar, na página do ativo e nas tabelas do computador, toque no <span class="ap-q">?</span> ao lado de um termo para ver a explicação. Nos cartões do celular, use esta lista.</p>'+
 '<ol class="ap-passos"><li><b>Filtre:</b> em Rankings, escolha uma tela pronta (ex.: Dividendos Saudáveis).</li><li><b>Priorize:</b> ordene pela Nota ou pelo Preço justo médio.</li><li><b>Investigue:</b> toque no ativo e veja Raio-X, preço justo e gráfico.</li><li><b>Registre:</b> crie uma Tese com alvo e critérios e acompanhe.</li></ol></section>'+
 grupos.map(([t,ks])=>'<section class="ap-card"><h3>'+t+'</h3><div class="ap-glos">'+ks.map(k=>{const g=GLOS[k];return '<details><summary>'+E(g[0])+'</summary><p><b>O que é</b>'+E(g[1])+'</p><p><b>Como é calculado</b>'+E(g[2])+'</p><p><b>Como ler</b>'+E(g[3])+'</p></details>'}).join('')+'</div></section>').join('')+'</div>'}

/* ---------- rankings ---------- */
function filtrados(){
 const f=st.f,q=f.q.trim().toUpperCase(),pr=PRESETS[f.preset],cust=f.cust||'',ab=f.abaixo||'',cart=cust?carteiraSet():null,obs=cust==='observados'?new Set(obsLista()):null;
 let l=st.rows.rows.filter(r=>(!q||r.ticker.includes(q)||r.empresa.toUpperCase().includes(q))&&(!f.setor||r.setor===f.setor)&&(!f.porte||r.porte===f.porte)&&
  (!f.nota||(r.nota??-1)>=f.nota)&&(!f.liq||(r.liquidez??0)>=f.liq)&&(!pr||pr.f(r))&&(!cust||custodiaOk(r.ticker,cust,cart,obs))&&(!ab||abaixoOk(r,ab)));
 const k=f.sort,dir=f.dir;
 l.sort((a,b)=>{let x=k==='ticker'||k==='setor'||k==='porte'?a[k]:valor(a,k),y=k==='ticker'||k==='setor'||k==='porte'?b[k]:valor(b,k);
  if(k==='anosLucro'){const t=r=>r.anosLucro==null?null:r.anosLucro/r.anosBal*100+Math.min(r.anosBal,20);x=t(a);y=t(b);if(x!=null&&x===y)return (b.nota??-1)-(a.nota??-1)}
  if(x==null&&y==null)return 0;if(x==null)return 1;if(y==null)return -1;return(typeof x==='string'?x.localeCompare(y):x-y)*dir});
 return l;
}
function valor(r,k){if(['graham','bazin','gordon','justo','proprio'].includes(k))return r[k]&&r.preco?r[k]/r.preco-1:null;return k==='balanco'?(r.balanco?Date.parse(r.balanco):null):r[k]}
function justoCel(v,p){if(v==null)return '<td class="ap-n">—</td>';const u=p?(v/p-1)*100:null;return '<td class="ap-n"><span class="ap-est">~'+fmt(v)+'</span><small class="'+cor(u)+'">'+sinal(u,0)+'</small></td>'}
function notaCel(n){if(n==null)return '<td>—</td>';const p=Math.round(n/4*100);return '<td><span class="ap-nota" style="--p:'+p+'">'+nt(n)+'</span></td>'}
function cel(r,k){
 switch(k){case 'nota':return notaCel(r.nota).replace('<td>','<td class="ap-c">');
  case 'cons':return '<td class="ap-n">'+(r.cons!=null?'<b>#'+r.cons+'</b><small class="ap-mut" style="display:block">'+Math.round((r.consPct||0)*100)+'% · '+r.consListas+'L</small>':'—')+'</td>';
  case 'plroe':return '<td class="ap-n">'+(r.plroe!=null?'<b>#'+r.plroe+'</b>':'—')+'</td>';
  case 'rkMag':return '<td class="ap-n">'+(r.rkMag!=null?'<b>#'+r.rkMag+'</b>':'—')+'</td>';
  case 'setor':return '<td class="ap-up">'+E(setorRow(r))+'</td>';case 'porte':return '<td>'+E(r.porte||'—')+'</td>';
  case 'crowded':return '<td class="ap-n"><span class="ap-pill'+(r.crowded>150?' hot':'')+'">'+(r.crowded==null?'—':fmt(r.crowded,0)+'%')+'</span></td>';
  case 'preco':return '<td class="ap-n">'+brl(r.preco)+(r.profit&&r.d1!=null?'<small class="'+cor(r.d1)+'"> '+sinal(r.d1,2)+'</small>':r.profitFechado?' <small class="ap-mut">Profit · FECHADO</small>':'')+'</td>';case 'graham':case 'bazin':case 'gordon':case 'justo':case 'proprio':return justoCel(r[k],r.preco);
  case 'pl':return '<td class="ap-n">'+(r.pl>0?fmt(r.pl,1)+'x':'—')+'</td>';
  case 'pvp':return '<td class="ap-n">'+(r.pvp>0?fmt(r.pvp,1)+'x':'—')+'</td>';
  case 'ev_ebitda':case 'div_liq_ebitda':return '<td class="ap-n">'+(r.isBanco||r[k]==null?'—':fmt(r[k],1)+'x')+'</td>';
  case 'anosLucro':return '<td class="ap-n">'+(r.anosLucro!=null?'<b>'+r.anosLucro+'</b> de '+r.anosBal:'—')+'</td>';
  case 'g1':case 'cagr3':return '<td class="ap-n '+cor(r[k])+'">'+sinal(r[k])+'</td>';case 'pegC':return '<td class="ap-n">'+fmt(r.pegC,2)+'</td>';case 'dy':return '<td class="ap-n">'+pct(r.dy)+(r.dyPago!=null?'<small class="ap-mut" style="display:block">pago '+pct(r.dyPago)+'</small>':'')+'</td>';case 'payout':case 'roe':case 'margem_liquida':return '<td class="ap-n">'+pct(r[k])+'</td>';case 'roic':case 'fcf_yield':return '<td class="ap-n">'+(r.isBanco?'—':pct(r[k]))+'</td>';
  case 'momentum':case 'mm200':return '<td class="ap-n '+cor(r[k])+'">'+sinal(r[k])+'</td>';case 'rsi':return '<td class="ap-n">'+fmt(r.rsi,0)+'</td>';
  case 'lpa':case 'vpa':case 'dpa':return '<td class="ap-n">'+fmt(r[k])+'</td>';case 'liquidez':return '<td class="ap-n">'+cmp(r.liquidez)+'</td>';
  case 'cap':return '<td class="ap-n">'+cmp(r.cap)+'</td>';case 'balanco':return '<td>'+E(String(r.balanco).slice(0,10)||'—')+'</td>'}
 const C=w.DiarioCatalogo,it=C?.item(k);return it?'<td class="ap-n">'+E(C.formata(it.u,r[k],r.f_score_de))+'</td>':'<td>—</td>'}
function cardMob(r){
 const u=r.justo&&r.preco?(r.justo/r.preco-1)*100:null,p=r.nota!=null?Math.round(r.nota/4*100):0;
 const rkPill=st.f.sort==='cons'&&r.cons!=null?'<span class="ap-pill ap-rk-pill">Cons. #'+r.cons+' ('+Math.round((r.consPct||0)*100)+'%)</span>':st.f.sort==='plroe'&&r.plroe!=null?'<span class="ap-pill ap-rk-pill">P/L×ROE #'+r.plroe+'</span>':st.f.sort==='anosLucro'&&r.anosLucro!=null?'<span class="ap-pill ap-rk-pill">Lucro em '+r.anosLucro+' de '+r.anosBal+' anos</span>':st.f.sort==='cresc5'&&r.cresc5!=null?'<span class="ap-pill ap-rk-pill">Receita '+sinal(r.cresc5,0)+' ao ano</span>':st.f.sort==='rkMag'&&r.rkMag!=null?'<span class="ap-pill ap-rk-pill">F. Mágica #'+r.rkMag+'</span>':(r.cons!=null?'<span class="ap-pill ap-rk-pill">Cons. #'+r.cons+'</span>':'');
 return '<article class="ap-mcard" data-ap-ativo="'+r.ticker+'">'+
  '<div class="ap-mc-top"><span class="ap-nota" style="--p:'+p+'">'+nt(r.nota)+'</span>'+
  '<div class="ap-mc-id"><b>'+logo(r.ticker)+r.ticker+(rkPill?' '+rkPill:'')+'</b><small>'+E(r.empresa||setorRow(r))+'</small></div>'+
  '<div class="ap-mc-px"><b>'+brl(r.preco)+'</b>'+(r.profit&&r.d1!=null?'<small class="'+cor(r.d1)+'">'+sinal(r.d1,2)+'</small>':r.profitFechado?'<small class="ap-mut">Profit · FECHADO</small>':u!=null?'<small class="'+cor(u)+'">Justo '+sinal(u,0)+'</small>':'')+'</div></div>'+
  '<div class="ap-mc-met"><span>P/L <b>'+(r.pl>0?fmt(r.pl,1)+'x':'—')+'</b></span><span>DY <b>'+pct(r.dy)+'</b></span><span>ROE <b>'+pct(r.roe)+'</b></span><span>'+(r.isBanco?'P/VP <b>'+(r.pvp>0?fmt(r.pvp,2)+'x':'—'):'DL/EB <b>'+(r.div_liq_ebitda==null?'—':fmt(r.div_liq_ebitda,1)+'x'))+'</b></span></div>'+gsSelo(r.ticker,'BR')+seloD(r,0,1)+'</article>';
}
const ETFS_B3=[
 {tk:'IVVB11',mkt:'BR',sym:'IVVB11.SA',nome:'iShares S&P 500 BRL',cat:'EUA · Dólar (B3)',tx:'0,23%',quad:'Crescimento ↑ · Dólar',desc:'Replica o S&P 500 com exposição cambial ao dólar na B3.'},
 {tk:'WRLD11',mkt:'BR',sym:'WRLD11.SA',nome:'Investo FTSE Global (VT)',cat:'Global · Dólar (B3)',tx:'0,30%',quad:'Crescimento ↑ · Diversificação',desc:'Mais de 9.000 empresas globais (EUA, Europa, Ásia e emergentes).'},
 {tk:'NASD11',mkt:'BR',sym:'NASD11.SA',nome:'Trend Nasdaq 100',cat:'Tech EUA · Dólar (B3)',tx:'0,30%',quad:'Crescimento ↑ · Juros ↓',desc:'As 100 maiores não-financeiras da Nasdaq em dólar na B3.'},
 {tk:'BOVA11',mkt:'BR',sym:'BOVA11.SA',nome:'iShares Ibovespa',cat:'Brasil · Ações (B3)',tx:'0,10%',quad:'Crescimento ↑ · Brasil',desc:'Replica o índice Ibovespa com altíssima liquidez na B3.'},
 {tk:'DIVO11',mkt:'BR',sym:'DIVO11.SA',nome:'It Now IDIV Dividendos',cat:'Brasil · Dividendos (B3)',tx:'0,50%',quad:'Estabilidade · Renda',desc:'Empresas pagadoras de dividendos da B3 (reinveste proventos).'},
 {tk:'SMAL11',mkt:'BR',sym:'SMAL11.SA',nome:'iShares Small Cap',cat:'Brasil · Small Caps (B3)',tx:'0,50%',quad:'Juros ↓ · Ciclo Local',desc:'Empresas menores da B3, mais sensíveis à queda da Selic.'},
 {tk:'GOLD11',mkt:'BR',sym:'GOLD11.SA',nome:'Trend Ouro (IAU)',cat:'Ouro · Proteção (B3)',tx:'0,30%',quad:'Inflação ↑ · Crise Geopolítica',desc:'Ouro físico em dólar — proteção clássica do All Weather de Dalio.'},
 {tk:'B5P211',mkt:'BR',sym:'B5P211.SA',nome:'It Now IMA-B5 P2',cat:'Renda Fixa · IPCA+ (B3)',tx:'0,20%',quad:'Inflação ↑ · Curto Prazo',desc:'Tesouro IPCA+ até 5 anos com alíquota fixa de 15% e sem come-cotas.'},
 {tk:'IMAB11',mkt:'BR',sym:'IMAB11.SA',nome:'It Now IMA-B',cat:'Renda Fixa · IPCA+ (B3)',tx:'0,25%',quad:'Inflação ↑ · Juros ↓',desc:'Cesta completa de NTN-Bs (Tesouro IPCA+ curto e longo).'},
 {tk:'HASH11',mkt:'BR',sym:'HASH11.SA',nome:'Hashdex Nasdaq Crypto',cat:'Cripto · Dólar (B3)',tx:'1,30%',quad:'Liquidez Global ↑',desc:'Cesta regulada na B3 liderada por Bitcoin e Ethereum.'},
 {tk:'IVV',mkt:'US',sym:'IVV',nome:'iShares Core S&P 500 ETF',cat:'EUA · S&P 500 (NYSE)',tx:'0,03%',quad:'Crescimento ↑ · S&P 500',desc:'As 500 maiores empresas americanas com taxa mínima institucional.'},
 {tk:'VOO',mkt:'US',sym:'VOO',nome:'Vanguard S&P 500 ETF',cat:'EUA · S&P 500 (NYSE)',tx:'0,03%',quad:'Crescimento ↑ · S&P 500',desc:'Referência Vanguard para o índice S&P 500 em dólar.'},
 {tk:'QQQ',mkt:'US',sym:'QQQ',nome:'Invesco QQQ (Nasdaq 100)',cat:'Tech EUA · Nasdaq',tx:'0,20%',quad:'Crescimento ↑ · Juros ↓',desc:'As 100 maiores empresas não-financeiras de tecnologia e inovação dos EUA.'},
 {tk:'VT',mkt:'US',sym:'VT',nome:'Vanguard Total World Stock',cat:'Global · Ações (NYSE)',tx:'0,07%',quad:'Crescimento ↑ · Global',desc:'Ações do mundo inteiro em um único ETF (EUA + desenvolvidos + emergentes).'},
 {tk:'SCHD',mkt:'US',sym:'SCHD',nome:'Schwab US Dividend Equity',cat:'EUA · Dividendos (NYSE)',tx:'0,06%',quad:'Estabilidade · Dividendos EUA',desc:'100 pagadoras americanas com histórico consistente de dividendos e caixa forte.'},
 {tk:'IAU',mkt:'US',sym:'IAU',nome:'iShares Gold Trust',cat:'Ouro · Proteção (NYSE)',tx:'0,25%',quad:'Inflação ↑ · Proteção Ouro',desc:'Lastreado em ouro físico nos EUA — hedge clássico contra inflação e risco sistêmico.'},
 {tk:'TLT',mkt:'US',sym:'TLT',nome:'iShares 20+ Year Treasury',cat:'Renda Fixa · Treasuries Longos',tx:'0,15%',quad:'Juros ↓ · Deflação',desc:'Títulos longos do Tesouro americano — proteção em recessões e cortes de juros do Fed.'},
 {tk:'SGOV',mkt:'US',sym:'SGOV',nome:'iShares 0-3 Month Treasury',cat:'Caixa Dólar · T-Bills',tx:'0,09%',quad:'Caixa · Juros Altos',desc:'Títulos curtíssimos do Tesouro americano (reserva de liquidez em dólar).'},
 {tk:'IBIT',mkt:'US',sym:'IBIT',nome:'iShares Bitcoin Trust',cat:'Cripto · Bitcoin Spot (Nasdaq)',tx:'0,25%',quad:'Liquidez Global ↑ · Bitcoin',desc:'ETF spot de Bitcoin da BlackRock negociado na Nasdaq.'},
 {tk:'EWZ',mkt:'US',sym:'EWZ',nome:'iShares MSCI Brazil',cat:'Brasil em Dólar (NYSE)',tx:'0,59%',quad:'Fluxo Gringo · Brasil USD',desc:'Principal termômetro do investidor estrangeiro para a bolsa brasileira.'}
];
const URL_ETFS_QUOTES='https://diario-trader.lucianosilva43567.workers.dev/v1/adrs';
let etfPromise=null;
async function carregarEtfs(forcar=false){
 if(etfPromise)return etfPromise;
 if(!forcar&&st.etfQuotes&&Object.keys(st.etfQuotes).length&&Date.now()-(st.etfLoadedAt||0)<5*60000)return st.etfQuotes;
 st.etfLoading=true;st.etfErr='';
 const syms=ETFS_B3.map(e=>e.sym).join(',');
 etfPromise=fetch(URL_ETFS_QUOTES+'?s='+encodeURIComponent(syms),{method:'GET',mode:'cors',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(14000)})
  .then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json()})
  .then(j=>{
   const map={};
   for(const it of j?.itens||[]){
    const s=String(it?.s||'').toUpperCase(),tk=s.replace(/\.SA$/,'');
    const px=N(it?.px??it?.regular?.px),chp=N(it?.chp??it?.regular?.chp);
    if(tk&&px!=null)map[tk]={px,d1:chp,at:it?.regular?.at||j?.consultedAt||''};
   }
   st.etfQuotes=map;st.etfLoadedAt=Date.now();st.etfConsultedAt=j?.consultedAt||'';
   return map;
  })
  .catch(e=>{st.etfErr=e.message||'Falha ao buscar cotações dos ETFs';return st.etfQuotes||{}})
  .finally(()=>{st.etfLoading=false;etfPromise=null;if(st.tab==='rankpro'&&st.rankTipo==='etfs'&&!st.tk)render()});
 return etfPromise;
}
function rankSwitcher(){
 return '<div class="ap-seg ap-seg-vis" role="group" aria-label="Classe de ativos">'+
  '<button type="button" class="'+(st.rankTipo==='acoes'?'on':'')+'" data-ap-ranktipo="acoes">Ações BR</button>'+
  '<button type="button" class="'+(st.rankTipo==='us'?'on':'')+'" data-ap-ranktipo="us">Ações EUA</button>'+
  '<button type="button" class="'+(st.rankTipo==='fiis'?'on':'')+'" data-ap-ranktipo="fiis">FIIs (B3)</button>'+
  '<button type="button" class="'+(st.rankTipo==='etfs'?'on':'')+'" data-ap-ranktipo="etfs">ETFs</button>'+
  '<button type="button" class="'+(st.rankTipo==='bdr'?'on':'')+'" data-ap-ranktipo="bdr">BDRs</button>'+
  '<button type="button" class="'+(st.rankTipo==='reit'?'on':'')+'" data-ap-ranktipo="reit">REITs</button></div>';
}
const PRESETS_US={
 quality:{n:'Quality Compounders',d:'ROIC ≥ 15%, ROE ≥ 18% e FCF Margin ≥ 10%',f:r=>N(r.roic)>=15&&N(r.roe)>=18&&(N(r.fcf_margin)===null||N(r.fcf_margin)>=10)},
 garp:{n:'GARP (PEG < 1,5)',d:'Forward P/E ≤ 28, PEG ≤ 1,5 e EPS Growth > 8%',f:r=>N(r.forward_pe??r.pl)>0&&N(r.forward_pe??r.pl)<=28&&N(r.peg_ratio)>0&&N(r.peg_ratio)<=1.5&&(N(r.eps_growth_yoy)===null||N(r.eps_growth_yoy)>8)},
 rule40:{n:'Rule of 40 (Tech)',d:'Crescimento Receita + FCF Margin ≥ 40%',f:r=>N(r.revenue_growth_yoy)!==null&&N(r.fcf_margin)!==null&&(N(r.revenue_growth_yoy)+N(r.fcf_margin))>=40},
 yield:{n:'Shareholder Yield',d:'Dividendos + Recompras ≥ 3,5%',f:r=>(N(r.total_shareholder_yield)??N(r.dividend_yield)??0)>=3.5},
 value:{n:'Deep Value US',d:'Forward P/E ≤ 15, EV/FCF ≤ 16 e ROIC ≥ 10%',f:r=>N(r.forward_pe??r.pl)>0&&N(r.forward_pe??r.pl)<=15&&(N(r.ev_fcf)===null||(N(r.ev_fcf)>0&&N(r.ev_fcf)<=16))&&(N(r.roic)===null||N(r.roic)>=10)}
};
function viewUsRank(){
 if(!st.usRows?.length&&!st.usLoading&&!st.usErr)setTimeout(()=>carregarUS(false),0);
 const sw='<div class="ap-bar" style="margin-bottom:10px">'+rankSwitcher()+'</div>';
 if(st.usLoading&&!st.usRows?.length)return sw+'<section class="ap-card ap-vazio"><p class="ap-mut">Carregando ações americanas (NYSE / Nasdaq)…</p></section>';
 if(!st.usRows?.length)return sw+'<section class="ap-card ap-vazio"><p>'+(E(st.usErr)||'Base americana ainda não carregada.')+'</p><button type="button" class="btn s" data-ap-usrf>Carregar EUA</button></section>';
 const uf=st.usF||(st.usF={q:'',preset:'',sort:'score',page:0});
 const usSort=uf.sort||'score';
 const usRk=rankingsUSV1519(st.usRows).map;
 const qTxt=String(uf.q||'').trim().toUpperCase();
 let list=st.usRows.filter(r=>r&&r.ticker&&(!qTxt||String(r.ticker).toUpperCase().includes(qTxt)||String(r.empresa||r.company_name||'').toUpperCase().includes(qTxt)||String(r.setor||r.sector||'').toUpperCase().includes(qTxt)));
 if(uf.preset&&PRESETS_US[uf.preset])list=list.filter(PRESETS_US[uf.preset].f);
 const scRaw=r=>N(r.score_quant_us??r.score_total??r.score);
 list=[...list].sort((a,b)=>{
  if(usSort==='cons'||usSort==='plroe'||usSort==='mag'||usSort==='rdy'){
   const ra=usRk.get(String(a.ticker).toUpperCase())?.[usSort]??null;
   const rb=usRk.get(String(b.ticker).toUpperCase())?.[usSort]??null;
   if(ra!=null&&rb!=null)return ra-rb;
   if(ra!=null)return -1;
   if(rb!=null)return 1;
  }
  const sa=scRaw(a),sb=scRaw(b);
  if(sa!=null&&sb!=null)return sb-sa;
  if(sb!=null)return 1;
  if(sa!=null)return -1;
  return (N(b.market_cap_usd)??0)-(N(a.market_cap_usd)??0);
 });
 const pg=50,tot=list.length,pages=Math.max(1,Math.ceil(tot/pg));
 uf.page=Math.max(0,Math.min(pages-1,Number(uf.page)||0));
 const top=list.slice(uf.page*pg,uf.page*pg+pg);
 const usd=v=>v==null?'—':'US$ '+Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
 const scNota=r=>{const s=scRaw(r);return s!=null?(s>4?(s/25).toFixed(1):s.toFixed(1)):'—'};
 return sw+
  '<div class="ap-bar ap-bar-top"><input type="search" placeholder="Buscar ticker ou empresa EUA (ex: AAPL, NVDA)…" value="'+E(uf.q||'')+'" data-ap-usq class="ap-busca"></div>'+
  '<div class="ap-meta-line"><div class="ap-meta-l">'+(st.usReference?'<small class="ap-mut">NYSE/Nasdaq · '+E(String(st.usReference).slice(0,10))+'</small>':'')+'<button type="button" class="ap-link" data-ap-usrf>↻ Atualizar EUA</button></div><div class="ap-meta-r"><span class="ap-mut ap-pag-info">'+(tot?uf.page*pg+1:0)+'–'+Math.min(tot,uf.page*pg+pg)+' de '+tot+'</span><button type="button" class="btn s ap-pag-b" data-ap-uspage="-1"'+(uf.page?'':' disabled')+'>‹</button><button type="button" class="btn s ap-pag-b" data-ap-uspage="1"'+(uf.page<pages-1?'':' disabled')+'>›</button></div></div>'+
  '<div class="ap-mpresets ap-rksort-bar" style="display:flex" aria-label="Ordenação de rankings EUA">'+[['score','Score EUA'],['cons','Consolidado'],['plroe','P/L × ROE'],['mag','Fórmula Mágica'],['rdy','Total Yield']].map(([k,lbl])=>'<button type="button" class="ap-chip'+(usSort===k?' on':'')+'" data-ap-ussort="'+k+'">'+lbl+'</button>').join('')+'</div>'+
  '<div class="ap-mpresets" style="display:flex" aria-label="Presets EUA">'+Object.entries(PRESETS_US).map(([k,p])=>'<button type="button" class="ap-chip'+(uf.preset===k?' on':'')+'" data-ap-uspreset="'+k+'" title="'+E(p.d)+'">'+E(p.n)+'</button>').join('')+'</div>'+
  '<div class="ap-mcards">'+(top.length?top.map(r=>{
   const px=pxUnico1652(r.ticker,'US',r.preco_referencia??r.preco??r.price),fu=w.DiarioDados?.fundamentosUS?.(r,px,w.DiarioConsensoBtc?.consenso_us?.[String(r.ticker).toUpperCase()]||null)||null,pe=fu?(fu.peProj??fu.pl):lim1652(r.forward_pe??r.pl,'pl'),roic=N(r.roic),fcfm=N(r.fcf_margin),tsy=fu?fu.tsy:N(r.total_shareholder_yield??r.dividend_yield),nota=scNota(r); // v1654: P/L projetado igual à ficha e ao Terminal // v1652: preço único (DiarioDados.preco, mercado US); retrato só como reserva
   const rk=usRk.get(String(r.ticker).toUpperCase())||null;
   const rkPill=usSort==='cons'&&rk?.cons!=null?'<span class="ap-pill ap-rk-pill">Cons. #'+rk.cons+' ('+Math.round((rk.consPct||0)*100)+'%)</span>':usSort==='plroe'&&rk?.plroe!=null?'<span class="ap-pill ap-rk-pill">P/L×ROE #'+rk.plroe+'</span>':usSort==='mag'&&rk?.mag!=null?'<span class="ap-pill ap-rk-pill">F. Mágica #'+rk.mag+'</span>':(rk?.cons!=null?'<span class="ap-pill ap-rk-pill">Cons. #'+rk.cons+'</span>':'');
   return '<article class="ap-mcard" data-ap-usabrir="'+E(r.ticker)+'"><div class="ap-mc-top"><span class="ap-nota" style="--p:'+(N(nota)?Math.min(100,N(nota)*25):50)+'">'+E(nota)+'</span><div class="ap-mc-id"><b>'+logo(r.ticker)+E(r.ticker)+(rkPill?' '+rkPill:'')+'</b><small>'+E(r.empresa||r.company_name||r.setor||'')+'</small></div><div class="ap-mc-px"><b>'+E(usd(px))+'</b><small class="ap-mut">'+E(r.setor||r.sector||'EUA')+'</small></div></div>'+
    '<div class="ap-mc-met"><span>Fwd P/E <b>'+(pe!=null?fmt(pe,1)+'x':'—')+'</b></span><span>ROIC <b>'+(roic!=null?pct(roic):'—')+'</b></span><span>FCF <b>'+(fcfm!=null?pct(fcfm):'—')+'</b></span><span>Yield <b>'+(tsy!=null?pct(tsy):'—')+'</b></span></div>'+gsSelo(r.ticker,'US')+seloD(r,1,1)+'</article>';
  }).join(''):'<p class="ap-card ap-vazio ap-mut">Nenhuma ação americana passa nesses filtros.</p>')+'</div>'+
  '<div class="ap-scroll ap-fii-desk"><table class="ap-t"><thead><tr><th class="ap-stk">Ativo EUA</th><th>Setor</th><th class="ap-n">Nota</th><th class="ap-n'+(usSort==='cons'?' on':'')+'" data-ap-ussort="cons">Consolidado</th><th class="ap-n'+(usSort==='plroe'?' on':'')+'" data-ap-ussort="plroe">P/L × ROE</th><th class="ap-n">Preço</th><th class="ap-n">Fwd P/E</th><th class="ap-n">PEG</th><th class="ap-n">ROIC</th><th class="ap-n">FCF Marg.</th><th class="ap-n">Total Yield</th><th class="ap-n">Mom 12m</th></tr></thead><tbody>'+
  (top.length?top.map(r=>{const rk=usRk.get(String(r.ticker).toUpperCase())||null;return '<tr data-ap-usabrir="'+E(r.ticker)+'"><td class="ap-stk">'+logo(r.ticker)+'<b>'+E(r.ticker)+'</b><small>'+E(r.empresa||r.company_name||'')+'</small>'+gsSelo(r.ticker,'US')+seloD(r,1,1)+'</td><td>'+E(r.setor||r.sector||'—')+'</td><td class="ap-n"><b>'+E(scNota(r))+'</b></td><td class="ap-n">'+(rk?.cons!=null?'<b>#'+rk.cons+'</b><small class="ap-mut" style="display:block">'+Math.round((rk.consPct||0)*100)+'% · '+rk.consListas+'L</small>':'—')+'</td><td class="ap-n">'+(rk?.plroe!=null?'<b>#'+rk.plroe+'</b>':'—')+'</td><td class="ap-n">'+E(usd(pxUnico1652(r.ticker,'US',r.preco_referencia??r.preco??r.price)))+'</td><td class="ap-n">'+(lim1652(r.forward_pe??r.pl,'pl')!=null?fmt(lim1652(r.forward_pe??r.pl,'pl'),1)+'x':'—')+'</td><td class="ap-n">'+(N(r.peg_ratio)!=null?fmt(N(r.peg_ratio),2):'—')+'</td><td class="ap-n">'+(N(r.roic)!=null?pct(N(r.roic)):'—')+'</td><td class="ap-n">'+(N(r.fcf_margin)!=null?pct(N(r.fcf_margin)):'—')+'</td><td class="ap-n">'+(N(r.total_shareholder_yield??r.dividend_yield)!=null?pct(N(r.total_shareholder_yield??r.dividend_yield)):'—')+'</td><td class="ap-n '+cor(N(r.momentum_12_1))+'">'+sinal(N(r.momentum_12_1),1)+'</td></tr>';}).join(''):'<tr><td colspan="12" class="ap-vazio">Nenhuma ação americana passa nesses filtros.</td></tr>')+'</tbody></table></div>'+selBarra1525('us')+t10Html('us');
}
function viewEtfsRank(){
 if(!st.etfQuotes&&!st.etfLoading&&!st.etfErr)setTimeout(()=>carregarEtfs(false),0);
 const P=pf(),Q=st.etfQuotes||{},mktF=st.etfMkt||'';
 const usd=v=>v==null?'—':'US$ '+Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
 const fmtPx=(r)=>r.px==null?'—':(r.mkt==='US'?usd(r.px):brl(r.px));
 const lista=ETFS_B3.filter(e=>!mktF||e.mkt===mktF);
 const rows=lista.map(e=>{
  const pLive=e.mkt==='BR'?(P[e.tk]||(typeof CQ==='object'&&CQ?.d?.[e.tk])||null):null;
  const q=Q[e.tk]||null;
  // v1652: preço único (DiarioDados.preco); Profit/CQ/lista dos ETFs só como reserva.
  const u=precoUnico1652(e.tk,e.mkt);
  const px=N(u?.px)>0?N(u.px):N(pLive?.ult??pLive?.px??q?.px),d1=N(u?.px)>0&&N(u?.d1)!=null?N(u.d1):N(pLive?.var??pLive?.d1??q?.d1);
  return {...e,px,d1};
 });
 const nBr=ETFS_B3.filter(e=>e.mkt==='BR').length,nUs=ETFS_B3.filter(e=>e.mkt==='US').length;
 return '<div class="ap-bar" style="margin-bottom:10px">'+rankSwitcher()+'</div>'+
  '<div class="ap-meta-line"><div class="ap-meta-l"><div class="ap-mpresets" style="display:flex;margin:0" aria-label="Mercado ETFs">'+
  [['','Todos ('+ETFS_B3.length+')'],['BR','B3 ('+nBr+')'],['US','EUA ('+nUs+')']].map(([k,t])=>'<button type="button" class="ap-chip'+(mktF===k?' on':'')+'" data-ap-etfmkt="'+k+'">'+t+'</button>').join('')+
  '</div></div><div class="ap-meta-r">'+(st.etfLoading?'<small class="ap-mut">Atualizando…</small>':'<button type="button" class="ap-link" data-ap-etfrf>↻ Preços</button>')+'</div></div>'+
  '<p class="ap-mut ap-leg">ETFs líquidos da B3 e EUA (NYSE/Nasdaq) alinhados aos 4 quadrantes do All Weather (Dalio). Toque em Conselho para consultar Dalio &amp; Markowitz.</p>'+
  '<div class="ap-mcards">'+rows.map(r=>'<article class="ap-mcard"><div class="ap-mc-top"><div class="ap-mc-id"><b>'+logo(r.tk)+E(r.tk)+'</b><small>'+E(r.nome)+' · '+E(r.cat)+'</small></div><div class="ap-mc-px"><b>'+fmtPx(r)+'</b>'+(r.d1!=null?'<small class="'+cor(r.d1)+'">'+sinal(r.d1,2)+'</small>':'')+'</div></div><div class="ap-mc-met"><span>Taxa adm <b>'+E(r.tx)+'</b></span><span>Quadrante <b>'+E(r.quad)+'</b></span></div><p class="ap-mut" style="margin:6px 0 8px;font-size:12px">'+E(r.desc)+'</p><button type="button" class="btn s" data-ap-etf-conselho="'+E(r.tk)+'">✦ Avaliar com Dalio &amp; Markowitz</button></article>').join('')+'</div>'+
  '<div class="ap-scroll ap-fii-desk"><table class="ap-t"><thead><tr><th class="ap-stk">ETF</th><th>Categoria</th><th class="ap-n">Cotação</th><th class="ap-n">Var.</th><th class="ap-n">Taxa</th><th>Quadrante All Weather</th><th>Ação</th></tr></thead><tbody>'+
  rows.map(r=>'<tr><td class="ap-stk">'+logo(r.tk)+'<b>'+E(r.tk)+'</b><small>'+E(r.nome)+'</small></td><td>'+E(r.cat)+'</td><td class="ap-n">'+fmtPx(r)+'</td><td class="ap-n '+cor(r.d1)+'">'+(r.d1!=null?sinal(r.d1,2):'—')+'</td><td class="ap-n">'+E(r.tx)+'</td><td>'+E(r.quad)+'</td><td><button type="button" class="btn s" data-ap-etf-conselho="'+E(r.tk)+'">✦ Conselho</button></td></tr>').join('')+'</tbody></table></div>';
}
function viewFiisRank(){
 const sw='<div class="ap-bar" style="margin-bottom:10px">'+rankSwitcher()+'<button type="button" class="btn s" data-ap-fiirf>↻ Atualizar FIIs</button></div>';
 if(st.fiiLoading&&!st.fiis?.rows?.length)return sw+'<section class="ap-card ap-vazio"><p class="ap-mut">Carregando Fundos Imobiliários da B3…</p></section>';
 if(!st.fiis?.rows?.length)return sw+'<section class="ap-card ap-vazio"><p>'+(E(st.fiiErr)||'FIIs ainda não carregados.')+'</p><button type="button" class="btn s" data-ap-fiirf>Carregar FIIs</button></section>';
 const f=st.fiiF,qTxt=String(f.q||'').trim().toUpperCase(),ntnb=ntnbRef();
 let list=st.fiis.rows.filter(r=>(!f.tipo||r.tipo===f.tipo)&&(!f.liq||(r.liquidez||0)>=f.liq)&&(!qTxt||r.ticker.includes(qTxt)||String(r.segmento||'').toUpperCase().includes(qTxt)));
 if(f.preset==='pvp')list=list.filter(r=>r.p_vp>0.3).sort((a,b)=>(a.p_vp||99)-(b.p_vp||99));
 else if(f.preset==='dy')list=list.filter(r=>r.dy>0&&r.dy<=17.5).sort((a,b)=>(b.dy||0)-(a.dy||0));
 else if(f.preset==='liq')list=list.sort((a,b)=>(b.liquidez||0)-(a.liquidez||0));
 else list=list.sort((a,b)=>(b.score||0)-(a.score||0)||(b.liquidez||0)-(a.liquidez||0));
 const top=list.slice(0,60);
 const presets=[['score','🏆 Score FII'],['pvp','🏷️ Menor P/VP'],['dy','💰 Maior DY (s/ armadilha)'],['liq','💧 Maior Liquidez']];
 const tipos=['','Tijolo','Papel','Híbrido','FOF'];
 return sw+'<div class="ap-bar" style="gap:6px;flex-wrap:wrap;margin-bottom:8px">'+
  '<input type="search" placeholder="Buscar FII (ex.: HGLG11, MXRF11)…" value="'+E(f.q)+'" data-ap-fiif="q" class="ap-busca">'+
  '<select data-ap-fiif="liq">'+[[0,'Liquidez: qualquer'],[200000,'Liq ≥ R$ 200k'],[500000,'Liq ≥ R$ 500k'],[1000000,'Liq ≥ R$ 1 mi']].map(([v,t])=>'<option value="'+v+'"'+(Number(f.liq)===v?' selected':'')+'>'+t+'</option>').join('')+'</select></div>'+
  '<div class="ap-mpresets" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">'+presets.map(([k,t])=>'<button type="button" class="ap-chip'+(f.preset===k?' on':'')+'" data-ap-fiipreset="'+k+'">'+t+'</button>').join('')+'</div>'+
  '<div class="ap-mpresets" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">'+tipos.map(t=>'<button type="button" class="ap-chip'+(f.tipo===t?' on':'')+'" data-ap-fiitipo="'+t+'">'+(t||'Todos ('+st.fiis.rows.length+')')+'</button>').join('')+'</div>'+
  '<p class="ap-mut ap-leg">Score FII (0–100) separa Tijolo vs Papel · Spread sobre NTN-B ('+fmt(ntnb,1)+'%) · Trava anti-Yield Trap (DY &gt; 17,5%) · Toque no FII para abrir ficha e Número Mágico.</p>'+
  '<div class="ap-mcards">'+(top.length?top.map(r=>'<article class="ap-mcard" data-ap-fiisel="'+E(r.ticker)+'"><div class="ap-mc-top"><span class="ap-nota" style="--p:'+r.score+'">'+r.score+'</span><div class="ap-mc-id"><b>'+logo(r.ticker)+E(r.ticker)+'</b><small>'+E(r.tipo)+' · '+E(r.segmento)+'</small></div><div class="ap-mc-px"><b>'+brl(r.cotacao)+'</b><small class="'+(r.p_vp<1?'ap-g':r.p_vp>1.05?'ap-r':'')+'">P/VP '+fmt(r.p_vp,2)+'</small></div></div><div class="ap-mc-met"><span>DY 12m <b>'+pct(r.dy)+'</b></span><span>Spread <b>'+sinal(r.spread_ntnb,1)+'</b></span><span>Vacância <b>'+(r.tipo==='Tijolo'&&r.vacancia!=null?fmt(r.vacancia,1)+'%':'—')+'</b></span><span>Liq <b>'+cmp(r.liquidez)+'</b></span></div></article>').join(''):'<p class="ap-card ap-vazio ap-mut">Nenhum FII passa nesses filtros.</p>')+'</div>'+
  '<div class="ap-scroll ap-fii-desk"><table class="ap-t"><thead><tr><th class="ap-stk">FII</th><th>Tipo</th><th class="ap-n">Score</th><th class="ap-n">Cotação</th><th class="ap-n">P/VP</th><th class="ap-n">DY 12m</th><th class="ap-n">Spread NTN-B</th><th class="ap-n">Vacância</th><th class="ap-n">Liquidez</th><th>Sinal</th></tr></thead><tbody>'+
  (top.length?top.map(r=>'<tr data-ap-fiisel="'+E(r.ticker)+'"><td class="ap-stk">'+logo(r.ticker)+'<b>'+E(r.ticker)+'</b><small>'+E(r.segmento)+'</small></td><td>'+E(r.tipo)+'</td><td class="ap-n"><b>'+r.score+'</b></td><td class="ap-n">'+brl(r.cotacao)+'</td><td class="ap-n '+(r.p_vp<1?'ap-g':r.p_vp>1.05?'ap-r':'')+'">'+fmt(r.p_vp,2)+'</td><td class="ap-n '+(r.dy>17.5?'ap-r':'ap-g')+'">'+pct(r.dy)+'</td><td class="ap-n '+cor(r.spread_ntnb)+'">'+sinal(r.spread_ntnb,2)+'</td><td class="ap-n">'+(r.tipo==='Tijolo'&&r.vacancia!=null?fmt(r.vacancia,1)+'%':'—')+'</td><td class="ap-n">'+cmp(r.liquidez)+'</td><td>'+E((r.alertas?.[0]?'⚠ '+r.alertas[0]:r.selos?.[0])||'—')+'</td></tr>').join(''):'<tr><td colspan="10" class="ap-vazio">Nenhum FII passa nesses filtros.</td></tr>')+'</tbody></table></div>';
}
function viewRank(){
 if(st.rankTipo==='us')return viewUsRank();
 if(st.rankTipo==='fiis'){if(!st.fiis&&!st.fiiLoading&&!st.fiiErr)setTimeout(()=>carregarFiis(false),0);return viewFiisRank();}
 if(st.rankTipo==='etfs')return viewEtfsRank();
 if(st.rankTipo==='bdr'||st.rankTipo==='reit')return '<div class="ap-bar" style="margin-bottom:10px">'+rankSwitcher()+'</div>'+(w.DiarioRankBdrReit?.view(st.rankTipo)||'<p class="ap-mut">Módulo não carregado.</p>');
 const f=st.f,l=filtrados(),tot=l.length,pg=f.pg,pages=Math.max(1,Math.ceil(tot/pg));if(f.page>=pages)f.page=0;
 const pag=l.slice(f.page*pg,f.page*pg+pg),setores=Object.keys(st.rows.porSetor).sort(),cols=colsAtivas();
 const nFilt=[f.preset,f.setor,f.porte,f.nota>0,f.liq>0,f.q.trim(),f.cust,f.abaixo].filter(Boolean).length;
 const desk=(w.innerWidth||1024)>=900;
 const TXT=['setor','porte','balanco'],th=(k,t)=>'<th data-ap-sort="'+k+'" class="'+(f.sort===k?'on ':'')+(TXT.includes(k)?'':k==='nota'?'ap-c':'ap-n')+'">'+t+(f.sort===k?(f.dir<0?' ▾':' ▴'):'')+q(k)+'</th>';
 const rkSortBar='<div class="ap-mpresets ap-rksort-bar" style="display:flex" aria-label="Rankings rápidos">'+[['nota','Nota'],['cons','Consolidado'],['plroe','P/L × ROE'],['rkMag','Fórmula Mágica'],['dy','Dividendos'],['anosLucro','Sempre com lucro'],['cresc5','Crescimento em 5 anos']].map(([k,lbl])=>'<button type="button" class="ap-chip'+(f.sort===k?' on':'')+'" data-ap-rksort="'+k+'">'+lbl+'</button>').join('')+'</div>'+(f.sort==='cresc5'?'<p class="ap-mut ap-leg">Ordem pela receita, só de quem também aumentou o lucro: último balanço anual contra o de 5 anos antes. Compras de outras empresas entram na conta, e a inflação não é descontada. Fora quem lucrava menos de R$ 10 milhões.</p>':f.sort==='anosLucro'?'<p class="ap-mut ap-leg">Balanços anuais da CVM desde 2016. No empate, vence a maior nota.</p>':'');
 const mobPresets='<div class="ap-mpresets" aria-label="Presets rápidos">'+Object.entries(PRESETS).map(([k,p])=>'<button type="button" class="ap-chip'+(f.preset===k?' on':'')+'" data-ap-preset="'+k+'">'+p.n+'</button>').join('')+'</div>';
 const sw='<div class="ap-bar" style="margin-bottom:10px">'+rankSwitcher()+'</div>';
 return sw+'<div class="ap-rank"><aside class="ap-filtros"><details'+(desk?' open':'')+'><summary><span class="ap-fsum-l">Filtros'+(nFilt?' <span class="ap-fbadge">'+nFilt+'</span>':'')+'</span>'+(nFilt?'<button type="button" class="ap-link" data-ap-limpar>Limpar</button>':'')+'</summary>'+
  '<div class="ap-presets-desk"><p class="ap-lbl">Perfis por gestor</p>'+Object.entries(PRESETS).map(([k,p])=>'<button type="button" class="ap-preset'+(f.preset===k?' on':'')+'" data-ap-preset="'+k+'"><b>'+p.n+'</b><small>'+p.d+'</small></button>').join('')+'</div>'+
  '<label class="ap-lbl">Setor<select data-ap-f="setor"><option value="">Todos</option>'+setores.map(s=>'<option value="'+E(s)+'"'+(f.setor===s?' selected':'')+'>'+E(setorPT(s))+'</option>').join('')+'</select></label>'+
  '<label class="ap-lbl">Porte<select data-ap-f="porte"><option value="">Todos</option>'+['Large','Mid','Small','Micro'].map(s=>'<option'+(f.porte===s?' selected':'')+'>'+s+'</option>').join('')+'</select></label>'+
  '<label class="ap-lbl">Nota mínima <b>'+nt(f.nota)+'</b><input type="range" min="0" max="4" step=".25" value="'+f.nota+'" data-ap-f="nota"></label>'+
  '<label class="ap-lbl">Liquidez diária mínima<select data-ap-f="liq">'+[[0,'Qualquer'],[1e5,'R$ 100 mil'],[1e6,'R$ 1 mi'],[5e6,'R$ 5 mi'],[2e7,'R$ 20 mi']].map(([v,t])=>'<option value="'+v+'"'+(Number(f.liq)===v?' selected':'')+'>'+t+'</option>').join('')+'</select></label>'+
  '<label class="ap-lbl">Custódia<select data-ap-f="cust">'+[['','Todos'],['carteira','Na minha carteira'],['fora','Fora da carteira'],['observados','Só observados (★)']].map(([v,t])=>'<option value="'+v+'"'+((f.cust||'')===v?' selected':'')+'>'+t+'</option>').join('')+'</select></label>'+
  '<label class="ap-lbl">Abaixo do preço justo por<select data-ap-f="abaixo">'+[['','Qualquer'],['proprio','Teto próprio (Novo Bazin)'],['bazin','Bazin'],['graham','Graham'],['gordon','Gordon'],['justo','Preço justo médio']].map(([v,t])=>'<option value="'+v+'"'+((f.abaixo||'')===v?' selected':'')+'>'+t+'</option>').join('')+'</select></label>'+
  '<div class="ap-mob-only ap-mob-tools"><label class="ap-lbl">Ativos por página<select data-ap-f="pg">'+[30,50,100].map(n=>'<option value="'+n+'"'+(pg===n?' selected':'')+'>'+n+'/pág</option>').join('')+'</select></label><div class="ap-mob-tools-row"><button type="button" class="btn s" data-ap-csv>Exportar CSV</button></div></div>'+
  '</details></aside><section class="ap-tabela"><div class="ap-bar ap-bar-top"><input type="search" placeholder="Buscar ticker ou empresa…" value="'+E(f.q)+'" data-ap-f="q" class="ap-busca">'+
  '<div class="ap-seg" role="group" aria-label="Modo de colunas"><button type="button" class="'+(st.colMode==='essencial'?'on':'')+'" data-ap-colmode="essencial">Essencial</button><button type="button" class="'+(st.colMode!=='essencial'?'on':'')+'" data-ap-colmode="completo">Completo</button></div>'+
  '<details class="ap-cols"><summary class="btn s">Colunas</summary><div>'+COLS.map(c=>'<label><input type="checkbox" data-ap-col="'+c[0]+'"'+(vis.includes(c[0])?' checked':'')+'> '+c[1]+'</label>').join('')+'</div></details>'+
  '<select class="ap-desk-only" data-ap-f="pg">'+[30,50,100].map(n=>'<option value="'+n+'"'+(pg===n?' selected':'')+'>'+n+'/pág</option>').join('')+'</select>'+
  '<button type="button" class="btn s ap-desk-only" data-ap-csv>CSV</button></div>'+
  '<div class="ap-meta-line"><div class="ap-meta-l">'+(st.nProfit?'<span class="ap-tag st-ativa">Profit · '+st.nProfit+'</span>':'')+(st.snapshotEm?'<small class="ap-mut">Fundamentos '+E(new Date(st.snapshotEm).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}))+'</small>':'')+(st.precoMaisNovo1651?'<small class="ap-mut"> · Preços '+E(new Date(st.precoMaisNovo1651).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}))+'</small>':'')+'<button type="button" class="ap-link" data-ap-profit-refresh title="Revalidar cotações Profit e base do Research">↻ Preços</button></div>'+
  '<div class="ap-meta-r"><span class="ap-mut ap-pag-info">'+(tot?f.page*pg+1:0)+'–'+Math.min(tot,f.page*pg+pg)+' de '+tot+'</span><button type="button" class="btn s ap-pag-b" data-ap-page="-1"'+(f.page?'':' disabled')+'>‹</button><button type="button" class="btn s ap-pag-b" data-ap-page="1"'+(f.page<pages-1?'':' disabled')+'>›</button></div></div>'+
  rkSortBar+
  mobPresets+selBarra1525('br')+
  '<p class="ap-mut ap-leg">~ = estimado no aparelho (Graham · Bazin · Gordon) · Nota de 0 a 100, oito pilares de peso igual · Crowded = giro ÷ mediana</p>'+
  '<div class="ap-mcards">'+(pag.length?pag.map(cardMob).join(''):'<p class="ap-card ap-vazio ap-mut">Nenhum ativo passa nesses filtros.</p>')+'</div>'+
  '<div class="ap-scroll'+(st.colMode!=='essencial'?' ap-scroll-fade':'')+'"><table class="ap-t"><thead><tr><th class="ap-stk" data-ap-sort="ticker">Ativo</th>'+cols.map(c=>th(c[0],c[1])).join('')+'</tr></thead><tbody>'+
  (pag.length?pag.map(r=>'<tr data-ap-ativo="'+r.ticker+'"><td class="ap-stk">'+logo(r.ticker)+'<b>'+r.ticker+'</b><small>'+E(r.empresa)+'</small>'+gsSelo(r.ticker,'BR')+seloD(r,0,1)+'</td>'+cols.map(c=>cel(r,c[0])).join('')+'</tr>').join(''):
   '<tr><td colspan="'+(cols.length+1)+'" class="ap-vazio">Nenhum ativo passa nesses filtros.</td></tr>')+'</tbody></table></div>'+bt19RankBlocoHtml()+t10Html('br')+'</section></div>';
}
function csv(){const cols=colsAtivas(),l=filtrados(),q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
 const lin=[['Ticker','Empresa',...cols.map(c=>c[1])].map(q).join(';')].concat(l.map(r=>[r.ticker,r.empresa,...cols.map(c=>{const v=['setor','porte','balanco'].includes(c[0])?r[c[0]]:r[c[0]];return typeof v==='number'?String(Math.round(v*100)/100).replace('.',','):v})].map(q).join(';')));
 const a=d.createElement('a');a.href=URL.createObjectURL(new Blob(['﻿'+lin.join('\n')],{type:'text/csv;charset=utf-8'}));a.download='rankings-'+new Date().toISOString().slice(0,10)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}

/* ---------- radar ---------- */
function listasRadar(){
 const D=st.rows,pf=st.radarPorte,sf=st.radarSetor,base=D.rows.filter(r=>(!pf||r.porte===pf)&&(!sf||r.setor===sf)&&r.preco);
 const risco=r=>(r.div_liq_ebitda!=null&&r.div_liq_ebitda>3.5)||(r.momentum!=null&&r.momentum<-10&&r.div_liq_ebitda!=null&&r.div_liq_ebitda>2);
 const dist=base.filter(r=>r.pl>0&&D.medPL[r.setor]&&r.pl<D.medPL[r.setor]*.5),rep=base.filter(r=>r.g1>10&&r.roic>10&&r.pl>0&&r.pl<20),
  peg=base.filter(r=>r.pegC>0&&r.pegC<1),ign=base.filter(r=>(r.porte==='Small'||r.porte==='Micro')&&r.crowded!=null&&r.crowded<80&&(r.nota??0)>=2),
  ris=base.filter(risco),sD=new Set(dist.map(r=>r.ticker)),outros=new Set([...rep,...peg,...ign].map(r=>r.ticker)),
  op=base.filter(r=>sD.has(r.ticker)&&outros.has(r.ticker)&&!risco(r)),ok=base.filter(r=>!risco(r));
 const top=(l,k,asc)=>l.filter(r=>r[k]!=null&&(k!=='pl'||r.pl>0)&&(k!=='dy'||r.dy>0)).sort((a,b)=>asc?a[k]-b[k]:b[k]-a[k]).slice(0,20);
 return {op,rep,dist,peg,ign,ris,tops:[['Top Value (P/L)','Menor P/L',top(ok,'pl',1),r=>fmt(r.pl,1)+'x'],['Top Quality (ROE)','Maior ROE',top(ok,'roe'),r=>pct(r.roe)],
  ['Top dividendos','Mais pagou em 12 meses',top(ok,'dyNota'),r=>pct(r.dyNota)],['Top Crowded','Mais negociadas vs porte',top(ok,'crowded'),r=>fmt(r.crowded,0)+'%']]};
}
function cardsLista(t,desc,l,met,tone,k){
 if(!l.length)return '<section class="ap-lista ap-lista-empty'+(tone?' '+tone:'')+'"><h3>'+t+q(k)+' <span>(0)</span></h3><p class="ap-mut">Nenhum ativo detectado no filtro atual.</p></section>';
 return '<section class="ap-lista'+(tone?' '+tone:'')+'"><header><h3>'+t+q(k)+' <span>('+l.length+')</span></h3><p>'+desc+'</p></header><div class="ap-chips">'+
  l.slice(0,80).map(r=>'<button type="button" data-ap-ativo="'+r.ticker+'"><b>'+logo(r.ticker)+r.ticker+'</b><small>'+E(setorRow(r))+'</small><em>'+met(r)+'</em></button>').join('')+'</div></section>';
}
const PER=[['1D',1],['7D',5],['1M',21],['6M',126],['12M',252],['YTD',0]];
function retornos(cl){if(!cl?.length)return null;const u=cl[cl.length-1].c,ano=String(new Date().getFullYear()),o={};
 for(const[k,n]of PER){let b;if(k==='YTD'){const i=cl.findIndex(x=>x.d.startsWith(ano));b=i>0?cl[i-1].c:i===0?cl[0].c:null}else b=cl.length>n?cl[cl.length-1-n].c:null;o[k]=b?(u/b-1)*100:null}return o}
async function rotacao(){
 if(st.rotLoading||!st.rows||!w.DiarioTecnico?.serie)return;st.rotLoading=true;render();
 const set=[];for(const[s,l]of Object.entries(st.rows.porSetor)){l.filter(r=>r.cap&&r.liquidez>2e6).sort((a,b)=>b.cap-a.cap).slice(0,6).forEach(r=>set.push([s,r]))}
 const res={};let i=0;const worker=async()=>{while(i<set.length){const[s,r]=set[i++];try{const sr=await w.DiarioTecnico.serie(r.ticker,'br'),ret=retornos(sr?.closes);if(ret)(res[s]=res[s]||[]).push([r.cap,ret])}catch{}}};
 await Promise.all([1,2,3,4].map(worker));
 const out={};for(const[s,l]of Object.entries(res)){const o={n:st.rows.porSetor[s].length};for(const[k]of PER){const v=l.filter(x=>x[1][k]!=null),tw=v.reduce((a,x)=>a+x[0],0);o[k]=tw?v.reduce((a,x)=>a+x[0]*x[1][k],0)/tw:null}out[s]=o}
 st.rot={at:Date.now(),s:out};ls.set(K_ROT,st.rot);st.rotLoading=false;render();
}
function heat(v,max){if(v==null)return '';const a=Math.min(1,Math.abs(v)/(max||1))*.50+.07;return 'background:rgba('+(v>=0?'16,185,129':'239,68,68')+','+a.toFixed(2)+')'}
function radarFiisHtml(){
 if(!st.fiis?.rows?.length){if(!st.fiiLoading&&!st.fiiErr)setTimeout(()=>carregarFiis(false),0);return '<section class="ap-card" style="margin-top:12px"><h3 style="margin:0 0 4px">Radar de FIIs (B3)</h3><p class="ap-mut">Carregando oportunidades em Fundos Imobiliários…</p></section>';}
 const base=st.fiis.rows.filter(r=>(r.liquidez||0)>=500000);
 const tijDesc=base.filter(r=>r.tipo==='Tijolo'&&r.p_vp>=0.65&&r.p_vp<=0.93&&(r.vacancia==null||r.vacancia<=10)&&r.dy>=7.5&&r.dy<=16.5).sort((a,b)=>b.score-a.score).slice(0,12);
 const papBom=base.filter(r=>r.tipo==='Papel'&&r.p_vp>=0.88&&r.p_vp<=1.03&&r.dy>=10&&r.dy<=16.5).sort((a,b)=>b.score-a.score).slice(0,12);
 const armad=base.filter(r=>(r.dy>17.5)||(r.tipo==='Tijolo'&&r.vacancia>18)).sort((a,b)=>(b.dy||0)-(a.dy||0)).slice(0,12);
 const chip=(l,met,tone,t,desc)=>'<section class="ap-lista'+(tone?' '+tone:'')+'"><header><h3>'+t+' <span>('+l.length+')</span></h3><p>'+desc+'</p></header>'+(l.length?'<div class="ap-chips">'+l.map(r=>'<button type="button" data-ap-fiiabrir="'+E(r.ticker)+'"><b>'+logo(r.ticker)+E(r.ticker)+'</b><small>'+E(r.tipo)+' · P/VP '+fmt(r.p_vp,2)+'</small><em>'+met(r)+'</em></button>').join('')+'</div>':'<p class="ap-mut">Nenhum FII neste critério agora.</p>')+'</section>';
 return '<h3 class="ap-h" style="margin-top:16px">Radar de FIIs <small>Tijolo vs Papel · liquidez ≥ R$ 500k/dia</small></h3>'+
  chip(tijDesc,r=>'DY '+pct(r.dy)+' · Vac '+(r.vacancia!=null?fmt(r.vacancia,0)+'%':'—'),'dest','Tijolo com desconto + vacância baixa','P/VP entre 0,65 e 0,93 com vacância ≤ 10% e rendimento saudável.')+
  chip(papBom,r=>'DY '+pct(r.dy)+' · Score '+r.score,'','Papel (CRI) perto do VP com bom yield','P/VP entre 0,88 e 1,03 e DY 12m entre 10% e 16,5% (sem ágio excessivo).')+
  chip(armad,r=>r.dy>17.5?'DY '+pct(r.dy):'Vac '+fmt(r.vacancia,1)+'%','risco','Alertas em FIIs (Yield Trap ou Vacância > 18%)','Exigem leitura do relatório gerencial antes de qualquer aporte.');
}
function viewRadar(){
 const R=listasRadar(),rot=st.rot?.s,mx={};
 if(rot)for(const[k]of PER)mx[k]=Math.max(...Object.values(rot).map(o=>Math.abs(o[k]??0)),.1);
 const lin=rot?Object.entries(rot).sort((a,b)=>(b[1]['1M']??-999)-(a[1]['1M']??-999)):[],forte=lin.slice(0,3),fraco=lin.slice(-3).reverse();
 const scatterHtml=typeof w.DiarioScreenersGrafico?.plot==='function'&&st.rows?.rows?.length
  ?'<details class="ap-card ap-scatter-wrap" style="margin-top:14px"'+(st.radChartOpen?' open':'')+'><summary style="cursor:pointer;font-weight:700;list-style:none;display:flex;justify-content:space-between;align-items:center"><span>Dispersão Quantitativa B3 <small class="ap-mut" style="font-weight:400">· ROIC × EV/EBITDA, ROE × P/VP, DY × Dívida</small></span><span class="ap-mut">'+(st.radChartOpen?'Ocultar ▴':'Abrir gráfico ▾')+'</span></summary><div style="margin-top:10px">'+
   w.DiarioScreenersGrafico.plot('br',{data:{scatter:st.rows.rows},chart:st.radChart||'roic-ev',zoom:st.radZoom||1,panX:st.radPanX||0,panY:0,focus:st.radFocus||''},()=>false)+
   '</div></details>':'';
 return '<div class="ap-radar"><section class="ap-card ap-rot"><header><div><h3>Rotação setorial'+q('rot')+'</h3><p>Retorno por setor ponderado por valor de mercado'+(st.rot?.arquivo?' (fechamento de '+E(st.rot.data)+')':' (até 6 maiores líquidas de cada setor)')+'. Clique num setor para filtrar o Radar.</p></div>'+
  (st.rot?.arquivo?'':'<button type="button" class="btn s" data-ap-rot'+(st.rotLoading?' disabled':'')+'>'+(st.rotLoading?'Calculando…':rot?'Atualizar':'Calcular rotação')+'</button>')+'</header>'+
  (rot?'<div class="ap-rotgrid"><div class="ap-scroll"><table class="ap-t ap-heat"><thead><tr><th>Setor</th><th class="ap-n">Ações</th>'+PER.map(p=>'<th class="ap-n">'+p[0]+'</th>').join('')+'</tr></thead><tbody>'+
   lin.map(([s,o])=>'<tr data-ap-setor="'+E(s)+'" class="'+(st.radarSetor===s?'on':'')+'"><td>'+E(setorPT(s))+'</td><td class="ap-n">'+o.n+'</td>'+PER.map(p=>'<td class="ap-n" style="'+heat(o[p[0]],mx[p[0]])+'">'+sinal(o[p[0]])+'</td>').join('')+'</tr>').join('')+
   '</tbody></table></div><aside class="ap-dest"><p class="ap-lbl">Mais fortes · mês</p>'+forte.map(([s,o])=>'<div><span>'+E(setorPT(s))+'</span><b class="'+cor(o['1M'])+'">'+sinal(o['1M'])+'</b></div>').join('')+
   '<p class="ap-lbl">Mais fracos · mês</p>'+fraco.map(([s,o])=>'<div><span>'+E(setorPT(s))+'</span><b class="'+cor(o['1M'])+'">'+sinal(o['1M'])+'</b></div>').join('')+
   '<p class="ap-mut">Atualizado em '+new Date(st.rot.at).toLocaleString('pt-BR')+(st.nProfit?' · 1D ao vivo ('+st.nProfit+' ativos)':'')+'</p>'+'</aside></div>':'<p class="ap-mut">'+(st.rotLoading?'Buscando séries diárias…':'Toque em "Calcular rotação" (usa o cache de cotações do Técnico).')+'</p>')+'</section>'+
  '<div class="ap-bar"><b>Radar &amp; Distorções</b>'+['','Large','Mid','Small','Micro'].map(p=>'<button type="button" class="ap-chip'+(st.radarPorte===p?' on':'')+'" data-ap-rporte="'+p+'">'+(p||'Todas')+'</button>').join('')+
  (st.radarSetor?'<button type="button" class="ap-chip on" data-ap-setor="">'+E(setorPT(st.radarSetor))+' ✕</button>':'')+'</div>'+
  cardsLista('Oportunidades claras','Em Distorções de valuation e em pelo menos mais um radar (Reprecificação, PEG ou Ignoradas), sem risco elevado. Convergência reduz falsos positivos.',R.op,r=>'Nota '+nt(r.nota),'dest','op')+
  cardsLista('Reprecificação (momentum)','Crescimento do lucro > 10% (último exercício CVM), ROIC > 10% e P/L < 20: momentum operacional forte com valuation ainda contido.',R.rep,r=>'Cresc. lucro '+sinal(r.g1,1),'','rep')+
  cardsLista('Distorções de valuation','P/L abaixo de 50% da mediana do setor. Desconto excessivo ou deterioração: analise caso a caso.',R.dist,r=>'P/L '+fmt(r.pl,1),'','dist')+
  cardsLista('PEG Ratio (< 1)','PEG = P/L ÷ crescimento anual médio do lucro nos últimos 3 anos (%). Fica de fora quem teve prejuízo em algum dos 4 anos ou está com balanço desatualizado.',R.peg,r=>'PEG '+fmt(r.pegC,2),'','peg')+
  cardsLista('Small caps ignoradas','Small e Micro com crowded < 80% e nota ≥ 2: pouca cobertura, possível ineficiência.',R.ign,r=>'Crowded '+fmt(r.crowded,0)+'%','','ign')+
  cardsLista('Riscos elevados','DL/EBITDA > 3,5x, ou momentum < −10% com DL/EBITDA > 2x.',R.ris,r=>'DL/EBITDA '+fmt(r.div_liq_ebitda,1),'risco','ris')+
  '<h3 class="ap-h">Rankings <small>Top 20 por métrica, sem riscos elevados</small></h3><div class="ap-tops">'+R.tops.map(([t,s,l,m])=>'<section class="ap-card"><h4>'+t+'</h4><p class="ap-mut">'+s+'</p><ol>'+
  l.map(r=>'<li data-ap-ativo="'+r.ticker+'"><b>'+logo(r.ticker)+r.ticker+'</b><span>'+m(r)+'</span></li>').join('')+'</ol></section>').join('')+'</div>'+
  scatterHtml+
  radarFiisHtml()+
  '<p class="ap-mut">Filtros estatísticos para investigar, não recomendação de compra ou venda.</p></div>';
}

/* ---------- página do ativo ---------- */
/* v876: série diária com 3 fontes — Técnico (Cloudflare), cache do gráfico do Terminal (LVGC) e ponte local. */
function deCandles(cs){const f=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'});
 return (cs||[]).map(x=>{const t=Array.isArray(x)?Number(x[0]):Number(x.t??x.time),c=Number(Array.isArray(x)?x[4]:x.c??x.close),ms=t<1e12?t*1000:t;
  if(!Number.isFinite(ms)||!Number.isFinite(c)||c<=0)return null;try{return {d:f.format(new Date(ms)),c}}catch{return null}}).filter(Boolean)}
async function carregaSerie(tk,force){if(st.serie[tk]&&!force)return;st.serie[tk]={loading:1};render();const erros=[];
 for(const mk of ['BR','br']){try{const r=await w.DiarioTecnico?.serie?.(tk,mk);if(r?.closes?.length>1){st.serie[tk]={c:r.closes,src:r.source||'Técnico'};render();return}}catch(e){erros.push(e.message)}}
 try{for(const k of [tk+'|1d',tk+'|D',tk+'|1D']){const h=typeof LVGC==='object'?LVGC[k]:null,c=deCandles(h?.v?.candles);if(c.length>1){st.serie[tk]={c,src:'Gráfico do Terminal'};render();return}}}catch{}
 try{const c=deCandles(w.DiarioTecnicoFeeds?.getCandles?.(tk,'1d','BR'));if(c.length>1){st.serie[tk]={c,src:'Ponte local (Profit)'};render();return}}catch{}
 try{const base=(w.DIARIO_WORKER_PUBLICO||'https://diario-trader.lucianosilva43567.workers.dev').replace(/\/+$/,'');for(const iv of ['1d5a','1d']){const resp=await fetch(base+'/v1/candles?ativo='+encodeURIComponent(tk)+'&intervalo='+iv,{cache:'no-store'});if(!resp.ok)continue;const j=await resp.json().catch(()=>null);const c=deCandles(j?.candles);if(c.length>1){st.serie[tk]={c,src:'Worker /v1/candles ('+iv+')'};render();return}}}catch(e){erros.push(e.message)}
 st.serie[tk]={c:[],erro:erros[0]||'sem dados nas 4 fontes'};render()}
function grafico(r){
 const s=st.serie[r.ticker];if(!s||s.loading)return '<div class="ap-graf ap-mut">Carregando cotações…</div>';if(!s.c.length)return '<div class="ap-graf ap-mut">Não consegui a série diária ('+E(s.erro||'')+'). <button type="button" class="btn s" data-ap-serie="'+E(r.ticker)+'">Tentar de novo</button> <button type="button" class="btn s" data-dt815="foco" data-tk="'+E(r.ticker)+'">Abrir no Terminal</button></div>';
 const n={'1M':21,'3M':63,'6M':126,'1A':252,'3A':756,'Máx':1e9}[st.per]||252,c=s.c.slice(-n),ib=st.ibov&&st.serie.BOVA11?.c?.length?st.serie.BOVA11.c:null;
 const W=760,H=270,P=42,ys=c.map(x=>x.c);let lines=[],lo,hi,aArr=null,bArr=null;
 if(ib){const m=new Map(ib.map(x=>[x.d,x.c])),b0=c.find(x=>m.has(x.d)),i0=b0?m.get(b0.d):null,p0=c[0].c;
  aArr=c.map(x=>(x.c/p0-1)*100);bArr=c.map(x=>m.has(x.d)&&i0?(m.get(x.d)/i0-1)*100:null);lo=Math.min(...aArr,...bArr.filter(x=>x!=null));hi=Math.max(...aArr,...bArr.filter(x=>x!=null));lines=[[aArr,'ap-l1'],[bArr,'ap-l2']]}
 else{lo=Math.min(...ys);hi=Math.max(...ys);if(st.showJusto&&r.justo){lo=Math.min(lo,r.justo);hi=Math.max(hi,r.justo)}lines=[[ys,'ap-l1']]}
 const pad=(hi-lo)*.08||1;lo-=pad;hi+=pad;const X=i=>P+(W-P-10)*i/Math.max(1,c.length-1),Y=v=>10+(H-34)*(1-(v-lo)/(hi-lo));
 const path=l=>{let o='',m=0;l.forEach((v,i)=>{if(v==null){m=0;return}o+=(m?'L':'M')+X(i).toFixed(1)+' '+Y(v).toFixed(1);m=1});return o};
 const areaPath=!ib&&ys.length>1?path(ys)+' L'+X(ys.length-1).toFixed(1)+' '+(H-24)+' L'+X(0).toFixed(1)+' '+(H-24)+' Z':'';
 const gr=[0,.25,.5,.75,1].map(t=>lo+(hi-lo)*t),u=ys[ys.length-1],var_=(u/ys[0]-1)*100,mi=Math.min(...ys),ma=Math.max(...ys);
 st._g={c,ys,ib:!!ib,a:aArr,b:bArr,W,H,P,lo,hi,tk:r.ticker};
 return '<div class="ap-graf"><div class="ap-bar">'+['1M','3M','6M','1A','3A','Máx'].map(p=>'<button type="button" class="ap-chip'+(st.per===p?' on':'')+'" data-ap-per="'+p+'">'+p+'</button>').join('')+
  '<button type="button" class="ap-chip'+(st.ibov?' on':'')+'" data-ap-ibov>Comparar IBOV</button>'+
  (!ib&&r.justo?'<button type="button" class="ap-chip ap-justo-tg'+(st.showJusto?' on':'')+'" data-ap-justo>Justo médio (~'+fmt(r.justo)+')</button>':'')+'</div>'+
  '<div class="ap-stats"><div><span>Início '+E(c[0].d)+'</span><b>'+brl(ys[0])+'</b></div><div><span>Mínima</span><b>'+brl(mi)+'</b></div><div><span>Máxima</span><b>'+brl(ma)+'</b></div><div><span>No período</span><b class="'+cor(var_)+'">'+sinal(var_)+'</b></div></div>'+
  '<div class="ap-svgwrap"><svg viewBox="0 0 '+W+' '+H+'" class="ap-svg" role="img" aria-label="Cotação de '+r.ticker+'"><defs><linearGradient id="ap-ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--g)" stop-opacity=".22"/><stop offset="100%" stop-color="var(--g)" stop-opacity="0"/></linearGradient></defs>'+
  gr.map(v=>'<line x1="'+P+'" x2="'+(W-10)+'" y1="'+Y(v).toFixed(1)+'" y2="'+Y(v).toFixed(1)+'" class="ap-grid"/><text x="2" y="'+(Y(v)+4).toFixed(1)+'" class="ap-ax">'+(ib?fmt(v,0)+'%':fmt(v,v<10?2:0))+'</text>').join('')+
  (!ib&&st.showJusto&&r.justo?'<line x1="'+P+'" x2="'+(W-10)+'" y1="'+Y(r.justo).toFixed(1)+'" y2="'+Y(r.justo).toFixed(1)+'" class="ap-justo"/><text x="'+(W-12)+'" y="'+(Y(r.justo)-5).toFixed(1)+'" text-anchor="end" class="ap-ax ap-am">Justo médio ~'+fmt(r.justo)+'</text>':'')+
  (areaPath?'<path d="'+areaPath+'" fill="url(#ap-ag)"/>':'')+
  lines.map(([l,c2])=>'<path d="'+path(l)+'" class="'+c2+'"/>').join('')+
  '<g class="ap-xh" style="display:none"><line class="ap-xh-l" y1="10" y2="'+(H-24)+'"/><circle class="ap-xh-d" r="4"/></g>'+
  '<text x="'+P+'" y="'+(H-6)+'" class="ap-ax">'+E(c[0].d)+'</text><text x="'+(W-10)+'" y="'+(H-6)+'" text-anchor="end" class="ap-ax">'+E(c[c.length-1].d)+'</text></svg><div class="ap-tt" style="display:none"></div></div>'+
  (ib?'<p class="ap-mut"><span class="ap-k1"></span>'+r.ticker+' <span class="ap-k2"></span>BOVA11 · retorno acumulado no período</p>':'')+'</div>';
}
// v1035: com pares do setor, desenha a mediana do setor tracejada por baixo da área do ativo.
function radarSvg(r,pares){const ks=Object.keys(r.eixos),C=130,med=(pares||[]).length>=3?Object.fromEntries(Object.keys(r.eixos).map(k=>{const v=pares.map(p=>p.eixos&&p.eixos[k]).filter(x=>x!=null).sort((a,b)=>a-b);return[k,v.length?v[Math.floor(v.length/2)]:null]})):null,R0=100,pt=(i,v)=>{const a=-Math.PI/2+i*2*Math.PI/ks.length;return[C+Math.cos(a)*R0*v,C+Math.sin(a)*R0*v]};
 const poly=v=>ks.map((k,i)=>pt(i,v(k)).map(x=>x.toFixed(1)).join(',')).join(' ');
 return '<svg viewBox="-66 -4 392 268" class="ap-radarsvg">'+[.25,.5,.75,1].map(t=>'<polygon points="'+poly(()=>t)+'" class="ap-grid"/>').join('')+
  (med?'<polygon points="'+poly(k=>(med[k]??0)/4)+'" fill="none" stroke="#64748B" stroke-width="1.2" stroke-dasharray="4 3"/>':'')+
  '<polygon points="'+poly(k=>(r.eixos[k]??0)/4)+'" class="ap-area"/>'+ks.map((k,i)=>{const[x,y]=pt(i,1.09);return '<text x="'+x.toFixed(0)+'" y="'+y.toFixed(0)+'" text-anchor="'+(x>C+20?'start':x<C-20?'end':'middle')+'" class="ap-ax">'+k+' '+nt(r.eixos[k])+'</text>'}).join('')+'</svg>'}
function raiox(r){const pares=st.rows.porSetor[r.setor]||[],M=[['P/L','pl',0,'x'],['P/VP','pvp',0,'x'],['EV/EBITDA','ev_ebitda',0,'x'],['Dividendo anunciado','dy',1,'%'],['Dividendo pago','dyPago',1,'%'],['Payout','payout',null,'%'],['ROE','roe',1,'%'],['ROIC','roic',1,'%'],
  ['Margem líquida','margem_liquida',1,'%'],['FCF yield','fcf_yield',1,'%'],['DL/EBITDA','div_liq_ebitda',0,'x'],['Momentum 12m','momentum',1,'%'],['Dist. MM200','mm200',null,'%'],['RSI 14','rsi',null,'']];
 const pos=(k,hb)=>{if(hb==null||r[k]==null)return '—';const v=pares.map(p=>p[k]).filter(x=>x!=null&&(k!=='pl'||x>0));if(v.length<3)return '—';const melhor=v.filter(x=>hb?x<r[k]:x>r[k]).length;return Math.round(melhor/(v.length-1)*100)+'º pct'};
 /* v1228: Qualidade do Lucro (FCF/Lucro + Spread ROIC-WACC) e Tabela de Pares (Comps) lado a lado */
 const ey=r.pl>0?100/r.pl:null;
 const convCaixa=r.fcf_yield!=null&&ey>0?(r.fcf_yield/ey)*100:null;
 const waccRef=r.porte==='Large'?13.0:r.porte==='Mid'?14.0:15.0;
 const spreadRoic=r.roic!=null?r.roic-waccRef:null;
 const qualBadge=convCaixa==null?{cls:'',tx:'Sem FCF Yield'}:convCaixa>=70?{cls:'st-ativa',tx:'CAIXA FORTE'}:convCaixa>=40?{cls:'',tx:'MODERADO'}:{cls:'st-invalidada',tx:'⚠ ALERTA CONTÁBIL'};
 const qualMsg=convCaixa==null?'Confira o Fluxo de Caixa Operacional (FCO) no ITR da CVM para validar a recorrência do lucro.'
  :convCaixa>=70?'Lucro bem convertido em caixa livre (FCF/Lucro '+fmt(convCaixa,0)+'%). Baixo risco de distorção contábil.'
  :convCaixa>=40?'Conversão intermediária (FCF/Lucro '+fmt(convCaixa,0)+'%). Verifique Capex de expansão ou capital de giro no release.'
  :'FCF muito abaixo do lucro contábil ('+fmt(convCaixa,0)+'%). Sinal amarelo: valide se há ganho não-recorrente ou pressão de caixa antes de recomendar.';
 const qualHtml='<section class="ap-card ap-inst-qual"><div class="ap-inst-head"><h3>Qualidade do Lucro &amp; Criação de Valor</h3><span class="ap-tag '+qualBadge.cls+'">'+qualBadge.tx+'</span></div>'+
  '<div class="ap-kv">'+
  '<div><span>Earnings Yield (1/P/L)</span><b>'+(ey==null?'—':pct(ey))+'</b></div>'+
  '<div><span>FCF Yield</span><b>'+(r.fcf_yield==null?'—':pct(r.fcf_yield))+'</b></div>'+
  '<div><span>Conversão FCF / Lucro</span><b class="'+(convCaixa==null?'':convCaixa>=70?'ap-g':convCaixa<40?'ap-r':'')+'">'+(convCaixa==null?'—':fmt(convCaixa,0)+'%')+'</b></div>'+
  '<div><span>Spread ROIC − WACC ('+fmt(waccRef,1)+'%)</span><b class="'+(spreadRoic==null?'':spreadRoic>0?'ap-g':'ap-r')+'">'+(spreadRoic==null?'—':sinal(spreadRoic,1))+'</b></div>'+
  '</div><p class="ap-mut" style="margin:8px 0 0">'+qualMsg+'</p></section>';
 /* v1229: Insiders (CVM 44) reaproveitando window.DiarioInsidersCache — zero fetch extra */
 const insCache=w.DiarioInsidersCache||null;
 const ins=insCache?.porTicker?.[r.ticker]||null;
 const insMes=ins?.mes||insCache?.mes||'';
 const insBadge=!ins?{cls:'',tx:insCache?'SEM MOVIMENTO':'AGUARDANDO CVM 44'}:ins.liquido>=5e5?{cls:'st-ativa',tx:'COMPRA LÍQUIDA'}:ins.liquido<=-5e5?{cls:'st-invalidada',tx:'VENDA LÍQUIDA'}:{cls:'',tx:'NEUTRO'};
 const insHtml='<section class="ap-card ap-inst-qual"><div class="ap-inst-head"><h3>Insiders · Diretoria &amp; Controlador (CVM 44)</h3><span class="ap-tag '+insBadge.cls+'">'+insBadge.tx+'</span></div>'+
  (ins?'<div class="ap-kv">'+
   '<div><span>Mês CVM</span><b>'+E(insMes)+'</b></div>'+
   '<div><span>Compras</span><b class="ap-g">'+cmp(ins.compras)+'</b></div>'+
   '<div><span>Vendas</span><b class="ap-r">'+cmp(ins.vendas)+'</b></div>'+
   '<div><span>Saldo Líquido</span><b class="'+(ins.liquido>0?'ap-g':ins.liquido<0?'ap-r':'')+'">'+(ins.liquido>0?'+':'')+cmp(ins.liquido)+'</b></div>'+
   '</div>'+(ins.cargos?.length?'<p class="ap-mut" style="margin:8px 0 0">Envolvidos: <b>'+E(ins.cargos.join(', '))+'</b> · fonte: CVM Instrução 44.</p>':'')
   :'<p class="ap-mut" style="margin:0">'+(insCache?'Nenhuma movimentação relevante reportada por diretoria/controlador em '+E(insMes)+' (CVM 44).':'Cache CVM 44 ainda não carregado nesta sessão — abra a aba Início uma vez para sincronizar sem custo extra.')+'</p>')+
  '</section>';
 /* v1235: Consenso Sell-Side (Forward) & Aluguel de Ações / Short Interest (BTC B3) */
 const cb=w.DiarioConsensoBtc||null,cons=cb?.consenso?.[r.ticker]||null,btc=cb?.btc?.[r.ticker]||null;
 const recMap={strong_buy:'COMPRA FORTE',buy:'COMPRA',hold:'NEUTRO',underperform:'ABAIXO',sell:'VENDA'};
 const recTxt=cons?.recChave?(recMap[cons.recChave]||cons.recChave.toUpperCase()):'';
 const upCons=cons?.alvoMedio&&r.preco?(cons.alvoMedio/r.preco-1)*100:null;
 const shortPct=btc?.volBrl>0&&r.cap>0?(btc.volBrl/r.cap)*100:null;
 const fxBtc=fichaExtra(r.ticker),clTk=(String(r.ticker).match(/\d+$/)||[''])[0];
 const ffAcoes=fxBtc?.ff?(clTk==='3'?fxBtc.ff.on:/^[4-8]$/.test(clTk)?fxBtc.ff.pn:clTk==='11'?null:fxBtc.ff.acoes)||null:null;
 const aluguelFF=ffAcoes&&btc?.qtd>0?(btc.qtd/ffAcoes)*100:null;
 const consBtcHtml=(cons||btc)?'<section class="ap-card ap-inst-qual"><div class="ap-inst-head"><h3>🏦 Consenso Sell-Side (Forward) &amp; Aluguel BTC (B3)</h3><div style="display:flex;gap:5px;flex-wrap:wrap">'+(recTxt?'<span class="ap-tag '+(recTxt.includes('COMPRA')?'st-ativa':recTxt.includes('VENDA')?'st-invalidada':'')+'">'+recTxt+(cons.nAnalistas?' ('+cons.nAnalistas+')':'')+'</span>':'')+(shortPct!=null&&shortPct>=4?'<span class="ap-tag st-invalidada">⚠ SHORT ALTO '+fmt(shortPct,1)+'%</span>':'')+'</div></div>'+
  '<div class="ap-kv">'+
  (cons?'<div><span>Alvo Consenso</span><b>'+brl(cons.alvoMedio)+' <small class="'+cor(upCons)+'">'+sinal(upCons,0)+'</small></b></div>'+
   '<div><span>Faixa (Mín – Máx)</span><b>'+(cons.alvoMin&&cons.alvoMax?fmt(cons.alvoMin,2)+' – '+fmt(cons.alvoMax,2):'—')+'</b></div>'+
   '<div><span>P/L Forward (12m)</span><b>'+(cons.forwardPE!=null?fmt(cons.forwardPE,1)+'x':'—')+'</b></div>':'')+
  (btc?'<div><span>BTC Alugado (R$)</span><b>'+cmp(btc.volBrl)+'</b></div>'+
   '<div><span>Short % Market Cap</span><b class="'+(shortPct!=null&&shortPct>=4?'ap-r':'')+'">'+(shortPct!=null?fmt(shortPct,2)+'%':'—')+'</b></div>'+
   (aluguelFF!=null?'<div><span>Aluguel / Free float</span><b class="'+(aluguelFF>=10?'ap-r':'')+'">'+fmt(aluguelFF,2)+'%</b></div>':''):'')+
  (fxBtc?.ff?.pct!=null?'<div><span>Free float (FRE)</span><b>'+fmt(fxBtc.ff.pct,1)+'%</b></div>':'')+
  '</div><p class="ap-mut" style="margin:6px 0 0">Consenso público Yahoo Finance (Large/Mid Caps) + posições em aberto de empréstimo B3'+(cb?.btc_data?' ('+E(cb.btc_data)+')':'')+'.</p></section>':'';
 const outros=pares.filter(p=>p.ticker!==r.ticker).sort((a,b)=>(b.cap||0)-(a.cap||0)).slice(0,5);
 const comps=[r,...outros];
 const medC=k=>median(outros.map(p=>k==='pl'&&!(p.pl>0)?null:p[k]));
 const prem=(k,lowerBetter)=>{const m=medC(k),v=r[k];if(m==null||v==null||m===0||(k==='pl'&&v<=0))return '—';const d=(v/m-1)*100;const bom=lowerBetter?d<0:d>0;return '<span class="'+(bom?'ap-g':'ap-r')+'">'+sinal(d,0)+'</span>'};
 const compsHtml=outros.length?'<section class="ap-card"><h3>Tabela de Pares (Comps) · '+E(setorPT(r.setor))+'</h3><p class="ap-mut" style="margin:-4px 0 10px">Top concorrentes por valor de mercado. Clique em qualquer par para abrir a ficha.</p><div class="ap-scroll"><table class="ap-t ap-comps"><thead><tr><th>Ativo</th><th class="ap-n">Preço</th><th class="ap-n">P/L</th><th class="ap-n">P/VP</th><th class="ap-n">EV/EB</th><th class="ap-n">ROE</th><th class="ap-n">DY</th><th class="ap-n">DL/EB</th></tr></thead><tbody>'+
  comps.map((p,i)=>'<tr class="'+(i===0?'ap-comp-self':'')+'" data-ap-ativo="'+E(p.ticker)+'"><td><b>'+E(p.ticker)+'</b>'+(i===0?' <small class="ap-am">★</small>':'')+'</td><td class="ap-n">'+brl(p.preco)+'</td><td class="ap-n">'+(p.pl>0?fmt(p.pl,1)+'x':'—')+'</td><td class="ap-n">'+(p.pvp!=null?fmt(p.pvp,2)+'x':'—')+'</td><td class="ap-n">'+(p.ev_ebitda!=null?fmt(p.ev_ebitda,1)+'x':'—')+'</td><td class="ap-n">'+(p.roe!=null?pct(p.roe):'—')+'</td><td class="ap-n">'+(p.dy!=null?pct(p.dy):'—')+'</td><td class="ap-n">'+(p.div_liq_ebitda!=null?fmt(p.div_liq_ebitda,1)+'x':'—')+'</td></tr>').join('')+
  '<tr class="ap-comp-med"><td><b>Mediana pares</b></td><td class="ap-n">—</td><td class="ap-n">'+(medC('pl')!=null?fmt(medC('pl'),1)+'x':'—')+'</td><td class="ap-n">'+(medC('pvp')!=null?fmt(medC('pvp'),2)+'x':'—')+'</td><td class="ap-n">'+(medC('ev_ebitda')!=null?fmt(medC('ev_ebitda'),1)+'x':'—')+'</td><td class="ap-n">'+(medC('roe')!=null?pct(medC('roe')):'—')+'</td><td class="ap-n">'+(medC('dy')!=null?pct(medC('dy')):'—')+'</td><td class="ap-n">'+(medC('div_liq_ebitda')!=null?fmt(medC('div_liq_ebitda'),1)+'x':'—')+'</td></tr>'+
  '<tr class="ap-comp-diff"><td><b>'+E(r.ticker)+' vs. pares</b></td><td class="ap-n">—</td><td class="ap-n">'+prem('pl',true)+'</td><td class="ap-n">'+prem('pvp',true)+'</td><td class="ap-n">'+prem('ev_ebitda',true)+'</td><td class="ap-n">'+prem('roe',false)+'</td><td class="ap-n">'+prem('dy',false)+'</td><td class="ap-n">'+prem('div_liq_ebitda',true)+'</td></tr>'+
  '</tbody></table></div></section>':'';
 return qualHtml+consBtcHtml+insHtml+compsHtml+'<div class="ap-2"><section class="ap-card"><h3>Nota do app'+q('eixos')+' <b class="ap-big">'+nt(r.nota)+'</b><small>/ 100</small></h3>'+radarSvg(r,pares)+
  ((pares||[]).length>=3?'<p class="ap-mut"><span style="display:inline-block;width:14px;border-top:1.5px dashed #64748B;vertical-align:middle;margin-right:6px"></span>Mediana do setor '+E(setorPT(r.setor))+'</p>':'')+
  '<p class="ap-mut">Cada pilar vai de 0 a 100 e pesa igual. É a mesma nota dos Rankings e das carteiras; não é recomendação.</p></section>'+
  '<section class="ap-card"><h3>Comparar com pares · '+E(setorPT(r.setor))+' <small>('+pares.length+')</small></h3><div class="ap-scroll"><table class="ap-t"><thead><tr><th>Métrica</th><th>'+r.ticker+'</th><th>Mediana setor</th><th>Posição'+q('pos')+'</th></tr></thead><tbody>'+
  M.map(([t,k,hb,u])=>'<tr><td>'+t+'</td><td class="ap-n">'+(r[k]==null?'—':fmt(r[k],u==='x'?1:1)+u)+'</td><td class="ap-n">'+(()=>{const m=median(pares.map(p=>k==='pl'&&!(p.pl>0)?null:p[k]));return m==null?'—':fmt(m,1)+u})()+'</td><td class="ap-n">'+pos(k,hb===0?true:hb===1?false:null)+'</td></tr>').join('')+
  '</tbody></table></div></section></div>'}
function dcfValor(fcfMi,g1Pct,waccPct,gPerpPct,dlMi,acoesMi){
 if(!(fcfMi>0)||!(acoesMi>0)||!(waccPct>gPerpPct+0.25))return null;
 const g1=g1Pct/100,w=waccPct/100,gp=gPerpPct/100;
 let pv=0,cf=fcfMi;
 for(let t=1;t<=5;t++){cf*=(1+g1);pv+=cf/Math.pow(1+w,t)}
 const tv=(cf*(1+gp))/(w-gp);
 const ev=pv+tv/Math.pow(1+w,5);
 const eq=ev-(Number.isFinite(dlMi)?dlMi:0);
 return eq>0?eq/acoesMi:null;
}
/* v1754: ações, lucro, caixa livre e dívida saem da ficha oficial da CVM. A conta pelo valor de mercado (que soma as classes) só vale sem ficha. */
function baseOficial1754(r){
 const f=w.DiarioDados?.fichaFiscal?.(r.ticker)||{},n=N(f.acoes),un=f.unit||1,lucro=N(f.lucc)??N(f.luc)??(r.cap&&r.pl>0?r.cap/r.pl:null),acoes=n>0?n/un:r.cap&&r.preco?r.cap/r.preco:null;
 const livre=N(f.fco)!=null&&N(f.capex)!=null&&!f.fin?f.fco-f.capex:null,div=N(f.div)!=null&&!f.fin?f.div-(N(f.cx)||0):null;
 return {oficial:n>0&&N(f.luc)!=null,ate:f.ate||null,form:f.form||null,lucro,acoes,rec:N(f.rec),ebitda:N(f.ebit)!=null&&N(f.da)!=null?f.ebit+f.da:null,dlMi:div!=null?Math.round(div/1e6):null,
  fcfMi:livre!=null?(livre>0?livre/1e6:null):r.cap&&r.fcf_yield>0?(r.cap*(r.fcf_yield/100))/1e6:lucro>0?(lucro*0.75)/1e6:null};
}
function calcs(r){const BO=baseOficial1754(r),{lucro,acoes}=BO,fcfBaseMi=BO.fcfMi;
 const acoesMi=acoes?acoes/1e6:null;
 const waccDef=r.porte==='Large'?13.0:r.porte==='Mid'?14.0:15.0;
 const isBanco=ehBancoPerfilV1425(r.setorPerfil,String(r.setor||'')+' '+String(r.segmento||''));
 const isCicl=r.setorPerfil?.id==='commodities_ciclicas'||/miner|petr[oó]|sider|papel|celul/i.test(String(r.setor||'')+' '+String(r.segmento||''));
 const g1Def=isCicl?4:r.roic>=18?9:6.5;
 const dlEstMi=(r.cap&&r.div_liq_ebitda!=null&&r.ev_ebitda>0&&r.div_liq_ebitda!==r.ev_ebitda)?((r.cap*r.div_liq_ebitda)/(r.ev_ebitda-r.div_liq_ebitda))/1e6:0;
 const dlClean=BO.dlMi!=null?BO.dlMi:Number.isFinite(dlEstMi)&&Math.abs(dlEstMi)<(r.cap?r.cap/1e6*3:1e9)?Math.round(dlEstMi):0;
 const ebitdaEstMi=BO.ebitda!=null?BO.ebitda/1e6:r.cap&&r.ev_ebitda>0?((r.cap/1e6+dlClean)/r.ev_ebitda):null;
 const recEstMi=BO.rec>0?BO.rec/1e6:lucro>0&&r.margem_liquida>0?(lucro/(r.margem_liquida/100))/1e6:null;
 const mgEbEst=recEstMi>0&&ebitdaEstMi>0?Math.min(85,Math.max(5,(ebitdaEstMi/recEstMi)*100)):25;
 const inp=(k,v,l,s='any')=>'<label>'+l+'<input type="number" step="'+s+'" data-ap-calc="'+k+'" value="'+(v==null?'':Math.round(v*1e2)/1e2)+'"></label>';
 const setorialCard=isBanco
  ?'<section class="ap-card" data-calc="bank_pbv"><h4>🏦 Modelo Bancos · P/VP Justo</h4><p class="ap-mut">P/VP Justo = (ROE − g) ÷ (Ke − g) × VPA — padrão institucional para bancos</p>'+inp('vpa',r.vpa,'VPA (R$)')+inp('roe',r.roe??16,'ROE sustentável (%)','0.5')+inp('ke',14.5,'Custo de capital Ke (%)','0.5')+inp('g',4.5,'Crescimento perp. g (%)','0.25')+'<p class="ap-res"></p></section>'
  :isCicl
  ?'<section class="ap-card" data-calc="cyc_ev"><h4>⛏️ Modelo Cíclicas · EV/EBITDA Normalizado</h4><p class="ap-mut">Evita armadilha de P/L baixo no pico do ciclo (EV alvo − Dívida Líq.) ÷ Ações</p>'+inp('eb',ebitdaEstMi,'EBITDA normalizado (R$ mi)','10')+inp('mult',5.0,'EV/EBITDA meio de ciclo (x)','0.25')+inp('dl',dlClean,'Dívida Líq. (R$ mi)','10')+inp('ac',acoesMi,'Ações (milhões)','0.1')+'<p class="ap-res"></p></section>'
  :'';
 const proj3Card='<section class="ap-card ap-dcf-card" data-calc="proj3"><h4>📊 Projeção 3-Statements Integrada (DRE + Caixa + Balanço · 3 Anos)</h4><p class="ap-mut">Fecha DRE, FCF, Dividendos (Payout) e nova Dívida Líquida para ver desalavancagem (DL/EBITDA), P/L e DY Forward sem abrir Excel</p>'+
  '<div class="ap-dcf-inps">'+
  inp('rec',recEstMi,'Receita Base (R$ mi)','10')+inp('gr',g1Def,'Cresc. Rec. (% a.a.)','0.5')+inp('meb',mgEbEst,'Margem EBITDA (%)','0.5')+inp('ml',r.margem_liquida??12,'Margem Líq. (%)','0.5')+inp('capex',6,'Capex (% Rec.)','0.5')+inp('dl0',dlClean,'Dív. Líq. Atual (R$ mi)','10')+inp('pay',Math.min(100,Math.max(0,r.payout??40)),'Payout (%)','5')+inp('ac',acoesMi,'Ações (milhões)','0.1')+
  '</div><div class="ap-res"></div></section>';
 return '<div class="ap-calcs" data-preco="'+(r.preco||'')+'" data-tk="'+E(r.ticker)+'">'+
  '<section class="ap-card ap-dcf-card" data-calc="dcf"><div class="ap-inst-head"><div><h4>DCF Institucional (5 anos) + Matriz de Sensibilidade</h4><p class="ap-mut">Fluxo de Caixa Descontado (FCFF) com cenários Bear / Base / Bull e tabela WACC × Perpetuidade (g)</p></div><button type="button" class="btn s" data-ap-dcf-tese="'+E(r.ticker)+'">Levar Base → Tese</button></div>'+
  '<div class="ap-dcf-inps">'+
  inp('fcf',fcfBaseMi,'FCF Base (R$ mi)','1')+inp('g1',g1Def,'Cresc. 5a (% a.a.)','0.5')+inp('wacc',waccDef,'WACC (% a.a.)','0.5')+inp('gp',4,'Perpetuidade g (%)','0.25')+inp('dl',dlClean,'Dívida Líq. (R$ mi)','1')+inp('ac',acoesMi,'Ações (milhões)','0.1')+
  '</div><div class="ap-res"></div></section>'+
  proj3Card+
  setorialCard+
  '<section class="ap-card" data-calc="graham"><h4>Graham</h4><p class="ap-mut">√(22,5 × LPA × VPA)</p>'+inp('lpa',r.lpa,'LPA (R$)')+inp('vpa',r.vpa,'VPA (R$)')+'<p class="ap-res"></p></section>'+
  '<section class="ap-card" data-calc="bazin"><h4>Bazin</h4><p class="ap-mut">Dividendo por ação ÷ rendimento mínimo. '+(r.valDin?.yieldBazinPct?'Começa com o rendimento que o app exige hoje ('+fmt(r.valDin.yieldBazinPct,1)+'%, juro real + 1,5); o clássico de Bazin é 6%.':'O clássico de Bazin é 6%.')+'</p>'+inp('dpa',r.dpa,'DPA 12m (R$)')+inp('y',r.valDin?.yieldBazinPct??6,'Yield mínimo (%)')+'<p class="ap-res"></p></section>'+
  '<section class="ap-card" data-calc="gordon"><h4>Gordon</h4><p class="ap-mut">DPA × (1+g) ÷ (k − g)</p>'+inp('dpa',r.dpa,'DPA 12m (R$)')+inp('k',r.keNominalPct??10,'Retorno exigido k (%)')+inp('g',4,'Crescimento g (%)')+'<p class="ap-res"></p></section>'+
  '<section class="ap-card" data-calc="novo"><h4>Novo Bazin (seu método)</h4><p class="ap-mut">(lucro projetado × payout ÷ nº de ações) ÷ yield desejado</p>'+inp('l',lucro,'Lucro projetado (R$)')+inp('p',r.payout??50,'Payout (%)')+inp('a',acoes,'Nº de ações')+inp('y',7,'Yield desejado (%)')+'<p class="ap-res"></p></section></div>'+
  '<p class="ap-mut">Valores pré-preenchidos com o snapshot (FCF = Market Cap × FCF Yield ou 75% do Lucro LTM). Edite qualquer premissa para simular em tempo real.</p>'+bt19FichaBlocoHtml(r.ticker)}
function calcRun(root){if(!root)return;const p=Number(root.dataset.preco);root.querySelectorAll('[data-calc]').forEach(s=>{const g=k=>Number(s.querySelector('[data-ap-calc="'+k+'"]')?.value);let v=null,custom=null;
 switch(s.dataset.calc){
  case 'proj3':{
   const rec0=g('rec'),gr=g('gr')/100,meb=g('meb')/100,ml=g('ml')/100,cpx=g('capex')/100,ac=g('ac');
   const pay=Math.max(0,Math.min(1.5,(Number.isFinite(g('pay'))?g('pay'):40)/100));
   let dlAcum=Number.isFinite(g('dl0'))?g('dl0'):0;
   if(!(rec0>0)||!(ac>0)){custom='<span class="ap-mut">Informe Receita Base e Ações (milhões)</span>';break}
   const rows=[1,2,3].map(a=>{
    const rec=rec0*Math.pow(1+gr,a),eb=rec*meb,luc=rec*ml,fcf=eb*0.68-rec*cpx;
    const divs=luc>0?luc*pay:0;
    dlAcum=dlAcum-(fcf-divs);
    const dlEb=eb>0?dlAcum/eb:null,lpa=luc/ac,dpa=divs/ac,plFwd=lpa>0&&p>0?p/lpa:null,dyFwd=dpa>0&&p>0?(dpa/p)*100:null;
    return {a,rec,eb,luc,fcf,dl:dlAcum,dlEb,lpa,plFwd,dyFwd};
   });
   const mStr=x=>(x<0?'−':'')+(Math.abs(x)>=1000?fmt(Math.abs(x)/1000,1)+' bi':fmt(Math.abs(x),0)+' mi');
   custom='<div class="ap-scroll"><table class="ap-t ap-sens"><thead><tr><th>Ano</th><th class="ap-n">Receita</th><th class="ap-n">EBITDA</th><th class="ap-n">Lucro</th><th class="ap-n">FCF est.</th><th class="ap-n">Dív. Líq.</th><th class="ap-n">DL/EB</th><th class="ap-n">P/L Fwd</th><th class="ap-n">DY Fwd</th></tr></thead><tbody>'+
    rows.map(x=>'<tr><td><b>Ano '+x.a+'</b></td><td class="ap-n">R$ '+mStr(x.rec)+'</td><td class="ap-n">R$ '+mStr(x.eb)+'</td><td class="ap-n">R$ '+mStr(x.luc)+'</td><td class="ap-n '+(x.fcf>=0?'ap-g':'ap-r')+'">R$ '+mStr(x.fcf)+'</td><td class="ap-n '+(x.dl<=0?'ap-g':'')+'">R$ '+mStr(x.dl)+'</td><td class="ap-n '+(x.dlEb!=null&&x.dlEb<=1.5?'ap-g':x.dlEb>3?'ap-r':'')+'">'+(x.dlEb!=null?fmt(x.dlEb,1)+'x':'—')+'</td><td class="ap-n"><b>'+(x.plFwd!=null?fmt(x.plFwd,1)+'x':'—')+'</b></td><td class="ap-n">'+(x.dyFwd!=null?fmt(x.dyFwd,1)+'%':'—')+'</td></tr>').join('')+
    '</tbody></table></div>';
   break}
  case 'bank_pbv':{
   const vpa=g('vpa'),roe=g('roe'),ke=g('ke'),gr=g('g');
   if(vpa>0&&ke>gr+0.25&&roe>gr){
    const pbv=(roe-gr)/(ke-gr),precoJusto=pbv*vpa,u=p?(precoJusto/p-1)*100:null;
    custom='P/VP Justo: <b>'+fmt(pbv,2)+'x</b> · Preço justo: <b>'+brl(precoJusto)+'</b> <span class="'+cor(u)+'">'+(u==null?'':sinal(u,1))+'</span>';
   }else custom='<span class="ap-mut">Informe VPA &gt; 0, ROE &gt; g e Ke &gt; g</span>';
   break}
  case 'cyc_ev':{
   const eb=g('eb'),mult=g('mult'),dl=g('dl'),ac=g('ac');
   if(eb>0&&mult>0&&ac>0){
    const eq=eb*mult-(Number.isFinite(dl)?dl:0);
    v=eq>0?eq/ac:null;
   }
   break}
  case 'dcfus':{
   const fcf=g('fcf'),g1=g('g1'),wacc=g('wacc'),gp=g('gp'),dl=g('dl'),ac=g('ac');
   const base=dcfValor(fcf,g1,wacc,gp,dl,ac);
   const bear=dcfValor(fcf,g1-2,wacc+1.5,Math.max(1.5,gp-0.5),dl,ac);
   const bull=dcfValor(fcf,g1+2,Math.max(gp+1,wacc-1.2),gp+0.5,dl,ac);
   if(base==null){custom='<p class="ap-mut">Informe FCF positivo (US$ bi), ações e WACC &gt; g.</p>';break}
   const usdF=x=>'US$ '+Number(x).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
   const up=x=>x&&p?(x/p-1)*100:null;
   const scen=(lb,val,note)=>{const u=up(val);return '<div class="ap-dcf-sc"><span>'+lb+'</span><b>'+(val?usdF(val):'—')+'</b><small class="'+cor(u)+'">'+(u==null?'—':sinal(u,1))+'</small><em>'+note+'</em></div>'};
   custom='<div class="ap-dcf-grid">'+scen('Bear (Conservador)',bear,'g−2% · WACC+1,5%')+scen('Base (Wall St.)',base,'Premissas atuais')+scen('Bull (Otimista)',bull,'g+2% · WACC−1,2%')+'</div>';
   break}
  case 'dcf':{
   const fcf=g('fcf'),g1=g('g1'),wacc=g('wacc'),gp=g('gp'),dl=g('dl'),ac=g('ac');
   const base=dcfValor(fcf,g1,wacc,gp,dl,ac);
   const bear=dcfValor(fcf,g1-2,wacc+1.5,Math.max(1.5,gp-0.5),dl,ac);
   const bull=dcfValor(fcf,g1+2,Math.max(gp+1,wacc-1.5),gp+0.5,dl,ac);
   if(base==null){custom='<p class="ap-mut">Informe FCF positivo, nº de ações e WACC maior que a perpetuidade (g).</p>';break}
   s.dataset.dcfBase=base.toFixed(2);if(bear!=null)s.dataset.dcfBear=bear.toFixed(2);if(bull!=null)s.dataset.dcfBull=bull.toFixed(2);
   const up=x=>x&&p?(x/p-1)*100:null;
   const uBase=up(base);
   const rat=uBase==null?'—':uBase>=15?'COMPRA':uBase<=-10?'CAUTELA / VENDA':'NEUTRO';
   const ratCls=uBase>=15?'st-ativa':uBase<=-10?'st-invalidada':'';
   const ws=[wacc-2,wacc-1,wacc,wacc+1,wacc+2].filter(x=>x>gp+0.25);
   const gs=[gp-1,gp-0.5,gp,gp+0.5,gp+1].filter(x=>x>=0);
   const scen=(lb,val,note)=>{const u=up(val);return '<div class="ap-dcf-sc"><span>'+lb+'</span><b>'+(val?brl(val):'—')+'</b><small class="'+cor(u)+'">'+(u==null?'—':sinal(u,1))+'</small><em>'+note+'</em></div>'};
   const mat='<div class="ap-scroll" style="margin-top:10px"><table class="ap-t ap-sens"><thead><tr><th>WACC \\ g</th>'+gs.map(x=>'<th class="ap-n">'+fmt(x,1)+'%</th>').join('')+'</tr></thead><tbody>'+
    ws.map(wRow=>'<tr><td><b>'+fmt(wRow,1)+'%</b></td>'+gs.map(gCol=>{const val=dcfValor(fcf,g1,wRow,gCol,dl,ac);const u=up(val);const mid=Math.abs(wRow-wacc)<0.01&&Math.abs(gCol-gp)<0.01;const bg=u==null?'':u>=15?'rgba(16,185,129,.14)':u<=-10?'rgba(239,68,68,.14)':'rgba(245,158,11,.10)';return '<td class="ap-n'+(mid?' ap-sens-mid':'')+'" style="background:'+bg+'">'+(val?'<b>'+fmt(val,2)+'</b><small class="'+cor(u)+'"> '+sinal(u,0)+'</small>':'—')+'</td>'}).join('')+'</tr>').join('')+
    '</tbody></table></div>';
   custom='<div class="ap-dcf-top"><span class="ap-tag '+ratCls+'">Rating DCF: '+rat+'</span><small class="ap-mut">Cotação atual: '+(p?brl(p):'—')+'</small></div>'+
    '<div class="ap-dcf-scs">'+scen('Bear (Conservador)',bear,'g−2% · WACC+1,5%')+scen('Base (Alvo 12M)',base,'Premissas atuais')+scen('Bull (Otimista)',bull,'g+2% · WACC−1,5%')+'</div>'+mat;
   break}
  case 'graham':v=w.DiarioScreenersInteligencia?.grahamValor?w.DiarioScreenersInteligencia.grahamValor(g('lpa'),g('vpa')):null;break;case 'bazin':v=g('dpa')>0&&g('y')>0?g('dpa')/(g('y')/100):null;break;
  case 'gordon':v=g('dpa')>0&&g('k')>g('g')?g('dpa')*(1+g('g')/100)/((g('k')-g('g'))/100):null;break;case 'novo':v=g('l')>0&&g('a')>0&&g('y')>0?g('l')*(g('p')/100)/g('a')/(g('y')/100):null;break;
  case 'fii_bazin':v=g('dpa')>0&&g('y')>0?g('dpa')/(g('y')/100):null;break;
  case 'fii_spread':v=g('dpa')>0&&(g('ntnb')+g('sp'))>0?g('dpa')/((g('ntnb')+g('sp'))/100):null;break;
  case 'fii_renda':{const cotas=g('cotas'),divM=g('divm');if(cotas>0&&divM>0&&p>0){const renda=cotas*divM,cap=cotas*p,novas=renda/p;custom='Renda mensal isenta: <b class="ap-g">'+brl(renda)+'</b> · Capital: <b>'+brl(cap)+'</b> · Compra <b>'+fmt(novas,2)+'</b> cota(s)/mês'}else custom='<span class="ap-mut">Informe cotas e dividendo mensal</span>';break}}
 if(custom!=null){s.querySelector('.ap-res').innerHTML=custom;return}
 const u=v>0&&p>0?((v-p)/v)*100:null;s.querySelector('.ap-res').innerHTML=v==null?'<span class="ap-mut">Dados insuficientes</span>':'Preço teto <b>'+brl(v)+'</b> <span class="'+cor(u)+'">'+(u==null?'':(u>=0?'margem ':'acima em ')+fmt(Math.abs(u),1)+'%')+'</span>'})}
const KQ={'Nota':'nota','P/L':'pl','P/VP':'pvp','DY':'dy','Dividendo anunciado':'dy','Dividendo pago':'dy','ROE':'roe','ROIC':'roic','DL/EBITDA':'div_liq_ebitda','Momentum 12m':'momentum','RSI 14':'rsi','Crowded':'crowded'};
/* v1318: a ficha do FII ganha os mesmos blocos da ação (Leitura do Analista, Painel de Indicadores, Estimativas de
 * Preço e Avaliação Geral), com métricas de FII e comparação com os pares do mesmo segmento. Tudo calculado aqui. */
function fiiCtx(fii){
 const ntnb=ntnbRef(),all=st.fiis?.rows||[];
 const seg=all.filter(x=>x.segmento&&x.segmento===fii.segmento);
 const pares=seg.length>=4?seg:all.filter(x=>x.tipo===fii.tipo),grupo=seg.length>=4?fii.segmento:fii.tipo;
 const pos=v=>v!=null&&Number.isFinite(Number(v))&&Number(v)>0;
 const med=k=>{const a=pares.filter(x=>x.ticker!==fii.ticker).map(x=>x[k]).filter(pos);return a.length>=3?median(a):null};
 const tijolo=fii.tipo==='Tijolo'&&fii.qtd_imoveis>0;
 const vpEst=pos(fii.cotacao)&&pos(fii.p_vp)?fii.cotacao/fii.p_vp:null;
 const dpa=pos(fii.cotacao)&&pos(fii.dy)?fii.cotacao*fii.dy/100:null;
 const yMin=fii.tipo==='Papel'?11:9,spMin=fii.tipo==='Papel'?3.5:2.5;
 const medPvp=med('p_vp'),medDy=med('dy');
 const tetoBazin=dpa?dpa/(yMin/100):null,tetoSpread=dpa?dpa/((ntnb+spMin)/100):null,pelosPares=vpEst&&medPvp?vpEst*medPvp:null;
 const est=[tetoBazin,tetoSpread,pelosPares].filter(pos);
 return {ntnb,pares,grupo,n:pares.length,tijolo,vpEst,dpa,yMin,spMin,medPvp,medDy,medFfo:med('ffo_yield'),tetoBazin,tetoSpread,pelosPares,tetoMedio:est.length?est.reduce((a,b)=>a+b,0)/est.length:null,ffo:pos(fii.ffo_yield)?fii.ffo_yield:null,capRate:tijolo&&pos(fii.cap_rate)?fii.cap_rate:null,vac:tijolo&&fii.vacancia!=null?fii.vacancia:null};
}
function leituraFii(fii,c){
 const pros=[],cons=[];
 if(fii.p_vp>0&&fii.p_vp<=0.95)pros.push('negocia '+fmt((1-fii.p_vp)*100,0)+'% abaixo do valor patrimonial (P/VP '+fmt(fii.p_vp,2)+')');
 if(fii.spread_ntnb!=null&&fii.spread_ntnb>=2)pros.push('rende '+fmt(fii.spread_ntnb,1)+' p.p. acima da NTN-B ('+fmt(c.ntnb,1)+'%)');
 if(c.medDy!=null&&fii.dy-c.medDy>=1&&fii.dy<=17.5)pros.push('DY de '+fmt(fii.dy,1)+'%, '+fmt(fii.dy-c.medDy,1)+' p.p. acima da mediana de '+(c.n-1)+' pares ('+E(c.grupo)+')');
 if(c.ffo&&fii.dy>0&&c.ffo>=fii.dy*0.95)pros.push('dividendo coberto pelo resultado (FFO yield '+fmt(c.ffo,1)+'% × DY '+fmt(fii.dy,1)+'%)');
 if(fii.liquidez>=5e6)pros.push('liquidez de '+cmp(fii.liquidez)+' por dia');
 if(c.vac!=null&&c.vac<=5)pros.push('vacância de '+fmt(c.vac,1)+'%');
 if(fii.dy>17.5)cons.push('DY de '+fmt(fii.dy,1)+'% acima de 17,5%: risco de yield trap (dividendo não recorrente ou cota caindo)');
 if(c.ffo&&fii.dy>c.ffo*1.15)cons.push('distribui mais do que gera (DY '+fmt(fii.dy,1)+'% × FFO yield '+fmt(c.ffo,1)+'%)'+(fii.tipo==='Papel'?'; em fundo de papel, a correção monetária pode explicar parte':''));
 if(fii.p_vp>=1.10)cons.push('prêmio de '+fmt((fii.p_vp-1)*100,0)+'% sobre o valor patrimonial');
 if(fii.spread_ntnb!=null&&fii.spread_ntnb<1)cons.push('rende só '+sinalN(fii.spread_ntnb,1)+' p.p. sobre a NTN-B ('+fmt(c.ntnb,1)+'%)');
 if(fii.liquidez>0&&fii.liquidez<1e6)cons.push('liquidez baixa ('+cmp(fii.liquidez)+'/dia)');
 if(c.vac!=null&&c.vac>=15)cons.push('vacância de '+fmt(c.vac,1)+'%');
 if(c.tijolo&&fii.qtd_imoveis===1)cons.push('um único imóvel (risco de concentração)');
 (fii.alertas||[]).forEach(a=>cons.push(String(a)));
 const u=c.tetoMedio&&fii.cotacao?(c.tetoMedio/fii.cotacao-1)*100:null;
 const bom=pros.length>=2&&cons.length===0,ruim=cons.length>=2;
 const veredito=bom&&u!=null&&u>=0?'Tese construtiva: renda acima da referência e preço abaixo do teto médio.':ruim?'Exige cautela: confira os pontos de atenção antes de alocar.':'Caso equilibrado: compare com os pares e confira os relatórios gerenciais.';
 return '<section class="ap-card" style="margin-bottom:12px"><div class="ap-inst-head"><h3>🧠 Leitura do Analista (resumo calculado)</h3><span class="ap-tag '+(bom?'st-ativa':ruim?'st-invalidada':'')+'">'+(bom?'CONSTRUTIVO':ruim?'CAUTELA':'EQUILIBRADO')+'</span></div>'+
  '<p style="margin:0 0 6px;font-size:13px;line-height:1.45"><b>O que joga a favor:</b> '+(pros.length?pros.slice(0,3).join('; ')+'.':'sem destaque claro nos números atuais.')+'</p>'+
  '<p style="margin:0 0 6px;font-size:13px;line-height:1.45"><b>Ponto de atenção:</b> '+(cons.length?cons.slice(0,2).map(E).join('; ')+'.':'sem alerta nos números atuais.')+'</p>'+
  '<p class="ap-mut" style="margin:0;font-size:12px"><b>Veredito:</b> '+veredito+' Pares: '+(c.n-1)+' fundos de '+E(c.grupo)+'.</p></section>';
}
function painelFii(fii,c){
 const mg=c.tetoMedio&&fii.cotacao?(c.tetoMedio/fii.cotacao-1)*100:null;
 const precos=[['Atual',fii.cotacao,'#38bdf8'],['Teto médio',c.tetoMedio,'#f59e0b'],['VP estimado',c.vpEst,'#94a3b8'],['Bazin (DY '+c.yMin+'%)',c.tetoBazin,'#10b981'],['NTN-B + '+fmt(c.spMin,1),c.tetoSpread,'#8b5cf6'],['P/VP dos pares',c.pelosPares,'#06b6d4']].filter(x=>x[1]!=null&&x[1]>0);
 const maxP=Math.max(1,...precos.map(x=>x[1]));
 const scorePct=fii.score!=null?Math.max(0,Math.min(100,Math.round(fii.score))):0;
 const circ=2*Math.PI*34,dash=(circ*scorePct/100).toFixed(1);
 const eixos={'P/VP':fii.p_vp>0?Math.max(0,Math.min(4,(1.25-fii.p_vp)/0.45*4)):null,'DY':fii.dy>0?Math.max(0,Math.min(4,fii.dy>17.5?1.5:fii.dy/14*4)):null,'Spread':fii.spread_ntnb!=null?Math.max(0,Math.min(4,(fii.spread_ntnb+1)/6*4)):null,'Liquidez':fii.liquidez>0?Math.max(0,Math.min(4,Math.log10(Math.max(1,fii.liquidez))/7*4)):null,'Qualidade':fii.score!=null?Math.max(0,Math.min(4,fii.score/25)):null};
 return '<div class="ap-amplya">'+
  '<section class="ap-card ap-amp-gauges"><header class="ap-amp-hd"><h3>Painel de Indicadores</h3><small class="ap-mut">Leitura rápida · vermelho = atenção · verde = forte</small></header>'+
  '<div class="ap-g-grid">'+
   gaugeSvg('P / VP',fii.p_vp,0.6,1.4,'x',true,2)+
   gaugeSvg('DY 12m',fii.dy,0,16,'%',false)+
   gaugeSvg('FFO yield',c.ffo,0,14,'%',false)+
   gaugeSvg('Spread NTN-B',fii.spread_ntnb,-2,6,'p.p.',false)+
   gaugeSvg('Liquidez/dia',fii.liquidez>0?fii.liquidez/1e6:null,0,20,'mi',false)+
   (c.tijolo?gaugeSvg('Vacância',c.vac,0,30,'%',true):gaugeSvg('Nota FII',fii.score,0,100,'/100',false))+
  '</div></section>'+
  '<div class="ap-amp-row">'+
   '<section class="ap-card"><header class="ap-amp-hd"><h3>Estimativas de Preço</h3>'+(mg!=null?'<span class="ap-tag '+(mg>=0?'st-ativa':'')+'">'+(mg>=0?'Desconto ':'Sobrepreço ')+sinal(mg,1)+'</span>':'')+'</header>'+
   '<div class="ap-pbar-list">'+(precos.length?precos.map(([l,v,cl])=>'<div class="ap-pbar-row"><span>'+E(l)+'</span><div class="ap-pbar-track"><i style="width:'+Math.max(6,Math.round(v/maxP*100))+'%;background:'+cl+'"></i></div><b>'+brl(v)+'</b></div>').join(''):'<p class="ap-mut">Sem estimativas calculadas.</p>')+'</div>'+
   '<p class="ap-mut" style="font-size:12px;margin:6px 0 0">Teto médio = média de Bazin (dividendo 12m ÷ DY mínimo de '+c.yMin+'%), NTN-B ('+fmt(c.ntnb,1)+'%) + '+fmt(c.spMin,1)+' p.p. e VP × P/VP mediano de '+(c.n-1)+' pares'+(c.medPvp?' ('+fmt(c.medPvp,2)+'x)':'')+'. Ajuste as premissas em Renda &amp; Preço Teto.</p></section>'+
   '<section class="ap-card ap-amp-aval"><header class="ap-amp-hd"><h3>Avaliação Geral</h3><small class="ap-mut">Pilares da nota FII</small></header>'+
   '<div class="ap-amp-aval-grid"><div class="ap-amp-rad">'+radarSvg({eixos})+'</div><div class="ap-ring-wrap"><svg viewBox="0 0 84 84" class="ap-ring-svg" aria-hidden="true"><circle cx="42" cy="42" r="34" fill="none" stroke="currentColor" stroke-opacity=".12" stroke-width="7"/><circle cx="42" cy="42" r="34" fill="none" stroke="'+(scorePct>=65?'#10b981':scorePct>=45?'#f59e0b':'#ef4444')+'" stroke-width="7" stroke-linecap="round" stroke-dasharray="'+dash+' '+circ.toFixed(1)+'" transform="rotate(-90 42 42)"/></svg><div class="ap-ring-txt"><b>'+(fii.score!=null?Math.round(fii.score):'—')+'</b><small>de 100</small></div></div></div></section>'+
  '</div></div>';
}
/* v1687: Número Mágico = cotas para o rendimento de um mês comprar 1 cota nova. Conta principal: média de 12 meses (a mesma da Carteira); a do último pagamento vai junto para comparar. */
function numeroMagico(preco,rendMes){return preco>0&&rendMes>0?Math.ceil(preco/rendMes-1e-9):null}
function magicoHtml(fii,divM){
 const n=numeroMagico(fii.cotacao,divM),u=numeroMagico(fii.cotacao,fii.rendUlt),q=v=>v.toLocaleString('pt-BR');
 if(!n)return '<section class="ap-card" data-magico1687><h3>Número Mágico</h3><p class="ap-mut">Sem rendimento nos últimos 12 meses para calcular.</p></section>';
 const difere=u&&Math.abs(u/n-1)>0.15;
 return '<section class="ap-card" data-magico1687><h3>Número Mágico: '+q(n)+' cotas</h3><p>Com <b>'+q(n)+'</b> cotas de '+E(fii.ticker)+' ('+brl(n*fii.cotacao)+'), o rendimento de um mês compra 1 cota nova.</p><div class="ap-kv">'+
  [['Pela média de 12 meses','R$ '+fmt(divM,4)+' por mês → '+q(n)+' cotas'],...(u?[['Pelo último rendimento ('+String(fii.rendUltCom||'').split('-').reverse().slice(0,2).join('/')+')','R$ '+fmt(fii.rendUlt,4)+' → '+q(u)+' cotas']]:[]),['Conta','cotação ÷ rendimento mensal, arredondado para cima']].map(([k,v])=>'<div><span>'+E(k)+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
  '<p class="ap-mut">'+(difere?'<b>Atenção:</b> o último rendimento está bem diferente da média. Pode ter havido pagamento fora do comum. ':'')+(fii.dy>17.5?'<b>Atenção:</b> o rendimento está alto demais para contar como normal; o número pode estar baixo demais. ':'')+'O número muda com a cotação e com o rendimento, que não é garantido. Número menor não quer dizer fundo melhor.</p></section>';
}
/* v927: Página completa do FII (4 sub-abas no mesmo padrão das Ações, com métricas nativas de FII). */
function viewFiiAtivo(fii){
 /* v1633: cotação do Profit primeiro; segmento, vacância, VP, P/VP e DY oficiais (CVM/B3) quando o fundo está no informe. */
 fcPreparar(['fii'],fii.ticker);
 const pxF=pxProfit1633(fii.ticker);
 fii=FC()?.ajustarFii?.(fii,pxF?.px)||(pxF?.px?{...fii,cotacao:pxF.px}:fii);
 const ntnb=ntnbRef();
 const vpEst=fii.vp_cota>0?fii.vp_cota:fii.cotacao>0&&fii.p_vp>0?fii.cotacao/fii.p_vp:null;
 const uVp=vpEst&&fii.cotacao?(vpEst/fii.cotacao-1)*100:null;
 const dpaEst=fii.cotacao>0&&fii.dy>0?fii.cotacao*(fii.dy/100):null;
 const divM=dpaEst?dpaEst/12:null;
 const nMag=numeroMagico(fii.cotacao,divM);
 const tese=teses().find(t=>t.tk===fii.ticker&&t.status==='ativa');
 const subs=[['visao','Visão geral'],...(GS()?[['setor','Setor']]:[]),['raiox','Raio-X & Pares'],['div','Renda & Preço Teto'],['empresa','Fundo']];
 const allFiis=st.fiis?.rows||[];
 const paresSeg=allFiis.filter(x=>x.segmento&&x.segmento===fii.segmento);
 const pares=paresSeg.length>=4?paresSeg:allFiis.filter(x=>x.tipo===fii.tipo);
 const grupoLbl=paresSeg.length>=4?fii.segmento:fii.tipo;
 const posFii=(k,hb)=>{
  const val=fii[k];if(val==null)return '—';
  const arr=pares.map(x=>x[k]).filter(x=>x!=null&&Number.isFinite(Number(x)));
  if(arr.length<3)return '—';
  const melhor=arr.filter(x=>hb?x<val:x>val).length;
  return Math.round(melhor/(arr.length-1)*100)+'º pct';
 };
 const eixosFii={
  'P/VP':fii.p_vp>0?Math.max(0,Math.min(4,(1.25-fii.p_vp)/0.45*4)):null,
  'DY':fii.dy>0?Math.max(0,Math.min(4,fii.dy>17.5?1.5:fii.dy/14*4)):null,
  'Spread':fii.spread_ntnb!=null?Math.max(0,Math.min(4,(fii.spread_ntnb+1)/6*4)):null,
  'Liquidez':fii.liquidez>0?Math.max(0,Math.min(4,Math.log10(Math.max(1,fii.liquidez))/7*4)):null,
  'Qualidade':fii.score!=null?Math.max(0,Math.min(4,fii.score/25)):null
 };
 let body='';
 if(FA_K.has(st.sub)&&faOk())body=faSlot(st.sub);
 else if(st.sub==='setor'){const fc=FC()?.fundoFii?.(fii.ticker)||{};body=gsHtml({ticker:fii.ticker,mercado:'BR',classe:'fii',preco:fii.cotacao,fii:{meses:fc.meses,rend:fc.rend,tipo:fii.tipo,pvp:N(fii.p_vp),dy:N(fii.dy),ffo_yield:N(fii.ffo_yield)>0?N(fii.ffo_yield):null,vac:fii.tipo==='Tijolo'?N(fii.vacancia):null}})}
 else if(st.sub==='visao'){
  const gObj={ticker:fii.ticker,justo:vpEst};
  const tagsHtml=(fii.selos?.length||fii.alertas?.length)?'<div style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 12px">'+(fii.selos||[]).map(x=>'<span class="ap-tag st-ativa">'+E(x)+'</span>').join('')+(fii.alertas||[]).map(x=>'<span class="ap-tag" style="background:rgba(239,68,68,.12);color:#EF4444;border-color:rgba(239,68,68,.35)">⚠ '+E(x)+'</span>').join('')+'</div>':'';
  const c1318=fiiCtx(fii);
  body=leituraFii(fii,c1318)+painelFii(fii,c1318)+'<div class="ap-2 ap-2w"><section class="ap-card"><h3>Cotação (linha dourada = VP estimado)</h3>'+grafico(gObj)+'</section><section class="ap-card"><h3>Resumo do FII</h3>'+tagsHtml+'<div class="ap-kv">'+
   [['Nota FII',fii.score+'/100'],['P/VP',fmt(fii.p_vp,2)+'x'],['DY 12m',pct(fii.dy)],['Spread NTN-B',sinal(fii.spread_ntnb,2)],
    ['Vacância',fii.tipo==='Tijolo'&&fii.vacancia!=null?fmt(fii.vacancia,1)+'%':'—'],['Liquidez/dia',cmp(fii.liquidez)],
    [fii.vp_cota?'VP por cota (CVM)':'VP estimado',vpEst?brl(vpEst):'—'],['Dividendo/mês (~)',divM?brl(divM):'—'],
    ['❄️ Nº Mágico',nMag?nMag+' cotas':'—'],['Capital p/ Nº Mágico',nMag&&fii.cotacao?brl(nMag*fii.cotacao):'—']].map(([k,v])=>'<div><span>'+k+'</span><b>'+v+'</b></div>').join('')+'</div>'+
   '<h4>Minha tese</h4>'+(tese?'<p>Alvo <b>'+brl(tese.alvo)+'</b> · '+E(tese.texto).slice(0,160)+'</p>':'<p class="ap-mut">Sem tese salva para '+E(fii.ticker)+'.</p>')+
   '<button type="button" class="btn s" data-ap-fiitese="'+E(fii.ticker)+'">'+(tese?'Editar tese':'+ Salvar tese')+'</button></section></div>';
 }else if(st.sub==='raiox'){
  const M=[['Score FII','score',1,'/100'],['P/VP','p_vp',0,'x'],['DY 12m','dy',1,'%'],['Spread NTN-B','spread_ntnb',1,'%'],['Vacância','vacancia',0,'%'],['Liquidez/dia','liquidez',1,'R$']];
  body='<div class="ap-2"><section class="ap-card"><h3>Raio-X FII <b class="ap-big">'+fii.score+'</b><small>/ 100</small></h3>'+radarSvg({eixos:eixosFii})+
   '<p class="ap-mut">Pilares de 0 a 4 combinando desconto no VP, yield sustentável (com trava anti-Yield Trap &gt;17,5%), spread real sobre NTN-B ('+fmt(ntnb,1)+'%) e liquidez.</p></section>'+
   '<section class="ap-card"><h3>Comparar com pares · '+E(grupoLbl)+' <small>('+pares.length+')</small></h3><div class="ap-scroll"><table class="ap-t"><thead><tr><th>Métrica</th><th>'+E(fii.ticker)+'</th><th>Mediana</th><th>Posição</th></tr></thead><tbody>'+
   M.map(([t,k,hb,u])=>{
    const val=fii[k],med=median(pares.map(x=>x[k]).filter(x=>x!=null));
    const fmtM=v=>v==null?'—':u==='R$'?cmp(v):u==='/100'?Math.round(v)+'/100':fmt(v,u==='x'?2:1)+u;
    return '<tr><td>'+t+'</td><td class="ap-n"><b>'+fmtM(val)+'</b></td><td class="ap-n">'+fmtM(med)+'</td><td class="ap-n">'+posFii(k,hb===1)+'</td></tr>';
   }).join('')+'</tbody></table></div></section></div>';
 }else if(st.sub==='div'){
  const inp=(k,v,l,s='any')=>'<label>'+l+'<input type="number" step="'+s+'" data-ap-calc="'+k+'" value="'+(v==null?'':Math.round(v*1e4)/1e4)+'"></label>';
  body='<div class="ap-calcs" data-preco="'+(fii.cotacao||'')+'">'+
   '<section class="ap-card" data-calc="fii_bazin"><h4>Preço Teto · Bazin FII</h4><p class="ap-mut">Dividendo 12m ÷ DY mínimo desejado</p>'+inp('dpa',dpaEst,'Dividendo 12m/cota (R$)')+inp('y',fii.tipo==='Papel'?11:9,'DY mínimo exigido (%)','0.5')+'<p class="ap-res"></p></section>'+
   '<section class="ap-card" data-calc="fii_spread"><h4>Preço Teto · Spread NTN-B</h4><p class="ap-mut">Dividendo 12m ÷ (NTN-B + Spread real)</p>'+inp('dpa',dpaEst,'Dividendo 12m/cota (R$)')+inp('ntnb',ntnb,'NTN-B referência (%)','0.1')+inp('sp',fii.tipo==='Papel'?3.5:2.5,'Spread exigido (%)','0.25')+'<p class="ap-res"></p></section>'+
   '<section class="ap-card" data-calc="fii_renda"><h4>❄️ Bola de Neve &amp; Renda Passiva</h4><p class="ap-mut">Simule sua renda mensal isenta de IR e quantas cotas o dividendo compra por mês</p>'+inp('cotas',nMag||100,'Quantidade de cotas','1')+inp('divm',divM,'Dividendo mensal/cota (R$)','0.01')+'<p class="ap-res"></p></section></div>'+
   '<p class="ap-mut">Valores pré-preenchidos com a cotação e o DY 12m do snapshot atual. Edite qualquer campo para simular em tempo real.</p>';
 }else{
  body='<section class="ap-card"><h3>'+E(fii.ticker)+' · '+E(fii.tipo)+'</h3><div class="ap-kv">'+
   [['Tipo',fii.tipo||'—'],['Segmento',fii.segmento||'—'],['Cotação atual',brl(fii.cotacao)],['VP estimado / cota',vpEst?brl(vpEst):'—'],
    ['P/VP',fmt(fii.p_vp,2)+'x'],['DY 12 meses',pct(fii.dy)],['Spread sobre NTN-B ('+fmt(ntnb,1)+'%)',sinal(fii.spread_ntnb,2)],
    ['Vacância física',fii.tipo==='Tijolo'&&fii.vacancia!=null?fmt(fii.vacancia,1)+'%':'Não aplicável / indisponível'],
    ['Liquidez média diária',cmp(fii.liquidez)],['Score FII (0–100)',fii.score+'/100'],
    ['FFO yield',fii.ffo_yield>0?pct(fii.ffo_yield):'—'],['Valor de mercado',fii.valor_mercado>0?cmp(fii.valor_mercado):'—'],
    ...(fii.tipo==='Tijolo'&&fii.qtd_imoveis>0?[['Imóveis',String(fii.qtd_imoveis)],['Cap rate',fii.cap_rate>0?pct(fii.cap_rate):'—'],['Preço / m²',fii.preco_m2>0?brl(fii.preco_m2):'—'],['Aluguel / m²',fii.aluguel_m2>0?brl(fii.aluguel_m2):'—']]:[]),
    ['Fonte dos dados','Snapshot público B3 / Cloudflare']].map(([k,v])=>'<div><span>'+k+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
   (fii.selos?.length?'<p class="ap-mut"><b>Pontos fortes:</b> '+E(fii.selos.join(' · '))+'</p>':'')+
   (fii.alertas?.length?'<p class="ap-mut" style="color:#EF4444"><b>Pontos de atenção:</b> '+E(fii.alertas.join(' · '))+'</p>':'')+'</section>';
 }
 if(!FA_K.has(st.sub)&&(st.sub==='empresa'||st.sub==='div')){const fc=FC()?.htmlFii?.(fii.ticker,st.sub,{preco:fii.cotacao})||'';body=st.sub==='div'?magicoHtml(fii,divM)+fc+body:body+fc}
 if(fii.fonteCvm||pxF)body+='<p class="ap-mut">'+(pxF?'Cotação: '+E(pxF.fonte)+'. ':'')+(fii.fonteCvm?'Segmento, VP'+(fii.vac_ref?', vacância':'')+(fii.rend12!=null?' e DY':'')+' pelos informes da CVM'+(fii.rend12!=null?' e rendimentos da B3':'')+(fii.vp_ref?' (VP de '+E(fii.vp_ref)+')':'')+'.':'')+(fii.vac_duvida!=null?' A vacância do snapshot ('+fmt(fii.vac_duvida,1)+'%) não bate com a renda que o fundo distribui e a CVM deixou de publicar vacância; fica sem número até conferir no relatório gerencial.':'')+'</p>';
 if(st.sub==='visao'||st.sub==='div')body+=w.DiarioModelosSetor?.htmlFii?.(fii,st.fiis?.gerado_em,()=>render())||''; /* v1697 */
 if(st.sub==='visao'||st.sub==='raiox'||st.sub==='div')body+=faSlot(st.sub);
 return '<div class="ap-ativo">'+barraAtivoTopo(fii.ticker,'FII B3')+
  '<header class="ap-hero"><div class="ap-hero-l"><div class="ap-hero-t"><h2>'+logo(fii.ticker)+E(fii.ticker)+'</h2><div class="ap-tags"><span class="ap-tag">'+E(fii.tipo)+'</span><span class="ap-tag">'+E(fii.segmento)+'</span><span class="ap-tag st-ativa">Score '+fii.score+'/100</span></div></div>'+
  '<div class="ap-hk" style="margin-top:10px"><div><span>Cotação</span><b'+(w.DiarioPreco?.attrs?.(fii.ticker,'BR','px',{fmt:'brl'})||'')+'>'+brl(fii.cotacao)+'</b></div><div><span>VP estimado (P/VP '+fmt(fii.p_vp,2)+')</span><b>'+(vpEst?brl(vpEst)+' <small class="'+cor(uVp)+'">'+sinal(uVp,1)+'</small>':'—')+'</b></div><div><span>DY 12m</span><b class="'+(fii.dy>17.5?'ap-r':'ap-g')+'">'+pct(fii.dy)+'</b></div><div><span>Número Mágico</span><b>'+(nMag?nMag.toLocaleString('pt-BR')+' <small>cotas · '+brl(nMag*fii.cotacao)+'</small>':'—')+'</b></div></div></div>'+
  '<div class="ap-acoes"><button type="button" class="ui-cta" data-noclaro data-dt815="foco" data-tk="'+E(fii.ticker)+'">Gráfico no Terminal</button><div class="ap-acoes-sec"><button type="button" class="btn s ap-btn-acc" data-ap-fii-conselho="'+E(fii.ticker)+'">✦ Parecer Graham + Munger</button><button type="button" class="btn s" data-ap-fiitese="'+E(fii.ticker)+'">+ Salvar Tese</button>'+faAcoes(fii.ticker)+'<button type="button" class="btn s ap-btn-acc" data-ap-cetico="'+E(fii.ticker)+'" data-ap-cetico-tipo="fii">Testar com Munger</button></div></div></header>'+
  subsHtml(faSubs(subs))+fe1593Slot(fii.ticker,'fii')+body+'</div>';
}
function gaugeSvg(lbl,val,min,max,unit,inv=false,unit2=0,naLabel=''){
 const ok=val!=null&&Number.isFinite(Number(val));
 const isNA=!ok&&!!naLabel;
 const v=ok?Number(val):0;
 const t=ok?Math.max(0,Math.min(1,(v-min)/Math.max(1e-6,max-min))):0.5;
 const ang=Math.PI*(1-t),r=38,cx=50,cy=48;
 const nx=cx+Math.cos(ang)*(r-6),ny=cy-Math.sin(ang)*(r-6);
 const score=inv?(1-t):t;
 const col=!ok?'#64748b':score>=0.6?'#10b981':score>=0.35?'#f59e0b':'#ef4444';
 const txt=isNA?'N/A':!ok?'—':(unit==='%'?fmt(v,1)+'%':unit==='x'?fmt(v,unit2||1)+'x':unit==='p.p.'?sinalN(v,1)+' p.p.':unit==='/100'?Math.round(v)+'/100':unit?fmt(v,1)+' '+unit:fmt(v,1));
 return '<div class="ap-gauge" title="'+(isNA?E(lbl+' não se aplica ao setor '+naLabel):E(lbl+' '+txt))+'"><span class="ap-g-lbl">'+E(lbl)+'</span><svg viewBox="0 0 100 58" class="ap-g-svg" aria-label="'+E(lbl)+' '+E(txt)+'">'+
  '<path d="M 12 48 A 38 38 0 0 1 88 48" fill="none" stroke="currentColor" stroke-opacity=".14" stroke-width="7" stroke-linecap="round"/>'+
  (isNA?'':inv
   ?'<path d="M 12 48 A 38 38 0 0 1 36 13" fill="none" stroke="#10b981" stroke-width="7" stroke-linecap="round"/><path d="M 38 12 A 38 38 0 0 1 62 12" fill="none" stroke="#f59e0b" stroke-width="7"/><path d="M 64 13 A 38 38 0 0 1 88 48" fill="none" stroke="#ef4444" stroke-width="7" stroke-linecap="round"/>'
   :'<path d="M 12 48 A 38 38 0 0 1 36 13" fill="none" stroke="#ef4444" stroke-width="7" stroke-linecap="round"/><path d="M 38 12 A 38 38 0 0 1 62 12" fill="none" stroke="#f59e0b" stroke-width="7"/><path d="M 64 13 A 38 38 0 0 1 88 48" fill="none" stroke="#10b981" stroke-width="7" stroke-linecap="round"/>')+
  (ok?'<line x1="'+cx+'" y1="'+cy+'" x2="'+nx.toFixed(1)+'" y2="'+ny.toFixed(1)+'" stroke="'+col+'" stroke-width="2.5" stroke-linecap="round"/><circle cx="'+cx+'" cy="'+cy+'" r="3.5" fill="'+col+'"/>':'')+
  '</svg><b style="color:'+col+'">'+E(txt)+(isNA?' <small style="font-weight:500;font-size:10px;opacity:.75">· '+E(naLabel)+'</small>':'')+'</b></div>';
}
function painelAmplya(r){
 const SI=w.DiarioScreenersInteligencia;
 const mg=SI?.calcMargemSeguranca?SI.calcMargemSeguranca(r.justo,r.preco):(r.justo>0&&r.preco>0?((r.justo-r.preco)/r.justo)*100:null);
 const san=(k,v)=>SI?.sanitizarIndicador?SI.sanitizarIndicador(k,v,r):{ok:v!=null&&Number.isFinite(v),valor:v,motivo:null,periodo:'12M'};
 const gRot=(lbl,k,v,lo,hi,u,inv)=>{
  const s=san(k,v);
  const per=s.periodo||'12M';
  const lblPer=lbl+' ('+per+')';
  if(!s.ok)return gaugeSvg(lblPer,null,lo,hi,u,inv,0,s.motivo||'N/D');
  return gaugeSvg(lblPer,s.valor,lo,hi,u,inv,0,'');
 };
 const precos=[['Atual',r.preco,'#38bdf8'],['Justo médio',r.justo,'#f59e0b'],['Graham',r.graham,'#10b981'],['Bazin',r.bazin,'#8b5cf6'],['Gordon',r.gordon,'#06b6d4']].filter(x=>x[1]!=null&&x[1]>0);
 const maxP=Math.max(1,...precos.map(x=>x[1]));
 const scorePct=r.nota!=null?Math.max(0,Math.min(100,Math.round((r.nota/4)*100))):0;
 const circ=2*Math.PI*34,dash=(circ*scorePct/100).toFixed(1);
 return '<div class="ap-amplya">'+
  '<section class="ap-card ap-amp-gauges"><header class="ap-amp-hd"><h3>Painel de Indicadores</h3><small class="ap-mut">Cada indicador mostra seu período · valores extremos viram N/D com motivo'+(r.fiscal?.ate?' · balanço oficial de '+r.fiscal.ate.split('-').reverse().join('/'):'')+'</small></header>'+
  '<div class="ap-g-grid">'+
   gRot('ROIC','roic',r.roic,0,30,'%',false)+
   gRot('ROE','roe',r.roe,0,30,'%',false)+
   gRot(r.dyPago!=null?'Dividendo pago':'Dividendo anunciado','dy',r.dyNota,0,14,'%',false)+
   gRot('Cresc. do lucro','cresc_lucro_12m',r.g1,-20,40,'%',false)+
   gRot('DL / EBITDA','div_liq_ebitda',r.div_liq_ebitda,0,4.5,'x',true)+
   gRot('P / L','pl',r.pl,0,30,'x',true)+
  '</div></section>'+
  '<div class="ap-amp-row">'+
   '<section class="ap-card"><header class="ap-amp-hd"><h3>Estimativas de Preço</h3>'+(mg!=null?'<span class="ap-tag '+(mg>=0?'st-ativa':'')+'" title="Margem de segurança = (Justo − Preço) ÷ Justo">Margem seg. '+sinal(mg,1)+'</span>':(r.motivoIndisponivel?'<span class="ap-tag" title="'+E(r.motivoIndisponivel)+'">N/D</span>':''))+'</header>'+
   '<div class="ap-pbar-list">'+(precos.length?precos.map(([l,v,c])=>'<div class="ap-pbar-row"><span>'+l+'</span><div class="ap-pbar-track"><i style="width:'+Math.max(6,Math.round(v/maxP*100))+'%;background:'+c+'"></i></div><b>'+brl(v)+'</b></div>').join(''):'<p class="ap-mut">'+E(r.motivoIndisponivel||'Sem estimativas calculadas.')+'</p>')+'</div></section>'+
   '<section class="ap-card ap-amp-aval"><header class="ap-amp-hd"><h3>Avaliação Geral</h3><small class="ap-mut">Pilares da nota</small></header>'+
   '<div class="ap-amp-aval-grid"><div class="ap-amp-rad">'+radarSvg(r)+'</div><div class="ap-ring-wrap"><svg viewBox="0 0 84 84" class="ap-ring-svg"><circle cx="42" cy="42" r="34" fill="none" stroke="currentColor" stroke-opacity=".12" stroke-width="7"/><circle cx="42" cy="42" r="34" fill="none" stroke="'+(scorePct>=65?'#10b981':scorePct>=45?'#f59e0b':'#ef4444')+'" stroke-width="7" stroke-linecap="round" stroke-dasharray="'+dash+' '+circ.toFixed(1)+'" transform="rotate(-90 42 42)"/></svg><div class="ap-ring-txt"><b>'+nt(r.nota)+'</b><small>de 100</small></div></div></div></section>'+
  '</div></div>';
}
function carregaHistFund(tk,mkt){
 st.histF=st.histF||{};
 const key=mkt+':'+tk;
 if(st.histF[key])return;
 if(typeof w.DiarioHistoricoFundamentos?.carregar!=='function')return;
 st.histF[key]={loading:1};
 w.DiarioHistoricoFundamentos.carregar(tk,mkt)
  .then(res=>{st.histF[key]={ok:1,res};if(st.tk===tk)render()})
  .catch(err=>{st.histF[key]={erro:err?.message||'Indisponível'};if(st.tk===tk)render()});
}
function histFundHtml(tk,mkt){
 if(typeof w.DiarioHistoricoFundamentos?.carregar!=='function')return '';
 st.histF=st.histF||{};
 const key=mkt+':'+tk,h=st.histF[key];
 if(!h){setTimeout(()=>carregaHistFund(tk,mkt),0);return '<section class="ap-card ap-hist-wrap"><header class="ap-amp-hd"><h3>Histórico Fundamentalista (10 anos)</h3><small class="ap-mut">Carregando DY%, ROE e DRE ('+(mkt==='US'?'SEC':'CVM')+')…</small></header></section>';}
 if(h.loading)return '<section class="ap-card ap-hist-wrap"><header class="ap-amp-hd"><h3>Histórico Fundamentalista (10 anos)</h3><small class="ap-mut">Carregando séries anuais…</small></header></section>';
 if(h.erro||!h.res?.c?.serie?.length)return '';
 const serie=h.res.c.serie.slice(-10),mo=mkt==='US'?'US$ ':'R$ ';
 const bi=v=>v==null||!Number.isFinite(v)?'—':Math.abs(v)>=1e9?fmt(v/1e9,1)+'B':Math.abs(v)>=1e6?fmt(v/1e6,0)+'M':fmt(v,0);
 const lineCard=(titulo,pts,corLinha,unit='%')=>{
  const p=pts.filter(x=>x.y!=null&&Number.isFinite(x.y));
  if(p.length<2)return '<div class="ap-hist-card"><h4>'+E(titulo)+'</h4><p class="ap-mut">Série insuficiente.</p></div>';
  const W=340,H=146,PL=38,PR=10,PT=14,PB=22;
  const ys=p.map(x=>x.y),mn=Math.min(0,...ys),mx=Math.max(...ys,1),sp=mx-mn||1;
  const med=ys.reduce((a,b)=>a+b,0)/ys.length;
  const X=i=>PL+(W-PL-PR)*(p.length===1?.5:i/(p.length-1)),Y=v=>PT+(H-PT-PB)*(1-(v-mn)/sp);
  const path=p.map((x,i)=>(i?'L':'M')+X(i).toFixed(1)+','+Y(x.y).toFixed(1)).join(' ');
  const grid=[mn,mn+sp/2,mx].map(v=>'<line x1="'+PL+'" x2="'+(W-PR)+'" y1="'+Y(v).toFixed(1)+'" y2="'+Y(v).toFixed(1)+'" stroke="currentColor" stroke-opacity=".11" stroke-dasharray="3 3"/><text x="'+(PL-5)+'" y="'+(Y(v)+3).toFixed(1)+'" text-anchor="end" font-size="9.5" fill="currentColor" opacity=".55">'+fmt(v,1)+unit+'</text>').join('');
  const medY=Y(med).toFixed(1);
  return '<div class="ap-hist-card"><div class="ap-hist-hd"><h4>'+E(titulo)+'</h4><small class="ap-mut">Média '+fmt(med,1)+unit+'</small></div>'+
   '<svg viewBox="0 0 '+W+' '+H+'" class="ap-hist-svg" role="img" aria-label="'+E(titulo)+'">'+grid+
   '<line x1="'+PL+'" x2="'+(W-PR)+'" y1="'+medY+'" y2="'+medY+'" stroke="'+corLinha+'" stroke-opacity=".45" stroke-dasharray="4 3"/>'+
   '<path d="'+path+'" fill="none" stroke="'+corLinha+'" stroke-width="2.2" stroke-linejoin="round"/>'+
   p.map((x,i)=>'<circle cx="'+X(i).toFixed(1)+'" cy="'+Y(x.y).toFixed(1)+'" r="3" fill="'+corLinha+'"><title>'+x.ano+': '+fmt(x.y,2)+unit+'</title></circle><text x="'+X(i).toFixed(1)+'" y="'+(H-6)+'" text-anchor="middle" font-size="9" fill="currentColor" opacity=".55">'+String(x.ano).slice(-2)+'</text>').join('')+
   '</svg></div>';
 };
 const dreCard=()=>{
  const p=serie.filter(x=>Number.isFinite(x.rec)||Number.isFinite(x.luc));
  if(p.length<2)return '<div class="ap-hist-card"><h4>DRE · Receita × Lucro</h4><p class="ap-mut">Série insuficiente.</p></div>';
  const W=340,H=146,PL=44,PR=8,PT=14,PB=22;
  const vals=p.flatMap(x=>[x.rec,x.luc]).filter(Number.isFinite);
  const mn=Math.min(0,...vals),mx=Math.max(1,...vals),sp=mx-mn||1;
  const Y=v=>PT+(H-PT-PB)*(1-(v-mn)/sp),y0=Y(0),step=(W-PL-PR)/p.length,bw=Math.max(3,Math.min(11,step*.34));
  const grid=[mn,mx/2,mx].map(v=>'<line x1="'+PL+'" x2="'+(W-PR)+'" y1="'+Y(v).toFixed(1)+'" y2="'+Y(v).toFixed(1)+'" stroke="currentColor" stroke-opacity=".11" stroke-dasharray="3 3"/><text x="'+(PL-5)+'" y="'+(Y(v)+3).toFixed(1)+'" text-anchor="end" font-size="9" fill="currentColor" opacity=".55">'+E(bi(v))+'</text>').join('');
  const bars=p.map((x,i)=>{
   const cx=PL+step*(i+.5);
   const rH=Number.isFinite(x.rec)?'<rect x="'+(cx-bw-1).toFixed(1)+'" y="'+Math.min(y0,Y(x.rec)).toFixed(1)+'" width="'+bw.toFixed(1)+'" height="'+Math.max(1,Math.abs(Y(x.rec)-y0)).toFixed(1)+'" rx="1.5" fill="#38bdf8"><title>'+x.ano+' Receita: '+mo+bi(x.rec)+'</title></rect>':'';
   const lH=Number.isFinite(x.luc)?'<rect x="'+(cx+1).toFixed(1)+'" y="'+Math.min(y0,Y(x.luc)).toFixed(1)+'" width="'+bw.toFixed(1)+'" height="'+Math.max(1,Math.abs(Y(x.luc)-y0)).toFixed(1)+'" rx="1.5" fill="'+(x.luc>=0?'#10b981':'#ef4444')+'"><title>'+x.ano+' Lucro: '+mo+bi(x.luc)+'</title></rect>':'';
   return rH+lH+'<text x="'+cx.toFixed(1)+'" y="'+(H-6)+'" text-anchor="middle" font-size="9" fill="currentColor" opacity=".55">'+String(x.ano).slice(-2)+'</text>';
  }).join('');
  return '<div class="ap-hist-card"><div class="ap-hist-hd"><h4>DRE · Receita × Lucro ('+mo.trim()+')</h4><small class="ap-mut"><span style="color:#38bdf8">■</span> Rec. <span style="color:#10b981">■</span> Lucro</small></div>'+
   '<svg viewBox="0 0 '+W+' '+H+'" class="ap-hist-svg" role="img" aria-label="DRE Receita e Lucro">'+grid+bars+'</svg></div>';
 };
 /* v1229: Bandas Históricas de Múltiplos (P/L e P/VP · Média ±1σ de 5–10 anos) */
 const bandCard=(titulo,pts,corLinha,maxCap)=>{
  const p=pts.filter(x=>x.y!=null&&Number.isFinite(x.y)&&x.y>0&&x.y<maxCap);
  if(p.length<3)return '';
  const ys=p.map(x=>x.y),med=ys.reduce((a,b)=>a+b,0)/ys.length;
  const sd=Math.sqrt(ys.reduce((a,b)=>a+Math.pow(b-med,2),0)/ys.length)||0;
  const hi1=med+sd,lo1=Math.max(0,med-sd),ult=ys[ys.length-1];
  const z=sd>0.01?(ult-med)/sd:0;
  const zTag=z<=-0.75?{cls:'ap-g',tx:'Abaixo de −1σ (barato)'}:z>=0.75?{cls:'ap-r',tx:'Acima de +1σ (esticado)'}:{cls:'ap-mut',tx:'Na média histórica'};
  const W=340,H=146,PL=38,PR=10,PT=14,PB=22;
  const mn=Math.max(0,Math.min(...ys,lo1)*0.88),mx=Math.max(...ys,hi1)*1.08,sp=mx-mn||1;
  const X=i=>PL+(W-PL-PR)*(p.length===1?.5:i/(p.length-1)),Y=v=>PT+(H-PT-PB)*(1-(v-mn)/sp);
  const path=p.map((x,i)=>(i?'L':'M')+X(i).toFixed(1)+','+Y(x.y).toFixed(1)).join(' ');
  const grid=[mn,med,mx].map(v=>'<line x1="'+PL+'" x2="'+(W-PR)+'" y1="'+Y(v).toFixed(1)+'" y2="'+Y(v).toFixed(1)+'" stroke="currentColor" stroke-opacity=".11" stroke-dasharray="3 3"/><text x="'+(PL-5)+'" y="'+(Y(v)+3).toFixed(1)+'" text-anchor="end" font-size="9.5" fill="currentColor" opacity=".55">'+fmt(v,1)+'x</text>').join('');
  const yHi=Y(hi1).toFixed(1),yLo=Y(lo1).toFixed(1),yMed=Y(med).toFixed(1);
  return '<div class="ap-hist-card"><div class="ap-hist-hd"><h4>'+E(titulo)+' · Bandas ±1σ</h4><small class="'+zTag.cls+'">'+fmt(ult,1)+'x (méd '+fmt(med,1)+'x · '+sinal(z,1).replace('%','')+'σ)</small></div>'+
   '<svg viewBox="0 0 '+W+' '+H+'" class="ap-hist-svg" role="img" aria-label="'+E(titulo)+' bandas históricas">'+grid+
   '<rect x="'+PL+'" y="'+yHi+'" width="'+(W-PL-PR)+'" height="'+Math.max(1,Number(yLo)-Number(yHi)).toFixed(1)+'" fill="'+corLinha+'" fill-opacity=".12"/>'+
   '<line x1="'+PL+'" x2="'+(W-PR)+'" y1="'+yMed+'" y2="'+yMed+'" stroke="'+corLinha+'" stroke-opacity=".55" stroke-dasharray="4 3"/>'+
   '<path d="'+path+'" fill="none" stroke="'+corLinha+'" stroke-width="2.2" stroke-linejoin="round"/>'+
   p.map((x,i)=>'<circle cx="'+X(i).toFixed(1)+'" cy="'+Y(x.y).toFixed(1)+'" r="3" fill="'+corLinha+'"><title>'+x.ano+': '+fmt(x.y,2)+'x</title></circle><text x="'+X(i).toFixed(1)+'" y="'+(H-6)+'" text-anchor="middle" font-size="9" fill="currentColor" opacity=".55">'+String(x.ano).slice(-2)+'</text>').join('')+
   '</svg><div class="ap-mut" style="font-size:10.5px;margin-top:2px">'+zTag.tx+' · faixa ±1σ: '+fmt(lo1,1)+'x – '+fmt(hi1,1)+'x</div></div>';
 };
 const plBand=bandCard('P/L Histórico',serie.map(x=>({ano:x.ano,y:x.valorMercado>0&&x.luc>0?x.valorMercado/x.luc:null})),'#a78bfa',80);
 const pvpBand=bandCard('P/VP Histórico',serie.map(x=>({ano:x.ano,y:x.valorMercado>0&&x.pl>0?x.valorMercado/x.pl:null})),'#34d399',30);
 return '<section class="ap-card ap-hist-wrap"><header class="ap-amp-hd"><h3>Evolução Histórica &amp; Bandas de Múltiplos (10 anos)</h3><small class="ap-mut">'+(mkt==='US'?'SEC EDGAR + Preço':'CVM DFP + Preço')+' · toque em Histórico 10 anos para PDF completo</small></header>'+
  '<div class="ap-hist-grid">'+
   plBand+pvpBand+
   lineCard('Dividend Yield (%)',serie.map(x=>({ano:x.ano,y:x.dy!=null?x.dy*100:null})),'#38bdf8','%')+
   lineCard('Rentabilidade · ROE (%)',serie.map(x=>({ano:x.ano,y:x.roe!=null?x.roe*100:null})),'#f59e0b','%')+
   dreCard()+
  '</div></section>';
}
/* v1510: métricas de três fontes (SEC, Finnhub, TradingView) com fonte e data em cada número. */
function metricasEuaHtml(tk){const m=w.DiarioMetricasEua;if(typeof m?.htmlFicha!=='function')return '';return m.htmlFicha(tk,{aoCarregar:()=>{if(String(st.tk||'').toUpperCase()===tk)render()}})}
function viewUsAtivo(r){
 if(typeof carregarConsensoBtc==='function')void carregarConsensoBtc(false);
 const tk=String(r.ticker||'').toUpperCase();
 const usd=v=>v==null?'—':'US$ '+Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
 const biUsd=v=>v==null||!Number.isFinite(Number(v))?'—':Math.abs(v)>=1e12?'US$ '+fmt(v/1e12,2)+' tri':Math.abs(v)>=1e9?'US$ '+fmt(v/1e9,1)+' bi':'US$ '+fmt(v/1e6,0)+' mi';
 const cons=w.DiarioConsensoBtc?.consenso_us?.[tk]||null;
 const px=pxUnico1652(tk,'US',cons?.close??r.preco_referencia??r.preco??r.price),fu=w.DiarioDados?.fundamentosUS?.(r,px,cons)||null,pe= // v1652: preço único (DiarioDados.preco, US); consenso/retrato só de reserva
  fu?(fu.peProj??fu.pl):lim1652(cons?.forwardPE??r.forward_pe??r.pl,'pl'),peg=N(r.peg_ratio),roic=N(r.roic),roe=N(r.roe),fcfm=N(r.fcf_margin),r40=N(r.rule_of_40),tsy=fu?fu.tsy:N(r.total_shareholder_yield??r.dividend_yield),sc=N(r.score_quant_us??r.score_total??r.score); // v1654: P/L projetado e yield pela mesma regra do Terminal (DiarioDados.fundamentosUS)
 const sc100=sc!=null?Math.max(0,Math.min(100,Math.round(sc>4?sc:sc*25))):0;
 const circ=2*Math.PI*34,dash=(circ*sc100/100).toFixed(1);
 const eixosUs=Object.fromEntries((w.DiarioScreenersInteligencia?.diagnostics?.('US',r)?.parts||[]).map(p=>[p.name,p.score==null?null:p.score/25])); // v1754: os mesmos pilares da nota
 const consUp=cons?.alvoMedio&&px>0?((cons.alvoMedio/px)-1)*100:null;
 const recMap={strong_buy:'STRONG BUY',buy:'BUY',hold:'HOLD',sell:'SELL',strong_sell:'STRONG SELL'};
 const recLbl=cons?.recChave?(recMap[cons.recChave]||cons.recChave.toUpperCase()):'—';
 const recCls=cons?.recChave==='strong_buy'||cons?.recChave==='buy'?'st-ativa':cons?.recChave==='sell'||cons?.recChave==='strong_sell'?'st-invalidada':'';
 const diasBal=cons?.proxBalanco?Math.ceil((Date.parse(cons.proxBalanco+'T12:00:00Z')-Date.now())/86400000):null;
 const balProx=diasBal!=null&&diasBal>=0&&diasBal<=10;
 const epsSurp=cons?.epsSurpresaPct??null;
 const waccUsd=9.0,spreadUsd=roic!=null?roic-waccUsd:null;
 const pQual=[],pAlert=[];
 if(roic!=null&&roic>=18)pQual.push('retorno sobre capital de elite (ROIC '+fmt(roic,1)+'% vs WACC 9% em USD)');
 else if(roic!=null&&roic>=12)pQual.push('boa criação de valor em dólar (ROIC '+fmt(roic,1)+'%)');
 if(fcfm!=null&&fcfm>=15)pQual.push('forte conversão em caixa livre (FCF Margin '+fmt(fcfm,1)+'%)');
 if(r40!=null&&r40>=40)pQual.push('passa na Regra dos 40 ('+fmt(r40,0)+'%)');
 if(peg!=null&&peg>0&&peg<=1.5)pQual.push('crescimento a preço razoável (PEG '+fmt(peg,2)+')');
 if(epsSurp!=null&&epsSurp>=5)pQual.push('bateu o consenso de lucro no último trimestre (+'+fmt(epsSurp,1)+'%)');
 if(consUp!=null&&consUp>=10)pQual.push('Wall Street vê +'+fmt(consUp,0)+'% de potencial (alvo '+usd(cons.alvoMedio)+')');
 if(tsy!=null&&tsy>=3)pQual.push('retorno ao acionista (dividendos + recompras) de '+fmt(tsy,1)+'%');
 if(balProx)pAlert.push('balanço em '+diasBal+' dia(s) ('+cons.proxBalanco+') — risco de gap pós-resultado');
 if(epsSurp!=null&&epsSurp<=-5)pAlert.push('frustrou o consenso de EPS no último resultado ('+fmt(epsSurp,1)+'%)');
 if(spreadUsd!=null&&spreadUsd<0)pAlert.push('ROIC abaixo do custo de capital em dólar (~9%)');
 if(pe!=null&&pe>=45)pAlert.push('múltiplo esticado (Forward P/E '+fmt(pe,1)+'x)');
 if(consUp!=null&&consUp<=-8)pAlert.push('negocia acima do alvo médio de Wall Street ('+usd(cons.alvoMedio)+')');
 const leituraUs='<section class="ap-card" style="margin-bottom:12px"><div class="ap-inst-head"><h3>🧠 Leitura do Analista (Wall Street)</h3><div style="display:flex;gap:6px;flex-wrap:wrap">'+(balProx?'<span class="ap-tag st-invalidada">⚠ Balanço em '+diasBal+'d</span>':'')+(cons?.recChave?'<span class="ap-tag '+recCls+'">'+E(recLbl)+'</span>':'')+'</div></div>'+
  '<p style="margin:6px 0 0;font-size:13px;line-height:1.45"><b>'+(pQual.length?'Tese construtiva:':'Leitura equilibrada:')+'</b> '+(pQual.length?E(pQual.slice(0,3).join(', ')+'.'):'Acompanhe a evolução de margens, ROIC e múltiplos nos próximos resultados da SEC.')+'</p>'+
  (pAlert.length?'<p class="ap-mut" style="margin:5px 0 0;font-size:12.5px"><b>Ponto de atenção:</b> '+E(pAlert.join('; ')+'.')+'</p>':'')+'</section>';
 const rev30=cons?.rev30dPct??null;
 const consCard='<section class="ap-card" style="margin-bottom:12px"><div class="ap-inst-head"><div><h3>🏛️ Consenso de Wall Street (NYSE / Nasdaq)</h3><p class="ap-mut" style="margin:2px 0 0">Alvo de 12 meses, revisão de consenso (30d), surpresa de lucro e calendário de balanço.</p></div><span class="ap-tag '+recCls+'">'+E(recLbl)+'</span></div>'+
  (cons?'<div class="ap-kv" style="margin-top:8px"><div><span>Alvo Médio (12m)</span><b>'+E(usd(cons.alvoMedio))+(consUp!=null?' <small class="'+cor(consUp)+'">'+sinal(consUp,1)+'</small>':'')+'</b></div><div><span>Faixa (Mín – Máx)</span><b>'+E(usd(cons.alvoMin))+' – '+E(usd(cons.alvoMax))+'</b></div><div><span>Revisão Alvo (30d)</span><b class="'+(rev30!=null?cor(rev30):'')+'">'+(rev30!=null?(rev30>=0?'📈 +':'📉 ')+fmt(rev30,1)+'%':'Acumulando histórico')+'</b></div><div><span>Último EPS (Beat/Miss)</span><b class="'+(epsSurp!=null?cor(epsSurp):'')+'">'+(epsSurp!=null?(epsSurp>=0?'Beat +':'Miss ')+fmt(epsSurp,1)+'%':'—')+'</b></div><div><span>Próximo Balanço</span><b>'+(cons.proxBalanco?E(cons.proxBalanco)+(balProx?' <small class="ap-r">(em '+diasBal+'d)</small>':''):'—')+'</b></div><div><span>Forward P/E</span><b>'+(pe!=null?fmt(pe,1)+'x':'—')+'</b></div></div>'
  :'<p class="ap-mut" style="margin:8px 0 0;font-size:12px">Consenso de Wall Street disponível para as ~260 maiores empresas listadas na NYSE/Nasdaq.</p>')+'</section>';
 const capUsd=N(r.market_cap_usd),fcfYieldUs=N(r.fcf_yield),fcfBi=capUsd>0&&fcfYieldUs>0?(capUsd*(fcfYieldUs/100))/1e9:null;
 const acMi=capUsd>0&&px>0?(capUsd/px)/1e6:null;
 const gUsDef=Math.max(3,Math.min(18,Math.round(N(r.eps_growth_yoy??r.revenue_growth_yoy)??9)));
 /* v1704: preço justo do app em dólar (SEC + juro do dia). Sem conta possível, aparece o motivo. */
 if(!w.DiarioDados?.fichaFiscalUS?.(tk)&&!st.sec12Pedido){st.sec12Pedido=1;w.DiarioDados?.carregarFiscalUS?.().then(j=>{if(!j?.empresas)st.sec12Pedido=0;else if(d.querySelector('[data-pj-eua]'))render()}).catch(()=>{st.sec12Pedido=0})}
 const pjUs=w.DiarioPrecoJustoEUA?.deLinha?.(r,px)||null,pjMg=pjUs?.justo>0&&px>0?(pjUs.justo/px-1)*100:null;
 const dcfUsCard=fcfBi>0&&acMi>0?'<div class="ap-calcs" data-preco="'+px+'" style="margin-bottom:12px"><section class="ap-card" data-calc="dcfus"><div class="ap-inst-head"><div><h3>Simulador: mude as premissas</h3><p class="ap-mut" style="margin:2px 0 0">Caixa descontado em dólar, com as suas taxas. O crescimento inicial vem do último ano.</p></div></div>'+
  '<div class="ap-dcf-in"><label>FCF Base (US$ mi)<input type="number" step="100" data-ap-calc="fcf" value="'+Math.round(fcfBi*1000)+'"></label><label>Cresc. 5 anos (%)<input type="number" step="0.5" data-ap-calc="g1" value="'+gUsDef+'"></label><label>WACC USD (%)<input type="number" step="0.25" data-ap-calc="wacc" value="'+(pjUs?.ke??9)+'"></label><label>Perpetuidade g (%)<input type="number" step="0.25" data-ap-calc="gp" value="3.0"></label><label>Dív. Líq. (US$ mi)<input type="number" step="100" data-ap-calc="dl" value="0"></label><label>Ações (mi)<input type="number" step="1" data-ap-calc="ac" value="'+Math.round(acMi)+'"></label></div>'+
  '<div class="ap-res" style="margin-top:10px"></div></section></div>':'';
 const justoUsCard=pjUs?'<section class="ap-card" data-pj-eua style="margin-bottom:12px"><div class="ap-inst-head"><h3>Preço justo do app</h3>'+(pjMg!=null?'<span class="ap-tag">'+(pjMg>=0?'Abaixo do justo':'Acima do justo')+'</span>':'')+'</div>'+(pjUs.justo!=null?'<div class="ap-kv" style="margin-top:8px"><div><span>Pessimista</span><b>'+E(usd(pjUs.pess))+'</b></div><div><span>Base</span><b>'+E(usd(pjUs.justo))+' <small class="'+cor(pjMg)+'">'+sinal(pjMg,0)+'</small></b></div><div><span>Otimista</span><b>'+E(usd(pjUs.otim))+'</b></div></div>':'<p style="margin:8px 0 0"><b>Sem preço justo.</b></p>')+'<p class="ap-mut" style="margin:8px 0 0;font-size:13px;line-height:1.5">'+E(w.DiarioPrecoJustoEUA.explica(pjUs))+'</p></section>':'';
 const adrInfo1593=ADR_MAP_1593[tk]||null;const full='<div class="ap-ativo">'+barraAtivoTopo(tk,adrInfo1593?'ADR Brasil':'Ação EUA')+
  '<header class="ap-hero"><div class="ap-hero-l"><div class="ap-hero-t"><h2>'+logo(tk)+E(tk)+'</h2><div class="ap-tags"><span class="ap-tag">'+E(r.exchange||'EUA')+'</span><span class="ap-tag">'+E(r.sector||r.setor||'EUA')+'</span>'+(sc!=null?'<span class="ap-tag st-ativa">Score '+fmt(sc100,0)+'/100</span>':'')+(spreadUsd!=null&&spreadUsd>=5?'<span class="ap-tag st-ativa">ROIC &gt; WACC USD</span>':'')+seloD(r,1)+'</div></div><p class="ap-mut ap-hero-emp">'+E(r.company_name||r.empresa||'')+'</p>'+
  '<div class="ap-hk"><div><span>Cotação (USD)</span><b>'+E(usd(px))+'</b></div><div><span>Valor de Mercado</span><b>'+E(biUsd(capUsd))+'</b></div><div><span>Alvo Wall St.</span><b>'+(cons?.alvoMedio?E(usd(cons.alvoMedio))+' <small class="'+cor(consUp)+'">'+sinal(consUp,0)+'</small>':'—')+'</b></div></div></div>'+
  '<div class="ap-acoes"><button type="button" class="ui-cta" data-noclaro data-dt815="foco" data-tk="'+E(tk)+'">Gráfico no Terminal</button><div class="ap-acoes-sec">'+(adrInfo1593?.b3?'<button type="button" class="btn s ap-btn-acc" data-ap-ativo="'+E(adrInfo1593.b3)+'">Ver '+E(adrInfo1593.b3)+' na B3 →</button>':'')+'<button type="button" class="btn s" data-hf-abrir="'+E(tk)+'" data-hf-market="US">Histórico 10 anos</button><button type="button" class="btn s ap-btn-acc" data-ap-us-conselho="'+E(tk)+'">Parecer Munger (Conselho)</button>'+faAcoes(tk)+'</div></div></header>'+
  '</div>';
 const raioxUsHtml='<div class="ap-amplya">'+
  '<section class="ap-card ap-amp-gauges"><header class="ap-amp-hd"><h3>Painel de Indicadores EUA</h3><small class="ap-mut">Padrão institucional NYSE / Nasdaq</small></header>'+
  '<div class="ap-g-grid">'+
   gaugeSvg('ROIC',roic,0,35,'%',false)+
   gaugeSvg('ROE',roe,0,35,'%',false)+
   gaugeSvg('FCF Margin',fcfm,-5,35,'%',false)+
   gaugeSvg('Rule of 40',r40,0,60,'%',false)+
   gaugeSvg('Fwd P/E',pe,0,40,'x',true)+
   gaugeSvg('PEG Ratio',peg,0,3,'x',true)+
  '</div></section>'+
  '<div class="ap-amp-row">'+
   '<section class="ap-card"><header class="ap-amp-hd"><h3>Indicadores Completos</h3>'+(r.documento_balanco_tipo?'<small class="ap-mut">SEC '+E(r.documento_balanco_tipo)+' · '+E(String(r.documento_balanco_data||'').slice(0,10))+'</small>':'')+'</header>'+
   '<div class="ap-kv">'+
    [['Forward P/E',pe!=null?fmt(pe,1)+'x':'—'],['P/L (TTM)',N(r.pl)!=null?fmt(N(r.pl),1)+'x':'—'],['P/VP',N(r.pvp)!=null?fmt(N(r.pvp),2)+'x':'—'],['EV/EBITDA',N(r.ev_ebitda)!=null?fmt(N(r.ev_ebitda),1)+'x':'—'],
     ['EV/FCF',N(r.ev_fcf)!=null?fmt(N(r.ev_fcf),1)+'x':'—'],['PEG Ratio',peg!=null?fmt(peg,2):'—'],['FCF Yield',pct(fcfYieldUs)],['Total Yield',pct(tsy)],
     ['Spread ROIC−WACC',spreadUsd!=null?(spreadUsd>=0?'+':'')+fmt(spreadUsd,1)+' pp':'—'],['Dividend Yield',pct(N(r.dividend_yield))],['Margem Líq.',pct(N(r.margem_liquida))],['Cresc. Receita',pct(N(r.revenue_growth_yoy))],
     ['DL / EBITDA',N(r.net_debt_ebitda)!=null?fmt(N(r.net_debt_ebitda),1)+'x':'—'],['RSI 14',fmt(N(r.rsi_14),0)],['Dist. MM200',sinal(N(r.dist_mm200_pct),1)],['Mom. 12m',sinal(N(r.momentum_12_1),1)]].map(([k,v])=>'<div><span>'+k+'</span><b>'+v+'</b></div>').join('')+'</div>'+
   (r.documento_balanco_url?'<p style="margin:10px 0 0"><a href="'+E(r.documento_balanco_url)+'" target="_blank" rel="noopener">Abrir balanço oficial na SEC EDGAR ↗</a></p>':'')+'</section>'+
   '<section class="ap-card ap-amp-aval"><header class="ap-amp-hd"><h3>Avaliação Geral EUA</h3><small class="ap-mut">5 pilares quantitativos</small></header>'+
   '<div class="ap-amp-aval-grid"><div class="ap-amp-rad">'+radarSvg({eixos:eixosUs})+'</div><div class="ap-ring-wrap"><svg viewBox="0 0 84 84" class="ap-ring-svg"><circle class="ap-ring-bg" cx="42" cy="42" r="34"/><circle class="ap-ring-fg" cx="42" cy="42" r="34" stroke-dasharray="'+dash+' '+circ.toFixed(1)+'" stroke-dashoffset="0"/></svg><div class="ap-ring-txt"><b>'+sc100+'</b><small>/100</small></div></div></div>'+
   '<p class="ap-mut" style="margin:8px 0 0;font-size:12px">'+(sc100>=70?'Empresa com fundamentos de alta qualidade e retorno em USD acima do custo de capital.':sc100>=50?'Fundamentos equilibrados. Compare valuation e crescimento antes de alocar.':'Atenção aos múltiplos ou margens em dólar antes de aumentar posição.')+'</p></section>'+
  '</div></div>';
 const subs=faSubs([['visao','Visão geral'],...(GS()?[['setor','Setor']]:[]),['raiox','Raio-X'],['div','Valuation & DCF']]);
 if(!subs.some(x=>x[0]===st.sub))st.sub='visao';
 let usBody='';
 if(FA_K.has(st.sub)&&faOk())usBody=faSlot(st.sub);
 else if(st.sub==='setor')usBody=gsHtml({ticker:tk,mercado:'US',setor:r.setor||r.sector,sic:r.sic,preco:px,cap:N(r.market_cap_usd),pl:N(r.pl)??pe,dy:N(r.dividend_yield),pvp:N(r.pvp)});
 else if(st.sub==='visao')usBody=fe1593Slot(tk,adrInfo1593?'adr':'us')+leituraUs+cardRankingsAtivoV1519(r,'us')+consCard+(w.DiarioFichaExtras1390?.html?.({ticker:tk,preco_referencia:px,pl:pe,dividend_yield:tsy},'us',null)||'')+(faOk()?faSlot('visao'):'');
 else if(st.sub==='raiox'){fcPreparar(['eua','sec'],tk);usBody=raioxUsHtml+(FC()?.htmlUs?.(tk,'raiox',{rows:st.usRows||[]})||'')+(faOk()?faSlot('raiox'):'');}
 else if(st.sub==='div')usBody=justoUsCard+(dcfUsCard||'<section class="ap-card"><p class="ap-mut">DCF em USD indisponível para este ticker (sem FCF positivo na base).</p></section>')+histFundHtml(tk,'US')+metricasEuaHtml(tk)+(faOk()?faSlot('div'):'');
 const i=full.indexOf('</header>')+9;
 return full.slice(0,i)+subsHtml(subs)+usBody+'</div>';
}
/* v1233/v1234: Releases automáticos (CVM IPE), Guidance (Prometeu x Entregou) e Mudança de Tom da Gestão (100% local + Áurea IA) */
const K_GESTAO='dt-gestao-calls-v1233',K_CVMREL='dt-cvm-rel-cache-v1234',K_CONSBTC='dt-cons-btc-cache-v1235';
let _cvmRelLoad=0,_consBtcLoad=0;
/* v1745: os três arquivos públicos grandes (1,2 MB) saem do localStorage, que tem 5 MB para o app inteiro, e ficam no cache de arquivos do navegador. */
const CACHE_GRANDES='dados-grandes-v1745',HORAS_GRANDES=6*3600000;
const urlGrande=k=>'./cache-local/'+k;
async function lerGrande(k){try{const r=await(await w.caches.open(CACHE_GRANDES)).match(urlGrande(k)),c=r&&await r.json();return c&&Date.now()-(c._ts||0)<HORAS_GRANDES?c:null}catch{return null}}
async function guardarGrande(k,j){try{await(await w.caches.open(CACHE_GRANDES)).put(urlGrande(k),new Response(JSON.stringify({...j,_ts:Date.now()}),{headers:{'Content-Type':'application/json'}}))}catch{}}
/** Baixa só quando a cópia guardada passou de 6 horas ou não serve. */
const arquivoGrande=async(k,url,serve,force)=>{if(!force){const c=await lerGrande(k);if(serve(c))return c}const r=await fetch(url,{cache:'no-cache',credentials:'omit'}),j=r.ok?await r.json():null;if(serve(j))void guardarGrande(k,j);return j};
function carregarCvmReleases(force){
 if(!force&&w.DiarioCvmReleases?.itens)return Promise.resolve(w.DiarioCvmReleases);
 if(w.DIARIO_DEMO)return Promise.resolve(null);
 if(_cvmRelLoad&&!force)return _cvmRelLoad;
 _cvmRelLoad=arquivoGrande(K_CVMREL,'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/cvm-releases.json',c=>!!(c&&c.itens),force)
  .then(j=>{if(j&&j.itens){w.DiarioCvmReleases=j;aplicarSinaisExternosRanking();if(d.getElementById('ap-root'))render();}return j;})
  .catch(()=>null).finally(()=>{_cvmRelLoad=0});
 return _cvmRelLoad;
}
function carregarConsensoBtc(force){
 if(!force&&(w.DiarioConsensoBtc?.consenso||w.DiarioConsensoBtc?.btc))return Promise.resolve(w.DiarioConsensoBtc);
 if(w.DIARIO_DEMO)return Promise.resolve(null);
 if(_consBtcLoad&&!force)return _consBtcLoad;
 _consBtcLoad=arquivoGrande(K_CONSBTC,'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/consenso-btc.json',c=>!!(c&&(c.consenso||c.btc)),force)
  .then(j=>{if(j&&(j.consenso||j.btc)){w.DiarioConsensoBtc=j;aplicarSinaisExternosRanking();if(d.getElementById('ap-root'))render();}return j;})
  .catch(()=>null).finally(()=>{_consBtcLoad=0});
 return _consBtcLoad;
}
/* v1499: Fichas extras B3 (CVM ITR/FRE/IPE + Bacen IF.data), JSON público, sem Supabase */
const K_FICHAS='dt-fichas-extras-cache-v1499';let _fichasLoad=0;
function carregarFichasExtras(force){
 if(!force&&w.DiarioFichasExtras?.empresas)return Promise.resolve(w.DiarioFichasExtras);
 if(w.DIARIO_DEMO)return Promise.resolve(null);
 if(_fichasLoad&&!force)return _fichasLoad;
 _fichasLoad=arquivoGrande(K_FICHAS,'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/fichas-extras-br.json',c=>!!(c&&c.empresas),force)
  .then(j=>{if(j&&j.empresas){w.DiarioFichasExtras=j;if(d.getElementById('ap-root'))render();}return j;})
  .catch(()=>null).finally(()=>{_fichasLoad=0});
 return _fichasLoad;
}
const fichaExtra=tk=>{const f=w.DiarioFichasExtras,c=f?.tickers?.[tk];return c?f.empresas?.[c]||null:null};
const mesAno=iso=>{const m=String(iso||'').match(/^(\d{4})-(\d{2})/);return m?['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'][Number(m[2])-1]+'/'+m[1].slice(2):''};
const dataBR=iso=>{const m=String(iso||'').match(/^(\d{4})-(\d{2})-(\d{2})/);return m?m[3]+'/'+m[2]+'/'+m[1]:''};
/** Prazo legal da CVM para o próximo resultado: ITR até 45 dias após o trimestre; DFP até 31/03. */
function prazoCvm(ultRef){
 const m=String(ultRef||'').match(/^(\d{4})-(\d{2})/);if(!m)return null;
 const y=Number(m[1]),mm=Number(m[2]);
 if(mm>=9)return {form:'DFP '+y,data:(y+1)+'-03-31'};
 const fim=new Date(Date.UTC(y,mm+3,0));fim.setUTCDate(fim.getUTCDate()+45);
 return {form:'ITR '+['1T','2T','3T'][Math.floor(mm/3)]+String(y).slice(2),data:fim.toISOString().slice(0,10)};
}
/** Linhas extras do card Perfil CVM (mesmo formato chave → valor). */
function perfilExtrasKv(r,fx){
 const out=[];if(!fx)return out;
 const L=fx.ltm,ref=L?mesAno(L.ate):'';
 if(L?.rec!=null)out.push(['Receita 12m (ITR '+ref+')',cmp(L.rec)]);
 if(L?.ebit!=null&&!r.isBanco)out.push(['EBIT 12m (ITR '+ref+')',cmp(L.ebit)]);
 if(fx.ff?.pct!=null)out.push(['Free float (FRE)',pct(fx.ff.pct)]);
 const dv=fx.divida;
 if(dv&&!r.isBanco){
  const ref2=mesAno(dv.data);
  if(dv.curto!=null)out.push(['Dívida curto prazo ('+ref2+')',cmp(dv.curto)]);
  if(dv.longo!=null)out.push(['Dívida longo prazo ('+ref2+')',cmp(dv.longo)]);
  if(dv.deb>0)out.push(['Debêntures',cmp(dv.deb)+' · '+fmt((dv.deb/((dv.curto||0)+(dv.longo||0)||1))*100,0)+'% da dívida']);
  if(dv.cx!=null)out.push(['Caixa e aplicações',cmp(dv.cx)]);
 }
 const b=fx.banco;
 if(b){
  const ref3=mesAno(b.data+'-01');
  if(b.basileia!=null)out.push(['Basileia (Bacen '+ref3+')',pct(b.basileia)]);
  if(b.capital_principal!=null)out.push(['Capital principal',pct(b.capital_principal)]);
  if(b.eficiencia!=null)out.push(['Índice de eficiência',pct(b.eficiencia)]);
  if(b.carteira!=null)out.push(['Carteira de crédito',cmp(b.carteira)]);
 }
 const cons=w.DiarioConsensoBtc?.consenso?.[r.ticker]||null,pz=prazoCvm(L?.ate||fx.doc?.ref);
 const hoje=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
 if(cons?.proxBalanco&&cons.proxBalanco>=hoje)out.push(['Próximo resultado',dataBR(cons.proxBalanco)]);
 else if(pz)out.push(['Próximo resultado',pz.form+' até '+dataBR(pz.data)+' (prazo CVM)']);
 if(fx.assembleia)out.push(['Próxima assembleia',fx.assembleia.tipo+' em '+dataBR(fx.assembleia.data)]);
 return out;
}
function perfilExtrasBlocos(fx){
 if(!fx)return '';
 const kv=ls2=>'<div class="ap-kv">'+ls2.map(([k,v])=>'<div><span>'+E(k)+'</span><b>'+E(v)+'</b></div>').join('')+'</div>';
 let h='';
 if(fx.acionistas?.length&&!w.DiarioFichaCompleta?._d?.cad)h+='<h4>Principais acionistas (FRE)</h4>'+kv(fx.acionistas.map(a=>[a.nome+(a.ctrl?' · controlador':''),pct(a.pct,2)]));
 if(fx.remuneracao?.length){
  const ano=String(fx.remuneracao[0].fim||'').slice(0,4);
  h+='<h4>Remuneração da administração'+(ano?' ('+ano+')':'')+'</h4>'+kv(fx.remuneracao.map(x=>[x.orgao+(x.membros?' · '+fmt(x.membros,x.membros%1?1:0)+' membros':''),cmp(x.total)]));
 }
 return h;
}
function getGestao(tk){
 const all=ls.get(K_GESTAO,{});
 const g=all[tk]||{calls:[],guidances:[]};
 return {calls:Array.isArray(g.calls)?g.calls:[],guidances:Array.isArray(g.guidances)?g.guidances:[]};
}
function setGestao(tk,g){
 const all=ls.get(K_GESTAO,{});
 all[tk]=g;
 ls.set(K_GESTAO,all);
}
function analisarTomTexto(txt){
 const s=String(txt||'').toLowerCase();
 const posRx=/\b(recorde|expans[aã]o|acelera[cç][aã]o|crescimento forte|ganho de margem|gera[cç][aã]o de caixa|desalavancagem|efici[eê]ncia|disciplina|supera\w*|confian[cç]a|s[oó]lid\w*|robusto|otimista|upside|guidance acima|retomada|strong growth|record|margin expansion|outperform|confident|accelerating)\b/g;
 const negRx=/\b(desafiador\w*|press[aã]o|volatilidade|posterga\w*|desacelera\w*|cautela|incerteza|restri[cç][aã]o|deteriora\w*|revis[aã]o para baixo|n[aã]o[- ]recorrente|headwind\w*|challenging|pressure|cautious|slowdown|uncertainty|margin compression|downgrade|delay\w*|impairment)\b/g;
 const pos=[...(s.match(posRx)||[])],neg=[...(s.match(negRx)||[])];
 const tot=pos.length+neg.length;
 const score=tot?Math.round((pos.length/tot)*100):50;
 const topUniq=arr=>[...new Set(arr)].slice(0,5);
 return {score,posN:pos.length,negN:neg.length,posTop:topUniq(pos),negTop:topUniq(neg)};
}
function leituraHumana(r){
 const pros=[],cons=[];
 const isB=ehBancoPerfilV1425(r.setorPerfil,String(r.setor||''));
 const ey=r.pl>0?100/r.pl:null,conv=r.fcf_yield!=null&&ey>0?(r.fcf_yield/ey)*100:null;
 const wRef=r.porte==='Large'?13:r.porte==='Mid'?14:15;
 const dRel=r.descontoEVSetorPct??r.descontoPLSetorPct;
 if(r.roe>=18)pros.push('entrega rentabilidade alta (ROE '+fmt(r.roe,1)+'%)');
 else if(r.roe>=12)pros.push('mantém rentabilidade saudável (ROE '+fmt(r.roe,1)+'%)');
 if(!isB&&r.roic!=null&&r.roic>=wRef+3)pros.push('cria valor acima do custo de capital (ROIC '+fmt(r.roic,1)+'%)');
 if(conv!=null&&conv>=75)pros.push('converte bem lucro em caixa livre ('+fmt(conv,0)+'%)');
 if(dRel!=null&&dRel<=-15)pros.push('negocia '+fmt(Math.abs(dRel),0)+'% mais barata que os pares do setor');
 if(r.dy>=7)pros.push('paga dividendo forte ('+fmt(r.dy,1)+'% a.a.)');
 const ins=w.DiarioInsidersCache?.porTicker?.[r.ticker];
 if(ins&&ins.liquido>=1e6)pros.push('diretoria/controlador comprando ações na CVM 44');
 const cvmR=w.DiarioCvmReleases?.itens?.[r.ticker];
 if(cvmR?.deltaTom>=10)pros.push('discurso da gestão mais confiante no último release (+'+cvmR.deltaTom+' pts)');
 const cs=w.DiarioConsensoBtc?.consenso?.[r.ticker],bt=w.DiarioConsensoBtc?.btc?.[r.ticker];
 if(cs?.alvoMedio&&r.preco&&(cs.alvoMedio/r.preco-1)*100>=15)pros.push('consenso de analistas vê +'+fmt((cs.alvoMedio/r.preco-1)*100,0)+'% de upside (alvo '+brl(cs.alvoMedio)+')');

 if(conv!=null&&conv<40)cons.push('lucro contábil bem acima do caixa (FCF/Lucro '+fmt(conv,0)+'%) — validar não-recorrentes');
 if(!isB&&r.roic!=null&&r.roic<wRef-2)cons.push('ROIC ('+fmt(r.roic,1)+'%) abaixo do custo de capital estimado');
 if(!isB&&r.div_liq_ebitda!=null&&r.div_liq_ebitda>3)cons.push('alavancagem elevada (DL/EBITDA '+fmt(r.div_liq_ebitda,1)+'x)');
 if(dRel!=null&&dRel>=35)cons.push('negocia com prêmio de +'+fmt(dRel,0)+'% frente aos concorrentes');
 if(ins&&ins.liquido<=-2e6)cons.push('venda líquida relevante de insiders (CVM 44)');
 if(cvmR?.deltaTom<=-10)cons.push('tom da gestão ficou mais defensivo no último release ('+cvmR.deltaTom+' pts)');
 if(bt?.volBrl>0&&r.cap>0&&(bt.volBrl/r.cap)*100>=4)cons.push('aluguel de ações (BTC) elevado ('+fmt((bt.volBrl/r.cap)*100,1)+'% do valor de mercado)');
 const u=r.justo&&r.preco?(r.justo/r.preco-1)*100:null;
 const veredito=pros.length>=2&&cons.length===0&&u>=10?'Tese construtiva: qualidade operacional com margem de segurança.':cons.length>=2?'Exige cautela: confira os pontos de atenção antes de alocar.':'Caso equilibrado: vale comparar com os pares e validar o DCF.';
 return '<section class="ap-card" style="margin-bottom:12px"><div class="ap-inst-head"><h3>🧠 Leitura do Analista (resumo humano)</h3><span class="ap-tag '+(pros.length>=2&&cons.length===0?'st-ativa':cons.length>=2?'st-invalidada':'')+'">'+(pros.length>=2&&cons.length===0?'CONSTRUTIVO':cons.length>=2?'CAUTELA':'EQUILIBRADO')+'</span></div>'+
  '<p style="margin:0 0 6px;font-size:13px;line-height:1.45"><b>O que joga a favor:</b> '+(pros.length?pros.slice(0,3).join('; ')+'.':'sem destaque claro nos múltiplos atuais.')+'</p>'+
  '<p style="margin:0 0 6px;font-size:13px;line-height:1.45"><b>Ponto de atenção:</b> '+(cons.length?cons.slice(0,2).join('; ')+'.':'sem alertas graves no balanço atual.')+'</p>'+
  '<p class="ap-mut" style="margin:0;font-size:12px"><b>Veredito:</b> '+veredito+'</p></section>';
}
function gestaoHtml(r){
 carregarCvmReleases();
 const tk=r.ticker,g=getGestao(tk);
 const cvmAuto=w.DiarioCvmReleases?.itens?.[tk]||null;
 const calls=g.calls,guids=g.guidances;
 const ult=calls[0]||null,ant=calls[1]||null;
 const deltaTom=ult&&ant?ult.tom.score-ant.tom.score:(cvmAuto?.deltaTom??null);
 const tomScoreAtual=ult?.tom?.score??cvmAuto?.tomAtual??null;
 const tomBadge=tomScoreAtual==null?{cls:'',tx:'Sem calls salvos'}:deltaTom==null?{cls:'',tx:'Tom '+tomScoreAtual+'/100'}:deltaTom>=8?{cls:'st-ativa',tx:'TOM +'+deltaTom+' pts (Mais confiante)'}:deltaTom<=-8?{cls:'st-invalidada',tx:'TOM '+deltaTom+' pts (Mais defensiva ⚠)'}:{cls:'',tx:'TOM ESTÁVEL ('+(deltaTom>=0?'+':'')+deltaTom+' pts)'};
 const avaliados=guids.filter(x=>x.st==='entregou'||x.st==='parcial'||x.st==='furou');
 const ptsG=avaliados.reduce((s,x)=>s+(x.st==='entregou'?1:x.st==='parcial'?0.5:0),0);
 const credPct=avaliados.length?Math.round((ptsG/avaliados.length)*100):null;
 const credBadge=credPct==null?{cls:'',tx:guids.length?guids.length+' em andamento':'Sem promessas'}:credPct>=75?{cls:'st-ativa',tx:'CREDIBILIDADE '+credPct+'%'}:credPct>=45?{cls:'',tx:'CREDIBILIDADE '+credPct+'%'}:{cls:'st-invalidada',tx:'⚠ CREDIBILIDADE '+credPct+'%'};
 const stLbl={andamento:'⏳ Em andamento',entregou:'✅ Entregou',parcial:'🟡 Parcial',furou:'❌ Furou'};
 const autoRelHtml=cvmAuto?.releases?.length?'<div style="display:grid;gap:6px;margin:10px 0"><div class="ap-mut" style="font-size:11px;font-weight:700;letter-spacing:.04em">RELEASES OFICIAIS CVM (AUTOMÁTICO · IPE)</div>'+cvmAuto.releases.map(x=>'<div style="padding:8px 10px;border-radius:8px;border:1px solid var(--ln);background:var(--b2);font-size:12px"><div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap"><b>'+E(x.data)+' · '+E(x.titulo)+'</b><span class="ap-tag">Tom '+(x.tom?.score??50)+'/100</span></div>'+(x.trecho?'<div class="ap-mut" style="margin-top:4px;line-height:1.35">'+E(x.trecho)+'</div>':'')+'<div style="margin-top:5px"><a class="ap-link" href="'+E(x.link)+'" target="_blank" rel="noopener">Abrir PDF oficial CVM ↗</a></div></div>').join('')+'</div>':'';
 const autoGuiHtml=cvmAuto?.guidances?.length?'<div style="display:grid;gap:6px;margin:10px 0"><div class="ap-mut" style="font-size:11px;font-weight:700;letter-spacing:.04em">PROJEÇÕES / GUIDANCES OFICIAIS CVM</div>'+cvmAuto.guidances.map(x=>'<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:7px 10px;border-radius:8px;border:1px solid var(--ln);background:var(--b2);font-size:12px"><span><b>'+E(x.data)+'</b> · '+E(x.titulo)+'</span><a class="ap-link" href="'+E(x.link)+'" target="_blank" rel="noopener">PDF CVM ↗</a></div>').join('')+'</div>':'';
 return '<section class="ap-card" style="margin-top:12px"><div class="ap-inst-head"><div><h3>🎙️ Releases &amp; Mudança de Tom da Gestão</h3><p class="ap-mut" style="margin:2px 0 0">Releases oficiais da CVM (automático) + espaço para colar trechos de calls e resumir em segundos com a Áurea.</p></div><span class="ap-tag '+tomBadge.cls+'">'+tomBadge.tx+'</span></div>'+
  autoRelHtml+
  '<div class="ap-bar" style="gap:8px;flex-wrap:wrap;margin-top:8px"><input id="ap-rel-tri" placeholder="Trimestre (ex: 4T26)" maxlength="12" style="width:140px"><button type="button" class="btn s" data-ap-rel-save="'+E(tk)+'">Salvar e medir tom</button><button type="button" class="btn s ap-btn-acc" data-ap-rel-ia="'+E(tk)+'">✨ Resumir release (Áurea)</button>'+(calls.length>=2?'<button type="button" class="btn s" data-ap-rel-tom="'+E(tk)+'">🔍 Comparar tom ('+E(calls[1].tri)+' → '+E(calls[0].tri)+')</button>':'')+'</div>'+
  '<textarea id="ap-rel-txt" rows="4" style="width:100%;margin-top:8px;box-sizing:border-box" placeholder="Cole aqui os destaques do release de resultados ou falas do CEO/CFO no call..."></textarea>'+
  (calls.length?'<div style="display:grid;gap:8px;margin-top:10px">'+calls.map((c,i)=>{
   const prev=calls[i+1],d=prev?c.tom.score-prev.tom.score:null;
   return '<div style="padding:9px 10px;border-radius:8px;border:1px solid var(--ln);background:var(--b2);font-size:12px"><div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap"><b>'+E(c.tri)+' · Tom '+c.tom.score+'/100'+(d!=null?' <span class="'+(d>=8?'ap-g':d<=-8?'ap-r':'ap-mut')+'">('+(d>=0?'+':'')+d+' vs '+E(prev.tri)+')</span>':'')+'</b><div style="display:flex;gap:6px;align-items:center"><small class="ap-mut">'+E((c.em||'').slice(0,10))+'</small><button type="button" class="btn s" data-ap-rel-del="'+E(tk)+'|'+E(c.id)+'" style="padding:2px 7px;min-height:26px">✕</button></div></div>'+
    '<div class="ap-mut" style="margin-top:4px">Sinais positivos ('+c.tom.posN+'): <b>'+E(c.tom.posTop.join(', ')||'—')+'</b> · Cautela ('+c.tom.negN+'): <b>'+E(c.tom.negTop.join(', ')||'—')+'</b></div>'+
    '<div style="margin-top:4px;opacity:.85;line-height:1.35">'+E(c.trecho)+'</div></div>';
  }).join('')+'</div>':'')+
  '</section>'+
  '<section class="ap-card" style="margin-top:12px"><div class="ap-inst-head"><div><h3>🎯 Placar da Gestão (Prometeu × Entregou)</h3><p class="ap-mut" style="margin:2px 0 0">Projeções oficiais da CVM + acompanhamento pessoal se a diretoria entrega o que promete.</p></div><span class="ap-tag '+credBadge.cls+'">'+credBadge.tx+'</span></div>'+
  autoGuiHtml+
  '<div class="ap-bar" style="gap:6px;flex-wrap:wrap;margin-top:8px"><input id="ap-gui-tri" placeholder="Prazo (ex: 2026)" maxlength="14" style="width:120px"><input id="ap-gui-txt" placeholder="Promessa / Guidance (ex: DL/EBITDA < 1,5x)" style="flex:1 1 200px;min-width:0"><button type="button" class="btn s" data-ap-gui-add="'+E(tk)+'">+ Registrar</button></div>'+
  (guids.length?'<div style="display:grid;gap:6px;margin-top:10px">'+guids.map(x=>'<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:8px 10px;border-radius:8px;border:1px solid var(--ln);background:var(--b2);font-size:12px"><div style="min-width:0;flex:1 1 180px"><b>'+E(x.tri)+'</b> · '+E(x.texto)+'</div><div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap"><button type="button" class="btn s" data-ap-gui-st="'+E(tk)+'|'+E(x.id)+'" style="padding:3px 8px;min-height:28px;font-size:11.5px">'+E(stLbl[x.st]||x.st)+'</button><button type="button" class="btn s" data-ap-gui-del="'+E(tk)+'|'+E(x.id)+'" style="padding:3px 7px;min-height:28px">✕</button></div></div>').join('')+'</div>'
  :'<p class="ap-mut" style="margin:8px 0 0;font-size:12px">Toque no status para alternar: ⏳ Em andamento → ✅ Entregou → 🟡 Parcial → ❌ Furou.</p>')+
  '</section>';
}
/* v1500: ficha do ativo única. As áreas da ficha (técnico e entre mercados, posição pelo risco, vigia, próximos eventos,
 * "já aconteceu antes?", notícias, sua posição, suas operações, comparar, agenda e proventos, visão integrada) entram
 * como sub-abas deste detalhe. O cálculo continua no DiarioFicha (ficha-ativo.js): aqui só escolho a aba e encaixo o
 * elemento que ele já desenhou, sem refazer conta nem buscar nada a mais. */
const FA_SUBS=[['tec','Técnico e risco'],['ev','Eventos e notícias'],['ops','Suas operações']],FA_K=new Set(FA_SUBS.map(x=>x[0]));
const faOk=()=>!!w.DiarioFicha?.montarEm;
function subsHtml(subs){return '<div class="ap-subs" role="tablist">'+subs.map(([k,t])=>'<button type="button" role="tab" aria-selected="'+(st.sub===k)+'" data-ap-sub="'+k+'" class="'+(st.sub===k?'on':'')+'">'+t+'</button>').join('')+'</div>'}
/* v1685: aba "Setor" — como ler empresas daquele ramo e o caso do próprio ativo. Só carrega os balanços quando a aba abre. */
const GS=()=>w.DiarioGuiaSetor;
const seloD=(r,us,c)=>w.DiarioSeloDados?.chip?.(r,!!us,!!c)||'';/* v1703: origem dos números */
function gsSelo(tk,mk){const g=GS();if(!g)return '';if(!g.pronto('selos')){if(!st.gsPed){st.gsPed=true;void g.carregar('selos').then(j=>{if(j&&!st.tk)render()})}return ''}return g.selo(tk,mk)}
function gsJuro(us){const v=N(us?w.DiarioDados?.macro?.fed?.()?.v:w.DiarioDados?.macro?.selic?.()?.v);return v>0?v:null}
function gsBanco(fx){const b=fx?.banco;return b?{basileia:N(b.basileia),capital_principal:N(b.capital_principal),eficiencia:N(b.eficiencia),data:String(b.data||'').split('-').reverse().join('/')}:null}
function gsHtml(o){const tk=String(o.abertoEm||o.ticker||'').toUpperCase();return GS()?.html?.({juro:gsJuro(o.mercado==='US'),...o},()=>{if(st.sub==='setor'&&String(st.tk||'').toUpperCase()===tk)render()})||''}
function faSubs(subs){if(!faOk())return subs;const out=subs.slice(),i=out.findIndex(x=>x[0]==='empresa');out.splice(i<0?out.length:i,0,...FA_SUBS);return out}
function faSlot(abas){return faOk()?'<div class="fa-emb-slot" data-fa-slot="'+abas+'"></div>':''}
function faAcoes(tk){if(!faOk())return '';const t=E(tk);
 return '<button type="button" class="btn s" data-fa-ir="pesq" data-fa-ir-tk="'+t+'">Pesquisa com IA</button><button type="button" class="btn s" data-fa-ir="tec" data-fa-ir-tk="'+t+'">Técnico completo</button><button type="button" class="btn s" data-fa-ir="estudos" data-fa-ir-tk="'+t+'">Meus estudos</button>'}
function bcOrigem(){return st.origem?'<button type="button" class="ap-link" data-ap-origem>← Voltar</button><span>·</span>':''}
/* O elemento da ficha vive fora do innerHTML do Rankings: a cada desenho ele é encaixado no lugar marcado. */
function faHost(tk){
 const F=w.DiarioFicha;if(!F?.montarEm||!tk)return null;
 let h=st.faHost;const velho=!h||h.dataset.faTk!==tk||Date.now()-(h._em||0)>10*60000||(F.hostAtual?.()!==h&&!d.getElementById('fa-sheet'));
 if(velho){
  if(h)F.soltar?.(h);
  h=d.createElement('div');h.className='fa-emb';h.innerHTML='<div class="fa-body"></div>';
  if(!F.montarEm(h,tk))return st.faHost&&st.faHost.dataset.faTk===tk?st.faHost:null;
  h._em=Date.now();st.faHost=h;
 }
 return h;
}
/* v1593 — Tela Principal de Ativo Unificada: barra superior única (← Voltar · Ativo/Classe · 🔍) + catálogos EUA, ADRs, Moedas, Cripto, Índices e Commodities. */
const ADR_MAP_1593={
 EWZ:{nome:'iShares MSCI Brazil ETF',bolsa:'AMEX',b3:'IBOV',setor:'ETF Brasil'},
 PBR:{nome:'Petrobras ADR',bolsa:'NYSE',b3:'PETR4',setor:'Petróleo & Gás'},
 VALE:{nome:'Vale ADR',bolsa:'NYSE',b3:'VALE3',setor:'Mineração'},
 ITUB:{nome:'Itaú Unibanco ADR',bolsa:'NYSE',b3:'ITUB4',setor:'Bancos'},
 BBD:{nome:'Bradesco ADR',bolsa:'NYSE',b3:'BBDC4',setor:'Bancos'},
 ABEV:{nome:'Ambev ADR',bolsa:'NYSE',b3:'ABEV3',setor:'Bebidas'},
 SBS:{nome:'Sabesp ADR',bolsa:'NYSE',b3:'SBSP3',setor:'Saneamento'},
 ERJ:{nome:'Embraer ADR',bolsa:'NYSE',b3:'EMBR3',setor:'Aeroespacial'},
 GGB:{nome:'Gerdau ADR',bolsa:'NYSE',b3:'GGBR4',setor:'Siderurgia'},
 SID:{nome:'CSN ADR',bolsa:'NYSE',b3:'CSNA3',setor:'Siderurgia'},
 SUZ:{nome:'Suzano ADR',bolsa:'NYSE',b3:'SUZB3',setor:'Papel & Celulose'},
 CIG:{nome:'Cemig ADR',bolsa:'NYSE',b3:'CMIG4',setor:'Energia Elétrica'},
 BSBR:{nome:'Santander Brasil ADR',bolsa:'NYSE',b3:'SANB11',setor:'Bancos'},
 NU:{nome:'Nu Holdings (Nubank)',bolsa:'NYSE',b3:'ROXO34',setor:'Fintech / Bancos'},
 XP:{nome:'XP Inc.',bolsa:'NASDAQ',b3:'XPBR31',setor:'Serviços Financeiros'},
 STNE:{nome:'StoneCo',bolsa:'NASDAQ',b3:'STOC31',setor:'Meios de Pagamento'},
 PAGS:{nome:'PagSeguro Digital',bolsa:'NYSE',b3:'PAGS34',setor:'Meios de Pagamento'}
};
const FX_MAP_1593={
 USDBRL:{par:'USD/BRL',nome:'Dólar / Real Brasileiro'},EURBRL:{par:'EUR/BRL',nome:'Euro / Real Brasileiro'},
 DXY:{par:'DXY',nome:'Dollar Index (Índice Dólar)'},EURUSD:{par:'EUR/USD',nome:'Euro / Dólar'},
 GBPUSD:{par:'GBP/USD',nome:'Libra Esterlina / Dólar'},USDJPY:{par:'USD/JPY',nome:'Dólar / Iene Japonês'},
 AUDUSD:{par:'AUD/USD',nome:'Dólar Australiano / Dólar'},USDCAD:{par:'USD/CAD',nome:'Dólar / Dólar Canadense'},
 USDCHF:{par:'USD/CHF',nome:'Dólar / Franco Suíço'},NZDUSD:{par:'NZD/USD',nome:'Dólar Neozelandês / Dólar'},
 EURJPY:{par:'EUR/JPY',nome:'Euro / Iene Japonês'},GBPJPY:{par:'GBP/JPY',nome:'Libra / Iene Japonês'},
 EURGBP:{par:'EUR/GBP',nome:'Euro / Libra Esterlina'},USDMXN:{par:'USD/MXN',nome:'Dólar / Peso Mexicano'},
 USDCNY:{par:'USD/CNY',nome:'Dólar / Yuan Chinês'},USDNOK:{par:'USD/NOK',nome:'Dólar / Coroa Norueguesa'},
 USDSEK:{par:'USD/SEK',nome:'Dólar / Coroa Sueca'},USDSGD:{par:'USD/SGD',nome:'Dólar / Dólar de Singapura'},
 USDZAR:{par:'USD/ZAR',nome:'Dólar / Rand Sul-Africano'},XAUUSD:{par:'XAU/USD',nome:'Ouro Spot / Dólar'},
 EURCHF:{par:'EUR/CHF',nome:'Euro / Franco Suíço'},AUDJPY:{par:'AUD/JPY',nome:'Dólar Australiano / Iene'},
 CADJPY:{par:'CAD/JPY',nome:'Dólar Canadense / Iene'},CHFJPY:{par:'CHF/JPY',nome:'Franco Suíço / Iene'},
 GBPCHF:{par:'GBP/CHF',nome:'Libra / Franco Suíço'},EURAUD:{par:'EUR/AUD',nome:'Euro / Dólar Australiano'},
 EURCAD:{par:'EUR/CAD',nome:'Euro / Dólar Canadense'},GBPAUD:{par:'GBP/AUD',nome:'Libra / Dólar Australiano'},
 GBPCAD:{par:'GBP/CAD',nome:'Libra / Dólar Canadense'},AUDCAD:{par:'AUD/CAD',nome:'Dólar Australiano / Canadense'},
 AUDNZD:{par:'AUD/NZD',nome:'Dólar Australiano / Neozelandês'},NZDJPY:{par:'NZD/JPY',nome:'Dólar Neozelandês / Iene'},
 USDTRY:{par:'USD/TRY',nome:'Dólar / Lira Turca'}
};
const CRIPTO_MAP_1593={
 BTC:'Bitcoin',ETH:'Ethereum',SOL:'Solana',XRP:'XRP (Ripple)',BNB:'BNB',ADA:'Cardano',
 DOGE:'Dogecoin',AVAX:'Avalanche',LINK:'Chainlink',DOT:'Polkadot',LTC:'Litecoin',TON:'Toncoin'
};
const INDICE_MAP_1593={
 IBOV:'Ibovespa B3',SPX:'S&P 500',NDX:'Nasdaq 100',DJI:'Dow Jones',VIX:'VIX Volatilidade',
 RUT:'Russell 2000',DAX:'DAX 40 Alemanha',UKX:'FTSE 100 Londres',N225:'Nikkei 225 Japão',
 WIN:'Mini Índice B3',WDO:'Mini Dólar B3',IND:'Índice Futuro B3',DOL:'Dólar Futuro B3'
};
const US_EXTRA_1593={
 AAPL:['Apple','NASDAQ'],MSFT:['Microsoft','NASDAQ'],NVDA:['Nvidia','NASDAQ'],AMZN:['Amazon','NASDAQ'],
 GOOGL:['Alphabet (Google)','NASDAQ'],META:['Meta','NASDAQ'],TSLA:['Tesla','NASDAQ'],AVGO:['Broadcom','NASDAQ'],
 'BRK.B':['Berkshire Hathaway','NYSE'],JPM:['JPMorgan Chase','NYSE'],V:['Visa','NYSE'],NFLX:['Netflix','NASDAQ'],
 AMD:['AMD','NASDAQ'],COST:['Costco','NASDAQ'],XOM:['Exxon Mobil','NYSE'],WMT:['Walmart','NYSE'],
 LLY:['Eli Lilly','NYSE'],PLTR:['Palantir','NASDAQ'],CRM:['Salesforce','NYSE'],NET:['Cloudflare','NYSE'],
 GTLB:['GitLab','NASDAQ'],RDDT:['Reddit','NYSE'],PINS:['Pinterest','NYSE'],SNAP:['Snap','NYSE'],
 EBAY:['eBay','NASDAQ'],ETSY:['Etsy','NASDAQ'],UBER:['Uber','NYSE'],ABNB:['Airbnb','NASDAQ'],
 PYPL:['PayPal','NASDAQ'],SPOT:['Spotify','NYSE'],SHOP:['Shopify','NYSE'],INTC:['Intel','NASDAQ'],
 MA:['Mastercard','NYSE'],QCOM:['Qualcomm','NASDAQ'],ORCL:['Oracle','NYSE'],BAC:['Bank of America','NYSE'],
 MS:['Morgan Stanley','NYSE'],C:['Citigroup','NYSE'],CVX:['Chevron','NYSE'],HD:['Home Depot','NYSE'],
 KO:['Coca-Cola','NYSE'],PEP:['PepsiCo','NASDAQ'],DIS:['Disney','NYSE'],NKE:['Nike','NYSE'],
 BA:['Boeing','NYSE'],UNH:['UnitedHealth','NYSE'],JNJ:['Johnson & Johnson','NYSE'],PG:['Procter & Gamble','NYSE'],
 TSM:['TSMC','NYSE'],ASML:['ASML','NASDAQ'],ARM:['Arm Holdings','NASDAQ'],MU:['Micron','NASDAQ'],
 COIN:['Coinbase','NASDAQ'],MELI:['Mercado Livre','NASDAQ'],BABA:['Alibaba','NYSE'],PDD:['PDD Holdings','NASDAQ'],
 JD:['JD.com','NASDAQ'],SNOW:['Snowflake','NYSE'],ADBE:['Adobe','NASDAQ'],CSCO:['Cisco','NASDAQ'],
 IBM:['IBM','NYSE'],TXN:['Texas Instruments','NASDAQ'],AMAT:['Applied Materials','NASDAQ'],LRCX:['Lam Research','NASDAQ'],
 KLAC:['KLA Corp','NASDAQ'],SNPS:['Synopsys','NASDAQ'],CDNS:['Cadence','NASDAQ'],PANW:['Palo Alto Networks','NASDAQ'],
 CRWD:['CrowdStrike','NASDAQ'],NOW:['ServiceNow','NYSE'],INTU:['Intuit','NASDAQ'],MRVL:['Marvell','NASDAQ'],
 ANET:['Arista Networks','NYSE'],SMCI:['Super Micro','NASDAQ'],APP:['AppLovin','NASDAQ'],MSTR:['Strategy (MicroStrategy)','NASDAQ'],
 DELL:['Dell Technologies','NYSE'],SAP:['SAP','NYSE'],SONY:['Sony','NYSE'],RBLX:['Roblox','NYSE'],
 GS:['Goldman Sachs','NYSE'],WFC:['Wells Fargo','NYSE'],AXP:['American Express','NYSE'],BLK:['BlackRock','NYSE'],
 SCHW:['Charles Schwab','NYSE'],SPGI:['S&P Global','NYSE'],MCO:["Moody's",'NYSE'],SOFI:['SoFi','NASDAQ'],
 HOOD:['Robinhood','NASDAQ'],ICE:['ICE','NYSE'],ABBV:['AbbVie','NYSE'],MRK:['Merck','NYSE'],
 PFE:['Pfizer','NYSE'],TMO:['Thermo Fisher','NYSE'],ABT:['Abbott','NYSE'],DHR:['Danaher','NYSE'],
 ISRG:['Intuitive Surgical','NASDAQ'],AMGN:['Amgen','NASDAQ'],NVO:['Novo Nordisk','NYSE'],MCD:["McDonald's",'NYSE'],
 SBUX:['Starbucks','NASDAQ'],LOW:["Lowe's",'NYSE'],TGT:['Target','NYSE'],TJX:['TJX Companies','NYSE'],
 CMG:['Chipotle','NYSE'],BKNG:['Booking Holdings','NASDAQ'],MAR:['Marriott','NASDAQ'],F:['Ford','NYSE'],
 GM:['General Motors','NYSE'],CAT:['Caterpillar','NYSE'],DE:['Deere','NYSE'],GE:['GE Aerospace','NYSE'],
 LMT:['Lockheed Martin','NYSE'],RTX:['RTX Corp','NYSE'],UPS:['UPS','NYSE'],COP:['ConocoPhillips','NYSE'],
 FCX:['Freeport-McMoRan','NYSE'],T:['AT&T','NYSE']
};
function normTk1593(v){return String(v||'').trim().toUpperCase().replace(/\//g,'');}
function displayTk1593(tk){const k=normTk1593(tk);return FX_MAP_1593[k]?.par||String(tk||'').toUpperCase();}
function fe1593Slot(tk,cls){return st.sub==='visao'?(w.DiarioFichaExtras1593?.htmlSlot?.(tk,cls)||''):'';}
function barraAtivoTopo(tk,classeLabel){
 const disp=displayTk1593(tk);
 return '<style id="ap-ficha-indep-1674">'
  +'body[data-ficha-ativa="1"] :is([data-dt393-route="analises"],[data-navroute="analises"],[data-tab="analises"],[data-dt414-go="analises"],[data-t="analises"]){opacity:.68!important;color:inherit!important;background:transparent!important;border-color:transparent!important;box-shadow:none!important}'
  +'body[data-ficha-ativa="1"] :is([data-dt393-route="analises"],[data-navroute="analises"],[data-tab="analises"],[data-dt414-go="analises"],[data-t="analises"])::before,'
  +'body[data-ficha-ativa="1"] :is([data-dt393-route="analises"],[data-navroute="analises"],[data-tab="analises"],[data-dt414-go="analises"],[data-t="analises"])::after{display:none!important;opacity:0!important}'
  +'body[data-ficha-ativa="1"] :is(.dt393-title,#hdr h1,.v4-hdr-t,.topbar h1){font-size:0!important;line-height:0!important}'
  +'body[data-ficha-ativa="1"] :is(.dt393-title,#hdr h1,.v4-hdr-t,.topbar h1)::after{content:attr(data-ficha-title);font-size:20px;line-height:1.2;font-weight:700;letter-spacing:-.01em;color:#e8e6e1}'
  +'</style>'
  +'<div class="ap-top-bar" role="region" aria-label="Tela principal do ativo" data-ficha-tk="'+E(disp)+'" data-ficha-cls="'+E(classeLabel||'')+'">'+
  '<button type="button" class="ap-top-voltar" data-ap-voltar-topo>← Voltar</button>'+
  '<div class="ap-top-mid"><b>'+E(disp)+'</b>'+(classeLabel?'<span class="ap-top-cls">'+E(classeLabel)+'</span>':'')+'</div>'+
  '<button type="button" class="ap-top-lupa" data-ap-lupa aria-label="Buscar outro ativo" title="Trocar ativo (Busca global)">🔍</button>'+
 '</div>';
}
if(!w.__apFichaIndep1672){
 w.__apFichaIndep1672=true;
 let fichaIndepAtiva=true; /* v1726: sem ficha aberta e já limpo, não varre a página a cada mudança. */
 const syncFichaIndep=()=>{
  const bar=d.querySelector?.('#ap-root .ap-top-bar, #app:not(.v503-fantasma) .ap-top-bar');
  if(!bar&&!fichaIndepAtiva)return;fichaIndepAtiva=!!bar;
  const titulos=d.querySelectorAll?.('.dt393-title, #hdr h1, .v4-hdr-t, .topbar h1')||[];
  const navs=d.querySelectorAll?.('[data-dt393-route="analises"], [data-navroute="analises"], [data-tab="analises"], [data-dt414-go="analises"], [data-t="analises"]')||[];
  if(bar){
   const tk=bar.getAttribute('data-ficha-tk')||'Ficha do ativo';
   d.body?.setAttribute('data-ficha-ativa','1');
   titulos.forEach(el=>el.setAttribute('data-ficha-title',tk));
   navs.forEach(el=>{
    if(el.classList?.contains('on')){el.classList.remove('on');el.setAttribute('data-ficha-was-on','1')}
    if(el.getAttribute?.('aria-current')==='page'){el.removeAttribute('aria-current');el.setAttribute('data-ficha-was-cur','1')}
   });
  }else{
   d.body?.removeAttribute('data-ficha-ativa');
   titulos.forEach(el=>el.removeAttribute('data-ficha-title'));
   navs.forEach(el=>{
    if(el.hasAttribute?.('data-ficha-was-on')){el.removeAttribute('data-ficha-was-on');if(typeof tab==='undefined'||tab==='analises')el.classList.add('on')}
    if(el.hasAttribute?.('data-ficha-was-cur')){el.removeAttribute('data-ficha-was-cur');if(typeof tab==='undefined'||tab==='analises')el.setAttribute('aria-current','page')}
   });
  }
 };
 setTimeout(syncFichaIndep,0);
 if(typeof MutationObserver==='function'&&d.body){
  new MutationObserver(syncFichaIndep).observe(d.body,{childList:true,subtree:true});
 }
}
function viewFichaCommodity(tk){
 const C=w.DiarioCommoditiesFicha,id=C?.resolverCommodity?.(tk)||tk;
 const cat=C?.listarCatalogo?.()||[],info=cat.find(x=>x.id===id);
 const tit=info?.simbolo||String(tk||'').toUpperCase();
 return '<div class="ap-ativo ap-ativo-cmd" data-ap-classe="commodity">'+barraAtivoTopo(tit,'Commodity')+
  '<div class="cmd-emb-host" data-cmd-emb-tk="'+E(id)+'"><div class="cmd-body"><div class="cmd-loading">Carregando Inteligência de Commodities…</div></div></div></div>';
}
function viewAdrAtivo(tk){
 const info=ADR_MAP_1593[tk]||{nome:tk+' ADR',bolsa:'NYSE',b3:'',setor:'ADR Brasil'};
 const subs=[['visao','Visão geral'],...(GS()?[['setor','Setor']]:[]),...FA_SUBS];if(!subs.some(x=>x[0]===st.sub))st.sub='visao';
 const abas=st.sub==='visao'?'cab visao raiox fund':st.sub;
 return '<div class="ap-ativo ap-ativo-adr" data-ap-classe="adr">'+barraAtivoTopo(tk,'ADR Brasil')+
  '<header class="ap-hero"><div class="ap-hero-l"><div class="ap-hero-t"><h2>'+logo(tk)+E(tk)+'</h2><div class="ap-tags"><span class="ap-tag">'+E(info.bolsa)+'</span><span class="ap-tag">ADR</span><span class="ap-tag">'+E(info.setor)+'</span></div></div>'+
  '<p class="ap-mut ap-hero-emp">'+E(info.nome)+(info.b3?' · Equivalente na B3: <b>'+E(info.b3)+'</b>':'')+'</p></div>'+
  '<div class="ap-acoes"><button type="button" class="ui-cta" data-noclaro data-fa-ir="term" data-fa-ir-tk="'+E(tk)+'">Gráfico no Terminal</button><div class="ap-acoes-sec">'+
  (info.b3?'<button type="button" class="btn s ap-btn-acc" data-ap-ativo="'+E(info.b3)+'">Ver '+E(info.b3)+' na B3 →</button>':'')+
  '<button type="button" class="btn s" data-hf-abrir="'+E(tk)+'" data-hf-market="US">Histórico 10 anos</button>'+faAcoes(tk)+'</div></div></header>'+
  subsHtml(subs)+fe1593Slot(tk,'adr')+(st.sub==='setor'?gsHtml(info.b3?{ticker:info.b3,abertoEm:tk,mercado:'BR'}:{ticker:tk,mercado:'US'}):faOk()?'<div class="fa-emb-slot" data-fa-slot="'+abas+'"></div>':'<p class="ap-mut">Ficha do ativo ainda carregando.</p>')+'</div>';
}
function viewUsBasico(tk,info){
 const [nome,bolsa]=Array.isArray(info)?info:[tk,'EUA'];
 const subs=[['visao','Visão geral'],...(GS()?[['setor','Setor']]:[]),...FA_SUBS];if(!subs.some(x=>x[0]===st.sub))st.sub='visao';
 const abas=st.sub==='visao'?'cab visao raiox div fund':st.sub;
 return '<div class="ap-ativo ap-ativo-us-basico" data-ap-classe="us">'+barraAtivoTopo(tk,'Ação EUA')+
  '<header class="ap-hero"><div class="ap-hero-l"><div class="ap-hero-t"><h2>'+logo(tk)+E(tk)+'</h2><div class="ap-tags"><span class="ap-tag">'+E(bolsa)+'</span><span class="ap-tag">Ação EUA</span></div></div>'+
  '<p class="ap-mut ap-hero-emp">'+E(nome)+' · Cotação, técnico, eventos, notícias e suas operações em USD.</p></div>'+
  '<div class="ap-acoes"><button type="button" class="ui-cta" data-noclaro data-fa-ir="term" data-fa-ir-tk="'+E(tk)+'">Gráfico no Terminal</button><div class="ap-acoes-sec"><button type="button" class="btn s" data-hf-abrir="'+E(tk)+'" data-hf-market="US">Histórico 10 anos</button><button type="button" class="btn s ap-btn-acc" data-ap-us-conselho="'+E(tk)+'">Parecer Munger</button>'+faAcoes(tk)+'</div></div></header>'+
  subsHtml(subs)+fe1593Slot(tk,'us')+(st.sub==='setor'?gsHtml({ticker:tk,mercado:'US'}):faOk()?'<div class="fa-emb-slot" data-fa-slot="'+abas+'"></div>':'<p class="ap-mut">Ficha do ativo ainda carregando.</p>')+'</div>';
}
function faEncaixa(el){
 const cslot=el?.querySelector?.('[data-cmd-emb-tk]');
 if(cslot&&w.DiarioCommoditiesFicha?.montarEm){
  w.DiarioCommoditiesFicha.montarEm(cslot,cslot.dataset.cmdEmbTk);
 }
 const slot=el?.querySelector?.('[data-fa-slot]');if(!slot)return;
 const h=faHost(st.tk);if(!h){slot.remove();return}
 h.setAttribute('data-fa-aba',slot.dataset.faSlot);slot.replaceWith(h);
}
function faSoltar(){if(st.faHost)w.DiarioFicha?.soltar?.(st.faHost);st.faHost=null}
/* v1633: fichas completas (DiarioFichasCompletas). Carrega os JSONs públicos sob demanda e redesenha só o ativo aberto. */
function FC(){return w.DiarioFichasCompletas||null}
function fcPreparar(chaves,tk){const f=FC();if(!f)return false;return f.preparar(chaves,k=>{if(k==='fii')fcAjustarListaFii();if(k==='br'&&!w.DiarioInsidersCache){const c=f.insidersCache?.();if(c&&Object.keys(c.porTicker).length)w.DiarioInsidersCache=c}if(String(st.tk||'').toUpperCase()===String(tk||'').toUpperCase())render()})}
function fcBr(tk,aba,preco){const f=FC();if(!f)return '';fcPreparar(['br','fundos'],tk);
 if(aba==='visao')return f.htmlTrimestres(tk);
 if(aba==='div')return f.htmlProventos(tk,preco);
 if(aba==='raiox')return f.htmlParesSegmento(tk,st.rows?.rows||[]);
 if(aba==='empresa')return f.htmlEmpresaBr(tk);
 return ''}
/* Cotação do Profit primeiro (ao vivo no pregão, último negócio salvo fora dele) e depois Mercado/TV. */
// v1652: preço da ficha/FIIs/proventos = DiarioDados.preco (mesma regra de todas as telas); o caminho antigo fica como reserva.
function pxProfit1633(tk){try{const q=precoUnico1652(tk,'BR');if(q&&Number(q.px)>0){const t=Date.parse(q.at||'');const fr=q.aoVivo||(Number.isFinite(t)&&Date.now()-t<180000);return{px:Number(q.px),fonte:q.fonte==='Profit'?(fr&&pregaoB3(Date.now())?'Profit':'Profit · FECHADO'):(q.fonte||'TradingView'),em:q.at||null}}}catch{}return pxProfit1633Reserva(tk)}
function pxProfit1633Reserva(tk){try{const now=Date.now(),P=ponteCache('live'),F=ponteCache('saved'),vivo=P[tk],ult=F[tk]||vivo;
 if(pregaoB3(now)&&validoNegocio(vivo,now,180000))return{px:Number(vivo.px),fonte:'Profit',em:vivo.em};
 if(validoNegocio(ult,now,6*86400000))return{px:Number(ult.px),fonte:'Profit · FECHADO',em:ult.em};
 const M=(typeof CQ!=='undefined'&&CQ?.d)?CQ.d:{},m=M[tk];if(m&&Number(m.px??m.ult)>0)return{px:Number(m.px??m.ult),fonte:'Mercado / TV',em:m.em||null}}catch{}return null}
/* FIIs: segmento, vacância, VP, P/VP e DY oficiais (CVM/B3) no lugar do snapshot quando o fundo está no informe. */
function fcAjustarListaFii(){const f=FC();if(!f?.dados?.fii||!st.fiis?.rows?.length)return;st.fiis.rows=st.fiis.rows.map(x=>x.fonteCvm?x:f.ajustarFii(x,pxProfit1633(x.ticker)?.px))}
/* Ativo fora dos Rankings (ETF, BDR, unit…): a mesma ficha, sem as abas do Screener. */
function viewFichaGeral(tk){
 const br=/^[A-Z][A-Z0-9]{3}\d{1,2}$/.test(tk),cx=br&&w.DiarioCaixaReal?.htmlFicha;
 /* v1633: ações B3 fora dos Rankings ganham resultados trimestrais, proventos e empresa (CVM e B3). */
 if(br){fcPreparar(['br','fundos'],tk);if(!w.DiarioFichasExtras)carregarFichasExtras()}
 const fcE=br?FC()?.empresaBr?.(tk):null,fx=br?fichaExtra(tk):null;
 const subs=[['visao','Visão geral'],...(GS()?[['setor','Setor']]:[]),...(fcE?.tri?[['resultados','Resultados']]:[]),...(fcE?.prov||fcE?.spl?[['proventos','Proventos']]:[]),...(cx?[['caixa','Caixa real']]:[]),...(br&&(fcE||fx)?[['empresa','Empresa']]:[]),...FA_SUBS];if(!subs.some(x=>x[0]===st.sub))st.sub='visao';
 const pxG=br?pxProfit1633(tk)?.px:null;
 const body=st.sub==='setor'?gsHtml({ticker:tk,mercado:br?'BR':'US',segmento:br?FC()?.segmento?.(tk):'',preco:pxG,banco:gsBanco(fx)}):st.sub==='caixa'&&cx?'<section class="ap-card cxr-emb" data-fa-sec="caixareal"><h3>Caixa real, TIR e debate da tese</h3>'+w.DiarioCaixaReal.htmlFicha(tk,{aberto:true})+'</section>'
  :st.sub==='resultados'?fcBr(tk,'visao')
  :st.sub==='proventos'?fcBr(tk,'div',pxG)
  :st.sub==='empresa'?(br&&w.DiarioFichaEmpresa?(w.DiarioFichaCompleta?.htmlEmpresa?.(tk)||''):'')+(fx?'<section class="ap-card"><h3>Perfil CVM</h3>'+perfilExtrasBlocos(fx)+'</section>':'')+fcBr(tk,'empresa') /* v1817: Sobre completo e linha do tempo também fora dos Rankings */+(FC()?.segmento?.(tk)?'<section class="ap-card"><h3>Segmento B3</h3><p>'+E(FC().segmento(tk))+'</p></section>':'')
  :(st.sub==='visao'?(w.DiarioFichaSemBase?.html?.(tk)||''):'')+faSlot(st.sub==='visao'?'cab visao raiox div fund':st.sub); /* v1790: BDR, REIT e ETF dos EUA com os dados que o app já tem */
 return '<div class="ap-ativo">'+barraAtivoTopo(tk,br?'Ativo B3':'Ativo Global')+
  '<header class="ap-hero"><div class="ap-hero-l"><div class="ap-hero-t"><h2>'+logo(tk)+E(tk)+'</h2></div><p class="ap-mut ap-hero-emp">Fora do universo dos Rankings. Aqui ficam os dados da ficha do ativo.</p></div>'+
  '<div class="ap-acoes"><button type="button" class="ui-cta" data-noclaro data-dt815="foco" data-tk="'+E(tk)+'">Gráfico no Terminal</button><div class="ap-acoes-sec"><button type="button" class="btn s" data-hf-abrir="'+E(tk)+'" data-hf-market="'+(br?'BR':'US')+'">Histórico 10 anos</button>'+faAcoes(tk)+'</div></div></header>'+
  subsHtml(subs)+fe1593Slot(tk,br?'br':'us')+body+'</div>';
}
/* v1501: futuros, índices, moedas e cripto. A mesma tela do detalhe, com as sub-abas que fazem sentido (sem
 * fundamentos, dividendos nem Caixa real). Tudo o que aparece é o que a ficha (ficha-ativo.js) já calcula:
 * cotação pela fonte de sempre (Profit primeiro), técnico, entre mercados, preço justo do WIN/IND, posição pelo risco,
 * vigia, eventos, notícias e operações. Aqui só escolho a aba e encaixo o elemento da ficha. */
const FA_CLASSE={futuro:'Futuro',indice:'Índice',moeda:'Moeda',cripto:'Cripto'};
function viewFichaOutros(tk,cl){
 const fut=cl==='futuro',F=w.DiarioFicha,fk=fut?F?.futuro?.(tk):null,k=normTk1593(tk);
 const nome=fk?F?.FUTUROS?.[fk]?.nome:(FX_MAP_1593[k]?.nome||CRIPTO_MAP_1593[k]||INDICE_MAP_1593[k]||'');
 const disp=displayTk1593(tk);
 const subs=[['visao','Visão geral'],...FA_SUBS];if(!subs.some(x=>x[0]===st.sub))st.sub='visao';
 /* Visão geral: cabeçalho com a cotação, contrato e preço justo (futuros) ou visão integrada e comparar (os demais). */
 const abas=st.sub==='visao'?(fut?'cab visao':'cab visao raiox'):st.sub,t=E(tk);
 const acoes='<button type="button" class="ui-cta" data-noclaro data-fa-ir="term" data-fa-ir-tk="'+t+'">Gráfico no Terminal</button><div class="ap-acoes-sec">'+
  (fut?'':'<button type="button" class="btn s" data-fa-ir="pesq" data-fa-ir-tk="'+t+'">Pesquisa com IA</button><button type="button" class="btn s" data-fa-ir="tec" data-fa-ir-tk="'+t+'">Técnico completo</button>')+
  '<button type="button" class="btn s" data-fa-ir="estudos" data-fa-ir-tk="'+t+'">Meus estudos</button></div>';
 return '<div class="ap-ativo ap-ativo-outros" data-ap-classe="'+E(cl)+'">'+barraAtivoTopo(disp,FA_CLASSE[cl]||'Ativo')+
  '<header class="ap-hero"><div class="ap-hero-l"><div class="ap-hero-t"><h2>'+(fut||cl==='moeda'?'':logo(tk))+E(disp)+'</h2><div class="ap-tags"><span class="ap-tag">'+E(FA_CLASSE[cl]||'Ativo')+'</span>'+(fk&&fk!==tk?'<span class="ap-tag">'+E(fk)+'</span>':'')+'</div></div>'+
  '<p class="ap-mut ap-hero-emp">'+(nome?E(nome)+' · ':'')+'Cotação ao vivo, técnico, entre mercados, eventos, notícias e suas operações.</p></div>'+
  '<div class="ap-acoes">'+acoes+'</div></header>'+
  subsHtml(subs)+fe1593Slot(tk,cl)+(faOk()?'<div class="fa-emb-slot" data-fa-slot="'+abas+'"></div>':'<p class="ap-mut">Ficha do ativo ainda carregando.</p>')+'</div>';
}
/* v1500: entrada única da ficha do ativo (toque longo e botões "Ficha" de Mercado, Carteira, Técnico, Agenda, Terminal…).
 * Ações e FIIs do Brasil e ações dos EUA da base abrem no detalhe deles.
 * v1501: futuros, índices, moedas e cripto abrem no detalhe "geral" (viewFichaOutros), e o resto (ETF, BDR, ticker fora
 * das bases) na ficha geral do Rankings. A folha antiga só abre se o Rankings não estiver carregado (devolve false). */
/* Índices, moedas e cripto que têm cara de ticker dos EUA: nunca procuro na base americana. */
const FA_NAO_ACAO=/^(IBOV|IBXX|IBXL|IBRA|IFIX|IFIL|SMLL|IDIV|IMOB|ICON|IFNC|IEEX|INDX|UTIL|IMAT|BDRX|IVBX|ISEE|MLCX|IGCX|ITAG|IGNM|DXY|VIX|SPX|NDX|DJI|RUT|BTC|ETH|SOL|XRP|BNB|ADA|DOGE)$/;
const classeFicha=tk=>{try{return w.DiarioFicha?.classe?.(tk)||null}catch{return null}};
function abrirFicha(tk){
 const raw=String(tk||'').trim();if(!raw)return false;
 if(w.DiarioCommoditiesFicha?.ehCommodity?.(raw)){
  const cid=w.DiarioCommoditiesFicha.resolverCommodity(raw)||raw;
  return irFicha(cid,'commodity');
 }
 if(w.DiarioCriptoFicha?.ehCripto?.(raw)){
  return w.DiarioCriptoFicha.abrir(raw);
 }
 const t=normTk1593(raw);if(!t)return false;
 if(classeFicha(t)||FX_MAP_1593[t]||CRIPTO_MAP_1593[t]||INDICE_MAP_1593[t])return irFicha(t,'geral');
 if(/^[A-Z]{4}\d{1,2}$/.test(t))return irFicha(t,st.fiis?.rows?.some(x=>x.ticker===t)?'fii':'ativo');
 if(ADR_MAP_1593[t]){
  if(!st.usRows?.length&&!st.usLoading)void carregarUS(false);
  return irFicha(t,'adr');
 }
 if(!/^[A-Z]{1,5}(\.[A-Z])?$/.test(t)||FA_NAO_ACAO.test(t))return irFicha(t,'geral');
 const ehUS=()=>!!st.usRows?.some(r=>String(r?.ticker||'').toUpperCase()===t);
 if(ehUS()||US_EXTRA_1593[t]){
  if(!st.usRows?.length&&!st.usLoading)void carregarUS(false);
  return irFicha(t,'us');
 }
 if(st.usRows?.length)return irFicha(t,'geral');
 return Promise.race([Promise.resolve(carregarUS(false)).then(ehUS,()=>false),new Promise(r=>setTimeout(()=>r(false),1500))]).then(ok=>irFicha(t,ok?'us':'geral'));
}
function irFicha(t,tipo){
 let origem='';try{origem=w.DiarioRotas?.current?.()||''}catch{}
 const mesma=st.tk===t;
 if(!w.DiarioAnalises?.abrirBusca949?.(tipo,t))return false;
 st.origem=origem&&!/^analises/.test(origem)?origem:mesma?st.origem:'';
 if(!mesma)faSoltar();
 try{w.DiarioBarraContexto?.definirFoco?.(t)}catch{}
 try{if(typeof tab==='undefined'||tab!=='analises'){if(w.DiarioRotas?.navigate)w.DiarioRotas.navigate('analises');else w.irPara?.('analises')}}catch{}
 requestAnimationFrame(()=>{const r=d.getElementById('ap-root');r?.scrollIntoView({block:'start'});
  /* v1501 (§11): quem veio de outra tela cai com o foco no título do ativo; Esc volta para a origem. */
  if(st.origem){const h=r?.querySelector('.ap-ativo .ap-hero h2');if(h){h.setAttribute('tabindex','-1');try{h.focus({preventScroll:true})}catch{}}}});
 return true;
}
w.DiarioFichaSemBase?.quando?.(()=>{if(d.getElementById('ap-root')&&st.tk)render()});
w.DiarioFichaCompleta?.quando?.(()=>{if(d.getElementById('ap-root')&&st.tk&&(st.rows?.map?.get?.(st.tk)||st.sub==='empresa')&&['visao','ind','res','div','empresa'].includes(st.sub))render()}); /* v1817: a aba Empresa da ficha fora dos Rankings também repinta quando a CVM e as notícias chegam */
/* v1754: o que a ficha completa precisa, tudo de base que o app já tem: balanços anuais, trimestres, eventos e a ficha certificada. */
/** Empresas do mesmo subsetor da B3, um código por empresa (o mais negociado); menos de 4, vale o setor da base. */
function paresB3(r){
 const seg=t=>(FC()?.segmento?.(t)||'').split(' / ').slice(0,2).join('/'),um=L=>[...L.reduce((m,x)=>{const k=x.ticker.slice(0,4),o=m.get(k);if(!o||(x.liquidez||0)>(o.liquidez||0))m.set(k,x);return m},new Map()).values()];
 const s=seg(r.ticker),a=s?um(st.rows.rows.filter(x=>seg(x.ticker)===s)):[];return a.length>=4?a:um(st.rows.porSetor[r.setor]||[]);
}
function ctxFicha1754(r){
 const FK=w.DiarioFichaCompleta;fcPreparar(['br'],r.ticker);const eb=FC()?.empresaBr?.(r.ticker)||null,c=st.CVM?.tickers?.[r.ticker],emp=c?st.CVM.empresas?.[c]||null:null,ficha=w.DiarioDados?.fichaFiscal?.(r.ticker)||null,px=FK.precos(r.ticker);
 return {emp,tri:eb?.tri||[],spl:eb?.spl||[],ficha,pares:paresB3(r),anuais:FK.anuais(r.ticker,emp,{px:px||null,acoes:ficha?.acoes,unit:ficha?.unit||1,fin:r.isBanco,spl:eb?.spl||[]})};
}
function viewAtivo(){
 const r=st.rows.map.get(st.tk);
 if(!r){
  if(st.fiiLoading)return '<p class="ap-mut">Consultando ficha de '+E(st.tk)+'…</p>';
  const fii=st.fiis?.rows?.find(x=>x.ticker===st.tk);
  if(fii)return viewFiiAtivo(fii);
  const usRow=st.usRows?.find(x=>String(x?.ticker||'').toUpperCase()===st.tk);
  if(usRow)return viewUsAtivo(usRow);
  const cod=w.DiarioFichasExtras?.codigos?.[st.tk];
  if(!w.DiarioFichasExtras)carregarFichasExtras();
  if(cod?.atual)return '<p class="ap-mut">'+E(st.tk)+(cod.tipo==='fusao'?' deixou de ser negociada: '+E(cod.nota||'empresa incorporada')+'. O histórico de '+E(st.tk)+' não passa para '+E(cod.atual)+'.':' agora negocia como <b>'+E(cod.atual)+'</b> (mesma empresa'+(cod.tipo==='classe'?', outra classe':', código novo')+'; o histórico continua).')+' <button type="button" class="ap-link" data-ap-ativo="'+E(cod.atual)+'">Abrir '+E(cod.atual)+'</button> · <button type="button" class="ap-link" data-ap-voltar>Voltar</button></p>';
  if(faOk())return viewFichaGeral(st.tk);
  return '<p class="ap-mut">Ativo '+E(st.tk)+' fora do universo dos Rankings. <button type="button" class="ap-link" data-ap-voltar>Voltar</button></p>';
 }
 carregarCvmReleases();
 carregarConsensoBtc();
 carregarFichasExtras();
 const fx=fichaExtra(r.ticker);
 const u=r.justo&&r.preco?(r.justo/r.preco-1)*100:null,tese=teses().find(t=>t.tk===r.ticker&&t.status==='ativa');
 const FK=w.DiarioFichaCompleta,cx1754=FK?ctxFicha1754(r):null;
 const subs=[['visao','Visão geral'],...(FK?[['ind','Indicadores'],['res','Resultados']]:[]),['raiox','Raio-X'],['div','Dividendos e preço justo'],['empresa','Empresa & Calls']];
 /* v1497: caixa real, cenários com TIR real e debate da tese, a mesma seção da ficha do ativo */
 if(w.DiarioCaixaReal?.htmlFicha)subs.splice(subs.length-1,0,['caixa','Caixa real']);
 if(GS())subs.splice(1,0,['setor','Setor']);
 let body='';
 if(FA_K.has(st.sub)&&faOk())body=faSlot(st.sub);
 else if(st.sub==='setor')body=gsHtml({ticker:r.ticker,mercado:'BR',setor:r.setor,segmento:FC()?.segmento?.(r.ticker)||r.segmento,preco:r.preco,cap:r.cap,pl:r.pl,dy:r.dy,pvp:r.pvp,banco:gsBanco(fx)});
 else if(st.sub==='ind'&&FK)body=FK.htmlIndicadores(r,cx1754);
 else if(st.sub==='res'&&FK)body=FK.htmlResultados(r,cx1754)+fcBr(r.ticker,'visao')+histFundHtml(r.ticker,'BR');
 else if(st.sub==='visao')body=fe1593Slot(r.ticker,'br')+leituraHumana(r)+painelAmplya(r)+cardRankingsAtivoV1519(r,'br')+cardConfluenciaMacroV1520(r)+(w.DiarioFichaExtras1390?.html?.({ticker:r.ticker,preco_referencia:r.preco,pl:r.pl,dividend_yield:r.dy},'br',{methods:{proprio:r.proprio,graham:r.graham}})||'')+'<div class="ap-2 ap-2w"><section class="ap-card"><h3>Cotação</h3>'+(r.profitFechado?'<small class="ap-mut">Profit · FECHADO · '+E(new Date(r.precoEm).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}))+'</small>':r.profit?'<small class="ap-mut">Profit ao vivo</small>':'<small class="ap-mut">Rankings · referência</small>')+grafico(r)+'</section><section class="ap-card"><h3>Resumo</h3><div class="ap-kv">'+
  [['Nota',r.nota==null?'—':nt(r.nota)+' / 100'],['P/L',r.pl==null?'—':fmt(r.pl,1)+'x'],['P/VP',r.pvp==null?'—':fmt(r.pvp,2)+'x'],['Dividendo anunciado',pct(r.dy)],['Dividendo pago',pct(r.dyPago)],['ROE',pct(r.roe)],['ROIC',pct(r.roic)],
   ['DL/EBITDA',r.div_liq_ebitda==null?'—':fmt(r.div_liq_ebitda,1)+'x'],['Momentum 12m',sinal(r.momentum)],['RSI 14',fmt(r.rsi,0)],['Crowded',r.crowded==null?'—':fmt(r.crowded,0)+'%']].map(([k,v])=>'<div><span>'+k+(KQ[k]?q(KQ[k]):'')+'</span><b>'+v+'</b></div>').join('')+'</div>'+
  ''+(w.DiarioFiscal?.dividendos?.(r.raw||{}).texto?'<p class="ap-mut">'+E(w.DiarioFiscal.dividendos({...r.raw,dividend_yield:r.dy,dividendo_pago:r.dyPago}).texto)+'</p>':'')+'<h4>Preço justo'+q('justo')+'</h4><div class="ap-kv">'+[['Graham',r.graham],['Bazin',r.bazin],['Gordon',r.gordon],['Teto próprio',r.proprio]].map(([k,v])=>'<div><span>'+k+'</span><b>'+(v==null?'—':'~'+fmt(v)+' <small class="'+cor(r.preco?(v/r.preco-1):null)+'">'+sinal(r.preco?(v/r.preco-1)*100:null,0)+'</small>')+'</b></div>').join('')+'</div>'+
  '<h4>Minha tese</h4>'+(tese?'<p>Alvo <b>'+brl(tese.alvo)+'</b> · '+E(tese.texto).slice(0,160)+'</p>':'<p class="ap-mut">Sem tese para '+r.ticker+'.</p>')+'<button type="button" class="btn s" data-ap-novatese="'+r.ticker+'">'+(tese?'Editar tese':'Nova tese')+'</button></section></div>'+(FK?FK.htmlRendeu(r.ticker):fcBr(r.ticker,'visao')+histFundHtml(r.ticker,'BR'));
 else if(st.sub==='raiox')body=raiox(r);else if(st.sub==='div'){if(!BT19.done&&!BT19.busy)setTimeout(bt19Carregar,0);body=calcs(r);}else if(st.sub==='caixa'&&w.DiarioCaixaReal?.htmlFicha)body='<section class="ap-card cxr-emb" data-fa-sec="caixareal"><h3>Caixa real, TIR e debate da tese</h3>'+w.DiarioCaixaReal.htmlFicha(r.ticker,{aberto:true})+'</section>';
 else body=(FK?.htmlEmpresa(r.ticker,r)||'')+'<section class="ap-card"><h3>'+E(r.empresa||r.ticker)+' · Auditoria &amp; Perfil CVM</h3><div class="ap-kv">'+[['Setor',setorRow(r)],['Segmento',(FC()?.segmento?.(r.ticker)||r.segmento||'—').split(' / ').pop()],['Porte',r.porte||'—'],['Valor de mercado',cmp(r.cap)],['Liquidez diária',cmp(r.liquidez)],
  ...(()=>{const B=baseOficial1754(r),q1=B.oficial?' ('+(B.form||'CVM')+' '+mesAno(B.ate)+')':' (estimado)';return [B.oficial||!fx?.acoes?.n?['Ações'+q1,B.acoes?fmt(B.acoes,0):'—']:['Ações (ITR '+mesAno(fx.acoes.data)+')',fmt(fx.acoes.n,0)],B.oficial||fx?.ltm?.luc==null?['Lucro 12m'+q1,B.lucro!=null?cmp(B.lucro):'—']:['Lucro 12m (ITR '+mesAno(fx.ltm.ate)+')',cmp(fx.ltm.luc)]]})(),['DL / EBITDA',r.div_liq_ebitda!=null?fmt(r.div_liq_ebitda,1)+'x':'—'],['FCF Yield',r.fcf_yield!=null?pct(r.fcf_yield):'—'],['Margem líquida',r.margem_liquida!=null?pct(r.margem_liquida):'—'],['Payout',r.payout!=null?pct(r.payout):'—'],['Balanço de referência',String(r.balanco).slice(0,10)||'—'],['Fonte',r.raw.fonte_principal||r.raw.source||'Screener público'],...perfilExtrasKv(r,fx)].map(([k,v])=>'<div><span>'+E(k)+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+perfilExtrasBlocos(fx)+
  '<div class="ap-bar" style="margin-top:12px;gap:8px;flex-wrap:wrap">'+(r.raw.documento_balanco_url?'<a class="btn s" href="'+E(r.raw.documento_balanco_url)+'" target="_blank" rel="noopener">Documento CVM ↗</a>':'')+(/^https:\/\/www\.rad\.cvm\.gov\.br\//.test(fx?.doc?.link||'')&&fx.doc.link!==r.raw.documento_balanco_url?'<a class="btn s" href="'+E(fx.doc.link)+'" target="_blank" rel="noopener">Último ITR ('+E(mesAno(fx.doc.ref))+') ↗</a>':'')+'<a class="btn s" href="https://www.rad.cvm.gov.br/ENET/frmConsultaExternaCVM.aspx" target="_blank" rel="noopener">Portal CVM (ITR/DFP) ↗</a><a class="btn s" href="https://www.b3.com.br/pt_br/produtos-e-servicos/negociacao/renda-variavel/empresas-listadas.htm" target="_blank" rel="noopener">B3 Empresas Listadas ↗</a></div></section>'+gestaoHtml(r);
 /* v1633: resultados trimestrais, proventos com data com, pares do segmento e empresa (fundos, insiders, eventos, debêntures). */
 if(!FA_K.has(st.sub)&&st.sub!=='visao'){const fc=fcBr(r.ticker,st.sub,r.preco);if(fc)body=st.sub==='div'?fc+(FK?.htmlProventos(r.ticker,r.preco,cx1754?.spl)||'')+body:body+fc}
 if(st.sub==='visao'||st.sub==='div')body+=w.DiarioModelosSetor?.html?.(r,fx,()=>render())||''; /* v1697 */
 if(st.sub==='visao'||st.sub==='raiox'||st.sub==='div')body+=faSlot(st.sub);
 return '<div class="ap-ativo">'+barraAtivoTopo(r.ticker,'Ação B3')+
  '<header class="ap-hero"><div class="ap-hero-l"><div class="ap-hero-t"><h2>'+logo(r.ticker)+r.ticker+'</h2><div class="ap-tags"><span class="ap-tag">'+E(setorRow(r))+'</span>'+(r.porte?'<span class="ap-tag">'+r.porte+' Cap</span>':'')+(r.foraRanking?'<span class="ap-tag" title="Negocia pouco: tem ficha completa, mas não entra nos Rankings nem nas carteiras">Fora dos Rankings</span>':'')+seloD(r,0)+'</div></div><p class="ap-mut ap-hero-emp">'+E(r.empresa)+'</p>'+
  '<div class="ap-hk"><div><span>Cotação ('+E(w.DiarioScreenersInteligencia?.periodoIndicador?.(r,'preco')||'Spot')+')</span><b>'+brl(r.preco)+(r.profit&&r.d1!=null?' <small class="'+cor(r.d1)+'">'+sinal(r.d1,2)+'</small>':'')+'</b></div><div><span>'+(r.isBanco&&r.precoJustoPB?'Justo (P/VP Banco)':'Justo médio')+' ('+E(r.valDin?.periodo||w.DiarioScreenersInteligencia?.periodoIndicador?.(r,'justo')||'12M')+')</span><b'+(r.motivoIndisponivel?' title="'+E(r.motivoIndisponivel)+'"':'')+'>'+(r.justo!=null?'~'+fmt(r.justo)+' <small class="'+cor(u)+'">'+sinal(u,0)+'</small>':(r.motivoIndisponivel?'N/D <small class="ap-mut">· '+E(r.motivoIndisponivel.slice(0,48))+'</small>':(r.isBanco?'N/A · Banco':'N/D')))+'</b></div></div></div>'+
  '<div class="ap-acoes"><button type="button" class="ui-cta" data-noclaro data-dt815="foco" data-tk="'+r.ticker+'">Gráfico no Terminal</button><div class="ap-acoes-sec"><button type="button" class="btn s" data-ap-cobpdf="'+r.ticker+'">📄 Relatório PDF</button><button type="button" class="btn s" data-hf-abrir="'+r.ticker+'" data-hf-market="BR">Histórico 10 anos</button><button type="button" class="btn s" data-ap-ia="'+r.ticker+'">Parecer de Graham</button><button type="button" class="btn s ap-btn-acc" data-ap-cetico="'+r.ticker+'" data-ap-cetico-tipo="acao">Testar com Munger</button>'+faAcoes(r.ticker)+'</div></div></header>'+
  subsHtml(faSubs(subs))+body+'</div>';
}

/* ---------- teses ---------- */
const teses=()=>ls.get(K_TESES,[]);
/* v1752: as simulações do aparelho (Swing, Opções e carteiras) são atualizadas daqui, venham de Teses & Quant ou das mesas do Técnico. */
function sincronizarMesas1752(etfs){if(st.rows?.rows?.length)try{w.DiarioResearchTeses?.syncMesaQuant?.(st.rows.rows,{market:'BR',fiis:st.fiis?.rows,ntnb:st.fiis?.ntnb_ref,...(etfs?{etfs}:{})});}catch{}}
function viewTeses(){
 const l=teses(),ed=st.teseEdit,map=st.rows?.map;
 const form=ed?'<section class="ap-card ap-form"><h3>'+(ed.id?'Editar tese':'Nova tese institucional')+'</h3><div class="ap-fgrid">'+
  [['tk','Ativo','text',ed.tk],['entrada','Preço de entrada (R$)','number',ed.entrada],['alvo','Alvo 12M / Base (R$)','number',ed.alvo],['bear','Cenário Bear (R$)','number',ed.bear],['bull','Cenário Bull (R$)','number',ed.bull],['stop','Invalida abaixo de (R$)','number',ed.stop],['horizonte','Horizonte','text',ed.horizonte||'12 meses']].map(([k,t,ty,v])=>'<label>'+t+'<input type="'+ty+'" step="any" data-ap-tf="'+k+'" value="'+E(v??'')+'"></label>').join('')+
  '<label>Rating<select data-ap-tf="rating">'+['COMPRA','NEUTRO','VENDA'].map(s=>'<option'+((ed.rating||'COMPRA')===s?' selected':'')+'>'+s+'</option>').join('')+'</select></label>'+
  '<label>Status<select data-ap-tf="status">'+['ativa','realizada','invalidada'].map(s=>'<option'+(ed.status===s?' selected':'')+'>'+s+'</option>').join('')+'</select></label></div>'+
  '<label>Tese (por que comprar / vender)<textarea rows="3" data-ap-tf="texto" placeholder="Ex.: ROE alto, dívida controlada, desconto vs pares">'+E(ed.texto||'')+'</textarea></label>'+
  '<label>Catalisadores com data<textarea rows="2" data-ap-tf="catalisadores" placeholder="Ex.: Resultado 4T (fev) · Anúncio de dividendos · Queda da Selic">'+E(ed.catalisadores||'')+'</textarea></label>'+
  '<label>Critérios para acompanhar (1 por linha)<textarea rows="3" data-ap-tf="criterios" placeholder="ROE > 15%&#10;DL/EBITDA < 2x">'+E(ed.criterios||'')+'</textarea></label>'+
  '<label>Riscos / Kill-Switch<textarea rows="2" data-ap-tf="riscos">'+E(ed.riscos||'')+'</textarea></label><div class="ap-bar"><button type="button" class="ui-cta" data-noclaro data-ap-tsalvar>Salvar tese</button><button type="button" class="btn s" data-ap-tcancel>Cancelar</button></div></section>':'';
 const card=t=>{const r=map?.get(t.tk),p=r?.preco,ref=N(t.precoRef)||N(t.entrada),ret=p&&ref?(p/ref-1)*100:null,prog=p&&t.entrada&&t.alvo&&t.alvo!==t.entrada?Math.max(0,Math.min(100,(p-t.entrada)/(t.alvo-t.entrada)*100)):null,up=p&&t.alvo?(t.alvo/p-1)*100:null;
  const dtRef=t.criada?new Date(t.criada).toLocaleDateString('pt-BR'):'';
  const rat=t.rating?String(t.rating).toUpperCase():'';
  const ratCls=rat==='COMPRA'?'st-ativa':rat==='VENDA'?'st-invalidada':'';
  const cenHtml=(N(t.bear)||N(t.bull))?'<p class="ap-mut" style="margin:4px 0 0;font-size:11.5px">Cenários: '+(N(t.bear)?'Bear <b>'+brl(N(t.bear))+'</b>':'')+(N(t.bear)&&N(t.bull)?' · ':'')+(N(t.bull)?'Bull <b>'+brl(N(t.bull))+'</b>':'')+'</p>':'';
  const memHtml=(ret!=null||t.conselho)?'<p class="ap-mut" style="margin:6px 0 0;padding:6px 8px;border-radius:6px;background:rgba(201,166,107,.07);border:1px solid rgba(201,166,107,.22)">'+
   (ret!=null?'<b>Desde a tese'+(dtRef?' ('+dtRef+')':'')+':</b> <b class="'+cor(ret)+'">'+sinal(ret,1)+'</b>':'')+
   (ret!=null&&t.conselho?' · ':'')+
   (t.conselho?'<b>Conselho na data:</b> G '+E(t.conselho.g)+' · L '+E(t.conselho.l)+' · M '+E(t.conselho.m):'')+
  '</p>':'';
  return '<article class="ap-card ap-tese"><header><h4 data-ap-ativo="'+E(t.tk)+'">'+logo(t.tk)+E(t.tk)+'</h4><div style="display:flex;gap:5px;align-items:center">'+(rat?'<span class="ap-tag '+ratCls+'">'+E(rat)+'</span>':'')+'<span class="ap-tag st-'+E(t.status)+'">'+E(t.status)+'</span></div></header>'+
   '<div class="ap-kv"><div><span>Atual</span><b>'+brl(p)+'</b></div><div><span>Entrada</span><b>'+brl(N(t.entrada))+'</b></div><div><span>Alvo</span><b>'+brl(N(t.alvo))+' <small class="'+cor(up)+'">'+sinal(up,0)+'</small></b></div><div><span>Horizonte</span><b>'+E(t.horizonte||'—')+'</b></div></div>'+
   cenHtml+memHtml+
   (prog!=null?'<div class="ap-prog"><i style="width:'+prog.toFixed(0)+'%"></i></div><p class="ap-mut">'+fmt(prog,0)+'% do caminho até o alvo'+(t.stop&&p&&p<t.stop?' · <b class="ap-r">abaixo do ponto de invalidação</b>':'')+'</p>':'')+
   (t.texto?'<p>'+E(t.texto)+'</p>':'')+(t.catalisadores?'<p class="ap-mut"><b>Catalisadores:</b> '+E(t.catalisadores)+'</p>':'')+(t.criterios?'<ul>'+String(t.criterios).split('\n').filter(Boolean).map(c=>'<li>'+E(c)+'</li>').join('')+'</ul>':'')+(t.riscos?'<p class="ap-mut"><b>Riscos / Kill-Switch:</b> '+E(t.riscos)+'</p>':'')+
   '<div class="ap-bar ap-tese-actions"><button type="button" class="btn s ap-btn-acc" data-ap-cetico="'+E(t.tk)+'" data-ap-cetico-tipo="tese" data-ap-cetico-id="'+E(t.id)+'">Testar com Munger</button><button type="button" class="btn s" data-ap-tedit="'+t.id+'">Editar</button><button type="button" class="btn s ap-del" data-ap-tdel="'+t.id+'">'+(st.excluir===t.id?'Confirmar exclusão':'Excluir')+'</button></div></article>'};
 const K_AL='dt-alertas-v924';
 const getAlertas=()=>{try{const a=JSON.parse(localStorage.getItem(K_AL)||'[]');return Array.isArray(a)?a:[]}catch{return []}};
 const setAlertas=a=>{try{localStorage.setItem(K_AL,JSON.stringify(a))}catch{}};
 const checkAlerta=a=>{
  const tk=String(a.tk||'').toUpperCase(),fii=st.fiis?.rows?.find(x=>x.ticker===tk),ac=st.rows?.map.get(tk),P=pf();
  const px=pxUnico1652(tk,'BR',N(P[tk]?.ult??P[tk]?.px??ac?.preco??fii?.cotacao)); // v1652: preço único (DiarioDados.preco); o antigo fica de reserva
  const pvp=N(fii?.p_vp??ac?.pvp);
  const val=a.tipo==='pvp'?pvp:px;
  if(val==null||!(a.alvo>0))return {val,hit:false};
  return {val,hit:a.op==='<='?val<=a.alvo:val>=a.alvo};
 };
 w.DiarioAlertasDisparados=()=>getAlertas().map(a=>{const r=checkAlerta(a);return r.hit?(a.tk+' ('+(a.tipo==='pvp'?'P/VP ':'R$ ')+fmt(r.val,2)+' '+a.op+' '+fmt(a.alvo,2)+')'):null}).filter(Boolean);
 const als=getAlertas();
 const alertasHtml='<details class="ap-card" style="margin-bottom:12px"'+(als.some(a=>checkAlerta(a).hit)?' open':'')+'><summary style="cursor:pointer;font-weight:700;font-size:13.5px">🔔 Alertas Inteligentes de Preço &amp; P/VP <small class="ap-mut">('+als.length+')</small></summary>'+
  '<div class="ap-bar" style="margin-top:10px;gap:6px;flex-wrap:wrap">'+
  '<input id="ap-al-tk" placeholder="Ticker (ex: HGLG11, PETR4)" maxlength="10" style="width:140px;text-transform:uppercase">'+
  '<select id="ap-al-tipo"><option value="preco">Preço (R$)</option><option value="pvp">P/VP (FII/Ação)</option></select>'+
  '<select id="ap-al-op"><option value="<=">≤ abaixo de</option><option value=">=">≥ acima de</option></select>'+
  '<input id="ap-al-val" type="number" step="0.01" placeholder="Valor alvo" style="width:105px">'+
  '<button type="button" class="btn s" data-ap-aladd="1">+ Criar alerta</button></div>'+
  (als.length?'<div style="display:grid;gap:6px;margin-top:10px">'+als.map(a=>{const r=checkAlerta(a);return '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:8px;border:1px solid '+(r.hit?'rgba(16,185,129,.55)':'var(--bd)')+';background:'+(r.hit?'rgba(16,185,129,.10)':'var(--bg)')+';font-size:12.5px"><span><b>'+E(a.tk)+'</b> · '+(a.tipo==='pvp'?'P/VP':'Preço')+' '+E(a.op)+' <b>'+fmt(a.alvo,2)+'</b>'+(r.val!=null?' <small class="ap-mut">(atual: '+fmt(r.val,2)+')</small>':'')+(r.hit?' <b class="ap-g">· DISPARADO!</b>':'')+'</span><button type="button" class="btn s" data-ap-aldel="'+E(a.id)+'">✕</button></div>'}).join('')+'</div>':'<p class="ap-mut" style="margin:8px 0 0;font-size:12px">Ex.: HGLG11 · P/VP ≤ 0,88 ou PETR4 · Preço ≤ 36,00. Conferido automaticamente com Profit e Cloudflare.</p>')+
  '</details>';
 const arqHtml=(()=>{
  try{
   const ests=typeof w.DiarioEstrategiasCatalogo?.listar==='function'?w.DiarioEstrategiasCatalogo.listar():[];
   const hub=typeof w.DiarioRiskHub?.estadoTotal==='function'?w.DiarioRiskHub.estadoTotal():null;
   const plAurea=typeof w.DiarioAureaPlacar?.resumo==='function'?w.DiarioAureaPlacar.resumo():null;
   const tAtivas=l.filter(x=>x.status==='ativa').length,tReal=l.filter(x=>x.status==='realizada').length,tInv=l.filter(x=>x.status==='invalidada').length;
   const oosCount=ests.filter(x=>x.validacaoOOS).length;
   const porArea=new Map();
   ests.forEach(x=>porArea.set(x.area,(porArea.get(x.area)||0)+1));
   const chipsAreas=[...porArea.entries()].map(([a,n])=>'<span class="ap-chip" style="white-space:normal;max-width:100%">'+E(a)+': <b>'+n+'</b></span>').join(' ');
   const riscoTxt=hub?'Status <b>'+E(hub.status.toUpperCase())+'</b> · Limites '+hub.limites.ativo+'% ativo / '+hub.limites.setor+'% setor / '+hub.limites.top3+'% Top 3'+(hub.alertas?.length?' · ⚠ '+E(hub.alertas[0]):''):'Motor central pronto.';
   const prevTxt=plAurea&&plAurea.total>0?'Placar Áurea: <b>'+plAurea.acertos+'/'+plAurea.total+'</b> acertos ('+fmt(plAurea.taxa,0)+'%) · Teses: '+tAtivas+' ativas, '+tReal+' realizadas, '+tInv+' invalidadas':'Teses documentadas: <b>'+tAtivas+'</b> ativas · <b>'+tReal+'</b> realizadas · <b>'+tInv+'</b> invalidadas (sem previsões avaliadas no Placar Áurea ainda).';
   return '<details class="ap-card ap-arq-v1521" style="margin-bottom:12px"><summary style="cursor:pointer;font-weight:700;font-size:13.5px">🧭 Arquitetura Unificada · Estratégias ('+ests.length+') · Previsto × Realizado · Risco</summary>'+
    '<div style="margin-top:10px;display:grid;gap:8px;font-size:12.5px">'+
    '<div><b>Catálogo unificado:</b> '+ests.length+' estratégias registradas ('+oosCount+' com validação OOS/histórica).<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">'+chipsAreas+'</div></div>'+
    '<div><b>Eficácia (Previsto × Realizado):</b> '+prevTxt+'</div>'+
    '<div><b>Motor Central de Risco:</b> '+riscoTxt+'</div>'+
    '</div></details>';
  }catch(_){return ''}
 })();
 const manualHtml='<div class="ap-teses"><header class="ap-bar ap-teses-head"><div><h3>Minhas teses manuais</h3><p class="ap-mut">'+l.length+' tese(s) · salvas neste aparelho (inclua no backup)</p></div>'+(ed?'':'<button type="button" class="ui-cta" data-noclaro data-ap-novatese="">+ Nova tese</button>')+'</header>'+arqHtml+alertasHtml+form+
  (l.length?'<div class="ap-tgrid">'+l.sort((a,b)=>(a.status==='ativa'?0:1)-(b.status==='ativa'?0:1)).map(card).join('')+'</div>':ed?'':'<section class="ap-card ap-vazio"><h4>Nenhuma tese documentada</h4><p class="ap-mut">Faça o valuation na página do ativo, registre aqui o preço-alvo e os critérios e acompanhe a evolução.</p></section>')+'</div>';
 const P=pf();
 // v1652: ETFs da Mesa Quant com o preço único (DiarioDados.preco); Profit/CQ só como reserva.
 const etfsLive=ETFS_B3.map(e=>{const c=P[e.tk]||(typeof CQ==='object'&&CQ?.d?.[e.tk])||null,u=precoUnico1652(e.tk,e.mkt);return {...e,px:N(u?.px)>0?N(u.px):N(c?.ult??c?.px),d1:N(u?.px)>0&&N(u?.d1)!=null?N(u.d1):N(c?.var??c?.d1)};});
 if(!st.fiis?.rows?.length&&!st.fiiLoading&&!st.fiiErr)setTimeout(()=>carregarFiis(false),0);
 if(!st.usRows?.length&&!st.usLoading&&!st.usErr)void carregarUS(false);
 sincronizarMesas1752(etfsLive);
 if(ed)return manualHtml;
 return w.DiarioResearchTeses?.renderCentralTeses?w.DiarioResearchTeses.renderCentralTeses(manualHtml):manualHtml;
}

/* ---------- v1790: mesa de fichas (várias fichas lado a lado) e cor do ativo ---------- */
const MF=()=>w.DiarioMesaFichas;
function mfPreco(tk){
 const r=st.rows?.map?.get(tk);if(r&&r.preco>0)return {px:r.preco,d1:Number.isFinite(+r.d1)?+r.d1:null,txt:brl(r.preco)};
 const f=st.fiis?.rows?.find(x=>x.ticker===tk);if(f&&f.preco>0)return {px:f.preco,d1:null,txt:brl(f.preco)};
 try{let cq=null;try{cq=typeof CQ!=='undefined'?CQ:w.CQ}catch{cq=w.CQ}const x=w.DiarioHoverCotacao?.dadosDe?.(tk,{md:w.DiarioMarketData,preco:w.DiarioPreco,cq:cq||{}});if(x)return {px:x.px,d1:x.d1,txt:fmt(x.px,x.px>=1000?0:2)}}catch{}
 return null;
}
function mfNome(tk){const k=normTk1593(tk);return st.rows?.map?.get(tk)?.empresa||st.fiis?.rows?.find(x=>x.ticker===tk)?.nome||(u=>u?.empresa||u?.company||u?.nome||u?.name)(st.usRows?.find(x=>String(x?.ticker||'').toUpperCase()===tk))||ADR_MAP_1593[k]?.nome||US_EXTRA_1593[k]?.[0]||FX_MAP_1593[k]?.nome||CRIPTO_MAP_1593[k]||INDICE_MAP_1593[k]||''}
function mfResumo(tk,r){
 if(!r){const p=mfPreco(tk);return '<section class="ap-card"><h3>Cotação</h3><div class="ap-kv"><div><span>Último</span><b>'+(p?E(p.txt):'—')+'</b></div><div><span>Variação do dia</span><b class="'+cor(p?.d1)+'">'+sinal(p?.d1,2)+'</b></div></div></section>';}
 const u=r.justo&&r.preco?(r.justo/r.preco-1)*100:null;
 return '<section class="ap-card"><h3>Resumo</h3><div class="ap-kv">'+[['Cotação',brl(r.preco)+(r.d1!=null?' <small class="'+cor(r.d1)+'">'+sinal(r.d1,2)+'</small>':'')],['Nota',r.nota==null?'—':nt(r.nota)+' / 100'],['Justo médio',r.justo!=null?'~'+fmt(r.justo)+' <small class="'+cor(u)+'">'+sinal(u,0)+'</small>':'—'],['P/L',r.pl==null?'—':fmt(r.pl,1)+'x'],['P/VP',r.pvp==null?'—':fmt(r.pvp,2)+'x'],['Dividendo anunciado',pct(r.dy)],['Dividendo pago',pct(r.dyPago)],['ROE',pct(r.roe)],['DL/EBITDA',r.div_liq_ebitda==null?'—':fmt(r.div_liq_ebitda,1)+'x'],['Setor',E(setorRow(r))]].map(([k,v])=>'<div><span>'+k+'</span><b>'+v+'</b></div>').join('')+'</div></section>'+(w.DiarioFichaCompleta?.htmlRendeu?.(r.ticker)||'');
}
const MF_API={linha:tk=>st.rows?.map?.get(tk)||null,ctx:r=>w.DiarioFichaCompleta?ctxFicha1754(r):{},resumo:mfResumo,preco:mfPreco,nome:mfNome,atual:()=>st.tk,abrir:tk=>abrirFicha(tk),
 voltar:()=>{st.tk='';st.origem='';faSoltar();if(w.DiarioAnalises?.refresh)w.DiarioAnalises.refresh();else render()},render:()=>render()};
/* ---------- render ---------- */
function corpo(){const h=corpo0();if(!(st.tk&&st.tab!=='guia'&&MF()?.envolver))return h;MF().conectar(MF_API);return MF().envolver(h,st.tk)}
function corpo0(){
 if(st.tk&&st.tab!=='guia'){
  if(st.rankTipo==='commodity'||w.DiarioCommoditiesFicha?.ehCommodity?.(st.tk))return viewFichaCommodity(st.tk);
  const cl=classeFicha(st.tk)||(FX_MAP_1593[normTk1593(st.tk)]?'moeda':CRIPTO_MAP_1593[normTk1593(st.tk)]?'cripto':INDICE_MAP_1593[normTk1593(st.tk)]?'indice':null);
  if(cl)return viewFichaOutros(st.tk,cl);
  if(st.rankTipo==='fiis'){const fii=st.fiis?.rows?.find(x=>x.ticker===st.tk);if(fii)return viewFiiAtivo(fii);if(st.fiiLoading)return '<p class="ap-mut">Carregando ficha de '+E(st.tk)+'…</p>';}
  const usRow=st.usRows?.find(x=>String(x?.ticker||'').toUpperCase()===st.tk);
  if(usRow)return viewUsAtivo(usRow);
  if(ADR_MAP_1593[st.tk])return viewAdrAtivo(st.tk);
  if(US_EXTRA_1593[st.tk])return viewUsBasico(st.tk,US_EXTRA_1593[st.tk]);
 }
 if(st.tab==='teses'&&!st.tk)return viewTeses();
 if(st.erro&&!st.rows)return '<section class="ap-card ap-vazio"><p>'+E(st.erro)+'</p><button type="button" class="btn s" data-ap-recarregar>Tentar de novo</button></section>';
 if(!st.rows)return '<section class="ap-card ap-vazio"><p class="ap-mut">Carregando universo dos Rankings Brasil…</p></section>';
 if(st.tk&&st.tab!=='guia')return viewAtivo();
 return st.tab==='guia'?viewGuia():st.tab==='radar'?viewRadar():st.tab==='teses'?viewTeses():viewRank();
}
// v1454: a tela montada por view() guarda o HTML que entregou. O primeiro render() logo depois (enter) não
// reconstrói tudo de novo quando nada mudou — antes a Mesa Quant era montada duas ou três vezes ao trocar
// para Carteiras, recriando logos e sub-abas (o "apaga e volta").
function view(tab){if(tab)st.tab=tab;css();const html=corpo();st._viewHtml=html;requestAnimationFrame(()=>{qPortal();const el=d.getElementById('ap-root');if(el&&el._apHtml===undefined&&el.hasAttribute('data-ap-v'))el._apHtml=html;faEncaixa(el);w.DiarioFichaExtras1390?.hidratar?.(el);w.DiarioFichaExtras1593?.hidratar?.(el)});return '<div id="ap-root" class="ap" data-ap-v="1">'+html+'</div>'}
// v1475: na atualização de cotação a tela é ajustada no lugar (só o texto e os atributos que mudaram),
// sem recriar logos, cartões e linhas. Antes o innerHTML inteiro era trocado a cada tique e o Research piscava.
function apMantem(n){return n==='open'||/^data-.*-init$/.test(n)}
/* v1533: campo com foco (busca, Meus Estudos, teses) nunca é recriado por um render — recriar tira o foco e
 * fecha o teclado do iPhone a cada cotação ou carga de dados. O nó focado fica; só os vizinhos mudam. */
const apFocado=()=>{const f=(typeof d!=='undefined'?d:document).activeElement;return f&&/^(INPUT|SELECT|TEXTAREA)$/.test(f.nodeName)&&!/^(checkbox|radio|button|submit|range|file)$/i.test(f.type||'')?f:null};
function apMorph(a,b){const ac=[...a.childNodes],bc=[...b.childNodes],foco=apFocado();
 if(ac.length!==bc.length){if(!foco||!a.contains(foco)){a.replaceChildren(...bc);return}
  /* Quantidade de filhos mudou: o ramo que contém o campo focado fica no lugar (sem sair do DOM) e é
   * atualizado pelo equivalente novo (mesmo id, ou mesma tag e classe); os demais filhos são trocados. */
  const fx=ac.find(n=>n===foco||n.contains?.(foco)),chave=n=>n.nodeType===1?(n.id?'#'+n.id:n.nodeName+'.'+n.className):'';
  let j=bc.findIndex(n=>n.nodeType===1&&fx.id&&n.id===fx.id);if(j<0)j=bc.findIndex(n=>chave(n)===chave(fx));
  if(j<0){a.replaceChildren(...bc);return}
  for(const n of ac)if(n!==fx)n.remove();
  for(let k=0;k<j;k++)a.insertBefore(bc[k],fx);
  for(let k=bc.length-1;k>j;k--)fx.after(bc[k]);
  if(fx!==foco&&fx.nodeType===1&&bc[j].nodeType===1){for(const at of [...fx.attributes])if(!bc[j].hasAttribute(at.name)&&!apMantem(at.name))fx.removeAttribute(at.name);for(const at of [...bc[j].attributes])if(fx.getAttribute(at.name)!==at.value)fx.setAttribute(at.name,at.value);apMorph(fx,bc[j])}
  return}
 for(let i=0;i<ac.length;i++){const x=ac[i],y=bc[i];
  if(foco&&x===foco){for(const at of [...y.attributes])if(at.name!=='value'&&x.getAttribute(at.name)!==at.value)x.setAttribute(at.name,at.value);continue}
  if(foco&&x.nodeType===1&&x.contains(foco)&&(x.nodeType!==y.nodeType||x.nodeName!==y.nodeName)){continue}
  /* v1500: a ficha do ativo encaixada não é recriada pela atualização de cotação. */
  if(x.nodeType===1&&y.nodeType===1&&((x.hasAttribute('data-fa-host')&&y.hasAttribute('data-fa-slot'))||(x.hasAttribute('data-cmd-emb-tk')&&y.hasAttribute('data-cmd-emb-tk')&&x.dataset.cmdEmbTk===y.dataset.cmdEmbTk)||(x.hasAttribute('data-fe1593-root')&&y.hasAttribute('data-fe1593-root')&&x.dataset.fe1593Root===y.dataset.fe1593Root)||(x.hasAttribute('data-fe1593-notas')&&y.hasAttribute('data-fe1593-notas')&&x.dataset.fe1593Notas===y.dataset.fe1593Notas)))continue;
  if(x.nodeType!==y.nodeType||x.nodeName!==y.nodeName){a.replaceChild(y,x);continue}
  if(x.nodeType!==1){if(x.nodeValue!==y.nodeValue)x.nodeValue=y.nodeValue;continue}
  if(x.childElementCount<=6&&y.childElementCount<=6&&x.isEqualNode(y))continue;
  if(/^(INPUT|SELECT|TEXTAREA)$/.test(x.nodeName)){a.replaceChild(y,x);continue}
  for(const at of [...x.attributes])if(!y.hasAttribute(at.name)&&!apMantem(at.name))x.removeAttribute(at.name);
  for(const at of [...y.attributes])if(x.getAttribute(at.name)!==at.value)x.setAttribute(at.name,at.value);
  if([...x.attributes].some(at=>/^data-.*-init$/.test(at.name)))continue;
  apMorph(x,y)}}
function render(suave){const el=d.getElementById('ap-root');if(!el){qPortal();return}if(suave!=='filtro'){aplicaProfit();precosPublicos1651(false).then(novo=>{if(novo&&d.getElementById('ap-root'))render('cotacao')});}qPortal();const html=corpo();const anterior=el._apHtml!==undefined?el._apHtml:el.hasAttribute('data-ap-v')?st._viewHtml:undefined;if(anterior===html&&el.childElementCount>0){el._apHtml=html;faEncaixa(el);w.DiarioFichaExtras1390?.hidratar?.(el);w.DiarioFichaExtras1593?.hidratar?.(el);w.DiarioCaixaReal?.hidratar?.(el);w.DiarioPreco?.pintar?.(el);return;}
 const abertos=[...el.querySelectorAll('details[open]')].map(dt=>dt.id||dt.querySelector('summary')?.textContent?.trim().slice(0,50)).filter(Boolean);
 if((suave==='cotacao'||(apFocado()&&el.contains(apFocado())))&&el.childElementCount>0){const t=d.createElement('template');t.innerHTML=html;apMorph(el,t.content);el._apHtml=html;}else{
 const cdiProntos=new Map();el.querySelectorAll('[data-scr1388-cdi-box][data-scr1388-done="1"]').forEach(bx=>cdiProntos.set((bx.dataset.scr1388CdiBox||'')+'|'+(bx.dataset.scr1388Mkt||''),bx));
 const cvmProntos=new Map();el.querySelectorAll('[data-scr1390-cvm-box][data-scr1390-done="1"]').forEach(bx=>cvmProntos.set(bx.dataset.scr1390CvmBox||'',bx));
 w.DiarioScrollAbas?.capture(el);const sc=el.querySelector('.ap-scroll')?.scrollLeft;el.innerHTML=html;el._apHtml=html;faEncaixa(el);
 if(cdiProntos.size)el.querySelectorAll('[data-scr1388-cdi-box]').forEach(bx=>{const s=cdiProntos.get((bx.dataset.scr1388CdiBox||'')+'|'+(bx.dataset.scr1388Mkt||''));if(s)bx.replaceWith(s)});
 if(cvmProntos.size)el.querySelectorAll('[data-scr1390-cvm-box]').forEach(bx=>{const s=cvmProntos.get(bx.dataset.scr1390CvmBox||'');if(s)bx.replaceWith(s)});
 if(abertos.length){const set=new Set(abertos);el.querySelectorAll('details').forEach(dt=>{const k=dt.id||dt.querySelector('summary')?.textContent?.trim().slice(0,50);if(k&&set.has(k))dt.open=true;});}
 if(sc)el.querySelector('.ap-scroll')&&(el.querySelector('.ap-scroll').scrollLeft=sc);w.DiarioScrollAbas?.restore(el);}
 faEncaixa(el);calcRun(el.querySelector('.ap-calcs'));if(st.tk&&st.sub==='visao'){carregaSerie(st.tk);if(st.ibov)carregaSerie('BOVA11')}
 w.DiarioFichaExtras1390?.hidratar?.(el);w.DiarioFichaExtras1593?.hidratar?.(el);w.DiarioCaixaReal?.hidratar?.(el);
 if(st.tab==='radar'&&st.rows&&!st.rotLoading&&!st.tk&&!st.rot?.arquivo&&(!st.rot||Date.now()-st.rot.at>12*3600000)&&!st._rotTentou){st._rotTentou=1;rotacao()}}
function enter(tab){
 if(tab)st.tab=tab;
 st._rotTentou=0;
 if(tab!=='ativo'&&st._ultimaEntrada!==tab&&!st._abrindo)st.tk='';
 st._ultimaEntrada=tab;
 st._abrindo=0;
 if(tab==='teses'&&!st.tk)void carregarUS(false);
 if(typeof carregarCvmReleases==='function')void carregarCvmReleases(false);
 if(typeof carregarConsensoBtc==='function')void carregarConsensoBtc(false);
 carregar().then(render);
 // Na entrada, reaproveita o limitador da ponte; evento atualiza a tela sem polling.
 if(typeof cqPonte==='function'&&typeof SESS!=='undefined'&&SESS?.uid)
  Promise.resolve().then(()=>cqPonte()).then(render).catch(()=>{});
 render();
}
// Preserva o foco, a digitação e evita piscar logos/DOM durante rajadas de cotações.
let profitRenderPendente=false,profitRenderUlt=0,profitRenderTimer=null;
function renderProfit(){
 if(!d.getElementById('ap-root')||d.hidden){profitRenderPendente=false;return}
 if(d.activeElement?.matches?.('#ap-root input, #ap-root textarea, #ap-root select, #ap-root [contenteditable="true"]')){profitRenderPendente=true;return}
 // v1454: nas Carteiras os preços seguem a cotação no lugar (preço único); não remonta a tela a cada tique.
 if(st.tab==='teses'&&!st.tk&&w.DiarioPreco){profitRenderPendente=false;w.DiarioPreco.pintar(d.getElementById('ap-root'));return}
 const intervalo=st.tab==='teses'?15000:4000;
 const agora=Date.now(),falta=intervalo-(agora-profitRenderUlt);
 if(falta>0){
  if(!profitRenderTimer)profitRenderTimer=setTimeout(()=>{profitRenderTimer=null;renderProfit();},falta);
  return;
 }
 profitRenderUlt=agora;profitRenderPendente=false;render('cotacao');
}
d.addEventListener('diario:profit-cotacoes',renderProfit);
d.addEventListener('focusout',()=>{if(profitRenderPendente)requestAnimationFrame(renderProfit)});
function abrir(tk){st.tk=String(tk||'').toUpperCase();st.sub='visao';st._abrindo=1}
const salvaF=()=>ls.set(K_FILT,{...st.f,q:'',page:0});

d.addEventListener('click',async ev=>{const t=ev.target.closest?.('[data-gs-selo],[data-ap-q],[data-ap-qx],[data-ap-guia],.ap-qbox,[data-ap-voltar],[data-ap-voltar-topo],[data-ap-lupa],[data-ap-origem],[data-ap-ativo],[data-ap-sort],[data-ap-rksort],[data-ap-ussort],[data-ap-bt19-sum],[data-ap-bt19-load],[data-ap-preset],[data-ap-limpar],[data-ap-page],[data-ap-uspage],[data-ap-csv],[data-ap-rot],[data-ap-rporte],[data-ap-setor],[data-ap-sub],[data-ap-per],[data-ap-ibov],[data-ap-justo],[data-ap-colmode],[data-ap-novatese],[data-ap-dcf-tese],[data-ap-cobpdf],[data-ap-rel-save],[data-ap-rel-ia],[data-ap-rel-tom],[data-ap-rel-del],[data-ap-gui-add],[data-ap-gui-st],[data-ap-gui-del],[data-ap-tsalvar],[data-ap-tcancel],[data-ap-tedit],[data-ap-tdel],[data-ap-ia],[data-ap-cetico],[data-ap-recarregar],[data-ap-profit-refresh],[data-ap-faltam],[data-ap-serie],[data-ap-ranktipo],[data-ap-fiirf],[data-ap-fiipreset],[data-ap-fiitipo],[data-ap-fiisel],[data-ap-fiiabrir],[data-ap-fii-conselho],[data-ap-fiitese],[data-ap-etf-conselho],[data-ap-etfmkt],[data-ap-etfrf],[data-ap-aladd],[data-ap-aldel],[data-ap-usrf],[data-ap-uspreset],[data-ap-usabrir],[data-ap-us-conselho],[data-scr-zoom],[data-scr-pan],[data-scr-reset],[data-scr-point],[data-scr-analyze],.ap-scatter-wrap > summary');
 /* v1533: a ajuda ("?") abre fora do #ap-root, em #ap-qportal no body; sem isto Fechar, o fundo e "Ver todos os termos" não respondiam ao toque. */
 if(!t||!(t.closest('#ap-root')||t.closest('#ap-qportal')))return;const ds=t.dataset;
 if('gsSelo' in ds){st.tk=ds.gsSelo;st.sub='setor';st.showJusto=false;w.DiarioBarraContexto?.definirFoco?.(st.tk);if(w.DiarioAnalises?.refresh)w.DiarioAnalises.refresh();else render();d.getElementById('ap-root')?.scrollIntoView({block:'start'});return;}
 if('apRelSave' in ds){
  const tk=ds.apRelSave,tri=(d.getElementById('ap-rel-tri')?.value||'').trim().toUpperCase()||new Date().toISOString().slice(0,7);
  const txt=(d.getElementById('ap-rel-txt')?.value||'').trim();
  if(txt.length<20){d.getElementById('ap-rel-txt')?.focus();return;}
  const g=getGestao(tk),tom=analisarTomTexto(txt);
  g.calls=[{id:Date.now().toString(36),tri,em:new Date().toISOString(),tom,trecho:txt.slice(0,280),texto:txt.slice(0,4500)},...g.calls].slice(0,8);
  setGestao(tk,g);render();return;
 }
 if('apRelIa' in ds){
  const tk=ds.apRelIa,tri=(d.getElementById('ap-rel-tri')?.value||'').trim().toUpperCase()||'trimestre atual';
  const raw=(d.getElementById('ap-rel-txt')?.value||'').trim()||getGestao(tk).calls[0]?.texto||'';
  if(!raw){d.getElementById('ap-rel-txt')?.focus();return;}
  const prompt='Atue como analista sênior CNPI de Equity Research (padrão BTG). Resuma este release/call de '+tk+' ('+tri+') em 5 blocos curtos e diretos: 1) Destaques operacionais; 2) Recorrente vs. Não-recorrente; 3) Caixa, Dívida e Margens; 4) Promessas/Guidances feitos pela gestão; 5) Red flags ou sinais de cautela escondidos no texto.\n\nTEXTO:\n'+raw.slice(0,3800);
  w.TraderChat?.open?.();if(typeof ecoPergunta==='function')void ecoPergunta(prompt,{pergunta:prompt});return;
 }
 if('apRelTom' in ds){
  const tk=ds.apRelTom,g=getGestao(tk);
  if(g.calls.length<2)return;
  const c0=g.calls[0],c1=g.calls[1];
  const prompt='Atue como analista sênior de Equity Research. Compare a MUDANÇA DE TOM DA GESTÃO de '+tk+' entre o call anterior ('+c1.tri+', tom '+c1.tom.score+'/100) e o call mais recente ('+c0.tri+', tom '+c0.tom.score+'/100). Aponte: 1) Onde o discurso ficou mais confiante; 2) Onde ficou mais defensivo ou vago; 3) Promessas antigas que sumiram do discurso; 4) Veredito: melhora ou piora qualitativa?\n\nCALL ANTERIOR ('+c1.tri+'):\n'+(c1.texto||c1.trecho).slice(0,1800)+'\n\nCALL ATUAL ('+c0.tri+'):\n'+(c0.texto||c0.trecho).slice(0,1800);
  w.TraderChat?.open?.();if(typeof ecoPergunta==='function')void ecoPergunta(prompt,{pergunta:prompt});return;
 }
 if('apRelDel' in ds){
  const [tk,id]=String(ds.apRelDel||'').split('|');const g=getGestao(tk);
  g.calls=g.calls.filter(x=>x.id!==id);setGestao(tk,g);render();return;
 }
 if('apGuiAdd' in ds){
  const tk=ds.apGuiAdd,tri=(d.getElementById('ap-gui-tri')?.value||'').trim()||'2026';
  const txt=(d.getElementById('ap-gui-txt')?.value||'').trim();
  if(!txt){d.getElementById('ap-gui-txt')?.focus();return;}
  const g=getGestao(tk);g.guidances=[{id:Date.now().toString(36),tri,texto:txt,st:'andamento',em:new Date().toISOString()},...g.guidances].slice(0,20);
  setGestao(tk,g);render();return;
 }
 if('apGuiSt' in ds){
  const [tk,id]=String(ds.apGuiSt||'').split('|'),ord=['andamento','entregou','parcial','furou'];
  const g=getGestao(tk);g.guidances=g.guidances.map(x=>x.id===id?{...x,st:ord[(ord.indexOf(x.st)+1)%ord.length]}:x);
  setGestao(tk,g);render();return;
 }
 if('apGuiDel' in ds){
  const [tk,id]=String(ds.apGuiDel||'').split('|');const g=getGestao(tk);
  g.guidances=g.guidances.filter(x=>x.id!==id);setGestao(tk,g);render();return;
 }
 if(t.matches?.('.ap-scatter-wrap > summary')){st.radChartOpen=!t.parentElement?.open;return;}
 if('scrZoom' in ds){st.radChartOpen=true;st.radZoom=ds.scrZoom==='in'?Math.min(6,(st.radZoom||1)*1.5):Math.max(1,(st.radZoom||1)/1.5);render();return;}
 if('scrPan' in ds){st.radChartOpen=true;st.radPanX=(st.radPanX||0)+(ds.scrPan==='right'?0.25:-0.25);render();return;}
 if('scrReset' in ds){st.radChartOpen=true;st.radZoom=1;st.radPanX=0;st.radFocus='';render();return;}
 if('scrPoint' in ds){st.radChartOpen=true;st.radFocus=ds.scrPoint;render();return;}
 if('scrAnalyze' in ds){const tk=String(ds.scrAnalyze||'').toUpperCase();if(tk){st.tk=tk;st.sub='visao';st.showJusto=false;w.DiarioBarraContexto?.definirFoco?.(tk);render();d.getElementById('ap-root')?.scrollIntoView({block:'start'});}return;}
 if('apUsrf' in ds){carregarUS(true);render();return;}
 if('apUssort' in ds){st.usF=st.usF||{q:'',preset:'',sort:'score',page:0};st.usF.sort=ds.apUssort||'score';st.usF.page=0;render();return;}
 if('apRksort' in ds){const k=ds.apRksort||'nota';st.f.sort=k;st.f.dir=['cons','plroe','rkMag','rkGeral'].includes(k)?1:-1;st.f.page=0;salvaF();render();return;}
 if('apBt19Sum' in ds||'apBt19Load' in ds){if(!BT19.done&&!BT19.busy)bt19Carregar();if('apBt19Load' in ds)render();return;}
 if('apUspreset' in ds){st.usF=st.usF||{q:'',preset:'',sort:'score',page:0};st.usF.preset=st.usF.preset===ds.apUspreset?'':ds.apUspreset;st.usF.page=0;render();return;}
 if('apUspage' in ds){st.usF=st.usF||{q:'',preset:'',page:0};st.usF.page=Math.max(0,(Number(st.usF.page)||0)+Number(ds.apUspage));render();d.getElementById('ap-root')?.scrollIntoView({block:'start'});return;}
 if('apUsabrir' in ds){const tk=String(ds.apUsabrir||'').toUpperCase();if(tk){st.tk=tk;st.sub='visao';st.showJusto=false;w.DiarioBarraContexto?.definirFoco?.(tk);if(w.DiarioAnalises?.refresh)w.DiarioAnalises.refresh();else render();d.getElementById('ap-root')?.scrollIntoView({block:'start'});}return;}
 if('apUsConselho' in ds){const tk=String(ds.apUsConselho||'').toUpperCase();w.DiarioAnalises?.command?.('ANALISE '+tk,'munger');d.querySelector('[data-an-sub="pesquisa"]')?.click();return;}
 if('apEtfmkt' in ds){st.etfMkt=ds.apEtfmkt;render();return;}
 if('apEtfrf' in ds){carregarEtfs(true);render();return;}
 if('apAladd' in ds){
  const tk=String(d.getElementById('ap-al-tk')?.value||'').trim().toUpperCase();
  const tipo=d.getElementById('ap-al-tipo')?.value==='pvp'?'pvp':'preco';
  const op=d.getElementById('ap-al-op')?.value==='>='?'>=':'<=';
  const alvo=Number(d.getElementById('ap-al-val')?.value);
  if(tk.length>=4&&alvo>0){
   let als=[];try{als=JSON.parse(localStorage.getItem('dt-alertas-v924')||'[]')||[]}catch{}
   als.unshift({id:Date.now().toString(36),tk,tipo,op,alvo});
   try{localStorage.setItem('dt-alertas-v924',JSON.stringify(als.slice(0,30)))}catch{}
   render();
  }
  return;
 }
 if('apAldel' in ds){
  let als=[];try{als=JSON.parse(localStorage.getItem('dt-alertas-v924')||'[]')||[]}catch{}
  try{localStorage.setItem('dt-alertas-v924',JSON.stringify(als.filter(x=>x.id!==ds.apAldel)))}catch{}
  render();return;
 }
 if('apEtfConselho' in ds){
  const e=ETFS_B3.find(x=>x.tk===ds.apEtfConselho);
  const pr='@dalio Avalie o ETF '+ds.apEtfConselho+(e?' ('+e.nome+' · '+e.cat+' · taxa '+e.tx+' · quadrante '+e.quad+')':'')+' combinando Dalio (papel no ciclo All Weather, câmbio e juros) e Markowitz (diversificação na carteira). Sem recomendação.';
  if(typeof w.DiarioConselhoIA==='function')w.DiarioConselhoIA('dalio','ETF · '+ds.apEtfConselho,pr);
  else{w.TraderChat?.open?.();if(typeof ecoPergunta==='function')void ecoPergunta(pr,{pergunta:'✦ ETF · '+ds.apEtfConselho});}
  return;
 }
 if('apQ' in ds){ev.preventDefault();ev.stopPropagation();st.q=ds.apQ;render();return}
 if('apGuia' in ds){st.q='';d.querySelector('[data-an-sub="guia"]')?.click();return}
 if('apQx' in ds||t.classList?.contains('ap-qbox')){if(ev.target.closest('.ap-qcard')&&!('apQx' in ds))return;st.q='';render();return}
 if('apIa' in ds){w.DiarioAnalises?.command?.('ANALISE '+ds.apIa,ds.apMembro||'graham');d.querySelector('[data-an-sub="pesquisa"]')?.click();return}
 if('apRanktipo' in ds){st.rankTipo=ds.apRanktipo;if(st.rankTipo==='fiis')carregarFiis(false);if(st.rankTipo==='us')carregarUS(false);if(st.rankTipo==='etfs')carregarEtfs(false);render();return}
 if('apFiirf' in ds){carregarFiis(true);return}
 if('apFiipreset' in ds){st.fiiF.preset=ds.apFiipreset;render();return}
 if('apFiitipo' in ds){st.fiiF.tipo=ds.apFiitipo;render();return}
 if('apFiisel' in ds){const tk=String(ds.apFiisel||'').toUpperCase();st.fiiSel=tk;if(tk){st.tk=tk;st.sub='visao';st.showJusto=false;w.DiarioBarraContexto?.definirFoco?.(tk);}render();if(tk)d.getElementById('ap-root')?.scrollIntoView({block:'start'});return}
 if('apFiiabrir' in ds){const tk=String(ds.apFiiabrir||'').toUpperCase();st.rankTipo='fiis';st.fiiSel=tk;st.tk=tk;st.sub='visao';st.showJusto=false;st.tab='rankpro';if(w.DiarioAnalises?.refresh){w.DiarioAnalises.refresh();d.getElementById('ap-root')?.scrollIntoView({block:'start'});return;}d.querySelector('[data-an-sub="rankpro"]:not(.selected)')?.click();if(!st.fiis?.rows?.length)carregarFiis(false);render();d.getElementById('ap-root')?.scrollIntoView({block:'start'});return}
 if('apFiiConselho' in ds){
  const fii=st.fiis?.rows?.find(x=>x.ticker===ds.apFiiConselho);
  const ctx=fii?(fii.ticker+' ('+fii.tipo+' · '+fii.segmento+') — Cotação '+brl(fii.cotacao)+', P/VP '+fmt(fii.p_vp,2)+', DY 12m '+pct(fii.dy)+', Spread NTN-B '+sinal(fii.spread_ntnb,2)+', Vacância '+(fii.vacancia!=null?fmt(fii.vacancia,1)+'%':'—')+', Liquidez '+cmp(fii.liquidez)+', Nota FII '+fii.score+'/100'+(fii.alertas?.length?' · Alertas: '+fii.alertas.join('; '):'')):ds.apFiiConselho;
  const prompt='@graham Faça uma avaliação objetiva de FII combinando Graham (P/VP, margem de segurança e spread vs NTN-B) e Munger (qualidade de gestão, vacância, concentração e risco de yield trap) para:\n'+ctx;
  w.DiarioConselhoIA('fiis', 'Parecer Graham + Munger', prompt);
  return;
 }
 if('apCetico' in ds){
  const tk=String(ds.apCetico||'').toUpperCase(),tipo=ds.apCeticoTipo||'acao',idT=ds.apCeticoId||'';
  const tese=idT?teses().find(x=>String(x.id)===String(idT)):teses().find(x=>x.tk===tk&&x.status==='ativa');
  const fii=st.fiis?.rows?.find(x=>x.ticker===tk),r=st.rows?.map?.get(tk);
  const partes=[];
  if(fii)partes.push('FII '+fii.ticker+' ('+fii.tipo+' · '+fii.segmento+') — Cotação '+brl(fii.cotacao)+', P/VP '+fmt(fii.p_vp,2)+', DY 12m '+pct(fii.dy)+', Spread NTN-B '+sinal(fii.spread_ntnb,2)+', Vacância '+(fii.vacancia!=null?fmt(fii.vacancia,1)+'%':'—')+', Liquidez '+cmp(fii.liquidez)+', Score '+fii.score+'/100'+(fii.alertas?.length?' · Alertas: '+fii.alertas.join('; '):''));
  else if(r)partes.push('Ação '+r.ticker+' ('+r.empresa+' · '+setorRow(r)+') — Cotação '+brl(r.preco)+', Justo médio '+brl(r.justo)+', '+(w.DiarioCatalogo?.pares(r)||[]).map(x=>x.join(' ')).join(', ')+', Momentum 12m '+sinal(r.momentum)+', RSI '+fmt(r.rsi,0)+', Nota do app '+nt(r.nota)+' de 100 ('+(r.pilares||[]).filter(p=>p.score!=null).map(p=>p.name+' '+Math.round(p.score)).join(', ')+')');
  else partes.push('Ativo '+tk+' (sem indicadores carregados no screener).');
  if(tese)partes.push('Tese escrita do usuário ('+tese.status+'): entrada '+brl(N(tese.entrada))+', alvo '+brl(N(tese.alvo))+', invalidação '+brl(N(tese.stop))+', horizonte '+(tese.horizonte||'—')+'. Argumento: '+(tese.texto||'—')+'. Critérios: '+(tese.criterios||'—')+'. Riscos anotados: '+(tese.riscos||'—')+'.');
  const prompt='Ataque esta tese como Charlie Munger no modo crítico/inversão ('+tipo+'). Nunca concorde por educação; cobre prova para cada ponto e aponte o que pode dar errado com base nestes dados:\n'+partes.join('\n');
  if(typeof w.DiarioConselhoIA==='function')w.DiarioConselhoIA('munger','Munger (Crítico) · '+tk,prompt);
  return;
 }
 if('apFiitese' in ds){
  const fii=st.fiis?.rows?.find(x=>x.ticker===ds.apFiitese);
  const ex=teses().find(x=>x.tk===ds.apFiitese&&x.status==='ativa');
  st.teseEdit=ex?{...ex}:{tk:ds.apFiitese,entrada:fii?.cotacao?Math.round(fii.cotacao*100)/100:'',alvo:fii?.cotacao&&fii?.p_vp>0?Math.round((fii.cotacao/fii.p_vp)*100)/100:'',status:'ativa',texto:fii?('FII '+fii.tipo+' ('+fii.segmento+') · P/VP '+fmt(fii.p_vp,2)+' · DY '+pct(fii.dy)):''};
  st.tk='';st.tab='teses';d.querySelector('[data-an-sub="teses"]:not(.selected)')?.click();render();return;
 }
 if('apProfitRefresh' in ds){
  await Promise.allSettled([
   typeof cqPonte==='function'?cqPonte(true):Promise.resolve(),
   carregar(true),
   precosPublicos1651(true)
  ]);
  render();return;
 }
 if('apRecarregar' in ds){carregar(true);return}
 if('apSerie' in ds){carregaSerie(ds.apSerie,true);return}
 if('apFaltam' in ds){const R=st.X?.retornos||{},P=pf(),l=st.rows.rows.filter(r=>!R[r.ticker]&&!P[r.ticker]).map(r=>r.ticker);if(!l.length){t.textContent='Nenhum ticker sem cotação';return}
  try{await navigator.clipboard.writeText(l.join('\n'));t.textContent=l.length+' tickers copiados'}
  catch{w.prompt('Copie os tickers sem cotação:',l.join('\n'))}return}
 if('apLupa' in ds){try{w.DiarioBuscaGlobal?.abrir?.()}catch{}return}
 if('apVoltarTopo' in ds){
  const o=st.origem;st.origem='';st.tk='';faSoltar();try{w.DiarioCommoditiesFicha?.soltar?.()}catch{}
  if(o){try{w.DiarioRotas?.navigate?.(o)}catch{}return}
  if(w.DiarioAnalises?.refresh){w.DiarioAnalises.refresh();return}
 }
 if('apOrigem' in ds){const o=st.origem;st.origem='';st.tk='';faSoltar();try{w.DiarioCommoditiesFicha?.soltar?.()}catch{}try{w.DiarioRotas?.navigate?.(o)}catch{}return}
 if('apVoltar' in ds){st.tk='';st.origem='';faSoltar();try{w.DiarioCommoditiesFicha?.soltar?.()}catch{}if(w.DiarioAnalises?.refresh){w.DiarioAnalises.refresh();return}}
 else if('apAtivo' in ds&&!ev.target.closest('button[data-ap-tedit],button[data-ap-tdel]')){st.tk=ds.apAtivo;st.sub='visao';st.showJusto=false;w.DiarioBarraContexto?.definirFoco?.(ds.apAtivo);if(w.DiarioAnalises?.refresh){w.DiarioAnalises.refresh();d.getElementById('ap-root')?.scrollIntoView({block:'start'});return}d.getElementById('ap-root')?.scrollIntoView({block:'start'})}
 else if('apSort' in ds){const k=ds.apSort;if(st.f.sort===k)st.f.dir*=-1;else{st.f.sort=k;st.f.dir=['ticker','setor','porte','pl','pvp','ev_ebitda','div_liq_ebitda','cons','plroe','rkMag','rkGeral'].includes(k)?1:-1}salvaF()}
 else if('apPreset' in ds){st.f.preset=st.f.preset===ds.apPreset?'':ds.apPreset;st.f.page=0;salvaF()}
 else if('apLimpar' in ds){ev.preventDefault();Object.assign(st.f,{q:'',preset:'',setor:'',porte:'',nota:0,liq:0,cust:'',abaixo:'',page:0});salvaF()}
 else if('apPage' in ds)st.f.page+=Number(ds.apPage);
 else if('apCsv' in ds){csv();return}
 else if('apRot' in ds){rotacao();return}
 else if('apRporte' in ds)st.radarPorte=ds.apRporte;
 else if('apSetor' in ds)st.radarSetor=st.radarSetor===ds.apSetor?'':ds.apSetor;
 else if('apSub' in ds)st.sub=ds.apSub;else if('apPer' in ds)st.per=ds.apPer;else if('apIbov' in ds)st.ibov=!st.ibov;
 else if('apJusto' in ds)st.showJusto=!st.showJusto;
 else if('apColmode' in ds){st.colMode=ds.apColmode;ls.set(K_MODE,st.colMode)}
 else if('apNovatese' in ds){const ex=teses().find(x=>x.tk===ds.apNovatese&&x.status==='ativa'),r=st.rows?.map.get(ds.apNovatese);st.teseEdit=ex?{...ex}:{tk:ds.apNovatese,entrada:r?.preco?Math.round(r.preco*100)/100:'',alvo:r?.justo?Math.round(r.justo*100)/100:'',status:'ativa'};st.tk='';st.tab='teses';d.querySelector('[data-an-sub="teses"]:not(.selected)')?.click()}
 else if('apCobpdf' in ds){
  const tk=String(ds.apCobpdf||'').toUpperCase(),r=st.rows?.map.get(tk);
  if(!r||!w.DiarioHistoricoPDF?.cobertura)return;
  const ticket=w.DiarioPDFiOS?.prepare?.(),lbl=t.textContent;
  t.disabled=true;t.textContent='Gerando PDF…';
  try{
   try{await w.DiarioFichasCompletas?.carregar?.('br')}catch{}
   const BO=baseOficial1754(r),{acoes}=BO,fcfBaseMi=BO.fcfMi;
   const acoesMi=acoes?acoes/1e6:null,wacc=r.porte==='Large'?13.0:r.porte==='Mid'?14.0:15.0;
   const isCicl=r.setorPerfil?.id==='commodities_ciclicas'||/miner|petr[oó]|sider|papel|celul/i.test(String(r.setor||'')+' '+String(r.segmento||''));
   const g1=isCicl?4:r.roic>=18?9:6.5,gp=4;
   const dlEstMi=(r.cap&&r.div_liq_ebitda!=null&&r.ev_ebitda>0&&r.div_liq_ebitda!==r.ev_ebitda)?((r.cap*r.div_liq_ebitda)/(r.ev_ebitda-r.div_liq_ebitda))/1e6:0;
   const dl=BO.dlMi!=null?BO.dlMi:Number.isFinite(dlEstMi)&&Math.abs(dlEstMi)<(r.cap?r.cap/1e6*3:1e9)?Math.round(dlEstMi):0;
   const base=dcfValor(fcfBaseMi,g1,wacc,gp,dl,acoesMi),bear=dcfValor(fcfBaseMi,g1-2,wacc+1.5,3.5,dl,acoesMi),bull=dcfValor(fcfBaseMi,g1+2,Math.max(5,wacc-1.5),4.5,dl,acoesMi);
   const ws=[wacc-2,wacc-1,wacc,wacc+1,wacc+2].filter(x=>x>gp+0.25),gs=[gp-1,gp-0.5,gp,gp+0.5,gp+1];
   const mat=base?ws.map(wRow=>({w:wRow,cells:gs.map(gCol=>{const v=dcfValor(fcfBaseMi,g1,wRow,gCol,dl,acoesMi);return {v,u:v&&r.preco?(v/r.preco-1)*100:null,mid:Math.abs(wRow-wacc)<0.01&&Math.abs(gCol-gp)<0.01}})})):[];
   const teseAt=teses().find(x=>x.tk===tk&&x.status==='ativa')||null;
   // v1429: o preço de referência do PDF é o mesmo preço justo dos Rankings; o DCF fica como cenário à parte.
   const alvo=N(teseAt?.alvo)||r.justo||base;
   const alvoFonte=N(teseAt?.alvo)?'Alvo da tese':r.justo?'Preço justo':'DCF base';
   const upside=alvo&&r.preco?(alvo/r.preco-1)*100:null;
   const rating=teseAt?.rating||(upside==null?'NEUTRO':upside>=15?'COMPRA':upside<=-10?'CAUTELA / VENDA':'NEUTRO');
   const pares=(st.rows.porSetor[r.setor]||[]).filter(p=>p.ticker!==tk).sort((a,b)=>(b.cap||0)-(a.cap||0)).slice(0,5);
   const medC=k=>median(pares.map(p=>k==='pl'&&!(p.pl>0)?null:p[k]));
   const comps=[{ticker:r.ticker,preco:r.preco,pl:r.pl,pvp:r.pvp,ev_ebitda:r.ev_ebitda,roe:r.roe,dy:r.dy,dl_eb:r.div_liq_ebitda,self:true},
    ...pares.map(p=>({ticker:p.ticker,preco:p.preco,pl:p.pl,pvp:p.pvp,ev_ebitda:p.ev_ebitda,roe:p.roe,dy:p.dy,dl_eb:p.div_liq_ebitda})),
    ...(pares.length?[{ticker:'Mediana pares',preco:null,pl:medC('pl'),pvp:medC('pvp'),ev_ebitda:medC('ev_ebitda'),roe:medC('roe'),dy:medC('dy'),dl_eb:medC('div_liq_ebitda'),med:true}]:[])];
   const ey=r.pl>0?100/r.pl:null,convCaixa=r.fcf_yield!=null&&ey>0?(r.fcf_yield/ey)*100:null,spreadRoic=r.roic!=null?r.roic-wacc:null;
   const qualMsg=convCaixa==null?'Validar FCO no ITR da CVM.':convCaixa>=70?'Lucro bem convertido em caixa livre (baixo risco contábil).':convCaixa>=40?'Conversão moderada — checar Capex/capital de giro.':'ALERTA: FCF muito abaixo do lucro contábil — checar não-recorrentes.';
   const fmtBiPdf=v=>v==null||!Number.isFinite(+v)?'—':(Math.abs(v)>=1e9?(v/1e9).toFixed(1).replace('.',',')+' bi':(v/1e6).toFixed(0)+' mi');
   const empFC=w.DiarioFichasCompletas?.empresaBr?.(tk)||null;
   const empTri=empFC?.tri||[];
   const triPdf=Array.isArray(empTri)?empTri.slice(0,8).map(q=>({
    lbl:/^\d{4}-\d{2}/.test(q.t||'')?Math.ceil(+q.t.slice(5,7)/3)+'T'+q.t.slice(2,4):String(q.t||''),
    rec:q.rec!=null?'R$ '+fmtBiPdf(q.rec):'—',
    ebit:q.ebit!=null?'R$ '+fmtBiPdf(q.ebit):'—',
    mgEbit:q.rec>0&&q.ebit!=null?((q.ebit/q.rec)*100).toFixed(1).replace('.',',')+'%':'—',
    luc:q.luc!=null?'R$ '+fmtBiPdf(q.luc):'—',
    mgLuc:q.rec>0&&q.luc!=null?((q.luc/q.rec)*100).toFixed(1).replace('.',',')+'%':'—',
    dl:q.div!=null?'R$ '+fmtBiPdf(q.div-(q.cx||0)):'—'
   })):[];
   const provRaw=w.DiarioFichasCompletas?.proventosBr?.(tk)||empFC?.prov||[];
   const provPdf=Array.isArray(provRaw)?provRaw.slice(0,10).map(p=>({
    tipo:String(p.tipo||'DIV').toUpperCase(),
    com:String(p.com||p.ap||'—').slice(0,10),
    pag:String(p.pag||p.dp||'—').slice(0,10),
    val:Number.isFinite(+p.v)?'R$ '+Number(p.v).toFixed(4).replace('.',','):'—'
   })):[];
   const evPdf=Array.isArray(empFC?.ev)?empFC.ev.slice(0,8).map(e=>({
    dt:String(e.d||e.dt||'—').slice(0,10),
    tp:String(e.tipo||'Evento'),
    ass:String(e.txt||e.cat||'').slice(0,110)
   })).filter(e=>e.ass||e.tp):[];
   const insBr=(!w.DiarioInsidersCache?.porTicker?.[tk]&&Array.isArray(empFC?.ins)&&empFC.ins.length)?empFC.ins.slice(0,6).map(i=>({
    mes:String(i.m||'—').slice(0,7),cargo:'Administração e controlador',val:Math.abs((i.c||0)-(i.v||0)),op:(i.c||0)>=(i.v||0)?'compra':'venda'
   })):null;
   const indPdf=[
    ['Valor de Mercado',r.cap!=null?'R$ '+fmtBiPdf(r.cap):null],
    ['Margem de Segurança',r.justo&&r.preco?w.DiarioScreenersInteligencia.calcMargemSeguranca(r.justo,r.preco).toFixed(1).replace('.',',')+'%':null],
    ['Preço Justo ('+(r.valDin?.metodoLabel||'Padrão')+')',r.justo!=null?brl(r.justo):null],
    ...(w.DiarioCatalogo?.pares(r)||[]),['Nota do app',r.nota!=null?nt(r.nota)+' de 100':null],
    ['Segmento',empFC?.seg||r.segmento||null],
    ['CNPJ',empFC?.cnpj||r.cnpj||null]
   ].filter(([,v])=>v!=null&&v!=='');
   const posAt=(()=>{try{const p=(w.pfCalc?.().pos||[]).find(x=>String(x.tk||'').toUpperCase().replace(/\.SA$/,'')===tk);if(!p)return null;const ret=p.pm>0&&r.preco?((r.preco/p.pm-1)*100):null;return {qtd:p.qtd,pm:p.pm,retPct:ret};}catch{return null}})();
   const opsPdf=(()=>{try{return (typeof S!=='undefined'&&Array.isArray(S.trades)?S.trades:[]).filter(tr=>String(tr.ativo||'').toUpperCase().replace(/\.SA$/,'')===tk).slice(0,10).map(tr=>{let res='—';try{const c=typeof calc==='function'?calc(tr):null;if(c?.res!=null)res=(c.res>=0?'+':'')+'R$ '+Math.abs(c.res).toFixed(2).replace('.',',');}catch{}return {dt:String(tr.dtx||tr.dt||'').slice(0,10),lado:String(tr.lado||tr.tp||'—').toUpperCase(),qtd:String(tr.qtd||'—'),ent:tr.ent!=null?String(tr.ent).replace('.',','):'—',sai:tr.sai!=null?String(tr.sai).replace('.',','):'—',res,est:String(tr.est||'—')};});}catch{return []}})();
   const tecItems=[];
   try{
    d.querySelectorAll('#ap-root .fe1593-kpis > div').forEach(el=>{
     const k=el.querySelector('span')?.textContent?.trim();
     const v=el.querySelector('b')?.textContent?.trim();
     if(k&&v&&v!=='—'&&tecItems.length<12)tecItems.push([k,v]);
    });
   }catch{}
   if(!tecItems.length){
    if(r.tendencia||r.estado_tecnico)tecItems.push(['Tendência / Estado',String(r.tendencia||r.estado_tecnico)]);
    const ms=[r.mm20?'MM20 '+fmt(r.mm20):'',r.mm50?'MM50 '+fmt(r.mm50):'',r.mm200?'MM200 '+fmt(r.mm200):''].filter(Boolean).join(' · ');
    if(ms)tecItems.push(['Médias (20/50/200)',ms]);
    const osc=[r.rsi!=null?'RSI '+fmt(r.rsi,0):'',r.atr!=null?'ATR '+fmt(r.atr):''].filter(Boolean).join(' · ');
    if(osc)tecItems.push(['RSI (14) · ATR (14)',osc]);
    const niv=[r.suporte?'Sup '+fmt(r.suporte):'',r.resistencia?'Res '+fmt(r.resistencia):''].filter(Boolean).join(' / ');
    if(niv)tecItems.push(['Suporte / Resistência',niv]);
   }
   await w.DiarioHistoricoPDF.cobertura({
    ticker:tk,empresa:r.empresa,setor:r.setor,porte:r.porte,preco:r.preco,pl:r.pl,pvp:r.pvp,ev_ebitda:r.ev_ebitda,roe:r.roe,dy:r.dy,dl_eb:r.div_liq_ebitda,
    rating,alvo,alvoFonte,justo:r.justo,metodoJusto:r.valDin?.metodoLabel||null,upside,dcf:base?{base,bear,bull,ws,gs,mat}:null,comps,ey,fcf_yield:r.fcf_yield,convCaixa,spreadRoic,qualMsg,
    ins:w.DiarioInsidersCache?.porTicker?.[tk]||null,insBr,tese:teseAt,
    indicadores:indPdf,tri:triPdf,proventos:provPdf,eventos:evPdf,tecItems,pos:posAt,ops:opsPdf
   },ticket);
  }catch(err){ticket?.close?.();console.warn('PDF Cobertura:',err)}
  finally{t.disabled=false;t.textContent=lbl}
  return;
 }
 else if('apDcfTese' in ds){const card=t.closest('[data-calc="dcf"]'),tk=ds.apDcfTese,r=st.rows?.map.get(tk),ex=teses().find(x=>x.tk===tk&&x.status==='ativa');const alvo=N(card?.dataset?.dcfBase)||r?.justo,bear=N(card?.dataset?.dcfBear),bull=N(card?.dataset?.dcfBull);const up=alvo&&r?.preco?(alvo/r.preco-1)*100:null,rat=up!=null?(up>=15?'COMPRA':up<=-10?'VENDA':'NEUTRO'):'COMPRA';st.teseEdit=ex?{...ex,rating:rat,alvo:alvo?Math.round(alvo*100)/100:ex.alvo,bear:bear?Math.round(bear*100)/100:ex.bear,bull:bull?Math.round(bull*100)/100:ex.bull,stop:bear?Math.round(bear*100)/100:ex.stop}:{tk,rating:rat,entrada:r?.preco?Math.round(r.preco*100)/100:'',alvo:alvo?Math.round(alvo*100)/100:'',bear:bear?Math.round(bear*100)/100:'',bull:bull?Math.round(bull*100)/100:'',stop:bear?Math.round(bear*100)/100:'',horizonte:'12 meses',status:'ativa',texto:'Valuation DCF 5 anos (cenário Base).'};st.tk='';st.tab='teses';d.querySelector('[data-an-sub="teses"]:not(.selected)')?.click()}
 else if('apTedit' in ds)st.teseEdit={...teses().find(x=>x.id===ds.apTedit)};
 else if('apTcancel' in ds)st.teseEdit=null;
 else if('apTdel' in ds){if(st.excluir===ds.apTdel){ls.set(K_TESES,teses().filter(x=>x.id!==ds.apTdel));st.excluir=''}else st.excluir=ds.apTdel}
 else if('apTsalvar' in ds){const f=st.teseEdit,tk=String(f.tk||'').trim().toUpperCase();if(!tk){d.querySelector('[data-ap-tf="tk"]')?.focus();return}
  const r=st.rows?.map.get(tk),av=avaliarAtivo(tk),agora=new Date().toISOString();
  const t={...f,tk,id:f.id||Date.now().toString(36),rating:f.rating||'COMPRA',entrada:N(f.entrada),alvo:N(f.alvo),bear:N(f.bear),bull:N(f.bull),stop:N(f.stop),criada:f.criada||agora,precoRef:N(f.precoRef)||r?.preco||N(f.entrada),conselho:f.conselho||(av?{g:av.graham.veredito,l:av.livermore.veredito,m:av.munger.veredito}:null),atualizada:agora},l=teses().filter(x=>x.id!==t.id);l.push(t);ls.set(K_TESES,l);st.teseEdit=null}
 render()});
d.addEventListener('click',ev=>{const b=ev.target.closest?.('[data-ap-abrir]');if(b)abrir(b.dataset.apAbrir)},true);
d.addEventListener('input',ev=>{const t=ev.target;if(!t.closest?.('#ap-root'))return;
 if(t.dataset.apCalc!=null){calcRun(t.closest('.ap-calcs'));return}
 if(t.dataset.apTf){st.teseEdit[t.dataset.apTf]=t.value;return}
 if(t.dataset.apUsq!=null){st.usF=st.usF||{q:'',preset:'',page:0};st.usF.q=t.value;st.usF.page=0;clearTimeout(st._uq);st._uq=setTimeout(()=>{const p=t.selectionStart;render('filtro');const i=d.querySelector('#ap-root [data-ap-usq]');if(i&&d.activeElement!==i){i.focus();i.setSelectionRange(p,p)}},260);return}
 if(t.dataset.apFiif==='q'){st.fiiF.q=t.value;clearTimeout(st._fq);st._fq=setTimeout(()=>{const p=t.selectionStart;render('filtro');const i=d.querySelector('#ap-root [data-ap-fiif="q"]');if(i&&d.activeElement!==i){i.focus();i.setSelectionRange(p,p)}},260);return}
 if(t.dataset.apF==='q'){st.f.q=t.value;st.f.page=0;clearTimeout(st._q);st._q=setTimeout(()=>{const p=t.selectionStart;render('filtro');const i=d.querySelector('#ap-root [data-ap-f="q"]');if(i&&d.activeElement!==i){i.focus();i.setSelectionRange(p,p)}},280)}
 else if(t.dataset.apF==='nota'){st.f.nota=Number(t.value);t.previousElementSibling&&(t.previousElementSibling.textContent=nt(st.f.nota))}});
d.addEventListener('change',ev=>{const t=ev.target;if(!t.closest?.('#ap-root'))return;
 if('scrChart' in t.dataset){st.radChartOpen=true;st.radChart=t.value;st.radFocus='';render();return}
 if(t.dataset.apFiif==='liq'){st.fiiF.liq=Number(t.value)||0;render();return}
 if(t.dataset.apCol){st.colMode='completo';ls.set(K_MODE,'completo');vis=t.checked?[...new Set([...vis,t.dataset.apCol])]:vis.filter(x=>x!==t.dataset.apCol);vis=COLS.map(c=>c[0]).filter(k=>vis.includes(k));ls.set(K_COLS,vis);render();d.querySelector('#ap-root .ap-cols')?.setAttribute('open','');return}
 if(t.dataset.apTf){st.teseEdit[t.dataset.apTf]=t.value;return}
 const k=t.dataset.apF;if(!k||k==='q')return;st.f[k]=k==='setor'||k==='porte'||k==='cust'||k==='abaixo'?t.value:Number(t.value);st.f.page=0;salvaF();render()});
function xhMove(ev){const svg=ev.target.closest?.('#ap-root .ap-svg'),g=st._g;if(!svg||!g||!g.c?.length)return;
 const pt=ev.touches?ev.touches[0]:ev,rc=svg.getBoundingClientRect();if(!rc.width)return;
 const rx=(pt.clientX-rc.left)/rc.width*g.W,frac=Math.max(0,Math.min(1,(rx-g.P)/(g.W-g.P-10)));
 const idx=Math.round(frac*(g.c.length-1)),x=g.P+(g.W-g.P-10)*idx/Math.max(1,g.c.length-1);
 const v=g.ib?g.a[idx]:g.ys[idx],y=10+(g.H-34)*(1-(v-g.lo)/(g.hi-g.lo));
 const xh=svg.querySelector('.ap-xh'),tt=svg.parentElement?.querySelector('.ap-tt');if(!xh||!tt)return;
 xh.style.display='';xh.querySelector('.ap-xh-l')?.setAttribute('x1',x.toFixed(1));xh.querySelector('.ap-xh-l')?.setAttribute('x2',x.toFixed(1));
 const dot=xh.querySelector('.ap-xh-d');dot?.setAttribute('cx',x.toFixed(1));dot?.setAttribute('cy',y.toFixed(1));
 const dt=g.c[idx].d.split('-').reverse().join('/');
 tt.innerHTML='<span>'+E(dt)+'</span> · <b>'+(g.ib?sinal(v,1):brl(v))+'</b>';
 tt.style.display='block';const lp=Math.min(78,Math.max(6,(x/g.W)*100));tt.style.left=lp.toFixed(1)+'%';}
d.addEventListener('mousemove',xhMove);d.addEventListener('touchmove',xhMove,{passive:true});
d.addEventListener('mouseleave',ev=>{const w2=ev.target.closest?.('#ap-root .ap-svgwrap');if(!w2)return;const xh=w2.querySelector('.ap-xh'),tt=w2.querySelector('.ap-tt');if(xh)xh.style.display='none';if(tt)tt.style.display='none'},true);

let cssOk=false;function css(){if(cssOk)return;cssOk=true;const s=d.createElement('style');s.id='ap873-css';s.textContent=`
.ap{--b:var(--surface-1,#12151E);--b2:var(--surface-2,#181C28);--ln:var(--border,rgba(255,255,255,.08));--am:var(--accent,#C9A66B);--am-soft:rgba(201,166,107,.14);--g:var(--up,#34D399);--r:var(--down,#F87171);--mu:var(--text-muted,#94A3B8);--tx:var(--text,#F1F5F9);color:var(--tx);font-variant-numeric:tabular-nums;display:flex;flex-direction:column;gap:16px;min-width:0}
html[data-v427-tema=claro] .ap{--b:#FAF8F3;--b2:#F0ECE2;--ln:rgba(28,25,23,.14);--am:#8B6524;--am-soft:rgba(139,101,36,.12);--g:#15803D;--r:#B91C1C;--mu:#57534E;--tx:#1C1917}
.ap .ap-g{color:var(--g)}.ap .ap-r{color:var(--r)}.ap .ap-am{fill:var(--am)}.ap-mut{color:var(--mu);font-size:12px;margin:4px 0}
.ap-card{background:var(--b);border:1px solid var(--ln);border-radius:6px;padding:16px;min-width:0}.ap-card h3,.ap-card h4{margin:0 0 8px;font-size:14px;color:var(--tx)}
.ap-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.ap-bar h3{margin:0}.ap-h{font-size:15px;margin:8px 0 0}.ap-h small{color:var(--mu);font-weight:400}
.ap-link{background:none;border:0;color:var(--am);cursor:pointer;padding:0;font:inherit;font-size:12.5px;font-weight:500}.ap-link:hover{text-decoration:underline}
html body #app #ap-root .ui-cta{background:var(--am)!important;color:#0A0B0F!important;border:1px solid transparent!important;border-radius:6px!important;padding:8px 14px!important;font-weight:700!important;font-size:13px!important;cursor:pointer;min-height:38px!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;gap:6px;white-space:nowrap}
html[data-v427-tema=claro] body #app #ap-root .ui-cta{background:#8B6524!important;color:#FFFDF9!important}
html body #app #ap-root .ap-btn-acc{border-color:var(--am)!important;color:var(--am)!important;background:var(--am-soft)!important}
html body #app #ap-root .ap-hero h2{margin:0!important;font-size:28px!important;font-weight:800!important;letter-spacing:-.02em!important;text-transform:none!important;display:flex!important;align-items:center!important;gap:8px!important;color:var(--tx)!important}
html body #app #ap-root .ap-bc{display:flex!important;align-items:center!important;gap:8px!important;font-size:12.5px!important;color:var(--mu)!important;padding-top:6px!important;margin-bottom:0!important}.ap-top-bar{position:sticky;top:0;z-index:18;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 4px;margin:-4px -2px 12px;background:var(--bg,#0b0f17);border-bottom:1px solid var(--bd,rgba(255,255,255,.08))}.ap-top-voltar{min-height:36px;padding:6px 12px;border-radius:10px;border:1px solid var(--bd,rgba(255,255,255,.12));background:var(--card,rgba(255,255,255,.05));color:var(--fg,#e2e8f0);font-weight:600;font-size:13px;cursor:pointer;white-space:nowrap}.ap-top-mid{display:flex;align-items:center;gap:8px;min-width:0;overflow:hidden}.ap-top-mid b{font-size:16px;letter-spacing:.02em;white-space:nowrap}.ap-top-cls{font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;background:rgba(245,158,11,.16);color:#fbbf24;border:1px solid rgba(245,158,11,.35);white-space:nowrap}.ap-top-lupa{min-width:38px;min-height:36px;padding:6px 10px;border-radius:10px;border:1px solid var(--bd,rgba(255,255,255,.12));background:var(--card,rgba(255,255,255,.05));color:var(--fg,#e2e8f0);font-size:15px;cursor:pointer}.cmd-emb-host .cmd-body{padding:0}.ap-ativo .ap-subs{display:flex;flex-wrap:nowrap!important;overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none;gap:6px}.ap-ativo .ap-subs::-webkit-scrollbar{display:none}.ap-ativo .ap-subs button{flex:0 0 auto;white-space:nowrap}
html body #app #ap-root .ap-subs{display:flex!important;gap:6px!important;border-bottom:1px solid var(--ln)!important;overflow-x:auto!important;scrollbar-width:none}
.ap-rank{display:grid;grid-template-columns:248px minmax(0,1fr);gap:16px}
.ap-filtros details{background:var(--b);border:1px solid var(--ln);border-radius:6px;padding:12px;position:sticky;top:8px}
#ap-root .ap-filtros summary{font-weight:600;font-size:13px;cursor:pointer;display:flex!important;align-items:center!important;justify-content:flex-start!important;gap:8px;list-style:none}
.ap-filtros summary::-webkit-details-marker{display:none}
.ap-fsum-l{display:inline-flex;align-items:center;gap:6px}
#ap-root .ap-filtros summary [data-ap-limpar]{margin-left:auto}
.ap-fbadge{display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:var(--am);color:#0A0B0F;font-size:10.5px;font-weight:700}
html[data-v427-tema=claro] .ap-fbadge{color:#FFFDF9}
.ap-lbl{display:block;color:var(--mu);font-size:11px;text-transform:uppercase;letter-spacing:.04em;margin:12px 0 6px}
.ap-lbl select,.ap-lbl input{display:block;width:100%;margin-top:6px;text-transform:none}.ap-lbl b{color:var(--tx)}
.ap select,.ap input[type=search],.ap input[type=number],.ap input[type=text],.ap textarea{background:var(--b2);border:1px solid var(--ln);color:var(--tx);border-radius:6px;padding:8px 10px;font:inherit;font-size:13px;min-height:36px;box-sizing:border-box}
.ap input[type=range]{accent-color:var(--am)}
.ap-preset{display:block;width:100%;text-align:left;background:var(--b2);border:1px solid var(--ln);border-left:3px solid transparent;border-radius:6px;color:var(--tx);padding:8px 10px;margin-bottom:6px;cursor:pointer;transition:border-color .15s,background .15s}
.ap-preset.on{border-color:var(--am);border-left-color:var(--am);background:var(--am-soft)}.ap-preset b{display:block;font-size:13px}.ap-preset small{color:var(--mu);font-size:11px}
.ap-tabela{min-width:0;display:flex;flex-direction:column;gap:8px}.ap-busca{flex:1;min-width:160px}.ap-leg{margin:0}
.ap-seg{display:inline-flex;border:1px solid var(--ln);border-radius:6px;overflow:hidden;background:var(--b2);flex:0 0 auto}
.ap-seg button{background:none;border:0;color:var(--mu);padding:0 10px;height:32px;font:inherit;font-size:12px;font-weight:500;cursor:pointer;white-space:nowrap}
.ap-seg button.on{background:var(--am-soft);color:var(--am);font-weight:700}
.ap-cols{position:relative}.ap-cols>div{position:absolute;z-index:20;right:0;top:110%;background:var(--b);border:1px solid var(--ln);border-radius:6px;padding:10px;display:grid;grid-template-columns:repeat(2,minmax(140px,1fr));gap:4px 12px;font-size:12px;width:340px;box-shadow:0 12px 28px rgba(0,0,0,.35)}
.ap-scroll{overflow-x:auto;min-width:0;border:1px solid var(--ln);border-radius:6px;position:relative}
.ap-scroll-fade{-webkit-mask-image:linear-gradient(90deg,#000 94%,transparent 100%);mask-image:linear-gradient(90deg,#000 94%,transparent 100%)}
.ap-t{width:100%;border-collapse:collapse;font-size:12.5px;white-space:nowrap}
.ap-t th{position:sticky;top:0;background:var(--b2);color:var(--mu);font-size:10.5px;text-transform:uppercase;letter-spacing:.04em;text-align:left;padding:9px 10px;cursor:pointer;font-weight:600}
.ap-t th.on{color:var(--am)}.ap-t td{padding:8px 10px;border-top:1px solid var(--ln);background:var(--b)}.ap-t tbody tr{cursor:pointer}.ap-t tbody tr:hover td{background:var(--b2)}
.ap-n{text-align:right}.ap-t th.ap-stk,.ap-t td.ap-stk{position:sticky;left:0;z-index:2;min-width:155px}.ap-t th.ap-stk{z-index:3}.ap-stk img{vertical-align:middle;margin-right:6px}.ap-stk small{display:block;color:var(--mu);max-width:155px;overflow:hidden;text-overflow:ellipsis}
.ap-up{text-transform:uppercase;font-size:11px;color:var(--mu)}.ap-est{display:block}.ap-t small{font-size:10.5px}.ap-vazio{text-align:center;padding:24px}
.ap-nota{display:inline-grid;place-items:center;width:32px;height:32px;border-radius:50%;font-size:11px;font-weight:700;color:var(--tx);background:radial-gradient(closest-side,var(--b) 76%,transparent 78%),conic-gradient(var(--am) calc(var(--p)*1%),var(--b2) 0)}
.ap-pill{border:1px solid var(--ln);border-radius:10px;padding:2px 8px;font-size:11px;display:inline-block}
.ap-pill.hot{border-color:rgba(248,113,113,.45);background:rgba(248,113,113,.12);color:#FCA5A5}
html[data-v427-tema=claro] .ap-pill.hot{border-color:rgba(185,28,28,.35);background:rgba(185,28,28,.09);color:#991B1B;font-weight:600}
.ap-chip{background:var(--b2);border:1px solid var(--ln);color:var(--tx);border-radius:6px;padding:6px 11px;font-size:12px;cursor:pointer;min-height:32px;white-space:nowrap}
.ap-chip.on{border-color:var(--am);color:var(--am);background:var(--am-soft);font-weight:600}
.ap-rksort-bar{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;padding-bottom:2px}
.ap-rksort-bar::-webkit-scrollbar{display:none}
.ap-rk-pill{border-color:var(--am);color:var(--am);background:var(--am-soft);font-weight:600;font-size:10px;padding:1px 6px}
.ap-rk-card{margin-bottom:12px}
.ap-rk-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:8px}
@media (max-width:680px){.ap-rk-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
.ap-rk-tile{background:var(--b2);border:1px solid var(--ln);border-radius:6px;padding:9px 10px;display:flex;flex-direction:column;gap:2px;min-width:0}
.ap-rk-tile.top{border-color:var(--am);background:var(--am-soft)}
.ap-rk-tile span{font-size:10.5px;text-transform:uppercase;letter-spacing:.03em;color:var(--mu);font-weight:600}
.ap-rk-tile b{font-size:16px;color:var(--tx);line-height:1.2}
.ap-rk-tile small{font-size:11px;line-height:1.25}
.ap-bt19 summary{cursor:pointer;display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:6px 12px;font-weight:600;font-size:13.5px;list-style:none}
.ap-conf-v1520,.ap-arq-v1521{max-width:100%;overflow-wrap:anywhere}
.ap-conf-v1520 .ap-chip,.ap-arq-v1521 .ap-chip{white-space:normal;max-width:100%;word-break:break-word;line-height:1.3;height:auto}
.ap-bt19 summary::-webkit-details-marker{display:none}
.ap-bt19-body{margin-top:10px}
.ap-bt19-ficha{margin-top:12px}
.ap-bt19-det{margin-top:10px;border-top:1px solid var(--ln);padding-top:8px}
.ap-bt19-det>summary{cursor:pointer;color:var(--am);font-size:12.5px;font-weight:600}
.ap-mpresets{display:none;gap:6px;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;padding-bottom:2px}
.ap-mpresets::-webkit-scrollbar{display:none}
.ap-mcards{display:none;flex-direction:column;gap:8px}
.ap-mcard{background:var(--b);border:1px solid var(--ln);border-radius:8px;padding:11px 12px;display:flex;flex-direction:column;gap:8px;cursor:pointer}
.ap-mc-top{display:grid;grid-template-columns:34px minmax(0,1fr) auto;gap:10px;align-items:center}
.ap-mc-id b{display:flex;align-items:center;gap:6px;font-size:14px;color:var(--tx)}.ap-mc-id small{display:block;color:var(--mu);font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ap-mc-px{text-align:right}.ap-mc-px b{display:block;font-size:14px;color:var(--tx)}.ap-mc-px small{display:block;font-size:11px;font-weight:600}
.ap-mc-met{display:flex;justify-content:space-between;gap:8px;padding-top:7px;border-top:1px solid var(--ln);font-size:11.5px;color:var(--mu)}.ap-mc-met b{color:var(--tx);font-weight:600}
.ap-rot header{display:flex;justify-content:space-between;gap:10px 12px;align-items:flex-start;flex-wrap:wrap}.ap-rot header>div{min-width:0;flex:1 1 210px}.ap-rot header>button{flex-shrink:0;white-space:nowrap;font-size:12.5px;padding:6px 12px;min-height:36px}.ap-rot header p{color:var(--mu);font-size:12px;margin:4px 0 12px}
.ap-meta-line{flex-wrap:wrap;gap:6px 10px}.ap-meta-line .ap-link{padding:4px 10px!important;white-space:nowrap;flex-shrink:0;border-radius:8px}
.ap-inst-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:8px}.ap-inst-head h3,.ap-inst-head h4{margin:0}.ap-inst-head button{flex-shrink:0;white-space:nowrap;font-size:12px;padding:6px 11px;min-height:34px}
.ap-inst-qual{margin-bottom:12px}.ap-comps tr[data-ap-ativo]{cursor:pointer}.ap-comps tr.ap-comp-self{background:rgba(201,166,107,.10)}.ap-comps tr.ap-comp-med{border-top:2px solid var(--ln);background:rgba(255,255,255,.02)}.ap-comps tr.ap-comp-diff td{font-weight:600}
.ap-dcf-card{grid-column:1 / -1}.ap-dcf-inps{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-bottom:10px}.ap-dcf-top{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin:6px 0 8px}
.ap-dcf-scs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.ap-dcf-sc{padding:9px 10px;border-radius:8px;border:1px solid var(--ln);background:var(--b2);display:flex;flex-direction:column;gap:2px;min-width:0}.ap-dcf-sc span{font-size:10.5px;color:var(--mu);font-weight:600}.ap-dcf-sc b{font-size:15px;color:var(--tx)}.ap-dcf-sc small{font-size:11.5px;font-weight:700}.ap-dcf-sc em{font-style:normal;font-size:10px;color:var(--mu)}
@media (max-width:520px){.ap-dcf-scs{grid-template-columns:1fr}}
.ap-sens td,.ap-sens th{padding:6px 7px;font-size:11.5px;white-space:nowrap}.ap-sens td.ap-sens-mid{outline:1.5px solid var(--am);outline-offset:-1.5px}
.ap-lista header{display:flex;flex-direction:column;gap:3px;margin-bottom:10px}.ap-lista header p{color:var(--mu);font-size:12px;margin:0}
.ap-lista-empty{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:11px 16px!important}.ap-lista-empty p{margin:0}
.ap-rotgrid{display:grid;grid-template-columns:minmax(0,1fr) 220px;gap:16px}.ap-heat td{font-weight:600}.ap-heat tr.on td:first-child{color:var(--am)}
.ap-dest div{display:flex;justify-content:space-between;font-size:12px;padding:5px 0;border-bottom:1px solid var(--ln)}
.ap-lista{background:var(--b);border:1px solid var(--ln);border-radius:6px;padding:16px}.ap-lista.dest{border-left:3px solid var(--am)}.ap-lista.risco{border-left:3px solid var(--r)}.ap-lista h3{margin:0;font-size:14px}.ap-lista h3 span{color:var(--mu);font-weight:400}
.ap-chips{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}.ap-chips button{text-align:left;background:var(--b2);border:1px solid var(--ln);border-radius:6px;color:var(--tx);padding:9px 10px;cursor:pointer;min-height:44px}
.ap-chips b{display:block;font-size:13px}.ap-chips small{display:block;color:var(--mu);font-size:10.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ap-chips em{font-style:normal;font-size:11px;color:var(--am);font-weight:600}
.ap-tops{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:16px}.ap-tops ol{margin:0;padding-left:22px;font-size:12.5px}.ap-tops li{display:flex;justify-content:space-between;padding:4px 0;cursor:pointer;border-bottom:1px solid var(--ln)}.ap-tops li span{color:var(--mu)}
.ap-bc{display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--mu);margin-bottom:-6px}.ap-bc b{color:var(--tx)}
.ap-hero{display:grid;grid-template-columns:minmax(0,1fr) 220px;gap:16px 24px;align-items:center;background:var(--b);border:1px solid var(--ln);border-radius:8px;padding:18px 20px}
.ap-hero-t{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.ap-hero h2{margin:0;font-size:28px;font-weight:800;letter-spacing:-.02em;display:flex;align-items:center;gap:8px;color:var(--tx)}
.ap-tags{display:flex;gap:6px;flex-wrap:wrap}.ap-hero-emp{margin:4px 0 12px;font-size:13px}
.ap-tag{font-size:10.5px;text-transform:uppercase;letter-spacing:.03em;border:1px solid var(--ln);background:var(--b2);border-radius:4px;padding:2px 7px;color:var(--mu);font-weight:600}.ap-tag.st-ativa{color:var(--g);border-color:rgba(52,211,153,.35)}.ap-tag.st-invalidada{color:var(--r);border-color:rgba(248,113,113,.35)}
.ap-hk{display:flex;gap:28px;flex-wrap:wrap}.ap-hk span,.ap-kv span,.ap-stats span{display:block;color:var(--mu);font-size:11px}.ap-hk b{font-size:22px;color:var(--tx)}.ap-hk small{font-size:12.5px;font-weight:600}
.ap-acoes{display:flex;flex-direction:column;gap:8px}.ap-acoes .ui-cta{width:100%}.ap-acoes-sec{display:flex;flex-direction:column;gap:6px}.ap-acoes-sec .btn{width:100%;justify-content:center}
/* v1507: no PC os botões da ficha ficam lado a lado à direita do título, quebrando linha, em vez de uma coluna alta
 * que deixava um vazio grande ao lado do nome do ativo. O celular (até 900px) continua igual. */
@media(min-width:901px){
 .ap-hero{grid-template-columns:minmax(280px,1fr) minmax(0,1.5fr);align-items:start;gap:10px 20px;padding:14px 18px}
 .ap-hero-emp{margin:2px 0 8px}
 .ap-acoes{flex-direction:row;flex-wrap:wrap;justify-content:flex-end;align-content:flex-start;gap:6px}
 .ap-acoes .ui-cta{width:auto}
 .ap-acoes-sec{display:contents}
 .ap-acoes-sec .btn{width:auto;white-space:nowrap}
}
.ap-subs{display:flex;gap:6px;border-bottom:1px solid var(--ln);overflow-x:auto;scrollbar-width:none}.ap-subs::-webkit-scrollbar{display:none}
.ap-subs button{background:none;border:0;border-bottom:2px solid transparent;color:var(--mu);padding:10px 12px;cursor:pointer;font:inherit;font-size:13px;white-space:nowrap;min-height:40px}.ap-subs button.on{color:var(--tx);border-bottom-color:var(--am);font-weight:600}
.ap-2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px}.ap-2w{grid-template-columns:minmax(0,2fr) minmax(0,1fr)}
.ap-kv{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 16px;margin-bottom:14px}.ap-kv b{font-size:14px;color:var(--tx)}.ap-kv small{font-size:11px}
.ap-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:10px 0}.ap-svgwrap{position:relative}.ap-svg{width:100%;height:auto;display:block;cursor:crosshair}
.ap-grid{stroke:var(--ln);fill:none}.ap-ax{fill:var(--mu);font-size:10px}.ap-l1{fill:none;stroke:var(--g);stroke-width:2}.ap-l2{fill:none;stroke:var(--mu);stroke-width:1.3;stroke-dasharray:3 3}.ap-justo{stroke:var(--am);stroke-width:1.4;stroke-dasharray:6 4}
.ap-xh-l{stroke:var(--am);stroke-width:1;stroke-dasharray:3 3;opacity:.75}.ap-xh-d{fill:var(--am);stroke:var(--b);stroke-width:2}
.ap-tt{position:absolute;top:8px;transform:translateX(-50%);background:var(--b2);border:1px solid var(--am);color:var(--tx);padding:4px 9px;border-radius:6px;font-size:11.5px;pointer-events:none;white-space:nowrap;box-shadow:0 6px 16px rgba(0,0,0,.35)}
.ap-justo-tg{margin-left:auto}
.ap-k1,.ap-k2{display:inline-block;width:12px;height:2px;background:var(--g);margin:0 4px 3px 8px}.ap-k2{background:var(--mu)}
.ap-radarsvg{width:100%;max-width:340px;display:block;margin:auto}.ap-area{fill:rgba(201,166,107,.20);stroke:var(--am);stroke-width:1.8}.ap-big{font-size:22px;margin-left:8px}
.ap-calcs{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px}.ap-calcs label,.ap-form label{display:block;font-size:12px;color:var(--mu);margin-bottom:8px}.ap-calcs input,.ap-form input,.ap-form select,.ap-form textarea{display:block;width:100%;margin-top:4px}
.ap-res{font-size:13px;margin:8px 0 0}.ap-res b{font-size:16px}.ap-fgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:0 12px}
.ap-teses-head{justify-content:space-between}.ap-tgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px}
.ap-tese header{display:flex;justify-content:space-between;align-items:center}.ap-tese h4{cursor:pointer;display:flex;gap:6px;align-items:center}.ap-tese ul{margin:6px 0;padding-left:18px;font-size:12.5px}
.ap-tese-actions{margin-top:10px;padding-top:10px;border-top:1px solid var(--ln)}.ap-tese-actions .ap-del{margin-left:auto}
.ap-prog{height:5px;background:var(--b2);border-radius:3px;overflow:hidden}.ap-prog i{display:block;height:100%;background:var(--am);border-radius:3px}
.ap-del{color:var(--r)!important;border-color:rgba(248,113,113,.3)!important}
html[data-v427-tema=claro] .ap-del{color:#B91C1C!important;border-color:rgba(185,28,28,.3)!important}
.ap-q{display:inline-grid;place-items:center;width:15px;height:15px;margin-left:5px;border-radius:50%;border:1px solid var(--mu);background:transparent;color:var(--mu);font-size:10px;font-weight:700;line-height:1;cursor:pointer;padding:0;vertical-align:middle;text-transform:none}
.ap-q:hover{border-color:var(--am);color:var(--am)}.ap-t th .ap-q{position:relative}
.ap-qcard [data-ap-qx],.ap-qcard [data-ap-guia]{min-height:40px;padding:8px 10px;display:inline-flex;align-items:center}
.ap-qbox{position:fixed;inset:0;z-index:1000000;background:rgba(0,0,0,.55);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;padding:16px}
.ap-qcard{background:var(--b);color:var(--tx);border:1px solid var(--ln);border-radius:8px;max-width:440px;width:100%;padding:18px;max-height:80vh;max-height:calc(100dvh - env(safe-area-inset-top,0px) - 32px);overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}.ap-qcard header{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}.ap-qcard h4{margin:0;font-size:15px}
.ap-qcard p,.ap-glos p{margin:8px 0;font-size:13px;line-height:1.55}.ap-qcard p b,.ap-glos p b{display:block;color:var(--am);font-size:11px;text-transform:uppercase;letter-spacing:.04em}
.ap-glos details{border-top:1px solid var(--ln);padding:8px 0}.ap-glos summary{cursor:pointer;font-weight:600;font-size:13px;min-height:32px;display:flex;align-items:center}.ap-passos{font-size:13px;line-height:1.7;padding-left:20px}
#ap-root button.ap-q,#ap-root span.ap-q{all:unset;box-sizing:border-box;display:inline-flex!important;align-items:center;justify-content:center;width:14px!important;height:14px!important;min-height:0!important;min-width:0!important;margin:0 0 0 4px!important;padding:0!important;border:1px solid currentColor!important;border-radius:50%!important;background:transparent!important;box-shadow:none!important;color:var(--mu)!important;font:700 9px/1 system-ui,sans-serif!important;cursor:pointer;vertical-align:1px;opacity:.45;transition:opacity .15s,color .15s}
#ap-root .ap-t th button.ap-q{opacity:.28}#ap-root button.ap-q{position:relative!important}#ap-root button.ap-q::after{content:'';position:absolute;inset:-13px}
#ap-root .ap-t th:hover button.ap-q,#ap-root button.ap-q:hover{opacity:1!important;color:var(--am)!important}
#ap-root .ap-t th{white-space:nowrap;vertical-align:middle;text-align:left}#ap-root .ap-t th.ap-n,#ap-root .ap-t td.ap-n{text-align:right!important}#ap-root .ap-t th.ap-c,#ap-root .ap-t td.ap-c{text-align:center!important}
#ap-root .ap-t td{text-align:left;vertical-align:middle}#ap-root .ap-t td.ap-up{text-align:left!important}
#ap-root .ap-nota{width:30px;height:30px;font-size:10.5px}
#ap-root .ap-bar .btn,#ap-root .ap-bar select,#ap-root .ap-cols>summary{min-height:34px!important;height:34px;padding:0 10px!important;font-size:12.5px!important;line-height:32px;width:auto!important;flex:0 0 auto}
#ap-root .ap-bar .ap-busca{flex:1 1 160px;min-height:34px;height:34px}
#ap-root .ap-leg{font-size:11px;line-height:1.4}
.ap-meta-line{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin:4px 0 8px;padding:4px 2px;font-size:11.5px;border-bottom:1px solid var(--ln)}
.ap-meta-l,.ap-meta-r{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap}
#ap-root .ap-pag-b{min-height:26px!important;height:26px!important;padding:0 8px!important;font-size:13px!important;line-height:24px!important}
.ap-mob-only{display:none}
.ap-mob-tools{margin-top:10px;padding-top:10px;border-top:1px solid var(--ln)}
.ap-mob-tools-row{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}
@media(max-width:900px){
 .ap-qbox{align-items:flex-end;padding:0}.ap-qcard{max-width:none;border-radius:10px 10px 0 0;padding-bottom:calc(16px + env(safe-area-inset-bottom))}
 .ap-rank,.ap-2,.ap-2w,.ap-rotgrid,.ap-hero{grid-template-columns:minmax(0,1fr)}
 .ap-filtros details{position:static}.ap-filtros details:not([open]){padding:7px 10px}
 .ap-mpresets{display:flex}
 .ap-mob-only{display:block}
 .ap-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.ap-hk{gap:18px}
 .ap-acoes-sec{display:grid;grid-template-columns:1fr 1fr;gap:8px}
 .ap input,.ap select,.ap textarea{font-size:16px}.ap-cols>div{width:280px}
 .ap-justo-tg{margin-left:0}
 #ap-root .ap-bar .ap-busca{font-size:16px;width:100%!important}#ap-root .ap-leg,#ap-root .ap-desk-only{display:none!important}
 #ap-root .ap-t td.ap-stk{min-width:120px}#ap-root .ap-stk small{max-width:120px}#ap-root .ap-t td,#ap-root .ap-t th{padding:6px 8px}
}
@media(max-width:767px){
 .ap-mcards{display:flex}.ap-rank .ap-scroll,.ap-fii-desk,.ap-seg:not(.ap-seg-vis),.ap-cols{display:none}
 .ap-hero{padding:14px}.ap-hero h2{font-size:24px}.ap-hk b{font-size:19px}
 .ap-lista-empty{flex-direction:column;align-items:flex-start;gap:4px}
}
`;d.head.appendChild(s)}

function briefing(){
 if(!st.rows)return null;
 aplicaProfit();
 const SI=w.DiarioScreenersInteligencia;
 const macro=w.DiarioMacroFiscal||{};
 const rows=st.rows.rows.filter(r=>r.preco>0);
 const regua=r=>SI?.sectorRiskAssessment?SI.sectorRiskAssessment(r,macro):(r.reguaDura||null);
 const risco=r=>{
  const rg=regua(r);
  if(rg&&(rg.vereditoReguaDura==='reprovado'||rg.valueTrap?.risco==='alto'))return true;
  const lim=rg?.profile?.limiteDivida;
  if(lim!=null&&r.div_liq_ebitda!=null&&r.div_liq_ebitda>lim)return true;
  return (r.div_liq_ebitda!=null&&r.div_liq_ebitda>3.5)||(r.momentum!=null&&r.momentum<-10&&r.div_liq_ebitda!=null&&r.div_liq_ebitda>2);
 };
 const margem=r=>r.justo&&r.preco?(r.justo/r.preco-1)*100:null;
 const liqOk=rows.filter(r=>r.liquidez==null||r.liquidez>=5e5);
 const pool=liqOk.length>=6?liqOk:rows;
 const avaliar=pool.filter(r=>!risco(r)&&r.nota!=null).map(r=>{
  const rg=regua(r),pen=rg?.profile?.penalidadeScore||0;
  return {r,rg,m:margem(r),sc:(r.nota||0)*25+Math.max(-30,Math.min(80,margem(r)||0))*.35+(r.dy>6?8:0)+(r.roe>15?8:0)+pen};
 }).sort((a,b)=>b.sc-a.sc).slice(0,4).map(({r,rg,m})=>({
   ticker:r.ticker,empresa:r.empresa,setor:setorRow(r),preco:r.preco,nota:r.nota,notaSetor:r.notaSetor,pl:r.pl,dy:r.dy,roe:r.roe,dl:r.div_liq_ebitda,margem:m,
   motivo:['Nota '+nt(r.nota)+'/100'+(r.notaSetor!=null?' (melhor que '+nt(r.notaSetor)+'% do setor)':''),r.pl>0?'P/L '+fmt(r.pl,1)+'x':null,r.roe!=null?'ROE '+pct(r.roe):null,r.dy>0?'DY '+pct(r.dy):null,m!=null&&m>0?'Preço justo '+sinal(m,0):null,rg?.profile?.riscoNivel>=3?rg.profile.riscoRotulo:null].filter(Boolean).join(' · ')
  }));
 const cautela=pool.filter(r=>risco(r)||(margem(r)!=null&&margem(r)<-35)).sort((a,b)=>{
  const sa=regua(a)?.valueTrap?.score||0,sb=regua(b)?.valueTrap?.score||0;
  return (sb-sa)||((b.div_liq_ebitda??0)-(a.div_liq_ebitda??0));
 }).slice(0,4).map(r=>{
  const m=margem(r),rg=regua(r),raz=[],vtMot=(rg?.valueTrap?.motivos||rg?.valueTrap?.sinais||[]).slice(0,2);
  if(rg?.valueTrap?.risco==='alto')raz.push('Alerta Value Trap'+(vtMot.length?' ('+vtMot.join('; ')+')':''));
  if(rg?.flags?.length)raz.push(...rg.flags.slice(0,2));
  if(!raz.length&&r.div_liq_ebitda!=null&&r.div_liq_ebitda>3.5)raz.push('DL/EBITDA '+fmt(r.div_liq_ebitda,1)+'x (alavancagem elevada)');
  else if(!raz.length&&r.momentum!=null&&r.momentum<-10&&r.div_liq_ebitda>2)raz.push('Queda '+sinal(r.momentum,0)+' com DL/EBITDA '+fmt(r.div_liq_ebitda,1)+'x');
  if(m!=null&&m<-35)raz.push('Preço '+fmt(Math.abs(m),0)+'% acima do justo médio');
  if(!raz.length)raz.push('Sinal de risco fundamentalista');
  return {ticker:r.ticker,empresa:r.empresa,setor:setorRow(r),preco:r.preco,nota:r.nota,dl:r.div_liq_ebitda,margem:m,motivo:raz.join(' · ')};
 });
 const rotLin=st.rot?.s?Object.entries(st.rot.s).filter(([,o])=>o['1M']!=null).sort((a,b)=>b[1]['1M']-a[1]['1M']):[];
 // v1805: "em alta" só com 1M positivo e "pressionados" só com 1M negativo (antes os 3 primeiros entravam mesmo caindo).
 const setoresFortes=rotLin.filter(([,o])=>o['1M']>0).slice(0,3).map(([s,o])=>({setor:setorPT(s),m1:o['1M']}));
 const setoresFracos=rotLin.filter(([,o])=>o['1M']<0).slice(-3).reverse().map(([s,o])=>({setor:setorPT(s),m1:o['1M']}));
 const alta=pool.filter(r=>(r.momentum!=null&&r.momentum>0)&&(r.mm200==null||r.mm200>-2)&&(r.rsi==null||r.rsi<72))
  .sort((a,b)=>((b.momentum||0)+(b.mm200||0)*.5)-((a.momentum||0)+(a.mm200||0)*.5)).slice(0,4).map(r=>({
   ticker:r.ticker,empresa:r.empresa,setor:setorRow(r),preco:r.preco,momentum:r.momentum,mm200:r.mm200,rsi:r.rsi,
   motivo:[r.momentum!=null?'Momentum '+sinal(r.momentum,1):null,r.mm200!=null?'MM200 '+sinal(r.mm200,1):null,r.rsi!=null?'RSI '+fmt(r.rsi,0):null].filter(Boolean).join(' · ')
  }));
 const tecAlertas=pool.filter(r=>(r.rsi!=null&&(r.rsi>=70||r.rsi<=35))||(r.mm200!=null&&(r.mm200>=28||r.mm200<=-12))||(r.momentum!=null&&r.momentum<=-15))
  .sort((a,b)=>Math.abs(b.mm200??b.momentum??0)-Math.abs(a.mm200??a.momentum??0)).slice(0,4).map(r=>{
   const tag=r.rsi!=null&&r.rsi>=70?'Sobrecomprado (RSI '+fmt(r.rsi,0)+')':r.rsi!=null&&r.rsi<=35?'Sobrevendido · possível repique (RSI '+fmt(r.rsi,0)+')':r.mm200!=null&&r.mm200>=28?'Esticado acima da MM200 ('+sinal(r.mm200,0)+')':'Tendência fraca ('+(r.momentum!=null?'Mom '+sinal(r.momentum,0):'MM200 '+sinal(r.mm200,0))+')';
   return {ticker:r.ticker,empresa:r.empresa,setor:setorRow(r),preco:r.preco,momentum:r.momentum,mm200:r.mm200,rsi:r.rsi,motivo:tag};
  });
 return {total:rows.length,ref:st.ref,graham:{avaliar,cautela,setoresFortes,setoresFracos},livermore:{alta,alertas:tecAlertas}};
}
function avaliarFii(f){
 const nMag=f.cotacao>0&&f.dy>0?Math.ceil(f.cotacao/(f.cotacao*(f.dy/100)/12)):null;
 const mg=f.p_vp>0?(1/f.p_vp-1)*100:null;
 // Graham (FII): P/VP, DY, Spread NTN-B, Score FII
 let gPts=0;const gFatos=['FII '+f.tipo+' · '+f.segmento,'Nota FII '+f.score+'/100'];
 if(f.p_vp>0){gFatos.push('P/VP '+fmt(f.p_vp,2));gPts+=f.tipo==='Papel'?(f.p_vp<=1.01?2:f.p_vp>1.06?-1:0):(f.p_vp<=0.94?2:f.p_vp<=1.03?1:-1)}
 if(f.dy>0){gFatos.push('DY 12m '+pct(f.dy));gPts+=f.dy>=9&&f.dy<=16.5?2:f.dy>17.5?-2:0}
 if(f.spread_ntnb!=null){gFatos.push('Spread NTN-B '+sinal(f.spread_ntnb,2));if(f.spread_ntnb>=2.5&&f.dy<=16.5)gPts+=1}
 if(nMag)gFatos.push('Nº Mágico '+nMag+' cotas');
 const gVer=gPts>=3?'Favorável':gPts<=0?'Cautela':'Neutro';
 // Dalio / Livermore (Ciclo & Liquidez FII)
 let lPts=0;const lFatos=['Liquidez '+cmp(f.liquidez)];
 if(f.liquidez>=1e6)lPts+=1;else if(f.liquidez<3e5)lPts-=1;
 if(f.tipo==='Tijolo'&&f.vacancia!=null){lFatos.push('Vacância '+fmt(f.vacancia,1)+'%');lPts+=f.vacancia<=8?1:f.vacancia>15?-1:0}
 if(f.tipo==='Papel'){lFatos.push('Sensibilidade: IPCA/CDI (beneficia de juro real alto)');lPts+=1}
 else lFatos.push('Sensibilidade: fechamento da curva DI favorece Tijolo');
 const lVer=lPts>=2?'Favorável':lPts<=-1?'Cautela':'Neutro';
 // Munger (Riscos FII)
 const riscos=[...(f.alertas||[])];
 if(f.tipo==='Tijolo'&&f.qtd_imoveis===1)riscos.push('Fundo mono-ativo: risco concentrado em 1 imóvel.');
 if(f.liquidez<5e5)riscos.push('Liquidez diária abaixo de R$ 500 mil pode gerar spread na saída.');
 if(!riscos.length)riscos.push('Sem alertas numéricos críticos — valide relatório gerencial, inadimplência e alavancagem antes de aportar.');
 const mVer=riscos.length>=3?'Cautela':riscos.length===2?'Neutro':'Favorável';
 const votos=[gVer,lVer,mVer],fav=votos.filter(v=>v==='Favorável').length,cau=votos.filter(v=>v==='Cautela').length,neu=votos.filter(v=>v==='Neutro').length;
 const resumo=fav>=2?'Consenso construtivo para o FII ('+fav+'/3 favoráveis) — valide relatório gerencial e composição da carteira.':cau>=2?'Conselho em cautela ('+cau+'/3) — atenção a yield trap, vacância ou ágio no P/VP.':'Visões divididas no Conselho — compare com pares do mesmo segmento antes de alocar.';
 return {
  raw:f,ticker:f.ticker,empresa:'FII '+f.tipo+' · '+f.segmento,setor:'FII '+f.tipo,preco:f.cotacao,nota:+(f.score/25).toFixed(2),margem:mg,dy:f.dy,
  graham:{veredito:gVer,pts:gPts,fatos:gFatos},
  livermore:{veredito:lVer,pts:lPts,fatos:lFatos},
  munger:{veredito:mVer,riscos:riscos.slice(0,3)},
  fearSetting:{definir:riscos[0],prevenir:'Limitar exposição por FII (ex.: máx. 5%–10% da carteira) e checar relatório gerencial.',reparar:'Se houver inadimplência recorrente ou perda de fundamentos, realocar em FII multi-ativos do mesmo segmento.',inacao:f.p_vp<0.95?'Deságio no P/VP ('+fmt(f.p_vp,2)+') pode fechar com queda da curva de juros.':'Evitar pagar ágio excessivo em busca de yield mensal.'},
  aurea:{fav,neu,cau,resumo}
 };
}
function avaliarAtivo(tk){
 const clean=String(tk||'').trim().toUpperCase();
 if(!clean)return null;
 if(st.rows){
  aplicaProfit();
  const r=st.rows.rows.find(x=>String(x.ticker||'').toUpperCase()===clean);
  if(r){
   const SI=w.DiarioScreenersInteligencia,macro=w.DiarioMacroFiscal||{};
   const rg=SI?.sectorRiskAssessment?SI.sectorRiskAssessment(r,macro):(r.reguaDura||null);
   const prof=rg?.profile||r.setorPerfil||null;
   const mg=r.justo&&r.preco?(r.justo/r.preco-1)*100:null; // potencial: só para os pontos
   const ms=w.DiarioScreenersInteligencia?.calcMargemSeguranca?.(r.justo,r.preco)??null; // v1700: uma função só, na tela e no PDF
   const acima=ms!=null&&ms<0?(r.preco/r.justo-1)*100:null;
   // v1696: com prejuízo (ROE negativo) o P/L da coleta é de outro período e não vale.
   const pl=r.roe!=null&&r.roe<0?null:r.pl;
   const minMg=prof?.margemSegurancaMin??15;
   const limDiv=prof?prof.limiteDivida:3.5;
   let gPts=0;const gFatos=[];
   if(prof)gFatos.push(prof.nome+' · '+prof.riscoRotulo);
   if(r.nota!=null){gFatos.push('Nota '+nt(r.nota)+'/100'+(r.notaSetor!=null?' (melhor que '+nt(r.notaSetor)+'% do setor)':''));gPts+=r.nota>=2.6?2:r.nota>=1.8?1:-1}
   if(pl>0){gFatos.push('P/L '+fmt(pl,1)+'x'+(r.descontoPLSetorPct!=null?' ('+(r.descontoPLSetorPct<=0?'':'+')+fmt(r.descontoPLSetorPct,0)+'% vs setor)':''));gPts+=pl<=12?1:pl>25?-1:0}
   if(r.justifiedPB!=null){gFatos.push('P/VP justo '+fmt(r.justifiedPB,2)+'x (Ke '+fmt(r.keNominalPct,1)+'%)');if(r.pvp>0&&r.pvp<=r.justifiedPB)gPts+=1}
   if(r.roe!=null){gFatos.push('ROE '+pct(r.roe));gPts+=r.roe>=15?1:r.roe<8?-1:0}
   if(r.dy>0){gFatos.push('DY '+pct(r.dy));if(r.dy>=6)gPts+=1}
   if(mg!=null){gFatos.push(ms>=0?'Margem de segurança '+fmt(ms,1)+'%':'Preço '+fmt(acima,0)+'% acima do justo');gPts+=mg>=minMg?1:mg<-20?-1:0}
   if(r.div_liq_ebitda!=null&&limDiv!=null){gFatos.push('DL/EBITDA '+fmt(r.div_liq_ebitda,1)+'x (teto '+fmt(limDiv,1)+'x)');if(r.div_liq_ebitda>limDiv)gPts-=2}
   const ins=w.DiarioInsidersCache?.porTicker?.[r.ticker]||null;
   if(ins&&Math.abs(ins.liquido)>=1e6){
    gFatos.push('Insiders CVM ('+ins.mes+'): '+(ins.liquido>0?'compra líquida ':'venda líquida ')+cmp(Math.abs(ins.liquido)));
    if(ins.liquido>=1e6)gPts+=1;
   }
   const gVer=rg?.vereditoReguaDura==='reprovado'?'Cautela':gPts>=3?'Favorável':gPts<=0?'Cautela':'Neutro';
   let lPts=0;const lFatos=[];
   if(r.mm200!=null){lFatos.push('MM200 '+sinal(r.mm200,1));lPts+=r.mm200>0&&r.mm200<25?1:r.mm200<=-8||r.mm200>=30?-1:0}
   if(r.momentum!=null){lFatos.push('Momentum '+sinal(r.momentum,1));lPts+=r.momentum>2?1:r.momentum<-10?-1:0}
   if(r.rsi!=null){lFatos.push('RSI '+fmt(r.rsi,0));lPts+=r.rsi>=45&&r.rsi<=68?1:r.rsi>=72||r.rsi<=30?-1:0}
   // v1696: abaixo da média de 200 a tendência longa ainda é de baixa; o máximo é Neutro.
   const lVer=lPts>=2&&!(r.mm200<0)?'Favorável':lPts<=-1?'Cautela':'Neutro';
   const riscos=[];
   if(ins&&ins.liquido<=-2e6)riscos.push('Venda líquida relevante de insiders (CVM 44 · '+ins.mes+'): '+cmp(Math.abs(ins.liquido))+' — checar motivação.');
   const vtMot=(rg?.valueTrap?.motivos||rg?.valueTrap?.sinais||[]).slice(0,2);
   if(rg?.valueTrap?.risco==='alto')riscos.push('Alerta Value Trap'+(vtMot.length?': '+vtMot.join('; '):'')+'.');
   else if(rg?.valueTrap?.risco==='moderado')riscos.push('Atenção Value Trap'+(vtMot.length?': '+vtMot.join('; '):'')+'.');
   if(rg?.flags?.length)for(const fl of rg.flags.slice(0,2))riscos.push(fl);
   if(limDiv!=null&&r.div_liq_ebitda!=null&&r.div_liq_ebitda>limDiv&&!riscos.some(x=>/DL\/EBITDA|alavancagem/i.test(x)))riscos.push('Alavancagem alta (DL/EBITDA '+fmt(r.div_liq_ebitda,1)+'x > teto '+fmt(limDiv,1)+'x) pressiona em juros elevados.');
   if(mg!=null&&mg<-15)riscos.push('Negocia '+fmt(acima,0)+'% acima do justo médio — margem de segurança comprimida.');
   if(r.momentum!=null&&r.momentum<-10)riscos.push('Queda recente ('+sinal(r.momentum,0)+') pode esconder deterioração operacional ("faca caindo").');
   if(r.rsi!=null&&r.rsi>=70)riscos.push('RSI esticado ('+fmt(r.rsi,0)+') aumenta risco de realização no curto prazo.');
   if(r.liquidez!=null&&r.liquidez<5e5)riscos.push('Liquidez diária reduzida pode dificultar saída sem spread.');
   if(r.roe!=null&&r.roe<10)riscos.push('Retorno sobre patrimônio baixo (ROE '+pct(r.roe)+') abaixo do custo de capital.');
   if(!riscos.length)riscos.push('Sem alertas numéricos críticos nos dados carregados — valide governança e fatos relevantes antes de decidir.');
   const mVer=(rg?.vereditoReguaDura==='reprovado'||rg?.valueTrap?.risco==='alto'||riscos.length>=3)?'Cautela':riscos.length===2?'Neutro':'Favorável';
   const votos=[gVer,lVer,mVer];
   const fav=votos.filter(v=>v==='Favorável').length,cau=votos.filter(v=>v==='Cautela').length,neu=votos.filter(v=>v==='Neutro').length;
   const resumo=rg?.vereditoReguaDura==='reprovado'?'Reprovado na régua setorial ('+(prof?.nome||r.setor)+') — alto risco de deterioração ou Value Trap.':fav>=2?'Consenso construtivo ('+fav+'/3 favoráveis), mas valide riscos com Munger e fatos relevantes.':cau>=2?'Conselho em modo defensivo ('+cau+'/3 em cautela) — exige margem de segurança extra.':'Visões divididas no Conselho — bom caso para aprofundar antes de alocar.';
   const fearSetting={
    definir:riscos[0],
    prevenir:r.mm200!=null&&r.mm200<0?'Aguardar retomada da tendência ou entrar com posição fracionada e stop técnico definido.':'Definir stop/invalidação antes da entrada e limitar o peso na carteira.',
    reparar:'Se a tese ou suporte quebrar, encerrar sem fazer preço médio para trás e revisar o diário antes do próximo aporte.',
    inacao:mg!=null&&mg>15?'Custo da inação: ficar paralisado pode fazer perder uma margem de segurança de '+fmt(ms,0)+'% — se o risco é temporário e limitado, teste com mão pequena.':'Evitar negação otimista: só aja com assimetria clara entre ganho provável e perda limitada.'
   };
   const rawPdf={
    ...(r.raw||{}),
    ticker:r.ticker,empresa:r.empresa||r.raw?.empresa||r.raw?.company_name||r.ticker,
    setor:r.setor||r.raw?.setor||r.raw?.sector||'',
    preco_referencia:r.preco??r.raw?.preco_referencia??null,
    // v1652: múltiplos já refeitos pelo preço único; null (além dos LIMITES) não volta para o valor bruto do retrato.
    pl:r.roe!=null&&r.roe<0?null:r.pl!==undefined?r.pl:r.raw?.pl??null,pvp:r.pvp!==undefined?r.pvp:r.raw?.pvp??null,ev_ebitda:r.ev_ebitda!==undefined?r.ev_ebitda:r.raw?.ev_ebitda??null,
    roe:r.roe??r.raw?.roe??null,roic:r.roic??r.raw?.roic??null,
    margem_liquida:r.margem_liquida??r.raw?.margem_liquida??null,
    dividend_yield:r.dy!==undefined?r.dy:r.raw?.dividend_yield??null,dy:r.dy!==undefined?r.dy:r.raw?.dy??null,
    div_liq_ebitda:r.div_liq_ebitda??r.raw?.div_liq_ebitda??r.raw?.divida_liquida_ebitda??null,
    fcf_yield:r.fcf_yield??r.raw?.fcf_yield??null,
    payout_implicito:r.payout??r.raw?.payout_implicito??null,
    crescimento_lucro_3a:r.cagr3??null, // v1696: nome certo; sem 3 anos comparáveis fica sem dado (antes caía no de 1 ano)
    dist_mm200_pct:r.mm200??null,preco_em:r.precoEm||r.raw?.updated_at||null,preco_fonte:r.precoFonte||null,tecnicos_em:r.raw?.tecnicos_em||r.raw?.updated_at||null,
    graham_pts:gPts,graham_veredito:gVer,livermore_pts:lPts,
    data_competencia_balanco:r.raw?.data_competencia_balanco||r.balanco||null,
    preco_justo:r.justo??r.raw?.preco_justo??null
   };
   const campCheck=['pl','pvp','roe','roic','dividend_yield','div_liq_ebitda','fcf_yield','preco_justo'];
   const campOk=campCheck.filter(k=>rawPdf[k]!=null).length;
   const limEv=[];
   if(!rawPdf.data_competencia_balanco)limEv.push('Competência do balanço não informada');
   if(rawPdf.preco_justo==null)limEv.push('Preço justo indisponível para o perfil do ativo');
   const evidencia=w.DiarioEvidenciaEnvelope?.criar?w.DiarioEvidenciaEnvelope.criar({
    fonte:r.raw?.fonte_principal||r.raw?.source||'Rankings / CVM',
    coletadoEm:r.raw?.updated_at||r.updated_at||null,
    competencia:rawPdf.data_competencia_balanco,
    valor:campOk>0?campOk:null,
    coberturaPct:Math.round((campOk/campCheck.length)*100),
    camposPresentes:campOk,
    camposEsperados:campCheck.length,
    limitacoes:limEv
   }):null;
   if(evidencia){
    rawPdf.evidencia_cobertura=evidencia.coberturaPct;
    rawPdf.evidencia_confianca=evidencia.confianca;
    rawPdf.evidencia_limitacoes=evidencia.limitacoes;
   }
   return {
    raw:rawPdf,evidencia,ticker:r.ticker,empresa:r.empresa,setor:r.setor,setorPerfil:prof,reguaDura:rg,preco:r.preco,precoEm:r.precoEm||r.raw?.updated_at||null,precoFonte:r.precoFonte||null,tecnicoEm:r.raw?.tecnicos_em||null,nota:r.nota,notaSetor:r.notaSetor,margem:mg,dy:r.dy,
    graham:{veredito:gVer,pts:gPts,fatos:gFatos},
    livermore:{veredito:lVer,pts:lPts,fatos:lFatos},
    munger:{veredito:mVer,riscos:riscos.slice(0,4)},
    fearSetting,
    aurea:{fav,neu,cau,resumo}
   };
  }
 }
 const fii=st.fiis?.rows?.find(x=>String(x.ticker||'').toUpperCase()===clean);
 if(fii)return avaliarFii(fii);
 if(/^[A-Z]{4}11B?$/.test(clean)&&!st.fiis&&!st.fiiLoading)setTimeout(()=>carregarFiis(false),0);
 return null;
}
/* v1111: Duelo aceita qualquer ticker. Fora da base de fundamentos do Screener, o lado técnico vem do
 * histórico diário real (mesmo endpoint do Research, na Cloudflare) e o lado Graham aparece como sem dados. */
const tecCache=new Map();
function rsi14(c){if(!Array.isArray(c)||c.length<15)return null;/* v1531: motor central (IFR de Wilder sobre a série de fechamentos). Antes chamava DiarioTecnicoEngine.rsi(números), que espera candles e devolve um escalar, e sempre caía no fallback. */if(typeof w.DiarioIndicadoresCentrais?.rsiSerie==='function'){try{const s=w.DiarioIndicadoresCentrais.rsiSerie(c,14);const v=s?.[s.length-1];if(Number.isFinite(v))return v}catch(_){}}let avgG=0,avgL=0;for(let i=1;i<=14;i++){const d=c[i]-c[i-1];if(d>0)avgG+=d;else avgL-=d}avgG/=14;avgL/=14;for(let i=15;i<c.length;i++){const d=c[i]-c[i-1];const g=d>0?d:0,l=d<0?-d:0;avgG=(avgG*13+g)/14;avgL=(avgL*13+l)/14}return avgL===0?100:100-100/(1+avgG/avgL)}
function pedirTecnico(tk){
 const k=String(tk||'').trim().toUpperCase();if(!/^[A-Z0-9.]{3,12}$/.test(k))return {estado:'invalido'};
 const h=tecCache.get(k);if(h&&(h.estado!=='erro'||Date.now()-h.em<5*60000))return h;
 const it={estado:'carregando',em:Date.now()};tecCache.set(k,it);
 const br=/^[A-Z][A-Z0-9]{2}[A-Z]\d{1,2}$/.test(k);
 const url='https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/tecnico-candles?market='+(br?'BR':'US')+'&ticker='+encodeURIComponent(k)+'&tf=1d';
 fetch(url,{credentials:'omit',signal:AbortSignal.timeout(15000)}).then(r=>r.json()).then(j=>{
  const c=(j&&j.ok&&Array.isArray(j.candles)?j.candles:[]).map(x=>Number(x[4])).filter(x=>x>0);
  if(c.length<220){tecCache.set(k,{estado:'erro',em:Date.now(),motivo:j&&j.error?String(j.error).slice(0,90):'histórico insuficiente'});return}
  const px=c.at(-1),mm=c.slice(-200).reduce((a,v)=>a+v,0)/200,p252=c.at(-253)||c[0],p21=c.at(-22);
  tecCache.set(k,{estado:'ok',em:Date.now(),preco:px,mm200:(px/mm-1)*100,momentum:p252>0&&p21>0?((p21/p252)-1)*100:null,rsi:rsi14(c),moeda:br?'R$':'US$'});
 }).catch(()=>tecCache.set(k,{estado:'erro',em:Date.now(),motivo:'histórico indisponível agora'})).finally(()=>{try{d.dispatchEvent(new CustomEvent('diario:duelo-pronto'))}catch(_){}});
 return it;
}
/* v1702: ação dos EUA no Duelo com os mesmos três olhares do Brasil. Os números já chegam conferidos pelo Fiscal (SEC, 12 meses);
 * as réguas são as do modelo americano dos Rankings. Preço justo não entra: o app não tem método para os EUA. */
function avaliarUS(tk){
 const k=String(tk||'').trim().toUpperCase(),r0=st.usRows?.find(x=>String(x?.ticker||'').toUpperCase()===k);if(!r0)return null;
 const r=w.DiarioDados?.certificarLinha?.(r0,'US')||r0,base=N(r.preco_referencia??r.preco??r.price);let q=null;try{q=w.DiarioDados?.preco?.(k,'US')||null}catch(_){}
 const px=q?.px>0?q.px:base;if(!(px>0))return null;const f=base>0?px/base:1,m=r.pl!=null?N(r.pl)*f:null,sf=r.fiscal?.st||{},fin=w.DiarioScreenersInteligencia?.sectorProfile?.(r)?.id==='bancos_seguros';
 const roe=N(r.roe),roic=fin?null:N(r.roic),fy=fin||N(r.fcf_yield)==null?null:N(r.fcf_yield)/f,dl=fin?null:N(r.net_debt_ebitda),cr=N(r.cresc_lucro_12m),nota=N(r.score_quant_us);
 let g=0;const gF=[],riscos=[];
 if(nota!=null){gF.push('Nota '+fmt(nota,0)+'/100');g+=nota>=65?2:nota>=45?1:-1}
 if(m>0){gF.push('P/L '+fmt(m,1)+'x');g+=m<=15?1:m>35?-1:0}else if(sf.pl==='na'){gF.push('Prejuízo em 12 meses');g-=1}
 if(roe!=null){gF.push('ROE '+pct(roe)+(roe>100?' (patrimônio pequeno por recompras)':''));g+=roe>=15?1:roe<8?-1:0}
 if(roic!=null){gF.push('ROIC '+pct(roic));g+=roic>=12?1:roic<6?-1:0}
 if(fy!=null){gF.push('Caixa livre '+pct(fy)+' do valor');g+=fy>=5?1:fy<0?-1:0}
 if(dl!=null){gF.push(dl<=0?'Caixa líquido':'Dívida '+fmt(dl,1)+'x EBITDA');if(dl>3.5){g-=2;riscos.push('Dívida líquida de '+fmt(dl,1)+'x o EBITDA de 12 meses, acima do teto de 3,5x.')}}
 const mm=N(r.dist_mm200_pct),mo=N(r.momentum_12_1),rs=N(r.rsi_14);let l=0;const lF=[];
 if(mm!=null){lF.push('MM200 '+sinal(mm,1));l+=mm>0&&mm<25?1:mm<=-8||mm>=30?-1:0}if(mo!=null){lF.push('Momentum '+sinal(mo,1));l+=mo>2?1:mo<-10?-1:0}if(rs!=null){lF.push('RSI '+fmt(rs,0));l+=rs>=45&&rs<=68?1:rs>=72||rs<=30?-1:0}
 if(m>35)riscos.push('P/L de '+fmt(m,1)+'x embute muito crescimento.');if(sf.pl==='na')riscos.push('Prejuízo em 12 meses.');if(fy!=null&&fy<0)riscos.push('Caixa livre negativo em 12 meses.');if(cr!=null&&cr<-10)riscos.push('Lucro caiu '+fmt(-cr,0)+'% em 12 meses.');if(mo!=null&&mo<-10)riscos.push('Queda de '+fmt(-mo,0)+'% em 12 meses.');if(rs>=70)riscos.push('RSI esticado ('+fmt(rs,0)+').');
 const gV=g>=3?'Favorável':g<=0?'Cautela':'Neutro',lV=l>=2&&!(mm<0)?'Favorável':l<=-1?'Cautela':'Neutro',mV=riscos.length>=3?'Cautela':riscos.length===2?'Neutro':'Favorável',emp=r.empresa||r.company_name||k,se=r.setor||r.sector||'';
 return {ticker:k,empresa:emp,setor:se,preco:px,moeda:'US$',precoEm:q?.at||r.updated_at||null,precoFonte:q?.fonte||null,tecnicoEm:r.tecnicos_em||null,balanco:r.fiscal?.ate||null,
  raw:{...r,ticker:k,mercado1697:'US',empresa:emp,setor:se,preco_referencia:base,graham_pts:g,graham_veredito:gV,livermore_pts:l},
  graham:{veredito:gV,pts:g,fatos:gF},livermore:{veredito:lV,pts:l,fatos:lF},munger:{veredito:mV,riscos:riscos.length?riscos:['Sem alerta numérico nos dados carregados.']}};
}
const ehTkUS=t=>/^[A-Z]{1,5}(?:[.-][A-Z])?$/.test(String(t||'').trim().toUpperCase());let usDuelo=0;
/** Base americana e fichas da SEC: carregam uma vez, só quando o Duelo pede. */
function garantirDueloUS(l){if(!l.some(ehTkUS))return Promise.resolve(false);const D=w.DiarioDados,falta=!st.usRows?.length||!D?._cache?.sec12;if(!falta||Date.now()-usDuelo<60000)return Promise.resolve(false);usDuelo=Date.now();
 return Promise.all([st.usRows?.length?null:carregarUS(false),D?.carregarFiscalUS?.()]).catch(()=>null).then(()=>{try{d.dispatchEvent(new CustomEvent('diario:duelo-pronto'))}catch(_){}return true})}
function avaliarTecnico(tk){
 const k=String(tk||'').trim().toUpperCase(),t=pedirTecnico(k);if(t.estado!=='ok')return null;
 let lPts=0;const lFatos=['MM200 '+sinal(t.mm200,1)];lPts+=t.mm200>0&&t.mm200<25?1:t.mm200<=-8||t.mm200>=30?-1:0;
 if(t.momentum!=null){lFatos.push('Momentum 12-1 '+sinal(t.momentum,1));lPts+=t.momentum>2?1:t.momentum<-10?-1:0}
 if(t.rsi!=null){lFatos.push('RSI '+fmt(t.rsi,0));lPts+=t.rsi>=45&&t.rsi<=68?1:t.rsi>=72||t.rsi<=30?-1:0}
 return {ticker:k,empresa:'',setor:'',preco:t.preco,moeda:t.moeda,soTecnico:true,
  graham:{veredito:'Sem dados',pts:null,fatos:['Fora da base de fundamentos dos Rankings: sem P/L, ROE e margem para comparar']},
  livermore:{veredito:lPts>=2&&!(t.mm200<0)?'Favorável':lPts<=-1?'Cautela':'Neutro',pts:lPts,fatos:lFatos},munger:{veredito:'Sem dados',riscos:[]}};
}
function tickersBase(){return (st.rows?.rows||[]).map(r=>String(r.ticker||'').toUpperCase()).filter(Boolean).sort()}
function estadoDuelo(tk){const k=String(tk||'').trim().toUpperCase(),t=tecCache.get(k);return t?t.estado:'carregando'}
/* v1696: posições com peso (em % da carteira) e com o setor da mesma base do Duelo, para comparar maçã com maçã. */
function carteiraSetores(calc){
 let c=calc;try{c=c||(typeof w.carCalc==='function'?w.carCalc():null)}catch(_){c=null}
 return [...(c?.BR?.pos||[]),...(c?.US?.pos||[])].map(p=>{const tk=String(p.tk||'').toUpperCase(),s=st.rows?.map?.get?.(tk)?.setor||st.usRows?.find?.(x=>String(x.ticker||'').toUpperCase()===tk)?.sector||p.setor||'';return {...p,setor:s}});
}
/** v1696: preço de agora dos ativos do Conselho, antes de mostrar ou de gerar o PDF. */
function precosAgora(tks){const D=dd1652(),l=[...new Set((tks||[]).map(t=>String(t||'').trim().toUpperCase()).filter(Boolean))];if(!D?.garantirPrecos||!l.length||w.DIARIO_DEMO)return Promise.resolve(false);return Promise.resolve(D.garantirPrecos(l)).catch(()=>false)}
function dueloAtivos(t1,t2){
 void garantirDueloUS([t1,t2]);const um=t=>avaliarAtivo(t)||(ehTkUS(t)?avaliarUS(t)||(st.usLoading?null:avaliarTecnico(t)):avaliarTecnico(t)),a=um(t1),b=um(t2);
 if(!a||!b){const falta=[[t1,a],[t2,b]].filter(x=>!x[1]).map(([t])=>{const k=String(t||'').trim().toUpperCase(),h=tecCache.get(k);return {ticker:k,estado:h?h.estado:'carregando',motivo:h&&h.motivo||''}});return {pendente:falta}}
 // v1696: quem está em Cautela não leva vantagem; com os dois em Cautela não há vencedor.
 const win=(x,y)=>{if(x?.pts==null||y?.pts==null)return 'Sem comparação (falta fundamento)';if(x.pts===y.pts)return 'Empate';const v=x.pts>y.pts?x:y;return v.veredito==='Cautela'?'Nenhum (os dois em cautela)':v===x?a.ticker:b.ticker};
 let mkNota='Compare peso setorial na sua Carteira antes de escolher.';
 try{
  const calc=typeof w.carCalc==='function'?w.carCalc():null;
  const pos=carteiraSetores(calc);
  if(!pos.length)mkNota='Sua Carteira está vazia: cadastre as posições para comparar o peso por setor.';
  else{
   const pesoSetor=sec=>pos.filter(p=>String(p.setor||'').toLowerCase()===String(sec||'').toLowerCase()).reduce((s,p)=>s+(Number(p.peso)||0),0);
   const pa=pesoSetor(a.setor),pb=pesoSetor(b.setor);
   const jaA=pos.some(p=>String(p.tk||'').toUpperCase()===a.ticker),jaB=pos.some(p=>String(p.tk||'').toUpperCase()===b.ticker);
   if(pa!==pb)mkNota=(pa<pb?a.ticker:b.ticker)+' diversifica melhor sua carteira ('+a.setor+': '+fmt(pa,1)+'% vs '+b.setor+': '+fmt(pb,1)+'%).';
   else if(jaA!==jaB)mkNota=(jaA?b.ticker:a.ticker)+' traz um ativo novo que ainda não está na sua carteira.';
   else mkNota='Ambos têm exposição parecida na sua carteira atual ('+fmt(pa,1)+'%).';
  }
 }catch(_){}
 return {a,b,vencedorGraham:win(a.graham,b.graham),vencedorLivermore:win(a.livermore,b.livermore),markowitz:mkNota};
}
async function garantirDados(){await carregar();return briefing()}
/* v1697: a mesma linha dos Rankings EUA, com o preço único, para o duelo Brasil × EUA e a foto do relatório. */
async function linhaUS(tk){const t=String(tk||'').trim().toUpperCase();try{if(!st.usRows?.length)await carregarUS(false)}catch{}
 try{await w.DiarioDados?.carregarFiscalUS?.()}catch{}
 const r0=st.usRows?.find(x=>String(x?.ticker||'').toUpperCase()===t);if(!r0)return null;const r=w.DiarioDados?.certificarLinha?.(r0,'US')||r0,base=N(r.preco_referencia??r.preco??r.price);
 return {...r,ticker:t,mercado1697:'US',empresa:r.empresa||r.company_name||t,setor:r.setor||r.sector||'',preco_referencia:base,preco_justo:r.preco_justo??null}}
/* v1697: mediana do setor na mesma base dos Rankings, com o tamanho da amostra. */
function medianasSetor(tk){const t=String(tk||'').toUpperCase(),L=st.rows?.rows||[],r=L.find(x=>String(x.ticker||'').toUpperCase()===t)||null,us=!r&&st.usRows?.find(x=>String(x?.ticker||'').toUpperCase()===t);if(!r&&!us)return null;
 const se=x=>String(x.setor||x.sector||''),alvo=se(r||us);if(!alvo)return null;const g=(r?L:st.usRows).filter(x=>se(x)===alvo),md=k=>{const v=g.map(x=>N(x[k])).filter(x=>x!=null&&(k==='roe'||x>0)).sort((a,b)=>a-b);return v.length>=5?v.length%2?v[(v.length-1)/2]:(v[v.length/2-1]+v[v.length/2])/2:null};
 return {setor:alvo,n:g.length,pl:md('pl'),ev:md('ev_ebitda'),roe:md('roe')}}

function buscarLocal949(raw){
 const norm=x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase(),q=norm(raw).trim(),qClean=q.replace(/\//g,'');if(q.length<2)return [];
 const matches=(rows,tipo)=>rows.filter(r=>norm([r.ticker,r.empresa,r.company_name,r.nome,r.tipo,r.segmento,r.setor,r.sector].join(' ')).includes(q)).slice(0,5).map(r=>({tipo,id:r.ticker,tk:r.ticker,desc:r.empresa||r.company_name||r.nome||r.segmento||r.tipo||'Ficha do Ativo'}));
 const ts=teses();
 const usSeen=new Set(),usHits=[];
 for(const r of (st.usRows||[])){
  const tk=String(r.ticker||'').toUpperCase();if(!tk||ADR_MAP_1593[tk])continue;
  if(norm([tk,r.company_name,r.empresa,r.sector,r.setor].join(' ')).includes(q)){
   usSeen.add(tk);usHits.push({tipo:'us',id:tk,tk,desc:(r.company_name||r.empresa||r.sector||'Ação EUA')+' · EUA'});
   if(usHits.length>=6)break;
  }
 }
 if(usHits.length<6){
  for(const [tk,[nm,ex]] of Object.entries(US_EXTRA_1593)){
   if(usSeen.has(tk)||ADR_MAP_1593[tk])continue;
   if(norm(tk+' '+nm+' '+ex).includes(q)){usSeen.add(tk);usHits.push({tipo:'us',id:tk,tk,desc:nm+' · '+ex});if(usHits.length>=6)break;}
  }
 }
 const adrHits=Object.entries(ADR_MAP_1593).filter(([tk,v])=>norm(tk+' '+v.nome+' '+v.b3+' '+v.setor+' adr').includes(q)).slice(0,5).map(([tk,v])=>({tipo:'adr',id:tk,tk,desc:v.nome+(v.b3?' ('+v.b3+')':'')+' · ADR'}));
 const cmdHits=(w.DiarioCommoditiesFicha?.listarCatalogo?.()||[]).filter(c=>norm([c.id,c.simbolo,c.nome,c.classe,'commodity'].join(' ')).includes(q)).slice(0,5).map(c=>({tipo:'commodity',id:c.id,tk:c.simbolo,desc:c.nome+' · '+c.classe}));
 const fxHits=Object.entries(FX_MAP_1593).filter(([k,v])=>norm(k+' '+v.par+' '+v.nome+' moeda cambio forex').includes(q)||norm(k).includes(qClean)).slice(0,5).map(([k,v])=>({tipo:'moeda',id:k,tk:v.par,desc:v.nome+' · Moeda'}));
 const crHits=Object.entries(CRIPTO_MAP_1593).filter(([k,nm])=>norm(k+' '+nm+' cripto crypto').includes(q)).slice(0,5).map(([k,nm])=>({tipo:'cripto',id:k,tk:k,desc:nm+' · Cripto'}));
 const ixHits=Object.entries(INDICE_MAP_1593).filter(([k,nm])=>norm(k+' '+nm+' indice futuro').includes(q)).slice(0,5).map(([k,nm])=>({tipo:'indice',id:k,tk:k,desc:nm}));
 return [
  ...(Array.isArray(ts)?ts:[]).filter(t=>norm([t.tk,t.texto,t.criterios,t.riscos].join(' ')).includes(q)).slice(0,5).map(t=>({tipo:'tese',id:String(t.id),tk:t.tk,desc:t.status||'ativa'})),
  ...matches(st.rows?.rows||[],'acao'),
  ...usHits,
  ...adrHits,
  ...matches(st.fiis?.rows||[],'fii'),
  ...cmdHits,
  ...fxHits,
  ...crHits,
  ...ixHits
 ];
}
function prepararBusca949(tipo,id){
 st.q='';st.sub='visao';st.showJusto=false;
 if(tipo==='tese'){const t=teses().find(x=>String(x.id)===String(id));if(!t)return false;st.tk='';st.teseEdit={...t};st.tab='teses';return true}
 if(tipo==='commodity'){const cid=w.DiarioCommoditiesFicha?.resolverCommodity?.(id)||String(id||'').trim();if(!cid)return false;abrir(cid);st.tab='rankpro';st.rankTipo='commodity';st.fiiSel='';return true}
 const tk=String(id||'').trim().toUpperCase().replace(/\//g,'');
 if(tipo==='adr'){if(!/^[A-Z]{1,5}(\.[A-Z])?$/.test(tk))return false;abrir(tk);st.tab='rankpro';st.rankTipo='us';st.fiiSel='';return true}
 if(tipo==='us'){if(!/^[A-Z]{1,5}(\.[A-Z])?$/.test(tk))return false;abrir(tk);st.tab='rankpro';st.rankTipo='us';st.fiiSel='';return true}
 /* v1501/v1593: futuros, índices, moedas (incl. USD/BRL normalizado), cripto e tickers fora das bases. */
 if(tipo==='geral'||tipo==='moeda'||tipo==='cripto'||tipo==='indice'){if(!/^[A-Z0-9][A-Z0-9.\-]{0,11}$/.test(tk))return false;abrir(tk);st.tab='rankpro';if(st.rankTipo==='fiis'||st.rankTipo==='commodity')st.rankTipo='acoes';st.fiiSel='';return true}
 if(!/^[A-Z]{4}\d{1,2}$/.test(tk))return false;
 abrir(tk);st.tab='rankpro';st.rankTipo=tipo==='fii'?'fiis':'acoes';st.fiiSel=tipo==='fii'?tk:'';
 if((tipo==='fii'||tipo==='ativo')&&!st.fiis?.rows?.length)void carregarFiis(false);
 return true;
}
function garantirFiis(){return carregarFiis(false)}
function temDadosBusca(){return !!(st.rows?.rows?.length)}
/* v1429: preço justo do ativo exatamente como nos Rankings (linha já enriquecida com a CVM), para PDFs e Análises. */
function precoJustoAtivo(tk){const r=st.rows?.map?.get(String(tk||'').toUpperCase());if(!r)return null;
 const SI=w.DiarioScreenersInteligencia;
 const upside=r.justo&&r.preco>0?(r.justo/r.preco-1)*100:null;
 const margemSeguranca=SI?.calcMargemSeguranca?.(r.justo,r.preco)??null;
 return {graham:r.graham,bazin:r.bazin,gordon:r.gordon,proprio:r.proprio,precoJustoPB:r.precoJustoPB,justo:r.justo,preco:r.preco,
  upside,margemSeguranca,margem:margemSeguranca,motivoIndisponivel:r.motivoIndisponivel||null,periodo:r.valDin?.periodo||SI?.periodoIndicador?.(r,'justo')||'12M (TTM)',metodo:r.valDin?.metodoLabel||null}}
w.DiarioAnalisesPlus={sincronizarMesas:sincronizarMesas1752,ativoAberto:()=>!!(st.tk&&st.tab!=='guia'),precoJustoAtivo,calcularRankingsV1519,bt19AparicoesAtivo,view,enter,abrir,briefing,carregarUS,estadoUS,avaliarAtivo,dueloAtivos,precosAgora,linhaUS,medianasSetor,carteiraSetores,estadoDuelo,tickersBase,garantirDados,garantirFiis,temDadosBusca,buscarLocal949,prepararBusca949,abrirFicha,carregarCvmReleases,carregarConsensoBtc,carregarFichasExtras,aplicaProfit,rowsMap:()=>st.rows?.map||null,paresAtivo:tk=>{const r=st.rows?.map?.get(String(tk||'').toUpperCase());return r?paresB3(r):[]},/* v1767: os mesmos pares da ficha, para a Áurea */TABS:['rankpro','radar','teses','guia','ativo']};
/* v1525 — trazidos do Screener antigo (sem botão desde a v1520) para os Rankings, sem duplicar o que já existe aqui:
 * Top 10 auditado (só entra empresa com documento CVM/SEC, datas e linhagem conferidos) com PDF,
 * seleção de até 10 ativos para o PDF comparativo, lista de observação (★) e filtro de custódia.
 * Dados e PDFs vêm dos mesmos motores do Screener (DiarioScreeners, DiarioScreenersTop10, DiarioScreenersRelatorio). */
const T10={br:{},us:{}},K_SEL='dt-rank-sel-v1525',SEL_MAX=10;
function selLer(){try{const v=JSON.parse(localStorage.getItem(K_SEL)||'{}');return {br:Array.isArray(v.br)?v.br.slice(0,SEL_MAX):[],us:Array.isArray(v.us)?v.us.slice(0,SEL_MAX):[]}}catch{return {br:[],us:[]}}}
function selGravar(v){try{localStorage.setItem(K_SEL,JSON.stringify(v))}catch{}}
const mktDe=tk=>/^[A-Z]{4}\d{1,2}$/.test(String(tk||''))?'br':'us';
function obsLista(){try{return w.DiarioScreeners?.observados?.()||[]}catch{return []}}
function carteiraSet(){try{return new Set((w.DiarioScreeners?.holdings?.()||[]).map(p=>String(p.ticker||p).toUpperCase()))}catch{return new Set()}}
function custodiaOk(tk,c,cart,obs){return c==='carteira'?cart.has(tk):c==='fora'?!cart.has(tk):c==='observados'?obs.has(tk):true}
function abaixoOk(r,k){const v=k==='justo'?r.justo:r[k];return v>0&&r.preco>0&&v>r.preco}
function acoes1525(tk){
 const m=mktDe(tk),on=obsLista().includes(tk),sel=selLer()[m],noSel=sel.includes(tk),cheio=!noSel&&sel.length>=SEL_MAX;
 return '<div class="ap-bar ap-acoes1525" style="gap:8px;flex-wrap:wrap;margin:0 0 10px">'+
  '<button type="button" class="btn s" data-ap-obs="'+E(tk)+'" aria-pressed="'+on+'" style="min-height:40px">'+(on?'★ Observando':'☆ Observar')+'</button>'+
  '<button type="button" class="btn s" data-ap-sel="'+E(tk)+'" aria-pressed="'+noSel+'"'+(cheio?' disabled title="A seleção aceita até 10 ativos"':'')+' style="min-height:40px">'+(noSel?'✓ Na seleção do PDF':'+ Seleção do PDF')+' <small class="ap-mut" style="font-variant-numeric:tabular-nums">('+sel.length+'/'+SEL_MAX+')</small></button></div>';
}
function selBarra1525(m){
 const sel=selLer()[m],x=T10[m];if(!sel.length)return '';
 return '<section class="ap-card ap-sel1525" aria-label="Seleção para o PDF" style="margin:10px 0"><div class="ap-bar" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><div><b>Seleção para o PDF</b> <span class="ap-mut" style="font-variant-numeric:tabular-nums">'+sel.length+' / '+SEL_MAX+' ativos</span></div>'+
  '<button type="button" class="btn" data-ap-selpdf="'+m+'"'+(x.selBusy?' disabled':'')+' style="min-height:40px">'+(x.selBusy?'Preparando PDF…':sel.length===2?'PDF comparativo (2 ativos)':'Gerar PDF da seleção')+'</button></div>'+
  '<div class="ap-chips" style="margin-top:8px">'+sel.map(tk=>'<button type="button" data-ap-selrm="'+E(tk)+'" aria-label="Tirar '+E(tk)+' da seleção" style="min-height:40px"><b>'+E(tk)+'</b> <span aria-hidden="true">×</span></button>').join('')+'</div>'+
  '<p class="ap-mut" style="margin:6px 0 0">O PDF traz nota, contribuições, fontes e o que conferir de cada ativo. Com 2 ativos vira o comparativo do Duelo. Adicione pela página do ativo.</p>'+
  (x.selMsg?'<p class="ap-mut" role="status">'+E(x.selMsg)+'</p>':'')+'</section>';
}
async function t10Carregar(m,forcar){
 const x=T10[m];if(x.busy)return;if(x.data&&!forcar)return;
 const fn=w.DiarioScreeners?.top10;if(typeof fn!=='function'){x.err='Motor do Top 10 indisponível nesta versão.';render();return}
 x.busy=true;x.err='';render();
 try{x.data=await fn(m,!!forcar)}catch(e){x.err=String(e?.message||e).slice(0,180)}finally{x.busy=false;render()}
}
function t10Html(m){
 const x=T10[m],alg=w.DiarioScreenersTop10,top=x.data;
 let corpo='';
 if(x.busy&&!top)corpo='<p class="ap-mut">Conferindo documentos e notas do catálogo…</p>';
 else if(!top)corpo='<p class="ap-mut"'+(x.err?' role="alert"':'')+'>'+E(x.err||'Abra para montar o ranking com a base pública (uma consulta, sem monitoramento contínuo).')+'</p>'+(x.err?'<button type="button" class="btn s" data-ap-t10rf="'+m+'" style="min-height:40px">Tentar de novo</button>':'');
 else{
  let ranks=null;try{ranks=alg?.generate(m,top.rows||[],w.DiarioScreenersInteligencia,top.medians)}catch(e){x.err=String(e?.message||e).slice(0,180)}
  const found=Number(top.coverage?.com_score||0),total=Number(top.total||(top.universe_rows||[]).length||0),abre=m==='br'?'data-ap-ativo':'data-ap-usabrir';
  corpo=!ranks?'<p class="ap-mut" role="alert">'+E(x.err||'Não foi possível montar o Top 10.')+'</p>':!ranks.entries.length?'<p class="ap-mut">Nenhuma empresa passou na conferência de documentos agora: '+fmt(found,0)+' de '+fmt(total,0)+' têm nota. Elas ficam fora até os fundamentos serem validados.</p>':
   '<ol class="ap-t10" style="list-style:none;margin:0;padding:0">'+ranks.entries.map(it=>{const dg=it.diagnosis,r=it.row,obs=dg.parts.filter(p=>p.score!==null).sort((a,b)=>b.points/b.weight-a.points/a.weight).slice(0,2).map(p=>p.name+': '+fmt(p.points/10,1)+'/'+fmt(p.weight/10,1)).join(' · ');
    return '<li style="display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:10px;align-items:start;padding:8px 0;border-top:1px solid var(--bd)"><b style="font-variant-numeric:tabular-nums">'+String(it.rank).padStart(2,'0')+'</b>'+
     '<div style="min-width:0"><button type="button" class="ap-link" '+abre+'="'+E(r.ticker)+'"><b>'+E(r.ticker)+'</b></button> <small class="ap-mut">'+E(dg.company||'')+'</small><div class="ap-mut" style="font-size:12.5px">Por que entrou: '+E(obs||'critérios calculados')+'</div><div class="ap-mut" style="font-size:12.5px">A conferir: '+E(it.caution||'—')+'</div></div>'+
     '<b style="font-variant-numeric:tabular-nums;text-align:right">'+fmt(it.score,0)+'<small class="ap-mut"> / 100</small></b></li>'}).join('')+'</ol>'+
   '<p class="ap-mut" style="margin-top:6px">'+ranks.entries.length+' empresas aprovadas; '+fmt(found,0)+' com nota entre '+fmt(total,0)+' ativos da base. '+E(ranks.reason||'')+' Nota verificável não é recomendação de compra.</p>'+
   (top._historical_cache?'<p class="ap-mut" role="alert">Base em modo histórico: o PDF homologado do Top 10 fica indisponível até atualizar.</p>':'')+
   '<div class="ap-bar" style="gap:8px;flex-wrap:wrap;margin-top:8px"><button type="button" class="btn s" data-ap-t10pdf="'+m+'"'+(x.pdfBusy||top._historical_cache?' disabled':'')+' style="min-height:40px">'+(x.pdfBusy?'Gerando…':'PDF do Top 10')+'</button><button type="button" class="btn s" data-ap-t10rf="'+m+'"'+(x.busy?' disabled':'')+' style="min-height:40px">'+(x.busy?'Atualizando…':'Atualizar')+'</button></div>'+
   (x.pdfMsg?'<p class="ap-mut" role="status">'+E(x.pdfMsg)+'</p>':'');
 }
 return '<details class="ap-card ap-t10box" id="ap-t10-'+m+'" data-ap-t10="'+m+'"'+(x.open?' open':'')+' style="margin-top:12px"><summary style="cursor:pointer;min-height:40px;display:flex;align-items:center;justify-content:space-between;gap:8px"><span><b>Top 10 auditado</b> <small class="ap-mut">'+(m==='br'?'documento CVM':'formulário SEC')+', datas e linhagem conferidos</small></span></summary>'+corpo+'</details>';
}
/* Só a abertura feita pelo usuário carrega: o render recria o <details> aberto e dispara outro "toggle". */
d.addEventListener('toggle',ev=>{const dt=ev.target;if(!dt?.matches?.('#ap-root [data-ap-t10]'))return;const m=dt.dataset.apT10,x=T10[m];if(!x||x.open===dt.open)return;x.open=dt.open;if(dt.open&&!x.data&&!x.err)void t10Carregar(m,false)},true);
async function rowsSnapshot(m,tks){
 const snap=await w.DiarioScreeners.top10(m,false),uni=snap?.universe_rows||snap?.rows||[],map=new Map(uni.map(r=>[String(r.ticker||'').toUpperCase(),r]));
 return {snap,rows:tks.map(t=>map.get(t)).filter(Boolean)};
}
d.addEventListener('click',async ev=>{
 const t=ev.target.closest?.('[data-ap-obs],[data-ap-sel],[data-ap-selrm],[data-ap-selpdf],[data-ap-t10pdf],[data-ap-t10rf]');
 if(!t||!t.closest('#ap-root')||t.disabled)return;const ds=t.dataset;
 if(ds.apObs){const tk=ds.apObs;if(typeof w.DiarioScreeners?.alternaObs==='function'){w.DiarioScreeners.alternaObs(tk);render()}return}
 if(ds.apSel||ds.apSelrm){const tk=ds.apSel||ds.apSelrm,m=mktDe(tk),v=selLer();const l=v[m];const i=l.indexOf(tk);if(i>=0)l.splice(i,1);else if(l.length<SEL_MAX)l.push(tk);selGravar(v);T10[m].selMsg='';render();return}
 if(ds.apT10rf){void t10Carregar(ds.apT10rf,true);return}
 if(ds.apT10pdf||ds.apSelpdf){
  const m=ds.apT10pdf||ds.apSelpdf,x=T10[m],ehTop=!!ds.apT10pdf,R=w.DiarioScreenersRelatorio;
  if(!R?.share){x[ehTop?'pdfMsg':'selMsg']='Gerador de PDF indisponível nesta versão.';render();return}
  const ticket=w.DiarioPDFiOS?.prepare?.();x[ehTop?'pdfBusy':'selBusy']=true;x[ehTop?'pdfMsg':'selMsg']='';render();
  try{
   if(ehTop){
    const top=x.data,ranking=top&&w.DiarioScreenersTop10?.generate(m,top.rows||[],w.DiarioScreenersInteligencia,top.medians);
    if(!ranking?.entries?.length)throw Error('Nenhuma empresa aprovada na conferência para o PDF.');
    const rows=ranking.entries.map(e=>e.row);
    const res=await R.share(m.toUpperCase(),rows,{automatic:true,requireVerified:true,universe:top.total||0,scored:top.coverage?.com_score||0,method:ranking.reason,snapshot:top.last_update||null,medians:top.medians||null,yieldAceitavel:.07},ticket);
    if(!res?.cancelled)x.pdfMsg='PDF do Top 10 pronto: '+rows.length+' empresas, '+res.pages+' páginas.';
   }else{
    const sel=selLer()[m],{rows}=await rowsSnapshot(m,sel);
    if(rows.length!==sel.length){const falta=sel.filter(tk=>!rows.some(r=>String(r.ticker).toUpperCase()===tk));throw Error('Sem fundamentos na base pública: '+falta.join(', ')+'. Tire da seleção para gerar o PDF.')}
    const res=await R.share(m.toUpperCase(),rows,{yieldAceitavel:.07,comparativo:rows.length===2},ticket);
    if(!res?.cancelled)x.selMsg='PDF pronto com '+res.pages+' páginas.'+(res.downloaded?' Abra em Arquivos/Downloads para compartilhar.':'');
   }
  }catch(e){ticket?.close?.();x[ehTop?'pdfMsg':'selMsg']='Não foi possível gerar o PDF: '+String(e?.message||e).slice(0,170)}
  finally{x[ehTop?'pdfBusy':'selBusy']=false;render()}
 }
});
{const va=viewAtivo,vu=viewUsAtivo;
 viewAtivo=function(){const h=va.apply(this,arguments);return st.tk&&st.rows?.map?.get(st.tk)?acoes1525(st.tk)+h:h};
 viewUsAtivo=function(r){const h=vu.apply(this,arguments);return r?.ticker?acoes1525(String(r.ticker).toUpperCase())+h:h};}
})(window,document);
