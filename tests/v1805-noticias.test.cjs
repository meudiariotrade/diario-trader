// v1805 (área notícias): Bom Dia "Ler completo" com as cotações da barra, filtros e dedupe do feed, legenda da TV.
const test = require('node:test');
const assert = require('node:assert/strict');

const mem = new Map();
global.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), clear: () => mem.clear() };
const teses = require('../src/analysis/research-teses-quant.js');

const COTAS = { '^N225': { px: 50340, d1: -0.42 }, '^HSI': { px: 25630, d1: 0.88 }, '^GSPC': { px: 6905, d1: 0.11 }, 'BRL=X': { px: 5.7021, d1: 0.15 } };

test('item 31: Bom Dia usa o preço da barra (DiarioMarketData) para Nikkei, Hang Seng, S&P 500 e Dólar', () => {
  global.DiarioMarketData = { get: (s) => COTAS[s] || null };
  try {
    // /v1/mercado não traz a Ásia: antes o Nikkei e o Hang Seng saíam N/D.
    const idx = teses.extrairIndicesMacro({ mercados: { grupos: [{ g: 'Moedas', itens: [{ s: 'FX_IDC:USDBRL', n: 'USD/BRL', px: 5.69, d1: 0.1 }] }] } });
    assert.deepEqual(idx.nikkei, { nome: 'Nikkei (Japão)', p: 50340, v: -0.42 });
    assert.deepEqual(idx.hangseng, { nome: 'Hang Seng (HK)', p: 25630, v: 0.88 });
    assert.equal(idx.sp500.p, 6905);
    assert.equal(idx.dolar.p, 5.7021, 'o dólar é o da barra, não o de outra lista');
  } finally { delete global.DiarioMarketData; }
});

test('item 31: sem a barra, lê as listas do app em CQ.d.<aba>.itens (CQ não está no window)', () => {
  global.CQ = { d: { idx: { itens: [{ s: 'TVC:NI225', n: 'Nikkei 225', px: 50111, d1: 0.5 }, { s: 'TVC:HSI', n: 'Hang Seng', px: 25500, d1: -1.2 }] }, fx: { itens: [{ s: 'FX_IDC:USDBRL', n: 'USD/BRL', px: 5.71, d1: 0.2 }] } } };
  try {
    const idx = teses.extrairIndicesMacro(null);
    assert.equal(idx.nikkei?.v, 0.5);
    assert.equal(idx.hangseng?.v, -1.2);
    assert.equal(idx.dolar?.p, 5.71);
  } finally { delete global.CQ; }
});

test('item 31: a gaveta "Ler completo" se repinta quando os dados chegam e o botão sai de "Atualizando…"', async () => {
  const el = { dataset: { rtqEstudio: 'bomdia' }, innerHTML: '<button>Atualizando...</button>' };
  global.document = { querySelectorAll: (q) => (q === '[data-rtq-estudio]' ? [el] : []), getElementById: () => null };
  global.DiarioMarketData = { get: (s) => COTAS[s] || null, refresh: () => Promise.resolve([]) };
  const fetchOrig = global.fetch;
  global.fetch = async () => ({ ok: false, json: async () => null });
  try {
    const html0 = teses.renderEstudioJornal('bomdia');
    assert.match(html0, /data-rtq-estudio="bomdia"/);
    await teses.carregarDadosBomDia(true);
    assert.doesNotMatch(el.innerHTML, /Atualizando/);
    assert.match(el.innerHTML, /Nikkei<\/span><b>-0,42%/);
    assert.match(el.innerHTML, /Hang Seng<\/span><b>\+0,88%/);
    assert.match(el.innerHTML, /Dólar<\/span><b>R\$ 5,70/);
  } finally { global.fetch = fetchOrig; delete global.document; delete global.DiarioMarketData; }
});

/* ---------- item 32: feed de notícias ---------- */
const fs = require('node:fs');
const FONTES = () => import('../cloudflare/diario-noticias/noticias-fontes-v1448.mjs');
const MESA = () => import('../cloudflare/diario-noticias/mesa-v1244.mjs');
const rss = (itens) => '<rss><channel>' + itens.map(([t, l, d]) => `<item><title>${t}</title><link>${l}</link><pubDate>${new Date(d).toUTCString()}</pubDate></item>`).join('') + '</channel></rss>';

test('item 32: manchete em caixa alta vira frase antes de traduzir (siglas ficam)', async () => {
  const { fraseDeCapsV1805, lerRSSV1448, FONTES_V1448 } = await FONTES();
  assert.equal(fraseDeCapsV1805('GOLD FALLS UNDER PRESSURE FROM STRONG DOLLAR AS FED WAITS'), 'Gold falls under pressure from strong dollar as FED waits');
  assert.equal(fraseDeCapsV1805('Petrobras sobe com PETR4 e Brent'), 'Petrobras sobe com PETR4 e Brent');
  const agora = Date.parse('2026-12-30T13:00:00Z');
  const cnbc = FONTES_V1448.find((f) => f.id === 'cnbc');
  const [x] = lerRSSV1448(rss([['GOLD FALLS UNDER PRESSURE FROM STRONG DOLLAR', 'https://www.cnbc.com/a.html', agora - 6e5]]), cnbc, agora);
  assert.equal(x.t, 'Gold falls under pressure from strong dollar');
});

test('item 32: despejo e futebol ficam fora; portal geral só entra com tema de mercado', async () => {
  const { lerRSSV1448, FONTES_V1448 } = await FONTES();
  const agora = Date.parse('2026-12-30T13:00:00Z');
  const g1 = FONTES_V1448.find((f) => f.id === 'g1'), im = FONTES_V1448.find((f) => f.id === 'infomoney');
  const xml = (h) => rss([
    ['Família é despejada de casa no interior de SP após decisão', `https://${h}/a1`, agora - 6e5],
    ['Goleiro do Santos renova contrato até 2028', `https://${h}/a2`, agora - 6e5],
    ['Moradores reclamam de buraco na rua principal do bairro', `https://${h}/a3`, agora - 6e5],
    ['Dólar sobe com juros futuros em alta e fiscal no radar', `https://${h}/a4`, agora - 6e5],
  ]);
  assert.deepEqual(lerRSSV1448(xml('g1.globo.com'), g1, agora).map((x) => x.l), ['https://g1.globo.com/a4']);
  assert.deepEqual(lerRSSV1448(xml('www.infomoney.com.br'), im, agora).map((x) => x.l), ['https://www.infomoney.com.br/a3', 'https://www.infomoney.com.br/a4']);
});

test('item 32: evento agrupado em inglês recebe a tradução que saiu numa coleta seguinte', async () => {
  const { coletarNoticiasV1448, FONTES_V1448 } = await FONTES();
  const agora = Date.parse('2026-12-30T13:00:00Z');
  const lista = [FONTES_V1448.find((f) => f.id === 'cnbc')];
  const url = 'https://www.cnbc.com/aemetis.html', en = 'Aemetis shares jump after biogas deal';
  const anterior = {
    rodadaV1448: 0,
    itens: [{ t: en, l: url, fonte: 'CNBC', d: new Date(agora - 36e5).toISOString(), tema: 'acoes', fid: 'cnbc', en: 1 }],
    eventos: [{ id: 'evt-1', titulo: en, tema: 'acoes', fontes: [{ nome: 'CNBC', url, publicadoEm: new Date(agora - 36e5).toISOString() }] }],
  };
  const fetcher = async (u) => {
    if (u.startsWith('https://translate.googleapis.com/')) return { ok: true, json: async () => [[['Ações da Aemetis sobem após acordo de biogás', en]]] };
    throw Error('fora do ar');
  };
  const r = await coletarNoticiasV1448(fetcher, agora, anterior, (novos, ant) => ant, lista);
  assert.equal(r.itens[0].t, 'Ações da Aemetis sobem após acordo de biogás');
  assert.equal(r.eventos[0].titulo, 'Ações da Aemetis sobem após acordo de biogás');
});

test('item 32: o mesmo fato em inglês e português vira um card só (fica o português)', async () => {
  const { juntarIdiomasV1805 } = await MESA();
  const t0 = '2026-12-30T11:00:00Z', t1 = '2026-12-30T12:10:00Z';
  const it = (id, titulo, nome, url, nota, em) => ({ id, titulo, nota, motivos: [], ativos: [], nFontes: 1, primeira: em, ultima: em, fontes: [{ nome, url, publicadoEm: em }] });
  const L = [
    it('a', 'Aemetis divulga resultados do terceiro trimestre', 'InfoMoney', 'https://www.infomoney.com.br/x', 18, t1),
    it('b', 'Aemetis anuncia resultados do terceiro trimestre de 2026', 'Investing.com', 'https://www.investing.com/y', 25, t0),
    it('c', 'Nvidia sobe com demanda por chips', 'InfoMoney', 'https://www.infomoney.com.br/n1', 40, t1),
    it('d', 'Nvidia shares rise on chip demand', 'CNBC', 'https://www.cnbc.com/n2', 40, t0),
    it('e', 'Nvidia faces antitrust probe in China', 'CNBC', 'https://www.cnbc.com/n3', 40, t0),
  ];
  const out = juntarIdiomasV1805(L);
  assert.deepEqual(out.map((x) => x.id), ['a', 'c', 'd', 'e'], 'Nvidia aparece em 3 notícias: nome comum, não junta');
  assert.equal(out[0].nFontes, 2);
  assert.equal(out[0].nota, 25);
  assert.equal(out[0].fontes.length, 2);
});

test('item 32: "Impacto Alta" saiu (era o tom das palavras, não a nota) e miniatura que falha some sem onerror inline', () => {
  const mesa = fs.readFileSync('src/navigation/mesa-tv-v1244.js', 'utf8');
  const wire = fs.readFileSync('src/domains/core/04-analises-e-estudos.js', 'utf8');
  assert.doesNotMatch(mesa + wire, /Impacto Alta|Impacto Baixa/);
  assert.match(mesa, /if \(!it\.wire && \(it\.nota \| 0\) < NOTA_TOM\) return null;/);
  assert.doesNotMatch(mesa, /class="mtv-ethumb"[^>]*onerror=/);
  assert.match(mesa, /addEventListener\('error', \(e\) => \{ const im = e\.target; if \(im && im\.tagName === 'IMG' && im\.classList\?\.contains\('mtv-ethumb'\)\)/);
});

/* ---------- item 17: legenda da TV ---------- */
test('item 17: live blog do Guardian não vira "Fala/coletiva" na TV; discurso de verdade continua', () => {
  const src = fs.readFileSync('src/navigation/mesa-tv-v1244.js', 'utf8');
  const pega = (nome) => new Function('return ' + new RegExp('const ' + nome + ' = (/.+/);').exec(src)[1])();
  const FALA = pega('FALA_V1805'), LIVE = pega('LIVEBLOG_V1805');
  const sem = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const eh = (x) => { const t = sem((x.titulo || '') + ' ' + (x.ia?.titulo_pt || '')); return FALA.test(t) && !LIVE.test(t); };
  assert.equal(eh({ titulo: 'Kering shares slide as luxury group warns on sales – business live', ia: { titulo_pt: 'Ações do grupo de luxo Kering caem' } }), false);
  assert.equal(eh({ titulo: 'Powell speaks at press conference after Fed decision' }), true);
  assert.equal(eh({ titulo: 'Galípolo fala em coletiva após o Copom' }), true);
  assert.match(src, /x\.aoVivo && ehFalaV1805\(x\)/);
});
