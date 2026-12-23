'use strict';
/* v1685 — aba Setor nas fichas, selo do P/L nos Rankings e trilha "Análise por setor". */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const M = require('../src/analysis/guia-setor-motor-v1685.js');
const le = (f) => fs.readFileSync(f, 'utf8'), js = (f) => JSON.parse(le('dados-publicos/' + f));
const br = js('guia-setor-br.json'), us = js('guia-setor-eua.json').tickers, selos = js('guia-setor-selos.json');
const E = (t) => br.empresas[br.tickers[t]], perto = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, a + ' deveria ser perto de ' + b);
const ult = (e) => M.preparar(e).at(-1);

test('cada ativo cai no guia do seu setor', () => {
  const caso = { ITUB4: 'bancos', PSSA3: 'seguros', MGLU3: 'varejo', TOTS3: 'software', VALE3: 'ciclicas', PETR4: 'ciclicas', TAEE11: 'utilities', MULT3: 'imoveis', WEGE3: 'geral' };
  for (const [t, g] of Object.entries(caso)) assert.equal(E(t).g, g, t);
  const eua = { JPM: 'bancos', CB: 'seguros', KO: 'varejo', ADBE: 'software', MU: 'ciclicas', NEE: 'utilities', O: 'imoveis', AAPL: 'geral' };
  for (const [t, g] of Object.entries(eua)) assert.equal(us[t].g, g, t);
  assert.equal(M.setorDe({ ticker: 'HGLG11', classe: 'fii' }), 'imoveis');
  assert.equal(M.setorDe({ ticker: 'LIN', mercado: 'US', sic: '2810' }), 'geral');
});

test('contas batem com refazer a divisão a partir do balanço', () => {
  const j = us.JPM.a['2025'], p = us.JPM.a['2024'];
  perto(ult(us.JPM).res, j.prov / j.cart * 100, 1e-9);
  perto(ult(us.JPM).custo, j.pdd / ((j.cart + p.cart) / 2) * 100, 1e-9);
  const cb = us.CB.a['2025']; perto(ult(us.CB).comb, (cb.sin + cb.aqc + cb.adm) / cb.prem * 100, 1e-9);
  const o = us.O.a['2025']; perto(ult(us.O).ffo, o.luc + o.dre - o.gan + (o.imp || 0), 1e-6);
});

test('ano faltando ou retrato velho não vira comparação', () => {
  const e = { a: { 2020: { rec: 10, luc: 1, cart: 100, pdd: 1, pl: 10, at: 100 }, 2023: { rec: 10, luc: 1, cart: 100, pdd: 5, pl: 10, at: 100 }, 2025: { rec: 10, luc: 1, cart: 100, pdd: 2, pl: 10, at: 100 } } };
  assert.equal(M.caso('bancos', e, {}).perguntas[0].r, 'sem');
  const v = { a: { 2016: { cart: 100, pdd: 1, luc: 1, pl: 10, at: 90 }, 2017: { cart: 100, pdd: 1, luc: 1, pl: 10, at: 90 }, 2024: { luc: 1, pl: 10, at: 90 }, 2025: { luc: 1, pl: 10, at: 90 } } };
  assert.match(M.caso('bancos', v, {}).graf.legenda, /patrimônio/);
});

test('ciclo: pico, fundo e lucro acima do comum recebem textos diferentes', () => {
  const serie = (ms) => ({ a: Object.fromEntries(ms.map((m, i) => [2016 + i, { rec: 1000, luc: m * 10, pl: 500, at: 900 }])) });
  assert.equal(M.selo('ciclicas', serie([5, 6, 7, 6, 5, 6, 7, 6, 5, 20])).t, 'pico');
  assert.equal(M.selo('ciclicas', serie([5, 6, 7, 6, 5, 6, 7, 6, 5, 1])).t, 'fundo');
  assert.equal(M.selo('ciclicas', serie([5, 6, 7, 6, 5, 6, 7, 6, 5, 6])), null);
  assert.equal(M.selo('ciclicas', serie([5, 20])), null, 'amostra pequena não gera selo');
});

test('holding e locadora não recebem o selo de lucro sem caixa', () => {
  const e = { a: { 2023: { luc: 100, fco: 1 }, 2024: { luc: 100, fco: 1 }, 2025: { luc: 100, fco: 1 } } };
  assert.equal(M.selo('geral', e, 'XPTO3').t, 'caixa');
  for (const t of ['ITSA4', 'RENT3', 'VAMO3']) assert.equal(M.selo('geral', e, t), null, t);
  assert.match(M.caso('geral', E('ITSA4'), { ticker: 'ITSA4' }).engana, /holding/);
});

test('todo ativo da base gera ficha completa, sem NaN nem texto vazio', () => {
  const um = (t, e) => { const c = M.caso(e.g, e, { ticker: t, pl: 10, cap: 1000, juro: 14 }), s = JSON.stringify(c); assert.doesNotMatch(s, /NaN|undefined|Infinity/, t); if (e.g === 'bancos') { assert.ok(c.kpis.length >= 3 && c.kpis.length <= 6, t); assert.ok(c.kpis.every((x) => !Object.values(x).includes('—')), t + ' cartão vazio'); } else assert.equal(c.kpis.length, 6, t); assert.equal(c.perguntas.length, 3, t); assert.equal(c.seguir.length, 3, t); assert.ok(c.engana.length > 20, t + ' engana'); assert.ok(c.leitura.trim().length > 10, t + ' leitura'); };
  for (const [t, c] of Object.entries(br.tickers)) if (br.empresas[c] && Object.keys(br.empresas[c].a).length) um(t, br.empresas[c]);
  for (const [t, e] of Object.entries(us)) um(t, e);
});

test('selos: poucos, com motivo escrito, e a maioria dos ativos sem selo', () => {
  for (const m of ['br', 'us']) { const l = Object.values(selos[m]), c = l.filter((x) => x.s); assert.ok(l.length > 150); assert.ok(c.length < l.length * 0.35); for (const x of c) assert.ok(x.s.x.length > 40); }
});

test('app: aba nas fichas, selo nos Rankings, arquivos no offline e sem pedido à Cloudflare', () => {
  const s = le('src/analysis/analises-plus.js'), ui = le('src/analysis/guia-setor-v1685.js');
  assert.ok((s.match(/\['setor','Setor'\]/g) || []).length >= 6, 'BR, EUA, FII, geral, ADR e EUA básico');
  assert.equal((s.match(/gsSelo\(r\.ticker,'(BR|US)'\)/g) || []).length, 4, 'cartão e tabela, BR e EUA');
  assert.doesNotMatch(ui, /workers\.dev|supabase|setInterval/);
  for (const f of ['guia-setor-motor-v1685.js', 'guia-setor-v1685.js']) { assert.match(le('src/index.html'), new RegExp(f)); assert.match(le('src/service-worker.js'), new RegExp(f)); }
  const h = le('src/index.html'); assert.ok(h.indexOf('guia-setor-motor') < h.indexOf('camadas-v560.js'), 'o motor vem antes das aulas');
});

test('Academy: 8 aulas com capítulo, tabela, conta, 2 resolvidos e 3 exercícios', () => {
  const A = require('../src/studies/academia-mercado.js'), C = require('../src/studies/academia-capitulos-setores.js'), t = A.trilhas.find((x) => x.id === 'setores');
  assert.equal(t.aulas.length, 8);
  for (const a of t.aulas) { const c = C.capitulos[a.id]; assert.ok(c, a.id); assert.equal(c.secoes.length, 4); assert.ok(c.secoes[1].tabela && c.secoes[1].formula); assert.equal(c.resolvidos.length, 2); assert.equal(c.exercicios.length, 3); }
  perto(1170 / 12, 97.5, 1e-9); perto(0.9 ** 5, 0.59, 0.001); perto(1.1 ** 5, 1.61, 0.001); perto(630 / 4200, 0.15, 1e-9);
});
