/**
 * v1413 — Motor de Inteligência Editorial do Bom Dia Mercado.
 *
 * Evolui o Bom Dia Mercado de um painel de indicadores para um briefing profissional
 * de inteligência macroeconômica e financeira, mantendo 100% das fontes atuais
 * (TradingView, Selic/IPCA, Curva de DI, Fluxo B3, Máquina do Tempo, Destaques da Mesa
 * e Agenda Econômica), zero Supabase, zero chamadas extras de rede e integração direta
 * com a narração da Rádio do Pregão.
 *
 * v1474 — cada cotação passa pela Inteligência Central de Mercado (DiarioEstadoMercado):
 * futuro só é narrado como "agora" quando está na sessão corrente; índice à vista fechado
 * entra como fechamento anterior, nunca como substituto silencioso do futuro.
 */
import '../../src/shared/sessoes-mercado.js';
import '../../src/shared/estado-mercado.js';

const EM = () => globalThis.DiarioEstadoMercado || null;
/** Classificação central (ou null se a camada não carregou). */
function classificarCota(simbolo, x, agora) {
  const E = EM();
  if (!E) return null;
  try {
    return E.classificar(simbolo, {
      px: x.px, d1: x.d1, priceAt: x.priceAt || x.horarioPreco || null,
      fonte: x.fonte || 'TradingView', modoAtualizacao: x.modoAtualizacao || null, simboloFonte: simbolo,
    }, agora);
  } catch (_) { return null; }
}
/** Cotação da sessão corrente (em pregão, pré, pós, futuros ou atrasada da mesma sessão). */
function daSessaoCorrente(c) {
  if (!c || c.d1 == null) return false;
  const cl = c.classe;
  if (!cl) return !c.defasado;
  if (cl.usavelNarrativa === false) return false;
  return cl.sessao !== 'LAST_CLOSE' && cl.sessao !== 'UNAVAILABLE';
}

const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const nBr = (v, c = 2) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
const lista = (v) => (Array.isArray(v) ? v : []);
const corta = (s, n) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t;
};
const sinal = (v, c = 2) => (v > 0 ? '+' : v < 0 ? '−' : '') + nBr(Math.abs(v), c);
const diaSp = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const horaSp = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
const diaSemSp = (ms) => DIAS[new Date(diaSp(ms) + 'T12:00:00Z').getUTCDay()];
function diaBr(dia) {
  const d = new Date(dia + 'T12:00:00Z');
  return DIAS[d.getUTCDay()] + ' ' + dia.slice(8, 10) + '/' + dia.slice(5, 7);
}

const STOP = new Set([
  'para', 'com', 'sem', 'por', 'das', 'dos', 'que', 'uma', 'uns', 'mais', 'como',
  'sobre', 'entre', 'apos', 'antes', 'pelo', 'pela', 'ante', 'hoje', 'ontem', 'mercado', 'mercados',
]);

const MACRO_SIGLAS = new Set(['fed', 'pib', 'cpi', 'pce', 'dxy', 'bce', 'ecb', 'boj', 'bc']);
function tokensTit(s) {
  const norm = String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/federal\s+reserve/g, 'fed')
    .replace(/banco\s+central/g, 'bc')
    .replace(/[^a-z0-9\s]/g, ' ');
  return new Set(
    norm
      .split(/\s+/)
      .filter((w) => (w.length >= 4 || MACRO_SIGLAS.has(w)) && !STOP.has(w))
  );
}

/** v1815: exportada para a pauta (mesmo fato, uma manchete só). */
export function titSimilar(a, b) {
  const ta = tokensTit(a);
  const tb = tokensTit(b);
  if (!ta.size || !tb.size) return String(a || '').slice(0, 28).toLowerCase() === String(b || '').slice(0, 28).toLowerCase();
  let com = 0;
  for (const w of ta) if (tb.has(w)) com++;
  return com / Math.min(ta.size, tb.size) >= 0.5;
}

const TRAD_AGENDA = [
  [/^interest rate( decision)?$/i, 'Decisão de juros do Fed'],
  [/^fed interest rate decision$/i, 'Decisão de juros do Fed'],
  [/^fomc/i, 'Decisão de juros do Fed (FOMC)'],
  [/^non[- ]farm payrolls$/i, 'Payroll (vagas fora do agro)'],
  [/^cpi\b/i, 'Inflação ao consumidor (CPI)'],
  [/^core cpi\b/i, 'Núcleo da inflação ao consumidor (Core CPI)'],
  [/^pce\b/i, 'Inflação PCE (EUA)'],
];

function traduzTituloAgenda(t, p) {
  const raw = String(t || '').trim();
  if (p === 'US') {
    for (const [re, pt] of TRAD_AGENDA) if (re.test(raw)) return pt;
  }
  return raw;
}

const COTAS_DEF = [
  { re: /^CME_MINI:ES1!$/, key: 'es', nome: 'S&P futuro', casas: 0, pre: '', suf: '', grupo: 'eua', tipo: 'futuro' },
  { re: /^CME_MINI:NQ1!$/, key: 'nq', nome: 'Nasdaq futuro', casas: 0, pre: '', suf: '', grupo: 'eua', tipo: 'futuro' },
  { re: /^SP:SPX$/, key: 'spx', nome: 'S&P 500', casas: 0, pre: '', suf: '', grupo: 'eua', tipo: 'vista' },
  { re: /^NASDAQ:IXIC$/, key: 'ixic', nome: 'Nasdaq', casas: 0, pre: '', suf: '', grupo: 'eua', tipo: 'vista' },
  { re: /^AMEX:EWZ$/, key: 'ewz', nome: 'EWZ (Brasil em NY)', casas: 2, pre: 'US$ ', suf: '', grupo: 'br', tipo: 'vista' },
  { re: /^BMFBOVESPA:WIN1!$/, key: 'win', nome: 'WIN', casas: 0, pre: '', suf: '', grupo: 'br', tipo: 'futuro' },
  { re: /^FX_IDC:USDBRL$/, key: 'usdbrl', nome: 'Dólar à vista', casas: 4, pre: 'R$ ', suf: '', grupo: 'br', tipo: 'vista' },
  { re: /^BMFBOVESPA:WDO1!$/, key: 'wdo', nome: 'Dólar futuro (WDO)', casas: 1, pre: '', suf: '', grupo: 'br', tipo: 'futuro' },
  { re: /^TVC:DXY$/, key: 'dxy', nome: 'DXY', casas: 2, pre: '', suf: '', grupo: 'fx', tipo: 'indice' },
  { re: /^TVC:US10Y$/, key: 'us10y', nome: 'Treasury 10 anos', casas: 3, pre: '', suf: '%', grupo: 'juros', tipo: 'taxa' },
  { re: /^ICEEUR:BRN1!$/, key: 'brent', nome: 'Brent', casas: 2, pre: 'US$ ', suf: '', grupo: 'cmd', tipo: 'futuro' },
  { re: /^SGX:FEF2!$/, key: 'minerio', nome: 'Minério (SGX)', casas: 2, pre: 'US$ ', suf: '', grupo: 'cmd', tipo: 'futuro' },
  { re: /^TVC:GOLD$/, key: 'ouro', nome: 'Ouro', casas: 0, pre: 'US$ ', suf: '', grupo: 'cmd', tipo: 'vista' },
];

export const ADR_LISTA_PADRAO = Object.freeze([
  'EWZ', 'ITUB', 'PBR', 'VALE', 'GGB', 'BBD', 'ABEV', 'SID', 'SUZ', 'WEGZY', 'BBSEY', 'BDORY',
]);

/** v1815: tabela única de nomes das ADRs (a pauta, o Bom Dia, a Rádio e o app leem daqui). */
export const ADR_NOMES_PT = Object.freeze({
  EWZ: 'EWZ (Brasil em NY)',
  ITUB: 'Itaú (ITUB)',
  PBR: 'Petrobras (PBR)',
  VALE: 'Vale (VALE)',
  GGB: 'Gerdau (GGB)',
  BBD: 'Bradesco (BBD)',
  ABEV: 'Ambev (ABEV)',
  SID: 'CSN (SID)',
  SUZ: 'Suzano (SUZ)',
  WEGZY: 'WEG (WEGZY)',
  BBSEY: 'BB Seguridade (BBSEY)', // v1791: BBSEY é a BB Seguridade e BDORY é o Banco do Brasil (estavam trocados)
  BDORY: 'Banco do Brasil (BDORY)',
});

const SESSAO_ROTULO = Object.freeze({
  pre: 'pré-mercado',
  overnight: 'overnight',
  post: 'pós-mercado',
  reg: 'pregão regular',
  closed: 'último fechamento',
});

function partesNY(ms) {
  return Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(ms)).map((p) => [p.type, p.value])
  );
}

function faseNY(ms = Date.now()) {
  const p = partesNY(ms);
  const m = Number(p.hour) * 60 + Number(p.minute);
  if (p.weekday === 'Sat' || (p.weekday === 'Sun' && m < 1200) || (p.weekday === 'Fri' && m >= 1200)) return 'closed';
  if (m < 240 || m >= 1200) return 'overnight';
  if (m < 570) return 'pre';
  if (m < 960) return 'reg';
  return 'post';
}

function chaveNoiteNY(ms) {
  if (faseNY(ms) !== 'overnight') return null;
  const p = partesNY(ms);
  return new Date(Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day) - (Number(p.hour) < 4 ? 1 : 0)))
    .toISOString()
    .slice(0, 10);
}

function mesmoDiaNY(msA, msB) {
  const a = partesNY(msA);
  const b = partesNY(msB);
  return a.year === b.year && a.month === b.month && a.day === b.day;
}

function numVal(v) {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * Resolve um item de /v1/adrs com a mesma regra canônica da tela de Mercado (TraderAdr.view):
 * - Prioriza pré-mercado ativo (calculando variação frente ao fechamento regular anterior se ausente);
 * - Mantém fechamento regular anterior apenas como referência complementar;
 * - Sinaliza atraso e informa explicitamente quando está usando o último fechamento.
 */
export function resolverAtivoAdr(item, agora = Date.now(), metaAdrs = null) {
  if (!item || typeof item !== 'object') return null;
  const s = String(item.s || '').toUpperCase().trim();
  if (!s) return null;

  const regBase = item.regular && typeof item.regular === 'object'
    ? item.regular
    : {
        px: item.state === 'pre' ? numVal(item.base) : numVal(item.px),
        chp: item.state === 'pre' ? null : numVal(item.chp),
        at: null,
        fonte: item.fonte === 'tv' ? 'TradingView' : item.fonte === 'yahoo' ? 'Yahoo Finance' : (metaAdrs?.fonte || 'TradingView'),
        delay: item.atraso ? 'delayed' : 'unknown',
      };

  const regPx = numVal(regBase.px) ?? numVal(item.base) ?? numVal(item.px);
  if (!(regPx > 0)) return null;
  const regChp = numVal(regBase.chp);
  const regAt = regBase.at || null;
  const regTs = regAt ? Date.parse(regAt) : NaN;

  const expected = faseNY(agora);
  const itemPhase = String(item.phase || item.state || metaAdrs?.phase || '').toLowerCase();
  const extras = [
    ['overnight', item.overnight],
    ['pre', item.pre],
    ['post', item.pos],
  ].filter(([, obj]) => obj && numVal(obj.px) > 0);

  let ativa = null;
  for (const [kind, obj] of extras) {
    const tMs = obj.at ? Date.parse(obj.at) : NaN;
    const temTsValido = Number.isFinite(tMs) && tMs <= agora + 6e4;
    const bateJanela = kind === 'overnight'
      ? expected === 'overnight' && temTsValido && chaveNoiteNY(tMs) === chaveNoiteNY(agora) && obj.active === true
      : expected === kind && (temTsValido ? mesmoDiaNY(tMs, agora) : true) && (itemPhase === kind || !itemPhase);
    if (bateJanela) {
      ativa = { ...obj, kind, active: true };
      break;
    }
  }

  // Garante paridade com adrs.mjs quando o endpoint já sinalizou fase 'pre' com preço de pré-mercado válido
  if (!ativa && itemPhase === 'pre' && item.pre && numVal(item.pre.px) > 0) {
    const tMs = item.pre.at ? Date.parse(item.pre.at) : NaN;
    if (!item.pre.at || (Number.isFinite(tMs) && tMs <= agora + 6e4 && mesmoDiaNY(tMs, agora))) {
      ativa = { ...item.pre, kind: 'pre', active: true };
    }
  }

  let px = regPx;
  let d1 = regChp;
  let sessao = itemPhase === 'reg' && expected === 'reg' ? 'reg' : 'closed';
  let ts = Number.isFinite(regTs) ? regTs : null;
  let at = regAt;
  let fonte = regBase.fonte || (item.fonte === 'tv' ? 'TradingView' : 'Yahoo Finance');
  let delayStr = String(regBase.delay || '');

  if (ativa) {
    px = numVal(ativa.px);
    const chpAtiva = numVal(ativa.chp);
    d1 = chpAtiva != null ? chpAtiva : (regPx > 0 ? ((px / regPx) - 1) * 100 : null);
    sessao = ativa.kind;
    const aTs = ativa.at ? Date.parse(ativa.at) : NaN;
    ts = Number.isFinite(aTs) ? aTs : ts;
    at = ativa.at || at;
    fonte = ativa.fonte || fonte;
    delayStr = String(ativa.delay || delayStr);
  }

  const atrasado = delayStr.startsWith('delayed') || Boolean(item.atraso);
  const ehPreMercado = sessao === 'pre';
  const usandoUltimoFechamento = sessao === 'closed';
  const hojeSp = diaSp(agora);
  const diaCot = ts != null ? diaSp(ts) : '';
  const defasado = usandoUltimoFechamento && Boolean(diaCot) && diaCot !== hojeSp;
  const refCurta = defasado && ts != null ? `${diaSemSp(ts)} ${horaSp(ts)}` : '';
  const nome = ADR_NOMES_PT[s] || (item.n && item.n !== s ? `${item.n} (${s})` : s);

  return {
    s,
    key: s.toLowerCase(),
    nome,
    casas: 2,
    pre: 'US$ ',
    suf: '',
    grupo: 'br',
    tipo: s === 'EWZ' ? 'etf' : 'adr',
    px,
    d1,
    ts,
    at,
    diaCot,
    defasado,
    refCurta,
    sessao,
    sessaoRotulo: SESSAO_ROTULO[sessao] || 'último fechamento',
    ehPreMercado,
    usandoUltimoFechamento,
    atrasado,
    fonte,
    fechamentoAnterior: {
      px: regPx,
      d1: regChp,
      at: regAt,
    },
  };
}

export function extrairAdrsPreMercado(adrsResp, agora = Date.now()) {
  const itens = lista(adrsResp?.itens);
  if (!itens.length) return { ewz: null, adrs: [], fonte: null, atraso: false };
  const resolvidos = itens.map((it) => resolverAtivoAdr(it, agora, adrsResp)).filter(Boolean);
  const ewz = resolvidos.find((x) => x.s === 'EWZ') || null;
  const ordem = new Map(ADR_LISTA_PADRAO.map((tk, idx) => [tk, idx]));
  const adrs = resolvidos
    .filter((x) => x.s !== 'EWZ')
    .sort((a, b) => (ordem.get(a.s) ?? 999) - (ordem.get(b.s) ?? 999));
  return {
    ewz,
    adrs,
    fonte: adrsResp?.fonte || ewz?.fonte || adrs[0]?.fonte || 'TradingView',
    atraso: Boolean(adrsResp?.atraso || ewz?.atrasado || adrs.some((a) => a.atrasado)),
  };
}


/* ============================================================================
 * 1. EXTRAÇÃO E CONSISTÊNCIA DE DADOS (Seção 10 e Seção 13)
 * ============================================================================ */

export function extrairCotacoesEstruturadas(mercado, agora = Date.now(), adrsResp = null) {
  const itens = lista(mercado?.mercados?.grupos).flatMap((g) => lista(g?.itens));
  const hojeSp = diaSp(agora);
  const adrPack = extrairAdrsPreMercado(adrsResp, agora);
  const out = [];
  for (const def of COTAS_DEF) {
    if (def.key === 'ewz' && adrPack.ewz) {
      out.push({
        ...def,
        ...adrPack.ewz,
        key: 'ewz',
        nome: def.nome,
      });
      continue;
    }
    const x = itens.find((i) => def.re.test(String(i?.s || '')));
    const px = Number(x?.px);
    const d1 = Number(x?.d1);
    if (!(px > 0)) continue;
    const ts = Date.parse(x.horarioPreco || x.priceAt || '');
    const temHora = Number.isFinite(ts);
    const diaCot = temHora ? diaSp(ts) : '';
    const defasado = temHora && diaCot !== hojeSp;
    const refCurta = defasado ? `${diaSemSp(ts)} ${horaSp(ts)}` : '';
    const usandoUltimoFechamento = def.key === 'ewz' ? (defasado || !adrPack.ewz) : false;
    out.push({
      ...def,
      px,
      d1: Number.isFinite(d1) ? d1 : null,
      ts: temHora ? ts : null,
      diaCot,
      defasado,
      refCurta,
      sessao: def.key === 'ewz' ? 'closed' : null,
      sessaoRotulo: def.key === 'ewz' ? 'último fechamento' : '',
      ehPreMercado: false,
      usandoUltimoFechamento,
      atrasado: String(x?.modoAtualizacao || '').startsWith('delayed'),
      fechamentoAnterior: null,
    });
  }
  // v1474: classificação central por cotação (sessão, data da sessão, rótulo e alertas).
  for (const c of out) {
    const sim = c.key === 'ewz' ? 'EWZ' : String(itens.find((i) => c.re.test(String(i?.s || '')))?.s || c.key);
    const cl = classificarCota(sim, { px: c.px, d1: c.d1, priceAt: c.ts ? new Date(c.ts).toISOString() : null, modoAtualizacao: c.atrasado ? 'delayed_streaming_900' : null }, agora);
    if (!cl) continue;
    c.classe = cl;
    c.sessaoCentral = cl.sessao;
    c.sessaoData = cl.sessaoData || null;
    c.rotuloSessao = cl.rotulo || '';
    c.daSessaoAtual = daSessaoCorrente(c);
    if (c.key !== 'ewz' && cl.sessao === 'LAST_CLOSE' && !c.defasado) {
      // Mesmo dia civil, mas sessão já encerrada (ex.: índice à vista dos EUA às 7h): marca como fechamento.
      c.fechado = true;
    }
  }
  return out;
}

export function verificarConsistenciaBomDia(cots, d, dia) {
  const alertas = [];
  const defasados = cots.filter((c) => c.defasado);
  const atuais = cots.filter((c) => !c.defasado);
  if (defasados.length && atuais.length) {
    alertas.push(
      `Parte das cotações reflete o fechamento anterior (${defasados.slice(0, 3).map((x) => x.nome).join(', ')}) enquanto futuros/câmbio operam com referência mais recente; evite comparar variações sem considerar a janela de cada ativo.`
    );
  }
  const usdVista = cots.find((c) => c.key === 'usdbrl');
  const wdo = cots.find((c) => c.key === 'wdo');
  if (usdVista && wdo && usdVista.d1 != null && wdo.d1 != null && Math.abs(usdVista.d1 - wdo.d1) >= 0.4) {
    alertas.push(
      `Há diferença entre o dólar à vista (${sinal(usdVista.d1)}%) e o contrato futuro WDO (${sinal(wdo.d1)}%), reflexo de janelas distintas de negociação e carregamento de juros.`
    );
  }
  if (!d?.juros?.selic?.v) alertas.push('Dados de Selic/curva de DI indisponíveis no momento.');
  if (!d?.fluxo?.ultimo) alertas.push('Dado de fluxo estrangeiro da B3 ausente nesta atualização.');
  const uFluxo = d?.fluxo?.ultimo?.d;
  if (uFluxo && dia && uFluxo < dia) {
    // Normal na B3 (D+2), apenas registrado como metadado para contextualização na seção de fluxo
  }
  return {
    alertas,
    temDefasagemMista: defasados.length > 0 && atuais.length > 0,
    totalDefasados: defasados.length,
    totalAtuais: atuais.length,
    fuso: 'America/Sao_Paulo (Brasília)',
  };
}

/* ============================================================================
 * 2. MOTOR DE PRIORIZAÇÃO ECONÔMICA DE NOTÍCIAS (Seções 3, 7 e 13)
 * ============================================================================ */

const TEMAS_ORDEM = [
  { id: 'politica_monetaria', titulo: 'Política monetária', pesoBase: 40 },
  { id: 'inflacao_atividade', titulo: 'Inflação e atividade', pesoBase: 32 },
  { id: 'mercados_internacionais', titulo: 'Mercados internacionais', pesoBase: 24 },
  { id: 'brasil', titulo: 'Brasil', pesoBase: 22 },
  { id: 'empresas_outros', titulo: 'Empresas e outros acontecimentos', pesoBase: 14 },
];

function classificarNoticia(titulo, contexto) {
  const t = String(titulo || '');
  const low = t.toLowerCase();

  let tema = 'empresas_outros';
  let impactoEconomico = 15;
  let porque = 'Acompanhe o desdobramento para avaliar efeito sobre preço de ativos específicos.';

  const ehInflacaoDireta = /\b(infla[çc]|ipca|igp-?m|cpi|pce|payroll|desemprego)\b/i.test(low) && !/\b(copom|selic|fed|fomc|federal reserve|bce|ecb|boj|banco central|powell|gal[ií]polo)\b/i.test(low);
  if (!ehInflacaoDireta && /\b(copom|selic|fed|fomc|federal reserve|bce|ecb|boj|banco central|juros|taxa b[aá]sica|ata do copom|powell|gal[ií]polo)\b/i.test(low)) {
    tema = 'politica_monetaria';
    impactoEconomico = 45;
    porque = /\b(copom|selic|gal[ií]polo)\b/i.test(low)
      ? 'Mexe diretamente com a curva de DI, o câmbio e o custo de capital das empresas brasileiras.'
      : 'Altera o custo global do dinheiro, pressionando dólar, Treasuries e apetite a risco mundial.';
  } else if (/\b(infla[çc]|ipca|igp-?m|cpi|pce|payroll|emprego|desemprego|pib|gdp|pmi|varejo|atividade|produ[çc][ãa]o industrial|focus)\b/i.test(low)) {
    tema = 'inflacao_atividade';
    impactoEconomico = 36;
    porque = /\b(infla[çc]|ipca|cpi|pce)\b/i.test(low)
      ? 'Ajuda a calibrar o espaço para manutenção, corte ou alta de juros nas próximas reuniões.'
      : 'Sinaliza o ritmo da atividade econômica e a pressão sobre lucros corporativos e política monetária.';
  } else if (/\b(fiscal|arcabou[çc]o|or[çc]amento|gasto p[uú]blico|tribut|fazenda|haddad|ibovespa|b3|real|brasil|petrobras|vale|bndes|tesouro direto)\b/i.test(low)) {
    tema = 'brasil';
    impactoEconomico = 28;
    porque = /\b(fiscal|arcabou[çc]o|or[çc]amento|fazenda|haddad)\b/i.test(low)
      ? 'Impacta o prêmio de risco soberano, os juros longos (DI) e a trajetória do dólar frente ao real.'
      : 'Relevante para o humor local na B3 e para a precificação dos principais ativos brasileiros.';
  } else if (/\b(wall street|s&p|nasdaq|treasury|treasuries|d[oó]lar|china|europa|petr[oó]leo|brent|opep|min[eé]rio|ouro|tarifa|guerra|geopol[ií]t|eua|estados unidos)\b/i.test(low)) {
    tema = 'mercados_internacionais';
    impactoEconomico = 26;
    porque = /\b(petr[oó]leo|brent|opep|min[eé]rio|china)\b/i.test(low)
      ? 'Afeta commodities com peso relevante no Ibovespa (como petróleo e minério) e termos de troca.'
      : 'Ajuda a definir o apetite global a risco que costuma transbordar para moedas e bolsas emergentes.';
  }

  let bonusBrasil = /\b(brasil|copom|selic|ipca|ibovespa|b3|real|fazenda|petrobras|vale|itau|bradesco|btg)\b/i.test(low) ? 10 : 0;
  let bonusSurpresa = /\b(surpreend|acima do esperado|abaixo do esperado|inesperad|dispara|desaba|recorde|revisa|corte surpresa)\b/i.test(low) ? 12 : 0;
  let bonusEventoDia = 0;
  if (contexto?.temFedHoje && /\b(fed|fomc|federal reserve|powell|juros nos eua)\b/i.test(low)) bonusEventoDia += 18;
  if (contexto?.temCopomHoje && /\b(copom|selic|banco central do brasil)\b/i.test(low)) bonusEventoDia += 18;
  if (contexto?.temInflacaoHoje && /\b(ipca|cpi|pce|infla[çc])\b/i.test(low)) bonusEventoDia += 12;

  return { tema, impactoEconomico, bonusBrasil, bonusSurpresa, bonusEventoDia, porque };
}

export function priorizarNoticiasBomDia(mesa, agora = Date.now(), contexto = {}, horas = 18, max = 6) {
  const ini = agora - horas * 36e5;
  const brutas = lista(mesa?.itens)
    .filter((x) => {
      const ts = Date.parse(x?.ultima || x?.primeira || '');
      return !Number.isFinite(ts) || ts >= ini;
    })
    .map((x) => {
      const titulo = String(x.ia?.titulo_pt || x.titulo || '').trim();
      const ia = Boolean(x.ia?.titulo_pt);
      const ts = Date.parse(x?.ultima || x?.primeira || '') || agora;
      const notaFonte = Number(x.nota) || 0;
      return { titulo, ia, ts, notaFonte };
    })
    // Apenas português (nativo ou traduzido)
    .filter((x) => x.titulo.length >= 12 && (x.ia || /[ãõçáéíóúâêô]/i.test(x.titulo)));

  const pontuadas = brutas.map((x) => {
    const cl = classificarNoticia(x.titulo, contexto);
    const idadeH = Math.max(0, (agora - x.ts) / 36e5);
    const bonusRecencia = Math.max(0, 10 - idadeH * 0.6);
    // Nota da fonte entra apenas como desempate leve (máx 10 pts), jamais domina o impacto econômico
    const desempateFonte = Math.min(10, x.notaFonte * 0.1);
    const scoreEditorial =
      cl.impactoEconomico + cl.bonusBrasil + cl.bonusSurpresa + cl.bonusEventoDia + bonusRecencia + desempateFonte;
    return {
      titulo: corta(x.titulo, 155),
      tema: cl.tema,
      porque: cl.porque,
      scoreEditorial: Math.round(scoreEditorial * 10) / 10,
      ia: x.ia,
    };
  });

  pontuadas.sort((a, b) => b.scoreEditorial - a.scoreEditorial);

  const escolhidas = [];
  for (const item of pontuadas) {
    if (escolhidas.length >= max) break;
    if (escolhidas.some((p) => titSimilar(p.titulo, item.titulo))) continue;
    escolhidas.push(item);
  }
  return escolhidas;
}

export function agruparDestaquesBomDia(noticias) {
  const grupos = [];
  for (const t of TEMAS_ORDEM) {
    const itens = noticias.filter((n) => n.tema === t.id);
    if (itens.length) grupos.push({ id: t.id, titulo: t.titulo, itens });
  }
  return grupos;
}

/* ============================================================================
 * 3. AGENDA ECONÔMICA EXPLICATIVA (Seção 8)
 * ============================================================================ */

function metadadosIndicadorAgenda(titulo, pais) {
  const low = String(titulo || '').toLowerCase();
  // v1803: ata, projeção, TJLP e hipoteca não são a decisão de juros (a TJLP de 31/12 saiu como Copom).
  const naoDecisao = /ata do|minutes|projection|proje[cç][aã]o|tjlp|long[- ]term|mortgage|hipoteca|loan/.test(low);
  if (!naoDecisao && /decis[ãa]o.*fed|fomc|interest rate decision|decis[ãa]o de juros/.test(low) && pais === 'US') {
    return {
      peso: 100,
      bancoCentral: true,
      mede: 'Define a faixa básica de juros dos Estados Unidos e sinaliza a trajetória futura da política monetária americana.',
      impacto: 'Dólar (DXY e USDBRL), Treasuries, bolsas globais e ouro.',
      importancia: 'Evento central do dia',
    };
  }
  if (!naoDecisao && /copom|selic|interest rate decision|decis[ãa]o de juros/.test(low) && pais === 'BR') {
    return {
      peso: 98,
      bancoCentral: true,
      mede: 'Define a taxa básica de juros do Brasil (Selic) e orienta as expectativas para os próximos passos do Banco Central.',
      impacto: 'Curva de DI, dólar, Ibovespa e setores sensíveis a juros (varejo, construção, FIIs).',
      importancia: 'Evento central do dia',
    };
  }
  if (/cpi|ipca|pce|infla|igp-?m/.test(low)) {
    return {
      peso: 88,
      bancoCentral: false,
      mede: 'Mede a variação de preços ao consumidor e a persistência da pressão inflacionária.',
      impacto: 'Curva de juros (Treasuries ou DI), dólar e bolsas.',
      importancia: 'Alta relevância',
    };
  }
  if (/payroll|emprego|desemprego|caged|jolts|adp/.test(low)) {
    return {
      peso: 84,
      bancoCentral: false,
      mede: 'Avalia o ritmo de criação de vagas e o aquecimento do mercado de trabalho.',
      impacto: 'Treasuries, dólar e expectativas para decisões de juros.',
      importancia: 'Alta relevância',
    };
  }
  if (/pib|gdp|ibc-?br|varejo|pmi|produ[çc][ãa]o/.test(low)) {
    return {
      peso: 72,
      bancoCentral: false,
      mede: 'Mede o ritmo de expansão ou desaceleração da atividade econômica.',
      impacto: 'Bolsas, curva de juros e ativos cíclicos.',
      importancia: 'Relevante para atividade',
    };
  }
  if (/focus/.test(low)) {
    return {
      peso: 68,
      bancoCentral: false,
      mede: 'Reúne as projeções medianas do mercado para IPCA, Selic, PIB e câmbio no Brasil.',
      impacto: 'Curva de DI e expectativas de política monetária local.',
      importancia: 'Referência de expectativas',
    };
  }
  return {
    peso: 55,
    bancoCentral: false,
    mede: 'Indicador acompanhado pelo mercado para calibrar o cenário macroeconômico.',
    impacto: 'Câmbio, juros e bolsas conforme eventual desvio frente ao esperado.',
    importancia: 'Monitoramento',
  };
}

export function explicarAgendaBomDia(eventos, dia, juros, max = 8) {
  const evBruto = lista(eventos)
    .filter((e) => e?.em && Number(e.imp) >= 1 && /^(BR|US)$/.test(e.p))
    .map((e) => {
      const ts = Date.parse(e.em);
      const dEv = diaSp(ts);
      const nome = traduzTituloAgenda(e.t, e.p);
      const meta = metadadosIndicadorAgenda(nome, e.p);
      const exp = e.esp ?? e.prev ?? e.forecast ?? e.consenso ?? e.proj ?? null; // v1815: /v1/agenda manda a projeção em proj
      const ant = e.ant ?? e.previous ?? null;
      return {
        dia: dEv,
        hora: horaSp(ts),
        pais: e.p,
        bandeira: e.p === 'BR' ? '🇧🇷' : '🇺🇸',
        nome: corta(nome, 95),
        em: new Date(ts).toISOString(), // v1815: hora do evento para a pauta
        atual: e.atual != null && String(e.atual).trim() !== '' ? String(e.atual).trim() : null,
        expectativa: exp != null && String(exp).trim() !== '' ? String(exp).trim() : null,
        anterior: ant != null && String(ant).trim() !== '' ? String(ant).trim() : null,
        ...meta,
      };
    })
    .filter((e) => e.dia === dia);

  // Garante inclusão do Copom pela data oficial quando cair no dia
  const rCopom = lista(juros?.copom_prob?.reunioes)[0];
  if (rCopom?.decisao === dia && !evBruto.some((e) => /copom/i.test(e.nome))) {
    const meta = metadadosIndicadorAgenda('Decisão do Copom (Selic)', 'BR');
    const cMain = lista(rCopom.cenarios)[0];
    const expCopom = cMain
      ? `${cMain.mov_pb === 0 ? 'manutenção' : (cMain.mov_pb > 0 ? '+' : '−') + Math.abs(cMain.mov_pb) + ' pb'} (${cMain.prob}% na curva de DI)`
      : null;
    evBruto.push({
      dia,
      hora: '18:30',
      pais: 'BR',
      bandeira: '🇧🇷',
      nome: 'Decisão do Copom (Selic)',
      em: new Date(Date.parse(dia + 'T18:30:00-03:00')).toISOString(),
      atual: null,
      expectativa: expCopom,
      anterior: Number(juros?.selic?.v) > 0 ? `${nBr(juros.selic.v, 2)}%` : null,
      ...meta,
    });
  }

  // Deduplica por nome e ordena cronologicamente (destacando bancos centrais no contexto)
  const vistos = new Set();
  const unicos = [];
  for (const e of evBruto.sort((a, b) => a.hora.localeCompare(b.hora) || b.peso - a.peso)) {
    const k = e.pais + ':' + e.nome.toLowerCase();
    if (vistos.has(k)) continue;
    vistos.add(k);
    unicos.push(e);
    if (unicos.length >= max) break;
  }

  const temFedHoje = unicos.some((e) => e.pais === 'US' && e.bancoCentral);
  const temCopomHoje = unicos.some((e) => e.pais === 'BR' && e.bancoCentral);
  const superquarta = temFedHoje && temCopomHoje;
  const temInflacaoHoje = unicos.some((e) => /cpi|ipca|pce|infla/i.test(e.nome));

  return {
    eventos: unicos,
    temFedHoje,
    temCopomHoje,
    superquarta,
    temInflacaoHoje,
    principalEvento: unicos.slice().sort((a, b) => b.peso - a.peso)[0] || null,
  };
}

/* ============================================================================
 * 4. ANÁLISE DOS MERCADOS (Seção 4)
 * ============================================================================ */

export function analisarMercadosBomDia(cots, adrsLista = []) {
  // v1815: taxa (Treasury) anda em pontos-base e não "lidera em alta": fica fora de altas e baixas.
  const comVar = cots.filter((c) => daSessaoCorrente(c) && c.tipo !== 'taxa');
  const subindo = comVar.filter((c) => c.d1 > 0.1).sort((a, b) => b.d1 - a.d1);
  const caindo = comVar.filter((c) => c.d1 < -0.1).sort((a, b) => a.d1 - b.d1);
  const byKey = Object.fromEntries(cots.map((c) => [c.key, c]));

  // v1474: futuro só entra como movimento de agora se estiver na sessão corrente.
  // O índice à vista não substitui o futuro: quando fechado, vira "fechamento anterior".
  const es = daSessaoCorrente(byKey.es) ? byKey.es : (daSessaoCorrente(byKey.spx) ? byKey.spx : null);
  const nq = daSessaoCorrente(byKey.nq) ? byKey.nq : (daSessaoCorrente(byKey.ixic) ? byKey.ixic : null);
  const vistaFechada = [byKey.spx, byKey.ixic].filter((c) => c && c.d1 != null && !daSessaoCorrente(c));
  const ewz = byKey.ewz;
  const usd = byKey.usdbrl;
  const dxy = byKey.dxy;
  const us10y = byKey.us10y;
  const brent = byKey.brent;
  const minerio = byKey.minerio;
  const ouro = byKey.ouro;

  // Resumo das ADRs brasileiras em NY (priorizando pré-mercado quando ativo)
  const adrsComVar = lista(adrsLista).filter((a) => a && a.d1 != null);
  const adrsPre = adrsComVar.filter((a) => a.ehPreMercado);
  const adrsAltas = adrsComVar.filter((a) => a.d1 > 0.1).sort((a, b) => b.d1 - a.d1);
  const adrsBaixas = adrsComVar.filter((a) => a.d1 < -0.1).sort((a, b) => a.d1 - b.d1);
  const mediaAdrs = adrsComVar.length
    ? adrsComVar.reduce((acc, a) => acc + a.d1, 0) / adrsComVar.length
    : null;

  let resumoAdrs = '';
  if (adrsComVar.length) {
    const modoAdrs = adrsPre.length ? 'no pré-mercado de NY' : 'no último fechamento em NY';
    const principais = (adrsBaixas.length > adrsAltas.length ? adrsBaixas : adrsAltas.length ? adrsAltas : adrsComVar)
      .slice(0, 3)
      .map((a) => `${a.nome} ${sinal(a.d1)}%`)
      .join(', ');
    const direcaoAdrs = mediaAdrs != null && mediaAdrs <= -0.25
      ? 'operam em queda'
      : mediaAdrs != null && mediaAdrs >= 0.25
        ? 'operam em alta'
        : 'mostram sinal misto';
    resumoAdrs = `ADRs brasileiras ${direcaoAdrs} ${modoAdrs} (${principais})`;
  }

  // Detecta inversão entre o fechamento anterior e o pré-mercado atual (EWZ ou ADRs)
  let inversaoPreMercado = '';
  if (ewz?.ehPreMercado && ewz.d1 != null && ewz.fechamentoAnterior?.d1 != null) {
    const prev = ewz.fechamentoAnterior.d1;
    if (prev > 0.15 && ewz.d1 < -0.15) {
      inversaoPreMercado = `Apesar de ter fechado em alta no pregão anterior (${sinal(prev)}%), o EWZ vira para queda no pré-mercado (${sinal(ewz.d1)}%), sinalizando abertura mais cautelosa para o Brasil.`;
    } else if (prev < -0.15 && ewz.d1 > 0.15) {
      inversaoPreMercado = `Depois de recuar no fechamento anterior (${sinal(prev)}%), o EWZ reage em alta no pré-mercado (${sinal(ewz.d1)}%), melhorando o humor para a abertura local.`;
    }
  }

  // Dados observados vs. Hipótese explicativa vs. Confirmação/Contradição
  const dados = [];
  if (subindo.length) {
    dados.push(`Lideram em alta: ${subindo.slice(0, 2).map((x) => `${x.nome} (${sinal(x.d1)}%)`).join(' e ')}.`);
  }
  if (caindo.length) {
    dados.push(`Pressionam na baixa: ${caindo.slice(0, 2).map((x) => `${x.nome} (${sinal(x.d1)}%)`).join(' e ')}.`);
  }
  if (resumoAdrs) {
    dados.push(`${resumoAdrs}.`);
  }
  if (vistaFechada.length) {
    dados.push(`Na última sessão à vista em Nova York (${vistaFechada.map((x) => `${x.nome} ${sinal(x.d1)}%`).join(', ')}), um período diferente do dos futuros que negociam agora.`);
  }

  let hipotese = 'Os mercados operam sem direção única, refletindo postura de espera antes dos catalisadores do dia.';
  let confirmacao = 'A confirmação da direção dependerá do alinhamento entre dólar, juros americanos e fluxo nas bolsas à vista.';

  if (es?.d1 != null && es.d1 <= -0.4) {
    if (us10y?.d1 != null && us10y.d1 < -0.3) {
      hipotese = 'O recuo das bolsas acompanhado de alívio nos juros dos Treasuries sugere busca por proteção (flight-to-quality), típico de cautela com crescimento ou risco macro.';
    } else if ((dxy?.d1 != null && dxy.d1 > 0.2) || (us10y?.d1 != null && us10y.d1 > 0.3)) {
      hipotese = 'A combinação de bolsas em queda com dólar/juros americanos mais firmes aponta para pressão de aperto financeiro global sobre ativos de risco.';
    } else {
      hipotese = 'O viés negativo nos índices americanos sinaliza cautela global antes da abertura, com investidores reduzindo exposição a risco.';
    }
    confirmacao = (ouro?.d1 != null && ouro.d1 > 0.2) || (usd?.d1 != null && usd.d1 > 0.2)
      ? 'O movimento encontra confirmação na busca por proteção em dólar/ouro; uma virada nos futuros de NY invalidaria a leitura defensiva.'
      : 'Sem salto expressivo em ouro ou DXY, a queda ainda pode refletir apenas realização localizada — observe a abertura à vista em Nova York.';
  } else if (es?.d1 != null && es.d1 >= 0.4) {
    if (us10y?.d1 != null && us10y.d1 < 0) {
      hipotese = 'A alta das bolsas com alívio na taxa de 10 anos dos EUA indica apetite a risco sustentado por condições financeiras mais leves.';
    } else {
      hipotese = 'Os futuros americanos apontam para abertura construtiva, com apetite a risco predominando no exterior.';
    }
    confirmacao = ewz?.d1 != null && ewz.d1 < -0.2
      ? `Contradição importante: apesar do exterior positivo, o EWZ recua${ewz.ehPreMercado ? ' no pré-mercado' : ''} (${sinal(ewz.d1)}%), sugerindo fator doméstico (fiscal ou juros locais) pesando sobre o Brasil.`
      : 'A continuidade da alta se confirma se o dólar perder força e o volume acompanhar após a abertura de Nova York.';
  } else if (ewz?.ehPreMercado && ewz.d1 != null && Math.abs(ewz.d1) >= 0.5) {
    hipotese = ewz.d1 < 0
      ? `No pré-mercado de Nova York, o EWZ recua (${sinal(ewz.d1)}%)${resumoAdrs ? ` acompanhado pelas ADRs brasileiras` : ''}, indicando pressão vendedora sobre ativos ligados ao Brasil antes da abertura da B3.`
      : `No pré-mercado de Nova York, o EWZ avança (${sinal(ewz.d1)}%)${resumoAdrs ? ` com suporte das ADRs brasileiras` : ''}, sinalizando viés construtivo para a abertura local.`;
  } else if (brent?.d1 != null && Math.abs(brent.d1) >= 1.5) {
    hipotese = `O movimento forte do petróleo Brent (${sinal(brent.d1)}%) ganha protagonismo, com potencial efeito sobre inflação implícita e ações de energia.`;
  } else if (minerio?.d1 != null && Math.abs(minerio.d1) >= 1.5) {
    hipotese = `A oscilação do minério de ferro (${sinal(minerio.d1)}%) tende a ditar o humor do setor de materiais básicos e influenciar o Ibovespa.`;
  }

  if (inversaoPreMercado) {
    hipotese = `${inversaoPreMercado} ${hipotese}`;
  }

  const ewzRotuloResumo = ewz
    ? `${ewz.nome}${ewz.ehPreMercado ? ' no pré-mercado' : ewz.usandoUltimoFechamento ? ' (último fechamento)' : ''} ${sinal(ewz.d1 ?? 0)}%`
    : '';
  const usdRotuloResumo = usd ? `${usd.nome} ${sinal(usd.d1 ?? 0)}%` : '';

  return {
    cotacoes: cots,
    adrs: lista(adrsLista),
    subindo: subindo.slice(0, 3),
    caindo: caindo.slice(0, 3),
    dadosObservados: dados.join(' '),
    hipotese,
    confirmacao,
    inversaoPreMercado,
    resumoAdrs,
    resumoEua: [es, nq].filter(Boolean).map((x) => `${x.nome} ${sinal(x.d1 ?? 0)}%`).join(' e '),
    resumoBr: [ewzRotuloResumo, usdRotuloResumo].filter(Boolean).join(' e '),
  };
}

/* ============================================================================
 * 5. ANÁLISE DE JUROS (CURVA DE DI) E FLUXO ESTRANGEIRO (Seção 5)
 * ============================================================================ */

export function analisarJurosEFluxoBomDia(juros, fluxo) {
  const s = Number(juros?.selic?.v);
  const ipca = Number(juros?.ipca12?.v);
  const juroReal = s > 0 && ipca > 0 ? ((1 + s / 100) / (1 + ipca / 100) - 1) * 100 : null;
  const r = lista(juros?.copom_prob?.reunioes)[0] || null;
  const cenarios = lista(r?.cenarios);

  let diResumo = '';
  let diInterpretacao = '';
  if (r && cenarios.length) {
    const descCenarios = cenarios
      .map((x) => (x.mov_pb === 0 ? 'manter' : (x.mov_pb > 0 ? 'subir ' : 'cortar ') + Math.abs(x.mov_pb) + ' pb') + ' ' + x.prob + '%')
      .join(' · ');
    diResumo = `Copom ${r.nome} (${r.decisao.slice(8, 10)}/${r.decisao.slice(5, 7)}): a curva de DI precifica ${descCenarios} (taxa de mercado, não previsão).`;

    const top = cenarios.slice().sort((a, b) => b.prob - a.prob)[0];
    const acao = top.mov_pb === 0 ? 'manutenção da Selic' : (top.mov_pb > 0 ? `alta de ${top.mov_pb} pb` : `corte de ${Math.abs(top.mov_pb)} pb`);
    if (top.prob >= 75) {
      diInterpretacao = `O cenário de ${acao} já está amplamente incorporado nos preços (${top.prob}%). Uma surpresa viria de decisão fora desse consenso ou de uma mudança relevante no tom do comunicado para as reuniões seguintes.`;
    } else {
      diInterpretacao = `A curva mostra divisão relevante entre os cenários (liderança de ${acao} com ${top.prob}%), o que aumenta a sensibilidade dos juros futuros e do dólar a qualquer sinalização do Banco Central.`;
    }
  }

  let fluxoResumo = '';
  let fluxoInterpretacao = '';
  const u = fluxo?.ultimo;
  const est = Number(u?.est);
  const mes = Number(fluxo?.mes);
  if (u && Number.isFinite(est)) {
    const dataRef = `${u.d.slice(8, 10)}/${u.d.slice(5, 7)}`;
    const absBi = Math.abs(est) / 1e3;
    fluxoResumo = `Estrangeiro na B3 (ref. ${dataRef}): ${est >= 0 ? 'entrada' : 'saída'} de R$ ${nBr(absBi, 2)} bi${Number.isFinite(mes) ? ` · acumulado no mês: ${mes >= 0 ? '+' : '−'}R$ ${nBr(Math.abs(mes) / 1e3, 2)} bi` : ''}.`;
    const intensidade = absBi >= 1.0 ? 'expressivo' : absBi >= 0.4 ? 'moderado' : 'discreto';
    const coerenciaMes = Number.isFinite(mes) && Math.sign(mes) === Math.sign(est)
      ? 'em linha com a tendência acumulada do mês'
      : 'em direção oposta ao acumulado mensal';
    fluxoInterpretacao = `Movimento diário ${intensidade}, ${coerenciaMes}. Por ser um dado defasado (liquidação B3), serve como termômetro de posicionamento e não prova causalidade isolada para o pregão de hoje.`;
  }

  return {
    selic: s > 0 ? s : null,
    ipca12: ipca > 0 ? ipca : null,
    juroReal,
    diResumo,
    diInterpretacao,
    fluxoResumo,
    fluxoInterpretacao,
  };
}

/* ============================================================================
 * 6. MÁQUINA DO TEMPO EXPLICADA COM LIMITAÇÕES (Seção 6)
 * ============================================================================ */

const EXPLICA_TERMOMETRO = {
  brasil: 'estresse local (juros, câmbio e bolsa BR)',
  global: 'tensão financeira global (volatilidade e crédito)',
  juros: 'pressão na curva de juros',
  cambio: 'estresse cambial',
  noticias: 'intensidade de manchetes adversas',
  crises: 'proximidade com padrões de crise',
  guerras: 'tensão geopolítica',
};

export function analisarMaquinaTempoBomDia(extremos) {
  if (!extremos || typeof extremos !== 'object') return null;
  const inds = lista(extremos.indices).filter((x) => x && Number.isFinite(Number(x.valor)));
  const anLista = lista(extremos.maquina?.hojeVsPassado);
  const an = anLista[0] || null;
  if (!inds.length && !an) return null;

  const termometros = inds.slice(0, 5).map((x) => {
    const id = String(x.id || '').toLowerCase();
    const nome = String(x.categoria || x.titulo || x.id || '').replace(/ ·.*/, '').trim();
    const valor = Number(x.valor);
    const status = x.status?.rot || (valor >= 70 ? 'ALTO' : valor >= 45 ? 'MODERADO' : 'BAIXO');
    const signif = EXPLICA_TERMOMETRO[id] || 'nível relativo frente ao histórico';
    return { nome, valor, status, signif };
  });

  let hojeVsPassado = null;
  if (an && an.d) {
    const dep = an.depois || {};
    const resultados = [];
    if (Number.isFinite(Number(dep.ibov?.s4))) resultados.push(`IBOV ${sinal(Number(dep.ibov.s4), 1)}%`);
    if (Number.isFinite(Number(dep.spx?.s4))) resultados.push(`S&P ${sinal(Number(dep.spx.s4), 1)}%`);
    if (Number.isFinite(Number(dep.brl?.s4))) resultados.push(`Dólar ${sinal(Number(dep.brl.s4), 1)}%`);

    // Dispersão entre os análogos quando há mais de 1 período semelhante
    let dispersaoTxt = '';
    const ibovVals = anLista.map((x) => Number(x?.depois?.ibov?.s4)).filter(Number.isFinite);
    if (ibovVals.length >= 2) {
      const minV = Math.min(...ibovVals);
      const maxV = Math.max(...ibovVals);
      dispersaoTxt = `Entre os ${ibovVals.length} períodos mais parecidos, o retorno de 1 mês do IBOV variou de ${sinal(minV, 1)}% a ${sinal(maxV, 1)}% (alta dispersão histórica).`;
    } else {
      dispersaoTxt = 'Com base no análogo principal, a dispersão entre episódios históricos costuma ser ampla.';
    }

    const obsTotal = Number(extremos.maquina?.totalSemanas || extremos.meta?.semanas || 0);
    const periodoBase = extremos.maquina?.periodo || '2007–hoje';

    hojeVsPassado = {
      mes: an.d.slice(0, 7),
      similaridade: an.sim,
      resultados1m: resultados.join(' · '),
      metodo: `Similaridade calculada comparando o estado atual dos mercados com a base histórica (${periodoBase}${obsTotal > 0 ? `, ${obsTotal} semanas observadas` : ''}).`,
      dispersao: dispersaoTxt,
      limitacao: 'Similaridade histórica não representa probabilidade de repetição nem garantia de comportamento futuro — regimes fiscais, monetários e de liquidez mudam entre ciclos.',
    };
  }

  return { termometros, hojeVsPassado };
}

/* ============================================================================
 * 7. ABERTURA E CONCLUSÃO EDITORIAIS (Seções 2 e 9)
 * ============================================================================ */

function gerarAberturaEditorial({ agenda, mercados, jurosFluxo, noticias, consistencia }) {
  const paragrafos = [];

  // Parágrafo 1: Principal acontecimento do dia
  if (agenda.superquarta) {
    paragrafos.push(
      `O pregão entra em modo de <b>Superquarta</b>, com as decisões de juros do Federal Reserve e do Copom concentrando as atenções do dia. Em sessões desse porte, a precificação tende a permanecer travada até a divulgação dos comunicados, com foco maior na sinalização para os próximos passos do que apenas na taxa anunciada.`
    );
  } else if (agenda.temFedHoje) {
    paragrafos.push(
      `A decisão de juros do <b>Federal Reserve</b> é o eixo central do dia para os mercados globais. Investidores acompanham não só a taxa definida, mas principalmente o tom do comunicado sobre inflação e ritmo de política monetária nos Estados Unidos.`
    );
  } else if (agenda.temCopomHoje) {
    paragrafos.push(
      `O destaque central do dia no Brasil é a decisão do <b>Copom</b> sobre a taxa Selic. Com boa parte do cenário já refletida na curva de DI, o mercado deve reagir sobretudo a eventuais surpresas no comunicado e no balanço de riscos.`
    );
  } else if (agenda.temInflacaoHoje && agenda.principalEvento) {
    paragrafos.push(
      `A divulgação de <b>${esc(agenda.principalEvento.nome)}</b> comanda a agenda de hoje, funcionando como teste direto para as apostas de juros. Qualquer desvio relevante frente ao esperado tende a reprecificar rapidamente a curva de juros e o câmbio.`
    );
  } else if (noticias[0]) {
    paragrafos.push(
      `O principal tema que guia a abertura é: <b>${esc(noticias[0].titulo)}</b>. ${esc(noticias[0].porque)}`
    );
  } else {
    paragrafos.push(
      `O mercado inicia o dia avaliando o balanço entre o humor externo, a curva de juros doméstica e o posicionamento de fluxo na B3, em uma sessão sem decisão de banco central no radar imediato.`
    );
  }

  // Parágrafo 2: Cenário internacional (síntese limpa, sem repetir a seção Mercados)
  if (mercados.resumoEua || mercados.subindo.length || mercados.caindo.length) {
    const tomExt = mercados.caindo.length > mercados.subindo.length
      ? 'o viés predominante é de cautela antes da abertura à vista em Nova York'
      : mercados.subindo.length > mercados.caindo.length
        ? 'predomina o apetite a risco na largada dos negócios externos'
        : 'os ativos externos operam sem direção única, em compasso de espera';
    paragrafos.push(
      `No cenário internacional, ${mercados.resumoEua ? `os referenciais americanos registram ${esc(mercados.resumoEua)} e ` : ''}${tomExt}.`
    );
  }

  // Parágrafo 3: Cenário brasileiro (sempre refletindo o pré-mercado atual de EWZ e ADRs quando disponível)
  const partesBr = [];
  if (mercados.resumoBr) partesBr.push(`ativos ligados ao Brasil mostram ${esc(mercados.resumoBr)}`);
  if (mercados.resumoAdrs) partesBr.push(esc(mercados.resumoAdrs));
  if (jurosFluxo.selic && jurosFluxo.juroReal != null) {
    partesBr.push(`com Selic em ${nBr(jurosFluxo.selic, 2)}% e juro real de ${nBr(jurosFluxo.juroReal, 2)}%`);
  }
  if (jurosFluxo.fluxoResumo) {
    partesBr.push(`enquanto o capital estrangeiro registrou ${esc(jurosFluxo.fluxoResumo.replace(/^Estrangeiro na B3\s*/i, '').replace(/\.$/, ''))}`);
  }
  if (partesBr.length) {
    const notaInversao = mercados.inversaoPreMercado ? ` ${esc(mercados.inversaoPreMercado)}` : '';
    paragrafos.push(`No Brasil, ${partesBr.join(', ')}.${notaInversao}`);
  }

  // Parágrafo 4: Principal risco e eventos a acompanhar
  const eventosChave = agenda.eventos.slice(0, 3).map((e) => e.nome).join(', ');
  const risco = agenda.superquarta || agenda.temFedHoje || agenda.temCopomHoje
    ? 'O principal risco do dia é uma comunicação mais dura que o precificado pelas curvas de juros, capaz de puxar dólar e taxas longas simultaneamente.'
    : agenda.temInflacaoHoje
      ? 'O principal risco é uma leitura de inflação acima das projeções, reduzindo o espaço percebido para alívio monetário.'
      : 'O principal risco segue ligado a ruídos fiscais ou surpresas externas em juros e commodities que alterem o apetite global a risco.';
  const acompanhamento = eventosChave
    ? `Merecem acompanhamento hoje: ${esc(eventosChave)}.`
    : 'Sem grandes divulgações na agenda de hoje, o foco recai sobre a abertura à vista em Nova York e o noticiário corporativo e fiscal.';
  paragrafos.push(`${risco} ${acompanhamento}${consistencia.temDefasagemMista ? ' Atenção: há cotações de fechamento anterior convivendo com ativos em negociação.' : ''}`);

  return paragrafos;
}

function gerarConclusaoEditorial({ agenda, mercados, jurosFluxo }) {
  const pontos = [];
  if (agenda.superquarta) {
    pontos.push('Reação coordenada entre Treasuries, DXY e curva de DI após as decisões do Fed e do Copom.');
  } else if (agenda.temFedHoje) {
    pontos.push('Tom do comunicado do Federal Reserve e impacto imediato nos Treasuries de 10 anos e no dólar.');
  } else if (agenda.temCopomHoje) {
    pontos.push('Eventual ajuste na curva de DI diante do comunicado do Copom sobre o ritmo futuro da Selic.');
  } else if (agenda.temInflacaoHoje) {
    pontos.push('Desvio da inflação frente ao esperado e reprecificação imediata dos juros futuros.');
  } else {
    pontos.push('Direção dos índices americanos na abertura à vista e comportamento do Treasury de 10 anos.');
  }

  pontos.push(
    jurosFluxo.fluxoResumo
      ? 'Continuidade ou reversão do fluxo estrangeiro na B3 frente ao comportamento do dólar.'
      : 'Relação entre dólar, EWZ e curva de DI na formação de preço da abertura local.'
  );
  pontos.push('Comportamento de petróleo (Brent) e minério de ferro como vetor para as blue chips da B3.');

  const ativosSensiveis = agenda.superquarta || agenda.temCopomHoje
    ? 'Curva de DI, dólar (USDBRL/WDO), Ibovespa/WIN, bancos, varejo e FIIs.'
    : agenda.temFedHoje
      ? 'Treasuries, DXY, S&P 500, Nasdaq, ouro e moedas emergentes (incluindo o real).'
      : 'Ibovespa/WIN, dólar, DI futuro, ações de commodities e índices de Nova York.';

  const oQueSurpreende = agenda.superquarta || agenda.temFedHoje || agenda.temCopomHoje
    ? 'Decisão divergente do consenso precificado na curva ou mudança abrupta no balanço de riscos dos bancos centrais.'
    : 'Revisão relevante em indicadores de inflação/atividade ou virada brusca do dólar e das taxas americanas.';

  return {
    pontosAtencao: pontos.slice(0, 3),
    ativosSensiveis,
    oQueSurpreende,
    confirmacaoInvalidacao: agenda.superquarta || agenda.temFedHoje || agenda.temCopomHoje
      ? 'A leitura inicial se confirma se juros futuros e dólar acompanharem o tom dos comunicados; uma reversão brusca após as coletivas invalida o movimento de abertura.'
      : 'A leitura inicial ganha força se o pregão à vista em Nova York e a curva de DI confirmarem a direção da manhã; divergência entre dólar e bolsas enfraquece a tendência.',
  };
}

/* ============================================================================
 * 8. ORQUESTRADOR PRINCIPAL + FORMATADOR HTML + PONTE PARA NARRAÇÃO
 * ============================================================================ */

export function gerarBriefingEditorialBomDia(d, dia, agora = Date.now()) {
  const adrPack = extrairAdrsPreMercado(d?.adrs, agora);
  const cots = extrairCotacoesEstruturadas(d?.mercado, agora, d?.adrs);
  if (cots.length < 3) return null;

  const agenda = explicarAgendaBomDia(d?.agenda, dia, d?.juros);
  const noticias = priorizarNoticiasBomDia(d?.mesa, agora, agenda, 18, 6);
  const destaquesAgrupados = agruparDestaquesBomDia(noticias);
  const mercados = analisarMercadosBomDia(cots, adrPack.adrs);
  const jurosFluxo = analisarJurosEFluxoBomDia(d?.juros, d?.fluxo);
  const maquinaTempo = analisarMaquinaTempoBomDia(d?.extremos);
  const consistencia = verificarConsistenciaBomDia(cots, d, dia);
  const abertura = gerarAberturaEditorial({ agenda, mercados, jurosFluxo, noticias, consistencia });
  const conclusao = gerarConclusaoEditorial({ agenda, mercados, jurosFluxo });

  // Resumo estruturado compartilhado com a Rádio do Pregão (Seção 11)
  const resumoParaNarracao = {
    dia,
    superquarta: agenda.superquarta,
    temFedHoje: agenda.temFedHoje,
    temCopomHoje: agenda.temCopomHoje,
    temInflacaoHoje: agenda.temInflacaoHoje,
    tesePrincipal: abertura[0].replace(/<[^>]+>/g, ''),
    cenarioInternacional: (abertura[1] || '').replace(/<[^>]+>/g, ''),
    cenarioBrasil: (abertura[2] || '').replace(/<[^>]+>/g, ''),
    riscoPrincipal: (abertura[3] || '').replace(/<[^>]+>/g, ''),
    conclusaoPontos: conclusao.pontosAtencao,
    ativosSensiveis: conclusao.ativosSensiveis,
    ewzPreMercado: adrPack.ewz
      ? {
          px: adrPack.ewz.px,
          d1: adrPack.ewz.d1,
          sessao: adrPack.ewz.sessao,
          ehPreMercado: adrPack.ewz.ehPreMercado,
          atrasado: adrPack.ewz.atrasado,
          fechamentoAnterior: adrPack.ewz.fechamentoAnterior,
          fonte: adrPack.ewz.fonte,
        }
      : null,
    adrsPreMercado: adrPack.adrs.map((a) => ({
      s: a.s,
      nome: a.nome,
      px: a.px,
      d1: a.d1,
      sessao: a.sessao,
      ehPreMercado: a.ehPreMercado,
      atrasado: a.atrasado,
      fechamentoAnterior: a.fechamentoAnterior,
      fonte: a.fonte,
    })),
    destaquesPrioritarios: noticias.slice(0, 3).map((n) => ({ titulo: n.titulo, tema: n.tema, porque: n.porque })),
    agendaPrincipal: agenda.eventos.slice(0, 4).map((e) => ({
      hora: e.hora,
      pais: e.pais,
      nome: e.nome,
      mede: e.mede,
      expectativa: e.expectativa,
      anterior: e.anterior,
      impacto: e.impacto,
    })),
  };

  return {
    versao: 'v1413',
    dia,
    noticias, // v1791: lista priorizada, usada pelo Bom Dia curto
    abertura,
    mercados,
    jurosFluxo,
    maquinaTempo,
    destaquesAgrupados,
    agenda,
    conclusao,
    consistencia,
    resumoParaNarracao,
  };
}

/** Formata o briefing editorial em HTML limpo para Telegram (Seção 13: zero notas numéricas, zero poluição de horários). */
export function formatarBomDiaEditorialHtml(b, dia, agora = Date.now()) {
  if (!b) return '';
  const L = [];
  L.push(`☀️ <b>Bom Dia Mercado</b> · ${esc(diaBr(dia))}`, '');

  // 1. Abertura editorial (3 a 4 parágrafos)
  for (const p of b.abertura) L.push(p, '');

  // Helper de formatação para EWZ e ADRs (pré-mercado, atraso, fechamento anterior complementar ou último fechamento)
  const formatarLinhaAdr = (c) => {
    const varTxt = c.d1 != null ? ` (${sinal(c.d1)}%)` : '';
    const tags = [];
    if (c.ehPreMercado) {
      tags.push(c.atrasado ? 'pré-mercado · atrasada' : 'pré-mercado');
    } else if (c.sessao === 'overnight' || c.sessao === 'post') {
      tags.push(c.atrasado ? `${c.sessaoRotulo} · atrasada` : c.sessaoRotulo);
    } else if (c.usandoUltimoFechamento) {
      tags.push(c.atrasado ? 'último fechamento · atrasada' : 'último fechamento');
    } else if (c.atrasado) {
      tags.push('atrasada');
    }
    const fechAnt = c.ehPreMercado && c.fechamentoAnterior?.px > 0
      ? `fech. ant. US$ ${nBr(c.fechamentoAnterior.px, 2)}${c.fechamentoAnterior.d1 != null ? ` (${sinal(c.fechamentoAnterior.d1)}%)` : ''}`
      : '';
    const refTxt = c.refCurta ? ` <i>ref. ${esc(c.refCurta)}</i>` : '';
    const meta = [...tags, fechAnt].filter(Boolean).join(' · ');
    const metaTxt = meta ? ` <i>${esc(meta)}</i>` : '';
    return `• ${esc(c.nome)}: <code>${c.pre}${nBr(c.px, c.casas)}${c.suf}</code>${varTxt}${refTxt}${metaTxt}`;
  };

  // 2. Mercados (cotações limpas — pré-mercado para EWZ/ADRs, horário só quando houver defasagem de dia anterior — + leitura integrada)
  L.push('<b>📈 Mercados</b>');
  for (const c of b.mercados.cotacoes) {
    if (c.key === 'ewz' && (c.ehPreMercado || c.sessao === 'overnight' || c.sessao === 'post' || c.usandoUltimoFechamento || c.atrasado)) {
      L.push(formatarLinhaAdr(c));
      continue;
    }
    const varTxt = c.d1 != null ? ` (${sinal(c.d1)}%)` : '';
    const refTxt = c.refCurta ? ` <i>ref. ${esc(c.refCurta)}</i>` : '';
    // v1474: sessão central na linha (fechamento anterior / atrasada), sem poluir quem está em pregão.
    const sc = c.sessaoCentral;
    const tagSessao = !c.refCurta && (c.fechado || sc === 'LAST_CLOSE') ? ' <i>últ. fechamento</i>'
      : sc === 'DELAYED' ? ' <i>atrasada</i>'
        : sc === 'UNAVAILABLE' ? ' <i>sem horário</i>' : '';
    L.push(`• ${esc(c.nome)}: <code>${c.pre}${nBr(c.px, c.casas)}${c.suf}</code>${varTxt}${refTxt}${tagSessao}`);
  }
  if (lista(b.mercados.adrs).length) {
    L.push('', '<b>🇧🇷 ADRs brasileiras em NY</b>');
    for (const adr of b.mercados.adrs) {
      L.push(formatarLinhaAdr(adr));
    }
  }
  if (b.mercados.dadosObservados) L.push(`<i>Dados:</i> ${esc(b.mercados.dadosObservados)}`);
  L.push(`<i>Leitura:</i> ${esc(b.mercados.hipotese)}`);
  L.push(`<i>Confirmação:</i> ${esc(b.mercados.confirmacao)}`);

  if (b.consistencia.alertas.length) {
    L.push(`<i>Consistência:</i> ${esc(b.consistencia.alertas[0])}`);
  }

  // 3. Juros e fluxo
  const jf = b.jurosFluxo;
  if (jf.selic || jf.diResumo || jf.fluxoResumo) {
    L.push('', '<b>🏦 Juros e fluxo</b>');
    if (jf.selic) {
      L.push(
        `• Selic: <code>${nBr(jf.selic, 2)}%</code>${jf.ipca12 ? ` · IPCA 12m: <code>${nBr(jf.ipca12, 2)}%</code>` : ''}${jf.juroReal != null ? ` · juro real: <code>${nBr(jf.juroReal, 2)}%</code>` : ''}`
      );
    }
    if (jf.diResumo) {
      L.push(`• ${esc(jf.diResumo)}`);
      if (jf.diInterpretacao) L.push(`  <i>${esc(jf.diInterpretacao)}</i>`);
    }
    if (jf.fluxoResumo) {
      L.push(`• ${esc(jf.fluxoResumo)}`);
      if (jf.fluxoInterpretacao) L.push(`  <i>${esc(jf.fluxoInterpretacao)}</i>`);
    }
  }

  // 4. Máquina do Tempo explicada
  if (b.maquinaTempo) {
    L.push('', '<b>⏳ Máquina do Tempo</b>');
    if (b.maquinaTempo.termometros.length) {
      const resumoT = b.maquinaTempo.termometros
        .map((t) => `${esc(t.nome)} <code>${nBr(t.valor, 0)}</code> (${esc(t.status.toLowerCase())})`)
        .join(' · ');
      L.push(`• Termômetros: ${resumoT}`);
      const tTop = b.maquinaTempo.termometros[0];
      if (tTop) L.push(`  <i>O termômetro ${esc(tTop.nome)} mede ${esc(tTop.signif)}.</i>`);
    }
    const hv = b.maquinaTempo.hojeVsPassado;
    if (hv) {
      L.push(
        `• <b>Hoje × Passado</b>: período mais próximo <b>${esc(hv.mes)}</b> · <code>${esc(hv.similaridade)}%</code>${hv.resultados1m ? ` — 1 mês depois: ${hv.resultados1m}` : ''}`
      );
      L.push(`  <i>${esc(hv.metodo)} ${esc(hv.dispersao)} ${esc(hv.limitacao)}</i>`);
    }
  }

  // 5. Destaques da mesa agrupados por tema (sem notas numéricas)
  if (b.destaquesAgrupados.length) {
    L.push('', '<b>🔎 Destaques da mesa</b>');
    for (const grp of b.destaquesAgrupados) {
      L.push(`<u>${esc(grp.titulo)}</u>`);
      for (const it of grp.itens) {
        L.push(`• <b>${esc(it.titulo)}</b> — ${esc(it.porque)}`);
      }
    }
  }

  // 6. Agenda econômica explicativa
  L.push('', '<b>🗓️ Agenda de hoje (Brasília)</b>');
  if (!b.agenda.eventos.length) {
    L.push('• Sem divulgação de alto impacto no Brasil e nos EUA hoje.');
  } else {
    for (const e of b.agenda.eventos) {
      const destaque = e.bancoCentral ? ' <b>[Destaque]</b>' : '';
      const nums = [e.expectativa ? `esp. ${e.expectativa}` : '', e.anterior ? `ant. ${e.anterior}` : ''].filter(Boolean).join(' · ');
      L.push(`• <code>${esc(e.hora)}</code> ${e.bandeira} ${esc(e.nome)}${destaque}${nums ? ` (${esc(nums)})` : ''}`);
      L.push(`  <i>${esc(e.mede)} Impacto: ${esc(e.impacto)}</i>`);
    }
  }

  // 7. Conclusão editorial
  L.push('', '<b>🧭 Conclusão editorial</b>');
  for (const pt of b.conclusao.pontosAtencao) L.push(`• ${esc(pt)}`);
  L.push(`• <b>Ativos mais sensíveis:</b> ${esc(b.conclusao.ativosSensiveis)}`);
  L.push(`• <b>O que pode surpreender:</b> ${esc(b.conclusao.oQueSurpreende)}`);
  L.push(`• <b>Confirmação ou invalidação:</b> ${esc(b.conclusao.confirmacaoInvalidacao)}`);

  // Rodapé limpo (preserva referências esperadas nos testes e transparência editorial)
  L.push(
    '',
    `<i>Montado pelo código às ${esc(horaSp(agora))} (Brasília) com cotações atrasadas do TradingView, Selic/IPCA e curva de DI, fluxo da B3, Máquina do Tempo e agenda econômica. Títulos de fontes em inglês traduzidos por IA. Informativo, sem recomendação de compra ou venda.</i>`
  );
  return L.join('\n');
}
