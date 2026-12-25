'use strict';
/* v1728 — avisos que tinham parado: rodam no ciclo leve de 5 min, sem consulta nova ao Supabase; fechamento e semana sem a cópia velha do diário. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { stripTypeScriptTypes } = require('node:module');
const { withApp } = require('./helpers/app.cjs');
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), U = '11111111-1111-4111-8111-111111111111', NOT = 'supabase/functions/notificar/';
const url = (js) => 'data:text/javascript;base64,' + Buffer.from(js).toString('base64');
const px = url(stripTypeScriptTypes(ler(NOT + 'alertas-preco.ts'))), viv = url(stripTypeScriptTypes(ler(NOT + 'avisos-vivos.ts')).replace("'./alertas-preco.ts'", JSON.stringify(px)));
let mod; const M = () => (mod ??= (async () => {
  const js = stripTypeScriptTypes(ler(NOT + 'index.ts')).replace("'./avisos-vivos.ts'", JSON.stringify(viv)).replace("'./alertas-preco.ts'", JSON.stringify(px)).replace("'./entrega.ts'", JSON.stringify(url(stripTypeScriptTypes(ler(NOT + 'entrega.ts'))))).replace("'./noticias-urgentes.ts'", JSON.stringify(url('export const dispararNoticias=()=>{},coletarNoticias=()=>{};')));
  globalThis.Deno = { env: { get: () => '' }, serve() {} };
  return { ...(await import(url(js + '\nexport { limpaPrefs, toMin };'))), ...(await import(viv)) };
})());
const DIA = '2026-12-28', base = Date.parse(DIA + 'T00:00:00-03:00');
async function roda(prefs, min, x = {}) {
  const m = await M(), out = [], lidos = { cot: 0, candles: [], diario: [], grade: 0, bal: 0 }, agoraMs = base + min * 6e4;
  const r = await m.avisosVivos({ subs: [{ id: 'a', user_id: U, prefs }], dia: x.dia || DIA, agora: min, semana: x.semana || 'Mon', pregao: x.pregao !== false, agoraMs, prefs: (s) => m.limpaPrefs(s.prefs),
    enviar: async (s, chave, title, body, go, rr) => { out.push({ chave, title, body, go, r: rr }); return true; },
    cotacoes: async () => { lidos.cot++; return (x.cot || []).map(([ticker, ult, ha]) => ({ user_id: U, ticker, ult, updated_at: new Date(agoraMs - (ha || 0) * 6e4).toISOString() })); },
    candles: async (a) => { lidos.candles.push(a); const v = x.pub?.[a]; return v ? { candles: [[agoraMs / 1000 - 300, v, v, v, v]] } : null; },
    diario: async (s) => { lidos.diario.push(s); return x.diario || null; }, grade: async () => { lidos.grade++; return x.grade || []; }, balancos: async () => { lidos.bal++; return x.bal || null; }, agenda: async () => x.agenda || null,
    f: { niveisTocados: m.niveisTocados, olhoAcionou: m.olhoAcionou, opcAvisos: m.opcAvisos, avisosGrade: m.avisosGrade, avalia: m.avalia, fracPregao: m.fracPregao, avaliaRegra: m.avaliaRegra, horaEn: m.horaEn, textoBalancos: m.textoBalancos, segunda: m.segunda, primeiroUtilMes: m.primeiroUtilMes, NOME_SET: m.NOME_SET, toMin: m.toMin } });
  return { out, lidos, r, chaves: out.map((o) => o.chave) };
}
const ab = { abertos: [{ id: 't1', a: 'PETR4', sd: 'C', st: 40, al: [44] }] };
test('stop e alvo: Profit primeiro, cotação pública sem ele, WIN só com o Profit, nada fora do pregão', async () => {
  let r = await roda(ab, 660, { cot: [['PETR4', 39.9]], pub: { PETR4: 50 } }); assert.deepEqual(r.chaves, ['tr|t1|stop|40']); assert.match(r.out[0].body, /39,9 \(Profit\)/); assert.equal(r.lidos.candles.length, 0);
  r = await roda(ab, 660, { cot: [['PETR4', 39, 30]], pub: { PETR4: 44.2 } }); assert.deepEqual(r.chaves.filter((c) => c.startsWith('tr')), ['tr|t1|a1|44'], 'cotação do Profit com 30 min não vale'); assert.match(r.out[0].body, /pode ter atraso/);
  assert.equal((await roda({ abertos: [{ id: 'w', a: 'WINFUT', sd: 'C', st: 170000, al: [] }] }, 660, { pub: { WINFUT: 1 } })).out.length, 0);
  assert.equal((await roda(ab, 660, { pub: { PETR4: 39 }, pregao: false })).out.length, 0); assert.equal((await roda({ ...ab, on: { tr: false } }, 660, { pub: { PETR4: 39 } })).out.length, 0);
});
test('trades de olho e opções', async () => {
  const r = await roda({ olho: [{ id: 'o', a: 'VALE3', sd: 'C', e: 60, st: 55, gl: 59, glt: 'pivô' }], opc: [{ id: 'x', a: 'PETRA400', sub: 'PETR4', t: 'C', k: 40, v: '2026-12-30', ven: true }] }, 605, { pub: { VALE3: 60.5, PETR4: 41 } });
  assert.deepEqual(r.chaves.sort(), ['ol|o|ent|60|' + DIA, 'ol|o|gat|59|' + DIA, 'opc|x|2026-12-30|' + DIA].sort()); assert.match(r.out.find((o) => o.chave.startsWith('opc')).body, /dentro do dinheiro/);
  assert.ok((await roda({ opc: [{ id: 'x', a: 'PETRA400', sub: 'PETR4', t: 'C', k: 40, v: '2026-12-30', ven: true }] }, 700, { pub: { PETR4: 41 } })).chaves.includes('opcx|x|2026-12-30|' + DIA));
});
test('ponte parada: só se estava enviando; não em dia de turno nem com o botão desligado', async () => {
  const c = { cot: [['WINFUT', 1, 20]] }; let r = await roda({}, 700, c); assert.equal(r.out.length, 1); assert.match(r.out[0].title, /Ponte do Profit parada/); assert.match(r.out[0].body, /20 minutos/);
  assert.equal((await roda({}, 700, { cot: [['WINFUT', 1, 3]] })).out.length, 0); assert.equal((await roda({}, 700)).out.length, 0, 'PC desligado o dia todo não avisa');
  assert.equal((await roda({ turno: { on: 1, dias: { [DIA]: '8' } } }, 700, c)).out.length, 0); assert.equal((await roda({ on: { pt: false } }, 700, c)).out.length, 0);
  const a = await roda({}, 700, { cot: [['WINFUT', 1, 20]] }), b = await roda({}, 705, { cot: [['WINFUT', 1, 25]] }); assert.equal(a.chaves[0], b.chaves[0], 'a mesma parada tem a mesma chave');
});
test('resumo do dia, relatórios, balanços e inglês nos horários certos', async () => {
  assert.deepEqual((await roda({}, 1085)).chaves, ['coach|' + DIA]); assert.equal((await roda({}, 1096)).out.length, 0);
  const sem = { semres: { id: DIA, titulo: '📋 Semana: R$ 100', corpo: 'x' } }; assert.equal((await roda(sem, 1140, { semana: 'Fri', dia: '2027-01-01', pregao: false })).out[0].title, '📋 Semana: R$ 100');
  assert.deepEqual((await roda({}, 1145, { dia: '2027-01-04' })).chaves, ['relmes|2027-01-04']);
  const bal = { hoje: DIA, ontem: [], hoje_lista: [{ tk: 'CBAV3', hora: '', quando: 'depois', d: DIA }] }; assert.match((await roda({}, 420, { bal })).out[0].body, /CBAV3 \(após o fechamento\)/); assert.equal((await roda({}, 420, { bal: { ...bal, hoje: '2026-12-27' } })).out.length, 0);
  assert.deepEqual((await roda({ en: { on: 1, h: '20:31', seq: 3 } }, 1235)).chaves, ['en|' + DIA], 'horário fora do múltiplo de 5');
});
test('alerta combinado e scanner com velas públicas; sem a notação R', async () => {
  const n = 80, ts = [], q = { open: [], high: [], low: [], close: [], volume: [] }; for (let i = 0; i < n; i++) { ts.push((base + 13 * 36e5) / 1000 - (n - 1 - i) * 86400); const c = 30 + (i === n - 1 ? 5 : Math.sin(i / 3)); q.open.push(c); q.high.push(c + 0.5); q.low.push(c - 0.5); q.close.push(c); q.volume.push(1e6); }
  const diario = { chart: { result: [{ timestamp: ts, indicators: { quote: [q] } }] } }, alc = [{ id: 'c1', tk: 'PETR4', nome: 'força', c: [{ t: 'mm', n: 20, dir: 'acima' }, { t: 'var', op: '>', v: 1 }] }];
  const r = await roda({ alc }, 660, { diario, pub: { PETR4: 35 } }); assert.deepEqual(r.chaves, ['alc|c1|' + DIA]); assert.deepEqual(r.lidos.diario, ['PETR4.SA']); assert.equal((await roda({ alc }, 665, { diario, pub: { PETR4: 35 } })).lidos.diario.length, 0, 'só a cada 15 min');
  const s = await roda({ scan: { on: 1, at: ['PETR4'], regra: { set: 'romp', lado: 'c', stop: 'atr', k: 1.5, alvo: 2, max: 20 } } }, 1120, { diario }); assert.equal(s.chaves[0], 'scan|' + DIA); assert.doesNotMatch(s.out[0].body, /\dR\b/);
  const e = await roda({ alc: [{ id: 'e', tk: 'PETR4', c: [{ t: 'eco' }] }] }, 660, { diario, pub: { PETR4: 35 }, agenda: { eventos: [{ p: 'US', t: 'CPI', imp: 1, em: new Date(base + 640 * 6e4).toISOString() }] } }); assert.match(e.out[0].body, /CPI/);
});
test('economia: cada fonte é lida uma vez e há teto de ativos', async () => {
  const olho = Array.from({ length: 20 }, (_, i) => ({ id: 'o' + i, a: 'AAA' + String.fromCharCode(65 + i) + '3', sd: 'C', e: 10, st: 5 })), r = await roda({ olho, ...ab }, 662, {});
  assert.equal(r.lidos.cot, 1); assert.ok(r.lidos.candles.length <= 12); assert.equal(new Set(r.lidos.candles).size, r.lidos.candles.length); assert.equal((await roda({}, 600)).lidos.bal, 0);
  const src = ler(NOT + 'avisos-vivos.ts').replace(/\/\/.*$/gm, ''); assert.doesNotMatch(src, /supabase|\bfetch\(|setInterval|setTimeout/i);
});
test('rodada de 5 em 5 min não pula horário; turno e Copom de 2027 no texto', async () => {
  const m = await M(), i = ler(NOT + 'index.ts'), leve = i.slice(i.indexOf('async function tickLeve()'), i.indexOf('// ---------- servidor ----------'));
  for (let h = 480; h < 500; h++) assert.ok([...Array(300).keys()].some((k) => m.naHora(k * 5, h)), String(h)); assert.doesNotMatch(leve, /< 3\)/); assert.match(leve, /Hoje é dia de turno/); assert.match(leve, /Math\.max\(5, p\.lead\)/);
  for (let ini = 600; ini < 615; ini++) { const t = { dia: DIA, desde: `10:${String(ini - 600).padStart(2, '0')}`, mot: [], viol: 0 }, ns = new Set(); for (let a = 600; a < 720; a += 5) for (const x of m.travaAvisos(t, DIA, a)) ns.add(x.chave); assert.ok(ns.size >= 7, 'lembrete de 15 em 15 a partir de ' + t.desde); }
  const { COPOM } = await import('../cloudflare/diario-noticias/juros.mjs'); assert.deepEqual(m.COPOM_DECISAO, COPOM.map((x) => x[1])); assert.match(ler('src/domains/layers/01-navegacao-e-fluxos.js'), /"2027-08-04", "2027-09-22"/);
});
test('fechar o dia e semana: usam o que o app mandou, não a cópia parada do diário', async () => {
  const src = ler('supabase/functions/rotina-cron/index.ts'), a = src.indexOf('export function pendentesFechamento'), f = (await import(url(stripTypeScriptTypes(src.slice(a, src.indexOf('async function fechamento(', a)))))).pendentesFechamento, s = (l, id = U) => ({ user_id: id, lemb: { dia: DIA, us: { n: 0 }, ...l } });
  assert.deepEqual(f([s({ br: { n: 2 }, fech: false })], DIA), [{ user_id: U, trades: 2 }]); assert.deepEqual(f([s({ br: { n: 2 }, fech: true })], DIA), []); assert.deepEqual(f([s({ br: { n: 2 }, fech: false }), s({ br: { n: 2 }, fech: true })], DIA), []); assert.deepEqual(f([s({ br: { n: 0 } })], DIA), []); assert.deepEqual(f([s({ br: { n: 2, deb: true } })], DIA), [], 'app antigo, sem o campo fech'); assert.deepEqual(f([s({ br: { n: 2 }, fech: false })], '2026-12-29'), []);
  assert.doesNotMatch(src, /rpc\/rotina_fechamento_pendentes/); const em = ler('supabase/functions/email-semana/index.ts'), job = em.slice(em.indexOf("b.acao === 'rotina_semanal'"), em.indexOf('if(!KEY)return')); assert.doesNotMatch(job, /db\(['`]diario\?/); assert.match(job, /semres/); assert.match(em, /b\.semana\?\.trades/);
});
test('avisos de ações, fluxo e diretores: leem a ponte nova, o cache público e a lista do app', async () => {
  const { atenderProfitV1245 } = await import('../cloudflare/diario-radar/profit-cloudflare-v1245.mjs'), { fluxoAcoesV1728 } = await import('../cloudflare/diario-sync/interno-v1245.mjs');
  let b; const db = { prepare: () => ({ bind: (...x) => { b = x; return { all: async () => ({ results: [{ owner: U, payload: JSON.stringify({ ativo: 'PETR4', dia: DIA, est_compra: 5e7, est_venda: 1e7 }) }, { owner: U, payload: JSON.stringify({ ativo: 'VALE3', dia: '2026-12-27' }) }] }) }; } }) };
  const L = await fluxoAcoesV1728(db, [U, 'x'], DIA); assert.equal(L.length, 1); assert.deepEqual(b, ['fluxo_acoes', U, DIA + 'T03:00:00.000Z']);
  const r = await atenderProfitV1245('https://vdzwydizostutukppcsj.supabase.co/rest/v1/fluxo_acoes?select=user_id,ativo,est_compra&dia=eq.' + DIA + '&user_id=in.(' + U + ')', {}, { sync: { fluxoAcoes: async (u, d) => { assert.deepEqual([u, d], [[U], DIA]); return L; } } }); assert.deepEqual(await r.json(), [{ user_id: U, ativo: 'PETR4', est_compra: 5e7 }]);
  const mov = ler('supabase/functions/movimentos/index.ts'); assert.match(mov, /"modo":"fluxo"/); assert.match(mov, /prefs\?\.ats/); const ins = ler('supabase/functions/insiders/index.ts'); assert.doesNotMatch(ins, /diario\?select/); assert.match(ins, /foi >= 3/); assert.doesNotMatch(ler('cloudflare/diario-radar/agenda-v932.mjs'), /semAviso/);
  assert.deepEqual((await M()).limpaPrefs({ ats: ['petr4', 'PETR4', '<x>'] }).ats, ['PETR4']);
});
test('fluxo estrangeiro: dia repetido na fonte conta uma vez só', async () => {
  const { parseFluxo, resumoFluxo } = await import('../cloudflare/diario-noticias/macro-gerado.mjs'), tr = (d, v) => `<tr><td>${d}</td>${[v, 1, 1, 1, 1].map((x) => `<td>${x},00 mi</td>`).join('')}</tr>`;
  const r = resumoFluxo(parseFluxo('<table>' + tr('21/12/2026', -400) + tr('21/12/2026', -400) + tr('18/12/2026', 2500) + '</table>')); assert.equal(r.linhas.length, 2); assert.equal(r.mes, 2100); assert.equal(r.dias_seguidos, 1); assert.equal(r.dias_no_mes, 2);
});
test('tela de alertas: sem botão morto, com a ponte; o app manda os trades da semana e o fechamento', { timeout: 60000 }, () => withApp(async (browser, base2) => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } }); await p.goto(base2 + '/?demo=1'); await p.locator('#splash').waitFor({ state: 'hidden' });
  const k = await p.evaluate(() => { const d = document.createElement('div'); d.innerHTML = alHtml(); return { on: [...d.querySelectorAll('[data-al^="on."]')].map((x) => x.dataset.al.slice(3)), txt: d.textContent, l: npComTurno().lemb }; });
  for (const x of ['br', 'giro', 'jr', 'pl', 'kw', 'ewz']) assert.ok(!k.on.includes(x), x); for (const x of ['pt', 'tr', 'ol', 'opc', 'coach', 'rel', 'bal']) assert.ok(k.on.includes(x), x); assert.match(k.txt, /Telegram/); assert.equal(typeof k.l.fech, 'boolean'); await p.close();
}));
