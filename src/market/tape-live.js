/* v760 — Barra rolante: preços da Ponte Profit, Finnhub e Binance existentes.
   Apenas caches e WebSockets no navegador; sem polling do Supabase.
   TradingView permanece como visual de contingência: o iframe não é raspado. */
(function (root, doc) {
  "use strict";
  if (root.TapeLiveQuote) return;
  const BIN = Object.freeze({
    "BTC-USD": "btcusdt",
    "ETH-USD": "ethusdt",
    "SOL-USD": "solusdt",
    "XRP-USD": "xrpusdt"
  });
  const PF = Object.freeze({
    "^BVSP": ["IBOV", "BVSP", "IBOVESPA", "^BVSP", "IBOV.SA"],
    "BRL=X": ["USDBRL"],
    "DX-Y.NYB": ["DXY"],
    "^GSPC": ["SPX"],
    "^IXIC": ["NDX", "NASDAQ"],
    "^DJI": ["DJI", "DOW"],
    "CL=F": ["WTI"],
    "GC=F": ["OURO"],
    EWZ: ["EWZ"]
  });
  const ultimo = new Map();
  const numero = (x) => x === null || x === undefined || x === "" ? null : (Number.isFinite(Number(x)) ? Number(x) : null);
  function instante(x) {
    if (typeof x === "number" && Number.isFinite(x))
      return x > 1e12 ? x : x > 1e9 ? x * 1000 : x;
    const data = Date.parse(x || "");
    return Number.isFinite(data) ? data : 0;
  }
  function monta(dado, fonte, agora, ttl, natureza) {
    if (!dado) return null;
    const px = numero(dado.px == null ? dado.ult : dado.px);
    const ts = instante(dado.ts || dado.up || dado.em || dado.updated_at || dado.horarioPreco);
    if (!(px > 0) || !ts || ts > agora + 60000 || agora - ts > ttl) return null;
    let chg = numero(dado.d1 == null ? dado.var : dado.d1);
    if (chg == null && numero(dado.fec) > 0) chg = (px / numero(dado.fec) - 1) * 100;
    return { px, chg, fonte, dadoEm: new Date(ts).toISOString(), natureza, fechado: false };
  }
  function profit(chave, agora) {
    const nomes = PF[chave] || (/^[A-Z]{4}\d{1,2}$/.test(chave) ? [chave] : []);
    if (!nomes.length) return null;
    const terminal = root.TRM?.TR;
    let local = null;
    try { local = typeof CQ === "object" ? CQ.pf : null; } catch {}
    for (const nome of nomes) {
      for (const cache of [local, terminal?.profit]) {
        const q = monta(cache?.[nome], "Profit · ponte", agora, 90000, "pregão");
        if (q) return q;
      }
      const q = monta(root.TRM?.profitDe?.(nome), "Profit · ponte", agora, 90000, "pregão");
      if (q) return q;
    }
    return null;
  }
  function cripto(chave, agora) {
    const par = BIN[chave];
    if (!par) return null;
    return monta(root.TRM?.TR?.px?.["BIN:" + par], "Binance · USDT (24h)", agora, 45000, "24h");
  }
  function finnhub(chave, agora) {
    const simbolo = chave === "EWZ" ? "EWZ" : null;
    if (!simbolo) return null;
    const dado = root.TRM?.TR?.px?.["FH:" + simbolo];
    const q = monta(dado, "Finnhub · negociação", agora, 90000, "pregão");
    if (!q) return null;
    // Negócio via WS não informa fechamento anterior. Evita porcentagem fabricada.
    q.chg = null;
    if (dado?.horarioPreco) {
      const horaFonte = instante(dado.horarioPreco);
      if (!horaFonte || horaFonte > agora + 60000 || agora - horaFonte > 90000) return null;
      q.dadoEm = new Date(horaFonte).toISOString();
    }
    return q;
  }
  /* v1805: ação da B3 na fita = preço único (DiarioPreco), o mesmo do Mapa de Calor, Research, Índices B3 e Terminal.
     Ele já compara Profit, a lista de Cotações (DiarioMarketData) e a rota pública e fica com a mais nova. */
  function acaoUnica(chave, agora) {
    const P = root.DiarioPreco;
    if (!/^[A-Z]{4}\d{1,2}$/.test(chave) || typeof P?.get !== "function") return undefined;
    let q = null;
    try { q = P.get(chave, "BR", agora); } catch {}
    const px = numero(q?.px);
    if (!(px > 0)) return null;
    const at = instante(q.at);
    return { px, chg: numero(q.d1), fechamentoAnterior: numero(q.ant), fonte: q.fonte || (q.src === "Profit" ? "Profit" : "TradingView"), dadoEm: at ? new Date(at).toISOString() : null, horarioPreco: at ? new Date(at).toISOString() : null, fechado: false };
  }
  function consulta(chave, agora = Date.now()) {
    if (!root.DIARIO_DEMO) { const u = acaoUnica(chave, agora); if (u !== undefined) return u; }
    const central=root.DiarioMarketData;if(central?.has(chave)&&!root.DIARIO_DEMO)return central.get(chave);
    // v926: este módulo é carregado depois do núcleo e sobrescreve tapeVivo.
    // Consulta primeiro a referência validada de EWZ exposta pelo núcleo.
    if (chave === "EWZ") {
      let adr = null;
      try { adr = root.DiarioEwzCotacao?.() || null; } catch {}
      if (adr && Number.isFinite(adr.px) && adr.px > 0 &&
          typeof adr.chg === "number" && Number.isFinite(adr.chg)) {
        ultimo.set(chave, adr);
        return adr;
      }
    }
    const q = profit(chave, agora) || cripto(chave, agora) || finnhub(chave, agora);
    if (q) {
      ultimo.set(chave, q);
      return q;
    }
    const dadosBackup = root.tapeDados?.();
    const anterior = ultimo.get(chave);
    return !dadosBackup?.[chave] && anterior ? { ...anterior, fechado: true } : null;
  }
  root.tapeVivo = consulta;
  function conexoes() {
    if (doc.hidden || typeof navigator !== "undefined" && navigator.onLine === false || root.DIARIO_DEMO) return;
    try {
      if(typeof tab!=='undefined'&&['home','dia'].includes(tab))root.DiarioInteligenciaEtapa1?.refresh?.();
      // Reaproveita o WS já gerenciado pela camada de cotações, sem conexão duplicada.
      root.QuoteConnection?.sockets?.();
      if (typeof SESS !== "undefined" && SESS?.at)
        root.TRM?.trBinance?.(["btcusdt", "ethusdt", "solusdt", "xrpusdt"], "tape");
    } catch {}
  }
  async function ponte() {
    if (doc.hidden || root.DIARIO_DEMO || !root.DIARIO_PONTE_LOCAL?.cotacoesUrl || typeof cqPonte !== "function") return;
    try {
      await cqPonte();
      root.tapeRedraw?.();
    } catch {}
  }
  let ultimaBordaV1027=0;
  function desenha() {
    if(doc.hidden)return;
    root.tapeRedraw?.();
    // v1454: preço único — valores marcados em qualquer tela seguem a cotação ao vivo, no lugar.
    root.DiarioPreco?.ciclo?.();
    // v1681: "O dia" (abertura, máxima, mínima…) da ficha aberta segue a mesma cotação.
    try{ root.DiarioHoverCotacao?.dia?.(); }catch{}
    /* v1494: alertas de Meus Estudos usam este mesmo ciclo e a mesma cotação (sem timer nem rede nova). */
    try{ root.DiarioMeusEstudos?.vigiar?.(); }catch{}
    if(typeof tab==='undefined')return;
    const painel=['home','dia'].includes(tab);
    if(painel)root.DiarioInteligenciaEtapa1?.atualizarPulso?.();
    // v1438: cards de mercado do Início acompanham a barra (mesmos caches, sem rede).
    if(tab==='home')root.DiarioVivo?.atualizarInicio?.();
    // v1469: Radar da Mesa aberto no Início segue WIN, WDO e DI ao vivo (mesmos caches, sem rede).
    if(tab==='home')root.__dt1469RadarVivo?.();
    // v1472: Mercado › Pulso, quem move os pontos dos índices segue o Profit aberto (sem rede).
    if(tab==='mercado')root.DiarioIndicesB3?.vivo?.();
    // v1674: Pulso do Pregão (Risk-On, IBOV, Dólar, S&P, VIX) em Mercado › Cotações segue a mesma cotação viva.
    if(tab==='mercado'){try{root.__dt962Pulso?.();}catch{}}
    if(!painel&&tab!=='mercado')return;
    if(root.DIARIO_DEMO||typeof navigator!=='undefined'&&navigator.onLine===false)return;
    if(Date.now()-ultimaBordaV1027<10000)return; // v1673: 10 s
    ultimaBordaV1027=Date.now();
    root.DiarioMarketData?.refresh?.().then(()=>{if(!doc.hidden){root.tapeRedraw?.();root.DiarioInteligenciaEtapa1?.atualizarPulso?.();root.DiarioVivo?.atualizarInicio?.();}}).catch(()=>{});
  }
  setTimeout(conexoes, 700);
  setInterval(conexoes, 60000);
  setInterval(ponte, 15000); // Apenas leitura da ponte local configurada; sem rede Supabase por segundo.
  setInterval(desenha, 2000); // Atualiza DOM a partir dos caches locais, nunca uma API.
  doc.addEventListener("visibilitychange", () => { if (!doc.hidden) { ultimaBordaV1027=0; conexoes(); ponte(); desenha(); } });
  doc.addEventListener("diario:tela",()=>{if(!doc.hidden&&typeof tab!=='undefined'&&['home','dia'].includes(tab)){ultimaBordaV1027=0;desenha();}});
  root.addEventListener?.("online", () => { ultimaBordaV1027=0; conexoes(); ponte(); desenha(); });
  root.TapeLiveQuote = Object.freeze({ consulta, monta, instante, fonte: "Profit/Finnhub/Binance" });
})(window, document);
