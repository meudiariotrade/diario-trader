'use strict';
// v1486 — integração de horários e cotações: feriados/véspera nos futuros dos EUA, gráfico ao vivo
// fora do pregão, Profit parado não vence as outras fontes, rótulos do Mercado ao vivo, calendário 2027
// e configuração da raiz do Worker igual à da pasta do Worker.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.join(__dirname, '..');
require(path.join(raiz, 'src/shared/sessoes-mercado.js'));
const S = globalThis.DiarioSessoes;
const t = (iso) => Date.parse(iso);

test('ES/NQ: véspera de Natal e de Ano-Novo pela manhã é pregão normal; só a reabertura das 17h CT fica a conferir', () => {
  assert.equal(S.session('ES', t('2026-12-23T15:00:00Z')).state, 'regular');
  assert.equal(S.session('ES', t('2026-12-31T15:00:00Z')).state, 'regular');
  assert.equal(S.session('ES', t('2026-12-23T23:30:00Z')).state, 'desconhecido');
  assert.equal(S.session('ES', t('2026-12-24T15:00:00Z')).state, 'desconhecido');
  assert.equal(S.session('ES', t('2026-11-26T15:00:00Z')).state, 'desconhecido', 'Ação de Graças segue a conferir');
});

test('gráfico ao vivo: tique fora do pregão não mexe no candle (feriado, fim de semana e madrugada)', () => {
  globalThis.window = globalThis;
  const src = fs.readFileSync(path.join(raiz, 'src/navigation/terminal-gp-vivo-v1138.js'), 'utf8');
  const w = { addEventListener() {}, DiarioSessoes: S };
  const doc = { addEventListener() {}, getElementById() { return null; }, querySelector() { return null; }, hidden: false, body: null };
  new Function('window', 'document', 'setTimeout', 'setInterval', 'clearInterval', src)(w, doc, () => 0, () => 0, () => 0);
  const V = w.DiarioGraficoVivo;
  assert.equal(typeof V.noPregao, 'function');
  assert.equal(V.noPregao('PETR4', t('2026-12-25T15:00:00Z')), false, 'Natal');
  assert.equal(V.noPregao('PETR4', t('2026-12-26T15:00:00Z')), false, 'sábado');
  assert.equal(V.noPregao('PETR4', t('2026-12-22T15:00:00Z')), true, 'pregão normal');
  assert.equal(V.noPregao('AAPL', t('2026-12-22T06:00:00Z')), false, 'madrugada em NY');
  assert.equal(V.noPregao('AAPL', t('2026-12-22T16:00:00Z')), true);
  assert.equal(V.noPregao('BTCUSD', t('2026-12-25T15:00:00Z')), true, 'cripto não fecha');
  assert.match(src, /FORA DO PREGÃO/);
});

test('melhor preço: Profit só vence quando o tique tem menos de 10 minutos', () => {
  const src = fs.readFileSync(path.join(raiz, 'src/domains/core/17-fontes-e-balancos.js'), 'utf8');
  assert.match(src, /G && G\.px && Date\.now\(\) - \(G\.up \|\| 0\) < 6e5/);
});

test('ADRs, Análises e preço único consultam o calendário de feriados', () => {
  const adr = fs.readFileSync(path.join(raiz, 'src/domains/core/01-runtime-estilos.js'), 'utf8');
  assert.match(adr, /w\.DiarioSessoes\?\.session\?\.\("NYSE", \+r\)/);
  const plus = fs.readFileSync(path.join(raiz, 'src/analysis/analises-plus.js'), 'utf8');
  assert.match(plus, /S\.tradingDay\('B3',S\.local\(now,'America\/Sao_Paulo'\)\.date\)===false/);
  const unico = fs.readFileSync(path.join(raiz, 'src/shared/preco-unico.js'), 'utf8');
  assert.match(unico, /tradingDay/);
});

test('Mercado ao vivo: o chip diz IBOV/USD quando a cotação veio do índice à vista ou do dólar spot', () => {
  const src = fs.readFileSync(path.join(raiz, 'src/navigation/mesa-tv-v1244.js'), 'utf8');
  assert.match(src, /'\^BVSP': 'IBOV'/);
  assert.match(src, /'BRL=X': 'USD'/);
  assert.ok(src.includes('rotulo[r.k] || nm'));
});

test('calendário da B3 tem 2027 com as mesmas datas do calendário de sessões', () => {
  const src = fs.readFileSync(path.join(raiz, 'src/domains/layers/01-navegacao-e-fluxos.js'), 'utf8');
  for (const d of ['2027-02-08', '2027-02-09', '2027-03-26', '2027-04-21', '2027-05-27', '2027-09-07', '2027-11-15', '2027-12-24', '2027-12-31']) {
    assert.ok(src.includes(d), d);
    assert.equal(S.tradingDay('B3', d), false, 'sessões: ' + d);
  }
});
