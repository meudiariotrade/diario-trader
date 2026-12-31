#!/usr/bin/env node
/* v1824 — Auditoria determinística de performance de boot, Workers Cloudflare e inventário Supabase (Onda 3).
 * Somente leitura: protege contra regressões de boot (scripts bloqueantes, pacotes pesados de PDF/PPTX no index.html)
 * e documenta o orçamento de crons dos Workers e as Edge Functions já migradas para Cloudflare. */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const PACOTES_LAZY_OBRIGATORIOS = [
  'fontes-pdf.js',
  'fontkit.umd.min.js',
  'pdf-lib.min.js',
  'pptxgen.bundle.js',
];

export function auditarBootHtml(htmlPath = 'src/index.html') {
  const html = fs.readFileSync(htmlPath, 'utf8');
  const scripts = [...html.matchAll(/<script([^>]*)src="([^"]+)"/g)].map((m) => {
    const file = m[2].split('?')[0];
    const fp = fs.existsSync(file) ? file : fs.existsSync('src/' + file) ? 'src/' + file : null;
    const bytes = fp ? fs.statSync(fp).size : 0;
    return { file, attrs: m[1].trim(), bytes, defer: /\b(defer|async)\b/.test(m[1]) };
  });
  const bloqueantes = scripts.filter((s) => !s.defer);
  const lazyViolados = scripts.filter((s) => PACOTES_LAZY_OBRIGATORIOS.includes(path.basename(s.file))).map((s) => s.file);
  const totalBytes = scripts.reduce((a, s) => a + s.bytes, 0);
  const bloqBytes = bloqueantes.reduce((a, s) => a + s.bytes, 0);
  return {
    total_scripts: scripts.length,
    total_mb: Number((totalBytes / 1048576).toFixed(2)),
    bloqueantes_qtd: bloqueantes.length,
    bloqueantes_kb: Math.round(bloqBytes / 1024),
    bloqueantes: bloqueantes.map((s) => ({ file: s.file, kb: Math.round(s.bytes / 1024) })),
    lazy_violados: lazyViolados,
    ok: lazyViolados.length === 0 && bloqueantes.length <= 12 && bloqBytes <= 65 * 1024,
  };
}

export function auditarWorkersCrons() {
  const configs = [
    'cloudflare/diario-noticias/wrangler.jsonc',
    'cloudflare/diario-screeners/wrangler.jsonc',
    'cloudflare/diario-radar/wrangler.jsonc',
    'cloudflare/diario-sync/wrangler.jsonc',
  ];
  const workers = [];
  let totalCrons = 0;
  for (const cfg of configs) {
    if (!fs.existsSync(cfg)) continue;
    const txt = fs.readFileSync(cfg, 'utf8');
    const name = /"name"\s*:\s*"([^"]+)"/.exec(txt)?.[1] || cfg;
    const bloco = /"crons"\s*:\s*\[([\s\S]*?)\]/.exec(txt)?.[1] || '';
    const crons = [...bloco.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    totalCrons += crons.length;
    workers.push({ name, crons });
  }
  return { workers, total_crons: totalCrons, limite_free_crons: 5, ok: totalCrons <= 5 };
}

export function auditarSupabaseInventario() {
  const fnDir = 'supabase/functions';
  if (!fs.existsSync(fnDir)) return { total: 0, migradas_cf: [], residuais: [], sem_chamada_direta: [] };
  const fns = fs.readdirSync(fnDir, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('_')).map((d) => d.name).sort();
  const cf1 = fs.existsSync('src/shared/funcoes-cloudflare-v1042.js') ? fs.readFileSync('src/shared/funcoes-cloudflare-v1042.js', 'utf8') : '';
  const cf2 = fs.existsSync('src/shared/mercado-cloudflare-v894.js') ? fs.readFileSync('src/shared/mercado-cloudflare-v894.js', 'utf8') : '';
  const cfAll = cf1 + '\n' + cf2;

  const corpus = [];
  const collect = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) collect(p);
      else if (/\.(js|mjs|cjs|ts|yml|yaml|html)$/.test(e.name)) corpus.push({ p, txt: fs.readFileSync(p, 'utf8') });
    }
  };
  collect('src'); collect('cloudflare'); collect('.github/workflows'); collect('scripts');

  const migradasCf = [], residuais = [], semChamadaDireta = [];
  for (const fn of fns) {
    const noCF = new RegExp(`["'/]${fn}["':/]`).test(cfAll);
    const rx = new RegExp(`functions/v1/${fn}\\b`);
    const refs = corpus.filter((c) => rx.test(c.txt)).map((c) => c.p);
    if (noCF) migradasCf.push(fn);
    else if (refs.length) residuais.push({ fn, refs: refs.slice(0, 3) });
    else semChamadaDireta.push(fn);
  }
  return { total: fns.length, migradas_cf: migradasCf, residuais, sem_chamada_direta: semChamadaDireta };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const boot = auditarBootHtml();
  const workers = auditarWorkersCrons();
  const supa = auditarSupabaseInventario();
  console.log(JSON.stringify({ boot, workers, supabase: supa }, null, 2));
  if (!boot.ok || !workers.ok) process.exit(1);
}
