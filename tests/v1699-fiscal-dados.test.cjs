// v1699: Fiscal dos Dados. PETR4 × BRAV3 fica fixo com os achados da auditoria de 22/12/2026.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const R = path.resolve(__dirname, '..'), F = require('../src/shared/dados-certificados-v1699.js'), X = require('./fixtures/v1699-fichas.json');
const ler = (f) => fs.readFileSync(path.join(R, f), 'utf8'), perto = (a, b, t = 0.02) => assert.ok(Math.abs(a / b - 1) <= t, a + ' longe de ' + b);
const prova = (tk, o = {}) => F.provar({ ...X.fichas[tk], ...o }, X.linhas[tk].preco_referencia, F.segundaFonte(X.linhas[tk]), { hoje: X.hoje });
const lig = (tk) => F.aplicar(X.linhas[tk], X.fichas[tk], { hoje: X.hoje });

test('achados 1 e 2: prejuízo em 12 meses não tem P/L, Graham nem payout (BRAV3)', () => {
  const { I } = prova('BRAV3'); for (const k of ['pl', 'graham', 'payout', 'conversao', 'cresc_lucro']) { assert.equal(I[k].st, 'na', k); assert.equal(I[k].v, null); }
  const l = lig('BRAV3'); assert.equal(l.pl, null); assert.equal(l.payout_implicito, null); assert.ok(l.roe < 0);
  const s = ler('src/analysis/analises-plus.js'); assert.doesNotMatch(s, /out\.pl=/); assert.doesNotMatch(s, /out\.payout=/);
});
test('achado 3: caixa livre = operações − investimento em 12 meses da CVM', () => {
  perto(prova('BRAV3').I.fcf_yield.v, (4331198 - 2459055) * 1000 / X.linhas.BRAV3.valor_mercado_brl * 100); assert.ok(prova('PETR4').I.fcf_yield.v > 18);
});
test('achado 4: crescimento não compara empresa que mudou de tamanho', () => {
  assert.equal(prova('JHSF3').I.cresc_receita.st, 'conf'); assert.equal(F.medianaAnos({ anos: [{ rec: 1, luc: 1 }, { rec: 1.7, luc: 1 }, { rec: 11.6, luc: 2 }] }, 'luc'), null);
  assert.match(ler('src/analysis/analises-plus.js'), /salto=\[0,1,2\][\s\S]*!salto&&luc/);
});
test('achado 5: proventos da B3 pela data com (PETR4 5,11 em 12 meses)', () => { perto(X.fichas.PETR4.prov12, 5.1122, 0.01); perto(prova('PETR4').I.dividend_yield.v, 12.59, 0.01); });
test('achado 6: trimestres seguidos, em reais; faltando um, não há crescimento', () => {
  assert.equal(X.fichas.BRAV3.tri[0].t, '2026-09-30'); assert.equal(X.fichas.BRAV3.moeda, 'BRL');
  const tri = X.fichas.PETR4.tri.filter((_, i) => i !== 2), f = F.fichaBR('PETR4', { cvm12: X.fichas.PETR4, completa: { tri } }); assert.equal(f.luc_tri, null);
});
test('achado 7: texto que chama correlação negativa de proteção cambial é recusado', () => {
  const c = { ativos: { PETR4: { corr: -0.4, ind: { roe: 27, fcf_yield: 19 } }, BRAV3: { corr: -0.3, ind: { roe: -1.8, fcf_yield: 36 } } } };
  assert.ok(F.contradiz('PETR4 oferece proteção cambial ao investidor.', c)); assert.ok(F.contradiz('BRAV3 mantém rentabilidade sólida.', c)); assert.ok(F.contradiz('A margem reflete forte controle de custos.', c));
  assert.equal(F.contradiz('PETR4 não oferece proteção cambial.', c), null); assert.equal(F.contradiz('PETR4 tem retorno sobre o patrimônio acima do setor.', c), null);
});
test('achado 8: título do gráfico segue a situação da projeção', () => { const s = ler('src/analysis/livermore-graficos.js'); assert.match(s, /PROJEÇÃO INVALIDADA \(fechou além de C\)/); assert.match(s, /p\.status==='projecao_invalidada'\?\['PROJEÇÃO INVALIDADA/); });
test('achado 9: lucro comparado é o de 12 meses, não o do último exercício', () => assert.match(ler('supabase/functions/pesquisa/relatorio.ts'), /ok\(f\?\.lucro_12m\) \? f\.lucro_12m/));
test('achados 10 e 11: ROIC, EBITDA e dívida de uma definição só', () => { const b = prova('BRAV3').I, p = prova('PETR4').I; perto(b.roic.v, 8.32); perto(p.roic.v, 16.5); perto(b.div_liq_ebitda.v, 1.83); perto(b.ev_ebitda.v, 2.71); });
test('achados 12 e 13: valor justo conferido por fora, com sensibilidade separada da conta', () => {
  const d = { fcl: 1000, wacc: 0.14, cresc: 0.05, perp: 0.04, anos: 5, dl: 3000, acoes: 100, moeda_ok: true }; let pv = 0, fl = 1000; for (let i = 1; i <= 5; i++) { fl *= 1.05; pv += fl / 1.14 ** i; } d.preco = (pv + fl * 1.04 / 0.1 / 1.14 ** 5 - 3000) / 100;
  const ok = F.provarValorJusto(d); assert.equal(ok.ok, true); assert.ok(ok.sensibilidade.queda < -10);
  assert.equal(F.provarValorJusto({ ...d, preco: d.preco * 1.1 }).ok, false); assert.equal(F.provarValorJusto({ ...d, perp: 0.15 }).ok, false); assert.equal(F.provarValorJusto({ ...d, faixa: { conservador: 9, base: 5, otimista: 10 } }).ok, false); assert.equal(F.provarValorJusto(d, { acoes_ok: 200 }).ok, false); assert.equal(F.provarValorJusto({ ...d, moeda_ok: false }).ok, false);
});
test('achados 14, 15, 16, 19 e 20: rótulos e avisos no relatório', () => { const s = ler('supabase/functions/pesquisa/relatorio.ts'); for (const t of ['Preço contra as médias (diário / semanal)', 'Retração não calculada: o preço já passou de B', 'ainda não está confirmado: a projeção pode mudar', 'yield mínimo que acompanha o juro real', 'Data ex (dia seguinte à data com)']) assert.ok(s.includes(t), t); });
test('achado 17 e 18: payout com prejuízo e "controle de custos" não saem', () => { assert.equal(prova('BRAV3').I.payout.v, null); assert.doesNotMatch(ler('src/analysis/screeners-relatorio.js'), /controle de custos/); });

test('por setor: banco, seguradora, holding, prejuízo, patrimônio negativo e unit', () => {
  for (const k of ['roic', 'ev_ebitda', 'fcf_yield', 'margem_liquida']) assert.equal(prova('ITUB4').I[k].st, 'na');
  assert.ok(prova('ITUB4').I.pl.v > 5); assert.equal(prova('BBSE3').I.ev_ebitda.st, 'na');
  assert.equal(prova('PCAR3').I.pl.st, 'na'); assert.ok(prova('TAEE11').I.vpa.v > 5, 'unit soma 3 ações'); assert.equal(prova('MGLU3').I.pl.st, 'na');
});
test('lucro que não fecha pelos dois caminhos sai do relatório e do voto', () => {
  const { I, provas } = prova('PETR4', { luc_tri: X.fichas.PETR4.luc * 1.5 }); assert.equal(provas.find((p) => p.id === 'M1').ok, false);
  for (const k of ['pl', 'roe', 'graham', 'margem_liquida']) { assert.equal(I[k].st, 'conf'); assert.equal(I[k].v, null); } assert.equal(I.pvp.st, 'ok');
});
test('balanço vencido, ações erradas e reapresentação', () => {
  assert.equal(prova('PETR4', { ate: '2026-03-31' }).I.pl.st, 'conf'); assert.equal(prova('PETR4', { acoes: X.fichas.PETR4.acoes * 10, acoes_fre: null }).I.pl.st, 'conf');
  const k = prova('KEPL3').provas.find((p) => p.id === 'F3'); assert.equal(k.ok, false); assert.equal(k.grave, false);
});
test('aplicar duas vezes = uma; desfazer volta ao que veio da coleta', () => { const a = lig('PETR4'), b = F.aplicar(a, X.fichas.PETR4, { hoje: X.hoje }); assert.deepEqual(b, a); assert.equal(F.desfazer(a).pl, X.linhas.PETR4.pl); });
test('sem ficha oficial: fica marcado como uma fonte só', () => { const l = F.aplicar(X.linhas.PETR4, null); assert.equal(l.fiscal.st.tudo, 'unica'); assert.equal(l.pl, X.linhas.PETR4.pl); });

const foto = (a, b) => F.certificar([a, b].map((tk) => ({ tk, mk: 'BR', preco: X.linhas[tk].preco_referencia, preco_em: '2026-12-22T19:29:00Z', ficha: X.fichas[tk], tv: F.segundaFonte(X.linhas[tk]) })), { em: '2026-12-22T21:38:00Z', hoje: X.hoje });
test('foto congelada: mesmo dado e mesma fórmula dão o mesmo código; mudou um centavo, muda', () => {
  const f = foto('PETR4', 'BRAV3'); assert.equal(f.id, foto('PETR4', 'BRAV3').id); assert.equal(F.reproduz(JSON.parse(JSON.stringify(f))), true); assert.ok(Object.isFrozen(f.ativos[0].indicadores.pl));
  const g = JSON.parse(JSON.stringify(f)); g.ativos[0].preco += 0.01; assert.equal(F.reproduz(g), false);
  const t = F.textoCertificado(f); assert.ok(t.linhas.some(([k]) => k === 'Código da foto')); assert.ok(t.excluidos.some((x) => x.tk === 'BRAV3' && x.k === 'pl' && /Prejuízo/.test(x.motivo)));
});
test('100 duelos sorteados: nada reprovado aparece com valor', () => {
  const T = Object.keys(X.fichas), E = require('../dados-publicos/fiscal-dados.json').br, todos = Object.keys(E).length > 50 ? Object.keys(E) : T; let s = 1699; const r = (n) => { s = (s * 48271) % 2147483647; return s % n; };
  for (let i = 0; i < 100; i++) for (const tk of [todos[r(todos.length)], todos[r(todos.length)]]) {
    const f = E[tk] || X.fichas[tk], q = F.provar(f, 5 + r(90), {}), ruins = new Set(q.provas.filter((p) => p.ok === false && p.grave).flatMap((p) => p.afeta));
    for (const [k, x] of Object.entries(q.I)) { if (ruins.has(k)) assert.notEqual(x.st, 'ok', tk + ' ' + k); if (!['ok', 'unica'].includes(x.st)) { assert.equal(x.v, null, tk + ' ' + k); assert.ok(x.motivo, tk + ' ' + k + ' sem motivo'); } else assert.ok(Number.isFinite(x.v), tk + ' ' + k); }
  }
});
test('EUA: contas da coleta que não fecham saem', () => {
  const b = { market_cap_usd: 3.1e11, pl: 20, pvp: 5, roe: 25, margem_liquida: 20, price_sales: 4, fcf_yield: 0.51, fcf_margin: -9.4 }, l = F.aplicarUS(b, null); assert.equal(l.fcf_yield, null); assert.equal(l.fiscal.st.fcf_yield, 'conf'); assert.equal(l.pl, 20);
  assert.equal(F.aplicarUS({ ...b, roe: 90 }, null).roe, null); assert.equal(F.aplicarUS({ ...b, margem_liquida: -20 }, null).pl, null);
});
test('servidor refaz a conta com a ficha e nunca volta à coleta quando reprova', async () => {
  const D = await import('../supabase/functions/pesquisa/dados.ts'), M = await import('../supabase/functions/pesquisa/motor.ts'), em = new Date().toISOString(), q = (tk) => ({ px: X.linhas[tk].preco_referencia, em, dy: 1, fund: { pl: 3.6, roe: 5 }, cert: { ficha: X.fichas[tk], tv: F.segundaFonte(X.linhas[tk]) } });
  const ft = D.validarFoto({ PETR4: q('PETR4'), BRAV3: q('BRAV3'), _taxas: { selic: { v: 13.75, data: '2026-12-22', st: 'conferida' } } }, ['PETR4', 'BRAV3']), y = { preco: X.linhas.BRAV3.preco_referencia, moeda: 'BRL', mercado: 'B3', pl: 3.6, lpa: 3, fcl: 1, dividendos_12m: 9, moeda_serie: 'USD' }, b = D.aplicarFoto(y, ft.BRAV3);
  assert.equal(b.pl, null); assert.equal(b.fiscal.st.pl, 'na'); assert.ok(b.lpa < 0); assert.equal(b.moeda_serie, 'BRL'); assert.equal(b.trimestral.netIncome.at(-1).data, '2026-09-30'); perto(b.fcl, 1.872e9);
  const c = M.certificado({ modo: 'COMPARE', tickers: ['BRAV3'], foto: ft }, { dados: { BRAV3: b } }, em); assert.match(c.id, /^DT-\d{6}-/); assert.equal(F.reproduz(c), true);
});
test('coleta dos Rankings sai certificada e volta ao bruto na rodada seguinte', () => {
  const S = require('../scripts/screeners-publicos-v897.cjs'), L = [{ ...X.linhas.PETR4, momentum_12_1: 10 }], a = S.certificarSaida('BR', L); assert.equal(a.certificadas, 1); assert.ok(a.rows[0].fiscal.ate); assert.ok(a.rows[0].score_quant_br != null);
  assert.equal(S.voltarAoBruto(a.rows)[0].roe, X.linhas.PETR4.roe);
});
test('prejuízo sem lucro não ganha preço justo só pelo dividendo (BRAV3 dava R$ 1,24)', () => {
  const D = require('./helpers/macro-teste.cjs'), I = require('../src/analysis/screeners-inteligencia.js'); assert.ok(D); const p = I.precoJustoAcao({ ...lig('BRAV3'), div_liq_ebitda: null, ev_ebitda: null }, {}); assert.equal(p.justo, null); assert.match(p.motivoIndisponivel, /Prejuízo/);
});
