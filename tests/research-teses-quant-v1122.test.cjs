const test = require('node:test');
const { vivo } = require('./helpers/preco-vivo.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const memStore = new Map();
global.localStorage = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => { memStore.set(k, String(v)); },
  removeItem: (k) => { memStore.delete(k); },
  clear: () => { memStore.clear(); },
};

const teses = require('../src/analysis/research-teses-quant.js');

function makeSampleUniverse() {
  return [
    { ticker: 'ITUB4', empresa: 'Itau Unibanco', setor: 'Bancos', preco: 34.0, justo: 45.0, nota: 3.4, roe: 21.5, roic: 0, pl: 8.5, pvp: 1.8, dy: 6.8, div_liq_ebitda: 0, margem_liq: 20, liquidez: 420e6, mm200: 8.2, mom: 14.5, rsi: 54 },
    { ticker: 'BBAS3', empresa: 'Banco do Brasil', setor: 'Bancos', preco: 26.5, justo: 38.0, nota: 3.5, roe: 21.0, roic: 0, pl: 4.5, pvp: 0.9, dy: 9.2, div_liq_ebitda: 0, margem_liq: 18, liquidez: 380e6, mm200: 6.1, mom: 11.0, rsi: 52 },
    { ticker: 'BBDC4', empresa: 'Bradesco', setor: 'Bancos', preco: 14.2, justo: 19.0, nota: 2.9, roe: 13.5, roic: 0, pl: 8.1, pvp: 0.9, dy: 6.5, div_liq_ebitda: 0, margem_liq: 14, liquidez: 310e6, mm200: 3.0, mom: 6.0, rsi: 48 },
    { ticker: 'SANB11', empresa: 'Santander', setor: 'Bancos', preco: 29.0, justo: 36.0, nota: 3.0, roe: 15.2, roic: 0, pl: 9.2, pvp: 1.2, dy: 6.1, div_liq_ebitda: 0, margem_liq: 15, liquidez: 120e6, mm200: 2.4, mom: 5.5, rsi: 50 },
    { ticker: 'PETR4', empresa: 'Petrobras', setor: 'Petroleo e Gas', preco: 38.0, justo: 52.0, nota: 3.6, roe: 24.0, roic: 18.5, pl: 4.8, pvp: 1.2, dy: 14.5, div_liq_ebitda: 0.9, margem_liq: 21, liquidez: 1100e6, mm200: 9.5, mom: 16.0, rsi: 58 },
    { ticker: 'PRIO3', empresa: 'PRIO', setor: 'Petroleo e Gas', preco: 44.0, justo: 62.0, nota: 3.3, roe: 26.0, roic: 19.0, pl: 7.5, pvp: 2.1, dy: 1.5, div_liq_ebitda: 1.1, margem_liq: 32, liquidez: 290e6, mm200: 7.4, mom: 12.0, rsi: 55 },
    { ticker: 'WEGE3', empresa: 'WEG', setor: 'Bens Industriais', preco: 48.0, justo: 60.0, nota: 3.5, roe: 29.5, roic: 27.0, pl: 29.0, pvp: 9.2, dy: 1.6, div_liq_ebitda: -0.3, margem_liq: 17.5, liquidez: 250e6, mm200: 11.2, mom: 18.0, rsi: 60 },
    { ticker: 'EMBR3', empresa: 'Embraer', setor: 'Bens Industriais', preco: 52.0, justo: 64.0, nota: 3.1, roe: 18.0, roic: 14.5, pl: 18.0, pvp: 3.1, dy: 0.5, div_liq_ebitda: 1.2, margem_liq: 9.5, liquidez: 180e6, mm200: 14.0, mom: 24.0, rsi: 63 },
    { ticker: 'VALE3', empresa: 'Vale', setor: 'Mineracao', preco: 60.0, justo: 82.0, nota: 3.4, roe: 20.5, roic: 17.5, pl: 5.8, pvp: 1.3, dy: 8.8, div_liq_ebitda: 0.8, margem_liq: 22, liquidez: 950e6, mm200: 4.5, mom: 9.0, rsi: 51 },
    { ticker: 'EGIE3', empresa: 'Engie Brasil', setor: 'Energia', preco: 41.0, justo: 52.0, nota: 3.2, roe: 22.0, roic: 14.2, pl: 11.0, pvp: 2.9, dy: 6.4, div_liq_ebitda: 2.2, margem_liq: 24, liquidez: 90e6, mm200: 3.8, mom: 7.5, rsi: 49 },
    { ticker: 'TAEE11', empresa: 'Taesa', setor: 'Energia', preco: 35.0, justo: 44.0, nota: 3.1, roe: 18.5, roic: 12.8, pl: 9.8, pvp: 1.7, dy: 8.5, div_liq_ebitda: 3.4, margem_liq: 42, liquidez: 75e6, mm200: 2.5, mom: 6.2, rsi: 47 },
    { ticker: 'SBSP3', empresa: 'Sabesp', setor: 'Saneamento', preco: 88.0, justo: 110.0, nota: 3.3, roe: 16.5, roic: 12.5, pl: 12.5, pvp: 1.8, dy: 3.1, div_liq_ebitda: 1.9, margem_liq: 19, liquidez: 210e6, mm200: 10.5, mom: 19.0, rsi: 61 },
    { ticker: 'RENT3', empresa: 'Localiza', setor: 'Locacao', preco: 42.0, justo: 58.0, nota: 3.0, roe: 15.0, roic: 11.2, pl: 13.0, pvp: 1.8, dy: 3.5, div_liq_ebitda: 2.5, margem_liq: 12, liquidez: 240e6, mm200: 5.2, mom: 8.5, rsi: 53 },
    { ticker: 'RADL3', empresa: 'Raia Drogasil', setor: 'Saude', preco: 25.0, justo: 32.0, nota: 3.0, roe: 19.0, roic: 15.0, pl: 28.0, pvp: 5.4, dy: 1.1, div_liq_ebitda: 1.1, margem_liq: 4.2, liquidez: 140e6, mm200: 3.1, mom: 5.2, rsi: 46 },
    { ticker: 'B3SA3', empresa: 'B3', setor: 'Servicos Financeiros', preco: 12.0, justo: 16.5, nota: 3.2, roe: 21.0, roic: 17.0, pl: 13.5, pvp: 2.8, dy: 4.5, div_liq_ebitda: 0.4, margem_liq: 44, liquidez: 360e6, mm200: 4.1, mom: 7.0, rsi: 50 },
    { ticker: 'MGLU3', empresa: 'Magazine Luiza', setor: 'Varejo', preco: 9.0, justo: 9.5, nota: 1.6, roe: 2.0, roic: 3.0, pl: 45.0, pvp: 1.1, dy: 0, div_liq_ebitda: 3.8, margem_liq: 0.5, liquidez: 190e6, mm200: -18.5, mom: -24.0, rsi: 34 },
    { ticker: 'LREN3', empresa: 'Lojas Renner', setor: 'Varejo', preco: 15.5, justo: 17.0, nota: 2.5, roe: 12.0, roic: 10.5, pl: 14.0, pvp: 1.4, dy: 3.8, div_liq_ebitda: 0.5, margem_liq: 8.0, liquidez: 210e6, mm200: -9.5, mom: -12.0, rsi: 39 },
  ];
}

// v1287: universo com candles de pullback e preço atual no gatilho (máxima do último candle da correção)
function universoNoGatilho() {
  const { seriePullback } = require('./helpers/pullback-serie.cjs');
  const candles = {};
  const rows = makeSampleUniverse().map((r) => {
    const cs = seriePullback(r.preco);
    candles[r.ticker] = cs;
    const s = teses.detectarPullbackCompra(cs);
    return s.ok ? { ...r, preco: s.gatilho } : r;
  });
  return { rows, candles };
}

test('v1122: normNota100 corrige escala 0-4 do screener e gera teses fundamentalistas automaticamente', () => {
  localStorage.clear();
  const rows = makeSampleUniverse();
  const r = teses.syncFromFundamentalRows(rows, { market: 'BR' });
  assert.ok(r.criadas >= 8, 'Com escala 0-4 normalizada, deve gerar teses fundamentalistas de qualidade');
});

test('v1122: avaliarQuantAcao calcula Saude 0-5, Piotroski F-Score 0-9, Magic Formula e motivo numerico objetivo', () => {
  const rows = makeSampleUniverse();
  const weg = teses.avaliarQuantAcao(rows.find((x) => x.ticker === 'WEGE3'));
  assert.ok(weg.saude5 >= 3.5 && weg.saude5 <= 5, 'WEGE3 deve ter Saude >= 3.5');
  assert.ok(weg.fscore >= 5 && weg.fscore <= 9, 'WEGE3 deve ter F-Score alto');
  assert.ok(weg.magicScore >= 0 && weg.magicScore <= 100);
  assert.ok(weg.scoreMensal >= 50 && weg.scoreMensal <= 100);
  assert.match(weg.motivo, /Saúde \d/, 'Motivo deve citar metrica numerica');
  assert.doesNotMatch(weg.motivo, /incrível|fantástico|imperdível/i, 'Zero adjetivos vazios');
});

test('v1122: rebalancearCarteiraMensal monta Top 12 com limite <= 3 por setor e aplica histerese', () => {
  localStorage.clear();
  const rows = makeSampleUniverse();
  const c1 = teses.rebalancearCarteiraMensal(rows, { market: 'BR', topN: 12, maxSetor: 3 });
  assert.equal(c1.posicoes.length, 12, 'Deve montar 12 acoes com pesos iguais');

  const porSetor = new Map();
  for (const p of c1.posicoes) {
    porSetor.set(p.setor, (porSetor.get(p.setor) || 0) + 1);
  }
  for (const [setor, qtd] of porSetor.entries()) {
    assert.ok(qtd <= 3, `Setor ${setor} nao pode exceder 3 acoes (veio ${qtd})`);
  }

  // Simula valorizacao de PETR4 no mesmo mes e verifica atualizacao de retorno sem recriar entradas
  const rows2 = rows.map((r) => (r.ticker === 'PETR4' ? { ...r, preco: 41.8 } : r));
  const c2 = teses.rebalancearCarteiraMensal(rows2, { market: 'BR' });
  const petr = c2.posicoes.find((p) => p.ticker === 'PETR4');
  assert.ok(petr && petr.retornoPct >= 9.5, 'Retorno acumulado de PETR4 deve refletir variacao de preco');
});

test('v1122: syncSwingOportunidades captura entradas Swing Trade e alimenta Forward Test', () => {
  localStorage.clear();
  // v1287: entrada só por pullback confirmado (rompimento da máxima do último candle da correção)
  const { rows, candles } = universoNoGatilho();
  const sw = teses.syncSwingOportunidades(rows, { precoVivo: vivo(rows), market: 'BR', candles });
  assert.ok(sw.criadas >= 3, 'Deve capturar entradas Swing Trade validas');
  const fw = teses.calcularMetricasForward();
  assert.equal(fw.total, sw.criadas);
  assert.equal(fw.abertas, sw.criadas);
});

test('v1122: syncRadarOpcoes monta travas verticais 100% risco definido e zero venda descoberta', () => {
  localStorage.clear();
  const rows = makeSampleUniverse();
  const ops = teses.syncRadarOpcoes(rows, { precoVivo: vivo(rows), market: 'BR' });
  assert.ok(ops.length >= 4, 'Deve gerar travas de alta e baixa');
  for (const o of ops) {
    assert.ok(o.estrutura === 'Trava de Alta (Call)' || o.estrutura === 'Trava de Baixa (Put)');
    assert.ok(o.riscoMax > 0 && o.ganhoMax > 0 && o.payoff > 0, 'Risco e ganho devem ser definidos e positivos');
    assert.doesNotMatch(o.tese, /descobert/i, 'Nunca propor venda descoberta');
  }
});

test('v1122: syncMesaQuant + gerarRelatorioPeriodo (semanal e mensal) consolidam as 3 carteiras com transparencia', () => {
  localStorage.clear();
  const { rows, candles } = universoNoGatilho();
  const res = teses.syncMesaQuant(rows, { precoVivo: vivo(rows), market: 'BR', candles });
  assert.ok(res.mensal.posicoes.length === 12);
  assert.ok(res.swing.criadas >= 3);
  assert.ok(res.opcoes.length >= 4);

  const sem = teses.gerarRelatorioPeriodo('semanal');
  const men = teses.gerarRelatorioPeriodo('mensal');
  assert.match(sem.texto, /RELATÓRIO SEMANAL/);
  assert.match(men.texto, /RELATÓRIO MENSAL/);
  assert.match(sem.texto, /CARTEIRA MENSAL QUANT/);
  assert.match(sem.texto, /SWING TRADE & FORWARD TEST/);
  assert.match(sem.texto, /CARTEIRA DE OPÇÕES \(RISCO DEFINIDO/);
  assert.match(sem.texto, /Maiores quedas \(transparência\)/);
});

test('v1122: renderCentralTeses exibe novas abas sem emojis e sem inline onclick, e integracao esta presente', () => {
  localStorage.clear();
  teses.syncMesaQuant(makeSampleUniverse(), { precoVivo: vivo(makeSampleUniverse()), market: 'BR' });

  for (const sub of ['mensal', 'tec', 'opcoes', 'rel']) {
    localStorage.setItem('diario_rtq_subtab', JSON.stringify(sub));
    const html = teses.renderCentralTeses('');
    assert.match(html, /Carteira (BR|Mensal)/);
    assert.match(html, /Swing Trade/);
    assert.match(html, /Opções/);
    assert.match(html, /Relatórios/);
    assert.doesNotMatch(html, /onclick=/i, 'Zero inline onclick (CSP)');
    assert.doesNotMatch(html, /[\u{1F300}-\u{1FAFF}]/u, 'Zero emojis na UI');
  }

  const plus = fs.readFileSync('src/analysis/analises-plus.js', 'utf8');
  const css = fs.readFileSync('src/app-theme.css', 'utf8');
  assert.match(plus, /syncMesaQuant/);
  assert.match(css, /\.rtq-rel-pre/);
});

test('v1148: anti-duplicacao por raiz impede PETR4 e PETR3 juntas e limpa duplicadas antigas', () => {
  localStorage.clear();
  const base = makeSampleUniverse();
  // Adiciona PETR3 e ITUB3 com liquidez menor que PETR4 e ITUB4
  const comDuplicadas = [
    ...base,
    { ticker: 'PETR3', empresa: 'Petrobras ON', setor: 'Petroleo e Gas', preco: 41.0, justo: 52.0, nota: 3.6, roe: 24.0, roic: 18.5, pl: 5.0, pvp: 1.2, dy: 14.0, div_liq_ebitda: 0.9, margem_liq: 21, liquidez: 320e6, mm200: 9.0, mom: 15.0, rsi: 57 },
    { ticker: 'ITUB3', empresa: 'Itau ON', setor: 'Bancos', preco: 31.0, justo: 45.0, nota: 3.4, roe: 21.5, roic: 0, pl: 8.2, pvp: 1.7, dy: 6.9, div_liq_ebitda: 0, margem_liq: 20, liquidez: 90e6, mm200: 8.0, mom: 14.0, rsi: 54 },
  ];

  const c = teses.rebalancearCarteiraMensal(comDuplicadas, { market: 'BR' });
  const raizes = c.posicoes.map((p) => teses.raizCodigo(p.ticker));
  assert.equal(new Set(raizes).size, raizes.length, 'Nenhuma raiz de codigo pode se repetir (ex: PETR4 + PETR3)');
  assert.ok(c.posicoes.some((p) => p.ticker === 'PETR4'), 'Deve preferir PETR4 (mais liquida) sobre PETR3');
  assert.ok(!c.posicoes.some((p) => p.ticker === 'PETR3'), 'PETR3 nao deve entrar junto com PETR4');
  assert.ok(c.posicoes.every((p) => p.explicacao && p.explicacao.length > 25), 'Cada acao deve ter explicacao clara');
  assert.ok(c.bench && typeof c.bench.alphaIbov === 'number', 'Deve calcular benchmark IBOV/CDI');
});

test('v1148: syncRadarOpcoes puxa grade real do Profit (OPG.rows) com codigos e bid/ask reais', () => {
  localStorage.clear();
  const base = makeSampleUniverse();
  const futureVenc = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const opgRows = [
    {
      ativo: 'PETR4',
      spot: 38.0,
      updated_at: new Date().toISOString(),
      series: [
        { c: 'PETRA380', t: 'C', v: futureVenc, k: 38.0, b: 1.55, a: 1.65, ivp: 31.2 },
        { c: 'PETRA410', t: 'C', v: futureVenc, k: 41.0, b: 0.55, a: 0.62, ivp: 29.8 },
      ],
    },
  ];

  const ops = teses.syncRadarOpcoes(base, { precoVivo: vivo(base), market: 'BR', opgRows });
  const petr = ops.find((o) => o.ticker === 'PETR4');
  assert.ok(petr, 'Deve montar trava real para PETR4');
  assert.equal(petr.codCompra, 'PETRA380');
  assert.equal(petr.codVenda, 'PETRA410');
  assert.equal(petr.debito, 1.1, 'Debito real deve ser buy.a (1.65) - sell.b (0.55) = 1.10');
  assert.equal(petr.fonte, 'Profit ao vivo');
  assert.match(petr.explicacao, /Profit/);
});

test('v1148: renderCentralTeses separa visualmente as 3 carteiras, mostra explicacao, curva SVG e Exportar PDF', () => {
  localStorage.clear();
  const u = universoNoGatilho();
  teses.syncMesaQuant(u.rows, { precoVivo: vivo(u.rows), market: 'BR', candles: u.candles });

  localStorage.setItem('diario-teses-subtab-v1083', JSON.stringify('mensal'));
  const htmlMensal = teses.renderCentralTeses('');
  assert.match(htmlMensal, /CARTEIRA MENSAL/);
  assert.match(htmlMensal, /Por que foi escolhida:/);
  assert.match(htmlMensal, /Curva Comparativa \(Base 100\)/);
  assert.match(htmlMensal, /<svg /);

  const htmlSwing = teses.renderMesaTecnica('tec', ['BR']); // v1752: a mesa mora em Research › Técnico
  assert.match(htmlSwing, /SWING TRADE/);
  assert.match(htmlSwing, /Por que foi escolhida:/);

  const htmlOps = teses.renderMesaTecnica('opcoes', ['BR']);
  assert.match(htmlOps, /Puxar Grade do Profit/);
  assert.match(htmlOps, /Por que foi escolhida:/);

  localStorage.setItem('diario-teses-subtab-v1083', JSON.stringify('rel'));
  const htmlRel = teses.renderCentralTeses('');
  assert.match(htmlRel, /Exportar PDF/);
});

test('v1149: Carteira FIIs, ETFs All Weather e Acoes EUA (sem GOOG+GOOGL) montam e entram nos relatorios e UI', () => {
  localStorage.clear();
  const fiiRows = [
    { ticker: 'HGLG11', tipo: 'Tijolo', segmento: 'Logistica', cotacao: 158, p_vp: 0.96, dy: 8.6, spread_ntnb: 1.8, vacancia: 5.5, liquidez: 8e6, score: 88 },
    { ticker: 'XPLG11', tipo: 'Tijolo', segmento: 'Logistica', cotacao: 102, p_vp: 0.91, dy: 9.2, spread_ntnb: 2.4, vacancia: 4.1, liquidez: 6e6, score: 86 },
    { ticker: 'XPML11', tipo: 'Tijolo', segmento: 'Shoppings', cotacao: 108, p_vp: 0.95, dy: 9.8, spread_ntnb: 3.0, vacancia: 4.8, liquidez: 9e6, score: 87 },
    { ticker: 'KNCR11', tipo: 'Papel', segmento: 'CRI CDI', cotacao: 104, p_vp: 1.02, dy: 11.4, spread_ntnb: 4.6, vacancia: null, liquidez: 12e6, score: 90 },
    { ticker: 'MXRF11', tipo: 'Papel', segmento: 'CRI Hibrido', cotacao: 9.8, p_vp: 1.01, dy: 12.1, spread_ntnb: 5.3, vacancia: null, liquidez: 14e6, score: 84 },
    { ticker: 'BTLG11', tipo: 'Tijolo', segmento: 'Logistica', cotacao: 99, p_vp: 0.94, dy: 9.4, spread_ntnb: 2.6, vacancia: 3.0, liquidez: 7e6, score: 85 },
    { ticker: 'TRAP11', tipo: 'Papel', segmento: 'CRI High Yield', cotacao: 50, p_vp: 0.55, dy: 22.0, spread_ntnb: 15.0, vacancia: null, liquidez: 1e6, score: 95 },
  ];
  const usRows = [
    { ticker: 'MSFT', company_name: 'Microsoft', sector: 'Technology', preco_referencia: 420, pl: 32, pvp: 11, roe: 36, roic: 28, fcf_yield: 3.5, dividend_yield: 0.7, div_liq_ebitda: 0.1, margem_liquida: 35, score_quant_us: 88 },
    { ticker: 'GOOGL', company_name: 'Alphabet A', sector: 'Technology', preco_referencia: 175, pl: 21, pvp: 6.2, roe: 31, roic: 26, fcf_yield: 4.4, dividend_yield: 0.5, div_liq_ebitda: -0.5, margem_liquida: 27, liquidez_diaria_usd: 4e9, score_quant_us: 90 },
    { ticker: 'GOOG', company_name: 'Alphabet C', sector: 'Technology', preco_referencia: 176, pl: 21, pvp: 6.2, roe: 31, roic: 26, fcf_yield: 4.4, dividend_yield: 0.5, div_liq_ebitda: -0.5, margem_liquida: 27, liquidez_diaria_usd: 2e9, score_quant_us: 90 },
    { ticker: 'JPM', company_name: 'JPMorgan Chase', sector: 'Financials', preco_referencia: 210, pl: 12.5, pvp: 1.9, roe: 17, roic: 0, dividend_yield: 2.3, margem_liquida: 32, score_quant_us: 84 },
    { ticker: 'UNH', company_name: 'UnitedHealth', sector: 'Healthcare', preco_referencia: 560, pl: 20, pvp: 5.5, roe: 24, roic: 18, fcf_yield: 5.0, dividend_yield: 1.5, div_liq_ebitda: 1.6, margem_liquida: 6.5, score_quant_us: 82 },
  ];

  const res = teses.syncMesaQuant(makeSampleUniverse(), { precoVivo: vivo(makeSampleUniverse()), market: 'BR', fiis: fiiRows, ntnb: 6.8, us: usRows });
  assert.ok(res.fiis.posicoes.length === 5, 'Deve filtrar TRAP11 (P/VP < 0.62 e DY > 17%) e limitar Logistica a max 2');
  assert.ok(!res.fiis.posicoes.some((p) => p.ticker === 'TRAP11'));
  assert.ok(res.etfs.posicoes.reduce((s, p) => s + p.pesoPct, 0) === 100, 'Carteira ETFs deve somar 100%');
  assert.ok(res.us.posicoes.some((p) => p.ticker === 'GOOGL') && !res.us.posicoes.some((p) => p.ticker === 'GOOG'), 'Nao pode duplicar GOOGL e GOOG');

  const rel = teses.gerarRelatorioPeriodo('mensal');
  assert.match(rel.texto, /CARTEIRA AÇÕES EUA/);
  assert.match(rel.texto, /CARTEIRA FIIs B3/);
  assert.match(rel.texto, /CARTEIRA ETFs ALL WEATHER/);

  for (const sub of ['us', 'fiis', 'etfs']) {
    localStorage.setItem('diario-teses-subtab-v1083', JSON.stringify(sub));
    const html = teses.renderCentralTeses('');
    assert.match(html, /Por que foi escolhid/);
    assert.doesNotMatch(html, /onclick=/i);
  }
});

test('v1150: Visao Geral (6 mesas), Simulador de Aporte (qtd + renda FIIs), cruzamento Carteira Real e Historico', () => {
  localStorage.clear();
  // Simula carteira real do usuario com PETR4 ja comprada
  global.pfCalc = () => ({
    pos: [{ tk: 'PETR4', mk: 'BR', q: 100, custo: 3500, v: 3800 }],
    v: 3800,
  });

  const sim = teses.simularAporte(
    [
      { ticker: 'HGLG11', precoAtual: 150, dyMensal: 0.75 },
      { ticker: 'KNCR11', precoAtual: 100, dyMensal: 1.0 },
    ],
    10000,
    'igual'
  );
  assert.equal(sim.porTicker.get('HGLG11').qtd, 33);
  assert.equal(sim.porTicker.get('KNCR11').qtd, 50);
  assert.ok(sim.totalInvestido === 9950 && sim.sobra === 50);
  assert.ok(sim.rendaMensalTotal > 80, 'Deve estimar renda mensal total em R$');

  teses.syncMesaQuant(makeSampleUniverse(), { precoVivo: vivo(makeSampleUniverse()), market: 'BR' });

  localStorage.setItem('diario-teses-subtab-v1083', JSON.stringify('geral'));
  const htmlGeral = teses.renderCentralTeses('');
  assert.match(htmlGeral, /Visão Geral/);
  assert.match(htmlGeral, /5 carteiras/); // v1297: + Renda Fixa (reserva)
  assert.match(htmlGeral, /Abrir mesa/);

  localStorage.setItem('diario-teses-subtab-v1083', JSON.stringify('mensal'));
  const htmlMensal = teses.renderCentralTeses('');
  assert.match(htmlMensal, /Capital inicial/); // v1480: o capital vem do Patrimônio da mesa (Visão Geral)
  assert.doesNotMatch(htmlMensal, /Simular aporte/);
  assert.match(htmlMensal, /Na sua carteira/);
  assert.match(htmlMensal, /Histórico de trocas da Carteira Mensal/);

  delete global.pfCalc;
});

test('v1151: Bom Dia Mercado (WhatsApp Broadcast) e Estudio de Publicacao (PNG 1080x1350 · zero Supabase)', () => {
  localStorage.clear();
  const mockDados = {
    macro: {
      grupos: [
        {
          g: 'Bolsas',
          itens: [
            { s: '^KS11', n: 'Kospi', p: 2800, v: 6.21 },
            { s: '^N225', n: 'Nikkei', p: 60120, v: 2.32 },
            { s: '^HSI', n: 'Hang Seng', p: 20400, v: 0.92 },
            { s: '^GSPC', n: 'S&P 500', p: 6050, v: 0.85 },
            { s: 'BRL=X', n: 'Dólar', p: 5.72, v: -0.65 },
          ],
        },
      ],
      agenda: [{ p: 'BR', t: 'Relatório Focus (BCB)', em: new Date(2026, 11, 7, 8, 0).toISOString() }],
    },
    noticias: {
      itens: [
        { t: 'Mercado monitora plano fiscal e expectativas do Focus', fonte: 'Cloudflare' },
        { t: 'Payroll dos EUA na sexta antecede decisão do Fed', fonte: 'Cloudflare' },
      ],
    },
  };

  // v1314: dia útil fixo (no sábado/domingo o texto vira a edição de fim de semana)
  const bd = teses.gerarBomDiaMercado(mockDados, new Date(2026, 11, 7, 8, 0));
  assert.match(bd.textoWhatsapp, /\*Bolsas da Ásia fecham com fortes ganhos/);
  assert.match(bd.textoWhatsapp, /Kospi \(Seul\), que avançou 6,21%|Kospi \(Seul\) subiu 6,21%/);
  assert.match(bd.textoWhatsapp, /Nikkei \(Japão\) subiu 2,32%/);
  assert.match(bd.textoWhatsapp, /\*Vai rolar hoje: Brasil, Agenda e Destaques\*/);
  assert.match(bd.textoWhatsapp, /Relatório Focus \(BCB\)/);

  const html = teses.renderEstudioJornal('bomdia');
  assert.match(html, /BOM DIA MERCADO/);
  assert.match(html, /Copiar p\/ WhatsApp/);
  assert.match(html, /Baixar Card PNG \(1080×1350\)|Card PNG \(1080×1350\)/);
  assert.doesNotMatch(html, /onclick=/i);
});

test('v1152: Fase 2 — Fechamento do Pregao (18h30), Thread X (<=280 chars) e Carrossel (5 PNGs)', () => {
  localStorage.clear();
  const sample = makeSampleUniverse().map((r, i) => ({ ...r, d1: i % 2 === 0 ? 3.5 - i * 0.2 : -2.4 + i * 0.1 }));
  teses.syncMesaQuant(sample, { precoVivo: vivo(sample), market: 'BR' });

  const fc = teses.gerarFechamentoPregao(sample, {
    macro: {
      grupos: [{ g: 'Bolsas', itens: [{ s: '^BVSP', n: 'Ibovespa', p: 131500, v: 1.42 }, { s: 'BRL=X', n: 'Dólar', p: 5.68, v: -0.9 }] }],
    },
  });
  assert.match(fc.textoWhatsapp, /Ibovespa fecha em forte alta/);
  assert.match(fc.textoWhatsapp, /Maiores altas:/);
  assert.match(fc.textoWhatsapp, /Maiores quedas:/);

  for (const modo of ['bomdia', 'fechamento', 'semanal', 'mensal']) {
    const th = teses.formatarThreadX(modo);
    const tweets = th.split('\n\n');
    assert.ok(tweets.length >= 3, `Thread ${modo} deve ter >= 3 posts`);
    for (const tw of tweets) {
      assert.ok(tw.length <= 280, `Tweet excedeu 280 chars em ${modo}: ${tw.length}`);
    }
  }

  const htmlFc = teses.renderEstudioJornal('fechamento');
  assert.match(htmlFc, /FECHAMENTO DO PREGÃO/);
  assert.match(htmlFc, /Copiar Thread X/);

  localStorage.setItem('diario-teses-subtab-v1083', JSON.stringify('rel'));
  localStorage.setItem('diario-relatorios-teses-v1122', JSON.stringify('semanal'));
  const htmlSem = teses.renderCentralTeses('');
  assert.match(htmlSem, /Carrossel \(5 PNGs\)/);
  assert.match(htmlSem, /Copiar Thread X/);
});

test('v1153: Fase 3 — Marca/@ personalizavel, seletor Stories 9:16 e Asia completa no Cloudflare (zero Supabase)', () => {
  localStorage.clear();
  localStorage.setItem('diario-pub-config-v1153', JSON.stringify({ marca: 'Mesa Alpha', arroba: 'mesaalpha', formato: 'stories' }));
  assert.equal(teses.assinaturaPub(), 'Mesa Alpha · @mesaalpha');

  const bd = teses.gerarBomDiaMercado(null);
  assert.match(bd.textoWhatsapp, /Mesa Alpha · @mesaalpha/);

  const html = teses.renderEstudioJornal('bomdia');
  assert.match(html, /Stories 9:16 \(1080×1920\)/);
  assert.match(html, /Card PNG \(1080×1920\)/);
  assert.match(html, /Mesa Alpha/);

  const cfMacro = fs.readFileSync('cloudflare/diario-noticias/macro-gerado.mjs', 'utf8');
  assert.match(cfMacro, /KRX:KOSPI/);
  assert.match(cfMacro, /TWSE:TAIEX/);
  assert.match(cfMacro, /SZSE:399001/);
});

test('v1154: Fase 4 — Panorama imagem com Asia completa (Kospi/Taiex/Xangai/Shenzhen/Hang Seng) e GitHub Actions zero Supabase', () => {
  const pan = fs.readFileSync('src/domains/core/08-terminal-e-sazonalidade.js', 'utf8');
  assert.match(pan, /\["Kospi",\s*imgQ\("\^KS11"\)/);
  assert.match(pan, /\["Taiex",\s*imgQ\("\^TWII"\)/);
  assert.match(pan, /\["Xangai",\s*imgQ\("000001\.SS"\)/);
  assert.match(pan, /\["Shenzhen",\s*imgQ\("399001\.SZ"\)/);
  assert.match(pan, /\["Hang Seng",\s*imgQ\("\^HSI"\)/);

  const script = fs.readFileSync('scripts/publicar-boletim-auto.mjs', 'utf8');
  const wf = fs.readFileSync('.github/workflows/boletim-automatico.yml', 'utf8');
  assert.match(script, /research-teses-quant\.js/);
  assert.doesNotMatch(script, /supabase\.co/i, 'Zero Supabase no disparo automatico');
  // v1791: o Bom Dia agendado do GitHub saiu (chegava horas atrasado e duplicava o do Worker).
  assert.doesNotMatch(wf, /cron:\s*'30 10 \* \* 1-5'/);
  assert.match(wf, /cron:\s*'0 11 \* \* 1'/);
});

test('v1156: Bom Dia Mercado e Fechamento movidos de Research para Mercado -> Jornal do Pregao + fix N/D e altura do Panorama', () => {
  localStorage.clear();
  localStorage.setItem('diario-teses-subtab-v1083', JSON.stringify('rel'));
  const htmlResearch = teses.renderCentralTeses('');
  assert.doesNotMatch(htmlResearch, /data-rtq-open-bd/);
  assert.doesNotMatch(htmlResearch, /data-rtq-relp="bomdia"/);
  assert.doesNotMatch(htmlResearch, /data-rtq-relp="fechamento"/);

  // extrairIndicesMacro le payload aninhado macro.mercados.grupos (formato real do /v1/macro)
  const idx = teses.extrairIndicesMacro({
    mercados: {
      grupos: [{ itens: [{ s: '^N225', n: 'Nikkei', p: 60071, d1: 2.32 }, { s: 'BRL=X', n: 'Dólar', p: 5.5552, d1: -0.05 }, { s: 'ES=F', n: 'S&P fut.', p: 7344.25, d1: 0.49 }] }],
    },
  });
  assert.equal(idx.nikkei.v, 2.32);
  assert.equal(idx.dolar.p, 5.5552);
  assert.equal(idx.sp500.v, 0.49);

  const jr = fs.readFileSync('src/domains/core/15-jornal-e-agenda.js', 'utf8');
  assert.match(jr, /data-jr-modo="edicao"/);
  assert.match(jr, /data-jr-modo="bomdia"/);
  assert.match(jr, /data-jr-modo="fechamento"/);
  assert.match(jr, /id="jr-estudio-host"/);

  const pan = fs.readFileSync('src/domains/core/08-terminal-e-sazonalidade.js', 'utf8');
  assert.match(pan, /s =\s*1796 \+/);
});







