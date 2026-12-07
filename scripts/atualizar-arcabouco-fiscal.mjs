#!/usr/bin/env node
/* v1382 — Coleta oficial do Monitor do Arcabouço Fiscal (Promessa vs. Realidade vs. Expectativa)
 * Metodologia contábil e econômica rigorosa (Zero Supabase, zero dependência npm):
 * 1) Tesouro Nacional (CKAN API → RTN Tabela 1.1-A Valores Constantes IPCA):
 *    - Separa Despesa Primária Total (4. DESPESA TOTAL) da Despesa Sujeita ao Limite (proxy LC 200/2023 Art. 3º § 2º,
 *      excluindo Créditos Extraordinários, FUNDEB, FCDF, Lei Kandir e Financiamento Eleitoral).
 *    - Média móvel de 4 anos calculada ESTRITAMENTE sobre anos completos (exclui ano parcial em curso).
 *    - Ano parcial (Jan–Out/2026) comparado em base equivalente (Jan–Out/2026 vs. Jan–Out/2025, IPCA) e sinalizado.
 * 2) Banco Central (API SGS — Estatísticas Fiscais / IBGE):
 *    - Dívida Bruta do Governo Geral observada (SGS 13762) e IPCA 12m observado (SGS 13522).
 * 3) Banco Central (API Olinda — Boletim Focus):
 *    - Expectativas de Resultado Primário (% PIB), Dívida Bruta (% PIB) e IPCA (% a.a.), claramente separadas de dados realizados.
 * 4) Nova Regra Fiscal — Proposta 2027 (Ministério da Fazenda, 07/12/2026 — 2ª etapa do Plano do Equilíbrio das Contas):
 *    - Monitorada em bloco separado da LC 200/2023 vigente, sem contabilizar R$ 160 bi como economia realizada.
 * Saída: dados-publicos/arcabouco-fiscal.json */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUT = path.resolve('dados-publicos/arcabouco-fiscal.json');
const MACRO_FISCAL_LOCAL = path.resolve('dados-publicos/macro-fiscal.json');
const MESES_PT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

/* Parâmetros legais vigentes (LC 200/2023 · LDO · CMN) — separados da Proposta PEC 2027 */
const METAS_VIGENTES = {
  norma: 'LC 200/2023 (Arcabouço Fiscal vigente)',
  despesa_teto_arcabouco: 2.5,
  despesa_piso_arcabouco: 0.6,
  primario_pib: {
    2026: { meta: 0.25, piso: 0.0, teto: 0.5 },
    2027: { meta: 0.5, piso: 0.25, teto: 0.75 },
    2028: { meta: 1.0, piso: 0.75, teto: 1.25 },
  },
  ipca_meta: 3.0,
  ipca_teto: 4.5,
};

/* Segunda etapa do Plano do Equilíbrio das Contas — Ministério da Fazenda, publicação oficial de 07/12/2026 */
const PROPOSTA_2027 = {
  titulo: 'Nova Regra Fiscal — Proposta 2027',
  subtitulo: '2ª etapa do Plano do Equilíbrio das Contas · Proposta anunciada (não substitui a LC 200/2023 vigente)',
  fonte: 'Ministério da Fazenda (publicação oficial de 07/12/2026)',
  data_anuncio: '2026-12-07',
  status_legislativo: 'ANUNCIADA', // Escala oficial: ANUNCIADA | PROTOCOLADA | EM TRAMITAÇÃO | APROVADA | REGULAMENTADA | EM VIGOR
  estagios_legislativos: ['Anunciada', 'Protocolada', 'Em tramitação', 'Aprovada', 'Regulamentada', 'Em vigor'],
  substitui_lc200: false,
  abrangencia: 'Despesas primárias da União sujeitas aos limites fiscais (Poder Executivo e demais Poderes abrangidos na PEC)',
  condicao_acionamento: 'Crescimento real abaixo de 1,8% a.a. condicionado à trajetória de alta da Dívida Bruta do Governo Geral (DBGG/PIB)',
  referencia_divida: 'Dívida Bruta do Governo Geral (DBGG · % PIB · Banco Central)',
  dependencia_legislativa: 'Depende de protocolo, aprovação de PEC (Câmara e Senado, 2 turnos) e regulamentação posterior',
  gatilho_despesa_real: 1.8,
  etapa1_estimada_bi: 60,
  etapa2_estimada_bi: 100,
  impacto_potencial_bi: 160,
  impacto_estimado_bi: 160,
  economia_realizada_bi: 0,
  economia_pendente_bi: 160,
  nota_impacto: 'R$ 60 bi (1ª etapa) + R$ 100 bi (2ª etapa) = R$ 160 bi potenciais, condicionados à aprovação integral, regulamentação e horizonte oficial.',
  efeito_divida_projetado: 'Estabilização condicionada à aprovação integral da PEC e regulamentação',
  medidas: [
    {
      id: 'gatilho_18',
      nome: 'Gatilho < 1,8% real (desp. sujeitas · União)',
      detalhe: 'Acionado se DBGG/PIB subir; depende de PEC (LC 200 +2,5% segue vigente)',
      status: 'ANUNCIADA (PEC)',
    },
    {
      id: 'emendas_30',
      nome: 'Redução de 30% em emendas parlamentares',
      detalhe: 'Depende de aprovação legislativa no Congresso (Câmara e Senado)',
      status: 'ANUNCIADA (PEC)',
    },
    {
      id: 'custeio_30',
      nome: 'Redução de 30% no custeio administrativo',
      detalhe: 'Poder Executivo da União; exceto despesas de Saúde e Educação',
      status: 'ANUNCIADA (PEC)',
    },
    {
      id: 'fundos_30',
      nome: 'Redução de 30% nos Fundos Eleitoral/Partidário',
      detalhe: 'Alteração legal/constitucional sujeita à aprovação parlamentar',
      status: 'ANUNCIADA (PEC)',
    },
  ],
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

function buildSerieAnual(byYr, anos, ultimoAno) {
  const totaisCompletos = new Map();
  for (const ano of anos) {
    const arr = byYr.get(ano) || [];
    if (arr.length === 12) totaisCompletos.set(ano, arr.reduce((s, x) => s + x.val, 0));
  }
  const serie = [];
  for (const ano of anos) {
    if (ano < 1998) continue;
    const arr = byYr.get(ano) || [];
    let cresc = null;
    let parcial = false;
    const meses = arr.length;
    if (arr.length === 12 && totaisCompletos.has(ano - 1) && totaisCompletos.get(ano - 1) > 0) {
      cresc = ((totaisCompletos.get(ano) / totaisCompletos.get(ano - 1)) - 1) * 100;
    } else if (ano === ultimoAno && arr.length > 0 && byYr.has(ano - 1)) {
      const mos = new Set(arr.map((x) => x.mes));
      const curSum = arr.reduce((s, x) => s + x.val, 0);
      const prevArr = (byYr.get(ano - 1) || []).filter((x) => mos.has(x.mes));
      const prevSum = prevArr.reduce((s, x) => s + x.val, 0);
      if (prevArr.length === arr.length && prevSum > 0) {
        cresc = ((curSum / prevSum) - 1) * 100;
        parcial = arr.length < 12;
      }
    }
    if (cresc != null && Number.isFinite(cresc)) {
      serie.push({ ano, cresc_real: +cresc.toFixed(2), parcial, meses });
    }
  }
  /* Média móvel de 4 anos ESTRITAMENTE sobre anos completos (nunca mistura ano parcial) */
  const completos = serie.filter((x) => !x.parcial);
  for (let i = 0; i < serie.length; i++) {
    if (serie[i].parcial) {
      serie[i].mm4 = null;
      continue;
    }
    const idxComp = completos.findIndex((c) => c.ano === serie[i].ano);
    if (idxComp >= 3) {
      const win = completos.slice(idxComp - 3, idxComp + 1);
      serie[i].mm4 = +(win.reduce((s, x) => s + x.cresc_real, 0) / 4).toFixed(2);
    } else {
      serie[i].mm4 = null;
    }
  }
  return serie;
}

async function coletarRTN() {
  const pkgRes = await fetch('https://www.tesourotransparente.gov.br/ckan/api/3/action/package_show?id=resultado-do-tesouro-nacional', {
    headers: { Accept: 'application/json', 'User-Agent': 'DiarioTrader/1382' },
    signal: AbortSignal.timeout(20000),
  });
  if (!pkgRes.ok) throw new Error(`CKAN Tesouro HTTP ${pkgRes.status}`);
  const pkg = await pkgRes.json();
  const recurso = (pkg?.result?.resources || []).find(
    (x) => /xlsx/i.test(x?.format || '') && /s.rie\s+hist.rica/i.test(x?.name || '') && x?.url
  );
  if (!recurso?.url) throw new Error('Recurso XLSX da Série Histórica RTN não encontrado no CKAN');

  const xRes = await fetch(recurso.url, {
    headers: { 'User-Agent': 'DiarioTrader/1382' },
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
  const capturas = {
    total: null,
    recLiq: null,
    prim: null,
    jurosNom: null,  // 9. JUROS NOMINAIS
    resNom: null,    // 10. RESULTADO NOMINAL DO GOVERNO CENTRAL
    credExtra: null, // 4.3.07 Créditos Extraordinários (Art. 3º § 2º II LC 200/2023)
    fundeb: null,    // 4.3.10 FUNDEB (Art. 3º § 2º III LC 200/2023)
    fcdf: null,      // 4.3.11 Fundo Constitucional DF (Art. 3º § 2º I LC 200/2023)
    kandir: null,    // 4.3.13 Lei Kandir / LC 176/2020 (Transferências constitucionais excluídas)
    eleitoral: null, // 4.3.19 Financiamento de Campanha Eleitoral (Art. 3º § 2º IV LC 200/2023)
  };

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
    if (!capturas.total && up.startsWith('4. DESPESA TOTAL')) capturas.total = cells;
    if (!capturas.recLiq && up.startsWith('3. RECEITA L')) capturas.recLiq = cells;
    if (!capturas.prim && up.startsWith('5. RESULTADO PRIM')) capturas.prim = cells;
    if (!capturas.jurosNom && up.startsWith('9. JUROS NOMINAIS')) capturas.jurosNom = cells;
    if (!capturas.resNom && up.startsWith('10. RESULTADO NOMINAL')) capturas.resNom = cells;
    if (!capturas.credExtra && up.startsWith('4.3.07')) capturas.credExtra = cells;
    if (!capturas.fundeb && up.startsWith('4.3.10')) capturas.fundeb = cells;
    if (!capturas.fcdf && up.startsWith('4.3.11')) capturas.fcdf = cells;
    if (!capturas.kandir && up.startsWith('4.3.13')) capturas.kandir = cells;
    if (!capturas.eleitoral && up.startsWith('4.3.19')) capturas.eleitoral = cells;
  }
  if (!capturas.total || !dates.size) throw new Error('Linhas de Despesa Total ou datas não encontradas na aba 1.1-A');

  const agrupar = (cells) => {
    const byYr = new Map();
    for (const [ci, ym] of dates.entries()) {
      const v = Number(cells?.get(ci));
      if (!Number.isFinite(v)) continue;
      if (!byYr.has(ym.ano)) byYr.set(ym.ano, []);
      byYr.get(ym.ano).push({ mes: ym.mes, val: v });
    }
    for (const arr of byYr.values()) arr.sort((a, b) => a.mes - b.mes);
    return byYr;
  };

  const soma12mBi = (byYr) => {
    const flat = [];
    for (const ano of [...byYr.keys()].sort((a, b) => a - b)) {
      for (const x of byYr.get(ano)) flat.push(x.val);
    }
    return flat.length >= 12 ? +(flat.slice(-12).reduce((s, x) => s + x, 0) / 1000).toFixed(1) : null;
  };

  const totalByYr = agrupar(capturas.total);
  const recByYr = capturas.recLiq ? agrupar(capturas.recLiq) : new Map();
  const primByYr = capturas.prim ? agrupar(capturas.prim) : new Map();
  const jurosNomByYr = capturas.jurosNom ? agrupar(capturas.jurosNom) : new Map();
  const resNomByYr = capturas.resNom ? agrupar(capturas.resNom) : new Map();
  const exList = [capturas.credExtra, capturas.fundeb, capturas.fcdf, capturas.kandir, capturas.eleitoral].filter(Boolean).map(agrupar);

  /* Série separada: Despesa Primária Sujeita ao Limite (proxy LC 200/2023 Art. 3º § 2º na base caixa IPCA do RTN) */
  const sujeitaByYr = new Map();
  for (const [ano, arr] of totalByYr.entries()) {
    const netArr = arr.map(({ mes, val }) => {
      let exSum = 0;
      for (const exMap of exList) {
        const hit = (exMap.get(ano) || []).find((x) => x.mes === mes);
        if (hit && Number.isFinite(hit.val)) exSum += hit.val;
      }
      return { mes, val: val - exSum };
    });
    sujeitaByYr.set(ano, netArr);
  }

  const anos = [...totalByYr.keys()].sort((a, b) => a - b);
  const ultimoAno = anos[anos.length - 1];
  const ultMeses = totalByYr.get(ultimoAno) || [];
  const ultimoMes = ultMeses[ultMeses.length - 1]?.mes || 12;
  const refIso = `${ultimoAno}-${String(ultimoMes).padStart(2, '0')}`;
  const refLabel = `${MESES_PT[ultimoMes - 1]}/${ultimoAno}`;

  const serieTotal = buildSerieAnual(totalByYr, anos, ultimoAno);
  const serieSujeita = buildSerieAnual(sujeitaByYr, anos, ultimoAno);

  /* Mescla em despesa_real_anual mantendo compatibilidade + série separada sujeita_lc200 */
  const sujPorAno = new Map(serieSujeita.map((x) => [x.ano, x]));
  const despesaRealAnual = serieTotal.map((x) => {
    const s = sujPorAno.get(x.ano);
    return {
      ano: x.ano,
      cresc_real: x.cresc_real,
      mm4: x.mm4, // apenas anos completos (null em ano parcial)
      sujeita_cresc_real: s?.cresc_real ?? null,
      sujeita_mm4: s?.mm4 ?? null,
      parcial: x.parcial,
      meses: x.meses,
    };
  });

  const ultComp = [...despesaRealAnual].reverse().find((x) => !x.parcial) || null;
  const ultPonto = despesaRealAnual[despesaRealAnual.length - 1] || null;

  /* Receita Líquida YTD real */
  let receitaYtdReal = null;
  if (recByYr.has(ultimoAno) && recByYr.has(ultimoAno - 1)) {
    const curArr = recByYr.get(ultimoAno);
    const mos = new Set(curArr.map((x) => x.mes));
    const curSum = curArr.reduce((s, x) => s + x.val, 0);
    const prevSum = (recByYr.get(ultimoAno - 1) || []).filter((x) => mos.has(x.mes)).reduce((s, x) => s + x.val, 0);
    if (prevSum > 0) receitaYtdReal = +(((curSum / prevSum) - 1) * 100).toFixed(2);
  }

  const prim12mBi = soma12mBi(primByYr);
  const jurosNom12mBi = soma12mBi(jurosNomByYr);
  const resNom12mBi = soma12mBi(resNomByYr);

  return {
    rtn_ref: refIso,
    rtn_label: refLabel,
    rtn_subtitulo: subtitulo,
    rtn_recurso_url: recurso.url,
    metodologia_despesa: 'Tabela 1.1-A do RTN (valores constantes pelo IPCA). Despesa Sujeita ao Limite exclui exceções expressas da LC 200/2023 Art. 3º § 2º (Créditos Extraordinários, FUNDEB, FCDF, Lei Kandir e Financiamento Eleitoral). MM4 usa exclusivamente 4 anos completos.',
    ultimo_ano_completo: ultComp?.ano ?? null,
    mm4_completos_total: ultComp?.mm4 ?? null,
    mm4_completos_sujeita: ultComp?.sujeita_mm4 ?? null,
    mm4_janela_completa: ultComp ? `${ultComp.ano - 3}–${ultComp.ano}` : null,
    parcial_atual: ultPonto?.parcial ? {
      ano: ultPonto.ano,
      meses: ultPonto.meses,
      periodo: `Jan–${MESES_PT[ultimoMes - 1]}/${ultPonto.ano}`,
      despesa_total_real: ultPonto.cresc_real,
      despesa_sujeita_real: ultPonto.sujeita_cresc_real,
    } : null,
    despesa_real_anual: despesaRealAnual,
    receita_liquida_ytd_real: receitaYtdReal,
    primario_12m_bi: prim12mBi,
    juros_nominais_12m_bi: jurosNom12mBi,
    resultado_nominal_12m_bi: resNom12mBi,
  };
}

function brDataParaIso(brDate) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(brDate || ''));
  return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
}

async function bcbSgsSerie(serie, n = 14) {
  for (let tentativa = 0; tentativa < 2; tentativa += 1) {
    try {
      const r = await fetch(`https://api.bcb.gov.br/dados/serie/bcdata.sgs.${serie}/dados/ultimos/${n}?formato=json`, {
        headers: { Accept: 'application/json', 'User-Agent': 'DiarioTrader/1385' },
        signal: AbortSignal.timeout(12000),
      });
      if (!r.ok) continue;
      const arr = await r.json();
      if (!Array.isArray(arr) || !arr.length) continue;
      const pts = arr
        .map((x) => ({
          iso: brDataParaIso(x?.data),
          data: String(x?.data || ''),
          valor: Number(String(x?.valor || '').replace(',', '.')),
        }))
        .filter((x) => x.iso && Number.isFinite(x.valor))
        .sort((a, b) => a.iso.localeCompare(b.iso));
      if (!pts.length) continue;
      const ult = pts[pts.length - 1];
      const ant = pts.length >= 2 ? pts[pts.length - 2] : null;
      const a12 = pts.length >= 13 ? pts[pts.length - 13] : null;
      return {
        valor: +ult.valor.toFixed(2),
        data: ult.data,
        iso: ult.iso,
        anterior_mes: ant ? +ant.valor.toFixed(2) : null,
        var_mensal: ant ? +(ult.valor - ant.valor).toFixed(2) : null,
        anterior_12m: a12 ? +a12.valor.toFixed(2) : null,
        var_12m: a12 ? +(ult.valor - a12.valor).toFixed(2) : null,
        historico: pts.map((p) => [p.iso, +p.valor.toFixed(2)]),
      };
    } catch {
      /* tenta novamente */
    }
  }
  return null;
}

async function coletarRealidadeBCB() {
  const local = fs.existsSync(MACRO_FISCAL_LOCAL) ? JSON.parse(fs.readFileSync(MACRO_FISCAL_LOCAL, 'utf8')) : null;
  /* Sequencial para evitar rate-limit de conexões simultâneas na API SGS do BCB */
  const divSgs = await bcbSgsSerie(13762, 14);    // DBGG % PIB
  const dlspSgs = await bcbSgsSerie(4513, 14);    // DLSP % PIB
  const nomSgs = await bcbSgsSerie(5727, 14);     // NFSP Nominal 12m % PIB (positivo = déficit)
  const primSpSgs = await bcbSgsSerie(5793, 14);  // NFSP Primário 12m % PIB (positivo = déficit)
  const ipcaSgs = await bcbSgsSerie(13522, 14);   // IPCA 12m
  const selicSgs = await bcbSgsSerie(432, 6);     // Selic Meta
  const fmtMes = (brDate) => {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(brDate || ''));
    return m ? `${MESES_PT[Number(m[2]) - 1]}/${m[3]}` : String(brDate || '');
  };
  const div = divSgs || (local?.brasil?.divida_bruta_pib?.valor != null ? { valor: Number(local.brasil.divida_bruta_pib.valor), data: local.brasil.divida_bruta_pib.data } : null);
  const dlsp = dlspSgs || (local?.brasil?.divida_liquida_pib?.valor != null ? { valor: Number(local.brasil.divida_liquida_pib.valor), data: local.brasil.divida_liquida_pib.data } : null);
  const ipca = ipcaSgs || (local?.brasil?.ipca_12m?.valor != null ? { valor: Number(local.brasil.ipca_12m.valor), data: local.brasil.ipca_12m.data } : null);
  const selic = selicSgs || (local?.brasil?.selic_meta?.valor != null ? { valor: Number(local.brasil.selic_meta.valor), data: local.brasil.selic_meta.data } : null);
  const ptax = local?.brasil?.dolar_ptax?.valor != null ? { valor: Number(local.brasil.dolar_ptax.valor), data: local.brasil.dolar_ptax.data } : null;
  const juroReal = selic && ipca ? +((((1 + selic.valor / 100) / (1 + ipca.valor / 100)) - 1) * 100).toFixed(2) : (local?.brasil?.juro_real_expost ?? null);

  /* Identidade contábil oficial BCB (NFSP acum. 12m, % PIB): Juros Nominais = NFSP Nominal - NFSP Primário */
  const resultadoNominalPib = nomSgs ? {
    valor: +(-nomSgs.valor).toFixed(2), // sinal fiscal usual: negativo = déficit
    anterior_12m: nomSgs.anterior_12m != null ? +(-nomSgs.anterior_12m).toFixed(2) : null,
    var_12m: nomSgs.var_12m != null ? +(-nomSgs.var_12m).toFixed(2) : null,
    data: nomSgs.data,
    periodo: fmtMes(nomSgs.data),
    fonte: 'BCB · SGS 5727 (NFSP Nominal 12m · % PIB)',
  } : null;

  const primarioSpPib = primSpSgs ? {
    valor: +(-primSpSgs.valor).toFixed(2),
    anterior_12m: primSpSgs.anterior_12m != null ? +(-primSpSgs.anterior_12m).toFixed(2) : null,
    data: primSpSgs.data,
    periodo: fmtMes(primSpSgs.data),
    fonte: 'BCB · SGS 5793 (NFSP Primário 12m · % PIB)',
  } : null;

  const jurosNominaisPib = (nomSgs && primSpSgs) ? {
    valor: +(nomSgs.valor - primSpSgs.valor).toFixed(2),
    anterior_12m: (nomSgs.anterior_12m != null && primSpSgs.anterior_12m != null)
      ? +(nomSgs.anterior_12m - primSpSgs.anterior_12m).toFixed(2)
      : null,
    var_12m: (nomSgs.anterior_12m != null && primSpSgs.anterior_12m != null)
      ? +((nomSgs.valor - primSpSgs.valor) - (nomSgs.anterior_12m - primSpSgs.anterior_12m)).toFixed(2)
      : null,
    data: nomSgs.data,
    periodo: fmtMes(nomSgs.data),
    fonte: 'BCB · SGS 5727 − SGS 5793 (Juros Nominais 12m · % PIB)',
  } : null;

  return {
    divida_bruta_pib: div ? { ...div, valor: +div.valor.toFixed(2), periodo: fmtMes(div.data), fonte: 'BCB · SGS 13762' } : null,
    divida_liquida_pib: dlsp ? { ...dlsp, valor: +dlsp.valor.toFixed(2), periodo: fmtMes(dlsp.data), fonte: 'BCB · SGS 4513' } : null,
    resultado_nominal_12m_pib: resultadoNominalPib,
    primario_sp_12m_pib: primarioSpPib,
    juros_nominais_12m_pib: jurosNominaisPib,
    ipca_12m: ipca ? { valor: +ipca.valor.toFixed(2), data: ipca.data, periodo: fmtMes(ipca.data), fonte: 'IBGE / BCB · SGS 13522' } : null,
    selic_meta: selic ? { valor: +selic.valor.toFixed(2), data: selic.data, fonte: 'BCB · SGS 432' } : null,
    dolar_ptax: ptax ? { valor: +ptax.valor.toFixed(2), data: ptax.data, fonte: 'BCB · PTAX' } : null,
    juro_real_expost: juroReal != null ? { valor: +Number(juroReal).toFixed(2), fonte: 'Fisher (Selic Meta / IPCA 12m · distinto de juros nominais)' } : null,
  };
}

async function coletarFocusFiscal() {
  const anoBase = new Date().getFullYear();
  const anos = [anoBase, anoBase + 1, anoBase + 2];
  const indicadores = [
    { key: 'primario', nome: 'Resultado primário' },
    { key: 'divida_bruta', nome: 'Dívida bruta do governo geral' },
    { key: 'ipca', nome: 'IPCA' },
    { key: 'pib', nome: 'PIB Total' },
  ];
  const out = {};
  let dataMaisRecente = '';

  for (const ind of indicadores) {
    out[ind.key] = {};
    for (const ano of anos) {
      const url = `https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoAnuais?$filter=Indicador%20eq%20'${encodeURIComponent(ind.nome)}'%20and%20DataReferencia%20eq%20'${ano}'%20and%20baseCalculo%20eq%200&$orderby=Data%20desc&$top=25&$format=json`;
      try {
        const r = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'DiarioTrader/1385' }, signal: AbortSignal.timeout(15000) });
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

function classificarLc200(ultPonto, tetoLc) {
  if (!ultPonto || ultPonto.sujeita_cresc_real == null) return { status: 'SEM DADO', nota: 'Dados insuficientes.' };
  const gap = +(ultPonto.sujeita_cresc_real - tetoLc).toFixed(2);
  const fechado = !ultPonto.parcial && ultPonto.meses === 12;
  if (gap <= 0) return { status: 'DENTRO DO LIMITE', gap, fechado, nota: fechado ? 'Exercício encerrado dentro do limite legal.' : 'Execução parcial dentro do teto proporcional.' };
  if (fechado) return { status: 'DESCUMPRIMENTO CONFIRMADO', gap, fechado, nota: 'Exercício anual encerrado acima do teto real da LC 200/2023.' };
  if (gap > 1.2 || ultPonto.meses >= 11) return { status: 'RISCO DE DESCUMPRIMENTO', gap, fechado, nota: `Execução parcial (${ultPonto.meses}/12m) com desvio elevado; apuração legal ocorre no encerramento anual.` };
  return { status: 'ALERTA DE EXECUÇÃO', gap, fechado, nota: `Execução parcial (${ultPonto.meses}/12m) acima da taxa anual de +2,5%; exercício em curso não configura descumprimento anual.` };
}

function montarPlacar(rtn, realidadeBcb, focus) {
  const ultPonto = rtn.despesa_real_anual[rtn.despesa_real_anual.length - 1];
  const anoAtual = ultPonto?.ano || new Date().getFullYear();
  const proxAno = anoAtual + 1;
  const mais2Ano = anoAtual + 2;

  const primCur = focus.primario?.[String(anoAtual)]?.mediana ?? null;
  const primProx = focus.primario?.[String(proxAno)]?.mediana ?? null;
  const ipcaFocus = focus.ipca?.[String(anoAtual)]?.mediana ?? null;
  const ipcaObs = realidadeBcb?.ipca_12m?.valor ?? null;
  const divObs = realidadeBcb?.divida_bruta_pib?.valor ?? null;
  const divObsPer = realidadeBcb?.divida_bruta_pib?.periodo || 'Obs.';
  const dlspObs = realidadeBcb?.divida_liquida_pib?.valor ?? null;
  const div28 = focus.divida_bruta?.[String(mais2Ano)]?.mediana ?? null;
  const nomPib = realidadeBcb?.resultado_nominal_12m_pib?.valor ?? null;
  const jurosPib = realidadeBcb?.juros_nominais_12m_pib?.valor ?? null;
  const nomPer = realidadeBcb?.resultado_nominal_12m_pib?.periodo || divObsPer;

  const metaPrimCur = METAS_VIGENTES.primario_pib[anoAtual] || { meta: 0.25, piso: 0.0 };
  const metaPrimProx = METAS_VIGENTES.primario_pib[proxAno] || { meta: 0.5, piso: 0.25 };
  const tetoLc = METAS_VIGENTES.despesa_teto_arcabouco;

  const fmtS = (v, suf = '%') => (v == null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2).replace('.', ',')}${suf}`);
  const fmtN = (v, suf = '%') => (v == null ? '—' : `${v.toFixed(2).replace('.', ',')}${suf}`);

  const placar = [];

  /* 1. Despesa Sujeita ao Limite (LC 200/2023) — status juridicamente preciso (nunca declara descumprimento anual em dados parciais!) */
  if (ultPonto && ultPonto.sujeita_cresc_real != null) {
    const clsLc = classificarLc200(ultPonto, tetoLc);
    placar.push({
      categoria: ultPonto.parcial ? 'REALIZADO · PARCIAL (10/12M)' : 'REALIZADO · ANUAL',
      indicador: `Despesa Sujeita LC 200 (${ultPonto.parcial ? `${rtn.parcial_atual?.periodo}` : anoAtual})`,
      promessa: `Teto +${tetoLc.toFixed(1).replace('.', ',')}%/ano (LC 200)`,
      realizado: `${fmtS(ultPonto.sujeita_cresc_real)} (caixa RTN)`,
      desvio: `${fmtS(clsLc.gap, ' p.p.')} parcial`,
      status: clsLc.status,
      fonte: `Tesouro Nacional (RTN ${rtn.rtn_label} · ex-exceções Art. 3º §2º)`,
    });
  }

  /* 2. Despesa Primária Total — separada do teto legal */
  if (ultPonto) {
    const mm4Txt = rtn.mm4_completos_total != null ? `MM4 ${rtn.mm4_janela_completa}: ${fmtS(rtn.mm4_completos_total)}` : '—';
    placar.push({
      categoria: 'REALIZADO · BASE AMPLA',
      indicador: `Despesa Primária Total (${ultPonto.parcial ? `${rtn.parcial_atual?.periodo}` : anoAtual})`,
      promessa: 'Sem teto direto (inclui exceções)',
      realizado: `${fmtS(ultPonto.cresc_real)} (${mm4Txt})`,
      desvio: 'Não comparável ao teto',
      status: ultPonto.cresc_real > 3.5 ? 'DETERIORAÇÃO FISCAL' : ultPonto.cresc_real > 2.5 ? 'ALERTA DE EXECUÇÃO' : 'DENTRO DO LIMITE',
      fonte: `Tesouro Nacional (RTN ${rtn.rtn_label} · IPCA)`,
    });
  }

  /* 3. Resultado Nominal & Juros da Dívida (12m, % PIB · BCB oficial) */
  if (nomPib != null && jurosPib != null) {
    const v12 = realidadeBcb?.juros_nominais_12m_pib?.var_12m;
    placar.push({
      categoria: 'REALIZADO · BCB (12M)',
      indicador: `Nominal & Juros da Dívida (${nomPer})`,
      promessa: 'Sustentabilidade (r − g)',
      realizado: `Nom: ${fmtS(nomPib)} · Juros: ${fmtN(jurosPib)} PIB`,
      desvio: v12 != null ? `Juros ${fmtS(v12, ' p.p.')} 12m` : 'NFSP 12m',
      status: Math.abs(nomPib) > 7.5 ? 'DETERIORAÇÃO FISCAL' : Math.abs(nomPib) > 5 ? 'PROJEÇÃO DE RISCO' : 'DENTRO DO LIMITE',
      fonte: `BCB SGS 5727 / 5793 (${realidadeBcb?.resultado_nominal_12m_pib?.data || ''})`,
    });
  }

  /* 4. Resultado Primário 2026 & 2027 — EXPECTATIVA (Focus) vs. META (LDO) */
  if (primCur != null) {
    const gap = +(primCur - metaPrimCur.meta).toFixed(2);
    placar.push({
      categoria: 'EXPECTATIVA · FOCUS',
      indicador: `Primário ${anoAtual} & ${proxAno} (% PIB · Focus)`,
      promessa: `${fmtS(metaPrimCur.meta)} (26) · ${fmtS(metaPrimProx.meta)} (27)`,
      realizado: `${fmtS(primCur)} (26) · ${primProx != null ? fmtS(primProx) : '—'} (27)`,
      desvio: `${fmtS(gap, ' p.p.')} (26)`,
      status: primCur < metaPrimCur.piso ? 'PROJEÇÃO DE RISCO' : primCur < metaPrimCur.meta ? 'ALERTA DE EXECUÇÃO' : 'DENTRO DO LIMITE',
      fonte: `BCB Boletim Focus (${focus.data_focus})`,
    });
  }

  /* 5. IPCA Observado vs. Focus vs. Meta CMN */
  if (ipcaObs != null || ipcaFocus != null) {
    const refVal = ipcaObs ?? ipcaFocus;
    const gapTeto = +(refVal - METAS_VIGENTES.ipca_teto).toFixed(2);
    placar.push({
      categoria: 'REALIZADO + EXPECTATIVA',
      indicador: `IPCA 12m (${realidadeBcb?.ipca_12m?.periodo || 'Obs.'}) & Focus ${anoAtual}`,
      promessa: '3,00% (teto 4,50% · CMN)',
      realizado: `${ipcaObs != null ? `${fmtN(ipcaObs)} real` : '—'} · ${ipcaFocus != null ? `${fmtN(ipcaFocus)} Focus` : '—'}`,
      desvio: gapTeto > 0 ? `${fmtS(gapTeto, ' p.p.')} teto` : `${fmtS(refVal - METAS_VIGENTES.ipca_meta, ' p.p.')} meta`,
      status: refVal > METAS_VIGENTES.ipca_teto ? 'ACIMA DA META' : (ipcaFocus ?? 0) > METAS_VIGENTES.ipca_teto ? 'PROJEÇÃO DE RISCO' : 'DENTRO DO LIMITE',
      fonte: `IBGE/BCB (${realidadeBcb?.ipca_12m?.data || ''}) + Focus (${focus.data_focus})`,
    });
  }

  /* 6. Dívida Pública: DBGG + DLSP observadas (BCB) → Projeção DBGG 2028 (Focus) */
  if (divObs != null && div28 != null) {
    const delta = +(div28 - divObs).toFixed(2);
    const dlspTxt = dlspObs != null ? ` · DLSP ${dlspObs.toFixed(1).replace('.', ',')}%` : '';
    placar.push({
      categoria: 'REALIZADO → EXPECTATIVA',
      indicador: `Dívida Bruta & Líquida (${divObsPer} → ${mais2Ano})`,
      promessa: 'Estabilização DBGG/PIB',
      realizado: `${divObs.toFixed(2).replace('.', ',')}% → ${div28.toFixed(1).replace('.', ',')}%${dlspTxt}`,
      desvio: `${fmtS(delta, ' p.p.')} proj.`,
      status: delta > 4 ? 'DETERIORAÇÃO FISCAL' : delta > 1 ? 'PROJEÇÃO DE RISCO' : 'DENTRO DO LIMITE',
      fonte: `BCB SGS 13762/4513 (${realidadeBcb?.divida_bruta_pib?.data || ''}) + Focus (${focus.data_focus})`,
    });
  }

  return placar;
}

function calcularTermometroFiscal(rtn, bcb, focus) {
  const clamp = (v) => Math.max(0, Math.min(100, Math.round(v)));
  const ult = rtn.despesa_real_anual[rtn.despesa_real_anual.length - 1] || {};
  const anoAtual = String(ult.ano || new Date().getFullYear());
  const proxAno = String((ult.ano || new Date().getFullYear()) + 1);
  const mais2Ano = String((ult.ano || new Date().getFullYear()) + 2);

  const primCur = focus?.primario?.[anoAtual]?.mediana ?? 0;
  const primProx = focus?.primario?.[proxAno]?.mediana ?? 0;
  const metaPrimCur = METAS_VIGENTES.primario_pib[Number(anoAtual)]?.meta ?? 0.25;
  const pisoPrimCur = METAS_VIGENTES.primario_pib[Number(anoAtual)]?.piso ?? 0.0;
  const pisoPrimProx = METAS_VIGENTES.primario_pib[Number(proxAno)]?.piso ?? 0.25;
  const dbggObs = bcb?.divida_bruta_pib?.valor ?? 80;
  const dbgg28 = focus?.divida_bruta?.[mais2Ano]?.mediana ?? dbggObs;
  const delta28 = +(dbgg28 - dbggObs).toFixed(2);
  const suj = ult.sujeita_cresc_real ?? ult.cresc_real ?? 2.5;
  const mm4 = rtn.mm4_completos_total ?? 2.5;
  const juroReal = bcb?.juro_real_expost?.valor ?? 6.0;
  const jurosPib = bcb?.juros_nominais_12m_pib?.valor ?? null;
  const ipcaObs = bcb?.ipca_12m?.valor ?? 4.5;

  /* 5 componentes objetivos (peso 20% cada · 0 = Saudável, 100 = Crítico · sem opinião subjetiva) */
  const sPrim = clamp(35 + (metaPrimCur - primCur) * 55);
  const sDiv = clamp((dbggObs - 60) * 1.6 + Math.max(0, delta28) * 5.2);
  const sDesp = clamp(25 + Math.max(0, suj - METAS_VIGENTES.despesa_teto_arcabouco) * 28 + Math.max(0, mm4 - METAS_VIGENTES.despesa_teto_arcabouco) * 12);
  const sJuro = clamp((juroReal - 3.0) * 12.5);
  let regrasFora = 0;
  if (suj > METAS_VIGENTES.despesa_teto_arcabouco) regrasFora += 1;
  if (primCur < pisoPrimCur) regrasFora += 1;
  if (primProx < pisoPrimProx) regrasFora += 1;
  if (ipcaObs > METAS_VIGENTES.ipca_teto) regrasFora += 1;
  const sMetas = clamp(12 + regrasFora * 20);

  const componentes = [
    { id: 'primario', nome: 'Resultado primário', peso: 20, score: sPrim, dado: `Focus ${anoAtual}: ${primCur.toFixed(2).replace('.', ',')}% PIB`, fonte: `Focus ${focus.data_focus}` },
    { id: 'divida', nome: 'Trajetória da dívida', peso: 20, score: sDiv, dado: `${dbggObs.toFixed(1).replace('.', ',')}% → ${dbgg28.toFixed(1).replace('.', ',')}% (${mais2Ano})`, fonte: 'BCB SGS 13762 + Focus' },
    { id: 'despesas', nome: 'Crescimento das despesas', peso: 20, score: sDesp, dado: `Sujeita LC 200: +${suj.toFixed(2).replace('.', ',')}% · MM4: +${mm4.toFixed(2).replace('.', ',')}%`, fonte: `RTN ${rtn.rtn_label}` },
    { id: 'juros', nome: 'Juros reais e custo da dívida', peso: 20, score: sJuro, dado: `Juro real ${juroReal.toFixed(2).replace('.', ',')}%${jurosPib != null ? ` · Juros nom. ${jurosPib.toFixed(2).replace('.', ',')}% PIB` : ''}`, fonte: 'BCB SGS + Fisher' },
    { id: 'metas', nome: 'Cumprimento das metas fiscais', peso: 20, score: sMetas, dado: `${4 - regrasFora}/4 parâmetros dentro da banda`, fonte: 'LC 200/2023 + CMN' },
  ];

  const score = Math.round(componentes.reduce((s, c) => s + c.score * (c.peso / 100), 0));
  const faixa = score <= 25 ? 'Saudável' : score <= 50 ? 'Atenção' : score <= 75 ? 'Em deterioração' : 'Crítico';
  const cor = score <= 25 ? '#16A34A' : score <= 50 ? '#D97706' : score <= 75 ? '#EA580C' : '#DC2626';

  return {
    score,
    faixa,
    cor,
    escala: '0 (Saudável) a 100 (Crítico)',
    metodologia: 'Média ponderada determinística de 5 pilares oficiais (20% cada): Resultado Primário, Trajetória da Dívida, Crescimento das Despesas, Juros Reais/Custo da Dívida e Cumprimento das Metas. Zero opinião subjetiva.',
    componentes,
  };
}

function montarImpactoMercado(rtn, bcb) {
  const jNom = bcb?.juros_nominais_12m_pib?.valor ?? null;
  const jTxt = jNom != null ? `${jNom.toFixed(2).replace('.', ',')}% do PIB` : '~9% do PIB';
  return {
    dolar_ptax: bcb?.dolar_ptax?.valor ?? null,
    dolar_data: bcb?.dolar_ptax?.data ?? null,
    selic_meta: bcb?.selic_meta?.valor ?? null,
    juro_real_expost: bcb?.juro_real_expost?.valor ?? null,
    juros_nominais_12m_pib: jNom,
    juros_nominais_12m_bi: rtn?.juros_nominais_12m_bi ?? null,
    resultado_nominal_12m_pib: bcb?.resultado_nominal_12m_pib?.valor ?? null,
    resultado_nominal_12m_bi: rtn?.resultado_nominal_12m_bi ?? null,
    dbgg_obs_pib: bcb?.divida_bruta_pib?.valor ?? null,
    dbgg_var_12m: bcb?.divida_bruta_pib?.var_12m ?? null,
    dlsp_obs_pib: bcb?.divida_liquida_pib?.valor ?? null,
    dlsp_var_12m: bcb?.divida_liquida_pib?.var_12m ?? null,
    leitura: `Juros nominais de ${jTxt} combinados a déficit primário exigem superávit primário estrutural ou queda do juro real (r < g) para estabilizar a DBGG/PIB.`,
  };
}

function montarCenariosFuturos(bcb, focus) {
  const anoAtual = new Date().getFullYear();
  const a1 = String(anoAtual + 1);
  const a2 = String(anoAtual + 2);
  const dbggBase = focus?.divida_bruta?.[a2]?.mediana ?? 91.5;
  const primBase = focus?.primario?.[a1]?.mediana ?? -0.4;
  const ipcaBase = focus?.ipca?.[a1]?.mediana ?? 5.3;
  const pibBase = focus?.pib?.[a1]?.mediana ?? 1.8;
  const juroObs = bcb?.juro_real_expost?.valor ?? 8.7;
  return [
    {
      nome: 'Otimista',
      tipo: 'SIMULAÇÃO',
      gatilho: 'Aprovação PEC 2027 + consolidação fiscal',
      premissas: `PIB +${(pibBase + 0.4).toFixed(1).replace('.', ',')}% · Juro real 6,5%`,
      divida_2028: `${(dbggBase - 5.0).toFixed(1).replace('.', ',')}% PIB`,
      primario_2027: `+${Math.abs(primBase + 0.7).toFixed(2).replace('.', ',')}%`,
      ipca_2027: `${(ipcaBase - 1.1).toFixed(2).replace('.', ',')}%`,
      mercado: 'Fechamento da curva DI longa, alívio no dólar e re-rating na B3',
    },
    {
      nome: 'Base (Focus)',
      tipo: 'PROJEÇÃO FOCUS',
      gatilho: `Consenso Boletim Focus BCB (${focus.data_focus})`,
      premissas: `PIB +${pibBase.toFixed(1).replace('.', ',')}% · Juro real ~${juroObs.toFixed(1).replace('.', ',')}%`,
      divida_2028: `${dbggBase.toFixed(1).replace('.', ',')}% PIB`,
      primario_2027: `${primBase.toFixed(2).replace('.', ',')}%`,
      ipca_2027: `${ipcaBase.toFixed(2).replace('.', ',')}%`,
      mercado: 'Juro real restritivo, prêmio fiscal persistente e dólar volátil',
    },
    {
      nome: 'Estressado',
      tipo: 'SIMULAÇÃO',
      gatilho: 'Sem ajuste / desancoragem das expectativas',
      premissas: `PIB +${Math.max(0.5, pibBase - 0.8).toFixed(1).replace('.', ',')}% · Juro real 10,0%`,
      divida_2028: `>${(dbggBase + 4.5).toFixed(1).replace('.', ',')}% PIB`,
      primario_2027: `${(primBase - 0.6).toFixed(2).replace('.', ',')}%`,
      ipca_2027: `${(ipcaBase + 1.2).toFixed(2).replace('.', ',')}%`,
      mercado: 'Abertura forte dos DIs longos, câmbio pressionado e compressão na B3',
    },
  ];
}

async function main() {
  const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : null;
  const [rtn, realidadeBcb, focus] = await Promise.all([coletarRTN(), coletarRealidadeBCB(), coletarFocusFiscal()]);
  const ultPonto = rtn.despesa_real_anual[rtn.despesa_real_anual.length - 1];
  const lc200_analise = {
    norma: 'LC 200/2023',
    limite_real_anual_pct: METAS_VIGENTES.despesa_teto_arcabouco,
    despesas_excluidas_art3: ['Créditos Extraordinários', 'FUNDEB', 'FCDF', 'Lei Kandir', 'Financiamento Eleitoral'],
    ...classificarLc200(ultPonto, METAS_VIGENTES.despesa_teto_arcabouco),
  };
  const placar = montarPlacar(rtn, realidadeBcb, focus);
  const termometro_fiscal = calcularTermometroFiscal(rtn, realidadeBcb, focus);
  const impacto_mercado = montarImpactoMercado(rtn, realidadeBcb);
  const cenarios_futuros = montarCenariosFuturos(realidadeBcb, focus);

  const payload = {
    versao: 'v1385',
    gerado_em: new Date().toISOString(),
    fonte: 'Tesouro Nacional (RTN · IPCA), Banco Central (SGS Estatísticas Fiscais + Boletim Focus · Olinda), IBGE e Ministério da Fazenda (07/12/2026)',
    termometro_fiscal,
    lc200_analise,
    impacto_mercado,
    cenarios_futuros,
    metas: METAS_VIGENTES,
    proposta_2027: PROPOSTA_2027,
    realidade_bcb: realidadeBcb,
    rtn,
    focus,
    placar,
    rtn_mudou: Boolean(prev?.rtn?.rtn_ref && prev.rtn.rtn_ref !== rtn.rtn_ref),
  };

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  console.log(
    `[arcabouco-fiscal] OK · Termômetro: ${termometro_fiscal.score}/100 (${termometro_fiscal.faixa}) · LC200: ${lc200_analise.status} · Nom 12m: ${realidadeBcb.resultado_nominal_12m_pib?.valor}% PIB · Juros 12m: ${realidadeBcb.juros_nominais_12m_pib?.valor}% PIB · DBGG: ${realidadeBcb.divida_bruta_pib?.valor}% · DLSP: ${realidadeBcb.divida_liquida_pib?.valor}%`
  );
}

main().catch((err) => {
  console.error('[arcabouco-fiscal] ERRO:', err?.message || err);
  process.exit(1);
});
