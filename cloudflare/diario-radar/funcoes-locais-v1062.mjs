/**
 * v1062/v1063 — Fase D: as Edge Functions que sobravam no Supabase rodam neste Worker (diario-radar).
 * Mesmo código-fonte (supabase/functions/<nome>/index.ts), sem reserva no Supabase (pedido do dono do app):
 * se a Cloudflare falhar, a rodada falha e a próxima tenta de novo.
 * - Rotinas agendadas: o agendador (agenda-v932) chama SELF /v1/fn-local/<nome> (protegido pelo CRON_SECRET),
 *   cada uma numa invocação própria.
 * - Chamadas do app (ativar/testar notificação, voz e imagens das aulas, alerta do checklist):
 *   rota pública /v1/fn/<nome>; a própria função valida o login/token, como no Supabase.
 * - Banco continua no Supabase (tabelas = dados), com a mesma chave de serviço.
 * - Etapa 3, módulo insiders (v1064): o REST de `insiders` e das chaves `ins:`/`insupd:` de
 *   `push_log` é atendido pelo D1 HISTORICO (insiders-d1-v1064), com espelho temporário de
 *   escrita no Supabase; as demais tabelas/Auth/RPC seguem no Supabase.
 * - Etapa 3, módulo check-morning-status (v1065): o REST de `atalhos_tokens` (leitura pelo
 *   hash do token e PATCH de `usado_em`) é atendido pelo D1 HISTORICO (atalhos-d1-v1065),
 *   com espelho temporário do PATCH no Supabase; as leituras de `estado_diario`/`diario`
 *   da função seguem no Supabase (espelho delas vive em outro banco/Worker, sem
 *   equivalência comprovada — ver o cabeçalho do módulo v1065).
 * - Push: `npm:web-push` → webpush-v1062.mjs (Web Crypto); supabase-js e fflate empacotados (alias no wrangler).
 * - Chaves VAPID: bindings do Worker (segredos-v1041). Chaves de IA: Vault (rpc ia_chaves), cache de 10 min.
 * - Chamadas de uma função a outra (`supabase.co/functions/v1/<nome>`) ficam na Cloudflare:
 *   funções deste Worker via SELF; as do Worker diario-trader e os dados públicos via ligação NOTICIAS.
 * - Nada de Logs/Analytics; nenhum segredo é devolvido por HTTP.
 */
import { segredoV1041 } from './segredos-v1041.mjs';
import { atenderInsidersV1064 } from './insiders-d1-v1064.mjs';
import { atenderAtalhosV1065 } from './atalhos-d1-v1065.mjs';
import { atenderProfitV1245 } from './profit-cloudflare-v1245.mjs';
import '../../src/shared/acompanha-analise-v1846.js'; // usado por avisos-vivos.ts (globalThis.DiarioAcompanhaAnalise)
import { envComVault } from '../../supabase/functions/_shared/ai-router.ts';

const FUNCOES = Object.freeze({
  'notificar': () => import('../../supabase/functions/notificar/index.ts'),
  'rotina-cron': () => import('../../supabase/functions/rotina-cron/index.ts'),
  'movimentos': () => import('../../supabase/functions/movimentos/index.ts'),
  'resumo': () => import('../../supabase/functions/resumo/index.ts'),
  'analise': () => import('../../supabase/functions/analise/index.ts'),
  'email-semana': () => import('../../supabase/functions/email-semana/index.ts'),
  'insiders': () => import('../../supabase/functions/insiders/index.ts'),
  'aulas-voz': () => import('../../supabase/functions/aulas-voz/index.ts'),
  'aulas-visuais': () => import('../../supabase/functions/aulas-visuais/index.ts'),
  'check-morning-status': () => import('../../supabase/functions/check-morning-status/index.ts'),
});
export const FUNCOES_LOCAIS_V1062 = Object.freeze(Object.keys(FUNCOES));
/** Chamadas pelo app/atalhos do iPhone (a função valida o usuário ou o token). */
export const FUNCOES_PUBLICAS_V1063 = Object.freeze(['notificar', 'aulas-voz', 'aulas-visuais', 'check-morning-status']);
/** Funções que o Worker diario-trader já roda (/v1/fn/<nome>). */
const NO_DIARIO_TRADER = new Set(['terminal', 'mesa-macro', 'sazonal-extras', 'finnhub-token', 'revista-ia',
  'conhecimento-ia', 'aulas', 'mesa', 'logos', 'series', 'screener', 'conta']);
const USA_PUSH = new Set(['notificar', 'rotina-cron', 'movimentos', 'resumo', 'insiders']);
const PUBLICO = Object.freeze({
  SUPABASE_URL: 'https://vdzwydizostutukppcsj.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_LjeuewTU7OjYrNiRzM2nJQ_iAa9UCkC',
});
const VAPID = Object.freeze({ VAPID_PUBLIC: 'diario_vapid_public', VAPID_PRIVATE: 'diario_vapid_private', VAPID_SUBJECT: 'diario_vapid_subject' });
export const ROTA_LOCAL_V1062 = '/v1/fn-local/';
export const ROTA_PUBLICA_V1063 = '/v1/fn/';
const RADAR_INTERNO = 'https://diario-radar.interno';

const tem = (nome) => Object.prototype.hasOwnProperty.call(FUNCOES, nome);
/** A rotina roda aqui? (todas as portadas; FUNCOES_LOCAIS_V1062=0 desliga a execução local). */
export function rodaLocalV1062(nome, env) {
  return !!(env && env.SELF && typeof env.SELF.fetch === 'function' && env.FUNCOES_LOCAIS_V1062 !== '0' && tem(nome));
}

const iguais = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
};

/** Leitor de variáveis: Worker → valores públicos → VAPID nos bindings (segredos-v1041) → Vault (chaves de IA). */
export async function leitorV1062(env, opcoes = {}, nome = '') {
  const lerSegredo = opcoes.segredo || ((n) => segredoV1041(env, n));
  const extra = {};
  for (const [k, n] of Object.entries(VAPID)) {
    if (typeof env[k] === 'string' && env[k]) continue;
    try { const v = await lerSegredo(n); if (v) extra[k] = v; } catch (_) { /* sem binding: fica sem */ }
  }
  const base = (k) => (typeof env[k] === 'string' && env[k] ? env[k] : extra[k] || PUBLICO[k]);
  // Sempre o mesmo leitor (o isolate é compartilhado entre funções); o Vault fica em cache por 10 min.
  if (opcoes.semVault) return base;
  try { return await envComVault(base, opcoes.fetcher || fetch); } catch (_) { return base; }
}

let lerAtual = () => undefined;
let envAtual = {};
let registrando = null;
const handlers = new Map();

const CF_PUBLICO = 'https://diario-trader.lucianosilva43567.workers.dev';
let publicoBinding = null; // NOTICIAS → Worker diario-trader (Worker não chama Worker pelo workers.dev)
let selfBinding = null;    // SELF → este Worker (nova invocação)
let historicoBinding = null; // HISTORICO → D1 do radar (Etapa 3, módulos insiders e check-morning-status)
let screenersBinding = null; // v1245: SCREENERS_INTERNO → cotações do Profit (ponte nova)
let syncBinding = null; // v1245: SYNC_INTERNO → grade de opções (ponte nova)
let segredoCron = '';

/** Dados públicos que as funções buscam em functions/v1/macro|adrs → cache público do diario-trader. */
export function rotaPublicaV1062(url, init) {
  let u;
  try { u = new URL(String(url)); } catch (_) { return null; }
  if (u.origin !== PUBLICO.SUPABASE_URL || String(init?.method || 'GET').toUpperCase() !== 'POST') return null;
  let b = {};
  try { b = JSON.parse(String(init?.body || '{}')) || {}; } catch (_) { return null; }
  if (u.pathname === '/functions/v1/macro') {
    const p = new URLSearchParams();
    for (const k of ['modo', 'aba', 'semana']) if (b[k] != null && b[k] !== '') p.set(k, String(b[k]).slice(0, 80));
    return CF_PUBLICO + '/v1/macro?' + p.toString();
  }
  if (u.pathname === '/functions/v1/adrs') {
    const s = [...new Set((Array.isArray(b.symbols) ? b.symbols : []).map((x) => String(x || '').toUpperCase().replace(/[^A-Z0-9.\-]/g, '').slice(0, 12)).filter(Boolean))].slice(0, 40);
    return s.length ? CF_PUBLICO + '/v1/adrs?s=' + encodeURIComponent(s.join(',')) : null;
  }
  return null;
}

const urlDe = (input) => { try { return new URL(typeof input === 'string' || input instanceof URL ? String(input) : input?.url); } catch (_) { return null; } };
const indisponivel = (msg) => Response.json({ error: msg }, { status: 503, headers: { 'Cache-Control': 'no-store' } });

/** fetch das funções: tudo que era Edge Function do Supabase fica na Cloudflare; tabelas/Auth seguem iguais. */
export function criarFetchV1062(nativo, ligacoes) {
  const novo = async (input, init) => {
    const u = urlDe(input);
    if (u && u.origin === CF_PUBLICO) {
      const b = ligacoes().publico;
      return b ? b.fetch(input, init) : indisponivel('Ligação interna com o diario-trader indisponível.');
    }
    if (u && u.origin === PUBLICO.SUPABASE_URL && u.pathname.startsWith('/rest/v1/')) {
      // v1245: cotações e grade de opções vêm da ponte nova na Cloudflare (ligações internas), não das tabelas paradas.
      try { const { screeners, sync } = ligacoes(); const r = await atenderProfitV1245(input, init, { screeners, sync }); if (r) return r; } catch (_) { /* cai no caminho antigo */ }
      // Etapa 3 (insiders e check-morning-status): as tabelas dos módulos são atendidas pelo D1; o resto do REST segue no Supabase.
      const { historico } = ligacoes();
      if (historico) {
        try { const r = await atenderInsidersV1064(input, init, { db: historico, nativo }); if (r) return r; } catch (_) { /* cai no caminho antigo */ }
        try { const r = await atenderAtalhosV1065(input, init, { db: historico, nativo }); if (r) return r; } catch (_) { /* cai no caminho antigo */ }
      }
      return nativo(input, init);
    }
    const m = u && u.origin === PUBLICO.SUPABASE_URL && /^\/functions\/v1\/([a-z0-9-]+)$/.exec(u.pathname);
    if (!m) return nativo(input, init); // Auth/RPC do Supabase (dados) e sites externos
    const nome = m[1], { publico, self, segredo } = ligacoes();
    const pub = rotaPublicaV1062(u.href, init);
    if (pub) return publico ? publico.fetch(pub, { method: 'GET', headers: { Accept: 'application/json' }, signal: init?.signal || AbortSignal.timeout(20000) }) : indisponivel('Dados públicos indisponíveis.');
    if (tem(nome) && self) {
      const h = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
      if (!h.get('x-cron-secret') && segredo) h.set('x-cron-secret', segredo);
      return self.fetch(RADAR_INTERNO + ROTA_LOCAL_V1062 + nome + u.search, { method: init?.method || 'POST', headers: h, body: init?.body, signal: init?.signal });
    }
    if (NO_DIARIO_TRADER.has(nome) && publico) return publico.fetch(CF_PUBLICO + '/v1/fn/' + nome + u.search, init);
    return indisponivel('Função ' + nome + ' não está na Cloudflare.');
  };
  novo.__v1062 = true;
  return novo;
}
function instalarFetch() {
  if (globalThis.fetch.__v1062) return;
  globalThis.fetch = criarFetchV1062(globalThis.fetch.bind(globalThis), () => ({ publico: publicoBinding, self: selfBinding, segredo: segredoCron, historico: historicoBinding, screeners: screenersBinding, sync: syncBinding }));
}

function instalarDeno() {
  instalarFetch();
  if (globalThis.Deno && globalThis.Deno.__v1062) return;
  globalThis.Deno = {
    __v1062: true,
    env: {
      get(nome) {
        if (nome === 'ALLOWED_ORIGINS') return envAtual.ALLOWED_ORIGINS || 'https://meudiariotrade.github.io';
        const v = lerAtual(nome);
        return typeof v === 'string' ? v : undefined;
      },
      toObject() { return {}; },
    },
    serve(a, b) {
      const h = typeof a === 'function' ? a : b;
      if (registrando && typeof h === 'function') handlers.set(registrando, h);
      return { finished: Promise.resolve(), shutdown() {} };
    },
  };
}

async function handlerDe(nome) {
  if (handlers.has(nome)) return handlers.get(nome);
  instalarDeno();
  registrando = nome;
  try { await FUNCOES[nome](); } finally { registrando = null; }
  const h = handlers.get(nome);
  if (!h) throw new Error('Função ' + nome + ' não registrou o handler.');
  return h;
}

const json = (obj, status, extra = {}) => Response.json(obj, { status, headers: { 'Cache-Control': 'no-store', ...extra } });

async function executar(nome, request, env, ctx, opcoes) {
  const ler = await leitorV1062(env, opcoes, nome);
  const faltam = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', ...(USA_PUSH.has(nome) ? ['VAPID_PUBLIC', 'VAPID_PRIVATE'] : [])]
    .filter((k) => { const v = ler(k); return typeof v !== 'string' || !v; });
  if (faltam.length) return json({ error: 'Função ' + nome + ' sem chaves no Cloudflare.' }, 503, opcoes.cors || {});
  envAtual = env || {};
  lerAtual = ler;
  publicoBinding = env?.NOTICIAS && typeof env.NOTICIAS.fetch === 'function' ? env.NOTICIAS : null;
  selfBinding = env?.SELF && typeof env.SELF.fetch === 'function' ? env.SELF : null;
  historicoBinding = env?.HISTORICO || null;
  screenersBinding = env?.SCREENERS_INTERNO || null;
  syncBinding = env?.SYNC_INTERNO || null;
  segredoCron = typeof env?.CRON_SECRET === 'string' ? env.CRON_SECRET : '';
  // v1627: Workers AI (env.AI) para o roteador (ai-router.ts), igual ao diario-trader (v1410). Sem ele o Jornal programado ficava sem IA.
  globalThis.__CF_AI_V1410 = env?.AI && typeof env.AI.run === 'function' ? env.AI : null;
  globalThis.EdgeRuntime = { waitUntil: (p) => { try { ctx?.waitUntil?.(Promise.resolve(p).catch(() => {})); } catch (_) { /* sem ctx */ } } };
  try {
    const h = await handlerDe(nome);
    const req = new Request(PUBLICO.SUPABASE_URL + '/functions/v1/' + nome + new URL(request.url).search, request);
    const resp = await h(req);
    const r = new Response(resp.body, resp);
    if (!r.headers.has('Cache-Control')) r.headers.set('Cache-Control', 'private, no-store');
    r.headers.set('x-diario-origem', 'cloudflare');
    return r;
  } catch (e) {
    return json({ error: 'Falha na função ' + nome + ' (Cloudflare).' }, 502, opcoes.cors || {});
  }
}

/** Rota interna POST /v1/fn-local/<nome>: só com o segredo do agendador. Devolve null se não for desta rota. */
export async function funcaoLocalV1062(request, env, ctx, opcoes = {}) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith(ROTA_LOCAL_V1062)) return null;
  const nome = url.pathname.slice(ROTA_LOCAL_V1062.length);
  if (request.method !== 'POST') return json({ error: 'Método não permitido.' }, 405);
  if (!iguais(request.headers.get('x-cron-secret') || '', env?.CRON_SECRET || '')) return json({ error: 'Não autorizado.' }, 401);
  if (!tem(nome)) return json({ error: 'Função não migrada.' }, 404);
  return executar(nome, request, env, ctx, opcoes);
}

/** Rota pública /v1/fn/<nome> para o app e os atalhos do iPhone. Devolve null se não for desta rota. */
export async function funcaoPublicaV1063(request, env, ctx, opcoes = {}) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith(ROTA_PUBLICA_V1063)) return null;
  const nome = url.pathname.slice(ROTA_PUBLICA_V1063.length);
  const origem = request.headers.get('Origin') || '';
  const permitida = String(env?.ALLOWED_ORIGINS || 'https://meudiariotrade.github.io').split(',').map((x) => x.trim()).includes(origem);
  const cors = permitida ? { 'Access-Control-Allow-Origin': origem, Vary: 'Origin' } : { Vary: 'Origin' };
  if (!FUNCOES_PUBLICAS_V1063.includes(nome)) return json({ error: 'Função não disponível.' }, 404, cors);
  return executar(nome, request, env, ctx, { ...opcoes, cors });
}
