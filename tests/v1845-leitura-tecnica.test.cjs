'use strict';
// v1845: leitura técnica feita pelo app (pivô, OBV, médias, alvos) e o que chega ao Livermore, à síntese, ao chat e à prova.
const test = require('node:test'), assert = require('node:assert/strict'), { withApp } = require('./helpers/app.cjs');
const T = require('../src/shared/leitura-tecnica-v1845.js'), A = require('../src/shared/analista-contas-v1833.js'), V = require('../cloudflare/diario-screeners/prova/velas.json').ativos;
const AG = { agora: '2027-01-02T12:00:00Z' }, PROIBIDO = /chance|probabilidade|garant|NaN|undefined|null|Infinity/i, ler = (t) => T.ler(t, V[t], AG), perto = (a, b, t = 0.011) => assert.ok(Math.abs(a - b) <= t, a + ' × ' + b);
/** Série feita à mão: fundo em 10, topo em 12, fundo em 11 e volta. vol: volume de cada candle a partir do fundo C. */
function serie(fim, vol) {
  const c = [...Array(60).fill(0).map((_, i) => 16 - i * 0.1), 10.05, 10.5, 11, 11.5, 11.95, 11.6, 11.3, 11.05, 11.3, 11.6, ...fim], d0 = Date.parse('2026-06-01T12:00:00Z'); let dia = 0;
  return c.map((x, i) => { let d; do d = new Date(d0 + 864e5 * dia++); while ([0, 6].includes(d.getUTCDay())); return [d / 1000, x, x + 0.05, x - 0.05, x, i >= 65 && i <= 67 ? 100 : i > 67 ? vol : 1000]; });
}
test('pivô feito à mão: gatilho no topo, stop no fundo e alvos de 61,8%, 100% e 161,8%', () => {
  const arm = T.ler('TEST3', serie([11.7], 1000), AG).quadros.diario.pivos.find((p) => p.lado === 'alta'); assert.equal(arm.estado, 'armado'); perto(arm.gatilho, 12); perto(arm.stop, 11); assert.deepEqual(arm.alvos.map((a) => a.preco), [12.62, 13, 13.62]);
  const forte = T.ler('TEST3', serie([11.7, 12.3], 1000), AG).quadros.diario.pivos.find((p) => p.lado === 'alta'); assert.equal(forte.estado, 'rompido'); assert.equal(forte.obv.confirma, true); assert.equal(forte.alvos[0].atingido, false);
  const fraco = T.ler('TEST3', serie([11.7, 12.3], 50), AG).quadros.diario.pivos.find((p) => p.lado === 'alta'); assert.equal(fraco.estado, 'rompido'); assert.equal(fraco.obv.estado, 'nao_rompeu'); assert.equal(fraco.obv.confirma, false);
  assert.equal(T.ler('TEST3', serie([11.7, 10.9], 1000), AG).quadros.diario.pivos.some((p) => p.lado === 'alta'), false, 'perdeu o fundo: o pivô cai'); assert.equal(T.ler('X', V.PETR4.slice(-40), AG), null); assert.equal(T.ler('X', null), null);
});
test('13 empresas com candles reais: níveis e votos refeitos aqui, e nenhum texto promete', () => {
  for (const [t, v] of Object.entries(V)) {
    const l = ler(t), u = v.at(-1); perto(l.preco, u[4]); for (const m of l.medias) perto(m.valor, v.slice(-m.n).reduce((a, x) => a + x[4], 0) / m.n, 0.02);
    const q = Object.values(l.votos), a = q.filter((x) => x > 0).length, z = q.filter((x) => x < 0).length; assert.equal(l.lado, a >= 2 && !z ? 'alta' : z >= 2 && !a ? 'baixa' : 'misto', t);
    for (const p of [l.quadros.diario, l.quadros.semanal].flatMap((x) => x.pivos)) { const d = p.lado === 'alta' ? 1 : -1; assert.ok(d * (p.gatilho - p.stop) > 0 && d * (p.C.preco - p.A.preco) > 0, t); [0.618, 1, 1.618].forEach((r, i) => perto(p.alvos[i].preco, Math.max(0.01, p.gatilho + (p.gatilho - p.stop) * r), 0.03)); }
    const s = T.servidor(l, null); assert.ok(s.leitura.length < 2200, t); assert.doesNotMatch(T.texto(l, null) + T.html([{ l, j: null }]), PROIBIDO, t);
  }
});
test('gráfico e fundamentos: concordam, brigam, sem acordo e sem ficha', () => {
  const l = (lado) => ({ ...ler('PETR4'), lado }), bom = { nota: 75, roe: 18, justo: 60, preco: 40 }, ruim = { nota: 30, roe: 3, justo: 30, preco: 40 }, j = (x, f) => T.juntar(l(x), f).estado;
  assert.deepEqual([j('alta', bom), j('baixa', ruim), j('baixa', bom), j('alta', ruim), j('misto', bom), j('alta', { nota: 50, roe: 12, justo: 41, preco: 40 }), j('alta', null)], ['concordam_alta', 'concordam_baixa', 'brigam', 'brigam', 'sem_acordo', 'sem_acordo', 'sem_ficha']);
});
test('1 ponto de juro tem conta própria', () => {
  const a = require('../cloudflare/diario-screeners/prova/base.json').ativos.MOVI3, e = A.comHipoteses(A.analisar({ tri: a.tri, cap: a.m.valor_mercado_brl, fcfYield: a.m.fcf_yield, ke: 17.25, inflacao: 5.38, roe: a.m.roe }), { cap: a.m.valor_mercado_brl, pl: a.m.pl, dy: a.m.dividend_yield }).e_se.frase;
  const m = e.match(/1 ponto tira (\d+)% do lucro[^;]*; 2 pontos, (\d+)%; 3 pontos, (\d+)%/); assert.ok(m, e); assert.ok(+m[1] < +m[2] && +m[2] <= +m[3]);
});
test('Conselho: o Livermore recebe o gráfico, os outros não, e a síntese recebe o cruzamento', async () => {
  const C = await import('../cloudflare/diario-screeners/conselho-partes-v1831.mjs'), I = await import('../cloudflare/diario-screeners/aurea-investigacao-v1407.mjs'), l = ler('VALE3'), tec = [T.servidor(l, T.juntar(l, { nota: 75, roe: 18, justo: 120, preco: l.preco }))];
  const ctx = { pergunta: 'x', perfis: [{ ticker: 'VALE3', contas_de_analista: { origem: 'x' } }], finalistas: [{ ticker: 'VALE3' }], tecnica: tec }, d = (id) => C.dadosDoConselheiroV1831(id, ctx);
  assert.match(d('livermore').empresas[0].leitura_tecnica.leitura, /Pivô de baixa/); assert.equal(d('livermore').empresas[0].contas_de_analista, undefined); assert.equal(d('graham').empresas[0].leitura_tecnica, undefined); assert.match(d('sintese').empresas[0].leitura_tecnica.grafico_x_fundamentos, /^Brigam/);
  assert.match(C.promptParecerV1831('livermore', d('livermore')), /LEITURA DO GRÁFICO/); assert.doesNotMatch(C.promptParecerV1831('graham', d('graham')), /LEITURA DO GRÁFICO/);
  assert.deepEqual(C.normalizarTecnicaV1845([{ ticker: '<b>', lado: 'alta' }, { ticker: 'VALE3', lado: 'sobe', data: '2026-12-30', leitura: 'x'.repeat(90) }, { ...tec[0], ticker: 'petr4' }, tec[0], tec[0]]).map((x) => x.ticker), ['PETR4', 'VALE3']); assert.deepEqual(C.normalizarTecnicaV1845(null), []);
  const s = (tecnica) => I.selecionarEspecialistasV1407({ pergunta: 'vale a pena?', finalistas: [{ ticker: 'VALE3' }], tecnica }); assert.ok(s(true).includes('livermore')); assert.ok(s(false).every((x) => s(true).includes(x)), 'ninguém perde a vaga');
});
test('prova técnica: 8 casos no fim, feitos dos candles congelados, com nota própria', async () => {
  const P = require('../cloudflare/diario-screeners/prova/prova.json').casos.slice(24), G = require('../cloudflare/diario-screeners/prova/gabarito.json').casos; assert.deepEqual(P.map((c) => c.id), ['t1', 't2', 't3', 't4', 't5', 't6', 't7', 't8']);
  for (const c of P) { assert.equal(c.lente, 'livermore'); assert.equal(G[c.id].nivel, 'tecnica'); for (const x of c.ctx.tecnica) assert.equal(x.leitura, T.servidor(ler(x.ticker)).leitura, c.id); assert.doesNotMatch(JSON.stringify(c), /gabarito|resposta_certa/); }
  assert.equal(P.filter((c) => G[c.id].grupo === 'reserva').length, 3);
});
test('no app: cartão na resposta do chat, sem passar da tela', { timeout: 120000 }, async () => withApp(async (b, base) => {
  for (const [w, h] of [[390, 844], [1440, 900]]) {
    const p = await b.newPage({ viewport: { width: w, height: h } }); await p.route('https://**', (r) => r.abort()); await p.goto(base + '/?demo=1'); await p.waitForFunction(() => window.DIARIO_PRONTO === true);
    const r = await p.evaluate((rows) => { const dos = { ticker: 'VALE3', _candles: rows, _moeda: 'R$' }, x = aureaTecnicaV1845(dos, [{ ticker: 'VALE3', nota: 75, preco: 60, itens: [{ k: 'roe', v: 18 }], precoJusto: { justo: 90 } }]); ECO.resp = null; const d = document.createElement('div'); d.innerHTML = ecoResp({ id: 'x', q: 'Analise VALE3', r: { titulo: 'VALE3', resumo: 'x', leitura_tecnica_v1845: [x] } }); document.querySelector('#app').prepend(d); const c = d.querySelector('[data-leitura-tecnica="VALE3"]'); return { texto: c?.innerText || '', larg: d.scrollWidth - d.clientWidth, est: x?.j?.estado, pede: [aureaPedeTecnicaV1845('Analise VALE3', {}), aureaPedeTecnicaV1845('Qual o ROE da VALE3?', {})] }; }, V.VALE3);
    assert.match(r.texto, /Stop/); assert.match(r.texto, /Alvo 161,8%/); assert.match(r.texto, /Confirma:/); assert.ok(r.larg <= 1); assert.equal(r.est, 'brigam'); assert.deepEqual(r.pede, [true, false]); await p.close();
  }
}));
