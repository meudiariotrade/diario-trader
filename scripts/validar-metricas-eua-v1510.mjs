// v1510: confere ao vivo as métricas da ficha dos EUA (SEC, Finnhub e TradingView). Só leitura.
// Uso: node scripts/validar-metricas-eua-v1510.mjs              → roda o módulo direto (CI do PR; chave do Finnhub em FINNHUB_TOKEN)
//      node scripts/validar-metricas-eua-v1510.mjs --publicado  → consulta a rota publicada no Cloudflare
// Imprime, por ação, o que cada fonte respondeu, quantas métricas saíram, as diferenças entre fontes e algumas métricas.
// Com --estrito, falha se a SEC não responder para a maioria das ações, se faltar fonte ou data em algum número,
// ou se a margem bruta da SEC passar de 5 pontos de diferença do Finnhub no mesmo ano fiscal.
import { coletar } from '../cloudflare/diario-noticias/metricas-eua-v1510.mjs';

const BASE = 'https://diario-trader.lucianosilva43567.workers.dev';
const publicado = process.argv.includes('--publicado');
const estrito = process.argv.includes('--estrito');
const ACOES = ['AAPL', 'MSFT', 'NVDA', 'KO', 'JPM', 'TSM'];
const token = process.env.FINNHUB_TOKEN || process.env.FINNHUB_API_KEY || '';

let falhas = 0, secOk = 0;
for (const tk of ACOES) {
  let j;
  try {
    if (publicado) {
      const r = await fetch(`${BASE}/v1/metricas-eua?ticker=${tk}`, { signal: AbortSignal.timeout(40000) });
      j = await r.json().catch(() => ({}));
      console.log(`\n${tk}: HTTP ${r.status} versão ${j.versao}`);
    } else {
      j = await coletar(tk, { token });
      console.log(`\n${tk}:`);
    }
  } catch (e) { console.log(`XX ${tk}: ${e.message}`); falhas++; continue; }
  const f = j.fontes || {};
  console.log('  SEC', f.sec?.ok ? `${f.sec.form} ano até ${f.sec.periodo_fim}, arquivado ${f.sec.arquivado_em}` : `sem resposta (${f.sec?.erro})`);
  console.log('  Finnhub', f.finnhub?.ok ? `${f.finnhub.campos} campos` : `sem resposta (${f.finnhub?.erro})`);
  console.log('  TradingView', f.tradingview?.ok ? `${f.tradingview.campos} campos, ${f.tradingview.simbolo}, colunas recusadas: ${(f.tradingview.colunas_recusadas || []).join(' ') || 'nenhuma'}` : `sem resposta (${f.tradingview?.erro})`);
  if (f.sec?.ok) secOk++;
  const todas = (j.grupos || []).flatMap((g) => g.metricas);
  const comValor = todas.filter((m) => typeof m.valor === 'number');
  const semFonte = comValor.filter((m) => !m.fonte || !(m.data || m.consultado));
  console.log(`  ${comValor.length} métricas com valor em ${(j.grupos || []).length} grupos; sem fonte ou data: ${semFonte.length}`);
  if (semFonte.length) { falhas++; console.log('  XX sem fonte/data:', semFonte.map((m) => m.id + '/' + m.periodo).join(' ')); }
  for (const m of comValor.filter((x) => x.divergente)) console.log(`  !! diferem ${m.id}/${m.periodo}: ${m.fonte} ${m.valor} | ${m.conferencia.map((c) => c.fonte + ' ' + c.valor + (c.data ? ' (' + c.data + ')' : '')).join(' | ')}`);
  for (const id of ['margem_bruta', 'margem_operacional', 'roe', 'liquidez_corrente', 'divida_patrimonio', 'piotroski', 'altman_z', 'cresc_receita', 'beta']) {
    for (const m of todas.filter((x) => x.id === id).slice(0, 2)) console.log(`  ${id}/${m.periodo}: ${m.valor ?? '—'} (${m.fonte}${m.data ? ' ' + m.data : ''})${m.conferencia?.length ? ' · conferência ' + m.conferencia.map((c) => c.fonte + ' ' + c.valor).join(', ') : ''}${m.nota ? ' · ' + m.nota : ''}`);
  }
  const mb = todas.find((m) => m.id === 'margem_bruta' && m.periodo === 'ano_fiscal' && m.fonte === 'sec');
  const mbF = mb?.conferencia?.find((c) => c.fonte === 'finnhub' && c.data && Math.abs(Date.parse(c.data) - Date.parse(mb.data)) < 40 * 864e5);
  if (mb && mbF && Math.abs(mb.valor - mbF.valor) > 5) { falhas++; console.log(`  XX margem bruta SEC ${mb.valor} x Finnhub ${mbF.valor}`); }
}
console.log(`\nSEC respondeu para ${secOk} de ${ACOES.length}; falhas: ${falhas}`);
if (estrito && (falhas || secOk < Math.ceil(ACOES.length / 2))) process.exit(1);
