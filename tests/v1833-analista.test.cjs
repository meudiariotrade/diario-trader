'use strict';
/* v1833 — Contas de analista, revisor, previsão cobrável e chance com fonte. Números reais do retrato da prova (CVM até 30/09/2026). */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const R = path.join(__dirname, '..'), A = require('../src/shared/analista-contas-v1833.js'), B = JSON.parse(fs.readFileSync(path.join(R, 'cloudflare/diario-screeners/prova/base.json'), 'utf8'));
const conta = (t, o = {}) => { const a = B.ativos[t]; return A.analisar({ tri: a.tri, cap: a.m.valor_mercado_brl, fcfYield: a.m.fcf_yield, ke: 17.25, inflacao: 5.38, roe: a.m.roe, ...o }); };
const srv = () => import('../cloudflare/diario-screeners/analista-v1833.mjs');

test('origem: as três partes somam a mudança do lucro, em todas as empresas do retrato', () => {
  for (const t of Object.keys(B.ativos)) { const o = conta(t).origem_do_lucro, s = o.efeito_receita_mi + o.efeito_margem_mi + o.efeito_abaixo_da_operacao_mi; assert.ok(Math.abs(s - (o.lucro_agora_mi - o.lucro_antes_mi)) <= 3, t + ' ' + s); }
  assert.match(conta('MOTV3').origem_do_lucro.principal, /abaixo da operação/); assert.match(conta('SMFT3').origem_do_lucro.principal, /receita/); assert.match(conta('RENT3').origem_do_lucro.frase, /partes parecidas/);
});
test('o que o preço embute: WEG depende de crescer, Petrobras desconta queda, Vale usa o lucro normal', () => {
  const w = conta('WEGE3').preco_embute; assert.ok(w.valor_sem_crescer_sobre_preco_pct < 40); assert.ok(w.crescimento_real_embutido_pct > 10);
  const p = conta('PETR4').preco_embute; assert.ok(p.valor_sem_crescer_sobre_preco_pct > 150 && p.queda_real_embutida_pct < -5);
  const v = conta('VALE3'); assert.match(v.preco_embute.lucro_usado, /normal/); assert.match(v.se_errar.lucro_usado, /normal/); assert.ok(v.se_errar.margem_1pp_pct_do_lucro < 10, 'não divide pelo lucro deprimido');
  // crescimento zero: a conta devolve o múltiplo sem crescimento
  const k = (1.1725 / 1.0538) - 1, c = A.crescimentoEmbutido(1 / k, k, 0.3); assert.ok(Math.abs(c.g) < 1e-6);
});
test('sem base, sem conta: banco, trimestre faltando e retorno exigido ausente', () => {
  assert.equal(conta('WEGE3', { banco: true }), null); assert.equal(conta('WEGE3', { tri: B.ativos.WEGE3.tri.slice(0, 7) }), null);
  const q = JSON.parse(JSON.stringify(B.ativos.WEGE3.tri)); q.splice(2, 1); assert.equal(conta('WEGE3', { tri: q }), null, 'buraco nos trimestres');
  const x = conta('WEGE3', { ke: null }); assert.equal(x.preco_embute, null); assert.ok(x.origem_do_lucro);
  const f = A.frases(conta('MOVI3')); assert.deepEqual(Object.keys(f), ['fonte', 'origem_do_lucro', 'repete', 'preco_embute', 'se_errar']); assert.match(f.se_errar, /no máximo/); for (const v of Object.values(f)) assert.ok(v.length < 900 && !/NaN|undefined|null/.test(v), v);
});
test('medidas: chance só quando o mercado traz, e o juro real bate', () => {
  const s = Array.from({ length: 30 }, (_, i) => ({ d: '2026-' + String(6 + Math.floor(i / 10)).padStart(2, '0') + '-' + String(1 + (i % 10)).padStart(2, '0'), v: 4 + i / 30 }));
  const L = A.medidas({ selic: 13.75, ipcaEsperado: 5.38, ipcaEm: '2026-12-24', focusSerie: s, focusAno: '2027', decisoes: [{ banco: 'Copom', data: '2027-01-27', chances: [{ mov_pb: 0, prob: 71 }, { mov_pb: -25, prob: 29 }], fonte: 'Curva de DI da B3' }], ligacoes: [{ id: 'x', frase: 'Conferir: não carregou' }] });
  assert.match(L[0], /7,9% ao ano acima da inflação/); assert.match(L[1], /4,00% em .* → 4,97%/); assert.match(L[2], /manter 71%; corte de 0,25 ponto 29%/); assert.equal(L.length, 3);
  assert.deepEqual(A.medidas({}), []);
});
test('revisor: aponta contradição com a conta e não implica com o parecer certo', async () => {
  const { revisarParecerV1833: rv } = await srv(), e = (t) => ({ ticker: t, contas_de_analista: A.frases(conta(t)) });
  assert.match(rv('VALE3: o lucro subiu forte no ano.', [e('VALE3')])[0], /ele caiu/); assert.match(rv('O mercado embute crescimento alto para PETR4.', [e('PETR4')])[0], /desconta queda/);
  assert.match(rv('AXIA3 está barata com P/L de 6,87.', [e('AXIA3')])[0], /acima do normal/); assert.deepEqual(rv('AXIA3 parece barata com P/L de 6,87, mas parte do lucro veio de fora da operação.', [e('AXIA3')]), []);
  assert.deepEqual(rv('O lucro de VALE3 caiu com a margem. O preço não embute crescimento. Se o lucro subiu no trimestre, é cedo.', [e('VALE3')]), []);
  assert.match(rv('Há 70% de chance de alta.', [], 'margem de 70%')[0], /sem fonte/); assert.deepEqual(rv('Há 71% de chance de manutenção.', [], 'chance embutida: manter 71%'), []);
});
test('previsão: precisa de empresa da rodada e do que provaria o erro', async () => {
  const { normalizarPrevisoesV1833: n } = await srv(), t = new Set(['WEGE3', 'VALE3']);
  const l = n([{ ticker: 'wege3', espera: 'abaixo_do_ibov', prazo_pregoes: 20, porque: 'x', invalida: 'lucro do 4T26 acima de R$ 2 bi' }, { ticker: 'VALE3', espera: 'acima_do_ibov', invalida: '' }, { ticker: 'XPTO3', espera: 'acima_do_ibov', invalida: 'qualquer coisa' }], t);
  assert.equal(l.length, 1); assert.deepEqual([l[0].ticker, l[0].prazo_pregoes], ['WEGE3', 20]);
  const P = require('../src/shared/placar-conselho-v1826.js'), r = P.leituras({ pareceres: [{ id: 'graham', postura: 'favoravel', ativos: ['WEGE3', 'VALE3'], previsoes: [...l, { ticker: 'VALE3', espera: 'sem_vantagem' }] }] }, { WEGE3: 47.27, VALE3: 54.06 }, '2027-01-04');
  assert.deepEqual(r.map((x) => [x.ticker, x.postura, x.prazo]), [['WEGE3', 'desfavoravel', 20]], 'a previsão por empresa vale mais que a postura geral');
});
test('economia: chance sem fonte sai da resposta', async () => {
  const { chancesComFonteV1833: c } = await srv(), x = c([{ nome: 'Base', probabilidade_pct: 60 }, { nome: 'Alta', probabilidade_pct: 29 }, { nome: 'Z', probabilidade_pct: null }], 'Copom, chance embutida: manter 71%; corte 29%. Margem de 60%.');
  assert.deepEqual(x.map((y) => y.probabilidade_pct), [null, 29, null]);
});
test('o parecer recebe as contas da sua lente e o pedido explica como usar', async () => {
  const m = await import('../cloudflare/diario-screeners/conselho-partes-v1831.mjs'), g = await import('../cloudflare/diario-screeners/graham-fundamentos-v1014.mjs');
  const F = g.normalizarFichaAppV1767([{ ticker: 'WEGE3', mercado: 'BR', indicadores: { preco_referencia: 47.27 }, analista: { ...A.frases(conta('WEGE3')), outro: 'não entra' } }]), p = g.aplicarFichaAppV1767([{ ticker: 'WEGE3', market: 'BR', metricas: {}, dados: [] }], F);
  assert.ok(p[0].contas_de_analista.preco_embute); assert.equal(p[0].contas_de_analista.outro, undefined);
  const ctx = { perfis: p, finalistas: [{ ticker: 'WEGE3' }], contextoMacro: { medidas: ['Juro real esperado: 7,9%.'] } }, d = (id) => m.dadosDoConselheiroV1831(id, ctx);
  assert.ok(d('graham').empresas[0].contas_de_analista.preco_embute); assert.equal(d('helmer').empresas[0].contas_de_analista.se_errar, undefined); assert.equal(d('livermore').empresas[0].contas_de_analista, undefined);
  assert.match(m.promptParecerV1831('graham', d('graham')), /CONTAS DE ANALISTA[\s\S]*PREVISÃO QUE DÁ PARA COBRAR/); assert.match(m.promptParecerV1831('schwartz', d('schwartz')), /ECONOMIA MEDIDA/);
  assert.match(m.promptSinteseV1831({ pareceres: [{ id: 'graham', leitura: 'x', revisao: ['WEGE3: erro'] }], empresas: d('graham').empresas }), /PRIMEIRO REVISE[\s\S]*revisao_do_app/);
});
test('módulo entra na página e no offline', () => {
  for (const f of ['src/index.html', 'src/service-worker.js']) assert.match(fs.readFileSync(path.join(R, f), 'utf8'), /src\/shared\/analista-contas-v1833\.js/, f);
});
