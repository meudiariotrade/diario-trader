// v1501 · NTN-B automática na Caixa real: taxa do Tesouro pelo vencimento mais perto do horizonte da tese
// (ou ~10 anos), valor digitado vence e fica marcado, dado velho (> 5 dias úteis) avisa e não some.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const R = path.join(__dirname, '..');
const ler = (p) => fs.readFileSync(path.join(R, p), 'utf8');
const C = require('../src/shared/caixa-real-v1496.js');
const COLETOR = () => import('../scripts/atualizar-ntnb-tesouro.mjs');

/* Arquivo no formato de dados-publicos/ntnb-tesouro.json (números sintéticos só para o teste). */
const DADO = {
  versao: 1501, fonte: 'Tesouro Transparente', dataBase: '2026-12-10',
  titulos: [
    { titulo: 'Tesouro IPCA+', codigo: 'NTN-B Principal', vencimento: '2029-05-15', taxaCompra: 7.6, taxaVenda: 7.72 },
    { titulo: 'Tesouro IPCA+ com Juros Semestrais', codigo: 'NTN-B', vencimento: '2030-08-15', taxaCompra: null, taxaVenda: 7.5 },
    { titulo: 'Tesouro IPCA+', codigo: 'NTN-B Principal', vencimento: '2035-05-15', taxaCompra: 7.2, taxaVenda: 7.32 },
    { titulo: 'Tesouro IPCA+ com Juros Semestrais', codigo: 'NTN-B', vencimento: '2035-05-15', taxaCompra: 7.1, taxaVenda: 7.22 },
    { titulo: 'Tesouro IPCA+ com Juros Semestrais', codigo: 'NTN-B', vencimento: '2045-05-15', taxaCompra: 6.9, taxaVenda: 7.02 },
    { titulo: 'Tesouro IPCA+', codigo: 'NTN-B Principal', vencimento: '2026-08-15', taxaCompra: 9, taxaVenda: 9 },
  ],
};

test('v1501 escolha do vencimento: ~10 anos por padrão, horizonte da tese quando houver', () => {
  const p = C.escolherNtnb(DADO, null);
  assert.equal(p.vencimento, '2035-05-15', 'sem horizonte: o de cerca de 10 anos');
  assert.equal(p.codigo, 'NTN-B', 'empate no vencimento: a NTN-B com juros semestrais');
  assert.equal(p.taxa, 7.1);
  assert.equal(p.tipoTaxa, 'compra');
  assert.equal(p.peloHorizonte, false);
  assert.equal(p.dataBase, '2026-12-10');

  assert.equal(C.escolherNtnb(DADO, 3).vencimento, '2029-05-15', '3 anos → 2029');
  assert.equal(C.escolherNtnb(DADO, 20).vencimento, '2045-05-15', '20 anos → 2045');
  assert.equal(C.escolherNtnb(DADO, 1).vencimento, '2029-05-15', 'título já vencido não entra');
  const c4 = C.escolherNtnb(DADO, 3.7);
  assert.equal(c4.vencimento, '2030-08-15');
  assert.deepEqual([c4.taxa, c4.tipoTaxa], [7.5, 'venda'], 'compra fechada: usa a taxa de venda e diz qual é');
  assert.equal(C.escolherNtnb({ dataBase: '2026-12-10', titulos: [] }, 5), null);
  assert.equal(C.escolherNtnb(null, 5), null);
});

test('v1501 horizonte escrito na tese vira anos', () => {
  const hoje = new Date('2026-12-12T12:00:00Z');
  assert.equal(C.horizonteAnos('12 meses', hoje), 1);
  assert.equal(C.horizonteAnos('18 meses', hoje), 1.5);
  assert.equal(C.horizonteAnos('3 anos', hoje), 3);
  assert.equal(C.horizonteAnos('5a', hoje), 5);
  assert.equal(C.horizonteAnos('2,5 anos', hoje), 2.5);
  assert.equal(C.horizonteAnos('até 2035', hoje), 9);
  assert.equal(C.horizonteAnos('longo prazo', hoje), null);
  assert.equal(C.horizonteAnos('', hoje), null);
});

test('v1501 valor digitado vence a taxa do Tesouro e fica marcado como "digitado"', () => {
  const agora = new Date('2026-12-11T15:00:00Z');
  const d = C.ntnbParametro(6.5, DADO, null, agora);
  assert.deepEqual([d.valor, d.fonte], [6.5, 'digitado']);
  assert.equal(d.auto.taxa, 7.1, 'a do Tesouro continua à mão para comparar');
  const a = C.ntnbParametro(null, DADO, null, agora);
  assert.deepEqual([a.valor, a.fonte], [7.1, 'tesouro']);
  const nada = C.ntnbParametro(null, null, null, agora);
  assert.deepEqual([nada.valor, nada.fonte], [null, ''], 'sem arquivo e sem digitar: segue vazio para digitar');

  const htmlDig = C.ntnbNotaHtml({ ntnbFonte: 'digitado', ntnbAuto: d.auto });
  assert.match(htmlDig, /cxr-tag-digitado">digitado</);
  assert.match(htmlDig, /data-cxr-ntnb-auto="1"/, 'botão para voltar à taxa do Tesouro');
  const htmlAuto = C.ntnbNotaHtml({ ntnbFonte: 'tesouro', ntnbAuto: a.auto });
  assert.match(htmlAuto, /cxr-tag-dado">dado</, 'mesmo selo de fonte da ponte');
  assert.match(htmlAuto, /Tesouro IPCA\+ com Juros Semestrais 2035/);
  assert.match(htmlAuto, /venc\. 15\/05\/2035/);
  assert.match(htmlAuto, /dado de 10\/12\/2026/);
  assert.match(htmlAuto, /cerca de 10 anos/);
  assert.doesNotMatch(htmlAuto, /Dado velho/);
});

test('v1501 no estado da Caixa real: a taxa digitada vence, a tese manda no vencimento e o prêmio usa a automática', () => {
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  const hoje = new Date().toISOString().slice(0, 10);
  // v1802: o título de 3 anos acompanha a data de hoje; com a data fixa em 2029-05-15, em 30/12/2026 ele empatava com o de 2030.
  const tres = String(Number(hoje.slice(0, 4)) + 3) + '-05-15';
  const fresco = { ...DADO, dataBase: hoje, titulos: DADO.titulos.map((t) => ({ ...t, vencimento: t.vencimento.replace('2026-08-15', '2026-01-15').replace('2029-05-15', tres).replace('2030-08-15', String(Number(hoje.slice(0, 4)) + 5) + '-08-15') })) };
  try {
    const h = { anos: { 2025: { fco: 1.39e9, acoes: 339155766 } } };
    let est = C.montarEstado('MOVI3', h, { valor: 4.3, fonte: 'Focus' }, 2026, fresco);
    assert.deepEqual([est.par.ntnb, est.par.ntnbFonte], [7.1, 'tesouro'], 'sem digitar: entra sozinha');
    assert.equal(est.par.ntnbAuto.velho, false);

    mem.set('diario-teses-v873', JSON.stringify([{ id: 'a', tk: 'MOVI3', horizonte: '3 anos', status: 'ativa', atualizada: '2026-12-01' }]));
    est = C.montarEstado('MOVI3', h, null, 2026, fresco);
    assert.equal(est.par.ntnbAuto.vencimento, tres, 'horizonte da tese: 3 anos');
    assert.equal(est.par.ntnbHorizonte, '3 anos');

    C.gravar('MOVI3', { ed: {}, par: { ntnb: 6.25 }, cen: null, deb: [] });
    est = C.montarEstado('MOVI3', h, null, 2026, fresco);
    assert.deepEqual([est.par.ntnb, est.par.ntnbFonte], [6.25, 'digitado']);

    // prêmio, preço justo e com margem com a taxa automática
    const cenarios = [{ nome: 'Base', geracao: 756, prob: 100, choques: [] }];
    const r = C.resultado({ cenarios, par: { preco: 5.5, acoes: 424e6, ntnb: C.ntnbParametro(null, fresco, null).valor, tirExigida: 16.5, margem: 2 }, anoBase: 2026 });
    assert.equal(r.premioNtnb, Math.round((r.tirEsperada - 7.1) * 100) / 100);
    assert.ok(r.justo.preco > r.justoMargem.preco);
  } finally { delete globalThis.localStorage; }
});

test('v1501 dado velho: mais de 5 dias úteis aparece com aviso e a taxa continua', () => {
  const util = (dia) => { const g = new Date(dia + 'T12:00:00Z').getUTCDay(); return g !== 0 && g !== 6; };
  assert.equal(C.diasUteisDesde('2026-12-04', new Date('2026-12-11T15:00:00Z'), util), 5, 'sexta a sexta: 5 dias úteis');
  assert.equal(C.diasUteisDesde('2026-12-04', new Date('2026-12-14T15:00:00Z'), util), 6, 'pula o fim de semana');
  assert.equal(C.diasUteisDesde('2026-12-11', new Date('2026-12-11T15:00:00Z'), util), 0);
  const feriado = (dia) => util(dia) && dia !== '2026-12-25';
  assert.equal(C.diasUteisDesde('2026-12-24', new Date('2026-12-28T15:00:00Z'), feriado), 1, 'feriado da B3 não conta');

  const ok = C.ntnbParametro(null, { ...DADO, dataBase: '2026-12-04' }, null, new Date('2026-12-11T15:00:00Z'));
  assert.equal(ok.auto.velho, false, '5 dias úteis ainda vale');
  const velho = C.ntnbParametro(null, { ...DADO, dataBase: '2026-12-01' }, null, new Date('2026-12-11T15:00:00Z'));
  assert.equal(velho.auto.diasUteis, 8);
  assert.equal(velho.auto.velho, true);
  assert.equal(velho.valor, 7.1, 'não some: a taxa continua em uso');
  const html = C.ntnbNotaHtml({ ntnbFonte: 'tesouro', ntnbAuto: velho.auto });
  assert.match(html, /Dado velho: 01\/12\/2026, há 8 dias úteis/);
  assert.match(html, /7,10|Tesouro IPCA\+/, 'descrição do título continua');
});

test('v1501 coletor: lê o CSV do Tesouro Transparente e fica só com IPCA+ da última data', async () => {
  const M = await COLETOR();
  const csv = '﻿Tipo Titulo;Data Vencimento;Data Base;Taxa Compra Manha;Taxa Venda Manha;PU Compra Manha;PU Venda Manha;PU Base Manha\n'
    + 'Tesouro IPCA+ com Juros Semestrais;15/05/2035;09/12/2026;7,05;7,17;4.100,10;4.050,20;4.050,00\n'
    + 'Tesouro IPCA+ com Juros Semestrais;15/05/2035;10/12/2026;7,10;7,22;4.090,10;4.040,20;4.040,00\n'
    + 'Tesouro IPCA+;15/05/2029;10/12/2026;7,60;7,72;3.000,00;2.990,00;2.990,00\n'
    + 'Tesouro IPCA+;15/08/2026;10/12/2026;9,00;9,00;1,00;1,00;1,00\n'
    + 'Tesouro Prefixado;01/01/2029;10/12/2026;13,50;13,62;800,00;790,00;790,00\n'
    + 'Tesouro Renda+ Aposentadoria Extra;15/01/2065;10/12/2026;6,90;7,02;900,00;890,00;890,00\n'
    + 'Tesouro IPCA+ com Juros Semestrais;15/08/2030;10/12/2026;0,00;7,50;4.200,00;4.190,00;4.190,00\n';
  const d = M.lerCsv(csv);
  assert.equal(d.dataBase, '2026-12-10');
  assert.deepEqual(d.titulos.map((t) => [t.codigo, t.vencimento, t.taxaCompra, t.taxaVenda]), [
    ['NTN-B Principal', '2029-05-15', 7.6, 7.72],
    ['NTN-B', '2030-08-15', null, 7.5],
    ['NTN-B', '2035-05-15', 7.1, 7.22],
  ], 'prefixado, Renda+ e título vencido ficam de fora; taxa de compra zerada vira vazia');
  assert.ok(M.valido(d));
  assert.equal(C.escolherNtnb({ ...d, fonte: 'x' }, null).vencimento, '2035-05-15', 'o app lê o que o coletor grava');
  assert.equal(M.ehNtnb('Tesouro Educa+'), false);
  assert.throws(() => M.lerCsv('a;b\n1;2'), /colunas esperadas/);
  const td = M.lerTdJson({ response: { TrsrBondMkt: { qtnDtTm: '2026-12-10T18:00:00' }, TrsrBdTradgList: [
    { TrsrBd: { nm: 'Tesouro IPCA+ 2035', mtrtyDt: '2035-05-15T00:00:00', anulInvstmtRate: 7.2, anulRedRate: 7.32 } },
    { TrsrBd: { nm: 'Tesouro IPCA+ com Juros Semestrais 2045', mtrtyDt: '2045-05-15T00:00:00', anulInvstmtRate: 0, anulRedRate: 7.02 } },
    { TrsrBd: { nm: 'Tesouro Selic 2029', mtrtyDt: '2029-03-01T00:00:00', anulInvstmtRate: 0.05, anulRedRate: 0.06 } },
  ] } });
  assert.deepEqual(td.titulos.map((t) => [t.titulo, t.codigo, t.taxaCompra, t.taxaVenda]), [['Tesouro IPCA+', 'NTN-B Principal', 7.2, 7.32], ['Tesouro IPCA+ com Juros Semestrais', 'NTN-B', null, 7.02]]);
});

test('v1501 workflow em dias úteis, sem segredo, e o app lê o arquivo público sem Supabase nem timer', () => {
  const y = ler('.github/workflows/tesouro-ntnb-dados.yml');
  assert.match(y, /cron: '[^']+ 1-5'/);
  assert.match(y, /node scripts\/atualizar-ntnb-tesouro\.mjs/);
  assert.match(y, /git add dados-publicos\/ntnb-tesouro\.json/);
  assert.doesNotMatch(y, /secrets\./);
  const m = ler('src/shared/caixa-real-v1496.js');
  assert.match(m, /raw\.githubusercontent\.com\/meudiariotrade\/diario-trader\/main\/dados-publicos\/ntnb-tesouro\.json/);
  assert.match(m, /'\.\/dados-publicos\/ntnb-tesouro\.json'/);
  assert.doesNotMatch(m, /supabase\.co|createClient|setInterval|setTimeout/);
  assert.match(m, /data-cxr-ntnb-info/);
  assert.match(m, /Tesouro Transparente \(taxa da NTN-B\)/, 'fonte no rodapé da Caixa real');
});
