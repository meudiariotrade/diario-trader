'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');

test('Onda 2.1 e 2.2: sec-fundamentos.cjs escolhe filed mais recente (10-K/A restatement), namespace mais novo e trava >24 meses', () => {
  const sec = require('../scripts/sec-fundamentos.cjs');
  const facts = {
    'us-gaap': {
      Revenues: {
        units: {
          USD: [
            { form: '10-K', start: '2025-01-01', end: '2025-12-31', filed: '2026-02-15', accn: '0000123456-26-000010', val: 1000 },
            { form: '10-K/A', start: '2025-01-01', end: '2025-12-31', filed: '2026-06-01', accn: '0000123456-26-000099', val: 1120 },
          ],
        },
      },
      NetIncomeLoss: {
        units: {
          USD: [
            { form: '40-F', start: '2013-01-01', end: '2013-12-31', filed: '2014-03-01', accn: '0001047469-14-003006', val: -400 },
          ],
        },
      },
    },
    'ifrs-full': {
      ProfitLoss: {
        units: {
          USD: [
            { form: '40-F', start: '2025-01-01', end: '2025-12-31', filed: '2026-03-20', accn: '0001047469-26-000012', val: 1500 },
          ],
        },
      },
    },
  };
  const rev = sec.anuais(facts, 'Revenues', 'USD');
  assert.equal(rev.length, 1);
  assert.equal(rev[0].val, 1120, 'emenda 10-K/A mais recente deve vencer o 10-K original');
  assert.equal(rev[0].form, '10-K/A');

  const bal = sec.balanco(facts, Date.parse('2026-12-13'));
  assert.ok(bal, 'deve preferir ifrs-full 2025 ao invés de us-gaap obsoleto 2013');
  assert.equal(bal.exercicio, '2025-12-31');
  assert.equal(bal.namespace, 'ifrs-full');

  // Apenas dado antigo (2013): deve ser bloqueado pela trava de 24 meses
  const onlyStale = { 'us-gaap': { NetIncomeLoss: facts['us-gaap'].NetIncomeLoss } };
  assert.equal(sec.balanco(onlyStale, Date.parse('2026-12-13')), null, 'exercício de 2013 deve ser rejeitado pela trava >24 meses');
  assert.equal(sec.exercicioRecenteV1539('2010-12-31', Date.parse('2026-12-13')), false);
  assert.equal(sec.exercicioRecenteV1539('2025-12-31', Date.parse('2026-12-13')), true);
});

test('Onda 2.3: Altman Z bloqueia mistura de moeda em 20-F (balanço EUR/BRL vs valor de mercado USD)', async () => {
  const { altmanZ } = await import('../cloudflare/diario-noticias/metricas-eua-v1510.mjs');
  const a0 = {
    ativo: { v: 1000 }, ativoCirc: { v: 400 }, passivoCirc: { v: 200 },
    lucrosRetidos: { v: 300 }, operacional: { v: 150 }, passivo: { v: 500 }, receita: { v: 800 },
  };
  const okUsd = altmanZ(a0, 1200, 'USD');
  assert.ok(okUsd.z > 0, 'Altman Z em USD deve calcular normalmente');
  const bloqueadoEur = altmanZ(a0, 1200, 'EUR');
  assert.equal(bloqueadoEur.z, null, 'Altman Z não deve misturar balanço EUR com market cap USD');
  assert.match(bloqueadoEur.falta[0], /EUR.*USD/);
});

test('Onda 2.4: caixa-real-v1496.js nunca devolve preço justo negativo quando geração terminal <= 0', () => {
  const code = fs.readFileSync(path.join(ROOT, 'src/shared/caixa-real-v1496.js'), 'utf8');
  const ctx = { window: {}, document: {}, console, Math, Number, String, Array, Object, Date, JSON, isFinite, isNaN, parseFloat, parseInt, localStorage: { getItem: () => null, setItem: () => {} } };
  ctx.window = ctx;
  vm.runInNewContext(code, ctx);
  const CR = ctx.DiarioCaixaReal;
  const neg = CR.resultado({
    anoBase: 2025,
    par: { valorMercado: 1000, acoes: 1e8, tirExigida: 10, margem: 2 },
    cenarios: [{ nome: 'Estresse', geracao: -50, prob: 100, investimentos: [] }],
  });
  assert.equal(neg.justo, null, 'geração terminal negativa não deve gerar preço justo negativo');
  const pos = CR.resultado({
    anoBase: 2025,
    par: { valorMercado: 1000, acoes: 1e8, tirExigida: 10, margem: 2 },
    cenarios: [{ nome: 'Base', geracao: 150, prob: 100, investimentos: [] }],
  });
  assert.ok(pos.justo && pos.justo.preco > 0, 'geração positiva continua calculando normalmente');
});
