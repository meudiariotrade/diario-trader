#!/usr/bin/env node
/* v1518 — Grade de opções da B3 (fechamento) a partir do COTAHIST, no formato da "ponte do Profit":
 * série = {c, t:'C'|'P', k, m:'AAAA-MM', v:'AAAA-MM-DD', n, b?, a?, u?}. Serve de reserva quando a ponte está desligada.
 * Saída: dados-publicos/opcoes-b3/<ATIVO>.json + indice.json. Sem dependências (só módulos nativos do Node 22).
 * Se nada válido vier, os arquivos anteriores ficam como estão (o app mostra a data do dado). */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const PASTA = path.resolve('dados-publicos/opcoes-b3');
const FONTE = 'B3 · COTAHIST (fechamento)';
const HOSTS = ['https://bvmf.bmfbovespa.com.br'];
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const MIN_SERIES = 2;

const r2 = (n) => Math.round(n * 100) / 100;
const iso = (s) => (/^\d{8}$/.test(s) && s !== '00000000' ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : null);
const int = (s) => { const n = parseInt(s, 10); return Number.isFinite(n) ? n : 0; };

/* Parse de uma linha de 245 caracteres (posições 1-based do layout oficial). Devolve null se não for linha válida. */
export function lerRegistro(linha) {
  const l = String(linha ?? '').replace(/[\r\n]+$/, '');
  if (l.length < 245) return null;
  const f = (a, b) => l.slice(a - 1, b);
  const tipreg = f(1, 2);
  if (tipreg !== '01') return { tipreg };
  const fatcot = int(f(211, 217)) || 1;
  const preco = (a, b) => int(f(a, b)) / 100 / (fatcot > 1 ? fatcot : 1);
  const exe = preco(189, 201);
  const exe2 = r2(exe);
  return {
    tipreg, data: iso(f(3, 10)), codbdi: f(11, 12), codneg: f(13, 24).trim(), tpmerc: f(25, 27),
    nomres: f(28, 39).trim(), especi: f(40, 49).trim(), prazot: f(50, 52).trim(), modref: f(53, 56).trim(),
    preabe: r2(preco(57, 69)), premax: r2(preco(70, 82)), premin: r2(preco(83, 95)), premed: r2(preco(96, 108)),
    preult: r2(preco(109, 121)), preofc: r2(preco(122, 134)), preofv: r2(preco(135, 147)),
    totneg: int(f(148, 152)), quatot: int(f(153, 170)), voltot: int(f(171, 188)) / 100,
    preexe: Math.abs(exe2 - exe) < 1e-9 ? exe2 : Math.round(exe * 1e4) / 1e4, /* strike: 4 casas só se não for centavo exato */
    indopc: f(202, 202), datven: iso(f(203, 210)), fatcot, ptoexe: int(f(218, 230)), codisi: f(231, 242).trim(),
  };
}

/* Extrai o primeiro arquivo de um .ZIP. Usa o diretório central (o local header pode ter tamanhos 0 com data descriptor). */
export function lerZip(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 22) throw new Error('zip vazio');
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('zip sem EOCD');
  if (buf.readUInt16LE(eocd + 10) < 1) throw new Error('zip sem arquivos');
  const cd = buf.readUInt32LE(eocd + 16);
  if (buf.readUInt32LE(cd) !== 0x02014b50) throw new Error('diretório central inválido');
  const metodo = buf.readUInt16LE(cd + 10);
  const csize = buf.readUInt32LE(cd + 20);
  const usize = buf.readUInt32LE(cd + 24);
  const off = buf.readUInt32LE(cd + 42);
  if (csize === 0xffffffff || usize === 0xffffffff || off === 0xffffffff) throw new Error('zip64 não suportado');
  if (buf.readUInt32LE(off) !== 0x04034b50) throw new Error('local header inválido');
  const ini = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
  const dados = buf.subarray(ini, ini + csize);
  if (metodo === 0) return Buffer.from(dados);
  if (metodo === 8) return zlib.inflateRawSync(dados);
  throw new Error('método de compressão ' + metodo + ' não suportado');
}

const primeira = (s) => String(s || '').trim().split(/\s+/)[0] || '';

/* Agrupa as opções por ativo-objeto (raiz de 4 letras → papel à vista) e monta as séries no formato da ponte. */
export function montarGrades(registros) {
  const cot = (registros || []).filter((r) => r && r.tipreg === '01');
  const data = cot.reduce((m, r) => (r.data && r.data > m ? r.data : m), '');
  if (!data) return { data: null, ativos: {} };
  const vista = new Map(); /* raiz → papéis à vista */
  for (const r of cot) {
    if (r.tpmerc !== '010' || !['02', '12', '14'].includes(r.codbdi) || !(r.preult > 0)) continue;
    const raiz = r.codneg.slice(0, 4);
    if (!vista.has(raiz)) vista.set(raiz, []);
    vista.get(raiz).push(r);
  }
  const objeto = (raiz, opc) => {
    const c = vista.get(raiz);
    if (!c) return null;
    const mesma = c.filter((x) => primeira(x.especi) === primeira(opc.especi));
    const pool = mesma.length ? mesma : c;
    return pool.reduce((a, b) => (b.voltot > a.voltot ? b : a));
  };
  const ativos = {};
  const vistos = new Set();
  for (const r of cot) {
    if (r.tpmerc !== '070' && r.tpmerc !== '080') continue;
    if (!r.datven || !r.data || r.datven <= r.data) continue; // vence no próprio dia = morta no pregão seguinte
    if (!(r.preexe > 0)) continue;
    if (!(r.totneg > 0 || r.preofc > 0 || r.preofv > 0)) continue;
    const obj = objeto(r.codneg.slice(0, 4), r);
    if (!obj || vistos.has(r.codneg)) continue;
    vistos.add(r.codneg);
    const s = { c: r.codneg, t: r.tpmerc === '070' ? 'C' : 'P', k: r.preexe, m: r.datven.slice(0, 7), v: r.datven, n: r.totneg };
    if (r.preofc > 0) s.b = r.preofc;
    if (r.preofv > 0) s.a = r.preofv;
    if (r.preult > 0) s.u = r.preult;
    (ativos[obj.codneg] ||= { spot: obj.preult, series: [] }).series.push(s);
  }
  for (const k of Object.keys(ativos)) {
    if (ativos[k].series.length < MIN_SERIES) { delete ativos[k]; continue; }
    ativos[k].series.sort((a, b) => a.v.localeCompare(b.v) || a.t.localeCompare(b.t) || a.k - b.k);
  }
  return { data, ativos };
}

/* Datas candidatas: hoje em America/Sao_Paulo e até 7 dias para trás, sem sábado/domingo. */
export function datasCandidatas(agora = new Date()) {
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora);
  const [y, m, d] = hoje.split('-').map(Number);
  const out = [];
  for (let i = 0; i <= 7; i++) {
    const dt = new Date(Date.UTC(y, m - 1, d - i, 12));
    if ([0, 6].includes(dt.getUTCDay())) continue;
    out.push(dt.toISOString().slice(0, 10));
  }
  return out;
}
export const urlArquivo = (host, dataIso) => `${host}/InstDados/SerHist/COTAHIST_D${dataIso.slice(8, 10)}${dataIso.slice(5, 7)}${dataIso.slice(0, 4)}.ZIP`;

function parseTexto(texto) {
  const regs = [];
  for (const linha of texto.split('\n')) {
    const r = lerRegistro(linha);
    if (r && r.tipreg === '01' && ['010', '070', '080'].includes(r.tpmerc)) regs.push(r);
  }
  return regs;
}

async function baixar(dataIso) {
  for (const host of HOSTS) {
    const url = urlArquivo(host, dataIso);
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: '*/*' }, signal: AbortSignal.timeout(60000) });
      if (res.status !== 200) { console.log(`  ${dataIso}: HTTP ${res.status}`); continue; }
      const texto = lerZip(Buffer.from(await res.arrayBuffer())).toString('latin1');
      return { url, regs: parseTexto(texto) };
    } catch (e) { console.log(`  ${dataIso}: ${e.message}`); }
  }
  return null;
}

function indiceAtual() {
  try { return JSON.parse(fs.readFileSync(path.join(PASTA, 'indice.json'), 'utf8')); } catch { return null; }
}

export async function main() {
  const atual = indiceAtual();
  let regs = null, urlOrigem = '';
  if (process.env.COTAHIST_ARQUIVO) {
    const bruto = fs.readFileSync(process.env.COTAHIST_ARQUIVO);
    const texto = (bruto.readUInt32LE(0) === 0x04034b50 ? lerZip(bruto) : bruto).toString('latin1');
    regs = parseTexto(texto); urlOrigem = 'arquivo local';
  } else {
    for (const dia of datasCandidatas()) {
      if (atual?.data === dia) { console.log(`Dado de ${dia} já publicado; nada a fazer.`); return 0; }
      const r = await baixar(dia);
      if (r && r.regs.length) { regs = r.regs; urlOrigem = r.url; break; }
    }
  }
  if (!regs) { console.log('AVISO: nenhum COTAHIST válido encontrado; arquivos anteriores mantidos.'); return 0; }
  const { data, ativos } = montarGrades(regs);
  const nomes = Object.keys(ativos).sort();
  if (!data || !nomes.length) { console.log('AVISO: COTAHIST sem opções válidas; arquivos anteriores mantidos.'); return 0; }
  if (atual?.data === data) { console.log(`Dado de ${data} já publicado; nada a fazer.`); return 0; }

  fs.mkdirSync(PASTA, { recursive: true });
  for (const f of fs.readdirSync(PASTA)) if (f.endsWith('.json')) fs.unlinkSync(path.join(PASTA, f));
  let bytes = 0, total = 0;
  const idx = {};
  for (const a of nomes) {
    const { spot, series } = ativos[a];
    const txt = JSON.stringify({ ativo: a, spot, data, fonte: FONTE, series });
    fs.writeFileSync(path.join(PASTA, a + '.json'), txt);
    bytes += Buffer.byteLength(txt); total += series.length;
    idx[a] = { spot, series: series.length };
  }
  const txtIdx = JSON.stringify({ versao: 1518, data, gerado_em: new Date().toISOString(), fonte: FONTE, url_arquivo: urlOrigem, ativos: idx, total_series: total });
  fs.writeFileSync(path.join(PASTA, 'indice.json'), txtIdx);
  bytes += Buffer.byteLength(txtIdx);
  console.log(`Opções B3 ${data}: ${nomes.length} ativos, ${total} séries, ${(bytes / 1024).toFixed(1)} KB`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then((c) => process.exit(c)).catch((e) => { console.error(e); process.exit(1); });
}
