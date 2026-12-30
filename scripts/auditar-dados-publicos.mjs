#!/usr/bin/env node
/* v1821 — Auditoria determinística de saúde de dados-publicos/*.json (Onda 2 de Estabilização).
 * Verifica: JSON válido, frescor (reconhecendo snake_case e camelCase), campo `erros` não vazio e tamanho.
 * Somente leitura: não modifica nenhum arquivo. */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const ESTATICOS_CONHECIDOS = new Set([
  'dados-publicos/curso-casos-b3.json',
]);

export function extrairTimestamp(j) {
  if (!j || typeof j !== 'object') return null;
  return (
    j.gerado_em ||
    j.atualizado_em ||
    j.atualizadoEm ||
    j.geradoEm ||
    j.gerado ||
    j.em ||
    j.enviadoEm ||
    j.updated_at ||
    j.updatedAt ||
    j.data ||
    j.meta?.gerado_em ||
    j.meta?.atualizado_em ||
    null
  );
}

export function auditarDadosPublicos(dir = 'dados-publicos', agoraMs = Date.now()) {
  const files = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (p.endsWith('.json')) files.push(p);
    }
  };
  if (fs.existsSync(dir)) walk(dir);

  const invalidos = [];
  const comErros = [];
  const desatualizados30d = [];
  const desatualizados7d = [];
  const semTimestamp = [];
  let totalBytes = 0;

  for (const f of files.sort()) {
    const norm = f.replace(/\\/g, '/');
    const st = fs.statSync(f);
    totalBytes += st.size;
    let j;
    try {
      j = JSON.parse(fs.readFileSync(f, 'utf8'));
    } catch (e) {
      invalidos.push({ arquivo: norm, erro: e.message });
      continue;
    }

    const ts = extrairTimestamp(j);
    let dias = null;
    if (ts && typeof ts === 'string') {
      const d = new Date(ts);
      if (Number.isFinite(d.getTime())) dias = Math.max(0, Math.round((agoraMs - d.getTime()) / 86400000));
    }
    if (dias === null) {
      if (!ESTATICOS_CONHECIDOS.has(norm)) semTimestamp.push(norm);
    } else if (dias > 30) {
      desatualizados30d.push({ arquivo: norm, dias, ts: String(ts).slice(0, 16) });
    } else if (dias > 7) {
      desatualizados7d.push({ arquivo: norm, dias, ts: String(ts).slice(0, 16) });
    }

    const errs = j.erros || j.errors || j.meta?.erros;
    if (errs && typeof errs === 'object') {
      const chaves = Array.isArray(errs) ? errs : Object.keys(errs);
      if (chaves.length > 0) comErros.push({ arquivo: norm, total: chaves.length, amostra: chaves.slice(0, 5) });
    }
  }

  return {
    total_jsons: files.length,
    total_mb: Number((totalBytes / 1048576).toFixed(2)),
    invalidos,
    com_erros: comErros,
    desatualizados_30d: desatualizados30d,
    desatualizados_7_30d: desatualizados7d,
    sem_timestamp: semTimestamp,
    ok: invalidos.length === 0,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const res = auditarDadosPublicos();
  console.log(JSON.stringify(res, null, 2));
  if (!res.ok) process.exit(1);
}
