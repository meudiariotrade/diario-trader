/* v1658 — Financial Academy · catálogo inicial. Só registra o que JÁ existe em Estudos (provedores) e as
 * disciplinas previstas (status "planejada", sem conteúdo). Não move dados, não muda ids existentes.
 * provedor.vista = valor de ESV da aba Estudos que abre o módulo atual; provedor.progresso = onde o
 * progresso do aluno já está salvo hoje (continua lá; a Academia só lê).
 */
(function (w) {
  'use strict';
  const A = w.DiarioAcademia || (typeof require === 'function' ? require('./academia-core.js') : null);
  if (!A || A.listarAcademias().length) return; // já registrado
  const vista = (v, modulo, progresso) => ({ tipo: 'vista-estudos', vista: v, modulo, progresso });
  [
    { id: 'idiomas', nome: 'Language Academy', resumo: 'Idiomas do dia a dia e do mercado.', ordem: 1, icone: 'idiomas' },
    { id: 'fin', nome: 'Financial Academy', resumo: 'Formação completa no mercado financeiro.', ordem: 2, icone: 'fin' },
    { id: 'geral', nome: 'General Academy', resumo: 'Economia, faculdade e outras áreas.', ordem: 3, icone: 'geral' },
    { id: 'lab', nome: 'Research Lab', resumo: 'Simuladores educacionais, separados das operações.', ordem: 4, icone: 'lab' },
  ].forEach(A.registrarAcademia);
  const D = [
    ['idiomas.ingles', 'Inglês', 'ativa', vista('ing', 'EN_DATA', 'S.ax.en')],
    // Financial Academy: as 20 disciplinas pedidas, na ordem pedida, mais CNPI-T e Commodities que já existem.
    ['fin.macroeconomia', 'Macroeconomia', 'parcial', vista('econ', 'CentralEcoConteudo', 'S.centralEstudos')],
    ['fin.analise-fundamentalista', 'Análise fundamentalista', 'ativa', vista('estd', 'DiarioAcademiaMercado', 'diario-academia-v1140')],
    ['fin.valuation', 'Valuation & Preço Justo', 'ativa', vista('estd', 'DiarioAcademiaMercado', 'diario-academia-v1140')],
    ['fin.analise-tecnica', 'Análise técnica', 'parcial', vista('estd', 'DiarioAcademiaMercado', 'diario-academia-v1140')],
    ['fin.price-action', 'Price Action & Contexto', 'ativa', vista('estd', 'DiarioAcademiaMercado', 'diario-academia-v1140')],
    ['fin.wyckoff', 'Wyckoff & Estrutura', 'ativa', vista('estd', 'DiarioAcademiaMercado', 'diario-academia-v1140')],
    ['fin.livermore', 'Livermore', 'planejada'],
    ['fin.elliott', 'Elliott', 'planejada'],
    ['fin.acoes-brasil', 'Investimentos em ações brasileiras', 'parcial', vista('estd', 'DiarioAcademiaMercado', 'diario-academia-v1140')],
    ['fin.internacional', 'Investimentos internacionais', 'planejada'],
    ['fin.fiis', 'FIIs', 'planejada'],
    ['fin.opcoes-derivativos', 'Opções e derivativos', 'ativa', vista('estd', 'DiarioAcademiaMercado', 'diario-academia-v1140')],
    ['fin.gestao-risco', 'Gestão de risco', 'ativa', vista('estd', 'DiarioAcademiaMercado', 'diario-academia-v1140')],
    ['fin.psicologia', 'Psicologia do mercado', 'parcial', vista('estd', 'DiarioAcademiaMercado', 'diario-academia-v1140')],
    ['fin.estatistica', 'Estatística e probabilidade', 'planejada'],
    ['fin.quant', 'Finanças quantitativas', 'parcial', vista('estd', 'DiarioAcademiaMercado', 'diario-academia-v1140')],
    ['fin.backtesting', 'Backtesting e validação de estratégias', 'planejada'],
    ['fin.cripto', 'Criptomoedas', 'planejada'],
    ['fin.renda-fixa', 'Renda fixa', 'parcial', vista('liv', 'EST_DATA.BIB_RF', 'S.ax.estFc')],
    ['fin.historia-mercados', 'História dos mercados financeiros', 'planejada'],
    ['fin.cnpi-t', 'Certificação CNPI-T', 'ativa', vista('cnpi', 'CN_BANCO_DATA', 'S.cnpi')],
    ['fin.commodities', 'Universidade de Commodities', 'ativa', vista('estd', 'DiarioAcademiaMercado', 'diario-academia-v1140')],
    ['geral.economia-faculdade', 'Ciências Econômicas (faculdade)', 'ativa', vista('fac', null, 'S.ax.facPlano')],
    ['geral.laboratorio-economia', 'Laboratório de Economia', 'ativa', vista('eco', 'EconomiaLab', 'diario-laboratorio-universitario-v1')],
    ['lab.cnpi-simulado', 'Simulados CNPI-T', 'ativa', vista('cnpi', 'CN_BANCO_DATA', 'S.cnpi')],
    ['lab.treino-mercado', 'Treino de mercado', 'ativa', vista('treino', null, null)],
    ['lab.replay', 'Replay de mercado', 'ativa', vista('rpy', null, null)],
    ['lab.economia', 'Laboratório econômico', 'ativa', vista('eco', 'EconomiaLab', 'diario-laboratorio-universitario-v1')],
  ];
  D.forEach(([id, nome, status, provedor], i) => A.registrarDisciplina({ id, nome, status, provedor, ordem: i + 1 }));
})(typeof window !== 'undefined' ? window : globalThis);
