const L=require('../scripts/fichas-lib.cjs'),fs=require('fs');const out={};const log=(k,v)=>{out[k]=v;console.log(k,JSON.stringify(v).slice(0,1500))};
const t=async(k,f)=>{try{await f()}catch(e){log(k+' ERRO',e.message)}};
const CV='https://dados.cvm.gov.br/dados/CIA_ABERTA/DOC/',P='33000167000101',ca=x=>L.cnpj(x);
(async()=>{
 await t('fre',async()=>{for(const a of [2026]){const z=await L.baixarZip(CV+'FRE/DADOS/fre_cia_aberta_'+a+'.zip');log('fre nomes',z.nomes);
  for(const n of z.nomes)if(/direito|empregado|historico|posicao_acion|capital_social_\d|informac|receita|produto|segmento|atividade|distribuicao/i.test(n)){const x=z.ler(n,'windows-1252');const ls=[...L.linhas(x)];const c=L.coluna(Object.keys(ls[0]||{}),/^cnpj/);const p=ls.filter(r=>ca(r[c])===P);log(n,{n:ls.length,cab:Object.keys(ls[0]||{}),petr:p.slice(0,/posicao/.test(n)?8:4)})}}});
 await t('fca',async()=>{const z=await L.baixarZip(CV+'FCA/DADOS/fca_cia_aberta_2026.zip');log('fca nomes',z.nomes);for(const n of z.nomes)if(/geral|valor_mob/i.test(n)){const ls=[...L.linhas(z.ler(n,'windows-1252'))];const c=L.coluna(Object.keys(ls[0]||{}),/^cnpj/);log(n,ls.filter(r=>ca(r[c])===P).slice(0,4))}});
 await t('dfp',async()=>{const z=await L.baixarZip(CV+'DFP/DADOS/dfp_cia_aberta_2025.zip');log('dfp nomes',z.nomes);for(const n of z.nomes)if(/(DRE|BPA|BPP)_con/.test(n)){const ls=[...L.linhas(z.ler(n,'windows-1252'))].filter(r=>ca(r.CNPJ_CIA)===P&&/LTIMO/.test(r.ORDEM_EXERC)&&!/PEN/.test(r.ORDEM_EXERC));log(n,ls.map(r=>r.CD_CONTA+' '+r.DS_CONTA+' '+r.VL_CONTA).slice(0,45))}});
 const B3='https://sistemaswebb3-listados.b3.com.br/listedCompaniesProxy/CompanyCall/',H={headers:{Accept:'application/json'},ua:'Mozilla/5.0 (DiarioTrader)'};
 await t('b3',async()=>{const j=await L.json(B3+'GetInitialCompanies/'+L.b64({language:'pt-br',pageNumber:1,pageSize:120,company:'PETROBRAS'}),H);log('b3 ini',j.results?.slice(0,3));const e=j.results.find(x=>x.issuingCompany==='PETR');
  log('b3 det',await L.json(B3+'GetDetail/'+L.b64({codeCVM:String(e.codeCVM),language:'pt-br'}),H));
  const c=await L.json(B3+'GetListedCashDividends/'+L.b64({language:'pt-br',pageNumber:1,pageSize:120,tradingName:e.tradingName.replace(/[/.]/g,'').trim()}),H);log('b3 prov',{page:c.page,prim:c.results?.slice(0,2),ult:c.results?.slice(-2)})});
 const F=['number_of_employees','founded','revenue_seg_by_region_h','revenue_seg_by_business_h','revenue_seg_by_region_fy','revenue_seg_by_business_fy','revenue_seg_by_region_fq_h','web_site_url','total_current_assets_fq','gross_margin_ttm'];
 for(const f of F)await t('tv '+f,async()=>{const j=await L.json('https://scanner.tradingview.com/brazil/scan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({symbols:{tickers:['BMFBOVESPA:PETR4','BMFBOVESPA:WEGE3','BMFBOVESPA:MGLU3']},columns:[f]})},1);log('tv '+f,j)});
 await t('anp',async()=>{const x=await (await L.buscar('https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/producao-de-petroleo-e-gas-natural-por-concessionario',{ua:'Mozilla/5.0'})).text();log('anp',[...x.matchAll(/href="([^"]+\.(?:csv|zip|xlsx?))"/gi)].map(m=>m[1]).slice(0,40))});
 await t('anp2',async()=>{const x=await (await L.buscar('https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos',{ua:'Mozilla/5.0'})).text();log('anp2',[...x.matchAll(/href="([^"]+produ[^"]+)"/gi)].map(m=>m[1]).slice(0,60))});
 await t('i-petro',async()=>{const x=await L.json('https://dados.gov.br/api/publico/conjuntos-dados?isPrivado=false&nomeConjuntoDados=producao%20concessionario',{},1);log('dadosgov',x)});
 fs.writeFileSync('sonda/saida.json',JSON.stringify(out,null,1));
})();
