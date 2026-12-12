#!/usr/bin/env node
/* v1518 — Backtest anual do preço justo (Bazin, Bazin dinâmico, novo Bazin, Graham).
 * Lê dados-publicos/cvm-historico.json, baixa preços MENSAIS do Yahoo e grava dados-publicos/backtest-preco-justo.json.
 * A lógica fica em src/analysis/backtest-preco-justo-v1518.js (pura, testada offline); aqui só há rede e arquivo.
 * Se faltar BOVA11 ou houver menos de 50 tickers com preço, o arquivo anterior não é tocado (saída 0 + aviso). */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const B = require('../src/analysis/backtest-preco-justo-v1518.js');
const ENTRADA = path.resolve('dados-publicos/cvm-historico.json');
const SAIDA = path.resolve('dados-publicos/backtest-preco-justo.json');
const HOSTS = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const PARALELO = 4, TENTATIVAS = 2, MIN_TICKERS = 50;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/** Resposta do chart do Yahoo → barras mensais [{t:'AAAA-MM', c, a, v}] (só linhas com close válido).
 * O "close" do Yahoo já vem ajustado por desdobramentos futuros; para comparar com as ações em circulação da CVM
 * daquela data, desfaz os desdobramentos posteriores a cada barra (c × Π numerador/denominador; volume ÷ o mesmo fator). */
export function barras(j) {
  const r = j?.chart?.result?.[0];
  const ts = r?.timestamp, q = r?.indicators?.quote?.[0], adj = r?.indicators?.adjclose?.[0]?.adjclose;
  if (!Array.isArray(ts) || !q || !Array.isArray(q.close)) return [];
  const splits = Object.values(r?.events?.splits || {})
    .map((s) => ({ d: +s.date, f: +s.numerator / +s.denominator }))
    .filter((s) => Number.isFinite(s.d) && Number.isFinite(s.f) && s.f > 0 && s.f !== 1);
  const out = [];
  for (let i = 0; i < ts.length; i++) {
    const c = q.close[i], a = Array.isArray(adj) && adj[i] != null ? adj[i] : c;
    if (!(c > 0) || !(a > 0)) continue;
    const fim = i + 1 < ts.length ? ts[i + 1] : Infinity; // desdobramentos a partir do mês seguinte
    const fator = splits.filter((s) => s.d >= fim).reduce((p, s) => p * s.f, 1);
    const v = Number.isFinite(q.volume?.[i]) ? q.volume[i] : 0;
    out.push({ t: new Date(ts[i] * 1000).toISOString().slice(0, 7), c: c * fator, a, v: v / fator });
  }
  return out;
}

async function baixar(ticker) {
  for (let tent = 0; tent < TENTATIVAS; tent++) {
    for (const h of HOSTS) {
      try {
        const url = `https://${h}/v8/finance/chart/${encodeURIComponent(ticker + '.SA')}?range=12y&interval=1mo&events=div,split`;
        const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(30000) });
        if (r.status === 404) return null; // ticker inexistente: não adianta repetir
        if (!r.ok) continue;
        const b = barras(await r.json());
        if (b.length) return b;
      } catch { /* tenta o próximo host / a próxima rodada */ }
    }
    await espera(1000);
  }
  return null;
}

async function main() {
  const hist = JSON.parse(fs.readFileSync(ENTRADA, 'utf8'));
  const tickers = [...new Set(Object.keys(hist.tickers || {}).filter((t) => !/11$/.test(t)).concat(B.PADRAO.ref))];
  const precos = {}, sem = [];
  let i = 0;
  await Promise.all(Array.from({ length: PARALELO }, async () => {
    while (i < tickers.length) {
      const t = tickers[i++];
      const b = await baixar(t);
      if (b) precos[t] = b; else sem.push(t);
    }
  }));
  const comPreco = Object.keys(precos).filter((t) => t !== B.PADRAO.ref).length;
  if (!precos[B.PADRAO.ref] || comPreco < MIN_TICKERS) {
    console.warn(`AVISO: BOVA11 ${precos[B.PADRAO.ref] ? 'ok' : 'ausente'}; ${comPreco} tickers com preço (mínimo ${MIN_TICKERS}). Arquivo anterior mantido.`);
    return;
  }
  const res = B.simular(hist, precos);
  const out = {
    versao: 1518,
    gerado_em: new Date().toISOString(),
    periodo: res.periodo,
    parametros: res.parametros,
    fontes: ['CVM DFP (dados-publicos/cvm-historico.json)', 'Yahoo Finance chart v8, barras mensais (close, adjclose, volume)'],
    advertencias: [...res.advertencias, ...(hist.advertencias || [])],
    metodos: res.metodos,
    referencia: res.referencia,
    universoPorAno: res.universoPorAno,
    cobertura: { ...res.cobertura, tickersSolicitados: tickers.length, tickersSemPreco: sem.sort() },
  };
  // Não regrava se nada mudou além de gerado_em (evita commit à toa).
  try {
    const ant = JSON.parse(fs.readFileSync(SAIDA, 'utf8'));
    if (JSON.stringify({ ...ant, gerado_em: 0 }) === JSON.stringify({ ...out, gerado_em: 0 })) { console.log('Sem mudanças.'); return; }
  } catch { /* primeiro arquivo */ }
  fs.writeFileSync(SAIDA, JSON.stringify(out) + '\n');
  console.log(`OK: ${comPreco} tickers com preço, ${sem.length} sem preço; ${res.periodo?.de} a ${res.periodo?.ate}.`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.warn('AVISO: falha no backtest:', e.message); });
