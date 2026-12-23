#!/usr/bin/env node
/* v1579 — Atualizador automático do Estudo Vivo de Valuation & Crises B3.
 * Lê dados-publicos/macro-fiscal.json, macro-global.json e cotações públicas do Worker Cloudflare
 * para gravar pontos diários em serie_historica_pontos, registrar marcos evolutivos automáticos
 * (+3m, +6m, +12m, +24m, Copom, ±5% IBOV, novo piso) e calcular afinidade/correlação histórica. */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
const Taxas = createRequire(import.meta.url)('../src/shared/taxas-registro-v1699.js');

const FILE_PATH = path.resolve('dados-publicos/valuation-crises-b3.json');
const MACRO_FISCAL_PATH = path.resolve('dados-publicos/macro-fiscal.json');
const CF_IDX_URL = 'https://diario-trader.lucianosilva43567.workers.dev/v1/macro?modo=cotacoes&aba=idx';

function readJsonSafe(p) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; }
}

function round2(n) { return Math.round(n * 100) / 100; }

function brtToday() {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function daysBetween(d1, d2) {
  const t1 = Date.parse(d1 + 'T00:00:00Z');
  const t2 = Date.parse(d2 + 'T00:00:00Z');
  if (!Number.isFinite(t1) || !Number.isFinite(t2)) return 0;
  return Math.round((t2 - t1) / 86400000);
}

async function fetchLiveIbov() {
  try {
    const res = await fetch(CF_IDX_URL, { signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'DiarioTrader/1579' } });
    if (!res.ok) return null;
    const j = await res.json();
    const itens = Array.isArray(j?.itens) ? j.itens : [];
    const hit = itens.find((x) => /^(IBOV|\^BVSP|BVSP)$/i.test(String(x?.tk || x?.s || x?.simbolo || '')));
    const px = Number(hit?.px ?? hit?.preco ?? hit?.ultimo ?? hit?.p);
    return Number.isFinite(px) && px > 50000 ? px : null;
  } catch {
    return null;
  }
}

export function computeHistoricalAffinity(crises, cur) {
  return crises
    .filter((c) => c.era === 'pos2003')
    .map((c) => {
      const dPl = Math.abs((c.pl_ex || 8.5) - cur.pl_ex) / 3.0;
      const dSelic = Math.abs((c.selic ?? cur.selic) - cur.selic) / 10.0;
      const dist = Math.sqrt(dPl * dPl * 0.65 + dSelic * dSelic * 0.35);
      const afinidade = Math.max(10, Math.min(99, Math.round((1 - Math.min(1, dist)) * 100)));
      return {
        id: c.id,
        label: c.label,
        afinidade_pct: afinidade,
        motivo: `P/L ex-comm ~${String(c.pl_ex).replace('.', ',')}x · Selic ${String(c.selic).replace('.', ',')}%`
      };
    })
    .sort((a, b) => b.afinidade_pct - a.afinidade_pct)
    .slice(0, 4);
}

export async function run({ offline = false } = {}) {
  const doc = readJsonSafe(FILE_PATH);
  if (!doc) throw new Error('Arquivo base valuation-crises-b3.json não encontrado');

  const macroFiscal = readJsonSafe(MACRO_FISCAL_PATH);
  const today = brtToday();
  const base = doc.base_atual;
  const serie = Array.isArray(doc.serie_historica_pontos) ? doc.serie_historica_pontos : [];
  const lastPt = serie[serie.length - 1] || base;

  const liveIbov = offline ? null : await fetchLiveIbov();
  const ibov = liveIbov || lastPt.ibov || base.ibov;
  // v1699: as duas taxas saem do registro. A Selic era lida de um caminho que não existe e a NTN-B repetia o último ponto.
  const taxas = Taxas.ler({ macroFiscal, ntnb: readJsonSafe(path.resolve('dados-publicos/ntnb-tesouro.json')) });
  const selic = taxas.selic.v ?? lastPt.selic ?? base.selic;
  const ntnb = taxas.ntnb.v ?? lastPt.ntnb ?? base.ntnb_real;

  const factor = ibov / base.ibov;
  const plCheio = round2(base.pl_cheio_1y * factor);
  const plEx = round2(base.pl_ex_comm_mid * factor);
  const ey = round2(100 / Math.max(0.1, plCheio));
  const erp = round2(ey - ntnb);
  const topo = Math.max(doc.topo_historico?.ibov || 209067, ibov);
  const dd = round2(((ibov - topo) / topo) * 100);

  if (ibov > (doc.topo_historico?.ibov || 0)) {
    doc.topo_historico = { data: today, ibov: Math.round(ibov) };
  }

  const novoPonto = {
    d: today,
    ibov: Math.round(ibov),
    pl_cheio: plCheio,
    pl_ex: plEx,
    ey,
    selic: round2(selic),
    ntnb: round2(ntnb),
    erp
  };

  const idxToday = serie.findIndex((p) => p.d === today);
  if (idxToday >= 0) serie[idxToday] = novoPonto;
  else serie.push(novoPonto);
  doc.serie_historica_pontos = serie.slice(-1000);

  // Marcos evolutivos automáticos
  const marcos = Array.isArray(doc.marcos_evolutivos) ? doc.marcos_evolutivos : [];
  const lastMarco = marcos[marcos.length - 1] || marcos[0];
  const varDesdeBase = round2(((ibov - base.ibov) / base.ibov) * 100);
  const varDesdeUltimo = lastMarco?.ibov ? Math.abs((ibov - lastMarco.ibov) / lastMarco.ibov) * 100 : 0;
  const diasDesdeBase = daysBetween(base.data, today);

  const alreadyHasType = (t) => marcos.some((m) => m.tipo === t);
  let marcoTipo = null;
  let marcoTitulo = null;

  if (diasDesdeBase >= 365 && !alreadyHasType('JANELA_12M')) {
    marcoTipo = 'JANELA_12M';
    marcoTitulo = `+12 meses pós-base (${varDesdeBase >= 0 ? '+' : ''}${varDesdeBase}% no IBOV)`;
  } else if (diasDesdeBase >= 180 && !alreadyHasType('JANELA_6M')) {
    marcoTipo = 'JANELA_6M';
    marcoTitulo = `+6 meses pós-base (${varDesdeBase >= 0 ? '+' : ''}${varDesdeBase}% no IBOV)`;
  } else if (diasDesdeBase >= 90 && !alreadyHasType('JANELA_3M')) {
    marcoTipo = 'JANELA_3M';
    marcoTitulo = `+3 meses pós-base (${varDesdeBase >= 0 ? '+' : ''}${varDesdeBase}% no IBOV)`;
  } else if (lastMarco && Math.abs(selic - lastMarco.selic) >= 0.25 && lastMarco.data !== today) {
    marcoTipo = 'COPOM';
    marcoTitulo = `Copom alterou Selic para ${String(selic).replace('.', ',')}%`;
  } else if (varDesdeUltimo >= 5 && lastMarco?.data !== today) {
    marcoTipo = ibov >= lastMarco.ibov ? 'ALTA_5PCT' : 'QUEDA_5PCT';
    marcoTitulo = `Movimento de ${varDesdeBase >= 0 ? '+' : ''}${varDesdeBase}% vs. base 15/12/2026`;
  }

  if (marcoTipo && !marcos.some((m) => m.data === today && m.tipo === marcoTipo)) {
    marcos.push({
      data: today,
      tipo: marcoTipo,
      titulo: marcoTitulo,
      ibov: Math.round(ibov),
      drawdown_pct: dd,
      pl_cheio: plCheio,
      pl_ex: plEx,
      ey,
      selic: round2(selic),
      ntnb: round2(ntnb),
      erp,
      var_desde_base_pct: varDesdeBase
    });
  }

  doc.marcos_evolutivos = marcos;
  doc.correlacoes_historicas = computeHistoricalAffinity(doc.crises || [], novoPonto);
  doc.atualizado_em = new Date().toISOString();

  fs.writeFileSync(FILE_PATH, JSON.stringify(doc, null, 2) + '\n', 'utf8');
  return doc;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().then((d) => {
    console.log(`valuation-crises-b3.json atualizado: ${d.serie_historica_pontos.length} pontos, ${d.marcos_evolutivos.length} marcos.`);
  }).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
