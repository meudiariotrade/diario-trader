// v1710: a voz lia a própria instrução ("fala suave...") e o roteiro era uma lista de cotações.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { pathToFileURL } = require('node:url');
const raiz = path.join(__dirname, '..'), ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');
require('../src/shared/radio-editorial-v1710.js'); require('../src/shared/estado-mercado.js');
const E = globalThis.DiarioRadioEditorial;
const ANTIGO = 'O mercado financeiro opera em um ambiente de lateralização e consolidação. O Ibovespa sobe zero vírgula trinta e sete por cento. O S&P quinhentos à vista sobe zero vírgula dezesseis por cento, o Nasdaq zero vírgula trinta e três por cento e o Dow Jones zero vírgula treze por cento. Vale notar que os futuros variam, refletindo um humor misto. O índice dólar, o índice dólar D X Y, registra alta. O Brasil divulgou a prévia da inflação, o C P I. Mantenha a atenção redobrada, lembrando que, como diz Tim Ferriss, a perda importa.';

test('nenhum caminho da voz manda orientação no texto falado', async () => {
  const { sintetizarGeminiV1504 } = await import(pathToFileURL(path.join(raiz, 'cloudflare/diario-screeners/tts-gemini-v1504.mjs')).href);
  const corpos = [], fetch = async (u, o) => { corpos.push(JSON.parse(o.body)); return { ok: false, status: 400, json: async () => ({}) }; };
  await assert.rejects(sintetizarGeminiV1504({ GEMINI_API_KEY: 'k' }, { estilo: 'calm', texto: 'Bom dia.' }, 'Charon', { fetch, modelos: ['m-v1710'] }));
  assert.equal(corpos.length, 3); // com tom, sem tom, Interactions
  const falas = corpos.map((b) => (b.contents ? b.contents[0].parts[0].text : b.input[0].content[0].text));
  assert.deepEqual(falas, ['Bom dia.', 'Bom dia.', 'Bom dia.']);
  assert.equal(corpos[0].contents[0].parts[0].speech_metadata.style, 'calm');
  assert.equal(corpos[2].input[0].content[0].annotations[0].style, 'calm');
  for (const b of corpos) assert.equal(b.systemInstruction, undefined);
  assert.doesNotMatch(ler('cloudflare/diario-screeners/tts-gemini-v1504.mjs'), /DIRECTOR'S NOTES/);
});
test('ligações dizem o que o preço mostra, sem causa', () => {
  const q = { BRENT: -3.5, PETR4: 0.56, PRIO3: 0.4, USDBRL: -0.22, DXY: 0.23, IBOV: 0.37, SPX: 0.16, BTC: 3.3, NASDAQ: 0.33 }, L = E.ligacoes((k) => q[k]);
  assert.equal(L[0].fato, 'o petróleo cai 3,5%; Petrobras sobe 0,56% e Prio sobe 0,40%');
  assert.equal(L[0].leitura, 'as ações do setor aqui andam na contramão');
  assert.ok(L.some((l) => l.leitura === 'o real se sai melhor que as principais moedas hoje'));
  assert.deepEqual(E.ligacoes(() => null), []);
  assert.match(E.ligacoes((k) => q[k], { passado: true })[0].fato, /caiu 3,5%/);
  assert.doesNotMatch(JSON.stringify(L), /porque|por causa|devido/);
});
test('dado do Brasil é IPCA e diferença mínima não vira surpresa', () => {
  assert.equal(E.nomeDado('Mid-month CPI MoM', 'BR'), 'IPCA-15 no mês'); assert.equal(E.nomeDado('IPCA-15 anual', 'BR'), 'IPCA-15 em 12 meses');
  assert.equal(E.nomeDado('Inflação ao consumidor (CPI) mensal', 'BR'), 'IPCA no mês'); assert.equal(E.nomeDado('Inflação ao consumidor (CPI) anual', 'US'), 'Inflação ao consumidor em 12 meses');
  assert.equal(E.nomeDado('PIB tri/tri final', 'US'), 'PIB final no trimestre, em ritmo anual');
  const s = E.surpresas([{ p: 'BR', t: 'IPCA-15 mensal', atual: '0,67%', proj: '0,66%', hora: '09:00' }, { p: 'US', t: 'PIB tri/tri', atual: '4,3%', proj: '3,9%', hora: '10:30' }, { p: 'US', t: 'Taxa de desemprego', atual: '4,6%', proj: '4,4%' }, { p: 'US', t: 'PCE mensal', atual: '' }]);
  assert.equal(s.length, 3); assert.match(s[0].comparacao, /praticamente em linha/); assert.match(s[1].leitura, /tirar a pressa/); assert.match(s[2].leitura, /mais fraca/);
});
test('revisor reprova o boletim antigo e o ouvido é respeitado', () => {
  const r = E.revisar(ANTIGO); assert.equal(r.ok, false);
  for (const rx of [/lateraliza/, /humor misto/, /citação/, /cautela/, /IPCA/, /mais de dois números/]) assert.ok(r.problemas.some((p) => rx.test(p)), String(rx));
  assert.ok(E.revisar('O petróleo cai três por cento e a Petrobras sobe. Os dados não mostram a causa. Às dez e meia sai o P C E.').ok);
  const f = E.limparFala(ANTIGO); assert.doesNotMatch(f, /D X Y|à vista/); assert.match(f, /O índice dólar registra/);
});
test('Worker usa os cinco blocos, reescreve quando reprovado e não recebe mais a frase de autor', () => {
  const w = ler('cloudflare/diario-screeners/aurea-radio-v1406.mjs'), a = ler('src/intelligence/etapa1.js');
  assert.match(w, /Ed\.BLOCOS/); assert.match(w, /Ed\.REGRAS/); assert.match(w, /REVISOR: /); assert.doesNotMatch(w, /pilula/);
  assert.match(E.BLOCOS, /1\).*2\).*3\).*4\).*5\)/); assert.match(E.REGRAS, /nunca diga por que um ativo se moveu/);
  assert.match(a, /ligacoes:ctxEd\.ligacoes/); assert.doesNotMatch(a, /reflexão do dia sobre/); assert.doesNotMatch(a, /índice dólar D X Y/);
  assert.match(ler('src/index.html'), /radio-editorial-v1710/); assert.match(ler('src/service-worker.js'), /radio-editorial-v1710/);
});
