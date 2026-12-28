/* v1699 — Fiscal dos Dados: ficha única, motor único de indicadores, provas e certificado.
 * CLAUDE.md §9.1. Um número só chega a um PDF, a um ranking ou a uma nota depois de passar por aqui.
 *   ficha()        junta as fontes oficiais de um ativo, já com moeda, período e origem
 *   indicadores()  uma fórmula por indicador (FORMULAS); ninguém mais calcula por conta própria
 *   provar()       provas de matemática, tempo, moeda e coerência; o que falha não aparece e não vota
 *   certificar()   foto congelada: mesmos dados + mesma versão das fórmulas = mesmo resultado e mesmo código
 *   aplicar()      põe o resultado na linha que Rankings, Comparativo, Duelo e fichas já usam
 * Situações: ok · na (não se aplica: prejuízo, banco) · conf (em conferência: prova falhou) · cob (faltam dados)
 *            · unica (uma fonte só, sem segunda conta). "desf" marca número válido e ruim (caixa negativo): vale e vota.
 * Fluxo = 12 meses. Saldo = último balanço. ROE e ROIC usam o saldo final. Anual nunca entra no lugar de 12 meses.
 * Funções puras, sem rede e sem DOM. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.DiarioFiscal = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const FORMULAS_VERSAO = 'F1758.1';
  const DIA = 864e5, IR = 0.34, IR_US = 0.21;
  const num = (x) => { if (x === null || x === undefined || x === '' || typeof x === 'boolean') return null; const n = Number(x); return Number.isFinite(n) ? n : null; };
  const r = (x, d = 2) => (num(x) == null ? null : Number(Number(x).toFixed(d)));
  const difere = (a, b) => (num(a) == null || num(b) == null ? null : a === b ? 0 : Math.abs(a - b) / Math.max(Math.abs(a), Math.abs(b), 1e-9));
  /** Uso do caixa depois do caixa livre (linhas próprias do fluxo de caixa da CVM). */
  const DESTINO = Object.freeze(['jurf', 'jurop', 'jurad', 'arrop', 'jmix', 'arr', 'dvd', 'rcp', 'aq', 'vd']);
  const br = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : 'sem data');
  /** Ações que formam cada unit. IGTI11 fica fora: a PN tem direito econômico diferente da ON. */
  const UNITS = Object.freeze({ BPAC11: 3, SANB11: 2, KLBN11: 5, TAEE11: 3, ALUP11: 3, ENGI11: 5, SAPR11: 5, BRBI11: 3 });

  const FORMULAS = Object.freeze({
    lpa: 'lucro do controlador em 12 meses ÷ ações', vpa: 'patrimônio do controlador ÷ ações',
    pl: 'cotação ÷ lucro por ação de 12 meses', pvp: 'cotação ÷ patrimônio por ação',
    roe: 'lucro do controlador em 12 meses ÷ patrimônio do controlador no último balanço',
    roic: 'EBIT de 12 meses × (1 − 34%) ÷ (patrimônio + dívida bruta − caixa)',
    margem_liquida: 'lucro do controlador ÷ receita, 12 meses', margem_ebitda: '(EBIT + depreciação) ÷ receita, 12 meses',
    ev_ebitda: '(valor de mercado + dívida bruta − caixa) ÷ EBITDA de 12 meses', div_liq_ebitda: '(dívida bruta − caixa) ÷ EBITDA de 12 meses',
    fcf_yield: '(caixa das operações − investimento) ÷ valor de mercado, 12 meses', conversao: 'caixa das operações ÷ lucro, 12 meses',
    dividend_yield: 'proventos com data com nos últimos 12 meses ÷ cotação', payout: 'proventos de 12 meses ÷ lucro por ação de 12 meses',
    dividendo_pago: 'dividendos e juros sobre capital pagos em 12 meses, pelo fluxo de caixa ÷ número de ações ÷ preço',
    cresc_receita: 'receita dos 4 últimos trimestres ÷ 4 anteriores − 1', cresc_lucro: 'lucro dos 4 últimos trimestres ÷ 4 anteriores − 1',
    graham: '√(22,5 × lucro por ação × patrimônio por ação)', bazin: 'proventos de 12 meses, na quantidade de ações de hoje, ÷ 6%',
    /* v1754: a ficha completa. Mesma regra: fluxo de 12 meses, saldo do último balanço, preço da própria classe. */
    margem_bruta: '(receita − custo das vendas) ÷ receita, 12 meses', margem_ebit: 'EBIT ÷ receita, 12 meses',
    roa: 'lucro do controlador em 12 meses ÷ ativo total', roce: 'EBIT de 12 meses ÷ (ativo total − passivo circulante)', giro_ativo: 'receita de 12 meses ÷ ativo total',
    p_receita: 'cotação ÷ receita por ação de 12 meses', p_ebitda: 'cotação ÷ EBITDA por ação de 12 meses', p_ebit: 'cotação ÷ EBIT por ação de 12 meses', p_ativo: 'cotação ÷ ativo por ação', p_cap_giro: 'cotação ÷ (ativo circulante − passivo circulante) por ação',
    ev_ebit: '(valor de mercado + dívida bruta − caixa) ÷ EBIT de 12 meses', div_liq_ebit: '(dívida bruta − caixa) ÷ EBIT de 12 meses',
    div_liq_pl: '(dívida bruta − caixa) ÷ patrimônio', div_bruta_pl: 'dívida bruta ÷ patrimônio', liq_corrente: 'ativo circulante ÷ passivo circulante',
    pl_ativo: 'patrimônio ÷ ativo total', passivo_ativo: '(ativo total − patrimônio) ÷ ativo total',
    cagr5_receita: 'crescimento médio anual da receita nos 5 últimos exercícios fechados', cagr5_lucro: 'crescimento médio anual do lucro nos 5 últimos exercícios fechados',
    f_score: 'pontos de Piotroski: 9 perguntas de lucro, caixa, dívida e eficiência entre os 2 últimos exercícios fechados',
  });
  /** v1754: o que entrou com a ficha completa. */
  const NOVOS = Object.freeze(['margem_bruta', 'margem_ebit', 'roa', 'roce', 'giro_ativo', 'p_receita', 'p_ebitda', 'p_ebit', 'p_ativo', 'p_cap_giro', 'ev_ebit', 'div_liq_ebit', 'div_liq_pl', 'div_bruta_pl', 'liq_corrente', 'pl_ativo', 'passivo_ativo', 'cagr5_receita', 'cagr5_lucro', 'f_score']);
  const NOMES = Object.freeze({ lpa: 'Lucro por ação', vpa: 'Patrimônio por ação', pl: 'P/L', pvp: 'P/VP', roe: 'ROE', roic: 'ROIC', margem_liquida: 'Margem líquida', margem_ebitda: 'Margem EBITDA', ev_ebitda: 'EV/EBITDA', div_liq_ebitda: 'Dívida líquida ÷ EBITDA', fcf_yield: 'Caixa livre ÷ valor de mercado', conversao: 'Caixa ÷ lucro', dividend_yield: 'Dividendo anunciado', dividendo_pago: 'Dividendo pago', payout: 'Payout', cresc_receita: 'Crescimento da receita', cresc_lucro: 'Crescimento do lucro', graham: 'Graham', bazin: 'Bazin', ev_fcf: 'EV/caixa livre', fcf_margin: 'Margem de caixa livre', peg_ratio: 'PEG', margem_bruta: 'Margem bruta', margem_ebit: 'Margem EBIT', roa: 'ROA', roce: 'ROCE', giro_ativo: 'Giro do ativo', p_receita: 'P/Receita', p_ebitda: 'P/EBITDA', p_ebit: 'P/EBIT', p_ativo: 'P/Ativo', p_cap_giro: 'P/Capital de giro', ev_ebit: 'EV/EBIT', div_liq_ebit: 'Dívida líquida ÷ EBIT', div_liq_pl: 'Dívida líquida ÷ patrimônio', div_bruta_pl: 'Dívida bruta ÷ patrimônio', liq_corrente: 'Liquidez corrente', pl_ativo: 'Patrimônio ÷ ativos', passivo_ativo: 'Passivos ÷ ativos', cagr5_receita: 'Receita em 5 anos (ao ano)', cagr5_lucro: 'Lucro em 5 anos (ao ano)', f_score: 'F-Score (Piotroski)' });
  const INDICADORES = Object.freeze(Object.keys(FORMULAS));

  /* ------------------------------------------------------------------ FICHA */
  const seguidos = (tri, n) => { if (!Array.isArray(tri) || tri.length < n) return false; for (let i = 1; i < n; i++) { const d = (Date.parse(tri[i - 1].t) - Date.parse(tri[i].t)) / DIA; if (d < 80 || d > 100) return false; } return true; };
  const soma = (tri, de, ate, k) => { let s = 0; for (let i = de; i < ate; i++) { const v = num(tri[i]?.[k]); if (v == null) return null; s += v; } return s; };
  /** Proventos por ação, pela data com, 12 meses até hoje. */
  function proventosDoCodigo(lista, tk) {
    const cl = (/^[A-Z0-9]{4}(\d{1,2})$/.exec(tk) || [])[1], NUM = { ON: '3', PN: '4', PNA: '5', PNB: '6', PNC: '7', PND: '8', UNT: '11', UNIT: '11' }, classe = (x) => NUM[String(x).toUpperCase()] || String(x);
    const T = (lista || []).filter((p) => p && p.com && num(p.v) > 0), da = (c) => T.filter((p) => p.cl && classe(p.cl) === c);
    // Linha sem classe é de outro papel da companhia (recibo) e repete o valor: só vale quando não há a da classe.
    let L = da(cl); if (!L.length && cl === '11' && UNITS[tk]) L = da('3').map((p) => ({ ...p, v: num(p.v) * UNITS[tk], cl: '11' })); if (!L.length) L = T.filter((p) => !p.cl);
    // A B3 às vezes repete a linha. Igual em tudo, inclusive no pagamento, conta uma vez; sem data de pagamento pode ser parcela e fica.
    const vistos = new Set();
    return L.filter((p) => { if (!p.pag) return true; const k = [p.tipo, p.com, p.pag, p.ap, p.v, p.ref].join('|'); if (vistos.has(k)) return false; vistos.add(k); return true; });
  }
  /** v1758: eventos que mudam a quantidade de ações: [{com, m}], sem repetição (a B3 repete a linha para cada papel).
   * Grupamento vem como razão (0,1 = dez viraram uma); desdobramento e bonificação, como percentual de ações novas (400 = uma virou cinco). */
  const multEvento = (s) => (/GRUPA/i.test(s.tipo) ? num(s.f) : /DESDOB|BONIF/i.test(s.tipo) ? 1 + num(s.f) / 100 : null);
  function eventosAcoes(spl, tk) { const cl = (/^[A-Z0-9]{4}(\d{1,2})$/.exec(tk) || [])[1], v = new Set(); return (spl || []).filter((s) => s.com && multEvento(s) > 0 && (!s.cl || s.cl === cl)).filter((s) => { const k = s.tipo + s.com + s.f; if (v.has(k)) return false; v.add(k); return true; }).map((s) => ({ com: s.com, m: multEvento(s), tipo: s.tipo })); }
  /** v1758: proventos do código com vj, o valor na quantidade de ações de hoje. A cotação já cai no desdobramento; o provento antigo tem de cair junto. */
  function proventosCorrigidos(lista, tk, spl, hoje) {
    const h = hoje || new Date().toISOString().slice(0, 10), ev = eventosAcoes(spl, tk);
    return proventosDoCodigo(lista, tk).map((p) => ({ ...p, vj: num(p.v) / ev.filter((e) => e.com >= p.com && e.com < h).reduce((f, e) => f * e.m, 1) }));
  }
  function proventos12m(lista, tk, hoje, spl) {
    const de = new Date(Date.parse(hoje) - 365 * DIA).toISOString().slice(0, 10), L = proventosCorrigidos(lista, tk, spl, hoje);
    return { itens: L.filter((p) => p.com > de && p.com <= hoje), total: L.length };
  }
  /** v1754: contas que a ficha completa usa. Só viajam quando a CVM traz. */
  const BASE_NOVA = Object.freeze(['cpv', 'ir', 'fci', 'fcn', 'ac', 'pc', 'pnc']);
  /** Exercício mais novo e o de 5 anos antes. Salto de receita no caminho = outra empresa (fusão, cisão): não se compara. */
  function cinco(anual) {
    const A = anual || {}, u = Math.max(...Object.keys(A).filter((y) => num(A[y]?.rec) != null || num(A[y]?.luc) != null).map(Number)); if (!Number.isFinite(u) || !A[u - 5]) return null;
    let mudou = false; for (let i = 0; i < 5; i++) { const x = num(A[u - i]?.rec), y = num(A[u - i - 1]?.rec); if (x > 0 && y > 0 && (x / y > 2.2 || x / y < 0.45)) mudou = true; }
    return { a: u, rec: [num(A[u - 5].rec), num(A[u]?.rec)], luc: [num(A[u - 5].luc), num(A[u]?.luc)], ...(mudou ? { mudou: 1 } : {}) };
  }
  /** Piotroski com os balanços anuais. b: 1 sim, 0 não, null sem dado, na ordem das perguntas (PIO). Menos de 8 respostas = sem nota. */
  const PIO = Object.freeze(['Lucro no ano', 'Caixa das operações positivo', 'Lucro sobre ativos subiu', 'Caixa maior que o lucro', 'Dívida sobre ativos não subiu', 'Liquidez corrente subiu', 'Não emitiu ações', 'Margem bruta subiu', 'Giro do ativo subiu']);
  function piotroski(anual, fin) {
    if (fin) return null; const A = anual || {}, u = Math.max(...Object.keys(A).map(Number)), h = A[u], o = A[u - 1]; if (!h || !o) return null;
    const dv = (x, y) => (num(x) != null && num(y) > 0 ? x / y : null), mais = (x, y) => (x == null || y == null ? null : x > y ? 1 : 0), mb = (e) => (num(e.cpv) > 0 && num(e.rec) > 0 ? 1 - e.cpv / e.rec : null);
    const na = num(h.acoes), nb = num(o.acoes), q = na > 0 && nb > 0 ? na / nb : null; // desdobramento e grupamento mudam a conta sem emitir: sem resposta
    const da = dv(h.div, h.at), db = dv(o.div, o.at), b = [
      num(h.luc) == null ? null : h.luc > 0 ? 1 : 0, num(h.fco) == null ? null : h.fco > 0 ? 1 : 0, mais(dv(h.luc, h.at), dv(o.luc, o.at)), num(h.fco) == null || num(h.luc) == null ? null : h.fco > h.luc ? 1 : 0,
      da == null || db == null ? null : da <= db ? 1 : 0, mais(dv(h.ac, h.pc), dv(o.ac, o.pc)), q == null || q > 1.45 || q < 0.6 ? null : q <= 1.01 ? 1 : 0, mais(mb(h), mb(o)), mais(dv(h.rec, h.at), dv(o.rec, o.at))];
    const t = b.filter((x) => x != null).length; return { a: u, n: b.reduce((s, x) => s + (x || 0), 0), t, b };
  }
  /** Ficha de uma ação da B3. a: {cvm12, completa, extra, proventos (opcional, já do código)}. Tudo em reais. */
  function fichaBR(tk, a = {}, o = {}) {
    const c = a.cvm12 || null, x = a.extra || {}, f = a.completa || {}, hoje = o.hoje || new Date().toISOString().slice(0, 10);
    // Trimestre todo zerado é demonstração em branco, não resultado zero.
    const tri = (f.tri || []).slice(0, 8).filter((q) => num(q.rec) || num(q.luc)), t4 = seguidos(tri, 4), t8 = seguidos(tri, 8);
    const F = { tk, mk: 'BR', moeda: 'BRL', cnpj: a.cnpj || null, ate: c?.ate || null, form: c?.form || null, doc_v: c?.v ?? null, doc_em: c?.em || null, link: c?.link || null, grupo: c?.g || null, fin: !!o.financeiro, unit: UNITS[tk] || (/11$/.test(tk) ? null : 1) };
    for (const k of ['rec', 'ebit', 'luc', 'lucc', 'fco', 'capex', 'da', 'at', 'pl', 'plm', 'cx', 'div']) F[k] = num(c?.[k]);
    for (const k of BASE_NOVA) if (num(c?.[k]) != null) F[k] = num(c[k]);
    { const q = cinco(a.anual); if (q) F.c5 = q; const t = piotroski(a.anual, F.fin); if (t) F.pio = t; }
    F.plc = F.pl == null ? null : F.pl - (F.plm || 0);
    if (F.div == null && F.pl != null && !F.fin) F.div = null;
    F.acoes = num(x.acoes?.n); F.acoes_em = x.acoes?.data || null;
    F.acoes_fre = num(x.ff?.acoes) > 0 && num(x.ff?.pct) > 0 ? x.ff.acoes / (x.ff.pct / 100) : null;
    F.tri = tri.map((q) => ({ t: q.t, rec: num(q.rec), luc: num(q.luc), pl: num(q.pl) }));
    F.rec_tri = t4 ? soma(tri, 0, 4, 'rec') : null; F.luc_tri = t4 ? soma(tri, 0, 4, 'luc') : null;
    F.rec_ant = t8 ? soma(tri, 4, 8, 'rec') : null; F.luc_ant = t8 ? soma(tri, 4, 8, 'luc') : null;
    /* v1704: total digitado errado pela companhia (Tenda, Santander): vale a soma das partes quando os quatro trimestres confirmam. */
    if (num(c?.alt?.luc) != null && num(c.alt.lucc) != null && F.luc_tri && F.luc != null) { const d = (v) => Math.abs(v / F.luc_tri - 1), n = d(c.alt.luc); if (n <= 0.01 && n < d(F.luc) / 3 && d(F.luc) > 0.02) { F.luc = c.alt.luc; F.lucc = c.alt.lucc; F.partes = 1; } }
    if (Array.isArray(a.proventos ?? f.prov)) { const p = proventos12m(a.proventos ?? f.prov, tk, hoje, a.spl ?? f.spl); F.prov12 = r(p.itens.reduce((s, q) => s + q.vj, 0), 6); F.prov_n = p.itens.length; F.prov_hist = p.total; } else { F.prov12 = null; F.prov_n = 0; F.prov_hist = 0; }
    // Exercícios fechados, do mais antigo ao mais novo: só servem de histórico (mediana), nunca de 12 meses.
    F.anos = Object.keys(a.anual || {}).sort().slice(-5).map((y) => { const q = a.anual[y]; return { a: Number(y), rec: num(q.rec), luc: num(q.luc), fcl: num(q.fco) != null && num(q.capex) != null ? q.fco - q.capex : null }; });
    F.reap = c?.reap || null; if (c?.ret) F.ret = c.ret; if (a.cf || c?.cf) F.cf = a.cf || c.cf;
    // v1700: destino do caixa e rastro de cada conta. Só entram quando a CVM traz; ausente não vira zero.
    for (const k of DESTINO) if (num(c?.[k]) != null && c[k] >= 0) F[k] = num(c[k]);
    for (const k of ['doc', 'dfp', 'pc', 'ct', 'fz']) if (c?.[k]) F[k] = c[k];
    F.fontes = { resultado: 'CVM ' + (F.form || '') + ' · 12 meses até ' + br(F.ate), balanco: 'CVM ' + (F.form || '') + ' de ' + br(F.ate), proventos: 'B3, pela data com', acoes: F.acoes_em ? 'CVM, ' + br(F.acoes_em) : null };
    return F;
  }

  /** Banco, corretora e seguradora pelo código SIC da SEC. Bolsa, bandeira de cartão e gestora ficam como empresa comum. */
  const finUS = (sic) => { const n = num(sic); return n != null && ((n >= 6020 && n <= 6199) || n === 6211 || (n >= 6300 && n <= 6399)); };
  /** Ficha de uma ação dos EUA. x: conta de 12 meses do sec-12m.json (10-K e 10-Q). Tudo em dólares. */
  function fichaUS(tk, x, o = {}) {
    if (!x || !x.ate) return null;
    const F = { tk, mk: 'US', moeda: 'USD', cnpj: null, cik: x.cik || null, ate: x.ate, form: x.form || null, doc_v: null, doc_em: x.em || null, doc: x.doc || null, grupo: 'con', sic: num(x.sic), fin: o.financeiro === true || finUS(x.sic), unit: 1 };
    for (const k of ['rec', 'ebit', 'luc', 'lucc', 'fco', 'capex', 'da', 'at', 'pl', 'plm', 'pref', 'imp', 'cx', 'div', 'arro', 'desc', 'sbc']) F[k] = num(x[k]);
    F.plc = F.pl == null ? null : F.pl - (F.plm || 0) - (F.pref || 0);
    F.acoes = num(x.acoes) > 0 ? x.acoes : null; F.acoes_em = x.acoes_em || null; F.acoes_fre = num(x.dil) > 0 ? x.dil : null;
    const tri = (x.tri || []).slice(0, 8), t4 = seguidos(tri, 4), t8 = seguidos(tri, 8);
    F.tri = tri.map((q) => ({ t: q.t, rec: num(q.rec), luc: num(q.luc), pl: num(q.pl) }));
    F.rec_tri = t4 ? soma(tri, 0, 4, 'rec') : null; F.luc_tri = t4 ? soma(tri, 0, 4, 'luc') : null; F.rec_ant = t8 ? soma(tri, 4, 8, 'rec') : null; F.luc_ant = t8 ? soma(tri, 4, 8, 'luc') : null;
    F.prov12 = num(x.dpa) != null && x.dpa >= 0 ? x.dpa : null; F.prov_n = 0; F.prov_hist = 0;
    F.anos = Object.keys(x.anos || {}).sort().slice(-5).map((y) => { const q = x.anos[y]; return { a: Number(y), rec: num(q.rec), luc: num(q.luc), fcl: num(q.fco) != null && num(q.capex) != null ? q.fco - q.capex : null }; });
    F.reap = x.reap || null; for (const k of ['jurop', 'dvd', 'rcp', 'aq']) if (num(x[k]) != null && x[k] >= 0) F[k] = num(x[k]);
    if (x.ret) F.ret = x.ret; if (x.cf) F.cf = x.cf; if (x.pc) F.pc = x.pc; if (x.ct) F.ct = x.ct; if (x.anual) F.dfp = x.anual;
    F.fontes = { resultado: 'SEC ' + (F.form || '') + ' · 12 meses até ' + br(F.ate), balanco: 'SEC ' + (F.form || '') + ' de ' + br(F.ate), proventos: 'SEC, declarados em 12 meses', acoes: F.acoes_em ? 'SEC, ' + br(F.acoes_em) : null };
    return F;
  }

  /* v1703: trava de mudança brusca. Número que muda muito sem documento novo é erro de leitura até prova em contrário: fica o
   * anterior, marcado, e o novo só entra depois de aparecer igual em 3 rondas. Documento novo ou coletor novo (coleta) passa direto. */
  const TRAVADOS = Object.freeze(['rec', 'ebit', 'luc', 'lucc', 'fco', 'capex', 'da', 'pl', 'plm', 'cx', 'div', 'acoes', 'dpa']), TRAVA_PCT = 0.15, TRAVA_RONDAS = 3;
  function travar(ant, nov, o = {}) {
    if (!ant || !nov || o.mesmaColeta === false || ant.ate !== nov.ate || ant.doc !== nov.doc || (ant.v ?? null) !== (nov.v ?? null)) return nov;
    const base = at(nov), m = {}; for (const k of TRAVADOS) { const a = num(ant[k]), b = num(nov[k]); if (a == null && b == null) continue; const d = a == null || b == null ? 1 : difere(a, b), peso = Math.max(Math.abs(a || 0), Math.abs(b || 0)); if (d > TRAVA_PCT && (k === 'acoes' || k === 'dpa' || !(base > 0) || peso > base * 0.002)) m[k] = [a, b]; }
    if (!Object.keys(m).length) return nov;
    const igual = ant.ret && JSON.stringify(ant.ret.m) === JSON.stringify(m), n = igual ? ant.ret.n + 1 : 1; if (n >= TRAVA_RONDAS) return nov;
    return { ...ant, ret: { n, em: igual ? ant.ret.em : o.hoje || null, m } };
  }
  const at = (x) => num(x?.at);

  /* ---------------------------------------------------------------- PROVAS */
  const P = (id, grupo, nome, ok, detalhe, afeta = [], grave = true) => ({ id, grupo, nome, ok, detalhe: detalhe || '', afeta, grave });
  const FLUXO = ['margem_bruta', 'margem_ebit', 'roa', 'roce', 'giro_ativo', 'p_receita', 'p_ebitda', 'p_ebit', 'ev_ebit', 'div_liq_ebit', 'lpa', 'pl', 'roe', 'roic', 'margem_liquida', 'margem_ebitda', 'ev_ebitda', 'div_liq_ebitda', 'fcf_yield', 'conversao', 'payout', 'graham', 'cresc_receita', 'cresc_lucro'];
  const SALDO = ['p_ativo', 'p_cap_giro', 'div_liq_pl', 'div_bruta_pl', 'liq_corrente', 'pl_ativo', 'passivo_ativo', 'vpa', 'pvp', 'roe', 'roic', 'ev_ebitda', 'div_liq_ebitda', 'graham'];
  /** Quantas ações valem para dividir lucro e patrimônio: três contas têm de apontar para o mesmo número. */
  function escolheAcoes(F, preco, tv) {
    const cap = num(tv?.cap), n = F.acoes, vota = [];
    const perto = (a, b, tol = 0.2) => a > 0 && b > 0 && Math.abs(a / b - 1) <= tol;
    if (F.mk === 'US') { // v1702: capa do 10-Q ou 10-K; desdobramento depois do balanço e empresa sem contagem única usam o valor de mercado
      const m = cap > 0 && preco > 0 ? cap / preco : null, pelaVp = num(tv?.pvp) > 0 && F.plc > 0 && preco > 0 ? F.plc / (preco / tv.pvp) : null, peloPl = num(tv?.pl) > 0 && F.lucc > 0 && preco > 0 ? F.lucc * tv.pl / preco : null;
      if (n > 0 && (perto(n, m) || perto(n, peloPl, 0.1) || perto(n, pelaVp, 0.1))) return { n, fonte: 'SEC, capa do documento', ok: true, capOk: false };
      if (m && (perto(m, pelaVp, 0.12) || perto(m, peloPl, 0.12))) return { n: m, fonte: 'TradingView, valor de mercado ÷ cotação', ok: true, capOk: true, sec: true };
      return { n: n || m, fonte: 'SEC, capa do documento', ok: n > 0 && (m || pelaVp || peloPl) ? false : null, capOk: false };
    }
    const peloCap = cap > 0 && preco > 0 ? cap / preco : null, u = F.unit;
    const pelaVpa = num(tv?.pvp) > 0 && F.plc > 0 && preco > 0 && u ? F.plc / (preco / tv.pvp) * u : null;
    const cand = [[n, 'CVM'], [F.acoes_fre, 'CVM, formulário de referência']].filter((c) => c[0] > 0);
    for (const [v, fonte] of cand) {
      const oks = [perto(v, peloCap, 0.3) && u === 1, perto(v, pelaVpa), cand.some((q) => q[0] !== v && perto(q[0], v, 0.1))].filter(Boolean).length;
      vota.push({ v, fonte, oks });
    }
    vota.sort((a, b) => b.oks - a.oks);
    const w = vota[0]; if (!w) return { n: null, fonte: null, ok: null, capOk: false };
    /* v1701: as duas fontes da CVM concordarem entre si não basta quando valor de mercado e P/VP dizem outra coisa: há companhia em
     * que a ON tem direito econômico menor que o da PN (Track & Field: P/L saía 54,9 e é perto de 9). A exceção é a ação de quem
     * tem unit: ali a segunda fonte conta units no lugar de ações. */
    const temUnit = !!UNITS[String(F.tk || '').slice(0, 4) + '11'];
    if (!temUnit && peloCap && pelaVpa && !perto(w.v, peloCap, 0.3) && !perto(w.v, pelaVpa, 0.3)) return { n: w.v, fonte: w.fonte, ok: false, capOk: false };
    return { n: w.v, fonte: w.fonte, ok: w.oks > 0 ? true : (peloCap || pelaVpa ? false : null), capOk: u === 1 && perto(w.v, peloCap, 0.3) };
  }
  function mediaPeriodo(F, hoje) { return F.ate ? (Date.parse(hoje) - Date.parse(F.ate)) / DIA : null; }
  /** Calcula os indicadores e roda as provas. tv: segunda fonte {cap, pl, pvp, roe, margem_liquida, fcf_yield, ev_ebitda}. */
  function provar(F, preco, tv = {}, o = {}) {
    const hoje = o.hoje || new Date().toISOString().slice(0, 10), pv = [], A = escolheAcoes(F, preco, tv), I = {};
    const poe = (k, v, st = 'ok', motivo = '', extra = {}) => { I[k] = { v: v == null ? null : r(v, Math.abs(v) < 1 ? 4 : 2), st: v == null && st === 'ok' ? 'cob' : st, motivo: v == null && st === 'ok' ? motivo || 'Faltam dados oficiais' : st === 'ok' ? '' : motivo, ...extra }; };
    const n = A.n, u = F.unit, porAcao = n > 0 && u ? u / n : null;
    const cap = A.capOk ? num(tv.cap) : n > 0 && u ? preco * n / u : num(tv.cap);
    const lpa = F.lucc != null && porAcao ? F.lucc * porAcao : null, vpa = F.plc != null && porAcao ? F.plc * porAcao : null;
    const us = F.mk === 'US', IRx = us ? IR_US : IR, pref = F.pref || 0; // nos EUA a baixa contábil de ágio volta no EBITDA: não é caixa
    const ebitda = F.ebit != null && F.da != null ? F.ebit + F.da + (F.imp || 0) : null, dl = F.div != null && F.cx != null ? F.div - F.cx : null;
    const fcl = F.fco != null && F.capex != null ? F.fco - F.capex : null, holding = F.lucc > 0 && F.rec != null && F.rec < F.lucc;
    const semN = !u ? 'Unit com direitos diferentes entre as ações' : 'Número de ações não encontrado';
    const semAnual = 'A companhia não abriu esse número no balanço';

    poe('lpa', lpa, 'ok', F.lucc == null ? 'Lucro de 12 meses do controlador não fecha' : semN); poe('vpa', vpa, 'ok', semN);
    if (F.lucc != null && F.lucc <= 0) poe('pl', null, 'na', 'Prejuízo em 12 meses'); else poe('pl', lpa > 0 ? preco / lpa : null, 'ok', I.lpa.motivo);
    if (F.plc != null && F.plc <= 0) { for (const k of ['pvp', 'roe', 'graham']) poe(k, null, 'na', 'Patrimônio negativo'); } else {
      poe('pvp', vpa > 0 ? preco / vpa : null, 'ok', I.vpa.motivo);
      poe('roe', F.lucc != null && F.plc > 0 ? F.lucc / F.plc * 100 : null, 'ok', I.lpa.motivo, F.lucc < 0 ? { desf: true } : {});
      if (F.lucc != null && F.lucc <= 0) poe('graham', null, 'na', 'Prejuízo em 12 meses'); else poe('graham', lpa > 0 && vpa > 0 ? Math.sqrt(22.5 * lpa * vpa) : null, 'ok', I.lpa.motivo || I.vpa.motivo);
    }
    if (F.fin) { for (const k of ['roic', 'margem_liquida', 'margem_ebitda', 'ev_ebitda', 'div_liq_ebitda', 'fcf_yield', 'conversao']) poe(k, null, 'na', 'Não se aplica a banco e seguradora'); } else {
      if (holding) for (const k of ['margem_liquida', 'margem_ebitda', 'roic', 'ev_ebitda', 'div_liq_ebitda']) poe(k, null, 'na', 'Holding: o lucro vem das empresas em que tem participação'); else {
        const inv = F.pl != null && dl != null ? F.pl + dl : null;
        if (inv != null && inv <= 0) poe('roic', null, 'na', 'Capital investido negativo'); else poe('roic', F.ebit != null && inv > 0 ? F.ebit * (1 - IRx) / inv * 100 : null, 'ok', semAnual, F.ebit < 0 ? { desf: true } : {});
        poe('margem_liquida', F.lucc != null && F.rec > 0 ? F.lucc / F.rec * 100 : null, 'ok', I.lpa.motivo, F.lucc < 0 ? { desf: true } : {});
        poe('margem_ebitda', ebitda != null && F.rec > 0 ? ebitda / F.rec * 100 : null, 'ok', semAnual);
        if (ebitda != null && ebitda <= 0) for (const k of ['ev_ebitda', 'div_liq_ebitda']) poe(k, null, 'na', 'EBITDA negativo'); else {
          poe('ev_ebitda', cap > 0 && dl != null && ebitda > 0 ? (cap + (F.plm || 0) + pref + dl) / ebitda : null, 'ok', semAnual);
          poe('div_liq_ebitda', dl != null && ebitda > 0 ? dl / ebitda : null, 'ok', semAnual);
        }
      }
      poe('fcf_yield', fcl != null && cap > 0 ? fcl / cap * 100 : null, 'ok', semAnual, fcl < 0 ? { desf: true } : {});
      if (F.luc != null && F.luc <= 0) poe('conversao', null, 'na', 'Prejuízo em 12 meses'); else poe('conversao', F.fco != null && F.luc > 0 ? F.fco / F.luc : null, 'ok', semAnual, F.fco < 0 ? { desf: true } : {});
    }
    if (F.prov12 == null) { const sp = us ? 'Dividendo por ação não encontrado nos documentos da SEC' : 'Proventos da B3 não encontrados'; if (!us && num(tv.dy) != null && tv.dy >= 0 && tv.dy <= 35) poe('dividend_yield', tv.dy, 'unica', sp + ': vale o yield da segunda fonte'); else poe('dividend_yield', null, 'cob', sp); poe('payout', null, 'cob', sp); poe('bazin', null, 'cob', sp); } else {
      poe('dividend_yield', preco > 0 ? F.prov12 / preco * 100 : null);
      if (F.lucc != null && F.lucc <= 0) poe('payout', null, 'na', 'Prejuízo em 12 meses'); else poe('payout', lpa > 0 ? F.prov12 / lpa * 100 : null, 'ok', I.lpa.motivo);
      if (F.prov12 > 0) poe('bazin', F.prov12 / 0.06); else poe('bazin', null, 'na', 'Sem proventos em 12 meses');
    }
    /* v1751: o anunciado usa a data com; o pago sai do caixa. No fim de 2025 muita empresa antecipou dividendo, e um ano depois o anunciado
     * caiu a zero em quem continuava pagando. O caixa consolidado inclui o que vai para sócios de controladas: com muita parte deles, não serve. */
    if (!us) { const minor = F.pl > 0 ? (F.plm || 0) / F.pl : 0, pg = F.dvd == null ? null : porAcao && A.ok !== false && preco > 0 ? F.dvd * porAcao / preco * 100 : cap > 0 ? F.dvd / cap * 100 : null; // por ação, no preço da própria classe, como o P/L
      if (pg > 0 && minor > 0.15) poe('dividendo_pago', null, 'na', 'O caixa junta o que foi pago a sócios de empresas controladas');
      else if (pg > 45) poe('dividendo_pago', null, 'conf', 'Pagamento acima de 45% do valor de mercado');
      else poe('dividendo_pago', pg, 'ok', 'A companhia não separou o pagamento no fluxo de caixa'); }
    const salto = F.rec_ant > 0 && F.rec_tri > 0 ? F.rec_tri / F.rec_ant : null;
    poe('cresc_receita', salto != null && !F.fin ? (salto - 1) * 100 : null, F.fin ? 'na' : 'ok', F.fin ? 'Não se aplica a banco e seguradora' : 'Faltam 8 trimestres seguidos');
    if (F.luc_tri != null && F.luc_ant != null && (F.luc_tri <= 0 || F.luc_ant <= 0)) poe('cresc_lucro', null, 'na', F.luc_tri <= 0 ? 'Prejuízo em 12 meses' : 'Vinha de prejuízo: não há porcentagem que se leia'); else poe('cresc_lucro', F.luc_tri > 0 && F.luc_ant > 0 ? (F.luc_tri / F.luc_ant - 1) * 100 : null, 'ok', 'Faltam 8 trimestres seguidos');

    /* v1754: ficha completa. Nos EUA só entra o que a ficha da SEC permite calcular; o resto não ocupa a linha. */
    { const nf = 'Não se aplica a banco e seguradora', hm = 'Holding: o lucro vem das empresas em que tem participação', pa = (v) => (v != null && porAcao && preco > 0 && v * porAcao ? preco / (v * porAcao) : null), dv = (a, b) => (a != null && b > 0 ? a / b : null), pe = (k, v, m, x) => { if (us && v == null) return; poe(k, v, 'ok', m || semAnual, x); };
      if (F.at > 0) { pe('roa', F.lucc != null ? F.lucc / F.at * 100 : null, I.lpa.motivo, F.lucc < 0 ? { desf: true } : {}); pe('pl_ativo', F.pl != null ? F.pl / F.at : null, '', F.pl < 0 ? { desf: true } : {}); pe('passivo_ativo', F.pl != null ? (F.at - F.pl) / F.at : null); } else for (const k of ['roa', 'pl_ativo', 'passivo_ativo']) pe(k, null);
      const SO_EMPRESA = ['margem_bruta', 'margem_ebit', 'roce', 'giro_ativo', 'p_receita', 'p_ebitda', 'p_ebit', 'p_ativo', 'p_cap_giro', 'ev_ebit', 'div_liq_ebit', 'div_liq_pl', 'div_bruta_pl', 'liq_corrente'];
      if (F.fin) { if (!us) for (const k of [...SO_EMPRESA, 'f_score', 'cagr5_receita']) poe(k, null, 'na', nf); } else {
        const op = !holding, oper = (k, v, m, x) => { if (!op) { if (!us) poe(k, null, 'na', hm); } else pe(k, v, m, x); };
        oper('margem_bruta', F.cpv > 0 && F.rec > 0 ? (F.rec - F.cpv) / F.rec * 100 : null, 'A companhia não abre o custo das vendas'); oper('margem_ebit', F.rec > 0 && F.ebit != null ? F.ebit / F.rec * 100 : null, '', F.ebit < 0 ? { desf: true } : {});
        oper('roce', F.ebit != null && F.at != null && F.pc != null && F.at > F.pc ? F.ebit / (F.at - F.pc) * 100 : null, '', F.ebit < 0 ? { desf: true } : {}); oper('giro_ativo', dv(F.rec, F.at)); oper('p_receita', F.rec > 0 ? pa(F.rec) : null, semN);
        for (const [k, v, m] of [['p_ebitda', ebitda, 'EBITDA negativo'], ['p_ebit', F.ebit, 'EBIT negativo']]) if (op && v != null && v <= 0) { if (!us) poe(k, null, 'na', m); } else oper(k, pa(v));
        if (op && F.ebit != null && F.ebit <= 0) { if (!us) for (const k of ['ev_ebit', 'div_liq_ebit']) poe(k, null, 'na', 'EBIT negativo'); } else { oper('ev_ebit', cap > 0 && dl != null && F.ebit > 0 ? (cap + (F.plm || 0) + pref + dl) / F.ebit : null); oper('div_liq_ebit', dl != null && F.ebit > 0 ? dl / F.ebit : null); }
        pe('p_ativo', pa(F.at), semN); { const g = F.ac != null && F.pc != null ? F.ac - F.pc : null; pe('p_cap_giro', pa(g), '', g < 0 ? { desf: true } : {}); }
        if (F.pl != null && F.pl <= 0) { if (!us) for (const k of ['div_liq_pl', 'div_bruta_pl']) poe(k, null, 'na', 'Patrimônio negativo'); } else { pe('div_liq_pl', dv(dl, F.pl)); pe('div_bruta_pl', dv(F.div, F.pl)); }
        pe('liq_corrente', dv(F.ac, F.pc)); if (!us) poe('f_score', F.pio?.t >= 8 ? F.pio.n : null, 'ok', 'Faltam dados para responder pelo menos 8 das 9 perguntas', { de: F.pio?.t });
      }
      if (!us) for (const [k, c, m] of [['cagr5_receita', 'rec', 'Receita'], ['cagr5_lucro', 'luc', 'Lucro']]) { if (F.fin && c === 'rec') continue; const q = F.c5?.[c];
        if (!q || q[0] == null || q[1] == null) poe(k, null, 'cob', 'Faltam 6 exercícios na CVM'); else if (F.c5.mudou) poe(k, null, 'na', 'A receita mudou de tamanho no período (fusão, venda ou cisão)'); else if (!(q[1] > 0)) poe(k, null, 'na', m + ' sem valor positivo no último exercício'); else if (!(q[0] >= 1e7)) poe(k, null, 'na', m + ' perto de zero ou negativo cinco anos antes: não há porcentagem que se leia'); else poe(k, ((q[1] / q[0]) ** 0.2 - 1) * 100); } }

    /* Provas. ok:null = não deu para testar. */
    const idade = mediaPeriodo(F, hoje), dT = (a, b) => (difere(a, b) == null ? null : difere(a, b) <= 0.04);
    pv.push(P('T1', 'tempo', 'Balanço dentro do prazo', idade == null ? null : idade <= 190 && idade >= 0, F.ate ? 'Último balanço de ' + br(F.ate) : 'Sem balanço', [...FLUXO, ...SALDO]));
    pv.push(P('T2', 'tempo', 'Quatro trimestres seguidos', F.tri.length >= 4 ? F.luc_tri != null || F.rec_tri != null : null, F.tri.length >= 4 && F.luc_tri == null ? 'Falta trimestre na sequência' : '', ['cresc_receita', 'cresc_lucro']));
    pv.push(P('T3', 'tempo', 'Trimestres e balanço do mesmo período', F.tri[0] && F.ate ? F.tri[0].t === F.ate : null, F.tri[0] && F.ate && F.tri[0].t !== F.ate ? 'Trimestre de ' + br(F.tri[0].t) + ' e balanço de ' + br(F.ate) : '', ['cresc_receita', 'cresc_lucro']));
    const mesmo = F.tri[0]?.t === F.ate;
    pv.push(P('M1', 'matemática', 'Lucro de 12 meses por dois caminhos', mesmo ? dT(F.luc, F.luc_tri) : null, 'Exercício + acumulado − ano anterior contra a soma dos 4 trimestres', ['lpa', 'pl', 'roe', 'margem_liquida', 'payout', 'graham', 'conversao', 'cresc_lucro', 'roa']));
    pv.push(P('M2', 'matemática', 'Receita de 12 meses por dois caminhos', mesmo ? dT(F.rec, F.rec_tri) : null, 'Exercício + acumulado − ano anterior contra a soma dos 4 trimestres', ['margem_liquida', 'margem_ebitda', 'cresc_receita', 'margem_bruta', 'margem_ebit', 'giro_ativo', 'p_receita']));
    pv.push(P('M3', 'matemática', 'Patrimônio igual nas duas leituras', mesmo && !us ? dT(F.pl, F.tri[0].pl) : null, '', SALDO));
    pv.push(P('M4', 'matemática', 'Número de ações confirmado', A.ok, A.ok === false ? 'Ações ' + (us ? 'da SEC' : 'da CVM') + ' não batem com o valor de mercado nem com o P/VP da segunda fonte' : A.fonte || '', ['lpa', 'vpa', 'pl', 'pvp', 'payout', 'graham', 'ev_ebitda', 'fcf_yield', 'p_receita', 'p_ebitda', 'p_ebit', 'p_ativo', 'p_cap_giro', 'ev_ebit']));
    const idn = I.pl.v > 0 && I.pvp.v > 0 && I.roe.v != null ? Math.abs(I.pvp.v / I.pl.v * 100 - I.roe.v) <= Math.max(0.3, Math.abs(I.roe.v) * 0.02) : null;
    pv.push(P('M5', 'matemática', 'P/VP ÷ P/L = ROE', idn, '', ['pl', 'pvp', 'roe']));
    pv.push(P('M6', 'matemática', 'Lucro por ação × P/L = cotação', I.pl.v > 0 ? Math.abs(lpa * (preco / lpa) / preco - 1) < 1e-6 && Math.abs(I.lpa.v * I.pl.v / preco - 1) < 0.02 + 0.01 / Math.max(0.01, I.lpa.v) : null, '', ['pl', 'lpa']));
    pv.push(P('C1', 'coerência', 'Lucro não passa da receita', F.fin || holding || F.rec == null || F.lucc == null ? null : F.rec > 0 && Math.abs(F.lucc) <= F.rec * 3, '', ['margem_liquida']));
    pv.push(P('C2', 'coerência', 'EBITDA maior que EBIT e menor que a receita', F.fin || holding || ebitda == null || !(F.rec > 0) ? null : F.da >= 0 && ebitda <= F.rec * 1.5, '', ['margem_ebitda', 'ev_ebitda', 'div_liq_ebitda']));
    pv.push(P('C3', 'coerência', 'Caixa livre em tamanho possível', fcl == null || !(cap > 0) || F.fin ? null : Math.abs(fcl / cap) <= 0.8 && F.capex >= 0, '', ['fcf_yield']));
    pv.push(P('C4', 'coerência', 'Caixa e dívida cabem no ativo', F.at > 0 ? (F.cx || 0) <= F.at && (F.div || 0) <= F.at * (us ? 4 : 1.5) : null, '', ['roic', 'ev_ebitda', 'div_liq_ebitda', 'ev_ebit', 'div_liq_ebit', 'div_liq_pl', 'div_bruta_pl']));
    pv.push(P('C5', 'coerência', 'Proventos em tamanho possível', F.prov12 == null || !(preco > 0) ? null : F.prov12 <= preco * 0.45, F.prov12 > preco * 0.45 ? 'Soma de proventos acima de 45% da cotação: evento extraordinário ou preço antes de desdobramento' : '', ['dividend_yield', 'payout', 'bazin']));
    pv.push(P('C6', 'coerência', 'Base comparável com o ano anterior', salto == null ? null : salto < 2.2 && salto > 0.45, salto != null && !(salto < 2.2 && salto > 0.45) ? 'A receita mudou de tamanho (fusão, venda ou cisão): crescimento não compara a mesma empresa' : '', ['cresc_receita', 'cresc_lucro']));
    if (!us) { /* v1754 */
      pv.push(P('C7', 'coerência', 'Ativo e passivo circulantes cabem no ativo', F.at > 0 && F.ac != null && F.pc != null ? F.ac >= 0 && F.pc >= 0 && F.ac <= F.at * 1.001 && (F.pnc == null || F.pl == null || Math.abs(F.pc + F.pnc + F.pl - F.at) <= F.at * 0.01) : null, 'Circulante, não circulante e patrimônio não somam o ativo', ['liq_corrente', 'p_cap_giro', 'roce']));
      pv.push(P('C8', 'coerência', 'Custo das vendas menor que a receita e EBIT menor que o lucro bruto', F.cpv > 0 && F.rec > 0 && !F.fin ? F.cpv <= F.rec * 2 : null, '', ['margem_bruta'])); }
    pv.push(P('F1', 'fontes', 'Demonstração consolidada', F.grupo == null ? null : true, F.grupo === 'ind' ? 'A companhia só entrega a demonstração individual' : 'Consolidado', [], false));
    pv.push(P('F2', 'fontes', us ? 'Moeda única (dólar)' : 'Moeda única (real)', F.ate ? F.moeda === (us ? 'USD' : 'BRL') : null, '', []));
    pv.push(P('F3', 'fontes', 'Sem reapresentação relevante', F.ate ? !F.reap : null, F.reap ? us ? 'A companhia vendeu ou separou um negócio e refez o ano anterior: crescimento compara bases diferentes' : 'A companhia mudou números do ano anterior ao entregar o balanço novo' + (F.reap.luc ? ' (lucro ' + (F.reap.luc > 0 ? '+' : '') + String(F.reap.luc).replace('.', ',') + '%)' : '') : '', [], false));
    if (us) { /* v1702: o XBRL às vezes traz só uma parte da linha. Diferença de definição passa; diferença de tamanho não. */
      const longe = (a, b, abs, rel) => (a == null || b == null ? null : Math.abs(a - b) <= Math.max(abs, Math.max(Math.abs(a), Math.abs(b)) * rel));
      pv.push(P('U7', 'fontes', 'Caixa livre do mesmo tamanho na segunda fonte', F.fin ? null : longe(I.fcf_yield?.v, num(tv.fcf_yield), 2, 0.4), 'Investimento informado em linhas que não somam o total', ['fcf_yield']));
      const ar = ebitda > 0 && dl != null ? (dl + (F.arro || 0)) / ebitda : null; // a segunda fonte soma o arrendamento à dívida
      pv.push(P('U8', 'fontes', 'Dívida do mesmo tamanho na segunda fonte', F.fin || ar == null || num(tv.dl) == null ? null : longe(ar, tv.dl, 1, 0.4) || longe(dl / ebitda, tv.dl, 1, 0.4), 'Dívida ou EBITDA informados em linhas que não somam o total', ['roic', 'ev_ebitda', 'div_liq_ebitda', 'margem_ebitda']));
      pv.push(P('U9', 'fontes', 'Receita do mesmo tamanho na segunda fonte', F.fin || F.lucc == null || !(F.rec > 0) || num(tv.margem_liquida) == null || !num(tv.ps) || !(tv.cap > 0) ? null : longe(F.lucc / F.rec * 100, tv.margem_liquida, 2, 0.35) || longe(F.rec, tv.cap / tv.ps, 0, 0.2), 'Receita informada em linhas que não somam o total', ['margem_liquida', 'margem_ebitda', 'cresc_receita']));
    }
    /* Segunda fonte: não troca o número oficial, só avisa quando a diferença é grande. */
    const seg = [['pl', 'P/L'], ['pvp', 'P/VP'], ['roe', 'ROE'], ['margem_liquida', 'Margem líquida']].filter(([k]) => I[k].v != null && num(tv[k]) != null);
    const fora = seg.filter(([k]) => difere(I[k].v, tv[k]) > (k === 'pl' ? 0.12 : 0.25)); // P/L tem uma definição só: 22% de folga escondeu o erro do BBAS3
    pv.push(P('F4', 'fontes', 'Segunda fonte concorda', seg.length ? !fora.length : null, fora.length ? fora.map(([k, nome]) => nome + ' ' + String(r(tv[k])).replace('.', ',') + ' na segunda fonte').join('; ') + '. Vale a conta feita com o balanço oficial' : '', [], false));
    /* v1703: duas fontes independentes juntas contra o oficial = leitura nossa sob suspeita (scripts/conferencia-geral.mjs). */
    const cf = F.cf || {}, AF = { lucc: ['lpa', 'pl', 'roe', 'margem_liquida', 'payout', 'graham', 'conversao', 'cresc_lucro', 'roa'], plc: ['vpa', 'pvp', 'roe', 'graham', 'pl_ativo', 'passivo_ativo'], rec: ['margem_liquida', 'margem_ebitda', 'cresc_receita', 'margem_bruta', 'margem_ebit', 'giro_ativo', 'p_receita'], div: ['ev_ebitda', 'div_liq_ebitda', 'roic', 'ev_ebit', 'div_liq_ebit', 'div_liq_pl', 'div_bruta_pl'] }, NC = { lucc: 'Lucro', plc: 'Patrimônio', rec: 'Receita', div: 'Dívida' };
    for (const k of Object.keys(AF)) if (cf[k] && !(F.fin && k === 'rec')) pv.push(P('F5' + k, 'fontes', NC[k] + ' igual na terceira fonte', cf[k] === 'sozinho' ? false : cf[k] === 'igual' ? true : null, cf[k] === 'sozinho' ? 'TradingView e Yahoo concordam entre si e o número lido do balanço não' : '', AF[k]));
    if (F.ret) pv.push(P('F6', 'fontes', 'Sem mudança brusca sem documento novo', false, 'Leitura nova diferente da anterior no mesmo documento: vale a anterior até confirmar', [], false));
    for (const q of pv) if (q.ok === false && q.grave) for (const k of q.afeta) if (I[k] && I[k].st === 'ok') I[k] = { v: null, st: 'conf', motivo: q.nome + ': ' + (q.detalhe || 'não confere'), prova: q.id };
    if (!us) for (const [k, v] of [['pl', tv.pl], ['pvp', tv.pvp], ['roe', tv.roe], ['margem_liquida', tv.margem_liquida], ['lpa', num(tv.pl) > 0 ? preco / tv.pl : null], ['vpa', num(tv.pvp) > 0 ? preco / tv.pvp : null]]) if ((I[k]?.st === 'conf' && /^F5/.test(I[k].prova || '') || I[k]?.st === 'cob' && F.lucc == null && F.luc > 0) && num(v) != null) I[k] = { v: r(v), st: 'ok', motivo: '', sec: true };
    return { I, provas: pv, base: { acoes: n, acoes_fonte: A.fonte, cap: r(cap, 0), acoes_sec: !!A.sec, cap_fonte: A.capOk || !(n > 0 && u) ? 'TradingView' : us ? 'cotação × ações da SEC' : 'cotação × ações da CVM', lpa, vpa, ebitda, dl, fcl, ebit: F.ebit } };
  }

  /* ------------------------------------------------------------ EUA (linha) */
  /** Ação dos EUA: a coleta é de uma fonte; aqui as contas dela têm de fechar entre si e com o balanço anual da SEC. */
  const tvUS = (row) => { const g = (k) => num(row?.[k]); return { cap: g('market_cap_usd'), pl: g('pl'), pvp: g('pvp'), roe: g('roe'), margem_liquida: g('margem_liquida'), fcf_yield: g('fcf_yield'), ev_ebitda: g('ev_ebitda'), dy: g('dividend_yield'), dl: g('net_debt_ebitda'), ps: g('price_sales') }; };
  /** v1702: a ficha serve? Precisa ser tão nova quanto o último balanço que a coleta conhece. */
  const fichaServe = (F, row) => !!(F?.ate && F.mk === 'US' && !(row?.data_competencia_balanco && (Date.parse(row.data_competencia_balanco) - Date.parse(F.ate)) / DIA > 20));
  /** Ação dos EUA. Com a ficha da SEC, os indicadores saem dela, em 12 meses; o que a SEC não traz vem da coleta, marcado (sec). */
  /* v1704: PEG do app = P/L ÷ crescimento médio do lucro nos 3 últimos exercícios da SEC, a mesma conta do Brasil. Sem 4 exercícios, null (vale o da coleta). */
  function pegProprio(F, pl) {
    const A = (F.anos || []).filter((x) => num(x.luc) != null), z = A.at(-1), a = z && A.find((x) => x.a === z.a - 3); if (!a || pl?.st !== 'ok' || pl.sec) return null;
    if (A.some((x) => x.a >= a.a && x.luc <= 0)) return { v: null, st: 'na', motivo: 'Prejuízo em algum dos 4 últimos exercícios' }; const g = ((z.luc / a.luc) ** (1 / 3) - 1) * 100;
    return g <= 0 ? { v: null, st: 'na', motivo: 'O lucro não cresceu em 3 anos' } : g > 50 ? { v: null, st: 'na', motivo: 'Lucro cresceu mais de 50% ao ano: ritmo que não se repete, o PEG enganaria' } : { v: r(pl.v / g), st: 'ok', motivo: '' };
  }
  function provarUS(row, sec, F = null, preco = null, o = {}) {
    const L = provarColetaUS(row, sec), px = num(preco) ?? num(row?.preco_referencia); if (!fichaServe(F, row) || !(px > 0)) return L;
    const res = provar(F, px, tvUS(row), o), B = res.base, I = { ...res.I }, cl = B.fcl, st = I.fcf_yield;
    const der = (k, v, faltou) => { if (st.st !== 'ok') I[k] = { v: null, st: st.st, motivo: st.motivo, ...(st.prova ? { prova: st.prova } : {}) }; else I[k] = v == null ? { v: null, st: 'na', motivo: faltou } : { v: r(v), st: 'ok', motivo: '', ...(cl < 0 ? { desf: true } : {}) }; };
    der('fcf_margin', F.rec > 0 && I.margem_liquida.st === 'ok' ? cl / F.rec * 100 : null, 'Receita em conferência'); der('ev_fcf', cl > 0 && B.dl != null && B.cap > 0 && I.ev_ebitda.st !== 'conf' ? (B.cap + (F.plm || 0) + (F.pref || 0) + B.dl) / cl : null, cl <= 0 ? 'Caixa livre negativo em 12 meses' : 'Dívida em conferência');
    I.peg_ratio = F.lucc <= 0 ? { v: null, st: 'na', motivo: 'Prejuízo em 12 meses' } : pegProprio(F, I.pl) || { ...L.I.peg_ratio, sec: true };
    const CAP = ['pl', 'pvp', 'lpa', 'vpa', 'ev_ebitda', 'fcf_yield', 'ev_fcf', 'dividend_yield', 'payout', 'graham'];
    /* v1704: oficial sozinho contra duas fontes que concordam: mostra o número delas, marcado como fonte secundária. */
    for (const k of Object.keys(I)) { if (I[k].st === 'conf' && /^F5/.test(I[k].prova || '') && L.I[k]?.st === 'ok') I[k] = { ...L.I[k], sec: true }; else if (I[k].st === 'cob' && L.I[k]?.st === 'ok' && !(F.fin && I[k].st === 'na')) I[k] = { ...L.I[k], sec: true }; else if (B.acoes_sec && I[k].st === 'ok' && CAP.includes(k)) I[k] = { ...I[k], sec: true }; }
    return { I, provas: res.provas, base: B, ficha: true };
  }
  function provarColetaUS(row, sec) {
    const g = (k) => num(row?.[k]), I = {}, pv = [], B = sec?.balanco || {}, cap = g('market_cap_usd');
    const pl = g('pl'), pvp = g('pvp'), roe = g('roe'), ml = g('margem_liquida'), ps = g('price_sales'), fy = g('fcf_yield'), fm = g('fcf_margin');
    const poe = (k, v, st, motivo) => { I[k] = { v, st: st || (v == null ? 'cob' : 'ok'), motivo: motivo || (v == null ? 'Faltam dados na fonte' : '') }; };
    for (const k of ['pl', 'pvp', 'roe', 'roic', 'margem_liquida', 'ev_ebitda', 'fcf_yield', 'fcf_margin', 'ev_fcf', 'dividend_yield', 'peg_ratio']) poe(k, g(k));
    poe('div_liq_ebitda', g('net_debt_ebitda')); poe('payout', g('payout_implicito'));
    const prej = ml != null && ml < 0 || roe != null && roe < 0 && !(pvp < 0);
    if (prej) { if (!(pl > 0)) poe('pl', null, 'na', 'Prejuízo em 12 meses'); poe('payout', null, 'na', 'Prejuízo em 12 meses'); poe('peg_ratio', null, 'na', 'Prejuízo em 12 meses'); }
    const entre = (a, b, lo, hi) => (a == null || !b ? null : a / b >= lo && a / b <= hi);
    pv.push(P('U1', 'matemática', 'P/VP ÷ P/L = ROE', pl > 0 && pvp > 0 && roe > 0 ? entre(pvp / pl * 100, roe, 0.55, 1.6) : null, '', ['roe']));
    pv.push(P('U2', 'matemática', 'P/Receita ÷ P/L = margem líquida', pl > 0 && ps > 0 && ml > 0 ? entre(ps / pl * 100, ml, 0.75, 1.3) : null, '', ['margem_liquida']));
    pv.push(P('U3', 'coerência', 'Prejuízo não tem P/L', prej ? !(pl > 0) : null, 'A fonte trouxe P/L positivo com prejuízo em 12 meses', ['pl', 'peg_ratio']));
    const fcfDev = fy != null && fm != null && ps > 0 ? fm / ps : null;
    pv.push(P('U4', 'coerência', 'Caixa livre igual nas duas contas', fcfDev == null || fy === 0 ? null : (fy > 0) === (fcfDev > 0) && (Math.abs(fy - fcfDev) <= 1.5 || entre(fcfDev, fy, 0.5, 2)), 'Caixa livre ÷ valor de mercado e margem de caixa não apontam para o mesmo caixa', ['fcf_yield', 'fcf_margin', 'ev_fcf']));
    pv.push(P('U5', 'fontes', 'Patrimônio perto do balanço da SEC', pvp > 0 && cap > 0 && num(B.patrimonio_liquido) > 0 ? entre(cap / pvp, B.patrimonio_liquido, 0.4, 2.6) : null, 'Último balanço anual entregue à SEC', ['pvp']));
    pv.push(P('U6', 'tempo', 'Balanço dentro do prazo', row?.data_competencia_balanco ? (Date.now() - Date.parse(row.data_competencia_balanco)) / DIA <= 240 : null, 'Último balanço de ' + br(row?.data_competencia_balanco), [], false));
    for (const q of pv) if (q.ok === false && q.grave) for (const k of q.afeta) if (I[k] && I[k].st === 'ok') I[k] = { v: null, st: 'conf', motivo: q.nome + ': ' + (q.detalhe || 'não confere'), prova: q.id };
    return { I, provas: pv };
  }

  /* ---------------------------------------------------- LINHA E CERTIFICADO */
  const CAMPO = Object.freeze({ pl: 'pl', pvp: 'pvp', roe: 'roe', roic: 'roic', margem_liquida: 'margem_liquida', margem_ebitda: 'margem_ebitda', ev_ebitda: 'ev_ebitda', div_liq_ebitda: 'div_liq_ebitda', fcf_yield: 'fcf_yield', dividend_yield: 'dividend_yield', payout: 'payout_implicito', dividendo_pago: 'dividendo_pago', lpa: 'lpa', vpa: 'vpa', conversao: 'conversao_caixa', cresc_receita: 'cresc_receita_12m', cresc_lucro: 'cresc_lucro_12m', ...Object.fromEntries(NOVOS.map((k) => [k, k])) });
  /** Volta a linha ao que veio da coleta. Aplicar duas vezes dá o mesmo resultado que aplicar uma. */
  function desfazer(row) { if (!row?._bruto1699) return row; const { _bruto1699: b, fiscal: _f, ...o } = row; return { ...o, ...b }; }
  /** Guarda só o que mudou: o snapshot americano tem limite de tamanho na borda. */
  const mudou = (bruto, out) => Object.fromEntries(Object.entries(bruto).filter(([k, v]) => v !== (out[k] ?? null)));
  const segundaFonte = (linha) => { const row = desfazer(linha), g = (k, c) => num(row?.[c || k]); return { cap: g('cap', 'valor_mercado_brl'), pl: g('pl'), pvp: g('pvp'), roe: g('roe'), margem_liquida: g('margem_liquida'), fcf_yield: g('fcf_yield'), ev_ebitda: g('ev_ebitda'), dy: g('dy', 'dividend_yield') }; };
  /** v1751: o dividendo da ação, dos dois jeitos. difere: distância que muda a leitura. texto: a explicação que as telas mostram. */
  function dividendos(row) {
    const an = num(row?.dividend_yield), pg = num(row?.dividendo_pago), P1 = (v) => v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
    const difere = an != null && pg != null && Math.abs(an - pg) >= 1.5 && Math.max(an, pg) >= 1.5 * Math.min(an, pg);
    const semPago = pg == null && row?.fiscal?.st?.dividendo_pago === 'na' && /controladas/.test(row.fiscal.mot?.dividendo_pago || '');
    const texto = semPago ? 'Dividendo pago sem número: o caixa da empresa junta o que foi pago a sócios de empresas controladas.' : !difere ? '' : pg > an ? `Pagou ${P1(pg)} do preço em 12 meses, mas anunciou só ${P1(an)}: parte do que entrou na conta foi anunciada antes e pode não se repetir.` : `Anunciou ${P1(an)} do preço em 12 meses, mas pagou só ${P1(pg)}: parte ainda vai ser paga ou foi anunciada há pouco.`;
    return { an, pg, difere, texto };
  }
  const nOk = (I) => Object.values(I).filter((x) => x.st === 'ok').length;
  /** Resumo que viaja com a linha: situação e motivo só do que não está liberado. */
  function selo(res, F) {
    const st = {}, mot = {}, av = res.provas.filter((p) => p.ok === false && !p.grave).map((p) => p.nome + (p.detalhe ? ': ' + p.detalhe : ''));
    for (const [k, x] of Object.entries(res.I)) { if (x.st !== 'ok') { st[k] = x.st; mot[k] = x.motivo; } else if (x.desf) st[k] = 'desf'; }
    return { v: FORMULAS_VERSAO, ate: F?.ate || null, ok: nOk(res.I), fora: Object.values(res.I).filter((x) => x.st === 'conf').length, provas: res.provas.filter((p) => p.ok !== null).length, falhas: res.provas.filter((p) => p.ok === false).map((p) => p.id), st, mot, avisos: av };
  }
  /** Aplica o resultado na linha dos Rankings. Reprovado e não aplicável ficam sem valor: não aparecem e não votam. */
  function aplicar(row, F, o = {}) {
    if (!row) return row;
    row = desfazer(row);
    const tv = segundaFonte(row), preco = num(o.preco) ?? num(row.preco_referencia) ?? num(row.preco);
    if (!F || !F.ate || !(preco > 0)) return { ...row, fiscal: { v: FORMULAS_VERSAO, ate: null, ok: 0, fora: 0, provas: 0, falhas: [], st: { tudo: 'unica' }, mot: { tudo: 'Sem balanço oficial ligado a este código: os números vêm de uma fonte só' }, avisos: [] } };
    const res = provar(F, preco, tv, o), out = { ...row }, bruto = {};
    for (const c of [...Object.values(CAMPO), 'dpa_12m', 'valor_mercado_brl', 'data_competencia_balanco']) bruto[c] = row[c] ?? null;
    for (const [k, c] of Object.entries(CAMPO)) if (res.I[k]) out[c] = res.I[k].v;
    if (res.I.f_score?.v != null) out.f_score_de = F.pio.t;
    out.dpa_12m = F.prov12 > 0 && res.I.dividend_yield.st === 'ok' ? F.prov12 : null;
    if (!(num(out.valor_mercado_brl) > 0) || (res.base.cap > 0 && res.provas.some((p) => p.id === 'M4' && p.ok) && difere(out.valor_mercado_brl, res.base.cap) > 0.3)) out.valor_mercado_brl = res.base.cap;
    out.data_competencia_balanco = F.ate; out._bruto1699 = mudou(bruto, out); out.fiscal = selo(res, F);
    out.fiscal.cap = res.base.cap; out.fiscal.cap_fonte = res.base.cap_fonte; out.fiscal.cap_preco = preco; // valor de mercado que entrou no FCF Yield e no EV/EBITDA
    /* v1701: EV/EBITDA de ciclo usa o balanço, com a parte dos sócios minoritários; antes a dívida era deduzida dos múltiplos. */
    if (!F.fin && res.base.ebitda != null && res.base.dl != null) { out.ebitda_brl = res.base.ebitda; out.divida_liquida_brl = res.base.dl; out.minoritarios_brl = F.plm || 0; }
    /* v1701: o provento anual da CVM é por ação; a unit soma várias. Sem isto, o Bazin histórico da unit saía 3 a 5 vezes menor. */
    if (F.unit > 1 && Array.isArray(row.dividendos_anuais) && /por ação|÷ ações/.test(String(row.dividendos_anuais_fonte || ''))) { out._bruto1699.dividendos_anuais = row.dividendos_anuais; out.dividendos_anuais = row.dividendos_anuais.map((x) => ({ ...x, dpa: r(x.dpa * F.unit, 4) })); }
    if (out.margem_ebitda != null) out.margem_ebitda_fonte = 'CVM · 12 meses até ' + br(F.ate) + ' · (EBIT + D&A) ÷ receita';
    return out;
  }
  function aplicarUS(row, sec, F = null, o = {}) {
    if (!row) return row;
    const base = desfazer(row), res = provarUS(base, sec, F, o.preco, o), out = { ...base }, of = !!res.ficha;
    const C = of ? { ...CAMPO, div_liq_ebitda: 'net_debt_ebitda', fcf_margin: 'fcf_margin', ev_fcf: 'ev_fcf', peg_ratio: 'peg_ratio' } : { div_liq_ebitda: 'net_debt_ebitda', payout: 'payout_implicito' };
    /* v1754: a ficha completa dos EUA é calculada no aparelho (o arquivo da coleta tem teto de 3 MB). */
    const ks = Object.keys(res.I).filter((k) => (!of || C[k]) && (o.completa || !NOVOS.includes(k))), DOC = of ? { data_competencia_balanco: F.ate, documento_balanco_tipo: F.form, ...(F.doc && (F.cik || base.cik) && F.doc !== base.documento_balanco_id ? { documento_balanco_id: F.doc, documento_balanco_url: 'https://www.sec.gov/Archives/edgar/data/' + Number(F.cik || base.cik) + '/' + F.doc.replace(/-/g, '') + '/', documento_balanco_publicado_em: F.doc_em } : {}) } : {};
    out._bruto1699 = Object.fromEntries([...ks.map((k) => C[k] || k), ...Object.keys(DOC)].map((c) => [c, base[c] ?? null]));
    for (const k of ks) { const x = res.I[k], c = C[k] || k; if (of) out[c] = x.v; else if (x.st !== 'ok') out[c] = null; }
    Object.assign(out, DOC); out._bruto1699 = mudou(out._bruto1699, out);
    { const s = selo(res, { ate: of ? F.ate : base.data_competencia_balanco || null }); if (of) { s.of = 1; s.cap = res.base.cap; s.cap_fonte = res.base.cap_fonte; s.cap_preco = num(o.preco) ?? num(base.preco_referencia); const q = ks.filter((k) => res.I[k].sec && res.I[k].st === 'ok'); if (q.length) s.sec = q; } if (!Object.keys(s.st).length) { delete s.st; delete s.mot; } if (!s.falhas.length) delete s.falhas; if (!s.avisos.length) delete s.avisos; out.fiscal = s; }
    return out;
  }

  /** Mediana dos exercícios, só quando a empresa é a mesma (sem salto de receita). k: 'luc' ou 'fcl'. */
  function medianaAnos(F, k) {
    const A = F?.anos || []; if (A.length < 3) return null;
    for (let i = 1; i < A.length; i++) if (A[i].rec > 0 && A[i - 1].rec > 0 && (A[i].rec / A[i - 1].rec > 2.2 || A[i].rec / A[i - 1].rec < 0.45)) return null;
    const v = A.map((x) => num(x[k])).filter((x) => x != null).sort((p, q) => p - q); if (v.length < 3) return null;
    return v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
  }
  /** Limpa uma ficha que veio de fora (aparelho → servidor): só campos conhecidos, número finito e texto curto. */
  function limparFicha(x) {
    if (!x || typeof x !== 'object') return null;
    const o = {}, T = ['tk', 'mk', 'moeda', 'cnpj', 'ate', 'form', 'doc_em', 'grupo', 'acoes_em'], N = ['doc_v', 'rec', 'ebit', 'luc', 'lucc', 'fco', 'capex', 'da', 'at', 'pl', 'plm', 'cx', 'div', 'plc', 'acoes', 'acoes_fre', 'rec_tri', 'luc_tri', 'rec_ant', 'luc_ant', 'prov12', 'prov_n', 'prov_hist', 'unit', ...(x.mk === 'US' ? ['pref', 'imp', 'arro', 'desc', 'sic'] : [])], US = x.mk === 'US';
    for (const k of T) o[k] = typeof x[k] === 'string' && x[k].length <= 24 ? x[k] : null;
    for (const k of N) o[k] = typeof x[k] === 'number' && Number.isFinite(x[k]) && Math.abs(x[k]) < 1e14 ? x[k] : null;
    const L = (l, n, f) => (Array.isArray(l) ? l.slice(0, n).map(f) : []), n = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
    o.tri = L(x.tri, 8, (q) => ({ t: /^\d{4}-\d{2}-\d{2}$/.test(String(q?.t)) ? q.t : '', rec: n(q?.rec), luc: n(q?.luc), pl: n(q?.pl) })).filter((q) => q.t);
    o.anos = L(x.anos, 5, (q) => ({ a: n(q?.a), rec: n(q?.rec), luc: n(q?.luc), fcl: n(q?.fcl) }));
    o.fin = x.fin === true; o.reap = x.reap && typeof x.reap === 'object' ? { luc: n(x.reap.luc), rec: n(x.reap.rec) } : null;
    // v1700: campos novos só entram quando existem, para a foto antiga continuar com o mesmo código.
    if (US && n(x.sbc) > 0) o.sbc = x.sbc;
    for (const k of DESTINO) if (n(x[k]) != null && x[k] >= 0 && x[k] < 1e14) o[k] = x[k];
    for (const k of BASE_NOVA) if (n(x[k]) != null && Math.abs(x[k]) < 1e14) o[k] = x[k]; // v1754
    if (x.c5 && typeof x.c5 === 'object') o.c5 = { a: n(x.c5.a), rec: L(x.c5.rec, 2, n), luc: L(x.c5.luc, 2, n), ...(x.c5.mudou ? { mudou: 1 } : {}) };
    if (x.pio && typeof x.pio === 'object') o.pio = { a: n(x.pio.a), n: n(x.pio.n), t: n(x.pio.t), b: L(x.pio.b, 9, n) };
    const C = (c) => (c && typeof c === 'object' ? Object.fromEntries(Object.entries(c).filter(([k, v]) => /^[a-z0-9]{2,6}$/.test(k) && (US ? /^[\w:+>÷ çõ-]{1,170}$/ : /^[\d.+]{1,60}$/).test(String(v))).slice(0, 30)) : null), D = (d) => ((US ? /^\d{10}-\d{2}-\d{6}$/ : /^\d{1,10}$/).test(String(d ?? '')) ? String(d) : null);
    if (US && /^\d{1,10}$/.test(String(x.cik ?? ''))) o.cik = String(x.cik);
    if (x.cf && typeof x.cf === 'object') o.cf = Object.fromEntries(Object.entries(x.cf).filter(([k, v]) => /^(rec|lucc|plc|fco|div)$/.test(k) && /^(igual|confirma|sozinho|cada_um|sem)$/.test(String(v)))); if (x.ret) o.ret = { n: n(x.ret.n), em: /^\d{4}-\d{2}-\d{2}$/.test(String(x.ret.em)) ? x.ret.em : null, m: {} };
    if (x.fz === 1) o.fz = 1; if (D(x.doc)) o.doc = D(x.doc); if (x.ct) o.ct = C(x.ct);
    if (x.dfp && /^\d{4}-\d{2}-\d{2}$/.test(x.dfp.ate || '')) o.dfp = { ate: x.dfp.ate, v: n(x.dfp.v), ...(D(x.dfp.doc) ? { doc: D(x.dfp.doc) } : {}), ...(x.dfp.ct ? { ct: C(x.dfp.ct) } : {}) };
    if (x.pc && typeof x.pc === 'object') o.pc = Object.fromEntries(['fco', 'capex'].filter((k) => Array.isArray(x.pc[k])).map((k) => [k, x.pc[k].slice(0, 3).map(n)]));
    return /^\d{4}-\d{2}-\d{2}$/.test(o.ate || '') ? o : null;
  }

  /* ------------------------------------------ CAIXA: GERAR, REDUZIR DÍVIDA E DISTRIBUIR (v1700) */
  /** Memória do FCF Yield e o que sobra depois das obrigações. São três perguntas diferentes: quanto o negócio gera,
   *  quanto sobra para reduzir dívida e quanto dá para distribuir. Yield alto responde só à primeira. */
  function memoriaCaixa(F, cap) {
    if (!F || F.fin || F.fco == null || F.capex == null) return null;
    const fcl = F.fco - F.capex, c = num(cap), junto = F.jmix > 0, us = F.mk === 'US', sabe = us || (!junto && (F.jurf != null || F.jurop != null)); // nos EUA a regra contábil (ASC 230) põe todo juro pago nas operações
    const juros = sabe ? F.jurf || 0 : null, arr = F.arr ?? null, sobra = sabe ? fcl - juros - (arr || 0) : null;
    const A = (F.anos || []).filter((x) => num(x.fcl) != null), pos = A.filter((x) => x.fcl > 0).length, dl = F.div != null && F.cx != null ? F.div - F.cx : null, pago = F.dvd != null || F.rcp != null ? (F.dvd || 0) + (F.rcp || 0) : null;
    const recorrente = A.length >= 4 ? pos >= A.length - 1 : null;
    const divida = dl == null || sobra == null ? 'sem dado' : dl <= 0 ? 'caixa líquido' : sobra <= 0 ? 'sem folga' : 'com folga';
    const distrib = sobra == null ? 'sem dado' : sobra <= 0 ? 'não demonstrada' : recorrente !== true || (F.lucc != null && F.lucc <= 0) ? 'não comprovada' : pago != null && pago > sobra ? 'acima do que sobrou' : 'coberta no período';
    /* Dupla contagem: só se desconta do caixa livre o que foi pago no financiamento (6.03). Juro pago nas operações já
     * saiu de lá e não é descontado de novo. "provado" exige que as linhas do 6.01 somem o total, sem nada escondido. */
    const juroNoCaixa = us && !(F.jurop > 0) ? 'dentro' : F.jurop > 0 ? 'parte' : F.fz === 1 && F.jurf != null ? 'não' : 'sem prova';
    return { juroNoCaixa, contadoUmaVez: juroNoCaixa === 'não' && !(F.arrop > 0), jurosDevolvidos: F.jurad ?? null, ate: F.ate, fco: F.fco, capex: F.capex, fcl, cap: c, yield: c > 0 ? fcl / c * 100 : null, juros, jurosNasOperacoes: F.jurop ?? null, jurosJuntos: junto, arr, sobra, dvd: F.dvd ?? null, rcp: F.rcp ?? null, pago, aq: F.aq ?? null, vd: F.vd ?? null, dl, anosParaPagar: dl > 0 && sobra > 0 ? dl / sobra : null, positivos: pos, exercicios: A.length, recorrente, divida, distrib, pc: F.pc || null, ct: F.ct || {}, dfp: F.dfp || null, doc: F.doc || null };
  }

  /* ------------------------------------------------- PROVENIÊNCIA DE CADA INDICADOR (v1700) */
  /** Parcelas de cada indicador. cotação e valor de mercado são dado de mercado, não documento. */
  const PARCELAS = Object.freeze({ lpa: ['lucc', 'acoes'], vpa: ['pl', 'acoes'], pl: ['cotacao', 'lucc', 'acoes'], pvp: ['cotacao', 'pl', 'acoes'], roe: ['lucc', 'pl'], roic: ['ebit', 'pl', 'div', 'cx'], margem_liquida: ['lucc', 'rec'], margem_ebitda: ['ebit', 'da', 'rec'], ev_ebitda: ['cap', 'div', 'cx', 'ebit', 'da'], div_liq_ebitda: ['div', 'cx', 'ebit', 'da'], fcf_yield: ['fco', 'capex', 'cap'], conversao: ['fco', 'luc'], dividend_yield: ['prov', 'cotacao'], dividendo_pago: ['dvd', 'acoes', 'cotacao'], payout: ['prov', 'lucc', 'acoes'], cresc_receita: ['tri'], cresc_lucro: ['tri'], graham: ['lucc', 'pl', 'acoes'], bazin: ['prov'], margem_bruta: ['cpv', 'rec'], margem_ebit: ['ebit', 'rec'], roa: ['lucc', 'at'], roce: ['ebit', 'at', 'pc'], giro_ativo: ['rec', 'at'], p_receita: ['cotacao', 'rec', 'acoes'], p_ebitda: ['cotacao', 'ebit', 'da', 'acoes'], p_ebit: ['cotacao', 'ebit', 'acoes'], p_ativo: ['cotacao', 'at', 'acoes'], p_cap_giro: ['cotacao', 'ac', 'pc', 'acoes'], ev_ebit: ['cap', 'div', 'cx', 'ebit'], div_liq_ebit: ['div', 'cx', 'ebit'], div_liq_pl: ['div', 'cx', 'pl'], div_bruta_pl: ['div', 'pl'], liq_corrente: ['ac', 'pc'], pl_ativo: ['pl', 'at'], passivo_ativo: ['pl', 'at'], cagr5_receita: ['anual'], cagr5_lucro: ['anual'], f_score: ['anual'], fcf_margin: ['fco', 'capex', 'rec'], ev_fcf: ['cap', 'div', 'cx', 'fco', 'capex'], peg_ratio: ['cotacao', 'lucc', 'acoes'] });
  const FALTA_RASTRO = Object.freeze({ acoes: 'nº de ações sem conta', cotacao: 'cotação de mercado', cap: 'valor de mercado do TradingView', prov: 'proventos da B3 sem protocolo', tri: 'trimestres anteriores sem documento guardado', anual: 'balanços anuais sem protocolo guardado' });
  /** Um indicador aprovado: a parte contábil é oficial? Cada parcela tem documento e conta? */
  function rastro(a, k) {
    const x = a?.indicadores?.[k], F = a?.entrada?.ficha; if (!x || x.st !== 'ok') return null;
    if (!F || x.sec) return { oficial: false, completa: false, falta: [F ? 'número do TradingView: o balanço não traz a linha ou não bateu com duas fontes' : 'coleta de uma fonte secundária'] };
    const us = a.mk === 'US', falta = [], capTv = !/^cotação ×/.test(a.base?.cap_fonte || ''), fluxo = ['lucc', 'luc', 'ebit', 'da', 'rec', 'fco', 'capex', 'dvd', 'cpv'];
    let oficial = true;
    for (const p of PARCELAS[k] || []) {
      if (us && ((p === 'acoes' && F.ct?.acoes) || (p === 'prov' && F.ct?.dpa))) continue; // nos EUA o próprio documento traz ações e dividendo
      if (p === 'cap') { if (capTv) oficial = false; falta.push(capTv ? FALTA_RASTRO.cap : FALTA_RASTRO.cotacao); } else if (FALTA_RASTRO[p]) falta.push(FALTA_RASTRO[p]);
      else if (!F.ct?.[p] || !F.doc || (fluxo.includes(p) && F.form !== 'DFP' && F.form !== '10-K' && !F.dfp?.doc)) falta.push('conta não gravada');
    }
    return { oficial, completa: !falta.length, falta: [...new Set(falta)] };
  }
  /** Nível de origem de um indicador aprovado. Exclusivo: cada indicador cai em um só.
   *  completo = documento e conta da CVM em cada parcela · oficial = parte contábil da CVM ou da B3, mas alguma parcela
   *  sem protocolo ou conta · secundario = alguma parcela além da cotação vem de fonte secundária. */
  function nivel(a, k) { const q = rastro(a, k); return !q ? null : q.completa ? 'completo' : q.oficial ? 'oficial' : 'secundario'; }
  /** Conta dos níveis. aprovados = completos + soOficiais + secundarios. oficiais = completos + soOficiais; parciais = soOficiais + secundarios. */
  function proveniencia(foto) {
    const n = { previstos: 0, aprovados: 0, retirados: 0, naoSeAplica: 0, semDado: 0, completos: 0, soOficiais: 0, secundarios: 0 };
    for (const a of foto?.ativos || []) for (const [k, x] of Object.entries(a.indicadores)) {
      n.previstos++;
      if (x.st === 'ok') { n.aprovados++; n[{ completo: 'completos', oficial: 'soOficiais', secundario: 'secundarios' }[nivel(a, k)]]++; }
      else if (x.st === 'conf') n.retirados++; else if (x.st === 'na') n.naoSeAplica++; else n.semDado++;
    }
    n.oficiais = n.completos + n.soOficiais; n.parciais = n.soOficiais + n.secundarios;
    n.fecha = n.completos + n.soOficiais + n.secundarios === n.aprovados && n.aprovados + n.retirados + n.naoSeAplica + n.semDado === n.previstos;
    return n;
  }

  /* ------------------------------------------------------- PREÇO JUSTO (DCF) */
  /** Conta do valor justo refeita do zero, para conferir quem calculou. d: {fcl,wacc,cresc,perp,anos,dl,acoes,preco,faixa}. */
  function provarValorJusto(d, F = null) {
    const pv = [], ok = (v) => num(v) != null;
    const conta = (fcl) => { let pvp = 0, fl = fcl; for (let i = 1; i <= d.anos; i++) { fl *= 1 + d.cresc; pvp += fl / (1 + d.wacc) ** i; } const t = fl * (1 + d.perp) / (d.wacc - d.perp) / (1 + d.wacc) ** d.anos; return { ev: pvp + t, t, preco: (pvp + t - d.dl) / d.acoes }; };
    if (![d.fcl, d.wacc, d.cresc, d.perp, d.anos, d.dl, d.acoes, d.preco].every(ok)) return { ok: false, provas: [P('V0', 'valor justo', 'Todas as premissas presentes', false, 'Falta premissa')], premissas: 'insuficientes' };
    const taxas = d.wacc > d.perp; pv.push(P('V1', 'valor justo', 'Taxa de desconto maior que o crescimento eterno', taxas));
    const x = taxas ? conta(d.fcl) : null;
    pv.push(P('V2', 'valor justo', 'Valor terminal e dívida descontada uma vez', x ? Math.abs(x.preco / d.preco - 1) <= 0.005 : false));
    if (F?.acoes_ok) pv.push(P('V3', 'valor justo', 'Mesmo número de ações da ficha', Math.abs(d.acoes / F.acoes_ok - 1) <= 0.02));
    if (F?.dl != null) pv.push(P('V4', 'valor justo', 'Mesma dívida líquida do balanço', Math.abs(d.dl - F.dl) <= Math.max(1e6, Math.abs(F.dl) * 0.02)));
    if (F?.fcl != null && !d.outraBase) pv.push(P('V5', 'valor justo', 'Caixa livre de 12 meses da ficha', Math.abs(d.fcl - F.fcl) <= Math.max(1e6, Math.abs(F.fcl) * 0.02)));
    const f = d.faixa; if (f) pv.push(P('V6', 'valor justo', 'Cenários em ordem', [f.conservador, f.base, f.otimista].filter(ok).every((v, i, a) => !i || v >= a[i - 1])));
    pv.push(P('V7', 'valor justo', 'Balanço e cotação na mesma moeda', d.moeda_ok !== false));
    /* Matemática certa não é premissa boa: a sensibilidade fica separada. */
    const menos = x ? conta(d.fcl * 0.9).preco : null, queda = x && x.preco > 0 ? r((menos / x.preco - 1) * 100, 1) : null, terminal = x && x.ev > 0 ? r(x.t / x.ev * 100, 0) : null;
    return { ok: pv.every((p) => p.ok !== false), provas: pv, sensibilidade: { menos10: r(menos), queda, terminal }, premissas: queda != null && (queda <= -18 || terminal >= 75) ? 'frágeis' : 'razoáveis' };
  }

  /* ------------------------------------------------------------ CERTIFICADO */
  /** Texto canônico: chaves em ordem, para o mesmo conteúdo dar sempre o mesmo código. */
  const canon = (x) => (x === undefined ? 'null' : x === null || typeof x !== 'object' ? JSON.stringify(x) : Array.isArray(x) ? '[' + x.map(canon).join(',') + ']' : '{' + Object.keys(x).filter((k) => x[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + canon(x[k])).join(',') + '}');
  function codigo(x) { const s = canon(x); let a = 0x811c9dc5, b = 0x1000193; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ (c + i), 0x85ebca6b); } return ((a >>> 0).toString(36) + (b >>> 0).toString(36)).toUpperCase().slice(0, 10); }
  const congela = (o) => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(congela); } return o; };
  /** ativos: [{tk, mk, preco, preco_em, preco_fonte, ficha|row, sec, tv}]. Devolve a foto congelada de uma geração. */
  function certificar(ativos, o = {}) {
    const em = o.em || new Date().toISOString(), hoje = o.hoje || new Date(Date.parse(em) - 3 * 36e5).toISOString().slice(0, 10); // dia de Brasília
    const A = (ativos || []).map((a) => {
      const us = a.mk === 'US', fu = us && fichaServe(a.ficha, a.row) ? a.ficha : null, res = us ? provarUS(a.row || {}, a.sec, fu, a.preco, { hoje }) : a.ficha?.ate ? provar(a.ficha, a.preco, a.tv || {}, { hoje }) : null;
      return { tk: a.tk, mk: us ? 'US' : 'BR', moeda: us ? 'USD' : 'BRL', preco: num(a.preco), preco_em: a.preco_em || null, preco_fonte: a.preco_fonte || null, balanco: us ? fu?.ate || a.row?.data_competencia_balanco || null : a.ficha?.ate || null, documento: us ? fu?.form || a.row?.documento_balanco_tipo || null : a.ficha?.form ? a.ficha.form + (a.ficha.doc_v > 1 ? ' versão ' + a.ficha.doc_v : '') : null, entrada: us ? { row: a.row || null, sec: a.sec?.balanco || null, ...(fu ? { ficha: fu } : {}) } : { ficha: a.ficha || null, tv: a.tv || {} }, indicadores: o.completa ? res?.I || {} : Object.fromEntries(Object.entries(res?.I || {}).filter(([k]) => !NOVOS.includes(k))), // v1754: o certificado do duelo lista só o que o duelo imprime
        provas: res?.provas || [], base: res?.base || null };
    });
    const taxas = o.taxas ? Object.fromEntries(Object.entries(o.taxas).map(([k, t]) => [k, { v: t.v, data: t.data, st: t.st }])) : null;
    const corpo = { formulas: FORMULAS_VERSAO, hoje, ativos: A, taxas, ...(o.completa ? { completa: true } : {}) };
    return congela({ id: 'DT-' + hoje.replace(/-/g, '').slice(2) + '-' + codigo(corpo), em, ...corpo });
  }
  /** Refaz a conta com a entrada guardada. Igual = o relatório pode ser reproduzido. */
  function reproduz(foto) {
    if (!foto) return false;
    const A = foto.ativos.map((a) => ({ tk: a.tk, mk: a.mk, preco: a.preco, preco_em: a.preco_em, preco_fonte: a.preco_fonte, ...(a.mk === 'US' ? { row: a.entrada.row, sec: a.entrada.sec ? { balanco: a.entrada.sec } : null, ficha: a.entrada.ficha || null } : { ficha: a.entrada.ficha, tv: a.entrada.tv }) }));
    return certificar(A, { em: foto.em, hoje: foto.hoje, taxas: foto.taxas, completa: foto.completa === true }).id === foto.id;
  }
  /** Mínimo para gerar: cotação de cada ativo e pelo menos 4 indicadores aprovados em cada um. */
  function minimo(foto) {
    const falta = [];
    for (const a of foto?.ativos || []) {
      if (!(a.preco > 0)) falta.push(a.tk + ': sem cotação');
      const l = Object.values(a.indicadores), ok = l.filter((x) => x.st === 'ok').length; if (l.length && ok < 4) falta.push(a.tk + ': só ' + ok + ' indicadores conferidos');
    }
    return { ok: !falta.length, falta };
  }
  const ROTULO = Object.freeze({ na: 'não se aplica', conf: 'em conferência', cob: 'faltam dados', unica: 'uma fonte só' });
  /** Linhas prontas do certificado, iguais em todos os PDFs. */
  function textoCertificado(foto) {
    if (!foto) return null;
    const A = foto.ativos, cont = (f) => A.reduce((s, a) => s + Object.values(a.indicadores).filter(f).length, 0), hora = (t) => { const d = new Date(t); return Number.isFinite(+d) ? d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '') : 'sem hora'; };
    const ok = cont((x) => x.st === 'ok'), fora = cont((x) => x.st === 'conf'), sem = A.filter((a) => !a.provas.length).map((a) => a.tk), taxas = Object.values(foto.taxas || {}), tx = taxas.filter((t) => t.st === 'conferida').length;
    const pv = proveniencia(foto), temBR = A.some((a) => a.mk === 'BR'), temUS = A.some((a) => a.mk === 'US'), usOf = A.some((a) => a.mk === 'US' && a.entrada?.ficha), org = [temBR ? 'da CVM ou da B3' : '', temUS ? 'da SEC' : ''].filter(Boolean).join(', ');
    const linhas = [
      ['Código da foto', foto.id], ['Gerado em', hora(foto.em)],
      ['Previstos', pv.previstos + ' indicadores = ' + pv.aprovados + ' aprovados + ' + pv.retirados + ' retirados + ' + pv.naoSeAplica + ' não se aplicam + ' + pv.semDado + ' sem dado'],
      ['Aprovados', pv.aprovados + ' com a conta refeita = ' + pv.completos + ' (A) + ' + pv.soOficiais + ' (B) + ' + pv.secundarios + ' (C). Cada um está em um nível só'],
      ['A · Completo', pv.completos + ': documento e conta oficial em cada parcela'],
      ['B · Oficial', pv.soOficiais + ': parte contábil ' + org + ', com alguma parcela sem protocolo (' + (temBR ? 'número de ações, proventos, ' : '') + 'trimestres antigos) ou com cotação de mercado'],
      ['C · Secundária', pv.secundarios + ': usam valor de mercado ou número de fonte secundária'],
      ['Somas', 'fonte oficial = A + B = ' + pv.oficiais + ' · rastro parcial = B + C = ' + pv.parciais + '. O nível B entra nas duas, por isso elas não se somam'],
      ...A.map((a) => [a.tk, (a.preco > 0 ? 'cotação de ' + hora(a.preco_em || foto.em) : 'sem cotação') + ' · ' + (a.balanco ? 'balanço de ' + br(a.balanco) + (a.documento ? ' (' + a.documento + (a.entrada?.ficha?.doc ? ', documento ' + a.entrada.ficha.doc : '') + ')' : '') : 'sem balanço oficial') + ' · ' + a.moeda]),
      ['Resultado', 'soma de 12 meses; saldos do último balanço'], ['Fontes', [A.some((a) => a.mk === 'BR') ? 'CVM (balanços e ações), B3 (proventos), TradingView (cotação e valor de mercado)' : '', A.some((a) => a.mk === 'US') ? usOf ? 'SEC (10-K e 10-Q, 12 meses) e TradingView (cotação e o que está no nível C)' : 'SEC (balanço anual) e TradingView' : ''].filter(Boolean).join('; ')],
      ...(taxas.length ? [['Taxas', tx + ' de ' + taxas.length + ' conferidas']] : []), ['Fórmulas', foto.formulas]];
    const excl = []; for (const a of A) { for (const [k, x] of Object.entries(a.indicadores)) if (x.st !== 'ok') excl.push({ tk: a.tk, k, nome: NOMES[k] || k, st: x.st, rotulo: ROTULO[x.st] || x.st, motivo: x.motivo }); }
    const avisos = []; for (const a of A) for (const p of a.provas) if (p.ok === false && !p.grave) avisos.push(a.tk + ' · ' + p.nome + ': ' + p.detalhe);
    for (const tk of sem) avisos.push(tk + ' · sem balanço oficial ligado ao código: números de uma fonte só');
    return { titulo: fora || sem.length || !pv.fecha ? 'Cálculo conferido, com ressalvas' : 'Cálculo conferido', linhas, proveniencia: pv, excluidos: excl, avisos, nota: 'Este selo garante que a conta foi refeita e passou nas provas. Não é comprovação documental de todos os números: só os do nível A têm documento e conta em cada parcela. Também não diz se o método ou as premissas servem para a empresa.' };
  }
  /** Texto de um indicador: valor formatado ou o motivo de não ter valor. */
  function mostra(fiscal, k, texto) { const s = fiscal?.st?.[k]; return s && s !== 'desf' && s !== 'unica' ? ROTULO[s] || s : texto; }

  /* --------------------------------------------------------------- TEXTO IA */
  /** Afirmações da IA que os dados certificados desmentem. Devolve o motivo ou null. ctx: {ativos:{tk:{fiscal, ind, corr}}}. */
  function contradiz(texto, ctx) {
    const A = ctx?.ativos || {}, tks = Object.keys(A), frases = String(texto || '').split(/(?<=[.!?])\s+|\n+/);
    for (const f of frases) {
      if (/\b(gest[aã]o de custos|controle de custos|disciplina de capital|vantagem competitiva|qualidade da gest[aã]o)\b/i.test(f) && !/\b(não|sem|falta)\b/i.test(f) && !/\?$/.test(f)) return 'O texto afirma algo que os dados do relatório não mostram.';
      const cit = tks.filter((t) => f.toUpperCase().includes(t)), alvo = cit.length ? cit : tks.length === 1 ? tks : []; if (!alvo.length) continue;
      const neg = /\b(não|nem|sem|apesar|embora|contra|falta|ausência|menos)\b/i.test(f);
      for (const t of alvo) {
        const a = A[t], v = (k) => num(a.ind?.[k]?.v ?? a.ind?.[k]);
        if (!neg && a.corr != null && a.corr < 0 && /(prote[cç][aã]o|hedge|defesa|blindagem)[^.]{0,40}(cambi|d[oó]lar)|(cambi|d[oó]lar)[^.]{0,30}(prote[cç][aã]o|hedge)/i.test(f)) return t + ' cai quando o dólar sobe: não é proteção cambial.';
        if (!neg && v('roe') != null && v('roe') < 0 && /(lucrativ|rentabilidade (s[oó]lida|alta|elevada|robusta)|bom retorno)/i.test(f)) return t + ' teve prejuízo em 12 meses.';
        if (!neg && v('fcf_yield') != null && v('fcf_yield') > 0 && /(queima|consumo) de caixa|caixa livre negativ/i.test(f)) return t + ' gerou caixa livre em 12 meses.';
        if (!neg && v('fcf_yield') != null && v('fcf_yield') < 0 && /(forte|s[oó]lida|boa|robusta) gera[cç][aã]o de caixa/i.test(f)) return t + ' teve caixa livre negativo em 12 meses.';
        if (!neg && v('div_liq_ebitda') != null && v('div_liq_ebitda') > 3 && /(baixo endividamento|pouca d[ií]vida|d[ií]vida (baixa|confort[aá]vel|controlada))/i.test(f)) return t + ' tem dívida alta para o EBITDA.';
      }
    }
    return null;
  }
  return Object.freeze({ FORMULAS_VERSAO, FORMULAS, NOVOS, PIO, cinco, piotroski, CAMPO, NOMES, INDICADORES, UNITS, ROTULO, fichaBR, travar, TRAVA_RONDAS, fichaUS, fichaServe, finUS, tvUS, proventos12m, proventosDoCodigo, proventosCorrigidos, eventosAcoes, provar, provarUS, aplicar, aplicarUS, dividendos, selo, desfazer, segundaFonte, medianaAnos, limparFicha, provarValorJusto, certificar, reproduz, minimo, memoriaCaixa, rastro, nivel, proveniencia, PARCELAS, textoCertificado, mostra, contradiz, codigo, difere });
});
