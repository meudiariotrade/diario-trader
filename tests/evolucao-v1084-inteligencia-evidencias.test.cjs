const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const memStore = new Map();
global.localStorage = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => { memStore.set(k, String(v)); },
  removeItem: (k) => { memStore.delete(k); },
  clear: () => { memStore.clear(); },
};

const ev = require('../src/analysis/evidencias-engine.js');
const qualidadeMod = import('../cloudflare/diario-screeners/aurea-qualidade-v1048.mjs');

function genSeries(n, fn) {
  const t0 = Date.UTC(2024, 0, 2) / 1000;
  const out = [];
  for (let i = 0; i < n; i++) {
    const p = fn(i);
    const o = p.o ?? p.c * 0.996;
    const h = p.h ?? Math.max(o, p.c) * 1.012;
    const l = p.l ?? Math.min(o, p.c) * 0.988;
    out.push([t0 + i * 86400, o, h, l, p.c, p.v ?? 1500000]);
  }
  return out;
}

test('v1084: análise técnica orientada por evidências (BR alta, EUA baixa, Cripto lateral e histórico limitado)', () => {
  localStorage.clear();
  // 1. Ação BR em tendência de alta com pico de volume no final
  const brUp = genSeries(260, (i) => ({
    c: 30 + i * 0.09 + Math.sin(i / 7) * 1.1,
    v: i === 259 ? 5200000 : 1200000 + (i % 5) * 100000,
  }));
  const repBR = ev.analyzeTechnicalAsset(brUp, { ticker: 'PETR4', market: 'BR', tf: '1d', dir: 1 });
  assert.equal(repBR.valido, true);
  assert.ok(repBR.volume.rvol20 >= 2.5);
  assert.ok(repBR.volume.percentilHistorico >= 95);
  assert.ok(repBR.volume.recordeUltimasBarras >= 200);
  assert.ok(repBR.elastico && Number.isFinite(repBR.elastico.percentilAfastamento));
  assert.ok(Array.isArray(repBR.estruturas) && repBR.estruturas.length >= 1);
  assert.match(ev.buildEvidenceBrief(repBR), /EVIDÊNCIAS QUANTITATIVAS \(PETR4 · BR · 1d/);
  assert.ok(ev.getAssetMemory('PETR4', 'BR', '1d'), 'Memória estatística individual deve ser salva');

  // 2. Ação EUA em tendência de baixa com RSI sobrevendido (estudo histórico com cooldown e baseline)
  const usDown = genSeries(260, (i) => ({
    c: Math.max(20, 150 - i * 0.35 + Math.sin(i / 5) * 6),
    v: 4000000,
  }));
  const repUS = ev.analyzeTechnicalAsset(usDown, { ticker: 'NVDA', market: 'US', tf: '1d', dir: -1 });
  assert.equal(repUS.valido, true);
  assert.ok(repUS.rsi && Number.isFinite(repUS.rsi.percentilHistorico));

  // 3. Cripto lateral
  const btcFlat = genSeries(220, (i) => ({ c: 90000 + Math.sin(i / 4) * 1200, v: 9000 }));
  const repBTC = ev.analyzeTechnicalAsset(btcFlat, { ticker: 'BTCUSDT', market: 'CRYPTO', tf: '1d', dir: 1 });
  assert.equal(repBTC.valido, true);
  assert.ok(repBTC.fiboBoll && repBTC.fiboBoll.bollinger);

  // 4. Histórico limitado não inventa estatísticas
  const curto = genSeries(20, (i) => ({ c: 10 + i * 0.1, v: 500000 }));
  const repCurto = ev.analyzeTechnicalAsset(curto, { ticker: 'NOVO3', market: 'BR', tf: '1d' });
  assert.equal(repCurto.valido, false);
});

test('v1084: estudo histórico de eventos aplica cooldown, zero look-ahead e compara com baseline', () => {
  const s = genSeries(300, (i) => ({ c: 50 + Math.sin(i / 8) * 5 + i * 0.03, v: 1000000 }));
  const est = ev.studyHistoricalEvents(s, (arr, i) => arr[i].c < arr[i - 1].c * 0.99, { horizons: [5, 20], minGapBars: 10 });
  assert.ok(est.ocorrencias >= 5);
  assert.ok(est.qualidade && typeof est.qualidade.aviso === 'string');
  assert.ok(est.horizontes[20] && Number.isFinite(est.horizontes[20].retornoMedianoPct));
  assert.ok(Number.isFinite(est.horizontes[20].baselineMedioPct));
  assert.ok(Number.isFinite(est.horizontes[20].vantagemVsNormalPct));
});

test('v1084: especialistas Fundamentalista, Munger Stress Test, FIIs, ETFs, Carteira, Macro e Anti-Tilt', () => {
  const fund = ev.analyzeFundamentalEvidence(
    { ticker: 'WEGE3', setor: 'Bens Industriais', preco: 40, justo: 50, pl: 24, pvp: 6.2, dy: 1.8, roe: 25, dl_ebitda: 0.3 },
    [{ pl: 30, pvp: 7, roe: 18, dl_ebitda: 1.5 }, { pl: 28, pvp: 5, roe: 16, dl_ebitda: 2.0 }, { pl: 32, pvp: 6, roe: 19, dl_ebitda: 1.2 }],
    [{ pl: 31 }, { pl: 29 }, { pl: 34 }]
  );
  assert.ok(fund.valuation.pl.vsSetorPct < 0);
  assert.ok(fund.valuation.pl.vsHistoricoPct < 0);
  assert.equal(fund.stressTest.cenarios.length, 3);
  assert.equal(fund.stressTest.condicoesInvalidacao.length, 3);

  const fii = ev.analyzeFiiEvidence({ ticker: 'HGLG11', tipo: 'Tijolo', p_vp: 0.95, dy: 9.2, vacancia: 6.5 }, [{ p_vp: 1.02 }, { p_vp: 0.98 }, { p_vp: 1.0 }]);
  assert.equal(fii.alertaArmadilha, false);

  const etf = ev.analyzeEtfEvidence({ ticker: 'IVVB11', taxaAdm: 0.23, trackingDiff: -0.15, liquidez: 45e6, moeda: 'BRL', exposicao: 'S&P 500' });
  assert.equal(etf.ticker, 'IVVB11');

  const stressCart = ev.stressTestPortfolio([
    { ticker: 'PETR4', classe: 'acao_b3', valor: 50000 },
    { ticker: 'HGLG11', classe: 'fii', valor: 30000 },
    { ticker: 'IVVB11', classe: 'etf_us', valor: 20000 },
  ]);
  assert.equal(stressCart.total, 100000);
  assert.equal(stressCart.concentracaoTop1Pct, 50);
  assert.equal(stressCart.cenarios.length, 5);

  const macro = ev.analyzeMacroSurprise({ titulo: 'IPCA', pais: 'BR', realizado: 0.52, consenso: 0.44, anterior: 0.38 });
  assert.equal(macro.direcaoSurpresa, 'acima_consenso');
  assert.equal(macro.surpresa, 0.08);

  const op = ev.analyzeOperationalEvidence([
    { pl: 400, foraPlano: false }, { pl: 350, foraPlano: false },
    { pl: -600, foraPlano: true }, { pl: -250, semStop: true },
  ]);
  assert.equal(op.dentroDoPlano.saldo, 750);
  assert.equal(op.foraDoPlano.saldo, -850);
});

test('v1084: Validador automático de respostas detecta adjetivos genéricos, promessas categóricas e vazamento de provedores', async () => {
  const { validarRespostaIAV1084, REGRA_UNIVERSAL_EVIDENCIAS_V1084 } = await qualidadeMod;
  assert.match(REGRA_UNIVERSAL_EVIDENCIAS_V1084, /Nenhum adjetivo relevante sem evidência/);

  const ruim = validarRespostaIAV1084(
    'O ativo teve volume elevado e parece uma empresa barata segundo dados do Yahoo Finance e Gemini. Vai subir com certeza absoluta.',
    'Preço 40,00'
  );
  assert.ok(ruim.alertas.length >= 3);
  assert.ok(ruim.scoreQualidade < 60);
  assert.doesNotMatch(ruim.textoValidado, /Yahoo Finance|Gemini/i);

  const bom = validarRespostaIAV1084(
    'PETR4 negocia a R$ 40,00 com volume 2,8x acima da média de 20 pregões (percentil 98 em 252 barras). Confirmação de alta acima de R$ 41,20 em fechamento; invalidação abaixo de R$ 38,50.',
    'PETR4 40,00 volume 2,8 20 98 252 41,20 38,50'
  );
  assert.equal(bom.ok, true);
  assert.ok(bom.scoreQualidade >= 90);
});

test('v1084: CLAUDE.md contém Regra Universal de Evidências e arquivos de integração atualizados', () => {
  const claude = fs.readFileSync('CLAUDE.md', 'utf8');
  const html = fs.readFileSync('src/index.html', 'utf8');
  const sw = fs.readFileSync('src/service-worker.js', 'utf8');
  assert.match(claude, /Nenhum adjetivo relevante sem evidência/);
  assert.match(html, /evidencias-engine\.js\?v=__APP_VERSION__/);
  assert.match(sw, /"evidencias-engine\.js"/);
});
