'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {withApp}=require('./helpers/app.cjs');
const {expect}=require('playwright/test');
test('iPhone: navega Técnico Brasil/EUA & Cripto, calcula localmente e desmonta sem duplicar tela',{timeout:120000},async()=>withApp(async(browser,base)=>{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 const diagnostics={errors:[],warnings:[]};
 page.on('pageerror',e=>diagnostics.errors.push(String(e?.stack||e).slice(0,350)));
 page.on('console',m=>{if(m.type()==='error')diagnostics.warnings.push(m.text().slice(0,250))});
 const anchor=Math.floor((Date.now()-442*86400000)/1000);
 const data=Array.from({length:440},(_,i)=>{
  const p=30+i*.10+Math.sin(i/9)*.55;
  return [anchor+i*86400,p,p+1,p-1,p+.10,100000+(i%20)*200];
 });
 await page.goto(base+'/?demo=1');await page.locator('#splash').waitFor({state:'hidden'});
 // O modo demonstração bloqueia fetch externo ANTES da interceptação Playwright.
 // Simular somente os dois endpoints públicos, no contexto isolado deste teste.
 await page.evaluate((candles)=>{
  const original=window.fetch.bind(window);
  window.__techTestRequests=[];
  window.fetch=function(input,init){
   const raw=String(input?.url||input),url=new URL(raw,location.origin);
   if(url.pathname==='/v1/screeners'){
    window.__techTestRequests.push('screener:'+url.searchParams.get('market'));
    const market=url.searchParams.get('market'),symbols=market==='BR'?['PETR4','VALE3','ITUB4']:['AAPL','NVDA'];
    const universe_rows=symbols.map(ticker=>({ticker,empresa:ticker,company_name:ticker,
     liquidez_diaria_brl:6000000,avg_daily_volume_usd:5500000,score_quant_br:78,score_quant_us:80}));
    return Promise.resolve(Response.json({ok:true,market,universe_complete:true,universe_rows,rows:universe_rows}));
   }
   if(url.pathname==='/v1/tecnico-candles'){
    window.__techTestRequests.push('candles:'+url.searchParams.get('ticker')+':'+url.searchParams.get('tf'));
    return Promise.resolve(Response.json({ok:true,market:url.searchParams.get('market'),
     ticker:url.searchParams.get('ticker'),tf:url.searchParams.get('tf'),
     source:'OHLCV simulado no navegador de teste',fetchedAt:new Date().toISOString(),
     as_of:new Date(candles.at(-1)[0]*1000).toISOString(),candles}));
   }
   return original(input,init);
  };
 },data);
 await page.evaluate(()=>{tab='analises';render();window.scrollTo(0,0)});
 const nav=page.locator('#an-root .an-subs');
 await expect(nav.locator('[data-an-sub]')).toHaveCount(7);
 await nav.locator('[data-an-sub="tecnico-br"]').click();
 await expect(page.locator('#an-title')).toHaveText('Técnico Brasil');
 await page.evaluate(()=>document.querySelector('[data-mv-modo="classico"]')?.click());
 await expect(page.locator('#an-root .tech-kpis .scr-kpi')).toHaveCount(4);
 try{await expect(page.locator('#an-root .tech-mcard, #an-root .tech-table tbody tr').first()).toBeVisible({timeout:12000});}
 catch(e){
  const snapshot=await page.evaluate(()=>({
   tab:typeof tab==='undefined'?null:tab,
   active:document.querySelector('#an-root [data-tech-root]')?.getAttribute('data-tech-root'),
   status:document.querySelector('#an-root .scr-top [role=status]')?.textContent,
   tableRows:document.querySelectorAll('#an-root .tech-table tbody tr').length,
   html:document.querySelector('#an-root .scr-empty')?.textContent,
   appMounted:!!document.querySelector('#an-root'),
   workerReady:!!window.Worker,
   screenersURL:window.DIARIO_SCREENERS_EDGE_URL||'',
   mockRequests:window.__techTestRequests||[]
  }));
  throw Error('Técnico Brasil sem dados: '+JSON.stringify({snapshot,diagnostics})+' | '+e.message);
 }
 await page.locator('#an-root select[data-tech-change="dir"]').selectOption('sell');
 await expect(page.locator('#an-root select[data-tech-change="dir"]')).toHaveValue('sell');
 await page.locator('#an-root [data-tech-detail="PETR4"]').first().click();
 await expect(page.locator('#tech-detail')).toBeVisible();
 await nav.locator('[data-an-sub="tecnico-world"]').click();
 await expect(page.locator('#an-title')).toHaveText('Técnico EUA & Cripto');
 await expect(page.locator('#an-root [data-tech-root]')).toHaveCount(1);
 await page.locator('#an-root select[data-tech-change="filter"]').selectOption('crypto');
 await expect(page.locator('#an-root select[data-tech-change="filter"]')).toHaveValue('crypto');
 await nav.locator('[data-an-sub="pesquisa"]').click();
 await expect(page.locator('#an-command')).toBeVisible();
 await expect(page.locator('#an-root [data-tech-root]')).toHaveCount(0);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
}));
