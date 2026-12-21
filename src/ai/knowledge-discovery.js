/* Knowledge Brain — Knowledge Discovery (Fase E)
 * Identifica lacunas reais de cobertura e perguntas sem evidência,
 * gerando recomendações honestas e auditáveis (zero URLs/fontes inventadas).
 * Materiais pagos/privados exigem aprovação explícita do usuário.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioKnowledgeDiscovery = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (w) {
  'use strict';

  const VERSAO = 'kd-e1.0';

  // Bibliografia canônica já referenciada pelo próprio app (Apimec CT1 / Financial Academy).
  // Nenhuma URL é inventada; fontes externas só carregam URL quando explicitamente informadas.
  const REFERENCIAS_CANONICAS = Object.freeze({
    Analise_Tecnica: [
      { titulo: 'Technical Analysis of the Financial Markets', autor: 'John Murphy', tipo: 'livro', motivo: 'Bibliografia oficial Apimec CT1 para tendência, médias e padrões clássicos.' },
      { titulo: 'Análise Técnica dos Mercados Financeiros', autor: 'Flávio Lemos', tipo: 'livro', motivo: 'Referência em português usada na preparação CNPI-T.' },
    ],
    Fibonaccing: [
      { titulo: 'Technical Analysis Explained', autor: 'Martin Pring', tipo: 'livro', motivo: 'Base metodológica de momentum, ciclos e estrutura de preços.' },
    ],
    Price_Action: [
      { titulo: 'Technical Analysis of Stock Trends', autor: 'Edwards & Magee', tipo: 'livro', motivo: 'Obra clássica sobre pivôs, rompimentos e formações gráficas.' },
    ],
    Fundamentalista: [
      { titulo: 'The Intelligent Investor', autor: 'Benjamin Graham', tipo: 'livro', motivo: 'Fundamento de valor intrínseco e margem de segurança.' },
      { titulo: '7 Powers: The Foundations of Business Strategy', autor: 'Hamilton Helmer', tipo: 'livro', motivo: 'Referência do especialista Helmer para vantagens competitivas.' },
    ],
    Fatos_Relevantes_Macro: [
      { titulo: 'Atas do Copom (BCB)', autor: 'Banco Central do Brasil', tipo: 'oficial', motivo: 'Fonte primária oficial de política monetária no Brasil.', url: 'https://www.bcb.gov.br/publicacoes/atascopom' },
      { titulo: 'Comunicados do FOMC (Federal Reserve)', autor: 'Federal Reserve', tipo: 'oficial', motivo: 'Fonte primária oficial de juros dos EUA.', url: 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm' },
    ],
    Gestao_Risco: [
      { titulo: 'Super Trader', autor: 'Van K. Tharp', tipo: 'livro', motivo: 'Base de gestão de risco, expectância e dimensionamento de posição.' },
    ],
    Opcoes: [
      { titulo: 'Options, Futures, and Other Derivatives', autor: 'John C. Hull', tipo: 'livro', motivo: 'Referência base de derivativos, volatilidade implícita e gregas.' },
    ],
    Economia: [
      { titulo: 'Principles for Navigating Big Debt Crises', autor: 'Ray Dalio', tipo: 'livro', motivo: 'Estrutura de ciclos de dívida, crédito e política monetária.' },
    ],
  });

  const engine = () => w.DiarioKnowledgeEngine || (typeof require === 'function' ? require('./knowledge-engine.js') : null);

  function analisarLacunas(docs, atividade = [], opts = {}) {
    const E = engine();
    if (!E) return { cobertura: null, lacunasDisciplina: [], lacunasPerguntas: [], recomendacoes: [] };

    const cov = E.computeCoverage(docs || [], opts.disciplinas);
    const lacunasDisciplina = (cov.lacunas || []).map((l) => ({
      ...l,
      fonte: 'cobertura_real',
    }));

    // Detecta perguntas recorrentes sem evidência na biblioteca (resultado === 'lacuna').
    const gapCounts = new Map();
    for (const act of atividade || []) {
      if (act?.resultado !== 'lacuna') continue;
      const k = String(act.agente || 'agente') + '|' + String(act.pergunta || '').trim().toLowerCase().slice(0, 80);
      const prev = gapCounts.get(k) || { agente: act.agente, pergunta: act.pergunta, vezes: 0 };
      prev.vezes++;
      gapCounts.set(k, prev);
    }
    const lacunasPerguntas = [...gapCounts.values()]
      .sort((a, b) => b.vezes - a.vezes)
      .slice(0, 15)
      .map((x) => ({ ...x, prioridade: x.vezes >= 2 ? 'alta' : 'media', tipo: 'pergunta_sem_evidencia' }));

    // Gera recomendações honestas com base apenas em lacunas reais e na bibliografia canônica.
    const existentes = new Set((opts.recomendacoesExistentes || []).map((r) => String(r.titulo || '').toLowerCase()));
    const recomendacoes = [];
    for (const lac of lacunasDisciplina) {
      const cands = REFERENCIAS_CANONICAS[lac.categoria] || [];
      for (const ref of cands) {
        if (existentes.has(ref.titulo.toLowerCase())) continue;
        existentes.add(ref.titulo.toLowerCase());
        recomendacoes.push({
          titulo: ref.titulo,
          autor: ref.autor,
          tipo: ref.tipo,
          categoria: lac.categoria,
          url: ref.url || '',
          prioridade: lac.prioridade,
          agentes: agentesDaCategoria(lac.categoria),
          justificativa: `${lac.motivo} ${ref.motivo}`,
          requerAprovacao: ref.tipo !== 'oficial',
        });
      }
    }

    return { cobertura: cov, lacunasDisciplina, lacunasPerguntas, recomendacoes };
  }

  function agentesDaCategoria(cat) {
    const mapa = {
      Analise_Tecnica: ['livermore', 'tecnico', 'aurea'],
      Fibonaccing: ['livermore', 'tecnico'],
      Price_Action: ['livermore', 'tecnico', 'antitilt'],
      Fundamentalista: ['graham', 'helmer', 'munger', 'research'],
      Fatos_Relevantes_Macro: ['schwartz', 'dalio', 'macro', 'aurea'],
      Gestao_Risco: ['munger', 'markowitz', 'antitilt', 'aurea'],
      Opcoes: ['opcoes', 'quant', 'markowitz'],
      Economia: ['dalio', 'schwartz', 'dow', 'professor_aurea'],
    };
    return mapa[cat] || ['aurea', 'dow'];
  }

  /** Sincroniza novas recomendações na Knowledge Central sem aprovar automaticamente. */
  function descobrirESugerir(docs, atividade = [], centralUI = null) {
    const ui = centralUI || w.DiarioKnowledgeCentralUI || null;
    const existentes = ui?.listarRecomendacoes?.() || [];
    const rel = analisarLacunas(docs, atividade, { recomendacoesExistentes: existentes });
    const criadas = [];
    if (ui?.addRecomendacao) {
      for (const rec of rel.recomendacoes) {
        const saved = ui.addRecomendacao(rec);
        if (saved) criadas.push(saved);
      }
    }
    return { ...rel, criadas };
  }

  return Object.freeze({
    VERSAO,
    REFERENCIAS_CANONICAS,
    analisarLacunas,
    agentesDaCategoria,
    descobrirESugerir,
  });
});
