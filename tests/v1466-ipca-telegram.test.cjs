'use strict';
// v1466: o resultado do IPCA de 11/12/2026 não foi ao Telegram. O filtro só aceitava o IPCA dessazonalizado
// (o título em inglês "Inflation Rate MoM" não tem "IPCA"/"CPI") e o TradingView ficou sem o resultado por mais
// de 45 min. Agora o título em português conta, o IPCA oficial vem do IBGE e sai um dado completo por rodada.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const mod = () => import(path.join(__dirname, '..', 'cloudflare/diario-noticias/dado-saiu-v1316.mjs'));

const T0 = Date.parse('2026-12-11T12:00:00Z'); // IPCA 9h de Brasília
const EVENTOS = [
  { id: '1001661989901', p: 'BR', t: 'Inflação ao consumidor (CPI) mensal', orig: 'Inflation Rate MoM', em: new Date(T0).toISOString(), imp: 0, ant: '0,14%', proj: '0,35%' },
  { id: '1001661989902', p: 'BR', t: 'Consumer Price Index', orig: 'Consumer Price Index', em: new Date(T0).toISOString(), imp: 0, ant: '7.706,59' },
  { id: '1001661989903', p: 'BR', t: 'Inflação ao consumidor (CPI) anual', orig: 'Inflation Rate YoY', em: new Date(T0).toISOString(), imp: 0, ant: '4,63%', proj: '4,8%' },
  { id: '1001661989904', p: 'BR', t: 'IPCA Inflação ao consumidor (CPI) mensal s.a', orig: 'IPCA Inflation Rate MoM s.a', em: new Date(T0).toISOString(), imp: 0, ant: '0,12%' },
];
const IBGE = [
  { id: '63', variavel: 'IPCA - Variação mensal', unidade: '%', resultados: [{ classificacoes: [], series: [{ localidade: { id: '1' }, serie: { 202611: '0.36' } }] }] },
  { id: '2265', variavel: 'IPCA - Variação acumulada em 12 meses', unidade: '%', resultados: [{ classificacoes: [], series: [{ localidade: { id: '1' }, serie: { 202611: '4.82' } }] }] },
];
function kv() {
  const m = new Map();
  return { m, async get(k, t) { const v = m.get(k); if (v == null) return null; return t === 'json' ? JSON.parse(v) : v; }, async put(k, v) { m.set(k, v); } };
}

test('v1466: candidatos — IPCA mensal e anual entram pelo título em português; índice de nível fica de fora', async () => {
  const { candidatos } = await mod();
  const r = candidatos({ eventos: EVENTOS }, T0 + 5 * 60e3);
  assert.deepEqual(r.pos.map((e) => e.id), ['1001661989901', '1001661989903', '1001661989904']);
});

test('v1466: IBGE — mês de referência certo, nunca valor de outro mês', async () => {
  const { periodoReferencia, valorIbge, completarIpcaIbge } = await mod();
  assert.equal(periodoReferencia('2026-12-11T12:00:00Z'), '202611');
  assert.equal(periodoReferencia('2027-01-09T12:00:00Z'), '202612');
  assert.equal(valorIbge(IBGE, '63', '202611'), 0.36);
  assert.equal(valorIbge(IBGE, '63', '202612'), null, 'mês que ainda não saiu');
  const ev = completarIpcaIbge(EVENTOS[0], null, IBGE);
  assert.equal(ev.atual, 0.36);
  assert.equal(ev.proj, 0.35);
  assert.equal(ev.ant, 0.14);
  assert.match(ev.fonte, /IBGE/);
  assert.equal(completarIpcaIbge(EVENTOS[3], null, IBGE), null, 'dessazonalizado não tem número oficial no mesmo dia');
  const tv = { atual: 0.4, proj: 0.35 };
  assert.equal(completarIpcaIbge(EVENTOS[0], tv, IBGE), tv, 'resultado do TradingView, quando existe, fica');
});

test('v1466: cron — TradingView sem resultado, IBGE com 0,36%: um alerta por rodada, sem repetir', async () => {
  const { cronDadoSaiu } = await mod();
  const env = { NEWS_CACHE: kv(), TELEGRAM_BOT_TOKEN: 'x', TELEGRAM_CHAT_ID: '1' };
  env.NEWS_CACHE.m.set('diario:agenda:v1:0', JSON.stringify({ eventos: EVENTOS }));
  const enviados = [];
  const chamadas = { ibge: 0 };
  const f = async (u, o) => {
    u = String(u);
    if (u.includes('api.telegram.org')) { enviados.push(JSON.parse(o.body).text); return new Response(JSON.stringify({ ok: true, result: { message_id: 1 } })); }
    if (u.includes('economic-calendar')) return new Response(JSON.stringify({ result: EVENTOS.map((e) => ({ id: e.id, country: 'BR', title: e.orig, date: e.em, actual: null, forecast: null, previous: null, unit: '%' })) }));
    if (u.includes('servicodados.ibge.gov.br')) { chamadas.ibge++; assert.match(u, /periodos\/202611\//); return new Response(JSON.stringify(IBGE)); }
    if (u.includes('supabase')) throw new Error('Supabase proibido');
    return new Response('{}', { status: 404 });
  };
  const local = async () => new Response('{}');
  const r1 = await cronDadoSaiu(T0 + 4 * 60e3, env, f, local);
  assert.deepEqual(r1, [{ id: '1001661989901', status: 'enviado' }], 'um dado completo por rodada');
  assert.equal(enviados.length, 1);
  assert.match(enviados[0], /0,36%/);
  const r2 = await cronDadoSaiu(T0 + 6 * 60e3, env, f, local);
  assert.deepEqual(r2, [{ id: '1001661989903', status: 'enviado' }]);
  assert.match(enviados[1], /4,82%/);
  const r3 = await cronDadoSaiu(T0 + 8 * 60e3, env, f, local);
  assert.deepEqual(r3, [{ id: '1001661989904', status: 'sem_resultado' }], 'não repete e não inventa o dessazonalizado');
  assert.equal(enviados.length, 2);
  const lista = JSON.parse(env.NEWS_CACHE.m.get('diario:dados-saiu:v1'));
  assert.match(lista[0].fonte, /IBGE/);
});
