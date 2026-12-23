/* v1697 — modelos por setor: contas feitas à mão e ativos das bases reais (preços abaixo são ilustrativos). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const M = require('../src/analysis/modelos-setor-v1697.js');
const raiz = path.resolve(__dirname, '..');
const json = (f) => JSON.parse(fs.readFileSync(path.join(raiz, 'dados-publicos', f), 'utf8'));
const perto = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' ≠ ' + b);
const juros = { selic: { v: 13.75, data: '22/12/2026' }, ipca: { v: 4.82, data: '01/11/2026' } };
const PRECOS = { PETR4: [32, 4.2e11, 1.3], ITUB4: [38, 4e11, 1.9], BBSE3: [35, 6.8e10, 6], WEGE3: [40, 1.68e11, 8], MGLU3: [9, 7e9, 0.6], TAEE11: [39.02, 13.4e9, 1.7] };
function real(tk) {
  const g = json('guia-setor-br.json'), x = json('fichas-extras-br.json'), fx = x.empresas[x.tickers[tk]], [preco, cap, pvp] = PRECOS[tk];
  return M.calcular({ ticker: tk, emp: g.empresas[g.tickers[tk]], banco: tk === 'ITUB4' || tk === 'BBSE3', preco, cap, vpa: preco / pvp, roe: 15, dpa: preco * 0.07, ltm: fx.ltm, acoes: fx.acoes.n, juros });
}

test('contas básicas conferidas à mão', () => {
  perto(M.pvpJusto(0.20, 0.15, 0.05), 1.5);              // (20−5)/(15−5)
  perto(M.plJusto(0.15, 0.05, 0.20), 7.5);               // (1−5/20)/(15−5)
  perto(M.plJusto(0.15, 0.05, 0.02), 2);                 // piso de 20% distribuído
  perto(M.lucroResidual(10, 0.2, 0.1, 0, 2), 10 + 1 / 1.1 + 0.5 / 1.21);
  perto(M.doisEstagios(1, 0, 0, 0.1, 2), 10);            // perpetuidade 1/0,10
  perto(M.porEv(100, 6, 200, 10), 40);
  perto(M.porRoic(1000, 0.2, 0.15, 0.05, 200, 10), 130); // (1000×1,5−200)/10
  assert.equal(M.doisEstagios(-1, 0, 0, 0.1), null);
  assert.equal(M.pvpJusto(0.04, 0.15, 0.05), null);
});

test('unit não divide pelo número de ações', () => {
  perto(M.papeisDe({ ticker: 'TAEE11', cap: 3000e6, preco: 30, acoes: 300e6 }), 100);
  assert.equal(M.papeisDe({ ticker: 'TAEE11', acoes: 300e6 }), null);
  perto(M.papeisDe({ ticker: 'PETR4', acoes: 300e6 }), 300);
});

test('resumo: mínimo, mediana, máximo e divergência', () => {
  const r = M.resumo([{ status: 'ok', base: 10 }, { status: 'ok', base: 30 }, { status: 'nao' }, { status: 'ok', base: 12 }], 24);
  assert.deepEqual([r.min, r.med, r.max, r.n, r.diverge], [10, 12, 30, 3, true]);
  perto(r.dif, -0.5);
});

test('ativos reais: cada família com os seus modelos', () => {
  const fam = { PETR4: 'ciclicas', ITUB4: 'bancos', BBSE3: 'seguros', WEGE3: 'geral', MGLU3: 'varejo', TAEE11: 'utilities' };
  for (const [tk, f] of Object.entries(fam)) {
    const c = real(tk);
    assert.equal(c.familia, f, tk);
    assert.ok(c.modelos.length >= 2 && c.modelos.length <= 3, tk);
    assert.ok(c.resumo && c.resumo.med > 0, tk);
    for (const m of c.modelos) {
      assert.ok(m.formula && m.engana && m.entradas.length, tk);
      if (m.status === 'ok') { assert.ok(m.base > 0); if (m.cons) assert.ok(m.cons <= m.base, tk + ' ' + m.nome); if (m.otim) assert.ok(m.otim >= m.base, tk + ' ' + m.nome); }
      else assert.ok(m.motivo);
    }
    if (f === 'bancos' || f === 'seguros') assert.doesNotMatch(c.modelos.map((m) => m.nome).join(), /EV|Caixa|FCL/);
  }
});

test('ITUB4: P/VP justificado refeito à mão', () => {
  const g = json('guia-setor-br.json'), emp = g.empresas[g.tickers.ITUB4];
  const M2 = require('../src/analysis/guia-setor-motor-v1685.js');
  const l = M2.preparar(emp).slice(-5).map((x) => x.roe / 100).sort((a, b) => a - b);
  const media = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const roe = media([0.15, media(l)]), k = (13.75 + 3.5) / 100, ipca = 0.0482;
  perto(real('ITUB4').modelos[0].base, (roe - ipca) / (k - ipca) * (38 / 1.9));
});

test('prejuízo não gera P/L; falta de base vira aviso', () => {
  const a = {}; for (let y = 2016; y <= 2025; y++) a[y] = { rec: 1000, luc: -50, pl: 500, at: 900, div: 100, cx: 20, fco: -10, cap: 5, ebit: -20, da: 5 };
  const c = M.calcular({ ticker: 'XXXX3', familia: 'varejo', emp: { a }, preco: 10, cap: 1e9, acoes: 1e8, juros });
  assert.deepEqual(c.modelos.map((m) => m.status), ['nao', 'nao']);
  assert.equal(c.resumo, null);
  assert.match(M.calcular({ ticker: 'XXXX3', preco: 10, juros }).erro, /faltam dados/);
});

test('FII: rendimento ÷ (NTN-B + prêmio) e P/VP', () => {
  const c = M.calcularFii({ ticker: 'ABCD11', preco: 100, dy: 10, vp: 110, ntnb: { v: 7, data: '2026-12-21' } });
  perto(c.modelos[0].base, 100);                    // 10 ÷ (7% + 3%)
  perto(c.modelos[0].cons, 10 / 0.11);
  perto(c.modelos[1].base, 110);
  assert.equal(M.calcularFii({ ticker: 'ABCD11', preco: 100 }).modelos[0].status, 'faltam');
});

test('gancho: script no app e no offline', () => {
  const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');
  assert.match(ler('src/index.html'), /modelos-setor-v1697\.js/);
  assert.match(ler('src/service-worker.js'), /"src\/analysis\/modelos-setor-v1697\.js"/);
  assert.match(ler('src/analysis/analises-plus.js'), /DiarioModelosSetor\?\.html\?\./);
});

test('tela em 390 px: desenha sem rolagem lateral e sem erro', async () => {
  const { withApp } = require('./helpers/app.cjs');
  await withApp(async (browser, url) => {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } }), erros = [];
    p.on('pageerror', (e) => erros.push(e.message));
    await p.route(url + '/vazio', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta name="viewport" content="width=device-width"><body><div id="x"></div>' }));
    await p.goto(url + '/vazio');
    await p.evaluate(() => { window.DiarioDados = { macro: { selic: () => ({ v: 13.75, data: '2026-12-22' }), ipca12: () => ({ v: 4.82, data: '2026-11-01' }), ntnb: () => null }, carregar: async () => {} }; });
    for (const s of ['guia-setor-motor-v1685', 'modelos-setor-v1697']) await p.addScriptTag({ url: url + '/src/analysis/' + s + '.js' });
    await p.evaluate(() => {
      const pinta = () => { document.getElementById('x').innerHTML = DiarioModelosSetor.html({ ticker: 'ITUB4', isBanco: true, preco: 38, vpa: 20, roe: 21, cap: 4e11 }, null, pinta) + DiarioModelosSetor.htmlFii({ ticker: 'ABCD11', cotacao: 100, dy: 10, p_vp: 0.9 }, '2026-12-22', pinta); };
      pinta();
    });
    await p.waitForFunction(() => document.querySelectorAll('.ms17:not([aria-busy])').length === 2);
    await p.$$eval('.ms17 details', (l) => l.forEach((x) => { x.open = true; }));
    const t = await p.textContent('#x');
    assert.match(t, /P\/VP justificado/); assert.match(t, /Tesouro IPCA\+/);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
    assert.deepEqual(erros, []);
    await p.screenshot({ path: '/tmp/ms17.png', fullPage: true });
  });
});
