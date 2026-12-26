import fs from 'node:fs';
const L=[];const A=["PETR4","VALE3","BOVA11","ITUB4","BBAS3","BBDC4","PRIO3","WEGE3"];
for(const a of A){const t=Date.now();try{const r=await fetch(`https://opcoes.net.br/listaopcoes/completa?idAcao=${a}&listarVencimentos=true&cotacoes=true`,{headers:{'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36','Accept':'application/json, text/javascript, */*; q=0.01','Referer':'https://opcoes.net.br/opcoes/bovespa','X-Requested-With':'XMLHttpRequest'},signal:AbortSignal.timeout(20000)});const x=await r.text();let n='';try{const j=JSON.parse(x);n=(j.data?.cotacoesOpcoes||[]).length+' linhas '+JSON.stringify((j.data?.cotacoesOpcoes||[])[0]||j).slice(0,200)}catch{n='nao json '+x.slice(0,120)}
L.push([a,r.status,Date.now()-t+'ms',r.headers.get('retry-after')||'',n].join(' | '))}catch(e){L.push(a+' erro '+e.message)}}
fs.writeFileSync('_saida.txt',L.join('\n')+'\n');
