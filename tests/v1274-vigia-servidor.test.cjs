'use strict';
/* v1274 — Vigia de preço e alertas da aba Cotações avisam com o app fechado (ciclo leve do Cloudflare). */
const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const R=f=>fs.readFileSync(f,'utf8');
const mod=()=>import('../supabase/functions/notificar/alertas-preco.ts');
const agora=Date.parse('2026-12-04T15:00:00Z'),iso=m=>new Date(agora-m*60e3).toISOString();

test('Profit: futuro usa o contrato mais recente da mesma raiz; cotação velha não conta',async()=>{
 const {pxProfit}=await mod();
 const rows=[{ticker:'WINZ26',ult:128000,updated_at:iso(1)},{ticker:'WINF27',ult:129500,updated_at:iso(30)},{ticker:'PETR4',ult:38.2,updated_at:iso(2)}];
 assert.strictEqual(pxProfit(rows,{id:'a',s:'BMFBOVESPA:WIN1!',c:'WIN',op:'>',v:1},agora),128000);
 assert.strictEqual(pxProfit(rows,{id:'a',s:'BMFBOVESPA:PETR4',c:'PETR4',op:'>',v:1},agora),38.2);
 assert.strictEqual(pxProfit([{ticker:'WDOF27',ult:5400,updated_at:iso(20)}],{id:'a',s:'x:WDO1!',c:'WDO',op:'>',v:1},agora),null);
});

test('preço público nunca usa aproximação (WIN ≠ Ibovespa) nem candle velho',async()=>{
 const {ativoPublico,ultimoPx}=await mod();
 assert.strictEqual(ativoPublico({id:'a',s:'BMFBOVESPA:WIN1!',c:'WIN',op:'>',v:1}),null);
 assert.strictEqual(ativoPublico({id:'a',s:'CME_MINI:NQ1!',c:'USTEC',op:'>',v:1}),'NQ1!');
 assert.strictEqual(ativoPublico({id:'a',s:'US:NVDA',c:'NVDA',op:'>',v:1}),'NVDA');
 const s=agora/1000;
 assert.strictEqual(ultimoPx({proxy:true,candles:[[s-60,1,1,1,10]]},s),null);
 assert.strictEqual(ultimoPx({proxy:false,candles:[[s-3*3600,1,1,1,10]]},s),null);
 assert.strictEqual(ultimoPx({proxy:false,candles:[[s-300,1,1,1,10]]},s),10);
});

test('CFD: referência + diferença medida decide; WIN sem Profit não avisa',async()=>{
 const {conferirAlertas}=await mod();
 const enviados=[];
 const subs=[{id:'s1',user_id:'u1',prefs:{}}];
 const al=[{id:'fvaUSTEC',s:'CME_MINI:NQ1!',c:'USTEC',op:'>',v:21000,b:-60},
  {id:'fvsUSTEC',s:'CME_MINI:NQ1!',c:'USTEC',op:'<',v:20000,b:-60},
  {id:'fvaWIN',s:'BMFBOVESPA:WIN1!',c:'WIN',op:'>',v:100}];
 const r=await conferirAlertas(subs,{agoraMs:agora,alertas:()=>al,cotacoes:async()=>[],
  candles:async a=>({proxy:false,candles:[[agora/1000-120,1,1,1,a==='NQ1!'?21070:0]]}),
  enviar:async(s,a,px)=>{enviados.push([a.id,px]);return true}});
 assert.deepStrictEqual(enviados,[['fvaUSTEC',21070]],'21070 − 60 = 21010 ≥ 21000');
 assert.strictEqual(r.semPreco,1,'WIN sem ponte do Profit fica sem preço');
 assert.strictEqual(r.alertas,3);
});

test('sem alertas não consulta nada',async()=>{
 const {conferirAlertas}=await mod();let chamou=0;
 const r=await conferirAlertas([{id:'s',user_id:'u',prefs:{}}],{alertas:()=>[],cotacoes:async()=>{chamou++;return []},candles:async()=>{chamou++;return null},enviar:async()=>true});
 assert.strictEqual(chamou,0);assert.strictEqual(r.enviados,0);
});

test('servidor: ciclo leve reaproveita as inscrições e aceita os formatos antigos',()=>{
 const e=R('supabase/functions/notificar/index.ts');
 assert.match(e,/import \{ conferirAlertas \} from '\.\/alertas-preco\.ts';/);
 assert.match(e,/subsLeveV1274 = subs \|\| \[\];/);
 assert.match(e,/leve\.alertasPreco = await alertasPrecoV1274\(subsLeveV1274, fontes\)/);
 assert.match(e,/o\.op === '>' \|\| o\.op === '>='/);
 assert.match(e,/s = 'US:' \+ s/);
 const fn=e.slice(e.indexOf('async function alertasPrecoV1274'),e.indexOf('async function tickLeve()'));
 assert.doesNotMatch(fn,/precoAtraso|tradingview|from\('push_subs'\)/i,'sem Yahoo direto, sem TradingView, sem segunda leitura das inscrições');
 assert.doesNotMatch(R('supabase/functions/notificar/alertas-preco.ts'),/setInterval|setTimeout/);
});

test('ficha: vigia vai para a lista do servidor; Cotações envia b e não confere CFD pelo futuro cru',()=>{
 const f=R('src/shared/ficha-ativo.js');
 assert.match(f,/async function vigServidor\(tk,a\)/);
 assert.match(f,/WIN'\|\|k==='IND'\|\|k==='WDO'\|\|k==='DOL'\)return \{s:'BMFBOVESPA:'\+k\+'1!'/);
 assert.match(f,/USTEC:\['NQ1!','CME_MINI:NQ1!'\]/);
 assert.match(f,/vigMarcar\(tk,'a'\)/);
 assert.match(f,/vigServidor\(tk,null\)/);
 const c=R('src/domains/core/13-diagnostico-e-relatorios.js');
 assert.match(c,/\.\.\.\(a\.b \? \{ b: a\.b \} : \{\}\)/);
 assert.match(c,/if \(t\.fired \|\| t\.b\) return;/);
});
