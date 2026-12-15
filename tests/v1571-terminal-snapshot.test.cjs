const test = require('node:test');
const assert = require('node:assert/strict');
const Snap = require('../src/shared/terminal-snapshot-v1571.js');

test('v1571: dado ausente nunca vira zero e zero real e preservado', () => {
  const now = Date.parse('2026-12-15T15:00:00Z');
  for (const vazio of [null, undefined, '', NaN]) {
    const s = Snap.avaliarSinal(vazio, { agoraMs: now, ts: now, fonte: 'teste' });
    assert.equal(s.disponivel, false);
    assert.equal(s.valido, false);
    assert.equal(s.valor, null);
    assert.equal(s.motivo, 'indisponivel');
  }
  const zeroReal = Snap.avaliarSinal(0, { agoraMs: now, ts: now, fonte: 'teste' });
  assert.equal(zeroReal.disponivel, true);
  assert.equal(zeroReal.valido, true);
  assert.equal(zeroReal.valor, 0);
});

test('v1571: dado vencido e marcado explicitamente como vencido e invalido', () => {
  const now = Date.parse('2026-12-15T15:00:00Z');
  const antigo = Date.parse('2026-12-15T13:00:00Z'); // 2h atras (> 20m TTL.AO_VIVO)
  const s = Snap.avaliarSinal(105.92, {
    agoraMs: now,
    ts: antigo,
    ttlMs: Snap.TTL.AO_VIVO,
    fonte: 'Cloudflare /v1/macro'
  });
  assert.equal(s.disponivel, true);
  assert.equal(s.vencido, true);
  assert.equal(s.valido, false);
  assert.equal(s.motivo, 'vencido');
  assert.equal(s.valor, 105.92);
});

test('v1571: fontes divergentes e timestamps diferentes escolhem mais recente e registram divergencia', () => {
  const now = Date.parse('2026-12-15T15:00:00Z');
  const tsVelho = '2026-12-14T18:00:00Z';
  const tsNovo = '2026-12-15T14:55:00Z';
  const a = Snap.avaliarSinal(13.25, { agoraMs: now, ts: tsVelho, ttlMs: Snap.TTL.OFICIAL, fonte: 'macro-fiscal.json' });
  const b = Snap.avaliarSinal(13.75, { agoraMs: now, ts: tsNovo, ttlMs: Snap.TTL.OFICIAL, fonte: 'Cloudflare /v1/juros' });
  const rec = Snap.reconciliarFontes(a, b, { tolerancia: 0.01 });
  assert.equal(rec.valor, 13.75);
  assert.equal(rec.fonte, 'Cloudflare /v1/juros');
  assert.equal(rec.divergente, true);
  assert.equal(rec.divergencia.valorA, 13.25);
  assert.equal(rec.divergencia.valorB, 13.75);
});

test('v1571: normalizarSnapshot preserva metadados, indisponibilidade e resumo sem zeros falsos', () => {
  const now = Date.parse('2026-12-15T15:00:00Z');
  const snap = Snap.normalizarSnapshot({
    cotFx: { consultadoEm: '2026-12-15T14:55:00Z', itens: [{ s: 'DXY', p: 105.92, v: 0.12 }] },
    cotIdx: { consultadoEm: '2026-12-15T14:55:00Z', itens: [{ s: 'SPX', p: 6955.35, v: -0.42 }] },
    cotCmd: { consultadoEm: '2026-12-15T14:55:00Z', itens: [] },
    juros: { consultadoEm: '2026-12-15T14:55:00Z', selic: { v: 13.75, data: '2026-12-15' }, curva: [{ rotulo: 'jan/27', taxa: 13.65 }, { rotulo: 'jan/33', taxa: 14.34 }] },
    arcabouco: { gerado_em: '2026-12-15T14:18:00Z', rtn_mudou: true, termometro_fiscal: { score: 73, faixa: 'Em deterioração', componentes: [{ nome: 'Primário', dado: '-0,4%', score: 70, faixa_pilar: 'Atenção' }] } }
  }, now);

  assert.equal(snap.versao, 'v1571');
  assert.equal(snap.macroGlobal.dxy.valido, true);
  assert.equal(snap.macroGlobal.dxy.valor, 105.92);
  assert.equal(snap.commodities.brent.disponivel, false);
  assert.equal(snap.commodities.brent.valor, null);
  assert.equal(snap.brasil.inclinacaoPb.valor, 69);
  assert.equal(snap.fiscal.rtnMudou, true);
  assert.equal(snap.fiscal.pilares.length, 1);

  const res = snap.resumoCompacto();
  assert.ok(res.linhas.join('\n').includes('Brent: INDISPONÍVEL'));
  assert.ok(res.linhas.join('\n').includes('NOVIDADE RTN'));
});

test('v1572: falha parcial de um Worker nao invalida os demais indicadores', () => {
  const now = Date.parse('2026-12-15T15:00:00Z');
  const snap = Snap.normalizarSnapshot({
    cotFx: { consultadoEm: '2026-12-15T14:58:00Z', itens: [{ s: 'DXY', p: 105.92, v: 0.1 }] },
    cotIdx: { consultadoEm: '2026-12-15T14:58:00Z', itens: [{ s: 'SPX', p: 6955.35, v: -0.42 }] },
    cotCmd: null,
    fluxo: null,
    ewz: null,
    sentimento: { consultadoEm: '2026-12-15T14:58:00Z', b3: { score: 22, label: 'Medo extremo' } },
    juros: { consultadoEm: '2026-12-15T14:55:00Z', selic: { v: 13.75, data: '2026-12-15' }, curva: [{ rotulo: 'jan/27', taxa: 13.65 }] }
  }, now);

  assert.equal(snap.macroGlobal.dxy.valido, true);
  assert.equal(snap.macroGlobal.sp500.valido, true);
  assert.equal(snap.brasil.selic.valido, true);
  assert.equal(snap.sentimento.b3.valido, true);
  assert.equal(snap.commodities.brent.disponivel, false);
  assert.equal(snap.commodities.brent.valor, null);
  assert.equal(snap.fluxo.estrangeiroUltimo.disponivel, false);
  assert.equal(snap.fluxo.ewzSpot.disponivel, false);
  assert.equal(snap.qualidade.sinaisVencidos, 0);
});
