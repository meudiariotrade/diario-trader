/* v1658 — Financial Academy · núcleo (Academy Core). Fase 2: só fronteiras técnicas, nenhuma tela.
 * Ainda NÃO é carregado pelo app (fora do index.html e do service worker): não muda nada em produção.
 * Regras:
 *  - Não substitui os módulos de Estudos: cada disciplina aponta para o módulo que já existe (provedor).
 *  - Ids estáveis com namespace ("fin", "fin.valuation"); depois de publicados, nunca mudam.
 *  - Uma academia nova entra só com registro; nenhuma outra é alterada (registro congelado por academia).
 *  - Dados do aluno ficam por dono (owner) e por academia; nada aqui fala com Supabase.
 *  - Sem dependência de globais do Diário: a ponte (academia-ponte.js) é injetada, o que permite extrair
 *    a Academia para um produto independente no futuro.
 */
(function (w) {
  'use strict';
  const VERSAO_CONTRATO = 1;
  const ID = /^[a-z][a-z0-9-]{1,23}$/;
  const ID_DISC = /^[a-z][a-z0-9-]{1,23}\.[a-z0-9][a-z0-9-]{1,39}$/;
  const STATUS = Object.freeze(['ativa', 'parcial', 'planejada']);
  const academias = new Map(), disciplinas = new Map();
  const erro = (m) => { throw new Error('Academia: ' + m); };
  const congela = (o) => { Object.values(o).forEach((v) => v && typeof v === 'object' && !Object.isFrozen(v) && congela(v)); return Object.freeze(o); };

  function registrarAcademia(def) {
    if (!def || !ID.test(def.id || '')) erro('id de academia inválido: ' + (def && def.id));
    if (academias.has(def.id)) erro('academia já registrada: ' + def.id);
    if (!def.nome) erro('academia sem nome: ' + def.id);
    const a = congela({ id: def.id, nome: String(def.nome), resumo: String(def.resumo || ''), ordem: +def.ordem || 0, icone: String(def.icone || '') });
    academias.set(a.id, a);
    return a;
  }
  /** provedor = onde o conteúdo vive HOJE (módulo existente). Só descreve; não chama nada. */
  function registrarDisciplina(def) {
    if (!def || !ID_DISC.test(def.id || '')) erro('id de disciplina inválido: ' + (def && def.id));
    const academia = def.id.split('.')[0];
    if (!academias.has(academia)) erro('academia inexistente para ' + def.id);
    if (disciplinas.has(def.id)) erro('disciplina já registrada: ' + def.id);
    if (!STATUS.includes(def.status)) erro('status inválido em ' + def.id);
    const p = def.provedor || null;
    if (def.status !== 'planejada' && !p) erro('disciplina ativa sem provedor: ' + def.id);
    const d = congela({ id: def.id, academia, nome: String(def.nome || ''), status: def.status, ordem: +def.ordem || 0,
      provedor: p ? { tipo: String(p.tipo), vista: p.vista ? String(p.vista) : null, modulo: p.modulo ? String(p.modulo) : null, progresso: p.progresso ? String(p.progresso) : null } : null });
    disciplinas.set(d.id, d);
    return d;
  }
  const porOrdem = (a, b) => a.ordem - b.ordem || a.id.localeCompare(b.id);
  const listarAcademias = () => [...academias.values()].sort(porOrdem);
  const listarDisciplinas = (academia) => [...disciplinas.values()].filter((d) => !academia || d.academia === academia).sort(porOrdem);
  const disciplina = (id) => disciplinas.get(id) || null;
  /** Chave de armazenamento local por dono e academia (IndexedDB/localStorage). Sem dono, não há chave. */
  function chave(owner, academia, nome) {
    const o = String(owner || '').trim();
    if (!o) erro('dono obrigatório para guardar dados do aluno');
    if (!academias.has(academia)) erro('academia inexistente: ' + academia);
    if (!/^[a-z0-9-]{1,40}$/.test(nome || '')) erro('nome de chave inválido: ' + nome);
    return 'academia:v' + VERSAO_CONTRATO + ':' + o + ':' + academia + ':' + nome;
  }
  /** Contrato de tela própria (Fase 3): montar(raiz, contexto) devolve uma função que desmonta tudo
   *  (timers, ouvintes, requisições). A Academia abre por cima do Diário e volta por ação explícita. */
  function validarTela(t) {
    return !!t && typeof t.montar === 'function' && typeof t.titulo === 'string' && t.titulo.length > 0;
  }
  const api = Object.freeze({ VERSAO_CONTRATO, STATUS, registrarAcademia, registrarDisciplina, listarAcademias, listarDisciplinas, disciplina, chave, validarTela });
  if (typeof module === 'object' && module.exports) module.exports = api;
  w.DiarioAcademia = api;
})(typeof window !== 'undefined' ? window : globalThis);
