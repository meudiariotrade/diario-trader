/* v1494 — Meus Estudos (Research › Carteiras › Laboratório).
 * Estudos gráficos pessoais por ativo: prints, "Minha leitura do mercado", níveis de Fibonacci com preços digitados
 * ou confirmados pelo usuário, alertas de preço e avaliações encadeadas (Avaliação 001, 002…), nunca sobrescritas.
 * - Dados: só neste aparelho (IndexedDB 'diario-meus-estudos-v1494', separado por conta). Nada vai ao Supabase.
 * - Cotação dos alertas: a camada única que já existe (DiarioPreco: Profit primeiro; DiarioMarketData para índices
 *   e futuros), validada pela Central de Qualidade (DiarioQualidadeDados). Sem cotação válida e com horário, não dispara.
 * - Vigia: roda no ciclo de 2 s que a barra de cotações já tem (tape-live), sem timer próprio nem rede nova.
 * - v1501: com a conta conectada, a lista de alertas ativos (ativo, nível, tipo, id do estudo e a inscrição de push
 *   do aparelho) vai para o KV privado do diario-sync; o cron do diario-radar confere a cada 5 min no pregão e avisa
 *   por push com o app fechado. Cada print ganha cópia no armazenamento privado (DiarioArquivos, bucket "fotos") e
 *   volta de lá se sumir do aparelho. Ainda nada vai ao Supabase.
 * - Separado do Research: não lê nem altera cálculos fundamentalistas, quant, recomendações ou teses automáticas.
 */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioMeusEstudos = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 'v1494';
  const DB = 'diario-meus-estudos-v1494';
  const NIVEIS = Object.freeze([0, 23.6, 38.2, 50, 61.8, 78.6, 100, 127.2, 161.8, 261.8]);
  const EXTENSOES = new Set([127.2, 161.8, 261.8]);
  const MODOS = Object.freeze({ atingir: 'Atingir', acima: 'Cruzar para cima', abaixo: 'Cruzar para baixo' });
  const TFS = ['1 min', '5 min', '15 min', '60 min', 'Diário', 'Semanal', 'Mensal'];
  const TOQUE = 0.0005;   // 0,05% do nível conta como "atingiu"
  const REARME = 0.005;   // o alerta só volta a valer depois que o preço se afasta 0,5% do nível
  const VIGIA_MS = 10000;
  const MAX_IMG = 1150000;
  const MAX_ARQ = 25 * 1024 * 1024;
  const LEITURA = Object.freeze([
    ['enxergando', 'O que estou enxergando'],
    ['principal', 'Cenário principal'],
    ['alternativo', 'Cenário alternativo'],
    ['regioes', 'Regiões importantes'],
    ['espero', 'O que espero que aconteça'],
    ['invalida', 'O que invalidaria minha leitura'],
    ['sinais', 'Sinais que vou acompanhar'],
  ]);
  const ESTRUTURA = Object.freeze([
    ['suportes', 'Suportes'],
    ['resistencias', 'Resistências'],
    ['tendencia', 'Tendências e estruturas'],
    ['entradas', 'Possíveis entradas'],
    ['saidas', 'Possíveis saídas'],
  ]);
  const RESULTADOS = Object.freeze({ '': 'Ainda em aberto', sim: 'Confirmou', parcial: 'Confirmou em parte', nao: 'Não confirmou' });
  const LS_ABA = 'me1494:aba', LS_RASC = 'me1494:rascunho:';

  /* ---------------- utilidades ---------------- */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  function num(v) {
    if (fin(v)) return v;
    let s = String(v ?? '').trim().replace(/\s|R\$|US\$/g, '');
    if (!s) return null;
    if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); // 120.000 = cento e vinte mil
    else s = s.replace(',', '.');
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }
  function fmtPx(n) {
    if (!fin(n)) return '—';
    const a = Math.abs(n);
    return n.toLocaleString('pt-BR', { minimumFractionDigits: a >= 1000 ? 0 : 2, maximumFractionDigits: a >= 1000 ? 2 : a < 10 ? 4 : 2 });
  }
  const fmtPct = (p) => String(p).replace('.', ',') + '%';
  function fmtData(t, comHora = true) {
    const d = new Date(typeof t === 'number' ? t : Date.parse(t || ''));
    if (!Number.isFinite(d.getTime())) return '—';
    const o = { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' };
    if (comHora) Object.assign(o, { hour: '2-digit', minute: '2-digit' });
    return d.toLocaleString('pt-BR', o);
  }
  const fmtHora = (t) => { const d = new Date(Date.parse(t || '')); return Number.isFinite(d.getTime()) ? d.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }) : '—'; };
  /** Data e hora de agora em São Paulo, no formato do campo datetime-local. */
  function agoraLocal(agora = Date.now()) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(agora)).map((x) => [x.type, x.value]));
    return p.year + '-' + p.month + '-' + p.day + 'T' + p.hour + ':' + p.minute;
  }
  /** Horário local de São Paulo (campo datetime-local) para milissegundos. */
  function deLocal(s) { const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(String(s || '')); const t = m ? Date.parse(m[1] + 'T' + m[2] + ':00-03:00') : NaN; return Number.isFinite(t) ? t : null; }
  const norm = (tk) => String(tk || '').toUpperCase().trim().replace(/\.SA$/, '').replace(/[^A-Z0-9.^=_!:-]/g, '').slice(0, 24);
  const novoId = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const n3 = (n) => String(n).padStart(3, '0');
  function dono() {
    try { return (typeof syncOwner === 'function' && syncOwner()) || (typeof SESS !== 'undefined' && SESS?.uid) || 'local'; } catch { return 'local'; }
  }
  function hash(s) { let h = 0; for (let i = 0; i < s.length; i += 7) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36) + s.length.toString(36); }
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const corta = (s, n) => { const t = String(s ?? ''); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

  /* ---------------- armazenamento (IndexedDB, por conta) ---------------- */
  let dbP = null;
  function abrirDb() {
    if (dbP) return dbP;
    dbP = new Promise((resolve) => {
      try {
        const idb = w.indexedDB; if (!idb) return resolve(null);
        const r = idb.open(DB, 1);
        r.onupgradeneeded = () => {
          const db = r.result;
          const cria = (nome, idx) => { if (!db.objectStoreNames.contains(nome)) db.createObjectStore(nome, { keyPath: 'id' }).createIndex(idx, idx); };
          cria('estudos', 'owner'); cria('prints', 'estudo'); cria('disparos', 'estudo');
        };
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => resolve(null);
        r.onblocked = () => resolve(null);
      } catch { resolve(null); }
    });
    return dbP;
  }
  /** Uma transação; fn recebe as stores e pode devolver um pedido cujo resultado é retornado. */
  async function tx(stores, modo, fn) {
    const db = await abrirDb();
    if (!db) throw new Error('O armazenamento deste aparelho não está disponível (navegação privada?). Nada foi salvo.');
    const lista = [].concat(stores);
    const t = db.transaction(lista, modo);
    const fim = new Promise((ok, no) => { t.oncomplete = () => ok(); t.onerror = () => no(t.error || new Error('Falha ao gravar')); t.onabort = () => no(t.error || new Error('Gravação cancelada (espaço cheio?)')); });
    const os = Object.fromEntries(lista.map((n) => [n, t.objectStore(n)]));
    const r = fn(os);
    let v;
    if (r && typeof r === 'object' && 'onsuccess' in r) v = await new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    await fim;
    return v;
  }
  let pediuPersistir = false;
  function persistir() {
    if (pediuPersistir) return; pediuPersistir = true;
    try { w.navigator?.storage?.persist?.().catch?.(() => {}); } catch {}
  }

  /* ---------------- modelo ---------------- */
  function niveisPadrao() {
    return NIVEIS.map((pct) => ({ id: 'f' + String(pct).replace('.', '_'), pct, rotulo: EXTENSOES.has(pct) ? 'Extensão' : '', preco: null, desc: '', obs: '', alerta: { on: false, modo: 'atingir' } }));
  }
  function avaliacaoVazia(n, extra = {}) {
    const agora = new Date().toISOString();
    return Object.assign({
      id: novoId('av'), n, criadaEm: agora, atualizadaEm: agora, anteriorId: null, dataHora: agoraLocal(), tf: '', preco: null, precoFonte: '', precoAt: '',
      leitura: Object.fromEntries([['livre', '']].concat(LEITURA.map(([k]) => [k, '']))),
      estrutura: Object.fromEntries(ESTRUTURA.map(([k]) => [k, ''])),
      fibo: { a0: null, a100: null, niveis: niveisPadrao() }, extras: [], prints: [], historico: [], revisao: { texto: '', resultado: '' }, fechadaEm: null,
    }, extra);
  }
  const ultima = (e) => (e?.avaliacoes || [])[e.avaliacoes.length - 1] || null;
  const editavel = (e, av) => !!(e && av && e.status === 'ativo' && av === ultima(e));
  function nomeAv(av) { return 'Avaliação ' + n3(av?.n || 1); }
  function alertasDe(av) {
    const out = [];
    for (const n of av?.fibo?.niveis || []) out.push({ ref: n, id: n.id, rotulo: 'Fibonacci ' + fmtPct(n.pct) + (n.rotulo && n.rotulo !== 'Extensão' ? ' · ' + n.rotulo : ''), preco: num(n.preco) });
    for (const x of av?.extras || []) out.push({ ref: x, id: x.id, rotulo: x.rotulo || 'Preço de alerta', preco: num(x.preco) });
    return out;
  }
  const ativos = (av) => alertasDe(av).filter((a) => a.ref.alerta?.on && a.preco > 0);
  function contaPrints(e) { return (e?.avaliacoes || []).reduce((s, av) => s + (av.prints?.length || 0), 0); }

  /** Cria a próxima avaliação a partir da anterior, sem alterar a anterior. */
  function proximaAvaliacao(anterior) {
    const base = clone(anterior);
    const av = avaliacaoVazia((anterior?.n || 0) + 1, {
      anteriorId: anterior?.id || null, tf: base.tf || '', leitura: base.leitura, estrutura: base.estrutura,
      fibo: { a0: base.fibo?.a0 ?? null, a100: base.fibo?.a100 ?? null, niveis: (base.fibo?.niveis || niveisPadrao()).map((n) => ({ ...n, alerta: { on: !!n.alerta?.on, modo: n.alerta?.modo || 'atingir' } })) },
      extras: (base.extras || []).map((x) => ({ ...x, id: novoId('x'), alerta: { on: !!x.alerta?.on, modo: x.alerta?.modo || 'atingir' } })),
    });
    av.historico = [{ em: av.criadaEm, campo: 'Avaliação', antes: '', depois: 'Criada a partir da ' + nomeAv(anterior) + ' (texto e níveis copiados para revisar)' }];
    return av;
  }

  /* Caminhos de campo: "leitura.principal", "fibo.niveis.#f38_2.preco", "extras.#x1.alerta.on". */
  function pegaCaminho(obj, path) {
    let o = obj;
    for (const p of String(path).split('.')) {
      if (o == null) return undefined;
      if (p[0] === '#') o = Array.isArray(o) ? o.find((x) => x && x.id === p.slice(1)) : undefined;
      else o = o[p];
    }
    return o;
  }
  function poeCaminho(obj, path, valor) {
    const ps = String(path).split('.');
    let o = obj;
    for (let i = 0; i < ps.length - 1; i++) {
      const p = ps[i];
      const prox = p[0] === '#' ? (Array.isArray(o) ? o.find((x) => x && x.id === p.slice(1)) : null) : o[p];
      if (prox == null) return false;
      o = prox;
    }
    o[ps[ps.length - 1]] = valor;
    return true;
  }
  const CAMPO_NUM = /(^preco$|\.preco$|^fibo\.a0$|^fibo\.a100$)/;
  function rotuloCampo(path, av) {
    const [a, b] = String(path).split('.');
    if (a === 'leitura') return b === 'livre' ? 'Minha leitura do mercado' : (LEITURA.find(([k]) => k === b)?.[1] || b);
    if (a === 'estrutura') return ESTRUTURA.find(([k]) => k === b)?.[1] || b;
    if (path === 'fibo.a0') return 'Fibonacci 0%';
    if (path === 'fibo.a100') return 'Fibonacci 100%';
    if (a === 'fibo' || a === 'extras') { const x = pegaCaminho(av, path.split('.').slice(0, 3).join('.')); const campo = path.split('.').slice(3).join('.'); const nome = a === 'fibo' ? 'Fibonacci ' + fmtPct(x?.pct) : 'Alerta ' + (x?.rotulo || ''); return nome + ' · ' + ({ preco: 'preço', desc: 'descrição', obs: 'observação', rotulo: 'identificação', 'alerta.on': 'alerta', 'alerta.modo': 'tipo de alerta' }[campo] || campo); }
    return { tf: 'Timeframe', preco: 'Preço da análise', dataHora: 'Data e hora', 'revisao.texto': 'O que aconteceu desde a anterior', 'revisao.resultado': 'Resultado da anterior' }[path] || path;
  }
  /** Aplica o rascunho na avaliação (cópia) e devolve as alterações relevantes. */
  function aplicaRascunho(av, form, agora = new Date().toISOString()) {
    const novo = clone(av), mud = [];
    for (const [path, bruto] of Object.entries(form || {})) {
      const antes = pegaCaminho(novo, path);
      let valor = bruto;
      if (CAMPO_NUM.test(path)) valor = num(bruto);
      else if (/alerta\.on$/.test(path)) valor = !!bruto;
      else if (typeof valor === 'string') valor = valor.slice(0, 4000);
      if (antes === valor || (antes == null && (valor === '' || valor == null))) continue;
      if (!poeCaminho(novo, path, valor)) continue;
      const txt = (v) => (typeof v === 'boolean' ? (v ? 'ligado' : 'desligado') : fin(v) ? fmtPx(v) : /alerta\.modo$/.test(path) ? (MODOS[v] || v) : corta(v ?? '', 300));
      mud.push({ em: agora, campo: rotuloCampo(path, novo), antes: txt(antes), depois: txt(valor) });
    }
    if (form && 'preco' in form && fin(novo.preco) && novo.preco !== av.preco && !('precoFonte' in form)) { novo.precoFonte = 'Digitado'; novo.precoAt = agora; }
    if (form && 'precoFonte' in form) { novo.precoFonte = String(form.precoFonte || ''); novo.precoAt = String(form.precoAt || ''); }
    if (mud.length) { novo.atualizadaEm = agora; novo.historico = (novo.historico || []).concat(mud).slice(-300); }
    return { av: novo, mudancas: mud };
  }

  /** Preços dos níveis pelas âncoras (mesma convenção do Fibonaccing por print: 0% = início da perna, 100% = fim). */
  function calcularFibo(a0, a100, pcts = NIVEIS) {
    const a = num(a0), b = num(a100);
    if (!(a > 0) || !(b > 0) || a === b) return null;
    return pcts.map((p) => ({ pct: p, preco: Math.round((a + (b - a) * p / 100) * 1e6) / 1e6 }));
  }

  /* ---------------- cotação (camada única existente) e alertas ---------------- */
  const BR_RE = /^[A-Z][A-Z0-9]{3}\d{1,2}[A-Z]?$/;
  function cotacao(tk) {
    const t = norm(tk); if (!t) return null;
    const P = w.DiarioPreco, M = w.DiarioMarketData;
    const pega = (x) => (x && num(x.px) > 0 ? { px: num(x.px), d1: num(x.d1), at: x.at || x.horarioPreco || null, fonte: x.fonte || x.src || null } : null);
    let temMd = false; try { temMd = !!M?.has?.(t); } catch {}
    if (BR_RE.test(t) || !temMd) { try { const q = pega(P?.get?.(t)); if (q) return q; } catch {} }
    if (temMd) { try { return pega(M.get(t)); } catch {} }
    return null;
  }
  /** Só deixa o alerta usar a cotação com horário e aprovada pela Central de Qualidade. */
  function validar(q, agora = Date.now()) {
    if (!q || !(q.px > 0)) return { ok: false, motivo: 'Sem cotação para este ativo agora' };
    const t = Date.parse(q.at || '');
    if (!Number.isFinite(t)) return { ok: false, motivo: 'Cotação sem horário: alertas aguardam' };
    const Q = w.DiarioQualidadeDados;
    if (Q?.avaliarCotacao) {
      const r = Q.avaliarCotacao({ px: q.px, at: q.at, fonte: q.fonte, d1: q.d1 }, [], agora);
      const ok = r?.estado === 'OPERACIONAL' || r?.estado === 'ATENCAO';
      return { ok, estado: r?.estado || '', motivo: ok ? '' : ((r?.motivos || []).join('; ') || 'Cotação não validada') };
    }
    const ok = agora - t <= 20 * 60e3 && t <= agora + 5 * 60e3;
    return { ok, motivo: ok ? '' : 'Cotação antiga: alertas aguardam' };
  }
  /** Decide se o alerta dispara. estado = { lado, armado } do último ciclo. Não repete enquanto o preço fica na região. */
  function avaliarAlerta(estado, px, nivel, modo) {
    const lado = px >= nivel ? 'acima' : 'abaixo';
    const dist = Math.abs(px / nivel - 1);
    const prev = estado?.lado || null;
    let armado = estado?.armado !== false;
    let dispara = false;
    if (!prev) { if (modo === 'atingir' && dist < REARME) armado = false; return { lado, armado, dispara }; }
    if (!armado && dist >= REARME) armado = true;
    if (armado) {
      if (modo === 'atingir') dispara = prev !== lado || dist <= TOQUE;
      else if (modo === 'acima') dispara = prev === 'abaixo' && lado === 'acima';
      else if (modo === 'abaixo') dispara = prev === 'acima' && lado === 'abaixo';
    }
    if (dispara) armado = false;
    return { lado, armado, dispara };
  }

  /* ---------------- v1501: chaves e regras da nuvem (puras; testadas em node) ---------------- */
  /** Hash de todos os caracteres (FNV-1a). O hash() acima pula caracteres e serve só para achar prints repetidos. */
  function hashTudo(s) { let h = 2166136261; const t = String(s ?? ''); for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36) + t.length.toString(36); }
  /** Identifica o alerta entre estudos e avaliações (os ids dos níveis do Fibonacci se repetem entre estudos). */
  const chaveAlerta = (e, av, a) => String(e?.id || '') + '.' + String(av?.id || '') + '.' + String(a?.id || '');
  /** O que vai para a nuvem: só ativo, nível, tipo, identificação curta e o id do estudo. Nada de leitura, prints ou notas. */
  function listaAlertasNuvem(estudos) {
    const out = [];
    for (const e of estudos || []) {
      if (e?.status !== 'ativo') continue;
      const av = ultima(e), tk = norm(e.tk);
      if (!av || !tk) continue;
      for (const a of ativos(av)) out.push({ chave: chaveAlerta(e, av, a), tk, nivel: a.preco, modo: a.ref.alerta?.modo || 'atingir', rotulo: corta(a.rotulo, 40), estudo: String(e.id).slice(0, 40) });
    }
    return out.slice(0, 120);
  }
  /** Avisos que o servidor deu com o app fechado e que este aparelho ainda não registrou. */
  function disparosDaNuvem(estudos, estado) {
    const out = [], ea = estado?.alertas || {};
    for (const e of estudos || []) {
      if (e?.status !== 'ativo') continue;
      const av = ultima(e); if (!av) continue;
      for (const a of ativos(av)) {
        const u = ea[chaveAlerta(e, av, a)]?.ultimo;
        if (!u || u.origem !== 'nuvem' || !(Number(u.em) > 0) || !(Number(u.px) > 0)) continue;
        if (Number(a.ref.alerta?.ultimo?.em || 0) >= Number(u.em)) continue;
        out.push({ e, av, a, u });
      }
    }
    return out;
  }
  const limpaId = (s) => String(s ?? '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60) || '0';
  /** Caminho da cópia do print no armazenamento privado (bucket "fotos" do diario-sync), por conta. */
  const chavePrintNuvem = (estudoId, meta) => 'meus-estudos/' + limpaId(estudoId) + '/' + limpaId(meta?.id) + '-' + limpaId(meta?.h) + '.jpg';
  /** A cópia só vale para a versão atual do print (trocar o print pede uma cópia nova). */
  const temCopiaNuvem = (meta) => !!(meta?.nuvem?.key && meta.nuvem.h === meta.h);
  function dataUrlParaBlob(u) {
    const m = /^data:([^;,]+);base64,(.*)$/.exec(String(u || ''));
    if (!m) throw new Error('Print em formato inesperado.');
    const bin = (w.atob || globalThis.atob)(m[2]); const b = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
    return new (w.Blob || globalThis.Blob)([b], { type: m[1] });
  }
  async function blobParaDataUrl(blob, tipo = 'image/jpeg') {
    const b = new Uint8Array(await blob.arrayBuffer()); let s = '';
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    return 'data:' + tipo + ';base64,' + (w.btoa || globalThis.btoa)(s);
  }
  /** Envia a cópia. dep = { put(bucket, key, blob, token), token, agora }. Devolve a marca guardada no print. */
  async function copiarPrintNuvem(rec, meta, estudoId, dep) {
    if (!rec?.imagem || !meta?.h) throw new Error('Print sem imagem.');
    const key = chavePrintNuvem(estudoId, meta);
    await dep.put('fotos', key, dataUrlParaBlob(rec.imagem), dep.token);
    return { h: meta.h, key, em: new Date(dep.agora || Date.now()).toISOString() };
  }
  /** Traz o print de volta da nuvem e confere que é o mesmo. dep = { get(bucket, key, token), token, mini(imagem), owner }. */
  async function restaurarPrintNuvem(estudoId, av, meta, dep) {
    const key = meta?.nuvem?.key || chavePrintNuvem(estudoId, meta);
    const blob = await dep.get('fotos', key, dep.token);
    const imagem = await blobParaDataUrl(blob);
    if (hash(imagem) !== meta.h) throw new Error('A cópia da nuvem não confere com este print.');
    const mini = (await dep.mini?.(imagem)) || imagem;
    return { id: meta.id, estudo: estudoId, av: av?.id || '', owner: dep.owner, em: meta.trocadoEm || meta.em, imagem, mini, legenda: meta.legenda || '', restauradoEm: new Date(dep.agora || Date.now()).toISOString() };
  }

  /* ---------------- estado da tela ---------------- */
  const st = {
    owner: null, carregado: false, carregando: null, estudos: [], tela: 'lista', estudoId: null, avId: null,
    filtro: { tk: '', status: 'ativo', de: '', ate: '' }, novo: { tk: '', nome: '', dup: null }, form: {}, pend: [], msg: '', erro: '',
    cmp: { a: '', b: '', res: null }, disparos: [], minis: new Map(), minisPedidos: new Set(), cot: {}, entrada: null, salvando: false, rev: 0, ultVigia: 0, foco: '',
  };
  const estudoAtual = () => st.estudos.find((e) => e.id === st.estudoId) || null;
  function avAtual(e = estudoAtual()) { return e ? (e.avaliacoes.find((a) => a.id === st.avId) || ultima(e)) : null; }
  const sujo = () => Object.keys(st.form).length > 0;
  function guardaRascunho() {
    const av = avAtual(); if (!av) return;
    try { const k = LS_RASC + st.owner + ':' + av.id; if (sujo()) w.localStorage?.setItem(k, JSON.stringify(st.form)); else w.localStorage?.removeItem(k); } catch {}
  }
  function leRascunho(av) { try { const v = JSON.parse(w.localStorage?.getItem(LS_RASC + st.owner + ':' + av.id) || 'null'); return v && typeof v === 'object' ? v : null; } catch { return null; } }

  async function carregar(forcar = false) {
    const ow = dono();
    if (st.owner !== ow) { st.owner = ow; st.carregado = false; st.estudos = []; st.tela = 'lista'; st.estudoId = null; st.form = {}; st.pend = []; st.minis.clear(); st.minisPedidos.clear(); }
    if (st.carregado && !forcar) return st.estudos;
    if (st.carregando) return st.carregando;
    st.carregando = (async () => {
      try {
        const db = await abrirDb(); if (!db) { st.carregado = true; st.erro = 'Este navegador não permite guardar estudos neste aparelho.'; return []; }
        let lista = await tx('estudos', 'readonly', (s) => s.estudos.index('owner').getAll(ow)) || [];
        // Estudos feitos antes de entrar na conta passam para a conta, sem cópia duplicada.
        if (ow !== 'local') {
          const soltos = await tx('estudos', 'readonly', (s) => s.estudos.index('owner').getAll('local')) || [];
          if (soltos.length) { await tx('estudos', 'readwrite', (s) => { for (const e of soltos) { e.owner = ow; s.estudos.put(e); } }); lista = lista.concat(soltos); }
        }
        if (dono() !== ow) return [];
        st.estudos = lista.filter((e) => e && Array.isArray(e.avaliacoes) && e.avaliacoes.length).sort((a, b) => String(b.atualizadoEm).localeCompare(String(a.atualizadoEm)));
        st.carregado = true;
        return st.estudos;
      } catch (e) { st.erro = String(e?.message || e); st.carregado = true; return []; }
      finally { st.carregando = null; pinta(); }
    })();
    return st.carregando;
  }
  async function gravarEstudo(e) {
    e.owner = st.owner || dono();
    await tx('estudos', 'readwrite', (s) => s.estudos.put(e));
    persistir();
    const i = st.estudos.findIndex((x) => x.id === e.id);
    if (i >= 0) st.estudos[i] = e; else st.estudos.unshift(e);
    st.estudos.sort((a, b) => String(b.atualizadoEm).localeCompare(String(a.atualizadoEm)));
    nv.checadoEm = 0; // a lista de alertas pode ter mudado: o próximo ciclo da vigia manda para a nuvem
  }
  async function lerDisparos(id) { try { return (await tx('disparos', 'readonly', (s) => s.disparos.index('estudo').getAll(id)) || []).sort((a, b) => b.em - a.em); } catch { return []; } }
  async function lerPrint(id) { try { return await tx('prints', 'readonly', (s) => s.prints.get(id)); } catch { return null; } }
  function pedeMini(id) {
    if (!id || st.minis.has(id) || st.minisPedidos.has(id)) return;
    st.minisPedidos.add(id);
    clearTimeout(pedeMini.t);
    pedeMini.t = setTimeout(async () => {
      const ids = [...st.minisPedidos].filter((x) => !st.minis.has(x));
      for (const x of ids) { const r = await lerPrintOuNuvem(x); st.minis.set(x, r?.mini || ''); }
      st.minisPedidos.clear();
      if (ids.length) pinta();
    }, 30);
  }

  /* ---------------- vigia de alertas (no ciclo de 2 s da barra) ---------------- */
  let carregouVigia = false;
  async function registrarDisparo(e, av, a, q, agora) {
    const d = { id: novoId('d'), estudo: e.id, owner: e.owner, av: av.id, avN: av.n, alerta: a.id, tk: e.tk, rotulo: a.rotulo, nivel: a.preco, modo: a.ref.alerta?.modo || 'atingir', px: q.px, fonte: q.fonte || '', cotacaoEm: q.at || '', em: agora };
    try { await tx('disparos', 'readwrite', (s) => s.disparos.put(d)); } catch {}
    if (st.estudoId === e.id) st.disparos.unshift(d);
    const txt = e.tk + ': ' + a.rotulo + ' (' + fmtPx(a.preco) + ') · ' + (MODOS[d.modo] || d.modo).toLowerCase() + ' · preço ' + fmtPx(q.px) + (q.fonte ? ' (' + q.fonte + ')' : '');
    try { w.toast?.('Alerta do estudo: ' + txt, 9000); } catch {}
    try {
      if (w.Notification?.permission === 'granted' && w.navigator?.serviceWorker?.ready) {
        w.navigator.serviceWorker.ready.then((r) => r.showNotification('Meus Estudos · ' + e.tk, { body: a.rotulo + ' ' + (MODOS[d.modo] || '').toLowerCase() + ' em ' + fmtPx(a.preco) + '. Preço ' + fmtPx(q.px) + '.', tag: 'me-' + chaveAlerta(e, av, a), renotify: true })).catch(() => {});
      }
    } catch {}
    avisarDisparoNuvem(chaveAlerta(e, av, a), agora, q);
    return d;
  }
  /** Chamado pelo ciclo da barra de cotações. Nunca lança erro para quem chama. */
  function vigiar(agora = Date.now()) { return vigiarJa(agora).catch(() => 0); }
  let vigiando = false;
  async function vigiarJa(agora) {
    if (!w.indexedDB || vigiando) return 0;
    vigiando = true;
    try { return await vigiarCiclo(agora); } finally { vigiando = false; }
  }
  async function vigiarCiclo(agora) {
    if (!carregouVigia || st.owner !== dono()) { carregouVigia = true; await carregar(); }
    if (agora - st.ultVigia < VIGIA_MS) return 0;
    st.ultVigia = agora;
    // v1501: antes de conferir, aplica o que o servidor avisou com o app fechado (evita avisar duas vezes).
    if (agora - (nv.checadoEm || 0) >= 30e3) { nv.checadoEm = agora; await sincronizarAlertas(agora); }
    if (agora - nv.printsEm >= 10 * 60e3) enviarPrintsNuvem(agora).catch(() => 0);
    const porTk = new Map();
    for (const e of st.estudos) {
      if (e.status !== 'ativo') continue;
      const av = ultima(e); const lista = ativos(av);
      if (lista.length) porTk.set(e.tk, (porTk.get(e.tk) || []).concat(lista.map((a) => ({ e, av, a }))));
    }
    let n = 0; const sujos = new Set();
    for (const [tk, itens] of porTk) {
      const q = cotacao(tk), v = validar(q, agora);
      st.cot[tk] = { q, v, em: agora };
      if (!v.ok) continue;
      for (const { e, av, a } of itens) {
        const al = a.ref.alerta;
        const r = avaliarAlerta(al, q.px, a.preco, al.modo || 'atingir');
        if (r.lado !== al.lado || r.armado !== (al.armado !== false)) { al.lado = r.lado; al.armado = r.armado; al.ladoEm = agora; sujos.add(e); }
        if (r.dispara) {
          n++; al.disparos = (al.disparos || 0) + 1; al.ultimo = { em: agora, px: q.px, fonte: q.fonte || '' }; sujos.add(e);
          await registrarDisparo(e, av, a, q, agora);
        }
      }
    }
    for (const e of sujos) { try { await tx('estudos', 'readwrite', (s) => s.estudos.put(e)); } catch {} }
    if (n && w.document?.getElementById('me1494-in')) pinta();
    return n;
  }

  /* ---------------- v1501: alertas com o app fechado e cópia dos prints na nuvem privada ---------------- */
  const SYNC = 'https://diario-sync.lucianosilva43567.workers.dev';
  const LS_NUVEM = 'me1501:alertas:';
  const nv = { enviadoH: '', enviadoEm: 0, puxadoEm: 0, erroEm: 0, ocupado: false, motivo: '', inscrito: null, vencida: null, n: 0, printsEm: 0, enviandoPrints: false, semCopia: new Set(), restaurando: new Map() };
  async function tokenNuvem() {
    if (!st.owner || st.owner === 'local') return '';
    try { if (typeof tok === 'function') await tok(); } catch {}
    try { const t = typeof SESS !== 'undefined' && SESS ? SESS.at : ''; return t && t.length >= 30 && dono() === st.owner ? t : ''; } catch { return ''; }
  }
  async function apiNuvem(metodo, caminho, corpo, token) {
    const op = { method: metodo, credentials: 'omit', cache: 'no-store', mode: 'cors', headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' } };
    if (corpo !== undefined) { op.headers['Content-Type'] = 'application/json'; op.body = JSON.stringify(corpo); }
    try { op.signal = AbortSignal.timeout(15000); } catch {}
    const r = await w.fetch(SYNC + caminho, op);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error || 'HTTP ' + r.status); e.status = r.status; throw e; }
    return j;
  }
  /** Inscrição de push já existente deste aparelho (a que Mercado → Alertas cria). Não pede permissão aqui. */
  async function inscricaoPush() {
    try {
      if (w.Notification?.permission !== 'granted' || !w.navigator?.serviceWorker) return null;
      const reg = await Promise.race([w.navigator.serviceWorker.ready, new Promise((ok) => setTimeout(() => ok(null), 3000))]);
      const s = await reg?.pushManager?.getSubscription?.();
      return s ? s.toJSON() : null;
    } catch { return null; }
  }
  /** Manda a lista quando ela muda (e a cada 12 h); lê o estado na abertura e quando o app volta à frente. Sem polling. */
  async function sincronizarAlertas(agora = Date.now(), forcar = false) {
    if (nv.ocupado || !st.owner) return false;
    if (st.owner === 'local') { nv.motivo = 'conta'; return false; }
    if (!forcar && nv.erroEm && agora - nv.erroEm < 2 * 60e3) return false;
    const lista = listaAlertasNuvem(st.estudos);
    nv.ocupado = true;
    try {
      const sub = await inscricaoPush();
      nv.inscrito = !!sub;
      const h = lista.length ? hashTudo(JSON.stringify([lista, sub?.endpoint || '', sub?.keys?.p256dh || ''])) : 'vazio';
      const lsK = LS_NUVEM + st.owner;
      if (!nv.enviadoH) { try { const v = JSON.parse(w.localStorage?.getItem(lsK) || 'null'); if (v?.h) { nv.enviadoH = v.h; nv.enviadoEm = Number(v.em) || 0; } } catch {} }
      const vazio = !lista.length; // sem alertas ligados: a nuvem não guarda nem a inscrição
      if (vazio && !nv.enviadoH) { nv.motivo = ''; return false; } // nunca mandou nada: não gasta escrita para apagar
      const precisaPut = forcar || h !== nv.enviadoH || (!vazio && agora - nv.enviadoEm > 12 * 3600e3);
      const precisaGet = !precisaPut && !vazio && !nv.puxadoEm;
      if (!precisaPut && !precisaGet) return false;
      const token = await tokenNuvem();
      if (!token) { nv.motivo = 'conta'; return false; }
      const j = precisaPut ? await apiNuvem('PUT', '/v1/estudos/alertas', { alertas: lista, inscricao: vazio ? null : sub }, token) : await apiNuvem('GET', '/v1/estudos/alertas', undefined, token);
      if (precisaPut) { nv.enviadoH = h; nv.enviadoEm = agora; try { w.localStorage?.setItem(lsK, JSON.stringify({ h, em: agora })); } catch {} }
      nv.puxadoEm = agora; nv.erroEm = 0; nv.motivo = ''; nv.n = Number(j.alertas) || 0;
      await aplicarEstadoNuvem(j.estado);
      return true;
    } catch (e) { nv.erroEm = agora; nv.motivo = e?.status === 401 ? 'conta' : 'falha'; return false; }
    finally { nv.ocupado = false; }
  }
  /** Com o app aberto, o aviso dado aqui consome a ocorrência na nuvem: o servidor não repete o mesmo aviso. */
  async function avisarDisparoNuvem(chave, em, q) {
    try { const token = await tokenNuvem(); if (token) await apiNuvem('POST', '/v1/estudos/alertas/disparo', { chave, em, px: q.px, fonte: String(q.fonte || '').slice(0, 20) }, token); } catch {}
  }
  async function aplicarDisparoNuvem(e, av, a, u) {
    const al = a.ref.alerta;
    al.lado = u.px >= a.preco ? 'acima' : 'abaixo'; al.armado = false; al.ladoEm = u.em;
    al.disparos = (al.disparos || 0) + 1; al.ultimo = { em: u.em, px: u.px, fonte: u.fonte || '', origem: 'nuvem' };
    const d = { id: 'dn' + hashTudo(u.ocorrencia || chaveAlerta(e, av, a) + '@' + u.em), estudo: e.id, owner: e.owner, av: av.id, avN: av.n, alerta: a.id, tk: e.tk, rotulo: a.rotulo, nivel: a.preco, modo: al.modo || 'atingir', px: u.px, fonte: u.fonte || '', cotacaoEm: u.cotacaoEm || u.at || '', em: u.em, origem: 'nuvem' };
    try { await tx('disparos', 'readwrite', (s) => s.disparos.put(d)); } catch {}
    if (st.estudoId === e.id && !st.disparos.some((x) => x.id === d.id)) st.disparos.unshift(d);
    return d;
  }
  async function aplicarEstadoNuvem(estado) {
    if (!estado) return 0;
    nv.vencida = estado.inscricaoVencida || null;
    const lista = disparosDaNuvem(st.estudos, estado), sujos = new Set();
    for (const { e, av, a, u } of lista) { await aplicarDisparoNuvem(e, av, a, u); sujos.add(e); }
    for (const e of sujos) { try { await tx('estudos', 'readwrite', (s) => s.estudos.put(e)); } catch {} }
    if (lista.length || w.document?.getElementById?.('me1494-in')) pinta();
    return lista.length;
  }
  /** Push que chegou com o app aberto (o service worker repassa data.me): registra sem avisar de novo. */
  async function receberPushNuvem(me) {
    if (!me || typeof me.chave !== 'string') return false;
    await carregar();
    const u = { origem: 'nuvem', em: Number(me.em), px: Number(me.px), fonte: String(me.fonte || ''), cotacaoEm: String(me.cotacaoEm || ''), ocorrencia: String(me.ocorrencia || '') };
    return (await aplicarEstadoNuvem({ alertas: { [me.chave]: { ultimo: u } } })) > 0;
  }
  async function abrirDoAviso(id) {
    await carregar();
    if (!st.estudos.some((e) => e.id === id)) return false;
    abrirEstudoId(id); irParaLab(); pinta();
    return true;
  }
  function statusNuvem() {
    if (!st.owner || st.owner === 'local') return 'Com o app fechado: entre na conta para os alertas continuarem valendo.';
    if (nv.inscrito === false) return 'Com o app fechado: ative as notificações deste aparelho em Mercado → Alertas.';
    if (nv.vencida) return 'Com o app fechado: a inscrição de notificações deste aparelho venceu. Reative em Mercado → Alertas.';
    if (nv.motivo === 'conta') return 'Com o app fechado: entre de novo na conta para ligar os alertas na nuvem.';
    if (nv.motivo === 'falha') return 'Com o app fechado: não consegui falar com a nuvem agora. Tento de novo em alguns minutos.';
    if (!nv.enviadoEm && !nv.puxadoEm) return 'Com o app fechado: ligando os alertas na nuvem…';
    return 'Com o app fechado: o servidor confere a cada 5 minutos, no horário de pregão de cada ativo (ações da B3 e dos EUA, mini-índice e mini-dólar), com Profit, TradingView ou Yahoo, e avisa por notificação.';
  }
  function acharMetaPrint(id) {
    for (const e of st.estudos) for (const av of e.avaliacoes || []) { const meta = (av.prints || []).find((p) => p.id === id); if (meta) return { e, av, meta }; }
    return null;
  }
  async function miniDe(imagem) {
    const img = await decodifica(dataUrlParaBlob(imagem));
    try { return desenha(img, 360, 0.7); } finally { img.close?.(); }
  }
  /** Lê o print do aparelho; se sumiu daqui e há conta, traz a cópia da nuvem e guarda de novo no aparelho. */
  async function lerPrintOuNuvem(id) {
    const r = await lerPrint(id);
    if (r?.imagem || nv.semCopia.has(id)) return r;
    if (nv.restaurando.has(id)) return nv.restaurando.get(id);
    const p = (async () => {
      const achado = acharMetaPrint(id), A = w.DiarioArquivos;
      if (!achado || !A?.get) return r;
      const token = await tokenNuvem(); if (!token) return r;
      try {
        const rec = await restaurarPrintNuvem(achado.e.id, achado.av, achado.meta, { get: A.get, token, owner: st.owner, mini: (x) => miniDe(x).catch(() => x) });
        await tx('prints', 'readwrite', (s) => s.prints.put(rec));
        if (!temCopiaNuvem(achado.meta)) { achado.meta.nuvem = { h: achado.meta.h, key: chavePrintNuvem(achado.e.id, achado.meta), em: rec.restauradoEm }; try { await tx('estudos', 'readwrite', (s) => s.estudos.put(achado.e)); } catch {} }
        st.msg = 'Um print que não estava mais neste aparelho voltou da cópia na nuvem.';
        return rec;
      } catch { nv.semCopia.add(id); return r; }
    })();
    nv.restaurando.set(id, p);
    try { return await p; } finally { nv.restaurando.delete(id); }
  }
  /** Copia para a nuvem privada os prints que ainda estão só no aparelho (poucos por vez). */
  async function enviarPrintsNuvem(agora = Date.now(), limite = 6) {
    const A = w.DiarioArquivos;
    if (nv.enviandoPrints || !A?.put || !st.owner || st.owner === 'local') return 0;
    const faltam = [];
    for (const e of st.estudos) for (const av of e.avaliacoes || []) for (const meta of av.prints || []) if (meta?.h && !temCopiaNuvem(meta)) faltam.push({ e, av, meta });
    if (!faltam.length) return 0;
    nv.enviandoPrints = true; nv.printsEm = agora;
    let n = 0;
    try {
      const token = await tokenNuvem(); if (!token) return 0;
      for (const { e, av, meta } of faltam.slice(0, limite)) {
        const rec = await lerPrint(meta.id); if (!rec?.imagem || hash(rec.imagem) !== meta.h) continue;
        try {
          const marca = await copiarPrintNuvem(rec, meta, e.id, { put: A.put, token });
          // Grava a marca na versão mais nova do estudo (a tela pode ter salvo outra coisa enquanto enviava).
          const atual = st.estudos.find((x) => x.id === e.id) || e;
          const m2 = (atual.avaliacoes.find((x) => x.id === av.id)?.prints || []).find((x) => x.id === meta.id);
          if (!m2 || m2.h !== marca.h) continue;
          m2.nuvem = marca; n++;
          await tx('estudos', 'readwrite', (s) => s.estudos.put(atual));
        } catch (err) { if (err?.status === 413 || err?.status === 401 || err?.status === 403) break; }
      }
    } finally { nv.enviandoPrints = false; }
    if (n) pinta();
    return n;
  }

  /* ---------------- imagens ---------------- */
  async function decodifica(file) {
    if (typeof w.createImageBitmap === 'function') { try { return await w.createImageBitmap(file); } catch {} }
    return new Promise((ok, no) => {
      const u = w.URL.createObjectURL(file); const img = new w.Image();
      img.onload = () => { ok(img); setTimeout(() => w.URL.revokeObjectURL(u), 0); };
      img.onerror = () => { w.URL.revokeObjectURL(u); no(new Error('Não consegui abrir essa imagem. Use PNG, JPG ou WEBP.')); };
      img.src = u;
    });
  }
  function desenha(img, max, q) {
    const iw = img.width || img.naturalWidth, ih = img.height || img.naturalHeight;
    const f = Math.min(1, max / Math.max(iw, ih));
    const c = w.document.createElement('canvas');
    c.width = Math.max(1, Math.round(iw * f)); c.height = Math.max(1, Math.round(ih * f));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', q);
  }
  async function comprime(file) {
    if (!file || !/^image\//.test(file.type || '')) throw new Error('Esse arquivo não é uma imagem. Escolha um print em PNG, JPG ou WEBP.');
    if (file.size > MAX_ARQ) throw new Error('Imagem acima de 25 MB. Recorte o print e tente de novo.');
    const img = await decodifica(file);
    try {
      let imagem = desenha(img, 1600, 0.85);
      if (imagem.length > MAX_IMG) imagem = desenha(img, 1600, 0.7);
      if (imagem.length > MAX_IMG) imagem = desenha(img, 1200, 0.7);
      if (imagem.length > MAX_IMG) throw new Error('O print tem detalhes demais para guardar. Recorte a região do gráfico.');
      return { imagem, mini: desenha(img, 360, 0.7) };
    } finally { img.close?.(); }
  }
  /* Seletor de arquivo único, fora da tela redesenhada: o app pode repintar enquanto a galeria está aberta
   * (era isso que fazia o "Anexar print" do Técnico perder a foto escolhida). */
  let arq = null, alvoArq = null;
  function escolher(alvo) {
    const doc = w.document; if (!doc?.body) return;
    if (!arq || !arq.isConnected) {
      arq = doc.createElement('input');
      arq.type = 'file'; arq.accept = 'image/*'; arq.tabIndex = -1; arq.setAttribute('aria-hidden', 'true'); arq.id = 'me1494-arq';
      arq.style.cssText = 'position:fixed;left:-10000px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
      arq.addEventListener('change', () => { const fs = [...(arq.files || [])]; const a = alvoArq; arq.value = ''; if (fs.length) receberArquivos(fs, a); });
      doc.body.appendChild(arq);
    }
    alvoArq = alvo || {};
    arq.multiple = !alvoArq.trocar;
    try { arq.click(); } catch { st.erro = 'Não consegui abrir a galeria. Tente de novo.'; pinta(); }
  }
  async function receberArquivos(files, alvo = {}) {
    st.erro = ''; st.msg = 'Preparando a prévia…'; pinta();
    const lista = files.slice(0, alvo.trocar ? 1 : 8);
    if (files.length > lista.length) st.erro = 'Até 8 prints por vez. Os primeiros 8 foram preparados.';
    for (const f of lista) {
      try { const r = await comprime(f); st.pend.push({ id: novoId('p'), imagem: r.imagem, mini: r.mini, nome: corta(f.name || 'print', 60), legenda: '', trocar: alvo.trocar || null }); }
      catch (e) { st.erro = String(e?.message || e); }
    }
    st.msg = st.pend.length ? 'Confira a prévia e toque em Salvar prints.' : '';
    pinta();
    w.document?.getElementById('me1494-pend')?.scrollIntoView?.({ block: 'nearest' });
  }
  async function salvarPrints() {
    const e = estudoAtual(), av = avAtual(e);
    if (!editavel(e, av)) { st.erro = 'Prints entram só na avaliação atual de um estudo ativo.'; pinta(); return; }
    if (!st.pend.length || st.salvando) return;
    st.salvando = true; st.erro = ''; pinta();
    const agora = new Date().toISOString(), novo = clone(e), alvo = novo.avaliacoes.find((x) => x.id === av.id);
    const registros = [], repetidos = [];
    for (const p of st.pend) {
      const h = hash(p.imagem);
      if (!p.trocar && (alvo.prints || []).some((x) => x.h === h)) { repetidos.push(p.nome); continue; }
      if (p.trocar) {
        const meta = alvo.prints.find((x) => x.id === p.trocar); if (!meta) continue;
        meta.h = h; meta.trocadoEm = agora; if (p.legenda) meta.legenda = p.legenda.slice(0, 200);
        alvo.historico.push({ em: agora, campo: 'Prints', antes: 'print de ' + fmtData(meta.em), depois: 'print trocado' });
        registros.push({ id: meta.id, estudo: e.id, av: av.id, owner: st.owner, em: agora, imagem: p.imagem, mini: p.mini, legenda: meta.legenda || '' });
      } else {
        const id = novoId('img');
        alvo.prints.push({ id, em: agora, legenda: p.legenda.slice(0, 200), h });
        registros.push({ id, estudo: e.id, av: av.id, owner: st.owner, em: agora, imagem: p.imagem, mini: p.mini, legenda: p.legenda.slice(0, 200) });
      }
    }
    if (registros.length) alvo.historico.push({ em: agora, campo: 'Prints', antes: '', depois: registros.length + (registros.length > 1 ? ' prints salvos' : ' print salvo') });
    alvo.atualizadaEm = agora; novo.atualizadoEm = agora;
    try {
      if (registros.length) {
        await tx(['prints', 'estudos'], 'readwrite', (s) => { for (const r of registros) s.prints.put(r); novo.owner = st.owner; s.estudos.put(novo); });
        persistir();
        const i = st.estudos.findIndex((x) => x.id === e.id); st.estudos[i] = novo; st.estudos.sort((a, b) => String(b.atualizadoEm).localeCompare(String(a.atualizadoEm)));
        for (const r of registros) st.minis.set(r.id, r.mini);
        enviarPrintsNuvem().catch(() => 0);
      }
      st.pend = [];
      st.msg = (registros.length ? (registros.length > 1 ? registros.length + ' prints salvos' : 'Print salvo') + ' neste aparelho às ' + fmtHora(agora) + '.' + (st.owner && st.owner !== 'local' && w.DiarioArquivos?.put ? ' Enviando a cópia para a nuvem.' : '') : '') + (repetidos.length ? ' Já estava salvo nesta avaliação: ' + repetidos.join(', ') + '.' : '');
    } catch (err) { st.erro = 'Os prints não foram salvos: ' + String(err?.message || err) + ' A prévia continua aqui para tentar de novo.'; }
    finally { st.salvando = false; pinta(); }
  }

  /* ---------------- ações ---------------- */
  function abrirEstudoId(id, opts = {}) {
    const e = st.estudos.find((x) => x.id === id); if (!e) return;
    st.tela = 'estudo'; st.estudoId = id; st.avId = ultima(e)?.id || null; st.msg = ''; st.erro = ''; st.cmp = { a: '', b: '', res: null };
    const av = avAtual(e);
    st.form = (editavel(e, av) && leRascunho(av)) || {};
    if (sujo()) st.msg = 'Recuperei alterações que ainda não tinham sido salvas.';
    if (st.entrada && editavel(e, av)) {
      const en = st.entrada; st.entrada = null;
      st.pend.push({ id: novoId('p'), imagem: en.imagem, mini: en.mini || en.imagem, nome: en.origem || 'Print do Técnico', legenda: en.origem || '', trocar: null });
      if (en.tf && !av.tf) st.form.tf = String(en.tf).slice(0, 30);
      if (num(en.fibo?.a0) > 0 && num(en.fibo?.a100) > 0) { st.form['fibo.a0'] = String(en.fibo.a0); st.form['fibo.a100'] = String(en.fibo.a100); calcFiboNoForm(av); }
      st.msg = 'Print do Técnico pronto. Confira a prévia e as âncoras do Fibonacci antes de salvar.';
    }
    lerDisparos(id).then((ds) => { if (st.estudoId === id) { st.disparos = ds; pinta(); } });
    if (opts.print) setTimeout(() => escolher({}), 0);
    pinta();
    if (opts.rolar) setTimeout(() => w.document?.getElementById(opts.rolar)?.scrollIntoView?.({ block: 'start' }), 60);
  }
  async function criarEstudo(forcar = false) {
    const tk = norm(st.novo.tk);
    if (!tk) { st.erro = 'Escolha o ativo do estudo.'; pinta(); return; }
    const dup = st.estudos.find((e) => e.tk === tk && e.status === 'ativo');
    if (dup && !forcar) { st.novo.dup = dup.id; st.erro = ''; pinta(); return; }
    let info = null; try { info = w.DiarioCentralAtivos?.registrar?.(tk) || w.DiarioCentralAtivos?.identificar?.(tk) || null; } catch {}
    const agora = new Date().toISOString();
    const av = avaliacaoVazia(1);
    const q = cotacao(tk), v = validar(q);
    if (v.ok) { av.preco = q.px; av.precoFonte = q.fonte || ''; av.precoAt = q.at || ''; }
    av.historico.push({ em: agora, campo: 'Avaliação', antes: '', depois: 'Estudo criado' });
    const e = { id: novoId('es'), owner: st.owner || dono(), tk, ativoId: info?.id || null, nome: corta(String(st.novo.nome || '').trim() || tk + ' · estudo', 80), status: 'ativo', criadoEm: agora, atualizadoEm: agora, avaliacoes: [av] };
    st.salvando = true; pinta();
    try { await gravarEstudo(e); st.novo = { tk: '', nome: '', dup: null }; st.salvando = false; abrirEstudoId(e.id); st.msg = (st.msg ? st.msg + ' ' : '') + 'Estudo criado com a ' + nomeAv(av) + '.'; pinta(); }
    catch (err) { st.salvando = false; st.erro = 'O estudo não foi criado: ' + String(err?.message || err); pinta(); }
  }
  async function salvar() {
    const e = estudoAtual(), av = avAtual(e);
    if (!editavel(e, av) || st.salvando) return;
    if (!sujo()) { st.msg = 'Nada novo para salvar.'; pinta(); return; }
    const { av: novoAv, mudancas } = aplicaRascunho(av, st.form);
    const novo = clone(e); novo.avaliacoes[novo.avaliacoes.length - 1] = novoAv;
    if (mudancas.length) novo.atualizadoEm = novoAv.atualizadaEm;
    // Alerta religado ou nível com preço novo começa do zero (sem disparo herdado do preço anterior).
    for (const a of alertasDe(novoAv)) { const velho = alertasDe(av).find((x) => x.id === a.id); if (!velho || velho.preco !== a.preco || velho.ref.alerta?.on !== a.ref.alerta?.on || velho.ref.alerta?.modo !== a.ref.alerta?.modo) { delete a.ref.alerta.lado; delete a.ref.alerta.armado; } }
    st.salvando = true; pinta();
    try {
      await gravarEstudo(novo);
      st.form = {}; guardaRascunho();
      st.msg = mudancas.length ? 'Avaliação salva às ' + fmtHora(novo.atualizadoEm) + ' (' + mudancas.length + (mudancas.length > 1 ? ' alterações' : ' alteração') + ' no histórico).' : 'Nada mudou.';
      if (ativos(novoAv).length) { try { if (w.Notification?.permission === 'default') w.Notification.requestPermission?.(); } catch {} }
    } catch (err) { st.erro = 'Não salvou: ' + String(err?.message || err) + ' O que você digitou continua aqui.'; }
    finally { st.salvando = false; pinta(); }
  }
  async function novaAvaliacao() {
    const e = estudoAtual(); if (!e || e.status !== 'ativo' || st.salvando) return;
    if (sujo()) { st.erro = 'Salve ou descarte as alterações da avaliação atual antes de abrir uma nova.'; pinta(); return; }
    const ant = ultima(e), novo = clone(e), agora = new Date().toISOString();
    novo.avaliacoes[novo.avaliacoes.length - 1].fechadaEm = agora;
    const av = proximaAvaliacao(ant);
    const q = cotacao(e.tk), v = validar(q);
    if (v.ok) { av.preco = q.px; av.precoFonte = q.fonte || ''; av.precoAt = q.at || ''; }
    novo.avaliacoes.push(av); novo.atualizadoEm = agora;
    st.salvando = true; pinta();
    try { await gravarEstudo(novo); st.avId = av.id; st.msg = nomeAv(av) + ' criada. A ' + nomeAv(ant) + ' ficou guardada como estava. Revise o texto e os níveis copiados.'; }
    catch (err) { st.erro = 'A nova avaliação não foi criada: ' + String(err?.message || err); }
    finally { st.salvando = false; pinta(); }
  }
  async function mudarStatus(id, status) {
    const e = st.estudos.find((x) => x.id === id); if (!e || st.salvando) return;
    const novo = clone(e); novo.status = status; novo.atualizadoEm = new Date().toISOString();
    (ultima(novo).historico ||= []).push({ em: novo.atualizadoEm, campo: 'Estudo', antes: e.status === 'ativo' ? 'ativo' : 'arquivado', depois: status === 'ativo' ? 'reativado' : 'arquivado (alertas pausados)' });
    try { await gravarEstudo(novo); st.msg = status === 'ativo' ? 'Estudo reativado.' : 'Estudo arquivado. Nada foi apagado e os alertas ficaram pausados.'; }
    catch (err) { st.erro = String(err?.message || err); }
    pinta();
  }
  async function estruturaAv(fn, texto) {
    const e = estudoAtual(), av = avAtual(e); if (!editavel(e, av) || st.salvando) return;
    const novo = clone(e), alvo = ultima(novo), agora = new Date().toISOString();
    fn(alvo); alvo.atualizadaEm = agora; novo.atualizadoEm = agora; alvo.historico.push({ em: agora, campo: 'Alertas', antes: '', depois: texto });
    try { await gravarEstudo(novo); } catch (err) { st.erro = String(err?.message || err); }
    pinta();
  }
  function calcFiboNoForm(av) {
    const a0 = 'fibo.a0' in st.form ? st.form['fibo.a0'] : av.fibo?.a0, a100 = 'fibo.a100' in st.form ? st.form['fibo.a100'] : av.fibo?.a100;
    const r = calcularFibo(a0, a100, (av.fibo?.niveis || []).map((n) => n.pct));
    if (!r) { st.erro = 'Digite os preços de 0% (início da perna) e 100% (fim da perna), diferentes entre si.'; return false; }
    (av.fibo?.niveis || []).forEach((n, i) => { st.form['fibo.niveis.#' + n.id + '.preco'] = String(r[i].preco).replace('.', ','); });
    st.erro = ''; st.msg = 'Níveis calculados pelas âncoras. Confira cada preço no seu gráfico e toque em Salvar avaliação.';
    return true;
  }
  async function conferirCandles() {
    const e = estudoAtual(); if (!e) return;
    const A = e.avaliacoes.find((x) => x.id === st.cmp.a), B = e.avaliacoes.find((x) => x.id === st.cmp.b);
    if (!A || !B) return;
    const Bt = w.DiarioTerminalBloomberg, Lab = w.DiarioLaboratorio;
    if (!Bt?.historico) { st.cmp.res = { erro: 'O histórico de candles do Terminal não carregou nesta tela.' }; pinta(); return; }
    st.cmp.res = { carregando: true }; pinta();
    try {
      const bruto = await Bt.historico(e.tk, 200);
      const L = Lab?.limpar ? Lab.limpar(bruto).L : (bruto || []);
      st.cmp.res = medirEntre(L, A, B, w.Date.now());
    } catch (err) { st.cmp.res = { erro: 'Não consegui buscar os candles diários: ' + String(err?.message || err) }; }
    pinta();
  }
  /** O que o preço fez entre duas avaliações (candles diários) e quais níveis da primeira foram tocados. */
  function medirEntre(L, A, B, agora = Date.now()) {
    const ta = deLocal(A.dataHora) ?? Date.parse(A.criadaEm), ultimaAv = B.fechadaEm == null;
    const tb = ultimaAv ? agora : (deLocal(B.dataHora) ?? Date.parse(B.criadaEm));
    const diaA = Math.floor(ta / 864e5) * 86400;
    const barras = (L || []).filter((b) => Array.isArray(b) && b[0] >= diaA && b[0] * 1000 <= tb);
    if (!barras.length) return { erro: 'Sem candles diários entre as duas datas.' };
    const hi = Math.max(...barras.map((b) => b[2])), lo = Math.min(...barras.map((b) => b[3])), fech = barras[barras.length - 1][4];
    const niveis = alertasDe(A).filter((a) => a.preco > 0).map((a) => ({ rotulo: a.rotulo, preco: a.preco, tocou: a.preco >= lo && a.preco <= hi }));
    return { hi, lo, fech, pregoes: barras.length, de: barras[0][0] * 1000, ate: barras[barras.length - 1][0] * 1000, niveis };
  }

  /* ---------------- navegação a partir de outras telas ---------------- */
  function irParaLab() {
    const doc = w.document; if (!doc) return;
    try { w.localStorage?.setItem('diario-teses-subtab-v1083', JSON.stringify('lab')); w.localStorage?.setItem(LS_ABA, 'estudos'); } catch {}
    if (doc.getElementById('me1494')) { abaLab('estudos'); pinta(); doc.getElementById('me1494')?.scrollIntoView?.({ block: 'start' }); return; }
    try { w.DiarioFicha?.fechar?.(); } catch {}
    const b = doc.createElement('button'); b.type = 'button'; b.hidden = true; b.dataset.anSub = 'teses'; doc.body.appendChild(b);
    try { b.click(); } finally { b.remove(); }
    setTimeout(() => {
      if (!doc.getElementById('me1494')) { try { w.DiarioAnalisesPlus?.enter?.('teses'); } catch {} }
      setTimeout(() => doc.getElementById('me1494')?.scrollIntoView?.({ block: 'start' }), 120);
    }, 260);
  }
  /** Abre Meus Estudos do ativo (Research, Carteira, ficha do ativo). */
  async function abrir(tk) {
    await carregar();
    const t = norm(tk);
    const ativosTk = st.estudos.filter((e) => e.tk === t && e.status === 'ativo');
    if (t && ativosTk.length === 1) abrirEstudoId(ativosTk[0].id);
    else { st.tela = t && !ativosTk.length ? 'novo' : 'lista'; st.filtro.tk = ativosTk.length ? t : ''; st.novo = { tk: t, nome: '', dup: null }; st.msg = ''; st.erro = ''; }
    irParaLab(); pinta();
    return true;
  }
  /** Recebe um print do "Fibonaccing por print (IA)" do Técnico para guardar num estudo. */
  async function receberPrint(o = {}) {
    if (!o.imagem || !/^data:image\//.test(String(o.imagem))) return false;
    st.entrada = { imagem: String(o.imagem), mini: o.mini || null, tf: o.tf || '', fibo: o.fibo || null, origem: o.origem || 'Print do Técnico' };
    await carregar();
    const t = norm(o.tk);
    const lista = st.estudos.filter((e) => e.tk === t && e.status === 'ativo');
    if (t && lista.length === 1) abrirEstudoId(lista[0].id);
    else { st.tela = t && !lista.length ? 'novo' : 'lista'; st.filtro.tk = lista.length ? t : ''; st.novo = { tk: t, nome: '', dup: null }; st.msg = t ? '' : 'Escolha o ativo para guardar o print.'; }
    irParaLab(); pinta();
    return true;
  }

  /* ---------------- desenho ---------------- */
  const CSS = '.me-box{display:grid;gap:10px;min-width:0}.me-box *{box-sizing:border-box}.me-nota{font-size:12.5px;color:var(--mut,#94A3B8);margin:0;overflow-wrap:anywhere}.me-cab h3{margin:0}' +
    '.me-lab-tabs{margin:0 0 10px}.me-barra{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.me-barra .btn,.me-box .btn{min-height:40px}' +
    '.me-box input,.me-box select,.me-box textarea{font:inherit;font-size:16px;color:inherit;background:var(--ui-sub,#181C28);border:1px solid var(--ui-card-line,rgba(255,255,255,.14));border-radius:10px;padding:8px 10px;min-height:40px;max-width:100%}' +
    '.me-box textarea{width:100%;min-height:72px;resize:vertical;line-height:1.4}.me-box label{display:grid;gap:4px;font-size:12.5px;color:var(--mut,#94A3B8);min-width:0}.me-box label>span{color:var(--mut,#94A3B8)}' +
    '.me-box input[readonly],.me-box textarea[readonly],.me-box select:disabled{opacity:.85;border-style:dashed}' +
    '.me-filtros{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));gap:8px;align-items:end}' +
    '.me-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,280px),1fr));gap:10px}' +
    '.me-card{display:grid;grid-template-columns:88px minmax(0,1fr);gap:10px;padding:10px;border-radius:12px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.08);min-width:0}' +
    '.me-card .me-mini{width:88px;height:66px;border-radius:8px;object-fit:cover;background:rgba(255,255,255,.05);display:block}.me-card b{overflow-wrap:anywhere}.me-card p{margin:2px 0;font-size:12.5px;overflow-wrap:anywhere}' +
    '.me-card .me-acoes{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:6px}.me-card .me-acoes .btn{flex:1 1 auto}.me-num{font-variant-numeric:tabular-nums}' +
    '.me-pill{font-size:11px;padding:2px 8px;border-radius:999px;border:1px solid rgba(148,163,184,.4);color:#94A3B8;white-space:nowrap}.me-pill.me-on{color:#FDE68A;border-color:rgba(245,158,11,.5)}.me-pill.me-ok{color:#34D399;border-color:rgba(52,211,153,.45)}' +
    '.me-sec{border-top:1px solid rgba(255,255,255,.08);padding-top:10px;display:grid;gap:8px;min-width:0}.me-sec>h4{margin:0;font-size:14px}.me-sec summary{cursor:pointer;min-height:40px;display:flex;align-items:center;font-weight:600}' +
    '.me-campos{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:8px}' +
    '.me-linha{list-style:none;margin:0;padding:0;display:flex;gap:6px;overflow-x:auto;scrollbar-width:thin}.me-linha li{flex:0 0 auto}.me-linha button{min-height:40px;border-radius:10px;padding:4px 10px;border:1px solid rgba(255,255,255,.14);background:transparent;color:inherit;font:inherit;font-size:12.5px;text-align:left}.me-linha button[aria-current="true"]{border-color:#D4A017;color:#FDE68A}' +
    '.me-prints{display:flex;flex-wrap:wrap;gap:8px}.me-print{display:grid;gap:4px;width:132px}.me-print img{width:132px;height:96px;object-fit:cover;border-radius:8px;background:rgba(255,255,255,.05);cursor:zoom-in}.me-print small{font-size:11px;color:var(--mut,#94A3B8);overflow-wrap:anywhere}.me-print .btn{min-height:36px;font-size:12px}' +
    '.me-tab{width:100%;border-collapse:collapse;font-size:12.5px;font-variant-numeric:tabular-nums}.me-tab th,.me-tab td{padding:4px;border-bottom:1px solid rgba(255,255,255,.06);text-align:left;vertical-align:top}.me-tab input,.me-tab select{width:100%;min-width:0}' +
    '.me-fibo{display:grid;gap:8px}.me-niv{display:grid;grid-template-columns:72px minmax(0,1fr) minmax(0,1fr);gap:6px;align-items:end;padding:8px;border-radius:10px;background:rgba(255,255,255,.025)}.me-niv>b{align-self:center;font-variant-numeric:tabular-nums}.me-niv .me-niv-x{grid-column:1/-1;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,160px),1fr));gap:6px}' +
    '.me-chk{display:flex!important;align-items:center;gap:8px;min-height:40px;color:inherit!important}.me-chk input{min-height:auto;width:20px;height:20px}' +
    '.me-msg{margin:0;font-size:13px;color:#FDE68A}.me-erro{margin:0;font-size:13px;color:#FCA5A5}.me-salvar{position:sticky;bottom:0;z-index:2;display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px;border-radius:12px;background:var(--ui-card,#11141B);border:1px solid rgba(255,255,255,.1)}' +
    '.me-hist{margin:0;padding-left:18px;font-size:12px;display:grid;gap:4px}.me-cmp{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}.me-cmp>div{min-width:0;padding:8px;border-radius:10px;background:rgba(255,255,255,.03)}.me-cmp p{margin:2px 0;font-size:12.5px;overflow-wrap:anywhere;white-space:pre-wrap}' +
    '#me1494-img{position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.86);display:grid;place-items:center;padding:12px}#me1494-img img{max-width:100%;max-height:calc(100vh - 90px);border-radius:8px}#me1494-img .btn{min-height:44px;margin-top:8px}#me1494-img figure{margin:0;display:grid;justify-items:center;gap:6px;color:#E5E7EB}' +
    '@media (max-width:600px){.me-niv{grid-template-columns:56px minmax(0,1fr)}.me-niv .me-niv-preco{grid-column:2}.me-niv .me-niv-alerta{grid-column:1/-1}.me-cmp{grid-template-columns:minmax(0,1fr)}.me-card{grid-template-columns:72px minmax(0,1fr)}.me-card .me-mini{width:72px;height:56px}}';
  function estilo() {
    const doc = w.document;
    if (!doc?.head || doc.getElementById('me1494-css')) return;
    const s = doc.createElement('style'); s.id = 'me1494-css'; s.textContent = CSS; doc.head.appendChild(s);
  }
  function valorDe(av, path) { return path in st.form ? st.form[path] : pegaCaminho(av, path); }
  function campoTexto(av, path, rotulo, ro, linhas = 3, dica = '') {
    const v = valorDe(av, path) ?? '';
    return '<label><span>' + esc(rotulo) + '</span><textarea rows="' + linhas + '" data-me-f="' + esc(path) + '"' + (ro ? ' readonly' : '') + (dica ? ' placeholder="' + esc(dica) + '"' : '') + '>' + esc(v) + '</textarea></label>';
  }
  function campoNum(av, path, rotulo, ro) {
    const v = valorDe(av, path);
    const s = v == null || v === '' ? '' : typeof v === 'number' ? String(v).replace('.', ',') : String(v);
    return '<label><span>' + esc(rotulo) + '</span><input type="text" inputmode="decimal" autocomplete="off" data-me-f="' + esc(path) + '" value="' + esc(s) + '"' + (ro ? ' readonly' : '') + '></label>';
  }
  function campoAlerta(av, base, ro) {
    const on = !!valorDe(av, base + '.alerta.on'), modo = valorDe(av, base + '.alerta.modo') || 'atingir';
    return '<label class="me-chk"><input type="checkbox" data-me-f="' + esc(base + '.alerta.on') + '"' + (on ? ' checked' : '') + (ro ? ' disabled' : '') + '> Alerta</label>' +
      '<label><span>Quando o preço</span><select data-me-f="' + esc(base + '.alerta.modo') + '"' + (ro ? ' disabled' : '') + '>' + Object.entries(MODOS).map(([k, l]) => '<option value="' + k + '"' + (k === modo ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select></label>';
  }
  function estadoAlerta(x, e) {
    const al = x.alerta || {};
    if (!al.on) return '';
    if (e.status !== 'ativo') return '<span class="me-pill">Pausado (estudo arquivado)</span>';
    const c = st.cot[e.tk];
    const ult = al.ultimo ? ' · último disparo ' + fmtData(al.ultimo.em) + ' a ' + fmtPx(al.ultimo.px) : '';
    if (c && !c.v.ok) return '<span class="me-pill">Aguardando cotação válida</span><small class="me-nota">' + esc(c.v.motivo) + esc(ult) + '</small>';
    return '<span class="me-pill me-on">' + (al.armado === false ? 'Disparado, volta a valer quando o preço se afastar' : 'Vigiando') + '</span>' + (ult ? '<small class="me-nota">' + esc(ult.slice(3)) + '</small>' : '');
  }
  function miniImg(id, cls, alt) {
    const m = st.minis.get(id);
    if (m === undefined) pedeMini(id);
    return m ? '<img class="' + cls + '" src="' + esc(m) + '" alt="' + esc(alt) + '" loading="lazy" decoding="async">' : '<span class="' + cls + '" role="img" aria-label="' + esc(alt) + '"></span>';
  }

  function telaLista() {
    const f = st.filtro;
    const tks = [...new Set(st.estudos.map((e) => e.tk))].sort();
    const de = f.de ? Date.parse(f.de + 'T00:00:00-03:00') : null, ate = f.ate ? Date.parse(f.ate + 'T23:59:59-03:00') : null;
    const lista = st.estudos.filter((e) => (!f.tk || e.tk === f.tk) && (f.status === 'todos' || e.status === f.status) &&
      (de == null || Date.parse(e.atualizadoEm) >= de) && (ate == null || Date.parse(e.criadoEm) <= ate));
    const banner = st.entrada ? '<p class="me-msg" role="status">Um print do Técnico está esperando. Abra o estudo do ativo ou crie um novo para guardar.</p>' : '';
    const filtros = st.estudos.length ? '<div class="me-filtros" role="group" aria-label="Filtrar estudos">' +
      '<label><span>Ativo</span><select data-me-filtro="tk"><option value="">Todos</option>' + tks.map((t) => '<option' + (t === f.tk ? ' selected' : '') + '>' + esc(t) + '</option>').join('') + '</select></label>' +
      '<label><span>Status</span><select data-me-filtro="status">' + [['ativo', 'Ativos'], ['arquivado', 'Arquivados'], ['todos', 'Todos']].map(([k, l]) => '<option value="' + k + '"' + (k === f.status ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label>' +
      '<label><span>Atualizado desde</span><input type="date" data-me-filtro="de" value="' + esc(f.de) + '"></label>' +
      '<label><span>Criado até</span><input type="date" data-me-filtro="ate" value="' + esc(f.ate) + '"></label></div>' : '';
    const cards = lista.map((e) => {
      const av = ultima(e), ps = (e.avaliacoes || []).flatMap((a) => a.prints || []), lp = ps[ps.length - 1];
      const c = cotacao(e.tk), v = validar(c);
      const preco = v.ok ? fmtPx(c.px) + ' agora (' + esc(c.fonte || 'cotação') + ', ' + fmtHora(c.at) + ')' : fin(av?.preco) ? fmtPx(av.preco) + ' na análise' : 'sem preço';
      const resumo = av?.leitura?.livre || av?.leitura?.principal || av?.leitura?.enxergando || '';
      return '<article class="me-card" aria-label="Estudo ' + esc(e.tk) + '">' +
        (lp ? miniImg(lp.id, 'me-mini', 'Último print de ' + e.tk) : '<span class="me-mini" aria-hidden="true"></span>') +
        '<div><b>' + esc(e.tk) + ' · ' + esc(e.nome) + '</b>' +
        '<p class="me-num">' + preco + '</p>' +
        '<p>' + esc(nomeAv(av)) + ' · ' + esc(av?.tf || 'timeframe a definir') + ' · atualizado ' + fmtData(e.atualizadoEm) + '</p>' +
        (resumo ? '<p>' + esc(corta(resumo, 140)) + '</p>' : '') +
        '<p><span class="me-pill">' + contaPrints(e) + (contaPrints(e) === 1 ? ' print' : ' prints') + '</span> <span class="me-pill' + (ativos(av).length && e.status === 'ativo' ? ' me-on' : '') + '">' + (e.status === 'ativo' ? ativos(av).length : 0) + ' alertas ativos</span>' + (e.status !== 'ativo' ? ' <span class="me-pill">Arquivado</span>' : '') + '</p></div>' +
        '<div class="me-acoes"><button type="button" class="btn s" data-me-acao="abrir" data-id="' + esc(e.id) + '">Abrir</button>' +
        (e.status === 'ativo' ? '<button type="button" class="btn s" data-me-acao="card-print" data-id="' + esc(e.id) + '">Novo print</button>' : '') +
        '<button type="button" class="btn s" data-me-acao="card-hist" data-id="' + esc(e.id) + '">Histórico</button>' +
        (e.status === 'ativo' ? '<button type="button" class="btn s" data-me-acao="arquivar" data-id="' + esc(e.id) + '">Arquivar</button>' : '<button type="button" class="btn s" data-me-acao="reativar" data-id="' + esc(e.id) + '">Reativar</button>') + '</div></article>';
    }).join('');
    const vazio = !st.carregado ? '<p class="me-nota" role="status">Abrindo seus estudos…</p>' : !st.estudos.length ? '<p class="me-nota">Nenhum estudo ainda. Crie o primeiro: escolha o ativo, anexe os prints e escreva sua leitura.</p>' : !lista.length ? '<p class="me-nota">Nenhum estudo com esses filtros. <button type="button" class="btn s" data-me-acao="filtro-limpar">Limpar filtros</button></p>' : '';
    return banner + '<div class="me-barra"><button type="button" class="btn" data-me-acao="novo">Novo estudo</button><span class="me-nota">' + st.estudos.length + (st.estudos.length === 1 ? ' estudo' : ' estudos') + ' neste aparelho</span></div>' + filtros + vazio + (cards ? '<div class="me-grid">' + cards + '</div>' : '');
  }

  function sugestoes() {
    const set = new Set(['IBOV']);
    try { for (const p of w.DiarioCentralAtivos?.posicoes?.() || []) if (p?.tk) set.add(norm(p.tk)); } catch {}
    try { for (const t of w.DiarioCentralAtivos?.teses?.() || []) if (t?.tk) set.add(norm(t.tk)); } catch {}
    try { for (const k of Object.keys(w.DiarioCentralAtivos?._lerReg?.() || {})) set.add(norm(k)); } catch {}
    for (const e of st.estudos) set.add(e.tk);
    return [...set].filter(Boolean).slice(0, 80);
  }
  function telaNovo() {
    const n = st.novo, dup = n.dup ? st.estudos.find((e) => e.id === n.dup) : null;
    return '<div class="me-barra"><button type="button" class="btn s" data-me-acao="cancelar">← Meus Estudos</button></div>' +
      (st.entrada ? '<p class="me-msg" role="status">O print do Técnico entra neste estudo assim que ele for criado.</p>' : '') +
      '<div class="me-campos"><label><span>Ativo (do cadastro único do app ou digite)</span><input type="text" list="me1494-dl" data-me-novo="tk" value="' + esc(n.tk) + '" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="IBOV, PETR4, WINFUT…"></label>' +
      '<datalist id="me1494-dl">' + sugestoes().map((t) => '<option value="' + esc(t) + '"></option>').join('') + '</datalist>' +
      '<label><span>Nome do estudo</span><input type="text" data-me-novo="nome" value="' + esc(n.nome) + '" maxlength="80" placeholder="Ex.: IBOV · topo duplo no diário"></label></div>' +
      (dup ? '<p class="me-msg" role="status">Você já tem um estudo ativo de ' + esc(dup.tk) + ' (' + esc(dup.nome) + '). Para registrar a leitura de hoje nele, abra e use Nova avaliação.</p><div class="me-barra"><button type="button" class="btn" data-me-acao="abrir" data-id="' + esc(dup.id) + '">Abrir o existente</button><button type="button" class="btn s" data-me-acao="criar-mesmo">Criar outro mesmo assim</button></div>'
        : '<div class="me-barra"><button type="button" class="btn" data-me-acao="criar"' + (st.salvando ? ' disabled' : '') + '>Criar estudo</button></div>');
  }

  function blocoPrints(e, av, ro) {
    const ps = av.prints || [];
    const galeria = ps.length ? '<div class="me-prints">' + ps.map((p, i) => '<figure class="me-print" style="margin:0"><button type="button" data-me-acao="ver-print" data-print="' + esc(p.id) + '" aria-label="Ampliar print ' + (i + 1) + '" style="padding:0;border:0;background:none">' + miniImg(p.id, 'me-print-img', 'Print ' + (i + 1) + ' de ' + e.tk) + '</button>' +
      '<small>' + esc(p.legenda || 'Print ' + (i + 1)) + ' · ' + fmtData(p.trocadoEm || p.em) + '</small>' +
      (temCopiaNuvem(p) ? '<span class="me-pill me-on" title="Cópia guardada no seu armazenamento privado">Cópia na nuvem</span>' : '<span class="me-pill" title="' + (st.owner && st.owner !== 'local' ? 'A cópia para a nuvem vai assim que houver conexão' : 'Entre na conta para guardar uma cópia na nuvem') + '">Só no aparelho</span>') +
      (ro ? '' : '<span class="me-barra"><button type="button" class="btn s" data-me-acao="trocar-print" data-print="' + esc(p.id) + '">Trocar</button><button type="button" class="btn s" data-me-acao="rm-print" data-print="' + esc(p.id) + '">Tirar</button></span>') + '</figure>').join('') + '</div>' : '<p class="me-nota">Nenhum print nesta avaliação.</p>';
    const pend = !ro && st.pend.length ? '<div id="me1494-pend" class="me-sec" aria-label="Prévia dos prints"><h4>Prévia (ainda não salva)</h4><div class="me-prints">' + st.pend.map((p) => '<figure class="me-print" style="margin:0"><img src="' + esc(p.mini) + '" alt="Prévia ' + esc(p.nome) + '">' +
      '<small>' + (p.trocar ? 'Vai trocar um print' : esc(p.nome)) + '</small><input type="text" data-me-pl="' + esc(p.id) + '" value="' + esc(p.legenda) + '" maxlength="200" aria-label="Legenda do print" placeholder="Legenda (opcional)">' +
      '<button type="button" class="btn s" data-me-acao="rm-pend" data-pend="' + esc(p.id) + '">Descartar</button></figure>').join('') + '</div>' +
      '<div class="me-barra"><button type="button" class="btn" data-me-acao="salvar-prints"' + (st.salvando ? ' disabled' : '') + '>Salvar prints</button><button type="button" class="btn s" data-me-acao="descartar-prints">Descartar todos</button></div></div>' : '';
    return '<section class="me-sec" aria-labelledby="me1494-pr"><h4 id="me1494-pr">Prints (' + ps.length + ')</h4>' + galeria + pend +
      (ro ? '' : '<div class="me-barra"><button type="button" class="btn s" data-me-acao="add-print">Adicionar prints</button><span class="me-nota">Galeria, câmera ou Ctrl+V. Guardados neste aparelho e, com a conta conectada, copiados para a sua nuvem privada.</span></div>') + '</section>';
  }

  function blocoFibo(e, av, ro) {
    const c = st.cot[e.tk] || (() => { const q = cotacao(e.tk); return { q, v: validar(q) }; })();
    const cot = c.v.ok ? 'Cotação dos alertas: ' + fmtPx(c.q.px) + ' · ' + esc(c.q.fonte || 'fonte') + ' · ' + fmtHora(c.q.at) : 'Alertas sem cotação válida agora: ' + esc(c.v.motivo) + '. Nada dispara com preço antigo.';
    const niveis = (av.fibo?.niveis || []).map((n) => {
      const base = 'fibo.niveis.#' + n.id;
      return '<div class="me-niv"><b>' + fmtPct(n.pct) + '</b>' +
        '<div class="me-niv-preco">' + campoNum(av, base + '.preco', 'Preço', ro) + '</div>' +
        '<label><span>Identificação</span><input type="text" data-me-f="' + esc(base + '.rotulo') + '" value="' + esc(valorDe(av, base + '.rotulo') || '') + '" maxlength="60"' + (ro ? ' readonly' : '') + '></label>' +
        '<div class="me-niv-x"><label><span>Descrição</span><input type="text" data-me-f="' + esc(base + '.desc') + '" value="' + esc(valorDe(av, base + '.desc') || '') + '" maxlength="200"' + (ro ? ' readonly' : '') + '></label>' +
        '<label><span>Observação</span><input type="text" data-me-f="' + esc(base + '.obs') + '" value="' + esc(valorDe(av, base + '.obs') || '') + '" maxlength="300"' + (ro ? ' readonly' : '') + '></label>' +
        '<div class="me-niv-alerta me-barra">' + campoAlerta(av, base, ro) + estadoAlerta(n, e) + '</div></div></div>';
    }).join('');
    const extras = (av.extras || []).map((x) => {
      const base = 'extras.#' + x.id;
      return '<div class="me-niv"><b>Preço</b><div class="me-niv-preco">' + campoNum(av, base + '.preco', 'Preço', ro) + '</div>' +
        '<label><span>Identificação</span><input type="text" data-me-f="' + esc(base + '.rotulo') + '" value="' + esc(valorDe(av, base + '.rotulo') || '') + '" maxlength="60"' + (ro ? ' readonly' : '') + '></label>' +
        '<div class="me-niv-x"><label><span>Observação</span><input type="text" data-me-f="' + esc(base + '.obs') + '" value="' + esc(valorDe(av, base + '.obs') || '') + '" maxlength="300"' + (ro ? ' readonly' : '') + '></label>' +
        '<div class="me-niv-alerta me-barra">' + campoAlerta(av, base, ro) + estadoAlerta(x, e) + (ro ? '' : '<button type="button" class="btn s" data-me-acao="rm-preco" data-x="' + esc(x.id) + '">Remover</button>') + '</div></div></div>';
    }).join('');
    return '<section class="me-sec" aria-labelledby="me1494-fb"><h4 id="me1494-fb">Fibonacci e alertas</h4>' +
      '<p class="me-nota">O app não tira preço do print: digite ou confirme cada valor olhando o seu gráfico. 0% é o início da perna e 100% o fim.</p>' +
      '<div class="me-campos">' + campoNum(av, 'fibo.a0', 'Preço em 0%', ro) + campoNum(av, 'fibo.a100', 'Preço em 100%', ro) + '</div>' +
      (ro ? '' : '<div class="me-barra"><button type="button" class="btn s" data-me-acao="calc-fibo">Calcular níveis pelas âncoras</button></div>') +
      '<p class="me-nota me-num" role="status">' + cot + '</p>' +
      '<div class="me-fibo">' + niveis + '</div>' +
      '<h4 style="margin:6px 0 0;font-size:13px">Outros preços de alerta</h4><div class="me-fibo">' + (extras || '<p class="me-nota">Nenhum.</p>') + '</div>' +
      (ro ? '' : '<div class="me-barra"><button type="button" class="btn s" data-me-acao="add-preco">Adicionar preço de alerta</button></div>') +
      '<p class="me-nota">Atingir: avisa quando o preço chega ao nível. Cruzar para cima ou para baixo: avisa na virada. Depois de avisar, só volta a valer quando o preço se afasta 0,5% do nível. Com o app aberto, a conferência é a cada 10 segundos.</p>' +
      '<p class="me-nota" id="me1501-nuvem">' + esc(statusNuvem()) + '</p></section>';
  }

  function telaEstudo() {
    const e = estudoAtual(); if (!e) { st.tela = 'lista'; return telaLista(); }
    const av = avAtual(e), ro = !editavel(e, av);
    const linha = '<ol class="me-linha" aria-label="Avaliações em ordem">' + e.avaliacoes.map((a) => '<li><button type="button" data-me-acao="av" data-av="' + esc(a.id) + '" aria-current="' + (a.id === av.id) + '">' + esc(nomeAv(a)) + '<br><small class="me-num">' + fmtData(a.criadaEm, false) + (fin(a.preco) ? ' · ' + fmtPx(a.preco) : '') + (a === ultima(e) ? ' · atual' : '') + '</small></button></li>').join('') + '</ol>';
    const topo = '<div class="me-barra"><button type="button" class="btn s" data-me-acao="voltar">← Meus Estudos</button>' +
      (e.status === 'ativo' ? '<button type="button" class="btn s" data-me-acao="nova-av"' + (st.salvando ? ' disabled' : '') + '>Nova avaliação</button>' : '') +
      (e.avaliacoes.length > 1 ? '<button type="button" class="btn s" data-me-acao="comparar">Comparar avaliações</button>' : '') +
      (e.status === 'ativo' ? '<button type="button" class="btn s" data-me-acao="arquivar" data-id="' + esc(e.id) + '">Arquivar</button>' : '<button type="button" class="btn s" data-me-acao="reativar" data-id="' + esc(e.id) + '">Reativar</button>') + '</div>' +
      '<header><h4 style="margin:0">' + esc(e.tk) + ' · ' + esc(e.nome) + (e.status !== 'ativo' ? ' <span class="me-pill">Arquivado</span>' : '') + '</h4><p class="me-nota">Criado em ' + fmtData(e.criadoEm) + ' · ' + e.avaliacoes.length + (e.avaliacoes.length > 1 ? ' avaliações' : ' avaliação') + ' · ' + contaPrints(e) + ' prints</p></header>';
    const aviso = ro ? '<p class="me-nota" role="note">' + (e.status !== 'ativo' ? 'Estudo arquivado: tudo fica guardado só para leitura. Reative para continuar.' : esc(nomeAv(av)) + ' é uma avaliação anterior: fica guardada exatamente como estava, só para leitura.') + '</p>' : '';
    const tfAtual = valorDe(av, 'tf') || '';
    const dados = '<section class="me-sec" aria-labelledby="me1494-dd"><h4 id="me1494-dd">' + esc(nomeAv(av)) + ' · dados da análise</h4><div class="me-campos">' +
      '<label><span>Data e hora da análise</span><input type="datetime-local" data-me-f="dataHora" value="' + esc(valorDe(av, 'dataHora') || '') + '"' + (ro ? ' readonly' : '') + '></label>' +
      '<label><span>Timeframe</span><input type="text" list="me1494-tf" data-me-f="tf" value="' + esc(tfAtual) + '" maxlength="30"' + (ro ? ' readonly' : '') + ' placeholder="Diário, 60 min…"></label><datalist id="me1494-tf">' + TFS.map((t) => '<option value="' + t + '"></option>').join('') + '</datalist>' +
      campoNum(av, 'preco', 'Preço no momento da análise', ro) + '</div>' +
      '<p class="me-nota me-num">' + (av.precoFonte ? 'Fonte do preço: ' + esc(av.precoFonte) + (av.precoAt ? ' · ' + fmtData(av.precoAt) : '') : 'Preço digitado ou ainda não informado.') + '</p>' +
      (ro ? '' : '<div class="me-barra"><button type="button" class="btn s" data-me-acao="usar-cotacao">Usar a cotação de agora</button></div>') + '</section>';
    const leitura = '<section class="me-sec" aria-labelledby="me1494-lt"><h4 id="me1494-lt">Minha leitura do mercado</h4>' +
      campoTexto(av, 'leitura.livre', 'Texto livre', ro, 4, 'O que o gráfico está me dizendo hoje…') +
      '<details' + (LEITURA.some(([k]) => valorDe(av, 'leitura.' + k)) ? ' open' : '') + '><summary>Leitura estruturada</summary><div class="me-campos">' + LEITURA.map(([k, l]) => campoTexto(av, 'leitura.' + k, l, ro, 2)).join('') + '</div></details></section>';
    const estrutura = '<section class="me-sec"><details' + (ESTRUTURA.some(([k]) => valorDe(av, 'estrutura.' + k)) ? ' open' : '') + '><summary>Suportes, resistências, estruturas, entradas e saídas</summary><div class="me-campos">' + ESTRUTURA.map(([k, l]) => campoTexto(av, 'estrutura.' + k, l, ro, 2)).join('') + '</div></details></section>';
    const anterior = av.anteriorId ? e.avaliacoes.find((a) => a.id === av.anteriorId) : null;
    const revisao = anterior ? '<section class="me-sec" aria-labelledby="me1494-rv"><h4 id="me1494-rv">Revendo a ' + esc(nomeAv(anterior)) + '</h4>' +
      '<p class="me-nota">Cenário principal de lá: ' + esc(corta(anterior.leitura?.principal || anterior.leitura?.livre || '—', 220)) + '</p>' +
      '<label><span>A leitura anterior se confirmou?</span><select data-me-f="revisao.resultado"' + (ro ? ' disabled' : '') + '>' + Object.entries(RESULTADOS).map(([k, l]) => '<option value="' + k + '"' + (k === (valorDe(av, 'revisao.resultado') || '') ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label>' +
      campoTexto(av, 'revisao.texto', 'O que aconteceu e o que eu revi na minha interpretação', ro, 3) + '</section>' : '';
    const disp = st.disparos.filter((d) => d.estudo === e.id);
    const disparos = '<section class="me-sec" id="me1494-disp"><details' + (disp.length ? '' : '') + '><summary>Alertas disparados (' + disp.length + ')</summary>' + (disp.length ? '<ul class="me-hist">' + disp.slice(0, 60).map((d) => '<li class="me-num">' + fmtData(d.em) + ' · ' + esc(nomeAv({ n: d.avN })) + ' · ' + esc(d.rotulo) + ' ' + fmtPx(d.nivel) + ' · ' + esc((MODOS[d.modo] || d.modo).toLowerCase()) + ' · preço ' + fmtPx(d.px) + (d.fonte ? ' (' + esc(d.fonte) + (d.cotacaoEm ? ', ' + fmtHora(d.cotacaoEm) : '') + ')' : '') + '</li>').join('') + '</ul>' : '<p class="me-nota">Nenhum disparo ainda.</p>') + '</details></section>';
    const hist = (av.historico || []).slice().reverse();
    const historico = '<section class="me-sec" id="me1494-hist"><details><summary>Histórico de alterações da ' + esc(nomeAv(av)) + ' (' + hist.length + ')</summary>' + (hist.length ? '<ul class="me-hist">' + hist.slice(0, 80).map((h) => '<li>' + fmtData(h.em) + ' · <b>' + esc(h.campo) + '</b>: ' + (h.antes ? esc(h.antes) + ' → ' : '') + esc(h.depois) + '</li>').join('') + '</ul>' : '<p class="me-nota">Sem alterações registradas.</p>') + '</details></section>';
    const barra = ro ? '' : '<div class="me-salvar"><button type="button" class="btn" data-me-acao="salvar"' + (st.salvando ? ' disabled' : '') + '>' + (st.salvando ? 'Salvando…' : 'Salvar avaliação') + '</button>' +
      '<button type="button" class="btn s" data-me-acao="descartar"' + (sujo() ? '' : ' hidden') + '>Descartar alterações</button><span id="me1494-sujo" class="me-pill' + (sujo() ? ' me-on' : '') + '">' + (sujo() ? 'Alterações não salvas' : 'Tudo salvo') + '</span></div>';
    return topo + linha + aviso + dados + blocoPrints(e, av, ro) + leitura + estrutura + blocoFibo(e, av, ro) + revisao + disparos + historico + barra;
  }

  function telaComparar() {
    const e = estudoAtual(); if (!e || e.avaliacoes.length < 2) { st.tela = 'estudo'; return telaEstudo(); }
    const avs = e.avaliacoes;
    if (!avs.some((a) => a.id === st.cmp.a)) st.cmp.a = avs[avs.length - 2].id;
    if (!avs.some((a) => a.id === st.cmp.b)) st.cmp.b = avs[avs.length - 1].id;
    let A = avs.find((a) => a.id === st.cmp.a), B = avs.find((a) => a.id === st.cmp.b);
    if (A.n > B.n) [A, B] = [B, A];
    const sel = (k, v) => '<label><span>' + (k === 'a' ? 'Primeira' : 'Segunda') + '</span><select data-me-cmp="' + k + '">' + avs.map((a) => '<option value="' + esc(a.id) + '"' + (a.id === v ? ' selected' : '') + '>' + esc(nomeAv(a)) + ' · ' + fmtData(a.criadaEm, false) + '</option>').join('') + '</select></label>';
    const col = (a) => '<div><b>' + esc(nomeAv(a)) + '</b><p class="me-num">' + fmtData(deLocal(a.dataHora) ?? a.criadaEm) + ' · ' + esc(a.tf || '—') + ' · preço ' + fmtPx(a.preco) + '</p>' +
      [['Cenário principal', a.leitura?.principal], ['Cenário alternativo', a.leitura?.alternativo], ['O que esperava', a.leitura?.espero], ['O que invalidaria', a.leitura?.invalida], ['Minha leitura', a.leitura?.livre]].filter(([, v]) => v).map(([l, v]) => '<p><b>' + l + ':</b> ' + esc(corta(v, 600)) + '</p>').join('') + '</div>';
    const pa = new Map(alertasDe(A).map((x) => [x.id, x])), pb = new Map(alertasDe(B).map((x) => [x.id, x]));
    const ids = [...new Set([...pa.keys(), ...pb.keys()])].filter((id) => pa.get(id)?.preco > 0 || pb.get(id)?.preco > 0);
    const tabela = ids.length ? '<table class="me-tab"><caption class="me-nota" style="text-align:left">Níveis nas duas avaliações</caption><thead><tr><th scope="col">Nível</th><th scope="col">' + esc(nomeAv(A)) + '</th><th scope="col">' + esc(nomeAv(B)) + '</th></tr></thead><tbody>' +
      ids.map((id) => { const x = pa.get(id) || pb.get(id); return '<tr><th scope="row">' + esc(x.rotulo) + '</th><td>' + fmtPx(pa.get(id)?.preco) + '</td><td>' + fmtPx(pb.get(id)?.preco) + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="me-nota">As duas avaliações ainda não têm níveis com preço.</p>';
    const dispA = st.disparos.filter((d) => d.av === A.id);
    const r = st.cmp.res;
    const medido = !r ? '<div class="me-barra"><button type="button" class="btn s" data-me-acao="cmp-candles">Conferir o que o preço fez (candles diários)</button></div>'
      : r.carregando ? '<p class="me-nota" role="status">Buscando os candles diários…</p>'
        : r.erro ? '<p class="me-erro" role="alert">' + esc(r.erro) + '</p>'
          : '<p class="me-num">De ' + fmtData(r.de, false) + ' a ' + fmtData(r.ate, false) + ' (' + r.pregoes + ' pregões): máxima ' + fmtPx(r.hi) + ', mínima ' + fmtPx(r.lo) + ', último fechamento ' + fmtPx(r.fech) + '.</p>' +
            (r.niveis.length ? '<p><b>Níveis da ' + esc(nomeAv(A)) + ' tocados:</b> ' + (r.niveis.filter((n) => n.tocou).map((n) => esc(n.rotulo) + ' (' + fmtPx(n.preco) + ')').join(', ') || 'nenhum') + '.</p><p><b>Não tocados:</b> ' + (r.niveis.filter((n) => !n.tocou).map((n) => esc(n.rotulo) + ' (' + fmtPx(n.preco) + ')').join(', ') || 'nenhum') + '.</p>' : '') +
            '<p class="me-nota">Pela máxima e mínima dos candles diários do Terminal, a partir do dia da ' + esc(nomeAv(A)) + '.</p>';
    const evol = '<ol class="me-hist">' + avs.map((a) => '<li><b>' + esc(nomeAv(a)) + '</b> (' + fmtData(a.criadaEm, false) + '): ' + esc(corta(a.leitura?.principal || a.leitura?.livre || 'sem cenário escrito', 200)) + (a.revisao?.resultado ? ' · anterior: ' + esc(RESULTADOS[a.revisao.resultado]) : '') + '</li>').join('') + '</ol>';
    return '<div class="me-barra"><button type="button" class="btn s" data-me-acao="voltar-estudo">← ' + esc(e.tk) + ' · ' + esc(e.nome) + '</button></div>' +
      '<h4 style="margin:0">Comparar avaliações</h4><div class="me-campos">' + sel('a', st.cmp.a) + sel('b', st.cmp.b) + '</div>' +
      '<div class="me-cmp">' + col(A) + col(B) + '</div>' +
      (B.revisao?.texto || B.revisao?.resultado ? '<section class="me-sec"><h4>O que eu escrevi na ' + esc(nomeAv(B)) + ' sobre a anterior</h4><p>' + esc(RESULTADOS[B.revisao.resultado || '']) + (B.revisao.texto ? ': ' + esc(B.revisao.texto) : '') + '</p></section>' : '') +
      '<section class="me-sec"><h4>Previsto e o que aconteceu</h4>' + medido + '<p class="me-nota">Alertas da ' + esc(nomeAv(A)) + ' que dispararam: ' + (dispA.length ? dispA.map((d) => esc(d.rotulo) + ' em ' + fmtData(d.em)).join('; ') : 'nenhum') + '.</p></section>' +
      '<section class="me-sec">' + tabela + '</section>' +
      '<section class="me-sec"><h4>Evolução da tese</h4>' + evol + '</section>';
  }

  function inner() {
    const ow = dono(); if (st.owner !== ow) carregar();
    const avisos = (st.erro ? '<p class="me-erro" role="alert">' + esc(st.erro) + '</p>' : '') + '<p class="me-msg" role="status" aria-live="polite">' + esc(st.msg) + '</p>';
    const corpo = st.tela === 'novo' ? telaNovo() : st.tela === 'estudo' ? telaEstudo() : st.tela === 'comparar' ? telaComparar() : telaLista();
    return avisos + corpo;
  }
  const assinatura = () => [st.rev, st.tela, st.estudoId || '', st.avId || '', st.owner || ''].join('|');
  function html() {
    estilo();
    if (!st.carregado) carregar();
    return '<section class="me-box" id="me1494" data-me-sig="' + esc(assinatura()) + '" aria-labelledby="me1494-t">' +
      '<header class="me-cab"><h3 id="me1494-t">Meus Estudos</h3><p class="me-nota">Seus prints, sua leitura do mercado, Fibonacci e alertas por ativo, com cada avaliação guardada em sequência. Fica neste aparelho e não muda nenhum cálculo do Research.</p></header>' +
      '<div id="me1494-in">' + inner() + '</div></section>';
  }
  /** Laboratório com duas abas: estratégias (existente, intacta) e Meus Estudos. As duas ficam montadas. */
  function laboratorio(labHtml) {
    let aba = 'estrategias'; try { aba = w.localStorage?.getItem(LS_ABA) === 'estudos' ? 'estudos' : 'estrategias'; } catch {}
    const t = (k, l) => '<button type="button" role="tab" id="me1494-tab-' + k + '" aria-controls="me1494-p-' + k + '" aria-selected="' + (aba === k) + '" class="' + (aba === k ? 'on' : '') + '" data-me-lababa="' + k + '">' + l + '</button>';
    return '<div class="rtq-tabs me-lab-tabs" role="tablist" aria-label="Laboratório">' + t('estrategias', 'Estratégias') + t('estudos', 'Meus Estudos') + '</div>' +
      '<div role="tabpanel" id="me1494-p-estrategias" aria-labelledby="me1494-tab-estrategias"' + (aba === 'estrategias' ? '' : ' hidden') + '>' + (labHtml || '') + '</div>' +
      '<div role="tabpanel" id="me1494-p-estudos" aria-labelledby="me1494-tab-estudos"' + (aba === 'estudos' ? '' : ' hidden') + '>' + html() + '</div>';
  }
  function abaLab(k) {
    const doc = w.document; if (!doc) return;
    try { w.localStorage?.setItem(LS_ABA, k); } catch {}
    for (const x of ['estrategias', 'estudos']) {
      const p = doc.getElementById('me1494-p-' + x), b = doc.getElementById('me1494-tab-' + x);
      if (p) p.hidden = x !== k;
      if (b) { b.setAttribute('aria-selected', String(x === k)); b.classList.toggle('on', x === k); }
    }
  }
  function pinta() {
    const doc = w.document, el = doc?.getElementById?.('me1494-in');
    if (!el) return false;
    const S = w.DiarioScrollAbas, box = el.closest?.('#me1494');
    try { S?.capture?.(box); } catch {}
    st.rev++;
    el.innerHTML = inner();
    if (box) box.dataset.meSig = assinatura();
    try { S?.restore?.(box); } catch {}
    if (st.foco) { const f = doc.querySelector(st.foco); st.foco = ''; try { f?.focus?.({ preventScroll: true }); } catch {} }
    return true;
  }
  let noAnterior = null;
  function manterNo() {
    const doc = w.document, novo = doc?.getElementById?.('me1494');
    if (!novo) { noAnterior = null; return; }
    if (noAnterior && noAnterior !== novo && !noAnterior.isConnected && noAnterior.dataset.meSig === novo.dataset.meSig) {
      try { novo.replaceWith(noAnterior); return; } catch {}
    }
    noAnterior = novo;
  }
  async function verPrint(id) {
    const doc = w.document; if (!doc) return;
    const r = await lerPrintOuNuvem(id); if (!r?.imagem) { st.erro = 'Não encontrei esse print neste aparelho' + (st.owner && st.owner !== 'local' ? ' nem na cópia da nuvem.' : '. Entre na conta para guardar cópia dos prints na nuvem.'); pinta(); return; }
    doc.getElementById('me1494-img')?.remove();
    const ov = doc.createElement('div'); ov.id = 'me1494-img'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Print ampliado');
    ov.innerHTML = '<figure><img src="' + esc(r.imagem) + '" alt="' + esc(r.legenda || 'Print do estudo') + '"><figcaption>' + esc(r.legenda || '') + ' ' + fmtData(r.em) + '</figcaption><button type="button" class="btn" data-me-acao="fechar-img">Fechar</button></figure>';
    doc.body.appendChild(ov);
    ov.querySelector('button')?.focus?.();
  }

  /* ---------------- eventos ---------------- */
  const d = w.document;
  if (d && d.addEventListener) {
    d.addEventListener('click', (ev) => {
      const ab = ev.target?.closest?.('[data-me-lababa]');
      if (ab) { ev.preventDefault(); abaLab(ab.dataset.meLababa === 'estudos' ? 'estudos' : 'estrategias'); return; }
      const b = ev.target?.closest?.('[data-me-acao]');
      if (!b || !(b.closest('#me1494') || b.closest('#me1494-img'))) return;
      ev.preventDefault();
      const a = b.dataset.meAcao, id = b.dataset.id;
      const e = estudoAtual(), av = avAtual(e);
      if (a === 'novo') { st.tela = 'novo'; st.novo = { tk: st.filtro.tk || '', nome: '', dup: null }; st.erro = ''; st.msg = ''; st.foco = '[data-me-novo="tk"]'; pinta(); }
      else if (a === 'cancelar') { st.tela = 'lista'; st.erro = ''; pinta(); }
      else if (a === 'criar') criarEstudo(false);
      else if (a === 'criar-mesmo') criarEstudo(true);
      else if (a === 'abrir') abrirEstudoId(id);
      else if (a === 'card-print') abrirEstudoId(id, { print: true });
      else if (a === 'card-hist') abrirEstudoId(id, { rolar: 'me1494-hist' });
      else if (a === 'voltar') { if (sujo() && !w.confirm?.('Descartar as alterações que não foram salvas?')) return; if (sujo()) { st.form = {}; guardaRascunho(); } st.tela = 'lista'; st.estudoId = null; st.pend = []; st.msg = ''; st.erro = ''; pinta(); }
      else if (a === 'voltar-estudo') { st.tela = 'estudo'; st.cmp.res = null; pinta(); }
      else if (a === 'arquivar') { if (w.confirm?.('Arquivar este estudo? Nada é apagado; os alertas ficam pausados.') === false) return; mudarStatus(id, 'arquivado'); }
      else if (a === 'reativar') mudarStatus(id, 'ativo');
      else if (a === 'av') { if (sujo() && b.dataset.av !== av?.id && !w.confirm?.('Você tem alterações não salvas nesta avaliação. Sair delas mesmo assim? Elas ficam guardadas como rascunho.')) return; st.avId = b.dataset.av; st.form = editavel(e, avAtual(e)) ? (leRascunho(avAtual(e)) || {}) : {}; st.msg = ''; st.erro = ''; pinta(); }
      else if (a === 'nova-av') novaAvaliacao();
      else if (a === 'comparar') { st.tela = 'comparar'; st.cmp = { a: '', b: '', res: null }; pinta(); }
      else if (a === 'cmp-candles') conferirCandles();
      else if (a === 'add-print') escolher({});
      else if (a === 'trocar-print') escolher({ trocar: b.dataset.print });
      else if (a === 'rm-print') {
        if (!editavel(e, av)) return;
        if (w.confirm?.('Tirar este print da avaliação? Ele é apagado deste aparelho e deixa de aparecer no estudo.') === false) return;
        const pid = b.dataset.print;
        estruturaAv((x) => { x.prints = (x.prints || []).filter((p) => p.id !== pid); }, 'print retirado').then(() => tx('prints', 'readwrite', (s) => s.prints.delete(pid)).catch(() => {}));
      }
      else if (a === 'salvar-prints') salvarPrints();
      else if (a === 'descartar-prints') { st.pend = []; st.msg = ''; pinta(); }
      else if (a === 'rm-pend') { st.pend = st.pend.filter((p) => p.id !== b.dataset.pend); pinta(); }
      else if (a === 'ver-print') verPrint(b.dataset.print);
      else if (a === 'fechar-img') d.getElementById('me1494-img')?.remove();
      else if (a === 'usar-cotacao') {
        if (!e) return; const q = cotacao(e.tk), v = validar(q);
        if (!v.ok) { st.erro = 'Sem cotação válida de ' + e.tk + ' agora (' + v.motivo + '). Digite o preço.'; pinta(); return; }
        st.form.preco = String(q.px).replace('.', ','); st.form.precoFonte = q.fonte || 'Cotação'; st.form.precoAt = q.at || ''; st.erro = ''; st.msg = 'Preço de ' + fmtPx(q.px) + ' (' + (q.fonte || 'cotação') + ', ' + fmtHora(q.at) + '). Toque em Salvar avaliação.'; guardaRascunho(); pinta();
      }
      else if (a === 'calc-fibo') { if (editavel(e, av)) { calcFiboNoForm(av); guardaRascunho(); pinta(); } }
      else if (a === 'add-preco') estruturaAv((x) => { (x.extras ||= []).push({ id: novoId('x'), rotulo: '', preco: null, obs: '', alerta: { on: false, modo: 'atingir' } }); }, 'preço de alerta adicionado');
      else if (a === 'rm-preco') { const xid = b.dataset.x; for (const k of Object.keys(st.form)) if (k.startsWith('extras.#' + xid + '.')) delete st.form[k]; estruturaAv((x) => { x.extras = (x.extras || []).filter((y) => y.id !== xid); }, 'preço de alerta removido'); }
      else if (a === 'salvar') salvar();
      else if (a === 'descartar') { if (w.confirm?.('Descartar as alterações não salvas?') === false) return; st.form = {}; guardaRascunho(); st.msg = 'Alterações descartadas.'; pinta(); }
      else if (a === 'filtro-limpar') { st.filtro = { tk: '', status: 'ativo', de: '', ate: '' }; pinta(); }
    });
    const aoMudar = (ev) => {
      const t = ev.target; if (!t?.closest?.('#me1494')) return;
      if (t.dataset?.meF) {
        const e = estudoAtual(), av = avAtual(e); if (!editavel(e, av)) return;
        st.form[t.dataset.meF] = t.type === 'checkbox' ? t.checked : t.value;
        if (t.dataset.meF === 'preco') { delete st.form.precoFonte; delete st.form.precoAt; }
        guardaRascunho();
        const s = d.getElementById('me1494-sujo'); if (s) { s.textContent = 'Alterações não salvas'; s.classList.add('me-on'); }
        const ds = d.querySelector('#me1494 [data-me-acao="descartar"]'); if (ds) ds.hidden = false;
      } else if (t.dataset?.meNovo) { st.novo[t.dataset.meNovo] = t.value; if (t.dataset.meNovo === 'tk') st.novo.dup = null; }
      else if (t.dataset?.mePl) { const p = st.pend.find((x) => x.id === t.dataset.mePl); if (p) p.legenda = t.value; }
      else if (ev.type === 'change' && t.dataset?.meFiltro) { st.filtro[t.dataset.meFiltro] = t.value; pinta(); }
      else if (ev.type === 'change' && t.dataset?.meCmp) { st.cmp[t.dataset.meCmp] = t.value; st.cmp.res = null; pinta(); }
    };
    d.addEventListener('input', aoMudar);
    d.addEventListener('change', aoMudar);
    d.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && d.getElementById('me1494-img')) { d.getElementById('me1494-img').remove(); return; }
      if (ev.key === 'Enter' && ev.target?.dataset?.meNovo) { ev.preventDefault(); criarEstudo(false); }
    });
    d.addEventListener('paste', (ev) => {
      const box = d.getElementById('me1494'); if (!box || box.closest('[hidden]') || st.tela !== 'estudo') return;
      if (ev.target?.matches?.('input,textarea,[contenteditable="true"]')) return;
      const e = estudoAtual(); if (!editavel(e, avAtual(e))) return;
      const files = [...(ev.clipboardData?.items || [])].filter((x) => x.type?.startsWith('image/')).map((x) => x.getAsFile()).filter(Boolean);
      if (!files.length) return;
      ev.preventDefault(); receberArquivos(files, {});
    });
    w.addEventListener?.('diario:render', () => manterNo());
    // v1501: o aviso que chegou por push com o app aberto entra no histórico sem repetir; o toque abre o estudo.
    try {
      w.navigator?.serviceWorker?.addEventListener?.('message', (ev) => {
        const m = ev?.data; if (!m || typeof m !== 'object') return;
        if (m.meDisparo) receberPushNuvem(m.meDisparo).catch(() => false);
        if (typeof m.meAbrir === 'string') abrirDoAviso(m.meAbrir).catch(() => false);
      });
    } catch {}
    d.addEventListener('visibilitychange', () => { if (d.visibilityState === 'visible' && Date.now() - nv.puxadoEm > 5 * 60e3) { nv.puxadoEm = 0; nv.checadoEm = 0; } });
    try {
      const me = new URLSearchParams(w.location?.search || '').get('me');
      if (me && /^[A-Za-z0-9_-]{1,60}$/.test(me)) setTimeout(() => abrirDoAviso(me).catch(() => false), 1500);
    } catch {}
    // Alertas valem mesmo sem abrir a tela: carrega os estudos alguns segundos depois de o app abrir.
    if (w.indexedDB && typeof setTimeout === 'function') setTimeout(() => { if (!carregouVigia) { carregouVigia = true; carregar(); } }, 4000);
  }

  return Object.freeze({
    VERSAO, NIVEIS, MODOS, html, laboratorio, abrir, receberPrint, vigiar, carregar,
    calcularFibo, avaliarAlerta, validar, cotacao, aplicaRascunho, proximaAvaliacao, avaliacaoVazia, medirEntre, alertasDe, num, deLocal,
    chaveAlerta, listaAlertasNuvem, disparosDaNuvem, chavePrintNuvem, temCopiaNuvem, copiarPrintNuvem, restaurarPrintNuvem, dataUrlParaBlob, blobParaDataUrl, hashImagem: hash,
    sincronizarAlertas, enviarPrintsNuvem, receberPushNuvem, statusNuvem, _nv: nv,
    _st: st, _pinta: pinta,
  });
});
