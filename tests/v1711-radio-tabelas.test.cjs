// v1711: causa inventada e hora torta na Rádio; título de coluna fora da reta do conteúdo.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
require('../src/shared/radio-editorial-v1710.js'); const E = globalThis.DiarioRadioEditorial;
const REAL = 'Boa tarde. São quatro menos seis da tarde em Brasília, e o Ibovespa avança zero vírgula quarenta e três por cento, impulsionado pelo apetite ao risco em Nova York, onde o S&P quinhentos sobe zero vírgula cinquenta e sete por cento. O petróleo Brent desaba três vírgula trinta e oito por cento, pesando sobre os ativos do setor, enquanto o Bitcoin avança.';
test('o texto que foi ao ar perde a causa inventada e ganha a hora certa', () => {
  assert.ok(E.revisar(REAL).problemas.some((p) => /causa afirmada/.test(p)));
  const t = E.acertarHora(E.cortarCausa(REAL, '[]'), '15:54');
  assert.equal(t, 'Boa tarde. São quinze horas e cinquenta e quatro minutos em Brasília, e o Ibovespa avança zero vírgula quarenta e três por cento, enquanto o S&P quinhentos sobe zero vírgula cinquenta e sete por cento. O petróleo Brent desaba três vírgula trinta e oito por cento, enquanto o Bitcoin avança.');
});
test('causa que veio na notícia fica', () => {
  const t = 'O petróleo cai três por cento, pressionado por estoques maiores nos Estados Unidos.', f = '["Petróleo recua com alta dos estoques americanos"]';
  assert.equal(E.cortarCausa(t, f), t); assert.ok(E.revisar(t, { fontes: f }).ok); assert.equal(E.cortarCausa(t, '[]'), 'O petróleo cai três por cento.');
});
test('hora falada', () => { assert.equal(E.horaFalada('13:00'), 'São treze horas'); assert.equal(E.horaFalada('10:01'), 'São dez horas e um minuto'); assert.equal(E.horaFalada('21:22'), 'São vinte e uma horas e vinte e dois minutos'); assert.equal(E.horaFalada('x'), ''); });
