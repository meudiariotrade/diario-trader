'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const raiz = path.join(__dirname, '..');
const modUrl = (rel) => pathToFileURL(path.join(raiz, rel)).href;
const modDado = () => import(modUrl('cloudflare/diario-noticias/dado-saiu-v1316.mjs'));
const modAlertas = () => import(modUrl('cloudflare/diario-noticias/telegram-alertas-v1324.mjs'));
const modCons = () => import(modUrl('cloudflare/diario-screeners/conselho-macro-v1316.mjs'));
const DS = require('../src/shared/dados-saiu-v1316.js');

const T0 = Date.parse('2026-12-10T13:30:00Z');
const RE_BOLINHAS = /[🟢🔴🟡🟠🔵⚪⚫]/u;

test('v1417 — Pré-dado: novo formato limpo com setas, linhas separadas, sem avisos genéricos e histórico válido', async () => {
  const { formatarPreDado } = await modAlertas();
  const ext = {
    maquina: {
      ultimaVez: [{
        id: 'cpi-alta',
        titulo: 'CPI acima do esperado',
        linhas: [
          { ativo: 'Ibovespa (proxy WIN)', s1: -1.2 },
          { ativo: 'Dólar (proxy WDO)', s1: 0.8 },
          { ativo: 'S&P 500', s1: -2.4 },
        ],
      }],
    },
  };
  const html = formatarPreDado({
    p: 'US',
    bandeira: '🇺🇸',
    pais: '🇺🇸 EUA',
    titulo: 'Núcleo do CPI (Mensal)',
    per: 'Nov/2026',
    hora: '10:30',
    faltam: 12,
    proj: '0,2%',
    ant: '0,3%',
  }, ext);

  assert.match(html, /⏰ <b>Pré-dado · 10:30<\/b>/);
  assert.match(html, /🇺🇸 <b>Núcleo do CPI \(Mensal\)<\/b> · Nov\/2026/);
  assert.match(html, /Consenso: <code>0,2%<\/code>\nAnterior: <code>0,3%<\/code>/);
  assert.match(html, /↳ Histórico \(1 sessão\):\nIbovespa ↓ 1,2% · Dólar ↑ 0,8% · S&amp;P 500 ↓ 2,4%/);
  assert.doesNotMatch(html, /Atenção a posições abertas|stops/i);
  assert.doesNotMatch(html, RE_BOLINHAS);

  // Sem histórico válido -> omite bloco histórico
  const semHist = formatarPreDado({ p: 'US', titulo: 'CPI', hora: '10:30', proj: '0,2%', ant: '0,3%' }, null);
  assert.doesNotMatch(semHist, /Histórico/);
});

test('v1417 — Cenário 1: Indicador com consenso em linha (= EM LINHA) e mudança efetiva preservada', async () => {
  const { montarAnaliseSchwartz20, montarAlerta } = await modDado();
  const reg = {
    id: 'c1', p: 'US', t: 'Núcleo do CPI (Mensal)', orig: 'Core CPI MoM', em: new Date(T0).toISOString(),
    per: 'Nov/2026', atual: 0.2, proj: 0.2, ant: 0.3, un: '%', escala: '',
    est: { surpresa: 0, z: 0.0, n: 24, desde: '2024-01-01T00:00:00Z' },
    reacao: [
      { k: 'dxy', n: 'DXY', v: -0.15, hora: '10:35' },
      { k: 'us10y', n: 'Treasury 10 anos', v: -3.0, pb: true, hora: '10:35' },
    ],
    hist: { n: 12, ativos: [{ k: 'dxy', n: 'DXY', amostra: 12, sobe: 4, mediana: -0.1 }, { k: 'us10y', n: 'Treasury 10 anos', amostra: 12, sobe: 4, mediana: -2.0, pb: true }] },
    leitura: { texto: 'Núcleo do CPI veio em linha com o consenso em 0,20%, desacelerando frente a 0,30% anterior.' },
  };
  const s20 = montarAnaliseSchwartz20(reg);
  assert.equal(s20.direcao_visual.simbolo, '=');
  assert.equal(s20.direcao_visual.rotulo, 'EM LINHA');
  assert.equal(s20.mudanca_economica.alerta_sem_surpresa_com_mudanca, true);
  assert.equal(s20.classificacao.exibir_reacao, true);

  const html = montarAlerta({ ...reg, schwartz20: s20 }, T0 + 6 * 60e3);
  assert.match(html, /<b>= EM LINHA<\/b>/);
  assert.match(html, /Atual: <code>0,20%<\/code>\nPrevisão: <code>0,20%<\/code>\nAnterior: <code>0,30%<\/code>/);
  assert.match(html, /<b>FATO<\/b>/);
  assert.match(html, /<b>INTERPRETAÇÃO<\/b>/);
  assert.match(html, /<b>REAÇÃO DO MERCADO<\/b>/);
  assert.match(html, /<b>CONCLUSÃO<\/b>/);
  assert.doesNotMatch(html, RE_BOLINHAS);
});

test('v1417 — Cenário 2: Indicador acima do consenso (↑ ACIMA DO ESPERADO)', async () => {
  const { montarAnaliseSchwartz20, montarAlerta } = await modDado();
  const reg = {
    id: 'c2', p: 'US', t: 'CPI (Anual)', orig: 'CPI YoY', em: new Date(T0).toISOString(),
    per: 'Nov/2026', atual: 3.1, proj: 2.8, ant: 2.7, un: '%', escala: '',
    est: { surpresa: 0.3, z: 1.8, n: 24, desde: '2024-01-01T00:00:00Z' },
    reacao: [
      { k: 'dxy', n: 'DXY', v: 0.45, hora: '10:35' },
      { k: 'us2y', n: 'Treasury 2 anos', v: 8.0, pb: true, hora: '10:35' },
    ],
    hist: { n: 10, ativos: [{ k: 'dxy', n: 'DXY', amostra: 10, sobe: 8, mediana: 0.4 }, { k: 'us2y', n: 'Treasury 2 anos', amostra: 10, sobe: 9, mediana: 7.0, pb: true }] },
  };
  const s20 = montarAnaliseSchwartz20(reg);
  assert.equal(s20.direcao_visual.simbolo, '↑');
  assert.equal(s20.direcao_visual.rotulo, 'ACIMA DO ESPERADO');
  assert.equal(s20.classificacao.veredito_ativos, 'CONFIRMA');

  const html = montarAlerta({ ...reg, schwartz20: s20 }, T0 + 6 * 60e3);
  assert.match(html, /<b>↑ ACIMA DO ESPERADO<\/b>/);
  assert.match(html, /Leitura dos ativos:<\/b> <code>CONFIRMA<\/code>/);
  assert.doesNotMatch(html, RE_BOLINHAS);
});

test('v1417 — Cenário 3: Indicador abaixo do consenso (↓ ABAIXO DO ESPERADO)', async () => {
  const { montarAnaliseSchwartz20, montarAlerta } = await modDado();
  const reg = {
    id: 'c3', p: 'BR', t: 'IPCA (Mensal)', orig: 'IPCA MoM', em: new Date(T0).toISOString(),
    per: 'Nov/2026', atual: 0.15, proj: 0.35, ant: 0.40, un: '%', escala: '',
    est: { surpresa: -0.2, z: -1.4, n: 20, desde: '2024-01-01T00:00:00Z' },
    reacao: [
      { k: 'dolar', n: 'Dólar (USDBRL)', v: -0.6, hora: '09:05' },
      { k: 'ibov', n: 'Ibovespa', v: 0.9, hora: '09:05' },
    ],
    hist: { n: 10, ativos: [{ k: 'dolar', n: 'Dólar (USDBRL)', amostra: 10, sobe: 2, mediana: -0.5 }, { k: 'ibov', n: 'Ibovespa', amostra: 10, sobe: 8, mediana: 0.7 }] },
  };
  const s20 = montarAnaliseSchwartz20(reg);
  assert.equal(s20.direcao_visual.simbolo, '↓');
  assert.equal(s20.direcao_visual.rotulo, 'ABAIXO DO ESPERADO');
  assert.equal(s20.mudanca_economica.tipo_metrica, 'taxa_mensal');
  const html = montarAlerta({ ...reg, schwartz20: s20 }, T0 + 6 * 60e3);
  assert.match(html, /<b>↓ ABAIXO DO ESPERADO<\/b>/);
  assert.doesNotMatch(html, RE_BOLINHAS);
});

test('v1417 — Cenário 4 e 6: Sem consenso + nível absoluto de índice (CPI 337,20 vs 337,48)', async () => {
  const { montarAnaliseSchwartz20, montarAlerta } = await modDado();
  const reg = {
    id: 'c46', p: 'US', t: 'CPI', orig: 'CPI n.s.a.', em: new Date(T0).toISOString(),
    per: 'Nov/2026', atual: 337.20, proj: null, ant: 337.48, un: '', escala: '',
    est: { surpresa: null, z: null, n: 0 },
    reacao: [],
  };
  const s20 = montarAnaliseSchwartz20(reg);
  assert.equal(s20.mudanca_economica.tipo_metrica, 'nivel_indice');
  assert.equal(s20.mudanca_economica.variacao_pct_sobre_anterior, -0.08);
  assert.equal(s20.direcao_visual.simbolo, '↘');
  assert.equal(s20.direcao_visual.rotulo, 'REDUÇÃO EM RELAÇÃO AO ANTERIOR');
  assert.equal(s20.mudanca_economica.surpresa.disponivel, false);
  // Confiança na interpretação NÃO cai para insuficiente por falta de cotações
  assert.ok(s20.confianca.dimensoes.interpretacao_economica.score >= 60);
  assert.equal(s20.confianca.dimensoes.reacao_mercado.disponivel, false);
  // Munger aponta riscos concretos (sem consenso + nível de índice), sem frase genérica
  assert.ok(s20.munger.riscos_concretos.some((r) => /consenso/i.test(r)));
  assert.ok(s20.munger.riscos_concretos.some((r) => /índice absoluto/i.test(r)));

  const html = montarAlerta({ ...reg, schwartz20: s20 }, T0 + 6 * 60e3);
  assert.match(html, /Previsão: <code>Não disponível<\/code>/);
  assert.match(html, /<b>↘ REDUÇÃO EM RELAÇÃO AO ANTERIOR<\/b>/);
  assert.match(html, /Sem consenso publicado\. Comparação realizada somente com o período anterior\./);
  assert.match(html, /Nível de índice/);
  // Não inventa surpresa nem mostra reação incompleta
  assert.doesNotMatch(html, /ACIMA DO ESPERADO|ABAIXO DO ESPERADO|EM LINHA/);
  assert.doesNotMatch(html, /REAÇÃO INCOMPLETA|SEM SURPRESA|sem dados|cobertura insuficiente/i);
});

test('v1417 — Cenário 5: Dado anterior revisado preserva original, sinaliza no alerta e entra no Munger', async () => {
  const { montarAnaliseSchwartz20, montarAlerta } = await modDado();
  const reg = {
    id: 'c5', p: 'US', t: 'Payroll', orig: 'Nonfarm Payrolls', em: new Date(T0).toISOString(),
    per: 'Nov/2026', atual: 200, proj: 190, ant: 165, un: '', escala: 'K',
    histBruto: [{ em: '2026-11-06T13:30:00Z', atual: 210, proj: 185 }],
    est: { surpresa: 10, z: 0.3, n: 18, desde: '2024-01-01T00:00:00Z' },
    reacao: [],
  };
  const s20 = montarAnaliseSchwartz20(reg);
  assert.equal(s20.mudanca_economica.revisao.houve, true);
  assert.equal(s20.mudanca_economica.revisao.anterior_original, 210);
  assert.equal(s20.mudanca_economica.revisao.anterior_revisado, 165);
  assert.ok(s20.munger.riscos_concretos.some((r) => /revisão do dado anterior/i.test(r)));

  const html = montarAlerta({ ...reg, schwartz20: s20 }, T0 + 6 * 60e3);
  assert.match(html, /Anterior: <code>165K<\/code> <i>\(revisado de 210K\)<\/i>/);
});

test('v1417 — Cenário 7: Sem cotações pós-divulgação omite COMPLETAMENTE bloco de reação no Telegram e no App', async () => {
  const { montarAnaliseSchwartz20, montarAlerta } = await modDado();
  const reg = {
    id: 'c7', p: 'US', t: 'Core PCE (Mensal)', orig: 'Core PCE MoM', em: new Date(T0).toISOString(),
    per: 'Nov/2026', atual: 0.2, proj: 0.2, ant: 0.2, un: '%', escala: '',
    est: { surpresa: 0, z: 0.0, n: 18, desde: '2024-01-01T00:00:00Z' },
    reacao: [],
    leitura: { texto: 'Core PCE veio em linha com o consenso em 0,20%, mantendo estabilidade frente ao período anterior.' },
  };
  const s20 = montarAnaliseSchwartz20(reg);
  assert.equal(s20.classificacao.exibir_reacao, false);
  assert.equal(s20.estrutura_4.reacao_mercado, '');
  // Interpretação econômica não é rebaixada pela falta de cotações
  assert.equal(s20.confianca.dimensoes.interpretacao_economica.nivel, 'Alta');

  const htmlTg = montarAlerta({ ...reg, schwartz20: s20 }, T0 + 6 * 60e3);
  assert.doesNotMatch(htmlTg, /Classificação da reação|Reação do mercado|REAÇÃO DO MERCADO/);
  assert.doesNotMatch(htmlTg, /REAÇÃO INCOMPLETA|SEM SURPRESA|cobertura insuficiente|sem dados/i);

  const htmlApp = DS.itemHtml({ ...reg, schwartz20: s20 });
  assert.doesNotMatch(htmlApp, /REAÇÃO INCOMPLETA|SEM SURPRESA|Reação do mercado|REAÇÃO DO MERCADO/);
  assert.doesNotMatch(htmlApp, RE_BOLINHAS);
});

test('v1417 — Cenário 8: Ativos reagindo em direções opostas -> INCONCLUSIVO / REAÇÃO MISTA com compatíveis e contrários', async () => {
  const { montarAnaliseSchwartz20, montarAlerta } = await modDado();
  const reg = {
    id: 'c8', p: 'US', t: 'CPI (Mensal)', orig: 'CPI MoM', em: new Date(T0).toISOString(),
    per: 'Nov/2026', atual: 0.4, proj: 0.2, ant: 0.2, un: '%', escala: '',
    est: { surpresa: 0.2, z: 1.9, n: 20, desde: '2024-01-01T00:00:00Z' },
    reacao: [
      { k: 'us10y', n: 'Treasury 10 anos', v: 7.5, pb: true, hora: '10:35' },
      { k: 'dxy', n: 'DXY', v: -0.35, hora: '10:35' },
    ],
    hist: {
      n: 10,
      ativos: [
        { k: 'us10y', n: 'Treasury 10 anos', amostra: 10, sobe: 9, mediana: 6.0, pb: true },
        { k: 'dxy', n: 'DXY', amostra: 10, sobe: 8, mediana: 0.4 },
      ],
    },
  };
  const s20 = montarAnaliseSchwartz20(reg);
  assert.equal(s20.classificacao.exibir_reacao, true);
  assert.equal(s20.classificacao.veredito_ativos, 'INCONCLUSIVO');
  assert.equal(s20.classificacao.ativos_compativeis.length, 1);
  assert.equal(s20.classificacao.ativos_contrarios.length, 1);
  assert.ok(s20.munger.riscos_concretos.some((r) => /direções opostas/i.test(r)));

  const html = montarAlerta({ ...reg, schwartz20: s20 }, T0 + 6 * 60e3);
  assert.match(html, /Compatíveis: Treasury 10 anos/);
  assert.match(html, /Contrários: DXY/);
  assert.match(html, /Leitura dos ativos:<\/b> <code>INCONCLUSIVO<\/code>/);
});

test('v1417 — Cenário 9: Divulgações simultâneas reduzem confiança na atribuição causal e entram no Munger', async () => {
  const { montarAnaliseSchwartz20 } = await modDado();
  const base = {
    id: 'c9', p: 'US', t: 'Vendas no Varejo', orig: 'Retail Sales MoM', em: new Date(T0).toISOString(),
    per: 'Nov/2026', atual: 0.6, proj: 0.3, ant: 0.2, un: '%', escala: '',
    est: { surpresa: 0.3, z: 1.5, n: 20, desde: '2024-01-01T00:00:00Z' },
    reacao: [
      { k: 'dxy', n: 'DXY', v: 0.35, hora: '10:35' },
      { k: 'us10y', n: 'Treasury 10 anos', v: 5.0, pb: true, hora: '10:35' },
    ],
    hist: {
      n: 10,
      ativos: [
        { k: 'dxy', n: 'DXY', amostra: 10, sobe: 8, mediana: 0.3 },
        { k: 'us10y', n: 'Treasury 10 anos', amostra: 10, sobe: 8, mediana: 4.5, pb: true },
      ],
    },
  };
  const isolado = montarAnaliseSchwartz20(base);
  const simultaneo = montarAnaliseSchwartz20({ ...base, eventos_concorrentes: [{ id: 'p1', p: 'US', t: 'Nonfarm Payrolls', em: new Date(T0).toISOString() }] });

  assert.equal(simultaneo.classificacao.relevancia_simultanea, 'alta');
  assert.equal(simultaneo.classificacao.veredito_ativos, 'INCONCLUSIVO');
  assert.ok(simultaneo.confianca.dimensoes.reacao_mercado.score < isolado.confianca.dimensoes.reacao_mercado.score);
  assert.ok(simultaneo.munger.riscos_concretos.some((r) => /Divulgação simultânea/i.test(r)));
  assert.match(simultaneo.estrutura_4.reacao_mercado, /Eventos simultâneos/);
});

test('v1417 — Cenário 10: Histórico insuficiente reduz apenas dimensão afetada, preserva análise macro e prompt Schwartz', async () => {
  const { montarAnaliseSchwartz20 } = await modDado();
  const { SISTEMA_SCHWARTZ } = await modCons();
  const reg = {
    id: 'c10', p: 'US', t: 'PMI Industrial', orig: 'ISM Manufacturing PMI', em: new Date(T0).toISOString(),
    per: 'Nov/2026', atual: 52.4, proj: 50.5, ant: 49.8, un: '', escala: '',
    est: { surpresa: 1.9, z: null, n: 3 },
    reacao: [],
  };
  const s20 = montarAnaliseSchwartz20(reg);
  assert.equal(s20.validacao.historicoInsuficiente, true);
  assert.equal(s20.confianca.dimensoes.dados.nivel, 'Alta');
  assert.ok(s20.munger.riscos_concretos.some((r) => /Amostra histórica reduzida/i.test(r)));
  assert.match(SISTEMA_SCHWARTZ, /ESTRUTURA MACROECONÔMICA OBRIGATÓRIA DO SCHWARTZ/);
  assert.match(SISTEMA_SCHWARTZ, /CONFIRMA, CONTRADIZ ou INCONCLUSIVO/);
});
