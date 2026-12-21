/* v1658 — Financial Academy · ponte SOMENTE LEITURA com o Diário de Trader.
 * A Academia é formação, não operação: pela ponte ela só consulta. Não existe função que grave em carteira,
 * operações, estratégias, regras ou parâmetros. Cada leitura devolve uma CÓPIA congelada (alterar a cópia
 * não altera o módulo de origem). As APIs são resolvidas na hora do uso (vários módulos carregam depois).
 * O Cérebro (DiarioCerebroIA.api) mistura leitura e escrita na mesma função: só as ações de leitura passam.
 */
(function (w) {
  'use strict';
  const CEREBRO_LEITURA = Object.freeze(['buscar', 'buscar_conceitos', 'obras_estudio', 'buscar_estudio', 'cobertura']);
  const copia = (v) => {
    if (v == null || typeof v !== 'object') return v;
    try { const c = JSON.parse(JSON.stringify(v)); (function f(o) { Object.values(o).forEach((x) => x && typeof x === 'object' && f(x)); Object.freeze(o); })(c); return c; } catch { return null; }
  };
  const ok = async (fn) => { try { return copia(await fn()); } catch { return null; } };
  function criar(g) {
    g = g || w;
    const leituras = {
      // Research: preço justo do ativo, como o Research mostra (fonte única).
      precoJusto: (tk) => ok(() => g.DiarioAnalisesPlus?.precoJustoAtivo?.(tk) ?? null),
      // Técnico: candles históricos para estudos de gráfico (Wyckoff, Livermore, Elliott).
      historicoTecnico: (tk, mercado, tf) => ok(() => g.DiarioTecnico?.historicoEstudio?.(tk, mercado || 'BR', tf || '1d') ?? null),
      // Estudos estatísticos do Terminal (sazonalidade, Copom, Fed…): leitura do contrato DiarioEstudos.
      estudosMercado: (filtro) => ok(() => g.DiarioEstudos?.consultar?.(filtro) ?? []),
      // Relações entre conceitos e acontecimentos.
      relacoes: (id) => ok(() => g.DiarioRelacoes?.de?.(id) ?? null),
      // Carteira: só composição (ticker, classe, setor, peso). Sem quantidades, preços médios nem valores.
      carteiraComposicao: () => ok(() => (g.pfCalc?.()?.pos || []).map((p) => ({ tk: p.tk, cl: p.cl, setor: p.setor, peso: p.peso }))),
      // Cérebro: consulta de documentos com trechos e fontes.
      cerebro: (payload) => {
        const acao = payload && payload.acao;
        if (!CEREBRO_LEITURA.includes(acao)) return Promise.reject(new Error('Academia: ação do Cérebro não permitida (só leitura): ' + acao));
        return ok(() => g.DiarioCerebroIA?.api?.({ ...payload }) ?? null);
      },
    };
    return Object.freeze({ ...leituras, CEREBRO_LEITURA, somenteLeitura: true });
  }
  const api = Object.freeze({ criar, CEREBRO_LEITURA });
  if (typeof module === 'object' && module.exports) module.exports = api;
  w.DiarioAcademiaPonte = api;
})(typeof window !== 'undefined' ? window : globalThis);
