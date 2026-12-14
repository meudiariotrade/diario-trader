const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

test('E1/E2/E3: Status de legado documentado em analises.js e schwartz-inteligencia-v1421.js, Hub conectado ao Laboratório', () => {
  const anSrc = fs.readFileSync(path.join(ROOT, 'src/analysis/analises.js'), 'utf8');
  const swSrc = fs.readFileSync(path.join(ROOT, 'src/shared/schwartz-inteligencia-v1421.js'), 'utf8');
  const hubSrc = fs.readFileSync(path.join(ROOT, 'src/shared/risk-evidence-hub-v1520.js'), 'utf8');
  assert.match(anSrc, /Onda E \(E1\)/);
  assert.match(swSrc, /Onda E \(E2\)/);
  assert.match(hubSrc, /w\.DiarioLaboratorio\?\.ESTRATEGIAS/);
});

test('E4: varrCarrega em 16-rotina-e-disciplina.js prioriza DiarioScreeners.top10 sem depender da função legada do Supabase', async () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/domains/core/16-rotina-e-disciplina.js'), 'utf8');
  const start = src.indexOf('async function varrCarrega(');
  const end = src.indexOf('function varrHtml(');
  const snippet = src.slice(start, end);
  let calledAnx = false, painted = false;
  const JRN = { varr: null, varrBusy: 0, varrTs: 0, varrErr: '' };
  const ctx = vm.runInNewContext(snippet + '\nvarrCarrega;', {
    JRN,
    Date,
    Number,
    Array,
    String,
    loc: () => '2026-12-14T10:00:00',
    jrPinta: () => { painted = true; },
    anxCall: async () => { calledAnx = true; return null; },
    window: {
      DiarioScreeners: {
        top10: async () => ({
          rows: [{ ticker: 'WEGE3', empresa: 'WEG', preco_referencia: 50, score_quant_br: 84, setor: 'Bens Industriais' }],
        }),
      },
    },
  });
  await ctx(false);
  assert.equal(calledAnx, false, 'Não deve chamar anxCall legado quando DiarioScreeners.top10 responder');
  assert.equal(painted, true);
  assert.equal(JRN.varr.ranking.length, 1);
  assert.equal(JRN.varr.ranking[0].ticker, 'WEGE3');
  assert.match(JRN.varr.fonte, /Research Rankings/);
});
