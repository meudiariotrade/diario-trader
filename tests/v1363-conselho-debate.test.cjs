const test = require('node:test');
const assert = require('node:assert/strict');
const debate = require('../src/shared/conselho-debate-v1363.js');

test('v1363: memoriaReflexiva calcula acerto, P&L, lições e anti-tilt por ativo', () => {
  const trades = [
    { d: '2026-12-06', ativo: 'PETR4', res: -350, erro: 'Comprei rompimento esticado sem volume' },
    { d: '2026-12-05', ativo: 'VALE3', res: -200, erro: 'Stop curto demais' },
    { d: '2026-12-04', ativo: 'PETR4', res: 620, nota: 'Pullback limpo na MM20' },
  ];
  const m = debate.memoriaReflexiva('petr4', trades);
  assert.equal(m.nAtivo, 2);
  assert.equal(m.winsAtivo, 1);
  assert.equal(m.acertoPct, 50);
  assert.equal(m.pnlAtivo, 270);
  assert.equal(m.stopsSeguidos, 2);
  assert.equal(m.antiTilt, true);
  assert.equal(m.licoes.length, 2);
});

test('v1363: avaliarComiteRisco aplica poder de veto quando acumula concentração + anti-tilt + evento macro', () => {
  const agora = Date.parse('2026-12-07T12:00:00Z');
  const r = debate.avaliarComiteRisco({
    ticker: 'PETR4',
    setor: 'Petróleo',
    carteiraPos: [{ tk: 'PETR4', setor: 'Petróleo', peso: 14 }],
    trades: [
      { d: '2026-12-06', ativo: 'PETR4', res: -100 },
      { d: '2026-12-05', ativo: 'PETR4', res: -100 },
      { d: '2026-12-04', ativo: 'PETR4', res: -100 },
    ],
    sentimento: { b3: { valor: 18 } },
    agendaEvs: [{ t: 'Decisão do Copom (Selic)', em: '2026-12-08T21:30:00Z', imp: 1 }],
    agoraMs: agora,
  });
  assert.equal(r.vereditoRisco, 'VETADO / AGUARDAR');
  assert.ok(r.alertas.some((a) => /Anti-Tilt/i.test(a)));
  assert.ok(r.alertas.some((a) => /Copom/i.test(a)));
  assert.ok(r.alertas.some((a) => /Medo Extremo/i.test(a)));
});

test('v1363: montarPromptDebate inclui 4 seções obrigatórias (Touro, Urso, Risco e Veredito)', () => {
  const r = debate.avaliarComiteRisco({ ticker: 'ITUB4', carteiraPos: [], trades: [] });
  const p = debate.montarPromptDebate('ITUB4', { ticker: 'ITUB4', empresa: 'Itaú Unibanco', preco: 35.5, nota: 3.4, margem: 18 }, r);
  assert.match(p, /TOURO \(Graham \+ Livermore\)/);
  assert.match(p, /URSO \(Charlie Munger\)/);
  assert.match(p, /COMITÊ DE RISCO \(Poder de Veto\)/);
  assert.match(p, /VEREDITO FINAL/);
  assert.match(p, /MÃO CHEIA/);
});
