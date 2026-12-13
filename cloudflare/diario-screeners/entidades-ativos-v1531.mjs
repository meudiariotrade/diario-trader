/**
 * v1531 — Associação notícia ↔ ativo (mapa de entidades + filtro de relevância determinístico).
 *
 * Problema corrigido: perguntas técnicas sobre um ativo (ex.: PRIO3) recebiam notícias sem relação porque
 * qualquer palavra genérica da pergunta ("técnica", "volume", "análise") liberava qualquer manchete.
 *
 * Regras (código calcula, IA interpreta):
 *  - Uma notícia só é relevante se citar o ticker/nome/apelido da empresa, OU termos de setor/produto/cadeia/
 *    concorrente/geografia ligados à empresa, OU um fator macro com mecanismo de transmissão declarado.
 *  - Palavras da pergunta nunca qualificam uma notícia.
 *  - Cada item mantido carrega a regra que casou (relação) e um possível impacto em texto determinístico por
 *    tipo de relação (nunca fatos inventados).
 *
 * Dados: entidades-ativos-dados-v1531.mjs (gerado de CVM DFP/FCA, TradingView e SEC — scripts/gerar-entidades-ativos.cjs).
 */
import { EMPRESAS_BR, EMPRESAS_US } from './entidades-ativos-dados-v1531.mjs';

export const VERSAO_ENTIDADES = 1531;
export const LIMIAR_RELEVANCIA = 3;

export function norm(s) {
  return ' ' + String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
}
const tem = (hay, termo) => { const t = norm(termo); return t.trim().length > 0 && hay.includes(t); };

/* ============================================================================
 * PERFIS SETORIAIS (setor / produto / cadeia / geografia / macro com mecanismo / concorrentes)
 * ============================================================================ */
const PERFIS = {
  petroleo_gas: {
    rotulo: 'petróleo e gás',
    setor: ['petroleira', 'petroleiras', 'petroleo e gas', 'oil and gas', 'oil gas', 'upstream', 'exploracao e producao', 'oil producer', 'oil major', 'oil company'],
    produto: ['petroleo', 'oleo cru', 'oleo e gas', 'barril', 'barris', 'barris por dia', 'bpd', 'producao de petroleo', 'gas natural', 'pre sal', 'pre-sal', 'fpso', 'plataforma de petroleo', 'campo de petroleo', 'crude', 'crude oil', 'oil production', 'oil output', 'offshore'],
    cadeia: ['refino', 'refinaria', 'refinarias', 'diesel', 'gasolina', 'oleoduto', 'leilao de blocos', 'anp', 'royalties de petroleo', 'sonda de perfuracao', 'perfuracao', 'ofertas de blocos'],
    geografia: ['bacia de campos', 'bacia de santos', 'campos basin', 'santos basin', 'golfo do mexico', 'permiano', 'oriente medio', 'middle east'],
    macro: [
      { t: ['brent', 'wti', 'preco do petroleo', 'oil price', 'oil prices', 'crude price', 'opep', 'opec'], mec: 'a receita de produtoras de petróleo acompanha o preço do barril (Brent/WTI) e a oferta da Opep+', peso: 3 },
      { t: ['dolar', 'cambio', 'usd brl'], mec: 'a receita em petróleo é cotada em dólar e parte dos custos/dívida é em reais', peso: 2 },
      { t: ['sancoes', 'sanctions', 'guerra', 'conflito no oriente medio', 'estreito de ormuz'], mec: 'choques de oferta geopolíticos alteram o preço do petróleo', peso: 2 },
      { t: ['china demanda', 'demanda da china', 'china demand'], mec: 'a China é grande importadora de petróleo; demanda fraca pressiona o preço', peso: 2 },
    ],
    consultaPt: 'petróleo Brent produção', consultaEn: 'oil Brent production',
  },
  mineracao: {
    rotulo: 'mineração',
    setor: ['mineradora', 'mineradoras', 'mineracao', 'mining', 'miner', 'extracao mineral'],
    produto: ['minerio de ferro', 'iron ore', 'pelotas', 'niquel', 'nickel', 'cobre', 'copper'],
    cadeia: ['siderurgia', 'aco', 'steel', 'ferrovia', 'porto de tubarao', 'carajas', 'pelotizacao', 'mina', 'barragem'],
    geografia: ['china', 'minas gerais'],
    macro: [
      { t: ['preco do minerio', 'iron ore price', 'dalian', 'singapura minerio'], mec: 'a receita de mineradoras acompanha o preço do minério/metal', peso: 3 },
      { t: ['china', 'construcao civil chinesa', 'imobiliario chines', 'china property', 'china stimulus', 'estimulo da china'], mec: 'a China responde pela maior parte da demanda por minério e metais', peso: 2 },
      { t: ['dolar', 'cambio'], mec: 'vendas em dólar contra custos em reais', peso: 2 },
    ],
    consultaPt: 'minério de ferro China preço', consultaEn: 'iron ore China demand price',
  },
  siderurgia: {
    rotulo: 'siderurgia e metalurgia',
    setor: ['siderurgia', 'siderurgica', 'siderurgicas', 'steelmaker', 'steel', 'metalurgia'],
    produto: ['aco', 'aco longo', 'aco plano', 'laminados', 'vergalhao', 'bobinas', 'steel prices'],
    cadeia: ['minerio de ferro', 'carvao siderurgico', 'sucata', 'coque', 'construcao civil', 'industria automotiva'],
    geografia: ['china exportacao de aco', 'antidumping', 'tarifa de importacao de aco', 'section 232'],
    macro: [
      { t: ['antidumping', 'tarifa de importacao de aco', 'tarifa sobre aco', 'steel tariffs', 'section 232'], mec: 'tarifas e antidumping alteram a concorrência de aço importado e os preços internos', peso: 3 },
      { t: ['china', 'minerio de ferro'], mec: 'excesso de oferta chinesa e custo do minério afetam preço e margem do aço', peso: 2 },
    ],
    consultaPt: 'aço siderurgia preço', consultaEn: 'steel prices tariffs',
  },
  bancos: {
    rotulo: 'bancos',
    setor: ['bancos', 'setor bancario', 'bancos brasileiros', 'banks', 'banking', 'banking sector'],
    produto: ['credito', 'carteira de credito', 'inadimplencia', 'spread bancario', 'margem financeira', 'cartao de credito', 'tarifas bancarias', 'net interest margin', 'loan growth', 'credit quality', 'provisoes'],
    cadeia: ['compulsorio', 'resolucao do cmn', 'basileia', 'capital regulatorio', 'pix'],
    geografia: [],
    macro: [
      { t: ['selic', 'copom', 'taxa basica de juros'], mec: 'a Selic afeta o custo de captação, o spread e a inadimplência da carteira de crédito', peso: 3 },
      { t: ['inadimplencia', 'endividamento das familias'], mec: 'inadimplência maior eleva provisões e reduz o lucro', peso: 3 },
      { t: ['federal reserve', 'fomc', 'treasury yields', 'yield curve'], mec: 'juros e curva de juros alteram margem financeira e valor de ativos', peso: 2 },
    ],
    consultaPt: 'banco crédito inadimplência resultado', consultaEn: 'bank earnings credit quality',
  },
  seguros_financeiro: {
    rotulo: 'seguros e serviços financeiros',
    setor: ['seguradora', 'seguradoras', 'insurance', 'corretora', 'bolsa de valores'],
    produto: ['sinistralidade', 'premios emitidos', 'resseguro', 'volume negociado', 'previdencia'],
    cadeia: ['susep'],
    geografia: [],
    macro: [{ t: ['selic', 'copom'], mec: 'juros alteram o resultado financeiro das reservas e o volume de negociação', peso: 2 }],
    consultaPt: 'seguradora sinistralidade resultado', consultaEn: 'insurance earnings',
  },
  maquinas_industrial: {
    rotulo: 'bens de capital e máquinas',
    setor: ['bens de capital', 'industria de maquinas', 'maquinas e equipamentos', 'industrial', 'capital goods', 'fabricante de equipamentos'],
    produto: ['motores eletricos', 'motor eletrico', 'transformadores', 'geradores', 'aerogeradores', 'turbinas eolicas', 'automacao industrial', 'inversores de frequencia', 'subestacoes', 'electric motors', 'wind turbines', 'industrial automation'],
    cadeia: ['cobre', 'aco silicio', 'energia renovavel', 'infraestrutura eletrica', 'data center', 'eletrificacao'],
    geografia: ['mexico', 'estados unidos', 'china', 'europa'],
    macro: [
      { t: ['investimento industrial', 'utilizacao da capacidade', 'pmi industrial', 'producao industrial'], mec: 'investimento e produção industrial puxam a demanda por equipamentos', peso: 3 },
      { t: ['dolar', 'cambio'], mec: 'receitas de exportação em dólar e insumos importados', peso: 2 },
      { t: ['cobre', 'copper'], mec: 'cobre é insumo relevante de motores e transformadores', peso: 2 },
    ],
    consultaPt: 'motores elétricos energia renovável investimento industrial', consultaEn: 'electric motors industrial automation demand',
  },
  energia_eletrica: {
    rotulo: 'energia elétrica',
    setor: ['energia eletrica', 'eletricas', 'setor eletrico', 'distribuidora de energia', 'geradora de energia', 'transmissora', 'utilities', 'power utility'],
    produto: ['tarifa de energia', 'revisao tarifaria', 'reajuste tarifario', 'distribuicao de energia', 'energia renovavel', 'leilao de transmissao', 'bandeira tarifaria'],
    cadeia: ['aneel', 'ons', 'pld', 'reservatorios', 'hidrologia', 'cmse', 'ccee'],
    geografia: [],
    macro: [
      { t: ['pld', 'bandeira tarifaria', 'reservatorios', 'hidrologia'], mec: 'preço de curto prazo e hidrologia afetam receita de geradoras e custo de distribuidoras', peso: 3 },
      { t: ['ipca', 'igpm', 'selic'], mec: 'tarifas são corrigidas por inflação e a dívida é sensível a juros', peso: 2 },
    ],
    consultaPt: 'energia elétrica ANEEL tarifa', consultaEn: 'Brazil power utility tariff',
  },
  saneamento: {
    rotulo: 'saneamento',
    setor: ['saneamento', 'agua e esgoto', 'water utility'],
    produto: ['tarifa de agua', 'reajuste tarifario', 'concessao de saneamento', 'universalizacao', 'esgoto'],
    cadeia: ['marco legal do saneamento', 'privatizacao', 'agencia reguladora', 'arsesp'],
    geografia: [],
    macro: [{ t: ['ipca', 'selic'], mec: 'reajuste tarifário indexado à inflação e dívida sensível a juros', peso: 2 }],
    consultaPt: 'saneamento concessão tarifa', consultaEn: 'Brazil water utility concession',
  },
  varejo: {
    rotulo: 'varejo e consumo',
    setor: ['varejo', 'varejista', 'varejistas', 'retail', 'retailer'],
    produto: ['vendas mesmas lojas', 'vendas no varejo', 'e-commerce', 'ecommerce', 'same store sales', 'consumer spending'],
    cadeia: ['logistica', 'estoques', 'fornecedores', 'black friday', 'natal'],
    geografia: [],
    macro: [
      { t: ['renda disponivel', 'consumo das familias', 'confianca do consumidor', 'inadimplencia', 'desemprego'], mec: 'renda e crédito das famílias determinam o consumo', peso: 3 },
      { t: ['selic', 'copom', 'ipca'], mec: 'juros e inflação reduzem poder de compra e encarecem o crédito ao consumidor', peso: 2 },
    ],
    consultaPt: 'varejo vendas consumo', consultaEn: 'retail sales consumer spending',
  },
  construcao: {
    rotulo: 'construção civil',
    setor: ['construcao civil', 'incorporadora', 'incorporadoras', 'construtora', 'homebuilder', 'real estate developer'],
    produto: ['lancamentos', 'vendas liquidas', 'vso', 'distratos', 'minha casa minha vida', 'financiamento imobiliario', 'vgv'],
    cadeia: ['cimento', 'inccm', 'incc', 'custo da construcao', 'terrenos'],
    geografia: [],
    macro: [{ t: ['selic', 'copom', 'financiamento imobiliario', 'poupanca sbpe'], mec: 'juros e crédito imobiliário determinam vendas e custo de financiamento', peso: 3 }],
    consultaPt: 'construção civil lançamentos Selic', consultaEn: 'Brazil homebuilders',
  },
  transporte_logistica: {
    rotulo: 'transporte e logística',
    setor: ['logistica', 'transporte', 'concessionaria de rodovias', 'ferrovias', 'companhia aerea', 'aviacao', 'airline', 'airlines', 'locadora de veiculos'],
    produto: ['pedagio', 'frete', 'trafego de passageiros', 'asks', 'rask', 'volume transportado', 'revenue passenger'],
    cadeia: ['combustivel de aviacao', 'querosene de aviacao', 'diesel', 'safra'],
    geografia: [],
    macro: [
      { t: ['querosene de aviacao', 'preco do petroleo', 'brent', 'diesel'], mec: 'combustível é um dos maiores custos do transporte', peso: 3 },
      { t: ['dolar', 'cambio'], mec: 'arrendamento de aeronaves, peças e combustível são indexados ao dólar', peso: 2 },
    ],
    consultaPt: 'logística transporte combustível', consultaEn: 'transport logistics fuel costs',
  },
  telecom_tech: {
    rotulo: 'telecomunicações e tecnologia',
    setor: ['telecomunicacoes', 'operadora de telefonia', 'telecom', 'software'],
    produto: ['base de clientes', 'arpu', 'fibra optica', '5g', 'banda larga', 'assinantes', 'cloud', 'saas'],
    cadeia: ['anatel', 'espectro', 'torres', 'data center'],
    geografia: [],
    macro: [{ t: ['ipca', 'selic'], mec: 'reajustes por inflação e dívida sensível a juros', peso: 2 }],
    consultaPt: 'telecomunicações Anatel assinantes', consultaEn: 'telecom subscribers',
  },
  saude_farma: {
    rotulo: 'saúde e farmacêutico',
    setor: ['saude', 'hospital', 'hospitais', 'operadora de saude', 'plano de saude', 'farmaceutica', 'farmacia', 'drogaria', 'pharma', 'pharmaceutical', 'healthcare', 'biotech'],
    produto: ['sinistralidade', 'medicamentos', 'vacina', 'aprovacao do fda', 'fda', 'ensaio clinico', 'clinical trial', 'reajuste de planos', 'procedimentos'],
    cadeia: ['anvisa', 'ans', 'patente', 'genericos'],
    geografia: [],
    macro: [{ t: ['ipca medico', 'reajuste de planos', 'ans reajuste'], mec: 'reajustes regulados definem receita e margem de planos de saúde', peso: 2 }],
    consultaPt: 'saúde Anvisa ANS resultado', consultaEn: 'healthcare pharma FDA',
  },
  alimentos_agro: {
    rotulo: 'alimentos e agronegócio',
    setor: ['alimentos', 'frigorifico', 'frigorificos', 'proteina animal', 'agronegocio', 'agribusiness', 'sucroalcooleiro', 'acucar e etanol', 'food producer'],
    produto: ['carne bovina', 'frango', 'suinos', 'soja', 'milho', 'acucar', 'etanol', 'cafe', 'leite', 'exportacao de carne', 'beef', 'chicken', 'sugar'],
    cadeia: ['safra', 'abate', 'racao', 'fertilizantes', 'embargo', 'gripe aviaria'],
    geografia: ['china', 'estados unidos', 'oriente medio', 'uniao europeia'],
    macro: [
      { t: ['dolar', 'cambio'], mec: 'exportações precificadas em dólar contra custos em reais', peso: 2 },
      { t: ['preco do milho', 'preco da soja', 'preco do boi', 'preco do acucar', 'embargo', 'gripe aviaria'], mec: 'preço de insumos/commodities e barreiras sanitárias afetam margem e volume', peso: 3 },
    ],
    consultaPt: 'exportação carne soja milho preço', consultaEn: 'Brazil beef chicken exports prices',
  },
  papel_celulose: {
    rotulo: 'papel e celulose',
    setor: ['celulose', 'papel e celulose', 'pulp', 'pulp and paper'],
    produto: ['preco da celulose', 'pulp price', 'fibra curta', 'eucalipto', 'papel'],
    cadeia: ['fabrica de celulose', 'florestal', 'ferrovia', 'porto'],
    geografia: ['china', 'europa'],
    macro: [
      { t: ['preco da celulose', 'pulp price', 'china celulose'], mec: 'receita acompanha o preço da celulose em dólar, com a China como principal comprador', peso: 3 },
      { t: ['dolar', 'cambio'], mec: 'exportação em dólar contra custos em reais', peso: 2 },
    ],
    consultaPt: 'celulose preço China', consultaEn: 'pulp prices China',
  },
  petroquimica: {
    rotulo: 'petroquímica',
    setor: ['petroquimica', 'quimica', 'petrochemical', 'chemicals'],
    produto: ['resinas', 'polietileno', 'pvc', 'nafta', 'spread petroquimico'],
    cadeia: ['nafta', 'etano', 'gas natural', 'plastico'],
    geografia: ['china', 'estados unidos'],
    macro: [
      { t: ['nafta', 'spread petroquimico', 'preco do petroleo', 'brent'], mec: 'o custo da nafta/petróleo e o spread das resinas definem a margem', peso: 3 },
      { t: ['dolar', 'cambio'], mec: 'preços de resinas e insumos em dólar', peso: 2 },
    ],
    consultaPt: 'petroquímica resinas spread', consultaEn: 'petrochemical resin spreads',
  },
  semicondutores: {
    rotulo: 'semicondutores',
    setor: ['semicondutores', 'semiconductor', 'semiconductors', 'chipmaker', 'chip maker', 'chips'],
    produto: ['gpu', 'gpus', 'chips de ia', 'ai chips', 'data center', 'acelerador de ia', 'wafer', 'memoria hbm', 'hbm'],
    cadeia: ['tsmc', 'foundry', 'fundicao', 'asml', 'litografia', 'cadeia de suprimentos de chips', 'sk hynix', 'cowos'],
    geografia: ['taiwan', 'china', 'coreia do sul'],
    macro: [
      { t: ['export controls', 'controle de exportacao', 'restricoes de exportacao de chips', 'chips act', 'tarifas sobre semicondutores', 'semiconductor tariffs'], mec: 'restrições de exportação e tarifas afetam vendas por região e a cadeia de produção', peso: 3 },
      { t: ['capex de data centers', 'hyperscaler', 'hyperscalers', 'ai capex', 'investimento em ia'], mec: 'investimento das big techs em IA determina a demanda por chips', peso: 3 },
    ],
    consultaPt: 'semicondutores chips IA data center', consultaEn: 'semiconductor AI chips data center demand',
  },
  tecnologia_us: {
    rotulo: 'tecnologia',
    setor: ['big tech', 'big techs', 'tecnologia', 'tech giant', 'technology sector', 'software'],
    produto: ['nuvem', 'cloud', 'inteligencia artificial', 'artificial intelligence', 'iphone', 'servicos', 'assinaturas', 'publicidade digital'],
    cadeia: ['cadeia de suprimentos', 'supply chain', 'tsmc', 'foxconn', 'semicondutores'],
    geografia: ['china', 'india', 'europa', 'eua'],
    macro: [
      { t: ['antitruste', 'antitrust', 'dma', 'digital markets act', 'tarifas', 'tariffs', 'export controls'], mec: 'regulação e tarifas afetam receita, custo e acesso a mercados', peso: 3 },
      { t: ['federal reserve', 'fomc', 'treasury yields', 'taxa de juros'], mec: 'juros altos reduzem o valor presente de fluxos futuros de empresas de crescimento', peso: 2 },
    ],
    consultaPt: 'big tech resultado', consultaEn: 'earnings guidance',
  },
  financeiro_us: {
    rotulo: 'bancos e finanças dos EUA',
    setor: ['wall street banks', 'bank stocks', 'regional banks', 'banks', 'financials'],
    produto: ['net interest income', 'loan growth', 'credit quality', 'investment banking', 'trading revenue', 'stress test'],
    cadeia: ['fdic', 'basel', 'capital requirements'],
    geografia: [],
    macro: [{ t: ['federal reserve', 'fomc', 'interest rates', 'yield curve', 'treasury yields'], mec: 'juros e curva de juros afetam margem financeira e qualidade de crédito', peso: 3 }],
    consultaPt: 'banco EUA resultado', consultaEn: 'bank earnings net interest income',
  },
  energia_us: {
    rotulo: 'energia dos EUA',
    setor: ['oil majors', 'shale', 'energy sector', 'refiner', 'refiners', 'oil and gas'],
    produto: ['crude oil', 'oil production', 'natural gas', 'refining margins', 'barrels'],
    cadeia: ['permian', 'opec', 'refinery', 'pipeline'],
    geografia: ['permian', 'gulf of mexico', 'middle east'],
    macro: [{ t: ['brent', 'wti', 'oil prices', 'opec', 'opep'], mec: 'a receita acompanha o preço do petróleo e do gás', peso: 3 }],
    consultaPt: 'petróleo Brent produção', consultaEn: 'oil prices production',
  },
  generico: {
    rotulo: 'setor não classificado',
    setor: [], produto: [], cadeia: [], geografia: [], macro: [], consultaPt: '', consultaEn: 'earnings SEC filings news',
  },
};

/** Detecção do perfil a partir do setor CVM / TradingView / SIC (dados reais, não lista fixa de empresas). */
function perfilPorSetor(setorCvm, setorTv, sic, mercado) {
  const c = norm(setorCvm), t = norm(setorTv), s = norm(sic);
  if (mercado === 'US') {
    if (/crude petroleum|petroleum refining|oil|natural gas/.test(s)) return 'energia_us';
    if (/semiconductor|electronic components/.test(s)) return 'semicondutores';
    if (/software|computer|electronic computers|data processing|programming|prepackaged/.test(s)) return 'tecnologia_us';
    if (/bank|security brokers|investment advice|finance/.test(s)) return 'financeiro_us';
    if (/pharmaceutical|biological|medical|surgical|hospital/.test(s)) return 'saude_farma';
    if (/gold|silver|ores|mining/.test(s)) return 'mineracao';
    if (/electric services|electric other/.test(s)) return 'energia_eletrica';
    if (/air transportation|trucking|railroad/.test(s)) return 'transporte_logistica';
    if (/retail|variety|grocery/.test(s)) return 'varejo';
    return 'generico';
  }
  if (/petroleo e gas/.test(c)) return 'petroleo_gas';
  if (/extracao mineral/.test(c)) return 'mineracao';
  if (/metalurgia e siderurgia/.test(c)) return 'siderurgia';
  if (/\bbancos\b|intermediacao financeira/.test(c)) return 'bancos';
  if (/seguradoras|corretoras|bolsas de valores/.test(c)) return 'seguros_financeiro';
  if (/maquinas|equipamentos|maqs|veic e pecas/.test(c)) return 'maquinas_industrial';
  if (/energia eletrica/.test(c)) return 'energia_eletrica';
  if (/saneamento/.test(c)) return 'saneamento';
  if (/comercio|atacado e varejo|textil e vestuario|brinquedos|bebidas e fumo/.test(c)) return 'varejo';
  if (/construcao civil/.test(c)) return 'construcao';
  if (/transporte e logistica|hospedagem e turismo/.test(c)) return 'transporte_logistica';
  if (/telecomunicacoes|comunicacao e informatica/.test(c)) return 'telecom_tech';
  if (/servicos medicos|farmaceutico|higiene/.test(c)) return 'saude_farma';
  if (/alimentos|agricultura/.test(c)) return 'alimentos_agro';
  if (/papel e celulose|reflorestamento/.test(c)) return 'papel_celulose';
  if (/petroquimicos|borracha/.test(c)) return 'petroquimica';
  // setor TradingView como reserva (holdings "Sem Setor Principal" etc.)
  if (/energy minerals/.test(t)) return 'petroleo_gas';
  if (/non energy minerals/.test(t)) return 'mineracao';
  if (/finance/.test(t)) return 'bancos';
  if (/utilities/.test(t)) return 'energia_eletrica';
  if (/producer manufacturing/.test(t)) return 'maquinas_industrial';
  if (/retail trade|consumer/.test(t)) return 'varejo';
  if (/health/.test(t)) return 'saude_farma';
  if (/transportation/.test(t)) return 'transporte_logistica';
  if (/communications|technology/.test(t)) return 'telecom_tech';
  return 'generico';
}

/* ============================================================================
 * AJUSTES POR EMPRESA (apelidos, produtos específicos, concorrentes). Complementam — não substituem — o mapa gerado.
 * ============================================================================ */
const AJUSTES = {
  PRIO: { aliases: ['petrorio', 'petro rio', 'prio'], produto: ['campo de frade', 'albacora leste', 'campo de polvo', 'tubarao martelo', 'wahoo', 'frade'], concorrentes: ['petrobras', 'brava energia', '3r petroleum', 'enauta', 'petroreconcavo'], en: 'PRIO PetroRio oil Brazil' },
  PETR: { aliases: ['petrobras', 'petroleo brasileiro'], produto: ['pre sal', 'refino', 'combustiveis', 'diesel', 'gasolina'], concorrentes: ['prio', 'brava energia', 'vibra', 'ultrapar', 'shell brasil'], en: 'Petrobras PBR oil Brazil' },
  VALE: { aliases: ['vale s a', 'vale sa', 'vale base metals', 'mineradora vale'], ambiguos: ['vale'], produto: ['minerio de ferro', 'pelotas', 'niquel', 'cobre'], concorrentes: ['rio tinto', 'bhp', 'fortescue', 'anglo american', 'csn mineracao'], en: 'Vale VALE iron ore Brazil' },
  ITUB: { aliases: ['itau', 'itau unibanco', 'itau unibanco holding'], concorrentes: ['bradesco', 'banco do brasil', 'santander brasil', 'btg pactual', 'nubank', 'caixa economica'], en: 'Itau Unibanco ITUB Brazil' },
  BBDC: { aliases: ['bradesco'], concorrentes: ['itau', 'banco do brasil', 'santander brasil', 'btg pactual', 'nubank'], en: 'Bradesco BBD Brazil' },
  BBAS: { aliases: ['banco do brasil'], concorrentes: ['itau', 'bradesco', 'caixa economica', 'santander brasil'], produto: ['credito rural', 'plano safra'], en: 'Banco do Brasil Brazil' },
  WEGE: { aliases: ['weg', 'weg s a', 'weg sa'], produto: ['motores eletricos', 'transformadores', 'geradores', 'aerogeradores', 'automacao industrial', 'tintas e vernizes', 'inversores de frequencia'], concorrentes: ['siemens', 'abb', 'schneider electric', 'nidec', 'siemens energy', 'ge vernova'], geografia: ['mexico', 'estados unidos', 'china', 'india', 'europa'], en: 'WEG Brazil electric motors industrial' },
  AAPL: { aliases: ['apple', 'apple inc'], produto: ['iphone', 'ipad', 'mac', 'app store', 'apple watch', 'apple intelligence', 'airpods'], cadeia: ['foxconn', 'tsmc', 'qualcomm'], concorrentes: ['samsung', 'huawei', 'google', 'microsoft', 'xiaomi'], geografia: ['china', 'india'], en: 'Apple AAPL iPhone earnings' },
  NVDA: { aliases: ['nvidia', 'nvidia corp'], produto: ['gpu', 'blackwell', 'h100', 'h200', 'cuda', 'data center', 'chips de ia', 'ai chips', 'geforce'], cadeia: ['tsmc', 'sk hynix', 'hbm', 'cowos'], concorrentes: ['amd', 'intel', 'broadcom', 'google tpu', 'huawei ascend'], geografia: ['china', 'taiwan'], en: 'Nvidia NVDA AI chips data center' },
  MSFT: { aliases: ['microsoft'], produto: ['azure', 'copilot', 'windows', 'office 365', 'xbox', 'openai'], concorrentes: ['amazon web services', 'aws', 'google cloud', 'oracle'], en: 'Microsoft MSFT Azure cloud' },
  AMZN: { aliases: ['amazon'], produto: ['aws', 'prime', 'amazon web services', 'logistica da amazon'], concorrentes: ['microsoft azure', 'google cloud', 'walmart', 'mercado livre'], en: 'Amazon AMZN AWS' },
  GOOGL: { aliases: ['alphabet', 'google'], produto: ['busca', 'youtube', 'google cloud', 'gemini', 'waymo'], concorrentes: ['microsoft', 'openai', 'meta', 'apple'], en: 'Alphabet GOOGL Google search' },
  TSLA: { aliases: ['tesla'], produto: ['model y', 'model 3', 'cybertruck', 'robotaxi', 'supercharger', 'fsd'], concorrentes: ['byd', 'ford', 'general motors', 'volkswagen', 'rivian'], geografia: ['china', 'europa'], en: 'Tesla TSLA EV deliveries' },
  META: { aliases: ['meta platforms', 'facebook', 'instagram', 'whatsapp'], produto: ['publicidade digital', 'reality labs', 'llama', 'threads'], concorrentes: ['google', 'tiktok', 'snap', 'x corp'], en: 'Meta Platforms META advertising' },
};

/* ============================================================================
 * ÍNDICE DE ENTIDADES (construído uma vez a partir dos dados gerados)
 * ============================================================================ */
const SUFIXOS = new Set(['s', 'a', 'sa', 'ltda', 'holding', 'participacoes', 'part', 'cia', 'companhia', 'de', 'do', 'da', 'dos', 'das', 'e', 'em', 'pfd', 'on', 'pn', 'unt', 'the', 'inc', 'corp', 'corporation', 'co', 'plc', 'ltd', 'nv', 'adr', 'sponsored', 'class']);
const GENERICOS = new Set(['banco', 'brasil', 'brasileira', 'brasileiro', 'grupo', 'empresa', 'energia', 'rede', 'sao', 'santa', 'nova', 'novo', 'industria', 'industrias', 'comercio', 'servicos', 'saude', 'minas', 'gerais', 'companhia', 'centrais', 'eletricas', 'eletrica', 'petroleo', 'gas', 'agro', 'agricola', 'metalurgica', 'siderurgica', 'transmissao', 'participacoes', 'investimentos', 'financeira', 'financeiro', 'seguros', 'distribuidora', 'telecomunicacoes', 'concessionaria', 'rodovias', 'educacao', 'holding', 'unibanco', 'bank', 'group', 'american', 'united', 'first', 'general', 'national', 'international', 'global', 'capital', 'financial', 'energy', 'systems', 'technologies', 'brasileiras', 'mineracao', 'lojas', 'magazine', 'casas', 'instituto', 'usinas', 'cia', 'bco', 'auto', 'raia', 'mais', 'logistica', 'alimentos', 'papel', 'celulose', 'sistemas', 'tecnologia', 'iguatemi', 'cyrela']);
const AMBIGUOS_BASE = new Set(['vale', 'azul', 'gol', 'via', 'meta', 'light', 'rede', 'visa', 'target', 'block', 'time', 'oi']);
const ORDEM_CLASSE = ['4', '3', '11', '5', '6', '7', '8'];

function derivarAliasesDeNome(nomes) {
  const out = new Set();
  for (const n of nomes) {
    const toks = norm(n).trim().split(' ').filter(Boolean);
    const limpos = toks.filter((t) => !SUFIXOS.has(t));
    if (!limpos.length) continue;
    const completo = limpos.slice(0, 4).join(' ');
    if (limpos.length >= 2) out.add(completo);
    if (limpos.length >= 2) out.add(limpos.slice(0, 2).join(' '));
    const primeiro = limpos[0];
    if (limpos.length === 1 || (primeiro.length >= 4 && !GENERICOS.has(primeiro))) out.add(primeiro);
  }
  return [...out].filter((a) => a.length >= 3);
}

/** Nome ambíguo (palavra comum): só vale com inicial maiúscula e fora de locuções como "Vale a pena". */
function reAmbiguo(alias) {
  const cap = alias.charAt(0).toUpperCase() + alias.slice(1);
  return new RegExp('(?<![A-Za-zÀ-ú])' + cap + '(?![A-Za-zÀ-ú])(?!\\s+(?:a\\s+pena|ressaltar|lembrar|destacar|notar|dizer|mais|menos|muito|como|para|por|se|que|o\\s+quê|tudo))');
}

function nomeBonito(n) {
  const t = String(n || '').replace(/\s+/g, ' ').trim();
  const sem = t.replace(/\s+S\.?\/?A\.?$/i, '');
  return sem.length > 3 && sem === sem.toUpperCase() ? sem.toLowerCase().replace(/(^|[\s\-/.(])([a-zà-ú])/g, (m, p, c) => p + c.toUpperCase()) : sem;
}

const INDICE = { tickers: new Map(), aliases: new Map(), pronto: false };

function escolherPrimario(tickers) {
  for (const suf of ORDEM_CLASSE) { const t = tickers.find((x) => x.endsWith(suf)); if (t) return t; }
  return tickers[0];
}

function montarEntidade({ tickers, mercado, nomes, nomeExibicao, setorCvm, setorTv, sic }) {
  const raiz = tickers[0].replace(/\d+$/, '');
  const ajuste = AJUSTES[raiz] || AJUSTES[tickers.find((t) => AJUSTES[t])] || null;
  const perfilId = perfilPorSetor(setorCvm, setorTv, sic, mercado);
  const aliases = new Set([...derivarAliasesDeNome(nomes), ...(ajuste?.aliases || []).map((a) => norm(a).trim())]);
  const ambiguos = new Set((ajuste?.ambiguos || []).map((a) => norm(a).trim()));
  for (const a of [...aliases]) if (AMBIGUOS_BASE.has(a)) { ambiguos.add(a); aliases.delete(a); }
  return {
    ticker: escolherPrimario(tickers), tickers: [...tickers], mercado, raiz: raiz.length >= 3 ? raiz.toUpperCase() : '',
    nome: nomeExibicao, aliases: [...aliases], ambiguos: [...ambiguos],
    setorOrigem: setorCvm || sic || setorTv || '', perfilId, perfil: PERFIS[perfilId],
    produtoExtra: ajuste?.produto || [], cadeiaExtra: ajuste?.cadeia || [], geografiaExtra: ajuste?.geografia || [],
    concorrentes: ajuste?.concorrentes || [], en: ajuste?.en || '',
  };
}

function garantirIndice() {
  if (INDICE.pronto) return;
  const registrar = (ent) => {
    for (const t of ent.tickers) INDICE.tickers.set(t.toLowerCase(), ent);
    for (const a of ent.aliases) if (!INDICE.aliases.has(a)) INDICE.aliases.set(a, { ent, ambiguo: false });
    for (const a of ent.ambiguos) if (!INDICE.aliases.has(a)) INDICE.aliases.set(a, { ent, ambiguo: true });
  };
  for (const [tickers, nome, setor, setorTv, nomeTv] of EMPRESAS_BR) {
    registrar(montarEntidade({ tickers, mercado: 'BR', nomes: [nome, nomeTv].filter(Boolean), nomeExibicao: nomeBonito(nome), setorCvm: setor, setorTv }));
  }
  for (const [tk, nomes, sicDesc, sic] of EMPRESAS_US) {
    if (INDICE.tickers.has(tk.toLowerCase())) continue;
    const lista = String(nomes || '').split('|').filter(Boolean);
    const ent = montarEntidade({ tickers: [tk], mercado: 'US', nomes: lista, nomeExibicao: lista[0] || tk, setorCvm: '', setorTv: '', sic: sicDesc || sic });
    ent.aliases = ent.aliases.filter((a) => a.length >= 4 || lista.some((n) => norm(n).trim() === a));
    registrar(ent);
  }
  INDICE.pronto = true;
}

const SIGLAS_NAO_TICKER = new Set(['CEO', 'CFO', 'IPO', 'USD', 'BRL', 'EUA', 'FED', 'PIB', 'GDP', 'CPI', 'PCE', 'ETF', 'SEC', 'CVM', 'B3', 'IA', 'AI', 'EPS', 'ROE', 'ROIC', 'RSI', 'MACD', 'OBV', 'ATR', 'ADX', 'IBOV', 'WIN', 'WDO', 'DI', 'FII', 'FIIS', 'NYSE', 'IPCA', 'IGPM', 'FOMC', 'OPEP', 'OPEC', 'ANP', 'USA', 'UK', 'EU', 'ON', 'PN', 'EBIT', 'EBITDA', 'ROA', 'ROI', 'PEG', 'LPA', 'BDR', 'ESG', 'DRE', 'FCF', 'TIR', 'VPL', 'CAGR', 'OTC', 'REIT', 'SPAC', 'ADR', 'IFRS', 'GAAP', 'DOW', 'SPX', 'VIX', 'DXY', 'CDI', 'CDB', 'LCI', 'LCA', 'NTNB', 'BTC', 'ETH', 'SELIC', 'COPOM', 'IBGE', 'BCB', 'STF', 'PETR', 'ANBIMA', 'ALL', 'FOR', 'NOW', 'ARE', 'CAN', 'ONE', 'BIG', 'SO', 'IT', 'A']);

function sanitizarTicker(t) {
  return String(t || '').trim().toUpperCase().replace(/[^A-Z0-9.]/g, '');
}

/** Resolve uma entidade a partir de ticker conhecido (ou desconhecido: entidade mínima, só ticker/nome). */
export function resolverEntidade(tickerOuNome) {
  garantirIndice();
  const raw = String(tickerOuNome || '').trim();
  if (!raw) return null;
  const tk = sanitizarTicker(raw);
  const porTicker = INDICE.tickers.get(tk.toLowerCase());
  if (porTicker) return { ...porTicker, ticker: porTicker.tickers.includes(tk) ? tk : porTicker.ticker };
  const porAlias = INDICE.aliases.get(norm(raw).trim());
  if (porAlias) return porAlias.ent;
  if (/^[A-Z0-9]{1,6}(\.[A-Z])?$/.test(tk)) {
    const mercado = /^[A-Z]{4}\d{1,2}$/.test(tk) ? 'BR' : 'US';
    return {
      ticker: tk, tickers: [tk], mercado, raiz: mercado === 'BR' ? tk.replace(/\d+$/, '') : '', nome: tk, aliases: [], ambiguos: [],
      setorOrigem: '', perfilId: 'generico', perfil: PERFIS.generico, produtoExtra: [], cadeiaExtra: [], geografiaExtra: [], concorrentes: [], en: '', desconhecida: true,
    };
  }
  return null;
}

/**
 * Detecta a empresa-alvo no texto da pergunta: ticker (qualquer caixa para B3; MAIÚSCULAS para EUA),
 * depois nome/apelido. Nunca usa palavras genéricas.
 */
export function extrairEntidadeDoTexto(texto) {
  garantirIndice();
  const t = String(texto || '');
  const mBr = t.match(/\b([A-Za-z]{4}(?:3|4|5|6|7|8|11))\b/);
  if (mBr) {
    const e = resolverEntidade(mBr[1]);
    if (e && (!e.desconhecida || mBr[1] === mBr[1].toUpperCase())) return e;
  }
  const mEx = t.match(/\b(?:ticker|NASDAQ|NYSE)\s*:\s*\$?([A-Za-z]{1,5}(?:\.[A-Z])?)\b/i);
  if (mEx) { const e = resolverEntidade(mEx[1]); if (e) return e; }
  for (const m of t.matchAll(/\$([A-Za-z]{1,5})\b|\b([A-Z]{3,5})\b/g)) {
    const cand = (m[1] || m[2] || '').toUpperCase();
    if (!cand || SIGLAS_NAO_TICKER.has(cand)) continue;
    const e = INDICE.tickers.get(cand.toLowerCase());
    if (e && e.mercado === 'US') return e;
  }
  const hay = norm(t);
  let melhor = null;
  for (const [alias, { ent, ambiguo }] of INDICE.aliases) {
    if (alias.length < 3 || !hay.includes(' ' + alias + ' ')) continue;
    if (ambiguo && !reAmbiguo(alias).test(t)) continue;
    if (!melhor || alias.length > melhor.alias.length) melhor = { alias, ent };
  }
  return melhor ? melhor.ent : null;
}

/* ============================================================================
 * AVALIAÇÃO DE RELEVÂNCIA DE UMA NOTÍCIA PARA UMA EMPRESA
 * ============================================================================ */
const ROTULOS = {
  ticker: 'ticker', nome: 'nome', nome_ambiguo: 'nome (ambíguo)', produto: 'produto/atividade', cadeia: 'cadeia produtiva',
  concorrente: 'concorrente', setor: 'setor', geografia: 'geografia', macro: 'macro+mecanismo',
};
const PRIORIDADE = ['ticker', 'nome', 'produto', 'cadeia', 'concorrente', 'macro', 'setor', 'geografia', 'nome_ambiguo'];

function acharTermos(hay, termos) {
  const achados = [];
  for (const t of termos) if (tem(hay, t)) achados.push(t);
  return achados;
}

function pontuarCategoria(base, qtd) {
  return qtd ? base + Math.min(1.5, 0.75 * (qtd - 1)) : 0;
}

function textoImpacto(tipo, ent, termo, mec) {
  const a = ent.ticker;
  switch (tipo) {
    case 'ticker': return `Cita ${a} diretamente; leia o fato na fonte antes de supor efeito no preço.`;
    case 'nome': return `Cita a empresa (${ent.nome}) pelo nome; leia o fato na fonte antes de supor efeito no preço.`;
    case 'nome_ambiguo': return `Menciona um nome que também é palavra comum (${termo}); confirmar se trata de ${ent.nome}.`;
    case 'produto': return `Menciona "${termo}", atividade/produto de ${a}; o efeito depende de preço e volume no período.`;
    case 'cadeia': return `Menciona "${termo}", elo da cadeia de ${a}; pode alterar custo, demanda ou capacidade.`;
    case 'concorrente': return `Menciona concorrente (${termo}); pode indicar mudança competitiva para ${a}, sem citar a empresa.`;
    case 'setor': return `Notícia do setor de ${ent.perfil.rotulo} ("${termo}"); ${a} está exposta ao mesmo setor, sem ser citada.`;
    case 'geografia': return `Menciona "${termo}", região de operação ou exposição de ${a}.`;
    case 'macro': return `Fator macro "${termo}": ${mec}.`;
    default: return '';
  }
}

/** Ticker citado: B3 em qualquer caixa (ex.: prio3, PRIO3.SA); EUA só em MAIÚSCULAS (META ≠ "meta") e ≥3 letras ou com $/NYSE:/NASDAQ:. Raiz B3 (PRIO, RENT) só em MAIÚSCULAS. */
function tickerNoTexto(ent, original, hay) {
  if (ent.mercado === 'BR') {
    const t = ent.tickers.find((x) => tem(hay, x));
    if (t) return t;
    if (ent.raiz && new RegExp('(?<![A-Za-z0-9])' + ent.raiz + '(?![A-Za-z0-9])').test(original)) return ent.raiz;
    return null;
  }
  for (const x of ent.tickers) {
    const esc = x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp('(?<![A-Za-z0-9])\\$' + esc + '(?![A-Za-z0-9])', 'i').test(original)) return x;
    if (new RegExp('(?:NYSE|NASDAQ)\\s*:\\s*' + esc + '(?![A-Za-z0-9])', 'i').test(original)) return x;
    if (x.length >= 3 && new RegExp('(?<![A-Za-z0-9$])' + esc + '(?![A-Za-z0-9])').test(original)) return x;
  }
  return null;
}

export function avaliarRelevanciaNoticia(item, entidade, opts = {}) {
  const titulo = item?.titulo || item?.t || '';
  const resumo = item?.resumo || item?.r || '';
  const textoOriginal = `${titulo} ${resumo}`;
  const hay = norm(textoOriginal);
  const ent = entidade;
  if (!ent) return { relevante: false, score: 0, relacao: null, regras: [], motivo: 'sem_entidade' };
  const regras = [];
  let score = 0;
  const add = (tipo, termo, pts, mec) => { regras.push({ tipo, termo, pts, ...(mec ? { mecanismo: mec } : {}) }); score += pts; };

  // 1) ticker (todas as classes do grupo) — também "$PRIO3" ou "PRIO3.SA"
  const tk = tickerNoTexto(ent, textoOriginal, hay);
  if (tk) add('ticker', tk, 10);
  // 2) nome / apelidos
  const nomeHit = ent.aliases.find((a) => hay.includes(' ' + a + ' '));
  if (nomeHit) add('nome', nomeHit, 9);
  // 2b) nomes ambíguos (palavra comum): só com maiúscula inicial e valendo pouco
  const amb = ent.ambiguos.find((a) => reAmbiguo(a).test(textoOriginal));
  if (amb && !nomeHit) add('nome_ambiguo', amb, 2);

  const p = ent.perfil;
  const prod = acharTermos(hay, [...p.produto, ...ent.produtoExtra]);
  if (prod.length) add('produto', prod[0], pontuarCategoria(3, prod.length));
  const cad = acharTermos(hay, [...p.cadeia, ...ent.cadeiaExtra]);
  if (cad.length) add('cadeia', cad[0], pontuarCategoria(3, cad.length));
  const conc = acharTermos(hay, ent.concorrentes);
  if (conc.length) add('concorrente', conc[0], pontuarCategoria(3, conc.length));
  const set = acharTermos(hay, p.setor);
  if (set.length) add('setor', set[0], pontuarCategoria(2, set.length));
  const geo = acharTermos(hay, [...p.geografia, ...ent.geografiaExtra]);
  if (geo.length) add('geografia', geo[0], 1.5);
  for (const m of p.macro) {
    const hit = acharTermos(hay, m.t);
    if (hit.length) { add('macro', hit[0], m.peso, m.mec); }
  }

  const limiar = opts.limiar ?? LIMIAR_RELEVANCIA;
  const relevante = score >= limiar;
  const principal = relevante
    ? PRIORIDADE.map((t) => regras.find((r) => r.tipo === t)).find(Boolean)
    : null;
  return {
    relevante, score: Number(score.toFixed(2)),
    relacao: principal ? { tipo: principal.tipo, rotulo: ROTULOS[principal.tipo], termo: principal.termo, regras: regras.map((r) => ({ tipo: r.tipo, termo: r.termo })) } : null,
    impacto: principal ? textoImpacto(principal.tipo, ent, principal.termo, principal.mecanismo) : '',
    regras,
  };
}

/** Anexa fonte, data, relação e possível impacto aos itens mantidos; descarta os abaixo do limiar. */
export function filtrarNoticiasPorEntidade(itens, entidade, opts = {}) {
  const mantidos = [];
  const descartados = [];
  for (const it of Array.isArray(itens) ? itens : []) {
    const av = avaliarRelevanciaNoticia(it, entidade, opts);
    if (!av.relevante) { descartados.push({ titulo: it?.titulo || it?.t || '', score: av.score }); continue; }
    const dataIso = it.data_publicacao || it.d || it.data || null;
    mantidos.push({
      ...it,
      fonte: it.fonte || it.f || 'Fonte não identificada',
      data: dataIso ? String(dataIso).slice(0, 10) : 'sem data',
      relacao_ativo: av.relacao,
      relacao_rotulo: av.relacao.rotulo,
      impacto_possivel: av.impacto,
      relevancia_score: av.score,
      ativo_associado: entidade.ticker,
    });
  }
  mantidos.sort((a, b) => b.relevancia_score - a.relevancia_score);
  return { mantidos, descartados };
}

export function periodoDosItens(itens) {
  const ds = (itens || []).map((i) => Date.parse(i?.data_publicacao || i?.d || i?.data || '')).filter(Number.isFinite).sort((a, b) => a - b);
  if (!ds.length) return 'janela dos feeds consultados, itens sem data';
  const f = (t) => new Date(t).toISOString().slice(0, 10);
  return ds.length === 1 || f(ds[0]) === f(ds[ds.length - 1]) ? `em ${f(ds[0])}` : `de ${f(ds[0])} a ${f(ds[ds.length - 1])}`;
}

export function mensagemSemNoticiaRelevante(ativo, { periodo = 'janela dos feeds consultados', fontes = [], analisados = 0 } = {}) {
  const fs = [...new Set((fontes || []).filter(Boolean))].slice(0, 6);
  return `Nenhuma notícia relevante encontrada para ${ativo} (período: ${periodo}; fonte(s): ${fs.length ? fs.join(', ') : 'nenhuma respondeu'}${analisados ? `; ${analisados} item(ns) analisado(s) e descartado(s) por não citarem o ativo, seu setor, produto, cadeia ou um fator macro com mecanismo` : ''}).`;
}

/* ============================================================================
 * TÓPICOS DA PERGUNTA (só para montar a CONSULTA; nunca para qualificar notícias de um ativo)
 * ============================================================================ */
const TOPICOS = [
  { id: 'petroleo', rx: /\b(petroleo|brent|wti|opep|opec|barril|oil|crude)\b/, pt: 'petróleo Brent', en: 'oil Brent', macroTermos: ['petroleo', 'brent', 'wti', 'opep', 'opec', 'oil', 'crude', 'barril'] },
  { id: 'minerio', rx: /\b(minerio|minerio de ferro|iron ore)\b/, pt: 'minério de ferro', en: 'iron ore', macroTermos: ['minerio', 'iron ore'] },
  { id: 'dolar', rx: /\b(dolar|cambio|usd|brl)\b/, pt: 'dólar câmbio', en: 'dollar BRL exchange rate', macroTermos: ['dolar', 'cambio', 'usd', 'brl', 'real'] },
  { id: 'juros_br', rx: /\b(selic|copom|juros)\b/, pt: 'Selic Copom juros', en: 'Selic Brazil interest rates', macroTermos: ['selic', 'copom', 'juros', 'taxa basica'] },
  { id: 'juros_eua', rx: /\b(fed|federal reserve|fomc|payroll|treasury|treasuries)\b/, pt: 'Fed juros EUA', en: 'Federal Reserve interest rates', macroTermos: ['fed', 'federal reserve', 'fomc', 'payroll', 'treasury', 'powell'] },
  { id: 'inflacao', rx: /\b(inflacao|ipca|cpi|pce|igpm)\b/, pt: 'inflação IPCA', en: 'inflation CPI', macroTermos: ['inflacao', 'ipca', 'cpi', 'pce', 'igpm', 'inflation'] },
  { id: 'china', rx: /\b(china|chinesa|chines)\b/, pt: 'China', en: 'China', macroTermos: ['china', 'chinesa', 'chines', 'pboc'] },
  { id: 'eua', rx: /\b(eua|estados unidos|tarifas?|tariffs?|guerra comercial)\b/, pt: 'EUA tarifas', en: 'US tariffs', macroTermos: ['eua', 'estados unidos', 'tarifa', 'tarifas', 'tariff', 'tariffs', 'trump'] },
  { id: 'pib', rx: /\b(pib|gdp|recessao)\b/, pt: 'PIB', en: 'GDP', macroTermos: ['pib', 'gdp', 'recessao', 'recession'] },
  { id: 'geopolitica', rx: /\b(geopolitic\w*|guerra|sancoes)\b/, pt: 'geopolítica', en: 'geopolitics', macroTermos: ['geopolitic', 'guerra', 'sancoes', 'war', 'sanctions'] },
  { id: 'resultado', rx: /\b(resultado|balanco|lucro|trimestre|trimestral|earnings|guidance|dividendos?|jcp)\b/, pt: 'resultado trimestral dividendos', en: 'earnings guidance dividends', macroTermos: [] },
];

export function detectarTopicos(pergunta) {
  const n = norm(pergunta).trim();
  return TOPICOS.filter((t) => t.rx.test(n));
}

/** Filtro para perguntas MACRO sem ativo: o item precisa citar termos do tópico macro detectado (nunca palavras genéricas). */
export function filtrarNoticiasMacro(itens, topicos) {
  const termos = [...new Set((topicos || []).flatMap((t) => t.macroTermos || []))];
  const mantidos = [];
  let descartados = 0;
  for (const it of Array.isArray(itens) ? itens : []) {
    const hay = norm(`${it?.titulo || it?.t || ''} ${it?.resumo || it?.r || ''}`);
    const hit = termos.find((t) => tem(hay, t));
    if (termos.length && !hit) { descartados++; continue; }
    mantidos.push({ ...it, bloco: 'macro', relacao_ativo: { tipo: 'macro', rotulo: 'macro (sem ativo)', termo: hit || null }, relacao_rotulo: 'macro (sem ativo)', impacto_possivel: 'Contexto macro geral; sem ativo específico associado.' });
  }
  return { mantidos, descartados };
}

/** Consultas PT/EN orientadas ao ATIVO (+ tópico), nunca à pergunta inteira nem ao Federal Reserve por padrão. */
export function montarConsultasParaEntidade(entidade, pergunta, { ampliar = false } = {}) {
  const topicos = detectarTopicos(pergunta).filter((t) => t.id !== 'resultado' || true);
  const ptTopicos = topicos.map((t) => t.pt).join(' ');
  const enTopicos = topicos.map((t) => t.en).join(' ');
  const nomeCurto = entidade.aliases.find((a) => a.length >= 4 && !/\d/.test(a)) || entidade.nome;
  const base = `${entidade.ticker} ${entidade.nome !== entidade.ticker ? nomeCurto : ''}`.trim();
  const perfil = entidade.perfil;
  const pt = `${base} ${ptTopicos || 'notícias fato relevante'}`.replace(/\s+/g, ' ').trim().slice(0, 140);
  const consultas = [{ idioma: 'pt', query: pt }];
  if (ampliar || entidade.mercado === 'US' || enTopicos) {
    const nomeEn = entidade.en || `${entidade.nome} ${entidade.ticker}`;
    const topicoEn = enTopicos || (entidade.en ? 'recent news filings' : perfil.consultaEn || 'earnings SEC filings news');
    consultas.push({ idioma: 'en', query: `${nomeEn} ${topicoEn}`.replace(/\s+/g, ' ').trim().slice(0, 140) });
  }
  return consultas;
}
