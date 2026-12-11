/* v1446 — Cérebro central, fase 3: base de conhecimento compartilhada por empresa.
 * Linha do tempo versionada. Cada item guarda fonte, datas (publicação, coleta, atualização), tipo, natureza
 * (dado real, estimativa, projeção ou interpretação de IA), confiabilidade e validação.
 * Nada é apagado ao atualizar: a versão anterior vai para o histórico do item. No aparelho, por dono, com teto. */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioCentralConhecimento = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1446;
  const TIPOS = ['analise', 'preco_justo', 'indicador', 'conselho', 'aurea', 'tese', 'evento', 'alerta', 'risco', 'cenario', 'decisao', 'resultado', 'macro'];
  const NATUREZA = { dado_real: 'Dado real', estimativa: 'Estimativa', projecao: 'Projeção', interpretacao_ia: 'Interpretação de IA' };
  const VALIDACAO = { verificado: 'Verificado na fonte oficial', corroborado: 'Confirmado por duas fontes', fonte_unica: 'Fonte única, não confirmado', contraditorio: 'Fontes se contradizem', hipotese: 'Hipótese', nao_verificado: 'Não verificado' };
  const CONF = ['alta', 'media', 'baixa'];
  const LIM = { porEmpresa: 120, empresas: 80, historico: 10, resumo: 500 };
  const MODULOS_IA = new Set(['aurea_ia', 'conselho', 'ia']);

  function dono() { try { return (typeof syncOwner === 'function' && syncOwner()) || (typeof SESS !== 'undefined' && SESS?.uid) || 'local'; } catch { return 'local'; } }
  const LS = () => 'central-conhecimento-v1446:' + dono();
  const ls = () => { try { return w.localStorage || null; } catch { return null; } };
  const A = () => w.DiarioCentralAtivos || (typeof require === 'function' ? require('./central-ativos.js') : null);
  /* FNV-1a 32 bits: chave estável e barata (não é segurança). */
  function hash(s) { let h = 0x811c9dc5; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36); }
  const iso = (x) => { const t = typeof x === 'number' ? x : Date.parse(x || ''); return Number.isFinite(t) ? new Date(t).toISOString() : null; };
  const txt = (s, n = LIM.resumo) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);

  let cache = null, cacheDono = null;
  function ler() {
    if (cache && cacheDono === dono()) return cache;
    try { const v = JSON.parse(ls()?.getItem(LS()) || '{}'); cache = v && typeof v === 'object' ? v : {}; } catch { cache = {}; }
    cacheDono = dono();
    return cache;
  }
  function gravar() {
    const b = ler(), ks = Object.keys(b);
    if (ks.length > LIM.empresas) {
      const ult = (k) => Math.max(0, ...b[k].map((i) => Date.parse(i.atualizadoEm) || 0));
      ks.sort((x, y) => ult(x) - ult(y)).slice(0, ks.length - LIM.empresas).forEach((k) => delete b[k]);
    }
    try { ls()?.setItem(LS(), JSON.stringify(b)); return true; } catch { return false; }
  }

  /* Valida e normaliza um item. Devolve {erro} quando faltar o mínimo para rastrear a conclusão. */
  function normalizar(it, agora) {
    if (!it || typeof it !== 'object') return { erro: 'item vazio' };
    const tipo = TIPOS.includes(it.tipo) ? it.tipo : null;
    if (!tipo) return { erro: 'tipo inválido' };
    const id = it.empresa || A()?.idDe(it.tk);
    if (!id) return { erro: 'ativo sem identificação' };
    if (!txt(it.fonte, 160)) return { erro: 'sem fonte' };
    let natureza = NATUREZA[it.natureza] ? it.natureza : null;
    if (!natureza) return { erro: 'natureza não informada' };
    if ((it.ia || MODULOS_IA.has(it.modulo)) && natureza !== 'interpretacao_ia') natureza = 'interpretacao_ia';
    const validacao = VALIDACAO[it.validacao] ? it.validacao : 'nao_verificado';
    const conf = CONF.includes(it.confiabilidade) ? it.confiabilidade : (validacao === 'verificado' ? 'alta' : validacao === 'corroborado' ? 'media' : 'baixa');
    const coletadoEm = iso(it.coletadoEm) || iso(agora);
    const publicadoEm = iso(it.publicadoEm);
    const titulo = txt(it.titulo, 160), resumo = txt(it.resumo);
    const valor = it.valor && typeof it.valor === 'object' ? JSON.parse(JSON.stringify(it.valor)) : (it.valor == null ? null : it.valor);
    const chave = String(it.chave || hash([it.modulo || '', tipo, id, publicadoEm || '', titulo].join('|')));
    return { chave, empresa: id, tk: A()?.norm(it.tk) || null, tipo, modulo: txt(it.modulo || 'manual', 30), titulo, resumo, valor, natureza, validacao, confiabilidade: conf, fonte: txt(it.fonte, 160), link: /^https:\/\//.test(it.link || '') ? String(it.link).slice(0, 300) : null, publicadoEm, coletadoEm, evidencias: (Array.isArray(it.evidencias) ? it.evidencias : []).slice(0, 8).map((e) => txt(e, 200)) };
  }
  const conteudo = (x) => hash(JSON.stringify([x.titulo, x.resumo, x.valor, x.natureza, x.validacao, x.confiabilidade, x.evidencias]));

  /* Registra ou atualiza. Mesmo conteúdo = nada muda (idempotente). Conteúdo novo = nova versão, antiga vai ao histórico. */
  function registrar(it, o = {}) {
    const agora = o.agora || Date.now();
    const n = normalizar(it, agora);
    if (n.erro) return { ok: false, erro: n.erro };
    const b = ler(), L = (b[n.empresa] = b[n.empresa] || []);
    const at = L.find((x) => x.chave === n.chave);
    const h = conteudo(n);
    if (at && at.h === h) return { ok: true, novo: false, mudou: false, item: at };
    if (at) {
      at.historico = [{ versao: at.versao, em: at.atualizadoEm, titulo: at.titulo, resumo: at.resumo, valor: at.valor, natureza: at.natureza, validacao: at.validacao, confiabilidade: at.confiabilidade }, ...(at.historico || [])].slice(0, LIM.historico);
      Object.assign(at, n, { versao: at.versao + 1, h, atualizadoEm: iso(agora), criadoEm: at.criadoEm });
      gravar();
      return { ok: true, novo: false, mudou: true, item: at };
    }
    const novo = { ...n, versao: 1, h, criadoEm: iso(agora), atualizadoEm: iso(agora), historico: [] };
    L.push(novo);
    if (L.length > LIM.porEmpresa) {
      const fixos = new Set(['decisao', 'resultado', 'tese']);
      L.sort((x, y) => (Date.parse(x.atualizadoEm) || 0) - (Date.parse(y.atualizadoEm) || 0));
      const i = L.findIndex((x) => !fixos.has(x.tipo));
      L.splice(i >= 0 ? i : 0, 1);
    }
    gravar();
    return { ok: true, novo: true, mudou: true, item: novo };
  }

  function linha(tk, { tipo = null, desde = null, limite = 50 } = {}) {
    const id = String(tk || '').includes(':') ? tk : A()?.idDe(tk);
    const L = (ler()[id] || []).filter((x) => (!tipo || (Array.isArray(tipo) ? tipo.includes(x.tipo) : x.tipo === tipo)) && (!desde || (x.atualizadoEm || '') >= iso(desde)));
    return L.slice().sort((a, b) => String(b.publicadoEm || b.atualizadoEm).localeCompare(String(a.publicadoEm || a.atualizadoEm))).slice(0, limite);
  }
  const ultimo = (tk, tipo) => linha(tk, { tipo, limite: 1 })[0] || null;
  function versoes(tk, chave) { const id = String(tk).includes(':') ? tk : A()?.idDe(tk); const x = (ler()[id] || []).find((i) => i.chave === chave); return x ? [{ versao: x.versao, em: x.atualizadoEm, titulo: x.titulo, resumo: x.resumo, valor: x.valor }, ...(x.historico || [])] : []; }
  function empresas() { return Object.keys(ler()); }
  function limparCache() { cache = null; }

  return Object.freeze({ VERSAO, TIPOS, NATUREZA, VALIDACAO, LIM, hash, normalizar, registrar, linha, ultimo, versoes, empresas, limparCache });
});
