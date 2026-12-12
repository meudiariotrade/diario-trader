'use strict';
// v1519: integração de P/L × ROE, Consolidado e Backtest do preço justo nos Rankings (BR/EUA) e na Ficha de cada ativo.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const src = fs.readFileSync('src/analysis/analises-plus.js', 'utf8');
const btJson = JSON.parse(fs.readFileSync('dados-publicos/backtest-preco-justo.json', 'utf8'));
const releaseCfg = JSON.parse(fs.readFileSync('release.config.json', 'utf8'));

function extrairFuncoes() {
  const ini = src.indexOf('function calcularRankingsV1519(');
  const fim = src.indexOf('function bt19CorpoHtml(');
  assert.ok(ini > 0 && fim > ini, 'bloco v1519 deve existir em analises-plus.js');
  const ctx = {
    N: x => (x == null || x === '' ? null : Number.isFinite(Number(x)) ? Number(x) : null),
    Map, WeakMap, Number, String, Array, Math,
    render: () => {},
    fetch: () => Promise.resolve({ ok: false, status: 404 }),
  };
  return vm.runInNewContext(src.slice(ini, fim) + '\n({ calcularRankingsV1519, bt19AparicoesAtivo })', ctx);
}

const { calcularRankingsV1519, bt19AparicoesAtivo } = extrairFuncoes();

test('v1519 BR: P/L × ROE inclui bancos e exclui negativos; Consolidado exige 3+ listas', () => {
  const universo = [
    { ticker: 'AAA3', nota: 3.6, roic: 30, roe: 25, ev_ebitda: 4, pl: 6, dy: 8, setor: 'Energia', isBanco: false },
    { ticker: 'BBB3', nota: 2.8, roic: 20, roe: 18, ev_ebitda: 6, pl: 9, dy: 5, setor: 'Varejo', isBanco: false },
    { ticker: 'CCC3', nota: 2.0, roic: 10, roe: 10, ev_ebitda: 9, pl: 15, dy: 2, setor: 'Indústria', isBanco: false },
    { ticker: 'BANC4', nota: 3.2, roe: 22, pl: 7, dy: 9, setor: 'Bancos', isBanco: true },
    { ticker: 'PREJ3', nota: 0.8, roic: -5, roe: -10, ev_ebitda: -3, pl: -4, setor: 'Varejo', isBanco: false },
  ];
  const { map, totais } = calcularRankingsV1519(universo, 'br');
  assert.equal(map.get('AAA3').plroe, 1);
  assert.equal(map.get('BANC4').plroe, 2);
  assert.equal(map.get('BBB3').plroe, 3);
  assert.equal(map.get('CCC3').plroe, 4);
  assert.equal(map.get('PREJ3').plroe, null);

  assert.equal(map.get('AAA3').cons, 1);
  assert.equal(map.get('AAA3').consListas, 4);
  assert.ok(Math.abs(map.get('AAA3').consPct - (1 + 1 + 0.75 + 1) / 4) < 1e-12);
  assert.equal(map.get('BANC4').mag, null);
  assert.equal(map.get('BANC4').consListas, 3);
  assert.ok(map.get('BANC4').cons > 0);
  assert.equal(map.get('PREJ3').cons, null);
  assert.equal(totais.rk, 5);
  assert.equal(totais.plroe, 4);
  assert.equal(totais.cons, 4);
});

test('v1519 EUA: calcula P/L × ROE, Fórmula Mágica e Consolidado usando forward_pe e total_shareholder_yield', () => {
  const universoUs = [
    { ticker: 'MSFT', score_quant_us: 90, roic: 28, roe: 36, forward_pe: 25, total_shareholder_yield: 2.1, sector: 'Technology' },
    { ticker: 'AAPL', score_quant_us: 85, roic: 40, roe: 120, forward_pe: 28, total_shareholder_yield: 3.8, sector: 'Technology' },
    { ticker: 'JPM', score_quant_us: 80, roe: 16, forward_pe: 12, total_shareholder_yield: 4.5, sector: 'Financials' },
    { ticker: 'LOSS', score_quant_us: 20, roic: -10, roe: -15, forward_pe: -5, total_shareholder_yield: 0, sector: 'Retail' },
  ];
  const { map } = calcularRankingsV1519(universoUs, 'us');
  assert.ok(map.get('AAPL').cons > 0);
  assert.equal(map.get('AAPL').consListas, 4);
  assert.equal(map.get('JPM').mag, null, 'banco EUA fica fora da Fórmula Mágica');
  assert.equal(map.get('JPM').consListas, 3);
  assert.ok(map.get('JPM').plroe > 0);
  assert.equal(map.get('LOSS').cons, null);
});

test('v1519 backtest: identifica aparições de ativo real no JSON público do backtest', () => {
  const hitsPetr = bt19AparicoesAtivo(btJson, 'PETR4');
  assert.ok(hitsPetr.length >= 2, 'PETR4 deve aparecer em múltiplos métodos do backtest');
  const hitsNada = bt19AparicoesAtivo(btJson, 'ZZZZ9');
  assert.equal(hitsNada.length, 0);
});

test('v1519 UI: Rankings (BR/EUA) e Ficha do ativo (BR/EUA) exibem Consolidado, P/L × ROE e Backtest', () => {
  assert.match(src, /data-ap-rksort=/);
  assert.match(src, /data-ap-ussort=/);
  assert.match(src, /bt19RankBlocoHtml\(\)/);
  assert.match(src, /bt19FichaBlocoHtml\(r\.ticker\)/);
  assert.match(src, /cardRankingsAtivoV1519\(r,'br'\)/);
  assert.match(src, /cardRankingsAtivoV1519\(r,'us'\)/);
  assert.ok(releaseCfg.version >= 1519);
});

test('v1519 Duelo PDF: avaliarAtivo preserva raw completo e data-an-duelo-pdf usa fallback rowsMap', () => {
 const plusSrc = fs.readFileSync(require('node:path').join(__dirname, '..', 'src/analysis/analises-plus.js'), 'utf8');
 const anSrc = fs.readFileSync(require('node:path').join(__dirname, '..', 'src/analysis/analises.js'), 'utf8');
 assert.match(plusSrc, /const rawPdf=\{[\s\S]*?\.\.\.\(r\.raw\|\|\{\}\)[\s\S]*?return \{[\s\S]*?raw:rawPdf,(?:evidencia,)?ticker:r\.ticker/);
 assert.match(plusSrc, /raw:f,ticker:f\.ticker/);
 assert.match(anSrc, /const base=av\.raw\|\|w\.DiarioAnalisesPlus\?\.rowsMap\?\.\(\)\?\.get\?\./);
});
