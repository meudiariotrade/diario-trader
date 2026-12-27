/* v1754 — Catálogo único dos indicadores de uma empresa: nome, grupo, unidade, explicação e como mostrar.
 * Ficha do ativo, colunas dos Rankings, PDF, comparação e Terminal montam a lista daqui. Indicador novo entra só aqui e no
 * motor (dados-certificados-v1699.js). O número vem sempre da linha certificada; este arquivo não calcula nada. */
(function (root, factory) {
  const api = factory(root); if (typeof module === 'object' && module.exports) module.exports = api; if (root) root.DiarioCatalogo = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (w) {
  'use strict';
  const num = (x) => (x === null || x === undefined || x === '' || typeof x === 'boolean' || !Number.isFinite(Number(x)) ? null : Number(x));
  /* [campo da linha, chave do motor, nome curto, unidade (x vezes, % porcento, r reais, n número), melhor (1 maior, -1 menor, 0 depende), o que é, como ler] */
  const G = [
    ['preco', 'Preço da ação (valuation)', [
      ['pl', 'pl', 'P/L', 'x', -1, 'Quantos anos de lucro o preço paga.', 'Menor é mais barato. Em empresa de ciclo (petróleo, minério), P/L muito baixo costuma ser topo de lucro.'],
      ['pvp', 'pvp', 'P/VP', 'x', -1, 'Preço comparado ao patrimônio por ação.', 'Abaixo de 1 a bolsa paga menos que o patrimônio. Pode ser barato ou empresa com problema.'],
      ['p_receita', 'p_receita', 'P/Receita', 'x', -1, 'Preço comparado à receita por ação.', 'Compare só com o mesmo setor: varejo vive com número baixo.'],
      ['ev_ebitda', 'ev_ebitda', 'EV/EBITDA', 'x', -1, 'Empresa inteira, com a dívida, dividida pela geração operacional.', 'Abaixo de 6 costuma ser barato; acima de 12, caro.'],
      ['ev_ebit', 'ev_ebit', 'EV/EBIT', 'x', -1, 'Como o EV/EBITDA, mas já descontando o desgaste dos equipamentos.', 'Melhor que o EV/EBITDA para indústria e petróleo.'],
      ['p_ebitda', 'p_ebitda', 'P/EBITDA', 'x', -1, 'Preço dividido pelo EBITDA por ação, sem contar a dívida.', 'Se for bem menor que o EV/EBITDA, a empresa tem muita dívida.'],
      ['p_ebit', 'p_ebit', 'P/EBIT', 'x', -1, 'Preço dividido pelo lucro operacional por ação.', 'Menor é mais barato. Compare no mesmo setor.'],
      ['p_ativo', 'p_ativo', 'P/Ativo', 'x', -1, 'Preço dividido por tudo que a empresa tem, por ação.', 'Útil em indústria e banco; pouco útil em tecnologia.'],
      ['p_cap_giro', 'p_cap_giro', 'P/Capital de giro', 'x', 0, 'Preço dividido pela folga de curto prazo por ação.', 'Negativo quer dizer que as contas de até um ano passam do que ela tem para receber no mesmo prazo.'],
      ['lpa', 'lpa', 'Lucro por ação', 'r', 1, 'Lucro de 12 meses que cabe a cada ação.', 'Crescer ano a ano é bom sinal.'],
      ['vpa', 'vpa', 'Patrimônio por ação', 'r', 1, 'Patrimônio que cabe a cada ação.', 'É a base do P/VP e do Graham.']]],
    ['eficiencia', 'Eficiência (margens)', [
      ['margem_bruta', 'margem_bruta', 'Margem bruta', '%', 1, 'O que sobra da venda depois do custo do produto.', 'Margem alta e estável mostra força para definir preço.'],
      ['margem_ebitda', 'margem_ebitda', 'Margem EBITDA', '%', 1, 'Geração operacional a cada R$ 100 vendidos.', 'Compare no mesmo setor.'],
      ['margem_ebit', 'margem_ebit', 'Margem EBIT', '%', 1, 'Lucro da operação a cada R$ 100 vendidos.', 'Já desconta o desgaste dos equipamentos.'],
      ['margem_liquida', 'margem_liquida', 'Margem líquida', '%', 1, 'Lucro final a cada R$ 100 vendidos.', 'Muito acima do normal pode ser ganho que não se repete.'],
      ['giro_ativo', 'giro_ativo', 'Giro do ativo', 'x', 1, 'Quanto a empresa vende por real que ela tem.', 'Varejo ganha no giro; indústria pesada, na margem.']]],
    ['rentabilidade', 'Rentabilidade', [
      ['roe', 'roe', 'ROE', '%', 1, 'Lucro sobre o dinheiro dos sócios.', 'Acima de 15% é bom. Muito alto com muita dívida engana.'],
      ['roic', 'roic', 'ROIC', '%', 1, 'Lucro operacional sobre todo o capital do negócio.', 'Precisa passar do custo do dinheiro para criar valor.'],
      ['roce', 'roce', 'ROCE', '%', 1, 'Lucro operacional sobre o capital de longo prazo, antes do imposto.', 'Leia junto com o ROIC.'],
      ['roa', 'roa', 'ROA', '%', 1, 'Lucro sobre tudo que a empresa tem.', 'Em banco, 1,5% já é bom; na indústria, acima de 5%.'],
      ['f_score', 'f_score', 'F-Score', 'f', 1, 'Nove perguntas de Piotroski sobre lucro, caixa, dívida e eficiência.', '7 ou mais: a empresa melhorou no último ano. 3 ou menos: piorou.']]],
    ['divida', 'Dívida e solidez', [
      ['div_liq_ebitda', 'div_liq_ebitda', 'Dívida líquida ÷ EBITDA', 'x', -1, 'Anos de geração operacional para pagar a dívida.', 'Até 2 é confortável; acima de 3,5 é risco.'],
      ['div_liq_ebit', 'div_liq_ebit', 'Dívida líquida ÷ EBIT', 'x', -1, 'A mesma conta com o lucro operacional.', 'Mais dura que a do EBITDA.'],
      ['div_liq_pl', 'div_liq_pl', 'Dívida líquida ÷ patrimônio', 'x', -1, 'Dívida, já sem o caixa, para cada real dos sócios.', 'Acima de 1 pede atenção. Negativo: tem mais caixa que dívida.'],
      ['div_bruta_pl', 'div_bruta_pl', 'Dívida bruta ÷ patrimônio', 'x', -1, 'Toda a dívida para cada real dos sócios.', 'Menor é mais seguro.'],
      ['liq_corrente', 'liq_corrente', 'Liquidez corrente', 'x', 1, 'O que entra em até um ano dividido pelo que vence em até um ano.', 'Abaixo de 1, as contas do ano passam dos recebimentos. Setor de caixa diário aguenta.'],
      ['pl_ativo', 'pl_ativo', 'Patrimônio ÷ ativos', 'x', 1, 'Quanto da empresa é dos sócios.', 'Maior é mais sólido. Banco trabalha com número baixo.'],
      ['passivo_ativo', 'passivo_ativo', 'Passivos ÷ ativos', 'x', -1, 'Quanto da empresa é financiado por terceiros.', 'Menor é mais sólido.']]],
    ['caixa', 'Caixa e dividendos', [
      ['fcf_yield', 'fcf_yield', 'Caixa livre ÷ valor de mercado', '%', 1, 'Caixa que sobra depois do investimento, comparado ao preço.', 'Acima de 8% é forte.'],
      ['conversao_caixa', 'conversao', 'Caixa ÷ lucro', 'x', 1, 'Quanto do lucro virou caixa.', 'Perto de 1 ou mais é lucro de verdade; abaixo de 0,6 pede conferência.'],
      ['dy', 'dividend_yield', 'Dividendo anunciado', '%', 1, 'Proventos com data com em 12 meses, sobre o preço.', 'Pode incluir pagamento que não se repete.'],
      ['dyPago', 'dividendo_pago', 'Dividendo pago', '%', 1, 'O que saiu do caixa em 12 meses, sobre o preço.', 'É o que a nota usa.'],
      ['payout', 'payout', 'Payout', '%', 0, 'Parte do lucro que virou provento.', 'De 25% a 80% é saudável; acima de 100% não se sustenta.']]],
    ['crescimento', 'Crescimento', [
      ['cresc_receita_12m', 'cresc_receita', 'Receita em 12 meses', '%', 1, 'Receita dos 4 últimos trimestres contra os 4 anteriores.', 'Crescer mais que a inflação é crescer de verdade.'],
      ['cresc_lucro_12m', 'cresc_lucro', 'Lucro em 12 meses', '%', 1, 'Lucro dos 4 últimos trimestres contra os 4 anteriores.', 'Salto muito grande costuma vir de ano ruim antes.'],
      ['cagr5_receita', 'cagr5_receita', 'Receita em 5 anos', '%', 1, 'Média por ano nos 5 últimos balanços anuais.', 'Mostra a tendência longa.'],
      ['cagr5_lucro', 'cagr5_lucro', 'Lucro em 5 anos', '%', 1, 'Média por ano nos 5 últimos balanços anuais.', 'Muito alto pode ser só o primeiro ano que foi fraco.']]],
  ];
  const ALIAS = { dy: ['dy', 'dividend_yield'], dyPago: ['dyPago', 'dividendo_pago'], payout: ['payout', 'payout_implicito'], cresc_lucro_12m: ['cresc_lucro_12m', 'g1'], conversao_caixa: ['conversao_caixa'], div_liq_ebitda: ['div_liq_ebitda', 'net_debt_ebitda'] };
  const GRUPOS = Object.freeze(G.map(([id, nome, itens]) => Object.freeze({ id, nome, itens: Object.freeze(itens.map(([k, motor, nm, u, melhor, oque, ler]) => Object.freeze({ k, motor, nome: nm, u, melhor, oque, ler }))) })));
  const ITENS = Object.freeze(GRUPOS.flatMap((g) => g.itens)), POR = new Map(ITENS.map((x) => [x.k, x]));
  const valor = (row, k) => { for (const c of ALIAS[k] || [k]) { const v = num(row?.[c]) ?? num(row?.raw?.[c]); if (v != null) return v; } return null; };
  const nf = (v, c) => v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }).replace(/^-/, '−');
  function formata(u, v, de, casas) { v = num(v); if (v == null) return '—'; return u === '%' ? nf(v, casas ?? (Math.abs(v) >= 100 ? 0 : 1)) + '%' : u === 'r' ? 'R$ ' + nf(v, 2) : u === 'f' ? nf(v, 0) + ' de ' + (num(de) || 9) : u === 'x' ? nf(v, 2) + 'x' : nf(v, 2); }
  const fiscal = (row) => row?.fiscal || row?.raw?.fiscal || null;
  /** Por que não há número: 'na' não se aplica, 'conf' em conferência, 'cob' falta dado. */
  function motivo(row, item) { const f = fiscal(row); return f?.mot?.[item.motor] || f?.mot?.tudo || ''; }
  function situacao(row, item) { const f = fiscal(row); return f?.st?.[item.motor] || (f?.st?.tudo ? 'unica' : 'ok'); }
  /** Tudo pronto para mostrar: [{id, nome, itens:[{...item, v, texto, motivo, st}]}]. */
  function ficha(row, casas) { return GRUPOS.map((g) => ({ id: g.id, nome: g.nome, itens: g.itens.map((x) => { const v = valor(row, x.k), st = situacao(row, x); return { ...x, v, texto: v == null ? (st === 'na' ? 'Não se aplica' : st === 'conf' ? 'Em conferência' : 'Sem dado') : formata(x.u, v, row?.f_score_de ?? row?.raw?.f_score_de, casas), motivo: v == null ? motivo(row, x) : '', st }; }) })); }
  /** Pares [nome, texto] só do que tem número: PDF e Terminal. */
  const pares = (row, casas) => ficha(row, casas).flatMap((g) => g.itens.filter((x) => x.v != null).map((x) => [x.nome, x.texto]));
  const formula = (x) => w?.DiarioFiscal?.FORMULAS?.[x.motor] || '';
  return Object.freeze({ GRUPOS, ITENS, item: (k) => POR.get(k) || null, valor, formata, ficha, pares, motivo, situacao, formula });
});
