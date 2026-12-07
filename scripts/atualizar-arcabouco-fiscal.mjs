#!/usr/bin/env node
/* v1379 — Coleta oficial do Monitor do Arcabouço Fiscal (Promessa vs. Realidade)
 * Fontes 100% públicas e gratuitas (Zero Supabase, zero dependência npm):
 * 1) Tesouro Transparente (CKAN API → Resultado do Tesouro Nacional · Tabela 1.1-A Valores Constantes IPCA)
 *    - Despesa Total do Governo Central: crescimento real anual (1998–atual) + média móvel 4 anos
 *    - Receita Líquida YTD real + Resultado Primário acumulado 12m (R$ bi)
 * 2) Banco Central do Brasil (API Olinda · Boletim Focus · ExpectativasMercadoAnuais)
 *    - Resultado primário (% PIB), Dívida bruta do governo geral (% PIB) e IPCA (% a.a.) para ano atual + 2 anos
 * Saída: dados-publicos/arcabouco-fiscal.json */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUT = path.resolve('dados-publicos/arcabouco-fiscal.json');
const MESES_PT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

/* Metas oficiais (LC 200/2023 · LDO/PLDO · CMN) */
const METAS = {
  despesa_teto_arcabouco: 2.5,
  despesa_piso_arcabouco: 0.6,
  despesa_promessa_2027: 1.5,
  primario_pib: {
    2026: { meta: 0.25, piso: 0.0, teto: 0.5 },
    2027: { meta: 0.5, piso: 0.25, teto: 0.75 },
    2028: { meta: 1.0, piso: 0.75, teto: 1.25 },
  },
  ipca_meta: 3.0,
  ipca_teto: 4.5,
};

function decodeXml(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

/* Leitor ZIP mínimo (Central Directory + deflate) para ler XLSX sem dependências externas */
function lerZipEntries(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('ZIP EOCD não encontrado no XLSX do Tesouro');
  const cdSize = buf.readUInt32LE(eocd + 12);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  const map = new Map();
  let off = cdOffset;
  const end = cdOffset + cdSize;
  while (off < end && buf.readUInt32LE(off) === 0x02014b50) {
    const method = buf.readUInt16LE(off + 10);
    const compSize = buf.readUInt32LE(off + 20);
    const nameLen = buf.readUInt16LE(off + 28);
    const extraLen = buf.readUInt16LE(off + 30);
    const commentLen = buf.readUInt16LE(off + 32);
    const localOff = buf.readUInt32LE(off + 42);
    const name = buf.subarray(off + 46, off + 46 + nameLen).toString('utf8');
    map.set(name, { method, compSize, localOff });
    off += 46 + nameLen + extraLen + commentLen;
  }
  return {
    getText(name) {
      const e = map.get(name);
      if (!e) return null;
      const nLen = buf.readUInt16LE(e.localOff + 26);
      const xLen = buf.readUInt16LE(e.localOff + 28);
      const dataStart = e.localOff + 30 + nLen + xLen;
      const slice = buf.subarray(dataStart, dataStart + e.compSize);
      const raw = e.method === 8 ? zlib.inflateRawSync(slice) : slice;
      return raw.toString('utf8');
    },
  };
}

function colIndex(ref) {
  const col = String(ref || '').replace(/\d+/g, '');
  let n = 0;
  for (let i = 0; i < col.length; i++) n = n * 26 + (col.charCodeAt(i) - 64);
  return n;
}

function excelSerialToYM(serial) {
  const n = Math.floor(Number(serial));
  if (!Number.isFinite(n) || n < 30000 || n > 60000) return null;
  const dt = new Date(Date.UTC(1899, 11, 30) + n * 86400000);
  return { ano: dt.getUTCFullYear(), mes: dt.getUTCMonth() + 1 };
}

function extrairSharedStrings(xml) {
  const out = [];
  if (!xml) return out;
  const reSi = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  const reT = /<t(?:\s+[^>]*)?>([\s\S]*?)<\/t>/g;
  let m;
  while ((m = reSi.exec(xml))) {
    let txt = '';
    let mt;
    reT.lastIndex = 0;
    while ((mt = reT.exec(m[1]))) txt += decodeXml(mt[1]);
    out.push(txt);
  }
  return out;
}

function acharCaminhoAba(zip, nomeAba) {
  const wb = zip.getText('xl/workbook.xml') || '';
  const rels = zip.getText('xl/_rels/workbook.xml.rels') || '';
  const relMap = {};
  for (const m of rels.matchAll(/<Relationship\b[^>]*\bId="([^"]+)"[^>]*\bTarget="([^"]+)"/g)) {
    relMap[m[1]] = 'xl/' + m[2].replace(/^\/+/, '');
  }
  for (const m of wb.matchAll(/<sheet\b[^>]*\bname="([^"]+)"[^>]*\br:id="([^"]+)"/g)) {
    if (decodeXml(m[1]).trim() === nomeAba) return relMap[m[2]] || null;
  }
  return null;
}

function parseSheetRows(xml, ss) {
  const rows = [];
  const reRow = /<row\b[^>]*\br="(\d+)"[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g;
  const reCell = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
  let mr;
  while ((mr = reRow.exec(xml))) {
    const rnum = Number(mr[1]);
    const rowBody = mr[2] || '';
    if (!rowBody) continue;
    const cells = new Map();
    let mc;
    reCell.lastIndex = 0;
    while ((mc = reCell.exec(rowBody))) {
      const attrs = mc[1];
      const body = mc[2] || '';
      if (!body) continue;
      const refM = /\br="([A-Z]+\d+)"/.exec(attrs);
      if (!refM) continue;
      const vm = /<v>([\s\S]*?)<\/v>/.exec(body);
      if (!vm) continue;
      const isStr = /\bt="s"/.test(attrs);
      const val = isStr ? (ss[Number(vm[1])] ?? '') : vm[1];
      cells.set(colIndex(refM[1]), val);
    }
    rows.push({ rnum, cells });
  }
  return rows;
}

async function coletarRTN() {
  const pkgRes = await fetch('https://www.tesourotransparente.gov.br/ckan/api/3/action/package_show?id=resultado-do-tesouro-nacional', {
    headers: { Accept: 'application/json', 'User-Agent': 'DiarioTrader/1379' },
    signal: AbortSignal.timeout(20000),
  });
  if (!pkgRes.ok) throw new Error(`CKAN Tesouro HTTP ${pkgRes.status}`);
  const pkg = await pkgRes.json();
  const recurso = (pkg?.result?.resources || []).find(
    (x) => /xlsx/i.test(x?.format || '') && /s.rie\s+hist.rica/i.test(x?.name || '') && x?.url
  );
  if (!recurso?.url) throw new Error('Recurso XLSX da Série Histórica RTN não encontrado no CKAN');

  const xRes = await fetch(recurso.url, {
    headers: { 'User-Agent': 'DiarioTrader/1379' },
    signal: AbortSignal.timeout(30000),
  });
  if (!xRes.ok) throw new Error(`Download RTN XLSX HTTP ${xRes.status}`);
  const buf = Buffer.from(await xRes.arrayBuffer());
  const zip = lerZipEntries(buf);
  const ss = extrairSharedStrings(zip.getText('xl/sharedStrings.xml'));
  const path11A = acharCaminhoAba(zip, '1.1-A');
  if (!path11A) throw new Error('Aba 1.1-A não encontrada no XLSX do RTN');
  const rows = parseSheetRows(zip.getText(path11A) || '', ss);

  let subtitulo = '';
  const dates = new Map();
  let despCells = null;
  let recLiqCells = null;
  let primCells = null;

  for (const { rnum, cells } of rows) {
    const a = String(cells.get(1) || '').trim();
    if (rnum === 3 && a) subtitulo = a;
    if (rnum === 5) {
      for (const [ci, val] of cells.entries()) {
        if (ci > 1) {
          const ym = excelSerialToYM(val);
          if (ym) dates.set(ci, ym);
        }
      }
    }
    const up = a.toUpperCase();
    if (!despCells && up.startsWith('4. DESPESA TOTAL')) despCells = cells;
    if (!recLiqCells && up.startsWith('3. RECEITA L')) recLiqCells = cells;
    if (!primCells && up.startsWith('5. RESULTADO PRIM')) primCells = cells;
  }
  if (!despCells || !dates.size) throw new Error('Linhas de Despesa Total ou datas não encontradas na aba 1.1-A');

  const agruparPorAno = (cells) => {
    const byYr = new Map();
    for (const [ci, ym] of dates.entries()) {
      const raw = cells?.get(ci);
      const v = Number(raw);
      if (!Number.isFinite(v)) continue;
      if (!byYr.has(ym.ano)) byYr.set(ym.ano, []);
      byYr.get(ym.ano).push({ mes: ym.mes, val: v });
    }
    for (const arr of byYr.values()) arr.sort((a, b) => a.mes - b.mes);
    return byYr;
  };

  const despByYr = agruparPorAno(despCells);
  const recByYr = recLiqCells ? agruparPorAno(recLiqCells) : new Map();
  const primByYr = primCells ? agruparPorAno(primCells) : new Map();

  const anos = [...despByYr.keys()].sort((a, b) => a - b);
  const ultimoAno = anos[anos.length - 1];
  const ultMeses = despByYr.get(ultimoAno) || [];
  const ultimoMes = ultMeses[ultMeses.length - 1]?.mes || 12;
  const refIso = `${ultimoAno}-${String(ultimoMes).padStart(2, '0')}`;
  const refLabel = `${MESES_PT[ultimoMes - 1]}/${ultimoAno}`;

  const totaisAnuais = new Map();
  for (const ano of anos) {
    const arr = despByYr.get(ano) || [];
    if (arr.length === 12) totaisAnuais.set(ano, arr.reduce((s, x) => s + x.val, 0));
  }

  const serieDespesa = [];
  for (const ano of anos) {
    if (ano < 1998) continue;
    const arr = despByYr.get(ano) || [];
    let cresc = null;
    let parcial = false;
    let meses = arr.length;
    if (arr.length === 12 && totaisAnuais.has(ano - 1)) {
      cresc = ((totaisAnuais.get(ano) / totaisAnuais.get(ano - 1)) - 1) * 100;
    } else if (ano === ultimoAno && arr.length > 0 && despByYr.has(ano - 1)) {
      const mos = new Set(arr.map((x) => x.mes));
      const curSum = arr.reduce((s, x) => s + x.val, 0);
      const prevArr = (despByYr.get(ano - 1) || []).filter((x) => mos.has(x.mes));
      const prevSum = prevArr.reduce((s, x) => s + x.val, 0);
      if (prevArr.length === arr.length && prevSum > 0) {
        cresc = ((curSum / prevSum) - 1) * 100;
        parcial = arr.length < 12;
      }
    }
    if (cresc != null && Number.isFinite(cresc)) {
      serieDespesa.push({ ano, cresc_real: +cresc.toFixed(2), parcial, meses });
    }
  }

  /* Média móvel de 4 anos (crescimento real anual) */
  for (let i = 0; i < serieDespesa.length; i++) {
    const win = serieDespesa.slice(Math.max(0, i - 3), i + 1);
    const mm4 = win.reduce((s, x) => s + x.cresc_real, 0) / win.length;
    serieDespesa[i].mm4 = +mm4.toFixed(2);
  }

  /* Receita Líquida YTD real */
  let receitaYtdReal = null;
  if (recByYr.has(ultimoAno) && recByYr.has(ultimoAno - 1)) {
    const curArr = recByYr.get(ultimoAno);
    const mos = new Set(curArr.map((x) => x.mes));
    const curSum = curArr.reduce((s, x) => s + x.val, 0);
    const prevSum = (recByYr.get(ultimoAno - 1) || []).filter((x) => mos.has(x.mes)).reduce((s, x) => s + x.val, 0);
    if (prevSum > 0) receitaYtdReal = +(((curSum / prevSum) - 1) * 100).toFixed(2);
  }

  /* Resultado Primário Acumulado 12 meses (R$ bilhões, valores constantes IPCA) */
  const primMensal = [];
  for (const ano of [...primByYr.keys()].sort((a, b) => a - b)) {
    for (const x of primByYr.get(ano)) primMensal.push({ ano, mes: x.mes, val: x.val });
  }
  const prim12mBi = primMensal.length >= 12
    ? +(primMensal.slice(-12).reduce((s, x) => s + x.val, 0) / 1000).toFixed(1)
    : null;

  return {
    rtn_ref: refIso,
    rtn_label: refLabel,
    rtn_subtitulo: subtitulo,
    rtn_recurso_url: recurso.url,
    despesa_real_anual: serieDespesa,
    receita_liquida_ytd_real: receitaYtdReal,
    primario_12m_bi: prim12mBi,
  };
}

async function coletarFocusFiscal() {
  const anoBase = new Date().getFullYear();
  const anos = [anoBase, anoBase + 1, anoBase + 2];
  const indicadores = [
    { key: 'primario', nome: 'Resultado primário' },
    { key: 'divida_bruta', nome: 'Dívida bruta do governo geral' },
    { key: 'ipca', nome: 'IPCA' },
  ];
  const out = {};
  let dataMaisRecente = '';

  for (const ind of indicadores) {
    out[ind.key] = {};
    for (const ano of anos) {
      const url = `https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoAnuais?$filter=Indicador%20eq%20'${encodeURIComponent(ind.nome)}'%20and%20DataReferencia%20eq%20'${ano}'%20and%20baseCalculo%20eq%200&$orderby=Data%20desc&$top=25&$format=json`;
      try {
        const r = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'DiarioTrader/1379' }, signal: AbortSignal.timeout(15000) });
        if (!r.ok) continue;
        const j = await r.json();
        const rows = (j?.value || []).filter((x) => Number.isFinite(Number(x?.Mediana)));
        if (!rows.length) continue;
        const ult = rows[0];
        const ant4s = rows[Math.min(rows.length - 1, 20)] || null;
        const dUlt = String(ult.Data || '').slice(0, 10);
        if (dUlt > dataMaisRecente) dataMaisRecente = dUlt;
        const med = +Number(ult.Mediana).toFixed(2);
        const medAnt = ant4s ? +Number(ant4s.Mediana).toFixed(2) : null;
        out[ind.key][String(ano)] = {
          mediana: med,
          anterior_4s: medAnt,
          delta_4s: medAnt != null ? +(med - medAnt).toFixed(2) : null,
          data: dUlt,
        };
      } catch {}
    }
  }
  return { data_focus: dataMaisRecente, anos: anos.map(String), ...out };
}

function montarPlacar(rtn, focus) {
  const ultDesp = rtn.despesa_real_anual[rtn.despesa_real_anual.length - 1];
  const anoAtual = ultDesp?.ano || new Date().getFullYear();
  const proxAno = anoAtual + 1;
  const mais2Ano = anoAtual + 2;

  const primCur = focus.primario?.[String(anoAtual)]?.mediana ?? null;
  const primProx = focus.primario?.[String(proxAno)]?.mediana ?? null;
  const ipcaCur = focus.ipca?.[String(anoAtual)]?.mediana ?? null;
  const divCur = focus.divida_bruta?.[String(anoAtual)]?.mediana ?? null;
  const div28 = focus.divida_bruta?.[String(mais2Ano)]?.mediana ?? null;

  const metaPrimCur = METAS.primario_pib[anoAtual] || { meta: 0.25, piso: 0.0 };
  const metaPrimProx = METAS.primario_pib[proxAno] || { meta: 0.5, piso: 0.25 };

  const fmtS = (v, suf = '%') => (v == null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2).replace('.', ',')}${suf}`);
  const fmtN = (v, suf = '%') => (v == null ? '—' : `${v.toFixed(2).replace('.', ',')}${suf}`);

  const placar = [];

  if (ultDesp) {
    const gap = +(ultDesp.cresc_real - METAS.despesa_teto_arcabouco).toFixed(2);
    placar.push({
      indicador: `Despesa Real ${anoAtual}${ultDesp.parcial ? ` (${ultDesp.meses}m)` : ''}`,
      promessa: `Teto +${METAS.despesa_teto_arcabouco.toFixed(1).replace('.', ',')}%`,
      realizado: fmtS(ultDesp.cresc_real),
      desvio: fmtS(gap, ' p.p.'),
      status: gap > 0.3 ? 'FURANDO' : gap > 0 ? 'NO LIMITE' : 'CUMPRINDO',
    });
    const gapMm = +(ultDesp.mm4 - METAS.despesa_teto_arcabouco).toFixed(2);
    placar.push({
      indicador: 'Despesa Real (Média 4 anos)',
      promessa: `Teto +${METAS.despesa_teto_arcabouco.toFixed(1).replace('.', ',')}%`,
      realizado: fmtS(ultDesp.mm4),
      desvio: fmtS(gapMm, ' p.p.'),
      status: gapMm > 0.3 ? 'FURANDO' : gapMm > 0 ? 'NO LIMITE' : 'CUMPRINDO',
    });
  }

  if (primCur != null) {
    const gap = +(primCur - metaPrimCur.meta).toFixed(2);
    placar.push({
      indicador: `Primário ${anoAtual} (% PIB · Focus)`,
      promessa: `${fmtS(metaPrimCur.meta)} (piso ${fmtN(metaPrimCur.piso)})`,
      realizado: fmtS(primCur),
      desvio: fmtS(gap, ' p.p.'),
      status: primCur < metaPrimCur.piso ? 'FURANDO' : primCur < metaPrimCur.meta ? 'NO LIMITE' : 'CUMPRINDO',
    });
  }

  if (primProx != null) {
    const gap = +(primProx - metaPrimProx.meta).toFixed(2);
    placar.push({
      indicador: `Primário ${proxAno} (% PIB · Focus)`,
      promessa: `${fmtS(metaPrimProx.meta)} (piso ${fmtN(metaPrimProx.piso)})`,
      realizado: fmtS(primProx),
      desvio: fmtS(gap, ' p.p.'),
      status: primProx < metaPrimProx.piso ? 'FURANDO' : primProx < metaPrimProx.meta ? 'NO LIMITE' : 'CUMPRINDO',
    });
  }

  if (ipcaCur != null) {
    const gapTeto = +(ipcaCur - METAS.ipca_teto).toFixed(2);
    placar.push({
      indicador: `IPCA ${anoAtual} (Focus vs. CMN)`,
      promessa: `3,00% (teto 4,50%)`,
      realizado: fmtN(ipcaCur),
      desvio: gapTeto > 0 ? `${fmtS(gapTeto, ' p.p.')} teto` : `${fmtS(ipcaCur - METAS.ipca_meta, ' p.p.')} meta`,
      status: ipcaCur > METAS.ipca_teto ? 'ACIMA TETO' : ipcaCur > METAS.ipca_meta + 0.5 ? 'ALERTA' : 'CUMPRINDO',
    });
  }

  if (divCur != null && div28 != null) {
    const delta = +(div28 - divCur).toFixed(2);
    placar.push({
      indicador: `Dívida Bruta/PIB (${anoAtual}→${mais2Ano})`,
      promessa: 'Estabilizar',
      realizado: `${divCur.toFixed(1).replace('.', ',')}% → ${div28.toFixed(1).replace('.', ',')}%`,
      desvio: fmtS(delta, ' p.p.'),
      status: delta > 4 ? 'SUBINDO FORTE' : delta > 1 ? 'SUBINDO' : 'ESTÁVEL',
    });
  }

  return placar;
}

async function main() {
  const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : null;
  const [rtn, focus] = await Promise.all([coletarRTN(), coletarFocusFiscal()]);
  const placar = montarPlacar(rtn, focus);

  const payload = {
    versao: 'v1379',
    gerado_em: new Date().toISOString(),
    fonte: 'Tesouro Nacional (RTN · Valores Constantes IPCA) + Banco Central (Boletim Focus · Olinda)',
    metas: METAS,
    rtn,
    focus,
    placar,
    rtn_mudou: Boolean(prev?.rtn?.rtn_ref && prev.rtn.rtn_ref !== rtn.rtn_ref),
  };

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  const ult = rtn.despesa_real_anual[rtn.despesa_real_anual.length - 1];
  console.log(
    `[arcabouco-fiscal] OK · RTN ${rtn.rtn_label} · Despesa ${ult?.ano}: ${ult?.cresc_real}% (MM4: ${ult?.mm4}%) · Focus ${focus.data_focus} · ${placar.length} linhas no placar`
  );
}

main().catch((err) => {
  console.error('[arcabouco-fiscal] ERRO:', err?.message || err);
  process.exit(1);
});
