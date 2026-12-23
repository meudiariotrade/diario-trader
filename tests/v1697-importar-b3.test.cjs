const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');
const { withApp } = require('./helpers/app.cjs');

const raiz = path.resolve(__dirname, '..');
const modulo = require('../src/portfolio/importar-b3-v1697.js');

// CarteiraCalculo de verdade (a regra de preço médio do app).
const janela = {};
const nucleo = fs.readFileSync(path.join(raiz, 'src/domains/core/01-runtime-estilos.js'), 'utf8');
const fim = nucleo.indexOf('w.CarteiraCalculo = Object.freeze');
const ini = nucleo.lastIndexOf('(function (w) {', fim);
vm.runInNewContext(nucleo.slice(ini, nucleo.indexOf('})(typeof window', fim)) + '})(j)', { j: janela });
const B3 = modulo(janela);

/* gerador de xlsx: zip com deflate, textos compartilhados e inline */
function zip(arquivos) {
  const locais = [], dir = [];
  let pos = 0;
  for (const [nome, texto] of Object.entries(arquivos)) {
    const n = Buffer.from(nome), d = zlib.deflateRawSync(Buffer.from(texto));
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(8, 8); l.writeUInt32LE(d.length, 18); l.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(d.length, 20); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(pos, 42);
    locais.push(l, n, d); dir.push(c, n); pos += 30 + n.length + d.length;
  }
  const cd = Buffer.concat(dir), f = Buffer.alloc(22);
  f.writeUInt32LE(0x06054b50, 0); f.writeUInt16LE(dir.length / 2, 10); f.writeUInt32LE(cd.length, 12); f.writeUInt32LE(pos, 16);
  return Buffer.concat([...locais, cd, f]);
}
function xlsx(abas) {
  const comuns = [], x = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const arq = {};
  const nomes = Object.keys(abas);
  nomes.forEach((nome, i) => {
    arq[`xl/worksheets/sheet${i + 1}.xml`] = '<worksheet><sheetData>' + abas[nome].map((lin, r) => `<row r="${r + 1}">` + lin.map((v, c) => {
      const ref = String.fromCharCode(65 + c) + (r + 1);
      if (v === '') return `<c r="${ref}" s="1"/>`;
      if (typeof v === 'number') return `<c r="${ref}"><v>${v}</v></c>`;
      if (c % 2) return `<c r="${ref}" t="inlineStr"><is><t>${x(v)}</t></is></c>`;
      comuns.push(v); return `<c r="${ref}" t="s"><v>${comuns.length - 1}</v></c>`;
    }).join('') + '</row>').join('') + '</sheetData></worksheet>';
  });
  arq['xl/workbook.xml'] = '<workbook><sheets>' + nomes.map((n, i) => `<sheet name="${x(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>';
  arq['xl/_rels/workbook.xml.rels'] = '<Relationships>' + nomes.map((n, i) => `<Relationship Id="rId${i + 1}" Target="worksheets/sheet${i + 1}.xml"/>`).join('') + '</Relationships>';
  arq['xl/sharedStrings.xml'] = '<sst>' + comuns.map((s) => `<si><t>${x(s)}</t></si>`).join('') + '</sst>';
  return zip(arq);
}
const CAB = ['Data do Negócio', 'Tipo de Movimentação', 'Mercado', 'Prazo/Vencimento', 'Instituição', 'Código de Negociação', 'Quantidade', 'Preço', 'Valor'];
const neg = (d, lado, tk, q, p, mercado = 'Mercado à Vista') => [d, lado, mercado, '-', 'CORRETORA SEGREDO', tk, q, p, typeof q === 'number' ? q * p : ''];
const NEG = xlsx({ 'Negociação': [CAB,
  neg('02/03/2026', 'Compra', 'PETR4', 100, 30),
  neg(46090 /* 09/03/2026 */, 'Compra', 'PETR4F', 50, 36),
  neg('10/03/2026', 'Venda', 'PETR4', 30, 40),
  neg('31/02/2026', 'Compra', 'VALE3', 10, 60),
  neg('11/03/2026', 'Venda', 'ITUB4', 10, 30),
  neg('11/03/2026', 'Compra', 'PETRD300', 100, 1, 'Opção de Compra'),
] });
const POS = xlsx({ Acoes: [['Produto', 'Instituição', 'Código de Negociação', 'Quantidade', 'Preço de Fechamento', 'Valor Atualizado'],
  ['PETR4 - PETROBRAS', 'X', 'PETR4', 120, 35, 4200], ['VALE3 - VALE', 'X', 'VALE3', 10, 60, 600], ['', '', '', '', 'Total', 4800]],
  'Tesouro Direto': [['Produto', 'Instituição', 'Quantidade', 'Valor Atualizado'], ['Tesouro Selic 2029', 'X', 0.5, 8000]] });

const HOJE = '2026-12-22';
const ler = async (buf, nome = '') => B3.interpretar(await B3.lerXlsx(buf), nome);
const manual = { id: 'man1', tp: 'C', mk: 'BR', cl: 'acao', tk: 'PETR4', d: '2026-03-02', q: '100', p: '30', cs: '0', u: 1 };
const novoId = () => { let n = 0; return () => 'b3-' + (++n); };

test('v1697: lê o xlsx, separa o que entra, o que existe e o que não entende; preço médio do app', async () => {
  const p = B3.planejar(await ler(NEG), [manual], HOJE);
  assert.deepEqual(p.entram.map((x) => [x.d, x.tk, x.tp, x.q, x.p]), [['2026-03-09', 'PETR4', 'C', 50, 36], ['2026-03-10', 'PETR4', 'V', 30, 40]]);
  assert.equal(p.existem.length, 1);
  assert.equal(p.ignorados.length, 3);
  assert.match(p.ignorados.map((i) => i.motivo).join(' '), /Data não reconhecida.*/);
  assert.match(p.ignorados.map((i) => i.motivo).join(' '), /falta a compra anterior/);
  assert.match(p.ignorados.map((i) => i.motivo).join(' '), /Opções/);
  assert.deepEqual(p.afetados.map((a) => [a.tk, a.qAntes, a.q, a.pm]), [['PETR4', 100, 120, 32]]);
  assert.ok(!JSON.stringify(p).includes('SEGREDO'));
});

test('v1697: grava no formato da Carteira, não duplica ao repetir e desfaz só a importação', async () => {
  const S = { cart: { lanc: [{ ...manual }] } };
  const dados = await ler(NEG);
  const lista = B3.aplicar(S, B3.planejar(dados, S.cart.lanc, HOJE).entram, novoId(), 1000);
  assert.deepEqual(lista[0], { id: 'b3-1', tp: 'C', mk: 'BR', cl: 'acao', tk: 'PETR4', d: '2026-03-09', q: '50', p: '36', cs: '0', nota: 'Importado da B3', u: 1000 });
  const de_novo = B3.planejar(dados, S.cart.lanc, HOJE);
  assert.equal(de_novo.entram.length, 0);
  assert.equal(de_novo.existem.length, 3);
  assert.equal(B3.desfazer(S, 2000), 2);
  assert.deepEqual(S.cart.lanc, [manual]);
  assert.deepEqual(S.del, { 'b3-1': 2000, 'b3-2': 2000 });
  assert.equal(B3.desfazer(S, 3000), 0);
});

test('v1697: dois negócios iguais no mesmo arquivo contam duas vezes', async () => {
  const buf = xlsx({ 'Negociação': [CAB, neg('02/03/2026', 'Compra', 'PETR4', 100, 30), neg('02/03/2026', 'Compra', 'PETR4', 100, 30)] });
  const p = B3.planejar(await ler(buf), [manual], HOJE);
  assert.equal(p.entram.length, 1);
  assert.equal(p.existem.length, 1);
});

test('v1697: posição só mostra diferença, sem inventar custo', async () => {
  const p = B3.planejar(B3.juntar([await ler(NEG), await ler(POS)]), [manual], HOJE);
  assert.deepEqual(p.diferencas.map((x) => [x.tk, x.app, x.b3, x.falta]), [['TESOURO SELIC 2029', 0, 0.5, 0.5], ['VALE3', 0, 10, 10]]);
  assert.ok(p.entram.every((x) => x.tk === 'PETR4'));
});

test('v1697: movimentação importa provento e ignora a liquidação; CSV com ;', async () => {
  const csv = 'Entrada/Saída;Data;Movimentação;Produto;Instituição;Quantidade;Preço unitário;Valor da Operação\r\n'
    + 'Credito;15/05/2026;Juros Sobre Capital Próprio;PETR4 - PETROLEO;X;100;0,5;"R$ 1.042,50"\r\n'
    + 'Credito;04/03/2026;Transferência - Liquidação;PETR4 - PETROLEO;X;100;30;3000\r\n';
  const p = B3.planejar(B3.interpretar(B3.lerCsv(csv)), [], HOJE);
  assert.deepEqual(p.entram.map((x) => [x.tk, x.tp, x.sub, x.total]), [['PETR4', 'P', 'JCP', 1042.5]]);
  assert.equal(p.ignorados.length, 1);
  const S = {};
  B3.aplicar(S, p.entram, novoId(), 1);
  assert.equal(S.cart.lanc[0].p, '1042.5');
  assert.equal(S.cart.lanc[0].q, '');
  assert.equal(B3.planejar(B3.interpretar(B3.lerCsv(csv)), S.cart.lanc, HOJE).entram.length, 0);
});

test('v1697: script no index e no offline', () => {
  for (const f of ['src/index.html', 'src/service-worker.js']) assert.match(fs.readFileSync(path.join(raiz, f), 'utf8'), /src\/portfolio\/importar-b3-v1697\.js/);
});

test('v1697: na tela — botão, prévia sem gravar, confirmar, desfazer, 390 px', { timeout: 90000 }, async () => {
  await withApp(async (browser, url) => {
    for (const [width, height] of [[390, 844], [1440, 900]]) {
      const p = await browser.newPage({ viewport: { width, height } });
      const erros = [];
      p.on('pageerror', (e) => erros.push(e.message));
      await p.route(/^https:/, (r) => r.abort());
      await p.goto(url + '/index.html?demo=1');
      await p.waitForFunction(() => window.DiarioRotas && window.CarteiraCalculo);
      if (!(await p.evaluate(() => !!window.DiarioImportarB3))) await p.evaluate(() => new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/src/portfolio/importar-b3-v1697.js'; s.onload = ok; s.onerror = no; document.head.append(s); }));
      await p.evaluate(() => window.DiarioRotas.navigate('carteiras'));
      const botao = p.locator('#app [data-b3imp]').first();
      await botao.waitFor({ timeout: 20000 });
      assert.ok((await botao.boundingBox()).height >= 40);
      const antes = await p.evaluate(() => (S.cart?.lanc || []).length);
      await botao.click();
      await p.setInputFiles('#b3arq', [{ name: 'neg.xlsx', mimeType: 'application/octet-stream', buffer: NEG }, { name: 'pos.xlsx', mimeType: 'application/octet-stream', buffer: POS }]);
      await p.getByText('Nada foi gravado ainda').waitFor();
      assert.equal(await p.evaluate(() => (S.cart?.lanc || []).length), antes);
      assert.ok(await p.evaluate(() => { const c = document.querySelector('#b3imp .b3cx'); return c.scrollWidth <= c.clientWidth && c.getBoundingClientRect().right <= innerWidth; }), 'sem rolagem lateral');
      await p.screenshot({ path: `/tmp/b3t/previa-${width}.png` });
      await p.click('[data-b3="confirmar"]');
      const depois = await p.evaluate(() => (S.cart?.lanc || []).length);
      assert.ok(depois > antes, 'gravou');
      p.on('dialog', (d) => d.accept());
      await p.locator('#app [data-b3imp]').first().click();
      await p.click('[data-b3="desfazer"]');
      assert.equal(await p.evaluate(() => (S.cart?.lanc || []).length), antes);
      await p.locator('#app [data-b3imp]').first().click();
      await p.keyboard.press('Escape');
      assert.equal(await p.locator('#b3imp').count(), 0);
      assert.deepEqual(erros, []);
      await p.close();
    }
  });
});
