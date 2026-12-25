#!/usr/bin/env node
/* v1697 — IPOs, ofertas de ações, desdobramentos, grupamentos e bonificações.
 * Brasil: eventos em ações pela B3 Empresas Listadas; ofertas pelos dados abertos da CVM. EUA: calendários da Nasdaq.
 * Bloco que falha mantém a coleta anterior, marcada como antiga. Sem nenhum bloco novo, o arquivo não é regravado. */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const require = createRequire(import.meta.url);
const L = require('./fichas-lib.cjs');
const { ofertasAcoes, ofertasSaida } = require('./fichas-completas-br.cjs');

const SAIDA = path.resolve(process.env.IPOS_SAIDA || 'dados-publicos/ipos-eventos.json');
const B3 = 'https://sistemaswebb3-listados.b3.com.br/listedCompaniesProxy/CompanyCall/';
const CVM = 'https://dados.cvm.gov.br/dados/OFERTA/DISTRIB/DADOS/oferta_distribuicao.zip';
const NASDAQ = 'https://api.nasdaq.com/api/';
const somaDias = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
/** Pregão seguinte à data-com (pula só fim de semana; feriado não entra na conta). */
export function diaSeguinte(d) { let x = d; do x = somaDias(x, 1); while ([0, 6].includes(new Date(x + 'T12:00:00Z').getUTCDay())); return x; }
const num = (v) => { const n = Number(String(v ?? '').replace(/[^\d.-]/g, '')); return String(v ?? '').trim() && Number.isFinite(n) ? n : null; };
/** "12/18/2026" → "2026-12-18". */
export function dataUs(s) { const m = String(s || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : null; }

/** Eventos em ações da resposta suplementar. mult = quantas ações passa a ter quem tinha 1. */
export function eventosB3(sup, emissor, desde) {
  const s = Array.isArray(sup) ? sup[0] : sup, out = [];
  for (const x of s?.stockDividends || []) {
    const r = L.norm(x.label), tipo = /desdobr/.test(r) ? 'desdobramento' : /grupamento/.test(r) ? 'grupamento' : /bonifica/.test(r) ? 'bonificacao' : null;
    const cl = L.classeIsin(x.isinCode), com = L.dataIso(x.lastDatePrior), f = L.numero(x.factor);
    if (!tipo || !cl || !com || com < desde || !(f > 0)) continue;
    out.push({ tk: emissor + cl, tipo, fator: f, mult: +(tipo === 'grupamento' ? f : 1 + f / 100).toFixed(8), com, inicio: diaSeguinte(com), aprovado: L.dataIso(x.approvedOn) || null });
  }
  return out;
}
/** Ofertas da CVM com o ticker da companhia, dos últimos 12 meses. */
export function ofertasBr(lista, tickersPorCnpj, desde) {
  return lista.filter((o) => o.d >= desde).map((o) => ({ tk: (tickersPorCnpj[o.cnpj] || [])[0] || null, emissor: o.emissor, data: o.d, ipo: !!o.ipo, valor: o.valor ?? null, papel: o.ativo || null, situacao: o.situacao || null }));
}
export function iposUs(doc) {
  const d = doc?.data; if (!d || !('priced' in d || 'upcoming' in d)) throw Error('resposta sem calendário de IPO');
  const linha = (r, data, estado) => ({ tk: r.proposedTickerSymbol || null, nome: r.companyName || null, bolsa: r.proposedExchange || null, preco: r.proposedSharePrice || null, acoes: num(r.sharesOffered), valor: num(r.dollarValueOfSharesOffered), data: dataUs(data), estado });
  return [...(d.priced?.rows || []).map((r) => linha(r, r.pricedDate, 'precificado')), ...(d.upcoming?.upcomingTable?.rows || []).map((r) => linha(r, r.expectedPriceDate, 'previsto'))].filter((x) => x.data && x.nome);
}
/** "4 : 1" → 4; "1 : 10" → 0,1; "5.000%" → 1,05. */
export function multDaRazao(r) {
  let m = String(r || '').match(/^\s*([\d.]+)\s*:\s*([\d.]+)\s*$/); if (m) return +m[1] > 0 && +m[2] > 0 ? +(m[1] / m[2]).toFixed(8) : null;
  m = String(r || '').match(/^\s*([\d.]+)\s*%\s*$/); return m && +m[1] > 0 ? +(1 + m[1] / 100).toFixed(8) : null;
}
export function splitsUs(doc) {
  const rows = doc?.data?.rows; if (!Array.isArray(rows)) throw Error('resposta sem calendário de splits');
  return rows.map((r) => { const mult = multDaRazao(r.ratio), data = dataUs(r.executionDate); return { tk: r.symbol, nome: r.name || null, razao: r.ratio || null, mult, data, tipo: /%/.test(r.ratio) ? 'bonificacao' : mult < 1 ? 'grupamento' : 'desdobramento' }; }).filter((x) => x.tk && x.mult && x.data);
}
/** Junta o bloco novo com o anterior. */
export function bloco(res, ant, fonte, agora) {
  if (res.itens) return { estado: 'ok', fonte, coletado_em: res.em || agora, antigo: false, itens: res.itens };
  return { estado: 'falhou', fonte, coletado_em: ant?.coletado_em || null, antigo: !!ant?.coletado_em, erro: String(res.erro || 'falha').slice(0, 200), itens: ant?.itens || [] };
}
const tentar = async (fn) => { try { return { itens: await fn() }; } catch (e) { return { erro: e.message }; } };

/** Eventos já coletados da B3 pela rotina das fichas (terça e sexta): sem centenas de pedidos repetidos à B3. */
export function eventosDasFichas(fichas, tickers, desde) {
  const raiz = {}; for (const [t, c] of Object.entries(tickers)) raiz[c] = raiz[c] || t.slice(0, 4);
  const m = new Map();
  for (const [c, e] of Object.entries(fichas?.empresas || {})) for (const x of e.spl || []) {
    const r = L.norm(x.tipo), tipo = /desdobr/.test(r) ? 'desdobramento' : /grupamento/.test(r) ? 'grupamento' : /bonifica/.test(r) ? 'bonificacao' : null;
    if (!raiz[c] || !tipo || !x.cl || !x.com || x.com < desde || !(x.f > 0)) continue;
    const o = { tk: raiz[c] + x.cl, tipo, fator: x.f, mult: +(tipo === 'grupamento' ? x.f : 1 + x.f / 100).toFixed(8), com: x.com, inicio: diaSeguinte(x.com), aprovado: x.ap || null };
    m.set([o.tk, tipo, o.com, o.fator].join('|'), o);
  }
  return [...m.values()].sort((a, b) => a.com.localeCompare(b.com) || a.tk.localeCompare(b.tk));
}
function coletarEventosBr(tickers, hoje) {
  const f = JSON.parse(fs.readFileSync('dados-publicos/fichas-completas-br.json', 'utf8')), em = Date.parse(f.gerado_em || f.atualizado_em || '');
  if (!(Date.now() - em < 10 * 864e5)) throw Error('base das fichas com mais de 10 dias');
  if (Object.values(f.empresas || {}).filter((e) => e.spl).length < 80) throw Error('base das fichas sem os eventos em ações');
  return eventosDasFichas(f, tickers, somaDias(hoje, -365));
}
async function coletarOfertasBr(tickers, hoje) {
  const zip = await L.baixarZip(CVM), ofs = []; ofertasAcoes(zip, ofs, hoje);
  if (!ofs.length) throw Error('CVM sem nenhuma oferta de ações em 3 anos: arquivo ou colunas mudaram');
  const inv = {}; for (const [t, c] of Object.entries(tickers)) (inv[c] = inv[c] || []).push(t);
  return ofertasBr(ofertasSaida(ofs), inv, somaDias(hoje, -365));
}
/* v1724: a Nasdaq às vezes deixa o robô esperando até cair. Espera curta e mais tentativas; o que falhar volta nas outras rodadas do dia. */
const nasdaq = (u) => L.json(NASDAQ + u, { timeout: 15_000, ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36', headers: { Accept: 'application/json, text/plain, */*', 'Accept-Language': 'en-US,en;q=0.9' } }, 3);
async function coletarIposUs(hoje) {
  const [a, m] = hoje.split('-').map(Number), out = [];
  for (const k of [-2, -1, 0, 1]) out.push(...iposUs(await nasdaq('ipo/calendar?date=' + new Date(Date.UTC(a, m - 1 + k, 1)).toISOString().slice(0, 7))));
  const u = new Map(); for (const x of out) u.set([x.tk, x.nome, x.estado, x.data].join('|'), x);
  return [...u.values()].sort((x, y) => x.data.localeCompare(y.data));
}
/** A Nasdaq lista poucos dias: o que já saiu da lista fica por 60 dias. */
export function juntarSplits(novos, antigos, hoje) {
  const m = new Map(); for (const x of [...(antigos || []).filter((y) => y.data < hoje && y.data >= somaDias(hoje, -60)), ...novos]) m.set(x.tk + '|' + x.data, x);
  return [...m.values()].sort((a, b) => a.data.localeCompare(b.data) || a.tk.localeCompare(b.tk));
}

async function main() {
  const agora = new Date().toISOString(), hoje = new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10);
  let ant = {}; try { ant = JSON.parse(fs.readFileSync(SAIDA, 'utf8')); } catch { /* primeira coleta */ }
  let tickers = null; try { tickers = JSON.parse(fs.readFileSync('dados-publicos/cvm-historico.json', 'utf8')).tickers; } catch (e) { console.warn('cvm-historico:', e.message); }
  const semTk = () => { throw Error('lista de tickers (cvm-historico.json) indisponível'); };
  // Bloco que já veio hoje não é pedido de novo; rodada sem nada faltando não regrava o arquivo.
  const falta = (k) => process.env.IPOS_TUDO === '1' || !(ant[k]?.estado === 'ok' && String(ant[k].coletado_em).slice(0, 10) === agora.slice(0, 10));
  if (!['br_eventos', 'br_ofertas', 'us_ipos', 'us_splits'].some(falta)) { console.log('Tudo coletado hoje; nada a refazer.'); return; }
  const usa = (k, fn) => (falta(k) ? tentar(fn) : { itens: ant[k].itens, em: ant[k].coletado_em });
  const [ev, of, ipo, spl] = [
    await usa('br_eventos', () => (tickers ? coletarEventosBr(tickers, hoje) : semTk())),
    await usa('br_ofertas', () => (tickers ? coletarOfertasBr(tickers, hoje) : semTk())),
    await usa('us_ipos', () => coletarIposUs(hoje)),
    await usa('us_splits', async () => juntarSplits(splitsUs(await nasdaq('calendar/splits')), ant.us_splits?.itens, hoje)),
  ];
  for (const [n, r] of Object.entries({ br_eventos: ev, br_ofertas: of, us_ipos: ipo, us_splits: spl })) console.log('[ipos-eventos]', n, r.itens ? r.itens.length + ' itens' : 'FALHOU: ' + r.erro);
  if (![ev, of, ipo, spl].some((r) => r.itens)) { console.warn('Nenhum bloco coletado; arquivo anterior mantido.'); process.exitCode = 1; return; }
  const out = { versao: 1697, gerado_em: agora, br_eventos: bloco(ev, ant.br_eventos, 'B3 Empresas Listadas (atualizada terça e sexta)', agora), br_ofertas: bloco(of, ant.br_ofertas, 'CVM, ofertas de distribuição (dados abertos)', agora), us_ipos: bloco(ipo, ant.us_ipos, 'Nasdaq IPO Calendar', agora), us_splits: bloco(spl, ant.us_splits, 'Nasdaq Stock Splits Calendar', agora) };
  fs.mkdirSync(path.dirname(SAIDA), { recursive: true }); fs.writeFileSync(SAIDA, JSON.stringify(out) + '\n');
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error('Falha em IPOs e eventos:', e); process.exitCode = 1; });
