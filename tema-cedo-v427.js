/* Diário de Trader v427 — aplica o tema claro antes da primeira pintura (evita piscar escuro). */
(function(){
  /* v1681: largura da tela guardada. Ler innerWidth no meio de um redesenho obriga o navegador a recalcular a
     tela inteira; feito centenas de vezes por toque, era 80% da travada no celular. Aqui só relê quando muda. */
  try{if(!window.DiarioTela){var W=0,H=0,le=function(){W=window.innerWidth;H=window.innerHeight};
    window.addEventListener('resize',le,true);window.addEventListener('orientationchange',le,true);window.addEventListener('pageshow',le,true);
    window.DiarioTela=Object.freeze({largura:function(){if(!W||document.readyState==="loading")le();return W},altura:function(){if(!H||document.readyState==="loading")le();return H},reler:le});}}catch(_){}
})();
(function(){try{
  /* v1674: identidade grafite neutro (desliga com localStorage diario-grafite = '0'). */
  try{if(localStorage.getItem('diario-grafite')!=='0')document.documentElement.classList.add('gf1674');}catch(_){}
  if(JSON.parse(localStorage.getItem('diario-theme'))!=='light')return;
  var d=document.documentElement;d.setAttribute('data-v427-tema','claro');
  var l=document.createElement('link');l.rel='stylesheet';l.id='v427-claro-css';l.href='tema-claro-v427.css?v=566';
  (document.head||d).appendChild(l);
}catch(e){}})();
