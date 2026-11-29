const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const M=require('../src/studies/mercado-pratica.js'),now=Date.parse('2026-11-25T15:00:00Z');
test('agenda distingue agendado, ausência de resultado, zero divulgado e fase histórica',()=>{
 assert.equal(M.fase({em:'2026-11-25T16:00:00Z',atual:0},now),'antes');
 assert.equal(M.fase({em:'2026-11-25T14:00:00Z'},now),'pendente');
 assert.equal(M.fase({em:'2026-11-25T14:00:00Z',atual:0},now),'durante');
 assert.equal(M.fase({em:'2026-11-25T09:00:00Z',atual:0},now),'depois');
 assert.equal(M.fase({em:'invalid'},now),'indefinido');
 assert.match(M.entradaEvento({em:'2026-11-25T14:00:00Z',t:'PIB',atual:0},now),/Resultado informado: 0/);
 assert.match(M.entradaEvento({em:'2026-11-25T14:00:00Z',t:'PIB'},now),/ainda não confirmado/);
});
test('notícias deduplicam título e URL canônica, inclusive tradução do mesmo link',()=>{
 const rows=[{t:'Mercado sobe',d:'2026-11-25T14:00:00Z',l:'https://example.com/a?utm=x'},{t:'Markets rise',d:'2026-11-25T13:00:00Z',l:'https://www.example.com/a?utm=y'},{t:'Mercado sobe!',d:'2026-11-25T12:00:00Z',l:'https://other.example/b'}];
 assert.equal(M.noticias(rows,now).length,1);
 assert.match(M.entradaNoticia(rows[0]),/não conteúdo integral/);
});
test('snapshot rejeita cache antigo e números sem horário e conserva zero legítimo',()=>{
 const row={s:'SP:SPX',n:'S&P',px:6000,d1:0,priceAt:'2026-11-25T14:59:00Z'};
 const raw={geradoEm:'2026-11-25T14:59:00Z',mdo:{mercados:{grupos:[{g:'Bolsas',itens:[row,{...row,s:'INV',priceAt:null}]}]}}};
 const p=M.panorama(raw,now);assert.equal(p.ativos.length,1);assert.equal(p.ativos[0].variacao,0);
 assert.match(M.entradaPanorama(p),/não é cotação ao vivo/);
 assert.equal(M.panorama({...raw,geradoEm:'2026-11-24T15:00:00Z'},now),null);
});
test('integração sintaticamente válida, publicação explícita e sem nova dependência do Supabase',()=>{
 const app=fs.readFileSync('src/studies/central-pratica.js','utf8');new vm.Script(app);
 assert.match(app,/modo:ST\.praticaModo/);assert.match(app,/\/v1\/panorama/);
 assert.match(app,/data-cp-panorama-colar/);assert.doesNotMatch(app,/\/functions\/v1\/conhecimento-ia/);
 assert.match(fs.readFileSync('release.config.json','utf8'),/src\/studies\/mercado-pratica.js/);
});
