/* v1447 — Tela da memória histórica: "Isso já aconteceu antes?"
 * Abre como folha sobre a tela atual (ficha do ativo, Máquina do Tempo ou chamada direta) e some ao fechar.
 * Só desenha: números vêm do DiarioHistoricoMotor, dados do DiarioHistoricoDados. Sem timers, sem polling.
 */
(function (w) {
  'use strict';
  if (w.DiarioHistoricoUI) return;
  const VERSAO = 1447;
  const D = () => w.DiarioHistoricoDados, M = () => w.DiarioHistoricoMotor;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[x]));
  const num = (x, c = 1) => (typeof x === 'number' && Number.isFinite(x) ? x.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }) : '—');
  const sn = (x) => (typeof x === 'number' && Number.isFinite(x) ? (x > 0 ? '+' : '') + num(x) + '%' : '—');
  const cor = (x) => (typeof x === 'number' ? (x > 0 ? 'hs-g' : x < 0 ? 'hs-r' : '') : 'hs-m');
  const dataBR = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '—');
  const NOME = { IBOV: 'Ibovespa', USDBRL: 'Dólar', BTC: 'Bitcoin' };
  const nomeAtivo = (t) => NOME[t] || t;
  let ctrl = null, cssOk = false, ultimo = null;

  function css() {
    const d = w.document; if (cssOk || !d?.head) return; cssOk = true;
    const s = d.createElement('style');
    s.textContent = `
.hs1447-ov{position:fixed;inset:0;z-index:9000;background:rgba(5,7,12,.72);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);display:flex;align-items:flex-end;justify-content:center}
.hs1447{width:min(760px,100%);max-height:92vh;overflow:auto;background:#0B0E15;border:1px solid #1E232E;border-radius:16px 16px 0 0;padding:16px 16px calc(16px + env(safe-area-inset-bottom));color:#E2E8F0;font-variant-numeric:tabular-nums;font-size:14px}
@media(min-width:800px){.hs1447-ov{align-items:center}.hs1447{border-radius:16px}}
.hs1447 h2{font-size:18px;margin:0}.hs1447 h3{font-size:13px;letter-spacing:.04em;text-transform:uppercase;color:#94A3B8;margin:18px 0 8px}
.hs-top{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px}
.hs-btn{min-height:40px;min-width:40px;padding:6px 12px;border-radius:10px;border:1px solid #1E232E;background:#0F1420;color:#F8FAFC;font-size:13px;cursor:pointer}.hs-btn.hs-pri{border-color:#93C5FD;color:#93C5FD}
.hs-form{display:flex;gap:8px}.hs-form input{flex:1;min-height:40px;border-radius:10px;border:1px solid #1E232E;background:#0F1420;color:#F8FAFC;padding:0 12px;font-size:14px}
.hs-chips{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}.hs-chips button{font-size:12px}
.hs-ans{border:1px solid #1E232E;border-radius:12px;padding:10px 12px;margin:8px 0;background:#0F1420}.hs-ans dt{color:#CBD5E1;font-weight:600;margin-bottom:4px}.hs-ans dd{margin:0;line-height:1.5}
.hs-m{color:#94A3B8}.hs-s{font-size:12px;color:#64748B}.hs-g{color:#86EFAC}.hs-r{color:#FCA5A5}.hs-y{color:#FDE68A}
.hs-tab{width:100%;border-collapse:collapse;font-size:13px}.hs-tab th,.hs-tab td{padding:6px 4px;border-bottom:1px solid #1E232E;text-align:right}.hs-tab th:first-child,.hs-tab td:first-child{text-align:left}
.hs-wrap{overflow-x:auto}.hs-ev{border-top:1px solid #1E232E;padding:10px 0}.hs-ev b{display:block}.hs-li{margin:4px 0 0 16px;padding:0}.hs-li li{margin:3px 0}
.hs-q{border-left:3px solid #93C5FD;padding:6px 10px;margin:6px 0;background:#0F1420;border-radius:6px}.hs-lac{color:#FDE68A;font-size:12px}
.hs-acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}.hs-load{color:#94A3B8;padding:20px 0}`;
    d.head.appendChild(s);
  }

  /* ---------- Resposta ---------- */
  function htmlResposta(r) {
    if (!r) return '';
    if (r.erro) return `<p class="hs-lac">${esc(r.erro)}</p>`;
    const e = r.reacao.estatistica, alvo = nomeAtivo(r.alvo);
    const est = (x) => (x?.n ? `<b class="${cor(x.mediana)}">${sn(x.mediana)}</b> <span class="hs-s">mediana · ${x.positivos} de ${x.n} subiram</span>` : '<span class="hs-m">sem preço</span>');
    const cmp = r.cenario.maisParecido;
    const blocos = [
      ['Isso já aconteceu antes?', esc(r.jaAconteceu)],
      ['Quando aconteceu?', r.quando.length ? r.quando.map((q) => `${dataBR(q.data)} · ${esc(q.titulo)}`).join('<br>') : '—'],
      ['Quais ativos foram afetados?', r.ativos.length ? esc(r.ativos.map(nomeAtivo).join(', ')) + '<div class="hs-s">Mais expostos por curadoria; a tabela abaixo mostra o que de fato aconteceu com cada um.</div>' : '—'],
      [`Como ${esc(alvo)} reagiu?`, `1 pregão: ${est(e[1])}<br>5 pregões: ${est(e[5])}<br>30 pregões: ${est(e[30])}`],
      ['O que se pensava antes?', r.antes.length ? r.antes.map((a) => `<div class="hs-q"><span class="hs-s">${dataBR(a.data)} · ${esc(a.titulo)}</span>${a.consenso ? `<div>${esc(a.consenso.texto)} <span class="hs-s">(${esc(a.consenso.fonte)})</span></div>` : ''}${a.opinioes.map((o) => `<div>${esc(o.origem)} em ${dataBR(o.em)}: ${esc(o.titulo)}${o.resultado ? ` <span class="${o.resultado.status === 'acerto' ? 'hs-g' : o.resultado.status === 'erro' ? 'hs-r' : 'hs-y'}">→ ${esc(o.resultado.status)}</span>` : ''}</div>`).join('')}</div>`).join('') : '<span class="hs-m">Nenhuma opinião registrada antes dessas datas.</span>'],
      ['Qual foi o resultado depois?', r.linhas.length ? r.linhas.map((l) => { const x = l.reacoes[r.alvo] || l.reacoes.IBOV; return `${dataBR(l.data)}: ${x ? `${sn(x.janelas[30]?.pct)} em 30 pregões, pior ponto ${sn(x.pior)}${x.voltouEm != null ? x.voltouEm === 0 ? ', não caiu no dia' : `, voltou ao preço de antes em ${x.voltouEm} pregões` : ', não voltou ao preço de antes em 30 pregões'}` : '<span class="hs-m">sem preço</span>'}`; }).join('<br>') : '—'],
      ['Algum livro da biblioteca explica?', r.livros.length ? r.livros.map((l) => `<div class="hs-q"><b>${esc(l.obra)}</b><div class="hs-s">“${esc(l.trecho)}…”</div></div>`).join('') : '<span class="hs-m">Nenhum trecho ligado neste aparelho. Importe livros em Estudos → Biblioteca.</span>'],
      ['O cenário de hoje é parecido?', cmp ? `<b>${esc(cmp.leitura)}</b> <span class="hs-s">(comparado a ${esc(cmp.titulo)}, ${cmp.score ?? '—'}% parecido)</span>${cmp.importantes.length ? `<ul class="hs-li hs-y">${cmp.importantes.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}${cmp.semelhancas.length ? `<ul class="hs-li hs-g">${cmp.semelhancas.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}${cmp.diferencas.length ? `<ul class="hs-li hs-m">${cmp.diferencas.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}` : '<span class="hs-m">Sem dados para comparar agora.</span>'],
    ];
    const tabela = r.linhas.map((l) => {
      const ativos = Object.keys(l.reacoes);
      const rows = ativos.map((t) => { const x = l.reacoes[t]; return `<tr><td>${esc(nomeAtivo(t))}</td><td class="${cor(x.janelas[1]?.pct)}">${sn(x.janelas[1]?.pct)}</td><td class="${cor(x.janelas[5]?.pct)}">${sn(x.janelas[5]?.pct)}</td><td class="${cor(x.janelas[30]?.pct)}">${sn(x.janelas[30]?.pct)}</td><td class="hs-r">${sn(x.pior)}</td></tr>`; }).join('');
      const fontes = (l.fontes || []).map((f) => (f.url ? `<a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">${esc(f.nome)}</a>` : esc(f.nome))).join(' · ');
      return `<div class="hs-ev"><b>${dataBR(l.data)} · ${esc(l.titulo)}</b><div class="hs-s">${esc(l.porque.join(' · '))}</div>
        ${rows ? `<div class="hs-wrap"><table class="hs-tab"><thead><tr><th>Ativo</th><th>1 pregão</th><th>5</th><th>30</th><th>Pior</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<div class="hs-m">Sem preços para essa data.</div>'}
        ${l.cenario?.tendencia ? `<div class="hs-s">Véspera: Ibovespa em ${esc(l.cenario.tendencia)}, ${sn(l.cenario.drawdown)} do topo, volatilidade ${num(l.cenario.vol20)}%${l.cenario.selic ? `, Selic ${num(l.cenario.selic.valor, 2)}%` : ''}</div>` : ''}
        ${fontes ? `<div class="hs-s">Fontes: ${fontes}</div>` : ''}</div>`;
    }).join('');
    return `<dl>${blocos.map(([t, h]) => `<div class="hs-ans"><dt>${t}</dt><dd>${h}</dd></div>`).join('')}</dl>
      ${tabela ? `<h3>Caso a caso</h3>${tabela}` : ''}
      ${r.lacunas.length ? `<h3>O que falta</h3><ul class="hs-li">${r.lacunas.map((t) => `<li class="hs-lac">${esc(t)}</li>`).join('')}</ul>` : ''}
      <p class="hs-s">${esc(r.nota)} Preços: Yahoo Finance via servidor do Diário. Catálogo v${esc(r.catalogoVersao)}.</p>`;
  }

  function htmlFolha(o) {
    const sug = o.tk ? [`${o.tk} já passou por crise parecida?`, `Como ${o.tk} reage a alta de juros?`, `Eleição mexe com ${o.tk}?`] : ['Alta de juros: como a bolsa reagiu?', 'Guerra no Oriente Médio e petróleo', 'Crise bancária: já aconteceu antes?'];
    return `<div class="hs1447" role="dialog" aria-modal="true" aria-label="Memória histórica">
      <div class="hs-top"><h2>Isso já aconteceu antes?</h2><button type="button" class="hs-btn" data-hist-fechar="1" aria-label="Fechar">✕</button></div>
      <form class="hs-form" data-hist-form="1"><input type="text" name="q" maxlength="200" placeholder="Pergunte sobre um acontecimento ou ativo" value="${esc(o.pergunta || '')}" autocomplete="off" aria-label="Pergunta"><button type="submit" class="hs-btn hs-pri">Investigar</button></form>
      <div class="hs-chips">${sug.map((s) => `<button type="button" class="hs-btn" data-hist-sug="${esc(s)}">${esc(s)}</button>`).join('')}</div>
      <div data-hist-res>${o.eventoId || o.pergunta ? '<p class="hs-load">Buscando acontecimentos e medindo os preços…</p>' : '<p class="hs-m">O app procura acontecimentos parecidos, mede a reação dos preços, mostra o que se pensava antes, os livros ligados e compara com hoje.</p>'}</div>
      <div class="hs-acts"><button type="button" class="hs-btn" data-hist-exp="1">Salvar backup</button><button type="button" class="hs-btn" data-hist-imp="1">Restaurar backup</button></div>
    </div>`;
  }

  /* ---------- Abrir, investigar, fechar ---------- */
  let estado = { tk: null };
  function fechar() { ctrl?.abort(); ctrl = null; w.document.querySelector('.hs1447-ov')?.remove(); }
  async function rodar(o) {
    const box = w.document.querySelector('.hs1447 [data-hist-res]'); if (!box || !D()) return;
    ctrl?.abort(); ctrl = new AbortController(); const sig = ctrl.signal;
    box.innerHTML = '<p class="hs-load">Buscando acontecimentos e medindo os preços…</p>';
    try {
      await D().arquivarOpinioes().catch(() => {});
      const r = await D().investigar({ pergunta: o.pergunta || '', tk: o.tk || null, eventoId: o.eventoId || null, signal: sig });
      if (sig.aborted) return;
      ultimo = r; box.innerHTML = htmlResposta(r);
    } catch (e) { if (!sig.aborted) box.innerHTML = `<p class="hs-lac">Não consegui terminar a investigação (${esc(e?.message || 'erro')}). Tente de novo.</p>`; }
  }
  function abrir(o = {}) {
    css(); fechar(); estado = { tk: o.tk || null };
    const ov = w.document.createElement('div'); ov.className = 'hs1447-ov'; ov.innerHTML = htmlFolha(o);
    ov.addEventListener('click', (e) => { if (e.target === ov) fechar(); });
    w.document.body.appendChild(ov);
    if (o.eventoId || o.pergunta) rodar(o);
    else ov.querySelector('input')?.focus?.();
  }

  async function salvarBackup() {
    const j = await D().exportar();
    const blob = new Blob([JSON.stringify(j)], { type: 'application/json' });
    const a = w.document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'diario-memoria-historica-' + new Date().toISOString().slice(0, 10) + '.json';
    w.document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    aviso(`Backup salvo: ${j.opinioes.length} opiniões, ${j.investigacoes.length} investigações.`);
  }
  function restaurarBackup() {
    const inp = w.document.createElement('input'); inp.type = 'file'; inp.accept = 'application/json,.json';
    inp.onchange = async () => {
      const f = inp.files?.[0]; if (!f) return;
      try { const r = await D().importar(JSON.parse(await f.text())); aviso(r.ok ? `Restaurado: ${r.opinioes} opiniões, ${r.investigacoes} investigações${r.extra.length ? ', ' + r.extra.join(' e ') : ''}.` : r.erro); }
      catch { aviso('Arquivo inválido.'); }
    };
    inp.click();
  }
  function aviso(t) { const box = w.document.querySelector('.hs1447 .hs-acts'); if (!box) return; let p = box.querySelector('.hs-s'); if (!p) { p = w.document.createElement('p'); p.className = 'hs-s'; p.style.width = '100%'; box.appendChild(p); } p.textContent = t; }

  /* ---------- Ficha do ativo ---------- */
  function htmlFicha(tk) {
    return `<p class="fa-mut" style="margin:0 0 8px">Acontecimentos parecidos que já mexeram com ${esc(tk)}, a reação medida e a comparação com hoje.</p>
      <div class="hs-chips"><button type="button" class="hs-btn hs-pri" data-hist-abrir="${esc(tk)}">Investigar ${esc(tk)}</button><button type="button" class="hs-btn" data-hist-abrir="${esc(tk)}" data-hist-perg="Como ${esc(tk)} reage a alta de juros?">Alta de juros</button><button type="button" class="hs-btn" data-hist-abrir="${esc(tk)}" data-hist-perg="${esc(tk)} em crise: já aconteceu antes?">Crises</button></div>
      <div data-hist-ficha></div>`;
  }
  /* Mostra a última investigação guardada para o ativo (sem rede). */
  async function pintarFicha(tk, body, sig) {
    const box = body?.querySelector?.('[data-fa-sec="memhist"] [data-hist-ficha]'); if (!box || !D()) return;
    const inv = (await D().investigacoes().catch(() => [])).find((x) => x.alvo === tk);
    if (sig?.aborted || !inv) return;
    const e = inv.estatistica?.[5];
    box.innerHTML = `<p class="hs-s" style="margin:6px 0 0">Última investigação (${dataBR(inv.em)}): ${e?.n ? `mediana ${sn(e.mediana)} em 5 pregões, ${e.positivos} de ${e.n} subiram` : 'sem preço medido'}${inv.cenario ? ` · cenário ${inv.cenario.score}% parecido` : ''}.</p>`;
  }

  if (w.document?.addEventListener) {
    w.document.addEventListener('click', (e) => {
      const el = e.target?.closest?.('[data-hist-ev],[data-hist-abrir],[data-hist-fechar],[data-hist-sug],[data-hist-exp],[data-hist-imp],[data-hist-geral]');
      if (!el) return;
      if (el.dataset.histEv) { e.preventDefault(); abrir({ eventoId: el.dataset.histEv }); }
      else if (el.dataset.histAbrir) { e.preventDefault(); const tk = el.dataset.histAbrir; abrir({ tk, pergunta: el.dataset.histPerg || `${tk}: isso já aconteceu antes?` }); }
      else if (el.dataset.histGeral) { e.preventDefault(); abrir({}); }
      else if (el.dataset.histFechar) fechar();
      else if (el.dataset.histSug) { const inp = w.document.querySelector('.hs1447 input[name="q"]'); if (inp) inp.value = el.dataset.histSug; rodar({ pergunta: el.dataset.histSug, tk: estado.tk }); }
      else if (el.dataset.histExp) salvarBackup().catch(() => aviso('Não consegui salvar o backup.'));
      else if (el.dataset.histImp) restaurarBackup();
    });
    w.document.addEventListener('submit', (e) => {
      const f = e.target?.closest?.('[data-hist-form]'); if (!f) return;
      e.preventDefault(); const q = String(f.q?.value || '').trim(); if (q) rodar({ pergunta: q, tk: estado.tk });
    });
    w.document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && w.document.querySelector('.hs1447-ov')) fechar(); });
  }

  w.DiarioHistoricoUI = Object.freeze({ VERSAO, abrir, fechar, htmlResposta, htmlFicha, pintarFicha, ultimo: () => ultimo });
})(typeof window !== 'undefined' ? window : globalThis);
