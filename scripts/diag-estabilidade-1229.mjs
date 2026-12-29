// Diagnóstico só de leitura (GET): saúde das rotas públicas dos Workers e prévia do Bom Dia/Fechamento como o cron montaria agora.
import fs from 'node:fs';
import { montarTelegramV1314, coletarDadosTelegram } from '../cloudflare/diario-noticias/telegram-worker-v1314.mjs';
import { coletarContextoEditorial } from '../cloudflare/diario-noticias/editorial-contexto-v1493.mjs';
const OUT = process.argv[2] || 'diag-out'; fs.mkdirSync(OUT, { recursive: true });
const B = { n: 'https://diario-trader.lucianosilva43567.workers.dev', s: 'https://diario-screeners-quant.lucianosilva43567.workers.dev', r: 'https://diario-radar.lucianosilva43567.workers.dev', y: 'https://diario-sync.lucianosilva43567.workers.dev' };
const ROTAS = [
  ['n','/v1/noticias'],['n','/v1/mercado'],['n','/v1/panorama'],['n','/v2/eventos'],['n','/v1/fluxo'],['n','/v1/agenda'],['n','/v1/agenda?semana=1'],['n','/v1/sentimento'],['n','/v1/juros'],['n','/v1/extras'],['n','/v1/analogia'],['n','/v1/mesa'],['n','/v1/extremos'],['n','/v1/adrs'],['n','/v1/cripto'],['n','/v1/indices-b3'],['n','/v1/perpetuos'],['n','/v1/focus-ipca'],['n','/v1/ewz'],['n','/v1/historico'],['n','/v1/cotacoes-ativos?br=PETR4,VALE3,ITUB4&us=AAPL,NVDA'],['n','/v1/dados-saiu'],['n','/v1/tensao'],['n','/v1/avioes'],['n','/v1/sessoes'],['n','/v1/telegram/jornal/status'],['n','/v1/telegram/jornal/historico'],['n','/v1/diario'],['n','/v1/sazonalidade?tk=IBOV'],['n','/v1/cvm-docs'],['n','/v1/biblioteca-eventos'],['n','/v1/fedwatch'],['n','/v1/metricas-eua'],['n','/v1/candles?s=PETR4&tf=1d'],
  ['s','/v1/screeners'],['s','/v1/macro'],['s','/v1/macro-fiscal'],['s','/v1/fiis'],['s','/v1/analises-plus'],['s','/v1/precos'],['s','/v1/series'],['s','/v1/profit-quotes'],['s','/v1/diario'],
  ['r','/'],['r','/v1/saude'],['r','/health'],['y','/'],['y','/health'],
];
const CAMPOS = /^(atualizadoEm|atualizado_em|gerado|gerado_em|geradoEm|em|coletado_em|updated|updatedAt|ts|asOf|data|dia)$/;
function idades(j, pre = '', out = [], prof = 0) {
  if (!j || typeof j !== 'object' || prof > 2) return out;
  for (const [k, v] of Object.entries(j)) {
    if (CAMPOS.test(k) && (typeof v === 'string' || typeof v === 'number')) { const t = typeof v === 'number' ? (v > 1e12 ? v : v * 1000) : Date.parse(v); if (Number.isFinite(t) && t > 1.6e12) out.push(`${pre}${k}=${new Date(t).toISOString()} (${((Date.now() - t) / 36e5).toFixed(1)}h)`); }
    else if (v && typeof v === 'object' && !Array.isArray(v)) idades(v, pre + k + '.', out, prof + 1);
  }
  return out;
}
const linhas = [];
for (const [w, p] of ROTAS) {
  const t0 = Date.now(); let st = 0, tam = 0, extra = '';
  try {
    const r = await fetch(B[w] + p, { headers: { Origin: 'https://meudiariotrade.github.io' }, signal: AbortSignal.timeout(25000) });
    st = r.status; const tx = await r.text(); tam = tx.length;
    try { const j = JSON.parse(tx); const flags = ['erro','error','aviso','desatualizado','status','fonte'].filter((k) => j && j[k] != null).map((k) => `${k}=${JSON.stringify(j[k]).slice(0, 120)}`); extra = [...flags, ...idades(j).slice(0, 6)].join(' | '); } catch { extra = 'não-JSON: ' + tx.slice(0, 80).replace(/\s+/g, ' '); }
  } catch (e) { extra = 'FALHA ' + e.message; }
  linhas.push(`${w} ${String(st).padEnd(3)} ${String(tam).padStart(8)}B ${String(Date.now() - t0).padStart(5)}ms ${p}  ${extra}`);
}
fs.writeFileSync(OUT + '/rotas.txt', linhas.join('\n') + '\n');
console.log(linhas.join('\n'));
// Prévia do Telegram
const buscarLocal = (rota) => fetch(B.n + rota, { headers: { Origin: 'https://meudiariotrade.github.io' }, signal: AbortSignal.timeout(25000) });
const dados = await coletarDadosTelegram(buscarLocal);
fs.writeFileSync(OUT + '/dados-telegram.json', JSON.stringify(dados));
const ms = Date.now(); const dia = new Date(ms - 3 * 36e5).toISOString().slice(0, 10);
for (const tipo of ['bomdia', 'fechamento']) {
  const d = { ...dados };
  d.contexto = await coletarContextoEditorial({}, ms, tipo, dia, { fetchFn: fetch, buscarLocal }).catch((e) => ({ erro: String(e) }));
  const html = montarTelegramV1314(tipo, d, dia, ms);
  fs.writeFileSync(`${OUT}/${tipo}.html.txt`, html || '(vazio)');
  console.log(`\n===== ${tipo} (${(html || '').length} chars) =====\n` + (html || '(vazio)'));
}
