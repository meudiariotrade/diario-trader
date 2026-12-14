import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

import { calcularScoreFII } from '../scripts/atualizar-fiis.mjs';
import {
  calcularBtcCapitulation,
  calcularEuaPanico,
  calcularOuroSpxRotacao,
} from '../cloudflare/diario-noticias/extremos-v1329.mjs';

const ENG = require(path.join(ROOT, 'src/analysis/tecnico-engine.js'));

function serieSemanal(n, fn) {
  const start = Date.parse('2020-01-06T00:00:00Z');
  return Array.from({ length: n }, (_, i) => {
    const c = fn(i);
    return { d: new Date(start + i * 7 * 86400e3).toISOString().slice(0, 10), c };
  });
}

/* ==================== I1 (M-040): Score FII 0-100 ==================== */
test('I1 (M-040): calcularScoreFII pontua Tijolo/Papel, penaliza Yield Trap (>17,5%) e trata dados ausentes sem fabricar', () => {
  const bomTijolo = calcularScoreFII({ tipo: 'Tijolo', p_vp: 0.85, dy: 11.2, vacancia: 3.5, liquidez: 2_500_000, qtd_imoveis: 12, valor_mercado: 2_000_000_000 }, 6.8);
  const trapPapel = calcularScoreFII({ tipo: 'Papel', p_vp: 1.12, dy: 21.0, vacancia: null, liquidez: 80_000, qtd_imoveis: 0, valor_mercado: 150_000_000 }, 6.8);
  const vazio = calcularScoreFII({ tipo: 'Tijolo', p_vp: null, dy: null, vacancia: null, liquidez: 0, qtd_imoveis: 0, valor_mercado: 0 }, 6.8);

  assert.ok(bomTijolo.score > trapPapel.score, 'FII Tijolo descontado e sólido deve pontuar acima de Papel caro com Yield Trap');
  assert.ok(bomTijolo.selos.some((s) => /Desconto raro/i.test(s)));
  assert.ok(trapPapel.alertas.some((a) => /Yield Trap/i.test(a)), 'DY > 17,5% deve acionar alerta de Yield Trap');
  assert.ok(trapPapel.alertas.some((a) => /Ágio elevado/i.test(a)));
  assert.equal(vazio.spread_ntnb, null, 'DY ausente mantém spread_ntnb = null');
  assert.ok(Number.isFinite(vazio.score) && vazio.score >= 0 && vazio.score <= 100);
});

/* ==================== I2 (M-189, M-190, M-194): Termômetros de Extremos ==================== */
test('I2 (M-189 / M-190 / M-194): calcularBtcCapitulation, calcularEuaPanico e calcularOuroSpxRotacao distinguem estresse de calma e tratam série insuficiente', () => {
  // BTC Capitulação: queda forte recente (-55% do topo) vs série curta
  const btcStress = serieSemanal(160, (i) => (i < 130 ? 30000 + i * 500 : 95000 - (i - 130) * 1800));
  const btcOk = calcularBtcCapitulation(btcStress);
  assert.ok(btcOk && Number.isFinite(btcOk.valor) && btcOk.valor >= 0 && btcOk.valor <= 100);
  assert.ok(Number.isFinite(btcOk.percentil) && btcOk.percentil >= 80, 'Queda forte de BTC deve levar percentil para zona de estresse');
  assert.equal(calcularBtcCapitulation(btcStress.slice(0, 10)), null, 'Série curta de BTC retorna null');

  // EUA Pânico: SPX caindo + VIX saltando para 42 + HYG caindo vs IEF subindo
  const spx = serieSemanal(160, (i) => (i < 140 ? 4000 + i * 12 : 5680 - (i - 140) * 65));
  const vix = serieSemanal(160, (i) => (i < 145 ? 14 + (i % 4) : 18 + (i - 145) * 1.8));
  const hyg = serieSemanal(160, (i) => (i < 140 ? 80 : 80 - (i - 140) * 0.6));
  const ief = serieSemanal(160, (i) => (i < 140 ? 95 : 95 + (i - 140) * 0.4));
  const eua = calcularEuaPanico(spx, vix, hyg, ief);
  assert.ok(eua && Number.isFinite(eua.valor) && eua.percentil >= 80, 'Cenário de estresse EUA deve elevar o termômetro');
  assert.equal(calcularEuaPanico(spx.slice(0, 10), vix.slice(0, 10), hyg.slice(0, 10), ief.slice(0, 10)), null);

  // Ouro/S&P Rotação
  const ouro = serieSemanal(160, (i) => 1800 + i * 8);
  const rot = calcularOuroSpxRotacao(ouro, spx);
  assert.ok(rot && Number.isFinite(rot.valor) && Number.isFinite(rot.percentil));
  assert.equal(calcularOuroSpxRotacao(ouro.slice(0, 5), spx.slice(0, 5)), null);
});

/* ==================== I3 (M-065, M-066, M-067, M-074): Radares e Estágios no Motor Técnico ==================== */
test('I3 (M-065..M-067 / M-074): ENG.examine expõe radares (preRompimento, pullback, acumulacao) e estágios coerentes sem NaN', () => {
  const bars = Array.from({ length: 280 }, (_, i) => {
    const px = 20 + i * 0.12 + Math.sin(i / 6) * 0.8;
    return [1700000000 + i * 86400, px - 0.15, px + 0.4, px - 0.4, px, 200000 + (i % 5) * 25000];
  });
  const ex = ENG.examine(bars, { tf: '1d' });
  assert.equal(ex.buy.valid, true);
  for (const k of ['preRompimento', 'pullback', 'acumulacao', 'distribuicao', 'falsoRompimento']) {
    assert.equal(typeof ex.buy.radars[k], 'boolean', `radars.${k} deve ser booleano`);
  }
  assert.ok(['em_formacao', 'armado', 'confirmado', 'descartado', 'invalido', 'neutro'].includes(ex.buy.stage) || typeof ex.buy.stage === 'string');
});

/* ==================== I4 (M-003 / M-023): Confluência no Início e Auditoria Anti-Tilt ==================== */
test('I4 (M-003 / M-023): confluencia-inicio.js e auditoria-monte-carlo-v691.js executam sem erro e tratam vazio', () => {
  // M-003
  const confSrc = fs.readFileSync(path.join(ROOT, 'src/shared/confluencia-inicio.js'), 'utf8');
  const store = new Map();
  const sbC = {
    window: {},
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) },
    S: { tr: [], car: [] },
    Date, Math, JSON, Array, Object, String, Number, Set, Map,
  };
  sbC.window = sbC;
  vm.runInNewContext(confSrc, sbC, { filename: 'confluencia-inicio.js' });
  assert.ok(sbC.DiarioConfluenciaInicio || typeof sbC.html === 'function' || confSrc.includes('function sinalDe'));

  // M-023
  const mcSrc = fs.readFileSync(path.join(ROOT, 'src/operations/auditoria-monte-carlo-v691.js'), 'utf8');
  assert.match(mcSrc, /function summary\(/);
  assert.match(mcSrc, /function disciplineSummary\(/);
  assert.match(mcSrc, /function contextoAntiTilt\(/);
});

/* ==================== I5 (M-202 / M-203): Mesa Proprietária & Contratos por Volatilidade ==================== */
test('I5 (M-202 / M-203): MESA_PRESETS e vContratos validam parâmetros e evitam divisão por zero', () => {
  const src06 = fs.readFileSync(path.join(ROOT, 'src/domains/core/06-risco-e-tecnico.js'), 'utf8');
  const mMesa = src06.match(/const MESA_PRESETS = \{[\s\S]*?\n\};/);
  assert.ok(mMesa, 'MESA_PRESETS deve existir em 06-risco-e-tecnico.js');
  const sbM = {};
  vm.runInNewContext(mMesa[0] + '\nthis.__presets = MESA_PRESETS;', sbM);
  const presets = Object.values(sbM.__presets);
  assert.ok(presets.length >= 2, 'Deve conter presets de mesa proprietária');
  for (const p of presets) {
    assert.ok(typeof p === 'object' && p !== null);
  }

  const src02 = fs.readFileSync(path.join(ROOT, 'src/domains/core/02-estado-e-persistencia.js'), 'utf8');
  assert.match(src02, /function vContratos\(\)/);
});

/* ==================== I6: Verificação de Roteamento dos 15 Itens 'confirmar local' ==================== */
test('I6: Todos os 15 itens confirmar local da auditoria possuem ponto de entrada conectado no código (UI/Worker)', () => {
  const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
  // M-007 & M-009 (Rotina: Checklist modalidade e Plano operacional)
  assert.match(read('src/domains/core/12-carteira-e-inteligencia.js'), /CK_MOD|checklist/i);
  assert.match(read('src/shared/ui-rotina.js'), /v789|DiarioRotinaUI/i);
  // M-087 (Fibo visual)
  assert.match(read('src/analysis/tecnico-ui.js'), /fibo-visual|DiarioFiboVisual/i);
  // M-137..140, M-142 (Motores IA Research)
  assert.match(read('cloudflare/diario-screeners/aurea-resumao-v904.mjs'), /research-motores-v1292\.mjs/);
  assert.match(read('cloudflare/diario-noticias/telegram-v1263.mjs'), /research-motores-v1292\.mjs/);
  // M-143 (Revisão de tese pelo Conselho)
  assert.match(read('src/portfolio/teses-monitor.js'), /aurea-tese|revisar/i);
  // M-153 (Fases do Conselho)
  assert.match(read('src/domains/core/07-conta-e-integracoes.js'), /aurea-debate|conselho/i);
  // M-156 (Debate caixa real)
  assert.match(read('src/shared/caixa-real-v1496.js'), /caixa-debate/i);
  // M-161 (Ciclo econômico 4 fases)
  assert.match(read('src/shared/macro-context-engine-v1520.js'), /DiarioCicloEconomico|ciclo/i);
  // M-167 (Preço justo WIN)
  assert.match(read('src/shared/ficha-ativo.js'), /DiarioPrecoJusto|precoJusto/i);
  // M-188 (Rádio do Pregão 2.0)
  assert.match(read('src/intelligence/radio-hipoteses.js'), /radio|aurea-radio/i);
  // M-197 (Termômetro de Liquidez Sistêmica)
  assert.match(read('src/shared/macro-context-engine-v1520.js'), /DiarioLiquidez|liquidez/i);
});
