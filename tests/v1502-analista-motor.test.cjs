// v1502 · Analista IA no gráfico do Técnico: motor determinístico das marcações, um método para Áurea e outro para Livermore.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const R = path.join(__dirname, '..');
const ler = (p) => fs.readFileSync(path.join(R, p), 'utf8');
const M = require('../src/analysis/analista-ia-motor-v1502.js');

/* Série sintética reprodutível (sem rede): candles diários com ciclos e ruído. */
function serie(seed, n = 420, base = 20, drift = 0.0008, t0 = Date.UTC(2025, 0, 2), passo = 864e5) {
  let s = seed; const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const out = []; let p = base, t = t0;
  for (let i = 0; i < n; i++) {
    const ciclo = Math.sin(i / 18) * 0.012; const ret = drift + ciclo * 0.5 + (rnd() - 0.5) * 0.03;
    const o = p; const c = Math.max(1, p * (1 + ret));
    const h = Math.max(o, c) * (1 + rnd() * 0.012), l = Math.min(o, c) * (1 - rnd() * 0.012);
    out.push([t / 1000, o, h, l, c, Math.round(1e6 * (0.5 + rnd()))]); p = c; t += passo;
  }
  return out;
}
const AGORA = Date.UTC(2026, 1, 26);
const prep = (seed, extra = {}) => M.preparar({ candles: serie(seed), ticker: 'CSMG3', mercado: 'BR', tf: '1d', fonte: 'teste', agora: AGORA, ...extra });

test('v1502 motor: toda marcação nasce dos candles reais, com id, preço, data e justificativa', () => {
  for (const seed of [3, 7, 11, 19, 23]) {
    const ctx = prep(seed);
    assert.equal(ctx.ok, true);
    const lo = Math.min(...ctx.bars.map((b) => b.l)), hi = Math.max(...ctx.bars.map((b) => b.h));
    const ids = new Set();
    for (const m of [...ctx.porAgente.livermore.marcas, ...ctx.porAgente.aurea.marcas]) {
      assert.match(m.id, /^(?:au|lv)-[a-z]{2,4}-[A-Za-z0-9_.-]{1,60}$/, 'id aceito pela rota do Worker: ' + m.id);
      assert.ok(m.id.startsWith(m.agente === 'aurea' ? 'au-' : 'lv-'), 'prefixo do agente em ' + m.id);
      assert.ok(!ids.has(m.id), 'id repetido: ' + m.id); ids.add(m.id);
      assert.ok(m.justificativa && m.justificativa.length > 15, 'justificativa em ' + m.id);
      assert.ok(m.t >= ctx.bars[0].t && m.t <= ctx.bars.at(-1).t, 'tempo dentro do histórico em ' + m.id);
      for (const k of ['preco', 'precoMin', 'precoMax']) if (m[k] != null) {
        assert.ok(m[k] > 0 && m[k] >= lo - (hi - lo) * 0.6 && m[k] <= hi + (hi - lo) * 0.6, k + ' plausível em ' + m.id);
      }
      if (m.confianca != null) assert.ok(m.confianca >= 0 && m.confianca <= 1);
      assert.ok(M.validarMarca(m, ctx.bars), 'a própria marcação passa na validação: ' + m.id);
    }
    const grupos = new Set(ctx.marcas.map((m) => m.grupo));
    for (const g of ['estrutura', 'sr', 'tendencia', 'medias', 'plano']) assert.ok(grupos.has(g), 'grupo ' + g + ' presente (semente ' + seed + ')');
    const gA = new Set(ctx.porAgente.aurea.marcas.map((m) => m.grupo));
    for (const g of ['sr', 'tendencia', 'medias']) assert.ok(gA.has(g), 'Áurea: grupo ' + g + ' presente (semente ' + seed + ')');
  }
});

test('v1502 motor: mesmos candles dão as mesmas marcações (ids estáveis entre análises)', () => {
  const a = prep(7), b = prep(7);
  assert.deepEqual(a.marcas.map((m) => m.id), b.marcas.map((m) => m.id));
  assert.equal(a.dados.assinatura, b.dados.assinatura);
});

test('v1502 motor: valida preços e tempos; bloqueia marcação inventada', () => {
  const ctx = prep(7);
  const ok = ctx.marcas.find((m) => m.forma === 'zona');
  assert.equal(M.validarMarca({ ...ok, precoMin: -1 }, ctx.bars), false, 'preço negativo');
  assert.equal(M.validarMarca({ ...ok, precoMax: 1e6 }, ctx.bars), false, 'preço fora da faixa do ativo');
  assert.equal(M.validarMarca({ ...ok, t: Date.UTC(2030, 0, 1) }, ctx.bars), false, 'data no futuro');
  assert.equal(M.validarMarca({ ...ok, precoMin: ok.precoMax + 1 }, ctx.bars), false, 'faixa invertida');
});

test('v1502 motor: plano com entrada, stop técnico, alvos e relação em vezes o risco', () => {
  const ctx = prep(7);
  const p = ctx.plano;
  assert.ok(p && p.entrada > 0 && p.stop > 0);
  if (p.dir === 'compra') { assert.ok(p.stop < p.entrada); if (p.alvo1) assert.ok(p.alvo1 > p.entrada); }
  else { assert.ok(p.stop > p.entrada); if (p.alvo1) assert.ok(p.alvo1 < p.entrada); }
  const tipos = ctx.marcas.filter((m) => m.grupo === 'plano').map((m) => m.tipo);
  for (const t of ['gatilho', 'stop', 'invalidacao']) assert.ok(tipos.includes(t), t);
  for (const m of ctx.marcas) assert.doesNotMatch(m.justificativa, /\b\d+([.,]\d+)?\s?R\b/, 'sem notação R: ' + m.id);
  // Plano do scanner (quando existe) é respeitado.
  const comPlano = prep(7, { plano: { entry: 30, stop: 28, target1: 33, target2: 36 } });
  assert.equal(comPlano.plano.entrada, 30); assert.equal(comPlano.plano.stop, 28); assert.equal(comPlano.plano.alvo1, 33);
  assert.equal(comPlano.plano.fonte, 'plano do motor técnico');
});

test('v1502 motor: resposta da IA só escolhe ids existentes; período só como sugestão', () => {
  const ctx = prep(7);
  const cand = M.candidatasDaAcao(ctx, 'sr');
  assert.ok(cand.length > 0 && cand.every((m) => (m.grupo === 'sr' || m.grupo === 'liquidez') && m.agente === 'livermore'));
  const v = M.validarAcoes({ ids: ['inventado-1', cand[0].id, cand[0].id], justificativas: { [cand[0].id]: 'ok, zona com três toques', 'inventado-1': 'x' }, enquadrar: 'zoom-maximo', sugerirPeriodo: '1d', foco: 'inventado-1' }, ctx, 'sr');
  assert.deepEqual(v.ids, [cand[0].id]);
  assert.deepEqual(Object.keys(v.justificativas), [cand[0].id]);
  assert.equal(v.enquadrar, 'recente', 'enquadramento desconhecido cai no padrão do Livermore');
  assert.equal(M.validarAcoes({ enquadrar: 'x' }, ctx, 'sr', 'aurea').enquadrar, 'estrutura', 'padrão da Áurea é a estrutura maior');
  assert.equal(M.validarAcoes({ ids: [cand[0].id] }, ctx, 'sr', 'aurea').idsDaIA, false, 'id do Livermore não vale na análise da Áurea');
  const f = M.validarAcoes({ enquadrar: 'foco', foco: cand[0].id, zoom: 70 }, ctx, 'sr');
  assert.equal(f.enquadrar, 'foco'); assert.equal(f.zoom, 70);
  const faixa = M.faixaEnquadrar(ctx, cand, 'foco', { marca: cand[0], zoom: 70 });
  assert.ok(faixa.de <= cand[0].t && faixa.ate >= cand[0].t, 'foco centraliza a marcação');
  assert.equal(v.sugerirPeriodo, null, 'o mesmo período não é sugestão');
  assert.equal(v.foco, null);
  assert.equal(M.validarAcoes({ sugerirPeriodo: '1h' }, ctx, 'sr').sugerirPeriodo, '1h');
  assert.equal(M.validarAcoes({ sugerirPeriodo: '5m' }, ctx, 'sr').sugerirPeriodo, null);
  const vazio = M.validarAcoes(null, ctx, 'sr');
  assert.equal(vazio.idsDaIA, false);
  assert.deepEqual(vazio.ids, cand.map((m) => m.id), 'sem IA, todas as candidatas do motor');
});

test('v1502 motor: o resumo para a IA leva números reais e contexto só para a Áurea', () => {
  const ctx = prep(7);
  const liv = M.resumoParaIA(ctx, 'completa', 'livermore', { macro: [{ nome: 'Selic', valor: 15 }] });
  assert.equal(liv.contexto, undefined, 'Livermore não recebe contexto macro');
  assert.equal(liv.mercado.candles_ultimos.length, 60);
  assert.equal(liv.mercado.ativo.ticker, 'CSMG3');
  assert.ok(liv.mercado.historico_resumido.pontos.length >= 30, 'histórico inteiro resumido');
  const au = M.resumoParaIA(ctx, 'completa', 'aurea', { macro: [{ nome: 'Selic', valor: 15 }] });
  assert.equal(au.contexto.macro[0].valor, 15);
  assert.ok(JSON.stringify(au).length < 60000, 'cabe no limite do Worker');
  assert.ok(M.lastroNumeros(ctx).includes(ctx.indicadores.preco));
});

test('v1502 motor: tempo real detecta stop, alvo e rompimento sem chamar a IA', () => {
  const ctx = prep(7);
  const marcas = ctx.marcas.map((m) => ({ ...m }));
  const dir = ctx.plano.dir;
  const stop = marcas.find((m) => m.tipo === 'stop');
  const pxStop = dir === 'compra' ? stop.preco * 0.99 : stop.preco * 1.01;
  const ev = M.monitorar(marcas, pxStop, dir, AGORA, ctx.indicadores.atr14);
  assert.ok(ev.some((e) => e.id === stop.id && e.para === 'invalidada'), 'stop invalida o plano');
  assert.ok(ev.every((e) => e.texto && e.em === AGORA));
  // Uma marcação já invalidada não dispara de novo.
  for (const e of ev) { const m = marcas.find((x) => x.id === e.id); m.status = e.para; }
  assert.equal(M.monitorar(marcas, pxStop, dir, AGORA, ctx.indicadores.atr14).filter((e) => e.id === stop.id).length, 0);
  assert.deepEqual(M.monitorar(marcas, null, dir, AGORA), [], 'sem preço, nada muda');
});

test('v1502 motor: histórico mostra o que mudou entre análises e compara Áurea × Livermore', () => {
  const a = prep(7).marcas, b = prep(7).marcas;
  const igual = M.diferenca(a, b, 0.5);
  assert.equal(igual.novas.length + igual.saiu.length + igual.movidas.length, 0);
  const outra = M.preparar({ candles: serie(7).slice(0, 380), ticker: 'CSMG3', tf: '1d', agora: AGORA });
  const d = M.diferenca(outra.marcas, a, outra.indicadores.atr14);
  assert.ok(d.texto.length > 0, 'candles novos mudam alguma marcação');
  const L = a.filter((m) => m.forma !== 'ponto' && m.forma !== 'serie');
  const c = M.comparar(L.slice(0, 5), L.slice(3), 0.5);
  assert.ok(c.comum.length >= 2 && c.soAurea.length >= 1);
});

test('v1502 motor: Áurea e Livermore leem os mesmos dados com métodos diferentes', () => {
  for (const seed of [3, 7, 11, 19, 23]) {
    const ctx = prep(seed);
    const au = ctx.porAgente.aurea, lv = ctx.porAgente.livermore;
    const ra = M.resumoParaIA(ctx, 'completa', 'aurea', {}), rl = M.resumoParaIA(ctx, 'completa', 'livermore');
    assert.deepEqual(ra.mercado, rl.mercado, 'mesmos dados de mercado (semente ' + seed + ')');
    assert.ok(au.marcas.every((m) => m.id.startsWith('au-')) && lv.marcas.every((m) => m.id.startsWith('lv-')), 'ids separados');
    assert.equal(au.marcas.filter((m) => lv.marcas.some((x) => x.id === m.id)).length, 0, 'nenhuma marcação compartilhada');
    // Métodos diferentes: a Áurea não faz gatilho, stop nem alvo; o Livermore não faz teses de cenário.
    assert.ok(!au.marcas.some((m) => ['gatilho', 'stop', 'alvo1', 'invalidacao'].includes(m.tipo)), 'Áurea sem plano operacional');
    assert.ok(!lv.marcas.some((m) => ['tese_confirmacao', 'tese_invalidacao', 'zona_valor', 'regiao_interesse'].includes(m.tipo)), 'Livermore sem teses');
    assert.ok(au.marcas.some((m) => m.id === 'au-mm-200') && !lv.marcas.some((m) => m.id === 'lv-mm-200'), 'média de 200 é da Áurea');
    assert.ok(lv.marcas.some((m) => m.id === 'lv-mm-20') && !au.marcas.some((m) => m.id === 'au-mm-20'), 'média de 20 é do Livermore');
    assert.ok(['alta', 'baixa', 'transicao', 'sem_historico'].includes(au.regime));
    assert.ok(au.teses.otimista && au.teses.neutra && au.teses.pessimista && au.perspectiva.medio && au.perspectiva.longo);
    assert.equal(typeof lv.confirmacao.ok, 'boolean');
    const la = M.leitura(ctx, 'aurea', {}), ll = M.leitura(ctx, 'livermore');
    assert.match(la.pergunta, /cenário do ativo/); assert.match(ll.pergunta, /o que o preço está fazendo/i);
    assert.notEqual(la.conclusao, ll.conclusao);
    assert.ok(la.faltam.length >= 1, 'sem contexto, a Áurea diz o que faltou');
    const cmp = M.compararAgentes(ctx, {});
    assert.ok(cmp.concordancias.length + cmp.discordancias.length >= 1);
    for (const x of cmp.concordancias) assert.ok(x.aurea && x.livermore, 'cada lado mantém a própria justificativa');
  }
});

test('v1502 motor: Livermore não inventa oportunidade sem confirmação técnica', () => {
  // série lateral em serra: nenhuma estrutura de alta confirmada
  const t0 = Date.UTC(2025, 0, 2), c = [];
  for (let i = 0; i < 320; i++) { const x = 50 + Math.sin(i / 9) * 3 + Math.sin(i * 5.1) * 0.6; c.push([t0 / 1000 + i * 86400, x - 0.2, x + 0.8, x - 0.8, x, 1e6]); }
  const ctx = M.preparar({ candles: c, ticker: 'LAT3', tf: '1d', agora: t0 + 320 * 864e5 });
  const lv = ctx.porAgente.livermore;
  assert.equal(lv.confirmacao.ok, false);
  const ll = M.leitura(ctx, 'livermore');
  assert.notEqual(ll.oportunidade, 'confirmada');
  assert.match(ll.conclusao, /Sem oportunidade confirmada|Sem setup/);
  const g = lv.marcas.find((m) => m.tipo === 'gatilho');
  if (g) { assert.equal(g.status, 'aguardando'); assert.match(g.rotulo, /Confirmação/); }
});

test('v1502 motor: tempo real acompanha as teses da Áurea', () => {
  const ctx = prep(7);
  const au = ctx.porAgente.aurea.marcas.map((m) => ({ ...m }));
  const tc = au.find((m) => m.tipo === 'tese_confirmacao'), ti = au.find((m) => m.tipo === 'tese_invalidacao');
  if (tc) assert.ok(M.monitorar(au, tc.preco * 1.02, 'compra', AGORA, ctx.indicadores.atr14).some((e) => e.id === tc.id && e.para === 'acionado'));
  if (ti) assert.ok(M.monitorar(au, ti.preco * 0.98, 'compra', AGORA, ctx.indicadores.atr14).some((e) => e.id === ti.id && e.para === 'acionado'));
  assert.ok(tc || ti, 'ao menos uma tese desenhada');
});

test('v1502 motor: intraday, dados atrasados e poucos candles', () => {
  const intr = M.preparar({ candles: serie(5, 300, 50, 0.0002, Date.UTC(2026, 1, 20, 13), 15 * 60e3), ticker: 'VALE3', tf: '15m', agora: Date.UTC(2026, 1, 23, 18) });
  assert.equal(intr.ok, true);
  assert.equal(intr.tf, '15m');
  assert.equal(intr.frescor.estado, 'atrasado', 'último candle de dias atrás é dado atrasado');
  const pouco = M.preparar({ candles: serie(5, 20), ticker: 'PETR4', tf: '1d' });
  assert.equal(pouco.ok, false);
  assert.match(pouco.erro, /Poucos candles/);
  const f = M.faixaEnquadrar(intr, intr.marcas, 'recente');
  assert.ok(f.de < f.ate && f.ate > intr.bars.at(-1).t);
});

test('v1502 motor: não usa rede, DOM nem Supabase', () => {
  const src = ler('src/analysis/analista-ia-motor-v1502.js').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(src, /fetch\(|XMLHttpRequest|document\.|supabase/i);
});
