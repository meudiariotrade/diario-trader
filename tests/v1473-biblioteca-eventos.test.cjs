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

test('payroll: datas da regra com as exceções oficiais e nada no futuro', async () => {
  const { datasPayrollOficiais, reunioesPassadas, PAYROLL_EXCECOES } = await mod();
  const todas = datasPayrollOficiais(2026);
  assert.ok(todas.includes('2026-12-04'));
  for (const d of PAYROLL_EXCECOES.sem) assert.ok(!todas.includes(d), d);
  for (const [regra, real] of Object.entries(PAYROLL_EXCECOES.troca)) { assert.ok(todas.includes(real)); assert.ok(!todas.includes(regra) || Object.values(PAYROLL_EXCECOES.troca).includes(regra)); }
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
