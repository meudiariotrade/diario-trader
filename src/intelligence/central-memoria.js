/* v1446 — Cérebro central, fase 14: memória histórica e aprendizado.
 * Livro de registros só de acréscimo, encadeado por hash: previsões e resultados nunca são editados nem apagados.
 * A avaliação usa apenas dados com data posterior ao registro (sem olhar o futuro) e a referência tem de ser anterior.
 * Previsão sem dado para conferir vira "inconclusiva" e continua na conta (sem viés de sobrevivência).
 * O aprendizado só informa métricas; não altera nenhuma regra financeira homologada. */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioCentralMemoria = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1446;
  const CATEGORIAS = Object.freeze({ preco: 'Direção do preço', tese: 'Rumo da tese', antecipa: 'Alerta antecipou evento', evento: 'Evento previsto' });
  const LIM = { registros: 1500, toleranciaDias: 10, amostraMin: 10 };
  const req = (g, f) => w[g] || (typeof require === 'function' ? require(f) : null);
  const A = () => req('DiarioCentralAtivos', './central-ativos.js');
  function dono() { try { return (typeof syncOwner === 'function' && syncOwner()) || (typeof SESS !== 'undefined' && SESS?.uid) || 'local'; } catch { return 'local'; } }
  const LS = () => 'central-memoria-v1446:' + dono();
  const ls = () => { try { return w.localStorage || null; } catch { return null; } };
  const fin = (x) => typeof x === 'number' && Number.isFinite(x);
  function hash(s) { let h = 0x811c9dc5; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); }
  const corpo = (r) => JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'h').sort(([a], [b]) => a.localeCompare(b))));

  function ler() { try { const v = JSON.parse(ls()?.getItem(LS()) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }
  /* Acrescenta e encadeia. Ao passar do teto, os mais antigos vão para um "selo" que guarda as contagens (nada some das métricas). */
  function anexar(rec) {
    const L = ler();
    const ant = L[L.length - 1];
    const r = { ...rec, seq: (ant?.seq || 0) + 1, prev: ant?.h || '0' };
    r.h = hash(corpo(r));
    L.push(r);
    if (L.length > LIM.registros) {
      const sai = L.splice(0, L.length - LIM.registros);
      const selo = L[0]?.tipo === 'selo' ? L.shift() : null;
      const acum = { ...(selo?.contagens || {}) };
      for (const x of sai) if (x.tipo === 'resultado') { const k = x.origem + '|' + x.categoria + '|' + x.status; acum[k] = (acum[k] || 0) + 1; } else if (x.tipo === 'selo') for (const [k, v] of Object.entries(x.contagens || {})) acum[k] = (acum[k] || 0) + v;
      const s = { tipo: 'selo', seq: 0, contagens: acum, ate: sai[sai.length - 1].seq, prev: '0' };
      s.h = hash(corpo(s));
      L.unshift(s);
      if (L[1]) { L[1].prev = s.h; L[1].h = hash(corpo(L[1])); for (let i = 2; i < L.length; i++) { L[i].prev = L[i - 1].h; L[i].h = hash(corpo(L[i])); } }
    }
    try { ls()?.setItem(LS(), JSON.stringify(L)); } catch {}
    return r;
  }
  /* Confere a corrente: qualquer edição manual de uma previsão ou resultado quebra os hashes seguintes. */
  function verificar() {
    const L = ler();
    for (let i = 0; i < L.length; i++) {
      const r = L[i];
      if (hash(corpo(r)) !== r.h) return { ok: false, quebra: r.seq, motivo: 'registro alterado' };
      if (i > 0 && r.prev !== L[i - 1].h) return { ok: false, quebra: r.seq, motivo: 'ordem alterada' };
    }
    return { ok: true, registros: L.length };
  }

  /* Previsão: precisa de origem, categoria, empresa, direção, horizonte e, para preço, referência anterior ao registro. */
  /* v1450: confiança original e tipo de acontecimento ficam gravados junto (campos novos, opcionais; registros antigos seguem válidos). */
  const CONFIANCAS = ['alta', 'media', 'baixa'];
  function registrarPrevisao(p, o = {}) {
    const agora = o.agora || Date.now();
    if (!p || !CATEGORIAS[p.categoria]) return { ok: false, erro: 'categoria inválida' };
    const tk = A().norm(p.tk), empresa = A().idDe(tk);
    if (!empresa || !p.origem || !p.direcao || !(+p.horizonteDias > 0)) return { ok: false, erro: 'previsão incompleta' };
    if (p.categoria === 'preco') {
      const ref = p.referencia;
      if (!ref || !fin(ref.preco) || !(ref.preco > 0)) return { ok: false, erro: 'sem preço de referência' };
      if (!(Date.parse(ref.data) <= agora)) return { ok: false, erro: 'referência posterior ao registro' };
    }
    const L = ler();
    const aberta = L.find((x) => x.tipo === 'previsao' && x.origem === p.origem && x.categoria === p.categoria && x.empresa === empresa && x.direcao === p.direcao && x.fim > agora && !L.some((y) => y.tipo === 'resultado' && y.ref === x.id));
    if (aberta) return { ok: true, nova: false, previsao: aberta };
    const rec = anexar({ tipo: 'previsao', id: hash(p.origem + empresa + agora + Math.random()), origem: String(p.origem).slice(0, 40), categoria: p.categoria, tk, empresa, direcao: p.direcao, afirmacao: String(p.afirmacao || '').slice(0, 240), horizonteDias: +p.horizonteDias, limiarPct: fin(p.limiarPct) ? p.limiarPct : 0, referencia: p.referencia || null, em: agora, fim: agora + p.horizonteDias * 864e5, ...(CONFIANCAS.includes(p.confianca) ? { confianca: p.confianca } : {}), ...(p.tipoEvento ? { tipoEvento: String(p.tipoEvento).slice(0, 20) } : {}) });
    return { ok: true, nova: true, previsao: rec };
  }

  /* Avalia previsões vencidas com dados posteriores ao registro.
   * dados: { series: {TK:[{t,c}]}, estados: {TK:'estado da tese conferido em', estadosEm}, eventos: [{empresa, quando, relevancia, origem}] } */
  function avaliar(dados = {}, o = {}) {
    const agora = o.agora || Date.now(), L = ler();
    const feitos = new Set(L.filter((x) => x.tipo === 'resultado').map((x) => x.ref));
    const novos = [];
    for (const p of L.filter((x) => x.tipo === 'previsao' && !feitos.has(x.id))) {
      const limite = p.fim + LIM.toleranciaDias * 864e5;
      let status = null, valor = null, dadoEm = null;
      if (p.categoria === 'preco' || p.categoria === 'antecipa') {
        const s = (dados.series?.[p.tk] || []).filter((x) => fin(x.c) && x.t > p.em).sort((a, b) => a.t - b.t);
        if (p.categoria === 'antecipa') {
          const ev = (dados.eventos || []).find((e) => e.empresa === p.empresa && e.relevancia === 'alta' && Date.parse(e.quando) > p.em && Date.parse(e.quando) <= p.fim && e.origem !== p.origem);
          const ref = p.referencia?.preco, min = s.filter((x) => x.t <= p.fim).reduce((m, x) => Math.min(m, x.c), Infinity);
          const caiu = fin(ref) && fin(min) && min !== Infinity && (min / ref - 1) * 100 <= -(p.limiarPct || 10);
          if (ev || caiu) { status = 'acerto'; valor = ev ? { evento: String(ev.titulo || ev.tipo || '').slice(0, 120) } : { quedaPct: Math.round((min / ref - 1) * 1000) / 10 }; dadoEm = ev ? ev.quando : null; }
          else if (agora > p.fim) status = s.some((x) => x.t >= p.fim) || (dados.eventos || []).length ? 'erro' : agora > limite ? 'inconclusivo' : null;
        } else if (agora >= p.fim) {
          const pt = s.find((x) => x.t >= p.fim && x.t <= limite);
          if (pt) {
            const ret = (pt.c / p.referencia.preco - 1) * 100, lim = p.limiarPct || 0;
            status = p.direcao === 'alta' ? (ret > lim ? 'acerto' : ret < -lim ? 'erro' : 'neutro') : (ret < -lim ? 'acerto' : ret > lim ? 'erro' : 'neutro');
            valor = { retornoPct: Math.round(ret * 10) / 10, preco: pt.c }; dadoEm = new Date(pt.t).toISOString();
          } else if (agora > limite) status = 'inconclusivo';
        }
      } else if (p.categoria === 'tese' && agora >= p.fim) {
        const e = dados.estados?.[p.tk], em = dados.estadosEm?.[p.tk] || agora;
        if (e && em > p.em && em >= p.fim && em <= limite) {
          const piorou = ['enfraquecida', 'potencialmente_invalidada'].includes(e), melhorou = ['fortalecida', 'inalterada'].includes(e);
          status = p.direcao === 'piora' ? (piorou ? 'acerto' : melhorou ? 'erro' : 'neutro') : (melhorou ? 'acerto' : piorou ? 'erro' : 'neutro');
          valor = { estado: e }; dadoEm = new Date(em).toISOString();
        } else if (agora > limite) status = 'inconclusivo';
      } else if (p.categoria === 'evento' && agora >= p.fim) {
        const ev = (dados.eventos || []).find((e) => e.empresa === p.empresa && Date.parse(e.quando) > p.em && Date.parse(e.quando) <= p.fim);
        status = ev ? 'acerto' : 'erro'; valor = ev ? { evento: String(ev.titulo || '').slice(0, 120) } : null;
      }
      if (status) novos.push(anexar({ tipo: 'resultado', ref: p.id, origem: p.origem, categoria: p.categoria, tk: p.tk, status, valor, dadoEm, em: agora }));
    }
    return { avaliadas: novos.length, novos };
  }

  /* Métricas objetivas com o tamanho da amostra. Taxa só aparece com amostra mínima. */
  function metricas({ por = 'origem' } = {}) {
    const L = ler(), g = new Map();
    const add = (k, st, n = 1) => { const x = g.get(k) || { chave: k, acerto: 0, erro: 0, neutro: 0, inconclusivo: 0, abertas: 0 }; x[st] = (x[st] || 0) + n; g.set(k, x); };
    const sel = (o, c) => (por === 'categoria' ? c : o);
    for (const r of L) {
      if (r.tipo === 'resultado') add(sel(r.origem, r.categoria), r.status);
      if (r.tipo === 'selo') for (const [k, v] of Object.entries(r.contagens || {})) { const [o, c, st] = k.split('|'); add(sel(o, c), st, v); }
    }
    const res = new Set(L.filter((x) => x.tipo === 'resultado').map((x) => x.ref));
    for (const p of L.filter((x) => x.tipo === 'previsao' && !res.has(x.id))) add(sel(p.origem, p.categoria), 'abertas');
    return [...g.values()].map((x) => { const n = x.acerto + x.erro; return { ...x, avaliadas: n + x.neutro + x.inconclusivo, taxa: n >= LIM.amostraMin ? Math.round((x.acerto / n) * 1000) / 10 : null, aviso: n < LIM.amostraMin ? `Amostra pequena (${n} de ${LIM.amostraMin} necessárias)` : null }; }).sort((a, b) => b.avaliadas - a.avaliadas);
  }
  /* Leitura do aprendizado: o que acertou mais, o que falhou, alertas que anteciparam e riscos subestimados. Só informa. */
  function aprendizado() {
    const m = metricas(), c = metricas({ por: 'categoria' }), L = ler();
    const comTaxa = m.filter((x) => x.taxa != null);
    const subestimados = L.filter((x) => x.tipo === 'resultado' && x.categoria === 'preco' && x.status === 'erro' && fin(x.valor?.retornoPct) && x.valor.retornoPct <= -15).map((x) => `${x.tk}: caiu ${Math.abs(x.valor.retornoPct)}% contra a previsão de ${x.origem}.`).slice(0, 5);
    const anteciparam = L.filter((x) => x.tipo === 'resultado' && x.categoria === 'antecipa' && x.status === 'acerto').map((x) => `${x.tk} (${x.origem})`).slice(0, 5);
    let placarAurea = null; try { placarAurea = w.DiarioPlacarAurea?.resumo?.() || null; } catch {}
    return { porOrigem: m, porCategoria: c, melhores: comTaxa.slice().sort((a, b) => b.taxa - a.taxa).slice(0, 3), piores: comTaxa.slice().sort((a, b) => a.taxa - b.taxa).slice(0, 3), anteciparam, subestimados, placarAurea, integridade: verificar(), regra: 'Métricas apenas informam; nenhuma regra financeira é alterada automaticamente.' };
  }
  const registros = () => ler().slice();

  return Object.freeze({ VERSAO, CATEGORIAS, LIM, registrarPrevisao, avaliar, metricas, aprendizado, verificar, registros });
});
