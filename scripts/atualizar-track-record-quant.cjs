#!/usr/bin/env node
/* v1191 — Atualiza dados-publicos/quant-track-record.json diariamente (zero Supabase).
 * Preserva todos os pregões passados de forma imutável e registra a cota diária Base 100
 * da Carteira Mensal Quant BR vs. IBOV e CDI (Selic real do BCB). */
const fs = require('node:fs');
const path = require('node:path');

const OUT_DEFAULT = path.resolve(__dirname, '../dados-publicos/quant-track-record.json');
const MACRO_PATH = path.resolve(__dirname, '../dados-publicos/macro-fiscal.json');
const SCREENER_BR_URL = process.env.QUANT_SCREENER_BR_URL || 'https://diario-trader-api.diario-trader.workers.dev/v1/screener?market=BR';

function readJsonSafe(file, fallback) {
  try {
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {}
  return fallback;
}

async function fetchRowsBR() {
  const res = await fetch(SCREENER_BR_URL, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} ao buscar screener BR`);
  const json = await res.json();
  return Array.isArray(json) ? json : (Array.isArray(json?.rows) ? json.rows : (Array.isArray(json?.data) ? json.data : []));
}

async function executarAtualizacao(opts = {}) {
  const outPath = opts.outPath || OUT_DEFAULT;
  const macro = opts.macro || readJsonSafe(MACRO_PATH, { brasil: { selic_meta: { valor: 14.25 } } });
  const prev = opts.prevState || readJsonSafe(outPath, { histBench: [], posicoes: [], historico: [], rebalanceamentos: [] });

  // Cria localStorage isolado em memória hidratado com o estado auditável anterior
  const store = new Map();
  if (prev && (prev.posicoes?.length || prev.histBench?.length)) {
    store.set('dt_rtq_mensal_v1', JSON.stringify({
      mesRef: prev.mesRef || null,
      criadaEm: prev.criadaEm || new Date().toISOString(),
      atualizadaEm: prev.atualizadoEm || null,
      regime: prev.regime || 'neutro',
      posicoes: Array.isArray(prev.posicoes) ? prev.posicoes : [],
      historico: Array.isArray(prev.historico) ? prev.historico : [],
      rebalanceamentos: Array.isArray(prev.rebalanceamentos) ? prev.rebalanceamentos : [],
      histBench: Array.isArray(prev.histBench) ? prev.histBench : [],
    }));
  }

  const oldLS = global.localStorage;
  const oldSI = global.DiarioScreenersInteligencia;
  const oldMF = global.DiarioMacroFiscal;
  try {
    global.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
      removeItem: (k) => { store.delete(k); },
      clear: () => { store.clear(); },
    };
    global.DiarioScreenersInteligencia = require('../src/analysis/screeners-inteligencia.js');
    global.DiarioMacroFiscal = macro;
    const teses = require('../src/analysis/research-teses-quant.js');

    const rows = Array.isArray(opts.rows) ? opts.rows : await fetchRowsBR();
    if (!rows.length) {
      return { atualizado: false, motivo: 'Sem linhas de fundamentos BR disponíveis' };
    }

    const cart = teses.rebalancearCarteiraMensal(rows, {
      market: 'BR',
      selicAnual: macro?.brasil?.selic_meta?.valor,
      ibovDiaPct: opts.ibovDiaPct,
      forcar: !!opts.forcar,
    });

    // Garante imutabilidade de pregões anteriores: nunca altera datas já gravadas no histórico anterior
    const histPrev = Array.isArray(prev?.histBench) ? prev.histBench : [];
    const hoje = opts.dataRef || new Date().toISOString().slice(0, 10);
    const histNovo = Array.isArray(cart?.histBench) ? cart.histBench : [];
    const pontoHoje = histNovo.find((p) => p.d === hoje) || histNovo[histNovo.length - 1];
    const histFinal = histPrev.filter((p) => p && p.d && p.d !== hoje);
    if (pontoHoje) histFinal.push({ ...pontoHoje, d: hoje });
    histFinal.sort((a, b) => String(a.d).localeCompare(String(b.d)));

    const risco = teses.calcularMetricasRisco(histFinal);
    const out = {
      versao: 'v1191',
      atualizadoEm: new Date().toISOString(),
      mesRef: cart?.mesRef || prev.mesRef || hoje.slice(0, 7),
      regime: cart?.regime || 'neutro',
      selicRef: cart?.bench?.selicRef ?? macro?.brasil?.selic_meta?.valor ?? 14.25,
      posicoes: (cart?.posicoes || []).map((p) => ({
        ticker: p.ticker, empresa: p.empresa, setor: p.setor, dy: p.dy ?? null,
        entradaEm: p.entradaEm, precoEntrada: p.precoEntrada, precoAtual: p.precoAtual,
        retornoPct: p.retornoPct, dyCarryPct: p.dyCarryPct ?? 0, retornoTotalPct: p.retornoTotalPct ?? p.retornoPct,
        saude5: p.saude5, fscore: p.fscore, scoreMensal: p.scoreMensal,
      })),
      histBench: histFinal.slice(-365),
      bench: { ...(cart?.bench || {}), ...risco },
      rebalanceamentos: (cart?.rebalanceamentos || []).slice(0, 36),
      historico: (cart?.historico || []).slice(0, 120),
    };

    if (!opts.dryRun) {
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, JSON.stringify(out, null, 2) + '\n', 'utf8');
    }
    return { atualizado: true, out };
  } finally {
    if (oldLS === undefined) delete global.localStorage; else global.localStorage = oldLS;
    if (oldSI === undefined) delete global.DiarioScreenersInteligencia; else global.DiarioScreenersInteligencia = oldSI;
    if (oldMF === undefined) delete global.DiarioMacroFiscal; else global.DiarioMacroFiscal = oldMF;
  }
}

if (require.main === module) {
  executarAtualizacao()
    .then((r) => {
      if (!r.atualizado) {
        console.warn('Track record não atualizado:', r.motivo);
        process.exit(0);
      }
      console.log(`Track record atualizado (${r.out.mesRef}): ${r.out.posicoes.length} ações · ${r.out.histBench.length} pregões.`);
    })
    .catch((err) => {
      console.error('Erro ao atualizar track record:', err.message);
      process.exit(1);
    });
}

module.exports = { executarAtualizacao };
