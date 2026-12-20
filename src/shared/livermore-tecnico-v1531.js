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
  const SIM_ATR = 'ATR14 (média simples · regra do Técnico)';
  const num4 = (v) => (typeof v === 'number' && ok(v) ? Number(v.toFixed(4)) : v);
  const pctNome = (r) => (r * 100).toFixed(1).replace('.', ',').replace(',0', '') + '%';
  const iguais = (a, b) => ok(a) && ok(b) && Math.abs(a - b) < 1e-6;
  /* v1533: pacote de uma perna de Fibonacci vinda de OUTRO módulo, no formato do conjunto central (âncoras com instante e preço crus do pavio). */
  function conjuntoDeModulo(IC, ticker, dir, A, B, C, niveis, rotulo, metodo) {
    return { ancoras_id: IC.fibAncorasId(ticker, '1d', dir, A, B), A, B, C, niveis, rotulo, metodo };
  }
  function montarLeituras(o) {
    const pk = o.pacote, ticker = o.ticker || (pk && pk.ativo) || '', ENG = dep(o, 'ENG'), IC = dep(o, 'IC'), L = [];
    const base = { ativo: ticker, timeframe: '1d' };
    const add = (modulo, indicador, valor, extra) => { if (valor == null || (typeof valor === 'number' && !ok(valor))) return; if (typeof valor === 'number') valor = Number(valor.toFixed(4)); L.push(Object.assign({}, base, { modulo, indicador, valor }, extra || {})); };
    const tol = { 'ATR14': 0.011, [SIM_ATR]: 0.011, OBV: 0.5, 'Volume negociado': 0, 'Volume financeiro estimado': 0.5 };
    const modulosUsados = new Set(), proprias = [], semFonte = {}, conjuntos = new Map(), errosModulo = [];
    if (!pk || !pk.candle_referencia) return { leituras: L, tolerancias: tol, modulos: [], proprias, semFonte, conjuntos: [], errosModulo };
    const dRef = pk.candle_referencia.data;
    const c = (ind) => ({ candle: ind.candle, data_referencia: ind.data_referencia || dRef });
    const M = MOD.central;
    modulosUsados.add(M);
    add(M, 'preço', pk.preco && pk.preco.valor, c(pk.preco));
    add(M, 'IFR14', pk.ifr.valor, c(pk.ifr)); add(M, 'MM20', pk.mm20.valor, c(pk.mm20)); add(M, 'MM50', pk.mm50.valor, c(pk.mm50)); add(M, 'MM200', pk.mm200.valor, c(pk.mm200));
    add(M, 'ATR14', pk.atr.valor, c(pk.atr));
    if (pk.atr_simples) add(M, SIM_ATR, pk.atr_simples.valor, c(pk.atr_simples));
    add(M, 'RVOL', pk.rvol.valor, c(pk.rvol)); add(M, 'OBV', pk.obv.valor, c(pk.obv)); add(M, 'Volume negociado', pk.volume.negociado, c(pk.volume));
    add(M, 'Volume financeiro estimado', pk.volume.financeiro_estimado, c(pk.volume));
    add(M, 'data de referência', dRef);
    if (pk.parcial && pk.ultimo_preco) add('último preço (candle parcial de ' + pk.ultimo_preco.data + ')', 'preço', pk.ultimo_preco.valor, { candle: 'parcial', data_referencia: pk.ultimo_preco.data });
    const tdc = pk.tendencias;
    if (tdc) for (const [k, r] of [['diaria', 'D'], ['semanal', 'S'], ['mensal', 'M']]) if (tdc[k] && TREND[tdc[k].tendencia] != null) add(M, 'tendência ' + r, TREND[tdc[k].tendencia], { candle: 'fechado', data_referencia: tdc[k].ultima_barra_fechada || dRef, agregado: k !== 'diaria' });
    /* Fibonacci: cada módulo entra no conjunto de MESMAS âncoras (ancoras_id); metodologias com âncoras diferentes ficam em conjuntos separados. */
    const conj = pk.fibonacci_conjuntos || null;
    const regSet = (set, modulo, rotuloMod) => {
      let g = conjuntos.get(set.ancoras_id);
      if (!g) { g = { ancoras_id: set.ancoras_id, rotulos: new Set(), modulos: new Set(), niveis: {}, A: set.A, B: set.B, C: null, central: !!set.central, dir: set.dir }; conjuntos.set(set.ancoras_id, g); }
      g.rotulos.add(set.rotulo); g.modulos.add(modulo);
      if (set.central) { g.central = true; g.fibCentral = set.fibCentral; g.C = set.C || g.C; }
      return g;
    };
    const lerSet = (set, modulo, ex2) => {
      const g = regSet(set, modulo), k = set.ancoras_id;
      add(modulo, 'Fib ' + k + ' âncora A', set.A.preco, ex2); add(modulo, 'Fib ' + k + ' âncora B', set.B.preco, ex2);
      if (set.C) add(modulo, 'Fib ' + k + ' âncora C', set.C.preco, ex2);
      for (const n of set.niveis) add(modulo, 'Fib ' + k + ' ' + n.tipo + ' ' + n.nivel, n.preco, ex2);
      return g;
    };
    const centraisFib = [];
    if (conj) for (const f of [conj.recente, conj.macro]) {
      if (!f || !f.disponivel) continue;
      if (centraisFib.some((x) => x.ancoras_id === f.ancoras_id)) { centraisFib.find((x) => x.ancoras_id === f.ancoras_id).rotulo += ' = ' + f.metodo; continue; }
      centraisFib.push({ ancoras_id: f.ancoras_id, rotulo: f.metodo, fib: f });
    }
    const dirFib = conj && conj.recente && conj.recente.disponivel ? conj.recente.direcao : conj && conj.macro && conj.macro.disponivel ? conj.macro.direcao : null;
    for (const cf of centraisFib) {
      const f = cf.fib, an = f.ancoras, dir = f.direcao === 'alta' ? 1 : -1;
      const niveis = [...f.retracoes, ...f.extensoes, ...(cf.fib.metodo === 'recente' || cf.rotulo.includes('recente') ? f.projecoes : [])];
      lerSet({ ancoras_id: f.ancoras_id, A: { t: an.A.t, preco: an.A.preco }, B: { t: an.B.t, preco: an.B.preco }, C: an.C ? { t: an.C.t, preco: an.C.preco } : null, niveis, rotulo: cf.rotulo, central: true, fibCentral: f, dir }, M, { candle: 'fechado', data_referencia: dRef });
    }
    /* candles brutos da fonte (última barra fechada) */
    const rows = Array.isArray(o.rows) ? o.rows : [];
    if (rows.length) {
      const u = rows[rows.length - 1], Mb = MOD.bruto;
      modulosUsados.add(Mb);
      const db = dataDe(u[0] * 1000);
      add(Mb, 'preço', u[4], { candle: 'fechado', data_referencia: db }); add(Mb, 'Volume negociado', u[5], { candle: 'fechado', data_referencia: db }); add(Mb, 'Volume financeiro estimado', u[5] * u[4], { candle: 'fechado', data_referencia: db }); add(Mb, 'data de referência', db);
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
          /* "ATR14" = Wilder; o ATR da regra do Técnico (média simples) tem nome próprio (v1533). Motor antigo sem atr14Wilder: só a leitura da regra. */
          if (ok(m.atr14Wilder)) add(Mt, 'ATR14', m.atr14Wilder, ex2);
          add(Mt, SIM_ATR, ok(m.atr14Regra) ? m.atr14Regra : m.atr14, ex2);
          add(Mt, 'RVOL', m.rvol, ex2); add(Mt, 'OBV', m.obv, ex2); add(Mt, 'Volume negociado', u.v, ex2); add(Mt, 'Volume financeiro estimado', u.v * u.c, ex2); add(Mt, 'data de referência', dataDe(u.t));
          /* tendência: Dow fractal do Técnico (mesma regra da central) por timeframe, sobre barras semanais/mensais FECHADAS da central */
          const dowTxt = (x) => x && x.dow && x.dow.primaryTrend;
          const ag = (tf) => (IC ? IC.agregar(rows, tf, { agora: pk.atualizado_em, ativo: ticker, mercado: pk.mercado }).filter((b) => !b.parcial) : null);
          const sem = ag('semanal'), men = ag('mensal');
          const fr = ENG.fractality(rows, sem && men ? { weekly: sem.map((b) => ({ t: b.t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v })), monthly: men.map((b) => ({ t: b.t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v })) } : {});
          const dd = one.structure && one.structure.dow ? one.structure.dow.primaryTrend : dowTxt(fr.diario);
          if (TREND[dd] != null) add(Mt, 'tendência D', TREND[dd], ex2);
          if (TREND[dowTxt(fr.semanal)] != null && fr.semanal.available) add(Mt, 'tendência S', TREND[dowTxt(fr.semanal)], { candle: 'fechado', data_referencia: tdc && tdc.semanal ? tdc.semanal.ultima_barra_fechada : ex2.data_referencia, agregado: true });
          if (TREND[dowTxt(fr.mensal)] != null && fr.mensal.available) add(Mt, 'tendência M', TREND[dowTxt(fr.mensal)], { candle: 'fechado', data_referencia: tdc && tdc.mensal ? tdc.mensal.ultima_barra_fechada : ex2.data_referencia, agregado: true });
          if (fr.diario && fr.diario.trend) proprias.push({ nome: 'Tendência diária por médias (regra do Técnico)', modulo: Mt, valor: fr.diario.trend, metodo: 'Dow e, se lateral/indefinido, preço × MM20 × MM50 (frameSummary); não é a tendência diária central', id: null });
          const pri = one.structure && one.structure.dow;
          if (pri && pri.secondaryTrend) proprias.push({ nome: 'Tendência secundária de Dow (Técnico)', modulo: Mt, valor: String(pri.secondaryTrend), metodo: 'secundária ≠ diária ≠ primária; métrica própria', id: null });
          /* Fibonacci do Técnico: perna operacional (retracement/projection) e perna macro (structuralRetracement + segments[0]) */
          if (dirFib && IC) {
            const dirN = dirFib === 'alta' ? 1 : -1, dirOne = dirN === 1 ? ex.buy : ex.sell, f = dirOne && dirOne.fib;
            const px = (idx, tipo) => { const b = bars[idx]; return b ? { t: b.t, preco: (dirN === 1 ? (tipo === 'A' ? b.l : tipo === 'B' ? b.h : b.l) : (tipo === 'A' ? b.h : tipo === 'B' ? b.l : b.h)) } : null; };
            const ancs = (an) => an && an.A && an.B ? { A: px(an.A.index, 'A'), B: px(an.B.index, 'B'), C: an.C ? px(an.C.index, 'C') : null } : null;
            const niveisDe = (levels, nomeTipo, ratios) => (levels || []).map((y) => ({ y, r: ratios(y) })).filter((z) => z.r != null).map((z) => ({ tipo: nomeTipo, nivel: pctNome(z.r), razao: z.r, preco: z.y.price }));
            if (f && f.macroConfirmed) {
              tecnicoFib = f;
              const op = f.retracement, ma = f.structuralRetracement;
              const opA = op && ancs(op.anchors);
              if (opA) {
                const niv = [...niveisDe(op.levels, 'retração', (y) => (y.ratio > 0 && y.ratio < 1 ? y.ratio : null)), ...(f.projection && f.projection.ready ? niveisDe(f.projection.levels, 'projeção', (y) => y.ratio) : [])];
                lerSet(conjuntoDeModulo(IC, ticker, dirN, opA.A, opA.B, opA.C, niv, 'perna_recente (tecnico-engine: ' + (op.scale || 'operacional') + ')', 'perna_recente'), Mt, ex2);
              }
              const maA = ma && ancs(ma.anchors), seg = f.segments && f.segments[0];
              if (maA) {
                const niv = [...niveisDe(ma.levels, 'retração', (y) => (y.ratio > 0 && y.ratio < 1 ? y.ratio : null)), ...(seg ? niveisDe(seg.ext, 'extensão', (y) => y.r) : [])];
                lerSet(conjuntoDeModulo(IC, ticker, dirN, maA.A, maA.B, maA.C, niv, 'perna_macro (tecnico-engine: segments[0])', 'perna_macro'), Mt, ex2);
              }
            }
          }
        }
      } catch (e) { errosModulo.push({ modulo: MOD.tecnico, erro: String(e && e.message || e) }); }
    }
    /* motor do Livermore (analista-ia): indicadores calculados por ele, antes de qualquer substituição */
    const ia = o.indicadoresMotor;
    if (ia) {
      const Ml = MOD.livermore, e3 = { candle: 'fechado', data_referencia: o.dataMotor || dRef };
      modulosUsados.add(Ml);
      add(Ml, 'preço', ia.preco, e3); add(Ml, 'IFR14', ia.rsi14, e3); add(Ml, 'MM20', ia.sma20, e3); add(Ml, 'MM50', ia.sma50, e3); add(Ml, 'MM200', ia.sma200, e3);
      /* v1533: o motor passou a expor atr14 = Wilder (atr14Metodo) e atr14Regra = média simples da regra; versões antigas só traziam a regra em atr14. */
      if (ia.atr14Metodo === 'Wilder') { add(Ml, 'ATR14', ia.atr14, e3); add(Ml, SIM_ATR, ia.atr14Regra, e3); } else add(Ml, SIM_ATR, ok(ia.atr14Regra) ? ia.atr14Regra : ia.atr14, e3);
      add(Ml, 'RVOL', ia.volRel, e3); add(Ml, 'data de referência', e3.data_referencia);
      const ctxm = o.ctxMotor, tend = (ctxm && ctxm.tendencia) || null;
      const estr = tend ? tend.estrutura : o.tendenciaMotor;
      if (estr) proprias.push({ nome: tend && tend.metodo ? tend.metodo.replace(/^e/, 'E') : 'Estrutura de Livermore (ZigZag adaptativo)', modulo: Ml, valor: String(estr), metodo: 'últimos 2 topos e 2 fundos confirmados do ZigZag adaptativo (limiar por ATR); NÃO é a tendência diária central (fractal k=2) e não é comparada com ela', id: null });
      if (tend && tend.diaria_central) add(Ml, 'tendência D', TREND[tend.diaria_central], e3);
      const lf = ctxm && ctxm.porAgente && ctxm.porAgente.livermore && ctxm.porAgente.livermore.fib;
      if (lf && IC && lf.A && lf.B) {
        const dirN = lf.sentido === 'alta' ? 1 : -1, amp = lf.B.p - lf.A.p;
        const niv = [...lf.retracoes.map((x) => ({ tipo: 'retração', nivel: pctNome(x.k), razao: x.k, preco: x.preco })), ...lf.extensoes.map((x) => ({ tipo: 'extensão', nivel: pctNome(x.k), razao: x.k, preco: x.preco }))];
        const set = conjuntoDeModulo(IC, ticker, dirN, { t: lf.A.t, preco: lf.A.p }, { t: lf.B.t, preco: lf.B.p }, null, niv, 'últimos 2 pivôs do ZigZag adaptativo (Livermore)', 'zigzag_livermore');
        if (conjuntos.has(set.ancoras_id)) lerSet(set, Ml, e3);
        else proprias.push({ nome: 'Fibonacci do Livermore (últimos 2 pivôs do ZigZag adaptativo, ' + (lf.sentido) + ')', modulo: Ml, valor: 'A ' + fmt(lf.A.p) + ' (' + dataDe(lf.A.t) + ') → B ' + fmt(lf.B.p) + ' (' + dataDe(lf.B.t) + ')', metodo: 'conjunto ' + set.ancoras_id + ' com âncoras diferentes dos conjuntos centrais: metodologia própria, níveis não comparados; retrações ' + niv.filter((n) => n.tipo === 'retração').map((n) => n.nivel + '=' + fmt(n.preco)).join(', ') + '; extensões ' + niv.filter((n) => n.tipo === 'extensão').map((n) => n.nivel + '=' + fmt(n.preco)).join(', '), id: set.ancoras_id });
      }
    }
    /* snapshot do screener (dados do app, atualizados em outro momento) */
    const sn = o.snapshot;
    if (sn && typeof sn === 'object') {
      const Ms = MOD.screener, num2 = (x) => { const v = typeof x === 'string' ? Number(x.replace(',', '.')) : x; return ok(v) ? v : null; };
      const bruto = String(sn.tecnicos_em || sn.updated_at || sn.atualizado_em || ''), dt = bruto.slice(0, 10) || null;
      const e4 = dt ? { data_referencia: dt, referencia_instante: bruto.length > 10 ? bruto : dt } : {};
      const rsi = num2(sn.rsi_14);
      // v1652: o preço do snapshot é o preço único do app (o mesmo das outras telas), com o horário dele;
      // o preco_referencia da coleta só sem cotação.
      const D = (o && o.DADOS) || (root && root.DiarioDados) || null;
      let px = num2(sn.preco_referencia), ePx = e4;
      try {
        const q = D && typeof D.preco === 'function' ? D.preco(ticker, (pk && pk.mercado) || undefined) : null;
        if (q && ok(q.px) && q.px > 0) { px = q.px; ePx = q.at ? { data_referencia: String(q.at).slice(0, 10), referencia_instante: q.at } : e4; }
      } catch (e) { /* segue com o preço da coleta */ }
      if (px != null || rsi != null) modulosUsados.add(Ms);
      add(Ms, 'preço', px, ePx); add(Ms, 'IFR14', rsi, e4); if (dt) add(Ms, 'data de referência', dt, bruto.length > 10 ? { referencia_instante: bruto } : {});
    }
    return { leituras: L, tolerancias: tol, modulos: [...modulosUsados], tecnicoFib, proprias, semFonte, errosModulo, conjuntos: [...conjuntos.values()].map((g) => ({ ancoras_id: g.ancoras_id, rotulos: [...g.rotulos], modulos: [...g.modulos], A: g.A, B: g.B, C: g.C, central: g.central, fibCentral: g.fibCentral || null })) };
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
    const mt = montarLeituras(o), pk = o.pacote || {};
    /* v1533: datas viram SESSÕES do calendário de pregões; atraso em pregões; snapshot de fim de semana/feriado aponta para a última sessão fechada. */
    const vopt = { tolerancias: mt.tolerancias, mercado: pk.mercado || undefined, agora: o.agora !== undefined ? o.agora : pk.atualizado_em, verificarFonte: o.verificarFonte === true };
    let validacao = IC && mt.leituras.length ? IC.validar(mt.leituras, vopt) : { indicadores: {}, resumo: {}, tudo_confirmado: false };
    /* Um snapshot defasado não pode esconder divergência real entre módulos de mesma data. */
    if (IC && mt.leituras.some((l) => l.modulo === MOD.screener)) {
      const fresco = IC.validar(mt.leituras.filter((l) => l.modulo !== MOD.screener), vopt);
      for (const [k, g] of Object.entries(fresco.indicadores)) {
        const m = validacao.indicadores[k];
        if (g.status === 'DIVERGENTE' && m && m.status !== 'DIVERGENTE') {
          validacao.resumo[m.status]--; validacao.resumo['DIVERGENTE']++;
          validacao.indicadores[k] = Object.assign({}, m, { status: 'DIVERGENTE', explicacao: g.explicacao + ' Além disso: ' + m.explicacao });
        }
      }
      validacao.tudo_confirmado = false;
    }
    const mercado = pk.mercado || 'B3', agora = vopt.agora;
    const fr = (dataReferencia, origem, extra) => (IC && dataReferencia ? IC.frescor(Object.assign({ dataReferencia, agora, mercado, origem, ativo: o.ticker || pk.ativo }, extra || {})) : null);
    const sn = o.snapshot && typeof o.snapshot === 'object' ? o.snapshot : null, snRaw = sn ? String(sn.tecnicos_em || sn.updated_at || sn.atualizado_em || '') : '';
    return {
      versao: VERSAO, ticker: o.ticker || pk.ativo || '', leituras: mt.leituras, validacao, modulos: mt.modulos, tecnicoFib: mt.tecnicoFib || null,
      proprias: mt.proprias, conjuntos: mt.conjuntos, errosModulo: mt.errosModulo,
      frescor: { serie: pk.candle_referencia ? fr(pk.candle_referencia.data, 'serie', { parcial: !!pk.parcial && false }) : null, snapshot: snRaw ? fr(snRaw, 'snapshot') : null },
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
    f.push(linhaInd('ATR14 (Wilder)', pk.atr, 2)); if (pk.atr_simples && ok(pk.atr_simples.valor)) f.push('ATR14 (média simples · regra do Técnico) ' + fmt(pk.atr_simples.valor, 2) + ' — metodologia da regra de stops/limiares, NÃO é o ATR14 acima.');
    f.push(linhaInd('RVOL', pk.rvol, 2, pk.rvol.numerador != null ? fmt(pk.rvol.numerador, 0) + ' ÷ média de ' + (pk.rvol.janela ? pk.rvol.janela.n : 20) + ' barras anteriores ' + fmt(pk.rvol.denominador, 0) : ''));
    f.push(linhaInd('OBV', pk.obv, 0, 'acumulado desde ' + (pk.obv.inicio || 'N/D')));
    f.push(linhaInd('Volume negociado', { ...pk.volume, valor: pk.volume.negociado }, 0, 'financeiro ESTIMADO (volume × fechamento) ' + fmt(pk.volume.financeiro_estimado, 0)));
    if (pk.tendencias) f.push('Tendência diária (regra central: pivôs fractais k=2, candles fechados; pivôs usados: ' + (pk.tendencias.diaria.pivos_usados || []).map((p) => p.tipo + ' ' + fmt(p.preco) + ' em ' + p.data).join(', ') + '): ' + pk.tendencias.diaria.tendencia + '. Tendência (mesma regra por timeframe): diária ' + pk.tendencias.diaria.tendencia + ', semanal ' + pk.tendencias.semanal.tendencia + ', mensal ' + pk.tendencias.mensal.tendencia + '; ' + pk.tendencias.explicacao);
    else f.push('Tendência diária/semanal/mensal: histórico insuficiente para o cálculo.');
    const fb = pk.fibonacci;
    if (fb && fb.disponivel) {
      const an = fb.ancoras, ap = (x) => (x ? fmt(x.preco) + ' em ' + x.data + ' (' + x.base + ')' : 'ainda não definido');
      f.push('Fibonacci [' + fb.id + ' · método ' + fb.metodo + ' · âncoras ' + fb.ancoras_id + '] (' + fb.timeframe + ', perna de ' + fb.direcao + ', candle ' + fb.candle + '): A ' + ap(an.A) + '; B ' + ap(an.B) + '; C ' + ap(an.C) + '; ΔAB = |B−A| = ' + fmt(fb.amplitude) + '.');
      for (const n of fb.retracoes.filter((x) => [0.382, 0.5, 0.618].includes(x.razao))) f.push('Retração ' + n.nivel + ' = ' + fmt(n.preco) + ' [' + n.formula + ']');
    } else f.push('Fibonacci: não calculado' + (fb && fb.motivo ? ' — ' + fb.motivo : '') + '.');
    f.push('Assinatura da série ' + pk.assinatura + ' (fonte ' + (pk.fonte || 'N/D') + ', consultado em ' + (pk.atualizado_em || 'N/D') + ').');
    return f;
  }
  function fibonacciAnchors(pk) {
    const fb = pk && pk.fibonacci;
    if (!fb || !fb.disponivel) return { disponivel: false, motivo: (fb && fb.motivo) || 'Fibonacci não calculado.' };
    const an = fb.ancoras, p = (x) => (x ? { data: x.data, preco: x.preco, base: x.base, candle_id: x.candle_id } : null);
    return { disponivel: true, id: fb.id, ancoras_id: fb.ancoras_id, metodo: fb.metodo, convencao_extensao: fb.convencao_extensao, direcao: fb.direcao, timeframe: fb.timeframe, candle: fb.candle, ancoras: { A: p(an.A), B: p(an.B), C: p(an.C) }, amplitude: fb.amplitude, estado: fb.estado,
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
    ['ATR14', 'ATR14 (Wilder)', (v) => fmt(v, 2), 'ATR de Wilder, 14 períodos, candles fechados (definição central; exibição com 2 casas)'],
    [SIM_ATR, SIM_ATR, (v) => fmt(v, 2), 'média simples dos 14 últimos TR — metodologia da REGRA do Técnico/Livermore (stops e limiares); comparada só com ela mesma'],
    ['tendência D', 'Tendência diária', (v) => TREND_TXT[v] || String(v), 'regra central: pivôs fractais k=2 em candles diários fechados, HH+HL = alta, LH+LL = baixa, resto lateral'],
    ['tendência S', 'Tendência semanal', (v) => TREND_TXT[v] || String(v), 'mesma regra central (pivôs fractais k=2) em candles semanais fechados'],
    ['tendência M', 'Tendência mensal', (v) => TREND_TXT[v] || String(v), 'mesma regra central (pivôs fractais k=2) em candles mensais fechados'],
    ['data de referência', 'Data de referência', (v) => String(v), 'data do último candle fechado de cada módulo']
  ];
  /* Causa de cada NÃO VERIFICÁVEL: ausência de fonte | falta de histórico | falta de metadados | falha de comparação | divergência de metodologia | erro de implementação. */
  function causaNV(g, ind, conf) {
    const erro = (conf.errosModulo || [])[0];
    if (!g) {
      if (erro) return { causa: 'erro de implementação', detalhe: 'o módulo ' + erro.modulo + ' falhou ao responder (' + erro.erro + ').' };
      if (/^tend/.test(ind)) return { causa: 'falta de histórico', detalhe: 'histórico diário insuficiente para a tendência (mínimo de 60 barras).' };
      return { causa: 'ausência de fonte', detalhe: 'nenhum módulo publicou este dado nesta série.' };
    }
    const mods = [...new Set(g.leituras.map((l) => l.modulo))], tfs = new Set(g.leituras.map((l) => String(l.timeframe || '')));
    if (mods.length < 2) {
      if (/^Fib .* extensão /.test(ind)) return { causa: 'ausência de fonte', detalhe: 'só ' + mods[0] + ' publica a extensão desta perna: o tecnico-engine publica extensões apenas da perna macro (segments[0]), então a perna operacional não tem segunda fonte (não é divergência).' };
      if (/^Fib .* projeção /.test(ind)) return { causa: 'ausência de fonte', detalhe: 'só ' + mods[0] + ' publica a projeção desta perna.' };
      if (/^(ATR14|IFR14|MM\d+|preço|tendência)/.test(ind)) return { causa: 'falta de metadados', detalhe: 'só ' + mods[0] + ' informou este dado com método e data de referência.' };
      return { causa: 'ausência de fonte', detalhe: 'só ' + mods[0] + ' publica este dado; não há segunda fonte para conferir.' };
    }
    if (tfs.size > 1) return { causa: 'divergência de metodologia', detalhe: 'timeframes diferentes entre módulos (' + [...tfs].join(', ') + ').' };
    return { causa: 'falha de comparação', detalhe: 'menos de duas leituras numéricas comparáveis.' };
  }
  function auditar(o) {
    const conf = o.conferencia || conferir(o), val = conf.validacao || { indicadores: {}, resumo: {} }, pk = o.pacote || {}, tk = conf.ticker;
    const itens = [];
    const grupo = (ind) => val.indicadores[tk + ' · ' + ind] || null;
    const item = (ind, rotulo, f, metodo, fixo) => {
      const g = grupo(ind);
      if (!g) { const nv = causaNV(null, ind, conf); itens.push({ indicador: ind, dado: rotulo, valor: 'N/D', fonte: 'nenhum módulo respondeu', metodologia: metodo, status: 'NÃO VERIFICÁVEL', explicacao: 'Dado não disponível nesta série: ' + nv.detalhe, divergencias: [], leituras: [], causa: nv.causa, causa_detalhe: nv.detalhe }); return; }
      const central = g.leituras.find((l) => l.modulo === MOD.central) || g.leituras[0];
      const diverg = (g.status === 'DIVERGENTE' || g.status === 'DADO DESATUALIZADO' || g.status === 'DADO PARCIAL' ? g.leituras : []).map((l) => l.modulo + ' = ' + (ok(l.valor) ? f(l.valor) : String(l.valor)) + (l.data_referencia ? ' (ref. ' + l.data_referencia + ')' : '') + (l.candle ? ' · candle ' + l.candle : ''));
      const tend = /^tend/.test(ind), expl = tend ? (g.status === 'CONFIRMADO' ? 'Módulos concordam (mesma regra, mesma série fechada): ' : g.status === 'NÃO VERIFICÁVEL' ? 'Só uma leitura: ' : 'Leituras: ') + g.leituras.map((l) => l.modulo + ' = ' + f(l.valor)).join('; ') + '.' : g.explicacao;
      const nv = g.status === 'NÃO VERIFICÁVEL' ? causaNV(g, ind, conf) : null;
      itens.push(Object.assign({ indicador: ind, dado: rotulo, valor: fixo ? fixo : (ok(central.valor) ? f(central.valor) : String(central.valor)), fonte: [...new Set(g.leituras.map((l) => l.modulo))].join('; '), metodologia: metodo, status: g.status, explicacao: nv ? expl + ' Causa: ' + nv.causa + ' — ' + nv.detalhe : expl, divergencias: diverg, leituras: g.leituras }, nv ? { causa: nv.causa, causa_detalhe: nv.detalhe } : {}));
    };
    for (const [ind, rot, f, metodo] of DADOS) item(ind, rot, f, metodo);
    const conjs = (conf.conjuntos || []).filter((g) => g.central && g.fibCentral);
    for (const g of conjs) {
      const f = g.fibCentral, rotuloSet = 'Fibonacci [' + g.rotulos.join(' = ') + ' · ' + g.ancoras_id + ']', pre = 'Fib ' + g.ancoras_id + ' ';
      const ap = (x, b) => (x ? fmt(x.preco) + ' em ' + x.data + ' (' + x.base + '; candle ' + x.candle_id + ')' : 'não definido');
      item(pre + 'âncora A', rotuloSet + ' · âncora A', (v) => fmt(v, 2), 'pavio confirmado por 2 barras fechadas (A→B ' + f.direcao + ')', ap(f.ancoras.A));
      item(pre + 'âncora B', rotuloSet + ' · âncora B', (v) => fmt(v, 2), 'pavio confirmado por 2 barras fechadas', ap(f.ancoras.B));
      if (f.ancoras.C) item(pre + 'âncora C', rotuloSet + ' · âncora C', (v) => fmt(v, 2), 'extremo da correção após B', ap(f.ancoras.C));
      const comProj = g.rotulos.some((x) => /recente/.test(x));
      for (const n of [...f.retracoes, ...f.extensoes, ...(comProj ? f.projecoes : [])]) item(pre + n.tipo + ' ' + n.nivel, rotuloSet + ' · ' + n.tipo + ' ' + n.nivel, (v) => fmt(v, 2), n.formula);
    }
    if (!conjs.length) itens.push({ indicador: 'Fibonacci', dado: 'Fibonacci', valor: 'não calculado', fonte: MOD.central, metodologia: 'perna A→B nos pavios', status: 'NÃO VERIFICÁVEL', explicacao: (pk.fibonacci && pk.fibonacci.motivo) || 'Sem perna A→B confirmada.', divergencias: [], leituras: [], causa: /Hist[óo]rico insuficiente/i.test((pk.fibonacci && pk.fibonacci.motivo) || '') ? 'falta de histórico' : 'ausência de fonte', causa_detalhe: (pk.fibonacci && pk.fibonacci.motivo) || 'Sem perna A→B confirmada.' });
    const resumo = {}; for (const s of ST) resumo[s] = itens.filter((i) => i.status === s).length;
    const naoVerificaveis = itens.filter((i) => i.status === 'NÃO VERIFICÁVEL').map((i) => i.dado + ' [' + (i.causa || 'sem classificação') + ']: ' + (i.causa_detalhe || i.explicacao));
    const fs = conf.frescor || {};
    const limitacoes = uniq([
      'Os módulos tecnico-engine e motor do Livermore foram alimentados com a MESMA série de candles fechados: a conferência valida o cálculo de cada módulo, não a fonte dos candles.',
      conf.referencia.parcial ? 'O candle do dia ainda estava aberto (' + conf.referencia.data_referencia + ' é o último fechado): indicadores usam só candles fechados; o último preço é parcial e não comparável.' : '',
      fs.serie ? 'Frescor da série: ' + fs.serie.explicacao + ' (' + fs.serie.calendario + ').' : '',
      fs.snapshot ? 'Frescor do snapshot do screener: ' + fs.snapshot.explicacao : '',
      'Volume financeiro é estimado (volume × fechamento) em todos os módulos: a conferência valida a conta, não o financeiro oficial da bolsa, que não está disponível no aparelho.',
      'O snapshot do screener é um instantâneo de outro horário; seu timeframe foi assumido como diário e a data usada é "tecnicos_em"/"updated_at" (instante convertido na última sessão fechada daquele momento).',
      !pk.tendencias ? 'Tendências D/S/M exigem ao menos 60 barras diárias.' : '',
      'Valor citado pelo usuário é tratado como leitura de origem desconhecida (timeframe assumido diário).',
      (conf.errosModulo || []).length ? 'Módulo(s) com erro de execução (leitura ausente, não é divergência): ' + conf.errosModulo.map((e) => e.modulo + ' — ' + e.erro).join('; ') : '',
      conf.modulos.length < 2 ? 'Menos de dois módulos responderam: quase nada pôde ser conferido.' : ''
    ]);
    return { versao: VERSAO, ticker: tk, referencia: conf.referencia, modulos: conf.modulos, resumo, itens, usuario: conf.usuario, naoVerificaveis, limitacoes, metodologiasProprias: conf.proprias || [], conjuntosFibonacci: conjs.map((g) => ({ ancoras_id: g.ancoras_id, id: g.fibCentral.id, metodos: g.rotulos, modulos: g.modulos, A: g.A, B: g.B, C: g.C })), frescor: fs, nenhumRelatorio: true, nenhumaIA: true };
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
      (i.causa ? '<div><dt>Causa do NÃO VERIFICÁVEL</dt><dd>' + E(i.causa) + ': ' + E(i.causa_detalhe || '') + '</dd></div>' : '') +
      '<div><dt>Divergências</dt><dd class="lv1531-num">' + (i.divergencias.length ? '<ul class="eco-ul">' + i.divergencias.map((d) => '<li>' + E(d) + '</li>').join('') + '</ul>' : 'nenhuma informada') + '</dd></div>' +
      '</dl></article>').join('');
    const prop = (a.metodologiasProprias || []).length ? '<h4>Metodologias próprias (informativas, não comparadas entre si)</h4><ul class="eco-ul">' + a.metodologiasProprias.map((x) => '<li><b>' + E(x.nome) + '</b> — ' + E(x.modulo) + ' = ' + E(x.valor) + '. ' + E(x.metodo) + '</li>').join('') + '</ul>' : '';
    const cjs = (a.conjuntosFibonacci || []).length ? '<h4>Conjuntos de Fibonacci</h4><ul class="eco-ul">' + a.conjuntosFibonacci.map((x) => '<li><b>' + E(x.id) + '</b> (âncoras ' + E(x.ancoras_id) + ') · ' + E(x.metodos.join(' = ')) + ' · A ' + E(fmt(x.A.preco)) + ' (' + E(dataDe(x.A.t)) + ') → B ' + E(fmt(x.B.preco)) + ' (' + E(dataDe(x.B.t)) + ') · lidos por: ' + E(x.modulos.join('; ')) + '</li>').join('') + '</ul>' : '';
    const nv = '<h4>Dados não verificáveis</h4>' + (a.naoVerificaveis.length ? '<ul class="eco-ul">' + a.naoVerificaveis.map((x) => '<li>' + E(x) + '</li>').join('') + '</ul>' : '<p class="sm">Nenhum.</p>');
    const lim = '<h4>Limitações</h4><ul class="eco-ul">' + a.limitacoes.map((x) => '<li>' + E(x) + '</li>').join('') + '</ul>';
    return cab + usuario + cjs + '<div class="lv1531-lista">' + itens + '</div>' + prop + nv + lim + '</section>';
  }
  function blocoHtml(r, E) {
    if (!r || typeof r !== 'object') return '';
    if (r.auditoria_v1531) return auditoriaHtml(r.auditoria_v1531, E);
    if (r.validacao_v1531) return conferenciaHtml(r.validacao_v1531, E);
    return '';
  }

  return Object.freeze({ VERSAO, MOD, ST, detectarAuditoria, extrairValores, candlesFechados, montarLeituras, conferir, validacaoCompacta, avisoCritico, fatosCentrais, fibonacciAnchors, respostaLivermore, auditar, respostaAuditoria, conferenciaHtml, auditoriaHtml, blocoHtml });
});
