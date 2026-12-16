'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../src/analysis/estrategias-canonicas-v1585.js');

function mkCandles(len, fn) {
  const out = [];
  const baseTs = Date.UTC(2025, 0, 6);
  for (let i = 0; i < len; i++) {
    const row = fn(i);
    out.push({
      t: row.t ?? (baseTs + i * 86400000),
      o: row.o ?? row.c,
      h: row.h ?? Math.max(row.o ?? row.c, row.c) * 1.01,
      l: row.l ?? Math.min(row.o ?? row.c, row.c) * 0.99,
      c: row.c,
      v: row.v ?? 1000
    });
  }
  return out;
}

test('Onda 2: 18 metodologias registradas no motor canônico', () => {
  const lista = M.listarMetodologias();
  assert.equal(lista.length, 18);
  for (const id of [
    'weinstein_stage', 'darvas_box', 'livermore_pivotal',
    'raschke_holy_grail', 'raschke_turtle_soup', 'turtle_trading',
    'larry_williams', 'wyckoff_range', 'al_brooks', 'dow_theory', 'elliott_wave'
  ]) {
    assert.ok(lista.includes(id), `Faltando ${id}`);
  }
});

test('Stan Weinstein: usa agregação semanal real (nunca proxy diária) e identifica Stage 2', () => {
  // 210 dias úteis (~42 semanas) em tendência de alta acelerando no fim
  const candles = mkCandles(210, (i) => {
    const base = i < 120 ? 50 + Math.sin(i / 5) * 1.5 : 50 + (i - 120) * 0.35;
    return { o: base - 0.2, h: base + 0.5, l: base - 0.5, c: base, v: i > 204 ? 2500 : 1000 };
  });
  const s = M.avaliarSinalCanonico('weinstein_stage', candles);
  assert.equal(s.timeframe, '1w');
  assert.equal(s.direcao, 'compra');
  assert.match(s.contexto, /Stage 2/);
  assert.ok(s.evidencias.some((e) => e.includes('Candles semanais reais')));
});

test('Nicolas Darvas: confirma caixa com atraso de 3 barras (zero look-ahead) e aciona rompimento', () => {
  const candles = mkCandles(70, (i) => {
    if (i < 40) return { c: 40 + i * 0.4, h: 40 + i * 0.4 + 0.5, l: 40 + i * 0.4 - 0.5 };
    if (i === 52) return { c: 58, h: 60, l: 55 }; // topo da caixa
    if (i === 56) return { c: 54, h: 56, l: 52 }; // fundo da caixa
    if (i === 69) return { o: 59.5, h: 61.5, l: 59, c: 61.2 }; // rompimento acima de 60
    return { c: 56 + (i % 3) * 0.5, h: 58, l: 54 };
  });
  const s = M.avaliarSinalCanonico('darvas_box', candles);
  assert.equal(s.direcao, 'compra');
  assert.equal(s.estado, M.ESTADOS.ACIONADO);
  assert.ok(s.setup.includes('atraso de 3 barras'));
});

test('Jesse Livermore: normalização explícita por ATR(14) e follow-through', () => {
  const candles = mkCandles(60, (i) => {
    if (i === 45) return { c: 100, h: 105, l: 98 }; // pivô
    if (i === 58) return { o: 104, h: 106, l: 103.5, c: 105.5 }; // rompe pivô
    if (i === 59) return { o: 105.5, h: 108, l: 105, c: 107.8 }; // follow-through
    return { o: 99, h: 101, l: 98.5, c: 100 };
  });
  const s = M.avaliarSinalCanonico('livermore_pivotal', candles);
  assert.equal(s.direcao, 'compra');
  assert.equal(s.estado, M.ESTADOS.ACIONADO);
  assert.ok(s.adaptacoes.some((a) => a.includes('ATR(14)')));
});

test('Linda Raschke Turtle Soup: exige distância mínima >= 4 sessões do extremo anterior', () => {
  const candles = mkCandles(35, (i) => {
    if (i === 20) return { o: 100, h: 101, l: 95, c: 97 }; // mínima de 20d há 14 sessões
    if (i === 34) return { o: 96, h: 98, l: 94.2, c: 96.5 }; // fura 95 e fecha acima
    return { o: 99, h: 101, l: 97, c: 99.5 };
  });
  const s = M.avaliarSinalCanonico('raschke_turtle_soup', candles);
  assert.equal(s.direcao, 'compra');
  assert.equal(s.estado, M.ESTADOS.ACIONADO);
});

test('Turtle Trading: Donchian S1/S2 + N suavizado de 20 períodos + stop 2N', () => {
  const candles = mkCandles(65, (i) => {
    if (i === 64) return { o: 104, h: 108, l: 103.5, c: 107.5 };
    return { o: 100, h: 102, l: 98, c: 100.5 };
  });
  const s = M.avaliarSinalCanonico('turtle_trading', candles);
  assert.equal(s.direcao, 'compra');
  assert.equal(s.estado, M.ESTADOS.ACIONADO);
  assert.match(s.setup, /Sistema 2 \(55d\)/);
  assert.ok(s.stop < 107.5);
});

test('Larry Williams: Oops! comprador detecta gap abaixo da mínima anterior com recuperação', () => {
  const candles = mkCandles(25, (i) => {
    if (i === 23) return { o: 100, h: 101, l: 98, c: 99 };
    if (i === 24) return { o: 97.0, h: 99.5, l: 96.8, c: 99.2 }; // abriu < 98 e fechou > 98
    return { o: 100, h: 101, l: 99, c: 100 };
  });
  const s = M.avaliarSinalCanonico('larry_williams', candles);
  assert.equal(s.direcao, 'compra');
  assert.equal(s.estado, M.ESTADOS.ACIONADO);
  assert.match(s.contexto, /não é gatilho isolado/);
});

test('Wyckoff: detecta Spring / SOS e não infere intenção institucional como fato', () => {
  const candles = mkCandles(40, (i) => {
    if (i === 39) return { o: 97.5, h: 100.2, l: 96.8, c: 99.6, v: 1500 }; // fura suporte 98 e volta
    return { o: 99.5, h: 102, l: 98, c: 100, v: 1000 };
  });
  const s = M.avaliarSinalCanonico('wyckoff_range', candles);
  assert.equal(s.direcao, 'compra');
  assert.match(s.setup, /Spring/);
  assert.ok(s.adaptacoes.some((a) => a.includes('sem inferir intenção institucional')));
});

test('Al Brooks, Dow Theory e Elliott Wave retornam sinais canônicos válidos', () => {
  const candles = mkCandles(65, (i) => ({
    o: 50 + i * 0.25,
    h: 50 + i * 0.25 + 0.6,
    l: 50 + i * 0.25 - 0.3,
    c: 50 + i * 0.25 + 0.5,
    v: 1000 + i * 10
  }));
  const brooks = M.avaliarSinalCanonico('al_brooks', candles);
  const dow = M.avaliarSinalCanonico('dow_theory', candles);
  const elliott = M.avaliarSinalCanonico('elliott_wave', candles);
  assert.equal(brooks.id, 'al_brooks');
  assert.equal(dow.id, 'dow_theory');
  assert.equal(elliott.id, 'elliott_wave');
  assert.ok(elliott.invalidacao.includes('Onda 2'));
});
