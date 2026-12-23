/* v1697 — "IPOs e desdobramentos" em Mercado › Agenda (Brasil e EUA, próximos e recentes).
 * Lê dados-publicos/ipos-eventos.json só quando o bloco é aberto (no máximo uma leitura por hora). Sem polling. */
(function (root, factory) {
  const api = factory(root); if (typeof module === 'object' && module.exports) module.exports = api; else root.DiarioIposEventos = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const URLS = ['https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/ipos-eventos.json', './dados-publicos/ipos-eventos.json'];
  const S = { d: null, em: 0, pedindo: null, erro: '', aberto: false, pais: 'br', quando: 'prox', mais: false }, LIM = 30;
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const nf = (v, c = 2) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: c });
  const dia = (d) => (d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(2, 4) : '—');
  const hoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const NOME = { desdobramento: 'Desdobramento', grupamento: 'Grupamento', bonificacao: 'Bonificação', ipo: 'IPO', oferta: 'Oferta de ações' };
  function carteira() { try { return new Set((w.pfCalc?.().pos || []).map((p) => String(p.tk || '').toUpperCase().replace(/\.SA$/, ''))); } catch { return new Set(); } }
  /** O que o fator faz com a quantidade. */
  function efeito(mult) {
    if (!(mult > 0)) return '—';
    if (mult < 1) return 'cada ' + nf(1 / mult) + ' ações viram 1';
    if (mult >= 2) return 'cada ação vira ' + nf(mult);
    return '+' + nf((mult - 1) * 100) + '% em ações';
  }
  /** Linhas da tela para o país ('br'|'us') e o período ('prox'|'rec'). */
  function linhas(doc, { pais = 'br', quando = 'prox', hj = hoje(), meus = new Set() } = {}) {
    const o = [];
    if (pais === 'br') {
      for (const x of doc?.br_eventos?.itens || []) o.push({ tk: x.tk, tipo: x.tipo, data: x.com, det: efeito(x.mult), sub: 'data-com ' + dia(x.com) + ' · vale no pregão seguinte (' + dia(x.inicio) + ', sem contar feriado)', fut: x.com >= hj });
      const lim = new Date(Date.parse(hj + 'T12:00:00Z') - 90 * 864e5).toISOString().slice(0, 10);
      for (const x of doc?.br_ofertas?.itens || []) o.push({ tk: x.tk, nome: x.emissor, tipo: x.ipo ? 'ipo' : 'oferta', data: x.data, det: x.valor > 0 ? 'R$ ' + nf(x.valor / 1e6, 0) + ' mi' : '—', sub: 'registro ' + dia(x.data) + ' · ' + (x.situacao || 'situação não informada'), fut: x.data >= lim && !/encerrad|caducad|cancelad|revogad/i.test(x.situacao || '') });
    } else {
      for (const x of doc?.us_splits?.itens || []) o.push({ tk: x.tk, nome: x.nome, tipo: x.tipo, data: x.data, det: efeito(x.mult), sub: 'vale em ' + dia(x.data) + ' · razão ' + (x.razao || '—'), fut: x.data >= hj });
      for (const x of doc?.us_ipos?.itens || []) o.push({ tk: x.tk, nome: x.nome, tipo: 'ipo', data: x.data, det: x.preco ? 'US$ ' + x.preco : '—', sub: (x.estado === 'previsto' ? 'previsto para ' : 'preço definido em ') + dia(x.data) + (x.bolsa ? ' · ' + x.bolsa : ''), fut: x.estado === 'previsto' && x.data >= hj });
    }
    /* IPO previsto que já passou sem preço não é "recente": fica fora. */
    return o.filter((x) => (quando === 'prox' ? x.fut : !x.fut) && !(quando === 'rec' && x.sub.startsWith('previsto'))).map((x) => ({ ...x, meu: !!x.tk && meus.has(x.tk) }))
      .sort((a, b) => (b.meu - a.meu) || (quando === 'prox' ? a.data.localeCompare(b.data) : b.data.localeCompare(a.data)));
  }
  function linha(x) {
    return '<li class="ie-l"><span class="ie-t"><b>' + esc(x.tk || x.nome || '—') + '</b> <em>' + NOME[x.tipo] + '</em>' + (x.meu ? ' <em class="ie-meu">★ Na sua carteira</em>' : '') + (x.tk && x.nome ? '<small>' + esc(x.nome) + '</small>' : '') + '<small>' + esc(x.sub) + '</small></span><b class="ie-v">' + esc(x.det) + '</b></li>';
  }
  const EXPLICA = '<details class="ie-ex"><summary>O que muda para quem tem a ação</summary><ul><li><b>Desdobramento:</b> mais ações, cada uma mais barata. De 1 para 4: 100 ações a R$ 40 viram 400 a R$ 10. Total: R$ 4.000 antes e depois.</li><li><b>Grupamento:</b> menos ações, cada uma mais cara. De 10 para 1: 1.000 ações a R$ 0,50 viram 100 a R$ 5. Total: R$ 500.</li><li><b>Bonificação:</b> você recebe ações novas. De 10%: 100 ações a R$ 22 viram 110 a R$ 20. Total: R$ 2.200.</li><li><b>IPO:</b> a empresa passa a ter ações negociadas na bolsa.</li><li><b>Oferta de ações:</b> se forem emitidas ações novas e você não comprar, sua fatia diminui. 1.000 de 1.000.000 é 0,10%; com 250.000 novas passa a 0,08%.</li></ul><p>Os preços são teóricos, do ajuste. Depois o mercado segue negociando.</p></details>';
  function fontes(doc, pais) {
    return (pais === 'br' ? ['br_eventos', 'br_ofertas'] : ['us_splits', 'us_ipos']).map((k) => { const b = doc[k]; if (!b) return ''; const quando = b.coletado_em ? new Date(b.coletado_em).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '—'; return esc(b.fonte) + ': coleta de ' + quando + (b.estado === 'ok' ? '' : b.antigo ? ' (dado antigo: a última coleta falhou)' : ' (a coleta falhou, sem dado)'); }).filter(Boolean).join('. ');
  }
  const botao = (attr, k, rot, sel) => '<button type="button" data-ie-' + attr + '="' + k + '" class="' + (sel ? 'ie-sel' : '') + '" aria-pressed="' + sel + '">' + rot + '</button>';
  function corpo() {
    if (!S.d) return '<p class="ie-n" role="status">' + (w.DIARIO_DEMO ? 'Desligado na demonstração.' : S.erro || 'Lendo o calendário…') + '</p>';
    const l = linhas(S.d, { pais: S.pais, quando: S.quando, meus: carteira() }), vis = S.mais ? l : l.slice(0, LIM);
    const semIpo = S.pais === 'br' && S.d.br_ofertas?.estado === 'ok' && !(S.d.br_ofertas.itens || []).some((x) => x.ipo);
    return '<div class="ie-abas" role="group" aria-label="País">' + botao('pais', 'br', 'Brasil', S.pais === 'br') + botao('pais', 'us', 'EUA', S.pais === 'us') + '</div><div class="ie-abas" role="group" aria-label="Período">' + botao('quando', 'prox', 'Próximos', S.quando === 'prox') + botao('quando', 'rec', 'Recentes', S.quando === 'rec') + '</div>' + EXPLICA +
      (semIpo ? '<p class="ie-n">Nenhum IPO de ações registrado na CVM nos últimos 12 meses.</p>' : '') +
      (vis.length ? '<ul class="ie-lista">' + vis.map(linha).join('') + '</ul>' : '<p class="ie-n">Nada nesta lista na última coleta.</p>') +
      (l.length > vis.length ? '<button type="button" class="ie-mais" data-ie-mais="1">Mostrar mais ' + (l.length - vis.length) + '</button>' : '') +
      '<p class="ie-n">' + fontes(S.d, S.pais) + '. Não é recomendação.</p>';
  }
  function miolo() { return '<button type="button" class="ie-h" data-ie-abre="1" aria-expanded="' + S.aberto + '"><b>IPOs e desdobramentos</b><span aria-hidden="true">' + (S.aberto ? '▴' : '▾') + '</span></button>' + (S.aberto ? corpo() : ''); }
  function pinta(el) { const h = miolo(); if (el.__ie === h) return; const aberto = el.querySelector('.ie-ex')?.open; el.__ie = h; el.innerHTML = h; if (aberto) { const x = el.querySelector('.ie-ex'); if (x) x.open = true; } }
  function carregar() {
    if (w.DIARIO_DEMO || !w.document || S.pedindo || (S.em && Date.now() - S.em < (S.d ? 36e5 : 6e4))) return S.pedindo || Promise.resolve(S.d); S.em = Date.now();
    return (S.pedindo = (async () => { for (const u of URLS) try { const r = await w.fetch(u, { credentials: 'omit' }); if (r.ok) { const j = await r.json(); if (j?.br_eventos && j?.us_ipos) { S.d = j; S.erro = ''; return; } } } catch {} S.erro = 'Não consegui ler o calendário agora.'; })().finally(() => { S.pedindo = null; const e = w.document.querySelector('[data-ie97]'); if (e) pinta(e); }).then(() => S.d));
  }
  /** Põe o bloco acima da lista da agenda econômica. */
  function montar() {
    const d = w.document, ag = d?.querySelector('#agbox, #mkcal'), alvo = ag?.closest('details') || ag; let el = d?.querySelector('[data-ie97]');
    let tabAg = false; try { tabAg = typeof MKT !== 'undefined' ? MKT.tab === 'ag' : !!alvo; } catch { tabAg = !!alvo; }
    if (!alvo || !tabAg) { el?.remove(); return; }
    css(); if (!el) { el = d.createElement('section'); el.className = 'ie97'; el.setAttribute('data-ie97', '1'); el.setAttribute('aria-label', 'IPOs e desdobramentos'); }
    if (el.nextElementSibling !== alvo) alvo.before(el);
    if (S.aberto) carregar(); pinta(el);
  }
  const E = 'html:root:root:root body #app#app .ie97';
  const ESTILO = `${E}{min-width:0;margin:12px 0;padding:0 14px;border:1px solid var(--gf-bd);border-radius:12px;background:var(--gf-l2);color:var(--gf-tx)}${E} button{min-height:40px!important;border:1px solid var(--gf-bd)!important;border-radius:10px!important;background:none!important;color:var(--gf-tx)!important;-webkit-text-fill-color:currentColor!important;font-size:14.5px!important;font-weight:600!important;padding:0 14px!important;margin:0!important;width:auto}
${E} .ie-h{display:flex!important;justify-content:space-between!important;align-items:center!important;width:100%!important;border:0!important;padding:0!important;min-height:48px!important;font-size:16px!important}${E} .ie-abas{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 8px}${E} .ie-abas .ie-sel{background:var(--gf-ac)!important;color:var(--gf-ac-ink)!important;border-color:var(--gf-ac)!important}
${E} .ie-n,${E} .ie-ex{font-size:14px;line-height:1.5;color:var(--gf-tx2);margin:8px 0}${E} .ie-ex summary{min-height:40px;display:flex;align-items:center;cursor:pointer;color:var(--gf-tx)}${E} .ie-ex ul{padding-left:18px;margin:4px 0}${E} .ie-lista{list-style:none;margin:8px 0;padding:0}${E} .ie-l{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 0;border-top:1px solid var(--gf-bd);font-size:15px}${E} .ie-t{min-width:0;overflow-wrap:anywhere}${E} .ie-t small{display:block;font-size:13px;color:var(--gf-tx2)}${E} .ie-t em{font-style:normal;font-size:12.5px;padding:2px 6px;border:1px solid var(--gf-bd);border-radius:6px;color:var(--gf-tx2);white-space:nowrap}${E} .ie-t .ie-meu{color:var(--gf-tx);border-color:var(--gf-ac)}${E} .ie-v{text-align:right;max-width:45%;flex:none;font-variant-numeric:tabular-nums;font-size:14px}${E} .ie-mais{width:100%!important;margin:4px 0 8px!important}`;
  function css() { const d = w.document; if (d.getElementById('ie1697')) return; const s = d.createElement('style'); s.id = 'ie1697'; s.textContent = ESTILO; d.head.appendChild(s); }
  if (w.document) {
    w.document.addEventListener('click', (e) => {
      const b = e.target.closest?.('[data-ie-abre],[data-ie-pais],[data-ie-quando],[data-ie-mais]'); if (!b) return; const el = b.closest('[data-ie97]'); if (!el) return; const k = b.dataset; let foco;
      if (k.ieAbre) { S.aberto = !S.aberto; foco = '[data-ie-abre]'; if (S.aberto) carregar(); }
      else if (k.iePais) { S.pais = k.iePais; S.mais = false; foco = '[data-ie-pais="' + S.pais + '"]'; }
      else if (k.ieQuando) { S.quando = k.ieQuando; S.mais = false; foco = '[data-ie-quando="' + S.quando + '"]'; }
      else S.mais = true;
      pinta(el); if (foco) el.querySelector(foco)?.focus({ preventScroll: true });
    });
    if (w.TraderUI?.onRender) w.TraderUI.onRender('ipos-eventos-v1697', montar);
    w.document.addEventListener('diario:render', montar);
    w.addEventListener?.('diario:render', montar);
  }
  return Object.freeze({ linhas, efeito, montar, carregar, _estado: S });
});
