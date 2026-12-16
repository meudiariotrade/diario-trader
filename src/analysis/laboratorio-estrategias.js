/* v1445 — Laboratório de estratégias (Research › Carteiras › Laboratório).
 * Compara no mesmo ativo e no mesmo período as regras que o app já testa, sem motor novo:
 * - comprar e segurar e cruzamento de médias: motor do backtest BT do Terminal (DiarioTerminalBloomberg.backtest);
 * - setups Pisani (rompimento com OBV), Minervini, Fibonaccing e Elliott: walk-forward do motor técnico
 *   (DiarioTecnicoEngine.walkForward), no mesmo Web Worker do Técnico;
 * - acompanhamento real dos sinais da Mesa: DiarioResearchForward.resumoPorEstrategia.
 * Régua única: mesmo custo por operação para todas, sinal no candle fechado e ordem na abertura do pregão seguinte,
 * mesma janela de datas e o mesmo corte fora da amostra (o do walk-forward). Código calcula; nada vai ao Supabase.
 */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioLaboratorio = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 'v1453';
  const JANELA = 500;            // decisões do walk-forward (cerca de 2 anos de pregões)
  const DIA = 86400;
  const MIN_OPS = 30, MIN_FORA = 10;

  const ESTRATEGIAS = Object.freeze([
    { id: 'bh', nome: 'Comprar e segurar', familia: 'referencia', desc: 'Referência: comprado o período todo.' },
    { id: 'mm920', nome: 'Médias 9 × 20', familia: 'tendencia', variante: 'bt_sma9x20', curta: 9, longa: 20, desc: 'Comprado quando a média simples de 9 dias fica acima da de 20 (motor do BT do Terminal).' },
    { id: 'mm50200', nome: 'Médias 50 × 200', familia: 'tendencia', variante: 'bt_sma50x200', curta: 50, longa: 200, desc: 'Comprado quando a média simples de 50 dias fica acima da de 200 (motor do BT do Terminal).' },
    { id: 'pisani', nome: 'Rompimento com OBV (Pisani)', familia: 'setup', bib: 'pisani', desc: 'Rompimento confirmado pelo OBV e pullback, compra e venda, stop e alvo do plano, saída em até 10 pregões.' },
    { id: 'minervini', nome: 'Tendência Minervini (VCP)', familia: 'setup', bib: 'minervini', desc: 'Template de tendência 8/8 com VCP; exige força relativa histórica.' },
    { id: 'fibonaccing', nome: 'Virada com Fibonacci', familia: 'setup', bib: 'fibo', desc: 'Virada confirmada em zona de Fibonacci, compra e venda, stop e alvo do plano.' },
    { id: 'elliott', nome: 'Onda de Elliott com OBV', familia: 'setup', desc: 'Contagem de Elliott válida com OBV confirmando, compra e venda, stop e alvo do plano.' },
  ]);

  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  const media = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

  function mercadoDe(tk) {
    const t = String(tk || '').toUpperCase().trim();
    if (/^(BTC|ETH|SOL|BNB|XRP|ADA|DOGE)(-?USDT?|-?BRL)?$/.test(t)) return 'CRYPTO';
    if (/^[A-Z]{4}\d{1,2}[A-Z]?$/.test(t) || /\.SA$/.test(t) || t === 'IBOV' || t === '^BVSP') return 'BR';
    return 'US';
  }

  /* Candles do BT ([t em s, abertura, máxima, mínima, fechamento, volume]) limpos para os dois motores.
     Linha com preço incoerente sai; volume ausente vira 0 e é contado, para avisar que o OBV não confirma nada. */
  function limpar(L) {
    const out = [], vistos = new Set();
    let semVolume = 0;
    for (const b of Array.isArray(L) ? L : []) {
      if (!Array.isArray(b)) continue;
      const [t, o, h, l, c] = b.map(Number);
      let v = b[5] == null ? NaN : Number(b[5]);
      if (![t, o, h, l, c].every(Number.isFinite) || o <= 0 || l <= 0 || c <= 0 || h < Math.max(o, c, l) || l > Math.min(o, c, h)) continue;
      if (!Number.isFinite(v) || v < 0) { v = 0; semVolume++; }
      const ts = t > 1e11 ? Math.round(t / 1000) : t;
      if (vistos.has(ts)) continue;
      vistos.add(ts);
      out.push([ts, o, h, l, c, v]);
    }
    out.sort((a, b) => a[0] - b[0]);
    return { L: out, semVolume };
  }

  /* Setup do walk-forward → retornos diários na janela, com o mesmo custo de ida e volta cobrado na entrada. */
  function serieSetup(L, trades, i0, custoIdaVolta) {
    const idx = new Map(L.map((b, i) => [b[0] * 1000, i]));
    const n = L.length, rets = new Array(Math.max(0, n - i0)).fill(0);
    const ops = [];
    for (const tr of (Array.isArray(trades) ? trades : []).slice().sort((a, b) => a.entryBar - b.entryBar)) {
      const e = idx.get(tr.entryBar), x = idx.get(tr.exitBar), dir = tr.direction === -1 ? -1 : 1;
      if (e == null || x == null || e < i0 || x < e || !(tr.entry > 0) || !(tr.exit > 0)) continue;
      if (e === x) rets[e - i0] += dir * (tr.exit / tr.entry - 1) - custoIdaVolta;
      else {
        rets[e - i0] += dir * (L[e][4] / tr.entry - 1) - custoIdaVolta;
        for (let j = e + 1; j < x; j++) rets[j - i0] += dir * (L[j][4] / L[j - 1][4] - 1);
        rets[x - i0] += dir * (tr.exit / L[x - 1][4] - 1);
      }
      ops.push({ de: L[e][0], ate: L[x][0], ret: Number(tr.ret), r: Number(tr.r), dir });
    }
    return { ts: L.slice(i0).map((b) => b[0]), rets, ops };
  }

  /* Resultado do backtest BT do Terminal → retornos diários (regra e comprar e segurar) e operações fechadas. */
  function serieTerminal(R) {
    const daCurva = (cv) => cv.map((v, k) => (k ? v / cv[k - 1] - 1 : v - 1));
    return {
      ts: R.ts.slice(),
      est: daCurva(R.curvaEst),
      bh: daCurva(R.curvaBh),
      ops: (R.lista || []).filter((x) => x.ate != null).map((x) => ({ de: x.de, ate: x.ate, ret: x.ret })),
    };
  }

  /* Métricas de um trecho [de, ate] (em segundos) da série diária e das operações que entraram nele. */
  function metricas(ts, rets, ops, de, ate, custoIdaVolta, referencia) {
    const ix = [];
    for (let i = 0; i < ts.length; i++) if (ts[i] >= de && ts[i] <= ate) ix.push(i);
    if (ix.length < 2) return null;
    let eq = 1, pico = 1, queda = 0;
    const rs = ix.map((i) => rets[i]);
    for (const r of rs) { eq *= 1 + r; pico = Math.max(pico, eq); queda = Math.min(queda, eq / pico - 1); }
    const anos = Math.max((ts[ix[ix.length - 1]] - ts[ix[0]]) / (365.25 * DIA), 1 / 365.25);
    const m = media(rs);
    const dp = rs.length > 1 ? Math.sqrt(rs.reduce((a, r) => a + (r - m) ** 2, 0) / (rs.length - 1)) : 0;
    const o = referencia ? [] : (ops || []).filter((x) => x.de >= de && x.de <= ate);
    const g = o.filter((x) => x.ret > 0), p = o.filter((x) => x.ret <= 0);
    const mg = media(g.map((x) => x.ret)), mp = media(p.map((x) => x.ret));
    const comRisco = o.filter((x) => fin(x.r));
    return {
      total: eq - 1,
      aoAno: eq > 0 ? Math.pow(eq, 1 / anos) - 1 : -1,
      vol: dp * Math.sqrt(rs.length / anos),
      queda,
      operacoes: referencia ? null : o.length,
      acerto: o.length ? g.length / o.length : null,
      ganhoPerda: mg != null && mp != null && mp < 0 ? mg / Math.abs(mp) : null,
      porOperacao: o.length ? media(o.map((x) => x.ret)) : null,
      porOperacaoRisco: comRisco.length && comRisco.length === o.length ? media(comRisco.map((x) => x.r)) : null,
      custos: referencia ? custoIdaVolta : o.length * custoIdaVolta,
      de: ts[ix[0]], ate: ts[ix[ix.length - 1]],
    };
  }

  function situacao(e, todo, fora, motivoMotor) {
    if (e.familia === 'referencia') return { rotulo: 'Referência', nivel: 'ref', motivo: 'Base de comparação.' };
    const n = todo?.operacoes || 0, nf = fora?.operacoes || 0;
    if (n < MIN_OPS || nf < MIN_FORA) {
      return { rotulo: 'Não comprovado', nivel: 'nao', motivo: (n === 0 && motivoMotor ? motivoMotor + '. ' : '') + n + ' operaç' + (n === 1 ? 'ão' : 'ões') + ' (' + nf + ' fora da amostra); são precisas ' + MIN_OPS + ' e ' + MIN_FORA + '.' };
    }
    return { rotulo: 'Exploratório', nivel: 'exp', motivo: 'Amostra suficiente, mas custos estimados e preços sem ajuste corporativo certificado.' };
  }

  function curvaResumo(ts, rets, pontos = 60) {
    const eqs = []; let e = 1;
    for (const r of rets) eqs.push((e *= 1 + r));
    if (eqs.length <= pontos) return eqs.map((v, i) => [ts[i], v]);
    const out = [];
    for (let k = 0; k < pontos; k++) { const i = Math.round((k * (eqs.length - 1)) / (pontos - 1)); out.push([ts[i], eqs[i]]); }
    return out;
  }

  /* Junta tudo numa régua só. L: candles limpos; wf: walk-forward com trades; Bt: DiarioTerminalBloomberg; custo em fração. */
  function comparar({ L, wf, Bt, custoIdaVolta, tk, market, semVolume = 0 }) {
    if (!Array.isArray(L) || L.length < 263) return { erro: 'Histórico curto demais: são precisos pelo menos 263 pregões.' };
    if (!wf?.janela?.de || !wf.trades || typeof wf.trades !== 'object') return { erro: 'O teste dos setups não devolveu as operações.' };
    const idx = new Map(L.map((b, i) => [b[0] * 1000, i]));
    const iDec = idx.get(wf.janela.de);
    if (iDec == null || iDec + 1 >= L.length) return { erro: 'Não achei o início da janela de teste nos candles.' };
    const i0 = iDec + 1, de = L[i0][0], ate = L[L.length - 1][0];
    const corte = wf.sampleSplitAt ? Math.round(wf.sampleSplitAt / 1000) : L[Math.floor((i0 + L.length) / 2)][0];
    const custoLado = custoIdaVolta / 2;
    const out = [];
    let bhSerie = null;
    for (const e of ESTRATEGIAS) {
      let s = null, motivo = '';
      if (e.familia === 'setup') {
        const x = serieSetup(L, wf.trades[e.id] || [], i0, custoIdaVolta);
        s = { ts: x.ts, rets: x.rets, ops: x.ops };
        motivo = (wf.setups?.[e.id]?.trades === 0 && /RS histórico|look-ahead/.test(wf.setups[e.id].reason || '')) ? 'Sem força relativa histórica, o setup não é testado para não olhar o futuro' : '';
      } else {
        const regra = e.familia === 'referencia' ? { tipo: 'SMA', curta: 9, longa: 20 } : { tipo: 'SMA', curta: e.curta, longa: e.longa };
        const R = Bt.backtest(L, regra, { custo: custoLado, fora: 0.5, desde: de });
        if (R.erro) { out.push({ ...e, erro: R.erro }); continue; }
        const t = serieTerminal(R);
        if (e.familia === 'referencia') { s = { ts: t.ts, rets: t.bh, ops: [] }; bhSerie = s; }
        else s = { ts: t.ts, rets: t.est, ops: t.ops };
      }
      const ref = e.familia === 'referencia';
      const todo = metricas(s.ts, s.rets, s.ops, de, ate, custoIdaVolta, ref);
      const fora = metricas(s.ts, s.rets, s.ops, corte + 1, ate, custoIdaVolta, ref);
      out.push({ ...e, todo, fora, situacao: situacao(e, todo, fora, motivo), curva: curvaResumo(s.ts, s.rets) });
    }
    return { tk, market, custoIdaVolta, janela: { de, ate, corte }, estrategias: out, semVolume, bh: !!bhSerie, versao: VERSAO };
  }

  /* Leitura determinística do resultado (código calcula; a frase só descreve). */
  function resumo(res) {
    if (!res || res.erro) return '';
    const bh = res.estrategias.find((e) => e.id === 'bh' && e.fora);
    const regras = res.estrategias.filter((e) => e.id !== 'bh' && fin(e.fora?.aoAno) && (e.fora.operacoes || 0) > 0);
    if (!regras.length) return 'Nenhuma regra operou no trecho fora da amostra.';
    regras.sort((a, b) => b.fora.aoAno - a.fora.aoAno);
    const m = regras[0];
    const pct = (v) => (v > 0 ? '+' : '') + (v * 100).toFixed(1).replace('.', ',') + '%';
    let txt = 'Fora da amostra, a melhor foi ' + m.nome + ' (' + pct(m.fora.aoAno) + ' ao ano)';
    if (bh && fin(bh.fora.aoAno)) txt += m.fora.aoAno > bh.fora.aoAno ? ', acima de comprar e segurar (' + pct(bh.fora.aoAno) + ').' : ', abaixo de comprar e segurar (' + pct(bh.fora.aoAno) + ').';
    else txt += '.';
    if (m.situacao.nivel === 'nao') txt += ' Ainda não comprovada: poucas operações.';
    return txt;
  }

  /* ---------------- tela ---------------- */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = (v, d = 2) => (fin(v) ? v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—');
  const pc = (v, d = 1, sinal = true) => (fin(v) ? (sinal && v > 0 ? '+' : '') + nf(v * 100, d) + '%' : '—');
  const data = (t) => (fin(t) ? new Date(t * 1000).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : '—');
  const cls = (v) => (!fin(v) || v === 0 ? '' : v > 0 ? 'lab-pos' : 'lab-neg');

  function sparkline(e, corte) {
    const pts = e.curva || [];
    if (pts.length < 2) return '';
    const W = 260, H = 54, ys = pts.map((p) => p[1]), mn = Math.min(...ys), mx = Math.max(...ys), t0 = pts[0][0], t1 = pts[pts.length - 1][0];
    const x = (t) => ((t - t0) / Math.max(1, t1 - t0)) * W, y = (v) => H - 4 - ((v - mn) / Math.max(1e-9, mx - mn)) * (H - 8);
    const xc = Math.max(0, Math.min(W, x(corte)));
    const d = pts.map((p, i) => (i ? 'L' : 'M') + x(p[0]).toFixed(1) + ' ' + y(p[1]).toFixed(1)).join('');
    return '<svg class="lab-spark" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="Evolução de 1 aplicado na estratégia"><rect x="' + xc.toFixed(1) + '" y="0" width="' + (W - xc).toFixed(1) + '" height="' + H + '" class="lab-oos"/><path d="' + d + '" class="lab-linha ' + (ys[ys.length - 1] >= 1 ? 'lab-pos' : 'lab-neg') + '"/></svg>';
  }

  function forwardLinha(e) {
    if (!e.bib) return '';
    let m = null;
    try { m = w.DiarioResearchForward?.resumoPorEstrategia?.(e.bib) || null; } catch { m = null; }
    if (!m || !m.encerradas) return '<p class="lab-nota">Sinais reais da Mesa com este setup: nenhum encerrado ainda.</p>';
    return '<p class="lab-nota">Sinais reais da Mesa (todos os ativos): ' + m.encerradas + ' encerrado' + (m.encerradas > 1 ? 's' : '') + ', acerto ' + nf(m.winRate, 1) + '%, ' + nf(m.expectancyR, 2) + ' vezes o risco por operação.</p>';
  }

  function cartao(e, res) {
    if (e.erro) return '<article class="lab-card"><header><b>' + esc(e.nome) + '</b></header><p class="lab-nota">' + esc(e.erro) + '</p></article>';
    const T = e.todo || {}, F = e.fora || {};
    const linha = (rot, a, b) => '<tr><th scope="row">' + rot + '</th><td class="' + (a.c || '') + '">' + a.v + '</td><td class="' + (b.c || '') + '">' + b.v + '</td></tr>';
    const val = (m, k) => {
      if (!m) return { v: '—' };
      const v = m[k];
      if (k === 'total' || k === 'aoAno' || k === 'porOperacao') return { v: pc(v), c: cls(v) };
      if (k === 'vol') return { v: pc(v, 1, false) };
      if (k === 'queda') return { v: pc(v), c: v < 0 ? 'lab-neg' : '' };
      if (k === 'acerto') return { v: fin(v) ? nf(v * 100, 0) + '%' : '—' };
      if (k === 'ganhoPerda') return { v: fin(v) ? nf(v, 2) : '—' };
      if (k === 'porOperacaoRisco') return { v: fin(v) ? nf(v, 2) + ' vezes o risco' : '—', c: cls(v) };
      if (k === 'operacoes') return { v: v == null ? '—' : String(v) };
      if (k === 'custos') return { v: pc(-v, 2) };
      return { v: '—' };
    };
    const rows = [['Retorno no período', 'total'], ['Retorno ao ano', 'aoAno'], ['Volatilidade ao ano', 'vol'], ['Maior queda', 'queda'], ['Operações', 'operacoes'], ['Taxa de acerto', 'acerto'], ['Ganho médio ÷ perda média', 'ganhoPerda'], ['Ganho por operação', 'porOperacao'], ['Ganho por operação em risco', 'porOperacaoRisco'], ['Custos pagos', 'custos']]
      .filter(([, k]) => !(e.familia !== 'setup' && k === 'porOperacaoRisco') && !(e.familia === 'referencia' && ['operacoes', 'acerto', 'ganhoPerda', 'porOperacao'].includes(k)));
    return '<article class="lab-card" data-lab-est="' + esc(e.id) + '">' +
      '<header><b>' + esc(e.nome) + '</b><span class="lab-pill lab-' + e.situacao.nivel + '">' + esc(e.situacao.rotulo) + '</span></header>' +
      '<p class="lab-desc">' + esc(e.desc) + '</p>' + sparkline(e, res.janela.corte) +
      '<table class="lab-tab"><thead><tr><th></th><th>Período todo</th><th>Fora da amostra</th></tr></thead><tbody>' +
      rows.map(([rot, k]) => linha(rot, val(T, k), val(F, k))).join('') + '</tbody></table>' +
      (e.situacao.nivel !== 'ref' ? '<p class="lab-nota">' + esc(e.situacao.motivo) + '</p>' : '') + forwardLinha(e) +
      (e.bib ? '<button type="button" class="btn s lab-bt" data-eb-open="' + esc(e.bib) + '">Ver na biblioteca</button>' : '') +
      '</article>';
  }

  function htmlResultado(res) {
    if (!res) return '';
    if (res.erro) return '<p class="lab-erro" role="alert">' + esc(res.erro) + '</p>';
    const j = res.janela, custo = nf(res.custoIdaVolta * 100, 2);
    return '<p class="lab-resumo">' + esc(resumo(res)) + '</p>' +
      '<p class="lab-nota">' + esc(res.tk) + ' · de ' + data(j.de) + ' a ' + data(j.ate) + ' · fora da amostra desde ' + data(j.corte + DIA) + ' · ' + custo + '% de custo por operação (ida e volta), igual para todas.</p>' +
      (res.semVolume ? '<p class="lab-nota">A fonte não trouxe volume em ' + res.semVolume + ' pregões; nesses dias o OBV não confirma sinais.</p>' : '') +
      '<div class="lab-grid">' + res.estrategias.map((e) => cartao(e, res)).join('') + '</div>' +
      '<details class="lab-regras"><summary>Como o teste evita resultados enganosos</summary><ul>' +
      '<li>O sinal usa só o candle fechado e a ordem sai na abertura do pregão seguinte; candles depois da data do teste são recusados.</li>' +
      '<li>Mesmo custo para todas: ' + custo + '% por operação, estimado para o mercado do ativo. Impostos ficam fora até serem homologados.</li>' +
      '<li>Mesmo período e o mesmo corte: a metade final da janela é o teste fora da amostra, que as regras não usaram para nada.</li>' +
      '<li>Viés de sobrevivência: só dá para testar ativos negociados hoje; empresas que saíram da bolsa não entram, então o resultado vale para este ativo e não para a bolsa toda.</li>' +
      '<li>Preços do Yahoo sem ajuste corporativo certificado; dividendos e desdobramentos podem distorcer.</li>' +
      '<li>Não comprovado: menos de ' + MIN_OPS + ' operações ou menos de ' + MIN_FORA + ' fora da amostra. Exploratório: amostra suficiente, mas custos e ajuste ainda não homologados.</li></ul></details>' +
      '<p class="lab-fonte">Fonte: candles diários do Yahoo Finance pela Cloudflare · dados até ' + data(j.ate) + ' · confiabilidade: exploratória · cálculo no aparelho.</p>';
  }

  const CSS = '.lab-box{display:grid;gap:10px}.lab-form{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.lab-form input{min-height:40px;padding:0 12px;border-radius:10px;border:1px solid var(--ui-card-line,rgba(255,255,255,.14));background:var(--ui-sub,#181C28);color:inherit;font:inherit;text-transform:uppercase;width:150px}.lab-form .btn{min-height:40px}' +
    '.lab-box,#lab1445-in{min-width:0;max-width:100%}.lab-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr));gap:10px;min-width:0}.lab-card{padding:12px;border-radius:12px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.08);display:grid;grid-template-columns:minmax(0,1fr);gap:6px;align-content:start;min-width:0;overflow:hidden}' +
    '.lab-card header{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px 8px;min-width:0}.lab-card header b{min-width:0;overflow-wrap:anywhere}.lab-resumo,.lab-nota,.lab-desc{overflow-wrap:anywhere}.lab-desc,.lab-nota,.lab-fonte{font-size:12px;color:var(--mut,#94A3B8);margin:0}.lab-resumo{margin:0;font-size:14px;font-weight:600}' +
    '#lab1445 .lab-tab{width:100%;max-width:100%;table-layout:fixed;border-collapse:collapse;font-size:12.5px;font-variant-numeric:tabular-nums}#lab1445 .lab-tab th,#lab1445 .lab-tab td{padding:3px 4px;text-align:right;border-bottom:1px solid rgba(255,255,255,.05);white-space:normal;overflow-wrap:anywhere;letter-spacing:0;text-transform:none}#lab1445 .lab-tab th:first-child{width:44%}#lab1445 .lab-tab th[scope=row]{text-align:left;font-weight:400;color:var(--mut,#94A3B8)}#lab1445 .lab-tab thead th{font-size:11px;color:var(--mut,#94A3B8);font-weight:600}' +
    '.lab-pos{color:#34D399}.lab-neg{color:#F87171}.lab-pill{font-size:11px;padding:2px 8px;border-radius:999px;white-space:nowrap;border:1px solid}.lab-ref{color:#94A3B8;border-color:rgba(148,163,184,.4)}.lab-exp{color:#FDE68A;border-color:rgba(245,158,11,.5)}.lab-nao{color:#FCA5A5;border-color:rgba(248,113,113,.5)}' +
    '.lab-spark{width:100%;height:54px}.lab-spark .lab-oos{fill:#D4A017;fill-opacity:.08}.lab-linha{fill:none;stroke-width:1.6}.lab-linha.lab-pos{stroke:#34D399}.lab-linha.lab-neg{stroke:#F87171}.lab-bt{min-height:40px;justify-self:start}' +
    '.lab-regras summary{cursor:pointer;font-size:12.5px;min-height:40px;display:flex;align-items:center}.lab-regras ul{margin:0;padding-left:18px;font-size:12px;color:var(--mut,#94A3B8)}.lab-erro{color:#FCA5A5;margin:0}' +
    '@media (max-width:600px){.lab-grid{grid-template-columns:minmax(0,1fr)}.lab-form input{flex:1 1 120px;min-width:0}.lab-form .btn{flex:1 1 auto}}';

  /* Estado da tela. v1489: o resultado de cada ativo fica salvo neste aparelho (IndexedDB), sem servidor,
   * com os últimos testes de cada ativo, para reabrir sem refazer o cálculo e ver o que mudou. */
  const st = { tk: '', carregando: false, etapa: '', res: null, cache: new Map(), worker: null, pedido: 0, req: 0, salvoEm: 0 };

  const LDB = 'diario-laboratorio-v1489', LSTORE = 'testes', HIST_MAX = 8, TK_MAX = 40, FRESCO = 30 * 60e3;
  let dbP = null;
  function abrirDb() {
    if (dbP) return dbP;
    dbP = new Promise((resolve) => {
      try {
        const idb = w.indexedDB; if (!idb) return resolve(null);
        const r = idb.open(LDB, 1);
        r.onupgradeneeded = () => { try { r.result.createObjectStore(LSTORE); } catch {} };
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => resolve(null);
        r.onblocked = () => resolve(null);
      } catch { resolve(null); }
    });
    return dbP;
  }
  async function lerSalvo(tk) {
    const db = await abrirDb(); if (!db) return null;
    return new Promise((resolve) => {
      try { const q = db.transaction(LSTORE, 'readonly').objectStore(LSTORE).get(tk); q.onsuccess = () => resolve(q.result || null); q.onerror = () => resolve(null); }
      catch { resolve(null); }
    });
  }
  function resumoHist(res, em) {
    const out = { em, ate: res?.janela?.ate || null };
    try { out.resumo = resumo(res) || null; } catch {}
    return out;
  }
  async function gravarSalvo(tk, res, em) {
    const db = await abrirDb(); if (!db) return false;
    const antigo = await lerSalvo(tk);
    const hist = [resumoHist(res, em)].concat(antigo?.hist || []).slice(0, HIST_MAX);
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(LSTORE, 'readwrite'), os = tx.objectStore(LSTORE);
        os.put({ tk, em, res, hist }, tk);
        /* Limite de ativos guardados: apaga os mais antigos além de TK_MAX (só resultados deste laboratório). */
        const todos = os.getAll();
        todos.onsuccess = () => {
          const lista = (todos.result || []).sort((a, b) => b.em - a.em);
          for (const x of lista.slice(TK_MAX)) { try { os.delete(x.tk); } catch {} }
        };
        tx.oncomplete = () => resolve(true); tx.onerror = () => resolve(false);
      } catch { resolve(false); }
    });
  }
  async function historico(tk) { const x = await lerSalvo(String(tk || '').toUpperCase()); return x?.hist || []; }
  /* Ao abrir a tela: mostra o último teste salvo do ativo, com a data, sem buscar nada na rede. */
  let restaurando = '';
  async function restaurar(tk) {
    if (!tk || st.res || st.carregando || restaurando === tk) return;
    restaurando = tk;
    const x = await lerSalvo(tk).catch(() => null);
    if (x?.res && !st.res && !st.carregando && (st.tk || tk) === tk) { st.res = x.res; st.salvoEm = x.em; st.cache.set(tk, { em: x.em, res: x.res }); pinta(); }
  }

  function sugestoes() {
    const set = new Set();
    try { for (const p of w.DiarioRiscoCarteira?.posAtual?.() || []) if (p?.tk || p?.ticker || p?.a) set.add(String(p.tk || p.ticker || p.a).toUpperCase()); } catch {}
    try { for (const t of w.DiarioTeses?.ativas?.() || []) if (t?.tk) set.add(String(t.tk).toUpperCase()); } catch {}
    return [...set].slice(0, 30);
  }

  function inner() {
    const tk = st.tk || (() => { try { return w.localStorage?.getItem('lab1445:tk') || ''; } catch { return ''; } })() || sugestoes()[0] || 'BOVA11';
    const lista = sugestoes();
    return '<div class="lab-form"><input id="lab1445-tk" list="lab1445-dl" value="' + esc(tk) + '" aria-label="Ativo para comparar" autocomplete="off" spellcheck="false"/>' +
      '<datalist id="lab1445-dl">' + lista.map((t) => '<option value="' + esc(t) + '"></option>').join('') + '</datalist>' +
      '<button type="button" class="btn" data-lab-rodar="1"' + (st.carregando ? ' disabled' : '') + '>' + (st.carregando ? 'Calculando…' : 'Comparar estratégias') + '</button></div>' +
      (st.carregando ? '<p class="lab-nota" role="status">' + esc(st.etapa) + '</p>' : (st.res && st.salvoEm && Date.now() - st.salvoEm >= FRESCO ? '<p class="lab-nota">Último teste salvo neste aparelho em ' + esc(new Date(st.salvoEm).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })) + '. Toque em Comparar para refazer com os dados de hoje.</p>' : '') + htmlResultado(st.res)) +
      (!st.res && !st.carregando ? '<p class="lab-nota">Escolha um ativo da carteira ou digite outro. O app busca até 10 anos de candles diários e testa as 7 estratégias no mesmo período, com o mesmo custo.</p>' : '');
  }

  /* v1453: CSS uma vez no <head> (antes ia dentro da tela e era reprocessado a cada repintura). */
  function estilo() {
    const doc = w.document;
    if (!doc?.head || doc.getElementById('lab1445-css')) return;
    const s = doc.createElement('style'); s.id = 'lab1445-css'; s.textContent = CSS; doc.head.appendChild(s);
  }

  function assinatura(t) { let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36) + t.length.toString(36); }

  function html() {
    estilo();
    const corpo = inner();
    return '<section class="lab-box" id="lab1445" data-lab-sig="' + assinatura(corpo) + '">' +
      '<header><h3 style="margin:0">Laboratório de estratégias</h3><p class="lab-nota">Compara lado a lado as regras que o app já testa no Terminal, no Técnico e na Mesa, com a mesma régua.</p></header>' +
      '<div id="lab1445-in">' + corpo + '</div></section>';
  }

  /* Tela já pintada: quando o app reconstrói a página com o mesmo conteúdo, devolve o nó antigo
   * (gráfico, tabela e o que foi digitado continuam no lugar, sem repintar). */
  let noAnterior = null;
  function manterNo() {
    const doc = w.document, novo = doc?.getElementById('lab1445');
    if (!novo) { noAnterior = null; return; }
    if (noAnterior && noAnterior !== novo && !noAnterior.isConnected && noAnterior.dataset.labSig === novo.dataset.labSig) {
      try { novo.replaceWith(noAnterior); return; } catch {}
    }
    noAnterior = novo;
  }

  function pinta() {
    const el = w.document?.getElementById('lab1445-in');
    if (el) {
      const corpo = inner();
      el.innerHTML = corpo;
      const box = el.closest?.('#lab1445'); if (box) box.dataset.labSig = assinatura(corpo);
    }
    return !!el;
  }

  function paraWorker() { try { st.worker?.terminate(); } catch {} st.worker = null; }

  function walkForwardNoAparelho(L, market) {
    const candles = L.map((b) => ({ t: b[0] * 1000, o: b[1], h: b[2], l: b[3], c: b[4], v: b[5] }));
    const asOf = new Date().toISOString().slice(0, 10);
    const viaMain = () => {
      const G = w.DiarioBacktestGates, M = w.DiarioTecnicoEngine;
      if (!M?.walkForward) throw new Error('Motor técnico indisponível nesta tela.');
      const gate = G?.check?.(candles, { tf: '1d', market, asOf, contract: w.DiarioFeedContrato }) || null;
      if (gate && !gate.eligible) throw new Error(gate.reason || 'Histórico recusado pelo controle de qualidade.');
      return M.walkForward(candles, { tf: '1d', market, janela: JANELA, incluirTrades: true, adjustedVerified: false });
    };
    if (typeof w.Worker !== 'function') return Promise.resolve().then(viaMain);
    return new Promise((resolve, reject) => {
      paraWorker();
      const wk = new w.Worker('tecnico-worker.js?v=1445');
      st.worker = wk;
      const req = 'lab' + (++st.req);
      const fim = (fn, v) => { if (st.worker === wk) paraWorker(); fn(v); };
      wk.onmessage = (ev) => {
        if (ev.data?.reqId !== req) return;
        if (ev.data.action === 'BACKTEST_DONE') {
          const r = ev.data.result;
          if (r?.gate && r.gate.eligible === false) return fim(reject, new Error(r.gate.reason || 'Histórico recusado pelo controle de qualidade.'));
          if (!r?.trades) { try { return fim(resolve, viaMain()); } catch (e) { return fim(reject, e); } }
          fim(resolve, r);
        } else if (ev.data.action === 'ERROR') fim(reject, new Error(ev.data.error || 'Teste dos setups indisponível.'));
      };
      wk.onerror = () => { try { fim(resolve, viaMain()); } catch (e) { fim(reject, e); } };
      wk.postMessage({ action: 'BACKTEST', reqId: req, market, ticker: 'LAB', tf: '1d', candles, asOf, janela: JANELA, incluirTrades: true, adjustedVerified: false });
    });
  }

  async function rodar(tkBruto) {
    const tk = String(tkBruto || '').toUpperCase().trim().replace(/[^A-Z0-9.^=_-]/g, '').slice(0, 24);
    if (!tk) return;
    st.tk = tk;
    try { w.localStorage?.setItem('lab1445:tk', tk); } catch {}
    let hit = st.cache.get(tk);
    if (!hit) { const x = await lerSalvo(tk).catch(() => null); if (x?.res) { hit = { em: x.em, res: x.res }; st.cache.set(tk, hit); } }
    if (hit && Date.now() - hit.em < FRESCO) { st.res = hit.res; st.salvoEm = hit.em; pinta(); return; }
    const Bt = w.DiarioTerminalBloomberg, E = w.DiarioTecnicoEngine;
    if (!Bt?.historico || !Bt?.backtest) { st.res = { erro: 'O motor de backtest do Terminal não carregou. Recarregue o app.' }; pinta(); return; }
    st.carregando = true; st.etapa = 'Buscando até 10 anos de candles diários de ' + tk + '…'; st.res = null; pinta();
    const meu = ++st.pedido;
    try {
      const bruto = await Bt.historico(tk, 200);
      if (meu !== st.pedido) return;
      const { L, semVolume } = limpar(bruto);
      const market = mercadoDe(tk);
      const custo = E?.costScenario?.(market);
      if (!custo) throw new Error('Sem custo estimado para o mercado de ' + tk + '.');
      st.etapa = 'Testando os setups pregão a pregão (pode levar alguns segundos no celular)…'; pinta();
      const wf = await walkForwardNoAparelho(L, market);
      if (meu !== st.pedido || !w.document?.getElementById('lab1445-in')) return;
      const res = comparar({ L, wf, Bt, custoIdaVolta: custo.roundTripBps / 10000, tk, market, semVolume });
      st.res = res;
      if (!res.erro) { const em = Date.now(); st.cache.set(tk, { em, res }); st.salvoEm = em; gravarSalvo(tk, res, em).catch(() => {}); }
    } catch (e) {
      st.res = { erro: e?.name === 'AbortError' ? 'A busca do histórico demorou demais. Tente de novo.' : String(e?.message || e) };
    } finally {
      if (meu === st.pedido) { st.carregando = false; st.etapa = ''; }
      pinta();
    }
  }

  const d = w.document;
  if (d && d.addEventListener) {
    d.addEventListener('click', (e) => {
      const b = e.target?.closest?.('[data-lab-rodar]');
      if (!b) return;
      e.preventDefault();
      rodar(d.getElementById('lab1445-tk')?.value);
    });
    d.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target?.id === 'lab1445-tk') { e.preventDefault(); rodar(e.target.value); }
    });
    /* v1453: o app avisa 'diario:render' na window (antes ouvia no document e nunca recebia).
     * Logo após a repintura: mantém o nó já pintado e, se saiu da tela, encerra o worker. */
    w.addEventListener?.('diario:render', () => {
      manterNo();
      if (d.getElementById('lab1445-in') && !st.res && !st.carregando) restaurar(st.tk || d.getElementById('lab1445-tk')?.value || '');
      if (st.carregando && !d.getElementById('lab1445-in')) { paraWorker(); st.carregando = false; st.pedido++; }
    });
  }

  function catalogoManualV16() {
    let mod = w.DiarioEstrategiasCanonicas || null;
    if (!mod && typeof require === 'function') { try { mod = require('./estrategias-canonicas-v1585.js'); } catch (_) {} }
    return mod ? { versaoManual: mod.VERSAO_MANUAL, versaoMotor: mod.VERSAO_MOTOR, metodologias: mod.listarMetodologias(), estruturasOpcoes: Object.keys(mod.ESTRUTURAS_OPCOES_MANUAL || {}) } : null;
  }
  return Object.freeze({ VERSAO, JANELA, ESTRATEGIAS, mercadoDe, limpar, serieSetup, serieTerminal, metricas, situacao, comparar, resumo, htmlResultado, html, rodar, historico, catalogoManualV16, _gravarSalvo: gravarSalvo, _lerSalvo: lerSalvo });
});
