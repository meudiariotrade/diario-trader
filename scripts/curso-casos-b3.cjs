'use strict';
/* v1686 — Preços diários reais para os casos dos cursos (COTAHIST anual da B3, lote-padrão, à vista).
 * Preço como saiu no pregão, sem ajuste de provento. Saída pequena, usada só para montar os exemplos. */
const fs = require('node:fs'), path = require('node:path'), { execFileSync, spawn } = require('node:child_process'), readline = require('node:readline');
const ATIVOS = ['PETR4', 'VALE3', 'ITUB4', 'GGBR4', 'WEGE3', 'BOVA11'], ANOS = [2024, 2025, 2026], OUT = path.join(__dirname, '..', 'dados-publicos', 'curso-casos-b3.json');
(async () => {
  const d = {}; for (const a of ATIVOS) d[a] = [];
  for (const y of ANOS) {
    const zip = `/tmp/cota${y}.zip`; let ok = false;
    for (const h of ['https://bvmf.bmfbovespa.com.br', 'https://www.bmfbovespa.com.br']) { try { execFileSync('curl', ['-fsSL', '--retry', '3', '-A', 'Mozilla/5.0', '-o', zip, `${h}/InstDados/SerHist/COTAHIST_A${y}.ZIP`], { stdio: 'inherit' }); ok = true; break; } catch {} }
    if (!ok) { console.log('AVISO sem', y); continue; }
    const p = spawn('unzip', ['-p', zip]), rl = readline.createInterface({ input: p.stdout.setEncoding('latin1') });
    for await (const l of rl) {
      if (l.slice(0, 2) !== '01' || l.slice(10, 12) !== '02' && l.slice(10, 12) !== '14' || l.slice(24, 27) !== '010') continue;
      const t = l.slice(12, 24).trim(); if (!d[t]) continue; const n = (a, b) => +l.slice(a, b) / 100;
      d[t].push([l.slice(2, 10), n(56, 69), n(69, 82), n(82, 95), n(108, 121), Math.round(+l.slice(152, 170) / 1000)]);
    }
  }
  for (const a of ATIVOS) { d[a].sort((x, y) => (x[0] < y[0] ? -1 : 1)); console.log(a, d[a].length, d[a][0], d[a].at(-1)); }
  if (ATIVOS.some((a) => d[a].length < 200)) { console.log('Dados incompletos: nada gravado.'); process.exit(1); }
  fs.writeFileSync(OUT, JSON.stringify({ versao: 1, fonte: 'B3 · COTAHIST', campos: ['data', 'abertura', 'maxima', 'minima', 'fechamento', 'volume em milhares de títulos'], ativos: d }));
})();
