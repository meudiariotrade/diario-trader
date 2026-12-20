/* v1520 — Motor Central de Contexto Macroeconômico.
 * Consolida leituras já carregadas em memória (juros, inflação, câmbio, liquidez global,
 * ciclo econômico, abertura EWZ/DXY e cripto) sem disparar chamadas de rede duplicadas. */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.DiarioMacroContext = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';

  const fin = (v) => (v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);

  function snapshot(deps = {}) {
    let mf = deps.macroFiscal || w.DiarioMacroFiscal || {};
    try { if (typeof mf === 'function') mf = mf() || {}; } catch { mf = {}; } // v1637: função ou objeto
    const liq = deps.liquidez || (typeof w.DiarioLiquidezSistemica?.estado === 'function' ? w.DiarioLiquidezSistemica.estado() : null) || {};
    const cicloBR = deps.cicloBR || (typeof w.DiarioCicloEconomico?.atual === 'function' ? w.DiarioCicloEconomico.atual('BR') : null) || null;
    const cicloUS = deps.cicloUS || (typeof w.DiarioCicloEconomico?.atual === 'function' ? w.DiarioCicloEconomico.atual('US') : null) || null;
    const mg = deps.macroGlobal || (typeof w.DiarioMacroGlobal?.resumo === 'function' ? w.DiarioMacroGlobal.resumo() : null) || {};
    const term = deps.termometro || (typeof w.TermometroAbertura670?.resumo === 'function' ? w.TermometroAbertura670.resumo() : null) || null;

    // v1652: Selic, IPCA 12 m, juro real (Fisher) e Treasury 10 anos vêm do módulo central (DiarioDados.macro),
    // os mesmos de todas as telas. Os campos antigos (mf.selic, mf.ipca, mf.us10y, DiarioMacroGlobal.resumo)
    // não existiam e davam sempre null; ficam só como reserva.
    const D = deps.dados || w.DiarioDados || null;
    const cv = (nome) => { try { const x = D?.macro?.[nome]?.(); return fin(x?.v); } catch { return null; } };
    const selic = cv('selic') ?? fin(mf.selic ?? mf.selicPct ?? mf.brasil?.selic_meta?.valor ?? mg.selic);
    const ipca = cv('ipca12') ?? fin(mf.ipca ?? mf.ipca12m ?? mf.brasil?.ipca_12m?.valor ?? mg.ipca);
    const juroRealBR = cv('juroReal') ?? fin(mf.juroRealPct ?? mf.ntnbReal ?? (selic != null && ipca != null ? ((1 + selic / 100) / (1 + ipca / 100) - 1) * 100 : null));
    const us10y = cv('us10y') ?? fin(mf.us10y ?? mg.us10y ?? liq.us10y);
    const dxy = fin(mg.dxy ?? term?.dxy);
    const ewzD1 = fin(term?.ewzD1 ?? mg.ewzD1);
    const hyOas = fin(liq.hy_oas ?? liq.hyOas);
    const rrp = fin(liq.fed_rrp ?? liq.rrp);
    const srf = fin(liq.fed_repo ?? liq.srf);

    const sinais = [selic, ipca, juroRealBR, us10y, dxy, ewzD1, hyOas, cicloBR?.fase || null, cicloUS?.fase || null];
    const preenchidos = sinais.filter((x) => x !== null).length;
    const coberturaPct = Math.round((preenchidos / sinais.length) * 100);

    // Classificação determinística do regime macro
    let estressePts = 0;
    const alertas = [];
    if (juroRealBR != null && juroRealBR >= 6.5) { estressePts += 1; alertas.push(`Juro real BR elevado (${juroRealBR.toFixed(1)}% a.a.) pressiona múltiplos.`); }
    if (us10y != null && us10y >= 4.5) { estressePts += 1; alertas.push(`Treasury 10Y em ${us10y.toFixed(2)}% aperta valuation global.`); }
    if (hyOas != null && hyOas >= 4.5) { estressePts += 2; alertas.push(`Spread High Yield (${hyOas.toFixed(2)}%) em zona de estresse de crédito.`); }
    if (srf != null && srf >= 10) { estressePts += 2; alertas.push(`Uso emergencial de Repo do Fed (US$ ${srf.toFixed(1)} bi) indica aperto de liquidez.`); }
    if (rrp != null && rrp < 50) { estressePts += 1; alertas.push(`Colchão ON RRP baixo (US$ ${rrp.toFixed(0)} bi) reduz amortecedor de liquidez.`); }
    if (cicloBR?.fase === 'contracao' || cicloUS?.fase === 'contracao') { estressePts += 1; alertas.push('Ciclo econômico em fase de contração.'); }

    const regime = coberturaPct < 25
      ? 'Indefinido (cobertura insuficiente)'
      : estressePts >= 4 ? 'Estresse Sistêmico'
      : estressePts >= 2 ? 'Cautela / Aperto'
      : (cicloBR?.fase === 'expansao' || cicloUS?.fase === 'expansao') && estressePts === 0 ? 'Risk-On (Expansão)'
      : 'Neutro / Seletivo';

    const confianca = coberturaPct >= 65 ? 'alta' : coberturaPct >= 35 ? 'media' : 'baixa';
    const limitacoes = [];
    if (coberturaPct < 65) limitacoes.push(`Cobertura macro em ${coberturaPct}% — parte das séries ainda não foi carregada nesta sessão.`);
    if (!cicloBR?.fase && !cicloUS?.fase) limitacoes.push('Fase do ciclo econômico ainda não carregada.');

    const resumoCurto = [
      `Regime: ${regime}`,
      juroRealBR != null ? `Juro real BR ${juroRealBR.toFixed(1)}%` : null,
      selic != null ? `Selic ${selic.toFixed(2)}%` : null,
      us10y != null ? `US10Y ${us10y.toFixed(2)}%` : null,
      cicloBR?.nome ? `Ciclo BR: ${cicloBR.nome}` : null,
      cicloUS?.nome ? `Ciclo EUA: ${cicloUS.nome}` : null,
    ].filter(Boolean).join(' · ');

    return {
      versao: 'v1520',
      coletadoEm: new Date().toISOString(),
      regime,
      estressePts,
      coberturaPct,
      confianca,
      indicadores: { selic, ipca, juroRealBR, us10y, dxy, ewzD1, hyOas, rrp, srf },
      ciclo: { br: cicloBR, us: cicloUS },
      alertas,
      limitacoes,
      resumoCurto,
    };
  }

  return Object.freeze({ VERSAO: 'v1520', snapshot });
});
