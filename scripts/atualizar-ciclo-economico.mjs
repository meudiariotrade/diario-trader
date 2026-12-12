#!/usr/bin/env node
/* v1509 — Fase do ciclo econômico do Brasil e dos EUA, com os setores que mais subiram em cada fase.
 * Gera dados-publicos/ciclo-economico.json, lido no aparelho só quando a Áurea ou a Máquina do Tempo pedem (sem polling).
 * Método próprio e aberto (inspirado na ideia de ciclo "acima/abaixo da tendência", sem copiar modelo de terceiros):
 *  1. Cada série vira um número comparável: crescimento em 12 meses (índices), diferença em 12 meses ou o próprio nível.
 *  2. Esse número é comparado com a média e o desvio padrão dos 10 anos anteriores (inclui o mês, nada do futuro): z.
 *  3. A média dos z dos indicadores coincidentes, suavizada em 3 meses, diz se a economia está acima (z > 0) ou
 *     abaixo (z < 0) da sua tendência; a variação em 3 meses diz se está subindo ou caindo.
 *  4. Fases: Recuperação (abaixo e subindo), Expansão (acima e subindo), Desaceleração (acima e caindo),
 *     Contração (abaixo e caindo). Uma faixa morta pequena evita trocar de fase por ruído.
 *  5. Os indicadores antecedentes passam pelo mesmo cálculo e mostram para onde a atividade tende a ir.
 *  6. Setores: retorno mensal de cada setor contra o índice, agrupado pela fase conhecida na época, com atraso de
 *     publicação de 2 meses (o investidor só sabe a fase de janeiro no fim de março). Nada de olhar o futuro.
 * Fontes públicas e gratuitas, sem chave e sem Supabase: FRED (St. Louis Fed), Banco Central (SGS), B3 (índices
 * setoriais) e Yahoo Finance (ETFs setoriais dos EUA e índices de ações). Uma série que falhar fica de fora e o erro
 * fica registrado; nenhum número é inventado. O Profit não entra aqui porque não roda no GitHub Actions. */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const VERSAO = 1509;
const OUT = path.resolve(process.env.CICLO_SAIDA || 'dados-publicos/ciclo-economico.json');
const MACRO_HIST = path.resolve('dados-publicos/macro-historica.json');
const UA = { 'User-Agent': 'DiarioTrader/1509', Accept: '*/*' };
export const JANELA = 120;   // meses da média de referência (10 anos)
export const MIN_JANELA = 36; // mínimo de meses para calcular o z
export const ATRASO = 2;     // meses entre o mês do dado e o mês em que ele já é conhecido
const FAIXA_NIVEL = 0.1;
const FAIXA_DIRECAO = 0.05;

export const FASES = Object.freeze({
  recuperacao: { nome: 'Recuperação', regra: 'abaixo da tendência e subindo' },
  expansao: { nome: 'Expansão', regra: 'acima da tendência e subindo' },
  desaceleracao: { nome: 'Desaceleração', regra: 'acima da tendência e caindo' },
  contracao: { nome: 'Contração', regra: 'abaixo da tendência e caindo' },
});

/* tipo: g12 = crescimento em 12 meses (%), d12 = diferença em 12 meses, nivel = o próprio valor.
 * sinal -1 = quanto maior, pior para a atividade. agregar: media (diário/semanal) ou fim (último do mês). */
export const SERIES = Object.freeze({
  eua: {
    coincidentes: [
      { id: 'PAYEMS', nome: 'Emprego (payroll)', fonte: 'fred', tipo: 'g12', sinal: 1 },
      { id: 'INDPRO', nome: 'Produção industrial', fonte: 'fred', tipo: 'g12', sinal: 1 },
      { id: 'W875RX1', nome: 'Renda real sem transferências', fonte: 'fred', tipo: 'g12', sinal: 1 },
      { id: 'RRSFS', nome: 'Vendas reais no varejo', fonte: 'fred', tipo: 'g12', sinal: 1 },
    ],
    antecedentes: [
      { id: 'PERMIT', nome: 'Licenças de construção', fonte: 'fred', tipo: 'g12', sinal: 1 },
      { id: 'AWHMAN', nome: 'Horas semanais na indústria', fonte: 'fred', tipo: 'nivel', sinal: 1 },
      { id: 'ICSA', nome: 'Pedidos de seguro-desemprego', fonte: 'fred', tipo: 'g12', sinal: -1, agregar: 'media' },
      { id: 'T10Y3M', nome: 'Curva de juros (10 anos menos 3 meses)', fonte: 'fred', tipo: 'nivel', sinal: 1, agregar: 'media' },
      { id: 'NFCI', nome: 'Condições financeiras (NFCI)', fonte: 'fred', tipo: 'nivel', sinal: -1, agregar: 'media' },
      { id: 'UMCSENT', nome: 'Confiança do consumidor (Michigan)', fonte: 'fred', tipo: 'nivel', sinal: 1 },
      { id: '^GSPC', nome: 'S&P 500 em 12 meses', fonte: 'yahoo', tipo: 'g12', sinal: 1 },
    ],
  },
  brasil: {
    coincidentes: [
      { id: '24363', nome: 'Atividade econômica (IBC-Br)', fonte: 'sgs', tipo: 'g12', sinal: 1 },
      { id: '21859', nome: 'Produção industrial', fonte: 'sgs', tipo: 'g12', sinal: 1 },
      { id: '1455', nome: 'Vendas no varejo (volume)', fonte: 'sgs', tipo: 'g12', sinal: 1 },
      { id: '24369', nome: 'Desemprego (PNAD)', fonte: 'sgs', tipo: 'd12', sinal: -1 },
    ],
    antecedentes: [
      { id: 'curva', nome: 'Curva prefixada (5 anos menos 1 ano)', fonte: 'macro-historica', tipo: 'nivel', sinal: 1 },
      { id: '^BVSP', nome: 'Ibovespa em 12 meses', fonte: 'yahoo', tipo: 'g12', sinal: 1 },
      { id: '4393', nome: 'Confiança do consumidor (Fecomercio)', fonte: 'sgs', tipo: 'nivel', sinal: 1 },
      { id: 'credPJ', nome: 'Crédito às empresas (% do PIB, 12 meses)', fonte: 'macro-historica', tipo: 'd12', sinal: 1 },
    ],
  },
});

/* Inflação, juros e risco, para a leitura de cenário que acompanha a fase. */
export const VISAO = Object.freeze({
  eua: [
    { id: 'inflacao', nome: 'Inflação ao consumidor em 12 meses (CPI)', fonte: 'fred', serie: 'CPIAUCSL', tipo: 'g12', un: '%' },
    { id: 'juros', nome: 'Juros do Fed (fed funds)', fonte: 'fred', serie: 'FEDFUNDS', tipo: 'nivel', un: '%' },
    { id: 'juros10', nome: 'Treasury de 10 anos', fonte: 'fred', serie: 'DGS10', tipo: 'nivel', un: '%', agregar: 'media' },
    { id: 'risco', nome: 'Medo do mercado (VIX)', fonte: 'fred', serie: 'VIXCLS', tipo: 'nivel', un: 'pts', agregar: 'media' },
  ],
  brasil: [
    { id: 'inflacao', nome: 'IPCA em 12 meses', fonte: 'sgs', serie: '13522', tipo: 'nivel', un: '%' },
    { id: 'juros', nome: 'Selic meta', fonte: 'sgs', serie: '432', tipo: 'nivel', un: '%' },
    { id: 'juros5', nome: 'Prefixado de 5 anos', fonte: 'macro-historica', serie: 'preLongo', tipo: 'nivel', un: '%' },
    { id: 'risco', nome: 'Medo do mercado global (VIX)', fonte: 'fred', serie: 'VIXCLS', tipo: 'nivel', un: 'pts', agregar: 'media' },
  ],
});

export const SETORES = Object.freeze({
  eua: {
    fonte: 'Yahoo Finance (ETFs setoriais SPDR, preço ajustado por dividendos)',
    indice: { id: 'SPY', nome: 'S&P 500 (SPY)' },
    lista: [
      { id: 'XLK', nome: 'Tecnologia' }, { id: 'XLF', nome: 'Financeiro' }, { id: 'XLV', nome: 'Saúde' },
      { id: 'XLY', nome: 'Consumo não essencial' }, { id: 'XLP', nome: 'Consumo básico' }, { id: 'XLE', nome: 'Energia' },
      { id: 'XLI', nome: 'Indústria' }, { id: 'XLB', nome: 'Materiais' }, { id: 'XLU', nome: 'Serviços públicos' },
      { id: 'XLRE', nome: 'Imobiliário' }, { id: 'XLC', nome: 'Comunicação' },
    ],
  },
  brasil: {
    fonte: 'B3 (índices setoriais, fechamento diário)',
    indice: { id: 'IBOV', nome: 'Ibovespa' },
    lista: [
      { id: 'IFNC', nome: 'Financeiro' }, { id: 'IMAT', nome: 'Materiais básicos' }, { id: 'ICON', nome: 'Consumo' },
      { id: 'IEEX', nome: 'Energia elétrica' }, { id: 'UTIL', nome: 'Utilidade pública' }, { id: 'INDX', nome: 'Indústria' },
      { id: 'IMOB', nome: 'Imobiliário' },
    ],
  },
});

const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;
const num = (s) => { let t = String(s ?? '').trim(); if (!t) return null; if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.'); const v = Number(t); return Number.isFinite(v) ? v : null; };
const ymBr = (d) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(d || '').trim()); return m ? `${m[3]}-${m[2]}` : null; };
export const ymMais = (ym, n) => { const [a, m] = ym.split('-').map(Number); const t = a * 12 + (m - 1) + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; };

/* pontos [[data, v]] → [[YYYY-MM, v]] com o último valor do mês ou a média do mês. */
export function mensal(pontos, agregar = 'fim') {
  const m = new Map();
  for (const [d, v] of pontos || []) {
    if (!Number.isFinite(v)) continue;
    const ym = String(d).slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(ym)) continue;
    if (!m.has(ym)) m.set(ym, []);
    m.get(ym).push(v);
  }
  return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]))
    .map(([ym, vs]) => [ym, agregar === 'media' ? vs.reduce((a, x) => a + x, 0) / vs.length : vs[vs.length - 1]]);
}

/* Transforma a série mensal segundo o tipo. */
export function transformar(serie, tipo) {
  if (tipo === 'nivel') return serie.slice();
  const mp = new Map(serie); const out = [];
  for (const [ym, v] of serie) {
    const ant = mp.get(ymMais(ym, -12));
    if (ant == null) continue;
    if (tipo === 'g12') { if (ant > 0 && v > 0) out.push([ym, (v / ant - 1) * 100]); }
    else if (tipo === 'd12') out.push([ym, v - ant]);
  }
  return out;
}

/* z de cada mês contra os JANELA meses anteriores (inclui o mês). Precisa de MIN_JANELA pontos. */
export function zMovel(serie, { janela = JANELA, min = MIN_JANELA, sinal = 1 } = {}) {
  const out = [];
  for (let i = 0; i < serie.length; i++) {
    const ini = Math.max(0, i - janela + 1);
    const win = serie.slice(ini, i + 1).map((x) => x[1]);
    if (win.length < min) continue;
    const mu = win.reduce((a, x) => a + x, 0) / win.length;
    const sd = Math.sqrt(win.reduce((a, x) => a + (x - mu) ** 2, 0) / win.length);
    if (!(sd > 0)) continue;
    let z = ((serie[i][1] - mu) / sd) * sinal;
    z = Math.max(-3, Math.min(3, z));
    out.push([serie[i][0], z]);
  }
  return out;
}

/* Média dos z disponíveis em cada mês (mínimo de metade dos componentes, pelo menos 2), suavizada em 3 meses. */
export function composto(zs, { minComp } = {}) {
  const nComp = zs.length;
  const precisa = minComp ?? Math.max(2, Math.ceil(nComp / 2));
  const mapas = zs.map((z) => new Map(z));
  const meses = [...new Set(zs.flatMap((z) => z.map((x) => x[0])))].sort();
  const bruto = [];
  for (const ym of meses) {
    const vs = mapas.map((m) => m.get(ym)).filter((v) => Number.isFinite(v));
    if (vs.length >= precisa) bruto.push([ym, vs.reduce((a, x) => a + x, 0) / vs.length, vs.length]);
  }
  const out = [];
  for (let i = 2; i < bruto.length; i++) {
    if (bruto[i - 2][0] !== ymMais(bruto[i][0], -2)) continue; // exige 3 meses seguidos
    out.push([bruto[i][0], (bruto[i][1] + bruto[i - 1][1] + bruto[i - 2][1]) / 3, bruto[i][2]]);
  }
  return out;
}

/* Fase de cada mês a partir do composto suavizado. */
export function classificarFases(comp) {
  const mp = new Map(comp.map((x) => [x[0], x[1]]));
  const out = []; let lado = null, sobe = null;
  for (const [ym, s, n] of comp) {
    const ant = mp.get(ymMais(ym, -3));
    if (ant == null) continue;
    const d = s - ant;
    if (lado == null || Math.abs(s) >= FAIXA_NIVEL) lado = s >= 0 ? 'acima' : 'abaixo';
    if (sobe == null || Math.abs(d) >= FAIXA_DIRECAO) sobe = d > 0;
    const fase = lado === 'acima' ? (sobe ? 'expansao' : 'desaceleracao') : (sobe ? 'recuperacao' : 'contracao');
    out.push({ ym, fase, nivel: r3(s), direcao: r3(d), componentes: n });
  }
  return out;
}

/* Meses seguidos na fase atual (contando o último). */
export function mesesNaFase(fases) {
  if (!fases.length) return 0;
  const f = fases[fases.length - 1].fase; let n = 0;
  for (let i = fases.length - 1; i >= 0 && fases[i].fase === f; i--) n++;
  return n;
}

/* Retorno mensal (%) a partir de fechamentos mensais. */
export function retornosMensais(serie) {
  const out = [];
  for (let i = 1; i < serie.length; i++) {
    if (serie[i - 1][0] !== ymMais(serie[i][0], -1)) continue;
    const a = serie[i - 1][1], b = serie[i][1];
    if (a > 0 && b > 0) out.push([serie[i][0], (b / a - 1) * 100]);
  }
  return out;
}

const mediana = (vs) => { const s = vs.slice().sort((a, b) => a - b); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };

/* Estatística por fase: o retorno do mês m usa a fase de (m - 1 - ATRASO), já conhecida no fim do mês anterior. */
export function setoresPorFase(fases, setores, indice, atraso = ATRASO) {
  const fMap = new Map(fases.map((f) => [f.ym, f.fase]));
  const iRet = new Map(retornosMensais(indice));
  const res = {};
  for (const k of Object.keys(FASES)) res[k] = { indice: null, setores: [] };
  const acumIndice = {};
  for (const [ym, r] of iRet) { const f = fMap.get(ymMais(ym, -1 - atraso)); if (!f) continue; (acumIndice[f] ||= []).push(r); }
  for (const [k, vs] of Object.entries(acumIndice)) res[k].indice = { meses: vs.length, media: r2(vs.reduce((a, x) => a + x, 0) / vs.length) };
  for (const s of setores) {
    const por = {};
    for (const [ym, r] of retornosMensais(s.serie)) {
      const f = fMap.get(ymMais(ym, -1 - atraso)); const ri = iRet.get(ym);
      if (!f || ri == null) continue;
      (por[f] ||= []).push([r, r - ri]);
    }
    for (const [f, pts] of Object.entries(por)) {
      const rs = pts.map((p) => p[0]), ex = pts.map((p) => p[1]);
      res[f].setores.push({
        id: s.id, nome: s.nome, meses: pts.length,
        media: r2(rs.reduce((a, x) => a + x, 0) / rs.length),
        mediana: r2(mediana(rs)),
        excesso: r2(ex.reduce((a, x) => a + x, 0) / ex.length),
        bate_indice_pct: Math.round((ex.filter((x) => x > 0).length / ex.length) * 100),
        amostra_pequena: pts.length < 24,
      });
    }
  }
  for (const k of Object.keys(res)) res[k].setores.sort((a, b) => b.excesso - a.excesso);
  return res;
}

/* B3 (estatísticas de índices): resposta por ano com uma linha por dia e uma coluna por mês (rateValue1..12). */
export function b3AnoParaMensal(json, ano) {
  const linhas = Array.isArray(json?.results) ? json.results : [];
  const porMes = new Map();
  for (const l of linhas) {
    const dia = Number(l?.day);
    for (const [k, v] of Object.entries(l || {})) {
      const m = /^rateValue(\d{1,2})$/.exec(k); if (!m) continue;
      const val = num(v); if (val == null || !(val > 0)) continue;
      const mes = Number(m[1]); if (mes < 1 || mes > 12) continue;
      const atual = porMes.get(mes);
      if (!atual || dia > atual.dia) porMes.set(mes, { dia, val });
    }
  }
  return [...porMes.entries()].sort((a, b) => a[0] - b[0]).map(([mes, x]) => [`${ano}-${String(mes).padStart(2, '0')}`, x.val]);
}

/* ---------- coleta ---------- */
async function pegar(url, tipo = 'json', ms = 30000) {
  let ult;
  /* O Banco Central responde 503 quando recebe pedidos seguidos: tenta 4 vezes, esperando cada vez mais. */
  for (let t = 0; t < 4; t++) {
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(ms) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return tipo === 'json' ? await r.json() : await r.text();
    } catch (e) { ult = e; await new Promise((res) => setTimeout(res, 2000 * 2 ** t)); }
  }
  throw ult;
}
function fredCsv(txt) {
  const out = [];
  for (const line of String(txt || '').split(/\r?\n/).slice(1)) {
    const [d, raw] = line.split(',');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d || '').trim()) || !raw || raw.trim() === '.') continue;
    const v = Number(raw); if (Number.isFinite(v)) out.push([d.trim(), v]);
  }
  return out;
}
const cacheFred = new Map();
async function fred(id, agregar) {
  const k = id + '|' + (agregar || 'fim');
  if (!cacheFred.has(k)) cacheFred.set(k, pegar(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(id)}&cosd=1985-01-01`, 'text').then((t) => mensal(fredCsv(t), agregar)));
  return cacheFred.get(k);
}
async function sgs(serie) {
  const out = []; const hoje = new Date().getUTCFullYear();
  for (let a = 1995; a <= hoje; a += 10) {
    const fim = Math.min(a + 9, hoje);
    try {
      const arr = await pegar(`https://api.bcb.gov.br/dados/serie/bcdata.sgs.${serie}/dados?formato=json&dataInicial=01/01/${a}&dataFinal=31/12/${fim}`);
      if (Array.isArray(arr)) out.push(...arr);
      await new Promise((res) => setTimeout(res, 800));
    } catch (e) { if (a + 10 > hoje && !out.length) throw e; }
  }
  if (!out.length) throw new Error('SGS sem dados');
  return mensal(out.map((x) => [ymBr(x.data), num(x.valor)]).filter((x) => x[0] && x[1] != null));
}
async function yahoo(sym) {
  for (const h of ['query1.finance.yahoo.com', 'query2.finance.yahoo.com']) {
    try {
      const j = await pegar(`https://${h}/v8/finance/chart/${encodeURIComponent(sym)}?range=max&interval=1mo`);
      const r = j?.chart?.result?.[0]; const ts = r?.timestamp || [];
      const adj = r?.indicators?.adjclose?.[0]?.adjclose; const c = adj && adj.length ? adj : (r?.indicators?.quote?.[0]?.close || []);
      const pts = ts.map((t, i) => [new Date(t * 1000).toISOString().slice(0, 10), c[i]]).filter((x) => Number.isFinite(x[1]) && x[1] > 0);
      if (pts.length) {
        const m = mensal(pts);
        /* A última vela mensal do Yahoo é o mês corrente ainda aberto: fica de fora. */
        const agora = new Date().toISOString().slice(0, 7);
        return m.filter((x) => x[0] < agora);
      }
    } catch {}
  }
  throw new Error('Yahoo sem dados para ' + sym);
}
async function b3Indice(indice) {
  const hoje = new Date(); const anoAtual = hoje.getUTCFullYear(); const mesAtual = hoje.toISOString().slice(0, 7);
  const out = []; let falhas = 0;
  for (let ano = 2000; ano <= anoAtual; ano++) {
    const q = Buffer.from(JSON.stringify({ language: 'pt-br', index: indice, year: String(ano) })).toString('base64');
    try {
      const j = await pegar(`https://sistemaswebb3-listados.b3.com.br/indexStatisticsProxy/IndexCall/GetPortfolioDay/${q}`);
      out.push(...b3AnoParaMensal(j, ano));
    } catch { falhas++; }
  }
  if (!out.length) throw new Error(`B3 sem dados para ${indice} (${falhas} anos falharam)`);
  return out.filter((x) => x[0] < mesAtual);
}
function lerMacroHistorica() {
  try { return JSON.parse(fs.readFileSync(MACRO_HIST, 'utf8')).series || {}; } catch { return {}; }
}
async function serieBruta(def, mh) {
  if (def.fonte === 'fred') return fred(def.serie || def.id, def.agregar);
  if (def.fonte === 'sgs') return sgs(def.serie || def.id);
  if (def.fonte === 'yahoo') return yahoo(def.serie || def.id);
  if (def.fonte === 'macro-historica') {
    const id = def.serie || def.id;
    if (id === 'curva') {
      const c = new Map(mh.preCurto || []); const out = [];
      for (const [ym, v] of mh.preLongo || []) { const cc = c.get(ym); if (Number.isFinite(cc)) out.push([ym, v - cc]); }
      if (!out.length) throw new Error('macro-historica sem curva prefixada');
      return out;
    }
    if (!Array.isArray(mh[id]) || !mh[id].length) throw new Error('macro-historica sem ' + id);
    return mh[id];
  }
  throw new Error('fonte desconhecida ' + def.fonte);
}
const nomeFonte = (def) => ({
  fred: `FRED (St. Louis Fed), série ${def.serie || def.id}`,
  sgs: `Banco Central do Brasil, SGS ${def.serie || def.id}`,
  yahoo: `Yahoo Finance (${def.serie || def.id})`,
  'macro-historica': 'dados-publicos/macro-historica.json (Tesouro Nacional e Banco Central)',
}[def.fonte] || def.fonte);

export function montarMercado(defs, brutas) {
  const comps = { coincidentes: [], antecedentes: [] };
  for (const grupo of ['coincidentes', 'antecedentes']) {
    for (const def of defs[grupo]) {
      const b = brutas[def.id]; if (!b?.length) continue;
      const t = transformar(b, def.tipo); const z = zMovel(t, { sinal: def.sinal });
      if (z.length) comps[grupo].push({ def, ultimo: b[b.length - 1], transf: t[t.length - 1] || null, z });
    }
  }
  const comp = composto(comps.coincidentes.map((c) => c.z));
  const fases = classificarFases(comp);
  const ant = composto(comps.antecedentes.map((c) => c.z));
  const antMap = new Map(ant.map((x) => [x[0], x[1]]));
  const ultimaAnt = ant[ant.length - 1] || null;
  const antDir = ultimaAnt && antMap.get(ymMais(ultimaAnt[0], -3)) != null ? ultimaAnt[1] - antMap.get(ymMais(ultimaAnt[0], -3)) : null;
  const ult = fases[fases.length - 1] || null;
  const resumoComp = (c) => ({
    id: c.def.id, nome: c.def.nome, fonte: nomeFonte(c.def), tipo: c.def.tipo, sinal: c.def.sinal,
    mes: c.z[c.z.length - 1][0], z: r2(c.z[c.z.length - 1][1]),
    valor: c.transf ? r2(c.transf[1]) : null,
    unidade: c.def.tipo === 'g12' ? '% em 12 meses' : c.def.tipo === 'd12' ? 'variação em 12 meses' : 'nível',
  });
  return {
    inicio: fases[0]?.ym || null,
    atual: ult ? {
      mes: ult.ym, fase: ult.fase, nome: FASES[ult.fase].nome, regra: FASES[ult.fase].regra,
      nivel: ult.nivel, direcao: ult.direcao, meses_na_fase: mesesNaFase(fases),
      componentes_usados: ult.componentes, componentes_total: defs.coincidentes.length,
    } : null,
    antecedentes: ultimaAnt ? { mes: ultimaAnt[0], nivel: r3(ultimaAnt[1]), direcao: antDir == null ? null : r3(antDir),
      leitura: antDir == null ? null : antDir > FAIXA_DIRECAO ? 'subindo' : antDir < -FAIXA_DIRECAO ? 'caindo' : 'de lado' } : null,
    coincidentes: comps.coincidentes.map(resumoComp),
    antecedentes_componentes: comps.antecedentes.map(resumoComp),
    historico: fases.map((f) => [f.ym, f.fase, f.nivel, f.direcao]),
    antecedente_historico: ant.map((x) => [x[0], r3(x[1])]),
  };
}

async function main() {
  const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
  const mh = lerMacroHistorica();
  const erros = {}; const body = { versao: VERSAO, gerado_em: new Date().toISOString(), metodo: null, fases: FASES };
  for (const mercado of ['eua', 'brasil']) {
    const defs = SERIES[mercado]; const brutas = {};
    for (const def of [...defs.coincidentes, ...defs.antecedentes]) {
      try { brutas[def.id] = await serieBruta(def, mh); if (!brutas[def.id]?.length) erros[`${mercado}.${def.id}`] = 'sem dados'; }
      catch (e) { erros[`${mercado}.${def.id}`] = String(e?.message || e).slice(0, 160); }
    }
    const m = montarMercado(defs, brutas);
    if (!m.atual && prev?.[mercado]?.atual) { body[mercado] = prev[mercado]; erros[`${mercado}.fase`] = 'sem dados suficientes nesta coleta; mantida a anterior'; continue; }
    /* Visão de inflação, juros e risco. */
    m.visao = [];
    for (const v of VISAO[mercado]) {
      try {
        const b = await serieBruta({ ...v, id: v.serie }, mh); const t = transformar(b, v.tipo); const u = t[t.length - 1];
        if (!u) throw new Error('sem dados');
        const a12 = new Map(t).get(ymMais(u[0], -12));
        m.visao.push({ id: v.id, nome: v.nome, mes: u[0], valor: r2(u[1]), unidade: v.un, ha_12_meses: a12 == null ? null : r2(a12), fonte: nomeFonte({ ...v, id: v.serie }) });
      } catch (e) { erros[`${mercado}.visao.${v.id}`] = String(e?.message || e).slice(0, 160); }
    }
    /* Setores por fase. */
    const cfg = SETORES[mercado]; const busca = mercado === 'eua' ? yahoo : b3Indice;
    try {
      const indice = await busca(cfg.indice.id); const lista = [];
      for (const s of cfg.lista) {
        try { lista.push({ ...s, serie: await busca(s.id) }); }
        catch (e) { erros[`${mercado}.setor.${s.id}`] = String(e?.message || e).slice(0, 160); }
      }
      const fasesObj = m.historico.map(([ym, fase]) => ({ ym, fase }));
      m.setores = { fonte: cfg.fonte, indice: cfg.indice.nome, atraso_meses: ATRASO, por_fase: setoresPorFase(fasesObj, lista, indice),
        periodo: lista.length ? { de: lista.map((s) => s.serie[0]?.[0]).filter(Boolean).sort()[0], ate: indice[indice.length - 1]?.[0] } : null };
    } catch (e) {
      erros[`${mercado}.setores`] = String(e?.message || e).slice(0, 160);
      if (prev?.[mercado]?.setores) m.setores = prev[mercado].setores;
    }
    body[mercado] = m;
  }
  body.metodo = {
    resumo: 'Cada indicador é comparado com a média dos seus 10 anos anteriores (z). A média dos coincidentes, suavizada em 3 meses, diz se a economia está acima ou abaixo da tendência; a variação em 3 meses diz se está subindo ou caindo.',
    janela_meses: JANELA, minimo_meses: MIN_JANELA, suavizacao_meses: 3, direcao_meses: 3,
    faixa_nivel: FAIXA_NIVEL, faixa_direcao: FAIXA_DIRECAO, atraso_setores_meses: ATRASO,
    limites: 'Dados oficiais são revisados depois da publicação; a fase do passado usa os números revisados de hoje. Retorno médio por fase é frequência histórica, não promessa.',
  };
  body.erros = erros;
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(body) + '\n');
  for (const mk of ['eua', 'brasil']) {
    const a = body[mk]?.atual; console.log(`[ciclo] ${mk}: ${a ? `${a.nome} em ${a.mes} (nível ${a.nivel}, direção ${a.direcao}, ${a.meses_na_fase} meses)` : 'sem fase'}; histórico desde ${body[mk]?.inicio}`);
  }
  if (Object.keys(erros).length) console.log('[ciclo] erros:', JSON.stringify(erros));
  if (!body.eua?.atual && !body.brasil?.atual) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main();
