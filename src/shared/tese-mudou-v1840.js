/* v1840 — Aviso de tese que mudou: compara a ficha de hoje com a do último relatório que a Áurea fez de cada ativo.
 * Só conta do app, no aparelho, sem IA. Roda quando a tela da Áurea abre (no máximo uma vez a cada 30 min), até 8 ativos.
 * Avisa com: balanço novo; nota do app 8 pontos diferente; preço 15% diferente; preço que cruzou o preço justo.
 * Variação menor que isso é ruído e não vira aviso. Relatório novo do ativo, ou "Já vi", tira o aviso. */
;(function (root, factory) { const api = factory(root); if (typeof module === 'object' && module.exports) module.exports = api; else root.DiarioTeseMudou = api; })(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const REGRA = Object.freeze({ nota: 8, preco: 15, ativos: 8, intervalo: 30 * 6e4 }), CHAVE = 'diario-tese-vista-v1840';
  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])), nf = (v, c = 2) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }), dt = (s) => String(s || '').slice(0, 10).split('-').reverse().join('/');
  /** Motivos do aviso, do mais forte ao mais fraco. c: DiarioAureaFicha.comparar(relatório, ficha de hoje). */
  function motivos(c, moeda = 'R$ ') {
    if (!c) return []; const M = [], it = Object.fromEntries((c.itens || []).map((x) => [x.k, x])), p = it.preco, n = it.nota, j = it.justo;
    if (c.balancoNovo) { const l = it.cresc_lucro_12m || it.roe; M.push('Saiu balanço novo, com dados até ' + dt(c.balancoAgora) + (l && l.antes != null && l.agora != null ? '. ' + l.nome + ': ' + nf(l.antes, 1) + '% → ' + nf(l.agora, 1) + '%' : '') + '.'); }
    if (n && n.antes != null && n.agora != null && Math.abs(n.dif) >= REGRA.nota) M.push('A nota do app ' + (n.dif > 0 ? 'subiu' : 'caiu') + ' de ' + nf(n.antes, 0) + ' para ' + nf(n.agora, 0) + '.');
    if (c.cruzou) M.push('O preço passou para ' + (c.cruzou === 'acima' ? 'cima' : 'baixo') + ' do preço justo do app.');
    if (p && p.pct != null && Math.abs(p.pct) >= REGRA.preco) M.push('O preço ' + (p.pct > 0 ? 'subiu' : 'caiu') + ' ' + nf(Math.abs(p.pct), 1) + '%: ' + moeda + nf(p.antes) + ' → ' + moeda + nf(p.agora) + '.');
    return M;
  }
  /** Cruzou o preço justo? ant e agora: {preco, justo}. */
  function cruzou(ant, agora) { const ok = [ant?.preco, ant?.justo, agora?.preco, agora?.justo].every((v) => Number(v) > 0); if (!ok) return null; const a = ant.preco > ant.justo, b = agora.preco > agora.justo; return a === b ? null : b ? 'acima' : 'abaixo'; }
  const vistos = () => { try { const j = JSON.parse(w.localStorage?.getItem(CHAVE) || '{}'); return j && typeof j === 'object' ? j : {}; } catch { return {}; } };
  function marcarVisto(tk, sig) { try { const v = vistos(); v[tk] = sig; const k = Object.keys(v); for (const x of k.slice(0, Math.max(0, k.length - 60))) delete v[x]; w.localStorage?.setItem(CHAVE, JSON.stringify(v)); } catch {} lista = lista.filter((x) => x.ticker !== tk); }
  const assinatura = (em, M) => String(em).slice(0, 19) + '|' + M.map((m) => m.slice(0, 22)).join('|');
  let lista = [], em = 0, voo = null;
  const dono = () => { try { return (typeof syncOwner === 'function' && syncOwner()) || ''; } catch { return ''; } };
  async function verificar(o = {}) {
    if (voo) return voo; if (!o.forcar && Date.now() - em < REGRA.intervalo) return lista; const F = o.ficha || w.DiarioAureaFicha; if (!F?.guardados) return lista;
    voo = (async () => { const L = [], V = vistos(), d = o.dono ?? dono(); for (const r of F.guardados(d).slice(0, REGRA.ativos)) { const f = await F.foto(r.ticker, { timeoutMs: 8000 }).catch(() => null); if (!f) continue; const ant = F.ultimo(r.ticker, d), c = F.comparar(ant, f); if (!c) continue; c.cruzou = cruzou(ant, { preco: f.preco, justo: f.precoJusto?.justo }); const M = motivos(c, f.moeda === 'USD' ? 'US$ ' : 'R$ '), s = assinatura(ant.em, M); if (M.length && V[r.ticker] !== s) L.push({ ticker: r.ticker, em: ant.em, veredito: ant.veredito, motivos: M, sig: s }); } lista = L; em = Date.now(); return L; })().catch(() => lista).finally(() => { voo = null; });
    return voo;
  }
  const NOME = { favoravel: 'favorável', desfavoravel: 'desfavorável', aguardar: 'aguardar', inconclusivo: 'inconclusivo' };
  function html(L = lista) {
    if (!L.length) return '';
    return '<section class="tm1840" aria-label="Teses que mudaram"><b>' + (L.length === 1 ? 'Uma tese mudou' : L.length + ' teses mudaram') + ' desde a sua última leitura</b>' + L.map((x) => '<div class="tm1840-i"><div><b>' + E(x.ticker) + '</b> <small>lida em ' + dt(x.em) + (NOME[x.veredito] ? ', veredito ' + NOME[x.veredito] : '') + '</small></div>' + x.motivos.map((m) => '<p>' + E(m) + '</p>').join('') + '<div class="tm1840-b"><button type="button" data-tm-reler="' + E(x.ticker) + '">Ler de novo</button><button type="button" data-tm-visto="' + E(x.ticker) + '">Já vi</button></div></div>').join('') + '</section>';
  }
  const CSS = '.tm1840{margin:10px 0;padding:12px;border-radius:12px;background:var(--gf-l2);border:1px solid var(--gf-bd);color:var(--gf-tx);font-size:13px;line-height:1.5;text-align:left}.tm1840-i{margin-top:10px;padding-top:8px;border-top:1px solid var(--gf-bd)}.tm1840 small{color:var(--gf-tx2)}.tm1840 p{margin:2px 0;font-variant-numeric:tabular-nums}.tm1840-b{display:flex;gap:8px;flex-wrap:wrap;margin-top:6px}.tm1840-b button{min-height:40px;padding:0 14px;border-radius:10px;border:1px solid var(--gf-bd);background:transparent;color:var(--gf-tx);font-size:13px}.tm1840-b button[data-tm-reler]{background:var(--gf-ac);color:var(--gf-ac-ink);border-color:transparent}';
  /** Põe o cartão no fim de `lugar` (o começo da conversa vazia) e tira quando não há aviso. Não redesenha se nada mudou. */
  function desenhar(lugar) {
    const d = w.document; if (!lugar) return;
    const pinta = () => { if (!lugar.isConnected) return; let c = lugar.querySelector('[data-tm-lugar]'); const h = html(); if (!h) { c?.remove(); return; } if (!d.getElementById('tm1840-css')) { const s = d.createElement('style'); s.id = 'tm1840-css'; s.textContent = CSS; d.head.appendChild(s); } if (!c) { c = d.createElement('div'); c.dataset.tmLugar = '1'; lugar.appendChild(c); } if (c._h !== h) { c.innerHTML = h; c._h = h; } };
    pinta(); verificar().then(pinta);
  }
  if (w.document?.addEventListener) w.document.addEventListener('click', (e) => {
    const v = e.target.closest?.('[data-tm-visto],[data-tm-reler]'); if (!v) return; const tk = v.dataset.tmVisto || v.dataset.tmReler, x = lista.find((y) => y.ticker === tk), c = v.closest('[data-tm-lugar]');
    if (v.dataset.tmVisto) { if (x) marcarVisto(tk, x.sig); if (c) { const h = html(); if (h) { c.innerHTML = h; c._h = h; } else c.remove(); } return; }
    const q = 'O que mudou em ' + tk + ' desde o último relatório? O veredito continua?'; lista = lista.filter((y) => y.ticker !== tk); w.TraderChat?.open?.(); if (typeof w.ecoPergunta === 'function') void w.ecoPergunta(q, { pergunta: q });
  });
  return Object.freeze({ REGRA, motivos, cruzou, verificar, html, desenhar, marcarVisto, _lista: () => lista });
});
