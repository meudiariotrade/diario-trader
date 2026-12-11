#!/usr/bin/env node
/**
 * v1473 — Conferência da Biblioteca histórica do Terminal com dado real (roda no GitHub Actions, informativo).
 *  1. Sazonalidade: histórico máximo do Yahoo por ativo, anos reais, janelas 5/10/15/20 e o mês atual.
 *  2. Conferência manual: retornos mensais recalculados à mão a partir dos fechamentos brutos.
 *  3. Fonte independente: arquivo oficial COTAHIST da B3 (preço sem ajuste). Meses sem desdobramento
 *     ou grupamento têm de dar o mesmo retorno do Yahoo.
 *  4. Volatilidade por horário: velas de 1 h do Ibovespa e do dólar, com o salto da abertura separado.
 *  5. Datas do payroll no arquivo oficial do BLS e decisões no feed oficial do Copom.
 * Só lê fontes públicas; não grava nada em lugar nenhum.
 */
import { execSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { simbolo, montar, yahooMax, hojeBR } from '../cloudflare/diario-noticias/sazonalidade-v1473.mjs';
import { lerTituloCopom, FEED_COPOM } from '../cloudflare/diario-noticias/juros-decisoes-v1456.mjs';
import { datasPayrollOficiais, reunioesPassadas } from '../cloudflare/diario-noticias/biblioteca-eventos-v1473.mjs';

const require = createRequire(import.meta.url);
const MO = require('../src/market/sazonalidade-motor.js');
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';
const agora = Date.now(), hoje = hojeBR(agora);
const pct = (v, c = 2) => (v == null ? '—' : (v * 100).toFixed(c) + '%');
const sec = (t) => console.log('\n==== ' + t + ' ====');
const corpos = {};

sec('1. Sazonalidade com o histórico máximo');
const ATIVOS = ['IBOV', 'VALE3', 'PETR4', 'ITUB4', 'BBAS3', 'BBDC4', 'WEGE3', 'ABEV3', 'MGLU3', 'B3SA3', 'USDBRL', 'US10Y', 'SPX'];
for (const tk of ATIVOS) {
  try {
    const s = simbolo(tk);
    const body = montar(await yahooMax(s.y, fetch, agora), s, { agora, hoje });
    corpos[tk] = body;
    const cob = MO.cobertura(body, 'rp');
    console.log(`${tk} (${s.y}): 1º pregão ${body.primeiroPregao} · ${body.pregoes} pregões · ${body.mesesValidos} meses válidos = ${body.anosComDados} anos · lacunas ${body.lacunas.length}${body.lacunas.length ? ' (' + body.lacunas.slice(0, 6).join(', ') + ')' : ''} · desdobramentos ${body.eventos?.desdobramentos?.length ?? 0} · proventos ${body.eventos?.proventos ?? 0} · total ${body.totalDisponivel ? 'sim' : 'não'} · parado ${body.paradoEm || 'não'}`);
    console.log(`   cobertura ${cob.de} a ${cob.ate}; parcial ${body.parcial ? body.parcial.mes + ' até ' + body.parcial.ate + ' = ' + (body.unidade === 'pb' ? body.parcial.rp.toFixed(1) + ' pb' : pct(body.parcial.rp)) : '—'}`);
    for (const a of body.avisos.slice(0, 5)) console.log('   aviso: ' + a.tipo + ' — ' + a.texto);
    const mes = +hoje.slice(5, 7);
    const linha = (anos) => { const t = MO.tabela(body, { serie: 'rp', anos, hoje }); const l = t.linhas[mes - 1]; return `${anos}: n=${l.n} média ${MO.fmt(l.media, t.unidade)} mediana ${MO.fmt(l.mediana, t.unidade)} alta ${l.pctPos == null ? '—' : l.pctPos.toFixed(0) + '%'}${t.insuficiente ? ' (janela maior que o histórico)' : ''}`; };
    console.log('   ' + MO.MESES_LONGO[mes - 1] + ' por janela → ' + [5, 10, 15, 20, 'max'].map(linha).join(' | '));
  } catch (e) { console.log(`${tk}: ERRO ${e.message}`); }
}

sec('2. Conferência manual (fechamentos brutos, sem o módulo)');
for (const tk of ['VALE3', 'IBOV']) {
  try {
    const j = await yahooMax(simbolo(tk).y, fetch, agora);
    const r = j.chart.result[0], off = r.meta?.gmtoffset ?? -10800, ts = r.timestamp, c = r.indicators.quote[0].close;
    const ult = new Map();
    ts.forEach((t, i) => { if (c[i] > 0) { const d = new Date((t + off) * 1000).toISOString().slice(0, 10); ult.set(d.slice(0, 7), [d, c[i]]); } });
    const ks = [...ult.keys()].sort(), body = corpos[tk];
    for (const ym of ks.slice(-5, -1)) {
      const i = ks.indexOf(ym), [d0, c0] = ult.get(ks[i - 1]), [d1, c1] = ult.get(ym);
      const doModulo = body?.meses.find((f) => f[0] === ym)?.[1];
      console.log(`${tk} ${ym}: ${d1} ${c1} ÷ ${d0} ${c0} − 1 = ${pct(c1 / c0 - 1, 4)} · módulo ${pct(doModulo, 4)} · ${doModulo != null && Math.abs(doModulo - (c1 / c0 - 1)) < 1e-9 ? 'IGUAL' : 'DIFERENTE'}`);
    }
  } catch (e) { console.log(`${tk}: ERRO ${e.message}`); }
}

sec('3. Fonte independente: COTAHIST oficial da B3 (preço sem ajuste)');
const ACOES = ['VALE3', 'PETR4', 'ITUB4', 'BBAS3', 'BBDC4', 'WEGE3'];
const dir = mkdtempSync(join(tmpdir(), 'cotahist-'));
const fechB3 = {};
for (const ano of [2008, 2012, 2016, 2020, 2024, Number(hoje.slice(0, 4)) - 1]) {
  try {
    const url = `https://bvmf.bmfbovespa.com.br/InstDados/SerHist/COTAHIST_A${ano}.ZIP`;
    const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(90000) });
    if (!r.ok) { console.log(`${ano}: HTTP ${r.status}`); continue; }
    const f = join(dir, `${ano}.zip`);
    writeFileSync(f, Buffer.from(await r.arrayBuffer()));
    const re = `^01[0-9]{8}02(${ACOES.join('|')}) {7}010`;
    const linhas = execSync(`unzip -p ${f} | grep -aE '${re}' || true`, { maxBuffer: 64 * 1024 * 1024 }).toString().split('\n').filter(Boolean);
    for (const l of linhas) {
      const d = `${l.slice(2, 6)}-${l.slice(6, 8)}-${l.slice(8, 10)}`, tk = l.slice(12, 24).trim(), preult = Number(l.slice(108, 121)) / 100;
      const m = (fechB3[tk] ||= new Map()), ym = d.slice(0, 7), atual = m.get(ym);
      if (!atual || atual[0] < d) m.set(ym, [d, preult]);
    }
    console.log(`${ano}: ${linhas.length} pregões lidos`);
  } catch (e) { console.log(`${ano}: ERRO ${e.message}`); }
}
for (const tk of ACOES) {
  const m = fechB3[tk], body = corpos[tk];
  if (!m || !body) { console.log(`${tk}: sem dados para comparar`); continue; }
  const ks = [...m.keys()].sort(), splits = new Set((body.eventos?.desdobramentos || []).map((x) => String(x.d || x.data || x[0] || '').slice(0, 7)));
  let iguais = 0, total = 0; const dif = [];
  for (let i = 1; i < ks.length; i++) {
    const a = ks[i - 1], b = ks[i];
    if (Number(b.slice(0, 4)) * 12 + Number(b.slice(5, 7)) - (Number(a.slice(0, 4)) * 12 + Number(a.slice(5, 7))) !== 1) continue;
    const rB3 = m.get(b)[1] / m.get(a)[1] - 1, f = body.meses.find((x) => x[0] === b);
    if (!f || f[1] == null) continue;
    total++;
    const diff = Math.abs(f[1] - rB3) * 100;
    if (diff < 0.05) iguais++; else dif.push(`${b} B3 ${pct(rB3)} × Yahoo ${pct(f[1])}${splits.has(b) ? ' (mês de desdobramento/grupamento)' : ''}`);
  }
  console.log(`${tk}: ${iguais} de ${total} meses iguais (diferença < 0,05 p.p.)${dif.length ? '; diferentes: ' + dif.slice(0, 8).join(' · ') : ''}`);
}
try {
  const r = await fetch('https://stooq.com/q/d/l/?s=%5Ebvp&i=m', { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) });
  const t = r.ok ? await r.text() : '';
  const L = t.split('\n').slice(1).map((x) => x.split(',')).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x[0]) && +x[4] > 0);
  const body = corpos.IBOV;
  if (L.length > 24 && body) {
    let iguais = 0, total = 0; const dif = [];
    for (let i = 1; i < L.length; i++) {
      const ym = L[i][0].slice(0, 7), f = body.meses.find((x) => x[0] === ym); if (!f || f[1] == null || ym >= hoje.slice(0, 7)) continue;
      const rS = +L[i][4] / +L[i - 1][4] - 1; total++;
      if (Math.abs(rS - f[1]) * 100 < 0.05) iguais++; else dif.push(`${ym} stooq ${pct(rS)} × Yahoo ${pct(f[1])}`);
    }
    console.log(`IBOV × stooq: ${iguais} de ${total} meses iguais${dif.length ? '; diferentes: ' + dif.slice(0, 10).join(' · ') : ''}`);
  } else console.log('IBOV × stooq: sem dados (HTTP ' + r.status + ')');
} catch (e) { console.log('IBOV × stooq: ERRO ' + e.message); }

sec('4. Volatilidade por horário (velas de 1 h, 1 ano)');
const BH = require('../src/market/biblioteca-historica.js');
const WORKER = 'https://diario-trader.lucianosilva43567.workers.dev';
async function velasHora(tk, sym) {
  // 1º: a mesma fonte do app (rota pública do Worker). 2º: Yahoo direto, com nova tentativa se limitar.
  try {
    const r = await fetch(`${WORKER}/v1/candles?ativo=${tk}&intervalo=60m1a`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) });
    const j = r.ok ? await r.json() : null;
    if (j?.candles?.length) return { velas: j.candles, fonte: 'Worker /v1/candles (' + (j.fonte || 'Yahoo') + ')' };
    console.log(`${tk}: Worker HTTP ${r.status}, sem velas`);
  } catch (e) { console.log(`${tk}: Worker ERRO ${e.message}`); }
  for (const [host, espera] of [['query2', 0], ['query1', 20000], ['query2', 40000]]) {
    if (espera) await new Promise((ok) => setTimeout(ok, espera));
    const r = await fetch(`https://${host}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=1y&interval=60m&includePrePost=false`, { headers: { 'User-Agent': UA } });
    if (r.status === 429) { console.log(`${tk}: Yahoo ${host} limitou (429)`); continue; }
    const j = await r.json(), x = j.chart.result[0], q = x.indicators.quote[0];
    return { velas: x.timestamp.map((t, i) => [t * 1000, q.open[i], q.high[i], q.low[i], q.close[i], q.volume?.[i] ?? null]), fonte: 'Yahoo ' + host };
  }
  throw new Error('sem velas de 1 h');
}
for (const [tk, sym] of [['IBOV', '^BVSP'], ['USDBRL', 'BRL=X']]) {
  try {
    const { velas, fonte } = await velasHora(tk, sym);
    const v = BH.volHora(velas, tk);
    const ab = v.abertura || {};
    console.log(`${tk} (${fonte}): ${velas.length} velas, ${v.dias} dias úteis de ${v.de} a ${v.ate}`);
    console.log(`   abertura: salto médio ${ab.media != null ? ab.media.toFixed(3) + '%' : '—'} · 1ª vela abre no fechamento anterior em ${ab.mesmoFechamento ?? '—'} de ${ab.n ?? '—'} dias · 1ª hora inclui o salto: ${ab.primeiraHoraIncluiSalto ? 'sim' : 'não'}`);
    for (const h of v.horas) console.log(`   ${String(h.h).padStart(2, '0')}h: média ${h.media.toFixed(3)}% · mediana ${h.mediana.toFixed(3)}% · n ${h.n}`);
  } catch (e) { console.log(`${tk}: ERRO ${e.message}`); }
}

sec('5. Datas oficiais: payroll (BLS) e decisões do Copom (BCB)');
try {
  const r = await fetch('https://www.bls.gov/bls/news-release/empsit.htm', { headers: { 'User-Agent': UA, Accept: 'text/html' }, signal: AbortSignal.timeout(20000) });
  const t = r.ok ? await r.text() : '';
  const bls = [...new Set([...t.matchAll(/empsit_(\d{2})(\d{2})(\d{4})\.htm/g)].map((m) => `${m[3]}-${m[1]}-${m[2]}`))].filter((d) => d >= '2016-01-01').sort();
  console.log(`BLS: HTTP ${r.status}, ${bls.length} divulgações desde 2016`);
  if (bls.length) {
    const nossas = datasPayrollOficiais().filter((d) => d >= '2016-01-01' && d <= hoje), sb = new Set(bls), sn = new Set(nossas);
    console.log('   no BLS e fora da lista do app: ' + (bls.filter((d) => !sn.has(d)).join(', ') || 'nenhuma'));
    console.log('   na lista do app e fora do BLS: ' + (nossas.filter((d) => !sb.has(d)).join(', ') || 'nenhuma'));
    console.log('   lista do BLS: ' + bls.join(','));
  }
} catch (e) { console.log('BLS: ERRO ' + e.message); }
try {
  const r = await fetch(FEED_COPOM, { headers: { 'User-Agent': UA, Accept: 'application/atom+xml, application/xml' }, signal: AbortSignal.timeout(20000) });
  const t = r.ok ? await r.text() : '';
  const lidas = String(t).split(/<entry[\s>]/i).slice(1).map((e) => ({ t: (/<title[^>]*>([\s\S]*?)<\/title>/i.exec(e) || [])[1], d: ((/<updated>([^<]+)<\/updated>/i.exec(e) || [])[1] || '').slice(0, 10) })).map((x) => ({ ...x, dec: lerTituloCopom(x.t) })).filter((x) => x.dec);
  console.log(`Feed do Copom: HTTP ${r.status}, ${lidas.length} decisões: ` + lidas.map((x) => `${x.d} ${x.dec.acao} ${x.dec.taxa}`).join(' · '));
  const passadas = reunioesPassadas(agora).copom.slice(-4);
  console.log('   últimas reuniões no calendário do app: ' + passadas.join(', '));
} catch (e) { console.log('Feed do Copom: ERRO ' + e.message); }
console.log('\nConferência concluída em ' + new Date().toISOString());
