'use strict';
/* v1816 — Placar do Jornal do Pregão: viés, gatilhos e níveis do WIN e do WDO conferidos com a vela do dia, por código.
 * Previsão feita depois das 9h não conta, dia sem vela não conta, amostra pequena é avisada, conferência gravada não
 * é refeita; o Worker grava a vela uma vez no D1 e a rota entrega as velas; a tela do Jornal mostra o bloco. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const R = path.join(__dirname, '..'), ler = (f) => fs.readFileSync(path.join(R, f), 'utf8');
require('../src/shared/sessoes-mercado.js'); // calendário da B3 (feriados de 2026 e 2027)
const P = require('../src/shared/placar-jornal-v1816.js');
const W = () => import('../cloudflare/diario-noticias/placar-jornal-v1816.mjs');

const NIV_WIN = { R2: 131000, R1: 130000, P: 129000, S1: 128000, S2: 127000 };
const NIV_WDO = { R2: 5600, R1: 5560, P: 5520, S1: 5480, S2: 5440 };
/** Edição do Jornal do Pregão como a função "mesa" devolve. */
function mesa(dia, edicao, geradoBr, planoWin = {}, planoWdo = {}) {
  return {
    versao: 3, chave: `jornal:${dia}:${edicao}`, dia, edicao, gerado: new Date(Date.parse(`${dia}T${geradoBr}:00-03:00`)).toISOString(),
    niveis: { win: { ...NIV_WIN, base: { max: 1, min: 1, fec: 1 } }, wdo: { ...NIV_WDO } },
    plano: { win: { vies: 'Alta', leitura: 'x', gatilho_alta: 'Rompimento do R1 abre espaço para R2', gatilho_baixa: 'Perda do pivô leva ao S1', ...planoWin }, wdo: { vies: 'Baixa', leitura: 'x', gatilho_alta: 'Acima de 5.560,0', gatilho_baixa: 'Abaixo do S1', ...planoWdo } },
  };
}
const vela = (d, a, o, h, l, c) => ({ d, a, o, h, l, c });

test('viés: alta acerta com fechamento acima da abertura, baixa erra; neutro só com o dia lateral (até 0,25%)', () => {
  const p = P.normalizarPrevisao(mesa('2026-12-29', 'manha', '07:50'));
  assert.equal(p.alvo, '2026-12-29');
  const sobe = vela('2026-12-29', 'win', 129000, 129600, 128700, 129500);
  assert.equal(P.conferirAtivo(p, 'win', sobe).vies.acertou, true, 'Alta e fechou acima da abertura');
  assert.equal(P.conferirAtivo(p, 'win', vela('2026-12-29', 'win', 129000, 129100, 128200, 128400)).vies.acertou, false, 'Alta e fechou abaixo');
  assert.equal(P.conferirAtivo(p, 'win', vela('2026-12-29', 'win', 129000, 129100, 128900, 129000)).vies.acertou, false, 'fechamento igual à abertura não é alta');
  const wdo = P.conferirAtivo(p, 'wdo', vela('2026-12-29', 'wdo', 5520, 5540, 5470, 5490));
  assert.equal(wdo.vies.dito, 'baixa'); assert.equal(wdo.vies.acertou, true); assert.equal(wdo.var_pct, -0.54);
  const neu = P.normalizarPrevisao(mesa('2026-12-29', 'manha', '07:50', { vies: 'Neutro' }));
  assert.equal(P.conferirAtivo(neu, 'win', vela('2026-12-29', 'win', 129000, 129400, 128600, 129300)).vies.acertou, true, '+0,23%: lateral');
  assert.equal(P.conferirAtivo(neu, 'win', vela('2026-12-29', 'win', 129000, 129700, 128600, 129400)).vies.acertou, false, '+0,31%: não é lateral');
});

test('gatilho: nível tirado do texto, acionado se a máxima/mínima passou, entrada na abertura quando o dia abre além do nível', () => {
  assert.deepEqual(P.nivelDoGatilho('Perda do pivô leva ao S1', NIV_WIN), { nivel: 129000, de: 'pivô' }, 'vale o primeiro nível citado');
  assert.deepEqual(P.nivelDoGatilho('Acima de 129.850 busca o R2', NIV_WIN), { nivel: 129850, de: 'número' });
  assert.deepEqual(P.nivelDoGatilho('Se o S&P subir, compra acima de 130.200', NIV_WIN), { nivel: 130200, de: 'número' }, 'o P do S&P não é o pivô');
  assert.deepEqual(P.nivelDoGatilho('Abaixo de 5.512,5', NIV_WDO), { nivel: 5512.5, de: 'número' });
  assert.equal(P.nivelDoGatilho('Fluxo estrangeiro decide', NIV_WIN), null, 'texto sem nível não é conferível');
  assert.equal(P.nivelDoGatilho('Acima do R1', null), null, 'sem os níveis do dia não há conferência');

  const p = P.normalizarPrevisao(mesa('2026-12-29', 'manha', '07:50'));
  const r = P.conferirAtivo(p, 'win', vela('2026-12-29', 'win', 129200, 130450, 129100, 130300));
  assert.deepEqual([r.gat_alta.acionado, r.gat_alta.entrada, r.gat_alta.favor, r.gat_alta.fech], [true, 130000, 450, 300], 'passou do R1: +450 até a máxima, fechou +300');
  assert.equal(r.gat_baixa.acionado, false, 'mínima não perdeu o pivô');
  assert.deepEqual([r.niveis.r1, r.niveis.s1, r.niveis.r2], [true, false, false]);
  const gap = P.conferirAtivo(p, 'win', vela('2026-12-29', 'win', 130200, 130500, 129900, 130100));
  assert.deepEqual([gap.gat_alta.entrada, gap.gat_alta.favor, gap.gat_alta.fech], [130200, 300, -100], 'abriu acima do R1: entrada na abertura');
  const baixa = P.conferirAtivo(p, 'win', vela('2026-12-29', 'win', 129300, 129400, 128500, 128700));
  assert.deepEqual([baixa.gat_baixa.acionado, baixa.gat_baixa.favor, baixa.gat_baixa.fech, baixa.niveis.s1], [true, 500, 300, false]);
});

test('previsão feita depois das 9h não conta; a da noite vale para o pregão seguinte; vale a última antes das 9h', () => {
  const tarde = P.normalizarPrevisao(mesa('2026-12-29', 'manha', '09:30'));
  assert.equal(P.valida(tarde), false);
  assert.equal(P.escolherPrevisao([tarde], '2026-12-29'), null);
  assert.deepEqual(P.conferirNovos([tarde], [vela('2026-12-29', 'win', 129000, 129600, 128700, 129500)], []), []);
  const sem = P.semana([tarde], [], [], Date.parse('2026-12-29T20:00:00-03:00'));
  assert.equal(sem[0].dia, '2026-12-29'); assert.equal(sem[0].ativos[0].estado, 'depois_das_9');

  const noite = P.normalizarPrevisao(mesa('2026-12-28', 'tarde', '18:30', { vies: 'Baixa' }));
  assert.equal(noite.alvo, '2026-12-29', 'edição da tarde vale para o pregão seguinte');
  const manha = P.normalizarPrevisao(mesa('2026-12-29', 'manha', '07:50'));
  assert.equal(P.escolherPrevisao([noite, manha, tarde], '2026-12-29'), manha, 'a última antes das 9h');
  assert.equal(P.escolherPrevisao([noite, tarde], '2026-12-29'), noite);
  // Fim de semana e feriado: a edição de sábado vale para segunda; a da tarde de 30/12 pula o 31/12 (B3 fechada) e o 1º/01.
  assert.equal(P.normalizarPrevisao(mesa('2026-12-26', 'fds', '09:30')).alvo, '2026-12-28');
  assert.equal(P.normalizarPrevisao(mesa('2026-12-30', 'tarde', '18:30')).alvo, '2027-01-04');
  assert.equal(P.normalizarPrevisao({ ...mesa('2026-12-29', 'manha', '07:50'), gerado: undefined }, Date.parse('2026-12-29T08:10:00-03:00')).registro_fonte, 'aparelho', 'sem horário do servidor, vale quando o aparelho viu');
});

test('dia sem vela (ou vela incoerente) fica sem conferência e não conta', () => {
  const p = P.normalizarPrevisao(mesa('2026-12-28', 'manha', '07:50'));
  assert.deepEqual(P.conferirNovos([p], [], []), []);
  assert.deepEqual(P.conferirNovos([p], [vela('2026-12-28', 'win', 129000, 128000, 128500, 128700)], []), [], 'máxima abaixo da abertura');
  assert.deepEqual(P.conferirNovos([p], [vela('2026-12-29', 'win', 129000, 129600, 128700, 129500)], []), [], 'vela de outro pregão');
  const s = P.semana([p], [], [], Date.parse('2026-12-29T08:00:00-03:00'));
  assert.equal(s.find((x) => x.dia === '2026-12-28').ativos[0].estado, 'sem_vela');
  assert.equal(P.placar([], 'win').pregoes, 0);
});

test('amostra pequena é avisada; "acima do acaso" só com 20 pregões e t ≥ 2 contra 50%; nunca "bom"', () => {
  const conf = (n, k, a = 'win') => Array.from({ length: n }, (_, i) => ({ alvo: P.somaDias('2026-10-01', i), a, vies: { dito: 'alta', acertou: i < k } }));
  const peq = P.placar(conf(10, 6), 'win');
  assert.equal(peq.vies.n, 10); assert.equal(peq.vies.acertos, 6); assert.equal(peq.vies.rotulo.nivel, 'pequena');
  assert.match(peq.vies.rotulo.texto, /Amostra pequena \(10 de 20/);
  assert.equal(P.placar(conf(20, 15), 'win').vies.rotulo.nivel, 'acima', '15 de 20: t = 2,24');
  assert.equal(P.placar(conf(20, 13), 'win').vies.rotulo.nivel, 'acaso', '13 de 20: t = 1,34');
  assert.equal(P.placar(conf(20, 5), 'win').vies.rotulo.nivel, 'abaixo');
  for (const k of [0, 6, 13, 15, 20]) assert.doesNotMatch(P.rotulo(k, 20).texto + P.rotulo(k, 8).texto, /\bbom\b/i);
  assert.equal(P.tAcaso(15, 20).toFixed(2), '2.24');
  const neu = P.placar([{ alvo: '2026-12-01', a: 'win', vies: { dito: 'neutro', acertou: true } }], 'win');
  assert.deepEqual([neu.vies.n, neu.neutro.n, neu.neutro.acertos], [0, 1, 1], 'neutro fica fora do teste contra 50%');
  assert.equal(P.placar(conf(10, 6).map((r) => ({ ...r, regras: 1 })), 'win').vies.n, 0, 'regra antiga não entra: o placar recomeça');
});

test('tela: registra a edição uma vez, confere uma vez e o histórico gravado não é refeito; bloco com amostra e período', () => {
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  delete require.cache[require.resolve('../src/intelligence/placar-jornal-ui-v1816.js')];
  const U = require('../src/intelligence/placar-jornal-ui-v1816.js');
  U._reset();
  const dias = ['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-28', '2026-12-29', '2026-12-30'];
  const velas = [];
  dias.forEach((d, i) => {
    assert.ok(U.registrar(mesa(d, 'manha', '07:50')), 'previsão guardada');
    // WIN: alta acerta nos 6 primeiros; WDO: baixa acerta nos 4 primeiros.
    velas.push(vela(d, 'win', 129000, 130400, 128800, i < 6 ? 129800 : 128900), vela(d, 'wdo', 5520, 5570, 5470, i < 4 ? 5490 : 5540));
  });
  assert.equal(U.registrar(mesa('2026-12-30', 'manha', '07:50')), null, 'mesma edição não entra duas vezes');
  U._velas(velas);
  assert.equal(U.conferir().length, 20);
  assert.equal(U.conferir().length, 0, 'não confere de novo');
  const antes = JSON.stringify(U.estado().d.conf);
  U._velas(velas.map((v) => ({ ...v, c: v.o - 1 }))); // mesmo dia com outro número: o gravado fica
  assert.equal(U.conferir().length, 0); assert.equal(JSON.stringify(U.estado().d.conf), antes);
  assert.ok(JSON.parse(mem.get(U.LS)).conf.length === 20, 'guardado no aparelho');

  const h = U.blocoHtml(Date.parse('2026-12-30T20:00:00-03:00'));
  assert.match(h, /Placar do Jornal/);
  assert.match(h, /acertou <b>6 de 10<\/b> pregões \(60,0%\), de 15\/12 a 30\/12/);
  assert.match(h, /acertou <b>4 de 10<\/b> pregões \(40,0%\)/);
  assert.match(h, /Amostra pequena \(10 de 20 pregões/);
  assert.match(h, /R1 tocado em <b>10 de 10<\/b>/);
  assert.match(h, /Gatilho de alta: acionado em <b>10 de 10<\/b>; depois andou em média <b>\+400<\/b> pts a favor/);
  assert.match(h, /qua 30\/12/); assert.match(h, /✓ acertou|✗ errou/);
  assert.match(h, /O Bom Dia não entra/);
  assert.doesNotMatch(h, /\bbom\b(?! dia)/i);
  assert.match(U.secao(), /^<section class="m562-sec" id="pjr816"/);
  delete globalThis.localStorage;
});

test('Worker: grava a vela do dia uma vez no D1 (nunca no KV), recusa dado velho e a rota entrega as velas', async () => {
  const m = await W();
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const prep = (sql) => { let a = {}; const e = { bind: (...v) => { a = Object.fromEntries(v.map((x, i) => ['?' + (i + 1), x])); return e; }, all: async () => ({ results: db.prepare(sql).all(a) }), first: async () => db.prepare(sql).get(a) || null, run: async () => ({ meta: { changes: Number(db.prepare(sql).run(a).changes) } }) }; return e; };
  const kv = { put: () => { throw new Error('KV não'); }, get: () => { throw new Error('KV não'); } };
  const env = { HISTORICO: { prepare: prep }, NEWS_CACHE: kv };
  const t = Date.parse('2026-12-29T18:40:00-03:00'), ts = Math.floor(Date.parse('2026-12-29T18:24:00-03:00') / 1000);
  let pedidos = 0;
  const scanner = (rows) => async (url, init) => { pedidos++; assert.match(url, /scanner\.tradingview\.com\/global\/scan/); const b = JSON.parse(init.body); assert.deepEqual(b.columns, ['open', 'high', 'low', 'close', 'update_time']); return new Response(JSON.stringify({ data: rows.filter((r) => b.symbols.tickers.includes(r.s)) }), { status: 200 }); };
  const rows = [{ s: 'BMFBOVESPA:WIN1!', d: [129000, 130450, 128700, 130300, ts] }, { s: 'BMFBOVESPA:WDO1!', d: [5520, 5540, 5470, 5490, ts] }];

  assert.equal(m.placarVelasDevida(t), true);
  assert.equal(m.placarVelasDevida(t + 2 * 6e4), false, 'só em minuto múltiplo de 10');
  assert.equal(m.placarVelasDevida(Date.parse('2026-12-29T17:00:00-03:00')), false, 'antes do fechamento');
  assert.equal(m.placarVelasDevida(Date.parse('2026-12-31T18:40:00-03:00')), false, '31/12: B3 fechada');
  assert.equal(m.placarVelasDevida(Date.parse('2026-12-26T18:40:00-03:00')), false, 'sábado');

  let r = await m.cronPlacarVelas(t, env, { fetchFn: scanner(rows) });
  assert.deepEqual([r.status, r.gravadas], ['gravado', ['win', 'wdo']]);
  r = await m.cronPlacarVelas(t + 10 * 6e4, env, { fetchFn: scanner(rows) });
  assert.equal(r.status, 'ja_gravado'); assert.equal(pedidos, 1, 'gravado: não pede de novo à fonte');

  const t2 = Date.parse('2026-12-30T18:40:00-03:00');
  r = await m.cronPlacarVelas(t2, env, { fetchFn: scanner(rows) });
  assert.deepEqual(r.recusadas.sort(), ['wdo:dia_2026-12-29', 'win:dia_2026-12-29'], 'último negócio de ontem não vira vela de hoje');
  const ts2 = Math.floor(Date.parse('2026-12-30T18:39:00-03:00') / 1000);
  r = await m.cronPlacarVelas(t2, env, { fetchFn: scanner([{ s: 'BMFBOVESPA:WIN1!', d: [129000, 130450, 128700, 130300, ts2] }, { s: 'BMFBOVESPA:WDO1!', d: [5490, 5530, 5460, 5500, ts2] }]) });
  assert.deepEqual([r.gravadas, r.recusadas], [['wdo'], ['win:repetida']], 'vela igual à do pregão anterior é dado velho');
  assert.equal(m.velaDoScanner({ s: 'BMFBOVESPA:WIN1!', d: [129000, 128000, 128700, 128800, ts] }, '2026-12-29').erro, 'vela_incoerente');

  const E = (o, q, e, s = 200, cc = '') => new Response(JSON.stringify(o), { status: s, headers: { 'Cache-Control': cc } });
  const res = await m.rotaPlacarJornal(new Request('https://w/v1/placar-jornal'), env, E, { cache: null });
  const j = await res.json();
  assert.equal(res.status, 200); assert.match(res.headers.get('Cache-Control'), /max-age=1800/);
  assert.deepEqual(j.velas.map((v) => v.d + ':' + v.a), ['2026-12-30:wdo', '2026-12-29:wdo', '2026-12-29:win']);
  assert.deepEqual(j.velas[2], { d: '2026-12-29', a: 'win', o: 129000, h: 130450, l: 128700, c: 130300, em: new Date(ts * 1000).toISOString() });
  assert.equal((await m.rotaPlacarJornal(new Request('https://w/v1/placar-jornal'), {}, E, { cache: null })).status, 503);
  // As velas da rota conferem a previsão no aparelho.
  const p = P.normalizarPrevisao(mesa('2026-12-29', 'manha', '07:50'));
  const c = P.conferirNovos([p], j.velas, []);
  assert.deepEqual(c.map((x) => [x.a, x.vies.acertou]), [['wdo', true], ['win', true]]);
});

test('ligações: scripts na página e no offline, rota no piso do DiarioNuvem, cron e rota no Worker, bloco na tela do Jornal', () => {
  const html = ler('src/index.html');
  assert.match(html, /<script defer src="src\/shared\/placar-jornal-v1816\.js\?v=__APP_VERSION__"><\/script>\n<script defer src="src\/intelligence\/placar-jornal-ui-v1816\.js\?v=__APP_VERSION__"><\/script>\n<script defer src="mesa-v562\.js/);
  const sw = ler('src/service-worker.js');
  assert.match(sw, /"src\/shared\/placar-jornal-v1816\.js"/); assert.match(sw, /"src\/intelligence\/placar-jornal-ui-v1816\.js"/);
  assert.match(ler('src/shared/nuvem-economia-v1681.js'), /'placar-jornal': \[1800, 3600\]/);
  const w = ler('cloudflare/diario-noticias/producao-snapshot-v894.mjs');
  assert.match(w, /import \{placarVelasDevida,cronPlacarVelas,rotaPlacarJornal\} from '\.\/placar-jornal-v1816\.mjs'/);
  assert.match(w, /placarVelasDevida\(e\.scheduledTime\)&&o\.waitUntil\(cronPlacarVelas\(e\.scheduledTime,t\)/);
  assert.match(w, /pathname==='\/v1\/placar-jornal'\)return rotaPlacarJornal\(r,e,E\)/);
  const mv = ler('mesa-v562.js');
  assert.match(mv, /capa\(v\) \+ plano\(v\) \+ placar\(\) \+ macro\(v\)/);
  assert.match(mv, /M\.v = j;\n\s+placarRegistra\(j\)/);
  const mod = ler('cloudflare/diario-noticias/placar-jornal-v1816.mjs');
  assert.doesNotMatch(mod, /NEWS_CACHE|supabase\.co|functions\/v1/i, 'sem KV e sem Supabase');
  assert.doesNotMatch(ler('src/intelligence/placar-jornal-ui-v1816.js'), /supabase\.co|functions\/v1|cfg\(\)/i);
  assert.equal(JSON.parse(ler('release.config.json')).version >= 1816, true);
});
