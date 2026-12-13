const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { withApp } = require('./helpers/app.cjs');
const rd = (f) => fs.readFileSync(path.resolve(__dirname, '..', f), 'utf8');

test('v1528: Teses & Quant, Mesa Redonda e moldura dos relatórios usam o kit visual', () => {
  const tq = rd('src/analysis/research-teses-quant.js');
  assert.match(tq, /DiarioPDFKit\?\.criar\?\./);
  assert.match(tq, /KP\.rodapes\(0\)/);
  const an = rd('src/analysis/analises.js');
  assert.match(an, /DiarioPDFKit\?\.criar\?\./);
  assert.match(an, /K\.rodapes\(0\)/);
  const core = rd('src/domains/core/04-analises-e-estudos.js');
  assert.match(core, /function pdfMoldura1528/);
  assert.match(core, /pdfMoldura1528\(o, e\)/);
  assert.match(core, /padStart\(2, "0"\)/);
});

test('v1528: moldura jsPDF desenha faixa escura, rótulo dourado e rodapé numerado', () => {
  const core = rd('src/domains/core/04-analises-e-estudos.js');
  const src = core.slice(core.indexOf('function pdfMoldura1528'), core.indexOf('async function pdfGen'));
  const calls = [];
  const doc = new Proxy({ internal: { getNumberOfPages: () => 3, pageSize: { getWidth: () => 210, getHeight: () => 297 } } }, {
    get: (t, k) => (k in t ? t[k] : (...a) => { calls.push([k, ...a]); }),
  });
  const fn = new Function('window', src + '; return pdfMoldura1528;')({ DiarioPDFKit: {}, DIARIO_DEMO: false });
  fn(doc, { tt: 'Relatório técnico · PETR4' });
  const textos = calls.filter((c) => c[0] === 'text').map((c) => c[1]);
  assert.ok(textos.includes('DIÁRIO DE TRADER'));
  assert.ok(textos.includes('01 / 03') && textos.includes('03 / 03'));
});

test('v1528: dossiê Teses & Quant gera o PDF sem erros', { timeout: 120000 }, async () => withApp(async (browser, base) => {
  const p = await browser.newPage();
  const erros = [];
  p.on('pageerror', (e) => erros.push(e.message));
  await p.route('https://**', (r) => r.abort());
  await p.goto(base + '/?demo=1');
  await p.waitForTimeout(2000);
  const r = await p.evaluate(async () => {
    const pos = ['PETR4', 'VALE3', 'ITUB4'].map((t, i) => ({ ticker: t, empresa: 'Empresa ' + t, setor: 'Setor', precoAtual: 20 + i, precoEntrada: 19 + i, retornoTotalPct: i - 1, saude5: 3.2, fscore: 6, justo: 30, dy: 5, explicacao: 'Selecionada pelos critérios quantitativos.' }));
    localStorage.setItem('diario-carteira-mensal-v1122', JSON.stringify({ posicoes: pos, historico: [] }));
    const out = await window.DiarioResearchTeses.gerarPdfBinarioDossie('mensal');
    const buf = out.bytes;
    return { n: new TextDecoder('latin1').decode(buf.slice(0, 5)) === '%PDF-' ? 1 : 0, ok: buf.length > 3000, nome: out.filename };
  });
  assert.ok(r.ok && r.n >= 1, JSON.stringify(r));
  assert.deepEqual(erros, []);
}));
