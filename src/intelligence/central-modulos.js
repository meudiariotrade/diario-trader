/* v1446 — Cérebro central, fases 5 a 12: ligações com os módulos que já existem.
 * Nenhuma fórmula nova. Research = preço justo e indicadores oficiais (DiarioAnalisesPlus, v1429/v1436);
 * Quant = motor único de risco (DiarioRiscoCarteira); Teses = DiarioTeses; Radar = DiarioRadarEventos;
 * Macro = DiarioMacroFiscal; Áurea = conferência de fontes sem IA; Conselho = pacote único para os 7 especialistas.
 * Tudo no aparelho, sem rede e sem timers. A IA só roda por toque do usuário, a partir dos pedidos do motor de eventos. */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioCentralModulos = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1446;
  const req = (g, f) => w[g] || (typeof require === 'function' ? require(f) : null);
  const A = () => req('DiarioCentralAtivos', './central-ativos.js');
  const KB = () => req('DiarioCentralConhecimento', './central-conhecimento.js');
  const EV = () => req('DiarioCentralEventos', './central-eventos.js');
  const MEM = () => req('DiarioCentralMemoria', './central-memoria.js');
  const fin = (x) => typeof x === 'number' && Number.isFinite(x);
  const r2 = (x) => (fin(x) ? Math.round(x * 100) / 100 : null);
  const norm = (tk) => A().norm(tk);
  const LIMIAR = Object.freeze({ justoPct: 10, margemPP: 10, quedaPct: 5, quedaDesvios: 2.5, precoDivergePct: 15 });
  /* Mesmos campos e unidades das linhas dos Rankings (percentuais já em %). */
  const INDICADORES = ['pl', 'pvp', 'dy', 'roe', 'roic', 'margem_liquida', 'div_liq_ebitda', 'payout', 'peg'];
  const CONF_VALID = { oficial: 'verificado', agenda: 'verificado', calculo: 'verificado', imprensa2: 'corroborado', imprensa: 'fonte_unica', previsao: 'hipotese', hipotese: 'hipotese' };
  const ESTADOS = Object.freeze({ fortalecida: 'Fortalecida', inalterada: 'Inalterada', sob_pressao: 'Sob pressão', enfraquecida: 'Enfraquecida', potencialmente_invalidada: 'Potencialmente invalidada', sem_tese: 'Sem tese registrada' });
  const LENTES = Object.freeze({ graham: 'Graham', helmer: 'Helmer', munger: 'Munger', markowitz: 'Markowitz', livermore: 'Livermore', schwartz: 'Schwartz', dalio: 'Dalio' });

  /* =================== Fase 5: Research como referência fundamental =================== */
  function rowDe(tk) { try { return w.DiarioAnalisesPlus?.rowsMap?.()?.get?.(tk) || null; } catch { return null; } }
  function fundamental(tk, o = {}) {
    const t = norm(tk);
    let pj = o.precoJusto !== undefined ? o.precoJusto : null, row = o.row !== undefined ? o.row : null;
    if (o.precoJusto === undefined) { try { pj = w.DiarioAnalisesPlus?.precoJustoAtivo?.(t) || null; } catch { pj = null; } }
    if (o.row === undefined) row = rowDe(t);
    if (!pj && !row) return { tk: t, disponivel: false, motivo: 'Fundamentos ainda não carregados no aparelho. Abra Research uma vez.' };
    const indicadores = {};
    for (const k of INDICADORES) if (fin(row?.[k])) indicadores[k] = row[k];
    const precoJusto = pj && fin(pj.justo) && pj.justo > 0 ? { justo: r2(pj.justo), preco: fin(pj.preco) ? r2(pj.preco) : null, margemPct: fin(pj.margem) ? r2(pj.margem) : null, metodo: pj.metodo || null, graham: fin(pj.graham) ? r2(pj.graham) : null, bazin: fin(pj.bazin) ? r2(pj.bazin) : null } : null;
    return { tk: t, disponivel: true, precoJusto, indicadores, setor: row?.setor || null, empresa: row?.empresa || row?.nome || null, fonte: 'Research (mesmo cálculo dos Rankings)', em: o.agora || Date.now() };
  }
  /* Guarda o preço justo oficial e os indicadores na base; se mudarem muito, avisa os outros módulos pelo motor de eventos. */
  async function sincronizarResearch(tk, o = {}) {
    const f = fundamental(tk, o);
    if (!f.disponivel) return { ok: false, motivo: f.motivo };
    const agora = o.agora || Date.now(), out = { ok: true, mudou: false, evento: null };
    if (f.setor || f.empresa) A().registrar(f.tk, { nome: f.empresa, setor: f.setor }, { agora });
    if (f.precoJusto) {
      const ant = KB().ultimo(f.tk, 'preco_justo');
      const a = ant?.valor ? { ...ant.valor } : null; // cópia antes de registrar: o item é atualizado no lugar
      const r = KB().registrar({ tk: f.tk, tipo: 'preco_justo', modulo: 'research', chave: 'pj:' + A().idDe(f.tk) + ':' + f.tk, titulo: 'Preço justo oficial de ' + f.tk, resumo: `R$ ${f.precoJusto.justo} pelo método ${f.precoJusto.metodo || 'dos Rankings'}; margem ${f.precoJusto.margemPct ?? '—'}%.`, valor: f.precoJusto, natureza: 'estimativa', validacao: 'verificado', confiabilidade: 'media', fonte: f.fonte }, { agora });
      const n = f.precoJusto;
      /* Memória: margem grande vira previsão de direção do preço em 1 ano, conferida depois com preço real. */
      if (fin(n.margemPct) && Math.abs(n.margemPct) >= 15 && fin(n.preco)) MEM()?.registrarPrevisao({ origem: 'research:preco_justo', categoria: 'preco', tk: f.tk, direcao: n.margemPct > 0 ? 'alta' : 'queda', horizonteDias: 365, afirmacao: `Margem de ${n.margemPct}% pelo preço justo oficial`, referencia: { preco: n.preco, data: new Date(o.precoEm || agora).toISOString() } }, { agora });
      if (r.mudou && !r.novo && a && fin(a.justo) && a.justo > 0) {
        const dj = (n.justo / a.justo - 1) * 100, dm = fin(n.margemPct) && fin(a.margemPct) ? n.margemPct - a.margemPct : 0;
        if (Math.abs(dj) >= LIMIAR.justoPct || Math.abs(dm) >= LIMIAR.margemPP) {
          out.mudou = true;
          out.evento = { tipoCentral: 'valuation', origem: 'research', conf: 'calculo', impacto: 2, titulo: `Preço justo de ${f.tk} foi de R$ ${a.justo} para R$ ${n.justo} (margem ${a.margemPct ?? '—'}% → ${n.margemPct ?? '—'}%)`, fonte: f.fonte, ativos: [{ tk: f.tk, ligacao: 'direta' }], valor: { antes: a, depois: n }, quando: agora };
          if (o.publicar !== false) await EV().publicar(out.evento, { agora });
        }
      }
    }
    if (Object.keys(f.indicadores).length) KB().registrar({ tk: f.tk, tipo: 'indicador', modulo: 'research', chave: 'ind:' + f.tk, titulo: 'Indicadores de ' + f.tk, resumo: Object.entries(f.indicadores).map(([k, v]) => k + ' ' + r2(v)).join(', '), valor: f.indicadores, natureza: 'dado_real', validacao: 'verificado', confiabilidade: 'media', fonte: f.fonte }, { agora });
    return out;
  }

  /* =================== Fase 6: Áurea como investigadora (conferência de fontes, sem IA) =================== */
  const RX_NEGA = /desment|nega |esclarec|n[aã]o procede|sem fundamento|n[aã]o h[aá] negocia/i;
  function conferirFontes(itens, o = {}) {
    const L = (itens || []).map((it) => ({ ...it, validacao: CONF_VALID[it.conf] || 'nao_verificado' }));
    const contradicoes = [];
    for (const a of L) {
      if (a.conf !== 'imprensa' && a.conf !== 'imprensa2') continue;
      const desm = L.find((b) => (b.conf === 'oficial') && RX_NEGA.test(b.titulo || '') && (b.ativos || []).some((x) => (a.ativos || []).some((y) => A().idDe(x.tk) === A().idDe(y.tk))) && Math.abs((Date.parse(b.quando) || 0) - (Date.parse(a.quando) || 0)) <= 7 * 864e5);
      if (desm) { a.validacao = 'contraditorio'; contradicoes.push({ texto: `A notícia "${String(a.titulo).slice(0, 90)}" é contestada por comunicado oficial: "${String(desm.titulo).slice(0, 90)}".`, fontes: [a.fonte, desm.fonte].filter(Boolean) }); }
    }
    if (fin(o.precoVivo) && fin(o.precoResearch) && o.precoResearch > 0) {
      const d = (o.precoVivo / o.precoResearch - 1) * 100;
      if (Math.abs(d) >= LIMIAR.precoDivergePct) contradicoes.push({ texto: `A cotação ao vivo (${r2(o.precoVivo)}) difere ${r2(d)}% do preço usado no Research (${r2(o.precoResearch)}). O preço justo e a margem podem estar desatualizados.`, fontes: ['Cotação ao vivo', 'Research'] });
    }
    return { itens: L, contradicoes, naoConfirmadas: L.filter((x) => x.validacao === 'fonte_unica').length };
  }
  function eventosRadar(tk, o = {}) { try { return Array.isArray(o.radar) ? o.radar : (w.DiarioRadarEventos?.doAtivo?.(tk) || []); } catch { return []; } }
  // v1652: TRM.melhorPx já devolve o preço único (DiarioPreco) para ações; sem TRM, o próprio DiarioPreco.
  function precoVivo(tk) {
    try { const q = w.TRM?.melhorPx?.(tk); if (q && q.px > 0) return q; } catch {}
    try { const q = w.DiarioPreco?.get?.(tk); return q && q.px > 0 ? q : null; } catch { return null; }
  }
  function dossiesCom(tk) {
    try {
      const L = w.DiarioAureaInvestigacao?.carregarDossies?.() || [];
      return L.filter((d) => (d.encontradas || []).some((e) => norm(e.ticker || e.tk) === tk)).map((d) => ({ titulo: d.titulo, em: d.atualizado_em || d.criado_em })).slice(0, 3);
    } catch { return []; }
  }
  function investigar(tk, o = {}) {
    const t = norm(tk), f = o.fund || fundamental(t, o), q = o.preco !== undefined ? o.preco : precoVivo(t);
    const conf = conferirFontes(eventosRadar(t, o), { precoVivo: q?.px, precoResearch: f.precoJusto?.preco });
    const teseRes = estadoTese(t, o);
    const ameacas = conf.itens.filter((i) => i.validacao !== 'contraditorio' && (i.tipo === 'fato' || /invalid|preju|rebaix|recupera[cç][aã]o judicial|investiga/i.test(i.titulo || '')) && teseRes.estado !== 'sem_tese');
    const out = { tk: t, evidencias: conf.itens.slice(0, 8).map((i) => ({ texto: i.titulo, tipo: i.tipoNome || i.tipo, quando: i.quando, validacao: i.validacao, fonte: i.fonte || i.confNome || null, link: i.link || null })), contradicoes: conf.contradicoes, naoConfirmadas: conf.naoConfirmadas, ameacas: ameacas.map((i) => i.titulo).slice(0, 4), investigacoes: dossiesCom(t), em: o.agora || Date.now() };
    if (out.evidencias.length || out.contradicoes.length) KB().registrar({ tk: t, tipo: 'aurea', modulo: 'aurea', chave: 'aurea:' + t, titulo: 'Conferência de fontes de ' + t, resumo: `${out.evidencias.length} evidências; ${out.naoConfirmadas} de fonte única; ${out.contradicoes.length} contradições.`, valor: { contradicoes: out.contradicoes.map((c) => c.texto), ameacas: out.ameacas }, natureza: 'estimativa', validacao: out.contradicoes.length ? 'contraditorio' : 'verificado', fonte: 'Áurea (conferência sem IA)' }, { agora: o.agora });
    return out;
  }

  /* v1450: precedente histórico do ativo, lido do MESMO registro do conhecimento (mesma versão em qualquer aba).
   * Quem grava é a memória histórica quando alguém investiga; aqui só lê. Nada novo é calculado. */
  function precedente(tk) {
    try {
      const it = (KB().linha(norm(tk), { tipo: 'cenario', limite: 20 }) || []).find((x) => x.modulo === 'historico');
      if (!it) return null;
      return { titulo: it.titulo, resumo: it.resumo, versao: it.versao, em: it.atualizadoEm || it.publicadoEm || null, chave: it.chave, registro: it.h || null, eventos: it.valor?.eventos || [], cenario: it.valor?.cenario || null, comparabilidade: it.valor?.comparabilidade || null, fonte: it.fonte || 'Memória histórica do app', natureza: 'evidencia_historica', aviso: 'Frequência do passado não é probabilidade do futuro.' };
    } catch { return null; }
  }

  /* v1473: sazonalidade do ativo pelo mesmo motor da aba Sazonalidade do Terminal (janela padrão, mês atual).
   * Só lê o que o aparelho já tem; é evidência histórica, não previsão. */
  function sazonalidade(tk) {
    try {
      const SD = typeof window !== 'undefined' ? window.DiarioSazonalidade : null, MO = typeof window !== 'undefined' ? window.DiarioSazonalidadeMotor : null;
      const c = SD?.contextoJa?.(tk);
      if (!c || !c.mes) return null;
      return {
        texto: MO?.frase ? MO.frase(c) : '', mes: c.mes.nome, n: c.mes.n, media: c.mes.media, mediana: c.mes.mediana, pctAlta: c.mes.pctAlta,
        janela: c.janela, serie: c.serie, unidade: c.unidade, amostraPequena: !!c.mes.amostraPequena,
        parcial: c.parcial ? { mes: c.parcial.mes, v: c.parcial.v, ate: c.parcial.ate } : null,
        atualizadoEm: c.atualizadoEm, natureza: 'evidencia_historica', aviso: c.aviso,
      };
    } catch { return null; }
  }

  /* =================== Fase 7: Conselho com 7 especialistas =================== */
  /* Pacote único: os 7 recebem exatamente os mesmos dados (vai no campo "central" do /v1/aurea-tese). */
  function pacoteConselho(tk, o = {}) {
    const t = norm(tk), f = fundamental(t, o), inv = investigar(t, { ...o, fund: f }), est = estadoTese(t, o);
    const out = {
      precoJusto: f.precoJusto ? { justo: f.precoJusto.justo, preco: f.precoJusto.preco, margemPct: f.precoJusto.margemPct, metodo: f.precoJusto.metodo || '', fonte: 'Research' } : null,
      indicadores: f.disponivel ? f.indicadores : null,
      eventos: inv.evidencias.slice(0, 8).map((e) => ({ tipo: e.tipo, titulo: e.texto, quando: String(e.quando || '').slice(0, 25), validacao: e.validacao, fonte: String(e.fonte || '').slice(0, 80) })),
      aurea: inv.contradicoes.map((c) => ({ texto: c.texto, validacao: 'contraditorio' })).concat(inv.ameacas.map((x) => ({ texto: 'Possível ameaça à tese: ' + x, validacao: 'nao_verificado' }))).slice(0, 6),
      estadoTese: est.estado !== 'sem_tese' ? { estado: est.estado, motivos: est.mudaTese.concat(est.atencao).slice(0, 4) } : null,
      precedente: precedente(t),
      sazonalidade: sazonalidade(t),
      fonte: 'Cérebro central do Diário (Research, radar, monitor de teses, memória histórica, sazonalidade)',
    };
    return out.precoJusto || out.indicadores || out.eventos.length || out.aurea.length || out.estadoTese || out.precedente || out.sazonalidade ? out : null;
  }
  /* Mesmo pacote em texto, para o debate do Conselho (conselho-debate-v1363). */
  function textoConselho(tk, o = {}) {
    const p = pacoteConselho(tk, o);
    if (!p) return '';
    const L = [];
    if (p.precoJusto) L.push(`Preço justo oficial (Research): ${p.precoJusto.justo} contra preço ${p.precoJusto.preco ?? '—'}; margem ${p.precoJusto.margemPct ?? '—'}% (${p.precoJusto.metodo || 'método dos Rankings'}).`);
    if (p.indicadores && Object.keys(p.indicadores).length) L.push('Indicadores: ' + Object.entries(p.indicadores).map(([k, v]) => k + ' ' + r2(v)).join(', ') + '.');
    for (const e of p.eventos.slice(0, 5)) L.push(`Evento (${e.validacao === 'verificado' ? 'fonte oficial' : e.validacao === 'corroborado' ? 'duas fontes' : 'NÃO confirmado'}): ${e.titulo}`);
    for (const a of p.aurea.slice(0, 3)) L.push('Conferência da Áurea: ' + a.texto);
    if (p.estadoTese) L.push(`Estado da tese: ${ESTADOS[p.estadoTese.estado]}. ${p.estadoTese.motivos.slice(0, 2).join(' ')}`);
    if (p.sazonalidade && p.sazonalidade.texto) L.push(p.sazonalidade.texto);
    if (p.precedente) L.push(`Precedente histórico (evidência histórica, não previsão; registro v${p.precedente.versao || 1} de ${String(p.precedente.em || '').slice(0, 10)}): ${p.precedente.resumo}${p.precedente.comparabilidade ? ' Comparabilidade com hoje: ' + p.precedente.comparabilidade + '.' : ''}`);
    // v1491: estudos do Terminal já calculados no aparelho (formato único, com amostra e data). Sazonalidade já entra acima.
    try {
      const ES = w.DiarioEstudos;
      for (const r of (ES?.consultar?.({ ativo: norm(tk), minConfianca: 'baixa' }) || []).filter((x) => !/^sazonalidade/.test(x.estudo)).slice(0, 4)) { const t = ES.texto(r); if (t) L.push('Estudo (evidência histórica): ' + t); }
    } catch {}
    return L.join('\n');
  }
  /* Confronto das opiniões: mostra consenso só quando todos com dados concordam; senão, os dois lados com as evidências. */
  function confrontar(rev) {
    const P = Array.isArray(rev?.pareceres) ? rev.pareceres : [];
    const com = P.filter((p) => p.situacao && p.situacao !== 'sem_dados');
    const favor = com.filter((p) => p.situacao === 'confirma' || p.situacao === 'mantem'), contra = com.filter((p) => p.situacao === 'enfraquece' || p.situacao === 'invalida');
    const nome = (p) => LENTES[p.id] || p.id;
    const lado = (L) => L.map((p) => ({ id: p.id, nome: nome(p), situacao: p.situacao, evidencias: (p.evidencias || []).slice(0, 2), confianca: p.confianca || null }));
    let tipo = 'sem_dados';
    if (com.length >= 2 && !contra.length) tipo = 'consenso_favoravel';
    else if (com.length >= 2 && !favor.length) tipo = 'consenso_contrario';
    else if (favor.length && contra.length) tipo = 'divergencia';
    else if (com.length === 1) tipo = 'opiniao_unica';
    const motivos = (rev?.divergencias || []).map((d) => ({ entre: [LENTES[d.a] || d.a, LENTES[d.b] || d.b], tema: d.tema, por_que: d.por_que || '', a: d.posicao_a, b: d.posicao_b }));
    let conclusao;
    if (tipo === 'sem_dados') conclusao = 'Nenhum especialista teve dados para opinar.';
    else if (tipo === 'opiniao_unica') conclusao = `Só ${nome(com[0])} teve dados para opinar; não há base para consenso.`;
    else if (tipo === 'divergencia') conclusao = `Sem consenso: ${favor.map(nome).join(', ')} veem a tese mantida ou reforçada; ${contra.map(nome).join(', ')} veem enfraquecimento.`;
    else conclusao = `${com.length} de ${P.length || 7} especialistas com dados concordam (${tipo === 'consenso_favoravel' ? 'tese mantida ou reforçada' : 'tese enfraquecida'}).` + (P.length - com.length ? ` ${P.length - com.length} sem dados.` : '');
    if (contra.some((p) => p.situacao === 'invalida')) conclusao += ' Pelo menos um especialista vê a condição de invalidação atingida.';
    return { tipo, conclusao, favor: lado(favor), contra: lado(contra), semDados: P.filter((p) => !com.includes(p)).map(nome), motivos, concordancias: (rev?.concordancias || []).slice(0, 4), independentes: P.map((p) => ({ id: p.id, nome: nome(p), situacao: p.situacao, leitura: p.leitura })) };
  }

  /* =================== Fase 8: Monitor de teses com estado contínuo =================== */
  function teseDe(tk, o = {}) {
    const ids = new Set(A().tickersDe(norm(tk), o).map((x) => x.tk));
    return A().teses(o).filter((t) => ids.has(norm(t.tk)))[0] || null;
  }
  const TIPOS_MUDA = new Set(['fundamento', 'endividamento', 'valuation', 'invalida', 'proventos']);
  function estadoTese(tk, o = {}) {
    const t = o.tese !== undefined ? o.tese : teseDe(tk, o);
    if (!t) return { estado: 'sem_tese', nome: ESTADOS.sem_tese, mudaTese: [], atencao: [], evidencias: [] };
    let res = o.resultadoTese !== undefined ? o.resultadoTese : null;
    if (o.resultadoTese === undefined) { try { res = w.DiarioTeses?.resultado?.(t.id) || null; } catch { res = null; } }
    const itens = res?.itens || [];
    const muda = itens.filter((i) => TIPOS_MUDA.has(i.tipo) && i.nivel !== 'info'), atencao = itens.filter((i) => !TIPOS_MUDA.has(i.tipo) || i.nivel === 'info').filter((i) => i.tipo !== 'confirma');
    const confirma = itens.filter((i) => i.tipo === 'confirma');
    const cons = t.conselho ? confrontar(t.conselho) : null;
    let estado = 'inalterada';
    if (itens.some((i) => i.tipo === 'invalida') || (cons && cons.contra.some((p) => p.situacao === 'invalida') && cons.tipo !== 'consenso_favoravel')) estado = 'potencialmente_invalidada';
    else if (muda.some((i) => i.nivel === 'alto') || muda.length >= 2) estado = 'enfraquecida';
    else if (muda.length || (cons && cons.tipo === 'consenso_contrario')) estado = 'sob_pressao';
    else if (confirma.length || (cons && cons.tipo === 'consenso_favoravel' && cons.favor.some((p) => p.situacao === 'confirma'))) estado = 'fortalecida';
    if (!res && !t.conselho) return { estado: 'inalterada', nome: ESTADOS.inalterada, conferida: false, mudaTese: [], atencao: ['O monitor ainda não conferiu esta tese com o último balanço.'], evidencias: [], teseId: t.id };
    return { estado, nome: ESTADOS[estado], conferida: !!res, teseId: t.id, revisada: t.revisada || null, mudaTese: muda.map((i) => i.texto), atencao: atencao.map((i) => i.texto), confirma: confirma.map((i) => i.texto), evidencias: itens.filter((i) => i.link).map((i) => i.link).slice(0, 4), conselho: cons ? { tipo: cons.tipo, conclusao: cons.conclusao } : null, em: res?.em || null };
  }

  /* =================== Fase 9: Radar de eventos ligado ao motor central =================== */
  function deRadar(it) {
    return { origem: 'radar', tipo: it.tipo, titulo: it.titulo, quando: it.quando, conf: it.conf, impacto: it.impacto, fonte: it.fonte || it.confNome || null, link: it.link || null, nota: it.nota || null, ativos: (it.ativos || []).map((a) => ({ tk: a.tk, ligacao: a.ligacao, carteira: a.carteira, tese: a.tese, peso: a.peso })) };
  }
  async function alimentarDoRadar(o = {}) {
    let itens = [];
    try { itens = Array.isArray(o.itens) ? o.itens : (w.DiarioRadarEventos?.coletar?.(o)?.itens || []); } catch { itens = []; }
    let aceitos = 0;
    for (const it of itens) {
      if (it.futuro && it.origem === 'agenda') continue; // agenda futura não é evento ocorrido
      if (it.nivel === 'baixa' && !(it.ativos || []).some((a) => a.carteira || a.tese)) continue;
      const r = await EV().publicar(deRadar(it), { agora: o.agora, processar: false });
      if (r.aceito) aceitos++;
    }
    const p = aceitos ? await EV().processar({ agora: o.agora }) : { processados: 0 };
    return { lidos: itens.length, aceitos, processados: p.processados };
  }

  /* =================== Fase 10: Quant (motor único de risco) =================== */
  function riscoAtivo(tk, o = {}) {
    const t = norm(tk);
    let u = o.risco !== undefined ? o.risco : null;
    if (o.risco === undefined) { try { u = w.DiarioRiscoCarteira?.ultimo?.() || null; } catch { u = null; } }
    if (!u) return { tk: t, disponivel: false, motivo: 'Risco da carteira ainda não calculado hoje (Carteira › Risco).' };
    const ids = new Set(A().tickersDe(t, o).map((x) => x.tk));
    const at = (u.ativos || []).filter((a) => ids.has(norm(a.tk)));
    const soma = (k) => r2(at.reduce((s, a) => s + (+a[k] || 0), 0));
    const pares = (u.pares || []).filter((p) => ids.has(norm(p[0])) || ids.has(norm(p[1]))).map((p) => ({ com: ids.has(norm(p[0])) ? p[1] : p[0], corr: p[2] }));
    return { tk: t, disponivel: true, naCarteira: at.length > 0, pesoValor: at.length ? soma('pesoValor') : 0, pesoRisco: at.length ? soma('pesoRisco') : 0, volAnual: at.length ? at[0].volAnual : null, pares, consolidado: { volCarteira: u.volCarteira, var95Pct: u.var95Pct, cvar95Pct: u.cvar95Pct, drawdownPct: u.drawdown?.pct ?? null, usdPct: u.usdPct }, sens: (u.sens || []).filter((s) => fin(s.beta)).map((s) => ({ id: s.id, nome: s.nome, beta: s.beta, r2: s.r2, fraca: s.fraca })), alertas: (u.alertas || []).slice(0, 5), em: u.em, fonte: 'Motor único de risco da carteira' };
  }
  /* Impacto de um evento no risco: quanto da carteira (em valor e em risco) está exposto. Queda de preço vira desvios-padrão. */
  function impactoEvento(ev, o = {}) {
    const linhas = [];
    let valor = 0, risco = 0;
    for (const id of ev.empresas || []) {
      const tk = (ev.ativos || []).find((a) => a.empresa === id)?.tk;
      if (!tk) continue;
      const r = riscoAtivo(tk, o);
      if (!r.disponivel || !r.naCarteira) continue;
      valor += r.pesoValor; risco += r.pesoRisco;
      let txt = `${tk}: ${r.pesoValor}% da carteira em valor e ${r.pesoRisco}% do risco.`;
      const v = ev.valor?.variacaoPct;
      if (ev.tipo === 'queda_preco' && fin(v) && fin(r.volAnual) && r.volAnual > 0) txt += ` A queda de ${r2(Math.abs(v))}% equivale a ${r2(Math.abs(v) / (r.volAnual / Math.sqrt(252)))} desvios-padrão diários.`;
      if (r.pares.length) txt += ` Anda junto com ${r.pares.map((p) => p.com).join(', ')}.`;
      linhas.push(txt);
    }
    return { pesoValor: r2(valor), pesoRisco: r2(risco), linhas };
  }

  /* =================== Fase 11: Carteira =================== */
  function visaoAtivo(tk, o = {}) {
    const t = norm(tk), pf = A().perfil(t, o), f = o.fund || fundamental(t, o), q = o.preco !== undefined ? o.preco : precoVivo(t);
    const pos = pf.posicoes[0] || null, r = riscoAtivo(t, o), est = estadoTese(t, o), evs = eventosRadar(t, o);
    const pj = f.precoJusto;
    const px = fin(q?.px) ? q.px : (pj?.preco ?? null);
    const margem = pj && fin(px) && px > 0 && pj.justo > 0 ? r2((1 - px / pj.justo) * 100) : null; // v1754: margem de segurança, (justo − preço) ÷ justo, a mesma do Research. Antes era o potencial de alta e a frase dizia "99% abaixo"
    const alertas = [];
    if (est.estado === 'potencialmente_invalidada' || est.estado === 'enfraquecida') alertas.push({ nivel: 'alto', texto: `Tese ${est.nome.toLowerCase()}: ${est.mudaTese[0] || 'veja o monitor de teses'}` });
    for (const e of evs.filter((x) => x.nivel === 'alta').slice(0, 2)) alertas.push({ nivel: 'alto', texto: e.titulo });
    for (const a of (r.alertas || []).filter((x) => String(x.texto || '').includes(t)).slice(0, 2)) alertas.push({ nivel: a.nivel === 'alto' ? 'alto' : 'medio', texto: a.texto });
    return { tk: t, posicao: pos ? { q: pos.q, pm: pos.pm, valor: pos.v, peso: pos.peso } : null, cotacao: fin(px) ? { px: r2(px), fonte: q?.fonte || (pj ? 'Research' : null) } : null, precoJusto: pj ? pj.justo : null, margemPct: margem, metodo: pj?.metodo || null, risco: r, tese: est, eventos: evs.slice(0, 5).map((e) => ({ titulo: e.titulo, nivel: e.nivel, quando: e.quando, conf: e.confNome || e.conf })), alertas, precedente: precedente(t) };
  }
  /* Impacto das notícias e eventos sobre a carteira inteira, com concentrações e riscos relacionados. Nunca sugere operação. */
  function impactoCarteira(o = {}) {
    const pos = A().posicoes(o);
    let exp = null; try { exp = w.DiarioRiscoCarteira?.exposicao?.(pos) || null; } catch {}
    let itens = []; try { itens = Array.isArray(o.radar) ? o.radar : (w.DiarioRadarEventos?.coletar?.(o)?.itens || []); } catch {}
    const peso = new Map((exp?.porAtivo || []).map((p) => [norm(p.tk), p.peso]));
    const porAtivo = new Map();
    for (const it of itens) for (const a of it.ativos || []) {
      if (!a.carteira) continue;
      const k = norm(a.tk), x = porAtivo.get(k) || { tk: k, peso: peso.get(k) ?? a.peso ?? 0, alta: 0, media: 0, baixa: 0, titulos: [] };
      x[it.nivel] = (x[it.nivel] || 0) + 1; if (x.titulos.length < 2) x.titulos.push(it.titulo);
      porAtivo.set(k, x);
    }
    const L = [...porAtivo.values()].sort((a, b) => (b.alta * 3 + b.media) * (b.peso || 1) - (a.alta * 3 + a.media) * (a.peso || 1));
    const pesoComAlta = r2(L.filter((x) => x.alta).reduce((s, x) => s + (+x.peso || 0), 0));
    const u = (() => { try { return w.DiarioRiscoCarteira?.ultimo?.() || null; } catch { return null; } })();
    const relacionados = (u?.pares || []).filter((p) => L.some((x) => x.alta && (x.tk === norm(p[0]) || x.tk === norm(p[1])))).map((p) => `${p[0]} e ${p[1]} andam juntos (correlação ${p[2]}).`);
    return { ativos: L, pesoComEventoAlto: pesoComAlta, concentracoes: (exp?.alertas || []).map((a) => a.texto), relacionados, em: o.agora || Date.now() };
  }

  /* =================== Fase 12: inteligência macro =================== */
  const MACRO = [
    { k: 'selic_meta', id1818: 'selic', nome: 'Selic meta', grupo: 'brasil', lim: 0.01, un: 'p.p.', fator: 'juros' },
    { k: 'ipca_12m', id1818: 'ipca12', nome: 'IPCA 12 meses', grupo: 'brasil', lim: 0.3, un: 'p.p.', fator: 'inflacao' },
    { k: 'dolar_ptax', id1818: 'ptax', nome: 'Dólar PTAX', grupo: 'brasil', limPct: 3, un: '%', fator: 'dolar' },
    { k: 'ibc_br_12m', id1818: 'ibc_br', nome: 'IBC-Br 12 meses', grupo: 'brasil', lim: 0.5, un: 'p.p.', fator: null },
    { k: 'desemprego_pnad', id1818: 'desemprego', nome: 'Desemprego', grupo: 'brasil', lim: 0.3, un: 'p.p.', fator: null },
    { k: 'us_10y', id1818: 'us10y', nome: 'Juros de 10 anos dos EUA', grupo: 'mundo', lim: 0.25, un: 'p.p.', fator: 'juros_eua' },
    { k: 'dxy', id1818: 'dolar', nome: 'Índice do dólar (DXY)', grupo: 'mundo', limPct: 2, un: '%', fator: 'dolar' },
  ];
  /* Hipóteses econômicas (não comprovadas) de setores sensíveis; a ligação contratual ou medida tem prioridade. */
  const SETORES = { juros: /varejo|consumo|constru|imobili|utilidade|el[eé]tric|saneamento|banco|financ/i, dolar: /papel|celulose|minera|petr[oó]leo|g[aá]s|frigor|alimentos|siderur|agro|a[eé]rea/i, inflacao: /varejo|consumo|el[eé]tric|saneamento|rodovia|concess/i, juros_eua: /tecnologia|software|growth/i };
  function leituraMacro(o = {}) {
    let M = o.macro !== undefined ? o.macro : w.DiarioMacroFiscal || null;
    try { if (typeof M === 'function') M = M() || null; } catch { M = null; } // v1637: função ou objeto
    if (!M) return { disponivel: false, motivo: 'Dados macro ainda não carregados no aparelho.', indicadores: [], mudancas: [] };
    const indicadores = [], mudancas = [];
    for (const d of MACRO) {
      const x = M?.[d.grupo]?.[d.k];
      if (!x || !fin(+x.valor)) continue;
      const v = +x.valor, a = fin(+x.anterior) ? +x.anterior : null;
      const delta = a == null ? null : d.limPct ? (a ? (v / a - 1) * 100 : null) : v - a;
      // v1818: de quando é o número (referência e atualização) e se passou do prazo da série; sem data, "data a conferir".
      const MD = w.DiarioMacroData, rt = MD ? MD.rotulo({ id: d.id1818, ref: x.data || null, atualizado: M?.gerado_em }, o.agora || Date.now()) : null;
      const quando = rt ? { referente: rt.st === 'sem_data' ? 'data a conferir' : rt.refTxt, periodo: MD.texto(rt), velho: rt.velho } : {};
      indicadores.push({ k: d.k, nome: d.nome, valor: v, anterior: a, data: x.data || null, delta: r2(delta), un: d.un, ...quando });
      if (delta != null && Math.abs(delta) >= (d.limPct || d.lim)) mudancas.push({ k: d.k, nome: d.nome, valor: v, anterior: a, delta: r2(delta), un: d.un, data: x.data || null, fator: d.fator, ...quando });
    }
    const alertas = (M?.liquidez_sistemica?.alertas || []).slice(0, 3).map((a) => String(a?.texto || a).slice(0, 200));
    return { disponivel: true, indicadores, mudancas, alertas, fonte: 'Banco Central, IBGE e FRED (macro-fiscal do Diário)', em: o.agora || Date.now() };
  }
  /* Quem é afetado e com que força de prova: causal (contrato ou contabilidade), correlação medida, ou hipótese. */
  function afetadosMacro(mud, o = {}) {
    const pos = A().posicoes(o), out = [];
    let sens = []; try { sens = (o.risco !== undefined ? o.risco : w.DiarioRiscoCarteira?.ultimo?.())?.sens || []; } catch {}
    const s = sens.find((x) => x.id === mud.fator && fin(x.beta));
    if (s && !s.fraca) out.push({ alvo: 'Carteira inteira', natureza: 'correlacao', texto: `A carteira tem beta ${s.beta} com ${s.nome} (R² ${s.r2}): correlação medida, não causa comprovada.` });
    for (const p of pos) {
      const tk = norm(p.tk), info = (() => { try { return w.DiarioRiscoCarteira?.classificar?.(p); } catch { return null; } })();
      const setor = p.setor || rowDe(tk)?.setor || '';
      if (mud.fator === 'dolar' && info?.moeda === 'USD') out.push({ alvo: tk, tk, natureza: 'causal', texto: `${tk} é cotado em dólar: o valor em reais muda com o câmbio (efeito contábil).` });
      else if (mud.fator === 'juros' && (p.cl === 'tesouro' || p.cl === 'rf') && /SELIC|DI\b|CDI|LFT/i.test(tk + ' ' + (p.nome || ''))) out.push({ alvo: tk, tk, natureza: 'causal', texto: `${tk} é pós-fixado: a remuneração acompanha a Selic por contrato.` });
      else if (mud.fator && SETORES[mud.fator]?.test(setor)) out.push({ alvo: tk, tk, natureza: 'hipotese', texto: `${tk} (${setor}) costuma ser sensível a ${mud.nome.toLowerCase()}. Hipótese, não medida.` });
    }
    return out;
  }
  async function publicarMacro(o = {}) {
    const L = leituraMacro(o);
    if (!L.disponivel) return { publicados: 0 };
    let n = 0;
    for (const m of L.mudancas) {
      const af = afetadosMacro(m, o);
      try { w.DiarioRelacoes?.deMacro?.(m, af, { fonte: L.fonte }); } catch {}
      KB().registrar({ empresa: 'IDX:MACRO', tipo: 'macro', modulo: 'macro', chave: 'macro:' + m.k + ':' + (m.data || ''), titulo: `${m.nome}: ${m.anterior} → ${m.valor}`, resumo: af.map((x) => x.texto).slice(0, 3).join(' '), valor: { ...m, afetados: af }, natureza: 'dado_real', validacao: 'verificado', fonte: L.fonte, publicadoEm: m.data || null }, { agora: o.agora });
      const ativos = af.filter((x) => x.tk).map((x) => ({ tk: x.tk, carteira: true, ligacao: x.natureza === 'hipotese' ? 'hipotese' : 'tema' }));
      const r = await EV().publicar({ tipoCentral: 'macro', origem: 'macro', conf: 'oficial', impacto: 2, titulo: `${m.nome} mudou de ${m.anterior} para ${m.valor}`, quando: m.data || o.agora || Date.now(), fonte: L.fonte, ativos, valor: m, chaveCentral: 'macro:' + m.k + ':' + (m.data || '') }, { agora: o.agora, processar: false });
      if (r.aceito) n++;
    }
    if (n) await EV().processar({ agora: o.agora });
    return { publicados: n, mudancas: L.mudancas.length };
  }

  /* =================== Quedas de preço e ameaças à tese (eventos derivados) =================== */
  async function publicarQuedas(o = {}) {
    const tks = new Set([...A().posicoes(o).map((p) => norm(p.tk)), ...A().teses(o).map((t) => norm(t.tk))]);
    let n = 0;
    for (const tk of tks) {
      const q = o.cotacoes ? o.cotacoes[tk] : precoVivo(tk);
      if (!q || !fin(q.d1)) continue;
      const r = riscoAtivo(tk, o), sd = r.disponivel && fin(r.volAnual) ? r.volAnual / Math.sqrt(252) : null;
      const limite = Math.max(LIMIAR.quedaPct, sd ? LIMIAR.quedaDesvios * sd : 0);
      if (q.d1 > -limite) continue;
      const rr = await EV().publicar({ tipoCentral: 'queda_preco', origem: 'cotacao', conf: 'oficial', impacto: 2, titulo: `${tk} caiu ${r2(Math.abs(q.d1))}% no dia`, quando: q.priceAt || o.agora || Date.now(), fonte: q.fonte || 'Cotação', ativos: [{ tk, carteira: A().posicoes(o).some((p) => norm(p.tk) === tk), tese: A().teses(o).some((t) => norm(t.tk) === tk) }], valor: { variacaoPct: q.d1 } }, { agora: o.agora, processar: false });
      if (rr.aceito) { n++; memorizarAlerta(tk, 'queda_preco', o); }
    }
    if (n) await EV().processar({ agora: o.agora });
    return { publicados: n };
  }
  function lsJ(k, d) { try { return JSON.parse(w.localStorage?.getItem(k) || 'null') ?? d; } catch { return d; } }
  async function conferirTeses(o = {}) {
    const k = 'central-estado-teses-v1446:' + ((() => { try { return (typeof syncOwner === 'function' && syncOwner()) || (typeof SESS !== 'undefined' && SESS?.uid) || 'local'; } catch { return 'local'; } })());
    const ant = lsJ(k, {}), novo = {};
    let n = 0;
    for (const t of A().teses(o)) {
      const tk = norm(t.tk), e = estadoTese(tk, { ...o, tese: t });
      novo[tk] = e.estado;
      KB().registrar({ tk, tipo: 'tese', modulo: 'teses', chave: 'tese:' + t.id, titulo: `Tese de ${tk}: ${e.nome}`, resumo: (e.mudaTese[0] || e.atencao[0] || 'Sem mudança relevante.'), valor: { estado: e.estado, mudaTese: e.mudaTese, atencao: e.atencao }, natureza: 'dado_real', validacao: 'verificado', fonte: 'Monitor de teses' }, { agora: o.agora });
      const piorou = ['enfraquecida', 'potencialmente_invalidada'].includes(e.estado) && ant[tk] !== e.estado;
      if (piorou) { const r = await EV().publicar({ tipoCentral: 'ameaca_tese', origem: 'teses', conf: 'calculo', impacto: 3, titulo: `Tese de ${tk} ficou ${e.nome.toLowerCase()}`, nota: e.mudaTese.slice(0, 2).join(' '), quando: o.agora || Date.now(), fonte: 'Monitor de teses', ativos: [{ tk, tese: true, carteira: A().posicoes(o).some((p) => norm(p.tk) === tk) }] }, { agora: o.agora, processar: false }); if (r.aceito) { n++; memorizarAlerta(tk, 'ameaca_tese', o); } }
      /* Memória: cada especialista que viu a tese piorar ou se confirmar vira previsão conferida em 180 dias. */
      for (const p of t.conselho?.pareceres || []) {
        const dir = p.situacao === 'enfraquece' || p.situacao === 'invalida' ? 'piora' : p.situacao === 'confirma' ? 'melhora' : null;
        if (dir && t.conselho.ia !== false && (o.agora || Date.now()) - (+t.conselho.em || 0) < 30 * 864e5) MEM()?.registrarPrevisao({ origem: 'conselho:' + p.id, categoria: 'tese', tk, direcao: dir, horizonteDias: 180, afirmacao: `${LENTES[p.id] || p.id}: ${p.situacao}`, confianca: p.confianca }, { agora: o.agora });
      }
    }
    try { w.localStorage?.setItem(k, JSON.stringify(novo)); } catch {}
    if (n) await EV().processar({ agora: o.agora });
    return { teses: Object.keys(novo).length, ameacas: n };
  }

  /* Memória: cada alerta importante aceito vira um registro que será conferido (antecipou evento ou queda?). */
  function memorizarAlerta(tk, origem, o = {}) {
    const q = o.cotacoes ? o.cotacoes[tk] : precoVivo(tk);
    return MEM()?.registrarPrevisao({ origem: 'alerta:' + origem, categoria: 'antecipa', tk, direcao: 'piora', horizonteDias: 90, limiarPct: 10, afirmacao: 'Alerta de ' + origem, referencia: q && fin(q.px) ? { preco: q.px, data: new Date(Math.min(o.agora || Date.now(), q.priceAt || o.agora || Date.now())).toISOString() } : null }, { agora: o.agora });
  }
  /* v1492: fechamentos diários já carregados pelo gráfico (nenhuma chamada nova). O fechamento de um dia só vale
   * a partir do fim daquele dia, para nunca parecer anterior ao registro. */
  function fechamentosDiarios(tk, agora, o = {}) {
    let rows = null;
    try { rows = o.candles ? o.candles[tk] : w.TRM?.TR?.dados?.['cd|' + tk + '|1d']?.v?.candles; } catch {}
    if (!Array.isArray(rows)) return [];
    const out = [];
    for (const r of rows) {
      if (!Array.isArray(r) || !fin(r[0]) || !fin(r[4]) || !(r[4] > 0)) continue;
      const fimDia = Math.floor(r[0] * 1000 / 864e5) * 864e5 + 864e5 - 1;
      out.push({ t: Math.min(agora, fimDia), c: r[4] });
    }
    return out;
  }
  async function avaliarMemoria(o = {}) {
    const Mm = MEM(); if (!Mm) return { avaliadas: 0 };
    const agora = o.agora || Date.now(), abertas = Mm.registros().filter((x) => x.tipo === 'previsao');
    const series = {}, estados = {}, estadosEm = {};
    for (const p of abertas) {
      if (!series[p.tk]) { const q = o.cotacoes ? o.cotacoes[p.tk] : precoVivo(p.tk); series[p.tk] = [...fechamentosDiarios(p.tk, agora, o), ...(q && fin(q.px) ? [{ t: Math.min(agora, q.priceAt || agora), c: q.px }] : [])]; }
      if (p.categoria === 'tese' && !estados[p.tk]) { const e = estadoTese(p.tk, o); if (e.estado !== 'sem_tese' && e.conferida) { estados[p.tk] = e.estado; estadosEm[p.tk] = e.em || agora; } }
    }
    const eventos = EV().log({ limite: 300 }).flatMap((l) => (l.empresas || []).map((empresa) => ({ empresa, quando: l.quando, relevancia: l.relevancia, titulo: l.titulo, origem: 'alerta:' + l.tipo })));
    return Mm.avaliar({ series, estados, estadosEm, eventos }, { agora });
  }

  /* =================== Assinaturas no motor de eventos =================== */
  function conectar(o = {}) {
    const E = EV();
    E.assinar('research', async (ev, ctx) => { const L = []; for (const a of ev.ativos || []) { const r = await sincronizarResearch(a.tk, { ...o, agora: ctx.agora, publicar: ev.tipo !== 'valuation' }); if (r.ok) L.push(a.tk); } return { resumo: L.length ? 'Fundamentos e preço justo oficiais conferidos: ' + L.join(', ') : 'Fundamentos não carregados no aparelho.' }; });
    E.assinar('quant', (ev, ctx) => { const i = impactoEvento(ev, { ...o, agora: ctx.agora }); for (const id of ev.empresas || []) if (i.linhas.length) KB().registrar({ empresa: id, tipo: 'risco', modulo: 'quant', chave: 'risco:' + ev.chave + ':' + id, titulo: 'Exposição ao evento: ' + ev.titulo.slice(0, 80), resumo: i.linhas.join(' '), valor: i, natureza: 'dado_real', validacao: 'verificado', fonte: 'Motor único de risco' }, { agora: ctx.agora }); return { resumo: i.linhas.length ? i.linhas.join(' ') : 'Sem posição exposta (ou risco não calculado hoje).' }; });
    E.assinar('teses', (ev) => { const L = (ev.ativos || []).map((a) => [a.tk, estadoTese(a.tk, o)]).filter(([, e]) => e.estado !== 'sem_tese'); return { resumo: L.length ? L.map(([tk, e]) => `${tk}: tese ${e.nome.toLowerCase()}; evento pede atenção, não muda a tese sozinho.`).join(' ') : 'Nenhuma tese ligada.' }; });
    E.assinar('carteira', (ev) => { const L = (ev.ativos || []).filter((a) => a.carteira).map((a) => a.tk); return { resumo: L.length ? 'Posições afetadas: ' + L.join(', ') : 'Sem posição afetada.' }; });
    E.assinar('macro', (ev) => ({ resumo: ev.valor?.nome ? `${ev.valor.nome}: ${ev.valor.anterior} → ${ev.valor.valor}` : 'Leitura macro registrada.' }));
    E.assinar('radar', (ev) => ({ resumo: 'Evento visível no radar de ' + (ev.ativos || []).map((a) => a.tk).join(', ') }));
    return E.modulosAssinados();
  }
  /* Uma rodada completa, disparada por eventos de carregamento já existentes (CVM, teses) ou ao abrir uma empresa. */
  let ultimaRodada = 0;
  async function rodada(o = {}) {
    const agora = o.agora || Date.now();
    if (!o.forcar && agora - ultimaRodada < 60e3) return { ignorada: true };
    ultimaRodada = agora;
    const out = {};
    for (const [k, fn] of [['radar', alimentarDoRadar], ['teses', conferirTeses], ['quedas', publicarQuedas], ['macro', publicarMacro], ['memoria', avaliarMemoria]]) {
      try { out[k] = await fn({ ...o, agora }); } catch (e) { out[k] = { erro: String(e?.message || e).slice(0, 120) }; }
    }
    return out;
  }
  if (w.document?.addEventListener && !w.__central1446) {
    w.__central1446 = true;
    conectar();
    const vez = () => { rodada().catch(() => {}); };
    w.document.addEventListener('diario:cvm', vez);
    w.document.addEventListener('diario:teses', vez);
  }

  return Object.freeze({ VERSAO, LIMIAR, ESTADOS, LENTES, precedente, sazonalidade, fundamental, sincronizarResearch, conferirFontes, investigar, pacoteConselho, textoConselho, confrontar, estadoTese, deRadar, alimentarDoRadar, riscoAtivo, impactoEvento, visaoAtivo, impactoCarteira, leituraMacro, afetadosMacro, publicarMacro, publicarQuedas, conferirTeses, memorizarAlerta, avaliarMemoria, conectar, rodada });
});
