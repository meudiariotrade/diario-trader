/* v1704 — Preço justo das ações dos EUA, só com balanço oficial da SEC e o juro do dia.
 * Empresa: caixa livre para o acionista (operações − investimento − remuneração em ações), 5 anos crescendo, 5 anos perdendo ritmo e perpetuidade.
 * Banco e seguradora: P/VP justificado = (ROE − g) ÷ (Ke − g).
 * Sem base para a conta (prejuízo, caixa negativo, REIT, menos de 3 anos, sem juro do dia): não há número, há o motivo.
 * Também responde ao contrário: que crescimento o preço de hoje já embute. Funções puras, sem rede e sem DOM. */
(function (root, factory) {
  const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; if (root) root.DiarioPrecoJustoEUA = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const num = (x) => (x === null || x === undefined || x === '' || typeof x === 'boolean' || !Number.isFinite(Number(x)) ? null : Number(x)), r2 = (x) => (x == null ? null : Math.round(x * 100) / 100);
  const PREMISSAS = Object.freeze({ premio: 4.5, perp: 2.5, perpBanco: 3, tetoCresc: 15, anos: 5, anosQueda: 5 });
  const mediana = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null; };
  const nao = (motivo) => ({ justo: null, motivo });
  /** Valor hoje do caixa que sobra para o acionista. g e ke em %. */
  function descontar(base, g, ke, P = PREMISSAS) {
    const k = ke / 100, p = P.perp / 100; if (!(k > p)) return null; let f = base, v = 0; const n = P.anos + P.anosQueda;
    for (let i = 1; i <= n; i++) { const gi = i <= P.anos ? g / 100 : g / 100 + (p - g / 100) * (i - P.anos) / P.anosQueda; f *= 1 + gi; v += f / (1 + k) ** i; }
    return v + f * (1 + p) / (k - p) / (1 + k) ** n;
  }
  /** Crescimento dos 5 primeiros anos que faz a conta dar exatamente o valor pedido. */
  function embutido(base, alvo, ke) { let a = -30, b = 60; if (!(descontar(base, a, ke) < alvo)) return a; if (!(descontar(base, b, ke) > alvo)) return b; for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (descontar(base, m, ke) < alvo) a = m; else b = m; } return (a + b) / 2; }
  /** ficha: fichaUS do Fiscal. o: { preco, us10y (% ao ano), sbc (opcional) }. */
  function calcular(ficha, o = {}) {
    const F = ficha, px = num(o.preco), jur = num(o.us10y); if (!F?.ate) return nao('Sem balanço de 12 meses da SEC'); if (jur == null || jur <= 0 || jur > 15) return nao('Sem o juro americano de 10 anos conferido');
    if ((F.moeda || 'USD') !== 'USD') return nao('Balanço em outra moeda');
    const sic = num(F.sic), ac = num(F.acoes_ok) ?? num(F.acoes), ke = r2(jur + PREMISSAS.premio); if (!(ac > 0)) return nao('Sem número de ações conferido');
    if (sic === 6798) return nao('Fundo imobiliário (REIT) se mede por FFO, não por caixa livre');
    const mg = (v) => (px > 0 ? r2((v / px - 1) * 100) : null), fora = (v) => px > 0 && (v > px * 3 || v < px * 0.05);
    if (!F.fin && sic >= 6200 && sic < 6300) return nao('Corretora ou gestora: o caixa das operações mistura dinheiro de clientes');
    if (F.fin) {
      const pl = num(F.plc) ?? num(F.pl), luc = num(F.lucc); if (!(pl > 0) || !(luc > 0)) return nao('Prejuízo ou patrimônio negativo em 12 meses');
      const roe = luc / pl * 100, g = PREMISSAS.perpBanco, vpa = pl / ac; if (roe <= g) return nao('Retorno sobre o patrimônio menor que o crescimento eterno');
      const conta = (R, K) => Math.min(6, Math.max(0, (R - g) / (K - g))) * vpa, justo = conta(roe, ke); if (roe > 40 || fora(justo)) return nao('Retorno fora do comum: a conta de banco não serve');
      return { justo: r2(justo), pess: r2(conta(roe * 0.85, ke + 1)), otim: r2(conta(roe * 1.1, ke - 0.5)), margem: mg(justo), metodo: 'P/VP justificado', ke, juro: jur, roe: r2(roe), pvpJusto: r2(justo / vpa), g, ate: F.ate };
    }
    const A = (F.anos || []).filter((a) => num(a.rec) > 0 && num(a.fcl) != null).slice(-4), rec = num(F.rec), fco = num(F.fco), cx = num(F.capex); if (!(rec > 0) || fco == null || cx == null) return nao('Sem caixa livre de 12 meses');
    if (A.length < 3) return nao('Menos de 3 anos de caixa livre'); const sbc = num(o.sbc) ?? num(F.sbc) ?? 0, hoje = fco - cx - sbc; if (hoje <= 0) return nao('Caixa livre negativo em 12 meses, já descontada a remuneração em ações');
    /* Margem normalizada: mediana de 12 meses e dos últimos exercícios, para um ano fora da curva não virar regra. A remuneração em ações sai de todos. */
    const m = mediana([hoje / rec, ...A.slice(-3).map((a) => a.fcl / a.rec - sbc / rec)]), base = m * rec; if (!(base > 0)) return nao('Caixa livre normal negativo');
    const p0 = A[0], ult = A.at(-1), n = ult.a - p0.a, cagr = n > 0 ? ((ult.rec / p0.rec) ** (1 / n) - 1) * 100 : null, doze = num(o.cresc) , cand = [cagr, doze].filter((x) => x != null); if (!cand.length) return nao('Sem histórico de receita');
    const g = Math.max(0, Math.min(PREMISSAS.tetoCresc, ...cand)), porAcao = (b, gg, K) => descontar(b, gg, K) / ac, justo = porAcao(base, g, ke); if (fora(justo)) return nao('Resultado fora da faixa aceita (mais de 3 vezes ou menos de 5% do preço)');
    return { justo: r2(justo), pess: r2(porAcao(base * 0.9, g / 2, ke + 1)), otim: r2(porAcao(base * 1.1, Math.min(20, g * 1.3 + 1), ke - 0.5)), margem: mg(justo), metodo: 'Caixa descontado', ke, juro: jur, g: r2(g), base: Math.round(base), margemCaixa: r2(m * 100), sbc, embute: px > 0 ? r2(embutido(base, px * ac, ke)) : null, ate: F.ate };
  }
  /** Linha do app → preço justo, com a ficha, o preço e o juro que o app já tem. */
  function deLinha(row, preco) {
    const w = typeof window !== 'undefined' ? window : globalThis, D = w.DiarioDados, tk = String(row?.ticker || '').toUpperCase(), j = D?.macro?.us10y; let t = null; try { t = typeof j === 'function' ? j() : j; } catch { /* sem juro */ }
    return calcular(D?.fichaFiscalUS?.(tk) || null, { preco: preco ?? row?.preco_referencia ?? row?.preco, us10y: t?.v, cresc: row?.cresc_receita_12m });
  }
  const br = (x, c = 2) => Number(x).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
  /** Uma frase com a conta, para a ficha e o PDF. */
  function explica(v) {
    if (v.justo == null) return v.motivo + '.'; const ke = 'Desconto de ' + br(v.ke, 1) + '% ao ano (juro americano de 10 anos ' + br(v.juro, 2) + '% + ' + br(PREMISSAS.premio, 1) + '% de prêmio)';
    if (v.metodo === 'P/VP justificado') return 'P/VP justificado: (ROE ' + br(v.roe, 1) + '% − ' + v.g + '%) ÷ (' + br(v.ke, 1) + '% − ' + v.g + '%) = ' + br(v.pvpJusto, 2) + 'x o patrimônio. ' + ke + '.';
    return 'Caixa livre normal de ' + br(v.margemCaixa, 1) + '% da receita' + (v.sbc > 0 ? ', já sem a remuneração em ações' : '') + ', crescendo ' + br(v.g, 1) + '% ao ano por 5 anos, perdendo ritmo por mais 5 até ' + br(PREMISSAS.perp, 1) + '%. ' + ke + '.' + (v.embute == null ? '' : ' O preço de hoje só se paga se o caixa ' + (v.embute >= 0 ? 'crescer ' : 'cair ') + br(Math.abs(v.embute), 1) + '% ao ano por 5 anos.');
  }
  return Object.freeze({ PREMISSAS, calcular, descontar, embutido, deLinha, explica });
});
