const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function carregarEmSandbox(rel, extraGlobals = {}) {
  const ctx = {
    window: {},
    globalThis: {},
    console,
    Math,
    Date,
    Number,
    String,
    Array,
    Object,
    Map,
    Set,
    RegExp,
    JSON,
    Promise,
    setTimeout,
    clearTimeout,
    ...extraGlobals,
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(read(rel), ctx, { filename: rel });
  return ctx;
}

test('v1520: registro dos 3 motores centrais em index.html, service-worker e release.config.json', () => {
  const cfg = JSON.parse(read('release.config.json'));
  assert.ok(cfg.version >= 1521);
  const html = read('src/index.html');
  const sw = read('src/service-worker.js');
  for (const mod of [
    'src/shared/conselho-catalogo-v1520.js',
    'src/shared/macro-context-engine-v1520.js',
    'src/shared/risk-evidence-hub-v1520.js',
  ]) {
    assert.ok(html.includes(mod), `${mod} ausente em src/index.html`);
    assert.ok(sw.includes(mod), `${mod} ausente em src/service-worker.js`);
  }
});

test('v1520: limpeza de abas/rótulos (Mais sem Diário/Checklist, Teses & Quant, Screener->Rankings) preservando Opções e Mercado', () => {
  const layers = read('src/domains/layers/02-carteira-e-terminal.js');
  assert.doesNotMatch(layers, /\[\s*"stats",\s*"Diário"/);
  assert.doesNotMatch(layers, /\["regras",\s*"Checklist"/);
  assert.match(layers, /"mercado",\s*"Mercado"/);

  const an = read('src/analysis/analises.js');
  assert.match(an, /bt\('teses','Teses & Quant'/);
  assert.match(an, /bt\('opcoes','Opções'/);
  assert.doesNotMatch(an, /Carregando dados de Rankings, Radar e Screener/);

  const rel = read('src/analysis/screeners-relatorio.js');
  assert.match(rel, /kicker='ANÁLISES\s+\/\s+RANKINGS'/);

  const plus = read('src/analysis/analises-plus.js');
  assert.match(plus, /Perfis por gestor/);
  assert.doesNotMatch(plus, /Screeners por gestor/);
});

test('v1520: DiarioConselhoCatalogo fornece os 8 especialistas canônicos e focos', () => {
  const cat = require('../src/shared/conselho-catalogo-v1520.js');
  assert.equal(cat.LISTA.length, 8);
  for (const id of ['graham', 'helmer', 'livermore', 'munger', 'markowitz', 'schwartz', 'dalio', 'dow']) {
    assert.ok(cat.MAPA[id], `Falta especialista ${id}`);
    assert.ok(cat.FOCOS[id], `Falta foco ${id}`);
  }
});

test('v1520: DiarioMacroContext, DiarioRiskHub e DiarioConfluenciaMaster calculam cobertura e regime sem inventar dados', () => {
  const macroEngine = require('../src/shared/macro-context-engine-v1520.js');
  const hub = require('../src/shared/risk-evidence-hub-v1520.js');

  const snapVazio = macroEngine.snapshot({});
  assert.equal(snapVazio.coberturaPct, 0);
  assert.equal(snapVazio.confianca, 'baixa');

  assert.equal(hub.RiskHub.LIMITES.ativo, 20);
  assert.equal(hub.RiskHub.LIMITES.setor, 35);
  assert.equal(hub.RiskHub.LIMITES.top3, 60);

  const av = {
    ticker: 'PETR4',
    nota: 3.4,
    graham: { veredito: 'Favorável', fatos: ['P/L 4,3x', 'ROE 30,3%'] },
    livermore: { veredito: 'Favorável', fatos: ['Acima MM200'] },
  };
  const conf = hub.ConfluenciaMaster.avaliar('PETR4', { av, macro: snapVazio });
  assert.equal(conf.ticker, 'PETR4');
  assert.ok(conf.scoreTotal >= 60);
  assert.ok(conf.coberturaPct >= 50);
  assert.ok(Array.isArray(conf.pilares) && conf.pilares.length >= 2);
});

test('v1520: limites de concentração unificados (20% ativo, 35% setor, 60% top3) em risco-carteira e gestao-rebalanceamento', () => {
  const rc = require('../src/portfolio/risco-carteira.js');
  assert.equal(rc.LIMITES.ativo, 20);
  assert.equal(rc.LIMITES.setor, 35);
  assert.equal(rc.LIMITES.top3, 60);

  const gr = read('src/portfolio/gestao-rebalanceamento-v694.js');
  assert.match(gr, /function limitesRisco\(\)/);
  assert.match(gr, /DiarioRiskHub\?\.LIMITES/);
});

test('v1520: Quant Lab executa na abertura da barra seguinte (sem look-ahead), soma spreadBps e calcula OOS 30%', () => {
  const ctx = carregarEmSandbox('src/shared/quant-lab-v1363.js');
  const ql = ctx.DiarioQuantLab;
  assert.ok(ql && typeof ql.rodarBacktest === 'function');

  // Série sintética com tendência e oscilação para disparar cruzamento MM9 x MM21
  const candles = [];
  for (let i = 0; i < 90; i++) {
    const base = i < 30 ? 20 - i * 0.15 : i < 65 ? 15.5 + (i - 30) * 0.35 : 27.75 - (i - 65) * 0.15;
    const o = Number((base - 0.1).toFixed(2));
    const c = Number((base + 0.15).toFixed(2));
    candles.push({
      d: `2025-01-${String((i % 28) + 1).padStart(2, '0')}`,
      o,
      h: Number((Math.max(o, c) + 0.3).toFixed(2)),
      l: Number((Math.min(o, c) - 0.3).toFixed(2)),
      c,
    });
  }

  const res = ql.rodarBacktest(candles, { estrategia: 'cruzamento_mm', capital: 20000 });
  assert.ok(res, 'Backtest deve retornar resultado');
  assert.equal(res.execucao, 'abertura_barra_seguinte');
  assert.equal(res.custoTotalBps, 20); // 5 taxa + 5 slippage + 10 spread
  assert.ok(res.oos && res.oos.proporcaoPct === 30, 'Deve retornar bloco OOS de 30%');
  assert.ok(res.nTrades >= 1, 'Deve gerar ao menos 1 trade');
  // Verifica que o preço de entrada corresponde à abertura da barra de entrada
  const t0 = res.trades[0];
  assert.equal(t0.precoIn, candles[t0.idxEntrada].o);
});

test('v1520: Áurea Investigação reconhece lista direta de tickers BR e EUA sem falsos positivos em consultas genéricas', () => {
  const ctx = carregarEmSandbox('src/shared/aurea-investigacao-v1407.js');
  const inv = ctx.DiarioAureaInvestigacao;

  const cmdB3 = inv.interpretarComandoInvestigacao('PETR4, VALE3, ITUB4');
  assert.equal(cmdB3.acao, 'filtrar');
  const fB3 = cmdB3.filtros.find((f) => f.id === 'tickers');
  assert.ok(fB3, 'Deve detectar filtro tickers para PETR4, VALE3, ITUB4');
  assert.deepEqual([...fB3.valor], ['PETR4', 'VALE3', 'ITUB4']);

  const cmdMisto = inv.interpretarComandoInvestigacao('analisar WEGE3 e AAPL');
  const fMisto = cmdMisto.filtros.find((f) => f.id === 'tickers');
  assert.ok(fMisto, 'Deve detectar WEGE3 e AAPL');
  assert.deepEqual([...fMisto.valor], ['WEGE3', 'AAPL']);

  const cmdGenerico = inv.interpretarComandoInvestigacao('empresas brasileiras com ROE acima de 15 e baixa dívida');
  const fGen = cmdGenerico.filtros.find((f) => f.id === 'tickers');
  assert.equal(fGen, undefined, 'Consulta genérica não deve disparar filtro de tickers');
});

test('v1520: Conselho Debate injeta Regime Macro, Confluência, anti-ancoragem e trava de evidência', () => {
  const macroEngine = require('../src/shared/macro-context-engine-v1520.js');
  const hub = require('../src/shared/risk-evidence-hub-v1520.js');
  const ctx = carregarEmSandbox('src/shared/conselho-debate-v1363.js', {
    DiarioMacroContext: macroEngine,
    DiarioConfluenciaMaster: hub.ConfluenciaMaster,
    DiarioRiskHub: hub.RiskHub,
  });
  const prompt = ctx.DiarioConselhoDebate.montarPromptDebate('PETR4', {
    ticker: 'PETR4',
    empresa: 'Petrobras',
    preco: 40,
    nota: 3.4,
    graham: { veredito: 'Favorável', fatos: ['P/L 4,3x'] },
    livermore: { veredito: 'Neutro', fatos: ['RSI 52'] },
  });
  assert.match(prompt, /REGRAS ANTI-ANCORAGEM/);
  assert.match(prompt, /REGIME MACRO, CONFLUÊNCIA & COBERTURA DE EVIDÊNCIAS/);
  assert.match(prompt, /Limites unificados de risco: ativo ≤ 20% · setor ≤ 35%/);
});

test('v1520: analises-plus separa upside de margemSeguranca e exibe cardConfluenciaMacroV1520 na Visão geral', () => {
  const src = read('src/analysis/analises-plus.js');
  assert.match(src, /const upside=r\.justo&&r\.preco>0\?\(r\.justo\/r\.preco-1\)\*100:null/);
  assert.match(src, /const margemSeguranca=r\.justo>0&&r\.preco>0\?\(\(r\.justo-r\.preco\)\/r\.justo\)\*100:null/);
  assert.match(src, /function cardConfluenciaMacroV1520\(r\)/);
  assert.match(src, /painelAmplya\(r\)\+cardRankingsAtivoV1519\(r,'br'\)\+cardConfluenciaMacroV1520\(r\)/);
});

test('v1521: Quant Lab UI possui aba Backtest OOS com abertura t+1 e 20 bps', () => {
  const src = read('src/shared/quant-lab-v1363.js');
  assert.match(src, /\['backtest', '🔁 Backtest OOS'\]/);
  assert.match(src, /Validação Out-Of-Sample \(30% finais/);
  assert.match(src, /Abertura t\+1/);
});

test('v1521: DiarioRiskHub integra orçamento diário/semanal/mensal (bloqueio e camadas >= 80%)', () => {
  const hub = require('../src/shared/risk-evidence-hub-v1520.js');
  const stBloq = hub.RiskHub.estadoTotal({
    orcamento: { fator: 0, bloqueado: true, motivo: 'Limite diário atingido', camadas: [{ nome: 'Dia', lim: 500, usoPct: 100 }] },
  });
  assert.equal(stBloq.status, 'bloqueado');
  assert.equal(stBloq.fatorMao, 0);
  assert.ok(stBloq.alertas.some((a) => a.includes('Orçamento')));
});

test('v1521: Envelope de Evidências carimbado em avaliarAtivo, PDF e painel Arquitetura Unificada em Teses & Quant', () => {
  const plus = read('src/analysis/analises-plus.js');
  assert.match(plus, /DiarioEvidenciaEnvelope\?\.criar/);
  assert.match(plus, /ap-arq-v1521/);
  assert.match(plus, /Catálogo unificado:/);
  assert.match(plus, /Eficácia \(Previsto × Realizado\):/);
  assert.doesNotMatch(plus, /Snapshot do Screener indisponível/);
  assert.doesNotMatch(plus, /Vem do cadastro do Screener/);

  const rel = read('src/analysis/screeners-relatorio.js');
  assert.match(rel, /Cobertura parcial: leitura nao conclusiva/);

  const an = read('src/analysis/analises.js');
  assert.doesNotMatch(an, /Entre na sua conta para consultar os Screeners/);
});

test('v1522: DiarioEvidenciaEnvelope calcula coberturaPct e confianca corretamente a partir de camposPresentes/camposEsperados', () => {
  const vm = require('node:vm');
  const win = { localStorage: { getItem: () => null, setItem: () => {} } };
  win.window = win; win.self = win; win.globalThis = win;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'src/shared/risk-evidence-hub-v1520.js'), 'utf8'), win);
  const env8 = win.DiarioEvidenciaEnvelope.criar({ fonte: 'Rankings / CVM', camposPresentes: 8, camposEsperados: 8 });
  const env5 = win.DiarioEvidenciaEnvelope.criar({ fonte: 'Rankings / CVM', camposPresentes: 5, camposEsperados: 8 });
  const env2 = win.DiarioEvidenciaEnvelope.criar({ fonte: 'Rankings / CVM', camposPresentes: 2, camposEsperados: 8 });
  const env0 = win.DiarioEvidenciaEnvelope.criar({ fonte: 'Rankings / CVM', camposPresentes: 0, camposEsperados: 8 });
  assert.equal(env8.coberturaPct, 100);
  assert.equal(env8.confianca, 'alta');
  assert.equal(env5.coberturaPct, 63);
  assert.equal(env5.confianca, 'media');
  assert.equal(env2.coberturaPct, 25);
  assert.equal(env2.confianca, 'baixa');
  assert.equal(env0.coberturaPct, 0);
  assert.equal(env0.confianca, 'baixa');
});

test('v1523: card Confluência & Macro e Arquitetura Unificada permitem quebra de linha em chips no mobile 390px', () => {
  const plus = fs.readFileSync(path.join(ROOT, 'src/analysis/analises-plus.js'), 'utf8');
  assert.match(plus, /\.ap-conf-v1520\s+\.ap-chip[^{]*\{[^}]*white-space:normal/);
  assert.match(plus, /style="white-space:normal;max-width:100%;word-break:break-word/);
});
