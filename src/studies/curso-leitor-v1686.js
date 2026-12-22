/* v1686 — Leitor dos cursos completos: texto, gráficos em SVG, exemplos, exercícios e provas.
 * O conteúdo mora em cursos/<id>/*.md e vira src/studies/cursos/<id>.json (scripts/gerar-cursos.cjs).
 * O arquivo só é baixado quando a pessoa abre o curso; depois fica guardado para ler sem internet. */
;(function (w, factory) {
  const api = factory(w); if (typeof module === 'object' && module.exports) module.exports = api; else w.DiarioCursos = api;
})(typeof window === 'undefined' ? globalThis : window, function (w) {
  'use strict';
  const CURSOS = { tecnica: { nome: 'Análise técnica', arq: './src/studies/cursos/tecnica.json', pdf: './src/studies/cursos/analise-tecnica.pdf' } }, MINIMO = 70, CACHE = 'diario-cursos-v1686';
  const BT = 'style="background:var(--gf-ac,#f3f2ee)!important;color:var(--gf-ac-ink,#17181b)!important;-webkit-text-fill-color:var(--gf-ac-ink,#17181b)!important"';
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rico = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  const dec = (v) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(v) ? 0 : 2 });

  /* ---------- gráfico ---------- */
  const media = (c, n) => c.map((_, i) => (i < n - 1 ? null : c.slice(i - n + 1, i + 1).reduce((a, b) => a + b, 0) / n));
  function rsi(c, n = 14) { let g = 0, l = 0; return c.map((x, i) => { if (!i) return null; const d = x - c[i - 1], u = Math.max(d, 0), q = Math.max(-d, 0); if (i <= n) { g += u / n; l += q / n; } else { g = (g * (n - 1) + u) / n; l = (l * (n - 1) + q) / n; } return i < n ? null : l ? 100 - 100 / (1 + g / l) : 100; }); }
  const obv = (k) => { let s = 0; return k.map((x, i) => { if (i) s += Math.sign(x[4] - k[i - 1][4]) * x[5]; return s; }); };
  /** g = { t, k:[[rótulo,a,m,n,f,v]], m, n, z, mm:{período:[...]}, rsi:[...], obv:[...] } */
  function svg(g) {
    const W = 640, H = 300, R = 84, T = 26, B = 24, painel = g.rsi || g.obv, HP = painel ? 90 : 0, k = g.k, niveis = g.n || [], zonas = g.z || [];
    const vals = k.flatMap((x) => [x[2], x[3]]).concat(niveis.map((n) => n[0]), zonas.flat()); let mn = Math.min(...vals), mx = Math.max(...vals); const f0 = mx - mn || 1; mn -= f0 * 0.07; mx += f0 * 0.09;
    const pw = (W - R) / k.length, x = (i) => pw * (i + 0.5), y = (p) => T + (H - T - B) * (1 - (p - mn) / (mx - mn)), cw = Math.max(1.6, Math.min(9, pw * 0.66)), n1 = (v) => v.toFixed(1);
    let o = '';
    for (const [a, b] of zonas) o += `<rect class="cg-z" x="0" y="${n1(y(b))}" width="${W - R}" height="${n1(y(a) - y(b))}"/>`;
    const ys = niveis.map((n, i) => [y(n[0]), i]).sort((a, b) => a[0] - b[0]); for (let i = 1; i < ys.length; i++) if (ys[i][0] - ys[i - 1][0] < 13) ys[i][0] = ys[i - 1][0] + 13;
    const ty = {}; ys.forEach(([v, i]) => { ty[i] = v; });
    niveis.forEach(([p, t], i) => { o += `<line class="cg-n" x1="0" x2="${W - R}" y1="${n1(y(p))}" y2="${n1(y(p))}"/>`; const ps = quebra(t, 11); ps.forEach((s, j) => { o += `<text class="cg-nt" x="${W - R + 5}" y="${n1(ty[i] + 4 + j * 12)}">${esc(s)}</text>`; }); });
    k.forEach((c, i) => { const s = c[4] >= c[1], a = y(Math.max(c[1], c[4])), h = Math.max(1, Math.abs(y(c[1]) - y(c[4]))); o += `<g class="${s ? 'cg-a' : 'cg-b'}"><line x1="${n1(x(i))}" x2="${n1(x(i))}" y1="${n1(y(c[2]))}" y2="${n1(y(c[3]))}"/><rect x="${n1(x(i) - cw / 2)}" y="${n1(a)}" width="${n1(cw)}" height="${n1(h)}"/></g>`; });
    Object.entries(g.mm || {}).forEach(([p, v], j) => { o += `<path class="cg-m cg-m${j}" d="${linha(v, x, y)}"/>`; });
    for (const [i, p, t, cima] of g.m || []) { const px = x(i), py = y(p), larg = t.length * 6.4, ax = Math.max(larg / 2 + 2, Math.min(W - R - larg / 2 - 2, px)); o += `<circle class="cg-p" cx="${n1(px)}" cy="${n1(py)}" r="3"/><text class="cg-t" x="${n1(ax)}" y="${n1(cima ? py - 9 : py + 18)}" text-anchor="middle">${esc(t)}</text>`; }
    const passo = Math.ceil(k.length / 5); if (k[0][0]) for (let i = Math.floor(passo / 2); i < k.length; i += passo) o += `<text class="cg-x" x="${n1(x(i))}" y="${H - 6}" text-anchor="middle">${esc(k[i][0])}</text>`;
    if (painel) {
      const v = g.rsi || g.obv, ok = v.filter((z) => z !== null), a = g.rsi ? 0 : Math.min(...ok), b = g.rsi ? 100 : Math.max(...ok), yy = (q) => H + 14 + (HP - 22) * (1 - (q - a) / (b - a || 1));
      o += `<line class="cg-e" x1="0" x2="${W}" y1="${H + 2}" y2="${H + 2}"/>`; if (g.rsi) for (const q of [30, 70]) o += `<line class="cg-n" x1="0" x2="${W - R}" y1="${n1(yy(q))}" y2="${n1(yy(q))}"/><text class="cg-nt" x="${W - R + 5}" y="${n1(yy(q) + 4)}">${q}</text>`;
      o += `<path class="cg-m cg-m0" d="${linha(v, x, yy)}"/><text class="cg-nt" x="${W - R + 5}" y="${g.rsi ? n1(yy(50) + 4) : n1(H + 46)}">${g.rsi ? 'RSI 14' : 'OBV'}</text>`;
    }
    const leg = Object.keys(g.mm || {}).map((p, j) => `<span><i class="cg-l${j}"></i>Média de ${p}</span>`).join('');
    return `<figure class="cg"><svg viewBox="0 0 ${W} ${H + HP}" role="img" data-gp-off="1" aria-label="${esc(g.t + '. ' + (g.m || []).map((q) => q[2]).join(', '))}">${o}</svg>${leg ? `<div class="cg-leg">${leg}</div>` : ''}<figcaption>${esc(g.t)}. <span>${g.real ? 'Pregões reais, B3 (COTAHIST), sem ajuste de proventos.' : 'Desenho didático, não é um ativo real.'}</span></figcaption></figure>`;
  }
  const linha = (v, x, y) => { let d = '', on = false; v.forEach((q, i) => { if (q === null) { on = false; return; } d += (on ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(q).toFixed(1); on = true; }); return d; };
  function quebra(t, n) { const o = ['']; for (const p of String(t).split(' ')) { if ((o.at(-1) + ' ' + p).trim().length > n && o.at(-1)) o.push(p); else o[o.length - 1] = (o.at(-1) + ' ' + p).trim(); } return o; }

  /* ---------- texto ---------- */
  function bloco(b, c) {
    if (b.p) return '<p>' + rico(b.p) + '</p>';
    if (b.ul) return '<ul>' + b.ul.map((i) => '<li>' + rico(i) + '</li>').join('') + '</ul>';
    if (b.ol) return '<ol>' + b.ol.map((i) => '<li>' + rico(i) + '</li>').join('') + '</ol>';
    if (b.f) return '<div class="cap-formula">' + b.f.map(esc).join('<br>') + '</div>';
    if (b.av) return '<p class="cg-av">' + rico(b.av) + '</p>';
    if (b.h) return '<h4>' + rico(b.h) + '</h4>';
    if (b.r) return '<p class="cap-res">' + rico(b.r) + '</p>';
    if (b.g) return c.graficos[b.g] ? svg(c.graficos[b.g]) : '';
    if (b.tb) return '<div class="cap-tab" role="table" style="--cols:' + b.tb[0].length + '">' + b.tb.map((l, i) => '<div class="cap-tr' + (i ? '' : ' cap-th') + '" role="row">' + l.map((v) => '<span role="' + (i ? 'cell' : 'columnheader') + '">' + rico(v) + '</span>').join('') + '</div>').join('') + '</div>';
    if (b.q) return '<details><summary>' + rico(b.q) + '</summary><p>' + rico(b.a) + '</p></details>';
    return '';
  }
  function capitulo(curso, id) {
    const c = dados[curso], a = c?.capitulos.find((q) => q.id === id); if (!a) return '';
    css();
    return '<div class="cap1667 cg-cap" data-capitulo="' + esc(id) + '"><div class="cap-box"><div class="cap-meta"><span>Capítulo ' + a.n + ' de ' + c.capitulos.length + '</span><span>Estudo: ' + esc(a.horas) + '</span><span>' + a.paginas + ' páginas</span></div><h4>Ao terminar, você vai saber</h4><ul>' + a.obj.map((o) => '<li>' + rico(o) + '</li>').join('') + '</ul><h4>Antes deste capítulo</h4><p>' + rico(a.pre) + '</p></div>' +
      a.secoes.map((s) => '<section><h3>' + esc(s.t) + '</h3>' + s.b.map((b) => bloco(b, c)).join('') + '</section>').join('') + provas(curso, a.n) + '</div>';
  }

  /* ---------- provas ---------- */
  const chave = (dono) => 'diario-cursos-v1686:' + encodeURIComponent(String(dono || 'local'));
  function notas(dono) { try { return JSON.parse(w.localStorage.getItem(chave(dono)) || '{}') || {}; } catch { return {}; } }
  function gravar(dono, curso, prova, nota) { const n = notas(dono), c = (n[curso] = n[curso] || {}); c[prova] = Math.max(nota, c[prova] || 0); try { w.localStorage.setItem(chave(dono), JSON.stringify(n)); } catch {} return c[prova]; }
  const corrigir = (p, resp) => { const certas = p.q.filter((q, i) => resp[i] === q.c).length; return { certas, total: p.q.length, nota: Math.round((certas / p.q.length) * 100), passou: Math.round((certas / p.q.length) * 100) >= MINIMO }; };
  const dono = () => (typeof SESS !== 'undefined' && SESS?.uid ? String(SESS.uid) : 'local'); // eslint-disable-line no-undef
  function provas(curso, n) {
    const c = dados[curso], mod = c.provas.filter((p) => p.apos === n), nt = notas(dono())[curso] || {}; if (!mod.length) return '';
    return mod.map((p) => { const falta = p.id === 'final' ? c.provas.filter((q) => q.id !== 'final' && !((nt[q.id] || 0) >= MINIMO)).length : 0;
      return '<section class="cg-prova" data-prova="' + p.id + '" data-curso="' + curso + '"><h3>' + esc(p.t) + '</h3><p>' + esc(p.sub) + '. ' + p.q.length + ' questões, aprovação com ' + MINIMO + '%.' + (nt[p.id] !== undefined ? ' Sua melhor nota: <b>' + nt[p.id] + '%</b>.' : '') + '</p>' + (falta ? '<p class="cg-av">Falta passar em ' + falta + (falta === 1 ? ' prova de módulo' : ' provas de módulo') + ' para liberar a prova final.</p>' : '<button type="button" class="cg-bt" ' + BT + ' data-prova-abrir="1">' + (nt[p.id] !== undefined ? 'Refazer a prova' : 'Fazer a prova') + '</button>') + '</section>'; }).join('');
  }
  function abrirProva(sec) {
    const p = dados[sec.dataset.curso].provas.find((q) => q.id === sec.dataset.prova);
    sec.innerHTML = '<h3 tabindex="-1">' + esc(p.t) + '</h3><form>' + p.q.map((q, i) => '<fieldset><legend>' + (i + 1) + '. ' + rico(q.q) + '</legend>' + q.o.map((o, j) => '<label><input type="radio" name="q' + i + '" value="' + j + '"><span>' + rico(o) + '</span></label>').join('') + '<div class="cg-rs" hidden></div></fieldset>').join('') + '<p class="cg-msg" role="status"></p><button type="submit" class="cg-bt" ' + BT + '>Corrigir</button></form>';
    sec.querySelector('h3').focus();
  }
  function enviarProva(form) {
    const sec = form.closest('[data-prova]'), cur = sec.dataset.curso, p = dados[cur].provas.find((q) => q.id === sec.dataset.prova), resp = p.q.map((_, i) => { const e = form.querySelector('input[name=q' + i + ']:checked'); return e ? +e.value : null; }), vazias = resp.filter((r) => r === null).length, msg = form.querySelector('.cg-msg');
    if (vazias) { msg.textContent = 'Faltam ' + vazias + (vazias === 1 ? ' questão.' : ' questões.'); form.querySelectorAll('fieldset')[resp.indexOf(null)].scrollIntoView({ block: 'center' }); return; }
    const r = corrigir(p, resp); gravar(dono(), cur, p.id, r.nota);
    form.querySelectorAll('fieldset').forEach((f, i) => { const q = p.q[i], ok = resp[i] === q.c, d = f.querySelector('.cg-rs'); f.classList.add(ok ? 'ok' : 'nao'); d.hidden = false; d.innerHTML = '<b>' + (ok ? 'Certa.' : 'Errada. Resposta: ' + rico(q.o[q.c]) + '.') + '</b> ' + rico(q.e); f.querySelectorAll('input').forEach((x) => { x.disabled = true; }); });
    msg.innerHTML = '<b>' + r.certas + ' de ' + r.total + ' (' + r.nota + '%).</b> ' + (r.passou ? (p.id === 'final' ? 'Curso concluído. Parabéns!' : 'Aprovado neste módulo.') : 'Ainda não deu. Releia as respostas e refaça.');
    const b = form.querySelector('button[type=submit]'); b.type = 'button'; b.dataset.provaAbrir = '1'; b.textContent = 'Refazer a prova'; msg.scrollIntoView({ block: 'center' });
  }

  /* ---------- carga ---------- */
  const dados = {}, voo = {};
  function carregar(curso) {
    if (dados[curso]) return Promise.resolve(dados[curso]); if (voo[curso]) return voo[curso];
    const u = CURSOS[curso].arq + '?v=' + encodeURIComponent(w.APP_VERSION || '1686');
    return (voo[curso] = (async () => {
      let r = null; const cx = w.caches ? await w.caches.open(CACHE).catch(() => null) : null;
      try { r = await w.fetch(u); if (r.ok && cx) await cx.put(CURSOS[curso].arq, r.clone()).catch(() => {}); } catch {}
      if (!r?.ok && cx) r = await cx.match(CURSOS[curso].arq).catch(() => null);
      if (!r?.ok) throw new Error('sem curso');
      return (dados[curso] = await r.json());
    })().finally(() => { delete voo[curso]; }));
  }
  const tem = (id) => { const c = String(id || '').split('-')[0]; return CURSOS[c] ? c : null; };
  /** HTML do capítulo. Ainda não baixou: devolve o aviso e troca sozinho quando chegar. */
  function html(id) {
    const c = tem(id); if (!c) return ''; if (dados[c]) return capitulo(c, id); css(); pedir(c, id);
    return '<div class="cap1667" data-curso-espera="' + esc(id) + '" aria-busy="true"><section><p>Abrindo o capítulo…</p></section></div>';
  }
  function pedir(c, id) {
    const troca = (h) => w.document?.querySelectorAll('[data-curso-espera="' + id + '"]').forEach((e) => { e.outerHTML = h; });
    carregar(c).then(() => troca(capitulo(c, id)), () => troca('<div class="cap1667" data-curso-espera="' + esc(id) + '"><section><p>Não consegui abrir o capítulo. Confira a internet e tente de novo.</p><button type="button" class="cg-bt" ' + BT + ' data-curso-tentar="' + esc(id) + '">Tentar de novo</button></section></div>'));
  }
  /** Faixa do curso, no topo da lista de aulas da trilha. */
  function faixa(trilha, feitas = {}) {
    const c = CURSOS[trilha]; if (!c) return ''; css(); const n = notas(dono())[trilha] || {}, ok = Object.keys(n).filter((k) => k !== 'final' && n[k] >= MINIMO).length;
    return '<div class="ca-card cg-faixa"><small>CURSO PROFISSIONAL</small><h2>' + esc(c.nome) + '</h2><p>12 capítulos, 4 provas de módulo e prova final. ' + Object.keys(feitas).filter((k) => k.startsWith(trilha + '-')).length + ' de 12 capítulos concluídos.</p><p>' + (n.final >= MINIMO ? 'Concluído com ' + n.final + '%.' : 'Provas de módulo: ' + ok + ' de 4 aprovadas.') + '</p><a class="cg-bt" ' + BT + ' href="' + c.pdf + '" target="_blank" rel="noopener">Abrir em PDF</a></div>';
  }
  function css() {
    if (!w.document || w.document.getElementById('cg1686')) return; const s = w.document.createElement('style'); s.id = 'cg1686'; s.textContent = ESTILO; w.document.head.appendChild(s); w.DiarioAcademiaCapitulos?.css?.();
  }
  const ESTILO = `.cg{margin:14px 0 18px;min-width:0}.cg svg{display:block;width:100%;height:auto}.cg figcaption{font-size:13px;line-height:1.45;margin-top:6px;color:var(--gf-tx,#f3f2ee)}.cg figcaption span{color:var(--gf-tx2,#b8b8b4)}
.cg-a line,.cg-b line{stroke-width:1.2}.cg-a line{stroke:#10b981}.cg-a rect{fill:#10b981}.cg-b line{stroke:#ef4444}.cg-b rect{fill:#ef4444}.cg-n{stroke:var(--gf-tx2,#b8b8b4);stroke-dasharray:4 4;stroke-width:1}.cg-e{stroke:var(--gf-bd,#34363c)}.cg-z{fill:var(--gf-tx2,#b8b8b4);opacity:.16}
.cg text{font-family:inherit;font-variant-numeric:tabular-nums}.cg-t{font-size:12.5px;font-weight:700;fill:var(--gf-tx,#f3f2ee);paint-order:stroke;stroke:var(--gf-l1,#24262b);stroke-width:3.5px;stroke-linejoin:round}.cg-nt,.cg-x{font-size:11.5px;fill:var(--gf-tx2,#b8b8b4)}.cg-p{fill:var(--gf-ac,#f3f2ee)}@media(max-width:600px){.cg-t{font-size:17px}.cg-nt,.cg-x{font-size:14px}}
.cg-m{fill:none;stroke-width:2}.cg-m0{stroke:#3b82f6}.cg-m1{stroke:#a855f7}.cg-m2{stroke:#8d8f94}.cg-leg{display:flex;gap:14px;flex-wrap:wrap;font-size:12.5px;margin-top:4px;color:var(--gf-tx,#f3f2ee)}.cg-leg i{display:inline-block;width:16px;height:3px;border-radius:2px;margin-right:6px;vertical-align:middle}.cg-l0{background:#3b82f6}.cg-l1{background:#a855f7}.cg-l2{background:#8d8f94}
.cap1667.cg-cap{--de-panel:var(--gf-l1);--de-line:var(--gf-bd);--de-text:var(--gf-tx);--de-title:var(--gf-tx)}.cap1667.cg-cap section>h3{font-size:18px!important;line-height:1.35!important}.cap1667.cg-cap h4{font-size:15.5px!important}.cap1667 .cg-av{border:1px solid var(--gf-bd,#34363c);background:var(--gf-l2,#2b2d33);border-radius:12px;padding:12px 14px}.cap1667.cg-cap p,.cap1667.cg-cap li{max-width:72ch}.cap1667 .cap-tab b{font-weight:700}
html:root:root body #app#app .cg-bt.cg-bt,.cg-bt{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 18px;border:0;border-radius:10px;background:var(--gf-ac,#f3f2ee)!important;color:var(--gf-ac-ink,#17181b)!important;-webkit-text-fill-color:var(--gf-ac-ink,#17181b)!important;font-weight:700;text-decoration:none;cursor:pointer}
.cg-prova fieldset{border:1px solid var(--gf-bd,#34363c);border-radius:12px;padding:12px 14px;margin:0 0 12px;min-width:0}.cg-prova legend{font-weight:700;padding:0 4px;line-height:1.45}.cg-prova label{display:flex!important;flex-direction:row!important;margin:0!important;font-size:15px!important;gap:10px;align-items:center;min-height:44px;line-height:1.4;cursor:pointer}#app .cg-prova input[type=radio]{appearance:auto!important;-webkit-appearance:radio!important;width:20px!important;height:20px!important;min-width:20px!important;min-height:20px!important;flex:none!important;margin:0!important;padding:0!important;accent-color:var(--gf-ac,#f3f2ee)}.cg-prova label span{flex:1;min-width:0}#app .cg-faixa h2{margin:0!important;padding:0!important;font-size:22px!important;letter-spacing:0!important;line-height:1.2!important}.cg-rs{margin-top:8px;padding-top:8px;border-top:1px solid var(--gf-bd,#34363c);line-height:1.5}.cg-prova .ok{border-color:#10b981}.cg-prova .nao{border-color:#ef4444}.cg-faixa{display:grid;gap:8px;justify-items:start;margin-bottom:12px}.cg-faixa p{margin:0}`;
  if (w.document) {
    w.document.addEventListener('click', (e) => { const b = e.target.closest?.('[data-prova-abrir],[data-curso-tentar]'); if (!b) return; if (b.dataset.cursoTentar) { const id = b.dataset.cursoTentar; pedir(tem(id), id); return; } e.preventDefault(); abrirProva(b.closest('[data-prova]')); });
    w.document.addEventListener('submit', (e) => { if (e.target.closest?.('[data-prova]')) { e.preventDefault(); enviarProva(e.target); } });
  }
  return Object.freeze({ tem, html, faixa, carregar, svg, bloco, corrigir, notas, gravar, capitulo, media, rsi, obv, dados, ESTILO, MINIMO, CURSOS, dec });
});
