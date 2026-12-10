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
  'free_cash_flow_ttm', 'net_margin_ttm', 'net_debt_to_ebitda_fq', 'RSI', 'EMA200', 'close', 'Perf.1Y', 'Perf.1M', 'average_volume_30d_calc'];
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

async function consultarLote(tickers, tentativas = 2) {
  let erro = null;
  for (let t = 1; t <= tentativas; t++) {
    try {
      const r = await fetch('https://scanner.tradingview.com/brazil/scan', {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(18000),
        headers: { 'Content-Type': 'application/json', Origin: 'https://www.tradingview.com', Referer: 'https://www.tradingview.com/' },
        body: JSON.stringify({ symbols: { tickers: tickers.map((x) => 'BMFBOVESPA:' + x), query: { types: [] } }, columns: COLUNAS_BR }),
      });
      if (r.status === 429 || r.status === 403) throw Object.assign(new Error('Fonte bloqueada/limitada HTTP ' + r.status), { bloqueio: true });
      if (!r.ok) throw new Error('Fonte HTTP ' + r.status);
      const d = await r.json();
      if (!Array.isArray(d?.data)) throw new Error('Scanner sem dados');
      return d.data;
    } catch (e) {
      erro = e;
      if (e.bloqueio) throw e;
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

async function coletar(tickers, consultar = consultarLote, agora = new Date()) {
  const hojeIso = agora.toISOString();
  const rows = [];
  const naoEncontrados = [];
  const erros = [];
  let lotesOk = 0;
  let lotes = 0;
  let bloqueado = false;
  for (let i = 0; i < tickers.length; i += LOTE) {
    const parte = tickers.slice(i, i + LOTE);
    lotes++;
    try {
      const dados = await consultar(parte);
      lotesOk++;
      const porTicker = new Map();
      for (const item of dados) {
        const tk = String(item?.s || '').split(':').pop().trim().toUpperCase();
        if (parte.includes(tk)) porTicker.set(tk, item);
      }
      for (const tk of parte) {
        const reg = porTicker.has(tk) ? montarRegistro(tk, porTicker.get(tk), hojeIso) : null;
        if (reg) rows.push(reg);
        else naoEncontrados.push(tk);
      }
    } catch (e) {
      erros.push(String(e?.message || e).slice(0, 120));
      if (e?.bloqueio) { bloqueado = true; break; }
    }
  }
  return { rows, naoEncontrados, erros, lotes, lotesOk, bloqueado, hojeIso };
}

function montarArquivo(res, totalConsultados) {
  return {
    ok: true,
    versao: 1423,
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
  const res = await coletar(tickers);
  const cobertura = res.lotes ? res.lotesOk / res.lotes : 0;
  const resumo = { tickers: tickers.length, com_cotacao: res.rows.length, nao_encontrados: res.naoEncontrados.length, lotes: res.lotes, lotes_ok: res.lotesOk, bloqueado: res.bloqueado, erros: res.erros.slice(0, 5) };
  console.log(JSON.stringify(resumo));
  if (res.bloqueado || cobertura < COBERTURA_MINIMA || res.rows.length < tickers.length * 0.3) {
    // Mantém o arquivo anterior: um retrato parcial faria tickers bons parecerem sem negociação.
    throw new Error('Coleta incompleta; arquivo anterior mantido');
  }
  fs.mkdirSync(path.dirname(SAIDA), { recursive: true });
  fs.writeFileSync(SAIDA, JSON.stringify(montarArquivo(res, tickers.length)));
}

if (require.main === module) main().catch((e) => { console.error('COMPLEMENTO NÃO GRAVADO: ' + String(e?.message || e)); process.exitCode = 1; });
module.exports = { listarTickers, coletar, montarRegistro, montarArquivo, COLUNAS_BR };
