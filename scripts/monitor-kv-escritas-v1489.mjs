#!/usr/bin/env node
/* v1489 — Monitor do limite diário de escritas do Cloudflare KV.
 * Lê só a API de análise da Cloudflare (GraphQL), não grava nada no KV e não chama nenhuma fonte de mercado.
 * Plano gratuito: 1000 escritas, 1000 exclusões e 1000 listagens por dia (UTC), somando todos os namespaces.
 * Avisa no Telegram (mesmo bot do Pulso) só quando passa de 80% ou 95%, uma vez por faixa a cada execução.
 */
const LIMITE = Number(process.env.KV_LIMITE_DIA || 1000);
const FAIXAS = [0.8, 0.95];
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

async function consultar(data) {
  const query = `query($acc:String!,$d:Date!){viewer{accounts(filter:{accountTag:$acc}){kvOperationsAdaptiveGroups(limit:1000,filter:{date:$d}){sum{requests} dimensions{actionType namespaceId}}}}}`;
  const r = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables: { acc: conta, d: data } }), signal: AbortSignal.timeout(20000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.errors?.length) throw new Error('GraphQL ' + r.status + ': ' + (j.errors?.map((e) => e.message).join('; ') || 'sem resposta'));
  return j?.data?.viewer?.accounts?.[0]?.kvOperationsAdaptiveGroups || [];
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
  let r;
  try { r = resumir(await consultar(data)); }
  catch (e) { console.log('Não consegui ler a análise do KV (o token pode não ter permissão de Analytics): ' + e.message); return; }
  const msg = texto(r, data);
  console.log(msg);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const fs = await import('node:fs');
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Escritas no KV\n\n${msg}\n\nUso da cota: ${Math.round(r.uso * 100)}%\n`);
  }
  if (r.faixa) {
    const ok = await avisar(`⚠️ ${msg} Passou de ${Math.round(r.faixa * 100)}% da cota diária.`);
    console.log(ok ? 'Aviso enviado no Telegram.' : 'Aviso não enviado (Telegram indisponível).');
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main();
