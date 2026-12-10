'use strict';
const UA={'User-Agent':'DiarioTraderQuant/1.0 (contato@diariotrader.app)',Accept:'application/json'};
const j=async u=>{const r=await fetch(u,{headers:UA});console.log('GET',u,r.status);return r.ok?r.json():null};
(async()=>{
 const ct=await j('https://www.sec.gov/files/company_tickers.json');
 if(ct){const m={};for(const v of Object.values(ct))m[v.ticker]=v.cik_str;for(const t of ['XOM','BF-B','BF.B','HONA','AERO','FDXF','VYLR','ACCV'])console.log('map',t,m[t]);}
 const ciks={VRSN:'0001014473',BKNG:'0001075531',IRM:'0001020569',EL:'0001001250',PDD:'0001737806',AEHR:'0001040470',AB:'0000825313'};
 for(const [t,c] of Object.entries(ciks)){
  const f=await j('https://data.sec.gov/api/xbrl/companyfacts/CIK'+c+'.json');if(!f)continue;
  const g=f.facts['us-gaap']||{};
  for(const tag of ['NetIncomeLoss','ProfitLoss','NetIncomeLossAvailableToCommonStockholdersBasic','StockholdersEquity','OperatingIncomeLoss','LongTermDebt','DepreciationDepletionAndAmortization','DepreciationAndAmortization']){
   const u=g[tag]?.units;if(!u){console.log(t,tag,'-');continue}
   for(const [un,rows] of Object.entries(u)){const an=rows.filter(x=>/^(10-K|20-F)/.test(x.form));const last=an.sort((a,b)=>b.end.localeCompare(a.end))[0];console.log(t,tag,un,rows.length,'anual',an.length,'ultimo',last&&JSON.stringify(last))}
  }
  const deb=Object.keys(g).filter(k=>/Debt|Borrow|Notes(Payable)?$|ConvertibleNotes/.test(k)&&g[k].units?.USD?.some(x=>x.end>='2025-01-01')).slice(0,30);console.log(t,'debt-tags',deb.join(','));
  const dep=Object.keys(g).filter(k=>/Depreciat|Amortiz/.test(k)&&g[k].units?.USD?.some(x=>x.end>='2025-01-01')).slice(0,20);console.log(t,'da-tags',dep.join(','));
 }
 for(const c of ['0000034088','0002115436','0000731766']){const s=await j('https://data.sec.gov/submissions/CIK'+c+'.json');if(s)console.log('sub',c,s.name,s.sic,s.sicDescription,(s.tickers||[]).join('/'),(s.filings?.recent?.form||[]).slice(0,5).join(','))}
})();
