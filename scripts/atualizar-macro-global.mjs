#!/usr/bin/env node
/* v1315 — Macro global por país para o mapa do Terminal e para os conselheiros (Schwartz/Dalio).
   Gera dados-publicos/macro-global.json no GitHub Actions (o Worker da Cloudflare e o sandbox não alcançam
   todas essas fontes). Zero Supabase, zero chave paga. Cada valor carrega fonte e período.

   Fontes, por ordem de preferência:
   - Juros básicos: BIS (WS_CBPOL, mensal). Países do euro usam o BCE (área XM).
   - Inflação 12 meses: BIS (WS_LONG_CPI, 771 = variação anual) → FMI (PCPIPCH, anual).
   - Desemprego: OCDE (mensal) → Eurostat (mensal, UE) → FMI (LUR, anual) → Banco Mundial (anual).
   - PIB: OCDE (trimestral, contra o mesmo tri do ano anterior) → Eurostat (trimestral) → FMI (NGDP_RPCH, anual).
   - Dívida bruta do governo / PIB: FMI (GGXWDG_NGDP, anual). */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { inflateRawSync } from 'node:zlib';

const OUT = path.resolve('dados-publicos/macro-global.json');
const UA = { 'User-Agent': 'DiarioTrader/1.0 (dados públicos)', Accept: '*/*' };

/* Países do mapa (código numérico ISO usado no SVG) + zona do euro. [num, nome, iso2, iso3, euro] */
export const PAISES_V1315 = [
  ['840', 'EUA', 'US', 'USA'], ['124', 'Canadá', 'CA', 'CAN'], ['484', 'México', 'MX', 'MEX'], ['076', 'Brasil', 'BR', 'BRA'],
  ['032', 'Argentina', 'AR', 'ARG'], ['152', 'Chile', 'CL', 'CHL'], ['170', 'Colômbia', 'CO', 'COL'], ['604', 'Peru', 'PE', 'PER'],
  ['826', 'Reino Unido', 'GB', 'GBR'], ['276', 'Alemanha', 'DE', 'DEU', 1], ['250', 'França', 'FR', 'FRA', 1], ['380', 'Itália', 'IT', 'ITA', 1],
  ['724', 'Espanha', 'ES', 'ESP', 1], ['528', 'Holanda', 'NL', 'NLD', 1], ['756', 'Suíça', 'CH', 'CHE'], ['752', 'Suécia', 'SE', 'SWE'],
  ['620', 'Portugal', 'PT', 'PRT', 1], ['578', 'Noruega', 'NO', 'NOR'], ['616', 'Polônia', 'PL', 'POL'], ['792', 'Turquia', 'TR', 'TUR'],
  ['392', 'Japão', 'JP', 'JPN'], ['156', 'China', 'CN', 'CHN'], ['410', 'Coreia do Sul', 'KR', 'KOR'], ['356', 'Índia', 'IN', 'IND'],
  ['036', 'Austrália', 'AU', 'AUS'], ['554', 'Nova Zelândia', 'NZ', 'NZL'], ['710', 'África do Sul', 'ZA', 'ZAF'], ['682', 'Arábia Saudita', 'SA', 'SAU'],
  ['360', 'Indonésia', 'ID', 'IDN'], ['764', 'Tailândia', 'TH', 'THA'], ['458', 'Malásia', 'MY', 'MYS'], ['643', 'Rússia', 'RU', 'RUS'],
  ['158', 'Taiwan', 'TW', 'TWN'], ['XM', 'Zona do Euro', 'XM', 'EA20'],
].map(([num, n, iso2, iso3, euro]) => ({ num, n, iso2, iso3, euro: !!euro }));

const num = (x) => { const v = Number(String(x ?? '').trim()); return String(x ?? '').trim() !== '' && Number.isFinite(v) ? v : null; };
const r2 = (v) => Math.round(v * 100) / 100;

async function pega(url, accept = 'application/json', ms = 30000) {
  let ult;
  for (let i = 0; i < 2; i++) {
    try {
      const res = await fetch(url, { headers: { ...UA, Accept: accept }, signal: AbortSignal.timeout(ms) });
      if (!res.ok) throw new Error(`HTTP ${res.status} em ${new URL(url).host}`);
      return res;
    } catch (e) { ult = e; await new Promise((ok) => setTimeout(ok, 1500)); }
  }
  throw ult;
}

/* ---------- Leitores (puros, testados) ---------- */
/** CSV SDMX do BIS → { REF_AREA: [[período, valor]] } em ordem de tempo. */
export function leSdmxCsv(csv) {
  const L = String(csv || '').split(/\r?\n/).filter(Boolean);
  if (!L.length) return {};
  const sp = (l) => (l.match(/("([^"]|"")*"|[^,]*)(,|$)/g) || []).map((c) => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"'));
  const h = sp(L[0]).map((x) => x.split(':')[0].trim().toUpperCase());
  const ia = h.indexOf('REF_AREA'), it = h.indexOf('TIME_PERIOD'), iv = h.indexOf('OBS_VALUE');
  if (ia < 0 || it < 0 || iv < 0) return {};
  const out = {};
  for (const l of L.slice(1)) {
    const c = sp(l), v = num(c[iv]);
    if (v == null || !c[it]) continue;
    (out[c[ia].split(':')[0].trim()] ??= []).push([c[it].trim(), v]);
  }
  for (const k of Object.keys(out)) out[k].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return out;
}
/** SDMX-JSON da OCDE (dimensionAtObservation=AllDimensions) → { REF_AREA: pontos }. */
export function leOecd(j) {
  const data = j?.data ?? j, st = data?.structures?.[0] ?? data?.structure, dims = st?.dimensions?.observation || [];
  const obs = data?.dataSets?.[0]?.observations || {}, ia = dims.findIndex((d) => d.id === 'REF_AREA'), it = dims.findIndex((d) => d.id === 'TIME_PERIOD');
  if (ia < 0 || it < 0) return {};
  const out = {};
  for (const [k, v] of Object.entries(obs)) {
    const idx = k.split(':').map(Number), val = num(v?.[0]);
    if (val == null) continue;
    const area = dims[ia].values[idx[ia]]?.id, per = dims[it].values[idx[it]]?.id;
    if (area && per) (out[area] ??= []).push([per, val]);
  }
  for (const k of Object.keys(out)) {
    const m = new Map(out[k]); // séries duplicadas (ajustes diferentes) → último valor por período
    out[k] = [...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  }
  return out;
}
/** JSON-stat do Eurostat com dimensão geo → { GEO: pontos }. */
export function leEurostatGeo(j) {
  const geo = j?.dimension?.geo?.category?.index, t = j?.dimension?.time?.category?.index, v = j?.value, ids = j?.id, size = j?.size;
  if (!geo || !t || !v || !Array.isArray(ids) || !Array.isArray(size)) return {};
  const ig = ids.indexOf('geo'), itm = ids.indexOf('time');
  const passo = (d) => size.slice(d + 1).reduce((a, b) => a * b, 1);
  const out = {};
  for (const [g, gi] of Object.entries(geo)) for (const [per, ti] of Object.entries(t)) {
    const val = num(v[gi * passo(ig) + ti * passo(itm)]);
    if (val != null) (out[g] ??= []).push([per, val]);
  }
  for (const k of Object.keys(out)) out[k].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return out;
}
/** ZIP com um arquivo só (pacote completo do BIS) → texto do CSV. */
export function abreZip(b) {
  let p = b.length - 22; while (p >= 0 && b.readUInt32LE(p) !== 0x06054b50) p--;
  if (p < 0) throw new Error('ZIP inválido');
  const d = b.readUInt32LE(p + 16), comp = b.readUInt32LE(d + 20), l = b.readUInt32LE(d + 42), ini = l + 30 + b.readUInt16LE(l + 26) + b.readUInt16LE(l + 28), dados = b.subarray(ini, ini + comp);
  return (b.readUInt16LE(d + 10) === 8 ? inflateRawSync(dados) : dados).toString('utf8');
}
/** CSV largo do pacote do BIS (uma coluna por período) → { REF_AREA: [[AAAA-MM, valor]] }, só séries mensais e a unidade pedida. */
export function leBisLargo(csv, ini, unidade = null) {
  const linhas = [[]]; let campo = '', asp = false;
  for (let i = 0; i < csv.length; i++) {
    const c = csv[i];
    if (asp) { if (c !== '"') campo += c; else if (csv[i + 1] === '"') { campo += '"'; i++; } else asp = false; continue; }
    if (c === '"') asp = true; else if (c === ',') { linhas.at(-1).push(campo); campo = ''; } else if (c === '\n') { linhas.at(-1).push(campo); campo = ''; linhas.push([]); } else if (c !== '\r') campo += c;
  }
  linhas.at(-1).push(campo);
  const h = linhas[0], f = h.indexOf('FREQ'), a = h.indexOf('REF_AREA'), u = h.indexOf('UNIT_MEASURE'), out = {};
  if (f < 0 || a < 0 || (unidade && u < 0)) return {};
  const cols = h.map((x, i) => [x, i]).filter(([x]) => /^\d{4}-\d{2}$/.test(x) && x >= ini);
  for (const l of linhas.slice(1)) {
    if (l[f] !== 'M' || (unidade && l[u] !== unidade)) continue;
    const pts = cols.map(([x, i]) => [x, num(l[i])]).filter(([, v]) => v != null);
    if (pts.length) out[l[a]] = pts;
  }
  return out;
}
/** Último arquivo bom: se o BIS inteiro falhar, os valores anteriores ficam, com o mês deles. A idade continua sendo conferida em montarMacroGlobal. */
export function doArquivoAnterior(ant) {
  const juros = {}, infl = {};
  for (const p of PAISES_V1315) {
    const o = ant?.paises?.[p.num];
    if (!p.euro && o?.juros?.serie?.length) juros[p.iso2] = o.juros.serie;
    if (o?.infl?.fonte === 'BIS' && o.infl.v != null) infl[p.iso2] = [...(o.infl.ant != null ? [['', o.infl.ant]] : []), [o.infl.per, o.infl.v]];
  }
  return { juros, infl };
}

/** Datamapper do FMI → { ISO3: [[ano, valor]] } só com anos já fechados (sem projeções). */
export function leImf(j, cod, anoMax) {
  const vals = j?.values?.[cod] || {}, out = {};
  for (const [iso, serie] of Object.entries(vals)) {
    const pts = Object.entries(serie || {}).map(([a, v]) => [a, num(v)]).filter(([a, v]) => v != null && +a <= anoMax).sort((a, b) => (a[0] < b[0] ? -1 : 1));
    if (pts.length) out[iso] = pts;
  }
  return out;
}
/** Banco Mundial (lista de observações) → { ISO3: pontos }. */
export function leWorldBank(j) {
  const arr = Array.isArray(j) ? j[1] : null, out = {};
  for (const o of arr || []) {
    const iso = o?.countryiso3code, v = num(o?.value);
    if (iso && v != null && o?.date) (out[iso] ??= []).push([String(o.date), v]);
  }
  for (const k of Object.keys(out)) out[k].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return out;
}

/** Último ponto, o anterior e a fonte → objeto do indicador. */
export function indicador(pts, fonte, extra = {}) {
  if (!Array.isArray(pts) || !pts.length) return null;
  const u = pts[pts.length - 1], a = pts.length > 1 ? pts[pts.length - 2] : null;
  return { v: r2(u[1]), ant: a ? r2(a[1]) : null, per: String(u[0]), fonte, ...extra };
}

/** O período (AAAA-MM, AAAA-Qn ou AAAA) é de até `meses` meses atrás? */
export function recente(per, agora = new Date(), meses = 4) {
  const m = /^(\d{4})(?:-(?:(\d{2})|Q(\d)))?$/.exec(String(per || ''));
  if (!m) return false;
  const mes = m[2] ? +m[2] : m[3] ? +m[3] * 3 : 12;
  const dif = (agora.getUTCFullYear() - +m[1]) * 12 + (agora.getUTCMonth() + 1 - mes);
  return dif <= meses;
}

export function juroRealFisher(nominalPct, inflacaoPct) {
  if (nominalPct == null || inflacaoPct == null) return null;
  const i = Number(nominalPct), pi = Number(inflacaoPct);
  if (!Number.isFinite(i) || !Number.isFinite(pi) || (1 + pi / 100) <= 0) return null;
  return +((((1 + i / 100) / (1 + pi / 100)) - 1) * 100).toFixed(2);
}

export function idadeMesesPer(per, agora = new Date()) {
  const m = /^(\d{4})(?:-(?:(\d{2})|Q(\d)))?$/.exec(String(per || ''));
  if (!m) return null;
  const mes = m[2] ? +m[2] : m[3] ? +m[3] * 3 : 12;
  return (agora.getUTCFullYear() - +m[1]) * 12 + (agora.getUTCMonth() + 1 - mes);
}

/** Ciclo de juros com duas leituras independentes: movimento_atual (pausa vs alta/corte) e tendencia_6m. */
export function cicloJuros(pts) {
  if (!Array.isArray(pts) || pts.length < 2) return null;
  const movs = [];
  for (let i = 1; i < pts.length; i++) { const d = Math.round((pts[i][1] - pts[i - 1][1]) * 100); if (d) movs.push({ per: pts[i][0], pb: d, idx: i }); }
  const ult = movs[movs.length - 1] || null, perFim = pts[pts.length - 1][0];
  const mesesSemAlt = ult ? (pts.length - 1 - ult.idx) : (pts.length - 1);
  const janela = (m) => { const corte = pts[Math.max(0, pts.length - 1 - m)][0]; const em = movs.filter((x) => x.per > corte); return { cortes: em.filter((x) => x.pb < 0).length, altas: em.filter((x) => x.pb > 0).length, pb: em.reduce((s, x) => s + x.pb, 0) }; };
  const m6 = janela(6), m12 = janela(12);
  const movimento_atual = (!ult || mesesSemAlt >= 2) ? 'parado' : (ult.pb > 0 ? 'subindo' : 'cortando');
  const tendencia_6m = m6.pb < 0 ? 'expansionista' : m6.pb > 0 ? 'restritiva' : 'neutra';
  return {
    fase: movimento_atual,
    movimento_atual,
    tendencia_6m,
    meses_sem_alteracao: mesesSemAlt,
    ultima_decisao: ult ? { direcao: ult.pb > 0 ? 'alta' : 'corte', pb: ult.pb, per: ult.per } : null,
    ultimo: ult ? { per: ult.per, pb: ult.pb } : null,
    m6, m12, ate: perFim
  };
}

/** v1694 — O BIS sai uma vez por mês: em dezembro ele ainda mostrava o juro de novembro. Aqui entra a decisão mais nova:
 *  Fed pela faixa-alvo do FRED (diária); BCE, Inglaterra, Japão e Brasil pelo resultado no calendário (placar dos bancos centrais). */
export function completarJuros(juros = {}, { fred = null, taxas = null } = {}) {
  const novos = {}, u = fred?.DFEDTARU?.at?.(-1), l = fred?.DFEDTARL?.at?.(-1);
  if (u && l && u[1] > l[1]) novos.US = { per: u[0].slice(0, 7), v: (u[1] + l[1]) / 2, fonte: 'Fed (FRED)' };
  for (const [banco, iso] of [['COPOM', 'BR'], ['BCE', 'XM'], ['BOE', 'GB'], ['BOJ', 'JP']]) { const t = taxas?.[banco]; if (Number.isFinite(t?.v) && t.em) novos[iso] = { per: t.em.slice(0, 7), v: t.v, fonte: 'decisão no calendário' }; }
  const out = { ...juros }, fontes = {};
  for (const [iso, x] of Object.entries(novos)) { const s = juros[iso], z = s?.at(-1); if (!z || x.per <= z[0]) continue; const pts = [...s]; for (let [a, m] = z[0].split('-').map(Number); ;) { m++; if (m > 12) { m = 1; a++; } const per = `${a}-${String(m).padStart(2, '0')}`; if (per >= x.per) break; pts.push([per, z[1]]); } pts.push([x.per, x.v]); out[iso] = pts; fontes[iso] = 'BIS + ' + x.fonte; }
  return { juros: out, fontes };
}

/** Junta tudo por país, escolhendo a primeira fonte que tiver dado. Função pura (entrada = séries já lidas). */
export function montarMacroGlobal(src, agora = new Date()) {
  const paises = {};
  const xm = src.juros?.XM;
  for (const p of PAISES_V1315) {
    const o = { n: p.n, iso2: p.iso2, iso3: p.iso3 };
    const jurosPts = p.euro ? xm : src.juros?.[p.iso2];
    if (jurosPts?.length) {
      const atual = recente(jurosPts[jurosPts.length - 1][0], agora, 4);
      o.juros = indicador(jurosPts, src.jurosFonte?.[p.euro ? 'XM' : p.iso2] || (p.euro ? 'BIS (BCE)' : 'BIS'), { serie: jurosPts.slice(-25), ...(atual ? {} : { antigo: true }) });
      // v1648: o BIS publica o juro do Fed como PONTO MÉDIO da faixa-alvo (ex.: 3,875 = 3,75–4,00), em série mensal.
      if (p.iso2 === 'US') Object.assign(o.juros, { tipo: 'ponto médio', faixa_pp: 0.25, periodicidade: 'mensal', nota: 'Fed: ponto médio da faixa-alvo (BIS WS_CBPOL, mensal); per = mês de referência' });
      // série parada há mais de 4 meses (ex.: país que deixou de reportar) não entra no ciclo nem no juro real
      if (atual) o.ciclo = cicloJuros(jurosPts.slice(-25));
    }
    o.infl = indicador(src.infl?.[p.iso2], 'BIS') || indicador(src.imfInfl?.[p.iso3], 'FMI (anual)');
    const zona = (m) => m?.EA20 || m?.EA21 || m?.EA || null;
    o.des = indicador(p.iso2 === 'XM' ? zona(src.oecdDes) : src.oecdDes?.[p.iso3], 'OCDE')
      || indicador(p.iso2 === 'XM' ? zona(src.eurostatDes) : src.eurostatDes?.[p.iso2], 'Eurostat')
      || indicador(src.imfDes?.[p.iso3], 'FMI (anual)') || indicador(src.wbDes?.[p.iso3], 'Banco Mundial (anual)');
    o.pib = indicador(src.oecdPib?.[p.iso3], 'OCDE (tri contra tri do ano anterior)')
      || indicador(p.iso2 === 'XM' ? zona(src.eurostatPib) : src.eurostatPib?.[p.iso2 === 'GB' ? 'UK' : p.iso2], 'Eurostat (tri contra tri do ano anterior)') || indicador(src.imfPib?.[p.iso3 === 'EA20' ? 'EURO' : p.iso3], 'FMI (anual)');
    o.divida = indicador(src.imfDiv?.[p.iso3 === 'EA20' ? 'EURO' : p.iso3], 'FMI (anual)');
    if (o.juros) {
      const idJ = idadeMesesPer(o.juros.per, agora);
      o.juros.idade_meses = idJ;
      o.juros.status = o.juros.antigo ? 'vencido' : (idJ != null && idJ > 1 ? 'defasado' : 'atualizado');
    }
    if (o.infl) {
      const idI = idadeMesesPer(o.infl.per, agora);
      o.infl.idade_meses = idI;
      o.infl.status = (idI != null && idI > 4) ? 'vencido' : (idI != null && idI > 2 ? 'defasado' : 'atualizado');
    }
    if (o.juros && !o.juros.antigo && o.infl) {
      o.juroReal = {
        v: juroRealFisher(o.juros.v, o.infl.v),
        per: o.infl.per,
        tipo: 'ex_post',
        metodologia: 'fisher_expost_v2',
        versao_calculo: 2,
        fonte: 'cálculo Fisher: juros básicos vs inflação 12 meses'
      };
    }
    const exp12 = src.expInfl12m?.[p.iso2] || null;
    if (o.juros && !o.juros.antigo && exp12 && Number.isFinite(Number(exp12.valor))) {
      o.juroRealExAnte = {
        disponivel: true,
        v: juroRealFisher(o.juros.v, exp12.valor),
        expectativa_12m: r2(exp12.valor),
        per: exp12.data || o.juros.per,
        horizonte: exp12.horizonte || '12m',
        metodologia: 'fisher_exante_v2',
        fonte: exp12.fonte || 'Expectativa 12m'
      };
    } else {
      o.juroRealExAnte = {
        disponivel: false,
        v: null,
        motivo: (o.juros && o.juros.antigo) ? 'taxa_basica_vencida' : 'expectativa_12m_indisponivel',
        metodologia: 'fisher_exante_v2'
      };
    }
    for (const k of Object.keys(o)) if (o[k] == null) delete o[k];
    paises[p.num] = o;
  }
  return { versao: 1315, atualizadoEm: agora.toISOString(), fontes: src.status || {}, paises };
}

async function coletar() {
  const status = {}, src = { status };
  const anoMax = new Date().getUTCFullYear() - 1;
  const ini = `${new Date().getUTCFullYear() - 3}-01`;
  const tarefa = async (nome, fn) => { try { const v = await fn(); status[nome] = Object.keys(v || {}).length ? 'ok' : 'vazio'; return v; } catch (e) { status[nome] = 'erro: ' + String(e?.message || e).slice(0, 120); return {}; } };
  const bis = async (flow, key) => leSdmxCsv(await (await pega(`https://stats.bis.org/api/v2/data/dataflow/BIS/${flow}/1.0/${key}?startPeriod=${ini}&format=csv`, 'text/csv')).text());
  // A API do BIS caiu em 23/12/2026 e o mapa ficou sem juros. O pacote completo do próprio BIS, em outro endereço, é a segunda porta.
  const bisPacote = async (flow, unidade) => leBisLargo(abreZip(Buffer.from(await (await pega(`https://data.bis.org/static/bulk/${flow}_csv_col.zip`, '*/*', 60000)).arrayBuffer())), ini, unidade);
  const duasPortas = async (flow, key, unidade) => { try { const v = await bis(flow, key); if (Object.keys(v).length) return v; } catch (e) { console.warn(`BIS ${flow}: ${e?.message || e}; usando o pacote completo.`); } return bisPacote(flow, unidade); };
  const oecd = async (flow, key, n) => leOecd(await (await pega(`https://sdmx.oecd.org/public/rest/data/${flow}/${key}?lastNObservations=${n}&dimensionAtObservation=AllDimensions&format=jsondata`)).json());
  const imf = async (cod) => leImf(await (await pega(`https://www.imf.org/external/datamapper/api/v1/${cod}`)).json(), cod, anoMax);
  const [juros, infl, oecdDes, oecdPib, eurostatDes, eurostatPib, imfInfl, imfDes, imfPib, imfDiv, wbDes] = await Promise.all([
    tarefa('bis_juros', () => duasPortas('WS_CBPOL', 'M.', null)),
    tarefa('bis_inflacao', () => duasPortas('WS_LONG_CPI', 'M..771', '771')),
    tarefa('ocde_desemprego', () => oecd('OECD.SDD.TPS,DSD_LFS@DF_IALFS_UNE_M,1.0', '..._Z.Y._T.Y_GE15..M', 3)),
    tarefa('ocde_pib', () => oecd('OECD.SDD.NAD,DSD_NAMAIN1@DF_QNA_EXPENDITURE_GROWTH_OECD,1.1', 'Q...S1..B1GQ......GY.', 3)),
    tarefa('eurostat_desemprego', async () => leEurostatGeo(await (await pega('https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/une_rt_m?s_adj=SA&age=TOTAL&sex=T&unit=PC_ACT&lastTimePeriod=3')).json())),
    tarefa('eurostat_pib', async () => leEurostatGeo(await (await pega('https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/namq_10_gdp?unit=CLV_PCH_SM&s_adj=SCA&na_item=B1GQ&lastTimePeriod=2')).json())),
    tarefa('fmi_inflacao', () => imf('PCPIPCH')),
    tarefa('fmi_desemprego', () => imf('LUR')),
    tarefa('fmi_pib', () => imf('NGDP_RPCH')),
    tarefa('fmi_divida', () => imf('GGXWDG_NGDP')),
    tarefa('bancomundial_desemprego', async () => leWorldBank(await (await pega('https://api.worldbank.org/v2/country/all/indicator/SL.UEM.TOTL.ZS?format=json&mrv=2&per_page=2000')).json())),
  ]);
  Object.assign(src, { juros, infl, oecdDes, oecdPib, eurostatDes, eurostatPib, imfInfl, imfDes, imfPib, imfDiv, wbDes });
  return src;
}

async function main() {
  const src = await coletar(), lerJson = (f) => { try { return JSON.parse(fs.readFileSync(path.resolve('dados-publicos', f), 'utf8')); } catch { return null; } };
  const velho = doArquivoAnterior(lerJson('macro-global.json'));
  for (const [k, nome] of [['juros', 'bis_juros'], ['infl', 'bis_inflacao']]) if (!Object.keys(src[k] || {}).length && Object.keys(velho[k]).length) { src[k] = velho[k]; src.status[nome] += ' (mantido o último arquivo bom)'; console.warn(`AVISO: ${nome} sem resposta; mantido o último arquivo bom.`); }
  const c = completarJuros(src.juros, { fred: lerJson('fred-eua.json')?.series, taxas: lerJson('bancos-centrais-scorecard.json')?.taxas_hoje }); src.juros = c.juros; src.jurosFonte = c.fontes; console.log('Juros mais novos que o BIS:', JSON.stringify(c.fontes));
  const out = montarMacroGlobal(src);
  const n = Object.values(out.paises).filter((p) => p.juros || p.infl || p.des || p.pib).length;
  console.log('Fontes:', JSON.stringify(out.fontes));
  console.log(`Países com dados: ${n}/${PAISES_V1315.length}`);
  const nj = Object.values(out.paises).filter((p) => p.juros).length;
  if (nj < 10) { console.error(`Só ${nj} países com juros; arquivo anterior mantido.`); process.exitCode = 1; return; }
  if (n < 10) { console.error('Poucos países com dados; arquivo anterior mantido.'); process.exitCode = 1; return; }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(out));
  console.log('Gravado', OUT, fs.statSync(OUT).size, 'bytes');
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main();
