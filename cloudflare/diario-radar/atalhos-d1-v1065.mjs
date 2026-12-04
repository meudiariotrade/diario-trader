/**
 * v1065 — Etapa 3 da saída do Supabase, módulo 2 (check-morning-status): o REST da
 * tabela `atalhos_tokens` passa a ser atendido pelo D1 HISTORICO do diario-radar,
 * sem sair da Cloudflare. É a única tabela deste módulo migrada agora:
 * - A função só escreve `atalhos_tokens.usado_em` (PATCH fire-and-forget) e lê a
 *   tabela pelo hash do token (`token_hash` → `user_id`). No banco só trafega e
 *   só fica gravado o HASH SHA-256 do token — o valor do token nunca passa por
 *   este módulo e nada é registrado em log.
 * - Tabela nova, só aditiva (CREATE TABLE IF NOT EXISTS): `atalhos_tokens_v1065`
 *   (chave primária `user_id`, `token_hash` único) e `etapa3_controle_v1065`
 *   (marca da semeadura).
 * - Semeadura única e idempotente: na primeira chamada, copia do Supabase a
 *   tabela inteira (uma linha por usuário), no mesmo espírito do módulo insiders
 *   (v1064) e da migração do diario-sync. Rodar de novo não duplica nada.
 * - O token é gerado/trocado pelo app via RPC `atalhos_gerar_token` (Supabase),
 *   fora deste módulo. Por isso a leitura por hash tem aprendizado seguro: se o
 *   hash não está no D1 (token recém-trocado), o módulo confere uma vez no
 *   Supabase, grava a linha no D1 e responde com ela; se também não existe lá,
 *   responde vazio — nunca devolve um usuário que o Supabase não confirmou.
 * - Espelho temporário de escrita no Supabase: o PATCH de `usado_em` é repetido
 *   lá (melhor esforço), porque a função hospedada `daily-panorama` e o app
 *   ainda leem/escrevem `atalhos_tokens` no PostgREST. O corte do espelho vem
 *   quando essas frentes migrarem.
 * - Se a preparação do D1 falhar, devolve null e o fetch interceptado segue o
 *   caminho antigo (Supabase), com a função intacta.
 * - Fora de escopo (seguem no Supabase, de propósito): as leituras de
 *   `estado_diario` e de `diario` (`data->days`) da função. O espelho D1 dessas
 *   coleções vive em OUTRO banco (`diario-trader-privado`, Worker diario-sync),
 *   sem binding neste Worker, em formato de documentos — não há equivalência
 *   comprovada para a consulta relacional por (user_id, dia) nem para o caminho
 *   JSON do PostgREST, e o CLAUDE.md proíbe improviso com dado privado. Elas
 *   migram junto das frentes de estado/diário, não neste PR.
 */
const COLUNAS = Object.freeze(['user_id', 'token_hash', 'criado_em', 'usado_em']);
const MARCA_SEMEADURA = 'atalhos_v1065';

const SQL_CRIAR = Object.freeze([
  'CREATE TABLE IF NOT EXISTS atalhos_tokens_v1065 (user_id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, criado_em TEXT, usado_em TEXT)',
  'CREATE TABLE IF NOT EXISTS etapa3_controle_v1065 (nome TEXT PRIMARY KEY, em TEXT NOT NULL)',
]);
const SQL_UPSERT = 'INSERT INTO atalhos_tokens_v1065 (user_id, token_hash, criado_em, usado_em) VALUES (?, ?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET token_hash = excluded.token_hash, criado_em = excluded.criado_em, usado_em = excluded.usado_em';

const urlDe = (input) => { try { return new URL(typeof input === 'string' || input instanceof URL ? String(input) : input?.url); } catch (_) { return null; } };
const texto = (v) => (v == null ? null : String(v));

function normalizar(l) {
  if (!l || typeof l !== 'object') return null;
  const user_id = texto(l.user_id), token_hash = texto(l.token_hash);
  if (!user_id || user_id.length > 64 || !token_hash || !/^[0-9a-f]{64}$/.test(token_hash)) return null;
  return { user_id, token_hash, criado_em: texto(l.criado_em), usado_em: texto(l.usado_em) };
}

async function executarTodos(db, comandos) {
  if (!comandos.length) return;
  if (typeof db.batch === 'function') {
    for (let i = 0; i < comandos.length; i += 100) {
      await db.batch(comandos.slice(i, i + 100).map((c) => db.prepare(c.sql).bind(...c.valores)));
    }
    return;
  }
  for (const c of comandos) await db.prepare(c.sql).bind(...c.valores).run();
}

async function gravar(db, linhas) {
  const validas = linhas.map(normalizar).filter(Boolean);
  await executarTodos(db, validas.map((l) => ({ sql: SQL_UPSERT, valores: [l.user_id, l.token_hash, l.criado_em, l.usado_em] })));
  return validas;
}

/** Cópia inicial a partir do Supabase (só leitura), usando as credenciais da própria chamada. */
async function semear(db, nativo, origem, headers) {
  const h = { apikey: headers.get('apikey') || '', Authorization: headers.get('authorization') || '' };
  const pagina = 1000;
  for (let offset = 0; ; offset += pagina) {
    const r = await nativo(origem + '/rest/v1/atalhos_tokens?select=' + COLUNAS.join(',') + '&order=user_id.asc&limit=' + pagina + '&offset=' + offset, { headers: h });
    if (!r.ok) throw new Error('Semeadura de atalhos_tokens falhou (' + r.status + ').');
    const linhas = await r.json();
    if (!Array.isArray(linhas)) throw new Error('Semeadura de atalhos_tokens: resposta inválida.');
    await gravar(db, linhas);
    if (linhas.length < pagina) break;
  }
}

const preparacoes = new WeakMap();
function preparar(db, nativo, origem, headers) {
  let p = preparacoes.get(db);
  if (p) return p;
  p = (async () => {
    for (const sql of SQL_CRIAR) await db.prepare(sql).run();
    const marca = await db.prepare('SELECT nome FROM etapa3_controle_v1065 WHERE nome = ?').bind(MARCA_SEMEADURA).first();
    if (!marca) {
      await semear(db, nativo, origem, headers);
      await db.prepare('INSERT INTO etapa3_controle_v1065 (nome, em) VALUES (?, ?) ON CONFLICT (nome) DO UPDATE SET em = excluded.em')
        .bind(MARCA_SEMEADURA, new Date().toISOString()).run();
    }
  })();
  preparacoes.set(db, p);
  p.catch(() => { if (preparacoes.get(db) === p) preparacoes.delete(db); });
  return p;
}

/** Espelho temporário de escrita no Supabase (melhor esforço): repete a chamada original. */
async function espelhar(nativo, input, init) {
  try { await nativo(input, init); } catch (_) { /* o D1 já gravou; a paridade é conferida na validação do módulo */ }
}

function colunasDoSelect(bruto) {
  if (!bruto || bruto.trim() === '*') return [...COLUNAS];
  const cols = bruto.split(',').map((c) => c.trim()).filter(Boolean);
  return cols.length && cols.every((c) => COLUNAS.includes(c)) ? cols : null;
}
function ordemDoParametro(bruto) {
  if (!bruto) return '';
  const partes = [];
  for (const item of bruto.split(',')) {
    const seg = item.trim().split('.');
    if (!COLUNAS.includes(seg[0])) return null;
    const dir = (seg[1] || 'asc').toLowerCase();
    if (dir !== 'asc' && dir !== 'desc') return null;
    if (seg[2] && !['nullsfirst', 'nullslast'].includes(seg[2].toLowerCase())) return null;
    partes.push(seg[0] + ' ' + dir.toUpperCase());
  }
  return partes.length ? ' ORDER BY ' + partes.join(', ') : '';
}
const inteiro = (v, max) => { const n = Number.parseInt(v, 10); return Number.isInteger(n) && n >= 0 ? Math.min(n, max) : null; };

/**
 * GET da função: select simples + filtros eq., com pelo menos um filtro em
 * `token_hash` ou `user_id` (nada de varredura da tabela de credenciais).
 * Qualquer parâmetro fora do mapa → null.
 */
function planoGet(params) {
  const cols = colunasDoSelect(params.get('select'));
  if (!cols) return null;
  const ordem = ordemDoParametro(params.get('order'));
  if (ordem === null) return null;
  const onde = [], valores = [];
  let hashBuscado = null;
  for (const [k, v] of params.entries()) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict'].includes(k)) continue;
    if (!COLUNAS.includes(k) || !v.startsWith('eq.')) return null;
    onde.push(k + ' = ?'); valores.push(v.slice(3));
    if (k === 'token_hash') hashBuscado = v.slice(3);
  }
  if (!onde.length || (!params.has('token_hash') && !params.has('user_id'))) return null;
  let sql = 'SELECT ' + cols.join(', ') + ' FROM atalhos_tokens_v1065 WHERE ' + onde.join(' AND ');
  sql += ordem;
  const limite = params.has('limit') ? inteiro(params.get('limit'), 10000) : null;
  if (params.has('limit') && limite === null) return null;
  const salto = params.has('offset') ? inteiro(params.get('offset'), 1000000) : null;
  if (params.has('offset') && salto === null) return null;
  if (limite !== null) { sql += ' LIMIT ?'; valores.push(limite); if (salto !== null) { sql += ' OFFSET ?'; valores.push(salto); } }
  else if (salto !== null) { sql += ' LIMIT -1 OFFSET ?'; valores.push(salto); }
  return { sql, valores, hashBuscado };
}

/**
 * Aprendizado seguro da leitura por hash: o D1 não tinha o hash (token trocado
 * pelo app depois da semeadura). Confere no Supabase com uma consulta própria
 * de colunas completas (a leitura da função projeta só `user_id`, o que não
 * basta para gravar a linha); se existir lá, grava no D1 e devolve true para a
 * leitura repetir no D1. Se não existir, devolve false (a resposta é vazia).
 * Erro na conferência → null (o fetch interceptado segue o caminho antigo e a
 * função vê o erro real).
 */
async function aprender(db, nativo, origem, headers, hash) {
  const h = { apikey: headers.get('apikey') || '', Authorization: headers.get('authorization') || '' };
  let r;
  try { r = await nativo(origem + '/rest/v1/atalhos_tokens?select=' + COLUNAS.join(',') + '&token_hash=eq.' + encodeURIComponent(hash), { headers: h }); } catch (_) { return null; }
  if (!r || !r.ok) return null;
  let linhas;
  try { linhas = await r.json(); } catch (_) { return null; }
  if (!Array.isArray(linhas)) return null;
  if (!linhas.length) return false;
  try { await gravar(db, linhas); } catch (_) { return null; }
  return true;
}

function corpoPatch(corpo) {
  if (typeof corpo !== 'string' || !corpo) return { ok: false };
  let j;
  try { j = JSON.parse(corpo); } catch (_) { return { ok: false }; }
  if (!j || typeof j !== 'object' || Array.isArray(j)) return { ok: false };
  const chaves = Object.keys(j);
  if (chaves.length !== 1 || chaves[0] !== 'usado_em') return { ok: false };
  if (j.usado_em !== null && typeof j.usado_em !== 'string') return { ok: false };
  return { ok: true, valor: j.usado_em };
}

/**
 * Atende a chamada REST de `atalhos_tokens` (GET por hash/usuário e PATCH de
 * `usado_em`) a partir do D1. Devolve a Response, ou null quando a chamada não
 * é deste módulo (ou a preparação do D1 falhou) — nesse caso o fetch
 * interceptado segue o caminho antigo.
 */
export async function atenderAtalhosV1065(input, init, deps = {}) {
  const db = deps.db, nativo = deps.nativo;
  if (!db || typeof db.prepare !== 'function' || typeof nativo !== 'function') return null;
  const u = urlDe(input);
  if (!u) return null;
  if (!/^\/rest\/v1\/atalhos_tokens$/.test(u.pathname)) return null;
  const metodo = String(init?.method || (input instanceof Request ? input.method : '') || 'GET').toUpperCase();
  const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
  const params = u.searchParams;

  let executar = null;
  if (metodo === 'GET') {
    const plano = planoGet(params);
    if (!plano) return null;
    executar = async (bd) => {
      const consultar = async () => (await bd.prepare(plano.sql).bind(...plano.valores).all()).results || [];
      let linhas = await consultar();
      if (!linhas.length && plano.hashBuscado) {
        const aprendeu = await aprender(bd, nativo, u.origin, headers, plano.hashBuscado);
        if (aprendeu === null) return null;
        if (aprendeu) linhas = await consultar();
      }
      return Response.json(linhas, { headers: { 'Cache-Control': 'no-store' } });
    };
  } else if (metodo === 'PATCH') {
    const filtro = params.get('user_id');
    if (!filtro || !filtro.startsWith('eq.') || !filtro.slice(3)) return null;
    for (const k of params.keys()) if (k !== 'user_id') return null;
    const corpo = corpoPatch(init?.body);
    if (!corpo.ok) return null;
    const uid = filtro.slice(3);
    executar = async (bd) => {
      await bd.prepare('UPDATE atalhos_tokens_v1065 SET usado_em = ? WHERE user_id = ?').bind(corpo.valor, uid).run();
      await espelhar(nativo, input, init);
      const prefer = headers.get('prefer') || '';
      if (prefer.includes('return=representation')) {
        const { results } = await bd.prepare('SELECT ' + COLUNAS.join(', ') + ' FROM atalhos_tokens_v1065 WHERE user_id = ?').bind(uid).all();
        return Response.json(results || [], { headers: { 'Cache-Control': 'no-store' } });
      }
      return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
    };
  } else {
    return null;
  }

  try { await preparar(db, nativo, u.origin, headers); } catch (_) { return null; }
  try { return await executar(db); } catch (_) { return null; }
}
