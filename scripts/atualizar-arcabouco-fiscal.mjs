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
  /* Meta LDO equivalente para Setor Público Consolidado (comparável à base do Boletim Focus · inclui entes subnacionais e estatais) */
  primario_consolidado_pib: {
    2026: { meta: 0.0, piso: -0.25, teto: 0.25 },
    2027: { meta: 0.25, piso: 0.0, teto: 0.5 },
    2028: { meta: 0.75, piso: 0.5, teto: 1.0 },
  },
  ipca_meta: 3.0,
  ipca_teto: 4.5,
};

/* Segunda etapa do Plano do Equilíbrio das Contas — Ministério da Fazenda, publicação oficial de 07/12/2026 */
const PROPOSTA_2027 = {
  titulo: 'Nova Regra Fiscal — Proposta 2027',
  subtitulo: 'Plano do Equilíbrio das Contas (LC 239/2026 + PEC + PL/Decreto) · 2ª etapa anunciada (não substitui a LC 200/2023 vigente)',
  fonte: 'Ministério da Fazenda (Plano_PEC_v3 · 07/12/2026)',
  data_anuncio: '2026-12-07',
  status_legislativo: 'ANUNCIADA', // Escala oficial: ANUNCIADA | PROTOCOLADA | EM TRAMITAÇÃO | APROVADA | REGULAMENTADA | EM VIGOR
  situacao_pec: 'LC 239/2026 (1ª etapa) sancionada; PEC + PL/Decreto (2ª etapa) anunciados — aguardam tramitação no Congresso',
  estagios_legislativos: ['Anunciada', 'Protocolada', 'Em tramitação', 'Aprovada', 'Regulamentada', 'Em vigor'],
  substitui_lc200: false,
  abrangencia: 'Despesas primárias da União sujeitas aos limites fiscais (Poder Executivo e demais Poderes abrangidos na PEC)',
  despesas_abrangidas: 'Despesas primárias da União sujeitas aos limites do arcabouço (dos R$ 78,4 bi da PEC em 2027, R$ 15,0 bi são precatórios extralimite)',
  poderes_alcancados: 'Poder Executivo da União, Legislativo, Judiciário, MPU e DPU (conforme texto da PEC a ser protocolada)',
  condicao_acionamento: 'Gatilhos acionados se a DBGG/PIB crescer no ano anterior (regra < 1,8% real: R$ 17,3 bi em 2027 · R$ 75,5 bi em 2027–2030)',
  referencia_divida: 'Dívida Bruta do Governo Geral (DBGG · % PIB · Banco Central · referência dez/2025)',
  dependencia_legislativa: 'PEC (Câmara e Senado, 2 turnos, 3/5), PL (CIDE Big Techs, IRPF Renda Agrícola, CSLL Bancos) e Decreto (títulos incentivados)',
  gatilho_despesa_real: 1.8,
  etapa1_estimada_bi: 60.8,
  etapa2_pec_bi: 78.4,
  etapa2_pl_decreto_bi: 22.0,
  etapa2_estimada_bi: 100.4,
  impacto_potencial_bi: 161.2,
  impacto_estimado_bi: 161.2,
  acumulado_2027_2030_bi: 645.9,
  acumulado_lc239_bi: 255.0,
  acumulado_pec_bi: 297.8,
  acumulado_pl_decreto_bi: 93.1,
  economia_realizada_bi: 0,
  economia_pendente_bi: 161.2,
  regra_destinacao: 'Até a estabilização da DBGG/PIB, 50% da economia de despesa da PEC (R$ 78,4 bi em 2027) vai para o resultado primário e 50% para o Fundo de Investimento (despesas de capital; em 2027, parte vai para compromissos Lula 4), limitando o alívio fiscal imediato.',
  resumo_curto: 'Gatilhos acionados se a DBGG/PIB subir: corte de 30% em custeio, emendas e fundos, 20% em benefícios tributários e regra < 1,8% real (R$ 17,3 bi em 2027 · R$ 75,5 bi em 2027–2030). Impacto total: R$ 161,2 bi em 2027 (R$ 60,8 bi LC 239 + R$ 78,4 bi PEC Despesas + R$ 22,0 bi PL/Decreto) e R$ 645,9 bi em 2027–2030. Até estabilizar a DBGG/PIB, 50% da economia da PEC vai para o primário e 50% para o Fundo de Investimento.',
  nota_impacto: '2027: R$ 161,2 bi = R$ 60,8 bi (LC 239/2026) + R$ 78,4 bi (PEC Despesas) + R$ 22,0 bi (PL R$ 18,0 bi: CIDE Big Techs R$ 7,0 bi, IRPF Renda Agrícola R$ 6,0 bi, CSLL Bancos R$ 5,0 bi; Decreto R$ 4,0 bi títulos incentivados). Acumulado 2027–2030: R$ 645,9 bi (R$ 255,0 bi LC 239 + R$ 297,8 bi PEC + R$ 93,1 bi PL/Decreto).',
  efeito_divida_projetado: 'Estabilização condicionada à aprovação integral da PEC/PL e limitada pela repartição 50%/50% com o Fundo de Investimento',
  medidas: [
    {
      id: 'gatilho_18',
      nome: 'Gatilhos Despesa (30% + <1,8%)',
      detalhe: 'Se DBGG/PIB subir: -30% custeio (exc. Saúde/Educ.), emendas (R$ 17,2 bi) e fundos + teto < 1,8% real',
      status: 'ANUNCIADA (PEC · R$ 78,4 bi)',
    },
    {
      id: 'gatilho_receita',
      nome: 'Gatilhos Receita (PEC)',
      detalhe: 'Corte de 20% em benefícios tributários + vedação à compensação cruzada da Seguridade',
      status: 'ANUNCIADA (PEC)',
    },
    {
      id: 'pl_decreto',
      nome: 'PL + Decreto (R$ 22,0 bi)',
      detalhe: 'PL R$ 18 bi (Big Techs 7, Agro 6, CSLL Bancos 5) + Decreto R$ 4 bi (títulos incentivados)',
      status: 'ANUNCIADA (2ª ETAPA)',
    },
    {
      id: 'destinacao_50_50',
      nome: 'Destinação 50% / 50% (PEC)',
      detalhe: 'Até DBGG estabilizar: 50% primário e 50% Fundo de Investimento (2027: parte p/ Lula 4)',
      status: 'LC 239: R$ 60,8 bi (1ª)',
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
  const hojeIso = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  for (let tentativa = 0; tentativa < 2; tentativa += 1) {
    try {
      const r = await fetch(`https://api.bcb.gov.br/dados/serie/bcdata.sgs.${serie}/dados/ultimos/${n}?formato=json`, {
        headers: { Accept: 'application/json', 'User-Agent': 'DiarioTrader/1389' },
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
        .filter((x) => x.iso && x.iso <= hojeIso && Number.isFinite(x.valor))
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
    { key: 'selic', nome: 'Selic' },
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

  const metaPrimCur = METAS_VIGENTES.primario_consolidado_pib[anoAtual] || { meta: 0.0, piso: -0.25 };
  const metaPrimProx = METAS_VIGENTES.primario_consolidado_pib[proxAno] || { meta: 0.25, piso: 0.0 };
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

  /* 4. Resultado Primário Consolidado 2026 & 2027 — EXPECTATIVA (Focus Consolidado) vs. META (LDO Consolidado · mesma base!) */
  if (primCur != null) {
    const gap = +(primCur - metaPrimCur.meta).toFixed(2);
    placar.push({
      categoria: 'EXPECTATIVA · FOCUS (CONSOLIDADO)',
      indicador: `Primário Consolidado ${anoAtual}/${proxAno} (% PIB)`,
      promessa: `${fmtS(metaPrimCur.meta)} (26) · ${fmtS(metaPrimProx.meta)} (27) LDO`,
      realizado: `${fmtS(primCur)} (26) · ${primProx != null ? fmtS(primProx) : '—'} (27)`,
      desvio: `${fmtS(gap, ' p.p.')} (26)`,
      status: primCur < metaPrimCur.piso ? 'PROJEÇÃO DE RISCO' : primCur < metaPrimCur.meta ? 'ALERTA DE EXECUÇÃO' : 'DENTRO DO LIMITE',
      fonte: `BCB Boletim Focus Consolidado (${focus.data_focus}) vs. Meta LDO Consolidado`,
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

function faixaScore(s) {
  if (s == null) return 'Indisponível';
  return s <= 25 ? 'Saudável' : s <= 50 ? 'Atenção' : s <= 75 ? 'Em deterioração' : 'Crítico';
}

function corScore(s) {
  if (s == null) return '#64748B';
  return s <= 25 ? '#16A34A' : s <= 50 ? '#D97706' : s <= 75 ? '#EA580C' : '#DC2626';
}

function calcularTermometroFiscal(rtn, bcb, focus) {
  const clamp = (v) => Math.max(0, Math.min(100, Math.round(v)));
  const fmt = (v, d = 2) => (v == null ? '—' : Number(v).toFixed(d).replace('.', ','));
  const ult = rtn.despesa_real_anual[rtn.despesa_real_anual.length - 1] || {};
  const anoAtual = String(ult.ano || new Date().getFullYear());
  const proxAno = String((ult.ano || new Date().getFullYear()) + 1);
  const mais2Ano = String((ult.ano || new Date().getFullYear()) + 2);

  const primCur = focus?.primario?.[anoAtual]?.mediana ?? null;
  const primProx = focus?.primario?.[proxAno]?.mediana ?? null;
  /* Mesma base: Focus Setor Público Consolidado vs. Meta LDO Setor Público Consolidado */
  const metaPrimCur = METAS_VIGENTES.primario_consolidado_pib[Number(anoAtual)]?.meta ?? 0.0;
  const pisoPrimCur = METAS_VIGENTES.primario_consolidado_pib[Number(anoAtual)]?.piso ?? -0.25;
  const pisoPrimProx = METAS_VIGENTES.primario_consolidado_pib[Number(proxAno)]?.piso ?? 0.0;
  const dbggObs = bcb?.divida_bruta_pib?.valor ?? null;
  const dbgg28 = focus?.divida_bruta?.[mais2Ano]?.mediana ?? null;
  const delta28 = (dbggObs != null && dbgg28 != null) ? +(dbgg28 - dbggObs).toFixed(2) : null;
  const suj = ult.sujeita_cresc_real ?? null;
  const mm4 = rtn.mm4_completos_total ?? null;
  const juroReal = bcb?.juro_real_expost?.valor ?? null;
  const jurosPib = bcb?.juros_nominais_12m_pib?.valor ?? null;
  const ipcaObs = bcb?.ipca_12m?.valor ?? null;

  /* 5 pilares determinísticos (20% cada). Se algum dado oficial faltar, NÃO inventa nota! */
  const pilares = [];

  /* Pilar 1: Resultado Primário (Consolidado vs. Consolidado — mesma base!) */
  if (primCur != null) {
    const bruto = 35 + (metaPrimCur - primCur) * 55;
    const sc = clamp(bruto);
    pilares.push({
      id: 'primario', nome: 'Resultado primário', peso: 20, disponivel: true, score: sc, faixa_pilar: faixaScore(sc),
      dado: `Focus Consolidado ${anoAtual}: ${fmt(primCur)}% PIB`,
      indicadores: [`Primário Consolidado Focus ${anoAtual}: ${fmt(primCur)}% PIB`, `Meta LDO Consolidado ${anoAtual}: ${fmt(metaPrimCur)}% PIB (piso ${fmt(pisoPrimCur)}%)`],
      formula: 'clamp(0, 100, 35 + (meta_prim_consolidado − prim_focus_consolidado) × 55)',
      calculo: `35 + (${fmt(metaPrimCur)} − (${fmt(primCur)})) × 55 = ${fmt(bruto)} → ${sc}`,
      data_referencia: focus.data_focus || '—',
      fonte: `Focus Consolidado ${focus.data_focus}`,
    });
  } else {
    pilares.push({
      id: 'primario', nome: 'Resultado primário', peso: 20, disponivel: false, score: null, faixa_pilar: 'Indisponível',
      dado: 'Dado indisponível', indicadores: [], formula: 'clamp(0, 100, 35 + (meta_prim_consolidado − prim_focus_consolidado) × 55)',
      calculo: 'Pilar excluído por ausência de dado oficial no Focus.', limitacao: 'Projeção primária Focus ausente.',
      data_referencia: '—', fonte: 'BCB Boletim Focus',
    });
  }

  /* Pilar 2: Trajetória da Dívida */
  if (dbggObs != null && dbgg28 != null) {
    const bruto = (dbggObs - 60) * 1.6 + Math.max(0, delta28) * 5.2;
    const sc = clamp(bruto);
    pilares.push({
      id: 'divida', nome: 'Trajetória da dívida', peso: 20, disponivel: true, score: sc, faixa_pilar: faixaScore(sc),
      dado: `${fmt(dbggObs, 1)}% → ${fmt(dbgg28, 1)}% (${mais2Ano})`,
      indicadores: [`DBGG observada: ${fmt(dbggObs)}% PIB (${bcb.divida_bruta_pib?.periodo || ''})`, `DBGG Focus ${mais2Ano}: ${fmt(dbgg28, 1)}% PIB`, `Variação projetada: +${fmt(delta28)} p.p.`],
      formula: 'clamp(0, 100, (DBGG_obs − 60) × 1,6 + max(0, ΔDBGG_2028) × 5,2)',
      calculo: `(${fmt(dbggObs)} − 60) × 1,6 + ${fmt(Math.max(0, delta28))} × 5,2 = ${fmt(bruto)} → ${sc}`,
      data_referencia: `${bcb.divida_bruta_pib?.data || ''} / Focus ${focus.data_focus || ''}`,
      fonte: 'BCB SGS 13762 + Focus',
    });
  } else {
    pilares.push({
      id: 'divida', nome: 'Trajetória da dívida', peso: 20, disponivel: false, score: null, faixa_pilar: 'Indisponível',
      dado: 'Dado indisponível', indicadores: [], formula: 'clamp(0, 100, (DBGG_obs − 60) × 1,6 + max(0, ΔDBGG_2028) × 5,2)',
      calculo: 'Pilar excluído por ausência de dado oficial de DBGG.', limitacao: 'DBGG observada ou Focus ausente.',
      data_referencia: '—', fonte: 'BCB SGS 13762 + Focus',
    });
  }

  /* Pilar 3: Crescimento das Despesas */
  if (suj != null && mm4 != null) {
    const teto = METAS_VIGENTES.despesa_teto_arcabouco;
    const bruto = 25 + Math.max(0, suj - teto) * 28 + Math.max(0, mm4 - teto) * 12;
    const sc = clamp(bruto);
    pilares.push({
      id: 'despesas', nome: 'Crescimento das despesas', peso: 20, disponivel: true, score: sc, faixa_pilar: faixaScore(sc),
      dado: `Sujeita LC 200: +${fmt(suj)}% · MM4: +${fmt(mm4)}%`,
      indicadores: [`Despesa Sujeita LC 200 (${ult.meses || 10}m): +${fmt(suj)}%`, `MM4 completos (${rtn.mm4_janela_completa || '2022–2025'}): +${fmt(mm4)}%`, `Teto real LC 200: +${fmt(teto, 1)}%`],
      formula: 'clamp(0, 100, 25 + max(0, Suj − 2,5) × 28 + max(0, MM4 − 2,5) × 12)',
      calculo: `25 + ${fmt(Math.max(0, suj - teto))} × 28 + ${fmt(Math.max(0, mm4 - teto))} × 12 = ${fmt(bruto)} → ${sc}`,
      data_referencia: rtn.rtn_ref || rtn.rtn_label || '—',
      fonte: `RTN ${rtn.rtn_label}`,
    });
  } else {
    pilares.push({
      id: 'despesas', nome: 'Crescimento das despesas', peso: 20, disponivel: false, score: null, faixa_pilar: 'Indisponível',
      dado: 'Dado indisponível', indicadores: [], formula: 'clamp(0, 100, 25 + max(0, Suj − 2,5) × 28 + max(0, MM4 − 2,5) × 12)',
      calculo: 'Pilar excluído por ausência de dado RTN.', limitacao: 'Série RTN incompleta.',
      data_referencia: '—', fonte: 'Tesouro Nacional (RTN)',
    });
  }

  /* Pilar 4: Juros Reais e Custo da Dívida */
  if (juroReal != null) {
    const bruto = (juroReal - 3.0) * 12.5;
    const sc = clamp(bruto);
    pilares.push({
      id: 'juros', nome: 'Juros reais e custo da dívida', peso: 20, disponivel: true, score: sc, faixa_pilar: faixaScore(sc),
      dado: `Juro real ${fmt(juroReal)}%${jurosPib != null ? ` · Juros nom. ${fmt(jurosPib)}% PIB` : ''}`,
      indicadores: [
        `Selic Meta: ${fmt(bcb?.selic_meta?.valor)}% a.a.`,
        `IPCA 12m: ${fmt(ipcaObs)}%`,
        `Juro Real ex-post (Fisher): ${fmt(juroReal)}% a.a.`,
        ...(jurosPib != null ? [`Juros Nominais 12m (SGS 5727−5793): ${fmt(jurosPib)}% PIB`] : []),
      ],
      formula: 'clamp(0, 100, (juro_real_expost − 3,0) × 12,5)',
      nota_metodologica: 'Mede exclusivamente o juro real ex-post da política monetária (Fisher); juros nominais (% PIB) são referência informativa.',
      calculo: `(${fmt(juroReal)} − 3,00) × 12,5 = ${fmt(bruto)} → ${sc}`,
      data_referencia: `${bcb?.selic_meta?.data || ''} / IPCA ${bcb?.ipca_12m?.data || ''}`,
      fonte: 'BCB SGS + Fisher',
    });
  } else {
    pilares.push({
      id: 'juros', nome: 'Juros reais e custo da dívida', peso: 20, disponivel: false, score: null, faixa_pilar: 'Indisponível',
      dado: 'Dado indisponível', indicadores: [], formula: 'clamp(0, 100, (juro_real_expost − 3,0) × 12,5)',
      calculo: 'Pilar excluído por ausência de Selic ou IPCA oficial.', limitacao: 'Selic ou IPCA ausente.',
      data_referencia: '—', fonte: 'BCB SGS',
    });
  }

  /* Pilar 5: Cumprimento das Metas Fiscais — execução parcial (10/12m) tem peso 0,5 (alerta, NÃO descumprimento anual!) */
  const despPeso = suj == null ? 0 : (suj <= METAS_VIGENTES.despesa_teto_arcabouco ? 0 : (ult.parcial ? 0.5 : 1.0));
  const checks = [
    suj != null ? { nome: `Despesa Sujeita LC 200 ≤ +2,5%${ult.parcial ? ` (${ult.meses || 10}/12m parcial · peso 0,5)` : ''}`, peso: despPeso, simbolo: despPeso === 0 ? '✓' : (ult.parcial ? '⚠' : '✗') } : null,
    primCur != null ? { nome: `Primário Consolidado ${anoAtual} ≥ piso (${fmt(pisoPrimCur)}%)`, peso: primCur < pisoPrimCur ? 1 : 0, simbolo: primCur < pisoPrimCur ? '✗' : '✓' } : null,
    primProx != null ? { nome: `Primário Consolidado ${proxAno} ≥ piso (${fmt(pisoPrimProx)}%)`, peso: primProx < pisoPrimProx ? 1 : 0, simbolo: primProx < pisoPrimProx ? '✗' : '✓' } : null,
    ipcaObs != null ? { nome: 'IPCA 12m ≤ teto CMN (4,50%)', peso: ipcaObs > METAS_VIGENTES.ipca_teto ? 1 : 0, simbolo: ipcaObs > METAS_VIGENTES.ipca_teto ? '✗' : '✓' } : null,
  ].filter(Boolean);

  if (checks.length >= 3) {
    const somaFora = checks.reduce((s, c) => s + c.peso, 0);
    const fracFora = somaFora / checks.length;
    const bruto = 12 + fracFora * 80;
    const sc = clamp(bruto);
    pilares.push({
      id: 'metas', nome: 'Cumprimento das metas fiscais', peso: 20, disponivel: true, score: sc, faixa_pilar: faixaScore(sc),
      dado: `${fmt(somaFora, 1)}/${checks.length} fora/alerta (parcial = 0,5)`,
      indicadores: checks.map((c) => `${c.simbolo} ${c.nome}`),
      formula: 'clamp(0, 100, 12 + (peso_desvios / total_avaliadas) × 80)  [parcial = 0,5]',
      calculo: `12 + (${fmt(somaFora, 1)}/${checks.length}) × 80 = ${fmt(bruto)} → ${sc}`,
      data_referencia: `${rtn.rtn_ref || ''} / Focus ${focus.data_focus || ''}`,
      fonte: 'LC 200/2023 + LDO + CMN',
    });
  } else {
    pilares.push({
      id: 'metas', nome: 'Cumprimento das metas fiscais', peso: 20, disponivel: false, score: null, faixa_pilar: 'Indisponível',
      dado: 'Dados insuficientes', indicadores: [], formula: 'clamp(0, 100, 12 + (peso_desvios / total_avaliadas) × 80)',
      calculo: 'Menos de 3 parâmetros oficiais disponíveis para avaliação.', limitacao: 'Parâmetros insuficientes.',
      data_referencia: '—', fonte: 'LC 200/2023 + LDO + CMN',
    });
  }

  const validos = pilares.filter((p) => p.disponivel && Number.isFinite(p.score));
  const pesoTotal = validos.reduce((s, p) => s + p.peso, 0);
  const score = (validos.length >= 3 && pesoTotal > 0)
    ? Math.round(validos.reduce((s, p) => s + p.score * (p.peso / pesoTotal), 0))
    : null;

  return {
    score,
    faixa: faixaScore(score),
    cor: corScore(score),
    pilares_validos: validos.length,
    total_pilares: pilares.length,
    escala: '0 (Saudável) a 100 (Crítico)',
    faixas_classificacao: [
      { faixa: 'Saudável', min: 0, max: 25, cor: '#16A34A' },
      { faixa: 'Atenção', min: 26, max: 50, cor: '#D97706' },
      { faixa: 'Em deterioração', min: 51, max: 75, cor: '#EA580C' },
      { faixa: 'Crítico', min: 76, max: 100, cor: '#DC2626' },
    ],
    regra_dados_ausentes: 'Se algum indicador oficial estiver ausente ou indisponível, nenhuma nota é inventada: o pilar é sinalizado como indisponível e a média ponderada é recalculada apenas com os pilares válidos (mínimo de 3/5 pilares).',
    metodologia: 'Motor matemático determinístico (zero IA) com média ponderada de 5 pilares oficiais (20% cada): Resultado Primário, Trajetória da Dívida, Crescimento das Despesas, Juros Reais/Custo da Dívida e Cumprimento das Metas.',
    componentes: pilares,
  };
}

async function yahooSerieDiaria(symbol) {
  try {
    const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1y&interval=1d`, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(12000),
    });
    if (!r.ok) return [];
    const j = await r.json();
    const res = j?.chart?.result?.[0];
    const ts = res?.timestamp || [];
    const cl = res?.indicators?.quote?.[0]?.close || [];
    const out = [];
    for (let i = 0; i < ts.length; i++) {
      const v = Number(cl[i]);
      if (!Number.isFinite(v) || v <= 0) continue;
      const iso = new Date(ts[i] * 1000).toISOString().slice(0, 10);
      out.push({ iso, v });
    }
    return out;
  } catch {
    return [];
  }
}

function pearson(xs, ys) {
  const n = Math.min(xs.length, ys.length);
  if (n < 15) return null;
  let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < n; i++) {
    sx += xs[i]; sy += ys[i];
    sxx += xs[i] * xs[i]; syy += ys[i] * ys[i]; sxy += xs[i] * ys[i];
  }
  const num = n * sxy - sx * sy;
  const den = Math.sqrt((n * sxx - sx * sx) * (n * syy - sy * sy));
  if (!Number.isFinite(den) || den <= 0) return null;
  return +(num / den).toFixed(2);
}

function correlacoesMoveis(serieA, serieB, janelas = [30, 60, 90]) {
  const mapA = new Map(serieA.map((x) => [x.iso, x.v]));
  const mapB = new Map(serieB.map((x) => [x.iso, x.v]));
  const datas = [...mapA.keys()].filter((k) => mapB.has(k)).sort();
  const retsA = [], retsB = [];
  for (let i = 1; i < datas.length; i++) {
    const a0 = mapA.get(datas[i - 1]), a1 = mapA.get(datas[i]);
    const b0 = mapB.get(datas[i - 1]), b1 = mapB.get(datas[i]);
    if (a0 > 0 && b0 > 0) {
      retsA.push((a1 / a0) - 1);
      retsB.push((b1 / b0) - 1);
    }
  }
  const out = {};
  for (const w of janelas) {
    out[`d${w}`] = retsA.length >= w ? pearson(retsA.slice(-w), retsB.slice(-w)) : null;
  }
  return { ...out, observacoes: retsA.length, data_fim: datas[datas.length - 1] || null };
}

function retornoMensalSerie(serie) {
  const porMes = new Map();
  for (const p of serie) porMes.set(p.iso.slice(0, 7), p.v);
  const meses = [...porMes.keys()].sort();
  const ret = new Map();
  for (let i = 1; i < meses.length; i++) {
    const v0 = porMes.get(meses[i - 1]), v1 = porMes.get(meses[i]);
    if (v0 > 0) ret.set(meses[i], +(((v1 / v0) - 1) * 100).toFixed(2));
  }
  return ret;
}

async function coletarCorrelacoesMercado(bcb) {
  const [usd, ibov, ewz] = await Promise.all([
    yahooSerieDiaria('USDBRL=X'),
    yahooSerieDiaria('^BVSP'),
    yahooSerieDiaria('EWZ'),
  ]);
  /* Alinha as 3 séries exatamente na mesma interseção de pregões e mesma data final */
  const setUsd = new Set(usd.map((x) => x.iso));
  const setIbov = new Set(ibov.map((x) => x.iso));
  const setEwz = new Set(ewz.map((x) => x.iso));
  const comuns = new Set([...setUsd].filter((d) => setIbov.has(d) && setEwz.has(d)));
  const usdAl = usd.filter((x) => comuns.has(x.iso));
  const ibovAl = ibov.filter((x) => comuns.has(x.iso));
  const ewzAl = ewz.filter((x) => comuns.has(x.iso));

  const corrUsdIbov = correlacoesMoveis(usdAl, ibovAl, [30, 60, 90]);
  const corrUsdEwz = correlacoesMoveis(usdAl, ewzAl, [30, 60, 90]);

  /* Comparação de retorno mensal em meses de deterioração vs. estabilidade/melhora da DBGG/PIB */
  const histDbgg = Array.isArray(bcb?.divida_bruta_pib?.historico) ? bcb.divida_bruta_pib.historico : [];
  const retUsdM = retornoMensalSerie(usd);
  const retIbovM = retornoMensalSerie(ibov);
  const detUsd = [], detIbov = [], melUsd = [], melIbov = [];
  for (let i = 1; i < histDbgg.length; i++) {
    const mes = String(histDbgg[i][0] || '').slice(0, 7);
    const delta = +(histDbgg[i][1] - histDbgg[i - 1][1]).toFixed(2);
    const ru = retUsdM.get(mes), ri = retIbovM.get(mes);
    if (ru == null && ri == null) continue;
    if (delta >= 0.3) {
      if (ru != null) detUsd.push(ru);
      if (ri != null) detIbov.push(ri);
    } else {
      if (ru != null) melUsd.push(ru);
      if (ri != null) melIbov.push(ri);
    }
  }
  const media = (arr) => (arr.length ? +(arr.reduce((s, x) => s + x, 0) / arr.length).toFixed(2) : null);

  return {
    nota_metodologica: 'Correlação estatística ≠ causalidade: correlações móveis de retornos diários alinhados na mesma janela comum de pregões (USDBRL ∩ IBOV ∩ EWZ), capturando sensibilidade conjunta sem implicar relação causal automática.',
    pares_observados: [
      { par: 'Dólar (USDBRL) × Ibovespa (^BVSP)', ...corrUsdIbov, fonte: 'Yahoo Finance (retornos diários alinhados)' },
      { par: 'Dólar (USDBRL) × ETF Brasil (EWZ)', ...corrUsdEwz, fonte: 'Yahoo Finance (retornos diários alinhados)' },
    ],
    regimes_fiscais_12m: {
      criterio: 'Meses com alta da DBGG/PIB ≥ +0,30 p.p. (deterioração) vs. demais meses (estabilidade/melhora), últimos 12m BCB SGS 13762.',
      aviso_amostra: `Amostra pequena (n = ${Math.max(detUsd.length, detIbov.length)} vs. ${Math.max(melUsd.length, melIbov.length)} meses): leitura apenas exploratória, sem significância estatística para inferência causal.`,
      meses_deterioracao: Math.max(detUsd.length, detIbov.length),
      meses_estabilidade_melhora: Math.max(melUsd.length, melIbov.length),
      dolar_media_deterioracao_pct: media(detUsd),
      dolar_media_melhora_pct: media(melUsd),
      ibov_media_deterioracao_pct: media(detIbov),
      ibov_media_melhora_pct: media(melIbov),
    },
    canais_transmissao: [
      { ativo: 'Curva de Juros DI', canal: 'Prêmio de risco fiscal eleva vértices médios e longos (DI Jan/29+), encarecendo o custo de capital.' },
      { ativo: 'Dólar (USDBRL)', canal: 'Percepção de dominância fiscal pressiona saída de fluxo e prêmio cambial.' },
      { ativo: 'Ibovespa & B3', canal: 'Alta da taxa de desconto real (NTN-B longa) comprime múltiplos P/L de ações domésticas.' },
      { ativo: 'NTN-B & Inflação Implícita', canal: 'Desancoragem fiscal amplia o breakeven de inflação e exige juro real mais alto nos títulos IPCA+.' },
    ],
    series_indisponiveis: [
      { ativo: 'Curva DI Futuro (série diária longa)', motivo: 'Sem série diária pública gratuita consolidada — não estimada.' },
      { ativo: 'NTN-B / Inflação Implícita (breakeven diário)', motivo: 'Sem série diária pública gratuita consolidada — não estimada.' },
    ],
  };
}

function montarImpactoMercado(rtn, bcb, correlacoes) {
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
    decomposicao_fiscal_12m: {
      periodo: bcb?.resultado_nominal_12m_pib?.periodo || bcb?.divida_bruta_pib?.periodo || '—',
      primario_sp_pib: bcb?.primario_sp_12m_pib?.valor ?? null,
      primario_sp_ant_12m: bcb?.primario_sp_12m_pib?.anterior_12m ?? null,
      primario_sp_var_12m: (bcb?.primario_sp_12m_pib?.valor != null && bcb?.primario_sp_12m_pib?.anterior_12m != null)
        ? +(bcb.primario_sp_12m_pib.valor - bcb.primario_sp_12m_pib.anterior_12m).toFixed(2)
        : null,
      juros_nominais_pib: jNom,
      juros_nominais_ant_12m: bcb?.juros_nominais_12m_pib?.anterior_12m ?? null,
      juros_nominais_var_12m: bcb?.juros_nominais_12m_pib?.var_12m ?? null,
      resultado_nominal_pib: bcb?.resultado_nominal_12m_pib?.valor ?? null,
      resultado_nominal_ant_12m: bcb?.resultado_nominal_12m_pib?.anterior_12m ?? null,
      resultado_nominal_var_12m: bcb?.resultado_nominal_12m_pib?.var_12m ?? null,
    },
    distincao_taxas: [
      { conceito: 'Juros Nominais Apropriados (% PIB)', definicao: 'Despesa financeira total acumulada em 12m pelo setor público (BCB SGS 5727 − 5793).' },
      { conceito: 'Juro Real Ex-Post (% a.a.)', definicao: 'Taxa Selic descontada do IPCA 12m pela equação de Fisher: (1+Selic)/(1+IPCA) − 1.' },
      { conceito: 'Taxa Selic Meta (% a.a.)', definicao: 'Taxa básica definida pelo Copom (BCB SGS 432) — não é igual ao custo total da dívida.' },
      { conceito: 'Custo Médio / Implícito sobre DBGG', definicao: 'Razão Juros Nominais / DBGG (~10,8% a.a.) é inferior à Selic porque parte da dívida bruta tem contrapartida em reservas e caixa.' },
    ],
    explicacao_juros_divida: 'Quando a taxa de juros real implícita sobre a dívida (r) supera o crescimento real do PIB (g), a razão DBGG/PIB cresce por inércia financeira mesmo com déficit primário zero — exigindo superávit primário estrutural ou queda sustentada do juro real para estabilizar a trajetória.',
    leitura: `Juros nominais de ${jTxt} combinados a déficit primário exigem superávit primário estrutural ou queda do juro real (r < g) para estabilizar a DBGG/PIB.`,
    correlacoes,
  };
}

function simularTrajetoriaDivida({ dInicial, passos }) {
  /* Dinâmica exata Dívida/PIB: d_t = d_{t-1} * (1 + i_t) / ((1 + g_t) * (1 + pi_t)) - p_t + a_t */
  let dCur = dInicial;
  const memoria = [];
  for (const s of passos) {
    const i = s.juros_nominais_taxa / 100;
    const g = s.pib_real / 100;
    const pi = s.inflacao / 100;
    const pibNom = ((1 + g) * (1 + pi)) - 1;
    const fator = (1 + i) / (1 + pibNom);
    const jurosPib = +(dCur * i / (1 + pibNom)).toFixed(2);
    let ajustes = s.ajustes_pib ?? 0;
    let dFinal = +(dCur * fator - s.primario_pib + ajustes).toFixed(2);
    if (s.divida_alvo_oficial != null) {
      /* No cenário Focus, calcula o ajuste patrimonial/cambial/residual implícito que concilia com a mediana oficial Focus */
      ajustes = +(s.divida_alvo_oficial - (dCur * fator - s.primario_pib)).toFixed(2);
      dFinal = +s.divida_alvo_oficial.toFixed(2);
    }
    memoria.push({
      ano: s.ano,
      divida_inicial: +dCur.toFixed(2),
      juros_nominais_taxa: +s.juros_nominais_taxa.toFixed(2),
      juros_nominais_pib: jurosPib,
      pib_real: +s.pib_real.toFixed(2),
      inflacao: +s.inflacao.toFixed(2),
      pib_nominal: +(pibNom * 100).toFixed(2),
      primario_pib: +s.primario_pib.toFixed(2),
      ajustes_pib: +ajustes.toFixed(2),
      divida_final: dFinal,
    });
    dCur = dFinal;
  }
  return { divida_final: dCur, memoria };
}

function montarCenariosFuturos(bcb, focus) {
  const anoAtual = new Date().getFullYear();
  const a0 = String(anoAtual);
  const a1 = String(anoAtual + 1);
  const a2 = String(anoAtual + 2);

  const d0 = focus?.divida_bruta?.[a0]?.mediana ?? bcb?.divida_bruta_pib?.valor ?? 83.7;
  const d1Focus = focus?.divida_bruta?.[a1]?.mediana ?? null;
  const d2Focus = focus?.divida_bruta?.[a2]?.mediana ?? 91.5;

  const prim1 = focus?.primario?.[a1]?.mediana ?? -0.4;
  const prim2 = focus?.primario?.[a2]?.mediana ?? -0.2;
  const ipca1 = focus?.ipca?.[a1]?.mediana ?? bcb?.ipca_12m?.valor;
  const ipca2 = focus?.ipca?.[a2]?.mediana ?? ipca1;
  const pib1 = focus?.pib?.[a1]?.mediana ?? 1.0;
  const pib2 = focus?.pib?.[a2]?.mediana ?? 1.5;
  const selicAtual = bcb?.selic_meta?.valor;
  if (!Number.isFinite(selicAtual) || !Number.isFinite(ipca1)) throw new Error('Sem Selic ou IPCA oficiais: cenário fiscal não calculado'); // v1699
  const selic1 = focus?.selic?.[a1]?.mediana ?? selicAtual;
  const selic2 = focus?.selic?.[a2]?.mediana ?? Math.max(10.5, selic1 - 1.5);

  /* Taxa nominal implícita observada sobre a DBGG (Juros Nominais 12m / DBGG) — evita superestimar juros aplicando Selic cheia sobre a dívida bruta! */
  const dbggObs = bcb?.divida_bruta_pib?.valor ?? 83.7;
  const jurosNomPib = bcb?.juros_nominais_12m_pib?.valor ?? 9.03;
  const taxaImplDbggObs = +((jurosNomPib / dbggObs) * 100).toFixed(2); // ~10,79% a.a.
  const iBase1 = +(taxaImplDbggObs + (selic1 - selicAtual) * 0.75).toFixed(2);
  const iBase2 = +(taxaImplDbggObs + (selic2 - selicAtual) * 0.75).toFixed(2);
  const iOtim1 = +(iBase1 - 1.2).toFixed(2), iOtim2 = +(iBase2 - 1.5).toFixed(2);
  const iEstr1 = +(iBase1 + 1.8).toFixed(2), iEstr2 = +(iBase2 + 2.2).toFixed(2);

  const formulaTxt = 'd_t = d_{t-1} × (1 + i_DBGG,t) / [(1 + g_t) × (1 + π_t)] − Primário_t + Ajuste_t';
  const notaJuros = `Taxa nominal implícita sobre a DBGG parte da razão observada Juros/DBGG (${jurosNomPib.toFixed(2).replace('.', ',')}% / ${dbggObs.toFixed(2).replace('.', ',')}% = ${taxaImplDbggObs.toFixed(2).replace('.', ',')}% a.a.), inferior à Selic (${selicAtual.toFixed(2).replace('.', ',')}%) pois parte da dívida bruta tem contrapartida em reservas e caixa. Coluna Ajuste: 0,00 p.p. no Otimista; resíduo patrimonial/cambial implícito no Base (Focus) para conciliar com a mediana oficial; e choque cambial/patrimonial explícito de +0,50 p.p./ano no Estressado.`;

  /* 1. Cenário Otimista (SIMULAÇÃO própria — equação exata com taxa implícita DBGG, Ajuste = 0) */
  const simOtim = simularTrajetoriaDivida({
    dInicial: d0,
    passos: [
      { ano: Number(a1), juros_nominais_taxa: iOtim1, pib_real: +(pib1 + 0.8).toFixed(2), inflacao: +(ipca1 - 1.1).toFixed(2), primario_pib: +(prim1 + 0.7).toFixed(2), ajustes_pib: 0 },
      { ano: Number(a2), juros_nominais_taxa: iOtim2, pib_real: +(pib2 + 0.7).toFixed(2), inflacao: +(ipca2 - 1.0).toFixed(2), primario_pib: +(prim2 + 1.0).toFixed(2), ajustes_pib: 0 },
    ],
  });

  /* 2. Cenário Base (PROJEÇÃO FOCUS oficial — reconciliado com medianas Focus por data de referência) */
  const simBase = simularTrajetoriaDivida({
    dInicial: d0,
    passos: [
      { ano: Number(a1), juros_nominais_taxa: iBase1, pib_real: pib1, inflacao: ipca1, primario_pib: prim1, divida_alvo_oficial: d1Focus },
      { ano: Number(a2), juros_nominais_taxa: iBase2, pib_real: pib2, inflacao: ipca2, primario_pib: prim2, divida_alvo_oficial: d2Focus },
    ],
  });

  /* 3. Cenário Estressado (SIMULAÇÃO própria — sem ajuste fiscal + prêmio de juros + choque cambial/patrimonial explícito de +0,50 p.p./ano) */
  const simEstr = simularTrajetoriaDivida({
    dInicial: d0,
    passos: [
      { ano: Number(a1), juros_nominais_taxa: iEstr1, pib_real: +Math.max(0.4, pib1 - 0.5).toFixed(2), inflacao: +(ipca1 + 1.2).toFixed(2), primario_pib: +(prim1 - 0.6).toFixed(2), ajustes_pib: 0.5 },
      { ano: Number(a2), juros_nominais_taxa: iEstr2, pib_real: +Math.max(0.4, pib2 - 0.8).toFixed(2), inflacao: +(ipca2 + 1.5).toFixed(2), primario_pib: +(prim2 - 0.8).toFixed(2), ajustes_pib: 0.5 },
    ],
  });

  return [
    {
      nome: 'Otimista',
      tipo: 'SIMULAÇÃO',
      gatilho: 'Aprovação PEC 2027 + consolidação fiscal (simulação própria, Ajuste = 0)',
      formula: formulaTxt,
      nota_juros: notaJuros,
      premissas: `PIB +${(pib1 + 0.8).toFixed(1).replace('.', ',')}% · i_DBGG ${iOtim1.toFixed(1).replace('.', ',')}→${iOtim2.toFixed(1).replace('.', ',')}%`,
      divida_2028: `${simOtim.divida_final.toFixed(1).replace('.', ',')}% PIB`,
      primario_2027: `${(prim1 + 0.7) >= 0 ? '+' : ''}${(prim1 + 0.7).toFixed(2).replace('.', ',')}%`,
      ipca_2027: `${(ipca1 - 1.1).toFixed(2).replace('.', ',')}%`,
      mercado: 'Fechamento dos DIs longos, alívio no dólar e alta na B3',
      memoria_calculo: simOtim.memoria,
    },
    {
      nome: 'Base (Focus)',
      tipo: 'PROJEÇÃO FOCUS',
      gatilho: `Consenso Boletim Focus BCB (ref. ${focus.data_focus})`,
      formula: formulaTxt,
      nota_juros: notaJuros,
      premissas: `PIB +${pib1.toFixed(1).replace('.', ',')}% · i_DBGG ${iBase1.toFixed(1).replace('.', ',')}→${iBase2.toFixed(1).replace('.', ',')}%`,
      divida_2028: `${simBase.divida_final.toFixed(1).replace('.', ',')}% PIB`,
      primario_2027: `${prim1.toFixed(2).replace('.', ',')}%`,
      ipca_2027: `${ipca1.toFixed(2).replace('.', ',')}%`,
      mercado: 'Juro real restritivo, prêmio fiscal e dólar volátil',
      memoria_calculo: simBase.memoria,
    },
    {
      nome: 'Estressado',
      tipo: 'SIMULAÇÃO',
      gatilho: 'Sem ajuste / choque cambial +0,50 p.p./ano (simulação própria)',
      formula: formulaTxt,
      nota_juros: notaJuros,
      premissas: `PIB +${Math.max(0.4, pib1 - 0.5).toFixed(1).replace('.', ',')}% · i_DBGG ${iEstr1.toFixed(1).replace('.', ',')}→${iEstr2.toFixed(1).replace('.', ',')}%`,
      divida_2028: `${simEstr.divida_final.toFixed(1).replace('.', ',')}% PIB`,
      primario_2027: `${(prim1 - 0.6).toFixed(2).replace('.', ',')}%`,
      ipca_2027: `${(ipca1 + 1.2).toFixed(2).replace('.', ',')}%`,
      mercado: 'Abertura forte dos DIs longos, dólar alto e pressão na B3',
      memoria_calculo: simEstr.memoria,
    },
  ];
}

async function main() {
  const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : null;
  const [rtn, realidadeBcb, focus] = await Promise.all([coletarRTN(), coletarRealidadeBCB(), coletarFocusFiscal()]);
  const correlacoes = await coletarCorrelacoesMercado(realidadeBcb);
  const ultPonto = rtn.despesa_real_anual[rtn.despesa_real_anual.length - 1];
  const lc200_analise = {
    norma: 'LC 200/2023',
    limite_real_anual_pct: METAS_VIGENTES.despesa_teto_arcabouco,
    despesas_excluidas_art3: ['Créditos Extraordinários', 'FUNDEB', 'FCDF', 'Lei Kandir', 'Financiamento Eleitoral'],
    ...classificarLc200(ultPonto, METAS_VIGENTES.despesa_teto_arcabouco),
  };

  /* Referência oficial da DBGG de dez/2025 extraída diretamente da série SGS 13762 */
  const dbgg2025 = (realidadeBcb?.divida_bruta_pib?.historico || []).find((p) => String(p[0]).startsWith('2025-12'))?.[1] ?? null;
  const proposta_2027 = {
    ...PROPOSTA_2027,
    referencia_divida_2025_pib: dbgg2025,
    referencia_divida_2025_label: dbgg2025 != null ? `${dbgg2025.toFixed(2).replace('.', ',')}% do PIB (Dez/2025 · BCB SGS 13762)` : 'Dez/2025 (BCB SGS 13762)',
  };

  const placar = montarPlacar(rtn, realidadeBcb, focus);
  const termometro_fiscal = calcularTermometroFiscal(rtn, realidadeBcb, focus);
  const impacto_mercado = montarImpactoMercado(rtn, realidadeBcb, correlacoes);
  const cenarios_futuros = montarCenariosFuturos(realidadeBcb, focus);

  const payload = {
    versao: 'v1387',
    gerado_em: new Date().toISOString(),
    fonte: 'Tesouro Nacional (RTN · IPCA), Banco Central (SGS Estatísticas Fiscais + Boletim Focus · Olinda), IBGE, Yahoo Finance (correlações diárias) e Ministério da Fazenda (07/12/2026)',
    termometro_fiscal,
    lc200_analise,
    impacto_mercado,
    cenarios_futuros,
    metas: METAS_VIGENTES,
    proposta_2027,
    realidade_bcb: realidadeBcb,
    rtn,
    focus,
    placar,
    rtn_mudou: Boolean(prev?.rtn?.rtn_ref && prev.rtn.rtn_ref !== rtn.rtn_ref),
  };

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  console.log(
    `[arcabouco-fiscal] OK · Termômetro: ${termometro_fiscal.score}/100 (${termometro_fiscal.faixa}, ${termometro_fiscal.pilares_validos}/5 pilares) · LC200: ${lc200_analise.status} · DBGG 2025 ref: ${dbgg2025}% · Otim/Base/Estr 2028: ${cenarios_futuros.map((c) => c.divida_2028).join(' / ')} · Corr30d USDxIBOV: ${correlacoes.pares_observados[0]?.d30}`
  );
}

main().catch((err) => {
  console.error('[arcabouco-fiscal] ERRO:', err?.message || err);
  process.exit(1);
});
