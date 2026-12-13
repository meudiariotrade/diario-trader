/* v1531 — Motor central de indicadores técnicos (puro, sem rede, sem timers).
 *
 * Por quê: o app tinha 12+ IFR, 6 OBV, 4 âncoras de Fibonacci e RVOL com a barra ainda aberta, cada módulo com seu
 * recorte. Aqui existe UMA definição de cada indicador; os módulos consomem esta e provam (assinatura) que usaram a mesma série.
 * Global: DiarioIndicadoresCentrais (também module.exports). Entrada: [t,o,h,l,c,v] ou {t,o,h,l,c,v}; t em s ou ms.
 *
 * v1533 (causa raiz da auditoria PRIO3): ver bloco "METODOLOGIA v1533" no fim deste cabeçalho.
 * API
 *  velas(candles,{ativo,timeframe,fonte,agora,mercadoAberto,fechamentoMercado,mercado})
 *      -> {barras,ultimaFechada,parcial,ativo,timeframe,fonte,atualizado_em,mercado}
 *      barras: {t(ms),data,o,h,l,c,v,parcial}. A última barra é parcial quando pertence à sessão corrente e o mercado
 *      está aberto / antes do fechamento (B3 18:00 BRT, EUA 16:00 ET). Aceita flags explícitas: mercadoAberto:true|false,
 *      candle.parcial / candle.closed===false, opts.fechamentoMercado ('HH:MM'). Intradiário: parcial se t+período > agora.
 *      ultimaFechada = índice da última barra fechada (-1 se nenhuma).
 *  Todas as funções abaixo aceitam `barras` (array) ou o objeto de velas(); por padrão IGNORAM a barra parcial
 *  (usarParcial:false) e dizem isso no campo `candle`.
 *  rsiWilder(barras,n=14,{usarParcial,serie}) -> {valor,metodo,periodo,candle,barras_usadas,...} | {valor:null,motivo}
 *      Wilder: média inicial = SMA dos n primeiros ganhos/perdas, depois (anterior*(n-1)+atual)/n. Mínimo 2n+1 barras
 *      (n+1 já calcula, mas a suavização ainda não convergiu; abaixo de 2n+1 devolve valor:null + motivo).
 *  sma(barras,n), ema(barras,n) (semente = SMA dos n primeiros), atrWilder(barras,n=14) (semente = média dos n primeiros TR)
 *  volume(barras) -> {negociado:v da barra de referência, financeiro_estimado:v×fechamento (ESTIMADO, não é o financeiro oficial)}
 *  rvol(barras,{n=20,usarParcial}) -> {valor, numerador (v da barra de referência), denominador (média das n barras ANTERIORES
 *      à referência), janela:{de,ate,n}, candle}. Referência = última barra FECHADA; com usarParcial a barra aberta é a
 *      referência e o resultado sai rotulado candle:'parcial' (volume parcial não é comparável com dia completo).
 *  obv(barras) -> {serie,ultimo,inicio,barras}. Uma série só: começa em 0 na PRIMEIRA barra de `barras` (inicio = sua data).
 *  pivos(barras,{k=2,base:'pavio'|'fechamento',incluirCandidatos}) -> [{tipo:'topo'|'fundo',preco,data,i,confirmado,criterio}]
 *      fractal: extremo maior/menor que k barras de cada lado; confirmado só depois de k barras fechadas. Alternados (topo/fundo).
 *  estrutura(pivos) -> {rotulos:[{tipo,rotulo:'HH'|'LH'|'HL'|'LL',preco,data}],tendencia:'alta'|'baixa'|'lateral'|'indefinida',criterio}
 *  agregar(barras,'semanal'|'mensal',{agora}) -> barras agregadas (última marcada parcial enquanto o período não terminou)
 *  tendencias(barrasDiarias) -> {diaria,semanal,mensal (cada uma com tendencia + dados usados),hierarquia,dominante,alinhamento,explicacao}
 *  fibonacci(barras,pivos,{dir,timeframe}) -> {ancoras:{A,B,C},retracoes,extensoes,projecoes,confirmacao,invalidacao,
 *      projecao_confirmada,estado,timeframe,criterio} ou {disponivel:false,motivo}. Âncora: perna macro A->B nos pavios (mesmos
 *      limiares de tecnico-engine.js fibo(): janela 250 barras, perna > max(2*ATR, 2,5%), A/B confirmados por 2 barras fechadas;
 *      C = extremo da correção após B, até o primeiro fechamento além de B). Fórmulas (dir=+1 alta, -1 baixa; L=|B-A|):
 *        retração r:  B − dir·L·r                 (0,236 … 0,786)
 *        extensão r>1: B + dir·L·(r−1)            (1,272 / 1,414 / 1,618 contados a partir de A, ou seja A + dir·L·r)
 *        projeção r:  C + dir·L·r                 (0,618 … 1,618, a partir de C)
 *      (ΔAB = |B−A|, a amplitude da perna.) Cada nível: {nivel,razao,preco,formula,tipo:'retração'|'extensão'|'projeção'}. projecao_confirmada só existe quando há
 *      fechamento além de B (evidência data+fechamento).
 *  pacote(candles,opts) -> todos os indicadores como {valor,metodo,periodo,timeframe,fonte,atualizado_em,candle,ativo}
 *      + assinatura (hash de ativo+timeframe+data/fechamento da última barra fechada).
 *  validar(leituras,{tolerancias}) -> {indicadores:{nome:{status,explicacao,leituras}},resumo,tudo_confirmado}
 *      status: 'CONFIRMADO' | 'DIVERGENTE' | 'NÃO VERIFICÁVEL' | 'DADO PARCIAL' | 'DADO DESATUALIZADO'. Nunca escolhe vencedor.

 * METODOLOGIA v1533 — definições únicas (o que o app chama de "ATR14", "tendência diária" e "Fibonacci"):
 *  ATR14 = atrWilder (período 14, SÓ barras fechadas, semente = média dos 14 primeiros TR, depois (anterior×13+TR)/14; valor sem arredondar,
 *      exibição com 2 casas). Qualquer outro ATR tem NOME PRÓPRIO: atrSimples = "ATR14 (média simples · regra do Técnico)" (média dos 14 últimos TR),
 *      usado por stops/limiares de perna do tecnico-engine, do motor do Livermore e do research-teses-quant; nunca é comparado como "ATR14".
 *  Tendência diária = tendencias().diaria (regra REGRA_TENDENCIA): pivôs fractais k=2 em candles diários fechados, último topo × anterior (HH/LH)
 *      e último fundo × anterior (HL/LL); alta = HH+HL, baixa = LH+LL, resto = lateral, <2 topos ou <2 fundos = indefinida. Devolve os pivôs usados.
 *      Leituras de outras metodologias (estrutura do Livermore em ZigZag adaptativo, tendência por médias do Técnico, primária/secundária de Dow)
 *      são métricas separadas e nunca são comparadas com ela.
 *  Fibonacci = conjunto rastreável: {id (hash de ativo+timeframe+A+B+método), ancoras_id (sem o método), metodo, ancoras A/B/C com índice, instante, preço,
 *      id do candle e base (pavio), direção, critério, fórmulas}. Métodos: 'recente' (perna válida com B mais recente; é a perna operacional do
 *      tecnico-engine) e 'macro' (maior perna válida da janela de 250 barras, desempate pelo B mais recente; é segments[0]/structuralRetracement do
 *      tecnico-engine). Convenção de EXTENSÃO (a mesma do tecnico-engine: nível = A + dir·|B−A|·r): extensão r = A + dir·ΔAB·r = B + dir·ΔAB·(r−1);
 *      retração r = B − dir·ΔAB·r; projeção r = C + dir·ΔAB·r. O limiar de qualificação da perna (máx(2×ATR, 2,5%)) usa a média simples dos 14 últimos TR
 *      para ser idêntico à regra do Técnico (não é exibição). Conjuntos com âncoras diferentes são metodologias diferentes e só se comparam por ancoras_id.
 *  Frescor = calendário de pregões (DiarioSessoes: B3/NYSE 2026-2027; fora disso só fins de semana, com aviso): ultima_sessao_fechada(agora),
 *      sessaoDe(data|instante) e pregoesEntre(a,b). Sexta fechada vista no domingo = última sessão disponível = atual. Snapshot de quarta vista na segunda =
 *      atrasado 2 pregões. Estados: atual | atrasado (N pregões) | parcial (candle em formação) | fonte_desatualizada (nada mais novo que a última sessão fechada).
 *  texto(pacote) / fibonacciTexto(fib): linhas em português (método, período, timeframe, fonte, horário, candle parcial). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.DiarioIndicadoresCentrais = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';
  const VERSAO = 'indicadores-centrais-1531';
  const ok = (x) => typeof x === 'number' && Number.isFinite(x);
  const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
  const arred = (x, d = 4) => (ok(x) ? Number(x.toFixed(d)) : null);
  const fmt = (x, d = 2) => (ok(x) ? x.toFixed(d).replace('.', ',') : 'N/D');
  const dia = (ms) => new Date(ms).toISOString().slice(0, 10);

  /* ---------- relógio do mercado ---------- */
  function partesLocal(ms, tz) {
    try {
      const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
      const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
      return { data: p.year + '-' + p.month + '-' + p.day, min: (Number(p.hour) % 24) * 60 + Number(p.minute) };
    } catch (_) {
      const d = new Date(ms - (tz === 'America/New_York' ? 5 : 3) * 3600e3);
      return { data: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes() };
    }
  }
  function mercadoDe(ativo, opt) {
    const m = opt && opt.mercado ? String(opt.mercado).toUpperCase() : /^[A-Z]{4}\d{1,2}[A-Z]?(\.SA)?$/i.test(String(ativo || '')) || /\.SA$/i.test(String(ativo || '')) || /^(WIN|WDO|IND|DOL)/i.test(String(ativo || '')) ? 'B3' : 'EUA';
    /* v1531: 'BR' (como o tecnico-engine chama o mercado) é B3; cripto não fecha (barra diária termina às 24:00 UTC). */
    if (m === 'B3' || m === 'BR') return { id: 'B3', tz: 'America/Sao_Paulo', fecha: 18 * 60 };
    if (m === 'CRYPTO' || m === 'CRIPTO') return { id: 'CRYPTO', tz: 'UTC', fecha: 24 * 60 };
    return { id: 'EUA', tz: 'America/New_York', fecha: 16 * 60 };
  }
  function minutos(x, padrao) {
    if (ok(x)) return x;
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(x || ''));
    return m ? Number(m[1]) * 60 + Number(m[2]) : padrao;
  }
  function agoraMs(a) {
    if (a === undefined || a === null) return Date.now();
    if (a instanceof Date) return a.getTime();
    if (ok(a)) return a < 1e11 ? a * 1000 : a;
    const t = Date.parse(a);
    return Number.isFinite(t) ? t : Date.now();
  }
  function periodoMs(tf) {
    const m = /^(\d+)\s*(m|min|h)$/i.exec(String(tf || '').trim());
    if (m) return Number(m[1]) * (m[2].toLowerCase() === 'h' ? 3600e3 : 60e3);
    return 0;
  }
  const eDiario = (tf) => !periodoMs(tf);
  const eSemanal = (tf) => /^(1wk|1w|semanal|weekly)$/i.test(String(tf || ''));
  const eMensal = (tf) => /^(1mo|1mth|mensal|monthly)$/i.test(String(tf || ''));

  /* ---------- calendário de pregões (v1533) ---------- */
  function sessoesGlobais() { try { return (typeof globalThis !== 'undefined' && globalThis.DiarioSessoes) || (typeof self !== 'undefined' && self.DiarioSessoes) || null; } catch (_) { return null; } }
  const somaDias = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  function calendario(mercado, opt) {
    opt = opt || {};
    const mk = mercadoDe(opt.ativo, Object.assign({}, opt, { mercado })), S = opt.sessoes === null ? null : (opt.sessoes || sessoesGlobais());
    let semCobertura = false;
    const eUtil = (d) => {
      if (mk.id === 'CRYPTO') return true;
      const w = new Date(d + 'T12:00:00Z').getUTCDay();
      if (w === 0 || w === 6) return false;
      if (S && typeof S.tradingDay === 'function') { const v = S.tradingDay(mk.id === 'B3' ? 'B3' : 'US', d); if (v === null || v === undefined) { semCobertura = true; return true; } return !!v; }
      semCobertura = true;
      return true;
    };
    const anterior = (d) => { let x = somaDias(d, -1); for (let i = 0; i < 20 && !eUtil(x); i++) x = somaDias(x, -1); return x; };
    const ultimaSessaoFechada = (agora) => {
      const ms = agoraMs(agora), loc = partesLocal(ms, mk.tz);
      return eUtil(loc.data) && loc.min >= mk.fecha ? loc.data : anterior(loc.data);
    };
    /* Data (AAAA-MM-DD) ou instante (ISO com hora / ms): a sessão que a leitura representa = última sessão FECHADA naquele momento; só data: o próprio dia se for pregão, senão o pregão anterior. */
    const sessaoDe = (ref) => {
      if (ref === null || ref === undefined || ref === '') return null;
      if (typeof ref === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(ref)) return eUtil(ref) ? ref : anterior(ref);
      const ms = agoraMs(ref);
      return ultimaSessaoFechada(ms);
    };
    const pregoesEntre = (a, b) => { if (!a || !b || a >= b) return 0; let n = 0; for (let d = somaDias(a, 1), i = 0; d <= b && i < 4000; d = somaDias(d, 1), i++) if (eUtil(d)) n++; return n; };
    return { mercado: mk.id, tz: mk.tz, eUtil, anterior, ultimaSessaoFechada, sessaoDe, pregoesEntre, get cobertura() { return semCobertura ? 'feriados não verificados (fora de 2026-2027 ou sem DiarioSessoes): só fins de semana excluídos' : 'calendário de feriados verificado (DiarioSessoes)'; } };
  }
  /* Estado de frescor de uma leitura: atual | atrasado | parcial | fonte_desatualizada. */
  function frescor(o) {
    o = o || {};
    const cal = calendario(o.mercado || mercadoDe(o.ativo, o).id, o), ultima = cal.ultimaSessaoFechada(o.agora), ref = cal.sessaoDe(o.dataReferencia);
    const base = { ultima_sessao_fechada: ultima, sessao_referencia: ref, mercado: cal.mercado, calendario: cal.cobertura };
    if (!ref) return Object.assign(base, { estado: 'indisponivel', sessoes_atraso: null, explicacao: 'Sem data de referência.' });
    if (o.parcial) return Object.assign(base, { estado: 'parcial', sessoes_atraso: 0, explicacao: 'Candle em formação (sessão ainda aberta): DADO PARCIAL, não é dado atrasado.' });
    const n = ref >= ultima ? 0 : cal.pregoesEntre(ref, ultima);
    if (!n) return Object.assign(base, { estado: 'atual', sessoes_atraso: 0, explicacao: 'Dado da última sessão fechada (' + ultima + '): atual' + (o.agora && cal.eUtil(partesLocal(agoraMs(o.agora), cal.tz).data) === false ? ' (hoje não há pregão; vale o último disponível)' : '') + '.' });
    return Object.assign(base, { estado: o.origem === 'serie' ? 'fonte_desatualizada' : 'atrasado', sessoes_atraso: n, explicacao: (o.origem === 'serie' ? 'Falha de atualização da fonte: a série termina em ' + ref + ' e a última sessão fechada é ' + ultima : 'Dado de ' + ref + ' atrasado frente à última sessão fechada ' + ultima) + ' — atrasado ' + n + (n === 1 ? ' pregão' : ' pregões') + '.' });
  }

  /* ---------- barras ---------- */
  function bruto(c) {
    const a = Array.isArray(c);
    const r = a ? { t: c[0], o: c[1], h: c[2], l: c[3], c: c[4], v: c[5] } : c || {};
    let t = Number(r.t ?? r.time ?? r.timestamp);
    const o = Number(r.o ?? r.open), h = Number(r.h ?? r.high), l = Number(r.l ?? r.low), p = Number(r.c ?? r.close);
    const vv = Number(r.v ?? r.volume);
    if (t < 1e11) t *= 1000;
    return { t, o: ok(o) ? o : p, h, l, c: p, v: ok(vv) && vv >= 0 ? vv : 0, flag: r.parcial === true || r.closed === false || r.isClosed === false || r.forming === true };
  }
  function velas(candles, opt) {
    opt = opt || {};
    const tf = opt.timeframe || '1d';
    const mapa = new Map();
    for (const c of Array.isArray(candles) ? candles : []) {
      const b = bruto(c);
      if (![b.t, b.o, b.h, b.l, b.c].every(ok) || b.t <= 0 || b.o <= 0 || b.c <= 0 || b.l <= 0 || b.h < Math.max(b.o, b.c, b.l) || b.l > Math.min(b.o, b.c, b.h)) continue;
      mapa.set(b.t, b);
    }
    const barras = [...mapa.values()].sort((a, b) => a.t - b.t).map((b) => ({ t: b.t, data: dia(b.t), o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, parcial: false, _flag: b.flag }));
    const agora = agoraMs(opt.agora), mk = mercadoDe(opt.ativo, opt), loc = partesLocal(agora, mk.tz), fecha = minutos(opt.fechamentoMercado, mk.fecha);
    const ult = barras[barras.length - 1];
    if (ult) {
      let parcial;
      if (ult._flag) parcial = true;
      else if (opt.ultimaParcial === true || opt.ultimaParcial === false) parcial = opt.ultimaParcial;
      else if (periodoMs(tf)) parcial = ult.t + periodoMs(tf) > agora;
      else if (eSemanal(tf)) { const fimSem = new Date(ult.t + 4 * 864e5).toISOString().slice(0, 10); parcial = loc.data < fimSem || (loc.data === fimSem && loc.min < fecha); }
      else if (eMensal(tf)) parcial = loc.data.slice(0, 7) === ult.data.slice(0, 7) && (loc.data < ultimoUtil(ult.data) || (loc.data === ultimoUtil(ult.data) && loc.min < fecha));
      else if (opt.mercadoAberto === true) parcial = ult.data >= loc.data;
      else if (opt.mercadoAberto === false) parcial = false;
      else parcial = ult.data > loc.data || (ult.data === loc.data && loc.min < fecha);
      ult.parcial = !!parcial;
    }
    barras.forEach((b) => delete b._flag);
    let uf = barras.length - 1;
    while (uf >= 0 && barras[uf].parcial) uf--;
    return { barras, ultimaFechada: uf, parcial: !!(ult && ult.parcial), ativo: opt.ativo || null, timeframe: tf, fonte: opt.fonte || null, atualizado_em: new Date(agora).toISOString(), mercado: mk.id, versao: VERSAO };
  }
  function ultimoUtil(data) {
    const d = new Date(data.slice(0, 7) + '-01T12:00:00Z');
    d.setUTCMonth(d.getUTCMonth() + 1, 0);
    while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
  }
  /* aceita velas() ou array; devolve {todas, fechadas, parcial, usadas, candle} */
  function alvo(entrada, usarParcial) {
    let todas;
    if (entrada && Array.isArray(entrada.barras)) todas = entrada.barras;
    else if (Array.isArray(entrada) && entrada.length && !Array.isArray(entrada[0]) && ok(entrada[0].c) && 'data' in entrada[0]) todas = entrada;
    else todas = velas(entrada, { ultimaParcial: false }).barras;
    const temParcial = !!(todas.length && todas[todas.length - 1].parcial);
    const usadas = temParcial && !usarParcial ? todas.slice(0, -1) : todas;
    return { todas, fechadas: temParcial ? todas.slice(0, -1) : todas, parcial: temParcial, usadas, candle: temParcial && usarParcial ? 'parcial' : 'fechado' };
  }
  const vazio = (motivo, extra) => Object.assign({ valor: null, motivo }, extra || {});

  /* ---------- indicadores ---------- */
  function rsiSerie(c, n) {
    const out = new Array(c.length).fill(null);
    if (c.length < n + 1) return out;
    let g = 0, l = 0;
    for (let i = 1; i <= n; i++) { const d = c[i] - c[i - 1]; g += Math.max(d, 0); l += Math.max(-d, 0); }
    g /= n; l /= n;
    const val = () => (g === 0 && l === 0 ? 50 : l === 0 ? 100 : 100 - 100 / (1 + g / l));
    out[n] = val();
    for (let i = n + 1; i < c.length; i++) { const d = c[i] - c[i - 1]; g = (g * (n - 1) + Math.max(d, 0)) / n; l = (l * (n - 1) + Math.max(-d, 0)) / n; out[i] = val(); }
    return out;
  }
  function rsiWilder(entrada, n, opt) {
    n = n || 14; opt = opt || {};
    const a = alvo(entrada, opt.usarParcial), b = a.usadas;
    if (b.length < 2 * n + 1) return vazio('Histórico insuficiente para o IFR de Wilder (' + b.length + ' barras; mínimo ' + (2 * n + 1) + ' = 2×período+1).', { periodo: n, barras_usadas: b.length });
    const s = rsiSerie(b.map((x) => x.c), n);
    const r = { valor: s[s.length - 1], metodo: 'Wilder (semente = média simples dos ' + n + ' primeiros ganhos/perdas; depois (anterior×' + (n - 1) + '+atual)/' + n + ')', periodo: n, candle: a.candle, barras_usadas: b.length, data_referencia: b[b.length - 1].data };
    if (opt.serie) r.serie = s;
    return r;
  }
  function sma(entrada, n, opt) {
    opt = opt || {};
    const a = alvo(entrada, opt.usarParcial), b = a.usadas;
    if (b.length < n) return vazio('Histórico insuficiente (' + b.length + ' < ' + n + ').', { periodo: n });
    return { valor: mean(b.slice(-n).map((x) => x[opt.campo || 'c'])), metodo: 'média simples dos últimos ' + n + ' ' + (opt.campo === 'v' ? 'volumes' : 'fechamentos'), periodo: n, candle: a.candle, data_referencia: b[b.length - 1].data };
  }
  function ema(entrada, n, opt) {
    opt = opt || {};
    const a = alvo(entrada, opt.usarParcial), b = a.usadas;
    if (b.length < n) return vazio('Histórico insuficiente (' + b.length + ' < ' + n + ').', { periodo: n });
    const k = 2 / (n + 1);
    let e = mean(b.slice(0, n).map((x) => x.c));
    for (let i = n; i < b.length; i++) e = b[i].c * k + e * (1 - k);
    return { valor: e, metodo: 'média exponencial (semente = SMA dos ' + n + ' primeiros; fator 2/(n+1))', periodo: n, candle: a.candle, data_referencia: b[b.length - 1].data };
  }
  function atrWilder(entrada, n, opt) {
    n = n || 14; opt = opt || {};
    const a = alvo(entrada, opt.usarParcial), b = a.usadas;
    if (b.length < n + 1) return vazio('Histórico insuficiente para o ATR (' + b.length + ' barras; mínimo ' + (n + 1) + ').', { periodo: n });
    const tr = [];
    for (let i = 1; i < b.length; i++) tr.push(Math.max(b[i].h - b[i].l, Math.abs(b[i].h - b[i - 1].c), Math.abs(b[i].l - b[i - 1].c)));
    let v = mean(tr.slice(0, n));
    for (let i = n; i < tr.length; i++) v = (v * (n - 1) + tr[i]) / n;
    return { valor: v, metodo: 'ATR de Wilder (semente = média dos ' + n + ' primeiros TR; depois (anterior×' + (n - 1) + '+TR)/' + n + ')', periodo: n, candle: a.candle, data_referencia: b[b.length - 1].data };
  }
  /* v1533: ATR por média simples dos n últimos TR = a REGRA do Técnico/Livermore/Research (stops, limiares). Nome próprio; não é o "ATR14". */
  function atrSimples(entrada, n, opt) {
    n = n || 14; opt = opt || {};
    const a = alvo(entrada, opt.usarParcial), b = a.usadas;
    if (b.length < n + 1) return vazio('Histórico insuficiente para o ATR simples (' + b.length + ' barras; mínimo ' + (n + 1) + ').', { periodo: n });
    const tr = [];
    for (let i = 1; i < b.length; i++) tr.push(Math.max(b[i].h - b[i].l, Math.abs(b[i].h - b[i - 1].c), Math.abs(b[i].l - b[i - 1].c)));
    return { valor: mean(tr.slice(-n)), metodo: 'ATR14 (média simples · regra do Técnico): média dos ' + n + ' últimos TR', periodo: n, candle: a.candle, data_referencia: b[b.length - 1].data };
  }
  function volume(entrada, opt) {
    const a = alvo(entrada, opt && opt.usarParcial), b = a.usadas, u = b[b.length - 1];
    if (!u) return vazio('Sem barras.');
    return { valor: u.v, negociado: u.v, financeiro_estimado: u.v * u.c, metodo: 'negociado = volume da barra; financeiro ESTIMADO = volume × fechamento (não é o financeiro oficial da bolsa)', candle: a.candle, data_referencia: u.data };
  }
  function rvol(entrada, opt) {
    opt = opt || {};
    const n = opt.n || 20, a = alvo(entrada, opt.usarParcial), b = a.usadas;
    if (b.length < n + 1) return vazio('Histórico insuficiente para o RVOL (' + b.length + ' barras; mínimo ' + (n + 1) + ').', { periodo: n });
    const ref = b[b.length - 1], jan = b.slice(-n - 1, -1), den = mean(jan.map((x) => x.v));
    if (!(den > 0)) return vazio('Volume médio das ' + n + ' barras anteriores é zero ou ausente.', { periodo: n });
    return { valor: ref.v / den, numerador: ref.v, denominador: den, janela: { de: jan[0].data, ate: jan[jan.length - 1].data, n }, barra_referencia: { data: ref.data, v: ref.v }, metodo: 'volume da barra de referência ÷ média do volume das ' + n + ' barras anteriores', periodo: n, candle: a.candle, data_referencia: ref.data, aviso: a.candle === 'parcial' ? 'barra de referência ainda aberta: volume parcial não é comparável com um dia completo' : null };
  }
  function obv(entrada, opt) {
    const a = alvo(entrada, opt && opt.usarParcial), b = a.usadas;
    if (!b.length) return vazio('Sem barras.', { serie: [], ultimo: null, inicio: null });
    let acc = 0; const serie = [0];
    for (let i = 1; i < b.length; i++) { if (b[i].c > b[i - 1].c) acc += b[i].v; else if (b[i].c < b[i - 1].c) acc -= b[i].v; serie.push(acc); }
    return { valor: acc, serie, ultimo: acc, inicio: b[0].data, barras: b.length, metodo: 'OBV acumulado desde a primeira barra da série informada (' + b[0].data + '): +volume se fechou acima do anterior, −volume se abaixo', candle: a.candle, data_referencia: b[b.length - 1].data };
  }

  /* ---------- pivôs e estrutura ---------- */
  function pivos(entrada, opt) {
    opt = opt || {};
    const k = opt.k || 2, base = opt.base === 'fechamento' ? 'fechamento' : 'pavio', a = alvo(entrada, false), b = a.fechadas;
    const hi = (x) => (base === 'pavio' ? x.h : x.c), lo = (x) => (base === 'pavio' ? x.l : x.c);
    const cru = [];
    for (let i = k; i < b.length - k; i++) {
      let top = true, fun = true;
      for (let j = 1; j <= k; j++) {
        if (!(hi(b[i]) >= hi(b[i - j]) && hi(b[i]) > hi(b[i + j]))) top = false;
        if (!(lo(b[i]) <= lo(b[i - j]) && lo(b[i]) < lo(b[i + j]))) fun = false;
      }
      const crit = (t) => (t === 'topo' ? 'máxima' : 'mínima') + (base === 'pavio' ? ' (pavio)' : ' (fechamento)') + ' ' + (t === 'topo' ? 'maior' : 'menor') + ' que as ' + k + ' barras anteriores e as ' + k + ' posteriores, todas fechadas';
      if (top) cru.push({ tipo: 'topo', preco: hi(b[i]), data: b[i].data, i, confirmado: true, criterio: crit('topo') });
      if (fun) cru.push({ tipo: 'fundo', preco: lo(b[i]), data: b[i].data, i, confirmado: true, criterio: crit('fundo') });
    }
    cru.sort((x, y) => x.i - y.i);
    const out = [];
    for (const p of cru) {
      const u = out[out.length - 1];
      if (u && u.tipo === p.tipo) { if (p.tipo === 'topo' ? p.preco > u.preco : p.preco < u.preco) out[out.length - 1] = p; } else out.push(p);
    }
    if (opt.incluirCandidatos && b.length > k) {
      const cauda = b.slice(-k - 1), u = out[out.length - 1];
      const mx = Math.max(...cauda.map(hi)), mn = Math.min(...cauda.map(lo));
      const pendente = 'aguardando ' + k + ' barras fechadas após o extremo para confirmar';
      if (hi(b[b.length - k - 1]) === mx && (!u || u.tipo !== 'topo' || mx > u.preco)) out.push({ tipo: 'topo', preco: mx, data: b[b.length - k - 1].data, i: b.length - k - 1, confirmado: false, criterio: pendente });
      else if (lo(b[b.length - k - 1]) === mn && (!u || u.tipo !== 'fundo' || mn < u.preco)) out.push({ tipo: 'fundo', preco: mn, data: b[b.length - k - 1].data, i: b.length - k - 1, confirmado: false, criterio: pendente });
    }
    return out;
  }
  function estrutura(lista) {
    const ps = (lista || []).filter((p) => p.confirmado !== false);
    const rotulos = []; let ut = null, uf = null;
    for (const p of ps) {
      if (p.tipo === 'topo') { if (ut) rotulos.push({ tipo: 'topo', rotulo: p.preco > ut.preco ? 'HH' : 'LH', preco: p.preco, data: p.data }); ut = p; }
      else { if (uf) rotulos.push({ tipo: 'fundo', rotulo: p.preco > uf.preco ? 'HL' : 'LL', preco: p.preco, data: p.data }); uf = p; }
    }
    const t = [...rotulos].reverse().find((r) => r.tipo === 'topo'), f = [...rotulos].reverse().find((r) => r.tipo === 'fundo');
    let tendencia = 'indefinida';
    if (t && f) tendencia = t.rotulo === 'HH' && f.rotulo === 'HL' ? 'alta' : t.rotulo === 'LH' && f.rotulo === 'LL' ? 'baixa' : 'lateral';
    return { rotulos, tendencia, criterio: 'Dow: último topo vs. topo anterior (HH/LH) e último fundo vs. fundo anterior (HL/LL), só pivôs confirmados; alta = HH+HL, baixa = LH+LL, demais = lateral' };
  }

  /* ---------- timeframes ---------- */
  function agregar(entrada, tf, opt) {
    opt = opt || {};
    const sem = tf === 'semanal' || eSemanal(tf);
    const a = alvo(entrada, true), agora = agoraMs(opt.agora), loc = partesLocal(agora, mercadoDe(opt.ativo, opt).tz), fecha = minutos(opt.fechamentoMercado, mercadoDe(opt.ativo, opt).fecha);
    const mapa = new Map();
    for (const x of a.todas) {
      const d = new Date(x.t), chave = sem ? new Date(x.t - ((d.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10) : x.data.slice(0, 7);
      const p = mapa.get(chave);
      if (!p) mapa.set(chave, { t: x.t, data: x.data, inicio: x.data, o: x.o, h: x.h, l: x.l, c: x.c, v: x.v, parcial: x.parcial, chave });
      else { p.h = Math.max(p.h, x.h); p.l = Math.min(p.l, x.l); p.c = x.c; p.t = x.t; p.data = x.data; p.v += x.v; p.parcial = p.parcial || x.parcial; }
    }
    const out = [...mapa.values()];
    const u = out[out.length - 1];
    if (u && !u.parcial) {
      const fim = sem ? new Date(Date.parse(u.chave + 'T12:00:00Z') + 4 * 864e5).toISOString().slice(0, 10) : ultimoUtil(u.chave + '-01');
      u.parcial = loc.data < fim || (loc.data === fim && loc.min < fecha);
    }
    return out;
  }
  const REGRA_TENDENCIA = 'Regra central da tendência (candles do timeframe FECHADOS, barra parcial excluída): pivôs fractais de k=2 (extremo em pavio maior/menor que as 2 barras anteriores e as 2 posteriores, confirmado após 2 barras fechadas), alternando topo e fundo; compara o último topo com o topo anterior (HH ou LH) e o último fundo com o fundo anterior (HL ou LL). alta = HH + HL; baixa = LH + LL; qualquer outra combinação = lateral; menos de 2 topos ou de 2 fundos confirmados = indefinida. Médias móveis, ZigZag adaptativo e primária/secundária de Dow são métricas separadas e não entram.';
  function tendencias(entrada, opt) {
    opt = opt || {};
    const dia0 = alvo(entrada, true).todas;
    const quadros = [['mensal', agregar(dia0, 'mensal', opt), 10, 20], ['semanal', agregar(dia0, 'semanal', opt), 10, 40], ['diaria', dia0, 20, 50]];
    const out = {};
    for (const [nome, bs, rap, len] of quadros) {
      const fechadas = bs.filter((x) => !x.parcial), excl = bs.length - fechadas.length;
      const ps = pivos(fechadas, { k: 2, base: 'pavio' }), es = estrutura(ps);
      const mr = fechadas.length >= rap ? mean(fechadas.slice(-rap).map((x) => x.c)) : null, ml = fechadas.length >= len ? mean(fechadas.slice(-len).map((x) => x.c)) : null;
      const u = fechadas[fechadas.length - 1] || null;
      out[nome] = { tendencia: es.tendencia, rotulos: es.rotulos.slice(-4), barras_fechadas: fechadas.length, barra_parcial_excluida: excl > 0, ultima_barra_fechada: u ? u.data : null, fechamento: u ? u.c : null, media_rapida: { n: rap, valor: mr, preco_acima: ok(mr) && u ? u.c > mr : null }, media_lenta: { n: len, valor: ml, preco_acima: ok(ml) && u ? u.c > ml : null }, criterio: es.criterio, regra: REGRA_TENDENCIA, pivos_usados: ps.filter((p) => p.confirmado !== false).slice(-4).map((p) => ({ tipo: p.tipo, preco: p.preco, data: p.data, i: p.i })), metodo: 'Dow fractal k=2 (central v1533)' };
    }
    const hierarquia = ['mensal', 'semanal', 'diaria'];
    const dominante = hierarquia.find((k) => out[k].tendencia === 'alta' || out[k].tendencia === 'baixa') || null;
    const def = hierarquia.map((k) => out[k].tendencia).filter((t) => t === 'alta' || t === 'baixa');
    const alinhamento = def.length >= 2 && def.every((t) => t === def[0]) ? 'alinhado_' + def[0] : def.length ? 'misto' : 'indefinido';
    const explicacao = !dominante ? 'Sem estrutura de topos e fundos confirmada em nenhum timeframe.'
      : 'Hierarquia mensal > semanal > diária: prevalece a ' + dominante + ' (' + out[dominante].tendencia + ').' + (alinhamento === 'misto' ? ' Timeframes em conflito (' + hierarquia.map((k) => k + ' ' + out[k].tendencia).join(', ') + '): o menor é correção ou transição dentro do maior até a estrutura do maior ser quebrada.' : '');
    return Object.assign(out, { hierarquia, dominante, alinhamento, explicacao });
  }

  /* ---------- Fibonacci ---------- */
  const RET = [0.236, 0.382, 0.5, 0.618, 0.764, 0.786], EXT = [1.272, 1.414, 1.618], PROJ = [0.618, 1, 1.272, 1.414, 1.618];
  const METODOS_FIB = { recente: 'perna_recente: perna A→B válida (amplitude > máx(2×ATR simples14, 2,5%), pivôs fractais k=2 confirmados, origem A não perdida) com o B mais recente da janela de 250 barras', macro: 'perna_macro: a MAIOR perna A→B válida da janela de 250 barras (mesmos critérios), desempate pelo B mais recente' };
  const CONVENCAO_EXT = 'extensão r = A + dir·|B−A|·r (= B + dir·|B−A|·(r−1)); retração r = B − dir·|B−A|·r; projeção r = C + dir·|B−A|·r — mesma convenção do tecnico-engine (grade A=0, B=1)';
  /* identidade da perna = ativo + timeframe + direção + A(instante, preço) + B(instante, preço); NÃO inclui o método (o mesmo par A/B por métodos diferentes é o mesmo conjunto numérico). */
  function fibAncorasId(ativo, tf, dir, A, B) {
    const pr = (x) => Number(Number(x).toPrecision(7));
    return 'fa-' + hash([ativo || '', tf || '', dir, A.t, pr(A.preco), B.t, pr(B.preco)].join('|'));
  }
  const pct = (r) => (r * 100).toFixed(1).replace('.', ',').replace(',0', '') + '%';
  function fibonacci(entrada, lista, opt) {
    opt = opt || {};
    const a = alvo(entrada, false), c = a.fechadas, timeframe = opt.timeframe || (entrada && entrada.timeframe) || '1d';
    const motivo = (m) => ({ disponivel: false, motivo: m, timeframe, candle: a.candle });
    if (c.length < 30) return motivo('Histórico insuficiente (' + c.length + ' barras fechadas).');
    const ps = (lista || pivos(c, { k: 2, base: 'pavio' })).filter((p) => p.confirmado !== false);
    const janela = Math.min(c.length, 250), min = c.length - janela;
    const atr = (() => { const tr = c.slice(1).map((v, i) => Math.max(v.h - v.l, Math.abs(v.h - c[i].c), Math.abs(v.l - c[i].c))); return mean(tr.slice(-14)); })() || 0;
    const limiar = Math.max(atr * 2, c[c.length - 1].c * 0.025);
    // Sem direção pedida: a da estrutura de Dow (HH+HL = alta, LH+LL = baixa); sem estrutura definida, vale a perna mais recente.
    const tend = opt.dir ? null : estrutura(ps).tendencia;
    const alvos = opt.dir === 'alta' || tend === 'alta' ? [1] : opt.dir === 'baixa' || tend === 'baixa' ? [-1] : [1, -1];
    const cands = [];
    const turnos = ps.filter((p) => p.i >= min && p.i <= c.length - 3);
    for (const dir of alvos) for (let i = 1; i < turnos.length; i++) {
      const A = turnos[i - 1], B = turnos[i];
      if (A.tipo !== (dir === 1 ? 'fundo' : 'topo') || B.tipo !== (dir === 1 ? 'topo' : 'fundo') || dir * (B.preco - A.preco) <= limiar) continue;
      let cIdx = -1, cP = null, quebra = -1;
      for (let j = B.i + 1; j < c.length; j++) {
        const x = c[j], pavio = dir === 1 ? x.l : x.h;
        if (dir === 1 ? x.c > B.preco : x.c < B.preco) { if (cIdx >= 0) { quebra = j; break; } continue; }
        if (dir === 1 ? pavio < B.preco && (cP === null || pavio < cP) : pavio > B.preco && (cP === null || pavio > cP)) { cP = pavio; cIdx = j; }
      }
      if (cP !== null && (dir === 1 ? cP < A.preco : cP > A.preco)) continue; // correção passou da origem A: perna invalidada
      cands.push({ dir, A, B, cIdx, cP, quebra });
    }
    if (!cands.length) return motivo('Sem perna A→B confirmada nos pavios (amplitude mínima ' + fmt(limiar) + ' = máx(2×ATR14, 2,5%), pivôs confirmados por 2 barras fechadas, janela de ' + janela + ' barras) ou a perna foi invalidada por perda da origem A.');
    const metodo = opt.metodo === 'macro' ? 'macro' : 'recente';
    if (metodo === 'macro') cands.sort((x, y) => (Math.abs(y.B.preco - y.A.preco) - Math.abs(x.B.preco - x.A.preco)) || (y.B.i - x.B.i));
    else cands.sort((x, y) => y.B.i - x.B.i);
    const k = cands[0], dir = k.dir, L = Math.abs(k.B.preco - k.A.preco);
    const rot = (p, idx, base) => ({ data: c[idx].data, preco: p, base, i: idx, t: c[idx].t, candle_id: idx + '@' + c[idx].t });
    const ancoras = { A: rot(k.A.preco, k.A.i, dir === 1 ? 'pavio (mínima)' : 'pavio (máxima)'), B: rot(k.B.preco, k.B.i, dir === 1 ? 'pavio (máxima)' : 'pavio (mínima)'), C: k.cIdx >= 0 ? rot(k.cP, k.cIdx, dir === 1 ? 'pavio (mínima da correção)' : 'pavio (máxima da correção)') : null };
    const F = (x) => fmt(x, 2);
    const sinal = dir === 1 ? '−' : '+';
    /* Piso de 0,01 nos níveis (preço não pode ser ≤ 0): mesma regra do tecnico-engine (floor = 0,01); piso_aplicado marca o nível truncado. */
    const PISO = 0.01, pisa = (p) => Math.max(PISO, p), notaPiso = (p) => (p < PISO ? ' → piso 0,01 (nível teórico ' + F(p) + ' ≤ 0)' : '');
    const nivelRet = (r) => { const p = k.B.preco - dir * L * r; return { nivel: pct(r), razao: r, preco: pisa(p), piso_aplicado: p < PISO, formula: 'B ' + sinal + ' ΔAB × ' + fmt(r, 3) + ' = ' + F(k.B.preco) + ' ' + sinal + ' ' + F(L) + ' × ' + fmt(r, 3) + ' = ' + F(p) + notaPiso(p), tipo: 'retração' }; };
    const nivelExt = (r) => { const p = k.B.preco + dir * L * (r - 1); return { nivel: pct(r), razao: r, preco: pisa(p), piso_aplicado: p < PISO, formula: 'B ' + (dir === 1 ? '+' : '−') + ' ΔAB × (' + fmt(r, 3) + '−1) = ' + F(k.B.preco) + ' ' + (dir === 1 ? '+' : '−') + ' ' + F(L) + ' × ' + fmt(r - 1, 3) + ' = ' + F(p) + notaPiso(p), tipo: 'extensão' }; };
    const nivelProj = (r) => { const p = k.cP + dir * L * r; return { nivel: pct(r), razao: r, preco: pisa(p), piso_aplicado: p < PISO, formula: 'C ' + (dir === 1 ? '+' : '−') + ' ΔAB × ' + fmt(r, 3) + ' = ' + F(k.cP) + ' ' + (dir === 1 ? '+' : '−') + ' ' + F(L) + ' × ' + fmt(r, 3) + ' = ' + F(p) + notaPiso(p), tipo: 'projeção' }; };
    const lado = dir === 1 ? 'acima' : 'abaixo';
    const confirmada = k.quebra >= 0 ? { data: c[k.quebra].data, fechamento: c[k.quebra].c, criterio: 'primeiro fechamento ' + lado + ' de B (' + F(k.B.preco) + ') após a correção em C' } : null;
    const ativoId = (entrada && entrada.ativo) || opt.ativo || '';
    const ancoras_id = fibAncorasId(ativoId, timeframe, dir, ancoras.A, ancoras.B);
    return {
      disponivel: true, id: 'fib1533-' + hash([ancoras_id, metodo].join('|')), ancoras_id, metodo, metodo_descricao: METODOS_FIB[metodo], ativo: ativoId || null,
      direcao: dir === 1 ? 'alta' : 'baixa', timeframe, candle: a.candle, amplitude: L, ancoras, convencao_extensao: CONVENCAO_EXT,
      retracoes: RET.map(nivelRet), extensoes: EXT.map(nivelExt), projecoes: k.cIdx >= 0 ? PROJ.map(nivelProj) : [],
      criterio: 'perna macro A→B nos pavios: pivôs com 2 barras fechadas de confirmação de cada lado, amplitude > máx(2×ATR14, 2,5% do preço), janela de ' + janela + ' barras; C = ' + (dir === 1 ? 'menor mínima' : 'maior máxima') + ' da correção após B até o primeiro fechamento ' + lado + ' de B',
      estado: k.cIdx < 0 ? 'aguardando_c' : k.quebra >= 0 ? 'projecao_confirmada' : 'potencial',
      confirmacao: 'fechamento ' + lado + ' de B (' + F(k.B.preco) + ')' + (k.cIdx < 0 ? ' depois de uma correção que defina C' : ''),
      invalidacao: k.cIdx >= 0 ? 'fechamento ' + (dir === 1 ? 'abaixo' : 'acima') + ' de C (' + F(k.cP) + ') anula a projeção; perder A (' + F(k.A.preco) + ') anula a estrutura' : 'perder A (' + F(k.A.preco) + ') anula a estrutura',
      projecao_confirmada: confirmada
    };
  }
  /* Os dois métodos lado a lado; mesma direção (a do conjunto 'recente', ou a da estrutura de Dow). */
  function fibonacciConjuntos(entrada, lista, opt) {
    opt = opt || {};
    const rec = fibonacci(entrada, lista, Object.assign({}, opt, { metodo: 'recente' }));
    const dirNome = opt.dir || (rec && rec.disponivel ? rec.direcao : null);
    const mac = fibonacci(entrada, lista, Object.assign({}, opt, { metodo: 'macro', dir: dirNome || opt.dir }));
    return { recente: rec, macro: mac, mesmas_ancoras: !!(rec && rec.disponivel && mac && mac.disponivel && rec.ancoras_id === mac.ancoras_id) };
  }
  function fibonacciTexto(f) {
    if (!f || f.disponivel === false) return 'Fibonacci: não calculado' + (f && f.motivo ? ' — ' + f.motivo : '') + '.';
    const an = f.ancoras, ap = (x) => x ? fmt(x.preco) + ' em ' + x.data + ' (' + x.base + ')' : 'ainda não definido';
    const ls = (arr) => arr.map((n) => n.tipo + ' ' + n.nivel + ' = ' + fmt(n.preco) + ' [' + n.formula + ']').join('; ');
    return 'Fibonacci (' + f.timeframe + ', perna de ' + f.direcao + ', candle ' + f.candle + ', ΔAB = |B−A| = ' + fmt(f.amplitude) + '): âncoras A ' + ap(an.A) + '; B ' + ap(an.B) + '; C ' + ap(an.C) + '. Retrações: ' + ls(f.retracoes) + '. Extensões: ' + ls(f.extensoes) + '. Projeções: ' + (f.projecoes.length ? ls(f.projecoes) : 'sem C definido') + '. Confirmação: ' + f.confirmacao + '. Invalidação: ' + f.invalidacao + '. ' + (f.projecao_confirmada ? 'Projeção confirmada em ' + f.projecao_confirmada.data + ' (fechamento ' + fmt(f.projecao_confirmada.fechamento) + ').' : 'Projeção ainda não confirmada (nenhum fechamento além de B).');
  }

  /* ---------- pacote ---------- */
  function hash(s) {
    let h1 = 0x811c9dc5, h2 = 5381;
    for (let i = 0; i < s.length; i++) { const x = s.charCodeAt(i); h1 = Math.imul(h1 ^ x, 16777619) >>> 0; h2 = (Math.imul(h2, 33) + x) >>> 0; }
    return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
  }
  function pacote(candles, opt) {
    opt = opt || {};
    const v = candles && candles.barras ? candles : velas(candles, opt);
    const a = alvo(v, !!opt.usarParcial), b = a.usadas, ult = b[b.length - 1] || null, ultVal = !!ult;
    const ctx = { timeframe: v.timeframe, fonte: v.fonte, atualizado_em: v.atualizado_em, ativo: v.ativo };
    const ind = (r, extra) => Object.assign({ valor: r.valor, metodo: r.metodo || null, periodo: r.periodo || null }, ctx, { candle: r.candle || a.candle, data_referencia: r.data_referencia || (ult && ult.data) || null }, r.motivo ? { motivo: r.motivo } : {}, extra || {});
    const o = opt.usarParcial ? { usarParcial: true } : {};
    const obvR = obv(v, o), rv = rvol(v, o);
    const assinatura = ult ? 'ic1531-' + hash([v.ativo || '', v.timeframe, ult.t, ult.c].join('|')) : null;
    const pv = pivos(v, { k: 2, base: 'pavio' });
    return {
      versao: VERSAO, assinatura, ativo: v.ativo, timeframe: v.timeframe, fonte: v.fonte, atualizado_em: v.atualizado_em, mercado: v.mercado,
      parcial: v.parcial, candle_referencia: ult ? { data: ult.data, t: ult.t, fechamento: ult.c, candle: a.candle } : null,
      ultimo_preco: v.barras.length ? { valor: v.barras[v.barras.length - 1].c, data: v.barras[v.barras.length - 1].data, candle: v.parcial ? 'parcial' : 'fechado' } : null,
      barras: b.length,
      preco: ult ? ind({ valor: ult.c, metodo: 'fechamento da barra de referência', periodo: null }) : null,
      ifr: ind(rsiWilder(v, 14, o)),
      mm20: ind(sma(v, 20, o)), mm50: ind(sma(v, 50, o)), mm200: ind(sma(v, 200, o)),
      ema9: ind(ema(v, 9, o)), ema21: ind(ema(v, 21, o)),
      atr: ind(atrWilder(v, 14, o)), atr_simples: ind(atrSimples(v, 14, o)),
      volume: ind(volume(v, o), { negociado: volume(v, o).negociado, financeiro_estimado: volume(v, o).financeiro_estimado }),
      rvol: ind(rv, { numerador: rv.numerador, denominador: rv.denominador, janela: rv.janela, aviso: rv.aviso }),
      obv: ind(obvR, { ultimo: obvR.ultimo, inicio: obvR.inicio, barras: obvR.barras }),
      estrutura: Object.assign(estrutura(pv), { timeframe: v.timeframe, candle: a.candle }),
      tendencias: b.length >= 60 && eDiario(v.timeframe) ? tendencias(v, { agora: v.atualizado_em, ativo: v.ativo }) : null,
      fibonacci: fibonacci(v, pv, { timeframe: v.timeframe, dir: opt.dir }),
      fibonacci_conjuntos: fibonacciConjuntos(v, pv, { timeframe: v.timeframe, dir: opt.dir }),
      frescor: ultVal ? frescor({ dataReferencia: ult.data, agora: v.atualizado_em, mercado: v.mercado, parcial: false, origem: 'serie', ativo: v.ativo }) : null
    };
  }
  function texto(p) {
    if (!p || !p.candle_referencia) return '';
    const m = (x, d) => (x && ok(x.valor) ? fmt(x.valor, d == null ? 2 : d) : 'N/D');
    const cab = p.candle_referencia.data + ' (' + p.timeframe + (p.fonte ? ', fonte ' + p.fonte : '') + ', consultado em ' + p.atualizado_em + ')';
    const par = p.parcial ? ' Candle do dia parcial (' + p.ultimo_preco.data + ', último preço ' + fmt(p.ultimo_preco.valor) + '): indicadores abaixo calculados só com barras fechadas até ' + p.candle_referencia.data + '.' : '';
    return 'Base ' + cab + '.' + par + ' IFR14 ' + m(p.ifr) + ' (Wilder, 14 períodos, candle ' + p.ifr.candle + '); ATR14 ' + m(p.atr) + ' (Wilder); RVOL ' + m(p.rvol) + ' (volume de ' + (p.rvol.janela ? p.rvol.janela.n : 20) + ' barras anteriores como base; barra de referência ' + (p.rvol.data_referencia || 'N/D') + ', candle ' + p.rvol.candle + (p.rvol.numerador != null ? '; ' + fmt(p.rvol.numerador, 0) + ' ÷ ' + fmt(p.rvol.denominador, 0) : '') + '); OBV ' + m(p.obv, 0) + ' (acumulado desde ' + (p.obv.inicio || 'N/D') + '); volume ' + m(p.volume, 0) + ' negociado, financeiro estimado = volume × fechamento ' + (p.volume.financeiro_estimado != null ? fmt(p.volume.financeiro_estimado, 0) : 'N/D') + '. Assinatura da série ' + p.assinatura + '.';
  }

  /* ---------- validador de consistência ---------- */
  const TOL = { preco: 0.01, ifr: 0.05, media: 0.01, rvol: 0.01, volume: 0, obv: 0, fibonacci: 0.01, padrao: 0.01 };
  const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  function classe(nome) {
    const n = semAcento(nome);
    if (/^(preco|fechamento|close)/.test(n)) return 'preco';
    if (/^(ifr|rsi)/.test(n)) return 'ifr';
    if (/^(mm|sma|ema|media)/.test(n)) return 'media';
    if (/^rvol|volume relativo/.test(n)) return 'rvol';
    if (/^volume/.test(n)) return 'volume';
    if (/^obv/.test(n)) return 'obv';
    if (/^(fib|retracao|projecao|extensao)/.test(n)) return 'fibonacci';
    if (/^timeframe/.test(n)) return 'timeframe';
    if (/^data_ref|^data de ref/.test(n)) return 'data_referencia';
    return 'padrao';
  }
  function dentro(a, b, tol) {
    if (ok(a) && ok(b)) return Math.abs(a - b) <= tol + 1e-12 * Math.max(1, Math.abs(a), Math.abs(b));
    if (a && b && typeof a === 'object' && typeof b === 'object') {
      const ks = new Set([...Object.keys(a), ...Object.keys(b)]);
      for (const k of ks) if (!dentro(a[k], b[k], tol)) return false;
      return true;
    }
    return a === b;
  }
  const num = (x) => ok(x) || (x && typeof x === 'object');
  function validar(leituras, opt) {
    const tol = Object.assign({}, TOL, (opt && opt.tolerancias) || {});
    /* v1533: com { mercado, agora } a data de cada leitura vira SESSÃO (calendário de pregões) e o atraso é contado em pregões; sem isso vale a comparação textual de datas (v1531). */
    const cal = opt && opt.mercado ? calendario(opt.mercado, opt) : null, agoraV = opt && opt.agora !== undefined ? opt.agora : null;
    const sess = (l) => (cal ? cal.sessaoDe(l.referencia_instante || l.data_referencia) : String(l.data_referencia));
    const ultimaFechada = cal && agoraV !== null && opt.verificarFonte ? cal.ultimaSessaoFechada(agoraV) : null;
    const pl = (n) => n + (n === 1 ? ' pregão' : ' pregões');
    const atrasoTxt = (l, mx) => nome(l) + ' (' + l.data_referencia + (l.referencia_instante && l.referencia_instante !== l.data_referencia ? ', instante ' + l.referencia_instante : '') + (cal ? ', sessão ' + sess(l) + ': atrasado ' + pl(cal.pregoesEntre(sess(l), mx)) : '') + ')';
    const grupos = new Map();
    for (const l of Array.isArray(leituras) ? leituras : []) {
      if (!l || !l.indicador) continue;
      const chave = (l.ativo ? l.ativo + ' · ' : '') + l.indicador;
      if (!grupos.has(chave)) grupos.set(chave, []);
      grupos.get(chave).push(l);
    }
    const indicadores = {}, resumo = { 'CONFIRMADO': 0, 'DIVERGENTE': 0, 'NÃO VERIFICÁVEL': 0, 'DADO PARCIAL': 0, 'DADO DESATUALIZADO': 0 };
    const nome = (l) => l.modulo || 'módulo sem nome';
    const lista = (ls) => ls.map((l) => nome(l) + ' = ' + (typeof l.valor === 'object' ? JSON.stringify(l.valor) : l.valor)).join('; ');
    for (const [chave, ls] of grupos) {
      const cl = classe(ls[0].indicador), t = tol[chave] ?? tol[ls[0].indicador] ?? tol[cl] ?? tol.padrao;
      const modulos = new Set(ls.map(nome));
      let status, explicacao;
      if (modulos.size < 2) { status = 'NÃO VERIFICÁVEL'; explicacao = 'Só ' + (ls.length === 1 ? 'uma leitura' : 'um módulo') + ' (' + nome(ls[0]) + '): não há segunda fonte para conferir.'; }
      else if (cl === 'timeframe') {
        const vs = new Set(ls.map((l) => String(l.valor)));
        status = vs.size === 1 ? 'CONFIRMADO' : 'DIVERGENTE';
        explicacao = vs.size === 1 ? 'Todos os módulos usam o timeframe ' + [...vs][0] + '.' : 'Timeframes diferentes entre módulos: ' + lista(ls) + '.';
      } else if (cl === 'data_referencia') {
        const ss = ls.map((l) => (cal ? cal.sessaoDe(l.referencia_instante || l.valor) : String(l.valor))), mx = ss.slice().sort().pop(), velhos = ls.filter((l, i) => ss[i] < mx);
        const ate = ultimaFechada && mx < ultimaFechada ? ultimaFechada : null;
        status = velhos.length || ate ? 'DADO DESATUALIZADO' : 'CONFIRMADO';
        explicacao = velhos.length ? 'Sessão mais recente ' + mx + '; atrasados: ' + velhos.map((l) => atrasoTxt(Object.assign({}, l, { data_referencia: l.valor }), mx)).join('; ') + '.' + (ate ? ' Nenhuma fonte chegou à última sessão fechada (' + ate + '): falha de atualização da fonte.' : '')
          : ate ? 'Falha de atualização da fonte: todas referenciam ' + mx + ' e a última sessão fechada é ' + ate + ' (' + pl(cal.pregoesEntre(mx, ate)) + ' de atraso).'
          : 'Todos os módulos referenciam a sessão ' + mx + (cal && agoraV !== null && cal.eUtil(partesLocal(agoraMs(agoraV), cal.tz).data) === false ? ' (hoje não há pregão: última sessão disponível, dado atual)' : '') + '.';
      } else {
        const parc = ls.filter((l) => l.candle === 'parcial' || l.parcial === true), tfs = new Set(ls.map((l) => String(l.timeframe || '')));
        const datas = ls.filter((l) => l.data_referencia).map(sess), mx = datas.slice().sort().pop(), velhos = mx ? ls.filter((l) => l.data_referencia && sess(l) < mx) : [];
        const ate = ultimaFechada && mx && mx < ultimaFechada && !ls.some((l) => l.agregado) ? ultimaFechada : null; // barra semanal/mensal fechada é legitimamente mais antiga que a última sessão
        const valid = ls.filter((l) => num(l.valor));
        if (parc.length) { status = 'DADO PARCIAL'; explicacao = 'Leitura com candle parcial (' + lista(parc) + '): não comparável com leituras de candle fechado' + (parc.length < ls.length ? ' (' + lista(ls.filter((l) => !parc.includes(l))) + ')' : '') + '. Nenhum valor foi tomado como correto.'; }
        else if (tfs.size > 1) { status = 'NÃO VERIFICÁVEL'; explicacao = 'Timeframes diferentes (' + [...tfs].join(', ') + '): valores não são comparáveis. ' + lista(ls) + '.'; }
        else if (velhos.length || ate) { status = 'DADO DESATUALIZADO'; explicacao = velhos.length ? 'Sessão de referência mais recente é ' + mx + '; atrasados: ' + velhos.map((l) => atrasoTxt(l, mx)).join(', ') + '. A diferença de valores, se houver, vem da data e não foi tratada como divergência.' + (ate ? ' Nenhuma fonte chegou à última sessão fechada (' + ate + '): falha de atualização da fonte.' : '') : 'Falha de atualização da fonte: a sessão mais recente é ' + mx + ' e a última sessão fechada é ' + ate + ' (' + pl(cal.pregoesEntre(mx, ate)) + ' de atraso).'; }
        else if (valid.length < 2) { status = 'NÃO VERIFICÁVEL'; explicacao = 'Menos de duas leituras com valor numérico: ' + lista(ls) + '.'; }
        else if (valid.every((l) => dentro(l.valor, valid[0].valor, t))) { status = 'CONFIRMADO'; explicacao = valid.length + ' módulos concordam dentro da tolerância de ' + t + ': ' + lista(valid) + '.'; }
        else { status = 'DIVERGENTE'; explicacao = 'Valores diferentes além da tolerância de ' + t + ' (mesmo timeframe e data): ' + lista(valid) + '. Nenhum foi escolhido; é preciso conferir método e série de cada módulo.'; }
      }
      indicadores[chave] = { status, explicacao, tolerancia: t, leituras: ls };
      resumo[status]++;
    }
    return { indicadores, resumo, tudo_confirmado: Object.keys(indicadores).length > 0 && resumo['CONFIRMADO'] === Object.keys(indicadores).length };
  }

  return Object.freeze({ VERSAO, velas, rsiWilder, sma, ema, atrWilder, volume, rvol, obv, pivos, estrutura, agregar, tendencias, REGRA_TENDENCIA, fibonacci, fibonacciConjuntos, fibAncorasId, fibonacciTexto, atrSimples, calendario, frescor, hash, pacote, texto, validar, rsiSerie, _alvo: alvo });
});
