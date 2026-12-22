/* v1693 — Marcos históricos com o preço de agora. O arquivo diário traz a "escada" de mínimas e máximas de 20 anos;
 * aqui o aparelho refaz o marco, o percentil e as distâncias para o preço ao vivo. Puro, sem rede. */
(function (root, factory) {
  const api = factory(root); if (typeof module === 'object' && module.exports) module.exports = api; else root.DiarioMarcosVivo = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const MES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'], r2 = (v) => Math.round(v * 100) / 100;
  const mesAno = (d) => MES[+d.slice(5, 7) - 1] + '/' + d.slice(0, 4), meses = (a, b) => Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / (30.4375 * 864e5)));
  const idade = (m) => (m >= 24 ? (m / 12).toFixed(1).replace('.', ',') + ' anos' : m + ' meses');
  /** Escada: da semana mais nova para a mais antiga, só os pontos que bateram um novo extremo. O primeiro degrau que alcança o preço é "desde quando". */
  function escada(hist, lado) { const o = []; for (let i = hist.length - 1; i >= 0; i--) { const v = lado < 0 ? Math.min(hist[i].l > 0 ? hist[i].l : hist[i].c, hist[i].c) : Math.max(hist[i].h > 0 ? hist[i].h : hist[i].c, hist[i].c); if (!o.length || (lado < 0 ? v < o.at(-1)[1] : v > o.at(-1)[1])) o.push([hist[i].d, +v.toPrecision(7)]); } return o; }
  /** Base que o coletor grava em cada ativo. pts: [{d,c,l,h}] semanal, com a semana atual no fim. */
  function base(pts, recentes = 4) {
    const hist = pts.slice(0, -recentes), rec = pts.slice(-recentes, -1), c = pts.map((p) => p.c).sort((a, b) => a - b), q = Array.from({ length: 41 }, (_, i) => +c[Math.min(c.length - 1, Math.round((i / 40) * (c.length - 1)))].toPrecision(7));
    return { mn: escada(hist, -1), mx: escada(hist, 1), rmn: escada(rec, -1).at(-1) || null, rmx: escada(rec, 1).at(-1) || null, q };
  }
  function percentil(q, px) { if (px >= q.at(-1)) return 100; if (px < q[0]) return 0; let i = 0; while (i < q.length - 1 && q[i + 1] <= px) i++; const a = q[i], b = q[i + 1]; return Math.round(((i + (b > a ? (px - a) / (b - a) : 0)) / (q.length - 1)) * 100); }
  /** Mesmo ativo com o preço px. Sem base (arquivo antigo) troca preço e distâncias e avisa que o marco é do fechamento. */
  function comPreco(it, px, hoje = new Date().toISOString().slice(0, 10)) {
    if (!it || !(px > 0) || (it.preco > 0 && Math.abs(px / it.preco - 1) > 0.25)) return it;
    const o = { ...it, preco: px, data: hoje, vivo: true, max_serie: Math.max(it.max_serie, px), min_serie: Math.min(it.min_serie, px) }; o.dist_topo_pct = r2((px / o.max_serie - 1) * 100); o.dist_fundo_pct = r2((px / o.min_serie - 1) * 100);
    const b = it.base; if (!b?.mn?.length) return { ...o, marco_velho: true };
    const ab = b.mn.find((x) => x[1] <= px), ac = b.mx.find((x) => x[1] >= px), recAb = b.rmn && b.rmn[1] < px * 0.98, recAc = b.rmx && b.rmx[1] > px * 1.02, ini = it.desde_serie;
    const mb = meses(ab ? ab[0] : recAb ? b.rmn[0] : ini, hoje), ma = meses(ac ? ac[0] : recAc ? b.rmx[0] : ini, hoje), nunca = (l) => (l < 0 ? 'Mínima' : 'Máxima') + ' da série (desde ' + mesAno(ini) + ')';
    o.percentil = percentil(b.q, px); Object.assign(o, { tipo_marco: 'neutro', destaque: false, meses_sem_ver: 0, marco_desde: null, rotulo: 'Dentro da faixa recente' });
    if (!recAb && (!ab || mb >= 18)) Object.assign(o, { tipo_marco: 'minima', destaque: true, meses_sem_ver: mb, marco_desde: ab ? ab[0] : ini, rotulo: ab ? 'Menor nível desde ' + mesAno(ab[0]) + ' (' + idade(mb) + ')' : nunca(-1) });
    else if (!recAc && (!ac || ma >= 18)) Object.assign(o, { tipo_marco: 'maxima', destaque: true, meses_sem_ver: ma, marco_desde: ac ? ac[0] : ini, rotulo: ac ? 'Maior nível desde ' + mesAno(ac[0]) + ' (' + idade(ma) + ')' : nunca(1) });
    return o;
  }
  /* Nomes dos mesmos ativos nas listas de Cotações, quando a leitura única não tem o símbolo. */
  const LISTA = { 'HG=F': ['cmd', 'COMEX:HG1!'], 'EURUSD=X': ['fx', 'FX:EURUSD'], 'JPY=X': ['fx', 'FX:USDJPY'], '^TNX': ['jur', 'TVC:US10Y'] };
  /** Preço de agora do ativo, na mesma leitura das outras telas. */
  function preco(it) {
    const s = String(it?.s || ''); if (!s || w.DIARIO_DEMO) return null; let q = null;
    try { if (/\.SA$/.test(s)) q = w.DiarioPreco?.get?.(s.replace('.SA', ''), 'BR'); else if (/^[A-Z][A-Z.-]{0,5}$/.test(s) && !/-USD$/.test(s) && s !== 'EWZ') q = w.DiarioPreco?.get?.(s, 'US'); else q = w.DiarioMarketData?.get?.(s); } catch {}
    if (!(q?.px > 0) && LISTA[s]) try { const cq = typeof CQ !== 'undefined' ? CQ : null, l = cq?.d?.[LISTA[s][0]]?.itens || []; q = l.find((r) => r.s === LISTA[s][1] && r.px > 0); } catch {} // eslint-disable-line no-undef
    if (!(q?.px > 0)) try { q = (w.DiarioPublico?.peek?.('/v1/mercado')?.mercados?.grupos || []).flatMap((g) => g.itens || []).find((r) => r.s === s && r.px > 0); } catch {}
    return q?.px > 0 ? { px: Number(q.px), d1: Number.isFinite(q.d1) ? q.d1 : null, fonte: q.fonte || q.src || 'TradingView', em: q.at || q.horarioPreco || q.dadoEm || q.em || null, contrato: q.simboloFonte || null } : null;
  }
  return Object.freeze({ base, comPreco, preco, percentil });
});
