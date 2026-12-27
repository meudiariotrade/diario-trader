/* v1703 — Escolhas do app: carteiras-modelo com regra fixa, montadas sozinhas e medidas todo dia contra o mercado.
 * O mesmo código escolhe no servidor (scripts/carteiras-modelo.cjs), no teste de vários anos e explica na tela.
 * Só entra número aprovado pelo Fiscal dos Dados. Regra mudou? Suba REGRAS_VERSAO: o placar antigo não vira mérito da regra nova.
 * Funções puras, sem rede e sem DOM. */
(function (root, factory) {
  const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; if (root) root.DiarioCarteirasModelo = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const REGRAS_VERSAO = 'C1754.1', N_ACOES = 10, POR_SETOR = 3, FOLGA = 20;
  const num = (x) => (x === null || x === undefined || x === '' || typeof x === 'boolean' || !Number.isFinite(Number(x)) ? null : Number(x));
  const LIQ = { BR: 5e6, US: 2e7 };
  /** Campos com um nome só nos dois mercados. */
  function ler(r, mk) {
    const g = (k) => num(r[k]), us = mk === 'US', pago = us ? null : g('dividendo_pago'); // v1751: Brasil usa o dividendo pago, com o payout da mesma conta
    return { tk: String(r.ticker || '').toUpperCase(), emp: r.empresa || r.company_name || '', setor: r.setor || r.sector || 'Outros', px: g('preco_referencia') ?? g('preco'), liq: us ? g('avg_daily_volume_usd') : g('liquidez_diaria_brl'), oficial: us ? !!r.fiscal?.of : !!r.fiscal?.ate || r.oficial === true,
      pl: g('pl'), ev: g('ev_ebitda'), roe: g('roe'), roic: g('roic'), ml: g('margem_liquida'), fcf: g('fcf_yield'), mfcf: g('fcf_margin'), conv: g('conversao_caixa'), dy: pago ?? g('dividend_yield'), pay: pago != null && g('pl') > 0 ? pago * g('pl') : g('payout_implicito'), dl: us ? g('net_debt_ebitda') : g('div_liq_ebitda'), cl: g('cresc_lucro_12m'), cr: g('cresc_receita_12m'), tsy: g('total_shareholder_yield'), nota: g(us ? 'score_quant_us' : 'score_quant_br') };
  }
  const ok = (v, min, max = Infinity) => v != null && v >= min && v <= max;
  /* passa(): filtro. ordem: [campo, +1 maior é melhor | −1 menor é melhor]. quer: o que a tela explica. */
  const REGRAS = Object.freeze([
    { id: 'br-nota', mk: 'BR', nome: 'Nota do app · Brasil', quer: 'As 10 maiores notas dos Rankings. É o teste direto da nota.', passa: (x) => x.nota != null && x.pl > 0, ordem: [['nota', 1]] },
    { id: 'br-qualidade', mk: 'BR', nome: 'Qualidade · Brasil', quer: 'Ganha bem sobre o capital, vira caixa e deve pouco.', passa: (x) => ok(x.roe, 12, 80) && ok(x.roic, 10) && ok(x.conv, 0.7) && (x.dl == null || x.dl <= 3) && x.pl > 0 && (x.cl == null || x.cl > -20), ordem: [['roe', 1], ['roic', 1], ['conv', 1], ['ml', 1]] },
    { id: 'br-dividendos', mk: 'BR', nome: 'Dividendos · Brasil', quer: 'Paga entre 5% e 15% ao ano com até 90% do lucro, sem dívida alta.', passa: (x) => ok(x.dy, 5, 15) && ok(x.pay, 20, 90) && x.pl > 0 && (x.dl == null || x.dl <= 3) && (x.cl == null || x.cl > -25), ordem: [['dy', 1], ['pay', -1], ['roe', 1]] },
    { id: 'br-valor', mk: 'BR', nome: 'Boa e barata · Brasil', quer: 'Fórmula mágica: retorno alto sobre o capital e múltiplo baixo.', passa: (x) => ok(x.ev, 0.5, 25) && ok(x.roic, 8) && x.pl > 0, ordem: [['ev', -1], ['roic', 1]] },
    { id: 'br-caixa', mk: 'BR', nome: 'Caixa livre · Brasil', quer: 'Gera muito caixa para o preço que custa.', passa: (x) => ok(x.fcf, 6, 60) && ok(x.conv, 0.8) && x.pl > 0 && ok(x.dl, -Infinity, 3), ordem: [['fcf', 1], ['dl', -1]] },
    { id: 'us-nota', mk: 'US', nome: 'Nota do app · EUA', quer: 'As 10 maiores notas dos Rankings americanos. É o teste direto da nota.', passa: (x) => x.nota != null && x.pl > 0, ordem: [['nota', 1]] },
    { id: 'us-qualidade', mk: 'US', nome: 'Qualidade · EUA', quer: 'Ganha bem sobre o capital, cresce e transforma receita em caixa.', passa: (x) => ok(x.roic, 15) && ok(x.ml, 12) && ok(x.mfcf, 8) && ok(x.cr, 5) && ok(x.dl, -Infinity, 3) && x.pl > 0, ordem: [['roic', 1], ['ml', 1], ['mfcf', 1], ['cr', 1]] },
    { id: 'us-valor', mk: 'US', nome: 'Boa e barata · EUA', quer: 'Fórmula mágica: retorno alto sobre o capital e múltiplo baixo.', passa: (x) => ok(x.ev, 1, 25) && ok(x.roic, 10) && x.pl > 0, ordem: [['ev', -1], ['roic', 1]] },
    { id: 'us-caixa', mk: 'US', nome: 'Caixa e recompra · EUA', quer: 'Gera caixa e devolve em dividendo e recompra.', passa: (x) => ok(x.fcf, 5, 40) && ok(x.tsy, 3, 25) && ok(x.dl, -Infinity, 3) && x.pl > 0, ordem: [['fcf', 1], ['tsy', 1], ['roic', 1]] },
  ].map(Object.freeze));
  const regra = (id) => REGRAS.find((r) => r.id === id) || null;
  const raiz = (tk, mk) => (mk === 'US' ? { GOOG: 'GOOGL', FOX: 'FOXA', NWS: 'NWSA' }[tk] || tk : tk.slice(0, 4));
  /** Empresa que pode ser comprada de verdade e tem balanço oficial. É também a "média das ações" da comparação. */
  function elegiveis(rows, mk) { const m = new Map(); // uma classe por empresa: a mais negociada (PETR4, não PETR3)
    for (const r of rows || []) { const x = ler(r, mk); if (!x.tk || !(x.px > 0) || !x.oficial || !(x.liq >= LIQ[mk])) continue; const z = raiz(x.tk, mk), o = m.get(z); if (!o || x.liq > o.liq) m.set(z, x); }
    return [...m.values()]; }
  /** Ranking de uma regra: posição média em cada critério. */
  function ranquear(R, xs) {
    const L = xs.filter(R.passa), pos = new Map(L.map((x) => [x.tk, 0]));
    for (const [k, s] of R.ordem) { const v = L.filter((x) => x[k] != null).sort((a, b) => (b[k] - a[k]) * s || a.tk.localeCompare(b.tk)); v.forEach((x, i) => pos.set(x.tk, pos.get(x.tk) + i)); for (const x of L) if (x[k] == null) pos.set(x.tk, pos.get(x.tk) + L.length); }
    return L.sort((a, b) => pos.get(a.tk) - pos.get(b.tk) || a.tk.localeCompare(b.tk));
  }
  /** Escolhe as ações. atual: códigos de hoje; quem ainda está entre as 20 primeiras fica, para não girar à toa. */
  function escolher(R, rows, atual = []) {
    const L = ranquear(R, elegiveis(rows, R.mk)), out = [], setor = {}, raizes = new Set(), pega = (x) => { const z = raiz(x.tk, R.mk); if (out.length >= N_ACOES || raizes.has(z) || (setor[x.setor] || 0) >= POR_SETOR) return; out.push(x); raizes.add(z); setor[x.setor] = (setor[x.setor] || 0) + 1; }, tem = new Set(atual);
    L.slice(0, FOLGA).filter((x) => tem.has(x.tk)).forEach(pega); L.forEach(pega);
    return out;
  }
  const NOME = { nota: 'Nota', roe: 'ROE', roic: 'ROIC', conv: 'Caixa ÷ lucro', ml: 'Margem líquida', dy: 'Dividendo', pay: 'Payout', ev: 'EV/EBITDA', fcf: 'Caixa livre', dl: 'Dívida ÷ EBITDA', mfcf: 'Margem de caixa', cr: 'Receita', tsy: 'Dividendo + recompra', pl: 'P/L' }, UN = { conv: 'x', ev: 'x', dl: 'x', pl: 'x', nota: '' };
  /** Por que entrou: os números que a regra usou, congelados no dia. */
  const porque = (R, x) => Object.fromEntries([...R.ordem.map(([k]) => k), 'pl'].filter((k, i, a) => a.indexOf(k) === i && x[k] != null).map((k) => [k, Math.round(x[k] * 100) / 100]));

  const media = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null), r2 = (x) => (x == null ? null : Math.round(x * 100) / 100);
  const MESES_MIN = 12, PREGOES_CEDO = 60;
  /** Placar de uma carteira. hist: [[dia, carteira, mercado, média das ações, CDI]]. */
  function placar(c) {
    const h = c?.hist || []; if (h.length < 2) return { pregoes: 0, fase: 'nova' };
    const a = h[0], z = h.at(-1), q = (i) => (a[i] > 0 && z[i] > 0 ? r2((z[i] / a[i] - 1) * 100) : null), mes = new Map(); for (const p of h) mes.set(p[0].slice(0, 7), p);
    const ms = [...mes.values()], base = [a, ...ms.slice(0, -1)], cheios = ms.map((p, i) => [p, base[i]]).filter(([p, b]) => p !== b), venc = (i) => cheios.filter(([p, b]) => p[1] / b[1] > p[i] / b[i]).length;
    let pico = 0, dd = 0; for (const p of h) { pico = Math.max(pico, p[1]); dd = Math.min(dd, p[1] / pico - 1); }
    const ex = cheios.map(([p, b]) => p[1] / b[1] - p[3] / b[3]).filter(Number.isFinite), m = media(ex), dp = ex.length > 1 ? Math.sqrt(ex.reduce((s, x) => s + (x - m) ** 2, 0) / (ex.length - 1)) : null, t = dp > 0 ? m / (dp / Math.sqrt(ex.length)) : null;
    const pregoes = h.length - 1, meses = cheios.length, fase = pregoes < PREGOES_CEDO ? 'cedo' : meses < MESES_MIN ? 'observando' : t >= 2 ? 'comprovada' : t <= -2 ? 'reprovada' : 'sem prova';
    return { desde: a[0], ate: z[0], pregoes, meses, ret: q(1), mercado: q(2), media: q(3), cdi: q(4), queda: r2(dd * 100), mesesMercado: venc(2), mesesMedia: venc(3), t: r2(t), fase };
  }
  /** Acerto por ação: das que já têm pelo menos 21 pregões, quantas renderam mais que o mercado no mesmo período. */
  function acerto(c) { const L = [...(c?.fechadas || []), ...(c?.pos || [])].filter((p) => p.n >= 21 && num(p.ret) != null && num(p.ref) != null); return { n: L.length, bateu: L.filter((p) => p.ret > p.ref).length }; }
  const FASE = Object.freeze({ nova: ['Começando agora', 'Ainda sem pregão medido.'], cedo: ['Cedo para confiar', 'Menos de 60 pregões: a diferença pode ser só sorte.'], observando: ['Em observação', 'Menos de 12 meses medidos.'], 'sem prova': ['Sem prova ainda', 'A diferença para a média das ações cabe na sorte.'], comprovada: ['Funcionou até aqui', 'Ganhou da média das ações por margem difícil de ser sorte. Passado não garante futuro.'], reprovada: ['Não funcionou', 'Perdeu da média das ações por margem difícil de ser azar.'] });
  return Object.freeze({ REGRAS_VERSAO, REGRAS, N_ACOES, POR_SETOR, NOME, UN, FASE, regra, ler, elegiveis, ranquear, escolher, porque, placar, acerto });
});
