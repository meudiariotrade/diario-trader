/* v1446 — Cérebro central, fase 15: visão integrada na ficha da empresa e resumo executivo no Início.
 * Mesmo visual das fichas (cartões escuros, números tabulares, alvos de 40px), sem animação nova.
 * A IA só roda por toque: "Pedir revisão do Conselho" usa o fluxo já existente do monitor de teses. */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioCentralUI = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1446;
  const req = (g, f) => w[g] || (typeof require === 'function' ? require(f) : null);
  const C = () => req('DiarioCentralConsolidador', './central-consolidador.js');
  const M = () => req('DiarioCentralModulos', './central-modulos.js');
  const EV = () => req('DiarioCentralEventos', './central-eventos.js');
  const MEM = () => req('DiarioCentralMemoria', './central-memoria.js');
  const E = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CONF = { alta: 'Confiança alta', media: 'Confiança média', baixa: 'Confiança baixa' };
  const dataBR = (iso) => { const t = Date.parse(iso || ''); return Number.isFinite(t) ? new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'; };
  const SIT = { confirma: 'confirma', mantem: 'mantém', enfraquece: 'enfraquece', invalida: 'invalida', sem_dados: 'sem dados' };
  let cssOk = false;

  function htmlEmpresa(tk, o = {}) {
    let c;
    try { c = C().consolidar(tk, o); } catch (e) { return '<p class="ct-mut">Visão integrada indisponível agora.</p>'; }
    css();
    const R = c.respostas;
    const alertas = c.alertas.slice(0, 3).map((a) => `<li class="ct-al ct-${a.nivel === 'alto' ? 'alto' : 'medio'}">${E(a.texto)}</li>`).join('');
    const contra = c.contradicoes.slice(0, 2).map((x) => `<li class="ct-al ct-medio">${E(x.texto)}</li>`).join('');
    const perguntas = c.perguntas.map((k) => R[k] ? `<div class="ct-qa"><dt>${E(R[k].pergunta)}</dt><dd>${E(R[k].texto)}${R[k].fonte ? `<small>Fonte: ${E(R[k].fonte)}</small>` : ''}</dd></div>` : '').join('');
    const esp = (R.conselho?.especialistas || []).map((p) => `<li><b>${E(p.nome)}</b> <span class="ct-sit ct-${E(p.situacao)}">${E(SIT[p.situacao] || p.situacao)}</span><small>${E(String(p.leitura || '').slice(0, 220))}</small></li>`).join('');
    const est = M().estadoTese(c.tk, o);
    const ped = EV().pedidos({ empresa: c.id });
    const acoes = [];
    if (est.teseId) acoes.push(`<button type="button" class="ct-btn" data-ct-tese="${E(est.teseId)}">Abrir a tese</button>`);
    if (est.teseId) acoes.push(`<button type="button" class="ct-btn${ped.some((p) => p.modulo === 'conselho') ? ' ct-pri' : ''}" data-ct-conselho="${E(est.teseId)}" data-ct-empresa="${E(c.id)}">Pedir revisão do Conselho</button>`);
    acoes.push('<button type="button" class="ct-btn" data-fa-ir="hist">Fundamentos 10 anos</button>', '<button type="button" class="ct-btn" data-fa-ir="pesq">Investigar com a Áurea</button>', `<button type="button" class="ct-btn" data-ct-ir="ev">Eventos</button>`);
    return `<div class="ct1446" data-ct-empresa-box="${E(c.tk)}">
<p class="ct-resumo">${E(c.resumo)}</p>
<div class="ct-meta"><span class="ct-conf ct-c-${E(c.confianca)}">${E(CONF[c.confianca])}</span><span>Atualizado ${E(dataBR(c.atualizadoEm))}</span>${c.lacunas.length ? `<span>Faltam: ${E(c.lacunas.join(', '))}</span>` : ''}</div>
${alertas || contra ? `<ul class="ct-als" aria-label="Alertas prioritários">${alertas}${contra}</ul>` : ''}
${ped.length ? `<p class="ct-mut">${ped.length === 1 ? '1 pedido de análise aberto' : ped.length + ' pedidos de análise abertos'}: ${E(ped[0].motivos[0])}</p>` : ''}
<details class="ct-det"><summary>As 13 respostas, com as fontes</summary><dl>${perguntas}</dl></details>
${c.precedente ? `<details class="ct-det"><summary>Já aconteceu antes? (memória histórica)</summary><p>${E(c.precedente.resumo)}</p>${c.precedente.comparabilidade ? `<p class="ct-mut">Comparabilidade com hoje: ${E(c.precedente.comparabilidade)}.</p>` : ''}<p class="ct-mut">Evidência histórica, não previsão. Registro v${E(c.precedente.versao || 1)} de ${E(dataBR(c.precedente.em))}; o Conselho lê o mesmo registro.</p><button type="button" class="ct-btn" data-hist-abrir="${E(c.tk)}">Ver a investigação</button></details>` : ''}
${htmlLigacoes(c.tk)}
${esp ? `<details class="ct-det"><summary>Os 7 especialistas (cada um com a sua opinião)</summary><ul class="ct-esp">${esp}</ul><p class="ct-ia">Conteúdo gerado por IA na revisão do Conselho.</p></details>` : ''}
<div class="ct-acts">${acoes.join('')}</div></div>`;
  }

  function htmlPainel(o = {}) {
    let p;
    try { p = C().painelExecutivo(o); } catch { return ''; }
    if (!p.posicoes && !p.teses) return '';
    css();
    const est = p.estados || {};
    const kv = (rot, val, sub) => `<div><span>${E(rot)}</span><b>${E(val)}</b>${sub ? `<small>${E(sub)}</small>` : ''}</div>`;
    const ruins = (est.enfraquecida || 0) + (est.potencialmente_invalidada || 0);
    const k = [
      kv('Teses', p.teses ? `${p.teses - ruins - (est.sob_pressao || 0)} ok` : '—', p.teses ? `${est.sob_pressao || 0} sob pressão · ${ruins} enfraquecidas ou piores` : 'Nenhuma tese registrada'),
      kv('Eventos importantes', p.radar ? String(p.radar.alta) : '—', p.radar ? `${p.radar.total} no radar` : ''),
      kv('Carteira com evento importante', p.impacto.pesoComEventoAlto != null ? String(p.impacto.pesoComEventoAlto).replace('.', ',') + '%' : '—', 'do valor'),
      kv('Risco (perda de 1 dia em 95% dos dias)', p.risco?.var95Pct != null ? 'até ' + String(p.risco.var95Pct).replace('.', ',') + '%' : '—', p.risco ? 'motor único de risco' : 'calcule em Risco da carteira'),
    ].join('');
    const pr = p.prioridades.map((x) => `<li class="ct-al ct-${x.nivel === 'alto' ? 'alto' : 'medio'}">${x.tk ? `<button type="button" class="ct-tk" data-fa-abrir="${E(x.tk)}" aria-label="Abrir a ficha de ${E(x.tk)}">${E(x.tk)}</button> ` : ''}${E(x.texto)}</li>`).join('');
    const ped = p.pedidos.aurea + p.pedidos.conselho;
    return `<div class="ct1446 ct-painel"><h3 class="pc-h3">Resumo executivo</h3><div class="ct-kvs">${k}</div>
${pr ? `<ul class="ct-als" aria-label="Prioridades">${pr}</ul>` : '<p class="ct-mut">Nada exige atenção agora nos dados do app.</p>'}
${ped ? `<p class="ct-mut">${ped} ${ped === 1 ? 'pedido aberto' : 'pedidos abertos'} para a Áurea ou o Conselho. Abra a ficha da empresa para pedir a análise.</p>` : ''}
${p.semConselho.length ? `<p class="ct-mut">Sem revisão do Conselho há mais de 90 dias: ${E(p.semConselho.slice(0, 6).join(', '))}.</p>` : ''}
${p.laboratorio ? `<p class="ct-mut">${E(p.laboratorio.texto)}</p>` : ''}</div>`;
  }

  /* v1452 — Bloco próprio "Já aconteceu antes?" para Radar, Quant, Carteira e Mercado.
   * Lê o mesmo registro do cérebro central que a ficha e o Conselho leem (DiarioCentralModulos.precedente):
   * só mostra investigação que o usuário já rodou na Máquina do Tempo. Nada de rede, nada de IA, nada inventado.
   * Sem registro: diz isso e oferece o botão para investigar (abre a Máquina do Tempo, por toque). */
  function precedentesDe(tickers, max = 4) {
    const vistos = new Set(), out = [];
    for (const raw of tickers || []) {
      const tk = String(raw || '').trim().toUpperCase(); if (!tk || vistos.has(tk)) continue; vistos.add(tk);
      let p = null; try { p = M()?.precedente?.(tk) || null; } catch {}
      if (p) out.push({ tk, ...p });
      if (out.length >= max) break;
    }
    return { itens: out, avaliados: vistos.size, semRegistro: [...vistos].filter((t) => !out.some((x) => x.tk === t)) };
  }
  function htmlPrecedentes(tickers, o = {}) {
    const r = precedentesDe(tickers, o.max || 4);
    if (!r.avaliados && !o.geral) return '';
    css();
    const modulo = o.modulo ? ` data-ct-prec="${E(o.modulo)}"` : '';
    const L = r.itens.map((p) => `<li class="ct-al"><button type="button" class="ct-tk" data-hist-abrir="${E(p.tk)}" aria-label="Ver a investigação de ${E(p.tk)}">${E(p.tk)}</button> ${E(p.resumo || p.titulo || '')}${p.comparabilidade ? `<small class="ct-mut">Comparabilidade com hoje: ${E(p.comparabilidade)}.</small>` : ''}<small class="ct-mut">Registro de ${E(dataBR(p.em))}.</small></li>`).join('');
    const alvo = r.semRegistro[0] || null;
    const botao = alvo ? `<button type="button" class="ct-btn ct-pri" data-hist-abrir="${E(alvo)}">Investigar ${E(alvo)} na Máquina do Tempo</button>` : (o.geral ? '<button type="button" class="ct-btn ct-pri" data-hist-geral="1">Abrir a Máquina do Tempo</button>' : '');
    const vazio = r.itens.length ? '' : `<p class="ct-mut">${E(o.vazio || 'Nenhum destes ativos foi investigado na Máquina do Tempo ainda.')}</p>`;
    return `<section class="ct1446 ct-prec"${modulo}><h3 class="pc-h3">${E(o.titulo || 'Já aconteceu antes?')}</h3>${L ? `<ul class="ct-als">${L}</ul>` : ''}${vazio}<div class="ct-acts">${botao}</div><p class="ct-mut">Evidência histórica, não previsão. ${E(o.nota || 'É o mesmo registro que a ficha da empresa e o Conselho leem.')}</p></section>`;
  }

  /* v1452: bloco do Mercado (Notícias). Mostra as últimas investigações guardadas NESTE aparelho (IndexedDB),
   * sem rede e sem consulta repetida: lê uma vez cada vez que a aba é desenhada. Nada é calculado de novo. */
  let precMercTok = 0;
  async function pintarPrecedentesMercado(el, o = {}) {
    if (!el || !el.isConnected) return 0;
    css();
    const tok = ++precMercTok;
    /* v1723: guarda o lugar enquanto lê; a linha entrava depois e empurrava as notícias para baixo. */
    if (!el.firstElementChild) el.innerHTML = '<details class="ct-det ct1446 ct-prec" data-ct-prec="mercado"><summary>Já aconteceu antes? (suas investigações)</summary></details>';
    let L = [];
    try { L = (await w.DiarioHistoricoDados?.investigacoes?.()) || []; } catch { L = []; }
    if (tok !== precMercTok || !el.isConnected) return 0;
    const itens = L.filter((x) => x && x.pergunta).slice(0, o.max || 3);
    const li = itens.map((x) => {
      const ev = Array.isArray(x.eventos) ? x.eventos : [];
      const parecido = x.cenario?.leitura ? `<small class="ct-mut">Cenário mais parecido: ${E(x.cenario.leitura)}.</small>` : '';
      return `<li class="ct-al"><button type="button" class="ct-tk" data-hist-abrir="${E(x.alvo || 'IBOV')}" data-hist-perg="${E(x.pergunta)}" aria-label="Abrir de novo: ${E(x.pergunta)}">${E(x.alvo || 'Mercado')}</button> ${E(x.pergunta)}<small class="ct-mut">${ev.length} acontecimento${ev.length === 1 ? '' : 's'} parecido${ev.length === 1 ? '' : 's'}${ev[0]?.titulo ? ', o mais próximo: ' + E(ev[0].titulo) : ''}.</small>${parecido}<small class="ct-mut">Investigado em ${E(dataBR(x.em))}.</small></li>`;
    }).join('');
    const vazio = itens.length ? '' : '<p class="ct-mut">Nenhuma investigação guardada neste aparelho ainda. Pergunte, por exemplo, como a bolsa reagiu a choques de juros parecidos.</p>';
    el.innerHTML = `<details class="ct-det ct1446 ct-prec" data-ct-prec="mercado"><summary>Já aconteceu antes? (suas investigações)</summary>${li ? `<ul class="ct-als">${li}</ul>` : ''}${vazio}<div class="ct-acts"><button type="button" class="ct-btn ct-pri" data-hist-geral="1">Abrir a Máquina do Tempo</button></div><p class="ct-mut">Evidência histórica, não previsão. Guardado só neste aparelho.</p></details>`;
    return itens.length;
  }

  /* v1491 (Fase 3): ligações do ativo (correlação medida, mesma empresa, fatores, acontecimentos, livros)
   * e os estudos do Terminal já calculados neste aparelho, no formato único (amostra, mediana, frequência, data). */
  function htmlLigacoes(tk) {
    const RL = w.DiarioRelacoes, ES = w.DiarioEstudos;
    if (!tk || (!RL && !ES)) return '';
    try { RL?.coletar?.({ tickers: [tk], conceitos: false }); } catch {}
    const lig = (() => { try { return RL?.de?.(tk, { limite: 8 }) || []; } catch { return []; } })();
    const est = (() => { try { return (ES?.consultar?.({ ativo: tk, minConfianca: 'baixa' }) || []).slice(0, 6); } catch { return []; } })();
    if (!lig.length && !est.length) return '';
    const L1 = lig.map((r) => `<li>${E(RL.texto(r))}<small>${E(RL.NATUREZAS[r.natureza])} · ${E(r.fonte)}</small></li>`).join('');
    const L2 = est.map((r) => { const t = ES.texto(r, { aviso: false }); return t ? `<li>${E(t)}<small>Fonte: ${E(r.fonte)}</small></li>` : ''; }).join('');
    const g = lig.length >= 2 ? (() => { try { return RL.svg(tk); } catch { return ''; } })() : '';
    return `<details class="ct-det" data-ct-ligacoes="${E(tk)}"><summary>Ligações e estudos (${lig.length + est.length})</summary>${g}${L1 ? `<ul class="ct-esp" aria-label="Ligações">${L1}</ul>` : ''}${L2 ? `<ul class="ct-esp" aria-label="Estudos">${L2}</ul>` : ''}<p class="ct-mut">${E(ES?.AVISO || 'Frequência do passado não é probabilidade do futuro.')} Correlação não indica causa.</p></details>`;
  }

  /* Aprendizado (fase 14): placar de previsões, para a tela de teses ou a ficha. */
  function htmlAprendizado() {
    const a = MEM()?.aprendizado?.();
    if (!a || !a.porOrigem.length) return '';
    css();
    const L = a.porOrigem.slice(0, 8).map((x) => `<li><b>${E(x.chave)}</b> ${x.taxa != null ? E(String(x.taxa).replace('.', ',') + '% de acerto') : E(x.aviso || '')}<small>${x.acerto} acertos · ${x.erro} erros · ${x.neutro} neutros · ${x.inconclusivo} sem dado · ${x.abertas} abertas</small></li>`).join('');
    return `<details class="ct-det ct1446"><summary>Histórico de acertos das previsões</summary><ul class="ct-esp">${L}</ul><p class="ct-mut">${E(a.regra)}${a.integridade.ok ? '' : ' Atenção: o registro foi alterado fora do app.'}</p></details>`;
  }

  function css() {
    const d = w.document;
    if (cssOk || !d?.createElement || !d.head) return;
    cssOk = true;
    const s = d.createElement('style');
    s.textContent = `
.ct1446{font-variant-numeric:tabular-nums;font-size:13px}.ct-resumo{margin:0 0 6px;color:#E2E8F0;line-height:1.45}
.ct-meta{display:flex;flex-wrap:wrap;gap:4px 10px;font-size:12px;color:#94A3B8;margin:4px 0}.ct-conf{font-weight:600}.ct-c-alta{color:#86EFAC}.ct-c-media{color:#FDE68A}.ct-c-baixa{color:#FCA5A5}
.ct-als{list-style:none;margin:6px 0;padding:0}.ct-al{border:1px solid #1E232E;border-left:3px solid #64748B;border-radius:8px;padding:8px 10px;margin:6px 0;background:#11141C;color:#E2E8F0;overflow-wrap:anywhere}
.ct-al.ct-alto{border-left-color:#EF4444}.ct-al.ct-medio{border-left-color:#F59E0B}
.ct-mut{color:#94A3B8;font-size:12px;margin:6px 0}.ct-det{margin:6px 0}.ct-det summary{cursor:pointer;min-height:40px;line-height:40px;color:var(--gf-tx2,#93C5FD)}
.ct-qa{border-bottom:1px solid #1E232E;padding:6px 0}.ct-qa dt{color:#CBD5E1;font-weight:600}.ct-qa dd{margin:2px 0 0;color:#E2E8F0}.ct-qa small,.ct-esp small{display:block;color:#64748B;font-size:11px;margin-top:2px}
.ct-esp{list-style:none;margin:0;padding:0}.ct-esp li{padding:6px 0;border-bottom:1px solid #1E232E}.ct-sit{font-size:12px;color:#94A3B8}.ct-confirma,.ct-mantem{color:#86EFAC}.ct-enfraquece{color:#FDE68A}.ct-invalida{color:#FCA5A5}
.ct-ia{font-size:11px;color:#64748B}.ct-acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.ct-btn,.ct-tk{min-height:40px;min-width:40px;padding:6px 12px;border-radius:8px;border:1px solid #1E232E;background:#0F1420;color:#F8FAFC;font-size:12px;cursor:pointer}.ct-btn.ct-pri{border-color:#93C5FD;color:#93C5FD}
.ct-prec .ct-al small{display:block;margin:2px 0 0}.ct-kvs{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;margin:8px 0}.ct-kvs span{display:block;color:#64748B;font-size:12px}.ct-kvs b{font-size:16px}.ct-kvs small{display:block;color:#64748B;font-size:11px}`;
    d.head.appendChild(s);
  }

  /* Cliques: abre a tese, pede revisão do Conselho (toque do usuário) e leva às seções da ficha. */
  if (w.document?.addEventListener) {
    w.document.addEventListener('click', (e) => {
      const t = e.target?.closest?.('[data-ct-tese]');
      if (t) { e.preventDefault(); try { w.DiarioFicha?.fechar?.(); w.DiarioTeses?.abrir?.(t.dataset.ctTese); } catch {} return; }
      const c = e.target?.closest?.('[data-ct-conselho]');
      if (c) {
        e.preventDefault();
        const id = c.dataset.ctConselho, emp = c.dataset.ctEmpresa;
        c.disabled = true; c.textContent = 'Revisando…';
        Promise.resolve(w.DiarioTeses?.revisarNoConselho?.(id)).then(() => { for (const p of EV().pedidos({ empresa: emp, modulo: 'conselho' })) EV().concluirPedido(p.id); c.textContent = 'Revisão pedida'; }).catch(() => { c.disabled = false; c.textContent = 'Pedir revisão do Conselho'; });
        return;
      }
      const ir = e.target?.closest?.('[data-ct-ir]');
      if (ir) { e.preventDefault(); /* v1500: dentro do detalhe do Rankings, a seção fica na sub-aba dela. */ if (!ir.closest('#fa-sheet') && ir.closest('[data-fa-host]')) { const aba = w.document.querySelector(`[data-fa-host] [data-fa-sec="${ir.dataset.ctIr}"]`)?.dataset.faAba; if (aba) w.document.querySelector(`#ap-root [data-ap-sub="${aba}"]`)?.click(); return; } const sec = w.document.querySelector(`#fa-sheet [data-fa-sec="${ir.dataset.ctIr}"]`); try { sec?.scrollIntoView?.({ behavior: w.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ? 'auto' : 'smooth', block: 'start' }); } catch {} }
      const p = e.target?.closest?.('[data-fa-ir="pesq"]');
      if (p && p.closest('.ct1446')) { const box = p.closest('[data-ct-empresa-box]'); const id = box && w.DiarioCentralAtivos?.idDe?.(box.dataset.ctEmpresaBox); for (const x of EV().pedidos({ empresa: id, modulo: 'aurea' })) EV().concluirPedido(x.id); }
    });
  }

  return Object.freeze({ VERSAO, htmlEmpresa, htmlPainel, htmlAprendizado, htmlPrecedentes, htmlLigacoes, precedentesDe, pintarPrecedentesMercado });
});
