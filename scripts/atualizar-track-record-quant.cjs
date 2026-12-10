#!/usr/bin/env node
/* v1191 — Atualiza dados-publicos/quant-track-record.json diariamente (zero Supabase).
 * Preserva todos os pregões passados de forma imutável e registra a cota diária Base 100
 * da Carteira Mensal Quant BR vs. IBOV e CDI (Selic real do BCB). */
const fs = require('node:fs');
const path = require('node:path');

const OUT_DEFAULT = path.resolve(__dirname, '../dados-publicos/quant-track-record.json');
const MACRO_PATH = path.resolve(__dirname, '../dados-publicos/macro-fiscal.json');
// v1425 (auditoria 360): o endereço antigo (diario-trader-api…/v1/screener) nunca existiu, por isso o
// histórico nunca recebeu um pregão. Fonte = snapshot público do Screener (mesma rota do app) com
// reserva no ramo screeners-dados do GitHub.
const SCREENER_BR_URLS = [
  process.env.QUANT_SCREENER_BR_URL,
  'https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/screeners?market=BR&snapshot=1&universe=1',
  'https://raw.githubusercontent.com/meudiariotrade/diario-trader/screeners-dados/dados-publicos/screeners-BR.json',
].filter(Boolean);

function readJsonSafe(file, fallback) {
  try {
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {}
  return fallback;
}

function linhasDoSnapshot(json) {
  if (Array.isArray(json)) return json;
  // universe_rows = universo inteiro; rows = só o top 50 exibido.
  for (const k of ['universe_rows', 'rows', 'data']) if (Array.isArray(json?.[k]) && json[k].length) return json[k];
  return [];
}

async function fetchRowsBR(urls = SCREENER_BR_URLS, fetcher = fetch) {
  const falhas = [];
  for (const url of urls) {
    try {
      const res = await fetcher(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
      if (!res.ok) { falhas.push(`${new URL(url).host}: HTTP ${res.status}`); continue; }
      const rows = linhasDoSnapshot(await res.json());
      if (rows.length) return rows;
      falhas.push(`${new URL(url).host}: sem linhas`);
    } catch (e) {
      falhas.push(`${new URL(url).host}: ${e?.cause?.code || e?.message || e}`);
    }
  }
  throw new Error('Nenhuma fonte do screener BR respondeu (' + falhas.join('; ') + ')');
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

module.exports = { executarAtualizacao, fetchRowsBR, linhasDoSnapshot, SCREENER_BR_URLS };
