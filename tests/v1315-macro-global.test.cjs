'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.join(__dirname, '..');
const MG = require('../src/shared/macro-global-v1315.js');
const script = () => import(path.join(raiz, 'scripts/atualizar-macro-global.mjs'));

const DADOS = {
  atualizadoEm: '2026-12-06T14:00:00Z',
  paises: {
    '076': { n: 'Brasil', juros: { v: 13.75, ant: 13.75, per: '2026-11', fonte: 'BIS' }, infl: { v: 4.63, ant: 4.8, per: '2026-10', fonte: 'BIS' }, juroReal: { v: 9.12, per: '2026-10' }, des: { v: 6, per: '2025', fonte: 'FMI (anual)' }, ciclo: { fase: 'cortando', m6: { pb: -75 }, m12: { pb: -125 }, ate: '2026-11' } },
    '840': { n: 'EUA', juros: { v: 3.88, per: '2026-11', fonte: 'BIS' }, infl: { v: 3.74, per: '2026-09', fonte: 'BIS' }, juroReal: { v: 0.14, per: '2026-09' }, ciclo: { fase: 'subindo', m6: { pb: 25 }, ate: '2026-11' } },
    '380': { n: 'Itália', juros: { v: 2.5, per: '2026-11', fonte: 'BIS (BCE)' }, infl: { v: 5.55, per: '2026-10', fonte: 'BIS' }, juroReal: { v: -3.05, per: '2026-10' }, des: { v: 6.5, ant: 6.4, per: '2026-10', fonte: 'Eurostat' }, ciclo: { fase: 'subindo', m6: { pb: 50 }, ate: '2026-11' } },
    '276': { n: 'Alemanha', juros: { v: 2.5, per: '2026-11', fonte: 'BIS (BCE)' }, ciclo: { fase: 'subindo', m6: { pb: 50 }, ate: '2026-11' } },
    XM: { n: 'Zona do Euro', juros: { v: 2.5, per: '2026-11', fonte: 'BIS' }, des: { v: 6.6, ant: 6.5, per: '2026-10', fonte: 'Eurostat' }, ciclo: { fase: 'subindo', m6: { pb: 50 }, ate: '2026-11' } },
    '792': { n: 'Turquia', juros: { v: 36, per: '2026-10', fonte: 'BIS' }, infl: { v: 29.77, per: '2026-10', fonte: 'BIS' }, juroReal: { v: 6.23, per: '2026-10' }, ciclo: { fase: 'cortando', m6: { pb: -300 }, ate: '2026-10' } },
  },
};

test('v1315: desemprego que a fonte do Terminal não devolveu é completado pela reserva e sai do aviso', () => {
  const E = { paises: [{ id: 'XM', nome: 'Zona do Euro', itens: [{ nome: 'Desemprego', atual: null, fonte: 'Eurostat' }, { nome: 'Juros do BCE', atual: 2.5 }] }],
    falhas: [{ pais: 'Zona do Euro', nome: 'Desemprego', fonte: 'Eurostat' }] };
  MG.hidratar(E, DADOS);
  const d = E.paises[0].itens[0];
  assert.equal(d.atual, 6.6);
  assert.equal(d.anterior, 6.5);
  assert.equal(d.periodo, 'out/2026');
  assert.match(d.fonte, /Eurostat \(reserva\)/);
  assert.equal(E.falhas.length, 0);
});

test('v1315: Itália tem raio-X próprio (BCE, inflação, juro real, desemprego) com fonte e período', () => {
  const L = MG.linhasPais(DADOS, '380');
  const nomes = L.map((x) => x[0]);
  assert.deepEqual(nomes.slice(0, 5), ['Juros do BCE', 'Ciclo: subindo', 'Inflação (12 meses)', 'Juro real', 'Desemprego']);
  const des = L.find((x) => x[0] === 'Desemprego');
  assert.deepEqual(des, ['Desemprego', '6,50%', '6,40', 'out/2026', 'Eurostat']);
  assert.equal(L.find((x) => x[0] === 'Juro real')[1], '−3,05%');
  assert.equal(L.find((x) => x[0] === 'Ciclo: subindo')[1], '+50 pb (6m)');
});

test('v1315: cores dos modos novos são neutras (índigo/teal), por ranking, e sem dado fica cinza', () => {
  const br = MG.cor(DADOS, '076', 'jreal'), us = MG.cor(DADOS, '840', 'jreal'), it = MG.cor(DADOS, '380', 'jreal');
  assert.match(br.c, /^rgba\(129,140,248,/);
  const alfa = (c) => Number(/,([\d.]+)\)$/.exec(c)[1]);
  assert.ok(alfa(br.c) > alfa(us.c) && alfa(us.c) > alfa(it.c), 'maior juro real = mais forte');
  assert.equal(MG.cor(DADOS, '276', 'jreal').txt, 'sem dado');
  assert.match(MG.cor(DADOS, '076', 'ciclo').txt, /cortando \(−75 pb em 6 meses\)/);
  assert.equal(MG.cor(DADOS, '076', 'bolsa'), null, 'modos antigos continuam com a cor de antes');
  assert.doesNotMatch(MG.legenda(DADOS, 'ciclo'), /#10B981|#EF4444/);
});

test('v1315: placar do ciclo conta o BCE uma vez e o ranking do juro real mostra o Brasil', () => {
  const pl = MG.placarCiclo(DADOS);
  assert.equal(pl.total, 4, 'Brasil, EUA, Zona do Euro (Itália/Alemanha/XM juntos) e Turquia');
  assert.equal(pl.cortando.length, 2);
  assert.equal(pl.subindo.length, 2);
  assert.equal(pl.cortando[0].n, 'Turquia');
  const rk = MG.rankingJuroReal(DADOS);
  assert.deepEqual(rk.map((x) => x.n), ['Brasil', 'Turquia', 'EUA']);
  const html = MG.resumoJuros(DADOS, '076');
  assert.match(html, /2<\/b> cortando/);
  assert.match(html, /o Brasil está em 1º/);
  assert.match(html, /inflação passada, não a esperada/);
});

test('v1315: períodos legíveis', () => {
  assert.equal(MG.periodo('2026-10'), 'out/2026');
  assert.equal(MG.periodo('2026-Q3'), '3º tri/2026');
  assert.equal(MG.periodo('2025'), '2025');
});

test('v1315: coletor lê BIS, Eurostat e FMI e calcula o ciclo de juros', async () => {
  const s = await script();
  const csv = 'FREQ:Frequency,REF_AREA:Area,TIME_PERIOD:Time,OBS_VALUE:Value\nM,BR,2026-08,14\nM,BR,2026-09,13.75\nM,XM,2026-09,2.5';
  const bis = s.leSdmxCsv(csv);
  assert.deepEqual(bis.BR, [['2026-08', 14], ['2026-09', 13.75]]);
  const eu = s.leEurostatGeo({ id: ['freq', 'geo', 'time'], size: [1, 2, 2], dimension: { geo: { category: { index: { IT: 0, EA20: 1 } } }, time: { category: { index: { '2026-09': 0, '2026-10': 1 } } } }, value: { 0: 6.4, 1: 6.5, 2: 6.5, 3: 6.6 } });
  assert.deepEqual(eu.IT, [['2026-09', 6.4], ['2026-10', 6.5]]);
  assert.deepEqual(eu.EA20, [['2026-09', 6.5], ['2026-10', 6.6]]);
  const imf = s.leImf({ values: { LUR: { ITA: { 2024: 6.6, 2025: 6.1, 2026: 6.0 } } } }, 'LUR', 2025);
  assert.deepEqual(imf.ITA, [['2024', 6.6], ['2025', 6.1]], 'sem projeções do FMI');
  const c = s.cicloJuros([['2026-01', 15], ['2026-03', 14.75], ['2026-06', 14.5], ['2026-09', 14.25], ['2026-11', 14.25]]);
  assert.equal(c.fase, 'cortando');
  assert.equal(c.ultimo.pb, -25);
  const out = s.montarMacroGlobal({ juros: { XM: [['2026-10', 2.25], ['2026-11', 2.5]] }, infl: { IT: [['2026-10', 5.55]] }, eurostatDes: { IT: eu.IT, EA20: eu.EA20 } }, new Date('2026-12-06T00:00:00Z'));
  assert.equal(out.paises['380'].juros.fonte, 'BIS (BCE)');
  assert.equal(out.paises['380'].des.v, 6.5);
  assert.equal(out.paises.XM.des.v, 6.6);
<<<<<<< ours
  assert.equal(out.paises['380'].juroReal.v, -2.89); // v1573: Fisher (1,025/1,0555-1), não mais subtração simples
=======
  assert.equal(out.paises['380'].juroReal.v, -2.89);
>>>>>>> theirs
});

test('v1315: mapa do Terminal usa os modos novos, o raio-X e a hidratação; módulo carregado no app', () => {
  const t = fs.readFileSync(path.join(raiz, 'src/domains/core/17-fontes-e-balancos.js'), 'utf8');
  for (const m of ['"jreal", "Juro real"', '"ciclo", "Ciclo de juros"', 'MG.linhasPais(MGd, Ze.iso)', 'MG.resumoJuros(MGd, Ze.iso)', 'MG.hidratar(E, MGd)']) assert.ok(t.includes(m), m);
  assert.match(fs.readFileSync(path.join(raiz, 'src/index.html'), 'utf8'), /src\/shared\/macro-global-v1315\.js/);
  assert.match(fs.readFileSync(path.join(raiz, 'src/service-worker.js'), 'utf8'), /src\/shared\/macro-global-v1315\.js/);
  const wf = fs.readFileSync(path.join(raiz, '.github/workflows/macro-fiscal-dados.yml'), 'utf8');
  assert.match(wf, /atualizar-macro-global\.mjs/);
  assert.match(wf, /dados-publicos\/macro-global\.json/);
  const src = fs.readFileSync(path.join(raiz, 'src/shared/macro-global-v1315.js'), 'utf8');
  assert.doesNotMatch(src, /supabase\.co|createClient|setInterval/);
});

test('v1315: série de juros parada há meses não entra no ciclo nem no juro real', async () => {
  const s = await script();
  assert.equal(s.recente('2026-11', new Date('2026-12-06T00:00:00Z')), true);
  assert.equal(s.recente('2025-06', new Date('2026-12-06T00:00:00Z')), false);
  const out = s.montarMacroGlobal({ juros: { AR: [['2025-05', 32], ['2025-06', 29]] }, infl: { AR: [['2026-09', 33.54]] } }, new Date('2026-12-06T00:00:00Z'));
  const ar = out.paises['032'];
  assert.equal(ar.juros.antigo, true);
  assert.equal(ar.ciclo, undefined);
  assert.equal(ar.juroReal, undefined);
});
