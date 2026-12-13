/* v1530 — Conselho com vários especialistas na mesma pergunta.
 * Antes, a rota da Áurea escolhia UM especialista (o de mais palavras-chave) e os outros pedidos sumiam.
 * Aqui ficam as peças puras do novo fluxo (sem rede):
 *  - detectar(texto): quais especialistas foram pedidos ("@graham @munger", "Graham, Munger e Livermore",
 *    "todos os especialistas"). Só vira pedido múltiplo com 2 ou mais; com 1 ou nenhum, nada muda.
 *  - executar(ids, rodar, opções): UMA chamada independente por especialista, todas ao mesmo tempo,
 *    espera todas (Promise.allSettled) com tempo limite individual. Falha ou tempo esgotado viram um
 *    parecer com status próprio — nenhuma resposta é descartada ou sobrescrita.
 *  - rodada(pareceres): entrada da consolidação da Áurea, montada só com os pareceres recebidos.
 *  - html(item, esc): um cartão por especialista + consolidação (concordâncias, divergências, não verificado).
 * A identidade, o prompt e o caminho de cada especialista continuam os de sempre (quem chama decide). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.DiarioConselhoMultiV1530 = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const ORDEM = ['graham', 'helmer', 'livermore', 'munger', 'markowitz', 'schwartz', 'dalio', 'dow'];
  const NOMES = { graham: 'Graham', helmer: 'Helmer', livermore: 'Livermore', munger: 'Munger', markowitz: 'Markowitz', schwartz: 'Schwartz', dalio: 'Dalio', dow: 'Dow' };
  const PAPEIS = {
    graham: 'Fundamentalista', helmer: 'Estratégia · 7 Powers', livermore: 'Técnico', munger: 'Crítico de teses',
    markowitz: 'Carteira', schwartz: 'Macro', dalio: 'Geopolítica & dívida', dow: 'Mentor de estudos'
  };

  /* Especialistas pedidos, na ordem em que aparecem. "Dow" sem @ só conta como nome de pessoa
   * (não em "teoria de Dow", "Dow Jones" ou "índice Dow"). */
  function detectar(texto) {
    const t = String(texto || '');
    const n = t.normalize('NFD').replace(/[̀-ͯ]/g, '');
    /* Pedido que começa com UM @especialista (botões do app, "@graham ... combinando Graham e Munger") segue
     * sendo daquele especialista, como antes; vários especialistas exigem 2+ @menções ou nomes sem @ no início. */
    const arrobas = [...n.matchAll(/@(graham|helmer|livermore|munger|markowitz|schwartz|dalio|dow)\b/gi)].map((m) => m[1].toLowerCase());
    if (/^\s*@/.test(n) && new Set(arrobas).size <= 1) return arrobas.slice(0, 1);
    if (/\b(todos os|os oito|os 8|todo o)\s+(especialistas|conselheiros|conselheiras|conselho)\b/i.test(n) || /\bconselho completo\b/i.test(n)) return ORDEM.slice();
    /* v1534: "opinião dos especialistas", "mesa redonda", "debate dos especialistas" acionam o Conselho com vários especialistas. */
    const pedeMesaOuOpiniao = /\b(mesa\s+redonda|opiniao\s+dos?\s+especialistas?|visao\s+dos?\s+especialistas?|o\s+que\s+os\s+especialistas\s+(acham|dizem|pensam)|ouvir\s+os\s+especialistas|reuniao\s+do\s+conselho|debate\s+(dos|entre|com)\s+(os\s+)?especialistas)\b/i.test(n);
    const achados = [];
    for (const id of ORDEM) {
      let rx;
      if (id === 'dow') rx = /@dow\b|(?<!teoria de |teoria do |indice |índice )\bDow\b(?!\s*Jones)/;
      else rx = new RegExp('@' + id + '\\b|\\b' + id + '\\b', 'i');
      const m = rx.exec(n);
      if (m) achados.push([m.index, id]);
    }
    const ids = achados.sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    if (pedeMesaOuOpiniao && ids.length < 2) {
      const painelPadrao = ['graham', 'helmer', 'livermore', 'munger', 'schwartz'];
      for (const id of painelPadrao) if (!ids.includes(id)) ids.push(id);
    }
    return ids;
  }

  /* Uma chamada por especialista, em paralelo; espera todas; tempo limite individual. */
  async function executar(ids, rodar, opt = {}) {
    const timeoutMs = Number(opt.timeoutMs) || 90000;
    const agora = opt.agora || (() => Date.now());
    const registro = { solicitados: ids.slice(), iniciadas: [], recebidas: [], falhas: [] };
    const tarefas = ids.map((id) => {
      const t0 = agora();
      registro.iniciadas.push(id);
      let timer = null;
      const limite = new Promise((_, rej) => { timer = setTimeout(() => rej(Object.assign(new Error('Tempo esgotado (' + Math.round(timeoutMs / 1000) + ' s).'), { tempo: true })), timeoutMs); });
      return Promise.race([Promise.resolve().then(() => rodar(id)), limite])
        .then((resposta) => {
          clearTimeout(timer);
          if (!resposta || typeof resposta !== 'object') throw new Error('Resposta vazia.');
          registro.recebidas.push(id);
          return { id, nome: NOMES[id], papel: PAPEIS[id], status: 'ok', resposta, ms: agora() - t0 };
        })
        .catch((e) => {
          clearTimeout(timer);
          registro.falhas.push(id);
          return { id, nome: NOMES[id], papel: PAPEIS[id], status: e && e.tempo ? 'tempo' : 'falhou', erro: String((e && e.message) || e || 'Falha').slice(0, 300), ms: agora() - t0 };
        });
    });
    const pareceres = await Promise.all(tarefas);
    return { pareceres, registro };
  }

  const txt = (x) => x == null ? '' : typeof x === 'string' || typeof x === 'number' ? String(x) : String(x.texto || x.descricao || x.resumo || x.argumento || x.rotulo || x.nome || '');

  /* Entrada da 2ª rodada (consolidação): só pareceres realmente recebidos; quem falhou entra como lacuna. */
  function rodada(pareceres, ref) {
    const ok = pareceres.filter((p) => p.status === 'ok');
    /* v1531: todos os pareceres usaram a mesma referência de dados (assinatura + data do último candle fechado). */
    const refTxt = ref && ref.assinatura ? ' Referência de dados comum: série ' + ref.assinatura + ', último candle fechado ' + (ref.data_referencia || 'N/D') + '.' : '';
    const lista = pareceres.map((p) => {
      if (p.status !== 'ok') return { id: p.id, status: 'lacuna', argumento: 'Parecer não recebido: ' + (p.erro || 'falha'), base: 'Chamada própria sem resposta' };
      const r = p.resposta || {};
      const arg = [txt(r.veredito), txt(r.resumo), ...(Array.isArray(r.explicacao) ? r.explicacao.slice(0, 2).map(txt) : [])].filter(Boolean).join(' ').slice(0, 880);
      const base = [...(Array.isArray(r.fatos) ? r.fatos.slice(0, 3).map(txt) : []), ...(Array.isArray(r.o_que_observar) ? r.o_que_observar.slice(0, 1).map(txt) : [])].filter(Boolean).join(' · ').slice(0, 380) || 'Parecer independente de ' + NOMES[p.id] + ' (chamada própria)';
      const baseRef = ((refTxt ? 'série ' + ref.assinatura + ' · ' : '') + base).slice(0, 400);
      return { id: p.id, status: arg.length >= 15 ? 'parecer' : 'lacuna', argumento: arg.length >= 15 ? arg : 'Parecer recebido sem texto suficiente.', base: baseRef };
    });
    return { resumo: 'Pareceres independentes recebidos de ' + (ok.map((p) => NOMES[p.id]).join(', ') || 'nenhum especialista') + '.' + refTxt, pareceres: lista };
  }

  /* Não verificado = lacunas da consolidação + quem não respondeu + lacunas declaradas em cada parecer. */
  function naoVerificado(item) {
    const m = item.multi_v1530 || {};
    const out = [];
    for (const p of m.pareceres || []) if (p.status !== 'ok') out.push(NOMES[p.id] + ': parecer não recebido (' + (p.status === 'tempo' ? 'tempo esgotado' : 'falha') + ').');
    for (const x of (m.consolidacao && m.consolidacao.lacunas) || []) out.push(txt(x));
    for (const p of m.pareceres || []) if (p.status === 'ok') for (const x of (p.resposta && p.resposta.lacunas) || []) out.push(NOMES[p.id] + ': ' + txt(x));
    return [...new Set(out.filter(Boolean))].slice(0, 12);
  }

  function html(item, esc) {
    const E = esc || ((s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
    const m = item.multi_v1530 || {}, ps = m.pareceres || [], c = m.consolidacao || null, reg = m.registro || {};
    const ul = (xs) => xs.length ? '<ul class="eco-ul">' + xs.map((x) => '<li>' + E(x) + '</li>').join('') + '</ul>' : '';
    const cartao = (p) => {
      const r = p.resposta || {};
      const corpo = p.status === 'ok'
        ? (r.resposta_direta ? '<div class="cm1530-direta" role="note" style="margin:6px 0;padding:8px 10px;border-radius:10px;background:rgba(251,191,36,.10);border:1px solid rgba(251,191,36,.35)"><b class="sm">Resposta direta</b><p style="margin:3px 0 0">' + E(txt(r.resposta_direta)) + '</p></div>' : '') +
          (r.veredito ? '<p class="cm1530-ver"><b>Veredito:</b> ' + E(txt(r.veredito)) + '</p>' : '') +
          (r.resumo ? '<p>' + E(txt(r.resumo)) + '</p>' : '') +
          (Array.isArray(r.explicacao) ? r.explicacao.slice(0, 4).map((x) => '<p class="sm">' + E(txt(x)) + '</p>').join('') : '') +
          (Array.isArray(r.fatos) && r.fatos.length ? '<p class="sm"><b>Fatos usados</b></p>' + ul(r.fatos.slice(0, 5).map(txt)) : '') +
          (Array.isArray(r.riscos) && r.riscos.length ? '<p class="sm"><b>Riscos</b></p>' + ul(r.riscos.slice(0, 4).map(txt)) : '') +
          (Array.isArray(r.o_que_observar) && r.o_que_observar.length ? '<p class="sm"><b>O que observar</b></p>' + ul(r.o_que_observar.slice(0, 4).map(txt)) : '')
        : '<p class="cm1530-falha" role="status">' + (p.status === 'tempo' ? 'Não respondeu a tempo' : 'Não respondeu') + ': ' + E(p.erro || '') + '</p>';
      return '<article class="cm1530-parecer" data-cm1530-id="' + E(p.id) + '" data-cm1530-status="' + E(p.status) + '">' +
        '<header><b>' + E(p.nome) + '</b> <small class="mut">· ' + E(p.papel) + ' · chamada própria</small></header>' + corpo + '</article>';
    };
    const nv = naoVerificado(item);
    const cons = !c ? '' :
      c.status === 'ok'
        ? '<section class="cm1530-cons"><h3>Áurea · consolidação</h3>' +
          (c.sintese ? '<p>' + E(c.sintese) + '</p>' : '') +
          '<h4>Concordâncias</h4>' + (c.convergencias && c.convergencias.length ? ul(c.convergencias.map((x) => (x.ids || []).map((i) => NOMES[i] || i).join(' + ') + ': ' + txt(x.texto))) : '<p class="sm mut">Nenhuma concordância material entre pareceres com dados.</p>') +
          '<h4>Divergências</h4>' + (c.divergencias && c.divergencias.length ? ul(c.divergencias.map((x) => (NOMES[x.a] || x.a) + ' × ' + (NOMES[x.b] || x.b) + ': ' + txt(x.tese_a) + ' | ' + txt(x.tese_b) + (x.replica ? ' — ' + txt(x.replica) : ''))) : '<p class="sm mut">Sem divergência material.</p>') +
          (c.confirmacao ? '<p class="sm"><b>Confirma se:</b> ' + E(c.confirmacao) + '</p>' : '') +
          (c.invalidacao ? '<p class="sm"><b>Invalida se:</b> ' + E(c.invalidacao) + '</p>' : '') +
          '</section>'
        : '<section class="cm1530-cons"><h3>Áurea · consolidação</h3><p class="sm" role="status">' + E(c.motivo || 'Consolidação indisponível. Os pareceres individuais acima foram preservados.') + '</p></section>';
    const G = typeof globalThis !== 'undefined' ? globalThis.DiarioLivermoreTecnico1531 : null, rf = m.referencia;
    const refHtml = rf && rf.assinatura ? '<p class="sm mut cm1530-ref lv1531-num">Referência de dados comum a todos os pareceres: série ' + E(rf.assinatura) + ' · último candle fechado ' + E(rf.data_referencia || 'N/D') + ' · fonte ' + E(rf.fonte || 'N/D') + ' · timeframe ' + E(rf.timeframe || '1d') + '</p>' : '';
    const confHtml = G && item.validacao_v1531 ? G.conferenciaHtml(item.validacao_v1531, E) : '';
    return '<div class="cm1530" data-cm1530-n="' + ps.length + '">' + refHtml + confHtml +
      '<p class="sm mut cm1530-audit">Especialistas pedidos: ' + (reg.solicitados || []).length + ' · chamadas iniciadas: ' + (reg.iniciadas || []).length + ' · respostas recebidas: ' + (reg.recebidas || []).length + ' · sem resposta: ' + (reg.falhas || []).length + '</p>' +
      ps.map(cartao).join('') + cons +
      '<h4>Não verificado</h4>' + (nv.length ? ul(nv) : '<p class="sm mut">Nada pendente informado.</p>') +
      '</div>';
  }

  return { ORDEM, NOMES, detectar, executar, rodada, naoVerificado, html };
});
