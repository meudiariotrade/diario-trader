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

function createMockStorage() {
  const mem = new Map();
  return {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    _map: mem,
  };
}

test('1. construirUrlFonte respeita whitelist do worker /v1/screeners (sem _dhc -> zero HTTP 400)', () => {
  const baseUrl = 'https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/screeners?market=BR&snapshot=1&universe=1';
  const busted = rec.construirUrlFonte(baseUrl, true, 1700000000000);
  const parsed = new URL(busted);
  const allowed = new Set(['market', 'v', 'snapshot', 'universe']);
  for (const key of parsed.searchParams.keys()) {
    assert.ok(allowed.has(key), `Parâmetro não permitido pelo worker Cloudflare: ${key}`);
  }
  assert.equal(parsed.searchParams.get('v'), '1700000000000');
  assert.equal(parsed.searchParams.has('_dhc'), false);

  // Para arquivos estáticos, mantém _dhc normalmente
  const staticUrl = rec.construirUrlFonte('./dados-publicos/cvm-historico.json', true, 12345);
  assert.match(staticUrl, /\?_dhc=12345$/);
});

test('2. Persistência real dos indicadores recuperados + deduplicação + integração não invasiva com Research', async () => {
  const storage = createMockStorage();
  const rel = await rec.executarVarreduraEmLotes({
    cvm: cvmReal,
    sec: secReal,
    cvmDre2026: dre2026Real,
    cvmDem2026: dem2026Real,
    batchSize: 200,
    recuperar: true,
    persistir: true,
    storage,
  });

  assert.equal(rel.concluido, true);
  assert.ok(rel.indicadores_armazenados > 1500, `Esperado > 1500 armazenados, veio ${rel.indicadores_armazenados}`);
  assert.ok(rel.ativos_armazenados >= 1000, `Esperado >= 1000 ativos armazenados, veio ${rel.ativos_armazenados}`);
  assert.equal(rel.persistido_local, true);

  // Consulta por ticker retorna dados persistidos com rastreabilidade
  const wegeSaved = rec.obterIndicadoresAtivo('WEGE3', 'BR', storage);
  assert.ok(wegeSaved, 'WEGE3 deve estar persistido no store');
  assert.ok(wegeSaved.i.roe && wegeSaved.i.roe.v > 0, 'ROE de WEGE3 deve estar salvo');
  assert.ok(wegeSaved.i.preco_justo && wegeSaved.i.preco_justo.v > 0, 'Preço justo de WEGE3 deve estar salvo');

  // mesclarComScreener preenche APENAS lacunas e preserva dados válidos existentes
  const rowIncompleta = { ticker: 'WEGE3', roe: null, roic: 29.5, pl: 32.1 };
  const mesclada = rec.mesclarComScreener(rowIncompleta, 'BR', storage);
  assert.equal(mesclada.roic, 29.5, 'Não deve sobrescrever ROIC válido do screener');
  assert.equal(mesclada.pl, 32.1, 'Não deve sobrescrever P/L válido do screener');
  assert.equal(mesclada.roe, wegeSaved.i.roe.v, 'Deve preencher ROE ausente a partir do store recuperado');
  assert.equal(mesclada.preco_justo, wegeSaved.i.preco_justo.v, 'Deve preencher preco_justo ausente');
  assert.ok(mesclada._recuperados?.roe?.fonte, 'Deve manter rastreabilidade da fonte');
});

test('3. Auditoria de fórmulas: base negativa separada de fórmula incorreta + janelas reais alternativas + Graham US via screener', () => {
  // Empresa com PL negativo e prejuízo: nunca deve ser classificada como FORMULA_INCORRETA
  const cvmNeg = {
    gerado_em: '2026-12-05T00:00:00Z',
    tickers: { NEGX3: '99999999000199' },
    empresas: {
      '99999999000199': {
        n: 'EMPRESA EM RECUPERACAO SA',
        s: 'Indústria',
        a: {
          '2021': { rec: 100, luc: -10, pl: -50, acoes: 100 },
          '2022': { rec: 110, luc: -5, pl: -40, acoes: 100 },
          '2023': { rec: 120, luc: -8, pl: -30, acoes: 100 },
          '2024': { rec: 130, luc: -12, pl: -20, acoes: 100 },
          '2025': { rec: 140, luc: -15, pl: -10, acoes: 100 },
        },
      },
    },
  };
  const rNeg = rec.auditarERecuperarAtivo({ ticker: 'NEGX3', mercado: 'BR', cvm: cvmNeg, recuperar: true });
  assert.equal(rNeg.indicadores.roe.status, rec.ESTADOS.INSUFFICIENT_DATA);
  assert.equal(rNeg.indicadores.roe.causa, rec.CAUSAS.BASE_NEGATIVA);
  assert.equal(rNeg.indicadores.pl.status, rec.ESTADOS.INSUFFICIENT_DATA);
  assert.equal(rNeg.indicadores.pl.causa, rec.CAUSAS.BASE_NEGATIVA);
  assert.equal(rNeg.indicadores.crescimento_lucros.status, rec.ESTADOS.INSUFFICIENT_DATA);
  assert.equal(rNeg.indicadores.crescimento_lucros.causa, rec.CAUSAS.BASE_NEGATIVA);
  assert.equal(rNeg.indicadores.preco_justo.status, rec.ESTADOS.INSUFFICIENT_DATA);
  assert.equal(rNeg.indicadores.preco_justo.causa, rec.CAUSAS.BASE_NEGATIVA);

  // Empresa com prejuízo em t-5 mas 3 anos recentes lucrativos: recupera CAGR 3a real com rastreabilidade
  const cvmTurnaround = {
    gerado_em: '2026-12-05T00:00:00Z',
    tickers: { TURN3: '88888888000188' },
    empresas: {
      '88888888000188': {
        n: 'TURNAROUND SA',
        s: 'Varejo',
        a: {
          '2020': { rec: 100, luc: -20, pl: 100, acoes: 10 },
          '2021': { rec: 120, luc: 5, pl: 105, acoes: 10 },
          '2022': { rec: 140, luc: 10, pl: 115, acoes: 10 },
          '2023': { rec: 160, luc: 15, pl: 130, acoes: 10 },
          '2024': { rec: 180, luc: 20, pl: 150, acoes: 10 },
          '2025': { rec: 200, luc: 27, pl: 177, acoes: 10 },
        },
      },
    },
  };
  const rTurn = rec.auditarERecuperarAtivo({ ticker: 'TURN3', mercado: 'BR', cvm: cvmTurnaround, recuperar: true });
  assert.equal(rTurn.indicadores.crescimento_lucros.status, rec.ESTADOS.OK);
  assert.equal(rTurn.indicadores.crescimento_lucros.periodo, '2022–2025 (3a)');
  assert.match(rTurn.indicadores.crescimento_lucros.metodologia, /janela 5a tinha prejuízo/i);

  // US com screener completo: calcula Graham real (preco * sqrt(22.5 / (pl * pvp))) e fica COMPLETO
  const rMsft = rec.auditarERecuperarAtivo({
    ticker: 'MSFT',
    mercado: 'US',
    sec: secReal,
    screenerRow: {
      ticker: 'MSFT',
      company_name: 'Microsoft Corp',
      sector: 'Technology Services',
      preco_referencia: 420,
      roe: 35.2,
      roic: 26.4,
      pl: 30,
      pvp: 10,
      dividend_yield: 0.75,
      net_debt_ebitda: -0.35,
      eps_growth_yoy: 14.5,
    },
    recuperar: true,
  });
  assert.equal(rMsft.status_ativo, 'COMPLETO');
  assert.equal(rMsft.ok_count, 8);
  assert.equal(rMsft.indicadores.dl_ebitda.valor, -0.35);
  assert.ok(rMsft.indicadores.preco_justo.valor > 0);
});

test('4. Inteligência setorial BR + EUA classifica bancos, seguradoras, REITs e holdings sem penalização', () => {
  assert.equal(rec.classificarSetorMetodologia('Finance', 'JPMorgan Chase', 'JPM'), 'BANCO');
  assert.equal(rec.classificarSetorMetodologia('Finance', 'Progressive Corp', 'PGR'), 'SEGURADORA');
  assert.equal(rec.classificarSetorMetodologia('Finance', 'Realty Income', 'O'), 'REIT_FII');
  assert.equal(rec.classificarSetorMetodologia('Finance', 'BlackRock Inc', 'BLK'), 'HOLDING_FINANCEIRA');
  assert.equal(rec.classificarSetorMetodologia('Indústria', 'WEG SA', 'WEGE3'), 'INDUSTRIAL_GERAL');

  const jpm = rec.auditarERecuperarAtivo({ ticker: 'JPM', mercado: 'US', sec: secReal, recuperar: true });
  assert.equal(jpm.tipo_setor, 'BANCO');
  assert.equal(jpm.indicadores.roic.status, rec.ESTADOS.NOT_APPLICABLE);
  assert.equal(jpm.indicadores.dl_ebitda.status, rec.ESTADOS.NOT_APPLICABLE);
  assert.equal(jpm.indicadores.preco_justo.status, rec.ESTADOS.NOT_APPLICABLE);
});

test('5. Consistência aritmética estrita do painel: soma(por_categoria) === falhas_pendentes e evolução registrada', async () => {
  const storage = createMockStorage();
  const rel1 = await rec.executarVarreduraEmLotes({
    cvm: cvmReal,
    sec: secReal,
    cvmDre2026: dre2026Real,
    cvmDem2026: dem2026Real,
    batchSize: 250,
    recuperar: true,
    persistir: true,
    storage,
  });

  // Soma exata das causas dos pendentes == falhas_pendentes (nunca inclui NOT_APPLICABLE nem INSUFFICIENT_DATA!)
  const somaCausasPendentes = Object.values(rel1.por_categoria).reduce((s, n) => s + n, 0);
  assert.equal(somaCausasPendentes, rel1.falhas_pendentes, 'Soma de por_categoria deve ser EXATAMENTE igual a falhas_pendentes');
  assert.equal(rel1.por_categoria[rec.CAUSAS.NAO_APLICAVEL_SETOR], undefined, 'NOT_APPLICABLE nunca pode entrar nas causas dos pendentes');
  assert.equal(rel1.por_categoria[rec.CAUSAS.FORMULA_INCORRETA], undefined, 'Base negativa não deve gerar falso FORMULA_INCORRETA');

  // Soma de empresas fecha 100%
  assert.equal(rel1.completos + rel1.parciais + rel1.sem_dados, rel1.total_analisados);

  // Segunda execução com screeners sintéticos registra delta positivo de cobertura
  const mockScrBR = Object.keys(cvmReal.tickers).slice(0, 60).map((tk) => ({
    ticker: tk, preco_referencia: 25, roe: 18, roic: 14, pl: 12, pvp: 2.1, dividend_yield: 5.2, div_liq_ebitda: 1.1,
  }));
  const rel2 = await rec.executarVarreduraEmLotes({
    cvm: cvmReal,
    sec: secReal,
    screenerBR: mockScrBR,
    batchSize: 250,
    recuperar: true,
    persistir: true,
    storage,
  });

  assert.ok(rel2.completos > rel1.completos, 'Com screeners ativos, ativos completos devem subir');
  assert.ok(rel2.taxa_cobertura_pct > rel1.taxa_cobertura_pct, 'Cobertura real deve subir com screeners ativos');
  assert.ok(rel2.evolucao_cobertura && rel2.evolucao_cobertura.delta_pct > 0, 'Deve registrar delta positivo de evolução da cobertura');
});

test('6. Atualização automática silenciosa respeita TTL de 24h (dispara se vazio ou vencido, pula se recente)', async () => {
  const storage = createMockStorage();
  // Store vazio -> precisa atualizar
  assert.equal(rec.precisaAtualizacaoAutomatica({ storage, agoraMs: Date.now() }), true);

  // Após persistir uma execução -> recente, não precisa atualizar
  await rec.executarVarreduraEmLotes({
    cvm: cvmReal,
    sec: secReal,
    batchSize: 300,
    recuperar: true,
    persistir: true,
    storage,
  });
  const agora = Date.now();
  assert.equal(rec.precisaAtualizacaoAutomatica({ storage, agoraMs: agora + 3600_000 }), false);
  assert.equal(rec.agendarAtualizacaoSilenciosa({ storage }), false, 'Não deve agendar se atualizado há menos de 24h');

  // Após 24h -> precisa atualizar novamente
  assert.equal(rec.precisaAtualizacaoAutomatica({ storage, agoraMs: agora + rec.AUTO_REFRESH_TTL_MS + 1000 }), true);
});
