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
      if (!q || w.DiarioMeusTrades?.interpretar?.(q) || !detectar(q, opt)) return original.apply(this, arguments);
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
