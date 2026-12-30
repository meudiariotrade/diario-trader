/* v1816 — Placar do Jornal do Pregão: o que o Jornal disse sobre WIN e WDO × o que o mercado fez.
 * Regras só por código (sem IA), usadas pela tela (Mercado › Notícias › Jornal) e pelo Worker diario-noticias
 * (que só guarda as velas). Mudou uma regra, suba REGRAS_VERSAO: conferência já gravada não é refeita.
 *
 * O que vale como previsão: o plano do Jornal do Pregão (viés, gatilho de alta, gatilho de baixa e níveis pelo
 * pivô clássico R2, R1, P, S1, S2). O Bom Dia não entra: ele só descreve o que move o mercado, sem viés nem nível.
 * Para qual pregão: edição da manhã (e a do meio do dia) vale para o próprio dia; edição da tarde/noite e a do
 * fim de semana valem para o pregão seguinte. Só conta a previsão registrada antes das 09:00 (Brasília) do pregão;
 * o registro é o horário em que a edição foi fechada no servidor (campo "gerado"), e, sem ele, quando o aparelho a viu.
 * Com várias previsões válidas para o mesmo pregão, vale a última antes das 09:00.
 *
 * Conferência com a vela diária do contrato (abertura, máxima, mínima e fechamento):
 * - viés "Alta" acerta se fechamento > abertura; "Baixa", se fechamento < abertura;
 * - viés "Neutro" acerta se o dia andou no máximo FAIXA_NEUTRO_PCT (0,25%) entre abertura e fechamento;
 * - gatilho: o nível sai do texto (R1, S1, pivô... ou um número perto do pivô). Alta é acionada se a máxima passou
 *   do nível; baixa, se a mínima passou. A entrada é o nível (ou a abertura, se o dia já abriu além dele). "A favor"
 *   vai da entrada até a máxima (alta) ou a mínima (baixa) do dia; com vela diária não se sabe a ordem dos movimentos;
 * - níveis: R1 tocado se a máxima chegou nele; S1, se a mínima chegou.
 * Dia sem vela fica "sem conferência" e não conta. Estatística: amostra e período sempre; com menos de AMOSTRA_MIN
 * pregões a tela avisa que a amostra é pequena; "acima do acaso" só com t ≥ 2 contra 50% (só viés de alta ou baixa).
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && !root.DiarioPlacarJornal) root.DiarioPlacarJornal = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const REGRAS_VERSAO = 1816;
  const FAIXA_NEUTRO_PCT = 0.25;
  const AMOSTRA_MIN = 20;
  const T_MIN = 2;
  const ABERTURA_MIN = 9 * 60; // 09:00 de Brasília
  const ATIVOS = Object.freeze(['win', 'wdo']);
  const NOME = Object.freeze({ win: 'WIN', wdo: 'WDO' });
  const CASAS = Object.freeze({ win: 0, wdo: 1 });
  const NIVEIS = Object.freeze(['R2', 'R1', 'P', 'S1', 'S2']);
  const EDICOES_MESMO_DIA = Object.freeze(['manha', 'meio']);
  const EDICOES_DIA_SEGUINTE = Object.freeze(['tarde', 'noite', 'fds']);

  const fin = (x) => typeof x === 'number' && Number.isFinite(x);
  const num = (x) => { const n = typeof x === 'string' && x.trim() === '' ? NaN : Number(x); return Number.isFinite(n) ? n : null; };
  const txt = (s, n = 200) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);
  const DIA_RE = /^\d{4}-\d{2}-\d{2}$/;

  /** Data (AAAA-MM-DD), minuto do dia e dia da semana em Brasília. */
  function brasilia(ms) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
    return { dia: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute, w: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday) };
  }
  const somaDias = (dia, n) => new Date(Date.parse(dia + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  /** Pregão da B3? Usa o calendário do app (DiarioSessoes, com feriados de 2026 e 2027); fora dele, segunda a sexta. */
  function ehPregao(dia) {
    if (!DIA_RE.test(String(dia || ''))) return false;
    try { const S = w && w.DiarioSessoes; if (S && typeof S.tradingDay === 'function') { const r = S.tradingDay('B3', dia); if (r === true || r === false) return r; } } catch (_) { /* segue sem calendário */ }
    const d = new Date(dia + 'T12:00:00Z').getUTCDay();
    return d !== 0 && d !== 6;
  }
  function proximoPregao(dia, eh = ehPregao) { for (let i = 1; i <= 14; i++) { const d = somaDias(dia, i); if (eh(d)) return d; } return null; }
  /** Horário (ms) da abertura que vale para o placar: 09:00 de Brasília (UTC−3, sem horário de verão desde 2019). */
  const abertura = (dia) => Date.parse(dia + 'T09:00:00-03:00');

  /** Pregão a que a edição se refere. */
  function alvoDaEdicao(dia, edicao, eh = ehPregao) {
    if (!DIA_RE.test(String(dia || ''))) return null;
    const ed = String(edicao || '').toLowerCase();
    if (EDICOES_MESMO_DIA.includes(ed)) return eh(dia) ? dia : proximoPregao(dia, eh);
    if (EDICOES_DIA_SEGUINTE.includes(ed)) return proximoPregao(dia, eh);
    return null;
  }

  const vies = (v) => (/^alta/i.test(String(v || '')) ? 'alta' : /^baixa/i.test(String(v || '')) ? 'baixa' : /^(neutr|lateral)/i.test(String(v || '')) ? 'neutro' : null);
  function niveisLimpos(n) {
    if (!n || typeof n !== 'object') return null;
    const o = {};
    for (const k of NIVEIS) { const v = num(n[k]); if (!(v > 0)) return null; o[k] = v; }
    if (!(o.R2 >= o.R1 && o.R1 >= o.P && o.P >= o.S1 && o.S1 >= o.S2)) return null;
    return o;
  }
  /** Número escrito em português ("129.850", "5.512,5", "129850"). */
  function numeroBr(s) {
    const t = String(s || '').trim();
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.'));
    if (/^\d+,\d+$/.test(t)) return Number(t.replace(',', '.'));
    if (/^\d+(\.\d{1,2})?$/.test(t)) return Number(t);
    return null;
  }
  /** Nível de preço citado num gatilho: o PRIMEIRO que aparece no texto ("perda do pivô leva ao S1" → pivô), seja o nome
   * do nível (R1, S1, pivô...) ou um número a até 6% do pivô. Sem os níveis do dia não há como conferir: null. */
  function nivelDoGatilho(texto, niveis) {
    const s = String(texto || '');
    if (!niveis || !s.trim() || s.trim() === '–') return null;
    const achados = [];
    for (const m of s.matchAll(/\b(R2|R1|S1|S2)\b/gi)) achados.push({ i: m.index, nivel: niveis[m[1].toUpperCase()], de: m[1].toUpperCase() });
    // "P" só sozinho (não o do S&P); "pivô" com ou sem acento.
    for (const m of s.matchAll(/(^|[^\p{L}\d&])([Pp]iv[oô]|P)(?![\p{L}\d&])/gu)) achados.push({ i: m.index + m[1].length, nivel: niveis.P, de: 'pivô' });
    for (const m of s.matchAll(/\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+,\d+|\d{3,}(?:\.\d{1,2})?/g)) {
      const v = numeroBr(m[0]);
      if (v > 0 && Math.abs(v / niveis.P - 1) <= 0.06) achados.push({ i: m.index, nivel: v, de: 'número' });
    }
    if (!achados.length) return null;
    achados.sort((a, b) => a.i - b.i);
    return { nivel: achados[0].nivel, de: achados[0].de };
  }

  /** Previsão normalizada a partir do JSON do Jornal do Pregão (função "mesa"). null se não houver nada conferível. */
  function normalizarPrevisao(m, vistoEm = Date.now(), eh = ehPregao) {
    if (!m || typeof m !== 'object') return null;
    const ch = /^jornal:(\d{4}-\d{2}-\d{2}):([a-z]+)$/.exec(String(m.chave || ''));
    const dia = ch ? ch[1] : String(m.dia || ''), edicao = ch ? ch[2] : String(m.edicao || '');
    const alvo = alvoDaEdicao(dia, edicao, eh);
    if (!alvo) return null;
    const g = Date.parse(m.gerado || ''), visto = fin(vistoEm) ? vistoEm : Date.now();
    const registro = fin(g) ? g : visto;
    const p = { k: `jornal:${dia}:${edicao}|${fin(g) ? new Date(g).toISOString() : 'v' + visto}`, dia, edicao, alvo, registro, registro_fonte: fin(g) ? 'servidor' : 'aparelho', visto, regras: REGRAS_VERSAO };
    let algum = false;
    for (const a of ATIVOS) {
      const pl = (m.plano && m.plano[a]) || {}, nv = niveisLimpos(m.niveis && m.niveis[a]);
      const ga = txt(pl.gatilho_alta, 200), gb = txt(pl.gatilho_baixa, 200), vi = vies(pl.vies);
      const x = { vies: vi, niveis: nv, gatilho_alta: ga && ga !== '–' ? ga : '', gatilho_baixa: gb && gb !== '–' ? gb : '' };
      x.nivel_alta = nivelDoGatilho(x.gatilho_alta, nv);
      x.nivel_baixa = nivelDoGatilho(x.gatilho_baixa, nv);
      if (vi || nv || x.nivel_alta || x.nivel_baixa) algum = true;
      p[a] = x;
    }
    return algum ? p : null;
  }
  /** Vale para o placar? (registrada antes das 09:00 do pregão-alvo) */
  const valida = (p) => !!p && fin(p.registro) && !!p.alvo && p.registro < abertura(p.alvo);

  /** A previsão que conta para o pregão: a última válida antes das 09:00. */
  function escolherPrevisao(previsoes, alvo) {
    let melhor = null;
    for (const p of Array.isArray(previsoes) ? previsoes : []) if (p && p.alvo === alvo && valida(p) && (!melhor || p.registro > melhor.registro)) melhor = p;
    return melhor;
  }

  /** Vela diária coerente: abertura, máxima, mínima e fechamento positivos, com a máxima e a mínima por fora. */
  function velaValida(v) {
    if (!v || typeof v !== 'object') return false;
    const o = num(v.o), h = num(v.h), l = num(v.l), c = num(v.c);
    return o > 0 && h > 0 && l > 0 && c > 0 && h >= l && h >= o && h >= c && l <= o && l <= c && DIA_RE.test(String(v.d || ''));
  }

  const r2 = (x) => Math.round(x * 100) / 100;
  function gatilho(lado, nv, v) {
    if (!nv || !(nv.nivel > 0)) return null;
    const L = nv.nivel;
    if (lado === 'alta') {
      const acionado = v.h > L, entrada = v.o > L ? v.o : L;
      return { lado, nivel: L, de: nv.de, acionado, entrada: acionado ? entrada : null, favor: acionado ? r2(v.h - entrada) : null, fech: acionado ? r2(v.c - entrada) : null };
    }
    const acionado = v.l < L, entrada = v.o < L ? v.o : L;
    return { lado, nivel: L, de: nv.de, acionado, entrada: acionado ? entrada : null, favor: acionado ? r2(entrada - v.l) : null, fech: acionado ? r2(entrada - v.c) : null };
  }

  /** Confere um ativo de uma previsão com a vela do pregão. Sem vela coerente: null (não conta). */
  function conferirAtivo(p, a, v) {
    if (!p || !p[a] || !velaValida(v) || v.d !== p.alvo) return null;
    const x = p[a], varPct = r2((v.c / v.o - 1) * 100);
    const r = { alvo: p.alvo, a, k: p.k, edicao: p.edicao, regras: REGRAS_VERSAO, vela: { o: v.o, h: v.h, l: v.l, c: v.c }, var_pct: varPct };
    if (x.vies) r.vies = { dito: x.vies, acertou: x.vies === 'alta' ? v.c > v.o : x.vies === 'baixa' ? v.c < v.o : Math.abs(varPct) <= FAIXA_NEUTRO_PCT };
    r.gat_alta = gatilho('alta', x.nivel_alta, v);
    r.gat_baixa = gatilho('baixa', x.nivel_baixa, v);
    if (x.niveis) r.niveis = { R1: x.niveis.R1, S1: x.niveis.S1, R2: x.niveis.R2, S2: x.niveis.S2, r1: v.h >= x.niveis.R1, s1: v.l <= x.niveis.S1, r2: v.h >= x.niveis.R2, s2: v.l <= x.niveis.S2 };
    if (!r.vies && !r.gat_alta && !r.gat_baixa && !r.niveis) return null;
    return r;
  }

  /** Conferências novas: pregões com vela e previsão válida que ainda não têm resultado gravado. O gravado não é refeito. */
  function conferirNovos(previsoes, velas, feitas) {
    const ja = new Set((Array.isArray(feitas) ? feitas : []).map((f) => f.alvo + '|' + f.a));
    const novas = [];
    for (const v of Array.isArray(velas) ? velas : []) {
      const a = String(v && v.a || '').toLowerCase();
      if (!ATIVOS.includes(a) || ja.has(v.d + '|' + a) || !velaValida(v)) continue;
      const p = escolherPrevisao(previsoes, v.d);
      const r = p ? conferirAtivo(p, a, v) : null;
      if (r) { novas.push(r); ja.add(v.d + '|' + a); }
    }
    return novas.sort((x, y) => x.alvo.localeCompare(y.alvo) || x.a.localeCompare(y.a));
  }

  /** t contra o acaso (50%): (acertos − n/2) / √(n/4). */
  const tAcaso = (k, n) => (n > 0 ? (k - n / 2) / Math.sqrt(n / 4) : null);
  const pct = (k, n) => (n > 0 ? Math.round((k / n) * 1000) / 10 : null);
  function rotulo(k, n) {
    const t = tAcaso(k, n), tt = t == null ? '' : 't = ' + t.toFixed(2).replace('.', ',');
    if (!n) return { nivel: 'vazio', texto: 'Ainda sem pregão conferido.' };
    if (n < AMOSTRA_MIN) return { nivel: 'pequena', texto: `Amostra pequena (${n} de ${AMOSTRA_MIN} pregões necessários): ainda não dá para separar do acaso (${tt}).` };
    if (t >= T_MIN) return { nivel: 'acima', texto: `Acima do acaso: ${tt} contra 50%, em ${n} pregões.` };
    if (t <= -T_MIN) return { nivel: 'abaixo', texto: `Abaixo do acaso: ${tt} contra 50%, em ${n} pregões (o contrário do viés acertou mais).` };
    return { nivel: 'acaso', texto: `Não dá para separar do acaso: ${tt} contra 50%, em ${n} pregões.` };
  }

  /** Placar de um ativo nas conferências gravadas (opcional: só de `de` a `ate`). Só entra a conferência feita com as
   * regras de agora: mudou REGRAS_VERSAO, o placar recomeça (o dia já conferido não é conferido de novo). */
  function placar(conferencias, a, { de = '', ate = '', regras = REGRAS_VERSAO } = {}) {
    const L = (Array.isArray(conferencias) ? conferencias : []).filter((r) => r && r.a === a && (r.regras == null || r.regras === regras) && (!de || r.alvo >= de) && (!ate || r.alvo <= ate));
    const dir = L.filter((r) => r.vies && r.vies.dito !== 'neutro'), neu = L.filter((r) => r.vies && r.vies.dito === 'neutro');
    const kDir = dir.filter((r) => r.vies.acertou).length, kNeu = neu.filter((r) => r.vies.acertou).length;
    const gats = (lado) => {
      const G = L.map((r) => r['gat_' + lado]).filter(Boolean), A = G.filter((g) => g.acionado);
      const media = A.length ? r2(A.reduce((s, g) => s + g.favor, 0) / A.length) : null;
      return { n: G.length, acionados: A.length, favor_medio: media, fechou_a_favor: A.filter((g) => g.fech > 0).length };
    };
    const N = L.filter((r) => r.niveis);
    const datas = L.map((r) => r.alvo).sort();
    return {
      a, nome: NOME[a], pregoes: L.length, de: datas[0] || null, ate: datas[datas.length - 1] || null,
      vies: { n: dir.length, acertos: kDir, pct: pct(kDir, dir.length), t: tAcaso(kDir, dir.length), rotulo: rotulo(kDir, dir.length) },
      neutro: { n: neu.length, acertos: kNeu, faixa_pct: FAIXA_NEUTRO_PCT },
      gatilho_alta: gats('alta'), gatilho_baixa: gats('baixa'),
      niveis: { n: N.length, r1: N.filter((r) => r.niveis.r1).length, s1: N.filter((r) => r.niveis.s1).length, nenhum: N.filter((r) => !r.niveis.r1 && !r.niveis.s1).length },
    };
  }

  /** Últimos `n` pregões até `hoje` (inclusive), do mais novo ao mais velho. */
  function ultimosPregoes(hoje, n = 5, eh = ehPregao) {
    const L = []; let d = hoje;
    for (let i = 0; i < 30 && L.length < n; i++) { if (eh(d)) L.push(d); d = somaDias(d, -1); }
    return L;
  }
  /** Linha da semana: para cada pregão e ativo, o que foi dito e o que aconteceu (ou por que não há conferência). */
  function semana(previsoes, conferencias, velas, agoraMs = Date.now(), eh = ehPregao) {
    const b = brasilia(agoraMs), dias = ultimosPregoes(b.dia, 5, eh);
    const temVela = new Set((Array.isArray(velas) ? velas : []).filter(velaValida).map((v) => v.d + '|' + String(v.a).toLowerCase()));
    return dias.map((d) => ({
      dia: d,
      ativos: ATIVOS.map((a) => {
        const c = (conferencias || []).find((r) => r.alvo === d && r.a === a);
        if (c) return { a, estado: 'conferido', c };
        const p = escolherPrevisao(previsoes, d);
        const tarde = (Array.isArray(previsoes) ? previsoes : []).some((x) => x && x.alvo === d && !valida(x));
        if (!p) return { a, estado: tarde ? 'depois_das_9' : 'sem_previsao' };
        if (d === b.dia && !temVela.has(d + '|' + a)) return { a, estado: 'aguardando', p: p[a] };
        return { a, estado: 'sem_vela', p: p[a] };
      }),
    }));
  }

  /** Linha só com números para o Telegram (ou qualquer resumo): "WIN: viés 6 de 10 (60%) · WDO: ...". */
  function linhaNumeros(conferencias, de, ate) {
    return ATIVOS.map((a) => { const p = placar(conferencias, a, { de, ate }); return `${NOME[a]}: viés ${p.vies.acertos} de ${p.vies.n}${p.vies.n ? ' (' + String(p.vies.pct).replace('.', ',') + '%)' : ''}`; }).join(' · ');
  }

  return Object.freeze({
    VERSION: 'v1816', REGRAS_VERSAO, FAIXA_NEUTRO_PCT, AMOSTRA_MIN, T_MIN, ABERTURA_MIN, ATIVOS, NOME, CASAS,
    brasilia, somaDias, ehPregao, proximoPregao, abertura, alvoDaEdicao, vies, niveisLimpos, numeroBr, nivelDoGatilho,
    normalizarPrevisao, valida, escolherPrevisao, velaValida, conferirAtivo, conferirNovos, tAcaso, rotulo, placar,
    ultimosPregoes, semana, linhaNumeros,
  });
});
