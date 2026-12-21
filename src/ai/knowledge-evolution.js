/* Knowledge Brain — Knowledge Evolution & Analytics (Fase F)
 * Ciclo: aprender -> analisar -> lacunas -> pesquisar -> avaliar -> recomendar -> aprovar -> incorporar -> atualizar.
 * Preserva divergências entre autores/fontes. Nunca promove resposta de IA em fato validado automaticamente.
 * Versionamento e rollback seguros por conta (owner).
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioKnowledgeEvolution = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (w) {
  'use strict';

  const VERSAO = 'ke-f1.0';
  const CICLO = Object.freeze([
    'aprender', 'analisar', 'identificar_lacunas', 'pesquisar',
    'avaliar', 'recomendar', 'aprovar', 'incorporar', 'atualizar',
  ]);

  const owner = () => {
    try { return String((typeof SESS !== 'undefined' && SESS?.uid) || 'local'); } catch { return 'local'; }
  };
  const ls = () => { try { return w.localStorage || null; } catch { return null; } };
  const keyHist = () => 'kb-versoes-v1:' + encodeURIComponent(owner());

  function readHist() {
    try {
      const v = JSON.parse(ls()?.getItem(keyHist()) || '[]');
      return Array.isArray(v) ? v : [];
    } catch { return []; }
  }
  function writeHist(arr) {
    try { ls()?.setItem(keyHist(), JSON.stringify(arr.slice(0, 60))); return true; } catch { return false; }
  }

  function registrarVersao(docSnapshot, motivo = 'atualizacao') {
    if (!docSnapshot || !docSnapshot.id) return null;
    // Bloqueia promoção automática de saída de IA como fato validado.
    if (docSnapshot.origem === 'resposta_ia' && docSnapshot.validadoPeloUsuario !== true) {
      return { ok: false, motivo: 'Respostas anteriores de IA não podem virar fatos validados automaticamente.' };
    }
    const arr = readHist();
    const versao = {
      vid: 'v-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      docId: docSnapshot.id,
      titulo: docSnapshot.titulo || 'Sem título',
      categoria: docSnapshot.categoria || 'Analise_Tecnica',
      blocos: Array.isArray(docSnapshot.chunks) ? docSnapshot.chunks.length : (docSnapshot.blocos || 0),
      motivo: String(motivo).slice(0, 120),
      criadoEm: new Date().toISOString(),
      snapshot: docSnapshot,
    };
    arr.unshift(versao);
    writeHist(arr);
    return { ok: true, versao };
  }

  function listarVersoes(docId = null) {
    const arr = readHist();
    return docId ? arr.filter((v) => v.docId === docId) : arr;
  }

  function reverterVersao(vid) {
    const hit = readHist().find((v) => v.vid === vid);
    if (!hit) return { ok: false, motivo: 'Versão não encontrada.' };
    return { ok: true, snapshot: hit.snapshot, revertidoDe: hit.vid };
  }

  /**
   * Detecta potenciais divergências/conflitos entre obras que abordam o mesmo conceito,
   * preservando ambos os pontos de vista sem forçar consenso artificial.
   */
  function detectarConflitos(docs = []) {
    const byConcept = new Map();
    for (const d of docs) {
      for (const c of d?.unidades?.conceitos || []) {
        const list = byConcept.get(c.id) || [];
        list.push({
          obra: d.titulo,
          autor: d.autor || 'Autor não informado',
          categoria: d.categoria,
          nome: c.nome,
          trecho: c.proveniencia?.[0]?.trechoOriginal || '',
        });
        byConcept.set(c.id, list);
      }
    }
    const conflitos = [];
    for (const [id, refs] of byConcept.entries()) {
      const autoresUnicos = new Set(refs.map((r) => r.autor.toLowerCase()));
      if (refs.length >= 2 && autoresUnicos.size >= 2) {
        conflitos.push({
          conceitoId: id,
          conceito: refs[0].nome,
          fontes: refs.slice(0, 5),
          aviso: 'Múltiplas fontes/autores tratam este conceito — preserve eventuais divergências metodológicas.',
        });
      }
    }
    return conflitos;
  }

  /** Gera analytics reais e filtráveis para o painel Inteligência e Cobertura. */
  function gerarAnalytics({ docs = [], atividade = [], porFonte = [], filtro = {} } = {}) {
    const catFiltro = filtro.categoria && filtro.categoria !== 'todas' ? filtro.categoria : null;
    const agenteFiltro = filtro.agente && filtro.agente !== 'todos' ? filtro.agente : null;

    const docsF = docs.filter((d) => !catFiltro || d.categoria === catFiltro);
    const actF = atividade.filter((a) => !agenteFiltro || a.agente === agenteFiltro);

    const porAgente = {};
    const lacunasPorAgente = {};
    for (const a of actF) {
      porAgente[a.agente] = (porAgente[a.agente] || 0) + 1;
      if (a.resultado === 'lacuna') lacunasPorAgente[a.agente] = (lacunasPorAgente[a.agente] || 0) + 1;
    }

    const conceitosCount = {};
    const autoresCount = {};
    for (const d of docsF) {
      for (const c of d.unidades?.conceitos || []) conceitosCount[c.nome] = (conceitosCount[c.nome] || 0) + (c.ocorrencias || 1);
      for (const au of d.autores || []) autoresCount[au.nome] = (autoresCount[au.nome] || 0) + 1;
    }

    const top = (obj) => Object.entries(obj).map(([nome, total]) => ({ nome, total })).sort((a, b) => b.total - a.total).slice(0, 10);

    return {
      totalDocumentos: docsF.length,
      totalConsultas: actF.length,
      agentesMaisAtivos: top(porAgente),
      agentesComMaisLacunas: top(lacunasPorAgente),
      conceitosMaisPresentes: top(conceitosCount),
      autoresMaisPresentes: top(autoresCount),
      acertoPorFonte: Array.isArray(porFonte) ? porFonte : [],
      conflitosMultiFonte: detectarConflitos(docsF),
      versoesRegistradas: readHist().length,
    };
  }

  return Object.freeze({
    VERSAO,
    CICLO,
    registrarVersao,
    listarVersoes,
    reverterVersao,
    detectarConflitos,
    gerarAnalytics,
  });
});
