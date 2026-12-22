/* v820 — Juros e DI na Cloudflare (gerado de supabase/functions/juros/index.ts, só a parte de dados).
   Sem auth nem Supabase: dados públicos do Banco Central e do scanner do TradingView. */
import { enriquecerJurosV1310, tickersV1310 } from './copom-di-v1310.mjs';
import { fedImplicitoV1693, tickersFedV1693 } from './fedwatch-v1693.mjs';
// Função JUROS — arquivo único para colar no editor do Supabase (Edge Functions → juros → index.ts)

// ===== curva =====
// supabase/functions/juros/curva.ts
// Regras puras (sem rede): vértices do DI1, dias úteis, PU, taxa a termo, leitura do scanner do TradingView,
// Selic (desde quando), calendário do Copom. Testado em curva.test.ts.

export const COD_MES = 'FGHJKMNQUVXZ';
const pad = (n        ) => String(n).padStart(2, '0');
export const iso = (d      ) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const dia = (y        , m        , d        ) => new Date(Date.UTC(y, m, d, 12));

// ---------- feriados nacionais (base dos dias úteis da B3) ----------
function pascoa(y        ) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
    h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
    mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return dia(y, mo - 1, da);
}
const FER                              = {};
export function feriados(y        )              {
  if (FER[y]) return FER[y];
  const s = new Set        ();
  [[0, 1], [3, 21], [4, 1], [8, 7], [9, 12], [10, 2], [10, 15], [10, 20], [11, 25]].forEach(([m, d]) => s.add(iso(dia(y, m, d))));
  const P = pascoa(y);
  [-48, -47, -2, 60].forEach((n) => { const d = new Date(P); d.setUTCDate(d.getUTCDate() + n); s.add(iso(d)); });
  return (FER[y] = s);
}
export const diaUtil = (d      ) => { const w = d.getUTCDay(); return w !== 0 && w !== 6 && !feriados(d.getUTCFullYear()).has(iso(d)); };
/** Vencimento do DI1: 1º dia útil do mês. */
export function vencimento(y        , m        )       { const d = dia(y, m, 1); while (!diaUtil(d)) d.setUTCDate(d.getUTCDate() + 1); return d; }
/** Dias úteis de hoje (inclusive) até o vencimento (exclusive), convenção usada no PU do DI1. */
export function diasUteis(hoje      , venc      )         {
  const d = dia(hoje.getUTCFullYear(), hoje.getUTCMonth(), hoje.getUTCDate()), v = dia(venc.getUTCFullYear(), venc.getUTCMonth(), venc.getUTCDate());
  let n = 0;
  while (d < v) { if (diaUtil(d)) n++; d.setUTCDate(d.getUTCDate() + 1); }
  return n;
}
export const pu = (taxa        , du        ) => 1e5 / Math.pow(1 + taxa / 100, du / 252);
export const termo = (t1        , d1        , t2        , d2        ) =>
  (Math.pow(Math.pow(1 + t2 / 100, d2 / 252) / Math.pow(1 + t1 / 100, d1 / 252), 252 / (d2 - d1)) - 1) * 100;

// ---------- vértices consultados ----------
                                                                                                          
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
/** Janeiro dos próximos 10 anos + abril, julho e outubro do ano que vem (sensíveis aos próximos Copom). */
export function vertices(hoje      )            {
  const y = hoje.getUTCFullYear(), out            = [];
  const add = (ano        , mes        ) => out.push({
    tk: `BMFBOVESPA:DI1${COD_MES[mes]}${ano}`, cod: `DI1${COD_MES[mes]}${String(ano).slice(2)}`, rotulo: `${MES[mes]}/${String(ano).slice(2)}`,
    venc: iso(vencimento(ano, mes)), ano, mes,
  });
  for (let k = 1; k <= 10; k++) {
    add(y + k, 0);
    if (k === 1) [3, 6, 9].forEach((m) => add(y + 1, m));
  }
  return out.sort((a, b) => a.venc.localeCompare(b.venc));
}

// ---------- scanner do TradingView ----------
                                                                                                                      
export const COLUNAS = ['close', 'change', 'change_abs', 'description', 'update_mode'];
const n = (x         ) => (typeof x === 'number' && isFinite(x) ? x : null);
/** Lê {data:[{s, d:[close, change%, change_abs, description, update_mode]}]}. */
export function leScanner(j     )                   {
  const m = new Map             ();
  for (const it of Array.isArray(j?.data) ? j.data : []) {
    const d = Array.isArray(it?.d) ? it.d : [];
    const close = n(d[0]);
    if (!it?.s || close == null) continue;
    m.set(String(it.s).toUpperCase(), { s: String(it.s), close, chp: n(d[1]), cha: n(d[2]), desc: typeof d[3] === 'string' ? d[3] : '', atraso: String(d[4] || '').startsWith('delayed') });
  }
  return m;
}
/** Primeira cotação disponível numa lista de alternativas (ex.: FEF da SGX, senão minério da COMEX). */
export function primeira(m                  , alts          )                                 {
  for (let i = 0; i < alts.length; i++) { const c = m.get(alts[i].toUpperCase()); if (c) return { ...c, alt: i }; }
  return null;
}
/** Contratos de minério: 1º e 2º vencimento (SGX FEF; alternativa COMEX TIO, mesmo minério 62% Fe). */
export function minerio(hoje      )                                     {
  const y = hoje.getUTCFullYear(), m = hoje.getUTCMonth();
  const c = (k        , pre        ) => { const mm = (m + k) % 12, yy = y + Math.floor((m + k) / 12); return `${pre}${COD_MES[mm]}${yy}`; };
  return {
    fef1: ['SGX:FEF1!', c(0, 'SGX:FEF'), 'COMEX:TIO1!', c(0, 'COMEX:TIO')],
    fef2: ['SGX:FEF2!', c(1, 'SGX:FEF'), 'COMEX:TIO2!', c(1, 'COMEX:TIO')],
  };
}

// ---------- curva ----------
                                                                                                                                                                                          
export function montaCurva(m                  , vs           , hoje      )          {
  const out          = [];
  for (const v of vs) {
    const c = m.get(v.tk.toUpperCase());
    if (!c || !(c.close > 0 && c.close < 100)) continue;
    const du = diasUteis(hoje, new Date(v.venc + 'T12:00:00Z'));
    if (du <= 0) continue;
    const prev = out[out.length - 1];
    out.push({
      cod: v.cod, rotulo: v.rotulo, venc: v.venc, du, taxa: c.close,
      var_pb: c.cha == null ? null : Math.round(c.cha * 1000) / 10, ant: c.cha == null ? null : +(c.close - c.cha).toFixed(3),
      pu: +pu(c.close, du).toFixed(2), termo: prev && du > prev.du ? +termo(prev.taxa, prev.du, c.close, du).toFixed(3) : null, atraso: c.atraso,
    });
  }
  return out;
}
/** Taxa interpolada (flat forward, padrão da B3) num prazo em dias úteis. */
export function interpola(c         , du        )                {
  if (!c.length) return null;
  if (du <= c[0].du) return c[0].taxa;
  for (let i = 1; i < c.length; i++) {
    const a = c[i - 1], b = c[i];
    if (du <= b.du) {
      const fa = Math.pow(1 + a.taxa / 100, a.du / 252), fb = Math.pow(1 + b.taxa / 100, b.du / 252);
      const f = fa * Math.pow(fb / fa, (du - a.du) / (b.du - a.du));
      return (Math.pow(f, 252 / du) - 1) * 100;
    }
  }
  return c[c.length - 1].taxa;
}
/** Resumo da curva: inclinação (longo − curto), formato e quanto o mercado espera até o 1º vértice. */
export function leitura(c         , cdi               ) {
  if (c.length < 2) return null;
  const curto = c[0], longo = c.reduce((a, b) => (b.du > a.du ? b : a)), meio = c.find((p) => p.du >= 500) || c[Math.floor(c.length / 2)];
  const incl = Math.round((longo.taxa - curto.taxa) * 100);
  const forma = incl > 50 ? 'positiva (longos acima dos curtos)' : incl < -50 ? 'invertida (mercado espera cortes de juros)' : 'quase plana';
  const vars = c.map((p) => p.var_pb).filter((x)              => x != null);
  const media = vars.length ? Math.round(vars.reduce((a, b) => a + b, 0) / vars.length * 10) / 10 : null;
  const dia = media == null ? null : media > 3 ? 'abrindo (taxas subindo)' : media < -3 ? 'fechando (taxas caindo)' : 'estável';
  return {
    curto: curto.cod, longo: longo.cod, meio: meio.cod, inclinacao_pb: incl, forma, var_media_pb: media, dia,
    curto_vs_cdi_pb: cdi == null ? null : Math.round((curto.taxa - cdi) * 100),
    taxa_1a: (() => { const t = interpola(c, 252); return t == null ? null : +t.toFixed(3); })(),
  };
}

// ---------- Selic ----------
                                          
/** dd/mm/aaaa -> aaaa-mm-dd */
export const dataBR = (s        ) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s || ''); return m ? `${m[3]}-${m[2]}-${m[1]}` : s; };
/** Última meta, desde quando está nela e a mudança anterior (pb). A série vem em ordem de data. */
export function selicInfo(s      ) {
  if (!s.length) return null;
  const ult = s[s.length - 1];
  let i = s.length - 1;
  while (i > 0 && s[i - 1].v === ult.v) i--;
  const ant = i > 0 ? s[i - 1].v : null;
  return { v: ult.v, d: ult.d, desde: s[i].d, ant, mud_pb: ant == null ? null : Math.round((ult.v - ant) * 100), completo: i > 0 };
}
export const juroReal = (nominal        , inflacao        ) => ((1 + nominal / 100) / (1 + inflacao / 100) - 1) * 100;

// ---------- Copom (datas oficiais divulgadas pelo BC; atualizar quando sair o calendário do ano seguinte) ----------
export const COPOM                     = [
  ['2026-01-27', '2026-01-28'], ['2026-03-17', '2026-03-18'], ['2026-04-28', '2026-04-29'], ['2026-06-16', '2026-06-17'],
  ['2026-08-04', '2026-08-05'], ['2026-09-15', '2026-09-16'], ['2026-11-03', '2026-11-04'], ['2026-12-08', '2026-12-09'],
  // 2027: calendário divulgado pelo BC em 23/06/2026
  ['2027-01-26', '2027-01-27'], ['2027-03-16', '2027-03-17'], ['2027-04-27', '2027-04-28'], ['2027-06-15', '2027-06-16'],
  ['2027-08-03', '2027-08-04'], ['2027-09-21', '2027-09-22'], ['2027-10-26', '2027-10-27'], ['2027-12-07', '2027-12-08'],
];
export function copom(hojeIso        ) {
  const prox = COPOM.find((r) => r[1] >= hojeIso) || null;
  const ult = [...COPOM].reverse().find((r) => r[1] < hojeIso) || null;
  const dd = (a        , b        ) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
  return {
    proxima: prox ? { inicio: prox[0], decisao: prox[1], dias: dd(hojeIso, prox[1]) } : null,
    ultima: ult ? { decisao: ult[1] } : null,
    restantes_ano: COPOM.filter((r) => r[1] >= hojeIso && r[1].slice(0, 4) === hojeIso.slice(0, 4)).length,
  };
}
/** Janela de datas para o SGS (o BC limita "últimos" a 20 e janelas a 10 anos). */
export function janela(hoje      , anos        ) {
  const f = (d      ) => `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
  const ini = new Date(hoje); ini.setUTCFullYear(ini.getUTCFullYear() - anos);
  return { ini: f(ini), fim: f(hoje) };
}

// ---------- Focus (expectativas do mercado, API Olinda do BC) ----------
                                                                                                                              
/** Mediana mais recente de Selic e IPCA para o ano corrente e o seguinte. */
export function focusAnual(rows              , ano        ) {
  const ok = (rows || []).filter((r) => r && r.Data && typeof r.Mediana === 'number');
  if (!ok.length) return null;
  const data = ok.map((r) => r.Data ).sort().at(-1) ;
  const pega = (ind        , y        ) => {
    const r = ok.filter((x) => x.Indicador === ind && String(x.DataReferencia) === String(y)).sort((a, b) => b.Data .localeCompare(a.Data ))[0];
    return r ? r.Mediana  : null;
  };
  // mesma mediana uma semana antes (para mostrar se o mercado subiu ou baixou a projeção)
  const semana = new Date(Date.parse(data + 'T12:00:00Z') - 7 * 864e5).toISOString().slice(0, 10);
  const antes = (ind        , y        ) => {
    const r = ok.filter((x) => x.Indicador === ind && String(x.DataReferencia) === String(y) && x.Data  <= semana).sort((a, b) => b.Data .localeCompare(a.Data ))[0];
    return r ? r.Mediana  : null;
  };
  const par = (ind        ) => ({ [ano]: pega(ind, ano), [ano + 1]: pega(ind, ano + 1) }), parAnt = (ind        ) => ({ [ano]: antes(ind, ano), [ano + 1]: antes(ind, ano + 1) });
  return {
    data, semana,
    selic: par('Selic'), ipca: par('IPCA'), pib: par('PIB Total'), cambio: par('Câmbio'),
    ant: { selic: parAnt('Selic'), ipca: parAnt('IPCA'), pib: parAnt('PIB Total'), cambio: parAnt('Câmbio') },
  };
}
/** Mediana do Focus para a próxima reunião do Copom ("R7/2026" = 7ª reunião de 2026). */
export function focusReuniao(rows              , hojeIso        ) {
  const i = COPOM.findIndex((r) => r[1] >= hojeIso);
  if (i < 0) return null;
  const ano = COPOM[i][1].slice(0, 4), nome = `R${COPOM.filter((r) => r[1].slice(0, 4) === ano && r[1] <= COPOM[i][1]).length}/${ano}`;
  const r = (rows || []).filter((x) => x && x.Reuniao === nome && typeof x.Mediana === 'number').sort((a, b) => String(b.Data).localeCompare(String(a.Data)))[0];
  return r ? { reuniao: nome, mediana: r.Mediana , data: r.Data  } : null;
}

// ===== segurança =====
// seguranca.ts — login obrigatório, limite de uso por pessoa e comparação de segredo em tempo constante.
// Copiado em cada função (cada função do Supabase é publicada sozinha). Testes em seguranca.test.ts.
const SGS = 'https://api.bcb.gov.br/dados/serie/bcdata.sgs.';
const OLINDA = 'https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36';
const TTL_BC = 60 * 60 * 1000, TTL_FOCUS = 3 * 60 * 60 * 1000, TTL_TV = 3 * 60 * 1000;

// ---------- Banco Central ----------
                                           
async function sgs(n        , q        ) {
  const r = await fetch(`${SGS}${n}/dados${q}${q.includes('?') ? '&' : '?'}formato=json`, { headers: { Accept: 'application/json', 'User-Agent': UA }, signal: AbortSignal.timeout(15_000) });
  if (!r.ok) throw new Error(`BCB ${n}: ${r.status}`);
  const j = (await r.json())         ;
  const out = (Array.isArray(j) ? j : []).map((p) => ({ d: p.data, v: parseFloat(p.valor) })).filter((p) => isFinite(p.v));
  if (!out.length) throw new Error(`BCB ${n}: sem dados`);
  return out;
}
const ultimos = (n        , k        ) => sgs(n, `/ultimos/${Math.min(20, k)}`);

let cBC                                                    = null;
async function bancoCentral(hoje      ) {
  if (cBC && Date.now() - cBC.ts < TTL_BC) return cBC.o;
  const jn = janela(hoje, 3);
  const [sel, over, cdi, ipca12, ipcaMes, ptax] = await Promise.allSettled([
    sgs(432, `?dataInicial=${jn.ini}&dataFinal=${jn.fim}`).catch(() => ultimos(432, 20)), // janela de datas; se falhar, ao menos o valor atual
    ultimos(1178, 1), ultimos(4389, 1), ultimos(13522, 1), ultimos(433, 12), ultimos(1, 1),
  ]);
  const o                          = {};
  if (sel.status === 'fulfilled') o.selic = selicInfo(sel.value);
  if (over.status === 'fulfilled') o.over = over.value.at(-1);
  if (cdi.status === 'fulfilled') o.cdi = cdi.value.at(-1);
  if (ipca12.status === 'fulfilled') o.ipca12 = ipca12.value.at(-1);
  if (ipcaMes.status === 'fulfilled') o.ipcaMes = { ...ipcaMes.value.at(-1) , hist: ipcaMes.value.map((p) => ({ m: p.d.slice(3), v: p.v })) };
  if (ptax.status === 'fulfilled') o.ptax = ptax.value.at(-1);
  const erros = [sel, over, cdi, ipca12, ipcaMes, ptax].filter((x) => x.status === 'rejected').map((x) => String((x                         ).reason?.message || x));
  if (erros.length) o.erros_bc = erros;
  if (!o.selic && !o.cdi && !o.ipca12) throw new Error('Não consegui ler o Banco Central agora.');
  cBC = { ts: Date.now(), o };
  return o;
}

// ---------- Focus ----------
let cFocus                                    = null;
async function olinda(recurso        , filtro        , select        , top        ) {
  const url = `${OLINDA}${recurso}?$top=${top}&$filter=${encodeURIComponent(filtro)}&$orderby=${encodeURIComponent('Data desc')}&$select=${select}&$format=json`;
  const r = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': UA }, signal: AbortSignal.timeout(15_000) });
  if (!r.ok) throw new Error('Focus ' + r.status);
  return ((await r.json())?.value || [])         ;
}
async function focus(hoje      ) {
  if (cFocus && Date.now() - cFocus.ts < TTL_FOCUS) return cFocus.o;
  const y = hoje.getUTCFullYear(), hj = iso(hoje);
  const [an, i12, reu] = await Promise.allSettled([
    olinda('ExpectativasMercadoAnuais', `(Indicador eq 'Selic' or Indicador eq 'IPCA' or Indicador eq 'PIB Total' or Indicador eq 'Câmbio') and baseCalculo eq 0`, 'Indicador,Data,DataReferencia,Mediana', 600),
    olinda('ExpectativasMercadoInflacao12Meses', `Indicador eq 'IPCA' and Suavizada eq 'S' and baseCalculo eq 0`, 'Indicador,Data,Mediana', 1),
    olinda('ExpectativasMercadoSelic', `baseCalculo eq 0`, 'Indicador,Data,Reuniao,Mediana', 30),
  ]);
  const o                          = {};
  if (an.status === 'fulfilled') Object.assign(o, focusAnual(an.value, y) || {});
  if (i12.status === 'fulfilled' && i12.value[0]) o.ipca12m = { v: i12.value[0].Mediana, data: i12.value[0].Data };
  if (reu.status === 'fulfilled') o.reuniao = focusReuniao(reu.value, hj);
  if (!Object.keys(o).length) throw new Error('Focus indisponível');
  cFocus = { ts: Date.now(), o };
  return o;
}

// ---------- TradingView ----------
const MERCADOS = ['futures', 'cfd', 'bond', 'global'];
let cTV                                             = null;
async function scanner(tickers          )                            {
  if (cTV && Date.now() - cTV.ts < TTL_TV) return cTV.m;
  const body = JSON.stringify({ symbols: { tickers, query: { types: [] } }, columns: COLUNAS });
  const rs = await Promise.allSettled(MERCADOS.map(async (mk) => {
    const r = await fetch(`https://scanner.tradingview.com/${mk}/scan`, {
      method: 'POST', body, signal: AbortSignal.timeout(12_000),
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', Origin: 'https://www.tradingview.com', Referer: 'https://www.tradingview.com/', 'User-Agent': UA },
    });
    if (!r.ok) throw new Error(mk + ' ' + r.status);
    return leScanner(await r.json());
  }));
  const m = new Map             ();
  for (const r of rs) if (r.status === 'fulfilled') for (const [k, v] of r.value) if (!m.has(k)) m.set(k, v);
  if (!m.size) { if (cTV) return cTV.m; throw new Error('TradingView não respondeu'); }
  cTV = { ts: Date.now(), m };
  return m;
}

async function carrega() {
  const hoje = new Date(), hj = iso(hoje);
  const vs = vertices(hoje), mi = minerio(hoje);
  const outros = { wti: ['TVC:USOIL', 'NYMEX:CL1!'], brent: ['TVC:UKOIL', 'ICEEUR:BRN1!'], fef1: mi.fef1, fef2: mi.fef2, dce: ['DCE:I1!'], ust2: ['TVC:US02Y'], ust10: ['TVC:US10Y'], ust30: ['TVC:US30Y'], dxy: ['TVC:DXY'] };
  const tickers = [...vs.map((v) => v.tk), 'BMFBOVESPA:DI11!', ...Object.values(outros).flat(), ...tickersV1310(hoje), ...tickersFedV1693(hoje)];
  const [bc, fo, tv] = await Promise.allSettled([bancoCentral(hoje), focus(hoje), scanner(tickers)]);
  const o                          = { fonte: 'Banco Central do Brasil (SGS e Focus) e TradingView', gerado: hoje.toISOString() };
  if (bc.status === 'fulfilled') Object.assign(o, bc.value); else o.erro_bc = String(bc.reason?.message || bc.reason);
  if (fo.status === 'fulfilled') o.focus = fo.value;
  o.copom = copom(hj);
  const s = o.selic                             , i12 = o.ipca12                             , cdi = o.cdi                             ;
  if (s && i12) o.real = juroReal(s.v, i12.v);
  if (tv.status === 'fulfilled') {
    const m = tv.value;
    const curva = montaCurva(m, vs, hoje);
    o.curva = curva;
    o.curva_info = leitura(curva, cdi ? cdi.v : null);
    const ci = o.curva_info                                     ;
    const f = o.focus                                           ;
    if (ci && ci.taxa_1a != null && f && f.ipca12m) o.real_exante = { v: juroReal(ci.taxa_1a, f.ipca12m.v), taxa_1a: ci.taxa_1a, ipca_esp: f.ipca12m.v };
    const cot                          = {};
    for (const [k, alts] of Object.entries(outros)) { const c = primeira(m, alts); if (c) cot[k] = c; }
    o.cot = cot;
    o.tv = { ok: true, simbolos: m.size };
    const zq = {}; for (const k of tickersFedV1693(hoje)) { const c = m.get(k); if (c?.close > 0) zq[k] = c.close; }
    const fed = fedImplicitoV1693(zq, hoje); if (fed) o.fed_prob = fed; // v1693: Fed Watch sem login
  } else o.tv = { ok: false, erro: String(tv.reason?.message || tv.reason) };
  return enriquecerJurosV1310(o, tv.status === 'fulfilled' ? tv.value : null, hoje);
}

export async function coletarJuros(){ return carrega(); }
