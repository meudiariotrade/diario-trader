/* v1531 — Livermore como especialista técnico independente + modo auditoria exclusiva + conferência antes de publicar.
 * Peças puras (sem rede, sem DOM obrigatório, sem timers). A rede (POST /v1/analista-grafico) fica em
 * aureaLivermoreV1531(), em src/domains/core/07-conta-e-integracoes.js; aqui só se monta e se confere.
 *
 *  detectarAuditoria(texto)      -> boolean  (auditoria/conferência/validação de números, não de teses)
 *  extrairValores(texto)         -> [{indicador,valor,casas,bruto}]  números citados pela pessoa ("IFR 33,1 e 41,68")
 *  conferir(o)                   -> {leituras,validacao,referencia,modulos,...}  central × tecnico-engine × motor Livermore × screener × bruto
 *  auditar(o)                    -> auditoria determinística (sem IA): dado, valor, fonte, metodologia, status, divergências...
 *  respostaAuditoria(a)          -> resposta no formato do chat (ecoResp / aba do Conselho)
 *  respostaLivermore(o)          -> resposta "Livermore · leitura técnica" (com IA ou só motor), com validacao_v1531
 *  avisoCritico(validacao)       -> texto de alerta quando preço/IFR/data de referência estão DIVERGENTE ou DESATUALIZADO
 *  blocoHtml(resposta, esc)      -> HTML da auditoria ou do bloco "Conferência dos dados"
 * Estados do validador (DiarioIndicadoresCentrais.validar): CONFIRMADO, DIVERGENTE, NÃO VERIFICÁVEL, DADO PARCIAL, DADO DESATUALIZADO. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.DiarioLivermoreTecnico1531 = api;
})(typeof self !== 'undefined' ? self : globalThis, function (root) {
  'use strict';
  const VERSAO = 'livermore-tecnico-1531';
  const ok = (x) => typeof x === 'number' && Number.isFinite(x);
  const sa = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const fmt = (x, d = 2) => (ok(x) ? x.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }) : 'N/D');
  const dep = (o, k) => (o && o[k]) || (root && root[{ IC: 'DiarioIndicadoresCentrais', ENG: 'DiarioTecnicoEngine', AM: 'DiarioAnalistaMotor' }[k]]) || null;
  const ST = ['CONFIRMADO', 'DIVERGENTE', 'NÃO VERIFICÁVEL', 'DADO PARCIAL', 'DADO DESATUALIZADO'];
  const MOD = { central: 'motor central (indicadores-centrais v1531)', tecnico: 'tecnico-engine (examine)', livermore: 'motor do Livermore (analista-ia)', screener: 'snapshot do screener', bruto: 'candles brutos da fonte', usuario: 'valor citado pelo usuário' };

  /* ---------- intenção de auditoria ---------- */
  const TEC = /\b(ifr|rsi|preco|fechamento|cotacao|medias?|mm ?\d+|atr|rvol|obv|volume|fibo\w*|tecnic\w*|indicadores?|grafico|candles?|calculos?|valores|tendencia|pivos?)\b/;
  const FUND = /\b(balanco|lucro|dividend\w*|resultado trimestral|valuation|dre|fluxo de caixa|demonstrac\w*|tese)\b/;
  function detectarAuditoria(texto) {
    const n = sa(texto);
    if (!n.trim()) return false;
    if (/\b(so|apenas|somente|exclusivamente)\s+(a\s+|uma\s+)?(auditoria|conferencia|validacao)\b/.test(n)) return true;
    const forte = /\b(auditoria|auditar|audite|auditando|conferencia|conferir|confira|conferido)\b/.test(n);
    if (forte) return !(FUND.test(n) && !TEC.test(n));
    if (/\bverific\w*\s+(o\s+|os\s+)?calculos?\b/.test(n) || /\bcompar\w*\s+(os\s+)?valores\b/.test(n) || /\binvestig\w*\s+(a\s+|as\s+)?(divergencia|discrepancia)s?\b/.test(n)) return true;
    return /\b(validar|valide|validacao|verificar|verifique|verificacao)\b/.test(n) && /\b(ifr|rsi|atr|rvol|obv|calculos?|fibo\w*|medias?|mm ?\d+|valores|divergenc\w+)\b/.test(n);
  }

  /* ---------- números citados ---------- */
  const NUM = '\\d+(?:[.,]\\d+)?';
  const KW = [['IFR14', 'ifr(?:14)?|rsi(?:14)?'], ['preço', 'pre[cç]o|fechamento|cota[cç][aã]o'], ['MM20', 'mm ?20|m[eé]dia (?:de )?20'], ['MM50', 'mm ?50|m[eé]dia (?:de )?50'], ['MM200', 'mm ?200|m[eé]dia (?:de )?200'], ['ATR14', 'atr(?:14)?'], ['RVOL', 'rvol'], ['OBV', 'obv']];
  const num = (s) => { s = String(s); if (s.includes(',')) return Number(s.replace(/\./g, '').replace(',', '.')); return Number(s); };
  function extrairValores(texto) {
    const t = String(texto || ''), out = [], vistos = new Set();
    for (const [ind, kw] of KW) {
      const rx = new RegExp('(?:^|[^\\w])(?:' + kw + ')(?!\\d)(?:\\s*(?:de|do|da|em|=|:|foi|era|é|ficou|marca\\w*|aponta\\w*))*\\s*(?:r\\$\\s*)?(' + NUM + ')((?:\\s*(?:,|;|\\/|e|ou|vs\\.?|versus|x)\\s*(?:r\\$\\s*)?' + NUM + ')*)', 'gi');
      let m;
      while ((m = rx.exec(t))) {
        const lista = [m[1], ...(m[2] ? m[2].match(new RegExp(NUM, 'g')) || [] : [])];
        let resto = t.slice(m.index + m[0].length - 0);
        for (const bruto of lista) {
          const v = num(bruto), dec = (String(bruto).split(/[.,]/)[1] || '').length;
          if (!ok(v)) continue;
          if (lista.length === 1 && /^\s*(per[ií]odos?|dias?|barras?|candles?)\b/i.test(resto)) continue;
          const k = ind + '|' + v;
          if (vistos.has(k)) continue;
          vistos.add(k);
          out.push({ indicador: ind, valor: v, casas: dec, bruto: String(bruto) });
        }
      }
    }
    return out;
  }

  /* ---------- candles ---------- */
  /* Linhas [t(s),o,h,l,c,v] só com barras fechadas (a mesma série do pacote central). */
  function candlesFechados(rows, opt) {
    const IC = dep(opt, 'IC');
    if (!IC) return Array.isArray(rows) ? rows : [];
    const v = IC.velas(rows, Object.assign({ timeframe: '1d' }, opt || {}));
    return v.barras.filter((b) => !b.parcial).map((b) => [Math.round(b.t / 1000), b.o, b.h, b.l, b.c, b.v]);
  }
  const dataDe = (t) => new Date(t).toISOString().slice(0, 10);

  /* Tendência vira número só para o validador comparar igualdade; o texto volta nos relatórios. */
  const TREND = { alta: 1, lateral: 0, baixa: -1, indefinida: 2 }, TREND_TXT = { 1: 'alta', 0: 'lateral', '-1': 'baixa', 2: 'indefinida' };

  /* ---------- leituras para o validador ---------- */
  function montarLeituras(o) {
    const pk = o.pacote, ticker = o.ticker || (pk && pk.ativo) || '', ENG = dep(o, 'ENG'), L = [];
    const base = { ativo: ticker, timeframe: '1d' };
    const add = (modulo, indicador, valor, extra) => { if (valor == null || (typeof valor === 'number' && !ok(valor))) return; if (typeof valor === 'number') valor = Number(valor.toFixed(4)); L.push(Object.assign({}, base, { modulo, indicador, valor }, extra || {})); };
    const tol = { 'ATR14': 0.011, OBV: 0.5, 'Volume negociado': 0 };
    const modulosUsados = new Set();
    if (!pk || !pk.candle_referencia) return { leituras: L, tolerancias: tol, modulos: [] };
    const dRef = pk.candle_referencia.data;
    const c = (ind) => ({ candle: ind.candle, data_referencia: ind.data_referencia || dRef });
    const M = MOD.central;
    modulosUsados.add(M);
    add(M, 'preço', pk.preco && pk.preco.valor, c(pk.preco));
    add(M, 'IFR14', pk.ifr.valor, c(pk.ifr)); add(M, 'MM20', pk.mm20.valor, c(pk.mm20)); add(M, 'MM50', pk.mm50.valor, c(pk.mm50)); add(M, 'MM200', pk.mm200.valor, c(pk.mm200));
    add(M, 'ATR14', pk.atr.valor, c(pk.atr)); add(M, 'RVOL', pk.rvol.valor, c(pk.rvol)); add(M, 'OBV', pk.obv.valor, c(pk.obv)); add(M, 'Volume negociado', pk.volume.negociado, c(pk.volume));
    add(M, 'Volume financeiro estimado', pk.volume.financeiro_estimado, c(pk.volume));
    add(M, 'data de referência', dRef);
    if (pk.parcial && pk.ultimo_preco) add('último preço (candle parcial de ' + pk.ultimo_preco.data + ')', 'preço', pk.ultimo_preco.valor, { candle: 'parcial', data_referencia: pk.ultimo_preco.data });
    const tdc = pk.tendencias;
    if (tdc) for (const [k, r] of [['diaria', 'D'], ['semanal', 'S'], ['mensal', 'M']]) if (tdc[k] && TREND[tdc[k].tendencia] != null) add(M, 'tendência ' + r, TREND[tdc[k].tendencia], { candle: 'fechado', data_referencia: tdc[k].ultima_barra_fechada || dRef });
    const fib = pk.fibonacci && pk.fibonacci.disponivel ? pk.fibonacci : null;
    const fibNomes = [];
    if (fib) {
      const A = fib.ancoras;
      add(M, 'Fib âncora A', A.A.preco, { candle: 'fechado', data_referencia: dRef }); add(M, 'Fib âncora B', A.B.preco, { candle: 'fechado', data_referencia: dRef });
      fibNomes.push('Fib âncora A', 'Fib âncora B');
      if (A.C) { add(M, 'Fib âncora C', A.C.preco, { candle: 'fechado', data_referencia: dRef }); fibNomes.push('Fib âncora C'); }
      for (const n of [...fib.retracoes, ...fib.extensoes, ...fib.projecoes]) { const nome = 'Fib ' + n.tipo + ' ' + n.nivel; add(M, nome, n.preco, { candle: 'fechado', data_referencia: dRef }); fibNomes.push(nome); }
    }
    /* candles brutos da fonte (última barra fechada) */
    const rows = Array.isArray(o.rows) ? o.rows : [];
    if (rows.length) {
      const u = rows[rows.length - 1], Mb = MOD.bruto;
      modulosUsados.add(Mb);
      const db = dataDe(u[0] * 1000);
      add(Mb, 'preço', u[4], { candle: 'fechado', data_referencia: db }); add(Mb, 'Volume negociado', u[5], { candle: 'fechado', data_referencia: db }); add(Mb, 'data de referência', db);
    }
    /* tecnico-engine, sobre a MESMA série fechada */
    let tecnicoFib = null;
    if (ENG && rows.length) {
      try {
        const ex = ENG.examine(rows, { tf: '1d' }), one = [ex.buy, ex.sell].find((x) => x && x.metrics) || null;
        const bars = ENG.normalize(rows), u = bars[bars.length - 1], Mt = MOD.tecnico;
        if (one && u) {
          modulosUsados.add(Mt);
          const m = one.metrics, ex2 = { candle: 'fechado', data_referencia: dataDe(u.t) };
          add(Mt, 'preço', u.c, ex2); add(Mt, 'IFR14', m.rsi14, ex2); add(Mt, 'MM20', m.sma20, ex2); add(Mt, 'MM50', m.sma50, ex2); add(Mt, 'MM200', m.sma200, ex2);
          add(Mt, 'ATR14', m.atr14, ex2); add(Mt, 'RVOL', m.rvol, ex2); add(Mt, 'OBV', m.obv, ex2); add(Mt, 'data de referência', dataDe(u.t));
          if (fib) {
            const dirOne = fib.direcao === 'alta' ? ex.buy : ex.sell, seg = dirOne && dirOne.fib && dirOne.fib.segments && dirOne.fib.segments[0];
            if (seg && ok(seg.from) && ok(seg.to)) {
              tecnicoFib = seg;
              add(Mt, 'Fib âncora A', seg.from, ex2); add(Mt, 'Fib âncora B', seg.to, ex2);
              const pega = (lista, r) => { const x = (lista || []).find((y) => Math.abs(y.r - r) < 1e-6); return x ? x.price : null; };
              for (const n of fib.retracoes) add(Mt, 'Fib retração ' + n.nivel, pega(seg.ret, 1 - n.razao), ex2);
              for (const n of fib.extensoes) add(Mt, 'Fib extensão ' + n.nivel, pega(seg.ext, n.razao), ex2);
            }
          }
        }
      } catch (_) { /* o módulo não respondeu: fica sem leitura (NÃO VERIFICÁVEL) */ }
    }
    /* motor do Livermore (analista-ia): indicadores calculados por ele, antes de qualquer substituição */
    const ia = o.indicadoresMotor;
    if (ia) {
      const Ml = MOD.livermore, e3 = { candle: 'fechado', data_referencia: o.dataMotor || dRef };
      modulosUsados.add(Ml);
      add(Ml, 'preço', ia.preco, e3); add(Ml, 'IFR14', ia.rsi14, e3); add(Ml, 'MM20', ia.sma20, e3); add(Ml, 'MM50', ia.sma50, e3); add(Ml, 'MM200', ia.sma200, e3); add(Ml, 'ATR14', ia.atr14, e3); add(Ml, 'RVOL', ia.volRel, e3); add(Ml, 'data de referência', e3.data_referencia);
      if (TREND[o.tendenciaMotor] != null) add(Ml, 'tendência D', TREND[o.tendenciaMotor], e3);
    }
    /* snapshot do screener (dados do app, atualizados em outro momento) */
    const sn = o.snapshot;
    if (sn && typeof sn === 'object') {
      const Ms = MOD.screener, num2 = (x) => { const v = typeof x === 'string' ? Number(x.replace(',', '.')) : x; return ok(v) ? v : null; };
      const dt = String(sn.tecnicos_em || sn.updated_at || sn.atualizado_em || '').slice(0, 10) || null, e4 = dt ? { data_referencia: dt } : {};
      const px = num2(sn.preco_referencia), rsi = num2(sn.rsi_14);
      if (px != null || rsi != null) modulosUsados.add(Ms);
      add(Ms, 'preço', px, e4); add(Ms, 'IFR14', rsi, e4); if (dt) add(Ms, 'data de referência', dt);
    }
    return { leituras: L, tolerancias: tol, modulos: [...modulosUsados], tecnicoFib, fibNomes };
  }

  const resumoCont = (v) => v && v.resumo ? ST.filter((s) => v.resumo[s]).map((s) => v.resumo[s] + ' ' + s).join(' · ') : '';

  /* Valores citados pela pessoa × cada leitura de módulo do mesmo indicador (par a par, mesma tolerância do validador). */
  function conferirUsuario(usuario, leituras, ticker, IC) {
    return (usuario || []).map((u) => {
      const pares = leituras.filter((l) => l.indicador === u.indicador && l.modulo !== MOD.usuario && ok(l.valor));
      const tolU = Math.max(IC ? ({ IFR14: 0.05, 'preço': 0.01 }[u.indicador] || 0.01) : 0.01, 0.5 * Math.pow(10, -u.casas) + 1e-9);
      const comparacoes = pares.map((l) => {
        const v = IC.validar([Object.assign({}, l), { ativo: ticker, modulo: MOD.usuario, indicador: u.indicador, valor: u.valor, timeframe: l.timeframe, candle: l.candle === 'parcial' ? 'fechado' : l.candle }], { tolerancias: { [u.indicador]: tolU } });
        const g = v.indicadores[Object.keys(v.indicadores)[0]];
        return { modulo: l.modulo, valor: l.valor, candle: l.candle || null, data_referencia: l.data_referencia || null, status: g.status, explicacao: g.explicacao };
      });
      const ordem = ['DIVERGENTE', 'DADO PARCIAL', 'DADO DESATUALIZADO', 'CONFIRMADO', 'NÃO VERIFICÁVEL'];
      const statuses = comparacoes.map((x) => x.status);
      const status = comparacoes.length ? ordem.find((s) => statuses.includes(s)) : 'NÃO VERIFICÁVEL';
      return { indicador: u.indicador, valor: u.valor, bruto: u.bruto, tolerancia: tolU, status, comparacoes, bate_com: comparacoes.filter((x) => x.status === 'CONFIRMADO').map((x) => x.modulo), diverge_de: comparacoes.filter((x) => x.status === 'DIVERGENTE').map((x) => x.modulo) };
    });
  }

  function conferir(o) {
    const IC = dep(o, 'IC');
    const mt = montarLeituras(o);
    let validacao = IC && mt.leituras.length ? IC.validar(mt.leituras, { tolerancias: mt.tolerancias }) : { indicadores: {}, resumo: {}, tudo_confirmado: false };
    /* Um snapshot defasado não pode esconder divergência real entre módulos de mesma data. */
    if (IC && mt.leituras.some((l) => l.modulo === MOD.screener)) {
      const fresco = IC.validar(mt.leituras.filter((l) => l.modulo !== MOD.screener), { tolerancias: mt.tolerancias });
      for (const [k, g] of Object.entries(fresco.indicadores)) {
        const m = validacao.indicadores[k];
        if (g.status === 'DIVERGENTE' && m && m.status !== 'DIVERGENTE') {
          validacao.resumo[m.status]--; validacao.resumo['DIVERGENTE']++;
          validacao.indicadores[k] = Object.assign({}, m, { status: 'DIVERGENTE', explicacao: g.explicacao + ' Além disso: ' + m.explicacao });
        }
      }
      validacao.tudo_confirmado = false;
    }
    const pk = o.pacote || {};
    return {
      versao: VERSAO, ticker: o.ticker || pk.ativo || '', leituras: mt.leituras, validacao, modulos: mt.modulos, tecnicoFib: mt.tecnicoFib || null,
      usuario: IC ? conferirUsuario(o.usuario, mt.leituras, o.ticker || pk.ativo || '', IC) : [],
      referencia: { assinatura: pk.assinatura || null, data_referencia: pk.candle_referencia ? pk.candle_referencia.data : null, fonte: pk.fonte || null, atualizado_em: pk.atualizado_em || null, timeframe: pk.timeframe || '1d', parcial: !!pk.parcial }
    };
  }

  /* Versão enxuta que vai anexada à resposta (sem as leituras brutas inteiras). */
  function validacaoCompacta(conf) {
    const v = conf.validacao || { indicadores: {}, resumo: {} };
    return {
      versao: VERSAO, referencia: conf.referencia, modulos: conf.modulos, resumo: v.resumo, tudo_confirmado: !!v.tudo_confirmado,
      itens: Object.entries(v.indicadores).map(([chave, g]) => ({ indicador: chave.replace(/^.*? · /, ''), status: g.status, explicacao: g.explicacao, leituras: g.leituras.map((l) => ({ modulo: l.modulo, valor: l.valor, candle: l.candle || null, data_referencia: l.data_referencia || null })) }))
    };
  }

  const CRIT = ['preço', 'IFR14', 'data de referência'];
  /* Alerta quando preço, IFR ou data de referência estão DIVERGENTE ou DESATUALIZADO. Nunca escolhe um valor. */
  function avisoCritico(val) {
    const itens = (val && val.itens) || [];
    const ruins = itens.filter((i) => CRIT.includes(i.indicador) && (i.status === 'DIVERGENTE' || i.status === 'DADO DESATUALIZADO'));
    if (!ruins.length) return '';
    return 'ATENÇÃO — conferência dos dados: ' + ruins.map((i) => i.indicador + ' ' + i.status + ' (' + i.explicacao.replace(/\s+/g, ' ').slice(0, 260) + ')').join(' | ') + ' Nenhum valor foi escolhido sobre o outro; as conclusões abaixo dependem de dados com essas ressalvas.';
  }
  const dependentes = (val) => ((val && val.itens) || []).filter((i) => ['DIVERGENTE', 'NÃO VERIFICÁVEL', 'DADO PARCIAL', 'DADO DESATUALIZADO'].includes(i.status));

  /* ---------- fatos centrais (com método, período e candle) ---------- */
  function linhaInd(nome, ind, d, extra) {
    if (!ind || !ok(ind.valor)) return nome + ': N/D' + (ind && ind.motivo ? ' (' + ind.motivo + ')' : '') + '.';
    return nome + ' ' + fmt(ind.valor, d) + ' — ' + (ind.metodo || 'método não informado') + (ind.periodo ? '; período ' + ind.periodo : '') + '; timeframe ' + (ind.timeframe || '1d') + ' (diário); candle ' + (ind.candle || 'fechado') + ' de ' + (ind.data_referencia || 'N/D') + (extra ? '; ' + extra : '') + '.';
  }
  function fatosCentrais(pk) {
    if (!pk || !pk.candle_referencia) return [];
    const f = [];
    f.push(linhaInd('Preço (fechamento)', pk.preco, 2));
    f.push(linhaInd('IFR14', pk.ifr, 2)); f.push(linhaInd('MM20', pk.mm20, 2)); f.push(linhaInd('MM50', pk.mm50, 2)); f.push(linhaInd('MM200', pk.mm200, 2));
    f.push(linhaInd('ATR14', pk.atr, 2));
    f.push(linhaInd('RVOL', pk.rvol, 2, pk.rvol.numerador != null ? fmt(pk.rvol.numerador, 0) + ' ÷ média de ' + (pk.rvol.janela ? pk.rvol.janela.n : 20) + ' barras anteriores ' + fmt(pk.rvol.denominador, 0) : ''));
    f.push(linhaInd('OBV', pk.obv, 0, 'acumulado desde ' + (pk.obv.inicio || 'N/D')));
    f.push(linhaInd('Volume negociado', { ...pk.volume, valor: pk.volume.negociado }, 0, 'financeiro ESTIMADO (volume × fechamento) ' + fmt(pk.volume.financeiro_estimado, 0)));
    if (pk.tendencias) f.push('Tendência (Dow, topos e fundos confirmados, candles fechados): diária ' + pk.tendencias.diaria.tendencia + ', semanal ' + pk.tendencias.semanal.tendencia + ', mensal ' + pk.tendencias.mensal.tendencia + '; ' + pk.tendencias.explicacao);
    else f.push('Tendência diária/semanal/mensal: histórico insuficiente para o cálculo.');
    const fb = pk.fibonacci;
    if (fb && fb.disponivel) {
      const an = fb.ancoras, ap = (x) => (x ? fmt(x.preco) + ' em ' + x.data + ' (' + x.base + ')' : 'ainda não definido');
      f.push('Fibonacci (' + fb.timeframe + ', perna de ' + fb.direcao + ', candle ' + fb.candle + '): A ' + ap(an.A) + '; B ' + ap(an.B) + '; C ' + ap(an.C) + '; ΔAB = |B−A| = ' + fmt(fb.amplitude) + '.');
      for (const n of fb.retracoes.filter((x) => [0.382, 0.5, 0.618].includes(x.razao))) f.push('Retração ' + n.nivel + ' = ' + fmt(n.preco) + ' [' + n.formula + ']');
    } else f.push('Fibonacci: não calculado' + (fb && fb.motivo ? ' — ' + fb.motivo : '') + '.');
    f.push('Assinatura da série ' + pk.assinatura + ' (fonte ' + (pk.fonte || 'N/D') + ', consultado em ' + (pk.atualizado_em || 'N/D') + ').');
    return f;
  }
  function fibonacciAnchors(pk) {
    const fb = pk && pk.fibonacci;
    if (!fb || !fb.disponivel) return { disponivel: false, motivo: (fb && fb.motivo) || 'Fibonacci não calculado.' };
    const an = fb.ancoras, p = (x) => (x ? { data: x.data, preco: x.preco, base: x.base } : null);
    return { disponivel: true, direcao: fb.direcao, timeframe: fb.timeframe, candle: fb.candle, ancoras: { A: p(an.A), B: p(an.B), C: p(an.C) }, amplitude: fb.amplitude, estado: fb.estado,
      formula: 'retração: B ' + (fb.direcao === 'alta' ? '−' : '+') + ' ΔAB × r; extensão: B ' + (fb.direcao === 'alta' ? '+' : '−') + ' ΔAB × (r−1); projeção: C ' + (fb.direcao === 'alta' ? '+' : '−') + ' ΔAB × r (ΔAB = |B−A|)',
      retracoes: fb.retracoes.map((n) => ({ nivel: n.nivel, preco: n.preco, formula: n.formula })), extensoes: fb.extensoes.map((n) => ({ nivel: n.nivel, preco: n.preco, formula: n.formula })), projecoes: fb.projecoes.map((n) => ({ nivel: n.nivel, preco: n.preco, formula: n.formula })),
      confirmacao: fb.confirmacao, invalidacao: fb.invalidacao };
  }

  /* ---------- resposta de Livermore ---------- */
  const uniq = (a) => [...new Set(a.filter(Boolean))];
  function respostaLivermore(o) {
    const pk = o.pacote, ia = o.ia || null, soMotor = !ia, leit = o.leitura || null, val = o.validacao;
    const aviso = avisoCritico(val);
    const rotuloSem = 'Sem IA, só o método de Livermore no motor técnico' + (o.aviso ? ' — ' + o.aviso : '') + '. ';
    const conclusaoMotor = leit && leit.conclusao ? leit.conclusao : 'O motor técnico não encontrou setup neste período.';
    const resumoBase = ia ? ia.resumo : rotuloSem + conclusaoMotor;
    const explicacao = [];
    if (ia) {
      if (ia.estrutura) explicacao.push('Estrutura: ' + ia.estrutura);
      for (const x of ia.leitura || []) explicacao.push(x);
      if (ia.conclusao) explicacao.push('Conclusão: ' + ia.conclusao);
      explicacao.push('Interpretação da IA sobre candidatas calculadas pelo motor; nenhum preço saiu da IA.');
    } else if (leit) for (const s of leit.secoes || []) explicacao.push(s.titulo + ': ' + (s.linhas || []).join(' '));
    const obs = [];
    if (ia && ia.plano) {
      const p = ia.plano;
      if (p.gatilho) obs.push('Gatilho (condição): ' + p.gatilho); if (p.stop) obs.push('Invalidação técnica: ' + p.stop); if (p.alvos) obs.push('Alvos (como condições): ' + p.alvos); if (p.relacao) obs.push('Relação retorno/risco: ' + p.relacao);
      if (ia.cenarios) { if (ia.cenarios.rompimento) obs.push('Rompimento: ' + ia.cenarios.rompimento); if (ia.cenarios.invalidacao) obs.push('Invalidação do cenário: ' + ia.cenarios.invalidacao); }
    } else if (leit) for (const s of (leit.secoes || []).filter((x) => /plano|cen[aá]rios/i.test(x.titulo))) for (const l of s.linhas || []) obs.push(l);
    const fb = pk && pk.fibonacci;
    if (fb && fb.disponivel) { obs.push('Fibonacci — confirmação: ' + fb.confirmacao + '.'); obs.push('Fibonacci — invalidação: ' + fb.invalidacao + '.'); }
    const lacunas = uniq([...(ia && ia.faltam ? ia.faltam : []), ...(o.lacunas || []), ...dependentes(val).map((i) => i.indicador + ': ' + i.status)]);
    const oport = ia ? ia.oportunidade : leit ? leit.oportunidade : null;
    const veredito = (oport ? 'Oportunidade técnica: ' + { confirmada: 'confirmada', aguardando: 'aguardando confirmação', sem_setup: 'sem setup' }[oport] + '. ' : '') + (ia ? ia.conclusao || '' : conclusaoMotor);
    const compacta = validacaoCompacta(o.conferencia);
    return {
      titulo: 'Livermore · leitura técnica',
      confianca: soMotor || aviso ? 'baixa' : compacta.tudo_confirmado ? 'alta' : 'média',
      resumo: (aviso ? aviso + ' ' : '') + resumoBase,
      explicacao, fatos: fatosCentrais(pk), o_que_observar: obs, veredito: veredito.trim(), lacunas,
      livermore_v1531: { fonte: 'analista-grafico', assinatura: pk ? pk.assinatura : null, soMotor, ia_usada: !!ia, modelo: o.modelo || '', restantes: ok(o.restantes) ? o.restantes : null,
        candidatas: { total: o.totalCandidatas || 0, usadas: o.idsUsados || [] }, acao: 'completa', sem_historico: true, sem_noticias: true, aviso: o.aviso || '' },
      fibonacci_v1531: fibonacciAnchors(pk),
      validacao_v1531: compacta
    };
  }

  /* ---------- auditoria determinística ---------- */
  const DADOS = [
    ['preço', 'Preço (fechamento)', (v) => fmt(v, 2), 'fechamento da barra de referência'],
    ['IFR14', 'IFR14', (v) => fmt(v, 2), 'IFR de Wilder, 14 períodos, diário, candle fechado'],
    ['MM20', 'MM20 (média simples)', (v) => fmt(v, 2), 'média simples dos últimos 20 fechamentos'],
    ['MM50', 'MM50 (média simples)', (v) => fmt(v, 2), 'média simples dos últimos 50 fechamentos'],
    ['MM200', 'MM200 (média simples)', (v) => fmt(v, 2), 'média simples dos últimos 200 fechamentos'],
    ['Volume negociado', 'Volume negociado', (v) => fmt(v, 0), 'volume da barra de referência'],
    ['Volume financeiro estimado', 'Volume financeiro (estimado)', (v) => fmt(v, 0), 'volume × fechamento; NÃO é o financeiro oficial da bolsa'],
    ['RVOL', 'RVOL', (v) => fmt(v, 2), 'volume da barra de referência ÷ média das 20 barras anteriores'],
    ['OBV', 'OBV', (v) => fmt(v, 0), 'acumulado desde a primeira barra da série; valor relativo'],
    ['ATR14', 'ATR14', (v) => fmt(v, 2), 'ATR de Wilder, 14 períodos'],
    ['tendência D', 'Tendência diária', (v) => TREND_TXT[v] || String(v), 'topos e fundos confirmados (Dow), candles fechados'],
    ['tendência S', 'Tendência semanal', (v) => TREND_TXT[v] || String(v), 'topos e fundos confirmados (Dow), candles semanais fechados'],
    ['tendência M', 'Tendência mensal', (v) => TREND_TXT[v] || String(v), 'topos e fundos confirmados (Dow), candles mensais fechados'],
    ['data de referência', 'Data de referência', (v) => String(v), 'data do último candle fechado de cada módulo']
  ];
  function auditar(o) {
    const conf = o.conferencia || conferir(o), val = conf.validacao || { indicadores: {}, resumo: {} }, pk = o.pacote || {}, tk = conf.ticker;
    const itens = [];
    const grupo = (ind) => val.indicadores[tk + ' · ' + ind] || null;
    const item = (ind, rotulo, f, metodo, fixo) => {
      const g = grupo(ind);
      if (!g) { itens.push({ indicador: ind, dado: rotulo, valor: 'N/D', fonte: 'nenhum módulo respondeu', metodologia: metodo, status: 'NÃO VERIFICÁVEL', explicacao: 'Dado não disponível nesta série.', divergencias: [], leituras: [] }); return; }
      const central = g.leituras.find((l) => l.modulo === MOD.central) || g.leituras[0];
      const diverg = (g.status === 'DIVERGENTE' || g.status === 'DADO DESATUALIZADO' || g.status === 'DADO PARCIAL' ? g.leituras : []).map((l) => l.modulo + ' = ' + (ok(l.valor) ? f(l.valor) : String(l.valor)) + (l.data_referencia ? ' (ref. ' + l.data_referencia + ')' : '') + (l.candle ? ' · candle ' + l.candle : ''));
      const tend = /^tend/.test(ind), expl = tend ? (g.status === 'CONFIRMADO' ? 'Módulos concordam: ' : g.status === 'NÃO VERIFICÁVEL' ? 'Só uma leitura: ' : 'Leituras: ') + g.leituras.map((l) => l.modulo + ' = ' + f(l.valor)).join('; ') + (tend && g.leituras.length > 1 && g.status === 'DIVERGENTE' ? ' (métodos diferentes: fractal de 2 barras × pivôs estruturais)' : '') + '.' : g.explicacao;
      itens.push({ indicador: ind, dado: rotulo, valor: fixo ? fixo : (ok(central.valor) ? f(central.valor) : String(central.valor)), fonte: [...new Set(g.leituras.map((l) => l.modulo))].join('; '), metodologia: metodo, status: g.status, explicacao: expl, divergencias: diverg, leituras: g.leituras });
    };
    for (const [ind, rot, f, metodo] of DADOS) item(ind, rot, f, metodo);
    const fb = pk.fibonacci;
    if (fb && fb.disponivel) {
      const ap = (x) => (x ? fmt(x.preco) + ' em ' + x.data + ' (' + x.base + ')' : 'não definido');
      item('Fib âncora A', 'Fibonacci · âncora A', (v) => fmt(v, 2), 'pavio confirmado por 2 barras fechadas', ap(fb.ancoras.A));
      item('Fib âncora B', 'Fibonacci · âncora B', (v) => fmt(v, 2), 'pavio confirmado por 2 barras fechadas', ap(fb.ancoras.B));
      if (fb.ancoras.C) item('Fib âncora C', 'Fibonacci · âncora C', (v) => fmt(v, 2), 'extremo da correção após B', ap(fb.ancoras.C));
      for (const n of [...fb.retracoes, ...fb.extensoes, ...fb.projecoes]) item('Fib ' + n.tipo + ' ' + n.nivel, 'Fibonacci · ' + n.tipo + ' ' + n.nivel, (v) => fmt(v, 2), n.formula);
    } else itens.push({ indicador: 'Fibonacci', dado: 'Fibonacci', valor: 'não calculado', fonte: MOD.central, metodologia: 'perna macro A→B nos pavios', status: 'NÃO VERIFICÁVEL', explicacao: (fb && fb.motivo) || 'Sem perna A→B confirmada.', divergencias: [], leituras: [] });
    const resumo = {}; for (const s of ST) resumo[s] = itens.filter((i) => i.status === s).length;
    const naoVerificaveis = itens.filter((i) => i.status === 'NÃO VERIFICÁVEL').map((i) => i.dado + ': ' + i.explicacao);
    const limitacoes = uniq([
      'Os módulos tecnico-engine e motor do Livermore foram alimentados com a MESMA série de candles fechados: a conferência valida o cálculo de cada módulo, não a fonte dos candles.',
      conf.referencia.parcial ? 'O candle do dia ainda estava aberto (' + conf.referencia.data_referencia + ' é o último fechado): indicadores usam só candles fechados; o último preço é parcial e não comparável.' : '',
      'Volume financeiro é estimado (volume × fechamento); o financeiro oficial da bolsa não está disponível no aparelho.',
      'O snapshot do screener é um instantâneo de outro horário; seu timeframe foi assumido como diário e a data usada é "tecnicos_em"/"updated_at".',
      !pk.tendencias ? 'Tendências D/S/M exigem ao menos 60 barras diárias.' : '',
      'Valor citado pelo usuário é tratado como leitura de origem desconhecida (timeframe assumido diário).',
      conf.modulos.length < 2 ? 'Menos de dois módulos responderam: quase nada pôde ser conferido.' : ''
    ]);
    return { versao: VERSAO, ticker: tk, referencia: conf.referencia, modulos: conf.modulos, resumo, itens, usuario: conf.usuario, naoVerificaveis, limitacoes, nenhumRelatorio: true, nenhumaIA: true };
  }
  function respostaAuditoria(a) {
    const s = ST.filter((k) => a.resumo[k]).map((k) => a.resumo[k] + ' ' + k).join(' · ');
    const div = a.itens.filter((i) => i.status === 'DIVERGENTE');
    const u = (a.usuario || []).map((x) => 'Valor citado ' + x.indicador + ' ' + x.bruto + ': ' + x.status + (x.bate_com.length ? ' — bate com ' + x.bate_com.join(', ') : '') + (x.diverge_de.length ? ' — diverge de ' + x.diverge_de.join(', ') : ''));
    return {
      titulo: 'Auditoria técnica · ' + a.ticker, confianca: a.resumo['DIVERGENTE'] ? 'baixa' : 'média',
      resumo: 'Modo auditoria exclusivo (sem relatório técnico e sem IA): ' + a.itens.length + ' dados conferidos em ' + a.modulos.length + ' módulo(s) — ' + s + '. Referência: série ' + (a.referencia.assinatura || 'N/D') + ', último candle fechado ' + (a.referencia.data_referencia || 'N/D') + '.' + (div.length ? ' Divergências em: ' + div.map((i) => i.dado).join(', ') + '. Nenhum valor foi escolhido.' : ''),
      explicacao: u, fatos: [], o_que_observar: [], lacunas: [...a.naoVerificaveis.slice(0, 6), ...a.limitacoes.slice(0, 3)],
      auditoria_v1531: a
    };
  }

  /* ---------- HTML ---------- */
  const E0 = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const SIM = { 'CONFIRMADO': '✔', 'DIVERGENTE': '✖', 'NÃO VERIFICÁVEL': '?', 'DADO PARCIAL': '◐', 'DADO DESATUALIZADO': '⏲' };
  const badge = (s, E) => '<span class="lv1531-st" data-st="' + E(s) + '"><span aria-hidden="true">' + (SIM[s] || '') + '</span> ' + E(s) + '</span>';
  function conferenciaHtml(val, E) {
    E = E || E0;
    if (!val || !val.itens || !val.itens.length) return '';
    const resumo = ST.filter((k) => val.resumo && val.resumo[k]).map((k) => val.resumo[k] + ' ' + k).join(' · ');
    const ruins = val.itens.filter((i) => i.status !== 'CONFIRMADO');
    return '<section class="lv1531-conf" aria-label="Conferência dos dados"><h4>Conferência dos dados</h4>' +
      '<p class="sm lv1531-num">Referência: série ' + E((val.referencia && val.referencia.assinatura) || 'N/D') + ' · último candle fechado ' + E((val.referencia && val.referencia.data_referencia) || 'N/D') + ' · módulos: ' + E((val.modulos || []).join('; ') || 'nenhum') + '</p>' +
      '<p class="sm lv1531-num">' + E(resumo || 'Sem itens conferidos.') + '</p>' +
      (ruins.length ? '<ul class="eco-ul">' + ruins.slice(0, 12).map((i) => '<li>' + badge(i.status, E) + ' <b>' + E(i.indicador) + '</b>: ' + E(i.explicacao) + '</li>').join('') + '</ul>' : '<p class="sm">Todos os dados conferidos concordam entre os módulos.</p>') + '</section>';
  }
  function auditoriaHtml(a, E) {
    E = E || E0;
    const cab = '<section class="lv1531-aud" aria-label="Auditoria técnica de ' + E(a.ticker) + '"><h3>Auditoria técnica · ' + E(a.ticker) + '</h3>' +
      '<p class="sm lv1531-num">Série ' + E(a.referencia.assinatura || 'N/D') + ' · fonte ' + E(a.referencia.fonte || 'N/D') + ' · timeframe ' + E(a.referencia.timeframe) + ' · último candle fechado ' + E(a.referencia.data_referencia || 'N/D') + ' · consultado em ' + E(a.referencia.atualizado_em || 'N/D') + '</p>' +
      '<p class="sm lv1531-num" role="status">' + E(ST.filter((k) => a.resumo[k]).map((k) => a.resumo[k] + ' ' + k).join(' · ') || 'Sem itens') + '</p>' +
      '<details class="sm"><summary>Legenda dos estados</summary><ul class="eco-ul"><li>CONFIRMADO: os módulos concordam dentro da tolerância, mesma data e mesmo timeframe.</li><li>DIVERGENTE: valores diferentes além da tolerância; nenhum foi escolhido.</li><li>NÃO VERIFICÁVEL: só uma fonte ou fontes não comparáveis.</li><li>DADO PARCIAL: leitura com candle ainda aberto.</li><li>DADO DESATUALIZADO: alguma fonte tem data de referência mais antiga.</li></ul></details>';
    const usuario = (a.usuario || []).length ? '<h4>Valores citados por você</h4><ul class="eco-ul">' + a.usuario.map((x) => '<li>' + badge(x.status, E) + ' <b>' + E(x.indicador) + ' ' + E(x.bruto) + '</b> (valor citado pelo usuário): ' + (x.comparacoes.length ? x.comparacoes.map((c) => E(c.modulo) + ' = ' + E(fmt(c.valor, 2)) + ' → ' + E(c.status)).join('; ') : 'nenhum módulo tem este indicador') + '</li>').join('') + '</ul>' : '';
    const itens = a.itens.map((i) => '<article class="lv1531-item" data-st="' + E(i.status) + '"><dl class="lv1531-dl">' +
      '<div><dt>Dado analisado</dt><dd>' + E(i.dado) + '</dd></div>' +
      '<div><dt>Valor encontrado</dt><dd class="lv1531-num">' + E(i.valor) + '</dd></div>' +
      '<div><dt>Fonte</dt><dd>' + E(i.fonte) + '</dd></div>' +
      '<div><dt>Metodologia</dt><dd>' + E(i.metodologia) + '</dd></div>' +
      '<div><dt>Resultado da conferência</dt><dd>' + badge(i.status, E) + ' <span class="sm">' + E(i.explicacao) + '</span></dd></div>' +
      '<div><dt>Divergências</dt><dd class="lv1531-num">' + (i.divergencias.length ? '<ul class="eco-ul">' + i.divergencias.map((d) => '<li>' + E(d) + '</li>').join('') + '</ul>' : 'nenhuma informada') + '</dd></div>' +
      '</dl></article>').join('');
    const nv = '<h4>Dados não verificáveis</h4>' + (a.naoVerificaveis.length ? '<ul class="eco-ul">' + a.naoVerificaveis.map((x) => '<li>' + E(x) + '</li>').join('') + '</ul>' : '<p class="sm">Nenhum.</p>');
    const lim = '<h4>Limitações</h4><ul class="eco-ul">' + a.limitacoes.map((x) => '<li>' + E(x) + '</li>').join('') + '</ul>';
    return cab + usuario + '<div class="lv1531-lista">' + itens + '</div>' + nv + lim + '</section>';
  }
  function blocoHtml(r, E) {
    if (!r || typeof r !== 'object') return '';
    if (r.auditoria_v1531) return auditoriaHtml(r.auditoria_v1531, E);
    if (r.validacao_v1531) return conferenciaHtml(r.validacao_v1531, E);
    return '';
  }

  return Object.freeze({ VERSAO, MOD, ST, detectarAuditoria, extrairValores, candlesFechados, montarLeituras, conferir, validacaoCompacta, avisoCritico, fatosCentrais, fibonacciAnchors, respostaLivermore, auditar, respostaAuditoria, conferenciaHtml, auditoriaHtml, blocoHtml });
});
