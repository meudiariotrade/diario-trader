/* v1441 — Radar de eventos e catalisadores (etapa 4 da inteligência de carteira).
 * Junta, num contrato único, o que o app JÁ guarda no aparelho e liga cada evento aos ativos da carteira
 * e às empresas com tese registrada:
 *  - agenda econômica (DiarioAgendaAtivos: decisões de juros e indicadores, ligados por tema);
 *  - balanço trimestral previsto (consenso público já baixado pela Carteira/Research);
 *  - fatos relevantes e comunicados da CVM (bloco do Início, cache "cvm1308:dados");
 *  - linha do tempo de notícias (/v2/eventos, já carregada pela Inteligência).
 * Classifica cada um (resultado, proventos, fato relevante, guidance, fusões e aquisições, regulação, juros,
 * indicador) e ordena por impacto potencial, confiabilidade da fonte, peso na carteira e proximidade.
 * Sem rede, sem timers, sem Supabase: só lê e organiza. Não recomenda compra nem venda. */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioRadarEventos = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 'v1441';
  const LS_CVM = 'cvm1308:dados';
  const DIA = 864e5, HORIZONTE = 14, PASSADO_NOTICIA = 3, PASSADO_CVM = 7, MAX_INICIO = 6, MAX_LISTA = 20;

  const TIPOS = Object.freeze({
    resultado: 'Resultado trimestral', provento: 'Dividendos e JCP', fato: 'Fato relevante', comunicado: 'Comunicado ao mercado',
    guidance: 'Guidance', fusao: 'Fusões e aquisições', regulacao: 'Regulação', juros: 'Decisão de juros', indicador: 'Indicador macro', noticia: 'Notícia',
  });
  /* Impacto potencial de cada tipo (3 alto, 2 médio, 1 baixo); a agenda ajusta pela importância do evento. */
  const IMPACTO = Object.freeze({ resultado: 3, fato: 3, guidance: 3, fusao: 3, juros: 3, provento: 2, regulacao: 2, indicador: 2, comunicado: 1, noticia: 1 });
  /* Confiabilidade da fonte (3 oficial, 2 agenda/previsão/2+ veículos, 1 um veículo ou ligação hipotética). */
  const CONF = Object.freeze({
    oficial: { n: 3, nome: 'Oficial' }, agenda: { n: 2, nome: 'Agenda pública' }, previsao: { n: 2, nome: 'Previsão (pode mudar)' },
    imprensa2: { n: 2, nome: 'Imprensa, 2 ou mais fontes' }, imprensa: { n: 1, nome: 'Imprensa, 1 fonte' }, hipotese: { n: 1, nome: 'Ligação por tema (hipótese)' },
  });
  const NIVEL = Object.freeze({ alta: 'Alta prioridade', media: 'Média', baixa: 'Baixa' });
  const LIMITES = Object.freeze([
    'Data-com de dividendos e JCP futuros não tem fonte aberta confiável: só entram proventos anunciados à CVM ou na imprensa.',
    'Ligações da agenda são por tema (juros, inflação, petróleo, China), não estatística de reação.',
  ]);

  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (tk) => String(tk || '').trim().toUpperCase().replace(/\.SA$/, '').replace(/[^A-Z0-9.\-]/g, '').slice(0, 12);
  const raiz = (tk) => norm(tk).match(/^([A-Z][A-Z0-9]{3})\d{1,2}$/)?.[1] || null;
  const ts = (v) => { const n = typeof v === 'number' ? v : Date.parse(v || ''); return Number.isFinite(n) ? n : NaN; };
  const httpsOk = (u) => (typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/.test(u) ? u : null);
  const r1 = (x) => Math.round(x * 10) / 10;

  /* ---------- classificação ---------- */
  const RX = [
    ['fusao', /fus[aã]o|aquisi[cç][aã]o|incorpora[cç][aã]o|\bmerger|acquisi|takeover|\bOPA\b|aliena[cç][aã]o de|combina[cç][aã]o de neg|compra d[ao] (?:empresa|companhia|controle|participa)|venda d[ae] (?:participa|ativos?|controle|subsidi)/i],
    ['guidance', /guidance|proje[cç][oõ]es|\boutlook\b|estimativas? (?:de|para) (?:produ|capex|vendas|receita|lucro)|revis[aã]o (?:das|de) (?:metas|proje)/i],
    ['provento', /dividend|\bJCP\b|juros sobre (?:o )?capital|provento|bonifica[cç]|recompra de a[cç][oõ]es|buyback/i],
    ['regulacao', /regula[cç]|regulat|\bANEEL\b|\bANP\b|\bANATEL\b|\bANS\b|\bANVISA\b|\bCADE\b|\bSEC charges|tarif[aá]|concess[aã]o|marco legal|tributa[cç]|imposto|reforma tribut/i],
    ['resultado', /resultado|balan[cç]o|earnings|\bITR\b|\bDFP\b|trimestr|\b[1-4]T\d{2}\b|quarterly|\bQ[1-4]\b/i],
  ];
  const JUROS = /copom|selic|\bFOMC\b|\bFed\b|fed funds|interest rate|juros|\bBCE\b|\bECB\b|Powell|ata do/i;
  function classificar(texto) {
    const t = String(texto || '');
    for (const [tipo, re] of RX) if (re.test(t)) return tipo;
    return null;
  }

  /* ---------- quem é acompanhado ---------- */
  /* {tk: {tk, peso, carteira, tese, empresa}} a partir do motor de risco e do Monitor de Teses. */
  function acompanhados() {
    const m = {};
    try {
      const R = w.DiarioRiscoCarteira;
      const pos = R?.posAtual?.() || [];
      const ex = pos.length && R?.exposicao ? R.exposicao(pos) : null;
      (ex?.porAtivo || []).forEach((p) => { const t = norm(p.tk); if (t) m[t] = { tk: t, peso: Number(p.peso) || 0, carteira: true, tese: false }; });
    } catch { /* segue sem carteira */ }
    try {
      (w.DiarioTeses?.ativas?.() || []).forEach((x) => {
        const t = norm(x.tk); if (!t) return;
        m[t] = { ...(m[t] || { tk: t, peso: 0, carteira: false }), tese: true, empresa: x.empresa || m[t]?.empresa || '' };
      });
    } catch { /* segue sem teses */ }
    return m;
  }

  /* ---------- fontes (só leitura do aparelho) ---------- */
  function deAgenda(ativos, agora, horizonte) {
    const A = w.DiarioAgendaAtivos;
    if (!A?.eventos || !A?.regra || !A?.grupos) return { itens: [], estado: 'indisponível' };
    const lista = A.eventos(agora) || [];
    const ini = agora - 12 * 3600e3, fim = agora + horizonte * DIA, out = [], grupo = new Map();
    const tks = Object.keys(ativos);
    for (const e of lista) {
      const at = ts(e.em);
      if (!(at >= ini && at <= fim)) continue;
      const r = A.regra(e);
      if (!r) continue;
      const af = tks.filter((tk) => (A.grupos(tk) || []).some((g) => r.g.includes(g)));
      if (!af.length) continue;
      const juros = JUROS.test(String(e.t || ''));
      const imp = juros ? (e.imp >= 1 ? 3 : 2) : (e.imp >= 1 ? 2 : 1);
      /* Vários números no mesmo minuto e país viram um item só. */
      const k = at + '|' + e.p;
      const ja = grupo.get(k);
      if (ja) { if (ja.partes.length < 3) ja.partes.push(String(e.t)); ja.impacto = Math.max(ja.impacto, imp); if (juros) ja.tipo = 'juros'; continue; }
      const it = {
        id: 'ag:' + k, origem: 'agenda', tipo: juros ? 'juros' : 'indicador', partes: [String(e.t)], quando: new Date(at).toISOString(),
        ativos: af.map((tk) => ({ tk, ligacao: 'tema' })), impacto: imp, conf: 'agenda',
        fonte: 'Agenda econômica pública', nota: 'Tema: ' + r.tema + '.', pais: e.p,
      };
      grupo.set(k, it); out.push(it);
    }
    out.forEach((it) => { it.titulo = (PAIS[it.pais] ? PAIS[it.pais] + ': ' : '') + it.partes.join(' · '); delete it.partes; delete it.pais; });
    return { itens: out, estado: lista.length ? 'ok' : 'sem dados' };
  }
  const PAIS = { BR: 'Brasil', US: 'EUA', CN: 'China', EU: 'Zona do Euro' };

  function deBalancos(ativos, agora, horizonte) {
    const A = w.DiarioAgendaAtivos;
    if (!A?.proxBalanco) return { itens: [], estado: 'indisponível' };
    const out = [];
    for (const tk of Object.keys(ativos)) {
      if (!/^[A-Z]{4}\d{1,2}$|^[A-Z]{1,5}$/.test(tk)) continue;
      const b = A.proxBalanco(tk);
      if (!b || !(b.dias >= 0) || b.dias > horizonte) continue;
      out.push({
        id: 'bal:' + tk + ':' + b.data, origem: 'balanco', tipo: 'resultado', titulo: 'Divulgação do resultado de ' + tk,
        quando: b.data + 'T12:00:00-03:00', soData: true, ativos: [{ tk, ligacao: 'direta' }], impacto: 3, conf: 'previsao',
        fonte: 'Consenso público de analistas', nota: 'Data prevista pelo consenso; a empresa pode confirmar outra.',
      });
    }
    return { itens: out, estado: w.DiarioConsensoBtc ? 'ok' : 'sem dados' };
  }

  function lerCvm() { try { return JSON.parse(w.localStorage?.getItem(LS_CVM) || 'null'); } catch { return null; } }
  function deCvm(ativos, agora, dados) {
    const st = dados === undefined ? lerCvm() : dados;
    const itensCvm = Array.isArray(st?.j?.itens) ? st.j.itens : null;
    if (!itensCvm) return { itens: [], estado: st?.erro ? 'indisponível' : 'sem dados', em: st?.em || null };
    const porRaiz = {};
    Object.keys(ativos).forEach((tk) => { const r = raiz(tk); if (r) (porRaiz[r] = porRaiz[r] || []).push(tk); });
    const out = [];
    for (const x of itensCvm) {
      const tks = porRaiz[String(x.raiz || '').toUpperCase()];
      const at = ts(x.entrega);
      if (!tks || !Number.isFinite(at) || at < agora - PASSADO_CVM * DIA || at > agora + 3600e3) continue;
      const fato = /fato/i.test(String(x.categoria || ''));
      const tipo = classificar(x.assunto) || (fato ? 'fato' : 'comunicado');
      out.push({
        id: 'cvm:' + (x.link || x.raiz + at), origem: 'cvm', tipo, titulo: String(x.assunto || (fato ? 'Fato relevante' : 'Comunicado')).slice(0, 200),
        quando: new Date(at).toISOString(), ativos: tks.map((tk) => ({ tk, ligacao: 'direta' })),
        impacto: Math.max(IMPACTO[tipo] || 1, fato ? 3 : 1), conf: 'oficial', fonte: 'CVM · ' + (fato ? 'Fato relevante' : 'Comunicado ao mercado'),
        link: httpsOk(x.link),
      });
    }
    return { itens: out, estado: 'ok', em: st?.j?.consultadoEm || (st?.em ? new Date(st.em).toISOString() : null) };
  }

  function deNoticias(ativos, agora, eventos) {
    let lista = eventos;
    if (lista === undefined) { try { lista = w.DiarioInteligenciaEtapa1?.todosEventos?.(); } catch { lista = null; } }
    if (!Array.isArray(lista)) return { itens: [], estado: 'sem dados' };
    const out = [];
    for (const e of lista) {
      const at = ts(e?.ultimaAtualizacao);
      if (!e?.titulo || !Number.isFinite(at) || at < agora - PASSADO_NOTICIA * DIA || at > agora + 3600e3) continue;
      const dir = new Set((e.relacoes?.diretos || []).map(norm)), hip = new Set((e.relacoes?.hipoteses || []).map(norm));
      const af = [];
      for (const tk of Object.keys(ativos)) {
        if (dir.has(tk)) af.push({ tk, ligacao: 'direta' });
        else if (hip.has(tk) && e.prioridade === 'alta') af.push({ tk, ligacao: 'hipotese' });
      }
      if (!af.length) continue;
      const direta = af.some((a) => a.ligacao === 'direta');
      let tipo = classificar(e.titulo);
      if (!tipo && e.tema === 'politica_economica' && JUROS.test(e.titulo)) tipo = 'juros';
      tipo = tipo || 'noticia';
      const nf = Number(e.quantidadeFontes) || (Array.isArray(e.fontes) ? e.fontes.length : 1);
      const fontes = (Array.isArray(e.fontes) ? e.fontes : []).filter((f) => f?.nome);
      const ult = fontes[fontes.length - 1];
      const base = IMPACTO[tipo] || 1;
      out.push({
        id: 'nt:' + (e.id || at), origem: 'noticia', tipo, titulo: String(e.titulo).slice(0, 200), quando: new Date(at).toISOString(),
        ativos: af, impacto: direta ? Math.max(base, e.prioridade === 'alta' ? 2 : 1) : Math.min(base, 2),
        conf: direta ? (nf >= 2 ? 'imprensa2' : 'imprensa') : 'hipotese',
        fonte: fontes.length ? [...new Set(fontes.map((f) => String(f.nome).slice(0, 40)))].slice(-3).join(', ') : 'Imprensa',
        link: httpsOk(ult?.url),
        nota: direta ? null : 'Canal de impacto é hipótese, não causalidade demonstrada.',
      });
    }
    return { itens: out, estado: 'ok' };
  }

  /* ---------- prioridade ---------- */
  function pontuar(it, ativos, agora) {
    const c = CONF[it.conf]?.n || 1;
    const pesos = it.ativos.map((a) => ativos[a.tk]?.peso || 0);
    const tese = it.ativos.some((a) => ativos[a.tk]?.tese && a.ligacao !== 'tema');
    const at = ts(it.quando), dt = (at - agora) / DIA;
    let tempo = 0;
    if (dt >= 0) tempo = dt <= 2 ? 4 : dt <= 7 ? 2 : 0;
    else tempo = dt >= -1 ? 3 : dt >= -3 ? 1 : 0;
    const relev = Math.min(6, Math.max(0, ...pesos) / 5) + (tese ? 4 : 0);
    const score = r1(it.impacto * 10 + c * 5 + relev + tempo);
    const nivel = it.impacto >= 3 && c >= 2 ? 'alta' : it.impacto >= 2 ? 'media' : 'baixa';
    return { score, nivel };
  }

  /* Junta tudo. Parâmetros de teste: dados {ativos, cvm, noticias} substituem a leitura do aparelho. */
  function coletar({ agora = Date.now(), horizonte = HORIZONTE, ativos = null, cvm, noticias } = {}) {
    const at = ativos || acompanhados();
    if (!Object.keys(at).length) return { em: new Date(agora).toISOString(), itens: [], fontes: [], limites: LIMITES, vazio: true };
    const ag = deAgenda(at, agora, horizonte), bl = deBalancos(at, agora, horizonte), cv = deCvm(at, agora, cvm), nt = deNoticias(at, agora, noticias);
    const vistos = new Set(), itens = [];
    for (const it of [...cv.itens, ...bl.itens, ...ag.itens, ...nt.itens]) {
      const k = it.tipo + '|' + it.ativos.map((a) => a.tk).sort().join(',') + '|' + String(it.quando).slice(0, 10) + '|' + (it.origem === 'noticia' ? it.titulo.slice(0, 40) : it.origem);
      if (vistos.has(k) || vistos.has(it.id)) continue;
      vistos.add(k); vistos.add(it.id);
      const p = pontuar(it, at, agora);
      itens.push({
        ...it, tipoNome: TIPOS[it.tipo] || it.tipo, confNome: CONF[it.conf]?.nome || '', futuro: ts(it.quando) >= agora,
        ativos: it.ativos.map((a) => ({ ...a, peso: at[a.tk]?.peso || 0, tese: !!at[a.tk]?.tese, carteira: !!at[a.tk]?.carteira })),
        score: p.score, nivel: p.nivel,
      });
    }
    itens.sort((a, b) => b.score - a.score || ts(a.quando) - ts(b.quando));
    return {
      em: new Date(agora).toISOString(), itens, limites: LIMITES, acompanhados: Object.keys(at).length,
      fontes: [
        { nome: 'CVM (fatos relevantes e comunicados)', estado: cv.estado, em: cv.em || null },
        { nome: 'Consenso público (balanço previsto)', estado: bl.estado },
        { nome: 'Agenda econômica pública', estado: ag.estado },
        { nome: 'Linha do tempo de notícias', estado: nt.estado },
      ],
    };
  }
  function doAtivo(tk, o = {}) {
    const t = norm(tk);
    return coletar(o).itens.filter((it) => it.ativos.some((a) => a.tk === t));
  }
  /* Resumo para outras camadas (painel executivo da etapa 6, Conselho): só os itens, sem HTML. */
  function resumo(o = {}) {
    const r = coletar(o);
    return { em: r.em, alta: r.itens.filter((i) => i.nivel === 'alta').length, total: r.itens.length, proximos: r.itens.slice(0, 5).map((i) => ({ tipo: i.tipoNome, titulo: i.titulo, quando: i.quando, ativos: i.ativos.map((a) => a.tk), nivel: i.nivel, conf: i.confNome })) };
  }

  /* ---------- tela ---------- */
  const fmtQuando = (it) => {
    const d = new Date(it.quando);
    if (!Number.isFinite(+d)) return '';
    const o = it.soData ? { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' } : { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' };
    return d.toLocaleString('pt-BR', o).replace(',', '');
  };
  function linha(it) {
    const tks = it.ativos.slice(0, 4).map((a) => `<button type="button" class="rd-tk${a.tese ? ' rd-tese' : ''}" data-fa-abrir="${E(a.tk)}" aria-label="Abrir a ficha de ${E(a.tk)}">${E(a.tk)}${a.peso ? ` <small>${String(r1(a.peso)).replace('.', ',')}%</small>` : ''}${a.ligacao === 'tema' || a.ligacao === 'hipotese' ? ' <small>tema</small>' : ''}</button>`).join('') + (it.ativos.length > 4 ? `<span class="rd-mais">+${it.ativos.length - 4}</span>` : '');
    const tit = it.link ? `<a href="${E(it.link)}" target="_blank" rel="noopener noreferrer">${E(it.titulo)}<span class="sr-only"> (abre a fonte)</span></a>` : E(it.titulo);
    return `<li class="rd-it rd-${it.nivel}"><div class="rd-meta"><span class="rd-niv">${E(NIVEL[it.nivel])}</span><span class="rd-tipo">${E(it.tipoNome)}</span><time datetime="${E(it.quando)}">${E(fmtQuando(it))}${it.futuro ? '' : ' · saiu'}</time></div>` +
      `<div class="rd-tit">${tit}</div><div class="rd-tks">${tks}</div><small class="rd-fonte">Fonte: ${E(it.fonte)} · confiabilidade: ${E(it.confNome)}${it.nota ? ' · ' + E(it.nota) : ''}</small></li>`;
  }
  function corpo(r) {
    if (!r.itens.length) return `<p class="pc-mut">Nenhum evento ligado ${r.acompanhados === 1 ? 'ao ativo acompanhado' : `aos ${r.acompanhados} ativos acompanhados`} nos próximos ${HORIZONTE} dias nem nos últimos dias.</p>` + rodape(r);
    const top = r.itens.slice(0, MAX_INICIO), resto = r.itens.slice(MAX_INICIO, MAX_LISTA);
    const alta = r.itens.filter((i) => i.nivel === 'alta').length;
    return `<p class="pc-mut">${r.itens.length} evento${r.itens.length === 1 ? '' : 's'} ligado${r.itens.length === 1 ? '' : 's'} ${r.acompanhados === 1 ? 'ao ativo acompanhado' : `aos ${r.acompanhados} ativos acompanhados`}${alta ? `, ${alta} de alta prioridade` : ''}. Ordem: impacto, confiabilidade da fonte, peso na carteira e proximidade.</p>` +
      `<ul class="rd-l">${top.map(linha).join('')}</ul>` +
      (resto.length ? `<details class="rd-more"><summary>Ver mais ${resto.length}</summary><ul class="rd-l">${resto.map(linha).join('')}</ul></details>` : '') + rodape(r);
  }
  function rodape(r) {
    const f = r.fontes.map((x) => `${x.nome}: ${x.estado}${x.em ? ' (lida em ' + new Date(x.em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).replace(',', '') + ')' : ''}`).join(' · ');
    return `<p class="pc-mut rd-f">Fontes: ${E(f)}. ${E(r.limites.join(' '))} Não é recomendação de compra ou venda.</p>`;
  }
  function htmlInicio(o = {}) {
    const r = coletar();
    if (r.vazio) return '';
    css();
    /* v1452: precedente próprio do Radar — os ativos com evento, na ordem de prioridade do radar.
     * Quem já aparece no bloco da Carteira (o.excluir) não se repete aqui. */
    const fora = new Set((o.excluir || []).map((t) => String(t || '').toUpperCase()));
    const tks = []; for (const it of r.itens) for (const x of it.ativos || []) { const tk = String(x.tk || '').toUpperCase(); if (tk && !fora.has(tk) && !tks.includes(tk)) tks.push(tk); }
    const prec = tks.length ? (w.DiarioCentralUI?.htmlPrecedentes?.(tks.slice(0, 8), { modulo: 'radar', titulo: 'Já aconteceu antes? (ativos do radar)', vazio: 'Nenhum ativo com evento no radar foi investigado na Máquina do Tempo ainda.' }) || '') : '';
    return `<h3 class="pc-h3">Radar de eventos</h3><div id="rd1441" class="rd1441">${corpo(r)}</div>${prec}`;
  }
  /* Bloco curto para o cartão da tese no Monitor de Teses. */
  function htmlAtivo(tk) {
    const L = doAtivo(tk).slice(0, 3);
    if (!L.length) return '';
    css();
    return `<div class="rd-ativo"><b>Eventos de ${E(norm(tk))}</b><ul class="rd-l">${L.map(linha).join('')}</ul></div>`;
  }
  function pintar() {
    const el = w.document?.getElementById?.('rd1441');
    if (!el) return;
    const r = coletar();
    w.DiarioScrollAbas?.capture?.(el); el.innerHTML = corpo(r); w.DiarioScrollAbas?.restore?.(el);
  }
  let cssOk = false;
  function css() {
    const d = w.document;
    if (cssOk || !d?.createElement || !d.head) return;
    cssOk = true;
    const s = d.createElement('style');
    s.textContent = `
.rd1441,.rd-ativo{font-variant-numeric:tabular-nums}.rd-l{list-style:none;margin:6px 0;padding:0}
.rd-it{border:1px solid #1E232E;border-left:3px solid #64748B;border-radius:8px;padding:8px 10px;margin:6px 0;background:#11141C}
.rd-it.rd-alta{border-left-color:#EF4444}.rd-it.rd-media{border-left-color:#F59E0B}
.rd-meta{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;font-size:12px;color:#94A3B8}
.rd-niv{font-weight:600;color:#CBD5E1}.rd-alta .rd-niv{color:#FCA5A5}.rd-media .rd-niv{color:#FDE68A}.rd-tipo{color:#93C5FD}
.rd-tit{font-size:13px;margin:4px 0;color:#E2E8F0;overflow-wrap:anywhere}.rd-tit a{color:inherit}
.rd-tks{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0}.rd-tk{min-height:40px;min-width:40px;padding:4px 10px;border-radius:8px;border:1px solid #1E232E;background:#0F1420;color:#F8FAFC;font-size:12px;cursor:pointer}
.rd-tk.rd-tese{border-color:#C9A66B}.rd-tk small{color:#94A3B8}.rd-mais{align-self:center;color:#94A3B8;font-size:12px}
.rd-fonte{display:block;color:#64748B;font-size:11px}.rd-more summary{cursor:pointer;min-height:40px;line-height:40px;color:#93C5FD;font-size:13px}
.rd-ativo{margin-top:8px;border-top:1px solid #1E232E;padding-top:6px;font-size:13px}`;
    d.head.appendChild(s);
  }
  /* Repinta quando a CVM ou as teses terminam de carregar (eventos já disparados por esses módulos). */
  if (w.document?.addEventListener) {
    w.document.addEventListener('diario:cvm', pintar);
    w.document.addEventListener('diario:teses', pintar);
  }

  return Object.freeze({ VERSAO, TIPOS, CONF, NIVEL, LIMITES, classificar, acompanhados, coletar, doAtivo, resumo, pontuar, htmlInicio, htmlAtivo });
});
