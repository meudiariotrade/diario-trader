'use strict';
// v1846: análise salva da Áurea, PDF e conferência de alvo e stop depois, no app e no aviso do celular.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { stripTypeScriptTypes } = require('node:module'), { withApp } = require('./helpers/app.cjs');
const A = require('../src/shared/acompanha-analise-v1846.js'), SV = require('../src/shared/analises-salvas-v1846.js'), T = require('../src/shared/leitura-tecnica-v1845.js'), V = require('../cloudflare/diario-screeners/prova/velas.json').ativos;
const dia = (i) => Date.parse('2027-01-04T13:00:00Z') / 1000 + i * 86400, D = (i) => new Date(dia(i) * 1000).toISOString().slice(0, 10);
/** candles [máx, mín, fech] a partir do dia 0, que é o da análise (fechou em 10) */
const rows = (...x) => [[10.1, 9.9, 10], ...x].map(([h, l, c], i) => [dia(i), c, h, l, c, 1]);
const alta = { dia: D(0), px: 10, lado: 'alta', g: 10.5, s: 9.5, al: [11.1, 11.5, 12.1], ok: 0, acionado: false }, ac = (a, ...x) => A.acompanhar({ ...alta, ...a }, rows(...x));
test('pivô de alta: cada desfecho na ordem em que o preço chegou', () => {
  assert.equal(ac({}).pregoes, 0); assert.equal(ac({}, [10.4, 9.8, 10.2]).estado, 'aguardando');
  const inv = ac({}, [10.4, 9.4, 9.6], [13, 9.6, 13]); assert.deepEqual([inv.estado, inv.evento, inv.final], ['invalidado', D(1), true]);
  const and = ac({}, [10.6, 10, 10.5], [10.9, 10.3, 10.8]); assert.deepEqual([and.estado, and.acionou, and.alvos.length], ['andamento', D(1), 0]);
  const a1 = ac({}, [10.6, 10, 10.5], [11.2, 10.4, 11]); assert.match(a1.titulo, /Chegou ao alvo 61,8%/); assert.equal(a1.alvos[0].d, D(2)); assert.equal(a1.final, false);
  const volta = ac({}, [10.6, 10, 10.5], [11.2, 10.4, 11], [11, 9.4, 9.5], [13, 9.5, 13]); assert.equal(volta.estado, 'stop'); assert.match(volta.titulo, /61,8% e depois bateu no stop/); assert.equal(volta.alvos.length, 1, 'depois do stop não conta mais');
  const fim = ac({}, [12.2, 10, 12]); assert.deepEqual([fim.estado, fim.alvos.length], ['concluido', 3]);
  const duv = ac({ acionado: true }, [11.2, 9.4, 10]); assert.deepEqual([duv.estado, duv.duvida, duv.alvos.length], ['stop', true, 0]); assert.match(duv.frase, /não dá para saber/);
  assert.equal(ac({ acionado: true, ok: 1 }, [11.2, 10, 11]).alvos.length, 0, 'alvo que já tinha sido batido não conta'); assert.match(ac({ acionado: true, ok: 1 }, [11.6, 10, 11]).titulo, /100%/);
});
test('baixa, desdobramento, sem pivô e dia que falta', () => {
  const b = A.acompanhar({ dia: D(0), px: 10, lado: 'baixa', g: 9.5, s: 10.5, al: [8.9, 8.5, 7.9], acionado: false }, rows([10, 9.4, 9.5], [9.5, 8.8, 9])); assert.match(b.titulo, /61,8%/); assert.ok(b.ret < 0);
  const s = A.acompanhar({ ...alta, px: 20, g: 21, s: 19, al: [22.2, 23, 24.2] }, rows([10.6, 10, 10.5], [11.2, 10.4, 11])); assert.match(s.titulo, /61,8%/); assert.match(s.frase, /desdobramento/); assert.equal(s.ret, 10);
  assert.equal(ac({ lado: null }, [11, 10, 11]).estado, 'sem_pivo'); assert.equal(A.acompanhar({ ...alta, dia: '2020-01-01' }, rows()), null); assert.equal(A.acompanhar(null, null), null);
  assert.equal(A.fezUmMes('2027-01-04', '2027-02-02', '2027-02-03'), true); assert.equal(A.fezUmMes('2027-01-04', '2027-02-03', '2027-02-04'), false);
});
test('guarda a leitura sem a pergunta e manda ao aviso só os níveis das abertas', () => {
  const l = T.ler('VALE3', V.VALE3, { agora: '2027-01-02T12:00:00Z' }), r = SV.montar({ l, j: null }, { titulo: 'x', resumo: 'Resumo.', explicacao: ['Um', 'Um'], pergunta: 'segredo' }, Date.parse('2027-01-02T12:00:00Z'));
  assert.deepEqual(r.al, l.pivo.alvos.map((a) => a.preco)); assert.deepEqual(r.txt.p, ['Resumo.', 'Um']); assert.doesNotMatch(JSON.stringify(r), /segredo/); assert.ok(JSON.stringify(r).length < 4000);
  const p = SV.paraAviso([r, { ...r, id: 'b', r: { final: true } }, { ...r, id: 'c', dia: '2026-01-02' }], '2027-01-10'); assert.equal(p.length, 1); assert.doesNotMatch(JSON.stringify(p), /Resumo/);
  assert.deepEqual(SV.interpretar('Como ficou a análise salva da vale3?'), { tk: 'VALE3' }); assert.deepEqual(SV.interpretar('minhas análises salvas'), { tk: null }); assert.deepEqual(SV.interpretar('a análise da PETR4 bateu o alvo?'), { tk: 'PETR4' }); for (const q of ['Analise VALE3', 'análise de VALE3: qual o alvo?', 'a empresa bateu a meta?']) assert.equal(SV.interpretar(q), null, q);
});
test('aviso do celular: no dia do evento, uma vez por dia depois do fechamento, e um mês depois', async () => {
  const ler = (f) => stripTypeScriptTypes(fs.readFileSync(path.join(__dirname, '../supabase/functions/notificar', f), 'utf8')), url = (js) => 'data:text/javascript;base64,' + Buffer.from(js).toString('base64');
  const M = await import(url(ler('avisos-vivos.ts').replace("'./alertas-preco.ts'", JSON.stringify(url(ler('alertas-preco.ts')))))), ana = M.limpaAna([{ id: 'anVALE3', a: 'VALE3', em: '2027-01-04', ...alta }, { id: 'x', a: '<b>' }]); assert.equal(ana.length, 1);
  const roda = async (cs, n, min = 1115, on = true) => { const out = [], R = rows(...cs), q = { open: R.map((x) => x[1]), high: R.map((x) => x[2]), low: R.map((x) => x[3]), close: R.map((x) => x[4]) }; await M.avisosVivos({ subs: [{ user_id: 'u' }], dia: D(n), agora: min, semana: 'Mon', pregao: true, prefs: () => ({ on: { ana: on }, ana, abertos: [], olho: [], opc: [], alc: [] }), enviar: async (s, k, t, b) => { out.push([k, t, b]); return true; }, cotacoes: async () => [], candles: async () => null, diario: async () => ({ chart: { result: [{ timestamp: R.map((x) => x[0]), indicators: { quote: [q] } }] } }), grade: async () => [], balancos: async () => null, agenda: async () => null, f: { toMin: () => 0, primeiroUtilMes: () => false } }); return out; };
  const a = [[10.6, 10, 10.5], [11.2, 10.4, 11]]; let o = await roda(a, 2); assert.equal(o.length, 1); assert.match(o[0][1], /VALE3: chegou ao alvo 61,8%/); assert.match(o[0][2], /salva na Áurea em 04\/01/);
  assert.match((await roda(a.slice(0, 1), 1))[0][1], /acionou o pivô/); assert.equal((await roda([...a, [11, 10.6, 10.9]], 3)).length, 0, 'sem novidade, sem aviso'); assert.equal((await roda(a, 2, 1000)).length, 0); assert.equal((await roda(a, 2, 1115, false)).length, 0);
  o = await roda(Array(30).fill([10.4, 9.8, 10.2]), 30); assert.match(o[0][1], /um mês da sua análise/); assert.match(fs.readFileSync(path.join(__dirname, '../cloudflare/diario-radar/funcoes-locais-v1062.mjs'), 'utf8'), /acompanha-analise-v1846/);
});
test('no app: salva pelo cartão, acompanha, baixa o PDF, sincroniza e exclui', { timeout: 120000 }, async () => withApp(async (b, base) => {
  for (const [w, h] of [[390, 844], [1440, 900]]) {
    const p = await b.newPage({ viewport: { width: w, height: h } }); p.on('dialog', (d) => d.accept()); await p.route('https://**', (r) => r.abort()); await p.goto(base + '/?demo=1'); await p.locator('#splash').waitFor({ state: 'hidden' }); await p.waitForFunction(() => window.DIARIO_PRONTO === true);
    await p.evaluate((R) => { window.__R = R; TRM.trCandles = async () => ({ candles: window.__R }); const x = aureaTecnicaV1845({ ticker: 'VALE3', _candles: R, _moeda: 'R$' }, []); document.querySelector('.wf-chat-launcher').click(); ECO.l.push({ id: 'x', q: 'Analise VALE3', em: new Date().toISOString(), r: { titulo: 'VALE3', resumo: 'Texto da IA.', leitura_tecnica_v1845: [x] }, tickers: ['VALE3'] }); ecoPaint(); }, V.VALE3);
    await p.locator('#wf-chat-panel [data-ana-salvar]').click(); assert.equal(await p.evaluate(() => S.ana.length), 1); await p.evaluate(() => ecoPaint()); assert.equal(await p.locator('#wf-chat-panel [data-ana-salvar]').count(), 0);
    await p.evaluate(() => { const u = window.__R.at(-1), a = S.ana[0]; window.__R = [...window.__R, [u[0] + 5 * 86400, u[4], a.s - 0.1, a.al[0] - 0.05, a.al[0], 1]]; });
    await p.locator('#wf-chat-panel .wf-chat-head-actions [data-ana-abrir]').click(); const it = p.locator('#wf-chat-panel [data-ana-item]'); await it.getByText('Chegou ao alvo 61,8%').waitFor(); assert.match(await p.locator('[data-ana-lista]').innerText(), /Até agora: 1 chegou a pelo menos um alvo, 0 foram direto ao stop\. Ainda/);
    assert.ok(await p.evaluate(() => { const d = document.querySelector('#wf-chat-panel .wf-chat-history'); return d.scrollWidth - d.clientWidth <= 1; }));
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), it.locator('[data-ana-baixar]').click()]); assert.equal(dl.suggestedFilename(), 'analise-VALE3-2026-12-30.pdf'); const f = await dl.path(), pdf = fs.readFileSync(f); assert.equal(pdf.subarray(0, 5).toString(), '%PDF-'); assert.ok(pdf.length > 20000); if (process.env.SAIDA_PDF) fs.copyFileSync(f, process.env.SAIDA_PDF);
    assert.equal(await p.evaluate(() => { const r = S.ana[0]; S.ana = []; mergeIn({ trades: [], days: {}, rules: [], mt: 1, ana: [r] }); return S.ana.length; }), 1, 'a análise do outro aparelho entra'); await p.evaluate(() => ecoPaint());
    await it.locator('[data-ana-excluir]').click(); assert.equal(await p.evaluate(() => S.ana.length), 0); assert.equal(await p.evaluate(() => { mergeIn({ trades: [], days: {}, rules: [], mt: 1, ana: [{ id: Object.keys(S.del).at(-1), u: 1 }] }); return S.ana.length; }), 0, 'excluída não volta'); await p.close();
  }
}));
