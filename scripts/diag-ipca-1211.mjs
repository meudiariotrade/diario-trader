// Diagnóstico somente leitura (GET): por que o resultado do IPCA de 11/12/2026 não foi ao Telegram.
const W = 'https://diario-trader.lucianosilva43567.workers.dev';
const j = async (u, h = {}) => { const r = await fetch(u, { headers: h }); const t = await r.text(); try { return { s: r.status, j: JSON.parse(t) }; } catch { return { s: r.status, t: t.slice(0, 300) }; } };
const hoje = (s) => String(s || '').startsWith('2026-12-11');
(async () => {
  const ag = await j(W + '/v1/agenda?semana=0');
  console.log('agenda status', ag.s, 'eventos', (ag.j?.eventos || []).length);
  for (const e of (ag.j?.eventos || []).filter((e) => e.p === 'BR' && hoje(new Date(e.em).toISOString()))) console.log('AG', JSON.stringify({ id: e.id, t: e.t, orig: e.orig, em: e.em, imp: e.imp, rotina: e.rotina, extra: e.extra, ant: e.ant, proj: e.proj, atual: e.atual }));
  const ds = await j(W + '/v1/dados-saiu');
  console.log('dados-saiu status', ds.s, 'itens', (ds.j?.itens || []).length);
  for (const r of (ds.j?.itens || []).slice(0, 8)) console.log('DS', JSON.stringify({ id: r.id, p: r.p, t: r.t, em: r.em, atual: r.atual, proj: r.proj, tg: r.schwartz20?.status?.telegram, erro: r.erroEnvio }));
  const de = '2026-12-11T10:00:00Z', ate = '2026-12-11T14:00:00Z';
  const tv = await j(`https://economic-calendar.tradingview.com/events?from=${de}&to=${ate}&countries=BR`, { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json', Origin: 'https://www.tradingview.com', Referer: 'https://www.tradingview.com/' });
  console.log('tradingview status', tv.s);
  for (const r of (tv.j?.result || [])) console.log('TV', JSON.stringify({ id: r.id, title: r.title, date: r.date, actual: r.actual, forecast: r.forecast, previous: r.previous, importance: r.importance }));
  const h = await j(W + '/v1/telegram/jornal/historico');
  console.log('jornal historico', h.s, JSON.stringify((h.j?.envios || []).slice(0, 3)));
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
