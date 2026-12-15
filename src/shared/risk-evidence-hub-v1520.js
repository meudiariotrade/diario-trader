/* v1520 — Hub Central de Evidências, Risco Unificado, Confluência Transversal e Registro de Estratégias.
 * Conecta Fundamento + Técnico + Macro + Risco (Trades, Carteira e Opções) sem alterar a identidade dos módulos. */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.DiarioEvidenciaEnvelope = api.EvidenciaEnvelope;
  root.DiarioRiskHub = api.RiskHub;
  root.DiarioConfluenciaMaster = api.ConfluenciaMaster;
  root.DiarioEstrategiasCatalogo = api.EstrategiasCatalogo;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';

  const fin = (v) => (v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);

  /* ==================== 1. ENVELOPE PADRÃO DE EVIDÊNCIA ==================== */
  const EvidenciaEnvelope = Object.freeze({
    criar({ valor = null, fonte = 'Não informada', coletadoEm = null, competencia = null, tipo = 'real', coberturaPct = null, camposPresentes = null, camposEsperados = null, limitacoes = [] } = {}) {
      const cp = fin(camposPresentes), ce = fin(camposEsperados);
      const cobCalc = (ce != null && ce > 0 && cp != null) ? Math.max(0, Math.min(100, Math.round((cp / ce) * 100))) : null;
      const cob = fin(coberturaPct) != null ? fin(coberturaPct) : cobCalc;
      const temValor = (valor !== null && valor !== undefined && valor !== '') || (cp != null && cp > 0);
      const tipoFinal = temValor ? tipo : 'indisponivel';
      const confianca = !temValor || (cob != null && cob < 50) ? 'baixa' : (cob != null && cob < 75) || tipoFinal !== 'real' ? 'media' : 'alta';
      return {
        valor: temValor ? valor : null,
        fonte: String(fonte || 'Não informada'),
        coletadoEm: coletadoEm || new Date().toISOString().slice(0, 10),
        competencia: competencia || null,
        tipo: tipoFinal,
        coberturaPct: cob,
        confianca,
        limitacoes: Array.isArray(limitacoes) ? limitacoes.filter(Boolean) : [],
      };
    },
  });

  /* ==================== 2. MOTOR CENTRAL DE RISCO ==================== */
  const LIMITES_CANONICOS = Object.freeze({
    ativo: 20,       // % máximo saudável por ativo (Markowitz / Rebalanceamento / Risco)
    top3: 60,        // % máximo nas 3 maiores posições
    setor: 35,       // % máximo por setor
    corrAlta: 0.70,  // correlação a partir da qual dois ativos andam juntos
    liquidezDias: 1, // dias máximos para zerar posição sem impacto excessivo
  });

  function estadoTotal(deps = {}) {
    const limites = { ...LIMITES_CANONICOS, ...(deps.limites || {}) };
    const orc = deps.orcamento || (typeof w.DiarioOrcamentoRisco?.estado === 'function' ? w.DiarioOrcamentoRisco.estado() : null) || null;
    const rc = deps.riscoCarteira || (typeof w.DiarioRiscoCarteira?.ultimo === 'function' ? w.DiarioRiscoCarteira.ultimo() : null) || null;
    const opcoesGregas = deps.opcoesGregas || null;

    const alertas = [];
    let fatorMao = 1;

    if (orc) {
      if (typeof orc.fator === 'number') {
        fatorMao = Math.min(fatorMao, orc.fator);
        if (orc.motivo && orc.fator < 1) alertas.push(`Orçamento (D/S/M): ${orc.motivo}`);
      }
      if (orc.bloqueado) {
        fatorMao = 0;
        if (!alertas.some((a) => a.includes('Orçamento'))) alertas.push('Orçamento (D/S/M): limite de perda atingido — novas entradas bloqueadas.');
      }
      const camadas = Array.isArray(orc.camadas) ? orc.camadas : [];
      for (const cam of camadas) {
        if (cam?.lim > 0 && cam.usoPct >= 80) {
          alertas.push(`Orçamento ${cam.nome}: ${Math.round(cam.usoPct)}% do limite utilizado.`);
        }
      }
    }
    if (Array.isArray(rc?.alertas)) {
      for (const a of rc.alertas) if (a?.texto) alertas.push(`Carteira: ${a.texto}`);
    }
    if (opcoesGregas && fin(opcoesGregas.d) != null && Math.abs(opcoesGregas.d) >= 50) {
      alertas.push(`Opções: Delta líquido agregado elevado (${opcoesGregas.d.toFixed(1)}).`);
    }

    const status = fatorMao === 0 ? 'bloqueado' : (fatorMao < 1 || alertas.length >= 2) ? 'cautela' : 'normal';
    return {
      versao: 'v1520',
      limites,
      status,
      fatorMao,
      orcamento: orc,
      carteira: rc,
      opcoesGregas,
      alertas,
    };
  }

  const RiskHub = Object.freeze({
    VERSAO: 'v1520',
    LIMITES: LIMITES_CANONICOS,
    estadoTotal,
  });

  /* ==================== 3. CONFLUÊNCIA TRANSVERSAL (FUND + TEC + MACRO + RISCO) ==================== */
  function avaliar(ticker, deps = {}) {
    const tk = String(ticker || '').trim().toUpperCase();
    const av = deps.av || (typeof w.DiarioAnalisesPlus?.avaliarAtivo === 'function' ? w.DiarioAnalisesPlus.avaliarAtivo(tk) : null);
    const termSnap = typeof w.DiarioTerminalSnapshot?.peek === 'function' ? w.DiarioTerminalSnapshot.peek() : null;
    const macro = deps.macro || (typeof w.DiarioMacroContext?.snapshot === 'function' ? w.DiarioMacroContext.snapshot() : null) || (termSnap ? { regime: termSnap.sentimento?.b3?.valor <= 25 ? 'defensivo' : 'neutro', estressePts: termSnap.fiscal?.score?.valor, coberturaPct: termSnap.qualidade?.coberturaPct, confianca: termSnap.qualidade?.confianca, snapshot: termSnap.resumoCompacto?.() } : null);
    const risco = deps.risco || estadoTotal(deps.riscoDeps || {});

    const pilares = [];
    const divergencias = [];
    const limitacoes = [];

    // Pilar 1: Fundamento (0-100)
    let scoreFund = null;
    if (av && av.graham && av.graham.veredito !== 'Sem dados') {
      const notaBase = fin(av.nota) != null ? Math.min(100, Math.max(0, (av.nota / 4) * 100)) : null;
      const verBase = av.graham.veredito === 'Favorável' ? 78 : av.graham.veredito === 'Neutro' ? 52 : 25;
      scoreFund = notaBase != null ? Math.round(notaBase * 0.65 + verBase * 0.35) : verBase;
      pilares.push({ id: 'fundamento', nome: 'Fundamento', score: scoreFund, sinal: av.graham.veredito });
    } else {
      limitacoes.push('Sem base fundamentalista carregada para o ativo.');
    }

    // Pilar 2: Técnico (0-100)
    let scoreTec = null;
    if (av && av.livermore && av.livermore.veredito !== 'Sem dados') {
      scoreTec = av.livermore.veredito === 'Favorável' ? 80 : av.livermore.veredito === 'Neutro' ? 52 : 24;
      pilares.push({ id: 'tecnico', nome: 'Técnico', score: scoreTec, sinal: av.livermore.veredito });
    } else {
      limitacoes.push('Sem leitura técnica (tendência/momentum) para o ativo.');
    }

    // Pilar 3: Macro (0-100)
    let scoreMacro = null;
    if (macro && macro.coberturaPct >= 25) {
      scoreMacro = macro.regime === 'Risk-On (Expansão)' ? 80
        : macro.regime === 'Neutro / Seletivo' ? 60
        : macro.regime === 'Cautela / Aperto' ? 38 : 20;
      pilares.push({ id: 'macro', nome: 'Macro', score: scoreMacro, sinal: macro.regime });
    } else {
      limitacoes.push('Contexto macro com cobertura insuficiente nesta sessão.');
    }

    // Pilar 4: Risco (0-100)
    const scoreRisco = risco.status === 'normal' ? 80 : risco.status === 'cautela' ? 48 : 15;
    pilares.push({ id: 'risco', nome: 'Risco', score: scoreRisco, sinal: risco.status });

    // Detecção explícita de divergências
    if (scoreFund != null && scoreTec != null && Math.abs(scoreFund - scoreTec) >= 35) {
      divergencias.push(
        scoreFund > scoreTec
          ? 'Fundamento forte, mas tendência técnica desfavorável (risco de entrada prematura).'
          : 'Momento técnico positivo sem sustentação equivalente nos fundamentos.'
      );
    }
    if (scoreFund != null && scoreFund >= 65 && scoreMacro != null && scoreMacro <= 38) {
      divergencias.push(`Qualidade do ativo boa, porém regime macro em ${macro.regime} exige margem de segurança extra.`);
    }
    if (risco.status === 'bloqueado') {
      divergencias.push('Orçamento de risco atingido: novas entradas vetadas pelo Motor de Risco.');
    }

    const validos = pilares.filter((p) => p.score != null);
    const scoreTotal = validos.length ? Math.round(validos.reduce((s, p) => s + p.score, 0) / validos.length) : null;
    const coberturaPct = Math.round((validos.length / 4) * 100);
    const confianca = coberturaPct < 50 ? 'baixa' : (coberturaPct < 75 || divergencias.length >= 2) ? 'media' : 'alta';

    const leitura = risco.status === 'bloqueado'
      ? 'Vetado pelo Motor de Risco'
      : scoreTotal == null ? 'Dados insuficientes'
      : scoreTotal >= 70 && !divergencias.length ? 'Alta confluência favorável'
      : scoreTotal >= 55 ? 'Confluência moderada (atenção às divergências)'
      : 'Baixa confluência / modo defensivo';

    return {
      ticker: tk,
      scoreTotal,
      coberturaPct,
      confianca,
      leitura,
      pilares,
      divergencias,
      limitacoes,
    };
  }

  const ConfluenciaMaster = Object.freeze({ VERSAO: 'v1520', avaliar });

  /* ==================== 4. REGISTRO CANÔNICO DE ESTRATÉGIAS ==================== */
  function listarEstrategias() {
    const bib = (typeof w.DiarioEstrategiasBiblioteca?.list === 'function' ? w.DiarioEstrategiasBiblioteca.list() : []) || [];
    const lab = (w.DiarioLaboratorio?.ESTRATEGIAS || w.DiarioLaboratorioEstrategias?.ESTRATEGIAS || []);
    const out = [];
    for (const s of bib) {
      out.push({ id: `bib:${s.id}`, nome: s.nome, autor: s.autor || 'Diário de Trader', area: 'Research → Técnico (Biblioteca)', validacaoOOS: ['pisani', 'minervini', 'fibo'].includes(s.id) });
    }
    for (const s of lab) {
      out.push({ id: `lab:${s.id}`, nome: s.nome, autor: s.familia || 'Laboratório', area: 'Research → Laboratório', validacaoOOS: true });
    }
    for (const [id, nome] of [['cruzamento_mm', 'Cruzamento MM 9×21'], ['rsi_reversao', 'RSI 14 Reversão'], ['rompimento_20', 'Rompimento 20p'], ['pullback_mm20', 'Pullback MM20']]) {
      out.push({ id: `ql:${id}`, nome, autor: 'Quant Lab', area: 'Research → Quant Lab', validacaoOOS: true });
    }
    for (const [id, nome] of [['bazin', 'Bazin Clássico'], ['bazinDinamico', 'Bazin Dinâmico (3–5a)'], ['proprio', 'Novo Bazin / Próprio'], ['graham', 'Número de Graham']]) {
      out.push({ id: `val:${id}`, nome, autor: 'Valuation BR', area: 'Research → Rankings & Ficha', validacaoOOS: true });
    }
    return out;
  }

  const EstrategiasCatalogo = Object.freeze({ VERSAO: 'v1520', listar: listarEstrategias });

  return { EvidenciaEnvelope, RiskHub, ConfluenciaMaster, EstrategiasCatalogo };
});
