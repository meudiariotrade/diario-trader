/**
 * v1064 — Etapa 3 da saída do Supabase, módulo 1 (insiders): o REST das tabelas
 * `insiders` e das chaves próprias (`ins:` e `insupd:`) de `push_log` passa a ser
 * atendido pelo D1 HISTORICO do diario-radar, sem sair da Cloudflare.
 * - Tabelas novas, só aditivas (CREATE TABLE IF NOT EXISTS): `insiders_v1064`
 *   (chave natural empresa+mes+cargo), `push_log_v1064` (só os prefixos próprios)
 *   e `etapa3_controle_v1064` (marca da semeadura).
 * - Semeadura única e idempotente: na primeira chamada, copia do Supabase o que
 *   já existe (a tabela `insiders` inteira e o `push_log` só dos prefixos
 *   próprios), no mesmo espírito da migração do diario-sync. Upsert pela chave
 *   natural; rodar de novo não duplica nada.
 * - Espelho temporário de escrita no Supabase: o app ainda lê `insiders` direto
 *   do PostgREST, então toda escrita atendida aqui é repetida lá (melhor
 *   esforço, sem derrubar a função se o espelho falhar). O corte do espelho e
 *   da leitura do app vem no PR seguinte do módulo, após a paridade em produção.
 * - Se a preparação do D1 falhar, devolve null e o fetch interceptado segue o
 *   caminho antigo (Supabase), com a função intacta.
 * - Fora de escopo: leituras de `push_subs`/`diario`, a RPC
 *   `diario_agendamento_chave` e qualquer outra tabela seguem no Supabase.
 */
const PREFIXOS_PROPRIOS = Object.freeze(['ins:', 'insupd:']);
const COLUNAS_INSIDERS = Object.freeze(['empresa', 'cnpj', 'mes', 'cargo', 'tickers', 'compras', 'vendas', 'liquido']);
const COLUNAS_PUSH_LOG = Object.freeze(['chave', 'em']);
const MARCA_SEMEADURA = 'insiders_v1064';

const SQL_CRIAR = Object.freeze([
  'CREATE TABLE IF NOT EXISTS insiders_v1064 (empresa TEXT NOT NULL, cnpj TEXT, mes TEXT NOT NULL, cargo TEXT NOT NULL, tickers TEXT, compras REAL, vendas REAL, liquido REAL, PRIMARY KEY (empresa, mes, cargo))',
  'CREATE TABLE IF NOT EXISTS push_log_v1064 (chave TEXT PRIMARY KEY, em TEXT)',
  'CREATE TABLE IF NOT EXISTS etapa3_controle_v1064 (nome TEXT PRIMARY KEY, em TEXT NOT NULL)',
]);
const SQL_UPSERT_INSIDERS = 'INSERT INTO insiders_v1064 (empresa, cnpj, mes, cargo, tickers, compras, vendas, liquido) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (empresa, mes, cargo) DO UPDATE SET cnpj = excluded.cnpj, tickers = excluded.tickers, compras = excluded.compras, vendas = excluded.vendas, liquido = excluded.liquido';
const SQL_UPSERT_PUSH_LOG = 'INSERT INTO push_log_v1064 (chave, em) VALUES (?, ?) ON CONFLICT (chave) DO UPDATE SET em = excluded.em';

const urlDe = (input) => { try { return new URL(typeof input === 'string' || input instanceof URL ? String(input) : input?.url); } catch (_) { return null; } };
const prefixoProprio = (chave) => typeof chave === 'string' && PREFIXOS_PROPRIOS.some((p) => chave.startsWith(p));
const numero = (v) => (v == null || v === '' ? null : (Number.isFinite(Number(v)) ? Number(v) : null));
const texto = (v) => (v == null ? null : String(v));

function normalizarInsider(l) {
  if (!l || typeof l !== 'object') return null;
  const empresa = texto(l.empresa), mes = texto(l.mes), cargo = texto(l.cargo);
  if (!empresa || !mes || !cargo) return null;
  return { empresa, cnpj: texto(l.cnpj), mes, cargo, tickers: texto(l.tickers), compras: numero(l.compras), vendas: numero(l.vendas), liquido: numero(l.liquido) };
}
function normalizarPushLog(l) {
  if (!l || typeof l !== 'object' || !prefixoProprio(l.chave)) return null;
  return { chave: String(l.chave), em: texto(l.em) };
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

async function gravarInsiders(db, linhas) {
  const validas = linhas.map(normalizarInsider).filter(Boolean);
  await executarTodos(db, validas.map((l) => ({ sql: SQL_UPSERT_INSIDERS, valores: [l.empresa, l.cnpj, l.mes, l.cargo, l.tickers, l.compras, l.vendas, l.liquido] })));
  return validas;
}
async function gravarPushLog(db, linhas) {
  const validas = linhas.map(normalizarPushLog).filter(Boolean);
  await executarTodos(db, validas.map((l) => ({ sql: SQL_UPSERT_PUSH_LOG, valores: [l.chave, l.em] })));
  return validas;
}

/** Cópia inicial a partir do Supabase (só leitura), usando as credenciais da própria chamada. */
async function semear(db, nativo, origem, headers) {
  const h = { apikey: headers.get('apikey') || '', Authorization: headers.get('authorization') || '' };
  const pagina = 1000;
  for (let offset = 0; ; offset += pagina) {
    const r = await nativo(origem + '/rest/v1/insiders?select=' + COLUNAS_INSIDERS.join(',') + '&order=empresa.asc,mes.asc,cargo.asc&limit=' + pagina + '&offset=' + offset, { headers: h });
    if (!r.ok) throw new Error('Semeadura de insiders falhou (' + r.status + ').');
    const linhas = await r.json();
    if (!Array.isArray(linhas)) throw new Error('Semeadura de insiders: resposta inválida.');
    await gravarInsiders(db, linhas);
    if (linhas.length < pagina) break;
  }
  for (const prefixo of PREFIXOS_PROPRIOS) {
    const r = await nativo(origem + '/rest/v1/push_log?select=chave,em&chave=like.' + encodeURIComponent(prefixo + '*'), { headers: h });
    if (!r.ok) throw new Error('Semeadura de push_log falhou (' + r.status + ').');
    const linhas = await r.json();
    if (!Array.isArray(linhas)) throw new Error('Semeadura de push_log: resposta inválida.');
    await gravarPushLog(db, linhas);
  }
}

const preparacoes = new WeakMap();
function preparar(db, nativo, origem, headers) {
  let p = preparacoes.get(db);
  if (p) return p;
  p = (async () => {
    for (const sql of SQL_CRIAR) await db.prepare(sql).run();
    const marca = await db.prepare('SELECT nome FROM etapa3_controle_v1064 WHERE nome = ?').bind(MARCA_SEMEADURA).first();
    if (!marca) {
      await semear(db, nativo, origem, headers);
      await db.prepare('INSERT INTO etapa3_controle_v1064 (nome, em) VALUES (?, ?) ON CONFLICT (nome) DO UPDATE SET em = excluded.em')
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

function colunasDoSelect(bruto, permitidas) {
  if (!bruto || bruto.trim() === '*') return [...permitidas];
  const cols = bruto.split(',').map((c) => c.trim()).filter(Boolean);
  return cols.length && cols.every((c) => permitidas.includes(c)) ? cols : null;
}
function ordemDoParametro(bruto, permitidas) {
  if (!bruto) return '';
  const partes = [];
  for (const item of bruto.split(',')) {
    const seg = item.trim().split('.');
    if (!permitidas.includes(seg[0])) return null;
    const dir = (seg[1] || 'asc').toLowerCase();
    if (dir !== 'asc' && dir !== 'desc') return null;
    if (seg[2] && !['nullsfirst', 'nullslast'].includes(seg[2].toLowerCase())) return null;
    partes.push(seg[0] + ' ' + dir.toUpperCase());
  }
  return partes.length ? ' ORDER BY ' + partes.join(', ') : '';
}
const inteiro = (v, max) => { const n = Number.parseInt(v, 10); return Number.isInteger(n) && n >= 0 ? Math.min(n, max) : null; };

/** GET genérico o bastante para os usos da função insiders; qualquer parâmetro fora do mapa → null. */
function planoGet(tabela, params) {
  const colunas = tabela === 'insiders' ? COLUNAS_INSIDERS : COLUNAS_PUSH_LOG;
  const cols = colunasDoSelect(params.get('select'), colunas);
  if (!cols) return null;
  const ordem = ordemDoParametro(params.get('order'), colunas);
  if (ordem === null) return null;
  const onde = [], valores = [];
  for (const [k, v] of params.entries()) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict'].includes(k)) continue;
    if (!colunas.includes(k) || !v.startsWith('eq.')) return null;
    onde.push(k + ' = ?'); valores.push(v.slice(3));
  }
  if (tabela === 'push_log') {
    const filtro = params.get('chave');
    if (!filtro || !filtro.startsWith('eq.') || !prefixoProprio(filtro.slice(3))) return null;
  }
  let sql = 'SELECT ' + cols.join(', ') + ' FROM ' + (tabela === 'insiders' ? 'insiders_v1064' : 'push_log_v1064');
  if (onde.length) sql += ' WHERE ' + onde.join(' AND ');
  sql += ordem;
  const limite = params.has('limit') ? inteiro(params.get('limit'), 10000) : null;
  if (params.has('limit') && limite === null) return null;
  const salto = params.has('offset') ? inteiro(params.get('offset'), 1000000) : null;
  if (params.has('offset') && salto === null) return null;
  if (limite !== null) { sql += ' LIMIT ?'; valores.push(limite); if (salto !== null) { sql += ' OFFSET ?'; valores.push(salto); } }
  else if (salto !== null) { sql += ' LIMIT -1 OFFSET ?'; valores.push(salto); }
  return async (db) => {
    const { results } = await db.prepare(sql).bind(...valores).all();
    return Response.json(results || [], { headers: { 'Cache-Control': 'no-store' } });
  };
}

function linhasDoCorpo(corpo) {
  if (typeof corpo !== 'string' || !corpo) return null;
  try { const j = JSON.parse(corpo); return Array.isArray(j) ? j : [j]; } catch (_) { return null; }
}

/**
 * Atende a chamada REST de `insiders`/`push_log` (prefixos próprios) a partir do D1.
 * Devolve a Response, ou null quando a chamada não é deste módulo (ou a preparação
 * do D1 falhou) — nesse caso o fetch interceptado segue o caminho antigo.
 */
export async function atenderInsidersV1064(input, init, deps = {}) {
  const db = deps.db, nativo = deps.nativo;
  if (!db || typeof db.prepare !== 'function' || typeof nativo !== 'function') return null;
  const u = urlDe(input);
  if (!u) return null;
  const m = /^\/rest\/v1\/([a-z0-9_]+)$/.exec(u.pathname);
  if (!m || (m[1] !== 'insiders' && m[1] !== 'push_log')) return null;
  const tabela = m[1];
  const metodo = String(init?.method || (input instanceof Request ? input.method : '') || 'GET').toUpperCase();
  const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
  const params = u.searchParams;

  let executar = null;
  if (metodo === 'GET') {
    executar = planoGet(tabela, params);
    if (!executar) return null;
  } else if (metodo === 'POST' && tabela === 'insiders') {
    const linhas = linhasDoCorpo(init?.body);
    if (!linhas || !linhas.length || linhas.some((l) => !normalizarInsider(l))) return null;
    executar = async (bd) => {
      const gravadas = await gravarInsiders(bd, linhas);
      await espelhar(nativo, input, init);
      const prefer = headers.get('prefer') || '';
      return prefer.includes('return=representation')
        ? Response.json(gravadas, { status: 201, headers: { 'Cache-Control': 'no-store' } })
        : new Response(null, { status: 201, headers: { 'Cache-Control': 'no-store' } });
    };
  } else if (metodo === 'POST' && tabela === 'push_log') {
    const linhas = linhasDoCorpo(init?.body);
    if (!linhas || !linhas.length || linhas.some((l) => !normalizarPushLog(l))) return null;
    executar = async (bd) => {
      const gravadas = await gravarPushLog(bd, linhas);
      await espelhar(nativo, input, init);
      const prefer = headers.get('prefer') || '';
      return prefer.includes('return=representation')
        ? Response.json(gravadas, { status: 201, headers: { 'Cache-Control': 'no-store' } })
        : new Response(null, { status: 201, headers: { 'Cache-Control': 'no-store' } });
    };
  } else if (metodo === 'DELETE' && tabela === 'push_log') {
    const filtro = params.get('chave');
    if (!filtro || !filtro.startsWith('eq.') || !prefixoProprio(filtro.slice(3))) return null;
    for (const k of params.keys()) if (k !== 'chave') return null;
    const chave = filtro.slice(3);
    executar = async (bd) => {
      await bd.prepare('DELETE FROM push_log_v1064 WHERE chave = ?').bind(chave).run();
      await espelhar(nativo, input, init);
      return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
    };
  } else {
    return null;
  }

  try { await preparar(db, nativo, u.origin, headers); } catch (_) { return null; }
  try { return await executar(db); } catch (_) { return null; }
}
