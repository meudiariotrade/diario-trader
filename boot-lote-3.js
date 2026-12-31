/* Lote de boot (24 módulos) · SHA256 0fabcfa851528891abdb942be4c11100364cce2b5264d3fbdaa9f6eebae5e4db */
/* === src/intelligence/central-modulos.js === */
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
;
/* === src/intelligence/central-consolidador.js === */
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
;
/* === src/intelligence/central-ui.js === */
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
;
/* === src/intelligence/historico-conceitos.js === */
/* v1450 — Busca associativa na biblioteca (funções puras, sem rede e sem armazenamento).
 * Acha trechos por CONCEITO, não só pela palavra igual: "empresas que sofrem com alta de juros" encontra
 * trechos sobre alavancagem, custo de capital, taxa de desconto e ciclo monetário, mesmo sem a palavra "juros".
 * Como funciona (híbrido, tudo no aparelho):
 *  1. Léxico: as palavras da pergunta, pesadas pela raridade na biblioteca (BM25 simplificado).
 *  2. Conceitual: uma ontologia fixa de conceitos de mercado (termos em português e inglês) e um grafo de relações
 *     com o motivo de cada ligação. A pergunta vira conceitos diretos + conceitos relacionados (peso menor).
 *  3. Nota final = 45% léxico + 55% conceitual. Cada trecho diz POR QUE apareceu.
 * Privacidade: este arquivo não faz fetch, não usa IA e não guarda nada. Os livros nunca saem do aparelho.
 * Camadas (CLAUDE.md §9): trecho de livro = princípio teórico. Nunca "o livro previu o acontecimento".
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioHistoricoConceitos = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const VERSAO = 1452;
  const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  /* Grupos pedidos: economia, princípios de investimento, comportamento do mercado, ciclos, psicologia,
   * gestão de risco, valuation, dívida, liquidez, política monetária, crises e oportunidades. */
  const GRUPOS = Object.freeze({
    economia: 'Conceitos econômicos', principios: 'Princípios de investimento', comportamento: 'Comportamento do mercado',
    ciclos: 'Ciclos econômicos e de mercado', psicologia: 'Psicologia do investidor', risco: 'Gestão de risco', valuation: 'Valuation',
    divida: 'Endividamento', liquidez: 'Liquidez', monetaria: 'Política monetária', crises: 'Crises e oportunidades',
  });

  /* Termos = radicais normalizados (sem acento). Casam no início da palavra: "alavanc" pega alavancagem e alavancada. */
  const CONCEITOS = Object.freeze([
    { id: 'juros', nome: 'juros e política monetária', grupo: 'monetaria', termos: ['juro', 'selic', 'copom', 'fomc', 'fed funds', 'banco central', 'bancos centrais', 'taxa basica', 'aperto monetario', 'afrouxamento', 'politica monetaria', 'interest rate', 'monetary polic', 'central bank', 'rate hike', 'rate cut', 'tightening', 'federal reserve'] },
    { id: 'inflacao', nome: 'inflação', grupo: 'economia', termos: ['inflac', 'ipca', 'igp-m', 'indice de precos', 'poder de compra', 'inflation', 'consumer price', 'deflac', 'deflation', 'hiperinflac'] },
    { id: 'ciclo_economico', nome: 'ciclo econômico', grupo: 'ciclos', termos: ['recessao', 'recessoes', 'expansao economica', 'ciclo economico', 'ciclos economicos', 'desaceleracao', 'crescimento economico', 'pib', 'recession', 'business cycle', 'economic cycle', 'boom', 'depressao', 'depression', 'slowdown'] },
    { id: 'ciclo_mercado', nome: 'ciclo e tendência de mercado', grupo: 'ciclos', termos: ['mercado em alta', 'mercado em baixa', 'mercado de alta', 'mercado de baixa', 'tendencia de alta', 'tendencia de baixa', 'bull market', 'bear market', 'ciclo de mercado', 'reversao', 'topo de mercado', 'fundo de mercado', 'market cycle', 'secular'] },
    { id: 'alavancagem', nome: 'alavancagem e endividamento', grupo: 'divida', termos: ['alavanc', 'endivid', 'divida liquida', 'dividas', 'leverage', 'indebted', 'debt', 'emprestimo', 'borrowing', 'passivo', 'debenture', 'covenant', 'refinanc'] },
    { id: 'custo_capital', nome: 'custo de capital', grupo: 'valuation', termos: ['custo de capital', 'custo do capital', 'wacc', 'taxa de desconto', 'cost of capital', 'discount rate', 'taxa minima de atratividade', 'premio de risco', 'risk premium', 'custo da divida', 'custo do dinheiro'] },
    { id: 'valuation', nome: 'valuation e preço justo', grupo: 'valuation', termos: ['valuation', 'valor intrinseco', 'intrinsic value', 'preco justo', 'margem de seguranca', 'margin of safety', 'fluxo de caixa descontado', 'discounted cash', 'preco/lucro', 'p/l', 'multiplo', 'price-to-earnings', 'earnings yield', 'valor presente', 'present value', 'subavaliad', 'sobrevaloriz', 'undervalued', 'overvalued'] },
    { id: 'liquidez', nome: 'liquidez e caixa', grupo: 'liquidez', termos: ['liquidez', 'liquidity', 'caixa', 'cash', 'funding', 'capital de giro', 'working capital', 'falta de credito', 'resgate', 'redemption', 'margin call', 'chamada de margem', 'iliquid'] },
    { id: 'credito', nome: 'crédito e inadimplência', grupo: 'divida', termos: ['credito', 'credit', 'inadimpl', 'default', 'calote', 'spread de credito', 'credit spread', 'rating', 'classificacao de risco', 'rebaixament', 'downgrade', 'grau de investimento', 'investment grade', 'junk'] },
    { id: 'crise', nome: 'crise e pânico', grupo: 'crises', termos: ['crise', 'crises', 'crash', 'panico', 'panic', 'colapso', 'collapse', 'quebra', 'falencia', 'bankrupt', 'contagio', 'contagion', 'corrida bancaria', 'bank run', 'circuit breaker', 'meltdown', 'turbulencia'] },
    { id: 'bolha', nome: 'bolha e euforia', grupo: 'comportamento', termos: ['bolha', 'bubble', 'euforia', 'euphoria', 'mania', 'especulac', 'speculat', 'exuberancia', 'exuberance', 'frenesi'] },
    { id: 'psicologia', nome: 'psicologia do investidor', grupo: 'psicologia', termos: ['medo', 'fear', 'ganancia', 'greed', 'manada', 'herd', 'vies', 'bias', 'emoc', 'emotion', 'sentimento', 'sentiment', 'otimism', 'pessimism', 'mr. market', 'sr. mercado', 'aversao a perda', 'loss aversion', 'excesso de confianca', 'overconfidence', 'disciplina', 'paciencia', 'patience', 'comportamental', 'behavioral'] },
    { id: 'risco', nome: 'gestão de risco', grupo: 'risco', termos: ['gestao de risco', 'gerenciamento de risco', 'risk management', 'diversific', 'stop loss', 'stop-loss', 'drawdown', 'tamanho da posicao', 'position siz', 'hedge', 'protecao', 'perda maxima', 'controle de risco', 'preservar capital', 'preservacao de capital'] },
    { id: 'volatilidade', nome: 'volatilidade', grupo: 'comportamento', termos: ['volatil', 'oscilac', 'vix', 'desvio padrao', 'standard deviation', 'turbulen', 'instabilidade'] },
    { id: 'cambio', nome: 'câmbio e moeda', grupo: 'economia', termos: ['cambio', 'cambial', 'dolar', 'moeda', 'currency', 'exchange rate', 'desvaloriz', 'devaluation', 'real brasileiro', 'divisas', 'fx'] },
    { id: 'fiscal', nome: 'política fiscal e dívida pública', grupo: 'economia', termos: ['fiscal', 'divida publica', 'deficit', 'superavit', 'gasto publico', 'gastos publicos', 'teto de gastos', 'arcabouco', 'austeridade', 'austerity', 'government debt', 'public debt', 'orcamento', 'budget', 'risco pais', 'soberan', 'sovereign'] },
    { id: 'commodities', nome: 'commodities', grupo: 'economia', termos: ['commodit', 'petroleo', 'oil', 'minerio', 'iron ore', 'opep', 'opec', 'brent', 'soja', 'ouro', 'gold', 'materias-primas', 'materias primas'] },
    { id: 'lucros', nome: 'lucros e margens', grupo: 'principios', termos: ['lucro', 'lucros', 'earnings', 'profit', 'margem', 'margin', 'receita', 'revenue', 'rentabilidade', 'roe', 'retorno sobre', 'resultado operacional', 'balanco'] },
    { id: 'dividendos', nome: 'dividendos e proventos', grupo: 'principios', termos: ['dividend', 'provento', 'juros sobre capital', 'yield', 'payout', 'renda passiva'] },
    { id: 'oportunidade', nome: 'oportunidade e visão contrária', grupo: 'crises', termos: ['oportunidade', 'opportunit', 'barganha', 'bargain', 'pechincha', 'contrarian', 'contrari', 'comprar barato', 'buy low', 'quando todos estao vendendo', 'liquidacao', 'desconto'] },
    { id: 'longo_prazo', nome: 'horizonte de longo prazo', grupo: 'principios', termos: ['longo prazo', 'long term', 'long-term', 'paciencia', 'juros compostos', 'compound', 'buy and hold', 'manter por anos'] },
    { id: 'politica', nome: 'política e intervenção', grupo: 'economia', termos: ['eleic', 'election', 'governo', 'government', 'intervenc', 'intervention', 'regulac', 'regulation', 'populis', 'impeachment', 'estatal', 'estatais', 'state-owned', 'nacionaliz'] },
    { id: 'geopolitica', nome: 'geopolítica e guerra', grupo: 'crises', termos: ['guerra', 'war', 'conflito', 'conflict', 'sanc', 'sanction', 'invasao', 'invasion', 'geopolit', 'terroris', 'embargo'] },
    { id: 'governanca', nome: 'governança e fraude', grupo: 'principios', termos: ['governanca', 'governance', 'fraude', 'fraud', 'contabil', 'accounting', 'auditoria', 'audit', 'conflito de interesse', 'administracao da empresa', 'gestores', 'management', 'transparencia', 'corrupc', 'corruption'] },
    { id: 'bancos', nome: 'sistema bancário', grupo: 'liquidez', termos: ['banco', 'bancos', 'bank', 'banking', 'deposit', 'sistema financeiro', 'financial system', 'instituicoes financeiras', 'basileia', 'basel', 'reservas bancarias'] },
    { id: 'tamanho_choque', nome: 'choques e eventos extremos', grupo: 'crises', termos: ['cisne negro', 'black swan', 'choque', 'shock', 'evento extremo', 'cauda', 'tail risk', 'imprevis', 'catastrof', 'desastre'] },
  ]);
  const POR_ID = Object.freeze(Object.fromEntries(CONCEITOS.map((c) => [c.id, c])));

  /* Grafo de relações: cada ligação tem o motivo, para a explicação do trecho. Simétrico na busca. */
  const RELACOES = Object.freeze([
    ['juros', 'alavancagem', 'juros altos pesam mais em quem deve muito'],
    ['juros', 'custo_capital', 'juros sobem o custo de capital das empresas'],
    ['juros', 'valuation', 'juros maiores aumentam a taxa de desconto e reduzem o valor presente'],
    ['juros', 'credito', 'aperto monetário encarece e restringe o crédito'],
    ['juros', 'inflacao', 'o banco central mexe nos juros para conter a inflação'],
    ['juros', 'ciclo_economico', 'o ciclo monetário acompanha o ciclo econômico'],
    ['juros', 'cambio', 'diferença de juros entre países mexe no câmbio'],
    ['juros', 'liquidez', 'juros altos drenam a liquidez do mercado'],
    ['inflacao', 'lucros', 'inflação aperta margens de quem não repassa preços'],
    ['inflacao', 'valuation', 'inflação alta corrói o valor real dos fluxos futuros'],
    ['alavancagem', 'credito', 'dívida alta depende de crédito disponível'],
    ['alavancagem', 'risco', 'alavancagem amplia perdas e ganhos'],
    ['alavancagem', 'crise', 'empresas e bancos alavancados quebram primeiro nas crises'],
    ['alavancagem', 'liquidez', 'dívida curta exige caixa para rolar'],
    ['custo_capital', 'valuation', 'o custo de capital é a taxa usada para descontar o valor'],
    ['crise', 'liquidez', 'nas crises o dinheiro some e a liquidez seca'],
    ['crise', 'psicologia', 'crises são movidas por medo e efeito manada'],
    ['crise', 'oportunidade', 'crises costumam criar preços abaixo do valor'],
    ['crise', 'bancos', 'crises financeiras passam pelo sistema bancário'],
    ['crise', 'volatilidade', 'crises vêm com volatilidade extrema'],
    ['crise', 'tamanho_choque', 'crises nascem de choques inesperados'],
    ['bolha', 'psicologia', 'bolhas são euforia coletiva'],
    ['bolha', 'valuation', 'na bolha o preço se descola do valor'],
    ['bolha', 'crise', 'bolhas costumam terminar em crise'],
    ['psicologia', 'volatilidade', 'emoções exageram os movimentos de preço'],
    ['psicologia', 'oportunidade', 'o pessimismo alheio abre oportunidades'],
    ['psicologia', 'longo_prazo', 'disciplina e paciência protegem do impulso'],
    ['risco', 'volatilidade', 'volatilidade é uma medida de risco'],
    ['risco', 'longo_prazo', 'gestão de risco mantém o investidor no jogo'],
    ['valuation', 'oportunidade', 'comprar abaixo do valor é a margem de segurança'],
    ['valuation', 'lucros', 'o valor depende dos lucros futuros'],
    ['lucros', 'dividendos', 'dividendos saem dos lucros'],
    ['cambio', 'commodities', 'commodities são cotadas em dólar'],
    ['cambio', 'fiscal', 'risco fiscal pressiona a moeda'],
    ['fiscal', 'juros', 'dívida pública alta pressiona os juros longos'],
    ['fiscal', 'credito', 'risco soberano mexe no crédito do país'],
    ['politica', 'fiscal', 'decisões de governo mudam as contas públicas'],
    ['politica', 'governanca', 'interferência política afeta a gestão das estatais'],
    ['geopolitica', 'commodities', 'guerras mexem na oferta de commodities'],
    ['geopolitica', 'tamanho_choque', 'guerras são choques externos'],
    ['governanca', 'crise', 'fraudes revelam riscos escondidos e derrubam a confiança'],
    ['bancos', 'liquidez', 'bancos dependem de depósitos e liquidez'],
    ['bancos', 'credito', 'bancos são o canal do crédito'],
    ['ciclo_economico', 'lucros', 'recessões derrubam lucros'],
    ['ciclo_economico', 'ciclo_mercado', 'o mercado costuma antecipar o ciclo econômico'],
    ['ciclo_mercado', 'psicologia', 'tendências se alimentam do humor dos investidores'],
  ]);
  const VIZ = (() => {
    const m = new Map(CONCEITOS.map((c) => [c.id, []]));
    for (const [a, b, porque] of RELACOES) { m.get(a).push({ id: b, porque }); m.get(b).push({ id: a, porque }); }
    return m;
  })();

  /* Um regex só para todos os termos (mais longos primeiro), começando em limite de palavra. */
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  const TERMO_PARA = new Map();
  for (const c of CONCEITOS) for (const t of c.termos) if (!TERMO_PARA.has(t)) TERMO_PARA.set(t, c.id);
  const RE_SRC = '(?:^|[^a-z0-9])(' + [...TERMO_PARA.keys()].sort((a, b) => b.length - a.length).map(esc).join('|') + ')';

  /* Conta os conceitos de um texto: {id: ocorrências}. */
  function conceitosDoTexto(texto) {
    const n = norm(texto), out = {};
    if (!n) return out;
    const re = new RegExp(RE_SRC, 'g');
    let m;
    while ((m = re.exec(n))) { const id = TERMO_PARA.get(m[1]); if (id) out[id] = (out[id] || 0) + 1; re.lastIndex = m.index + m[0].length; }
    return out;
  }

  /* Pergunta → conceitos diretos (peso 1) + relacionados (peso 0,5), com o motivo da relação. */
  function expandir(diretos) {
    const pesos = {}, motivos = {};
    for (const id of diretos) { pesos[id] = 1; motivos[id] = null; }
    for (const id of diretos) for (const v of VIZ.get(id) || []) {
      if (pesos[v.id] >= 0.5) continue;
      pesos[v.id] = 0.5; motivos[v.id] = { de: id, porque: v.porque };
    }
    return { pesos, motivos };
  }
  function conceitosDaPergunta(pergunta) {
    const diretos = Object.keys(conceitosDoTexto(pergunta));
    return { diretos, ...expandir(diretos) };
  }

  /* Conceitos de um acontecimento do catálogo (título, resumo, temas, setores e causa). */
  function conceitosDoEvento(ev) {
    if (!ev) return [];
    const extra = { juros: ['juros'], crise: ['crise'], guerra: ['guerra'], eleicao: ['eleição'], fato: ['governança'], noticia: [] }[ev.tipo] || [];
    const c = conceitosDoTexto([ev.titulo, ev.resumo, ...(ev.temas || []), ...(ev.setores || []), ev.classificacao?.causa || '', ...extra].join(' . '));
    return Object.keys(c).sort((a, b) => c[b] - c[a]);
  }

  /* ---------- Índice de uma obra ---------- */
  const palavras = (t) => (norm(t).match(/[a-z0-9]{3,}/g) || []);
  const PARADAS = new Set(['para', 'como', 'uma', 'com', 'das', 'dos', 'por', 'que', 'qual', 'quais', 'mais', 'menos', 'onde', 'entre', 'esse', 'essa', 'esta', 'sobre', 'aqui', 'meu', 'meus', 'seus', 'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'nao', 'sao', 'foi', 'ser', 'tem', 'quando', 'isso', 'isto', 'mercado', 'empresas', 'empresa', 'sofreram', 'sofrem', 'ajuda', 'explica', 'livro', 'livros', 'trecho']);

  /* Páginas: offsets de início de cada página no texto normalizado (gravados na importação do PDF).
   * Capítulo: títulos "Capítulo X", "Chapter X" ou "Parte X" achados no próprio texto (marcados como detectados).
   * Sem dado, fica "não disponível": nunca inventamos página. */
  const RE_CAP = /(?:^|\n)[ \t]*((?:cap[ií]tulo|chapter|parte|part)[ \t]+(?:[0-9]{1,3}|[ivxlc]{1,7}|um|dois|tres|três|quatro|cinco|seis|sete|oito|nove|dez|one|two|three|four|five|six|seven|eight|nine|ten)\b[^\n]{0,70})/gi;
  function capitulos(textoNorm) {
    const out = []; let m;
    const re = new RegExp(RE_CAP.source, 'gi');
    while ((m = re.exec(textoNorm))) out.push({ at: m.index, titulo: m[1].replace(/\s+/g, ' ').trim().slice(0, 80) });
    return out;
  }
  function paginaEm(paginas, at) {
    if (!Array.isArray(paginas) || !paginas.length || at < 0) return null;
    let lo = 0, hi = paginas.length - 1, r = 0;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (paginas[mid] <= at) { r = mid; lo = mid + 1; } else hi = mid - 1; }
    return r + 1;
  }
  const normalWs = (t) => String(t || '').replace(/\r/g, '').replace(/[^\S\n]+/g, ' ');

  /* v1452 — Recupera o número da página de um PDF importado antes da v1450, sem reimportar a obra.
   * O usuário escolhe de novo o mesmo PDF; o app extrai o texto no aparelho e só grava as páginas se o texto
   * conferir com o que já está salvo. Se não conferir, devolve ok:false e nenhuma página é inventada.
   * textoSalvo = obra.texto; partes = texto de cada página do PDF escolhido, na ordem. */
  function recuperarPaginas(textoSalvo, partes) {
    const full = normalWs(textoSalvo);
    const ps = Array.isArray(partes) ? partes.map((p) => normalWs(p)) : [];
    if (!full || !ps.length) return { ok: false, motivo: 'Sem texto para conferir.' };
    const ini = []; let pos = 0;
    for (const p of ps) { ini.push(pos); pos += p.length + 2; }
    if (normalWs(ps.join('\n\n')) === full) return { ok: true, modo: 'exato', paginas: ini, total: ps.length };
    /* Texto quase igual (outra versão do leitor de PDF): ancora o começo de cada página no texto salvo, em ordem. */
    const out = []; let cursor = 0, comTexto = 0, achadas = 0;
    for (const p of ps) {
      const t = p.trim();
      if (t.length < 24) { out.push(cursor); continue; }
      comTexto++;
      const sonda = t.slice(0, 60);
      const at = full.indexOf(sonda, cursor);
      if (at < 0) return { ok: false, motivo: 'O PDF escolhido não confere com o texto salvo desta obra (página ' + (out.length + 1) + ').', total: ps.length };
      achadas++; out.push(at); cursor = at + 1;
    }
    if (!comTexto) return { ok: false, motivo: 'O PDF não tem texto legível (pode ser digitalizado como imagem).', total: ps.length };
    return { ok: true, modo: 'ancora', paginas: out, total: ps.length, conferidas: achadas };
  }

  /* obra = {id, titulo, autor, texto?, paginas?, trechosLocais?}; partes = [{texto, indice}] (os mesmos trechos da busca antiga). */
  function indexarObra(obra, partes) {
    const full = obra?.texto ? normalWs(obra.texto) : '';
    const caps = full ? capitulos(full) : [];
    const docs = []; let cursor = 0;
    const df = new Map();
    for (const p of partes || []) {
      const texto = String(p.texto || '');
      if (texto.length < 50) continue;
      let at = -1;
      if (full) {
        const sonda = texto.length > 260 ? texto.slice(170, 230) : texto.slice(0, 60);
        at = full.indexOf(sonda, Math.max(0, cursor - 2000));
        if (at < 0) at = full.indexOf(sonda);
        if (at >= 0) { cursor = at; if (texto.length > 260) at = Math.max(0, at - 170); }
      }
      const cap = at >= 0 ? caps.filter((c) => c.at <= at).pop() : null;
      const ws = palavras(texto).filter((x) => !PARADAS.has(x));
      const tf = new Map(); for (const x of ws) tf.set(x, (tf.get(x) || 0) + 1);
      for (const x of tf.keys()) df.set(x, (df.get(x) || 0) + 1);
      docs.push({ indice: p.indice, texto, len: ws.length || 1, tf, conceitos: conceitosDoTexto(texto),
        pagina: at >= 0 ? paginaEm(obra.paginas, at) : null, capitulo: cap ? cap.titulo : null });
    }
    const media = docs.reduce((a, d) => a + d.len, 0) / Math.max(1, docs.length);
    return { obra_id: obra?.id, titulo: obra?.titulo || 'Livro', autor: obra?.autor || '', docs, df, n: docs.length, media, temPaginas: Array.isArray(obra?.paginas) && obra.paginas.length > 0 };
  }

  /* Trecho curto em volta do primeiro termo encontrado (o leitor vê a frase certa, não o começo do bloco). */
  function recorte(texto, alvos, max = 420) {
    const n = norm(texto);
    let at = -1;
    for (const a of alvos) { const i = n.indexOf(a); if (i >= 0 && (at < 0 || i < at)) at = i; }
    const ini = at < 0 ? 0 : Math.max(0, at - 140);
    const s = texto.replace(/\s+/g, ' ').slice(ini, ini + max).trim();
    return (ini > 0 ? '…' : '') + s + (ini + max < texto.length ? '…' : '');
  }

  /* Busca híbrida em vários índices. Devolve trechos com obra, autor, capítulo, página, conceitos e o motivo. */
  function buscar(indices, pergunta, { limite = 6, porObra = 2, minimo = 0.12, conceitosExtra = [] } = {}) {
    const qws = [...new Set(palavras(pergunta).filter((x) => !PARADAS.has(x)))].slice(0, 24);
    const qc = conceitosDaPergunta(pergunta);
    for (const id of conceitosExtra) if (POR_ID[id] && !(qc.pesos[id] >= 1)) { qc.pesos[id] = Math.max(qc.pesos[id] || 0, 0.8); qc.motivos[id] = qc.motivos[id] || { de: null, porque: 'tema do acontecimento' }; }
    const totalPeso = Object.values(qc.pesos).reduce((a, b) => a + b, 0);
    if (!qws.length && !totalPeso) return [];
    const res = [];
    for (const ix of indices || []) {
      const N = Math.max(1, ix.n);
      for (const d of ix.docs) {
        /* Léxico (BM25 simplificado, k1=1,2 b=0,75), normalizado pelo máximo possível da pergunta. */
        let lex = 0, maxLex = 0; const comuns = [];
        for (const w of qws) {
          const idf = Math.log(1 + (N - (ix.df.get(w) || 0) + 0.5) / ((ix.df.get(w) || 0) + 0.5));
          maxLex += idf * 2.2 / (1 + 1.2);
          let f = d.tf.get(w) || 0;
          if (!f) for (const [k, v] of d.tf) if (k.length > 4 && w.length > 4 && (k.startsWith(w.slice(0, 5)))) { f = v; break; }
          if (f) { lex += idf * (f * 2.2) / (f + 1.2 * (0.25 + 0.75 * d.len / ix.media)); comuns.push(w); }
        }
        const sLex = maxLex ? Math.min(1, lex / maxLex) : 0;
        /* Conceitual: quanto do "peso" da pergunta o trecho cobre (2 ocorrências = cobertura cheia). */
        let con = 0; const hits = [];
        for (const [id, p] of Object.entries(qc.pesos)) { const k = d.conceitos[id]; if (k) { con += p * Math.min(1, k / 2); hits.push(id); } }
        const sCon = totalPeso ? Math.min(1, con / Math.min(totalPeso, 2.5)) : 0;
        const score = 0.45 * sLex + 0.55 * sCon;
        if (score < minimo || (!comuns.length && !hits.some((id) => qc.pesos[id] >= 0.8) && hits.length < 2)) continue;
        res.push({ ix, d, score, sLex, sCon, comuns, hits });
      }
    }
    res.sort((a, b) => b.score - a.score);
    const out = [], cont = new Map();
    for (const r of res) {
      const k = r.ix.obra_id || r.ix.titulo;
      if ((cont.get(k) || 0) >= porObra) continue;
      cont.set(k, (cont.get(k) || 0) + 1);
      const diretos = r.hits.filter((id) => qc.pesos[id] >= 1), rel = r.hits.filter((id) => qc.pesos[id] < 1);
      const porque = [];
      if (diretos.length) porque.push('Trata de ' + diretos.map((id) => POR_ID[id].nome).join(', ') + ', o tema da pergunta.');
      for (const id of rel.slice(0, 2)) { const mv = qc.motivos[id]; porque.push(`Fala de ${POR_ID[id].nome}${mv?.de ? `, ligado a ${POR_ID[mv.de].nome}: ${mv.porque}` : mv?.porque ? ` (${mv.porque})` : ''}.`); }
      if (r.comuns.length) porque.push('Palavras em comum: ' + r.comuns.slice(0, 4).join(', ') + '.');
      const alvos = [...r.comuns, ...r.hits.flatMap((id) => POR_ID[id].termos)].map(norm);
      out.push({
        obra: r.ix.titulo, obra_id: r.ix.obra_id, autor: r.ix.autor || null,
        capitulo: r.d.capitulo, pagina: r.d.pagina,
        referencia: [r.ix.titulo, r.ix.autor || null, r.d.capitulo ? r.d.capitulo + ' (detectado no texto)' : null, r.d.pagina ? 'p. ' + r.d.pagina : 'página não disponível'].filter(Boolean).join(' · '),
        trecho: recorte(r.d.texto, alvos), indice: r.d.indice,
        conceitos: r.hits.map((id) => POR_ID[id].nome), conceitosIds: r.hits,
        semPalavraIgual: !r.comuns.length,
        relevancia: Math.round(r.score * 100), lexical: Math.round(r.sLex * 100), conceitual: Math.round(r.sCon * 100),
        porque: porque.join(' '), camada: 'principio_teorico',
        aviso: 'Princípio teórico do livro. O livro não previu nenhum acontecimento; a ligação é uma interpretação do app.',
      });
      if (out.length >= limite) break;
    }
    return out;
  }

  const CAMADAS = Object.freeze({
    principio_teorico: 'Princípio teórico (livro)',
    evidencia_historica: 'Evidência histórica (fato datado e preço medido)',
    aplicacao_atual: 'Aplicação ao cenário de hoje',
    interpretacao: 'Interpretação do app',
  });

  return Object.freeze({ VERSAO, GRUPOS, CONCEITOS, RELACOES, CAMADAS, conceitosDoTexto, conceitosDaPergunta, expandir, conceitosDoEvento, indexarObra, buscar, paginaEm, capitulos, recuperarPaginas, recorte, nome: (id) => POR_ID[id]?.nome || id });
});
;
/* === src/intelligence/historico-motor.js === */
/* v1447 — Motor da memória histórica (funções puras, sem rede e sem armazenamento).
 * Responde, com números calculados pelo app e não por IA:
 *  Isso já aconteceu antes? Quando? Quais ativos? Como o mercado reagiu? O que se pensava antes?
 *  Qual foi o resultado? Algum livro explica? O cenário de hoje é parecido ou há diferenças importantes?
 * Regras (CLAUDE.md §9): sem olhar o futuro (cenário da época usa só pregões anteriores à data),
 * amostra sempre exibida, frequência histórica nunca vira promessa.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioHistoricoMotor = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  const VERSAO = 1452;
  const JANELAS = Object.freeze([1, 5, 30]);
  const AMOSTRA_MIN = 5;
  const fin = (x) => typeof x === 'number' && Number.isFinite(x);
  const r2 = (x) => (fin(x) ? Math.round(x * 100) / 100 : null);
  const pct = (a, b) => (fin(a) && fin(b) && b !== 0 ? (a / b - 1) * 100 : null);
  const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const diaUTC = (ms) => new Date(ms).toISOString().slice(0, 10);

  /* Candles do /v1/candles: [ts(s), o, h, l, c, v] → [{t, d, o, h, l, c}] em ordem, sem buracos de NaN. */
  function normCandles(rows) {
    const out = [];
    for (const x of Array.isArray(rows) ? rows : []) {
      const a = Array.isArray(x) ? x : [x?.t, x?.o, x?.h, x?.l, x?.c];
      let t = +a[0]; const o = +a[1], h = +a[2], l = +a[3], c = +a[4];
      if (!fin(t) || ![o, h, l, c].every(fin) || c <= 0) continue;
      if (t < 1e12) t *= 1000;
      out.push({ t, d: diaUTC(t), o, h, l, c });
    }
    out.sort((a, b) => a.t - b.t);
    const uniq = [];
    for (const b of out) if (!uniq.length || uniq[uniq.length - 1].d !== b.d) uniq.push(b); else uniq[uniq.length - 1] = b;
    return uniq;
  }

  /* Reação de um ativo: preço antes = fechamento do pregão anterior à data; dia da data = pregão 1.
   * Devolve variação no fechamento de 1, 5 e 30 pregões, pior e melhor ponto em 30 pregões e se voltou ao preço de antes. */
  function reacao(candles, data, { janelas = JANELAS } = {}) {
    const C = normCandles(candles);
    const i0 = C.findIndex((b) => b.d >= data);
    if (i0 < 1) return null;
    const antes = C[i0 - 1], max = Math.max(...janelas);
    if ((Date.parse(C[i0].d) - Date.parse(data)) / 864e5 > 5) return null; /* buraco nos dados: não é o pregão do evento */
    const out = { data, antes: { d: antes.d, c: r2(antes.c) }, pregao1: C[i0].d, janelas: {}, completo: C.length >= i0 + max };
    for (const n of janelas) { const b = C[i0 + n - 1]; out.janelas[n] = b ? { d: b.d, c: r2(b.c), pct: r2(pct(b.c, antes.c)) } : null; }
    const jan = C.slice(i0, i0 + max);
    out.pior = r2(pct(Math.min(...jan.map((b) => b.l)), antes.c));
    out.melhor = r2(pct(Math.max(...jan.map((b) => b.h)), antes.c));
    const k = jan.findIndex((b, j) => j > 0 && (C[i0].c < antes.c ? b.c >= antes.c : false));
    out.voltouEm = C[i0].c >= antes.c ? 0 : k > 0 ? k + 1 : null;
    out.pregoes = jan.length;
    return out;
  }

  const mm = (arr, n, fim) => { if (fim + 1 < n) return null; let s = 0; for (let i = fim - n + 1; i <= fim; i++) s += arr[i]; return s / n; };

  /* Cenário de mercado na véspera da data, só com pregões ANTERIORES a ela. */
  function cenario(ibovRows, dolarRows, data, selic = null) {
    const I = normCandles(ibovRows).filter((b) => b.d < data), D = normCandles(dolarRows).filter((b) => b.d < data);
    const out = { data, base: I.length ? I[I.length - 1].d : null, selic: selic && fin(selic.valor) ? { valor: selic.valor, direcao: selic.direcao || null } : null };
    if (I.length >= 60) {
      const c = I.map((b) => b.c), f = c.length - 1;
      const m200 = mm(c, Math.min(200, c.length), f), m200a = c.length > 220 ? mm(c, 200, f - 20) : null;
      out.distMM200 = r2(pct(c[f], m200));
      out.inclinacao = r2(pct(m200, m200a));
      const topo = Math.max(...c.slice(-230));
      out.drawdown = r2(pct(c[f], topo));
      const rets = []; for (let i = Math.max(1, f - 19); i <= f; i++) rets.push(Math.log(c[i] / c[i - 1]));
      const med = rets.reduce((a, b) => a + b, 0) / rets.length;
      out.vol20 = r2(Math.sqrt(rets.reduce((a, b) => a + (b - med) ** 2, 0) / Math.max(1, rets.length - 1)) * Math.sqrt(252) * 100);
      out.tendencia = out.distMM200 > 2 && (out.inclinacao ?? 0) >= 0 ? 'alta' : out.distMM200 < -2 && (out.inclinacao ?? 0) <= 0 ? 'baixa' : 'lateral';
      out.amostraMM = Math.min(200, c.length);
    }
    if (D.length >= 22) out.dolar30 = r2(pct(D[D.length - 1].c, D[D.length - 22].c));
    return out;
  }

  const faixa = {
    dd: (x) => (!fin(x) ? null : x > -5 ? 'perto do topo' : x > -15 ? 'correção' : 'queda forte'),
    vol: (x) => (!fin(x) ? null : x < 20 ? 'calma' : x < 35 ? 'agitada' : 'muito agitada'),
    dol: (x) => (!fin(x) ? null : x > 2 ? 'dólar subindo' : x < -2 ? 'dólar caindo' : 'dólar estável'),
    selic: (x) => (!fin(x) ? null : x < 7 ? 'juros baixos' : x <= 11 ? 'juros médios' : 'juros altos'),
  };
  const ORD = { vol: ['calma', 'agitada', 'muito agitada'], dd: ['perto do topo', 'correção', 'queda forte'] };

  /* Compara o cenário de hoje com o da época. Diferença importante = muda a leitura (direção dos juros, tendência oposta, volatilidade em outro patamar). */
  function comparar(hoje, passado) {
    if (!hoje || !passado) return null;
    const sem = [], dif = [], imp = [];
    let pontos = 0, total = 0;
    const item = (nome, a, b, peso, importante) => {
      if (a == null || b == null) return;
      total += peso;
      if (a === b) { pontos += peso; sem.push(`${nome}: ${a} nos dois momentos`); }
      else { const t = `${nome}: hoje ${a}, na época ${b}`; (importante ? imp : dif).push(t); }
    };
    item('Tendência do Ibovespa', hoje.tendencia, passado.tendencia, 2, hoje.tendencia && passado.tendencia && hoje.tendencia !== 'lateral' && passado.tendencia !== 'lateral');
    item('Distância do topo', faixa.dd(hoje.drawdown), faixa.dd(passado.drawdown), 1, false);
    const va = faixa.vol(hoje.vol20), vb = faixa.vol(passado.vol20);
    item('Volatilidade', va, vb, 1, va && vb && Math.abs(ORD.vol.indexOf(va) - ORD.vol.indexOf(vb)) >= 2);
    item('Câmbio (30 dias)', faixa.dol(hoje.dolar30), faixa.dol(passado.dolar30), 1, false);
    item('Nível da Selic', faixa.selic(hoje.selic?.valor), faixa.selic(passado.selic?.valor), 1, false);
    item('Direção dos juros', hoje.selic?.direcao === 'alta' ? 'subindo' : hoje.selic?.direcao === 'corte' ? 'caindo' : null,
      passado.selic?.direcao === 'alta' ? 'subindo' : passado.selic?.direcao === 'corte' ? 'caindo' : null, 2, true);
    if (!total) return { semelhancas: [], diferencas: [], importantes: [], score: null, leitura: 'Sem dados suficientes para comparar os dois momentos.' };
    const score = Math.round((pontos / total) * 100);
    const leitura = imp.length ? 'Há diferenças importantes: o mesmo tipo de acontecimento pode ter outro efeito hoje.' : score >= 70 ? 'O cenário de hoje é parecido com o da época.' : score >= 40 ? 'Parecido em parte.' : 'O cenário de hoje é bem diferente do da época.';
    return { semelhancas: sem, diferencas: dif, importantes: imp, score, leitura };
  }

  /* Lê a pergunta livre: tipo do acontecimento, tickers citados e palavras para buscar. */
  const REGRAS_TIPO = [
    ['juros', /\b(juros?|selic|copom|fomc|fed|banco central|taxa basica|aperto monetario|corte de juros|alta de juros)\b/],
    ['guerra', /\b(guerra|conflito|ataque|missil|invasao|geopolitic|ira|israel|ucrania|russia|oriente medio)\b/],
    ['eleicao', /\b(eleicao|eleicoes|eleitoral|impeachment|presidente eleito|segundo turno|referendo)\b/],
    ['fato', /\b(fraude|rombo|contabil|barragem|desastre|acidente|recuperacao judicial|troca (do|de) (ceo|presidente)|fato relevante|interferencia)\b/],
    ['crise', /\b(crise|crash|panico|quebra|falencia|colapso|circuit breaker|derrocada|contagio|corrida bancaria|recessao)\b/],
    ['noticia', /\b(tarifa|payroll|inflacao|cpi|ipca|emprego|petroleo|opep|rebaixamento|grau de investimento)\b/],
  ];
  function interpretarPergunta(texto) {
    const t = String(texto || ''), n = norm(t);
    const tipos = REGRAS_TIPO.filter(([, re]) => re.test(n)).map(([k]) => k);
    const tickers = [...new Set((t.toUpperCase().match(/\b[A-Z]{4}\d{1,2}\b/g) || []).concat(/\bIBOV(ESPA)?\b/i.test(t) ? ['IBOV'] : [], /\bD[OÓ]LAR\b/i.test(t) ? ['USDBRL'] : [], /\bBITCOIN|BTC\b/i.test(t) ? ['BTC'] : []))];
    const ano = (t.match(/\b(19[89]\d|20[0-3]\d)\b/) || [])[1] || null;
    const palavras = [...new Set((n.match(/[a-z0-9]{4,}/g) || []).filter((w) => !['isso', 'isto', 'esse', 'essa', 'aconteceu', 'antes', 'quando', 'como', 'mercado', 'reagiu', 'qual', 'quais', 'ativos', 'hoje', 'parecido', 'existe', 'algum', 'livro', 'sobre', 'depois', 'resultado', 'pensavam'].includes(w)))];
    return { tipos, tipo: tipos[0] || null, tickers, ano, palavras };
  }

  /* Memória associativa: acontecimentos do catálogo mais ligados ao ativo, ao tipo e às palavras da pergunta. */
  function buscarParecidos(catalogo, { tk = null, tipo = null, tipos = null, texto = '', setor = null, palavras = null, excluirId = null, limite = 6 } = {}) {
    const lista = Array.isArray(catalogo?.eventos) ? catalogo.eventos : Array.isArray(catalogo) ? catalogo : [];
    const ws = palavras || interpretarPergunta(texto).palavras;
    const tset = new Set([tipo, ...(tipos || [])].filter(Boolean));
    const T = String(tk || '').toUpperCase();
    const achados = [];
    for (const e of lista) {
      if (!e || e.id === excluirId) continue;
      let s = 0; const porque = [];
      if (tset.size && tset.has(e.tipo)) { s += 3; porque.push('mesmo tipo de acontecimento'); }
      if (T && (e.ativos || []).includes(T)) { s += 3; porque.push(T + ' estava entre os mais expostos'); }
      if (setor && (e.setores || []).some((x) => norm(x) === norm(setor))) { s += 2; porque.push('mesmo setor'); }
      const alvo = norm([e.titulo, e.resumo, ...(e.temas || [])].join(' '));
      const hit = ws.filter((w) => alvo.includes(w)).slice(0, 4);
      if (hit.length) { s += hit.length; porque.push('fala de ' + hit.join(', ')); }
      if (s > 0) achados.push({ ev: e, score: s, porque });
    }
    achados.sort((a, b) => b.score - a.score || String(b.ev.d).localeCompare(String(a.ev.d)));
    return achados.slice(0, limite);
  }

  const mediana = (v) => { const a = v.filter(fin).sort((x, y) => x - y); if (!a.length) return null; const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };

  /* Estatística de um ativo em vários acontecimentos parecidos (amostra sempre junto). */
  function estatistica(reacoes, janela = 5) {
    const v = reacoes.map((r) => r?.janelas?.[janela]?.pct).filter(fin);
    if (!v.length) return { n: 0, janela };
    const pos = v.filter((x) => x > 0).length;
    return { n: v.length, janela, media: r2(v.reduce((a, b) => a + b, 0) / v.length), mediana: r2(mediana(v)), positivos: pos, pctPositivos: Math.round((pos / v.length) * 100), pior: r2(Math.min(...v)), melhor: r2(Math.max(...v)), amostraPequena: v.length < AMOSTRA_MIN };
  }

  /* Resultado de uma opinião registrada antes: a previsão está no livro de registros do cérebro central. */
  function opiniaoComResultado(op, registros) {
    const res = (registros || []).find((x) => x.tipo === 'resultado' && x.ref === op.ref);
    return { ...op, resultado: res ? { status: res.status, em: res.em ? new Date(res.em).toISOString().slice(0, 10) : null, valor: res.valor || null } : null };
  }

  /* Junta tudo nas oito respostas. Cada resposta diz de onde veio e o que falta. */
  function responder({ pergunta = '', alvo = null, parecidos = [], reacoes = {}, cenarios = {}, hoje = null, opinioes = {}, livros = [], contexto = null, macro = null, agora = Date.now() } = {}) {
    const macroHoje = macro ? macroNaData(macro, new Date(agora + 864e5).toISOString().slice(0, 10)) : null;
    if (!contexto) { const q = interpretarPergunta(pergunta); contexto = { causa: CAUSA_POR_TIPO[q.tipo] || null, tk: alvo }; }
    const lac = [];
    const evs = parecidos.map((p) => p.ev);
    const linhas = evs.map((e) => {
      const rs = reacoes[e.id] || {}, cmp = comparar(hoje, cenarios[e.id]);
      const porque = parecidos.find((p) => p.ev === e)?.porque || [];
      const completa = compararCenarios(hoje, cenarios[e.id], { evento: e, contexto, reacaoAlvo: rs[alvo || (e.ativos || [])[0] || 'IBOV'] || rs.IBOV || null, macro: macro ? { hoje: macroHoje, epoca: macroNaData(macro, e.d) } : null });
      return { id: e.id, data: e.d, titulo: e.titulo, tipo: e.tipo, porque, ativos: e.ativos || [], setores: e.setores || [], fontes: e.fontes || [], antesConsenso: e.antes || null, reacoes: rs, cenario: cenarios[e.id] || null, comparacao: cmp, opinioes: opinioes[e.id] || [],
        selic: e.selic || null, classificacao: classificar(e), resumo: e.resumo || '', comparacaoCompleta: completa,
        evidencias: { aFavor: [...porque.map((x) => x[0].toUpperCase() + x.slice(1)), ...(completa?.semelhancas || [])], contra: [...(completa?.importantes || []), ...(completa?.diferencas || [])], limitacoes: completa?.limitacoes || [] },
        resultadoDepois: resultadoDepois(rs, alvo || (e.ativos || [])[0] || 'IBOV') };
    });
    if (!linhas.length) lac.push('Nenhum acontecimento parecido no catálogo. Tente outras palavras ou o nome do ativo.');
    const tkAlvo = alvo || (linhas[0]?.ativos || [])[0] || 'IBOV';
    const doAlvo = linhas.map((l) => l.reacoes[tkAlvo]).filter(Boolean);
    const est = { 1: estatistica(doAlvo, 1), 5: estatistica(doAlvo, 5), 30: estatistica(doAlvo, 30) };
    // v1491: memória de 1, 5 e 30 pregões na camada única de estudos (com amostra e data do cálculo).
    try { const E = typeof globalThis !== 'undefined' ? globalThis.DiarioEstudos : null; if (E && doAlvo.length) E.publicar([1, 5, 30].map((j) => E.deMemoria(est[j], { ativo: tkAlvo, janela: j + (j === 1 ? ' pregão' : ' pregões'), fonte: 'Catálogo de acontecimentos do app · preços Yahoo Finance', extra: { eventos: linhas.slice(0, 8).map((l) => l.id) } })).filter(Boolean)); } catch {}
    if (linhas.length && !doAlvo.length) lac.push(`Sem preços de ${tkAlvo} nessas datas (o ativo pode não ter histórico gratuito).`);
    if (est[5].n && est[5].amostraPequena) lac.push(`Só ${est[5].n} caso${est[5].n > 1 ? 's' : ''} com preço: é frequência do passado, não probabilidade.`);
    const comOp = linhas.filter((l) => l.opinioes.length || l.antesConsenso);
    if (linhas.length && !comOp.length) lac.push('Não há opinião registrada antes desses acontecimentos (o arquivo de opiniões começa quando o Conselho e a Áurea passam a registrar).');
    if (!livros.length) lac.push('Nenhum trecho da sua biblioteca ligado a esse tema neste aparelho.');
    if (!hoje) lac.push('Cenário de hoje indisponível agora (sem conexão com os preços).');
    const melhor = linhas[0]?.comparacao || null;
    const out = {
      versao: VERSAO, pergunta, alvo: tkAlvo,
      jaAconteceu: linhas.length ? `Sim: ${linhas.length} acontecimento${linhas.length > 1 ? 's' : ''} parecido${linhas.length > 1 ? 's' : ''} no catálogo.` : 'Não encontrei nada parecido no catálogo.',
      quando: linhas.map((l) => ({ data: l.data, titulo: l.titulo })),
      ativos: [...new Set(linhas.flatMap((l) => l.ativos))].slice(0, 10),
      reacao: { alvo: tkAlvo, estatistica: est },
      antes: linhas.map((l) => ({ data: l.data, titulo: l.titulo, consenso: l.antesConsenso, opinioes: l.opinioes })).filter((x) => x.consenso || x.opinioes.length),
      livros,
      cenario: { hoje, maisParecido: melhor ? { id: linhas[0].id, titulo: linhas[0].titulo, ...melhor } : null },
      linhas, lacunas: lac,
      nota: 'Números calculados pelo app com candles diários públicos. Frequência do passado não garante o futuro.',
    };
    /* v1450: respostas por pergunta, caso mais parecido pela comparação completa e divergências. */
    out.maisParecido = maisParecido(linhas);
    out.foco = foco(pergunta);
    out.respostas = respostasFoco(out);
    out.divergencias = divergencias(out);
    out.camadas = CAMADAS_TXT;
    return out;
  }


  /* ======================= v1450: comparação completa, foco das perguntas e qualidade ======================= */
  const CAUSA_POR_TIPO = Object.freeze({ juros: 'monetaria', guerra: 'geopolitica', eleicao: 'politica', fato: 'empresa', crise: 'financeira', noticia: 'macro' });
  const CAUSA_NOME = Object.freeze({ monetaria: 'política monetária', geopolitica: 'geopolítica', politica: 'política', empresa: 'problema de empresa', financeira: 'crise financeira', macro: 'dado macroeconômico', fiscal: 'risco fiscal', commodities: 'choque de commodities', desastre: 'desastre', mercado: 'funcionamento do mercado' });
  const CAMADAS_TXT = Object.freeze({
    principio_teorico: 'Princípio teórico: o que o livro ensina, sem prever nada.',
    evidencia_historica: 'Evidência histórica: fato datado com fonte e preço medido pelo app.',
    aplicacao_atual: 'Aplicação ao cenário de hoje: comparação dimensão por dimensão, com limitações.',
    interpretacao: 'Interpretação do app: leitura que junta as camadas; pode estar errada.',
  });
  function classificar(e) {
    const causa = e?.classificacao?.causa || CAUSA_POR_TIPO[e?.tipo] || 'macro';
    return { causa, causaNome: CAUSA_NOME[causa] || causa, tipo: e?.tipo || null, alcance: e?.classificacao?.alcance || null, canal: e?.classificacao?.canal || null };
  }
  /* O que veio depois para o ativo, medido pelo app (não é previsão). */
  function resultadoDepois(rs, tk) {
    const r = rs?.[tk] || rs?.IBOV;
    if (!r) return null;
    const t = r === rs?.[tk] ? tk : 'IBOV', j30 = r.janelas?.[30], j5 = r.janelas?.[5];
    const partes = [];
    if (j5 && fin(j5.pct)) partes.push(`${t} ${j5.pct > 0 ? '+' : ''}${String(j5.pct).replace('.', ',')}% em 5 pregões`);
    if (j30 && fin(j30.pct)) partes.push(`${j30.pct > 0 ? '+' : ''}${String(j30.pct).replace('.', ',')}% em 30`);
    if (fin(r.pior)) partes.push(`pior ponto ${String(r.pior).replace('.', ',')}%`);
    partes.push(r.voltouEm === 0 ? 'não ficou abaixo do preço de antes no fechamento do 1º pregão' : r.voltouEm ? `voltou ao preço de antes em ${r.voltouEm} pregões` : r.completo ? 'não voltou ao preço de antes em 30 pregões' : 'janela de 30 pregões ainda incompleta');
    return { tk: t, texto: partes.join('; ') + '.', completo: !!r.completo };
  }
  /* v1452 — Macro da época x macro de hoje (dados-publicos/macro-historica.json: BCB, Tesouro, FRED, Yahoo).
   * Sem olhar o futuro: mercado usa o fechamento do mês anterior à data; IPCA, dívida e crédito usam dois meses antes,
   * porque saem com atraso. Se o mês exato faltar, aceita até 3 meses antes; depois disso fica sem dado. */
  const ymMenos = (ym, n) => { let [a, m] = ym.split('-').map(Number); m -= n; while (m < 1) { m += 12; a--; } return `${a}-${String(m).padStart(2, '0')}`; };
  function valorAte(serie, ym) {
    if (!Array.isArray(serie) || !serie.length) return null;
    const lim = ymMenos(ym, 3);
    for (let i = serie.length - 1; i >= 0; i--) { const [m, v] = serie[i]; if (m <= ym) return m >= lim && fin(v) ? { valor: v, mes: m } : null; }
    return null;
  }
  /* v1509: fase do ciclo econômico (dados-publicos/ciclo-economico.json) conhecida na data, com 2 meses de atraso. */
  const CICLO = () => (typeof globalThis !== 'undefined' ? globalThis : {}).DiarioCicloEconomico;
  function cicloNaData(ciclo, d, mk) {
    if (!ciclo || !d) return null;
    const f = CICLO()?.faseNaData?.(ciclo, mk, d);
    return f ? { valor: f.fase, nome: f.nome, mes: f.mes } : null;
  }
  function macroNaData(dados, d) {
    if (!d || (!dados?.series && !dados?.ciclo)) return null;
    const S = dados.series || {};
    const ym = String(d).slice(0, 7), mkt = ymMenos(ym, 1), lento = ymMenos(ym, 2);
    const cred = valorAte(S.credPJ, lento), cred12 = cred ? valorAte(S.credPJ, ymMenos(cred.mes, 12)) : null;
    const pc = valorAte(S.preCurto, mkt), pl = valorAte(S.preLongo, mkt);
    return {
      ipca12: valorAte(S.ipca12, lento), cpiEua: valorAte(S.cpiEua, lento), divBruta: valorAte(S.divBruta, lento),
      credPJ: cred, credPJ12m: cred && cred12 && cred12.mes === ymMenos(cred.mes, 12) ? { valor: r2(cred.valor - cred12.valor), mes: cred.mes } : null,
      preCurto: pc, preLongo: pl, inclinacao: pc && pl && pc.mes === pl.mes ? { valor: r2(pl.valor - pc.valor), mes: pc.mes } : null,
      nfci: valorAte(S.nfci, mkt), vix: valorAte(S.vix, mkt), ibovUsd: valorAte(S.ibovUsdMedia5a, mkt),
      cicloBrasil: cicloNaData(dados.ciclo, d, 'brasil'), cicloEua: cicloNaData(dados.ciclo, d, 'eua'),
    };
  }
  const pctBR = (x, casas = 1) => (fin(x) ? x.toFixed(casas).replace('.', ',') : '—');
  /* [chave, nome, faixa(valor), texto(valor), ordem das faixas] */
  const MACRO_DIMS = Object.freeze([
    ['ipca12', 'Inflação no Brasil (IPCA 12 meses)', (x) => (x < 4 ? 'baixa' : x <= 6.5 ? 'moderada' : 'alta'), (x) => pctBR(x) + '%', ['baixa', 'moderada', 'alta']],
    ['cpiEua', 'Inflação nos EUA (CPI 12 meses)', (x) => (x < 2.5 ? 'controlada' : x <= 4 ? 'acima da meta' : 'alta'), (x) => pctBR(x) + '%', ['controlada', 'acima da meta', 'alta']],
    ['inclinacao', 'Curva de juros prefixada (5 anos menos 1 ano)', (x) => (x < -0.25 ? 'invertida' : x <= 1 ? 'plana' : 'inclinada'), (x) => (x > 0 ? '+' : '') + pctBR(x, 2) + ' p.p.', ['invertida', 'plana', 'inclinada']],
    ['divBruta', 'Dívida pública bruta (% do PIB)', (x) => (x < 60 ? 'abaixo de 60%' : x <= 75 ? '60% a 75%' : 'acima de 75%'), (x) => pctBR(x) + '%', ['abaixo de 60%', '60% a 75%', 'acima de 75%']],
    ['credPJ12m', 'Endividamento das empresas (crédito bancário, % do PIB, em 12 meses)', (x) => (x > 1 ? 'subindo' : x < -1 ? 'caindo' : 'estável'), (x) => (x > 0 ? '+' : '') + pctBR(x) + ' p.p.', ['caindo', 'estável', 'subindo']],
    ['nfci', 'Liquidez global (condições financeiras, NFCI)', (x) => (x > 0 ? 'apertada' : x >= -0.4 ? 'normal' : 'folgada'), (x) => pctBR(x, 2), ['folgada', 'normal', 'apertada']],
    ['vix', 'Medo no mercado global (VIX)', (x) => (x < 15 ? 'baixo' : x <= 25 ? 'normal' : 'alto'), (x) => pctBR(x), ['baixo', 'normal', 'alto']],
    ['ibovUsd', 'Preço do Ibovespa em dólar contra a média de 5 anos (não é P/L)', (x) => (x < -15 ? 'abaixo da média' : x <= 15 ? 'perto da média' : 'acima da média'), (x) => (x > 0 ? '+' : '') + pctBR(x) + '%', ['abaixo da média', 'perto da média', 'acima da média']],
  ]);
  const NOTA_MACRO = 'Macro: fechamento do mês anterior ao acontecimento; IPCA, dívida e crédito de dois meses antes, porque saem com atraso. Fontes: Banco Central, Tesouro Nacional, FRED e Yahoo Finance.';
  const CICLO_DIMS = Object.freeze([['cicloBrasil', 'Fase do ciclo econômico no Brasil'], ['cicloEua', 'Fase do ciclo econômico nos EUA']]);
  const NOTA_CICLO = 'Ciclo econômico: fase de dois meses antes do acontecimento, porque emprego, indústria e varejo saem com atraso. Fontes: FRED e Banco Central.';
  const NOTA_VALUATION = 'Valuation: o P/L histórico do índice não tem fonte pública gratuita; o app compara o preço do Ibovespa em dólar contra a média de 5 anos, que não é P/L.';
  const LIMITACOES_FIXAS = Object.freeze([
    ['Inflação, curva de juros, dívida, liquidez e valuation', 'a série macro histórica do app não carregou agora (sem conexão)'],
  ]);
  /* Comparação completa: causa, condições macro, juros, câmbio, tendência, volatilidade, exposição do setor,
   * intensidade e duração. O que não tem dado vira LIMITAÇÃO explícita e não entra na nota. */
  function compararCenarios(hoje, passado, { evento = null, contexto = null, reacaoAlvo = null, macro = null } = {}) {
    const base = comparar(hoje, passado) || { semelhancas: [], diferencas: [], importantes: [] };
    const sem = [...base.semelhancas], dif = [...base.diferencas], imp = [...base.importantes], lim = [];
    const dims = [];
    let pontos = 0, total = 0;
    const conta = (nome, a, b, peso) => { if (a == null || b == null) { dims.push({ nome, status: 'sem_dado' }); return; } total += peso; if (a === b) pontos += peso; dims.push({ nome, hoje: a, epoca: b, status: a === b ? 'igual' : 'diferente' }); };
    if (hoje && passado) {
      conta('Tendência do Ibovespa', hoje.tendencia, passado.tendencia, 2);
      conta('Humor do mercado (distância do topo)', faixa.dd(hoje.drawdown), faixa.dd(passado.drawdown), 1);
      conta('Volatilidade', faixa.vol(hoje.vol20), faixa.vol(passado.vol20), 1);
      conta('Câmbio (30 dias)', faixa.dol(hoje.dolar30), faixa.dol(passado.dolar30), 1);
      conta('Nível da Selic', faixa.selic(hoje.selic?.valor), faixa.selic(passado.selic?.valor), 1);
      const dj = (x) => (x?.direcao === 'alta' ? 'subindo' : x?.direcao === 'corte' ? 'caindo' : null);
      conta('Direção dos juros', dj(hoje.selic), dj(passado.selic), 2);
    } else lim.push(!hoje ? 'Cenário de hoje sem preços agora: tendência, volatilidade, câmbio e juros não foram comparados.' : 'Sem preços da época para medir o cenário anterior ao acontecimento.');
    /* Causa: o que provocou o acontecimento parecido x o que a pergunta descreve. */
    const ce = classificar(evento).causa, cq = contexto?.causa || null;
    if (evento && cq) {
      total += 2;
      if (ce === cq) { pontos += 2; sem.push(`Causa: ${CAUSA_NOME[ce] || ce} nos dois casos`); dims.push({ nome: 'Causa', hoje: CAUSA_NOME[cq] || cq, epoca: CAUSA_NOME[ce] || ce, status: 'igual' }); }
      else { imp.push(`Causa: hoje ${CAUSA_NOME[cq] || cq}, na época ${CAUSA_NOME[ce] || ce}`); dims.push({ nome: 'Causa', hoje: CAUSA_NOME[cq] || cq, epoca: CAUSA_NOME[ce] || ce, status: 'diferente' }); }
    } else dims.push({ nome: 'Causa', status: 'sem_dado' });
    /* Exposição: o ativo ou o setor perguntado estava entre os mais expostos? */
    const T = String(contexto?.tk || '').toUpperCase();
    if (evento && T && T !== 'IBOV') {
      total += 1;
      if ((evento.ativos || []).includes(T)) { pontos += 1; sem.push(`${T} estava entre os mais expostos`); dims.push({ nome: 'Exposição do ativo', status: 'igual', hoje: T, epoca: T }); }
      else if (contexto?.setor && (evento.setores || []).some((x) => norm(x) === norm(contexto.setor))) { pontos += 1; sem.push(`Mesmo setor exposto (${contexto.setor})`); dims.push({ nome: 'Exposição do setor', status: 'igual' }); }
      else { dif.push(`${T} não estava entre os mais expostos na época`); dims.push({ nome: 'Exposição do ativo', status: 'diferente' }); }
    }
    if (macro && (macro.hoje || macro.epoca)) {
      let algum = 0;
      for (const [k, nome, fx, txt, ordem] of MACRO_DIMS) {
        const a = macro.hoje?.[k], b = macro.epoca?.[k];
        if (!a || !b) {
          dims.push({ nome, status: 'sem_dado' });
          const ini = { divBruta: ['2007-02', 'a série do Banco Central começa em dezembro de 2006'], credPJ12m: ['2008-05', 'a série de crédito às empresas começa em 2007 e a variação pede 12 meses'], inclinacao: ['2002-03', 'as taxas do Tesouro Direto começam em 2002'] }[k];
          const antes = !b && ini && evento?.d && String(evento.d).slice(0, 7) < ini[0];
          lim.push(`${nome}: sem dado ${!b ? 'da época' + (antes ? ` (${ini[1]})` : '') : 'de hoje'}.`);
          continue;
        }
        algum++;
        const fa = fx(a.valor), fb = fx(b.valor), igual = fa === fb;
        total += 1; if (igual) pontos += 1;
        dims.push({ nome, hoje: `${fa} (${txt(a.valor)})`, epoca: `${fb} (${txt(b.valor)})`, status: igual ? 'igual' : 'diferente', macro: k });
        if (igual) sem.push(`${nome}: ${fa} nos dois casos`);
        else if (Math.abs(ordem.indexOf(fa) - ordem.indexOf(fb)) >= 2) imp.push(`${nome}: hoje ${fa}, na época ${fb}`);
        else dif.push(`${nome}: hoje ${fa}, na época ${fb}`);
      }
      if (algum) lim.push(NOTA_MACRO);
      lim.push(NOTA_VALUATION);
      /* v1509: fase do ciclo econômico (Brasil e EUA). Fases vizinhas contam como diferença; opostas, como diferença importante. */
      for (const [k, nome] of CICLO_DIMS) {
        const a = macro.hoje?.[k], b = macro.epoca?.[k];
        if (!a || !b) { dims.push({ nome, status: 'sem_dado' }); lim.push(`${nome}: sem dado ${!b ? 'da época (antes do início da série ou faltou dado)' : 'de hoje'}.`); continue; }
        const igual = a.valor === b.valor; total += 1; if (igual) pontos += 1;
        dims.push({ nome, hoje: a.nome, epoca: b.nome, status: igual ? 'igual' : 'diferente', macro: k });
        if (igual) sem.push(`${nome}: ${a.nome} nos dois casos`);
        else if ((CICLO()?.distancia?.(a.valor, b.valor) ?? 1) >= 2) imp.push(`${nome}: hoje ${a.nome}, na época ${b.nome}`);
        else dif.push(`${nome}: hoje ${a.nome}, na época ${b.nome}`);
      }
      if (macro.hoje?.cicloBrasil || macro.hoje?.cicloEua) lim.push(NOTA_CICLO);
    } else for (const [nome, porque] of LIMITACOES_FIXAS) { lim.push(`${nome}: ${porque}.`); dims.push({ nome, status: 'sem_dado' }); }
    /* Intensidade e duração do choque da época (medidas). O choque de hoje ainda não tem reação fechada. */
    let intensidade = null;
    if (reacaoAlvo && fin(reacaoAlvo.pior)) {
      const forte = reacaoAlvo.pior <= -15 ? 'forte' : reacaoAlvo.pior <= -5 ? 'moderada' : 'leve';
      intensidade = { pior: reacaoAlvo.pior, voltouEm: reacaoAlvo.voltouEm ?? null, completo: !!reacaoAlvo.completo, texto: `Na época a queda máxima foi ${forte} (${String(reacaoAlvo.pior).replace('.', ',')}% em até 30 pregões) e ${reacaoAlvo.voltouEm === 0 ? 'o 1º pregão fechou acima do preço de antes' : reacaoAlvo.voltouEm ? `voltou ao preço de antes em ${reacaoAlvo.voltouEm} pregões` : 'não voltou ao preço de antes em 30 pregões'}.` };
      lim.push('Intensidade e duração: só a da época é medida; a de hoje depende do que ainda vai acontecer.');
    }
    const comparadas = dims.filter((d) => d.status !== 'sem_dado').length;
    const score = total ? Math.round((pontos / total) * 100) : null;
    let grau = comparadas < 3 || score == null ? 'insuficiente' : score >= 70 ? 'alta' : score >= 45 ? 'media' : 'baixa';
    if (grau === 'alta' && imp.length) grau = 'media';
    const GRAU = { alta: 'alta', media: 'média', baixa: 'baixa', insuficiente: 'insuficiente' };
    const conclusao = grau === 'insuficiente'
      ? `Comparabilidade insuficiente: só ${comparadas} dimens${comparadas === 1 ? 'ão' : 'ões'} com dado dos dois lados.`
      : `Comparabilidade histórica ${GRAU[grau]}: ${comparadas} dimensões comparadas, ${dims.filter((d) => d.status === 'igual').length} iguais${imp.length ? `, ${imp.length} diferença${imp.length > 1 ? 's' : ''} que muda${imp.length > 1 ? 'm' : ''} a leitura` : ''}. Mede o quanto os cenários se parecem, não a chance de o resultado se repetir.`;
    return { semelhancas: sem, diferencas: dif, importantes: imp, limitacoes: lim, dimensoes: dims, comparadas, score, grau, grauTexto: GRAU[grau], conclusao, intensidade, leitura: base.leitura || null };
  }
  const ORD_GRAU = { alta: 3, media: 2, baixa: 1, insuficiente: 0 };
  function maisParecido(linhas) {
    let melhor = null;
    for (const [i, l] of (linhas || []).entries()) {
      const c = l.comparacaoCompleta; if (!c) continue;
      const k = [ORD_GRAU[c.grau] || 0, c.score ?? -1, -i];
      if (!melhor || k[0] > melhor.k[0] || (k[0] === melhor.k[0] && (k[1] > melhor.k[1] || (k[1] === melhor.k[1] && k[2] > melhor.k[2])))) melhor = { k, l };
    }
    if (!melhor) return null;
    const { l } = melhor;
    return { id: l.id, titulo: l.titulo, data: l.data, grau: l.comparacaoCompleta.grau, grauTexto: l.comparacaoCompleta.grauTexto, score: l.comparacaoCompleta.score, conclusao: l.comparacaoCompleta.conclusao, aFavor: l.evidencias.aFavor.slice(0, 5), contra: l.evidencias.contra.slice(0, 5) };
  }

  /* As dez perguntas da investigação conversacional. */
  const FOCOS = Object.freeze([
    ['ja_aconteceu', /\b(ja aconteceu|aconteceu antes|ja houve|ja teve|precedente|outra vez|de novo)\b/, 'Isso já aconteceu antes?'],
    ['mais_parecido', /\b(mais parecid\w*|mais semelhant\w*|casos? parecidos?|parecid\w* com hoje)\b/, 'Qual o caso mais parecido?'],
    ['empresas', /\b(quais (empresas|acoes|ativos)|empresas? (que )?(mais )?(sofre|sofreu|sofreram|cai|caiu|cairam|perde)|mais afetad|mais sofre)/, 'Quais empresas sofreram mais?'],
    ['ibov', /\b(ibovespa|ibov|a bolsa) (reag|fez|caiu|subiu|se comport)|como (o ibovespa|a bolsa|o ibov)/, 'Como o Ibovespa reagiu?'],
    ['juros_dolar', /\b(o que aconteceu com|como (ficaram|ficou|reagiram|reagiu)|e (os )?)\s*(os )?(juros|dolar|cambio)|\bjuros e (o )?dolar\b|\bdolar e (os )?juros\b/, 'O que aconteceu com juros e dólar?'],
    ['especialistas', /\b(especialistas?|analistas?|conselho|consenso|o que (se )?pensava|pensavam|opinioes? (de )?antes)\b/, 'O que os especialistas pensavam antes?'],
    ['confirmadas', /\b(previs\w*|apostas?) .*(confirm|acert|deram certo|erraram|erros?)|(confirm|acert)\w* .*previs/, 'Quais previsões se confirmaram?'],
    ['previsoes', /\b(quais previs|previsoes (foram )?feitas|o que foi previsto|previsoes registradas)\b/, 'Quais previsões foram feitas?'],
    ['livro', /\b(livros?|autor|leitura|teoria|principio|biblioteca|o que ensina)\b/, 'Qual livro ajuda a entender?'],
    ['diferente', /\b(diferente|diferenca|diferencas|o que mudou|mudou de la|e igual)\b/, 'O que é diferente hoje?'],
  ]);
  function foco(pergunta) {
    const n = norm(pergunta);
    const achados = FOCOS.filter(([, re]) => re.test(n)).map(([k]) => k);
    if (achados.includes('confirmadas')) return [...new Set(['confirmadas', ...achados.filter((k) => k !== 'previsoes')])];
    return achados.length ? achados : ['ja_aconteceu'];
  }
  function empresasMaisAfetadas(linhas, janela = 5) {
    const por = new Map();
    for (const l of linhas || []) for (const [tk, r] of Object.entries(l.reacoes || {})) {
      if (tk === 'IBOV' || tk === 'USDBRL' || !fin(r?.janelas?.[janela]?.pct)) continue;
      if (!por.has(tk)) por.set(tk, []);
      por.get(tk).push({ ...r, evento: l.titulo, eventoId: l.id, data: l.data });
    }
    return [...por.entries()].map(([tk, rs]) => { const e = estatistica(rs, janela); return { tk, ...e, casos: rs.map((x) => ({ data: x.data, titulo: x.evento, pct: x.janelas[janela].pct })) }; })
      .sort((a, b) => (a.mediana ?? 0) - (b.mediana ?? 0)).slice(0, 8);
  }
  function jurosDolar(linhas) {
    const dol = (linhas || []).map((l) => l.reacoes?.USDBRL).filter(Boolean);
    return {
      dolar: { 1: estatistica(dol, 1), 5: estatistica(dol, 5), 30: estatistica(dol, 30) },
      juros: (linhas || []).map((l) => ({ data: l.data, titulo: l.titulo, selic: l.selic?.valor ?? null, direcao: l.selic?.direcao || null, completo: l.selic?.completo !== false })).filter((x) => fin(x.selic)),
      lacuna: 'Curva de juros futuros (DI) da época não está no app; aparece só a Selic vigente e a direção da última decisão.',
    };
  }
  function previsoesResumo(linhas) {
    const todas = (linhas || []).flatMap((l) => (l.opinioes || []).map((o) => ({ ...o, evento: l.titulo, eventoData: l.data })));
    const prev = todas.filter((o) => o.tipo === 'previsao');
    const cont = { acerto: 0, erro: 0, neutro: 0, inconclusivo: 0, sem_resultado: 0 };
    for (const o of prev) cont[o.resultado?.status || 'sem_resultado'] = (cont[o.resultado?.status || 'sem_resultado'] || 0) + 1;
    return { total: prev.length, contagem: cont, confirmadas: prev.filter((o) => o.resultado?.status === 'acerto'), lista: prev.slice(0, 12) };
  }
  function divergencias(resp) {
    const out = [];
    const v = (resp.linhas || []).map((l) => ({ l, p: l.reacoes?.[resp.alvo]?.janelas?.[5]?.pct })).filter((x) => fin(x.p));
    const sobe = v.filter((x) => x.p > 0), cai = v.filter((x) => x.p < 0);
    if (sobe.length && cai.length) out.push({ tema: `Reação de ${resp.alvo}`, leituras: [`Subiu em ${sobe.length} caso${sobe.length > 1 ? 's' : ''} (${sobe.slice(0, 3).map((x) => x.l.data.slice(0, 4)).join(', ')})`, `Caiu em ${cai.length} caso${cai.length > 1 ? 's' : ''} (${cai.slice(0, 3).map((x) => x.l.data.slice(0, 4)).join(', ')})`], nota: 'Os casos não apontam para um lado só; a resposta depende do cenário de cada época.' });
    const ops = (resp.linhas || []).flatMap((l) => l.opinioes || []).filter((o) => o.direcao);
    const dirs = [...new Set(ops.map((o) => o.direcao))];
    if (dirs.length > 1) out.push({ tema: 'Opiniões registradas antes', leituras: dirs.map((d) => `${ops.filter((o) => o.direcao === d).length} apontavam ${d}`), nota: 'Houve opiniões em direções opostas antes dos acontecimentos.' });
    const graus = [...new Set((resp.linhas || []).map((l) => l.comparacaoCompleta?.grau).filter((g) => g && g !== 'insuficiente'))];
    if (graus.includes('alta') && graus.includes('baixa')) out.push({ tema: 'Comparação com hoje', leituras: ['Alguns casos têm cenário bem parecido com o de hoje', 'Outros têm cenário bem diferente'], nota: 'Pese mais os casos de comparabilidade alta.' });
    return out;
  }
  /* Uma resposta para cada uma das dez perguntas, sempre com a camada e o que falta. */
  function respostasFoco(resp) {
    const est = resp.reacao?.estatistica?.[5], L = resp.linhas || [];
    const ib = L.map((l) => l.reacoes?.IBOV).filter(Boolean), eib = { 1: estatistica(ib, 1), 5: estatistica(ib, 5), 30: estatistica(ib, 30) };
    const emp = empresasMaisAfetadas(L), jd = jurosDolar(L), pv = previsoesResumo(L);
    const n2 = (x) => String(x).replace('.', ',');
    const txtEst = (e, tk) => (e?.n ? `${tk}: mediana de ${n2(e.mediana)}% em ${e.janela} pregões, ${e.positivos} de ${e.n} subiram${e.amostraPequena ? ' (amostra pequena)' : ''}.` : `Sem preços de ${tk} nesses casos.`);
    return {
      ja_aconteceu: { titulo: 'Isso já aconteceu antes?', texto: resp.jaAconteceu, camada: 'evidencia_historica' },
      mais_parecido: { titulo: 'Qual o caso mais parecido?', texto: resp.maisParecido ? `${resp.maisParecido.titulo} (${resp.maisParecido.data}). ${resp.maisParecido.conclusao}` : 'Sem dados para comparar os cenários.', camada: 'aplicacao_atual' },
      empresas: { titulo: 'Quais empresas sofreram mais?', texto: emp.length ? emp.slice(0, 4).map((x) => `${x.tk} ${n2(x.mediana)}% (mediana em ${x.n} caso${x.n > 1 ? 's' : ''})`).join('; ') + '.' : 'Sem preços de empresas nesses casos (só índice e câmbio).', lista: emp, camada: 'evidencia_historica' },
      ibov: { titulo: 'Como o Ibovespa reagiu?', texto: [1, 5, 30].map((j) => txtEst(eib[j], 'IBOV')).filter((x, i, a) => a.indexOf(x) === i).join(' '), estatistica: eib, camada: 'evidencia_historica' },
      juros_dolar: { titulo: 'O que aconteceu com juros e dólar?', texto: `${txtEst(jd.dolar[5], 'Dólar')} ${jd.juros.length ? 'Selic na véspera: ' + jd.juros.slice(0, 4).map((x) => `${x.data.slice(0, 4)} ${n2(x.selic)}%${x.direcao ? ' (' + (x.direcao === 'alta' ? 'subindo' : 'caindo') + ')' : ''}`).join('; ') + '.' : ''}`.trim(), dados: jd, camada: 'evidencia_historica' },
      especialistas: { titulo: 'O que os especialistas pensavam antes?', texto: (resp.antes || []).length ? (resp.antes || []).slice(0, 3).map((a) => `${a.data}: ${a.consenso?.texto || a.opinioes.map((o) => o.titulo).slice(0, 2).join('; ')}`).join(' | ') : 'Nenhuma opinião registrada antes desses acontecimentos.', camada: 'evidencia_historica' },
      previsoes: { titulo: 'Quais previsões foram feitas?', texto: pv.total ? `${pv.total} ${pv.total > 1 ? 'previsões' : 'previsão'} registrada${pv.total > 1 ? 's' : ''} antes desses acontecimentos.` : 'Nenhuma previsão do livro de registros antes desses acontecimentos.', dados: pv, camada: 'evidencia_historica' },
      confirmadas: { titulo: 'Quais previsões se confirmaram?', texto: pv.total ? `${pv.contagem.acerto} acerto${pv.contagem.acerto === 1 ? '' : 's'}, ${pv.contagem.erro} erro${pv.contagem.erro === 1 ? '' : 's'}, ${pv.contagem.inconclusivo + pv.contagem.neutro} sem conclusão e ${pv.contagem.sem_resultado} ainda sem resultado.${pv.total < 10 ? ' Amostra pequena: não vale como taxa de acerto.' : ''}` : 'Sem previsões registradas antes desses acontecimentos para conferir.', dados: pv, camada: 'evidencia_historica' },
      livro: { titulo: 'Qual livro ajuda a entender?', texto: (resp.livros || []).length ? resp.livros.slice(0, 3).map((b) => `${b.obra}${b.autor ? ' (' + b.autor + ')' : ''}${b.pagina ? ', p. ' + b.pagina : ''}`).join('; ') + '.' : 'Nenhum trecho da sua biblioteca ligado a esse tema neste aparelho.', camada: 'principio_teorico' },
      diferente: { titulo: 'O que é diferente hoje?', texto: resp.maisParecido ? (resp.maisParecido.contra.length ? resp.maisParecido.contra.slice(0, 3).join('; ') + '.' : 'Nas dimensões medidas, nada muda a leitura.') + ' ' + (L.find((l) => l.id === resp.maisParecido.id)?.comparacaoCompleta?.limitacoes?.length ? 'Sem dado: inflação, dívida, liquidez e valuation da época.' : '') : 'Sem cenário de hoje para comparar.', camada: 'aplicacao_atual' },
      _ordem: resp.foco || ['ja_aconteceu'],
      _nota: est?.n ? 'Frequência do passado não é probabilidade do futuro.' : null,
    };
  }

  /* Ligações rastreáveis livro → conceito → acontecimento → ativo → análise da época → resultado. */
  function ligacoes(resp) {
    const out = [];
    for (const b of resp?.livros || []) for (const l of (resp.linhas || []).slice(0, 3)) {
      if (b.eventoId && b.eventoId !== l.id) continue;
      out.push({
        id: 'lg_' + String(l.id) + '_' + String(b.obra_id || b.obra).slice(0, 40) + '_' + (b.indice ?? ''),
        obra: b.obra, obra_id: b.obra_id || null, autor: b.autor || null, capitulo: b.capitulo || null, pagina: b.pagina || null, trecho: String(b.trecho || '').slice(0, 300),
        conceitos: b.conceitos || [], porque: b.porque || '',
        evento: { id: l.id, data: l.data, titulo: l.titulo, fontes: (l.fontes || []).slice(0, 2) },
        ativos: (l.ativos || []).slice(0, 5),
        analiseAntes: (l.opinioes || []).slice(0, 3).map((o) => ({ id: o.id, em: o.em, origem: o.origem, titulo: o.titulo })),
        resultado: l.resultadoDepois?.texto || null,
        camadas: { principio: 'livro', evidencia: 'acontecimento e preço', interpretacao: 'ligação feita pelo app' },
        aviso: 'O livro explica o princípio; não previu o acontecimento.',
      });
    }
    const fim = out.slice(0, 9);
    try { const RL = typeof globalThis !== 'undefined' ? globalThis.DiarioRelacoes : null; RL && fim.length && RL.deLigacoes(fim); } catch {}
    return fim;
  }

  /* Qualidade das análises: por especialista, tipo de acontecimento, classe de ativo, horizonte, tipo de previsão e confiança.
   * Usa TODAS as previsões (sem escolher as boas), só resultados conferidos com dado POSTERIOR ao registro,
   * e separa o que não dá para avaliar (sem horizonte ou sem critério). Taxa só com amostra mínima. */
  const AMOSTRA_QUALIDADE = 10;
  function classeAtivo(tk) {
    const t = String(tk || '').toUpperCase();
    if (!t) return 'sem ativo';
    if (/^(IBOV|SMLL|IFIX|SPX|NDX|DJI|IDIV)$/.test(t)) return 'índice';
    if (/^(USDBRL|EURBRL|DXY)$/.test(t)) return 'câmbio';
    if (/^(BTC|ETH|SOL|XRP|BNB)/.test(t)) return 'cripto';
    if (/^[A-Z]{4}11$/.test(t)) return 'fundo ou unit';
    if (/^[A-Z]{4}\d{1,2}$/.test(t)) return 'ação';
    return 'outro';
  }
  const horizonte = (d) => (!(+d > 0) ? 'sem horizonte' : d <= 5 ? 'até 5 dias' : d <= 30 ? 'até 30 dias' : d <= 180 ? 'até 6 meses' : 'mais de 6 meses');
  function qualidade(registros, { agora = Date.now(), eventoDe = null } = {}) {
    const L = Array.isArray(registros) ? registros : [];
    const prevs = L.filter((x) => x.tipo === 'previsao');
    const res = new Map();
    const invalidos = [];
    for (const r of L.filter((x) => x.tipo === 'resultado')) {
      const p = prevs.find((x) => x.id === r.ref);
      if (!p) continue;
      /* Sem olhar o futuro ao contrário: resultado precisa usar dado posterior ao registro da previsão. */
      /* v1491: dadoEm é gravado como texto ISO pela memória central; converte antes de comparar (antes a checagem nunca rodava). */
      const tDado = fin(r.dadoEm) ? r.dadoEm : typeof r.dadoEm === 'string' ? Date.parse(r.dadoEm) : NaN;
      if ((fin(tDado) && fin(p.em) && tDado < p.em) || (fin(r.em) && r.em < p.em)) { invalidos.push(r.ref); continue; }
      if (!res.has(r.ref)) res.set(r.ref, r);
    }
    const dims = { especialista: (p) => String(p.origem || 'sem origem').split(':')[0] === 'conselho' ? p.origem : String(p.origem || 'sem origem'), tipoEvento: (p) => p.tipoEvento || eventoDe?.(p) || 'sem acontecimento ligado', classe: (p) => classeAtivo(p.tk), horizonte: (p) => (p.categoria === 'cenario' && +p.horizonte > 0 ? p.horizonte + (+p.horizonte === 1 ? ' pregão' : ' pregões') : horizonte(p.horizonteDias)), /* v1492: cenários por pregões */ tipoPrevisao: (p) => p.categoria || 'sem tipo', confianca: (p) => p.confianca || 'não informada' };
    const grupos = Object.fromEntries(Object.keys(dims).map((k) => [k, new Map()]));
    const total = { acerto: 0, erro: 0, neutro: 0, inconclusivo: 0, em_aberto: 0, sem_dados: 0, nao_avaliavel: 0 };
    for (const p of prevs) {
      const r = res.get(p.id);
      let st;
      if (r) st = r.status;
      else if (!(+p.horizonteDias > 0) || (p.categoria === 'preco' && !p.referencia)) st = 'nao_avaliavel';
      else if (fin(p.fim) && p.fim > agora) st = 'em_aberto';
      else st = 'sem_dados';
      total[st] = (total[st] || 0) + 1;
      for (const [k, f] of Object.entries(dims)) {
        const chave = f(p), g = grupos[k];
        const x = g.get(chave) || { chave, acerto: 0, erro: 0, neutro: 0, inconclusivo: 0, em_aberto: 0, sem_dados: 0, nao_avaliavel: 0 };
        x[st] = (x[st] || 0) + 1; g.set(chave, x);
      }
    }
    const fecha = (x) => { const n = x.acerto + x.erro; return { ...x, decididas: n, taxa: n >= AMOSTRA_QUALIDADE ? Math.round((x.acerto / n) * 1000) / 10 : null, aviso: n < AMOSTRA_QUALIDADE ? `Amostra pequena: ${n} de ${AMOSTRA_QUALIDADE} previsões decididas` : null }; };
    return {
      versao: VERSAO, total: fecha(total), previsoes: prevs.length, invalidadas: invalidos.length,
      por: Object.fromEntries(Object.entries(grupos).map(([k, g]) => [k, [...g.values()].map(fecha).sort((a, b) => (b.decididas - a.decididas) || String(a.chave).localeCompare(String(b.chave)))])),
      regras: [
        'Todas as previsões entram, inclusive as que deram errado.',
        'A previsão original e a data de registro nunca mudam; o resultado é um registro novo.',
        'Só vale resultado conferido com dado posterior ao registro.',
        'Sem horizonte ou sem critério verificável: não avaliável (não conta como erro).',
        `Taxa de acerto só com ${AMOSTRA_QUALIDADE} ou mais previsões decididas.`,
        'Acerto mostra coincidência entre previsão e resultado, não prova que a análise causou o resultado.',
      ],
    };
  }

  /* Uma linha para o cérebro central: o mesmo resumo em qualquer aba. */
  function resumoCentral(resp) {
    const e = resp?.reacao?.estatistica?.[5];
    if (!resp || !e?.n) return null;
    return `${resp.alvo}: em ${e.n} acontecimento${e.n > 1 ? 's' : ''} parecido${e.n > 1 ? 's' : ''}, mediana de ${String(e.mediana).replace('.', ',')}% em 5 pregões (${e.positivos} de ${e.n} subiram).`;
  }

  return Object.freeze({ VERSAO, JANELAS, MACRO_DIMS, macroNaData, AMOSTRA_MIN, AMOSTRA_QUALIDADE, CAUSA_POR_TIPO, CAUSA_NOME, CAMADAS: CAMADAS_TXT, normCandles, reacao, cenario, comparar, compararCenarios, classificar, interpretarPergunta, buscarParecidos, estatistica, opiniaoComResultado, responder, resumoCentral, faixa, foco, respostasFoco, empresasMaisAfetadas, jurosDolar, previsoesResumo, divergencias, maisParecido, ligacoes, qualidade, classeAtivo });
});
;
/* === src/intelligence/historico-dados.js === */
/* v1447/v1450 — Dados da memória histórica. Sem Supabase.
 *  - Catálogo de acontecimentos: público, do worker (GET /v1/historico), guardado 7 dias no aparelho.
 *  - Preços: candles diários públicos (/v1/candles), medidos aqui e guardados no IndexedDB (reação fechada não muda mais).
 *  - Opiniões registradas antes (Conselho, Áurea, teses): arquivo só de acréscimo neste aparelho, com corrente de hashes.
 *  - Backup: exportar e importar um arquivo JSON (opiniões, investigações, livro de registros e conhecimento do cérebro central).
 * Sem timers contínuos nem polling: tudo roda quando a pessoa abre ou pergunta, com AbortController.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioHistoricoDados = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  const VERSAO = 1452;
  /* Catálogo mínimo aceito do cache: o da v1450 traz eventos novos, critérios e classificação. */
  const CATALOGO_MIN = 1452;
  const PUB = 'https://diario-trader.lucianosilva43567.workers.dev';
  const MACRO_URLS = ['https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/macro-historica.json', './dados-publicos/macro-historica.json'];
  const DB = 'diario-historico-v1447';
  const TTL = { catalogo: 7 * 864e5, aberto: 6 * 36e5, hoje: 6 * 36e5 };
  const LIM = { ativosPorEvento: 5, opinioes: 3000, investigacoes: 30, ligacoes: 300 };
  const M = () => root.DiarioHistoricoMotor;
  const CO = () => root.DiarioHistoricoConceitos;
  const KB = () => root.DiarioCentralConhecimento;
  const MEM = () => root.DiarioCentralMemoria;
  const A = () => root.DiarioCentralAtivos;
  const fin = (x) => typeof x === 'number' && Number.isFinite(x);
  const dia = (ms) => new Date(ms).toISOString().slice(0, 10);
  const somaDias = (d, n) => dia(Date.parse(d + 'T12:00:00Z') + n * 864e5);
  function dono() { try { return (typeof syncOwner === 'function' && syncOwner()) || (typeof SESS !== 'undefined' && SESS?.uid) || 'local'; } catch { return 'local'; } }
  function hash(s) { let h = 0x811c9dc5; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36); }

  /* ---------- IndexedDB (cai para memória quando não existe, ex.: testes) ---------- */
  const mem = { kv: new Map(), opinioes: new Map() };
  let dbp = null;
  function abrir() {
    if (!root.indexedDB) return Promise.resolve(null);
    if (!dbp) dbp = new Promise((ok) => {
      try {
        const r = root.indexedDB.open(DB, 1);
        r.onupgradeneeded = () => { const b = r.result; if (!b.objectStoreNames.contains('kv')) b.createObjectStore('kv', { keyPath: 'k' }); if (!b.objectStoreNames.contains('opinioes')) b.createObjectStore('opinioes', { keyPath: 'id' }); };
        r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); r.onblocked = () => ok(null);
      } catch { ok(null); }
    });
    return dbp;
  }
  async function op(store, modo, fn) {
    const b = await abrir();
    if (!b) return fn(null, mem[store]);
    return new Promise((ok, no) => { try { const tr = b.transaction(store, modo), r = fn(tr.objectStore(store)); if (r && 'onsuccess' in r) { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); } else { tr.oncomplete = () => ok(r); tr.onerror = () => no(tr.error); } } catch (e) { no(e); } });
  }
  const pref = (k) => dono() + '|' + k;
  async function kvGet(k) { try { return await op('kv', 'readonly', (s, m) => (s ? s.get(pref(k)) : m.get(pref(k)))) || null; } catch { return null; } }
  async function kvSet(k, v) { const rec = { k: pref(k), v, em: Date.now() }; try { await op('kv', 'readwrite', (s, m) => (s ? s.put(rec) : m.set(rec.k, rec))); } catch {} return rec; }
  /* Preços e catálogo são públicos: chave sem dono, para não baixar duas vezes no mesmo aparelho. */
  async function pubGet(k) { try { return await op('kv', 'readonly', (s, m) => (s ? s.get('pub|' + k) : m.get('pub|' + k))) || null; } catch { return null; } }
  async function pubSet(k, v) { const rec = { k: 'pub|' + k, v, em: Date.now() }; try { await op('kv', 'readwrite', (s, m) => (s ? s.put(rec) : m.set(rec.k, rec))); } catch {} return rec; }

  async function getJSON(url, signal) {
    const r = await root.fetch(url, { signal, headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }

  /* ---------- Catálogo ---------- */
  async function catalogo({ signal, forcar = false } = {}) {
    const c = await pubGet('catalogo');
    if (c && !forcar && Date.now() - c.em < TTL.catalogo && c.v?.versao >= CATALOGO_MIN) return c.v;
    try { const j = await getJSON(PUB + '/v1/historico', signal); if (Array.isArray(j?.eventos)) { await pubSet('catalogo', j); return j; } } catch (e) { if (signal?.aborted) throw e; }
    return c?.v || null;
  }

  /* v1452: macro histórica mensal (Pages, gerada pela Action com BCB, Tesouro, FRED e Yahoo). Baixa só quando uma
     investigação é aberta e guarda por 1 dia; sem conexão, a comparação macro vira limitação explícita. */
  async function macroHistorica({ signal } = {}) {
    const c = await pubGet('macroHist');
    if (c && Date.now() - c.em < 864e5 && c.v?.series) return c.v;
    for (const url of MACRO_URLS) {
      try { const j = await getJSON(url, signal); if (j?.series && typeof j.series === 'object') { await pubSet('macroHist', j); return j; } } catch (e) { if (signal?.aborted) throw e; }
    }
    return c?.v || null;
  }

  async function juntarMacro(macroP, cicloP) {
    const [m, c] = await Promise.all([macroP, cicloP]);
    if (!m && !c) return null;
    return c ? { ...(m || {}), ciclo: c } : m;
  }

  /* ---------- Preços ---------- */
  async function candles(ativo, de, ate, { signal } = {}) {
    const k = 'c:' + ativo + ':' + de + ':' + ate;
    const c = await pubGet(k);
    const fechado = Date.parse(ate) + 3 * 864e5 < Date.now();
    if (c && (c.v?.fechado || Date.now() - c.em < TTL.aberto)) return c.v.rows;
    try {
      const j = await getJSON(`${PUB}/v1/candles?ativo=${encodeURIComponent(ativo)}&de=${de}&ate=${ate}`, signal);
      const rows = Array.isArray(j?.candles) ? j.candles : [];
      if (rows.length) await pubSet(k, { rows, fechado, fonte: j.fonte || 'Yahoo Finance' });
      return rows;
    } catch (e) { if (signal?.aborted) throw e; return c?.v?.rows || []; }
  }
  /* Uma janela cobre o cenário da véspera (≈11 meses antes) e a reação (30 pregões depois). */
  const janelaEvento = (d) => ({ de: somaDias(d, -330), ate: somaDias(d, 50) });

  async function reacoes(ev, { signal, ativos = null } = {}) {
    const lista = (ativos || ev.ativos || ['IBOV']).slice(0, LIM.ativosPorEvento), out = {};
    const { de, ate } = janelaEvento(ev.d);
    await Promise.all(lista.map(async (tk) => {
      const k = 'r:' + ev.id + ':' + tk;
      const c = await pubGet(k);
      if (c?.v?.completo) { out[tk] = c.v; return; }
      const r = M().reacao(await candles(tk, de, ate, { signal }), ev.d);
      if (r) { out[tk] = r; if (r.completo) await pubSet(k, r); }
    }));
    return out;
  }

  /* Cenário na véspera da data (só pregões anteriores). Para hoje, guarda por 6 horas. */
  async function cenarioEm(d, selic, { signal } = {}) {
    const k = 'cen:' + d;
    const c = await pubGet(k);
    const fechado = Date.parse(d) + 2 * 864e5 < Date.now();
    if (c && (fechado || Date.now() - c.em < TTL.hoje)) return { ...c.v, selic: selic || c.v.selic };
    const de = somaDias(d, -330), ate = d;
    const [ib, dol] = await Promise.all([candles('IBOV', de, ate, { signal }), candles('USDBRL', de, ate, { signal })]);
    const cen = M().cenario(ib, dol, d, selic);
    if (fin(cen.distMM200)) await pubSet(k, cen);
    return cen;
  }
  /* Selic de hoje: o número oficial que o app já carrega (DiarioMacroFiscal); direção pela última decisão do catálogo. */
  function selicHoje(cat) {
    const ult = (cat?.eventos || []).filter((e) => e.copom).sort((a, b) => b.d.localeCompare(a.d))[0];
    let mf = null;
    try { mf = typeof root.DiarioMacroFiscal === 'function' ? root.DiarioMacroFiscal() : root.DiarioMacroFiscal; } catch {} // v1637: função ou objeto
    const v = Number(mf?.brasil?.selic_meta?.valor);
    return { valor: fin(v) && v > 0 ? v : ult?.selicDepois ?? null, direcao: ult?.direcaoDecisao || null, desde: ult?.d || null };
  }
  async function cenarioHoje(cat, { signal } = {}) { return cenarioEm(dia(Date.now() + 864e5), selicHoje(cat), { signal }); }

  /* ---------- Arquivo de opiniões (só acréscimo) ---------- */
  async function opTodas() { try { const all = await op('opinioes', 'readonly', (s, m) => (s ? s.getAll() : [...m.values()])); return (all || []).filter((x) => x.dono === dono()); } catch { return []; } }
  async function opPut(rec) { try { await op('opinioes', 'readwrite', (s, m) => (s ? s.put(rec) : m.set(rec.id, rec))); } catch {} }

  /* Copia para o arquivo o que o Conselho, a Áurea e as teses disseram, com a data em que disseram.
   * O que já está no arquivo nunca é reescrito: uma opinião nova vira um registro novo. */
  async function arquivarOpinioes() {
    const ja = await opTodas(), ids = new Set(ja.map((x) => x.id));
    let cab = (await kvGet('opCabeca'))?.v || '0', novos = 0;
    const add = async (r) => {
      const id = hash([r.fonte, r.empresa, r.chave, r.versao, r.em].join('|'));
      if (ids.has(id)) return;
      const rec = { id, dono: dono(), ...r, prev: cab };
      rec.h = hash(cab + JSON.stringify([rec.empresa, rec.tk, rec.origem, rec.titulo, rec.resumo, rec.direcao, rec.em]));
      cab = rec.h; ids.add(id); novos++;
      await opPut(rec);
    };
    const kb = KB();
    if (kb?.empresas && kb?.linha) {
      for (const emp of kb.empresas()) {
        for (const it of kb.linha(emp, { tipo: ['conselho', 'aurea', 'tese', 'cenario'], limite: 80 })) {
          const vers = [{ versao: it.versao, em: it.atualizadoEm, titulo: it.titulo, resumo: it.resumo }, ...(it.historico || [])];
          for (const v of vers) await add({ fonte: 'conhecimento', empresa: emp, tk: it.tk || A()?.tickersDe?.(emp)?.[0] || null, chave: it.chave, versao: v.versao, origem: it.modulo || it.tipo, tipo: it.tipo, titulo: v.titulo, resumo: v.resumo, natureza: it.natureza, em: v.em, link: it.link || null });
        }
      }
    }
    const regs = MEM()?.registros?.() || [];
    for (const p of regs) if (p.tipo === 'previsao') await add({ fonte: 'memoria', empresa: p.empresa, tk: p.tk, chave: p.id, ref: p.id, versao: 1, origem: p.origem, tipo: 'previsao', titulo: p.afirmacao || (p.direcao + ' em ' + p.horizonteDias + ' dias'), resumo: p.afirmacao || '', direcao: p.direcao, horizonteDias: p.horizonteDias, em: p.em ? new Date(p.em).toISOString() : null });
    if (novos) await kvSet('opCabeca', cab);
    return { novos, total: ids.size };
  }
  /* Confere a corrente do arquivo: uma edição manual quebra os hashes seguintes. */
  async function verificarOpinioes() {
    const L = (await opTodas()).sort((a, b) => String(a.em || '').localeCompare(String(b.em || '')));
    const porPrev = new Map(L.map((x) => [x.prev, x]));
    let ok = 0;
    for (const r of L) { const h = hash(r.prev + JSON.stringify([r.empresa, r.tk, r.origem, r.titulo, r.resumo, r.direcao, r.em])); if (h === r.h) ok++; }
    return { ok: ok === L.length, conferidos: ok, total: L.length, encadeados: porPrev.size };
  }
  /* Opiniões registradas ANTES de uma data para os ativos do acontecimento, com o resultado conferido depois. */
  async function opinioesAntes(ativos, d) {
    const set = new Set((ativos || []).map((t) => String(t).toUpperCase()));
    const regs = MEM()?.registros?.() || [];
    return (await opTodas())
      .filter((x) => x.em && x.em.slice(0, 10) < d && (set.has(String(x.tk || '').toUpperCase()) || (A()?.idDe && [...set].some((t) => A().idDe(t) === x.empresa))))
      .sort((a, b) => String(b.em).localeCompare(String(a.em)))
      .slice(0, 6)
      .map((x) => (x.ref ? M().opiniaoComResultado(x, regs) : x));
  }

  /* ---------- Livros da biblioteca (só trechos locais, sem IA) ----------
   * v1450: busca associativa no aparelho (conceitos + palavras), com autor, capítulo e página quando existem.
   * Se a biblioteca ainda não tiver a busca nova, cai na busca antiga por palavras. Nada sai do aparelho. */
  async function buscarLivros(consulta, { conceitos = [], limite = 4 } = {}) {
    const b = root.DiarioCerebroIA;
    if (!b?.api) return [];
    try {
      const r = await b.api({ acao: 'buscar_conceitos', consulta: String(consulta || '').slice(0, 600), conceitos, limite });
      /* Só vale a resposta da busca por conceitos (local:true); biblioteca antiga ou sem resultado cai na busca por palavras, também local. */
      if (r?.local === true && Array.isArray(r.trechos) && r.trechos.length) return r.trechos;
    } catch {}
    try {
      const r = await b.api({ acao: 'buscar', consulta: String(consulta || '').slice(0, 240) });
      const vistos = new Set();
      return (r?.trechos || []).filter((t) => !vistos.has(t.titulo_obra) && vistos.add(t.titulo_obra)).slice(0, 3)
        .map((t) => ({ obra: String(t.titulo_obra || 'Livro'), obra_id: t.obra_id || null, autor: null, capitulo: null, pagina: null, referencia: String(t.titulo_obra || 'Livro') + ' · página não disponível', trecho: String(t.conteudo_chunk || '').replace(/\s+/g, ' ').slice(0, 420), relevancia: Math.round((t.similarity || 0) * 100), conceitos: [], porque: 'Palavras em comum com a pergunta.', camada: 'principio_teorico' }));
    } catch { return []; }
  }
  async function livros(ev, pergunta = '') {
    const conceitos = CO()?.conceitosDoEvento?.(ev) || [];
    const consulta = [pergunta, ...(ev?.temas || []).slice(0, 5)].join(' ').slice(0, 600);
    const r = await buscarLivros(consulta, { conceitos: conceitos.slice(0, 4), limite: 4 });
    return r.map((t) => ({ ...t, eventoId: ev?.id || null }));
  }

  /* ---------- Investigação completa ---------- */
  async function investigar({ pergunta = '', tk = null, eventoId = null, signal } = {}) {
    const cat = await catalogo({ signal });
    if (!cat) return { erro: 'Sem conexão para baixar o catálogo de acontecimentos.' };
    const q = M().interpretarPergunta(pergunta);
    const alvo = (tk || q.tickers[0] || null);
    const focos = M().foco ? M().foco(pergunta) : [];
    let setor = null; try { setor = alvo && A()?.perfil ? (A().perfil(alvo)?.setor || null) : null; } catch {}
    const contexto = { causa: (M().CAUSA_POR_TIPO || {})[q.tipo] || null, tk: alvo, setor };
    let parecidos;
    if (eventoId) {
      const base = cat.eventos.find((e) => e.id === eventoId);
      if (!base) return { erro: 'Acontecimento não encontrado no catálogo.' };
      const outros = M().buscarParecidos(cat, { tipo: base.tipo, tk: alvo, palavras: base.temas.map((t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()), excluirId: base.id, limite: 4 });
      parecidos = [{ ev: base, score: 99, porque: ['acontecimento escolhido'] }, ...outros];
    } else {
      parecidos = M().buscarParecidos(cat, { tk: alvo, tipos: q.tipos, palavras: q.palavras, limite: 6 });
      if (q.ano) parecidos.sort((a, b) => (b.ev.d.startsWith(q.ano) ? 1 : 0) - (a.ev.d.startsWith(q.ano) ? 1 : 0));
    }
    const reac = {}, cens = {}, ops = {};
    const hojeP = cenarioHoje(cat, { signal }).catch(() => null);
    const macroP = macroHistorica({ signal }).catch(() => null);
    /* v1509: fase do ciclo econômico entra na comparação macro (sem conexão, vira limitação). */
    const cicloP = Promise.resolve(root.DiarioCicloEconomico?.carregar?.({ signal })).catch(() => null);
    for (const p of parecidos) {
      if (signal?.aborted) throw new DOMException('abortado', 'AbortError');
      const extra = focos.includes('juros_dolar') ? ['USDBRL'] : [];
      const ativos = [...new Set([alvo, ...extra, 'IBOV', ...(p.ev.ativos || [])].filter(Boolean))].slice(0, LIM.ativosPorEvento);
      const [r, c, o] = await Promise.all([reacoes(p.ev, { signal, ativos }), cenarioEm(p.ev.d, p.ev.selic, { signal }).catch(() => null), opinioesAntes(ativos, p.ev.d)]);
      reac[p.ev.id] = r; cens[p.ev.id] = c; ops[p.ev.id] = o;
    }
    const lv = await livros(parecidos[0]?.ev, pergunta);
    const resp = M().responder({ pergunta, alvo, parecidos, reacoes: reac, cenarios: cens, hoje: await hojeP, opinioes: ops, livros: lv, contexto, macro: await juntarMacro(macroP, cicloP) });
    resp.catalogoVersao = cat.versao; resp.em = new Date().toISOString();
    resp.criterios = cat.criterios || null;
    resp.ligacoes = M().ligacoes ? M().ligacoes(resp) : [];
    await guardarInvestigacao(resp);
    await guardarLigacoes(resp.ligacoes);
    ligarCentral(resp);
    return resp;
  }

  /* Memória associativa no cérebro central: o mesmo precedente aparece na Visão integrada e no Conselho. */
  function ligarCentral(resp) {
    const kb = KB(), linha = M().resumoCentral(resp);
    if (!kb?.registrar || !linha || !A()?.idDe?.(resp.alvo)) return;
    try {
      kb.registrar({ tk: resp.alvo, tipo: 'cenario', modulo: 'historico', chave: 'historico:' + (resp.linhas[0]?.tipo || 'geral'),
        titulo: 'Precedente histórico: ' + (resp.linhas[0]?.titulo || 'acontecimentos parecidos'), resumo: linha,
        valor: { estatistica: resp.reacao.estatistica, eventos: resp.linhas.map((l) => ({ id: l.id, data: l.data })), cenario: resp.cenario.maisParecido ? { score: resp.cenario.maisParecido.score, importantes: resp.cenario.maisParecido.importantes } : null,
          comparabilidade: resp.maisParecido ? resp.maisParecido.grauTexto + ' (' + resp.maisParecido.titulo + ')' : null, catalogoVersao: resp.catalogoVersao || null },
        natureza: 'dado_real', validacao: 'fonte_unica', fonte: 'Memória histórica do app (candles diários públicos)' });
    } catch {}
  }

  async function guardarInvestigacao(resp) {
    const L = (await kvGet('investigacoes'))?.v || [];
    const enxuta = { pergunta: resp.pergunta, alvo: resp.alvo, em: resp.em, eventos: resp.linhas.map((l) => ({ id: l.id, data: l.data, titulo: l.titulo })), estatistica: resp.reacao.estatistica, cenario: resp.cenario.maisParecido ? { id: resp.cenario.maisParecido.id, score: resp.cenario.maisParecido.score, leitura: resp.cenario.maisParecido.leitura } : null };
    await kvSet('investigacoes', [enxuta, ...L.filter((x) => !(x.pergunta === enxuta.pergunta && x.alvo === enxuta.alvo))].slice(0, LIM.investigacoes));
  }
  async function investigacoes() { return (await kvGet('investigacoes'))?.v || []; }

  /* ---------- Ligações rastreáveis (só neste aparelho) ---------- */
  async function guardarLigacoes(novas) {
    if (!Array.isArray(novas) || !novas.length) return 0;
    const L = (await kvGet('ligacoes'))?.v || [];
    const ids = new Set(L.map((x) => x.id)), em = new Date().toISOString();
    const add = novas.filter((x) => x && x.id && !ids.has(x.id)).map((x) => ({ ...x, em }));
    if (add.length) await kvSet('ligacoes', [...add, ...L].slice(0, LIM.ligacoes));
    return add.length;
  }
  async function ligacoes({ eventoId = null, obra = null } = {}) {
    const L = (await kvGet('ligacoes'))?.v || [];
    return L.filter((x) => (!eventoId || x.evento?.id === eventoId) && (!obra || x.obra === obra));
  }

  /* ---------- Qualidade das análises (lê o livro de registros; não grava nada) ---------- */
  async function qualidade({ signal } = {}) {
    const regs = MEM()?.registros?.() || [];
    let cat = null; try { cat = await catalogo({ signal }); } catch {}
    const evs = (cat?.eventos || []).slice().sort((a, b) => b.d.localeCompare(a.d));
    /* Tipo do acontecimento: o que foi gravado junto com a previsão; senão, o acontecimento do catálogo
     * com o mesmo ativo nos 10 dias ANTES do registro (o contexto em que a previsão foi feita, nunca depois). */
    const eventoDe = (p) => {
      const d = new Date(p.em).toISOString().slice(0, 10), ini = somaDias(d, -10);
      const e = evs.find((x) => x.d <= d && x.d >= ini && (x.ativos || []).includes(String(p.tk || '').toUpperCase()));
      return e ? e.tipo : null;
    };
    const q = M().qualidade(regs, { eventoDe });
    q.integridade = MEM()?.verificar?.() || null;
    return q;
  }

  /* ---------- Backup local (exportar e importar) ---------- */
  const lsKey = (pre) => pre + dono();
  function lsLer(k) { try { return JSON.parse(root.localStorage?.getItem(k) || 'null'); } catch { return null; } }
  async function exportar() {
    await arquivarOpinioes().catch(() => {});
    return {
      app: 'diario-trader', tipo: 'memoria-historica', versao: VERSAO, em: new Date().toISOString(),
      opinioes: await opTodas(), investigacoes: await investigacoes(), ligacoes: (await kvGet('ligacoes'))?.v || [],
      memoria: lsLer(lsKey('central-memoria-v1446:')), conhecimento: lsLer(lsKey('central-conhecimento-v1446:')),
    };
  }
  /* Importa sem apagar nada: opiniões e investigações somam; livro de registros e conhecimento só entram se o aparelho estiver vazio
   * (juntar duas correntes de hashes quebraria a conferência). */
  async function importar(j) {
    if (!j || j.tipo !== 'memoria-historica' || !Array.isArray(j.opinioes)) return { ok: false, erro: 'Arquivo não é um backup da memória histórica.' };
    const ja = new Set((await opTodas()).map((x) => x.id));
    let op1 = 0;
    for (const r of j.opinioes) if (r && r.id && !ja.has(r.id)) { await opPut({ ...r, dono: dono() }); op1++; }
    const inv = await investigacoes(), chaves = new Set(inv.map((x) => x.pergunta + '|' + x.alvo));
    const novasInv = (j.investigacoes || []).filter((x) => x && !chaves.has(x.pergunta + '|' + x.alvo));
    if (novasInv.length) await kvSet('investigacoes', [...inv, ...novasInv].slice(0, LIM.investigacoes));
    const lg = Array.isArray(j.ligacoes) ? await guardarLigacoes(j.ligacoes) : 0;
    const extra = [];
    const vazio = (k) => { const v = lsLer(k); return !v || (Array.isArray(v) ? !v.length : !Object.keys(v).length); };
    try {
      if (j.memoria && vazio(lsKey('central-memoria-v1446:'))) { root.localStorage.setItem(lsKey('central-memoria-v1446:'), JSON.stringify(j.memoria)); extra.push('livro de registros'); }
      if (j.conhecimento && vazio(lsKey('central-conhecimento-v1446:'))) { root.localStorage.setItem(lsKey('central-conhecimento-v1446:'), JSON.stringify(j.conhecimento)); KB()?.limparCache?.(); extra.push('conhecimento do cérebro central'); }
    } catch {}
    return { ok: true, opinioes: op1, investigacoes: novasInv.length, ligacoes: lg, extra };
  }

  return Object.freeze({ VERSAO, CATALOGO_MIN, PUB, LIM, catalogo, macroHistorica, candles, reacoes, cenarioEm, cenarioHoje, selicHoje, arquivarOpinioes, verificarOpinioes, opinioesAntes, livros, buscarLivros, investigar, investigacoes, ligacoes, qualidade, exportar, importar, _janelaEvento: janelaEvento });
});
;
/* === src/intelligence/historico-ui.js === */
/* v1447 — Tela da memória histórica: "Isso já aconteceu antes?"
 * v1450 — resposta por pergunta (as dez da investigação), divergências, casos com evidência a favor/contra,
 * livros com capítulo/página e camadas separadas, qualidade das análises e ponte com a Áurea (local, sem IA).
 * Abre como folha sobre a tela atual (ficha do ativo, Máquina do Tempo ou chamada direta) e some ao fechar.
 * Só desenha: números vêm do DiarioHistoricoMotor, dados do DiarioHistoricoDados. Sem timers, sem polling.
 */
(function (w) {
  'use strict';
  if (w.DiarioHistoricoUI) return;
  const VERSAO = 1452;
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
.hs1447-ov{position:fixed;inset:0;z-index:2147482500;background:rgba(5,7,12,.72);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);display:flex;align-items:flex-end;justify-content:center}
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
.hs-acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}.hs-load{color:#94A3B8;padding:20px 0}
.hs-cam{display:inline-block;font-size:11px;line-height:1.4;padding:1px 7px;border-radius:999px;border:1px solid #1E232E;color:#94A3B8;margin-left:6px;vertical-align:middle;font-weight:500}
.hs-cam-principio_teorico{color:#C4B5FD;border-color:#4C1D95}.hs-cam-evidencia_historica{color:#93C5FD;border-color:#1E3A8A}.hs-cam-aplicacao_atual{color:#FDE68A;border-color:#78350F}.hs-cam-interpretacao{color:#FCA5A5;border-color:#7F1D1D}
.hs-foco{border-color:#93C5FD}.hs-det{border-top:1px solid #1E232E}.hs-det>summary{min-height:40px;display:flex;align-items:center;gap:8px;cursor:pointer;padding:8px 0;list-style:none}.hs-det>summary::-webkit-details-marker{display:none}
.hs-det>summary::before{content:'▸';color:#64748B;width:12px}.hs-det[open]>summary::before{content:'▾'}.hs-det .hs-in{padding:0 0 10px 20px}
.hs-tag{display:inline-block;font-size:11px;padding:1px 6px;border-radius:6px;background:#0F1420;border:1px solid #1E232E;color:#CBD5E1;margin:2px 4px 0 0}
.hs-div{border:1px dashed #78350F;border-radius:10px;padding:8px 10px;margin:6px 0}`;
    d.head.appendChild(s);
  }

  /* ---------- Resposta ---------- */
  const CAMADA = { principio_teorico: 'Princípio teórico', evidencia_historica: 'Evidência histórica', aplicacao_atual: 'Aplicação ao cenário atual', interpretacao: 'Interpretação do app' };
  const cam = (k) => (k ? `<span class="hs-cam hs-cam-${esc(k)}">${esc(CAMADA[k] || k)}</span>` : '');
  const lista = (arr, cls = '') => (arr?.length ? `<ul class="hs-li ${cls}">${arr.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '');
  const linkFonte = (f) => (f?.url && /^https:\/\//.test(f.url) ? `<a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">${esc(f.nome || f.url)}</a>` : esc(f?.nome || ''));
  const corStatus = (st) => (st === 'acerto' ? 'hs-g' : st === 'erro' ? 'hs-r' : 'hs-y');

  /* Livro: obra, autor, capítulo/página quando existem, conceitos, por que é relevante e o aviso de camada. */
  function htmlLivro(l) {
    const ref = l.referencia || [l.obra, l.capitulo, l.pagina ? 'p. ' + l.pagina : 'página não disponível'].filter(Boolean).join(' · ');
    return `<div class="hs-q"><b>${esc(l.obra)}</b>${l.autor ? ` <span class="hs-s">${esc(l.autor)}</span>` : ''}${cam('principio_teorico')}
      <div class="hs-s">${esc(ref)}</div>
      ${(l.conceitos || []).length ? `<div>${l.conceitos.slice(0, 6).map((c) => `<span class="hs-tag">${esc(c)}</span>`).join('')}</div>` : ''}
      ${l.porque ? `<div class="hs-s">Por que este trecho: ${esc(l.porque)}</div>` : ''}
      <div class="hs-s">“${esc(l.trecho)}…”</div>
      <div class="hs-s hs-y">${esc(l.aviso || 'O livro explica o princípio; não previu o acontecimento.')}</div></div>`;
  }

  /* As dez perguntas: primeiro as que a pessoa fez, depois as outras fechadas. */
  function htmlFoco(r) {
    const R = r.respostas; if (!R) return '';
    const ordem = (R._ordem || ['ja_aconteceu']).filter((k) => R[k]);
    const resto = Object.keys(R).filter((k) => !k.startsWith('_') && !ordem.includes(k));
    const item = (k, cls = '') => `<div class="hs-ans ${cls}"><dt>${esc(R[k].titulo)}${cam(R[k].camada)}</dt><dd>${esc(R[k].texto)}</dd></div>`;
    return `<h3>Resposta para a sua pergunta</h3><dl>${ordem.map((k) => item(k, 'hs-foco')).join('')}</dl>
      ${R._nota ? `<p class="hs-s">${esc(R._nota)}</p>` : ''}
      ${resto.length ? `<details class="hs-det"><summary>Outras perguntas sobre o mesmo tema</summary><div class="hs-in"><dl>${resto.map((k) => item(k)).join('')}</dl></div></details>` : ''}`;
  }

  function htmlDivergencias(r) {
    if (!(r.divergencias || []).length) return '';
    return `<h3>Leituras que divergem</h3>${r.divergencias.map((d) => `<div class="hs-div"><b>${esc(d.tema)}</b>${cam('interpretacao')}${lista(d.leituras)}<div class="hs-s">${esc(d.nota)}</div></div>`).join('')}`;
  }

  function htmlEmpresas(r) {
    const L = r.respostas?.empresas?.lista || [];
    if (!L.length) return '';
    return `<h3>Quais empresas sofreram mais (5 pregões)</h3><div class="hs-wrap"><table class="hs-tab"><thead><tr><th>Ativo</th><th>Mediana</th><th>Subiram</th><th>Pior caso</th></tr></thead><tbody>${L.map((x) => `<tr><td>${esc(nomeAtivo(x.tk))}</td><td class="${cor(x.mediana)}">${sn(x.mediana)}</td><td>${x.positivos} de ${x.n}${x.amostraPequena ? ' <span class="hs-s">(amostra pequena)</span>' : ''}</td><td class="hs-r">${sn(x.pior)}</td></tr>`).join('')}</tbody></table></div>
      <p class="hs-s">Ordem pela mediana. Só ativos com preço medido nas datas; frequência do passado, não probabilidade.</p>`;
  }

  /* Um caso: abre para ver evidência a favor, contra, limitações, reação, opiniões, resultado, livros e fontes. */
  function htmlCaso(r, l) {
    const cc = l.comparacaoCompleta, ev = l.evidencias || { aFavor: [], contra: [], limitacoes: [] };
    const ativos = Object.keys(l.reacoes || {});
    const rows = ativos.map((t) => { const x = l.reacoes[t]; return `<tr><td>${esc(nomeAtivo(t))}</td><td class="${cor(x.janelas[1]?.pct)}">${sn(x.janelas[1]?.pct)}</td><td class="${cor(x.janelas[5]?.pct)}">${sn(x.janelas[5]?.pct)}</td><td class="${cor(x.janelas[30]?.pct)}">${sn(x.janelas[30]?.pct)}</td><td class="hs-r">${sn(x.pior)}</td></tr>`; }).join('');
    const fontes = (l.fontes || []).map(linkFonte).filter(Boolean).join(' · ');
    const ops = (l.opinioes || []).map((o) => `<div>${esc(o.origem)} em ${dataBR(o.em)}: ${esc(o.titulo)}${o.resultado ? ` <span class="${corStatus(o.resultado.status)}">→ ${esc(o.resultado.status)}${o.resultado.em ? ' em ' + dataBR(o.resultado.em) : ''}</span>` : ' <span class="hs-s">sem resultado conferido</span>'}</div>`).join('');
    const livros = (r.livros || []).filter((b) => !b.eventoId || b.eventoId === l.id);
    const dims = (cc?.dimensoes || []).filter((d) => d.status !== 'sem_dado');
    return `<details class="hs-det" data-hist-caso="${esc(l.id)}"><summary><span><b>${dataBR(l.data)} · ${esc(l.titulo)}</b><span class="hs-s">${cc ? ` comparabilidade ${esc(cc.grauTexto)}` : ''}${l.classificacao ? ` · ${esc(l.classificacao.causaNome)}` : ''}</span></span></summary><div class="hs-in">
      ${l.resumo ? `<p class="hs-s">${esc(l.resumo)}</p>` : ''}
      <div class="hs-s">Por que entrou: ${esc((l.porque || []).join(' · ') || '—')}</div>
      <h3>Evidência a favor da comparação${cam('aplicacao_atual')}</h3>${lista(ev.aFavor, 'hs-g') || '<p class="hs-m">Nenhuma.</p>'}
      <h3>Evidência contra</h3>${lista(ev.contra, 'hs-y') || '<p class="hs-m">Nenhuma nas dimensões medidas.</p>'}
      ${ev.limitacoes?.length ? `<details class="hs-det"><summary>Limitações (${ev.limitacoes.length})</summary><div class="hs-in">${lista(ev.limitacoes, 'hs-m')}</div></details>` : ''}
      ${dims.length ? `<div class="hs-wrap"><table class="hs-tab"><thead><tr><th>Dimensão</th><th>Hoje</th><th>Na época</th></tr></thead><tbody>${dims.map((d) => `<tr><td>${esc(d.nome)}</td><td>${esc(d.hoje ?? '—')}</td><td class="${d.status === 'igual' ? 'hs-g' : 'hs-y'}">${esc(d.epoca ?? '—')}</td></tr>`).join('')}</tbody></table></div>` : ''}
      ${cc?.conclusao ? `<p class="hs-s">${esc(cc.conclusao)}</p>` : ''}
      <h3>Reação do mercado${cam('evidencia_historica')}</h3>
      ${rows ? `<div class="hs-wrap"><table class="hs-tab"><thead><tr><th>Ativo</th><th>1 pregão</th><th>5</th><th>30</th><th>Pior</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<div class="hs-m">Sem preços para essa data.</div>'}
      ${l.cenario?.tendencia ? `<div class="hs-s">Véspera: Ibovespa em ${esc(l.cenario.tendencia)}, ${sn(l.cenario.drawdown)} do topo, volatilidade ${num(l.cenario.vol20)}%${l.cenario.selic ? `, Selic ${num(l.cenario.selic.valor, 2)}%` : ''}</div>` : ''}
      ${l.resultadoDepois ? `<div class="hs-s">Resultado depois: ${esc(l.resultadoDepois.texto)}</div>` : ''}
      <h3>O que se pensava antes</h3>
      ${l.antesConsenso ? `<div class="hs-q">${esc(l.antesConsenso.texto)} <span class="hs-s">(${esc(l.antesConsenso.fonte)})</span></div>` : ''}${ops ? `<div class="hs-q">${ops}</div>` : ''}${!l.antesConsenso && !ops ? '<p class="hs-m">Nada registrado antes desta data.</p>' : ''}
      ${livros.length ? `<h3>Livros ligados</h3>${livros.slice(0, 2).map(htmlLivro).join('')}` : ''}
      ${fontes ? `<div class="hs-s">Fontes (${dataBR(l.data)}): ${fontes}</div>` : '<div class="hs-s">Sem fonte externa conferida (curadoria do app).</div>'}
    </div></details>`;
  }

  function htmlResposta(r) {
    if (!r) return '';
    if (r.erro) return `<p class="hs-lac">${esc(r.erro)}</p>`;
    const e = r.reacao.estatistica, alvo = nomeAtivo(r.alvo);
    const est = (x) => (x?.n ? `<b class="${cor(x.mediana)}">${sn(x.mediana)}</b> <span class="hs-s">mediana · ${x.positivos} de ${x.n} subiram</span>` : '<span class="hs-m">sem preço</span>');
    const mp = r.maisParecido, cmp = r.cenario.maisParecido;
    const cenarioHtml = mp
      ? `<b>${esc(mp.titulo)}</b> <span class="hs-s">(${dataBR(mp.data)}) · comparabilidade ${esc(mp.grauTexto)}</span><div class="hs-s">${esc(mp.conclusao)}</div>${lista(mp.aFavor, 'hs-g')}${lista(mp.contra, 'hs-y')}`
      : cmp ? `<b>${esc(cmp.leitura)}</b> <span class="hs-s">(comparado a ${esc(cmp.titulo)}, ${cmp.score ?? '—'}% parecido)</span>${lista(cmp.importantes, 'hs-y')}${lista(cmp.semelhancas, 'hs-g')}${lista(cmp.diferencas, 'hs-m')}`
        : '<span class="hs-m">Sem dados para comparar agora.</span>';
    const blocos = [
      ['Isso já aconteceu antes?', esc(r.jaAconteceu), 'evidencia_historica'],
      ['Quando aconteceu?', r.quando.length ? r.quando.map((q) => `${dataBR(q.data)} · ${esc(q.titulo)}`).join('<br>') : '—', 'evidencia_historica'],
      ['Quais ativos foram afetados?', r.ativos.length ? esc(r.ativos.map(nomeAtivo).join(', ')) + '<div class="hs-s">Mais expostos por curadoria; a tabela de cada caso mostra o que de fato aconteceu.</div>' : '—', 'evidencia_historica'],
      [`Como ${esc(alvo)} reagiu?`, `1 pregão: ${est(e[1])}<br>5 pregões: ${est(e[5])}<br>30 pregões: ${est(e[30])}`, 'evidencia_historica'],
      ['O que se pensava antes?', r.antes.length ? r.antes.map((a) => `<div class="hs-q"><span class="hs-s">${dataBR(a.data)} · ${esc(a.titulo)}</span>${a.consenso ? `<div>${esc(a.consenso.texto)} <span class="hs-s">(${esc(a.consenso.fonte)})</span></div>` : ''}${a.opinioes.map((o) => `<div>${esc(o.origem)} em ${dataBR(o.em)}: ${esc(o.titulo)}${o.resultado ? ` <span class="${corStatus(o.resultado.status)}">→ ${esc(o.resultado.status)}</span>` : ''}</div>`).join('')}</div>`).join('') : '<span class="hs-m">Nenhuma opinião registrada antes dessas datas.</span>', 'evidencia_historica'],
      ['Qual foi o resultado depois?', r.linhas.length ? r.linhas.map((l) => `${dataBR(l.data)}: ${l.resultadoDepois ? esc(l.resultadoDepois.texto) : '<span class="hs-m">sem preço</span>'}`).join('<br>') : '—', 'evidencia_historica'],
      ['Algum livro da biblioteca explica?', r.livros.length ? r.livros.map(htmlLivro).join('') : '<span class="hs-m">Nenhum trecho ligado neste aparelho. Importe livros em Estudos → Biblioteca.</span>', 'principio_teorico'],
      ['O cenário de hoje é parecido?', cenarioHtml, 'aplicacao_atual'],
    ];
    return `${htmlFoco(r)}${htmlDivergencias(r)}
      <h3>Visão geral</h3><dl>${blocos.map(([t, h, c]) => `<div class="hs-ans"><dt>${t}${cam(c)}</dt><dd>${h}</dd></div>`).join('')}</dl>
      ${htmlEmpresas(r)}
      ${r.linhas.length ? `<h3>Caso a caso</h3><p class="hs-s">Toque num caso para ver a evidência a favor e contra, as opiniões da época, o resultado e as fontes.</p>${r.linhas.map((l) => htmlCaso(r, l)).join('')}` : ''}
      ${r.lacunas.length ? `<h3>O que falta</h3><ul class="hs-li">${r.lacunas.map((t) => `<li class="hs-lac">${esc(t)}</li>`).join('')}</ul>` : ''}
      ${r.camadas ? `<details class="hs-det"><summary>Como ler as camadas</summary><div class="hs-in">${Object.entries(r.camadas).map(([k, t]) => `<div class="hs-s">${cam(k)} ${esc(t)}</div>`).join('')}</div></details>` : ''}
      <p class="hs-s">${esc(r.nota)} Preços: Yahoo Finance via servidor do Diário. Catálogo v${esc(r.catalogoVersao)}.</p>`;
  }

  /* ---------- Qualidade das análises (livro de registros do Cérebro Central, sem rede além do catálogo em cache) ---------- */
  const DIM_QUAL = [['especialista', 'Por especialista'], ['tipoEvento', 'Por tipo de acontecimento'], ['classe', 'Por classe de ativo'], ['horizonte', 'Por horizonte'], ['tipoPrevisao', 'Por tipo de previsão'], ['confianca', 'Por confiança original']];
  function htmlQualidade(q) {
    if (!q) return '<p class="hs-m">Sem registros.</p>';
    const t = q.total;
    const taxa = (x) => (x.taxa != null ? `${num(x.taxa)}%` : `<span class="hs-s">${esc(x.aviso || '—')}</span>`);
    const tab = (rows) => `<div class="hs-wrap"><table class="hs-tab"><thead><tr><th>Grupo</th><th>Acertos</th><th>Erros</th><th>Sem conclusão</th><th>Em aberto</th><th>Não avaliável</th><th>Taxa</th></tr></thead><tbody>${rows.map((x) => `<tr><td>${esc(x.chave)}</td><td class="hs-g">${x.acerto}</td><td class="hs-r">${x.erro}</td><td>${x.neutro + x.inconclusivo}</td><td>${x.em_aberto + x.sem_dados}</td><td class="hs-m">${x.nao_avaliavel}</td><td>${taxa(x)}</td></tr>`).join('')}</tbody></table></div>`;
    return `<h3>Qualidade das análises${cam('evidencia_historica')}</h3>
      <p>${q.previsoes} ${q.previsoes === 1 ? 'previsão' : 'previsões'} no livro de registros: ${t.acerto} acerto${t.acerto === 1 ? '' : 's'}, ${t.erro} erro${t.erro === 1 ? '' : 's'}, ${t.neutro + t.inconclusivo} sem conclusão, ${t.em_aberto} em aberto, ${t.sem_dados} sem dados para conferir e ${t.nao_avaliavel} não avaliáve${t.nao_avaliavel === 1 ? 'l' : 'is'}.</p>
      <p class="hs-s">Taxa geral: ${taxa(t)}${q.invalidadas ? ` · ${q.invalidadas} resultado${q.invalidadas > 1 ? 's' : ''} ignorado${q.invalidadas > 1 ? 's' : ''} por usar dado anterior à previsão` : ''}${q.integridade ? ` · integridade do livro de registros: ${q.integridade.ok ? 'ok' : 'quebrada no registro ' + esc(q.integridade.quebra)}` : ''}</p>
      ${q.previsoes ? DIM_QUAL.map(([k, nome]) => (q.por?.[k]?.length ? `<details class="hs-det"><summary>${nome}</summary><div class="hs-in">${tab(q.por[k])}</div></details>` : '')).join('') : '<p class="hs-m">O Conselho e a Áurea ainda não registraram previsões neste aparelho.</p>'}
      ${htmlAprendizado1492()}
      <h3>Regras</h3>${lista(q.regras, 'hs-s')}`;
  }
  /* v1492 (Fase 4): painel de aprendizado. Cenários por versão e horizonte e o placar das hipóteses da Rádio.
   * Só leitura; nenhuma taxa sem amostra mínima. */
  const ST_CEN = { acerto: 'acertou', erro: 'errou', neutro: 'neutro', inconclusivo: 'sem dado', aberto: 'em aberto' };
  function htmlAprendizado1492() {
    let cen = [], rad = [];
    try { cen = w.DiarioCentralMemoria?.cenarios?.() || []; } catch {}
    try { rad = w.DiarioRadioHipoteses?.placar?.() || []; } catch {}
    const taxa = (x) => (x.taxa != null ? `${num(x.taxa)}%` : `<span class="hs-s">${esc(x.aviso || '—')}</span>`);
    const c = cen.slice(0, 8).map((k) => `<li><b>${esc(k.tk)}</b> · ${esc(k.direcao)} · versão ${k.versao}${k.substitui ? ' (revisão)' : ''} · ${esc(k.origem)}<small>${k.horizontes.map((h) => `${h.horizonte} ${h.horizonte === 1 ? 'pregão' : 'pregões'}: ${esc(ST_CEN[h.status] || h.status)}${h.retornoPct != null ? ` (${num(h.retornoPct)}%)` : ''}`).join(' · ')}</small></li>`).join('');
    const r = rad.map((x) => `<tr><td>${esc(x.nome)}</td><td class="hs-g">${x.confirmado}</td><td>${x.parcialmente_confirmado}</td><td class="hs-r">${x.invalidado}</td><td>${x.sem_dados}</td><td>${x.aberto}</td><td>${taxa(x)}</td></tr>`).join('');
    if (!c && !r) return '';
    return `<h3>Aprendizado</h3>
      ${c ? `<details class="hs-det"><summary>Cenários registrados (${cen.length})</summary><div class="hs-in"><ul class="hs-li">${c}</ul><p class="hs-s">Cada cenário fica congelado. Uma revisão cria uma versão nova; a anterior continua sendo conferida.</p></div></details>` : ''}
      ${r ? `<details class="hs-det"><summary>Hipóteses da Rádio</summary><div class="hs-in"><div class="hs-wrap"><table class="hs-tab"><thead><tr><th>Edição</th><th>Confirmadas</th><th>Parciais</th><th>Invalidadas</th><th>Sem dados</th><th>Em aberto</th><th>Taxa</th></tr></thead><tbody>${r}</tbody></table></div><p class="hs-s">Parcial conta como meio acerto. Acerto mostra coincidência, não causa.</p></div></details>` : ''}`;
  }
  async function mostrarQualidade() {
    const box = w.document.querySelector('.hs1447 [data-hist-res]'); if (!box || !D()?.qualidade) return;
    ctrl?.abort(); ctrl = new AbortController(); const sig = ctrl.signal;
    box.innerHTML = '<p class="hs-load">Conferindo o livro de registros…</p>';
    try { const q = await D().qualidade({ signal: sig }); if (!sig.aborted) box.innerHTML = htmlQualidade(q); }
    catch (e) { if (!sig.aborted) box.innerHTML = `<p class="hs-lac">Não consegui ler o livro de registros (${esc(e?.message || 'erro')}).</p>`; }
  }

  function htmlFolha(o) {
    const sug = o.tk ? [`${o.tk} já passou por crise parecida?`, `Como ${o.tk} reage a alta de juros?`, `Eleição mexe com ${o.tk}?`] : ['Alta de juros: como a bolsa reagiu?', 'Guerra no Oriente Médio e petróleo', 'Crise bancária: já aconteceu antes?'];
    return `<div class="hs1447" role="dialog" aria-modal="true" aria-label="Memória histórica">
      <div class="hs-top"><h2>Isso já aconteceu antes?</h2><button type="button" class="hs-btn" data-hist-fechar="1" aria-label="Fechar">✕</button></div>
      <form class="hs-form" data-hist-form="1"><input type="text" name="q" maxlength="200" placeholder="Pergunte sobre um acontecimento ou ativo" value="${esc(o.pergunta || '')}" autocomplete="off" aria-label="Pergunta"><button type="submit" class="hs-btn hs-pri">Investigar</button></form>
      <div class="hs-chips">${sug.map((s) => `<button type="button" class="hs-btn" data-hist-sug="${esc(s)}">${esc(s)}</button>`).join('')}</div>
      <div data-hist-res>${o.eventoId || o.pergunta ? '<p class="hs-load">Buscando acontecimentos e medindo os preços…</p>' : '<p class="hs-m">O app procura acontecimentos parecidos, mede a reação dos preços, mostra o que se pensava antes, os livros ligados e compara com hoje.</p>'}</div>
      <div class="hs-acts"><button type="button" class="hs-btn" data-hist-qual="1">Qualidade das análises</button><button type="button" class="hs-btn" data-hist-exp="1">Salvar backup</button><button type="button" class="hs-btn" data-hist-imp="1">Restaurar backup</button></div>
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
    aviso(`Backup salvo: ${j.opinioes.length} opiniões, ${j.investigacoes.length} investigações, ${(j.ligacoes || []).length} ligações livro–acontecimento.`);
  }
  function restaurarBackup() {
    const inp = w.document.createElement('input'); inp.type = 'file'; inp.accept = 'application/json,.json';
    inp.onchange = async () => {
      const f = inp.files?.[0]; if (!f) return;
      try { const r = await D().importar(JSON.parse(await f.text())); aviso(r.ok ? `Restaurado: ${r.opinioes} opiniões, ${r.investigacoes} investigações, ${r.ligacoes || 0} ligações${r.extra.length ? ', ' + r.extra.join(' e ') : ''}.` : r.erro); }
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
      const el = e.target?.closest?.('[data-hist-ev],[data-hist-abrir],[data-hist-fechar],[data-hist-sug],[data-hist-exp],[data-hist-imp],[data-hist-geral],[data-hist-qual]');
      if (!el) return;
      if (el.dataset.histEv) { e.preventDefault(); abrir({ eventoId: el.dataset.histEv }); }
      else if (el.dataset.histAbrir) { e.preventDefault(); const tk = el.dataset.histAbrir; abrir({ tk, pergunta: el.dataset.histPerg || `${tk}: isso já aconteceu antes?` }); }
      else if (el.dataset.histGeral) { e.preventDefault(); abrir({}); }
      else if (el.dataset.histFechar) fechar();
      else if (el.dataset.histSug) { const inp = w.document.querySelector('.hs1447 input[name="q"]'); if (inp) inp.value = el.dataset.histSug; rodar({ pergunta: el.dataset.histSug, tk: estado.tk }); }
      else if (el.dataset.histExp) salvarBackup().catch(() => aviso('Não consegui salvar o backup.'));
      else if (el.dataset.histImp) restaurarBackup();
      else if (el.dataset.histQual) mostrarQualidade();
    });
    w.document.addEventListener('submit', (e) => {
      const f = e.target?.closest?.('[data-hist-form]'); if (!f) return;
      e.preventDefault(); const q = String(f.q?.value || '').trim(); if (q) rodar({ pergunta: q, tk: estado.tk });
    });
    w.document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && w.document.querySelector('.hs1447-ov')) fechar(); });
  }

  /* ---------- Ponte com a Áurea: perguntas históricas respondidas no chat, no aparelho, sem IA ----------
   * Embrulha ecoPergunta DEPOIS da ponte v1407 (investigação do Research) e marca as duas flags, para a cadeia não crescer.
   * Só intercepta pergunta com marca de história; o resto segue o caminho de sempre. */
  const nrm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const RE_HIST = /\b(ja aconteceu|aconteceu antes|ja houve|ja teve (algo|isso|caso)|precedentes?|historicamente|na historia|no passado|vezes anteriores|crises? anteriores|caso mais parecido|mais parecido com hoje|memoria historica|maquina do tempo|como o ibovespa reagiu|como a bolsa reagiu|especialistas pensavam|o que se pensava antes|quais previsoes se confirmaram|quais previsoes foram feitas|o que e diferente hoje|o que mudou de la|sofreram mais)\b/;
  const RE_SEGUE = /^(e |qual|quais|como|o que|e o|e a|e os|e as)\b/;
  function ehPerguntaHistorica(q, opt) {
    if (opt && (opt.imagem || opt.debate || opt.dadosPrivados)) return false;
    const s = String(q || '').trim();
    if (s.length < 6 || /^[@/]/.test(s)) return false;
    /* v1798: janela de sazonalidade (fim de ano, um mês, Copom, eleição) responde com os dados do app, não com a memória histórica. */
    try { const z = w.DiarioAureaDadosApp?.interpretar?.(s)?.saz; if (z && z.tipo !== 'geral') return false; } catch {}
    return RE_HIST.test(nrm(s));
  }
  /* Pergunta de seguimento ("Qual o caso mais parecido?") sem tema: herda o tema da última pergunta histórica. */
  function perguntaComContexto(q, anterior) {
    const M0 = M(); if (!M0 || !anterior?.pergunta) return { pergunta: q, tk: null };
    const i = M0.interpretarPergunta(q);
    const semTema = !i.tipos.length && !i.tickers.length && !i.ano && i.palavras.length <= 3;
    return semTema && RE_SEGUE.test(nrm(q)) ? { pergunta: `${anterior.pergunta} ${q}`, tk: anterior.tk || null, herdou: true } : { pergunta: q, tk: i.tickers[0] || null };
  }
  /* Converte a investigação no formato que o chat da Áurea já desenha (texto escapado pelo próprio chat). */
  function respostaAurea(r) {
    if (!r || r.erro) return { titulo: 'Memória histórica', resumo: r?.erro || 'Não consegui investigar agora.', lacunas: [] };
    const R = r.respostas || {}, ordem = (R._ordem || ['ja_aconteceu']).filter((k) => R[k]);
    const outras = ordem.slice(1).map((k) => `${R[k].titulo} ${R[k].texto}`);
    if (!ordem.includes('ja_aconteceu')) outras.push(r.jaAconteceu);
    const mp = r.maisParecido;
    if (mp && !ordem.includes('mais_parecido')) outras.push(`Caso mais parecido: ${mp.titulo} (${dataBR(mp.data)}). ${mp.conclusao}`);
    const fatos = r.linhas.slice(0, 6).map((l) => `${dataBR(l.data)} · ${l.titulo}: ${l.resultadoDepois?.texto || 'sem preço medido'}${(l.fontes || [])[0]?.nome ? ` Fonte: ${l.fontes[0].nome}.` : ''}`);
    const emp = (R.empresas?.lista || []).slice(0, 5).map((x) => ({ mercado: x.tk, direcao: `mediana ${sn(x.mediana)} em 5 pregões`, porque: `${x.positivos} de ${x.n} casos subiram${x.amostraPequena ? ' (amostra pequena)' : ''}. Evidência histórica, não previsão.` }));
    const div = (r.divergencias || []).map((d) => `${d.tema}: ${d.leituras.join('; ')}. ${d.nota}`);
    return {
      titulo: `Memória histórica: ${R[ordem[0]]?.titulo || 'Isso já aconteceu antes?'}`,
      resumo: R[ordem[0]]?.texto || r.jaAconteceu,
      explicacao: outras.slice(0, 4),
      fatos,
      impactos: emp,
      o_que_observar: (mp?.contra || []).slice(0, 5),
      contraponto: div.length ? div.join(' ') : 'Frequência do passado não é probabilidade do futuro: cada caso teve um cenário próprio.',
      visoes: (r.livros || []).slice(0, 3).map((b) => ({ escola: `${b.obra}${b.autor ? ' (' + b.autor + ')' : ''} · ${b.referencia || 'página não disponível'}`, argumento: `Princípio teórico: ${b.porque || ''} “${String(b.trecho || '').slice(0, 220)}…” O livro não previu o acontecimento.` })),
      lacunas: [...(r.lacunas || []), 'Toque em “Isso já aconteceu antes?” na ficha do ativo para ver cada caso com evidência a favor, contra e fontes.'],
    };
  }
  const ecoChat = () => { try { /* eslint-disable-next-line no-undef */ if (typeof ECO !== 'undefined' && ECO) return ECO; } catch {} return w.ECO || null; };
  let ultHist = null;
  function conectarAurea() {
    const atual = w.ecoPergunta;
    if (typeof atual !== 'function' || atual._hist1450Wrapped) return;
    /* Espera a ponte v1407 entrar primeiro; se ela não existir na página, segue sozinho. */
    if (w.DiarioAureaInvestigacao && !atual._inv1407Wrapped) return;
    const original = atual;
    const wrapped = async function ecoPerguntaHistoricaV1450(e, opt) {
      const q = String((opt && opt.pergunta) || e || '').trim();
      const eco = ecoChat();
      if (!ehPerguntaHistorica(q, opt) || !eco || eco.busy || !D()?.investigar) return original.apply(this, arguments);
      const ger = eco.geracao, c = new AbortController();
      const ctx = perguntaComContexto(q, ultHist);
      eco.busy = 1; eco.err = ''; eco.rascunho = ''; eco.controller = c;
      eco.rota = { id: 'historia', tickers: ctx.tk ? [ctx.tk] : [], motivo: 'Memória histórica do app' };
      try { w.ecoPaint?.(); } catch {}
      try {
        await D().arquivarOpinioes().catch(() => {});
        const r = await D().investigar({ pergunta: ctx.pergunta, tk: ctx.tk, signal: c.signal });
        if (c.signal.aborted || eco.geracao !== ger) return;
        ultimo = r; ultHist = { pergunta: ctx.pergunta, tk: ctx.tk || (r.alvo !== 'IBOV' ? r.alvo : null) };
        eco.l.push({ id: Date.now().toString(36), q, em: new Date().toISOString(), r: respostaAurea(r), por: 'historia', modo: 'objetivo', motivo: 'Memória histórica do app (sem IA)', tickers: r.alvo ? [r.alvo] : [], privado: false, livros: (r.livros || []).length > 0 });
        eco.l = eco.l.slice(-20);
        try { w.ecoSalva?.(); } catch {}
      } catch (err) {
        if (!c.signal.aborted) eco.err = 'Não consegui consultar a memória histórica agora: ' + String(err?.message || err);
      } finally {
        if (eco.controller === c) eco.controller = null;
        eco.busy = 0; eco.rota = null;
        try { w.ecoPaint?.(); } catch {}
      }
    };
    wrapped._hist1450Wrapped = true;
    wrapped._inv1407Wrapped = true;
    w.ecoPergunta = wrapped;
  }
  if (w.document?.addEventListener) {
    w.document.addEventListener('DOMContentLoaded', () => { conectarAurea(); setTimeout(conectarAurea, 900); });
    w.document.addEventListener('diario:render', conectarAurea);
  }

  w.DiarioHistoricoUI = Object.freeze({ VERSAO, abrir, fechar, htmlResposta, htmlQualidade, mostrarQualidade, htmlFicha, pintarFicha, ehPerguntaHistorica, perguntaComContexto, respostaAurea, conectarAurea, ultimo: () => ultimo });
})(typeof window !== 'undefined' ? window : globalThis);
;
/* === src/intelligence/ciclo-economico.js === */
/* v1509 — Fase do ciclo econômico do Brasil e dos EUA no aparelho.
 * Lê dados-publicos/ciclo-economico.json (gerado pela Action com FRED, Banco Central, B3 e Yahoo). Sem Supabase.
 * Baixa só quando a Áurea ou a Máquina do Tempo pedem e guarda 12 horas; sem polling.
 * Código calcula, a Áurea só apresenta: fase, setores que mais subiram em cada fase e ações desses setores
 * com as 7 métricas (valor de mercado, P/L, margem bruta, margem líquida, crescimento da receita, ROIC e ROE).
 * Retorno médio por fase é frequência histórica, nunca promessa.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioCicloEconomico = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  const VERSAO = 1509;
  const URLS = ['https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/ciclo-economico.json', './dados-publicos/ciclo-economico.json'];
  const CHAVE = 'diario-ciclo-economico-v1509';
  const TTL = 12 * 36e5;
  /* A fase de um mês só é conhecida depois que os dados saem: na data d usa a fase de 2 meses antes. */
  const ATRASO = 2;
  const MERCADOS = Object.freeze({ brasil: 'Brasil', eua: 'EUA' });
  const ORDEM = Object.freeze(['recuperacao', 'expansao', 'desaceleracao', 'contracao']);
  const NOME = Object.freeze({ recuperacao: 'Recuperação', expansao: 'Expansão', desaceleracao: 'Desaceleração', contracao: 'Contração' });
  const REGRA = Object.freeze({ recuperacao: 'abaixo da tendência e subindo', expansao: 'acima da tendência e subindo', desaceleracao: 'acima da tendência e caindo', contracao: 'abaixo da tendência e caindo' });
  /* Setor do TradingView (usado no Research) → setor do índice setorial. */
  const MAPA_SETOR = Object.freeze({
    eua: {
      XLK: ['Electronic Technology', 'Technology Services'], XLF: ['Finance'], XLV: ['Health Technology', 'Health Services'],
      XLY: ['Retail Trade', 'Consumer Durables', 'Consumer Services'], XLP: ['Consumer Non-Durables'], XLE: ['Energy Minerals'],
      XLI: ['Producer Manufacturing', 'Transportation', 'Commercial Services', 'Industrial Services'],
      XLB: ['Non-Energy Minerals', 'Process Industries'], XLU: ['Utilities'], XLC: ['Communications'], XLRE: [],
    },
    brasil: {
      IFNC: ['Finance'], IMAT: ['Non-Energy Minerals', 'Process Industries'],
      ICON: ['Retail Trade', 'Consumer Durables', 'Consumer Non-Durables', 'Consumer Services', 'Health Services'],
      IEEX: ['Utilities'], UTIL: ['Utilities'], INDX: ['Producer Manufacturing', 'Transportation', 'Industrial Services', 'Commercial Services'], IMOB: [],
    },
  });
  const AMOSTRA_MIN = 12;
  const fin = (x) => typeof x === 'number' && Number.isFinite(x);
  const ymMais = (ym, n) => { const [a, m] = String(ym).split('-').map(Number); const t = a * 12 + (m - 1) + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; };
  const br = (x, c = 1) => (fin(x) ? x.toFixed(c).replace('.', ',') : '—');
  const sinal = (x, c = 1) => (fin(x) ? (x > 0 ? '+' : '') + br(x, c) : '—');
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const mesTxt = (ym) => { const [a, m] = String(ym || '').split('-').map(Number); return a && m ? `${MESES[m - 1]}/${a}` : '—'; };
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  /* ---------- Dados ---------- */
  let _mem = null;
  function lerCache() { try { const s = root.localStorage?.getItem(CHAVE); return s ? JSON.parse(s) : null; } catch { return null; } }
  function gravarCache(v) { try { root.localStorage?.setItem(CHAVE, JSON.stringify({ em: Date.now(), v })); } catch {} }
  const valido = (j) => Boolean(j && (j.brasil?.atual || j.eua?.atual));
  async function carregar({ signal, forcar = false } = {}) {
    if (_mem && !forcar && Date.now() - _mem.em < TTL) return _mem.v;
    const c = lerCache();
    if (c && !forcar && Date.now() - c.em < TTL && valido(c.v)) { _mem = c; return c.v; }
    for (const url of URLS) {
      try {
        const r = await root.fetch(url, { signal, headers: { Accept: 'application/json' }, cache: 'no-cache' });
        if (!r.ok) continue;
        const j = await r.json();
        if (valido(j)) { _mem = { em: Date.now(), v: j }; gravarCache(j); return j; }
      } catch (e) { if (signal?.aborted) throw e; }
    }
    return c?.v || null;
  }

  /* ---------- Cálculos ---------- */
  function atual(dados, mk) { return dados?.[mk]?.atual || null; }
  /* Fase conhecida na data d (YYYY-MM-DD ou YYYY-MM): a do mês d − 2, aceitando até 3 meses antes disso. */
  function faseNaData(dados, mk, d) {
    const h = dados?.[mk]?.historico; if (!Array.isArray(h) || !h.length || !d) return null;
    const alvo = ymMais(String(d).slice(0, 7), -ATRASO), lim = ymMais(alvo, -3);
    for (let i = h.length - 1; i >= 0; i--) {
      const [ym, fase, nivel, direcao] = h[i];
      if (ym <= alvo) return ym >= lim && NOME[fase] ? { fase, nome: NOME[fase], mes: ym, nivel, direcao } : null;
    }
    return null;
  }
  /* Distância entre fases no ciclo (0 = mesma, 2 = oposta). */
  function distancia(a, b) { const i = ORDEM.indexOf(a), j = ORDEM.indexOf(b); if (i < 0 || j < 0) return null; const d = Math.abs(i - j); return Math.min(d, 4 - d); }
  /* Setores que bateram o índice na fase: excesso médio positivo, venceu em pelo menos metade dos meses, amostra mínima. */
  function setoresDaFase(dados, mk, fase) {
    const pf = dados?.[mk]?.setores?.por_fase?.[fase]; if (!pf) return { indice: null, todos: [], fortes: [], fracos: [] };
    const todos = (pf.setores || []).filter((s) => fin(s.excesso) && s.meses >= AMOSTRA_MIN);
    const fortes = todos.filter((s) => s.excesso > 0 && s.bate_indice_pct >= 50).slice(0, 3);
    const fracos = todos.filter((s) => s.excesso < 0 && s.bate_indice_pct < 50).slice(-2).reverse();
    return { indice: pf.indice || null, todos, fortes, fracos };
  }
  /* As 7 métricas. Pontua 6 (o valor de mercado só aparece, não conta como qualidade). */
  const METRICAS = Object.freeze([
    ['roe', 'ROE', 1], ['roic', 'ROIC', 1], ['margem_liquida', 'Margem líquida', 1], ['margem_bruta', 'Margem bruta', 1],
    ['crescimento_receita', 'Crescimento da receita', 1], ['pl', 'P/L', -1],
  ]);
  function percentis(lista, campo, dir) {
    const vs = lista.map((e) => e[campo]).filter((v) => fin(v) && (campo !== 'pl' || v > 0)).sort((a, b) => a - b);
    return (v) => {
      if (!fin(v) || (campo === 'pl' && v <= 0) || vs.length < 5) return null;
      let lo = 0, hi = vs.length; while (lo < hi) { const m = (lo + hi) >> 1; if (vs[m] < v) lo = m + 1; else hi = m; }
      const p = lo / (vs.length - 1 || 1);
      return dir > 0 ? p : 1 - p;
    };
  }
  /* Ações dos setores fortes da fase, ordenadas pela média dos percentis das 6 métricas no próprio mercado. */
  function acoesDaFase(dados, mk, universo, { limite = 5 } = {}) {
    const a = atual(dados, mk); if (!a) return { fase: null, setores: [], acoes: [] };
    const { fortes } = setoresDaFase(dados, mk, a.fase);
    const merc = mk === 'eua' ? 'US' : 'BR';
    const base = (universo?.empresas || universo?.lista || (Array.isArray(universo) ? universo : [])).filter((e) => e && e.mercado === merc);
    const pct = Object.fromEntries(METRICAS.map(([c, , d]) => [c, percentis(base, c, d)]));
    const setorDe = new Map();
    for (const s of fortes) for (const tv of MAPA_SETOR[mk]?.[s.id] || []) if (!setorDe.has(tv)) setorDe.set(tv, s);
    const acoes = [];
    for (const e of base) {
      const s = setorDe.get(String(e.setor || '').trim()); if (!s) continue;
      const ps = METRICAS.map(([c]) => pct[c](e[c])).filter((p) => p != null);
      if (ps.length < 4) continue;
      acoes.push({
        ticker: e.ticker, nome: e.nome || e.empresa || e.ticker, setor_ciclo: s.nome, setor_id: s.id,
        nota: Math.round((ps.reduce((x, y) => x + y, 0) / ps.length) * 100), metricas_usadas: ps.length,
        valor_mercado: fin(e.market_cap_usd) ? e.market_cap_usd : fin(e.valor_mercado) ? e.valor_mercado : fin(e.valor_mercado_brl) ? e.valor_mercado_brl : null,
        pl: e.pl, margem_bruta: e.margem_bruta, margem_liquida: e.margem_liquida, crescimento_receita: e.crescimento_receita, roic: e.roic, roe: e.roe,
        prejuizo: fin(e.pl) && e.pl <= 0,
      });
    }
    acoes.sort((x, y) => y.nota - x.nota || y.metricas_usadas - x.metricas_usadas);
    return { fase: a, setores: fortes, acoes: acoes.slice(0, limite), candidatas: acoes.length, sem_mapa: fortes.filter((s) => !(MAPA_SETOR[mk]?.[s.id] || []).length).map((s) => s.nome) };
  }
  /* Contexto curto para a Áurea, o Cérebro central e a Máquina do Tempo. */
  function contexto(dados) {
    const out = {};
    for (const mk of Object.keys(MERCADOS)) {
      const a = atual(dados, mk); if (!a) continue;
      out[mk] = { fase: a.fase, nome: NOME[a.fase], mes: a.mes, meses_na_fase: a.meses_na_fase, antecedentes: dados[mk]?.antecedentes?.leitura || null, setores_fortes: setoresDaFase(dados, mk, a.fase).fortes.map((s) => s.nome) };
    }
    return out;
  }
  function frase(dados, mk) {
    const a = atual(dados, mk); if (!a) return null;
    const ant = dados[mk]?.antecedentes?.leitura;
    return `${MERCADOS[mk]}: ${NOME[a.fase]} (${REGRA[a.fase]}), dados até ${mesTxt(a.mes)}, há ${a.meses_na_fase} ${a.meses_na_fase === 1 ? 'mês' : 'meses'} nesta fase` + (ant ? `; indicadores antecedentes ${ant}.` : '.');
  }

  /* ---------- Perguntas no chat ---------- */
  function detectar(texto, opt) {
    if (opt && (opt.imagem || opt.debate || opt.dadosPrivados)) return null;
    const q = norm(texto).trim(); if (q.length < 6) return null;
    if (/^@\w+/.test(q) || /\b[a-z]{4}\d{1,2}\b/.test(q)) return null;
    const ciclo = /\bciclo (economico|de negocios|da economia)\b|\bfase (do|de) ciclo\b|\bfase da economia\b|\bfase do ciclo\b/.test(q);
    const economia = ciclo || /\b(o que|como) (a )?economia\b|\beconomia (do brasil|brasileira|americana|dos eua|dos estados unidos|global|esta|ta)\b|\b(recessao|desaceleracao economica)\b/.test(q);
    const setores = /\bsetor(es)?\b/.test(q) && (economia || /\b(agora|momento|hoje|fase|ciclo)\b/.test(q));
    const acoes = /\b(acoes|acao|empresas|papeis|ativos)\b/.test(q) && (ciclo || /\bfase\b/.test(q) || (economia && /\b(combin|encaix|favorec|indic)\w*/.test(q)));
    if (!economia && !setores && !acoes) return null;
    const eua = /\b(eua|estados unidos|america|americ\w*|s&p|nasdaq|fed)\b/.test(q), brasil = /\b(brasil\w*|ibov\w*|b3|selic|copom)\b/.test(q);
    const mercados = eua && !brasil ? ['eua'] : brasil && !eua ? ['brasil'] : ['brasil', 'eua'];
    return { tipo: acoes ? 'acoes' : setores ? 'setores' : 'economia', mercados };
  }
  /* v1652: o número "atual" de juros e inflação vem do módulo central (DiarioDados.macro), o mesmo de todas as telas.
   * EUA: faixa do Fed (FOMC) com o ponto médio; o fed funds mensal do arquivo fica como "efetiva, média do mês".
   * Brasil: Selic meta e IPCA 12 m do Banco Central. Sem o módulo, a linha do arquivo como antes. */
  function visaoUnica(mk, v) {
    try {
      const M = ((root && root.DiarioDados) || (typeof window !== 'undefined' ? window.DiarioDados : null))?.macro;
      if (!M || !v) return null;
      if (mk === 'eua' && v.id === 'juros') {
        const f = M.fed?.(); if (!f) return null;
        return `${MERCADOS[mk]} · Juros do Fed: faixa ${f.texto} (ponto médio ${br(f.meio ?? f.v, 3)}%)${fin(v.valor) ? `; efetiva, média do mês: ${br(v.valor, 2)}% em ${mesTxt(v.mes)}` : ''}.`;
      }
      if (mk === 'brasil' && (v.id === 'juros' || v.id === 'inflacao')) {
        const x = v.id === 'juros' ? M.selic?.() : M.ipca12?.(); if (!x || !fin(x.v)) return null;
        return `${MERCADOS[mk]} · ${v.nome}: ${br(x.v, 2)}%${x.data ? ` (${String(x.data).slice(0, 10)})` : ''}${fin(v.ha_12_meses) ? ` (há 12 meses: ${br(v.ha_12_meses, 2)}%)` : ''}.`;
      }
    } catch (e) { /* segue com a linha do arquivo */ }
    return null;
  }
  const FONTES_BASE = ['FRED (Federal Reserve de St. Louis)', 'Banco Central do Brasil (SGS)', 'B3 (índices setoriais)', 'Yahoo Finance (ETFs setoriais)'];
  const LIMITES = 'A fase usa os números revisados de hoje, e o passado pode parecer mais limpo do que foi na hora. Retorno médio por fase é frequência histórica, não promessa.';
  function linhaSetor(s) { return `${s.nome}: ${sinal(s.excesso, 2)} p.p. por mês contra o índice, venceu em ${s.bate_indice_pct}% de ${s.meses} meses${s.amostra_pequena ? ' (amostra pequena)' : ''}`; }
  function respostaEconomia(dados, mercados) {
    const ex = [], obs = [];
    for (const mk of mercados) {
      const f = frase(dados, mk); if (!f) { ex.push(`${MERCADOS[mk]}: sem fase calculada agora.`); continue; }
      ex.push(f);
      const m = dados[mk];
      for (const v of m.visao || []) ex.push(visaoUnica(mk, v) || `${MERCADOS[mk]} · ${v.nome}: ${br(v.valor, 2)}${v.unidade || ''} em ${mesTxt(v.mes)}${fin(v.ha_12_meses) ? ` (há 12 meses: ${br(v.ha_12_meses, 2)}${v.unidade || ''})` : ''}.`);
      const usados = m.atual?.componentes_usados, tot = m.atual?.componentes_total;
      if (fin(usados) && fin(tot) && usados < tot) obs.push(`${MERCADOS[mk]}: a fase usou ${usados} de ${tot} indicadores neste mês.`);
      const ant = m.antecedentes?.leitura;
      if (ant === 'caindo' && ['expansao', 'recuperacao'].includes(m.atual?.fase)) obs.push(`${MERCADOS[mk]}: os antecedentes estão caindo enquanto a atividade sobe; vale acompanhar se a fase vira desaceleração.`);
      if (ant === 'subindo' && ['contracao', 'desaceleracao'].includes(m.atual?.fase)) obs.push(`${MERCADOS[mk]}: os antecedentes já estão subindo com a atividade ainda caindo; vale acompanhar se a fase vira recuperação.`);
    }
    const nomes = mercados.map((mk) => atual(dados, mk) ? `${MERCADOS[mk]} em ${NOME[atual(dados, mk).fase]}` : null).filter(Boolean);
    return {
      titulo: 'Fase do ciclo econômico',
      resumo: nomes.length ? nomes.join(' e ') + '.' : 'Não consegui calcular a fase agora.',
      explicacao: [...ex, dados.metodo?.resumo || ''].filter(Boolean),
      contraponto: LIMITES,
      o_que_observar: obs.length ? obs : ['A próxima leitura muda quando saírem os dados do mês (emprego, indústria, varejo e atividade).'],
      fontes: FONTES_BASE,
    };
  }
  function respostaSetores(dados, mercados) {
    const ex = [], obs = [], resumo = [];
    for (const mk of mercados) {
      const a = atual(dados, mk); if (!a) { ex.push(`${MERCADOS[mk]}: sem fase calculada agora.`); continue; }
      const { indice, fortes, fracos, todos } = setoresDaFase(dados, mk, a.fase);
      const st = dados[mk].setores;
      ex.push(`${MERCADOS[mk]} em ${NOME[a.fase]} (dados até ${mesTxt(a.mes)}). Em meses dessa fase desde ${mesTxt(st?.periodo?.de)}, ${st?.indice || 'o índice'} subiu em média ${sinal(indice?.media, 2)}% por mês${indice?.meses ? ` (${indice.meses} meses)` : ''}.`);
      if (!todos.length) { ex.push(`${MERCADOS[mk]}: sem setores com pelo menos ${AMOSTRA_MIN} meses nessa fase.`); continue; }
      if (fortes.length) { ex.push(`Setores que mais bateram o índice:`); for (const s of fortes) ex.push('• ' + linhaSetor(s)); resumo.push(`${MERCADOS[mk]}: ${fortes.map((s) => s.nome).join(', ')}`); }
      else ex.push(`${MERCADOS[mk]}: nenhum setor bateu o índice com frequência nessa fase.`);
      if (fracos.length) { ex.push('Os que mais ficaram para trás:'); for (const s of fracos) ex.push('• ' + linhaSetor(s)); }
      obs.push(`${MERCADOS[mk]}: a fase é medida com ${st?.atraso_meses ?? ATRASO} meses de atraso, porque os dados saem depois.`);
    }
    return {
      titulo: 'Setores na fase atual do ciclo',
      resumo: resumo.length ? resumo.join(' · ') + '.' : 'Não há setores com histórico suficiente agora.',
      explicacao: ex, contraponto: LIMITES, o_que_observar: obs, fontes: FONTES_BASE,
    };
  }
  function fmtCap(v, mk) { if (!fin(v)) return '—'; const s = mk === 'eua' ? 'US$' : 'R$'; return v >= 1e12 ? `${s} ${br(v / 1e12, 1)} tri` : v >= 1e9 ? `${s} ${br(v / 1e9, 1)} bi` : `${s} ${br(v / 1e6, 0)} mi`; }
  function respostaAcoes(dados, mercados, universo) {
    const ex = [], obs = [], resumo = [], tickers = [];
    for (const mk of mercados) {
      const r = acoesDaFase(dados, mk, universo);
      if (!r.fase) { ex.push(`${MERCADOS[mk]}: sem fase calculada agora.`); continue; }
      ex.push(`${MERCADOS[mk]} em ${NOME[r.fase.fase]}. Setores que mais bateram o índice nessa fase: ${r.setores.map((s) => s.nome).join(', ') || 'nenhum com frequência'}.`);
      if (r.sem_mapa?.length) obs.push(`${MERCADOS[mk]}: ${r.sem_mapa.join(', ')} não tem correspondência direta no Research.`);
      if (!r.acoes.length) { ex.push(`${MERCADOS[mk]}: nenhuma ação desses setores tem pelo menos 4 das 6 métricas no Research agora.`); continue; }
      ex.push(`Melhores desses setores pelas métricas (de ${r.candidatas} com dados):`);
      for (const e of r.acoes) {
        ex.push(`• ${e.ticker} (${e.setor_ciclo}), nota ${e.nota}/100: valor de mercado ${fmtCap(e.valor_mercado, mk)}, P/L ${br(e.pl)}${e.prejuizo ? ' (prejuízo)' : ''}, margem bruta ${br(e.margem_bruta)}%, margem líquida ${br(e.margem_liquida)}%, receita ${sinal(e.crescimento_receita)}%, ROIC ${br(e.roic)}%, ROE ${br(e.roe)}%.`);
        tickers.push(e.ticker);
      }
      resumo.push(`${MERCADOS[mk]}: ${r.acoes.map((e) => e.ticker).join(', ')}`);
    }
    obs.push('A nota é a posição média da ação no próprio mercado em ROE, ROIC, margem bruta, margem líquida, crescimento da receita e P/L (menor é melhor). Não olha preço nem tendência.');
    return {
      titulo: 'Ações que combinam com a fase do ciclo',
      resumo: resumo.length ? resumo.join(' · ') + '.' : 'Não encontrei ações com dados suficientes agora.',
      explicacao: ex,
      contraponto: 'Estar num setor que foi bem nessa fase no passado não garante alta agora. ' + LIMITES,
      o_que_observar: obs,
      fontes: [...FONTES_BASE, 'Research do app (CVM, SEC e TradingView)'],
      tickers,
    };
  }
  async function responder(pergunta, { signal, universo } = {}) {
    const d = detectar(pergunta); if (!d) return null;
    const dados = await carregar({ signal });
    if (!dados) return { titulo: 'Fase do ciclo econômico', resumo: 'Não consegui baixar os dados do ciclo agora.', explicacao: [], contraponto: '', o_que_observar: [], fontes: [] };
    if (d.tipo === 'economia') return respostaEconomia(dados, d.mercados);
    if (d.tipo === 'setores') return respostaSetores(dados, d.mercados);
    let uni = universo;
    if (!uni) { try { uni = await root.DiarioAureaInvestigacao?.carregarUniversoReal?.(); } catch { uni = null; } }
    return respostaAcoes(dados, d.mercados, uni);
  }

  /* ---------- Ponte com o chat da Áurea ---------- */
  function ecoChat() { try { /* eslint-disable-next-line no-undef */ if (typeof ECO !== 'undefined' && ECO) return ECO; } catch {} return root.ECO || null; }
  function conectar() {
    const w = root;
    const atualFn = w.ecoPergunta;
    if (typeof atualFn !== 'function' || atualFn._ciclo1509) return;
    /* Entra por último, depois das pontes da investigação (v1407) e da memória histórica (v1450), para responder antes delas. */
    if (w.DiarioAureaInvestigacao && !atualFn._inv1407Wrapped) return;
    if (w.DiarioHistoricoUI && !atualFn._hist1450Wrapped) return;
    const original = atualFn;
    const wrapped = async function ecoPerguntaCicloV1509(e, opt) {
      const q = String((opt && opt.pergunta) || e || '').trim();
      if (!q || !detectar(q, opt)) return original.apply(this, arguments);
      const eco = ecoChat();
      if (!eco || eco.busy) return original.apply(this, arguments);
      eco.busy = 1; eco.err = ''; eco.rascunho = '';
      eco.rota = { id: 'dalio', tickers: [], motivo: 'Fase do ciclo econômico' };
      try { w.ecoPaint?.(); } catch {}
      try {
        const r = await responder(q);
        const { tickers = [], ...resposta } = r || {};
        eco.l.push({ id: Date.now().toString(36), q, em: new Date().toISOString(), r: resposta, por: 'dalio', modo: w.DiarioAureaUI?.modoConselho?.() || 'objetivo', motivo: 'Fase do ciclo econômico (FRED, Banco Central, B3 e Yahoo)', tickers, privado: false, livros: false });
        eco.l = eco.l.slice(-20);
        try { w.ecoSalva?.(); } catch {}
      } catch (err) {
        eco.err = 'Não consegui ler a fase do ciclo agora: ' + String(err?.message || err);
      } finally {
        eco.busy = 0; eco.rota = null;
        try { w.ecoPaint?.(); } catch {}
      }
    };
    /* Mantém as marcas das outras pontes para ninguém embrulhar duas vezes. */
    for (const k of Object.keys(original)) if (k.startsWith('_')) wrapped[k] = original[k];
    wrapped._ciclo1509 = true;
    w.ecoPergunta = wrapped;
  }
  const doc = root.document;
  if (doc && doc.addEventListener) {
    doc.addEventListener('DOMContentLoaded', () => { conectar(); setTimeout(conectar, 1200); });
    doc.addEventListener('diario:render', conectar);
  }

  return Object.freeze({ VERSAO, ATRASO, ORDEM, NOME, REGRA, MAPA_SETOR, METRICAS, carregar, atual, faseNaData, distancia, setoresDaFase, acoesDaFase, contexto, frase, detectar, responder, respostaEconomia, respostaSetores, respostaAcoes, conectar });
});
;
/* === src/shared/caixa-real-v1496.js === */
/* v1496 — Caixa real normalizado, cenários com TIR real e debate da tese na ficha do ativo.
 * 1) Ponte do FCO reportado até a geração de caixa real sem crescimento e o caixa real normalizado, linha a linha.
 *    Linhas que o balanço anual da CVM permite vêm preenchidas (fonte "dado" ou "calculado"); as específicas de cada
 *    empresa (compra e venda de frota, swaps, PDD, créditos tributários parados) ficam para você preencher. Nada inventado.
 * 2) Cenários com geração real por ano, probabilidade e choques pontuais; TIR real de cada um pelo valor de mercado,
 *    TIR esperada (fluxo ponderado pelas probabilidades), preço justo na TIR exigida e com margem, ao lado da NTN-B.
 * 3) Debate com os conselheiros que já existem: Graham defende, Munger é o cético, Helmer, Schwartz e Dalio são
 *    consultados e a Áurea julga. Os ajustes da juíza só entram quando você toca em "Aplicar".
 * Tudo fica no aparelho (localStorage por conta). Nada vai para o Supabase. Sem timers e sem polling. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioCaixaReal = api;
})(typeof globalThis === 'undefined' ? this : globalThis, function (w) {
  'use strict';
  const VERSAO = 1496;
  const BASE = 'https://diario-screeners-quant.lucianosilva43567.workers.dev';
  const FOCUS_URLS = ['https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/focus-ipca.json', './dados-publicos/focus-ipca.json'];
  const K = 'diario-caixa-real-v1496';
  /* v1501: taxas reais da NTN-B por vencimento, geradas em dias úteis pelo GitHub Actions (Tesouro Transparente). */
  const NTNB_URLS = ['https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/ntnb-tesouro.json', './dados-publicos/ntnb-tesouro.json'];
  const K_TESES = 'diario-teses-v873';
  const NTNB_ANOS_PADRAO = 10, NTNB_VELHO_DU = 5;
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[x]));
  const fmt = (v, c = 0) => (fin(v) ? v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }) : '—');
  const pct = (v, c = 1) => (fin(v) ? fmt(v, c) + '%' : '—');
  const sn = (v, c = 0) => (fin(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + fmt(Math.abs(v), c) : '—');
  const r2 = (v) => Math.round(v * 100) / 100;

  /* ---------------- ponte ---------------- */
  /* sinal: '-' a linha sempre reduz o caixa, '+' sempre soma, '±' entra como você digitar. */
  const LINHAS = Object.freeze([
    { key: 'fco', rotulo: 'FCO reportado', sinal: '±' },
    { key: 'capexFora', rotulo: '(−) Capex fora do ativo principal', sinal: '-' },
    { key: 'swaps', rotulo: '(−) Swaps e custo de captação fora do FCO', sinal: '-' },
    { key: 'compraVenda', rotulo: '(+) Compra − venda do ativo principal dentro do FCO', sinal: '±' },
    { key: 'deprec', rotulo: '(−) Depreciação do ativo principal', sinal: '-' },
    { key: 'repor', rotulo: '(−) Custo de repor o ativo já depreciado (imobilizado médio × IPCA)', sinal: '-' },
    { key: 'giroDev', rotulo: '(+) Capital de giro devolvido', sinal: '±' },
    { key: 'giroIpca', rotulo: '(−) Variação do capital de giro (capital de giro × IPCA)', sinal: '-' },
    { key: 'jurosIpca', rotulo: '(+) Parcela dos juros nominais que é só IPCA (dívida líquida × IPCA)', sinal: '+' },
    { key: 'pdd', rotulo: '(−) PDD recorrente que não vira caixa', sinal: '-' },
    { key: 'creditos', rotulo: '(−) Créditos tributários parados (PIS/Cofins e outros)', sinal: '-' },
    { key: 'outros', rotulo: '(−) Outros ajustes recorrentes', sinal: '-' },
  ]);
  const KEYS = LINHAS.map((l) => l.key);
  const ATE_SEM_CRESC = ['fco', 'capexFora', 'swaps', 'compraVenda', 'deprec', 'repor', 'giroDev', 'giroIpca'];
  const NORMALIZA = ['pdd', 'creditos', 'outros'];
  const linhaDe = (k) => LINHAS.find((l) => l.key === k);
  function sinalizar(key, v) {
    if (!fin(v)) return null;
    const s = linhaDe(key)?.sinal;
    return s === '-' ? -Math.abs(v) : s === '+' ? Math.abs(v) : v;
  }
  function numBR(s) {
    if (fin(s)) return s;
    let t = String(s ?? '').trim().replace(/[−–]/g, '-').replace(/\s|R\$|%/g, '');
    if (!t) return null;
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
    else if ((t.match(/\./g) || []).length > 1 || /^[-+]?\d{1,3}\.\d{3}$/.test(t)) t = t.replace(/\./g, ''); // 1.100 é mil e cem
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  }

  /* Valores automáticos do último exercício anual da CVM (reais → R$ milhões). ipca em % a.a. */
  function autoPonte(anos, ipca) {
    const out = { exercicio: null, valores: {}, ref: {} };
    const ys = Object.keys(anos || {}).filter((y) => fin(anos[y]?.fco)).map(Number).sort((a, b) => a - b);
    if (!ys.length) return out;
    const Y = ys[ys.length - 1], a = anos[Y] || {}, b = anos[Y - 1] || {};
    const M = (x) => (fin(x) ? x / 1e6 : null);
    const med = (k) => (fin(a[k]) && fin(b[k]) ? (a[k] + b[k]) / 2 : fin(a[k]) ? a[k] : null);
    const ip = fin(ipca) ? ipca / 100 : null;
    out.exercicio = Y;
    const V = out.valores;
    V.fco = { valor: M(a.fco), fonte: 'dado', nota: `DFC 6.01 do exercício ${Y} (CVM).` };
    V.capexFora = { valor: null, fonte: 'voce', nota: fin(a.capex) ? `No DFC 6.02 a aquisição de imobilizado e intangível foi R$ ${fmt(M(a.capex))} mi. Preencha só a parte que não é o ativo principal; se o ativo principal é comprado aí, deixe zero.` : 'Preencha se houver capex que não é o ativo principal.' };
    V.swaps = { valor: null, fonte: 'voce', nota: 'Swaps e custos de captação pagos fora do FCO, se houver.' };
    V.compraVenda = { valor: null, fonte: 'voce', nota: 'Locadoras e empresas que compram o ativo principal dentro do FCO: compra menos venda desse ativo.' };
    V.deprec = { valor: fin(a.da) ? -M(a.da) : null, fonte: fin(a.da) ? 'dado' : 'voce', nota: fin(a.da) ? `Depreciação, amortização e exaustão do DFC 6.01.01 (${Y}). Se só parte é do ativo principal, ajuste.` : 'Depreciação do ativo principal.' };
    const im = med('imob');
    V.repor = { valor: fin(im) && ip != null ? -M(im) * ip : null, fonte: fin(im) && ip != null ? 'calculado' : 'voce', nota: fin(im) ? `Imobilizado médio de R$ ${fmt(M(im))} mi (BPA 1.02.03) × IPCA.` : 'Imobilizado médio × IPCA.' };
    V.giroDev = { valor: fin(a.vgiro) ? -M(a.vgiro) : null, fonte: fin(a.vgiro) ? 'dado' : 'voce', nota: fin(a.vgiro) ? `Variação de ativos e passivos dentro do FCO (DFC 6.01.02, ${Y}), com o sinal trocado. Se a compra do ativo principal está nessa conta, desconte-a aqui.` : 'Capital de giro que o crescimento consumiu e que volta sem crescimento.' };
    const giro = (fin(a.receb) || fin(a.estoq)) ? ['receb', 'estoq'].reduce((s, k) => s + (med(k) || 0), 0) - (med('forn') || 0) : null;
    V.giroIpca = { valor: fin(giro) && ip != null ? -Math.max(0, M(giro)) * ip : null, fonte: fin(giro) && ip != null ? 'calculado' : 'voce', nota: fin(giro) ? `Capital de giro médio de R$ ${fmt(M(giro))} mi (contas a receber + estoques − fornecedores) × IPCA.` : 'Capital de giro × IPCA.' };
    const dl = fin(a.div) ? (fin(b.div) ? (a.div - (a.cx || 0) + b.div - (b.cx || 0)) / 2 : a.div - (a.cx || 0)) : null;
    V.jurosIpca = { valor: fin(dl) && ip != null ? Math.max(0, M(dl)) * ip : null, fonte: fin(dl) && ip != null ? 'calculado' : 'voce', nota: fin(dl) ? `Dívida líquida média de R$ ${fmt(M(dl))} mi (empréstimos − caixa) × IPCA.` : 'Dívida líquida × IPCA.' };
    V.pdd = { valor: null, fonte: 'voce', nota: 'Perda com clientes que entra no resultado todo ano e não volta como caixa.' };
    V.creditos = { valor: null, fonte: 'voce', nota: 'Créditos de PIS/Cofins e outros que a empresa acumula e não consegue usar.' };
    V.outros = { valor: null, fonte: 'voce', nota: 'Qualquer outro ajuste recorrente que não vira caixa.' };
    out.ref = { capex: M(a.capex), dividaLiquida: fin(a.div) ? M(a.div - (a.cx || 0)) : null, acoes: fin(a.acoes) ? a.acoes : null };
    return out;
  }
  /* Suas edições (ou um ajuste aplicado do debate) por cima do automático. */
  function combinar(auto, ed) {
    const V = {};
    for (const l of LINHAS) {
      const base = auto?.valores?.[l.key] || { valor: null, fonte: 'voce', nota: '' };
      const e = ed?.[l.key];
      V[l.key] = e && (e.valor === null || fin(e.valor))
        ? { valor: e.valor, fonte: e.fonte === 'debate' ? 'debate' : 'voce', nota: base.nota, porque: e.porque || '', auto: base.valor }
        : { ...base, auto: base.valor };
    }
    return V;
  }
  function calcularPonte(V) {
    const itens = LINHAS.map((l) => ({ key: l.key, linha: l.rotulo, valor: fin(V?.[l.key]?.valor) ? sinalizar(l.key, V[l.key].valor) : null, fonte: V?.[l.key]?.fonte || 'voce' }));
    const soma = (ks) => itens.filter((i) => ks.includes(i.key)).reduce((s, i) => s + (i.valor || 0), 0);
    const semCrescimento = soma(ATE_SEM_CRESC);
    const real = semCrescimento + soma(['jurosIpca']);
    const normalizado = real + soma(NORMALIZA);
    return { itens, semCrescimento: r2(semCrescimento), real: r2(real), normalizado: r2(normalizado), vazias: itens.filter((i) => i.valor == null).map((i) => i.key) };
  }

  /* ---------------- cenários, TIR e preço justo ---------------- */
  function lerChoques(s) {
    if (Array.isArray(s)) return s.filter((x) => Number.isInteger(x?.ano) && fin(x?.valor));
    return String(s || '').split(/[;\n]+/).flatMap((p) => {
      const m = p.match(/(\d{4})\s*[:=]\s*([−\-+]?[\d.,]+)/);
      if (!m) return [];
      const v = numBR(m[2]);
      return fin(v) ? [{ ano: Number(m[1]), valor: v }] : [];
    });
  }
  const textoChoques = (cs) => (cs || []).map((c) => `${c.ano}: ${fmt(c.valor)}`).join('; ');
  /* Fluxo real ao acionista: geração do cenário todo ano (perpetuidade sem crescimento), mais os choques pontuais
   * no ano em que acontecem. anoBase é o ano corrente: um choque em anoBase+1 cai no ano 1. */
  function fluxo(c, anoBase) {
    const ch = lerChoques(c?.choques).filter((x) => x.ano > anoBase);
    const H = Math.max(1, ...ch.map((x) => x.ano - anoBase));
    const anual = Array.from({ length: H }, () => c.geracao);
    for (const x of ch) anual[x.ano - anoBase - 1] += x.valor;
    return { anual, terminal: c.geracao };
  }
  function vp(fl, r) {
    let s = 0;
    for (let t = 0; t < fl.anual.length; t++) s += fl.anual[t] / Math.pow(1 + r, t + 1);
    return s + fl.terminal / r / Math.pow(1 + r, fl.anual.length);
  }
  /* TIR real em % a.a.: taxa que iguala o valor presente do fluxo ao valor de mercado. */
  function tir(fl, vm) {
    if (!fin(vm) || vm <= 0 || !fl || !fin(fl.terminal) || fl.terminal <= 0) return null;
    let lo = 0.0001, hi = 5;
    if (vp(fl, lo) < vm) return null;
    if (vp(fl, hi) > vm) return null;
    for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (vp(fl, m) > vm) lo = m; else hi = m; }
    return r2(((lo + hi) / 2) * 100);
  }
  function ponderado(cens, anoBase) {
    const ok = (cens || []).filter((c) => fin(c.geracao) && fin(c.prob) && c.prob > 0);
    const tot = ok.reduce((s, c) => s + c.prob, 0);
    if (!ok.length || tot <= 0) return null;
    const fls = ok.map((c) => ({ p: c.prob / tot, f: fluxo(c, anoBase) }));
    const H = Math.max(...fls.map((x) => x.f.anual.length));
    const anual = Array.from({ length: H }, (_, t) => fls.reduce((s, x) => s + x.p * (x.f.anual[t] ?? x.f.terminal), 0));
    return { anual, terminal: fls.reduce((s, x) => s + x.p * x.f.terminal, 0), somaProb: tot, geracaoMedia: r2(ok.reduce((s, c) => s + c.prob * c.geracao, 0) / tot) };
  }
  /* Valor do patrimônio (R$ mi) e preço por ação que entregam a TIR exigida k (% a.a. real). */
  function precoJusto(fl, k, acoes) {
    if (!fl || !fin(k) || k <= 0 || !fin(fl.terminal) || fl.terminal <= 0) return null;
    const v = vp(fl, k / 100);
    if (!fin(v) || v <= 0) return null;
    return { valor: r2(v), preco: fin(acoes) && acoes > 0 ? r2((v * 1e6) / acoes) : null };
  }
  function resultado(est) {
    const { cenarios = [], par = {}, anoBase } = est;
    const vm = fin(par.valorMercado) ? par.valorMercado : fin(par.preco) && fin(par.acoes) ? (par.preco * par.acoes) / 1e6 : null;
    const cens = cenarios.map((c) => ({ ...c, tir: fin(c.geracao) ? tir(fluxo(c, anoBase), vm) : null }));
    const pd = ponderado(cenarios, anoBase);
    const esperada = pd ? tir(pd, vm) : null;
    const k = par.tirExigida, mg = fin(par.margem) ? par.margem : 2;
    return {
      valorMercado: fin(vm) ? r2(vm) : null, cenarios: cens, somaProb: pd?.somaProb ?? 0, geracaoMedia: pd?.geracaoMedia ?? null, tirEsperada: esperada,
      premioNtnb: fin(esperada) && fin(par.ntnb) ? r2(esperada - par.ntnb) : null,
      justo: pd && fin(k) ? precoJusto(pd, k, par.acoes) : null,
      justoMargem: pd && fin(k) ? precoJusto(pd, k + mg, par.acoes) : null, margem: mg,
    };
  }

  /* ---------------- guarda local (por conta) ---------------- */
  function uid() { try { /* eslint-disable-next-line no-undef */ const s = (typeof SESS !== 'undefined' && SESS) || w.SESS; return String(s?.uid || s?.user?.id || 'local'); } catch { return 'local'; } }
  function token() { try { /* eslint-disable-next-line no-undef */ const s = (typeof SESS !== 'undefined' && SESS) || w.SESS; return String(s?.at || s?.access_token || ''); } catch { return ''; } }
  const chave = () => K + ':' + uid();
  function lerTudo() { try { const j = JSON.parse(w.localStorage?.getItem(chave()) || '{}'); return j && j.t ? j : { v: 1, t: {} }; } catch { return { v: 1, t: {} }; } }
  function ler(tk) { return lerTudo().t[tk] || { ed: {}, par: {}, cen: null, deb: [] }; }
  function gravar(tk, d) {
    try {
      const all = lerTudo(); d.em = new Date().toISOString(); d.deb = (d.deb || []).slice(0, 12); all.t[tk] = d;
      const ks = Object.keys(all.t).sort((a, b) => String(all.t[b].em).localeCompare(String(all.t[a].em)));
      for (const x of ks.slice(30)) delete all.t[x];
      w.localStorage?.setItem(chave(), JSON.stringify(all));
      return true;
    } catch { return false; }
  }

  /* ---------------- dados (Cloudflare e arquivo público) ---------------- */
  const memo = new Map();
  async function historico(tk, signal) {
    if (memo.has('h:' + tk)) return memo.get('h:' + tk);
    const r = await fetch(BASE + '/v1/cvm-historico?ticker=' + encodeURIComponent(tk), { signal, credentials: 'omit' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw Error(j.error || 'HTTP ' + r.status);
    memo.set('h:' + tk, j); return j;
  }
  async function ipcaFocus(ano, signal) {
    if (memo.has('ipca:' + ano)) return memo.get('ipca:' + ano);
    for (const u of FOCUS_URLS) {
      try {
        const r = await fetch(u, { signal, credentials: 'omit' }); if (!r.ok) continue;
        const j = await r.json(); const s = j?.series?.[String(ano)];
        const ult = Array.isArray(s) && s.length ? s[s.length - 1] : null;
        if (ult && fin(ult.v)) { const out = { valor: ult.v, data: ult.d, fonte: `Focus (BCB): IPCA esperado para ${ano}` }; memo.set('ipca:' + ano, out); return out; }
      } catch (e) { if (signal?.aborted) throw e; }
    }
    const mf = typeof w.DiarioMacroFiscal === 'function' ? w.DiarioMacroFiscal() : w.DiarioMacroFiscal;
    const v = Number(mf?.brasil?.ipca_12m?.valor);
    return Number.isFinite(v) && v > 0 ? { valor: v, data: mf.brasil.ipca_12m.data || '', fonte: 'IPCA acumulado em 12 meses' } : null;
  }
  function ntnbApp() {
    const mf = typeof w.DiarioMacroFiscal === 'function' ? w.DiarioMacroFiscal() : w.DiarioMacroFiscal;
    const v = Number(mf?.brasil?.ntnb_real?.valor);
    return Number.isFinite(v) && v > 0 ? v : null;
  }

  /* ---------------- NTN-B do Tesouro (v1501) ---------------- */
  async function ntnbTesouro(signal) {
    if (memo.has('ntnb')) return memo.get('ntnb');
    for (const u of NTNB_URLS) {
      try {
        const r = await fetch(u, { signal, credentials: 'omit' }); if (!r.ok) continue;
        const j = await r.json();
        if (j && /^\d{4}-\d{2}-\d{2}$/.test(String(j.dataBase)) && Array.isArray(j.titulos) && j.titulos.length) { memo.set('ntnb', j); return j; }
      } catch (e) { if (signal?.aborted) throw e; }
    }
    return null;
  }
  /* Horizonte escrito na tese ("12 meses", "3 anos", "até 2030", "5a") em anos; null se não der para ler. */
  function horizonteAnos(txt, hoje) {
    const t = String(txt ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (!t.trim()) return null;
    const ano0 = (hoje instanceof Date ? hoje : new Date()).getFullYear();
    let m = t.match(/\b(20\d{2})\b/); if (m && +m[1] > ano0) return +m[1] - ano0;
    m = t.match(/(\d+(?:[.,]\d+)?)\s*(?:anos?|a)\b/); if (m) { const v = Number(m[1].replace(',', '.')); if (v > 0) return v; }
    m = t.match(/(\d+)\s*(?:mes(?:es)?|m)\b/); if (m && +m[1] > 0) return +m[1] / 12;
    return null;
  }
  /* Tese do ativo guardada no aparelho (Research › Teses): a ativa mais recente. */
  function teseDe(tk) {
    try {
      const l = JSON.parse(w.localStorage?.getItem(K_TESES) || '[]');
      const minhas = (Array.isArray(l) ? l : []).filter((x) => String(x?.tk || '').toUpperCase() === String(tk).toUpperCase());
      const ativas = minhas.filter((x) => !x.status || x.status === 'ativa');
      return (ativas.length ? ativas : []).sort((a, b) => String(b.atualizada || '').localeCompare(String(a.atualizada || '')))[0] || null;
    } catch { return null; }
  }
  const somaAnos = (iso, anos) => { const d = new Date(iso + 'T12:00:00Z'); return new Date(d.getTime() + anos * 365.25 * 864e5); };
  /* Vencimento mais perto do horizonte (a partir da data do dado). Empate: a NTN-B com juros semestrais. */
  function escolherNtnb(dado, anos) {
    const base = String(dado?.dataBase || '');
    const lista = (dado?.titulos || []).filter((t) => t && /^\d{4}-\d{2}-\d{2}$/.test(String(t.vencimento)) && t.vencimento > base && (fin(t.taxaCompra) || fin(t.taxaVenda)));
    if (!base || !lista.length) return null;
    const pedido = fin(anos) && anos > 0, h = pedido ? anos : NTNB_ANOS_PADRAO, alvo = somaAnos(base, h).getTime();
    const dist = (t) => Math.abs(new Date(t.vencimento + 'T12:00:00Z').getTime() - alvo);
    const melhor = lista.slice().sort((a, b) => dist(a) - dist(b) || (a.codigo === 'NTN-B' ? -1 : 0) - (b.codigo === 'NTN-B' ? -1 : 0))[0];
    const compra = fin(melhor.taxaCompra);
    return {
      taxa: compra ? melhor.taxaCompra : melhor.taxaVenda, tipoTaxa: compra ? 'compra' : 'venda',
      titulo: melhor.titulo || 'Tesouro IPCA+', codigo: melhor.codigo || 'NTN-B', vencimento: melhor.vencimento,
      dataBase: base, anosAlvo: h, peloHorizonte: pedido, fonte: dado.fonte || 'Tesouro Transparente',
    };
  }
  const isoDia = (d) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  function hojeSP(agora) {
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora); } catch { return isoDia(agora); }
  }
  /* Dias úteis da B3 depois da data do dado até hoje (calendário do app quando houver; senão, seg. a sex.). */
  function diasUteisDesde(iso, agora, ehUtil) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso))) return null;
    const fim = hojeSP(agora instanceof Date ? agora : new Date(agora ?? Date.now()));
    const util = ehUtil || ((dia) => {
      try { const v = w.DiarioSessoes?.tradingDay?.('B3', dia); if (v === true || v === false) return v; } catch {}
      const g = new Date(dia + 'T12:00:00Z').getUTCDay(); return g !== 0 && g !== 6;
    });
    let n = 0, d = new Date(iso + 'T12:00:00Z');
    for (let i = 0; i < 400; i++) { d = new Date(d.getTime() + 864e5); const s = isoDia(d); if (s > fim) break; if (util(s)) n++; }
    return n;
  }
  /* Taxa usada: a que você digitou vence; senão a do Tesouro; senão a que o app já tinha (Termômetro fiscal). */
  function ntnbParametro(digitada, dado, anos, agora) {
    const auto = escolherNtnb(dado, anos);
    if (auto) { auto.diasUteis = diasUteisDesde(auto.dataBase, agora); auto.velho = fin(auto.diasUteis) && auto.diasUteis > NTNB_VELHO_DU; }
    if (fin(digitada)) return { valor: digitada, fonte: 'digitado', auto };
    if (auto && fin(auto.taxa)) return { valor: auto.taxa, fonte: 'tesouro', auto };
    const app = ntnbApp();
    return fin(app) ? { valor: app, fonte: 'app', auto: null } : { valor: null, fonte: '', auto: null };
  }
  /* v1498: o preço segue a mesma ordem do app (Profit primeiro). Com a bolsa fechada a barra pode não ter o
   * ativo; aí vale o Preço único (rota de cotações do Cloudflare, que dá o último fechamento). */
  /* v1652: preço único primeiro (DiarioPreco, o mesmo de todas as telas); antes dele só o Profit vivo da ponte
   * (≤ 3 min, a mesma janela do preço único). TRM.melhorPx fica de reserva (futuros, moedas). */
  function precoAgora(tk) {
    try { const pf = w.TRM?.profitDe?.(tk); if (pf && pf.px > 0 && Date.now() - (pf.up || 0) < 18e4) return { px: +pf.px, fonte: 'Profit' }; } catch {}
    try { const q = w.DiarioPreco?.get?.(tk); if (q && q.px > 0) return { px: q.px, fonte: q.fonte || q.src || '' }; } catch {}
    try { const q = w.TRM?.melhorPx?.(tk); if (q && q.px > 0) return { px: q.px, fonte: q.fonte || '' }; } catch {}
    return null;
  }
  /* Sem preço na hora, pede uma leitura ao Preço único; espera no máximo o balanço chegar (sem timer). */
  async function precoBuscado(tk, ate) {
    const ja = precoAgora(tk); if (ja || !w.DiarioPreco?.buscar) return ja;
    try { await Promise.race([w.DiarioPreco.buscar(Date.now(), true), ate]); } catch {}
    return precoAgora(tk);
  }

  /* Monta o estado completo de um ativo: dados, suas edições e os resultados. */
  async function carregar(tk, signal) {
    const anoBase = new Date().getFullYear();
    const hp = historico(tk, signal);
    const ntp = ntnbTesouro(signal).catch(() => null); // v1501: em paralelo com o balanço
    const [h, ip] = await Promise.all([hp, ipcaFocus(anoBase + 1, signal).catch(() => null), precoBuscado(tk, hp.catch(() => null))]);
    return montarEstado(tk, h, ip, anoBase, await ntp);
  }
  function montarEstado(tk, h, ip, anoBase, nt) {
    const d = ler(tk), par0 = d.par || {};
    const ipca = fin(par0.ipca) ? par0.ipca : ip?.valor ?? null;
    const auto = autoPonte(h?.anos, ipca);
    const V = combinar(auto, d.ed);
    const ponte = calcularPonte(V);
    const q = precoAgora(tk);
    const tese = teseDe(tk), hz = horizonteAnos(tese?.horizonte);
    const nb = ntnbParametro(fin(par0.ntnb) ? par0.ntnb : null, nt === undefined ? memo.get('ntnb') || null : nt, hz);
    const par = {
      ipca, ipcaFonte: fin(par0.ipca) ? 'você' : ip?.fonte || '',
      ntnb: nb.valor, ntnbFonte: nb.fonte, ntnbAuto: nb.auto, ntnbHorizonte: tese?.horizonte && fin(hz) ? String(tese.horizonte).slice(0, 40) : '', tirExigida: fin(par0.tirExigida) ? par0.tirExigida : null, margem: fin(par0.margem) ? par0.margem : 2,
      preco: fin(par0.preco) ? par0.preco : q?.px ?? null, precoFonte: fin(par0.preco) ? 'você' : q?.fonte || '',
      acoes: fin(par0.acoes) ? par0.acoes : auto.ref.acoes, valorMercado: fin(par0.valorMercado) ? par0.valorMercado : null,
    };
    const cenarios = Array.isArray(d.cen) && d.cen.length ? d.cen : [{ nome: 'Base', geracao: ponte.normalizado, prob: 100, choques: [], nota: 'Caixa real normalizado da ponte.', auto: true }];
    if (cenarios.length === 1 && cenarios[0].auto) cenarios[0].geracao = ponte.normalizado;
    const est = { tk, nome: h?.nome || '', setor: h?.setor || '', anoBase, exercicio: auto.exercicio, V, ponte, par, cenarios, ref: auto.ref, deb: d.deb || [] };
    est.res = resultado(est);
    return est;
  }

  /* ---------------- debate ---------------- */
  function pedidoDebate(est, mensagem) {
    const ultimo = est.deb[0];
    const historico = ultimo ? [...(ultimo.mensagem ? [{ quem: 'voce', texto: ultimo.mensagem }] : []), { quem: 'juiza', texto: ultimo.resultado?.juiza?.conclusao || '' }] : [];
    return {
      tk: est.tk, empresa: est.nome, setor: est.setor, anoBase: est.anoBase,
      ponte: { itens: est.ponte.itens, semCrescimento: est.ponte.semCrescimento, real: est.ponte.real, normalizado: est.ponte.normalizado, exercicio: est.exercicio ? 'DFP ' + est.exercicio : '' },
      parametros: { ipca: est.par.ipca, ntnb: est.par.ntnb, tirExigida: est.par.tirExigida, margem: est.par.margem, valorMercado: est.res.valorMercado, preco: est.par.preco, acoes: est.par.acoes, dividaLiquida: est.ref.dividaLiquida },
      cenarios: est.res.cenarios.map((c) => ({ nome: c.nome, geracao: c.geracao, prob: c.prob, tir: c.tir, nota: c.nota || '', choques: lerChoques(c.choques) })),
      tirEsperada: est.res.tirEsperada, historico, mensagem: String(mensagem || '').trim().slice(0, 900),
    };
  }
  async function debater(est, mensagem, signal) {
    const tk = token();
    if (!tk) throw Error('Entre na sua conta para rodar o debate do Conselho.');
    const r = await fetch(BASE + '/v1/caixa-debate', { method: 'POST', credentials: 'omit', signal, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk }, body: JSON.stringify(pedidoDebate(est, mensagem)) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw Error(j.erro || 'O Conselho não respondeu agora (HTTP ' + r.status + ').');
    const d = ler(est.tk);
    d.deb = [{ em: new Date().toISOString(), mensagem: String(mensagem || '').trim().slice(0, 900), resultado: j.resultado, modelo: j.modelo || '', fallback: !!j.fallback_deterministico, aplicados: [], cenariosAplicados: false }, ...(d.deb || [])];
    gravar(est.tk, d);
    return d.deb[0];
  }
  /* Aplica um ajuste da juíza: vira a linha com fonte "debate" e o porquê fica gravado no histórico. */
  function aplicarAjuste(tk, i, j) {
    const d = ler(tk), deb = d.deb?.[i], a = deb?.resultado?.juiza?.ajustes?.[j];
    if (!a || !KEYS.includes(a.linha) || !fin(a.valor)) return false;
    d.ed = d.ed || {};
    d.ed[a.linha] = { valor: a.valor, fonte: 'debate', porque: a.porque || '', em: new Date().toISOString() };
    deb.aplicados = [...new Set([...(deb.aplicados || []), j])];
    return gravar(tk, d);
  }
  function aplicarCenarios(tk, i) {
    const d = ler(tk), deb = d.deb?.[i], cs = deb?.resultado?.juiza?.cenarios;
    if (!Array.isArray(cs) || !cs.length) return false;
    d.cen = cs.map((c) => ({ nome: c.nome, geracao: c.geracao, prob: c.prob, choques: lerChoques(c.choques), nota: c.nota || '', origem: 'debate' }));
    deb.cenariosAplicados = true;
    return gravar(tk, d);
  }

  /* ---------------- tela ---------------- */
  let cssOk = false, ctrl = null;
  function css() {
    const d = w.document; if (cssOk || !d?.head || !d.createElement) return; cssOk = true;
    const s = d.createElement('style');
    s.textContent = `
.cxr-ov{position:fixed;inset:0;z-index:2147483100;background:rgba(5,7,12,.72);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);display:flex;align-items:flex-end;justify-content:center}
.cxr{width:min(820px,100%);max-height:92vh;overflow:auto;overflow-x:clip;background:#0B0E15;border:1px solid #1E232E;border-radius:16px 16px 0 0;padding:16px 16px calc(16px + env(safe-area-inset-bottom));color:#E2E8F0;font-variant-numeric:tabular-nums;font-size:14px}
@media(min-width:860px){.cxr-ov{align-items:center}.cxr{border-radius:16px}}
.cxr h2{font-size:18px;margin:0}.cxr h3{font-size:13px;letter-spacing:.04em;text-transform:uppercase;color:#94A3B8;margin:18px 0 8px}
.cxr-top{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px}
.cxr-btn{min-height:40px;min-width:40px;padding:6px 12px;border-radius:10px;border:1px solid #1E232E;background:#0F1420;color:#F8FAFC;font-size:13px;cursor:pointer}.cxr-btn.cxr-pri{border-color:#93C5FD;color:#93C5FD}.cxr-btn[disabled]{opacity:.5;cursor:default}
.cxr-l{display:grid;grid-template-columns:minmax(0,1fr) 116px;gap:4px 8px;align-items:center;padding:6px 0;border-bottom:1px solid #1E232E}
.cxr-l label{font-size:13px;color:#CBD5E1;min-width:0}.cxr-l small{grid-column:1/-1;color:#64748B;font-size:12px;line-height:1.4}
.cxr input,.cxr textarea{min-height:40px;border-radius:10px;border:1px solid #1E232E;background:#0F1420;color:#F8FAFC;padding:0 10px;font-size:16px;font-variant-numeric:tabular-nums;width:100%;box-sizing:border-box}
.cxr textarea{padding:8px 10px;min-height:72px;resize:vertical}.cxr input[data-cxr-l]{text-align:right}
.cxr-tot{display:flex;justify-content:space-between;gap:8px;padding:8px 0;border-bottom:1px solid #334155;font-weight:600}.cxr-tot b{color:#F8FAFC}
.cxr-tag{display:inline-block;font-size:11px;padding:0 6px;border-radius:6px;border:1px solid #1E232E;color:#94A3B8;margin-left:6px;vertical-align:middle;font-weight:500}
.cxr-tag-dado{color:#93C5FD;border-color:#1E3A8A}.cxr-tag-calculado{color:#C4B5FD;border-color:#4C1D95}.cxr-tag-debate{color:#FDE68A;border-color:#78350F}.cxr-tag-ia{color:#FCA5A5;border-color:#7F1D1D}
.cxr-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}.cxr-kv{border:1px solid #1E232E;border-radius:12px;padding:8px 10px;background:#0F1420}.cxr-kv span{display:block;font-size:12px;color:#94A3B8}.cxr-kv b{font-size:16px}
.cxr-cen{border:1px solid #1E232E;border-radius:12px;padding:10px;margin:8px 0;background:#0F1420}.cxr-cen .cxr-grid{grid-template-columns:repeat(auto-fit,minmax(130px,1fr))}
.cxr-cen label{font-size:12px;color:#94A3B8;display:block}.cxr-acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.cxr-m{color:#94A3B8}.cxr-s{font-size:12px;color:#64748B;line-height:1.45}.cxr-g{color:#86EFAC}.cxr-r{color:#FCA5A5}
.cxr-fala{border-left:3px solid #1E3A8A;padding:6px 10px;margin:8px 0;background:#0F1420;border-radius:6px}.cxr-fala.cxr-cet{border-color:#7F1D1D}.cxr-fala.cxr-jz{border-color:#78350F}
.cxr-fala b{display:block;font-size:13px;margin-bottom:2px}.cxr-fala ul{margin:4px 0 0 16px;padding:0}
.cxr-aj{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 0;border-top:1px solid #1E232E}
.cxr-det{border-top:1px solid #1E232E}.cxr-det>summary{min-height:40px;display:flex;align-items:center;cursor:pointer;list-style:none;gap:8px}.cxr-det>summary::-webkit-details-marker{display:none}
.cxr-msg{color:#FDE68A;font-size:13px;min-height:18px}.cxr-velho{display:block;color:#FDE68A;font-size:12px;line-height:1.4;margin-top:2px}
.cxr-emb .fa-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:6px 12px}.cxr-emb .fa-kv{display:flex;justify-content:space-between;gap:8px;min-width:0;font-size:13px}
.cxr-emb .fa-kv b{color:inherit;text-align:right;white-space:nowrap}.cxr-emb .fa-kv span,.cxr-emb .fa-mut{color:inherit;opacity:.72}`;
    d.head.appendChild(s);
  }
  const tag = (f) => `<span class="cxr-tag cxr-tag-${esc(f)}">${esc({ dado: 'dado', calculado: 'calculado', voce: 'você', debate: 'debate', digitado: 'digitado' }[f] || f)}</span>`;
  const dataBR = (iso) => String(iso || '').slice(0, 10).split('-').reverse().join('/');
  const anoDe = (iso) => String(iso || '').slice(0, 4);
  /* v1501: de onde veio a NTN-B usada (Tesouro, digitada ou a do app), com o aviso de dado velho. */
  function ntnbAviso(a) {
    return a?.velho ? `<span class="cxr-velho" role="note">Dado velho: ${esc(dataBR(a.dataBase))}, há ${a.diasUteis} dias úteis. Confira a taxa de hoje no Tesouro.</span>` : '';
  }
  function ntnbNotaHtml(p) {
    const a = p.ntnbAuto;
    const desc = a ? `${esc(a.titulo)} ${esc(anoDe(a.vencimento))} (venc. ${esc(dataBR(a.vencimento))}), taxa de ${a.tipoTaxa}, dado de ${esc(dataBR(a.dataBase))} · Tesouro Transparente. ${a.peloHorizonte ? `Vencimento mais perto do horizonte da tese (${esc(p.ntnbHorizonte)}).` : 'Vencimento de cerca de 10 anos (sem horizonte na tese).'}` : '';
    if (p.ntnbFonte === 'digitado') return `${tag('digitado')} Vale a taxa que você digitou.${a && fin(a.taxa) ? ` No Tesouro: ${pct(a.taxa, 2)} (${esc(a.codigo)} ${esc(anoDe(a.vencimento))}, ${esc(dataBR(a.dataBase))}). <button type="button" class="cxr-btn" data-cxr-ntnb-auto="1" style="min-height:28px;padding:0 8px;font-size:12px">usar a do Tesouro</button>` : ''}`;
    if (p.ntnbFonte === 'tesouro') return `${tag('dado')} ${desc} ${ntnbAviso(a)}`;
    if (p.ntnbFonte === 'app') return `${tag('dado')} Taxa do Termômetro fiscal do app; o arquivo do Tesouro não chegou agora.`;
    return 'Digite a taxa real da NTN-B longa: o arquivo do Tesouro não chegou agora.';
  }
  const ntnbCurto = (p) => (p.ntnbFonte === 'tesouro' && p.ntnbAuto ? ` (venc. ${esc(anoDe(p.ntnbAuto.vencimento))})` : p.ntnbFonte === 'digitado' ? ' (digitado)' : '');
  const inp = (attr, v, lbl, ph = '') => `<input type="text" inputmode="decimal" ${attr} value="${fin(v) ? esc(fmt(v, Math.abs(v) < 100 && v % 1 ? 2 : 0)) : ''}" aria-label="${esc(lbl)}" placeholder="${esc(ph)}" autocomplete="off">`;

  function htmlFicha(tk, o) {
    css();
    const intro = `<p class="fa-mut" style="margin:0 0 8px">Do FCO reportado ao caixa real sem crescimento, cenários com TIR real e o debate do Conselho (Graham defende, Munger questiona, Áurea julga).</p>`;
    if (o?.aberto) return intro + `<div data-cxr-ficha="${esc(tk)}" data-cxr-aberto="1"><p class="fa-mut">Lendo o balanço anual…</p></div>`;
    return intro + `<div data-cxr-ficha="${esc(tk)}"><p class="fa-mut">Lendo o balanço anual…</p></div>
      <button type="button" class="cxr-btn cxr-pri" data-cxr-abrir="${esc(tk)}" style="min-height:40px;padding:6px 12px;border-radius:10px">Abrir ponte, cenários e debate</button>`;
  }
  function resumoHtml(est) {
    const r = est.res, ult = est.deb[0];
    return `<div class="fa-grid">
      <div class="fa-kv"><span>Caixa real normalizado</span><b>R$ ${fmt(est.ponte.normalizado)} mi/ano</b></div>
      <div class="fa-kv"><span>TIR real esperada</span><b>${pct(r.tirEsperada)}</b></div>
      <div class="fa-kv"><span>NTN-B real${ntnbCurto(est.par)}</span><b>${pct(est.par.ntnb, 2)}</b></div>
      ${fin(r.premioNtnb) ? `<div class="fa-kv"><span>Prêmio sobre a NTN-B</span><b>${sn(r.premioNtnb, 1)} p.p.</b></div>` : ''}
      ${r.justo?.preco ? `<div class="fa-kv"><span>Preço justo (${pct(est.par.tirExigida)})</span><b>${fmt(r.justo.preco, 2)}</b></div>` : ''}
    </div>${est.par.ntnbAuto?.velho && est.par.ntnbFonte === 'tesouro' ? `<p class="fa-mut" style="margin:6px 0">${ntnbAviso(est.par.ntnbAuto)}</p>` : ''}${est.ponte.vazias.length ? `<p class="fa-mut" style="margin:6px 0">${est.ponte.vazias.length} linha${est.ponte.vazias.length > 1 ? 's' : ''} da ponte para você preencher.</p>` : ''}${ult ? `<p class="fa-mut" style="margin:6px 0">Último debate (${esc(String(ult.em).slice(0, 10).split('-').reverse().join('/'))}): ${esc(String(ult.resultado?.juiza?.conclusao || '').slice(0, 180))}</p>` : ''}`;
  }
  async function pintarFicha(tk, body, sig) {
    const box = body?.querySelector?.('[data-fa-sec="caixareal"] [data-cxr-ficha]'); if (!box) return;
    return pintarCaixa(box, tk, sig);
  }
  /* v1497: a mesma seção no detalhe do ativo em Research › Rankings. data-cxr-init faz a tela
     de Rankings manter o resumo já pintado quando só a cotação muda. */
  function hidratar(root) {
    const boxes = root?.querySelectorAll?.('[data-fa-sec="caixareal"] [data-cxr-ficha]:not([data-cxr-init])') || [];
    for (const box of boxes) {
      const tk = box.getAttribute('data-cxr-ficha'); if (!tk) continue;
      box.setAttribute('data-cxr-init', '1');
      if (box.getAttribute('data-cxr-aberto')) montarAberto(box, tk); else pintarCaixa(box, tk).catch(() => {});
    }
  }
  async function pintarCaixa(box, tk, sig) {
    try {
      const est = await carregar(tk, sig);
      if (sig?.aborted) return;
      box.innerHTML = est.exercicio ? resumoHtml(est) : '<p class="fa-mut">Sem FCO no balanço anual da CVM para montar a ponte.</p>';
    } catch (e) {
      if (sig?.aborted) return;
      box.innerHTML = `<p class="fa-mut">${/Sem hist/.test(String(e?.message)) ? 'Sem balanço da CVM para ' + esc(tk) + ': a ponte vale para companhias abertas brasileiras.' : 'Balanço anual indisponível agora.'}</p>`;
    }
  }

  function ponteHtml(est) {
    const rows = LINHAS.map((l) => {
      const v = est.V[l.key];
      const tot = l.key === 'jurosIpca' ? `<div class="cxr-tot"><span>(=) Geração de caixa sem crescimento</span><b data-cxr-tot="semCrescimento">${sn(est.ponte.semCrescimento)}</b></div>` : l.key === 'pdd' ? `<div class="cxr-tot"><span>(=) Geração de caixa real sem crescimento</span><b data-cxr-tot="real">${sn(est.ponte.real)}</b></div>` : '';
      const nota = [v.nota, v.porque ? 'Ajuste do debate: ' + v.porque : ''].filter(Boolean).join(' ');
      const volta = (v.fonte === 'voce' || v.fonte === 'debate') && fin(v.auto) ? ` <button type="button" class="cxr-btn" data-cxr-volta="${l.key}" aria-label="Voltar ao valor do balanço" style="min-height:28px;padding:0 8px;font-size:12px">voltar ao balanço</button>` : '';
      return tot + `<div class="cxr-l"><label for="cxr-${l.key}">${esc(l.rotulo)}${tag(v.fonte)}</label>${inp(`id="cxr-${l.key}" data-cxr-l="${l.key}"`, fin(v.valor) ? sinalizar(l.key, v.valor) : null, l.rotulo, 'preencher')}<small>${esc(nota)}${volta}</small></div>`;
    }).join('');
    return rows + `<div class="cxr-tot"><span>(=) Caixa real normalizado</span><b data-cxr-tot="normalizado">${sn(est.ponte.normalizado)}</b></div>`;
  }
  function parHtml(est) {
    const p = est.par, r = est.res;
    const campo = (k, v, lbl, nota) => `<div><label class="cxr-s" for="cxr-p-${k}">${esc(lbl)}</label>${inp(`id="cxr-p-${k}" data-cxr-p="${k}"`, v, lbl)}<small class="cxr-s">${esc(nota || '')}</small></div>`;
    return `<div class="cxr-grid">
      ${campo('ipca', p.ipca, 'IPCA (% a.a.)', p.ipcaFonte)}
      <div><label class="cxr-s" for="cxr-p-ntnb">NTN-B real (% a.a.)</label>${inp('id="cxr-p-ntnb" data-cxr-p="ntnb"', p.ntnb, 'NTN-B real (% a.a.)', 'digite a taxa')}<small class="cxr-s" data-cxr-ntnb-info>${ntnbNotaHtml(p)}</small></div>
      ${campo('tirExigida', p.tirExigida, 'TIR real exigida (% a.a.)', 'Para o preço justo.')}
      ${campo('margem', p.margem, 'Margem de segurança (p.p.)', '')}
      ${campo('preco', p.preco, 'Preço da ação (R$)', p.precoFonte)}
      ${campo('acoes', p.acoes, 'Ações em circulação', est.exercicio ? 'CVM, ' + est.exercicio : '')}
    </div><p class="cxr-s">Valor de mercado: <b data-cxr-vm>R$ ${fmt(r.valorMercado)} mi</b>.</p>`;
  }
  function cenHtml(est) {
    return est.res.cenarios.map((c, i) => `<div class="cxr-cen" data-cxr-cen="${i}">
      <div class="cxr-grid">
        <div><label for="cxr-c${i}-nome">Cenário</label><input type="text" id="cxr-c${i}-nome" data-cxr-c="${i}" data-cxr-k="nome" value="${esc(c.nome)}" autocomplete="off"></div>
        <div><label for="cxr-c${i}-g">Geração real/ano (R$ mi)</label>${inp(`id="cxr-c${i}-g" data-cxr-c="${i}" data-cxr-k="geracao"`, c.geracao, 'Geração real por ano')}</div>
        <div><label for="cxr-c${i}-p">Probabilidade (%)</label>${inp(`id="cxr-c${i}-p" data-cxr-c="${i}" data-cxr-k="prob"`, c.prob, 'Probabilidade')}</div>
        <div><label>TIR real</label><b data-cxr-cen-tir="${i}" style="display:block;min-height:40px;line-height:40px">${pct(c.tir)}</b></div>
      </div>
      <label for="cxr-c${i}-ch" style="margin-top:6px">Choques pontuais (ano: R$ mi; separe com ;)</label><input type="text" id="cxr-c${i}-ch" data-cxr-c="${i}" data-cxr-k="choques" value="${esc(textoChoques(lerChoques(c.choques)))}" placeholder="2027: -1.100; 2028: -1.100" autocomplete="off">
      <label for="cxr-c${i}-n" style="margin-top:6px">Premissa</label><input type="text" id="cxr-c${i}-n" data-cxr-c="${i}" data-cxr-k="nota" value="${esc(c.nota || '')}" autocomplete="off">
      <div class="cxr-acts">${c.origem === 'debate' ? tag('debate') : ''}<button type="button" class="cxr-btn" data-cxr-cen-del="${i}">Tirar cenário</button></div>
    </div>`).join('') + `<div class="cxr-acts"><button type="button" class="cxr-btn" data-cxr-cen-add="1">Adicionar cenário</button></div>`;
  }
  function resHtml(est) {
    const r = est.res, p = est.par;
    const aviso = r.somaProb && Math.abs(r.somaProb - 100) > 0.5 ? `<p class="cxr-msg">As probabilidades somam ${fmt(r.somaProb, 1)}%: a TIR esperada usa os pesos proporcionais.</p>` : '';
    return `${aviso}<div class="cxr-grid">
      <div class="cxr-kv"><span>Geração média ponderada</span><b>R$ ${fmt(r.geracaoMedia)} mi</b></div>
      <div class="cxr-kv"><span>TIR real esperada</span><b>${pct(r.tirEsperada)}</b></div>
      <div class="cxr-kv"><span>NTN-B real${ntnbCurto(p)}</span><b>${pct(p.ntnb, 2)}</b>${p.ntnbFonte === 'tesouro' && p.ntnbAuto?.velho ? '<span class="cxr-velho">dado velho</span>' : ''}</div>
      <div class="cxr-kv"><span>Prêmio sobre a NTN-B</span><b class="${fin(r.premioNtnb) ? (r.premioNtnb >= 0 ? 'cxr-g' : 'cxr-r') : ''}">${fin(r.premioNtnb) ? sn(r.premioNtnb, 1) + ' p.p.' : '—'}</b></div>
      <div class="cxr-kv"><span>Preço justo na TIR exigida</span><b>${r.justo?.preco ? 'R$ ' + fmt(r.justo.preco, 2) : '—'}</b></div>
      <div class="cxr-kv"><span>Com ${fmt(r.margem, 1)} p.p. de margem</span><b>${r.justoMargem?.preco ? 'R$ ' + fmt(r.justoMargem.preco, 2) : '—'}</b></div>
    </div>
    <p class="cxr-s">TIR esperada é a TIR do fluxo médio ponderado pelas probabilidades (não a média das TIRs). Cada cenário é uma perpetuidade real sem crescimento a partir da geração anual, com os choques no ano indicado. ${fin(p.tirExigida) ? '' : 'Defina a TIR real exigida para ver o preço justo. '}Sem cenário de cauda: rolagem da dívida assumida. Não é recomendação de investimento.</p>`;
  }
  function debHtml(est) {
    const lista = est.deb.map((d, i) => {
      const R = d.resultado || {}, J = R.juiza || {};
      const fala = (o, cls, papel) => o ? `<div class="cxr-fala ${cls}"><b>${esc(papel)}: ${esc(o.especialista || '')}</b>${esc(o.texto || '')}${(o.pontos || []).length ? `<ul>${o.pontos.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div>` : '';
      const ajustes = (J.ajustes || []).map((a, j) => {
        const feito = (d.aplicados || []).includes(j);
        return `<div class="cxr-aj"><span>${esc(linhaDe(a.linha)?.rotulo || a.linha)}: <b>${sn(sinalizar(a.linha, a.valor))}</b><br><span class="cxr-s">${esc(a.porque || '')}</span></span>${feito ? '<span class="cxr-tag cxr-tag-debate">aplicado</span>' : `<button type="button" class="cxr-btn" data-cxr-aj="${i}:${j}">Aplicar</button>`}</div>`;
      }).join('');
      const cens = (J.cenarios || []).length ? `<div class="cxr-s" style="margin-top:6px">Cenários propostos: ${J.cenarios.map((c) => `${esc(c.nome)} R$ ${fmt(c.geracao)} mi (${fmt(c.prob, 0)}%)`).join('; ')}.</div><div class="cxr-acts">${d.cenariosAplicados ? '<span class="cxr-tag cxr-tag-debate">cenários aplicados</span>' : `<button type="button" class="cxr-btn" data-cxr-cens="${i}">Usar estes cenários</button>`}</div>` : '';
      return `<details class="cxr-det"${i === 0 ? ' open' : ''}><summary>${esc(String(d.em).slice(0, 16).replace('T', ' ').split(' ')[0].split('-').reverse().join('/'))} ${d.fallback ? '<span class="cxr-tag">sem IA</span>' : '<span class="cxr-tag cxr-tag-ia">INTERPRETAÇÃO DA IA</span>'}${d.mensagem ? ' · você: ' + esc(d.mensagem.slice(0, 60)) : ''}</summary>
        ${fala(R.defensor, '', 'Defensor')}${fala(R.cetico, 'cxr-cet', 'Cético')}
        ${(R.consultas || []).map((c) => `<div class="cxr-fala"><b>Consulta: ${esc(c.especialista)}</b>${esc(c.texto)}</div>`).join('')}
        ${R.resposta_a_voce ? `<div class="cxr-fala cxr-jz"><b>Resposta a você</b>${esc(R.resposta_a_voce)}</div>` : ''}
        <div class="cxr-fala cxr-jz"><b>Juíza: ${esc(J.especialista || 'Áurea')}</b>${esc(J.conclusao || '')}${(J.o_que_mudou || []).length ? `<ul>${J.o_que_mudou.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${(J.perguntas || []).length ? `<div class="cxr-s" style="margin-top:4px">${J.perguntas.map(esc).join(' ')}</div>` : ''}</div>
        ${ajustes}${cens}
      </details>`;
    }).join('');
    return `<label class="cxr-s" for="cxr-msg">Entre no debate (opcional): sua objeção ou pergunta para o Conselho</label>
      <textarea id="cxr-msg" data-cxr-msgin maxlength="900" placeholder="Ex.: a PDD de 150 por ano já está no FCO?"></textarea>
      <div class="cxr-acts"><button type="button" class="cxr-btn cxr-pri" data-cxr-debater="1">${est.deb.length ? 'Nova rodada do debate' : 'Rodar o debate'}</button></div>
      <p class="cxr-msg" data-cxr-aviso role="status"></p>
      ${lista || '<p class="cxr-s">Nenhum debate ainda. Graham defende a tese com a ponte, Munger procura o que conta duas vezes e a Áurea decide o que muda.</p>'}`;
  }
  function corpoHtml(est) {
    return `<h3>Ponte até o caixa real sem crescimento</h3><div data-cxr-ponte>${ponteHtml(est)}</div>
      <h3>Premissas</h3><div data-cxr-par>${parHtml(est)}</div>
      <h3>Cenários</h3><div data-cxr-cens-box>${cenHtml(est)}</div>
      <h3>TIR real e preço justo</h3><div data-cxr-res>${resHtml(est)}</div>
      <h3>Debate da tese</h3><div data-cxr-deb>${debHtml(est)}</div>
      <p class="cxr-s">Fonte: DFP anual da CVM (FCO, D&A, imobilizado, giro e dívida), Focus do BCB (IPCA), Tesouro Transparente (taxa da NTN-B) e o que você digitou. Linhas marcadas "você" e "debate" são premissas, não dados oficiais.</p>`;
  }
  function folhaHtml(est) {
    return `<div class="cxr" role="dialog" aria-modal="true" aria-labelledby="cxr-tit">
      <div class="cxr-top"><div><h2 id="cxr-tit">${esc(est.tk)} · caixa real e TIR</h2><div class="cxr-s">${esc(est.nome)}${est.exercicio ? ' · balanço anual ' + est.exercicio + ' (CVM), em R$ milhões' : ''}</div></div><button type="button" class="cxr-btn" data-cxr-fechar="1" aria-label="Fechar">Fechar</button></div>
      ${corpoHtml(est)}
    </div>`;
  }
  /* v1500: a ponte, os cenários e o debate abertos direto na sub-aba Caixa real, sem a tela por cima. */
  function abertoHtml(est) {
    return `<div class="cxr cxr-in"><div class="cxr-s">${esc(est.nome)}${est.exercicio ? ' · balanço anual ' + est.exercicio + ' (CVM), em R$ milhões' : ''}</div>${corpoHtml(est)}</div>`;
  }
  async function montarAberto(box, tk) {
    box._cxrCtrl?.abort();
    const c = new AbortController(); box._cxrCtrl = c;
    try {
      const est = await carregar(tk, c.signal);
      if (c.signal.aborted) return;
      if (!est.exercicio) { box._cxr = null; box.innerHTML = '<p class="fa-mut">Sem FCO no balanço anual da CVM para montar a ponte.</p>'; return; }
      box._cxr = est; box.innerHTML = abertoHtml(est);
    } catch (e) {
      if (c.signal.aborted) return;
      box._cxr = null;
      box.innerHTML = `<p class="fa-mut">${/Sem hist/.test(String(e?.message)) ? 'Sem balanço da CVM para ' + esc(tk) + ': a ponte vale para companhias abertas brasileiras.' : 'Balanço anual indisponível agora.'}</p>`;
    }
  }
  /* A tela em que o campo está: a folha por cima (.cxr-ov) ou a sub-aba aberta ([data-cxr-aberto]). */
  const raizDe = (el) => { const r = el?.closest?.('.cxr-ov,[data-cxr-aberto]'); return r && r._cxr ? r : null; };
  const sinalDe = (r) => (r?.classList?.contains('cxr-ov') ? ctrl?.signal : r?._cxrCtrl?.signal);

  function fechar() {
    const ov = w.document?.querySelector?.('.cxr-ov'), tinha = !!ov?._cxr; ctrl?.abort(); ctrl = null; ov?.remove();
    /* o resumo da ficha e dos Rankings passa a mostrar o que foi editado ou aplicado do debate */
    if (tinha) w.document?.querySelectorAll?.('[data-cxr-ficha]').forEach((b) => { const tk = b.getAttribute('data-cxr-ficha'); if (b.getAttribute('data-cxr-aberto')) montarAberto(b, tk); else pintarCaixa(b, tk).catch(() => {}); });
  }
  async function abrir(tk) {
    css(); fechar();
    const d = w.document; ctrl = new AbortController(); const sig = ctrl.signal;
    const ov = d.createElement('div'); ov.className = 'cxr-ov';
    ov.innerHTML = `<div class="cxr" role="dialog" aria-modal="true" aria-label="${esc(tk)} caixa real"><div class="cxr-top"><h2>${esc(tk)} · caixa real e TIR</h2><button type="button" class="cxr-btn" data-cxr-fechar="1" aria-label="Fechar">Fechar</button></div><p class="cxr-m">Lendo o balanço anual da CVM…</p></div>`;
    ov.addEventListener('click', (e) => { if (e.target === ov) fechar(); });
    d.body.appendChild(ov);
    try {
      ov._cxr = await carregar(tk, sig);
      if (sig.aborted) return;
      ov.innerHTML = folhaHtml(ov._cxr);
      ov.querySelector('[data-cxr-fechar]')?.focus?.();
    } catch (e) {
      if (sig.aborted) return;
      ov.querySelector('.cxr-m').textContent = /Sem hist/.test(String(e?.message)) ? `Sem balanço da CVM para ${tk}: a ponte vale para companhias abertas brasileiras.` : 'Balanço anual indisponível agora. Tente de novo em instantes.';
    }
  }
  /* Recalcula; sem "cheio" só troca os totais e resultados, e o foco fica no campo em que você está. */
  function refazer(r, cheio) {
    const est0 = r?._cxr; if (!est0) return;
    const h = memo.get('h:' + est0.tk), ip = memo.get('ipca:' + (est0.anoBase + 1)) || null;
    const est = r._cxr = montarEstado(est0.tk, h, ip, est0.anoBase);
    if (cheio) {
      if (r.classList.contains('cxr-ov')) {
        const box = r.querySelector('.cxr'), top = box?.scrollTop || 0;
        r.innerHTML = folhaHtml(est);
        const nb = r.querySelector('.cxr'); if (nb) nb.scrollTop = top;
      } else r.innerHTML = abertoHtml(est);
      return;
    }
    for (const k of ['semCrescimento', 'real', 'normalizado']) { const el = r.querySelector(`[data-cxr-tot="${k}"]`); if (el) el.textContent = sn(est.ponte[k]); }
    est.res.cenarios.forEach((c, i) => { const el = r.querySelector(`[data-cxr-cen-tir="${i}"]`); if (el) el.textContent = pct(c.tir); });
    const vm = r.querySelector('[data-cxr-vm]'); if (vm) vm.textContent = 'R$ ' + fmt(est.res.valorMercado) + ' mi';
    const ni = r.querySelector('[data-cxr-ntnb-info]'); if (ni) ni.innerHTML = ntnbNotaHtml(est.par);
    const nv = r.querySelector('[data-cxr-p="ntnb"]'); if (nv && (w.document?.activeElement !== nv || est.par.ntnbFonte !== 'digitado')) nv.value = fin(est.par.ntnb) ? fmt(est.par.ntnb, 2) : '';
    const res = r.querySelector('[data-cxr-res]'); if (res) res.innerHTML = resHtml(est);
  }
  function aviso(r, t) { const el = r?.querySelector?.('[data-cxr-aviso]'); if (el) el.textContent = t; }

  function aoMudar(el) {
    const r = raizDe(el); if (!r) return;
    const est = r._cxr, tk = est.tk, d = ler(tk);
    if (el.dataset.cxrL) {
      const k = el.dataset.cxrL, v = String(el.value).trim() === '' ? null : numBR(el.value);
      if (String(el.value).trim() !== '' && v == null) { aviso(r, 'Número inválido em ' + (linhaDe(k)?.rotulo || k) + '.'); return; }
      d.ed = d.ed || {}; d.ed[k] = { valor: v == null ? null : sinalizar(k, v), fonte: 'voce' };
      gravar(tk, d); refazer(r, false);
      const tg = el.closest('.cxr-l')?.querySelector('.cxr-tag'); if (tg) { tg.className = 'cxr-tag cxr-tag-voce'; tg.textContent = 'você'; }
      if (v != null) el.value = fmt(sinalizar(k, v), Math.abs(v) < 100 && v % 1 ? 2 : 0);
    } else if (el.dataset.cxrP) {
      const k = el.dataset.cxrP, v = String(el.value).trim() === '' ? null : numBR(el.value);
      d.par = d.par || {}; if (v == null) delete d.par[k]; else d.par[k] = v;
      gravar(tk, d); refazer(r, k === 'ipca');
    } else if (el.dataset.cxrC != null) {
      const i = Number(el.dataset.cxrC), k = el.dataset.cxrK;
      const cens = (Array.isArray(d.cen) && d.cen.length ? d.cen : est.cenarios.map((c) => ({ ...c }))).map((c) => ({ ...c, auto: false }));
      if (!cens[i]) return;
      if (k === 'nome' || k === 'nota') cens[i][k] = String(el.value).slice(0, k === 'nome' ? 40 : 200);
      else if (k === 'choques') cens[i].choques = lerChoques(el.value);
      else { const v = numBR(el.value); if (v == null) { aviso(r, 'Número inválido no cenário.'); return; } cens[i][k] = v; }
      d.cen = cens; gravar(tk, d); refazer(r, false);
    }
  }
  async function rodarDebate(btn) {
    const r = raizDe(btn); if (!r) return;
    const msg = r.querySelector('[data-cxr-msgin]')?.value || '', sig = sinalDe(r);
    btn.disabled = true; aviso(r, 'O Conselho está debatendo a ponte…');
    try { await debater(r._cxr, msg, sig); if (!r.isConnected) return; refazer(r, true); r.querySelector('[data-cxr-debater]')?.focus?.(); }
    catch (e) { if (!sig?.aborted) { aviso(r, String(e?.message || e)); btn.disabled = false; } }
  }

  if (w.document?.addEventListener) {
    w.document.addEventListener('click', (e) => {
      const el = e.target?.closest?.('[data-cxr-abrir],[data-cxr-fechar],[data-cxr-volta],[data-cxr-ntnb-auto],[data-cxr-cen-add],[data-cxr-cen-del],[data-cxr-debater],[data-cxr-aj],[data-cxr-cens]');
      if (!el) return;
      if (el.dataset.cxrAbrir) { e.preventDefault(); abrir(el.dataset.cxrAbrir); return; }
      if (el.dataset.cxrFechar) { fechar(); return; }
      const r = raizDe(el); if (!r) return;
      const est = r._cxr, tk = est.tk, d = ler(tk);
      if (el.dataset.cxrVolta) { if (d.ed) delete d.ed[el.dataset.cxrVolta]; gravar(tk, d); refazer(r, true); }
      else if (el.dataset.cxrNtnbAuto) { if (d.par) delete d.par.ntnb; gravar(tk, d); refazer(r, true); }
      else if (el.dataset.cxrCenAdd) { const c = (Array.isArray(d.cen) && d.cen.length ? d.cen : est.cenarios.map((x) => ({ ...x, auto: false }))); c.push({ nome: 'Cenário ' + (c.length + 1), geracao: est.ponte.normalizado, prob: 0, choques: [], nota: '' }); d.cen = c.slice(0, 8); gravar(tk, d); refazer(r, true); }
      else if (el.dataset.cxrCenDel != null) { const c = (Array.isArray(d.cen) && d.cen.length ? d.cen : est.cenarios.map((x) => ({ ...x, auto: false }))); c.splice(Number(el.dataset.cxrCenDel), 1); d.cen = c.length ? c : null; gravar(tk, d); refazer(r, true); }
      else if (el.dataset.cxrDebater) rodarDebate(el);
      else if (el.dataset.cxrAj) { const [i, j] = el.dataset.cxrAj.split(':').map(Number); if (aplicarAjuste(tk, i, j)) refazer(r, true); }
      else if (el.dataset.cxrCens != null) { if (aplicarCenarios(tk, Number(el.dataset.cxrCens))) refazer(r, true); }
    });
    w.document.addEventListener('change', (e) => { const el = e.target?.closest?.('.cxr [data-cxr-l],.cxr [data-cxr-p],.cxr [data-cxr-c]'); if (el) aoMudar(el); });
    w.document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && w.document.querySelector('.cxr-ov')) { e.stopPropagation(); fechar(); } }, true); // v1498: Esc fecha só esta tela, não a ficha por baixo
  }

  return Object.freeze({ VERSAO, LINHAS, KEYS, numBR, horizonteAnos, escolherNtnb, diasUteisDesde, ntnbParametro, ntnbNotaHtml, teseDe, sinalizar, autoPonte, combinar, calcularPonte, lerChoques, textoChoques, fluxo, tir, ponderado, precoJusto, resultado, montarEstado, pedidoDebate, aplicarAjuste, aplicarCenarios, ler, gravar, htmlFicha, pintarFicha, hidratar, folhaHtml, abertoHtml, resumoHtml, abrir, fechar, carregar });
});
;
/* === src/intelligence/jornal-editorial.js === */
/* v1451 — Jornal do Pregão 2.0: validação editorial, inteligência econômica, confronto com os dados,
 * prioridade, memória no Cérebro Central e distribuição pelo Telegram já existente.
 *
 * Regras (Luciano, projeto Jornal do Pregão 2.0):
 *  - Não inventa valores nem completa campo vazio: o que falta vira "indisponível" ou "não confirmado".
 *  - Não liga notícia a WIN, WDO, Ibovespa, dólar, Selic ou DI sem um mecanismo econômico escrito.
 *  - Separa o que a notícia diz, o que os dados do app mostram e o que não dá para concluir.
 *  - Trabalha numa CÓPIA da edição (a original e o arquivo de edições anteriores não mudam).
 *  - Telegram: reaproveita o bot e o chat já configurados no worker (nenhum token no aparelho).
 *  - Envio automático só com a edição aprovada e só se o usuário ligar; sem polling (roda em eventos).
 */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioJornalEditorial = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1451;
  const TG_API = 'https://diario-trader.lucianosilva43567.workers.dev';

  /* ---------- texto ---------- */
  const sem = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const limpa = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
  const PARADAS = new Set('para com sem por das dos que uma uns mais como sobre entre apos antes pelo pela ante hoje ontem diz dizem segundo apos ainda deve pode podem sera seria este esta esse essa isso seus suas the and for with from after amid over into will says said that this have has are was were its their than more'.split(' '));
  const tokens = (s) => new Set(sem(s).replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((x) => x.length >= 4 && !PARADAS.has(x)));
  function jaccard(a, b) {
    const A = tokens(a), B = tokens(b);
    if (!A.size || !B.size) return 0;
    let c = 0; for (const x of A) if (B.has(x)) c++;
    return c / Math.min(A.size, B.size);
  }
  const EN = /\b(the|of|to|and|in|for|on|with|as|after|amid|says|said|will|from|its|is|are|over|rates?|cuts?|hikes?|stocks?|shares?|bank|prices?|oil|week|year|record|falls?|rises?|jumps?|slips?|surges?)\b/g;
  const PT = /\b(de|do|da|dos|das|em|para|com|que|os|as|no|na|nos|nas|por|sobre|apos|alta|queda|juros|bolsa|dolar|governo|empresa|acoes)\b/g;
  function ehIngles(t) {
    const s = sem(t);
    const en = (s.match(EN) || []).length, pt = (s.match(PT) || []).length;
    return en >= 2 && en > pt;
  }
  const frases = (t) => String(t || '').split(/(?<=[.!?;])\s+|\n+/).map(limpa).filter(Boolean);
  const NUM = /[-+−]?\d+(?:[.,]\d+)*(?:\s?%|\s?(?:bi|mi|tri|bilh|milh|pontos|pts|bps|p\.p\.))?/g;
  const numerosDe = (t) => (String(t || '').match(NUM) || []).map((x) => x.replace(/\s/g, '').replace('−', '-')).filter((x) => /\d/.test(x) && !/^(19|20)\d\d$/.test(x));
  const COMUNS = new Set(['O', 'A', 'Os', 'As', 'Em', 'No', 'Na', 'Do', 'Da', 'De', 'Com', 'Para', 'Por', 'Após', 'Apos', 'Sobre', 'Entre', 'Brasil', 'EUA', 'China', 'Japão', 'Europa', 'Governo', 'Bolsa', 'Ibovespa', 'Dólar', 'Fed', 'BC', 'Banco', 'Central', 'Copom', 'Selic', 'Petróleo', 'Mercado', 'Mercados', 'Juros', 'The', 'Wall', 'Street', 'Ações', 'Empresas', 'Hoje', 'Reuters', 'Bloomberg']);
  /** Nomes próprios do título (pessoa, empresa, órgão) que não são palavras de mercado comuns. */
  function nomesProprios(t) {
    const out = [];
    const ps = String(t || '').replace(/[“”"'():,;!?]/g, ' ').split(/\s+/).filter(Boolean);
    // Título Em Maiúsculas Em Cada Palavra: não dá para separar nomes próprios com segurança.
    if (ps.length >= 4 && ps.filter((p) => /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(p)).length / ps.length > 0.6) return [];
    ps.forEach((p, i) => {
      const x = p.replace(/[.]+$/, '');
      if (x.length < 4 || COMUNS.has(x)) return;
      if (/^[A-ZÁÉÍÓÚÂÊÔÃÕÇ][a-záéíóúâêôãõç]+$/.test(x) && i > 0) out.push(x);
      else if (/^[A-Z]{4}\d{1,2}$/.test(x)) out.push(x);
    });
    return [...new Set(out)];
  }

  /* ---------- dados de mercado do próprio app (nada novo é coletado) ---------- */
  function cotacaoApp(k) {
    try {
      const md = w.DiarioMarketData;
      const q = md?.has?.(k) ? md.get(k) : null;
      if (q && Number.isFinite(+q.px)) return { k, px: +q.px, d1: q.d1 == null || q.d1 === '' ? null : +q.d1, fonte: q.fonte || q.source || 'cotações do app', em: q.horarioPreco || q.priceAt || null };
    } catch { /* sem dados */ }
    return null;
  }
  const CHAVES_COT = { dolar: ['BRL=X', 'WDO'], dxy: ['DX-Y.NYB'], ibov: ['^BVSP', 'WIN'], sp: ['^GSPC', 'ES=F'], nasdaq: ['^IXIC', 'NQ=F'], brent: ['BZ=F'], wti: ['CL=F'], ouro: ['GC=F'], minerio: ['TIO=F'], ewz: ['EWZ'], nikkei: ['^N225'], dax: ['^GDAXI'], hsi: ['^HSI'] };
  /** Cotação para um tema: primeiro a da própria edição (mesma hora), depois o cache do app. */
  function cotacaoTema(tema, ed, ctx = {}) {
    const lista = ed?.cotacoes || [];
    const RX = { dolar: /usd.?brl|d[oó]lar|wdo/i, dxy: /dxy/i, ibov: /ibov|win/i, sp: /s&p|spx|es1/i, nasdaq: /nasdaq|nq1/i, brent: /brent/i, wti: /wti/i, ouro: /ouro|gold/i, minerio: /min[eé]rio/i, ewz: /ewz/i, nikkei: /nikkei/i, dax: /dax/i, hsi: /hang|hsi/i };
    const r = lista.find((c) => RX[tema]?.test(String(c.k || '') + ' ' + String(c.n || '')));
    if (r && Number.isFinite(+r.px)) return { k: r.k || r.n, px: +r.px, d1: r.d1 == null ? null : +r.d1, fonte: 'cotações da edição', em: ed?.gerado || null };
    const ler = ctx.cotacao || cotacaoApp;
    // v1474: prefere a cotação da sessão corrente (ex.: futuro do S&P às 7h) e marca o fechamento anterior como tal.
    const E = w.DiarioEstadoMercado;
    let reserva = null;
    for (const k of CHAVES_COT[tema] || []) {
      const q = ler(k);
      if (!q) continue;
      let cl = null;
      try { cl = E?.classificar?.(k, { px: q.px, d1: q.d1, priceAt: q.em, fonte: q.fonte }); } catch { cl = null; }
      if (!cl) return q;
      const qq = { ...q, sessao: cl.sessao, rotulo: cl.rotulo, atual: cl.atual };
      if (cl.atual) return qq;
      if (!reserva && cl.usavelNarrativa !== false) reserva = qq;
    }
    return reserva;
  }

  /* ---------- direção afirmada no texto ---------- */
  const SOBE = /\b(sobe|subiu|subindo|alta|avanca|avancou|valoriza|valorizou|dispara|disparou|fortalece|fortaleceu|ganha|ganhou|rises?|rose|gains?|jumps?|surges?|climbs?|strengthens?|firmer)\b/;
  const CAI = /\b(cai|caiu|caindo|queda|recua|recuou|desvaloriza|desvalorizou|despenca|despencou|enfraquece|enfraqueceu|perde|perdeu|falls?|fell|drops?|slips?|slides?|weakens?|weaker|declines?)\b/;
  /** Direção do dólar dita numa frase: +1 / -1 / 0. "Real se valoriza" = dólar cai. Usa a moeda que é sujeito do verbo. */
  function direcaoDolar(fr) {
    const votos = [];
    for (const cl of sem(fr).split(/,|;|\s+e\s+|\s+mas\s+|\s+enquanto\s+/)) {
      const ms = SOBE.exec(cl), mc = CAI.exec(cl);
      if (!ms === !mc) continue;
      const v = ms || mc, dir = ms ? 1 : -1;
      const moedas = [];
      const re = /\b(dolar|dollar|usd|cambio|wdo|dxy|real|reais)\b/g; let m;
      while ((m = re.exec(cl))) moedas.push({ i: m.index, real: /^rea/.test(m[1]) });
      if (!moedas.length) continue;
      const antes = moedas.filter((x) => x.i < v.index);
      const suj = antes.length ? antes[antes.length - 1] : moedas[0];
      votos.push(suj.real ? -dir : dir);
    }
    if (!votos.length) return 0;
    const soma = votos.reduce((a, b) => a + b, 0);
    return soma > 0 ? 1 : soma < 0 ? -1 : 0;
  }
  /** O que a frase diz sobre o Fed: 'corte', 'alta' ou 'pausa'. */
  function sinalFed(fr) {
    const s = sem(fr);
    if (!/\b(fed|fomc|powell|federal reserve|banco central americano|bc americano)\b/.test(s)) return null;
    if (/\b(corte|cortes|cortar|reduzir os juros|reducao (dos|de) juros|afrouxamento|dovish|rate cuts?|cut rates)\b/.test(s) && !/\b(adia|adiar|adie|adiem|adiamento|posterga\w*|sem pressa|descarta|afasta|menos cortes)\b/.test(s)) return 'corte';
    if (/\b(alta de juros|elevar os juros|aperto|hawkish|rate hikes?|hike|subir os juros)\b/.test(s)) return 'alta';
    if (/\b(manter|manutencao|pausa|adia|adiar|adie|adiem|adiamento|posterga\w*|sem pressa|descarta|afasta|menos cortes|hold)\b/.test(s)) return 'pausa';
    return null;
  }

  /* ---------- inteligência econômica (regras do app; rotulada como interpretação) ---------- */
  const REGRAS = [
    { id: 'fed', re: /\b(fed|fomc|powell|treasur|juros americanos|juros nos eua|payroll|cpi|pce)\b/, tema: 'Juros nos EUA',
      mecanismo: 'Juros mais altos nos EUA atraem capital para títulos americanos e para o dólar; com isso, moedas emergentes como o real tendem a perder valor e o custo de capital sobe para empresas que dependem de crédito. Juros mais baixos fazem o caminho inverso.',
      setores: ['Bancos', 'Exportadoras', 'Empresas de crescimento'], ativos: [['Dólar (USD/BRL)', 'indireto', 'diferencial de juros e fluxo de capital'], ['DI futuro', 'indireto', 'juros externos puxam a curva local'], ['Ibovespa', 'potencial', 'fluxo estrangeiro e taxa de desconto']],
      positivos: 'Sinal de cortes tende a aliviar dólar e juros futuros e a favorecer ações domésticas.', negativos: 'Sinal de juros altos por mais tempo tende a pressionar real, DI e ações sensíveis a juros.', acompanhar: 'Treasuries de 2 e 10 anos, DXY, falas de dirigentes do Fed e o próximo dado de inflação americana.' },
    { id: 'selic', re: /\b(copom|selic|banco central|galipolo|focus|juros futuros|curva de juros)\b/, tema: 'Política monetária no Brasil',
      mecanismo: 'A Selic define o custo do crédito e a taxa de desconto dos ativos. Selic mais alta encarece financiamento e pesa sobre varejo, construção e empresas endividadas; ao mesmo tempo aumenta a atratividade do real pelo diferencial de juros.',
      setores: ['Varejo', 'Construção civil', 'Bancos', 'Empresas endividadas'], ativos: [['DI futuro', 'direto', 'expectativa para a Selic'], ['Dólar (USD/BRL)', 'indireto', 'diferencial de juros'], ['Ibovespa', 'indireto', 'taxa de desconto e crédito']],
      positivos: 'Sinal de cortes tende a favorecer setores ligados a crédito e consumo.', negativos: 'Sinal de alta ou de pausa longa tende a pressionar varejo, construção e small caps.', acompanhar: 'Ata e comunicado do Copom, Focus, IPCA e a curva de DI.' },
    { id: 'inflacao', re: /\b(ipca|inflacao|igp|precos ao consumidor|cpi|pce)\b/, tema: 'Inflação',
      mecanismo: 'Inflação acima do esperado eleva a chance de juros maiores por mais tempo; isso passa para a curva de juros e, por ela, para câmbio e bolsa.',
      setores: ['Varejo', 'Bancos', 'Consumo'], ativos: [['DI futuro', 'indireto', 'expectativa de juros'], ['Dólar (USD/BRL)', 'potencial', 'diferencial de juros']],
      positivos: 'Inflação abaixo do esperado tende a aliviar juros futuros.', negativos: 'Inflação acima do esperado tende a pressionar juros futuros e ações sensíveis a juros.', acompanhar: 'Núcleos de inflação, serviços e as projeções do Focus.' },
    { id: 'petroleo', re: /\b(petroleo|brent|wti|opep|opec|oil|combustive|gasolina|diesel)\b/, tema: 'Petróleo',
      mecanismo: 'O preço do petróleo muda a receita das petroleiras e o custo de combustível de aéreas, transportadoras e da economia; também entra na inflação pelos combustíveis.',
      setores: ['Petróleo e gás', 'Aéreas', 'Transporte', 'Químico'], ativos: [['PETR4', 'direto', 'receita com o preço do barril'], ['PRIO3', 'direto', 'receita com o preço do barril'], ['AZUL4', 'indireto', 'custo de querosene']],
      positivos: 'Petróleo em alta tende a favorecer petroleiras.', negativos: 'Petróleo em alta tende a pesar sobre aéreas, transporte e inflação.', acompanhar: 'Brent, decisões da Opep+, estoques nos EUA e política de preços da Petrobras.' },
    { id: 'minerio', re: /\b(minerio|iron ore|vale|siderurg|aco)\b/, tema: 'Minério e siderurgia',
      mecanismo: 'O minério de ferro define boa parte da receita da Vale e das siderúrgicas; a Vale tem peso relevante no Ibovespa, então o efeito pode chegar ao índice.',
      setores: ['Mineração', 'Siderurgia'], ativos: [['VALE3', 'direto', 'receita com o preço do minério'], ['Ibovespa', 'indireto', 'peso da Vale no índice']],
      positivos: 'Minério em alta tende a favorecer Vale e siderúrgicas.', negativos: 'Minério em queda tende a pesar sobre Vale e sobre o índice.', acompanhar: 'Minério em Dalian e Singapura e dados de aço e construção na China.' },
    { id: 'china', re: /\b(china|chines|pequim|beijing|yuan|pboc)\b/, tema: 'China',
      mecanismo: 'A China é a maior compradora de minério, soja e celulose do Brasil; sinais de demanda chinesa passam para os preços dessas commodities e para as empresas que as exportam.',
      setores: ['Mineração', 'Agronegócio', 'Papel e celulose'], ativos: [['VALE3', 'indireto', 'demanda por minério'], ['SUZB3', 'potencial', 'demanda por celulose'], ['Dólar (USD/BRL)', 'potencial', 'termos de troca']],
      positivos: 'Estímulo ou dados fortes na China tendem a favorecer exportadoras de commodities.', negativos: 'Desaceleração chinesa tende a pesar sobre minério e exportadoras.', acompanhar: 'PMIs, crédito, medidas de estímulo e preços de minério.' },
    { id: 'fiscal', re: /\b(fiscal|arcabouco|orcamento|haddad|tesouro|divida publica|gasto|meta fiscal|precatorio)\b/, tema: 'Contas públicas',
      mecanismo: 'Dúvida sobre as contas públicas aumenta o prêmio de risco exigido para financiar o governo; isso aparece primeiro nos juros longos e no dólar e depois nas ações domésticas e estatais.',
      setores: ['Bancos', 'Estatais', 'Varejo'], ativos: [['DI futuro', 'direto', 'prêmio de risco nos vencimentos longos'], ['Dólar (USD/BRL)', 'indireto', 'risco país'], ['Ibovespa', 'indireto', 'taxa de desconto']],
      positivos: 'Medidas críveis de controle de gastos tendem a reduzir o prêmio de risco.', negativos: 'Sinais de gasto acima da meta tendem a pressionar juros longos e dólar.', acompanhar: 'Resultado primário, votações no Congresso e leilões do Tesouro.' },
    { id: 'japao', re: /\b(japao|japan|boj|banco do japao|jgb|iene|yen|nikkei)\b/, tema: 'Juros no Japão',
      mecanismo: 'Juros japoneses mais altos podem desmontar operações de carry trade, em que se toma dinheiro em iene para aplicar em moedas que pagam mais; a saída dessas posições pode pressionar moedas emergentes, entre elas o real.',
      setores: ['Exportadoras', 'Bancos'], ativos: [['Dólar (USD/BRL)', 'potencial', 'desmonte de carry trade'], ['Ibovespa', 'potencial', 'aversão a risco global']],
      positivos: 'Estabilidade no Japão reduz o risco de saída rápida de capital de emergentes.', negativos: 'Alta rápida de juros no Japão pode gerar saída de capital de emergentes.', acompanhar: 'Rendimento do JGB de 10 anos, iene e reuniões do BoJ.' },
    { id: 'comercio', re: /\b(tarifa|tarifas|tariff|guerra comercial|exportac|importac|sancao|sancoes)\b/, tema: 'Comércio exterior',
      mecanismo: 'Tarifas mudam preço e volume do que um país vende ao outro; exportadoras afetadas perdem receita e a incerteza costuma fortalecer o dólar contra moedas emergentes.',
      setores: ['Exportadoras', 'Agronegócio', 'Siderurgia'], ativos: [['Dólar (USD/BRL)', 'indireto', 'aversão a risco e balança comercial'], ['Ibovespa', 'potencial', 'exportadoras e risco global']],
      positivos: 'Acordos ou redução de tarifas tendem a aliviar exportadoras.', negativos: 'Novas tarifas tendem a pesar sobre exportadoras e a pressionar o real.', acompanhar: 'Anúncios oficiais, listas de produtos e respostas dos parceiros.' },
    { id: 'resultado', re: /\b(lucro|prejuizo|balanco|resultado|receita|ebitda|guidance|dividendo|jcp|recompra|earnings)\b/, tema: 'Resultado de empresa',
      mecanismo: 'Resultado acima ou abaixo do esperado muda a estimativa de lucro futuro e, com ela, o preço justo da ação da própria empresa; pares do mesmo setor podem reagir por comparação.',
      setores: ['Setor da empresa citada'], ativos: [],
      positivos: 'Números acima do consenso tendem a favorecer a ação.', negativos: 'Números abaixo do consenso ou revisão de projeções tendem a pesar sobre a ação.', acompanhar: 'Teleconferência, projeções da empresa e revisão de analistas.' },
  ];
  const ATIVOS_MACRO = /\b(win|wdo|ibovespa|ibov|indice|dolar|cambio|selic|di futuro|juros futuros|curva de juros)\b/;
  const MECANISMO = /\b(porque|pois|via|por meio|devido|em razao|reflete|pressiona|encarece|barateia|reduz|aumenta|eleva|fluxo|custo|receita|margem|demanda|oferta|expectativa|diferencial|premio de risco|taxa de desconto|carry|exporta|importa|credito|financiamento|peso no indice)\b/;
  const TICKER = /\b[A-Z]{4}(3|4|5|6|11)\b/g;

  function textoMat(m) { return [m?.titulo, m?.linha_fina, m?.texto, m?.por_que_importa].filter(Boolean).join(' \n'); }
  function regrasDe(m) { const s = sem(textoMat(m)); return REGRAS.filter((r) => r.re.test(s)); }

  /** As 10 perguntas do projeto, com o impacto separado em direto/indireto/potencial/indeterminado. */
  function fichaEconomica(m) {
    const regras = regrasDe(m);
    const txt = textoMat(m);
    const empresas = [...new Set([...(String(txt).match(TICKER) || []), ...(m?.ativos || []).filter((a) => /^[A-Z]{4}\d{1,2}$/.test(String(a)))])].slice(0, 8);
    const ativos = [];
    const add = (nome, impacto, canal) => { if (!ativos.some((a) => a.ativo === nome)) ativos.push({ ativo: nome, impacto, canal }); };
    empresas.forEach((tk) => add(tk, 'direto', 'empresa citada na notícia'));
    regras.forEach((r) => r.ativos.forEach(([n, i, c]) => add(n, i, c)));
    const primeira = frases(m?.texto || m?.linha_fina || m?.titulo)[0] || '';
    const r0 = regras[0];
    return {
      origem: 'interpretacao_app', versao: VERSAO,
      o_que: primeira || 'Não informado na fonte.',
      por_que: m?.por_que_importa || (r0 ? r0.mecanismo : 'A fonte não explica a causa.'),
      importancia: null,
      setores: [...new Set(regras.flatMap((r) => r.setores))].slice(0, 6),
      empresas,
      ativos: ativos.length ? ativos : [{ ativo: 'Mercado em geral', impacto: 'indeterminado', canal: 'o app não encontrou relação econômica clara' }],
      mecanismo: regras.length ? regras.map((r) => r.mecanismo).join(' ') : 'O app não identificou um mecanismo econômico claro; nenhum ativo foi ligado à notícia.',
      positivos: regras.map((r) => r.positivos).join(' ') || 'Não determinado.',
      negativos: regras.map((r) => r.negativos).join(' ') || 'Não determinado.',
      acompanhar: regras.map((r) => r.acompanhar).join(' ') || 'Novas informações da fonte original.',
      cenarios: r0 ? [
        { nome: 'Se o fato se confirmar como descrito', texto: r0.positivos.startsWith('Sinal') ? r0.negativos : r0.positivos },
        { nome: 'Se o fato for revisto ou desmentido', texto: 'O efeito descrito tende a se desfazer; acompanhe a fonte original e a reação dos preços.' },
        { nome: 'O que não dá para concluir', texto: 'A direção dos preços depende de outros fatores do dia; a ligação acima é hipótese, não previsão.' },
      ] : [],
      temas: regras.map((r) => r.tema),
    };
  }

  /* ---------- prioridade ---------- */
  const CRITICO = /\b(copom|fomc|decisao de juros|payroll|ipca|cpi|pib|guerra|ataque|invasao|default|calote|intervencao|circuit breaker|impeachment|renuncia|tarifa|sancao|falencia|recuperacao judicial|fato relevante)\b/;
  const FONTE_FORTE = /\b(banco central|bcb|ibge|cvm|b3|tesouro|fed|federal reserve|sec|reuters|bloomberg|valor|estadao|folha|infomoney|broadcast|wsj|financial times|ft)\b/;
  function relevancia(m, agora = Date.now()) {
    const s = sem(textoMat(m)), f = [];
    let p = 20;
    if (CRITICO.test(s)) { p += 30; f.push('tema de alto impacto'); }
    const regras = regrasDe(m);
    if (regras.length) { p += Math.min(20, regras.length * 8); f.push('mecanismo econômico identificado'); }
    const nAtivos = (m?.ativos || []).length + (String(textoMat(m)).match(TICKER) || []).length;
    if (nAtivos) { p += Math.min(12, nAtivos * 3); f.push('ativos expostos'); }
    if (ATIVOS_MACRO.test(s)) { p += 6; f.push('afeta índice, câmbio ou juros'); }
    const nf = +m?.n_fontes || (m?.fontes || []).length || 0;
    if (nf >= 3) { p += 6; f.push(nf + ' fontes'); }
    if (FONTE_FORTE.test(sem(m?.fonte || (m?.fontes || []).map((x) => x.nome).join(' ')))) { p += 6; f.push('fonte de alta confiança'); }
    const t = Date.parse(m?.publicado_em || '');
    if (Number.isFinite(t) && agora - t < 12 * 3600000) { p += 6; f.push('recente'); }
    if (Number.isFinite(t) && agora - t > 48 * 3600000) { p -= 10; f.push('antiga'); }
    p = Math.max(0, Math.min(100, p));
    const nivel = p >= 75 ? 'Crítica' : p >= 55 ? 'Alta' : p >= 35 ? 'Moderada' : 'Baixa';
    return { nivel, pontos: p, fatores: f };
  }
  const ORDEM_NIVEL = { 'Crítica': 0, Alta: 1, Moderada: 2, Baixa: 3 };

  /* ---------- validação ---------- */
  function campoIncompleto(linha) {
    const s = String(linha ?? '');
    if (/\b(undefined|null|NaN)\b/.test(s)) return true;
    const i = s.indexOf(':');
    if (i < 0) return false;
    const v = s.slice(i + 1).trim();
    if (!v) return true;
    if (/^[(·\-–—,;]/.test(v)) return true;
    if (/[,(\-–—:]$/.test(v) || /\d[.,]$/.test(v)) return true;
    return false;
  }
  function materias(ed) { return [ed?.manchete, ...(ed?.materias || [])].filter(Boolean); }
  function fontesTxt(m) { return m?.fonte || (m?.fontes || []).map((f) => f.nome).filter(Boolean).join(', ') || ''; }

  /**
   * Valida a edição (sem alterar). Retorna pendências com gravidade:
   *  critica  → bloqueia o envio automático;  alta → bloqueia o automático se não resolvida;
   *  moderada / baixa → avisa, não bloqueia.
   */
  function validar(ed, ctx = {}) {
    const pend = [], contr = [], agora = ctx.agora || Date.now();
    const P = (tipo, grav, txt, onde, extra) => pend.push({ tipo, gravidade: grav, texto: txt, onde: onde || null, ...(extra || {}) });
    if (!ed || !ed.manchete) return { status: 'em_preparacao', pendencias: [{ tipo: 'sem_edicao', gravidade: 'critica', texto: 'Edição ainda não carregada.' }], contradicoes: [], bloqueiaAuto: true, motivos: ['Edição ainda não carregada.'] };
    const ms = materias(ed);
    ms.forEach((m, i) => {
      const onde = i === 0 ? 'manchete' : 'materia:' + (i - 1);
      const corpo = [m.linha_fina, m.texto, m.por_que_importa].filter(Boolean).join(' ');
      // 1. manchete x texto: nomes e números da manchete precisam aparecer no texto.
      const semCorpo = sem(corpo);
      const faltaNome = nomesProprios(m.titulo).filter((n) => !semCorpo.includes(sem(n)));
      if (corpo.length > 60 && faltaNome.length) P('manchete_texto', 'alta', `A manchete cita ${faltaNome.join(', ')}, mas o texto não fala disso.`, onde, { titulo: m.titulo });
      const numsCorpo = numerosDe(corpo).map((x) => x.replace(/[^\d,.%-]/g, ''));
      const faltaNum = numerosDe(m.titulo).filter((n) => !numsCorpo.some((c) => c.includes(n.replace(/[^\d,.%-]/g, ''))));
      if (corpo.length > 60 && faltaNum.length) P('manchete_numero', 'alta', `O número ${faltaNum.join(', ')} da manchete não aparece no texto.`, onde, { titulo: m.titulo });
      // 2. idioma
      if (ehIngles(m.titulo)) P('titulo_ingles', 'baixa', 'Manchete em inglês sem tradução confirmada.', onde, { titulo: m.titulo });
      // 3. completude
      if (!limpa(m.texto) || limpa(m.texto) === limpa(m.titulo)) P('materia_incompleta', 'moderada', 'Matéria sem resumo próprio.', onde, { titulo: m.titulo });
      if (!fontesTxt(m) && !(ed.fontes || []).length) P('sem_fonte', 'moderada', 'Fonte original não informada.', onde, { titulo: m.titulo });
      if (!m.publicado_em && !ed.gerado) P('sem_data', 'baixa', 'Data de publicação não informada.', onde, { titulo: m.titulo });
      // 4. vínculo com WIN/WDO/Ibovespa/dólar/Selic sem mecanismo
      frases(corpo).forEach((fr) => {
        const s = sem(fr);
        if (ATIVOS_MACRO.test(s) && /\b(impact|afeta|afetar|mexe|pesa|pressiona|beneficia|favorece|prejudica|reflexo|efeito)\w*/.test(s) && !MECANISMO.test(s.replace(/\b(pressiona|pesa)\b/g, '')))
          P('vinculo_sem_mecanismo', 'moderada', 'Liga a notícia a índice, câmbio ou juros sem explicar o mecanismo.', onde, { trecho: fr.slice(0, 220), titulo: m.titulo });
      });
      // 5. preço sem variação
      frases(corpo).forEach((fr) => {
        const s = sem(fr);
        if (/\b(petroleo|brent|wti|ouro|minerio)\b/.test(s) && /(us\$|\$)\s?\d/.test(s) && !/%/.test(fr)) P('preco_sem_variacao', 'moderada', 'Preço citado sem a variação do dia.', onde, { trecho: fr.slice(0, 220), titulo: m.titulo });
      });
    });
    // 6. Em poucas linhas: campos incompletos
    (ed.em_poucas_linhas || []).forEach((l, i) => { if (campoIncompleto(l)) P('campo_incompleto', 'moderada', `Campo incompleto: "${limpa(l).slice(0, 80)}".`, 'poucas:' + i); });
    // 7. Cotações sem variação
    (ed.cotacoes || []).forEach((c) => { if (c && c.px != null && (c.d1 == null || c.d1 === '')) P('cotacao_sem_variacao', 'baixa', `${c.n || c.k}: preço sem a variação do dia.`, 'cotacoes'); });
    // 8. Contradições entre matérias e com os dados do app
    const ditos = { dolar: [], fed: [] };
    ms.forEach((m, i) => frases(textoMat(m)).forEach((fr) => {
      const d = direcaoDolar(fr); if (d) ditos.dolar.push({ d, fr, i, m });
      const f = sinalFed(fr); if (f) ditos.fed.push({ f, fr, i, m });
    }));
    let sobe = null, cai = null;
    for (const a of ditos.dolar) for (const b of ditos.dolar) if (!sobe && a.d > 0 && b.d < 0 && a.i !== b.i) { sobe = a; cai = b; }
    if (sobe && cai) contr.push({ tema: 'Direção do dólar', gravidade: 'alta', a: { diz: sobe.fr.slice(0, 200), fonte: fontesTxt(sobe.m) || 'fonte não informada', titulo: sobe.m.titulo }, b: { diz: cai.fr.slice(0, 200), fonte: fontesTxt(cai.m) || 'fonte não informada', titulo: cai.m.titulo }, conclusao: 'As matérias divergem sobre a direção do dólar. Não dá para afirmar uma das duas sem conferir a cotação.' });
    let fc = null, fp = null;
    for (const a of ditos.fed) for (const b of ditos.fed) if (!fc && a.f === 'corte' && b.f !== 'corte' && a.i !== b.i) { fc = a; fp = b; }
    if (fc && fp) contr.push({ tema: 'Expectativa para o Fed', gravidade: 'alta', a: { diz: fc.fr.slice(0, 200), fonte: fontesTxt(fc.m) || 'fonte não informada', titulo: fc.m.titulo }, b: { diz: fp.fr.slice(0, 200), fonte: fontesTxt(fp.m) || 'fonte não informada', titulo: fp.m.titulo }, conclusao: 'As matérias divergem sobre o próximo passo do Fed. Trate como expectativa em disputa, não como fato.' });
    // Confronto com os dados: notícia x cotação
    const q = cotacaoTema('dolar', ed, ctx), qd = cotacaoTema('dxy', ed, ctx);
    for (const x of ditos.dolar) {
      const ref = /\b(dxy|global|moedas fortes|euro|iene)\b/.test(sem(x.fr)) ? qd : q;
      if (ref && ref.d1 != null && Math.abs(ref.d1) >= 0.15 && Math.sign(ref.d1) !== x.d) {
        contr.push({ tema: 'Notícia x dados: dólar', gravidade: 'alta', a: { diz: x.fr.slice(0, 200), fonte: fontesTxt(x.m) || 'fonte não informada', titulo: x.m.titulo }, b: { diz: `${ref.k}: ${ref.d1 > 0 ? '+' : ''}${ref.d1.toFixed(2).replace('.', ',')}% no dia`, fonte: ref.fonte, em: ref.em }, conclusao: 'A notícia descreve uma direção diferente da que os dados mostram agora. Pode ser texto antigo ou outro horário; não dá para concluir sem a hora da notícia.' });
        break;
      }
    }
    const contrPend = contr.map((c) => ({ tipo: 'contradicao', gravidade: c.gravidade, texto: c.tema + ': ' + c.conclusao }));
    const todas = [...pend, ...contrPend];
    const bloqueiam = todas.filter((p) => p.gravidade === 'critica' || p.gravidade === 'alta');
    // Pendência de baixa relevância (item secundário marcado como indisponível) não bloqueia a edição inteira.
    const status = bloqueiam.length ? 'com_pendencias' : 'aprovada';
    return { versao: VERSAO, status, pendencias: todas, contradicoes: contr, bloqueiaAuto: bloqueiam.length > 0, motivos: bloqueiam.map((p) => p.texto), validadoEm: new Date(agora).toISOString() };
  }

  /* ---------- cópia corrigida da edição ---------- */
  const CACHE = new WeakMap();
  function aplicar(ed, ctx = {}) {
    if (!ed || typeof ed !== 'object' || !ed.manchete) return ed;
    if (ed._editorial && ed._editorial.versao === VERSAO) return ed;
    if (CACHE.has(ed)) return CACHE.get(ed);
    let v;
    try { v = JSON.parse(JSON.stringify(ed)); } catch { return ed; }
    const val = validar(ed, ctx), agora = ctx.agora || Date.now();
    const porOnde = (onde) => val.pendencias.filter((p) => p.onde === onde);
    const ajusta = (m, onde) => {
      if (!m) return m;
      // Manchete em português; o título original fica como referência.
      if (ehIngles(m.titulo)) {
        const pt = (m.fontes || []).map((f) => f.titulo).find((t) => t && !ehIngles(t) && t.length > 15);
        if (!m.titulo_original) m.titulo_original = m.titulo;
        if (pt) { m.titulo = pt; m.titulo_traduzido = 'título de outra fonte em português'; } else m.titulo_idioma = 'en';
      }
      m.relevancia = relevancia(m, agora);
      m.ficha = fichaEconomica(m);
      m.ficha.importancia = `${m.relevancia.nivel}: ${m.relevancia.fatores.join(', ') || 'sem fatores de destaque'}`;
      m.pendencias = porOnde(onde).map((p) => p.texto);
      if (!m.fonte && !(m.fontes || []).length) m.fonte = '';
      m.fonte_exibida = fontesTxt(m) || ((ed.fontes || []).length ? 'Fontes da edição (lista no fim)' : 'Fonte não informada');
      m.data_exibida = m.publicado_em || ed.gerado || '';
      return m;
    };
    v.manchete = ajusta(v.manchete, 'manchete');
    const mats = (v.materias || []).map((m, i) => ajusta(m, 'materia:' + i));
    // Duplicadas: mantém a mais relevante e junta as fontes das duas.
    const unicas = [];
    for (const m of mats) {
      if (jaccard(m.titulo, v.manchete.titulo) >= 0.6) { (v.manchete.fontes_extra = v.manchete.fontes_extra || []).push(fontesTxt(m)); continue; }
      const igual = unicas.find((u) => jaccard(u.titulo, m.titulo) >= 0.6);
      if (igual) { (igual.fontes_extra = igual.fontes_extra || []).push(fontesTxt(m)); continue; }
      // Matéria sem texto próprio não entra para preencher espaço.
      if (!limpa(m.texto) || limpa(m.texto) === limpa(m.titulo)) continue;
      unicas.push(m);
    }
    unicas.sort((a, b) => ORDEM_NIVEL[a.relevancia.nivel] - ORDEM_NIVEL[b.relevancia.nivel] || b.relevancia.pontos - a.relevancia.pontos);
    v.materias = unicas;
    v.em_poucas_linhas = (v.em_poucas_linhas || []).map((l) => {
      if (!campoIncompleto(l)) return l;
      const i = String(l).indexOf(':');
      return (i > 0 ? String(l).slice(0, i).trim() : limpa(l)) + ': dado indisponível';
    });
    (v.cotacoes || []).forEach((c) => { if (c && c.px != null && (c.d1 == null || c.d1 === '')) c.variacao_indisponivel = true; });
    v._editorial = { versao: VERSAO, status: val.status, pendencias: val.pendencias, contradicoes: val.contradicoes, bloqueiaAuto: val.bloqueiaAuto, motivos: val.motivos, validadoEm: val.validadoEm, duplicadas: mats.length - unicas.length };
    if (envioDe(v)) v._editorial.status = 'enviada';
    CACHE.set(ed, v);
    try { w.dispatchEvent?.(new CustomEvent('diario:jornal-validado', { detail: { dia: v.dia, edicao: v.edicao, status: v._editorial.status } })); } catch { /* sem DOM */ }
    setTimeout(() => { try { registrarNoCerebro(v); } catch { /* opcional */ } try { autoTalvez(v); } catch { /* opcional */ } }, 0);
    return v;
  }

  /* ---------- resumo para o Telegram (texto montado e escapado no worker) ---------- */
  const SECAO = (m) => {
    const s = sem((m.editoria || '') + ' ' + (m.caderno || '') + ' ' + (m.ficha?.temas || []).join(' '));
    if (/empresa|resultado|companhia|bolsa/.test(s)) return 'empresas';
    if (/internacional|global|eua|china|europa|juros nos eua|japao|comercio/.test(s)) return 'internacional';
    return 'economia';
  };
  function resumoTelegram(v) {
    const ed = aplicar(v);
    const ms = ed.materias || [];
    const linha = (m) => ({ titulo: m.titulo, porque: m.por_que_importa || '', nivel: m.relevancia?.nivel || '', fonte: m.fonte_exibida || '' });
    const por = (sec) => ms.filter((m) => SECAO(m) === sec).slice(0, 3).map(linha);
    const riscos = [];
    (ed._editorial?.contradicoes || []).forEach((c) => riscos.push(c.tema + ': ' + c.conclusao));
    ms.filter((m) => m.relevancia?.nivel === 'Crítica').slice(0, 2).forEach((m) => riscos.push(m.titulo + (m.ficha?.negativos ? ' — ' + m.ficha.negativos.split('. ')[0] : '')));
    return {
      versao: VERSAO, dia: ed.dia, periodo: ed.edicao, nome: ed.nome || '', status: ed._editorial?.status || '',
      manchete: linha(ed.manchete),
      economia: por('economia'), empresas: por('empresas'), internacional: por('internacional'),
      agenda: (ed.agenda || []).slice(0, 6).map((a) => ({ quando: a.quando || '', evento: a.evento || '' })),
      riscos: riscos.slice(0, 4),
      poucas: (ed.em_poucas_linhas || []).slice(0, 5),
    };
  }

  /* ---------- Cérebro Central e memória do jornal (no aparelho) ---------- */
  const K_MEM = 'diario-jr-memoria-v1451';
  const lerJ = (k, d) => { try { return JSON.parse(w.localStorage?.getItem(k) || 'null') ?? d; } catch { return d; } };
  const gravaJ = (k, v) => { try { w.localStorage?.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
  const chaveMat = (ed, m) => (ed.dia || '') + '|' + sem(m.titulo).replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 90);
  function registrarNoCerebro(ed) {
    if (!ed?._editorial) return 0;
    const mem = lerJ(K_MEM, []);
    const ja = new Set(mem.map((x) => x.chave));
    let novos = 0;
    for (const m of materias(ed)) {
      const chave = chaveMat(ed, m);
      const parecido = mem.find((x) => x.dia === ed.dia && jaccard(x.titulo, m.titulo) >= 0.6);
      if (ja.has(chave) || parecido) {
        // Mesma notícia de outra fonte: só acrescenta a fonte (o registro e a análise não mudam).
        const alvo = parecido || mem.find((x) => x.chave === chave);
        const f = fontesTxt(m);
        if (alvo && f && !(alvo.fontes || []).includes(f)) { (alvo.fontes = alvo.fontes || []).push(f); }
        if (alvo && m.reacao_medida && !alvo.observado) alvo.observado = { texto: String(m.reacao_medida).slice(0, 240), em: new Date().toISOString() };
        continue;
      }
      const reg = {
        chave, dia: ed.dia, edicao: ed.edicao, titulo: m.titulo, titulo_original: m.titulo_original || '',
        fontes: [fontesTxt(m)].filter(Boolean), link: m.fonte_url || '', publicado_em: m.publicado_em || '',
        empresas: m.ficha?.empresas || [], ativos: (m.ficha?.ativos || []).map((a) => a.ativo + ' (' + a.impacto + ')'), setores: m.ficha?.setores || [],
        interpretacao: m.ficha?.mecanismo || '', hipoteses: (m.ficha?.cenarios || []).map((c) => c.nome + ': ' + c.texto),
        contra: (ed._editorial.contradicoes || []).filter((c) => c.a?.titulo === m.titulo || c.b?.titulo === m.titulo).map((c) => c.conclusao),
        relevancia: m.relevancia?.nivel || '', confianca: (m.pendencias || []).length ? 'baixa' : (m.n_fontes >= 2 ? 'média' : 'baixa'),
        observado: m.reacao_medida ? { texto: String(m.reacao_medida).slice(0, 240), em: new Date().toISOString() } : null,
        registradoEm: new Date().toISOString(),
      };
      mem.push(reg); ja.add(chave); novos++;
      // Cérebro Central: só notícias relevantes, uma vez (o próprio Cérebro ignora repetidas).
      if (/Crítica|Alta/.test(reg.relevancia) && w.DiarioCentralEventos?.publicar) {
        const tks = (m.ficha?.empresas || []).slice(0, 6);
        w.DiarioCentralEventos.publicar({ titulo: m.titulo, ativos: tks, quando: m.publicado_em || ed.gerado, origem: 'jornal', conf: 'imprensa', fonte: fontesTxt(m) || 'Jornal do Pregão', link: /^https:\/\//.test(m.fonte_url || '') ? m.fonte_url : undefined, nota: (m.ficha?.mecanismo || '').slice(0, 400), tipo: tks.length ? undefined : 'macro' }).catch(() => {});
      }
    }
    while (mem.length > 600) mem.shift();
    gravaJ(K_MEM, mem);
    return novos;
  }
  /** Quando o mesmo assunto apareceu antes (só edições anteriores; nada do futuro). */
  function precedentes(m, dia) {
    const mem = lerJ(K_MEM, []);
    return mem.filter((x) => x.dia < (dia || '9999') && jaccard(x.titulo, m.titulo) >= 0.35).slice(-4).reverse();
  }
  async function precedentesCompletos(m, dia) {
    const r = { jornal: precedentes(m, dia), historia: [], livros: [] };
    try {
      const D = w.DiarioHistoricoDados, M = w.DiarioHistoricoMotor;
      if (D?.catalogo && M?.buscarParecidos) { const cat = await D.catalogo(); r.historia = (M.buscarParecidos(cat, { texto: m.titulo + ' ' + (m.texto || ''), limite: 3 }) || []).slice(0, 3); }
    } catch { /* sem catálogo */ }
    try {
      const D = w.DiarioHistoricoDados, C = w.DiarioHistoricoConceitos;
      if (D?.buscarLivros) { const conceitos = C?.conceitosDoTexto ? Object.keys(C.conceitosDoTexto(textoMat(m))).slice(0, 4) : []; r.livros = (await D.buscarLivros(m.titulo + ' ' + (m.ficha?.mecanismo || ''), { conceitos, limite: 2 })) || []; }
    } catch { /* sem biblioteca */ }
    return r;
  }

  /* ---------- envio pelo Telegram ---------- */
  const K_TG = 'diario-jr-tg-v1451';
  const config = () => ({ auto: false, modo: 'completo', hora: '', ...lerJ(K_TG + ':cfg', {}) });
  const salvarConfig = (c) => gravaJ(K_TG + ':cfg', { auto: !!c.auto, modo: ['resumo', 'pdf', 'completo'].includes(c.modo) ? c.modo : 'completo', hora: /^\d{2}:\d{2}$/.test(c.hora || '') ? c.hora : '' });
  const idEdicao = (ed) => 'jr-' + (ed.dia || 'sem-dia') + '-' + (ed.edicao || 'ed');
  const envios = () => lerJ(K_TG + ':envios', {});
  function envioDe(ed) { const e = envios()[idEdicao(ed)]; return e && e.ok ? e : null; }
  function marcaEnvio(ed, modo, r) {
    const m = envios(); const id = idEdicao(ed);
    m[id] = { ...(m[id] || {}), [modo]: { ok: !!r.ok, em: new Date().toISOString(), motivo: r.motivo || r.erro || '' }, ok: !!(m[id]?.ok || r.ok) };
    const ks = Object.keys(m).sort(); while (ks.length > 60) delete m[ks.shift()];
    gravaJ(K_TG + ':envios', m);
  }
  async function base64Pdf(ed) {
    const H = w.DiarioJornalHost;
    if (!H?.pdfBytes) throw new Error('Gerador de PDF indisponível.');
    const { bytes } = await H.pdfBytes(ed);
    let bin = ''; const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return w.btoa(bin);
  }
  /** Envia pelo worker. modo: resumo | pdf | completo. origem: manual | auto. */
  async function enviar(edIn, { modo = 'completo', origem = 'manual', forcar = false, fetchFn } = {}) {
    const ed = aplicar(edIn);
    const st = ed._editorial || {};
    if (origem === 'auto' && st.bloqueiaAuto) return { ok: false, motivo: 'bloqueado_validacao', motivos: st.motivos };
    const corpo = { edicao: { id: idEdicao(ed), dia: ed.dia, periodo: ed.edicao, nome: ed.nome || '' }, modo, origem, validacao: { status: st.status, pendencias: (st.pendencias || []).length }, forcar: !!forcar };
    if (modo !== 'pdf') corpo.resumo = resumoTelegram(ed);
    if (modo !== 'resumo') {
      corpo.pdfBase64 = await base64Pdf(ed);
      if (corpo.pdfBase64.length > 8000000) return { ok: false, motivo: 'pdf_grande_demais' };
      corpo.filename = `jornal-do-pregao-${ed.dia}-${ed.edicao}.pdf`;
    }
    const f = fetchFn || w.fetch?.bind(w);
    let r;
    try {
      const res = await f(TG_API + '/v1/telegram/jornal/enviar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
      r = await res.json().catch(() => ({ ok: false, motivo: 'resposta_invalida' }));
    } catch (e) { r = { ok: false, motivo: 'sem_conexao', erro: String(e?.message || e).slice(0, 120) }; }
    marcaEnvio(ed, modo, r);
    if (!r.ok) { const fila = lerJ(K_TG + ':pendentes', []); if (!fila.some((x) => x.id === corpo.edicao.id && x.modo === modo)) fila.push({ id: corpo.edicao.id, modo, em: Date.now() }); gravaJ(K_TG + ':pendentes', fila.slice(-10)); }
    else gravaJ(K_TG + ':pendentes', lerJ(K_TG + ':pendentes', []).filter((x) => !(x.id === corpo.edicao.id && x.modo === modo)));
    return r;
  }
  async function historico(fetchFn) {
    const f = fetchFn || w.fetch?.bind(w);
    try { const r = await f(TG_API + '/v1/telegram/jornal/historico'); return await r.json(); } catch (e) { return { ok: false, motivo: 'sem_conexao' }; }
  }
  /** Automático: só se o usuário ligou, depois do horário escolhido, com a edição aprovada e sem envio anterior. */
  let autoEmCurso = false;
  function autoTalvez(ed) {
    const c = config();
    if (!c.auto || autoEmCurso || !ed?._editorial || envioDe(ed)) return;
    if (ed._editorial.bloqueiaAuto) { marcaEnvio(ed, 'auto', { ok: false, motivo: 'Não enviado: ' + (ed._editorial.motivos[0] || 'pendências') }); return; }
    const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
    if (ed.dia !== hoje) return;
    if (c.hora) { const h = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Sao_Paulo' }); if (h < c.hora) return; }
    autoEmCurso = true;
    enviar(ed, { modo: c.modo, origem: 'auto' }).finally(() => { autoEmCurso = false; });
  }

  /* ---------- interface (discreta, dentro do cartão do Jornal) ---------- */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const NOME_STATUS = { em_preparacao: 'Em preparação', em_validacao: 'Em validação', aprovada: 'Aprovada', com_pendencias: 'Com pendências', enviada: 'Enviada' };
  const dataBr = (iso) => { const t = Date.parse(iso || ''); return Number.isFinite(t) ? new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }) : 'data não informada'; };
  /** Bloco aberto da matéria: ficha econômica, fonte, data e alertas. */
  function blocoMateria(m) {
    if (!m?.ficha) return '';
    const f = m.ficha;
    const ativos = f.ativos.map((a) => `<li><b>${esc(a.ativo)}</b> · ${esc(a.impacto)} <span class="mut">(${esc(a.canal)})</span></li>`).join('');
    return `<div class="jre-ficha"><div class="jre-lin"><span class="jre-niv jre-${esc(sem(m.relevancia?.nivel || ''))}">${esc(m.relevancia?.nivel || '')}</span><span class="sm mut">${esc(m.fonte_exibida || '')} · ${esc(dataBr(m.data_exibida))}${m.titulo_original ? ' · original: ' + esc(m.titulo_original) : ''}${m.titulo_idioma === 'en' ? ' · título em inglês, sem tradução confirmada' : ''}</span></div>
${(m.pendencias || []).length ? `<div class="jre-alerta sm">${m.pendencias.map((p) => '⚠ ' + esc(p)).join('<br>')}</div>` : ''}
<details class="jre-det"><summary>Leitura econômica</summary><div class="sm"><p><b>Mecanismo.</b> ${esc(f.mecanismo)}</p><p><b>Ativos e setores</b></p><ul>${ativos}</ul>${f.setores.length ? `<p class="mut">Setores: ${esc(f.setores.join(', '))}</p>` : ''}<p><b>Efeitos positivos.</b> ${esc(f.positivos)}</p><p><b>Efeitos negativos.</b> ${esc(f.negativos)}</p><p><b>O que acompanhar.</b> ${esc(f.acompanhar)}</p>${f.cenarios.length ? `<p><b>Cenários</b></p><ul>${f.cenarios.map((c) => `<li><b>${esc(c.nome)}.</b> ${esc(c.texto)}</li>`).join('')}</ul>` : ''}<p class="mut">Interpretação do app por regras econômicas; não é fato nem recomendação.</p><button type="button" class="btn s" data-jre-prec="${esc(m.titulo).slice(0, 180)}">Quando isso aconteceu antes</button><div class="jre-prec"></div></div></details></div>`;
  }
  function painel(edIn) {
    const ed = aplicar(edIn);
    if (!ed?._editorial) return '';
    const st = { ...ed._editorial }, c = config(), env = envios()[idEdicao(ed)];
    if (env?.ok) st.status = 'enviada';
    const contr = (st.contradicoes || []).map((x) => `<li><b>${esc(x.tema)}.</b> ${esc(x.conclusao)}<br><span class="mut">Notícia: “${esc(x.a.diz)}” (${esc(x.a.fonte)})</span><br><span class="mut">${x.b.titulo ? 'Outra notícia' : 'Dados do app'}: “${esc(x.b.diz)}” (${esc(x.b.fonte)}${x.b.em ? ', ' + esc(dataBr(x.b.em)) : ''})</span></li>`).join('');
    const outras = (st.pendencias || []).filter((p) => p.tipo !== 'contradicao').slice(0, 12).map((p) => `<li>${esc(p.texto)}${p.titulo ? ` <span class="mut">(${esc(String(p.titulo).slice(0, 70))})</span>` : ''}</li>`).join('');
    const ult = env ? Object.entries(env).filter(([k, v]) => v && typeof v === 'object').map(([k, v]) => `${k}: ${v.ok ? 'enviado' : 'falhou'} ${esc(dataBr(v.em))}${v.motivo && !v.ok ? ' (' + esc(v.motivo) + ')' : ''}`).join(' · ') : 'Nenhum envio desta edição.';
    return `<details class="jre-painel"><summary><span class="jre-st jre-st-${esc(st.status)}">${esc(NOME_STATUS[st.status] || st.status)}</span><span class="sm mut">${(st.pendencias || []).length ? (st.pendencias.length + ' pendência' + (st.pendencias.length > 1 ? 's' : '')) : 'sem pendências'} · Telegram</span></summary>
<div class="jre-corpo sm">${contr ? `<p><b>Divergências</b></p><ul>${contr}</ul>` : ''}${outras ? `<p><b>Pendências</b></p><ul>${outras}</ul>` : ''}${st.duplicadas ? `<p class="mut">${st.duplicadas} matéria(s) repetida(s) ou sem texto próprio saíram desta edição.</p>` : ''}
<div class="jre-tg" role="group" aria-label="Distribuição pelo Telegram"><button type="button" class="btn s" data-jre-tg="resumo">Enviar resumo</button><button type="button" class="btn s" data-jre-tg="pdf">Enviar PDF</button><button type="button" class="btn s" data-jre-tg="completo">Enviar completo</button><button type="button" class="btn s" data-jre-hist="1">Histórico</button></div>
<p class="mut jre-ult">${ult}</p>
<label class="jre-cfg"><input type="checkbox" data-jre-auto="1"${c.auto ? ' checked' : ''}> Enviar sozinho quando a edição estiver aprovada</label>
<div class="jre-cfg"><label>Modo <select data-jre-modo="1"><option value="completo"${c.modo === 'completo' ? ' selected' : ''}>Resumo + PDF</option><option value="resumo"${c.modo === 'resumo' ? ' selected' : ''}>Só resumo</option><option value="pdf"${c.modo === 'pdf' ? ' selected' : ''}>Só PDF</option></select></label> <label>A partir de <input type="time" data-jre-hora="1" value="${esc(c.hora)}"></label></div>
<p class="mut">Vai para o chat do Telegram já configurado no app. Com pendência grave, o envio automático fica parado e o motivo aparece aqui; o envio manual continua possível.</p><div class="jre-hist"></div></div></details>`;
  }
  const CSS = '.jre-host{margin:6px 0 2px}.jre-painel{border:1px solid var(--line,#ffffff1f);border-radius:var(--ds-radius,12px);padding:4px 10px}.jre-painel>summary{display:flex;gap:8px;align-items:center;min-height:40px;cursor:pointer;list-style:none}.jre-painel>summary::-webkit-details-marker{display:none}.jre-st{font-size:12px;font-weight:600;padding:2px 8px;border-radius:999px;border:1px solid var(--ds-amber,#c9a227);color:var(--ds-amber,#c9a227)}.jre-st-com_pendencias{border-color:#d9822b;color:#d9822b}.jre-st-aprovada,.jre-st-enviada{border-color:var(--ds-amber,#c9a227)}.jre-corpo ul{margin:4px 0 8px 18px;padding:0}.jre-corpo li{margin:3px 0}.jre-tg{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}.jre-tg .btn,.jre-det .btn{min-height:40px}.jre-cfg{display:flex;flex-wrap:wrap;gap:10px;align-items:center;min-height:40px}.jre-cfg input[type=checkbox]{width:20px;height:20px}.jre-cfg select,.jre-cfg input[type=time]{min-height:36px}.jre-ficha{margin-top:var(--s-3,10px);padding-top:6px;border-top:1px dashed var(--line,#ffffff1f)}.jre-lin{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.jre-niv{font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--ds-amber,#c9a227)}.jre-niv.jre-critica{color:#e5484d}.jre-alerta{margin:6px 0;padding:6px 8px;border-left:2px solid #d9822b;background:#d9822b14;border-radius:0 8px 8px 0}.jre-det>summary{min-height:40px;display:flex;align-items:center;cursor:pointer;color:var(--ds-amber,#c9a227)}.jre-det ul{margin:4px 0 8px 18px;padding:0}';
  function estilo() { const d = w.document; if (!d?.head || d.getElementById('jre-css')) return; const st = d.createElement('style'); st.id = 'jre-css'; st.textContent = CSS; d.head.appendChild(st); }
  function liga() {
    estilo();
    const d = w.document;
    if (!d?.addEventListener || liga.ok) return; liga.ok = true;
    d.addEventListener('click', async (ev) => {
      const t = ev.target?.closest?.('[data-jre-tg],[data-jre-hist],[data-jre-prec]');
      if (!t) return;
      const H = w.DiarioJornalHost, ed = H?.edicao?.();
      if (!ed) return;
      if (t.dataset.jreTg) {
        const modo = t.dataset.jreTg, v = aplicar(ed), st = v._editorial || {};
        if (st.bloqueiaAuto && !w.confirm?.('Esta edição tem pendências: ' + (st.motivos || []).slice(0, 2).join(' ') + '\n\nEnviar mesmo assim?')) return;
        const ja = envioDe(v)?.[modo]?.ok;
        if (ja && !w.confirm?.('Esta edição já foi enviada nesse formato. Enviar de novo?')) return;
        t.disabled = true; const rot = t.textContent; t.textContent = 'Enviando…';
        const r = await enviar(ed, { modo, origem: 'manual', forcar: !!ja });
        t.disabled = false; t.textContent = rot;
        w.toast?.(r.ok ? (r.duplicado ? 'Já tinha sido enviado; nada repetido.' : 'Enviado pelo Telegram.') : 'Telegram: ' + (r.motivo === 'telegram_nao_configurado' ? 'bot não configurado no servidor.' : r.motivo === 'sem_conexao' ? 'sem conexão. Fica na fila para reenviar.' : (r.motivo || 'falhou')));
        H.repinta?.();
      } else if (t.dataset.jreHist) {
        const box = t.closest('.jre-corpo')?.querySelector('.jre-hist');
        if (box) box.textContent = 'Carregando…';
        const h = await historico();
        if (box) box.innerHTML = h?.ok && (h.envios || []).length ? '<ul>' + h.envios.slice(0, 20).map((x) => `<li>${esc(dataBr(x.em))} · ${esc(x.edicao || '')} · ${esc(x.modo || '')} · ${x.ok ? 'enviado' : 'falhou'}${x.origem ? ' · ' + esc(x.origem) : ''}${x.motivo && !x.ok ? ' (' + esc(x.motivo) + ')' : ''}</li>`).join('') + '</ul>' : '<p class="mut">' + (h?.ok ? 'Nenhum envio registrado ainda.' : 'Histórico indisponível agora.') + '</p>';
      } else if (t.dataset.jrePrec) {
        const v = aplicar(ed), m = materias(v).find((x) => esc(x.titulo).slice(0, 180) === t.dataset.jrePrec);
        const box = t.parentElement?.querySelector('.jre-prec');
        if (!m || !box) return;
        box.textContent = 'Procurando…';
        const r = await precedentesCompletos(m, v.dia);
        const j = r.jornal.map((x) => `<li>${esc(x.dia)}: ${esc(x.titulo)}${x.observado ? ' · depois: ' + esc(x.observado.texto) : ''}</li>`).join('');
        const hs = r.historia.map((x) => `<li>${esc(x.data || x.dia || '')} ${esc(x.titulo || x.nome || '')}</li>`).join('');
        const lv = r.livros.map((x) => `<li>${esc(x.obra || x.titulo_obra || 'Livro')}${x.autor ? ', ' + esc(x.autor) : ''}${x.capitulo ? ', ' + esc(x.capitulo) : ''}${x.pagina ? ', p. ' + esc(x.pagina) : ''}</li>`).join('');
        box.innerHTML = (j ? `<p><b>No Jornal</b></p><ul>${j}</ul>` : '') + (hs ? `<p><b>Máquina do Tempo</b></p><ul>${hs}</ul>` : '') + (lv ? `<p><b>Na biblioteca</b></p><ul>${lv}</ul>` : '') || '<p class="mut">Nada parecido encontrado nas edições anteriores, na Máquina do Tempo ou nos livros.</p>';
      }
    });
    d.addEventListener('change', (ev) => {
      const t = ev.target; if (!t?.closest?.('.jre-painel')) return;
      const c = config();
      if (t.dataset.jreAuto) c.auto = !!t.checked;
      if (t.dataset.jreModo) c.modo = t.value;
      if (t.dataset.jreHora) c.hora = t.value;
      salvarConfig(c);
      w.toast?.(c.auto ? 'Envio automático ligado.' : 'Envio automático desligado.');
    });
    // Reenvio do que ficou na fila: só quando o app volta à tela (sem polling).
    d.addEventListener('visibilitychange', () => {
      if (d.hidden) return;
      const fila = lerJ(K_TG + ':pendentes', []), ed = w.DiarioJornalHost?.edicao?.();
      if (!fila.length || !ed || !config().auto) return;
      const p = fila.find((x) => x.id === idEdicao(ed) && Date.now() - x.em > 120000);
      if (p) enviar(ed, { modo: p.modo, origem: 'auto' });
    });
  }
  liga();

  return Object.freeze({ VERSAO, REGRAS, ehIngles, nomesProprios, campoIncompleto, direcaoDolar, sinalFed, jaccard, relevancia, fichaEconomica, validar, aplicar, resumoTelegram, registrarNoCerebro, precedentes, precedentesCompletos, config, salvarConfig, idEdicao, enviar, historico, envioDe, blocoMateria, painel, NOME_STATUS });
});
;
/* === src/studies/estudos-visual.js === */
/* v869 — Aba Estudos: mais espaço e leitura. Esconde o ticker de cotações e a barra de contexto
 * só enquanto a aba ativa for Estudos; nas outras abas nada muda. */
;(function(w,d){
'use strict';
if(!d)return;
function marca(){try{d.body.classList.toggle('aba-estudos',typeof tab!=='undefined'&&tab==='estudos')}catch{}}
w.addEventListener('diario:render',marca);d.addEventListener('diario:render',marca);d.addEventListener('click',()=>setTimeout(marca,60),true);
const css=d.createElement('style');css.textContent=`
body.aba-estudos .dt393-ticker,body.aba-estudos #dt815-ctx{display:none!important}
html[data-v427-tema=claro] body.aba-estudos,html[data-v427-tema=claro] body.aba-estudos #app{background:#F8F6F0!important}
html[data-v427-tema=claro] body.aba-estudos #app .mut,html[data-v427-tema=claro] body.aba-estudos #app .sm.mut,html[data-v427-tema=claro] body.aba-estudos #app small,html[data-v427-tema=claro] body.aba-estudos #tp-root .tp-head p,html[data-v427-tema=claro] body.aba-estudos #tp-root .tp-pdf small{color:#4A4740!important}
body.aba-estudos #app .au-nova{background:#7A5C32!important;color:#fff!important;border-color:#7A5C32!important}`;
d.head.appendChild(css);
marca();
})(typeof window!=='undefined'?window:globalThis,typeof document!=='undefined'?document:null);
;
/* === version.js === */
window.DIARIO_RELEASE=Object.freeze({"version":1828,"label":"v1828","base":"823ffa32fd421f3f1f65bd687cca24ef027871f2"});
;
/* === chunks.js === */
/* Carregamento compartilhado: mantém uma única transferência por módulo e permite retentar falhas. */
(function (w,d) {
  const pending = new Map();
  w.DiarioChunks = { functions: {}, load(file) {
    if (pending.has(file)) return pending.get(file);
    const task = new Promise((resolve,reject) => {
      const s = d.createElement('script'); s.src = file + '?v=' + w.DIARIO_RELEASE.version; s.async = true;
      s.onload = resolve; s.onerror = () => { s.remove(); pending.delete(file); reject(new Error('Não foi possível carregar este recurso. Confira a conexão e tente de novo.')); };
      d.head.appendChild(s);
    });
    pending.set(file,task); return task;
  } };
})(window,document);
;
/* === dominios.js === */
/* Gerado de src/contracts/dominios.js · SHA256 91f7f3af25a93349d8e28afc5a988837b929d7d9bb509fb05689896a77c54077 */
(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.DiarioDominios=api})(typeof globalThis==="undefined"?this:globalThis,function(){"use strict";const routes=Object.freeze({home:{nome:"Início",dono:"resumo"},dia:{nome:"Rotina",dono:"rotina"},ops:{nome:"Trades",dono:"operacoes"},mercado:{nome:"Mercado",dono:"consulta"},analises:{nome:"Research",dono:"pesquisa"},term:{nome:"Terminal",dono:"consulta"},carteiras:{nome:"Carteira",dono:"patrimonio"},estudos:{nome:"Financial Academy",dono:"aprendizado"},imposto:{nome:"Imposto de renda",dono:"fiscal"},mais:{nome:"Configurações",dono:"infraestrutura"}});const aliases=Object.freeze({diario:"ops:historico",historico:"ops:historico",checklist:"dia:pre",regras:"dia:pre",stats:"ops:desempenho",configuracoes:"mais"});function route(value){const raw=String(value||"home");return aliases[raw]||raw}function dayState(day={},rules=[]){const required=[...!day.estado?["Como estou agora"]:[],...[["p_limite","Limite de perda"],["p_meta","Meta do dia"],["p_stop","Stop e alvo"]].filter(([k])=>!day.cl?.[k]).map(([,v])=>v)];const marked=rules.filter(r=>day.chk?.[r.id]).length;return{preparo:{completo:!required.length&&!!day.ckok,preenchido:!required.length,faltam:required,rotulo:required.length?"Preparo pendente":day.ckok?"Preparo concluído":"Confirmar preparo"},regras:{marcadas:marked,total:rules.length,rotulo:`Regras pessoais: ${marked}/${rules.length} · opcionais`},revisao:{completa:!!day.posop,rotulo:day.posop?"Revisão concluída":"Revisão pendente"},consultaLivre:true}}const states=Object.freeze({pendente:"aguardando",na_fila:"aguardando",aguardando:"aguardando",processando:"processando",gerando:"processando",running:"processando",feito:"concluído",concluido:"concluído",completed:"concluído",erro:"falhou",falhou:"falhou",failed:"falhou",cancelado:"cancelado",cancelled:"cancelado"});function jobState(job={}){const estado=states[job.status||job.estado]||"aguardando";return{estado:estado,terminal:["concluído","falhou","cancelado"].includes(estado),retomavel:estado==="falhou"||estado==="aguardando",tentativas:Math.max(0,Number(job.tentativas)||0),atualizado:job.atualizado||job.concluido||job.criado||null}}const symbols=Object.freeze({IBOV:{yahoo:"^BVSP",tradingview:"BMFBOVESPA:IBOV",moeda:"BRL"},WIN:{yahoo:null,tradingview:"BMFBOVESPA:WIN1!",moeda:"BRL"},WDO:{yahoo:null,tradingview:"BMFBOVESPA:WDO1!",moeda:"BRL"},DIFUT:{yahoo:null,tradingview:"BMFBOVESPA:DI1F2027",moeda:"BRL"},USTEC:{yahoo:"^NDX",tradingview:"NASDAQ:NDX",moeda:"USD"},VIX:{yahoo:"^VIX",tradingview:"CBOE:VIX",moeda:"USD"},DXY:{yahoo:"DX-Y.NYB",tradingview:"TVC:DXY",moeda:"USD"},EWZ:{yahoo:"EWZ",tradingview:"AMEX:EWZ",moeda:"USD"},BRENT:{yahoo:"BZ=F",tradingview:"ICEEUR:BRN1!",moeda:"USD"},USD_BRL:{yahoo:"BRL=X",tradingview:"FX_IDC:USDBRL",moeda:"BRL"},BTCUSD:{yahoo:"BTC-USD",tradingview:"COINBASE:BTCUSD",moeda:"USD"}});function asset(ticker){const id=String(ticker||"").trim().toUpperCase().replace(/\.SA$/,"");const base=symbols[id]||(/^[A-Z]{4}\d{1,2}$/.test(id)?{yahoo:id+".SA",tradingview:"BMFBOVESPA:"+id,moeda:"BRL"}:{yahoo:id,tradingview:null,moeda:null});return{id:id,...base,fuso:base.moeda==="BRL"?"America/Sao_Paulo":"America/New_York",contrato:/^(WIN|WDO|DI)/.test(id)?"Conferir vencimento na fonte":null,atrasoEsperado:"Depende do provedor; conferir horário do dado"}}function quality(data={},now=Date.now()){if(data.demo)return"demonstrativo";if(!Number.isFinite(data.valor)||!data.em||!data.fonte)return"indisponível";const age=now-Date.parse(data.em);if(!Number.isFinite(age)||age<-6e4)return"indisponível";return age>864e5?"antigo":age>15*6e4?"atrasado":data.tempoReal===true?"tempo real":"recente"}function fiscalCoverage(month,trades=[],notes=[],confirmed={}){const ts=trades.filter(t=>String(t.dtx||t.dt||"").slice(0,7)===month),ns=notes.filter(n=>String(n.d||"").slice(0,7)===month);const ids=new Set(ns.flatMap(n=>n.trade_ids||n.operacoes_ids||[]));const uncovered=ts.filter(t=>!ids.has(t.id));const fingerprint=JSON.stringify({trades:ts,notas:ns});const done=!!ns.length&&confirmed.fingerprint===fingerprint;return{estado:done?"apuração conferida":ns.length?"importação parcial":"estimativa pelo diário",conferida:done,notas:ns.length,operacoes:ts.length,semVinculo:uncovered.map(t=>t.id),fingerprint:fingerprint}}function snapshot(data,{tipo:tipo="relatorio",gerado:gerado=(new Date).toISOString(),id:id}={}){const content=JSON.parse(JSON.stringify(data));return{versao:1,id:id||tipo+":"+gerado,tipo:tipo,gerado_em:gerado,dados_em:data?.dados_em||data?.gerado||null,fonte:content.fontes||[],conteudo:content}}return Object.freeze({routes:routes,route:route,dayState:dayState,jobState:jobState,asset:asset,quality:quality,fiscalCoverage:fiscalCoverage,snapshot:snapshot})});
;
/* === runtime-dominios.js === */
/* Gerado de src/navigation/runtime-dominios.js · SHA256 161a04cb6a44c71e2f1ff68198b48d0ae9d224808f990ae186d0bb83c8fdfbfe */
(function(w,d){"use strict";const owner=()=>{try{return SESS?.uid||"local"}catch{return"local"}};const storage=()=>w.APP_STORAGE||w.localStorage,key=()=>`diario-contexto-v1:${owner()}`;let activeOwner="",values={};function sync(){const uid=owner();if(activeOwner!==uid){activeOwner=uid;try{values=JSON.parse(storage().getItem(key())||"{}")}catch{values={}}}return values}w.DiarioContexto={get(name,fallback=null){const v=sync()[name];return v===undefined?fallback:v},set(name,value){sync()[name]=value;try{storage().setItem(key(),JSON.stringify(values))}catch{}},owner:owner,clear(){values={};try{storage().removeItem(key())}catch{}}};const scopes=new Map;let route="",generation=0;function scope(name){if(scopes.has(name))return scopes.get(name);const cleanups=new Set,api={timeout(fn,ms){const id=setTimeout(()=>{cleanups.delete(stop);fn()},ms);const stop=()=>clearTimeout(id);cleanups.add(stop);return stop},interval(fn,ms){const id=setInterval(()=>{if(!d.hidden)fn()},ms);const stop=()=>clearInterval(id);cleanups.add(stop);return stop},listen(target,event,fn,options){target.addEventListener(event,fn,options);const stop=()=>target.removeEventListener(event,fn,options);cleanups.add(stop);return stop},observe(target,fn,options){if(!target)return()=>{};const observer=new MutationObserver(fn);observer.observe(target,options);const stop=()=>observer.disconnect();cleanups.add(stop);return stop},add(fn){cleanups.add(fn);return fn},dispose(){for(const fn of cleanups){try{fn()}catch{}}cleanups.clear();scopes.delete(name)},get size(){return cleanups.size}};scopes.set(name,api);return api}w.DiarioCiclos={scope:scope,enter(next){if(next===route)return;for(const[name,s]of scopes)if(name.startsWith("tela:"))s.dispose();const previous=route;route=next;generation++;d.dispatchEvent(new CustomEvent("diario:tela",{detail:{anterior:previous,atual:next,generation:generation}}))},get stats(){return{tela:route,generation:generation,escopos:[...scopes].map(([name,s])=>({name:name,recursos:s.size}))}}};const redact=s=>String(s||"").replace(/(?:Bearer\s+|(?:api[_-]?key|token|password|senha|secret)\s*[:=]\s*)[^\s,;"}]+/gi,"[credencial removida]").replace(/\b(?:eyJ[\w-]+\.[\w-]+\.[\w-]+|sk-[\w-]+|AIza[\w-]+)\b/g,"[credencial removida]").replace(/([?&](?:key|token|apikey|access_token|secret)=)[^&\s]+/gi,"$1[removido]").replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g,"[email removido]");function incidents(){return w.DiarioContexto.get("diagnostico",[])}w.DiarioDiagnostico={redact:redact,incident(event){if(event.cancelamentoEsperado||/^(AbortError|SESSION_CHANGED)$/.test(event.codigo||""))return null;const now=Date.now(),msg=redact(event.mensagem||"Falha de consulta").slice(0,300),endpoint=redact(event.endpoint||"").split("?")[0].slice(0,160),tela=event.tela||(()=>{try{return tab}catch{return""}})(),id=[tela,endpoint,event.ativo||"",msg].join("|"),list=incidents(),previous=list.find(x=>x.chave===id&&now-x.em<3e5);if(previous){previous.vezes++;previous.ultimo=now;previous.estado=event.estado||"falhou"}else list.unshift({id:crypto.randomUUID(),chave:id,em:now,ultimo:now,vezes:1,versao:w.DIARIO_RELEASE?.version,tela:tela,endpoint:endpoint,ativo:String(event.ativo||"").slice(0,40),tentativa:event.tentativa||1,mensagem:msg,estado:event.estado||"falhou"});w.DiarioContexto.set("diagnostico",list.slice(0,100));if(!previous&&typeof erGrava==="function")erGrava(msg,JSON.stringify({endpoint:endpoint,tela:tela,ativo:event.ativo,tentativa:event.tentativa,estado:event.estado}));return previous?.id||list[0].id},recover({endpoint:endpoint,ativo:ativo}){const list=incidents();for(const x of list)if(x.endpoint===endpoint&&(!ativo||x.ativo===ativo)&&x.estado!=="recuperado"){x.estado="recuperado";x.recuperado=Date.now()}w.DiarioContexto.set("diagnostico",list)},list:incidents}})(window,document);
;
/* === analises-modelo.js === */
/* Gerado de src/analysis/analises-modelo.js · SHA256 5362357e694552a54f4ac07bd61ac98453d9046c63a63d710308ac87af46a116 */
(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.DiarioAnalisesModelo=api})(typeof globalThis==="undefined"?this:globalThis,function(){"use strict";const disclaimer="Análise com fins educacionais, não é recomendação individual.";const modes=Object.freeze({ANALISE:"Análise completa",RESULTADO:"Último resultado",COMPARE:"Comparar ativos",TECNICO:"Análise técnica",CARTEIRA:"Carteira",AGENDA:"Agenda da semana",PROVA:"Modo prova",EXPLIQUE:"Explicar conceito",AUDITORIA:"Auditoria dos números"});const clean=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toUpperCase();function command(input){const raw=String(input||"").trim();if(raw.length>2400)throw Error("Use até 2.400 caracteres por comando.");let[mode,...tail]=clean(raw).split(/\s+/);if(mode==="MODO"&&tail[0]==="PROVA"){mode="PROVA";tail.shift()}if(!modes[mode])throw Error("Use ANALISE, RESULTADO, COMPARE, TÉCNICO, CARTEIRA, AGENDA, MODO PROVA, EXPLIQUE ou AUDITORIA.");const text=tail.join(" ");let tickers=[];if(mode==="AUDITORIA"||mode!=="EXPLIQUE"&&/\b(APENAS|SO|SOMENTE)\s+(AUDITORIA|CONFERENCIA)\b/.test(text)){const tk=text.match(/\b[A-Z]{4}\d{1,2}\b/);if(!tk)throw Error("Informe o ticker da B3 a auditar (ex.: AUDITORIA PRIO3).");return{modo:mode,tickers:[tk[0]],texto:raw,conceito:null,modulo:null,auditoria:true}}if(["ANALISE","RESULTADO","COMPARE","TECNICO","CARTEIRA"].includes(mode)){tickers=[...new Set(text.replace(/\bX\b/g," ").split(/[,;\s]+/).filter(Boolean))];if(tickers.some(t=>!/^[A-Z]{4}\d{1,2}$/.test(t)&&!/^[A-Z]{1,5}(?:[.-][A-Z])?$/.test(t)))throw Error("Informe tickers da B3 (PETR4, BBAS3, BOVA11) ou dos EUA (AAPL, NVDA, IVV).");const min=mode==="COMPARE"?2:1,max=mode==="COMPARE"?4:mode==="CARTEIRA"?12:1;if(tickers.length<min||tickers.length>max)throw Error(mode==="COMPARE"?"Compare de 2 a 4 ativos.":`Informe entre ${min} e ${max} ativo(s).`)}if(mode==="EXPLIQUE"&&!text)throw Error("Informe o conceito que quer estudar.");return{modo:mode,tickers:tickers,texto:raw,conceito:mode==="EXPLIQUE"?raw.replace(/^\S+\s*/,""):null,modulo:mode==="PROVA"&&/\b(CB|CG1|CT1)\b/.test(text)?text.match(/\b(CB|CG1|CT1)\b/)[1]:null}}function change(current,previous){if(!Number.isFinite(current)||!Number.isFinite(previous)||previous===0)return null;return(current-previous)/Math.abs(previous)*100}function cagr(first,last,years){if(!(first>0&&last>0&&years>0))return null;return((last/first)**(1/years)-1)*100}function plan(entry,stop,target){if(![entry,stop,target].every(Number.isFinite)||entry<=0||stop<=0||target<=0||entry===stop)return null;const side=stop<entry?1:-1;if((target-entry)*side<=0)return null;const risk=Math.abs(entry-stop);return{risco:risk,risco_pct:risk/entry*100,retorno:Math.abs(target-entry),retorno_pct:Math.abs(target-entry)/entry*100,vezes_risco:Math.abs(target-entry)/risk,formula:"R = |entrada − stop|; retorno/R = |alvo − entrada| ÷ R; % = diferença ÷ entrada × 100"}}function dcf({fcf:fcf,growth:growth,wacc:wacc,terminal:terminal,years:years=5,debt:debt=0,shares:shares}){if(![fcf,growth,wacc,terminal,debt,shares].every(Number.isFinite)||fcf<=0||shares<=0||wacc<=terminal||wacc<=0||growth<=-1||years<1||years>20)return null;let pv=0,flow=fcf;for(let i=1;i<=years;i++){flow*=1+growth;pv+=flow/(1+wacc)**i}const perpetual=flow*(1+terminal)/(wacc-terminal);return{valor_empresa:pv+perpetual/(1+wacc)**years,preco:(pv+perpetual/(1+wacc)**years-debt)/shares,formula:"EV = Σ FCFFt/(1+WACC)^t + [FCFFn×(1+g)/(WACC−g)]/(1+WACC)^n; preço = (EV−dívida líquida)/ações"}}const escape=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));function safeUrl(s){try{const u=new URL(String(s));return u.protocol==="https:"&&!u.username&&!u.password?u.href:null}catch{return null}}function markdown(text){const inline=s=>escape(s).replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g,(_,title,url)=>{const u=safeUrl(url.replace(/&amp;/g,"&"));return u?`<a href="${escape(u)}" target="_blank" rel="noopener noreferrer">${title}</a>`:title}).replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>");const lines=String(text||"").split("\n");let out="",table=false;for(const line of lines){if(/^\s*\|/.test(line)){if(/^\s*\|[\s:|\-]+\|\s*$/.test(line))continue;const cells=line.trim().replace(/^\||\|$/g,"").split("|");if(!table){out+='<div class="an-table"><table><tbody>';table=true}out+="<tr>"+cells.map(v=>"<td>"+inline(v.trim())+"</td>").join("")+"</tr>";continue}if(table){out+="</tbody></table></div>";table=false}const h=/^(#{1,4})\s+(.+)/.exec(line);out+=h?`<h${Math.min(4,h[1].length+1)}>${inline(h[2])}</h${Math.min(4,h[1].length+1)}>`:line.trim()?"<p>"+inline(line)+"</p>":""}if(table)out+="</tbody></table></div>";return out}const market=t=>/^[A-Z]{4}\d{1,2}$/.test(String(t||""))?"B3":"EUA";return Object.freeze({disclaimer:disclaimer,modes:modes,command:command,market:market,change:change,cagr:cagr,plan:plan,dcf:dcf,escape:escape,safeUrl:safeUrl,markdown:markdown})});
;
/* === sync-recovery.js === */
/* Fila de recuperação da sincronização. Dados continuam no armazenamento local da conta. */
(function (root) {
  'use strict';
  function recuperavel(error) {
    if (!error || error.code === 'SESSION_CHANGED') return false;
    if (error.status) return [408, 409, 425, 429].includes(error.status) || error.status >= 500;
    return /fetch|network|offline|load failed|timeout|timed out|abort/i.test(String(error.message || error));
  }
  function criar({ owner, run, changed = () => {}, schedule = setTimeout, cancel = clearTimeout, online = () => root.navigator?.onLine !== false }) {
    let timer = null, attempt = 0, account = null;
    const limpar = () => { if (timer !== null) cancel(timer); timer = null; attempt = 0; account = null; };
    const failed = error => {
      const uid = owner();
      if (!uid || !recuperavel(error)) { limpar(); return false; }
      if (account !== uid) { limpar(); account = uid; }
      if (timer !== null) cancel(timer);
      const delay = Math.min(120000, 3000 * 2 ** Math.min(attempt++, 6));
      changed({ state: 'pending', delay, attempt, owner: uid });
      timer = schedule(async () => {
        timer = null;
        if (owner() !== uid) { limpar(); return; }
        if (!online()) { failed(new Error('offline')); return; }
        await run();
      }, delay);
      return true;
    };
    return { failed, saved() { limpar(); changed({ state: 'synced' }); }, clear: limpar, get pending() { return timer !== null; } };
  }
  const api = { criar, recuperavel };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.DiarioSyncRecovery = api;
})(typeof window === 'undefined' ? globalThis : window);
;
/* === estudos-modelo.js === */
/* Regras compartilhadas por Foco, registros e painéis de Estudos. Sem acesso à rede. */
(function (root) {
  'use strict';
  function minutos(value) {
    if (value == null || String(value).trim() === '') return null;
    const number = Number(String(value).replace(',', '.'));
    return Number.isFinite(number) && Number.isInteger(number) && number >= 30 && number <= 6000 ? number : null;
  }
  function dataValida(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
    const date = new Date(value + 'T12:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }
  function realizada(date, today) { return dataValida(date) && date <= today; }
  function sessoes(log, date, subject) {
    return (log || []).map((entry, index) => ({ entry, index })).filter(({ entry }) =>
      entry && entry.d === date && entry.mat === subject && !entry.reg && Number.isFinite(entry.min) && Number.isInteger(entry.min) && entry.min > 0);
  }
  function meta(value) {
    const number = minutos(value);
    return { min: number ?? 180, definida: number !== null };
  }
  function normalizar(value) { return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  root.EstudosModelo = Object.freeze({ minutos, dataValida, realizada, sessoes, meta, normalizar });
})(typeof window === 'undefined' ? globalThis : window);
;
/* === src/shared/sessoes-mercado.js === */
/* Calendário público por instrumento. Sem rede, timers ou dados privados.
 * Fora da cobertura verificada retorna desconhecido; feriado bancário não fecha bolsa. */
(function(root){
 'use strict';
 if(root.DiarioSessoes)return;
 const sources=Object.freeze({
  b3:'https://www.b3.com.br/pt_br/noticias/calendario-de-negociacao-da-b3-confira-o-funcionamento-da-bolsa-em-2026.htm',
  b3_2027:'https://www.b3.com.br/pt_br/solucoes/plataformas/puma-trading-system/para-participantes-e-traders/calendario-de-negociacao/feriados/',
  hours:'https://www.b3.com.br/pt_br/solucoes/plataformas/puma-trading-system/para-participantes-e-traders/horario-de-negociacao/',
  us:'https://www.nyse.com/trade/hours-calendars',nasdaq:'https://www.nasdaqtrader.com/Trader.aspx?id=Calendar',
  cme:'https://www.cmegroup.com/markets/equities/sp-500-and-nasdaq-100-futures.html'
 });
 /* v811: cobertura 2027 — B3 (12 dias sem pregão; 01/05, 20/11 e 25/12 caem no sábado) e NYSE/Nasdaq
    (comunicado NYSE Group 2026–2028). Fora desses anos o estado continua 'desconhecido'. */
 const brClosed=new Set([...['01-01','02-16','02-17','04-03','04-21','05-01','06-04','09-07','10-12','11-02','11-20','12-24','12-25','12-31'].map(x=>'2026-'+x),
  ...['01-01','02-08','02-09','03-26','04-21','05-27','09-07','10-12','11-02','11-15','12-24','12-31'].map(x=>'2027-'+x)]);
 const usClosed=new Set([...['01-01','01-19','02-16','04-03','05-25','06-19','07-03','09-07','11-26','12-25'].map(x=>'2026-'+x),
  ...['01-01','01-18','02-15','03-26','05-31','06-18','07-05','09-06','11-25','12-24'].map(x=>'2027-'+x)]);
 const usEarly=new Set(['2026-11-27','2026-12-24','2027-11-26']);
 const COBERTURA=/^(2026|2027)-\d\d-\d\d$/;
 const brCinzas=new Set(['2026-02-18','2027-02-10']);
 const formats=new Map();
 const US_23H_DESDE='2026-12-07',OVERNIGHT_INI=1260; // 1º pregão com overnight: segunda 07/12 (abre domingo 06/12, 21h ET)
 function local(now,tz){
  let fmt=formats.get(tz);if(!fmt){fmt=new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',weekday:'short',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});formats.set(tz,fmt);}
  const p=Object.fromEntries(fmt.formatToParts(new Date(now)).map(x=>[x.type,x.value]));
  return {date:p.year+'-'+p.month+'-'+p.day,minute:+p.hour*60 + +p.minute,weekend:['Sat','Sun'].includes(p.weekday),day:p.weekday};
 }
 function shift(d,n){return new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);}
 function tradingDay(market,d){
  const w=new Date(d+'T12:00:00Z').getUTCDay();if(w===0||w===6)return false;
  if(!COBERTURA.test(d))return null;
  return !(market==='B3'?brClosed:usClosed).has(d);
 }
 function adjacent(market,d,direction){for(let i=1;i<=14;i++){const day=shift(d,i*direction),v=tradingDay(market,day);if(v===null)return null;if(v)return day;}return null;}
 function dst(now){const parts=local(now,'America/New_York'),utc=new Date(now);return (utc.getUTCHours()*60+utc.getUTCMinutes()-parts.minute+1440)%1440===240;}
 function session(instrument,now=Date.now()){
  const id=String(instrument||'B3').toUpperCase();
  if(!Number.isFinite(new Date(now).getTime()))return {instrument:id,state:'desconhecido',reason:'Data inválida'};
  if(['CRYPTO','BTC','ETH','SOL'].includes(id))return {instrument:id,state:'regular',tradable:true,phase:'during',source:'Mercado cripto 24/7',date:local(now,'UTC').date};
  const br=['B3','WIN','WDO','DI'].includes(id),us=['NYSE','NASDAQ','US'].includes(id);
  if(!br&&!us){
   if(['ES','NQ'].includes(id)){
    const c=local(now,'America/Chicago'),u=local(now,'America/New_York');
    /* v1486: a véspera de feriado/pregão curto é dia normal na CME; só a sessão que reabre às 17h CT (pertence ao dia especial) fica a conferir.
       Antes, 23/12 e 31/12 inteiros ficavam 'desconhecido' e o ES sumia das telas. */
    const especial=d=>usClosed.has(d)||usEarly.has(d);
    const special=especial(u.date)||(especial(shift(u.date,1))&&c.minute>=1020);
    if(special||!COBERTURA.test(u.date))return {instrument:id,state:'desconhecido',tradable:false,phase:'post',reason:'Conferir grade especial CME por contrato',source:sources.cme};
    const closed=c.day==='Sat'||(c.day==='Sun'&&c.minute<1020)||(c.day==='Fri'&&c.minute>=960);
    const pause=c.minute>=960&&c.minute<1020;
    return {instrument:id,state:closed?'fechado':pause?'intervalo':'regular',tradable:!closed&&!pause,phase:closed||pause?'post':'during',source:sources.cme};
   }
   return {instrument:id,state:'desconhecido',tradable:false,phase:'post',reason:'Sessão depende do contrato, praça e provedor; não inferir por bolsa americana',source:null};
  }
  const market=br?'B3':'US',p=local(now,br?'America/Sao_Paulo':'America/New_York'),valid=tradingDay(market,p.date);
  const base={instrument:id,date:p.date,source:br?sources.b3:sources.us,nextDate:adjacent(market,p.date,1),previousDate:adjacent(market,p.date,-1),tradable:false,verified:valid!==null};
  /* v1297: bolsa americana 23/5 (Nasdaq e NYSE Arca, a partir de domingo 06/12/2026 às 21h ET).
     Overnight 21h–4h ET pertence ao pregão do dia seguinte; pausa 20h–21h ET; pré 4h–9h30; regular 9h30–16h; pós 16h–20h.
     `tradable` continua sendo só o pregão regular (execução, fechamento oficial e backtests); `negociando` cobre as sessões estendidas. */
  if(us){
   const amanha=shift(p.date,1);
   const noturnoTarde=p.minute>=OVERNIGHT_INI&&tradingDay('US',amanha)===true&&amanha>=US_23H_DESDE;
   const noturnoCedo=p.minute<240&&valid===true&&p.date>=US_23H_DESDE;
   if(noturnoTarde||noturnoCedo){
    const sd=noturnoTarde?amanha:p.date;
    return {...base,date:sd,nextDate:sd,previousDate:adjacent('US',sd,-1),state:'overnight',sessao:'overnight',negociando:true,phase:'pre',open:570,close:usEarly.has(sd)?780:960,early:usEarly.has(sd),verified:true,
     reason:'Sessão overnight (21h–4h ET) do pregão de '+sd.slice(8,10)+'/'+sd.slice(5,7)+'; liquidez menor que no pregão regular'};
   }
   if(valid===true&&p.minute>=1200&&p.minute<OVERNIGHT_INI&&tradingDay('US',amanha)===true&&amanha>=US_23H_DESDE&&!usEarly.has(p.date))
    return {...base,state:'post',sessao:'intervalo',negociando:false,phase:'post',open:570,close:960,reason:'Pausa diária 20h–21h ET antes da sessão overnight'};
  }
  if(valid===null)return {...base,state:'desconhecido',phase:'post',reason:'Calendário fora da cobertura verificada (2026–2027)'};
  if(!valid)return {...base,state:'fechado',phase:'post',reason:p.weekend?'Fim de semana':'Feriado da bolsa'};
  const special=br&&brCinzas.has(p.date);
  const open=br?(special?780:id==='B3'?600:540):570;
  const close=br?(id==='WIN'?1105:id==='WDO'?1110:id==='DI'?1080:dst(now)?1020:1080):(usEarly.has(p.date)?780:960);
  const auction=br&&id==='B3'&&p.minute>=close-5&&p.minute<close;
  let state=p.minute<open?'pre':p.minute<close?(auction?'leilao':'regular'):'post';
  // Horários estendidos são possibilidades da praça, não comprovação de negócios de uma ADR.
  if(us&&p.minute<240)state='fechado';
  if(us&&p.minute>=(usEarly.has(p.date)?1020:1200))state='fechado';
  const sessao=!us?state:state==='fechado'?'fechado':state==='pre'?'pre':state==='post'?'pos':'regular';
  return {...base,nextDate:p.minute<open?p.date:base.nextDate,state,sessao,negociando:us?sessao!=='fechado':state==='regular'||state==='leilao',open,close,early:usEarly.has(p.date),special,tradable:state==='regular',phase:p.minute<open?'pre':p.minute<close?'during':'post'};
 }
 function context(now=Date.now(),manual){
  const b3=session('B3',now),win=session('WIN',now),wdo=session('WDO',now),us=session('NYSE',now),br=local(now,'America/Sao_Paulo');
  const weekend=br.weekend,closed=b3.state==='fechado',autoPhase=win.phase==='during'||wdo.phase==='during'?'during':win.phase;
  const mode=weekend?'cripto_macro':closed?'b3_fechada':autoPhase==='pre'?'pre':autoPhase==='during'?'pregao':'pos';
  const anchorDate=b3.phase==='post'&&!closed&&b3.verified?b3.date:b3.previousDate;
  const anchorSession=anchorDate?session('B3',Date.parse(anchorDate+'T15:00:00Z')):null;
  const anchorAt=anchorSession?.close?new Date(Date.parse(anchorDate+'T03:00:00Z')+anchorSession.close*60000).toISOString():null;
  return {at:new Date(now).toISOString(),anchorAt,b3,win,wdo,us,nasdaq:session('NASDAQ',now),es:session('ES',now),nq:session('NQ',now),crypto:session('CRYPTO',now),mode,
   phase:['pre','during','post'].includes(manual)?manual:autoPhase,manual:['pre','during','post'].includes(manual),
   anchorDate,
   priorities:weekend?['cripto','macro','agenda']:closed?['adr','ewz','eua','commodities','macro','agenda']:autoPhase==='pre'?['adr','ewz','futuros','juros','commodities','agenda','balancos','opcoes']:autoPhase==='during'?['urgente','b3','juros','cambio','agenda','opcoes']:['fechamento','fato_relevante','adr','commodities','proxima_sessao'],
   warning:b3.verified===false?'Calendário requer atualização':us.state==='fechado'&&b3.tradable?'EUA fechados: referências americanas podem estar congeladas; liquidez pode ser menor.':null};
 }
 function nextTransition(now=Date.now()){
  const signature=c=>[c.mode,c.b3.state,c.win.state,c.wdo.state,c.us.state,c.es.state,c.b3.date].join('|');
  const current=signature(context(now)),candidates=[];
  const grades=[['America/Sao_Paulo',[0,540,600,780,1015,1020,1075,1080,1105,1110]],['America/New_York',[0,240,570,780,960,1020,1200,1260]],['America/Chicago',[0,960,1020]]];
  for(const [zone,minutes] of grades){
   const date=local(now,zone).date;
   for(let day=0;day<=1;day++)for(const minute of minutes){
    const target=shift(date,day),nominal=Date.parse(target+'T00:00:00Z')+minute*60000;
    let at=nominal;
    for(let i=0;i<2;i++){const p=local(at,zone);const observed=Date.parse(p.date+'T00:00:00Z')+p.minute*60000;at+=nominal-observed;}
    if(at>now+500&&at<=now+24*3600000)candidates.push(at);
   }
  }
  for(const at of [...new Set(candidates)].sort((a,b)=>a-b))if(signature(context(at))!==current)return at;
  return now+24*3600000;
 }
 root.DiarioSessoes=Object.freeze({session,context,nextTransition,local,shift,tradingDay,adjacent,sources,version:3,us23h:US_23H_DESDE,coverage:'2026-2027',
  /* v1644: calendário para a tela CDR do Terminal (só leitura). */ calendario:Object.freeze({brClosed,usClosed,usEarly,brCinzas})});
})(typeof window!=='undefined'?window:globalThis);
;
/* === src/operations/plano-execucao.js === */
/* v811 — Resultado da sessão e Plano × Execução.
   Funções puras: recebem registros já salvos e devolvem números e comparações.
   Nada é inventado: sem dado comparável, o item sai como "Dados insuficientes".
   Sem rede, sem timers, sem Supabase. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioPlanoExecucao = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const num = (x) => {
    if (x == null || x === '') return null;
    const n = typeof x === 'number' ? x : Number(String(x).replace(/\s/g, '').replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  };
  const dataSaida = (t) => String(t.dtx || t.dt || '').slice(0, 10);
  const dataEntrada = (t) => String(t.dt || '').slice(0, 10);
  const fechada = (t) => num(t.exit) != null;
  const MOD = { D: 'dt', S: 'sw', O: 'op' };
  const NOME_MOD = { dt: 'Day trade', sw: 'Swing', op: 'Opções', ex: 'EUA/Forex' };
  function modalidade(t) {
    if (t.forex || /USD/i.test(String(t.moeda || ''))) return 'ex';
    return MOD[t.tipo] || MOD[t.tp] || '';
  }
  const brl = (n) => (n < 0 ? '−' : '') + 'R$ ' + Math.abs(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const vezes = (n) => (n < 0 ? '−' : n > 0 ? '+' : '') + Math.abs(n).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '× o risco';

  /* Resultado realizado do dia.
     - Conta pela data de SAÍDA (posição aberta ontem e encerrada hoje entra hoje).
     - Posição aberta (inclusive carregada de outro pregão ou reaberta) nunca entra como realizada.
     - Saídas parciais registradas como registros separados (ex.: importação do Profit) somam
       cada uma com sua própria quantidade.
     - Basta um registro encerrado sem P&L calculável para o total virar "insuficiente". */
  function resultadoSessao(trades, dia, deps) {
    const pl = deps && deps.pl;
    const lista = Array.isArray(trades) ? trades : [];
    const encerradas = lista.filter((t) => fechada(t) && dataSaida(t) === dia);
    const abertas = lista.filter((t) => !fechada(t));
    const abertasHoje = abertas.filter((t) => dataEntrada(t) === dia);
    const valores = encerradas.map((t) => ({ t, v: num(pl ? pl(t) : null) }));
    const validas = valores.filter((x) => x.v != null);
    const insuficiente = !encerradas.length || validas.length !== encerradas.length;
    const realizado = insuficiente ? null : Math.round(validas.reduce((s, x) => s + x.v, 0) * 100) / 100;
    const acertos = validas.filter((x) => x.v > 0).length;
    return {
      encerradas: encerradas.length,
      abertas: abertas.length,
      abertasHoje: abertasHoje.length,
      validas: validas.length,
      semResultado: encerradas.length - validas.length,
      realizado,
      acertos,
      taxa: insuficiente ? null : (100 * acertos) / validas.length,
      insuficiente,
      motivo: !encerradas.length ? 'Nenhuma operação encerrada nesta data.'
        : insuficiente ? (encerradas.length - validas.length) + ' operação(ões) encerrada(s) sem resultado calculável (preço ou valor por ponto inválido).'
        : '',
    };
  }

  /* Plano congelado na conclusão do preparo; se não existir, usa o plano atual e avisa. */
  function planoDoDia(dia) {
    const d = dia || {};
    if (d.planoSnap && typeof d.planoSnap === 'object') return { ...d.planoSnap, congelado: true };
    const p = d.pl2 || {};
    return { metaDia: d.metaDia, maxP: d.maxP, max: p.max, vies: p.vies, mods: p.mods || [], txt: p.txt, stopConfirmado: !!(d.cl && d.cl.p_stop), congelado: false };
  }

  function linha(item, planejado, executado, diferenca, evidencia, status) {
    return { item, planejado, executado, diferenca, evidencia, status };
  }

  /* Plano × Execução da sessão e de cada operação.
     status: 'ok' (seguiu o plano), 'desvio' (fugiu do plano), 'info' (sem regra), 'sem_dados'. */
  function compararPlano(diaRegistro, trades, dia, deps) {
    const pl = (deps && deps.pl) || (() => null);
    const risco = (deps && deps.risco) || (() => null);
    const plano = planoDoDia(diaRegistro);
    const lista = (Array.isArray(trades) ? trades : []).filter((t) => dataEntrada(t) === dia || (fechada(t) && dataSaida(t) === dia));
    const res = resultadoSessao(trades, dia, { pl });
    const sessao = [];
    const max = num(plano.max);
    sessao.push(max > 0
      ? linha('Quantidade de operações', 'até ' + max, String(lista.length), lista.length > max ? '+' + (lista.length - max) + ' acima do limite' : 'dentro do limite',
        lista.length + ' registro(s) com entrada ou saída em ' + dia.split('-').reverse().join('/'), lista.length > max ? 'desvio' : 'ok')
      : linha('Quantidade de operações', 'Sem limite definido', String(lista.length), '—', 'Defina "Máximo de trades" no preparo para comparar.', 'sem_dados'));
    const maxP = num(plano.maxP);
    if (!(maxP > 0)) sessao.push(linha('Perda máxima do dia', 'Sem limite definido', res.realizado == null ? 'Dados insuficientes' : brl(res.realizado), '—', 'Defina "Perda máxima" no preparo.', 'sem_dados'));
    else if (res.realizado == null) sessao.push(linha('Perda máxima do dia', brl(-maxP), 'Dados insuficientes', '—', res.motivo, 'sem_dados'));
    else sessao.push(linha('Perda máxima do dia', brl(-maxP), brl(res.realizado), res.realizado < -maxP ? 'ultrapassou em ' + brl(-maxP - res.realizado).replace('−', '') : 'dentro do limite',
      res.encerradas + ' operação(ões) encerrada(s)', res.realizado < -maxP ? 'desvio' : 'ok'));
    const meta = num(plano.metaDia);
    if (meta > 0 && res.realizado != null) sessao.push(linha('Meta do dia', brl(meta), brl(res.realizado), res.realizado >= meta ? 'atingida' : 'não atingida', 'Meta é referência, não obrigação de operar.', 'info'));
    const vies = String(plano.vies || '');
    if (vies === 'compra' || vies === 'venda') {
      const contra = lista.filter((t) => (vies === 'compra' ? t.side === 'V' : t.side === 'C'));
      sessao.push(linha('Viés do dia', vies === 'compra' ? 'Compra' : 'Venda', lista.length ? (lista.length - contra.length) + ' a favor · ' + contra.length + ' contra' : 'Nenhuma operação',
        contra.length ? contra.length + ' operação(ões) contra o viés' : 'alinhado', contra.map((t) => t.ativo || 'Ativo').join(', ') || '—', contra.length ? 'desvio' : 'ok'));
    } else sessao.push(linha('Viés do dia', vies === 'neutro' ? 'Neutro' : 'Não definido', '—', '—', vies === 'neutro' ? 'Viés neutro: sem comparação de direção.' : 'Defina o viés no preparo.', vies === 'neutro' ? 'info' : 'sem_dados'));
    const mods = Array.isArray(plano.mods) ? plano.mods : [];
    if (mods.length) {
      const fora = lista.filter((t) => { const m = modalidade(t); return m && !mods.includes(m); });
      sessao.push(linha('Foco operacional', mods.map((m) => NOME_MOD[m] || m).join(', '), lista.length ? lista.length - fora.length + ' no foco · ' + fora.length + ' fora' : 'Nenhuma operação',
        fora.length ? fora.length + ' fora do foco' : 'no foco', fora.map((t) => (t.ativo || 'Ativo') + ' (' + (NOME_MOD[modalidade(t)] || '?') + ')').join(', ') || '—', fora.length ? 'desvio' : 'ok'));
    }
    const semStop = lista.filter((t) => num(t.stop) == null);
    sessao.push(linha('Stop definido antes da entrada', plano.stopConfirmado ? 'Confirmado no preparo' : 'Não confirmado', lista.length ? (lista.length - semStop.length) + ' de ' + lista.length + ' com stop' : 'Nenhuma operação',
      semStop.length ? semStop.length + ' sem stop registrado' : 'todas com stop', semStop.map((t) => t.ativo || 'Ativo').join(', ') || '—', semStop.length ? 'desvio' : lista.length ? 'ok' : 'info'));

    const porTrade = lista.map((t) => {
      const linhas = [];
      const entrada = num(t.entry), stop = num(t.stop), alvo = num(t.target), saida = num(t.exit);
      const r = num(risco(t)), v = num(pl(t));
      const dir = t.side === 'C' ? 1 : -1;
      if (stop == null) linhas.push(linha('Stop', 'Não registrado', saida == null ? 'Aberta' : 'Saída ' + saida, '—', 'Sem stop não há risco planejado para comparar.', 'desvio'));
      else if (saida == null) linhas.push(linha('Stop', String(stop), 'Posição aberta', '—', 'Comparação só após a saída.', 'info'));
      else if (r > 0 && v != null) {
        const x = v / r;
        linhas.push(linha('Risco', brl(-r) + ' (stop ' + stop + ')', brl(v) + ' · ' + vezes(x), x < -1.05 ? 'perda maior que o risco planejado' : 'dentro do risco',
          'entrada ' + entrada + ' · saída ' + saida, x < -1.05 ? 'desvio' : 'ok'));
      } else linhas.push(linha('Risco', 'stop ' + stop, saida == null ? 'Aberta' : 'Dados insuficientes', '—', 'Quantidade, valor por ponto ou preço inválido.', 'sem_dados'));
      if (alvo != null && saida != null && entrada != null) {
        const atingiu = (saida - alvo) * dir >= 0;
        const parcial = !atingiu && (saida - entrada) * dir > 0;
        linhas.push(linha('Alvo', String(alvo), 'Saída ' + saida, atingiu ? 'alvo atingido' : parcial ? 'saída com lucro antes do alvo' : 'alvo não atingido',
          parcial ? 'Confira se a saída antecipada estava no plano.' : '—', atingiu ? 'ok' : parcial ? 'info' : 'info'));
      } else if (alvo == null) linhas.push(linha('Alvo', 'Não registrado', saida == null ? 'Aberta' : 'Saída ' + saida, '—', 'Registre o alvo para avaliar a execução.', 'sem_dados'));
      return { id: t.id || '', ativo: t.ativo || 'Ativo não informado', aberta: saida == null, setup: t.setup || '', linhas };
    });
    const desvios = sessao.filter((l) => l.status === 'desvio').length + porTrade.reduce((s, t) => s + t.linhas.filter((l) => l.status === 'desvio').length, 0);
    return { plano, resultado: res, sessao, porTrade, desvios, operacoes: lista.length };
  }

  return { resultadoSessao, compararPlano, planoDoDia, modalidade };
});
;
/* === src/shared/memoria-previsao.js === */
/* v811 — Memória "previsto × ocorrido" do Termômetro de Abertura Teórica.
   Antes da abertura guarda a leitura teórica (WIN/WDO) com os insumos usados.
   Depois do fechamento guarda a variação observada do mesmo dia e compara SÓ a direção.
   Regras: leitura neutra (|x| < 0,15%), dado ausente ou de outra data = inconclusivo.
   Nada vai para o Supabase: fica no aparelho (localStorage), no máximo 40 sessões. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioMemoriaPrevisao = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';
  const KEY = 'diario-previsao-v811';
  const NEUTRO = 0.15;
  const ok = (x) => typeof x === 'number' && Number.isFinite(x);
  const pct = (x) => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%';
  const dir = (x) => (!ok(x) ? null : Math.abs(x) < NEUTRO ? 'neutro' : x > 0 ? 'alta' : 'queda');

  function memoria(storage) {
    const s = storage || root.localStorage;
    return {
      ler() { try { const v = JSON.parse(s.getItem(KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } },
      gravar(v) {
        try {
          const datas = Object.keys(v).sort().slice(-40);
          const out = {}; for (const d of datas) out[d] = v[d];
          s.setItem(KEY, JSON.stringify(out));
        } catch { /* armazenamento indisponível: sem memória, sem erro */ }
      },
    };
  }

  /* Leitura teórica de antes da abertura. Não sobrescreve a primeira leitura da sessão. */
  function registrarPrevisao(sessao, leitura, agora, storage) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(sessao || '')) || !leitura) return null;
    if (!ok(leitura.winPct) && !ok(leitura.wdoPct)) return null;
    const m = memoria(storage), v = m.ler();
    if (v[sessao]?.previsao) return v[sessao];
    v[sessao] = { ...(v[sessao] || {}), previsao: {
      em: new Date(agora || Date.now()).toISOString(),
      winPct: ok(leitura.winPct) ? leitura.winPct : null,
      wdoPct: ok(leitura.wdoPct) ? leitura.wdoPct : null,
      insumos: { ewz: leitura.ewz ?? null, spf: leitura.spf ?? null, wti: leitura.wti ?? null, dxy: leitura.dxy ?? null, zar: leitura.zar ?? null, mxn: leitura.mxn ?? null },
    } };
    m.gravar(v);
    return v[sessao];
  }

  /* Variação observada no fechamento. Só aceita dado com horário do próprio dia da sessão. */
  function registrarFechamento(sessao, obs, storage) {
    if (!obs || (!ok(obs.win) && !ok(obs.wdo))) return null;
    const dia = String(obs.em || '').slice(0, 10);
    if (dia !== sessao) return null;
    const m = memoria(storage), v = m.ler();
    if (!v[sessao]) return null; // sem previsão salva não há o que comparar
    v[sessao].observado = { em: obs.em, win: ok(obs.win) ? obs.win : null, wdo: ok(obs.wdo) ? obs.wdo : null, fonte: obs.fonte || '' };
    m.gravar(v);
    return v[sessao];
  }

  function compara(nome, previsto, ocorrido) {
    const p = dir(previsto), o = dir(ocorrido);
    if (p == null) return { nome, previsto: 'Sem leitura teórica', ocorrido: ok(ocorrido) ? pct(ocorrido) : 'Dados insuficientes', resultado: 'inconclusivo', porque: 'Faltaram insumos na leitura de antes da abertura.' };
    if (o == null) return { nome, previsto: p + ' ' + pct(previsto), ocorrido: 'Dados insuficientes', resultado: 'inconclusivo', porque: 'Sem variação de fechamento datada desta sessão.' };
    if (p === 'neutro') return { nome, previsto: 'neutro ' + pct(previsto), ocorrido: o + ' ' + pct(ocorrido), resultado: 'inconclusivo', porque: 'Leitura teórica perto de zero não indica direção.' };
    if (o === 'neutro') return { nome, previsto: p + ' ' + pct(previsto), ocorrido: 'estável ' + pct(ocorrido), resultado: 'inconclusivo', porque: 'O dia fechou praticamente estável.' };
    return { nome, previsto: p + ' ' + pct(previsto), ocorrido: o + ' ' + pct(ocorrido), resultado: p === o ? 'direção confirmada' : 'direção contrária',
      porque: p === o ? 'O fechamento seguiu a direção dos referenciais externos.' : 'O pregão local se afastou dos referenciais externos; procure o motivo nas notícias e na agenda do dia.' };
  }

  function avaliar(registro) {
    if (!registro || !registro.previsao) return null;
    const p = registro.previsao, o = registro.observado || {};
    const ins = p.insumos || {};
    const usados = [['EWZ', ins.ewz], ['S&P fut.', ins.spf], ['WTI', ins.wti], ['DXY', ins.dxy]].filter(([, v]) => ok(v)).map(([n, v]) => n + ' ' + pct(v));
    return {
      leituraEm: p.em,
      fechamentoEm: o.em || null,
      itens: [compara('WIN', p.winPct, o.win), compara('WDO', p.wdoPct, o.wdo)],
      insumos: usados,
      aviso: 'Comparação apenas de direção. O termômetro é teórico (pesos fixos de referências externas), não previsão de preço nem recomendação.',
    };
  }

  function historico(storage) {
    const v = memoria(storage).ler();
    const linhas = Object.keys(v).sort().map((d) => ({ d, a: avaliar(v[d]) })).filter((x) => x.a);
    let conf = 0, contra = 0, inc = 0;
    for (const x of linhas) for (const i of x.a.itens) i.resultado === 'direção confirmada' ? conf++ : i.resultado === 'direção contrária' ? contra++ : inc++;
    return { sessoes: linhas.length, confirmadas: conf, contrarias: contra, inconclusivas: inc };
  }

  return { registrarPrevisao, registrarFechamento, avaliar, historico, ler: (s) => memoria(s).ler(), KEY, NEUTRO };
});
;
/* === src/analysis/guia-setor-motor-v1685.js === */
/* v1685 — Guia por setor: o número que importa, o que engana e o caso da própria empresa.
 * Função pura (sem rede e sem tela): roda no app e no coletor scripts/guia-setor.cjs, que gera os selos dos Rankings.
 * Série anual por empresa, em milhões da moeda do balanço:
 *  rec receita · cpv custo das vendas · luc lucro · ebit · jur despesa financeira · da depreciação · fco caixa operacional
 *  cap investimento (capex) · dvd dividendos pagos · at ativo · pl patrimônio · div dívida bruta · cx caixa · est estoque
 *  recb a receber · forn fornecedores · ac ações (milhões)
 *  bancos: pdd perda de crédito do ano · cart carteira · prov provisão · nii margem de juros · nie despesas · wo baixas líquidas
 *  seguros: rcs receita de seguro · dcs despesa de seguro · sin sinistros · aqc comissões · adm administrativas · prem prêmio ganho
 *  software: sbc pagamento em ações · imóveis: dre depreciação · gan ganho com vendas · imp baixa de valor */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.DiarioGuiaSetorMotor = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';
  const ok = (x) => typeof x === 'number' && Number.isFinite(x);
  const dv = (a, b) => (ok(a) && ok(b) && b > 0 ? a / b : null);
  const pc = (a, b) => { const r = dv(a, b); return r === null ? null : r * 100; };
  const N = (v, c = 1) => (ok(v) ? v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }) : '—');
  const P = (v, c = 1) => (ok(v) ? N(v, c) + '%' : '—');
  const X = (v, c = 1) => (ok(v) ? N(v, c) + 'x' : '—');
  const S = (v, c = 1) => (ok(v) ? (v > 0 ? '+' : '') + N(v, c) + '%' : '—');
  const media = (l) => { const a = l.filter(ok); return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; };
  const mediana = (l) => { const a = l.filter(ok).sort((x, y) => x - y); if (!a.length) return null; const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
  const sem = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  /* ---------- teoria (texto próprio) ---------- */
  const G = {
    bancos: { nome: 'Bancos', olhar: 'Calote e reservas', engana: 'Dívida sobre patrimônio',
      como: ['Banco vende dinheiro: capta barato, empresta caro e fica com a diferença. O lucro depende de duas coisas: o tamanho dessa diferença e quantos clientes deixam de pagar.', 'Depósito aparece no balanço como dívida, mas é a mercadoria do banco. Por isso as contas de endividamento usadas em outras empresas não servem aqui.'],
      ratios: [['Calote (inadimplência)', 'Parte da carteira com parcela vencida. Subindo por vários trimestres, o lucro futuro já está comprometido.'], ['Reserva para perdas', 'Quanto o banco já separou para cobrir calotes, em % da carteira. Reserva caindo com calote subindo é sinal ruim.'], ['Custo do crédito', 'Perda lançada no ano dividida pela carteira. Mostra o preço de ter emprestado mal.'], ['Eficiência', 'Quanto gasta para ganhar cada R$ 100. Menor é melhor.'], ['Basileia e capital principal', 'Colchão próprio contra perdas. É o que separa um ano ruim de um problema sério.']],
      formula: 'ROE = retorno sobre ativos × (ativos ÷ patrimônio)', armadilha: 'ROE alto pode vir de emprestar bem ou só de operar com pouco capital. O segundo caso quebra primeiro quando o calote sobe.',
      onde: 'Calote, reserva e Basileia: Bacen (IF.data) e release trimestral. Perdas de crédito: DFP/ITR na CVM ou 10-K.', regra: 'Veja primeiro como o banco emprestou; depois, quanto ganhou.' },
    seguros: { nome: 'Seguradoras', olhar: 'Índice combinado', engana: 'P/L de um ano só',
      como: ['A seguradora recebe o prêmio hoje e paga o sinistro depois. Ganha de duas formas: cobrando mais do que paga e aplicando o dinheiro enquanto espera.', 'O lucro de um ano depende da sorte com sinistros. Um ano calmo parece ótimo; um evento grande apaga vários anos.'],
      ratios: [['Índice combinado', 'Sinistros, comissões e despesas divididos pelo prêmio. Abaixo de 100%, o seguro dá lucro sozinho.'], ['Sinistralidade', 'Só os sinistros sobre o prêmio. Mostra se a empresa cobra o preço certo pelo risco.'], ['Resultado financeiro', 'Quanto do lucro vem de aplicar o dinheiro dos segurados. Cai junto com a Selic.'], ['ROE de vários anos', 'Média de cinco a dez anos vale mais do que o último número.']],
      formula: 'Índice combinado = (sinistros + comissões + despesas) ÷ prêmio ganho', armadilha: 'P/L baixo logo depois de um ano sem grandes sinistros. O lucro que o formou pode não se repetir.',
      onde: 'Sinistros e prêmios: SUSEP e release. Receita e despesa de seguro: DFP/ITR na CVM ou 10-K.', regra: 'Seguradora se julga por vários anos, nunca por um só.' },
    varejo: { nome: 'Varejo e consumo', olhar: 'Giro de estoque e ciclo de caixa', engana: 'Margem líquida isolada',
      como: ['O varejo ganha pouco em cada venda e compensa vendendo muitas vezes o mesmo estoque. Mercadoria parada é dinheiro parado.', 'Quem recebe do cliente antes de pagar o fornecedor cresce com o dinheiro dos outros. Quem faz o contrário precisa de banco, e sofre com juro alto.'],
      ratios: [['Giro de estoque', 'Quantas vezes o estoque é vendido no ano. Caindo, há risco de promoção para desovar.'], ['Ciclo de caixa', 'Dias de estoque + dias para receber − dias para pagar. Negativo é uma vantagem.'], ['Vendas nas mesmas lojas', 'Crescimento sem contar loja nova. É o que mostra melhora de verdade.'], ['Margem bruta', 'O que sobra depois do custo da mercadoria. Queda seguida indica guerra de preço.']],
      formula: 'Ciclo de caixa = dias de estoque + dias a receber − dias de fornecedor', armadilha: 'Margem líquida baixa não condena um varejista com giro alto. E crescer só abrindo loja não prova que o negócio melhorou.',
      onde: 'Estoque, fornecedores e recebíveis: balanço. Vendas nas mesmas lojas: só no release da empresa.', regra: 'No varejo, girar o estoque pesa mais do que a margem de cada venda.' },
    software: { nome: 'Software e tecnologia', olhar: 'Retenção e caixa livre', engana: 'P/L em plena expansão',
      como: ['Software por assinatura gasta agora para conquistar um cliente que paga por anos. Como a despesa entra na hora e a receita vem aos poucos, o lucro parece menor do que o negócio.', 'O que decide é o cliente ficar e gastar mais com o tempo. Uma diferença pequena na retenção muda tudo em cinco anos.'],
      ratios: [['Retenção líquida', 'Quanto pagam hoje os clientes de um ano atrás. Acima de 100%, a empresa cresce sem cliente novo.'], ['Margem bruta', 'O que sobra depois de entregar o serviço. É o teto da rentabilidade.'], ['Caixa livre', 'Caixa da operação menos investimentos. Costuma vir antes do lucro contábil.'], ['Pagamento em ações', 'É custo de verdade: quem paga é o acionista, por diluição. Desconte do caixa livre.']],
      formula: 'Caixa livre real = caixa operacional − investimento − pagamento em ações', armadilha: 'P/L alto pode punir quem investe para crescer; lucro “ajustado” pode esconder o pagamento em ações.',
      onde: 'Retenção: release e carta aos acionistas (nem toda empresa publica). O resto: 10-K ou DFP.', regra: 'Cliente que fica vale mais do que cliente que chega.' },
    ciclicas: { nome: 'Commodities e cíclicas', olhar: 'Lucro médio do ciclo', engana: 'P/L no pico',
      como: ['Mineradora, petroleira, siderúrgica, papel, frigorífico e fabricante de chip vendem algo cujo preço não controlam. Preço alto multiplica o lucro; preço baixo faz sumir.', 'Por isso o P/L funciona ao contrário: fica baixo quando o lucro está no auge e alto quando o lucro quase acabou.'],
      ratios: [['Margem contra a própria média', 'Compara o ano atual com dez anos da empresa. Muito acima da média é sinal de pico.'], ['P/L normalizado', 'Preço dividido pelo lucro que a empresa teria com a margem de um ano comum.'], ['Retorno médio do ciclo', 'ROIC de vários anos, com altas e baixas. Um ano só não diz nada.'], ['Dívida com EBITDA médio', 'No pico, qualquer dívida parece pequena. Meça com o resultado de um ano normal.'], ['Custo de produção', 'Quem produz mais barato continua lucrando quando o preço cai.']],
      formula: 'Lucro normalizado = receita atual × margem líquida mediana de 10 anos', armadilha: 'P/L baixo com margem recorde. O mercado já espera a queda do lucro.',
      onde: 'Margens de dez anos: DFP/10-K. Custo por tonelada ou barril: relatório de produção.', regra: 'Em cíclica, P/L muito baixo pede cuidado, não pressa.' },
    utilities: { nome: 'Energia, saneamento e infraestrutura', olhar: 'Cobertura de juros', engana: 'Crescimento de vendas',
      como: ['Transmissora, distribuidora, saneamento, telefonia e rodovia têm receita previsível, muitas vezes em contrato ou tarifa regulada. Para construir, se endividam muito.', 'Cobrar crescimento delas é pedir o que não entregam. A pergunta é se o caixa paga juros, investimento e dividendo, nessa ordem.'],
      ratios: [['Cobertura de juros', 'Quantas vezes o lucro operacional paga os juros. Abaixo de 1,5 vez, a folga é pequena.'], ['Dívida líquida ÷ EBITDA', 'Quantos anos de geração de caixa quitariam a dívida.'], ['Dividendo sobre o caixa', 'Se paga mais do que sobra depois dos investimentos, está distribuindo dívida.'], ['Base de ativos', 'É sobre ela que o regulador permite ganhar. Crescendo, a receita futura cresce.']],
      formula: 'Cobertura = lucro operacional (EBIT) ÷ despesa financeira', armadilha: 'Dividendo alto pago com dívida nova. Funciona até o juro subir.',
      onde: 'EBIT, juros e dívida: DFP/ITR ou 10-K. Base regulatória: ANEEL, agência reguladora e release.', regra: 'Primeiro os juros, depois a obra, por último o dividendo.' },
    imoveis: { nome: 'Fundos imobiliários, REITs e shoppings', olhar: 'FFO por cota ou ação', engana: 'Lucro contábil e dividendo isolado',
      como: ['O negócio é ter imóvel e receber aluguel. A contabilidade desconta o prédio todo ano, como se perdesse valor, então o lucro mostra menos do que o caixa.', 'Por isso existe o FFO: lucro mais a depreciação dos imóveis, sem o ganho de vendas. No FII brasileiro, olhe também vacância, preço contra valor patrimonial e qualidade do rendimento.'],
      ratios: [['FFO por cota ou ação', 'O caixa do aluguel para cada cota. Tem de crescer mesmo com emissões.'], ['Preço ÷ FFO', 'É o P/L deste setor.'], ['Vacância e vencimentos', 'Quanto está vazio e quando os contratos acabam.'], ['P/VP', 'No FII, preço contra o valor dos imóveis ou papéis. Muito abaixo de 1 pede explicação.'], ['Emissão de cotas', 'Emitir abaixo do valor patrimonial dilui quem já está dentro.']],
      formula: 'FFO = lucro + depreciação dos imóveis − ganho com vendas', armadilha: 'Rendimento muito alto pode ser venda de imóvel, inflação passageira ou risco de calote, e não aluguel.',
      onde: 'FII: informes mensais e trimestrais na CVM. REIT: 10-K e suplemento trimestral.', regra: 'Siga o caixa por cota, não o lucro nem o último rendimento.' },
    geral: { nome: 'Indústria, saúde e serviços', olhar: 'Retorno do capital e caixa', engana: 'Lucro ajustado',
      como: ['Fábrica, hospital, escola, locadora ou prestador de serviço ganham quando investem R$ 1 e recebem de volta bem mais do que custa esse dinheiro.', 'Lucro é opinião do contador; caixa é fato. Uma empresa boa transforma a maior parte do lucro em caixa ao longo dos anos.'],
      ratios: [['ROIC', 'Lucro operacional depois de impostos sobre o capital investido. Precisa ficar acima do custo do dinheiro.'], ['Conversão em caixa', 'Caixa operacional dividido pelo lucro. Abaixo de 1 por anos seguidos merece investigação.'], ['Investimento ÷ depreciação', 'Acima de 1, a empresa cresce; muito abaixo, pode estar deixando envelhecer.'], ['Dívida líquida ÷ EBITDA', 'Folga para atravessar um ano ruim.']],
      formula: 'ROIC = EBIT × (1 − imposto) ÷ (patrimônio + dívida líquida)', armadilha: 'EBITDA “ajustado” que exclui sempre as mesmas despesas “não recorrentes”.',
      onde: 'Tudo no DFP/ITR (CVM) ou 10-K, com atenção às notas explicativas.', regra: 'Lucro que não vira caixa precisa de explicação.' },
  };

  /* Holding: o lucro vem das empresas de que é dona, sem passar pelo caixa. Locadora: a compra de frota entra no caixa da operação. */
  const HOLDING = /^(ITSA|BRAP|MOAR|PEAB|PPAR|SIMH|NEMO|GOAU)\d/, LOCADORA = /^(RENT|VAMO|MOVI|MILS|ARML)\d/;
  /* Código SIC engana nestes: gases, tratamento e peças de avião têm margem estável, não de ciclo. */
  const SIC_GERAL = /^(LIN|APD|ECL|SHW|PPG|HWM|AIP|AAOI)$/;

  /* ---------- qual guia vale para o ativo ---------- */
  function setorDe({ ticker = '', mercado = 'BR', sic = '', setor = '', segmento = '', classe = '' } = {}) {
    const tk = String(ticker).toUpperCase(), t = sem(setor + ' ' + segmento), n = Number(sic) || 0;
    if (classe === 'fii') return 'imoveis';
    if (mercado === 'US' && SIC_GERAL.test(tk)) return 'geral';
    if (mercado === 'US' && n) {
      if (n === 6798 || n === 6512 || n === 6513) return 'imoveis';
      if ((n >= 6020 && n <= 6199) && !/^(V|MA|PYPL|AXP|COF|SYF|XYZ|FIS|SPGI|MCO)$/.test(tk)) return n === 6199 ? 'geral' : 'bancos';
      if (/^(AXP|COF|SYF|GS|MS)$/.test(tk)) return 'bancos';
      if (n >= 6300 && n < 6411) return 'seguros';
      if (n >= 7370 && n <= 7374) return 'software';
      if (n >= 4800 && n < 5000) return n === 4953 || n === 4955 ? 'geral' : n >= 4820 && n < 4900 && n !== 4899 && !/^(T|VZ|TMUS|CMCSA|CHTR)$/.test(tk) ? 'geral' : 'utilities';
      if (n >= 1000 && n < 1500) return 'ciclicas';
      if ([2911, 2800, 2810, 2820, 2821, 2851, 2860, 2870, 2890, 3310, 3312, 3317, 3330, 3334, 3350, 3570, 3572, 3674, 3711, 4400, 4412, 4512, 2600, 2611, 2621, 2631, 2421].includes(n)) return n === 3570 ? 'geral' : 'ciclicas';
      if ((n >= 2000 && n < 2200) || (n >= 2300 && n < 2400) || (n >= 2840 && n <= 2844) || n === 3021 || (n >= 5000 && n < 6000)) return n >= 5810 && n < 5820 ? 'geral' : 'varejo';
      return 'geral';
    }
    if (/seguradora|seguros|resseguro|previdencia e seguros/.test(t) || /^(BBSE|CXSE|PSSA|IRBR|WIZC)3/.test(tk)) return /^WIZC/.test(tk) ? 'geral' : 'seguros';
    if (/\bbancos?\b/.test(t) && !/bolsa/.test(t)) return 'bancos';
    if (/exploracao de imoveis|shopping/.test(t) || /^(MULT|ALOS|IGTI|LOGG|SYNE|HBRE)/.test(tk)) return 'imoveis';
    if (/energia eletrica|agua e saneamento|saneamento|telecomunicac|exploracao de rodovias|gas\b.*(distribui|canalizado)|\/ gas\b/.test(t) && !/petroleo/.test(t)) return 'utilities';
    if (/petroleo|mineracao|minerais|extracao mineral|siderurg|metalurg|papel|celulose|madeira|petroquim|quimicos|fertilizante|agropecuaria|agricultura|acucar|carnes|transporte aereo|exploracao.*refino/.test(t)) return 'ciclicas';
    if (/programas e servicos|computadores|software|tecnologia da informacao|comunicacao e informatica/.test(t)) return 'software';
    if (/comercio|varejo|tecidos|vestuario|calcados|alimentos processados|alimentos diversos|bebidas|uso pessoal|utilidades domesticas|eletrodomest|\balimentos\b/.test(t)) return 'varejo';
    if (/rodovia|concessao/.test(t)) return 'utilities';
    return 'geral';
  }

  /* ---------- contas por ano ---------- */
  function preparar(emp) {
    const a = emp?.a || {}, anos = Object.keys(a).sort();
    return anos.map((y, i) => {
      const v = a[y], p = a[anos[i - 1]] && +anos[i - 1] === +y - 1 ? a[anos[i - 1]] : null;
      const m = (k) => (ok(v[k]) && ok(p?.[k]) ? (v[k] + p[k]) / 2 : v[k]);
      const dl = ok(v.div) ? v.div - (v.cx || 0) : null, ebitda = ok(v.ebit) && ok(v.da) ? v.ebit + v.da : null, inv = ok(v.pl) && dl !== null ? v.pl + dl : null;
      const rcs = v.rcs ?? v.prem, comb = ok(v.dcs) ? pc(v.dcs, v.rcs) : ok(v.sin) && ok(v.aqc) ? pc(v.sin + v.aqc + (v.adm || 0), v.prem) : null;
      const ffo = ok(v.luc) && ok(v.dre ?? v.da) ? v.luc + (v.dre ?? v.da) - (v.gan || 0) + (v.imp || 0) : null;
      return { y, ...v, dl, ebitda, comb, ffo,
        roe: pc(v.luc, m('pl')), roa: pc(v.luc, m('at')), alav: dv(v.at, v.pl), mb: ok(v.cpv) ? pc(v.rec - v.cpv, v.rec) : null, me: pc(v.ebit, v.rec), ml: pc(v.luc, v.rec),
        custo: pc(v.pdd, m('cart')), res: pc(v.prov, v.cart), efi: pc(v.nie, v.rec), nim: pc(v.nii, m('at')), wo_p: pc(v.wo, m('cart')),
        sinp: pc(v.sin, rcs), ffoA: dv(ffo, v.ac), lpa: dv(v.luc, v.ac),
        dEst: ok(v.cpv) ? dv(v.est * 365, v.cpv) : null, dRec: dv(v.recb * 365, v.rec), dFor: ok(v.cpv) ? dv(v.forn * 365, v.cpv) : null, giro: dv(v.cpv, v.est),
        cob: dv(v.ebit, v.jur), dle: dl !== null && ebitda > 0 ? dl / ebitda : null, fcl: ok(v.fco) && ok(v.cap) ? v.fco - v.cap : null,
        roic: ok(v.ebit) && inv > 0 ? (v.ebit * 0.7 / inv) * 100 : null, conv: v.luc > 0 ? dv(v.fco, v.luc) : null,
        cres: p && p.rec > 0 && ok(v.rec) ? (v.rec / p.rec - 1) * 100 : null, cEst: p && p.est > 0 && ok(v.est) ? (v.est / p.est - 1) * 100 : null };
    });
  }
  const ultimoCom = (L, k) => { for (let i = L.length - 1; i >= 0; i--) if (ok(L[i][k])) return L[i]; return null; };
  const ciclo = (x) => (ok(x.dEst) && ok(x.dRec) && ok(x.dFor) ? x.dEst + x.dRec - x.dFor : null);

  /** Pico ou fundo de ciclo: margem líquida do último ano contra a mediana da própria empresa (mín. 6 anos). */
  function posicaoCiclo(L) {
    const val = L.filter((x) => ok(x.ml) && x.rec > 0); if (val.length < 6) return null;
    const u = val.at(-1), ant = val.map((x) => x.ml), med = mediana(ant), max = Math.max(...ant), min = Math.min(...ant);
    const norm = med > 0 ? u.rec * med / 100 : null, razao = norm > 0 && u.luc > 0 ? u.luc / norm : null;
    const acima = ant.filter((x) => x > u.ml).length;
    const fase = u.ml > 0 && med > 0 && u.ml >= med * 1.5 ? (acima <= 2 ? 'pico' : 'alto') : u.ml <= 0 || (med > 0 && u.ml <= med * 0.5) ? 'fundo' : 'meio';
    return { fase, atual: u.ml, med, max, min, norm, razao, anos: val.length, y: u.y };
  }

  /** Selo dos Rankings: quando o P/L (ou o dividendo) leva a uma leitura errada. */
  function selo(id, emp, tk = '') {
    const L = preparar(emp); if (!L.length) return null; const u = L.at(-1);
    if (id === 'ciclicas') {
      const c = posicaoCiclo(L); if (!c || c.fase === 'meio') return null;
      if (c.fase !== 'fundo') return { t: 'pico', r: +c.razao?.toFixed(2) || null, x: 'Margem de ' + P(c.atual) + ' em ' + c.y + ', contra ' + P(c.med) + ' num ano comum (mediana de ' + c.anos + ' anos). O P/L baixo ' + (c.fase === 'pico' ? 'pode ser topo de ciclo.' : 'conta com um lucro acima do comum.') };
      return { t: 'fundo', x: 'Margem de ' + P(c.atual) + ' em ' + c.y + ', contra ' + P(c.med) + ' num ano comum. O P/L alto ou negativo pode ser fundo de ciclo.' };
    }
    if (id === 'bancos') { const a = u.alav, r = media(L.slice(-3).map((x) => x.roa)); if (a >= 15 && r !== null && r < 1) return { t: 'alav', x: 'ROE apoiado em alavancagem: ' + X(a, 0) + ' o patrimônio em ativos, com retorno sobre ativos de ' + P(r, 2) + '.' }; return null; }
    if (id === 'utilities') { const l = L.slice(-3).filter((x) => ok(x.dvd) && ok(x.fcl)); const d = l.reduce((s, x) => s + x.dvd, 0), f = l.reduce((s, x) => s + x.fcl, 0); if (l.length === 3 && d > 0 && f < d * 0.6) return { t: 'divida', x: 'Em 3 anos pagou ' + N(d / 1000) + ' bi em dividendos e sobrou ' + N(f / 1000) + ' bi de caixa livre: parte do dividendo veio de dívida ou caixa.' }; return null; }
    if (id === 'imoveis') { if (ok(u.ffo) && u.luc > 0 && u.ffo > u.luc * 1.6) return { t: 'ffo', x: 'O FFO é ' + X(u.ffo / u.luc) + ' o lucro contábil: aqui o P/L faz parecer mais caro. Use preço ÷ FFO.' }; return null; }
    if ((id === 'geral' || id === 'varejo' || id === 'software') && !HOLDING.test(tk) && !LOCADORA.test(tk)) { const l = L.slice(-3).filter((x) => ok(x.fco) && ok(x.luc)); const f = l.reduce((s, x) => s + x.fco, 0), g = l.reduce((s, x) => s + x.luc, 0); if (l.length === 3 && g > 0 && f < g * 0.5) return { t: 'caixa', x: 'Em 3 anos o lucro somou ' + N(g / 1000) + ' bi e só ' + N(f / 1000) + ' bi viraram caixa. Descubra o motivo (estoque, obra, prazo de venda) antes de confiar no P/L.' }; }
    return null;
  }

  /* ---------- caso da empresa ---------- */
  const k = (v, t, s) => ({ v, t, s }), q = (p, r, x) => ({ p, r, x });
  const sn = (c) => (c === null || c === undefined ? 'sem' : c ? 'sim' : 'nao');
  const barras = (L, campos, nomes, fmt, legenda, extra = {}) => { const it = L.filter((x) => campos.some((c) => ok(x[c]))).slice(-10).map((x) => ({ x: x.y, v: campos.map((c) => (ok(x[c]) ? x[c] : null)) })); return it.length >= 2 && +L.at(-1).y - +it.at(-1).x <= 1 ? { itens: it, nomes, fmt, legenda, ...extra } : null; };
  /* Variação em três anos seguidos, terminando no último balanço. Ano faltando = não compara. */
  const tend = (L, c, n = 3) => { const a = L.slice(-n); return a.length === n && a.every((x) => ok(x[c])) && +a.at(-1).y - +a[0].y === n - 1 ? a.at(-1)[c] - a[0][c] : null; };

  /** ctx: { preco, cap (milhões, mesma moeda), pl, pvp, dy, moeda, banco (Bacen), fii } */
  function caso(id, emp, ctx = {}) {
    const L = id === 'imoveis' && ctx.fii ? [] : preparar(emp);
    if (!L.length && !ctx.fii) return null;
    const u = L.at(-1) || {}, a1 = L.at(-2) || {}, M = ctx.moeda || 'R$', bi = (v) => (ok(v) ? (v < 0 ? '−' : '') + M + ' ' + (Math.abs(v) >= 1000 ? N(Math.abs(v) / 1000) + ' bi' : N(Math.abs(v), 0) + ' mi') : '—');
    const r = { id, ano: u.y || null, graf: null, kpis: [], leitura: '', engana: '', seguir: [], perguntas: [], falta: [] };
    if (id === 'bancos') {
      const b = ctx.banco || {}; if (!ok(u.custo) && ok(u.pdd) && b.carteira > 0) { u.custo = u.pdd / b.carteira * 100; r.nota = 'Custo do crédito com a carteira informada ao Bacen.'; }
      const roe = u.roe, calote = b.calote, res = u.res ?? b.reserva, dc = tend(L, 'custo');
      r.graf = barras(L, ['custo'], ['Custo do crédito'], '%', 'Perda de crédito do ano, em % da carteira média') || barras(L, ['roe'], ['ROE'], '%', 'Retorno sobre o patrimônio por ano');
      r.kpis = [ok(calote) ? k(P(calote, 2), 'Calote', 'vencidos há mais de 15 dias, ' + (b.data || 'Bacen')) : k(P(u.wo_p, 2), 'Baixas líquidas', 'sobre a carteira, ' + u.y), k(P(res, 2), 'Reserva para perdas', 'sobre a carteira'), k(P(u.custo, 2), 'Custo do crédito', 'perda do ano ÷ carteira'), k(P(b.eficiencia ?? u.efi, 0), 'Eficiência', 'gasto por 100 de receita'), k(P(b.capital_principal ?? b.basileia ?? u.cet, 1), b.capital_principal ? 'Capital principal' : 'Basileia', b.data ? 'Bacen, ' + b.data : 'fim do período'), k(X(u.alav, 1), 'Ativos ÷ patrimônio', 'balanço anual de ' + u.y), k(P(u.roe), 'ROE', 'balanço anual de ' + u.y), k(P(u.roa, 2), 'Retorno sobre ativos', 'balanço anual de ' + u.y)].filter((x) => x.v !== '—').slice(0, 6);
      r.leitura = ok(u.custo) ? 'Em ' + u.y + ', cada 100 emprestados geraram ' + N(u.custo, 2) + ' de perda' + (ok(a1.custo) ? ' (' + N(a1.custo, 2) + ' no ano anterior)' : '') + '.' + (ok(res) && ok(u.custo) && u.custo > 0 ? ' A reserva equivale a ' + N(res / u.custo, 1) + ' ' + (res / u.custo < 2 ? 'ano' : 'anos') + ' de perda nesse ritmo.' : '') + (dc !== null ? (dc > 0.15 ? ' O custo subiu em três anos: é o primeiro ponto a vigiar.' : dc < -0.15 ? ' O custo caiu em três anos.' : ' O custo ficou estável em três anos.') : '') : 'Retorno sobre patrimônio de ' + P(roe) + ' em ' + u.y + '. O detalhamento de perdas de crédito não veio na demonstração padronizada.';
      r.engana = ok(roe) && ok(u.roa) ? 'Em ' + u.y + ', o ROE de ' + P(roe) + ' saiu de um retorno sobre ativos de ' + P(u.roa, 2) + ' multiplicado por ' + X(u.alav, 1) + ' o patrimônio. Quanto maior essa multiplicação, menor a folga se o calote subir.' : '';
      r.seguir = ['Se o calote sobe por dois trimestres seguidos.', 'Se a reserva acompanha o crescimento da carteira.', 'Quanto capital sobra depois de dividendos e recompras.'];
      r.perguntas = [q('A perda de crédito está controlada?', sn(dc === null ? null : dc <= 0.15), dc === null ? 'Sem três anos comparáveis.' : S(dc, 2).replace('%', ' p.p.') + ' em três anos'), q('A reserva cobre um ano de perdas?', sn(ok(res) && ok(u.custo) ? res >= u.custo : null), ok(res) && ok(u.custo) ? P(res, 2) + ' de reserva contra ' + P(u.custo, 2) + ' de perda' : 'Reserva não detalhada'), q('O retorno vem de emprestar bem, e não só de alavancar?', sn(ok(u.roa) ? u.roa >= 1 : null), 'Retorno sobre ativos de ' + P(u.roa, 2) + ' (1% é uma boa marca)')];
      if (!ok(calote) && !ok(u.wo_p)) r.falta.push('calote por trimestre');
    } else if (id === 'seguros') {
      const S1 = emp.susep, L2 = S1 ? Object.keys(S1.a).sort().map((y) => ({ y, ...S1.a[y], comb: pc(S1.a[y].sin + S1.a[y].com, S1.a[y].prem), sinp: pc(S1.a[y].sin, S1.a[y].prem) })).filter((x) => x.prem > 0) : null;
      const B = L2?.length >= 3 ? L2 : L.filter((x) => ok(x.comb) || ok(x.sinp)), saude = emp.sub === 'saude', campo = !saude && B.some((x) => ok(x.comb)) ? 'comb' : 'sinp', c = B.map((x) => x[campo]).filter(ok), ult = B.at(-1);
      const nomeC = L2 ? 'Sinistros + comissões' : campo === 'comb' ? 'Índice combinado aproximado' : saude ? 'Custo médico' : 'Sinistralidade';
      r.graf = barras(B, [campo], [nomeC], '%', nomeC + ', em % do prêmio' + (S1 ? ' · ' + S1.nome + ' (SUSEP)' : ''), { linha: 100 }) || barras(L, ['roe'], ['ROE'], '%', 'Retorno sobre o patrimônio por ano');
      r.kpis = [k(P(ult?.[campo]), nomeC, ult?.y || ''), k(c.length ? P(Math.max(...c)) : '—', 'Pior ano', c.length ? 'em ' + c.length + ' anos' : ''), k(P(ult?.sinp), 'Sinistralidade', 'sinistros ÷ prêmio'), k(P(u.roe), 'ROE', u.y), k(P(media(L.slice(-10).map((x) => x.roe))), 'ROE médio', Math.min(10, L.length) + ' anos'), k(bi(u.luc), 'Lucro', u.y)];
      r.leitura = c.length >= 3 ? 'Em ' + c.length + ' anos, ' + nomeC.toLowerCase() + ' ficou entre ' + P(Math.min(...c)) + ' e ' + P(Math.max(...c)) + '. ' + (L2 ? 'Faltam aqui as despesas administrativas; some alguns pontos para chegar ao índice combinado.' : campo === 'comb' ? ((c.filter((x) => x < 100).length === 1 ? '1 desses anos ficou' : c.filter((x) => x < 100).length + ' desses anos ficaram') + ' abaixo de 100%, quando o seguro lucra sozinho. É aproximado: soma todas as linhas da empresa, e o número do release pode ser diferente.') : saude ? 'É a parte da mensalidade que virou gasto médico. Subindo, a margem some rápido.' : '') : 'ROE de ' + P(u.roe) + ' em ' + u.y + ' e média de ' + P(media(L.slice(-10).map((x) => x.roe))) + ' no período. ' + 'O índice combinado precisa ser lido no release.';
      r.engana = 'O lucro de ' + u.y + ' foi ' + bi(u.luc) + (L.length >= 5 ? ', contra média de ' + bi(media(L.slice(-5).map((x) => x.luc))) + ' em cinco anos' : '') + '. Se foi um ano calmo em sinistros, o P/L atual mostra o melhor retrato possível.';
      r.seguir = ['Se o índice fica abaixo de 100% também em ano de evento grande.', 'Se reservas de anos anteriores sobram ou precisam de reforço.', 'O resultado financeiro quando o juro cair.'];
      r.perguntas = [q('O seguro deu lucro na maioria dos anos?', sn(campo === 'comb' && !L2 && c.length >= 3 ? c.filter((x) => x < 100).length > c.length / 2 : null), campo === 'comb' && !L2 && c.length >= 3 ? c.filter((x) => x < 100).length + ' de ' + c.length + ' anos abaixo de 100%' : 'Precisa do índice combinado completo'), q('O retorno é estável em vários anos?', sn(L.length >= 5 ? Math.min(...L.slice(-5).map((x) => x.roe ?? -1)) >= 10 : null), 'Pior ROE em 5 anos: ' + P(Math.min(...L.slice(-5).map((x) => x.roe ?? NaN)))), q('Reservas antigas foram suficientes?', 'sem', 'Está na nota de sinistros do relatório anual')];
      r.falta.push('desenvolvimento das reservas');
    } else if (id === 'varejo') {
      const LL = L.map((x) => ({ ...x, cic: ciclo(x) })), z = ultimoCom(LL, 'cic') || LL.at(-1), a = LL[LL.indexOf(z) - 1] || {}, c3 = tend(LL, 'cic');
      r.graf = barras(LL, ['cic'], ['Ciclo de caixa'], 'd', 'Ciclo de caixa por ano, em dias (menor é melhor)') || barras(LL, ['me'], ['Margem operacional'], '%', 'Margem operacional por ano');
      r.kpis = [k(X(z.giro), 'Giro de estoque', 'vezes no ano, ' + z.y), k(ok(z.cic) ? N(z.cic, 0) + (Math.abs(Math.round(z.cic)) === 1 ? ' dia' : ' dias') : '—', 'Ciclo de caixa', ok(z.cic) && z.cic < 0 ? 'recebe antes de pagar' : 'financia o próprio giro'), k(ok(z.dEst) ? N(z.dEst, 0) : '—', 'Dias de estoque', z.y), k(ok(z.dFor) ? N(z.dFor, 0) : '—', 'Dias para pagar fornecedor', z.y), k(P(z.mb), 'Margem bruta', ok(a.mb) ? P(a.mb) + ' no ano anterior' : z.y), k(S(z.cres), 'Receita', 'crescimento em ' + z.y)];
      r.leitura = ok(z.cic) ? 'A empresa leva ' + N(z.dEst, 0) + ' dias para vender o estoque e ' + N(z.dRec, 0) + ' para receber, e paga o fornecedor em ' + N(z.dFor, 0) + '. ' + (z.cic < 0 ? 'Recebe antes de pagar: o fornecedor ajuda a financiar o negócio.' : 'Precisa financiar ' + N(z.cic, 0) + ' dias de operação do próprio bolso ou com banco.') + (c3 !== null ? (Math.abs(c3) < 5 ? ' O ciclo ficou estável em três anos.' : c3 > 0 ? ' O ciclo piorou ' + N(c3, 0) + ' dias em três anos.' : ' O ciclo melhorou ' + N(-c3, 0) + ' dias em três anos.') : '') : 'Margem operacional de ' + P(z.me) + ' em ' + z.y + '. O balanço padronizado não separa estoque ou fornecedor para calcular o ciclo.';
      r.engana = 'A margem líquida de ' + P(z.ml) + ' sozinha diz pouco' + (ok(z.giro) ? ': com giro de ' + X(z.giro) + ', o estoque vira venda várias vezes no ano' : '') + '. ' + (z.cres > 0 ? 'A alta de ' + P(z.cres) + ' na receita pode incluir loja nova ou aquisição.' : ok(z.cres) ? 'A receita caiu ' + P(-z.cres) + ': veja se foi preço, volume ou loja fechada.' : '');
      r.seguir = ['Vendas nas mesmas lojas acima da inflação (release).', 'Estoque crescendo menos do que as vendas.', 'A despesa financeira, se o juro continuar alto.'];
      r.perguntas = [q('O estoque cresce menos do que as vendas?', sn(ok(z.cEst) && ok(z.cres) ? z.cEst <= z.cres + 2 : null), ok(z.cEst) ? 'Estoque ' + S(z.cEst) + ' e vendas ' + S(z.cres) : 'Sem estoque separado'), q('O ciclo de caixa está estável ou melhorando?', sn(c3 === null ? null : c3 < 5), c3 === null ? 'Sem três anos comparáveis' : (c3 > 0 ? '+' : '') + N(c3, 0) + ' dias em três anos'), q('As mesmas lojas crescem acima da inflação?', 'sem', 'Só a empresa publica: veja o release')];
      r.falta.push('vendas nas mesmas lojas');
    } else if (id === 'software') {
      const fr = ok(u.fcl) ? u.fcl - (u.sbc || 0) : null, a3 = L.at(-4), dil = ok(u.ac) && ok(a3?.ac) && a3.ac > 0 ? (u.ac / a3.ac - 1) * 100 : null;
      r.graf = barras(L.map((x) => ({ ...x, g1: pc(x.fcl, x.rec), g2: ok(x.sbc) && ok(x.fcl) ? pc(x.fcl - x.sbc, x.rec) : null })), L.some((x) => ok(x.sbc)) ? ['g1', 'g2'] : ['g1'], L.some((x) => ok(x.sbc)) ? ['Caixa livre', 'Descontado o pagamento em ações'] : ['Caixa livre'], '%', 'Caixa livre em % da receita') || barras(L, ['me'], ['Margem operacional'], '%', 'Margem operacional por ano');
      r.kpis = [k(S(u.cres), 'Receita', 'crescimento em ' + u.y), k(P(u.mb), 'Margem bruta', u.y), k(P(pc(u.fcl, u.rec)), 'Caixa livre', 'em % da receita'), k(ok(u.sbc) ? P(pc(u.sbc, u.rec)) : '—', 'Pagamento em ações', ok(u.sbc) ? 'em % da receita' : 'não separado no balanço padrão'), k(ok(dil) ? S(dil) : '—', 'Quantidade de ações', 'em três anos'), k('—', 'Retenção líquida', 'só no release da empresa')];
      r.leitura = ok(u.fcl) ? 'De cada 100 de receita, sobraram ' + N(pc(u.fcl, u.rec), 0) + ' de caixa livre em ' + u.y + (ok(u.sbc) ? '; descontado o pagamento em ações, ' + N(pc(fr, u.rec), 0) : '') + '.' + (ok(dil) ? (dil < -1 ? ' O número de ações caiu, então as recompras superaram a diluição.' : dil > 3 ? ' O número de ações subiu: parte do crescimento foi dividida com novos sócios.' : ' O número de ações ficou estável.') : '') : 'Crescimento de ' + S(u.cres) + ' em ' + u.y + ' com margem operacional de ' + P(u.me) + '.';
      r.engana = ok(ctx.pl) && ctx.pl > 0 ? 'O P/L de ' + X(ctx.pl) + ' pouco diz enquanto a empresa investe para crescer. Compare o preço com o caixa livre' + (ok(ctx.cap) && fr > 0 ? ' real: ' + X(ctx.cap / fr) + '.' : '.') : 'O lucro contábil pouco diz enquanto a empresa investe para crescer: olhe o caixa livre.';
      r.seguir = ['A retenção líquida, quando a empresa publicar.', 'A distância entre lucro ajustado e lucro contábil.', 'Se as recompras compensam a emissão de ações.'];
      r.perguntas = [q('O caixa livre é positivo depois do pagamento em ações?', sn(fr === null ? null : fr > 0), fr === null ? 'Sem caixa e investimento no mesmo ano' : bi(fr) + ' em ' + u.y), q('A quantidade de ações está estável ou caindo?', sn(dil === null ? null : dil <= 3), dil === null ? 'Sem três anos comparáveis' : S(dil) + ' em três anos'), q('A retenção líquida passa de 100%?', 'sem', 'Procure no release ou na carta aos acionistas')];
      r.falta.push('retenção líquida');
    } else if (id === 'ciclicas') {
      const c = posicaoCiclo(L), usaMb = L.filter((x) => ok(x.mb)).length >= 5, em = media(L.slice(-10).map((x) => x.ebitda)), tt = ctx.tt || null, dt = (d) => String(d).split('-').reverse().join('/'), dl = ok(tt?.dl) ? tt.dl : u.dl, quando = ok(tt?.dl) ? dt(tt.ate) : 'dez/' + u.y, dN = ok(dl) && em > 0 ? dl / em : null, mTT = ok(tt?.luc) && tt.rec > 0 ? tt.luc / tt.rec * 100 : null, prej = ok(tt?.luc) && tt.luc <= 0, rm = media(L.slice(-10).map((x) => x.roic)), pn = c?.norm > 0 && ctx.cap > 0 ? ctx.cap / c.norm : null, corr = ok(ctx.fx) ? ctx.fx : 1;
      r.graf = barras(L, [usaMb ? 'mb' : 'me'], [usaMb ? 'Margem bruta' : 'Margem operacional'], '%', (usaMb ? 'Margem bruta' : 'Margem operacional') + ' por ano: o ciclo da empresa', { destaque: 'max' });
      r.kpis = [k(P(u.ml), 'Margem líquida', 'balanço anual de ' + u.y), k(P(c?.med), 'Margem de ano comum', 'mediana de ' + (c?.anos || L.length) + ' balanços anuais'), k(ok(ctx.pl) && ctx.pl > 0 ? X(ctx.pl) : prej ? 'Não se aplica' : '—', 'P/L atual', (prej ? 'prejuízo em 12 meses' : 'lucro de 12 meses') + (tt ? ' até ' + dt(tt.ate) : '')), k(ok(pn) ? X(pn * corr) : '—', 'P/L normalizado', 'receita de ' + u.y + ' × margem comum'), k(ok(dN) ? (dN < 0 ? 'Caixa líquido' : X(dN)) : '—', 'Dívida ÷ EBITDA médio', 'dívida de ' + quando + ' ÷ média de ' + Math.min(10, L.length) + ' anos'), k(P(rm), 'ROIC médio', 'média de ' + Math.min(10, L.length) + ' balanços anuais')];
      r.leitura = c ? 'Em ' + c.anos + ' anos, a margem líquida foi de ' + P(c.min) + ' a ' + P(c.max) + '. Em ' + c.y + ' ficou em ' + P(c.atual) + ', ' + (c.fase === 'pico' ? 'bem acima de um ano comum: perto do topo do ciclo.' : c.fase === 'alto' ? 'acima de um ano comum, mas longe do recorde.' : c.fase === 'fundo' ? 'bem abaixo de um ano comum: perto do fundo do ciclo.' : 'perto do que a empresa costuma ganhar.') + (mTT !== null ? ' Nos 12 meses até ' + dt(tt.ate) + ', ' + (prej ? 'teve prejuízo: ' : '') + 'margem de ' + P(mTT) + '.' : '') : 'Ainda não há seis anos de margem para situar a empresa no ciclo.';
      r.engana = prej ? 'O balanço anual é de ' + u.y + '. Nos 12 meses até ' + dt(tt.ate) + ' a empresa perdeu dinheiro, então não há P/L atual.' + (ok(pn) ? ' O ' + X(pn * corr) + ' ao lado usa a receita de ' + u.y + ' com a margem de um ano comum: é uma conta de referência, não o lucro de hoje.' : '') : c?.fase === 'pico' || c?.fase === 'alto' ? 'Com lucro ' + (c.fase === 'pico' ? 'perto do recorde' : 'acima do comum') + ', o P/L' + (ok(ctx.pl) && ctx.pl > 0 ? ' de ' + X(ctx.pl) : '') + ' parece barato' + (ok(pn) ? '; com a margem de um ano comum seria ' + X(pn * corr) : '') + '. A pergunta é quanto ela ganha num ano normal.' : c?.fase === 'fundo' ? 'Com lucro fraco, o P/L parece caro ou nem existe' + (ok(pn) ? '; com a margem de um ano comum seria ' + X(pn * corr) : '') + '. Só vale se a empresa aguentar até o ciclo virar.' : 'Hoje o lucro está perto do normal, então o P/L distorce menos. Volte a conferir quando o preço do produto disparar ou despencar.';
      r.seguir = ['O preço do produto que ela vende.', 'O custo por unidade contra o dos concorrentes.', 'A dívida, medida com um ano fraco.'];
      const min = Math.min(...L.slice(-10).map((x) => (ok(x.ebitda) ? x.ebitda : Infinity))), pior = L.slice(-10).find((x) => x.ebitda === min), hoje = ok(tt?.dl) && tt.ebitda > 0 ? ' Hoje: ' + (tt.dl <= 0 ? 'caixa líquido' : X(tt.dl / tt.ebitda, 2) + ' o EBITDA de 12 meses') + '.' : '';
      r.perguntas = [q('Dá para repetir o lucro atual num ano comum?', sn(c ? c.fase !== 'pico' && c.fase !== 'alto' : null), c ? 'Margem de ' + P(c.atual) + ' em ' + c.y + ' contra ' + P(c.med) + ' da mediana anual' + (mTT !== null ? '; ' + P(mTT) + ' em 12 meses' : '') : 'Poucos anos de dado'), q('Teste de estresse: a dívida caberia no pior ano da década?', sn(Number.isFinite(min) && ok(dl) ? dl <= 0 || (min > 0 && dl / min <= 4) : null), Number.isFinite(min) ? 'Estresse: dívida líquida de ' + quando + ' (' + bi(dl) + ') ÷ pior EBITDA anual (' + pior.y + ': ' + bi(min) + ')' + (dl > 0 && min > 0 ? ' = ' + X(dl / min) + ', até 4x passa.' : min <= 0 ? ': EBITDA negativo, a dívida não caberia.' : '.') + hoje : 'Sem EBITDA de dez anos'), q('Está entre os produtores de menor custo?', 'sem', 'Compare o custo por tonelada ou barril no relatório de produção')];
      r.falta.push('custo de produção por unidade');
    } else if (id === 'utilities') {
      const tt = ctx.tt || null, dHoje = ok(tt?.dl) && tt.ebitda > 0 ? tt.dl / tt.ebitda : null, dle = ok(dHoje) ? dHoje : u.dle, dQ = ok(dHoje) ? 'dívida de ' + String(tt.ate).split('-').reverse().join('/') + ' ÷ 12 meses' : u.y, z = ultimoCom(L, 'cob') || u, a = L[L.indexOf(z) - 1] || {}, l3 = L.slice(-3).filter((x) => ok(x.dvd) && ok(x.fcl)), d3 = l3.reduce((s, x) => s + x.dvd, 0), f3 = l3.reduce((s, x) => s + x.fcl, 0), base = ok(u.at) && ok(L.at(-4)?.at) ? (Math.pow(u.at / L.at(-4).at, 1 / 3) - 1) * 100 : null;
      r.graf = barras(L, ['cob'], ['Cobertura de juros'], 'x', 'Quantas vezes o lucro operacional paga os juros', { linha: 1.5 }) || barras(L, ['dle'], ['Dívida líquida ÷ EBITDA'], 'x', 'Dívida líquida ÷ EBITDA por ano');
      r.kpis = [k(X(z.cob), 'Cobertura de juros', z.y), k(X(a.cob), 'Cobertura antes', a.y ? 'em ' + a.y : 'ano anterior'), k(X(dle), 'Dívida ÷ EBITDA', dQ), k(l3.length === 3 && f3 > 0 ? P(d3 / f3 * 100, 0) : l3.length === 3 ? 'Sem sobra' : '—', 'Dividendo ÷ caixa livre', 'soma de três anos'), k(S(base), 'Ativos', 'crescimento ao ano, 3 anos'), k(P(u.roe), 'ROE', u.y)];
      r.leitura = ok(z.cob) ? 'O lucro operacional de ' + z.y + ' pagou os juros ' + N(z.cob, 1) + ' ' + (z.cob < 2 ? 'vez' : 'vezes') + (ok(a.cob) ? ', contra ' + N(a.cob, 1) + ' no ano anterior' : '') + '. ' + (z.cob < 1.5 ? 'A folga é pequena: juro mais alto ou obra atrasada aperta o dividendo.' : z.cob < 3 ? 'Há folga, mas a dívida ainda pesa no resultado.' : 'A folga é confortável.') : 'Dívida líquida de ' + X(u.dle) + ' o EBITDA em ' + u.y + '. A despesa financeira não veio separada.';
      r.engana = l3.length === 3 && d3 > 0 ? 'Em três anos, os dividendos somaram ' + bi(d3) + ' e o caixa livre, ' + bi(f3) + '. ' + (f3 >= d3 ? 'O dividendo coube no caixa.' : 'A diferença veio de dívida ou do caixa guardado, o que é comum em fase de obra, mas não dura para sempre.') : 'Receita crescendo não basta: confira se o caixa cobre juros, obras e dividendo.';
      r.seguir = ['Quando vence a dívida e a que taxa será renovada.', 'Leilões e revisões tarifárias que mudam a base de ativos.', 'Dividendo contra o caixa livre depois das obras.'];
      r.perguntas = [q('O resultado paga os juros com folga?', sn(ok(z.cob) ? z.cob >= 1.5 : null), X(z.cob) + ' em ' + z.y), q('O dividendo sai do caixa, e não de dívida?', sn(l3.length === 3 && d3 > 0 ? f3 >= d3 : null), l3.length === 3 ? bi(d3) + ' de dividendo contra ' + bi(f3) + ' de caixa livre' : 'Sem três anos completos'), q('A dívida está em nível tolerável para o setor?', sn(ok(dle) ? dle <= 4 : null), ok(dle) ? X(dle) + ' o EBITDA, ' + (ok(dHoje) ? dQ : 'balanço anual de ' + u.y) + ' (até 4x é comum)' + (ok(dHoje) && ok(u.dle) ? '; era ' + X(u.dle) + ' no fim de ' + u.y : '') : 'EBITDA não calculado')];
    } else if (id === 'imoveis' && ctx.fii) {
      const f = ctx.fii, me = (f.meses || []).slice().sort((x, y) => (x.m < y.m ? -1 : 1)), re = (f.rend || []).filter((x) => x.v > 0).slice().sort((x, y) => (x.com < y.com ? -1 : 1)).slice(-12), p0 = me[0], p1 = me.at(-1);
      const dCotas = p0?.cotas > 0 && p1?.cotas > 0 ? (p1.cotas / p0.cotas - 1) * 100 : null, dVp = p0?.vp > 0 && p1?.vp > 0 ? (p1.vp / p0.vp - 1) * 100 : null, papel = /papel/i.test(f.tipo || ''), soma = re.reduce((s, x) => s + x.v, 0);
      r.ano = p1?.m || null;
      r.graf = re.length >= 3 ? { itens: re.map((x) => ({ x: x.com.slice(5, 7) + '/' + x.com.slice(2, 4), v: [x.v] })), nomes: ['Rendimento por cota'], fmt: 'R$', legenda: 'Rendimento por cota, por mês (data com)' } : me.length >= 3 ? { itens: me.slice(-12).map((x) => ({ x: x.m.slice(5) + '/' + x.m.slice(2, 4), v: [x.vp] })), nomes: ['Valor patrimonial por cota'], fmt: 'R$', legenda: 'Valor patrimonial por cota, por mês' } : null;
      r.kpis = [k(ok(f.pvp) ? N(f.pvp, 2) + 'x' : '—', 'P/VP', 'preço ÷ valor patrimonial'), k(P(f.dy), 'Rendimento 12 meses', 'sobre o preço'), papel ? k(ok(p1?.dy) ? P(p1.dy, 2) : '—', 'Rendimento do mês', p1?.m || '') : k(P(f.ffo_yield), 'FFO yield', 'caixa do aluguel ÷ preço'), papel ? k('Papel', 'Tipo', 'recebe juros, não aluguel') : k(P(f.vac), 'Vacância', 'espaço vazio'), k(ok(dCotas) ? S(dCotas) : '—', 'Cotas emitidas', me.length + ' meses'), k(ok(dVp) ? S(dVp) : '—', 'Valor patrimonial', 'por cota, ' + me.length + ' meses')];
      const v = re.map((x) => x.v), mx = Math.max(...v), md = mediana(v), pico = re.length >= 6 && mx > md * 1.3;
      r.leitura = (re.length >= 3 ? 'Nos últimos ' + re.length + ' pagamentos, o fundo distribuiu R$ ' + N(soma, 2) + ' por cota, com mediana de R$ ' + N(md, 2) + ' por pagamento. ' : '') + (ok(dCotas) ? (dCotas > 3 ? 'Emitiu ' + P(dCotas) + ' de cotas novas' + (ok(dVp) ? (dVp >= -0.5 ? ' sem reduzir o valor patrimonial por cota.' : ' e o valor patrimonial por cota mudou ' + S(dVp) + '.') : '.') : 'Quase não emitiu cotas novas no período.') : '') + (!papel && ok(f.vac) ? ' A vacância está em ' + P(f.vac) + '.' : '');
      r.engana = pico ? 'O maior pagamento (R$ ' + N(mx, 2) + ') ficou bem acima do comum (R$ ' + N(md, 2) + '). Pode ser venda de imóvel ou resultado acumulado; não multiplique por 12.' : ok(f.dy) && ok(f.ffo_yield) && !papel && f.dy > f.ffo_yield * 1.15 ? 'Distribui ' + P(f.dy) + ' e gera ' + P(f.ffo_yield) + ' de FFO: está pagando mais do que o aluguel rende.' : papel ? 'Fundo de papel paga mais quando a inflação sobe. Esse extra some quando ela cai.' : 'Rendimento alto não prova qualidade: confira de onde veio o dinheiro no relatório do gestor.';
      r.seguir = ['Se o rendimento por cota se mantém sem ganhos extras.', papel ? 'Atraso de pagamento nos CRIs da carteira.' : 'Vacância e contratos que vencem nos próximos dois anos.', 'O preço das próximas emissões contra o valor patrimonial.'];
      r.perguntas = [q('O rendimento recente repete o padrão?', sn(re.length >= 6 ? !pico : null), re.length >= 6 ? 'Maior pagamento R$ ' + N(mx, 2) + ' · mediana R$ ' + N(md, 2) : 'Poucos pagamentos na base'), papel ? q('O preço está perto do valor patrimonial?', sn(ok(f.pvp) ? f.pvp >= 0.85 && f.pvp <= 1.08 : null), ok(f.pvp) ? 'P/VP de ' + N(f.pvp, 2) : 'Sem valor patrimonial') : q('A vacância está baixa?', sn(ok(f.vac) ? f.vac <= 10 : null), ok(f.vac) ? P(f.vac) + ' (até 10% é aceitável)' : 'Não informada'), q('As emissões preservaram o valor da cota?', sn(ok(dCotas) && ok(dVp) ? (dCotas <= 3 ? true : dVp >= -1) : null), ok(dCotas) ? 'Cotas ' + S(dCotas) + ' · valor por cota ' + S(dVp) : 'Sem histórico')];
    } else if (id === 'imoveis') {
      const pf = ctx.cap > 0 && u.ffo > 0 ? ctx.cap / u.ffo : null, LF = L.filter((x) => ok(x.ffoA)), cresA = LF.length >= 4 && LF.at(-4).ffoA > 0 ? (Math.pow(LF.at(-1).ffoA / LF.at(-4).ffoA, 1 / 3) - 1) * 100 : null, a3 = L.at(-4), dil = ok(u.ac) && a3?.ac > 0 ? (u.ac / a3.ac - 1) * 100 : null;
      r.graf = barras(L, ['ffoA', 'lpa'], ['FFO por ação', 'Lucro por ação'], M, 'FFO e lucro contábil por ação');
      r.kpis = [k(ok(u.ffoA) ? M + ' ' + N(u.ffoA, 2) : '—', 'FFO por ação', u.y), k(ok(u.lpa) ? M + ' ' + N(u.lpa, 2) : '—', 'Lucro por ação', u.y), k(X(pf), 'Preço ÷ FFO', 'preço atual'), k(ok(ctx.pl) && ctx.pl > 0 ? X(ctx.pl) : '—', 'P/L', 'engana neste setor'), k(ok(u.ffo) && u.ffo > 0 && ok(u.dvd) ? P(u.dvd / u.ffo * 100, 0) : '—', 'Dividendo ÷ FFO', u.y), k(ok(dil) ? S(dil) : '—', 'Quantidade de ações', 'em três anos')];
      r.leitura = ok(u.ffoA) ? 'O FFO foi de ' + M + ' ' + N(u.ffoA, 2) + ' por ação em ' + u.y + ', contra ' + M + ' ' + N(u.lpa, 2) + ' de lucro.' + (cresA !== null ? ' Em três anos, o FFO por ação ' + (cresA >= 0 ? 'cresceu ' : 'caiu ') + P(Math.abs(cresA)) + ' ao ano.' : '') : 'Não há depreciação separada para calcular o FFO.';
      r.engana = ok(pf) && ctx.pl > 0 ? 'Pelo lucro, a ação custa ' + X(ctx.pl) + '; pelo FFO, ' + X(pf) + '. A diferença é quase toda depreciação, que não sai do caixa.' : 'O lucro contábil desconta a depreciação dos imóveis, que não sai do caixa.';
      r.seguir = ['FFO por ação crescendo mesmo com novas ações.', 'Vencimento e custo da dívida nos próximos dois anos.', 'Ocupação e reajuste dos aluguéis.'];
      r.perguntas = [q('O FFO por ação cresce?', sn(cresA === null ? null : cresA > 0), cresA === null ? 'Menos de quatro anos de dado' : S(cresA) + ' ao ano em três anos'), q('O dividendo cabe no FFO?', sn(u.ffo > 0 && ok(u.dvd) ? u.dvd <= u.ffo : null), u.ffo > 0 && ok(u.dvd) ? P(u.dvd / u.ffo * 100, 0) + ' do FFO' : 'Sem dividendo na base'), q('Cresce sem emitir muita ação?', sn(dil === null ? null : dil <= 10), dil === null ? 'Sem histórico de ações' : S(dil) + ' em três anos')];
      r.falta.push('ocupação e prazo dos contratos');
    } else {
      const l5 = L.slice(-5).filter((x) => ok(x.fco) && ok(x.luc)), sF = l5.reduce((s, x) => s + x.fco, 0), sL = l5.reduce((s, x) => s + x.luc, 0), cv = l5.length >= 3 && sL > 0 ? sF / sL : null, rm = media(L.slice(-5).map((x) => x.roic)), b5 = L.at(-6), cg = b5?.rec > 0 && u.rec > 0 ? (Math.pow(u.rec / b5.rec, 1 / 5) - 1) * 100 : null;
      r.graf = barras(L, ['fco', 'luc'], ['Caixa operacional', 'Lucro'], M + 'mi', 'Caixa da operação e lucro, por ano');
      r.kpis = [k(P(u.roic), 'ROIC', u.y), k(P(rm), 'ROIC médio', 'cinco anos'), k(ok(cv) ? X(cv, 2) : '—', 'Caixa ÷ lucro', 'soma de ' + l5.length + ' anos'), k(X(dv(u.cap, u.da), 1), 'Investimento ÷ depreciação', u.y), k(ok(u.dle) ? (u.dle < 0 ? 'Caixa líquido' : X(u.dle)) : '—', 'Dívida ÷ EBITDA', u.y), k(S(cg), 'Receita', 'ao ano, cinco anos')];
      r.leitura = (cv !== null ? 'Em ' + l5.length + ' anos, cada 1 de lucro virou ' + N(cv, 2) + ' de caixa. ' + (cv >= 1 ? 'O lucro é confirmado pelo caixa. ' : cv >= 0.7 ? 'Boa parte do lucro virou caixa. ' : 'Muito lucro não virou caixa: procure o motivo no capital de giro. ') : '') + (ok(u.roic) ? 'O ROIC foi de ' + P(u.roic) + ' em ' + u.y + (ok(rm) ? ', com média de ' + P(rm) + '.' : '.') : '');
      r.engana = 'Desconfie de EBITDA ou lucro “ajustado”' + (ok(u.ebitda) && ok(u.fco) && u.ebitda > 0 ? ': aqui o EBITDA de ' + u.y + ' foi ' + bi(u.ebitda) + ' e o caixa da operação, ' + bi(u.fco) + '.' : '.');
      r.seguir = ['Se o caixa continua acompanhando o lucro.', 'Se novos investimentos mantêm o ROIC.', 'Despesas “não recorrentes” que voltam todo ano.'];
      r.perguntas = [q('O lucro vira caixa?', sn(cv === null ? null : cv >= 0.8), cv === null ? 'Sem três anos completos' : N(cv, 2) + ' de caixa por 1 de lucro'), q('O retorno supera o custo do dinheiro?', sn(ok(rm) && ok(ctx.juro) ? rm > ctx.juro : null), ok(rm) ? 'ROIC médio de ' + P(rm) + (ok(ctx.juro) ? ' contra juro básico de ' + P(ctx.juro, 2) : '') : 'ROIC não calculado'), q('A dívida é tranquila?', sn(ok(u.dle) ? u.dle <= 2.5 : null), ok(u.dle) ? (u.dle < 0 ? 'Tem mais caixa do que dívida' : X(u.dle) + ' o EBITDA') : 'EBITDA não calculado')];
    }
    if (!r.leitura.trim()) r.leitura = 'O resultado de ' + u.y + ' foi ' + bi(u.luc) + '. O balanço padronizado não traz o bastante para calcular retorno e caixa desta empresa.';
    if (HOLDING.test(ctx.ticker || '') && id === 'geral') { r.engana = 'Esta é uma holding: o lucro é a parte dela no lucro das empresas de que é dona e quase não passa pelo caixa. Aqui, compare o preço com o valor das participações, não com o caixa da operação.'; r.leitura = 'O lucro de ' + u.y + ' foi ' + bi(u.luc) + ', com ROE de ' + P(u.roe) + '. Para entender o resultado, abra a ficha das empresas controladas.'; r.perguntas[0] = q('O lucro vira caixa?', 'sem', 'Não se aplica direto: veja os dividendos que a holding recebe'); }
    if (LOCADORA.test(ctx.ticker || '') && id === 'geral') { r.engana = 'Locadora compra e vende frota o ano todo, e essa compra entra no caixa da operação. Caixa abaixo do lucro costuma ser frota nova, não lucro ruim. Olhe a dívida e o retorno sobre o capital.'; r.perguntas[0] = q('O lucro vira caixa?', 'sem', 'A compra de frota distorce essa conta: veja o ROIC'); }
    return r;
  }
  return Object.freeze({ GUIAS: G, setorDe, preparar, posicaoCiclo, selo, caso, fmt: { N, P, X, S } });
});
;
/* === src/analysis/modelos-setor-v1697.js === */
/* v1697 — "Modelos do setor": 2 a 3 modelos de preço por família de empresa, na ficha do ativo (Research).
 * NÃO muda o "preço justo" do app (fonte única: DiarioScreenersInteligencia.precoJustoAcao); aqui é leitura à parte.
 * Contas puras e exportadas (rodam no Node). Dados: guia-setor-br.json (balanços anuais, R$ milhões),
 * a ficha (preço e múltiplos), o último ITR (fichas extras) e juros pelo DiarioDados.macro. */
(function (w, factory) {
  'use strict';
  const M = typeof module === 'object' && module.exports ? require('./guia-setor-motor-v1685.js') : w && w.DiarioGuiaSetorMotor;
  const api = factory(w, M);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (w) w.DiarioModelosSetor = api;
})(typeof window !== 'undefined' ? window : null, function (w, M) {
  'use strict';
  const ok = (x) => typeof x === 'number' && Number.isFinite(x);
  const num = (x) => (x === null || x === undefined || x === '' || !Number.isFinite(Number(x)) ? null : Number(x));
  const N = (v, c = 2) => (ok(v) ? v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }) : '—');
  const R = (v) => (ok(v) ? 'R$ ' + N(v) : '—');
  const P = (v, c = 1) => (ok(v) ? N(v * 100, c) + '%' : '—');
  const dataBr = (s) => (/^\d{4}-\d{2}-\d{2}/.test(String(s || '')) ? String(s).slice(0, 10).split('-').reverse().join('/') : String(s || 'sem data'));
  const quantil = (l, q) => { const a = l.filter(ok).sort((x, y) => x - y); if (!a.length) return null; const p = (a.length - 1) * q, i = Math.floor(p); return a[i] + (a[Math.min(i + 1, a.length - 1)] - a[i]) * (p - i); };
  const mediana = (l) => quantil(l, 0.5);
  const media = (l) => { const a = l.filter(ok); return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; };

  /* ---------- contas básicas (taxas em fração: 0,15 = 15%) ---------- */
  /** P/VP justificado = (ROE − g) ÷ (k − g). */
  const pvpJusto = (roe, k, g) => (ok(roe) && ok(k) && ok(g) && k > g && roe > g ? (roe - g) / (k - g) : null);
  /** P/L justo = parte distribuída ÷ (k − g); distribui 1 − g ÷ ROE, nunca menos de 20%. */
  const plJusto = (k, g, roe) => (ok(k) && ok(g) && k > g ? Math.max(0.2, roe > 0 ? 1 - g / roe : 0.2) / (k - g) : null);
  /** Patrimônio + retorno acima de k por n anos, a vantagem caindo em linha reta até zero; sem valor terminal. */
  function lucroResidual(vpa, roe, k, g, n = 10) {
    if (!(vpa > 0) || ![roe, k, g].every(ok) || k <= -1) return null;
    let v = vpa, b = vpa;
    for (let t = 1; t <= n; t++) { v += (roe - k) * (1 - (t - 1) / n) * b / Math.pow(1 + k, t); b *= 1 + g; }
    return v;
  }
  /** Dois estágios: fluxo cresce g1 por n anos e g2 para sempre, trazidos a k. */
  function doisEstagios(f0, g1, g2, k, n = 5) {
    if (!(f0 > 0) || ![g1, g2, k].every(ok) || k <= g2) return null;
    let v = 0, f = f0;
    for (let t = 1; t <= n; t++) { f *= 1 + g1; v += f / Math.pow(1 + k, t); }
    return v + f * (1 + g2) / (k - g2) / Math.pow(1 + k, n);
  }
  const porEv = (ebitda, mult, dividaLiq, papeis) => (ebitda > 0 && ok(dividaLiq) && papeis > 0 ? (ebitda * mult - dividaLiq) / papeis : null);
  /** Valor da firma = capital × (ROIC − g) ÷ (custo do capital − g). */
  const porRoic = (capital, roic, wacc, g, dividaLiq, papeis) => (capital > 0 && ok(roic) && ok(wacc) && wacc > g && ok(dividaLiq) && papeis > 0 ? (capital * (roic - g) / (wacc - g) - dividaLiq) / papeis : null);

  /** Quantos papéis (milhões) dividem a empresa. Unit (final 11) não usa o número de ações direto. */
  function papeisDe({ ticker, cap, preco, patrimonio, vpa, acoes }) {
    const porCap = cap > 0 && preco > 0 ? cap / preco / 1e6 : null;
    const porVpa = patrimonio > 0 && vpa > 0 ? patrimonio / vpa : null;
    const n = acoes > 0 ? acoes / 1e6 : null;
    if (/11$/.test(String(ticker || ''))) {
      const u = porCap || porVpa;
      return u && (!n || n / u >= 1.5) ? u : null;
    }
    return n || porCap || porVpa;
  }

  const resumo = (mods, preco) => {
    const v = mods.filter((m) => m.status === 'ok').map((m) => m.base);
    if (!v.length) return null;
    const min = Math.min(...v), max = Math.max(...v), med = mediana(v);
    return { n: v.length, min, med, max, diverge: v.length > 1 && max / min > 1.6, dif: preco > 0 ? med / preco - 1 : null };
  };

  /* ---------- um modelo: três cenários ---------- */
  function modelo(nome, formula, engana, entradas, fn, motivo) {
    const m = { nome, formula, engana, entradas };
    if (motivo) return { ...m, status: motivo.falta ? 'faltam' : 'nao', motivo: motivo.falta || motivo.nao };
    const v = [0, 1, 2].map(fn);
    if (!ok(v[1])) return { ...m, status: 'faltam', motivo: 'Entrada ausente para esta conta.' };
    if (v[1] <= 0) return { ...m, status: 'nao', motivo: 'A conta dá valor zero ou negativo com os dados atuais.' };
    const c = (x) => (ok(x) && x > 0 ? x : null);
    return { ...m, status: 'ok', cons: c(v[0]), base: v[1], otim: c(v[2]) };
  }

  const NOMES = { bancos: 'Bancos', seguros: 'Seguradoras', utilities: 'Energia, saneamento e telefonia', varejo: 'Varejo e consumo', software: 'Tecnologia', ciclicas: 'Cíclicas', geral: 'Indústria, saúde e serviços', fii: 'Fundo imobiliário' };

  /**
   * entrada = { ticker, emp (guia-setor), familia?, banco?, preco, cap (reais), vpa, roe (%), dpa, k (%, opcional),
   *             ltm {rec,luc,ebit,ate} (reais), acoes (unidades), juros {selic:{v,data,fonte}, ipca:{…}} }
   */
  function calcular(e) {
    const L = M.preparar(e.emp), tk = String(e.ticker || '').toUpperCase();
    let fam = e.familia || e.emp?.g || M.setorDe({ ticker: tk, setor: e.setor, segmento: e.segmento });
    if (e.banco && fam !== 'seguros') fam = 'bancos';
    if (fam === 'imoveis') fam = 'geral';
    const base = { ticker: tk, familia: fam, nome: NOMES[fam] || NOMES.geral, preco: e.preco > 0 ? e.preco : null, modelos: [] };
    const selic = num(e.juros?.selic?.v), ipcaV = num(e.juros?.ipca?.v);
    if (!L.length) return { ...base, erro: 'Sem balanços anuais deste ativo na base: faltam dados.' };
    if (selic === null || ipcaV === null) return { ...base, erro: 'Sem leitura de Selic ou IPCA agora: faltam dados.' };
    const u = L.at(-1), l5 = L.slice(-5), l10 = L.slice(-10), ltm = e.ltm || {};
    const mi = (v) => (num(v) === null ? null : num(v) / 1e6);
    const rec = mi(ltm.rec) > 0 ? mi(ltm.rec) : u.rec > 0 ? u.rec : null;
    const luc = mi(ltm.luc) ?? u.luc ?? null, ebit = mi(ltm.ebit) ?? u.ebit ?? null;
    const papeis = papeisDe({ ticker: tk, cap: e.cap, preco: e.preco, patrimonio: u.pl, vpa: e.vpa, acoes: e.acoes });
    const vpa = e.vpa > 0 ? e.vpa : papeis && u.pl > 0 ? u.pl / papeis : null;
    const k0 = num(e.k) > 0 ? num(e.k) / 100 : (selic + 3.5) / 100, ipca = ipcaV / 100;
    const k = [k0 + 0.015, k0, k0 - 0.015], g = [ipca - 0.01, ipca, ipca + 0.01];
    const g1 = [ipca - 0.02, ipca, ipca + 0.03], g2 = [ipca - 0.02, ipca - 0.01, ipca];
    const roes = l5.map((x) => (ok(x.roe) ? x.roe / 100 : null)).filter(ok);
    const roeAtual = num(e.roe) !== null ? num(e.roe) / 100 : null;
    const roe5 = mediana(roes), roeRef = [roeAtual, media(roes)].filter(ok);
    const roeC = roeRef.length ? [Math.min(...roeRef), media(roeRef), Math.max(...roeRef)] : [null, null, null];
    const dl = ok(u.div) ? u.div - (u.cx || 0) : null;

    const balanco = ['Balanço anual (CVM)', String(u.y)];
    const itr = ltm.ate ? ['Últimos 12 meses (ITR)', 'até ' + dataBr(ltm.ate)] : null;
    const eJ = [['Selic', N(selic) + '% ao ano, ' + dataBr(e.juros.selic.data)], ['IPCA 12 meses', N(ipcaV) + '%, ' + dataBr(e.juros.ipca.data)]];
    const eK = [['Retorno exigido (k, nominal)', P(k[1]) + ' (cenários ' + P(k[0]) + ' a ' + P(k[2]) + '); em termos reais, ' + P((1 + k[1]) / (1 + ipca) - 1)], ...eJ];
    const eP = [['Papéis usados na divisão', papeis ? N(papeis, 0) + ' milhões' : 'sem dado']];
    const semPapeis = !papeis ? { falta: 'Não dá para saber em quantos papéis dividir (unit sem valor de mercado).' } : null;

    /* Caixa do acionista e lucro médio/normal */
    const fcls = l5.map((x) => x.fcl).filter(ok), fcl = mediana(fcls);
    const margens = l10.filter((x) => x.rec > 0 && ok(x.ml)).map((x) => x.ml / 100);
    const semMargem = margens.length < 6 ? { falta: 'Menos de 6 anos de margem na base.' } : !rec ? { falta: 'Sem receita atual.' } : null;
    const mComum = [quantil(margens, 0.25), mediana(margens), quantil(margens, 0.75)];
    const prejuizo = ok(luc) && luc < 0 ? ' Atenção: prejuízo nos últimos 12 meses.' : '';
    const ePL = (i) => plJusto(k[i], g[i], roe5);

    const mResidual = () => modelo('Lucro residual', 'Patrimônio por papel mais o que o retorno passa do exigido por 10 anos, com a vantagem caindo até zero.',
      'Depende do patrimônio contábil e do ROE se manter; não conta nada depois do 10º ano.',
      [['Patrimônio por papel', R(vpa)], ['ROE (cenários)', roeC.map((x) => P(x)).join(' / ')], balanco, ...eK],
      (i) => lucroResidual(vpa, roeC[i], k[i], g[i]), !(vpa > 0) || roeC[1] === null ? { falta: 'Sem patrimônio por papel ou ROE.' } : null);
    const mFcl = () => modelo('Caixa livre descontado (3 cenários)', 'Caixa livre (operação menos investimento) cresce por 5 anos e depois segue a inflação, trazido a hoje pelo retorno exigido.',
      'Caixa livre oscila muito com estoque e obra; aquisições, aluguéis (IFRS 16) e às vezes juros ficam fora dele.',
      [['Caixa livre, mediana de ' + fcls.length + ' anos', 'R$ ' + N(fcl, 0) + ' milhões'], ['Crescimento 5 anos', g1.map((x) => P(x)).join(' / ')], ['Depois', g2.map((x) => P(x)).join(' / ')], balanco, ...eP, ...eK],
      (i) => { const v = doisEstagios(fcl, g1[i], g2[i], k[i]); return v === null ? null : v / papeis; },
      fcls.length < 3 ? { falta: 'Menos de 3 anos com caixa operacional e investimento.' } : !(fcl > 0) ? { nao: 'Caixa livre mediano negativo ou zero.' } : fcl > 3 * Math.max(0, mediana(l5.map((x) => x.luc))) ? { nao: 'Caixa livre mais de 3 vezes o lucro: aluguéis, juros ou antecipação de recebíveis ficam fora dele.' } : semPapeis);
    const mMargem = (nome, margem, explica, engana) => modelo(nome, explica, engana + prejuizo,
      [['Receita', 'R$ ' + N(rec, 0) + ' milhões'], ['Margem líquida (cenários)', margem.map((x) => P(x)).join(' / ')], ['P/L justo (cenários)', [0, 1, 2].map((i) => N(ePL(i), 1) + 'x').join(' / ')], itr || balanco, ...eP, ...eK],
      (i) => (ok(margem[i]) && ok(ePL(i)) ? rec * margem[i] * ePL(i) / papeis : null),
      semMargem || (!(margem[1] > 0) ? { nao: 'A margem usada é negativa ou zero: prejuízo não gera P/L.' } : semPapeis));
    const mEvEbitda = (nome, ebitda, mult, explica, engana, extra, motivo) => modelo(nome, explica, engana,
      [['EBITDA usado', 'R$ ' + N(ebitda, 0) + ' milhões'], ['Múltiplo (premissa fixa do app, não é dado de mercado)', mult.map((x) => N(x, 1) + 'x').join(' / ')], ['Dívida líquida', 'R$ ' + N(dl, 0) + ' milhões'], balanco, ...(extra || []), ...eP],
      (i) => porEv(ebitda, mult[i], dl, papeis),
      motivo || (!ok(ebitda) || dl === null ? { falta: 'Sem EBITDA ou dívida na base.' } : ebitda <= 0 ? { nao: 'EBITDA negativo ou zero.' } : semPapeis));

    const ms = base.modelos;
    if (fam === 'bancos') {
      ms.push(modelo('P/VP justificado', 'Patrimônio por papel × (ROE − crescimento) ÷ (retorno exigido − crescimento).',
        'Supõe ROE para sempre; calote alto derruba o ROE depois do balanço.',
        [['Patrimônio por papel', R(vpa)], ['ROE (cenários)', roeC.map((x) => P(x)).join(' / ')], ['Crescimento (g, nominal)', g.map((x) => P(x)).join(' / ')], balanco, ...eK],
        (i) => { const x = pvpJusto(roeC[i], k[i], g[i]); return x === null ? null : x * vpa; },
        !(vpa > 0) || roeC[1] === null ? { falta: 'Sem patrimônio por papel ou ROE.' } : !(roeC[1] > g[1]) ? { nao: 'ROE abaixo do crescimento: a fórmula não vale.' } : null), mResidual());
    } else if (fam === 'seguros') {
      const lucs = l5.map((x) => x.luc).filter(ok), lm = media(lucs);
      ms.push(modelo('P/L sobre o lucro médio', 'Lucro médio dos últimos anos × P/L justo ÷ papéis.', 'A média é nominal (sem correção da inflação) e um evento grande ainda não visto não aparece.',
        [['Lucro médio de ' + lucs.length + ' anos', 'R$ ' + N(lm, 0) + ' milhões'], ['P/L justo (cenários)', [0, 1, 2].map((i) => N(ePL(i), 1) + 'x').join(' / ')], balanco, ...eP, ...eK],
        (i) => (ok(ePL(i)) ? lm * ePL(i) / papeis : null),
        lucs.length < 3 ? { falta: 'Menos de 3 anos de lucro.' } : !(lm > 0) ? { nao: 'Lucro médio negativo: prejuízo não gera P/L.' } : semPapeis), mResidual());
    } else if (fam === 'utilities') {
      const divs = L.slice(-3).map((x) => x.dvd).filter(ok), d3 = papeis && divs.length === 3 ? media(divs) / papeis : null;
      const ds = [e.dpa > 0 ? e.dpa : null, d3].filter((x) => x > 0);
      const d0 = ds.length ? [Math.min(...ds), media(ds), Math.max(...ds)] : [null, null, null];
      ms.push(modelo('Dividendos em dois estágios', 'Dividendo por papel cresce por 5 anos e depois cresce menos, para sempre; tudo trazido a hoje.',
        'Dividendo pago com dívida nova ou extraordinário infla o valor; fim de concessão não entra.',
        [['Dividendo por papel (12 meses e média de 3 anos)', d0.map(R).join(' / ')], ['Crescimento 5 anos', g1.map((x) => P(x)).join(' / ')], ['Depois', g2.map((x) => P(x)).join(' / ')], balanco, ...eK],
        (i) => doisEstagios(d0[i], g1[i], g2[i], k[i]), !ds.length ? { falta: 'Sem dividendo por papel.' } : null));
      const eb = ok(ebit) && ok(u.da) ? ebit + u.da : null;
      ms.push(mEvEbitda('EV/EBITDA', eb, [5, 6.5, 8], 'EBITDA × múltiplo, menos a dívida líquida, ÷ papéis.', 'O múltiplo é uma premissa; em transmissoras o EBITDA contábil difere do caixa.', itr ? [itr] : []));
    } else if (fam === 'ciclicas') {
      ms.push(mMargem('Lucro com a margem comum do ciclo', mComum, 'Receita atual × margem líquida de um ano comum (10 anos) × P/L justo.', 'Receita no pico de preço infla o valor mesmo com margem comum.'));
      const me = l10.filter((x) => x.rec > 0 && ok(x.ebitda)).map((x) => x.ebitda / x.rec);
      const ebc = me.length >= 6 && rec ? rec * mediana(me) : null;
      ms.push(mEvEbitda('EV/EBITDA de ciclo', ebc, [3.5, 4.5, 5.5], 'Receita atual × margem EBITDA mediana de 10 anos × múltiplo, menos a dívida líquida.', 'Se o preço do produto mudou de patamar, a mediana antiga engana.', [['Margem EBITDA mediana', P(mediana(me))]],
        me.length < 6 ? { falta: 'Menos de 6 anos de EBITDA.' } : null));
    } else if (fam === 'varejo') {
      ms.push(mMargem('Lucro com a margem comum', mComum, 'Receita atual × margem líquida de um ano comum (10 anos) × P/L justo.', 'Margem antiga pode não voltar se a concorrência mudou.'), mFcl());
    } else if (fam === 'software') {
      ms.push(mFcl(), mMargem('Receita × margem madura', [0.08, 0.12, 0.18], 'Receita atual × margem líquida que uma empresa madura do ramo teria × P/L justo.', 'A margem madura é premissa fixa do app (8%, 12% e 18%), não é dado da empresa.'));
    } else {
      ms.push(mFcl());
      const ics = l5.filter((x) => ok(x.pl) && ok(x.div) && ok(x.ebit)).map((x) => ({ ic: x.pl + x.div - (x.cx || 0), nopat: x.ebit * 0.66 })).filter((x) => x.ic > 0);
      const roic = ics.length >= 3 ? mediana(ics.map((x) => x.nopat / x.ic)) : null;
      const ic = ok(u.pl) && ok(u.div) ? u.pl + u.div - (u.cx || 0) : null;
      const pesoD = ok(u.div) && u.pl > 0 ? u.div / (u.div + u.pl) : null;
      const wacc = pesoD === null ? [null, null, null] : k.map((x) => x * (1 - pesoD) + (selic + 2) / 100 * 0.66 * pesoD);
      ms.push(modelo('ROIC × custo do capital', 'Capital investido × (ROIC − crescimento) ÷ (custo do capital − crescimento), menos a dívida líquida.',
        'ROIC alto hoje pode não durar com capital novo; capital contábil baixo distorce o ROIC.',
        [['ROIC mediano (imposto de 34%)', P(roic)], ['Capital investido', 'R$ ' + N(ic, 0) + ' milhões'], ['Custo do capital (dívida a Selic + 2 p.p., após imposto)', wacc.map((x) => P(x)).join(' / ')], balanco, ...eP, ...eJ],
        (i) => porRoic(ic, roic, wacc[i], g[i], dl, papeis),
        roic === null || ic === null || dl === null ? { falta: 'Sem EBIT, dívida ou patrimônio por 3 anos.' } : !(roic > g[1]) ? { nao: 'ROIC abaixo do crescimento: a fórmula não vale.' } : semPapeis));
      ms.push(mMargem('Lucro com a margem comum', mComum, 'Receita atual × margem líquida de um ano comum (10 anos) × P/L justo.', 'Não conta crescimento acima da inflação: empresa que cresce rápido fica barata demais aqui.'));
    }
    base.resumo = resumo(ms, base.preco);
    return base;
  }

  /** FII: e = { ticker, preco, dy (% 12m), vp (R$/cota), dataDados, ntnb {v,data,fonte} } */
  function calcularFii(e) {
    const preco = e.preco > 0 ? e.preco : null, ntnb = num(e.ntnb?.v);
    const rend = preco && e.dy > 0 ? preco * e.dy / 100 : null;
    const taxa = ntnb === null ? [] : [4, 3, 2].map((p) => (ntnb + p) / 100);
    const quando = ['Dados do fundo', dataBr(e.dataDados)];
    const modelos = [
      modelo('Rendimento ÷ (NTN-B + prêmio)', 'Rendimento de 12 meses por cota ÷ taxa real da NTN-B mais um prêmio de risco.',
        'Taxa é real: supõe rendimento subindo com a inflação. Fundo de papel (CRI) distribui a inflação e parece valer mais.',
        [['Rendimento 12 meses', R(rend)], ['NTN-B (taxa real)', ntnb === null ? 'sem dado' : N(ntnb) + '%, ' + dataBr(e.ntnb.data) + ' · ' + (e.ntnb.fonte || '')], ['Prêmio (premissa)', '4 / 3 / 2 pontos'], quando],
        (i) => rend / taxa[i], rend === null ? { falta: 'Sem rendimento de 12 meses.' } : ntnb === null ? { falta: 'Sem leitura da NTN-B.' } : null),
      modelo('P/VP', 'Valor patrimonial por cota × 0,90 / 1,00 / 1,05.', 'O valor patrimonial vem de laudo ou marcação e pode estar atrasado; os multiplicadores são premissa.',
        [['Valor patrimonial por cota', R(e.vp)], quando], (i) => e.vp * [0.9, 1, 1.05][i], !(e.vp > 0) ? { falta: 'Sem valor patrimonial por cota.' } : null),
    ];
    return { ticker: e.ticker, familia: 'fii', nome: NOMES.fii, preco, modelos, resumo: resumo(modelos, preco) };
  }

  /* ---------- tela ---------- */
  const api = { calcular, calcularFii, pvpJusto, plJusto, lucroResidual, doisEstagios, porEv, porRoic, papeisDe, resumo, quantil };
  if (!w || !w.document) return api;
  const d = w.document;
  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const RAW = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/';
  const dados = {}, voo = {};
  /** Arquivo do site, uma vez por sessão; falhou, tenta de novo depois de 1 min. */
  function arquivo(nome) {
    if (voo[nome]) return voo[nome];
    return (voo[nome] = (async () => {
      for (const u of ['./dados-publicos/' + nome, RAW + nome]) { try { const r = await w.fetch(u, { credentials: 'omit' }); if (r.ok) return (dados[nome] = await r.json()); } catch {} }
      dados[nome] = null; setTimeout(() => { delete voo[nome]; delete dados[nome]; }, 60000); return null;
    })());
  }
  let macroPedida = false, macroPronta = false;
  /** true quando os arquivos e os juros chegaram; senão pede e chama pronto() uma vez. */
  function preparado(nomes, pronto) {
    const falta = nomes.filter((n) => !(n in dados));
    if (!macroPedida) { macroPedida = true; const c = w.DiarioDados?.carregar; voo.macro = Promise.resolve(c ? c() : null).catch(() => null).then(() => { macroPronta = true; }); }
    if (!falta.length && macroPronta) return true;
    if (pronto) Promise.all([...falta.map(arquivo), voo.macro]).then(() => pronto());
    return false;
  }
  const macro = (nome) => { try { return w.DiarioDados?.macro?.[nome]?.() || null; } catch { return null; } };
  function ntnbAtual() {
    const m = macro('ntnb'); if (m) return m;
    const j = dados['ntnb-tesouro.json'], alvo = new Date().getFullYear() + 9;
    const t = (j?.titulos || []).filter((x) => /IPCA/.test(x.titulo) && num(x.taxaCompra) > 0).sort((a, b) => Math.abs(+a.vencimento.slice(0, 4) - alvo) - Math.abs(+b.vencimento.slice(0, 4) - alvo))[0];
    return t ? { v: num(t.taxaCompra), data: j.dataBase, fonte: 'Tesouro IPCA+ ' + t.vencimento.slice(0, 4) } : null;
  }
  const precoDe = (tk, reserva) => { const q = w.DiarioDados?.preco?.(tk, 'BR'); return q && q.px > 0 ? Number(q.px) : num(reserva); };

  const CSS = '.ms17{margin-top:12px}.ms17 h3{margin:0 0 4px}.ms17 .ms-r{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:8px 0}' +
    '.ms17 .ms-r>div{background:var(--gf-l2,transparent);border:1px solid var(--gf-bd,#8884);border-radius:12px;padding:8px;min-width:0}' +
    '.ms17 .ms-r span{display:block;font-size:12px;color:var(--gf-mut,inherit)}.ms17 .ms-r b{font-family:var(--gf-mono,monospace);font-variant-numeric:tabular-nums;font-size:14px;overflow-wrap:anywhere}' +
    '.ms17 .ms-m{border-top:1px solid var(--gf-bd,#8884);padding-top:10px;margin-top:10px}.ms17 h4{margin:0}.ms17 summary{min-height:40px;display:flex;align-items:center;cursor:pointer}' +
    '.ms17 p{margin:6px 0;overflow-wrap:anywhere}.ms17 .ms-av{border:1px solid var(--gf-bd,#8884);border-radius:10px;padding:8px}';
  function estilo() { if (d.getElementById('ms17-css')) return; const s = d.createElement('style'); s.id = 'ms17-css'; s.textContent = CSS; d.head.appendChild(s); }
  const tres = (a, rot) => '<div class="ms-r">' + rot.map((t, i) => '<div><span>' + t + '</span><b>' + (a[i] > 0 ? R(a[i]) : '—') + '</b></div>').join('') + '</div>';
  function desenhar(c) {
    estilo();
    const s = c.resumo;
    return '<section class="ap-card ms17" data-ms17="' + E(c.ticker) + '"><h3>Modelos do setor</h3><p class="ap-mut">' + E(c.nome) + '. Leitura à parte: não muda o preço justo do app. Não é recomendação.</p>' +
      (c.erro ? '<p>' + E(c.erro) + '</p>' : (s ? tres([s.min, s.med, s.max], ['Mínimo', 'Mediana', 'Máximo']) +
        '<p>Cenário base de ' + s.n + (s.n > 1 ? ' modelos' : ' modelo') + '. Preço atual <b>' + R(c.preco) + '</b>' + (s.dif === null ? '' : ': mediana ' + N(Math.abs(s.dif) * 100, 0) + '% ' + (s.dif >= 0 ? 'acima' : 'abaixo') + ' do preço') + '.</p>' +
        (s.diverge ? '<p class="ms-av"><b>Atenção:</b> os modelos divergem muito (o maior é ' + N(s.max / s.min, 1) + ' vezes o menor). Veja as premissas antes de usar.</p>' : '') : '<p>Nenhum modelo pôde ser calculado.</p>') +
      c.modelos.map((m) => '<div class="ms-m"><h4>' + E(m.nome) + '</h4>' + (m.status === 'ok' ? tres([m.cons, m.base, m.otim], ['Conservador', 'Base', 'Otimista'])
        : '<p><b>' + (m.status === 'nao' ? 'Não se aplica' : 'Faltam dados') + '.</b> ' + E(m.motivo) + '</p>') +
        '<details id="ms17-' + E(c.ticker + '-' + m.nome.replace(/\W+/g, '')) + '"><summary>Como foi calculado</summary><p>' + E(m.formula) + '</p>' + m.entradas.map((x) => '<p><span class="ap-mut">' + E(x[0]) + ':</span> ' + E(x[1]) + '</p>').join('') + '<p><b>Onde engana:</b> ' + E(m.engana) + '</p></details></div>').join('')) + '</section>';
  }
  const esperando = '<section class="ap-card ms17" aria-busy="true"><h3>Modelos do setor</h3><p class="ap-mut">Buscando balanços e juros…</p></section>';

  /** r = linha da ficha de ação; fx = ficha extra (último ITR); pronto = redesenhar. */
  api.html = function (r, fx, pronto) {
    if (!r?.ticker) return '';
    if (!preparado(['guia-setor-br.json'], pronto)) return esperando;
    const D = dados['guia-setor-br.json'], emp = D?.empresas?.[D?.tickers?.[r.ticker]];
    const selic = macro('selic'), ipca = macro('ipca12');
    return desenhar(calcular({ ticker: r.ticker, emp, setor: r.setor, segmento: r.segmento, banco: !!r.isBanco, preco: precoDe(r.ticker, r.preco), cap: num(r.cap), vpa: num(r.vpa), roe: num(r.roe), dpa: num(r.dpa), k: num(r.keNominalPct), ltm: fx?.ltm, acoes: num(fx?.acoes?.n), juros: { selic, ipca } }));
  };
  api.htmlFii = function (f, dataDados, pronto) {
    if (!f?.ticker) return '';
    if (!preparado(['ntnb-tesouro.json'], pronto)) return esperando;
    const cot = num(f.cotacao), preco = precoDe(f.ticker, cot);
    const vp = f.vp_cota > 0 ? Number(f.vp_cota) : cot > 0 && f.p_vp > 0 ? cot / f.p_vp : null;
    /* o DY é da cotação da lista; o rendimento em reais não muda com o preço de agora */
    const dy = cot > 0 && preco > 0 && f.dy > 0 ? f.dy * cot / preco : num(f.dy);
    return desenhar(calcularFii({ ticker: f.ticker, preco, dy, vp, dataDados, ntnb: ntnbAtual() }));
  };
  return api;
});
;
/* === src/analysis/guia-setor-v1685.js === */
/* v1685 — Aba "Setor" da ficha: como ler empresas daquele ramo e o caso do próprio ativo, mais os selos dos Rankings.
 * Conta em guia-setor-motor-v1685.js; dados em dados-publicos/guia-setor-*.json (arquivo do site, sem pedido à Cloudflare). */
;(function (w, d) {
  'use strict';
  if (!d || w.DiarioGuiaSetor) return;
  const M = w.DiarioGuiaSetorMotor; if (!M) return;
  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const RAW = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/';
  const dados = {}, voo = {}, ARQ = { br: 'guia-setor-br.json', eua: 'guia-setor-eua.json', selos: 'guia-setor-selos.json' };
  /** Carrega uma vez por sessão. Falhou: libera nova tentativa depois de 1 min e devolve null. */
  function carregar(k) {
    if (dados[k]) return Promise.resolve(dados[k]);
    if (voo[k]) return voo[k];
    voo[k] = (async () => {
      for (const u of ['./dados-publicos/' + ARQ[k], RAW + ARQ[k]]) { try { const r = await fetch(u, { credentials: 'omit' }); if (r.ok) { const j = await r.json(); if (j && j.versao) return (dados[k] = j); } } catch {} }
      setTimeout(() => { delete voo[k]; }, 60000); dados[k + ':falha'] = true; return null;
    })();
    return voo[k];
  }
  const N = M.fmt.N;
  function rotulo(v, f) { return f === '%' ? N(v, Math.abs(v) < 10 ? 1 : 0) : f === 'x' ? N(v, 1) : f === 'd' ? N(v, 0) : /mi$/.test(f) ? (Math.abs(v) >= 1000 ? N(v / 1000, Math.abs(v) >= 1e4 ? 0 : 1) : N(v / 1000, 2)) : N(v, 2); }
  function svg(g) {
    const W = 560, vals = g.itens.flatMap((i) => i.v).filter((v) => v !== null), neg = vals.some((v) => v < 0), H = neg ? 240 : 220, B = neg ? 46 : 26, T = 26, dois = g.nomes.length > 1;
    let mx = Math.max(0, ...vals, g.linha || 0), mn = Math.min(0, ...vals); if (mx === mn) mx = mn + 1; const f = mx - mn, y = (v) => T + (H - T - B) * (1 - (v - mn) / f), lar = (W - 8) / g.itens.length, bw = Math.min(dois ? 24 : 40, lar * (dois ? 0.4 : 0.66)), ult = g.itens.length - 1;
    const pico = g.destaque === 'max' ? g.itens.reduce((m, it, i) => (it.v[0] !== null && it.v[0] > (g.itens[m].v[0] ?? -Infinity) ? i : m), 0) : -1;
    const passo = g.itens.length > 8 && /mi$|R\$|US\$/.test(g.fmt) && dois ? 2 : 1;
    const bar = g.itens.map((it, i) => it.v.map((v, j) => { if (v === null) return ''; const x = 4 + lar * i + lar / 2 + (dois ? (j - 0.5) * (bw + 2) : 0) - bw / 2, a = y(Math.max(v, 0)), h = Math.max(1.5, Math.abs(y(v) - y(0))); const cls = dois ? (j ? 'gs-b2' : 'gs-b1') : i === pico ? 'gs-bp' : i === ult ? 'gs-b1' : 'gs-b2'; const mostra = !dois || (lar > 74) || i === ult || (j === 0 && passo === 1 && lar > 50); return '<rect class="' + cls + '" x="' + x.toFixed(1) + '" y="' + a.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="2"/>' + (mostra ? '<text class="gs-v" x="' + (x + bw / 2).toFixed(1) + '" y="' + (v < 0 ? a + h + 14 : a - 5).toFixed(1) + '" text-anchor="middle">' + E(rotulo(v, g.fmt)) + '</text>' : ''); }).join('') + '<text class="gs-x" x="' + (4 + lar * i + lar / 2).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle">' + E(it.x) + '</text>').join('');
    const linha = g.linha && g.linha <= mx ? '<line class="gs-l" x1="0" x2="' + W + '" y1="' + y(g.linha).toFixed(1) + '" y2="' + y(g.linha).toFixed(1) + '"/><text class="gs-x" x="2" y="' + (y(g.linha) - 4).toFixed(1) + '">' + E(rotulo(g.linha, g.fmt) + (g.fmt === '%' ? '%' : g.fmt === 'x' ? 'x' : '')) + '</text>' : '';
    const desc = g.legenda + ': ' + g.itens.map((i) => i.x + ' ' + i.v.map((v) => (v === null ? 'sem dado' : rotulo(v, g.fmt))).join(' e ')).join('; ');
    const un = /mi$/.test(g.fmt) ? ' (' + g.fmt.replace('mi', '') + ' bilhões)' : g.fmt === '%' && !/%/.test(g.legenda) ? ' (%)' : '';
    return '<figure class="gs-fig">' + (dois ? '<div class="gs-leg">' + g.nomes.map((n, j) => '<span><i class="' + (j ? 'gs-b2' : 'gs-b1') + '"></i>' + E(n) + '</span>').join('') + '</div>' : '') + '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + E(desc) + '" data-gp-off="1"><line class="gs-z" x1="0" x2="' + W + '" y1="' + y(0).toFixed(1) + '" y2="' + y(0).toFixed(1) + '"/>' + linha + bar + '</svg><figcaption>' + E(g.legenda + un) + (pico >= 0 ? '. Em destaque, o maior ano.' : '') + '</figcaption></figure>';
  }
  const R = { sim: ['Sim', 'gs-sim'], nao: ['Atenção', 'gs-nao'], sem: ['Conferir', 'gs-sem'] };
  function htmlTeoria(id) {
    const g = M.GUIAS[id];
    return '<section class="ap-card gs" data-gs="teoria"><header class="gs-hd"><h3>Como ler: ' + E(g.nome) + '</h3></header><div class="gs-2"><div>' + g.como.map((p) => '<p>' + E(p) + '</p>').join('') + '<p class="gs-for"><span>A conta</span>' + E(g.formula) + '</p><div class="gs-par"><div><span>Olhe</span><b>' + E(g.olhar) + '</b></div><div><span>Engana</span><b>' + E(g.engana) + '</b></div></div></div><dl class="gs-dl">' + g.ratios.map(([t, x]) => '<div><dt>' + E(t) + '</dt><dd>' + E(x) + '</dd></div>').join('') + '</dl></div>' +
      '<p class="gs-av"><b>A armadilha.</b> ' + E(g.armadilha) + '</p><p><b>Onde encontrar.</b> ' + E(g.onde) + '</p><p class="gs-regra">' + E(g.regra) + '</p></section>';
  }
  function htmlCaso(tk, id, c, fonte) {
    return '<section class="ap-card gs" data-gs="caso"><header class="gs-hd"><h3>Na prática: ' + E(tk) + '</h3>' + (c.ano ? '<small class="ap-mut">' + (/-/.test(c.ano) ? 'último informe: ' + E(String(c.ano).split('-').reverse().join('/')) : 'último balanço anual: ' + E(c.ano)) + '</small>' : '') + '</header><div class="gs-2"><div>' + (c.graf ? svg(c.graf) : '<p class="ap-mut">Histórico curto demais para o gráfico.</p>') + '</div><div class="gs-kp">' + c.kpis.map((k) => '<div><b>' + E(k.v) + '</b><span>' + E(k.t) + '</span><small>' + E(k.s) + '</small></div>').join('') + '</div></div>' +
      '<div class="gs-2 gs-tx"><div><h4>O que os números dizem</h4><p>' + E(c.leitura) + '</p></div><div><h4>Onde engana</h4><p>' + E(c.engana) + '</p></div></div>' +
      '<h4>Três perguntas antes de comprar</h4><ol class="gs-q">' + c.perguntas.map((q) => '<li><div><b>' + E(q.p) + '</b><small>' + E(q.x) + '</small></div><span class="' + R[q.r][1] + '">' + R[q.r][0] + '</span></li>').join('') + '</ol>' +
      '<h4>O que acompanhar</h4><ul class="gs-ac">' + c.seguir.map((s) => '<li>' + E(s) + '</li>').join('') + '</ul>' +
      '<p class="ap-mut">' + (c.falta.length ? 'Sem base pública única para: ' + E(c.falta.join(', ')) + '. ' : '') + (c.nota ? E(c.nota) + ' ' : '') + 'Fonte: ' + E(fonte) + '. Conta feita no aparelho, sem IA. Não é recomendação.</p></section>';
  }
  /** Caso do ativo com os dados já carregados: { tk, id, c, fonte, falhou }. A aba Setor e o PDF do duelo usam esta mesma conta. */
  /** v1700: resultado de 12 meses e saldos do último balanço (ficha do Fiscal), para não chamar de atual o que é do ano fechado. */
  function doze(tk, us) { const f = us ? w.DiarioDados?.fichaFiscalUS?.(tk) : w.DiarioDados?.fichaFiscal?.(tk); if (!f?.ate) return null; const mi = (v) => (Number.isFinite(v) ? v / 1e6 : null), eb = Number.isFinite(f.ebit) && Number.isFinite(f.da) ? f.ebit + f.da + (f.imp || 0) : null; return { ate: f.ate, luc: mi(f.lucc ?? f.luc), rec: mi(f.rec), ebitda: mi(eb), dl: Number.isFinite(f.div) && Number.isFinite(f.cx) ? mi(f.div - f.cx) : null }; }
  function montar(o) {
    const us = o.mercado === 'US', fii = o.classe === 'fii', k = us ? 'eua' : 'br', tk = String(o.ticker || '').toUpperCase(), D = fii ? { versao: 1 } : dados[k];
    const emp = fii ? null : us ? D?.tickers?.[tk] : D?.empresas?.[D?.tickers?.[tk]], id = emp?.g || M.setorDe({ ticker: tk, mercado: o.mercado, setor: o.setor, segmento: o.segmento, sic: o.sic, classe: o.classe });
    const moeda = emp?.moeda && emp.moeda !== 'USD' ? emp.moeda : us ? 'US$' : 'R$', mesma = !us || !emp?.moeda || emp.moeda === 'USD';
    let c = null; try { c = M.caso(id, emp, { ...o, tt: fii || (us && !mesma) ? null : doze(tk, us), moeda, cap: mesma && o.cap > 0 ? o.cap / 1e6 : null, banco: { ...(o.banco || {}), ...(emp?.bacen || {}) } }); } catch (e) { console.warn('guia-setor', tk, e); }
    const fonte = fii ? 'informes da CVM e rendimentos da B3' : us ? 'SEC EDGAR (10-K ou 20-F)' : 'CVM (DFP)' + (emp?.bacen ? ', Bacen (IF.data)' : '') + (emp?.susep ? ', SUSEP' : '');
    return { tk, id, c, fonte, falhou: !!(dados[k + ':falha'] && !dados[k]) };
  }
  /** Para o PDF: espera a base (uma vez por sessão) e devolve o mesmo caso da aba. */
  async function casoAtivo(o) { if (o?.classe !== 'fii') await carregar(o?.mercado === 'US' ? 'eua' : 'br'); return montar(o || {}); }
  /** Aba completa. o = { ticker, mercado:'BR'|'US', classe, setor, segmento, preco, cap (reais/dólares), pl, dy, pvp, banco, fii, juro, sic } */
  function html(o, pronto) {
    const k = o.mercado === 'US' ? 'eua' : 'br', D = o.classe === 'fii' ? { versao: 1 } : dados[k];
    if (!D && !dados[k + ':falha']) { void carregar(k).then(() => pronto && pronto()); return '<section class="ap-card gs" aria-busy="true"><p class="ap-mut">Buscando dez anos de balanço…</p></section>'; }
    const { tk, id, c, fonte, falhou } = montar(o);
    return '<div class="gs-tudo">' + (c ? htmlCaso(tk, id, c, fonte) : '<section class="ap-card gs"><p>' + (falhou ? 'Não consegui buscar os balanços agora. A explicação do setor está abaixo.' : 'Ainda não há balanço anual de ' + E(tk) + ' na base. A explicação do setor está abaixo.') + '</p></section>') + htmlTeoria(id) + '</div>';
  }
  /** Selo pequeno ao lado do P/L nos Rankings. Texto completo no título e na aba Setor. */
  function selo(tk, mercado) {
    const s = dados.selos?.[mercado === 'US' ? 'us' : 'br']?.[String(tk || '').toUpperCase()]?.s; if (!s) return '';
    const t = { pico: 'P/L engana: lucro alto', fundo: 'P/L engana: lucro baixo', alav: 'ROE alavancado', divida: 'Dividendo com dívida', ffo: 'Use preço ÷ FFO', caixa: 'Lucro sem caixa' }[s.t]; if (!t) return '';
    return '<button type="button" class="gs-selo" data-gs-selo="' + E(tk) + '" data-gs-mk="' + (mercado === 'US' ? 'US' : 'BR') + '" title="' + E(s.x) + '" aria-label="' + E(t + '. ' + s.x + ' Abrir a aba Setor') + '">' + E(t) + '</button>';
  }
  if (!d.getElementById('gs1685')) {
    const st = d.createElement('style'); st.id = 'gs1685';
    st.textContent = `.gs-tudo{display:grid;gap:14px;min-width:0}.gs{min-width:0}.gs p{line-height:1.55;margin:0 0 10px;max-width:75ch}.gs h4{margin:14px 0 6px;font-size:14px}.gs-tudo .gs-hd{display:flex;padding:0 0 8px;min-height:0;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap;margin-bottom:10px}.gs-tudo .gs-hd h3{margin:0;padding:0}
.gs-2{display:grid;grid-template-columns:minmax(0,1fr);gap:14px}@media(min-width:900px){.gs-2{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:22px}}.gs-tx{margin-top:16px}.gs-tx h4{margin-top:0}
.gs-kp{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;align-content:start}.gs-kp>div,.gs-par>div{background:var(--gf-l2,#22242a);border:1px solid var(--gf-bd,#34363c);border-radius:12px;padding:10px 12px;min-width:0}.gs-kp b{display:block;font:700 19px/1.2 var(--gf-mono,monospace);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}.gs-kp span{display:block;font-size:13px;font-weight:600;margin-top:4px}.gs-kp small{display:block;font-size:12px;color:var(--gf-tx2,#b8b8b4)}
.gs-fig{margin:0}.gs-fig svg{display:block;width:100%;height:auto}.gs-fig figcaption{font-size:12px;color:var(--gf-tx2,#b8b8b4);margin-top:4px}.gs-leg{display:flex;gap:14px;flex-wrap:wrap;font-size:12px}.gs-leg i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px}
.gs-b1{fill:#10b981;background:#10b981}.gs-b2{fill:#8d8f94;background:#8d8f94}.gs-bp{fill:var(--gf-ac,#f3f2ee)}.gs-v,.gs-x{font-size:12px;fill:var(--gf-tx2,#b8b8b4);font-variant-numeric:tabular-nums}.gs-v{fill:var(--gf-tx,#f3f2ee);font-weight:600}.gs-z{stroke:var(--gf-bd,#34363c)}.gs-l{stroke:var(--gf-tx2,#b8b8b4);stroke-dasharray:4 4}@media(max-width:600px){.gs-v,.gs-x{font-size:17px}}
.gs-dl{margin:0;display:grid;gap:10px;align-content:start}.gs-dl dt{font-weight:700}.gs-dl dd{margin:2px 0 0;line-height:1.5;color:var(--gf-tx2,#b8b8b4)}.gs-for{border:1px solid var(--gf-bd,#34363c);border-radius:12px;padding:10px 12px}.gs-for span,.gs-par span{display:block;font-size:12px;color:var(--gf-tx2,#b8b8b4)}.gs-par{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.gs-av{background:var(--gf-l2,#22242a);border-radius:12px;padding:10px 12px;margin-top:14px!important;max-width:none!important}.gs-regra{font-weight:700;font-size:16px;margin-bottom:0!important}
.gs-q{list-style:none;margin:0;padding:0;counter-reset:q}.gs-q li{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--gf-bd,#34363c)}.gs-q li:last-child{border:0}.gs-q b,.gs-q small{display:block}.gs-q small{color:var(--gf-tx2,#b8b8b4);margin-top:2px;font-size:12.5px}.gs-q span{flex:none;font-size:12px;font-weight:700;border-radius:999px;padding:4px 10px;border:1px solid currentColor}.gs-sim{color:#34d399}.gs-nao{color:var(--gf-tx,#f3f2ee)}.gs-sem{color:var(--gf-tx2,#b8b8b4)}html[data-v427-tema=claro] .gs-sim{color:#047857}
.gs p.ap-mut{max-width:none}.gs-ac{margin:0 0 10px;padding-left:18px;line-height:1.6}
#ap-root button.gs-selo{position:relative!important;display:inline-flex!important;align-items:center;width:auto!important;min-width:0!important;min-height:0!important;height:auto!important;margin:5px 0 0!important;justify-self:start;align-self:flex-start;padding:3px 9px!important;border:1px solid var(--gf-bd,#34363c)!important;border-radius:999px!important;background:var(--gf-l2,#22242a)!important;color:var(--gf-tx,#f3f2ee)!important;font-size:12px!important;font-weight:600!important;line-height:1.4!important;white-space:nowrap;box-shadow:none!important;cursor:pointer}#ap-root button.gs-selo::before{content:"!";flex:none;width:14px;height:14px;margin-right:6px;border-radius:50%;background:var(--gf-ac,#f3f2ee);color:var(--gf-ac-ink,#17181b)!important;-webkit-text-fill-color:var(--gf-ac-ink,#17181b);text-align:center;font-weight:800;line-height:14px;font-size:10px}#ap-root button.gs-selo::after{content:"";position:absolute;inset:-9px -4px}`;
    d.head.append(st);
  }
  w.DiarioGuiaSetor = Object.freeze({ html, selo, carregar, htmlTeoria, svg, montar, casoAtivo, pronto: (k) => !!dados[k], dados });
})(window, document);
;
