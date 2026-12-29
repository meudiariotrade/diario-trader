/* v1721 — Exness no Forex (conta, posições abertas e operações encerradas).
 * Os dados vêm da ponte bridge-mt5/ponte_mt5.py, que só lê o MetaTrader 5. O app não envia ordem.
 * Leitura econômica: 1 consulta ao abrir o app; com o Forex na tela, 20 s com posição aberta e 2 min sem posição.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (!root.DiarioExness) { root.DiarioExness = api; api.iniciar(); }
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const LS_FILA = 'diario-exness-fila', LS_TEM = 'diario-exness-tem', ID = 'exn-cartao';
  const E = { avisou: 0, contas: null, pend: {}, busy: 0, lido: 0, err: '', html: '' };
  const h = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (v, max = 5) => v == null || !Number.isFinite(+v) ? '–' : (+v).toLocaleString('pt-BR', { maximumFractionDigits: max });
  const din = (v, m) => { try { return (+v || 0).toLocaleString('pt-BR', { style: 'currency', currency: m || 'USD' }); } catch { return num(v, 2) + ' ' + m; } };
  const sinal = (v, m) => (+v > 0 ? '+' : '') + din(v, m);
  const cor = (v) => (+v > 0 ? 'g' : +v < 0 ? 'r' : '');
  const guarda = {
    ler() { try { return JSON.parse(localStorage.getItem(LS_FILA) || '{}') || {}; } catch { return {}; } },
    por(o) { try { localStorage.setItem(LS_FILA, JSON.stringify(o)); } catch {} },
    tem(v) { try { if (v) localStorage.setItem(LS_TEM, '1'); return localStorage.getItem(LS_TEM) === '1'; } catch { return false; } },
  };

  /* ---------- contas puras ---------- */
  /** Operação da ponte → operação da aba Forex (em US$). dolar = quantos reais vale 1 dólar nas configurações do app. */
  function converter(r, dolar, brLocal, agora) {
    const pos = (v) => Number.isFinite(+v) && +v > 0;
    if (!r || !/^mt[0-9a-f]{14}$/.test(r.id) || !r.ativo || !['C', 'V'].includes(r.lado) || !pos(r.lotes) || !pos(r.entrada) || !pos(r.saida) ||
      r.resultado == null || !Number.isFinite(+r.resultado) || !Number.isFinite(Date.parse(r.abertura)) || !Number.isFinite(Date.parse(r.fechamento))) return null;
    const k = r.moeda === 'USD' ? 1 : r.moeda === 'BRL' && pos(dolar) ? 1 / dolar : null;
    if (k == null) return null;
    const c = (v) => +((+v || 0) * k).toFixed(2);
    return { id: r.id, s: r.ativo, side: r.lado, entry: String(r.entrada), stop: r.stop ? String(r.stop) : '', target: r.alvo ? String(r.alvo) : '',
      lots: +r.lotes, rk: c(r.risco), nota: '', st: 'closed', dt: brLocal(r.abertura), dtx: brLocal(r.fechamento), x: String(r.saida),
      res: c(r.resultado), cost: c(r.custos), orig: 'mt5', conta: r.conta, u: agora, ...(r.fiscal && typeof r.fiscal === 'object' ? { sv: { origem: 'exness', inteira: !!r.fiscal.inteira, tarde: r.fiscal.tarde ?? null, mov: Array.isArray(r.fiscal.mov) ? r.fiscal.mov.slice(0, 20) : [], tocou: typeof r.fiscal.tocou === 'boolean' ? r.fiscal.tocou : null } } : {}) };
  }
  /** A mesma operação já lançada à mão (mesmo ativo, lado, lotes e entrada, com até 10 minutos de diferença). */
  function jaLancada(op, ops) {
    const t = Date.parse(op.dt);
    return ops.some((a) => a.orig !== 'mt5' && a.s === op.s && a.side === op.side && +a.lots === op.lots && +a.entry === +op.entry && Math.abs(Date.parse(a.dt) - t) <= 6e5);
  }
  function situacao(c, agora) {
    const s = Math.max(0, (agora - Date.parse(c.em)) / 1000);
    if (s <= ((c.posicoes || []).length ? 90 : 1500)) return { viva: true, texto: 'AO VIVO' };
    const m = Math.round(s / 60);
    return { viva: false, texto: 'Parada há ' + (m < 60 ? m + ' min' : m < 2880 ? Math.round(m / 60) + ' h' : Math.round(m / 1440) + ' dias') };
  }

  /* ---------- tela ---------- */
  function linhas(c) {
    const p = c.posicoes || [];
    if (!p.length) return '<div class="sm mut" style="margin-top:10px">Nenhuma posição aberta.</div>';
    return '<div style="margin-top:10px">' + p.map((x) => `<div class="top" style="padding:10px 0;border-top:1px solid var(--bd);gap:12px"><div style="min-width:0"><b>${h(x.ativo)}</b> · ${x.lado === 'C' ? 'Compra' : 'Venda'} ${num(x.lotes, 2)} lote(s)<div class="sm mut">${num(x.entrada)} → ${num(x.agora)} · ${x.stop ? 'stop ' + num(x.stop) : '<span class="r" style="font-weight:700">SEM STOP</span>'}${x.alvo ? ' · alvo ' + num(x.alvo) : ''}</div></div><b class="rt ${cor(x.resultado)}" style="white-space:nowrap;font-variant-numeric:tabular-nums">${sinal(x.resultado, c.moeda)}</b></div>`).join('') + '</div>';
  }
  function bloco(c, agora) {
    const st = situacao(c, agora), kv = (t, v, k) => `<div class="card" style="margin:0!important"><span class="mut sm">${t}</span><b class="${k || ''}" style="font-variant-numeric:tabular-nums">${v}</b></div>`;
    const n = (E.pend[c.conta] || []).length, nome = /exness/i.test(c.corretora) ? 'Exness' : c.corretora;
    return `<div class="card"><div class="top"><b>${h(nome)} · final ${h(c.final)}${c.real ? '' : ' · DEMO'}</b><span class="chip ${st.viva ? 'g' : ''}">${st.texto}</span></div>
<div class="kv" style="margin-top:10px">${kv('Saldo', din(c.saldo, c.moeda))}${kv('Patrimônio', din(c.patrimonio, c.moeda))}${kv('Em aberto', sinal(c.aberto, c.moeda), cor(c.aberto))}${kv('Margem livre', din(c.livre, c.moeda))}</div>${linhas(c)}${
      n ? `<div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--bd)"><b>${n} operação(ões) antiga(s) na corretora</b><div class="sm mut" style="margin:4px 0 8px">Você já tem lançamentos no Forex. Se parte delas já foi lançada em "Lucros", trazer tudo soma duas vezes.</div><div class="g2"><button class="btn" data-exn="todas" data-conta="${h(c.conta)}">Trazer as ${n}</button><button class="btn s" data-exn="novas" data-conta="${h(c.conta)}">Só as próximas</button></div></div>` : ''}${
      +c.versao >= 1741 ? '' : '<div class="warn sm" style="margin-top:10px">Para ligar o fiscal do stop, feche a janela da ponte da Exness no PC e abra de novo. Ela se atualiza sozinha.</div>'}${
      c.real ? '' : '<div class="sm mut" style="margin-top:10px">Conta demo: as operações não entram no diário.</div>'}${
      ['USD', 'BRL'].includes(c.moeda) ? '' : `<div class="warn" style="margin-top:10px">Conta em ${h(c.moeda)}: o diário aceita dólar e real, então as operações não são importadas.</div>`}</div>`;
  }
  function miolo(agora = Date.now()) {
    const erro = E.err ? `<div class="warn" role="status" style="margin-bottom:8px">${h(E.err)}</div>` : '';
    if (E.contas?.length) return erro + E.contas.map((c) => bloco(c, agora)).join('');
    return erro + `<details class="card"><summary><b>Conectar a Exness</b> <span class="sm mut">· MetaTrader 5, só leitura</span></summary><ol class="sm" style="margin:10px 0 0;padding-left:20px;line-height:1.6"><li>No PC, abra o MetaTrader 5 e entre na conta Exness.</li><li>Baixe o <a href="https://github.com/meudiariotrade/diario-trader/blob/main/bridge-mt5/INSTALAR_E_INICIAR.bat" target="_blank" rel="noopener">INSTALAR_E_INICIAR.bat</a> numa pasta só dele e abra.</li><li>Entre com o e-mail e a senha do diário, uma vez só.</li></ol><div class="sm mut" style="margin-top:8px">Saldo, posições e operações encerradas aparecem aqui sozinhos, enquanto o PC estiver ligado. O app não envia ordens.</div></details>`;
  }
  const cartao = () => { E.html = miolo(); return `<div id="${ID}">${E.html}</div>`; };
  function pintar() {
    const el = w.document?.getElementById(ID); if (!el) return;
    const novo = miolo();
    if (novo === E.html) return;
    const aberto = el.querySelector('details')?.open;
    E.html = novo; el.innerHTML = novo;
    if (aberto && el.querySelector('details')) el.querySelector('details').open = true;
  }

  /* ---------- leitura e importação (S, SESS, rq… são do núcleo e não ficam no window) ---------- */
  const logado = () => !w.DIARIO_DEMO && typeof SESS !== 'undefined' && !!SESS && typeof rq === 'function';
  async function pendentes(conta) {
    const out = [];
    for (let pag = 0; pag < 20; pag++) {
      const r = await (await rq(`/rest/v1/operacoes_mt5?select=*&importado=eq.false&conta=eq.${conta}&order=fechamento.asc&limit=500&offset=${pag * 500}`)).json();
      if (!Array.isArray(r)) throw Error('Resposta inválida da nuvem.');
      out.push(...r);
      if (r.length < 500) break;
    }
    return out;
  }
  async function confirmar(ids) {
    for (let i = 0; i < ids.length; i += 20) await rq('/rest/v1/operacoes_mt5?id=in.(' + ids.slice(i, i + 20).join(',') + ')', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify({ importado: true }) });
  }
  const modo = (conta) => S.ax?.exness?.[conta];
  function escolher(conta, m) { S.ax = { ...(S.ax || {}), exness: { ...(S.ax?.exness || {}), [conta]: m } }; }
  async function trazer(conta, lista, soMarcar) {
    const estado = S, dono = SESS.uid, mesma = () => S === estado && SESS?.uid === dono;
    const tem = new Set((S.ops || []).map((o) => o.id)), novas = [], ids = [];
    let ruins = 0;
    for (const r of lista) {
      if (soMarcar) { ids.push(r.id); continue; }
      const op = converter(r, emBRL(1, 'USD'), brLocal, Date.now());
      if (!op) { ruins++; continue; }
      ids.push(op.id);
      if (!tem.has(op.id) && !S.del?.[op.id] && !jaLancada(op, S.ops || [])) novas.push(op);
    }
    if (novas.length) (S.ops ??= []).push(...novas);
    save();
    // Só confirma na nuvem depois de gravar no aparelho; se falhar aqui, tenta de novo na próxima leitura.
    if (!(await persistNow())) throw Error('Não consegui gravar as operações neste aparelho. Vou tentar de novo.');
    if (!mesma()) return false;
    await confirmar(ids);
    if (novas.length) w.toast?.(`${novas.length} operação(ões) da Exness no diário.`, 4000);
    E.err = ruins ? `${ruins} operação(ões) da Exness vieram incompletas e ficaram de fora.` : '';
    return novas.length > 0;
  }
  /** v1779: sem a escolha em Trades › Forex nenhuma operação entra, e fora daquela tela nada dizia isso. */
  function avisaPendente(n) {
    if (E.avisou || w.document.getElementById(ID)) return;
    E.avisou = 1; w.toast?.(`${n} operação(ões) da Exness esperando você. Abra Trades › Forex e escolha se quer trazer.`, 9000);
  }
  const digitando = () => /^(INPUT|TEXTAREA|SELECT)$/.test(w.document.activeElement?.tagName || '');
  async function ler() {
    if (E.busy || !logado()) return;
    E.busy = 1; E.lido = Date.now();
    let redesenha = false;
    const dono = SESS.uid;
    try {
      const c = await (await rq('/rest/v1/conta_mt5?select=*&limit=10')).json();
      if (!Array.isArray(c)) throw Error('Resposta inválida da nuvem.');
      if (SESS?.uid !== dono) return;
      E.contas = c.sort((a, b) => String(b.em).localeCompare(String(a.em)));
      if (c.length) guarda.tem(1);
      E.err = '';
      for (const x of c.filter((y) => y.real && ['USD', 'BRL'].includes(y.moeda))) {
        const fila = guarda.ler(), chave = dono + ':' + x.conta;
        if (fila[chave] === x.fila || (E.pend[x.conta] && E.pend[x.conta].fila === x.fila)) continue;
        const l = await pendentes(x.conta);
        if (SESS?.uid !== dono) return;
        if (!modo(x.conta) && l.length && ((S.ops || []).some((o) => o.st === 'closed') || S.lanc?.length)) { l.fila = x.fila; E.pend[x.conta] = l; avisaPendente(l.length); continue; }
        if (!modo(x.conta)) { escolher(x.conta, 'todas'); save(); }
        delete E.pend[x.conta];
        if (l.length) redesenha = (await trazer(x.conta, l)) || redesenha;
        guarda.por({ ...guarda.ler(), [chave]: x.fila });
      }
    } catch (e) {
      E.err = 'Exness: ' + (e?.message || 'sem resposta da nuvem.') + (E.contas?.length ? ' Mostrando a última leitura.' : '');
    } finally { E.busy = 0; }
    if (redesenha && w.document.getElementById(ID) && !digitando()) render(); else pintar();
  }
  async function decidir(conta, m) {
    const l = E.pend[conta];
    if (!l || E.busy || !logado()) return;
    E.busy = 1;
    let ok = false;
    try { await trazer(conta, l, m === 'novas'); escolher(conta, m); save(); delete E.pend[conta]; ok = true; }
    catch (e) { E.err = 'Exness: ' + (e?.message || 'não consegui concluir.'); }
    finally { E.busy = 0; }
    ok ? render() : pintar();
  }
  /** De quanto em quanto tempo consultar, em segundos (Infinity = não consultar). */
  function ritmo(naTela, tem, posicoes) { return naTela ? (posicoes ? 20 : tem ? 120 : 600) : tem ? 1800 : Infinity; }
  function tique() {
    if (w.document.visibilityState !== 'visible' || !logado()) return;
    const naTela = !!w.document.getElementById(ID), pos = !!E.contas?.some((c) => c.posicoes?.length && situacao(c, Date.now()).viva);
    if (Date.now() - E.lido >= ritmo(naTela, guarda.tem(), pos) * 1000 - 500) ler();
    else if (naTela) pintar();
  }
  function iniciar() {
    if (!w.document) return;
    w.document.addEventListener('click', (ev) => { const b = ev.target.closest?.('[data-exn]'); if (b) { b.disabled = true; decidir(b.dataset.conta, b.dataset.exn); } });
    setTimeout(tique, 9000);
    setInterval(tique, 10000);
    w.document.addEventListener('visibilitychange', tique);
    try { w.TraderUI?.onRender?.('exness-v1721', () => { if (w.document.getElementById(ID) && !E.lido) tique(); }); } catch {}
  }
  return { cartao, contas: () => (E.contas || []), converter, jaLancada, situacao, ritmo, iniciar, ler, _mostrar(c, pend) { E.contas = c; E.pend = pend || {}; pintar(); } };
});
