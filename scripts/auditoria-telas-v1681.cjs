#!/usr/bin/env node
/* v1681 — Auditoria de todas as telas e sub-abas (modo demonstração), no PC (1440×900) ou celular (390×844).
 * Uso: node scripts/auditoria-telas-v1681.cjs <pc|cel> <dark|claro> [pasta de saída]
 * Lista: rolagem lateral, caixa estourada, texto cortado/sobreposto, contraste, toque < 40 px, salto (CLS), travada
 * (tarefa > 50 ms) e o que continua se redesenhando com a tela parada. Salva um .json e uma foto por tela.
 * Se o Chrome não for o do Playwright: CHROMIUM_PATH=/usr/bin/google-chrome. */
const fs=require('fs'),http=require('http'),path=require('path');const {chromium}=require('playwright');
const root=path.join(__dirname,'..');
const probe=String.raw`window.__P=(()=>{
 const nm=e=>{if(!e||!e.tagName)return'?';return e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+[...e.classList].slice(0,3).map(c=>'.'+c).join('')};
 const cad=e=>{const a=[];let x=e;for(let i=0;i<3&&x&&x!==document.body;i++){a.unshift(nm(x));x=x.parentElement}return a.join(' > ')};
 const S={ls:[],lt:[],an:new Map(),mu:new Map(),rend:0};
 try{new PerformanceObserver(l=>{for(const e of l.getEntries()){if(e.hadRecentInput)continue;S.ls.push({t:e.startTime,v:e.value,n:(e.sources||[]).slice(0,3).map(s=>cad(s.node?.nodeType===1?s.node:s.node?.parentElement))})}}).observe({type:'layout-shift',buffered:false})}catch{}
 try{new PerformanceObserver(l=>{for(const e of l.getEntries())S.lt.push({t:e.startTime,d:e.duration})}).observe({type:'longtask',buffered:false})}catch{}
 document.addEventListener('animationstart',e=>{const k=e.animationName+' @ '+nm(e.target);S.an.set(k,(S.an.get(k)||0)+1)},true);
 for(const t of [window,document])t.addEventListener('diario:render',()=>{S.rend++});
 new MutationObserver(ms=>{for(const m of ms){if(m.type!=='childList')continue;let n=0;for(const x of m.removedNodes)if(x.nodeType===1)n+=1+x.querySelectorAll('*').length;if(n<25)continue;const k=cad(m.target);const o=S.mu.get(k)||{x:0,n:0};o.x++;o.n+=n;S.mu.set(k,o)}}).observe(document.documentElement,{childList:true,subtree:true});
 const vis=e=>{if(e.checkVisibility&&!e.checkVisibility({contentVisibilityAuto:true,opacityProperty:true,visibilityProperty:true}))return null;const r=e.getBoundingClientRect();if(r.width<1||r.height<1)return null;const c=getComputedStyle(e);if(c.visibility==='hidden'||c.display==='none'||+c.opacity===0)return null;return r};
 const rolavel=e=>{let x=e.parentElement;while(x&&x!==document.body){const c=getComputedStyle(x);if(/(auto|scroll|hidden|clip)/.test(c.overflowX))return x;x=x.parentElement}return null};
 function layout(){
  const R=document.querySelector('#app:not(.v503-fantasma)')||document.body,vw=document.documentElement.clientWidth,o={sx:document.documentElement.scrollWidth-vw,fora:[],explode:[],corte:[],sobre:[],estreito:[],graf:[],vazio:[],toque:[],contraste:[]};
  const CARD='.card,.v4-card,.ui-card,.ap-card,.fc-card,.tile,.dt393-card,.dt393-tile,.ui-kpi,.kpi-card,.dt962-pill,.pane,button,.btn,td,th,[class*=card],[class*=chip],[class*=pill],[class*=kpi]';
  const add=(a,s)=>{if(a.length<40&&!a.includes(s))a.push(s)};
  let i=0;
  for(const e of R.querySelectorAll('*')){ if(++i>9000)break; if(e.closest('svg')&&e.tagName.toLowerCase()!=='svg')continue; const r=vis(e);if(!r)continue;const c=getComputedStyle(e);
   if(r.right>vw+2&&c.position!=='fixed'&&!rolavel(e))add(o.fora,cad(e)+' +'+Math.round(r.right-vw));
   if(e.matches(CARD)&&!/(auto|scroll|hidden|clip)/.test(c.overflowX+c.overflowY)){for(const f of e.children){const q=vis(f);if(!q)continue;const p=getComputedStyle(f).position;if(p==='absolute'||p==='fixed')continue;const dx=Math.max(q.right-r.right,r.left-q.left),dy=q.bottom-r.bottom;if(dx>3||dy>4){add(o.explode,cad(e)+' <- '+nm(f)+' dx'+Math.round(dx)+' dy'+Math.round(dy)+' "'+(f.textContent||'').trim().slice(0,24)+'"');break}}
    if(e.scrollWidth>e.clientWidth+4&&e.clientWidth>0&&c.display!=='inline')add(o.explode,cad(e)+' conteudo '+e.scrollWidth+'>'+e.clientWidth+' "'+(e.textContent||'').trim().slice(0,24)+'"')}
   const folha=!e.children.length&&(e.textContent||'').trim().length>1;
   if(folha&&/(hidden|clip)/.test(c.overflowX)&&e.scrollWidth>e.clientWidth+2&&e.clientWidth>4)add(o.corte,cad(e)+' "'+e.textContent.trim().slice(0,30)+'" '+e.scrollWidth+'>'+e.clientWidth);
   if(folha&&r.width<30&&r.height>70&&e.textContent.trim().length>5)add(o.estreito,cad(e)+' "'+e.textContent.trim().slice(0,20)+'"');
   if(/^(svg|canvas)$/i.test(e.tagName)&&r.width>120&&r.height>60){const ar=r.width/r.height;if(r.height>620||ar>9||ar<.45)add(o.graf,cad(e)+' '+Math.round(r.width)+'x'+Math.round(r.height))}
   if(e.matches('.card,.v4-card,.ui-card,.ap-card')&&r.height>140&&(e.innerText||'').trim().length<4&&!e.querySelector('svg,canvas,img,iframe,video'))add(o.vazio,cad(e)+' '+Math.round(r.height));
   if(vw<=900&&e.matches('button,summary,.btn,[role=button]')&&r.height<38&&r.height>4){const af=getComputedStyle(e,'::after');if(!(af.content!=='none'&&af.position==='absolute'))add(o.toque,nm(e)+' '+Math.round(r.height)+' "'+(e.textContent||'').trim().slice(0,16)+'"')}
  }
 
  const P=v=>{const m=/rgba?\(([^)]+)\)/.exec(v);if(!m)return null;const a=m[1].split(/[ ,\/]+/).map(Number);return[a[0],a[1],a[2],a[3]==null?1:a[3]]};const L=c=>{const f=x=>{x/=255;return x<=.03928?x/12.92:((x+.055)/1.055)**2.4};return .2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2])};
  let ct=0;for(const e of R.querySelectorAll('*')){if(ct++>9000)break;if(e.closest('svg,option,select'))continue;let t='';for(const n of e.childNodes)if(n.nodeType===3)t+=n.textContent;t=t.trim();if(t.length<2)continue;const r=vis(e);if(!r)continue;const c=getComputedStyle(e);let f=P(c.webkitTextFillColor)||P(c.color);if(!f||f[3]<.1)continue;let bg=null,x=e,ac=[],op=1,img=false;while(x&&x!==document.documentElement.parentNode){const s=getComputedStyle(x);op*=+s.opacity;if(s.backgroundImage!=='none'){const g=[...s.backgroundImage.matchAll(/rgba?\([^)]+\)/g)].map(m=>P(m[0]));if(/url\(/.test(s.backgroundImage)){img=true;break}if(g.length){ac.push(g[0])}}const b=P(s.backgroundColor);if(b&&b[3]>0){ac.push(b);if(b[3]>=.99)break}x=x.parentElement}if(img)continue;let q=[29,30,34];for(const b of ac.reverse())q=[0,1,2].map(i=>b[i]*b[3]+q[i]*(1-b[3]));const al=f[3]*op;const tx=[0,1,2].map(i=>f[i]*al+q[i]*(1-al));const a=L(tx),b=L(q),k=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);if(k<(parseFloat(c.fontSize)>=18?2.6:3.4))add(o.contraste,cad(e)+' '+k.toFixed(1)+' "'+t.slice(0,22)+'" '+c.color+' em '+q.map(Math.round))}
  /* v1711: título da coluna fora da reta do conteúdo (tabela e grade de linhas com cabeçalho) */
  o.tabela=[];const tx=e=>{const g=document.createRange();g.selectNodeContents(e);const r=[...g.getClientRects()].filter(q=>q.width>1&&q.height>1);return r.length?{l:Math.min(...r.map(q=>q.left)),r:Math.max(...r.map(q=>q.right))}:null};
  const confere=(dono,cab,linhas)=>{for(let c=0;c<cab.length;c++){const h=cab[c]&&(cab[c].textContent||'').trim()&&vis(cab[c])?tx(cab[c]):null;if(!h)continue;const ds=linhas.map(l=>l[c]).filter(e=>e&&(e.textContent||'').trim()&&!e.querySelector('input,select')&&vis(e)).map(tx).filter(Boolean);if(!ds.length)continue;const med=f=>{const a=ds.map(f).sort((x,y)=>x-y);return a[a.length>>1]};const e=med(d=>Math.abs(d.l-h.l)),d=med(d=>Math.abs(d.r-h.r)),m=med(d=>Math.abs((d.l+d.r)-(h.l+h.r))/2);if(Math.min(e,d,m)>4)add(o.tabela,cad(dono)+' col '+(c+1)+' "'+cab[c].textContent.trim().slice(0,22)+'" fora '+Math.round(Math.min(e,d,m))+'px')}};
  o.nTab=0;for(const t of R.querySelectorAll('table')){if(!vis(t))continue;const cr=[...t.rows].find(r=>r.querySelector('th')&&r.cells.length>1);if(!cr||[...cr.cells].filter(x=>x.tagName==='TH').length<2)continue;o.nTab++;confere(t,[...cr.cells],[...t.rows].filter(r=>r!==cr&&r.cells.length===cr.cells.length&&![...r.cells].some(x=>x.colSpan>1)).slice(0,12).map(r=>[...r.cells]))}
  /* textos irmãos sobrepostos */
  const fs=[...R.querySelectorAll('b,strong,small,span,em,p,h1,h2,h3,h4,label,button')].filter(e=>!e.children.length&&(e.textContent||'').trim().length>1&&!e.closest('svg')).slice(0,2500).map(e=>[e,vis(e)]).filter(x=>x[1]&&x[1].bottom>0);
  for(let a=0;a<fs.length;a++)for(let b=a+1;b<Math.min(fs.length,a+7);b++){const[p,x]=fs[a],[q,y]=fs[b];if(p.contains(q)||q.contains(p))continue;const w=Math.min(x.right,y.right)-Math.max(x.left,y.left),h=Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top);if(w>6&&h>6&&getComputedStyle(p).position!=='absolute'&&getComputedStyle(q).position!=='absolute')add(o.sobre,cad(p)+' "'+p.textContent.trim().slice(0,16)+'" x "'+q.textContent.trim().slice(0,16)+'"')}
  return o}
 function zera(){S.ls.length=0;S.lt.length=0;S.an.clear();S.mu.clear();S.rend=0}
 function vivo(){return{cls:+S.ls.reduce((a,x)=>a+x.v,0).toFixed(4),lsN:S.ls.length,ls:[...S.ls].sort((a,b)=>b.v-a.v).slice(0,4).map(x=>x.v.toFixed(3)+' '+x.n.join(' | ')),lt:S.lt.length,ltMax:Math.round(Math.max(0,...S.lt.map(x=>x.d))),ltSum:Math.round(S.lt.reduce((a,x)=>a+x.d,0)),rend:S.rend,mu:[...S.mu].sort((a,b)=>b[1].n-a[1].n).slice(0,6).map(([k,v])=>k+' x'+v.x+' ('+v.n+' nós)'),an:[...S.an].sort((a,b)=>b[1]-a[1]).slice(0,6).map(([k,v])=>k+' x'+v)}}
 return{layout,zera,vivo,nm,cad,S}})();
`;
const T={'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.json':'application/json','.webmanifest':'application/manifest+json'};
const [,,modo='pc',tema='dark',saida=path.join(require('os').tmpdir(),'auditoria-'+modo+'-'+tema)]=process.argv;
(async()=>{
 const srv=http.createServer((q,s)=>{const p=decodeURIComponent(new URL(q.url,'http://x').pathname);const f=path.join(root,p==='/'?'index.html':p);if(!f.startsWith(root)||!fs.existsSync(f)||!fs.statSync(f).isFile()){s.writeHead(404);return s.end()}s.setHeader('Content-Type',T[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(s)});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+srv.address().port;
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
 const ctx=await b.newContext(modo==='pc'?{viewport:{width:1440,height:900}}:{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'});
 await ctx.addInitScript(t=>{try{localStorage.setItem('diario-theme',JSON.stringify(t))}catch{}},tema==='claro'?'light':'dark');
 await ctx.route('**/*',r=>{const u=r.request().url();return u.startsWith(base)||u.startsWith('data:')||u.startsWith('blob:')?r.continue():r.abort()});
 const p=await ctx.newPage();const erros=new Map();p.on('pageerror',e=>{const k=(e.message+' '+(e.stack||'').split('\n')[1]).slice(0,220);erros.set(k,(erros.get(k)||0)+1)});p.on('dialog',d=>d.dismiss().catch(()=>{}));
 await p.goto(base+'/?demo=1');await p.locator('#splash').waitFor({state:'hidden',timeout:30000}).catch(()=>{});await p.waitForTimeout(1500);await p.evaluate(probe);
 const out=[];const shots=saida+'-shots';fs.mkdirSync(shots,{recursive:true});
 const mede=async(nome,ms=2500)=>{const nav=await p.evaluate(()=>__P.vivo());await p.evaluate(()=>__P.zera());await p.waitForTimeout(ms);const vivo=await p.evaluate(()=>__P.vivo());const abriu=await p.evaluate(()=>{let n=0;const R=document.querySelector('#app:not(.v503-fantasma)');for(const x of R.querySelectorAll('details:not([open])')){if(n++<40)x.open=true}return n});await p.waitForTimeout(250);const lay=await p.evaluate(()=>__P.layout());const alt=await p.evaluate(()=>document.documentElement.scrollHeight);out.push({nome,alt,nav,vivo,lay});await p.screenshot({path:shots+'/'+nome.replace(/[^\w>-]+/g,'_').slice(0,80)+'.png'}).catch(()=>{});};
 const abas=()=>p.evaluate(()=>{const R=document.querySelector('#app:not(.v503-fantasma)');if(!R)return[];const L=[];for(const e of R.querySelectorAll('[role=tablist] [role=tab],nav button,.seg button,.cqtabs button,[class*=subtabs] button,[class*=-tabs] button')){const r=e.getBoundingClientRect();if(r.width<2||r.height<2)continue;const t=(e.textContent||'').trim().replace(/\s+/g,' ').slice(0,28);if(!t||L.some(x=>x.t===t))continue;const g=e.parentElement;L.push({t,g:__P.nm(g),on:e.matches('.on,.active,[aria-selected=true],[aria-current]')})}return L});
 const clica=t=>p.evaluate(t=>{const R=document.querySelector('#app:not(.v503-fantasma)');const e=[...R.querySelectorAll('[role=tablist] [role=tab],nav button,.seg button,.cqtabs button,[class*=subtabs] button,[class*=-tabs] button')].find(e=>(e.textContent||'').trim().replace(/\s+/g,' ').slice(0,28)===t&&e.getBoundingClientRect().width>1);if(!e)return false;e.click();return true},t);
 const vai=async r=>{await p.evaluate(()=>__P.zera());await p.evaluate(r=>DiarioRotas.navigate(r),r);await p.waitForTimeout(1100)};
 const rotas=['home','dia','ops','mercado','analises','carteiras','estudos','imposto','mais','term'];
 for(const r of rotas){try{await vai(r);await mede(r);const A=(await abas()).filter(a=>!a.on);
   for(const a of A.slice(0,16)){await vai(r);await p.evaluate(()=>__P.zera());if(!await clica(a.t))continue;await p.waitForTimeout(900);const n=r+'>'+a.t;await mede(n,1500);
     const B=(await abas()).filter(x=>!x.on&&!A.some(y=>y.t===x.t)).slice(0,10);
     for(const c of B){await p.evaluate(()=>__P.zera());if(!await clica(c.t))continue;await p.waitForTimeout(700);await mede(n+'>'+c.t,900)}}}catch(e){out.push({nome:r,erro:String(e).slice(0,200)});if(/closed/.test(String(e)))break}
   fs.writeFileSync(saida+'.json',JSON.stringify({modo,tema,erros:[...erros],out}))}
 relatorio(out,erros);await b.close();srv.close()})();

function relatorio(out,erros){
 console.log(modo,tema,out.length,'telas ·',erros.size,'erros de JavaScript');for(const [k,n] of erros)console.log('  JS',n+'x',k);
 const g={};for(const o of out){if(o.erro){console.log('  ERRO',o.nome,o.erro);continue}if(o.lay.sx>0)console.log('  ROLAGEM LATERAL',o.nome,o.lay.sx+'px');for(const k of ['fora','explode','corte','sobre','estreito','graf','vazio','contraste','toque','tabela'])for(const s of o.lay[k]){const m=g[k]=g[k]||new Map();m.set(s,[...(m.get(s)||[]),o.nome])}}
 for(const [k,m] of Object.entries(g)){console.log('\n## '+k,m.size);for(const [s,t] of [...m].sort((a,b)=>b[1].length-a[1].length).slice(0,k==='tabela'?200:30))console.log('  ['+t.length+'x '+t[0]+'] '+s.slice(0,200))}
 const ok=out.filter(o=>o.nav);console.log('\n## travadas ao abrir (ms)');for(const o of ok.sort((a,b)=>b.nav.ltSum-a.nav.ltSum).slice(0,10))console.log('  ',o.nome,'maior',o.nav.ltMax,'soma',o.nav.ltSum);
 console.log('\n## salto de layout (CLS ≥ 0,05)');for(const o of ok.filter(o=>o.nav.cls+o.vivo.cls>=.05))console.log('  ',o.nome,o.nav.cls,'parado',o.vivo.cls,(o.nav.ls[0]||'').slice(0,160));
 console.log('\n## redesenha com a tela parada');for(const o of ok.filter(o=>o.vivo.mu.length))console.log('  ',o.nome,o.vivo.mu.slice(0,2).join(' ; '));
}
