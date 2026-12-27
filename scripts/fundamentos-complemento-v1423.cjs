'use strict';
// v1423 — complemento público de cotação e fundamentos para os tickers da base CVM (DFP)
// que ficam fora do universo elegível do Screener BR. Roda só no GitHub Actions; o app lê o
// arquivo estático dados-publicos/fundamentos-complemento-br.json. Nenhuma chamada ao Supabase.
// Fonte gratuita: scanner público do TradingView (mesmas colunas do Screener v897).
// Nunca inventa valor: campo que a fonte não traz fica fora do registro; ticker sem resposta
// vai para "nao_encontrados" (sem negociação/cotação na B3).
const fs = require('node:fs');
const path = require('node:path');
const { scannerFields } = require('./screeners-publicos-v897.cjs');
const Motor = require('../src/shared/data-recovery-engine-v1409.js');

const ROOT = path.resolve(__dirname, '..');
const SAIDA = path.resolve(process.env.COMPLEMENTO_SAIDA || path.join(ROOT, 'dados-publicos', 'fundamentos-complemento-br.json'));
const CVM = path.join(ROOT, 'dados-publicos', 'cvm-historico.json');
const TICKER_OK = /^[A-Z]{4}\d{1,2}$/;
// Mesma ordem de colunas do Screener BR v897: scannerFields lê por posição.
const COLUNAS_BR = ['name', 'description', 'sector', 'market_cap_basic', 'return_on_equity', 'return_on_invested_capital', 'price_earnings_ttm',
  'dividends_yield_current', 'dividend_payout_ratio_ttm', 'price_book_fq', 'enterprise_value_ebitda_current',
  'free_cash_flow_ttm', 'net_margin_ttm', 'gross_margin_ttm', 'net_debt_to_ebitda_fq', 'RSI', 'EMA200', 'close', 'Perf.1Y', 'Perf.1M', 'average_volume_30d_calc'];
// v1424: EBITDA 12 meses e dívida líquida, pedidos à parte para que um campo novo nunca derrube a coleta principal.
const COLUNAS_EXTRA = ['ebitda', 'net_debt'];
// v1424: margem operacional e receita 12 meses (EBIT = margem × receita), também em consulta própria.
const COLUNAS_OPERACIONAL = ['operating_margin', 'total_revenue'];
// v1648: total_revenue / operating_margin do TradingView são do último ano fiscal, não 12 meses. Pede as colunas TTM
// (as mesmas do Screener v897 e do metricas-eua) e cai para as do ano fiscal, com receita_base = 'ano fiscal'.
// Se o scanner recusar as colunas TTM (HTTP 400), volta para COLUNAS_OPERACIONAL sem perder a coleta.
const COLUNAS_OPERACIONAL_TTM = [...COLUNAS_OPERACIONAL, 'total_revenue_ttm', 'operating_margin_ttm'];
const LOTE = 40;
const COBERTURA_MINIMA = 0.9; // fração de lotes que precisa responder para gravar o arquivo

function lerJson(p) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } }
const finito = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);

function listarTickers(cvm) {
  const set = new Set();
  for (const tk of Object.keys(cvm?.tickers || {})) {
    const t = String(tk).trim().toUpperCase();
    if (TICKER_OK.test(t)) set.add(t);
  }
  for (const [tk, cnpj] of Object.entries(Motor.FALLBACK_CVM_OFICIAL || {})) {
    if (cvm?.empresas?.[cnpj] && TICKER_OK.test(tk)) set.add(tk);
  }
  return [...set].sort();
}

// v1424: ações ON/PN que compõem as units da base CVM (ex.: ALUP11 -> ALUP3/ALUP4). Servem só como
// fonte de indicadores corporativos do mesmo CNPJ; não entram em "nao_encontrados".
function listarClassesDeUnits(cvm, base = listarTickers(cvm)) {
  const ja = new Set(base);
  const out = new Map();
  for (const tk of base) {
    const m = /^([A-Z]{4})11$/.exec(tk);
    const cnpj = cvm?.tickers?.[tk] || Motor.FALLBACK_CVM_OFICIAL?.[tk];
    if (!m || !cnpj) continue;
    for (const c of ['3', '4']) {
      const alvo = m[1] + c;
      if (!ja.has(alvo)) out.set(alvo, { unit: tk, cnpj: String(cnpj).replace(/\D/g, '') });
    }
  }
  return out;
}

async function consultarLote(tickers, tentativas = 2, colunas = COLUNAS_BR) {
  let erro = null;
  for (let t = 1; t <= tentativas; t++) {
    try {
      const r = await fetch('https://scanner.tradingview.com/brazil/scan', {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(18000),
        headers: { 'Content-Type': 'application/json', Origin: 'https://www.tradingview.com', Referer: 'https://www.tradingview.com/' },
        body: JSON.stringify({ symbols: { tickers: tickers.map((x) => 'BMFBOVESPA:' + x), query: { types: [] } }, columns: colunas }),
      });
      if (r.status === 429 || r.status === 403) throw Object.assign(new Error('Fonte bloqueada/limitada HTTP ' + r.status), { bloqueio: true });
      if (r.status === 400) throw Object.assign(new Error('Fonte recusou as colunas HTTP 400'), { colunas: true });
      if (!r.ok) throw new Error('Fonte HTTP ' + r.status);
      const d = await r.json();
      if (!Array.isArray(d?.data)) throw new Error('Scanner sem dados');
      return d.data;
    } catch (e) {
      erro = e;
      if (e.bloqueio || e.colunas) throw e;
      await new Promise((ok) => setTimeout(ok, 800 * t));
    }
  }
  throw erro;
}

function montarRegistro(ticker, item, hojeIso) {
  const campos = scannerFields('BR', ticker, item);
  if (!(finito(campos.preco_referencia) > 0)) return null; // sem cotação = sem negociação
  return {
    ticker,
    ...campos,
    fonte_principal: 'TradingView · complemento (GitHub)',
    fundamentais_em: hojeIso.slice(0, 10),
    preco_referencia_em: hojeIso,
  };
}

function aplicarOperacional(reg, item) {
  const v = Array.isArray(item?.d) ? item.d : [];
  const margemFy = finito(v[0]);
  const receitaFy = finito(v[1]);
  const receitaTtm = finito(v[2]); // v1648: só existe quando a consulta pediu COLUNAS_OPERACIONAL_TTM
  const margemTtm = finito(v[3]);
  // v1648: receita e margem do mesmo período (EBIT = margem × receita); TTM quando há as duas, senão ano fiscal.
  if (receitaTtm != null && margemTtm != null) {
    reg.margem_operacional = margemTtm; reg.receita_ttm = receitaTtm; reg.receita_base = 'ttm';
  } else if (receitaTtm != null) {
    reg.receita_ttm = receitaTtm; reg.receita_base = 'ttm';
    if (margemFy != null) { reg.margem_operacional = margemFy; reg.margem_operacional_base = 'ano fiscal'; }
  } else {
    if (margemFy != null) reg.margem_operacional = margemFy;
    if (receitaFy != null) { reg.receita_ttm = receitaFy; reg.receita_base = 'ano fiscal'; }
  }
  return reg;
}

function aplicarExtras(reg, item) {
  const v = Array.isArray(item?.d) ? item.d : [];
  const ebitda = finito(v[0]);
  const dl = finito(v[1]);
  if (ebitda != null) reg.ebitda_ttm = ebitda;
  if (dl != null) reg.divida_liquida = dl;
  return reg;
}

async function coletar(tickers, consultar = consultarLote, agora = new Date(), classes = new Map()) {
  const hojeIso = agora.toISOString();
  const rows = [];
  const naoEncontrados = [];
  const erros = [];
  let lotesOk = 0;
  let lotes = 0;
  let bloqueado = false;
  let extrasAtivos = true;
  let operacionalAtivo = true;
  let operacionalTtm = true; // v1648
  const lista = [...tickers, ...[...classes.keys()].filter((t) => !tickers.includes(t))];
  for (let i = 0; i < lista.length; i += LOTE) {
    const parte = lista.slice(i, i + LOTE);
    lotes++;
    try {
      const dados = await consultar(parte);
      lotesOk++;
      const porTicker = new Map();
      for (const item of dados) {
        const tk = String(item?.s || '').split(':').pop().trim().toUpperCase();
        if (parte.includes(tk)) porTicker.set(tk, item);
      }
      let extras = new Map();
      if (extrasAtivos) {
        try {
          const dx = await consultar(parte, 2, COLUNAS_EXTRA);
          for (const item of dx) extras.set(String(item?.s || '').split(':').pop().trim().toUpperCase(), item);
        } catch (e) {
          if (e?.bloqueio) throw e;
          if (e?.colunas) extrasAtivos = false;
          erros.push('extras: ' + String(e?.message || e).slice(0, 100));
        }
      }
      const operacional = new Map();
      if (operacionalAtivo) {
        try {
          let dx;
          try { dx = await consultar(parte, 2, operacionalTtm ? COLUNAS_OPERACIONAL_TTM : COLUNAS_OPERACIONAL); } catch (e) {
            if (!(e?.colunas && operacionalTtm)) throw e;
            operacionalTtm = false; // v1648: scanner recusou as colunas TTM → ano fiscal
            erros.push('operacional TTM: ' + String(e?.message || e).slice(0, 80));
            dx = await consultar(parte, 2, COLUNAS_OPERACIONAL);
          }
          for (const item of dx) operacional.set(String(item?.s || '').split(':').pop().trim().toUpperCase(), item);
        } catch (e) {
          if (e?.bloqueio) throw e;
          if (e?.colunas) operacionalAtivo = false;
          erros.push('operacional: ' + String(e?.message || e).slice(0, 100));
        }
      }
      for (const tk of parte) {
        const reg = porTicker.has(tk) ? montarRegistro(tk, porTicker.get(tk), hojeIso) : null;
        const classe = classes.get(tk);
        if (reg) {
          if (extras.has(tk)) aplicarExtras(reg, extras.get(tk));
          if (operacional.has(tk)) aplicarOperacional(reg, operacional.get(tk));
          if (classe) Object.assign(reg, { emissor_cnpj: classe.cnpj, classe_de_unit: classe.unit });
          rows.push(reg);
        } else if (!classe) naoEncontrados.push(tk);
      }
    } catch (e) {
      erros.push(String(e?.message || e).slice(0, 120));
      if (e?.bloqueio) { bloqueado = true; break; }
    }
  }
  return { rows, naoEncontrados, erros, lotes, lotesOk, bloqueado, hojeIso, extrasAtivos };
}

function montarArquivo(res, totalConsultados) {
  return {
    ok: true,
    versao: 1424,
    gerado_em: res.hojeIso,
    fonte: 'TradingView scanner público (BMFBOVESPA) · coleta no GitHub Actions',
    escopo: 'Tickers da base CVM DFP (cvm-historico.json) — complemento do Screener BR elegível',
    total_consultados: totalConsultados,
    total_com_cotacao: res.rows.length,
    rows: res.rows,
    nao_encontrados: res.naoEncontrados.sort(),
  };
}

async function main() {
  const cvm = lerJson(CVM);
  if (!cvm?.tickers) throw new Error('cvm-historico.json ausente ou inválido');
  const tickers = listarTickers(cvm);
  const res = await coletar(tickers, consultarLote, new Date(), listarClassesDeUnits(cvm, tickers));
  const cobertura = res.lotes ? res.lotesOk / res.lotes : 0;
  const resumo = { tickers: tickers.length, com_cotacao: res.rows.length, nao_encontrados: res.naoEncontrados.length, lotes: res.lotes, lotes_ok: res.lotesOk, bloqueado: res.bloqueado, extras: res.extrasAtivos, com_ebitda: res.rows.filter((r) => r.ebitda_ttm != null).length, com_margem_operacional: res.rows.filter((r) => r.margem_operacional != null).length, erros: res.erros.slice(0, 5) };
  console.log(JSON.stringify(resumo));
  if (res.bloqueado || cobertura < COBERTURA_MINIMA || res.rows.length < tickers.length * 0.3) {
    // Mantém o arquivo anterior: um retrato parcial faria tickers bons parecerem sem negociação.
    throw new Error('Coleta incompleta; arquivo anterior mantido');
  }
  /* v1754: momento e oscilação de 12 meses, pela mesma conta do robô dos Rankings. Sem eles não havia nota para a ação fora dos Rankings. */
  if (!process.env.COMPLEMENTO_SEM_YAHOO) {
    const S = require('./screeners-publicos-v897.cjs'), antes = new Map((lerJson(SAIDA)?.rows || []).map((r) => [r.ticker, r]));
    const L = res.rows.map((r) => ({ ...r })); const m = await S.momentumYahoo('BR', L), v = await S.volatilidadeYahoo(L); console.log(JSON.stringify({ momentum: m, oscilacao: v }));
    const novo = new Map(L.map((r) => [r.ticker, r])); for (const r of res.rows) for (const k of ['momentum_12_1', 'volatilidade_12m']) { const x = novo.get(r.ticker)?.[k] ?? antes.get(r.ticker)?.[k]; if (x != null) r[k] = x; }
  }
  fs.mkdirSync(path.dirname(SAIDA), { recursive: true });
  fs.writeFileSync(SAIDA, JSON.stringify(montarArquivo(res, tickers.length)));
}

if (require.main === module) main().catch((e) => { console.error('COMPLEMENTO NÃO GRAVADO: ' + String(e?.message || e)); process.exitCode = 1; });
module.exports = { listarTickers, listarClassesDeUnits, coletar, montarRegistro, montarArquivo, aplicarExtras, aplicarOperacional, COLUNAS_BR, COLUNAS_EXTRA, COLUNAS_OPERACIONAL, COLUNAS_OPERACIONAL_TTM };
