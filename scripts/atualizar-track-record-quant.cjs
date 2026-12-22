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

/* v1694: o estado era guardado numa chave que o motor não lê ('dt_rtq_mensal_v1'). Toda noite a carteira nascia de novo,
 * com preço de entrada igual ao de hoje, e o placar ficava parado em 100. */
const CHAVE_MENSAL = 'diario-carteira-mensal-v1122';
/** Pregão a que o preço pertence: antes das 13h UTC (10h de Brasília) o preço ainda é o do último fechamento. */
function pregaoDe(ts = Date.now()) {
  const d = new Date(ts); if (d.getUTCHours() < 13) d.setUTCDate(d.getUTCDate() - 1);
  while ([0, 6].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}
/** Fechamentos do Ibovespa por dia (Yahoo). */
async function ibovFechamentos(fetcher = fetch) {
  for (const h of ['query1', 'query2']) try {
    const r = await fetcher(`https://${h}.finance.yahoo.com/v8/finance/chart/%5EBVSP?range=2y&interval=1d`, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) continue; const x = (await r.json())?.chart?.result?.[0], c = x?.indicators?.quote?.[0]?.close || [], o = {};
    (x?.timestamp || []).forEach((t, i) => { if (c[i] > 0) o[new Date(t * 1000).toISOString().slice(0, 10)] = c[i]; }); if (Object.keys(o).length > 20) return o;
  } catch {}
  return null;
}
/** Ibovespa e CDI de cada dia do placar. Dia sem fechamento usa o anterior; o Ibovespa sem fonte fica como estava (nunca vira zero). */
function completarBenchmarks(hist, ibov, selic) {
  if (!hist.length) return hist; const ds = ibov ? Object.keys(ibov).sort() : [], fech = (d) => { let v = null; for (const k of ds) { if (k > d) break; v = ibov[k]; } return v; }, b0 = fech(hist[0].d);
  const uteis = (a, b) => { let n = 0; for (const x = new Date(a + 'T12:00:00Z'), z = new Date(b + 'T12:00:00Z'); x < z;) { x.setUTCDate(x.getUTCDate() + 1); if (![0, 6].includes(x.getUTCDay())) n++; } return n; };
  return hist.map((p, i) => { const f = fech(p.d), ant = i ? hist[i - 1] : null; const o = { ...p, ibov: b0 && f ? Math.round((f / b0) * 10000) / 100 : p.ibov ?? null }; if (!i) o.cdi = 100; else if (p.cdi == null) o.cdi = null; o._u = ant ? uteis(ant.d, p.d) : 0; return o; })
    .reduce((l, p) => { const { _u, ...o } = p; if (o.cdi == null) o.cdi = Math.round(l.at(-1).cdi * Math.pow(1 + selic / 100, _u / 252) * 10000) / 10000; l.push(o); return l; }, []);
}

async function executarAtualizacao(opts = {}) {
  const outPath = opts.outPath || OUT_DEFAULT;
  const macro = opts.macro || readJsonSafe(MACRO_PATH, { brasil: { selic_meta: { valor: 14.25 } } });
  const prev = opts.prevState || readJsonSafe(outPath, { histBench: [], posicoes: [], historico: [], rebalanceamentos: [] });

  // Cria localStorage isolado em memória hidratado com o estado auditável anterior
  const store = new Map();
  if (prev && (prev.posicoes?.length || prev.histBench?.length)) {
    store.set(CHAVE_MENSAL, JSON.stringify({
      mesRef: prev.mesRef || null,
      modeloVer: prev.modeloVer || null,
      cotaBase: prev.cotaBase || null,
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

    // O screener manda `preco_referencia`; o motor procura `preco` para quem saiu do ranking.
    const rows = (Array.isArray(opts.rows) ? opts.rows : await fetchRowsBR()).map((r) => (r.preco > 0 ? r : { ...r, preco: r.preco_referencia ?? r.price ?? null }));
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
    const hoje = opts.dataRef || pregaoDe();
    const selic = Number(macro?.brasil?.selic_meta?.valor) || 14.25;
    const cota = teses.cotaCarteira(cart);
    let histFinal = histPrev.filter((p) => p && p.d && p.d < hoje);
    histFinal.push({ d: hoje, cart: cota > 0 ? Math.round(cota * 100) / 100 : histFinal.at(-1)?.cart ?? 100, ibov: opts.ibovDiaPct != null && histFinal.length ? Math.round(histFinal.at(-1).ibov * (1 + opts.ibovDiaPct / 100) * 100) / 100 : null, cdi: null });
    const ibov = opts.ibovFech !== undefined ? opts.ibovFech : opts.dryRun ? null : await ibovFechamentos();
    histFinal = completarBenchmarks(histFinal, ibov, selic);
    const a0 = histFinal[0], z0 = histFinal.at(-1), var2 = (k) => (a0[k] > 0 && z0[k] > 0 ? Math.round((z0[k] / a0[k] - 1) * 10000) / 100 : null);

    const risco = teses.calcularMetricasRisco(histFinal);
    const out = {
      versao: 'v1694',
      atualizadoEm: new Date().toISOString(),
      mesRef: cart?.mesRef || prev.mesRef || hoje.slice(0, 7),
      modeloVer: cart?.modeloVer || null,
      criadaEm: cart?.criadaEm || prev.criadaEm || null,
      cotaBase: cart?.cotaBase || null,
      metodo: 'Cota encadeada, pesos iguais, só preço. Quem sai continua contando.',
      regime: cart?.regime || 'neutro',
      selicRef: cart?.bench?.selicRef ?? macro?.brasil?.selic_meta?.valor ?? 14.25,
      posicoes: (cart?.posicoes || []).map((p) => ({
        ticker: p.ticker, empresa: p.empresa, setor: p.setor, dy: p.dy ?? null,
        entradaEm: p.entradaEm, precoEntrada: p.precoEntrada, precoAtual: p.precoAtual,
        retornoPct: p.retornoPct, dyCarryPct: p.dyCarryPct ?? 0, retornoTotalPct: p.retornoTotalPct ?? p.retornoPct,
        saude5: p.saude5, fscore: p.fscore, scoreMensal: p.scoreMensal,
      })),
      histBench: histFinal.slice(-1500),
      bench: { ...risco, totalReturnPct: var2('cart'), ibovPct: var2('ibov'), cdiPct: var2('cdi'), alphaIbov: var2('cart') != null && var2('ibov') != null ? Math.round((var2('cart') - var2('ibov')) * 100) / 100 : null, ibovFonte: ibov ? 'Ibovespa, fechamento (Yahoo)' : 'Sem fonte hoje', selicRef: selic },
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

module.exports = { pregaoDe, completarBenchmarks, ibovFechamentos, CHAVE_MENSAL, executarAtualizacao, fetchRowsBR, linhasDoSnapshot, SCREENER_BR_URLS };
