// v1803 · calendário da semana: TJLP e atas não viram Copom/Fed; título com dois meses
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const imp = (p) => import(pathToFileURL(path.join(__dirname, '..', p)).href);

const ev = (id, p, t, em, extra = {}) => ({ id, p, t, orig: t, em, imp: 0, ...extra });
const SEMANA = {
  eventos: [
    ev('1', 'BR', 'Relatório Focus', '2026-12-28T11:25:00.000Z'),
    ev('2', 'BR', 'Net Debt to PIB', '2026-12-30T11:30:00.000Z', { ant: '69,7%' }),
    ev('3', 'BR', 'TJLP Long-Term Interest Rate', '2026-12-31T12:00:00.000Z', { imp: -1, ant: '9,29%' }),
    ev('4', 'US', 'Ata do FOMC', '2026-12-31T19:00:00.000Z', { imp: 1 }),
    ev('5', 'US', '30-Year Mortgage Rate', '2026-12-31T17:00:00.000Z', { ant: '7,21%' }),
    ev('6', 'BR', 'Balance of Trade', '2027-01-01T18:00:00.000Z', { ant: '7,66B $' }),
  ],
};

test('TJLP de 31/12 não aparece como Copom no calendário da semana', async () => {
  const { htmlCardCalendarioJornal } = await imp('scripts/pulso-cards-telegram.mjs');
  const html = htmlCardCalendarioJornal(SEMANA);
  assert.doesNotMatch(html, /Copom/, 'sem Copom na semana');
  assert.doesNotMatch(html, /FOMC ·|Fed · FOMC/, 'ata do FOMC não é decisão');
  assert.match(html, /TJLP/);
  assert.match(html, /28 DEZ–01 JAN 2027/, 'título com os dois meses');
});

test('decisão de juros de verdade continua destacada', async () => {
  const { htmlCardCalendarioJornal } = await imp('scripts/pulso-cards-telegram.mjs');
  const html = htmlCardCalendarioJornal({ eventos: [
    ev('a', 'BR', 'Decisão de juros', '2027-01-27T21:30:00.000Z', { imp: 1, ant: '14,25%' }),
    ev('b', 'US', 'Decisão de juros', '2027-01-27T19:00:00.000Z', { imp: 1, ant: '4,5%' }),
  ] });
  assert.match(html, /Copom · Selic/);
  assert.match(html, /Fed · FOMC/);
});

test('Bom Dia: TJLP e ata não ganham destaque de banco central', async () => {
  const { explicarAgendaBomDia } = await imp('cloudflare/diario-noticias/bom-dia-editorial-v1413.mjs');
  const r = explicarAgendaBomDia([
    { p: 'BR', t: 'TJLP Long-Term Interest Rate', em: '2026-12-31T12:00:00.000Z', imp: 1 },
    { p: 'US', t: 'Ata do FOMC', em: '2026-12-31T19:00:00.000Z', imp: 1 },
  ], '2026-12-31', null);
  const evs = r.eventos || r.itens || r;
  assert.ok(Array.isArray(evs) && evs.length >= 1);
  assert.ok(evs.every((e) => !e.bancoCentral), JSON.stringify(evs));
  assert.notEqual(r.superquarta, true);
});

test('v1804 largura: setores usam o preço sem arredondar, como o dia', async () => {
  const { resumoLargura, largura } = await imp('scripts/atualizar-minervini-sp500.mjs');
  const candles = Array.from({ length: 260 }, (_, i) => ({ t: Date.UTC(2026, 0, 1) + i * 864e5, c: 40.69, h: 41, l: 40 }));
  candles[259].c = 40.6904; // acima da MM50 sem arredondar; 40,69 × 40,69 arredondado
  const lista = [{ t: 'CNP', setor: 'Utilidades públicas', candles }];
  const out = { ativos: [{ t: 'CNP', setor: 'Utilidades públicas', score: 3, preco: 40.69, mm50: 40.69, mm200: 40.69, var: 0 }] };
  const dias = largura(lista);
  const r = resumoLargura(out, dias, lista);
  assert.equal(r.setores[0][3], dias.at(-1)[4], 'acima da MM50 igual ao do dia');
  assert.equal(r.setores[0][4], dias.at(-1)[5]);
});
