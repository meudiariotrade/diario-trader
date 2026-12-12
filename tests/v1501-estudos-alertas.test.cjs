// v1501 — Meus Estudos: alertas com o app fechado (diario-sync guarda a lista, cron do diario-radar avisa por push)
// e cópia dos prints na nuvem privada. Só node:test, sem jsdom.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const raiz = path.join(__dirname, '..');
const ler = (p) => fs.readFileSync(path.join(raiz, p), 'utf8');
const ME = require('../src/analysis/meus-estudos.js');
const radar = () => import('../cloudflare/diario-radar/estudos-alertas-v1501.mjs');
const syncMod = () => import('../cloudflare/diario-sync/estudos-alertas-v1501.mjs');
const UID = '11111111-1111-4111-8111-111111111111', UID2 = '22222222-2222-4222-8222-222222222222';
const SEG = Date.parse('2026-12-14T15:00:00Z'); // segunda-feira, 12:00 em Brasília: B3 e mini-índice abertos
const SUB = { endpoint: 'https://push.exemplo.test/abc', keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } };

class KV {
  constructor() { this.d = new Map(); this.escritas = 0; }
  async get(k, tipo) { const v = this.d.get(k); if (v == null) return null; return tipo === 'json' ? JSON.parse(v) : v; }
  async put(k, v) { this.escritas++; this.d.set(k, typeof v === 'string' ? v : JSON.stringify(v)); }
  async delete(k) { this.escritas++; this.d.delete(k); }
  async list({ prefix }) { return { keys: [...this.d.keys()].filter((k) => k.startsWith(prefix)).sort().map((name) => ({ name })), list_complete: true }; }
}

test('v1501: o servidor decide igual ao app (mesmo toque, mesmo rearme de 0,5%)', async () => {
  const { avaliarAlertaV1501 } = await radar();
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const modo of ['atingir', 'acima', 'abaixo']) {
    let a = null, b = null, px = 100;
    for (let i = 0; i < 400; i++) {
      px = Math.max(90, Math.min(110, px + (rnd() - 0.5) * 2));
      const ra = ME.avaliarAlerta(a, px, 100, modo), rb = avaliarAlertaV1501(b, px, 100, modo);
      assert.deepEqual(rb, ra, modo + ' passo ' + i);
      a = { lado: ra.lado, armado: ra.armado }; b = { lado: rb.lado, armado: rb.armado };
    }
  }
});

test('v1501: sem horário, cotação antiga ou pregão fechado não dispara', async () => {
  const R = await radar();
  assert.equal(R.cotacaoValidaV1501({ px: 10, at: null }, SEG), false, 'sem horário');
  assert.equal(R.cotacaoValidaV1501({ px: 10, at: new Date(SEG - 21 * 60e3).toISOString() }, SEG), false, 'mais de 20 min');
  assert.equal(R.cotacaoValidaV1501({ px: 10, at: new Date(SEG - 60e3).toISOString() }, SEG), true);
  assert.equal(R.cotacaoValidaV1501({ px: 0, at: new Date(SEG).toISOString() }, SEG), false);
  assert.deepEqual(R.classeAtivoV1501('WINZ26'), { mercado: 'WIN', publico: null });
  assert.deepEqual(R.classeAtivoV1501('WDOF27'), { mercado: 'WDO', publico: null });
  assert.deepEqual(R.classeAtivoV1501('PETR4'), { mercado: 'B3', publico: 'br' });
  assert.deepEqual(R.classeAtivoV1501('AAPL'), { mercado: 'NYSE', publico: 'us' });
  assert.equal(R.classeAtivoV1501('^BVSP').mercado, null, 'índice sem pregão conhecido: o servidor não confere');
  assert.equal(R.pregaoAbertoV1501('PETR4', SEG), true);
  assert.equal(R.pregaoAbertoV1501('PETR4', Date.parse('2026-12-14T12:30:00Z')), false, 'B3 antes da abertura');
  assert.equal(R.pregaoAbertoV1501('WINZ26', Date.parse('2026-12-14T12:30:00Z')), true, 'mini-índice já abre às 9h');
  assert.equal(R.pregaoAbertoV1501('PETR4', Date.parse('2026-12-13T15:00:00Z')), false, 'domingo');
  assert.equal(R.pregaoAbertoV1501('PETR4', Date.parse('2026-12-25T15:00:00Z')), false, 'Natal');
  assert.equal(R.pregaoAbertoV1501('AAPL', SEG), true);
});

test('v1501: agenda a cada 5 min no pregão, dentro do cron de 1 min (sem cron novo no plano gratuito)', async () => {
  const R = await radar();
  const conf = JSON.parse(ler('cloudflare/diario-radar/wrangler.jsonc'));
  assert.deepEqual(conf.triggers.crons, ['7,37 * * * *', '*/15 13-20 * * MON-FRI', '* * * * *'], 'nenhum cron a mais');
  assert.equal(R.CRON_ESTUDOS_V1501, '*/5 12-21 * * MON-FRI');
  assert.equal(R.devidoV1501('* * * * *', Date.parse('2026-12-14T15:05:00Z')), true);
  assert.equal(R.devidoV1501('* * * * *', Date.parse('2026-12-14T15:06:00Z')), false);
  assert.equal(R.devidoV1501('* * * * *', Date.parse('2026-12-14T11:55:00Z')), false, 'antes das 9h em Brasília');
  assert.equal(R.devidoV1501('* * * * *', Date.parse('2026-12-14T22:00:00Z')), false);
  assert.equal(R.devidoV1501('* * * * *', Date.parse('2026-12-12T15:05:00Z')), false, 'sábado');
  assert.equal(R.devidoV1501('7,37 * * * *', Date.parse('2026-12-14T15:05:00Z')), false);
  assert.equal(R.devidoV1501(R.CRON_ESTUDOS_V1501, Date.parse('2026-12-14T15:05:00Z')), true, 'cron próprio, se houver vaga');
  assert.equal(R.devidoV1501('* * * * *', Date.parse('2026-12-14T15:05:00Z'), { ESTUDOS_CRON_PROPRIO_V1501: '1' }), false, 'não roda duas vezes');
  assert.equal(R.devidoV1501('* * * * *', Date.parse('2026-12-14T15:05:00Z'), { ESTUDOS_ALERTAS_V1501: '0' }), false, 'desligável');
  const prod = ler('cloudflare/diario-radar/producao-v892.mjs');
  assert.match(prod, /import \{devidoV1501,rodadaEstudosV1501,rotaRodadaEstudosV1501,ROTA_ESTUDOS_V1501\} from '\.\/estudos-alertas-v1501\.mjs';/);
  assert.match(prod, /if\(devidoV1501\(controller\.cron,ms,env\)\)/);
  assert.match(prod, /return RadarScheduledOriginalV1501\(controller,env,ctx\);/, 'o cron de 1 min continua rodando a agenda');
});

function cenario(alertas, estado = { v: 1, alertas: {} }) {
  const gravados = [], enviados = [];
  const docs = [{ uid: UID, alertas, inscricao: SUB, estado }];
  const sync = {
    async estudosAlertas() { return JSON.parse(JSON.stringify(docs)); },
    async estudosAlertasEstado(uid, e) { gravados.push(e); docs[0].estado = JSON.parse(JSON.stringify(e)); return true; },
  };
  let cot = { profit: new Map(), publico: new Map() };
  let falha = null;
  const deps = {
    sync,
    cotacoes: async (_docs, agora) => { for (const q of cot.publico.values()) if (q.at === 'agora') q.at = new Date(agora).toISOString(); return cot; },
    enviar: async (sub, payload) => { if (falha) { const e = new Error('push'); e.statusCode = falha; throw e; } enviados.push({ sub, msg: JSON.parse(payload) }); },
  };
  return {
    docs, gravados, enviados, deps,
    preco(px, at, fonte = 'TradingView', tk = 'PETR4') { cot = { profit: new Map(), publico: new Map([[tk, { px, at: at === undefined ? 'agora' : at, fonte }]]) }; },
    profit(px, at, tk = 'PETR4') { cot.profit = new Map([[UID, new Map([[tk, { px, at, fonte: 'Profit' }]])]]); },
    falhar(st) { falha = st; },
  };
}
const ALERTA = { chave: 'es1.av1.f61_8', tk: 'PETR4', nivel: 38, modo: 'acima', rotulo: 'Fibonacci 61,8%', estudo: 'es1' };

test('v1501: cruza o nível uma vez, avisa uma vez; não repete enquanto o preço fica na região', async () => {
  const { rodadaEstudosV1501 } = await radar();
  const c = cenario([ALERTA]);
  c.preco(37.5);
  let r = await rodadaEstudosV1501({}, SEG, c.deps);
  assert.equal(r.disparos, 0, 'a primeira leitura nunca dispara');
  assert.equal(c.docs[0].estado.alertas[ALERTA.chave].lado, 'abaixo');
  c.preco(38.4);
  r = await rodadaEstudosV1501({}, SEG + 5 * 60e3, c.deps);
  assert.equal(r.disparos, 1); assert.equal(r.enviados, 1);
  const m = c.enviados[0].msg;
  assert.equal(m.title, 'Meus Estudos · PETR4');
  assert.equal(m.tag, 'me-' + ALERTA.chave, 'mesma marca do aviso com o app aberto: um substitui o outro');
  assert.match(m.body, /cruzou para cima/);
  assert.equal(m.data.me.chave, ALERTA.chave); assert.equal(m.data.me.estudo, 'es1');
  assert.match(m.data.me.ocorrencia, /^es1\.av1\.f61_8@\d+$/);
  assert.doesNotMatch(JSON.stringify(m), /\bR\b/);
  const escritas = c.gravados.length;
  c.preco(38.1);
  r = await rodadaEstudosV1501({}, SEG + 10 * 60e3, c.deps);
  c.preco(37.95); r = await rodadaEstudosV1501({}, SEG + 15 * 60e3, c.deps);
  c.preco(38.15); r = await rodadaEstudosV1501({}, SEG + 20 * 60e3, c.deps);
  assert.equal(c.enviados.length, 1, 'oscilando perto do nível não repete');
  assert.ok(c.gravados.length - escritas <= 3, 'grava o estado só quando muda');
  c.preco(37.5); await rodadaEstudosV1501({}, SEG + 25 * 60e3, c.deps); // afastou 0,5%: rearma
  c.preco(38.3); await rodadaEstudosV1501({}, SEG + 30 * 60e3, c.deps);
  assert.equal(c.enviados.length, 2, 'depois de rearmar, avisa de novo');
});

test('v1501: cotação sem horário, antiga ou fora do pregão não muda nada nem avisa', async () => {
  const { rodadaEstudosV1501 } = await radar();
  const c = cenario([ALERTA], { v: 1, alertas: { [ALERTA.chave]: { lado: 'abaixo', armado: true, nivel: 38, modo: 'acima' } } });
  c.preco(39, null); await rodadaEstudosV1501({}, SEG, c.deps);
  c.preco(39, new Date(SEG - 30 * 60e3).toISOString()); await rodadaEstudosV1501({}, SEG, c.deps);
  const sabado = Date.parse('2026-12-12T15:00:00Z');
  c.preco(39, new Date(sabado).toISOString()); const r = await rodadaEstudosV1501({}, sabado, c.deps);
  assert.equal(r.foraDoPregao, true);
  assert.equal(c.enviados.length, 0); assert.equal(c.gravados.length, 0);
  c.preco(39); await rodadaEstudosV1501({}, SEG, c.deps);
  assert.equal(c.enviados.length, 1, 'com cotação válida no pregão avisa');
});

test('v1501: Profit primeiro; sem Profit válido usa a rota pública (TradingView/Yahoo); brapi sem horário fica de fora', async () => {
  const R = await radar();
  const at = new Date(SEG - 60e3).toISOString();
  const cot = { profit: new Map([[UID, new Map([['PETR4', { px: 40, at, fonte: 'Profit' }]])]]), publico: new Map([['PETR4', { px: 30, at, fonte: 'TradingView' }]]) };
  assert.equal(R.escolherCotacaoV1501(UID, 'PETR4', cot, SEG).fonte, 'Profit');
  cot.profit.get(UID).set('PETR4', { px: 40, at: null, fonte: 'Profit' });
  assert.equal(R.escolherCotacaoV1501(UID, 'PETR4', cot, SEG).fonte, 'TradingView', 'Profit sem horário cai para a pública');
  assert.equal(R.escolherCotacaoV1501(UID2, 'PETR4', cot, SEG).fonte, 'TradingView', 'Profit é por conta');
  // Cotações reais da rodada: Profit pela ligação interna; só o que falta vai à rota pública.
  const pedidos = [];
  const env = {
    SCREENERS_INTERNO: { async cotacoesProfit(uids) { pedidos.push(['profit', uids]); return [{ user_id: UID, ticker: 'WINZ26', ult: 160000, updated_at: at }]; } },
    NOTICIAS: { async fetch(u) { pedidos.push(['publica', u]); return Response.json({ itens: { 'BR:PETR4': { px: 31, at, fonte: 'Yahoo' }, 'US:AAPL': { px: 200, at, fonte: 'Finnhub' } } }); } },
  };
  const docs = [{ uid: UID, alertas: [{ ...ALERTA, tk: 'WINZ26' }, ALERTA, { ...ALERTA, chave: 'x.y.z', tk: 'AAPL' }] }];
  const c2 = await R.cotacoesV1501(env, docs, SEG);
  assert.deepEqual(pedidos[0], ['profit', [UID]]);
  assert.match(pedidos[1][1], /^https:\/\/diario-trader\.interno\/v1\/cotacoes-ativos\?br=PETR4&us=AAPL$/, 'mini-índice veio do Profit: não pede de novo');
  assert.equal(R.escolherCotacaoV1501(UID, 'WINZ26', c2, SEG).fonte, 'Profit');
  assert.equal(R.escolherCotacaoV1501(UID, 'PETR4', c2, SEG).fonte, 'Yahoo');
  const src = ler('cloudflare/diario-radar/estudos-alertas-v1501.mjs');
  assert.doesNotMatch(src, /'[^'\n]*\/v1\/precos|brapi\.dev|supabase\.co|\/rest\/v1|\.rpc\(/i, 'sem brapi (não traz horário) e nada de Supabase');
});

test('v1501: aviso dado com o app aberto consome a ocorrência; o servidor não repete', async () => {
  const { rodadaEstudosV1501 } = await radar();
  const S = await syncMod();
  const kv = new KV();
  const out = (b, s) => Response.json(b, { status: s });
  const env = { FILES_KV: kv };
  const req = (m, p, b) => new Request('https://x' + p, { method: m, body: b ? JSON.stringify(b) : undefined });
  let r = await S.rotaEstudosAlertasV1501(req('PUT', '/v1/estudos/alertas', { alertas: [ALERTA], inscricao: SUB }), env, UID, new URL('https://x/v1/estudos/alertas'), '', out);
  assert.equal(r.status, 200);
  // O cron lê pela ligação interna.
  const sync = { estudosAlertas: (l) => S.lerTodosEstudosAlertasV1501(kv, l), estudosAlertasEstado: (u, e) => S.gravarEstadoEstudosV1501(kv, u, e) };
  const enviados = [];
  let cot = { profit: new Map(), publico: new Map([['PETR4', { px: 37.5, at: new Date(SEG).toISOString(), fonte: 'TradingView' }]]) };
  const deps = { sync, cotacoes: async () => cot, enviar: async (s, p) => enviados.push(JSON.parse(p)) };
  await rodadaEstudosV1501({}, SEG, deps);
  // App aberto avisa primeiro (cruzou a 38,2) e manda o disparo (o servidor não aceita horário no futuro).
  const EM = Date.now();
  r = await S.rotaEstudosAlertasV1501(req('POST', '/v1/estudos/alertas/disparo', { chave: ALERTA.chave, em: EM, px: 38.2, fonte: 'Profit' }), env, UID, new URL('https://x/v1/estudos/alertas/disparo'), '', out);
  assert.equal(r.status, 200);
  cot = { profit: new Map(), publico: new Map([['PETR4', { px: 38.3, at: new Date(SEG + 5 * 60e3).toISOString(), fonte: 'TradingView' }]]) };
  await rodadaEstudosV1501({}, SEG + 5 * 60e3, deps);
  assert.equal(enviados.length, 0, 'mesma ocorrência não é avisada duas vezes');
  // Repetir o mesmo disparo não gasta escrita.
  const antes = kv.escritas;
  await S.rotaEstudosAlertasV1501(req('POST', '/v1/estudos/alertas/disparo', { chave: ALERTA.chave, em: EM, px: 38.2 }), env, UID, new URL('https://x/v1/estudos/alertas/disparo'), '', out);
  assert.equal(kv.escritas, antes);
  // O app lê o estado e só aplica o que veio do servidor (origem nuvem), nunca o próprio.
  const g = await (await S.rotaEstudosAlertasV1501(req('GET', '/v1/estudos/alertas'), env, UID, new URL('https://x/v1/estudos/alertas'), '', out)).json();
  assert.equal(g.estado.alertas[ALERTA.chave].ultimo.origem, 'app');
  assert.equal(g.temInscricao, true); assert.equal(JSON.stringify(g).includes(SUB.endpoint), false, 'a inscrição não volta para o app');
});

test('v1501: inscrição vencida (410) para de mandar; falha passageira tenta de novo na próxima rodada', async () => {
  const { rodadaEstudosV1501 } = await radar();
  const c = cenario([ALERTA], { v: 1, alertas: { [ALERTA.chave]: { lado: 'abaixo', armado: true, nivel: 38, modo: 'acima' } } });
  c.preco(38.5); c.falhar(500);
  let r = await rodadaEstudosV1501({}, SEG, c.deps);
  assert.equal(r.falhas, 1);
  assert.equal(c.docs[0].estado.alertas[ALERTA.chave].lado, 'abaixo', 'estado voltou para tentar de novo');
  c.falhar(null);
  r = await rodadaEstudosV1501({}, SEG + 5 * 60e3, c.deps);
  assert.equal(r.enviados, 1);
  const c2 = cenario([ALERTA], { v: 1, alertas: { [ALERTA.chave]: { lado: 'abaixo', armado: true, nivel: 38, modo: 'acima' } } });
  c2.preco(38.5); c2.falhar(410);
  r = await rodadaEstudosV1501({}, SEG, c2.deps);
  assert.equal(r.vencidas, 1);
  assert.ok(c2.docs[0].estado.inscricaoVencida);
  r = await rodadaEstudosV1501({}, SEG + 5 * 60e3, c2.deps);
  assert.equal(r.contas, 0, 'conta com inscrição vencida fica fora até o app mandar outra');
  // Nível mudou no app: recomeça sem disparo herdado.
  const c3 = cenario([{ ...ALERTA, nivel: 39 }], { v: 1, alertas: { [ALERTA.chave]: { lado: 'abaixo', armado: true, nivel: 38, modo: 'acima' } } });
  c3.preco(39.5); r = await rodadaEstudosV1501({}, SEG, c3.deps);
  assert.equal(r.disparos, 0);
});

test('v1501: diario-sync guarda só o necessário, por conta, e valida tudo', async () => {
  const S = await syncMod();
  assert.equal(S.limparAlertasV1501([{ ...ALERTA, extra: 'segredo', tk: 'petr4' }])[0].tk, 'PETR4');
  assert.equal('extra' in S.limparAlertasV1501([{ ...ALERTA, extra: 1 }])[0], false);
  assert.equal(S.limparAlertasV1501([{ ...ALERTA, modo: 'qualquer' }]), null);
  assert.equal(S.limparAlertasV1501([{ ...ALERTA, nivel: -1 }]), null);
  assert.equal(S.limparAlertasV1501([{ ...ALERTA, chave: '../x y' }]), null);
  assert.equal(S.limparAlertasV1501(Array.from({ length: 121 }, (_, i) => ({ ...ALERTA, chave: 'k' + i }))), null);
  assert.equal(S.limparInscricaoV1501({ endpoint: 'http://inseguro', keys: SUB.keys }), undefined);
  assert.deepEqual(S.limparInscricaoV1501({ ...SUB, expirationTime: null }), SUB);
  // Rotas pelo Worker completo: origem, login e exclusão da conta.
  const { default: worker } = await import('../cloudflare/diario-sync/index.mjs');
  const kv = new KV(), ORIGIN = 'https://meudiariotrade.github.io';
  const env = { DB: { prepare: () => ({ bind() { return this; }, async run() { return { meta: { changes: 0 } }; }, async first() { return null; }, async all() { return { results: [] }; } }) }, FILES_KV: kv, ALLOWED_ORIGIN: ORIGIN, SUPABASE_URL: 'https://projeto.supabase.co', SUPABASE_ANON_KEY: 'publicavel' };
  const original = global.fetch;
  global.fetch = async (_u, o) => Response.json({ id: String(o?.headers?.Authorization || o?.headers?.get?.('Authorization') || '').endsWith('a'.repeat(32)) ? UID : UID2 });
  try {
    const mk = (m, p, tok, b) => new Request('https://diario-sync.test' + p, { method: m, headers: { Origin: ORIGIN, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined });
    let r = await worker.fetch(mk('PUT', '/v1/estudos/alertas', 'a'.repeat(32), { alertas: [ALERTA], inscricao: SUB }), env);
    assert.equal(r.status, 200);
    assert.ok(kv.d.has('estudos-alertas:' + UID));
    r = await worker.fetch(mk('GET', '/v1/estudos/alertas', 'b'.repeat(32)), env);
    assert.equal((await r.json()).alertas, 0, 'outra conta não vê a lista');
    r = await worker.fetch(new Request('https://diario-sync.test/v1/estudos/alertas', { method: 'GET' }), env);
    assert.equal(r.status, 401);
    r = await worker.fetch(mk('PUT', '/v1/estudos/alertas', 'a'.repeat(32), { alertas: [], inscricao: null }), env);
    assert.equal(kv.d.has('estudos-alertas:' + UID), false, 'sem alertas e sem inscrição: apaga');
  } finally { global.fetch = original; }
  const idx = ler('cloudflare/diario-sync/index.mjs');
  assert.match(idx, /chaveListaV1501\(uid\)/, 'excluir a conta apaga a lista');
  const w1245 = ler('cloudflare/diario-sync/worker-v1245.mjs');
  assert.match(w1245, /async estudosAlertas\(limite\)/);
  assert.match(w1245, /async estudosAlertasEstado\(uid,estado\)/);
  assert.doesNotMatch(ler('cloudflare/diario-sync/estudos-alertas-v1501.mjs'), /supabase\.co|\/rest\/v1|\.rpc\(/i);
});

test('v1501: o app manda só ativo, nível, tipo e id do estudo; aplica aviso da nuvem uma vez', () => {
  const av = ME.avaliacaoVazia(1);
  av.fibo.niveis.find((n) => n.id === 'f61_8').preco = 38;
  av.fibo.niveis.find((n) => n.id === 'f61_8').alerta = { on: true, modo: 'acima' };
  av.fibo.niveis.find((n) => n.id === 'f50').preco = 37; // alerta desligado: não vai
  av.leitura.livre = 'minha leitura privada';
  const e = { id: 'es1', tk: 'petr4', status: 'ativo', avaliacoes: [av] };
  const arq = { id: 'es2', tk: 'VALE3', status: 'arquivado', avaliacoes: [ME.avaliacaoVazia(1)] };
  const lista = ME.listaAlertasNuvem([e, arq]);
  assert.equal(lista.length, 1);
  assert.deepEqual(Object.keys(lista[0]).sort(), ['chave', 'estudo', 'modo', 'nivel', 'rotulo', 'tk']);
  assert.equal(lista[0].chave, 'es1.' + av.id + '.f61_8');
  assert.equal(lista[0].tk, 'PETR4');
  assert.doesNotMatch(JSON.stringify(lista), /privada/);
  const ultimo = { em: SEG, px: 38.4, fonte: 'TradingView', origem: 'nuvem', ocorrencia: lista[0].chave + '@' + SEG };
  let ds = ME.disparosDaNuvem([e], { alertas: { [lista[0].chave]: { ultimo } } });
  assert.equal(ds.length, 1);
  ds[0].a.ref.alerta.ultimo = { em: SEG, px: 38.4 }; // já registrado neste aparelho
  ds = ME.disparosDaNuvem([e], { alertas: { [lista[0].chave]: { ultimo } } });
  assert.equal(ds.length, 0, 'não registra duas vezes');
  assert.equal(ME.disparosDaNuvem([e], { alertas: { [lista[0].chave]: { ultimo: { ...ultimo, em: SEG + 1, origem: 'app' } } } }).length, 0, 'o próprio aviso do app não volta');
  const src = ler('src/analysis/meus-estudos.js');
  assert.match(src, /tag: 'me-' \+ chaveAlerta\(e, av, a\), renotify: true/, 'marca do aviso local = marca do push');
  assert.match(src, /avisarDisparoNuvem\(chaveAlerta\(e, av, a\), agora, q\)/);
  assert.match(src, /await sincronizarAlertas\(agora\)/, 'aplica a nuvem antes de conferir com o app aberto');
});

test('v1501: cópia do print vai para a nuvem privada e volta quando some do aparelho', async () => {
  const nuvem = new Map();
  const put = async (bucket, key, blob, token) => { assert.equal(bucket, 'fotos'); assert.equal(token, 't'.repeat(40)); nuvem.set(key, blob); return { ok: true }; };
  const get = async (bucket, key) => { const b = nuvem.get(key); if (!b) { const e = new Error('nao_encontrado'); e.status = 404; throw e; } return b; };
  const bytes = Buffer.from(Array.from({ length: 3000 }, (_, i) => (i * 37) % 256));
  const imagem = 'data:image/jpeg;base64,' + bytes.toString('base64');
  const meta = { id: 'img1', em: '2026-12-14T15:00:00.000Z', legenda: 'topo', h: ME.hashImagem(imagem) };
  assert.equal(ME.temCopiaNuvem(meta), false, 'Só no aparelho');
  const marca = await ME.copiarPrintNuvem({ id: 'img1', imagem }, meta, 'es1', { put, token: 't'.repeat(40), agora: SEG });
  assert.equal(marca.key, 'meus-estudos/es1/img1-' + meta.h + '.jpg');
  assert.equal(nuvem.get(marca.key).type, 'image/jpeg');
  meta.nuvem = marca;
  assert.equal(ME.temCopiaNuvem(meta), true, 'Cópia na nuvem');
  const rec = await ME.restaurarPrintNuvem('es1', { id: 'av1' }, meta, { get, token: 't'.repeat(40), owner: UID, mini: async () => 'data:image/jpeg;base64,AA==' });
  assert.equal(rec.imagem, imagem, 'volta igual, byte a byte');
  assert.equal(rec.id, 'img1'); assert.equal(rec.estudo, 'es1'); assert.equal(rec.av, 'av1'); assert.equal(rec.owner, UID);
  // Print trocado: a cópia antiga não vale para a versão nova.
  assert.equal(ME.temCopiaNuvem({ ...meta, h: 'outro' }), false);
  // Cópia que não confere não é aceita.
  nuvem.set(marca.key, ME.dataUrlParaBlob('data:image/jpeg;base64,' + Buffer.from('outra').toString('base64')));
  await assert.rejects(ME.restaurarPrintNuvem('es1', { id: 'av1' }, meta, { get, token: 'x', owner: UID }), /não confere/);
  assert.equal(ME.chavePrintNuvem('es/../1', { id: 'a b', h: 'c' }), 'meus-estudos/es1/ab-c.jpg', 'caminho sem ../ nem espaços');
  const src = ler('src/analysis/meus-estudos.js');
  assert.match(src, /Cópia na nuvem/); assert.match(src, /Só no aparelho/);
  assert.match(src, /lerPrintOuNuvem\(x\)/, 'miniatura restaura da nuvem');
  assert.match(src, /enviarPrintsNuvem\(\)\.catch/, 'salvar o print já manda a cópia');
});

test('v1501: o service worker repassa o aviso ao app aberto e o toque abre o estudo', () => {
  for (const f of ['src/service-worker.js', 'sw.js']) {
    const sw = ler(f);
    assert.match(sw, /c\.postMessage\(\{meDisparo:d\.data\.me\}\)/, f);
    assert.match(sw, /me\?\{meAbrir:me\}:\{go:g\.go\|\|["']mercado["'],r:g\.r\|\|["']["']\}/, f);
    assert.match(sw, /\.\/\?me=/, f);
  }
  assert.match(ler('src/service-worker.js'), /await pushDiagSalvar\('ultimo',d\.tag\|\|''\)/);
  assert.ok(+(/const C="diario-v(\d+)-confiabilidade"/.exec(ler('sw.js')) || [])[1] >= 1501, "versão da v1501 ou mais nova");
});
