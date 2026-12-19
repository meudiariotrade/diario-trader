#!/usr/bin/env node
/**
 * v1629 — Dados das sub-abas de Commodities do Terminal (CMDS).
 *
 * Gera dados-publicos/commodities-terminal.json com o que as sub-abas precisam e que o
 * commodities-intel.json não tem: técnico (regime, estocástico, faixa do mês), curva de
 * vencimentos (M1→M4), estoques semanais da EIA, crack 3:2:1, complexo soja (oil share e
 * crush pelos futuros), sazonalidade medida em 10 anos e ENSO (NOAA ONI).
 *
 * Nada vai para o Supabase. Roda no GitHub Actions; o app só lê o JSON público.
 * Fontes gratuitas sem chave: TradingView Scanner, FRED (EIA), Yahoo Finance (histórico)
 * e NOAA CPC. Dado ausente fica null: nunca inventado.
 *
 * Prévia (PR): COMMODITIES_TERMINAL_PREVIA=1 e COMMODITIES_TERMINAL_SAIDA=<arquivo>.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PREVIA = process.env.COMMODITIES_TERMINAL_PREVIA === '1';
const OUT = process.env.COMMODITIES_TERMINAL_SAIDA || path.join(ROOT, 'dados-publicos', 'commodities-terminal.json');
const UA = { 'User-Agent': 'Mozilla/5.0 (DiarioTrader dados públicos)' };

const num = (v) => { if (v === null || v === undefined || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
const r2 = (v, d = 2) => { const n = num(v); return n == null ? null : +n.toFixed(d); };

/* ---------- Catálogos ---------- */
export const TECNICO_ATIVOS = Object.freeze([
  { id: 'milho_b3', s: 'BMFBOVESPA:CCM1!' },
  { id: 'boi_b3', s: 'BMFBOVESPA:BGI1!' },
  { id: 'cafe_b3', s: 'BMFBOVESPA:ICF1!' },
  { id: 'milho_cbot', s: 'CBOT:ZC1!' },
  { id: 'soja_cbot', s: 'CBOT:ZS1!' },
  { id: 'boi_cme', s: 'CME:LE1!' },
  { id: 'cafe_ny', s: 'ICEUS:KC1!' },
  { id: 'acucar_ny', s: 'ICEUS:SB1!' },
  { id: 'brent', s: 'ICEEUR:BRN1!' },
  { id: 'wti', s: 'NYMEX:CL1!' },
  { id: 'gas_natural', s: 'NYMEX:NG1!' },
  { id: 'ouro', s: 'TVC:GOLD' },
  { id: 'cobre', s: 'COMEX:HG1!' },
]);

export const CURVAS = Object.freeze([
  { id: 'milho_b3', raiz: 'BMFBOVESPA:CCM', unidade: 'R$/sc' },
  { id: 'boi_b3', raiz: 'BMFBOVESPA:BGI', unidade: 'R$/@' },
  { id: 'milho_cbot', raiz: 'CBOT:ZC', unidade: '¢/bu' },
  { id: 'boi_cme', raiz: 'CME:LE', unidade: '¢/lb' },
  { id: 'brent', raiz: 'ICEEUR:BRN', unidade: 'US$/bbl' },
  { id: 'wti', raiz: 'NYMEX:CL', unidade: 'US$/bbl' },
]);

/* Termômetro risk-on/risk-off: foto do fechamento (o app troca pelo preço ao vivo quando tem). */
export const TERMOMETRO = Object.freeze({
  global: [
    { id: 'spx', s: 'SP:SPX', nome: 'S&P 500', peso: 1, sinal: 1 },
    { id: 'ndx', s: 'NASDAQ:NDX', nome: 'Nasdaq 100', peso: 1, sinal: 1 },
    { id: 'vix', s: 'TVC:VIX', nome: 'VIX', peso: 1, sinal: -1 },
    { id: 'cobre', s: 'COMEX:HG1!', nome: 'Cobre', peso: 1, sinal: 1 },
    { id: 'ouro', s: 'TVC:GOLD', nome: 'Ouro', peso: 1, sinal: -1 },
  ],
  amplitude: ['DJ:DJI', 'XETR:DAX', 'TVC:UKX', 'EURONEXT:PX1', 'TVC:SX5E', 'TVC:NI225', 'TVC:HSI', 'SSE:000001', 'ASX:XJO', 'BMV:ME'],
  brasil: [
    { id: 'ibov', s: 'BMFBOVESPA:IBOV', nome: 'Ibovespa', peso: 1, sinal: 1 },
    { id: 'usdbrl', s: 'FX_IDC:USDBRL', nome: 'Dólar (USD/BRL)', peso: 1, sinal: -1 },
  ],
});

export const SAZONAL_ATIVOS = Object.freeze([
  { id: 'milho_cbot', y: 'ZC=F', nome: 'Milho (CBOT)' },
  { id: 'soja_cbot', y: 'ZS=F', nome: 'Soja (CBOT)' },
  { id: 'boi_cme', y: 'LE=F', nome: 'Boi (CME)' },
  { id: 'cafe_ny', y: 'KC=F', nome: 'Café (ICE NY)' },
  { id: 'acucar_ny', y: 'SB=F', nome: 'Açúcar (ICE NY)' },
  { id: 'brent', y: 'BZ=F', nome: 'Petróleo Brent' },
  { id: 'ouro', y: 'GC=F', nome: 'Ouro (COMEX)' },
]);

export const EIA_SERIES = Object.freeze([
  { id: 'cru', fred: 'WCESTUS1', nome: 'Petróleo cru (comercial, sem SPR)' },
  { id: 'destilados', fred: 'WDISTUS1', nome: 'Destilados (diesel)' },
  { id: 'gasolina', fred: 'WGTSTUS1', nome: 'Gasolina total' },
]);

/* ---------- Cálculos puros (testados) ---------- */
const MES_CODIGO = 'FGHJKMNQUVXZ';
const MES_ROT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** Contratos com vencimento explícito dos próximos 14 meses (ex.: CBOT:ZCH2027). A bolsa só devolve os que existem. */
export function contratosCandidatos(raiz, agora = new Date()) {
  const out = [];
  const y0 = agora.getUTCFullYear(), m0 = agora.getUTCMonth();
  // Depois do dia 10 o contrato do mês corrente já venceu ou está no fim: a curva começa no mês seguinte.
  for (let i = agora.getUTCDate() > 10 ? 1 : 0; i < 15; i++) {
    const m = (m0 + i) % 12, y = y0 + Math.floor((m0 + i) / 12);
    out.push(`${raiz}${MES_CODIGO[m]}${y}`);
  }
  return out;
}

export function lerContrato(sym) {
  const m = /([FGHJKMNQUVXZ])(\d{4})$/.exec(String(sym || ''));
  if (!m) return null;
  const mes = MES_CODIGO.indexOf(m[1]);
  return { ym: Number(m[2]) * 12 + mes, rot: MES_ROT[mes] + '/' + m[2].slice(2) };
}

/** Crack 3:2:1 em US$/barril: (2×RB + 1×HO) em US$/galão × 42, menos 3×WTI, dividido por 3. */
export function crack321(rbGal, hoGal, wtiBbl) {
  const rb = num(rbGal), ho = num(hoGal), cl = num(wtiBbl);
  if (!(rb > 0) || !(ho > 0) || !(cl > 0)) return null;
  return r2((2 * rb * 42 + ho * 42 - 3 * cl) / 3);
}

/** Complexo soja pelos futuros CBOT: óleo ZL (¢/lb), farelo ZM (US$/t curta), grão ZS (¢/bu). */
export function complexoSoja(zlCentsLb, zmUsdTon, zsCentsBu) {
  const zl = num(zlCentsLb), zm = num(zmUsdTon), zs = num(zsCentsBu);
  if (!(zl > 0) || !(zm > 0)) return null;
  const oleo = (zl / 100) * 11; // 11 lb de óleo por bushel
  const farelo = zm * 0.022; // 44 lb de farelo por bushel (44/2000 t)
  const oilShare = (oleo / (oleo + farelo)) * 100;
  const crush = zs > 0 ? oleo + farelo - zs / 100 : null;
  return { oleo_usd_bu: r2(oleo, 3), farelo_usd_bu: r2(farelo, 3), oil_share_pct: r2(oilShare, 1), crush_usd_bu: r2(crush, 3) };
}

/** Estrutura da curva: M1 → último vencimento disponível. */
export function estruturaCurva(pontos) {
  const v = (pontos || []).filter((p) => num(p?.preco) > 0);
  if (v.length < 2) return null;
  const a = v[0].preco, b = v[v.length - 1].preco;
  const pct = ((b - a) / a) * 100;
  const tipo = Math.abs(pct) < 0.25 ? 'PLANA' : pct > 0 ? 'CONTANGO' : 'BACKWARDATION';
  return { tipo, spread_pct: r2(pct), de: v[0].rot, ate: v[v.length - 1].rot };
}

/** Regime pelo ADX (≥ 25 tendência, ≤ 20 lateral) com direção pelas médias e pelo DI. */
export function regimeTecnico(t) {
  const adx = num(t?.adx), sma20 = num(t?.sma20), sma50 = num(t?.sma50), px = num(t?.preco);
  const dip = num(t?.di_mais), dim = num(t?.di_menos);
  let direcao = 'indefinida';
  if (px != null && sma20 != null && sma50 != null) {
    if (px > sma20 && sma20 > sma50) direcao = 'alta';
    else if (px < sma20 && sma20 < sma50) direcao = 'baixa';
  } else if (dip != null && dim != null) direcao = dip > dim ? 'alta' : 'baixa';
  if (adx == null) return { regime: null, direcao, adx: null };
  const regime = adx >= 25 ? 'TENDÊNCIA' : adx <= 20 ? 'LATERAL' : 'TRANSIÇÃO';
  return { regime, direcao, adx: r2(adx, 1) };
}

/** Posição do preço na faixa de 1 mês (0 = mínima, 100 = máxima) e zona. */
export function zonaFaixa(preco, minimo, maximo) {
  const p = num(preco), lo = num(minimo), hi = num(maximo);
  if (p == null || lo == null || hi == null || !(hi > lo)) return null;
  const pos = Math.max(0, Math.min(100, ((p - lo) / (hi - lo)) * 100));
  const zona = pos >= 80 ? 'PERTO DA MÁXIMA' : pos <= 20 ? 'PERTO DA MÍNIMA' : 'MEIO DA FAIXA';
  return { posicao_pct: r2(pos, 0), zona, suporte: lo, resistencia: hi };
}

/**
 * Sazonalidade a partir de fechamentos diários [{t (s), c}]: retorno médio por mês,
 * % de anos em alta e curva acumulada no ano por semana (média, mínima, máxima e ano atual).
 * Só anos completos entram na média; o ano corrente fica separado.
 */
export function calcularSazonalidade(rows, anosMax = 10, agora = new Date()) {
  const pts = (rows || []).filter((r) => r && num(r.t) > 0 && num(r.c) > 0).sort((a, b) => a.t - b.t);
  if (pts.length < 300) return null;
  const anoAtual = agora.getUTCFullYear();
  const porAno = new Map();
  for (const p of pts) {
    const d = new Date(p.t * 1000);
    const y = d.getUTCFullYear();
    if (!porAno.has(y)) porAno.set(y, []);
    porAno.get(y).push({ d, c: p.c });
  }
  const anos = [...porAno.keys()].sort((a, b) => a - b);
  const completos = anos.filter((y) => y < anoAtual && porAno.has(y - 1)).slice(-anosMax);
  if (completos.length < 3) return null;

  const ultimoDe = (lista, filtro) => { let x = null; for (const it of lista) if (filtro(it)) x = it; return x; };
  const meses = Array.from({ length: 12 }, () => []);
  const semanas = Array.from({ length: 53 }, () => []);
  for (const y of completos) {
    const ant = porAno.get(y - 1); const lista = porAno.get(y);
    const base = ant[ant.length - 1].c;
    let prevMes = base;
    for (let m = 0; m < 12; m++) {
      const fim = ultimoDe(lista, (it) => it.d.getUTCMonth() === m);
      if (fim) { meses[m].push(((fim.c / prevMes) - 1) * 100); prevMes = fim.c; }
    }
    for (let w = 0; w < 53; w++) {
      const lim = Date.UTC(y, 0, 1 + (w + 1) * 7);
      const ate = ultimoDe(lista, (it) => it.d.getTime() < lim);
      if (ate) semanas[w].push(((ate.c / base) - 1) * 100);
    }
  }
  const media = (a) => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
  const mediana = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const k = Math.floor(s.length / 2); return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
  const mesesOut = meses.map((arr, m) => ({ mes: m + 1, media: r2(media(arr)), mediana: r2(mediana(arr)), pct_alta: arr.length ? r2((arr.filter((x) => x > 0).length / arr.length) * 100, 0) : null, n: arr.length }));
  const semanasOut = semanas.slice(0, 52).map((arr, w) => ({ sem: w + 1, media: r2(media(arr)), min: arr.length ? r2(Math.min(...arr)) : null, max: arr.length ? r2(Math.max(...arr)) : null }));

  let atual = [];
  if (porAno.has(anoAtual) && porAno.has(anoAtual - 1)) {
    const ant = porAno.get(anoAtual - 1); const lista = porAno.get(anoAtual);
    const base = ant[ant.length - 1].c;
    for (let w = 0; w < 52; w++) {
      const ini = Date.UTC(anoAtual, 0, 1 + w * 7);
      if (ini > agora.getTime()) break;
      const lim = Date.UTC(anoAtual, 0, 1 + (w + 1) * 7);
      const ate = ultimoDe(lista, (it) => it.d.getTime() < lim);
      atual.push(ate ? r2(((ate.c / base) - 1) * 100) : null);
    }
  }
  const ultimo = pts[pts.length - 1];
  return {
    anos: completos.length,
    periodo: `${completos[0]}–${completos[completos.length - 1]}`,
    meses: mesesOut,
    semanas: semanasOut,
    ano_atual: { ano: anoAtual, semanas: atual, ytd_pct: atual.length ? atual.filter((x) => x != null).slice(-1)[0] ?? null : null },
    ultimo_fechamento: { data: new Date(ultimo.t * 1000).toISOString().slice(0, 10), preco: r2(ultimo.c, 4) },
  };
}

/** Estoques semanais: último, variação semanal, contra o ano anterior e contra a média de 5 anos da mesma semana. */
export function resumirEstoques(serie) {
  const s = (serie || []).filter((p) => p && p.d && num(p.v) != null);
  if (s.length < 2) return null;
  const ult = s[s.length - 1], ant = s[s.length - 2];
  const tUlt = Date.parse(ult.d + 'T00:00:00Z');
  const mesmaSemana = (anos) => {
    const alvo = tUlt - anos * 364 * 86400000;
    let best = null, dist = Infinity;
    for (const p of s) { const dd = Math.abs(Date.parse(p.d + 'T00:00:00Z') - alvo); if (dd < dist) { dist = dd; best = p; } }
    return dist <= 5 * 86400000 ? best : null;
  };
  const ano1 = mesmaSemana(1);
  const cinco = [1, 2, 3, 4, 5].map(mesmaSemana).filter(Boolean);
  const media5 = cinco.length === 5 ? cinco.reduce((a, p) => a + p.v, 0) / 5 : null;
  return {
    data: ult.d,
    valor_mil_bbl: ult.v,
    var_semana_mil_bbl: r2(ult.v - ant.v, 0),
    vs_ano_ant_pct: ano1 ? r2(((ult.v - ano1.v) / ano1.v) * 100, 1) : null,
    vs_media5a_pct: media5 ? r2(((ult.v - media5) / media5) * 100, 1) : null,
    serie_52s: s.slice(-52).map((p) => [p.d, p.v]),
  };
}

/** ENSO pelo ONI da NOAA (texto "SEAS YR TOTAL ANOM"). */
export function resumirOni(txt) {
  const linhas = String(txt || '').split('\n').map((l) => l.trim().split(/\s+/)).filter((a) => a.length >= 4 && /^[A-Z]{3}$/.test(a[0]) && /^\d{4}$/.test(a[1]) && Number.isFinite(Number(a[3])));
  if (!linhas.length) return null;
  const ult = linhas.slice(-12).map((a) => ({ tri: a[0], ano: +a[1], anom: +Number(a[3]).toFixed(2) }));
  const v = ult[ult.length - 1].anom;
  const fase = v >= 0.5 ? 'EL NIÑO' : v <= -0.5 ? 'LA NIÑA' : 'NEUTRO';
  return { ultimo: ult[ult.length - 1], fase, ultimos_12: ult };
}

/* ---------- Coleta ---------- */
async function tvScan(tickers, columns) {
  try {
    const r = await fetch('https://scanner.tradingview.com/global/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...UA },
      body: JSON.stringify({ symbols: { tickers }, columns }),
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) { console.warn('[tv] HTTP', r.status, columns.slice(0, 3).join(',')); return {}; }
    const j = await r.json();
    const out = {};
    for (const row of j?.data || []) {
      if (!row?.s) continue;
      const o = {};
      columns.forEach((c, i) => { o[c] = row.d?.[i] ?? null; });
      out[row.s] = o;
    }
    return out;
  } catch (e) { console.warn('[tv] falhou', String(e?.message || e)); return {}; }
}

/** Pede as colunas em grupos: uma coluna recusada não derruba as outras. */
async function tvScanGrupos(tickers, grupos) {
  const res = {};
  for (const cols of grupos) {
    const part = await tvScan(tickers, cols);
    for (const [s, o] of Object.entries(part)) res[s] = Object.assign(res[s] || {}, o);
  }
  return res;
}

async function fredCsv(id) {
  try {
    const r = await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(id)}`, { headers: { 'User-Agent': 'DiarioTrader/1.0' }, signal: AbortSignal.timeout(30000) });
    if (!r.ok) { console.warn('[fred]', id, 'HTTP', r.status); return []; }
    const txt = await r.text();
    if (PREVIA) console.log('[fred]', id, txt.length, 'bytes', JSON.stringify(txt.slice(0, 80)));
    return txt.trim().split('\n').slice(1).map((l) => l.split(',')).filter((a) => a.length >= 2 && Number.isFinite(Number(a[1]))).map((a) => ({ d: a[0].trim(), v: Number(a[1]) }));
  } catch (e) { console.warn('[fred]', id, String(e?.message || e)); return []; }
}

/** Reserva da EIA: tabela histórica semanal da própria EIA (HTML do dnav), quando o FRED recusa. */
export function lerTabelaEiaSemanal(html) {
  const out = [];
  const linhas = String(html || '').split(/<tr[\s>]/i);
  for (const ln of linhas) {
    const ym = /(\d{4})-([A-Z][a-z]{2})/.exec(ln);
    if (!ym) continue;
    const ano = Number(ym[1]);
    const cel = [...ln.matchAll(/<td[^>]*>([^<]*)<\/td>/gi)].map((x) => x[1].replace(/&nbsp;/g, ' ').trim());
    for (let i = 0; i < cel.length - 1; i++) {
      const d = /^(\d{2})\/(\d{2})$/.exec(cel[i]);
      const v = Number(String(cel[i + 1]).replace(/,/g, ''));
      if (d && Number.isFinite(v) && cel[i + 1] !== '') {
        const mes = Number(d[1]);
        const anoCerto = (ym[2] === 'Jan' && mes === 12) ? ano - 1 : ano;
        out.push({ d: `${anoCerto}-${d[1]}-${d[2]}`, v });
      }
    }
  }
  const visto = new Map();
  for (const p of out) visto.set(p.d, p);
  return [...visto.values()].sort((a, b) => a.d.localeCompare(b.d));
}

async function eiaSemanal(id) {
  try {
    const r = await fetch(`https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?n=PET&s=${encodeURIComponent(id)}&f=W`, { headers: UA, signal: AbortSignal.timeout(30000) });
    if (!r.ok) { console.warn('[eia]', id, 'HTTP', r.status); return []; }
    const html = await r.text();
    const serie = lerTabelaEiaSemanal(html);
    if (PREVIA) console.log('[eia]', id, html.length, 'bytes', serie.length, 'semanas', JSON.stringify(serie.slice(-2)));
    return serie;
  } catch (e) { console.warn('[eia]', id, String(e?.message || e)); return []; }
}

async function yahooDiario(sym) {
  for (const host of ['query1', 'query2']) {
    try {
      const r = await fetch(`https://${host}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=11y&interval=1d`, { headers: UA, signal: AbortSignal.timeout(20000) });
      if (!r.ok) continue;
      const j = await r.json();
      const res = j?.chart?.result?.[0];
      const ts = res?.timestamp || []; const cl = res?.indicators?.quote?.[0]?.close || [];
      const rows = ts.map((t, i) => ({ t, c: cl[i] })).filter((x) => num(x.c) > 0);
      if (rows.length) return rows;
    } catch {}
  }
  return [];
}

async function noaaOni() {
  try {
    const r = await fetch('https://www.cpc.ncep.noaa.gov/data/indices/oni.ascii.txt', { headers: UA, signal: AbortSignal.timeout(20000) });
    return r.ok ? resumirOni(await r.text()) : null;
  } catch { return null; }
}

async function main() {
  const agora = new Date();
  const hoje = agora.toISOString().slice(0, 10);

  // 1) Técnico diário + estocástico de 120 min
  const tecSyms = TECNICO_ATIVOS.map((a) => a.s);
  const tecRaw = await tvScanGrupos(tecSyms, [
    ['close', 'change', 'SMA20', 'SMA50', 'SMA200'],
    ['RSI', 'Stoch.K', 'Stoch.D', 'ADX', 'ADX+DI', 'ADX-DI'],
    ['Perf.W', 'Perf.1M', 'Perf.3M', 'Perf.YTD'],
    ['High.1M', 'Low.1M', 'price_52_week_high', 'price_52_week_low'],
    ['Stoch.K|120', 'Stoch.D|120', 'RSI|120'],
    ['Stoch.K|60', 'Stoch.D|60', 'RSI|60'],
  ]);
  const tecnico = {};
  for (const a of TECNICO_ATIVOS) {
    const o = tecRaw[a.s];
    if (!o || num(o.close) == null) continue;
    const t = {
      simbolo: a.s,
      preco: num(o.close), var_pct: r2(o.change),
      sma20: r2(o.SMA20, 4), sma50: r2(o.SMA50, 4), sma200: r2(o.SMA200, 4),
      rsi: r2(o.RSI, 1), stoch_k: r2(o['Stoch.K'], 1), stoch_d: r2(o['Stoch.D'], 1),
      stoch_k_120: r2(o['Stoch.K|120'], 1), stoch_d_120: r2(o['Stoch.D|120'], 1), rsi_120: r2(o['RSI|120'], 1),
      stoch_k_60: r2(o['Stoch.K|60'], 1), stoch_d_60: r2(o['Stoch.D|60'], 1),
      adx: r2(o.ADX, 1), di_mais: r2(o['ADX+DI'], 1), di_menos: r2(o['ADX-DI'], 1),
      perf: { semana: r2(o['Perf.W']), mes: r2(o['Perf.1M']), tri: r2(o['Perf.3M']), ano: r2(o['Perf.YTD']) },
      max_1m: num(o['High.1M']), min_1m: num(o['Low.1M']), max_52s: num(o.price_52_week_high), min_52s: num(o.price_52_week_low),
    };
    t.regime = regimeTecnico(t);
    t.zona = zonaFaixa(t.preco, t.min_1m, t.max_1m);
    tecnico[a.id] = t;
  }

  // 2) Curvas M1→M4, energia e complexo soja (um pedido só de fechamento)
  const curvaSyms = CURVAS.flatMap((c) => contratosCandidatos(c.raiz, agora));
  const extraSyms = ['NYMEX:RB1!', 'NYMEX:HO1!', 'NYMEX:CL1!', 'CBOT:ZL1!', 'CBOT:ZM1!', 'CBOT:ZS1!'];
  const termSyms = [...TERMOMETRO.global, ...TERMOMETRO.brasil].map((x) => x.s).concat(TERMOMETRO.amplitude);
  const fech = await tvScan([...new Set([...curvaSyms, ...extraSyms, ...termSyms])], ['close', 'change']);
  const pxTv = (s) => num(fech[s]?.close);
  if (PREVIA) console.log('[curvas] retornaram:', curvaSyms.filter((s) => fech[s]).join(' ') || 'nenhum');
  const curvas = {};
  for (const c of CURVAS) {
    const pontos = contratosCandidatos(c.raiz, agora)
      .map((sym) => ({ sym, info: lerContrato(sym) }))
      .filter((x) => x.info && pxTv(x.sym) > 0)
      .sort((a, b) => a.info.ym - b.info.ym)
      .slice(0, 5)
      .map((x) => ({ rot: x.info.rot, simbolo: x.sym, preco: pxTv(x.sym) }));
    if (pontos.length >= 2) curvas[c.id] = { unidade: c.unidade, pontos, estrutura: estruturaCurva(pontos) };
  }
  const rb = pxTv('NYMEX:RB1!'), ho = pxTv('NYMEX:HO1!'), cl = pxTv('NYMEX:CL1!');
  const soja = complexoSoja(pxTv('CBOT:ZL1!'), pxTv('CBOT:ZM1!'), pxTv('CBOT:ZS1!'));

  const termometro = {
    data: hoje,
    componentes: [...TERMOMETRO.global.map((x) => ({ ...x, grupo: 'global' })), ...TERMOMETRO.brasil.map((x) => ({ ...x, grupo: 'brasil' }))]
      .map((x) => ({ id: x.id, simbolo: x.s, nome: x.nome, grupo: x.grupo, sinal: x.sinal, var_pct: r2(fech[x.s]?.change) })),
    amplitude: TERMOMETRO.amplitude.map((s) => ({ simbolo: s, var_pct: r2(fech[s]?.change) })).filter((x) => x.var_pct != null),
  };

  // 3) EIA (FRED) — estoques semanais
  const eia = {};
  for (const e of EIA_SERIES) {
    let serie = await fredCsv(e.fred);
    if (serie.length < 10) serie = await eiaSemanal(e.fred);
    const res = resumirEstoques(serie);
    if (res) eia[e.id] = { nome: e.nome, fred: e.fred, ...res };
  }

  // 4) Sazonalidade (Yahoo, 10 anos completos)
  const sazonalidade = {};
  for (const a of SAZONAL_ATIVOS) {
    const rows = await yahooDiario(a.y);
    const sz = calcularSazonalidade(rows, 10, agora);
    if (sz) sazonalidade[a.id] = { nome: a.nome, simbolo_yahoo: a.y, ...sz };
  }

  // 5) ENSO
  const enso = await noaaOni();

  const payload = {
    versao: 'v1629',
    atualizado_em: agora.toISOString(),
    nota: 'Dados públicos para as sub-abas de Commodities do Terminal. Futuros e físico nunca são misturados; dado ausente fica vazio.',
    fontes: {
      tecnico: 'TradingView Scanner (diário e 120 min)',
      curvas: 'TradingView Scanner (contratos contínuos M1–M4)',
      energia: 'TradingView Scanner (NYMEX RB, HO, CL)',
      eia: 'EIA Weekly Petroleum Status Report (FRED ou tabela histórica da EIA)',
      sazonalidade: 'Yahoo Finance (fechamento diário, anos completos)',
      enso: 'NOAA CPC — Oceanic Niño Index (ONI)',
    },
    tecnico,
    curvas,
    energia: {
      data: hoje,
      wti_usd_bbl: r2(cl), rb_usd_gal: r2(rb, 4), ho_usd_gal: r2(ho, 4),
      crack_321_usd_bbl: crack321(rb, ho, cl),
      eia,
    },
    soja_complexo: soja ? { data: hoje, fonte: 'Futuros CBOT (ZL, ZM, ZS) · não é preço físico', ...soja } : null,
    termometro,
    sazonalidade,
    enso,
  };

  // Uma fonte fora do ar não apaga o que já estava salvo: a seção vazia volta da última coleta.
  let anterior = null;
  try { anterior = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos', 'commodities-terminal.json'), 'utf8')); } catch {}
  if (anterior) {
    const vazio = (v) => v == null || (typeof v === 'object' && !Object.keys(v).length);
    for (const k of ['tecnico', 'curvas', 'sazonalidade', 'enso', 'soja_complexo']) {
      if (vazio(payload[k]) && !vazio(anterior[k])) payload[k] = anterior[k];
    }
    if (vazio(payload.energia.eia) && !vazio(anterior.energia?.eia)) payload.energia.eia = anterior.energia.eia;
    if (payload.energia.crack_321_usd_bbl == null && anterior.energia?.crack_321_usd_bbl != null) {
      Object.assign(payload.energia, { data: anterior.energia.data, wti_usd_bbl: anterior.energia.wti_usd_bbl, rb_usd_gal: anterior.energia.rb_usd_gal, ho_usd_gal: anterior.energia.ho_usd_gal, crack_321_usd_bbl: anterior.energia.crack_321_usd_bbl });
    }
    if (!payload.termometro.componentes.some((c) => c.var_pct != null) && anterior.termometro) payload.termometro = anterior.termometro;
  }

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(payload) + '\n', 'utf8');
  const resumo = {
    tecnico: Object.keys(tecnico).length,
    com_estocastico_120: Object.values(tecnico).filter((t) => t.stoch_k_120 != null).length,
    com_estocastico_60: Object.values(tecnico).filter((t) => t.stoch_k_60 != null).length,
    com_adx: Object.values(tecnico).filter((t) => t.adx != null).length,
    precos: Object.fromEntries(Object.entries(tecnico).map(([k, t]) => [k, `${t.preco} k=${t.stoch_k} k120=${t.stoch_k_120} k60=${t.stoch_k_60} ${t.regime?.regime} ${t.zona?.zona}`])),
    curvas: Object.fromEntries(Object.entries(curvas).map(([k, v]) => [k, v.pontos.map((p) => p.preco).join(' → ') + ' ' + (v.estrutura?.tipo || '')])),
    crack: payload.energia.crack_321_usd_bbl,
    eia: Object.fromEntries(Object.entries(eia).map(([k, v]) => [k, `${v.data} ${v.valor_mil_bbl} (${v.var_semana_mil_bbl})`])),
    soja: soja,
    termometro: termometro.componentes.map((c) => `${c.id}:${c.var_pct}`).join(' ') + ` amplitude=${termometro.amplitude.length}`,
    sazonal: Object.fromEntries(Object.entries(sazonalidade).map(([k, v]) => [k, `${v.periodo} ytd=${v.ano_atual.ytd_pct}`])),
    enso: enso ? `${enso.ultimo.tri} ${enso.ultimo.ano} ${enso.ultimo.anom} ${enso.fase}` : null,
    bytes: fs.statSync(OUT).size,
  };
  console.log((PREVIA ? '[prévia] ' : '') + '[commodities-terminal] ' + JSON.stringify(resumo, null, 2));
  if (!Object.keys(tecnico).length && !Object.keys(sazonalidade).length) {
    console.error('[commodities-terminal] nenhuma fonte respondeu');
    process.exit(1);
  }
}

const ehPrincipal = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (ehPrincipal) main().catch((e) => { console.error(e); process.exit(1); });
