/* v1730 — As criações novas do app dentro do Terminal, cada uma com o seu comando.
 * EUA por dentro (v1724/v1725/v1727), relógio do ciclo (v1707) e Forex (v1725): mesmas contas e mesmos arquivos do app.
 * Nenhum pedido novo à Cloudflare: os arquivos vêm do GitHub e as moedas são as listas que o Terminal já lê. */
(function (w) {
  'use strict';
  const d = w.document, EU = w.DiarioEuaPorDentro, RC = w.DiarioRelogio, FX = w.DiarioForex; if (!d) return;
  const E = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const N = (v, c = 2) => (Number.isFinite(v) ? v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }).replace('-', '−') : '—');
  /** comando, bloco do módulo dos EUA, nome da aba, apelidos */
  const TELAS = [
    ['HOJE', 'hoje', 'Hoje', ['EUAHOJE'], 'EUA hoje: só o que mudou desde o último pregão'],
    ['ESTUDAR', 'sin', 'Para estudar', ['ESTUDO', 'JUNTOS'], 'Compras para estudar: diretor, grandes fundos e tendência juntos'],
    ['FORCA', 'forca', 'Força do S&P', ['BREADTH', 'LARGURA'], 'Força do S&P 500 por dentro: quantas ações sobem de verdade'],
    ['DIR', 'ins', 'Diretores', ['DIRETORES', 'FORM4', 'FORMULARIO4'], 'Diretores e conselheiros dos EUA comprando ou vendendo'],
    ['13F', 'fun', 'Grandes fundos', ['FLNG', 'FUNDOS', 'BUFFETT'], 'Carteira dos grandes fundos dos EUA (13F)'],
    ['ETF', 'etf', 'ETFs', ['ETFS'], 'ETFs dos EUA: quem tem a ação, comparar dois, fluxo'],
    ['REDDIT', 'red', 'Reddit', ['WSB'], 'Ações dos EUA mais citadas no Reddit'],
    ['PREVIA', 'prev', 'Prévia da inflação', ['NOWCAST', 'CPIHOJE'], 'Prévia da inflação dos EUA, com o próprio acerto'],
    ['CARO', 'caro', 'Cara ou barata', ['CAPE', 'SHILLER'], 'Bolsa americana cara ou barata pela própria história']
  ];
  const DE = Object.fromEntries(TELAS.map((t) => [t[1], t[0]]));
  const CSS = `.nv30{--gf-bg:var(--bg);--gf-l1:var(--panel);--gf-l2:var(--panel2);--gf-l3:var(--panel3);--gf-bd:var(--line-hi);--gf-tx:var(--txt);--gf-tx2:var(--txt-dim);--gf-mut:var(--txt-dim);--gf-ac:var(--amber);--gf-ac-ink:#000;--gf-up:var(--green);--gf-dn:#ff6b61;--gf-mono:var(--mono);width:100%;min-width:0;height:100%;min-height:0;display:flex;flex-direction:column;background:var(--bg);color:var(--txt);font-size:14px;line-height:1.5}
.nv30-top{display:flex;flex-wrap:wrap;gap:4px 14px;align-items:baseline;padding:8px 12px;border-bottom:1px solid var(--line)}.nv30-top b{color:var(--amber);font-size:13px}.nv30-top small{color:var(--txt-dim);font-size:12px}.nv30-top .nv30-aula.nv30-aula{align-self:center;margin-left:auto;min-height:28px;padding:0 12px;border:1px solid #000;border-radius:0;background:#000;color:var(--amber);font:700 12px var(--mono);cursor:pointer}@media(max-width:900px){.nv30-top .nv30-aula.nv30-aula{min-height:40px;margin-left:0}}
.nv30-abas{display:flex;flex:none;gap:4px;padding:6px 12px;overflow-x:auto;touch-action:pan-x pan-y;scrollbar-width:none;border-bottom:1px solid var(--line)}.nv30-abas button{flex:none;min-height:40px;padding:0 12px;border:1px solid var(--line-hi);border-radius:4px;background:var(--panel2);color:var(--txt);font-size:13px;white-space:nowrap}.nv30-abas [aria-selected=true]{background:var(--amber);border-color:var(--amber);color:#000;font-weight:700}
.nv30-corpo{flex:1;min-height:0;overflow:auto;padding:12px}.nv30-corpo>*{max-width:1500px;margin-inline:auto!important}.nv30 .ed24.ed24{border-radius:6px;padding:14px 16px!important;margin-top:0!important}.nv30 :focus-visible{outline:2px solid var(--amber);outline-offset:2px}
.nv30 h3{font-size:15px;margin:0 0 6px}.nv30 .rc section{border-radius:6px}.nv30 .rc button{min-height:40px;padding:0 14px}
.nv30-2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.5fr);gap:12px;align-items:start}.nv30-p{min-width:0;padding:14px 16px;border:1px solid var(--line-hi);border-radius:6px;background:var(--panel)}.nv30-p+.nv30-p{margin-top:0}.nv30-n{font-size:12.5px;color:var(--txt-dim);margin-top:10px}
.nv30-seg{display:flex;gap:4px;margin-bottom:8px}.nv30-seg button{min-height:40px;padding:0 12px;border:1px solid var(--line-hi);border-radius:4px;background:var(--panel2);font-size:13px}.nv30-seg [aria-pressed=true]{background:var(--amber);color:#000;font-weight:700}
.nv30-f{list-style:none}.nv30-f li{display:grid;grid-template-columns:170px minmax(0,1fr) 70px;gap:10px;align-items:center;min-height:32px;font-size:13px}.nv30-f small{margin-left:8px;color:var(--txt-dim);font-size:12px}.nv30-f i{position:relative;height:10px;background:linear-gradient(90deg,transparent calc(50% - .5px),var(--txt-dim) 0,var(--txt-dim) calc(50% + .5px),transparent 0)}.nv30-f u{position:absolute;top:0;height:10px;background:#1f9d61}.nv30-f u.p{left:50%}.nv30-f u.m{right:50%;background:#d9443a}.nv30-f b{text-align:right;font-family:var(--mono)}.nv30 .up{color:var(--green)}.nv30 .dn{color:#ff6b61}
.nv30-tb{overflow-x:auto}.nv30-tb table{width:100%;border-collapse:collapse;font:12.5px var(--mono);font-variant-numeric:tabular-nums}.nv30-tb :is(th,td){padding:9px 8px;border-top:1px solid var(--line);text-align:right;white-space:nowrap}.nv30-tb th{color:var(--txt-dim);font-weight:600}.nv30-tb th:first-child{text-align:left}.nv30-tb tbody th{color:var(--amber)}
.nv30-g{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;align-items:end}.nv30-g label{min-width:0;font-size:12.5px;color:var(--txt-dim)}.nv30-g :is(input,select){display:block;width:100%;min-height:44px;margin-top:4px;padding:0 10px;border:1px solid var(--line-hi);border-radius:4px;background:var(--panel2);color:var(--txt);font-size:16px}
.nv30-k{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:12px;min-height:84px}.nv30-k div{padding:10px 12px;border-radius:4px;background:var(--panel2);min-width:0}.nv30-k small{display:block;color:var(--txt-dim);font-size:12px}.nv30-k b{display:block;font:600 18px/1.5 var(--mono);overflow-wrap:anywhere}.nv30-k p{grid-column:1/-1}
@media(max-width:900px){.nv30-2{grid-template-columns:minmax(0,1fr)}.nv30-g,.nv30-k{grid-template-columns:repeat(2,minmax(0,1fr))}.nv30-f li{grid-template-columns:44px minmax(0,1fr) 66px}.nv30-f small{display:none}.nv30-corpo{padding:8px}.nv30-p{padding:12px}}`;
  function css() { if (d.getElementById('nv30-css')) return; const s = d.createElement('style'); s.id = 'nv30-css'; s.textContent = CSS; d.head.appendChild(s); }
  /* v1757: aula das telas do mundo, na faixa do título. O botão só aparece com a voz completa; o índice é pedido uma vez. */
  const COM_AULA = new Set(['TENSAO', 'AVIOES', 'WIRP', 'GC', 'COT', 'TEIA', 'TOPO']); let aulaPedida = false;
  function aula(tit) {
    const V = w.DiarioVideoaula, tela = String(tit).split(' ')[0]; if (!V?.liberada || !COM_AULA.has(tela)) return ''; const id = tela === 'TOPO' ? 'tela-tempo' : 'tela-mundo'; if (V.liberada(id)) return `<button type="button" class="nv30-aula" data-videoaula="${id}"${tela === 'TOPO' ? ' data-videoaula-parte="É topo?"' : ''}>▶ Entender esta tela</button>`;
    if (!aulaPedida) { aulaPedida = true; Promise.resolve(V.indice?.()).then(() => { if (V.liberada(id) && !d.activeElement?.matches?.('input,select')) w.DiarioTerminalProExt?.api?.renderWorkspace?.(); }).catch(() => {}); } return '';
  }
  const casca = (tit, sub, corpo, abas = '') => { css(); return `<div class="nv30"><div class="nv30-top"><b>${E(tit)}</b><small>${E(sub)}</small>${aula(tit)}</div>${abas}<div class="nv30-corpo"${abas ? ' id="nv30-corpo" role="tabpanel" tabindex="0"' : ''}>${corpo}</div></div>`; };

  /* ---------- EUA por dentro: um comando por bloco, com as abas em cima ---------- */
  const barra = (fn) => `<div class="nv30-abas" role="tablist" aria-label="EUA por dentro">${TELAS.map(([f, , n]) => `<button type="button" role="tab" id="nv30-${f}" aria-controls="nv30-corpo" aria-selected="${f === fn}" tabindex="${f === fn ? 0 : -1}" data-x-fn="${f}">${E(n)}</button>`).join('')}</div>`;
  const fns = !EU ? [] : TELAS.map(([fn, bloco, nome, aliases, titulo]) => ({
    fn, aliases, titulo,
    load: () => EU.carregar(bloco),
    render: () => casca(fn === nome.toUpperCase() ? fn : fn + ' · ' + nome, titulo, EU.janela(bloco), barra(fn)),
    click(api, t) {
      const v = t.closest('[data-ed-vai]'); if (v) { api.abrir(v.dataset.edVai === 'fx' ? 'FXC' : DE[v.dataset.edBloco] || 'HOJE'); return true; }
      const a = t.closest('[data-fa-abrir]'); if (a) { api.abrir('FICHA', a.dataset.faAbrir); return true; }
      return false;
    }
  }));

  /* ---------- relógio do ciclo ---------- */
  if (RC) fns.push({ fn: 'RELOGIO', aliases: ['CICLO', 'CLOCK'], titulo: 'Relógio do ciclo: lucro das empresas e condições financeiras, EUA e Brasil',
    load: (api) => { RC.pintarCom(() => { if (api.state.fn === 'RELOGIO') api.renderWorkspace(); }); },
    render: () => casca('RELÓGIO · Ciclo do mercado', 'Lucro das empresas × condições financeiras, mês a mês', RC.html()) });

  /* ---------- é topo? (v1775) ---------- */
  const TP = w.DiarioTopo; if (TP) fns.push({ fn: 'TOPO', aliases: ['BOLHA', 'BENNER'], titulo: 'É topo? Sinais de exagero nos EUA e o calendário de Benner testado',
    load: (api) => { TP.pintarCom(() => { if (api.state.fn === 'TOPO') api.renderWorkspace(); }); TP.carregar(); },
    render: () => casca('TOPO · A bolsa está no topo?', 'Oito sinais, calendário de Benner e o que confere na tese', TP.html()) });

  /* ---------- FXC: força das moedas, tabela cruzada e lote ---------- */
  const Q = { per: 'd1', par: 'EURUSD', ent: '', stop: '', risco: 100, alav: 100 };
  try { const g = JSON.parse(w.localStorage?.getItem('dt-fxc') || 'null'); if (/^[A-Z]{6}$/.test(g?.par || '')) Q.par = g.par; if (g?.risco > 0) Q.risco = +g.risco; if (g?.alav > 0) Q.alav = +g.alav; } catch { /* sem armazenamento */ }
  const guarda = () => { try { w.localStorage.setItem('dt-fxc', JSON.stringify({ par: Q.par, risco: Q.risco, alav: Q.alav })); } catch { /* sem armazenamento */ } };
  const PARES = ['EURUSD', 'GBPUSD', 'USDJPY', 'USDCHF', 'USDCAD', 'AUDUSD', 'NZDUSD', 'EURGBP', 'EURJPY', 'EURCHF', 'EURCAD', 'EURAUD', 'EURNZD', 'GBPJPY', 'GBPCHF', 'GBPCAD', 'GBPAUD', 'GBPNZD', 'AUDJPY', 'AUDNZD', 'AUDCAD', 'AUDCHF', 'NZDJPY', 'NZDCAD', 'NZDCHF', 'CADJPY', 'CADCHF', 'CHFJPY', 'XAUUSD'];
  const px = (s) => FX.preco(s), sinal = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v));
  function painelForca() {
    const l = FX.forca((p) => Number(FX.item(p)?.[Q.per] ?? NaN)), seg = `<div class="nv30-seg" role="group" aria-label="Período">${[['d1', 'Hoje'], ['m1', 'No mês']].map(([k, n]) => `<button type="button" data-fxc-per="${k}" aria-pressed="${Q.per === k}">${n}</button>`).join('')}</div>`;
    if (!l) return seg + '<p class="nv30-n" role="status">Carregando as moedas…</p>'; const max = Math.max(...l.map((x) => Math.abs(x.v)), 0.01);
    return seg + `<ul class="nv30-f">${l.map((x) => `<li><span><b>${x.m}</b><small>${FX.MOEDAS[x.m]}</small></span><i aria-hidden="true"><u class="${x.v >= 0 ? 'p' : 'm'}" style="width:${((Math.abs(x.v) / max) * 50).toFixed(1)}%"></u></i><b class="${x.v > 0 ? 'up' : x.v < 0 ? 'dn' : ''}">${sinal(x.v)}%</b></li>`).join('')}</ul><p class="nv30-n">Média de quanto cada moeda andou contra as outras sete. Mostra o que já aconteceu, não o próximo movimento.</p>`;
  }
  function painelTabela() {
    const M = Object.keys(FX.MOEDAS), cel = (a, b) => { const v = px(a + b); return a === b ? '·' : v > 0 ? N(v, v >= 100 ? 2 : 4) : '—'; };
    return `<div class="nv30-tb" tabindex="0" role="region" aria-label="Tabela cruzada das moedas"><table data-tab-off><thead><tr><th scope="col">1 unidade de</th>${M.map((b) => `<th scope="col">${b}</th>`).join('')}</tr></thead><tbody>${M.map((a) => `<tr><th scope="row">${a}</th>${M.map((b) => `<td>${cel(a, b)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="nv30-n">Cada linha mostra quanto 1 unidade vale nas outras moedas. Par que não está nas listas sai da conta pelos dois pares com o dólar.</p>`;
  }
  function resultado() {
    const ouro = Q.par === 'XAUUSD', base = Q.par.slice(0, 3), cota = Q.par.slice(3), ent = Q.ent === '' ? px(Q.par) : FX.num(Q.ent), r = FX.lote({ entrada: ent, stop: FX.num(Q.stop), risco: +Q.risco, contrato: ouro ? 100 : 1e5, cambio: FX.emDolar(cota, px), alav: +Q.alav, base: ouro ? NaN : FX.emDolar(base, px) });
    if (r.falta) return `<p class="nv30-n">${!(ent > 0) ? 'Sem preço agora: digite a entrada.' : 'Digite o preço do stop para ver o lote.'}</p>`; if (r.igual) return '<p class="nv30-n">O stop está igual à entrada.</p>';
    if (r.minimo) return `<p role="status">Stop longo demais para US$ ${N(+Q.risco)}: o menor lote (0,01) já arrisca US$ ${N(r.minimo)}.</p>`;
    const k = (t, v, s) => `<div><small>${t}</small><b>${v}</b><small>${s}</small></div>`;
    return k(r.lado === 'C' ? 'Compra de' : 'Venda de', N(r.lotes) + ' lote', r.lado === 'C' ? 'stop abaixo da entrada' : 'stop acima da entrada') + k('Perde no stop', 'US$ ' + N(r.risco), 'sem contar o spread') + k('Margem usada', 'US$ ' + N(r.margem), 'alavancagem 1:' + N(+Q.alav, 0)) + k('Alvo de 2 vezes o risco', N(r.alvo2, FX.casas(Q.par, ent)), 'ganha US$ ' + N(r.ganho2));
  }
  const agora = () => { const p = px(Q.par); return p > 0 ? 'agora ' + N(p, FX.casas(Q.par, p)) : 'preço de agora'; };
  const poe = (id, h) => { const e = d.getElementById(id); if (e && e.__h !== h) { e.__h = h; e.innerHTML = h; } };
  const vivo = () => { poe('fxc-f', painelForca()); poe('fxc-t', painelTabela()); poe('fxc-r', resultado()); const e = d.getElementById('fxc-en'); if (e) e.placeholder = agora(); };
  if (FX) fns.push({ fn: 'FXC', aliases: ['LOTE', 'FORCAFX', 'CROSS', 'MOEDAS'], titulo: 'Moedas: força de cada uma, tabela cruzada e lote pelo risco',
    load: async (api) => { FX.usarFonte((k) => api.state.cache.cotacoes?.[k]); await api.ensureCotacoes(); },
    render(api) {
      FX.usarFonte((k) => api.state.cache.cotacoes?.[k]); const f = (id, r, v, x = '') => `<label for="${id}">${r}<input id="${id}" inputmode="decimal" autocomplete="off" value="${E(v)}" ${x}></label>`;
      return casca('FXC · Moedas', 'Força, tabela cruzada e lote pelo risco', `<div class="nv30-2"><section class="nv30-p"><h3>Força das moedas</h3><div id="fxc-f">${painelForca()}</div></section><section class="nv30-p"><h3>Tabela cruzada</h3><div id="fxc-t">${painelTabela()}</div></section></div><section class="nv30-p" style="margin-top:12px!important"><h3>Lote pelo risco</h3><div class="nv30-g"><label for="fxc-pa">Ativo<select id="fxc-pa">${PARES.map((p) => `<option${p === Q.par ? ' selected' : ''}>${p}</option>`).join('')}</select></label>${f('fxc-en', 'Entrada', Q.ent, `placeholder="${agora()}"`)}${f('fxc-st', 'Stop', Q.stop, 'placeholder="preço do stop"')}${f('fxc-ri', 'Quanto arriscar (US$)', Q.risco)}${f('fxc-al', 'Alavancagem (1 para)', Q.alav)}</div><div class="nv30-k" id="fxc-r" aria-live="polite">${resultado()}</div><p class="nv30-n">Lote sempre arredondado para baixo. Só calcula: não envia ordem. Contrato padrão do MetaTrader 5 (100 mil da moeda; ouro, 100 onças): confira na corretora.</p></section>`);
    },
    live: vivo,
    click(api, t) { const b = t.closest('[data-fxc-per]'); if (!b) return false; Q.per = b.dataset.fxcPer; vivo(); d.querySelector(`[data-fxc-per="${Q.per}"]`)?.focus({ preventScroll: true }); return true; }
  });
  d.addEventListener('input', (e) => { const k = { 'fxc-en': 'ent', 'fxc-st': 'stop', 'fxc-ri': 'risco', 'fxc-al': 'alav' }[e.target.id]; if (!k) return; Q[k] = k === 'risco' || k === 'alav' ? FX.num(e.target.value) : e.target.value; guarda(); poe('fxc-r', resultado()); });
  d.addEventListener('change', (e) => { if (e.target.id !== 'fxc-pa') return; Q.par = e.target.value; Q.ent = Q.stop = ''; for (const i of ['fxc-en', 'fxc-st']) d.getElementById(i).value = ''; guarda(); vivo(); });
  d.addEventListener('keydown', (e) => { const t = e.target.closest?.('.nv30-abas [role=tab]'); if (!t || !/^Arrow(Left|Right)$/.test(e.key)) return; e.preventDefault(); const f = [...t.parentNode.children], n = f[(f.indexOf(t) + (e.key === 'ArrowRight' ? 1 : f.length - 1)) % f.length], id = n.id; n.click(); d.getElementById(id)?.focus(); });
  for (const def of fns) if (w.DiarioTerminalProExt?.register) w.DiarioTerminalProExt.register(def); else (w.__dtProExtFila = w.__dtProExtFila || []).push(def);
  w.DiarioTerminalNovidades = Object.freeze({ TELAS, fns, casca, _q: Q });
})(window);
