// v1457 — Card do Pulso (ações que mais somaram/tiraram pontos do Ibovespa) no Telegram em horários fixos.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const M = () => import(path.join(root, 'cloudflare/diario-noticias/telegram-pulso-v1457.mjs'));
const App = require('../src/shared/indices-b3-v1301.js');

// 10:30 de Brasília em 11/12/2026 (qui) = 13:30 UTC
const T1030 = Date.parse('2026-12-11T13:30:00Z');
const CARTEIRA = {
  data: '2026-12-11', redutor: 1000,
  itens: [['PETR4', 500, 30], ['VALE3', 400, 30], ['ITUB4', 300, 20], ['BBDC4', 200, 15], ['WEGE3', 100, 5]],
};
function cotacoes(at, extra = {}) {
  const base = { PETR4: [30, 31], VALE3: [60, 58], ITUB4: [35, 35.7], BBDC4: [15, 14.7], WEGE3: [50, 50.5] };
  const itens = {};
  for (const [t, [ant, px]] of Object.entries(base)) itens['BR:' + t] = { px, ant, at, fonte: 'TradingView', ...(extra[t] || {}) };
  return { itens, faltam: [] };
}

function kvFalso() {
  const m = new Map();
  return { m, get: async (k) => (m.has(k) ? m.get(k) : null), put: async (k, v) => { m.set(k, v); }, delete: async (k) => { m.delete(k); } };
}
function telegramFalso() {
  const envios = [];
  const fetchFn = async (url, init) => { envios.push({ url, corpo: JSON.parse(init.body) }); return new Response(JSON.stringify({ ok: true, result: { message_id: envios.length } }), { status: 200 }); };
  return { envios, fetchFn };
}

test('horários devidos: 10:30, 12:00, 15:00 e 17:30 de Brasília, seg a sex, com janela de 10 min', async () => {
  const { horarioDevido } = await M();
  const em = (iso) => horarioDevido(Date.parse(iso));
  assert.equal(em('2026-12-11T13:30:00Z').rotulo, '10:30');
  assert.equal(em('2026-12-11T13:38:00Z').ultima, true);
  assert.equal(em('2026-12-11T13:40:00Z'), null);
  assert.equal(em('2026-12-11T15:00:00Z').rotulo, '12:00');
  assert.equal(em('2026-12-11T18:00:00Z').rotulo, '15:00');
  assert.equal(em('2026-12-11T20:30:00Z').rotulo, '17:30');
  assert.equal(em('2026-12-11T13:28:00Z'), null);
  assert.equal(em('2026-12-12T13:30:00Z'), null, 'sábado não envia');
  assert.equal(em('2026-12-13T13:30:00Z'), null, 'domingo não envia');
});

test('conta igual à do card do app (calcIndice) e listas na mesma ordem', async () => {
  const { calcularContribuicao } = await M();
  const cot = {};
  for (const [k, v] of Object.entries(cotacoes('2026-12-11T13:15:00Z').itens)) cot[k.slice(3)] = { px: v.px, base: v.ant, at: v.at };
  const a = calcularContribuicao(CARTEIRA, cot), b = App.calcIndice(CARTEIRA, cot);
  assert.equal(a.pts, b.pts);
  assert.equal(a.nivel, b.nivel);
  assert.deepEqual(a.pos.map((x) => [x.t, x.pts]), b.pos.map((x) => [x.t, x.pts]));
  assert.deepEqual(a.neg.map((x) => [x.t, x.pts]), b.neg.map((x) => [x.t, x.pts]));
  assert.deepEqual(a.pos.map((x) => x.t), ['PETR4', 'ITUB4', 'WEGE3']);
  assert.deepEqual(a.neg.map((x) => x.t), ['VALE3', 'BBDC4']);
});

test('card no formato do Telegram com os números do momento', async () => {
  const { montarPulso } = await M();
  const m = await montarPulso({}, T1030, { carteira: CARTEIRA, cotacoes: cotacoes('2026-12-11T13:15:00Z'), horaRotulo: '10:30' });
  assert.equal(m.pronto, true, m.motivo);
  assert.match(m.html, /Ibovespa: quem mais mexeu<\/b> · sex 11\/12 · 10:30/);
  assert.match(m.html, /<b>▲ Mais somaram \(pts\)<\/b>\n<pre>PETR4\s+\+3,33%\s+\+0,5 pts/);
  assert.match(m.html, /<b>▼ Mais tiraram \(pts\)<\/b>\n<pre>VALE3\s+−3,33%\s+−0,8 pts/);
  assert.match(m.html, /Preços até 10:15 \(TradingView, com atraso\), carteira teórica da B3 de 11\/12/);
  assert.match(m.html, /sem recomendação/);
  assert.ok(m.html.length < 4000);
});

test('não manda dado velho, de outro dia, com cobertura baixa ou carteira antiga', async () => {
  const { montarPulso } = await M();
  const velho = await montarPulso({}, T1030, { carteira: CARTEIRA, cotacoes: cotacoes('2026-12-11T12:30:00Z') });
  assert.equal(velho.pronto, false); assert.equal(velho.motivo, 'cotacoes_velhas');
  const ontem = await montarPulso({}, T1030, { carteira: CARTEIRA, cotacoes: cotacoes('2026-12-10T20:07:00Z') });
  assert.equal(ontem.pronto, false); assert.equal(ontem.motivo, 'cotacoes_de_outro_dia');
  const falta = cotacoes('2026-12-11T13:15:00Z'); delete falta.itens['BR:VALE3'];
  const parcial = await montarPulso({}, T1030, { carteira: CARTEIRA, cotacoes: falta });
  assert.equal(parcial.pronto, false); assert.equal(parcial.motivo, 'cobertura_baixa');
  const antiga = await montarPulso({}, T1030, { carteira: { ...CARTEIRA, data: '2026-11-20' }, cotacoes: cotacoes('2026-12-11T13:15:00Z') });
  assert.equal(antiga.pronto, false); assert.equal(antiga.motivo, 'carteira_antiga');
  const semAnt = await montarPulso({}, T1030, { carteira: CARTEIRA, cotacoes: cotacoes('2026-12-11T13:15:00Z', { PETR4: { ant: null }, VALE3: { ant: null } }) });
  assert.equal(semAnt.pronto, false);
});

test('cron: desligado não envia; ligado envia uma vez por horário, sem repetir', async () => {
  const { cronPulsoTelegramV1457 } = await M();
  const tg = telegramFalso();
  const kv = kvFalso();
  const deps = { carteira: CARTEIRA, cotacoes: cotacoes('2026-12-11T13:15:00Z'), fetchFn: tg.fetchFn, ehPregao: () => true, dormir: async () => {} };
  const env = { TELEGRAM_BOT_TOKEN: '123:abc', TELEGRAM_CHAT_ID: '-100777', NEWS_CACHE: kv };
  assert.equal((await cronPulsoTelegramV1457(T1030, env, deps)).status, 'desligado');
  assert.equal(tg.envios.length, 0);
  const on = { ...env, PULSO_TELEGRAM: '1' };
  assert.equal((await cronPulsoTelegramV1457(T1030, on, deps)).status, 'enviado');
  assert.equal((await cronPulsoTelegramV1457(T1030 + 120e3, on, deps)).status, 'ja_enviado');
  assert.equal(tg.envios.length, 1);
  assert.equal(tg.envios[0].corpo.chat_id, '-100777');
  assert.equal(tg.envios[0].corpo.parse_mode, 'HTML');
  assert.match(tg.envios[0].corpo.text, /Mais somaram/);
  assert.equal((await cronPulsoTelegramV1457(T1030 + 3600e3, on, deps)).status, 'fora_do_horario');
  const hist = JSON.parse(kv.m.get('diario:tg:pulso:v1457:historico'));
  assert.equal(hist[0].ok, true);
  assert.doesNotMatch(JSON.stringify(hist), /123:abc|-100777/);
});

test('cron: feriado não envia e dado velho espera a próxima rodada', async () => {
  const { cronPulsoTelegramV1457 } = await M();
  const tg = telegramFalso();
  const env = { TELEGRAM_BOT_TOKEN: '123:abc', TELEGRAM_CHAT_ID: '-100777', NEWS_CACHE: kvFalso(), PULSO_TELEGRAM: '1' };
  assert.equal((await cronPulsoTelegramV1457(T1030, env, { ehPregao: () => false, fetchFn: tg.fetchFn })).status, 'sem_pregao');
  const r = await cronPulsoTelegramV1457(T1030, env, { carteira: CARTEIRA, cotacoes: cotacoes('2026-12-10T20:07:00Z'), fetchFn: tg.fetchFn, ehPregao: () => true });
  assert.equal(r.status, 'sem_dados');
  assert.equal(tg.envios.length, 0);
});

test('rotas exigem a chave derivada do token e nunca enviam', async () => {
  const { telegramPulsoRotaV1457, chavePulso } = await M();
  const E = (b, _r, _e, s = 200) => new Response(JSON.stringify(b), { status: s });
  const tg = telegramFalso();
  const env = { TELEGRAM_BOT_TOKEN: '123:abc', TELEGRAM_CHAT_ID: '-100777', NEWS_CACHE: kvFalso() };
  const deps = { carteira: CARTEIRA, cotacoes: cotacoes(new Date(Date.now() - 5 * 60e3).toISOString()), fetchFn: tg.fetchFn };
  const sem = await telegramPulsoRotaV1457(new Request('https://x/v1/telegram/pulso/previa'), env, E, deps);
  assert.equal(sem.status, 401);
  const errada = await telegramPulsoRotaV1457(new Request('https://x/v1/telegram/pulso/previa', { headers: { 'x-pulso-chave': 'abc' } }), env, E, deps);
  assert.equal(errada.status, 401);
  const chave = await chavePulso('123:abc');
  const ok = await telegramPulsoRotaV1457(new Request('https://x/v1/telegram/pulso/previa', { headers: { 'x-pulso-chave': chave } }), env, E, deps);
  assert.equal(ok.status, 200);
  const j = await ok.json();
  assert.match(j.html, /Mais tiraram/);
  assert.equal(j.ligado, false);
  assert.equal(tg.envios.length, 0);
  const post = await telegramPulsoRotaV1457(new Request('https://x/v1/telegram/pulso/previa', { method: 'POST', headers: { 'x-pulso-chave': chave } }), env, E, deps);
  assert.equal(post.status, 405);
  const semToken = await telegramPulsoRotaV1457(new Request('https://x/v1/telegram/pulso/previa', { headers: { 'x-pulso-chave': chave } }), {}, E, deps);
  assert.equal(semToken.status, 503);
});
