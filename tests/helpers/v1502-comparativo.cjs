'use strict';
/* v1502 — teste comparativo Áurea × Livermore com candles reais (só leitura da rota pública /v1/tecnico-candles).
 * Mesmo ativo, mesmo período, mesmos candles para os dois métodos. Não chama IA, não grava nada.
 * Uso: node tests/helpers/v1502-comparativo.cjs PETR4:1d VALE3:1h */
const M = require('../../src/analysis/analista-ia-motor-v1502.js');
const BASE = 'https://diario-screeners-quant.lucianosilva43567.workers.dev';
const linha = (s = '') => console.log(s);
async function um(alvo) {
  const [ticker, tf = '1d'] = alvo.split(':');
  const r = await fetch(BASE + '/v1/tecnico-candles?market=BR&ticker=' + encodeURIComponent(ticker) + '&tf=' + encodeURIComponent(tf), { headers: { accept: 'application/json' } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !Array.isArray(j.candles)) { linha('## ' + ticker + ' ' + tf + ': sem candles (' + r.status + ')'); return false; }
  const ctx = M.preparar({ candles: j.candles, ticker, mercado: 'BR', bolsa: 'B3', tf, fonte: j.source || '', agora: Date.now() });
  if (!ctx.ok) { linha('## ' + ticker + ' ' + tf + ': ' + ctx.erro); return false; }
  const au = M.resumoParaIA(ctx, 'completa', 'aurea', {}), lv = M.resumoParaIA(ctx, 'completa', 'livermore');
  const c = M.compararAgentes(ctx, {});
  const idsA = ctx.porAgente.aurea.marcas.map((m) => m.id), idsL = ctx.porAgente.livermore.marcas.map((m) => m.id);
  linha('## ' + ticker + ' ' + tf + ' · ' + ctx.bars.length + ' candles até ' + new Date(ctx.dados.ate).toISOString().slice(0, 16) + ' · fonte ' + (ctx.dados.fonte || 'N/D') + ' · ' + ctx.frescor.estado);
  linha('mesmos dados para os dois: ' + (JSON.stringify(au.mercado) === JSON.stringify(lv.mercado)));
  linha('quadros diferentes: ' + (JSON.stringify(au.quadro) !== JSON.stringify(lv.quadro)) + ' · ids em comum: ' + idsA.filter((x) => idsL.includes(x)).length);
  linha('marcações: Áurea ' + idsA.length + ', Livermore ' + idsL.length);
  for (const ag of ['aurea', 'livermore']) {
    const l = c.leituras[ag];
    linha('### ' + (ag === 'aurea' ? 'Áurea' : 'Livermore') + ': ' + l.pergunta);
    for (const s of l.secoes) linha('- ' + s.titulo + ': ' + s.linhas.join(' '));
    linha('Conclusão: ' + l.conclusao);
  }
  linha('### Concordâncias (' + c.concordancias.length + ')');
  for (const x of c.concordancias) linha('- ' + x.tema + ' | Áurea: ' + x.aurea + ' | Livermore: ' + x.livermore);
  linha('### Divergências (' + c.discordancias.length + ')');
  for (const x of c.discordancias) linha('- ' + x.tema + ' | Áurea: ' + x.aurea + ' | Livermore: ' + x.livermore);
  linha('Só Áurea: ' + c.soAurea.slice(0, 8).map((m) => m.rotulo).join('; '));
  linha('Só Livermore: ' + c.soLivermore.slice(0, 8).map((m) => m.rotulo).join('; '));
  linha();
  return JSON.stringify(au.mercado) === JSON.stringify(lv.mercado) && !idsA.some((x) => idsL.includes(x));
}
(async () => {
  const alvos = process.argv.slice(2).length ? process.argv.slice(2) : ['PETR4:1d'];
  let ok = true;
  for (const a of alvos) { try { ok = (await um(a)) && ok; } catch (e) { linha('## ' + a + ': falhou ' + String(e?.message || e)); } }
  if (!ok) process.exitCode = 1;
})();
