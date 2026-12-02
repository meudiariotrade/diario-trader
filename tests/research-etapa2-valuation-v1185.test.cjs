const test = require('node:test');
const assert = require('node:assert/strict');
const SI = require('../src/analysis/screeners-inteligencia.js');

test('v1185: dynamicValuationBR ajusta Ke e Bazin pela Selic/Juro Real (juro maior => preço justo mais conservador)', () => {
  const eletrica = {
    ticker: 'EGIE3', setor: 'Energia Elétrica',
    preco_referencia: 40, pl: 10, pvp: 2.5, dividend_yield: 7.0, roe: 22,
  };
  const juroBaixo = SI.dynamicValuationBR(eletrica, { brasil: { selic_meta: { valor: 9.0 }, ipca_12m: { valor: 4.0 } } });
  const juroAlto = SI.dynamicValuationBR(eletrica, { brasil: { selic_meta: { valor: 15.0 }, ipca_12m: { valor: 4.8 } } });
  assert.ok(juroAlto.keNominalPct > juroBaixo.keNominalPct, 'Ke nominal deve subir com Selic maior');
  assert.ok(juroAlto.yieldBazinPct > juroBaixo.yieldBazinPct, 'Hurdle de Bazin deve subir com juro real maior');
  assert.ok(juroAlto.justo < juroBaixo.justo, 'Preço justo deve ser mais conservador em juros altos');
});

test('v1185: Justified P/B para bancos premia ROE alto e penaliza ROE abaixo do Ke', () => {
  const macro = { brasil: { selic_meta: { valor: 14.0 }, ipca_12m: { valor: 4.5 } } };
  const itub = SI.dynamicValuationBR({
    ticker: 'ITUB4', setor: 'Bancos',
    preco_referencia: 34, pl: 8.5, pvp: 1.7, dividend_yield: 6.5, roe: 22,
  }, macro);
  const bbdc = SI.dynamicValuationBR({
    ticker: 'BBDC4', setor: 'Bancos',
    preco_referencia: 14, pl: 9.0, pvp: 0.9, dividend_yield: 6.0, roe: 11,
  }, macro);
  assert.ok(itub.justifiedPB > 1.2, `Banco com ROE 22% deve ter Justified P/B > 1.2 (veio ${itub.justifiedPB})`);
  assert.ok(bbdc.justifiedPB < 0.7, `Banco com ROE 11% e Ke ~17.5% deve ter Justified P/B < 0.7 (veio ${bbdc.justifiedPB})`);
  assert.ok(itub.precoJustoPB > 0 && bbdc.precoJustoPB > 0);
});

test('v1185: relativoPLPct e relativoEVPct medem desconto ou prêmio frente à mediana do setor', () => {
  const res = SI.dynamicValuationBR({
    ticker: 'VALE3', setor: 'Mineração',
    preco_referencia: 60, pl: 6.0, pvp: 1.3, ev_ebitda: 4.0, dividend_yield: 8.0, roe: 19,
  }, {}, { medPL: 8.0, medEV: 5.0 });
  assert.equal(res.relativoPLPct, -25);
  assert.equal(res.relativoEVPct, -20);
});
