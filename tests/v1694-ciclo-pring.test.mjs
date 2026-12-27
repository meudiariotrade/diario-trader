import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { SERIES_PRING, EXCLUIR_DUPLA_PRING, PERFIS_COMMODITIES_PRING, TAMANHO_PRING, TAMANHO_PRING_PPP, PIB_MUNDIAL_REF } from '../scripts/atualizar-ciclo-economico.mjs';

const require = createRequire(import.meta.url);
const P = require('../src/analysis/ciclo-pring-v1693.js');
const JSON_ATUAL = JSON.parse(fs.readFileSync(new URL('../dados-publicos/ciclo-pring.json', import.meta.url), 'utf8'));
/* v1752: os casos "Europa dividida" e "empate no Brasil" são de um dia real, congelado. Com o arquivo vivo o teste caía sozinho quando o dado mudava. */
const RETRATO = JSON.parse(fs.readFileSync(new URL('./fixtures/ciclo-pring-v1694.json', import.meta.url), 'utf8'));

function blocoSintetico(n) {
  const e = P.ESTAGIOS[n - 1];
  const tend = (dir, modo = 'preco') => ({ modo, mes: '2026-12', valor: 100, mm12: dir > 0 ? 95 : 105, dist: dir > 0 ? 5 : -5, incl3m: dir > 0 ? 2 : -2, p: dir > 0 ? 0.9 : 0.1, dir });
  return {
    economia: { nivel: e.nivel, dir: e.dir, mes: '2026-12', fase: e.nome, antecedentes: 'subindo', usados: 4, total: 4 },
    monetario: { aperto: e.aperto, itens: [{ nome: 'Juros', voto: e.aperto, txt: 'ok', mes: '2026-12' }, { nome: 'Inflação', voto: e.aperto, txt: 'ok', mes: '2026-12' }] },
    tendencias: { b: tend(e.b, 'taxa'), s: tend(e.s), c: tend(e.c) },
    componentes: [{ nome: 'A', mes: '2026-12', z: 0.2, grupo: 'atividade' }],
    gerado_em: '2026-12-22T20:00:00Z',
  };
}

test('1. As seis fases são identificadas corretamente quando as 3 verificações convergem', () => {
  for (let n = 1; n <= 6; n++) {
    const l = P.ler(blocoSintetico(n));
    assert.equal(l.estagio, n);
    assert.equal(l.a_favor, 3);
    assert.equal(l.divergencia, false);
    assert.equal(l.pct.reduce((a, b) => a + b, 0), 100);
    assert.equal(l.confianca.concordancia.rotulo, 'alta');
    assert.equal(l.confianca.confianca_metodologica, 'escore_relativo_nao_calibrado');
  }
});

test('2. Distribuições arredondadas (arredondar100) sempre somam exatamente 100%', () => {
  const casos = [
    [0.0731, 0.0189, 0.0063, 0.0884, 0.1648, 0.6485], // Europa v1693 (somava 101%)
    [0.5254, 0.0665, 0.0467, 0.0286, 0.0923, 0.2405], // China v1693 (somava 101%)
    [0.2171, 0.0562, 0.0499, 0.1841, 0.1367, 0.3560], // Global v1693 (somava 101%)
    [1, 1, 1, 1, 1, 1],
  ];
  for (const c of casos) {
    const pct = P.arredondar100(c);
    assert.equal(pct.length, 6);
    assert.equal(pct.reduce((a, b) => a + b, 0), 100);
  }
});

test('3. Dados ausentes e defasados (>60 dias) reduzem a qualidade e geram alerta explícito', () => {
  const b = blocoSintetico(4);
  b.economia.usados = 3;
  b.componentes.push({ nome: 'S&P 500 defasado', mes: '2026-09', z: -0.1, grupo: 'antecedente' });
  const l = P.ler(b, {}, { refIso: '2026-12-22T20:00:00Z' });
  assert.ok(l.confianca.qualidade_dados.series_defasadas.length >= 1);
  assert.ok(l.confianca.qualidade_dados.max_defasagem_dias > 60);
  assert.equal(l.confianca.qualidade_dados.rotulo, 'parcial');
});

test('4. Dupla contagem eliminada em SERIES_PRING e configurada para EUA/Brasil', () => {
  assert.equal(SERIES_PRING.europa.antecedentes.some((d) => d.id === '^STOXX50E'), false);
  assert.equal(SERIES_PRING.china.antecedentes.some((d) => d.id === '000300.SS'), false);
  assert.ok(EXCLUIR_DUPLA_PRING.eua.includes('^GSPC'));
  assert.ok(EXCLUIR_DUPLA_PRING.eua.includes('NFCI'));
  assert.ok(EXCLUIR_DUPLA_PRING.brasil.includes('^BVSP'));
  assert.equal(PERFIS_COMMODITIES_PRING.brasil.papel, 'exportador_liquido');
  assert.equal(PERFIS_COMMODITIES_PRING.europa.papel, 'importador_liquido');
  assert.equal(PERFIS_COMMODITIES_PRING.china.papel, 'importador_liquido');
});

test('5. Divergência real (Europa) nunca gera superconfiança nem leitura firme', () => {
  const eu = P.ler(RETRATO.regioes.europa, {}, { refIso: RETRATO.gerado_em });
  assert.equal(eu.firmeza, 'dividida');
  assert.equal(eu.divergencia, true);
  assert.equal(eu.confianca.concordancia.rotulo, 'baixa');
  // Pool geométrico temperado evita os 64,9% artificiais da multiplicação ingênua v1693
  const picoGeo = Math.max(...eu.pesos);
  const picoNaive = Math.max(...eu.comparacao.produto_naive_v1693);
  assert.ok(picoNaive > 0.6, `esperava pico naive > 0.6, veio ${picoNaive}`);
  assert.ok(picoGeo < 0.4, `esperava pico geométrico temperado < 0.4, veio ${picoGeo}`);
  assert.equal(eu.pct.reduce((a, b) => a + b, 0), 100);
});

test('6. Consolidação global suporta PIB Nominal e PPP com cobertura mundial e soma 100%', () => {
  const L = Object.fromEntries(['eua', 'brasil', 'europa', 'china'].map((k) => [k, P.ler(JSON_ATUAL.regioes[k], {}, { refIso: JSON_ATUAL.gerado_em })]));
  const gNom = P.consolidar(L, TAMANHO_PRING, { modoPeso: 'nominal', pibMundial: PIB_MUNDIAL_REF.nominal });
  const gPpp = P.consolidar(L, TAMANHO_PRING_PPP, { modoPeso: 'ppp', pibMundial: PIB_MUNDIAL_REF.ppp });
  assert.equal(gNom.pct.reduce((a, b) => a + b, 0), 100);
  assert.equal(gPpp.pct.reduce((a, b) => a + b, 0), 100);
  assert.equal(gNom.modo_peso, 'nominal');
  assert.equal(gPpp.modo_peso, 'ppp');
  assert.ok(gNom.cobertura_pib_pct > 55 && gNom.cobertura_pib_pct < 70);
  assert.ok(gPpp.cobertura_pib_pct > 45 && gPpp.cobertura_pib_pct < 60);
  // Em PPP a China tem peso maior, logo E1 sobe em relação ao nominal
  assert.ok(gPpp.pesos[0] > gNom.pesos[0]);
});

test('7. Gatilho não afirma que ativo passou para cima da MM12 quando dist < 0', () => {
  const tr = {
    b: { modo: 'taxa', dir: -1, dist: -0.36 },
    s: { modo: 'preco', dir: 1, dist: -0.05 }, // abaixo da MM12 mas com inclinação positiva
    c: { modo: 'preco', dir: 0, dist: -5.9 },
  };
  const g = P.gatilhos(3, tr, null, null); // E3->E4 não muda s; testar E1->E2 que muda s para +1
  const g12 = P.gatilhos(1, tr, null, null);
  const gs = g12.find((x) => x.k === 's');
  assert.ok(gs && gs.virou === true);
  assert.match(gs.txt, /abaixo da MM12/i);
  assert.doesNotMatch(gs.txt, /passaram para cima/i);
  assert.ok(Array.isArray(g));
});

test('8. Comparação v1693 vs v1694 no snapshot real mantém soma 100% e reduz superconfiança', () => {
  for (const reg of ['eua', 'brasil', 'europa', 'china']) {
    const l = P.ler(JSON_ATUAL.regioes[reg], {}, { refIso: JSON_ATUAL.gerado_em });
    assert.equal(l.pct.reduce((a, b) => a + b, 0), 100, `${reg} soma 100%`);
    assert.ok(Math.max(...l.pesos) <= Math.max(...l.comparacao.produto_naive_v1693) + 1e-6);
  }
});

test('9. (S1) Uma única verificação disponível resulta em insuficiência de evidências, não em divergência', () => {
  const b = {
    economia: { nivel: -0.5, dir: -0.6, mes: '2026-12', fase: 'Contração', usados: 4, total: 4 },
    monetario: null,
    tendencias: {},
    gerado_em: '2026-12-22T20:00:00Z',
  };
  const l = P.ler(b);
  assert.equal(l.de, 1);
  assert.equal(l.insuficiente, true);
  assert.equal(l.divergencia, false);
  assert.equal(l.firmeza, 'insuficiente');
  assert.equal(l.confianca.concordancia.rotulo, 'insuficiente');
  assert.equal(l.confianca.concordancia.insuficiente, true);
});

test('10. (S5) Empate técnico sem vencedor isolado (Brasil) não sai como concordância alta', () => {
  const br = P.ler(RETRATO.regioes.brasil, {}, { refIso: RETRATO.gerado_em });
  assert.equal(br.vencedores_claros, 0);
  assert.equal(br.a_favor, 3);
  assert.equal(br.de, 3);
  assert.notEqual(br.confianca.concordancia.rotulo, 'alta');
  assert.equal(br.confianca.concordancia.rotulo, 'sem_vencedor_isolado');
});

test('11. Coletor dos EUA preserva DFEDTARU (última decisão) e não regride para FEDFUNDS', () => {
  const src = fs.readFileSync(new URL('../scripts/atualizar-ciclo-economico.mjs', import.meta.url), 'utf8');
  assert.match(src, /if \(reg === 'eua'\).*fr\('DFEDTARU'\)/);
  assert.doesNotMatch(src, /if \(reg === 'eua'\).*fr\('FEDFUNDS'\)/);
  assert.doesNotMatch(src, /if \(reg === 'eua'\).*NFCI/);
});
