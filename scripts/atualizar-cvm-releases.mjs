#!/usr/bin/env node
/* v1234 — Coletor automático gratuito de Releases de Resultados, Fatos Relevantes de Guidance
 * e Mudança de Tom da Gestão via CVM Dados Abertos (IPE) -> dados-publicos/cvm-releases.json.
 * Zero Supabase, zero API paga. Roda no GitHub Actions (1x/dia útil).
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'dados-publicos', 'cvm-releases.json');
const HIST = path.join(ROOT, 'dados-publicos', 'cvm-historico.json');
const UA = 'DiarioTrader-CVM-IPE/1234 (public-research; daily)';

const cnpjNorm = (x) => String(x || '').replace(/\D/g, '');

function csvSplit(line) {
  const out = [];
  let s = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (q && line[i + 1] === '"') { s += '"'; i++; } else q = !q;
    } else if (ch === ';' && !q) { out.push(s); s = ''; } else s += ch;
  }
  out.push(s);
  return out;
}

function analisarTom(txt) {
  const s = String(txt || '').toLowerCase();
  const posRx = /\b(recorde|expans[aã]o|acelera[cç][aã]o|crescimento forte|ganho de margem|gera[cç][aã]o de caixa|desalavancagem|efici[eê]ncia|disciplina|supera\w*|confian[cç]a|s[oó]lid\w*|robusto|otimista|upside|guidance acima|retomada|strong growth|record|margin expansion|outperform|confident)\b/g;
  const negRx = /\b(desafiador\w*|press[aã]o|volatilidade|posterga\w*|desacelera\w*|cautela|incerteza|restri[cç][aã]o|deteriora\w*|revis[aã]o para baixo|n[aã]o[- ]recorrente|headwind\w*|challenging|pressure|cautious|slowdown|uncertainty|margin compression|downgrade|delay\w*|impairment)\b/g;
  const pos = [...(s.match(posRx) || [])];
  const neg = [...(s.match(negRx) || [])];
  const tot = pos.length + neg.length;
  const score = tot ? Math.round((pos.length / tot) * 100) : 50;
  return {
    score,
    posN: pos.length,
    negN: neg.length,
    posTop: [...new Set(pos)].slice(0, 5),
    negTop: [...new Set(neg)].slice(0, 5),
  };
}

function extrairZipCsv(zipBuf) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cvm-ipe-'));
  const zf = path.join(tmp, 'ipe.zip');
  fs.writeFileSync(zf, zipBuf);
  try {
    const list = execFileSync('unzip', ['-Z1', zf], { encoding: 'utf8' }).trim().split('\n');
    const csvName = list.find((n) => n.toLowerCase().endsWith('.csv'));
    if (!csvName) return [];
    const rawBuf = execFileSync('unzip', ['-p', zf, csvName], { maxBuffer: 80 * 1024 * 1024 });
    const raw = new TextDecoder('windows-1252').decode(rawBuf).replace(/^\uFEFF/, '').replace(/\r/g, '');
    const lines = raw.split('\n');
    const header = csvSplit(lines.shift() || '');
    const idx = (k) => header.indexOf(k);
    const iCnpj = idx('CNPJ_Companhia'), iCat = idx('Categoria'), iTipo = idx('Tipo'), iEsp = idx('Especie'), iAss = idx('Assunto'), iDt = idx('Data_Entrega'), iRef = idx('Data_Referencia'), iLink = idx('Link_Download');
    if (iCnpj < 0 || iCat < 0 || iLink < 0) return [];
    const out = [];
    for (const ln of lines) {
      if (!ln) continue;
      const f = csvSplit(ln);
      out.push({
        cnpj: cnpjNorm(f[iCnpj]),
        cat: String(f[iCat] || '').trim(),
        tipo: String(f[iTipo] || '').trim(),
        esp: String(f[iEsp] || '').trim(),
        assunto: String(f[iAss] || '').trim(),
        data: String(f[iDt] || '').slice(0, 10),
        ref: String(f[iRef] || '').slice(0, 10),
        link: String(f[iLink] || '').trim(),
      });
    }
    return out;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function temPdftotext() {
  try { execFileSync('pdftotext', ['-v'], { stdio: 'ignore' }); return true; } catch { return false; }
}

async function extrairTextoPdf(url) {
  if (!url || !url.startsWith('http')) return '';
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cvm-pdf-'));
  const pf = path.join(tmp, 'doc.pdf');
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(18000) });
    if (!r.ok) return '';
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 1500 || buf.length > 12 * 1024 * 1024 || buf.slice(0, 4).toString() !== '%PDF') return '';
    fs.writeFileSync(pf, buf);
    const txt = execFileSync('pdftotext', ['-f', '1', '-l', '6', pf, '-'], { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024, timeout: 10000 });
    return txt.replace(/\s+/g, ' ').trim();
  } catch {
    return '';
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function carregarMapaTickers() {
  const cnpjParaTickers = new Map();
  if (fs.existsSync(HIST)) {
    const h = JSON.parse(fs.readFileSync(HIST, 'utf8'));
    for (const [tk, cn] of Object.entries(h.tickers || {})) {
      const c = cnpjNorm(cn);
      if (c.length !== 14) continue;
      const arr = cnpjParaTickers.get(c) || [];
      arr.push(tk.toUpperCase());
      cnpjParaTickers.set(c, arr);
    }
  }
  return cnpjParaTickers;
}

const TOP_LIQUIDOS = new Set([
  'PETR4', 'VALE3', 'ITUB4', 'BBDC4', 'BBAS3', 'WEGE3', 'ABEV3', 'RENT3', 'SUZB3', 'PRIO3',
  'B3SA3', 'ELET3', 'RADL3', 'EQTL3', 'SBSP3', 'CPLE6', 'GGBR4', 'CSNA3', 'EMBR3', 'JBSS3',
  'VIVT3', 'TIMS3', 'UGPA3', 'BBSE3', 'CMIG4', 'TAEE11', 'KLBN11', 'SANB11', 'BPAC11', 'ITSA4',
  'CPFE3', 'CXSE3', 'PSSA3', 'SAPR11', 'EGIE3', 'ISAE4', 'CSMG3', 'MULT3', 'FLRY3', 'CYRE3',
  'DIRR3', 'CURY3', 'TOTS3', 'POMO4', 'INTB3', 'LEVE3', 'RDOR3', 'LREN3', 'MGLU3', 'VBBR3',
  'BRAV3', 'ENGI11', 'ENEV3', 'HYPE3', 'RAIL3', 'CCRO3', 'GOAU4', 'USIM5', 'CSAN3', 'RAIZ4',
]);

async function main() {
  const cnpjParaTickers = carregarMapaTickers();
  if (cnpjParaTickers.size < 50) throw Error('Mapa CNPJ->tickers insuficiente em dados-publicos/cvm-historico.json');

  const anoAtual = new Date().getUTCFullYear();
  const anos = [anoAtual, anoAtual - 1];
  const todos = [];
  for (const a of anos) {
    const url = `https://dados.cvm.gov.br/dados/CIA_ABERTA/DOC/IPE/DADOS/ipe_cia_aberta_${a}.zip`;
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(45000) });
      if (!r.ok) continue;
      const buf = Buffer.from(await r.arrayBuffer());
      todos.push(...extrairZipCsv(buf));
    } catch (e) {
      console.warn(`IPE ${a} falhou:`, e.message);
    }
  }
  if (!todos.length) throw Error('Nenhum registro IPE obtido da CVM.');

  const rxRelease = /(release|divulga[cç][aã]o de resultado|desempenho|apresenta[cç][aã]o de resultado|coment[aá]rio de desempenho|resultado\w*\s+\d[tT]\d{2})/i;
  const rxGuidance = /(proje[cç][aã]o|proje[cç][oõ]es|guidance|estimativa)/i;

  const porCnpj = new Map();
  for (const row of todos) {
    if (!cnpjParaTickers.has(row.cnpj)) continue;
    const blob = `${row.cat} ${row.tipo} ${row.esp} ${row.assunto}`;
    const isRel = rxRelease.test(blob) && !/ata\b|assembleia/i.test(row.cat);
    const isGui = rxGuidance.test(blob) && /fato relevante|comunicado/i.test(row.cat);
    if (!isRel && !isGui) continue;
    const cur = porCnpj.get(row.cnpj) || { rels: [], guis: [] };
    if (isRel) cur.rels.push(row);
    if (isGui) cur.guis.push(row);
    porCnpj.set(row.cnpj, cur);
  }

  const podePdf = temPdftotext();
  const itens = {};
  let pdfLidos = 0;

  for (const [cn, cur] of porCnpj.entries()) {
    const tks = cnpjParaTickers.get(cn) || [];
    const rels = cur.rels
      .sort((a, b) => (b.data || '').localeCompare(a.data || ''))
      .filter((x, i, arr) => arr.findIndex((y) => y.data === x.data && y.assunto === x.assunto) === i)
      .slice(0, 4);
    const guis = cur.guis
      .sort((a, b) => (b.data || '').localeCompare(a.data || ''))
      .filter((x, i, arr) => arr.findIndex((y) => y.data === x.data && y.assunto === x.assunto) === i)
      .slice(0, 4);

    const ehTop = tks.some((t) => TOP_LIQUIDOS.has(t));
    const releases = [];
    for (let i = 0; i < rels.length; i++) {
      const x = rels[i];
      let trecho = x.assunto || x.tipo || x.esp;
      let tom = analisarTom(trecho);
      if (podePdf && ehTop && i < 2 && pdfLidos < 110) {
        const txtPdf = await extrairTextoPdf(x.link);
        if (txtPdf.length > 300) {
          tom = analisarTom(txtPdf);
          trecho = txtPdf.slice(0, 340);
          pdfLidos++;
        }
      }
      releases.push({ data: x.data, ref: x.ref, titulo: (x.assunto || x.tipo || 'Release de Resultados').slice(0, 140), link: x.link, tom, trecho: trecho.slice(0, 340) });
    }

    const deltaTom = releases.length >= 2 && (releases[0].tom.posN + releases[0].tom.negN >= 3) && (releases[1].tom.posN + releases[1].tom.negN >= 3)
      ? releases[0].tom.score - releases[1].tom.score
      : null;

    const payload = {
      cnpj: cn,
      deltaTom,
      tomAtual: releases[0]?.tom?.score ?? null,
      releases,
      guidances: guis.map((g) => ({ data: g.data, titulo: (g.assunto || g.tipo || 'Projeção / Guidance').slice(0, 140), link: g.link })),
    };
    for (const tk of tks) itens[tk] = payload;
  }

  const out = {
    versao: 1,
    atualizado_em: new Date().toISOString(),
    fonte: 'CVM Dados Abertos (IPE · Releases de Resultados e Fatos Relevantes de Projeções)',
    tickers_cobertos: Object.keys(itens).length,
    pdfs_analisados: pdfLidos,
    itens,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(out));
  console.log(`cvm-releases.json: ${out.tickers_cobertos} tickers, ${pdfLidos} PDFs analisados (${(fs.statSync(OUT).size / 1024).toFixed(1)} KB)`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
