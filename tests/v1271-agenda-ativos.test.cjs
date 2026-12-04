'use strict';
/* v1271 — Agenda ligada à carteira e aos futuros (eventos por tema + balanço previsto). */
const test=require('node:test');const assert=require('node:assert');const fs=require('fs');const vm=require('vm');
const R=f=>fs.readFileSync(f,'utf8');

function carregar(agenda,extra){
 const store={'diario-agenda':JSON.stringify(agenda)};
 const w={localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v)}},
  DiarioFicha:{futuro:tk=>{const t=String(tk||'').toUpperCase();if(/^WIN/.test(t))return 'WIN';if(/^WDO/.test(t))return 'WDO';if(/^USTEC/.test(t))return 'USTEC';if(/^XAU/.test(t))return 'XAUUSD';return null}},
  ...(extra||{})};
 vm.runInNewContext(R('src/shared/agenda-ativos.js'),{window:w,localStorage:w.localStorage,Date,JSON,Set,Array,Math,isFinite});
 return w.DiarioAgendaAtivos;
}
const agora=Date.now(),em=h=>new Date(agora+h*3600e3).toISOString();
const EV=[
 {p:'US',t:'Payroll (empregos fora do agro)',imp:1,em:em(5)},
 {p:'US',t:'Taxa de desemprego',imp:1,em:em(5)},
 {p:'US',t:'3-Month Bill Auction Bid-to-Cover',imp:0,em:em(6)},
 {p:'US',t:'ISM PMI de serviços',imp:0,em:em(30)},
 {p:'BR',t:'IPCA mensal',imp:1,em:em(48)},
 {p:'US',t:'Estoques de petróleo (EIA)',imp:0,em:em(50)},
 {p:'CN',t:'PMI industrial',imp:0,em:em(60)},
 {p:'US',t:'CPI anual',imp:1,em:em(24*9)}
];

test('Payroll liga USTEC, ouro, WDO e WIN (alta importância); ISM não liga WIN',()=>{
 const A=carregar({v:{0:{eventos:EV}}});
 for(const tk of ['USTEC','XAUUSD','WDO','WIN','NVDA'])assert.ok(A.liga(EV[0],tk),tk);
 assert.ok(!A.liga(EV[0],'PETR4'));
 assert.ok(A.liga(EV[3],'USTEC'));assert.ok(!A.liga(EV[3],'WIN'));
 assert.strictEqual(A.regra(EV[2]),null,'leilão de títulos é rotina');
});

test('Copom/IPCA ligam WIN/WDO e ações da B3; petróleo e China ligam setores',()=>{
 const A=carregar({v:{0:{eventos:EV}}});
 assert.ok(A.liga(EV[4],'WIN'));assert.ok(A.liga(EV[4],'WDO'));assert.ok(A.liga(EV[4],'ITUB4'));assert.ok(!A.liga(EV[4],'USTEC'));
 assert.ok(A.liga(EV[5],'PETR4'));assert.ok(!A.liga(EV[5],'ITUB4'));
 assert.ok(A.liga(EV[6],'VALE3'));assert.ok(!A.liga(EV[6],'WIN'));
});

test('próximos eventos: janela de 7 dias, mesmo minuto vira uma linha',()=>{
 const A=carregar({v:{0:{eventos:EV}}});
 const L=A.proximos('USTEC');
 assert.strictEqual(L[0].titulos.length,2,'Payroll + desemprego juntos');
 assert.ok(L.every(x=>x.at<=agora+7*864e5),'CPI de daqui a 9 dias fica de fora');
 assert.deepStrictEqual([...A.proximos('PETR4').map(x=>x.titulos[0])],['IPCA mensal','Estoques de petróleo (EIA)']);
});

test('balanço previsto vem do consenso público já baixado; passado não conta',()=>{
 const d=n=>new Date(agora+n*864e5).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
 const A=carregar({v:{}},{DiarioConsensoBtc:{consenso:{ITUB4:{proxBalanco:d(3)}},consenso_us:{NVDA:{proxBalanco:d(-2)}}}});
 assert.strictEqual(A.proxBalanco('ITUB4').data,d(3));
 assert.strictEqual(A.proxBalanco('NVDA'),null);
 assert.deepStrictEqual([...A.balancos(d(0),d(6),['ITUB4','NVDA']).map(x=>x.tk)],['ITUB4']);
});

test('ficha, Agenda e barra usam o módulo; sem timers nem Supabase',()=>{
 const m=R('src/shared/agenda-ativos.js');
 assert.doesNotMatch(m,/setInterval|setTimeout|\.from\(['"]|fetch\(/);
 const f=R('src/shared/ficha-ativo.js');
 assert.match(f,/sec\('ev','Próximos eventos',eventosHtml\(tk\)\)/);
 assert.match(f,/sec\('ev','Próximos eventos',eventosHtml\(key\)\)/);
 assert.match(f,/não por estatística de reação/);
 const a=R('src/domains/core/07-conta-e-integracoes.js');
 assert.match(a,/AA\.afetaMeus\(p, agMeus\)/);assert.match(a,/Balanço previsto:/);assert.match(a,/data-fa-abrir/);
 assert.match(R('src/shared/barra-contexto.js'),/DiarioAgendaAtivos\.afetaMeus\(d\.ev\)/);
 assert.match(R('src/index.html'),/src\/shared\/agenda-ativos\.js/);
 assert.match(R('src/service-worker.js'),/"src\/shared\/agenda-ativos\.js"/);
});
