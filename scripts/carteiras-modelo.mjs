#!/usr/bin/env node
/* v1703 — Escolhas do app: roda todo dia útil depois do fechamento de Nova York.
 * 1) mede as carteiras com o fechamento do dia (proventos incluídos); 2) no primeiro dia de cada mês, ou quando a regra muda, escolhe de novo.
 * A escolha entra pelo fechamento do pregão SEGUINTE, nunca pelo preço do dia em que foi decidida. O que já foi gravado não muda.
 * Grava dados-publicos/carteiras-modelo.json. */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url), C = req('../src/shared/carteiras-modelo-v1703.js');
const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), SAIDA = path.join(RAIZ, 'dados-publicos', 'carteiras-modelo.json');
export const CUSTO = { BR: 0.002, US: 0.001 }, MERCADO = { BR: '^BVSP', US: 'SPY' };
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36', espera = (ms) => new Promise((r) => setTimeout(r, ms)), r4 = (x) => Math.round(x * 1e4) / 1e4, r2 = (x) => Math.round(x * 100) / 100;
const media = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
/** Yahoo → { dia: [fechamento, fechamento com proventos] }. Só pregão encerrado (até `ate`). */
export function lerDiario(j, ate) { const r = j?.chart?.result?.[0], ts = r?.timestamp || [], c = r?.indicators?.quote?.[0]?.close || [], a = r?.indicators?.adjclose?.[0]?.adjclose || [], fuso = r?.meta?.gmtoffset || 0, o = {}; ts.forEach((t, i) => { const d = new Date((t + fuso) * 1000).toISOString().slice(0, 10); if (c[i] > 0 && d <= ate) o[d] = [c[i], a[i] > 0 ? a[i] : c[i]]; }); return o; }
async function baixar(sym, ate) { for (let t = 0; t < 3; t++) { for (const h of ['query1', 'query2']) try { const r = await fetch(`https://${h}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=3mo&interval=1d&events=div,split`, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(20000) }); if (r.status === 404) return null; if (r.ok) return lerDiario(await r.json(), ate); } catch { /* outro endereço */ } await espera(900 * (t + 1)); } return null; }
const simb = (tk, mk) => (mk === 'BR' ? tk + '.SA' : tk.replace('.', '-'));

/** Quanto a posição rendeu entre dois pregões, com proventos. Sem preço no dia, usa o último conhecido. */
export function fator(serie, de, ate) { if (!serie) return null; const ds = Object.keys(serie).sort(), em = (d) => { let v = null; for (const k of ds) { if (k > d) break; v = serie[k][1]; } return v; }, a = em(de), b = em(ate); return a > 0 && b > 0 ? b / a : null; }
/** Uma carteira, um pregão. e: estado anterior ou null. Não altera nada que já esteja em hist. */
export function passo(e, { R, dia, series, mercado, cdiDia, rows, universo, decidir, decEm = dia }) {
  const c = e ? structuredClone(e) : { id: R.id, regras: C.REGRAS_VERSAO, pos: [], fechadas: [], trocas: [], hist: [], pend: null, uni: null }, ult = c.hist.at(-1)?.[0] || null;
  if (!ult || dia > ult) {
    let cota = c.hist.at(-1)?.[1] ?? 100, mer = c.hist.at(-1)?.[2] ?? 100, uni = c.hist.at(-1)?.[3] ?? 100, cdi = c.hist.at(-1)?.[4] ?? 100;
    if (c.pos.length) {
      const fs_ = c.pos.map((p) => { const f = fator(series[p.tk], c.d0, dia); if (f) { p.ret = r2((p.f * f - 1) * 100); const s = series[p.tk]; p.px = s[Object.keys(s).filter((d) => d <= dia).sort().at(-1)]?.[0] ?? p.px; } const m = fator(mercado, c.d0, dia); if (m) p.ref = r2((p.m * m - 1) * 100); p.n++; return f || 1; });
      cota = r4(c.base * media(fs_)); const m = fator(mercado, ult, dia); if (m) mer = r4(mer * m); cdi = r4(cdi * (1 + (cdiDia || 0) / 100));
      const u = (c.uni?.tks || []).map((t) => fator(series[t], c.d0, dia)).filter((x) => x > 0); if (u.length > 20) uni = r4(c.uni.base * media(u));
    }
    /* A escolha pendente entra neste fechamento. */
    if (c.pend && c.pend.dec < dia) {
      const novo = c.pend.pos.filter((p) => series[p.tk] && fator(series[p.tk], dia, dia)), velhos = new Map(c.pos.map((p) => [p.tk, p])), ns = new Set(novo.map((p) => p.tk)), entrou = novo.filter((p) => !velhos.has(p.tk)).map((p) => p.tk), saiu = c.pos.filter((p) => !ns.has(p.tk)).map((p) => p.tk);
      if (novo.length >= 5) {
        for (const p of c.pos) if (!ns.has(p.tk)) c.fechadas.push({ tk: p.tk, em: p.em, sai: dia, ret: p.ret, ref: p.ref, n: p.n });
        c.pos = novo.map((p) => { const v = velhos.get(p.tk), s = series[p.tk], px = s[Object.keys(s).filter((d) => d <= dia).sort().at(-1)][0]; return v ? { ...v, px, pq: p.pq, f: 1 + (v.ret || 0) / 100, m: 1 + (v.ref || 0) / 100 } : { ...p, em: dia, pe: px, px, ret: 0, ref: 0, n: 0, f: 1, m: 1 }; });
        const giro = (entrou.length + saiu.length) / Math.max(1, c.pos.length); if (c.hist.length) cota = r4(cota * (1 - CUSTO[R.mk] * Math.min(2, giro)));
        c.base = cota; c.d0 = dia; c.uni = { base: uni, tks: c.pend.uni }; c.trocas.push({ d: dia, entrou, saiu }); c.regras = c.pend.regras; c.pend = null;
      }
    }
    if (c.pos.length) c.hist.push([dia, cota, mer, uni, cdi]);
  }
  if (decidir && !c.pend) { const L = C.escolher(R, rows, c.pos.map((p) => p.tk)); c.pend = { dec: decEm > dia ? decEm : dia, regras: C.REGRAS_VERSAO, pos: L.map((x) => ({ tk: x.tk, emp: x.emp.slice(0, 60), setor: x.setor, pq: C.porque(R, x) })), uni: universo }; }
  c.fechadas = c.fechadas.slice(-400); return c;
}
/** Hora de escolher de novo: carteira nova, mês novo ou regra nova. */
export const precisa = (c, dia) => !c || (!c.pend && (!c.trocas.length || c.regras !== C.REGRAS_VERSAO || c.trocas.at(-1).d.slice(0, 7) < dia.slice(0, 7) && (c.dec || '') < dia.slice(0, 7)));

/** Escolha feita com regra antiga que ainda não entrou em pregão nenhum: refaz, porque não há resultado a preservar. */
export const naoEstreou = (c) => !!c && !c.hist?.length && !c.pos?.length && !!c.pend && (c.pend.regras !== C.REGRAS_VERSAO || !!process.env.REFAZER_ESTREIA);

async function main() {
  const dir = process.env.SCREENERS_DIR || '/tmp/screeners', linhas = (m) => { const j = JSON.parse(fs.readFileSync(path.join(dir, m + '.json'), 'utf8')); return j.universe_rows || j.rows || []; };
  let est = { carteiras: {} }; try { est = JSON.parse(fs.readFileSync(SAIDA, 'utf8')); } catch { /* primeira rodada */ }
  const agora = new Date(), hoje = new Date(agora - 3 * 36e5).toISOString().slice(0, 10), horaBR = new Date(agora - 3 * 36e5).getUTCHours(), ate = horaBR >= 18 || process.env.CARTEIRAS_HOJE ? hoje : new Date(Date.parse(hoje) - 864e5).toISOString().slice(0, 10);
  let selic = null; try { selic = JSON.parse(fs.readFileSync(path.join(RAIZ, 'dados-publicos', 'macro-fiscal.json'), 'utf8')).brasil.selic_meta.valor; } catch { /* sem CDI */ } const cdiDia = selic ? (Math.pow(1 + (selic - 0.1) / 100, 1 / 252) - 1) * 100 : 0;
  for (const mk of ['BR', 'US']) {
    const rows = linhas(mk), universo = C.elegiveis(rows, mk).map((x) => x.tk), regras = C.REGRAS.filter((r) => r.mk === mk), precisos = new Set(universo); for (const R of regras) for (const p of [...(est.carteiras[R.id]?.pos || []), ...(est.carteiras[R.id]?.pend?.pos || [])]) precisos.add(p.tk); for (const R of regras) for (const t of est.carteiras[R.id]?.uni?.tks || []) precisos.add(t);
    const mercado = await baixar(MERCADO[mk], ate); if (!mercado || !Object.keys(mercado).length) { console.warn('AVISO: sem índice', mk); continue; }
    const fila = [...precisos], series = {}; let i = 0; await Promise.all(Array.from({ length: 6 }, async () => { while (i < fila.length) { const t = fila[i++], s = await baixar(simb(t, mk), ate); if (s && Object.keys(s).length) series[t] = s; } }));
    console.log(mk, 'preços', Object.keys(series).length, 'de', fila.length); if (Object.keys(series).length < fila.length * 0.7) { console.warn('AVISO: poucos preços', mk, '— nada gravado'); continue; }
    const pregoes = Object.keys(mercado).sort();
    for (const R of regras) {
      let c = est.carteiras[R.id] || null; if (naoEstreou(c)) c = null; const ult = c?.hist?.at(-1)?.[0] || c?.pend?.dec || null, dias = ult ? pregoes.filter((d) => d > ult) : [pregoes.at(-1)];
      /* A fonte pode estar um pregão atrasada: a escolha vale do dia em que foi feita (ate), nunca antes. */
      for (const dia of dias.length ? dias : []) { const fim = dia === pregoes.at(-1), dec = fim && precisa(c, dia); c = passo(c, { R, dia, series, mercado, cdiDia, rows, universo, decidir: dec, decEm: ate }); if (dec && c.pend) c.dec = dia.slice(0, 7); }
      est.carteiras[R.id] = c; const p = C.placar(c); console.log(R.id, c.pend ? 'entra no próximo pregão: ' + c.pend.pos.map((x) => x.tk).join(' ') : c.pos.map((x) => x.tk + ' ' + x.ret + '%').join(' '), p.pregoes ? `carteira ${p.ret}% mercado ${p.mercado}% média ${p.media}%` : '');
    }
  }
  if (Object.keys(est.carteiras).length < C.REGRAS.length) throw Error('Faltou carteira; arquivo anterior mantido');
  fs.writeFileSync(SAIDA, JSON.stringify({ versao: 1703, atualizado_em: agora.toISOString(), custo_pct: { BR: CUSTO.BR * 100, US: CUSTO.US * 100 }, carteiras: est.carteiras }) + '\n');
}
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) main().catch((e) => { console.error('Falha nas carteiras-modelo:', e); process.exitCode = 1; });
