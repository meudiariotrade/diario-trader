'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.join(__dirname, '..');
const mod = () => import(path.join(raiz, 'cloudflare/diario-noticias/dado-saiu-v1316.mjs'));
const cons = () => import(path.join(raiz, 'cloudflare/diario-screeners/conselho-macro-v1316.mjs'));
const tg = () => import(path.join(raiz, 'cloudflare/diario-noticias/telegram-worker-v1314.mjs'));
const AGORA = Date.parse('2026-12-06T21:00:00Z');
const dia = 86400e3;
function kv(ini = {}) {
  const m = new Map(Object.entries(ini).map(([k, v]) => [k, JSON.stringify(v)]));
  return { m, async get(k, t) { const v = m.get(k); if (v == null) return null; return t === 'json' ? JSON.parse(v) : v; }, async put(k, v) { m.set(k, v); } };
}
/* 20 divulgações mensais: surpresas alternadas ±1 e as 3 últimas +2 (dados vindo acima). */
const histMensal = () => Array.from({ length: 20 }, (_, i) => {
  const em = new Date(AGORA - (20 - i) * 30 * dia).toISOString();
  const s = i >= 17 ? 2 : i % 2 ? 1 : -1;
  return { em, atual: 100 + s, proj: 100 };
});

test('v1317: surpresa de cada divulgação medida só com as anteriores (sem olhar o futuro)', async () => {
  const { pontosSurpresa, estatSurpresa } = await mod();
  const h = histMensal();
  const pts = pontosSurpresa('US', 'CPI', h, AGORA);
  assert.equal(pts.length, 3); // só os últimos 90 dias
  const i = 17;
  assert.equal(pts[0].z, Math.max(-3, Math.min(3, estatSurpresa(h.slice(0, i), h[i].atual, h[i].proj).z)));
  // mudar um dado FUTURO não muda a surpresa do passado
  const h2 = h.map((x, k) => (k === 19 ? { ...x, atual: 150 } : x));
  assert.equal(pontosSurpresa('US', 'CPI', h2, AGORA)[0].z, pts[0].z);
});

test('v1317: índice por país — meia-vida de 30 dias, mínimo de 5 divulgações, sem repetição', async () => {
  const { indiceSurpresa, juntarPontos } = await mod();
  const P = (p, orig, d, z) => ({ p, orig, em: new Date(AGORA - d * dia).toISOString(), z });
  let pts = juntarPontos([], [P('US', 'a', 1, 2), P('US', 'b', 31, -2), P('US', 'c', 5, 1), P('US', 'd', 10, 1), P('US', 'e', 20, 0), P('BR', 'a', 3, 1), P('US', 'x', 120, 3)], AGORA);
  pts = juntarPontos(pts, [P('US', 'a', 1, 2)], AGORA); // repetido
  assert.equal(pts.length, 6); // 120 dias fica fora; repetido não entra
  const ix = indiceSurpresa(pts, AGORA);
  assert.equal(ix.US.n, 5);
  assert.ok(ix.US.v > 0.5 && ix.US.v < 1.2, String(ix.US.v)); // recente pesa mais que o −2 de 31 dias
  assert.equal(ix.US.acima, 3); assert.equal(ix.US.abaixo, 1);
  assert.equal(ix.BR.v, null); // 1 divulgação: amostra insuficiente
});

test('v1317: Semana global na Revista do fds — código monta, Dalio identificado como IA, ciclo do BCE contado uma vez', async () => {
  const { semanaGlobal } = await mod();
  const regs = [
    { id: '1', p: 'US', t: 'Payroll', orig: 'Nonfarm Payrolls', em: new Date(AGORA - 2 * dia).toISOString(), atual: 245, proj: 180, est: { z: 2.2 }, grande: true, resultado: { acerto: true } },
    { id: '2', p: 'BR', t: 'IPCA', orig: 'IPCA', em: new Date(AGORA - 3 * dia).toISOString(), atual: 0.3, proj: 0.4, est: { z: -1.1 }, resultado: { acerto: false } },
    { id: '3', p: 'US', t: 'Antigo', orig: 'x', em: new Date(AGORA - 9 * dia).toISOString(), est: { z: 3 } },
  ];
  const pontos = Array.from({ length: 6 }, (_, i) => ({ p: 'US', orig: 'k' + i, em: new Date(AGORA - (i + 1) * 5 * dia).toISOString(), z: 1 }));
  const env = { NEWS_CACHE: kv({ 'diario:dados-saiu:v1': regs, 'diario:placar-conselho:v1': { schwartz: { n: 4, acertos: 3 } }, 'diario:surpresa-pais:v1': { pontos } }) };
  let payload = null, nums = null;
  env.CONSELHO = { async leituraSemana(p, n) { payload = p; nums = n; return { texto: 'Os dados dos EUA vieram acima do consenso na semana, num quadro de crescimento mais forte que o esperado.', confirma: 'Juros longos firmes.', invalida: 'Revisões para baixo.' }; } };
  const mg = { paises: { 276: { juros: { serie: 'XM' }, ciclo: { fase: 'cortando' } }, 250: { juros: { serie: 'XM' }, ciclo: { fase: 'cortando' } }, 840: { juros: {}, ciclo: { fase: 'parado' } }, 76: { juros: {}, ciclo: { fase: 'cortando' } }, 392: { juros: {}, ciclo: { fase: 'subindo' } }, 32: { juros: { antigo: true }, ciclo: { fase: 'subindo' } }, 826: { juros: {}, ciclo: { fase: 'cortando' } }, 124: { juros: {}, ciclo: { fase: 'cortando' } } } };
  const f = async (u) => { assert.match(u, /raw\.githubusercontent\.com\/.*macro-global\.json/); return { ok: true, json: async () => mg }; };
  const L = await semanaGlobal(env, AGORA, f);
  const t = L.join('\n');
  assert.match(t, /<b>🌍 Semana global<\/b>/);
  assert.match(t, /Payroll: <code>\+2,2<\/code> desvios acima/);
  assert.doesNotMatch(t, /Antigo/); // fora da semana
  assert.match(t, /EUA <code>\+1,00<\/code> \(6\)/);
  assert.match(t, /<code>4<\/code> cortando · <code>1<\/code> subindo · <code>1<\/code> parados/); // BCE 1x, série antiga fora
  assert.match(t, /acertou <code>1 de 2<\/code> direções · desde o início: <code>3 de 4<\/code>/);
  assert.match(t, /Leitura do Dalio<\/b> <i>\(gerada por IA/);
  assert.equal(payload.dados_da_semana.length, 2);
  assert.ok(nums.includes(2.2) && nums.includes(245));
  // sem nada na semana nem índice: bloco vazio
  assert.deepEqual(await semanaGlobal({ NEWS_CACHE: kv() }, AGORA, f), []);
});

test('v1317: Revista do Fim de Semana inclui o bloco global antes da agenda', async () => {
  const { montarTelegramV1314 } = await tg();
  const itens = ['SP:SPX', 'NASDAQ:IXIC', 'FX_IDC:USDBRL'].map((s) => ({ s, px: 100, d1: 1, horarioPreco: new Date(AGORA).toISOString() }));
  const html = montarTelegramV1314('fds', { mercado: { mercados: { grupos: [{ itens }] } }, agenda: [], global: ['<b>🌍 Semana global</b>', '• teste'] }, '2026-12-06', AGORA);
  assert.ok(html.indexOf('Semana global') > 0 && html.indexOf('Semana global') < html.indexOf('Agenda da semana'));
  const sem = montarTelegramV1314('fds', { mercado: { mercados: { grupos: [{ itens }] } }, agenda: [] }, '2026-12-06', AGORA);
  assert.doesNotMatch(sem, /Semana global/);
});

test('v1317: Dalio — JSON fechado, número não conferido cortado', async () => {
  const { leituraSemanaV1317, SISTEMA_DALIO } = await cons();
  assert.match(SISTEMA_DALIO, /SOMENTE JSON/);
  assert.match(SISTEMA_DALIO, /Não recomende compra ou venda/);
  const fake = async (env, pedido, ed, validar, op) => {
    assert.equal(ed, 'conselho-semana'); assert.equal(op.json, true);
    const res = { texto: 'Os EUA vieram 2,2 desvios acima do esperado, sinal de crescimento firme. A inflação subiu 9,7% no mês.', confirma: 'Juros longos firmes.', invalida: 'Revisão para baixo.' };
    validar(res); return { text: JSON.stringify({ resultado: res }), model: 'teste' };
  };
  const out = await leituraSemanaV1317({}, {}, [2.2], { generate: fake });
  assert.match(out.texto, /2,2 desvios/);
  assert.doesNotMatch(out.texto, /9,7/);
  assert.equal(out.conselheiro, 'dalio'); assert.equal(out.ia, true);
});

test('v1317: mapa — modo Surpresa usa o índice do país, Zona do Euro como reserva, sempre com número', () => {
  const M = require('../src/shared/macro-global-v1315.js');
  assert.ok(M.MODOS.surp);
  const d = { paises: { 840: { iso2: 'US' }, 380: { iso2: 'IT' }, 276: { iso2: 'DE' } }, surpresa: { US: { v: 0.62, n: 12 }, EU: { v: -0.4, n: 7 }, DE: { v: null, n: 2 } } };
  assert.match(M.cor(d, '840', 'surp').txt, /^\+0,62 \(dados acima do consenso; 12 divulgações/);
  assert.match(M.cor(d, '380', 'surp').txt, /Zona do Euro/);
  assert.equal(M.cor(d, '276', 'surp').v, null); // Alemanha tem índice próprio (amostra pequena): não herda
  assert.match(M.legenda(d, 'surp'), /acima/);
  const src = fs.readFileSync(path.join(raiz, 'src/domains/core/17-fontes-e-balancos.js'), 'utf8');
  assert.match(src, /\["surp", "Surpresa"\]/);
  assert.match(src, /DiarioDadosSaiu\.carregar\(\)/);
});

test('v1317: app — Entenda o dado abre a trilha certa; Markowitz liga o dado à carteira no aparelho', () => {
  const D = require('../src/shared/dados-saiu-v1316.js');
  assert.equal(D.temaDe('Nonfarm Payrolls'), 'pib-emprego');
  assert.equal(D.temaDe('Fed Interest Rate Decision'), 'copom-fed');
  assert.equal(D.temaDe('Core CPI YoY'), 'inflacao');
  assert.equal(D.temaDe('ISM Manufacturing PMI'), 'indicadores');
  const temas = fs.readFileSync(path.join(raiz, 'src/studies/central-conteudo-economia.js'), 'utf8');
  for (const t of ['pib-emprego', 'copom-fed', 'inflacao', 'indicadores']) assert.ok(temas.includes(`tema({id:'${t}'`), t);
  const AA = { regra: (e) => (/payroll/i.test(e.t) ? { tema: 'emprego, inflação e juros dos EUA', g: ['ACAO_US', 'FX_BR', 'IDX_BR'] } : null), grupos: (tk) => (/\d/.test(tk) ? ['ACAO_BR'] : ['ACAO_US']) };
  const c = D.carteira({ p: 'US', t: 'Payroll', orig: 'Nonfarm Payrolls', hist: { ativos: [{ k: 'spx', n: 'S&P 500', sobe: 5, amostra: 7, mediana: 0.4 }, { k: 'ibov', n: 'Ibovespa', sobe: 3, amostra: 7, mediana: -0.2 }] } }, [{ tk: 'PETR4', v: 600 }, { tk: 'AAPL', v: 400 }], AA);
  assert.deepEqual(c.tks, ['AAPL']);
  assert.equal(c.pct, 40);
  assert.deepEqual(c.hist.map((a) => a.k), ['spx']);
  assert.equal(D.carteira({ p: 'US', t: 'Outro' }, [{ tk: 'AAPL', v: 1 }], AA), null);
  const h = D.itemHtml({ id: '1', p: 'US', t: 'Payroll', orig: 'Nonfarm Payrolls', em: '2026-12-04T13:30:00Z', est: {} });
  assert.match(h, /data-ds-entenda="pib-emprego"/);
});

test('v1317: Worker publica o índice e liga o Dalio (ligação de serviço) e o fds', () => {
  const ds = fs.readFileSync(path.join(raiz, 'cloudflare/diario-noticias/dado-saiu-v1316.mjs'), 'utf8');
  assert.match(ds, /surpresa: indiceSurpresa\(/);
  assert.doesNotMatch(ds, /supabase\.co|createClient|setInterval/);
  assert.match(fs.readFileSync(path.join(raiz, 'cloudflare/diario-noticias/telegram-jornal-v1298.mjs'), 'utf8'), /e\.tipo === 'fds'[^\n]*semanaGlobal/);
  assert.match(fs.readFileSync(path.join(raiz, 'cloudflare/diario-screeners/worker-v1245.mjs'), 'utf8'), /async leituraSemana\(payload,numeros\)\{return leituraSemanaV1317/);
  for (const w of ['cloudflare-noticias.yml', 'cloudflare-ia-v932.yml']) assert.match(fs.readFileSync(path.join(raiz, '.github/workflows', w), 'utf8'), /v1317-global-surpresa\.test\.cjs/);
});
