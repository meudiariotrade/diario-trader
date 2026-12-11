// v1451/v1485 — Conferência do Telegram do Jornal do Pregão 2.0 na rota publicada.
// 1. status: bot configurado e tipo do chat (sem expor id nem token);
// 2. envio sem o login do dono é recusado com 401 (nada vai ao Telegram), automático ou manual;
// 3. histórico responde e não contém token.
// Desde a v1485 a conferência não envia nada ao grupo: só o dono, logado no app, envia.
const BASE = 'https://diario-trader.lucianosilva43567.workers.dev/v1/telegram/jornal';
const j = async (r) => { const t = await r.text(); let c; try { c = JSON.parse(t); } catch { c = { bruto: t.slice(0, 200) }; } return { status: r.status, ...c }; };
const post = (corpo) => fetch(BASE + '/enviar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }).then(j);

(async () => {
  const st = await fetch(BASE + '/status').then(j);
  console.log('status', JSON.stringify(st));
  if (!st.ok) throw Error('rota de status indisponível');
  if (JSON.stringify(st).match(/bot\d+:|\d{6,}:/)) throw Error('status expôs credencial');

  const resumo = { manchete: { titulo: 'Conferência automática da publicação', porque: 'Não deve ser enviada.' }, economia: [], empresas: [], internacional: [], agenda: [], riscos: [] };
  for (const origem of ['auto', 'manual']) {
    const r = await post({ edicao: { id: 'jr-conferencia-' + origem, dia: '2026-12-11', periodo: 'manha' }, modo: 'resumo', origem, validacao: { status: 'aprovada', pendencias: 0 }, resumo });
    console.log('envio sem login (' + origem + ')', JSON.stringify(r));
    if (r.status !== 401 || r.ok || (r.enviados || []).length) throw Error('envio sem login não foi recusado (' + origem + ')');
  }

  const h = await fetch(BASE + '/historico').then(j);
  console.log('histórico', (h.envios || []).length, 'registros; último:', JSON.stringify((h.envios || [])[0] || null));
  if (!h.ok || JSON.stringify(h).match(/bot\d+:|api\.telegram\.org\/bot/)) throw Error('histórico indisponível ou expôs credencial');
})().catch((e) => { console.error(e.message || e); process.exitCode = 1; });
