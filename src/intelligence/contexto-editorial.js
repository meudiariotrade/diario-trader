/*
 * v1493 · Contexto editorial dos produtos (Rádio, Bom Dia, Fechamento).
 * Não é um cérebro novo: só junta o que já existe no app (histórico da Rádio, hipóteses conferidas,
 * contribuição do Índices B3, estudos publicados e o sentimento do Pulso) num formato que os produtos
 * leem. Cada bloco leva fonte, data e natureza (fato, interpretação ou hipótese). Sem dado, o bloco some.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioContextoEditorial = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1493;
  const COBERTURA_MIN = 90;      // abaixo disso a soma dos pontos não representa o índice
  const CONCENTRADO = 50;        // três nomes com metade ou mais dos pontos movidos
  const MEMORIA_MAX = 3;         // edições anteriores do mesmo dia
  const SENT_TTL = 30 * 6e4;     // o sentimento muda devagar; meia hora de cache
  const PUB = 'https://diario-trader.lucianosilva43567.workers.dev';
  const fin = (x) => typeof x === 'number' && Number.isFinite(x);
  const txt = (s, n = 160) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);
  const diaSP = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  const num = (x, c = 0) => (fin(x) ? (Math.abs(x) >= 1000 ? Math.round(x).toLocaleString('pt-BR') : x.toFixed(c).replace('.', ',')) : '—');
  const pts = (x) => (fin(x) ? (x > 0 ? '+' : x < 0 ? '−' : '') + num(Math.abs(x), Math.abs(x) >= 10 ? 0 : 1) + ' pontos' : '—');
  const pct = (x) => (fin(x) ? (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(2).replace('.', ',') + '%' : '—');

  /* ---------- Memória da Rádio ---------- */
  /** Edições anteriores do mesmo dia (histórico já salvo pelo app), da mais antiga para a mais nova. */
  function memoriaEdicoes(hist, agora = Date.now(), programaAtual = '') {
    const dia = diaSP(agora);
    const L = (Array.isArray(hist) ? hist : []).filter((h) => {
      const t = Date.parse(h?.em || '');
      return Number.isFinite(t) && t <= agora && diaSP(t) === dia && h.roteiro;
    }).sort((a, b) => Date.parse(a.em) - Date.parse(b.em));
    return L.slice(-MEMORIA_MAX).map((h) => ({
      programa: txt(h.programa, 20), programaNome: txt(h.programaNome || h.programa, 40), hora: txt(h.hora, 5),
      manchete: txt(h.manchete, 140), resumo: txt(h.roteiro, 300), mesmoPrograma: !!programaAtual && h.programa === programaAtual,
      natureza: 'fato', fonte: 'Rádio do Pregão (histórico do app)', em: h.em,
    }));
  }
  /** Hipóteses do dia com o status que o próprio app conferiu (Fase 4). Nunca inventa status. */
  function hipotesesDoDia(agora = Date.now()) {
    try {
      const H = w.DiarioRadioHipoteses;
      if (!H?.memoriaDoDia) return [];
      return H.memoriaDoDia(diaSP(agora)).slice(-8).map((x) => ({ ...x, natureza: 'hipotese', fonte: 'Placar de hipóteses da Rádio' }));
    } catch { return []; }
  }

  /* ---------- Contribuição do Ibovespa em pontos ---------- */
  /** Resultado do calcIndice → bloco do produto. Abaixo da cobertura mínima devolve null (omite em vez de estimar). */
  function contribuicao(calc, meta = {}) {
    if (!calc || !fin(calc.pts) || !(calc.cobertura >= COBERTURA_MIN) || !Array.isArray(calc.itens)) return null;
    const mapa = (x) => ({ ativo: x.t, pontos: Math.round(x.pts * 10) / 10, variacao: Math.round(x.v * 100) / 100 });
    const altaPct = [...calc.itens].sort((a, b) => b.v - a.v)[0], baixaPct = [...calc.itens].sort((a, b) => a.v - b.v)[0];
    return {
      pontos: Math.round(calc.pts), variacao: Math.round(calc.var * 100) / 100, nivel: Math.round(calc.nivel),
      somaram: (calc.pos || []).slice(0, 3).map(mapa), tiraram: (calc.neg || []).slice(0, 3).map(mapa),
      maiorAltaPct: altaPct ? mapa(altaPct) : null, maiorQuedaPct: baixaPct ? mapa(baixaPct) : null,
      concentracao3: fin(calc.concentracao3) ? Math.round(calc.concentracao3) : null,
      concentrado: fin(calc.concentracao3) && calc.concentracao3 >= CONCENTRADO,
      top3: (calc.top3 || []).map((x) => x.t),
      altas: calc.altas, baixas: calc.baixas, cobertura: Math.round(calc.cobertura),
      natureza: 'fato', fonte: 'Carteira teórica da B3 · ' + (meta.rotulo || 'cotações do app'), em: meta.at ? new Date(meta.at).toISOString() : null,
      data: meta.data || null,
    };
  }
  /** Frases para o roteiro local, sempre separando pontos de percentual. */
  function linhasContribuicao(c) {
    if (!c) return [];
    const L = [];
    const ind = c.pontos >= 0 ? 'somou' : 'perdeu';
    L.push('Pela conta da carteira teórica, o Ibovespa ' + ind + ' ' + pts(Math.abs(c.pontos)).replace(/^[+−]/, '') + ', ' + pct(c.variacao) + '.');
    if (c.somaram.length) L.push('Quem mais somou pontos: ' + c.somaram.map((x) => x.ativo + ' ' + pts(x.pontos)).join(', ') + '.');
    if (c.tiraram.length) L.push('Quem mais tirou pontos: ' + c.tiraram.map((x) => x.ativo + ' ' + pts(x.pontos)).join(', ') + '.');
    const mq = c.maiorQuedaPct, tir = c.tiraram[0];
    if (mq && tir && mq.ativo !== tir.ativo && mq.variacao < 0) L.push('A maior queda em percentual foi ' + mq.ativo + ', ' + pct(mq.variacao) + ', mas quem mais pesou no índice foi ' + tir.ativo + '.');
    if (c.concentrado) L.push(c.top3.join(', ') + ' respondem por ' + c.concentracao3 + '% dos pontos movidos: movimento concentrado em poucos nomes.');
    if (c.pontos > 0 && c.baixas > c.altas) L.push('O índice subiu com mais ações em queda do que em alta.');
    if (c.pontos < 0 && c.altas > c.baixas) L.push('O índice caiu com mais ações em alta do que em queda.');
    return L;
  }

  /* ---------- Sentimento (Pulso, fear and greed) ---------- */
  let sentCache = null;
  function sentimentoDe(j, agora = Date.now()) {
    if (!j || typeof j !== 'object') return null;
    const out = {};
    for (const k of ['b3', 'eua', 'cripto']) {
      const x = j[k];
      if (!x || !fin(+x.valor)) continue;
      const v = +x.valor, ontem = fin(+x.ontem) ? +x.ontem : null;
      out[k] = { valor: Math.round(v), rotulo: txt(x.rotulo, 30), ontem: ontem == null ? null : Math.round(ontem),
        mudou: ontem != null && Math.abs(v - ontem) >= 10, extremo: v <= 20 || v >= 80, data: txt(x.data, 10), fonte: txt(x.fonte, 60) };
    }
    if (!Object.keys(out).length) return null;
    return { ...out, desatualizado: !!j.desatualizado, natureza: 'interpretacao', fonte: 'Pulso do Diário (índices de sentimento)', em: new Date(agora).toISOString() };
  }
  async function sentimento(agora = Date.now(), fetchFn) {
    if (sentCache && agora - sentCache.ts < SENT_TTL) return sentCache.v;
    let j = null;
    try { j = w.DiarioPublico?.peek?.('/v1/sentimento') || null; } catch {}
    if (!j) {
      try { j = await w.DiarioPublico?.get?.('/v1/sentimento', { ttl: SENT_TTL }); } catch { j = null; }
    }
    if (!j && typeof (fetchFn || w.fetch) === 'function') {
      try { const r = await (fetchFn || w.fetch)(PUB + '/v1/sentimento', { credentials: 'omit', signal: AbortSignal.timeout(5000) }); j = r.ok ? await r.json() : null; } catch { j = null; }
    }
    const v = sentimentoDe(j, agora);
    sentCache = { ts: agora, v };
    return v;
  }
  function linhasSentimento(s, varIbov) {
    if (!s) return [];
    const L = [];
    const nome = { b3: 'na B3', eua: 'nos Estados Unidos', cripto: 'em cripto' };
    for (const k of ['b3', 'eua', 'cripto']) {
      const x = s[k]; if (!x) continue;
      let f = 'O sentimento ' + nome[k] + ' está em ' + x.valor + (x.rotulo ? ', ' + x.rotulo.toLowerCase() : '');
      if (x.mudou) f += ', ante ' + x.ontem + ' no dia anterior';
      L.push(f + '.');
    }
    const b = s.b3;
    if (b && fin(varIbov) && ((b.valor >= 60 && varIbov <= -0.5) || (b.valor <= 40 && varIbov >= 0.5))) L.push('O índice e o sentimento da B3 andaram em direções diferentes hoje.');
    if (Object.values(s).some((x) => x && x.extremo)) L.push('Leituras extremas de sentimento são contexto, não sinal de compra ou venda.');
    if (s.desatualizado) L.push('A leitura de sentimento pode estar desatualizada.');
    return L;
  }

  /* ---------- Estudos (Copom, Fed, Payroll, sazonalidade) ---------- */
  const EVENTO = [['copom', /copom|selic/i], ['fed', /fomc|\bfed\b|interest rate decision|decis[aã]o de juros.*eua/i], ['payroll', /payroll|non[- ]?farm/i]];
  /** Eventos do dia na agenda → estudos publicados com confiança média ou melhor. */
  function estudosDoDia(agenda, programa, agora = Date.now()) {
    const E = w.DiarioEstudos;
    if (!E?.consultar) return [];
    const dia = diaSP(agora), hoje = new Set();
    for (const e of Array.isArray(agenda) ? agenda : []) {
      const t = Date.parse(e?.em || ''); if (!Number.isFinite(t) || diaSP(t) !== dia) continue;
      for (const [k, rx] of EVENTO) if (rx.test(String(e.t || ''))) hoje.add(k);
    }
    const tipos = [...hoje];
    if (programa === 'abertura') tipos.push('sazonalidade');
    const out = [];
    for (const k of tipos) {
      const r = E.consultar({ estudo: k, minConfianca: 'media', maxIdadeMs: 45 * 864e5 }, agora)[0];
      const frase = r ? E.texto(r) : null;
      if (frase) out.push({ estudo: k, frase: txt(frase, 320), amostra: r.amostra, confianca: r.confianca, natureza: 'interpretacao', fonte: txt(r.fonte, 80) || 'Estudos do app', em: r.calculadoEm });
    }
    return out.slice(0, 3);
  }

  /** Retrospectiva do Fechamento com os status que o app conferiu. */
  function linhasRetrospectiva(hips) {
    const L = (hips || []).filter((h) => h && h.hipotese);
    if (!L.length) return [];
    const ok = L.filter((h) => /^Confirmad/.test(h.status)).length, no = L.filter((h) => /^Invalidad/.test(h.status)).length;
    const out = ['Revendo o que a Rádio disse hoje: ' + L.length + (L.length === 1 ? ' hipótese' : ' hipóteses') + ', ' + ok + ' confirmada' + (ok === 1 ? '' : 's') + ' e ' + no + ' invalidada' + (no === 1 ? '' : 's') + ' até agora.'];
    for (const h of L.slice(-3)) out.push((h.edicao || 'Edição') + ' das ' + (h.hora || '—') + ': ' + txt(h.hipotese, 120).replace(/[.]$/, '') + '. Resultado: ' + String(h.status || 'em aberto').toLowerCase() + '.');
    return out;
  }

  /** Bloco único para o payload da Rádio (o worker só lê e cita). */
  function paraRadio(o = {}) {
    const p = {};
    if (o.memoria?.length) p.memoria = o.memoria.map(({ programaNome, hora, manchete, resumo, mesmoPrograma }) => ({ programaNome, hora, manchete, resumo, mesmoPrograma }));
    if (o.hipoteses?.length) p.hipotesesDoDia = o.hipoteses.map(({ edicao, hora, ativo, hipotese, status, retornoPct }) => ({ edicao, hora, ativo, hipotese, status, retornoPct }));
    if (o.contribuicao) p.contribuicao = o.contribuicao;
    if (o.estudos?.length) p.estudos = o.estudos.map(({ estudo, frase, amostra, confianca }) => ({ estudo, frase, amostra, confianca }));
    if (o.sentimento) p.sentimento = o.sentimento;
    return p;
  }

  /** Id determinístico do áudio no Telegram: mesmo dia, mesmo programa e mesmo texto não saem duas vezes. */
  function idAudioTelegram(dia, programa, roteiro) {
    let h = 2166136261;
    const s = String(roteiro || '');
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return 'radio:' + String(dia || '').replace(/[^0-9-]/g, '') + ':' + String(programa || 'boletim').replace(/[^a-z0-9_-]/gi, '') + ':' + h.toString(36);
  }

  return Object.freeze({
    VERSAO, COBERTURA_MIN, CONCENTRADO,
    memoriaEdicoes, hipotesesDoDia, contribuicao, linhasContribuicao,
    sentimentoDe, sentimento, linhasSentimento, estudosDoDia, linhasRetrospectiva, paraRadio, idAudioTelegram,
    _limpar: () => { sentCache = null; },
  });
});
