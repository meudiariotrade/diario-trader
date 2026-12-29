/* v1790 — Ficha de quem não tem balanço da B3: BDR, REIT e ETF dos EUA. v1791: juros dos governos, Xangai e ETFs da B3.
 * Antes esses ativos abriam a ficha "Fora do universo dos Rankings" quase vazia. Os dados já existem no app:
 * bdr-reit.json (Rankings BDR e REIT, v1697) e etf-eua.json (ETFs dos EUA por dentro, v1724). Aqui só são mostrados
 * na ficha, com a fonte e a data. Um pedido por arquivo e por sessão, sem repetir (CLAUDE.md §8.2). */
(function (root, factory) {
  const api = factory(root); if (typeof module === 'object' && module.exports) module.exports = api; if (root) root.DiarioFichaSemBase = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (w) {
  'use strict';
  const ARQ = { bdr: 'bdr-reit.json', etf: 'etf-eua.json', etfb3: 'etfs-b3.json' /* v1791 */ }, D = {}, voo = {};
  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (x) => (x == null || x === '' || !Number.isFinite(Number(x)) ? null : Number(x));
  const nf = (v, c = 2) => (num(v) == null ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }).replace(/^-/, '−'));
  const pc = (v, c = 1) => (num(v) == null ? '—' : nf(v, c) + '%'), sin = (v) => (num(v) == null ? '—' : (v > 0 ? '+' : '') + pc(v));
  const gr = (v, m = 'US$') => { v = num(v); if (v == null) return '—'; const a = Math.abs(v), s = v < 0 ? '−' : ''; return s + m + ' ' + (a >= 1e12 ? nf(a / 1e12, 2) + ' tri' : a >= 1e9 ? nf(a / 1e9, 1) + ' bi' : a >= 1e6 ? nf(a / 1e6, 1) + ' mi' : nf(a, 0)); };
  const kv = (L) => '<div class="ap-kv">' + L.filter(Boolean).map(([k, v]) => '<div><span>' + E(k) + '</span><b>' + v + '</b></div>').join('') + '</div>';
  const card = (t, c, f) => '<section class="ap-card fsb-card"><h3>' + t + '</h3>' + c + (f ? '<p class="ap-mut">Fonte: ' + E(f) + '</p>' : '') + '</section>';
  let avisar = () => {};
  function carregar(k) {
    if (D[k] !== undefined || !w.fetch) return Promise.resolve(D[k] ?? null);
    return (voo[k] ||= w.fetch('./dados-publicos/' + ARQ[k], { credentials: 'omit', cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => { D[k] = j; delete voo[k]; try { avisar(k); } catch {} return j; }));
  }
  const t = (tk) => String(tk || '').trim().toUpperCase().replace(/^[A-Z_]+:/, '');
  /** De que tipo é o ativo, pelos arquivos (puro, com os dados que recebe). */
  function achar(tk, d = D) {
    const k = t(tk), b = d.bdr?.bdr?.find((x) => x.tk === k), r = d.bdr?.reit?.find((x) => x.tk === k), e = d.etf?.etfs?.[k];
    const j = JUROS[k], ix = INDICES[k], e3 = d.etfb3?.etfs?.[k] || (SEGUE[k] && /11$/.test(k) ? { tk: k } : null);
    return b ? { tipo: 'bdr', x: b } : r ? { tipo: 'reit', x: r } : e ? { tipo: 'etf', x: e } : j ? { tipo: 'juro', x: j } : ix ? { tipo: 'indice', x: ix } : e3 ? { tipo: 'etfb3', x: e3 } : null;
  }
  /* v1791 — juros dos governos e Xangai: o mesmo preço das listas de Cotações (DiarioHoverCotacao.dadosDe), sem pedido novo. */
  const JUROS = {}, CURVA = {};
  for (const [c, s, pais, anos, nome] of [['BR2A', 'TVC:BR02Y', 'BR', 2, 'Brasil'], ['BR5A', 'TVC:BR05Y', 'BR', 5, 'Brasil'], ['BR10A', 'TVC:BR10Y', 'BR', 10, 'Brasil'], ['US2A', 'TVC:US02Y', 'US', 2, 'Estados Unidos (Treasury)'], ['US10A', 'TVC:US10Y', 'US', 10, 'Estados Unidos (Treasury)'], ['US30A', 'TVC:US30Y', 'US', 30, 'Estados Unidos (Treasury)'], ['DE10A', 'TVC:DE10Y', 'DE', 10, 'Alemanha'], ['JP10A', 'TVC:JP10Y', 'JP', 10, 'Japão']]) {
    const x = { c, s, pais, anos, nome }; JUROS[c] = x; JUROS[s.split(':')[1]] = x; (CURVA[pais] ||= []).push(x);
  }
  const INDICES = { SHCOMP: { c: 'SHCOMP', s: 'SSE:000001', nome: 'Índice da Bolsa de Xangai (China)', txt: 'Mede as ações negociadas em Xangai, a maior bolsa da China continental. Pesa no minério de ferro, no aço e nas ações ligadas à China, como Vale e as siderúrgicas.' } };
  INDICES['000001'] = INDICES.SHCOMP;
  /* ETF da B3 → índice que ele segue (só os que o próprio nome do índice deixa claro). */
  const SEGUE = { BOVA11: 'Ibovespa', BOVV11: 'Ibovespa', BOVX11: 'Ibovespa', BOVB11: 'Ibovespa', SMAL11: 'Small Cap (SMLL)', PIBB11: 'IBrX-50', DIVO11: 'Dividendos (IDIV)', ECOO11: 'Carbono Eficiente (ICO2)', FIND11: 'Financeiro (IFNC)', MATB11: 'Materiais Básicos (IMAT)', GOVE11: 'Governança (IGCT)', XFIX11: 'Fundos imobiliários (IFIX)',
    IVVB11: 'S&P 500, em reais', SPXI11: 'S&P 500, em reais', NASD11: 'Nasdaq-100, em reais', ACWI11: 'MSCI ACWI (ações do mundo), em reais', EURP11: 'MSCI Europe, em reais', XINA11: 'MSCI China, em reais', GOLD11: 'Ouro, em reais',
    HASH11: 'Nasdaq Crypto Index (cesta de criptomoedas)', QBTC11: 'Bitcoin', BITH11: 'Bitcoin', ETHE11: 'Ethereum', QETH11: 'Ethereum', SOLH11: 'Solana',
    IMAB11: 'IMA-B (Tesouro IPCA+)', B5P211: 'IMA-B 5+ (Tesouro IPCA+ longo)', IB5M11: 'IMA-B 5 (Tesouro IPCA+ curto)', B5MB11: 'IMA-B 5 (Tesouro IPCA+ curto)', IRFM11: 'IRF-M (Tesouro prefixado)', LFTS11: 'Tesouro Selic', LFTB11: 'Tesouro Selic' };
  function cota(s) {
    try { let cq = null; try { cq = typeof CQ !== 'undefined' ? CQ : w.CQ; } catch { cq = w.CQ; } return w.DiarioHoverCotacao?.dadosDe?.(s, { md: w.DiarioMarketData, preco: w.DiarioPreco, cq: cq || {} }) || null; } catch { return null; }
  }
  function juroHtml(x) {
    const q = cota(x.s), bps = q && q.ant != null ? (q.px - q.ant) * 100 : null, cv = (CURVA[x.pais] || []).map((y) => [y, cota(y.s)]);
    const curva = cv.length > 1 ? '<h4>Curva de ' + E(x.nome) + '</h4><div class="ap-kv">' + cv.map(([y, c]) => '<div><span>' + y.anos + ' anos' + (y.c === x.c ? ' (este)' : '') + '</span><b>' + (c ? nf(c.px, 2) + '%' : '—') + '</b></div>').join('') + '</div>' + (cv.every(([, c]) => c) ? '<p class="ap-mut">' + (cv.at(-1)[1].px < cv[0][1].px ? 'Hoje o prazo longo paga menos que o curto (curva invertida). No passado isso costumou vir antes de desaceleração, mas não marca data.' : 'Hoje o prazo longo paga mais que o curto, o desenho normal.') + '</p>' : '') : '';
    return card('Juros de ' + x.anos + ' anos · ' + E(x.nome), kv([['Taxa por ano', q ? nf(q.px, 3) + '%' : '—'], ['Variação do dia', bps == null ? '—' : (bps > 0 ? '+' : bps < 0 ? '−' : '') + nf(Math.abs(bps), 1) + ' pontos-base'], ['Mínima e máxima do dia', q?.min && q?.max ? nf(q.min, 3) + '% a ' + nf(q.max, 3) + '%' : '—']]) +
      '<p>É quanto o mercado cobra por ano para emprestar ao governo por ' + x.anos + ' anos. Quando a taxa sobe, o dinheiro fica mais caro: costuma pesar nas ações e no preço dos títulos já comprados. Quando cai, o efeito é o contrário. Cada 100 pontos-base são 1 ponto percentual.</p>' + curva +
      (q ? '' : '<p class="ap-mut">Abra Mercado › Cotações › Juros uma vez para a taxa aparecer aqui.</p>'), 'Cotações do app (TradingView), as mesmas da lista de Juros');
  }
  function indiceHtml(x) {
    const q = cota(x.s);
    return card(E(x.nome), kv([['Pontos', q ? nf(q.px, 2) : '—'], ['Variação do dia', q?.d1 == null ? '—' : sin(q.d1)], ['Mínima e máxima do dia', q?.min && q?.max ? nf(q.min, 2) + ' a ' + nf(q.max, 2) : '—']]) + '<p>' + E(x.txt) + '</p>' + (q ? '' : '<p class="ap-mut">Abra Mercado › Cotações › Índices uma vez para o preço aparecer aqui.</p>'), 'Cotações do app (TradingView)');
  }
  function etfB3Html(k, x, d) {
    const q = cota(k), px = q?.px ?? x.px;
    return card('ETF da B3 · ' + E(k), kv([['Segue', SEGUE[k] ? E(SEGUE[k]) : '—'], x.nome && ['Nome na bolsa', E(x.nome)], ['Cotação', px ? 'R$ ' + nf(px) : '—'], ['Variação do dia', sin(q?.d1 ?? x.d1)], ['No ano', sin(x.ano)], ['Em 1 ano', sin(x.a1)], ['Em 3 anos', sin(x.a3)], ['Em 5 anos', sin(x.a5)], ['Volume do dia', x.vf ? gr(x.vf, 'R$') : '—']]) +
      '<p class="ap-mut">ETF é um fundo negociado na bolsa que copia um índice. Você compra a cesta inteira com um código só. Rendimento passado não garante o futuro.</p>', 'TradingView (retornos e volume)' + (d.etfb3?.gerado_em ? ', coleta de ' + String(d.etfb3.gerado_em).slice(0, 10).split('-').reverse().join('/') : ''));
  }
  function bdrHtml(x, d) {
    const ori = x.origem ? t(x.origem) : '', nomeOri = ori && d.etf?.nomes?.[ori];
    return card('BDR de ' + E(ori || x.tk), kv([['Empresa', E(String(x.empresa || '').replace(/\s+(Shs|Sponsored|Unsponsored|Brazilian|Depository|Receipt|DRN|DR\d).*$/i, '') || '—')], ori && ['Ação de origem', E(ori) + (nomeOri ? ' · ' + E(nomeOri) : '')], ['Preço do BDR', 'R$ ' + nf(x.preco)], ['Variação do dia', sin(x.var)], ['Em 12 meses', sin(x.perf1a)], ['Valor de mercado da empresa', gr(x.valorMercado, x.moedaValor || 'US$')], ['P/L', x.pl == null ? '—' : nf(x.pl, 1) + 'x'], ['P/VP', x.pvp == null ? '—' : nf(x.pvp, 1) + 'x'], ['ROE', pc(x.roe)], ['Dividendos (12 meses)', pc(x.dy)]]) +
      (ori ? '<p><button type="button" class="ap-link" data-fa-abrir="' + E(ori) + '">Abrir a ficha de ' + E(ori) + '</button></p>' : '') + '<p class="ap-mut">O BDR acompanha a ação de fora convertida em reais. Os indicadores são os da empresa de origem.</p>', 'TradingView, lista de BDRs do app (' + String(d.bdr?.atualizado_em || '').slice(0, 10) + ')');
  }
  function reitHtml(x, d) {
    return card('REIT · ' + E(x.empresa || x.tk), kv([['Preço', 'US$ ' + nf(x.preco)], ['Variação do dia', sin(x.var)], ['Em 12 meses', sin(x.perf1a)], ['Valor de mercado', gr(x.valorMercado)], ['Dividendos (12 meses)', pc(x.dy)], ['P/VP', x.pvp == null ? '—' : nf(x.pvp, 2) + 'x'], ['Preço / FFO', x.pfco == null ? '—' : nf(x.pfco, 1) + 'x'], ['Dívida / patrimônio', x.divPl == null ? '—' : nf(x.divPl, 1) + 'x']]) +
      '<p class="ap-mut">REIT é o fundo imobiliário dos EUA. FFO é o lucro do imóvel sem a depreciação, a conta que o setor usa no lugar do lucro.</p>', 'TradingView, lista de REITs do app (' + String(d.bdr?.atualizado_em || '').slice(0, 10) + ')');
  }
  function etfHtml(k, x, d) {
    const h = (x.h || []).slice(0, 10), nomes = d.etf?.nomes || {};
    return card('ETF · ' + E(x.nome || k), kv([['Gestora', E(x.gestora || '—')], ['Taxa por ano', pc(x.taxa, 2)], ['Patrimônio', gr(x.pl)], ['Ações na carteira', num(x.n) == null ? '—' : nf(x.n, 0)], ['No ano', sin(x.ano)], ['Em 1 ano', sin(x.a1)], ['Em 3 anos', sin(x.a3)], ['Em 5 anos', sin(x.a5)], ['Dividendos (12 meses)', pc(x.dy, 2)], ['Entrada e saída de dinheiro', gr(x.fluxo)]]) +
      (h.length ? '<h4>Maiores posições</h4><div class="ap-kv">' + h.map(([tk, p]) => '<div><span>' + E(tk) + (nomes[tk] ? ' · ' + E(nomes[tk]) : '') + '</span><b>' + nf(p, 2) + '%</b></div>').join('') + '</div><p class="ap-mut">Carteira entregue à SEC em ' + E(String(x.data || '').split('-').reverse().join('/')) + '.</p>' : ''), 'SEC (formulário N-PORT) e Yahoo Finance');
  }
  /** Bloco da ficha. Vazio quando o ativo não está nos arquivos (ou ainda carregando). */
  function html(tk) {
    const k = t(tk); if (!k) return '';
    const espera = [];
    for (const a of Object.keys(ARQ)) if (D[a] === undefined) espera.push(carregar(a));
    const f = achar(k); if (!f) return espera.length ? '<p class="ap-mut" role="status">Procurando dados de ' + E(k) + '…</p>' : '';
    return f.tipo === 'bdr' ? bdrHtml(f.x, D) : f.tipo === 'reit' ? reitHtml(f.x, D) : f.tipo === 'juro' ? juroHtml(f.x) : f.tipo === 'indice' ? indiceHtml(f.x) : f.tipo === 'etfb3' ? etfB3Html(k, f.x, D) : etfHtml(k, f.x, D);
  }
  return Object.freeze({ html, achar, carregar, JUROS, INDICES, SEGUE, quando: (fn) => { avisar = typeof fn === 'function' ? fn : () => {}; }, _d: D, versao: 1790 });
});
