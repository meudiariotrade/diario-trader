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
test('v1712: causa no começo da frase sai sem quebrar a pontuação', () => {
  assert.equal(E.cortarCausa('O petróleo recua três por cento. Em meio a esse movimento, as ações se dividem: a Prio cai. Até a próxima.', '[]'), 'O petróleo recua três por cento. As ações se dividem: a Prio cai. Até a próxima.');
  for (const t of ['A bolsa é pressionada por juros.', 'Graças a isso, o dólar cai, puxado por fluxo, e a bolsa sobe.', 'O Ibovespa sobe e, em meio a dúvidas, o dólar cai.', 'Pesando sobre tudo, há o Fed.']) assert.doesNotMatch(E.cortarCausa(t, '[]'), /[.,;]\s*[,;.]|^[,.]|\s[,.]/, t);
});
test('hora falada', () => { assert.equal(E.horaFalada('13:00'), 'São treze horas'); assert.equal(E.horaFalada('10:01'), 'São dez horas e um minuto'); assert.equal(E.horaFalada('21:22'), 'São vinte e uma horas e vinte e dois minutos'); assert.equal(E.horaFalada('x'), ''); });
test('coluna de texto vai para a esquerda, número fica à direita', () => {
  const A = require('../src/shared/tabelas-alinhadas-v1711.js');
  assert.equal(A.lado(['Todos os mercados', 'Títulos e ações'], 'right'), 'e'); assert.equal(A.lado(['+1,2%', '—', '−3,4%'], 'right'), 'd'); assert.equal(A.lado(['R$ 5,65', 'US$ 1.200,00'], 'right'), 'd');
  assert.equal(A.lado(['22/12/2026', '10:30'], 'end'), 'd'); assert.equal(A.lado(['Neutra'], 'center'), 'c'); assert.equal(A.lado(['1,2'], 'left'), 'e'); assert.equal(A.lado([], 'right'), 'd'); assert.equal(A.lado(['PETR4', 'VALE3'], 'right'), 'e'); assert.equal(A.lado(['5 de 8', '7 de 8'], 'right'), 'd');
  for (const f of ['src/index.html', 'src/terminal.html', 'src/service-worker.js']) assert.match(ler(f), /tabelas-alinhadas-v1711/);
});
test('no navegador: título na reta da coluna, também depois de trocar as linhas e de ordenar', { timeout: 180000 }, async () => {
  const { withApp } = require('./helpers/app.cjs');
  await withApp(async (browser, base) => { for (const vp of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    const p = await browser.newPage({ viewport: vp, serviceWorkers: 'block' }); await p.route('https://**', (r) => r.abort()); await p.goto(base + '/?demo=1'); await p.waitForFunction(() => window.DIARIO_PRONTO === true);
    const fora = () => p.evaluate(() => { const tx = (e) => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); }, t = document.getElementById('t1711'), H = [...t.tHead.rows[0].cells]; return H.map((h, i) => Math.max(...[...t.tBodies[0].rows].map((r) => { const a = tx(h), b = tx(r.cells[i]); return Math.min(Math.abs(a.left - b.left), Math.abs(a.right - b.right)); }))).map(Math.round); });
    await p.evaluate(() => { const d = document.createElement('div'); d.className = 'ui-table-scroll'; d.innerHTML = '<table id="t1711" style="width:100%"><thead><tr><th style="text-align:left">Ativo</th><th style="text-align:left">Variação</th><th>Mais sensível</th></tr></thead><tbody><tr><td>PETR4</td><td>+1,20%</td><td>Todos os mercados</td></tr><tr><td>VALE3</td><td>−0,30%</td><td>Títulos</td></tr><tr><td>ITUB4</td><td>+12,00%</td><td>Bancos</td></tr></tbody></table>'; document.body.prepend(d); });
    await p.waitForTimeout(1000); assert.deepEqual(await fora(), [0, 0, 0], vp.width + ' ao abrir');
    await p.evaluate(() => { const t = document.getElementById('t1711'); t.tBodies[0].innerHTML = '<tr><td>BBAS3</td><td>−9,99%</td><td>Crédito</td></tr>'; t.tHead.rows[0].cells[1].setAttribute('aria-sort', 'descending'); });
    await p.waitForTimeout(300); assert.deepEqual(await fora(), [0, 0, 0], vp.width + ' ordenada'); await p.close();
  } });
});
