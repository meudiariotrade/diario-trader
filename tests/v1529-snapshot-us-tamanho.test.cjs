'use strict';
// v1529: a coleta dos screeners parava desde 11/12 com "Snapshot maior que a borda: US" porque a linhagem
// completa da SEC (inclusive 'balanco' e 'stock_based_compensation') era copiada em cada linha do snapshot.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
function pipeline() {
  const src = fs.readFileSync(path.join(ROOT, 'scripts/screeners-publicos-v897.cjs'), 'utf8').replace('module.exports={', 'module.exports={enrichUS,');
  const m = { exports: {} }, cwd = process.cwd();
  process.chdir(ROOT);
  try { new Function('require', 'module', 'exports', '__dirname', src)((x) => require(x.startsWith('../') ? path.join(ROOT, x.slice(3)) : x), m, m.exports, path.join(ROOT, 'scripts')); } finally { process.chdir(cwd); }
  return m.exports;
}
test('snapshot US leva só a prova dos indicadores que carrega e cabe na borda (3 MB)', () => {
  const P = pipeline();
  const sec = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/sec-fundamentos.json'), 'utf8'));
  const tks = Object.keys(sec.tickers);
  const rows = Array.from({ length: 624 }, (_, i) => ({ ticker: tks[i % tks.length], preco_referencia: 100, pl: 15, forward_pe: 14, roic: 15, roe: 18, sector: 'Industrials', company_name: 'Empresa ' + i, rsi_14: 50, dist_mm200_pct: 2, momentum_12_1: 10 }));
  const cwd = process.cwd(); process.chdir(ROOT);
  try { P.enrichUS(rows); } finally { process.chdir(cwd); }
  const permitidos = new Set(['revenue_growth_yoy', 'eps_growth_yoy', 'fcf_margin', 'buyback_yield', 'total_shareholder_yield']);
  const comProva = rows.filter((r) => r.linhagem_indicadores);
  assert.ok(comProva.length > 500);
  for (const r of comProva) for (const k of Object.keys(r.linhagem_indicadores)) assert.ok(permitidos.has(k), 'chave fora do snapshot: ' + k);
  const out = P.computeSnapshot({ ok: true, market: 'US', universe_complete: true, pipeline_origin: 'github-actions-public', last_update: new Date().toISOString(), universe_rows: rows }, 'US', 1);
  assert.ok(JSON.stringify(out).length < 3000000, 'tamanho ' + JSON.stringify(out).length);
  const I = require(path.join(ROOT, 'src/analysis/screeners-inteligencia.js'));
  assert.ok(comProva.some((r) => I.auditLineage(r).verified.length > 0), 'a prova que fica continua auditável');
});
