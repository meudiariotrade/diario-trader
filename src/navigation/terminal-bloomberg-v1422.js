/* v1422 — Terminal no estilo Bloomberg, com o que o app já tem.
 * - MUNDO: índices, futuros, moedas, juros de 10 anos, Bitcoin e Ethereum numa tela só, atualizada a cada 60 s
 *   enquanto o painel está aberto e visível (uma consulta pública na Cloudflare; nada no Supabase).
 * - BT: backtest de cruzamento de médias contra comprar e segurar, com 10 anos de candles diários gratuitos,
 *   0,1% de custo em cada entrada e em cada saída, execução na abertura do pregão seguinte e os últimos 30%
 *   do período separados como teste fora da amostra. Todo o cálculo roda no aparelho.
 * - "NVDA CN" passa a abrir as notícias do ativo (antes caía na cotação).
 */
(function (root, doc) {
  'use strict';
  if (root.DiarioTerminalBloomberg) return;
  const g = (fn, fb) => { try { const v = fn(); return v === undefined ? fb : v; } catch { return fb; } };
  const CF = 'https://diario-trader.lucianosilva43567.workers.dev/v1/candles';
  const DIA = 86400;
  const CUSTO = 0.001;
  const FORA = 0.3;
  const ANOS = 10;

  /* ---------- motor do backtest (funções puras, testadas em tests/v1422-terminal-bloomberg.test.cjs) ---------- */
  function media(vals, n, tipo) {
    const out = new Array(vals.length).fill(null);
    if (!(n >= 1) || vals.length < n) return out;
    if (tipo === 'EMA') {
      const k = 2 / (n + 1); let m = 0;
      for (let i = 0; i < n; i++) m += vals[i];
      m /= n; out[n - 1] = m;
      for (let i = n; i < vals.length; i++) { m = vals[i] * k + m * (1 - k); out[i] = m; }
      return out;
    }
    let s = 0;
    for (let i = 0; i < vals.length; i++) {
      s += vals[i]; if (i >= n) s -= vals[i - n];
      if (i >= n - 1) out[i] = s / n;
    }
    return out;
  }

  function leRegra(arg, tkPadrao) {
    const w = String(arg || '').trim().toUpperCase().split(/\s+/).filter(Boolean);
    let tk = '', tipo = 'SMA';
    const nums = [];
    for (const x of w) {
      if (x === 'SMA' || x === 'MMS' || x === 'MM') tipo = 'SMA';
      else if (x === 'EMA' || x === 'MME') tipo = 'EMA';
      else if (/^\d{1,3}$/.test(x)) nums.push(Number(x));
      else if (!tk && /^[A-Z0-9.^=_-]{1,24}$/.test(x)) tk = x;
    }
    tk = tk || String(tkPadrao || '').toUpperCase();
    let curta = nums[0] || 50, longa = nums[1] || 200;
    if (curta > longa) [curta, longa] = [longa, curta];
    if (curta < 2 || longa > 400 || curta === longa) return { tk, tipo, curta, longa, erro: 'Use duas médias diferentes entre 2 e 400 dias, como BT NVDA SMA 50 200.' };
    return { tk, tipo, curta, longa, erro: tk ? '' : 'Diga o ativo, como BT NVDA SMA 50 200.' };
  }

  function metricas(rets, ts) {
    const n = rets.length;
    if (!n) return null;
    let eq = 1, pico = 1, dd = 0, soma = 0;
    for (const r of rets) { eq *= 1 + r; pico = Math.max(pico, eq); dd = Math.min(dd, eq / pico - 1); soma += r; }
    const anos = Math.max((ts[n - 1] - ts[0]) / (365.25 * DIA), 1 / 365.25);
    const med = soma / n;
    let v = 0; for (const r of rets) v += (r - med) ** 2;
    const dp = n > 1 ? Math.sqrt(v / (n - 1)) : 0;
    const porAno = n / anos;
    return {
      total: eq - 1,
      cagr: eq > 0 ? Math.pow(eq, 1 / anos) - 1 : -1,
      queda: dd,
      sharpe: dp > 0 ? (med / dp) * Math.sqrt(porAno) : null,
      anos,
      inicio: ts[0],
      fim: ts[n - 1],
    };
  }

  /* bars: [[t, abertura, máxima, mínima, fechamento, volume], ...] em ordem de data. */
  function backtest(bars, regra, opcoes = {}) {
    const custo = opcoes.custo ?? CUSTO, fora = opcoes.fora ?? FORA, desde = opcoes.desde ?? 0;
    const L = (bars || []).filter(b => Array.isArray(b) && b[1] > 0 && b[4] > 0);
    const c = L.map(b => b[4]);
    const mc = media(c, regra.curta, regra.tipo), ml = media(c, regra.longa, regra.tipo);
    let s = regra.longa;
    while (s < L.length && L[s][0] < desde) s++;
    if (L.length - s < 60) return { erro: 'Histórico curto demais para esse teste: são precisos pelo menos ' + (regra.longa + 60) + ' pregões.' };
    const sinal = i => (mc[i] != null && ml[i] != null && mc[i] > ml[i]) ? 1 : 0;
    const ts = [], est = [], bh = [], pos = [];
    const negocios = [];
    let ant = 0, aberto = null;
    for (let i = s; i < L.length; i++) {
      const [t, o, , , fe] = L[i], fa = L[i - 1][4];
      const p = sinal(i - 1);
      let r = 0;
      if (p && ant) r = fe / fa - 1;
      else if (p && !ant) { r = (fe / o) * (1 - custo) - 1; aberto = { t, eq: 1 + r }; }
      else if (!p && ant) { r = (o / fa) * (1 - custo) - 1; if (aberto) { aberto.eq *= 1 + r; negocios.push({ de: aberto.t, ate: t, ret: aberto.eq - 1 }); aberto = null; } }
      if (p && ant && aberto) aberto.eq *= 1 + r;
      ts.push(t); est.push(r); pos.push(p);
      bh.push(i === s ? (fe / o) * (1 - custo) - 1 : fe / fa - 1);
      ant = p;
    }
    if (aberto) negocios.push({ de: aberto.t, ate: null, ret: aberto.eq - 1 });
    const n = ts.length, corte = Math.floor(n * (1 - fora));
    const parte = (a, b) => ({
      est: metricas(est.slice(a, b), ts.slice(a, b)),
      bh: metricas(bh.slice(a, b), ts.slice(a, b)),
      exposicao: pos.slice(a, b).reduce((x, y) => x + y, 0) / Math.max(1, b - a),
      operacoes: negocios.filter(x => x.de >= ts[a] && x.de <= ts[b - 1]).length,
    });
    const curva = (rets) => { let e = 1; return rets.map(r => (e *= 1 + r)); };
    const ganhos = negocios.filter(x => x.ret > 0).length;
    return {
      regra, custo, fora,
      ts, curvaEst: curva(est), curvaBh: curva(bh), corte,
      todo: parte(0, n), dentro: parte(0, corte), foraAmostra: parte(corte, n),
      negocios: negocios.length, acerto: negocios.length ? ganhos / negocios.length : null,
      posicionadoAgora: pos[n - 1] === 1,
      lista: negocios,
    };
  }

  /* Junta janelas de candles diários, sem repetir o mesmo dia. */
  function junta(listas) {
    const porDia = new Map();
    for (const L of listas) for (const b of L || []) {
      if (!Array.isArray(b) || !(b[4] > 0)) continue;
      porDia.set(Math.floor((b[0] - 3 * 3600) / DIA), b);
    }
    return [...porDia.values()].sort((a, b) => a[0] - b[0]);
  }

  /* ---------- dados: 10 anos de candles diários, em janelas que a Cloudflare aceita ---------- */
  const cacheHist = new Map();
  const iso = ms => new Date(ms - 3 * 3600e3).toISOString().slice(0, 10);
  async function janela(tk, de, ate, sinal) {
    const url = CF + '?ativo=' + encodeURIComponent(tk) + '&de=' + de + '&ate=' + ate;
    const r = await fetch(url, { credentials: 'omit', mode: 'cors', signal: sinal, headers: { Accept: 'application/json' } });
    if (!r.ok) { if (r.status === 400) throw new Error('Não achei histórico para ' + tk + '.'); throw new Error('A fonte de candles não respondeu agora.'); }
    const d = await r.json();
    if (d?.error || d?.erro) throw new Error(String(d.error || d.erro));
    return Array.isArray(d?.candles) ? d.candles : [];
  }
  async function historico(tk, longa) {
    const chave = tk + '|' + longa, c = cacheHist.get(chave);
    if (c && Date.now() - c.em < 30 * 60e3) return c.L;
    const agora = Date.now(), passo = 330, total = ANOS * 366 + Math.ceil(longa * 1.5) + 15;
    const janelas = [];
    for (let k = 0; k * passo < total; k++) {
      const fim = agora - k * passo * DIA * 1000, ini = fim - (passo - 1) * DIA * 1000;
      janelas.push([iso(ini), iso(fim)]);
    }
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const tempo = setTimeout(() => ctl?.abort(), 45e3);
    const partes = [];
    try {
      for (let i = 0; i < janelas.length; i += 3) {
        const lote = await Promise.all(janelas.slice(i, i + 3).map(([de, ate]) => janela(tk, de, ate, ctl?.signal).catch(e => (i === 0 ? Promise.reject(e) : []))));
        partes.push(...lote);
        if (i > 0 && lote.every(x => !x.length)) break; // antes da listagem do ativo
      }
    } finally { clearTimeout(tempo); }
    const L = junta(partes);
    if (!L.length) throw new Error('Sem candles diários de ' + tk + ' na fonte gratuita.');
    cacheHist.set(chave, { em: Date.now(), L });
    return L;
  }

  /* ---------- formatação ---------- */
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fin = v => typeof v === 'number' && Number.isFinite(v);
  const nf = (v, d = 2) => fin(v) ? v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—';
  const pc = (v, d = 1) => fin(v) ? (v > 0 ? '+' : '') + nf(v * 100, d) + '%' : '—';
  const cor = v => !fin(v) || v === 0 ? '' : v > 0 ? 'tg' : 'tr';
  const data = t => new Date(t * 1000).toLocaleDateString('pt-BR', { timeZone: 'UTC', month: 'short', year: 'numeric' });
  const T = () => root.TRM;

  function grafico(R) {
    const W = 640, H = 210, M = { l: 52, r: 10, t: 12, b: 24 };
    const n = R.ts.length, passo = Math.max(1, Math.ceil(n / 600));
    const idx = []; for (let i = 0; i < n; i += passo) idx.push(i); if (idx[idx.length - 1] !== n - 1) idx.push(n - 1);
    const vals = idx.flatMap(i => [R.curvaEst[i], R.curvaBh[i]]).filter(v => v > 0);
    const lo = Math.log(Math.min(...vals, 1)), hi = Math.log(Math.max(...vals, 1)), sp = hi - lo || 1;
    const x = i => M.l + (i / (n - 1)) * (W - M.l - M.r);
    const y = v => M.t + (1 - (Math.log(Math.max(v, 1e-9)) - lo) / sp) * (H - M.t - M.b);
    const linha = arr => idx.map((i, k) => (k ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(arr[i]).toFixed(1)).join('');
    const xc = x(R.corte);
    const marcas = [];
    let anoAnt = '';
    for (const i of idx) { const a = new Date(R.ts[i] * 1000).getUTCFullYear(); if (a % 2 === 0 && String(a) !== anoAnt) { anoAnt = String(a); marcas.push('<text class="bt-ax" x="' + x(i).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle">' + a + '</text>'); } }
    const niveis = [];
    for (const v of [Math.exp(lo), 1, Math.exp(hi)]) { const yy = y(v); if (!niveis.some(z => Math.abs(z[0] - yy) < 14)) niveis.push([yy, v]); }
    const eixoY = niveis.map(([yy, v]) => '<line class="bt-grid" x1="' + M.l + '" x2="' + (W - M.r) + '" y1="' + yy.toFixed(1) + '" y2="' + yy.toFixed(1) + '"/><text class="bt-ax" x="' + (M.l - 6) + '" y="' + (yy + 4).toFixed(1) + '" text-anchor="end">' + nf(v * 10000, 0) + '</text>').join('');
    const fim = R.todo;
    const rotulo = 'Curva de capital, escala logarítmica. Regra termina em ' + pc(fim.est.total) + ' e comprar e segurar em ' + pc(fim.bh.total) + '.';
    return '<figure class="bt-fig"><svg class="bt-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(rotulo) + '">' +
      '<rect class="bt-oos" x="' + xc.toFixed(1) + '" y="' + M.t + '" width="' + (W - M.r - xc).toFixed(1) + '" height="' + (H - M.t - M.b) + '"/>' +
      '<text class="bt-ax bt-oos-t" x="' + (xc + 4).toFixed(1) + '" y="' + (M.t + 11) + '">fora da amostra</text>' +
      eixoY + marcas.join('') +
      '<path class="bt-bh" d="' + linha(R.curvaBh) + '"/><path class="bt-est" d="' + linha(R.curvaEst) + '"/></svg>' +
      '<figcaption class="bt-leg"><span class="bt-k est"></span>Regra <span class="bt-k bh"></span>Comprar e segurar · 10.000 aplicados no início, escala logarítmica</figcaption></figure>';
  }

  function corpoBT(q) {
    const regra = leRegra(q.arg, q.tk || g(() => root.DIARIO_GP421.state().a, ''));
    if (regra.erro) return '<div class="trerr">' + esc(regra.erro) + '</div>';
    const chave = regra.tk + '|' + regra.longa, e = estadoBT.get(chave);
    if (!e || e.carregando) return '<div class="trload">Buscando 10 anos de candles diários de ' + esc(regra.tk) + '…</div>';
    if (e.erro) return '<div class="trerr">' + esc(e.erro) + '</div>';
    const desde = Date.now() / 1000 - ANOS * 365.25 * DIA;
    const R = backtest(e.L, regra, { desde });
    if (R.erro) return '<div class="trerr">' + esc(R.erro) + '</div>';
    const nome = (regra.tipo === 'EMA' ? 'MME' : 'MMS') + ' ' + regra.curta + ' × ' + regra.longa;
    const linhas = [['Período todo', R.todo], ['Dentro da amostra (70%)', R.dentro], ['Fora da amostra (30%)', R.foraAmostra]];
    const tr = (rot, P, k) => {
      const m = P[k];
      return '<tr><td class="tk">' + esc(rot) + '</td><td class="num ' + cor(m?.total) + '">' + pc(m?.total) + '</td><td class="num ' + cor(m?.cagr) + '">' + pc(m?.cagr) + '</td><td class="num tr">' + pc(m?.queda) + '</td><td class="num">' + nf(m?.sharpe, 2) + '</td></tr>';
    };
    const tabela = (rot, k) => '<div class="trsec">' + esc(rot) + '</div>' +
      g(() => T().tabela(['Trecho', 'Retorno', 'CAGR', 'Queda máx.', 'Sharpe'], linhas.map(([r, P]) => tr(r, P, k)), 'bt' + k), '');
    const f = R.todo, ganhoEst = 10000 * (1 + f.est.total), ganhoBh = 10000 * (1 + f.bh.total);
    const melhorFora = fin(R.foraAmostra.est.sharpe) && fin(R.foraAmostra.bh.sharpe)
      ? (R.foraAmostra.est.sharpe > R.foraAmostra.bh.sharpe ? 'No trecho fora da amostra a regra teve retorno por risco melhor que comprar e segurar.' : 'No trecho fora da amostra comprar e segurar teve retorno por risco melhor que a regra.')
      : '';
    return '<div class="trsec">Backtest · ' + esc(regra.tk) + ' · ' + esc(nome) + '</div>' +
      '<p class="trnote">Comprado quando a média de ' + regra.curta + ' dias está acima da de ' + regra.longa + ', fora quando está abaixo. O sinal sai no fechamento e a ordem é executada na abertura do pregão seguinte, com 0,1% de custo e derrapagem em cada entrada e em cada saída.</p>' +
      '<p class="trnote">De ' + esc(data(f.est.inicio)) + ' a ' + esc(data(f.est.fim)) + ': 10.000 viraram <b class="' + cor(f.est.total) + '">' + nf(ganhoEst, 0) + '</b> com a regra e <b class="' + cor(f.bh.total) + '">' + nf(ganhoBh, 0) + '</b> comprando e segurando (na moeda do ativo). ' + esc(melhorFora) + '</p>' +
      grafico(R) +
      tabela('Regra ' + nome, 'est') + tabela('Comprar e segurar', 'bh') +
      '<p class="trnote">' + R.negocios + ' operações, ' + (fin(R.acerto) ? nf(R.acerto * 100, 0) + '% com ganho' : 'sem operações fechadas') + ', comprado em ' + nf(R.todo.exposicao * 100, 0) + '% do tempo. Hoje a regra está ' + (R.posicionadoAgora ? 'comprada' : 'fora') + '.</p>' +
      '<p class="trfont">Candles diários gratuitos (Yahoo Finance pela Cloudflare) · cálculo no aparelho · Sharpe sem taxa livre de risco · as médias não foram ajustadas aos dados, e os últimos 30% servem de conferência.</p>';
  }
  const estadoBT = new Map();
  async function carregaBT(q) {
    const regra = leRegra(q.arg, q.tk || g(() => root.DIARIO_GP421.state().a, ''));
    if (regra.erro) return;
    const chave = regra.tk + '|' + regra.longa, e = estadoBT.get(chave);
    if (e && (e.carregando || (e.L && Date.now() - e.em < 30 * 60e3))) return;
    estadoBT.set(chave, { carregando: true });
    try { estadoBT.set(chave, { L: await historico(regra.tk, regra.longa), em: Date.now() }); }
    catch (err) { estadoBT.set(chave, { erro: err?.name === 'AbortError' ? 'A busca do histórico demorou demais. Toque em Atualizar.' : String(err?.message || err), em: Date.now() }); }
  }

  /* ---------- MUNDO ---------- */
  const MUNDO = [
    ['Índices', [['SP:SPX', 'S&P 500'], ['NASDAQ:NDX', 'Nasdaq 100'], ['DJ:DJI', 'Dow Jones', 0], ['BMFBOVESPA:IBOV', 'Ibovespa', 0], ['XETR:DAX', 'Alemanha (DAX)', 0], ['TVC:UKX', 'Londres (FTSE 100)', 0], ['TVC:NI225', 'Japão (Nikkei)', 0], ['TVC:HSI', 'Hong Kong', 0], ['TVC:VIX', 'VIX']]],
    ['Futuros', [['CME_MINI:ES1!', 'S&P 500 futuro'], ['CME_MINI:NQ1!', 'Nasdaq futuro'], ['CBOT_MINI:YM1!', 'Dow futuro', 0], ['BMFBOVESPA:WIN1!', 'Mini índice (WIN)', 0], ['NYMEX:CL1!', 'Petróleo WTI'], ['TVC:GOLD', 'Ouro']]],
    ['Moedas', [['TVC:DXY', 'Índice do dólar (DXY)'], ['FX_IDC:USDBRL', 'Dólar / Real', 4], ['FX:EURUSD', 'Euro / Dólar', 4], ['FX:USDJPY', 'Dólar / Iene'], ['FX:GBPUSD', 'Libra / Dólar', 4]]],
    ['Juros de 10 anos', [['TVC:US10Y', 'EUA', 3, 1], ['TVC:BR10Y', 'Brasil', 3, 1], ['TVC:DE10Y', 'Alemanha', 3, 1], ['TVC:JP10Y', 'Japão', 3, 1], ['TVC:GB10Y', 'Reino Unido', 3, 1]]],
    ['Cripto', [['BINANCE:BTCUSDT', 'Bitcoin', 0], ['BINANCE:ETHUSDT', 'Ethereum']]],
  ];
  const MUNDO_Q = { s: MUNDO.flatMap(([, it]) => it.map(x => x[0])) };
  function corpoMundo() {
    const api = T(), r = g(() => api.trGet('cot', MUNDO_Q), {});
    const it = r?.v?.itens;
    if (!it) return r?.err ? '<div class="trerr">' + esc(r.err) + '</div>' : '<div class="trload">Consultando mercados do mundo…</div>';
    const por = new Map(it.map(x => [x.pedido || x.s, x]));
    const secoes = MUNDO.map(([nome, lista]) => {
      const juros = lista[0]?.[3] === 1;
      const linhas = lista.map(([s, n, dp, j]) => {
        const x = por.get(s) || {}, px = Number(x.px);
        const var1 = j ? (fin(x.dabs) ? (x.dabs > 0 ? '+' : '') + nf(x.dabs * 100, 0) + ' pb' : '—') : (fin(x.d1) ? (x.d1 > 0 ? '+' : '') + nf(x.d1, 2) + '%' : '—');
        const sentido = j ? x.dabs : x.d1;
        return '<tr><td class="tk">' + esc(n) + '</td><td class="num">' + (px > 0 ? nf(px, dp ?? 2) + (j ? '%' : '') : '—') + '</td><td class="num ' + cor(sentido) + '">' + var1 + '</td></tr>';
      });
      return '<div class="trsec">' + esc(nome) + '</div>' + g(() => api.tabela(['Ativo', 'Último', juros ? 'Var. (pontos-base)' : 'Var. no dia'], linhas, 'mundo'), '');
    }).join('');
    const em = Date.parse(r.v.em);
    return secoes + '<p class="trfont">TradingView pela Cloudflare · ' + (Number.isFinite(em) ? new Date(em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'America/Sao_Paulo' }) : '') + ' · atualiza a cada 60 s enquanto o painel está aberto</p>';
  }

  /* Atualização de 60 s só enquanto MUNDO está na tela; para ao sair do Terminal ou esconder o app. */
  let relogio = null;
  const visiveis = () => {
    const api = T(); if (!api || doc.hidden || g(() => tab, '') !== 'term') return [];
    const out = [];
    if (g(() => String(api.proPanelCommand()).trim().toUpperCase().split(/\s+/)[0], '') === 'MUNDO' && doc.getElementById('trb-1')) out.push(-1);
    g(() => api.layAtual().p.forEach((c, i) => { if (String(c).trim().toUpperCase() === 'MUNDO' && doc.getElementById('trb' + i)) out.push(i); }));
    return out;
  };
  function paraRelogio() { if (relogio) { clearInterval(relogio); relogio = null; } }
  function ligaRelogio() {
    if (relogio) return;
    relogio = setInterval(() => {
      const v = visiveis(); if (!v.length) { paraRelogio(); return; }
      for (const i of v) g(() => T().carrega(i));
    }, 60e3);
  }
  doc.addEventListener('visibilitychange', () => { if (doc.hidden) paraRelogio(); else if (visiveis().length) ligaRelogio(); });

  /* Paleta do Terminal (CLAUDE.md): #0A0C10, #11141B, #1E232E e âmbar #D4A017; números tabulares. */
  if (doc.head && !doc.getElementById('terminal-bloomberg-v1422')) {
    const st = doc.createElement('style'); st.id = 'terminal-bloomberg-v1422';
    st.textContent = '.bt-fig{margin:8px 0 10px}.bt-svg{display:block;width:100%;height:auto;max-height:260px;background:#0A0C10;border:1px solid #1E232E;border-radius:4px}' +
      '.bt-est{fill:none;stroke:#D4A017;stroke-width:1.8}.bt-bh{fill:none;stroke:#94A3B8;stroke-width:1.4}.bt-grid{stroke:#1E232E;stroke-width:1}' +
      '.bt-oos{fill:#D4A017;fill-opacity:.07}.bt-ax{fill:#94A3B8;font:500 10px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-variant-numeric:tabular-nums}.bt-oos-t{fill:#D4A017}' +
      '.bt-leg{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;margin-top:6px;color:#94A3B8;font-size:12px}.bt-k{display:inline-block;width:14px;height:2px;vertical-align:middle}.bt-k.est{background:#D4A017}.bt-k.bh{background:#94A3B8}' +
      'table[data-csv^="bt"] td,table[data-csv="mundo"] td{font-variant-numeric:tabular-nums}';
    doc.head.append(st);
  }

  /* ---------- registro ---------- */
  function registra() {
    const api = T();
    if (!api || !api.FN || !api.EXT || !api.FN_TK) return false;
    if (api.EXT.BT?.v1422 && api.EXT.MUNDO?.v1422) return true;
    const fn = (k, v) => Object.defineProperty(api.FN, k, { value: v, enumerable: true, writable: true, configurable: true });
    fn('MUNDO', 'Mundo: índices, futuros, moedas, juros de 10 anos e cripto (60 s)');
    api.EXT.MUNDO = { v1422: true, vivo: true, load: async () => { if (doc.hidden) return; await api.trFn('cot', MUNDO_Q, 55e3); ligaRelogio(); }, body: () => corpoMundo() };
    fn('BT', 'Backtest de médias contra comprar e segurar (ex.: BT NVDA SMA 50 200)');
    api.FN_TK.BT = 'Backtest de médias 50 × 200 contra comprar e segurar';
    api.EXT.BT = { v1422: true, livre: false, load: async q => { await carregaBT(q); }, body: q => corpoBT(q) };
    if (api.ALIAS) { api.ALIAS.BACKTEST = api.ALIAS.BACKTEST || 'BT'; api.ALIAS.WORLD = api.ALIAS.WORLD || 'MUNDO'; }
    return true;
  }
  g(() => root.TraderUI.onRender('terminal-bloomberg-v1422', registra));
  let tentativas = 0;
  (function espera() { if (registra() || ++tentativas > 120) return; setTimeout(espera, 250); })();

  root.DiarioTerminalBloomberg = Object.freeze({ VERSION: 'v1422', media, leRegra, metricas, backtest, junta, historico, registra, MUNDO: MUNDO_Q, para: paraRelogio });
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
