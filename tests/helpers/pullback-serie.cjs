// Série diária sintética: tendência de alta, impulso de 8 candles e correção de 5 candles menores e com menos volume.
function seriePullback(precoFinal = 30, { barrasCorrecao = 5, quedaPorCandle = 0.012 } = {}) {
  const dia0 = Date.parse('2026-06-01T13:00:00Z');
  const cs = []; let px = 20;
  for (let i = 0; i < 200; i++) {
    const o = px, c = px * (1 + 0.0012 + (i % 5 === 0 ? -0.006 : 0.002));
    cs.push({ t: dia0 + i * 86400000, o, h: Math.max(o, c) * 1.006, l: Math.min(o, c) * 0.994, c, v: 1e6 }); px = c;
  }
  for (let i = 0; i < 8; i++) { const o = px, c = px * 1.015; cs.push({ t: dia0 + cs.length * 86400000, o, h: c * 1.004, l: o * 0.997, c, v: 2e6 }); px = c; }
  for (let i = 0; i < barrasCorrecao; i++) { const o = px, c = px * (1 - quedaPorCandle); cs.push({ t: dia0 + cs.length * 86400000, o, h: o * 1.002, l: c * 0.997, c, v: 8e5 }); px = c; }
  const f = precoFinal / px;
  return cs.map((x) => ({ ...x, o: x.o * f, h: x.h * f, l: x.l * f, c: x.c * f }));
}
module.exports = { seriePullback };

// v1291: espelho da série de compra (tendência de baixa, queda e repique fraco).
function seriePullbackVenda(precoFinal = 30, opts = {}) {
  const base = seriePullback(100, opts);
  const K = 200; // reflete os preços em torno de K/2 mantendo tudo positivo
  const esp = base.map((x) => ({ t: x.t, o: K - x.o, h: K - x.l, l: K - x.h, c: K - x.c, v: x.v }));
  const f = precoFinal / esp[esp.length - 1].c;
  return esp.map((x) => ({ ...x, o: x.o * f, h: x.h * f, l: x.l * f, c: x.c * f }));
}
module.exports.seriePullbackVenda = seriePullbackVenda;
