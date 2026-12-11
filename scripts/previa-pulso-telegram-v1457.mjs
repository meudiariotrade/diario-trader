// v1457 — Prévia do card do Pulso no Telegram na rota publicada. NÃO envia nada ao Telegram.
// 1. sem a chave, a rota recusa (401); 2. com a chave (SHA-256 derivado do token do bot, que não viaja), mostra o card.
import { createHash } from 'node:crypto';
const BASE = 'https://diario-trader.lucianosilva43567.workers.dev/v1/telegram/pulso';
const token = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
(async () => {
  const sem = await fetch(BASE + '/previa');
  console.log('sem chave: HTTP', sem.status);
  if (sem.status !== 401 && sem.status !== 503) throw Error('a rota do Pulso respondeu sem a chave');
  if (!token) { console.log('Sem TELEGRAM_BOT_TOKEN no Actions: prévia não consultada.'); return; }
  const chave = createHash('sha256').update('pulso-telegram-v1457:' + token).digest('hex');
  const r = await fetch(BASE + '/previa', { headers: { 'x-pulso-chave': chave } });
  const t = await r.text();
  if (/bot\d+:|api\.telegram\.org\/bot/.test(t)) throw Error('a prévia expôs credencial');
  let j; try { j = JSON.parse(t); } catch { j = { bruto: t.slice(0, 200) }; }
  console.log('com chave: HTTP', r.status, '| ligado:', j.ligado, '| horários:', (j.horarios || []).join(' '), '| pronto para enviar agora:', j.pronto, j.motivo ? '(' + j.motivo + ')' : '');
  console.log('resumo:', JSON.stringify(j.resumo || null), '| checagem:', JSON.stringify(j.checagem || null));
  console.log('----- card (HTML do Telegram) -----\n' + (j.html || '(sem card)') + '\n-----------------------------------');
  if (r.status !== 200) throw Error('prévia indisponível (HTTP ' + r.status + ')');
})().catch((e) => { console.error(e.message || e); process.exitCode = 1; });
