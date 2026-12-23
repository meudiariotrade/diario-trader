/* v1685 — Aba "Setor" da ficha: como ler empresas daquele ramo e o caso do próprio ativo, mais os selos dos Rankings.
 * Conta em guia-setor-motor-v1685.js; dados em dados-publicos/guia-setor-*.json (arquivo do site, sem pedido à Cloudflare). */
;(function (w, d) {
  'use strict';
  if (!d || w.DiarioGuiaSetor) return;
  const M = w.DiarioGuiaSetorMotor; if (!M) return;
  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const RAW = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/';
  const dados = {}, voo = {}, ARQ = { br: 'guia-setor-br.json', eua: 'guia-setor-eua.json', selos: 'guia-setor-selos.json' };
  /** Carrega uma vez por sessão. Falhou: libera nova tentativa depois de 1 min e devolve null. */
  function carregar(k) {
    if (dados[k]) return Promise.resolve(dados[k]);
    if (voo[k]) return voo[k];
    voo[k] = (async () => {
      for (const u of ['./dados-publicos/' + ARQ[k], RAW + ARQ[k]]) { try { const r = await fetch(u, { credentials: 'omit' }); if (r.ok) { const j = await r.json(); if (j && j.versao) return (dados[k] = j); } } catch {} }
      setTimeout(() => { delete voo[k]; }, 60000); dados[k + ':falha'] = true; return null;
    })();
    return voo[k];
  }
  const N = M.fmt.N;
  function rotulo(v, f) { return f === '%' ? N(v, Math.abs(v) < 10 ? 1 : 0) : f === 'x' ? N(v, 1) : f === 'd' ? N(v, 0) : /mi$/.test(f) ? (Math.abs(v) >= 1000 ? N(v / 1000, Math.abs(v) >= 1e4 ? 0 : 1) : N(v / 1000, 2)) : N(v, 2); }
  function svg(g) {
    const W = 560, vals = g.itens.flatMap((i) => i.v).filter((v) => v !== null), neg = vals.some((v) => v < 0), H = neg ? 240 : 220, B = neg ? 46 : 26, T = 26, dois = g.nomes.length > 1;
    let mx = Math.max(0, ...vals, g.linha || 0), mn = Math.min(0, ...vals); if (mx === mn) mx = mn + 1; const f = mx - mn, y = (v) => T + (H - T - B) * (1 - (v - mn) / f), lar = (W - 8) / g.itens.length, bw = Math.min(dois ? 24 : 40, lar * (dois ? 0.4 : 0.66)), ult = g.itens.length - 1;
    const pico = g.destaque === 'max' ? g.itens.reduce((m, it, i) => (it.v[0] !== null && it.v[0] > (g.itens[m].v[0] ?? -Infinity) ? i : m), 0) : -1;
    const passo = g.itens.length > 8 && /mi$|R\$|US\$/.test(g.fmt) && dois ? 2 : 1;
    const bar = g.itens.map((it, i) => it.v.map((v, j) => { if (v === null) return ''; const x = 4 + lar * i + lar / 2 + (dois ? (j - 0.5) * (bw + 2) : 0) - bw / 2, a = y(Math.max(v, 0)), h = Math.max(1.5, Math.abs(y(v) - y(0))); const cls = dois ? (j ? 'gs-b2' : 'gs-b1') : i === pico ? 'gs-bp' : i === ult ? 'gs-b1' : 'gs-b2'; const mostra = !dois || (lar > 74) || i === ult || (j === 0 && passo === 1 && lar > 50); return '<rect class="' + cls + '" x="' + x.toFixed(1) + '" y="' + a.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="2"/>' + (mostra ? '<text class="gs-v" x="' + (x + bw / 2).toFixed(1) + '" y="' + (v < 0 ? a + h + 14 : a - 5).toFixed(1) + '" text-anchor="middle">' + E(rotulo(v, g.fmt)) + '</text>' : ''); }).join('') + '<text class="gs-x" x="' + (4 + lar * i + lar / 2).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle">' + E(it.x) + '</text>').join('');
    const linha = g.linha && g.linha <= mx ? '<line class="gs-l" x1="0" x2="' + W + '" y1="' + y(g.linha).toFixed(1) + '" y2="' + y(g.linha).toFixed(1) + '"/><text class="gs-x" x="2" y="' + (y(g.linha) - 4).toFixed(1) + '">' + E(rotulo(g.linha, g.fmt) + (g.fmt === '%' ? '%' : g.fmt === 'x' ? 'x' : '')) + '</text>' : '';
    const desc = g.legenda + ': ' + g.itens.map((i) => i.x + ' ' + i.v.map((v) => (v === null ? 'sem dado' : rotulo(v, g.fmt))).join(' e ')).join('; ');
    const un = /mi$/.test(g.fmt) ? ' (' + g.fmt.replace('mi', '') + ' bilhões)' : g.fmt === '%' && !/%/.test(g.legenda) ? ' (%)' : '';
    return '<figure class="gs-fig">' + (dois ? '<div class="gs-leg">' + g.nomes.map((n, j) => '<span><i class="' + (j ? 'gs-b2' : 'gs-b1') + '"></i>' + E(n) + '</span>').join('') + '</div>' : '') + '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + E(desc) + '" data-gp-off="1"><line class="gs-z" x1="0" x2="' + W + '" y1="' + y(0).toFixed(1) + '" y2="' + y(0).toFixed(1) + '"/>' + linha + bar + '</svg><figcaption>' + E(g.legenda + un) + (pico >= 0 ? '. Em destaque, o maior ano.' : '') + '</figcaption></figure>';
  }
  const R = { sim: ['Sim', 'gs-sim'], nao: ['Atenção', 'gs-nao'], sem: ['Conferir', 'gs-sem'] };
  function htmlTeoria(id) {
    const g = M.GUIAS[id];
    return '<section class="ap-card gs" data-gs="teoria"><header class="gs-hd"><h3>Como ler: ' + E(g.nome) + '</h3></header><div class="gs-2"><div>' + g.como.map((p) => '<p>' + E(p) + '</p>').join('') + '<p class="gs-for"><span>A conta</span>' + E(g.formula) + '</p><div class="gs-par"><div><span>Olhe</span><b>' + E(g.olhar) + '</b></div><div><span>Engana</span><b>' + E(g.engana) + '</b></div></div></div><dl class="gs-dl">' + g.ratios.map(([t, x]) => '<div><dt>' + E(t) + '</dt><dd>' + E(x) + '</dd></div>').join('') + '</dl></div>' +
      '<p class="gs-av"><b>A armadilha.</b> ' + E(g.armadilha) + '</p><p><b>Onde encontrar.</b> ' + E(g.onde) + '</p><p class="gs-regra">' + E(g.regra) + '</p></section>';
  }
  function htmlCaso(tk, id, c, fonte) {
    return '<section class="ap-card gs" data-gs="caso"><header class="gs-hd"><h3>Na prática: ' + E(tk) + '</h3>' + (c.ano ? '<small class="ap-mut">' + (/-/.test(c.ano) ? 'último informe: ' + E(String(c.ano).split('-').reverse().join('/')) : 'último balanço anual: ' + E(c.ano)) + '</small>' : '') + '</header><div class="gs-2"><div>' + (c.graf ? svg(c.graf) : '<p class="ap-mut">Histórico curto demais para o gráfico.</p>') + '</div><div class="gs-kp">' + c.kpis.map((k) => '<div><b>' + E(k.v) + '</b><span>' + E(k.t) + '</span><small>' + E(k.s) + '</small></div>').join('') + '</div></div>' +
      '<div class="gs-2 gs-tx"><div><h4>O que os números dizem</h4><p>' + E(c.leitura) + '</p></div><div><h4>Onde engana</h4><p>' + E(c.engana) + '</p></div></div>' +
      '<h4>Três perguntas antes de comprar</h4><ol class="gs-q">' + c.perguntas.map((q) => '<li><div><b>' + E(q.p) + '</b><small>' + E(q.x) + '</small></div><span class="' + R[q.r][1] + '">' + R[q.r][0] + '</span></li>').join('') + '</ol>' +
      '<h4>O que acompanhar</h4><ul class="gs-ac">' + c.seguir.map((s) => '<li>' + E(s) + '</li>').join('') + '</ul>' +
      '<p class="ap-mut">' + (c.falta.length ? 'Sem base pública única para: ' + E(c.falta.join(', ')) + '. ' : '') + (c.nota ? E(c.nota) + ' ' : '') + 'Fonte: ' + E(fonte) + '. Conta feita no aparelho, sem IA. Não é recomendação.</p></section>';
  }
  /** Caso do ativo com os dados já carregados: { tk, id, c, fonte, falhou }. A aba Setor e o PDF do duelo usam esta mesma conta. */
  /** v1700: resultado de 12 meses e saldos do último balanço (ficha do Fiscal), para não chamar de atual o que é do ano fechado. */
  function doze(tk, us) { const f = us ? w.DiarioDados?.fichaFiscalUS?.(tk) : w.DiarioDados?.fichaFiscal?.(tk); if (!f?.ate) return null; const mi = (v) => (Number.isFinite(v) ? v / 1e6 : null), eb = Number.isFinite(f.ebit) && Number.isFinite(f.da) ? f.ebit + f.da + (f.imp || 0) : null; return { ate: f.ate, luc: mi(f.lucc ?? f.luc), rec: mi(f.rec), ebitda: mi(eb), dl: Number.isFinite(f.div) && Number.isFinite(f.cx) ? mi(f.div - f.cx) : null }; }
  function montar(o) {
    const us = o.mercado === 'US', fii = o.classe === 'fii', k = us ? 'eua' : 'br', tk = String(o.ticker || '').toUpperCase(), D = fii ? { versao: 1 } : dados[k];
    const emp = fii ? null : us ? D?.tickers?.[tk] : D?.empresas?.[D?.tickers?.[tk]], id = emp?.g || M.setorDe({ ticker: tk, mercado: o.mercado, setor: o.setor, segmento: o.segmento, sic: o.sic, classe: o.classe });
    const moeda = emp?.moeda && emp.moeda !== 'USD' ? emp.moeda : us ? 'US$' : 'R$', mesma = !us || !emp?.moeda || emp.moeda === 'USD';
    let c = null; try { c = M.caso(id, emp, { ...o, tt: fii || (us && !mesma) ? null : doze(tk, us), moeda, cap: mesma && o.cap > 0 ? o.cap / 1e6 : null, banco: { ...(o.banco || {}), ...(emp?.bacen || {}) } }); } catch (e) { console.warn('guia-setor', tk, e); }
    const fonte = fii ? 'informes da CVM e rendimentos da B3' : us ? 'SEC EDGAR (10-K ou 20-F)' : 'CVM (DFP)' + (emp?.bacen ? ', Bacen (IF.data)' : '') + (emp?.susep ? ', SUSEP' : '');
    return { tk, id, c, fonte, falhou: !!(dados[k + ':falha'] && !dados[k]) };
  }
  /** Para o PDF: espera a base (uma vez por sessão) e devolve o mesmo caso da aba. */
  async function casoAtivo(o) { if (o?.classe !== 'fii') await carregar(o?.mercado === 'US' ? 'eua' : 'br'); return montar(o || {}); }
  /** Aba completa. o = { ticker, mercado:'BR'|'US', classe, setor, segmento, preco, cap (reais/dólares), pl, dy, pvp, banco, fii, juro, sic } */
  function html(o, pronto) {
    const k = o.mercado === 'US' ? 'eua' : 'br', D = o.classe === 'fii' ? { versao: 1 } : dados[k];
    if (!D && !dados[k + ':falha']) { void carregar(k).then(() => pronto && pronto()); return '<section class="ap-card gs" aria-busy="true"><p class="ap-mut">Buscando dez anos de balanço…</p></section>'; }
    const { tk, id, c, fonte, falhou } = montar(o);
    return '<div class="gs-tudo">' + (c ? htmlCaso(tk, id, c, fonte) : '<section class="ap-card gs"><p>' + (falhou ? 'Não consegui buscar os balanços agora. A explicação do setor está abaixo.' : 'Ainda não há balanço anual de ' + E(tk) + ' na base. A explicação do setor está abaixo.') + '</p></section>') + htmlTeoria(id) + '</div>';
  }
  /** Selo pequeno ao lado do P/L nos Rankings. Texto completo no título e na aba Setor. */
  function selo(tk, mercado) {
    const s = dados.selos?.[mercado === 'US' ? 'us' : 'br']?.[String(tk || '').toUpperCase()]?.s; if (!s) return '';
    const t = { pico: 'P/L engana: lucro alto', fundo: 'P/L engana: lucro baixo', alav: 'ROE alavancado', divida: 'Dividendo com dívida', ffo: 'Use preço ÷ FFO', caixa: 'Lucro sem caixa' }[s.t]; if (!t) return '';
    return '<button type="button" class="gs-selo" data-gs-selo="' + E(tk) + '" data-gs-mk="' + (mercado === 'US' ? 'US' : 'BR') + '" title="' + E(s.x) + '" aria-label="' + E(t + '. ' + s.x + ' Abrir a aba Setor') + '">' + E(t) + '</button>';
  }
  if (!d.getElementById('gs1685')) {
    const st = d.createElement('style'); st.id = 'gs1685';
    st.textContent = `.gs-tudo{display:grid;gap:14px;min-width:0}.gs{min-width:0}.gs p{line-height:1.55;margin:0 0 10px;max-width:75ch}.gs h4{margin:14px 0 6px;font-size:14px}.gs-tudo .gs-hd{display:flex;padding:0 0 8px;min-height:0;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap;margin-bottom:10px}.gs-tudo .gs-hd h3{margin:0;padding:0}
.gs-2{display:grid;grid-template-columns:minmax(0,1fr);gap:14px}@media(min-width:900px){.gs-2{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:22px}}.gs-tx{margin-top:16px}.gs-tx h4{margin-top:0}
.gs-kp{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;align-content:start}.gs-kp>div,.gs-par>div{background:var(--gf-l2,#22242a);border:1px solid var(--gf-bd,#34363c);border-radius:12px;padding:10px 12px;min-width:0}.gs-kp b{display:block;font:700 19px/1.2 var(--gf-mono,monospace);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}.gs-kp span{display:block;font-size:13px;font-weight:600;margin-top:4px}.gs-kp small{display:block;font-size:12px;color:var(--gf-tx2,#b8b8b4)}
.gs-fig{margin:0}.gs-fig svg{display:block;width:100%;height:auto}.gs-fig figcaption{font-size:12px;color:var(--gf-tx2,#b8b8b4);margin-top:4px}.gs-leg{display:flex;gap:14px;flex-wrap:wrap;font-size:12px}.gs-leg i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px}
.gs-b1{fill:#10b981;background:#10b981}.gs-b2{fill:#8d8f94;background:#8d8f94}.gs-bp{fill:var(--gf-ac,#f3f2ee)}.gs-v,.gs-x{font-size:12px;fill:var(--gf-tx2,#b8b8b4);font-variant-numeric:tabular-nums}.gs-v{fill:var(--gf-tx,#f3f2ee);font-weight:600}.gs-z{stroke:var(--gf-bd,#34363c)}.gs-l{stroke:var(--gf-tx2,#b8b8b4);stroke-dasharray:4 4}@media(max-width:600px){.gs-v,.gs-x{font-size:17px}}
.gs-dl{margin:0;display:grid;gap:10px;align-content:start}.gs-dl dt{font-weight:700}.gs-dl dd{margin:2px 0 0;line-height:1.5;color:var(--gf-tx2,#b8b8b4)}.gs-for{border:1px solid var(--gf-bd,#34363c);border-radius:12px;padding:10px 12px}.gs-for span,.gs-par span{display:block;font-size:12px;color:var(--gf-tx2,#b8b8b4)}.gs-par{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.gs-av{background:var(--gf-l2,#22242a);border-radius:12px;padding:10px 12px;margin-top:14px!important;max-width:none!important}.gs-regra{font-weight:700;font-size:16px;margin-bottom:0!important}
.gs-q{list-style:none;margin:0;padding:0;counter-reset:q}.gs-q li{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--gf-bd,#34363c)}.gs-q li:last-child{border:0}.gs-q b,.gs-q small{display:block}.gs-q small{color:var(--gf-tx2,#b8b8b4);margin-top:2px;font-size:12.5px}.gs-q span{flex:none;font-size:12px;font-weight:700;border-radius:999px;padding:4px 10px;border:1px solid currentColor}.gs-sim{color:#34d399}.gs-nao{color:var(--gf-tx,#f3f2ee)}.gs-sem{color:var(--gf-tx2,#b8b8b4)}html[data-v427-tema=claro] .gs-sim{color:#047857}
.gs p.ap-mut{max-width:none}.gs-ac{margin:0 0 10px;padding-left:18px;line-height:1.6}
#ap-root button.gs-selo{position:relative!important;display:inline-flex!important;align-items:center;width:auto!important;min-width:0!important;min-height:0!important;height:auto!important;margin:5px 0 0!important;justify-self:start;align-self:flex-start;padding:3px 9px!important;border:1px solid var(--gf-bd,#34363c)!important;border-radius:999px!important;background:var(--gf-l2,#22242a)!important;color:var(--gf-tx,#f3f2ee)!important;font-size:12px!important;font-weight:600!important;line-height:1.4!important;white-space:nowrap;box-shadow:none!important;cursor:pointer}#ap-root button.gs-selo::before{content:"!";flex:none;width:14px;height:14px;margin-right:6px;border-radius:50%;background:var(--gf-ac,#f3f2ee);color:var(--gf-ac-ink,#17181b)!important;-webkit-text-fill-color:var(--gf-ac-ink,#17181b);text-align:center;font-weight:800;line-height:14px;font-size:10px}#ap-root button.gs-selo::after{content:"";position:absolute;inset:-9px -4px}`;
    d.head.append(st);
  }
  w.DiarioGuiaSetor = Object.freeze({ html, selo, carregar, htmlTeoria, svg, montar, casoAtivo, pronto: (k) => !!dados[k], dados });
})(window, document);
