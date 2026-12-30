// v1805 (área notícias): Bom Dia "Ler completo" com as cotações da barra, filtros e dedupe do feed, legenda da TV.
const test = require('node:test');
const assert = require('node:assert/strict');

const mem = new Map();
global.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), clear: () => mem.clear() };
const teses = require('../src/analysis/research-teses-quant.js');

const COTAS = { '^N225': { px: 50340, d1: -0.42 }, '^HSI': { px: 25630, d1: 0.88 }, '^GSPC': { px: 6905, d1: 0.11 }, 'BRL=X': { px: 5.7021, d1: 0.15 } };

test('item 31: Bom Dia usa o preço da barra (DiarioMarketData) para Nikkei, Hang Seng, S&P 500 e Dólar', () => {
  global.DiarioMarketData = { get: (s) => COTAS[s] || null };
  try {
    // /v1/mercado não traz a Ásia: antes o Nikkei e o Hang Seng saíam N/D.
    const idx = teses.extrairIndicesMacro({ mercados: { grupos: [{ g: 'Moedas', itens: [{ s: 'FX_IDC:USDBRL', n: 'USD/BRL', px: 5.69, d1: 0.1 }] }] } });
    assert.deepEqual(idx.nikkei, { nome: 'Nikkei (Japão)', p: 50340, v: -0.42 });
    assert.deepEqual(idx.hangseng, { nome: 'Hang Seng (HK)', p: 25630, v: 0.88 });
    assert.equal(idx.sp500.p, 6905);
    assert.equal(idx.dolar.p, 5.7021, 'o dólar é o da barra, não o de outra lista');
  } finally { delete global.DiarioMarketData; }
});

test('item 31: sem a barra, lê as listas do app em CQ.d.<aba>.itens (CQ não está no window)', () => {
  global.CQ = { d: { idx: { itens: [{ s: 'TVC:NI225', n: 'Nikkei 225', px: 50111, d1: 0.5 }, { s: 'TVC:HSI', n: 'Hang Seng', px: 25500, d1: -1.2 }] }, fx: { itens: [{ s: 'FX_IDC:USDBRL', n: 'USD/BRL', px: 5.71, d1: 0.2 }] } } };
  try {
    const idx = teses.extrairIndicesMacro(null);
    assert.equal(idx.nikkei?.v, 0.5);
    assert.equal(idx.hangseng?.v, -1.2);
    assert.equal(idx.dolar?.p, 5.71);
  } finally { delete global.CQ; }
});

test('item 31: a gaveta "Ler completo" se repinta quando os dados chegam e o botão sai de "Atualizando…"', async () => {
  const el = { dataset: { rtqEstudio: 'bomdia' }, innerHTML: '<button>Atualizando...</button>' };
  global.document = { querySelectorAll: (q) => (q === '[data-rtq-estudio]' ? [el] : []), getElementById: () => null };
  global.DiarioMarketData = { get: (s) => COTAS[s] || null, refresh: () => Promise.resolve([]) };
  const fetchOrig = global.fetch;
  global.fetch = async () => ({ ok: false, json: async () => null });
  try {
    const html0 = teses.renderEstudioJornal('bomdia');
    assert.match(html0, /data-rtq-estudio="bomdia"/);
    await teses.carregarDadosBomDia(true);
    assert.doesNotMatch(el.innerHTML, /Atualizando/);
    assert.match(el.innerHTML, /Nikkei<\/span><b>-0,42%/);
    assert.match(el.innerHTML, /Hang Seng<\/span><b>\+0,88%/);
    assert.match(el.innerHTML, /Dólar<\/span><b>R\$ 5,70/);
  } finally { global.fetch = fetchOrig; delete global.document; delete global.DiarioMarketData; }
});
