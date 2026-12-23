import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  ATIVOS,
  reacaoAgora,
  numerosPermitidos,
} from '../cloudflare/diario-noticias/dado-saiu-v1316.mjs';
import {
  selecionarAtivosContextuais,
  analisarMudancaEconomica,
} from '../cloudflare/diario-noticias/schwartz-motor-v1411.mjs';
import {
  extrairContextoPaisV1551,
  construirDossieEconomicoV1551,
  numerosDossieV1551,
} from '../cloudflare/diario-noticias/dossie-economico-v1551.mjs';
import {
  ATIVOS_DIRECAO,
  SISTEMA_SCHWARTZ,
} from '../cloudflare/diario-screeners/conselho-macro-v1316.mjs';

test('P-09: tickers us2y, nasdaq e jp10y mapeados corretamente em ATIVOS', () => {
  const us2y = ATIVOS.find((a) => a.k === 'us2y');
  assert.ok(us2y);
  assert.equal(us2y.y, '2YY=F', 'us2y não deve usar ^IRX (T-Bill 13 semanas)');
  assert.ok(us2y.re.test('TVC:US02Y'));

  const nasdaq = ATIVOS.find((a) => a.k === 'nasdaq');
  assert.ok(nasdaq);
  assert.equal(nasdaq.y, '^NDX', 'nasdaq deve usar ^NDX (Nasdaq 100)');
  assert.ok(nasdaq.re.test('NASDAQ:NDX'));
  assert.equal(nasdaq.re.test('NASDAQ:IXIC'), false, 'nasdaq não deve aceitar Composite (IXIC) sob rótulo Nasdaq 100');

  const jp10y = ATIVOS.find((a) => a.k === 'jp10y');
  assert.ok(jp10y);
  assert.ok(jp10y.re.test('TVC:JP10Y'));
  assert.equal(jp10y.pb, true);
  assert.ok(ATIVOS_DIRECAO.includes('jp10y'));
});

test('P-06: seleção contextual por país + classe e filtro de ativos inativos (Nasdaq 0,00% fora de pregão)', () => {
  const jpInf = selecionarAtivosContextuais({ p: 'JP', orig: 'CPI Index', t: 'CPI Index' });
  assert.deepEqual(jpInf, ['usdjpy', 'jp10y', 'nikkei', 'dxy', 'us10y', 'ouro']);

  const euInf = selecionarAtivosContextuais({ p: 'EU', orig: 'CPI YoY', t: 'CPI YoY' });
  assert.equal(euInf[0], 'eurusd');
  assert.ok(euInf.includes('stoxx') && euInf.includes('us10y'));

  const emMs = Date.parse('2026-12-18T23:30:00Z');
  const tPre = '2026-12-18T23:25:00Z';
  const tPos = '2026-12-18T23:35:00Z';

  const pre = {
    usdjpy: { px: 153.50, t: tPre },
    jp10y: { px: 1.050, t: tPre },
    nikkei: { px: 39200, t: tPre },
    ouro: { px: 2650.0, t: tPre },
    nasdaq: { px: 21500.0, t: tPre }, // fechado de madrugada
    dxy: { px: 106.20, t: tPre },
  };
  const agoraItens = [
    { s: 'FX:USDJPY', px: 153.10, horarioPreco: tPos },
    { s: 'TVC:JP10Y', px: 1.075, horarioPreco: tPos },
    { s: 'TVC:NI225', px: 39050, horarioPreco: tPos },
    { s: 'TVC:GOLD', px: 2653.45, horarioPreco: tPos },
    { s: 'NASDAQ:NDX', px: 21500.0, horarioPreco: tPos }, // 0,00% inativo (não tr)
    { s: 'TVC:DXY', px: 106.15, horarioPreco: tPos },
  ];

  const reacao = reacaoAgora(pre, agoraItens, emMs, {
    ativosPrioritarios: jpInf,
    filtrarInativos: true,
    maxAtivos: 6,
  });

  const keys = reacao.map((r) => r.k);
  assert.deepEqual(keys, ['usdjpy', 'jp10y', 'nikkei', 'dxy', 'ouro']);
  assert.equal(keys.includes('nasdaq'), false, 'Nasdaq 100 inativo (0,00% fora de pregão) não deve poluir reação JP');
  assert.equal(reacao.find((r) => r.k === 'jp10y').v, 2.5, 'JGB 10Y +0,025% = +2,5 pb');
});

test('P-07: contexto macro JP expõe defasagem temporal, ausência de ex ante, meta BOJ 2% e proxy de juro real ex post (-0,91%)', () => {
  const macroGlobal = JSON.parse(fs.readFileSync('dados-publicos/macro-global.json', 'utf8'));
  // v1699: Japão congelado; o arquivo muda quando o BoJ decide (subiu para 1,50% em 12/2026) e derrubava o teste.
  Object.assign(macroGlobal.paises['392'], { juros: { v: 1.25, ant: 1.25, per: '2026-11', fonte: 'BIS', idade_meses: 1, status: 'atualizado' }, infl: { v: 2.1, ant: 1.89, per: '2026-09', fonte: 'BIS', idade_meses: 3, status: 'defasado' }, juroReal: { ...macroGlobal.paises['392'].juroReal, v: -0.83, per: '2026-09' } });
  const ctxJp = extrairContextoPaisV1551('JP', macroGlobal, null);

  assert.equal(ctxJp.juros_basicos_pct, 1.25);
  assert.equal(ctxJp.juros_periodo, '2026-11');
  assert.equal(ctxJp.inflacao_12m_pct, 2.1);
  assert.equal(ctxJp.inflacao_periodo, '2026-09');
  assert.equal(ctxJp.inflacao_status, 'defasado');
  assert.equal(ctxJp.juro_real_pct, -0.83);
  assert.equal(ctxJp.juro_real_tipo, 'ex_post');
  assert.equal(ctxJp.juro_real_defasagem_temporal, true);
  assert.equal(ctxJp.juro_real_ex_ante.disponivel, false);
  assert.equal(ctxJp.meta_inflacao_bc.meta_pct, 2.0);

  const evCoreAnual = {
    id: 'jp-cpi-4', p: 'JP', t: 'CPI ex All Food and Energy YoY', orig: 'CPI ex All Food and Energy YoY',
    em: '2026-12-18T23:30:00Z', per: 'Nov', atual: 2.18, ant: 2.18, proj: null, un: '%', escala: '',
  };
  const mud = analisarMudancaEconomica(evCoreAnual, [], null);
  const reg = { ...evCoreAnual, mudanca: mud };
  const dossie = construirDossieEconomicoV1551(reg, { macroGlobal });

  const proxy = dossie.C_contexto_macro.proxy_juro_real_ex_post;
  assert.ok(proxy, 'Deve gerar proxy_juro_real_ex_post para taxa anual de inflação');
  assert.equal(proxy.valor_pct, -0.91);
  assert.equal(proxy.tipo, 'proxy_ex_post_indicador_atual');
  assert.match(proxy.aviso, /Proxy de juro real ex post/i);
  assert.match(proxy.aviso, /não representa medida oficial universal/i);

  const numsDossie = numerosDossieV1551(dossie);
  assert.ok(numsDossie.includes(0.91), '0.91 do proxy deve estar liberado no dossiê');
  assert.ok(numsDossie.includes(2), 'Meta 2% do BOJ deve estar liberada no dossiê');

  const numsPerm = numerosPermitidos({ ...reg, dossie_economico: dossie });
  assert.ok(numsPerm.includes(0.91) && numsPerm.includes(0.83) && numsPerm.includes(2));
});

test('P-08: contrato Schwartz enxuto foca em estrutura_4 + munger e exige distinção ex post vs ex ante', () => {
  assert.match(SISTEMA_SCHWARTZ, /sem duplicar texto em "estrutura_10"/i);
  assert.match(SISTEMA_SCHWARTZ, /juro real ex post.*ex ante/i);
});
