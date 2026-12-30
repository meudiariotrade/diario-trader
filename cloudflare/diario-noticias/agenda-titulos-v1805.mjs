/* v1805 — Títulos e períodos da agenda econômica (TradingView) em português.
   Um lugar só: o Worker usa estas entradas antes da tabela antiga (mn/_a em producao-snapshot-v894.mjs),
   então /v1/agenda (app, cards, Bom Dia) e /v1/macro?modo=agenda (Terminal ECO) saem iguais.
   A tabela antiga troca só o primeiro trecho que casa; por isso títulos como "Goods Trade Balance",
   "ISM Manufacturing Employment" ou "GDP Price Index" saíam meio traduzidos ("Goods Balança comercial").
   Aqui vai o nome inteiro, do mais específico para o mais geral. Nada aqui vira "Decisão de juros" (v1803). */

const ANOS = (n) => (String(n) === '1' ? '1 ano' : `${n} anos`);
const PRAZO = { Week: 'semanas', Month: 'meses', Year: 'anos' };

export const AGENDA_TITULOS_V1805 = [
  // Brasil
  [/\b(CAGED )?Net Payrolls\b/i, 'CAGED: saldo de empregos formais'],
  [/\bNet Debt to GDP\b/i, 'Dívida líquida/PIB'],
  [/\bGross Debt to GDP\b/i, 'Dívida bruta/PIB'],
  [/\bGovernment Debt to GDP\b/i, 'Dívida pública/PIB'],
  [/\bTJLP\b.*$/i, 'TJLP (taxa de juros de longo prazo)'],
  [/\bIPC-Fipe( Inflation)?( Index)?\b/i, 'IPC-Fipe'],
  [/\bFGV Consumer Confidence\b/i, 'Confiança do consumidor (FGV)'],
  [/\bPrimary Budget Balance\b/i, 'Resultado primário'],
  [/\bNominal Budget Balance\b/i, 'Resultado nominal'],
  [/\bForeign Direct Investment\b/i, 'Investimento estrangeiro direto'],
  [/\bOverall Comprehensive Risk\b/i, 'Índice de risco geral'],
  [/\bBank Lending\b/i, 'Concessões de crédito'],
  [/\bVehicle Production\b/i, 'Produção de veículos'],
  [/\bTotal Vehicle Sales\b/i, 'Vendas totais de veículos'],
  [/\bVehicle Sales\b/i, 'Vendas de veículos'],
  [/\bTruck Sales\b/i, 'Vendas de caminhões'],
  [/\bCar Sales\b/i, 'Vendas de carros'],
  [/\bCapacity Utili[sz]ation\b/i, 'Utilização da capacidade'],
  [/\bMonetary Policy Report\b/i, 'Relatório de política monetária'],
  [/\bFinancial Stability Report\b/i, 'Relatório de estabilidade financeira'],
  // Comércio exterior (antes de "Trade Balance", "Exports" e "Imports")
  [/\bGoods Trade Balance( Adv)?\b/i, (_m, adv) => 'Balança comercial de bens' + (adv ? ' (prévia)' : '')],
  [/\bBalance of Trade\b/i, 'Balança comercial'],
  [/\bImport Prices\b/i, 'Preços de importação'],
  [/\bExport Prices\b/i, 'Preços de exportação'],
  [/\bEIA Crude Oil Imports( Change)?\b/i, 'Importações de petróleo (EIA)'],
  [/\bEIA Crude Oil Exports( Change)?\b/i, 'Exportações de petróleo (EIA)'],
  [/^Exports\b/i, 'Exportações'],
  [/^Imports\b/i, 'Importações'],
  // Energia (EIA/API/Baker Hughes)
  [/\bEIA Ethanol Production( Change)?\b/i, 'Produção de etanol (EIA)'],
  [/\bEIA Ethanol Stocks( Change)?\b/i, 'Estoques de etanol (EIA)'],
  [/\bEIA Gasoline Production( Change)?\b/i, 'Produção de gasolina (EIA)'],
  [/\bEIA Gasoline Stocks( Change)?\b/i, 'Estoques de gasolina (EIA)'],
  [/\bEIA Distillate Fuel Production( Change)?\b|\bEIA Distillate Production( Change)?\b/i, 'Produção de destilados (EIA)'],
  [/\bEIA Distillate Stocks( Change)?\b/i, 'Estoques de destilados (EIA)'],
  [/\bEIA Heating Oil Stocks( Change)?\b/i, 'Estoques de óleo de aquecimento (EIA)'],
  [/\bEIA Cushing Crude Oil Stocks( Change)?\b/i, 'Estoques de petróleo em Cushing (EIA)'],
  [/\bEIA Refinery Crude Runs( Change)?\b/i, 'Petróleo processado nas refinarias (EIA)'],
  [/\bEIA Refinery Utili[sz]ation( Rate)?( Change)?\b/i, 'Uso das refinarias (EIA)'],
  [/\bEIA Natural Gas Stocks( Change)?\b|\bNatural Gas Storage\b/i, 'Estoques de gás natural (EIA)'],
  [/\bAPI Crude Oil Stocks?( Change)?\b/i, 'Estoques de petróleo da API'],
  [/\bBaker Hughes (Oil |Total )?Rig Count\b/i, (_m, k) => (/oil/i.test(k || '') ? 'Sondas de petróleo em operação' : 'Sondas em operação') + ' (Baker Hughes)'],
  // Mercado de trabalho dos EUA
  [/\bNon ?farm Payrolls Private\b|\bPrivate Non ?farm Payrolls\b/i, 'Payroll privado'],
  [/\bManufacturing Payrolls\b/i, 'Empregos na indústria (payroll)'],
  [/\bGovernment Payrolls\b/i, 'Empregos no governo (payroll)'],
  [/\bAverage Hourly Earnings\b/i, 'Ganho médio por hora'],
  [/\bAverage Weekly Hours\b/i, 'Horas semanais médias'],
  [/\bLabou?r Force Participation Rate\b|\bParticipation Rate\b/i, 'Taxa de participação na força de trabalho'],
  [/\bU-?6 Unemployment Rate\b/i, 'Desemprego amplo (U-6)'],
  [/\bJOLTS? Job Openings\b/i, 'JOLTS: vagas abertas'],
  [/\bJOLTS? Job Quits\b/i, 'JOLTS: pedidos de demissão'],
  [/\bChallenger Job Cuts\b/i, 'Challenger: cortes de vagas'],
  [/\b(Initial )?Jobless Claims 4-?Week Average\b/i, 'Pedidos de auxílio-desemprego (média de 4 semanas)'],
  [/\bEmployment Cost Index\b/i, 'Índice de custo do emprego'],
  [/\bUnit Labou?r Costs\b/i, 'Custo unitário do trabalho'],
  [/\bNon ?farm Productivity\b/i, 'Produtividade do trabalho'],
  [/\bUnemployment Change\b/i, 'Variação do desemprego'],
  [/\bUnemployed Persons\b/i, 'Desempregados'],
  // ISM e PMIs regionais (antes de "ISM Manufacturing" e "Manufacturing PMI")
  [/\bISM (Manufacturing|Services|Non-Manufacturing) (Employment|Prices( Paid)?|New Orders|Business Activity)\b/i, (_m, s, k) =>
    `ISM ${/manufact/i.test(s) && !/non/i.test(s) ? 'industrial' : 'de serviços'}: ${/employ/i.test(k) ? 'emprego' : /price/i.test(k) ? 'preços' : /order/i.test(k) ? 'novos pedidos' : 'atividade'}`],
  [/\bNon[- ]?Manufacturing PMI\b/i, 'PMI não industrial'],
  [/\bChicago PMI\b/i, 'PMI de Chicago'],
  [/\bChicago Fed National Activity Index\b/i, 'Fed de Chicago: atividade nacional'],
  [/\bDallas Fed Manufacturing (Index|Business Index)\b/i, 'Fed de Dallas: índice industrial'],
  [/\bDallas Fed Services (Index|Revenues Index)\b/i, 'Fed de Dallas: índice de serviços'],
  [/\bRichmond Fed Manufacturing (Index|Shipments)\b/i, 'Fed de Richmond: índice industrial'],
  [/\bPhiladelphia Fed Manufacturing Index\b|\bPhilly Fed Manufacturing Index\b/i, 'Fed da Filadélfia: índice industrial'],
  [/\bNY Empire State Manufacturing Index\b/i, 'Fed de Nova York: índice industrial (Empire State)'],
  [/\bKansas Fed (Composite|Manufacturing) Index\b/i, 'Fed de Kansas City: índice industrial'],
  // Preços e inflação (antes de "CPI", "Inflation Rate", "GDP" e "Inflation Expectations")
  [/\bGDP Price Index\b|\bGDP Deflator\b/i, 'Deflator do PIB'],
  [/\bCore PCE Prices\b/i, 'Núcleo do PCE'],
  [/\bPCE Prices\b/i, 'Inflação PCE'],
  [/\bTokyo CPI Ex[- ]?(All )?Food,? (and|&) Energy\b/i, 'Tóquio: inflação sem alimentos e energia (CPI)'],
  [/\bTokyo Core CPI\b/i, 'Tóquio: núcleo da inflação (CPI)'],
  [/\bTokyo CPI\b/i, 'Tóquio: inflação ao consumidor (CPI)'],
  [/\bCPI Ex[- ]?(All )?Food,? (and|&) Energy\b/i, 'Inflação sem alimentos e energia (CPI)'],
  [/\bCPI Ex[- ]?Fresh Food\b/i, 'Inflação sem alimentos frescos (CPI)'],
  [/\bHarmoni[sz]ed Inflation Rate\b|\bHICP\b/i, 'Inflação harmonizada (HICP)'],
  [/^.*\bNY Fed\b.*\bInflation Expectations? (\d+)\s*-?\s*yr\b.*$/i, (_m, n) => `NY Fed: expectativa de inflação em ${ANOS(n)}`],
  [/\bConsumer Inflation Expectations\b/i, 'Expectativa de inflação do consumidor'],
  [/\bCB Consumer Confidence\b/i, 'Confiança do consumidor (Conference Board)'],
  [/\bGfK Consumer Confidence\b/i, 'Confiança do consumidor (GfK)'],
  // Atividade, consumo e imóveis
  [/\bRetail Sales Ex Autos\b/i, 'Vendas no varejo sem automóveis'],
  [/\bRetail Sales Ex Gas(oline)? ?(and|&|\/)? ?Autos\b/i, 'Vendas no varejo sem combustível e automóveis'],
  [/\bRetail Sales Control Group\b/i, 'Vendas no varejo (grupo de controle)'],
  [/\bDurable Goods Orders Ex Transp(ortation)?\b/i, 'Encomendas de bens duráveis sem transporte'],
  [/\bDurable Goods Orders Ex Defen[cs]e\b/i, 'Encomendas de bens duráveis sem defesa'],
  [/\bNon ?Defen[cs]e Goods Orders Ex Air(craft)?\b/i, 'Encomendas de bens de capital (sem defesa e aviação)'],
  [/\bFactory Orders( Ex Transp(ortation)?)?\b/i, (_m, ex) => 'Encomendas à indústria' + (ex ? ' sem transporte' : '')],
  [/\bWholesale Inventories( Adv)?\b/i, (_m, adv) => 'Estoques no atacado' + (adv ? ' (prévia)' : '')],
  [/\bRetail Inventories( Ex Autos)?( Adv)?\b/i, (_m, ex, adv) => 'Estoques no varejo' + (ex ? ' sem automóveis' : '') + (adv ? ' (prévia)' : '')],
  [/\bBusiness Inventories\b/i, 'Estoques das empresas'],
  [/\bConstruction Spending\b/i, 'Gastos com construção'],
  [/\bConsumer Credit( Change)?\b/i, 'Crédito ao consumidor'],
  [/\bReal Consumer Spending\b/i, 'Consumo real'],
  [/\bHousehold Spending\b/i, 'Gastos das famílias'],
  [/\bMonthly Budget Statement\b/i, 'Resultado fiscal mensal'],
  [/\bIndustrial Profits\b/i, 'Lucros industriais'],
  [/\bNew Loans\b/i, 'Novos empréstimos'],
  [/\bTotal Social Financing\b/i, 'Financiamento social total'],
  [/\bForeign Exchange Reserves\b/i, 'Reservas internacionais'],
  [/\bM(\d) Money Supply\b/i, (_m, n) => `Oferta de moeda M${n}`],
  [/\bS&P\/Case-Shiller Home Price\b.*$|\bCase-Shiller\b.*$/i, 'Preço de imóveis (Case-Shiller)'],
  [/\bFHFA House Price Index\b|\bHouse Price Index\b/i, 'Preço de imóveis (FHFA)'],
  [/\bNationwide Housing Prices\b|\bNationwide House Price Index\b/i, 'Preço de imóveis (Nationwide)'],
  [/\bMortgage Approvals\b/i, 'Aprovações de hipotecas'],
  // Hipotecas (MBA e Freddie Mac): continuam "hipoteca", nunca decisão de juros (v1803)
  [/\bMBA 30-Year Mortgage Rate\b/i, 'MBA: taxa da hipoteca de 30 anos'],
  [/\bMBA 5\/1 ARM Contract Rate\b|\bMBA 5\/1 ARM\b/i, 'MBA: taxa da hipoteca ajustável 5/1'],
  [/\bMBA Mortgage Applications\b/i, 'MBA: pedidos de hipoteca'],
  [/\bMBA Purchase Index\b/i, 'MBA: índice de compra de imóveis'],
  [/\bMBA Mortgage Refinance Index\b/i, 'MBA: índice de refinanciamento de hipotecas'],
  [/\bMBA Mortgage Market Index\b/i, 'MBA: índice do mercado de hipotecas'],
  [/^(\d+)-Year Mortgage Rate\b/i, (_m, n) => `Taxa da hipoteca de ${n} anos (Freddie Mac)`],
  // Leilões de títulos e CFTC
  [/^(\d+)-(Week|Month|Year) (Bill|Note|Bond|TIPS) Auction\b/i, (_m, n, u, tipo) =>
    `Leilão de ${/bill/i.test(tipo) ? 'T-Bill' : /tips/i.test(tipo) ? 'TIPS' : 'Treasury'} de ${n} ${PRAZO[u[0].toUpperCase() + u.slice(1).toLowerCase()]}`],
  [/^CFTC (.+?) speculative net positions$/i, (_m, a) => `CFTC: posição especulativa líquida (${a})`],
  // Feriados que o TradingView lista (item 27: o dia não tem pregão)
  [/\bNew Year'?s Day\b/i, 'Feriado de Ano-Novo'],
  [/\bNew Year'?s Eve\b/i, 'Véspera de Ano-Novo'],
  [/\bChristmas Day\b/i, 'Feriado de Natal'],
  [/\bChristmas Eve\b/i, 'Véspera de Natal'],
  [/\bBoxing Day\b/i, 'Feriado (Boxing Day)'],
  [/\bBank Holiday\b/i, 'Feriado bancário'],
];

const MES = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' };
const MES_PT = { jan: 'jan', feb: 'fev', mar: 'mar', apr: 'abr', may: 'mai', jun: 'jun', jul: 'jul', aug: 'ago', sep: 'set', oct: 'out', nov: 'nov', dec: 'dez' };

/** Período do TradingView em português: "w/o Dec. 21, 2026" → "semana de 21/12"; "Dec" → "dez"; "Q4" → "4º tri". */
export function agendaPeriodoV1805(per) {
  const s = String(per ?? '').replace(/\s+/g, ' ').trim();
  if (!s) return undefined;
  const sem = s.match(/^w\/[oe]\s+([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s*(\d{4})?$/i);
  if (sem && MES[sem[1].toLowerCase()]) return `semana de ${sem[2].padStart(2, '0')}/${MES[sem[1].toLowerCase()]}`;
  return s
    .replace(/\bQ([1-4])\b/g, '$1º tri')
    .replace(/\bH([12])\b/g, '$1º sem')
    .replace(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?(?=\b|\/|$)/g, (m, a) => MES_PT[a.toLowerCase()]);
}

/** Título como a tabela antiga (só mn/_a) o deixava; serve para achar o histórico gravado com o nome antigo. */
export function agendaTituloTabelaV1805(orig, tabela, sufixos) {
  let t = String(orig || '').replace(/\*+\s*$/, '').replace(/\s+/g, ' ').trim();
  for (const [re, pt] of tabela || []) if (re.test(t)) { t = t.replace(re, pt); break; }
  for (const [re, pt] of sufixos || []) t = t.replace(re, pt);
  return t;
}

/** Reações do Ibovespa (diario:reacoes:v1): o evento que mudou de nome na v1805 herda o histórico do nome antigo. */
export function migrarReacoesV1805(reacoes, eventos, chave, tituloAntigo) {
  const n = { ...(reacoes || {}) };
  for (const e of eventos || []) {
    if (!e || !e.t || !e.orig) continue;
    const novo = chave(e.t), velho = chave(tituloAntigo(e.orig));
    if (!novo || !velho || novo === velho || !Array.isArray(n[velho]) || !n[velho].length) continue;
    const datas = new Set((n[novo] || []).map((x) => x.data));
    n[novo] = [...(n[novo] || []), ...n[velho].filter((x) => !datas.has(x.data))]
      .sort((a, b) => String(b.data).localeCompare(String(a.data))).slice(0, 24);
  }
  return n;
}
