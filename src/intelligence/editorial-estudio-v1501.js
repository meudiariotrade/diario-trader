/*
 * v1501 · Contexto editorial do Estúdio (Bom Dia, Fechamento) e da Revista da Semana do app.
 * Mesmo contexto da Rádio (v1493, DiarioContextoEditorial): não calcula nada novo, só junta o que o app já tem.
 *   - Memória entre edições: o que o Bom Dia, o Fechamento e a Revista anteriores registraram neste aparelho
 *     (localStorage por usuário, nada no Supabase) e as edições da Rádio do mesmo dia.
 *   - Hipóteses do dia com o estado que o próprio app conferiu (placar da Rádio, DiarioRadioHipoteses):
 *     em aberto, confirmada, parcialmente confirmada, invalidada. O Fechamento revê as do Bom Dia do mesmo dia.
 *   - Quem somou e quem tirou pontos do Ibovespa (DiarioIndicesB3.contribuicaoIbov), separado do %.
 *   - Estudos de Copom, Fed e Payroll da camada DiarioEstudos, só com amostra e confiança média ou alta.
 *   - Sentimento do Pulso (/v1/sentimento, mesmo cache de 30 min da Rádio).
 *   - Sazonalidade (DiarioSazonalidade, meses fechados) só na hora certa: 3 primeiros pregões do mês no Bom Dia
 *     e sempre na Revista do fim de semana (do dia 24 em diante, o mês seguinte).
 * Regras (§9): código calcula, IA interpreta; amostra e período sempre; sem dado, a seção some com um aviso curto.
 * Nada é enviado ao Telegram por este módulo.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioEditorialEstudio = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1501;
  const LS = 'estudio-editorial-v1501:';
  const RADIO_HIST = 'dt-radio-hist-v1406:'; // mesma chave por usuário da Rádio (etapa1 radioHistKey)
  const MAX_ED = 30;
  const AMOSTRA_SAZ = 10;          // anos mínimos para citar sazonalidade (igual ao Worker v1493)
  const LIMITE_MANHA = 12 * 60;    // o Bom Dia só vira registro da manhã quando gerado antes do meio-dia
  const TIMEOUT = 7000;
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const SAZ_ATIVOS = Object.freeze([
    { tk: 'IBOV', nome: 'Ibovespa', mercado: 'Brasil' },
    { tk: 'USDBRL', nome: 'Dólar', mercado: 'Brasil' },
    { tk: 'SPX', nome: 'S&P 500', mercado: 'EUA' },
  ]);
  const NATUREZA = { fato: 'fato', calculo: 'cálculo do app', hipotese: 'hipóteses', evidencia_historica: 'estatística histórica', interpretacao: 'leitura de sentimento' };
  const EVENTO = [['copom', 'Copom', /copom|selic/i], ['fed', 'Fed', /fomc|\bfed\b|interest rate decision|decis[aã]o de juros.*eua/i], ['payroll', 'Payroll', /payroll|non[- ]?farm/i]];

  const fin = (x) => typeof x === 'number' && Number.isFinite(x);
  const txt = (s, n = 160) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);
  const diaSP = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  const horaSP = (t) => new Date(t).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const minSP = (t) => { const [h, m] = horaSP(t).split(':').map(Number); return h * 60 + m; };
  const dataBR = (d) => (/^\d{4}-\d{2}-\d{2}/.test(d || '') ? d.slice(8, 10) + '/' + d.slice(5, 7) : '');
  const nBr = (x, c = 1) => Math.abs(x).toFixed(c).replace('.', ',');
  const sinal = (x, c = 1, u = '%') => (fin(x) ? (x > 0 ? '+' : x < 0 ? '−' : '') + nBr(x, c) + u : '—');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const CE = () => w.DiarioContextoEditorial || null;
  const H = () => w.DiarioRadioHipoteses || null;
  function comPrazo(p, ms = TIMEOUT) {
    let id = null;
    const limite = new Promise((ok) => { id = setTimeout(() => ok(null), ms); });
    return Promise.race([Promise.resolve(p), limite]).finally(() => clearTimeout(id));
  }

  function dono() { try { return (typeof w.syncOwner === 'function' && w.syncOwner()) || w.SESS?.uid || 'local'; } catch { return 'local'; } }
  function lsLer(k) { try { const v = JSON.parse(w.localStorage?.getItem(k) || 'null'); return v; } catch { return null; } }
  function lsGravar(k, v) { try { w.localStorage?.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }

  /* ---------- Memória das edições do Estúdio ---------- */
  const edicoes = (u) => { const L = lsLer(LS + (u || dono())); return Array.isArray(L) ? L : []; };
  /** Guarda (ou atualiza) a edição do dia. Bom Dia só antes do meio-dia; hipóteses acumulam; hora é a da primeira geração. */
  function registrar(m, meta = {}) {
    if (!m || !m.tipo || !m.dia) return false;
    const agora = meta.agora || Date.now();
    if (m.tipo === 'bomdia' && minSP(agora) >= LIMITE_MANHA) return false;
    const u = meta.dono || dono(), L = edicoes(u);
    const i = L.findIndex((x) => x && x.tipo === m.tipo && x.dia === m.dia);
    const velho = i >= 0 ? L[i] : null;
    const rec = {
      tipo: m.tipo, dia: m.dia, hora: velho?.hora || horaSP(agora), atualizadoEm: velho?.atualizadoEm || agora,
      manchete: txt(meta.manchete || velho?.manchete || '', 140),
      hipIds: [...new Set([...(velho?.hipIds || []), ...(m.hipIds || [])])].slice(0, 20),
      sentB3: fin(m.sentB3) ? m.sentB3 : velho?.sentB3 ?? null,
      ibov: m.ibov || velho?.ibov || null,
      janela: m.janela || velho?.janela || null,
    };
    const igual = velho && JSON.stringify({ ...velho, atualizadoEm: 0 }) === JSON.stringify({ ...rec, atualizadoEm: 0 });
    if (igual) return false;
    rec.atualizadoEm = agora;
    if (i >= 0) L.splice(i, 1);
    L.push(rec);
    L.sort((a, b) => (a.dia === b.dia ? String(a.tipo).localeCompare(b.tipo) : a.dia < b.dia ? -1 : 1));
    return lsGravar(LS + u, L.slice(-MAX_ED));
  }
  function radioHistorico(u) { const L = lsLer(RADIO_HIST + (u || dono())); return Array.isArray(L) ? L : []; }

  /* ---------- Janelas ---------- */
  /** Pregão de número n do mês (dias úteis de segunda a sexta, como o Worker v1493). */
  function pregaoDoMes(dia) {
    const d = new Date(dia + 'T12:00:00Z');
    let n = 0;
    for (let x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1, 12)); x <= d; x.setUTCDate(x.getUTCDate() + 1)) { const s = x.getUTCDay(); if (s && s !== 6) n++; }
    const s = d.getUTCDay();
    return s && s !== 6 ? n : 0;
  }
  function horaDaSazonalidade(tipo, dia) {
    if (tipo === 'revista') return true;
    if (tipo !== 'bomdia') return false;
    const n = pregaoDoMes(dia);
    return n >= 1 && n <= 3;
  }
  const somaDias = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const mesAlvo = (tipo, dia) => (tipo === 'revista' && +dia.slice(8, 10) >= 24 ? (+dia.slice(5, 7) % 12) + 1 : +dia.slice(5, 7));

  /* ---------- Coleta assíncrona (só o que precisa de rede ou IndexedDB) ---------- */
  /** Resumo do contexto do DiarioSazonalidadeMotor. Menos de 10 anos: null (omite em vez de estimar). */
  function resumirSazonalidade(c, a) {
    const m = c?.mes;
    if (!m || !(m.n >= AMOSTRA_SAZ) || !fin(m.mediana) || !fin(m.media)) return null;
    const pb = c.unidade === 'pb', k = pb ? 1 : 100;
    return {
      tk: a.tk, nome: a.nome, mercado: a.mercado, mes: m.numero, n: m.n, altas: fin(m.pctAlta) ? Math.round((m.pctAlta / 100) * m.n) : null,
      mediana: m.mediana * k, media: m.media * k, unidade: pb ? 'pb' : '%',
      de: String(c.janela?.de || '').slice(0, 4), ate: String(c.janela?.ate || '').slice(0, 4),
      fonte: txt(c.fonte || 'Yahoo Finance', 60), natureza: 'evidencia_historica',
    };
  }
  /**
   * Junta contribuição do Ibov, sentimento e (na hora certa) sazonalidade. Falha de uma parte não derruba as outras.
   * o: {tipo:'diario'|'revista', agora, dia}
   */
  async function coletar(o = {}) {
    const agora = o.agora || Date.now(), dia = o.dia || diaSP(agora), tipo = o.tipo === 'revista' ? 'revista' : 'bomdia';
    const out = { versao: VERSAO, em: new Date(agora).toISOString(), dia };
    const ce = CE();
    const tarefas = [];
    if (w.DiarioIndicesB3?.contribuicaoIbov && ce) tarefas.push((async () => {
      const r = await comPrazo(w.DiarioIndicesB3.contribuicaoIbov(typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(TIMEOUT) : undefined).catch(() => null));
      const c = r && r.calc ? ce.contribuicao(r.calc, r) : null;
      if (c && fin(r.at)) out.ibov = { ...c, sessao: diaSP(r.at), ate: horaSP(r.at) };
    })().catch(() => {}));
    if (ce?.sentimento) tarefas.push(comPrazo(ce.sentimento(agora)).then((s) => { if (s) out.sentimento = s; }).catch(() => {}));
    if (w.DiarioSazonalidade?.contexto && horaDaSazonalidade(tipo, dia)) {
      const mes = mesAlvo(tipo, dia);
      out.sazonalidade = [];
      for (const a of SAZ_ATIVOS) tarefas.push(comPrazo(w.DiarioSazonalidade.contexto(a.tk, { mes })).then((c) => { const z = resumirSazonalidade(c, a); if (z && z.mes === mes) out.sazonalidade.push(z); }).catch(() => {}));
    }
    await Promise.all(tarefas);
    if (out.sazonalidade) out.sazonalidade.sort((a, b) => SAZ_ATIVOS.findIndex((x) => x.tk === a.tk) - SAZ_ATIVOS.findIndex((x) => x.tk === b.tk));
    return out;
  }

  /* ---------- Montagem (síncrona, determinística) ---------- */
  const STATUS_TXT = (st) => (H()?.STATUS?.[st] || { aberto: 'Em aberto', confirmado: 'Confirmada', parcialmente_confirmado: 'Parcialmente confirmada', invalidado: 'Invalidada', sem_dados: 'Sem dados para conferir' }[st] || 'Em aberto');
  function hipotesesDe(f, agora) {
    try { return (H()?.lista?.(f) || []).filter((h) => h && h.hipotese && !(h.em > agora)); } catch { return []; }
  }
  const linhaHip = (h) => (h.programa || 'Rádio') + (h.hora ? ' ' + h.hora : '') + ' · ' + h.ativo + ': ' + txt(h.hipotese, 140).replace(/[.]$/, '') + '. Resultado: ' + STATUS_TXT(h.status).toLowerCase() + (fin(h.conferida?.retornoPct) ? ' (' + sinal(h.conferida.retornoPct, 2) + ' desde a referência)' : '') + '.';
  function contagem(L) {
    const c = { confirmado: 0, parcialmente_confirmado: 0, invalidado: 0, aberto: 0, sem_dados: 0 };
    for (const h of L) c[h.status in c ? h.status : 'aberto']++;
    const n = (k, um, varios) => c[k] + ' ' + (c[k] === 1 ? um : varios);
    return { c, frase: [n('confirmado', 'confirmada', 'confirmadas'), n('parcialmente_confirmado', 'parcial', 'parciais'), n('invalidado', 'invalidada', 'invalidadas'), n('aberto', 'em aberto', 'em aberto')].join(', ') + (c.sem_dados ? ', ' + n('sem_dados', 'sem dados', 'sem dados') : '') };
  }
  function eventosNaJanela(agenda, de, ate) {
    const tipos = new Map();
    for (const e of Array.isArray(agenda) ? agenda : []) {
      const t = Date.parse(e?.em || ''); if (!Number.isFinite(t)) continue;
      const d = diaSP(t); if (d < de || d > ate) continue;
      for (const [k, nome, rx] of EVENTO) if (rx.test(String(e.t || '')) && !tipos.has(k)) tipos.set(k, { estudo: k, nome, dia: d });
    }
    return [...tipos.values()];
  }
  function estudosDosEventos(evs, agora) {
    const E = w.DiarioEstudos, out = [], sem = [];
    for (const ev of evs) {
      let r = null;
      try { r = E?.consultar ? E.consultar({ estudo: ev.estudo, minConfianca: 'media', maxIdadeMs: 45 * 864e5 }, agora)[0] : null; } catch { r = null; }
      const frase = r && E.texto ? E.texto(r) : null;
      if (frase && r.amostra >= (E.AMOSTRA_MIN || 5)) out.push({ ...ev, frase: txt(frase, 320), amostra: r.amostra, periodo: r.periodo || null, confianca: r.confianca });
      else sem.push(ev.nome);
    }
    return { out, sem };
  }
  function linhasSaz(lista, mes) {
    const L = (lista || []).filter((z) => z && z.mes === mes);
    if (!L.length) return [];
    const out = L.map((z) => z.nome + ' (' + z.mercado + '): ' + (z.altas != null ? 'subiu em ' + z.altas + ' de ' + z.n + ' ' + MESES[mes - 1] + 's' : z.n + ' ' + MESES[mes - 1] + 's') + ' (' + z.de + ' a ' + z.ate + '), mediana de ' + sinal(z.mediana, 1, z.unidade === 'pb' ? ' pb' : '%') + ' e média de ' + sinal(z.media, 1, z.unidade === 'pb' ? ' pb' : '%') + '.');
    out.push('Meses fechados (' + (L[0].fonte || 'Yahoo Finance') + '); o mês em andamento não entra. Frequência do passado, não previsão.');
    return out;
  }

  /**
   * Monta o contexto da edição. tipo: 'bomdia' | 'fechamento' | 'revista'.
   * dados: {editorial (de coletar), agenda}. opts: {agora, janela:{de, ate} (Revista), dono}.
   * Volta {tipo, dia, secoes:[{id,titulo,natureza,linhas}], avisos:[...], hipIds, sentB3, ibov}.
   */
  function montar(tipo, dados = {}, opts = {}) {
    const agora = opts.agora instanceof Date ? opts.agora.getTime() : opts.agora || Date.now();
    const dia = diaSP(agora), u = opts.dono || dono(), ce = CE();
    const ed = dados?.editorial && typeof dados.editorial === 'object' ? dados.editorial : {};
    const agenda = Array.isArray(dados?.agenda) ? dados.agenda : [];
    const secoes = [], avisos = [];
    const add = (id, titulo, natureza, linhas) => { if (linhas && linhas.length) secoes.push({ id, titulo, natureza, linhas }); };
    const out = { versao: VERSAO, tipo, dia, hora: horaSP(agora), secoes, avisos, hipIds: [], sentB3: fin(ed.sentimento?.b3?.valor) ? ed.sentimento.b3.valor : null, ibov: null };
    const janela = tipo === 'revista' ? { de: opts.janela?.de || somaDias(dia, -6), ate: opts.janela?.ate || dia } : null;
    const proxima = tipo === 'revista' ? { de: opts.proxima?.de || somaDias(janela.ate, 3), ate: opts.proxima?.ate || somaDias(janela.ate, 7) } : null;
    const diaSaz = tipo === 'revista' ? proxima.de : dia;
    if (janela) { out.janela = janela; out.proxima = proxima; }
    const L = edicoes(u);

    /* 1. Memória entre edições */
    const mem = [];
    if (tipo === 'bomdia') {
      const f = L.filter((x) => x.tipo === 'fechamento' && x.dia < dia).pop();
      if (f && (Date.parse(dia) - Date.parse(f.dia)) / 864e5 <= 4) {
        mem.push('No Fechamento de ' + dataBR(f.dia) + ' (gerado às ' + f.hora + '): ' + (f.manchete || 'sem manchete salva').replace(/[.]$/, '') + '.');
        if (f.ibov && fin(f.ibov.pontos)) mem.push('Naquele pregão o Ibovespa ' + (f.ibov.pontos >= 0 ? 'somou ' : 'perdeu ') + nBr(f.ibov.pontos, 0) + ' pontos (' + sinal(f.ibov.variacao, 2) + ').');
      }
    } else if (tipo === 'fechamento') {
      const b = L.find((x) => x.tipo === 'bomdia' && x.dia === dia);
      if (b) {
        mem.push('No Bom Dia das ' + b.hora + ': ' + (b.manchete || 'sem manchete salva').replace(/[.]$/, '') + '.');
        if (fin(b.sentB3) && fin(out.sentB3) && b.sentB3 !== out.sentB3) mem.push('O sentimento da B3 foi de ' + b.sentB3 + ' no Bom Dia para ' + out.sentB3 + ' agora.');
      }
    } else {
      const ant = L.filter((x) => x.tipo === 'revista' && x.dia < janela.ate).pop();
      if (ant) {
        mem.push('Na Revista anterior (semana até ' + dataBR(ant.dia) + ')' + (fin(ant.sentB3) && fin(out.sentB3) ? ', o sentimento da B3 estava em ' + ant.sentB3 + '; agora está em ' + out.sentB3 + '.' : ', salva às ' + ant.hora + '.'));
      }
      const fs = L.filter((x) => x.tipo === 'fechamento' && x.dia >= janela.de && x.dia <= janela.ate && x.ibov && fin(x.ibov.pontos));
      if (fs.length) mem.push('Fechamentos da semana salvos no app: ' + fs.map((x) => dataBR(x.dia) + ' ' + sinal(x.ibov.pontos, 0, ' pontos')).join(', ') + '.');
    }
    if (tipo !== 'revista' && ce?.memoriaEdicoes) {
      try {
        const r = ce.memoriaEdicoes(radioHistorico(u), agora).slice(-1)[0];
        if (r && r.manchete) mem.push('Na Rádio das ' + r.hora + ' (' + r.programaNome + '): ' + r.manchete.replace(/[.]$/, '') + '.');
      } catch {}
    }
    if (mem.length) add('memoria', 'Memória das edições', 'fato', mem);
    else avisos.push('sem edição anterior salva neste aparelho');

    /* 2. Hipóteses (estado conferido pelo app) */
    if (tipo === 'bomdia') {
      const hs = hipotesesDe({ dia }, agora).reverse();
      out.hipIds = hs.map((h) => h.id);
      if (hs.length) add('hipoteses', 'Hipóteses do dia (placar da Rádio)', 'hipotese', [...hs.slice(-6).map(linhaHip), 'Estado conferido pelo app com os preços do Pulso; hipótese não é recomendação.']);
      else avisos.push('nenhuma hipótese registrada hoje');
    } else if (tipo === 'fechamento') {
      const hs = hipotesesDe({ dia }, agora).reverse();
      const b = L.find((x) => x.tipo === 'bomdia' && x.dia === dia);
      const doBd = b ? hs.filter((h) => b.hipIds.includes(h.id)) : hs.filter((h) => minSP(h.em) < LIMITE_MANHA);
      const resto = hs.filter((h) => !doBd.includes(h));
      const R = [];
      if (b) R.push(doBd.length ? 'O Bom Dia das ' + b.hora + ' trouxe ' + doBd.length + (doBd.length === 1 ? ' hipótese' : ' hipóteses') + ': ' + contagem(doBd).frase + '.' : 'O Bom Dia das ' + b.hora + ' não tinha hipótese registrada.');
      else if (doBd.length) R.push('Sem Bom Dia salvo hoje neste aparelho; hipóteses da manhã na Rádio: ' + doBd.length + ', ' + contagem(doBd).frase + '.');
      R.push(...doBd.slice(0, 4).map(linhaHip));
      if (resto.length) R.push('No restante do dia, a Rádio registrou ' + resto.length + (resto.length === 1 ? ' hipótese' : ' hipóteses') + ': ' + contagem(resto).frase + '.');
      if (doBd.length || resto.length) {
        R.push('Resultado conferido pelo app com os preços do Pulso, no prazo de cada hipótese.');
        add('retrospectiva', 'Retrospectiva das hipóteses do dia', 'hipotese', R);
      } else avisos.push('nenhuma hipótese registrada hoje para rever');
      if (!b) avisos.push('sem Bom Dia salvo hoje neste aparelho');
    } else {
      const hs = hipotesesDe({}, agora).filter((h) => h.dia >= janela.de && h.dia <= janela.ate);
      if (hs.length) {
        const R = ['Na semana, a Rádio registrou ' + hs.length + (hs.length === 1 ? ' hipótese' : ' hipóteses') + ': ' + contagem(hs).frase + '.'];
        try { const g = (H()?.placar?.() || []).find((x) => x.chave === 'geral'); if (g) R.push(g.taxa != null ? 'Placar acumulado: taxa de acerto de ' + String(g.taxa).replace('.', ',') + '% em ' + g.decididas + ' hipóteses decididas.' : (g.aviso || 'Amostra pequena para taxa de acerto.')); } catch {}
        add('hipoteses', 'Hipóteses da semana (placar da Rádio)', 'hipotese', R);
      } else avisos.push('nenhuma hipótese registrada na semana');
    }

    /* 3. Pontos do Ibovespa */
    const ib = ed.ibov && fin(ed.ibov.pontos) ? ed.ibov : null;
    const ROT_COT = { 'AO VIVO': 'cotações ao vivo', FECHADO: 'cotações do fechamento', ATRASADO: 'cotações com atraso' };
    const fonteIb = () => { const f = String(ib.fonte || ''), m = f.match(/ · (.+)$/); return 'carteira teórica da B3' + (m ? ', ' + (ROT_COT[m[1]] || m[1].toLowerCase()) : ''); };
    const linhasIb = (rot) => { const l = ce?.linhasContribuicao ? ce.linhasContribuicao(ib) : []; return l.length ? [rot + ' · cobertura de ' + ib.cobertura + '% do índice; ' + fonteIb() + '.', ...l] : []; };
    if (tipo === 'bomdia') {
      if (ib && ib.sessao < dia) add('ibov', 'Quem mexeu no Ibovespa no pregão anterior (pontos)', 'calculo', linhasIb('Pregão de ' + dataBR(ib.sessao)));
      else avisos.push(ib ? 'o pregão de hoje já começou: os pontos do Ibovespa ficam para o Fechamento' : 'sem cotações suficientes para os pontos do Ibovespa (mínimo de 90% do índice)');
    } else if (tipo === 'fechamento') {
      if (ib && ib.sessao === dia) add('ibov', 'Quem mexeu no Ibovespa hoje (pontos)', 'calculo', linhasIb('Pregão de hoje, preços até ' + ib.ate));
      else avisos.push(ib ? 'as cotações do Ibovespa ainda são do pregão de ' + dataBR(ib.sessao) : 'sem cotações suficientes para os pontos do Ibovespa (mínimo de 90% do índice)');
    } else {
      if (ib && ib.sessao <= janela.ate && (Date.parse(janela.ate) - Date.parse(ib.sessao)) / 864e5 <= 6) add('ibov', 'Quem mexeu no Ibovespa no último pregão (pontos)', 'calculo', linhasIb('Pregão de ' + dataBR(ib.sessao)));
      else avisos.push('sem cotações suficientes para os pontos do Ibovespa');
    }
    if (ib && secoes.some((s) => s.id === 'ibov')) out.ibov = { pontos: ib.pontos, variacao: ib.variacao, sessao: ib.sessao };

    /* 4. Estudos de evento */
    const evs = tipo === 'revista' ? eventosNaJanela(agenda, proxima.de, proxima.ate) : eventosNaJanela(agenda, dia, dia);
    if (evs.length) {
      const { out: es, sem } = estudosDosEventos(evs, agora);
      if (es.length) add('estudos', tipo === 'revista' ? 'Estudos para a agenda da próxima semana' : 'Estudos para a agenda de hoje', 'evidencia_historica', es.map((e) => (tipo === 'revista' ? e.nome + ' em ' + dataBR(e.dia) + '. ' : '') + e.frase));
      if (sem.length) avisos.push(sem.join(', ') + ' na agenda, sem estudo com amostra suficiente no app');
    }

    /* 5. Sentimento do Pulso */
    if (ed.sentimento && ce?.linhasSentimento) {
      const vIb = tipo === 'fechamento' && ib && ib.sessao === dia ? ib.variacao : null;
      const l = ce.linhasSentimento(ed.sentimento, vIb);
      if (l.length) add('sentimento', 'Sentimento (Pulso, medo e ganância)', 'interpretacao', [...l, 'Fonte: ' + (['b3', 'eua', 'cripto'].map((k) => ed.sentimento[k]?.fonte).filter(Boolean).join('; ') || 'índices de sentimento do app') + '.']);
    } else avisos.push('sem leitura de sentimento agora');

    /* 6. Sazonalidade, só na hora certa */
    if (horaDaSazonalidade(tipo, diaSaz)) {
      const mes = mesAlvo(tipo, diaSaz);
      const l = linhasSaz(ed.sazonalidade, mes);
      if (l.length) add('sazonalidade', 'Sazonalidade de ' + MESES[mes - 1] + ' (Brasil e EUA)', 'evidencia_historica', l);
      else avisos.push('sazonalidade de ' + MESES[mes - 1] + ' sem amostra de 10 anos carregada');
    }
    if (janela) out.dia = janela.ate; // a Revista é guardada pela semana que fecha, não pelo dia em que foi aberta
    return out;
  }

  /* ---------- Saídas ---------- */
  /** Linhas para o texto do WhatsApp/PNG (negrito com *). Sem seções: vazio (a edição sai como antes). */
  function texto(m, o = {}) {
    if (!m || !m.secoes?.length) return [];
    const L = [];
    for (const s of m.secoes) {
      L.push('', '*' + s.titulo + (o.natureza === false ? '' : ' · ' + (NATUREZA[s.natureza] || s.natureza)) + '*');
      for (const l of s.linhas) L.push(l);
    }
    return L;
  }
  /** Texto corrido (fala e Áurea). */
  const textoPlano = (m) => (m?.secoes || []).map((s) => s.titulo + ': ' + s.linhas.join(' ')).join('\n');
  function avisosHtml(m) {
    if (!m || !m.avisos?.length) return '';
    return '<p class="sm mut ed1501-aviso" role="note" style="margin:6px 0 10px;overflow-wrap:anywhere">Contexto editorial · seções omitidas por falta de dado: ' + esc(m.avisos.join('; ')) + '.</p>';
  }
  /** Bloco HTML para a Revista (seções + avisos). */
  function html(m, o = {}) {
    if (!m) return '';
    const corpo = (m.secoes || []).map((s) => '<h3>' + esc(s.titulo) + ' <small>· ' + esc(NATUREZA[s.natureza] || s.natureza) + '</small></h3>' + s.linhas.map((l) => '<p>' + esc(l) + '</p>').join('')).join('');
    if (!corpo && !m.avisos?.length) return '';
    return '<section class="rv-study" id="' + esc(o.id || 'rv-sec-contexto') + '"><div class="rv-kicker">CONTEXTO EDITORIAL · CALCULADO PELO APP</div><h2>' + esc(o.titulo || 'O que a semana deixou') + '</h2>' + corpo + avisosHtml(m) + '</section>';
  }

  /* ---------- Revista da Semana (cache por edição, uma coleta por 30 min) ---------- */
  const RV = { chave: '', em: 0, dados: null, busy: false };
  const RV_TTL = 30 * 6e4;
  /**
   * Contexto pronto da Revista ou null. Sem cache, pede uma coleta e chama onPronto() quando chegar.
   * n.window da Revista: cutoff = sexta do último pregão; from/to = segunda a sexta da semana seguinte.
   * A semana que passou (memória, hipóteses, pontos) vai de cutoff−4 a cutoff; a agenda dos estudos é from a to.
   */
  function revista(n, onPronto, agora = Date.now()) {
    if (!n?.window) return null;
    const corte = String(n.window.cutoff || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(corte)) return null;
    const janela = { de: somaDias(corte, -4), ate: corte };
    const proxima = { de: /^\d{4}-\d{2}-\d{2}/.test(n.window.from || '') ? n.window.from.slice(0, 10) : somaDias(corte, 3), ate: /^\d{4}-\d{2}-\d{2}/.test(n.window.to || '') ? n.window.to.slice(0, 10) : somaDias(corte, 7) };
    const chave = janela.ate + '|' + diaSP(agora);
    const fresco = RV.chave === chave && agora - RV.em < RV_TTL && RV.dados;
    if (!fresco && !RV.busy) {
      RV.busy = true;
      // Falha também conta como coleta (dados vazios): a seção vira aviso e a tela não pede de novo em laço.
      coletar({ tipo: 'revista', agora, dia: proxima.de }).catch(() => null).then((d) => { RV.chave = chave; RV.em = Date.now(); RV.dados = d || { versao: VERSAO }; RV.busy = false; try { typeof onPronto === 'function' && onPronto(); } catch {} });
    }
    if (RV.chave !== chave || !RV.dados) return null;
    const m = montar('revista', { editorial: RV.dados, agenda: n.agenda }, { agora, janela, proxima });
    try { registrar(m, { agora, manchete: 'Revista da semana de ' + dataBR(janela.de) + ' a ' + dataBR(janela.ate) }); } catch {}
    return m;
  }

  return Object.freeze({
    VERSAO, AMOSTRA_SAZ, SAZ_ATIVOS, LIMITE_MANHA,
    pregaoDoMes, horaDaSazonalidade, mesAlvo, resumirSazonalidade,
    coletar, montar, registrar, edicoes, texto, textoPlano, html, avisosHtml, revista,
    _limpar: (u) => { try { w.localStorage?.removeItem(LS + (u || dono())); } catch {} RV.chave = ''; RV.dados = null; RV.em = 0; RV.busy = false; },
  });
});
