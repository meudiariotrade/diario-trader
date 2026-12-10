const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const rec = require('../src/shared/data-recovery-engine-v1409.js');

const ROOT = path.resolve(__dirname, '..');
const cvmReal = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/cvm-historico.json'), 'utf8'));
const secReal = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/sec-fundamentos.json'), 'utf8'));
const dre2026Real = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/cvm-dre-2026.json'), 'utf8'));
const dem2026Real = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/cvm-demonstracoes-2026.json'), 'utf8'));
const emissores2026Real = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/cvm-emissores-2026.json'), 'utf8'));
const fiisReal = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/fiis.json'), 'utf8'));

function createMockStorage() {
  const mem = new Map();
  return {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    _map: mem,
  };
}

test('v1419-1: indexarDocumentosCvmPorCnpj indexa arrays oficiais DRE/DEM 2026 e faz backfill de historico sem duplicacao', () => {
  const dreMap = rec.indexarDocumentosCvmPorCnpj(dre2026Real);
  const demMap = rec.indexarDocumentosCvmPorCnpj(dem2026Real);
  assert.ok(dreMap.size > 500, `Esperado > 500 CNPJs em DRE 2026, veio ${dreMap.size}`);
  assert.ok(demMap.size > 500, `Esperado > 500 CNPJs em DEM 2026, veio ${demMap.size}`);

  // Simula empresa BR com apenas 2 exercícios no histórico DFP + documento 2026 no array oficial
  const cnpj = '00000000000191';
  const cvmMock = {
    gerado_em: '2026-12-09T00:00:00Z',
    tickers: { TEST3: cnpj },
    empresas: {
      [cnpj]: {
        n: 'BANCO DO BRASIL S.A.',
        s: 'Bancos',
        a: {
          '2024': { rec: 100, luc: 20, pl: 100, acoes: 10 },
          '2025': { rec: 110, luc: 22, pl: 110, acoes: 10 },
        },
      },
    },
  };
  const r = rec.auditarERecuperarAtivo({
    ticker: 'TEST3',
    mercado: 'BR',
    cvm: cvmMock,
    cvmDre2026: dre2026Real,
    cvmDem2026: dem2026Real,
    recuperar: true,
  });
  assert.equal(r.indicadores.historico.status, rec.ESTADOS.OK);
  assert.equal(r.indicadores.historico.valor, 3);
  assert.equal(r.indicadores.historico.periodo, '2024–2026');
  assert.equal(r.indicadores.historico.recuperado, true);
});

test('v1419-2: resolucao multi-chave (prefixo B3, CNPJ, razao social, alias US) + heranca segura de metricas corporativas', () => {
  // PETR3 herda ROIC e DL/EBITDA do mesmo emissor PETR4 quando apenas PETR4 vem no Screener BR
  const screenerBR = [
    { ticker: 'PETR4', empresa: 'PETROBRAS', setor: 'Petróleo', preco_referencia: 38.5, roe: 21.4, roic: 15.8, pl: 4.5, dividend_yield: 12.1, div_liq_ebitda: 0.9 },
  ];
  const indices = rec.construirIndicesIdentidade({ cvm: cvmReal, sec: secReal, cvmEmissores2026: emissores2026Real, screenerBR });
  const rPetr3 = rec.auditarERecuperarAtivo({
    ticker: 'PETR3',
    mercado: 'BR',
    cvm: cvmReal,
    indices,
    recuperar: true,
  });
  assert.equal(rPetr3.herdou_screener_emissor, true);
  assert.equal(rPetr3.indicadores.roic.status, rec.ESTADOS.OK);
  assert.equal(rPetr3.indicadores.roic.valor, 15.8);
  assert.equal(rPetr3.indicadores.dl_ebitda.status, rec.ESTADOS.OK);
  assert.equal(rPetr3.indicadores.dl_ebitda.valor, 0.9);

  // Alias US: BRK-B resolve para BRK.B em sec-fundamentos se presente
  const secMock = { gerado_em: '2026-12-09T00:00:00Z', tickers: { 'BRK.B': { cik: '0001067983', serie_receita: [{ fim: '2023-12-31' }, { fim: '2024-12-31' }, { fim: '2025-12-31' }], eps_growth_yoy: 11.2 } } };
  const idxUs = rec.construirIndicesIdentidade({ sec: secMock });
  const idUs = rec.resolverIdentidadeAtivo({ ticker: 'BRK-B', mercado: 'US', sec: secMock, indices: idxUs, recuperar: true });
  assert.ok(idUs.empSec, 'BRK-B deve resolver para BRK.B via alias US');
  assert.equal(idUs.vinculoRecuperado, true);
});

test('v1419-3: persistencia verificada, reaproveitamento do store sem regressao e zero contagem quando gravacao falha', async () => {
  const storage = createMockStorage();
  const rel1 = await rec.executarVarreduraEmLotes({
    cvm: cvmReal,
    sec: secReal,
    cvmDre2026: dre2026Real,
    cvmDem2026: dem2026Real,
    cvmEmissores2026: emissores2026Real,
    fiis: fiisReal,
    screenerBR: [{ ticker: 'WEGE3', roe: 32.1, roic: 29.4, pl: 34.0, dividend_yield: 1.5, div_liq_ebitda: -0.4, preco_referencia: 52.0 }],
    batchSize: 200,
    recuperar: true,
    persistir: true,
    storage,
  });
  assert.equal(rel1.verificado_pos_gravacao, true);
  assert.equal(rel1.integridade.ok, true);
  assert.equal(rel1.integridade.falhas_persistencia, 0);
  assert.equal(rel1.integridade.falhas_associacao, 0);

  // Rodada 2 sem WEGE3 no screener: deve reaproveitar ROIC/DL_EBITDA já salvos no store sem regredir!
  const rel2 = await rec.executarVarreduraEmLotes({
    cvm: cvmReal,
    sec: secReal,
    cvmDre2026: dre2026Real,
    cvmDem2026: dem2026Real,
    screenerBR: [],
    batchSize: 200,
    recuperar: true,
    persistir: true,
    storage,
  });
  const wege2 = rel2.ativos.find((a) => a.ticker === 'WEGE3' && a.mercado === 'BR');
  assert.equal(wege2.indicadores.roic.status, rec.ESTADOS.OK);
  assert.equal(wege2.indicadores.roic.valor, 29.4);

  // Se storage falhar na gravação, NÃO pode contabilizar como armazenado ou recuperado!
  const brokenStorage = {
    getItem: () => null,
    setItem: () => { throw new Error('QuotaExceededError'); },
  };
  const relBroken = await rec.executarVarreduraEmLotes({
    cvm: { gerado_em: '2026-12-09T00:00:00Z', tickers: { WEGE3: cvmReal.tickers.WEGE3 }, empresas: { [cvmReal.tickers.WEGE3]: cvmReal.empresas[cvmReal.tickers.WEGE3] } },
    batchSize: 10,
    recuperar: true,
    persistir: true,
    storage: brokenStorage,
  });
  assert.equal(relBroken.verificado_pos_gravacao, false);
  assert.equal(relBroken.indicadores_armazenados, 0);
  assert.equal(relBroken.indicadores_recuperados, 0);
  assert.ok(relBroken.falhas_sync >= 1);
});

test('v1419-4: painel Health Center expoe as 8 categorias clicaveis e botao Reprocessar Pendentes', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/shared/data-recovery-engine-v1409.js'), 'utf8');
  for (const cat of ['RECUPERADOS', 'ARMAZENADOS', 'COMPLETO', 'PENDENTES', 'INDISPONIVEIS', 'NAO_APLICAVEIS', 'BASE_NEGATIVA', 'FALHAS_SYNC']) {
    assert.match(src, new RegExp(`cardBtn\\('${cat}'`), `Card clicavel ausente para ${cat}`);
  }
  assert.match(src, /data-dhc-run="pend"/, 'Botao Reprocessar Pendentes deve existir');
  assert.match(src, /data-dhc-causa=/, 'Chips clicaveis por causa devem existir');
});
