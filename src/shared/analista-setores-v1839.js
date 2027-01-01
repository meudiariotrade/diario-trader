/* v1839 — Contas de analista por setor: bancos e seguradoras (Brasil e EUA), empresas dos EUA (SEC) e o efeito medido do dólar
 * e das commodities. Mesmo formato de analista-contas-v1833.js: origem do lucro, o que se repete, o que o preço embute, quanto
 * muda se errar. Bancos e seguradoras usam o balanço anual (guia-setor-*.json); o que não está nos dados não é estimado. */
;(function (root, factory) { const A = typeof module === 'object' && module.exports ? require('./analista-contas-v1833.js') : root.DiarioAnalistaContas; const api = factory(A?.pecas, A); if (typeof module === 'object' && module.exports) module.exports = api; else root.DiarioAnalistaSetores = api; })(typeof window !== 'undefined' ? window : globalThis, function (P, A) {
  'use strict';
  const { num, r1, nf, din, sg, mi, soma, seguidos, mediana, origemDe, embute, comMoeda } = P;
  /* Imposto sobre o lucro: banco 45% e seguradora 40% no Brasil (IRPJ + CSLL); EUA 21%. Premissa dita na frase. */
  const IMP = Object.freeze({ bancoBR: 0.45, seguroBR: 0.4, us: 0.21 }), M = 1e6, META_FED = 2;
  const anos = (e) => Object.keys(e?.a || {}).filter((y) => /^20\d\d$/.test(y)).sort(), ok = (v) => num(v) != null;
  const serie = (e, f) => anos(e).map((y) => [y, f(e.a[y])]).filter((x) => ok(x[1]));
  const ultimos2 = (e) => { const a = anos(e), y = a.at(-1), z = a.at(-2); return y && +y - +z === 1 ? [y, z, e.a[y], e.a[z]] : null; };
  const pc = (v, c = 1) => nf(v, c) + '%';
  const limpa = (o) => { const { _, _n, ...r } = o; return r; };
  /** Lucro de 12 meses e o de 12 meses antes, dos trimestres; sem eles, o do ano fechado. */
  function lucro(e, tri) {
    const T = Array.isArray(tri) ? tri : [], L1 = seguidos(T, 4) ? soma(T, 'luc', 0) : null, L0 = seguidos(T, 8) ? soma(T, 'luc', 4) : null, u = ultimos2(e);
    if (L1 != null) return { L1, L0, rot: 'Lucro de 12 meses', ate: T[0].t };
    return u && ok(u[2].luc) ? { L1: u[2].luc * M, L0: ok(u[3].luc) ? u[3].luc * M : null, rot: 'Lucro do ano', ate: u[0] + '-12-31' } : null;
  }
  const abre = (l) => l.rot + ': ' + (l.L0 != null ? din(l.L0) + ' → ' + din(l.L1) + ' (' + sg(l.L1 - l.L0) + ')' : din(l.L1)) + '. ';

  /** e: empresa do guia do setor; x: {tri, cap, ke, inflacao, roe, us}. */
  function banco(e, x = {}) {
    const l = lucro(e, x.tri), u = ultimos2(e); if (!l || !u) return null; const [y, z, a, b] = u, t = x.us ? IMP.us : IMP.bancoBR, out = {};
    const custo = serie(e, (v) => (v.pdd > 0 && v.cart > 0 ? (v.pdd / v.cart) * 100 : null)).slice(-8), C = custo.map((c) => c[1]), tem = custo.length >= 4 && custo.at(-1)[0] === y, med = tem ? mediana(C) : null;
    let f = abre(l);
    if (a.pdd > 0 && b.pdd > 0 && ok(a.luc) && ok(b.luc)) { const ef = -(a.pdd - b.pdd) * (1 - t) * M, resto = (a.luc - b.luc) * M - ef; out.efeito_calote_mi = mi(ef); out.efeito_resto_mi = mi(resto); f += 'No ano de ' + y + ', contra ' + z + ', o gasto com calote foi de ' + din(b.pdd * M) + ' para ' + din(a.pdd * M) + ': depois do imposto, ' + sg(ef) + ' no lucro. Todo o resto do banco (margem com juros, tarifas, despesas) somou ' + sg(resto) + '. '; }
    if (a.nii > 0 && b.nii > 0) f += 'Ganho com juros: ' + din(b.nii * M) + ' → ' + din(a.nii * M) + '. ';
    const R = []; let normal = null;
    if (e.bacen && ok(e.bacen.calote)) R.push('Atraso acima de 90 dias: ' + pc(e.bacen.calote, 2) + ' da carteira em ' + e.bacen.data + ' (Banco Central).');
    if (tem) {
      const c = C.at(-1); out.custo_do_credito_pct = r1(c); out.custo_normal_pct = r1(med); const dif = (c - med) / 100 * a.cart * (1 - t) * M;
      R.push('Gasto com calote: ' + pc(c) + ' da carteira em ' + y + ', contra mediana de ' + pc(med) + ' em ' + custo.length + ' anos. ' + (c > med * 1.25 ? 'Está acima do normal: se voltar à mediana, o lucro sobe cerca de ' + din(dif) + '; se for o novo normal, o lucro atual é o que fica.' : c < med * 0.8 ? 'Está abaixo do normal: se voltar à mediana, o lucro cai cerca de ' + din(-dif) + '.' : 'Está perto do normal.'));
      if (ok(a.luc) && l.L1 + dif > 0) normal = l.L1 + dif;
    }
    if (a.prov > 0 && a.cart > 0) R.push('Reserva para calote: ' + pc((a.prov / a.cart) * 100) + ' da carteira em ' + y + '.');
    if (a.nie > 0 && a.rec > 0) { const ef = (v) => (v.nie / v.rec) * 100; R.push('De cada 100 de receita, ' + nf(ef(a), 0) + ' pagam a estrutura' + (b.nie > 0 && b.rec > 0 ? ' (eram ' + nf(ef(b), 0) + ' em ' + z + ')' : '') + '.'); }
    const er = a.cart > 0 && l.L1 > 0 ? (a.cart * 0.01 * (1 - t) * M) / l.L1 * 100 : null;
    return { v: 1839, tipo: 'banco', fonte: 'Conta do app · ' + (x.us ? 'SEC' : 'CVM e Banco Central') + ', ' + (/12/.test(l.rot) ? '12 meses' : 'ano fechado') + ' até ' + l.ate, origem_do_lucro: { ...out, frase: f.trim() }, repete: R.length ? { frase: R.join(' ') } : null,
      preco_embute: embute(num(x.cap), l.L1, normal < l.L1 ? normal : null /* só o lado prudente: calote alto pode ser o novo normal */, num(x.ke), num(x.inflacao), x.roe, 'com o gasto de calote normal'), se_errar: er ? { custo_credito_1pp_pct_do_lucro: r1(er), frase: '1 ponto a mais de calote sobre a carteira (' + din(a.cart * M) + ') tira ' + nf(er, 0) + '% do lucro, já com imposto de ' + nf(t * 100, 0) + '%.' } : null };
  }

  /** Porcentagem do prêmio que vira sinistro. Fora de 30% a 130%, o dado da empresa não é o sinistro total: fica de fora. */
  const sini = (v) => { const s = v.prem > 0 && v.sin > 0 ? (v.sin / v.prem) * 100 : null; return s != null && s >= 15 && s <= 130 ? s : null; };
  function seguradora(e, x = {}) {
    const l = lucro(e, x.tri), u = ultimos2(e); if (!l || !u) return null; const [y, z, a, b] = u, t = x.us ? IMP.us : IMP.seguroBR, out = {}, R = [];
    /* Custo total do seguro sobre a receita de seguro: no Brasil, da DFP (rcs e dcs); nos EUA, sinistro + comissão + despesa sobre prêmio. */
    const total = (v) => (v.rcs > 0 && v.dcs > 0 ? [(v.dcs / v.rcs) * 100, v.rcs] : x.us && sini(v) >= 30 && v.aqc > 0 && v.adm > 0 ? [((v.sin + v.aqc + v.adm) / v.prem) * 100, v.prem] : null), c1 = total(a), c0 = total(b);
    let f = abre(l), er = null;
    if (c1 && c0 && ok(a.luc) && ok(b.luc)) {
      const ef = ((c0[0] - c1[0]) / 100) * c1[1] * (1 - t) * M, resto = (a.luc - b.luc) * M - ef; out.efeito_custo_do_seguro_mi = mi(ef); out.efeito_resto_mi = mi(resto);
      f += 'Em ' + y + ', de cada 100 de receita de seguro, ' + nf(c1[0]) + ' foram sinistros e custos do seguro (eram ' + nf(c0[0]) + ' em ' + z + '): depois do imposto, ' + sg(ef) + ' no lucro. O resto (crescimento, aplicações e outros negócios) somou ' + sg(resto) + '.';
      const S = serie(e, (v) => total(v)?.[0]).slice(-8); if (S.length >= 4) { const m = mediana(S.map((s) => s[1])); R.push('Custo do seguro de ' + pc(c1[0]) + ' contra mediana de ' + pc(m) + ' em ' + S.length + ' anos.' + (c1[0] < m - 3 ? ' Está melhor que o normal: sinistro baixo costuma voltar.' : c1[0] > m + 3 ? ' Está pior que o normal.' : '')); }
      if (l.L1 > 0) er = { frase: '1 ponto a mais de custo do seguro tira ' + nf((c1[1] * 0.01 * (1 - t) * M) / l.L1 * 100) + '% do lucro, já com imposto de ' + nf(t * 100, 0) + '%.' };
    }
    if (e.susep?.a) { const S = Object.entries(e.susep.a).sort().map(([k, v]) => [k, sini(v), v.prem]).filter((s) => s[1] != null).slice(-8); if (S.length >= 4) { const [k, s, p] = S.at(-1), q = S.at(-2), m = mediana(S.map((w) => w[1])); R.unshift(e.susep.nome + ' (SUSEP): em ' + k + ', ' + nf(s) + ' de cada 100 de prêmio foram para sinistro, contra ' + nf(q[1]) + ' no ano anterior e mediana de ' + nf(m) + ' em ' + S.length + ' anos; prêmio de ' + din(p * M) + ' (' + (p >= q[2] ? '+' : '−') + pc(Math.abs(p / q[2] - 1) * 100) + ').' + (s < m - 3 ? ' Sinistro abaixo do normal ajuda o lucro de agora e pode voltar.' : '')); } }
    else if (sini(a) >= 30 && !c1) R.push('Em ' + y + ', ' + nf(sini(a)) + ' de cada 100 de prêmio foram para sinistro' + (sini(b) >= 30 ? ' (eram ' + nf(sini(b)) + ' em ' + z + ')' : '') + '.');
    return { v: 1839, tipo: 'seguradora', fonte: 'Conta do app · ' + (x.us ? 'SEC' : 'CVM e SUSEP') + ', ' + (/12/.test(l.rot) ? '12 meses' : 'ano fechado') + ' até ' + l.ate, origem_do_lucro: { ...out, frase: f.trim() }, repete: R.length ? { frase: R.join(' ') } : null, preco_embute: embute(num(x.cap), l.L1, null, num(x.ke), num(x.inflacao), x.roe), se_errar: er };
  }

  /** Empresa comum dos EUA. e: guia-setor-eua (anos, US$ mi); s: sec-12m (12 meses, US$). */
  function empresaUS(e, s, x = {}) {
    const u = ultimos2(e); if (!u || !s) return null; const [y, z, a, b] = u; if (![a.rec, b.rec, a.luc, b.luc].every(ok) || !(a.rec > 0) || !(b.rec > 0)) return null;
    const o = !ok(a.ebit) || !ok(b.ebit) ? { frase: 'Lucro do ano fiscal de ' + y + ', contra ' + z + ': ' + din(b.luc * M) + ' → ' + din(a.luc * M) + ' (' + sg((a.luc - b.luc) * M) + '). Receita ' + din(b.rec * M) + ' → ' + din(a.rec * M) + '. A empresa não publica o resultado da operação na SEC: não dá para separar margem do resto.' } : origemDe({ R1: a.rec * M, R0: b.rec * M, E1: a.ebit * M, E0: b.ebit * M, L1: a.luc * M, L0: b.luc * M }, y, 'Lucro do ano fiscal de ' + y + ', contra ' + z), L = num(s.lucc) ?? num(s.luc), R = num(s.rec), F = [], out = {}; let normal = null;
    const mg = serie(e, (v) => (v.rec > 0 && ok(v.luc) ? v.luc / v.rec : null)).slice(-8).map((v) => v[1]); if (L != null && R > 0) { F.push('Nos 12 meses até ' + s.ate.split('-').reverse().join('/') + ', lucro de ' + din(L) + ' com receita de ' + din(R) + '.'); if (mg.length >= 5) { const m = mediana(mg), n = m * R; out.margem_normal_pct = r1(m * 100); out.margem_agora_pct = r1((L / R) * 100); if (n > 0) { normal = n; F.push('Margem de ' + pc((L / R) * 100) + ', contra mediana de ' + pc(m * 100) + ' em ' + mg.length + ' anos: o lucro é ' + nf(L / n, 2) + ' vez o normal.'); } } }
    const fcf = ok(s.fco) && ok(s.capex) ? s.fco - s.capex : null; if (fcf != null && L > 0) F.push(fcf < 0 ? 'O caixa livre foi negativo (' + din(fcf) + ').' : 'De cada US$ 1,00 de lucro, US$ ' + nf(fcf / L, 2) + ' viraram caixa livre.'); if (s.sbc > 0 && L > 0 && s.sbc / L > 0.1) F.push('Pagamento em ações aos funcionários: ' + din(s.sbc) + ', ou ' + nf((s.sbc / L) * 100, 0) + '% do lucro; é custo real, pago com diluição.');
    const er = R > 0 && L > 0 ? { frase: '1 ponto a menos de margem na operação tira ' + nf((R * 0.01 * (1 - IMP.us)) / L * 100) + '% do lucro de 12 meses.' + (ok(s.div) && ok(s.cx) ? (s.div > s.cx ? ' 1 ponto a mais de juro tira no máximo ' + nf(((s.div - s.cx) * 0.01 * (1 - IMP.us)) / L * 100) + '% (dívida líquida de ' + din(s.div - s.cx) + ', como se toda vencesse já).' : ' Tem mais caixa do que dívida.') : '') } : null;
    return { v: 1839, tipo: 'empresa dos EUA', fonte: 'Conta do app · SEC, ano fiscal de ' + y + ' e 12 meses até ' + s.ate, origem_do_lucro: limpa(o), repete: F.length ? { ...out, frase: F.join(' ') } : null, preco_embute: L != null ? embute(num(x.cap), L, normal, num(x.ke), num(x.inflacao), x.roe, 'normal (margem mediana de ' + mg.length + ' anos)') : null, se_errar: er };
  }

  /** Efeito medido. j: sensibilidade-ativos.json. Sem ligação firme, diz isso: silêncio faria a IA supor. */
  function cambio(j, tk, mk = 'BR') {
    const l = j?.ativos?.[tk]; if (!Array.isArray(l) || !j.forcas?.[mk]) return null; const N = j.forcas[mk], bolsa = mk === 'US' ? 'S&P 500' : 'Ibovespa';
    if (!l.length) return { itens: [], frase: 'Medido em 5 anos: nenhuma ligação firme da ação com o dólar, o petróleo ou as commodities do setor, descontado o ' + bolsa + '. Não afirme que ela ganha ou perde com eles sem outra prova.' };
    return { itens: l, frase: 'Medido em ' + l[0][3] + ' semanas até ' + String(j.resumo?.[mk]?.ate || '').split('-').reverse().join('/') + ', com o ' + bolsa + ' parado: ' + l.map(([id, b]) => 'alta de 10% em ' + (N[id] || id) + ' costumou vir com ' + (b > 0 ? 'alta' : 'queda') + ' de ' + nf(Math.abs(b) * 10) + '% na ação').join('; ') + '. É o efeito no preço da ação, não no lucro, e o passado não garante que se repita.' };
  }
  /** x: {guia, tri, sec, cap, ke, inflacao, roe, us}. Escolhe a conta do setor; null quando não há base. */
  function analisar(x) {
    const e = x?.guia, g = e?.g; if (!e) return null;
    return comMoeda(x.us ? 'US$ ' : 'R$ ', () => { const a = g === 'bancos' ? banco(e, x) : g === 'seguros' ? seguradora(e, x) : x.us && g !== 'reits' ? empresaUS(e, x.sec, x) : null; if (a && x.us && a.preco_embute) a.preco_embute = { ...a.preco_embute, frase: a.preco_embute.frase.replace('inflação esperada de ' + nf(num(x.inflacao)) + '%', 'inflação de ' + nf(num(x.inflacao)) + '% (meta do Fed)') }; return a; });
  }
  return Object.freeze({ VERSAO: 1839, META_FED, IMP, analisar, banco, seguradora, empresaUS, cambio });
});
