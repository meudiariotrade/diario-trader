#!/usr/bin/env node
/* v1489 — Monitor do limite diário de escritas do Cloudflare KV.
 * Lê só a API de análise da Cloudflare (GraphQL), não grava nada no KV e não chama nenhuma fonte de mercado.
 * Plano gratuito: 1000 escritas, 1000 exclusões e 1000 listagens por dia (UTC), somando todos os namespaces.
 * Avisa no Telegram (mesmo bot do Pulso) só quando passa de 80% ou 95%, uma vez por faixa a cada execução.
 */
const LIMITE = Number(process.env.KV_LIMITE_DIA || 1000);
const LIMITE_WORKERS = Number(process.env.WORKERS_LIMITE_DIA || 100000);
const FAIXAS = [0.8, 0.95];
const FAIXAS_WORKERS = [0.7, 0.85, 0.95];
const token = process.env.CLOUDFLARE_API_TOKEN, conta = process.env.CLOUDFLARE_ACCOUNT_ID;

export function resumir(grupos, limite = LIMITE) {
  const por = { write: 0, delete: 0, list: 0, read: 0 }, ns = {};
  for (const g of grupos || []) {
    const tipo = String(g?.dimensions?.actionType || '').toLowerCase();
    const n = Number(g?.sum?.requests || 0);
    if (tipo in por) por[tipo] += n;
    if (tipo === 'write') { const id = g?.dimensions?.namespaceId || '?'; ns[id] = (ns[id] || 0) + n; }
  }
  const uso = Math.max(por.write, por.delete, por.list) / limite;
  const faixa = FAIXAS.filter((f) => uso >= f).pop() || 0;
  return { ...por, limite, uso, faixa, porNamespace: Object.entries(ns).sort((a, b) => b[1] - a[1]) };
}

export function texto(r, data) {
  const pct = (v) => Math.round(v * 100) + '%';
  const top = r.porNamespace.slice(0, 3).map(([id, n]) => `${id.slice(0, 8)}: ${n}`).join(' · ');
  return `KV Cloudflare ${data} (UTC): ${r.write} escritas de ${r.limite} (${pct(r.write / r.limite)}), ${r.delete} exclusões, ${r.list} listagens.` + (top ? ` Maiores: ${top}.` : '');
}

export function resumirWorkers(grupos, limite = LIMITE_WORKERS) {
  const por = {};
  let requests = 0, subrequests = 0, errors = 0;
  for (const g of grupos || []) {
    const nome = String(g?.dimensions?.scriptName || 'desconhecido');
    const req = Number(g?.sum?.requests || 0);
    const sub = Number(g?.sum?.subrequests || 0);
    const err = Number(g?.sum?.errors || 0);
    requests += req; subrequests += sub; errors += err;
    if (!por[nome]) por[nome] = { requests: 0, subrequests: 0, errors: 0 };
    por[nome].requests += req; por[nome].subrequests += sub; por[nome].errors += err;
  }
  const uso = limite > 0 ? requests / limite : 0;
  const faixa = FAIXAS_WORKERS.filter((f) => uso >= f).pop() || 0;
  const porWorker = Object.entries(por)
    .map(([scriptName, v]) => ({ scriptName, ...v }))
    .sort((a, b) => b.requests - a.requests);
  return { requests, subrequests, errors, limite, uso, faixa, porWorker };
}

export function textoWorkers(w, data) {
  const pct = (v) => Math.round(v * 100) + '%';
  const top = w.porWorker.slice(0, 5).map((x) => `${x.scriptName}: ${x.requests}`).join(' · ');
  return `Workers Cloudflare ${data} (UTC): ${w.requests} de ${w.limite} req (${pct(w.uso)}), ${w.subrequests} subreq, ${w.errors} erros.` + (top ? ` Por Worker: ${top}.` : '');
}

async function graphql(query, variables) {
  const r = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(20000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.errors?.length) throw new Error('GraphQL ' + r.status + ': ' + (j.errors?.map((e) => e.message).join('; ') || 'sem resposta'));
  return j?.data?.viewer?.accounts?.[0] || {};
}

async function consultar(data) {
  const query = `query($acc:String!,$d:Date!){viewer{accounts(filter:{accountTag:$acc}){kvOperationsAdaptiveGroups(limit:1000,filter:{date:$d}){sum{requests} dimensions{actionType namespaceId}}}}}`;
  const acc = await graphql(query, { acc: conta, d: data });
  return acc.kvOperationsAdaptiveGroups || [];
}

async function consultarWorkers(data) {
  const query = `query($acc:String!,$d:Date!){viewer{accounts(filter:{accountTag:$acc}){workersInvocationsAdaptive(limit:1000,filter:{date:$d}){sum{requests subrequests errors} dimensions{scriptName}}}}}`;
  const acc = await graphql(query, { acc: conta, d: data });
  return acc.workersInvocationsAdaptive || [];
}

async function avisar(msg) {
  const t = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_CHAT_ID;
  if (!t || !chat) return false;
  const r = await fetch(`https://api.telegram.org/bot${t}/sendMessage`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: chat, text: msg, disable_web_page_preview: true }), signal: AbortSignal.timeout(15000),
  }).catch(() => null);
  return !!r?.ok;
}

async function main() {
  const data = new Date().toISOString().slice(0, 10);
  if (!token || !conta) { console.log('Sem CLOUDFLARE_API_TOKEN/ACCOUNT_ID: monitor não executado.'); return; }
  const fs = process.env.GITHUB_STEP_SUMMARY ? await import('node:fs') : null;

  try {
    const r = resumir(await consultar(data));
    const msg = texto(r, data);
    console.log(msg);
    if (fs) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Escritas no KV\n\n${msg}\n\nUso da cota: ${Math.round(r.uso * 100)}%\n\n`);
    if (r.faixa) {
      const ok = await avisar(`⚠️ ${msg} Passou de ${Math.round(r.faixa * 100)}% da cota diária.`);
      console.log(ok ? 'Aviso KV enviado no Telegram.' : 'Aviso KV não enviado (Telegram indisponível).');
    }
  } catch (e) {
    console.log('Não consegui ler a análise do KV (o token pode não ter permissão de Analytics): ' + e.message);
  }

  try {
    const w = resumirWorkers(await consultarWorkers(data));
    const msgW = textoWorkers(w, data);
    console.log(msgW);
    if (fs) {
      const linhas = w.porWorker.map((x) => `| \`${x.scriptName}\` | ${x.requests} | ${x.subrequests} | ${x.errors} |`).join('\n');
      fs.appendFileSync(
        process.env.GITHUB_STEP_SUMMARY,
        `### Requisições por Worker Cloudflare (v1827)\n\n${msgW}\n\n` +
        (linhas ? `| Worker | Requisições | Subrequisições | Erros |\n|---|---:|---:|---:|\n${linhas}\n\n` : ''),
      );
    }
    if (w.faixa) {
      const ok = await avisar(`⚠️ ${msgW} Passou de ${Math.round(w.faixa * 100)}% da cota diária de Workers.`);
      console.log(ok ? 'Aviso Workers enviado no Telegram.' : 'Aviso Workers não enviado (Telegram indisponível).');
    }
  } catch (e) {
    console.log('Não consegui ler a análise de Workers (o token pode não ter permissão de Analytics): ' + e.message);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main();
