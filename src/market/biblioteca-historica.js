/* v1473 — Cálculos da Biblioteca histórica do Terminal que antes estavam soltos na tela ou vinham prontos do Supabase.
 * Tudo roda no aparelho; os dados públicos vêm do Cloudflare:
 *  - correlação com as variações calculadas sobre os preços alinhados nas datas em que TODOS os mercados abriram
 *    (antes cada série usava o próprio pregão anterior, e a segunda-feira do Bitcoin media domingo→segunda enquanto
 *    a do Ibovespa media sexta→segunda);
 *  - volatilidade por horário a partir das velas de 1 h (GET /v1/candles, 1 ano), só no horário de negócio do Brasil,
 *    com o salto da abertura medido à parte;
 *  - ciclos da Selic a partir das decisões oficiais do Copom (GET /v1/biblioteca-eventos);
 *  - datas oficiais de Copom, FOMC e payroll (mesma rota).
 * Sem timers: só busca quando a aba abre. Guarda no localStorage por 6 h.
 */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioBibliotecaHist = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  const VERSAO = 1473;
  const PUB = 'https://diario-trader.lucianosilva43567.workers.dev';
  const TTL = 6 * 36e5;
  const fin = (x) => typeof x === 'number' && isFinite(x);
  const memo = new Map(), voando = new Map();

  /* ---------- correlação ---------- */
  /**
   * series: { K: { d: [AAAA-MM-DD], c: [fechamento] } }. Devolve as variações de cada série entre datas comuns
   * consecutivas. juros(k) = true mede a diferença em pontos-base (Treasury), não em %.
   * opts.desde: só datas a partir desta (janela de calendário). opts.ultimos: só as N últimas variações.
   */
  function alinhar(series, ks, opts = {}) {
    const juros = opts.juros || (() => false);
    const mapas = ks.map((k) => {
      const s = series && series[k];
      if (!s || !Array.isArray(s.d)) return null;
      const m = new Map();
      for (let i = 0; i < s.d.length; i++) if (fin(s.c[i]) && s.c[i] > 0) m.set(s.d[i], s.c[i]);
      return m;
    });
    if (mapas.some((m) => !m || !m.size)) return null;
    let datas = [...mapas[0].keys()].filter((d) => mapas.every((m) => m.has(d))).sort();
    if (opts.desde) {
      const i = datas.findIndex((d) => d >= opts.desde);
      datas = i < 0 ? [] : datas.slice(Math.max(0, i - 1));
    }
    if (opts.ultimos) datas = datas.slice(-(opts.ultimos + 1));
    const D = datas.slice(1);
    const cols = mapas.map((m, j) => D.map((d, i) => {
      const a = m.get(datas[i]), b = m.get(d);
      return juros(ks[j]) ? (b - a) * 100 : (b / a - 1) * 100;
    }));
    return { D, cols };
  }

  function correlacao(a, b) {
    const n = Math.min(a.length, b.length);
    if (n < 10) return null;
    let ma = 0, mb = 0;
    for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; }
    ma /= n; mb /= n;
    let s = 0, sa = 0, sb = 0;
    for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; s += x * y; sa += x * x; sb += y * y; }
    return sa && sb ? s / Math.sqrt(sa * sb) : null;
  }

  function matriz(series, ks, opts = {}) {
    const al = alinhar(series, ks, opts);
    if (!al || al.D.length < 10) return null;
    return { ks, n: al.D.length, D: al.D, m: ks.map((_, i) => ks.map((__, j) => correlacao(al.cols[i], al.cols[j]))) };
  }

  /* ---------- volatilidade por horário ---------- */
  const HORARIO = { IBOV: [10, 17], USDBRL: [9, 17] };
  const brt = (t) => new Date((t - 3 * 3600) * 1000);
  const media = (L) => (L.length ? L.reduce((s, v) => s + v, 0) / L.length : null);
  function mediana(L) {
    if (!L.length) return null;
    const z = [...L].sort((a, b) => a - b), n = z.length;
    return n % 2 ? z[(n - 1) / 2] : (z[n / 2 - 1] + z[n / 2]) / 2;
  }

  /**
   * velas: [[t (s), o, h, l, c, v]] de 1 h. Mede |fechamento ÷ abertura − 1| de cada vela no horário de negócio
   * do Brasil e, à parte, o salto da abertura (abertura da 1ª vela do dia ÷ fechamento da última vela do dia anterior).
   * Se a fonte abre a 1ª vela no fechamento anterior na maioria dos dias, a 1ª hora inclui esse salto e a tela avisa.
   */
  function volHora(velas, tk = 'IBOV') {
    const [h0, h1] = HORARIO[tk] || [0, 23];
    const porDia = new Map();
    for (const v of velas || []) {
      if (!Array.isArray(v) || !fin(v[0]) || !(v[1] > 0) || !(v[4] > 0)) continue;
      const z = brt(v[0]), d = z.toISOString().slice(0, 10), h = z.getUTCHours();
      const dia = z.getUTCDay();
      if (dia === 0 || dia === 6 || h < h0 || h > h1) continue;
      (porDia.get(d) || porDia.set(d, []).get(d)).push({ t: v[0], h, o: v[1], c: v[4] });
    }
    const dias = [...porDia.keys()].sort(), g = {}, saltos = [];
    let primeira = null, mesmoFech = 0, comparados = 0;
    for (let i = 0; i < dias.length; i++) {
      const vs = porDia.get(dias[i]).sort((a, b) => a.t - b.t);
      if (primeira == null || vs[0].h < primeira) primeira = vs[0].h;
      for (const v of vs) (g[v.h] ||= []).push(Math.abs(v.c / v.o - 1) * 100);
      if (i) {
        const ant = porDia.get(dias[i - 1]);
        const fechAnt = ant[ant.length - 1].c, ab = vs[0].o;
        comparados++;
        if (Math.abs(ab / fechAnt - 1) < 1e-6) mesmoFech++;
        saltos.push(Math.abs(ab / fechAnt - 1) * 100);
      }
    }
    const horas = Object.keys(g).map(Number).sort((a, b) => a - b).map((h) => ({ h, media: media(g[h]), mediana: mediana(g[h]), n: g[h].length }))
      .filter((x) => x.n >= 20);
    const inclui = comparados > 0 && mesmoFech / comparados > 0.5;
    return {
      tk, horas, dias: dias.length, de: dias[0] || null, ate: dias[dias.length - 1] || null,
      abertura: { media: media(saltos), mediana: mediana(saltos), n: saltos.length, primeiraHoraIncluiSalto: inclui, mesmoFechamento: mesmoFech },
      primeiraHora: primeira,
    };
  }

  /* ---------- ciclos da Selic ---------- */
  /** decisoes: [{d, de, para}] (só as que mudaram a taxa). Mudanças no mesmo sentido com até 200 dias entre elas formam um ciclo. */
  function ciclosSelic(decisoes, series, hoje) {
    const z = [];
    for (const x of decisoes || []) {
      if (!x || !fin(x.de) || !fin(x.para) || x.de === x.para) continue;
      const dir = x.para > x.de ? 'alta' : 'queda', u = z[z.length - 1];
      if (u && u.dir === dir && Date.parse(x.d) - Date.parse(u.fim) < 200 * 864e5) { u.fim = x.d; u.para = x.para; u.n++; }
      else z.push({ dir, ini: x.d, fim: x.d, de: x.de, para: x.para, n: 1 });
    }
    const ret = (k, a, b) => {
      const s = series && series[k];
      if (!s || !s.d || !s.d.length || s.d[0] > a) return null; // a série começa depois do ciclo: não dá para medir
      const i = s.d.findIndex((d) => d >= a);
      let j = s.d.findIndex((d) => d >= b);
      if (j < 0) j = s.d.length - 1;
      return i >= 0 && j > i ? (s.c[j] / s.c[i] - 1) * 100 : null;
    };
    return z.map((c, i) => {
      const fimPer = z[i + 1] ? z[i + 1].ini : hoje;
      return { ...c, fimPer, emCurso: !z[i + 1], ibov: ret('IBOV', c.ini, fimPer), dolar: ret('USDBRL', c.ini, fimPer) };
    });
  }

  /* ---------- rede (Cloudflare) com cache local ---------- */
  const ls = root && root.localStorage;
  function guardado(chave) {
    const m = memo.get(chave);
    if (m) return m;
    try { const v = ls && JSON.parse(ls.getItem('diario-bh-' + chave) || 'null'); if (v) memo.set(chave, v); return v; } catch { return null; }
  }
  function guardar(chave, v) {
    memo.set(chave, v);
    try { ls && ls.setItem('diario-bh-' + chave, JSON.stringify(v)); } catch {}
  }
  async function buscar(chave, url, opts = {}) {
    const velho = guardado(chave), agora = opts.agora || Date.now();
    if (velho && !opts.forcar && agora - velho.ts < TTL) return velho;
    if (voando.has(chave)) return voando.get(chave);
    const f = opts.fetch || root.fetch;
    const p = (async () => {
      try {
        const r = await f(url, { signal: opts.signal });
        const j = await r.json().catch(() => null);
        if (!r.ok || !j) throw new Error((j && j.error) || 'HTTP ' + r.status);
        const v = { ts: agora, v: opts.reduzir ? opts.reduzir(j) : j };
        guardar(chave, v);
        return v;
      } catch (e) {
        if (velho) return { ...velho, desatualizado: true, erro: String(e.message || e) };
        throw e;
      } finally { voando.delete(chave); }
    })();
    voando.set(chave, p);
    return p;
  }
  const eventos = (opts) => buscar('eventos', PUB + '/v1/biblioteca-eventos', opts);
  const horas = (tk, opts) => buscar('horas-' + tk, PUB + '/v1/candles?ativo=' + encodeURIComponent(tk) + '&intervalo=60m1a', {
    ...opts,
    reduzir: (j) => {
      const v = { ...volHora(j.candles, tk), simbolo: j.simbolo || tk, fonte: j.fonte || 'Yahoo Finance', consultadoEm: j.consultadoEm || null };
      try { const E = root && root.DiarioEstudos; E && E.publicar(E.deVolHora(v, { fonte: v.fonte + ' · velas de 60 min', calculadoEm: v.consultadoEm || Date.now() })); } catch {}
      return v;
    },
  });
  /** Leitura síncrona do que já está guardado (para a tela pintar sem esperar). */
  /* Reserva do payroll quando a rota oficial falha: mesma regra do Worker (3ª sexta depois da semana
     que contém o dia 12 do mês anterior), que reproduz as divulgações do BLS de 2016 a dez/2026. */
  const PAYROLL_TROCA = { '2025-11-07': '2025-11-20', '2025-12-05': '2025-12-16', '2026-02-06': '2026-02-11' };
  const PAYROLL_SEM = ['2025-10-03'];
  function payrollDatas(ateISO) {
    const out = [], fim = ateISO || new Date().toISOString().slice(0, 10), ateAno = +fim.slice(0, 4);
    for (let a = 2016; a <= ateAno; a++) for (let m = 0; m < 12; m++) {
      const ref = new Date(Date.UTC(a, m - 1, 12)), d = new Date(ref);
      d.setUTCDate(ref.getUTCDate() + (6 - ref.getUTCDay()) + 20);
      const mm = d.getUTCMonth(), dia = d.getUTCDate();
      if (mm === 0 && dia <= 3) d.setUTCDate(dia + 7);
      else if (mm === 6 && (dia === 3 || dia === 4)) d.setUTCDate(dia - 1);
      let k = d.toISOString().slice(0, 10);
      if (PAYROLL_SEM.includes(k)) continue;
      k = PAYROLL_TROCA[k] || k;
      if (k < fim) out.push(k);
    }
    return out;
  }
  const atual = (chave) => guardado(chave);

  /* ---------- v1805: histórico diário sem login ----------
   * A série "hist" vem da função "terminal" do Supabase, que só responde com login. Sem login o Pulso ficava
   * "Carregando…" para sempre. Mesma base (Yahoo, fechamentos diários) pela rota pública do Cloudflare.
   * Fica só na memória: 7 séries de até 10 anos não cabem no localStorage (CLAUDE.md §8.2). */
  const HIST_PUB = Object.freeze([
    ['IBOV', 'Ibovespa', '1d10a'], ['USDBRL', 'Dólar', '1d10a'], ['SPX', 'S&P 500', '1d5a'], ['BRENT', 'Petróleo Brent', '1d5a'],
    ['OURO', 'Ouro', '1d5a'], ['DXY', 'Índice do dólar', '1d5a'], ['VIX', 'VIX', '1d5a'],
  ]);
  /** Velas [ts, o, h, l, c, v] → { d: AAAA-MM-DD, c: fechamento }, um ponto por dia (igual a leSerieY do Supabase). */
  function serieDeVelas(velas) {
    const d = [], c = [];
    for (const v of velas || []) {
      if (!Array.isArray(v) || !fin(v[0]) || !(v[4] > 0)) continue;
      const k = new Date(v[0] * 1000).toISOString().slice(0, 10);
      if (d[d.length - 1] === k) c[c.length - 1] = v[4];
      else { d.push(k); c.push(v[4]); }
    }
    return { d, c };
  }
  let histPubMemo = null, histPubVoo = null;
  function historicoPublico(opts = {}) {
    const agora = opts.agora || Date.now();
    if (histPubMemo && !opts.forcar && agora - histPubMemo.ts < TTL) return Promise.resolve(histPubMemo.v);
    if (histPubVoo) return histPubVoo;
    const f = opts.fetch || root.fetch;
    histPubVoo = (async () => {
      const series = {}, falhas = [];
      await Promise.all(HIST_PUB.map(async ([k, n, iv]) => {
        try {
          const r = await f(PUB + '/v1/candles?ativo=' + k + '&intervalo=' + iv, { signal: opts.signal });
          const j = await r.json().catch(() => null);
          if (!r.ok || !j) throw new Error('HTTP ' + r.status);
          const s = serieDeVelas(j.candles);
          if (s.c.length > 50) series[k] = { n, ...s }; else falhas.push(n);
        } catch { falhas.push(n); }
      }));
      let hr = null;
      try {
        const h = await horas('IBOV', { fetch: f, agora, signal: opts.signal });
        if (h && h.v && Array.isArray(h.v.horas) && h.v.horas.length) hr = { ibov: h.v.horas };
        else falhas.push('volatilidade por hora');
      } catch { falhas.push('volatilidade por hora'); }
      if (!Object.keys(series).length) throw new Error('Histórico público sem resposta agora.');
      const v = { gerado: new Date(agora).toISOString(), fonte: 'Yahoo Finance pela rota pública do app (fechamentos diários, até 10 anos)', series, selic: null, horas: hr, falhas, publico: true };
      histPubMemo = { ts: agora, v };
      return v;
    })().finally(() => { histPubVoo = null; });
    return histPubVoo;
  }

  return Object.freeze({ VERSAO, HORARIO, alinhar, correlacao, matriz, volHora, ciclosSelic, payrollDatas, eventos, horas, atual, HIST_PUB, serieDeVelas, historicoPublico, _limpar: () => { memo.clear(); histPubMemo = null; } });
});
