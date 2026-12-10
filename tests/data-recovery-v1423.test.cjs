const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const rec = require('../src/shared/data-recovery-engine-v1409.js');
const comp = require('../scripts/fundamentos-complemento-v1423.cjs');

const ROOT = path.resolve(__dirname, '..');
const cnpj = '11111111000191';
const cvmMock = {
  gerado_em: '2026-12-09T00:00:00Z',
  tickers: { FORA3: cnpj, VELH3: cnpj },
  empresas: {
    [cnpj]: {
      n: 'EMPRESA FORA DO SCREENER S.A.',
      s: 'Industria',
      a: {
        '2023': { rec: 900, luc: 80, pl: 700, acoes: 100, dvd: 0 },
        '2024': { rec: 1000, luc: 90, pl: 760, acoes: 100, dvd: 0 },
        '2025': { rec: 1100, luc: 100, pl: 820, acoes: 100, dvd: 0 },
      },
    },
  },
};

test('v1423-1: ticker fora do Screener elegível usa o complemento B3 e deixa de ficar "não coletado"', () => {
  const complementoBR = {
    ok: true,
    rows: [{ ticker: 'FORA3', preco_referencia: 10, pl: 10, roic: 12.5, roe: 12.2, dl_ebitda: 1.1, margem_liquida: 9 }],
    nao_encontrados: [],
  };
  const r = rec.auditarERecuperarAtivo({ ticker: 'FORA3', mercado: 'BR', cvm: cvmMock, complementoBR, recuperar: true });
  assert.equal(r.via_complemento, true);
  for (const k of Object.keys(r.indicadores)) {
    assert.notEqual(r.indicadores[k].causa, rec.CAUSAS.NAO_COLETADO, `${k} ficou como não coletado`);
  }
  assert.equal(r.indicadores.dy.status, rec.ESTADOS.OK, 'DY 0 confirmado pela DFC deve contar como OK');
});

test('v1423-2: ticker sem cotação na B3 recebe motivo claro em vez de pendente', () => {
  const complementoBR = { ok: true, rows: [], nao_encontrados: ['VELH3'] };
  const r = rec.auditarERecuperarAtivo({ ticker: 'VELH3', mercado: 'BR', cvm: cvmMock, complementoBR, recuperar: true });
  assert.equal(r.sem_negociacao, true);
  for (const k of ['pl', 'dy', 'roic', 'dl_ebitda']) {
    const ind = r.indicadores[k];
    assert.notEqual(ind.status, rec.ESTADOS.MISSING, `${k} não deveria ficar pendente`);
    if (ind.status !== rec.ESTADOS.OK) assert.equal(ind.causa, rec.CAUSAS.SEM_NEGOCIACAO);
  }
});

test('v1423-3: store salvo por versão anterior dispara recálculo automático', () => {
  const store = { versao: 1420, gerado_em: new Date().toISOString(), resumo: {}, ativos: {} };
  assert.equal(rec.precisaAtualizacaoAutomatica(store), true);
});

test('v1423-4: coletor lista toda a base CVM e monta registro no formato do Screener', () => {
  const tickers = comp.listarTickers(JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/cvm-historico.json'), 'utf8')));
  assert.ok(tickers.length >= 400, `esperado >= 400 tickers, veio ${tickers.length}`);
  const arq = path.join(ROOT, 'dados-publicos/fundamentos-complemento-br.json');
  if (fs.existsSync(arq)) {
    const dados = JSON.parse(fs.readFileSync(arq, 'utf8'));
    assert.ok(dados.rows.length > 300);
    assert.ok(dados.rows.every((r) => r.ticker && r.preco_referencia > 0));
  }
});
