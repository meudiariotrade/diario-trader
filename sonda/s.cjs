const fs=require('fs');const out={};
const ws=new WebSocket('wss://data.tradingview.com/socket.io/websocket',{headers:{Origin:'https://www.tradingview.com'}});
const env=(m,p)=>{const s=JSON.stringify({m,p});ws.send('~m~'+s.length+'~m~'+s)};
const F=['revenue_seg_by_region_h','revenue_seg_by_business_h','revenue_seg_by_region','revenue_seg_by_business','founded','web_site_url','number_of_employees','fiscal_period_fy_h'];
ws.onopen=()=>{env('set_auth_token',['unauthorized_user_token']);env('quote_create_session',['qs_a']);env('quote_set_fields',['qs_a',...F]);env('quote_add_symbols',['qs_a','BMFBOVESPA:PETR4','BMFBOVESPA:WEGE3','BMFBOVESPA:VALE3','BMFBOVESPA:PRIO3','BMFBOVESPA:MGLU3'])};
ws.onmessage=e=>{const t=String(e.data);(out.m=out.m||[]).push(t.slice(0,6000));if(/~h~/.test(t))ws.send(t)};
ws.onerror=e=>{out.erro=String(e.message||e.error||e)};
setTimeout(()=>{fs.writeFileSync('sonda/saida.json',JSON.stringify(out,null,1));console.log(JSON.stringify(out).slice(0,3000));process.exit(0)},25000);
// 1798395912
// Sun Dec 27 15:32:23 -03 2026
