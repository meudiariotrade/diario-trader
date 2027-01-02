/* v1846 — Análises salvas da Áurea (DiarioAnalisesSalvas): guardar, baixar em PDF e conferir depois se o alvo chegou.
 * Pedido do dono (02/01/2027). A conversa continua efêmera: só entra aqui o que ele manda salvar, sem a pergunta.
 * Guarda em S.ana (diário dele, sincroniza entre os aparelhos; merge em mergeInV1427). A conta é de acompanha-analise-v1846.js.
 * Rede: só ao abrir a lista ou a Áurea, com análise em aberto, pelos candles que o Terminal já guarda. Sem timer.
 * Aviso no celular: npComTurno leva `ana` (só níveis das abertas) e o servidor confere uma vez por dia (avisos-vivos.ts). */
;(function (root, factory) { const api = factory(root); if (typeof module === 'object' && module.exports) module.exports = api; else { root.DiarioAnalisesSalvas = api; api.ligar(); } })(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const MAX = 100, MAX_AVISO = 10, DIAS_AVISO = 180;
  const AC = () => w.DiarioAcompanhaAnalise || (typeof require === 'function' ? require('./acompanha-analise-v1846.js') : null), LT = () => w.DiarioLeituraTecnica || (typeof require === 'function' ? require('./leitura-tecnica-v1845.js') : null);
  const st = () => (typeof S !== 'undefined' ? S : w.S), E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dd = (s) => String(s).slice(8, 10) + '/' + String(s).slice(5, 7) + '/' + String(s).slice(0, 4), f2 = (v) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), hojeBr = (ms = Date.now()) => new Date(ms - 3 * 36e5).toISOString().slice(0, 10);
  const txt = (s, n) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, n) : ''), avisa = (m) => { try { if (typeof toast === 'function') toast(m); } catch {} }, din = (r, v) => r.moeda + ' ' + f2(v);

  /** Texto da resposta da Áurea que vai junto (chat ou Conselho). Nunca a pergunta. */
  function textoDe(r) {
    if (!r) return null; const P = [], poe = (t, n = 1200) => { const x = txt(t, n); if (x && !P.includes(x)) P.push(x); };
    if (r.pareceres || r.sintese_aurea) { poe(r.sintese_aurea, 1800); for (const p of (r.pareceres || []).slice(0, 6)) poe((p.especialista || p.id || '') + ': ' + txt(p.leitura, 700), 800); }
    else { poe(r.resposta_direta, 800); poe(r.resumo); for (const x of [].concat(r.explicacao || []).slice(0, 6)) poe(x); for (const v of (r.visoes || []).slice(0, 6)) poe((v.escola || '') + ': ' + txt(v.argumento, 700), 800); }
    const obs = [].concat(r.o_que_observar || []).map((x) => txt(x, 300)).filter(Boolean).slice(0, 6); return P.length || obs.length ? { p: P.slice(0, 9), obs } : null;
  }
  /** Leitura técnica + resposta → registro compacto. Puro. */
  function montar({ l, j }, resp, agora = Date.now()) {
    const f = LT().frases(l), p = l.pivo, al = p ? p.alvos.map((a) => a.preco) : [];
    return { id: 'an' + l.ticker + l.data, u: agora, em: new Date(agora).toISOString(), dia: l.data, tk: l.ticker, moeda: l.moeda, px: l.preco, lado: p ? p.lado : null, g: p ? p.gatilho : null, s: p ? p.stop : null, al, ok: p ? p.alvos.filter((a) => a.atingido).length : 0, acionado: p ? p.estado !== 'armado' : false,
      tit: f.titulo, lin: f.linhas, conf: f.confirma, inv: f.invalida, j: j ? j.titulo + '. ' + j.frase : '', txt: textoDe(resp), r: null };
  }
  const lista = () => [...(st()?.ana || [])].sort((a, b) => String(b.em).localeCompare(String(a.em)));
  const grava = () => { try { if (typeof save === 'function') save(); } catch (x) { console.error(x); } try { clearTimeout(grava.t); grava.t = setTimeout(() => typeof turnoPushSync === 'function' && turnoPushSync(!1), 5e3); } catch {} };
  function salvar(x, resp) {
    const s = st(); if (!s) return null; const r = montar(x, resp), v = (s.ana ||= []).find((y) => y.id === r.id); if (v) { if (r.txt) v.txt = r.txt; v.u = r.u; grava(); return v; }
    s.ana = [...s.ana, r]; if (s.del) delete s.del[r.id]; while (s.ana.length > MAX) { const o = [...s.ana].sort((a, b) => (b.r?.final ? 1 : 0) - (a.r?.final ? 1 : 0) || String(a.em).localeCompare(String(b.em)))[0]; s.ana = s.ana.filter((y) => y !== o); (s.del ??= {})[o.id] = Date.now(); } grava(); return r;
  }
  function excluir(id) { const s = st(); if (!s) return; s.ana = (s.ana || []).filter((x) => x.id !== id); (s.del ??= {})[id] = Date.now(); grava(); }

  let conferindo = null, ultima = 0;
  /** Confere as abertas com os candles do app. Encerrada não é refeita. */
  function conferir(forcar) {
    if (conferindo) return conferindo; const T = w.TRM, ab = lista().filter((r) => !r.r?.final); if (!T?.trCandles || !ab.length || (!forcar && Date.now() - ultima < 30 * 6e4)) return Promise.resolve(false);
    ultima = Date.now(); return (conferindo = (async () => {
      let mudou = false; const P = new Map();
      for (const r of ab) { if (!P.has(r.tk)) { if (P.size >= 12) continue; P.set(r.tk, Promise.race([T.trCandles(r.tk, '1d'), new Promise((k) => setTimeout(() => k(null), 9000))]).catch(() => null)); } const c = await P.get(r.tk), n = AC().acompanhar(r, c?.candles), v = st()?.ana?.find((x) => x.id === r.id); if (!n || !v || JSON.stringify(n) === JSON.stringify(v.r)) continue; const nova = n.estado !== v.r?.estado || n.n !== v.r?.n; v.r = n; if (nova) v.u = Date.now(); mudou = true; }
      if (mudou) { try { if (typeof save === 'function') save(); } catch {} } return mudou;
    })().finally(() => { conferindo = null; }));
  }
  /** Placar: só as que acionaram e já acabaram ou chegaram a algum alvo novo. */
  function placar(L = lista()) { const c = L.filter((r) => r.r && r.lado && (r.r.final || r.r.alvos.length) && r.r.estado !== 'invalidado'), a = c.filter((r) => r.r.alvos.length).length; return { salvas: L.length, conferidas: c.length, alvo: a, stop: c.length - a, naoAcionou: L.filter((r) => r.r?.estado === 'invalidado').length }; }

  const situacao = (r) => r.r || { titulo: r.lado ? (r.acionado ? 'Em acompanhamento' : 'Ainda não acionou') : 'Sem pivô para conferir', frase: 'Análise de ' + dd(r.dia) + '.', alvos: [] };
  const bt = (at, id, t) => `<button type="button" ${at}="${E(id)}" style="min-height:40px;padding:8px 14px;border-radius:10px;border:1px solid var(--gf-bd);background:var(--gf-l3);color:var(--gf-tx);font:inherit;font-weight:600;cursor:pointer">${t}</button>`;
  /* A leitura do cartão fica na memória até o toque; some com a conversa. */
  const CART = new Map(); let seq = 0;
  function botoes(x, resp) {
    if (!x?.l) return ''; const id = 'an' + x.l.ticker + x.l.data; let k = [...CART].find(([, v]) => v.x === x)?.[0]; if (!k) { k = 'c' + ++seq; CART.set(k, { x, resp }); if (CART.size > 60) CART.delete(CART.keys().next().value); }
    const tem = (st()?.ana || []).some((r) => r.id === id); return `<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px">${tem ? '<span role="note" style="align-self:center;color:var(--gf-tx2)">✓ Salva na Áurea</span>' : bt('data-ana-salvar', k, 'Salvar e acompanhar')}${bt('data-ana-pdf', k, 'Baixar PDF')}</div>`;
  }
  function item(r) {
    const s = situacao(r), al = r.al.map((v, i) => { const h = s.alvos.find((a) => a.nome === AC().NOMES[i]); return `<li>Alvo ${AC().NOMES[i]}: ${E(din(r, v))} · ${h ? 'chegou em ' + dd(h.d) : i < r.ok ? 'já tinha chegado antes' : 'não chegou'}</li>`; }).join('');
    return `<section data-ana-item="${E(r.id)}" aria-label="Análise de ${E(r.tk)}" style="margin:10px 0;padding:12px;border:1px solid var(--gf-bd);border-radius:12px;background:var(--gf-l2);color:var(--gf-tx);font-size:14px;line-height:1.5;font-variant-numeric:tabular-nums"><div style="font-weight:600">${E(r.tk)} · ${E(s.titulo)}</div><div>${E(s.frase)}</div><div style="font-size:12px;color:var(--gf-tx2);margin-top:4px">Análise de ${dd(r.dia)} a ${E(din(r, r.px))}${r.lado ? ' · pivô de ' + r.lado : ''}</div>
<details style="margin-top:6px"><summary style="min-height:40px;display:flex;align-items:center;cursor:pointer">Ver a análise salva</summary><p style="margin:4px 0">${E(r.tit)}</p>${r.j ? `<p style="margin:4px 0">${E(r.j)}</p>` : ''}${r.lado ? `<ul style="margin:0;padding-left:18px"><li>Gatilho: ${E(din(r, r.g))}</li><li>Stop: ${E(din(r, r.s))}</li>${al}</ul>` : ''}${r.txt ? `<p style="margin:8px 0 4px"><b>Texto da Áurea (IA)</b></p>${r.txt.p.map((x) => `<p style="margin:4px 0">${E(x)}</p>`).join('')}` : ''}</details><div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">${bt('data-ana-baixar', r.id, 'Baixar PDF')}${bt('data-ana-excluir', r.id, 'Excluir')}</div></section>`;
  }
  function htmlLista(filtro) {
    const T = lista(), L = filtro ? T.filter((r) => r.tk === filtro) : T, p = placar(T); if (!T.length) return '<div data-ana-lista><p>Nenhuma análise salva ainda. Peça uma análise (ex.: “Analise VALE3”) e toque em Salvar e acompanhar.</p></div>';
    return `<div data-ana-lista><p>${p.conferidas ? `Até agora: ${p.alvo} ${p.alvo === 1 ? 'chegou' : 'chegaram'} a pelo menos um alvo, ${p.stop} ${p.stop === 1 ? 'foi' : 'foram'} direto ao stop${p.naoAcionou ? ` e ${p.naoAcionou} não ${p.naoAcionou === 1 ? 'acionou' : 'acionaram'}` : ''}.${p.conferidas < 20 ? ' Ainda são poucas para tirar conclusão.' : ''}` : 'Nenhuma com resultado ainda: nem alvo nem stop.'}</p>${L.length ? L.map(item).join('') : `<p>Nenhuma análise salva de ${E(filtro)}.</p>`}</div>`;
  }
  /** Na abertura da Áurea, com a conversa vazia. */
  function resumoVazio() {
    const L = lista(); if (!L.length) return ''; const n = L.filter((r) => r.r && (r.r.final || r.r.alvos.length)).sort((a, b) => String(b.r.evento).localeCompare(String(a.r.evento))).slice(0, 3);
    return `<div data-ana-resumo style="margin-top:12px;text-align:left"><b>Análises salvas (${L.length})</b>${n.map((r) => `<p style="margin:4px 0">${E(r.tk)}: ${E(r.r.titulo)}.</p>`).join('') || '<p style="margin:4px 0">Nenhuma chegou a alvo ou stop ainda.</p>'}${bt('data-ana-abrir', '1', 'Ver todas')}</div>`;
  }
  /** "minhas análises salvas", "a análise da VALE3 bateu o alvo?" → {tk}. null quando não é sobre isso. */
  function interpretar(q) {
    const s = String(q || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); if (!/\banalises?\b/.test(s) || !/\b(salvas?|guardadas?|salvei|salvou)\b|\banalises?\b.*\b(bateu|bateram|atingiu|atingiram|concluiu|concluiram|chegou|chegaram|acertou|acertaram|deu certo|deram certo)\b/.test(s)) return null;
    return { tk: (String(q).toUpperCase().match(/\b[A-Z]{4}\d{1,2}\b/) || [])[0] || null };
  }
  /** O que vai para o aviso do celular: só níveis, só as abertas dos últimos 180 dias. */
  const paraAviso = (L = lista(), hoje = hojeBr()) => L.filter((r) => r.lado && !r.r?.final && (Date.parse(hoje) - Date.parse(r.dia)) / 864e5 <= DIAS_AVISO).slice(0, MAX_AVISO).map((r) => ({ id: r.id, a: r.tk, em: r.em.slice(0, 10), dia: r.dia, px: r.px, lado: r.lado, g: r.g, s: r.s, al: r.al, ok: r.ok, acionado: r.acionado }));

  /* ---------- PDF ---------- */
  function grafico(r, rows) {
    const V = (rows || []).slice(-110).map((x) => ({ t: (x[0] < 1e12 ? x[0] * 1000 : x[0]), o: +x[1], h: +x[2], l: +x[3], c: +x[4] })).filter((x) => x.h > 0); if (V.length < 20) return null;
    const c = document.createElement('canvas'), W = (c.width = 1400), H = (c.height = 620), g = c.getContext('2d'), N = r.lado ? [['Gatilho', r.g, '#1F2430'], ['Stop', r.s, '#A33A35'], ...r.al.map((v, i) => ['Alvo ' + AC().NOMES[i], v, '#2E7D4F'])] : []; if (!g) return null;
    const hi = Math.max(...V.map((x) => x.h), ...N.map((n) => n[1])), lo = Math.min(...V.map((x) => x.l), ...N.map((n) => n[1])), m = (hi - lo) * 0.05 || 1, y = (v) => 20 + ((hi + m - v) / (hi - lo + 2 * m)) * (H - 70), larg = W - 300, x = (i) => 20 + ((i + 0.5) / V.length) * (larg - 30), b = Math.max(3, (larg / V.length) * 0.6);
    g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, W, H); V.forEach((k, i) => { const up = k.c >= k.o; g.strokeStyle = g.fillStyle = up ? '#2E7D4F' : '#A33A35'; g.lineWidth = 2; g.beginPath(); g.moveTo(x(i), y(k.h)); g.lineTo(x(i), y(k.l)); g.stroke(); g.fillRect(x(i) - b / 2, Math.min(y(k.o), y(k.c)), b, Math.max(2, Math.abs(y(k.o) - y(k.c)))); });
    const iA = V.findIndex((k) => hojeBr(k.t) === r.dia); if (iA >= 0 && iA < V.length - 1) { g.strokeStyle = '#B08D3C'; g.setLineDash([6, 6]); g.beginPath(); g.moveTo(x(iA), 10); g.lineTo(x(iA), H - 45); g.stroke(); g.setLineDash([]); }
    g.font = '600 22px sans-serif'; const R = N.map((n) => ({ n, y: y(n[1]), ty: y(n[1]) })).sort((a, z) => a.y - z.y); R.forEach((q, i) => { if (i && q.ty < R[i - 1].ty + 27) q.ty = R[i - 1].ty + 27; }); const ex = Math.max(0, (R.at(-1)?.ty || 0) - (H - 50)); if (ex) for (let i = R.length - 1, t = H - 50; i >= 0; i--, t -= 27) if (R[i].ty > t) R[i].ty = t; else break;
    for (const q of R) { g.strokeStyle = g.fillStyle = q.n[2]; g.lineWidth = 2; g.setLineDash([10, 6]); g.beginPath(); g.moveTo(20, q.y); g.lineTo(larg, q.y); g.stroke(); g.setLineDash([]); g.beginPath(); g.moveTo(larg, q.y); g.lineTo(larg + 14, q.ty); g.stroke(); g.fillText(q.n[0] + '  ' + f2(q.n[1]), larg + 20, q.ty + 7); }
    g.fillStyle = '#5F6673'; g.font = '20px sans-serif'; [0, Math.floor(V.length / 2), V.length - 1].forEach((i) => { const t = dd(hojeBr(V[i].t)); g.fillText(t, Math.min(Math.max(20, x(i) - 55), larg - 110), H - 14); }); return c.toDataURL('image/png');
  }
  async function pdf(r, rows) {
    const load = (f) => (w.DiarioChunks?.load ? w.DiarioChunks.load(f) : new Promise((ok, no) => { const s = document.createElement('script'); s.src = f; s.onload = ok; s.onerror = () => no(Error('Motor PDF indisponível')); document.head.appendChild(s); })); if (!w.PDFLib) await load('pdf-lib.min.js'); if (!w.fontkit) await load('fontkit.umd.min.js');
    const P = w.PDFLib, doc = await P.PDFDocument.create(); doc.registerFontkit(w.fontkit); const [sans, bold, serif] = await Promise.all(['pdf-sans.ttf', 'pdf-sans-bold.ttf', 'pdf-serif-bold.ttf'].map(async (f) => { const x = await fetch(f, { cache: 'force-cache' }); if (!x.ok) throw Error('Fonte do PDF indisponível'); return doc.embedFont(new Uint8Array(await x.arrayBuffer()), { subset: true }); }));
    doc.setTitle('Análise de ' + r.tk); const K = w.DiarioPDFKit.criar(doc, P, { sans, bold, serif }, { kicker: 'ÁUREA  /  ANÁLISE' }), s = situacao(r), cf = r.r?.pregoes > 0, pc = (v) => { const x = (v / r.px - 1) * 100; return (x >= 0 ? '+' : '−') + Math.abs(x).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%'; };
    K.pagina('Análise de ' + r.tk, `Gráfico fechado em ${dd(r.dia)}, a ${din(r, r.px)}  ·  PDF gerado em ${dd(hojeBr())}`); K.destaque('Leitura do gráfico', r.tit); if (r.j) K.destaque('Empresa e gráfico', r.j);
    if (r.r && r.r.pregoes > 0) { K.secao('O que aconteceu depois'); K.destaque(s.titulo, s.frase, r.r.alvos.length ? 'green' : r.r.estado === 'stop' ? 'red' : 'gold'); }
    const img = grafico(r, rows); if (img) { const i = await doc.embedPng(img); K.imagem(i, 509, 225, 'Candles diários. Linha dourada: dia da análise. Linhas tracejadas: gatilho, stop e alvos.'); }
    if (r.lado) { K.secao('Níveis do pivô de ' + r.lado); K.tabela(['Nível', 'Preço', 'Distância', 'Situação'], [[r.acionado ? 'Gatilho (já acionado)' : 'Gatilho', din(r, r.g), pc(r.g), r.acionado ? 'acionado antes' : r.r?.acionou ? 'acionou em ' + dd(r.r.acionou) : cf ? 'não acionou' : '—'], ['Stop', din(r, r.s), pc(r.s), r.r?.stop ? 'bateu em ' + dd(r.r.stop) : cf ? 'não bateu' : '—'], ...r.al.map((v, i) => { const h = s.alvos.find((a) => a.nome === AC().NOMES[i]); return ['Alvo ' + AC().NOMES[i], din(r, v), pc(v), h ? 'chegou em ' + dd(h.d) : i < r.ok ? 'já tinha chegado' : cf ? 'não chegou' : '—']; })]); }
    K.secao('O que confirma e o que invalida'); K.lista(['Confirma: ' + r.conf, ...(r.inv ? ['Invalida: ' + r.inv] : [])]); K.secao('Leitura completa'); K.lista(r.lin);
    if (r.txt) { K.secao('Texto da Áurea (gerado por IA)'); for (const x of r.txt.p) K.paragrafo(x); if (r.txt.obs.length) K.lista(r.txt.obs); } K.paragrafo('Alvo é projeção de Fibonacci, não previsão. Os níveis são conta do app com candles fechados.', { size: 7.8, color: K.C?.muted }); K.rodapes(0);
    const bytes = await doc.save(); return { blob: new Blob([bytes], { type: 'application/pdf' }), name: `analise-${r.tk}-${r.dia}.pdf`, pages: doc.getPageCount() };
  }
  async function baixar(r, botao) {
    const tk = w.DiarioPDFiOS?.prepare?.() || null; if (botao) { botao.disabled = true; botao.textContent = 'Montando…'; }
    try { let c = null; try { c = await Promise.race([w.TRM?.trCandles?.(r.tk, '1d'), new Promise((k) => setTimeout(() => k(null), 6000))]); } catch {} if (c?.candles && !r.r?.final) { const n = AC().acompanhar(r, c.candles); if (n) r.r = n; } const x = await pdf(r, c?.candles), res = await w.DiarioPDFiOS.deliver(x, 'Análise de ' + r.tk, tk); return res; }
    catch (x) { tk?.close?.(); console.error(x); avisa('Não consegui montar o PDF. Tente de novo.'); return null; } finally { if (botao) { botao.disabled = false; botao.textContent = 'Baixar PDF'; } }
  }
  const pinta = () => { try { if (typeof ecoPaint === 'function') ecoPaint(); } catch {} };
  function abrir(tk, q) { if (typeof ECO === 'undefined') return; ECO.err = ''; ECO.l = ECO.l.filter((m) => !m.r?.analises_salvas_v1846); ECO.l.push({ id: Date.now().toString(36), q: q || 'Minhas análises salvas', em: new Date().toISOString(), r: { titulo: 'Análises salvas', confianca: 'alta', analises_salvas_v1846: { tk: tk || null } }, por: 'analises-salvas', modo: 'objetivo', tickers: [], privado: true, livros: false }); pinta(); conferir(true).then((m) => m && pinta()); }
  function ligar() {
    document.addEventListener('click', (e) => {
      const b = e.target.closest?.('[data-ana-salvar],[data-ana-pdf],[data-ana-baixar],[data-ana-excluir],[data-ana-abrir]'); if (!b) return; const d = b.dataset, c = CART.get(d.anaSalvar || d.anaPdf);
      if (d.anaAbrir) return abrir(); if (d.anaBaixar) { const r = lista().find((x) => x.id === d.anaBaixar); if (r) void baixar(r, b); return; }
      if (d.anaExcluir) { const r = lista().find((x) => x.id === d.anaExcluir); if (r && confirm(`Excluir a análise de ${r.tk} de ${dd(r.dia)}?`)) { excluir(r.id); pinta(); document.querySelector(`[data-ana-item="${CSS.escape(r.id)}"]`)?.remove(); } return; }
      if (!c) { avisa('Peça a análise de novo para salvar.'); return; } const r = salvar(c.x, c.resp); if (!r) return; document.querySelectorAll(`[data-ana-salvar="${d.anaSalvar || d.anaPdf}"]`).forEach((x) => { x.outerHTML = '<span role="note" style="align-self:center;color:var(--gf-tx2)">✓ Salva na Áurea</span>'; });
      if (d.anaPdf) void baixar(r, b); else avisa('Análise salva. A Áurea acompanha os alvos.');
    });
  }
  return Object.freeze({ montar, salvar, excluir, lista, conferir, placar, botoes, htmlLista, resumoVazio, interpretar, paraAviso, pdf, abrir, ligar });
});
