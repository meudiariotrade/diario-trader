'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('v1550: conferirNumerosV1048 preserva período "200" em "média móvel de 200 (448,63)" e listas de médias', async () => {
  const { conferirNumerosV1048 } = await import('../cloudflare/diario-screeners/aurea-qualidade-v1048.mjs');
  const fonte = '[DOSSIÊ TÉCNICO · MSFT] Fechamento US$ 439,91. Médias simples: MM20 482,09; MM50 511,04; MM200 448,63.';

  const t1 = conferirNumerosV1048('O preço está abaixo das médias de 20 (482,09), 50 (511,04) e 200 (448,63).', fonte);
  assert.equal(t1, 'O preço está abaixo das médias de 20 (482,09), 50 (511,04) e 200 (448,63).');
  assert.doesNotMatch(t1, /não conferido/);

  const t2 = conferirNumerosV1048('A média móvel de 200 (448,63) foi perdida.', fonte);
  assert.equal(t2, 'A média móvel de 200 (448,63) foi perdida.');
  assert.doesNotMatch(t2, /não conferido/);
});

test('v1550 Condição 1: resumoFactualPorEspecialistaV1550 entrega somente dados corporativos pertinentes a cada papel', async () => {
  const { resumoFactualPorEspecialistaV1550 } = await import('../cloudflare/diario-screeners/graham-fundamentos-v1014.mjs');
  const perfil = {
    ticker: 'MSFT',
    empresa: 'Microsoft',
    market: 'US',
    setor: 'Technology',
    modelo: { tipo: 'software', moeda: 'USD' },
    snapshot_atualizado_em: '2026-12-13',
    dados: [
      { id: 'preco_referencia', valor: 439.91, periodo: 'Diário', data: '2026-12-13', fonte: 'Snapshot' },
      { id: 'market_cap_usd', valor: 3.26e12, periodo: 'Atual', data: '2026-12-13', fonte: 'Snapshot' },
      { id: 'pl', valor: 22.97, periodo: 'TTM', data: '2026-12-13', fonte: 'Snapshot' },
      { id: 'roe', valor: 34.22, periodo: 'TTM', data: '2026-12-13', fonte: 'Snapshot' },
      { id: 'roic', valor: 27.01, periodo: 'TTM', data: '2026-12-13', fonte: 'Snapshot' },
      { id: 'net_debt_ebitda', valor: 0.34, periodo: 'TTM', data: '2026-12-13', fonte: 'Snapshot' },
      { id: 'fcf_margin', valor: 20.19, periodo: 'TTM', data: '2026-06-30', fonte: 'SEC' },
      { id: 'fcf_yield', valor: 1.84, periodo: 'TTM', data: '2026-12-13', fonte: 'Snapshot' },
      { id: 'ev_fcf', valor: 55.64, periodo: 'TTM', data: '2026-12-13', fonte: 'Snapshot' },
      { id: 'dividend_yield', valor: 0.84, periodo: 'TTM', data: '2026-12-13', fonte: 'Snapshot' },
    ],
  };

  // Livermore e Dow não recebem bloco fundamentalista
  assert.equal(resumoFactualPorEspecialistaV1550([perfil], 'livermore'), '');
  assert.equal(resumoFactualPorEspecialistaV1550([perfil], 'dow'), '');

  // Schwartz recebe duration/preço/PL, mas NÃO recebe balanço/ROE/dívida
  const sch = resumoFactualPorEspecialistaV1550([perfil], 'schwartz');
  assert.match(sch, /pl=22,97/);
  assert.doesNotMatch(sch, /\broe=/);
  assert.doesNotMatch(sch, /net_debt_ebitda/);

  // Dalio recebe dívida/intensidade de capital, mas NÃO recebe P/L/ev_fcf
  const dal = resumoFactualPorEspecialistaV1550([perfil], 'dalio');
  assert.match(dal, /net_debt_ebitda=0,34/);
  assert.doesNotMatch(dal, /\bpl=/);
  assert.doesNotMatch(dal, /ev_fcf/);

  // Markowitz recebe preço/moeda/market_cap/DY, mas NÃO recebe P/L ou ROE
  const mk = resumoFactualPorEspecialistaV1550([perfil], 'markowitz');
  assert.match(mk, /moeda USD/);
  assert.match(mk, /dividend_yield=0,84/);
  assert.doesNotMatch(mk, /\bpl=/);
  assert.doesNotMatch(mk, /\broe=/);

  // Graham e Munger recebem o bloco completo com EV/FCF, FCF Margin e FCF Yield distintos
  const gr = resumoFactualPorEspecialistaV1550([perfil], 'graham');
  assert.match(gr, /fcf_margin \(FCF÷Receita\)=20,19/);
  assert.match(gr, /fcf_yield \(FCF÷Valor de Mercado\)=1,84/);
  assert.match(gr, /ev_fcf \(EV÷FCF\)=55,64/);
});

test('v1550 Condição 2: DCF 3 cenários tem FCF projetado 5a, sensibilidade WACC/g, fórmula e auditoria de premissas ausentes', async () => {
  const { calcularValuationCenariosV1549 } = await import('../cloudflare/diario-screeners/graham-fundamentos-v1014.mjs');
  const val = calcularValuationCenariosV1549({
    ticker: 'MSFT',
    market: 'US',
    modelo: { tipo: 'software', moeda: 'USD' },
    metricas: { preco_referencia: 439.91, pl: 22.97, fcf_yield: 1.84, revenue_growth_yoy: 17.79, eps_growth_yoy: 31.6 },
    pares: [{ ticker: 'AAPL', metricas: { pl: 30 } }],
  });

  assert.equal(val.dcf_cenarios.base.fcf_projetado_5a.length, 5, 'série de 5 anos de FCF projetado');
  assert.ok(val.dcf_cenarios.sensibilidade.wacc_mais_1pp.preco_justo < val.dcf_cenarios.base.preco_justo, 'WACC +1pp reduz preço justo');
  assert.ok(val.dcf_cenarios.sensibilidade.wacc_menos_1pp.preco_justo > val.dcf_cenarios.base.preco_justo, 'WACC -1pp eleva preço justo');
  assert.ok(val.dcf_cenarios.sensibilidade.g_terminal_mais_05pp.preco_justo > val.dcf_cenarios.base.preco_justo, 'g +0.5pp eleva preço justo');
  assert.match(val.formula_dcf, /WACC/);
  assert.ok(Array.isArray(val.lacunas_dcf) && val.lacunas_dcf.some((x) => /ações diluídas ausentes/.test(x)), 'declara explicitamente ações diluídas ausentes sem inventar');
  assert.ok(val.lacunas_dcf.some((x) => /dívida líquida absoluta ausente/.test(x)), 'declara explicitamente dívida líquida ausente sem inventar');
});

test('v1550 Condições 3 e 4: retração de baixa corrigida, hierarquia 3 graus preservada, Graham sem conflito técnico e falha explícita sem mascarar', () => {
  const liv = fs.readFileSync('src/analysis/livermore-graficos.js', 'utf8');
  assert.match(liv, /atuando como região de resistência e potencial rejeição vendedora/);
  assert.match(liv, /superação dessa zona por fechamento acima de /);

  const core = fs.readFileSync('src/domains/core/07-conta-e-integracoes.js', 'utf8');
  assert.match(core, /HIERARQUIA TÉCNICA DE REVERSÃO/);
  assert.match(core, /Nível 1 \(polaridade\/repique de curto prazo\)/);
  assert.match(core, /Nível 2 \(pivô de reversão da estrutura diária\)/);
  assert.match(core, /Parecer indisponível nesta rodada/);
  assert.match(core, /Não contabilizado como parecer recebido/);

  const deb = fs.readFileSync('cloudflare/diario-screeners/aurea-debate-v1013.mjs', 'utf8');
  assert.match(deb, /\['opcoes','commodities','renda_fixa','grafico'\]\.includes\(fase\)\?PROTOCOLO_VEREDITO_V1048/);
  assert.match(deb, /hierarquia de 3 graus \(1: polaridade\/repique de curto prazo, 2: pivô de reversão da estrutura diária, 3: topo\/fundo macro\)/);

  const eco = fs.readFileSync('cloudflare/diario-screeners/economista-v1532.mjs', 'utf8');
  assert.match(eco, /Recurso Exclusivo \(Cornered Resource\)/);
  assert.match(eco, /Contraposicionamento \(Counter-Positioning\)/);
  assert.match(eco, /PROIBIDO dizer que DCF é "impraticável"/);
  assert.match(eco, /Decomponha obrigatoriamente a análise em 3 blocos: \(1\) Risco individual/);
});
