/**
 * v1341 — Máquina do Tempo: motor histórico determinístico (zero chamadas extras ao Yahoo, zero Supabase).
 * Calcula a partir das mesmas séries semanais já coletadas em extremos-v1329.mjs:
 *  1) Catálogo de eventos reais (2008–hoje) em 5 categorias: Crises, Juros, Guerras, Notícias e Eleições
 *     (v1347: inícios de ciclo de juros após jul/2025 entram sozinhos, a partir das taxas oficiais)
 *     com reação real (1 sem, 1 mês, 3 meses, pior queda e tempo de recuperação) em IBOV, S&P 500, Dólar, Ouro e BTC
 *  2) Ciclos de Juros (Selic e Fed Funds 2019–2026) com fases (alta, pausa, corte), marcador "estamos aqui"
 *     e comportamento real dos ativos em cada ciclo
 *  3) Comparador "Hoje × Passado": encontra as 3 semanas históricas mais parecidas nos 5 termômetros
 *     e mostra o que aconteceu nas 4 e 12 semanas seguintes
 *  4) "Da última vez que…": reação média histórica em choques de Payroll, CPI e Copom
 */

import { COPOM } from './juros.mjs';
import { FOMC_DATAS, buscarDecisoesOficiais, aplicarDecisao, fraseDecisao } from './juros-decisoes-v1456.mjs';

const rd = (v, c = 1) => (Number.isFinite(v) ? Math.round(v * 10 ** c) / 10 ** c : null);

export const EVENTOS_HISTORICOS = Object.freeze([
  // ── 2026 ──
  { id: 'payroll_dez_2026', d: '2026-12-04', cat: 'noticia', titulo: 'Payroll negativo nos EUA', resumo: 'Criação de vagas nos EUA veio negativa e derrubou bolsas globais em dezembro.' },
  { id: 'eleicao_br_2026', d: '2026-10-26', cat: 'eleicao', titulo: 'Choque eleitoral no Brasil', resumo: 'Pico do estresse Brasil desde 2020 com forte reprecificação de bolsa e câmbio.' },
  { id: 'oriente_medio_2026', d: '2026-03-02', cat: 'guerra', titulo: 'Escalada no Oriente Médio', resumo: 'Tensão geopolítica elevou petróleo, ouro e aversão global ao risco.' },
  // ── 2025 ──
  { id: 'selic_15_2025', d: '2025-06-18', cat: 'juros', titulo: 'Selic atinge 15,00% ao ano', resumo: 'Copom leva a taxa básica ao maior patamar em quase duas décadas.' },
  { id: 'tarifaco_2025', d: '2025-04-02', cat: 'noticia', titulo: 'Tarifaço dos EUA (Liberation Day)', resumo: 'Maior pico de estresse em Wall Street desde 2020 com tarifas globais.' },
  // ── 2024 ──
  { id: 'fiscal_br_2024', d: '2024-12-16', cat: 'crise', titulo: 'Estresse Fiscal Brasil', resumo: 'Dólar rompe R$ 6,20 e juros futuros disparam após pacote fiscal frustrar o mercado.' },
  { id: 'trump_2024', d: '2024-11-06', cat: 'eleicao', titulo: 'Vitória de Donald Trump (2024)', resumo: 'Rali em ações EUA, dólar global e Bitcoin; pressão sobre emergentes.' },
  { id: 'copom_alta_2024', d: '2024-09-18', cat: 'juros', titulo: 'Copom volta a subir a Selic', resumo: 'Início do novo ciclo de aperto monetário no Brasil (10,50% → 15,00%).' },
  { id: 'fed_corte_2024', d: '2024-09-18', cat: 'juros', titulo: 'Fed inicia cortes de juros (-50 bps)', resumo: 'Primeiro corte nos EUA desde 2020 após ciclo de juros em 5,50%.' },
  { id: 'carry_iene_2024', d: '2024-08-05', cat: 'crise', titulo: 'Desmonte do Carry Trade no Iene', resumo: 'BoJ sobe juros, Nikkei desaba 12% em um dia e VIX dispara acima de 60.' },
  { id: 'ira_israel_2024', d: '2024-04-15', cat: 'guerra', titulo: 'Ataque direto Irã × Israel', resumo: 'Primeiro ataque direto entre Irã e Israel eleva ouro e volatilidade.' },
  { id: 'etf_btc_2024', d: '2024-01-11', cat: 'noticia', titulo: 'Aprovação dos ETFs de Bitcoin Spot', resumo: 'SEC aprova ETFs à vista nos EUA, abrindo fluxo institucional bilionário.' },
  // ── 2023 ──
  { id: 'israel_gaza_2023', d: '2023-10-09', cat: 'guerra', titulo: 'Conflito Israel–Gaza', resumo: 'Choque geopolítico no Oriente Médio impulsiona ouro e petróleo.' },
  { id: 'copom_corte_2023', d: '2023-08-02', cat: 'juros', titulo: 'Copom inicia ciclo de cortes', resumo: 'Selic cai de 13,75% para 10,50% ao longo de 9 meses.' },
  { id: 'svb_2023', d: '2023-03-10', cat: 'crise', titulo: 'Quebra do Silicon Valley Bank (SVB)', resumo: 'Corrida bancária regional nos EUA força intervenção emergencial do Fed.' },
  // ── 2022 ──
  { id: 'ftx_2022', d: '2022-11-07', cat: 'crise', titulo: 'Colapso da FTX', resumo: 'Quebra da segunda maior corretora cripto derruba BTC para a região de US$ 15 mil.' },
  { id: 'eleicao_br_2022', d: '2022-10-31', cat: 'eleicao', titulo: 'Eleição presidencial Brasil 2022', resumo: 'Transição fiscal gera forte volatilidade no Ibovespa e nos juros longos.' },
  { id: 'cpi_91_2022', d: '2022-07-13', cat: 'noticia', titulo: 'Inflação EUA bate pico de 9,1%', resumo: 'Maior CPI americano em 40 anos consolida o aperto agressivo do Fed.' },
  { id: 'luna_celsius_2022', d: '2022-05-09', cat: 'crise', titulo: 'Colapso Luna / Celsius / 3AC', resumo: 'Quebra da stablecoin UST desencadeia efeito dominó e liquidação em massa no cripto.' },
  { id: 'fed_alta_2022', d: '2022-03-16', cat: 'juros', titulo: 'Fed inicia ciclo de aperto (0% → 5,5%)', resumo: 'Aperto monetário mais rápido em 40 anos derruba bolsa e títulos globais.' },
  { id: 'ucrania_2022', d: '2022-02-24', cat: 'guerra', titulo: 'Invasão da Ucrânia pela Rússia', resumo: 'Petróleo, trigo e ouro disparam; choque de inflação global.' },
  // ── 2021 ──
  { id: 'copom_alta_2021', d: '2021-03-17', cat: 'juros', titulo: 'Copom inicia alta da Selic (2% → 13,75%)', resumo: 'Brasil antecipa o aperto global saindo da mínima histórica de 2,00%.' },
  // ── 2020 ──
  { id: 'biden_2020', d: '2020-11-09', cat: 'eleicao', titulo: 'Eleição Biden + Vacina Pfizer', resumo: 'Rotação global pró-risco e forte alta em bolsas emergentes e commodities.' },
  { id: 'selic_2_2020', d: '2020-08-05', cat: 'juros', titulo: 'Selic atinge mínima histórica de 2,00%', resumo: 'Juro real negativo no Brasil impulsiona fluxo recorde de pessoa física na B3.' },
  { id: 'wti_negativo_2020', d: '2020-04-20', cat: 'noticia', titulo: 'Petróleo WTI fecha negativo', resumo: 'Colapso histórico de demanda na pandemia leva futuro de petróleo abaixo de zero.' },
  { id: 'covid_2020', d: '2020-03-09', cat: 'crise', titulo: 'Covid Crash', resumo: 'Pandemia fecha economias; circuit breakers em série na B3 e NY; Fed corta a zero.' },
  // ── 2019–2017 ──
  { id: 'aramco_2019', d: '2019-09-16', cat: 'guerra', titulo: 'Ataque a refinarias da Saudi Aramco', resumo: 'Petróleo salta quase 15% na abertura após ataque com drones na Arábia Saudita.' },
  { id: 'inverno_cripto_2018', d: '2018-11-19', cat: 'crise', titulo: 'Capitulação do Inverno Cripto 2018', resumo: 'Bitcoin cai ~84% do topo até US$ 3.200 no fundo do bear market.' },
  { id: 'eleicao_br_2018', d: '2018-10-29', cat: 'eleicao', titulo: 'Eleição presidencial Brasil 2018', resumo: 'Agenda de reformas impulsiona Ibovespa e reduz prêmio de risco local.' },
  { id: 'caminhoneiros_2018', d: '2018-05-21', cat: 'noticia', titulo: 'Greve dos Caminhoneiros', resumo: 'Paralisação nacional derruba Petrobras e Ibovespa em maio de 2018.' },
  { id: 'joesley_2017', d: '2017-05-18', cat: 'crise', titulo: 'Joesley Day', resumo: 'Circuit breaker na B3 e dólar sobe mais de 8% em um único pregão.' },
  // ── 2016–2013 ──
  { id: 'trump_2016', d: '2016-11-09', cat: 'eleicao', titulo: 'Vitória de Donald Trump (2016)', resumo: 'Choque inicial vira rali de reflação nos EUA e alta forte nos juros americanos.' },
  { id: 'brexit_2016', d: '2016-06-24', cat: 'noticia', titulo: 'Referendo do Brexit', resumo: 'Reino Unido vota pela saída da UE; libra desaba e ouro dispara.' },
  { id: 'grau_inv_2015', d: '2015-09-09', cat: 'crise', titulo: 'Brasil perde grau de investimento', resumo: 'S&P rebaixa nota soberana em meio à recessão 2015/16 e dólar passa de R$ 4.' },
  { id: 'selic_1425_2015', d: '2015-07-29', cat: 'juros', titulo: 'Selic chega a 14,25% na recessão', resumo: 'Juro alto e crise política mantêm bolsa pressionada até o fundo de jan/2016.' },
  { id: 'eleicao_br_2014', d: '2014-10-27', cat: 'eleicao', titulo: 'Reeleição presidencial Brasil 2014', resumo: 'Início da deterioração fiscal e forte venda em estatais.' },
  { id: 'crimeia_2014', d: '2014-03-03', cat: 'guerra', titulo: 'Anexação da Crimeia', resumo: 'Sanções à Rússia elevam volatilidade em emergentes e commodities.' },
  { id: 'taper_2013', d: '2013-05-22', cat: 'juros', titulo: 'Taper Tantrum do Fed', resumo: 'Sinalização de retirada de estímulos dispara Treasuries e pressiona emergentes.' },
  // ── 2011–2008 ──
  { id: 'europa_2011', d: '2011-08-08', cat: 'crise', titulo: 'Crise da Dívida Europeia + Downgrade EUA', resumo: 'S&P rebaixa EUA e risco soberano europeu leva ouro ao pico histórico da década.' },
  { id: 'fed_zero_2008', d: '2008-12-16', cat: 'juros', titulo: 'Fed corta juros a 0% e lança QE1', resumo: 'Início da era de juros zero e expansão monetária após o pânico bancário.' },
  { id: 'subprime_2008', d: '2008-09-15', cat: 'crise', titulo: 'Quebra do Lehman Brothers (Subprime)', resumo: 'Colapso do crédito global; pânico máximo em Wall Street, Brasil e moedas.' },
]);

/* v1347 — Juros vêm das fontes oficiais (Selic: Banco Central SGS 432; Fed: FRED DFEDTARU, teto da faixa).
 * Fases (alta, corte, pausa) e o marcador "estamos aqui" são deduzidos das próprias mudanças de taxa.
 * A lista abaixo é só reserva para quando as duas fontes falharem: decisões oficiais [data da decisão, taxa nova]. */
export const JUROS_RESERVA = Object.freeze({
  selic: [
    ['2018-03-21', 6.5], ['2019-07-31', 6.0], ['2019-09-18', 5.5], ['2019-10-30', 5.0], ['2019-12-11', 4.5],
    ['2020-02-05', 4.25], ['2020-03-18', 3.75], ['2020-05-06', 3.0], ['2020-06-17', 2.25], ['2020-08-05', 2.0],
    ['2021-03-17', 2.75], ['2021-05-05', 3.5], ['2021-06-16', 4.25], ['2021-08-04', 5.25], ['2021-09-22', 6.25],
    ['2021-10-27', 7.75], ['2021-12-08', 9.25], ['2022-02-02', 10.75], ['2022-03-16', 11.75], ['2022-05-04', 12.75],
    ['2022-06-15', 13.25], ['2022-08-03', 13.75], ['2023-08-02', 13.25], ['2023-09-20', 12.75], ['2023-11-01', 12.25],
    ['2023-12-13', 11.75], ['2024-01-31', 11.25], ['2024-03-20', 10.75], ['2024-05-08', 10.5], ['2024-09-18', 10.75],
    ['2024-11-06', 11.25], ['2024-12-11', 12.25], ['2025-01-29', 13.25], ['2025-03-19', 14.25], ['2025-05-07', 14.75],
    ['2025-06-18', 15.0], ['2026-03-18', 14.75], ['2026-04-29', 14.5], ['2026-06-17', 14.25], ['2026-08-05', 14.0],
    ['2026-09-16', 13.75],
  ],
  fed: [
    ['2018-12-19', 2.5], ['2019-07-31', 2.25], ['2019-09-18', 2.0], ['2019-10-30', 1.75], ['2020-03-03', 1.25],
    ['2020-03-15', 0.25], ['2022-03-16', 0.5], ['2022-05-04', 1.0], ['2022-06-15', 1.75], ['2022-07-27', 2.5],
    ['2022-09-21', 3.25], ['2022-11-02', 4.0], ['2022-12-14', 4.5], ['2023-02-01', 4.75], ['2023-03-22', 5.0],
    ['2023-05-03', 5.25], ['2023-07-26', 5.5], ['2024-09-18', 5.0], ['2024-11-07', 4.75], ['2024-12-18', 4.5],
    ['2025-09-17', 4.25], ['2025-10-29', 4.0], ['2025-12-10', 3.75], ['2026-09-16', 4.0],
    // v1456: comunicado do FOMC de 09/12/2026 — faixa elevada para 4,00%–4,25%.
    ['2026-12-09', 4.25],
  ],
});

// Calendário oficial do FOMC (o do Copom vem de juros.mjs); v1456: lista única em juros-decisoes-v1456.mjs.
const FOMC = FOMC_DATAS;

const JUROS_DESDE = '2019-01-01';
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const mesAno = (d) => `${MESES[Number(d.slice(5, 7)) - 1]}/${d.slice(0, 4)}`;
const pct2 = (v) => v.toFixed(2).replace('.', ',') + '%';

const UA_JUROS = 'Mozilla/5.0 (compatible; diario-trader/1.0)';
const sgsParse = (j) => (Array.isArray(j) ? j.map((x) => ({ d: String(x.data).split('/').reverse().join('-'), v: parseFloat(String(x.valor).replace(',', '.')) })) : null);

/** Busca Selic (SGS 432) e teto dos Fed Funds (FRED DFEDTARU). Devolve só as mudanças: [{d, v}].
 * Se o histórico completo do BCB falhar, usa o histórico interno + os últimos dias oficiais do SGS. */
export async function buscarJurosOficiais(buscar = fetch, selicApp = null) {
  const ini = '01/01/2018', fim = new Date().toISOString().slice(0, 10).split('-').reverse().join('/');
  const sgs = (q) => buscar(`https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados${q}`,
    { headers: { Accept: 'application/json', 'User-Agent': UA_JUROS }, signal: AbortSignal.timeout(12000) })
    .then((r) => (r.ok ? r.json() : null)).then(sgsParse);
  const decisoesP = buscarDecisoesOficiais(buscar).catch(() => null);
  const [sel, fed] = await Promise.allSettled([
    sgs(`?formato=json&dataInicial=${ini}&dataFinal=${fim}`).then(async (h) => {
      if (Array.isArray(h) && h.length > 300) return { pts: h, parcial: false };
      const ult = await sgs('/ultimos/20?formato=json').catch(() => null);
      const reserva = JUROS_RESERVA.selic.map(([d, v]) => ({ d, v }));
      if (Array.isArray(ult) && ult.length) return { pts: [...reserva, ...ult], parcial: 'sgs' };
      // O BCB costuma recusar o Worker: usa a Selic que o app já coleta (/v1/juros, KV diario:juros:v1).
      const v = Number(selicApp?.v);
      if (Number.isFinite(v) && v > 0) return { pts: [...reserva, { d: new Date().toISOString().slice(0, 10), v }], parcial: 'app', fonte: selicApp.fonte };
      return null;
    }),
    buscar('https://fred.stlouisfed.org/graph/fredgraph.csv?id=DFEDTARU&cosd=2018-01-01',
      { headers: { Accept: 'text/csv', 'User-Agent': UA_JUROS }, signal: AbortSignal.timeout(12000) })
      .then((r) => (r.ok ? r.text() : null))
      .then((t) => (t ? t.split('\n').slice(1).map((l) => { const [d, v] = l.trim().split(','); return { d, v: parseFloat(v) }; }) : null)),
  ]);
  const out = { selic: null, fed: null, parcial: {} };
  if (sel.status === 'fulfilled' && sel.value) { out.selic = mudancas(sel.value.pts); out.parcial.selic = sel.value.parcial; out.parcial.selicFonte = sel.value.fonte || ''; }
  if (fed.status === 'fulfilled' && Array.isArray(fed.value)) out.fed = mudancas(fed.value);
  if (out.selic && out.selic.length < 10) out.selic = null;
  if (out.fed && out.fed.length < 10) out.fed = null;
  out.decisoes = await decisoesP;
  return out.selic || out.fed || out.decisoes?.selic || out.decisoes?.fed ? out : null;
}

/** Reduz uma série diária às datas em que a taxa mudou. */
export function mudancas(pts) {
  const ok = pts.filter((p) => /^\d{4}-\d{2}-\d{2}$/.test(p?.d || '') && Number.isFinite(p.v)).sort((a, b) => a.d.localeCompare(b.d));
  const out = [];
  for (const p of ok) if (!out.length || out[out.length - 1].v !== p.v) out.push({ d: p.d, v: p.v });
  return out;
}

/** Monta o ciclo (fases alta/corte/pausa, pontos em degrau e situação atual) a partir das mudanças de taxa. */
export function construirCiclo(id, muds, hoje, dec = null) {
  const fed = id === 'fed';
  const p = mudancas(muds);
  let base = null;
  for (const x of p) if (x.d <= JUROS_DESDE) base = x.v;
  const movs = [];
  let prev = base;
  for (const x of p) {
    if (x.d <= JUROS_DESDE) continue;
    if (prev == null) { prev = x.v; base = x.v; continue; }
    movs.push({ d: x.d, de: prev, para: x.v, dir: Math.sign(x.v - prev) });
    prev = x.v;
  }
  if (base == null) return null;
  const atualV = prev;
  // Movimentos na mesma direção com até 120 dias entre eles formam um ciclo.
  const grupos = [];
  for (const m of movs) {
    const g = grupos[grupos.length - 1];
    if (g && g.dir === m.dir && (Date.parse(m.d) - Date.parse(g.fim)) / 864e5 <= 120) { g.fim = m.d; g.para = m.para; g.n++; }
    else grupos.push({ dir: m.dir, ini: m.d, fim: m.d, de: m.de, para: m.para, n: 1 });
  }
  const fases = [];
  let cursor = JUROS_DESDE, nivel = base;
  const pausa = (de, ate, v) => ({ id: `${id}_pausa_${de.slice(0, 7)}`, tipo: 'pausa', de, ate, txt: `Estável em ${pct2(v)}` });
  for (const g of grupos) {
    if (g.ini > cursor) fases.push(pausa(cursor, g.ini, nivel));
    const tipo = g.dir > 0 ? 'alta' : 'corte';
    fases.push({ id: `${id}_${tipo}_${g.ini.slice(0, 7)}`, tipo, de: g.ini, ate: g.fim, txt: `${pct2(g.de)} → ${pct2(g.para)}`, n: g.n });
    cursor = g.fim; nivel = g.para;
  }
  const diasDesde = (Date.parse(hoje) - Date.parse(cursor)) / 864e5;
  const ult = grupos[grupos.length - 1];
  let statusAtual;
  if (!ult || diasDesde > 50) {
    fases.push({ ...pausa(cursor, hoje, nivel), atual: true });
    statusAtual = `Pausa em ${pct2(atualV)} desde ${mesAno(cursor)}` + (ult ? ` · último movimento: ${ult.dir > 0 ? 'alta' : 'corte'}` : '');
  } else {
    const f = fases[fases.length - 1];
    f.ate = hoje; f.atual = true;
    statusAtual = `Ciclo de ${f.tipo} em andamento desde ${mesAno(f.de)}`;
  }
  // v1456: a reunião de hoje só sai da "próxima decisão" quando o comunicado oficial já foi lido.
  const jaDecidido = (d) => !!dec?.data && d <= dec.data;
  if (dec) statusAtual += ` · ${fraseDecisao(id, dec)}`;
  const prox = fed ? FOMC.find((d) => d >= hoje && !jaDecidido(d)) : COPOM.map((r) => r[1]).find((d) => d >= hoje && !jaDecidido(d));
  if (prox) statusAtual += ` · próxima decisão ${prox.slice(8, 10)}/${prox.slice(5, 7)}`;
  if (fed) statusAtual = `Faixa ${pct2(atualV - 0.25)}–${pct2(atualV)} · ` + statusAtual;
  const pontos = [{ d: JUROS_DESDE, v: base }];
  for (const m of movs) pontos.push({ d: m.d, v: m.de }, { d: m.d, v: m.para });
  pontos.push({ d: hoje, v: atualV });
  return {
    nome: fed ? 'Fed Funds (EUA, teto da faixa)' : 'Selic (Brasil)',
    taxaAtual: pct2(atualV),
    statusAtual,
    ultimaDecisao: dec ? { data: dec.data, acao: dec.acao, taxa: dec.taxa, min: dec.min ?? null, max: dec.max ?? null, url: dec.url, fonte: dec.fonte } : null,
    pontos,
    fases,
  };
}

const MACRO_CASOS = Object.freeze([
  {
    id: 'payroll_fraco',
    titulo: 'Payroll veio abaixo do esperado / negativo',
    sub: 'Semanas de choque negativo no emprego dos EUA (2015–2026)',
    datas: ['2015-10-02', '2016-06-03', '2020-04-03', '2021-05-07', '2024-08-02', '2025-08-01', '2026-12-04'],
  },
  {
    id: 'cpi_quente',
    titulo: 'CPI EUA veio acima do esperado',
    sub: 'Semanas de surpresa inflacionária nos EUA (2021–2025)',
    datas: ['2021-05-12', '2022-06-10', '2022-09-13', '2024-04-10', '2025-02-12'],
  },
  {
    id: 'copom_hawk',
    titulo: 'Copom surpreendeu para cima (hawkish)',
    sub: 'Início/aceleração de aperto monetário no Brasil (2015–2025)',
    datas: ['2015-04-29', '2021-03-17', '2021-10-27', '2024-09-18', '2024-12-11'],
  },
]);

function acharIndiceData(arr, dataAlvo) {
  if (!Array.isArray(arr) || !arr.length) return -1;
  // Primeira semana >= dataAlvo ou imediatamente anterior (máx 10 dias de diferença)
  let best = -1, bestDiff = Infinity;
  const t0 = Date.parse(dataAlvo);
  for (let i = 0; i < arr.length; i++) {
    const df = Math.abs(Date.parse(arr[i].d) - t0);
    if (df < bestDiff) { bestDiff = df; best = i; }
  }
  return bestDiff <= 14 * 86400e3 ? best : -1;
}

function formatarRecuperacao(sem) {
  if (sem == null) return 'não voltou';
  if (sem <= 0) return 'não caiu';
  if (sem <= 3) return `~${sem} sem`;
  const meses = Math.max(1, Math.round(sem / 4.33));
  return meses === 1 ? '~1 mês' : `~${meses} meses`;
}

function reacaoAtivoNoEvento(arr, dataEvento, invertido = false) {
  const i0 = acharIndiceData(arr, dataEvento);
  if (i0 < 1) return null;
  const p0 = arr[Math.max(0, i0 - 1)].c;
  if (!(p0 > 0)) return null;
  const ret = (k) => (arr[i0 + k]?.c > 0 ? rd((arr[i0 + k].c / p0 - 1) * 100, 1) : null);
  const s1 = ret(0);
  const s4 = ret(4);
  const s12 = ret(12);
  // Pior momento nos 26 semanas seguintes (para câmbio/dólar, maior alta = estresse; para bolsa/ouro/btc, maior queda)
  const fim = Math.min(arr.length - 1, i0 + 26);
  let piorVal = 0, piorIdx = i0;
  for (let j = i0; j <= fim; j++) {
    const r = (arr[j].c / p0 - 1) * 100;
    if (invertido ? r > piorVal : r < piorVal) {
      piorVal = r;
      piorIdx = j;
    }
  }
  let recSem = 0;
  if (Math.abs(piorVal) >= 2) {
    recSem = null;
    for (let j = piorIdx + 1; j < arr.length; j++) {
      if (invertido ? arr[j].c <= p0 : arr[j].c >= p0) {
        recSem = j - i0;
        break;
      }
    }
  }
  return {
    s1, s4, s12,
    pior: rd(piorVal, 1),
    voltou: formatarRecuperacao(recSem),
  };
}

/** Inícios de ciclo de juros recentes (após o fim do catálogo manual) viram eventos automáticos. */
export function eventosDeJuros(ciclos, desde = '2025-07-01') {
  const out = [];
  for (const [id, c] of Object.entries(ciclos || {})) {
    for (const f of c?.fases || []) {
      if (f.tipo === 'pausa' || f.de < desde) continue;
      const fed = id === 'fed', alta = f.tipo === 'alta';
      const titulo = fed
        ? (alta ? 'Fed volta a subir os juros' : 'Fed inicia ciclo de cortes')
        : (alta ? 'Copom inicia ciclo de alta da Selic' : 'Copom inicia ciclo de cortes da Selic');
      out.push({
        id: `auto_${f.id}`, d: f.de, cat: 'juros', auto: true,
        titulo: `${titulo} (${f.txt})`,
        resumo: `${fed ? 'Teto da faixa dos Fed Funds' : 'Selic'} ${f.atual ? 'em ciclo de ' + f.tipo + ' desde' : 'em ciclo de ' + f.tipo + ' de'} ${mesAno(f.de)}${f.atual ? '' : ' a ' + mesAno(f.ate)}: ${f.txt} (${f.n} decis${f.n === 1 ? 'ão' : 'ões'}). Fonte: ${fed ? 'Federal Reserve (FRED)' : 'Banco Central (SGS 432)'}.`,
      });
    }
  }
  return out;
}

/** Calcula os eventos históricos com reações reais e mini-curva antes/depois. */
export function calcularEventosMaquina(seriesMap, extras = []) {
  const ativos = [
    { k: 'ibov', n: 'Ibovespa', inv: false },
    { k: 'spx', n: 'S&P 500', inv: false },
    { k: 'brl', n: 'Dólar (R$)', inv: true },
    { k: 'ouro', n: 'Ouro (fut)', inv: false },
    { k: 'btc', n: 'Bitcoin', inv: false },
  ];
  const out = [];
  const todos = [...EVENTOS_HISTORICOS, ...extras].sort((a, b) => b.d.localeCompare(a.d));
  for (const ev of todos) {
    const reacoes = [];
    for (const a of ativos) {
      const r = reacaoAtivoNoEvento(seriesMap[a.k], ev.d, a.inv);
      if (r) reacoes.push({ k: a.k, n: a.n, ...r });
    }
    if (!reacoes.length) continue;
    // Mini-curva antes/depois do Ibovespa (ou S&P 500 se Ibov indisponível)
    const refArr = seriesMap.ibov?.length > 80 ? seriesMap.ibov : seriesMap.spx;
    const refNome = refArr === seriesMap.ibov ? 'Ibovespa' : 'S&P 500';
    const i0 = acharIndiceData(refArr, ev.d);
    const curva = [];
    if (i0 >= 4) {
      const base = refArr[i0 - 1].c || refArr[i0].c;
      const de = Math.max(0, i0 - 4);
      const ate = Math.min(refArr.length - 1, i0 + 24);
      for (let j = de; j <= ate; j++) {
        curva.push({ d: refArr[j].d, v: rd((refArr[j].c / base - 1) * 100, 1), ev: j === i0 ? 1 : 0 });
      }
    }
    out.push({ ...ev, reacoes, refNome, curva });
  }
  return out;
}

/** Calcula performance real dos ativos em cada fase de Selic e Fed Funds. */
export function calcularCiclosJuros(seriesMap, ciclos) {
  const ativos = [
    { k: 'ibov', n: 'Ibovespa' },
    { k: 'spx', n: 'S&P 500' },
    { k: 'brl', n: 'Dólar' },
    { k: 'ouro', n: 'Ouro' },
    { k: 'btc', n: 'Bitcoin' },
  ];
  const montar = (c) => c && ({
    ...c,
    fases: c.fases.map((f) => {
      const perf = [];
      for (const a of ativos) {
        const arr = seriesMap[a.k];
        if (!Array.isArray(arr) || arr.length < 20) continue;
        const i1 = acharIndiceData(arr, f.de);
        const i2 = acharIndiceData(arr, f.ate);
        if (i1 >= 0 && i2 > i1 && arr[i1].c > 0) {
          perf.push({ k: a.k, n: a.n, ret: rd((arr[i2].c / arr[i1].c - 1) * 100, 1) });
        }
      }
      return { ...f, perf };
    }),
  });
  return { selic: montar(ciclos.selic), fed: montar(ciclos.fed) };
}

/** Monta Selic e Fed a partir das fontes oficiais; usa a reserva só para a que faltar. */
export function montarCiclos(juros, hoje) {
  // v1456: a reserva nunca entra com uma reunião que ainda não aconteceu no dia calculado.
  const res = (id) => JUROS_RESERVA[id].filter(([d]) => d <= hoje).map(([d, v]) => ({ d, v }));
  const out = {};
  for (const id of ['selic', 'fed']) {
    const oficial = Array.isArray(juros?.[id]) && juros[id].length >= 10;
    // v1456: só usa a decisão oficial se ela já aconteceu (nunca uma data futura).
    const decRaw = juros?.decisoes?.[id] || null;
    const dec = decRaw && decRaw.data <= hoje ? decRaw : null;
    const c = construirCiclo(id, aplicarDecisao(oficial ? juros[id] : res(id), dec), hoje, dec);
    const fonteDec = dec ? ` + ${dec.fonte.replace(/\)$/, ` de ${dec.data.slice(8, 10)}/${dec.data.slice(5, 7)})`)}` : '';
    const fonteOf = id === 'fed' ? 'Federal Reserve (FRED DFEDTARU)' : juros?.parcial?.selic === 'app' ? `Taxa atual do app (${juros.parcial.selicFonte || 'Juros'}) + histórico oficial do Copom` : juros?.parcial?.selic ? 'Banco Central (SGS 432, últimos dias) + histórico oficial do Copom' : 'Banco Central (SGS 432)';
    if (c) out[id] = { ...c, fonte: (oficial ? fonteOf : 'Reserva interna (fonte oficial indisponível)') + fonteDec };
  }
  return out;
}

/** Percentil (0–100) de v numa lista já ordenada. */
function percentilOrdenado(ord, v) {
  let lo = 0, hi = ord.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (ord[m] < v) lo = m + 1; else hi = m; }
  let eq = lo;
  while (eq < ord.length && ord[eq] === v) eq++;
  return ((lo + (eq - lo) / 2) / ord.length) * 100;
}

/**
 * Encontra as 3 semanas históricas mais parecidas com hoje (v1347).
 * Compara o PERCENTIL de cada termômetro (não o valor cru), usa a série semanal completa
 * e só aceita semanas em que TODOS os termômetros existiam. Semelhança = 100 − distância média em pontos de percentil.
 */
export function calcularHojeVsPassado(indices, seriesMap) {
  if (!Array.isArray(indices) || indices.length < 3) return [];
  const maps = indices.map((idx) => {
    const sorted = (idx._full || idx.serie || []).filter((x) => Number.isFinite(x?.v)).slice().sort((a, b) => a.d.localeCompare(b.d));
    return { sorted, ord: sorted.map((x) => x.v).sort((a, b) => a - b), atual: Number(idx.percentil), ptr: -1 };
  }).filter((m) => m.sorted.length >= 30 && Number.isFinite(m.atual));
  if (maps.length < 3) return [];
  const base = maps.reduce((a, b) => (a.sorted.length >= b.sorted.length ? a : b)).sorted;
  const hojeMs = Date.parse(base[base.length - 1].d);
  const cands = [];
  for (const { d } of base) {
    if (hojeMs - Date.parse(d) < 120 * 86400e3) continue; // ignora as últimas ~17 semanas
    let sumSq = 0, n = 0;
    for (const m of maps) {
      while (m.ptr + 1 < m.sorted.length && m.sorted[m.ptr + 1].d <= d) m.ptr++;
      if (m.ptr < 0 || Date.parse(d) - Date.parse(m.sorted[m.ptr].d) > 21 * 86400e3) break;
      sumSq += (percentilOrdenado(m.ord, m.sorted[m.ptr].v) - m.atual) ** 2;
      n++;
    }
    if (n !== maps.length) continue; // exige todos os termômetros naquela semana
    const dist = Math.sqrt(sumSq / n);
    cands.push({ d, dist, sim: rd(Math.max(0, 100 - dist), 0) });
  }
  cands.sort((a, b) => a.dist - b.dist);
  const escolhidas = [];
  for (const c of cands) {
    if (escolhidas.some((e) => Math.abs(Date.parse(e.d) - Date.parse(c.d)) < 150 * 86400e3)) continue;
    const depois = {};
    for (const [k, label] of [['ibov', 'Ibov'], ['spx', 'S&P'], ['brl', 'Dólar'], ['ouro', 'Ouro'], ['btc', 'BTC']]) {
      const arr = seriesMap[k];
      const i0 = acharIndiceData(arr, c.d);
      if (i0 >= 0 && arr[i0].c > 0) {
        const r4 = arr[i0 + 4]?.c > 0 ? rd((arr[i0 + 4].c / arr[i0].c - 1) * 100, 1) : null;
        const r12 = arr[i0 + 12]?.c > 0 ? rd((arr[i0 + 12].c / arr[i0].c - 1) * 100, 1) : null;
        if (r4 != null) depois[k] = { n: label, s4: r4, s12: r12 };
      }
    }
    escolhidas.push({ d: c.d, sim: c.sim, distPct: rd(c.dist, 1), nTermometros: maps.length, depois });
    if (escolhidas.length >= 3) break;
  }
  return escolhidas;
}

/**
 * Reação média histórica para choques de Payroll, CPI e Copom (v1347).
 * Só entram casos com a janela de 1 mês já completa (o choque desta semana não entra na própria média),
 * e 1 semana e 1 mês usam exatamente os mesmos casos.
 */
export function calcularDaUltimaVez(seriesMap) {
  return MACRO_CASOS.map((caso) => {
    const ref = seriesMap.ibov?.length ? seriesMap.ibov : seriesMap.spx;
    const validas = caso.datas.filter((dt) => {
      const i0 = acharIndiceData(ref, dt);
      return i0 >= 1 && ref[i0 + 4]?.c > 0;
    });
    const med = (k, off) => {
      const arr = seriesMap[k];
      const vals = [];
      for (const dt of validas) {
        const i0 = acharIndiceData(arr, dt);
        if (i0 >= 1 && arr[i0 + off]?.c > 0 && arr[i0 - 1]?.c > 0) vals.push((arr[i0 + off].c / arr[i0 - 1].c - 1) * 100);
      }
      return vals.length ? rd(vals.reduce((a, b) => a + b, 0) / vals.length, 2) : null;
    };
    const fora = caso.datas.length - validas.length;
    return {
      id: caso.id,
      titulo: caso.titulo,
      sub: caso.sub + (fora ? ` · ${fora} caso${fora > 1 ? 's' : ''} recente${fora > 1 ? 's' : ''} ainda sem 1 mês de dados (fora da média)` : '') + (validas.length < 10 ? ' · amostra pequena' : ''),
      nCasos: validas.length,
      // v1349: data do caso mais recente (mesmo sem 1 mês de dados) — o app busca o WIN/WDO real do Profit nesse dia.
      ultimaData: caso.datas.slice().sort().pop() || null,
      linhas: [
        { ativo: 'Ibovespa (proxy WIN)', s1: med('ibov', 0), s4: med('ibov', 4) },
        { ativo: 'Dólar (proxy WDO)', s1: med('brl', 0), s4: med('brl', 4) },
        { ativo: 'S&P 500', s1: med('spx', 0), s4: med('spx', 4) },
      ],
    };
  });
}

export function montarMaquinaTempo(indices, seriesMap, { agora = Date.now(), juros = null } = {}) {
  const hoje = new Date(agora).toISOString().slice(0, 10);
  const ciclos = montarCiclos(juros, hoje);
  return {
    eventos: calcularEventosMaquina(seriesMap, eventosDeJuros(ciclos)),
    ciclos: calcularCiclosJuros(seriesMap, ciclos),
    hojeVsPassado: calcularHojeVsPassado(indices, seriesMap),
    ultimaVez: calcularDaUltimaVez(seriesMap),
  };
}
