const test = require('node:test');
const assert = require('node:assert/strict');
const rc = require('../src/portfolio/risco-carteira.js');

/* candles sintéticos: dias úteis a partir de uma data, fechamento gerado por uma função de retorno */
function gerar(n, retorno, { inicio = '2025-01-02', px = 100, vol = 1e6, hora = 13 } = {}) {
  const out = [];
  let d = new Date(inicio + 'T00:00:00Z'), c = px;
  while (out.length < n) {
    const dow = d.getUTCDay();
    if (dow !== 0 && dow !== 6) {
      if (out.length) c = c * (1 + retorno(out.length));
      out.push([Math.floor(d.getTime() / 1000) + hora * 3600, c, c, c, c, vol]);
    }
    d = new Date(d.getTime() + 864e5);
  }
  return out;
}
const onda = (a, f, fase = 0) => (i) => a * Math.sin(i * f + fase);

test('v1434 exposição: agrupa por ativo, setor, país, moeda e classe e alerta concentração', () => {
  const e = rc.exposicao([
    { tk: 'PETR4', cl: 'acao', mk: 'BR', v: 50000, setor: 'Petróleo' },
    { tk: 'PRIO3', cl: 'acao', mk: 'BR', v: 20000, setor: 'Petróleo' },
    { tk: 'AAPL', cl: 'acao_ext', mk: 'US', v: 15000, setor: 'Tecnologia' },
    { tk: 'BTC', cl: 'cripto', mk: 'CR', v: 10000 },
    { tk: 'TESOURO IPCA 2035', cl: 'tesouro', mk: 'BR', v: 5000 },
  ]);
  assert.equal(e.n, 5);
  assert.equal(e.total, 100000);
  assert.deepEqual(e.top1, { tk: 'PETR4', peso: 50 });
  assert.equal(e.top3, 85);
  assert.equal(e.usdPct, 25);
  assert.deepEqual(e.porSetor[0], ['Petróleo', 70]);
  assert.deepEqual(e.porPais.find(([k]) => k === 'EUA'), ['EUA', 15]);
  assert.deepEqual(e.porPais.find(([k]) => k === 'Global (cripto)'), ['Global (cripto)', 10]);
  assert.ok(e.alertas.some((a) => a.tipo === 'concentracao' && /PETR4/.test(a.texto)));
  assert.ok(e.alertas.some((a) => a.tipo === 'setor' && /Petróleo/.test(a.texto)));
});

test('v1434 classificação: BDR é exposição ao dólar sem conversão; cripto fora da lista não tem série', () => {
  assert.equal(rc.classificar({ tk: 'AAPL34', cl: 'bdr' }).moeda, 'USD');
  assert.equal(rc.classificar({ tk: 'AAPL34', cl: 'bdr' }).converte, false);
  assert.equal(rc.classificar({ tk: 'AAPL', mk: 'US' }).converte, true);
  assert.equal(rc.classificar({ tk: 'ADA', cl: 'cripto' }).serie, false);
  assert.equal(rc.classificar({ tk: 'ETH', cl: 'cripto' }).serie, true);
  assert.equal(rc.classificar({ tk: 'CDB X', cl: 'rf' }).serie, false);
});

test('v1434 dia do pregão: câmbio às 23:00 UTC e cripto às 00:00 UTC caem no dia certo', () => {
  assert.equal(rc.diaDe(Date.UTC(2026, 0, 5, 23) / 1000), '2026-01-06'); // barra do BRL=X do dia 6 carimbada 23:00 do dia 5
  assert.equal(rc.diaDe(Date.UTC(2026, 0, 6, 0) / 1000), '2026-01-06');
  assert.equal(rc.diaDe(Date.UTC(2026, 0, 6, 13) / 1000), '2026-01-06');
});

test('v1434 métricas: VaR, CVaR, vol, drawdown, correlação, contribuição ao risco e cobertura', () => {
  const pos = [
    { tk: 'PETR4', cl: 'acao', mk: 'BR', v: 40000 },
    { tk: 'PRIO3', cl: 'acao', mk: 'BR', v: 30000 },
    { tk: 'TAEE11', cl: 'acao', mk: 'BR', v: 20000 },
    { tk: 'TESOURO SELIC', cl: 'tesouro', v: 10000 },
  ];
  const series = {
    PETR4: gerar(300, onda(0.02, 0.7)),
    PRIO3: gerar(300, onda(0.025, 0.7)), // mesma onda: correlação ~1
    TAEE11: gerar(300, onda(0.005, 1.9, 1)),
  };
  const m = rc.metricas({ pos, series });
  assert.equal(m.erro, undefined);
  assert.equal(m.amostra, 252);
  assert.equal(m.n, 3);
  assert.equal(m.coberturaPct, 90);
  assert.deepEqual(m.semSerie, ['TESOURO SELIC']);
  assert.ok(m.var95Pct > 0 && m.cvar95Pct >= m.var95Pct);
  assert.ok(m.var95 > 0 && m.var95 < 90000);
  assert.ok(m.volCarteira > 0);
  assert.ok(m.drawdown.pct < 0 && m.drawdown.pico <= m.drawdown.vale);
  assert.ok(m.pares.some(([a, b, c]) => a === 'PETR4' && b === 'PRIO3' && c >= 0.99));
  const prio = m.ativos.find((a) => a.tk === 'PRIO3');
  assert.ok(prio.pesoRisco > prio.pesoValor, 'ativo mais volátil pesa mais no risco que no valor');
  const somaRisco = m.ativos.reduce((s, a) => s + a.pesoRisco, 0);
  assert.ok(Math.abs(somaRisco - 100) < 0.1, 'contribuições somam 100%');
  assert.ok(m.alertas.some((a) => a.tipo === 'correlacao'));
  assert.equal(m.retornos.length, 252);
  assert.match(m.base, /sem ajuste por proventos/);
});

test('v1434 métricas: ativo em dólar vira retorno em reais pelo USDBRL do mesmo dia', () => {
  const pos = [{ tk: 'AAPL', cl: 'acao_ext', mk: 'US', v: 10000 }];
  const plano = gerar(200, () => 0);
  const fx = gerar(200, onda(0.01, 0.5), { px: 5, hora: 0 });
  const m = rc.metricas({ pos, series: { AAPL: plano }, fx });
  assert.equal(m.erro, undefined);
  assert.ok(m.volCarteira > 5, 'a vol vem toda do câmbio');
  const s = m.sens.find((x) => x.id === 'dolar');
  assert.ok(Math.abs(s.beta - 1) < 0.01, 'beta ao dólar ~1');
  assert.ok(s.r2 > 0.99);
  /* sem câmbio, não converte nem inventa */
  const sem = rc.metricas({ pos, series: { AAPL: plano } });
  assert.ok(sem.erro);
  assert.deepEqual(sem.semCambio, ['AAPL']);
});

test('v1434 métricas: amostra curta não vira número e ativo recente sai sem derrubar o cálculo', () => {
  const pos = [{ tk: 'PETR4', cl: 'acao', v: 1000 }, { tk: 'NOVO3', cl: 'acao', v: 500 }];
  const m = rc.metricas({ pos, series: { PETR4: gerar(300, onda(0.01, 0.3)), NOVO3: gerar(40, onda(0.01, 0.3)) } });
  assert.equal(m.erro, undefined);
  assert.deepEqual(m.curtas, ['NOVO3']);
  assert.equal(m.n, 1);
  const vazio = rc.metricas({ pos: [{ tk: 'PETR4', cl: 'acao', v: 1000 }], series: { PETR4: gerar(50, onda(0.01, 0.3)) } });
  assert.match(vazio.erro, /Amostra insuficiente/);
});

test('v1434 liquidez: dias para zerar com 20% do volume médio', () => {
  const pos = [{ tk: 'XPTO3', cl: 'acao', v: 1_000_000 }];
  const m = rc.metricas({ pos, series: { XPTO3: gerar(200, onda(0.01, 0.3), { px: 10, vol: 50000 }) } });
  const l = m.liquidez[0];
  assert.ok(l.volumeMedioBRL > 0);
  assert.ok(l.dias > 1);
  assert.ok(m.alertas.some((a) => a.tipo === 'liquidez' && /XPTO3/.test(a.texto)));
});

test('v1434 estresse: usa preço real da janela e marca sem dado quem não existia', () => {
  const pos = [{ tk: 'PETR4', cl: 'acao', v: 6000 }, { tk: 'NOVO3', cl: 'acao', v: 4000 }];
  const barra = (dia, c) => [Date.parse(dia + 'T13:00:00Z') / 1000, c, c, c, c, 1];
  const janelas = {
    covid: {
      series: { PETR4: [barra('2020-02-18', 30), barra('2020-02-19', 30), barra('2020-03-23', 15), barra('2020-03-24', 16)] },
      ibov: [barra('2020-02-19', 116000), barra('2020-03-23', 63000)],
    },
  };
  const est = rc.estresse({ pos, janelas });
  const c = est.find((x) => x.id === 'covid');
  assert.equal(c.pct, -50);
  assert.equal(c.valor, -3000);
  assert.equal(c.coberturaPct, 60);
  assert.deepEqual(c.semDado, ['NOVO3']);
  assert.ok(c.ibovPct < -45);
  const j = est.find((x) => x.id === 'joesley');
  assert.equal(j.pct, null);
  assert.equal(j.coberturaPct, 0);
});

test('v1434 snapshot: avisa salto de volatilidade, novo par correlacionado e mudança no dólar', () => {
  const ant = { em: 1, ate: '2026-11-10', volCarteira: 20, pares: ['A|B'], usdPct: 5 };
  const atual = { em: 2, ate: '2026-12-10', volCarteira: 30, pares: ['A|B', 'C|D'], usdPct: 20 };
  const m = rc.compararSnapshot(atual, ant);
  assert.equal(m.length, 3);
  assert.match(m[0].texto, /20% para 30%/);
  assert.match(m[1].texto, /C e D/);
  assert.match(m[2].texto, /5% para 20%/);
  assert.deepEqual(rc.compararSnapshot(atual, null), []);
});

test('v1434 comitê de risco: par correlacionado e risco oculto do motor aumentam a cautela', () => {
  const cd = require('../src/shared/conselho-debate-v1363.js');
  const riscoCarteira = { ate: '2026-12-09', amostra: 252, pares: [['PETR4', 'PRIO3', 0.82]], ativos: [{ tk: 'PRIO3', pesoValor: 8, pesoRisco: 21 }] };
  const r = cd.avaliarComiteRisco({ ticker: 'PRIO3', carteiraPos: [{ tk: 'PRIO3', peso: 8 }], riscoCarteira });
  assert.ok(r.alertas.some((a) => /anda junto com PETR4/.test(a)));
  assert.ok(r.alertas.some((a) => /responde por 21,0% do risco/.test(a)));
  assert.equal(r.severidade, 2); // 1 pelo peso de 8% + 1 pelo risco da carteira
  assert.deepEqual(r.riscoCarteira.pares, [['PETR4', 0.82]]);
  const sem = cd.avaliarComiteRisco({ ticker: 'PRIO3', carteiraPos: [{ tk: 'PRIO3', peso: 8 }], riscoCarteira: null });
  assert.equal(sem.severidade, 1);
  assert.equal(sem.riscoCarteira, null);
});

test('v1434 Laboratório Quant: estresse fixo lê o valor em reais das posições da carteira (campo v)', () => {
  const ql = require('../src/shared/quant-lab-v1363.js');
  const st = ql.calcularStressECvar([{ tk: 'PETR4', cl: 'acao', v: 10000 }, { tk: 'AAPL', cl: 'acao_ext', v: 5000 }]);
  assert.equal(st.total, 15000);
  assert.ok(st.cenarios.every((c) => c.impacto !== 0));
});
