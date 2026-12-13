/* v1520 — Catálogo Canônico dos 8 Especialistas do Conselho IA.
 * Fonte única compartilhada por analises.js, aurea-investigacao-v1407.js e cerebro-ia.js.
 * Preserva integralmente a identidade e metodologia independente de cada especialista.
 * v1524: o catálogo substitui o objeto CONSELHO de analises.js, então cada entrada precisa de tudo que a tela usa:
 * cmd aceito pelo Conselho (comando do motor ou @helmer/@dalio, que vão para a Áurea), cta (texto do botão) e
 * tema (assunto do briefing do Cérebro). Sem isso o botão ficava sem nome e Munger/Schwartz abriam com comando inválido. */
;(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.DiarioConselhoCatalogo = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const LISTA = Object.freeze([
    Object.freeze({
      id: 'graham', mono: 'G', nome: 'Graham', papel: 'Analista Fundamentalista',
      titulo: 'Graham — Dossiê de Empresas',
      sub: 'Balanços, valuation e margem de segurança.',
      foco: 'valuation margem segurança lucro caixa dívida ROIC balanço',
      cmd: 'ANALISE PETR4',
      cta: 'Consultar Graham',
      tema: 'valuation margem de segurança balanço dividendos preço justo Graham',
    }),
    Object.freeze({
      id: 'helmer', mono: 'H', nome: 'Helmer', papel: 'Estratégia · 7 Powers',
      titulo: 'Helmer — 7 Powers & Vantagem Competitiva',
      sub: 'Framework 7 Powers de Hamilton Helmer: economias de escala, rede, contra-posicionamento, custos de troca, marca, recurso escasso e processo.',
      foco: 'vantagem competitiva barreira benefício escala rede marca custos troca',
      cmd: '@helmer Analise os 7 Powers de WEGE3',
      cta: 'Consultar Helmer',
      tema: 'Hamilton Helmer 7 Powers vantagem competitiva fosso moat economias de escala efeito de rede custos de troca contraposicionamento marca recurso exclusivo poder de processo',
    }),
    Object.freeze({
      id: 'livermore', mono: 'L', nome: 'Livermore', papel: 'Estrategista Técnico',
      titulo: 'Livermore — Leitura Técnica & Fear-Setting',
      sub: 'Tendência, médias móveis, momentum, volume, pivôs e plano de invalidação.',
      foco: 'tendência pivôs topos fundos rompimento volume Fibonacci Dow Elliott stop',
      cmd: 'TÉCNICO PETR4',
      cta: 'Consultar Livermore',
      tema: 'análise técnica tendência média móvel 200 RSI momentum rompimento suporte resistência stop gestão de risco',
    }),
    Object.freeze({
      id: 'munger', mono: 'M', nome: 'Munger', papel: 'Crítico de Teses',
      titulo: 'Munger — Advogado do Diabo & Fear-Setting',
      sub: 'Inversão, vieses, negação otimista e riscos que podem quebrar a tese.',
      foco: 'inversão vieses disciplina risco decisões medo erro',
      cmd: 'ANALISE PETR4',
      cta: 'Testar com Munger',
      tema: 'modelos mentais riscos ocultos margem de segurança crítica de tese Munger fear setting',
    }),
    Object.freeze({
      id: 'markowitz', mono: 'Mk', nome: 'Markowitz', papel: 'Gestor de Portfólio',
      titulo: 'Markowitz — Diagnóstico da Carteira',
      sub: 'Risco, correlação, concentração setorial e alocação eficiente.',
      foco: 'carteira diversificação correlação alocação risco rebalanceamento',
      cmd: 'CARTEIRA',
      cta: 'Consultar Markowitz',
      tema: 'alocação de carteira diversificação risco correlação Markowitz',
    }),
    Object.freeze({
      id: 'schwartz', mono: 'S', nome: 'Schwartz', papel: 'Economista Macro',
      titulo: 'Schwartz — Cenário & Agenda',
      sub: 'Juros, inflação, liquidez, câmbio e decisões de política monetária.',
      foco: 'política monetária juros inflação emprego liquidez câmbio',
      cmd: 'AGENDA',
      cta: 'Consultar Schwartz',
      tema: 'política monetária juros inflação bancos centrais cenário macroeconômico',
    }),
    Object.freeze({
      id: 'dalio', mono: 'Da', nome: 'Dalio', papel: 'Geopolítica & Dívida',
      titulo: 'Dalio — Geopolítica, Macro/Micro & Dívida Pública',
      sub: 'Grandes ciclos de dívida pública, crescimento, juros reais e geopolítica.',
      foco: 'ciclos dívida pública geopolítica crescimento juros fiscal',
      cmd: '@dalio Como o ciclo de dívida e juros afeta Brasil e EUA hoje?',
      cta: 'Consultar Dalio',
      tema: 'Ray Dalio ciclos de dívida pública ordem mundial geopolítica macroeconomia microeconomia juros reais inflação',
    }),
    Object.freeze({
      id: 'dow', mono: 'D', nome: 'Dow', papel: 'Mentor de Estudos',
      titulo: 'Dow — Formação & Simulados',
      sub: 'Teoria de mercado, conceitos financeiros e questões no padrão CNPI.',
      foco: 'economia teoria mercado conceitos estudo',
      cmd: 'MODO PROVA CT1',
      cta: 'Estudar com Dow',
      tema: 'teoria de Dow ciclos de mercado educação financeira fundamentos',
    }),
  ]);

  const MAPA = Object.freeze(Object.fromEntries(LISTA.map((m) => [m.id, m])));

  const FOCOS = Object.freeze(Object.fromEntries(LISTA.map((m) => [m.id, m.foco])));

  function get(id) {
    return MAPA[String(id || '').toLowerCase()] || MAPA.graham;
  }

  return Object.freeze({
    VERSAO: 'v1520',
    LISTA,
    MAPA,
    FOCOS,
    get,
  });
});
