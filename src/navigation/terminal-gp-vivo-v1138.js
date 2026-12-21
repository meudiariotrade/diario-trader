/* v1138 — Gráfico Pro ao vivo: o último candle acompanha os negócios recebidos pelas conexões que o app já tem.
 * - Cripto: WebSocket da Binance (TRM.trBinance) · EUA: WebSocket da Finnhub (TRM.trFinnhub) · B3: ponte do Profit.
 * - Lê só o cache local (memória) uma vez por segundo enquanto a aba Terminal está aberta e visível; nenhuma
 *   consulta de rede extra, nada no Supabase. Ao sair da aba, encerra as assinaturas deste módulo.
 * - Sem fonte ao vivo, o gráfico segue com a atualização de 1 min e mostra "ATRASADO".
 * Só atualiza máxima, mínima e fechamento do candle corrente (ou abre o próximo quando o intervalo vira);
 * o volume continua o da fonte histórica, sem estimativa inventada.
 */
(function (root, doc) {
  'use strict';
  if (!doc || root.DiarioGraficoVivo) return;
  const g = (fn, fb) => { try { const v = fn(); return v === undefined ? fb : v; } catch { return fb; } };
  const IV_S = { '1m': 60, '5m': 300, '15m': 900, '30m': 1800, '60m': 3600, '1h': 3600, '1d': 86400 };
  const B3 = /^[A-Z][A-Z0-9]{2}[A-Z]\d{1,2}F?$/;
  const PROFIT_IDX = new Set(['IBOV', 'USDBRL', 'DXY', 'SPX', 'NDX', 'DJI', 'WTI', 'OURO', 'EWZ', 'WIN', 'WDO']);
  let timer = null, ultimoPx = null, ultimoTs = 0, fonteAtual = '', subsBin = '', subsFh = '';

  const tr = () => root.TRM?.TR || root.TR || null;
  const num = x => (x == null || x === '' || !Number.isFinite(Number(x)) ? null : Number(x));
  const ms = x => { if (typeof x === 'number' && Number.isFinite(x)) return x > 1e12 ? x : x > 1e9 ? x * 1000 : x; const d = Date.parse(x || ''); return Number.isFinite(d) ? d : 0; };
  const FX_RE = /^(OANDA:)?[A-Z]{3}[\/_]?[A-Z]{3}$/;
  const B3_IDX_ALIAS = { IBOV: ['IBOV', '^BVSP', 'BVSP', 'IBOVESPA', 'IBOV.SA'], IBXX: ['IBXX', 'IBRX100', 'IBRX', 'IBX100', 'IBXX.SA'] };
  function par(sym) { const m = /^(BTC|ETH|SOL|XRP|BNB|ADA|DOGE|LTC|LINK|AVAX)(USD|USDT)$/.exec(sym); return m ? (m[1] + 'USDT').toLowerCase() : null; }
  function ehFx(sym) { return sym !== 'IBOV' && sym !== 'IBXX' && sym !== 'USDBRL' && FX_RE.test(String(sym || '').toUpperCase()); }
  function fonte(sym) {
    if (par(sym)) return 'binance';
    if (B3.test(sym) || PROFIT_IDX.has(sym) || /^(WIN|WDO|IND|DOL)/.test(sym)) return 'profit';
    if (ehFx(sym) || /^[A-Z]{1,5}(\.[A-Z])?$/.test(sym)) return 'finnhub';
    return '';
  }
  function cotacao(sym, agora) {
    const T = tr(), f = fonte(sym);
    let d = null, nome = '';
    if (f === 'binance') { d = T?.px?.['BIN:' + par(sym)]; nome = 'Binance'; }
    else if (f === 'finnhub') {
      d = T?.px?.['FH:' + sym] || g(() => root.useFinnhubTicker.get(sym), null);
      nome = 'Finnhub';
    }
    else if (f === 'profit') {
      const chaves = B3_IDX_ALIAS[sym] || [sym];
      for (const k of chaves) { d = g(() => root.TRM.profitDe(k), null) || T?.profit?.[k]; if (d) break; }
      nome = 'Profit';
      if (!d && (sym === 'USDBRL' || sym === 'EWZ' || sym === 'SPX' || sym === 'NDX' || sym === 'DJI')) {
        const fh = g(() => root.useFinnhubTicker.get(sym === 'USDBRL' ? 'USD/BRL' : sym), null);
        if (fh) { d = fh; nome = 'Finnhub'; }
      }
      if (!d && (sym === 'SPX' || sym === 'NDX' || sym === 'DJI' || sym === 'WTI' || sym === 'OURO')) {
        const itk = g(() => root.DiarioItickVivo.get(sym), null);
        if (itk && itk.live && Number(itk.px) > 0) { d = itk; nome = itk.fonte || 'iTick'; }
      }
    }
    if (!d) return null;
    const px = num(d.px ?? d.ult ?? d.p), ts = ms(d.horarioPreco || d.ts || d.up || d.em || d.t);
    if (!(px > 0) || !ts || ts > agora + 60000 || agora - ts > 90000) return null;
    return { px, ts, nome };
  }
  /* v1486: negócio fora do pregão regular (pré, pós, overnight, leilão de fechamento já encerrado) não mexe no
   * candle do pregão: antes o pós-mercado da Finnhub virava fechamento do dia e o overnight abria o candle de amanhã.
   * Sem calendário (ou fora da cobertura) segue aplicando, como antes. */
  function noPregao(sym, ts) {
    const f = fonte(sym); if (f === 'binance') return true;
    const S = root.DiarioSessoes; if (!S?.session) return true;
    if (/^(WTI|OURO|DXY|USDBRL)$/.test(sym)) return true; // sem grade única de sessão
    const id = /^(WIN|IND)/.test(sym) ? 'WIN' : /^(WDO|DOL)/.test(sym) ? 'WDO' : /^(SPX|NDX|DJI|EWZ)$/.test(sym) || f === 'finnhub' ? 'NYSE' : 'B3';
    const s = g(() => S.session(id, ts), null);
    if (!s || s.state === 'desconhecido') return true;
    return s.state === 'regular' || s.state === 'leilao';
  }
  function assina(sym) {
    const f = fonte(sym);
    const p = f === 'binance' ? par(sym) : '';
    if (p !== subsBin) { subsBin = p; g(() => root.TRM.trBinance(p ? [p] : [], 'gp')); }
    const fh = f === 'finnhub' ? sym : '';
    if (fh !== subsFh) {
      const T = tr(), atuais = (T?.fhWanted || []).filter(s => s !== subsFh);
      subsFh = fh; g(() => root.TRM.trFinnhub(fh ? [...new Set([...atuais, fh])] : atuais));
    }
  }
  /* v1422: junta candles diários repetidos no fim do vetor (mesmo dia ou horário fora de ordem), que a versão
   * anterior deixava no cache. O candle mais antigo do dia fica com a abertura e o volume; os de cima só levam
   * máxima, mínima e fechamento. */
  function limpaDiario(L, dia) {
    while (L.length > 1) {
      const a = L[L.length - 2], b = L[L.length - 1];
      if (!Array.isArray(a) || !Array.isArray(b) || (b[0] > a[0] && dia(b[0]) !== dia(a[0]))) break;
      if (b[2] > 0) a[2] = Math.max(a[2], b[2]);
      if (b[3] > 0) a[3] = Math.min(a[3], b[3]);
      if (b[4] > 0) a[4] = b[4];
      L.pop();
    }
  }
  /* Aplica o preço ao vetor de candles em cache (mesma referência que o gráfico lê). */
  function aplica(L, iv, px, tsMs) {
    const passo = IV_S[iv]; if (!passo || !Array.isArray(L) || !L.length) return false;
    const ult = L[L.length - 1], t = Math.floor(tsMs / 1000);
    if (!Array.isArray(ult) || !(ult[4] > 0)) return false;
    if (iv === '1d') {
      /* v1422: o dia do candle segue a fonte. Candle que começa à meia-noite UTC (cripto) conta o dia em UTC;
       * os demais contam em horário de Brasília. Antes o dia era sempre o de Brasília e o candle novo nascia à
       * meia-noite UTC, que em Brasília ainda é o dia anterior: a cada segundo entrava mais um candle reto sem
       * volume e o gráfico corria para o lado. */
      const utc = ult[0] % 86400 === 0, fuso = utc ? 0 : -3 * 3600;
      const dia = s => Math.floor((s + fuso) / 86400);
      limpaDiario(L, dia);
      const ul = L[L.length - 1];
      if (dia(t) === dia(ul[0])) { ul[2] = Math.max(ul[2], px); ul[3] = Math.min(ul[3], px); ul[4] = px; return true; }
      if (dia(t) < dia(ul[0])) return false;
      const ini = dia(t) * 86400 - fuso;
      if (ini <= ul[0]) return false;
      L.push([ini, px, px, px, px, 0]); return true;
    }
    if (t < ult[0]) return false;
    if (t < ult[0] + passo) { ult[2] = Math.max(ult[2], px); ult[3] = Math.min(ult[3], px); ult[4] = px; return true; }
    const ini = ult[0] + Math.floor((t - ult[0]) / passo) * passo;
    L.push([ini, px, px, px, px, 0]); return true;
  }
  function selo(texto, vivo) {
    const l1 = doc.querySelector('#v421-gp .gp-head .gp-l1'); if (!l1) return;
    let s = l1.querySelector('.gp-vivo');
    if (!s) { s = doc.createElement('span'); s.className = 'gp-vivo'; l1.append(s); }
    if (s.textContent !== texto) { s.textContent = texto; }
    s.classList.toggle('on', !!vivo);
    s.title = vivo ? 'Último candle atualizado a cada negócio recebido' : 'Sem fonte ao vivo para este ativo agora; histórico atualizado a cada minuto';
  }
  function tique() {
    if (doc.hidden || g(() => tab, '') !== 'term' || !doc.getElementById('v421-gp')) { para(); return; }
    const st = g(() => root.DIARIO_GP421.state(), null); if (!st?.a || st.b) { selo('', false); return; }
    assina(st.a);
    const agora = Date.now(), q = cotacao(st.a, agora);
    if (!q) { fonteAtual = ''; selo(fonte(st.a) === 'profit' ? 'ATRASADO · abra o Profit para tempo real' : 'ATRASADO · ~1 min', false); return; }
    if (!noPregao(st.a, q.ts)) { fonteAtual = ''; selo('FORA DO PREGÃO · candle do pregão mantido', false); return; }
    fonteAtual = q.nome; selo('AO VIVO · ' + q.nome, true);
    if (q.px === ultimoPx && q.ts === ultimoTs) return;
    const iv = g(() => root.DIARIO_GP421.indicatorData()?.interval, null);
    const L = iv ? g(() => root.TRM.tec.velas(st.a, iv)?.L, null) : null;
    if (L && aplica(L, iv, q.px, q.ts)) { ultimoPx = q.px; ultimoTs = q.ts; g(() => root.DIARIO_GP421.paint()); }
  }
  function inicia() { if (!timer && !doc.hidden && g(() => tab, '') === 'term') timer = setInterval(tique, 1000); }
  function para() {
    if (timer) { clearInterval(timer); timer = null; }
    if (subsBin) { subsBin = ''; g(() => root.TRM.trBinance([], 'gp')); }
    if (subsFh) { const T = tr(), restantes = (T?.fhWanted || []).filter(s => s !== subsFh); subsFh = ''; g(() => root.TRM.trFinnhub(restantes)); }
  }
  doc.addEventListener('visibilitychange', () => { if (doc.hidden) para(); else inicia(); });
  root.TraderUI?.onRender?.('terminal-gp-vivo-v1138', () => { if (g(() => tab, '') === 'term') inicia(); else para(); });
  if (typeof MutationObserver !== 'undefined' && doc.body) new MutationObserver(() => { if (!timer && doc.getElementById('v421-gp')) inicia(); }).observe(doc.body, { childList: true });
  setTimeout(inicia, 1500);
  root.DiarioGraficoVivo = Object.freeze({ VERSION: 'v1486', aplica, limpaDiario, fonte, noPregao, status: () => ({ ativo: !!timer, fonte: fonteAtual }) });
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
