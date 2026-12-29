/* v1730 — Montagem de telas do Terminal: MONTAR (painéis com qualquer comando, ligados por cor), W (listas próprias),
 * MENU (todas as funções e favoritas) e o botão Exportar (tabela, gráfico ou página).
 * Cada painel é o próprio Terminal em modo painel: a rede e as cotações vêm do Terminal de fora, sem pedido repetido à nuvem.
 * Tudo fica guardado só neste aparelho. */
(function (w) {
  'use strict';
  const d = w.document, NV = w.DiarioTerminalNovidades; if (!d || !NV) return;
  const E = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const le = (k, p) => { try { return JSON.parse(w.localStorage.getItem(k)) ?? p; } catch { return p; } }, poe = (k, v) => { try { w.localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem armazenamento */ } };
  const id = () => 't' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), estreita = () => w.innerWidth <= 860;
  const CSS = `.mt{width:100%;min-width:0;display:flex;flex-direction:column;height:100%;min-height:0;background:var(--bg);color:var(--txt)}
.mt-b{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:6px 8px;border-bottom:1px solid var(--line)}.mt-b label{font-size:12px;color:var(--txt-dim)}
.mt-b :is(button,select,input){min-height:32px;border:1px solid var(--line-hi);border-radius:4px;background:var(--panel2);color:var(--txt);font:600 12.5px var(--sans);padding:0 10px}.mt-b input{width:150px}.mt-b [aria-pressed=true]{background:var(--amber);border-color:var(--amber);color:#000}.mt-b .mt-m{padding:0 7px;display:inline-flex;align-items:center}.mt-b svg{width:22px;height:16px;display:block}
.mt-g{position:relative;flex:1;min-height:0}.mt-p{position:absolute;display:flex;flex-direction:column;min-width:0;border:1px solid var(--line-hi);background:var(--panel)}
.mt-h{display:flex;gap:4px;align-items:center;height:32px;flex:none;padding:0 4px;border-bottom:1px solid var(--line);background:var(--panel2)}.mt-h input{flex:1;min-width:0;height:26px;border:1px solid transparent;border-radius:3px;background:transparent;color:var(--amber);font:700 12.5px var(--mono);padding:0 6px;text-transform:uppercase}.mt-h input:is(:hover,:focus){border-color:var(--line-hi);background:var(--bg)}
.mt-h button{flex:none;width:28px;height:26px;border:0;border-radius:3px;background:transparent;color:var(--txt-dim);font-size:14px;position:relative}.mt-h button:hover{background:var(--panel3);color:var(--txt)}.mt-h button::after{content:"";position:absolute;inset:-3px 0}
.mt-c i{display:block;width:13px;height:13px;margin:auto;border-radius:3px;border:2px solid var(--txt-dim)}.mt-p iframe{flex:1;min-height:0;width:100%;border:0;background:var(--bg)}
.mt-s{position:absolute;z-index:2;background:transparent;touch-action:none}.mt-s:is(:hover,:focus-visible,.arr){background:var(--amber);outline:0;opacity:.7}.mt-s.h{width:7px;margin-left:-3px;cursor:col-resize}.mt-s.v{height:7px;margin-top:-3px;cursor:row-resize}.mt-g.arr iframe{pointer-events:none}
.w30 td:first-child button,.w30 th button{font:inherit;color:inherit;background:none;border:0;min-height:32px;padding:0 2px;font-weight:700}.w30 th button{font-weight:600}.w30 td:first-child{text-align:left!important}.w30 td:first-child button{color:var(--amber)}.w30 td small{color:var(--txt-dim);margin-left:8px;font-family:var(--sans)}.w30 .x{width:36px}
.mn30{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:6px}.mn30 div{display:flex;min-width:0;border:1px solid var(--line);border-radius:4px;background:var(--panel)}.mn30 .a{flex:1;min-width:0;text-align:left;padding:7px 4px 7px 10px;min-height:48px;background:none;border:0;color:var(--txt)}.mn30 b{display:block;color:var(--amber);font:700 13px var(--mono)}.mn30 span{display:block;font-size:12px;line-height:1.35;color:var(--txt-dim)}.mn30 .f{width:40px;background:none;border:0;color:var(--txt-dim);font-size:17px}.mn30 .f[aria-pressed=true]{color:var(--amber)}
.nv30 .mt-b{border:0;padding:0 0 10px}.nv30 .mt-b :is(button,select,input){min-height:40px;font-size:13px}.nv30 .mt-b input{width:220px}.mn30-t{margin:14px 0 8px!important}
.ex30{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;padding:16px;background:rgba(0,0,0,.82)}.ex30>div{max-width:min(960px,100%);max-height:100%;overflow:auto;padding:16px;border:1px solid var(--line-hi);border-radius:6px;background:var(--panel);color:var(--txt)}.ex30 h2{font-size:16px;margin-bottom:10px}.ex30 img{max-width:100%;display:block;margin-bottom:12px}.ex30 .l{display:flex;flex-wrap:wrap;gap:8px}.ex30 button{min-height:44px;padding:0 16px;border:1px solid var(--line-hi);border-radius:4px;background:var(--panel2);color:var(--txt);font-size:14px}.ex30 .p{background:var(--amber);color:#000;font-weight:700}.ex30 p{font-size:13px;color:var(--txt-dim);margin:10px 0 0}
@media(max-width:860px){.w30 td small{display:none}.nv30 .mt-b input{width:130px}.mt{height:auto}.mt-g{display:grid;gap:8px;padding:8px 0}.mt-p{position:static;width:100%!important;height:72vh!important}.mt-s{display:none}.mt-h{height:44px}.mt-h input{height:40px;font-size:16px}.mt-h button{width:40px;height:40px}.mt-b :is(button,select,input){min-height:40px}.mt-b input{font-size:16px}}
@media print{.bbg-top,.mt-b,.nv30-abas{display:none!important}#bbg-root,#bbg-workspace,.nv30,.nv30-corpo{height:auto!important;overflow:visible!important}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}`;
  function css() { if (d.getElementById('mt30-css')) return; const s = d.createElement('style'); s.id = 'mt30-css'; s.textContent = CSS; d.head.appendChild(s); }

  /* ---------- MONTAR ---------- */
  /** id do modelo: linhas de cada coluna. */
  const MODELOS = { 1: [1], 2: [1, 1], '2e': [2], 3: [1, 2], '3c': [1, 1, 1], 4: [2, 2], 6: [2, 2, 2] }, NOMEM = { 1: 'Um painel', 2: 'Dois lado a lado', '2e': 'Dois empilhados', 3: 'Um grande e dois menores', '3c': 'Três colunas', 4: 'Quatro painéis', 6: 'Seis painéis' };
  const COR = [['', 'sem grupo'], ['#ffa028', 'laranja'], ['#5aa2ff', 'azul'], ['#00e676', 'verde'], ['#ff7ab6', 'rosa']];
  const P = (q, g = 0) => ({ q, g }), PADRAO = [P('fn=GIP&tk=IBOV', 1), P('fn=WEI', 1), P('fn=NEWS'), P('fn=ECO'), P('fn=WCRS', 1), P('fn=CMDS')];
  const PRONTAS = [
    ['Ação da B3', '4', [P('fn=GIP&tk=PETR4', 1), P('fn=FICHA&tk=PETR4', 1), P('fn=W', 1), P('fn=CN&tk=PETR4', 1)]],
    ['Dia de pregão', '6', [P('fn=GIP&tk=WIN', 1), P('fn=GIP&tk=WDO', 2), P('fn=MOST', 1), P('fn=ECO'), P('fn=NEWS'), P('fn=FLUXO')]],
    ['Juros e economia', '4', [P('fn=GC'), P('fn=WIRP'), P('fn=ECO'), P('fn=BTMM')]],
    ['Forex', '4', [P('fn=GIP&tk=EURUSD', 1), P('fn=FXC'), P('fn=COT'), P('fn=ECO')]],
    ['Tensão no mundo', '4', [P('fn=TENSAO'), P('fn=CUBA'), P('fn=GIP&tk=BRENT', 1), P('fn=GIP&tk=OURO')]],
    ['Estados Unidos', '4', [P('fn=HOJE', 1), P('fn=GIP&tk=SPX', 1), P('fn=FORCA', 1), P('fn=NEWS')]],
    ['TV e mercado', '4', [P('fn=TV'), P('fn=GIP&tk=WIN', 1), P('fn=NEWS'), P('fn=MOST', 1)]],
    ['Ao segundo', '4', [P('fn=VIVO'), P('fn=GIP&tk=WIN', 1), P('fn=TEIA&tk=PETR4', 1), P('fn=NEWS')]]
  ];
  const nova = (nome, m, p) => ({ id: id(), nome, m, p: p.map((x) => ({ ...x })), ...iguais(m) });
  function iguais(m) { const c = MODELOS[m]; return { c: c.map(() => 1 / c.length), r: c.map((n) => Array(n).fill(1 / n)) }; }
  const CH = 'dt-telas-v1730';
  function lerTelas() { const g = le(CH, null), l = (g?.telas || []).filter((t) => t?.id && MODELOS[t.m] && Array.isArray(t.p) && t.c?.length === MODELOS[t.m].length && t.r?.every((x, i) => x.length === MODELOS[t.m][i])); return l.length ? { atual: l.some((t) => t.id === g.atual) ? g.atual : l[0].id, telas: l } : (() => { const t = nova('Minha tela', '4', PADRAO); return { atual: t.id, telas: [t] }; })(); }
  let T = lerTelas(), apagar = false, API = null; const at = () => T.telas.find((t) => t.id === T.atual), salva = () => poe(CH, T), quantos = (m) => MODELOS[m].reduce((a, b) => a + b, 0);
  const icone = (m) => { const c = MODELOS[m]; return `<svg viewBox="0 0 22 16" aria-hidden="true">${c.map((n, i) => Array.from({ length: n }, (_, j) => `<rect x="${(i * 22) / c.length + 1}" y="${(j * 16) / n + 1}" width="${22 / c.length - 2}" height="${16 / n - 2}" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/>`).join('')).join('')}</svg>`; };
  const rotulo = (q) => { const p = new URLSearchParams(q), f = p.get('fn') || '', tk = p.get('tk'); return f === 'HS' ? `${p.get('a') || ''} ${p.get('op') || '-'} ${p.get('b') || ''} HS` : tk ? tk + ' ' + f : f; };
  const barraMt = () => { const t = at(); return `<label for="mt-qual">Tela</label><select id="mt-qual">${T.telas.map((x) => `<option value="${x.id}"${x.id === t.id ? ' selected' : ''}>${E(x.nome)}</option>`).join('')}<optgroup label="Criar a partir de um modelo">${PRONTAS.map((x, i) => `<option value="p${i}">+ ${E(x[0])}</option>`).join('')}</optgroup></select><input id="mt-nome" aria-label="Nome da tela" maxlength="30" value="${E(t.nome)}">${Object.keys(MODELOS).sort((a, b) => quantos(a) - quantos(b)).map((m) => `<button type="button" class="mt-m" data-mt-m="${m}" aria-pressed="${m === t.m}" aria-label="${NOMEM[m]}" title="${NOMEM[m]}">${icone(m)}</button>`).join('')}<button type="button" data-mt="nova">Nova tela</button><button type="button" data-mt="apagar">${apagar ? 'Toque de novo para apagar' : 'Apagar'}</button>`; };
  /** Lugar de cada painel em %, coluna por coluna. */
  function lugares(t) { const l = []; let x = 0, k = 0; MODELOS[t.m].forEach((n, i) => { let y = 0; for (let j = 0; j < n; j++) { l.push({ k: k++, i, j, x, y, w: t.c[i], h: t.r[i][j] }); y += t.r[i][j]; } x += t.c[i]; }); return l; }
  const pc = (v) => (v * 100).toFixed(3) + '%';
  function arruma(g) { const t = at(); for (const l of lugares(t)) { const e = g.querySelector(`[data-mt-p="${l.k}"]`); if (e) Object.assign(e.style, { left: pc(l.x), top: pc(l.y), width: pc(l.w), height: pc(l.h) }); const v = g.querySelector(`[data-mt-v="${l.i}-${l.j}"]`); if (v) Object.assign(v.style, { left: pc(l.x), top: pc(l.y + l.h), width: pc(l.w) }); const h = l.j === 0 && g.querySelector(`[data-mt-hz="${l.i}"]`); if (h) h.style.left = pc(l.x + l.w); } }
  const corBt = (g, k) => `<button type="button" class="mt-c" data-mt-g="${k}" aria-label="Grupo ${COR[g][1]}. Trocar" title="Painéis da mesma cor trocam de ativo juntos"><i style="${g ? `background:${COR[g][0]};border-color:${COR[g][0]}` : ''}"></i></button>`;
  function painel(l) {
    const p = at().p[l.k], s = d.createElement('section'); s.className = 'mt-p'; s.dataset.mtP = l.k; s.setAttribute('aria-label', 'Painel ' + (l.k + 1));
    s.innerHTML = `<div class="mt-h">${corBt(p.g, l.k)}<input data-mt-cmd="${l.k}" aria-label="Comando do painel ${l.k + 1}" autocomplete="off" spellcheck="false" enterkeyhint="go" value="${E(rotulo(p.q))}"><button type="button" data-mt-abre="${l.k}" aria-label="Abrir em tela cheia" title="Tela cheia">⤢</button><button type="button" data-mt-solta="${l.k}" aria-label="Abrir em outra janela" title="Outra janela">⧉</button></div>`;
    const f = d.createElement('iframe'); f.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media'; f.title = 'Painel ' + (l.k + 1); f.loading = estreita() ? 'lazy' : 'eager'; f.src = 'terminal.html?pane=1&embed=1&' + p.q;
    f.__mudou = (q, fn, tk) => { if (!s.isConnected) return; const a = at().p[l.k]; if (!a) return; a.q = q; salva(); const i = s.querySelector('input'); if (d.activeElement !== i) i.value = rotulo(q); if (app(s)?.usaTk(fn)) espalha(l.k, tk); };
    f.__envia = (tk) => a1(l.k, tk); s.appendChild(f); return s;
  }
  const app = (s) => { try { return s?.querySelector('iframe')?.contentWindow?.DiarioTerminalProApp || null; } catch { return null; } }, doGrupo = (k) => { const g = at().p[k]?.g; return !g ? [] : [...d.querySelectorAll('.mt-p')].filter((s) => +s.dataset.mtP !== k && at().p[s.dataset.mtP]?.g === g); };
  function espalha(k, tk) { let n = 0; for (const s of doGrupo(k)) { const a = app(s); if (!a?.usaTk()) continue; n++; if (a.state.tk !== tk) a.applyParams({ tk }); } return n; }
  const a1 = (k, tk) => espalha(k, tk) > 0;
  function encaixa(raiz, zero) {
    const t = at(), g = raiz.querySelector('.mt-g'), n = quantos(t.m); while (t.p.length < n) t.p.push({ ...PADRAO[t.p.length % PADRAO.length] });
    if (zero) g.textContent = ''; for (const s of [...g.querySelectorAll('.mt-p')]) if (+s.dataset.mtP >= n) s.remove(); g.querySelectorAll('.mt-s').forEach((x) => x.remove());
    for (const l of lugares(t)) if (!g.querySelector(`[data-mt-p="${l.k}"]`)) g.appendChild(painel(l));
    const sep = (cl, attr, nome) => { const e = d.createElement('div'); e.className = 'mt-s ' + cl; e.tabIndex = 0; e.setAttribute('role', 'separator'); e.setAttribute('aria-orientation', cl === 'h' ? 'vertical' : 'horizontal'); e.setAttribute('aria-label', nome); e.setAttribute(attr[0], attr[1]); if (cl === 'h') { e.style.top = 0; e.style.height = '100%'; } g.appendChild(e); };
    MODELOS[t.m].forEach((r, i, c) => { if (i < c.length - 1) sep('h', ['data-mt-hz', i], 'Largura das colunas'); for (let j = 0; j < r - 1; j++) sep('v', ['data-mt-v', i + '-' + j], 'Altura dos painéis'); }); arruma(g); salva();
  }
  const refaz = (zero = true) => { const r = d.querySelector('.mt'); if (!r) return; r.querySelector('.mt-b').innerHTML = barraMt(); encaixa(r, zero); };
  /** Move a divisa: dif em fração da tela; nenhum painel fica menor que 12%. */
  function move(e, dif) { const t = at(), hz = e.dataset.mtHz, [i, j] = hz != null ? [+hz] : e.dataset.mtV.split('-').map(Number), a = hz != null ? t.c : t.r[i], k = hz != null ? i : j, som = a[k] + a[k + 1], v = Math.min(som - 0.12, Math.max(0.12, a[k] + dif)); a[k] = v; a[k + 1] = som - v; arruma(e.parentNode); }
  d.addEventListener('pointerdown', (e) => { const s = e.target.closest?.('.mt-s'); if (!s) return; e.preventDefault(); const g = s.parentNode, r = g.getBoundingClientRect(), h = s.classList.contains('h'); let p = h ? e.clientX : e.clientY; g.classList.add('arr'); s.classList.add('arr'); try { s.setPointerCapture(e.pointerId); } catch { /* ponteiro solto */ }
    const mv = (x) => { const n = h ? x.clientX : x.clientY; move(s, (n - p) / (h ? r.width : r.height)); p = n; }, fim = () => { g.classList.remove('arr'); s.classList.remove('arr'); s.removeEventListener('pointermove', mv); salva(); }; s.addEventListener('pointermove', mv); s.addEventListener('pointerup', fim, { once: true }); s.addEventListener('pointercancel', fim, { once: true }); });
  d.addEventListener('keydown', (e) => {
    const s = e.target.closest?.('.mt-s'); if (s) { const h = s.classList.contains('h'), v = { [h ? 'ArrowLeft' : 'ArrowUp']: -0.03, [h ? 'ArrowRight' : 'ArrowDown']: 0.03 }[e.key]; if (v) { e.preventDefault(); move(s, v); salva(); } return; }
    if (e.key === 'Enter' && e.target.dataset?.mtCmd) { const v = e.target.value.trim(), a = app(e.target.closest('.mt-p')); e.target.blur(); if (v && a) a.execCommand(v); }
    if (e.key === 'Enter' && e.target.id === 'w30-novo') { e.preventDefault(); somar(e.target.value); d.getElementById('w30-novo')?.focus(); }
  });
  const montar = {
    fn: 'MONTAR', aliases: ['TELAS', 'BLP', 'PAINEIS', 'LLP'], titulo: 'Montar telas: painéis com qualquer comando, ligados por cor e salvos', load: async () => {},
    render: (api) => { css(); return api.noPainel ? '<div class="nv30"><p class="nv30-corpo">Abra o MONTAR fora do painel.</p></div>' : `<div class="mt"><div class="mt-b">${barraMt()}</div><div class="mt-g"></div></div>`; },
    montar(api, ws) { API = api; const r = ws.querySelector('.mt'); if (r) encaixa(r, true); },
    click(api, t) {
      const b = t.closest('button'); if (!b || !b.closest('.mt')) return false; const x = b.dataset, a = at();
      if (x.mt !== 'apagar' && apagar) { apagar = false; d.querySelector('[data-mt=apagar]').textContent = 'Apagar'; }
      if (x.mtM) { a.m = x.mtM; Object.assign(a, iguais(x.mtM)); refaz(false); d.querySelector(`[data-mt-m="${x.mtM}"]`)?.focus(); }
      else if (x.mt === 'nova') { const t2 = nova('Tela ' + (T.telas.length + 1), '4', PADRAO); T.telas.push(t2); T.atual = t2.id; refaz(); d.getElementById('mt-nome')?.select(); }
      else if (x.mt === 'apagar') { if (!apagar) { apagar = true; b.textContent = 'Toque de novo para apagar'; } else { apagar = false; T.telas = T.telas.filter((y) => y !== a); if (!T.telas.length) T.telas.push(nova('Minha tela', '4', PADRAO)); T.atual = T.telas[0].id; refaz(); } }
      else if (x.mtG) { const p = a.p[x.mtG]; p.g = (p.g + 1) % COR.length; b.outerHTML = corBt(p.g, x.mtG); salva(); d.querySelector(`[data-mt-g="${x.mtG}"]`)?.focus(); }
      else if (x.mtAbre) { const q = Object.fromEntries(new URLSearchParams(a.p[x.mtAbre].q)); w.DiarioTerminalProApp.applyParams(q); }
      else if (x.mtSolta) w.open('terminal.html?' + a.p[x.mtSolta].q, '_blank', 'width=980,height=640');
      else return false; return true;
    }
  };
  d.addEventListener('change', (e) => {
    if (e.target.id === 'mt-qual') { const v = e.target.value; if (/^p\d$/.test(v)) { const [n, m, p] = PRONTAS[+v[1]], t = nova(n, m, p); T.telas.push(t); T.atual = t.id; } else T.atual = v; apagar = false; refaz(); d.getElementById('mt-qual')?.focus(); }
    if (e.target.id === 'mt-nome') { at().nome = e.target.value.trim() || 'Sem nome'; salva(); const o = d.querySelector('#mt-qual option:checked'); if (o) o.textContent = at().nome; }
    if (e.target.id === 'w30-qual') { L.atual = e.target.value; poe(CW, L); pintaW(true); }
    if (e.target.id === 'w30-nome') { li().nome = e.target.value.trim() || 'Sem nome'; poe(CW, L); const o = d.querySelector('#w30-qual option:checked'); if (o) o.textContent = li().nome; }
  });

  /* ---------- W: listas próprias ---------- */
  const CW = 'dt-listas-v1730', L0 = [['Brasil', 'IBOV WIN WDO PETR4 VALE3 ITUB4 BBAS3 WEGE3'], ['Mundo', 'SPX NDX VIX DXY USDBRL US10Y BRENT OURO BTC']], fazL = (n, t) => ({ id: id(), nome: n, tks: t });
  let L = le(CW, null); if (!L?.listas?.length || !L.listas.every((x) => x?.id && Array.isArray(x.tks))) { const l = L0.map(([n, t]) => fazL(n, t.split(' '))); L = { atual: l[0].id, listas: l }; }
  let ordem = { k: '', s: 1 }, ultBusca = 0, apagarW = false; const li = () => L.listas.find((x) => x.id === L.atual) || L.listas[0];
  const chave = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9.]/g, '');
  const MESMO = { US10Y: ['US10Y', 'UST10', 'T10'], BTC: ['BTC', 'BTCUSD', 'BTCUSDT'], ETH: ['ETH', 'ETHUSD', 'ETHUSDT'] };
  const daLista = (api, t) => { const C = api.state.cache.cotacoes || {}, a = MESMO[t] || [t]; return [...(api.state.cache.fut30?.itens || []), ...['idx', 'cmd', 'fx', 'jur', 'cri', 'all'].flatMap((k) => C[k] || [])].find((x) => a.includes(chave(x.c)) || a.includes(chave(x.tk))); };
  /** Preço de qualquer ativo pela regra única do app: ação da B3, ação dos EUA ou lista de Cotações. */
  function cota(api, tk) {
    const t = chave(tk); if (api.isBRTicker(t)) { const q = api.b3Quote(t); return q ? { px: q.px, d1: q.d1, dec: 2, fonte: q.fonte } : null; }
    const cb = api.state.cache.liveCripto?.[t.replace(/USDT?$/, '') + 'USDT']; if (cb?.px > 0) return { px: cb.px, d1: cb.d1, dec: 2, fonte: cb.fonte }; const c = daLista(api, t);
    if (c) { const px = api.num(c.px ?? c.preco ?? c.ultimo ?? c.v); return px == null ? null : { px, d1: api.num(c.d1), m1: api.num(c.m1), dec: c.dp ?? 2, nome: c.n }; } const pf = api.state.cache.liveProfit?.[t]; if (+pf?.px > 0) return { px: +pf.px, d1: +pf.d1, dec: 2, fonte: 'Profit' }; if (!ehUS(api, t)) return null; const u = api.usQuote(t); return u ? { px: u.px, d1: u.d1, dec: 2, fonte: u.fonte } : null;
  }
  /** Só ação dos EUA vai para a busca de ações dos EUA: WIN, SPX e OURO também são códigos de lá e trariam o preço errado. */
  const ehUS = (api, t) => t === 'EWZ' || (/^[A-Z.]{1,5}$/.test(t) && !/^(WIN|WDO|IND|DOL|BGI|CCM|ICF)/.test(t) && api.resolveSymbol(t).nome === t);
  const FUT = /^(WIN|WDO|IND|DOL|BGI|CCM|ICF|ES|NQ|YM|RTY)$/;
  /** Preço dos ativos pedidos: listas de Cotações, futuros, B3 e EUA, só o que falta. */
  async function busca(api, tks) {
    const t = tks.map(chave), c = api.state.cache; await Promise.all([api.ensureCotacoes(), t.some((x) => FUT.test(x)) && Date.now() - (c.fut30?.em || 0) > 25000 && api.fetchJson(api.CF_V1 + 'macro?modo=cotacoes&aba=fut', {}, 12000).then((j) => { if (Array.isArray(j?.itens)) c.fut30 = { em: Date.now(), itens: j.itens }; }).catch(() => {})]);
    const br = t.filter((x) => api.isBRTicker(x)), us = t.filter((x) => !api.isBRTicker(x) && ehUS(api, x) && !daLista(api, x)); await Promise.all([br.length && api.ensureB3Quotes(br), us.length && api.ensureUsQuotes(us)]);
  }
  async function buscaW(api) { if (Date.now() - ultBusca < 30000) return; ultBusca = Date.now(); await busca(api, li().tks); }
  const RET = (api) => api.state.cache.ret30?.retornos || {};
  function linhasW(api) {
    const l = li().tks.map((tk) => ({ tk, q: cota(api, tk), r: RET(api)[tk] || {} })), v = { tk: (x) => x.tk, px: (x) => x.q?.px, d1: (x) => x.q?.d1, m1: (x) => x.r['1M'] ?? x.q?.m1, ano: (x) => x.r.YTD }[ordem.k];
    if (v) l.sort((a, b) => { const p = v(a), q = v(b); return p == null ? 1 : q == null ? -1 : (p > q ? 1 : p < q ? -1 : 0) * ordem.s; }); const c = (x) => `<td class="${api.clsChg(x)}">${x == null ? '—' : api.fmtPct(x)}</td>`;
    return l.map((x) => `<tr><td><button type="button" data-x-fn="GIP" data-x-tk="${E(x.tk)}">${E(x.tk)}</button>${x.q?.nome ? `<small>${E(x.q.nome)}</small>` : ''}</td><td>${x.q ? api.fmtN(x.q.px, x.q.dec) : '—'}</td>${c(x.q?.d1)}${c(x.r['1M'] ?? x.q?.m1)}${c(x.r.YTD)}<td class="x"><button type="button" class="w30-x" data-w-tira="${E(x.tk)}" aria-label="Tirar ${E(x.tk)} da lista">✕</button></td></tr>`).join('') || '<tr><td colspan="6">Lista vazia. Digite um ativo acima.</td></tr>';
  }
  const cab = () => [['tk', 'Ativo'], ['px', 'Preço'], ['d1', 'Hoje'], ['m1', '1 mês'], ['ano', 'No ano']].map(([k, n]) => `<th scope="col" aria-sort="${ordem.k === k ? (ordem.s > 0 ? 'ascending' : 'descending') : 'none'}"><button type="button" data-w-ord="${k}">${n}${ordem.k === k ? (ordem.s > 0 ? ' ▲' : ' ▼') : ''}</button></th>`).join('') + '<th class="x"><span style="position:absolute;clip-path:inset(50%)">Tirar</span></th>';
  const barraW = () => `<div class="mt-b"><label for="w30-qual">Lista</label><select id="w30-qual">${L.listas.map((x) => `<option value="${x.id}"${x === li() ? ' selected' : ''}>${E(x.nome)}</option>`).join('')}</select><input id="w30-nome" aria-label="Nome da lista" maxlength="30" value="${E(li().nome)}"><button type="button" data-w="nova">Nova lista</button><button type="button" data-w="apagar">${apagarW ? 'Toque de novo para apagar' : 'Apagar'}</button><input id="w30-novo" aria-label="Ativos para somar" autocomplete="off" enterkeyhint="done" placeholder="PETR4, AAPL, EURUSD"><button type="button" data-w="soma">Somar</button></div>`;
  function pintaW(tudo) { if (!API) return; const c = d.getElementById('w30'); if (!c) return; if (tudo) { ultBusca = 0; c.innerHTML = corpoW(API); void buscaW(API).then(() => pintaW()); return; } const b = c.querySelector('tbody'), h = linhasW(API); if (b && b.__h !== h && !b.contains(d.activeElement)) { const px = () => new Map([...b.rows].map((r) => [r.querySelector('[data-x-tk]')?.dataset.xTk, r.cells[1]])), nu = (e) => parseFloat(String(e?.textContent).replace(/\./g, '').replace(',', '.')), a = new Map([...px()].map(([k, e]) => [k, nu(e)])); b.__h = h; b.innerHTML = h; for (const [k, e] of px()) { const v = nu(e), o = a.get(k); if (e && Number.isFinite(v) && Number.isFinite(o) && v !== o) e.classList.add(v > o ? 'bbg-tick-up' : 'bbg-tick-dn'); } } }
  const corpoW = (api) => barraW() + `<div class="nv30-tb w30" tabindex="0" role="region" aria-label="Ativos da lista"><table data-tab-off><thead><tr>${cab()}</tr></thead><tbody>${linhasW(api)}</tbody></table></div>`;
  function somar(v) { const n = String(v || '').toUpperCase().split(/[\s,;]+/).map(chave).filter((x) => /^[A-Z0-9.]{2,10}$|^[A-Z]$/.test(x)); if (!n.length) return; const l = li(); l.tks = [...new Set([...l.tks, ...n])].slice(0, 60); poe(CW, L); pintaW(true); }
  const lista = {
    fn: 'W', aliases: ['MON', 'LISTA', 'LISTAS', 'WATCH', 'BMON'], titulo: 'Suas listas de ativos, com preço ao vivo', load: async (api) => { API = api; if (!api.state.cache.ret30) api.state.cache.ret30 = await api.fetchPublicJson('analises-plus.json') || {}; await buscaW(api); },
    render: (api) => { css(); API = api; return NV.casca('W · Suas listas', 'Preço ao vivo, até 60 ativos por lista', `<div class="nv30-p" id="w30">${corpoW(api)}</div>`); }, live: async (api) => { await buscaW(api); pintaW(); },
    click(api, t) {
      const b = t.closest('button'); if (!b) return false; const x = b.dataset; if (x.w !== 'apagar') apagarW = false;
      if (x.wOrd) { ordem = { k: x.wOrd, s: ordem.k === x.wOrd ? -ordem.s : x.wOrd === 'tk' ? 1 : -1 }; pintaW(true); d.querySelector(`[data-w-ord="${x.wOrd}"]`)?.focus(); }
      else if (x.wTira) { li().tks = li().tks.filter((y) => y !== x.wTira); poe(CW, L); pintaW(true); }
      else if (x.w === 'soma') { somar(d.getElementById('w30-novo')?.value); d.getElementById('w30-novo')?.focus(); }
      else if (x.w === 'nova') { const n = fazL('Lista ' + (L.listas.length + 1), []); L.listas.push(n); L.atual = n.id; poe(CW, L); pintaW(true); d.getElementById('w30-nome')?.select(); }
      else if (x.w === 'apagar') { if (!apagarW) { apagarW = true; b.textContent = 'Toque de novo para apagar'; return true; } apagarW = false; L.listas = L.listas.filter((y) => y !== li()); if (!L.listas.length) L.listas.push(fazL('Minha lista', [])); L.atual = L.listas[0].id; poe(CW, L); pintaW(true); }
      else return false; return true;
    }
  };

  /* ---------- MENU ---------- */
  const GRUPOS = [['Mercado agora', 'VIVO GIP LAUNCHPAD GMM MOST IMAP PULSO FLUXO WEI CMDS WCRS WB CRIPTO W NEWS QR BTMM'], ['Uma empresa', 'FICHA BQ CN FA GF ANR WACC RV DVD CACS EVTS HDS MGMT CRPR ESG SI TRA HP VAP BETA SEAG BTST'], ['Estados Unidos', 'EUA HOJE ESTUDAR FORCA DIR 13F ETF REDDIT PREVIA CARO ADR'], ['Economia, juros e mundo', 'TENSAO CUBA AVIOES TV ECO ECST ECFC WIRP COPOM GC MAPA RELOGIO TOPO PRING WPE CEN HIST'], ['Opções, moedas e futuros', 'OMON OVME HVT GEX COT FXC'], ['Comparar e escolher', 'TEIA EQS FII MEMB RRG REL HS PESQ ESCOLHAS BIBLIOTECA'], ['Seu dinheiro e avisos', 'PORT ALRT APP'], ['Montar e consultar', 'MONTAR MENU CDR MA ECDR']];
  const CF = 'dt-favoritas-v1730'; let fav = le(CF, []); if (!Array.isArray(fav)) fav = []; let filtro = '';
  function comandos(api) { const m = new Map(); d.querySelectorAll('#bbg-fn-bar [data-fn]').forEach((b) => m.set(b.dataset.fn, b.title)); for (const [k, t] of api.comandos()) if (k !== 'TOP') m.set(k, t); return m; }
  function corpoMenu(api) {
    const m = comandos(api), q = filtro.trim().toUpperCase(), ok = (k) => m.has(k) && (!q || k.includes(q) || m.get(k).toUpperCase().includes(q)), it = (k) => `<div><button type="button" class="a" data-x-fn="${k}"><b>${k}</b><span>${E(m.get(k))}</span></button><button type="button" class="f" data-mn-f="${k}" aria-pressed="${fav.includes(k)}" aria-label="${k} nas favoritas">${fav.includes(k) ? '★' : '☆'}</button></div>`;
    const usados = new Set(GRUPOS.flatMap((g) => g[1].split(' '))), resto = [...m.keys()].filter((k) => !usados.has(k)), bl = (n, l) => { const x = l.filter(ok); return x.length ? `<h3 class="mn30-t">${n}</h3><div class="mn30">${x.map(it).join('')}</div>` : ''; };
    return bl('Favoritas', fav) + GRUPOS.map(([n, l]) => bl(n, l.split(' '))).join('') + bl('Outras', resto) || '<p class="nv30-n">Nenhuma função com esse nome.</p>';
  }
  const menu = {
    fn: 'MENU', aliases: ['MAIN', 'HELP', 'AJUDA', 'FUNCOES'], titulo: 'Todas as funções do Terminal, com as suas favoritas', load: async () => {},
    render: (api) => { css(); API = api; return NV.casca('MENU · Todas as funções', comandos(api).size + ' funções. A estrela coloca a função no topo', `<div class="mt-b"><label for="mn30-q">Procurar</label><input id="mn30-q" autocomplete="off" value="${E(filtro)}"></div><div id="mn30-l">${corpoMenu(api)}</div>`); },
    click(api, t) { const b = t.closest('[data-mn-f]'); if (!b) return false; const k = b.dataset.mnF; fav = fav.includes(k) ? fav.filter((x) => x !== k) : [...fav, k]; poe(CF, fav); d.getElementById('mn30-l').innerHTML = corpoMenu(api); [...d.querySelectorAll(`[data-mn-f="${k}"]`)].at(-1)?.focus({ preventScroll: true }); return true; }
  };
  d.addEventListener('input', (e) => { if (e.target.id === 'mn30-q' && API) { filtro = e.target.value; d.getElementById('mn30-l').innerHTML = corpoMenu(API); } });

  /* ---------- Exportar ---------- */
  const alvo = () => d.getElementById('bbg-workspace'), visivel = (e) => { const r = e.getBoundingClientRect(); return r.width > 60 && r.height > 30; }, nomeArq = (x) => (w.DiarioTerminalProApp.state.fn + (w.DiarioTerminalProApp.usaTk() ? '-' + w.DiarioTerminalProApp.state.tk : '') + '-' + new Date().toLocaleDateString('sv-SE') + x).replace(/[^\w.-]/g, '');
  /** Todas as tabelas da tela, uma embaixo da outra, no formato que o Excel em português abre direto. */
  function csv(raiz) { return [...raiz.querySelectorAll('table')].filter(visivel).map((t) => [...t.rows].map((r) => [...r.cells].map((c) => '"' + (c.innerText || c.textContent || '').replace(/\s+/g, ' ').replace(/−/g, '-').trim().replace(/"/g, '""') + '"').join(';')).join('\r\n')).join('\r\n\r\n'); }
  function baixa(blob, nome) { const a = d.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; d.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
  async function entrega(blob, nome) { const f = typeof File === 'function' ? new File([blob], nome, { type: blob.type }) : null; if (f && w.matchMedia?.('(pointer:coarse)').matches && w.navigator.canShare?.({ files: [f] })) { try { await w.navigator.share({ files: [f] }); } catch { /* a pessoa fechou */ } return; } baixa(blob, nome); }
  async function figura(raiz) {
    const area = (e) => { const r = e.getBoundingClientRect(); return r.width * r.height; }, g = [...raiz.querySelectorAll('canvas,svg')].filter((e) => visivel(e) && area(e) > 12000).sort((a, b) => area(b) - area(a))[0]; if (!g) return null; const r = g.getBoundingClientRect(), W = Math.round(r.width), H = Math.round(r.height), c = d.createElement('canvas'); c.width = W * 2; c.height = H * 2 + 56; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); let img = g;
    if (g.tagName.toLowerCase() === 'svg') { const k = g.cloneNode(true), de = [g, ...g.querySelectorAll('*')], pa = [k, ...k.querySelectorAll('*')]; de.forEach((o, i) => { const s = w.getComputedStyle(o); for (const p of ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'font-size', 'font-family', 'font-weight', 'opacity', 'text-anchor']) pa[i].style.setProperty(p, s.getPropertyValue(p)); }); k.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); k.setAttribute('width', W); k.setAttribute('height', H); img = new Image(); await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(k)); }); }
    x.drawImage(img, 0, 0, W * 2, H * 2); x.fillStyle = '#94a3b8'; x.font = '22px sans-serif'; x.fillText('Diário de Trader · ' + (w.DiarioTerminalProApp.usaTk() ? w.DiarioTerminalProApp.state.tk + ' ' : '') + w.DiarioTerminalProApp.state.fn + ' · ' + new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }), 16, H * 2 + 36);
    return new Promise((ok) => c.toBlob(ok, 'image/png'));
  }
  async function exportar(volta) {
    css(); d.querySelector('.ex30')?.remove(); const r = alvo(), tb = csv(r), o = d.createElement('div'); let png = null; try { png = await figura(r); } catch { /* desenho sem cópia */ } const url = png && URL.createObjectURL(png), noMontar = w.DiarioTerminalProApp.state.fn === 'MONTAR';
    o.className = 'ex30'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'Exportar esta tela');
    o.innerHTML = `<div><h2>Exportar esta tela</h2>${url ? `<img alt="Prévia do gráfico" src="${url}">` : ''}<div class="l">${png ? '<button type="button" class="p" data-ex="png">Gráfico (imagem)</button>' : ''}${tb ? '<button type="button" data-ex="csv">Tabela (Excel)</button>' : ''}<button type="button" data-ex="pdf">Página (PDF)</button><button type="button" data-ex="x">Fechar</button></div>${noMontar ? '<p>Para exportar um painel sozinho, abra ele em tela cheia.</p>' : ''}</div>`;
    const sai = () => { o.remove(); if (url) URL.revokeObjectURL(url); volta?.focus(); }; o.addEventListener('keydown', (e) => { if (e.key === 'Escape') sai(); if (e.key === 'Tab') { const b = [...o.querySelectorAll('button')], i = b.indexOf(d.activeElement); e.preventDefault(); b[(i + (e.shiftKey ? b.length - 1 : 1)) % b.length].focus(); } });
    o.addEventListener('click', (e) => { e.stopPropagation(); const k = e.target.dataset?.ex; if (e.target === o || k === 'x') return sai(); if (k === 'png') void entrega(png, nomeArq('.png')); if (k === 'csv') void entrega(new Blob(['\ufeff' + tb], { type: 'text/csv;charset=utf-8' }), nomeArq('.csv')); if (k === 'pdf') { sai(); w.print(); } }); d.body.appendChild(o); o.querySelector('button').focus();
  }
  d.addEventListener('click', (e) => { const b = e.target.closest?.('#bbg-export'); if (b) void exportar(b); });

  for (const def of [montar, lista, menu]) if (w.DiarioTerminalProExt?.register) w.DiarioTerminalProExt.register(def); else (w.__dtProExtFila = w.__dtProExtFila || []).push(def);
  w.DiarioTerminalMontar = Object.freeze({ MODELOS, PRONTAS, GRUPOS, lugares, iguais, csv, cota, busca, ehUS: (api, t) => ehUS(api, chave(t)), exportar, _t: () => T, _l: () => L });
})(window);
