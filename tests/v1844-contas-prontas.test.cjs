'use strict';
// v1844: contas de "e se" feitas pelo app, refeitas aqui direto dos trimestres da CVM.
const test = require('node:test'), assert = require('node:assert/strict'), A = require('../src/shared/analista-contas-v1833.js'), B = require('../cloudflare/diario-screeners/prova/base.json');
const S = (q, k, i) => q.slice(i, i + 4).reduce((a, x) => a + x[k], 0), perto = (a, b, t = 0.06) => assert.ok(Math.abs(a - b) <= t, a + ' × ' + b);
const faz = (t, o = {}) => { const a = B.ativos[t]; return A.comHipoteses(A.analisar({ tri: a.tri, cap: a.m.valor_mercado_brl, fcfYield: a.m.fcf_yield, ke: 17.25, inflacao: 5.38, roe: a.m.roe }), { cap: a.m.valor_mercado_brl, pl: a.m.pl, dy: a.m.dividend_yield, ...o }); };
test('cada conta bate com a feita direto da CVM, nas 13 empresas', () => {
  for (const [t, a] of Object.entries(B.ativos)) { const e = faz(t).e_se, q = a.tri, cap = a.m.valor_mercado_brl, dl = q[0].div - q[0].cx; // mesmo saldo usado em "se errar"
    perto(e.margem_mudou_pontos, (S(q, 'ebit', 0) / S(q, 'rec', 0) - S(q, 'ebit', 4) / S(q, 'rec', 4)) * 100, 0.11); if (e.pl_com_lucro_anterior) perto(e.pl_com_lucro_anterior, cap / S(q, 'luc', 4)); if (e.dividendo_sobre_lucro_pct) perto(e.dividendo_sobre_lucro_pct, a.m.pl * a.m.dividend_yield);
    if (dl > 0) { const f = dl / (dl + cap); perto(e.divida_no_valor_da_firma_pct, f * 100); perto(e.acoes_se_firma_cair_10_pct, -Math.min(100, 10 / (1 - f)), 0.06); } else assert.equal(e.divida_no_valor_da_firma_pct, undefined, t + ' tem caixa líquido');
    assert.ok(e.frase.length < 900 && !/NaN|undefined|null|Infinity/.test(e.frase), t); }
});
test('sem base, a conta fica de fora: prejuízo, sem dividendo, P/L distorcido', () => {
  const e = faz('PETR4', { pl: null, dy: null }).e_se; assert.equal(e.dividendo_sobre_lucro_pct, undefined); assert.equal(e.pl_lucro_menos_20, undefined); assert.equal(faz('VALE3').e_se.pl_lucro_menos_20, undefined, 'P/L acima de 100 não vira cenário');
  assert.equal(faz('AXIA3').e_se.pl_com_lucro_anterior, undefined, 'lucro anterior negativo'); assert.equal(A.comHipoteses(null), null); const b = { origem_do_lucro: { frase: 'x' } }; assert.equal(A.comHipoteses(b, {}), b);
});
test('banco recebe só o que faz sentido, e as frases chegam ao chat e aos conselheiros', async () => {
  const b = A.comHipoteses({ fonte: 'f', origem_do_lucro: { frase: 'Lucro de 12 meses: R$ 30,0 bi → R$ 40,0 bi.' }, se_errar: { frase: 'calote' } }, { cap: 3e11, pl: 8, dy: 7 }).e_se; assert.match(b.frase, /cerca de 56%/); assert.doesNotMatch(b.frase, /firma|Juro|Margem/);
  const a = faz('MOVI3'); assert.match(A.texto(a, 'MOVI3'), /E se \(contas prontas/); const { dadosDoConselheiroV1831, promptParecerV1831 } = await import('../cloudflare/diario-screeners/conselho-partes-v1831.mjs'), { normalizarFichaAppV1767 } = await import('../cloudflare/diario-screeners/graham-fundamentos-v1014.mjs');
  const ctx = { pergunta: 'x', perfis: [{ ticker: 'MOVI3', contas_de_analista: A.frases(a) }], finalistas: [{ ticker: 'MOVI3' }] }; for (const id of ['graham', 'munger', 'schwartz', 'dalio', 'markowitz']) assert.match(dadosDoConselheiroV1831(id, ctx).empresas[0].contas_de_analista.e_se, /de cada R\$ 100/, id);
  assert.match(promptParecerV1831('graham', dadosDoConselheiroV1831('graham', ctx)), /"e_se" já traz/); assert.ok(normalizarFichaAppV1767([{ ticker: 'MOVI3', mercado: 'BR', indicadores: { preco_referencia: 5 }, analista: A.frases(a) }]).get('MOVI3').analista.e_se);
});
