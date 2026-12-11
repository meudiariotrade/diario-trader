/* v1491 — Estudos do Terminal em um formato só (Fase 3 do Projeto Master).
 * Os motores já existentes continuam calculando (sazonalidade, memória 1/5/30 pregões, estudos de evento,
 * volatilidade por hora, ciclos da Selic, surpresa de dado). Aqui o resultado ganha a mesma forma:
 *   {estudo, ativo, janela, amostra, media, mediana, frequencia, desvio, melhor, pior, confianca, calculadoEm, fonte}
 * e fica numa camada única que Terminal, Rádio, Bom Dia, Fechamento, Jornal e Revista consultam.
 * Regras: amostra sempre junto; abaixo de 5 casos não vira frase (omitir em vez de estimar);
 * frequência do passado não é probabilidade do futuro; correlação não é causa.
 * Só memória do aparelho (sem rede, sem KV, sem Supabase).
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (!root.DiarioEstudos) root.DiarioEstudos = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1491;
  const AMOSTRA_MIN = 5;
  const AVISO = 'Frequência do passado não é probabilidade do futuro.';
  const ESTUDOS = Object.freeze({
    sazonalidade: 'Sazonalidade do mês',
    sazonalidade_eua: 'Sazonalidade dos EUA',
    memoria: 'Reação depois de acontecimentos parecidos',
    evento: 'Estudo de evento',
    copom: 'Dia de Copom',
    fed: 'Dia de Fed',
    payroll: 'Dia de Payroll',
    surpresa: 'Surpresa de dado econômico',
    vol_hora: 'Volatilidade por hora',
    ciclo_selic: 'Ciclos da Selic',
    correlacao: 'Correlação entre ativos',
    setup: 'Setup técnico',
  });

  const fin = (x) => typeof x === 'number' && Number.isFinite(x);
  const num = (x) => (x == null || x === '' || typeof x === 'boolean' ? null : fin(+x) ? +x : null);
  const r2 = (x) => (fin(x) ? Math.round(x * 100) / 100 : null);
  const iso = (x) => { const t = typeof x === 'number' ? x : Date.parse(x || ''); return Number.isFinite(t) ? new Date(t).toISOString() : null; };
  const txt = (s, n = 160) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);

  /** Confiança pelo tamanho da amostra (e dispersão, quando houver). */
  function confianca(n, desvio = null, media = null) {
    if (!(n >= AMOSTRA_MIN)) return 'insuficiente';
    let c = n >= 20 ? 'alta' : n >= 10 ? 'media' : 'baixa';
    // Dispersão muito maior que o efeito médio derruba um degrau.
    if (fin(desvio) && fin(media) && Math.abs(media) > 0 && desvio / Math.abs(media) > 4) c = c === 'alta' ? 'media' : 'baixa';
    return c;
  }
  const ROT_CONF = { alta: 'confiança alta', media: 'confiança média', baixa: 'confiança baixa', insuficiente: 'amostra insuficiente' };

  function estatDe(valores) {
    const v = (valores || []).map(num).filter(fin);
    const n = v.length;
    if (!n) return { amostra: 0 };
    const o = [...v].sort((a, b) => a - b);
    const media = v.reduce((a, b) => a + b, 0) / n;
    const mediana = n % 2 ? o[(n - 1) / 2] : (o[n / 2 - 1] + o[n / 2]) / 2;
    const desvio = n > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - media) ** 2, 0) / (n - 1)) : null;
    return { amostra: n, media, mediana, desvio, frequencia: (v.filter((x) => x > 0).length / n) * 100, melhor: o[n - 1], pior: o[0] };
  }

  /** Normaliza um resultado. Devolve null se faltar o mínimo (estudo e amostra). */
  function resultado(o = {}) {
    const estudo = ESTUDOS[o.estudo] ? o.estudo : null;
    const amostra = Number.isInteger(o.amostra) && o.amostra >= 0 ? o.amostra : null;
    if (!estudo || amostra == null) return null;
    const media = num(o.media), desvio = num(o.desvio);
    const out = {
      estudo,
      nome: txt(o.nome || ESTUDOS[estudo], 80),
      ativo: txt(o.ativo || '', 20).toUpperCase() || null,
      janela: o.janela == null ? null : txt(o.janela, 40),
      unidade: ['pontos', 'variacao_abs', 'pb'].includes(o.unidade) ? o.unidade : 'pct',
      amostra,
      media: r2(media),
      mediana: r2(num(o.mediana)),
      frequencia: r2(num(o.frequencia)),
      desvio: r2(desvio),
      melhor: r2(num(o.melhor)),
      pior: r2(num(o.pior)),
      periodo: o.periodo ? txt(o.periodo, 40) : null,
      confianca: confianca(amostra, desvio, media),
      calculadoEm: iso(o.calculadoEm) || new Date().toISOString(),
      fonte: txt(o.fonte || 'Terminal', 120),
      natureza: 'evidencia_historica',
      aviso: AVISO,
    };
    if (o.extra && typeof o.extra === 'object') out.extra = JSON.parse(JSON.stringify(o.extra));
    out.id = [estudo, out.ativo || '-', out.janela || '-'].join('|');
    return Object.freeze(out);
  }

  /* ---------- Adaptadores dos motores que já existem ---------- */
  /** DiarioSazonalidadeMotor.estat → {n, media, mediana, dp, pctPos, melhor:{v}, pior:{v}} */
  const deSazonalidade = (e, meta = {}) => e && resultado({ estudo: meta.eua ? 'sazonalidade_eua' : 'sazonalidade', ...meta, amostra: e.n | 0, media: e.media, mediana: e.mediana, desvio: e.dp, frequencia: e.pctPos, melhor: e.melhor?.v, pior: e.pior?.v });
  /** Mercados americanos (para separar sazonalidade Brasil × EUA). */
  const EUA = new Set(['SPX', 'US10Y', 'DXY', 'VIX', 'NDX', 'DJI', 'SP500']);
  /** DiarioSazonalidade (contexto do motor da aba Sazonalidade): mês alvo, janela, unidade ('%' em fração ou 'pb'). */
  function deContextoSazonal(c, meta = {}) {
    if (!c || !c.mes) return null;
    const pb = c.unidade === 'pb', k = pb ? 1 : 100, m = c.mes, mul = (x) => (fin(x) ? x * k : null);
    return resultado({
      estudo: EUA.has(String(c.tk || '').toUpperCase()) ? 'sazonalidade_eua' : 'sazonalidade', ativo: c.tk, janela: m.nome, unidade: pb ? 'pb' : 'pct',
      amostra: m.n | 0, media: mul(m.media), mediana: mul(m.mediana), frequencia: m.pctAlta, melhor: mul(m.melhor?.v), pior: mul(m.pior?.v),
      periodo: c.janela?.de && c.janela?.ate ? String(c.janela.de).slice(0, 4) + ' a ' + String(c.janela.ate).slice(0, 4) : null,
      calculadoEm: c.atualizadoEm, fonte: (c.fonte || 'Yahoo Finance') + ' · ' + (c.serie || 'preço'), ...meta,
    });
  }
  /** DiarioHistoricoMotor.estatistica → {n, janela, mediana, pctPositivos, pior, melhor} */
  const deMemoria = (e, meta = {}) => e && resultado({ estudo: 'memoria', ...meta, janela: meta.janela || (e.janela ? e.janela + ' pregões' : null), amostra: e.n | 0, media: e.media, mediana: e.mediana, frequencia: e.pctPositivos, melhor: e.melhor, pior: e.pior });
  /** DiarioEvidenciasEngine horizonte → {amostra, retornoMedioPct, retornoMedianoPct, positivosPct, dispersaoPct} */
  const deEvidencias = (h, meta = {}) => h && resultado({ estudo: 'setup', ...meta, amostra: h.amostra | 0, media: h.retornoMedioPct, mediana: h.retornoMedianoPct, frequencia: h.positivosPct, desvio: h.dispersaoPct });
  /** dado-saiu → {amostra, sobe, mediana} (sobe = casos em alta) */
  const deSurpresa = (d, meta = {}) => d && resultado({ estudo: 'surpresa', ...meta, amostra: d.amostra | 0, mediana: d.mediana, frequencia: d.amostra ? (d.sobe / d.amostra) * 100 : null });
  /** DiarioBibliotecaHist.volHora → um resultado por hora (variação absoluta, sem sinal) */
  function deVolHora(r, meta = {}) {
    if (!r || !Array.isArray(r.horas)) return [];
    return r.horas.map((h) => resultado({ estudo: 'vol_hora', ativo: r.tk, janela: String(h.h).padStart(2, '0') + 'h', unidade: 'variacao_abs', amostra: h.n | 0, media: h.media, mediana: h.mediana, periodo: r.de && r.ate ? r.de + ' a ' + r.ate : null, ...meta })).filter(Boolean);
  }
  /** DiarioBibliotecaHist.ciclosSelic → resumo por direção (alta/queda), retorno do Ibovespa no ciclo */
  function deCiclosSelic(ciclos, meta = {}) {
    const out = [];
    for (const dir of ['alta', 'queda']) {
      const fech = (ciclos || []).filter((c) => c && c.dir === dir && !c.emCurso && fin(c.ibov));
      const e = estatDe(fech.map((c) => c.ibov));
      const r = resultado({ estudo: 'ciclo_selic', ativo: 'IBOV', janela: 'ciclo de ' + dir, ...e, amostra: e.amostra, periodo: fech.length ? fech[0].ini.slice(0, 4) + ' a ' + String(fech[fech.length - 1].fimPer || '').slice(0, 4) : null, ...meta });
      if (r) out.push(r);
    }
    return out;
  }
  /** Estudo de evento (Copom, Fed, Payroll…) a partir dos retornos de cada ocorrência. */
  const deEvento = (estudo, valores, meta = {}) => resultado({ estudo: ESTUDOS[estudo] ? estudo : 'evento', ...estatDe(valores), ...meta });

  /* ---------- Camada única de consulta ---------- */
  const MAX = 400;
  const reg = new Map();
  /** Guarda (ou troca) um resultado. Aceita um resultado ou uma lista. Devolve quantos entraram. */
  function publicar(r) {
    const L = (Array.isArray(r) ? r : [r]).filter((x) => x && x.estudo && Number.isInteger(x.amostra));
    for (const x of L) {
      reg.delete(x.id);
      reg.set(x.id, Object.isFrozen(x) ? x : resultado(x));
    }
    while (reg.size > MAX) reg.delete(reg.keys().next().value);
    if (L.length) { try { w.DiarioInteligencia?.publicar?.('estudos', { n: L.length }); } catch {} }
    return L.length;
  }
  /** Consulta. filtro: {estudo, ativo, janela, minConfianca:'baixa'|'media'|'alta', maxIdadeMs}. */
  function consultar(f = {}, agora = Date.now()) {
    const ord = { insuficiente: 0, baixa: 1, media: 2, alta: 3 };
    const min = ord[f.minConfianca] ?? 0;
    return [...reg.values()].filter((r) =>
      (!f.estudo || r.estudo === f.estudo) &&
      (!f.ativo || r.ativo === String(f.ativo).toUpperCase()) &&
      (!f.janela || r.janela === f.janela) &&
      ord[r.confianca] >= min &&
      (!f.maxIdadeMs || agora - Date.parse(r.calculadoEm) <= f.maxIdadeMs)).reverse();
  }

  /* ---------- Frase padrão para os produtos ---------- */
  const fmt = (x, u) => {
    if (!fin(x)) return '—';
    const s = (Math.abs(x) >= 100 ? Math.round(x) : x.toFixed(2)).toString().replace('.', ',');
    if (u === 'pontos') return (x > 0 ? '+' : '') + s + ' pontos';
    if (u === 'variacao_abs') return s + '%';
    if (u === 'pb') return (x > 0 ? '+' : '') + Math.round(x) + ' pb';
    return (x > 0 ? '+' : '') + s + '%';
  };
  const dataBR = (s) => { const d = String(s || '').slice(0, 10); return d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : ''; };
  /**
   * Frase curta com amostra, mediana, média, frequência, confiança e data. Abaixo da amostra mínima devolve null:
   * o produto omite em vez de estimar.
   */
  function texto(r, o = {}) {
    if (!r || r.confianca === 'insuficiente') return null;
    const sujeito = (r.ativo ? r.ativo + ', ' : '') + r.nome.toLowerCase() + (r.janela ? ' (' + r.janela + ')' : '');
    const partes = [];
    if (fin(r.mediana)) partes.push('mediana de ' + fmt(r.mediana, r.unidade));
    if (fin(r.media)) partes.push('média de ' + fmt(r.media, r.unidade));
    if (fin(r.frequencia) && r.unidade !== 'variacao_abs') partes.push('alta em ' + Math.round(r.frequencia) + '% dos casos');
    if (!partes.length) return null;
    let s = sujeito.charAt(0).toUpperCase() + sujeito.slice(1) + ': ' + partes.join(', ') + ', em ' + r.amostra + ' casos' + (r.periodo ? ' de ' + r.periodo : '') + ' (' + ROT_CONF[r.confianca] + '; calculado em ' + dataBR(r.calculadoEm) + ').';
    if (o.aviso !== false) s += ' ' + AVISO;
    return s;
  }

  return Object.freeze({
    versao: VERSAO, AMOSTRA_MIN, AVISO, ESTUDOS,
    confianca, estatDe, resultado,
    deSazonalidade, deContextoSazonal, deMemoria, deEvidencias, deSurpresa, deVolHora, deCiclosSelic, deEvento,
    publicar, consultar, texto,
    _limpar: () => reg.clear(),
  });
});
