'use strict';
// v1448: mais fontes de notícias (Brasil, exterior e cripto) no mesmo feed da borda.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const mod = () => import('../cloudflare/diario-noticias/noticias-fontes-v1448.mjs');
const agora = Date.parse('2026-12-11T14:00:00Z');
const rss = (itens) => '<rss><channel>' + itens.map(([t, l, d]) =>
  `<item><title><![CDATA[${t}]]></title><link>${l}</link><pubDate>${new Date(d).toUTCString()}</pubDate></item>`).join('') + '</channel></rss>';

test('v1448: lista tem bem mais fontes por grupo, ids únicos e só endereços https gratuitos', async () => {
  const { FONTES_V1448, contagemFontesV1448 } = await mod();
  const c = contagemFontesV1448();
  assert.ok(c.brasil >= 15, 'Brasil: ' + c.brasil);
  assert.ok(c.exterior >= 25, 'exterior: ' + c.exterior);
  assert.ok(c.cripto >= 10, 'cripto: ' + c.cripto);
  assert.equal(c.x, 7);
  assert.equal(new Set(FONTES_V1448.map((f) => f.id)).size, FONTES_V1448.length);
  assert.equal(new Set(FONTES_V1448.map((f) => f.nome)).size, FONTES_V1448.length);
  for (const f of FONTES_V1448) {
    assert.match(f.url, /^https:\/\//);
    assert.doesNotMatch(f.url, /(api[_-]?key|token|apikey)=/i, f.nome);
    assert.ok(['brasil', 'exterior', 'cripto'].includes(f.grupo), f.nome);
    if (f.formato !== 'gnews') assert.ok(f.host, f.nome + ' precisa de host para validar links');
  }
});

test('v1448: rodízio busca no máximo X + lote por coleta e cobre todas as fontes', async () => {
  const { FONTES_V1448, loteDaRodadaV1448, LOTE_V1448 } = await mod();
  let r = 0; const vistas = new Set();
  const { voltas } = loteDaRodadaV1448(0);
  for (let i = 0; i < voltas; i++) {
    const l = loteDaRodadaV1448(r);
    assert.ok(l.fontes.length <= 7 + LOTE_V1448);
    l.fontes.forEach((f) => vistas.add(f.id));
    r = l.proxima;
  }
  assert.equal(r, 0, 'volta ao começo');
  assert.equal(vistas.size, FONTES_V1448.length);
  const primeiro = loteDaRodadaV1448(0).fontes.filter((f) => !f.fixa);
  for (const g of ['brasil', 'exterior', 'cripto']) assert.ok(primeiro.some((f) => f.grupo === g), 'lote mistura ' + g);
});

test('v1448: manchete sem palavra-chave não some mais; ruído e link de outro domínio continuam fora', async () => {
  const { lerRSSV1448, lerGoogleNewsV1448 } = await mod();
  const f = { id: 'exame', nome: 'Exame', grupo: 'brasil', host: 'exame.com' };
  const x = rss([
    ['Magazine Luiza anuncia novo plano de expansão', 'https://exame.com/negocios/magalu/', agora - 60000],
    ['Resultado da Mega-Sena de hoje', 'https://exame.com/loterias/', agora - 60000],
    ['Matéria de outro site', 'https://golpe.example/x', agora - 60000],
    ['Notícia muito antiga sobre a bolsa', 'https://exame.com/velha/', agora - 3 * 86400000],
  ]);
  const a = lerRSSV1448(x, f, agora);
  assert.equal(a.length, 1);
  assert.equal(a[0].tema, 'mercado');
  assert.equal(a[0].fid, 'exame');
  const cripto = lerRSSV1448(rss([['XRP salta 8% após decisão judicial', 'https://cointelegraph.com/news/xrp', agora - 1000]]),
    { id: 'cointelegraph', nome: 'Cointelegraph', grupo: 'cripto', host: 'cointelegraph.com', temaFixo: 'cripto' }, agora);
  assert.equal(cripto[0].tema, 'cripto');
  const g = '<rss><channel><item><title>Ibovespa sobe com bancos - Valor Investe</title><link>https://news.google.com/rss/articles/abc</link><pubDate>' +
    new Date(agora - 5000).toUTCString() + '</pubDate><source url="https://valorinveste.globo.com">Valor Investe</source></item></channel></rss>';
  const gi = lerGoogleNewsV1448(g, { id: 'gn-br', nome: 'Google Notícias · mercado BR', grupo: 'brasil', formato: 'gnews', agregador: true }, agora);
  assert.equal(gi[0].t, 'Ibovespa sobe com bancos');
  assert.equal(gi[0].fonte, 'Valor Investe (Google Notícias)');
});

test('v1448: coleta guarda manchetes das fontes que ficaram fora desta rodada e grava estado por fonte', async () => {
  const { coletarNoticiasV1448, loteDaRodadaV1448, FONTES_V1448 } = await mod();
  const lote0 = loteDaRodadaV1448(0).fontes;
  const fora = FONTES_V1448.find((f) => !f.fixa && !lote0.includes(f));
  const anterior = {
    atualizadoEm: new Date(agora - 120000).toISOString(), rodadaV1448: 0,
    itens: [
      { t: 'Manchete guardada de outra rodada sobre juros', l: 'https://exemplo/guardada', fonte: fora.nome, fid: fora.id, d: new Date(agora - 3600e3).toISOString(), tema: 'politica_economica' },
      { t: 'Manchete de ontem que já venceu sobre juros', l: 'https://exemplo/velha', fonte: fora.nome, fid: fora.id, d: new Date(agora - 30 * 3600e3).toISOString(), tema: 'politica_economica' },
      { t: 'Finnhub antiga sobre juros americanos', l: 'https://exemplo/fh', fonte: 'Finnhub general', d: new Date(agora - 600e3).toISOString(), tema: 'politica_economica' },
    ],
    eventos: [],
  };
  const pedidos = [];
  const fetcher = async (url) => {
    if (String(url).startsWith('https://translate.googleapis.com/')) {
      const q = decodeURIComponent(new URL(url).searchParams.get('q'));
      return new Response(JSON.stringify([[[q.split('\n').map((t) => 'PT ' + t).join('\n'), q]]]));
    }
    pedidos.push(url);
    const f = FONTES_V1448.find((x) => x.url === url);
    if (f.id === 'infomoney') return new Response('erro', { status: 503 });
    const host = Array.isArray(f.host) ? f.host[0] : f.host || 'news.google.com';
    const link = f.formato === 'x' ? `https://x.com/${f.perfil}/status/1${pedidos.length}` : `https://www.${host}/n/${f.id}`;
    return new Response(rss([[`${f.nome}: Fed e juros movem o dólar hoje ${f.id}`, link, agora - 60000]]));
  };
  let novosAgrupados = null;
  const s = await coletarNoticiasV1448(fetcher, agora, anterior, (novos) => { novosAgrupados = novos; return [{ id: 'evt' }]; });
  assert.equal(pedidos.length, lote0.length);
  assert.equal(s.rodadaV1448, 1);
  assert.ok(s.itens.some((x) => x.l === 'https://exemplo/guardada'), 'fonte fora do lote continua');
  assert.ok(!s.itens.some((x) => x.l === 'https://exemplo/velha'), 'mais de 24 h sai');
  assert.ok(!s.itens.some((x) => x.l === 'https://exemplo/fh'), 'Finnhub volta pela própria coleta');
  assert.ok(s.fontesIndisponiveis.includes('InfoMoney'));
  assert.ok(s.fontesOk.includes('X · @FirstSquawk'));
  const x = s.itens.find((i) => i.fonte === 'X · @FirstSquawk');
  assert.ok(x.t.startsWith('PT ') && x.tOrig && x.en, 'manchete do X chega traduzida');
  assert.ok(novosAgrupados.some((i) => i.tOrig), 'eventos do Início usam o título traduzido');
  assert.ok(s.traduzidasV1448 > 0);
  assert.equal(s.estadoFontesV1448.infomoney.ok, 0);
  assert.ok(novosAgrupados.every((x) => x.l !== 'https://exemplo/guardada'), 'agrupador só recebe manchete nova');
  assert.deepEqual(s.eventos, [{ id: 'evt' }]);
  assert.ok(s.itens.length <= 240);
});

test('v1448: Worker de produção usa a nova coleta, uma gravação KV por ciclo, e o app aceita o feed maior', async () => {
  const w = fs.readFileSync('cloudflare/diario-noticias/producao-snapshot-v894.mjs', 'utf8');
  assert.match(w, /import \{coletarNoticiasV1448\} from '\.\/noticias-fontes-v1448\.mjs'/);
  assert.match(w, /await coletarNoticiasV1448\(fetch,e\.scheduledTime,a,Ye,void 0,\{ai:t\.AI\}\)/);
  assert.equal((w.match(/gravarQuente\(t,yt/g) || []).length, 1); // v1791: gravação no D1
  const y = fs.readFileSync('.github/workflows/cloudflare-noticias.yml', 'utf8');
  assert.match(y, /noticias-fontes-v1448\.mjs/);
  assert.match(y, /v1448-mais-fontes-noticias\.test\.cjs/);
  const app = fs.readFileSync('src/domains/core/04-analises-e-estudos.js', 'utf8');
  assert.match(app, /obj\.itens\.slice\(0,240\)/);
  assert.match(app, /accepted\.length === 240/);
});

test('v1448: cron de produção grava o feed novo no KV com o rodízio', async () => {
  const { default: worker } = await import('../cloudflare/diario-noticias/producao-snapshot-v894.mjs');
  const map = new Map();
  const cache = { get: async (k, tipo) => { const v = map.get(k); return v == null ? null : tipo === 'json' ? JSON.parse(v) : v; }, put: async (k, v) => map.set(k, v) };
  const antigo = global.fetch;
  const quando = Date.parse('2026-12-11T14:04:00Z');
  global.fetch = async (url) => {
    const u = String(url);
    if (/fxtwitter|infomoney|cointelegraph|news\.google/.test(u)) {
      const link = /fxtwitter\.com\/(\w+)/.exec(u) ? `https://x.com/${/fxtwitter\.com\/(\w+)/.exec(u)[1]}/status/99` : /infomoney/.test(u) ? 'https://www.infomoney.com.br/x/' : /news\.google/.test(u) ? 'https://news.google.com/rss/articles/' + u.length : 'https://cointelegraph.com/news/a';
      return new Response(rss([['Fed decide juros e bitcoin reage ' + u.length, link, quando - 60000]]));
    }
    throw Error('offline no teste');
  };
  try {
    const tarefas = [];
    await worker.scheduled({ scheduledTime: quando, cron: '*/2 * * * *' }, { NEWS_CACHE: cache, ALLOWED_ORIGIN: 'https://meudiariotrade.github.io' }, { waitUntil: (p) => tarefas.push(p) });
    await Promise.allSettled(tarefas);
    const s = JSON.parse(map.get('diario:noticias:v1') || 'null');
    assert.ok(s, 'snapshot gravado');
    assert.equal(s.rodadaV1448, 1);
    assert.ok(s.itens.length >= 2);
    assert.ok(s.fontesOk.includes('InfoMoney'));
    assert.ok(Array.isArray(s.eventos) && s.eventos.length >= 1);
  } finally { global.fetch = antigo; }
});

test('v1449: manchetes em inglês chegam traduzidas da borda e a tradução é reaproveitada', async () => {
  const { FONTES_V1448, inglesV1448, traduzirItensV1448 } = await mod();
  const por = (id) => FONTES_V1448.find((f) => f.id === id);
  for (const id of ['cnbc', 'reuters', 'coindesk', 'gn-cripto-us', 'x-firstsquawk']) assert.equal(inglesV1448(por(id)), true, id);
  for (const id of ['infomoney', 'valor', 'livecoins', 'portaldobitcoin', 'gn-cripto-br', 'folha']) assert.equal(inglesV1448(por(id)), false, id);
  let chamadas = 0;
  const fetcher = async (url) => {
    chamadas++;
    assert.match(String(url), /^https:\/\/translate\.googleapis\.com\/translate_a\/single\?client=gtx&sl=en&tl=pt/);
    const q = decodeURIComponent(new URL(url).searchParams.get('q'));
    return new Response(JSON.stringify([[[q.split('\n').map((t) => 'PT: ' + t).join('\n'), q]]]));
  };
  const itens = [
    { t: 'Stocks rally as Fed holds rates', l: 'https://cnbc.com/a', en: 1 },
    { t: 'Bitcoin tops record high', l: 'https://coindesk.com/b', en: 1 },
    { t: 'Ibovespa sobe com Petrobras', l: 'https://infomoney.com.br/c' },
  ];
  assert.equal(await traduzirItensV1448(fetcher, itens), 2);
  assert.equal(chamadas, 1);
  assert.equal(itens[0].t, 'PT: Stocks rally as Fed holds rates');
  assert.equal(itens[0].tOrig, 'Stocks rally as Fed holds rates');
  assert.equal(itens[2].t, 'Ibovespa sobe com Petrobras');
  // Mesma manchete lida de novo: usa a tradução anterior, sem chamar o tradutor.
  const de_novo = [{ t: 'Stocks rally as Fed holds rates', l: 'https://cnbc.com/a', en: 1 }];
  assert.equal(await traduzirItensV1448(fetcher, de_novo, itens), 0);
  assert.equal(chamadas, 1);
  assert.equal(de_novo[0].t, 'PT: Stocks rally as Fed holds rates');
  // Tradutor fora do ar: manchete segue em inglês para o app traduzir.
  const fora = [{ t: 'Oil falls on OPEC output', l: 'https://x.com/1', en: 1 }];
  assert.equal(await traduzirItensV1448(async () => new Response('', { status: 429 }), fora), 0);
  assert.equal(fora[0].t, 'Oil falls on OPEC output');
  assert.equal(fora[0].tOrig, undefined);
  const app = fs.readFileSync('src/domains/core/04-analises-e-estudos.js', 'utf8');
  assert.match(app, /trad:!!n\.tOrig,ing:!!n\.en&&!n\.tOrig/);
  assert.match(app, /if \(n\.trad\) return false;\s*if \(n\.ing\) return true;/);
});

test('v1451: tradução usa o tradutor do Chrome quando o primeiro falha e marca manchetes antigas sem a marca', async () => {
  const { traduzirItensV1448 } = await mod();
  const urls = [];
  const fetcher = async (url) => {
    urls.push(String(url));
    if (String(url).startsWith('https://translate.googleapis.com/')) return new Response('', { status: 429 });
    const qs = new URL(url).searchParams.getAll('q');
    return new Response(JSON.stringify(qs.map((q) => ['PT ' + q, 'en'])));
  };
  const itens = [
    { t: 'Fed holds rates steady again', l: 'https://cnbc.com/z', fid: 'cnbc' },
    { t: 'Ibovespa fecha em alta', l: 'https://infomoney.com.br/z', fid: 'infomoney' },
  ];
  const diag = {};
  assert.equal(await traduzirItensV1448(fetcher, itens, [], undefined, diag), 1);
  assert.equal(itens[0].en, 1);
  assert.equal(itens[0].t, 'PT Fed holds rates steady again');
  assert.equal(itens[1].t, 'Ibovespa fecha em alta');
  assert.ok(urls.some((u) => u.startsWith('https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=en&tl=pt&q=')));
  assert.deepEqual({ pendentes: diag.pendentes, feitas: diag.feitas, erro: diag.erro }, { pendentes: 1, feitas: 1, erro: null });
});

test('v1451: sem o tradutor do Google, a borda traduz com o Workers AI já ligado ao Worker', async () => {
  const { traduzirItensV1448, MODELO_TRADUCAO_V1451 } = await mod();
  const chamadas = [];
  const ai = { run: async (modelo, entrada) => { chamadas.push([modelo, entrada]); return { translated_text: 'PT ' + entrada.text }; } };
  const itens = [{ t: 'Oil falls as OPEC raises output', l: 'https://cnbc.com/o', fid: 'cnbc' }];
  const diag = {};
  assert.equal(await traduzirItensV1448(async () => new Response('', { status: 403 }), itens, [], undefined, diag, ai), 1);
  assert.equal(itens[0].t, 'PT Oil falls as OPEC raises output');
  assert.equal(chamadas[1][0], MODELO_TRADUCAO_V1451);
  assert.deepEqual(chamadas[1][1], { text: 'Oil falls as OPEC raises output', source_lang: 'english', target_lang: 'portuguese' });
  assert.equal(diag.erro, null);
});

test('v1451: depois que o Google recusa a Cloudflare, a coleta vai direto ao Workers AI por 1 hora', async () => {
  const { coletarNoticiasV1448, FONTES_V1448 } = await mod();
  const lista = FONTES_V1448.filter((f) => f.id === 'cnbc');
  const urls = [];
  const fetcher = async (url) => {
    urls.push(String(url));
    if (/google/.test(String(url))) return new Response('', { status: 429 });
    return new Response(rss([['Oil falls as OPEC raises output again', 'https://www.cnbc.com/n/' + urls.length, agora - 60000]]));
  };
  const ai = { run: async (_m, e) => ({ translated_text: 'PT ' + e.text }) };
  const a = await coletarNoticiasV1448(fetcher, agora, null, null, lista, { ai });
  assert.equal(a.traducaoV1448.feitas, 1);
  assert.match(a.traducaoV1448.google, /gtx HTTP 429; chrome HTTP 429/);
  assert.equal(a.itens[0].t, 'PT Oil falls as OPEC raises output again');
  urls.length = 0;
  const b = await coletarNoticiasV1448(fetcher, agora + 600e3, { ...a, itens: [] }, null, lista, { ai });
  assert.ok(!urls.some((u) => /google/.test(u)), 'não insiste no Google');
  assert.equal(b.traducaoV1448.googlePulado, 1);
  assert.equal(b.traducaoV1448.desde, a.traducaoV1448.em);
  const c = await coletarNoticiasV1448(fetcher, agora + 3700e3, { ...b, itens: [] }, null, lista, { ai });
  assert.ok(urls.some((u) => /google/.test(u)), 'tenta o Google de novo depois de 1 hora');
  assert.equal(c.traducaoV1448.feitas, 1);
});

test('v1452: o Workers AI traduz o lote inteiro numa chamada só (limite de subrequisições da Cloudflare)', async () => {
  const { traduzirTitulosV1448, MODELO_LOTE_V1452 } = await mod();
  const chamadas = [];
  const ai = { run: async (modelo, entrada) => {
    chamadas.push(modelo);
    const linhas = entrada.messages[1].content.split('\n');
    return { response: 'Aqui estão as traduções:\n' + linhas.map((l) => l.replace(/^(\d+)\. /, '$1. PT ')).join('\n') };
  } };
  const r = await traduzirTitulosV1448(null, ['Fed holds rates', 'Oil falls again', 'Bitcoin tops record'], ai, true);
  assert.deepEqual(r, ['PT Fed holds rates', 'PT Oil falls again', 'PT Bitcoin tops record']);
  assert.deepEqual(chamadas, [MODELO_LOTE_V1452]);
});

test('v1452: sem subrequisições sobrando, para no primeiro erro e guarda o que já traduziu', async () => {
  const { traduzirItensV1448 } = await mod();
  let n = 0;
  const ai = { run: async (_m, e) => {
    n++;
    if (e.messages) return { response: '1. Fed mantém os juros' };
    throw Error('Too many subrequests by single Worker invocation.');
  } };
  const itens = [
    { t: 'Fed holds rates steady', l: 'https://cnbc.com/a', fid: 'cnbc' },
    { t: 'Oil falls again today', l: 'https://cnbc.com/b', fid: 'cnbc' },
    { t: 'Gold rises on safe haven', l: 'https://cnbc.com/c', fid: 'cnbc' },
  ];
  const diag = {};
  assert.equal(await traduzirItensV1448(null, itens, [], undefined, diag, ai, true), 1);
  assert.equal(itens[0].t, 'Fed mantém os juros');
  assert.equal(itens[1].t, 'Oil falls again today');
  assert.equal(n, 2, 'não insiste depois do erro');
  assert.match(diag.ia, /Too many subrequests/);
});
