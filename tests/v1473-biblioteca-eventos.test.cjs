'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const mod = () => import('../cloudflare/diario-noticias/biblioteca-eventos-v1473.mjs');
const agora = Date.parse('2026-12-11T15:00:00Z');
const E = (body, req, env, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const feed = (itens) => `<?xml version="1.0"?><feed>${itens.map(([d, t]) => `<entry><title>BC - Copom Comunicado - ${t}</title><updated>${d}T21:40:00Z</updated><link href="https://www.bcb.gov.br/x"/></entry>`).join('')}</feed>`;

test('calendário: reuniões do Copom de abril, novembro e dezembro de 2026 entram, e 06/05 não', async () => {
  const { reunioesPassadas } = await mod();
  const r = reunioesPassadas(agora);
  assert.ok(r.copom.includes('2026-04-29'));
  assert.ok(!r.copom.includes('2026-05-06'));
  assert.ok(r.copom.includes('2026-11-04'));
  assert.ok(r.copom.includes('2026-12-09'));
  assert.ok(r.fomc.includes('2026-12-09'));
  assert.ok(!r.copom.some((d) => d > '2026-12-11'));
  assert.equal(r.copom[0], '2023-02-01');
});

test('reunião do dia só conta depois do anúncio', async () => {
  const { reunioesPassadas } = await mod();
  const antes = reunioesPassadas(Date.parse('2026-12-09T20:00:00Z'));
  const depois = reunioesPassadas(Date.parse('2026-12-09T23:00:00Z'));
  assert.ok(!antes.copom.includes('2026-12-09'));
  assert.ok(depois.copom.includes('2026-12-09'));
  assert.ok(antes.fomc.includes('2026-12-09'));
});

/* Divulgações do Employment Situation no arquivo do BLS (bls.gov/bls/news-release/empsit.htm), lidas no CI em 11/12/2026. */
const BLS_2016_2026 = [
  '2016-01-08','2016-02-05','2016-03-04','2016-04-01','2016-05-06','2016-06-03','2016-07-08','2016-08-05',
  '2016-09-02','2016-10-07','2016-11-04','2016-12-02','2017-01-06','2017-02-03','2017-03-10','2017-04-07',
  '2017-05-05','2017-06-02','2017-07-07','2017-08-04','2017-09-01','2017-10-06','2017-11-03','2017-12-08',
  '2018-01-05','2018-02-02','2018-03-09','2018-04-06','2018-05-04','2018-06-01','2018-07-06','2018-08-03',
  '2018-09-07','2018-10-05','2018-11-02','2018-12-07','2019-01-04','2019-02-01','2019-03-08','2019-04-05',
  '2019-05-03','2019-06-07','2019-07-05','2019-08-02','2019-09-06','2019-10-04','2019-11-01','2019-12-06',
  '2020-01-10','2020-02-07','2020-03-06','2020-04-03','2020-05-08','2020-06-05','2020-07-02','2020-08-07',
  '2020-09-04','2020-10-02','2020-11-06','2020-12-04','2021-01-08','2021-02-05','2021-03-05','2021-04-02',
  '2021-05-07','2021-06-04','2021-07-02','2021-08-06','2021-09-03','2021-10-08','2021-11-05','2021-12-03',
  '2022-01-07','2022-02-04','2022-03-04','2022-04-01','2022-05-06','2022-06-03','2022-07-08','2022-08-05',
  '2022-09-02','2022-10-07','2022-11-04','2022-12-02','2023-01-06','2023-02-03','2023-03-10','2023-04-07',
  '2023-05-05','2023-06-02','2023-07-07','2023-08-04','2023-09-01','2023-10-06','2023-11-03','2023-12-08',
  '2024-01-05','2024-02-02','2024-03-08','2024-04-05','2024-05-03','2024-06-07','2024-07-05','2024-08-02',
  '2024-09-06','2024-10-04','2024-11-01','2024-12-06','2025-01-10','2025-02-07','2025-03-07','2025-04-04',
  '2025-05-02','2025-06-06','2025-07-03','2025-08-01','2025-09-05','2025-11-20','2025-12-16','2026-01-09',
  '2026-02-11','2026-03-06','2026-04-03','2026-05-08','2026-06-05','2026-07-02','2026-08-07','2026-09-04',
  '2026-10-02','2026-11-06','2026-12-04',
];

test('payroll: a regra com as exceções reproduz as 131 divulgações do BLS de 2016 a dez/2026', async () => {
  const { datasPayrollOficiais, reunioesPassadas, PAYROLL_EXCECOES } = await mod();
  const todas = datasPayrollOficiais(2026);
  assert.deepEqual(todas.filter((d) => d <= '2026-12-11'), BLS_2016_2026);
  for (const d of PAYROLL_EXCECOES.sem) assert.ok(!todas.includes(d), d);
  assert.ok(datasPayrollOficiais(2027).includes('2027-01-08'));
  const p = reunioesPassadas(agora).payroll;
  assert.ok(p.every((d) => d <= '2026-12-11'));
});

test('Selic: decisões do feed mais novas que o histórico entram; manutenção não muda a taxa', async () => {
  const { juntarSelic, lerTodasCopom } = await mod();
  const hist = [{ d: '2026-08-05', de: 14.25, para: 14.0 }, { d: '2026-09-16', de: 14.0, para: 13.75 }];
  const f = lerTodasCopom(feed([
    ['2026-09-16', '273ª Reunião - Copom reduz a taxa Selic para 13,75% a.a.'],
    ['2026-11-04', '274ª Reunião - Copom reduz a taxa Selic para 13,50% a.a.'],
    ['2026-12-09', '275ª Reunião - Copom mantém a taxa Selic em 13,50% a.a.'],
  ]));
  assert.equal(f.length, 3);
  const r = juntarSelic(hist, f);
  assert.equal(r.decisoes.length, 3);
  assert.deepEqual(r.decisoes[2], { d: '2026-11-04', de: 13.75, para: 13.5, fonte: 'comunicado' });
  assert.equal(r.atual, 13.5);
  assert.equal(r.conferidoAte, '2026-12-09');
});

test('rota: devolve histórico desde 2014, avisa quando o feed falha e quando a Selic do app difere', async () => {
  const { bibliotecaEventosRotaV1473 } = await mod();
  const env = { NEWS_CACHE: { get: async () => ({ selic: { v: 11 } }) } };
  const res = await bibliotecaEventosRotaV1473(new Request('https://w.dev/v1/biblioteca-eventos'), env, E, async () => new Response('erro', { status: 403 }), agora);
  const b = await res.json();
  assert.equal(res.status, 200);
  assert.ok(b.selic.decisoes.length > 30);
  assert.ok(b.selic.decisoes[0].d >= '2014-01-01');
  assert.ok(b.selic.decisoes.every((x, i, a) => !i || x.d > a[i - 1].d));
  assert.ok(b.avisos.some((a) => /Feed oficial/.test(a)));
  assert.ok(b.avisos.some((a) => /difere/.test(a)));
  assert.ok(b.eventos.copom.datas.length >= 31);
  assert.ok(b.eventos.payroll.datas[0] >= '2016-01-01');
});

test('rota: com o feed em dia, sem aviso de decisão pendente', async () => {
  const { bibliotecaEventosRotaV1473 } = await mod();
  const xml = feed([['2026-11-04', 'Copom mantém a taxa Selic em 13,75% a.a.'], ['2026-12-09', 'Copom mantém a taxa Selic em 13,75% a.a.']]);
  const res = await bibliotecaEventosRotaV1473(new Request('https://w.dev/v1/biblioteca-eventos'), {}, E, async () => new Response(xml, { status: 200 }), agora);
  const b = await res.json();
  assert.equal(b.selic.conferidoAte, '2026-12-09');
  assert.equal(b.selic.atual, 13.75);
  assert.ok(!b.avisos.some((a) => /ainda não foi lida/.test(a)));
});

test('velas de 1 h por 1 ano: a rota responde em vez do 400 do código antigo da produção', async () => {
  const { velasHoraRotaV1473 } = await mod();
  const pedidos = [];
  const fetcher = async (url) => {
    pedidos.push(url);
    const ts = [1765454400, 1765458000];
    return new Response(JSON.stringify({ chart: { result: [{ timestamp: ts, indicators: { quote: [{ open: [100, 101], high: [102, 103], low: [99, 100], close: [101, 102], volume: [10, 20] }] } }] } }), { status: 200 });
  };
  const r = await velasHoraRotaV1473(new Request('https://x.dev/v1/candles?ativo=IBOV&intervalo=60m1a'), {}, E, fetcher, Date.parse('2026-12-11T15:00:00Z'));
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.simbolo, '^BVSP');
  assert.equal(j.candles.length, 2);
  assert.match(pedidos[0], /range=1y&interval=60m/);
  const ruim = await velasHoraRotaV1473(new Request('https://x.dev/v1/candles?ativo=&intervalo=60m1a'), {}, E, fetcher);
  assert.equal(ruim.status, 400);
  const fonte = require('node:fs').readFileSync(require('node:path').join(__dirname, '../cloudflare/diario-noticias/producao-snapshot-v894.mjs'), 'utf8');
  // v1527: a mesma rota atende '1d5a' (5 anos diários do gráfico ação × CDI / S&P 500).
  assert.match(fonte, /\['60m1a','1d5a','1w20a','1d10a','1d20a'\]\.includes\(new URL\(r\.url\)\.searchParams\.get\('intervalo'\)\)\)return velasHoraRotaV1473/);
  const d5 = await velasHoraRotaV1473(new Request('https://x.dev/v1/candles?ativo=MPC&intervalo=1d5a'), {}, E, fetcher, Date.parse('2026-12-11T15:00:00Z'));
  assert.equal(d5.status, 200);
  assert.equal((await d5.json()).simbolo, 'MPC');
  assert.match(pedidos.at(-1), /range=5y&interval=1d/);
});
