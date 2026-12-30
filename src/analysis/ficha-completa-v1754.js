/* v1817: a aba Empresa passa pelo DiarioFichaEmpresa (Sobre completo com fonte por campo e linha do tempo da CVM e das notícias).
 * v1754 — Ficha completa da ação da B3: abas Indicadores e Resultados, "quanto rendeu", histórico de proventos e cadastro da empresa.
 * Nenhuma conta nova de indicador nasce aqui: os números de hoje vêm da linha certificada (DiarioCatalogo) e os anuais, dos balanços da CVM
 * com as mesmas fórmulas do motor. Lê só arquivos públicos do próprio app. Dado que a fonte não traz aparece com o motivo, nunca estimado. */
(function (root, factory) {
  const api = factory(root); if (typeof module === 'object' && module.exports) module.exports = api; if (root) root.DiarioFichaCompleta = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (w) {
  'use strict';
  const ARQ = { cad: 'cadastro-br.json', prov: 'proventos-historico-br.json', seg: 'receita-segmentos-br.json', rf: 'rf-series.json', sobre: 'empresas-sobre-br.json' /* v1790 */, fatos: 'fatos-cvm-br.json' /* v1817 */ };
  const D = {}, voo = {}, S = { per: 'anual', anos: 5, tab: 'dre', px: {} }; let avisar = () => {};
  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (x) => (x === null || x === undefined || x === '' || typeof x === 'boolean' || !Number.isFinite(Number(x)) ? null : Number(x));
  const nf = (v, c = 1) => (num(v) == null ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }).replace(/^-/, '−'));
  const pc = (v, c = 1) => (num(v) == null ? '—' : nf(v, Math.abs(v) >= 100 ? 0 : c) + '%'), sin = (v, c = 1) => (num(v) == null ? '—' : (v > 0 ? '+' : '') + pc(v, c));
  const cmp = (v) => { v = num(v); if (v == null) return '—'; const a = Math.abs(v), s = v < 0 ? '−' : ''; return s + 'R$ ' + (a >= 1e12 ? nf(a / 1e12, 2) + ' tri' : a >= 1e9 ? nf(a / 1e9, 1) + ' bi' : a >= 1e6 ? nf(a / 1e6, 1) + ' mi' : a >= 1e3 ? nf(a / 1e3, 0) + ' mil' : nf(a, 2)); };
  const curto = (v) => cmp(v).replace('R$ ', ''), dt = (s) => (/^\d{4}-\d{2}-\d{2}/.test(String(s || '')) ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '—'), tri = (t) => Math.ceil(+t.slice(5, 7) / 3) + 'T' + t.slice(2, 4);
  const cor = (v) => (v > 0 ? 'ap-g' : v < 0 ? 'ap-r' : ''), q = (a, b, k = 1) => (num(a) != null && num(b) > 0 ? (a / b) * k : null), MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const mediana = (a) => { const x = a.filter((v) => num(v) != null).sort((p, r) => p - r); return x.length < 3 ? null : x.length % 2 ? x[x.length >> 1] : (x[x.length / 2 - 1] + x[x.length / 2]) / 2; };
  const card = (t, corpo, id, sub = '') => '<section class="ap-card fc-card fic-card" data-fic-sec="' + id + '"><h3>' + t + '</h3>' + (sub ? '<p class="ap-mut">' + sub + '</p>' : '') + corpo + '</section>';
  const fonte = (t) => '<p class="ap-mut fc-fonte">Fonte: ' + E(t) + '</p>', kv = (L) => '<div class="ap-kv">' + L.filter(Boolean).map(([k, v]) => '<div><span>' + E(k) + '</span><b>' + v + '</b></div>').join('') + '</div>';
  const tabela = (cab, lin, rot) => '<div class="ap-scroll" tabindex="0" role="region" aria-label="' + E(rot) + '"><table class="ap-t fc-t fic-t"><thead><tr>' + cab.map((c, i) => '<th scope="col"' + (i ? ' class="ap-n"' : '') + '>' + c + '</th>').join('') + '</tr></thead><tbody>' + lin.join('') + '</tbody></table></div>';
  const botoes = (g, op, at, rot) => '<div class="fic-op" role="group" aria-label="' + E(rot) + '">' + op.map(([k, t]) => '<button type="button" class="ap-chip' + (String(at) === String(k) ? ' on' : '') + '" aria-pressed="' + (String(at) === String(k)) + '" data-fic="' + g + ':' + k + '">' + E(t) + '</button>').join('') + '</div>';

  /* ---------- carga ---------- */
  function carregar(k) { if (D[k] !== undefined) return Promise.resolve(D[k]); return (voo[k] ||= fetch('dados-publicos/' + ARQ[k], { credentials: 'omit', cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => { D[k] = j; delete voo[k]; avisar(k); return j; })); }
  const pronto = (...ks) => { const f = ks.filter((k) => D[k] === undefined); f.forEach(carregar); return !f.length; };
  /** Preço mês a mês (10 anos), pelo mesmo cache do Histórico de 10 anos. */
  function precos(tk) { const x = S.px[tk]; if (x) return x.j; S.px[tk] = { j: undefined }; const h = w.DiarioHistoricoFundamentos; if (!h?.precos) { S.px[tk].j = null; return null; } h.precos(tk, 'BR').catch(() => null).then((j) => { S.px[tk].j = j?.meses?.length ? j : null; avisar('px'); }); return undefined; }
  const empresa = (k, tk) => { const j = D[k], c = j?.tickers?.[tk]; return c ? j.empresas?.[c] || null : null; };
  const espera = (o) => '<p class="ap-mut fc-carregando" role="status">Carregando ' + E(o) + '…</p>';

  /* ---------- contas por ano: mesma fórmula do motor, com o balanço anual ---------- */
  /** Eventos que mudam a quantidade de ações: [{com, m}], sem repetição. A B3 repete a linha para cada papel. */
  const eventosAcoes = (spl, tk) => w.DiarioFiscal?.eventosAcoes?.(spl, tk) || []; // v1758: a regra mora com as outras contas, em DiarioFiscal
  function anuais(tk, emp, o = {}) {
    const A = emp?.a || {}, fin = !!o.fin, un = o.unit || 1, hoje = num(o.acoes), fim = new Map(); for (const [t, c] of o.px?.meses || []) fim.set(new Date(t * 1000).getUTCFullYear(), c);
    const ev = eventosAcoes(o.spl, tk), so = (v) => (fin ? null : v);
    return Object.keys(A).map(Number).sort((a, b) => b - a).map((y) => {
      const e = A[y], ant = A[y - 1], luc = num(e.lucc) ?? num(e.luc), pl = num(e.pl) != null ? e.pl - (num(e.plm) || 0) : null, da = num(e.da), ebitda = num(e.ebit) != null && da != null ? e.ebit + da : null, dl = num(e.div) != null ? e.div - (num(e.cx) || 0) : null;
      /* o preço do histórico já desconta desdobramento e grupamento: se houve um depois do ano, vale a quantidade de hoje */
      const n = num(e.acoes), r = n > 0 && hoje > 0 ? n / hoje : null, ac = (r > 0.6 && r < 1.45 && !ev.some((x) => x.com > y + '-12-31') ? n : hoje) || null, pf = y < new Date().getFullYear() ? num(fim.get(y)) : null, cap = pf && ac ? (pf * ac) / un : null, evv = cap != null && dl != null ? cap + dl + (num(e.plm) || 0) : null;
      const cr = (k) => (num(ant?.[k]) > 0 && num(e[k]) != null ? (e[k] / ant[k] - 1) * 100 : null);
      return { y, e, preco: pf, cap, luc, dl, ebitda, pl: cap != null && luc > 0 ? cap / luc : null, pvp: q(cap, pl), ev_ebitda: so(evv != null && ebitda > 0 ? evv / ebitda : null), ev_ebit: so(evv != null && e.ebit > 0 ? evv / e.ebit : null), p_receita: so(q(cap, e.rec)),
        dyPago: cap ? q(num(e.dvd), cap, 100) : null, payout: q(num(e.dvd), luc, 100), lpa: ac && luc != null ? (luc / ac) * un : null, vpa: ac && pl != null ? (pl / ac) * un : null,
        margem_bruta: so(e.cpv > 0 && e.rec > 0 ? (1 - e.cpv / e.rec) * 100 : null), margem_ebitda: so(q(ebitda, e.rec, 100)), margem_ebit: so(q(e.ebit, e.rec, 100)), margem_liquida: so(q(luc, e.rec, 100)), giro_ativo: so(q(e.rec, e.at)),
        roe: q(luc, pl, 100), roic: so(num(e.ebit) != null && dl != null && num(e.pl) != null ? q(e.ebit * 0.66, e.pl + dl, 100) : null), roce: so(q(e.ebit, e.at - e.pc, 100)), roa: q(luc, e.at, 100),
        div_liq_ebitda: so(dl != null && ebitda > 0 ? dl / ebitda : null), div_liq_pl: so(q(dl, e.pl)), div_bruta_pl: so(q(e.div, e.pl)), liq_corrente: so(q(e.ac, e.pc)), pl_ativo: q(e.pl, e.at),
        conversao_caixa: so(luc > 0 && num(e.fco) != null ? e.fco / luc : null), fcf_yield: so(cap && num(e.fco) != null && num(e.capex) != null ? ((e.fco - e.capex) / cap) * 100 : null), cresc_receita_12m: cr('rec'), cresc_lucro_12m: cr(num(e.lucc) != null && num(ant?.lucc) != null ? 'lucc' : 'luc') };
    });
  }

  /* ---------- aba Indicadores ---------- */
  const CH = () => w.DiarioCatalogo;
  function checklist(r, x = {}) {
    const C = CH(), v = (k) => (C ? C.valor(r, k) : num(r[k])), T = x.tri || [], b = r.isBanco, dom = (n, ok, det) => ({ n, ok, det }), t4 = T.slice(0, 4), pv = x.prov;
    const c5 = pv ? [1, 2, 3, 4, 5].map((i) => new Date().getFullYear() - i).filter((y) => pv.some((p) => +p.com.slice(0, 4) === y)).length : null, val = (k, c, tx, na) => { const n = v(k); return dom(tx, n == null ? null : c(n), n == null ? na || 'sem dado' : C.formata(C.item(k).u, n)); };
    return [
      dom('Nunca teve prejuízo anual desde ' + (x.desde || 2016), r.anosBal ? r.anosLucro === r.anosBal : null, r.anosBal ? r.anosLucro + ' de ' + r.anosBal + ' anos com lucro' : 'sem dado'),
      dom('Lucro nos 4 últimos trimestres', t4.length === 4 ? t4.every((z) => z.luc > 0) : null, t4.length === 4 ? t4.filter((z) => z.luc > 0).length + ' de 4' : 'sem dado'),
      val('roe', (n) => n >= 10, 'ROE de 10% ou mais'), b ? dom('Dívida menor que o patrimônio', null, 'não se aplica a banco') : val('div_bruta_pl', (n) => n < 1, 'Dívida menor que o patrimônio'), b ? dom('Dívida líquida até 3 vezes o EBITDA', null, 'não se aplica a banco') : val('div_liq_ebitda', (n) => n <= 3, 'Dívida líquida até 3 vezes o EBITDA'),
      val('cagr5_receita', (n) => n > 0, 'Receita cresceu em 5 anos', b ? 'não se aplica a banco' : 'sem dado comparável'), val('cagr5_lucro', (n) => n > 0, 'Lucro cresceu em 5 anos', 'sem dado comparável'),
      dom('Pagou provento em cada um dos 5 últimos anos', c5 == null ? null : c5 === 5, c5 == null ? 'sem dado' : c5 + ' de 5'), val('dyPago', (n) => n >= 5, 'Dividendo pago de 5% ou mais'),
      dom('Negocia mais de R$ 2 milhões por dia', num(r.liquidez) == null ? null : r.liquidez > 2e6, num(r.liquidez) == null ? 'sem dado' : cmp(r.liquidez)),
      dom('Mais de 5 anos na bolsa', x.cad?.b3 ? Date.now() - Date.parse(x.cad.b3) > 5 * 365.25 * 864e5 : null, x.cad?.b3 ? 'desde ' + dt(x.cad.b3) : 'sem dado'),
    ];
  }
  const ICO = (ok) => (ok == null ? '<span class="fic-i" aria-label="sem resposta">–</span>' : ok ? '<span class="fic-i sim" aria-label="sim">✓</span>' : '<span class="fic-i nao" aria-label="não">✕</span>');
  const lista = (L) => '<ul class="fic-lista">' + L.map((x) => '<li>' + ICO(x.ok) + '<span>' + E(x.n) + (x.det ? '<small>' + E(x.det) + '</small>' : '') + '</span></li>').join('') + '</ul>';
  function gruposHtml(r, pares) {
    const C = CH(); if (!C) return '';
    return C.ficha(r).map((g) => card(E(g.nome), '<div class="fic-g">' + g.itens.map((x) => {
      const m = x.st === 'na' || x.u === 'r' ? null : mediana((pares || []).map((p) => { const n = C.valor(p, x.k); return ['pl', 'ev_ebitda', 'ev_ebit', 'p_ebitda', 'p_ebit'].includes(x.k) && !(n > 0) ? null : n; })), f = C.formula(x), st = x.v == null ? (x.motivo || '') : '';
      const lado = m != null && x.v != null && x.melhor && Math.abs(x.v - m) > Math.abs(m) * 0.02 ? ((x.v - m) * x.melhor > 0 ? '<i class="ap-g" aria-hidden="true">●</i> ' : '<i class="ap-r" aria-hidden="true">●</i> ') : '';
      return '<details class="fic-k"><summary><span>' + E(x.nome) + '</span><b' + (x.v == null ? ' class="ap-mut"' : '') + '>' + E(x.texto) + '</b><small>' + (m != null ? lado + 'setor ' + E(C.formata(x.u, m)) : '&nbsp;') + '</small></summary><div>' + (st ? '<p><b>Por que não há número:</b> ' + E(st) + '</p>' : '') + '<p>' + E(x.oque) + ' ' + E(x.ler) + '</p>' + (f ? '<p class="ap-mut">Conta: ' + E(f) + '.</p>' : '') + '</div></details>';
    }).join('') + '</div>', 'g-' + g.id)).join('');
  }
  const LINHAS = [['Preço', ['pl', 'pvp', 'ev_ebitda', 'ev_ebit', 'p_receita', 'lpa', 'vpa']], ['Margens', ['margem_bruta', 'margem_ebitda', 'margem_ebit', 'margem_liquida', 'giro_ativo']], ['Rentabilidade', ['roe', 'roic', 'roce', 'roa']], ['Dívida', ['div_liq_ebitda', 'div_liq_pl', 'div_bruta_pl', 'liq_corrente', 'pl_ativo']], ['Caixa e dividendos', ['fcf_yield', 'conversao_caixa', 'dyPago', 'payout']], ['Crescimento no ano', ['cresc_receita_12m', 'cresc_lucro_12m']]];
  function anosHtml(r, A) {
    const C = CH(); if (!C || !A?.length) return ''; const L = A.slice(0, S.anos), f = (k, v) => (v == null ? '—' : C.formata(C.item(k).u, v));
    const lin = LINHAS.flatMap(([g, ks]) => { const vs = ks.filter((k) => C.valor(r, k) != null || L.some((a) => a[k] != null)); return vs.length ? ['<tr class="fic-sep"><th scope="rowgroup" colspan="' + (L.length + 2) + '">' + E(g) + '</th></tr>', ...vs.map((k) => '<tr><th scope="row">' + E(C.item(k).nome) + '</th><td class="ap-n fic-hj">' + E(f(k, C.valor(r, k))) + '</td>' + L.map((a) => '<td class="ap-n">' + E(f(k, a[k])) + '</td>').join('') + '</tr>')] : []; });
    return card('Indicadores ano a ano', botoes('anos', [[5, '5 anos'], [10, '10 anos']], S.anos, 'Período da tabela') + tabela(['Indicador', 'Hoje', ...L.map((a) => a.y)], lin, 'Indicadores ano a ano') + '<p class="ap-mut">Hoje = 12 meses até o último balanço, com o preço atual. Cada ano usa o balanço fechado e o preço do último pregão de dezembro.</p>' + fonte('CVM (DFP e ITR) · preços mensais do Yahoo'), 'anos');
  }
  function htmlIndicadores(r, x = {}) {
    if (!pronto('cad', 'prov')) return espera('indicadores'); const tk = r.ticker, cad = empresa('cad', tk), prov = proventos(tk, x.spl), pio = x.ficha?.pio, NM = w.DiarioFiscal?.PIO || [], ck = checklist(r, { ...x, cad, prov: prov.length ? prov : null }), ok = ck.filter((c) => c.ok).length, tot = ck.filter((c) => c.ok != null).length;
    return card('Checklist de longo prazo <small>' + ok + ' de ' + tot + '</small>', lista(ck), 'check', 'Perguntas simples para quem compra para ficar. Não entram na nota e não são recomendação.') + gruposHtml(r, x.pares) +
      (pio?.b ? card('F-Score de Piotroski <small>' + pio.n + ' de ' + pio.t + '</small>', lista(NM.map((n, i) => ({ n, ok: pio.b[i] == null ? null : !!pio.b[i], det: pio.b[i] == null ? 'sem dado comparável' : '' }))), 'pio', 'Compara o balanço de ' + E(pio.a) + ' com o de ' + E(pio.a - 1) + '. 7 ou mais: melhorou. 3 ou menos: piorou.') : '') + anosHtml(r, x.anuais);
  }

  /* ---------- aba Resultados ---------- */
  const DEM = {
    dre: ['Resultado', 'rec', [['Receita', 'rec'], ['Custo das vendas', (e) => (num(e.cpv) != null ? -e.cpv : null)], ['Lucro bruto', (e) => (num(e.cpv) != null && num(e.rec) != null ? e.rec - e.cpv : null), 1], ['Lucro operacional (EBIT)', 'ebit', 1], ['EBITDA', (e) => (num(e.ebit) != null && num(e.da) != null ? e.ebit + e.da : null)], ['Imposto de renda', 'ir'], ['Lucro líquido', 'luc', 1], ['Lucro dos acionistas da empresa', 'lucc']]],
    bal: ['Balanço', 'at', [['Ativo total', 'at', 1], ['Ativo circulante', 'ac'], ['Caixa e aplicações', 'cx'], ['Contas a receber', 'receb'], ['Estoques', 'estoq'], ['Imobilizado', 'imob'], ['Passivo circulante', 'pc'], ['Fornecedores', 'forn'], ['Dívida bruta', 'div'], ['Dívida líquida', (e) => (num(e.div) != null ? e.div - (num(e.cx) || 0) : null)], ['Passivo não circulante', 'pnc'], ['Patrimônio líquido', 'pl', 1]]],
    fc: ['Fluxo de caixa', null, [['Caixa das operações', 'fco', 1], ['Investimento em bens (capex)', (e) => (num(e.capex) != null ? -e.capex : null)], ['Caixa livre', (e) => (num(e.fco) != null && num(e.capex) != null ? e.fco - e.capex : null), 1], ['Caixa de investimento', 'fci'], ['Caixa de financiamento', 'fcn'], ['Dividendos e juros pagos', (e) => (num(e.dvd) != null ? -e.dvd : null)]]],
  };
  const pega = (e, k) => (typeof k === 'function' ? k(e) : num(e?.[k]));
  function demonstrativos(emp, T) {
    const triOk = T?.length >= 5, per = S.per === 'tri' && triOk ? 'tri' : 'anual', A = emp?.a || {}, tab = per === 'tri' && S.tab === 'fc' ? 'dre' : S.tab;
    const C = per === 'tri' ? T.slice(0, 8).map((e, i) => ({ t: tri(e.t), e, ant: T.find((z) => z.t === (+e.t.slice(0, 4) - 1) + e.t.slice(4)) })) : Object.keys(A).map(Number).sort((a, b) => b - a).slice(0, 10).map((y) => ({ t: y, e: A[y], ant: A[y - 1] })); if (!C.length) return '';
    const [, base, L] = DEM[tab], lin = L.filter(([, k]) => C.some((c) => pega(c.e, k) != null)).map(([n, k, forte]) => '<tr' + (forte ? ' class="fic-f"' : '') + '><th scope="row">' + E(n) + '</th>' + C.map((c) => { const v = pega(c.e, k), a = c.ant ? pega(c.ant, k) : null, av = base && v != null && num(c.e[base]) > 0 && k !== base ? (v / c.e[base]) * 100 : null, ah = v >= 0 && v != null && a > 0 ? (v / a - 1) * 100 : null; return '<td class="ap-n"><span class="' + (v < 0 && !/Custo|capex|Dividendos|Imposto/.test(n) ? 'ap-r' : '') + '">' + E(curto(v)) + '</span><small>' + (av != null ? pc(av, 0) : '') + (av != null && ah != null ? ' · ' : '') + (ah != null ? '<i class="' + cor(ah) + '">' + (Math.abs(ah) > 999 ? '>999%' : sin(ah, 0)) + '</i>' : '') + '&nbsp;</small></td>'; }).join('') + '</tr>');
    return card('Demonstrativos', '<div class="fic-barra">' + botoes('tab', [['dre', 'Resultado'], ['bal', 'Balanço'], ...(per === 'tri' ? [] : [['fc', 'Fluxo de caixa']])], tab, 'Demonstrativo') + (triOk ? botoes('per', [['anual', 'Por ano'], ['tri', 'Por trimestre']], per, 'Período') : '') + '</div>' + tabela(['R$', ...C.map((c) => c.t)], lin, 'Demonstrativos') + '<p class="ap-mut">Embaixo de cada valor: ' + (tab === 'fc' ? 'a variação' : 'quanto pesa ' + (tab === 'dre' ? 'na receita' : 'no ativo') + ' e a variação') + ' contra ' + (per === 'tri' ? 'o mesmo trimestre do ano anterior' : 'o ano anterior') + '.</p>' + fonte('CVM (' + (per === 'tri' ? 'ITR; 4º trimestre = ano menos 9 meses' : 'DFP') + ')'), 'dem');
  }
  function lucroCotacao(A) {
    const P = (A || []).filter((a) => a.luc != null && a.preco != null).slice(0, 10).reverse(); if (P.length < 3) return '';
    const W = 360, H = 190, L = 8, R = 8, T = 18, B = 24, ls = P.map((a) => a.luc), mx = Math.max(0, ...ls), mn = Math.min(0, ...ls), sp = mx - mn || 1, pm = Math.max(...P.map((a) => a.preco)), st = (W - L - R) / P.length, Y = (v) => T + (H - T - B) * (1 - (v - mn) / sp), X = (i) => L + st * (i + 0.5), Yp = (v) => T + (H - T - B) * (1 - v / (pm * 1.08));
    const s = '<svg class="fic-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Lucro por ano em barras e preço de fim de ano em linha">' + P.map((a, i) => '<rect x="' + (X(i) - st * 0.32).toFixed(1) + '" y="' + Math.min(Y(0), Y(a.luc)).toFixed(1) + '" width="' + (st * 0.64).toFixed(1) + '" height="' + Math.max(1, Math.abs(Y(a.luc) - Y(0))).toFixed(1) + '" rx="2" class="' + (a.luc < 0 ? 'fic-neg' : 'fic-pos') + '"><title>' + a.y + ': lucro ' + E(cmp(a.luc)) + '</title></rect><text x="' + X(i).toFixed(1) + '" y="' + (H - 7) + '" text-anchor="middle">' + String(a.y).slice(2) + '</text>').join('') +
      '<path d="' + P.map((a, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ',' + Yp(a.preco).toFixed(1)).join('') + '" class="fic-lin"/>' + P.map((a, i) => '<circle cx="' + X(i).toFixed(1) + '" cy="' + Yp(a.preco).toFixed(1) + '" r="3" class="fic-pt"><title>' + a.y + ': R$ ' + nf(a.preco, 2) + '</title></circle>').join('') + '</svg>';
    const a = P[0], z = P.at(-1); return card('Lucro × cotação', s + '<p class="fic-leg"><span><i class="fic-c1"></i>Lucro do ano</span><span><i class="fic-c2"></i>Preço no fim do ano</span></p><p class="ap-mut">De ' + a.y + ' a ' + z.y + ': lucro de ' + E(cmp(a.luc)) + ' para ' + E(cmp(z.luc)) + '; preço de R$ ' + nf(a.preco, 2) + ' para R$ ' + nf(z.preco, 2) + '. No longo prazo o preço tende a seguir o lucro.</p>' + fonte('CVM (DFP) · preço sem proventos, já ajustado por desdobramento'), 'lucpx');
  }
  function segmentos(tk) {
    const s = empresa('seg', tk); if (!s) return ''; const um = (h, t, id) => { if (!h?.length) return ''; const [ano, L] = h[0], tot = L.filter((x) => x[1] > 0).reduce((a, x) => a + x[1], 0), ant = new Map((h[1]?.[1] || [])), ta = [...ant.values()].filter((v) => v > 0).reduce((a, b) => a + b, 0); if (L.filter((x) => x[1] > 0).length < 2) return '';
      return card(t + ' <small>' + ano + '</small>', '<div class="fic-seg">' + L.map(([n, v]) => { const p = tot ? (v / tot) * 100 : 0, pa = ant.has(n) && ta ? (ant.get(n) / ta) * 100 : null; return '<div><span>' + E(n) + '</span><b>' + E(curto(v * 1e6)) + '</b><i style="--p:' + Math.max(0, Math.min(100, p)).toFixed(1) + '%"></i><small>' + pc(p, 1) + (pa != null && v > 0 && Math.abs(p - pa) >= 0.5 ? ' · ' + (h[1][0]) + ': ' + pc(pa, 1) : '') + '</small></div>'; }).join('') + '</div>' + fonte('Notas explicativas do balanço anual, via TradingView'), id); };
    return '<div class="fic-2">' + um(s.n, 'Receita por negócio', 'neg') + um(s.r, 'Receita por região', 'reg') + '</div>';
  }
  function htmlResultados(r, x = {}) { const ok = pronto('seg'); return lucroCotacao(x.anuais) + demonstrativos(x.emp, x.tri) + (ok ? segmentos(r.ticker) : espera('receita por negócio')); }

  /* ---------- quanto rendeu ---------- */
  function cdiEntre(pts, a, b) { let f = 1, i = 0; const p = pts || []; if (!p.length || a < p[0][0]) return null; while (i < p.length - 1 && p[i + 1][0] <= a) i++; for (let t = a; t < b;) { const n = Math.min(b, p[i + 1]?.[0] ?? b); f *= (1 + p[i][1] / 100) ** ((n - t) / 31557600); t = n; i++; if (i >= p.length) break; } return f; }
  const ipcaEntre = (pts, a, b) => (pts || []).filter(([t]) => t >= a && t < b).reduce((f, [, v]) => f * (1 + v / 100), 1);
  /** 1.000 reais aplicados há n anos, com proventos reinvestidos. Puro. */
  function rendeu(px, ref, rf, n) {
    const M = px?.meses || []; if (M.length < 13) return null; const u = M.at(-1), i = M.length - 1 - n * 12; if (i < 0) return null; const a = M[i]; if (!(a?.[2] > 0) || !(u[2] > 0)) return null;
    const ra = ref?.meses?.find((m) => new Date(m[0] * 1e3).toISOString().slice(0, 7) === new Date(a[0] * 1e3).toISOString().slice(0, 7)), ru = ref?.meses?.at(-1), k = (f) => (num(f) == null ? null : f * 1000), m1 = (M[i + 1] || u)[0];
    return { n, de: a[0], acao: k(u[2] / a[2]), semProv: k(u[1] / a[1]), cdi: k(cdiEntre(rf?.cdi, m1, u[0])), ipca: k(ipcaEntre(rf?.ipca, m1 - 5 * 86400, u[0])), ibov: ra?.[2] > 0 && ru?.[2] > 0 ? k(ru[2] / ra[2]) : null };
  }
  function htmlRendeu(tk) {
    const okRf = pronto('rf'), px = precos(tk), ref = precos('BOVA11'); if (!okRf || px === undefined || ref === undefined) return card('Quanto rendeu R$ 1.000', espera('preços de 10 anos'), 'rend'); if (!px) return '';
    const L = [1, 2, 5, 10].map((n) => rendeu(px, ref, D.rf, n) || (n === 10 ? rendeu(px, ref, D.rf, 9) : null)).filter(Boolean); if (!L.length) return ''; const c = (v, b) => '<td class="ap-n">' + (v == null ? '—' : '<b class="' + (b == null ? '' : cor(v - b)) + '">R$ ' + nf(v, 0) + '</b>') + '</td>';
    const lin = [['Ação, com proventos', 'acao', 1], ['Ação, só o preço', 'semProv'], ['CDI', 'cdi'], ['Ibovespa (BOVA11)', 'ibov'], ['Inflação (IPCA)', 'ipca']].map(([n, k, f]) => '<tr' + (f ? ' class="fic-f"' : '') + '><th scope="row">' + n + '</th>' + L.map((x) => c(x[k], f ? x.cdi : null)).join('') + '</tr>');
    return card('Quanto rendeu R$ 1.000', tabela(['Aplicado há', ...L.map((x) => x.n + (x.n > 1 ? ' anos' : ' ano'))], lin, 'Quanto rendeu mil reais') + '<p class="ap-mut">Proventos reinvestidos, sem imposto nem corretagem. Verde: ganhou do CDI. Passado não garante futuro.</p>' + fonte('Yahoo (preço mensal ajustado) · Banco Central (CDI e IPCA)'), 'rend');
  }

  /* ---------- proventos ---------- */
  const TP = { D: 'Dividendo', J: 'Juros sobre capital', R: 'Rendimento', O: 'Outro' };
  /** Proventos do código, com o valor corrigido por desdobramento, grupamento e bonificação que vieram depois. */
  function proventos(tk, spl) {
    const L = empresa('prov', tk), F = w.DiarioFiscal; if (!L || !F?.proventosCorrigidos) return [];
    return F.proventosCorrigidos(L.map(([com, t, cl, v]) => ({ com, tipo: t, cl, v })), tk, spl).sort((a, b) => b.com.localeCompare(a.com));
  }
  function htmlProventos(tk, preco, spl) {
    if (!pronto('prov')) return espera('histórico de proventos'); const P = proventos(tk, spl); if (P.length < 2) return ''; const ano = new Date().getFullYear(), por = new Map(); for (const p of P) { const y = +p.com.slice(0, 4); por.set(y, (por.get(y) || 0) + p.vj); }
    const ys = Array.from({ length: 10 }, (_, i) => ano - 9 + i).filter((y) => y >= +P.at(-1).com.slice(0, 4)), mx = Math.max(...ys.map((y) => por.get(y) || 0), 1e-9), jan = P.filter((p) => +p.com.slice(0, 4) >= ano - 5 && +p.com.slice(0, 4) < ano), nA = Math.min(5, ano - +P.at(-1).com.slice(0, 4)), mes = MES.map((_, m) => new Set(jan.filter((p) => +p.com.slice(5, 7) === m + 1).map((p) => p.com.slice(0, 4))).size);
    const barras = '<div class="fic-col" role="img" aria-label="Proventos por ano: ' + ys.map((y) => y + ' R$ ' + nf(por.get(y) || 0, 2)).join(', ') + '">' + ys.map((y) => '<div><b>' + nf(por.get(y) || 0, 2) + '</b><i style="--p:' + (((por.get(y) || 0) / mx) * 100).toFixed(1) + '%"></i><span>' + y + '</span></div>').join('') + '</div>';
    const radar = nA >= 2 ? '<h4>Em que meses costuma ter data com</h4><div class="fic-mes">' + MES.map((m, i) => '<div class="' + (mes[i] >= nA * 0.6 ? 'alto' : mes[i] ? 'medio' : '') + '"><span>' + m + '</span><b>' + mes[i] + ' de ' + nA + '</b></div>').join('') + '</div><p class="ap-mut">Em quantos dos últimos ' + nA + ' anos completos houve data com naquele mês.</p>' : '';
    return card('Histórico de proventos · ' + E(tk), barras + '<p class="ap-mut">R$ por ação em cada ano, pela data com, já corrigido por desdobramentos e bonificações.' + (preco > 0 && por.get(ano - 1) ? ' ' + (ano - 1) + ' equivale a ' + pc((por.get(ano - 1) / preco) * 100, 1) + ' do preço de hoje.' : '') + '</p>' + radar + '<details class="fic-det"><summary>Ver todos os ' + P.length + ' proventos desde ' + P.at(-1).com.slice(0, 4) + '</summary>' + tabela(['Data com', 'Tipo', 'R$ por ação', 'Corrigido'], P.slice(0, 400).map((p) => '<tr><td>' + dt(p.com) + '</td><td class="ap-n">' + E(TP[p.tipo] || p.tipo) + '</td><td class="ap-n">' + nf(p.v, 4) + '</td><td class="ap-n">' + nf(p.vj, 4) + '</td></tr>'), 'Todos os proventos') + '</details>' + fonte('B3 Empresas Listadas'), 'provh');
  }

  /* ---------- empresa ---------- */
  /** Quanto a lei e o regulamento garantem ao minoritário na venda do controle. O estatuto pode dar mais. */
  function tagAlong(nivel, tk) { const cl = (/(\d+)$/.exec(tk) || [])[1]; if (/Novo Mercado|Nível 2|Bovespa Mais/.test(nivel || '')) return '100%'; if (cl === '3') return '80% (lei)'; return cl === '11' ? null : 'sem garantia na lei'; }
  /** v1790: resumo da Wikipédia e dados do Wikidata, achados pelo CNPJ (scripts/empresas-sobre.mjs). Sem arquivo, nada aparece. */
  /* v1819: o mesmo free float e a mesma quantidade de ações que a Auditoria & Perfil da própria aba já mostra (DiarioFichasExtras), para o Sobre não dizer "Conferir" ao lado do número. */
  function extraFicha1819(tk) {
    try { const f = w.DiarioFichasExtras, k = f?.tickers?.[tk], e = k ? f.empresas?.[k] : null; if (!e) return null; return { ff: Number.isFinite(Number(e.ff?.pct)) ? Number(e.ff.pct) : null, acoes: Number(e.acoes?.n) > 0 ? Number(e.acoes.n) : null, acoesData: e.acoes?.data || null }; } catch (_) { return null; }
  }
  function htmlSobre(tk) {
    if (D.sobre === undefined) { carregar('sobre'); return ''; } const x = empresa('sobre', tk); if (!x) return '';
    const L = (a) => (a || []).map(E).join(', ');
    return card('Sobre a empresa', (x.resumo ? '<p class="fic-sobre">' + E(x.resumo) + '</p>' : x.desc ? '<p>' + E(x.desc) + '</p>' : '') + kv([x.sede && ['Sede', E(x.sede)], x.ceo?.length && ['Presidente', L(x.ceo)], x.fund?.length && ['Fundadores', L(x.fund)]]) +
      (x.link && /^https:\/\/pt\.wikipedia\.org\//.test(x.link) ? '<p><a class="ap-link" href="' + E(x.link) + '" target="_blank" rel="noopener">Ler na Wikipédia ↗</a></p>' : '') + fonte('Wikipédia em português (texto CC BY-SA 4.0) e Wikidata; empresa achada pelo CNPJ'), 'sobre');
  }
  function htmlDonos(c) {
    const P = c?.don || [], so = P.some((d) => num(d.pn) > 0); if (!P.length) return '';
    return card('Quem são os donos', tabela(['Acionista', 'ON', ...(so ? ['PN'] : []), 'Total'], P.map((d) => '<tr><th scope="row">' + E(d.n) + (d.c ? ' <small class="fic-ctl">controlador</small>' : '') + '</th><td class="ap-n">' + pc(d.on, 2) + '</td>' + (so ? '<td class="ap-n">' + pc(d.pn, 2) + '</td>' : '') + '<td class="ap-n"><b>' + pc(d.t, 2) + '</b></td></tr>'), 'Principais acionistas') + fonte('CVM (Formulário de Referência)'), 'don');
  }
  function htmlEmpresa0(tk) {
    const sobre = htmlSobre(tk);
    if (!pronto('cad')) return sobre + espera('cadastro da empresa'); const c = empresa('cad', tk); if (!c) return sobre; const ta = c.nivel ? tagAlong(c.nivel, tk) : null, site = /^https?:\/\//i.test(c.site || '') ? c.site : c.site ? 'https://' + c.site : null;
    return sobre + card('A empresa', (c.ativ ? '<p>' + E(c.ativ) + '</p>' : '') + kv([c.nivel && ['Segmento de listagem', E(c.nivel)], ta && ['Tag along mínimo', E(ta)], c.ctl && ['Controle', E(c.ctl.replace(' Holding', ' (holding)'))], c.fund && ['Fundação', E(c.fund.slice(0, 4))], c.b3 && ['Na bolsa desde', E(c.b3.slice(0, 4))], num(c.func) != null && ['Funcionários' + (c.func_ano ? ' (' + c.func_ano + ')' : ''), nf(c.func, 0)], num(c.pf) != null && ['Investidores pessoa física', nf(c.pf, 0)], c.tks?.length && ['Códigos', E(c.tks.join(', '))]]) + (site ? '<p><a class="ap-link" href="' + E(site) + '" target="_blank" rel="noopener">Site da empresa ↗</a></p>' : '') + (ta ? '<p class="ap-mut">Tag along: quanto do preço pago ao controlador o minoritário recebe se a empresa for vendida. É o piso do segmento; o estatuto pode dar mais.</p>' : '') + fonte('CVM (FCA e FRE)'), 'emp') + htmlDonos(c);
  }
  /** v1817: pares do mesmo subsetor da B3 (um código por empresa), para as notícias do setor. */
  function paresSetor(tk, FCx, FE) {
    const br = FCx?.dados?.br, eu = br?.tickers?.[tk], sub = String(br?.empresas?.[eu]?.seg || '').split(' / ')[1]; if (!sub || !br?.tickers) return [];
    const vistos = new Set([eu]), out = [];
    for (const [t, c] of Object.entries(br.tickers)) { if (vistos.has(c) || String(br.empresas?.[c]?.seg || '').split(' / ')[1] !== sub) continue; vistos.add(c); out.push(FE.alvo(t, '', [])); if (out.length >= 20) break; }
    return out;
  }
  /** v1817: Sobre completo (campo a campo, com fonte ou "Conferir"), donos e linha do tempo (CVM + notícias). Sem o módulo novo, fica o desenho anterior. */
  function htmlEmpresa(tk, r) {
    const FE = w.DiarioFichaEmpresa; if (!FE?.htmlSobre) return htmlEmpresa0(tk);
    FE.quando((k) => avisar(k)); pronto('cad', 'sobre', 'seg', 'fatos');
    const FCx = w.DiarioFichasCompletas; if (FCx?.preparar && FCx.dados?.br === undefined) FCx.preparar(['br'], () => avisar('br'));
    const c = empresa('cad', tk), sb = D.sobre, cs = sb?.tickers?.[tk], mot = cs ? sb?.motivos?.[cs] : null, eb = FCx?.empresaBr?.(tk) || null, seg = eb?.seg || '';
    const sobre = D.cad === undefined ? espera('cadastro da empresa') : FE.htmlSobre(tk, { cad: c, sobre: empresa('sobre', tk), seg, receita: empresa('seg', tk), tagAlong, motivoWiki: mot ? sb.motivos_texto?.[mot] || '' : '', extra: extraFicha1819(tk) });
    const cn = FCx?.dados?.br?.tickers?.[tk], tks = c?.tks?.length ? c.tks : cn ? Object.entries(FCx.dados.br.tickers).filter(([, x]) => x === cn).map(([t]) => t) : [tk];
    const tempo = FE.htmlLinhaTempo(tk, { fatos: empresa('fatos', tk), carregando: D.fatos === undefined, ev: eb?.ev || null, seg, nome: r?.empresa || '', tks, pares: paresSetor(tk, FCx, FE) });
    return sobre + htmlDonos(c) + tempo;
  }

  if (w?.document?.addEventListener) w.document.addEventListener('click', (ev) => { const b = ev.target?.closest?.('[data-fic]'); if (!b) return; const [k, v] = b.dataset.fic.split(':'); S[k] = k === 'anos' ? +v : v; avisar('op'); });
  return Object.freeze({ quando: (f) => { avisar = typeof f === 'function' ? f : () => {}; }, carregar, precos, empresa, anuais, checklist, rendeu, cdiEntre, eventosAcoes, proventos, tagAlong, htmlIndicadores, htmlResultados, htmlRendeu, htmlProventos, htmlEmpresa, htmlSobre, _d: D, _s: S });
});
