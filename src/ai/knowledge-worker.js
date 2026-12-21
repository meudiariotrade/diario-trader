/* Knowledge Brain — Web Worker Efêmero (Fase B)
 * Espelha src/analysis/tecnico-worker.js: roda processamento pesado fora da main thread.
 * Nunca acessa Supabase, nunca faz rede e nunca cria polling.
 */
'use strict';

importScripts('../intelligence/historico-conceitos.js', 'knowledge-engine.js');

const KB = self.DiarioKnowledgeEngine;

self.onmessage = function (ev) {
  const msg = ev && ev.data ? ev.data : {};
  const id = msg.id || null;
  const cmd = String(msg.cmd || '');

  if (!KB) {
    self.postMessage({ id, ok: false, error: 'DiarioKnowledgeEngine indisponível no Worker.' });
    return;
  }

  try {
    if (cmd === 'processDocument') {
      const result = KB.processDocument(msg.doc || {}, {
        ...(msg.opts || {}),
        onStage(stage, job) {
          self.postMessage({ id, type: 'stage', stage, job });
        },
      });
      self.postMessage({ id, type: 'done', ok: result.job.status === 'concluido', result });
      return;
    }

    if (cmd === 'buildGraph') {
      const graph = KB.buildKnowledgeGraph(msg.docs || [], msg.opts || {});
      self.postMessage({ id, type: 'done', ok: true, result: graph });
      return;
    }

    if (cmd === 'computeCoverage') {
      const cov = KB.computeCoverage(msg.docs || [], msg.disciplinas);
      self.postMessage({ id, type: 'done', ok: true, result: cov });
      return;
    }

    if (cmd === 'search') {
      const hits = KB.searchKnowledge(msg.docs || [], String(msg.query || ''), msg.opts || {});
      self.postMessage({ id, type: 'done', ok: true, result: hits });
      return;
    }

    self.postMessage({ id, type: 'done', ok: false, error: 'Comando desconhecido: ' + cmd });
  } catch (err) {
    self.postMessage({ id, type: 'done', ok: false, error: String(err && err.message || err).slice(0, 300) });
  }
};
