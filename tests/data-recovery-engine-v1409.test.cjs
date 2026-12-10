const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const rec = require('../src/shared/data-recovery-engine-v1409.js');

const ROOT = path.resolve(__dirname, '..');
const cvmReal = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/cvm-historico.json'), 'utf8'));
const secReal = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/sec-fundamentos.json'), 'utf8'));

test('1. BPAC11 (caso real nº 1): recupera vínculo CVM, confirma ROE 20,75%, 10 anos de histórico e marca ROIC/DL/EBITDA como NOT_APPLICABLE', () => {
  // Simula cenário ANTES da correção de cvm.tickers (sem BPAC11 no mapa) para provar a recuperação automática
  const cvmSemBpac = {
    ...cvmReal,
    tickers: Object.fromEntries(Object.entries(cvmReal.tickers).filter(([k]) => k !== 'BPAC11')),
  };

  const res = rec.auditarERecuperarAtivo({
    ticker: 'BPAC11',
    mercado: 'BR',
    cvm: cvmSemBpac,
    recuperar: true,
  });

  assert.equal(res.ticker, 'BPAC11');
  assert.equal(res.cnpj, '30306294000145');
  assert.equal(res.vinculo_recuperado, true);
  assert.equal(res.tipo_setor, 'BANCO');
  assert.match(res.empresa, /BTG PACTUAL/i);

  // Histórico financeiro: 10 anos confirmados (2016–2025)
  assert.equal(res.indicadores.historico.status, rec.ESTADOS.OK);
  assert.equal(res.indicadores.historico.valor, 10);
  assert.equal(res.indicadores.historico.periodo, '2016–2025');

  // ROE: Lucro 16.663.803.000 / PL 80.293.552.000 = 20,75%
  assert.equal(res.indicadores.roe.status, rec.ESTADOS.OK);
  assert.equal(res.indicadores.roe.recuperado, true);
  assert.ok(Math.abs(res.indicadores.roe.valor - 20.75) < 0.1, `ROE esperado ~20.75%, veio ${res.indicadores.roe.valor}`);
  assert.match(res.indicadores.roe.fonte, /CVM DFP/);

  // Crescimento de lucros 5 anos calculado da série real CVM
  assert.equal(res.indicadores.crescimento_lucros.status, rec.ESTADOS.OK);
  assert.ok(Number.isFinite(res.indicadores.crescimento_lucros.valor));

  // Indicadores industriais inadequados para bancos marcados como NOT_APPLICABLE (nunca 0 nem MISSING)
  assert.equal(res.indicadores.roic.status, rec.ESTADOS.NOT_APPLICABLE);
  assert.equal(res.indicadores.roic.valor, null);
  assert.equal(res.indicadores.dl_ebitda.status, rec.ESTADOS.NOT_APPLICABLE);
  assert.equal(res.indicadores.dl_ebitda.valor, null);
  assert.equal(res.indicadores.preco_justo.status, rec.ESTADOS.NOT_APPLICABLE);
});

test('2. B3SA3 e setores distintos (Industrial WEGE3, Seguradora PSSA3, Tech EUA MSFT) respeitam metodologias setoriais', () => {
  const b3 = rec.auditarERecuperarAtivo({ ticker: 'B3SA3', mercado: 'BR', cvm: cvmReal, recuperar: true });
  assert.equal(b3.cnpj, '09346601000125');
  assert.equal(b3.indicadores.historico.status, rec.ESTADOS.OK);
  assert.equal(b3.indicadores.roe.status, rec.ESTADOS.OK);

  const wege = rec.auditarERecuperarAtivo({ ticker: 'WEGE3', mercado: 'BR', cvm: cvmReal, recuperar: true });
  assert.equal(wege.tipo_setor, 'INDUSTRIAL_GERAL');
  assert.equal(wege.indicadores.roe.status, rec.ESTADOS.OK);
  assert.equal(wege.indicadores.preco_justo.status, rec.ESTADOS.OK);
  assert.ok(wege.indicadores.preco_justo.valor > 0);
  // Para empresa industrial sem Screener, ROIC vem das contas oficiais da CVM (v1424/v1428: EBIT × (1 − 34%) ÷ capital investido)
  // quando a DFP traz EBIT; sem EBIT fica MISSING. Nunca NOT_APPLICABLE.
  assert.notEqual(wege.indicadores.roic.status, rec.ESTADOS.NOT_APPLICABLE);
  if (wege.indicadores.roic.status === rec.ESTADOS.OK) {
    assert.ok(wege.indicadores.roic.valor > 0);
    assert.match(wege.indicadores.roic.fonte, /CVM/);
  } else {
    assert.equal(wege.indicadores.roic.status, rec.ESTADOS.MISSING);
  }

  const pssa = rec.auditarERecuperarAtivo({ ticker: 'PSSA3', mercado: 'BR', cvm: cvmReal, recuperar: true });
  assert.equal(pssa.tipo_setor, 'SEGURADORA');
  assert.equal(pssa.indicadores.roic.status, rec.ESTADOS.NOT_APPLICABLE);
  assert.equal(pssa.indicadores.dl_ebitda.status, rec.ESTADOS.NOT_APPLICABLE);

  const msft = rec.auditarERecuperarAtivo({ ticker: 'MSFT', mercado: 'US', sec: secReal, recuperar: true });
  assert.equal(msft.indicadores.historico.status, rec.ESTADOS.OK);
  assert.equal(msft.indicadores.crescimento_lucros.status, rec.ESTADOS.OK);
  assert.equal(msft.indicadores.dy.status, rec.ESTADOS.OK);
});

test('3. Varredura em massa de TODA a base real (CVM + SEC > 1.070 ativos) em lotes com checkpoint, pausa, retomada e idempotência', async () => {
  const mem = new Map();
  const mockStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
  };

  // Parte 1: roda apenas 3 lotes de 80 ativos (240 ativos) e pausa salvando checkpoint
  const parcial = await rec.executarVarreduraEmLotes({
    cvm: cvmReal,
    sec: secReal,
    batchSize: 80,
    maxLotes: 3,
    recuperar: true,
    storage: mockStorage,
  });
  assert.equal(parcial.concluido, false);
  assert.equal(parcial.total_analisados, 240);

  // Parte 2: retoma exatamente do checkpoint até concluir 100% da base
  const completo = await rec.executarVarreduraEmLotes({
    cvm: cvmReal,
    sec: secReal,
    batchSize: 80,
    retomar: true,
    recuperar: true,
    storage: mockStorage,
  });
  assert.equal(completo.concluido, true);
  assert.ok(completo.total_analisados >= 1070, `Esperado >= 1070 ativos, analisou ${completo.total_analisados}`);
  assert.equal(completo.total_analisados, completo.total_cadastrados);
  assert.ok(completo.indicadores_recuperados > 500, `Esperado >500 indicadores recuperados, veio ${completo.indicadores_recuperados}`);
  assert.ok(completo.indicadores_nao_aplicaveis > 50, 'Deve identificar dezenas de indicadores NOT_APPLICABLE em bancos/seguradoras');

  // Idempotência: rodar novamente sobre a base inteira produz exatamente a mesma contagem sem duplicar
  const repetido = await rec.executarVarreduraEmLotes({
    cvm: cvmReal,
    sec: secReal,
    batchSize: 120,
    recuperar: true,
    storage: mockStorage,
  });
  assert.equal(repetido.total_analisados, completo.total_analisados);
  assert.equal(repetido.indicadores_ok, completo.indicadores_ok);
  assert.equal(repetido.indicadores_recuperados, completo.indicadores_recuperados);
});
