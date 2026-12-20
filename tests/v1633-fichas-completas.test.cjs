// v1633: fichas completas dos ativos (coletores públicos de CVM, B3, SEC e FINRA + blocos nas fichas BR, EUA e FII).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const L = require('../scripts/fichas-lib.cjs');
const BR = require('../scripts/fichas-completas-br.cjs');
const FII = require('../scripts/fiis-cvm.cjs');
const EUA = require('../scripts/eua-extras.cjs');
const FC = require('../src/shared/fichas-completas-v1633.js');

const csv = (cab, linhas) => [cab.join(';'), ...linhas.map((l) => l.join(';'))].join('\n');

test('biblioteca: números BR/EUA, datas, ISIN e JSON da B3 vindo como texto', async () => {
  assert.equal(L.numero('1.234,5'), 1234.5);
  assert.equal(L.numero('1,234.5'), 1234.5);
  assert.equal(L.numero('1,17000000000'), 1.17);
  assert.equal(L.numero('-'), null);
  assert.equal(L.dataIso('30/11/2026'), '2026-11-30');
  assert.equal(L.dataIso('05-JUL-2026'), '2026-07-05');
  assert.equal(L.classeIsin('BRPETRACNPR6'), '4');
  assert.equal(L.classeIsin('BRPETRACNOR9'), '3');
  assert.equal(FII.tickerIsin('BRHGLGCTF004'), 'HGLG11');
  const orig = global.fetch;
  global.fetch = async () => ({ ok: true, status: 200, json: async () => JSON.stringify({ a: 1 }) });
  try { assert.deepEqual(await L.json('https://exemplo.invalid/x'), { a: 1 }); } finally { global.fetch = orig; }
});

test('trimestres: 3 meses isolados, 4º trimestre = DFP − 9 meses e balanço do ITR', () => {
  const cab = ['CNPJ_CIA', 'DT_REFER', 'VERSAO', 'DT_INI_EXERC', 'DT_FIM_EXERC', 'ORDEM_EXERC', 'CD_CONTA', 'DS_CONTA', 'VL_CONTA', 'ESCALA_MOEDA'];
  const c = '33.000.167/0001-01';
  const dre = csv(cab, [
    [c, '2026-09-30', '1', '2026-07-01', '2026-09-30', 'ÚLTIMO', '3.01', 'Receita', '300', 'MIL'],
    [c, '2026-09-30', '1', '2026-07-01', '2026-09-30', 'ÚLTIMO', '3.11', 'Lucro', '30', 'MIL'],
    [c, '2026-09-30', '1', '2026-01-01', '2026-09-30', 'ÚLTIMO', '3.01', 'Receita', '900', 'MIL'],
    [c, '2026-09-30', '1', '2025-07-01', '2025-09-30', 'PENÚLTIMO', '3.01', 'Receita', '250', 'MIL'],
    [c, '2026-09-30', '1', '2025-01-01', '2025-09-30', 'PENÚLTIMO', '3.01', 'Receita', '700', 'MIL'],
    [c, '2026-09-30', '1', '2025-01-01', '2025-09-30', 'PENÚLTIMO', '3.11', 'Lucro', '70', 'MIL'],
    [c, '2026-09-30', '0', '2026-07-01', '2026-09-30', 'ÚLTIMO', '3.01', 'Receita', '999', 'MIL'],
  ]);
  const idx = csv(['CNPJ_CIA', 'DT_REFER', 'VERSAO'], [[c, '2026-09-30', '1'], [c, '2026-09-30', '0']]);
  const v = BR.versoesDoc(idx);
  const m = new Map(); BR.dreTrimestres(dre, v, 'con', m);
  const e = m.get('33000167000101');
  assert.equal(e.q['2026-09-30'].rec, 300000, 'versão antiga ignorada, escala MIL aplicada');
  assert.equal(e.nove['2025'].rec, 700000);
  const tri = BR.montarTrimestres(e, { '2026-09-30': { div: 50, cx: 10, pl: 100 } }, { 2025: { rec: 1000000, luc: 100000, div: 40, cx: 5, pl: 90 } });
  assert.equal(tri[0].t, '2026-09-30');
  assert.equal(tri[0].div, 50);
  const q4 = tri.find((t) => t.t === '2025-12-31');
  assert.equal(q4.rec, 300000, '4T25 = 1.000.000 − 700.000');
  assert.equal(q4.luc, 30000);
  assert.equal(q4.q4, 1);
  assert.equal(q4.div, 40, 'balanço do 4º trimestre vem da DFP');
});

test('VLMO: só compra e venda a mercado, por mês e por grupo; saldo e remuneração ficam fora', () => {
  const cab = ['CNPJ_Companhia', 'Data_Referencia', 'Versao', 'Tipo_Empresa', 'Tipo_Cargo', 'Tipo_Movimentacao', 'Descricao_Movimentacao', 'Tipo_Operacao', 'Tipo_Ativo', 'Quantidade', 'Preco_Unitario', 'Volume'];
  const c = '60.872.504/0001-23';
  const txt = csv(cab, [
    [c, '2026-10-01', '1', 'Companhia', 'Diretor', 'Compra à vista', '', 'Bolsa', 'Ações', '1000', '30', '30000'],
    [c, '2026-10-01', '1', 'Companhia', 'Tesouraria', 'Compra à vista', '', 'Bolsa', 'Ações', '100', '30', ''],
    [c, '2026-10-01', '1', 'Companhia', 'Conselho de Administração', 'Venda à vista', '', 'Bolsa', 'Ações', '500', '31', '15500'],
    [c, '2026-10-01', '1', 'Companhia', 'Diretor', 'Saldo Inicial', '', '', 'Ações', '9000', '', ''],
    [c, '2026-10-01', '1', 'Companhia', 'Diretor', 'Compra', 'Plano de outorga', '', 'Ações', '9000', '20', '180000'],
    [c, '2026-10-01', '1', 'Controlada', 'Diretor', 'Compra à vista', '', 'Bolsa', 'Ações', '1', '1', '1'],
  ]);
  const m = new Map(); BR.vlmo(txt, m);
  const out = BR.vlmoSaida(m.get('60872504000123'));
  assert.equal(out[0].m, '2026-10');
  assert.equal(out[0].c, 30000); // v1648: recompra da tesouraria sai das compras de insiders
  assert.equal(out[0].r, 3000);
  assert.equal(out[0].v, 15500);
  assert.equal(out[0].g.cia.c, 3000, 'tesouraria = recompra executada');
  assert.equal(out[0].g.cons.v, 15500);
});

test('IPE: recompra de ações conta, recompra de dívida não; proventos e B3', () => {
  assert.equal(BR.tipoEvento('Aquisição de Ações de Emissão da Própria Companhia'), 'Recompra');
  assert.equal(BR.tipoEvento('Recompra de Letras Financeiras Subordinadas Nível 2'), null);
  assert.equal(BR.tipoEvento('Aprovação de Desdobramento de ações'), 'Desdobramento');
  assert.equal(BR.tipoEvento('Pagamento de Juros sobre Capital Próprio'), 'Proventos');
  const sup = [{ cashDividends: [
    { isinCode: 'BRPETRACNPR6', label: 'JRS CAP PROPRIO', rate: '0,47', lastDatePrior: '21/11/2026', paymentDate: '20/02/2027', approvedOn: '06/11/2026', relatedTo: '3º Trimestre/2026' },
    { isinCode: 'BRPETRACNOR9', label: 'DIVIDENDO', rate: '0,47', lastDatePrior: '21/11/2026', paymentDate: '', approvedOn: '06/11/2026' },
    { isinCode: 'BRPETRACNPR6', label: 'DIVIDENDO', rate: '1,00', lastDatePrior: '01/01/2020' },
  ], stockDividends: [{ label: 'DESDOBRAMENTO', factor: '100,00', lastDatePrior: '10/03/2025', isinCode: 'BRPETRACNOR9' }] }];
  const p = BR.proventosB3(sup, '2024-12-19');
  assert.equal(p.prov.length, 2, 'provento antigo fora da janela');
  assert.deepEqual([p.prov[0].tipo, p.prov[0].cl, p.prov[0].com, p.prov[0].v], ['JCP', '4', '2026-11-21', 0.47]);
  assert.equal(p.spl[0].f, 100);
  assert.equal(BR.segmentoB3({ industryClassification: 'Petróleo. Gás e Biocombustíveis/Petróleo. Gás e Biocombustíveis/Exploração. Refino e Distribuição' }), 'Petróleo. Gás e Biocombustíveis / Petróleo. Gás e Biocombustíveis / Exploração. Refino e Distribuição');
});

test('FIIs: composição da carteira define o tipo; rendimentos só da cota (sem recibo)', () => {
  const c = '97.521.225/0001-25';
  const txt = csv(['CNPJ_Fundo_Classe', 'Data_Referencia', 'Versao', 'Total_Ativo', 'Disponibilidades', 'Titulos_Publicos', 'CRI', 'Imoveis_Renda_Acabados', 'Cotas_FII', 'Rendimentos_Distribuir'],
    [[c, '2026-10-01', '1', '1000', '20', '30', '800', '100', '50', '9']]);
  const m = new Map(); FII.composicao(txt, m);
  const x = m.get('97521225000125');
  assert.equal(x.tipo, 'Papel');
  assert.equal(x.papel, 80);
  const r = FII.rendimentosB3({ cashDividends: [
    { isinCode: 'BRHGLGCTF004', rate: '1,17000000000', lastDatePrior: '30/11/2026', paymentDate: '14/12/2026', label: 'RENDIMENTO' },
    { isinCode: 'BRHGLGR26M17', rate: '1,17000000000', lastDatePrior: '30/11/2026', paymentDate: '14/12/2026', label: 'RENDIMENTO' },
  ] }, '2025-11-01');
  assert.equal(r.rend.length, 1);
  assert.equal(r.rend[0].v, 1.17);
});

test('EUA: resumo de insiders e leitura do 13G em XML', () => {
  const r = EUA.insidersResumo([
    { d: '2026-08-01', cod: 'S', q: 100, p: 200, usd: 20000, nome: 'A', acc: '1' },
    { d: '2026-09-01', cod: 'P', q: 10, p: 100, usd: 1000, nome: 'B', acc: '2' },
    { d: '2026-09-01', cod: 'P', q: 10, p: 100, usd: 1000, nome: 'B', acc: '2' },
  ]);
  assert.equal(r.compras, 1000, 'linha repetida conta uma vez');
  assert.equal(r.vendas, 20000);
  assert.equal(r.ult[0].d, '2026-09-01');
  assert.ok(!('acc' in r.ult[0]));
  const s = EUA.lerSchedule('<x><reportingPersonName>Vanguard Group Inc</reportingPersonName><classPercent>8.9</classPercent><aggregateAmountOwned>1000</aggregateAmountOwned></x>');
  assert.deepEqual(s, { nome: 'Vanguard Group Inc', pct: 8.9, acoes: 1000, emissor: '' });
  const f4 = EUA.lerForm4('<x><issuerCik>1</issuerCik><rptOwnerName>A B</rptOwnerName><isDirector>1</isDirector><nonDerivativeTransaction><transactionDate><value>2026-10-02</value></transactionDate><transactionCode>P</transactionCode><transactionShares><value>10</value></transactionShares><transactionPricePerShare><value>5</value></transactionPricePerShare></nonDerivativeTransaction><nonDerivativeTransaction><transactionCode>A</transactionCode></nonDerivativeTransaction></x>');
  assert.deepEqual(f4.out, [{ d: '2026-10-02', cod: 'P', q: 10, p: 5, usd: 50, nome: 'A B', cargo: 'Director' }]);
  assert.deepEqual(EUA.trimestresRecentes(new Date('2026-12-19T00:00:00Z'), 2), ['2026q3', '2026q2', '2026q1']);
});

test('front: blocos da ficha com fonte, insiders sem depender de outra tela e FII com dados oficiais', () => {
  const D = FC.dados;
  D.br = { gerado_em: '2026-12-19T07:00:00Z', tickers: { PETR4: 'c1', ABCD3: 'c2' }, empresas: {
    c1: { tri: [{ t: '2026-09-30', rec: 100e9, ebit: 30e9, luc: 20e9, div: 300e9, cx: 50e9 }, { t: '2025-09-30', rec: 80e9, luc: 10e9 }],
      prov: [{ tipo: 'JCP', cl: '4', com: '2026-11-21', pag: '2099-02-20', v: 0.5 }, { tipo: 'Dividendo', cl: '3', com: '2026-11-21', v: 0.9 }],
      ev: [{ d: '2026-07-30', tipo: 'Recompra', txt: 'Aquisição de ações', link: 'https://www.rad.cvm.gov.br/ENET/x' }],
      ins: [{ m: '2026-10', c: 1e6, v: 0, g: { cia: { c: 1e6 } } }], seg: 'Petróleo / Petróleo / Exploração' },
    c2: { seg: 'Petróleo / Petróleo / Exploração' } } };
  D.fundos = { meses: ['Mai/26', 'Jun/26'], gerado_em: '2026-12-15', ativos: { PETR4: { nf: 467, dnf: -10, vm: 25449.4, dvm: -2.4, f: [{ n: 'FUNDO A', p: [1, 2], d: 1 }] } } };
  const tri = FC.htmlTrimestres('PETR4');
  assert.match(tri, /3T26/); assert.match(tri, /Fonte: CVM ITR e DFP/); assert.match(tri, /\+25,0%/, 'receita contra o mesmo trimestre do ano anterior');
  const prov = FC.htmlProventos('PETR4', 50);
  assert.match(prov, /JCP/); assert.doesNotMatch(prov, /0,9000/, 'provento da ON não aparece na PN'); assert.match(prov, /A pagar/);
  assert.match(FC.htmlEmpresaBr('PETR4'), /Recompra executada pela empresa/);
  assert.match(FC.htmlEmpresaBr('PETR4'), /FUNDO A/);
  const pares = FC.htmlParesSegmento('PETR4', [{ ticker: 'PETR4', pl: 5, pvp: 1, roe: 20, dy: 10 }, { ticker: 'ABCD3', pl: 7, pvp: 2, roe: 10, dy: 5 }]);
  assert.match(pares, /data-ap-ativo="ABCD3"/); assert.match(pares, /Mediana/);
  const cache = FC.insidersCache();
  assert.equal(cache.porTicker.PETR4.compras, 1e6);
  assert.ok(FC.htmlTrimestres('XXXX3') === '', 'sem dado não inventa bloco');

  D.fii = { gerado_em: '2026-12-19', fundos: { MXRF11: { seg: 'Logística', comp: { tipo: 'Papel', papel: 80, imovel: 10, ref: '2026-10' }, meses: [{ m: '2026-10', vp: 9.16, cot: 1600000 }],
    rend: [{ com: new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10), v: 0.1 }, { com: new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10), v: 0.1 }] },
    XPML11: { seg: 'Shoppings', comp: { tipo: 'Tijolo' }, meses: [{ m: '2026-10', vp: 104.56, dy: 0.46 }] } } };
  const mx = FC.ajustarFii({ ticker: 'MXRF11', segmento: 'Logística', tipo: 'Papel', cotacao: 8.31, p_vp: 0.91, dy: 14.1 }, 9.0);
  assert.equal(mx.segmento, 'Recebíveis (CRI)', 'segmento declarado errado é trocado pela composição');
  assert.equal(mx.cotacao, 9.0, 'cotação do Profit tem prioridade');
  assert.ok(Math.abs(mx.p_vp - 9 / 9.16) < 1e-9);
  assert.ok(Math.abs(mx.dy - (0.2 / 9) * 100) < 1e-9);
  const xp = FC.ajustarFii({ ticker: 'XPML11', tipo: 'Tijolo', cotacao: 84, vacancia: 91.8 }, null);
  assert.equal(xp.vacancia, null, 'vacância absurda sem conferência oficial some em vez de aparecer errada');
  assert.match(FC.htmlFii('MXRF11', 'empresa', { preco: 9 }), /Segmento declarado à CVM/);
});

test('encaixes no Rankings, carga do módulo e nada de Supabase', () => {
  const ap = ler('src/analysis/analises-plus.js');
  for (const s of ['function fcBr(', 'function pxProfit1633(', 'fcAjustarListaFii()', "FC()?.htmlUs?.(tk,'raiox'", "['resultados','Resultados']", 'FC()?.ajustarFii?.(fii,pxF?.px)', 'const fc=fcBr(r.ticker,st.sub,r.preco)'])
    assert.ok(ap.includes(s), 'falta ' + s);
  assert.match(ler('src/index.html'), /src\/shared\/fichas-completas-v1633\.js\?v=__APP_VERSION__/);
  assert.match(ler('src/service-worker.js'), /"src\/shared\/fichas-completas-v1633\.js"/);
  const wf = ler('.github/workflows/fichas-completas.yml');
  assert.match(wf, /pull_request:/); assert.match(wf, /FICHAS_AMOSTRA/);
  for (const f of ['scripts/fichas-completas-br.cjs', 'scripts/fiis-cvm.cjs', 'scripts/eua-extras.cjs', 'src/shared/fichas-completas-v1633.js'])
    assert.doesNotMatch(ler(f), /supabase\.co|createClient|\/rest\/v1\//i, f + ' não pode usar Supabase');
});

test('FIIs na coleta diária: dados oficiais corrigem tipo, VP, vacância e DY antes da nota', async () => {
  const S = await import(path.join(root, 'scripts/atualizar-fiis.mjs'));
  const f = { seg: 'Logística', comp: { tipo: 'Papel' }, meses: [{ vp: 10 }], rend: [{ com: new Date(Date.now() - 20 * 864e5).toISOString().slice(0, 10), v: 1.2 }] };
  const x = S.aplicarOficiais({ ticker: 'MXRF11', segmento: 'Logística', tipo: 'Papel', cotacao: 9, p_vp: 0.5, dy: 30, vacancia: 0 }, f);
  assert.equal(x.segmento, 'Recebíveis (CRI)');
  assert.equal(x.p_vp, 0.9);
  assert.equal(x.dy, 13.33);
  const y = S.aplicarOficiais({ ticker: 'XPML11', segmento: 'Shoppings', tipo: 'Tijolo', cotacao: 84, vacancia: 91.8 }, { seg: 'Shoppings', comp: { tipo: 'Tijolo' }, meses: [{ vp: 104.56, dy: 0.46 }] });
  assert.equal(y.vacancia, null);
  assert.equal(y.segmento, 'Shoppings');
});
