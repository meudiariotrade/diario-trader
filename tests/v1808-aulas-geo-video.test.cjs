'use strict';
/* v1808 — Aula de geopolítica em vídeo: o roteiro sai do texto da aula (sem IA nova, sem preço falado), a voz só fala
 * o roteiro guardado no ramo aulas-voz, o player abre a aula pelo id geo-..., e a tela mostra o vídeo só com a voz pronta. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const R = path.join(__dirname, '..'), ler = (f) => fs.readFileSync(path.join(R, f), 'utf8');
const { T0, H, resultado, evento, MERC, d1 } = require('./helpers/aula-geo-v1808.cjs');
const N = () => import('../cloudflare/diario-noticias/aulas-geo-v1806.mjs'), G = () => import('../cloudflare/diario-screeners/aula-geopolitica-v1806.mjs'), S = () => import('../scripts/videoaula-geo.mjs');
const V = require('../src/studies/videoaula-v1718.js'), { LIMITE } = require('../scripts/gerar-videoaula.cjs');
async function aula(merc = MERC) { const m = await N(); return m.montarAula({ resultado: (await G()).limpar(resultado()), modelo: 'gemini-3.6-flash', busca: true, sites: ['reuters.com'] }, evento(), merc, T0); }

test('roteiro: o texto da aula inteiro vira falas, em partes que cabem num áudio, sem preço e sem fontes faladas', async () => {
  const a = await aula(), { roteiroGeo } = await S(), r = roteiroGeo(a);
  assert.equal(r.id, a.id); assert.equal(r.v, 1); assert.deepEqual(r.velas, {}); assert.ok(r.fontes.includes('Reuters'));
  assert.equal(r.blocos[0].t, 'Abertura'); assert.equal(r.blocos[0].f[0].t.k, 'tit'); assert.match(r.blocos[0].f[1].d, /não diz qual lado está certo/);
  const nomes = [...new Set(r.blocos.map((b) => b.t.replace(/ \(continuação\)$/, '')))];
  assert.deepEqual(nomes, ['Abertura', 'O que aconteceu', 'Como chegamos aqui', 'Quem está envolvido', 'O argumento de cada lado', 'Quem ganha e quem perde', 'O caminho até os mercados', 'Fato, interpretação e dúvida', 'Cenários e o que acompanhar', 'Revisão', 'Resumo']);
  for (const b of r.blocos) { assert.ok(b.f[0].t.k, 'cada parte começa com uma tela: ' + b.t); assert.ok(V.texto(b).length <= LIMITE, b.t + ' cabe num áudio'); for (const f of b.f) { assert.ok(!/\*\*|https?:/.test(f.d), 'sem marcação nem link'); if (f.t.i) for (const x of f.t.i) assert.ok(x.length <= 90, 'linha curta na tela: ' + x); } }
  const tudo = r.blocos.map(V.texto).join(' ');
  for (const p of resultado().aconteceu) assert.ok(tudo.includes(p.slice(0, 80)), 'o que aconteceu, inteiro');
  for (const x of resultado().historico) assert.ok(tudo.includes(x.periodo + '. ' + x.texto.slice(0, 40)), 'história: ' + x.periodo);
  assert.match(tudo, /Estados Unidos\. O que diz querer: Diz querer tirar um posto de escuta/); assert.match(tudo, /Cuba: perde\./); assert.match(tudo, /China: efeito incerto\./);
  assert.match(tudo, /Pergunta: Quando começou o embargo\? Resposta: Em 1962\./);
  assert.ok(!/78,40|2\.711|6,12|Último preço|Como os mercados estavam/.test(tudo), 'a tabela de preços fica só no texto');
  assert.ok(!/30\/12\/2026|jornais diferentes entre/.test(tudo), 'aviso com data fica só no texto');
  assert.match(r.blocos.at(-1).f.at(-1).d, /Fim da aula/);
  /* o player monta as telas e desenha sem erro */
  const telas = V.telas(r); assert.equal(telas.length, r.blocos.length); const k = r.blocos.findIndex((b) => b.t === 'Quem está envolvido'), t = telas[k][2]; assert.equal(t.k, 'lis'); assert.deepEqual(t.i.map((z) => z.q), ['Estados Unidos', 'Cuba', 'China'], 'a lista cresce com a fala');
  const g = new Proxy({ measureText: (s) => ({ width: String(s).length * 7 }) }, { get: (o, k) => (k in o ? o[k] : typeof k === 'string' && /^[a-z]/.test(k) && !['font', 'fillStyle', 'strokeStyle', 'globalAlpha', 'lineWidth', 'textAlign', 'textBaseline', 'lineJoin', 'lineCap', '__dpr'].includes(k) ? () => {} : o[k]), set: (o, k, v) => { o[k] = v; return true; } });
  for (const [i, b] of telas.entries()) for (const x of b) V.quadro(g, 390, 260, x, 1, 5, r.velas, { bg: '#000', tx: '#fff', mut: '#999', gr: '#333', up: '#0f0', dn: '#f00', az: '#00f', am: '#fa0', veu: '#0001' }, r.mac), assert.ok(i >= 0);
  assert.equal(JSON.stringify(roteiroGeo(a)), JSON.stringify(r), 'mesmo texto, mesmo roteiro: a voz não muda');
  assert.throws(() => roteiroGeo({ id: '../x', cap: a.cap }), /aula sem capítulo/);
});

test('roteiro: parágrafo comprido demais é dividido nas frases', async () => {
  const { frase } = require('./helpers/aula-geo-v1808.cjs'), m = await N(), g = await G();
  const longo = Array.from({ length: 14 }, (_, i) => frase(i, 40)).join(' ');
  const a = m.montarAula({ resultado: g.limpar(resultado({ aconteceu: [longo, frase(2, 100)] })), modelo: 'm', busca: false, sites: [] }, evento(), null, T0), r = (await S()).roteiroGeo(a);
  for (const b of r.blocos) assert.ok(V.texto(b).length <= LIMITE, b.t);
  assert.ok(r.blocos.filter((b) => b.t.startsWith('O que aconteceu')).length >= 2, 'continua na parte seguinte');
});

test('guardar: busca só aula nova na rota, nunca reescreve roteiro guardado; rota fora do ar não quebra a rotina', async () => {
  const { guardarGeo } = await S(), a = await aula(), pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'geo-')), pedidos = [];
  const fetch = async (u) => { pedidos.push(u); return new Response(JSON.stringify(u.includes('?id=') ? { aula: a } : { aulas: [{ id: a.id }, { id: '../../etc' }] }), { status: 200 }); };
  let r = await guardarGeo(pasta, { fs, path, fetch, url: 'https://w/v1/aulas-geo' });
  assert.equal(r.novos, 1); assert.deepEqual(Object.keys(r.aulas), [a.id]); assert.deepEqual(pedidos, ['https://w/v1/aulas-geo', 'https://w/v1/aulas-geo?id=' + a.id]);
  fs.writeFileSync(path.join(pasta, 'geo', a.id + '.json'), JSON.stringify({ ...r.aulas[a.id], titulo: 'guardado' }));
  r = await guardarGeo(pasta, { fs, path, fetch, url: 'https://w/v1/aulas-geo' }); assert.equal(r.novos, 0); assert.equal(r.aulas[a.id].titulo, 'guardado');
  r = await guardarGeo(pasta, { fs, path, fetch: async () => { throw new Error('sem rede'); }, url: 'https://w/v1/aulas-geo' }); assert.equal(r.novos, 0); assert.equal(Object.keys(r.aulas).length, 1);
  const vz = ler('scripts/vozes-aulas.mjs'); assert.match(vz, /const aulas = \{ \.\.\.geo\.aulas, \.\.\./, 'geopolítica vai antes na fila da voz'); assert.match(vz, /id === 'geo'/, 'a limpeza dos mp3 não mexe nos roteiros');
  assert.match(ler('.github/workflows/vozes-aulas.yml'), /scripts\/videoaula-geo\.mjs/);
});

test('voz: id geo-... fala o roteiro do ramo aulas-voz; id comum continua no main', async () => {
  const { vozAulaV1742 } = await import('../cloudflare/diario-screeners/voz-aulas-v1742.mjs'), r = (await S()).roteiroGeo(await aula()), urls = [], velho = globalThis.fetch;
  globalThis.fetch = async (u) => { urls.push(String(u)); if (/indice\.json$/.test(u)) return new Response('{}', { status: 200 }); return new Response(JSON.stringify(r), { status: 200 }); };
  const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s }); let falou = '';
  try {
    const res = await vozAulaV1742(new URL('https://x/v1/voz-aula?id=' + r.id + '&b=1'), { GEMINI_API_KEY: 'k' }, { method: 'GET' }, async (env, t) => { falou = t; return new Uint8Array(2000); }, json);
    assert.equal(res.status, 200); assert.equal(urls[0], 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/aulas-voz/geo/' + r.id + '.json'); assert.equal(falou, V.texto(r.blocos[1]).replace(/\s+/g, ' ').trim());
    urls.length = 0; await vozAulaV1742(new URL('https://x/v1/voz-aula?id=candles-topo&b=0'), {}, { method: 'GET' }, async () => new Uint8Array(2000), json);
    assert.match(urls[0], /\/main\/src\/studies\/videoaulas\/candles-topo\.json$/);
    assert.equal((await vozAulaV1742(new URL('https://x/v1/voz-aula?id=geo-1/../../x&b=0'), {}, { method: 'GET' }, null, json)).status, 400);
  } finally { globalThis.fetch = velho; }
});

test('player e tela: vídeo da aula só aparece com a voz de todas as partes pronta; abre o roteiro do ramo aulas-voz', async () => {
  const id = 'geo-20261230-o-ataque-em-havana-abcde';
  assert.equal(V.liberada(id), false, 'sem nome registrado'); assert.equal(V.geo('candles-topo', 'x'), false, 'só registra id de geopolítica');
  assert.equal(V.geo(id, 'O ataque em Havana'), true); assert.equal(V.nome(id), 'O ataque em Havana'); assert.equal(V.liberada(id), false, 'voz ainda não pronta');
  const fonte = ler('src/studies/videoaula-v1718.js');
  assert.match(fonte, /ehGeo\(id\) \? VOZES \+ 'geo\/' \+ id \+ '\.json'/); assert.match(fonte, /Assistir à aula em vídeo/); assert.match(fonte, /Texto escrito por IA/);
  /* tela da aula: aviso enquanto a voz não fica pronta; depois, o botão do vídeo */
  const C = require('../src/studies/curso-leitor-v1686.js'), store = {}, salvo = [globalThis.localStorage, globalThis.DiarioCursos, globalThis.DiarioVideoaula];
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } }; globalThis.DiarioCursos = C;
  let pronto = false; globalThis.DiarioVideoaula = { geo: V.geo, liberada: () => pronto, convite: (x) => '<button data-videoaula="' + x + '">Assistir à aula em vídeo</button>', indice: async () => ({}) };
  delete require.cache[require.resolve('../src/studies/aulas-geo-v1806.js')];
  try {
    const A = require('../src/studies/aulas-geo-v1806.js'), a = await aula();
    let h = A.telaAula(a); assert.match(h, /data-ag-video-espera="1"/); assert.match(h, /fica pronto algumas horas depois do texto/); assert.ok(!/data-videoaula=/.test(h));
    A.usar([{ id: a.id, em: T0, titulo: a.titulo, jornais: 4 }], [a]); assert.ok(!/Tem vídeo/.test(A.secaoHtml()));
    pronto = true; h = A.telaAula(a); assert.match(h, new RegExp('data-videoaula="' + a.id + '"')); assert.ok(h.indexOf('data-videoaula') < h.indexOf('cap1667'), 'vídeo antes do texto');
    assert.match(A.secaoHtml(), /Tem vídeo/);
  } finally { [globalThis.localStorage, globalThis.DiarioCursos, globalThis.DiarioVideoaula] = salvo; }
});

test('diagnóstico: mostra os fatos de geopolítica, quantos jornais, se viraram candidatos e o erro de cada tentativa', async () => {
  const m = await N(), db = d1(), env = { HISTORICO: db };
  await m.cronAulasGeo(T0, env, { ia: async () => ({ ok: false, motivo: 'nenhuma', tentativas: ['m1: HTTP 429'] }), noticias: { eventos: [evento()] } });
  const o = await m.diagnostico(env, { noticias: { eventos: [evento(), evento({ id: 'x', titulo: 'Ibovespa sobe com Vale' })] } }, T0 + 10 * 60e3);
  assert.equal(o.eventos, 2); assert.equal(o.geopoliticos.length, 1); assert.equal(o.geopoliticos[0].jornais, 4); assert.equal(o.geopoliticos[0].candidato, false, 'tentou há 10 min: espera');
  assert.equal(o.tentativas[0].evento, 'ev-cuba'); assert.match(o.tentativas[0].erro, /m1: HTTP 429/); assert.equal(o.ia, false); assert.equal(o.d1, true);
  const E = (x, req, e, st = 200) => new Response(JSON.stringify(x), { status: st });
  const r = await (await m.rotaAulasGeo(new Request('https://w/v1/aulas-geo?diag=1'), env, E, { cache: null, noticias: { eventos: [] } })).json(); assert.equal(r.versao, 1808); assert.equal(r.eventos, 0);
  void H;
});

test('as 3 primeiras aulas (Cuba, Israel e Irã, China e Taiwan): passam nas regras da IA, sem preço, com vídeo, e entram no D1 uma vez', async () => {
  const { AULAS_INICIAIS_V1808: A } = await import('../cloudflare/diario-noticias/aulas-geo-iniciais-v1808.mjs'), B = await import('../scripts/aulas-geo-iniciais-v1808.mjs'), g = await G(), m = await N(), { roteiroGeo } = await S();
  assert.equal(B.texto(B.montar()), ler('cloudflare/diario-noticias/aulas-geo-iniciais-v1808.mjs'), 'arquivo gerado em dia: rode node scripts/aulas-geo-iniciais-v1808.mjs');
  assert.deepEqual(A.map((a) => a.lugares.join(',')), ['cuba', 'ira,israel', 'china,taiwan']);
  for (const [i, nome] of ['cuba', 'israel-ira', 'china-taiwan'].entries()) {
    const a = A[i], fonte = JSON.parse(ler('scripts/geo-iniciais-v1808/' + nome + '.json'));
    assert.equal(g.motivoRecusa(g.limpar(fonte.resultado)), '', nome + ' passa nas regras da IA (campos, tamanho, juízo de valor)');
    assert.equal(a.cap.secoes.length, 11, nome + ': 8 seções, revisão, resumo e fontes');
    assert.ok(!/Último preço|Como os mercados estavam/.test(JSON.stringify(a.cap)), nome + ': sem preço que envelhece');
    assert.match(JSON.stringify(a.cap.secoes[0]), /Aula montada em 30\/12\/2026 a partir d[aeo]/); assert.equal(a.evento.n, 0, 'não diz "jornais" quando a fonte é instituto');
    for (const f of a.evento.fontes) assert.match(f.url, /^https:\/\/[a-z0-9.-]+\//);
    const r = roteiroGeo(a); for (const b of r.blocos) assert.ok(V.texto(b).length <= LIMITE, nome + ': ' + b.t); assert.match(r.blocos[0].f[1].d, /fontes de notícias e de análise/);
  }
  assert.match(JSON.stringify(A[2].cap.secoes[0]), /Não houve invasão nem ataque a Taiwan em 2026/, 'o título pedido falava em invasão; a aula diz o que houve de fato');
  const db = d1(); assert.equal(await m.semearAulasGeo(db), 3); assert.equal(await m.semearAulasGeo(db), 0, 'uma vez só');
  const E = (x, req, e, st = 200) => new Response(JSON.stringify(x), { status: st });
  const l = await (await m.rotaAulasGeo(new Request('https://w/v1/aulas-geo'), { HISTORICO: db }, E, { cache: null })).json(); assert.equal(l.aulas.length, 3); assert.equal(l.aulas[0].id, A[0].id, 'Cuba no alto');
  const ia = async () => ({ ok: true, resultado: g.limpar(resultado()), modelo: 'm', busca: true, sites: [] }), ev = evento({ id: 'ev-ru', titulo: 'Russia launches missile strike on Kyiv', primeiraPublicacao: new Date(T0 + 2 * H).toISOString(), ultimaAtualizacao: new Date(T0 + 3 * H).toISOString() });
  const r = await m.cronAulasGeo(T0 + 4 * H, { HISTORICO: db }, { ia, noticias: { itens: [], eventos: [ev] }, mercado: null });
  assert.equal(r.status, 'aula', 'as 3 aulas pedidas não gastam o limite do dia nem o intervalo de 3 h');
});
