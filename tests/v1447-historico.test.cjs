'use strict';
/* v1447 — Memória histórica: catálogo público no worker, reação medida no aparelho, opiniões datadas,
 * livros, comparador de cenário e backup local. Sem Supabase, sem polling, sem olhar o futuro. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const ler = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const M = require('../src/intelligence/historico-motor.js');
const catMod = () => import('../cloudflare/diario-noticias/historico-v1447.mjs');

/* Série diária sintética: pregões de segunda a sexta, fechamento dado por f(i). */
function serie(de, n, f) {
  const out = []; let t = Date.parse(de + 'T13:00:00Z'), i = 0;
  while (out.length < n) { const wd = new Date(t).getUTCDay(); if (wd !== 0 && wd !== 6) { const c = f(i++); out.push([t / 1000, c, c * 1.01, c * 0.99, c, 1000]); } t += 864e5; }
  return out;
}

test('catálogo: une Máquina do Tempo, extras e decisões do Copom, sem ids repetidos', async () => {
  const { montarCatalogo, payloadHistorico, VERSAO_HISTORICO } = await catMod();
  const cat = montarCatalogo();
  assert.ok(cat.length >= 80, 'catálogo com pelo menos 80 acontecimentos');
  assert.equal(new Set(cat.map((e) => e.id)).size, cat.length);
  for (const e of cat) {
    assert.match(e.d, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(['crise', 'juros', 'eleicao', 'guerra', 'noticia', 'fato'].includes(e.tipo), e.id);
    assert.ok(Array.isArray(e.ativos) && e.ativos.length, e.id + ' sem ativos');
    assert.ok(e.selic && Number.isFinite(e.selic.valor), e.id + ' sem Selic da época');
    for (const f of e.fontes) assert.ok(!f.url || f.url.startsWith('https://'), e.id);
  }
  for (const id of ['subprime_2008', 'covid_2020', 'brumadinho_2019', 'americanas_2023', 'joesley_2017']) assert.ok(cat.some((e) => e.id === id), id);
  assert.ok(cat.filter((e) => e.copom).length >= 15, 'decisões do Copom viram acontecimentos');
  const p = payloadHistorico(Date.parse('2026-12-11T00:00:00Z'));
  assert.equal(p.versao, VERSAO_HISTORICO);
  assert.equal(p.total, p.eventos.length);
});

test('catálogo: Selic na data usa só decisões anteriores (sem olhar o futuro)', async () => {
  const { selicNaData } = await catMod();
  assert.equal(selicNaData('2015-07-29').valor, 13.75, 'no dia da decisão vale a taxa anterior');
  assert.equal(selicNaData('2015-07-30').valor, 14.25);
  assert.equal(selicNaData('2020-03-09').valor, 4.25);
  assert.equal(selicNaData('2008-09-15').direcao, 'alta');
  assert.equal(selicNaData('2018-05-21').direcao, 'corte');
  assert.equal(selicNaData('1990-01-01'), null);
});

test('rota /v1/historico responde JSON público com cache de 1 dia', async () => {
  const { historicoRotaV1447 } = await catMod();
  let visto = null;
  const E = (body, req, env, status, cc) => { visto = { body, status, cc }; return visto; };
  await historicoRotaV1447(new Request('https://x.test/v1/historico'), {}, E);
  assert.equal(visto.status, 200);
  assert.match(visto.cc, /public, max-age=86400/);
  assert.ok(visto.body.eventos.length >= 80);
});

test('worker: rota ligada no bundle de produção e no deploy', () => {
  const w = ler('cloudflare/diario-noticias/producao-snapshot-v894.mjs');
  assert.match(w, /import \{historicoRotaV1447\} from '\.\/historico-v1447\.mjs';/);
  assert.match(w, /pathname==='\/v1\/historico'\)return historicoRotaV1447\(r,e,E\)/);
  const y = ler('.github/workflows/cloudflare-noticias.yml');
  assert.match(y, /cloudflare\/diario-noticias\/historico-v1447\.mjs/);
  const mod = ler('cloudflare/diario-noticias/historico-v1447.mjs');
  assert.doesNotMatch(mod, /supabase\.co|createClient|SUPABASE_/);
});

test('motor: reação mede contra o fechamento anterior, em 1, 5 e 30 pregões', () => {
  const C = serie('2024-01-01', 80, (i) => (i < 40 ? 100 : 90 + (i - 40)));
  const d = M.normCandles(C)[40].d;
  const r = M.reacao(C, d);
  assert.equal(r.antes.c, 100);
  assert.equal(r.janelas[1].pct, -10);
  assert.equal(r.janelas[5].pct, -6);
  assert.equal(r.janelas[30].pct, 19);
  assert.equal(r.voltouEm, 11);
  assert.ok(r.completo);
  assert.ok(r.pior < -10);
  assert.equal(M.reacao(C, '2030-01-01'), null, 'sem pregão depois da data');
});

test('motor: cenário da época ignora qualquer pregão a partir da data', () => {
  const base = serie('2023-01-02', 320, (i) => 100 + i * 0.2);
  const d = M.normCandles(base)[260].d;
  const a = M.cenario(base, base, d, { valor: 10.5, direcao: 'alta' });
  const futuroMudado = base.map((x, i) => (i >= 260 ? [x[0], 1, 1, 1, 1, 0] : x));
  const b = M.cenario(futuroMudado, futuroMudado, d, { valor: 10.5, direcao: 'alta' });
  assert.deepEqual(a, b);
  assert.equal(a.tendencia, 'alta');
  assert.ok(a.base < d);
});

test('motor: comparador aponta diferença importante quando os juros andam ao contrário', () => {
  const hoje = { tendencia: 'alta', drawdown: -2, vol20: 15, dolar30: 0.5, selic: { valor: 13.75, direcao: 'corte' } };
  const igual = M.comparar(hoje, { ...hoje });
  assert.equal(igual.score, 100);
  assert.equal(igual.importantes.length, 0);
  const outro = M.comparar(hoje, { ...hoje, tendencia: 'baixa', selic: { valor: 14.25, direcao: 'alta' } });
  assert.ok(outro.importantes.some((t) => /juros/i.test(t)));
  assert.ok(outro.importantes.some((t) => /Tendência/.test(t)));
  assert.match(outro.leitura, /diferenças importantes/);
  assert.ok(M.comparar(hoje, {}).score === null);
});

test('motor: entende a pergunta e acha acontecimentos parecidos', async () => {
  const q = M.interpretarPergunta('A alta de juros do Copom derruba PETR4 como em 2015?');
  assert.equal(q.tipo, 'juros');
  assert.deepEqual(q.tickers, ['PETR4']);
  assert.equal(q.ano, '2015');
  const { montarCatalogo } = await catMod();
  const cat = montarCatalogo();
  const g = M.buscarParecidos(cat, { tipos: ['guerra'], tk: 'PETR4', palavras: ['petroleo'] });
  assert.ok(g.length && g[0].ev.tipo === 'guerra' && g[0].ev.ativos.includes('PETR4'));
  assert.ok(g[0].porque.length >= 2);
  const v = M.buscarParecidos(cat, { tk: 'VALE3', palavras: M.interpretarPergunta('barragem rompeu').palavras });
  assert.ok(v.slice(0, 2).some((x) => x.ev.id === 'brumadinho_2019'));
});

test('motor: estatística mostra a amostra e avisa quando é pequena', () => {
  const rs = [{ janelas: { 5: { pct: -3 } } }, { janelas: { 5: { pct: 2 } } }, { janelas: { 5: { pct: -1 } } }];
  const e = M.estatistica(rs, 5);
  assert.equal(e.n, 3);
  assert.equal(e.mediana, -1);
  assert.equal(e.positivos, 1);
  assert.equal(e.amostraPequena, true);
  const resp = M.responder({ parecidos: [], livros: [] });
  assert.ok(resp.lacunas.length >= 2);
  assert.match(resp.jaAconteceu, /Não encontrei/);
});

/* ---------- Dados no aparelho (sem IndexedDB: memória) ---------- */
function ambiente() {
  globalThis.DiarioHistoricoMotor = M;
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const regs = [
    { tipo: 'previsao', id: 'p1', origem: 'conselho:graham', categoria: 'preco', tk: 'VALE3', empresa: 'B3:VALE', direcao: 'alta', afirmacao: 'VALE3 sobe em 30 dias', horizonteDias: 30, em: Date.parse('2019-01-10T12:00:00Z') },
    { tipo: 'resultado', ref: 'p1', status: 'erro', em: Date.parse('2019-02-10T12:00:00Z'), valor: { retornoPct: -20 } },
    { tipo: 'previsao', id: 'p2', origem: 'aurea', categoria: 'preco', tk: 'VALE3', empresa: 'B3:VALE', direcao: 'baixa', afirmacao: 'depois do evento', horizonteDias: 10, em: Date.parse('2019-03-01T12:00:00Z') },
  ];
  globalThis.DiarioCentralMemoria = { registros: () => regs.slice() };
  globalThis.DiarioCentralAtivos = { idDe: (t) => (/^VALE/.test(t) ? 'B3:VALE' : /^PETR/.test(t) ? 'B3:PETR' : null), tickersDe: (e) => [e.split(':')[1] + '3'] };
  const kbItens = [];
  globalThis.DiarioCentralConhecimento = {
    empresas: () => ['B3:VALE'],
    linha: () => [{ chave: 'c1', tipo: 'conselho', modulo: 'conselho', tk: 'VALE3', versao: 2, atualizadoEm: '2019-01-20T00:00:00.000Z', titulo: 'Graham: margem de segurança curta', resumo: 'v2', historico: [{ versao: 1, em: '2018-12-01T00:00:00.000Z', titulo: 'Graham: barata', resumo: 'v1' }] }],
    registrar: (it) => { kbItens.push(it); return { ok: true }; },
  };
  globalThis.DiarioCerebroIA = { api: async ({ acao, consulta }) => (acao === 'buscar' && /desastre|mineracao|mineração/i.test(consulta) ? { trechos: [{ titulo_obra: 'Livro de risco', conteudo_chunk: 'Eventos extremos concentram perdas em poucos dias e exigem tamanho de posição prudente.', similarity: 0.6 }] } : { trechos: [] }) };
  const chamadas = [];
  globalThis.fetch = async (url) => {
    chamadas.push(String(url));
    if (String(url).endsWith('/v1/historico')) { const { payloadHistorico } = await catMod(); return new Response(JSON.stringify(payloadHistorico()), { status: 200 }); }
    const u = new URL(url), de = u.searchParams.get('de');
    return new Response(JSON.stringify({ fonte: 'Yahoo Finance', candles: serie(de, 300, (i) => 100 + Math.sin(i / 9) * 5 + i * 0.05) }), { status: 200 });
  };
  delete require.cache[require.resolve('../src/intelligence/historico-dados.js')];
  const Dd = require('../src/intelligence/historico-dados.js');
  return { Dd, chamadas, kbItens, store };
}

test('dados: catálogo vem do worker uma vez e fica guardado no aparelho', async () => {
  const { Dd, chamadas } = ambiente();
  const a = await Dd.catalogo();
  const b = await Dd.catalogo();
  assert.ok(a.eventos.length >= 80 && b === a || b.eventos.length === a.eventos.length);
  assert.equal(chamadas.filter((u) => u.endsWith('/v1/historico')).length, 1);
  assert.ok(chamadas.every((u) => u.startsWith('https://diario-trader.lucianosilva43567.workers.dev/')));
});

test('dados: arquivo de opiniões só acrescenta, guarda versões antigas e confere a corrente', async () => {
  const { Dd } = ambiente();
  const r1 = await Dd.arquivarOpinioes();
  assert.equal(r1.novos, 4, 'duas versões do Conselho e duas previsões');
  const r2 = await Dd.arquivarOpinioes();
  assert.equal(r2.novos, 0);
  assert.equal((await Dd.verificarOpinioes()).ok, true);
  const antes = await Dd.opinioesAntes(['VALE3'], '2019-01-25');
  assert.equal(antes.length, 3, 'só o que foi dito antes da data');
  const prev = antes.find((x) => x.ref === 'p1');
  assert.equal(prev.resultado.status, 'erro');
  assert.ok(!antes.some((x) => x.titulo === 'depois do evento'));
});

test('dados: investigação completa responde as oito perguntas e liga ao cérebro central', async () => {
  const { Dd, kbItens } = ambiente();
  await Dd.arquivarOpinioes();
  const r = await Dd.investigar({ eventoId: 'brumadinho_2019', tk: 'VALE3' });
  for (const k of ['jaAconteceu', 'quando', 'ativos', 'reacao', 'antes', 'livros', 'cenario', 'lacunas']) assert.ok(k in r, k);
  assert.equal(r.linhas[0].id, 'brumadinho_2019');
  assert.ok(r.reacao.estatistica[5].n >= 1);
  assert.ok(r.linhas[0].reacoes.VALE3.antes.d < '2019-01-25');
  assert.ok(r.antes.length >= 1, 'opinião registrada antes aparece');
  assert.equal(r.livros[0].obra, 'Livro de risco');
  assert.ok(r.cenario.hoje && r.cenario.maisParecido);
  assert.ok(kbItens.some((x) => x.modulo === 'historico' && x.tipo === 'cenario' && x.tk === 'VALE3'));
  assert.equal((await Dd.investigacoes())[0].alvo, 'VALE3');
});

test('dados: backup exporta e importa sem duplicar e sem sobrescrever corrente existente', async () => {
  const { Dd, store } = ambiente();
  store.set('central-memoria-v1446:local', JSON.stringify([{ tipo: 'previsao', id: 'x' }]));
  const j = await Dd.exportar();
  assert.equal(j.tipo, 'memoria-historica');
  assert.ok(j.opinioes.length >= 4);
  const r = await Dd.importar(JSON.parse(JSON.stringify(j)));
  assert.equal(r.ok, true);
  assert.equal(r.opinioes, 0, 'nada duplicado');
  assert.ok(!r.extra.includes('livro de registros'), 'corrente local não é sobrescrita');
  assert.equal((await Dd.importar({ tipo: 'outro' })).ok, false);
});

test('app: scripts na ordem certa, no service worker e sem timers, polling ou Supabase', () => {
  const html = ler('src/index.html');
  const pos = ['central-ui', 'historico-motor', 'historico-dados', 'historico-ui'].map((n) => html.indexOf(`src/intelligence/${n}.js`));
  assert.ok(pos.every((p) => p > 0) && pos.every((p, i) => !i || p > pos[i - 1]));
  const sw = ler('src/service-worker.js');
  for (const n of ['historico-motor', 'historico-dados', 'historico-ui']) assert.ok(sw.includes(`"src/intelligence/${n}.js"`), n);
  for (const f of ['historico-motor', 'historico-dados', 'historico-ui']) {
    const s = ler(`src/intelligence/${f}.js`);
    assert.doesNotMatch(s, /setInterval|supabase\.co|createClient|SUPABASE_/, f);
  }
  assert.doesNotMatch(ler('src/intelligence/historico-motor.js'), /fetch\(|indexedDB|localStorage/, 'motor é puro');
  assert.match(ler('src/shared/ficha-ativo.js'), /sec\('memhist','Já aconteceu antes\?'/);
  assert.match(ler('src/market/extremos-ui-v1329.js'), /data-hist-ev=/);
  assert.equal(JSON.parse(ler('release.config.json')).version >= 1447, true);
});
