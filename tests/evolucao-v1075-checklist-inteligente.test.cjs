const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {stripTypeScriptTypes}=require('node:module');

function loadChecklistFns(){
 const src=fs.readFileSync('supabase/functions/notificar/index.ts','utf8');
 const end=src.indexOf('// Função NOTIFICAR');
 const chunk=src.slice(src.indexOf('export function b3SemPregao'),end).replace(/export /g,'');
 const ctx={Date,Math,Number,String,Set,Array};
 vm.createContext(ctx);
 vm.runInContext(stripTypeScriptTypes(chunk,{mode:'transform'}),ctx);
 return ctx;
}

test('v1075: checklist da noite NUNCA dispara sexta ou sabado a noite, mas dispara domingo a quinta quando EUA abre no dia seguinte',()=>{
 const F=loadChecklistFns();
 // Sexta-feira 2026-11-27: tem manhã (B3), NÃO tem noite (EUA não abre sexta à noite)
 assert.equal(F.temChecklistManha('2026-11-27'),true);
 assert.equal(F.temChecklistNoite('2026-11-27'),false);
 // Sábado 2026-11-28: sem manhã e sem noite
 assert.equal(F.temChecklistManha('2026-11-28'),false);
 assert.equal(F.temChecklistNoite('2026-11-28'),false);
 // Domingo 2026-11-29: sem manhã, MAS tem noite (prepara abertura de segunda 30/11)
 assert.equal(F.temChecklistManha('2026-11-29'),false);
 assert.equal(F.temChecklistNoite('2026-11-29'),true);
 // Segunda a quinta normais (2026-11-30 a 2026-12-03)
 assert.equal(F.temChecklistNoite('2026-11-30'),true);
 assert.equal(F.temChecklistNoite('2026-12-03'),true);
});

test('v1075: feriados B3 bloqueiam checklist da manha e feriados EUA bloqueiam checklist da noite na vespera',()=>{
 const F=loadChecklistFns();
 // Feriados B3 (fixos + móveis 2026): Ano Novo, Carnaval, Sexta Santa, Corpus Christi, Consciência Negra, Natal
 for(const d of ['2026-01-01','2026-02-16','2026-02-17','2026-04-03','2026-06-04','2026-11-20','2026-12-25']){
  assert.equal(F.temChecklistManha(d),false,d+' eh feriado B3 e nao deve disparar checklist da manha');
 }
 // Véspera de Thanksgiving EUA (quarta 2026-11-25 -> quinta 26/11 feriado EUA)
 assert.equal(F.euaSemPregao('2026-11-26'),true);
 assert.equal(F.temChecklistNoite('2026-11-25'),false);
 // Domingo antes de Memorial Day EUA (2026-05-24 -> segunda 25/05 feriado EUA)
 assert.equal(F.euaSemPregao('2026-05-25'),true);
 assert.equal(F.temChecklistNoite('2026-05-24'),false);
 // Véspera de Natal (quinta 2026-12-24 -> sexta 25/12 Natal)
 assert.equal(F.euaSemPregao('2026-12-25'),true);
 assert.equal(F.temChecklistNoite('2026-12-24'),false);
 // Quinta 2026-11-19: sexta 20/11 eh feriado no Brasil (Consciencia Negra), mas EUA abre normalmente
 assert.equal(F.euaSemPregao('2026-11-20'),false);
 assert.equal(F.temChecklistNoite('2026-11-19'),true);
});

test('v1075: notificar e check-morning-status usam as novas travas de feriado e sessao noturna',()=>{
 const notf=fs.readFileSync('supabase/functions/notificar/index.ts','utf8');
 const cms=fs.readFileSync('supabase/functions/check-morning-status/index.ts','utf8');
 assert.equal((notf.match(/temChecklistManha\(dia\)/g)||[]).length,2);
 assert.equal((notf.match(/temChecklistNoite\(dia\)/g)||[]).length,2);
 assert.match(cms,/function b3SemPregao/);
 assert.match(cms,/util: !b3SemPregao\(dia\)/);
});
