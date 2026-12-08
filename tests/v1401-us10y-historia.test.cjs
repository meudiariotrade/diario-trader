'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const raiz = path.join(__dirname, '..');

test('v1401: us10y-historia.json cobre desde 1965 com recessões NBER e métricas atuais válidas', () => {
  const arq = path.join(raiz, 'dados-publicos/us10y-historia.json');
  assert.ok(fs.existsSync(arq), 'dados-publicos/us10y-historia.json deve existir');
  const d = JSON.parse(fs.readFileSync(arq, 'utf8'));
  assert.equal(d.inicio, '1965-01');
  assert.ok(Array.isArray(d.pontos) && d.pontos.length >= 700, 'série deve ter >= 700 meses');
  assert.ok(Array.isArray(d.recessoes) && d.recessoes.length >= 8, 'deve conter >= 8 recessões NBER');
  assert.ok(Number.isFinite(d.atual?.us10y), 'us10y atual numérico');
  assert.ok(Number.isFinite(d.atual?.cpi_yoy), 'cpi_yoy atual numérico');
  assert.ok(Number.isFinite(d.atual?.juro_real), 'juro_real numérico');
  assert.ok(Number.isFinite(d.atual?.percentil_us10y) && d.atual.percentil_us10y >= 0 && d.atual.percentil_us10y <= 100);
  assert.ok(d.atual?.pico_us10y?.valor >= 15, 'pico Volcker 1981 >= 15%');
  assert.ok(d.atual?.minimo_us10y?.valor <= 1, 'mínimo 2020 <= 1%');
});

test('v1401: workflow macro-fiscal-dados.yml atualiza e commita us10y-historia.json automaticamente', () => {
  const wf = fs.readFileSync(path.join(raiz, '.github/workflows/macro-fiscal-dados.yml'), 'utf8');
  assert.match(wf, /node scripts\/atualizar-us10y-historia\.mjs/);
  assert.match(wf, /dados-publicos\/us10y-historia\.json/);
});

test('v1401: pulso-cards-v1361.js implementa desenharUs10yHistoria e botão Treasury 10Y sem Supabase', () => {
  const js = fs.readFileSync(path.join(raiz, 'src/shared/pulso-cards-v1361.js'), 'utf8');
  assert.match(js, /function desenharUs10yHistoria\(/);
  assert.match(js, /tipo === 'us10y'/);
  assert.match(js, /data-p1361="us10y"/);
  assert.match(js, /desenharUs10yHistoria,\s*EVENTOS/);
  assert.doesNotMatch(js, /supabase\.co|createClient|setInterval/);
});

test('v1402: marcos automáticos vêm de regra fixa em séries FRED e são desenhados', () => {
  const d = JSON.parse(fs.readFileSync(path.join(raiz, 'dados-publicos/us10y-historia.json'), 'utf8'));
  assert.ok(Array.isArray(d.marcos_automaticos) && d.marcos_automaticos.length <= 2);
  for (const m of d.marcos_automaticos) {
    assert.match(m.ym, /^\d{4}-\d{2}$/);
    assert.ok(m.titulo && /^FRED /.test(m.fonte));
  }
  const sc = fs.readFileSync(path.join(raiz, 'scripts/atualizar-us10y-historia.mjs'), 'utf8');
  assert.match(sc, /function detectarMarcosAutomaticos\(/);
  assert.match(sc, /DFEDTARU/);
  const js = fs.readFileSync(path.join(raiz, 'src/shared/pulso-cards-v1361.js'), 'utf8');
  assert.match(js, /dados\.marcos_automaticos/);
});
