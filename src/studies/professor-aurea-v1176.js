/* v1176 — identidade didática e adaptação das aulas estáticas, sem modificar o currículo. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.DiarioProfessorAurea=api})(typeof window==='undefined'?globalThis:window,function(){
'use strict';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const MODOS=Object.freeze({explicar:['Explicar melhor','Explique o conceito em etapas, com um exemplo diferente, explicitamente hipotético.'],praticar:['Aplicar na prática','Proponha um exercício prático hipotético com condições, unidades e limites claros.'],revisar:['Revisar','Faça uma revisão curta, com os pontos essenciais e erros comuns.'],avaliar:['Testar conhecimento','Faça uma pergunta por vez, sem antecipar a resposta. Corrija minha resposta explicando o raciocínio.']});
const temas=Object.freeze({
 mercado:['#7DB6F4','M3 27V5m0 22h26M8 22v-9m6 9V7m6 15V11m6 11V3'],
 tecnica:['#64D6C2','M3 21V4m0 17h26M7 16l6-6 5 4 10-10M23 4h5v5'],
 risco:['#F2C978','M16 3l11 5v8c0 6-5 10-11 13C10 26 5 22 5 16V8zM11 16l4 4 7-8'],
 psicologia:['#C0A7F7','M16 3a8 8 0 0 0-8 8c-4 2-4 8 0 10v4h8V3m0 0a8 8 0 0 1 8 8c4 2 4 8 0 10v4h-8M9 12h4m6 0h4'],
 fundamentos:['#F2C978','M5 3h22v26H5zM10 9h12M10 14h12M10 19h5M10 24h12'],
 investimentos:['#7DB6F4','M16 4v12h12A12 12 0 0 0 16 4zM12 6a11 11 0 1 0 14 14H12z'],
 opcoes:['#C0A7F7','M4 27V4m0 23h24M8 21h9l10-13M8 10l9 11h10'],
 quant:['#7DB6F4','M4 27V5m0 22h24M7 23l4-10 5 5 5-12 6 9'],
 intermercados:['#64D6C2','M3 16h26M16 3a13 13 0 1 0 0 26 13 13 0 0 0 0-26zm0 0c-7 8-7 18 0 26m0-26c7 8 7 18 0 26'],
 fund:['#F2C978','M3 27h26M6 27V14h5v13m5 0V8h5v19m5 0V3h3'],
 moeda:['#64D6C2','M16 3v26m7-21H12a5 5 0 0 0 0 10h8a5 5 0 0 1 0 10H9'],
 bc:['#7DB6F4','M3 10l13-7 13 7M4 12h24M7 13v12m6-12v12m6-12v12m6-12v12M3 28h26'],
 ind:['#64D6C2','M4 27V5m0 22h25M8 21l5-7 6 2 9-11'],
 pol:['#F2C978','M5 28V4h22v24zM10 10h12M10 15h12M10 20h7'],
 glob:['#7DB6F4','M3 16h26M16 3a13 13 0 1 0 0 26 13 13 0 0 0 0-26zm0 0c-7 8-7 18 0 26m0-26c7 8 7 18 0 26']
});
function icone(id){const [color,path]=temas[id]||temas.fund;return '<svg aria-hidden="true" viewBox="0 0 32 32" width="44" height="44" fill="none" stroke="'+color+'" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>'}
function capa(trilha,titulo,meta,resumo=''){return '<header class="pa-capa"><div class="pa-capa-icon">'+icone(trilha)+'</div><div><small>'+esc(meta)+'</small><h2>'+esc(titulo)+'</h2>'+(resumo?'<p>'+esc(resumo)+'</p>':'')+'</div></header>'}
function bloco(numero,titulo,texto){return '<article class="pa-bloco"><span class="pa-num">'+esc(numero)+'</span><div><h3>'+esc(titulo)+'</h3><p>'+esc(texto)+'</p></div></article>'}
function painel(prefix){if(!['ac','ca'].includes(prefix))return '';return '<section class="ca-card pa-professor"><small>PROFESSOR ÁUREA</small><h3>Estudo guiado</h3><p>Escolha como aprofundar esta aula. A conversa abre com o contexto do conteúdo e você decide quando enviar.</p><div class="ca-chips">'+Object.entries(MODOS).map(([k,v])=>'<button type="button" data-'+prefix+'-professor="'+k+'">'+esc(v[0])+'</button>').join('')+'</div></section>'}
function materialAcademia(a){
 return {titulo:a.titulo,tipo:'estudio',nivel:'ini',resumo:a.conceito,conceitos:[['Exemplo hipotético',a.exemplo]],observar:[a.erro],slides:[{titulo:'Conceito',texto:a.conceito},{titulo:'Exemplo hipotético',texto:a.exemplo},{titulo:'Erro comum',texto:a.erro}],flash:[[a.pergunta,a.resposta]]};
}
function materialEconomia(t,nivel='ini'){
 const N=t.niveis[nivel]||t.niveis.ini;
 return {titulo:t.titulo,tipo:'estudio',nivel,resumo:t.um,conceitos:[['O que é',N.conceito],['Por que importa',N.importa],['Exemplo do dia a dia',N.exemplo]],observar:[N.mercado],slides:[{titulo:'O que é',texto:N.conceito},{titulo:'Por que importa',texto:N.importa},{titulo:'Exemplo do dia a dia',texto:N.exemplo},{titulo:'Impacto no mercado',texto:N.mercado}],flash:t.flash,quiz:t.quiz};
}
function pergunta(m,modo){
 if(!Object.hasOwn(MODOS,modo))throw Error('Modo de estudo inválido.');
 return ['Atue como Professor Áurea, tutor de finanças e economia. Tema: '+m.titulo+'. Nível: '+({ini:'iniciante',int:'intermediário',adv:'avançado'}[m.nivel]||'iniciante')+'.','Conteúdo original da aula: '+[m.resumo,...(m.slides||[]).map(s=>s.titulo+': '+s.texto)].filter(Boolean).join('\n'),MODOS[modo][1],'Separe o conteúdo da aula de complementos. Não atribua afirmações a livros sem trechos disponíveis, não invente dados atuais, não trate hipóteses como fatos.'].join('\n\n');
}
const graficos=Object.freeze({'tecnica-dow':'dow','tecnica-pivos':'dow','tecnica-polaridade':'polaridade','tecnica-falso':'falso','tecnica-medias':'medias','tecnica-retracao':'retracao','tecnica-projecao':'projecao','tecnica-obv':'obv','tecnica-elliott':'elliott'});
return Object.freeze({MODOS,icone,capa,bloco,painel,materialAcademia,materialEconomia,pergunta,grafico:id=>graficos[id]||''});
});
