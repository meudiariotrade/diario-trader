'use strict';
/* v1701 — o que os duelos ITUB4 × BBAS3, TAEE11 × KLBN11 e AAPL × MSFT mostraram de errado, com os dados reais de 23/12/2026,
 * e o submenu do Research que vazava da tela no celular. */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const F = require('../src/shared/dados-certificados-v1699.js'), C = require('../scripts/cvm-12m.cjs'), X = require('./fixtures/v1701-duelos.json');
const { withApp } = require('./helpers/app.cjs');
const hoje = '2026-12-23', ap = (t, extra) => F.aplicar({ ...X.linhas[t], ...extra }, X.fichas[t], { hoje });
const perto = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, (m || '') + ' ' + a + ' × ' + b);

const cab = 'CNPJ_CIA;DT_REFER;VERSAO;ORDEM_EXERC;ESCALA_MOEDA;DT_INI_EXERC;DT_FIM_EXERC;CD_CONTA;DS_CONTA;VL_CONTA', docs = new Map([['1'.padStart(14, '0'), { ref: '2026-09-30', versao: 1, arquivo: 'a' }]]);
const dre = (L) => { const s = new Map(); C.fluxos([cab, ...L.map(([cd, ds, v, o = 'ÚLTIMO']) => ['00000000000001', '2026-09-30', 1, o, 'MIL', '2026-01-01', '2026-09-30', cd, ds, v].join(';'))].join('\n'), docs, 'a', 'con', C.contaDre, s); return C.fecha(s.get('00000000000001')); };

test('banco: o lucro do controlador sai da linha preenchida, não da que veio zerada', () => {
  const x = dre([['3.09.01', 'Atribuído aos Sócios da Empresa Controladora', 0], ['3.09.02', 'Atribuído aos Sócios não Controladores', 0], ['3.11', 'Lucro', 8133749], ['3.11.01', 'Atribuído aos Sócios da Empresa Controladora', 5776488], ['3.11.02', 'Atribuído aos Sócios não Controladores', 2357261]]);
  assert.equal(x.atual.lucc, 5776488e3); assert.equal(x.atual.ct.lucc, '3.11.01');
  const n = ap('BBAS3'); perto(n.pl, 7.51, 0.02, 'P/L do BBAS3'); perto(n.roe, 5.92, 0.02); assert.ok(X.fichas.BBAS3.plm > 5e9, 'patrimônio dos minoritários de banco'); perto(n.pl, X.linhas.BBAS3.pl, 0.03, 'igual à segunda fonte');
});
test('sinal trocado do minoritário fecha; diferença de verdade continua de fora', () => {
  const L = (m) => dre([['3.11', 'Lucro', 2395829], ['3.11.01', 'Atribuído a Sócios da Empresa Controladora', 2006756], ['3.11.02', 'Atribuído a Sócios Não Controladores', m]]);
  assert.equal(L(-389073).atual.lucc, 2006756e3); assert.equal(L(389073).atual.lucc, 2006756e3); assert.equal(L(-100000).atual.lucc, undefined); perto(ap('CYRE3').pl, 4.49, 0.02);
});
test('demonstração em branco não é resultado zero (TIMS3 tinha 9 meses no lugar de 12)', () => {
  assert.equal(C.vazio({ rec: 0, luc: 0, ebit: 0 }), true); assert.equal(C.vazio({ rec: 0, luc: 5 }), false, 'holding de seguros tem lucro sem receita'); assert.equal(C.emBranco({ atual: { rec: 1, luc: 1 }, anterior: { rec: 0, luc: 0 } }), true);
  const n = ap('TIMS3'); perto(n.pl, 12.54, 0.02); perto(n.pl, X.linhas.TIMS3.pl, 0.1, 'segunda fonte'); assert.ok(X.fichas.TIMS3.pc.fco.every((v) => v > 0), 'as três parcelas existem');
  assert.equal(F.fichaBR('ABCD3', { cvm12: { ate: '2026-09-30' }, completa: { tri: [{ t: '2026-09-30', rec: 1, luc: 1, pl: 1 }, { t: '2026-06-30', rec: 1, luc: 1, pl: 1 }, { t: '2026-03-31', rec: 1, luc: 1, pl: 1 }, { t: '2025-12-31', rec: 0, luc: 0, pl: 1 }] } }, { hoje }).luc_tri, null);
});
test('unit: provento anual da CVM é por ação e vira por unit uma vez só', () => {
  const r = X.linhas.TAEE11, n = ap('TAEE11'), m = F.aplicar(n, X.fichas.TAEE11, { hoje }); n.dividendos_anuais.forEach((x, i) => perto(x.dpa, r.dividendos_anuais[i].dpa * 3, 0.001)); assert.deepEqual(m.dividendos_anuais, n.dividendos_anuais, 'aplicar duas vezes não multiplica de novo'); assert.deepEqual(F.desfazer(n).dividendos_anuais, r.dividendos_anuais);
  perto(ap('KLBN11').dividendos_anuais[0].dpa, X.linhas.KLBN11.dividendos_anuais[0].dpa * 5, 0.001); assert.deepEqual(ap('BBAS3').dividendos_anuais, X.linhas.BBAS3.dividendos_anuais, 'ação comum não muda');
});
test('número de ações: quando mercado e P/VP desmentem a CVM, o indicador por ação não sai', () => {
  const t = ap('TFCO4'); assert.equal(t.pl, null); assert.equal(t.fiscal.st.pl, 'conf'); assert.ok(t.fiscal.falhas.includes('M4')); assert.ok(ap('TAEE3').pl > 0, 'ação de quem tem unit não é punida');
  const { provas } = F.provar({ ...X.fichas.BBAS3, lucc: X.fichas.BBAS3.luc }, 14.5, F.segundaFonte(X.linhas.BBAS3), { hoje }); assert.equal(provas.find((p) => p.id === 'F4').ok, false, 'o erro antigo do BBAS3 agora acende o aviso');
});
test('EV/EBITDA de ciclo desconta a dívida e os minoritários do balanço', () => {
  const n = ap('KLBN11'), f = X.fichas.KLBN11; assert.equal(n.minoritarios_brl, f.plm); perto(n.divida_liquida_brl, f.div - f.cx, 1);
  require('./helpers/macro-teste.cjs'); const SI = require('../src/analysis/screeners-inteligencia.js'), j = SI.precoJustoAcao(n, { selic: 13.75, juroReal: 7.3 }).justo, conta = ((f.ebit + f.da) * 5 - (f.div - f.cx) - f.plm) / f.acoes * 5; perto(j, conta, 0.02);
});

function rel() { const sb = { console, setTimeout, clearTimeout, URL, document: { createElement: () => ({}), getElementById: () => null, head: { appendChild() {} } } }; sb.window = sb; sb.globalThis = sb; sb.self = sb; for (const f of ['src/shared/dados-certificados-v1699.js', 'src/analysis/screeners-inteligencia.js', 'src/analysis/screeners-relatorio.js', 'src/analysis/guia-setor-motor-v1685.js']) vm.runInNewContext(fs.readFileSync(f, 'utf8'), sb, { filename: f }); return sb; }
test('duelo: quem está acima do preço justo não vence a margem; foto e fonte certas', () => {
  const sb = rel(), R = sb.DiarioScreenersRelatorio, I = sb.DiarioScreenersInteligencia, rs = [[-5.4, 'AAPL'], [-105.8, 'MSFT']].map(([m, t]) => ({ ...X.linhas[t], ticker: t, preco_referencia: 100, preco_justo: 100 / (1 - m / 100) })), st = rs.map((r) => I.diagnostics('US', r, Date.now()));
  const c = R.construirTabelaComparativa('US', rs, st), v = R.construirVereditoComparativo(c, st).criterios.find((x) => x.titulo === 'Melhor margem de segurança'); assert.equal(v.vencedor, null); assert.match(v.detalhe, /Nenhum tem desconto/); assert.equal(c.linhas.at(-1).vencedor, null);
  const foto = (ticker, setor = '') => R.fotoSetorOperacional({ ticker, setor }).path; assert.match(foto('MSFT', 'Technology Services'), /tecnologia/); assert.doesNotMatch(foto('COST'), /bancos/); assert.match(foto('MS'), /bancos/); assert.match(foto('C'), /bancos/); assert.doesNotMatch(foto('KLBN11', 'Non-Energy Minerals'), /mineracao/);
  assert.match(fs.readFileSync('src/analysis/screeners-relatorio.js', 'utf8'), /m==='US'\?'TradingView \(indicadores e cotação\) e SEC/);
});
test('setor: dívida de elétrica usa o último balanço e banco não mostra cartão vazio', () => {
  const M = rel().DiarioGuiaSetorMotor, a = {}; for (let y = 2019; y <= 2025; y++) a[y] = { rec: 4000, luc: 1500, ebit: 3000, da: 100, pl: 8000, div: 12000, cx: 500, fco: 1500, cap: 50, jur: 1300, at: 25000, dvd: 1000 };
  const u = M.caso('utilities', { a }, { tt: { ate: '2026-09-30', dl: 13324, ebitda: 3087 } }), q = u.perguntas[2]; assert.equal(q.r, 'nao'); assert.match(q.x, /^4,3x o EBITDA, dívida de 30\/09\/2026/); assert.match(q.x, /era 3,7x no fim de 2025/);
  const b = M.caso('bancos', { a: { 2024: { luc: 40, pl: 200, at: 2800 }, 2025: { luc: 45, pl: 215, at: 3000 } } }, { banco: { calote: 2, data: '09/2026' } }); assert.ok(b.kpis.length >= 3 && b.kpis.every((k) => k.v !== '—'), JSON.stringify([...b.kpis]));
});
test('submenu do Research cabe no celular desde a primeira tela, sem moldura no tema claro', { timeout: 120000 }, () => withApp(async (browser, url) => {
  const rows = Object.keys(X.fichas).map((t) => X.linhas[t]), base = rows[0]; for (let i = 0; i < 170; i++) rows.push({ ...base, ticker: 'Q' + String.fromCharCode(65 + i % 26) + String.fromCharCode(65 + (i / 26 | 0)) + 'X3' });
  for (const [tema, w] of [['light', 390], ['dark', 360]]) {
    const p = await (await browser.newContext({ viewport: { width: w, height: 844 }, serviceWorkers: 'block' })).newPage(); await p.addInitScript((t) => localStorage.setItem('diario-theme', JSON.stringify(t)), tema);
    await p.route(/^https:/, (r) => (/screeners\?market=BR/.test(r.request().url()) ? r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: true, market: 'BR', universe_complete: true, pipeline_origin: 'github-actions-public', last_update: new Date().toISOString(), universe_rows: rows }) }) : r.abort()));
    await p.goto(url); await p.waitForFunction(() => window.DIARIO_PRONTO === true); await p.evaluate(() => { document.getElementById('onb')?.remove(); DiarioRotas.navigate('analises'); }); await p.locator('[data-an-sub]', { hasText: 'Rankings' }).first().click(); await p.evaluate(() => DiarioAnalisesPlus.garantirDados()); await p.waitForSelector('.ap-seg-vis button');
    const m = await p.evaluate(() => { const s = document.querySelector('.ap-seg-vis'), W = document.querySelector('#an-root').getBoundingClientRect().right, b = [...s.querySelectorAll('button')].map((x) => x.getBoundingClientRect()); return { bdr: !!document.getElementById('rbr-css'), dentro: b.every((r) => r.right <= W + 1 && r.height >= 40), linhas: new Set(b.map((r) => Math.round(r.top))).size, n: b.length, borda: getComputedStyle(document.querySelector('#dt393-workspace')).borderTopWidth }; });
    assert.deepEqual(m, { bdr: false, dentro: true, linhas: 2, n: 6, borda: '0px' }, tema);
  }
}));
