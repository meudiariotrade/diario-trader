/* v1446 — Cérebro central, fase 13: consolidador por empresa e painel executivo da carteira (etapa 6).
 * Responde às 13 perguntas com o que cada módulo já calculou, cita a fonte de cada resposta, a data e a confiança.
 * Não cria número novo nem recomendação de compra ou venda. Sem rede, sem timers. */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioCentralConsolidador = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1446;
  const req = (g, f) => w[g] || (typeof require === 'function' ? require(f) : null);
  const A = () => req('DiarioCentralAtivos', './central-ativos.js');
  const KB = () => req('DiarioCentralConhecimento', './central-conhecimento.js');
  const EV = () => req('DiarioCentralEventos', './central-eventos.js');
  const M = () => req('DiarioCentralModulos', './central-modulos.js');
  const fin = (x) => typeof x === 'number' && Number.isFinite(x);
  const r1 = (x) => (fin(x) ? Math.round(x * 10) / 10 : null);
  const pct = (x) => (fin(x) ? String(r1(x)).replace('.', ',') + '%' : '—');
  const brl = (x) => (fin(x) ? 'R$ ' + x.toFixed(2).replace('.', ',') : '—');
  const PERGUNTAS = Object.freeze([
    ['acontecendo', 'O que está acontecendo com a empresa?'],
    ['mudou', 'O que mudou recentemente?'],
    ['fundamentos', 'Como estão os fundamentos?'],
    ['preco', 'O preço atual está adequado?'],
    ['justo', 'Qual é o preço justo oficial?'],
    ['margem', 'A margem de segurança mudou?'],
    ['eventos', 'Quais eventos são relevantes?'],
    ['tese', 'A tese continua válida?'],
    ['conselho', 'O que pensam os 7 especialistas?'],
    ['divergencias', 'Onde eles divergem?'],
    ['risco', 'Qual é o risco individual?'],
    ['carteira', 'Qual é o impacto na carteira?'],
    ['acompanhar', 'O que precisa ser acompanhado?'],
  ]);

  function consolidar(tk, o = {}) {
    const Mo = M(), t = A().norm(tk), agora = o.agora || Date.now();
    const id = A().idDe(t);
    const f = Mo.fundamental(t, o), vis = Mo.visaoAtivo(t, { ...o, fund: f }), inv = Mo.investigar(t, { ...o, fund: f });
    const est = vis.tese, risco = vis.risco;
    const tese = (() => { const ids = new Set(A().tickersDe(t, o).map((x) => x.tk)); return A().teses(o).find((x) => ids.has(A().norm(x.tk))) || null; })();
    const cons = tese?.conselho ? Mo.confrontar(tese.conselho) : null;
    const pjHist = KB().versoes(t, 'pj:' + id + ':' + t);
    const log = EV().log({ empresa: id, limite: 10 });
    const R = {}, fontes = new Set(), lacunas = [];
    const resp = (k, texto, fonte, extra = {}) => { R[k] = { pergunta: PERGUNTAS.find((p) => p[0] === k)[1], texto, fonte: fonte || null, ...extra }; if (fonte) fontes.add(fonte); };

    const evs = inv.evidencias;
    resp('acontecendo', evs.length ? evs.slice(0, 2).map((e) => `${e.texto}${e.validacao === 'fonte_unica' ? ' (notícia de uma fonte só, não confirmada)' : e.validacao === 'contraditorio' ? ' (contestada por fonte oficial)' : ''}`).join(' ') : 'Nenhum evento recente ligado à empresa nas fontes do app.', evs.length ? 'Radar de eventos' : null);
    const mud = [];
    if (pjHist.length > 1 && fin(pjHist[0].valor?.justo) && fin(pjHist[1].valor?.justo)) mud.push(`Preço justo oficial foi de ${brl(pjHist[1].valor.justo)} para ${brl(pjHist[0].valor.justo)}.`);
    mud.push(...(est.mudaTese || []).slice(0, 2));
    for (const l of log.filter((x) => x.relevancia !== 'baixa').slice(0, 2)) mud.push(`${l.tipoNome}: ${l.titulo}`);
    resp('mudou', mud.length ? mud.join(' ') : 'Nada relevante mudou nos dados que o app acompanha.', mud.length ? 'Base de conhecimento' : null);
    if (f.disponivel && Object.keys(f.indicadores).length) {
      const i = f.indicadores, L = [];
      if (fin(i.roe)) L.push('ROE ' + pct(i.roe)); if (fin(i.margem_liquida)) L.push('margem líquida ' + pct(i.margem_liquida));
      if (fin(i.div_liq_ebitda)) L.push('dívida líquida de ' + String(r1(i.div_liq_ebitda)).replace('.', ',') + ' vezes o Ebitda');
      if (fin(i.pl)) L.push('P/L ' + String(r1(i.pl)).replace('.', ',')); if (fin(i.pvp)) L.push('P/VP ' + String(r1(i.pvp)).replace('.', ',')); if (fin(i.dy)) L.push('dividendos de ' + pct(i.dy));
      resp('fundamentos', L.join(', ') + '.', f.fonte);
    } else { resp('fundamentos', f.motivo || 'Sem fundamentos no aparelho.', null); lacunas.push('fundamentos'); }
    if (fin(vis.margemPct)) resp('preco', vis.margemPct >= 0 ? `A cotação está ${pct(vis.margemPct)} abaixo do preço justo oficial.` : `A cotação está ${pct(Math.abs(vis.margemPct))} acima do preço justo oficial.`, 'Research + cotação', { nota: 'Leitura do cálculo oficial, não é recomendação.' });
    else resp('preco', 'Sem preço justo oficial para comparar.', null);
    resp('justo', vis.precoJusto ? `${brl(vis.precoJusto)} (${vis.metodo || 'método dos Rankings'}).` : 'Indisponível: abra Research para carregar.', vis.precoJusto ? 'Research' : null);
    if (pjHist.length > 1 && fin(pjHist[0].valor?.margemPct) && fin(pjHist[1].valor?.margemPct)) resp('margem', `Foi de ${pct(pjHist[1].valor.margemPct)} para ${pct(pjHist[0].valor.margemPct)} desde ${String(pjHist[1].em || '').slice(0, 10)}.`, 'Base de conhecimento');
    else resp('margem', pjHist.length ? 'Sem mudança registrada desde a primeira leitura.' : 'Ainda sem histórico da margem.', pjHist.length ? 'Base de conhecimento' : null);
    resp('eventos', evs.length ? evs.slice(0, 4).map((e) => e.texto).join(' · ') : 'Nenhum.', evs.length ? 'Radar de eventos' : null, { lista: evs.slice(0, 5) });
    resp('tese', est.estado === 'sem_tese' ? 'Não há tese registrada para esta empresa.' : `${est.nome}.` + (est.mudaTese[0] ? ' ' + est.mudaTese[0] : '') + (est.atencao.length ? ` Pede atenção (não muda a tese): ${est.atencao[0]}` : ''), est.estado === 'sem_tese' ? null : 'Monitor de teses', { estado: est.estado });
    if (cons) {
      resp('conselho', cons.conclusao, 'Revisão do Conselho em ' + new Date(tese.conselho.em || agora).toLocaleDateString('pt-BR'), { especialistas: cons.independentes, ia: tese.conselho.ia !== false });
      resp('divergencias', cons.motivos.length ? cons.motivos.map((m) => `${m.entre.join(' x ')}: ${m.tema}${m.por_que ? ' (' + m.por_que + ')' : ''}`).join(' · ') : cons.tipo === 'divergencia' ? 'Há lados opostos, sem motivo detalhado na revisão.' : 'Sem divergência registrada.', 'Revisão do Conselho');
    } else {
      resp('conselho', tese ? 'Ainda sem revisão do Conselho para esta tese.' : 'Sem tese, o Conselho não revisou esta empresa.', null);
      resp('divergencias', '—', null); lacunas.push('conselho');
    }
    if (risco.disponivel) resp('risco', risco.naCarteira ? `Volatilidade anual de ${pct(risco.volAnual)}.` + (risco.pares.length ? ` Anda junto com ${risco.pares.map((p) => p.com).join(', ')}.` : '') : 'Fora da carteira: risco individual não entra no cálculo da carteira.', risco.fonte);
    else { resp('risco', risco.motivo, null); lacunas.push('risco'); }
    resp('carteira', vis.posicao ? `${pct(risco.pesoValor ?? vis.posicao.peso)} da carteira em valor` + (risco.disponivel ? ` e ${pct(risco.pesoRisco)} do risco.` : '.') : 'Sem posição na carteira.', vis.posicao ? 'Carteira' : null);
    const ac = [];
    if (tese?.conselho?.acompanhar?.length) ac.push(...tese.conselho.acompanhar.slice(0, 2));
    if (tese?.invalida) ac.push('Condição que invalida a tese: ' + String(tese.invalida).slice(0, 160));
    try { const b = w.DiarioAgendaAtivos?.proxBalanco?.(t); if (b?.data) ac.push('Próximo balanço em ' + new Date(b.data).toLocaleDateString('pt-BR') + '.'); } catch {}
    for (const p of EV().pedidos({ empresa: id }).slice(0, 2)) ac.push(`Pedido aberto para ${p.modulo === 'conselho' ? 'o Conselho' : 'a Áurea'}: ${p.motivos[0]}`);
    resp('acompanhar', ac.length ? ac.join(' · ') : 'Nada específico além dos próximos resultados.', ac.length ? 'Teses, agenda e motor de eventos' : null);

    const cobertura = [f.disponivel, risco.disponivel, est.conferida, evs.some((e) => e.validacao === 'verificado'), !!cons, !!vis.cotacao].filter(Boolean).length;
    const confianca = cobertura >= 5 ? 'alta' : cobertura >= 3 ? 'media' : 'baixa';
    const s = [];
    s.push(R.tese.texto.split('.')[0] && est.estado !== 'sem_tese' ? `Tese ${est.nome.toLowerCase()}.` : '');
    if (fin(vis.margemPct)) s.push(R.preco.texto);
    const alto = vis.alertas.find((a) => a.nivel === 'alto'); if (alto) s.push(alto.texto);
    if (inv.contradicoes.length) s.push(inv.contradicoes[0].texto);
    const resumo = s.filter(Boolean).slice(0, 3).join(' ') || 'Poucos dados no aparelho para resumir esta empresa.';
    /* v1450: precedente histórico vem do mesmo registro que o Conselho lê (não é uma 14ª pergunta). */
    let precedente = null; try { precedente = Mo.precedente ? Mo.precedente(t) : null; } catch {}
    return { tk: t, id, resumo, respostas: R, perguntas: PERGUNTAS.map((p) => p[0]), alertas: vis.alertas, contradicoes: inv.contradicoes, confianca, cobertura, lacunas, fontes: [...fontes], precedente, atualizadoEm: new Date(agora).toISOString() };
  }

  /* ---------- painel executivo da carteira (etapa 6): só lê risco, teses, Conselho, radar, laboratório e eventos ---------- */
  function painelExecutivo(o = {}) {
    const Mo = M(), agora = o.agora || Date.now();
    const pos = A().posicoes(o), teses = A().teses(o);
    let u = null; try { u = o.risco !== undefined ? o.risco : w.DiarioRiscoCarteira?.ultimo?.() || null; } catch {}
    const estados = {}, prior = [];
    for (const t of teses) {
      const e = Mo.estadoTese(t.tk, { ...o, tese: t });
      estados[e.estado] = (estados[e.estado] || 0) + 1;
      if (e.estado === 'potencialmente_invalidada' || e.estado === 'enfraquecida') prior.push({ nivel: 'alto', tk: A().norm(t.tk), texto: `Tese de ${A().norm(t.tk)} ${e.nome.toLowerCase()}: ${e.mudaTese[0] || 'veja o monitor'}` });
      else if (e.estado === 'sob_pressao') prior.push({ nivel: 'medio', tk: A().norm(t.tk), texto: `Tese de ${A().norm(t.tk)} sob pressão: ${e.mudaTese[0] || ''}`.trim() });
    }
    const semConselho = teses.filter((t) => !t.conselho || agora - (t.conselho.em || 0) > 90 * 864e5).map((t) => A().norm(t.tk));
    let radar = null; try { radar = o.radarResumo !== undefined ? o.radarResumo : w.DiarioRadarEventos?.resumo?.(o) || null; } catch {}
    const imp = Mo.impactoCarteira(o);
    for (const a of imp.ativos.filter((x) => x.alta).slice(0, 3)) prior.push({ nivel: 'alto', tk: a.tk, texto: `${a.tk} (${pct(a.peso)} da carteira): ${a.titulos[0] || 'evento importante'}` });
    for (const c of imp.concentracoes.slice(0, 2)) prior.push({ nivel: 'medio', texto: c });
    for (const a of (u?.alertas || []).filter((x) => x.nivel === 'alto').slice(0, 2)) if (!prior.some((p) => p.texto === a.texto)) prior.push({ nivel: 'alto', texto: a.texto });
    const pedidos = EV().pedidos();
    const ordem = { alto: 0, medio: 1, info: 2 };
    prior.sort((a, b) => ordem[a.nivel] - ordem[b.nivel]);
    let lab = null; try { const tk = w.localStorage?.getItem('lab1445:tk'); if (tk) lab = { tk, texto: `Último ativo comparado no Laboratório: ${tk}. Resultados valem para a rodada aberta na tela.` }; } catch {}
    return {
      posicoes: pos.length, teses: teses.length, estados, semConselho,
      risco: u ? { volCarteira: u.volCarteira, var95Pct: u.var95Pct, cvar95Pct: u.cvar95Pct, drawdownPct: u.drawdown?.pct ?? null, usdPct: u.usdPct, em: u.em } : null,
      radar: radar ? { alta: radar.alta, total: radar.total } : null,
      impacto: { pesoComEventoAlto: imp.pesoComEventoAlto, relacionados: imp.relacionados.slice(0, 3) },
      pedidos: { aurea: pedidos.filter((p) => p.modulo === 'aurea').length, conselho: pedidos.filter((p) => p.modulo === 'conselho').length },
      laboratorio: lab, prioridades: prior.slice(0, 6), em: new Date(agora).toISOString(),
    };
  }

  return Object.freeze({ VERSAO, PERGUNTAS, consolidar, painelExecutivo });
});
