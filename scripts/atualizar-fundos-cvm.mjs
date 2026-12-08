#!/usr/bin/env node
/* v1390 — Coletor oficial CVM CDA (Composição e Diversificação das Aplicações) para dados-publicos/fundos-cvm.json.
   Fonte 100% pública e gratuita: dados.cvm.gov.br/dados/FI/DOC/CDA/DADOS/
   Zero dependências externas (usa zlib nativo do Node), zero Supabase.
   Respeita a defasagem legal de 3 meses de sigilo de carteira dos fundos de ações (Instrução CVM 175). */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUT = path.resolve('dados-publicos/fundos-cvm.json');
const CVM_BASE = 'https://dados.cvm.gov.br/dados/FI/DOC/CDA/DADOS/';
const PL_MIN = 50_000_000; // R$ 50 milhões (fundos institucionais relevantes)
const MESES_PT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

function ymLabel(ym) {
  const ano = ym.slice(2, 4);
  const mes = Number(ym.slice(4, 6)) - 1;
  return `${MESES_PT[mes] || ym.slice(4, 6)}/${ano}`;
}

function extrairEntradaZip(buf, regexNome) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) return null;
  const cdSize = buf.readUInt32LE(eocd + 12);
  const cdOff = buf.readUInt32LE(eocd + 16);
  let off = cdOff;
  const end = cdOff + cdSize;
  while (off < end && buf.readUInt32LE(off) === 0x02014b50) {
    const method = buf.readUInt16LE(off + 10);
    const comp = buf.readUInt32LE(off + 20);
    const nLen = buf.readUInt16LE(off + 28);
    const eLen = buf.readUInt16LE(off + 30);
    const cLen = buf.readUInt16LE(off + 32);
    const lOff = buf.readUInt32LE(off + 42);
    const name = buf.subarray(off + 46, off + 46 + nLen).toString('utf8');
    if (regexNome.test(name)) {
      const ln = buf.readUInt16LE(lOff + 26);
      const le = buf.readUInt16LE(lOff + 28);
      const ds = lOff + 30 + ln + le;
      const slice = buf.subarray(ds, ds + comp);
      return (method === 8 ? zlib.inflateRawSync(slice) : slice).toString('latin1');
    }
    off += 46 + nLen + eLen + cLen;
  }
  return null;
}

function nomeCurtoFundo(denom) {
  return String(denom || '')
    .replace(/\b(FUNDO DE INVESTIMENTO FINANCEIRO|FUNDO DE INVESTIMENTO|CLASSE DE INVESTIMENTO|RESPONSABILIDADE LIMITADA|RESP LIMITADA|EM A[ÇC][ÕO]ES|A[ÇC][ÕO]ES|MULTIMERCADO|FIF|FIA|FIM|RL|MASTER|COTAS DE|DE INVESTIMENTO)\b/gi, ' ')
    .replace(/[-–—/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 28);
}

async function listarMesesCvm() {
  const r = await fetch(CVM_BASE, { headers: { 'User-Agent': 'DiarioTrader/1390' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`CVM HTTP ${r.status}`);
  const html = await r.text();
  const set = new Set([...html.matchAll(/cda_fi_(\d{6})\.zip/g)].map((m) => m[1]));
  const todos = [...set].sort();
  /* Pula os últimos 3 meses (sigilo legal de carteira de fundos de ações) e pega os 4 meses mais recentes abertos */
  const abertos = todos.length > 3 ? todos.slice(0, -3) : todos;
  return abertos.slice(-4);
}

async function processarMes(ym) {
  const url = `${CVM_BASE}cda_fi_${ym}.zip`;
  const r = await fetch(url, { headers: { 'User-Agent': 'DiarioTrader/1390' }, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`CVM ${ym} HTTP ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());

  const plCsv = extrairEntradaZip(buf, /cda_fi_PL_\d{6}\.csv$/i);
  const blc4Csv = extrairEntradaZip(buf, /cda_fi_BLC_4_\d{6}\.csv$/i);
  if (!plCsv || !blc4Csv) throw new Error(`CSVs PL/BLC_4 ausentes em ${ym}`);

  /* 1. Mapa CNPJ -> Patrimônio Líquido (apenas fundos >= PL_MIN) */
  const plMap = new Map();
  const plLines = plCsv.split(/\r?\n/);
  for (let i = 1; i < plLines.length; i++) {
    const line = plLines[i];
    if (!line) continue;
    const cols = line.split(';');
    const cnpj = cols[1];
    const pl = Number(cols[4]);
    if (cnpj && Number.isFinite(pl) && pl >= PL_MIN) {
      plMap.set(cnpj, { pl, nome: cols[2] || cnpj });
    }
  }

  /* 2. Mapa Ticker -> Map<CNPJ, { val, peso, nome }> */
  const porTicker = new Map();
  const bLines = blc4Csv.split(/\r?\n/);
  const rxTk = /^[A-Z]{4}(3|4|5|6|11)$/;
  for (let i = 1; i < bLines.length; i++) {
    const line = bLines[i];
    if (!line) continue;
    const cols = line.split(';');
    const cnpj = cols[1];
    const infoF = plMap.get(cnpj);
    if (!infoF) continue;
    const tk = String(cols[16] || '').trim().toUpperCase();
    if (!rxTk.test(tk)) continue;
    const tpAplic = String(cols[4] || '');
    if (!/A[çc][õo]es|Certificado/i.test(tpAplic)) continue;
    const val = Number(cols[13]);
    if (!Number.isFinite(val) || val <= 0) continue;

    let mapaF = porTicker.get(tk);
    if (!mapaF) { mapaF = new Map(); porTicker.set(tk, mapaF); }
    const prevVal = mapaF.get(cnpj)?.val || 0;
    const totVal = prevVal + val;
    const peso = Math.min(100, (totVal / infoF.pl) * 100);
    mapaF.set(cnpj, { val: totVal, peso, nome: infoF.nome });
  }
  return porTicker;
}

async function main() {
  const meses = await listarMesesCvm();
  if (meses.length < 2) throw new Error('Menos de 2 meses CDA abertos na CVM');
  const labels = meses.map(ymLabel);
  console.log('[fundos-cvm] Processando meses CVM CDA abertos:', meses.join(', '));

  const resultadosMes = [];
  for (const ym of meses) {
    resultadosMes.push(await processarMes(ym));
  }

  /* Consolida todos os tickers que aparecem no último mês aberto com >= 3 fundos institucionais */
  const ultMap = resultadosMes[resultadosMes.length - 1];
  const iniMap = resultadosMes[0];
  const ativos = {};

  for (const [tk, fundosUlt] of ultMap.entries()) {
    if (fundosUlt.size < 3) continue;
    const fundosIni = iniMap.get(tk) || new Map();

    /* Volume total (R$ milhões) e nº de fundos por mês */
    const nFundosHist = resultadosMes.map((m) => (m.get(tk)?.size || 0));
    const volMiHist = resultadosMes.map((m) => {
      const mp = m.get(tk);
      if (!mp) return 0;
      let s = 0;
      for (const f of mp.values()) s += f.val;
      return +(s / 1e6).toFixed(1);
    });

    /* Seleciona até 5 fundos ativos diversificados (0,8% a 35% do PL — exclui fundos mono-ação/FGTS/privatização) */
    const candidatos = [];
    for (const [cnpj, infoU] of fundosUlt.entries()) {
      if (infoU.peso < 0.8 || infoU.peso > 35) continue;
      if (/FGTS|PRIVATIZA|MONO|CR[ÉE]DITO PRIVADO/i.test(infoU.nome)) continue;
      const pesos = resultadosMes.map((m) => {
        const f = m.get(tk)?.get(cnpj);
        return f ? +f.peso.toFixed(2) : 0;
      });
      const deltaPp = +(pesos[pesos.length - 1] - pesos[0]).toFixed(2);
      const nome = nomeCurtoFundo(infoU.nome) || cnpj.slice(0, 14);
      candidatos.push({ n: nome, p: pesos, d: deltaPp, u: pesos[pesos.length - 1] });
    }

    /* Mistura top 3 maiores altas de peso + top 2 maiores pesos absolutos (sem duplicar nome) */
    const porAlta = [...candidatos].sort((a, b) => b.d - a.d);
    const porPeso = [...candidatos].sort((a, b) => b.u - a.u);
    const escolhidos = [];
    const vistos = new Set();
    for (const c of [...porAlta.slice(0, 3), ...porPeso.slice(0, 5)]) {
      if (vistos.has(c.n)) continue;
      vistos.add(c.n);
      escolhidos.push({ n: c.n, p: c.p, d: c.d });
      if (escolhidos.length >= 5) break;
    }

    if (!escolhidos.length) continue;
    const volIni = volMiHist[0];
    const volUlt = volMiHist[volMiHist.length - 1];
    ativos[tk] = {
      nf: nFundosHist[nFundosHist.length - 1],
      dnf: nFundosHist[nFundosHist.length - 1] - fundosIni.size,
      vm: volUlt,
      dvm: volIni > 0 ? +(((volUlt / volIni) - 1) * 100).toFixed(1) : null,
      f: escolhidos,
    };
  }

  const payload = {
    versao: 1,
    gerado_em: new Date().toISOString(),
    fonte: 'CVM Dados Abertos (CDA · BLC_4 + PL · fundos com PL ≥ R$ 50 mi · defasagem legal de 3 meses)',
    meses: labels,
    meses_ym: meses,
    total_ativos: Object.keys(ativos).length,
    ativos,
  };

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(payload) + '\n', 'utf8');
  const szKb = (fs.statSync(OUT).size / 1024).toFixed(1);
  console.log(`[fundos-cvm] OK · ${payload.total_ativos} ativos B3 · ${labels[0]}→${labels[labels.length - 1]} · ${szKb} KB`);
  for (const tk of ['VIVA3', 'VALE3', 'ITUB4', 'PETR4', 'WEGE3']) {
    if (ativos[tk]) console.log(`  ${tk}:`, JSON.stringify(ativos[tk]));
  }
}

main().catch((err) => {
  console.error('[fundos-cvm] ERRO:', err?.message || err);
  process.exit(1);
});
