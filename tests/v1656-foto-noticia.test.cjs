'use strict';
// v1656 — cada notícia com a foto da própria matéria; sem ela, foto do mesmo tema e país, ou nenhuma.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..');

function fotoCliente() {
  const s = fs.readFileSync(path.join(ROOT, 'src/navigation/mesa-tv-v1244.js'), 'utf8');
  const a = s.indexOf('const FOTO_TEMA_V1656'), b = s.indexOf('function thumbEditorialV1599');
  assert.ok(a > 0 && b > a, 'regra da foto precisa estar no mesa-tv');
  const sem = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return new Function('sem', s.slice(a, b) + '\nreturn fotoNoticiaV1656;')(sem);
}

test('v1656: notícia sem tema claro fica sem foto (nunca Wall Street aleatória)', () => {
  const foto = fotoCliente();
  for (const t of [
    'Senado dos EUA proíbe relações sexuais entre senadores e funcionários',
    'Adiamento da reforma tributária: veja o que muda para as empresas',
    'QUEBRANDO: A equipe do primeiro-ministro israelense Gadi Eisenkot encontrou computadores apagados',
    'Vale a pena investir agora? Veja o que dizem os analistas',
  ]) assert.equal(foto({ titulo: t }), '', t);
});

test('v1656: foto da própria matéria vem primeiro; tema e país decidem o resto', () => {
  const foto = fotoCliente();
  assert.equal(foto({ titulo: 'Ibovespa fecha em alta', img: 'https://content-media.investing.com/news/X_M.jpg' }), 'https://content-media.investing.com/news/X_M.jpg');
  assert.equal(foto({ titulo: 'Ibovespa fecha em alta com bancos', img: 'javascript:alert(1)' }), 'assets/setores/bancos.jpg');
  assert.equal(foto({ titulo: 'Ibovespa sobe 1% e renova máxima' }), 'assets/editorial/diario.jpg');
  assert.equal(foto({ titulo: 'Copom mantém Selic em 15%' }), 'assets/editorial/diario.jpg');
  assert.equal(foto({ titulo: 'S&P 500 e Nasdaq renovam máxima em Wall Street' }), 'assets/editorial/mundo.jpg');
  assert.equal(foto({ titulo: 'Fed mantém juros e Powell fala em cautela' }), 'assets/editorial/mundo.jpg');
  assert.equal(foto({ titulo: 'Petrobras anuncia novo FPSO no pré-sal' }), 'assets/setores/petroleo-offshore.jpg');
  assert.equal(foto({ titulo: 'Itaú (ITUB4) lucra R$ 11 bilhões' }), 'assets/setores/bancos.jpg');
  assert.equal(foto({ titulo: 'Magalu divulga fato relevante' }), 'assets/setores/varejo.jpg');
  assert.equal(foto({ titulo: 'WEG divulga fato relevante sobre aquisição' }), 'assets/editorial/empresas.jpg');
  assert.equal(foto({ titulo: 'Federal Reserve e a federação' }), '', '"fed" só como palavra inteira');
});

test('v1656: Wire guarda a foto da Cloudflare e usa a mesma regra; cards sem foto não desenham <img>', () => {
  const core = fs.readFileSync(path.join(ROOT, 'src/domains/core/04-analises-e-estudos.js'), 'utf8');
  assert.match(core, /noticia\.img = String\(dado\.img\)/);
  assert.match(core, /window\.DiarioMesaTV\.fotoNoticia\(/);
  assert.doesNotMatch(core, /: "assets\/editorial\/mundo\.jpg"\);/, 'Wire não cai mais em Wall Street por padrão');
  const mesa = fs.readFileSync(path.join(ROOT, 'src/navigation/mesa-tv-v1244.js'), 'utf8');
  assert.match(mesa, /\$\{thumb \? `<img class="mtv-ethumb"/);
  assert.match(mesa, /fotoNoticia: fotoNoticiaV1656/);
});

test('v1656: feed lê a <img> de description/content:encoded e ignora pixel de rastreio', async () => {
  const m = await import('file://' + path.join(ROOT, 'cloudflare/diario-noticias/noticias-fontes-v1448.mjs'));
  const agora = Date.now(), d = new Date(agora - 600000).toUTCString();
  const fonte = m.FONTES_V1448.find(f => f.id === 'infomoney');
  const rss = `<rss><channel><item><title>Lula diz que não quis se misturar com donos de big techs</title><link>https://www.infomoney.com.br/politica/lula-big-techs/</link><pubDate>${d}</pubDate>`
    + `<description><![CDATA[<img width="1" height="1" src="https://pixel.wp.com/t.gif"><img width="300" height="152" src="https://www.infomoney.com.br/wp-content/uploads/2026/12/Captura.png?resize=300,152&amp;quality=70" class="wp-post-image">Texto]]></description></item>`
    + `<item><title>Dólar fecha em queda com fluxo estrangeiro na B3</title><link>https://www.infomoney.com.br/mercados/dolar/</link><pubDate>${d}</pubDate><description>&lt;p&gt;&lt;img src=&quot;https://www.infomoney.com.br/wp-content/uploads/2026/12/dolar.jpg&quot;&gt;&lt;/p&gt;</description></item></channel></rss>`;
  const itens = m.lerRSSV1448(rss, fonte, agora);
  assert.equal(itens.length, 2);
  assert.equal(itens[0].img, 'https://www.infomoney.com.br/wp-content/uploads/2026/12/Captura.png?resize=300,152&quality=70');
  assert.equal(itens[1].img, 'https://www.infomoney.com.br/wp-content/uploads/2026/12/dolar.jpg');
  const inv = m.FONTES_V1448.find(f => f.id === 'investingbr');
  const rss2 = `<rss><channel><item><enclosure url="https://content-media.investing.com/news/LYNXMPEA6M0QA_M.jpg" length="1" type="image/jpeg"/><title>Senado dos EUA aprova nova regra de conduta</title><pubDate>${d}</pubDate><link>https://br.investing.com/news/x-123</link></item></channel></rss>`;
  assert.equal(m.lerRSSV1448(rss2, inv, agora)[0].img, 'https://content-media.investing.com/news/LYNXMPEA6M0QA_M.jpg');
  const audio = `<rss><channel><item><enclosure url="https://cdn.site.com/ep.mp3" type="audio/mpeg"/><title>Dólar recua e juros futuros caem na sessão desta tarde</title><pubDate>${d}</pubDate><link>https://br.investing.com/news/y-1</link></item></channel></rss>`;
  assert.equal(m.lerRSSV1448(audio, inv, agora)[0].img, undefined, 'áudio não vira foto');
});

test('v1656: Mesa leva a foto do feed para o evento; sem foto busca og:image da matéria (Google/X ficam de fora)', async () => {
  const { mesaCronV1244, lerOgImageV1656, OG_POR_RODADA_V1656 } = await import('file://' + path.join(ROOT, 'cloudflare/diario-noticias/mesa-v1244.mjs'));
  assert.equal(lerOgImageV1656('<head><meta property="og:image" content="https://site.com/logo.png"><meta name="twitter:image" content="https://site.com/materia.jpg?a=1&amp;b=2"></head>'), 'https://site.com/materia.jpg?a=1&b=2');
  assert.ok(OG_POR_RODADA_V1656 <= 8);
  const kv = new Map(), env = { NEWS_CACHE: { get: async k => kv.has(k) ? JSON.parse(kv.get(k)) : null, put: async (k, v) => kv.set(k, v) }, REACAO: '0' };
  const agora = Date.parse('2026-12-20T20:00:00Z'), quando = '2026-12-20T19:00:00Z';
  const pedidos = [];
  const fetcher = async url => { pedidos.push(url); return { ok: true, headers: { get: () => 'text/html; charset=utf-8' }, text: async () => '<meta property="og:image" content="https://www.infomoney.com.br/wp-content/uploads/reforma.jpg">' }; };
  const snap = {
    itens: [{ l: 'https://br.investing.com/news/senado-1', img: 'https://content-media.investing.com/news/SENADO_M.jpg' }],
    eventos: [
      { id: 'e1', titulo: 'Senado dos EUA proíbe relações', ultimaAtualizacao: quando, fontes: [{ nome: 'Investing.com Brasil', url: 'https://br.investing.com/news/senado-1', publicadoEm: quando }] },
      { id: 'e2', titulo: 'Adiamento da reforma tributária', ultimaAtualizacao: quando, fontes: [{ nome: 'InfoMoney', url: 'https://www.infomoney.com.br/reforma/', publicadoEm: quando }] },
      { id: 'e3', titulo: 'Notícia só do Google', ultimaAtualizacao: quando, fontes: [{ nome: 'G', url: 'https://news.google.com/rss/articles/abc', publicadoEm: quando }] },
    ],
  };
  const r = await mesaCronV1244(env, snap, agora, fetcher);
  const porId = Object.fromEntries(r.itens.map(x => [x.id, x]));
  assert.equal(porId.e1.img, 'https://content-media.investing.com/news/SENADO_M.jpg');
  assert.equal(porId.e2.img, 'https://www.infomoney.com.br/wp-content/uploads/reforma.jpg');
  assert.equal(porId.e3.img, undefined);
  assert.deepEqual(pedidos, ['https://www.infomoney.com.br/reforma/']);
  // Segunda rodada: guarda a foto e não busca de novo.
  pedidos.length = 0;
  const r2 = await mesaCronV1244(env, snap, agora + 120000, fetcher);
  assert.equal(r2.itens.find(x => x.id === 'e2').img, 'https://www.infomoney.com.br/wp-content/uploads/reforma.jpg');
  assert.deepEqual(pedidos, []);
});
