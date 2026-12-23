/* v1699 — Registro único de taxas e indicadores de juros e inflação.
 * Taxa nova no app entra AQUI, com fonte, série, unidade, faixa plausível, idade máxima e conferência cruzada.
 * Ninguém mais escreve taxa fixa no código nem lê o arquivo por conta própria (tests/v1699-taxas-registro.test.cjs trava).
 * Situação de cada taxa:
 *   conferida  → dentro da faixa, no prazo e batendo com a outra conta;
 *   vencida    → último valor oficial, mas passou do prazo (o app mostra a data);
 *   divergente → duas contas não batem (o app avisa);
 *   ausente / fora_da_faixa → sem valor. Nunca vira número inventado.
 * Sem rede e sem DOM: recebe os arquivos já lidos. Roda no app, no Terminal, no Worker e no GitHub Actions. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.DiarioTaxas = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const VERSAO = '1699.1';
  const DIA = 864e5;
  const num = (x) => { if (x === null || x === undefined || x === '' || typeof x === 'boolean') return null; const n = Number(x); return Number.isFinite(n) ? n : null; };
  const r2 = (x) => Math.round(x * 100) / 100;
  /** Aceita 22/12/2026, 2026-12-22 e data com hora. Devolve AAAA-MM-DD. */
  function dataIso(d) {
    if (d == null || d === '') return null;
    if (typeof d === 'number') { const t = new Date(d > 1e12 ? d : d * 1000); return Number.isFinite(+t) ? t.toISOString().slice(0, 10) : null; }
    const s = String(d), b = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s); if (b) return b[3] + '-' + b[2] + '-' + b[1];
    if (/^\d{4}-\d{2}$/.test(s)) return s + '-01';
    return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
  }
  const ult = (s) => (Array.isArray(s) && s.length ? s[s.length - 1] : null);
  const par = (v, data, fonte) => { const n = num(v); return n == null ? null : { v: n, data: dataIso(data), fonte }; };
  const serie = (a, id) => { const p = ult((a.fred?.series || a.fred || {})[id]); return p ? { v: num(p[1]), data: dataIso(p[0]) } : null; };
  const br = (a) => a.macroFiscal?.brasil || a.mf?.brasil || {};
  /** Título IPCA+ com vencimento mais perto de 10 anos: a régua do juro real longo em todo o app. */
  function tituloLongo(ntnb, agora) {
    const L = (ntnb?.titulos || []).map((t) => ({ ...t, anos: (Date.parse(t.vencimento) - agora) / (365.25 * DIA), v: num(t.taxaCompra) ?? num(t.taxaVenda) })).filter((t) => t.v != null && t.anos > 4 && t.anos < 25);
    return L.sort((x, y) => Math.abs(x.anos - 10) - Math.abs(y.anos - 10) || (/semestrais/i.test(x.titulo || '') - /semestrais/i.test(y.titulo || '')))[0] || null;
  }
  const cotacao = (a, nomes) => {
    const l = a.jur?.itens || a.jur?.dados || (Array.isArray(a.jur) ? a.jur : []);
    for (const it of l || []) {
      const k = String(it?.s ?? it?.n ?? it?.nome ?? it?.c ?? '').toUpperCase();
      if (!nomes.some((n) => k === n || k.endsWith(':' + n))) continue;
      return par(it.p ?? it.px ?? it.preco ?? it.valor ?? it.close, it.at ?? it.em ?? it.data ?? a.jur?.em ?? a.jur?.gerado_em ?? null, 'TradingView (dia)');
    }
    return null;
  };

  /* id → { nome, un, serie, faixa:[min,max], idade: dias corridos, ler: [leituras em ordem], confere } */
  const REGISTRO = Object.freeze({
    selic: { nome: 'Selic (meta)', un: '% ao ano', serie: 'Banco Central · SGS 432', faixa: [1, 30], idade: 8,
      ler: [(a) => par(a.juros?.selic?.v ?? a.juros?.selic?.valor, a.juros?.selic?.d ?? a.juros?.selic?.data ?? a.juros?.consultadoEm, 'Banco Central (SGS 432)'), (a) => par(br(a).selic_meta?.valor, br(a).selic_meta?.data, 'Banco Central (SGS 432)')], tolerancia: 0.001 },
    cdi: { nome: 'CDI', un: '% ao ano', serie: 'Banco Central · SGS 4389', faixa: [1, 30], idade: 10,
      ler: [(a) => par(a.juros?.cdi?.v ?? a.juros?.cdi?.valor, a.juros?.cdi?.d ?? a.juros?.cdi?.data, 'Banco Central (SGS 4389)'), (a, L) => (L.selic?.v != null ? { v: r2(L.selic.v - 0.10), data: L.selic.data, fonte: 'Selic − 0,10 (sem o CDI do dia)', calculado: true } : null)], alternativa: true,
      confere: (t, L) => (L.selic?.v == null || (t.v <= L.selic.v + 0.01 && t.v >= L.selic.v - 0.3) ? null : 'CDI fora do intervalo da Selic') },
    ipca12: { nome: 'IPCA em 12 meses', un: '%', serie: 'IBGE · SGS 13522', faixa: [-2, 25], idade: 78,
      ler: [(a) => par(br(a).ipca_12m?.valor, br(a).ipca_12m?.data, 'IBGE via Banco Central'), (a) => par(a.juros?.ipca12?.v, a.juros?.ipca12?.d, 'IBGE via Banco Central')], tolerancia: 0.011 },
    focus12m: { nome: 'IPCA esperado em 12 meses (Focus)', un: '%', serie: 'Banco Central · Olinda', faixa: [0, 20], idade: 16,
      ler: [(a) => par(br(a).focus_ipca_12m?.valor ?? br(a).focus_ipca_12m, br(a).focus_ipca_12m?.data, 'Focus (12 meses)'), (a) => par(a.juros?.focus?.ipca12m?.v, a.juros?.focus?.ipca12m?.data, 'Focus (12 meses)')], alternativa: true },
    juroReal: { nome: 'Juro real (Selic sobre IPCA de 12 meses)', un: '% ao ano', serie: 'Calculado · Fisher', faixa: [-5, 20], idade: 78,
      ler: [(a, L) => (L.selic?.v != null && L.ipca12?.v != null ? { v: r2(((1 + L.selic.v / 100) / (1 + L.ipca12.v / 100) - 1) * 100), data: L.ipca12.data, fonte: 'Selic e IPCA 12 m (Fisher)', calculado: true } : null)],
      confere: (t, L, a) => { const o = num(br(a).juro_real_expost), igual = num(br(a).selic_meta?.valor) === L.selic?.v; return o == null || !igual || Math.abs(o - t.v) <= 0.06 ? null : 'Juro real calculado não bate com o do arquivo oficial'; } },
    ntnb: { nome: 'Tesouro IPCA+ de 10 anos', un: '% real ao ano', serie: 'Tesouro Transparente · vencimento mais perto de 10 anos', faixa: [1, 15], idade: 8,
      ler: [(a, L, agora) => { const t = tituloLongo(a.ntnb, agora); return t ? { v: t.v, data: dataIso(a.ntnb.dataBase || a.ntnb.atualizadoEm), fonte: 'Tesouro IPCA+ ' + String(t.vencimento).slice(0, 4) } : null; }, (a) => par(br(a).ntnb_real?.valor ?? br(a).ntnb_real, br(a).ntnb_real?.data, 'Tesouro (NTN-B)')], alternativa: true },
    fed: { nome: 'Juro básico dos EUA (meio da faixa)', un: '% ao ano', serie: 'FRED · DFEDTARL e DFEDTARU', faixa: [0, 15], idade: 8,
      ler: [(a) => { const u = serie(a, 'DFEDTARU'), l = serie(a, 'DFEDTARL'); if (u?.v == null || l?.v == null) return null; const e = serie(a, 'EFFR'); return { v: (u.v + l.v) / 2, meio: (u.v + l.v) / 2, piso: l.v, teto: u.v, efetiva: e?.v ?? null, data: u.data, fonte: 'Fed (FRED)', texto: fmt(l.v) + '–' + fmt(u.v) + '%' }; }],
      confere: (t) => (Math.abs(t.teto - t.piso - 0.25) > 0.001 ? 'Faixa do Fed sem 0,25 ponto' : t.efetiva != null && (t.efetiva < t.piso - 0.05 || t.efetiva > t.teto + 0.05) ? 'Taxa efetiva fora da faixa do Fed' : null) },
    us10y: { nome: 'Treasury de 10 anos', un: '% ao ano', serie: 'FRED · DGS10', faixa: [0, 15], idade: 8,
      ler: [(a) => cotacao(a, ['US10Y', 'US10A', '^TNX']), (a) => { const p = serie(a, 'DGS10'); return p ? par(p.v, p.data, 'FRED (fechamento)') : null; }], tolerancia: 0.6 },
    us2y: { nome: 'Treasury de 2 anos', un: '% ao ano', serie: 'FRED · DGS2', faixa: [0, 15], idade: 8,
      ler: [(a) => cotacao(a, ['US02Y', 'US2Y', 'US02A']), (a) => { const p = serie(a, 'DGS2'); return p ? par(p.v, p.data, 'FRED (fechamento)') : null; }], tolerancia: 0.6 },
    igpm12: { nome: 'IGP-M em 12 meses', un: '%', serie: 'FGV · SGS 189', faixa: [-12, 45], idade: 78, ler: [(a) => par(br(a).igpm_12m?.valor, br(a).igpm_12m?.data, 'FGV via Banco Central')] },
    ptax: { nome: 'Dólar PTAX', un: 'R$', serie: 'Banco Central · PTAX', faixa: [2, 15], idade: 8, ler: [(a) => par(br(a).dolar_ptax?.valor, br(a).dolar_ptax?.data, 'Banco Central (PTAX)')] },
  });
  const IDS = Object.freeze(Object.keys(REGISTRO));
  function fmt(v, d = 2) { const n = num(v); return n == null ? '—' : n.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }); }

  /** Lê e confere todas as taxas. arquivos: {juros, macroFiscal, fred, jur, ntnb}. */
  function ler(arquivos = {}, agora = Date.now()) {
    const L = {};
    for (const id of IDS) {
      const R = REGISTRO[id], base = { id, nome: R.nome, un: R.un, serie: R.serie };
      const lidas = R.ler.map((f) => { try { return f(arquivos, L, agora); } catch { return null; } }).filter((x) => x && num(x.v) != null);
      const dentro = lidas.filter((x) => x.v >= R.faixa[0] && x.v <= R.faixa[1]);
      if (!dentro.length) { L[id] = { ...base, v: null, data: lidas[0]?.data || null, fonte: lidas[0]?.fonte || null, st: lidas.length ? 'fora_da_faixa' : 'ausente', motivo: lidas.length ? 'Valor ' + fmt(lidas[0].v) + ' fora do possível (' + R.faixa.join(' a ') + ')' : 'A fonte não respondeu' }; continue; }
      // Preferência é a ordem do registro, a não ser que a primeira esteja vencida e a outra não.
      const velho = (x) => x.data == null || agora - Date.parse(x.data) > R.idade * DIA;
      const x = dentro.find((q) => !velho(q)) || dentro.slice().sort((p, q) => String(q.data || '').localeCompare(String(p.data || '')))[0];
      let st = 'conferida', motivo = '';
      if (velho(x)) { st = 'vencida'; motivo = x.data ? 'Último dado de ' + x.data.split('-').reverse().join('/') : 'Fonte sem data'; }
      else {
        const outra = R.alternativa ? null : dentro.find((q) => q !== x && !velho(q) && Math.abs(q.v - x.v) > (R.tolerancia ?? 0.01));
        const c = R.confere ? R.confere(x, L, arquivos) : null;
        // Duas leituras no prazo com valor diferente: vale a de data mais nova; se a data é igual, avisa.
        if (outra && String(outra.data) > String(x.data)) { Object.assign(x, outra); }
        else if (outra && outra.data === x.data) { st = 'divergente'; motivo = 'Duas fontes no mesmo dia: ' + fmt(x.v) + ' e ' + fmt(outra.v); }
        if (c) { st = 'divergente'; motivo = c; }
      }
      L[id] = { ...base, ...x, st, motivo };
    }
    return L;
  }
  const resumo = (L) => { const v = Object.values(L); return { total: v.length, conferidas: v.filter((x) => x.st === 'conferida').length, problemas: v.filter((x) => x.st !== 'conferida').map((x) => ({ id: x.id, nome: x.nome, st: x.st, motivo: x.motivo })) }; };
  return Object.freeze({ VERSAO, REGISTRO, IDS, ler, resumo, tituloLongo, dataIso, fmt });
});
