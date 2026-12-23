'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const R = path.join(__dirname, '..');
const M = require('../src/shared/ipos-eventos-v1697.js');
const coletor = () => import('../scripts/atualizar-ipos-eventos.mjs');

test('B3: só desdobramento, grupamento e bonificação, com o fator certo', async () => {
  const { eventosB3 } = await coletor();
  const x = (label, factor) => ({ label, factor, isinCode: 'BRXXXXACNOR1', lastDatePrior: '18/12/2026' });
  const r = eventosB3([{ stockDividends: [x('DESDOBRAMENTO', '300,00000000000'), x('GRUPAMENTO', '0,10000000000'), x('BONIFICACAO', '10,00000000000'), x('RESG TOTAL RV', '100')] }], 'XXXX', '2026-01-01');
  assert.deepEqual(r.map((e) => [e.tk, e.tipo, e.mult]), [['XXXX3', 'desdobramento', 4], ['XXXX3', 'grupamento', 0.1], ['XXXX3', 'bonificacao', 1.1]]);
  assert.equal(r[0].inicio, '2026-12-21', 'sexta → segunda');
});

test('Nasdaq: razão, datas e calendário de IPO', async () => {
  const { multDaRazao, splitsUs, iposUs, juntarSplits } = await coletor();
  assert.deepEqual([multDaRazao('4 : 1'), multDaRazao('1 : 10'), multDaRazao('5.000%'), multDaRazao('x')], [4, 0.1, 1.05, null]);
  const s = splitsUs({ data: { rows: [{ symbol: 'AAA', name: 'A', ratio: '1 : 10', executionDate: '12/30/2026' }] } });
  assert.deepEqual([s[0].data, s[0].tipo], ['2026-12-30', 'grupamento']);
  const i = iposUs({ data: { priced: { rows: [{ proposedTickerSymbol: 'BBB', companyName: 'B', proposedSharePrice: '17.00', pricedDate: '12/10/2026' }] }, upcoming: { upcomingTable: { rows: null } } } });
  assert.deepEqual([i.length, i[0].estado, i[0].data], [1, 'precificado', '2026-12-10']);
  assert.throws(() => iposUs({}), /calendário/);
  assert.throws(() => splitsUs({ data: null }), /splits/);
  assert.deepEqual(juntarSplits(s, [{ tk: 'OLD', data: '2026-12-01' }, { tk: 'VELHO', data: '2026-01-01' }], '2026-12-22').map((x) => x.tk), ['OLD', 'AAA']);
});

test('bloco que falha mantém o anterior marcado como antigo', async () => {
  const { bloco } = await coletor();
  const b = bloco({ erro: 'HTTP 403' }, { coletado_em: '2026-12-20T00:00:00Z', itens: [1] }, 'F', '2026-12-22T00:00:00Z');
  assert.deepEqual([b.estado, b.antigo, b.coletado_em, b.itens], ['falhou', true, '2026-12-20T00:00:00Z', [1]]);
});

const DOC = {
  br_eventos: { estado: 'ok', fonte: 'B3', coletado_em: '2026-12-22T12:00:00Z', itens: [{ tk: 'AAAA3', tipo: 'desdobramento', mult: 4, com: '2999-01-04', inicio: '2999-01-05' }, { tk: 'BBBB3', tipo: 'grupamento', mult: 0.1, com: '2020-01-06', inicio: '2020-01-07' }] },
  br_ofertas: { estado: 'ok', fonte: 'CVM', coletado_em: '2026-12-22T12:00:00Z', itens: [] },
  us_ipos: { estado: 'falhou', antigo: true, fonte: 'Nasdaq', coletado_em: '2026-12-01T12:00:00Z', itens: [{ tk: 'ZZZ', nome: 'Z', estado: 'previsto', data: '2999-01-01' }] },
  us_splits: { estado: 'ok', fonte: 'Nasdaq', coletado_em: '2026-12-22T12:00:00Z', itens: [] },
};

test('linhas: país, próximos/recentes e carteira', () => {
  assert.deepEqual(M.linhas(DOC, { hj: '2026-12-22' }).map((x) => x.tk), ['AAAA3']);
  assert.deepEqual(M.linhas(DOC, { quando: 'rec', hj: '2026-12-22' }).map((x) => x.tk), ['BBBB3']);
  assert.equal(M.linhas(DOC, { hj: '2026-12-22', meus: new Set(['AAAA3']) })[0].meu, true);
  assert.equal(M.linhas(DOC, { pais: 'us', hj: '2026-12-22' }).length, 1);
  assert.equal(M.efeito(0.1), 'cada 10 ações viram 1');
});

test('tela: abre na Agenda, lê uma vez, filtra e não rola de lado em 390 px', async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined), args: ['--no-sandbox'] });
  try {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
    let pedidos = 0;
    await p.route('**/*', (r) => (r.request().url().includes('ipos-eventos.json') ? (pedidos++, r.fulfill({ json: DOC, headers: { 'Access-Control-Allow-Origin': '*' } })) : r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><body><div id="agbox">agenda</div></body>' })));
    await p.goto('http://app.teste/');
    await p.addScriptTag({ content: "window.MKT={tab:'ag'};window.pfCalc=()=>({pos:[{tk:'AAAA3'}]});" });
    await p.addScriptTag({ content: fs.readFileSync(path.join(R, 'src/shared/ipos-eventos-v1697.js'), 'utf8') });
    await p.evaluate(() => document.dispatchEvent(new Event('diario:render')));
    assert.equal(pedidos, 0, 'fechado não lê');
    await p.click('[data-ie-abre]');
    await p.waitForSelector('.ie-l');
    assert.match(await p.textContent('.ie97'), /AAAA3.*Na sua carteira/s);
    await p.click('[data-ie-pais="us"]');
    assert.match(await p.textContent('.ie97'), /ZZZ[\s\S]*dado antigo/);
    await p.evaluate(() => { document.dispatchEvent(new Event('diario:render')); window.dispatchEvent(new Event('diario:render')); });
    assert.equal(await p.locator('.ie97').count(), 1);
    assert.equal(pedidos, 1);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= 390), true);
    await p.evaluate(() => { window.MKT.tab = 'nt'; document.dispatchEvent(new Event('diario:render')); });
    assert.equal(await p.locator('.ie97').count(), 0);
  } finally { await browser.close(); }
});

test('eventos do Brasil vêm da base das fichas: fator certo e resgate de ações fora', async () => {
  const C = await import('../scripts/atualizar-ipos-eventos.mjs');
  const f = { empresas: { 1: { spl: [{ tipo: 'RESG TOTAL RV', cl: '3', com: '2026-12-08', f: 100 }, { tipo: 'BONIFICACAO', cl: '3', com: '2026-12-10', ap: '2026-12-01', f: 10 }, { tipo: 'GRUPAMENTO', cl: '4', com: '2026-11-19', f: 0.027 }, { tipo: 'DESDOBRAMENTO', cl: '3', com: '2020-01-01', f: 100 }] } } };
  const r = C.eventosDasFichas(f, { ABCD3: '1', ABCD4: '1' }, '2025-12-22');
  assert.deepEqual(r.map((x) => [x.tk, x.tipo, x.mult]), [['ABCD4', 'grupamento', 0.027], ['ABCD3', 'bonificacao', 1.1]]);
});
