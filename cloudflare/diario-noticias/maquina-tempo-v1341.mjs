/**
 * v1341 — Máquina do Tempo: motor histórico determinístico (zero chamadas extras ao Yahoo, zero Supabase).
 * Calcula a partir das mesmas séries semanais já coletadas em extremos-v1329.mjs:
 *  1) Catálogo de 42 eventos reais (2008–2026) em 5 categorias: Crises, Juros, Guerras, Notícias e Eleições
 *     com reação real (1 sem, 1 mês, 3 meses, pior queda e tempo de recuperação) em IBOV, S&P 500, Dólar, Ouro e BTC
 *  2) Ciclos de Juros (Selic e Fed Funds 2019–2026) com fases (alta, pausa, corte), marcador "estamos aqui"
 *     e comportamento real dos ativos em cada ciclo
 *  3) Comparador "Hoje × Passado": encontra as 3 semanas históricas mais parecidas nos 5 termômetros
 *     e mostra o que aconteceu nas 4 e 12 semanas seguintes
 *  4) "Da última vez que…": reação média histórica em choques de Payroll, CPI e Copom
 */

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

export const CICLOS_JUROS_DEF = Object.freeze({
  selic: {
    nome: 'Selic (Brasil)',
    taxaAtual: '15,00%',
    statusAtual: 'Pausa em 15,00% · mercado monitora próximo passo',
    pontos: [
      { d: '2019-07-01', v: 6.5 }, { d: '2020-02-01', v: 4.25 }, { d: '2020-08-05', v: 2.0 },
      { d: '2021-03-17', v: 2.75 }, { d: '2021-12-08', v: 9.25 }, { d: '2022-08-03', v: 13.75 },
      { d: '2023-08-02', v: 13.25 }, { d: '2024-05-08', v: 10.5 }, { d: '2024-09-18', v: 10.75 },
      { d: '2025-06-18', v: 15.0 }, { d: '2026-12-06', v: 15.0 },
    ],
    fases: [
      { id: 'selic_corte_19', tipo: 'corte', de: '2019-07-01', ate: '2020-08-05', txt: '6,50% → 2,00%' },
      { id: 'selic_alta_21', tipo: 'alta', de: '2021-03-17', ate: '2022-08-03', txt: '2,00% → 13,75%' },
      { id: 'selic_pausa_22', tipo: 'pausa', de: '2022-08-03', ate: '2023-08-02', txt: 'Estável em 13,75%' },
      { id: 'selic_corte_23', tipo: 'corte', de: '2023-08-02', ate: '2024-05-08', txt: '13,75% → 10,50%' },
      { id: 'selic_alta_24', tipo: 'alta', de: '2024-09-18', ate: '2025-06-18', txt: '10,50% → 15,00%' },
      { id: 'selic_pausa_25', tipo: 'pausa', de: '2025-06-18', ate: '2026-12-06', txt: 'Estável em 15,00%', atual: true },
    ],
  },
  fed: {
    nome: 'Fed Funds (EUA)',
    taxaAtual: '4,50%',
    statusAtual: 'Atenção à decisão do FOMC',
    pontos: [
      { d: '2019-07-01', v: 2.5 }, { d: '2020-03-15', v: 0.25 }, { d: '2022-03-16', v: 0.5 },
      { d: '2022-12-14', v: 4.5 }, { d: '2023-07-26', v: 5.5 }, { d: '2024-09-18', v: 5.0 },
      { d: '2024-12-18', v: 4.5 }, { d: '2026-12-06', v: 4.5 },
    ],
    fases: [
      { id: 'fed_corte_19', tipo: 'corte', de: '2019-07-01', ate: '2020-03-15', txt: '2,50% → 0,25%' },
      { id: 'fed_alta_22', tipo: 'alta', de: '2022-03-16', ate: '2023-07-26', txt: '0,25% → 5,50%' },
      { id: 'fed_pausa_23', tipo: 'pausa', de: '2023-07-26', ate: '2024-09-18', txt: 'Estável em 5,50%' },
      { id: 'fed_corte_24', tipo: 'corte', de: '2024-09-18', ate: '2024-12-18', txt: '5,50% → 4,50%' },
      { id: 'fed_pausa_25', tipo: 'pausa', de: '2024-12-18', ate: '2026-12-06', txt: 'Estável em 4,50%', atual: true },
    ],
  },
});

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

/** Calcula os 42 eventos históricos com reações reais e mini-curva antes/depois. */
export function calcularEventosMaquina(seriesMap) {
  const ativos = [
    { k: 'ibov', n: 'Ibovespa', inv: false },
    { k: 'spx', n: 'S&P 500', inv: false },
    { k: 'brl', n: 'Dólar (R$)', inv: true },
    { k: 'ouro', n: 'Ouro (fut)', inv: false },
    { k: 'btc', n: 'Bitcoin', inv: false },
  ];
  const out = [];
  for (const ev of EVENTOS_HISTORICOS) {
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
export function calcularCiclosJuros(seriesMap) {
  const ativos = [
    { k: 'ibov', n: 'Ibovespa' },
    { k: 'spx', n: 'S&P 500' },
    { k: 'brl', n: 'Dólar' },
    { k: 'ouro', n: 'Ouro' },
    { k: 'btc', n: 'Bitcoin' },
  ];
  const montar = (def) => ({
    ...def,
    fases: def.fases.map((f) => {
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
  return {
    selic: montar(CICLOS_JUROS_DEF.selic),
    fed: montar(CICLOS_JUROS_DEF.fed),
  };
}

/** Encontra as 3 semanas históricas mais parecidas com o vetor atual dos 5 termômetros. */
export function calcularHojeVsPassado(indices, seriesMap) {
  if (!Array.isArray(indices) || indices.length < 3) return [];
  // Constrói mapa por semana (YYYY-MM-DD) usando o índice principal como grade
  const baseIdx = indices.find((x) => x.id === 'eua_panico') || indices[0];
  const baseSerie = baseIdx?.serie || [];
  if (baseSerie.length < 30) return [];
  const maps = indices.map((idx) => {
    const sorted = (idx.serie || []).slice().sort((a, b) => a.d.localeCompare(b.d));
    return { id: idx.id, atual: Number(idx.valor) || 0, sorted };
  });
  const valAt = (sorted, d) => {
    let last = null;
    for (let i = 0; i < sorted.length; i++) {
      if (sorted[i].d <= d) last = sorted[i].v;
      else break;
    }
    return last;
  };
  const hojeMs = Date.parse(baseSerie[baseSerie.length - 1].d);
  const cands = [];
  for (let i = 0; i < baseSerie.length - 12; i++) {
    const d = baseSerie[i].d;
    if (hojeMs - Date.parse(d) < 120 * 86400e3) continue; // ignora últimas ~17 semanas
    let sumSq = 0, n = 0;
    for (const m of maps) {
      const v = valAt(m.sorted, d);
      if (v != null) {
        sumSq += ((v - m.atual) / 100) ** 2;
        n++;
      }
    }
    if (n < 3) continue;
    const dist = Math.sqrt(sumSq / n);
    const sim = rd(Math.max(0, Math.min(99, (1 - dist * 1.4) * 100)), 0);
    cands.push({ d, sim, dist });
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
    escolhidas.push({ d: c.d, sim: c.sim, depois });
    if (escolhidas.length >= 3) break;
  }
  return escolhidas;
}

/** Calcula reação média histórica para choques de Payroll, CPI e Copom. */
export function calcularDaUltimaVez(seriesMap) {
  return MACRO_CASOS.map((caso) => {
    const med = (k, off) => {
      const arr = seriesMap[k];
      const vals = [];
      for (const dt of caso.datas) {
        const i0 = acharIndiceData(arr, dt);
        if (i0 >= 1 && arr[i0 + off]?.c > 0 && arr[i0 - 1]?.c > 0) {
          vals.push((arr[i0 + off].c / arr[i0 - 1].c - 1) * 100);
        }
      }
      return vals.length ? rd(vals.reduce((a, b) => a + b, 0) / vals.length, 2) : null;
    };
    return {
      id: caso.id,
      titulo: caso.titulo,
      sub: caso.sub,
      nCasos: caso.datas.length,
      linhas: [
        { ativo: 'Ibovespa (proxy WIN)', s1: med('ibov', 0), s4: med('ibov', 4) },
        { ativo: 'Dólar (proxy WDO)', s1: med('brl', 0), s4: med('brl', 4) },
        { ativo: 'S&P 500', s1: med('spx', 0), s4: med('spx', 4) },
      ],
    };
  });
}

export function montarMaquinaTempo(indices, seriesMap) {
  return {
    eventos: calcularEventosMaquina(seriesMap),
    ciclos: calcularCiclosJuros(seriesMap),
    hojeVsPassado: calcularHojeVsPassado(indices, seriesMap),
    ultimaVez: calcularDaUltimaVez(seriesMap),
  };
}
