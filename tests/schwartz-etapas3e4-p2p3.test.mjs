import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  validarIntegridadeEditorial,
  normalizarLeitura,
} from '../cloudflare/diario-screeners/conselho-macro-v1316.mjs';
import {
  cortarHtmlTelegramSeguro,
} from '../cloudflare/diario-noticias/dado-saiu-v1316.mjs';
import {
  mapearIndicadorDossieV1551,
  construirDossieEconomicoV1551,
} from '../cloudflare/diario-noticias/dossie-economico-v1551.mjs';
import {
  inferirReferenciaSemConsenso,
  classificarReacaoV2,
} from '../cloudflare/diario-noticias/schwartz-motor-v1411.mjs';

test('P-10 + Req #14: validarIntegridadeEditorial bloqueia texto truncado ou com número não conferido', () => {
  const ok = validarIntegridadeEditorial({
    texto: 'O núcleo anual do CPI japonês permaneceu em 2,18%, acima da meta de 2% do BOJ.',
    interpretacao: 'A leitura reforça cautela na condução monetária.',
    conclusao: 'Sem evidência suficiente para antecipar novo aperto imediato.',
  });
  assert.equal(ok.ok, true);

  const truncado = validarIntegridadeEditorial({
    texto: 'O núcleo anual do CPI japonês permaneceu em 2,18% e segue pressionando a curva de juros sober',
  });
  assert.equal(truncado.ok, false);
  assert.ok(truncado.erros.some((e) => e.startsWith('sem_pontuacao_terminal')));

  const rejeitado = normalizarLeitura({
    texto: 'O núcleo anual do CPI japonês permaneceu em 2,18% e segue pressionando a curva de juros sober',
  }, [2.18], false, null);
  assert.equal(rejeitado, null, 'normalizarLeitura deve rejeitar leitura truncada sem pontuação terminal');
});

test('P-10: cortarHtmlTelegramSeguro nunca corta tag ao meio nem deixa tag HTML aberta', () => {
  const bloco = '<b>CONCLUSÃO</b>\n<i>Análise longa com <code>2,18%</code> e detalhes macroeconômicos do Japão.</i>\n';
  const longo = '<b>FATO</b>\n' + bloco.repeat(60);
  assert.ok(longo.length > 4000);

  const cortado = cortarHtmlTelegramSeguro(longo, 4000);
  assert.ok(cortado.length <= 4000, `Tamanho ${cortado.length} deve ser <= 4000`);
  assert.equal(/<[^>]*$/.test(cortado), false, 'Não deve terminar com tag HTML incompleta');

  for (const tag of ['b', 'i', 'code']) {
    const abertas = (cortado.match(new RegExp(`<${tag}\\b[^>]*>`, 'gi')) || []).length;
    const fechadas = (cortado.match(new RegExp(`</${tag}>`, 'gi')) || []).length;
    assert.equal(abertas, fechadas, `Tag <${tag}> deve estar balanceada (${abertas} vs ${fechadas})`);
  }
});

test('P-11: mapearIndicadorDossieV1551 cobre JP/BR/GB/CN e sintetiza fallback oficial via macro-global.json', () => {
  assert.equal(mapearIndicadorDossieV1551({ p: 'JP', orig: 'CPI ex All Food and Energy YoY' }), 'jp_cpi_yoy');
  assert.equal(mapearIndicadorDossieV1551({ p: 'JP', orig: 'BOJ Interest Rate Decision' }), 'jp_boj_rate');
  assert.equal(mapearIndicadorDossieV1551({ p: 'BR', orig: 'Inflation Rate YoY' }), 'br_ipca_yoy');
  assert.equal(mapearIndicadorDossieV1551({ p: 'BR', orig: 'Selic Interest Rate' }), 'br_selic');
  assert.equal(mapearIndicadorDossieV1551({ p: 'GB', orig: 'CPI YoY' }), 'gb_cpi_yoy');
  assert.equal(mapearIndicadorDossieV1551({ p: 'CN', orig: 'CPI YoY' }), 'cn_cpi_yoy');

  const macroGlobal = JSON.parse(fs.readFileSync('dados-publicos/macro-global.json', 'utf8'));
  const inflJp = macroGlobal?.paises?.['392']?.infl;
  const dossie = construirDossieEconomicoV1551(
    { p: 'JP', orig: 'CPI YoY', t: 'CPI YoY', atual: 2.18, ant: 2.18, un: '%' },
    { macroGlobal }
  );
  assert.equal(dossie.B_historico_oficial.chave_dossie, 'jp_cpi_yoy');
  assert.ok(Number.isFinite(inflJp?.v) && typeof inflJp?.per === 'string', 'macro-global.json deve ter inflação JP');
  assert.equal(dossie.B_historico_oficial.ultimo_oficial, inflJp.v);
  assert.equal(dossie.B_historico_oficial.data_ultimo_oficial, inflJp.per);
});

test('P-12: matriz determinística de sensibilidade sem consenso classifica reação JP e evita falso sinal em índice absoluto', () => {
  // Inflação anual JP acelerando sem consenso (2,50% vs 2,18% -> hawkish: jp10y sobe, usdjpy cai, nikkei cai)
  const evHawk = {
    p: 'JP', orig: 'CPI YoY', t: 'CPI YoY', em: '2026-12-18T23:30:00Z',
    atual: 2.50, ant: 2.18, proj: null, un: '%',
    reacao: [
      { k: 'usdjpy', n: 'USD/JPY', v: -0.45, pb: false, horario_pre: '2026-12-18T23:25:00Z', horario_pos: '2026-12-18T23:35:00Z' },
      { k: 'jp10y', n: 'JGB 10 anos', v: 3.5, pb: true, horario_pre: '2026-12-18T23:25:00Z', horario_pos: '2026-12-18T23:35:00Z' },
    ],
  };
  const sens = inferirReferenciaSemConsenso(evHawk);
  assert.equal(sens.jp10y, 1);
  assert.equal(sens.usdjpy, -1);
  assert.equal(sens.nikkei, -1);

  const cls = classificarReacaoV2(evHawk);
  assert.equal(cls.cobertura.compativeis, 2);
  assert.equal(cls.cobertura.contrarios, 0);

  // Índice absoluto isolado (103,7 vs 102,9) não deve forçar referência direcional
  const evIdx = { p: 'JP', orig: 'CPI ex Fresh Food', t: 'CPI ex Fresh Food', atual: 103.7, ant: 102.9, proj: null, un: '' };
  assert.deepEqual(inferirReferenciaSemConsenso(evIdx), {});
});

test('P-13: src/shared/dados-saiu-v1316.js mapeia todos os 7 ativos regionais em NOME', () => {
  const src = fs.readFileSync('src/shared/dados-saiu-v1316.js', 'utf8');
  for (const k of ['usdjpy', 'jp10y', 'nikkei', 'eurusd', 'stoxx', 'gbpusd', 'usdcny']) {
    assert.ok(src.includes(`${k}:`), `Ativo regional ${k} deve estar presente no mapa NOME da UI`);
  }
});
