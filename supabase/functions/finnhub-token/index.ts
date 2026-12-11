// supabase/functions/finnhub-token/index.ts — v624 / v1485
// v1485: entrega a chave da Finnhub só para o dono do app (e-mail confirmado), como a cota da analise.
// As demais contas recebem token null e seguem pelas cotações do TradingView/Worker, sem a chave. A chave fica no ambiente
// (secret FINNHUB_API_KEY) ou no Vault (FINNHUB_API_KEY, lida pela RPC public.finnhub_chave()).
// Nada de chave no código do app. Publicar com "Verify JWT" desligado: a função confere o login.

const SB = Deno.env.get('SUPABASE_URL') || '', ANON = Deno.env.get('SUPABASE_ANON_KEY') || '', SVC = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Cache-Control': 'no-store' };
const out = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });

async function sessao(req: Request): Promise<{ id: string; email: string } | null> {
  const tk = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!tk || tk === ANON || tk.split('.').length !== 3) return null;
  try {
    const r = await fetch(SB + '/auth/v1/user', { headers: { apikey: ANON || SVC, Authorization: 'Bearer ' + tk }, signal: AbortSignal.timeout(6000) });
    if (!r.ok) return null;
    const j = await r.json();
    if (typeof j?.id !== 'string' || j.id.length <= 10) return null;
    return { id: j.id, email: j.email_confirmed_at ? String(j.email || '').toLowerCase().trim() : '' };
  } catch { return null; }
}
// Mesmo critério da função analise: hash do e-mail confirmado do dono (ou DONO_EMAIL no ambiente).
const DONO_EMAIL_SHA256 = '2ff0db9763be138adec7e1ea4c1bde6022e2c54ec93cf49f480b0e2afcf8f1a2';
export async function ehDonoEmail(email: string, dono = (Deno.env.get('DONO_EMAIL') || '').toLowerCase().trim()): Promise<boolean> {
  const e = String(email || '').toLowerCase().trim();
  if (!e) return false;
  if (dono && e === dono) return true;
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(e));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('') === DONO_EMAIL_SHA256;
}
let cache: { v: string; ate: number } | null = null;
async function chave(): Promise<string> {
  const env = (Deno.env.get('FINNHUB_API_KEY') || '').trim();
  if (env) return env;
  if (cache && cache.ate > Date.now()) return cache.v;
  try {
    const r = await fetch(SB + '/rest/v1/rpc/finnhub_chave', { method: 'POST', headers: { apikey: SVC, Authorization: 'Bearer ' + SVC, 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(6000) });
    const v = r.ok ? String((await r.json()) || '').trim() : '';
    cache = { v, ate: Date.now() + 300_000 };
    return v;
  } catch { return ''; }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return out({ error: 'Método não permitido' }, 405);
  const u = await sessao(req);
  if (!u) return out({ error: 'Entre na sua conta.' }, 401);
  if (!(await ehDonoEmail(u.email))) return out({ token: null, motivo: 'somente_dono' });
  const v = await chave();
  return v ? out({ token: v }) : out({ token: null, motivo: 'FINNHUB_API_KEY não configurada' });
});
