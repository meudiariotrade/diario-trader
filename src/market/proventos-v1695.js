/* v1695 — Agenda de proventos da B3: o que já foi confirmado (data com e pagamento) e a data com estimada pelo histórico.
 * Lê dados-publicos/proventos-b3.json (uma leitura por hora). "Só os meus" usa as compras e vendas da Carteira, no aparelho.
 * Aparece em Mercado › Agenda › Proventos e na ficha do ativo. */
(function (root, factory) {
  const api = factory(root); if (typeof module === 'object' && module.exports) module.exports = api; else root.DiarioProventos = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const URLS = ['https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/proventos-b3.json', './dados-publicos/proventos-b3.json'], S = { d: null, em: 0, pedindo: null, erro: '', aba: 'pag', meus: false, mais: false }, LIM = 40;
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), brl = (v, c = 2) => 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }), MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const dia = (d) => d.slice(8, 10) + '/' + d.slice(5, 7), hoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date()), sem = (d) => ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(d + 'T12:00:00Z').getUTCDay()];
  const lanc = () => w.DiarioProventosHoje?.lancamentos?.() || [];
  const qtd = (tk, d) => w.DiarioProventosHoje?.posicaoEm?.(lanc(), tk, d) || 0;
  /** Linhas da tela. aba: 'pag' = a receber, 'com' = até quando comprar. Só o que ainda não passou. */
  function linhas(doc, { aba = 'pag', meus = false, hj = hoje(), posicao = qtd } = {}) {
    const o = []; for (const x of doc?.confirmados || []) { const d = aba === 'pag' ? x.pag : x.com; if (!d || d < hj) continue; o.push({ ...x, d, q: posicao(x.tk, x.com && x.com < hj ? x.com : hj) }); }
    if (aba === 'com') for (const x of doc?.projetados || []) if (x.ate >= hj) o.push({ tk: x.tk, est: true, d: x.de < hj ? hj : x.de, de: x.de < hj ? hj : x.de, ate: x.ate, dia: x.dia, v: x.ult, anos: x.anos, de_anos: x.de_anos, q: posicao(x.tk, hj) });
    return o.filter((x) => !meus || x.q > 0).sort((a, b) => a.d.localeCompare(b.d) || (a.est ? 1 : 0) - (b.est ? 1 : 0) || a.tk.localeCompare(b.tk));
  }
  function linha(x, aba) {
    const quando = x.est ? (x.de === x.ate ? dia(x.de) : 'entre ' + dia(x.de) + ' e ' + dia(x.ate)) : aba === 'pag' ? 'data com ' + (x.com ? dia(x.com) : 'não informada') : x.pag ? 'paga em ' + dia(x.pag) + '/' + x.pag.slice(2, 4) : 'pagamento a definir';
    return '<button type="button" class="pv-l" data-fa-abrir="' + esc(x.tk) + '"><span class="pv-t"><b>' + esc(x.tk) + '</b> ' + (x.est ? '<em>Estimativa</em>' : esc(x.tipo)) + '<small>' + quando + (x.est ? ', em ' + x.anos + ' dos últimos ' + x.de_anos + ' anos' : '') + '</small></span><span class="pv-v"><b>' + brl(x.v, 4) + '</b><small>' + (x.q > 0 && !x.est ? 'você: ' + brl(x.v * x.q) : x.est ? 'último ano' : 'por ação') + '</small></span></button>';
  }
  function html() {
    css(); carregar(); const cab = '<section class="pv95 card" data-pv95="1"><div class="pv-top"><b class="pv-h">Proventos da B3</b></div>'; if (!S.d) return cab + '<p class="pv-n" role="status">' + (w.DIARIO_DEMO ? 'Desligado na demonstração.' : S.erro || 'Lendo a agenda de proventos…') + '</p></section>';
    const l = linhas(S.d, { aba: S.aba, meus: S.meus }), vis = S.mais ? l : l.slice(0, LIM), tot = S.aba === 'pag' ? l.reduce((s, x) => s + x.v * x.q, 0) : 0; let o = '', ant = '';
    for (const x of vis) { const g = x.est ? 'm' + x.d.slice(0, 7) : x.d; if (g !== ant) { o += '<h4>' + (x.est ? 'Estimativas de ' + MES[+x.d.slice(5, 7) - 1] : sem(x.d) + ', ' + dia(x.d) + '/' + x.d.slice(2, 4)) + '</h4>'; ant = g; } o += linha(x, S.aba); }
    /* v1790: mês com os logos em cada dia (Mercado › Agenda › Proventos); a lista de antes virou a vista "Lista". */
    const C = w.DiarioCalendarioEmpresas, lista = (tot > 0 ? '<p class="pv-tot">Você tem <b>' + brl(tot) + '</b> a receber, antes do imposto.</p>' : '') + (o || '<p class="pv-n">' + (S.meus ? 'Nenhum provento marcado para as ações da sua Carteira.' : 'Nada marcado por enquanto.') + '</p>') + (l.length > vis.length ? '<button type="button" class="pv-mais" data-pv95-mais="1">Mostrar mais ' + (l.length - vis.length) + '</button>' : '');
    C?.registrar?.('prov', repinta); const cal = C ? C.html({ id: 'prov', eventos: eventosCalendario(S.d, S.aba, S.meus), lista, nota: 'Logo tracejado: data com estimada pelo histórico. Logo com borda: você tem a ação.' }) : lista;
    return cab + '<div class="pv-abas" role="group" aria-label="O que mostrar">' + [['pag', 'A receber'], ['com', 'Data com']].map(([k, r]) => '<button type="button" data-pv95-aba="' + k + '" class="' + (S.aba === k ? 'pv-sel' : '') + '" aria-pressed="' + (S.aba === k) + '">' + r + '</button>').join('') + '<button type="button" data-pv95-meus="1" class="' + (S.meus ? 'pv-sel' : '') + '" aria-pressed="' + S.meus + '">Só os meus</button></div>' +
      '<p class="pv-n">' + (S.aba === 'pag' ? 'Quem tinha a ação na data com recebe no dia marcado.' : 'Tenha a ação até o fim deste pregão para receber. As estimativas repetem os anos anteriores: a empresa pode mudar a data ou não pagar.') + '</p>' + cal +
      '<p class="pv-n">JCP tem 17,5% de imposto na fonte. Dividendo só é tributado (10%) acima de R$ 50 mil no mês, da mesma empresa. Fonte: B3; estimativas pelo histórico do Yahoo Finance. Coleta de ' + new Date(S.d.gerado_em).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) + '.</p></section>';
  }
  /** v1790: proventos do mês para o calendário (inclui os dias que já passaram). Puro sobre o documento. */
  function eventosCalendario(doc, aba = 'pag', meus = false, posicao = qtd) {
    return linhas(doc, { aba, meus, hj: '0000-00-00', posicao }).map((x) => ({ tk: x.tk, d: x.est && x.dia ? x.de.slice(0, 8) + String(x.dia).padStart(2, '0') : x.d, est: !!x.est, meu: x.q > 0,
      tit: x.est ? 'data com estimada' : x.tipo, det: x.est ? (x.de === x.ate ? dia(x.de) : 'entre ' + dia(x.de) + ' e ' + dia(x.ate)) + ', em ' + x.anos + ' dos últimos ' + x.de_anos + ' anos' : aba === 'pag' ? 'data com ' + (x.com ? dia(x.com) : 'não informada') : x.pag ? 'paga em ' + dia(x.pag) : 'pagamento a definir',
      val: brl(x.v, 4) + '<small>' + (x.est ? 'último ano' : x.q > 0 ? 'você: ' + brl(x.v * x.q) : 'por ação') + '</small>' }));
  }
  /** Bloco da ficha do ativo. */
  function doAtivo(tk) {
    carregar(); if (!S.d || !tk) return ''; const hj = hoje(), c = S.d.confirmados.filter((x) => x.tk === tk && ((x.pag || '') >= hj || (x.com || '') >= hj)), p = S.d.projetados.filter((x) => x.tk === tk && x.ate >= hj).slice(0, 2); if (!c.length && !p.length) return '';
    return '<div class="fa-grid">' + c.slice(0, 4).map((x) => '<div class="fa-kv"><span>' + esc(x.tipo) + ' · data com ' + (x.com ? dia(x.com) : '–') + '</span><b>' + brl(x.v, 4) + (x.pag ? ' em ' + dia(x.pag) + '/' + x.pag.slice(2, 4) : '') + '</b></div>').join('') + p.map((x) => '<div class="fa-kv"><span>Data com estimada (' + x.anos + ' de ' + x.de_anos + ' anos)</span><b>' + (x.de === x.ate ? dia(x.de) : dia(x.de) + ' a ' + dia(x.ate)) + '</b></div>').join('') + '</div>';
  }
  function repinta() { const d = w.document; d?.querySelectorAll('[data-pv95]').forEach((e) => { const t = d.createElement('div'); t.innerHTML = html(); if (t.innerHTML !== e.outerHTML) e.replaceWith(t.firstElementChild); }); }
  function carregar() {
    if (w.DIARIO_DEMO || !w.document || S.pedindo || (S.em && Date.now() - S.em < (S.d ? 36e5 : 6e4))) return S.pedindo || Promise.resolve(S.d); S.em = Date.now();
    return (S.pedindo = (async () => { for (const u of URLS) try { const r = await w.fetch(u, { credentials: 'omit' }); if (r.ok) { const j = await r.json(); if (Array.isArray(j?.confirmados)) { S.d = j; return; } } } catch {} S.erro = 'Não consegui ler a agenda de proventos agora.'; })().finally(() => { S.pedindo = null; repinta(); }).then(() => S.d));
  }
  const E = 'html:root:root:root body #app#app .pv95';
  const ESTILO = `${E}{min-width:0;padding:16px!important;border:1px solid var(--gf-bd)!important;border-radius:16px!important;background:var(--gf-l1)!important;color:var(--gf-tx)}${E} .pv-h{font-size:19px}${E} .pv-abas{display:flex!important;flex-wrap:wrap!important;overflow:visible!important;gap:8px;margin:12px 0}${E} .pv-abas button,${E} .pv-mais{min-height:40px!important;padding:0 14px!important;border:1px solid var(--gf-bd)!important;border-radius:10px!important;background:none!important;color:var(--gf-tx)!important;-webkit-text-fill-color:currentColor!important;font-size:14.5px!important;font-weight:600!important}${E} .pv-abas .pv-sel{background:var(--gf-ac)!important;color:var(--gf-ac-ink)!important;border-color:var(--gf-ac)!important}${E} .pv-n{font-size:14px;line-height:1.5;color:var(--gf-tx2);margin:8px 0!important}${E} .pv-tot{font-size:16px;margin:8px 0!important}
${E} h4{font-size:14px!important;margin:16px 0 4px!important;color:var(--gf-tx2)}${E} .pv-l{display:flex!important;justify-content:space-between!important;align-items:center!important;gap:12px;width:100%!important;max-width:none!important;height:auto!important;min-height:52px!important;margin:0!important;padding:8px 0!important;border:0!important;border-top:1px solid var(--gf-bd)!important;border-radius:0!important;background:none!important;color:var(--gf-tx)!important;-webkit-text-fill-color:currentColor!important;text-align:left!important;font-weight:400!important;font-size:15px!important;white-space:normal!important}${E} .pv-l small{display:block;font-size:13px;color:var(--gf-tx2)}${E} .pv-t{min-width:0}${E} .pv-v{text-align:right;flex:none;font-variant-numeric:tabular-nums}${E} .pv-l em{font-style:normal;font-size:12.5px;padding:2px 6px;border:1px solid var(--gf-bd);border-radius:6px;color:var(--gf-tx2)}${E} .pv-mais{width:100%!important;margin-top:12px!important}`;
  function css() { const d = w.document; if (!d || d.getElementById('pv1695')) return; const s = d.createElement('style'); s.id = 'pv1695'; s.textContent = ESTILO; d.head.appendChild(s); }
  w.document?.addEventListener?.('click', (e) => { const b = e.target.closest?.('[data-pv95-aba],[data-pv95-meus],[data-pv95-mais]'); if (!b) return; const k = b.dataset; let foco = null; if (k.pv95Aba) { S.aba = k.pv95Aba; S.mais = false; foco = '[data-pv95-aba="' + S.aba + '"]'; } else if (k.pv95Meus) { S.meus = !S.meus; S.mais = false; foco = '[data-pv95-meus]'; } else S.mais = true; repinta(); if (foco) w.document.querySelector('.pv95 ' + foco)?.focus({ preventScroll: true }); });
  return Object.freeze({ html, linhas, eventosCalendario, doAtivo, carregar, _estado: S });
});
