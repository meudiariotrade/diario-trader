/* v1446 — Cérebro central, fase 14: memória histórica e aprendizado.
 * Livro de registros só de acréscimo, encadeado por hash: previsões e resultados nunca são editados nem apagados.
 * A avaliação usa apenas dados com data posterior ao registro (sem olhar o futuro) e a referência tem de ser anterior.
 * Previsão sem dado para conferir vira "inconclusiva" e continua na conta (sem viés de sobrevivência).
 * O aprendizado só informa métricas; não altera nenhuma regra financeira homologada.
 * v1492 (Fase 4): cenários congelados e versionados, avaliados por horizonte (1, 5 e 30 pregões); uma revisão vira
 * versão nova com "substitui", nunca edita a anterior. O selo deixa de recalcular a corrente (guarda o hash do último
 * registro que saiu), então uma edição antiga continua aparecendo como quebra. */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioCentralMemoria = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1492;
  const CATEGORIAS = Object.freeze({ preco: 'Direção do preço', tese: 'Rumo da tese', antecipa: 'Alerta antecipou evento', evento: 'Evento previsto', cenario: 'Cenário registrado' });
  const LIM = { registros: 1500, toleranciaDias: 10, amostraMin: 10 };
  const HORIZONTES = Object.freeze([1, 5, 30]);
  const DIRECOES_CENARIO = Object.freeze(['alta', 'queda', 'lateral']);
  const req = (g, f) => w[g] || (typeof require === 'function' ? require(f) : null);
  const A = () => req('DiarioCentralAtivos', './central-ativos.js');
  function dono() { try { return (typeof syncOwner === 'function' && syncOwner()) || (typeof SESS !== 'undefined' && SESS?.uid) || 'local'; } catch { return 'local'; } }
  const LS = (u) => 'central-memoria-v1446:' + (u || dono());
  const ls = () => { try { return w.localStorage || null; } catch { return null; } };
  const fin = (x) => typeof x === 'number' && Number.isFinite(x);
  function hash(s) { let h = 0x811c9dc5; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); }
  const corpo = (r) => JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'h').sort(([a], [b]) => a.localeCompare(b))));

  function ler(u) { try { const v = JSON.parse(ls()?.getItem(LS(u)) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }
  /* Acrescenta e encadeia. Ao passar do teto, os mais antigos vão para um "selo" que guarda as contagens (nada some das métricas). */
  let gravou = true;
  function anexar(rec, u) {
    const L = ler(u);
    const ant = L[L.length - 1];
    const r = { ...rec, seq: (ant?.seq || 0) + 1, prev: ant?.h || '0' };
    r.h = hash(corpo(r));
    L.push(r);
    if (L.length > LIM.registros) {
      const sai = L.splice(0, L.length - LIM.registros);
      const selo = L[0]?.tipo === 'selo' ? L.shift() : null;
      const acum = { ...(selo?.contagens || {}) };
      for (const x of sai) if (x.tipo === 'resultado') { const k = x.origem + '|' + x.categoria + '|' + x.status + (x.horizonte ? '|' + x.horizonte : ''); acum[k] = (acum[k] || 0) + 1; } else if (x.tipo === 'selo') for (const [k, v] of Object.entries(x.contagens || {})) acum[k] = (acum[k] || 0) + v;
      // v1492: o selo guarda o hash do último registro que saiu; os seguintes ficam intactos (nada é recalculado).
      const s = { tipo: 'selo', seq: 0, contagens: acum, ate: sai[sai.length - 1].seq, ultimoH: sai[sai.length - 1].h, prev: '0' };
      s.h = hash(corpo(s));
      L.unshift(s);
    }
    // v1501: guarda se o aparelho conseguiu gravar (a migração não apaga a origem quando falha).
    gravou = false;
    try { const a = ls(); if (a) { a.setItem(LS(u), JSON.stringify(L)); gravou = true; } } catch {}
    return r;
  }
  /* Confere a corrente: qualquer edição manual de uma previsão ou resultado quebra os hashes seguintes. */
  function verificar() {
    const L = ler();
    for (let i = 0; i < L.length; i++) {
      const r = L[i];
      if (hash(corpo(r)) !== r.h) return { ok: false, quebra: r.seq, motivo: 'registro alterado' };
      const okSelo = i === 1 && L[0].tipo === 'selo' && L[0].ultimoH && r.prev === L[0].ultimoH;
      if (i > 0 && r.prev !== L[i - 1].h && !okSelo) return { ok: false, quebra: r.seq, motivo: 'ordem alterada' };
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

  /* v1492: soma pregões (dias úteis; feriado só empurra a conferência para o pregão seguinte). */
  function maisPregoes(t, n) { const d = new Date(t); let k = 0; while (k < n) { d.setUTCDate(d.getUTCDate() + 1); const wd = d.getUTCDay(); if (wd !== 0 && wd !== 6) k++; } return d.getTime(); }
  const toleranciaCenario = (h) => (h <= 1 ? 3 : h <= 5 ? 5 : LIM.toleranciaDias);
  /* v1492 (Fase 4): cenário congelado. Uma previsão por horizonte (1, 5 e 30 pregões), com a mesma referência.
   * Revisar o cenário de uma mesma chave cria a versão seguinte, que aponta para a anterior em "substitui". */
  function registrarCenario(c, o = {}) {
    const agora = o.agora || Date.now();
    if (!c || !DIRECOES_CENARIO.includes(c.direcao)) return { ok: false, erro: 'direção inválida' };
    const tk = A().norm(c.tk), empresa = A().idDe(tk);
    if (!empresa || !c.origem) return { ok: false, erro: 'cenário incompleto' };
    const ref = c.referencia;
    if (!ref || !fin(ref.preco) || !(ref.preco > 0)) return { ok: false, erro: 'sem preço de referência' };
    if (!(Date.parse(ref.data) <= agora)) return { ok: false, erro: 'referência posterior ao registro' };
    const hs = [...new Set((Array.isArray(c.horizontes) && c.horizontes.length ? c.horizontes : HORIZONTES).map(Number).filter((h) => Number.isInteger(h) && h >= 1 && h <= 252))].sort((a, b) => a - b);
    if (!hs.length) return { ok: false, erro: 'horizonte inválido' };
    const origem = String(c.origem).slice(0, 40), chave = String(c.chave || empresa).slice(0, 80);
    const lim = fin(c.limiarPct) && c.limiarPct >= 0 && c.limiarPct <= 50 ? c.limiarPct : 0, afirmacao = String(c.afirmacao || '').slice(0, 240);
    const L = ler(), mesmos = L.filter((x) => x.tipo === 'previsao' && x.categoria === 'cenario' && x.origem === origem && x.empresa === empresa && x.chave === chave);
    const ult = mesmos.reduce((m, x) => (!m || x.versao > m.versao ? x : m), null);
    if (ult && mesmos.some((x) => x.cenarioId === ult.cenarioId && x.fim > agora) && ult.direcao === c.direcao && ult.limiarPct === lim && ult.afirmacao === afirmacao) return { ok: true, nova: false, cenarioId: ult.cenarioId, versao: ult.versao };
    const versao = (ult?.versao || 0) + 1, cenarioId = 'cn_' + hash(origem + empresa + chave + versao + agora);
    const base = { tipo: 'previsao', categoria: 'cenario', origem, tk, empresa, chave, cenarioId, versao, ...(ult ? { substitui: ult.cenarioId } : {}), direcao: c.direcao, afirmacao, limiarPct: lim, referencia: { preco: ref.preco, data: new Date(Date.parse(ref.data)).toISOString(), ...(ref.fonte ? { fonte: String(ref.fonte).slice(0, 40) } : {}) }, em: agora, ...(CONFIANCAS.includes(c.confianca) ? { confianca: c.confianca } : {}) };
    const previsoes = hs.map((h) => { const fim = maisPregoes(agora, h); return Object.freeze(anexar({ ...base, id: hash(cenarioId + '|' + h), horizonte: h, horizonteDias: Math.ceil((fim - agora) / 864e5), fim })); });
    return { ok: true, nova: true, cenarioId, versao, previsoes };
  }
  /* Cenários de uma chave, todas as versões, com o resultado de cada horizonte (só leitura). */
  function cenarios(f = {}) {
    const L = ler(), res = new Map(L.filter((x) => x.tipo === 'resultado' && x.categoria === 'cenario').map((x) => [x.ref, x]));
    const g = new Map();
    for (const p of L.filter((x) => x.tipo === 'previsao' && x.categoria === 'cenario' && (!f.tk || x.tk === A().norm(f.tk)) && (!f.chave || x.chave === f.chave))) {
      const c = g.get(p.cenarioId) || { cenarioId: p.cenarioId, versao: p.versao, substitui: p.substitui || null, origem: p.origem, tk: p.tk, chave: p.chave, direcao: p.direcao, afirmacao: p.afirmacao, referencia: p.referencia, em: p.em, horizontes: [] };
      const r = res.get(p.id);
      c.horizontes.push({ horizonte: p.horizonte, fim: p.fim, status: r ? r.status : 'aberto', retornoPct: r?.valor?.retornoPct ?? null, dadoEm: r?.dadoEm || null });
      g.set(p.cenarioId, c);
    }
    return [...g.values()].map((c) => Object.freeze({ ...c, horizontes: c.horizontes.sort((a, b) => a.horizonte - b.horizonte) })).sort((a, b) => b.em - a.em);
  }

  /* Avalia previsões vencidas com dados posteriores ao registro.
   * dados: { series: {TK:[{t,c}]}, estados: {TK:'estado da tese conferido em', estadosEm}, eventos: [{empresa, quando, relevancia, origem}] } */
  function avaliar(dados = {}, o = {}) {
    const agora = o.agora || Date.now(), L = ler();
    // v1492: um resultado com dado anterior ao registro não vale e não bloqueia uma nova conferência.
    const emDe = new Map(L.filter((x) => x.tipo === 'previsao').map((x) => [x.id, x.em]));
    const feitos = new Set(L.filter((x) => x.tipo === 'resultado' && !(x.dadoEm && Date.parse(x.dadoEm) <= (emDe.get(x.ref) || 0))).map((x) => x.ref));
    const novos = [];
    for (const p of L.filter((x) => x.tipo === 'previsao' && !feitos.has(x.id))) {
      const limite = p.fim + (p.categoria === 'cenario' ? toleranciaCenario(p.horizonte) : LIM.toleranciaDias) * 864e5;
      let status = null, valor = null, dadoEm = null;
      if (p.categoria === 'preco' || p.categoria === 'antecipa' || p.categoria === 'cenario') {
        const s = (dados.series?.[p.tk] || []).filter((x) => fin(x.c) && x.t > p.em).sort((a, b) => a.t - b.t);
        if (p.categoria === 'antecipa') {
          const ev = (dados.eventos || []).find((e) => e.empresa === p.empresa && e.relevancia === 'alta' && Date.parse(e.quando) > p.em && Date.parse(e.quando) <= p.fim && e.origem !== p.origem);
          const ref = p.referencia?.preco, min = s.filter((x) => x.t <= p.fim).reduce((m, x) => Math.min(m, x.c), Infinity);
          const caiu = fin(ref) && fin(min) && min !== Infinity && (min / ref - 1) * 100 <= -(p.limiarPct || 10);
          if (ev || caiu) { status = 'acerto'; valor = ev ? { evento: String(ev.titulo || ev.tipo || '').slice(0, 120) } : { quedaPct: Math.round((min / ref - 1) * 1000) / 10 }; dadoEm = ev ? ev.quando : null; }
          // v1492: só é erro quando os preços cobrem o prazo inteiro; lista de eventos sozinha não prova que não caiu.
          else if (agora > p.fim) status = s.some((x) => x.t >= p.fim) ? 'erro' : agora > limite ? 'inconclusivo' : null;
        } else if (agora >= p.fim) {
          const pt = s.find((x) => x.t >= p.fim && x.t <= limite);
          if (pt) {
            const ret = (pt.c / p.referencia.preco - 1) * 100, lim = p.limiarPct || 0;
            if (p.categoria === 'cenario') status = p.direcao === 'lateral' ? (Math.abs(ret) <= (lim || 1) ? 'acerto' : 'erro') : p.direcao === 'alta' ? (ret > lim ? 'acerto' : ret < -lim ? 'erro' : 'neutro') : (ret < -lim ? 'acerto' : ret > lim ? 'erro' : 'neutro');
            else status = p.direcao === 'alta' ? (ret > lim ? 'acerto' : ret < -lim ? 'erro' : 'neutro') : (ret < -lim ? 'acerto' : ret > lim ? 'erro' : 'neutro');
            valor = { retornoPct: Math.round(ret * 10) / 10, preco: pt.c }; dadoEm = new Date(pt.t).toISOString();
          } else if (agora > limite) status = 'inconclusivo';
        }
      } else if (p.categoria === 'tese' && agora >= p.fim) {
        const e = dados.estados?.[p.tk], em = dados.estadosEm?.[p.tk]; // v1492: sem data da conferência não conta (antes usava "agora")
        if (e && fin(em) && em > p.em && em >= p.fim && em <= limite) {
          const piorou = ['enfraquecida', 'potencialmente_invalidada'].includes(e), melhorou = ['fortalecida', 'inalterada'].includes(e);
          status = p.direcao === 'piora' ? (piorou ? 'acerto' : melhorou ? 'erro' : 'neutro') : (melhorou ? 'acerto' : piorou ? 'erro' : 'neutro');
          valor = { estado: e }; dadoEm = new Date(em).toISOString();
        } else if (agora > limite) status = 'inconclusivo';
      } else if (p.categoria === 'evento' && agora >= p.fim) {
        // v1492: sem lista de eventos não há como dizer que não aconteceu; vira inconclusivo depois da tolerância.
        const ev = Array.isArray(dados.eventos) ? dados.eventos.find((e) => e.empresa === p.empresa && Date.parse(e.quando) > p.em && Date.parse(e.quando) <= p.fim) : null;
        if (ev) { status = 'acerto'; valor = { evento: String(ev.titulo || '').slice(0, 120) }; dadoEm = ev.quando; }
        else if (Array.isArray(dados.eventos)) status = 'erro';
        else if (agora > limite) status = 'inconclusivo';
      }
      if (status) novos.push(anexar({ tipo: 'resultado', ref: p.id, origem: p.origem, categoria: p.categoria, tk: p.tk, status, valor, dadoEm, em: agora, ...(p.categoria === 'cenario' ? { horizonte: p.horizonte, cenarioId: p.cenarioId, versao: p.versao } : {}) }));
    }
    return { avaliadas: novos.length, novos };
  }

  /* Métricas objetivas com o tamanho da amostra. Taxa só aparece com amostra mínima. */
  function metricas({ por = 'origem' } = {}) {
    const L = ler(), g = new Map();
    const add = (k, st, n = 1) => { const x = g.get(k) || { chave: k, acerto: 0, erro: 0, neutro: 0, inconclusivo: 0, abertas: 0 }; x[st] = (x[st] || 0) + n; g.set(k, x); };
    // v1492: por 'horizonte' agrupa só os cenários, em "1 pregão", "5 pregões", "30 pregões".
    const rotH = (h) => (h ? h + (h === 1 ? ' pregão' : ' pregões') : null);
    const sel = (o, c, h) => (por === 'categoria' ? c : por === 'horizonte' ? (c === 'cenario' ? rotH(+h) : null) : o);
    for (const r of L) {
      if (r.tipo === 'resultado') { const k = sel(r.origem, r.categoria, r.horizonte); if (k) add(k, r.status); }
      if (r.tipo === 'selo') for (const [kk, v] of Object.entries(r.contagens || {})) { const [o, c, st, h] = kk.split('|'); const k = sel(o, c, h); if (k) add(k, st, v); }
    }
    const res = new Set(L.filter((x) => x.tipo === 'resultado').map((x) => x.ref));
    for (const p of L.filter((x) => x.tipo === 'previsao' && !res.has(x.id))) { const k = sel(p.origem, p.categoria, p.horizonte); if (k) add(k, 'abertas'); }
    return [...g.values()].map((x) => { const n = x.acerto + x.erro; return { ...x, avaliadas: n + x.neutro + x.inconclusivo, taxa: n >= LIM.amostraMin ? Math.round((x.acerto / n) * 1000) / 10 : null, aviso: n < LIM.amostraMin ? `Amostra pequena (${n} de ${LIM.amostraMin} necessárias)` : null }; }).sort((a, b) => b.avaliadas - a.avaliadas);
  }
  /* Leitura do aprendizado: o que acertou mais, o que falhou, alertas que anteciparam e riscos subestimados. Só informa. */
  function aprendizado() {
    const m = metricas(), c = metricas({ por: 'categoria' }), hz = metricas({ por: 'horizonte' }), L = ler();
    const comTaxa = m.filter((x) => x.taxa != null);
    const subestimados = L.filter((x) => x.tipo === 'resultado' && x.categoria === 'preco' && x.status === 'erro' && fin(x.valor?.retornoPct) && x.valor.retornoPct <= -15).map((x) => `${x.tk}: caiu ${Math.abs(x.valor.retornoPct)}% contra a previsão de ${x.origem}.`).slice(0, 5);
    const anteciparam = L.filter((x) => x.tipo === 'resultado' && x.categoria === 'antecipa' && x.status === 'acerto').map((x) => `${x.tk} (${x.origem})`).slice(0, 5);
    let placarAurea = null; try { placarAurea = w.DiarioPlacarAurea?.resumo?.() || null; } catch {}
    return { porOrigem: m, porCategoria: c, porHorizonte: hz, melhores: comTaxa.slice().sort((a, b) => b.taxa - a.taxa).slice(0, 3), piores: comTaxa.slice().sort((a, b) => a.taxa - b.taxa).slice(0, 3), anteciparam, subestimados, placarAurea, integridade: verificar(), regra: 'Métricas apenas informam; nenhuma regra financeira é alterada automaticamente.' };
  }
  const registros = () => ler().slice();

  /* v1501: previsões feitas antes do login ficam na área comum do aparelho ('local'). Ao entrar na conta, vão uma vez
   * para a área do dono: cada registro é acrescentado de novo na corrente da conta (com o hash e a ordem de origem em
   * "migrado"), sem duplicar (confere o hash de origem e o id) e sem perder (a área comum só é apagada depois que a
   * conta gravou tudo). O selo da área comum entra como registro "selo" encadeado, e as métricas já somam selos. */
  function migrarDeLocal(uid) {
    if (!uid || uid === 'local') return { ok: false, motivo: 'sem_conta' };
    const origem = ler('local');
    if (!origem.length) return { ok: true, movidos: 0, ignorados: 0 };
    const destino = ler(uid);
    const jaH = new Set(destino.map((x) => x.migrado?.h).filter(Boolean));
    const chaveDe = (x) => (x.tipo === 'previsao' ? 'p:' + x.id : x.tipo === 'resultado' ? 'r:' + x.ref + ':' + x.em + ':' + (x.horizonte || '') : null);
    const jaK = new Set(destino.map(chaveDe).filter(Boolean));
    let movidos = 0, ignorados = 0;
    for (const x of origem) {
      const k = chaveDe(x);
      if (jaH.has(x.h) || (k && jaK.has(k))) { ignorados++; continue; }
      const { seq, prev, h, ...corpoOrig } = x;
      const r = anexar({ ...corpoOrig, migrado: { de: 'local', seq: seq ?? null, h: h || null, em: Date.now() } }, uid);
      if (!gravou) return { ok: false, motivo: 'sem_espaco', movidos, ignorados };
      jaH.add(x.h); if (k) jaK.add(k); movidos++;
    }
    try { ls()?.removeItem(LS('local')); } catch {}
    return { ok: true, movidos, ignorados };
  }

  return Object.freeze({ VERSAO, CATEGORIAS, LIM, HORIZONTES, registrarPrevisao, registrarCenario, cenarios, avaliar, metricas, aprendizado, verificar, registros, migrarDeLocal });
});
