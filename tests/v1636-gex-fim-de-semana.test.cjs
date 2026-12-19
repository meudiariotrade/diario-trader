'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '..');
const modUrl = pathToFileURL(path.join(root, 'cloudflare/diario-noticias/gex-vanna-charm-v1618.mjs')).href;
const SABADO = Date.parse('2026-12-19T13:05:00Z');

function linhaTv(k, venc, tipo, vol, oi) {
  return { d: [k, Number(venc.replace(/-/g, '')), tipo, 0.14, null, null, 1, 1.1, 1.05, vol, oi] };
}
function occ(root, venc, t, k) {
  return `${root}${venc.slice(2, 4)}${venc.slice(5, 7)}${venc.slice(8, 10)}${t}${String(Math.round(k * 1000)).padStart(8, '0')}`;
}

/** Simula o sábado: TradingView devolve a cadeia sem OI e com volume zerado; Cboe tem OI da sexta. */
function fetcherSabado({ cboeComOi = true } = {}) {
  const vencs = ['2026-12-18', '2026-12-21', '2026-12-22'];
  return async (url, init) => {
    const u = String(url);
    if (u.includes('/global/scan')) return new Response(JSON.stringify({ data: [{ d: [727.39, 0.4] }] }));
    if (u.includes('/options/scan')) {
      const data = [];
      for (const v of vencs) for (const k of [715, 720, 725, 730, 735, 740]) {
        data.push(linhaTv(k, v, 'call', 0, null), linhaTv(k, v, 'put', 0, null));
      }
      return new Response(JSON.stringify({ data }));
    }
    if (u.includes('cdn.cboe.com')) {
      const options = [];
      for (const v of vencs) for (const k of [715, 720, 725, 730, 735, 740]) {
        options.push({ option: occ('SPY', v, 'C', k), iv: 0.14, open_interest: cboeComOi ? (k >= 730 ? 9000 : 2000) : 0, volume: cboeComOi ? 500 : 0 });
        options.push({ option: occ('SPY', v, 'P', k), iv: 0.15, open_interest: cboeComOi ? (k <= 720 ? 8000 : 1500) : 0, volume: cboeComOi ? 400 : 0 });
      }
      return new Response(JSON.stringify({ data: { current_price: 727.39, options } }));
    }
    return new Response('{}', { status: 404 });
  };
}

async function chamar(mod, fetcher, ativo = 'SPY', dte = '0-1') {
  const real = Date.now;
  Date.now = () => SABADO;
  try {
    const req = new Request(`https://w.test/v1/gex-flow?ativo=${ativo}&dte=${dte}`);
    return await mod.rotaGexVannaCharmV1618(req, {}, (body, _r, _e, status) => ({ body, status }), fetcher);
  } finally {
    Date.now = real;
  }
}

test('v1636: no sábado o vencimento de sexta sai e o Cboe dá OI da última sessão', async () => {
  const mod = await import(modUrl);
  const { body, status } = await chamar(mod, fetcherSabado());
  assert.equal(status, 200);
  assert.ok(body.strikes.length > 0, 'deve ter strikes');
  assert.ok(!body.vencimentos.includes('2026-12-18'), 'vencimento de 18/12 já expirou');
  assert.deepEqual(body.vencimentos.slice(0, 2), ['2026-12-21', '2026-12-22']);
  assert.equal(body.base_calculo, 'open_interest');
  assert.match(body.fonte, /Cboe/);
  assert.equal(body.pregao.aberto, false);
  assert.match(body.aviso, /FECHADO/);
  assert.match(body.aviso, /sexta 18\/12/);
  assert.match(body.aviso, /21\/12 e 22\/12/);
  assert.notEqual(body.regime, 'SEM DADOS');
});

test('v1636: sem OI nem volume em lugar nenhum, regime SEM DADOS e opinião sem $0', async () => {
  const mod = await import(modUrl);
  for (const ativo of ['SPX', 'SPY', 'QQQ', 'EWZ']) {
    const { body } = await chamar(mod, fetcherSabado({ cboeComOi: false }), ativo);
    assert.equal(body.strikes.length, 0, ativo);
    assert.equal(body.regime, 'SEM DADOS', ativo);
    assert.equal(body.opiniao.vies, 'SEM DADOS', ativo);
    assert.doesNotMatch(body.opiniao.manchete, /\$0|LONG Γ/, ativo);
    assert.match(body.aviso, /FECHADO/, ativo);
  }
});

test('v1636: calcularGexVannaCharm sem contratos não inventa LONG Γ', async () => {
  const mod = await import(modUrl);
  const res = mod.calcularGexVannaCharm([], 727.39, { agora: SABADO, ativo: 'SPY' });
  assert.equal(res.regime, 'SEM DADOS');
  assert.equal(res.opiniao.vies, 'SEM DADOS');
  assert.doesNotMatch(res.leitura_automatica, /LONG Γ|\$0/);
});

test('v1636: contratoVivo e sessaoEua', async () => {
  const mod = await import(modUrl);
  assert.equal(mod.contratoVivo({ venc: '2026-12-18' }, SABADO), false);
  assert.equal(mod.contratoVivo({ venc: '2026-12-21' }, SABADO), true);
  assert.equal(mod.contratoVivo({ venc: '2026-12-18' }, Date.parse('2026-12-18T18:00:00Z')), true, '0DTE vale até o fechamento');
  assert.equal(mod.sessaoEua(Date.parse('2026-12-18T15:00:00Z')).aberto, true);
  assert.equal(mod.sessaoEua(Date.parse('2026-12-21T12:00:00Z')).aberto, false, 'segunda antes da abertura');
  assert.equal(mod.montarAviso(mod.sessaoEua(Date.parse('2026-12-18T15:00:00Z')), '0-1', '0-1', ['2026-12-18'], true), null);
});

test('v1636: SPX tenta o segundo símbolo quando o primeiro vem sem OI nem volume', async () => {
  const mod = await import(modUrl);
  const pedidos = [];
  const fetcher = async (url, init) => {
    const u = String(url);
    if (u.includes('/global/scan')) return new Response(JSON.stringify({ data: [{ d: [7270, 0.2] }] }));
    if (u.includes('/options/scan')) {
      const sym = JSON.parse(init.body).index_filters[0].values[0];
      pedidos.push(sym);
      const comPeso = sym === 'CBOE:SPX';
      return new Response(JSON.stringify({ data: [
        linhaTv(7250, '2026-12-21', 'put', comPeso ? 300 : 0, null),
        linhaTv(7300, '2026-12-21', 'call', comPeso ? 500 : 0, null),
      ] }));
    }
    return new Response('{}', { status: 404 });
  };
  const { body } = await chamar(mod, fetcher, 'SPX', '0-1');
  assert.deepEqual(pedidos.slice(0, 2), ['SP:SPX', 'CBOE:SPX']);
  assert.ok(body.strikes.length > 0);
  assert.match(body.fonte, /TradingView/);
});

test('v1636: tela usa a última leitura salva no aparelho e não mostra LONG Γ com $0', () => {
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
  delete globalThis.DiarioGexFlow;
  delete require.cache[require.resolve(path.join(root, 'src/market/gex-vanna-charm-v1618.js'))];
  require(path.join(root, 'src/market/gex-vanna-charm-v1618.js'));
  const G = globalThis.DiarioGexFlow;

  const vazio = { ok: true, ativo: 'SPY', spot: 727.39, regime: 'LONG Γ', net_gex: 0, strikes: [], niveis: {} };
  const semSalvo = G.prepararResposta(vazio, 'SPY', '0-1');
  assert.equal(semSalvo.regime, 'SEM DADOS');
  assert.equal(semSalvo.opiniao.vies, 'SEM DADOS');
  assert.doesNotMatch(semSalvo.opiniao.manchete, /\$0/);

  const bom = { ok: true, ativo: 'SPY', spot: 726, regime: 'LONG Γ', gerado: '2026-12-18T20:30:00Z', strikes: [{ k: 730, gex: 1e6, vanna: 1, charm: -1 }], niveis: {} };
  G.prepararResposta(bom, 'SPY', '0-1');
  const depois = G.prepararResposta(vazio, 'SPY', '0-1');
  assert.equal(depois.ultimo_salvo, true);
  assert.equal(depois.strikes.length, 1);
  assert.match(depois.aviso, /FECHADO/);
  assert.match(depois.aviso, /18\/12/);
  assert.equal(G.gerarOpiniaoReal(vazio).vies, 'SEM DADOS');
  delete globalThis.localStorage;
});
