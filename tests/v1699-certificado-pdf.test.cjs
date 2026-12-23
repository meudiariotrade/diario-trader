// v1699: todo PDF com número de empresa leva o certificado. PDF novo que esquecer quebra aqui.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const R = path.resolve(__dirname, '..'), ler = (f) => fs.readFileSync(path.join(R, f), 'utf8');
test('cada gerador de PDF da área de análises anexa o certificado', () => {
  for (const f of fs.readdirSync(path.join(R, 'src/analysis')).filter((x) => x.endsWith('.js'))) { const s = ler('src/analysis/' + f), n = (s.match(/PDFDocument\.create\(\)/g) || []).length; if (n) assert.ok((s.match(/\.anexar\(|origem\(doc,P,fonts/g) || []).length >= n, f + ': ' + n + ' PDF(s) sem certificado'); }
});
test('módulos carregam antes de quem usa e entram no modo offline', () => {
  const h = ler('src/index.html'), t = ler('src/terminal.html'), sw = ler('src/service-worker.js'); assert.ok(h.indexOf('taxas-registro-v1699') < h.indexOf('dados-unicos-v1652') && h.indexOf('dados-certificados-v1699') < h.indexOf('dados-unicos-v1652') && h.indexOf('pdf-kit-v1528') < h.indexOf('certificado-pdf-v1699'));
  assert.ok(t.indexOf('taxas-registro-v1699') > 0 && t.indexOf('taxas-registro-v1699') < t.indexOf('dados-unicos-v1652')); for (const m of ['taxas-registro', 'dados-certificados', 'certificado-pdf', 'painel-fiscal']) assert.ok(sw.includes('src/shared/' + m + '-v1699.js'), m);
});
test('Central de Saúde mostra o Fiscal', () => assert.match(ler('src/shared/data-recovery-engine-v1409.js'), /DiarioPainelFiscal\?\.html/));
test('linha com ficha oficial não é completada pela recuperação', () => { const E = require('../src/shared/data-recovery-engine-v1409.js'), st = { getItem: () => JSON.stringify({ ativos: { 'BR:BRAV3': { i: { pl: { v: 3.6 } } }, BRAV3: { i: { pl: { v: 3.6 } } } } }), setItem() {} }, r = { ticker: 'BRAV3', pl: null, fiscal: { ate: '2026-09-30' } }; assert.equal(E.mesclarComScreener(r, 'BR', st).pl, null); });
