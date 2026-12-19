/* v1447/v1450 — Dados da memória histórica. Sem Supabase.
 *  - Catálogo de acontecimentos: público, do worker (GET /v1/historico), guardado 7 dias no aparelho.
 *  - Preços: candles diários públicos (/v1/candles), medidos aqui e guardados no IndexedDB (reação fechada não muda mais).
 *  - Opiniões registradas antes (Conselho, Áurea, teses): arquivo só de acréscimo neste aparelho, com corrente de hashes.
 *  - Backup: exportar e importar um arquivo JSON (opiniões, investigações, livro de registros e conhecimento do cérebro central).
 * Sem timers contínuos nem polling: tudo roda quando a pessoa abre ou pergunta, com AbortController.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioHistoricoDados = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  const VERSAO = 1452;
  /* Catálogo mínimo aceito do cache: o da v1450 traz eventos novos, critérios e classificação. */
  const CATALOGO_MIN = 1452;
  const PUB = 'https://diario-trader.lucianosilva43567.workers.dev';
  const MACRO_URLS = ['https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/macro-historica.json', './dados-publicos/macro-historica.json'];
  const DB = 'diario-historico-v1447';
  const TTL = { catalogo: 7 * 864e5, aberto: 6 * 36e5, hoje: 6 * 36e5 };
  const LIM = { ativosPorEvento: 5, opinioes: 3000, investigacoes: 30, ligacoes: 300 };
  const M = () => root.DiarioHistoricoMotor;
  const CO = () => root.DiarioHistoricoConceitos;
  const KB = () => root.DiarioCentralConhecimento;
  const MEM = () => root.DiarioCentralMemoria;
  const A = () => root.DiarioCentralAtivos;
  const fin = (x) => typeof x === 'number' && Number.isFinite(x);
  const dia = (ms) => new Date(ms).toISOString().slice(0, 10);
  const somaDias = (d, n) => dia(Date.parse(d + 'T12:00:00Z') + n * 864e5);
  function dono() { try { return (typeof syncOwner === 'function' && syncOwner()) || (typeof SESS !== 'undefined' && SESS?.uid) || 'local'; } catch { return 'local'; } }
  function hash(s) { let h = 0x811c9dc5; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36); }

  /* ---------- IndexedDB (cai para memória quando não existe, ex.: testes) ---------- */
  const mem = { kv: new Map(), opinioes: new Map() };
  let dbp = null;
  function abrir() {
    if (!root.indexedDB) return Promise.resolve(null);
    if (!dbp) dbp = new Promise((ok) => {
      try {
        const r = root.indexedDB.open(DB, 1);
        r.onupgradeneeded = () => { const b = r.result; if (!b.objectStoreNames.contains('kv')) b.createObjectStore('kv', { keyPath: 'k' }); if (!b.objectStoreNames.contains('opinioes')) b.createObjectStore('opinioes', { keyPath: 'id' }); };
        r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); r.onblocked = () => ok(null);
      } catch { ok(null); }
    });
    return dbp;
  }
  async function op(store, modo, fn) {
    const b = await abrir();
    if (!b) return fn(null, mem[store]);
    return new Promise((ok, no) => { try { const tr = b.transaction(store, modo), r = fn(tr.objectStore(store)); if (r && 'onsuccess' in r) { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); } else { tr.oncomplete = () => ok(r); tr.onerror = () => no(tr.error); } } catch (e) { no(e); } });
  }
  const pref = (k) => dono() + '|' + k;
  async function kvGet(k) { try { return await op('kv', 'readonly', (s, m) => (s ? s.get(pref(k)) : m.get(pref(k)))) || null; } catch { return null; } }
  async function kvSet(k, v) { const rec = { k: pref(k), v, em: Date.now() }; try { await op('kv', 'readwrite', (s, m) => (s ? s.put(rec) : m.set(rec.k, rec))); } catch {} return rec; }
  /* Preços e catálogo são públicos: chave sem dono, para não baixar duas vezes no mesmo aparelho. */
  async function pubGet(k) { try { return await op('kv', 'readonly', (s, m) => (s ? s.get('pub|' + k) : m.get('pub|' + k))) || null; } catch { return null; } }
  async function pubSet(k, v) { const rec = { k: 'pub|' + k, v, em: Date.now() }; try { await op('kv', 'readwrite', (s, m) => (s ? s.put(rec) : m.set(rec.k, rec))); } catch {} return rec; }

  async function getJSON(url, signal) {
    const r = await root.fetch(url, { signal, headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }

  /* ---------- Catálogo ---------- */
  async function catalogo({ signal, forcar = false } = {}) {
    const c = await pubGet('catalogo');
    if (c && !forcar && Date.now() - c.em < TTL.catalogo && c.v?.versao >= CATALOGO_MIN) return c.v;
    try { const j = await getJSON(PUB + '/v1/historico', signal); if (Array.isArray(j?.eventos)) { await pubSet('catalogo', j); return j; } } catch (e) { if (signal?.aborted) throw e; }
    return c?.v || null;
  }

  /* v1452: macro histórica mensal (Pages, gerada pela Action com BCB, Tesouro, FRED e Yahoo). Baixa só quando uma
     investigação é aberta e guarda por 1 dia; sem conexão, a comparação macro vira limitação explícita. */
  async function macroHistorica({ signal } = {}) {
    const c = await pubGet('macroHist');
    if (c && Date.now() - c.em < 864e5 && c.v?.series) return c.v;
    for (const url of MACRO_URLS) {
      try { const j = await getJSON(url, signal); if (j?.series && typeof j.series === 'object') { await pubSet('macroHist', j); return j; } } catch (e) { if (signal?.aborted) throw e; }
    }
    return c?.v || null;
  }

  async function juntarMacro(macroP, cicloP) {
    const [m, c] = await Promise.all([macroP, cicloP]);
    if (!m && !c) return null;
    return c ? { ...(m || {}), ciclo: c } : m;
  }

  /* ---------- Preços ---------- */
  async function candles(ativo, de, ate, { signal } = {}) {
    const k = 'c:' + ativo + ':' + de + ':' + ate;
    const c = await pubGet(k);
    const fechado = Date.parse(ate) + 3 * 864e5 < Date.now();
    if (c && (c.v?.fechado || Date.now() - c.em < TTL.aberto)) return c.v.rows;
    try {
      const j = await getJSON(`${PUB}/v1/candles?ativo=${encodeURIComponent(ativo)}&de=${de}&ate=${ate}`, signal);
      const rows = Array.isArray(j?.candles) ? j.candles : [];
      if (rows.length) await pubSet(k, { rows, fechado, fonte: j.fonte || 'Yahoo Finance' });
      return rows;
    } catch (e) { if (signal?.aborted) throw e; return c?.v?.rows || []; }
  }
  /* Uma janela cobre o cenário da véspera (≈11 meses antes) e a reação (30 pregões depois). */
  const janelaEvento = (d) => ({ de: somaDias(d, -330), ate: somaDias(d, 50) });

  async function reacoes(ev, { signal, ativos = null } = {}) {
    const lista = (ativos || ev.ativos || ['IBOV']).slice(0, LIM.ativosPorEvento), out = {};
    const { de, ate } = janelaEvento(ev.d);
    await Promise.all(lista.map(async (tk) => {
      const k = 'r:' + ev.id + ':' + tk;
      const c = await pubGet(k);
      if (c?.v?.completo) { out[tk] = c.v; return; }
      const r = M().reacao(await candles(tk, de, ate, { signal }), ev.d);
      if (r) { out[tk] = r; if (r.completo) await pubSet(k, r); }
    }));
    return out;
  }

  /* Cenário na véspera da data (só pregões anteriores). Para hoje, guarda por 6 horas. */
  async function cenarioEm(d, selic, { signal } = {}) {
    const k = 'cen:' + d;
    const c = await pubGet(k);
    const fechado = Date.parse(d) + 2 * 864e5 < Date.now();
    if (c && (fechado || Date.now() - c.em < TTL.hoje)) return { ...c.v, selic: selic || c.v.selic };
    const de = somaDias(d, -330), ate = d;
    const [ib, dol] = await Promise.all([candles('IBOV', de, ate, { signal }), candles('USDBRL', de, ate, { signal })]);
    const cen = M().cenario(ib, dol, d, selic);
    if (fin(cen.distMM200)) await pubSet(k, cen);
    return cen;
  }
  /* Selic de hoje: o número oficial que o app já carrega (DiarioMacroFiscal); direção pela última decisão do catálogo. */
  function selicHoje(cat) {
    const ult = (cat?.eventos || []).filter((e) => e.copom).sort((a, b) => b.d.localeCompare(a.d))[0];
    let mf = null;
    try { mf = typeof root.DiarioMacroFiscal === 'function' ? root.DiarioMacroFiscal() : root.DiarioMacroFiscal; } catch {} // v1637: função ou objeto
    const v = Number(mf?.brasil?.selic_meta?.valor);
    return { valor: fin(v) && v > 0 ? v : ult?.selicDepois ?? null, direcao: ult?.direcaoDecisao || null, desde: ult?.d || null };
  }
  async function cenarioHoje(cat, { signal } = {}) { return cenarioEm(dia(Date.now() + 864e5), selicHoje(cat), { signal }); }

  /* ---------- Arquivo de opiniões (só acréscimo) ---------- */
  async function opTodas() { try { const all = await op('opinioes', 'readonly', (s, m) => (s ? s.getAll() : [...m.values()])); return (all || []).filter((x) => x.dono === dono()); } catch { return []; } }
  async function opPut(rec) { try { await op('opinioes', 'readwrite', (s, m) => (s ? s.put(rec) : m.set(rec.id, rec))); } catch {} }

  /* Copia para o arquivo o que o Conselho, a Áurea e as teses disseram, com a data em que disseram.
   * O que já está no arquivo nunca é reescrito: uma opinião nova vira um registro novo. */
  async function arquivarOpinioes() {
    const ja = await opTodas(), ids = new Set(ja.map((x) => x.id));
    let cab = (await kvGet('opCabeca'))?.v || '0', novos = 0;
    const add = async (r) => {
      const id = hash([r.fonte, r.empresa, r.chave, r.versao, r.em].join('|'));
      if (ids.has(id)) return;
      const rec = { id, dono: dono(), ...r, prev: cab };
      rec.h = hash(cab + JSON.stringify([rec.empresa, rec.tk, rec.origem, rec.titulo, rec.resumo, rec.direcao, rec.em]));
      cab = rec.h; ids.add(id); novos++;
      await opPut(rec);
    };
    const kb = KB();
    if (kb?.empresas && kb?.linha) {
      for (const emp of kb.empresas()) {
        for (const it of kb.linha(emp, { tipo: ['conselho', 'aurea', 'tese', 'cenario'], limite: 80 })) {
          const vers = [{ versao: it.versao, em: it.atualizadoEm, titulo: it.titulo, resumo: it.resumo }, ...(it.historico || [])];
          for (const v of vers) await add({ fonte: 'conhecimento', empresa: emp, tk: it.tk || A()?.tickersDe?.(emp)?.[0] || null, chave: it.chave, versao: v.versao, origem: it.modulo || it.tipo, tipo: it.tipo, titulo: v.titulo, resumo: v.resumo, natureza: it.natureza, em: v.em, link: it.link || null });
        }
      }
    }
    const regs = MEM()?.registros?.() || [];
    for (const p of regs) if (p.tipo === 'previsao') await add({ fonte: 'memoria', empresa: p.empresa, tk: p.tk, chave: p.id, ref: p.id, versao: 1, origem: p.origem, tipo: 'previsao', titulo: p.afirmacao || (p.direcao + ' em ' + p.horizonteDias + ' dias'), resumo: p.afirmacao || '', direcao: p.direcao, horizonteDias: p.horizonteDias, em: p.em ? new Date(p.em).toISOString() : null });
    if (novos) await kvSet('opCabeca', cab);
    return { novos, total: ids.size };
  }
  /* Confere a corrente do arquivo: uma edição manual quebra os hashes seguintes. */
  async function verificarOpinioes() {
    const L = (await opTodas()).sort((a, b) => String(a.em || '').localeCompare(String(b.em || '')));
    const porPrev = new Map(L.map((x) => [x.prev, x]));
    let ok = 0;
    for (const r of L) { const h = hash(r.prev + JSON.stringify([r.empresa, r.tk, r.origem, r.titulo, r.resumo, r.direcao, r.em])); if (h === r.h) ok++; }
    return { ok: ok === L.length, conferidos: ok, total: L.length, encadeados: porPrev.size };
  }
  /* Opiniões registradas ANTES de uma data para os ativos do acontecimento, com o resultado conferido depois. */
  async function opinioesAntes(ativos, d) {
    const set = new Set((ativos || []).map((t) => String(t).toUpperCase()));
    const regs = MEM()?.registros?.() || [];
    return (await opTodas())
      .filter((x) => x.em && x.em.slice(0, 10) < d && (set.has(String(x.tk || '').toUpperCase()) || (A()?.idDe && [...set].some((t) => A().idDe(t) === x.empresa))))
      .sort((a, b) => String(b.em).localeCompare(String(a.em)))
      .slice(0, 6)
      .map((x) => (x.ref ? M().opiniaoComResultado(x, regs) : x));
  }

  /* ---------- Livros da biblioteca (só trechos locais, sem IA) ----------
   * v1450: busca associativa no aparelho (conceitos + palavras), com autor, capítulo e página quando existem.
   * Se a biblioteca ainda não tiver a busca nova, cai na busca antiga por palavras. Nada sai do aparelho. */
  async function buscarLivros(consulta, { conceitos = [], limite = 4 } = {}) {
    const b = root.DiarioCerebroIA;
    if (!b?.api) return [];
    try {
      const r = await b.api({ acao: 'buscar_conceitos', consulta: String(consulta || '').slice(0, 600), conceitos, limite });
      /* Só vale a resposta da busca por conceitos (local:true); biblioteca antiga ou sem resultado cai na busca por palavras, também local. */
      if (r?.local === true && Array.isArray(r.trechos) && r.trechos.length) return r.trechos;
    } catch {}
    try {
      const r = await b.api({ acao: 'buscar', consulta: String(consulta || '').slice(0, 240) });
      const vistos = new Set();
      return (r?.trechos || []).filter((t) => !vistos.has(t.titulo_obra) && vistos.add(t.titulo_obra)).slice(0, 3)
        .map((t) => ({ obra: String(t.titulo_obra || 'Livro'), obra_id: t.obra_id || null, autor: null, capitulo: null, pagina: null, referencia: String(t.titulo_obra || 'Livro') + ' · página não disponível', trecho: String(t.conteudo_chunk || '').replace(/\s+/g, ' ').slice(0, 420), relevancia: Math.round((t.similarity || 0) * 100), conceitos: [], porque: 'Palavras em comum com a pergunta.', camada: 'principio_teorico' }));
    } catch { return []; }
  }
  async function livros(ev, pergunta = '') {
    const conceitos = CO()?.conceitosDoEvento?.(ev) || [];
    const consulta = [pergunta, ...(ev?.temas || []).slice(0, 5)].join(' ').slice(0, 600);
    const r = await buscarLivros(consulta, { conceitos: conceitos.slice(0, 4), limite: 4 });
    return r.map((t) => ({ ...t, eventoId: ev?.id || null }));
  }

  /* ---------- Investigação completa ---------- */
  async function investigar({ pergunta = '', tk = null, eventoId = null, signal } = {}) {
    const cat = await catalogo({ signal });
    if (!cat) return { erro: 'Sem conexão para baixar o catálogo de acontecimentos.' };
    const q = M().interpretarPergunta(pergunta);
    const alvo = (tk || q.tickers[0] || null);
    const focos = M().foco ? M().foco(pergunta) : [];
    let setor = null; try { setor = alvo && A()?.perfil ? (A().perfil(alvo)?.setor || null) : null; } catch {}
    const contexto = { causa: (M().CAUSA_POR_TIPO || {})[q.tipo] || null, tk: alvo, setor };
    let parecidos;
    if (eventoId) {
      const base = cat.eventos.find((e) => e.id === eventoId);
      if (!base) return { erro: 'Acontecimento não encontrado no catálogo.' };
      const outros = M().buscarParecidos(cat, { tipo: base.tipo, tk: alvo, palavras: base.temas.map((t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()), excluirId: base.id, limite: 4 });
      parecidos = [{ ev: base, score: 99, porque: ['acontecimento escolhido'] }, ...outros];
    } else {
      parecidos = M().buscarParecidos(cat, { tk: alvo, tipos: q.tipos, palavras: q.palavras, limite: 6 });
      if (q.ano) parecidos.sort((a, b) => (b.ev.d.startsWith(q.ano) ? 1 : 0) - (a.ev.d.startsWith(q.ano) ? 1 : 0));
    }
    const reac = {}, cens = {}, ops = {};
    const hojeP = cenarioHoje(cat, { signal }).catch(() => null);
    const macroP = macroHistorica({ signal }).catch(() => null);
    /* v1509: fase do ciclo econômico entra na comparação macro (sem conexão, vira limitação). */
    const cicloP = Promise.resolve(root.DiarioCicloEconomico?.carregar?.({ signal })).catch(() => null);
    for (const p of parecidos) {
      if (signal?.aborted) throw new DOMException('abortado', 'AbortError');
      const extra = focos.includes('juros_dolar') ? ['USDBRL'] : [];
      const ativos = [...new Set([alvo, ...extra, 'IBOV', ...(p.ev.ativos || [])].filter(Boolean))].slice(0, LIM.ativosPorEvento);
      const [r, c, o] = await Promise.all([reacoes(p.ev, { signal, ativos }), cenarioEm(p.ev.d, p.ev.selic, { signal }).catch(() => null), opinioesAntes(ativos, p.ev.d)]);
      reac[p.ev.id] = r; cens[p.ev.id] = c; ops[p.ev.id] = o;
    }
    const lv = await livros(parecidos[0]?.ev, pergunta);
    const resp = M().responder({ pergunta, alvo, parecidos, reacoes: reac, cenarios: cens, hoje: await hojeP, opinioes: ops, livros: lv, contexto, macro: await juntarMacro(macroP, cicloP) });
    resp.catalogoVersao = cat.versao; resp.em = new Date().toISOString();
    resp.criterios = cat.criterios || null;
    resp.ligacoes = M().ligacoes ? M().ligacoes(resp) : [];
    await guardarInvestigacao(resp);
    await guardarLigacoes(resp.ligacoes);
    ligarCentral(resp);
    return resp;
  }

  /* Memória associativa no cérebro central: o mesmo precedente aparece na Visão integrada e no Conselho. */
  function ligarCentral(resp) {
    const kb = KB(), linha = M().resumoCentral(resp);
    if (!kb?.registrar || !linha || !A()?.idDe?.(resp.alvo)) return;
    try {
      kb.registrar({ tk: resp.alvo, tipo: 'cenario', modulo: 'historico', chave: 'historico:' + (resp.linhas[0]?.tipo || 'geral'),
        titulo: 'Precedente histórico: ' + (resp.linhas[0]?.titulo || 'acontecimentos parecidos'), resumo: linha,
        valor: { estatistica: resp.reacao.estatistica, eventos: resp.linhas.map((l) => ({ id: l.id, data: l.data })), cenario: resp.cenario.maisParecido ? { score: resp.cenario.maisParecido.score, importantes: resp.cenario.maisParecido.importantes } : null,
          comparabilidade: resp.maisParecido ? resp.maisParecido.grauTexto + ' (' + resp.maisParecido.titulo + ')' : null, catalogoVersao: resp.catalogoVersao || null },
        natureza: 'dado_real', validacao: 'fonte_unica', fonte: 'Memória histórica do app (candles diários públicos)' });
    } catch {}
  }

  async function guardarInvestigacao(resp) {
    const L = (await kvGet('investigacoes'))?.v || [];
    const enxuta = { pergunta: resp.pergunta, alvo: resp.alvo, em: resp.em, eventos: resp.linhas.map((l) => ({ id: l.id, data: l.data, titulo: l.titulo })), estatistica: resp.reacao.estatistica, cenario: resp.cenario.maisParecido ? { id: resp.cenario.maisParecido.id, score: resp.cenario.maisParecido.score, leitura: resp.cenario.maisParecido.leitura } : null };
    await kvSet('investigacoes', [enxuta, ...L.filter((x) => !(x.pergunta === enxuta.pergunta && x.alvo === enxuta.alvo))].slice(0, LIM.investigacoes));
  }
  async function investigacoes() { return (await kvGet('investigacoes'))?.v || []; }

  /* ---------- Ligações rastreáveis (só neste aparelho) ---------- */
  async function guardarLigacoes(novas) {
    if (!Array.isArray(novas) || !novas.length) return 0;
    const L = (await kvGet('ligacoes'))?.v || [];
    const ids = new Set(L.map((x) => x.id)), em = new Date().toISOString();
    const add = novas.filter((x) => x && x.id && !ids.has(x.id)).map((x) => ({ ...x, em }));
    if (add.length) await kvSet('ligacoes', [...add, ...L].slice(0, LIM.ligacoes));
    return add.length;
  }
  async function ligacoes({ eventoId = null, obra = null } = {}) {
    const L = (await kvGet('ligacoes'))?.v || [];
    return L.filter((x) => (!eventoId || x.evento?.id === eventoId) && (!obra || x.obra === obra));
  }

  /* ---------- Qualidade das análises (lê o livro de registros; não grava nada) ---------- */
  async function qualidade({ signal } = {}) {
    const regs = MEM()?.registros?.() || [];
    let cat = null; try { cat = await catalogo({ signal }); } catch {}
    const evs = (cat?.eventos || []).slice().sort((a, b) => b.d.localeCompare(a.d));
    /* Tipo do acontecimento: o que foi gravado junto com a previsão; senão, o acontecimento do catálogo
     * com o mesmo ativo nos 10 dias ANTES do registro (o contexto em que a previsão foi feita, nunca depois). */
    const eventoDe = (p) => {
      const d = new Date(p.em).toISOString().slice(0, 10), ini = somaDias(d, -10);
      const e = evs.find((x) => x.d <= d && x.d >= ini && (x.ativos || []).includes(String(p.tk || '').toUpperCase()));
      return e ? e.tipo : null;
    };
    const q = M().qualidade(regs, { eventoDe });
    q.integridade = MEM()?.verificar?.() || null;
    return q;
  }

  /* ---------- Backup local (exportar e importar) ---------- */
  const lsKey = (pre) => pre + dono();
  function lsLer(k) { try { return JSON.parse(root.localStorage?.getItem(k) || 'null'); } catch { return null; } }
  async function exportar() {
    await arquivarOpinioes().catch(() => {});
    return {
      app: 'diario-trader', tipo: 'memoria-historica', versao: VERSAO, em: new Date().toISOString(),
      opinioes: await opTodas(), investigacoes: await investigacoes(), ligacoes: (await kvGet('ligacoes'))?.v || [],
      memoria: lsLer(lsKey('central-memoria-v1446:')), conhecimento: lsLer(lsKey('central-conhecimento-v1446:')),
    };
  }
  /* Importa sem apagar nada: opiniões e investigações somam; livro de registros e conhecimento só entram se o aparelho estiver vazio
   * (juntar duas correntes de hashes quebraria a conferência). */
  async function importar(j) {
    if (!j || j.tipo !== 'memoria-historica' || !Array.isArray(j.opinioes)) return { ok: false, erro: 'Arquivo não é um backup da memória histórica.' };
    const ja = new Set((await opTodas()).map((x) => x.id));
    let op1 = 0;
    for (const r of j.opinioes) if (r && r.id && !ja.has(r.id)) { await opPut({ ...r, dono: dono() }); op1++; }
    const inv = await investigacoes(), chaves = new Set(inv.map((x) => x.pergunta + '|' + x.alvo));
    const novasInv = (j.investigacoes || []).filter((x) => x && !chaves.has(x.pergunta + '|' + x.alvo));
    if (novasInv.length) await kvSet('investigacoes', [...inv, ...novasInv].slice(0, LIM.investigacoes));
    const lg = Array.isArray(j.ligacoes) ? await guardarLigacoes(j.ligacoes) : 0;
    const extra = [];
    const vazio = (k) => { const v = lsLer(k); return !v || (Array.isArray(v) ? !v.length : !Object.keys(v).length); };
    try {
      if (j.memoria && vazio(lsKey('central-memoria-v1446:'))) { root.localStorage.setItem(lsKey('central-memoria-v1446:'), JSON.stringify(j.memoria)); extra.push('livro de registros'); }
      if (j.conhecimento && vazio(lsKey('central-conhecimento-v1446:'))) { root.localStorage.setItem(lsKey('central-conhecimento-v1446:'), JSON.stringify(j.conhecimento)); KB()?.limparCache?.(); extra.push('conhecimento do cérebro central'); }
    } catch {}
    return { ok: true, opinioes: op1, investigacoes: novasInv.length, ligacoes: lg, extra };
  }

  return Object.freeze({ VERSAO, CATALOGO_MIN, PUB, LIM, catalogo, macroHistorica, candles, reacoes, cenarioEm, cenarioHoje, selicHoje, arquivarOpinioes, verificarOpinioes, opinioesAntes, livros, buscarLivros, investigar, investigacoes, ligacoes, qualidade, exportar, importar, _janelaEvento: janelaEvento });
});
