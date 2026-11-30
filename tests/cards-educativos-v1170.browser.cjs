const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {withApp}=require('./helpers/app.cjs');
test('Cards educativos: comparativo, conceitos, três proporções, preview integrado no Estúdio',{timeout:260000},async()=>withApp(async(browser,base)=>{
 const material={titulo:'Tendência de alta x tendência de baixa',resumo:'A tendência descreve a direção predominante do preço. Compare topos e fundos para compreender a estrutura.',slides:[{titulo:'Comparação',texto:'Estruturas de preço',matriz:{esq_titulo:'Alta',dir_titulo:'Baixa',linhas:[{item:'Definição',esq:'Topos e fundos ascendentes.',dir:'Topos e fundos descendentes.'},{item:'Sinais comuns',esq:'Rompimentos com continuação e fundos mais altos.',dir:'Perda de suportes e topos mais baixos.'},{item:'Exemplo',esq:'Correção seguida de retomada da alta.',dir:'Repique seguido de retomada da queda.'}]}}],conceitos:[['Tendência','Direção predominante do preço.']],observar:['Nenhum sinal garante resultado. Confirme com contexto e gestão de risco.']};
 for(const [width,height] of [[1440,900],[390,844]]){
  const p=await browser.newPage({viewport:{width,height},serviceWorkers:'block'});await p.route('https://**',r=>r.abort());
  try{
   await p.goto(base+'/?demo=1');await p.locator('#splash').waitFor({state:'hidden'});
   const info=await p.evaluate(m=>{const C=window.DiarioCardsEducativos;
    const out=Object.entries(C.FORMATOS).map(([f,size])=>{const cv=C.canvas(m,f),ctx=cv.getContext('2d');return {f,actual:[cv.width,cv.height],size,png:cv.toDataURL().length,pixel:[...ctx.getImageData(50,50,1,1).data]}});return {out,model:C.modelo(m),other:C.modelo({...m,slides:[]}),neutral:C.modelo({...m,slides:[{matriz:{...m.slides[0].matriz,esq_titulo:'Call',dir_titulo:'Put'}}]})}},material);
   assert.equal(info.model.tipo,'comparativo');assert.equal(info.model.colunas[0].pal[2],'up');assert.equal(info.model.colunas[1].pal[2],'down');assert.equal(info.other.tipo,'conceito');assert.equal(info.neutral.colunas[0].pal[2],'compare');
   for(const x of info.out){assert.deepEqual(x.actual,x.size);assert.ok(x.png>15000);assert.equal(x.pixel[3],255)}
   const styles=await p.evaluate(async m=>{const C=window.DiarioCardsEducativos;
    const cases={didatico:m,tecnico:{...m,titulo:'Retração de Fibonacci',slides:[]},conceitual:{...m,titulo:'Como a Selic afeta o crédito',slides:[{fluxo:['Juros aumentam','Crédito fica mais caro','Consumo tende a desacelerar']}]},institucional:{...m,titulo:'Valuation avançado',nivel:'adv',slides:[]},minimalista:{...m,titulo:'Definição de ativo',slides:[]},editorial:{...m,tipo:'noticia'}};
    const auto=Object.entries(cases).map(([id,v])=>[id,C.selecionarEstilo(v)]);
    const colors=[],hashes=[];
    for(const id of Object.keys(C.ESTILOS)){for(const fmt of Object.keys(C.FORMATOS)){const cv=C.canvas(cases[id],fmt,document,id);if(cv.width!==C.FORMATOS[fmt][0]||cv.height!==C.FORMATOS[fmt][1])throw Error('Dimensões '+id);if(fmt==='retrato'){colors.push([...cv.getContext('2d').getImageData(5,5,1,1).data].join(','));hashes.push(cv.toDataURL().length)}}}
    return {auto,colors,hashes,manual:C.selecionarEstilo(cases.tecnico,'editorial'),invalid:C.selecionarEstilo(m,'invalido')};
   },material);
   assert.ok(styles.auto.every(([id,got])=>id===got),JSON.stringify(styles.auto));assert.equal(new Set(styles.colors).size,6);assert.equal(new Set(styles.hashes).size,6);assert.equal(styles.manual,'editorial');assert.equal(styles.invalid,'didatico');
   await p.evaluate(m=>{tab='estudos';ESV='estd';render();const CP=window.CentralPratica;CP._estado.material=CP._normaliza(m,{id:'teste-cards',tipo:'estudio',nivel:'ini'});CP._estado.voltar='estd';CP._estado.aba='cards';CP._repinta()},material);
   const root=p.locator('.ca-root.de-editorial.cp-mat');await root.waitFor({state:'visible'});
   assert.match(await root.innerText(),/CARDS PARA COMPARTILHAR/);
   assert.equal(await root.locator('[data-cp-card-estilo]').count(),7);
   await root.locator('[data-cp-card-estilo="institucional"]').click();
   assert.equal(await root.locator('[data-cp-card-estilo="institucional"]').getAttribute('aria-pressed'),'true');
   assert.match(await root.innerText(),/Estilo selecionado: Institucional/);
   for(const f of ['retrato','quad','story']){
    await root.locator('.ca-corpo [data-cp-png="'+f+'"]').click();
    const modal=p.locator('#de-png-preview');await modal.waitFor({state:'visible'});
    await modal.locator('img').evaluate(im=>im.decode());
    const size=await modal.locator('img').evaluate(im=>[im.naturalWidth,im.naturalHeight]);assert.deepEqual(size,info.out.find(x=>x.f===f).size);
    const pixel=await modal.locator('img').evaluate(im=>{const c=document.createElement('canvas');c.width=c.height=1;const g=c.getContext('2d');g.drawImage(im,5,5,1,1,0,0,1,1);return [...g.getImageData(0,0,1,1).data]});assert.deepEqual(pixel,[11,25,44,255]);
    await modal.locator('button').first().click();assert.equal(await modal.count(),0);
   }
   // Editor: rascunho independente do material, reset e personalização refletida no PNG.
   const editor=root.locator('[data-cp-card-editor]');
   await editor.locator('summary').click();
   const original=await p.evaluate(()=>JSON.stringify(window.CentralPratica._estado.material));
   await editor.locator('[data-cp-card-field="titulo"]').fill('Minha aula de tendências');
   await editor.locator('[data-cp-card-field="c0-0-1"]').fill('Exemplo revisado para o grupo.');
   await editor.locator('[data-cp-card-option="cor"]').selectOption('azul');
   await editor.locator('[data-cp-card-option="tamanho"]').selectOption('grande');
   await editor.locator('[data-cp-card-option="assinatura"]').uncheck();
   await editor.locator('[data-cp-card-save]').click();
   assert.equal(await editor.evaluate(el=>el.open),false);
   const draft=await p.evaluate(()=>{const S=window.CentralPratica._estado,C=window.DiarioCardsEducativos,D=S.cardDraft,model=C.aplicarEdicao(C.modeloEstilo(S.material,S.cardEstilo),D.edicoes.institucional);return {model,config:D.config,original:JSON.stringify(S.material),expected:C.canvas(S.material,'retrato',document,S.cardEstilo,D.edicoes.institucional,D.config).toDataURL()}});
   assert.equal(draft.model.titulo,'Minha aula de tendências');assert.equal(draft.model.colunas[0].itens[0][1],'Exemplo revisado para o grupo.');
   assert.equal(draft.config.cor,'azul');assert.equal(draft.config.tamanho,'grande');assert.equal(draft.config.assinatura,false);assert.equal(draft.original,original);
   await root.locator('.ca-corpo [data-cp-png="retrato"]').click();
   let preview=p.locator('#de-png-preview');await preview.waitFor({state:'visible'});assert.equal(await preview.locator('img').getAttribute('src'),draft.expected);await preview.locator('button').first().click();
   await editor.locator('summary').click();await editor.locator('[data-cp-card-reset]').click();
   assert.equal(await root.locator('[data-cp-card-field="titulo"]').inputValue(),material.titulo);
   // Mesmo painel existente, sem nova consulta para cada exportação.
   await root.locator('.ca-corpo [data-cp-aba="graficos"]').click();
   await root.locator('[data-eg-kind]').selectOption('retracao');
   await root.locator('[data-eg-create="simulado"]').click();
   const results=root.locator('[data-eg-result]');
   await results.locator('article').waitFor({state:'visible'});
   assert.match(await results.innerText(),/Exemplo didático simulado/);
   const sizes={quad:[1080,1080],retrato:[1080,1350],story:[1080,1920]};
   for(const fmt of Object.keys(sizes)){
    await results.locator('[data-cp-png="grafico-0-'+fmt+'"]').click();
    const modal=p.locator('#de-png-preview');await modal.waitFor({state:'visible'});
    await modal.locator('img').evaluate(im=>im.decode());
    assert.deepEqual(await modal.locator('img').evaluate(im=>[im.naturalWidth,im.naturalHeight]),sizes[fmt]);
    await modal.locator('button').first().click();
   }
   const graph=results.locator('article').first(),originalGraph=await p.evaluate(()=>JSON.stringify(window.DiarioGraficosEditorais.graficosDe(window.CentralPratica._estado.material)[0]));
   await graph.locator('details summary').click();await graph.locator('[data-eg-ed-title]').fill('Exemplo de retração revisado');await graph.locator('[data-eg-ed-reading]').fill('Leitura revisada, sem alterar os níveis.');
   await graph.locator('[data-cp-png="grafico-0-retrato"]').click();const editedPreview=p.locator('#de-png-preview');await editedPreview.waitFor({state:'visible'});
   assert.equal(await p.evaluate(()=>JSON.stringify(window.DiarioGraficosEditorais.graficosDe(window.CentralPratica._estado.material)[0])),originalGraph);await editedPreview.locator('button').first().click();
   // Troca de abas preserva a imagem desta sessão e permite voltar ao card.
   await root.locator('.ca-abas [data-cp-aba="cards"]').click();await root.locator('.ca-corpo [data-cp-aba="graficos"]').click();
   assert.equal(await results.locator('article').count(),1);
   // Fixture OHLC conhecida, mas usa os motores reais, sem rede em CI.
   await p.evaluate(()=>{window.__egCalls=0;window.DiarioTecnico.historicoEstudio=async(ticker,market,tf)=>{
    window.__egCalls++;const candles=Array.from({length:240},(_,i)=>{const c=25+i*.055+Math.sin(i/5)*2;return {t:Date.UTC(2025,0,2)+i*86400000,o:c-.1,h:c+.5,l:c-.5,c,v:1e6+i*1000}});
    return {ticker,market,tf,candles};
   }});
   await root.locator('[data-eg-ticker]').fill('VALE3');await root.locator('[data-eg-create="real"]').click();
   await results.locator('article').nth(3).waitFor({state:'visible'});
   const meta=await p.evaluate(()=>window.DiarioGraficosEditorais.graficosDe(window.CentralPratica._estado.material).map(g=>({title:g.title,kind:g.kind,origem:g.origem,png:g.png.startsWith('data:image/png;base64,')})));
   assert.equal(meta.length,4);assert.deepEqual(meta.map(x=>x.kind),['trend','retracement','projection','structure']);assert.ok(meta.every(x=>x.png&&x.origem.includes('VALE3')&&x.origem.includes('2025-08-28')));
   await results.locator('[data-cp-png="grafico-2-story"]').click();const modal=p.locator('#de-png-preview');await modal.waitFor({state:'visible'});await modal.locator('img').evaluate(im=>im.decode());
   assert.deepEqual(await modal.locator('img').evaluate(im=>[im.naturalWidth,im.naturalHeight]),sizes.story);
   await modal.locator('button').first().click();assert.equal(await p.evaluate(()=>window.__egCalls),1);
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }finally{await p.close()}
 }
}));
