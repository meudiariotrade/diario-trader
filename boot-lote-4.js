/* Lote de boot (2 módulos) · SHA256 971c984998a75c06b468e877a8e57bce1d78c9140364d0ee83a8a0b15ec7afe9 */
/* === src/shared/ipos-eventos-v1697.js === */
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
;
/* === src/market/eua-por-dentro-v1724.js === */
/* v1724 — EUA por dentro: força do S&P 500 (Mercado › Pulso), compras de quem é de dentro e ETFs (Mercado › Fluxo) e o resumo na ficha da ação.
 * Lê só arquivos públicos do GitHub, um por bloco e só com o bloco aberto (no máximo uma leitura por hora). Não gasta pedido da Cloudflare.
 * Coleta: scripts/atualizar-minervini-sp500.mjs (sp500-largura.json), insiders-mercado.cjs e etf-eua.cjs. */
(function (root, factory) {
  const api = factory(root); if (typeof module === 'object' && module.exports) module.exports = api; else root.DiarioEuaPorDentro = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const BASE = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/', ARQ = { forca: 'sp500-largura.json', ins: 'insiders-eua.json', etf: 'etf-eua.json', prev: 'radar-eua.json', caro: 'radar-eua.json', red: 'radar-eua.json', fun: 'fundos-13f.json', hoje: 'eua-hoje.json', sin: 'eua-hoje.json' };
  const TIT = { forca: 'Força do S&P 500 por dentro', ins: 'EUA: quem é de dentro comprando ou vendendo', etf: 'ETFs dos EUA por dentro', prev: 'EUA: prévia da inflação', caro: 'Bolsa americana: cara ou barata', red: 'EUA: ações mais citadas no Reddit', fun: 'EUA: carteira dos grandes fundos', hoje: 'EUA hoje', sin: 'EUA: compras para estudar' };
  const D = {}, EM = {}, IDA = {}, ERRO = {}, LIM = 15;
  const S = { ab: { forca: true, ins: false, etf: false, prev: false, caro: false, red: false, fun: false, hoje: true, sin: false }, maisSin: false, caro: 'pl', fun: 'fundo', fundo: 'BERKSHIRE', maisRed: false, ins: 'compra', fundos: false, mais: false, etf: 'acao', tk: 'NVDA', a: 'QQQ', b: 'SMH', grupo: 'Mercado todo' };
  try { const g = JSON.parse(w.localStorage?.getItem('diario-ed24') || 'null'); if (g?.ab) Object.assign(S.ab, g.ab); if (/^[A-Z.]{1,6}$/.test(g?.tk || '')) S.tk = g.tk; } catch { /* sem armazenamento */ }
  const guarda = () => { try { w.localStorage.setItem('diario-ed24', JSON.stringify({ ab: S.ab, tk: S.tk })); } catch { /* sem armazenamento */ } };
  const E = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const N = (v, c = 0) => (Number.isFinite(v) ? Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }).replace('-', '−') : '—');
  const P = (v, c = 1) => (Number.isFinite(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), c) + '%' : '—');
  const cor = (v) => (v > 0 ? ' class="ed-up"' : v < 0 ? ' class="ed-dn"' : '');
  const usd = (v) => { const a = Math.abs(v || 0), s = v < 0 ? '−' : ''; return s + 'US$ ' + (a >= 1e12 ? N(a / 1e12, 2) + ' tri' : a >= 1e9 ? N(a / 1e9, a >= 1e11 ? 0 : 1) + ' bi' : a >= 1e6 ? N(a / 1e6, a >= 1e8 ? 0 : 1) + ' mi' : N(a / 1e3) + ' mil'); };
  const dia = (d) => (d ? d.slice(8, 10) + '/' + d.slice(5, 7) : '—'), diaAno = (d) => dia(d) + '/' + String(d || '').slice(2, 4);

  /* ---------- contas ---------- */
  /** Último pregão da largura, com a posição no próprio histórico. */
  function resumoForca(doc) {
    const L = doc?.dias || [], u = L.at(-1); if (!u) return null;
    const pct = (x, i) => (x[i] / x[1]) * 100, p50 = pct(u, 4), p200 = pct(u, 5), ant = L.at(-22), menores = L.filter((x) => pct(x, 4) < p50).length;
    return { d: u[0], n: u[1], sobem: u[2], caem: u[3], p50, p200, max: u[6], min: u[7], mes: ant ? p50 - pct(ant, 4) : null, melhor: Math.round((menores / L.length) * 100), dias: L.length };
  }
  const DIRETORIA = new Set(['ceo', 'cfo', 'dir', 'con']);
  const PAPEL = { ceo: 'Presidente', cfo: 'Diretor financeiro', dir: 'Executivo', con: 'Conselheiro', dez: 'Dono de mais de 10%', fun: 'Fundo ou empresa', out: 'Outro ligado à empresa' };
  /** tipo: compra · grupo (3 ou mais pessoas da mesma empresa) · venda. */
  function listaInsiders(doc, { tipo = 'compra', fundos = false } = {}) {
    const l = (doc?.linhas || []).filter((x) => x.c === (tipo === 'venda' ? 'S' : 'P') && (fundos || DIRETORIA.has(x.r)));
    if (tipo !== 'grupo') return l.slice().sort((a, b) => b.usd - a.usd);
    const m = new Map(); for (const x of l) { const g = m.get(x.tk) || { tk: x.tk, usd: 0, q: 0, gente: new Set(), d: '' }; m.set(x.tk, g); g.usd += x.usd; g.q += x.q; g.gente.add(x.nome); if (x.d > g.d) g.d = x.d; }
    return [...m.values()].filter((g) => g.gente.size >= 3).map((g) => ({ tk: g.tk, usd: g.usd, p: g.usd / g.q, n: g.gente.size, d: g.d })).sort((a, b) => b.n - a.n || b.usd - a.usd);
  }
  function etfsDe(doc, tk) { const o = []; for (const [t, e] of Object.entries(doc?.etfs || {})) { const h = e.h.find((x) => x[0] === tk); if (h) o.push({ t, ...e, peso: h[1] }); } return o.sort((a, b) => b.peso - a.peso); }
  /** Quanto da carteira é igual: soma do menor peso de cada papel em comum. */
  function iguais(a, b) { const m = new Map(b.h), c = a.h.filter((x) => m.has(x[0])).map(([t, p]) => [t, p, m.get(t)]); return { pct: c.reduce((s, x) => s + Math.min(x[1], x[2]), 0), n: c.length, lista: c.sort((x, y) => Math.min(y[1], y[2]) - Math.min(x[1], x[2])) }; }

  /* ---------- telas ---------- */
  const kpi = (r, v, s, c = '') => `<div class="ed-k"><small>${r}</small><b${c}>${v}</b><span>${s || ''}</span></div>`;
  const abas = (nome, op, sel) => `<div class="ed-abas" role="group">${op.map(([k, r]) => `<button type="button" data-ed-${nome}="${E(k)}" class="${sel === k ? 'ed-sel' : ''}" aria-pressed="${sel === k}">${E(r)}</button>`).join('')}</div>`;
  const ativo = (tk) => `<button type="button" class="ed-tk" data-fa-abrir="${E(tk)}">${E(tk)}</button>`;
  function grafico(L) {
    const n = L.length, x = (i) => (i / (n - 1)) * 1000, y = (v) => 200 - v * 2, linha = (i) => L.map((d, k) => (k ? 'L' : 'M') + x(k).toFixed(1) + ' ' + y((d[i] / d[1]) * 100).toFixed(1)).join('');
    const marcos = [0, 1, 2, 3, 4].map((k) => L[Math.round((k * (n - 1)) / 4)][0]);
    return `<div class="ed-leg"><span><i class="ed-l50"></i>Acima da média de 50 dias</span><span><i class="ed-l200"></i>Acima da média de 200 dias</span></div><div class="ed-g"><div class="ed-y" aria-hidden="true"><span>100%</span><span>50%</span><span>0%</span></div><svg data-gp-off viewBox="0 0 1000 200" preserveAspectRatio="none" role="img" aria-label="Parcela das ações do S&amp;P 500 acima das médias, últimos ${n} pregões"><path class="ed-gr" d="M0 0H1000M0 100H1000M0 200H1000"/><path class="ed-c200" d="${linha(5)}"/><path class="ed-c50" d="${linha(4)}"/></svg></div><div class="ed-x" aria-hidden="true">${marcos.map((d) => `<span>${dia(d)}</span>`).join('')}</div>`;
  }
  function telaForca(doc) {
    const r = resumoForca(doc); if (!r) return aviso('forca');
    const lado = r.sobem >= r.caem ? `${N(r.sobem)} subiram e ${N(r.caem)} caíram` : `${N(r.caem)} caíram e ${N(r.sobem)} subiram`;
    const mv = (l, t) => `<div><h4>${t}</h4><ul class="ed-mv">${l.slice(0, 6).map(([tk, nome, v]) => `<li>${ativo(tk)}<span>${E(nome)}</span><b${cor(v)}>${P(v, 2)}</b></li>`).join('')}</ul></div>`;
    return `<p class="ed-res">Em ${diaAno(r.d)}, das ${N(r.n)} ações, <b>${lado}</b>. <b>${N(r.p50)}%</b> estão acima da média de 50 dias, mais do que em ${r.melhor}% dos pregões do último ano.</p>
<div class="ed-ks">${kpi('Subiram / caíram', `${N(r.sobem)} / ${N(r.caem)}`, 'no último pregão')}${kpi('Acima da média de 50', N(r.p50) + '%', r.mes == null ? '' : `${r.mes >= 0 ? '+' : '−'}${N(Math.abs(r.mes))} pontos em 1 mês`)}${kpi('Acima da média de 200', N(r.p200) + '%', r.p200 >= 50 ? 'a maioria em alta longa' : 'a minoria em alta longa')}${kpi('Máximas / mínimas do ano', `${N(r.max)} / ${N(r.min)}`, 'tocadas no dia')}</div>
${grafico(doc.dias)}
<div class="ed-2"><div><h4>Por setor: acima da média de 50 dias</h4><ul class="ed-set">${doc.setores.map(([s, n, , a50]) => { const v = (a50 / n) * 100; return `<li><span>${E(s)}</span><i><u style="width:${v.toFixed(0)}%"></u></i><b>${N(v)}%</b></li>`; }).join('')}</ul></div><div class="ed-3">${mv(doc.altas, 'Maiores altas')}${mv(doc.baixas, 'Maiores quedas')}</div></div>
<p class="ed-n">Como ler: índice subindo com a linha caindo quer dizer que poucas ações estão puxando. Serve para conferir a saúde da alta, não para prever o dia seguinte. Contas do app com o fechamento do Yahoo Finance e os membros atuais do índice.</p>`;
  }
  function telaIns(doc) {
    const l = listaInsiders(doc, { tipo: S.ins, fundos: S.fundos }), vis = S.mais ? l.slice(0, 100) : l.slice(0, LIM), ds = Object.entries(doc.dias).filter(([, x]) => x.f > 0).sort(), nome = (t) => doc.nomes[t] || ['', 0, 0];
    const c = ds.reduce((s, [, x]) => s + x.cu, 0), v = ds.reduce((s, [, x]) => s + x.vu, 0), nc = ds.reduce((s, [, x]) => s + x.cn, 0), nv = ds.reduce((s, [, x]) => s + x.vn, 0);
    const item = (x) => { const [emp, , px] = nome(x.tk), g = S.ins === 'grupo', dif = px > 0 && x.p > 0 ? (px / x.p - 1) * 100 : null;
      const quem = g ? `${N(x.n)} pessoas da diretoria e do conselho` : `${PAPEL[x.r] || ''}: ${E(x.nome)}${x.n > 1 ? ` e mais ${x.n - 1}` : ''}`;
      const det = [g ? 'última em ' + dia(x.d) : dia(x.d), 'a US$ ' + N(x.p, 2), dif == null ? '' : `ação hoje ${P(dif)} sobre esse preço`, x.mais >= 1 ? (x.mais > 999 ? 'posição multiplicada por mais de 10' : `aumentou a posição em ${N(x.mais)}%`) : '', x.plano ? 'operação programada antes' : ''].filter(Boolean).join(' · ');
      return `<li class="ed-i"><div>${ativo(x.tk)}<span class="ed-emp">${E(emp)}</span><small>${quem}</small><small>${det}</small></div><b class="${S.ins === 'venda' ? 'ed-dn' : 'ed-up'}">${S.ins === 'venda' ? 'Vendeu' : 'Comprou'}<em>${usd(x.usd)}</em></b></li>`; };
    const vazio = S.ins === 'grupo' ? 'Nenhuma empresa com 3 ou mais pessoas comprando no período.' : 'Nada no período.';
    return `${abas('ins', [['compra', 'Maiores compras'], ['grupo', 'Vários comprando'], ['venda', 'Maiores vendas']], S.ins)}
<p class="ed-res">De ${dia(ds[0]?.[0])} a ${dia(ds.at(-1)?.[0])}, diretores e conselheiros fizeram <b>${N(nc)} compras (${usd(c)})</b> e <b>${N(nv)} vendas (${usd(v)})</b>.</p>
<label class="ed-ck"><input type="checkbox" data-ed-fundos ${S.fundos ? 'checked' : ''}> Incluir fundos e donos de mais de 10%</label>
${vis.length ? `<ul class="ed-li">${vis.map(item).join('')}</ul>` : `<p class="ed-n">${vazio}</p>`}${l.length > vis.length ? `<button type="button" class="ed-mais" data-ed-mais>Mostrar mais ${N(Math.min(100, l.length) - vis.length)}</button>` : ''}
<p class="ed-n">Compra diz mais que venda: vender costuma ser para pagar imposto ou dividir o dinheiro. Entram compras a partir de US$ 25 mil e vendas a partir de US$ 1 milhão, declaradas à SEC em até 2 dias úteis. Transferência entre contas e preço muito longe da cotação ficam de fora. Não é indicação de compra.</p>`;
  }
  const campo = (id, r, v, lista) => `<label class="ed-f" for="${id}">${r}<select id="${id}">${lista.map((t) => `<option${t === v ? ' selected' : ''}>${E(t)}</option>`).join('')}</select></label>`;
  function telaEtf(doc) {
    const T = Object.keys(doc.etfs).sort(); let h = abas('etf', [['acao', 'Quem tem a ação'], ['comp', 'Comparar dois'], ['lista', 'Lista e fluxo']], S.etf);
    if (S.etf === 'acao') {
      const l = etfsDe(doc, S.tk);
      h += `<form class="ed-bus" data-ed-form><label class="ed-f" for="ed-tk">Ação dos EUA<input id="ed-tk" value="${E(S.tk)}" maxlength="6" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="NVDA"></label><button type="submit">Buscar</button></form>`;
      h += l.length ? `<p class="ed-res"><b>${E(S.tk)}</b> está em ${N(l.length)} dos ${N(T.length)} ETFs acompanhados.</p><div class="ed-tb"><table><thead><tr><th>ETF</th><th>Peso</th><th>Taxa ao ano</th><th>1 ano</th></tr></thead><tbody>${l.slice(0, 25).map((e) => `<tr><td><b>${e.t}</b><small>${E(e.nome)}</small></td><td>${N(e.peso, 2)}%</td><td>${N(e.taxa, 2)}%</td><td${cor(e.a1)}>${P(e.a1)}</td></tr>`).join('')}</tbody></table></div>` : `<p class="ed-n" role="status">${E(S.tk)} não aparece nos ${N(T.length)} ETFs acompanhados. Confira o código.</p>`;
    } else if (S.etf === 'comp') {
      const a = doc.etfs[S.a], b = doc.etfs[S.b], g = iguais(a, b), ln = (r, f, c) => `<tr><td>${r}</td>${[a, b].map((e) => { const v = f(e); return `<td${c ? cor(v) : ''}>${c ? P(v) : v}</td>`; }).join('')}</tr>`, dez = (e) => e.h.slice(0, 10).reduce((s, x) => s + x[1], 0);
      h += `<div class="ed-bus">${campo('ed-a', 'Primeiro', S.a, T)}${campo('ed-b', 'Segundo', S.b, T)}</div><p class="ed-res">${S.a === S.b ? 'Escolha dois ETFs diferentes.' : `<b>${N(g.pct)}%</b> da carteira é igual, em ${N(g.n)} ações.${g.pct >= 50 ? ' Ter os dois diversifica pouco.' : ''}`}</p>
<div class="ed-tb"><table><thead><tr><th></th><th>${S.a}</th><th>${S.b}</th></tr></thead><tbody>${ln('Taxa ao ano', (e) => N(e.taxa, 2) + '%')}${ln('Tamanho', (e) => usd(e.pl))}${ln('Entrou ou saiu em 1 mês', (e) => usd(e.fluxo))}${ln('No ano', (e) => e.ano, 1)}${ln('1 ano', (e) => e.a1, 1)}${ln('3 anos', (e) => e.a3, 1)}${ln('5 anos', (e) => e.a5, 1)}${ln('Dividendos em 1 ano', (e) => N(e.dy, 2) + '%')}${ln('Posições na carteira', (e) => N(e.n))}${ln('Peso das 10 maiores', (e) => N(dez(e)) + '%')}${ln('Carteira de', (e) => diaAno(e.data))}</tbody></table></div>
<div class="ed-2">${[[S.a, a], [S.b, b]].map(([t, e]) => `<div><h4>Maiores de ${t}</h4><ul class="ed-set">${e.h.slice(0, 8).map(([k, p]) => `<li><span>${k[0] === '~' ? E(k.slice(1)) : `${E(k)} <small>${E(doc.nomes[k] || '')}</small>`}</span><i><u style="width:${((p / e.h[0][1]) * 100).toFixed(0)}%"></u></i><b>${N(p, 1)}%</b></li>`).join('')}</ul></div>`).join('')}</div>`;
    } else {
      const l = (doc.grupos[S.grupo] || []).filter((t) => doc.etfs[t]).map((t) => [t, doc.etfs[t]]).sort((x, y) => (y[1].fluxo || 0) - (x[1].fluxo || 0));
      h += `${campo('ed-g', 'Grupo', S.grupo, Object.keys(doc.grupos))}<div class="ed-tb"><table><thead><tr><th>ETF</th><th>Fluxo no mês, US$</th><th>No ano</th><th>1 ano</th></tr></thead><tbody>${l.map(([t, e]) => `<tr><td><b>${t}</b><small>${E(e.nome)}</small></td><td${cor(e.fluxo)}>${Number.isFinite(e.fluxo) ? (e.fluxo > 0 ? '+' : '') + usd(e.fluxo).replace('US$ ', '') : '—'}</td><td${cor(e.ano)}>${P(e.ano)}</td><td${cor(e.a1)}>${P(e.a1)}</td></tr>`).join('')}</tbody></table></div>`;
    }
    const ds = Object.values(doc.etfs).map((e) => e.data).sort();
    return h + `<p class="ed-n">A carteira é a que cada fundo entregou à SEC, com data de ${diaAno(ds[0])} a ${diaAno(ds.at(-1))}: a lei libera com cerca de 60 dias de atraso, então o peso de hoje muda um pouco. Retorno pelo preço, sem somar dividendos. Fluxo é o dinheiro que entrou (+) ou saiu (−) do fundo. Taxa, tamanho e fluxo: TradingView.</p>`;
  }
  /* v1725 — prévia da inflação, bolsa cara ou barata, Reddit e carteira dos grandes fundos. */
  const MES = 'janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro'.split(' '), mes = (m) => MES[Number(String(m).slice(5, 7)) - 1] || '—', mesAno = (m) => String(m).slice(5, 7) + '/' + String(m).slice(0, 4);
  function telaPrev(d) {
    const c = d.cpi, a = c.aberto[0], ini = a.cam[0], u = c.saiu.at(-1), ac = c.acerto, L = [['cpi', 'CPI'], ['nucleo', 'Núcleo do CPI'], ['pce', 'PCE'], ['pcenucleo', 'Núcleo do PCE']].filter(([k]) => d[k]?.aberto?.length), mov = a.p - ini[1];
    return `<p class="ed-res">O CPI de ${mes(a.mes)} deve sair em <b>${N(a.p, 2)}% no mês</b> e <b>${N(a.a12, 2)}% em 12 meses</b>. Em ${mes(u[0])}, o oficial foi ${N(u[2], 2)}% e ${N(u[3], 2)}%.${Math.abs(mov) >= 0.05 ? ` No começo do mês a prévia era ${N(ini[1], 2)}%.` : ''}</p>
<div class="ed-tb"><table><thead><tr><th>Índice</th><th>Prévia no mês</th><th>Em 12 meses</th><th>Oficial em 12 meses</th></tr></thead><tbody>${L.map(([k, n]) => { const x = d[k].aberto[0], o = d[k].saiu.at(-1); return `<tr><td><b>${n}</b><small>${mes(x.mes)}</small></td><td>${N(x.p, 2)}%</td><td>${N(x.a12, 2)}%</td><td>${N(o[3], 2)}%<small>${mes(o[0])}</small></td></tr>`; }).join('')}</tbody></table></div>
<h4>Prévia do CPI contra o oficial, no mês</h4><div class="ed-tb"><table><thead><tr><th>Mês</th><th>Prévia</th><th>Oficial</th><th>Erro</th></tr></thead><tbody>${c.saiu.slice(-6).reverse().map(([m, p, o]) => { const f = Math.round((o - p) * 100) / 100; return `<tr><td>${mesAno(m)}</td><td>${N(p, 2)}%</td><td>${N(o, 2)}%</td><td>${f > 0 ? '+' : f < 0 ? '−' : ''}${N(Math.abs(f), 2)}</td></tr>`; }).join('')}</tbody></table></div>
<p class="ed-n">Nos últimos ${ac.n} meses, a prévia errou em média ${N(ac.erro, 2)} ponto e ficou a até 0,1 ponto do oficial em ${ac.perto} de ${ac.n}. É um modelo do Fed de Cleveland, atualizado todo dia útil: não é o consenso do mercado. Erro positivo quer dizer que a inflação veio acima da prévia.</p>`;
  }
  function linhaLonga(s, media, rot) {
    const t = (d) => { const [a, m] = d.split('-').map(Number); return a + (m - 1) / 12; }, x0 = t(s[0][0]), x1 = t(s.at(-1)[0]), max = Math.max(...s.map((x) => x[1])) * 1.05, X = (d) => ((t(d) - x0) / (x1 - x0)) * 1000, Y = (v) => 200 - (v / max) * 200, anos = [0, 1, 2, 3, 4].map((k) => Math.floor(x0 + ((x1 - x0) * k) / 4));
    return `<div class="ed-leg"><span><i class="ed-l50"></i>${rot}</span><span><i class="ed-l200"></i>Média de toda a série</span></div><div class="ed-g"><div class="ed-y" aria-hidden="true"><span>${N(max)}</span><span>${N(max / 2)}</span><span>0</span></div><svg data-gp-off viewBox="0 0 1000 200" preserveAspectRatio="none" role="img" aria-label="${rot}, de ${anos[0]} a ${anos[4]}"><path class="ed-gr" d="M0 0H1000M0 100H1000M0 200H1000"/><path class="ed-c200" d="M0 ${Y(media).toFixed(1)}H1000"/><path class="ed-c50" d="${s.map(([d, v], i) => (i ? 'L' : 'M') + X(d).toFixed(1) + ' ' + Y(v).toFixed(1)).join('')}"/></svg></div><div class="ed-x" aria-hidden="true">${anos.map((a) => `<span>${a}</span>`).join('')}</div>`;
  }
  function telaCaro(d) {
    const c = d.cape, b = d.buffett, p = d.depois, bf = S.caro === 'pib', x = bf ? b : c, cara = c.pct >= 80 ? 'cara' : c.pct <= 20 ? 'barata' : 'perto do normal', suf = bf ? '% do PIB' : '';
    return `<p class="ed-res">Pela própria história, a bolsa americana está <b>${cara}</b>. O preço sobre o lucro de 10 anos está em <b>${N(c.v, 1)}</b>, acima de ${N(c.pct)}% dos meses desde ${c.de.slice(0, 4)}.</p>
<div class="ed-ks">${kpi('Preço sobre lucro de 10 anos', N(c.v, 1), `média ${N(c.media, 1)} · ${mesAno(c.d)}`)}${kpi('Valor das empresas sobre o PIB', N(b.v) + '%', `média ${N(b.media)}% · ${mesAno(b.d)}`)}${kpi('1 ano depois de tão cara', P(p.caro1.med), `nos outros meses, ${P(p.resto1.med)}`)}${p.caro10 ? kpi('10 anos depois, ao ano', P(p.caro10.med), `nos outros meses, ${P(p.resto10.med)}`) : ''}</div>
<div class="ed-sep"></div>${abas('caro', [['pl', 'Preço sobre lucro'], ['pib', 'Valor sobre o PIB']], S.caro)}${linhaLonga(x.s, x.media, bf ? 'Valor das empresas, em % do PIB' : 'Preço sobre o lucro médio de 10 anos')}
<p class="ed-n">Não serve para marcar topo: com esse índice em ${N(p.corte)} ou mais, um ano depois a bolsa estava mais alta em ${N(p.caro1.sobe)}% das vezes, contra ${N(p.resto1.sobe)}% nos outros meses.${p.caro10 ? ` Em 10 anos o retorno foi pior, mas são ${N(p.caro10.n)} meses de um período só${p.caro10.de ? `, de ${mesAno(p.caro10.de)} a ${mesAno(p.caro10.ate)}` : ''}.` : ''} Resultado do meio (mediana) do S&amp;P 500 desde ${p.de.slice(0, 4)}, já sem a inflação e sem somar dividendos.${bf ? ' O valor das empresas inclui o lucro que elas têm fora dos EUA, o que puxa o índice para cima.' : ''}</p>`;
  }
  function telaRed(d) {
    const l = d.l, vis = S.maisRed ? l : l.slice(0, LIM), top = l.filter((x) => !x.fundo), sobe = top.filter((x) => x.a && x.m >= 15 && x.m > x.a * 1.3).sort((a, b) => b.m / b.a - a.m / a.a)[0];
    return `<p class="ed-res">Ação mais citada: <b>${E(top[0].t)}</b>, com ${N(top[0].m)} citações em 24 horas.${sobe ? ` A que mais ganhou assunto foi <b>${E(sobe.t)}</b>, de ${N(sobe.a)} para ${N(sobe.m)}.` : ''}</p>
<div class="ed-tb"><table><thead><tr><th>Ação</th><th>Vezes em 24 h</th><th>Um dia antes</th><th>Preço em 5 dias</th></tr></thead><tbody>${vis.map((x) => `<tr><td>${ativo(x.t)}<small>${E(x.nome)}</small></td><td>${N(x.m)}</td><td>${x.a ? N(x.a) : '—'}</td><td${cor(x.w)}>${P(x.w)}</td></tr>`).join('')}</tbody></table></div>${l.length > vis.length ? `<button type="button" class="ed-mais" data-ed-maisred>Mostrar mais ${N(l.length - vis.length)}</button>` : ''}
<p class="ed-n">Mostra do que os fóruns de ações do Reddit estão falando, não o que vai subir: a contagem não separa elogio de crítica. ${d.fora?.length ? `Códigos que também são palavras ou gírias (${d.fora.slice(0, 4).map(E).join(', ')}) ficam de fora.` : ''} Contagem do ApeWisdom.</p>`;
  }
  const papelF = (t) => (t[0] === '~' ? `<b class="ed-nm">${E(t.slice(1))}</b>` : ativo(t));
  function telaFun(doc) {
    const F = Object.entries(doc.fundos).sort((a, b) => (a[1].robo || 0) - (b[1].robo || 0)), f = doc.fundos[S.fundo] || F[0][1], hum = F.filter(([, x]) => !x.robo).length, quando = (d) => dia(d) + '/' + d.slice(2, 4);
    let h = abas('fun', [['fundo', 'Por fundo'], ['compra', 'O que mais compraram'], ['venda', 'O que mais venderam']], S.fun);
    if (S.fun === 'fundo') {
      const muda = (x) => (x.d === 'novo' ? 'nova na carteira' : x.d === 'saiu' ? 'vendeu tudo' : x.d > 999 ? 'mais de 10 vezes maior' : x.d ? `${P(x.d, 0)} em ações` : 'sem mudança'), nome = (x) => E(doc.nomes[x.t]?.[0] || '');
      const lista = (t, l, val) => `<div><h4>${t}</h4>${l?.length ? `<ul class="ed-li">${l.map((x) => `<li class="ed-i ed-f13"><div>${papelF(x.t)}<small>${[nome(x), muda(x)].filter(Boolean).join(' · ')}</small></div><b${val === 'p' ? '' : cor(x.m)}>${val === 'p' ? N(x.p, 1) + '%' : (x.m > 0 ? '+' : '') + usd(x.m)}</b></li>`).join('')}</ul>` : '<p class="ed-n">Nada de relevante no trimestre.</p>'}</div>`;
      const dif = f.antes > 0 ? (f.total / f.antes - 1) * 100 : null;
      h += `<div class="ed-bus"><label class="ed-f" for="ed-fundo">Fundo<select id="ed-fundo">${F.map(([k, x]) => `<option value="${k}"${doc.fundos[k] === f ? ' selected' : ''}>${E(x.nome)}</option>`).join('')}</select></label></div><p class="ed-res"><b>${E(f.nome)}</b> (${E(f.quem)}) tinha <b>${usd(f.total)}</b> em ${N(f.n)} ações em ${quando(f.tri)}.${dif == null ? '' : ` Três meses antes eram ${usd(f.antes)}.`}${f.robo ? ' Compra e vende por modelo, com muitas posições pequenas.' : ''}</p>
<div class="ed-f3">${lista('Maiores posições', f.h.slice(0, 10), 'p')}${lista('Mais comprou', f.compras?.slice(0, 8), 'm')}${lista('Mais vendeu', f.vendas?.slice(0, 8), 'm')}</div>`;
    } else {
      const c = S.fun === 'compra', l = doc.juntos.map((x) => ({ ...x, a: c ? x.comprou : x.vendeu, o: c ? x.vendeu : x.comprou })).filter((x) => x.a.length >= 2).sort((x, y) => y.a.length - x.a.length || (c ? y.mov - x.mov : x.mov - y.mov)).slice(0, 25), n = (k) => E(doc.fundos[k]?.nome.replace(/ \(.*/, '') || k);
      h += `<p class="ed-res">Entre ${N(hum)} fundos, ${l.length ? `<b>${E(l[0].t)}</b> foi a mais ${c ? 'comprada' : 'vendida'}: ${N(l[0].a.length)} ${c ? 'aumentaram ou abriram posição' : 'reduziram ou saíram'}.` : 'nada em comum no trimestre.'}</p><ul class="ed-li">${l.map((x) => { const px = doc.nomes[x.t]; return `<li class="ed-i"><div>${ativo(x.t)}<span class="ed-emp">${E(px?.[0] || '')}</span><small>${x.a.map(n).join(', ')}</small>${x.o.length ? `<small>${N(x.o.length)} ${x.o.length > 1 ? 'fizeram' : 'fez'} o contrário</small>` : ''}</div><b class="${c ? 'ed-up' : 'ed-dn'}">${N(x.a.length)} fundos<em>${x.mov > 0 ? '+' : ''}${usd(x.mov)}</em></b></li>`; }).join('')}</ul>`;
    }
    return h + `<p class="ed-n">Serve para estudar, não para copiar a entrada: a foto é de ${quando(doc.tri)} e só chega até 45 dias depois, então o fundo já pode ter mudado. Só aparecem ações compradas nos EUA; posição vendida, caixa e outros países ficam de fora. Valor das compras e vendas pelo preço do fim do trimestre. Fonte: SEC, Formulário 13F.</p>`;
  }
  /* v1727 — "EUA hoje" na Rotina (antes da abertura) e lista das compras para estudar. */
  /** v1805: a linha da largura do "EUA hoje" sai do mesmo arquivo da FORCA e do Pulso (sp500-largura.json). O eua-hoje.json
   *  pode ter sido gravado antes da largura do último pregão; aí a linha vinha com o dia anterior. Mesma conta de scripts/eua-hoje.cjs. */
  function linhaForca(forca) {
    const f = forca?.dias?.at(-1), a = forca?.dias?.at(-2); if (!f || !(f[1] > 0)) return null;
    const p = Math.round((f[4] / f[1]) * 100), q = a ? Math.round((a[4] / a[1]) * 100) : p;
    return `Bolsa em ${dia(f[0])}: das ${N(f[1])} ações do S&P 500, ${N(f[2])} subiram e ${N(f[3])} caíram. ${p}% estão acima da média de 50 dias${p === q ? '' : `, ${p > q ? 'mais' : 'menos'} que os ${q}% da véspera`}.`;
  }
  function linhasHoje(j) {
    if (!D.forca && !linhasHoje.pediu) { linhasHoje.pediu = true; carregar('forca').then((f) => { if (f) repinta('hoje'); }); }
    const t = D.forca ? linhaForca(D.forca) : null;
    return t ? j.linhas.map((x) => (x.k === 'forca' ? { ...x, t } : x)) : j.linhas;
  }
  function telaHoje(j) { return `<ul class="ed-hj">${linhasHoje(j).map((x) => `<li><button type="button" data-ed-vai="${E(x.b)}" data-ed-bloco="${E(x.k)}">${E(x.t)}<i aria-hidden="true">›</i></button></li>`).join('')}</ul>${j.total ? `<button type="button" class="ed-mais" data-ed-vai="fl" data-ed-bloco="sin">Ver ${N(j.total)} compras para estudar</button>` : ''}`; }
  function telaSin(j) {
    const t = j.teste?.sinais || {}, nm = { diretor: 'Compra de diretor', fundos: 'Compra de 2 fundos ou mais', tendencia: 'Preço acima da média de 200 dias', diretor_tendencia: 'Diretor e preço acima da média', fundos_tendencia: 'Fundos e preço acima da média' }, l = S.maisSin ? j.sinais : j.sinais.slice(0, LIM), ok = Object.keys(nm).filter((k) => t[k]?.passa);
    const porque = (x) => [x.dir && `${N(x.dir[1])} ${x.dir[1] > 1 ? 'diretores ou conselheiros compraram' : 'diretor ou conselheiro comprou'} ${usd(x.dir[0])}`, x.fun && `${N(x.fun[0])} grandes fundos compraram${x.fun[1] ? `, ${N(x.fun[1])} ${x.fun[1] > 1 ? 'venderam' : 'vendeu'}` : ''}`, Number.isFinite(x.mm) && `preço ${N(Math.abs(x.mm))}% ${x.mm >= 0 ? 'acima' : 'abaixo'} da média de 200 dias`].filter(Boolean).join(' · ');
    return `<p class="ed-res">${N(j.total)} ações com pelo menos dois destes pontos ao mesmo tempo: diretor comprando, grandes fundos comprando e preço acima da média de 200 dias.</p>
<p class="ed-res"><b>${ok.length ? 'No teste, passou: ' + ok.map((k) => nm[k].toLowerCase()).join(', ') + '.' : 'Não é sinal de compra: no teste, nenhum bateu a média das ações.'}</b></p>
<ul class="ed-li">${l.map((x) => `<li class="ed-i"><div>${ativo(x.t)}<span class="ed-emp">${E(x.nome)}</span><small>${porque(x)}</small></div><b>5 dias<em${cor(x.w)}>${P(x.w)}</em></b></li>`).join('')}</ul>${j.sinais.length > l.length ? `<button type="button" class="ed-mais" data-ed-maissin>Mostrar mais ${N(j.sinais.length - l.length)}</button>` : ''}
${t.diretor ? `<h4>O teste, de ${mesAno(j.teste.de)} a ${mesAno(j.teste.ate)}</h4><div class="ed-tb"><table><thead><tr><th>Comprar todo mês</th><th>Contra a média, por mês</th><th>Meses em que ganhou</th></tr></thead><tbody>${Object.entries(nm).filter(([k]) => t[k]).map(([k, n]) => `<tr><td>${n}<small>${N(t[k].acoes)} ações por mês</small></td><td>${t[k].mes > 0 ? '+' : t[k].mes < 0 ? '−' : ''}${N(Math.abs(t[k].mes), 2)}%</td><td>${N(t[k].ganhou)}%</td></tr>`).join('')}</tbody></table></div><p class="ed-n">Usa só o que já era público em cada fim de mês e compra no pregão seguinte, comparando com a média de umas ${N(Math.round(j.teste.acoes / 100) * 100)} ações dos EUA. Diferença pequena assim é sorte ou ruído. A lista é das empresas que existem hoje, então quem quebrou não aparece. Sem custos.</p>` : ''}`;
  }
  const aviso = (k) => `<div class="ed-esp" role="status">${w.DIARIO_DEMO ? 'Desligado na demonstração.' : ERRO[k] ? E(ERRO[k]) + ` <button type="button" class="ed-mais" data-ed-denovo="${k}">Tentar de novo</button>` : 'Carregando…'}</div>`;
  const TELA = { forca: telaForca, ins: telaIns, etf: telaEtf, prev: telaPrev, caro: telaCaro, red: telaRed, fun: telaFun, hoje: telaHoje, sin: telaSin };
  function html(k) {
    const ab = S.ab[k], d = D[k], quando = { forca: () => 'fechamento de ' + dia(d.fechamento), ins: () => 'até ' + dia(Object.entries(d.dias).filter(([, x]) => x.f > 0).map(([x]) => x).sort().at(-1)), etf: () => N(Object.keys(d.etfs).length) + ' fundos', prev: () => 'CPI de ' + mes(d.cpi.aberto[0].mes), caro: () => mesAno(d.cape.d), red: () => dia(d.em), fun: () => 'posição de ' + dia(d.tri), hoje: () => dia(d.dia), sin: () => dia(d.dia) }[k];
    return `<button type="button" class="ed-h" data-ed-abre="${k}" aria-expanded="${ab}"><span>${E(TIT[k])}</span><em>${ab && d ? quando() : ''}<i aria-hidden="true">${ab ? '−' : '+'}</i></em></button>${ab ? `<div class="ed-c">${d ? TELA[k](d) : aviso(k)}</div>` : ''}`;
  }
  function corpo(k) { return `<div class="ed-c">${D[k] ? TELA[k](D[k]) : aviso(k)}</div>`; }
  /** Janela do Terminal: o bloco inteiro, aberto. */
  function janela(k) { css(); return `<section class="ed24" data-ed24="${k}" data-ed-solto aria-label="${E(TIT[k])}">${corpo(k)}</section>`; }
  function pinta(el) { const k = el.dataset.ed24, h = el.dataset.edSolto != null ? corpo(k) : html(k); if (el.__h !== h) { el.__h = h; el.innerHTML = h; } }
  const repinta = (k) => w.document?.querySelectorAll(`[data-ed24="${k}"]`).forEach(pinta);
  const bom = { forca: (j) => Array.isArray(j?.dias) && j.dias.length > 20 && Array.isArray(j.setores), ins: (j) => Array.isArray(j?.linhas) && j.dias && j.nomes, etf: (j) => j?.etfs && j.grupos, prev: (j) => j?.cpi?.aberto?.length && j.cpi.saiu?.length && j.cpi.acerto, caro: (j) => j?.cape?.s?.length && j.buffett?.s?.length && j.depois?.caro1, red: (j) => j?.l?.length, fun: (j) => j?.fundos && j.juntos && j.nomes, hoje: (j) => j?.linhas?.length && Date.now() - Date.parse(j.gerado_em) < 5 * 864e5, sin: (j) => j?.sinais?.length };
  const parte = (k, j) => (ARQ[k] === 'radar-eua.json' ? j?.[k] : j);
  function carregar(k) {
    if (w.DIARIO_DEMO || !w.document) return Promise.resolve(null); if (IDA[k]) return IDA[k]; if (EM[k] && Date.now() - EM[k] < (D[k] ? 36e5 : 6e4)) return Promise.resolve(D[k] || null); EM[k] = Date.now();
    return (IDA[k] = (async () => {
      for (const u of [BASE + ARQ[k], './dados-publicos/' + ARQ[k]]) try { const r = await w.fetch(u, { credentials: 'omit' }); if (!r.ok) continue; const j = parte(k, await r.json()); if (bom[k](j)) { D[k] = j; ERRO[k] = ''; return j; } } catch { /* tenta o próximo endereço */ }
      if (!D[k]) ERRO[k] = 'Não deu para buscar agora.'; return D[k] || null;
    })().finally(() => { IDA[k] = null; repinta(k); }));
  }
  /** Resumo da ação na ficha (só EUA): ETFs com mais peso e as compras e vendas de quem é de dentro. */
  function doAtivo(tk) {
    const partes = [], l = D.etf ? etfsDe(D.etf, tk) : [], i = (D.ins?.linhas || []).filter((x) => x.tk === tk), so = (c) => i.filter((x) => x.c === c && DIRETORIA.has(x.r));
    if (l.length) partes.push(`<div class="fa-grid">${l.slice(0, 6).map((e) => `<div class="fa-kv"><span>${e.t} · ${E(e.nome)}</span><b>${N(e.peso, 2)}%</b></div>`).join('')}</div><p class="fa-mut">Está em ${l.length} dos ${Object.keys(D.etf.etfs).length} ETFs acompanhados. Peso na carteira entregue à SEC.</p>`);
    if (D.ins) { const c = so('P'), v = so('S'), t = (x) => x.reduce((s, y) => s + y.usd, 0); partes.push(`<div class="fa-grid"><div class="fa-kv"><span>Diretoria comprou em 30 dias</span><b>${c.length ? usd(t(c)) : 'nada acima de US$ 25 mil'}</b></div><div class="fa-kv"><span>Diretoria vendeu em 30 dias</span><b>${v.length ? usd(t(v)) : 'nada acima de US$ 1 milhão'}</b></div></div>`); }
    const g = D.fun?.juntos.find((x) => x.t === tk); if (g) partes.push(`<div class="fa-grid"><div class="fa-kv"><span>Grandes fundos que têm a ação</span><b>${N(g.tem.length)} de ${N(Object.values(D.fun.fundos).filter((x) => !x.robo).length)}</b></div><div class="fa-kv"><span>No trimestre até ${dia(D.fun.tri)}</span><b>${N(g.comprou.length)} compraram, ${N(g.vendeu.length)} venderam</b></div></div>`);
    return partes.join('');
  }
  async function pintarFicha(tk, caixa, sinal) {
    const poe = () => { if (sinal?.aborted || !caixa.isConnected) return; const h = doAtivo(tk); if (h) caixa.innerHTML = h; else if (w.DIARIO_DEMO) caixa.innerHTML = '<p class="fa-mut">Desligado na demonstração.</p>'; else (caixa.closest('.fa-sec') || caixa).remove(); };
    await Promise.allSettled([carregar('etf'), carregar('ins'), carregar('fun')]); poe();
  }
  /** Coloca cada bloco no fim da sua aba. Aba errada: tira o bloco. */
  function montar() {
    const d = w.document; let t = ''; try { if (tab === 'mercado' && !w.__dtDesenhoAdiado) t = MKT.tab; else if (tab === 'dia' && !w.__dtDesenhoAdiado && !d.querySelector('#app.org-hist') && d.querySelector('#app [data-v810-phase=pre]')) t = 'rotina'; } catch { /* fora do app */ }
    const casa = t === 'rotina' ? d.querySelector('#app .v829-split>.ui-main') : t === 'lab' || t === 'fl' ? d.querySelector('#app .dt393-native') || d.getElementById('app') : null, quer = t === 'lab' ? ['forca', 'prev', 'caro'] : t === 'fl' ? ['sin', 'ins', 'fun', 'etf', 'red'] : t === 'rotina' ? ['hoje'] : [];
    d.querySelectorAll('[data-ed24]').forEach((e) => { if (!quer.includes(e.dataset.ed24) || !casa) e.remove(); }); if (!casa) return; css();
    const antes = t === 'rotina' ? casa.children[1] : t === 'lab' ? casa.querySelector(':scope>#ib1301') : [...casa.querySelectorAll(':scope>h2')].find((x) => /EWZ/.test(x.textContent));
    for (const k of quer) { let el = casa.querySelector(`[data-ed24="${k}"]`); if (!el) { el = d.createElement('section'); el.className = 'ed24'; el.dataset.ed24 = k; el.setAttribute('aria-label', TIT[k]); antes ? antes.before(el) : casa.append(el); } if (S.ab[k]) carregar(k); pinta(el); }
  }
  /* v1730: no Terminal não existe #app; o mesmo desenho vale para a janela de lá, sem o cabeçalho de abrir e fechar. */
  const NO_TERM = !!w.document?.getElementById?.('bbg-root'), X = NO_TERM ? 'html:root:root:root body .nv30 .ed24' : 'html:root:root:root body #app#app .ed24', TEMA = NO_TERM ? 'html:root:root:root[data-v427-tema=nunca] body' : 'html:root:root:root[data-v427-tema=claro] body #app#app';
  const ESTILO = `${X}{min-width:0;margin:12px 0;padding:0 16px;border:1px solid var(--gf-bd);border-radius:16px;background:var(--gf-l1);color:var(--gf-tx);font-variant-numeric:tabular-nums}
${X} button,${X} input:not([type=checkbox]),${X} select{min-height:40px!important;border:1px solid var(--gf-bd)!important;border-radius:10px!important;background:var(--gf-l2)!important;color:var(--gf-tx)!important;font-size:14px!important;padding:0 14px!important;box-shadow:none!important;margin:0!important;width:auto!important}
${X} input:not([type=checkbox]),${X} select{font-size:16px!important;display:block;margin-top:4px!important;width:100%!important;max-width:220px}${X} :focus-visible{outline:2px solid var(--gf-tx)!important;outline-offset:2px}
${X} .ed-h{display:flex!important;justify-content:space-between!important;align-items:center!important;gap:12px;width:100%!important;border:0!important;background:none!important;padding:0!important;min-height:52px!important;font-size:16px!important;font-weight:650!important;text-align:left}${X} .ed-h em{display:flex;align-items:center;gap:12px;font-style:normal;font-weight:400;font-size:13px;color:var(--gf-tx2);white-space:nowrap}${X} .ed-h i{font-style:normal;font-size:20px}
${X} .ed-c{padding-bottom:12px}${X}[data-ed24=forca] .ed-esp{min-height:420px}${X} .ed-esp{min-height:120px;font-size:14px;color:var(--gf-tx2)}
${X} .ed-abas{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}${X} .ed-abas .ed-sel{background:var(--gf-ac)!important;border-color:var(--gf-ac)!important;color:var(--gf-ac-ink)!important}
${X} .ed-res{font-size:15px;line-height:1.5;margin:0 0 12px}${X} .ed-n{font-size:13px;line-height:1.5;color:var(--gf-tx2);margin:12px 0 0}${X} h4{font-size:14px!important;margin:16px 0 8px!important;color:var(--gf-tx)!important}
${X} .ed-up{color:var(--gf-up,#4ade80)!important}${X} .ed-dn{color:var(--gf-dn,#f87171)!important}${TEMA} .ed24 .ed-up{color:#0f6b3a!important}${TEMA} .ed24 .ed-dn{color:#b3261e!important}
${X} .ed-ks{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}${X} .ed-k{padding:12px;border-radius:12px;background:var(--gf-l2);min-width:0}${X} .ed-k small,${X} .ed-k span{display:block;font-size:13px;color:var(--gf-tx2)}${X} .ed-k b{display:block;font:600 20px/1.5 var(--gf-mono,monospace)}
${X} .ed-leg{display:flex;flex-wrap:wrap;gap:4px 16px;font-size:13px;color:var(--gf-tx2);margin:16px 0 8px}${X} .ed-leg i{display:inline-block;width:18px;height:3px;border-radius:2px;margin-right:6px;vertical-align:middle}${X} .ed-l50.ed-l50{background:var(--gf-tx)!important}${X} .ed-l200.ed-l200{background:#6b8fd6!important}
${X} .ed-g{display:grid;grid-template-columns:40px minmax(0,1fr);height:200px}${X} .ed-y{display:flex;flex-direction:column;justify-content:space-between;font-size:12px;color:var(--gf-tx2)}${X} .ed-g svg{width:100%;height:200px;display:block;overflow:visible}${X} .ed-g path{fill:none;vector-effect:non-scaling-stroke}${X} .ed-gr{stroke:var(--gf-bd);stroke-width:1}${X} .ed-c50{stroke:var(--gf-tx);stroke-width:2}${X} .ed-c200{stroke:#6b8fd6;stroke-width:2}${X} .ed-x{display:flex;justify-content:space-between;margin-left:40px;font-size:12px;color:var(--gf-tx2);padding-top:4px}
${X} .ed-2,${X} .ed-3{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 24px}${X} ul{list-style:none;margin:0;padding:0}
${X} .ed-set li{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr) 52px;gap:10px;align-items:center;min-height:30px;font-size:14px}${X} .ed-set span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}${X} .ed-set small{color:var(--gf-tx2)}${X} .ed-set i{height:8px;border-radius:4px;background:var(--gf-bd)!important;overflow:hidden}${X} .ed-set u{display:block;height:0;border-top:8px solid var(--gf-tx2)}${X} .ed-set b{text-align:right}
${X} .ed-tk{min-height:40px!important;border:0!important;background:none!important;padding:0!important;font-weight:700!important;text-align:left!important;justify-content:flex-start!important}
${X} .ed-mv li{display:grid;grid-template-columns:56px minmax(0,1fr) auto;gap:8px;align-items:center;font-size:14px}${X} .ed-mv span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--gf-tx2)}
${X} .ed-ck{display:flex;align-items:center;gap:8px;min-height:40px;font-size:14px;cursor:pointer}${X} .ed-ck input{width:20px!important;height:20px!important;min-height:0!important;margin:0!important;flex:none}
${X} .ed-i{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:8px 0;border-top:1px solid var(--gf-bd)}${X} .ed-i>div{min-width:0}${X} .ed-emp{margin-left:8px;font-size:14px}${X} .ed-i small{display:block;font-size:13px;line-height:1.45;color:var(--gf-tx2)}${X} .ed-i>b{text-align:right;white-space:nowrap;font-size:13px}${X} .ed-i em{display:block;font-style:normal;font-size:16px}
${X} .ed-mais{margin-top:12px!important}${X} .ed-bus{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;margin:0 0 12px}${X} .ed-f{display:block;font-size:13px;color:var(--gf-tx2);min-width:130px;margin:0 0 4px}${X} .ed-bus .ed-f{margin:0}
${X} .ed-tb{overflow-x:auto}${X} table{width:100%!important;min-width:0!important;table-layout:fixed;border-collapse:collapse;font-size:14px;margin:8px 0 0}${X} th,${X} td{padding:8px 6px!important;border-top:1px solid var(--gf-bd);text-align:right!important;background:none!important;min-width:0!important}${X} thead th{border-top:0;font-size:13px;font-weight:600;color:var(--gf-tx2)}${X} th:first-child,${X} td:first-child{text-align:left!important;padding-left:0!important;white-space:normal!important}${X} thead th{white-space:normal!important}${X} th:first-child{width:38%}${X} td small{display:block;white-space:normal!important;overflow-wrap:anywhere;font-size:12px;color:var(--gf-tx2)}
${X} .ed-hj li{border-top:1px solid var(--gf-bd)}${X} .ed-hj li:first-child{border-top:0}${X} .ed-hj button{display:flex!important;justify-content:space-between;align-items:center;gap:12px;width:100%!important;border:0!important;background:none!important;padding:8px 0!important;text-align:left!important;white-space:normal!important;line-height:1.45!important;font-weight:400!important;font-size:15px!important}${X} .ed-hj i{font-style:normal;font-size:18px;color:var(--gf-tx2)}${X}[data-ed24=hoje] .ed-esp{min-height:150px}
${X} .ed-f3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0 24px}${X} .ed-f13 .ed-tk{display:block}${X} .ed-f13 small{overflow-wrap:anywhere}${X} .ed-nm{display:block;min-height:32px;line-height:32px;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}${X} .ed-sep{height:16px}${X}[data-ed24=fun] select{max-width:300px}
@media(max-width:760px){${X} .ed-f3{grid-template-columns:minmax(0,1fr)}${X} .ed-2{grid-template-columns:minmax(0,1fr)}${X} .ed-3{grid-template-columns:minmax(0,1fr)}${X} .ed-ks{grid-template-columns:repeat(2,minmax(0,1fr))}${X}{padding:0 12px}}`;
  function css() { const d = w.document; if (d.getElementById('ed1724')) return; const s = d.createElement('style'); s.id = 'ed1724'; s.textContent = ESTILO; d.head.appendChild(s); }
  if (w.document?.addEventListener) {
    const d = w.document, foca = (k, q) => { repinta(k); if (q) d.querySelector(`[data-ed24="${k}"] ${q}`)?.focus({ preventScroll: true }); };
    /** Da Rotina para o detalhe: abre a aba certa do Mercado, com o bloco aberto e à vista. */
    const vai = (aba, bloco) => {
      if (NO_TERM) return; // o Terminal abre o comando certo (terminal-novidades-v1730.js)
      if (aba === 'fx') { w.DiarioRotas?.navigate?.('ops'); const toca = (q) => d.querySelector('#app ' + q)?.click(); w.setTimeout(() => { toca('[data-modgo=ex]'); w.setTimeout(() => toca('[data-modsub=fx]'), 150); }, 150); return; }
      S.ab[bloco] = true; guarda(); w.DiarioRotas?.navigate?.('mercado'); try { MKT.tab = aba; render(); } catch { return; } // eslint-disable-line no-undef
      w.setTimeout(() => { const el = d.querySelector(`[data-ed24="${bloco}"]`); el?.scrollIntoView({ block: 'start' }); w.scrollBy(0, -160); el?.querySelector('.ed-h')?.focus({ preventScroll: true }); }, 350);
    };
    d.addEventListener('click', (e) => {
      const b = e.target.closest?.('[data-ed24] :is([data-ed-abre],[data-ed-ins],[data-ed-etf],[data-ed-mais],[data-ed-denovo],[data-ed-caro],[data-ed-fun],[data-ed-maisred],[data-ed-maissin],[data-ed-vai])'); if (!b) return; const k = b.closest('[data-ed24]').dataset.ed24, x = b.dataset;
      if (x.edAbre) { S.ab[k] = !S.ab[k]; guarda(); if (S.ab[k]) carregar(k); foca(k, '.ed-h'); }
      else if (x.edIns) { S.ins = x.edIns; S.mais = false; foca(k, `[data-ed-ins="${S.ins}"]`); }
      else if (x.edEtf) { S.etf = x.edEtf; foca(k, `[data-ed-etf="${S.etf}"]`); }
      else if (x.edCaro) { S.caro = x.edCaro; foca(k, `[data-ed-caro="${S.caro}"]`); }
      else if (x.edFun) { S.fun = x.edFun; foca(k, `[data-ed-fun="${S.fun}"]`); }
      else if (x.edMaissin != null) { S.maisSin = true; foca(k, '.ed-h'); }
      else if (x.edVai) vai(x.edVai, x.edBloco);
      else if (x.edMaisred != null) { S.maisRed = true; foca(k, '.ed-h'); }
      else if (x.edDenovo) { EM[k] = 0; ERRO[k] = ''; carregar(k); foca(k, '.ed-h'); }
      else { S.mais = true; foca(k, '.ed-ck input'); }
    });
    d.addEventListener('change', (e) => { const t = e.target; if (!t.closest?.('[data-ed24]')) return; if (t.matches('[data-ed-fundos]')) { S.fundos = t.checked; foca('ins', '[data-ed-fundos]'); } else if (t.id === 'ed-fundo') { S.fundo = t.value; foca('fun', '#ed-fundo'); } else if (t.id === 'ed-a' || t.id === 'ed-b' || t.id === 'ed-g') { S[{ 'ed-a': 'a', 'ed-b': 'b', 'ed-g': 'grupo' }[t.id]] = t.value; foca('etf', '#' + t.id); } });
    d.addEventListener('submit', (e) => { if (!e.target.matches?.('[data-ed-form]')) return; e.preventDefault(); const v = e.target.querySelector('input').value.toUpperCase().trim().replace(/-/g, '.'); if (!v) return; S.tk = v; guarda(); foca('etf', '#ed-tk'); });
    if (w.TraderUI?.onRender) w.TraderUI.onRender('eua-por-dentro-v1724', montar);
    d.addEventListener('diario:render', montar); w.addEventListener?.('diario:render', montar);
  }
  return Object.freeze({ resumoForca, listaInsiders, etfsDe, iguais, doAtivo, pintarFicha, carregar, montar, janela, TIT, _estado: S, _dados: D });
});
;
