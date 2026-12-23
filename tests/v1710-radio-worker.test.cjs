// v1710: o Worker da Rádio de ponta a ponta, com a IA simulada: a versão "planilha" é reprovada e reescrita.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
test('roteiro reprovado volta para a IA com os motivos, e o app recebe a versão corrigida', async () => {
  const src = fs.readFileSync(path.join(__dirname, '../cloudflare/diario-screeners/aurea-radio-v1406.mjs'), 'utf8');
  const dir = path.join(__dirname, '../cloudflare/diario-screeners'), nome = path.join(dir, '.teste-radio-v1710.mjs');
  const ruim = 'O mercado segue em lateralização, com humor misto e cautela redobrada diante da ausência de novos gatilhos no dia.';
  const bom = 'O petróleo cai mais de três por cento e a Petrobras sobe. Os dados não mostram a causa. O índice dólar D X Y avança e o real também ganha força. O IPCA quinze veio em linha com a projeção.';
  globalThis.__pedidos = []; globalThis.__saidas = [ruim, bom];
  const falso = src.replace(/import \{autenticarUsuario\}.*\n/, 'const autenticarUsuario=async()=>"u1";\n').replace(/import \{generate\}.*\n/, 'const generate=async(env,p,ed,v,o)=>{globalThis.__pedidos.push([p,o.sistemaMotor]);return {text:JSON.stringify({resultado:{manchete:"Petróleo cai",roteiro:globalThis.__saidas.shift(),hipoteses:[]}}),model:"m"}};\n');
  fs.writeFileSync(nome, falso);
  try {
    const { radioAureaV1406 } = await import(require('node:url').pathToFileURL(nome).href);
    const r = await radioAureaV1406(new Request('https://x/v1/aurea-radio', { method: 'POST', headers: { Origin: 'https://meudiariotrade.github.io', 'Content-Type': 'application/json' }, body: JSON.stringify({ programa: 'plantao', formato: 'boletim', horaSP: '13:31', pilula: 'Tim Ferriss: frase', ligacoes: [{ fato: 'o petróleo cai 3,5%; Petrobras sobe 0,56%', leitura: 'as ações do setor aqui andam na contramão' }], surpresas: [{ dado: 'IPCA-15 no mês', resultado: '0,67%', comparacao: 'praticamente em linha com a projeção' }] }) }), {});
    const j = await r.json(); assert.equal(r.status, 200, JSON.stringify(j));
    assert.equal(__pedidos.length, 2); assert.match(__pedidos[1][0], /REVISOR: .*lateralização/); assert.match(__pedidos[0][0], /contramão/); assert.match(__pedidos[0][0], /IPCA-15/); assert.doesNotMatch(__pedidos[0][0], /Ferriss/);
    assert.match(__pedidos[0][1], /CINCO BLOCOS/); assert.match(j.roteiro, /O índice dólar avança/); assert.deepEqual(j.revisao, []);
  } finally { fs.unlinkSync(nome); }
});
