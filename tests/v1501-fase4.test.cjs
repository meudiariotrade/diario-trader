/* v1501 — Pendências da Fase 4 (v1492):
 * 1) previsões feitas antes do login vão uma vez para a conta (sem duplicar, sem perder, sem misturar contas);
 * 2) placar do Schwartz medido do preço da previsão até o horizonte (antigas ficam à parte, "medida pelo dia inteiro");
 * 3) Pulso no Telegram com envio idempotente (reserva atômica no D1; KV com marca e releitura como reserva);
 * 4) rotas de envio ao Telegram só com a conta do dono;
 * 5) versão da Ponte Profit lida pelo app, com aviso quando estiver antiga. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const raiz = path.join(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');
const imp = (f) => import(path.join(raiz, f));

const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), clear: () => mem.clear() };
globalThis.DiarioEvidenciasEngine = { PARES_ADR: {} };
require('../src/intelligence/central-ativos.js');
const MEM = require('../src/intelligence/central-memoria.js');
const RH = require('../src/intelligence/radio-hipoteses.js');
const AGORA = Date.parse('2026-12-10T17:00:00Z');
const ISO = (t) => new Date(t).toISOString();
const entrar = (uid) => { globalThis.SESS = uid ? { uid } : undefined; };

/* ---------------- 1) previsões antes do login ---------------- */
test('v1501 (1): previsões da área comum vão uma vez para a conta, sem duplicar nem perder', () => {
  mem.clear(); entrar(null);
  // conta u1 já tinha um cenário dela
  entrar('u1');
  MEM.registrarCenario({ origem: 'aurea:conselho', tk: 'VALE3', direcao: 'queda', referencia: { preco: 60, data: ISO(AGORA - 6e4) } }, { agora: AGORA - 3600e3 });
  const daConta = MEM.registros().length;
  // sem login: duas previsões e uma conferência na área comum
  entrar(null);
  MEM.registrarCenario({ origem: 'aurea:conselho', tk: 'PETR4', direcao: 'alta', referencia: { preco: 40, data: ISO(AGORA - 6e4) } }, { agora: AGORA, });
  MEM.registrarPrevisao({ origem: 'radar', categoria: 'preco', tk: 'ITUB4', direcao: 'alta', horizonteDias: 1, referencia: { preco: 30, data: ISO(AGORA - 6e4) } }, { agora: AGORA });
  MEM.avaliar({ series: { ITUB4: [{ t: AGORA + 2 * 864e5, c: 33 }] } }, { agora: AGORA + 3 * 864e5 });
  const locais = MEM.registros();
  assert.ok(locais.length >= 5, 'área comum tem cenário (3 horizontes), previsão e resultado');
  assert.ok(locais.every((x) => !x.migrado));
  // sem login não aparece nada da conta u1
  assert.ok(!locais.some((x) => x.tk === 'VALE3'), 'sem login, nada de outra conta');

  const r = MEM.migrarDeLocal('u1');
  assert.equal(r.ok, true);
  assert.equal(r.movidos, locais.length);
  assert.equal(mem.has('central-memoria-v1446:local'), false, 'área comum apagada depois de gravar na conta');
  entrar('u1');
  const conta = MEM.registros();
  assert.equal(conta.length, daConta + locais.length);
  assert.equal(MEM.verificar().ok, true, 'corrente da conta continua íntegra');
  // o resultado continua ligado à previsão (mesmo id)
  const res = conta.find((x) => x.tipo === 'resultado');
  assert.ok(conta.some((x) => x.tipo === 'previsao' && x.id === res.ref));
  assert.equal(MEM.metricas().find((m) => m.chave === 'radar').acerto, 1);
  // segunda vez: nada a mover; e se a área comum voltar (gravação interrompida), não duplica
  assert.equal(MEM.migrarDeLocal('u1').movidos, 0);
  mem.set('central-memoria-v1446:local', JSON.stringify(locais));
  const de = MEM.migrarDeLocal('u1');
  assert.equal(de.movidos, 0); assert.equal(de.ignorados, locais.length);
  assert.equal(MEM.registros().length, daConta + locais.length);
  // sem login de novo: área comum vazia, a conta não aparece
  entrar(null);
  assert.equal(MEM.registros().length, 0);
  assert.equal(MEM.migrarDeLocal('local').ok, false);
});

test('v1501 (1): hipóteses da Rádio e placar da Áurea também vão para a conta', () => {
  mem.clear(); entrar(null);
  const precos = { IBOV: { px: 130000, at: AGORA - 6e4 } };
  RH.registrar([{ ativo: 'Ibovespa', hipotese: 'Ibovespa sobe com o exterior positivo', confirma: { direcao: 'alta', pct: 0.5 }, invalida: { direcao: 'queda', pct: 0.5 } }], { edicao: 'abertura', hora: '10:05', precos, agora: AGORA });
  RH.conferir({ IBOV: { px: 131000, at: AGORA + 3600e3 } }, { agora: AGORA + 3600e3 });
  const n = JSON.parse(mem.get('radio-hipoteses-v1492:local')).length;
  assert.equal(RH.migrarDeLocal('u2').movidos, n);
  assert.equal(mem.has('radio-hipoteses-v1492:local'), false);
  assert.equal(RH.lista({}, 'u2')[0].status, 'confirmado', 'a conferência segue ligada à hipótese');
  assert.equal(RH.verificar('u2').ok, true);
  assert.equal(RH.migrarDeLocal('u2').movidos, 0);
  assert.equal(RH.lista({}, 'local').length, 0);

  // placar da Áurea (script de página): área "anon" vai para a conta, sem repetir o mesmo veredito
  const ctx = { localStorage: globalThis.localStorage, console };
  ctx.window = ctx; ctx.syncOwner = () => null;
  vm.createContext(ctx); vm.runInContext(ler('src/shared/aurea-placar.js'), ctx);
  const P = ctx.DiarioPlacarAurea;
  P.registrar({ veredito: { direcao: 'alta', gatilho_preco: 42, invalidacao_preco: 38 } }, 'conselho', { ticker: 'PETR4', fechamento: 40, data: '2026-12-09' });
  mem.set('aurea_placar_v1048:u2', JSON.stringify([{ id: 'x1', ticker: 'VALE3', lente: 'conselho', em: '2026-12-01', preco: 60, direcao: 'baixa', gatilho: 55, invalidacao: 63, status: 'aberto' }]));
  const ra = P.migrarDeLocal('u2');
  assert.equal(ra.movidos, 1);
  assert.equal(mem.has('aurea_placar_v1048:anon'), false);
  ctx.syncOwner = () => 'u2';
  assert.equal(P.resumo().total, 2);
  assert.equal(P.migrarDeLocal('u2').movidos, 0);
  ctx.syncOwner = () => null;
  assert.equal(P.resumo().total, 0, 'sem login não mostra o placar da conta');
});

test('v1501 (1): orquestrador só age com conta e com algo na área comum', () => {
  mem.clear(); entrar(null);
  globalThis.DiarioCentralMemoria = MEM; globalThis.DiarioRadioHipoteses = RH;
  const PL = require('../src/intelligence/previsoes-login-v1501.js');
  MEM.registrarPrevisao({ origem: 'radar', categoria: 'preco', tk: 'BBAS3', direcao: 'alta', horizonteDias: 5, referencia: { preco: 25, data: ISO(AGORA - 6e4) } }, { agora: AGORA });
  assert.equal(PL.migrar(), null, 'sem login não move nada');
  entrar('u3');
  const r = PL.migrar();
  assert.equal(r.memoria.movidos, 1);
  assert.equal(PL.migrar(), null, 'nada mais na área comum');
  assert.equal(MEM.registros()[0].migrado.de, 'local');
  const html = ler('src/index.html');
  assert.ok(html.indexOf('aurea-placar.js') < html.indexOf('previsoes-login-v1501.js'));
  assert.match(ler('index.html'), /src\/intelligence\/previsoes-login-v1501\.js\?v=\d{4,}/);
  for (const f of ['sw.js', 'src/service-worker.js']) assert.match(ler(f), /"src\/intelligence\/previsoes-login-v1501\.js"/);
  delete globalThis.DiarioCentralMemoria; delete globalThis.DiarioRadioHipoteses; entrar(null);
});

/* ---------------- 2) placar do Schwartz ---------------- */
const kvFalso = (inicial = {}) => {
  const m = new Map(Object.entries(inicial).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
  return { m, get: async (k, t) => { const v = m.has(k) ? m.get(k) : null; return t === 'json' && v != null ? JSON.parse(v) : v; }, put: async (k, v) => { m.set(k, String(v)); }, delete: async (k) => { m.delete(k); } };
};
test('v1501 (2): horizonte é o fechamento das 19h (ou o do dia útil seguinte) e a referência é o preço da leitura', async () => {
  const { horizontePlacar, referenciaDirecao, variacaoDesdePrevisao } = await imp('cloudflare/diario-noticias/dado-saiu-v1316.mjs');
  const qui10h30 = Date.parse('2026-12-10T13:30:00Z');
  assert.equal(ISO(horizontePlacar(qui10h30)), '2026-12-10T22:00:00.000Z');
  assert.equal(ISO(horizontePlacar(Date.parse('2026-12-10T23:00:00Z'))), '2026-12-11T22:00:00.000Z', 'depois das 19h: sexta');
  assert.equal(ISO(horizontePlacar(Date.parse('2026-12-11T23:00:00Z'))), '2026-12-14T22:00:00.000Z', 'sexta à noite: segunda');
  const itens = [{ s: 'FX_IDC:USDBRL', px: 5.40, horarioPreco: ISO(qui10h30 - 60e3), fonte: 'TradingView' }];
  const ref = referenciaDirecao({ ativo: 'dolar', sentido: 'sobe' }, itens, qui10h30);
  assert.deepEqual([ref.ativo, ref.px, ref.ate], ['dolar', 5.4, '2026-12-10T22:00:00.000Z']);
  assert.equal(referenciaDirecao({ ativo: 'dolar', sentido: 'sobe' }, [{ ...itens[0], horarioPreco: ISO(qui10h30 - 3600e3) }], qui10h30), null, 'cotação velha não serve');
  const viaReacao = referenciaDirecao({ ativo: 'dolar', sentido: 'sobe' }, [], qui10h30, [{ k: 'dolar', cotacao_posterior: 5.41, horario_pos: ISO(qui10h30 - 30e3) }]);
  assert.equal(viaReacao.px, 5.41);
  // fechamento: mede do preço da leitura, não do dia inteiro
  const fim = [{ s: 'FX_IDC:USDBRL', px: 5.454, d1: -0.8, horarioPreco: '2026-12-10T21:59:00Z' }];
  const v = variacaoDesdePrevisao(ref, fim, Date.parse('2026-12-10T22:02:00Z'));
  assert.equal(Math.round(v.v * 100) / 100, 1);
  assert.equal(variacaoDesdePrevisao(ref, [{ ...fim[0], horarioPreco: ISO(qui10h30 - 1) }], Date.parse('2026-12-10T22:02:00Z')), null, 'preço anterior à referência não vale');
  assert.equal(variacaoDesdePrevisao(ref, [{ ...fim[0], horarioPreco: '2026-12-11T21:00:00Z' }], Date.parse('2026-12-11T22:02:00Z')), null, 'preço muito depois do horizonte não vale');
});

test('v1501 (2): cronPlacar soma só as medidas desde a previsão; as antigas ficam marcadas e à parte', async () => {
  const { cronPlacar, resumoSemana } = await imp('cloudflare/diario-noticias/dado-saiu-v1316.mjs');
  const ms = Date.parse('2026-12-10T22:02:00Z');
  const regs = [
    { id: 'n1', orig: 'CPI', em: '2026-12-10T13:30:00Z', leitura: { direcao: { ativo: 'dolar', sentido: 'sobe' } }, referenciaDirecao: { ativo: 'dolar', px: 5.40, em: '2026-12-10T13:29:00Z', ate: '2026-12-10T22:00:00Z', versao: 1501 } },
    { id: 'a1', orig: 'PPI', em: '2026-12-10T15:00:00Z', leitura: { direcao: { ativo: 'dolar', sentido: 'cai' } } },
    { id: 'v1', orig: 'GDP', em: '2026-12-08T13:30:00Z', leitura: { direcao: { ativo: 'dolar', sentido: 'sobe' } }, resultado: { d1: 0.3, acerto: true } },
  ];
  const kv = kvFalso({ 'diario:dados-saiu:v1': regs, 'diario:placar-conselho:v1': { schwartz: { n: 30, acertos: 18, desde: '2026-11-01', porEvento: {} } } });
  // dólar caiu 0,8% no dia, mas subiu 1% desde o preço da leitura
  const mercado = { mercados: { grupos: [{ itens: [{ s: 'FX_IDC:USDBRL', px: 5.454, d1: -0.8, horarioPreco: '2026-12-10T21:59:00Z' }] }] } };
  const r = await cronPlacar(ms, { NEWS_CACHE: kv }, async () => new Response(JSON.stringify(mercado)));
  assert.deepEqual(r, { conferidos: 1, diaInteiro: 1 });
  const L = JSON.parse(kv.m.get('diario:dados-saiu:v1'));
  const n1 = L.find((x) => x.id === 'n1').resultado, a1 = L.find((x) => x.id === 'a1').resultado;
  assert.equal(n1.medida, 'desde_previsao'); assert.equal(n1.acerto, true); assert.equal(n1.d1, 1);
  assert.equal(a1.medida, 'dia_inteiro'); assert.equal(a1.acerto, true, 'pelo dia inteiro o dólar caiu');
  assert.equal(L.find((x) => x.id === 'v1').resultado.medida, 'dia_inteiro', 'resultado antigo ganha a marca');
  const P = JSON.parse(kv.m.get('diario:placar-conselho:v1'));
  assert.deepEqual([P.schwartz.n, P.schwartz.acertos, P.schwartz.medida, P.schwartz.desde], [1, 1, 'desde_previsao', '2026-12-10'], 'placar novo começa do zero');
  assert.deepEqual([P.schwartz_dia_inteiro.n, P.schwartz_dia_inteiro.acertos], [31, 19], 'o antigo fica guardado à parte e recebe a leitura sem referência');
  // a semana só conta a medida nova
  assert.equal(resumoSemana(L, {}, P, ms).semana.n, 1);
  // nova rodada na mesma janela: nada a conferir, nada muda
  assert.deepEqual(await cronPlacar(ms + 120e3, { NEWS_CACHE: kv }, async () => new Response(JSON.stringify(mercado))), { conferidos: 0 });
  assert.equal(JSON.parse(kv.m.get('diario:placar-conselho:v1')).schwartz.n, 1);
  // app: placar novo + antigo à parte
  const DS = require('../src/shared/dados-saiu-v1316.js');
  const h = DS.placarHtml(P);
  assert.match(h, /Medido do preço no momento da leitura até o fechamento/);
  assert.match(h, /Placar antigo, medido pela variação do dia inteiro \(não soma no atual\): <span class="ds-num">19 de 31<\/span>/);
  assert.match(ler('cloudflare/diario-noticias/dado-saiu-v1316.mjs'), /reg\.referenciaDirecao = rf/);
});

/* ---------------- 3) Pulso idempotente ---------------- */
function d1Falso() {
  const t = new Map(); let ddl = 0;
  const exec = (sql, a) => {
    if (/^CREATE TABLE/.test(sql)) { ddl++; return { meta: { changes: 0 } }; }
    if (/^INSERT OR IGNORE/.test(sql)) { if (t.has(a[0])) return { meta: { changes: 0 } }; t.set(a[0], { em: a[1], estado: 'enviando' }); return { meta: { changes: 1 } }; }
    if (/^UPDATE/.test(sql)) { const r = t.get(a[0]); if (r) Object.assign(r, { estado: a[1], msg_id: a[2] }); return { meta: { changes: r ? 1 : 0 } }; }
    if (/^DELETE .* WHERE chave/.test(sql)) return { meta: { changes: t.delete(a[0]) ? 1 : 0 } };
    if (/^DELETE .* WHERE em/.test(sql)) { for (const [k, v] of t) if (v.em < a[0]) t.delete(k); return { meta: { changes: 0 } }; }
    return { meta: { changes: 0 } };
  };
  const prep = (sql) => { let a = []; const o = { bind: (...x) => { a = x; return o; }, run: async () => { await new Promise((r) => setImmediate(r)); return exec(sql, a); }, first: async () => (/^SELECT/.test(sql) ? (t.get(a[0]) ? { estado: t.get(a[0]).estado } : null) : null) }; return o; };
  return { t, prepare: prep, ddl: () => ddl };
}
const T1030 = Date.parse('2026-12-11T13:30:00Z');
const CARTEIRA = { data: '2026-12-11', redutor: 1000, itens: [['PETR4', 500, 30], ['VALE3', 400, 30], ['ITUB4', 300, 20], ['BBDC4', 200, 15], ['WEGE3', 100, 5]] };
const cotacoes = (at = '2026-12-11T13:15:00Z') => { const base = { PETR4: [30, 31], VALE3: [60, 58], ITUB4: [35, 35.7], BBDC4: [15, 14.7], WEGE3: [50, 50.5] }; const itens = {}; for (const [k, [ant, px]] of Object.entries(base)) itens['BR:' + k] = { px, ant, at, fonte: 'TradingView' }; return { itens, faltam: [] }; };
const telegram = (resposta) => { const envios = []; return { envios, fetchFn: async (url, init) => { envios.push(JSON.parse(init.body)); if (resposta) return resposta(envios.length); await new Promise((r) => setImmediate(r)); return new Response(JSON.stringify({ ok: true, result: { message_id: envios.length } })); } }; };

test('v1501 (3): duas rodadas do cron ao mesmo tempo mandam um card só (reserva no D1)', async () => {
  const { cronPulsoTelegramV1457 } = await imp('cloudflare/diario-noticias/telegram-pulso-v1457.mjs');
  const tg = telegram(), db = d1Falso();
  const env = { TELEGRAM_BOT_TOKEN: '123:abc', TELEGRAM_CHAT_ID: '-100777', PULSO_TELEGRAM: '1', NEWS_CACHE: kvFalso(), HISTORICO: db };
  const deps = { carteira: CARTEIRA, cotacoes: cotacoes(), fetchFn: tg.fetchFn, ehPregao: () => true, dormir: async () => {} };
  const rs = await Promise.all([cronPulsoTelegramV1457(T1030, env, deps), cronPulsoTelegramV1457(T1030, env, deps), cronPulsoTelegramV1457(T1030 + 1000, env, deps)]);
  assert.equal(tg.envios.length, 1, 'um envio só');
  assert.equal(rs.filter((r) => r.status === 'enviado').length, 1);
  assert.ok(rs.filter((r) => r.status !== 'enviado').every((r) => ['em_andamento', 'ja_enviado'].includes(r.status)));
  const [linha] = [...db.t.values()];
  assert.equal(linha.estado, 'enviado');
  // mesmo que a marca do KV se perca, o D1 segura o horário
  env.NEWS_CACHE = kvFalso();
  assert.equal((await cronPulsoTelegramV1457(T1030 + 240e3, env, deps)).status, 'ja_enviado');
  assert.equal(tg.envios.length, 1);
  // outro horário do mesmo dia é outra chave
  assert.equal((await cronPulsoTelegramV1457(Date.parse('2026-12-11T15:00:00Z'), env, { ...deps, cotacoes: cotacoes('2026-12-11T14:50:00Z') })).status, 'enviado');
  assert.equal(tg.envios.length, 2);
});

test('v1501 (3): sem D1, a reserva no KV com releitura também segura rodadas simultâneas', async () => {
  const { cronPulsoTelegramV1457 } = await imp('cloudflare/diario-noticias/telegram-pulso-v1457.mjs');
  const tg = telegram();
  const env = { TELEGRAM_BOT_TOKEN: '123:abc', TELEGRAM_CHAT_ID: '-100777', PULSO_TELEGRAM: '1', NEWS_CACHE: kvFalso() };
  const deps = { carteira: CARTEIRA, cotacoes: cotacoes(), fetchFn: tg.fetchFn, ehPregao: () => true, dormir: () => new Promise((r) => setImmediate(r)) };
  await Promise.all([cronPulsoTelegramV1457(T1030, env, deps), cronPulsoTelegramV1457(T1030, env, deps)]);
  assert.equal(tg.envios.length, 1);
});

test('v1501 (3): falha incerta não repete; recusa do Telegram libera para a próxima rodada', async () => {
  const { cronPulsoTelegramV1457 } = await imp('cloudflare/diario-noticias/telegram-pulso-v1457.mjs');
  const base = { TELEGRAM_BOT_TOKEN: '123:abc', TELEGRAM_CHAT_ID: '-100777', PULSO_TELEGRAM: '1' };
  // tempo esgotado: pode ter chegado ao grupo -> nenhuma segunda tentativa no horário
  let n = 0;
  const lento = { fetchFn: async () => { n++; throw new Error('The operation was aborted due to timeout'); } };
  const env1 = { ...base, NEWS_CACHE: kvFalso(), HISTORICO: d1Falso() };
  const deps1 = { carteira: CARTEIRA, cotacoes: cotacoes(), fetchFn: lento.fetchFn, ehPregao: () => true, dormir: async () => {} };
  assert.equal((await cronPulsoTelegramV1457(T1030, env1, deps1)).status, 'incerto');
  assert.equal(n, 1, 'sem repetir dentro da mesma rodada');
  assert.equal((await cronPulsoTelegramV1457(T1030 + 120e3, env1, deps1)).status, 'em_andamento');
  assert.equal(n, 1, 'nem na rodada seguinte');
  // 400 do Telegram: não entregou -> a próxima rodada pode tentar
  const tg = telegram((i) => (i === 1 ? new Response(JSON.stringify({ ok: false, description: 'Bad Request' }), { status: 400 }) : new Response(JSON.stringify({ ok: true, result: { message_id: 9 } }))));
  const env2 = { ...base, NEWS_CACHE: kvFalso(), HISTORICO: d1Falso() };
  const deps2 = { ...deps1, fetchFn: tg.fetchFn };
  assert.equal((await cronPulsoTelegramV1457(T1030, env2, deps2)).status, 'erro');
  assert.equal((await cronPulsoTelegramV1457(T1030 + 120e3, env2, deps2)).status, 'enviado');
  assert.equal(tg.envios.length, 2);
  // 429 continua sendo repetido (não entregou)
  const { chamarTelegram } = await imp('cloudflare/diario-noticias/telegram-jornal-v1451.mjs');
  let k = 0;
  const r429 = await chamarTelegram('t', 'sendMessage', {}, { soRepeteSeguro: true, dormir: async () => {}, fetchFn: async () => (++k === 1 ? new Response(JSON.stringify({ ok: false, parameters: { retry_after: 1 } }), { status: 429 }) : new Response(JSON.stringify({ ok: true, result: {} }))) });
  assert.equal(r429.ok, true); assert.equal(k, 2);
  const src = ler('cloudflare/diario-noticias/telegram-pulso-v1457.mjs');
  assert.match(src, /INSERT OR IGNORE INTO/);
  assert.doesNotMatch(src, /:trava/, 'a trava antiga (ler e depois gravar) saiu');
});

/* ---------------- 4) rotas de envio ao Telegram ---------------- */
test('v1501 (4): toda rota POST que envia ao Telegram exige a conta do dono; nada sai sem ela', async () => {
  const { telegramRotaV1263 } = await imp('cloudflare/diario-noticias/telegram-v1263.mjs');
  const E = (b, _r, _e, s = 200) => new Response(JSON.stringify(b), { status: s });
  const chamadas = [];
  const orig = global.fetch;
  global.fetch = async (u) => { chamadas.push(String(u)); return new Response('{"ok":true,"result":{"message_id":1}}'); };
  try {
    const env = { TELEGRAM_BOT_TOKEN: '123:abc', TELEGRAM_CHAT_ID: '-100', SUPABASE_URL: 'https://teste.supabase.co', NEWS_CACHE: kvFalso() };
    const rotas = ['evento', 'foto', 'pdf', 'audio', 'watchlist', 'jornal/enviar', 'jornal/enviar/', 'qualquer', 'FOTO', 'foto/', 'pulso/../foto', 'jornal/../audio'];
    const corpo = JSON.stringify({ tipo: 'entrada', payload: {}, pngBase64: 'AAAA', pdfBase64: 'AAAA', audioBase64: 'AAAA', raizes: ['PETR'] });
    for (const r of rotas) {
      for (const auth of [null, 'Bearer invalido', 'Bearer a.b.c']) {
        const h = { 'Content-Type': 'application/json', ...(auth ? { Authorization: auth } : {}) };
        const res = await telegramRotaV1263(new Request('https://x.dev/v1/telegram/' + r, { method: 'POST', body: corpo, headers: h }), env, E);
        assert.ok([401, 403].includes(res.status), r + ' ' + auth + ' -> ' + res.status);
      }
    }
    // prefixo do Pulso sem sessão: só GET com chave própria; POST não envia nada
    for (const r of ['pulso', 'pulso/previa', 'pulsoX', 'pulso_card']) {
      const res = await telegramRotaV1263(new Request('https://x.dev/v1/telegram/' + r, { method: 'POST', body: corpo }), env, E);
      assert.ok(res.status >= 400, r);
    }
    assert.equal(chamadas.filter((u) => /api\.telegram\.org/.test(u)).length, 0, 'nenhuma chamada ao Telegram');
  } finally { global.fetch = orig; }
  // os módulos que enviam só são alcançados pela rota que confere o dono
  const main = ler('cloudflare/diario-noticias/producao-snapshot-v894.mjs');
  assert.doesNotMatch(main, /telegramJornalRotaV1451|telegramPulsoRotaV1457/);
  const src = ler('cloudflare/diario-noticias/telegram-v1263.mjs');
  assert.ok(src.indexOf('exigirDonoTelegram(req, env, E)') < src.indexOf('telegramJornalRotaV1451(req'), 'a trava vem antes do Jornal');
});

/* ---------------- 5) versão da Ponte Profit ---------------- */
function sqlFalso() {
  const t = { snapshot: null, ponte: null };
  return {
    t,
    exec(sql, ...a) {
      let out = [];
      if (/^SELECT sent_at/.test(sql)) out = t.snapshot ? [t.snapshot] : [];
      else if (/^SELECT versao/.test(sql)) out = t.ponte ? [t.ponte] : [];
      else if (/^INSERT INTO snapshot/.test(sql)) t.snapshot = { sent_at: a[0], received_at: a[1], rows_json: a[2] };
      else if (/^INSERT INTO ponte/.test(sql)) t.ponte = { versao: a[0], em: a[1] };
      return { toArray: () => out };
    },
  };
}
test('v1501 (5): a ponte informa a versão, o canal guarda e devolve, e o app avisa quando é antiga', async () => {
  const { versaoPonte, ProfitQuotesV947 } = await imp('cloudflare/diario-screeners/profit-quotes-v947.mjs');
  assert.equal(versaoPonte({ ponte: { versao: 1501 } }), 1501);
  assert.equal(versaoPonte({}), null);
  assert.equal(versaoPonte({ ponte: { versao: '1501' } }), null, 'só número inteiro');
  const sql = sqlFalso();
  const obj = new ProfitQuotesV947({ storage: { sql } });
  const agora = new Date();
  const dat = agora.toLocaleDateString('en-GB', { timeZone: 'America/Sao_Paulo' });
  const hor = agora.toLocaleTimeString('en-GB', { timeZone: 'America/Sao_Paulo', hour12: false });
  const post = (b) => obj.fetch(new Request('https://profit.internal/snapshot', { method: 'POST', body: JSON.stringify(b) }));
  const r1 = await post({ sent_at: Date.now(), cotacoes: [{ ticker: 'PETR4', ult: 40, dat, hor }] });
  assert.equal(r1.status, 200);
  let g = await (await obj.fetch(new Request('https://profit.internal/snapshot'))).json();
  assert.equal(g.ponte.versao, null, 'ponte antiga não manda versão');
  sql.t.snapshot.received_at -= 2000;
  await post({ sent_at: Date.now() + 5, cotacoes: [{ ticker: 'PETR4', ult: 40.1, dat, hor }], ponte: { versao: 1501 } });
  g = await (await obj.fetch(new Request('https://profit.internal/snapshot'))).json();
  assert.equal(g.ponte.versao, 1501);
  assert.equal(g.cotacoes[0].ult, 40.1, 'cotações seguem como antes');

  const PV = require('../src/shared/ponte-versao-v1501.js');
  assert.equal(PV.status(null).desatualizada, false, 'canal antigo (sem o campo): nada a dizer');
  assert.equal(PV.status({ versao: 1501 }).desatualizada, false);
  assert.equal(PV.status({ versao: 1472 }).texto, 'Ponte Profit desatualizada — versão 1472, atual 1501. No PC, rode ATUALIZAR_PONTE.bat.');
  assert.match(PV.status({ versao: null }).texto, /^Ponte Profit desatualizada — versão antiga \(sem número\), atual 1501/);
  // a ponte e o app falam a mesma versão; a ponte manda o campo nos dois envios de cotação
  const py = ler('bridge-profit/ponte_profit_cloudflare.py');
  assert.equal(Number(/^PONTE_VERSAO = (\d+)$/m.exec(py)[1]), PV.PONTE_ATUAL);
  assert.equal((py.match(/"ponte": \{"versao": PONTE_VERSAO\}/g) || []).length, 2);
  const cq = ler('profit-cotacoes-v552.js');
  assert.match(cq, /DiarioPonteVersao\?\.registrar\?\.\(CQ\.ponte\)/);
  assert.doesNotMatch(ler('src/shared/ponte-versao-v1501.js'), /\bfetch\s*\(|setInterval|setTimeout/);
  assert.match(ler('index.html'), /src\/shared\/ponte-versao-v1501\.js\?v=\d{4,}/);
  for (const f of ['sw.js', 'src/service-worker.js']) assert.match(ler(f), /"src\/shared\/ponte-versao-v1501\.js"/);
});

test('v1501 (5): aviso aparece em Mercado › Cotações sem bloquear e some quando a ponte é atualizada', () => {
  // DOM mínimo
  const filhos = [];
  const el = (tag) => ({ tag, id: '', className: '', textContent: '', attrs: {}, parentNode: null, setAttribute(k, v) { this.attrs[k] = v; }, remove() { const i = filhos.indexOf(this); if (i >= 0) filhos.splice(i, 1); this.parentNode = null; } });
  const resultados = el('div');
  const box = { querySelector: (s) => (s === '.market-results' ? resultados : null), insertBefore(n) { n.parentNode = box; filhos.push(n); } };
  const doc = { getElementById: (id) => (id === 'cotbox' ? box : filhos.find((f) => f.id === id) || null), createElement: el, addEventListener() {} };
  const ctx = { document: doc, addEventListener() {}, console };
  ctx.window = ctx;
  vm.createContext(ctx); vm.runInContext(ler('src/shared/ponte-versao-v1501.js'), ctx);
  const PV = ctx.DiarioPonteVersao;
  PV.registrar({ versao: 1472 });
  assert.equal(filhos.length, 1);
  assert.equal(filhos[0].attrs.role, 'status');
  assert.match(filhos[0].textContent, /versão 1472, atual 1501/);
  PV.pintar(); assert.equal(filhos.length, 1, 'não repete a cada render');
  PV.registrar({ versao: 1501 });
  assert.equal(filhos.length, 0);
});
