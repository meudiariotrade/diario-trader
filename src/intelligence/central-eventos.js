/* v1446 — Cérebro central, fase 4: motor central de eventos.
 * Classifica a relevância, identifica as empresas afetadas, descarta duplicados (chave idempotente),
 * aciona só os módulos necessários, registra cada processamento e permite reanálise quando chega evidência nova.
 * Fila local sem timers: processa na hora em que um evento entra (nada de polling). Falha de um módulo não para os outros.
 * Módulos de IA (Áurea e Conselho) nunca são chamados daqui: viram pedidos deduplicados que você dispara com um toque. */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioCentralEventos = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1446;
  /* Rotas pedidas no projeto, mais as dos tipos que o radar já produz. */
  const ROTAS = Object.freeze({
    resultado: ['research', 'aurea', 'conselho', 'teses'],
    divida: ['research', 'quant', 'conselho', 'teses'],
    gestao: ['aurea', 'research', 'conselho'],
    queda_preco: ['quant', 'teses'],
    macro: ['macro', 'quant', 'conselho'],
    ameaca_tese: ['radar', 'teses', 'research', 'conselho'],
    fato: ['aurea', 'research', 'teses'],
    guidance: ['research', 'aurea', 'conselho'],
    fusao: ['aurea', 'research', 'conselho'],
    regulacao: ['aurea', 'research', 'conselho'],
    provento: ['research', 'carteira'],
    noticia: ['aurea'],
    valuation: ['research', 'teses', 'carteira'],
  });
  const NOMES = { resultado: 'Resultado trimestral', divida: 'Mudança na dívida', gestao: 'Mudança na gestão', queda_preco: 'Queda forte de preço', macro: 'Mudança macroeconômica', ameaca_tese: 'Evento que ameaça a tese', fato: 'Fato relevante', guidance: 'Projeção da empresa', fusao: 'Fusão ou aquisição', regulacao: 'Regulação', provento: 'Provento', noticia: 'Notícia', valuation: 'Mudança no preço justo' };
  const MODULOS_IA = new Set(['aurea', 'conselho']);
  const LIM = { log: 300, feitos: 2000, diasFeito: 30, tentativas: 3, pedidos: 60 };
  const RX = {
    divida: /d[ií]vida|endividament|deb[eê]nture|alavancag|covenant|rating|rebaixament|emiss[aã]o de notas/i,
    gestao: /\bCEO\b|diretor[a]? (presidente|financeir)|\bCFO\b|presidente da (companhia|empresa)|ren[uú]ncia|conselho de administra|nova gest[aã]o|sucess[aã]o/i,
    resultado: /resultado|balan[cç]o|\bITR\b|\bDFP\b|lucro (l[ií]quido|trimestral)|earnings|trimestre/i,
    fusao: /fus[aã]o|aquisi[cç][aã]o|incorpora[cç][aã]o|\bOPA\b|merger/i,
  };

  function dono() { try { return (typeof syncOwner === 'function' && syncOwner()) || (typeof SESS !== 'undefined' && SESS?.uid) || 'local'; } catch { return 'local'; } }
  const ls = () => { try { return w.localStorage || null; } catch { return null; } };
  const K = (n) => 'central-eventos-' + n + '-v1446:' + dono();
  const lerJ = (k, d) => { try { const v = JSON.parse(ls()?.getItem(k) || 'null'); return v == null ? d : v; } catch { return d; } };
  const gravJ = (k, v) => { try { ls()?.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
  const A = () => w.DiarioCentralAtivos || (typeof require === 'function' ? require('./central-ativos.js') : null);
  const C = () => w.DiarioCentralConhecimento || (typeof require === 'function' ? require('./central-conhecimento.js') : null);
  const hash = (s) => C()?.hash(s) || String(s).length.toString(36);
  const dia = (t) => { const x = typeof t === 'number' ? t : Date.parse(t || ''); return Number.isFinite(x) ? new Date(x - 3 * 3600e3).toISOString().slice(0, 10) : 'sem-data'; };
  const normTit = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);

  const assinantes = new Map();
  const fila = [];
  let rodando = false;

  /* Tipo central a partir do tipo do radar e do texto. Só reclassifica com palavra explícita no título. */
  function tipoCentral(ev) {
    if (ROTAS[ev.tipoCentral]) return ev.tipoCentral;
    const t = String(ev.titulo || '') + ' ' + String(ev.nota || '');
    if (ev.tipo === 'juros' || ev.tipo === 'indicador') return 'macro';
    if (RX.divida.test(t)) return 'divida';
    if (RX.gestao.test(t)) return 'gestao';
    if (ev.tipo === 'resultado' || (ev.tipo !== 'provento' && RX.resultado.test(t))) return 'resultado';
    if (ev.tipo === 'fusao' || RX.fusao.test(t)) return 'fusao';
    if (ev.tipo === 'comunicado') return 'fato';
    return ROTAS[ev.tipo] ? ev.tipo : 'noticia';
  }

  /* Relevância: confiabilidade da fonte × impacto × exposição (posição e tese). Notícia de fonte única nunca passa de média. */
  const PESO_CONF = { oficial: 3, agenda: 3, calculo: 2, previsao: 2, imprensa2: 2, imprensa: 1, hipotese: 1 };
  function relevancia(ev, ativos) {
    const conf = PESO_CONF[ev.conf] || 1, imp = Math.max(1, Math.min(3, +ev.impacto || 1));
    const exp = Math.max(0, ...ativos.map((a) => (a.tese ? 2 : 0) + (a.carteira ? 1 + Math.min(2, (+a.peso || 0) / 10) : 0) + (a.ligacao === 'direta' ? 0.5 : 0)));
    const s = conf * imp + exp * 2;
    let nivel = s >= 10 ? 'alta' : s >= 5 ? 'media' : 'baixa';
    if ((ev.conf === 'imprensa' || ev.conf === 'hipotese') && nivel === 'alta') nivel = 'media';
    return { score: Math.round(s * 10) / 10, nivel };
  }

  /* Normaliza um evento de qualquer origem (radar, macro, preço, teses) num formato só. */
  function normalizar(ev, o = {}) {
    if (!ev || typeof ev !== 'object') return null;
    const tipo = tipoCentral(ev);
    const ativos = (Array.isArray(ev.ativos) ? ev.ativos : []).map((a) => (typeof a === 'string' ? { tk: a } : a)).filter((a) => a && a.tk)
      .map((a) => ({ tk: A()?.norm(a.tk) || String(a.tk).toUpperCase(), empresa: A()?.idDe(a.tk) || null, ligacao: a.ligacao || 'direta', carteira: !!a.carteira, tese: !!a.tese, peso: +a.peso || 0 }));
    const empresas = [...new Set(ativos.map((a) => a.empresa).filter(Boolean))].sort();
    const quando = ev.quando || ev.em || o.agora || Date.now();
    const chave = String(ev.chaveCentral || hash([tipo, empresas.join(','), dia(quando), normTit(ev.titulo)].join('|')));
    const evid = hash(JSON.stringify([ev.conf, ev.fonte, ev.link, ev.nota, ev.valor, ev.evidencia]));
    const rel = relevancia(ev, ativos);
    let modulos = (ROTAS[tipo] || ['aurea']).slice();
    if (ativos.some((a) => a.tese) && !modulos.includes('teses')) modulos.push('teses');
    if (ativos.some((a) => a.carteira) && !modulos.includes('carteira')) modulos.push('carteira');
    if (rel.nivel === 'baixa') modulos = modulos.filter((m) => !MODULOS_IA.has(m));
    return { chave, evid, tipo, tipoNome: NOMES[tipo] || tipo, titulo: String(ev.titulo || '').slice(0, 200), quando: typeof quando === 'number' ? new Date(quando).toISOString() : String(quando), origem: ev.origem || 'externo', conf: ev.conf || 'hipotese', fonte: ev.fonte || null, link: /^https:\/\//.test(ev.link || '') ? ev.link : null, ativos, empresas, relevancia: rel.nivel, score: rel.score, modulos, valor: ev.valor ?? null, nota: ev.nota || null };
  }

  /* ---------- assinaturas dos módulos ---------- */
  function assinar(modulo, fn) { if (typeof fn === 'function') assinantes.set(String(modulo), fn); return () => assinantes.delete(String(modulo)); }
  function modulosAssinados() { return [...assinantes.keys()]; }

  /* ---------- idempotência ---------- */
  function feitos(agora) {
    const m = lerJ(K('feitos'), {}), lim = agora - LIM.diasFeito * 864e5;
    for (const k of Object.keys(m)) if ((m[k].em || 0) < lim) delete m[k];
    return m;
  }

  /* Põe na fila. Mesmo evento com a mesma evidência é ignorado; evidência nova reabre a análise. */
  async function publicar(ev, o = {}) {
    const agora = o.agora || Date.now();
    const n = normalizar(ev, { agora });
    if (!n) return { aceito: false, motivo: 'evento inválido' };
    if (!n.empresas.length && n.tipo !== 'macro') return { aceito: false, motivo: 'nenhum ativo identificado' };
    const f = feitos(agora), at = f[n.chave];
    if (!o.forcar && at && at.evid === n.evid && !at.falhas) return { aceito: false, motivo: 'duplicado', chave: n.chave };
    if (fila.some((x) => x.chave === n.chave && x.evid === n.evid)) return { aceito: false, motivo: 'já na fila', chave: n.chave };
    n.reanalise = !!(at && at.evid !== n.evid);
    n.versao = at ? (at.versao || 1) + (n.reanalise ? 1 : 0) : 1;
    fila.push(n);
    if (o.processar !== false) await processar({ agora });
    return { aceito: true, chave: n.chave, reanalise: n.reanalise };
  }

  async function chamar(mod, ev, ctx) {
    const fn = assinantes.get(mod);
    if (!fn) return { ok: false, erro: 'módulo não conectado', tentativas: 0 };
    let ultimoErro = null;
    for (let t = 1; t <= LIM.tentativas; t++) {
      try {
        const r = await fn(ev, ctx);
        return { ok: true, tentativas: t, resumo: r?.resumo ? String(r.resumo).slice(0, 240) : null, pedido: r?.pedido || null };
      } catch (e) { ultimoErro = String(e?.message || e).slice(0, 160); }
    }
    return { ok: false, erro: ultimoErro, tentativas: LIM.tentativas };
  }

  /* Processa a fila em ordem. Cada módulo isolado: erro de um não interrompe os outros nem o próximo evento. */
  async function processar(o = {}) {
    if (rodando) return { pendentes: fila.length };
    rodando = true;
    const agora = o.agora || Date.now();
    let feitosN = 0;
    try {
      while (fila.length) {
        const ev = fila.shift();
        const resultados = {};
        for (const mod of ev.modulos) {
          if (MODULOS_IA.has(mod)) { resultados[mod] = { ok: true, tentativas: 0, pedido: pedir(mod, ev, agora) }; continue; }
          resultados[mod] = await chamar(mod, ev, { agora });
        }
        for (const [mod, r] of Object.entries(resultados)) if (r.ok && r.pedido && !MODULOS_IA.has(mod)) pedir(r.pedido.modulo || mod, { ...ev, motivoPedido: r.pedido.motivo }, agora);
        const falhas = Object.entries(resultados).filter(([, r]) => !r.ok && r.erro !== 'módulo não conectado').map(([m]) => m);
        const f = feitos(agora);
        f[ev.chave] = { evid: ev.evid, em: agora, versao: ev.versao, falhas: falhas.length ? falhas : null };
        const ks = Object.keys(f); if (ks.length > LIM.feitos) ks.sort((a, b) => f[a].em - f[b].em).slice(0, ks.length - LIM.feitos).forEach((k) => delete f[k]);
        gravJ(K('feitos'), f);
        const log = lerJ(K('log'), []);
        log.unshift({ chave: ev.chave, versao: ev.versao, reanalise: ev.reanalise, tipo: ev.tipo, tipoNome: ev.tipoNome, titulo: ev.titulo, quando: ev.quando, relevancia: ev.relevancia, empresas: ev.empresas, conf: ev.conf, fonte: ev.fonte, modulos: ev.modulos, resultados, em: agora });
        gravJ(K('log'), log.slice(0, LIM.log));
        registrarConhecimento(ev, agora);
        feitosN++;
      }
    } finally { rodando = false; }
    try { w.document?.dispatchEvent?.(new w.CustomEvent('diario:central', { detail: { processados: feitosN } })); } catch {}
    return { processados: feitosN, pendentes: fila.length };
  }

  /* O evento entra na base de conhecimento de cada empresa como dado real (oficial) ou notícia não confirmada. */
  function registrarConhecimento(ev, agora) {
    const KB = C(); if (!KB) return;
    const validacao = ev.conf === 'oficial' || ev.conf === 'agenda' || ev.conf === 'calculo' ? 'verificado' : ev.conf === 'imprensa2' ? 'corroborado' : ev.conf === 'imprensa' ? 'fonte_unica' : 'hipotese';
    const natureza = ev.conf === 'previsao' ? 'projecao' : ev.conf === 'hipotese' || ev.conf === 'calculo' ? 'estimativa' : 'dado_real';
    for (const id of ev.empresas) KB.registrar({ empresa: id, tipo: 'evento', modulo: 'eventos', chave: 'ev:' + ev.chave, titulo: ev.tipoNome + ': ' + ev.titulo, resumo: ev.nota || '', natureza, validacao, fonte: ev.fonte || ev.origem, link: ev.link, publicadoEm: ev.quando, valor: { relevancia: ev.relevancia, modulos: ev.modulos } }, { agora });
  }

  /* ---------- pedidos de análise por IA (deduplicados por empresa e módulo) ---------- */
  function pedir(modulo, ev, agora) {
    const p = lerJ(K('pedidos'), []);
    const out = [];
    for (const id of ev.empresas.length ? ev.empresas : ['MACRO']) {
      const at = p.find((x) => x.modulo === modulo && x.empresa === id && !x.feito);
      if (at) { if (!at.eventos.includes(ev.chave)) at.eventos = [ev.chave, ...at.eventos].slice(0, 8); at.motivos = [ev.motivoPedido || ev.tipoNome + ': ' + ev.titulo, ...at.motivos].slice(0, 5); at.em = agora; out.push(at); continue; }
      const novo = { id: hash(modulo + id + agora), modulo, empresa: id, tk: (ev.ativos.find((a) => a.empresa === id) || {}).tk || null, eventos: [ev.chave], motivos: [ev.motivoPedido || ev.tipoNome + ': ' + ev.titulo], relevancia: ev.relevancia, criado: agora, em: agora, feito: null };
      p.unshift(novo); out.push(novo);
    }
    gravJ(K('pedidos'), p.slice(0, LIM.pedidos));
    return out.map((x) => ({ id: x.id, empresa: x.empresa }));
  }
  const pedidos = ({ modulo = null, empresa = null, abertos = true } = {}) => lerJ(K('pedidos'), []).filter((x) => (!modulo || x.modulo === modulo) && (!empresa || x.empresa === empresa) && (!abertos || !x.feito));
  function concluirPedido(id, agora = Date.now()) { const p = lerJ(K('pedidos'), []); const x = p.find((i) => i.id === id); if (x) { x.feito = agora; gravJ(K('pedidos'), p); } return !!x; }
  const log = ({ empresa = null, limite = 50 } = {}) => lerJ(K('log'), []).filter((x) => !empresa || x.empresa === empresa || (x.empresas || []).includes(empresa)).slice(0, limite);
  /* Reprocessa só os eventos que tiveram módulo com falha (por toque ou no próximo evento, nunca por timer). */
  async function reprocessarFalhas(o = {}) {
    const agora = o.agora || Date.now(), f = feitos(agora), L = lerJ(K('log'), []);
    let n = 0;
    for (const [chave, v] of Object.entries(f)) {
      if (!v.falhas) continue;
      const e = L.find((x) => x.chave === chave); if (!e) continue;
      const res = e.resultados || {};
      for (const mod of v.falhas) { res[mod] = await chamar(mod, { ...e, ativos: (e.empresas || []).map((id) => ({ empresa: id })) }, { agora }); }
      const resta = v.falhas.filter((m) => !res[m].ok);
      v.falhas = resta.length ? resta : null; e.resultados = res; n++;
    }
    gravJ(K('feitos'), f); gravJ(K('log'), L);
    return { reprocessados: n };
  }
  function _limpar() { fila.length = 0; assinantes.clear(); ['feitos', 'log', 'pedidos'].forEach((n) => { try { ls()?.removeItem(K(n)); } catch {} }); }

  return Object.freeze({ VERSAO, ROTAS, NOMES, LIM, tipoCentral, relevancia, normalizar, assinar, modulosAssinados, publicar, processar, pedidos, concluirPedido, log, reprocessarFalhas, _limpar });
});
