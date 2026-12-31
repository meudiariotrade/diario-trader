/* Lote de boot (4 módulos) · SHA256 16349cc940b7f35b26be19b415ad3872104d760f8ffb018f8ea6fd594e5b4cd8 */
/* === src/shared/indicadores-centrais-v1531.js === */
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
;
/* === src/shared/color-link.js === */
/* v867 — Link automático (estilo Bloomberg): tocar num ativo em qualquer tela abre o mesmo ativo em todos os painéis.
 * Sem botão de cor: um único grupo para o app inteiro. (v866 tinha grupos por cor.)
 * Tocar num ativo dentro de um painel atualiza só os painéis do mesmo grupo de cor.
 * Âmbar = grupo principal, ligado também ao "ativo em foco" da barra de contexto.
 * Nada vai para servidor: grupos e último ativo de cada grupo ficam no aparelho. */
;(function(w,d){
'use strict';
if(!d)return;
const GRUPOS=[['ambar','Âmbar'],['verde','Verde'],['azul','Azul'],['sem','Sem link']];
const KEY='dt-colorlink-v866',ULT='dt-colorlink-ultimo-v866';
const paineis=new Map();
const COR={ambar:'#F59E0B',verde:'#10B981',azul:'#3B82F6',sem:'transparent'};
const estilo=g=>'background:'+COR[g]+' !important;'+(g==='sem'?'border:1px dashed #64748B !important;':'');
const ler=k=>{try{return JSON.parse(localStorage.getItem(k)||'{}')||{}}catch{return {}}};
const gravar=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
let cfg=ler(KEY),ultimo=ler(ULT);
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=tk=>String(tk||'').trim().toUpperCase().replace(/\.SA$/,'').slice(0,20);
function registrar(id,{nome,aplicar,padrao='ambar'}={}){paineis.set(id,{nome:nome||id,aplicar,padrao})}
function grupo(){return 'ambar'}
function rotulo(g){return (GRUPOS.find(x=>x[0]===g)||GRUPOS[0])[1]}
function chip(){return ''}
function chipAntigo(id){const g=grupo(id),p=paineis.get(id);
 return '<button type="button" class="cl-chip cl-'+g+'" style="'+estilo(g)+'" data-cl-chip="'+E(id)+'" title="Link de cor: '+rotulo(g)+' — toque para trocar" aria-label="Link de cor de '+E(p?.nome||id)+': '+rotulo(g)+'. Toque para trocar."></button>'}
function atual(id){const g=grupo(id);return g==='sem'?'':(ultimo[g]||'')}
function publicar(origem,tk){
 const t=norm(tk);if(!t)return;const g=grupo(origem);if(g==='sem')return;
 ultimo[g]=t;gravar(ULT,ultimo);
 for(const [id,p] of paineis)if(id!==origem&&grupo(id)===g&&typeof p.aplicar==='function')try{p.aplicar(t,origem)}catch{}
 if(g==='ambar')try{w.DiarioBarraContexto?.definirFoco?.(t,'link-ambar')}catch{}
 d.dispatchEvent(new CustomEvent('diario:color-link',{detail:{grupo:g,ticker:t,origem}}));
}
function trocar(id){
 const i=GRUPOS.findIndex(x=>x[0]===grupo(id)),g=GRUPOS[(i+1)%GRUPOS.length][0];cfg[id]=g;gravar(KEY,cfg);
 d.querySelectorAll('[data-cl-chip="'+CSS.escape(id)+'"]').forEach(b=>{b.className='cl-chip cl-'+g;b.setAttribute('style',estilo(g));b.title='Link de cor: '+rotulo(g)+' — toque para trocar';b.setAttribute('aria-label','Link de cor: '+rotulo(g)+'. Toque para trocar.')});
 const tk=atual(id),p=paineis.get(id);if(tk&&p?.aplicar)try{p.aplicar(tk,'grupo')}catch{}
}
d.addEventListener('click',e=>{
 const c=e.target.closest?.('[data-cl-chip]');
 if(c){e.preventDefault();e.stopPropagation();trocar(c.dataset.clChip);return}
 const a=e.target.closest?.('[data-cl-tk],[data-tk],[data-ticker],[data-scr-detail],[data-tech-detail]');if(!a)return;
 const src=a.closest('[data-cl-src]');
 const tk=a.getAttribute('data-cl-tk')||a.getAttribute('data-tk')||a.getAttribute('data-ticker')||a.getAttribute('data-scr-detail')||a.getAttribute('data-tech-detail');
 // Depois do clique original (abre a ficha/detalhe do próprio painel), avisa os painéis do mesmo grupo.
 setTimeout(()=>publicar(src?src.dataset.clSrc:'app',tk),0);
},true);
const css=d.createElement('style');css.textContent=
'html body button.cl-chip{display:inline-block!important;flex:0 0 14px!important;width:14px!important;height:14px!important;min-width:14px!important;min-height:14px!important;padding:0!important;margin:0 8px 0 0!important;border-radius:3px!important;border:1px solid rgba(255,255,255,.35)!important;box-shadow:none!important;vertical-align:middle;cursor:pointer;position:relative}'+
'html body button.cl-chip::after{content:"";position:absolute;inset:-14px}'+
'html body button.cl-ambar{background:#F59E0B!important}html body button.cl-verde{background:#10B981!important}html body button.cl-azul{background:#3B82F6!important}html body button.cl-sem{background:transparent!important;border:1px dashed #64748B!important}'+
'.cl-head{display:flex!important;align-items:center;gap:0;min-width:0}';
d.head.appendChild(css);
w.DiarioColorLink=Object.freeze({registrar,grupo,chip,atual,publicar,trocar,GRUPOS});
})(typeof window!=='undefined'?window:globalThis,typeof document!=='undefined'?document:null);
;
/* === src/shared/ficha-ativo.js === */
/* v868 — Ficha do ativo (drill-down estilo Bloomberg).
 * Toque longo em qualquer ticker do app (ou botão "Ficha") abre um painel com: preço, sua posição,
 * suas operações naquele ativo, notícias ligadas, fundamentos do snapshot, agenda (último balanço e
 * proventos), vigia de preço e comparação lado a lado. Tudo lido de dados que o app já tem no aparelho;
 * a única consulta externa é a Cloudflare (preço mensal/proventos) e só quando a ficha abre. */
;(function(w,d){
'use strict';
if(!d)return;
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const N=(v,c=2)=>v==null||!Number.isFinite(+v)?'—':(+v).toLocaleString('pt-BR',{minimumFractionDigits:c,maximumFractionDigits:c});
const P=(v,c=1)=>v==null||!Number.isFinite(+v)?'—':N(v,c)+'%';
const norm=tk=>String(tk||'').trim().toUpperCase().replace(/\.SA$/,'').replace(/[^A-Z0-9.\-]/g,'').slice(0,12);
const ehBR=tk=>/^[A-Z]{4}\d{1,2}$/.test(tk);
const VIG='dt-vigia-v868',BASE='https://diario-screeners-quant.lucianosilva43567.workers.dev';
let aberto='',ctrl=null,comparar=[];
/* v1500: a ficha desenha num "host": a folha (#fa-sheet) ou o detalhe do ativo em Research › Rankings ([data-fa-host]). */
let host=null;
const $h=sel=>host?host.querySelector(sel):null;

/* ---------- dados ---------- */
// v1652: TRM.melhorPx já devolve o preço único (DiarioPreco) para ações; sem TRM, o próprio DiarioPreco; depois as Cotações.
function preco(tk){try{const q=w.TRM?.melhorPx?.(tk);if(q&&q.px>0)return q}catch{}try{const MO=/^[A-Z]{6}$/;if(!MO.test(norm(tk))){const q=w.DiarioPreco?.get?.(tk);if(q&&q.px>0)return q}}catch{}try{const d0=w.CQ?.d;if(d0){const k1=norm(tk),k2=k1.length===6&&MOEDA.test(k1)?k1.slice(0,3)+'/'+k1.slice(3):'';const hit=d0[tk]||d0[k1]||(k2&&d0[k2]);if(hit&&Number(hit.ult??hit.px)>0)return {px:Number(hit.ult??hit.px),d1:hit.var!=null?Number(hit.var):null,fonte:hit.fonte||'Cotações ao vivo'}}}catch{}return null}
async function snapshot(m){
 try{const db=await new Promise((ok,no)=>{const r=indexedDB.open('diario-screeners-publicos-v1',1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('snapshots'))r.result.createObjectStore('snapshots',{keyPath:'market'})};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
  const rec=await new Promise(ok=>{const q=db.transaction('snapshots','readonly').objectStore('snapshots').get(m);q.onsuccess=()=>ok(q.result);q.onerror=()=>ok(null)});db.close();
  return rec?.data?.universe_rows||rec?.data?.rows||[]}catch{return []}
}
async function fund(tk){const rows=await snapshot(ehBR(tk)?'BR':'US');return rows.find(r=>r.ticker===tk)||null}
function posicao(tk){try{return (w.pfCalc?.().pos||[]).find(p=>norm(p.tk)===tk)||null}catch{return null}}
function operacoes(tk){
 let L=[];try{L=(typeof S!=='undefined'&&Array.isArray(S.trades)?S.trades:[]).filter(t=>norm(t.ativo)===tk||norm(t.ativo).startsWith(tk.replace(/\d+$/,''))&&tk.length<=4)}catch{}
 return L.map(t=>{let c=null;try{c=typeof calc==='function'?calc(t):null}catch{}return {t,res:c?.res??null}})
  .sort((a,b)=>String(b.t.dtx||b.t.dt||'').localeCompare(String(a.t.dtx||a.t.dt||'')));
}
/* v1266 — Técnico e entre mercados: candles diários pela Cloudflare (cache e auditoria do módulo Técnico),
 * cálculo no motor central (evidencias-engine). Só roda quando a ficha abre. */
async function tecnico(tk,sig){
 const T=w.DiarioTecnico,EV=w.DiarioEvidenciasEngine;
 if(!T?.candles||!EV?.resumoSuporte)return {erro:'Módulo técnico ainda carregando; feche e abra a ficha de novo.'};
 const br=ehBR(tk);let loc;
 const clTk=classe(tk);if(clTk==='moeda'||clTk==='cripto'||clTk==='indice'){try{loc=(await pubCandles(tk,'1d',sig))?.candles}catch{loc=null}}if(!Array.isArray(loc)||!loc.length){try{loc=(await T.candles({ticker:tk,market:br?'BR':'US'},'1d',sig))?.candles}catch(e){try{loc=(await pubCandles(tk,'1d',sig))?.candles}catch{return {erro:'Histórico diário indisponível agora ('+String(e?.message||e).slice(0,90)+').'}}}}
 if(!Array.isArray(loc)||!loc.length)return {erro:'Histórico diário indisponível agora.'};
 const ult=loc.at(-1),ant=loc.at(-2),cl=x=>Array.isArray(x)?+x[4]:+x?.c,tt=x=>Array.isArray(x)?+x[0]:+x?.t;
 const fech={px:cl(ult),d1:ant&&cl(ant)>0?(cl(ult)/cl(ant)-1)*100:null,t:tt(ult)};
 const sup=EV.resumoSuporte(loc,tk);let cross=null;
 const par=br&&EV.PARES_ADR?.[tk];
 if(par){
  const us=t=>T.candles({ticker:t,market:'US'},'1d',sig).then(x=>x?.candles).catch(()=>null);
  const [adr,...fat]=await Promise.all([us(par.adr),...par.fatores.map(us)]);
  try{cross=adr?EV.analyzeCrossMarket({local:loc,adr,ticker:tk,adrTicker:par.adr,fatorNome:par.fatorNome,fatores:par.fatores.map((t,i)=>({ticker:t,candles:fat[i]})).filter(f=>f.candles)})
   :{valido:false,motivo:'Histórico da ADR '+par.adr+' indisponível agora.'}}catch(e){cross={valido:false,motivo:String(e?.message||e).slice(0,120)}}
 }
 let conf=null;
 if(!br&&EV.analyzeConfluencia){
  const st=EV.SETOR_EUA?.[tk],etf=st?.etf||'SPY';
  if(etf!==tk){
   const us=t=>T.candles({ticker:t,market:'US'},'1d',sig).then(x=>x?.candles).catch(()=>null);
   const [pc,spy]=await Promise.all([us(etf),etf!=='SPY'?us('SPY'):Promise.resolve(null)]);
   try{conf=pc?EV.analyzeConfluencia({alvo:loc,par:pc,ticker:tk,parTicker:etf,parNome:st?.nome||'S&P 500 (SPY)',fatores:spy?[{ticker:'SPY',candles:spy}]:[],fatoresNome:spy?'SPY (mercado americano)':'',
    escala:st?'':'Sem setor mapeado para '+tk+'; comparação com o mercado (SPY).'}):{valido:false,motivo:'Histórico de '+etf+' indisponível agora.'}}catch(e){conf={valido:false,motivo:String(e?.message||e).slice(0,120)}}
  }
 }
 return {fech,sup,cross,conf,niveis:EV.resumoNiveis?.(loc,tk)||null};
}
function dataDe(t){if(!Number.isFinite(t))return '';const ms=t<1e12?t*1000:t;return new Date(ms).toLocaleDateString('pt-BR')}
function tecHtml(tk,x){
 if(!x||x.erro)return '<p class="fa-mut">'+E(x?.erro||'Indisponível.')+'</p>';
 const s=x.sup,mo=ehBR(tk)?'R$ ':'US$ ';
 const est=!s?.valido?'<p class="fa-mut">Histórico curto demais para medir suporte (mínimo 60 pregões).</p>':
  '<div class="fa-grid"><div class="fa-kv"><span>Estado</span><b class="'+(s.emSuporte?'fa-pos':'')+'">'+(s.emSuporte?'No suporte':'Fora do suporte')+'</b></div>'+
  '<div class="fa-kv"><span>Suporte · toques</span><b>'+(s.nivel!=null?mo+N(s.nivel)+' · '+s.testes+'x':'—')+'</b></div>'+
  '<div class="fa-kv"><span>Distância</span><b>'+(s.distAtr!=null?N(s.distAtr,2)+' ATR':'—')+'</b></div>'+
  '<div class="fa-kv"><span>Variação 20 pregões</span><b class="'+((s.ret20Pct||0)>=0?'fa-pos':'fa-neg')+'">'+P(s.ret20Pct,1)+'</b></div></div>'+
  '<p class="fa-mut">Suporte = fundo com 2+ toques (até 0,5 ATR) nos últimos 250 pregões; "no suporte" = até 1 ATR acima. Fechamento de '+E(dataDe(x.fech?.t))+'.</p>';
 const cr=x.cross?(w.DiarioEvidenciasEngine?.renderCrossMarketHtml?.(x.cross)||''):'';
 /* Com ADR válida, a tabela entre mercados já traz a linha da B3 (mesmas datas de NY); não repetir números calculados em outra base. */
 const nv=x.niveis?.valido?niveisHtml(x.niveis,{moeda:mo.trim(),un:'moeda'})+'<p class="fa-mut">Fechamento de '+E(dataDe(x.fech?.t))+'.</p>':est;
 const cf=x.conf?(w.DiarioEvidenciasEngine?.renderConfluenciaHtml?.(x.conf)||''):'';
 return (x.cross?.valido?'':nv)+cr+cf+(!x.cross&&ehBR(tk)?'<p class="fa-mut">Sem ADR mapeada para '+E(tk)+'; a confirmação entre mercados cobre VALE3, PETR3/4, ITUB4, BBDC4, GGBR4, CSNA3, SUZB3 e ABEV3.</p>':'');
}
function pxFechado(f){return '<b>'+N(f.px)+'</b><small><span class="fa-badge">FECHADO</span> '+(f.d1!=null?'<span class="'+(f.d1>=0?'fa-pos':'fa-neg')+'">'+P(f.d1,2)+'</span> · ':'')+E(dataDe(f.t))+'</small>'}
/* ---------- v1267 — futuros e CFDs: WIN, IND, WDO, DOL, USTEC, XAU ---------- */
const PUB='https://diario-trader.lucianosilva43567.workers.dev',SYNC='https://diario-sync.lucianosilva43567.workers.dev';
const FUT=Object.freeze({
 WIN:{nome:'Mini Índice (B3)',ativo:'WINFUT',ponto:0.2,moeda:'R$',lote:1,profit:true,ref:'Ibovespa à vista'},
 IND:{nome:'Índice cheio (B3)',ativo:'INDFUT',ponto:1,moeda:'R$',lote:1,profit:true,ref:'Ibovespa à vista'},
 WDO:{nome:'Mini Dólar (B3)',ativo:'WDOFUT',ponto:10,moeda:'R$',lote:1,profit:true,ref:'dólar à vista × 1000'},
 DOL:{nome:'Dólar cheio (B3)',ativo:'DOLFUT',ponto:50,moeda:'R$',lote:1,profit:true,ref:'dólar à vista × 1000'},
 USTEC:{nome:'Nasdaq 100 (USTEC)',ativo:'USTEC',ponto:1,moeda:'US$',lote:0.01,profit:false,ref:'futuro do Nasdaq (NQ)'},
 XAUUSD:{nome:'Ouro (XAU/USD)',ativo:'XAUUSD',ponto:100,moeda:'US$',lote:0.01,profit:false,ref:'futuro do ouro (GC)'}
});
/* v1268 — par e fatores da confirmação entre mercados de cada futuro (diário, Cloudflare com cache de borda). */
const CONF=Object.freeze({
 WIN:{par:'US500',parNome:'S&P 500 futuro (ES)',fat:[['EWZ']],fatNome:'EWZ (Brasil negociado em NY)'},
 IND:{par:'US500',parNome:'S&P 500 futuro (ES)',fat:[['EWZ']],fatNome:'EWZ (Brasil negociado em NY)'},
 WDO:{par:'DXY',parNome:'índice do dólar (DXY)',fat:[['CEW',1]],fatNome:'CEW (moedas emergentes; inverso ao dólar)'},
 DOL:{par:'DXY',parNome:'índice do dólar (DXY)',fat:[['CEW',1]],fatNome:'CEW (moedas emergentes; inverso ao dólar)'},
 USTEC:{par:'US500',parNome:'S&P 500 futuro (ES)',fat:[['NVDA'],['MSFT'],['AAPL']],fatNome:'NVDA, MSFT e AAPL (maiores pesos do Nasdaq)'},
 XAUUSD:{par:'DXY',parNome:'índice do dólar (DXY)',inv:1,fat:[['TIP'],['SLV']],fatNome:'TIP (sobe quando o juro real americano cai) e SLV (prata)'}
});
async function confFut(sig){
 const x=fx,F=FUT[x.key],C=CONF[x.key],EV=w.DiarioEvidenciasEngine;
 const box=$h('[data-fa-confin]');if(!box||!C||!EV?.analyzeConfluencia)return;
 try{
  const ld=a=>pubCandles(a,'1d',sig).then(v=>v.candles).catch(()=>null);
  const [al,pr,...fs]=await Promise.all([ld(F.ativo),ld(C.par),...C.fat.map(f=>ld(f[0]))]);
  if(sig.aborted||fx!==x)return;
  if(!al||!pr){box.innerHTML='<p class="fa-mut">Histórico diário indisponível agora.</p>';return}
  const r=EV.analyzeConfluencia({alvo:al,par:pr,ticker:x.key,parTicker:C.par,parNome:C.parNome,parInverso:!!C.inv,fatoresNome:C.fatNome,
   fatores:C.fat.map((f,i)=>({ticker:f[0],candles:fs[i],inverso:!!f[1]})).filter(f=>f.candles),
   escala:F.profit?x.key+' no diário usa a referência pública ('+F.ref+'), não o contrato; os níveis do contrato aparecem no técnico de 15 min com a ponte ligada.':'Diário do '+F.ref+'.'});
  box.innerHTML=EV.renderConfluenciaHtml(r);guardarCtx(x.key,r);
 }catch(e){if(!sig.aborted)box.innerHTML='<p class="fa-mut">'+E(String(e?.message||e).slice(0,120))+'</p>'}
}
/* v1302 — preço justo do WIN/IND por cash and carry: Ibov à vista (conta da B3) × (1 + DI até o vencimento)^(du/252). */
async function justoFut(sig){
 const x=fx,box=$h('[data-fa-justoin]');if(!box)return;
 const PJ=w.DiarioPrecoJusto,IB=w.DiarioIndicesB3;
 if(!PJ||!IB?.nivelIbov||!w.DiarioPublico?.get){box.innerHTML='<p class="fa-mut">Cálculo do preço justo indisponível nesta versão.</p>';return}
 try{
  const hoje=new Date(Date.now()-3*3600e3).toISOString().slice(0,10); /* data em Brasília */
  const ini=PJ.pregaoB3(hoje)?hoje:(w.DiarioSessoes?.adjacent?.('B3',hoje,1)||hoje);
  const ct=PJ.contratoVigente(hoje);if(!ct)throw new Error('vencimento fora do calendário');
  const [ib,ju]=await Promise.all([IB.nivelIbov(sig),w.DiarioPublico.get('/v1/juros',{signal:sig,ttl:600000})]);
  if(sig.aborted||fx!==x)return;
  if(!ib)throw new Error('sem cotações do Ibovespa agora');
  const du=PJ.duEntre(ini,ct.vencimento),tx=PJ.taxaDI(ju?.curva,du);
  if(!tx)throw new Error('curva de DI indisponível agora');
  const q=precoFut(x.tk,x.key),r=PJ.calcular({spot:ib.nivel,taxa:tx.taxa,du,futuro:q?.px});
  if(!r)throw new Error('dados incompletos');
  const sg=v=>(v>0?'+':v<0?'−':'')+N(Math.abs(v),0),cl=v=>v>0?'fa-pos':v<0?'fa-neg':'';
  const hIb=ib.at?new Date(ib.at).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'}):'';
  const tFut=q?.ts?+new Date(q.ts):null,desc=tFut&&ib.at&&Math.abs(tFut-ib.at)>20*60e3;
  const kv=(k,v,c='')=>'<div class="fa-kv"><span>'+E(k)+'</span><b class="'+c+'">'+v+'</b></div>';
  box.innerHTML='<div class="fa-grid fa-justo">'+
   kv('Preço justo '+ct.codigo,N(r.justo,0)+' <small>(≈ '+N(PJ.arred5(r.justo),0)+')</small>')+
   kv('Ibovespa à vista (conta da B3)',N(ib.nivel,0)+' <small>'+E(ib.rotulo||'')+(hIb?' · '+E(hIb):'')+'</small>')+
   kv('DI até o vencimento',N(tx.taxa,2)+'% a.a. <small>'+E(tx.metodo)+'</small>')+
   kv('Dias úteis até '+ct.vencimento.slice(8,10)+'/'+ct.vencimento.slice(5,7),String(du))+
   kv('Carrego (justo − à vista)',sg(r.carrego)+' pts')+
   (r.futuro?kv(x.key+' agora',N(r.futuro,0))+kv('Contrato × justo','<span class="'+cl(r.difJusto)+'">'+sg(r.difJusto)+' pts ('+(r.difJustoPct>0?'+':r.difJustoPct<0?'−':'')+N(Math.abs(r.difJustoPct),2)+'%)</span>')+
    kv('Juro implícito no contrato',r.taxaImplicita!=null?N(r.taxaImplicita,2)+'% a.a.':'—'):'')+
   '</div>'+
   (r.futuro?(desc?'<p class="fa-mut fa-av">Preços de momentos diferentes ('+x.key+' e Ibovespa com mais de 20 min de distância): a diferença contra o justo não vale como sinal.</p>':
    '<p class="fa-mut">Contrato '+(r.difJusto>=0?'acima':'abaixo')+' do justo em '+N(Math.abs(r.difJusto),0)+' pts: o mercado paga '+(r.taxaImplicita!=null?N(r.taxaImplicita,2)+'% a.a.':'—')+' de juro implícito contra '+N(tx.taxa,2)+'% do DI.</p>'):
    '<p class="fa-mut">Sem o preço do contrato agora (a ponte do Profit envia o '+E(x.key)+'): mostrando só o justo.</p>')+
   (ib.cobertura<99.5?'<p class="fa-mut fa-av">Ibovespa calculado com '+N(ib.cobertura,1)+'% da carteira cotada; sem cotação: '+E(ib.sem.join(', '))+'.</p>':'')+
   '<p class="fa-mut">Justo = à vista × (1 + DI)^(du/252), sem descontar os proventos previstos até o vencimento. DI: curva '+E((tx.vertices||[]).join(' → '))+' do Worker (B3, com atraso). Vencimento: quarta mais próxima do dia 15.</p>';
 }catch(e){if(!sig.aborted)box.innerHTML='<p class="fa-mut">Não deu para calcular agora ('+E(String(e?.message||e).slice(0,100))+').</p>'}
}
/* v1270 — contexto de mercado para gravar junto da operação (só o essencial; vai para o diário sincronizado). */
const CTX='dt-ctx-mercado-v1270';
function sinalDe(r){
 if(!r?.valido)return null;
 if(r.tipo==='confluencia')return {sinal:r.sinal,leitura:r.leitura,par:r.parNome||r.parTicker};
 const s=r.b3?.emSuporte&&r.ny?.emSuporte?'suporte_confirmado':r.b3?.emSuporte?'suporte_sozinho':'neutro';
 return {sinal:s,leitura:r.leitura,par:r.adrTicker};
}
function guardarCtx(tk,r){const s=sinalDe(r);if(!s)return;try{const m=JSON.parse(localStorage.getItem(CTX)||'{}')||{};m[tk]={em:Date.now(),sinal:s.sinal,par:String(s.par||'').slice(0,40)};
 for(const k of Object.keys(m))if(Date.now()-m[k].em>24*3600e3)delete m[k];localStorage.setItem(CTX,JSON.stringify(m))}catch{}}
function ctxRecente(tk,maxMs=6*3600e3){try{const m=JSON.parse(localStorage.getItem(CTX)||'{}')||{},c=m[tk];return c&&Date.now()-c.em<=maxMs?c:null}catch{return null}}
/* v1269 — confluência de um ativo sem abrir a ficha (para o alerta do Início). Mesmo motor e mesmas fontes. */
async function confluenciaDe(tk,sig){
 const t=norm(tk),fk=futDe(t),EV=w.DiarioEvidenciasEngine;
 if(fk){
  const F=FUT[fk],C=CONF[fk];if(!C||!EV?.analyzeConfluencia)return null;
  const ld=a=>pubCandles(a,'1d',sig).then(v=>v.candles).catch(()=>null);
  const [al,pr,...fs]=await Promise.all([ld(F.ativo),ld(C.par),...C.fat.map(f=>ld(f[0]))]);
  if(!al||!pr)return null;
  const r=EV.analyzeConfluencia({alvo:al,par:pr,ticker:fk,parTicker:C.par,parNome:C.parNome,parInverso:!!C.inv,fatores:C.fat.map((f,i)=>({ticker:f[0],candles:fs[i],inverso:!!f[1]})).filter(f=>f.candles)});
  guardarCtx(fk,r);return r;
 }
 const x=await tecnico(t,sig);
 const r=x?.cross?.valido?x.cross:x?.conf?.valido?x.conf:null;if(r)guardarCtx(t,r);return r;
}
function futDe(tk){const t=String(tk||'').toUpperCase();
 if(/^WIN/.test(t))return 'WIN';if(/^IND[A-Z]?\d|^INDFUT/.test(t))return 'IND';if(/^WDO/.test(t))return 'WDO';if(/^DOL[A-Z]?\d|^DOLFUT/.test(t))return 'DOL';
 if(/^(USTEC|NAS100|US100|NQ[A-Z]?\d*$)/.test(t))return 'USTEC';if(/^(XAU|GOLD$|OURO$)/.test(t))return 'XAUUSD';return null}
/* v1501: o que não é ação nem FII (futuros e CFDs, índices, moedas, cripto). A ficha única usa isto para escolher as
 * sub-abas certas no detalhe do Rankings (sem fundamentos, dividendos nem Caixa real). null = ação/FII/ETF/BDR. */
const FUT_B3=/^(WIN|IND|WDO|DOL|WSP|ISP|BGI|CCM|ICF|SJC|SFI|ETN|BIT|WBT|ETR|DI1|DAP|DDI|FRC)([FGHJKMNQUVXZ]\d{2}|FUT|\d)$/;
const FUT_CME=/^(ES|NQ|YM|RTY|CL|GC|SI|HG|NG|ZB|ZN|ZC|ZS|ZW|6E|6J|6B|BTC|ETH|MES|MNQ|MYM|MGC)\d$/;
const CFD=/^(US500|US30|US100|NAS100|SPX500|USTEC|GER40|DE40|UK100|FRA40|EU50|JP225|HK50|AUS200|XAUUSD|XAGUSD|USOIL|UKOIL|BRENT|WTI|NGAS)$/;
const INDICE=/^(IBOV|BVSP|IBXX|IBXL|IBRA|IFIX|IFIL|SMLL|IDIV|IMOB|ICON|IFNC|IEEX|INDX|UTIL|IMAT|BDRX|IVBX|ISEE|MLCX|IGCX|ITAG|IGNM|SPX|GSPC|NDX|IXIC|DJI|RUT|VIX|DAX|GDAXI|FTSE|UKX|N225|NI225|HSI|SX5E|CAC40)$/;
const MOEDA_C='USD|EUR|BRL|GBP|JPY|CHF|CAD|AUD|NZD|CNY|CNH|MXN|ARS|CLP|COP|ZAR|TRY|NOK|SEK|SGD|XAU|HKD|INR|KRW';
const MOEDA=new RegExp('^(DXY|(?:'+MOEDA_C+')[-.]?(?:'+MOEDA_C+'))$');
/* Só o código puro das maiores (as mesmas que o Rankings já tratava como não ação); as outras com o par (SOLUSDT, LINK-USD). */
const CRIPTO=/^((BTC|ETH|SOL|XRP|BNB|ADA|DOGE)|(BTC|ETH|SOL|XRP|BNB|ADA|DOGE|LTC|AVAX|DOT|LINK|MATIC|POL|TRX|SHIB|TON|BCH|XLM|ATOM|UNI|USDT|USDC)[-.]?(USD|USDT|USDC|BRL|EUR))$/;
function classe(tk){const t=norm(tk);if(!t)return null;
 if(futDe(t)||/^(IND|DOL)$/.test(t)||FUT_B3.test(t)||FUT_CME.test(t)||CFD.test(t))return 'futuro';
 if(INDICE.test(t))return 'indice';if(MOEDA.test(t))return 'moeda';if(CRIPTO.test(t))return 'cripto';return null}
const CFG='dt-ficha-posicao-v1267';
const cfgLer=()=>{try{return JSON.parse(localStorage.getItem(CFG)||'{}')||{}}catch{return {}}};
const cfgSalvar=v=>{try{localStorage.setItem(CFG,JSON.stringify(v))}catch{}};
function riscoPadrao(moeda){const c=cfgLer();const k=moeda==='US$'?'riscoUsd':'riscoBrl';if(c[k]>0)return c[k];
 if(moeda==='R$'){try{const cap=w.DiarioRisco?.hoje?.()?.capital;if(cap>0)return Math.round(cap*0.01)}catch{}return 100}return 50}
function contratoCfg(key){const F=FUT[key],c=cfgLer()[key]||{};return {ponto:c.ponto>0?c.ponto:F?.ponto??1,lote:c.lote>0?c.lote:F?.lote??1}}
const memo=new Map();
function limpaCandles(c){const out=(c||[]).filter(x=>Array.isArray(x)&&x.length>=5&&[1,2,3,4].every(k=>Number.isFinite(+x[k])&&+x[k]>0));
 const u=out.at(-1);if(u&&+u[1]===+u[2]&&+u[2]===+u[3]&&+u[3]===+u[4]&&!(+u[5]>0))out.pop();return out}
async function pubCandles(ativo,tf,sig){
 const k='p|'+ativo+'|'+tf,h=memo.get(k),ttl=tf==='1d'?1800e3:300e3;if(h&&Date.now()-h.ts<ttl)return h.v;
 const r=await fetch(PUB+'/v1/candles?ativo='+encodeURIComponent(ativo)+'&intervalo='+encodeURIComponent(tf),{signal:sig});
 const j=await r.json().catch(()=>({}));if(!r.ok||!Array.isArray(j.candles))throw Error(j.error||'HTTP '+r.status);
 const v={candles:limpaCandles(j.candles),proxy:!!j.proxy,nota:String(j.nota||''),fonte:'Yahoo Finance · '+(j.simbolo||ativo)};memo.set(k,{ts:Date.now(),v});return v;
}
/* Candles reais do contrato (1 min do Profit, gravados pela ponte no D1 privado), agrupados em 15 min.
 * Só quando a ficha abre ou você troca o tempo gráfico; 7 dias, no máximo 4 páginas. */
async function profitCandles(nomes,sig){
 try{if(typeof tok==='function')await tok()}catch{}
 const at=typeof SESS!=='undefined'&&SESS?SESS.at:null;if(!at)return null;
 const desde=Math.floor(Date.now()/1000)-7*86400;
 for(const nome of nomes){
  const k='f|'+nome,h=memo.get(k);if(h&&Date.now()-h.ts<300e3)return h.v;
  const rows=[];
  for(let off=0;off<4000;off+=1000){
   const q=new URLSearchParams({ticker:nome,from:String(desde),limit:'1000',offset:String(off)});
   const r=await fetch(SYNC+'/v1/profit-candles?'+q,{headers:{Authorization:'Bearer '+at,Accept:'application/json'},credentials:'omit',cache:'no-store',signal:sig});
   if(!r.ok)return null;const p=await r.json().catch(()=>({}));const L=Array.isArray(p.candles)?p.candles:[];rows.push(...L);if(L.length<1000)break;
  }
  const b=new Map();
  for(const x of rows){const t=Math.floor(+x.t/900)*900,g=b.get(t);if(!g)b.set(t,[t,+x.o,+x.h,+x.l,+x.c,+x.v||0]);else{g[2]=Math.max(g[2],+x.h);g[3]=Math.min(g[3],+x.l);g[4]=+x.c;g[5]+=+x.v||0}}
  const c=limpaCandles([...b.values()].sort((a,z)=>a[0]-z[0]));if(c.length<60)continue;
  const v={candles:c,proxy:false,nota:'',fonte:'Profit · '+nome+' (contrato real, via ponte)'};memo.set(k,{ts:Date.now(),v});return v;
 }
 return null;
}
function precoFut(tk,key){for(const t of [tk,FUT[key].ativo,key]){const q=preco(t);if(q)return q}return null}
const TFS=[['15m','15 min'],['60m','60 min'],['1d','Diário']];
let fx=null; /* estado da ficha de futuro aberta: {tk,key,tf,lado,niveis,src,base} */
async function tecFut(sig){
 const x=fx,F=FUT[x.key],EV=w.DiarioEvidenciasEngine;
 const box=$h('[data-fa-tecin]');if(!box)return;
 box.innerHTML='<p class="fa-mut">Calculando '+E(TFS.find(t=>t[0]===x.tf)?.[1]||x.tf)+'…</p>';
 let src=null;
 try{if(F.profit&&x.tf==='15m')src=await profitCandles([F.ativo,x.key],sig);if(!src)src=await pubCandles(F.ativo,x.tf,sig)}
 catch(e){if(sig.aborted)return;box.innerHTML='<p class="fa-mut">Histórico indisponível agora ('+E(String(e?.message||e).slice(0,90))+').</p>';return}
 if(sig.aborted||fx!==x)return;
 const n=EV?.resumoNiveis?.(src.candles,x.key);x.src=src;
 /* Referência (não é o contrato): níveis deslocados pela diferença atual entre o contrato e a referência, se houver cotação do contrato. */
 const q=precoFut(x.tk,x.key);x.base=src.proxy&&q&&n?.valido?q.px-n.preco:null;
 x.niveis=n?.valido&&x.base!=null?{...n,preco:n.preco+x.base,suporte:n.suporte&&{...n.suporte,nivel:n.suporte.nivel+x.base},resistencia:n.resistencia&&{...n.resistencia,nivel:n.resistencia.nivel+x.base}}:n;
 box.innerHTML=niveisHtml(x.niveis,{moeda:F.moeda,un:'pts',src,base:x.base,ref:F.ref,tf:x.tf});
 const px=$h('[data-fa-px]');
 if(px&&!q&&n?.valido)px.innerHTML='<b>'+N(n.preco)+'</b><small><span class="fa-badge">'+(src.proxy?'REFERÊNCIA':idadeMs(n.t)<3*3600e3?'COM ATRASO':'FECHADO')+'</span> '+E(src.proxy?F.ref:x.tf==='1d'?dataDe(n.t):dataHora(n.t))+'</small>';
 posRender();
}
function idadeMs(t){const ms=+t<1e12?+t*1000:+t;return Date.now()-ms}
function dataHora(t){if(!Number.isFinite(+t))return '';const ms=+t<1e12?+t*1000:+t;return new Date(ms).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}
function niveisHtml(n,o){
 if(!n?.valido)return '<p class="fa-mut">Histórico curto demais para medir níveis (mínimo 60 candles; vieram '+(n?.barras??0)+').</p>';
 const v=x=>o.un==='pts'?N(x,x>=1000?0:2)+' pts':o.moeda+' '+N(x);
 const kv=(l,h,c='')=>'<div class="fa-kv"><span>'+E(l)+'</span><b class="'+c+'">'+h+'</b></div>';
 return '<div class="fa-grid">'+
  kv('Último',o.un==='pts'?N(n.preco,n.preco>=1000?0:2):o.moeda+' '+N(n.preco))+kv('ATR 14',n.atr!=null?v(n.atr):'—')+
  kv('Suporte · toques',n.suporte?v(n.suporte.nivel)+' · '+n.suporte.testes+'x':'—',n.suporte?.perto?'fa-pos':'')+kv('Distância',n.suporte?N(n.suporte.distAtr,2)+' ATR':'—')+
  kv('Resistência · toques',n.resistencia?v(n.resistencia.nivel)+' · '+n.resistencia.testes+'x':'—',n.resistencia?.perto?'fa-neg':'')+kv('Distância',n.resistencia?N(n.resistencia.distAtr,2)+' ATR':'—')+
  kv('Variação 20 candles',P(n.ret20Pct,1),(n.ret20Pct||0)>=0?'fa-pos':'fa-neg')+kv('Candles',String(n.barras))+'</div>'+
  (o.src?'<p class="fa-mut">Fonte: '+E(o.src.fonte)+'. '+(o.src.proxy?'<b>Referência, não é o contrato</b> ('+E(o.ref)+')'+(o.base!=null?'; níveis somados à diferença atual de '+N(o.base,0)+' pts entre o contrato e a referência.':'; sem cotação do contrato agora, os níveis estão na escala da referência.'):'')+'</p>':'')+
  '<p class="fa-mut">Suporte/resistência = fundo/topo com 2+ toques (até 0,5 ATR) nos últimos 250 candles; verde/vermelho = preço a até 1 ATR do nível.</p>';
}
/* Posição pelo risco (ações e futuros). Cálculo no motor central; aqui só entrada de dados e desenho. */
let posLado='compra';
function posCtx(){
 if(fx)return {n:fx.niveis,moeda:FUT[fx.key].moeda,cfg:contratoCfg(fx.key),key:fx.key,un:'contrato'};
 const t=aberto;return {n:posNiveis,moeda:ehBR(t)?'R$':'US$',cfg:{ponto:1,lote:1},key:null,un:'ação'};
}
let posNiveis=null;
function posRender(){
 const box=$h('[data-fa-posin]');if(!box)return;
 const c=posCtx(),EV=w.DiarioEvidenciasEngine;
 if(!c.n?.valido){box.innerHTML='<p class="fa-mut">Aguardando os níveis do técnico.</p>';return}
 const risco=riscoPadrao(c.moeda);
 const pl=EV?.planoPosicao?.({niveis:c.n,lado:posLado,risco,valorPonto:c.cfg.ponto,lote:c.cfg.lote});
 const nf=x=>N(x,x>=1000?0:2);
 let lim='';try{const h=w.DiarioRisco?.hoje?.();if(c.moeda==='R$'&&h?.disponivel>0&&pl?.riscoReal>0)lim='<div class="fa-kv"><span>Do limite do dia</span><b>'+P(pl.riscoReal/h.disponivel*100,0)+'</b></div>'}catch{}
 box.innerHTML='<div class="fa-seg" role="tablist" aria-label="Lado"><button type="button" role="tab" data-fa-lado="compra" aria-selected="'+(posLado==='compra')+'">Compra</button><button type="button" role="tab" data-fa-lado="venda" aria-selected="'+(posLado==='venda')+'">Venda</button></div>'+
  '<div class="fa-vig"><label>Risco por operação ('+c.moeda+')<input type="number" inputmode="decimal" step="any" min="0" data-fa-pos="risco" value="'+risco+'"></label>'+
  (c.key?'<label>Valor do ponto por '+(c.cfg.lote<1?'lote':'contrato')+' ('+c.moeda+')<input type="number" inputmode="decimal" step="any" min="0" data-fa-pos="ponto" value="'+c.cfg.ponto+'"></label><label>Lote mínimo<input type="number" inputmode="decimal" step="any" min="0" data-fa-pos="lote" value="'+c.cfg.lote+'"></label>':'')+'</div>'+
  (!pl?.valido?'<p class="fa-mut">'+E(pl?.motivo||'Indisponível.')+'</p>':
  '<div class="fa-grid">'+
   '<div class="fa-kv"><span>Entrada (último)</span><b>'+nf(pl.entrada)+'</b></div><div class="fa-kv"><span>Stop</span><b class="fa-neg">'+nf(pl.stop)+'</b></div>'+
   '<div class="fa-kv"><span>Distância do stop</span><b>'+nf(pl.distancia)+' · '+N(pl.distAtr,2)+' ATR</b></div><div class="fa-kv"><span>Risco por '+(c.key?(c.cfg.lote<1?'lote':'contrato'):'ação')+'</span><b>'+c.moeda+' '+N(pl.riscoPorUnidade)+'</b></div>'+
   '<div class="fa-kv"><span>'+(c.key?(c.cfg.lote<1?'Lotes':'Contratos'):'Ações')+'</span><b>'+N(pl.unidades,c.cfg.lote<1?2:0)+'</b></div><div class="fa-kv"><span>Risco real</span><b>'+c.moeda+' '+N(pl.riscoReal)+'</b></div>'+
   '<div class="fa-kv"><span>Alvo (próximo nível)</span><b>'+(pl.alvo!=null?nf(pl.alvo):'—')+'</b></div><div class="fa-kv"><span>Retorno ÷ risco</span><b>'+(pl.rr!=null?N(pl.rr,2)+'x':'—')+'</b></div>'+lim+'</div>'+
   (pl.rr!=null&&pl.rr<1?'<p class="fa-mut"><b>O alvo está mais perto que o stop ('+N(pl.rr,2)+'x): a conta não fecha a favor.</b></p>':'')+
   (pl.unidades<=0?'<p class="fa-mut"><b>O risco por operação não cobre 1 '+(c.key?(c.cfg.lote<1?'lote mínimo':'contrato'):'ação')+' com esse stop.</b></p>':'')+
   (!c.key&&ehBR(aberto)&&pl.unidades>=100?'<p class="fa-mut">Lote padrão: '+Math.floor(pl.unidades/100)+' × 100 ações (+ '+(pl.unidades%100)+' no fracionário).</p>':'')+
   '<p class="fa-mut">Stop: '+E(pl.criterioStop)+'. Alvo = '+(posLado==='compra'?'próxima resistência':'próximo suporte')+' com 2+ toques. Conta de tamanho de posição; não é recomendação. Confira o valor do ponto na sua corretora.</p>');
}
function noticias(tk){try{return w.DiarioInteligenciaEtapa1?.noticiasDo?.(tk)||[]}catch{return []}}
async function proventos(tk,signal){
 const r=await fetch(BASE+'/v1/historico-preco?market='+(ehBR(tk)?'BR':'US')+'&ticker='+encodeURIComponent(tk),{signal});
 const j=await r.json().catch(()=>({}));return r.ok&&j.ok?j:null;
}

/* ---------- vigia de preço (memória local, sem rede) ---------- */
const vig=()=>{try{return JSON.parse(localStorage.getItem(VIG)||'{}')||{}}catch{return {}}};
const vigSalvar=v=>{try{localStorage.setItem(VIG,JSON.stringify(v))}catch{}};
function avisar(msg){try{w.toast?.(msg)}catch{}try{if('Notification' in w&&Notification.permission==='granted')new Notification('Diário de Trader',{body:msg,tag:'vigia'})}catch{}}
function conferir(){const v=vig();let mud=false;
 for(const [tk,a] of Object.entries(v)){const q=preco(tk);if(!q)continue;
  if(a.alvo>0&&!a.avAlvo&&q.px>=a.alvo){a.avAlvo=Date.now();mud=true;avisar(tk+' chegou no alvo: '+N(q.px)+' (alvo '+N(a.alvo)+')');vigMarcar(tk,'a')}
  if(a.stop>0&&!a.avStop&&q.px<=a.stop){a.avStop=Date.now();mud=true;avisar(tk+' tocou o stop: '+N(q.px)+' (stop '+N(a.stop)+')');vigMarcar(tk,'s')}}
 if(mud)vigSalvar(v);
}
/* v1274 — o vigia também entra na lista de alertas de preço que o servidor (Cloudflare) confere a cada 5 minutos,
 * para avisar com o app fechado. Mesmo formato dos alertas da aba Cotações (S.ax.alpx → inscrição de push).
 * WIN/WDO/IND/DOL: o servidor só usa o preço do contrato que a ponte do Profit envia (nunca o Ibovespa ou o dólar à vista).
 * USTEC e ouro: o servidor lê o futuro de referência (NQ/GC) e soma a diferença CFD − futuro medida agora (campo b). */
const REF_CFD={USTEC:['NQ1!','CME_MINI:NQ1!'],XAUUSD:['GC1!','COMEX:GC1!']};
function vigSimbolo(tk){const k=futDe(tk);
 if(k==='WIN'||k==='IND'||k==='WDO'||k==='DOL')return {s:'BMFBOVESPA:'+k+'1!',c:k,profit:true};
 if(k&&REF_CFD[k])return {s:REF_CFD[k][1],c:k,ref:REF_CFD[k][0]};
 if(ehBR(tk))return {s:'BMFBOVESPA:'+tk,c:tk};
 if(/^[A-Z]{1,5}(\.[A-Z])?$/.test(tk))return {s:'US:'+tk,c:tk};
 return null}
const vigId=(tk,l)=>('fv'+l+tk).replace(/[^\w-]/g,'').slice(0,24);
const alLista=()=>{try{if(typeof S==='undefined'||!S)return null;const ax=S.ax??(S.ax={});return ax.alpx??(ax.alpx=[])}catch{return null}};
function alSalvar(){try{if(typeof save==='function')save()}catch{}try{if(typeof turnoPushSync==='function')turnoPushSync(true)}catch{}}
const vigEstado={};
/** Troca os alertas do vigia deste ativo na lista do servidor. Devolve o estado para o texto da ficha. */
async function vigServidor(tk,a){
 const L=alLista();if(!L)return {st:'local'};
 const ids=[vigId(tk,'a'),vigId(tk,'s')];
 for(let i=L.length-1;i>=0;i--)if(ids.includes(L[i].id))L.splice(i,1);
 let sym=a&&(a.alvo>0||a.stop>0)?vigSimbolo(tk):null;
 if(!sym){alSalvar();return {st:a&&(a.alvo||a.stop)?'local':'off'}}
 if(L.filter(x=>!x.fired).length>18){alSalvar();return {st:'cheio'}}
 let b=0;
 if(sym.ref){
  const q=preco(tk);let r=null;
  try{const c=await pubCandles(sym.ref,'5m');const u=c.candles.at(-1);r=!c.proxy&&u&&Date.now()/1000-u[0]<2*3600?+u[4]:null}catch{r=null}
  if(!q||!(r>0)){alSalvar();return {st:'semref'}}
  b=+(q.px-r).toFixed(2);if(Math.abs(b)>Math.max(a.alvo||0,a.stop||0)*0.05){alSalvar();return {st:'semref'}}
 }
 const base={s:sym.s,c:sym.c,dp:2,em:Date.now(),orig:'ficha',...(b?{b}:{})};
 if(a.alvo>0)L.push({id:ids[0],op:'>',v:a.alvo,...base});
 if(a.stop>0)L.push({id:ids[1],op:'<',v:a.stop,...base});
 alSalvar();return {st:'ok',profit:!!sym.profit,b,ref:sym.ref||''};
}
/** Vigia disparou no aparelho: marca o alerta do servidor como avisado para não repetir. */
function vigMarcar(tk,l){const L=alLista();const x=L&&L.find(y=>y.id===vigId(tk,l)&&!y.fired);if(x){x.fired=Date.now();alSalvar()}}
function vigTexto(tk,a){
 if(!(a.alvo||a.stop))return 'Aviso quando o preço cruzar o alvo ou o stop: no app aberto e, com as notificações ligadas, também com o app fechado (o servidor confere a cada 5 min).';
 const L=alLista()||[],srv=L.find(y=>(y.id===vigId(tk,'a')||y.id===vigId(tk,'s'))&&!y.fired),e=vigEstado[tk]||{};
 if(srv){const k=futDe(tk);
  return 'Ativo no app e no servidor: avisa com o app fechado (conferência a cada 5 min, precisa das notificações ligadas).'+
   (k==='WIN'||k==='IND'||k==='WDO'||k==='DOL'?' Para '+k+' o servidor usa o preço do contrato enviado pela ponte do Profit; com o Profit desligado, o aviso fica só no app.':'')+
   (srv.b?' Conferido pelo futuro de referência + diferença de '+N(srv.b)+' medida ao salvar; a diferença muda com o tempo, então o aviso é aproximado.':'');}
 return 'Só no app aberto'+(e.st==='cheio'?': você já tem 19 alertas ativos no servidor (apague algum em Mercado › Cotações).':e.st==='semref'?': sem preço atual do CFD ou do futuro de referência para medir a diferença. Salve de novo com o mercado aberto.':'.');
}
// Só lê preços que já estão na memória do app (Profit/WebSocket/cache). Pausa com a tela oculta.
setInterval(()=>{if(!d.hidden&&Object.keys(vig()).length)conferir()},30000);

/* ---------- desenho ---------- */
function linha(r,k,l,f){return r?.[k]==null?'':'<div class="fa-kv"><span>'+E(l)+'</span><b>'+f(r[k])+'</b></div>'}
function fundHtml(tk,r){
 if(!r)return '<p class="fa-mut">Sem fundamentos no snapshot deste aparelho. Abra Análises › Screener uma vez para baixar.</p>';
 const br=ehBR(tk);
 return '<div class="fa-grid">'+(br?linha(r,'pl','P/L',v=>N(v,1)+'x')+linha(r,'pvp','P/VP',v=>N(v,2)+'x')+linha(r,'roe','ROE',P)+linha(r,'dividend_yield','Dividendo anunciado, 12m',P)+linha(r,'dividendo_pago','Dividendo pago, 12m',P)+linha(r,'ev_ebitda','EV/EBITDA',v=>N(v,1)+'x')+linha(r,'score_quant_br','Nota',v=>N(v,0)+'/100')
  :linha(r,'roic','ROIC',P)+linha(r,'forward_pe','Forward P/E',v=>N(v,1)+'x')+linha(r,'total_shareholder_yield','Total Yield',P)+linha(r,'fcf_margin','Margem FCF',P)+linha(r,'revenue_growth_yoy','Cresc. receita',P)+linha(r,'score_quant_us','Nota',v=>N(v,0)+'/100'))+
  linha(r,'momentum_12_1','Momentum 12m',P)+'</div>'+(br&&w.DiarioFiscal?.dividendos?.(r).texto?'<p class="fa-mut">'+E(w.DiarioFiscal.dividendos(r).texto)+'</p>':'');
}
function opsHtml(L){
 if(!L.length)return '<p class="fa-mut">Você ainda não registrou operações neste ativo.</p>';
 const fech=L.filter(x=>x.res!=null),gan=fech.filter(x=>x.res>0).length,tot=fech.reduce((s,x)=>s+x.res,0);
 return '<div class="fa-grid"><div class="fa-kv"><span>Operações</span><b>'+L.length+'</b></div><div class="fa-kv"><span>Acerto</span><b>'+(fech.length?P(gan/fech.length*100,0):'—')+'</b></div><div class="fa-kv"><span>Resultado</span><b class="'+(tot>=0?'fa-pos':'fa-neg')+'">R$ '+N(tot)+'</b></div></div>'+
 '<ul class="fa-list">'+L.slice(0,6).map(x=>'<li><span>'+E(String(x.t.dtx||x.t.dt||'').slice(0,10))+' · '+(x.t.side==='C'?'Compra':'Venda')+(x.t.setup?' · '+E(x.t.setup):'')+'</span><b class="'+(x.res>0?'fa-pos':x.res<0?'fa-neg':'')+'">'+(x.res==null?'aberta':'R$ '+N(x.res))+'</b></li>').join('')+'</ul>';
}
function vigHtml(tk){const a=vig()[tk]||{};
 return '<div class="fa-vig"><label>Alvo<input type="number" inputmode="decimal" step="any" data-fa-vig="alvo" value="'+(a.alvo||'')+'"></label><label>Stop<input type="number" inputmode="decimal" step="any" data-fa-vig="stop" value="'+(a.stop||'')+'"></label><button type="button" data-fa-vig-salvar="1">Salvar</button>'+(a.alvo||a.stop?'<button type="button" data-fa-vig-tirar="1">Remover</button>':'')+'</div>'+
 '<p class="fa-mut">'+E(vigTexto(tk,a))+('Notification' in w&&Notification.permission!=='granted'?' Toque em Salvar para permitir notificação.':'')+'</p>';}
function compHtml(base,lista){
 if(!lista.length)return '';
 const cols=[base,...lista];
 const lin=(l,f)=>'<tr><th>'+E(l)+'</th>'+cols.map(c=>'<td>'+f(c)+'</td>').join('')+'</tr>';
 const br=ehBR(base.tk);
 return '<div class="fa-scroll"><table class="fa-comp"><thead><tr><th></th>'+cols.map(c=>'<th>'+E(c.tk)+'</th>').join('')+'</tr></thead><tbody>'+
  lin('Preço',c=>c.q?N(c.q.px):'—')+lin('Dia',c=>c.q?.d1!=null?P(c.q.d1,2):'—')+
  (br?lin('P/L',c=>N(c.f?.pl,1))+lin('P/VP',c=>N(c.f?.pvp,2))+lin('ROE',c=>P(c.f?.roe))+lin('Div. anunciado',c=>P(c.f?.dividend_yield))+lin('Div. pago',c=>P(c.f?.dividendo_pago))
   :lin('ROIC',c=>P(c.f?.roic))+lin('Fwd P/E',c=>N(c.f?.forward_pe,1))+lin('Total Yield',c=>P(c.f?.total_shareholder_yield))+lin('Margem FCF',c=>P(c.f?.fcf_margin)))+
  lin('Momentum 12m',c=>P(c.f?.momentum_12_1))+lin('Nota',c=>{const v=c.f?.[br?'score_quant_br':'score_quant_us'];return v==null?'—':N(v,0)})+'</tbody></table></div>';
}
function agendaHtml(f,pv){
 const out=[],px=w.DiarioProventos?.doAtivo?.(aberto)||'';
 if(f?.documento_balanco_publicado_em)out.push('<div class="fa-kv"><span>Último balanço ('+E(f.documento_balanco_tipo||'')+')</span><b>'+E(String(f.documento_balanco_publicado_em).slice(0,10).split('-').reverse().join('/'))+'</b></div>');
 if(pv?.dividendos?.length){const ds=pv.dividendos.slice(-6).reverse(),ult=ds[0],ano=pv.dividendos.filter(([t])=>t*1000>Date.now()-365*864e5);
  out.push('<div class="fa-kv"><span>Último provento</span><b>'+new Date(ult[0]*1000).toLocaleDateString('pt-BR')+' · '+N(ult[1],2)+'</b></div><div class="fa-kv"><span>Pagamentos em 12 meses</span><b>'+ano.length+'</b></div>');}
 else if(pv)out.push('<div class="fa-kv"><span>Proventos</span><b>sem registros</b></div>');
 return out.length?'<div class="fa-grid">'+out.join('')+'</div>'+px+'<p class="fa-mut">O balanço previsto aparece em "Próximos eventos".</p>':px||'<p class="fa-mut">Carregando…</p>';
}
/* v1271: eventos da agenda ligados ao ativo (por tema) + balanço previsto; lido do aparelho, sem rede. */
const PAIS={BR:'Brasil',US:'EUA',CN:'China',EU:'Zona do Euro'};
function eventosHtml(tk){
 const A=w.DiarioAgendaAtivos;if(!A)return '<p class="fa-mut">Agenda indisponível.</p>';
 const L=A.proximos(tk,{dias:7,max:4}),b=A.proxBalanco(tk),out=[];
 if(b)out.push('<li class="fa-ev'+(b.dias<=10?' perto':'')+'"><b>'+(b.dias===0?'hoje':b.dias===1?'amanhã':'em '+b.dias+' dias')+'</b><span>Balanço previsto · '+E(b.data.split('-').reverse().join('/'))+'</span></li>');
 L.forEach(e=>{const dt=new Date(e.at),dia=dt.toLocaleDateString('pt-BR',{weekday:'short',day:'2-digit',month:'2-digit',timeZone:'America/Sao_Paulo'}),h=dt.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'});
  out.push('<li class="fa-ev'+(e.imp>=1?' alta':'')+'" data-ev-at="'+e.at+'" data-ev-t="'+E(e.titulos.join('|'))+'"><b>'+E(dia)+' '+E(h)+'</b><span>'+E(PAIS[e.p]||e.p)+': '+E(e.titulos.join(' · '))+'</span><small>'+E(e.tema)+'</small><small class="fa-rx" data-ev-rx></small></li>')});
 if(!out.length)return '<p class="fa-mut">'+(A.eventos().length?'Nenhum evento ligado a '+E(tk)+' nos próximos 7 dias.':'Agenda ainda não carregada no aparelho: abra Mercado › Agenda uma vez.')+'</p>';
 return '<ul class="fa-evs">'+out.join('')+'</ul><p class="fa-mut">Ligação por tema do evento (emprego, inflação, juros, petróleo, China), não por estatística de reação. Horário de Brasília.'+(b?' Data de balanço do consenso público; pode mudar.':'')+'</p>';
}
/* v1272: reação medida de cada evento no ativo. Datas passadas: registro do Worker (/v1/extras, desde 25/11);
 * candles de 1 h de 1 ano (Cloudflare); cálculo no motor central, no aparelho. Resultado guardado 12 h. */
const RX='dt-reacao-eventos-v1272';
const RX_ATIVO={WIN:'WIN',IND:'WIN',WDO:'WDO',DOL:'WDO',USTEC:'USTEC',XAUUSD:'XAUUSD'};
async function reacoesRegistradas(){try{const j=await w.DiarioPublico?.get?.('/v1/extras',{ttl:30*60e3});return j&&j.reacoes||{}}catch{return {}}}
function rxTexto(r,unid){
 if(!r||!r.valido)return 'Reação medida: '+(r?.motivo||'sem dados.')+' (registro desde 25/11/2026)';
 const x=v=>v.toLocaleString('pt-BR',{maximumFractionDigits:1,minimumFractionDigits:1});
 return 'Reação medida no candle de 1 h do evento: amplitude mediana '+x(r.razaoMed)+'× a de um dia comum na mesma hora · subiu em '+r.sobe+' de '+r.n+' · movimento mediano '+x(r.movAbsMedPct)+'% (n='+r.n+' divulgações'+(r.amostraPequena?', amostra pequena: não é probabilidade':'')+').';
}
async function pintaReacoes(tk,body,sig){
 const lis=[...body.querySelectorAll('[data-fa-sec="ev"] li[data-ev-t]')];if(!lis.length)return;
 const A=w.DiarioAgendaAtivos,EV=w.DiarioEvidenciasEngine;if(!A?.chaveEvento||!EV?.reacaoEvento)return;
 const fk=futDe(tk),ativo=fk?RX_ATIVO[fk]:tk;if(!ativo)return;
 let cache={};try{cache=JSON.parse(localStorage.getItem(RX)||'{}')||{}}catch{}
 const reg=await reacoesRegistradas();if(sig.aborted)return;
 let velas=null;
 for(const li of lis){
  const tit=String(li.dataset.evT||'').split('|'),at=+li.dataset.evAt;
  const k=tit.map(t=>A.chaveEvento(t)).find(c=>Array.isArray(reg[c])&&reg[c].length)||A.chaveEvento(tit[0]);
  const hist=(reg[k]||[]).filter(x=>x&&x.data);
  const ck=ativo+'|'+k+'|'+hist.length,slot=li.querySelector('[data-ev-rx]');if(!slot)continue;
  if(cache[ck]&&Date.now()-cache[ck].em<12*3600e3){slot.textContent=cache[ck].tx;continue}
  /* Registro antigo sem horário: usa o horário desta divulgação (os dados saem no mesmo horário). */
  const hh=new Date(at).toLocaleTimeString('sv-SE',{hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'});
  const oc=hist.map(x=>x.em||(x.data+'T'+hh+':00-03:00'));
  let r;
  if(!oc.length)r={valido:false,motivo:'sem divulgação anterior registrada'};
  else{
   if(!velas){try{velas=(await pubCandles(ativo,'60m1a',sig)).candles}catch{velas=[]}}
   if(sig.aborted)return;
   r=EV.reacaoEvento({candles:velas,ocorrencias:oc});
  }
  const tx=rxTexto(r);slot.textContent=tx;cache[ck]={em:Date.now(),tx};
 }
 try{const ks=Object.keys(cache);if(ks.length>60)ks.sort((a,b)=>cache[a].em-cache[b].em).slice(0,ks.length-60).forEach(x=>delete cache[x]);localStorage.setItem(RX,JSON.stringify(cache))}catch{}
}
/* v1446: visão integrada do cérebro central. Só lê os módulos; a IA continua só por toque. */
function pintaCentral(tk,body,sig){
 const box=body.querySelector('[data-fa-sec="central"] .fa-in');if(!box||!w.DiarioCentralUI)return;
 Promise.resolve().then(()=>w.DiarioCentralModulos?.sincronizarResearch?.(tk)).catch(()=>{}).then(()=>w.DiarioCentralModulos?.rodada?.()).catch(()=>{}).then(()=>{if(sig.aborted||aberto!==tk)return;try{box.innerHTML=w.DiarioCentralUI.htmlEmpresa(tk)}catch{box.innerHTML='<p class="fa-mut">Visão integrada indisponível agora.</p>'}});
}
async function montar(tk){
 const el=host;if(!el)return;const emb=el.id!=='fa-sheet';
 ctrl?.abort();ctrl=new AbortController();const sig=ctrl.signal;fx=null;posNiveis=null;
 const fk=futDe(tk);if(fk)return montarFut(tk,fk,el,sig);
 const q=preco(tk),pos=posicao(tk),ops=operacoes(tk),nt=noticias(tk);
 const body=el.querySelector('.fa-body');
 const sec=(id,t,h,aba)=>'<section class="fa-sec'+(emb?' ap-card':'')+'" data-fa-sec="'+id+'" data-fa-aba="'+(aba||ABA[id]||'')+'"><h3>'+t+'</h3><div class="fa-in">'+h+'</div></section>';
 body.innerHTML=
  '<header class="fa-head"><div class="fa-tit">'+(w.DiarioLogos?.html?.(tk,28)||'')+'<div><b>'+E(tk)+'</b><small data-fa-nome></small></div></div><div class="fa-px" data-fa-px>'+(q?'<b>'+N(q.px)+'</b><small class="'+((q.d1||0)>=0?'fa-pos':'fa-neg')+'">'+(q.d1!=null?P(q.d1,2):'')+'</small>'+(w.DiarioSelo?.html?.(q,{ativo:tk})||'<small>'+E(q.fonte||'')+'</small>'):'<small>Buscando último fechamento…</small>')+'</div></header>'+
  '<div class="fa-acts"><button type="button" data-fa-ir="hist">Avaliação 10 anos</button><button type="button" data-fa-ir="tec">Técnico</button><button type="button" data-fa-ir="pesq">Pesquisa com IA</button><button type="button" data-fa-ir="term">Gráfico no Terminal ↗</button><button type="button" data-fa-ir="term-ficha">Ficha Bloomberg ↗</button><button type="button" data-fa-ir="estudos">Meus estudos</button></div>'+
  (w.DiarioCentralUI?sec('central','Visão integrada','<p class="fa-mut">Juntando o que cada módulo sabe desta empresa…</p>'):'')+
  (w.DiarioHistoricoUI?sec('memhist','Já aconteceu antes?',w.DiarioHistoricoUI.htmlFicha(tk)):'')+
  (w.DiarioCaixaReal&&ehBR(tk)&&!emb?sec('caixareal','Caixa real, TIR e debate da tese',w.DiarioCaixaReal.htmlFicha(tk)):'')+
  (pos?sec('pos','Sua posição','<div class="fa-grid"><div class="fa-kv"><span>Quantidade</span><b>'+N(pos.q,0)+'</b></div><div class="fa-kv"><span>Valor</span><b>'+N(pos.v)+'</b></div><div class="fa-kv"><span>Peso na carteira</span><b>'+P(pos.peso)+'</b></div></div>'):'')+
  sec('ops','Suas operações',opsHtml(ops))+
  sec('ev','Próximos eventos',eventosHtml(tk))+
  sec('tec','Técnico e entre mercados','<p class="fa-mut">Calculando com o histórico diário…</p>')+
  sec('pos','Posição pelo risco','<div data-fa-posin><p class="fa-mut">Aguardando os níveis do técnico.</p></div>','tec')+
  sec('fund','Fundamentos','<p class="fa-mut">Carregando…</p>')+
  sec('agenda','Agenda e proventos','<p class="fa-mut">Carregando…</p>')+
  (w.DiarioEuaPorDentro&&!ehBR(tk)&&/^[A-Z]{1,5}(\.[A-Z])?$/.test(tk)&&!/^(BTC|ETH|SOL|XRP|BNB|DOGE|ADA)$/.test(tk)?sec('dentro','ETFs que têm e quem é de dentro','<p class="fa-mut">Carregando…</p>'):'')+
  sec('news','Notícias ligadas',nt.length?'<ul class="fa-news">'+nt.map(x=>'<li>'+E(x)+'</li>').join('')+'</ul>':'<p class="fa-mut">Nenhuma notícia recente ligada a este ativo.</p>')+
  sec('vig','Vigia de preço',vigHtml(tk))+
  sec('comp','Comparar','<div class="fa-vig"><label>Ticker<input type="text" data-fa-comp-in placeholder="'+(ehBR(tk)?'VALE3':'MSFT')+'" autocapitalize="characters" autocomplete="off"></label><button type="button" data-fa-comp-add="1">Adicionar</button>'+(comparar.length?'<button type="button" data-fa-comp-limpar="1">Limpar</button>':'')+'</div><div data-fa-comp></div>');
 pintaReacoes(tk,body,sig).catch(()=>{});
 {const c=body.querySelector('[data-fa-sec="dentro"] .fa-in');if(c)w.DiarioEuaPorDentro?.pintarFicha?.(tk,c,sig)?.catch?.(()=>{})}
 if(ehBR(tk)&&!emb)w.DiarioCaixaReal?.pintarFicha?.(tk,body,sig)?.catch?.(()=>{});
 if(!w.DiarioConsensoBtc&&!w.DIARIO_DEMO)Promise.resolve(w.DiarioAnalisesPlus?.carregarConsensoBtc?.(false)).then(()=>{const ev=body.querySelector('[data-fa-sec="ev"] .fa-in');if(!sig.aborted&&aberto===tk&&ev&&w.DiarioConsensoBtc)ev.innerHTML=eventosHtml(tk)}).catch(()=>{});
 tecnico(tk,sig).then(x=>{if(sig.aborted||aberto!==tk)return;
  body.querySelector('[data-fa-sec="tec"] .fa-in').innerHTML=tecHtml(tk,x);
  posNiveis=x?.niveis||null;posRender();
  {const r=x?.cross?.valido?x.cross:x?.conf?.valido?x.conf:null;if(r)guardarCtx(tk,r);}
  const px=body.querySelector('[data-fa-px]');if(!q&&px)px.innerHTML=x?.fech?.px>0?pxFechado(x.fech):'<small>Último fechamento indisponível</small>';
 }).catch(()=>{});
 const f=await fund(tk);if(sig.aborted||aberto!==tk)return;
 const nm=body.querySelector('[data-fa-nome]');if(nm)nm.textContent=f?.empresa||f?.company_name||'';
 body.querySelector('[data-fa-sec="fund"] .fa-in').innerHTML=fundHtml(tk,f);
 body.querySelector('[data-fa-sec="agenda"] .fa-in').innerHTML=agendaHtml(f,null);
 pintaComp(tk,f);
 pintaCentral(tk,body,sig);
 w.DiarioHistoricoUI?.pintarFicha?.(tk,body,sig)?.catch?.(()=>{});
 proventos(tk,sig).then(pv=>{if(!sig.aborted&&aberto===tk)body.querySelector('[data-fa-sec="agenda"] .fa-in').innerHTML=agendaHtml(f,pv)}).catch(()=>{});
}
function montarFut(tk,key,el,sig){
 const F=FUT[key],q=precoFut(tk,key),body=el.querySelector('.fa-body'),emb=el.id!=='fa-sheet';
 const ops=operacoesFut(key),nt=noticias(tk).concat(tk!==key?noticias(key):[]).slice(0,6);
 fx={tk,key,tf:F.profit?'15m':'60m',niveis:null,src:null,base:null};
 /* v1501: no detalhe do Rankings cada seção diz a sub-aba dela (pos aqui é "Posição pelo risco", vai para Técnico e risco). */
 const sec=(id,t,h)=>'<section class="fa-sec'+(emb?' ap-card':'')+'" data-fa-sec="'+id+'" data-fa-aba="'+(id==='pos'?'tec':ABA[id]||'')+'"><h3>'+t+'</h3><div class="fa-in">'+h+'</div></section>';
 body.innerHTML=
  '<header class="fa-head"><div class="fa-tit"><div><b>'+E(tk)+'</b><small>'+E(F.nome)+'</small></div></div><div class="fa-px" data-fa-px>'+(q?'<b>'+N(q.px,q.px>=1000?0:2)+'</b><small class="'+((q.d1||0)>=0?'fa-pos':'fa-neg')+'">'+(q.d1!=null?P(q.d1,2):'')+'</small>'+(w.DiarioSelo?.html?.(q,{ativo:tk})||'<small>'+E(q.fonte||'')+'</small>'):'<small>Buscando último preço…</small>')+'</div></header>'+
  '<div class="fa-acts"><button type="button" data-fa-ir="term">Gráfico no Terminal ↗</button><button type="button" data-fa-ir="term-ficha">Ficha Bloomberg ↗</button><button type="button" data-fa-ir="estudos">Meus estudos</button></div>'+
  (emb?sec('info','Contrato',infoFut(key)):'')+
  sec('ev','Próximos eventos',eventosHtml(key))+
  (key==='WIN'||key==='IND'?sec('justo','Preço justo (cash and carry)','<div data-fa-justoin><p class="fa-mut">Calculando o Ibovespa à vista e o DI até o vencimento…</p></div>'):'')+
  sec('tec','Técnico','<div class="fa-seg" role="tablist" aria-label="Tempo gráfico">'+TFS.map(([k,l])=>'<button type="button" role="tab" data-fa-tf="'+k+'" aria-selected="'+(k===fx.tf)+'">'+l+'</button>').join('')+'</div><div data-fa-tecin></div>')+
  sec('conf','Confirmação entre mercados (diário)','<div data-fa-confin><p class="fa-mut">Comparando com '+E(CONF[key]?.parNome||'o par')+'…</p></div>')+
  sec('pos','Posição pelo risco','<div data-fa-posin><p class="fa-mut">Aguardando os níveis do técnico.</p></div>')+
  sec('ops','Suas operações',opsHtml(ops))+
  sec('news','Notícias ligadas',nt.length?'<ul class="fa-news">'+nt.map(x=>'<li>'+E(x)+'</li>').join('')+'</ul>':'<p class="fa-mut">Nenhuma notícia recente ligada a este ativo.</p>')+
  sec('vig','Vigia de preço',vigHtml(tk));
 tecFut(sig);confFut(sig);if(key==='WIN'||key==='IND')justoFut(sig);pintaReacoes(key,body,sig).catch(()=>{});
}
/* v1501: resumo do contrato na Visão geral do detalhe (dados da tabela FUT e da sua configuração; nada calculado de novo). */
function infoFut(key){
 const F=FUT[key],cc=contratoCfg(key),kv=(k,v)=>'<div class="fa-kv"><span>'+E(k)+'</span><b>'+v+'</b></div>';
 return '<div class="fa-grid">'+kv('Contrato',E(F.nome))+kv('Código de referência',E(F.ativo))+kv('Valor do ponto por '+(cc.lote<1?'lote':'contrato'),E(F.moeda)+' '+N(cc.ponto))+kv('Lote mínimo',N(cc.lote,cc.lote<1?2:0))+'</div>'+
  '<p class="fa-mut">'+(F.profit?'Preço do contrato pela ponte do Profit; sem ela, a referência pública ('+E(F.ref)+') aparece marcada como REFERÊNCIA.':'Preço do CFD pela fonte de cotação do app; histórico pelo '+E(F.ref)+'.')+' Valor do ponto e lote vêm da sua configuração em Técnico e risco › Posição pelo risco.</p>';
}
function operacoesFut(key){
 let L=[];try{L=(typeof S!=='undefined'&&Array.isArray(S.trades)?S.trades:[]).filter(t=>futDe(norm(t.ativo))===key)}catch{}
 return L.map(t=>{let c=null;try{c=typeof calc==='function'?calc(t):null}catch{}return {t,res:c?.res??null}})
  .sort((a,b)=>String(b.t.dtx||b.t.dt||'').localeCompare(String(a.t.dtx||a.t.dt||'')));
}
async function pintaComp(tk,f){
 const box=$h('[data-fa-comp]');if(!box)return;
 const lista=[];for(const c of comparar)if(c!==tk)lista.push({tk:c,q:preco(c),f:await fund(c)});
 if(aberto!==tk)return;box.innerHTML=compHtml({tk,q:preco(tk),f},lista);
}
/* Seção da ficha → sub-aba do detalhe do Rankings. */
const ABA={central:'visao',memhist:'ev',pos:'ops',ops:'ops',ev:'ev',tec:'tec',fund:'fund',agenda:'div',dentro:'fund',news:'ev',vig:'tec',comp:'raiox',caixareal:'caixa',info:'visao',justo:'visao',conf:'tec'};
/* v1500: ficha única. Ações, FIIs e ações dos EUA abrem em Research › Rankings › ativo, com cada área numa sub-aba.
 * v1501: futuros (WIN, WDO, USTEC, ouro…), índices, moedas e cripto também (sub-abas sem fundamentos).
 * A folha (#fa-sheet) fica só de reserva: sem o Rankings carregado, ou com o.folha. */
function abrir(tk,o){
 if(!(o&&o.forcarAcao)&&w.DiarioCommoditiesFicha?.ehCommodity?.(tk)){if(!(o&&o.folha)&&w.DiarioAnalisesPlus?.abrirFicha){try{const r=w.DiarioAnalisesPlus.abrirFicha(tk);if(r===true)return;if(r&&typeof r.then==='function'){r.then(ok=>{if(!ok)w.DiarioCommoditiesFicha.abrir(tk,null,{modal:true})},()=>w.DiarioCommoditiesFicha.abrir(tk,null,{modal:true}));return}}catch{}}w.DiarioCommoditiesFicha.abrir(tk,null,{modal:true});return;}
 const t=norm(tk);if(!t)return;
 if(!(o&&o.folha)&&w.DiarioAnalisesPlus?.abrirFicha){
  let r=false;try{r=w.DiarioAnalisesPlus.abrirFicha(t)}catch{r=false}
  if(r===true)return;
  if(r&&typeof r.then==='function'){r.then(ok=>{if(!ok)abrirFolha(t)},()=>abrirFolha(t));return}
 }
 abrirFolha(t);
}
/** Desenha a ficha dentro de um elemento do app (o detalhe do ativo no Rankings). O elemento precisa ter .fa-body. */
function montarEm(el,tk){
 const t=norm(tk);if(!el||!t)return false;
 if(d.getElementById('fa-sheet'))return false;
 if(!el.querySelector('.fa-body'))el.innerHTML='<div class="fa-body"></div>';
 el.setAttribute('data-fa-host','');el.dataset.faTk=t;
 host=el;aberto=t;comparar=comparar.filter(x=>ehBR(x)===ehBR(t));montar(t);return true;
}
function soltar(el){if(el&&host===el){ctrl?.abort();ctrl=null;host=null;aberto='';fx=null;posNiveis=null}}
function abrirFolha(t){
 aberto=t;comparar=comparar.filter(x=>ehBR(x)===ehBR(t));
 let el=d.getElementById('fa-sheet');
 if(!el){el=d.createElement('div');el.id='fa-sheet';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label','Ficha do ativo');
  el.innerHTML='<div class="fa-fundo" data-fa-fechar="1"></div><div class="fa-painel"><div class="fa-barra"><span>Ficha do ativo</span><button type="button" data-fa-fechar="1" aria-label="Fechar">Fechar</button></div><div class="fa-body"></div></div>';d.body.appendChild(el)}
 host=el;d.body.classList.add('fa-on');montar(t);
}
function fechar(){
 const el=d.getElementById('fa-sheet');
 if(!el){if(host&&!host.isConnected)soltar(host);return}
 const eraFolha=host===el;
 if(eraFolha){ctrl?.abort();ctrl=null;host=null;aberto='';fx=null;posNiveis=null}
 el.remove();d.body.classList.remove('fa-on');
 /* Fechou a folha por cima do detalhe do Rankings: a ficha de lá volta a ser a ativa. */
 const emb=d.querySelector('[data-fa-host]');if(eraFolha&&emb?.dataset.faTk)montarEm(emb,emb.dataset.faTk);
}
/** Ação dos botões da ficha (folha, detalhe do Rankings ou botões com data-fa-ir-tk). */
function irAcao(to,tk){
 if(to==='hist')w.DiarioHistoricoFundamentos?.abrir(tk,posicao(tk),ehBR(tk)?'BR':'US');
 else if(to==='estudos')w.DiarioMeusEstudos?.abrir?.(tk);
 else if(to==='term'){try{if(w.DiarioTerminalPro?.abrir){w.DiarioTerminalPro.abrir({fn:'GIP',tk});}else{w.irPara?.('term');setTimeout(()=>w.trRoda?.(tk+' G'),300)}}catch{}}
 else if(to==='term-ficha'){try{if(w.DiarioTerminalPro?.abrir){w.DiarioTerminalPro.abrir({fn:'FICHA',tk});}else{w.irPara?.('term');}}catch{}}
 else{w.DiarioColorLink?.publicar('ficha',tk);try{w.irPara?.('analises');setTimeout(()=>{const sub=to==='pesq'?'pesquisa':(ehBR(tk)?'tecnico-br':'tecnico-world');d.querySelector('[data-an-sub="'+sub+'"]')?.click()},250)}catch{}}
}

/* ---------- gestos: toque longo em qualquer ticker abre a ficha ---------- */
/* v1500: também as linhas de Mercado › Cotações (tocar abre o gráfico rápido; segurar abre a ficha). */
const SEL='[data-fa-tk],[data-tk],[data-ticker],[data-scr-detail],[data-tech-detail],[data-hf-abrir],#cotbox .cqr[data-market-symbol]';
const tkDe=a=>a.getAttribute('data-fa-tk')||a.getAttribute('data-tk')||a.getAttribute('data-ticker')||a.getAttribute('data-scr-detail')||a.getAttribute('data-tech-detail')||a.getAttribute('data-hf-abrir')||String(a.getAttribute('data-market-symbol')||'').split(':').pop();
let pressT=0,pressXY=null,engoleClique=false;
d.addEventListener('pointerdown',e=>{const a=e.target.closest?.(SEL);if(!a||a.closest('#fa-sheet,[data-fa-host]')||a.closest('#trm,#terminal,.trm-root'))return;
 pressXY=[e.clientX,e.clientY];clearTimeout(pressT);pressT=setTimeout(()=>{const tk=norm(tkDe(a));if(!tk)return;engoleClique=true;try{navigator.vibrate?.(12)}catch{}abrir(tk)},520)},{passive:true});
const cancela=e=>{if(e?.type==='pointermove'&&pressXY&&Math.hypot(e.clientX-pressXY[0],e.clientY-pressXY[1])<10)return;clearTimeout(pressT)};
d.addEventListener('pointerup',cancela,{passive:true});d.addEventListener('pointercancel',cancela,{passive:true});d.addEventListener('pointermove',cancela,{passive:true});
d.addEventListener('contextmenu',e=>{if(e.target.closest?.(SEL)&&!e.target.closest('#fa-sheet'))e.preventDefault()});
d.addEventListener('click',e=>{
 if(engoleClique){engoleClique=false;if(!e.target.closest('#fa-sheet')){e.preventDefault();e.stopPropagation();return}}
 const b=e.target.closest?.('[data-fa-abrir]');if(b){e.preventDefault();e.stopPropagation();abrir(b.dataset.faAbrir);return}
 const irx=e.target.closest?.('[data-fa-ir][data-fa-ir-tk]');
 if(irx){const tk=norm(irx.dataset.faIrTk);if(tk){e.preventDefault();irAcao(irx.dataset.faIr,tk)}return}
 const s=e.target.closest?.('#fa-sheet,[data-fa-host]');if(!s)return;
 /* Detalhe do Rankings que ficou para trás (outra ficha foi aberta no meio): volta a ser o ativo da ficha. */
 if(s!==host){if(s.id!=='fa-sheet'&&s.dataset.faTk)montarEm(s,s.dataset.faTk);return}
 if(e.target.closest('[data-fa-fechar]')){e.preventDefault();fechar();return}
 const ir=e.target.closest('[data-fa-ir]');
 if(ir){const tk=aberto,to=ir.dataset.faIr;if(s.id==='fa-sheet')fechar();irAcao(to,tk);return}
 const tfb=e.target.closest('[data-fa-tf]');
 if(tfb&&fx){fx.tf=tfb.dataset.faTf;s.querySelectorAll('[data-fa-tf]').forEach(b=>b.setAttribute('aria-selected',String(b===tfb)));tecFut(ctrl?.signal||new AbortController().signal);return}
 const lb=e.target.closest('[data-fa-lado]');if(lb){posLado=lb.dataset.faLado==='venda'?'venda':'compra';posRender();return}
 if(e.target.closest('[data-fa-vig-salvar]')){const v=vig(),num=k=>Number(String(s.querySelector('[data-fa-vig="'+k+'"]')?.value||'').replace(',','.'))||0;
  v[aberto]={alvo:num('alvo'),stop:num('stop')};if(!v[aberto].alvo&&!v[aberto].stop)delete v[aberto];vigSalvar(v);
  try{if('Notification' in w&&Notification.permission==='default')Notification.requestPermission()}catch{}
  s.querySelector('[data-fa-sec="vig"] .fa-in').innerHTML=vigHtml(aberto);try{w.toast?.('Vigia salvo para '+aberto)}catch{};
  const tk=aberto;vigServidor(tk,v[tk]).then(r=>{vigEstado[tk]=r;const box=s.querySelector('[data-fa-sec="vig"] .fa-in');if(box&&aberto===tk)box.innerHTML=vigHtml(tk)}).catch(()=>{});return}
 if(e.target.closest('[data-fa-vig-tirar]')){const v=vig(),tk=aberto;delete v[tk];vigSalvar(v);vigServidor(tk,null).catch(()=>{});delete vigEstado[tk];s.querySelector('[data-fa-sec="vig"] .fa-in').innerHTML=vigHtml(tk);return}
 if(e.target.closest('[data-fa-comp-add]')){const inp=s.querySelector('[data-fa-comp-in]'),t=norm(inp?.value);if(t&&t!==aberto&&!comparar.includes(t)){comparar=[...comparar,t].slice(-2)}if(inp)inp.value='';fund(aberto).then(f=>pintaComp(aberto,f));return}
 if(e.target.closest('[data-fa-comp-limpar]')){comparar=[];const box=s.querySelector('[data-fa-comp]');if(box)box.innerHTML='';return}
},true);
d.addEventListener('change',e=>{
 const inp=e.target.closest?.('[data-fa-pos]');if(!inp||!host||!host.contains(inp))return;
 const v=Number(String(inp.value||'').replace(',','.')),c=cfgLer(),ctx=posCtx(),k=inp.dataset.faPos;
 if(k==='risco'){c[ctx.moeda==='US$'?'riscoUsd':'riscoBrl']=v>0?v:0}
 else if(ctx.key){c[ctx.key]={...(c[ctx.key]||{}),[k]:v>0?v:0}}
 cfgSalvar(c);posRender();
 if(ctx.key){const info=$h('[data-fa-sec="info"] .fa-in');if(info)info.innerHTML=infoFut(ctx.key)}
});
d.addEventListener('keydown',e=>{if(e.key==='Escape'&&d.getElementById('fa-sheet'))fechar();if(e.key==='Enter'&&e.target.matches?.('[data-fa-comp-in]')){e.preventDefault();$h('[data-fa-comp-add]')?.click()}});

/* v1270 — Ao salvar uma operação NOVA com data de hoje, grava o contexto de mercado (sinal de confluência) junto dela.
 * Data antiga não recebe contexto (seria olhar o futuro). Sem cache recente, calcula uma vez e grava depois. */
function hojeBR(){return new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'})}
function ctxPara(T){
 const t=norm(T?.ativo),k=futDe(t)||t;if(!k)return null;
 const c=ctxRecente(k);return c?{v:1270,em:new Date(c.em).toISOString(),sinal:c.sinal,par:c.par,tf:'1d'}:null;
}
function ligaCaptura(){
 const WF=w.TraderWorkflow;if(!WF||typeof WF.captureTrade!=='function'||WF.captureTrade.__v1270)return;
 const orig=WF.captureTrade;
 const novo=function(T,o,isNew){
  const r=orig.apply(this,arguments);
  try{
   if(isNew&&T&&!T.ctxMercado&&String(T.dtx||T.dt||'').slice(0,10)===hojeBR()){
    const c=ctxPara(T);
    if(c)T.ctxMercado=c;
    else{const t=norm(T.ativo),id=T.id;
     confluenciaDe(t,new AbortController().signal).then(()=>{const c2=ctxPara({ativo:t});if(!c2||typeof S==='undefined')return;
      const x=(S.trades||[]).find(z=>z.id===id);if(x&&!x.ctxMercado){x.ctxMercado={...c2,tardio:1};x.u=Date.now();try{typeof save==='function'&&save()}catch{}}}).catch(()=>{});}
   }
  }catch{}
  return r;
 };
 novo.__v1270=1;
 try{WF.captureTrade=novo}catch{}
}
w.addEventListener('diario:render',ligaCaptura);
const css=d.createElement('style');css.textContent=`
#fa-sheet{position:fixed;inset:0;z-index:2147482000}
#fa-sheet .fa-fundo{position:absolute;inset:0;background:rgba(8,9,13,.55)}
#fa-sheet .fa-painel{overflow-x:hidden;position:absolute;left:0;right:0;bottom:0;max-height:88vh;overflow:auto;background:#12151E;color:#E2E8F0;border-top:1px solid rgba(255,255,255,.06);border-radius:16px 16px 0 0;padding:0 14px calc(14px + env(safe-area-inset-bottom));font-variant-numeric:tabular-nums;overscroll-behavior:contain}
@media(min-width:900px){#fa-sheet .fa-painel{left:auto;top:0;bottom:0;width:460px;max-height:none;border-radius:0;border-left:1px solid #1E232E;border-top:0;padding-top:env(safe-area-inset-top)}}
.fa-barra{position:sticky;top:0;display:flex;justify-content:space-between;align-items:center;background:#12151E;padding:10px 0;border-bottom:1px solid #1E232E;z-index:1}.fa-barra span{color:#64748B;font-size:12px}
#fa-sheet button{min-height:40px;padding:8px 12px;border-radius:10px;border:1px solid #1E232E;background:#181C28;color:#E2E8F0;font-size:14px}
.fa-head{display:flex;justify-content:space-between;gap:10px;align-items:center;padding:12px 0}.fa-tit{display:flex;gap:8px;align-items:center;min-width:0}.fa-tit b{font-size:20px;color:#fff}.fa-tit small{display:block;color:#64748B;font-size:12px}
.fa-px{text-align:right}.fa-px b{display:block;font-size:20px;color:#fff}.fa-px small{font-size:12px;color:#64748B}
.fa-acts{display:flex;flex-wrap:wrap;gap:6px;padding-bottom:10px;border-bottom:1px solid #1E232E}
.fa-evs{list-style:none;margin:0;padding:0;display:grid;gap:6px}.fa-ev{display:grid;grid-template-columns:minmax(0,auto) minmax(0,1fr);gap:2px 10px;padding:8px 10px;border-radius:10px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.06)}.fa-ev b{font-variant-numeric:tabular-nums;color:#E2E8F0;font-size:12px;white-space:nowrap}.fa-ev span{min-width:0;font-size:13px;color:#E2E8F0}.fa-ev small{grid-column:2;color:#64748B;font-size:11px}.fa-ev.alta b,.fa-ev.perto b{color:#FBBF24}.fa-ev .fa-rx{grid-column:1/-1;color:#94A3B8;font-variant-numeric:tabular-nums;line-height:1.4}.fa-ev .fa-rx:empty{display:none}.fa-sec{padding:12px 0;border-bottom:1px solid #1E232E}.fa-sec h3{margin:0 0 8px;font-size:13px;color:#E2E8F0;font-weight:600}
.fa-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 12px}.fa-kv{display:flex;justify-content:space-between;gap:8px;min-width:0;font-size:13px}.fa-kv span{color:#64748B;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.fa-kv b{color:#fff;text-align:right;white-space:nowrap}
.fa-badge{display:inline-block;font-size:10px;font-weight:700;letter-spacing:.04em;padding:1px 6px;border-radius:999px;background:rgba(100,116,139,.18);color:#94A3B8;margin-right:4px}
#fa-sheet .ev-box{margin-top:10px}
#fa-sheet .fa-justo{grid-template-columns:minmax(0,1fr)}#fa-sheet .fa-justo .fa-kv span{overflow:visible;text-overflow:clip;white-space:normal}#fa-sheet .fa-justo .fa-kv b{font-variant-numeric:tabular-nums}#fa-sheet .fa-justo .fa-kv span{color:#94A3B8}#fa-sheet [data-fa-sec=justo] .fa-mut{color:#94A3B8}#fa-sheet .fa-kv b small{color:#94A3B8;font-weight:400;font-size:11.5px}#fa-sheet .fa-mut.fa-av{color:#F59E0B}
#fa-sheet .ev-cross-tab td,#fa-sheet .ev-cross-tab th{white-space:nowrap}
.fa-seg{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px}#fa-sheet .fa-seg button{min-height:40px;border-radius:999px;padding:6px 14px;font-size:13px}#fa-sheet .fa-seg button[aria-selected=true]{background:rgba(245,158,11,.14);border-color:rgba(245,158,11,.45);color:#FBBF24}
@media(max-width:520px){#fa-sheet .fa-grid{grid-template-columns:minmax(0,1fr)}#fa-sheet .fa-kv span{overflow:visible;text-overflow:clip;white-space:normal}}
.fa-pos{color:#10B981!important}.fa-neg{color:#EF4444!important}.fa-mut{color:#64748B;font-size:12px;margin:6px 0 0}
.fa-list,.fa-news{list-style:none;margin:8px 0 0;padding:0}.fa-list li{display:flex;justify-content:space-between;gap:8px;font-size:13px;padding:6px 0;border-bottom:1px solid #1E232E}
.fa-news li{font-size:13px;padding:6px 0;border-bottom:1px solid #1E232E;color:#E2E8F0}
.fa-vig{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end}.fa-vig label{display:flex;flex-direction:column;font-size:12px;color:#64748B;flex:1 1 100px;min-width:0}.fa-vig input{font-size:16px;min-height:40px;padding:6px 8px;border-radius:10px;border:1px solid #1E232E;background:#08090D;color:#fff}
.fa-scroll{overflow-x:auto;margin-top:8px}.fa-comp{border-collapse:collapse;width:100%;font-size:13px}.fa-comp th,.fa-comp td{padding:6px 8px;border-bottom:1px solid #1E232E;white-space:nowrap}.fa-comp th{text-align:left;color:#64748B;font-weight:500}.fa-comp td{text-align:right;color:#fff}.fa-comp thead th{color:#F59E0B;text-align:right}.fa-comp thead th:first-child{text-align:left}
body.fa-on{overflow:hidden}
html.tema-claro #fa-sheet .fa-painel,body.light #fa-sheet .fa-painel{background:#fff;color:#0F172A}`;
d.head.appendChild(css);
w.DiarioFicha=Object.freeze({abrir,fechar,montarEm,soltar,hostAtual:()=>host,abrirFolha:tk=>{const t=norm(tk);if(t)abrirFolha(t)},vigia:vig,conferir,fundamentosLocais:tk=>fund(norm(tk)),futuro:futDe,classe,FUTUROS:FUT,confluenciaDe,sinalDe,ctxRecente,temPar:tk=>{const t=norm(tk);return !!futDe(t)||(!ehBR(t)&&/^[A-Z]{1,5}$/.test(t))||!!w.DiarioEvidenciasEngine?.PARES_ADR?.[t]}});
})(typeof window!=='undefined'?window:globalThis,typeof document!=='undefined'?document:null);
;
/* === src/shared/widget-v1681.js === */
/* v1681 — Widget de cotações e notícias.
 * PC: janelinha que fica por cima de tudo (Picture-in-Picture de documento do Chrome/Edge; sem isso, janela comum).
 *     Usa os mesmos preços do app (DiarioMarketData e Profit) e segue ao vivo com o app minimizado.
 * iPhone: o iOS só aceita widget de app nativo; entregamos um script pronto para o Scriptable (app gratuito), que o
 *     sistema atualiza sozinho a cada 5 a 15 min.
 * Economia (CLAUDE.md §8.2): com o app aberto na frente, não faz nenhum pedido próprio. Fechou a janela, para tudo. */
(function (w) {
  'use strict';
  const d = w.document; if (!d || w.DiarioWidget) return;
  const LISTA = [['^BVSP', 'IBOV', 0], ['WIN', 'Mini índice', 0], ['WDO', 'Mini dólar', 1], ['BRL=X', 'Dólar', 4], ['^GSPC', 'S&P 500', 2], ['^IXIC', 'Nasdaq', 2], ['^VIX', 'VIX', 2], ['BTC-USD', 'Bitcoin', 0], ['GC=F', 'Ouro', 2], ['BZ=F', 'Brent', 2]];
  const ABAS = ['idx', 'fx', 'fut', 'cri', 'cmd'];
  const ROTA = 'https://diario-trader.lucianosilva43567.workers.dev/v1/';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n = (v, c) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
  let jan = null, timer = 0, tListas = 0, tNoticias = 0, noticias = [], ultimo = {};

  function linha([k, nome, casas], agora = Date.now()) {
    let q = null; try { q = w.DiarioMarketData?.get?.(k) || null; } catch {}
    if (!q || !(q.px > 0)) return { k, nome, px: null, txt: '—', d1: null, idade: null };
    const at = Date.parse(q.horarioPreco || q.dadoEm || '') || null;
    return { k, nome, px: q.px, txt: n(q.px, casas), d1: Number.isFinite(q.d1) ? q.d1 : null, idade: at ? Math.max(0, agora - at) : null, fonte: q.fonte || '' };
  }
  /** Rótulo de frescor: ao vivo até 60 s; depois o horário do preço. */
  function frescor(l, agora = Date.now()) {
    if (l.idade == null) return '';
    if (l.idade < 60000) return 'ao vivo';
    return new Date(agora - l.idade).toLocaleString('pt-BR', l.idade > 72e6 ? { day: '2-digit', month: '2-digit' } : { hour: '2-digit', minute: '2-digit' });
  }
  const CSS = `:root{color-scheme:dark;--b:#1d1e22;--c:#26272c;--l:#34353b;--t:#f3f3f1;--m:#9a9ca2}
:root.claro{color-scheme:light;--b:#efeeea;--c:#f8f7f4;--l:#e2e0da;--t:#141518;--m:#66676d}
*{box-sizing:border-box}body{margin:0;background:var(--b);color:var(--t);font:500 12px/1.35 system-ui,-apple-system,"Segoe UI",sans-serif;display:flex;flex-direction:column;height:100vh;overflow:hidden}
header{display:flex;justify-content:space-between;align-items:center;padding:8px 12px;color:var(--m);font-size:11px}header b{color:var(--t);font-size:12px}
main{flex:1;min-height:0;overflow:auto;display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:6px;padding:0 8px 8px;align-content:start}
.q{background:var(--c);border:1px solid var(--l);border-radius:10px;padding:7px 10px;min-width:0}
.q div{display:flex;justify-content:space-between;gap:6px;align-items:baseline}.q span{color:var(--m);font-size:11px;white-space:nowrap}
.q strong{font:700 15px/1.3 ui-monospace,Menlo,Consolas,monospace;font-variant-numeric:tabular-nums}.q em{font-style:normal;font-weight:700;font-variant-numeric:tabular-nums}
.up{color:#22b07d}.dn{color:#e5534b}.claro .up{color:#0b7a53}.claro .dn{color:#b8322b}
.sobe strong{color:#22b07d}.cai strong{color:#e5534b}
footer{border-top:1px solid var(--l);height:34px;display:flex;align-items:center;overflow:hidden;white-space:nowrap}
footer div{display:inline-flex;gap:28px;padding-left:12px;animation:anda var(--dur,60s) linear infinite}footer:hover div,footer:focus-within div{animation-play-state:paused}
footer a{color:var(--t);text-decoration:none}footer a i{font-style:normal;color:var(--m);margin-right:6px}footer a:hover{text-decoration:underline}
@keyframes anda{to{transform:translateX(-50%)}}@media (prefers-reduced-motion:reduce){footer{overflow-x:auto}footer div{animation:none}}`;

  function pinta() {
    if (!jan || jan.closed) return fecha();
    const doc = jan.document, main = doc.querySelector('main'); if (!main) return;
    const agora = Date.now();
    for (const it of LISTA) {
      const l = linha(it, agora); let el = main.querySelector('[data-k="' + it[0] + '"]');
      if (!el) { el = doc.createElement('div'); el.className = 'q'; el.dataset.k = it[0]; el.innerHTML = '<div><span></span><span></span></div><div><strong></strong><em></em></div>'; main.append(el); }
      const [a, b, p, v] = el.querySelectorAll('span,strong,em');
      const poe = (x, t) => { if (x.textContent !== t) x.textContent = t; };
      poe(a, l.nome); poe(b, frescor(l, agora)); poe(p, l.txt);
      poe(v, l.d1 == null ? '' : (l.d1 >= 0 ? '+' : '−') + n(Math.abs(l.d1), 2) + '%'); v.className = l.d1 == null ? '' : l.d1 >= 0 ? 'up' : 'dn';
      const an = ultimo[l.k]; el.className = 'q' + (l.px && an && l.px !== an ? (l.px > an ? ' sobe' : ' cai') : ''); if (l.px) ultimo[l.k] = l.px;
    }
    const h = doc.querySelector('time'), hora = new Date(agora).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo' }); if (h.textContent !== hora) h.textContent = hora;
    const s = doc.querySelector('header span'), fora = !!w.DiarioNuvem?.fora?.(); const tx = fora ? 'nuvem fora · últimos preços' : ''; if (s.textContent !== tx) s.textContent = tx;
  }
  function pintaNoticias() {
    const el = jan?.document?.querySelector('footer div'); if (!el) return;
    const um = noticias.map((x) => `<a href="${esc(x.l)}" target="_blank" rel="noopener noreferrer"><i>${esc(new Date(x.d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }))}</i>${esc(x.t)}</a>`).join('');
    const txt = um ? um + um : '<span>Sem notícias agora.</span>';
    if (el.dataset.h === txt) return; el.dataset.h = txt; el.innerHTML = txt;
    el.style.setProperty('--dur', Math.max(40, noticias.reduce((a, x) => a + x.t.length, 0) / 9) + 's');
  }
  async function dados() {
    if (w.DIARIO_DEMO) return;
    const agora = Date.now(), jget = (u) => w.fetch(ROTA + u, { credentials: 'omit' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    /* App escondido atrás de outra janela: o ciclo normal pausa, então o widget puxa os preços dele. */
    if (d.hidden) {
      try { if (typeof cqPonte === 'function') void cqPonte(false, true); } catch {}
      if (agora - tListas >= 10000) {
        tListas = agora;
        void Promise.all(ABAS.map(async (a) => { const j = await jget('macro?modo=cotacoes&aba=' + a); try { if (Array.isArray(j?.itens) && j.itens.length && typeof CQ !== 'undefined') { const m = w.DiarioPreco?.mesclarItens; if (typeof m === 'function' && Array.isArray(CQ.d[a]?.itens)) j.itens = m(CQ.d[a].itens, j.itens); /* v1805: mais velho não volta */ CQ.d[a] = j; CQ.ts[a] = Date.now(); } } catch {} }));
      }
    }
    if (agora - tNoticias >= 120000) {
      tNoticias = agora; const j = await jget('noticias');
      const l = (j?.itens || []).filter((x) => x?.t && /^https?:\/\//.test(x.l || '')).slice(0, 14); if (l.length) noticias = l; pintaNoticias();
    }
  }
  function fecha() { if (timer) { try { jan?.clearInterval?.(timer); } catch {} clearInterval(timer); } timer = 0; jan = null; ultimo = {}; }
  async function abrir() {
    if (jan && !jan.closed) { try { jan.focus(); } catch {} return true; }
    const tam = { width: 380, height: 420 };
    try { jan = w.documentPictureInPicture ? await w.documentPictureInPicture.requestWindow(tam) : w.open('', 'diario-widget', 'popup,width=380,height=420'); } catch { jan = w.open('', 'diario-widget', 'popup,width=380,height=420'); }
    if (!jan) { try { w.toast?.('O navegador bloqueou a janelinha. Libere pop-ups para este site e tente de novo.'); } catch {} return false; }
    const doc = jan.document; doc.title = 'Diário · Cotações'; doc.documentElement.lang = 'pt-BR'; doc.documentElement.classList.toggle('claro', d.documentElement.dataset.v427Tema === 'claro');
    doc.head.innerHTML = '<style>' + CSS + '</style>'; doc.body.innerHTML = '<header><b>Diário · ao vivo</b><span role="status"></span><time></time></header><main aria-label="Cotações"></main><footer aria-label="Notícias"><div></div></footer>';
    jan.addEventListener('pagehide', fecha, { once: true });
    tListas = 0; tNoticias = 0; pinta(); pintaNoticias(); void dados();
    /* Relógio da própria janelinha: o navegador atrasa os timers de aba escondida. */
    timer = jan.setInterval(() => { void dados(); pinta(); }, 2000);
    return true;
  }
  const IPHONE = `// Diário de Trader — widget para o Scriptable (iPhone). Tamanho médio ou grande.
const R="${ROTA}";
const j=async u=>{const f=FileManager.local(),p=f.joinPath(f.cacheDirectory(),"dt-"+u.replace(/\\W/g,"")+".json");try{const q=new Request(R+u);q.timeoutInterval=12;const x=await q.loadJSON();if(q.response.statusCode!==200)throw 0;f.writeString(p,JSON.stringify(x));return x}catch(e){return f.fileExists(p)?JSON.parse(f.readString(p)):null}};
const L=[["idx",/IBOV$/,"IBOV",0],["fx",/USDBRL$/,"Dólar",3],["idx",/SPX$/,"S&P 500",0],["cri",/BTCUSD/,"Bitcoin",0],["idx",/IXIC$|NDX$/,"Nasdaq",0],["cmd",/GOLD$/,"Ouro",0]];
const m=await j("macro?modo=lote&abas=idx,fx,cri,cmd"),nt=await j("noticias");
const bg=Color.dynamic(new Color("#efeeea"),new Color("#1d1e22")),tx=Color.dynamic(new Color("#141518"),new Color("#f3f3f1")),mu=Color.dynamic(new Color("#66676d"),new Color("#9a9ca2"));
const w=new ListWidget();w.backgroundColor=bg;w.setPadding(12,14,10,14);w.url="https://meudiariotrade.github.io/diario-trader/";
const g=config.widgetFamily==="small"?1:2,cab=w.addStack(),c1=cab.addText("Diário de Trader");c1.font=Font.boldSystemFont(11);c1.textColor=tx;cab.addSpacer();const c2=cab.addText(new Date().toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"}));c2.font=Font.systemFont(11);c2.textColor=mu;w.addSpacer(6);
const itens=L.map(([a,r,n,d])=>{const q=(m?.lote?.[a]?.body?.itens||[]).find(x=>r.test(x.s||""));return q&&q.px>0?{n,p:q.px.toLocaleString("pt-BR",{minimumFractionDigits:d,maximumFractionDigits:d}),v:q.d1}:{n,p:"—",v:null}});
for(let i=0;i<(g===1?3:6);i+=g){const s=w.addStack();s.spacing=14;for(const q of itens.slice(i,i+g)){const c=s.addStack();const a=c.addText(q.n+" ");a.font=Font.systemFont(12);a.textColor=mu;c.addSpacer();const b=c.addText(q.p);b.font=Font.semiboldMonospacedSystemFont(12);b.textColor=tx;b.lineLimit=1;if(q.v!=null){const e=c.addText(" "+(q.v>=0?"+":"−")+Math.abs(q.v).toFixed(2).replace(".",",")+"%");e.font=Font.semiboldSystemFont(11);e.textColor=new Color(q.v>=0?"#22b07d":"#e5534b")}}w.addSpacer(4)}
if(g>1){w.addSpacer(4);for(const x of(nt?.itens||[]).slice(0,config.widgetFamily==="large"?7:2)){const t=w.addText("• "+x.t);t.font=Font.systemFont(11);t.textColor=tx;t.lineLimit=config.widgetFamily==="large"?2:1;t.url=x.l;w.addSpacer(2)}}
w.refreshAfterDate=new Date(Date.now()+5*60000);Script.setWidget(w);if(!config.runsInWidget)await w.presentMedium();Script.complete();`;

  const pc = () => !!w.matchMedia?.('(min-width:901px) and (pointer:fine)').matches;
  function cartao() {
    const host = d.querySelector('#app .dt395-native-mais'); if (!host || d.getElementById('wg1681')) return;
    const s = d.createElement('section'); s.id = 'wg1681'; s.className = 'card';
    s.innerHTML = '<h3>Widget de cotações e notícias</h3>' + (pc()
      ? '<p class="sm mut">Janelinha que fica por cima dos outros programas, com preços ao vivo e as notícias passando.</p><button type="button" class="btn" data-widget1681="abrir">Abrir janelinha</button>'
      : '<p class="sm mut">Cotações e manchetes na Tela de Início do iPhone. O iOS atualiza sozinho a cada 5 a 15 minutos; IBOV com até 15 min de atraso.</p><ol class="sm"><li>Instale o app gratuito <b>Scriptable</b> pela App Store.</li><li>Toque em "Copiar widget", abra o Scriptable, toque em <b>+</b> e cole.</li><li>Na Tela de Início, adicione o widget do Scriptable (médio ou grande) e escolha esse script.</li></ol><button type="button" class="btn" data-widget1681="copiar">Copiar widget</button>');
    const ref = d.getElementById('atl842') || host.querySelector('#dt414-settings'); ref ? ref.after(s) : host.append(s);
  }
  d.addEventListener('click', async (e) => {
    const b = e.target.closest?.('[data-widget1681]'); if (!b) return;
    if (b.dataset.widget1681 === 'abrir') return void abrir();
    try { await w.navigator.clipboard.writeText(IPHONE); b.textContent = 'Copiado'; } catch { const t = d.createElement('textarea'); t.value = IPHONE; t.rows = 6; t.readOnly = true; t.setAttribute('aria-label', 'Código do widget'); b.after(t); t.select(); b.textContent = 'Selecione e copie abaixo'; }
  });
  /* A lista de Cotações redesenha a barra sozinha a cada leitura: o botão entra junto no desenho (htmlBotao). */
  const liga = () => { try { cartao(); } catch {} };
  w.addEventListener('diario:render', liga); d.addEventListener('diario:tela', liga);
  d.readyState === 'loading' ? d.addEventListener('DOMContentLoaded', liga) : liga();
  w.DiarioWidget = Object.freeze({ htmlBotao: () => (pc() ? '<button type="button" class="m624-b" data-widget1681="abrir" title="Janelinha com cotações e notícias por cima dos outros programas">Widget</button>' : ''), abrir, fecha, linha, frescor, liga, IPHONE, LISTA, aberto: () => !!(jan && !jan.closed) });
})(window);
;
