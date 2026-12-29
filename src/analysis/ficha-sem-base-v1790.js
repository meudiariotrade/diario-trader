/* v1790 — Ficha de quem não tem balanço da B3: BDR, REIT e ETF dos EUA.
 * Antes esses ativos abriam a ficha "Fora do universo dos Rankings" quase vazia. Os dados já existem no app:
 * bdr-reit.json (Rankings BDR e REIT, v1697) e etf-eua.json (ETFs dos EUA por dentro, v1724). Aqui só são mostrados
 * na ficha, com a fonte e a data. Um pedido por arquivo e por sessão, sem repetir (CLAUDE.md §8.2). */
(function (root, factory) {
  const api = factory(root); if (typeof module === 'object' && module.exports) module.exports = api; if (root) root.DiarioFichaSemBase = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (w) {
  'use strict';
  const ARQ = { bdr: 'bdr-reit.json', etf: 'etf-eua.json' }, D = {}, voo = {};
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
    return b ? { tipo: 'bdr', x: b } : r ? { tipo: 'reit', x: r } : e ? { tipo: 'etf', x: e } : null;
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
    return f.tipo === 'bdr' ? bdrHtml(f.x, D) : f.tipo === 'reit' ? reitHtml(f.x, D) : etfHtml(k, f.x, D);
  }
  return Object.freeze({ html, achar, carregar, quando: (fn) => { avisar = typeof fn === 'function' ? fn : () => {}; }, _d: D, versao: 1790 });
});
