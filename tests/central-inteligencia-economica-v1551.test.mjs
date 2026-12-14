import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  ATIVOS,
  variacaoHorizonte,
  historicoCondicional,
  somarPlacar,
  capturarJanelasReacaoV1551,
  somarDiasUteisUtc,
  numerosPermitidos,
  selecionarAtivosContextuais,
} from '../cloudflare/diario-noticias/dado-saiu-v1316.mjs';
import {
  mapearIndicadorDossieV1551,
  extrairContextoPaisV1551,
  construirDossieEconomicoV1551,
  numerosDossieV1551,
} from '../cloudflare/diario-noticias/dossie-economico-v1551.mjs';
import {
  ATIVOS_DIRECAO,
  normalizarLeitura,
} from '../cloudflare/diario-screeners/conselho-macro-v1316.mjs';
import {
  montarFatiaMacroEspecialistaV1551,
} from '../cloudflare/diario-screeners/central-macro-v1551.mjs';

const dossie10 = JSON.parse(fs.readFileSync(path.resolve('dados-publicos/dossie-macro-10.json'), 'utf8'));
const macroGlobal = JSON.parse(fs.readFileSync(path.resolve('dados-publicos/macro-global.json'), 'utf8'));

test('Onda 1 — dossie-macro-10.json contém todos os 10 indicadores prioritários com estatísticas válidas', () => {
  const esperados = [
    'us_cpi_yoy', 'us_pce_yoy', 'us_payroll', 'us_ism_industria', 'us_ism_servicos',
    'us_pib', 'us_fed_rate', 'us_treasury_10y', 'jp_tankan', 'eu_inflacao_bce',
  ];
  for (const k of esperados) {
    const ind = dossie10.indicadores[k];
    assert.ok(ind, `indicador ausente: ${k}`);
    assert.ok(ind.n_obs >= 10, `n_obs baixo em ${k}: ${ind.n_obs}`);
    assert.equal(typeof ind.media, 'number');
    assert.equal(typeof ind.min, 'number');
    assert.equal(typeof ind.max, 'number');
    assert.ok(ind.percentil_atual >= 0 && ind.percentil_atual <= 100);
    assert.ok(ind.fonte && ind.fonte.length > 5);
  }
});

test('Onda 1 — caso Tankan Japão monta EvidenceEnvelope completo (A–E) e libera números no validador', () => {
  assert.equal(mapearIndicadorDossieV1551({ p: 'JP', orig: 'Tankan Large Manufacturers Index' }), 'jp_tankan');
  assert.equal(mapearIndicadorDossieV1551({ p: 'US', orig: 'CPI YoY' }), 'us_cpi_yoy');
  assert.equal(mapearIndicadorDossieV1551({ p: 'EU', orig: 'ECB Interest Rate Decision' }), 'eu_inflacao_bce');

  const regTankan = {
    id: 'tankan-1', p: 'JP', t: 'Tankan Japão', orig: 'Tankan Large Manufacturers Index',
    em: '2026-12-13T23:50:00.000Z', per: 'Q4', fonte: 'TradingView Economic Calendar',
    atual: 27, proj: 26, ant: 24, un: '', escala: '',
    est: { surpresa: 1, z: 0.4, n: 18, desde: '2022-04-01T00:00:00Z', pequena: false },
    reacao: [], hist: null,
  };
  const env = construirDossieEconomicoV1551(regTankan, {
    dossie10, macroGlobal, surpPais: { JP: { v: 0.35, n: 8, acima: 5, abaixo: 2 } },
  });
  assert.equal(env.versao, 'v1551');
  assert.equal(env.A_divulgacao.atual, 27);
  assert.equal(env.B_historico_oficial.chave_dossie, 'jp_tankan');
  assert.ok(env.B_historico_oficial.media != null);
  assert.equal(env.C_contexto_macro.pais_iso2, 'JP');
  assert.equal(env.C_contexto_macro.indice_surpresa_90d, 0.35);
  assert.ok(env.C_contexto_macro.juros_basicos_pct != null);
  assert.ok(env.E_evidencias.length >= 3);

  regTankan.dossie_economico = env;
  const nums = numerosPermitidos(regTankan);
  assert.ok(nums.includes(Math.round(Math.abs(env.B_historico_oficial.media) * 100) / 100));
  assert.ok(numerosDossieV1551(env).includes(0.35));
  assert.ok(extrairContextoPaisV1551('EU', macroGlobal)?.juros_basicos_pct != null);
});

test('Onda 2 — ativos regionais (JP/EU/GB/CN) e Event Study multi-horizonte D0/D+1/D+5 com corte adaptativo', () => {
  assert.ok(ATIVOS.some((a) => a.k === 'usdjpy'));
  assert.ok(ATIVOS.some((a) => a.k === 'nikkei'));
  assert.ok(ATIVOS.some((a) => a.k === 'eurusd'));
  assert.ok(ATIVOS_DIRECAO.includes('usdjpy'));
  assert.ok(ATIVOS_DIRECAO.includes('eurusd'));

  assert.ok(selecionarAtivosContextuais({ p: 'JP', orig: 'Tankan' }).includes('usdjpy'));
  assert.ok(selecionarAtivosContextuais({ p: 'EU', orig: 'ECB Interest Rate' }).includes('eurusd'));
  assert.ok(selecionarAtivosContextuais({ p: 'GB', orig: 'BoE Rate' }).includes('gbpusd'));
  assert.ok(selecionarAtivosContextuais({ p: 'CN', orig: 'Balance of Trade' }).includes('usdcny'));

  // Série diária sintética (20 pregões seguidos) para testar D0, D+1 e D+5
  const base = Date.UTC(2025, 0, 2) / 1000;
  const serie = [];
  for (let i = 0; i < 40; i++) {
    serie.push([base + i * 86400, 150 + i * 0.5]);
  }
  const evMs = (base + 5 * 86400) * 1000;
  const d0 = variacaoHorizonte(serie, evMs, 0);
  const d1 = variacaoHorizonte(serie, evMs, 1);
  const d5 = variacaoHorizonte(serie, evMs, 5);
  assert.ok(d0 > 0 && d1 > d0 && d5 > d1);

  // Surpresa moderada (z = 0.4, caso Tankan) deve gerar histórico condicional em vez de null
  const hist = [
    { em: new Date((base + 5 * 86400) * 1000).toISOString(), atual: 27, proj: 26 },
    { em: new Date((base + 12 * 86400) * 1000).toISOString(), atual: 28, proj: 27 },
    { em: new Date((base + 19 * 86400) * 1000).toISOString(), atual: 26, proj: 25 },
    { em: new Date((base + 26 * 86400) * 1000).toISOString(), atual: 25, proj: 24 },
  ];
  const hc = historicoCondicional(hist, { surpresa: 1, z: 0.4 }, { usdjpy: serie }, ['usdjpy']);
  assert.ok(hc, 'historicoCondicional deveria aceitar z=0.4 (magnitude moderada)');
  assert.equal(hc.magnitude, 'moderada');
  assert.equal(hc.ativos[0].k, 'usdjpy');
  assert.ok(hc.ativos[0].d1 && hc.ativos[0].d5);
  assert.equal(hc.ativos[0].continuidade_d1_pct, 100);
  assert.equal(hc.ativos[0].continuidade_d5_pct, 100);
});

test('Onda 3 — janelas 15m/60m, dias úteis e placar multi-dimensional (país, ativo, horizonte)', () => {
  const t0 = Date.UTC(2026, 11, 14, 13, 30, 0);
  const reg = {
    id: 'ev1', em: new Date(t0).toISOString(),
    pre_evento: { snap: { usdjpy: { px: 150, t: new Date(t0 - 120e3).toISOString() } } },
  };
  const itens15 = [{ s: 'FX:USDJPY', px: 151.5, horarioPreco: new Date(t0 + 15 * 60e3).toISOString() }];
  assert.equal(capturarJanelasReacaoV1551([reg], itens15, t0 + 16 * 60e3), true);
  assert.ok(reg.reacao_janelas.m15);
  assert.equal(reg.reacao_janelas.m15.ativos[0].v, 1);
  assert.equal(reg.reacao_janelas.m60, undefined);

  const itens60 = [{ s: 'FX:USDJPY', px: 152.25, horarioPreco: new Date(t0 + 60 * 60e3).toISOString() }];
  assert.equal(capturarJanelasReacaoV1551([reg], itens60, t0 + 62 * 60e3), true);
  assert.ok(reg.reacao_janelas.m60);
  assert.equal(reg.reacao_janelas.m60.ativos[0].v, 1.5);

  // Sexta + 1 dia útil = Segunda
  const sexta = Date.UTC(2026, 11, 11, 22, 0, 0);
  const seg = somarDiasUteisUtc(sexta, 1);
  assert.equal(new Date(seg).getUTCDay(), 1);

  let placar = {};
  placar = somarPlacar(placar, 'schwartz', 'Tankan', true, { pais: 'JP', ativo: 'usdjpy', horizonte: 'd0' });
  placar = somarPlacar(placar, 'schwartz', 'Tankan', true, { pais: 'JP', ativo: 'usdjpy', horizonte: 'd1' });
  placar = somarPlacar(placar, 'schwartz', 'Tankan', false, { pais: 'JP', ativo: 'usdjpy', horizonte: 'd5' });
  assert.equal(placar.schwartz.n, 1); // só D0 conta no placar principal
  assert.equal(placar.schwartz.acertos, 1);
  assert.equal(placar.schwartz.porPais.JP.acertos, 1);
  assert.equal(placar.schwartz.porAtivo.usdjpy.acertos, 1);
  assert.equal(placar.schwartz.porHorizonte.d0.acertos, 1);
  assert.equal(placar.schwartz.porHorizonte.d1.acertos, 1);
  assert.equal(placar.schwartz.porHorizonte.d5.acertos, 0);
});

test('Onda 4 — distribuição inteligente por especialista preserva pureza técnica em Livermore/Dow', () => {
  const sSch = montarFatiaMacroEspecialistaV1551('schwartz', dossie10, macroGlobal, 'Como o Tankan do Japão impacta o BOJ?');
  const sDal = montarFatiaMacroEspecialistaV1551('dalio', dossie10, macroGlobal, 'Ciclo de juros e dívida global');
  const sMrk = montarFatiaMacroEspecialistaV1551('markowitz', dossie10, macroGlobal, 'Risco cambial na carteira');
  const sMng = montarFatiaMacroEspecialistaV1551('munger', dossie10, macroGlobal, 'Qual o risco do Tankan?');
  const sLiv = montarFatiaMacroEspecialistaV1551('livermore', dossie10, macroGlobal, 'Análise técnica de USDBRL');
  const sDow = montarFatiaMacroEspecialistaV1551('dow', dossie10, macroGlobal, 'Tendência do S&P 500');

  assert.match(sSch, /FATIA SCHWARTZ/);
  assert.match(sSch, /Tankan/);
  assert.match(sDal, /FATIA DALIO/);
  assert.match(sDal, /Ciclo global de bancos centrais/);
  assert.match(sMrk, /FATIA MARKOWITZ/);
  assert.match(sMng, /FATIA MUNGER/);
  assert.equal(sLiv, '');
  assert.equal(sDow, '');

  // normalizarLeitura aceita ativo regional usdjpy
  const leit = normalizarLeitura({
    texto: 'O Tankan veio em 27 contra 26 esperado, acima da média histórica do indicador no Japão.',
    direcao: { ativo: 'usdjpy', sentido: 'cai' },
    classificacao_reacao: 'REAÇÃO INCOMPLETA',
  }, [27, 26], false);
  assert.ok(leit);
  assert.equal(leit.direcao.ativo, 'usdjpy');
});
