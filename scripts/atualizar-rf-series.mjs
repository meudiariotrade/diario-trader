#!/usr/bin/env node
/* v1314 — CDI diário (SGS 4389) e IPCA mensal (SGS 433) do Banco Central para dados-publicos/rf-series.json.
 * O BC recusa a Cloudflare (HTTP 403); o GitHub Actions consegue. O app lê este arquivo para a Renda Fixa
 * (backtest e taxa de hoje). Dados públicos, zero Supabase, zero chave. Mesmo formato do /v1/series do Worker:
 * pontos [epoch_s, valor]; o CDI guarda só as mudanças e o último ponto (série em degrau). */
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('dados-publicos/rf-series.json');
const DESDE = new Date().getUTCFullYear() - 11;
const fmt = (d) => `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
const epoch = (br) => { const [d, m, y] = String(br).split('/'); const t = Date.UTC(+y, +m - 1, +d, 15) / 1000; return Number.isFinite(t) ? t : NaN; };

export function compactar(pts, passo) {
  let p = pts.filter((x) => Number.isFinite(x[0]) && Number.isFinite(x[1])).sort((a, b) => a[0] - b[0]);
  p = p.filter((x, i, a) => i === a.length - 1 || a[i + 1][0] !== x[0]);
  if (passo) p = p.filter((x, i, a) => i === 0 || i === a.length - 1 || x[1] !== a[i - 1][1]);
  return p;
}

async function serie(sgs, passo) {
  const hoje = new Date(), partes = [];
  for (let y = DESDE; y <= hoje.getUTCFullYear(); y += 9) partes.push([new Date(Date.UTC(y, 0, 1)), new Date(Math.min(Date.UTC(y + 8, 11, 31), hoje.getTime()))]);
  const blocos = [];
  for (const [a, b] of partes) {
    const r = await fetch(`https://api.bcb.gov.br/dados/serie/bcdata.sgs.${sgs}/dados?formato=json&dataInicial=${fmt(a)}&dataFinal=${fmt(b)}`, { headers: { Accept: 'application/json', 'User-Agent': 'DiarioTrader/1.0' }, signal: AbortSignal.timeout(30000) });
    if (r.status === 404) continue;
    if (!r.ok) throw new Error(`BCB ${sgs} HTTP ${r.status}`);
    const j = await r.json();
    blocos.push(...(Array.isArray(j) ? j : []).map((x) => [epoch(x.data), parseFloat(String(x.valor).replace(',', '.'))]));
  }
  return compactar(blocos, passo);
}

async function main() {
  const [cdi, ipca] = await Promise.all([serie(4389, true), serie(433, false)]);
  if (cdi.length < 20 || ipca.length < 24) throw new Error(`série curta demais (cdi ${cdi.length}, ipca ${ipca.length}); arquivo anterior mantido`);
  const payload = { versao: 1314, fonte: 'Banco Central do Brasil (SGS 4389 e 433)', atualizadoEm: new Date().toISOString(), cdi, ipca };
  const ant = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : null;
  if (ant && JSON.stringify(ant.cdi) === JSON.stringify(cdi) && JSON.stringify(ant.ipca) === JSON.stringify(ipca)) { console.log('rf-series: sem mudança'); return; }
  fs.writeFileSync(OUT, JSON.stringify(payload) + '\n', 'utf8');
  console.log(`rf-series: cdi ${cdi.length} pontos (último ${cdi.at(-1)[1]}% a.a.), ipca ${ipca.length} meses`);
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message); process.exit(1); });
