'use strict';
// v1817 — Linha do tempo da ficha: fatos relevantes e comunicados ao mercado de cada empresa nos últimos 12 meses.
// Fonte: CVM Dados Abertos, IPE (ipe_cia_aberta_<ano>.zip), com o link oficial do documento no RAD (rad.cvm.gov.br).
// Grava dados-publicos/fatos-cvm-br.json, lido pela ficha (aba Empresa). Sem Supabase, sem KV, sem Worker.
// Os 7 dias mais novos a ficha também pede ao /v1/cvm-docs (já existente), para o que saiu depois desta coleta.
const fs = require('node:fs'), path = require('node:path');
const L = require('./fichas-lib.cjs');
const DADOS = path.resolve(__dirname, '..', 'dados-publicos'), OUT = process.env.FATOS_SAIDA || path.join(DADOS, 'fatos-cvm-br.json');
const DOC = 'https://dados.cvm.gov.br/dados/CIA_ABERTA/DOC/IPE/DADOS/';
const MAX_EMPRESA = 30, MAX_ASSUNTO = 140;
const ler = (f) => { try { return JSON.parse(fs.readFileSync(path.join(DADOS, f), 'utf8')); } catch { return null; } };

/** Categoria do IPE → código curto. Só fato relevante e comunicado ao mercado (os avisos de proventos já estão nas fichas). */
function categoria(cat) { const t = L.norm(cat); return /^fato relevante/.test(t) ? 'F' : /^comunicado ao mercado/.test(t) ? 'C' : null; }
/** Link do RAD → "protocolo.sequência.versão" quando segue o padrão (o arquivo fica menor); outro link do RAD fica inteiro; fora do RAD, nada. */
function linkCurto(u) {
  const s = String(u || '').trim(); if (!/^https:\/\/www\.rad\.cvm\.gov\.br\//.test(s)) return '';
  const m = /frmDownloadDocumento\.aspx\?Tela=ext&descTipo=IPE&CodigoInstituicao=1&numProtocolo=(\d+)&numSequencia=(\d+)&numVersao=(\d+)$/.exec(s);
  return m ? m[1] + '.' + m[2] + '.' + m[3] : s;
}
/** Inverso de linkCurto (o app usa a mesma regra). */
function linkLongo(c) {
  const s = String(c || ''); const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(s);
  if (m) return 'https://www.rad.cvm.gov.br/ENET/frmDownloadDocumento.aspx?Tela=ext&descTipo=IPE&CodigoInstituicao=1&numProtocolo=' + m[1] + '&numSequencia=' + m[2] + '&numVersao=' + m[3];
  return /^https:\/\/www\.rad\.cvm\.gov\.br\//.test(s) ? s : '';
}
/** CSV do IPE → Map(cnpj → [[data, F|C, assunto, link], …]) desde `desde`, a versão mais nova de cada protocolo. Puro. */
function fatos(texto, desde, saida = new Map()) {
  const cab = L.cabecalho(texto);
  const C = { cnpj: L.coluna(cab, /^cnpj/), cat: L.coluna(cab, /^categoria/), tipo: L.coluna(cab, /^tipo$/), esp: L.coluna(cab, /^especie/), ass: L.coluna(cab, /^assunto/), ent: L.coluna(cab, /data.?entrega/), link: L.coluna(cab, /link/), ver: L.coluna(cab, /^versao/), prot: L.coluna(cab, /protocolo/) };
  if (!C.cnpj || !C.cat || !C.ent) throw Error('IPE sem as colunas esperadas: ' + cab.join(';'));
  const vistos = new Map();
  for (const r of L.linhas(texto)) {
    const c = L.cnpj(r[C.cnpj]); if (c.length !== 14) continue;
    const k = categoria(r[C.cat]); if (!k) continue;
    const d = L.dataIso(r[C.ent]); if (!d || d < desde) continue;
    const ass = String(r[C.ass] || r[C.esp] || r[C.tipo] || '').replace(/\s+/g, ' ').trim().slice(0, MAX_ASSUNTO);
    const prot = String(r[C.prot] || '').trim(), ver = Number(r[C.ver]) || 0, chave = c + '|' + (prot || d + '|' + ass);
    const ant = vistos.get(chave); if (ant && ant.ver >= ver) continue;
    vistos.set(chave, { c, ver, item: [d, k, ass, linkCurto(r[C.link])] });
  }
  for (const { c, item } of vistos.values()) (saida.get(c) || saida.set(c, []).get(c)).push(item);
  return saida;
}
/** Mais novo primeiro; no máximo MAX_EMPRESA por empresa. Puro. */
function ordenar(m) { const o = {}; for (const [c, l] of m) o[c] = l.sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0)).slice(0, MAX_EMPRESA); return o; }

async function main() {
  const agora = new Date(), desde = new Date(agora - 366 * 864e5).toISOString().slice(0, 10), ano = agora.getUTCFullYear(), adv = [];
  const tickers = {}; for (const f of ['cadastro-br.json', 'fichas-completas-br.json', 'cvm-historico.json']) for (const [tk, c] of Object.entries(ler(f)?.tickers || {})) if (!tickers[tk] && L.cnpj(c).length === 14) tickers[tk] = L.cnpj(c);
  const listados = new Set(Object.values(tickers)), m = new Map();
  for (const a of [ano - 1, ano]) {
    try { const z = await L.baixarZip(DOC + 'ipe_cia_aberta_' + a + '.zip'); fatos(z.ler(new RegExp('^ipe_cia_aberta_' + a + '\\.csv$', 'i'), 'windows-1252'), desde, m); }
    catch (e) { adv.push('IPE ' + a + ': ' + e.message); }
  }
  for (const c of [...m.keys()]) if (!listados.has(c)) m.delete(c);
  const empresas = ordenar(m), n = Object.values(empresas).reduce((s, l) => s + l.length, 0);
  console.log('[fatos] empresas', Object.keys(empresas).length, 'documentos', n, adv.join(' | '));
  if (Object.keys(empresas).length < 150) { console.warn('[fatos] poucas empresas; arquivo anterior mantido.'); process.exitCode = 1; return; }
  const tk = Object.fromEntries(Object.entries(tickers).filter(([, c]) => empresas[c]));
  fs.writeFileSync(OUT, JSON.stringify({ versao: 1817, gerado_em: agora.toISOString(), desde, fonte: 'CVM Dados Abertos · IPE (Fato Relevante e Comunicado ao Mercado)', fonte_url: DOC, formato: '[data de entrega, F fato relevante | C comunicado, assunto, link: protocolo.sequência.versão do RAD ou o link inteiro]', advertencias: adv, tickers: tk, empresas }) + '\n');
}
if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { categoria, linkCurto, linkLongo, fatos, ordenar, MAX_EMPRESA };
