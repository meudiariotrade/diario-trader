/* v1245 — As tabelas `cotacoes` e `opcoes_grade` do Supabase pararam em 02/12: a ponte nova do Profit grava na
 * Cloudflare (cotações no objeto privado do diario-screeners-quant, grade no D1 do diario-sync).
 * Este módulo atende, dentro do diario-radar, as leituras REST que os avisos (notificar) fazem dessas duas tabelas,
 * usando ligações de serviço internas (entrypoint InternoV1245). Só GET, só com filtro por usuário.
 * Se a ligação falhar, devolve null e a leitura segue para o caminho antigo (nada quebra). */
const SUPA = 'https://vdzwydizostutukppcsj.supabase.co';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function lerFiltros(u) {
  const inUser = /^in\.\((.*)\)$/.exec(u.searchParams.get('user_id') || '');
  const uids = inUser ? inUser[1].split(',').map(x => x.replace(/^"|"$/g, '').trim()).filter(x => UUID.test(x)) : [];
  const gte = /^gte\.(.+)$/.exec(u.searchParams.get('updated_at') || '');
  const desde = gte && Number.isFinite(Date.parse(gte[1])) ? Date.parse(gte[1]) : 0;
  const campos = String(u.searchParams.get('select') || '*').split(',').map(x => x.trim()).filter(Boolean);
  return { uids, desde, campos };
}
const projeta = (row, campos) => campos.includes('*') ? row : Object.fromEntries(campos.map(c => [c, row[c] ?? null]));
const resposta = rows => new Response(JSON.stringify(rows), { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Diario-Origem': 'cloudflare-v1245' } });

/** Devolve Response para GET /rest/v1/cotacoes|opcoes_grade com user_id=in.(…); null para qualquer outra coisa. */
export async function atenderProfitV1245(input, init, { screeners, sync } = {}) {
  let u;
  try { u = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input?.url); } catch { return null; }
  const metodo = String(init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
  if (u.origin !== SUPA || metodo !== 'GET') return null;
  const tabela = u.pathname === '/rest/v1/cotacoes' ? 'cotacoes' : u.pathname === '/rest/v1/opcoes_grade' ? 'opcoes_grade' : u.pathname === '/rest/v1/fluxo_acoes' ? 'fluxo_acoes' : u.pathname === '/rest/v1/conta_mt5' ? 'conta_mt5' : '';
  if (!tabela) return null;
  const f = lerFiltros(u);
  if (!f.uids.length) return null; // sem filtro por usuário: segue o caminho antigo
  if (tabela === 'cotacoes') {
    if (!screeners || typeof screeners.cotacoesProfit !== 'function') return null;
    const rows = await screeners.cotacoesProfit(f.uids);
    return resposta(rows.filter(r => !f.desde || Date.parse(r.updated_at) >= f.desde).map(r => projeta(r, f.campos)));
  }
  if (tabela === 'fluxo_acoes') { // v1728
    if (!sync || typeof sync.fluxoAcoes !== 'function') return null;
    const dia = (/^eq\.(.+)$/.exec(u.searchParams.get('dia') || '') || [])[1] || '';
    return resposta((await sync.fluxoAcoes(f.uids, dia)).map(r => projeta(r, f.campos)));
  }
  if (tabela === 'conta_mt5') { // v1741: avisos do fiscal do stop; a tabela não existe no Supabase, então sem a ligação responde vazio
    const desde = f.desde ? new Date(f.desde).toISOString() : '';
    return resposta(sync && typeof sync.alertasStop === 'function' ? await sync.alertasStop(f.uids, desde).catch(() => []) : []);
  }
  if (!sync || typeof sync.gradeOpcoes !== 'function') return null;
  const rows = await sync.gradeOpcoes(f.uids, f.desde ? new Date(f.desde).toISOString() : '');
  return resposta(rows.map(r => projeta(r, f.campos)));
}
