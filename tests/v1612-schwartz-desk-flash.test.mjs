import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  formatarDeltaHumano,
  sanitizarEscalaIA,
  montarDeltasHumanos,
  regrasEstiloMesa,
} from '../cloudflare/diario-noticias/schwartz-desk-flash-v1612.mjs';

test('v1612: formatarDeltaHumano converte frações de milhão/bilhão para escala humana exata', () => {
  assert.equal(formatarDeltaHumano(-0.12, 'M'), '−120 mil');
  assert.equal(formatarDeltaHumano(-0.1, 'M'), '−100 mil');
  assert.equal(formatarDeltaHumano(-0.08, 'M'), '−80 mil');
  assert.equal(formatarDeltaHumano(0.25, 'B'), '+250 mi');
  assert.equal(formatarDeltaHumano(-0.25, '', '%'), '−0,25 p.p.');
});

test('v1612: sanitizarEscalaIA corrige "0,1 mil" -> "100 mil" quando escala é M', () => {
  const bug = 'A redução de 0,1 mil licenças indica menor demanda. Diferença de −0,12 mil frente ao consenso.';
  const fix = sanitizarEscalaIA(bug, 'M');
  assert.ok(fix.includes('100 mil licenças'), fix);
  assert.ok(fix.includes('−120 mil frente ao consenso'), fix);
  assert.ok(!fix.includes('0,1 mil'), fix);
  assert.ok(!fix.includes('0,12 mil'), fix);
});

test('v1612: montarDeltasHumanos + regrasEstiloMesa geram prompt estilo TradingAgents/FT', () => {
  const reg = { atual: 1.19, proj: 1.31, ant: 1.30, escala: 'M', un: '', t: 'Licenças de construção prévia' };
  const mudanca = { revisao: { houve: true, anterior_original: 1.38 } };
  const deltas = montarDeltasHumanos(reg, mudanca);
  assert.equal(deltas.vs_consenso, '−120 mil');
  assert.equal(deltas.vs_anterior, '−110 mil');
  assert.ok(deltas.revisao_anterior.includes('−80 mil'));

  const regras = regrasEstiloMesa(reg, deltas, [{ t: 'ECB Decisão de juros' }], [{ fonte: 'Wire', titulo: 'BCE mantém juros' }]);
  assert.equal(regras.proibir_repetir_cabecalho, true);
  assert.equal(regras.proibir_recalcular_unidades, true);
  assert.ok(regras.papel_schwartz.includes('Financial Times'));
  assert.ok(regras.papel_munger.includes('Charlie Munger'));
  assert.equal(regras.eventos_simultaneos[0], 'ECB Decisão de juros');
  assert.equal(regras.contexto_wire.length, 1);
});

test('v1612: release.config.json é inteiro 1612 e dado-saiu-v1316 importa o módulo', () => {
  const rc = JSON.parse(fs.readFileSync('release.config.json', 'utf8'));
  assert.ok(Number.isInteger(rc.version) && rc.version >= 1612);
  const ds = fs.readFileSync('cloudflare/diario-noticias/dado-saiu-v1316.mjs', 'utf8');
  assert.ok(ds.includes('./schwartz-desk-flash-v1612.mjs'));
  assert.ok(ds.includes('sanitizarEscalaIA'));
  assert.ok(ds.includes('regrasEstiloMesa'));
});
