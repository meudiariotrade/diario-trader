'use strict';
/* v1697 — pendências da auditoria do Duelo: mesma base nos dois PDFs, Brasil × EUA com abertura, macro e o que faria a leitura mudar. */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), crypto = require('node:crypto');
const HOJE = new Date().toISOString();
const F = { ticker: 'PETR4', mercado: 'B3', moeda: 'BRL', preco: 40.63, hora: HOJE, setor: 'Energy', industria: 'Oil & Gas', pl: 3.69, pvp: 1.02, ev_ebitda: 3.1, roe: .302, margem_liquida: .238, lpa: 11.01, vpa: 39.16 };
const fund = { pl: 3.73, pvp: 1.04, ev: 2.9, roe: 30.3, roic: 18.2, ml: 23.8, me: 46, de: 1, base: '2026-09-30', med: { n: 9, pl: 5.2, ev: 3.9, roe: 18.4 } };

test('servidor: os fundamentos dos Rankings valem no relatório, com limites', async () => {
  const D = await import('../supabase/functions/pesquisa/dados.ts');
  const q = D.validarFoto({ PETR4: { px: 40.8, em: HOJE, fund }, _macro: { selic: 13.75, fed: 4.125, us10y: 'x', ipca12: 999 } }, ['PETR4']);
  assert.deepEqual(q._macro, { selic: 13.75, ipca12: null, fed: 4.125, us10y: null });
  const g = D.aplicarFoto(F, q.PETR4);
  assert.deepEqual([g.preco, g.pl, g.ev_ebitda, g.div_liq_ebitda], [40.8, 3.73, 2.9, 1]); assert.ok(Math.abs(g.roic - .182) < 1e-9 && Math.abs(g.roe - .303) < 1e-9);
  assert.equal(g.base_fundamentos, 'Rankings do app · 30/09/2026');
  const p = D.aplicarFoto({ ...F, payout: .33, dividendos_12m: 6 }, D.validarFoto({ PETR4: { px: 40.8, em: HOJE, dy: 8.8, prov12: 5.0944 } }, ['PETR4']).PETR4); assert.deepEqual([p.dividendos_12m, p.dividendos_12m_base], [5.0944, 'B3, pela data com'], 'a soma oficial da B3 manda');
  const ruim = D.validarFoto({ PETR4: { px: 40.8, em: HOJE, fund: { ...fund, pl: 1e9, roe: -4 } } }, ['PETR4']).PETR4; assert.equal(ruim.fund.pl, null); assert.equal(D.aplicarFoto(F, ruim).pl, null, 'prejuízo não tem P/L');
  assert.equal(D.validarFoto({ _macro: { selic: 13 } }, ['PETR4']), null, 'macro sozinho não é foto');
});

test('servidor: ROIC, dívida, mediana do setor, macro e o que faria a leitura mudar; banco sem métrica de indústria', async () => {
  const D = await import('../supabase/functions/pesquisa/dados.ts'), T = await import('../supabase/functions/pesquisa/relatorio.ts');
  const a = D.aplicarFoto(F, D.validarFoto({ PETR4: { px: 40.8, em: HOJE, fund } }, ['PETR4']).PETR4), b = { ...F, ticker: 'ITUB4', financeiro: true, setor: 'Financial Services', industria: 'Banks', preco: 40, lpa: 4, vpa: 20, roic: .1, div_liq_ebitda: 2 };
  const calc = { PETR4: { valuation: T.valuation(a, {}), corrDolar: .19 }, ITUB4: { valuation: T.valuation(b, {}) } }, md = T.compareMd([a, b], calc, { selic: 13.75, us10y: 4.98 });
  assert.match(md, /\| ROIC \| 18,2% \| não se aplica \|/); assert.match(md, /\| Dívida líquida ÷ EBITDA \| 1,00x \| não se aplica \|/); assert.match(md, /\| P\/L mediano do setor \| 5,20 \(9 empresas\) \| n\/d \|/);
  assert.match(md, /Selic 13,75% · Treasury de 10 anos 4,98%/); assert.match(md, /\*\*PETR4\*\*: preço do petróleo e dólar\. Correlação com o dólar de 0,19 em 120 pregões \(fraca\)/); assert.match(md, /\*\*ITUB4\*\*: juros/);
  assert.match(md, /## O que faria a leitura mudar\n### PETR4\n- Acima de R\$ 98,49 acaba a margem de segurança por Graham\./); assert.doesNotMatch(md.split('### ITUB4')[1], /EBITDA/); assert.doesNotMatch(md, /undefined|NaN|null/);
});

test('PDF: Brasil × EUA usa a moeda e a base de cada lado e não compara crescimento de períodos diferentes', () => {
  const sb = { console, Buffer, Uint8Array, ArrayBuffer, DataView, TextEncoder, TextDecoder, URL, setTimeout, clearTimeout, Blob: globalThis.Blob, crypto: crypto.webcrypto, document: { createElement: () => ({}), getElementById: () => null, head: { appendChild() {} } } };
  sb.window = sb; sb.globalThis = sb; sb.self = sb; for (const f of ['src/analysis/screeners-inteligencia.js', 'src/analysis/screeners-relatorio.js']) vm.runInNewContext(fs.readFileSync(f, 'utf8'), sb, { filename: f });
  const R = sb.DiarioScreenersRelatorio, br = { ticker: 'WEGE3', setor: 'Producer Manufacturing', preco_referencia: 45, preco_justo: 40, pl: 30, roe: 28, crescimento_lucro_3a: 9 }, us = { ticker: 'NVDA', mercado1697: 'US', setor: 'Electronic Technology', preco_referencia: 185, preco_justo: 150, pl: 40, roe: 90, eps_growth_yoy: 55 };
  const c = R.construirTabelaComparativa('MISTO', [br, us], [{}, {}]); assert.deepEqual([c.a.cur, c.b.cur, c.a.cresc, c.b.cresc], ['R$', 'US$', 9, 55]);
  const l = c.linhas.find((x) => /^Lucro/.test(x.label)); assert.equal(l.vencedor, null); assert.equal(l.texto, 'Períodos diferentes'); assert.equal(c.linhas.length, 13);
  const v = R.construirVereditoComparativo(c, [{}, {}]).criterios.find((x) => /crescimento/.test(x.titulo)); assert.equal(v.vencedor, null); assert.match(v.detalhe, /Não se compara/);
  assert.match(fs.readFileSync('src/analysis/pesquisa-pdf.js', 'utf8'), /As páginas de abertura não saíram/);
});
