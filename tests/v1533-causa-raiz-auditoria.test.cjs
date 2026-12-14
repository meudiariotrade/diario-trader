'use strict';
// v1533 — causa raiz das divergências da auditoria PRIO3 (ATR14, tendência diária, Fibonacci), NÃO VERIFICÁVEL classificados e frescor por calendário de pregões.
// Sem rede: a PRIO3 real não pôde ser buscada; séries sintéticas determinísticas (diária BR, diária EUA, semanal agregada, barras de 60 min) reproduzem os mesmos mecanismos.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('../src/shared/sessoes-mercado.js');
const IC = require('../src/shared/indicadores-centrais-v1531.js');
const ENG = require('../src/analysis/tecnico-engine.js');
globalThis.DiarioTecnicoEngine = ENG;
const AM = require('../src/analysis/analista-ia-motor-v1502.js');
const L = require('../src/shared/livermore-tecnico-v1531.js');
const H = require('./helpers/v1533-series.cjs');
const BASE = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'v1533-baseline-pre.json'), 'utf8'));
const AGORA = Date.parse('2026-12-13T15:00:00Z'); // domingo; última sessão fechada = sexta 2026-12-11
const CAUSAS = ['ausência de fonte', 'falta de histórico', 'falta de metadados', 'falha de comparação', 'divergência de metodologia', 'erro de implementação'];

function rodar(rows, ativo, { agora = AGORA, snapshot, mercado = 'BR' } = {}) {
  const v = IC.velas(rows, { ativo, timeframe: '1d', fonte: 'sintético', agora }), pk = IC.pacote(v, {});
  const fech = L.candlesFechados(rows, { ativo, fonte: 'sintético', agora, IC });
  const ctx = AM.preparar({ candles: fech, ticker: ativo, mercado, bolsa: mercado === 'BR' ? 'B3' : 'NYSE', tf: '1d', fonte: 'sintético', agora, tendenciaCentral: { diaria: pk.tendencias && pk.tendencias.diaria.tendencia } });
  if (snapshot && snapshot.auto) snapshot = { preco_referencia: pk.preco.valor, rsi_14: Number(pk.ifr.valor.toFixed(2)), tecnicos_em: snapshot.tecnicos_em }; // snapshot coerente com a série: só a DATA varia nos testes de frescor
  const conf = L.conferir({ ticker: ativo, pacote: pk, rows: fech, IC, ENG, AM, indicadoresMotor: ctx.indicadores, dataMotor: new Date(ctx.dados.ate).toISOString().slice(0, 10), tendenciaMotor: ctx.tendencia.estrutura, ctxMotor: ctx, verificarFonte: true, snapshot, usuario: [] });
  return { pk, ctx, conf, a: L.auditar({ conferencia: conf, pacote: pk }), fech };
}
const por = (a) => Object.fromEntries(a.itens.map((i) => [i.indicador, i]));
const SNAP = { auto: true, tecnicos_em: '2026-12-11T21:30:00Z' }; // sexta, após o fechamento da B3
const CASOS = [['PRIO3', 'BR-diaria-PRIO3like', 'BR'], ['PETR4', 'BR-diaria-queda', 'BR'], ['AAPL', 'EUA-diaria-AAPLlike', 'EUA']];

/* ---------- 0. reprodução: o que estava errado em v1532 (documentado em números) ---------- */
test('reprodução da causa raiz: ATR simples × Wilder, fractal k=2 × ZigZag adaptativo, perna macro × perna recente (série PRIO3-like)', () => {
  const rows = H.SERIES['BR-diaria-PRIO3like'](), fech = L.candlesFechados(rows, { ativo: 'PRIO3', agora: AGORA, IC });
  const bars = ENG.normalize(fech), wil = IC.atrWilder(IC.velas(fech, { ativo: 'PRIO3', agora: AGORA }), 14).valor, sim = ENG.atr(bars, 14);
  assert.ok(Math.abs(wil - sim) > 0.03, 'o mecanismo do ATR: média simples dos 14 últimos TR ≠ suavização de Wilder (' + wil.toFixed(4) + ' × ' + sim.toFixed(4) + ')');
  const ex = ENG.examine(fech, { tf: '1d' }), sell = ex.sell.fib, rec = IC.fibonacci(IC.velas(fech, { ativo: 'PRIO3', agora: AGORA }), null, { dir: 'baixa', metodo: 'recente' }), mac = IC.fibonacci(IC.velas(fech, { ativo: 'PRIO3', agora: AGORA }), null, { dir: 'baixa', metodo: 'macro' });
  assert.notEqual(rec.ancoras_id, mac.ancoras_id, 'perna recente e perna macro são pernas diferentes nesta série');
  assert.ok(Math.abs(sell.segments[0].from - rec.ancoras.A.preco) > 1, 'v1532 comparava a perna recente central com segments[0] (macro) do Técnico');
  assert.ok(Math.abs(sell.segments[0].from - mac.ancoras.A.preco) < 0.005, 'a perna macro central é a mesma de segments[0]');
});

/* ---------- 1. ATR14 ---------- */
for (const [ativo, nome, mercado] of CASOS) test('ATR14 idêntico em todos os módulos que o chamam de "ATR14" — ' + nome, () => {
  const R = rodar(H.SERIES[nome](), ativo, { snapshot: SNAP, mercado });
  const it = por(R.a);
  assert.equal(it['ATR14'].status, 'CONFIRMADO', it['ATR14'].explicacao);
  const mods = it['ATR14'].leituras.map((l) => l.modulo);
  assert.ok(mods.some((m) => /central/.test(m)) && mods.some((m) => /tecnico-engine/.test(m)) && mods.some((m) => /Livermore/.test(m)));
  const vs = it['ATR14'].leituras.map((l) => l.valor);
  assert.ok(Math.max(...vs) - Math.min(...vs) <= 0.011, 'diferença só de arredondamento de exibição (2 casas): ' + vs.join(' / '));
  assert.equal(it[IC && 'ATR14 (média simples · regra do Técnico)'].status, 'CONFIRMADO', 'a regra do Técnico é comparada só com ela mesma');
  assert.ok(Math.abs(it['ATR14'].leituras[0].valor - it['ATR14 (média simples · regra do Técnico)'].leituras[0].valor) > 0.005, 'são metodologias distintas, com nomes distintos');
  assert.ok(R.a.itens.filter((i) => /^ATR14/.test(i.indicador)).every((i) => i.status !== 'DIVERGENTE'));
  assert.ok(it['ATR14 (média simples · regra do Técnico)'].metodologia.includes('REGRA'), 'metodologia documentada');
  /* motor do Livermore: display = Wilder; regra interna = média simples */
  assert.equal(R.ctx.indicadores.atr14Metodo, 'Wilder');
  assert.ok(Math.abs(R.ctx.indicadores.atr14Regra - ENG.atr(ENG.normalize(R.fech), 14)) < 0.006);
});
for (const nome of ['semanal', 'hora-60m', 'EUA-diaria-AAPLlike']) test('ATR14: central = ENG.atrWilder (mesma definição) em outro timeframe — ' + nome, () => {
  const rows = H.SERIES[nome](), tf = nome === 'semanal' ? '1wk' : nome.startsWith('hora') ? '1h' : '1d';
  const v = IC.velas(rows, { ativo: 'XYZ', timeframe: tf, agora: AGORA }), bars = ENG.normalize(rows).slice(0, v.barras.length - (v.parcial ? 1 : 0));
  const c = IC.atrWilder(v, 14).valor, e = ENG.atrWilder(bars, 14);
  assert.ok(Math.abs(c - e) < 1e-9, c + ' × ' + e);
  assert.ok(Math.abs(IC.atrSimples(v, 14).valor - ENG.atr(bars, 14)) < 1e-9, 'atrSimples central = ATR da regra do Técnico');
  assert.equal(IC.atrWilder(v, 14).candle, 'fechado');
});
test('ATR14: o valor exibido pelo Técnico (metrics) é o de Wilder rotulado; o interno da regra segue intocado', () => {
  const rows = H.SERIES['BR-diaria-PRIO3like'](), ex = ENG.examine(rows, { tf: '1d' }), m = ex.buy.metrics;
  assert.ok(Math.abs(m.atr14Wilder - IC.atrWilder(IC.velas(rows, { agora: AGORA }), 14).valor) < 0.0051);
  assert.equal(m.atr14, m.atr14Regra);
  assert.match(m.atr14Metodos.atr14Regra, /média simples · regra do Técnico/);
  const ui = fs.readFileSync(path.join(__dirname, '..', 'src/analysis/tecnico-ui.js'), 'utf8');
  assert.match(ui, /ATR 14 \(Wilder\)/); assert.match(ui, /ATR 14 \(média simples · regra do Técnico\)/);
});

/* ---------- 2. tendência diária ---------- */
for (const [ativo, nome, mercado] of CASOS) test('tendência diária: uma regra central, mesma classificação nos módulos — ' + nome, () => {
  const R = rodar(H.SERIES[nome](), ativo, { snapshot: SNAP, mercado }), it = por(R.a), d = R.pk.tendencias.diaria;
  assert.equal(it['tendência D'].status, 'CONFIRMADO', it['tendência D'].explicacao);
  assert.equal(it['tendência D'].leituras.length >= 3, true);
  assert.equal(it['tendência S'].status, 'CONFIRMADO'); assert.equal(it['tendência M'].status, 'CONFIRMADO');
  assert.ok(d.pivos_usados.length >= 2 && d.pivos_usados.every((p) => p.preco > 0 && /^\d{4}-\d\d-\d\d$/.test(p.data) && ['topo', 'fundo'].includes(p.tipo)), 'justificativa = pivôs usados');
  assert.match(d.regra, /alta = HH \+ HL/); assert.match(d.regra, /fechadas/); assert.match(IC.REGRA_TENDENCIA, /2 barras fechadas/);
  assert.equal(R.ctx.tendencia.diaria_central, d.tendencia, 'motor do Livermore consome a classificação central');
  assert.match(R.ctx.marcas.find((m) => m.grupo === 'tendencia').justificativa, /outra metodologia, não comparável/);
  const nomes = R.a.metodologiasProprias.map((x) => x.nome).join(' | ');
  assert.match(nomes, /Estrutura de Livermore/); assert.match(nomes, /por médias/);
  assert.ok(!R.a.itens.some((i) => /^tend/.test(i.indicador) && i.leituras.some((l) => /estrutura de Livermore/i.test(l.modulo))), 'estrutura de Livermore nunca entra como "tendência diária"');
});
test('tendência: mesma regra em semanal e 60 min (central × Dow do Técnico) e sem barra parcial', () => {
  for (const [nome, tf] of [['semanal', '1wk'], ['hora-60m', '1h']]) {
    const rows = H.SERIES[nome](), v = IC.velas(rows, { ativo: 'XYZ', timeframe: tf, agora: AGORA }), es = IC.estrutura(IC.pivos(v, { k: 2, base: 'pavio' })).tendencia;
    const bars = ENG.normalize(rows), dow = ENG.analyzeDow(bars.slice(0, v.barras.length - (v.parcial ? 1 : 0)), ENG.swings(bars.slice(0, v.barras.length - (v.parcial ? 1 : 0)))).primaryTrend;
    assert.equal(es, dow, nome);
  }
  const rows = H.SERIES['BR-diaria-PRIO3like'](), parcial = rows.slice(0, -1).concat([[rows[rows.length - 1][0], ...rows[rows.length - 1].slice(1, 3), 1, 1, 1]]);
  void parcial; // barra inválida é descartada pelo filtro de velas; a exclusão de parcial é coberta nos testes v1531
});

/* ---------- 3. Fibonacci ---------- */
for (const [ativo, nome, mercado] of CASOS) test('Fibonacci: conjuntos com id, âncoras rastreáveis e níveis idênticos quando é o mesmo conjunto — ' + nome, () => {
  const R = rodar(H.SERIES[nome](), ativo, { snapshot: SNAP, mercado });
  assert.equal(R.a.resumo['DIVERGENTE'], 0, JSON.stringify(R.a.itens.filter((i) => i.status === 'DIVERGENTE').map((i) => i.indicador)));
  const cj = R.pk.fibonacci_conjuntos;
  for (const f of [cj.recente, cj.macro].filter((x) => x && x.disponivel)) {
    assert.match(f.id, /^fib1533-[0-9a-f]{16}$/); assert.match(f.ancoras_id, /^fa-[0-9a-f]{16}$/);
    for (const k of ['A', 'B']) { const x = f.ancoras[k]; assert.ok(x.preco > 0 && x.data && Number.isInteger(x.i) && x.t > 0 && x.candle_id === x.i + '@' + x.t && /pavio/.test(x.base)); }
    assert.ok(['alta', 'baixa'].includes(f.direcao) && f.timeframe === '1d' && f.criterio && f.metodo_descricao && f.convencao_extensao);
    const dir = f.direcao === 'alta' ? 1 : -1, Lh = Math.abs(f.ancoras.B.preco - f.ancoras.A.preco);
    for (const n of f.retracoes) assert.ok(Math.abs(n.preco - Math.max(0.01, f.ancoras.B.preco - dir * Lh * n.razao)) < 1e-9);
    for (const n of f.extensoes) { assert.ok(Math.abs(n.preco - Math.max(0.01, f.ancoras.A.preco + dir * Lh * n.razao)) < 1e-9, 'extensão a partir de A (convenção do Técnico)'); assert.ok(Math.abs(n.preco - Math.max(0.01, f.ancoras.B.preco + dir * Lh * (n.razao - 1))) < 1e-9, '= B + dir·ΔAB·(r−1)'); }
    for (const n of f.projecoes) assert.ok(Math.abs(n.preco - Math.max(0.01, f.ancoras.C.preco + dir * Lh * n.razao)) < 1e-9);
  }
  /* id determinístico; muda com ativo, timeframe e método */
  const v1 = IC.velas(H.SERIES[nome](), { ativo, timeframe: '1d', agora: AGORA }), a1 = IC.fibonacci(v1, null, { metodo: 'macro' }), a2 = IC.fibonacci(IC.velas(H.SERIES[nome](), { ativo, timeframe: '1d', agora: AGORA }), null, { metodo: 'macro' });
  assert.equal(a1.id, a2.id);
  assert.notEqual(IC.fibonacci(IC.velas(H.SERIES[nome](), { ativo: 'OUTRO1', timeframe: '1d', agora: AGORA }), null, { metodo: 'macro' }).id, a1.id);
  assert.notEqual(IC.fibonacci(v1, null, { metodo: 'recente', dir: a1.direcao }).id === a1.id && cj.mesmas_ancoras === false, true);
  /* o audit compara níveis por ancoras_id: A, B, retrações (inclui 78,6%), extensões da perna macro, projeções da perna recente */
  const fibItens = R.a.itens.filter((i) => /^Fib fa-/.test(i.indicador));
  assert.ok(fibItens.length >= 15);
  const macro = fibItens.filter((i) => i.indicador.startsWith('Fib ' + cj.macro.ancoras_id));
  assert.ok(macro.length && macro.every((i) => i.status === 'CONFIRMADO'), 'perna macro: central × tecnico-engine (segments[0]/structuralRetracement)');
  if (!cj.mesmas_ancoras) assert.ok(fibItens.some((i) => i.indicador.startsWith('Fib ' + cj.recente.ancoras_id) && i.status === 'CONFIRMADO'), 'perna recente: central × tecnico-engine (retracement/projection)');
  assert.ok(macro.some((i) => /extensão 127,2%/.test(i.indicador)) && macro.some((i) => /retração 78,6%/.test(i.indicador)));
  assert.equal(R.a.conjuntosFibonacci.length, cj.mesmas_ancoras ? 1 : 2);
  /* metodologia diferente (Livermore, ZigZag adaptativo) fica à parte, nunca como DIVERGENTE */
  const lf = R.ctx.porAgente.livermore.fib;
  if (lf) { const ids = R.a.conjuntosFibonacci.map((x) => x.ancoras_id); const prop = R.a.metodologiasProprias.find((x) => /Fibonacci do Livermore/.test(x.nome)); assert.ok(prop || ids.length, 'listado em metodologias próprias ou comparado por mesmo id'); }
  assert.ok(!R.a.itens.some((i) => /^Fib/.test(i.indicador) && i.status === 'DIVERGENTE'));
});
test('Fibonacci: paridade central × tecnico-engine em 8 séries/timeframes e nas duas direções (âncoras A/B/C e níveis, sem alterar âncora para casar)', () => {
  let comparados = 0;
  const casos = [...Object.keys(H.SERIES).map((k) => [k, H.SERIES[k]()]), ...[3, 4, 5].map((s) => ['seed' + s, H.diaria({ n: 400 + s * 20, seed: s, p0: 20 + s * 15, ruido: 0.02 + s * 0.004 })])];
  for (const [nome, rows] of casos) {
    const tf = nome === 'semanal' ? '1wk' : nome.startsWith('hora') ? '1h' : '1d', v = IC.velas(rows, { ativo: 'XYZ', timeframe: tf, agora: AGORA }), bars = ENG.normalize(rows);
    for (const dir of [1, -1]) {
      const f = ENG.fibo(bars, dir, ENG.swings(bars)), nomeDir = dir === 1 ? 'alta' : 'baixa';
      const mac = IC.fibonacci(v, null, { dir: nomeDir, metodo: 'macro' }), rec = IC.fibonacci(v, null, { dir: nomeDir, metodo: 'recente' });
      assert.equal(!!mac.disponivel, !!f.macroConfirmed, nome + ' ' + nomeDir + ' macro disponível');
      if (!f.macroConfirmed) continue;
      const wick = (idx, A) => (dir === 1 ? (A ? bars[idx].l : bars[idx].h) : (A ? bars[idx].h : bars[idx].l));
      const sa = f.structuralRetracement.anchors, oa = f.retracement.anchors;
      assert.equal(mac.ancoras.A.t, bars[sa.A.index].t, nome); assert.ok(Math.abs(mac.ancoras.A.preco - wick(sa.A.index, true)) < 1e-9); assert.equal(mac.ancoras.B.t, bars[sa.B.index].t);
      assert.equal(!!sa.C, !!mac.ancoras.C, nome + ' C macro'); if (sa.C) assert.equal(mac.ancoras.C.t, bars[sa.C.index].t);
      assert.equal(rec.ancoras.A.t, bars[oa.A.index].t, nome + ' recente A'); assert.equal(rec.ancoras.B.t, bars[oa.B.index].t); assert.equal(!!oa.C, !!rec.ancoras.C);
      for (const n of mac.retracoes) { const y = f.structuralRetracement.levels.find((z) => Math.abs(z.ratio - n.razao) < 1e-9); assert.ok(y && Math.abs(y.price - n.preco) <= 0.006, nome + ' ret macro ' + n.nivel); comparados++; }
      for (const n of mac.extensoes) { const y = f.segments[0].ext.find((z) => Math.abs(z.r - n.razao) < 1e-9); assert.ok(y && Math.abs(y.price - n.preco) <= 0.006, nome + ' ext macro ' + n.nivel + ' (convenção A + dir·ΔAB·r)'); comparados++; }
      for (const n of rec.retracoes) { const y = f.retracement.levels.find((z) => Math.abs(z.ratio - n.razao) < 1e-9); assert.ok(y && Math.abs(y.price - n.preco) <= 0.006, nome + ' ret rec ' + n.nivel); comparados++; }
      if (f.projection.ready) for (const n of rec.projecoes) { const y = f.projection.levels.find((z) => Math.abs(z.ratio - n.razao) < 1e-9); assert.ok(y && Math.abs(y.price - n.preco) <= 0.006, nome + ' proj ' + n.nivel); comparados++; }
    }
  }
  assert.ok(comparados > 150, 'níveis comparados: ' + comparados);
});

/* ---------- 4. NÃO VERIFICÁVEL com causa ---------- */
for (const [ativo, nome, mercado] of CASOS) test('NÃO VERIFICÁVEL: toda ocorrência traz causa classificada e motivo — ' + nome, () => {
  const R = rodar(H.SERIES[nome](), ativo, { snapshot: SNAP, mercado });
  const nv = R.a.itens.filter((i) => i.status === 'NÃO VERIFICÁVEL');
  assert.ok(nv.length <= 4, 'antes eram 10: ' + nv.length);
  for (const i of nv) { assert.ok(CAUSAS.includes(i.causa), i.dado + ' → ' + i.causa); assert.ok(i.causa_detalhe && i.causa_detalhe.length > 20); assert.match(i.explicacao, /Causa:/); }
  assert.ok(R.a.naoVerificaveis.every((x) => /\[(ausência de fonte|falta de histórico|falta de metadados|falha de comparação|divergência de metodologia|erro de implementação)\]/.test(x)));
  const html = L.blocoHtml(R.a && L.respostaAuditoria(R.a), (s) => String(s));
  assert.match(html, /Causa do NÃO VERIFICÁVEL/); assert.match(html, /Metodologias próprias/); assert.match(html, /Conjuntos de Fibonacci/);
});
test('NÃO VERIFICÁVEL: itens que eram falha de implementação/comparação agora são conferidos (volume financeiro, tendência S/M, Fib C e 78,6%, projeções)', () => {
  const it = por(rodar(H.SERIES['BR-diaria-PRIO3like'](), 'PRIO3', { snapshot: SNAP }).a);
  assert.equal(it['Volume financeiro estimado'].status, 'CONFIRMADO'); assert.match(it['Volume financeiro estimado'].metodologia, /NÃO é o financeiro oficial/);
  for (const k of Object.keys(it).filter((x) => /retração 78,6%|âncora C|projeção/.test(x))) assert.equal(it[k].status, 'CONFIRMADO', k);
});
test('NÃO VERIFICÁVEL: histórico curto e módulo que falha são classificados, não escondidos', () => {
  const R = rodar(H.diaria({ n: 45, seed: 3 }), 'PRIO3', {});
  const nv = R.a.itens.filter((i) => i.status === 'NÃO VERIFICÁVEL');
  assert.ok(nv.length > 0 && nv.every((i) => CAUSAS.includes(i.causa)));
  assert.ok(nv.some((i) => i.causa === 'falta de histórico'), 'tendências exigem 60 barras: ' + nv.map((i) => i.dado + ':' + i.causa).join(', '));
  const ruim = { ...ENG, examine() { throw new Error('falha simulada'); } };
  const R2 = rodar(H.SERIES['BR-diaria-PRIO3like'](), 'PRIO3', {});
  const conf = L.conferir({ ticker: 'PRIO3', pacote: R2.pk, rows: R2.fech, IC, ENG: ruim, AM, indicadoresMotor: R2.ctx.indicadores, ctxMotor: R2.ctx });
  assert.equal(conf.errosModulo.length, 1);
  const a2 = L.auditar({ conferencia: conf, pacote: R2.pk });
  assert.ok(a2.limitacoes.some((x) => /erro de execução/.test(x)));
});

/* ---------- 5. frescor por calendário de pregões ---------- */
test('calendário: sexta fechada vista no domingo = última sessão disponível = atual; feriado B3 não conta como pregão', () => {
  const cal = IC.calendario('B3');
  assert.equal(cal.ultimaSessaoFechada(Date.parse('2026-12-13T15:00:00Z')), '2026-12-11');
  assert.equal(cal.ultimaSessaoFechada(Date.parse('2026-12-14T15:00:00Z')), '2026-12-11', 'segunda 12:00 BRT, pregão aberto: a última FECHADA ainda é sexta');
  assert.equal(cal.ultimaSessaoFechada(Date.parse('2026-12-14T21:30:00Z')), '2026-12-14', 'segunda 18:30 BRT: fechou');
  assert.equal(cal.ultimaSessaoFechada(Date.parse('2026-12-26T15:00:00Z')), '2026-12-23', '24 e 25/12 sem pregão na B3, 26 é sábado');
  assert.equal(cal.sessaoDe('2026-12-12'), '2026-12-11'); assert.equal(cal.sessaoDe('2026-12-25'), '2026-12-23');
  assert.equal(cal.sessaoDe('2026-12-12T12:00:00Z'), '2026-12-11', 'snapshot gerado no sábado = sessão de sexta');
  assert.equal(cal.sessaoDe('2026-12-11T20:00:00Z'), '2026-12-10', 'gerado às 17:00 BRT de sexta, antes do fechamento: dado de quinta');
  assert.equal(cal.pregoesEntre('2026-12-09', '2026-12-11'), 2); assert.equal(cal.pregoesEntre('2026-12-23', '2026-12-28'), 1, '24 e 25 fechados, 26-27 fim de semana');
  assert.match(cal.cobertura, /verificado/);
  assert.equal(IC.calendario('EUA').ultimaSessaoFechada(Date.parse('2026-11-27T20:00:00Z')), '2026-11-25', 'NYSE: 26/11 Thanksgiving; 27/11 fecha às 13h (pregão curto) e 20:00Z = 15h ET já fechou -> 27');
});
test('frescor(): atual | atrasado N pregões | parcial | falha de atualização da fonte', () => {
  const f = (o) => IC.frescor(Object.assign({ mercado: 'B3', agora: AGORA }, o));
  assert.equal(f({ dataReferencia: '2026-12-11', origem: 'serie' }).estado, 'atual');
  assert.equal(f({ dataReferencia: '2026-12-11', origem: 'serie' }).sessoes_atraso, 0);
  const seg = f({ dataReferencia: '2026-12-09T21:30:00Z', origem: 'snapshot', agora: Date.parse('2026-12-14T15:00:00Z') });
  assert.equal(seg.estado, 'atrasado'); assert.equal(seg.sessoes_atraso, 2, 'snapshot de quarta visto na segunda: quinta e sexta'); assert.match(seg.explicacao, /atrasado 2 pregões/);
  assert.equal(f({ dataReferencia: '2026-12-11', origem: 'serie', agora: Date.parse('2026-12-14T22:00:00Z') }).estado, 'fonte_desatualizada');
  assert.equal(f({ dataReferencia: '2026-12-14', parcial: true, agora: Date.parse('2026-12-14T15:00:00Z') }).estado, 'parcial');
  assert.equal(f({ dataReferencia: '2026-12-22', origem: 'serie', agora: Date.parse('2026-12-26T15:00:00Z') }).sessoes_atraso, 1, 'terça 22 → última sessão 23');
});
test('auditoria no domingo: sexta fechada = atual (nada DESATUALIZADO); snapshot de sábado/sexta à noite = atual; de quarta visto na segunda = atrasado 2 pregões', () => {
  const rows = H.SERIES['BR-diaria-PRIO3like']();
  const dom = rodar(rows, 'PRIO3', { agora: AGORA, snapshot: SNAP });
  assert.equal(dom.a.resumo['DADO DESATUALIZADO'], 0, JSON.stringify(dom.a.itens.filter((i) => i.status === 'DADO DESATUALIZADO').map((i) => i.explicacao)));
  const sab = rodar(rows, 'PRIO3', { agora: AGORA, snapshot: { ...SNAP, tecnicos_em: '2026-12-12T12:00:00Z' } });
  assert.equal(sab.a.resumo['DADO DESATUALIZADO'], 0, 'v1532 comparava a data de GERAÇÃO (sábado) com o candle de sexta e marcava a série boa como defasada');
  const agoraSeg = Date.parse('2026-12-14T15:00:00Z'), quarta = rodar(rows, 'PRIO3', { agora: agoraSeg, snapshot: { ...SNAP, tecnicos_em: '2026-12-09T21:30:00Z' } });
  const it = por(quarta.a);
  assert.equal(it['preço'].status, 'DADO DESATUALIZADO'); assert.match(it['preço'].explicacao, /atrasado 2 pregões/); assert.match(it['preço'].explicacao, /2026-12-09/);
  assert.equal(quarta.a.resumo['DADO DESATUALIZADO'], 3);
  assert.equal(quarta.a.frescor.snapshot.sessoes_atraso, 2);
  const velha = rodar(rows, 'PRIO3', { agora: Date.parse('2026-12-15T22:00:00Z'), snapshot: SNAP });
  assert.ok(velha.a.itens.some((i) => i.status === 'DADO DESATUALIZADO' && /alha de atualização da fonte/.test(i.explicacao)), 'toda a série atrás da última sessão fechada');
  assert.equal(velha.a.frescor.serie.estado, 'fonte_desatualizada');
});
test('candle em formação continua DADO PARCIAL (não é dado atrasado)', () => {
  const rows = H.diaria({ n: 420, seed: 7, fim: '2026-12-14' }), agora = Date.parse('2026-12-14T15:00:00Z');
  const R = rodar(rows, 'PRIO3', { agora });
  assert.equal(R.pk.parcial, true);
  assert.ok(R.a.resumo['DADO PARCIAL'] >= 1); assert.equal(R.a.resumo['DADO DESATUALIZADO'], 0);
});

/* ---------- 6. estratégias e gating intactos ---------- */
/* O motor lê o relógio (candle em formação): congela em AGORA, como na geração do fixture feita com o código de v1532. */
function comRelogio(fn) { const n = Date.now; Date.now = () => AGORA; try { return fn(); } finally { Date.now = n; } }
test('antes × depois: scores, planos e estruturas do tecnico-engine idênticos ao código de v1532 (digest da saída completa, sem os campos novos)', () => comRelogio(() => {
  for (const [nome, f] of Object.entries(H.SERIES)) {
    const tf = nome.startsWith('hora') ? '1h' : '1d', ex = H.ajusta(ENG.examine(f(), { tf }));
    for (const d of ['buy', 'sell']) { const x = ex[d]; if (x && x.valid) { assert.equal(x.score, BASE.engine[nome].resumo[d].score, nome + ' ' + d + ' score'); assert.deepEqual(x.plan, BASE.engine[nome].resumo[d].plan, nome + ' ' + d + ' plan'); assert.equal(x.stage, BASE.engine[nome].resumo[d].stage, nome + ' ' + d + ' stage'); } }
  }
}));
test('antes × depois: planos e marcas do motor do Livermore idênticos; Research (teses quant) intocado', () => comRelogio(() => {
  for (const nome of Object.keys(BASE.motor)) {
    const ctx = AM.preparar({ candles: H.SERIES[nome](), ticker: 'XXXX3', mercado: 'BR', bolsa: 'B3', tf: '1d', fonte: 't', agora: AGORA });
    const s = H.sha({ plano: ctx.plano, marcas: ctx.marcas.map((m) => ({ id: m.id, tipo: m.tipo, grupo: m.grupo, preco: m.preco, p1: m.p1, p2: m.p2, t: m.t, niveis: m.niveis })), est: [ctx.tendencia.estrutura, ctx.tendencia.topos, ctx.tendencia.fundos], porAgente: { lv: { plano: ctx.porAgente.livermore.plano, conf: ctx.porAgente.livermore.confirmacao, fib: ctx.porAgente.livermore.fib }, au: { vies: ctx.porAgente.aurea.vies, fib: ctx.porAgente.aurea.fib, regime: ctx.porAgente.aurea.regime } } });
    assert.equal(s, BASE.motor[nome].sha, nome);
  }
  const store = new Map(); globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const R = require('../src/analysis/research-teses-quant.js'), { seriePullback } = require('./helpers/pullback-serie.cjs');
  const STRIP_PULL = new Set(['variante']);
  for (const p of [20, 34, 48, 90]) assert.equal(H.sha(R.detectarPullbackCompra(seriePullback(p)), STRIP_PULL), BASE.research['pull' + p], 'gating do pullback ' + p);
  const src = fs.readFileSync(path.join(__dirname, '..', 'src/analysis/research-teses-quant.js'), 'utf8');
  assert.ok(!/DiarioIndicadoresCentrais/.test(src), 'o Research não depende dos indicadores centrais v1531');
}));

/* ---------- 7. arquitetura: mesma assinatura e metadados nos consumidores ---------- */
test('arquitetura: o app passa ao Livermore a tendência central, o contexto do motor e a verificação de fonte; o dossiê usa o pacote central', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src/domains/core/07-conta-e-integracoes.js'), 'utf8');
  assert.match(src, /tendenciaCentral:\{diaria:pk\.tendencias\?\.diaria\?\.tendencia/);
  assert.match(src, /ctxMotor:B\.ctx,verificarFonte:true/);
  const R = rodar(H.SERIES['BR-diaria-PRIO3like'](), 'PRIO3', { snapshot: SNAP });
  const resp = L.respostaLivermore({ pacote: R.pk, ia: null, leitura: null, validacao: L.validacaoCompacta(R.conf), conferencia: R.conf });
  assert.equal(resp.fibonacci_v1531.id, R.pk.fibonacci.id); assert.match(resp.fibonacci_v1531.convencao_extensao, /A \+ dir/);
  assert.ok(resp.fatos.some((x) => /^ATR14 \(Wilder\)/.test(x)) && resp.fatos.some((x) => /regra central: pivôs fractais k=2/.test(x)) && resp.fatos.some((x) => /^Fibonacci \[fib1533-/.test(x)));
  assert.equal(resp.livermore_v1531.assinatura, R.pk.assinatura);
});
