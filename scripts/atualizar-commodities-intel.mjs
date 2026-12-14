#!/usr/bin/env node
/**
 * v1555 — Central de Inteligência de Commodities (Etapa 1).
 *
 * Regras obrigatórias de integridade:
 *  1. Nunca confundir preço futuro com preço físico (cada série declara tipo_mercado).
 *  2. Nunca misturar contratos de Chicago (CBOT/CME/NYMEX/COMEX), NY (ICEUS),
 *     Londres (ICEEUR), Singapura (SGX), Dalian (DCE) e B3 como equivalentes.
 *  3. Registrar data, fonte, unidade, moeda e referência de vencimento em cada cotação.
 *  4. Reutilizar dados-publicos/ existentes (macro-global, us10y-historia, marcos-historicos)
 *     sem duplicar motores e sem inventar dados ausentes.
 *
 * Fontes oficiais gratuitas (sem chave paga):
 *  - TradingView Scanner (futuros contínuos em tempo real / último fechamento)
 *  - CFTC Disaggregated Futures-Only COT (publicreporting.cftc.gov/resource/72hh-3qpy.json)
 *  - EIA & IMF via FRED CSV (fred.stlouisfed.org/graph/fredgraph.csv)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'dados-publicos', 'commodities-intel.json');

export const CATALOGO_COMMODITIES = Object.freeze([
  // ── ENERGIA ─────────────────────────────────────────────────────────────────
  {
    id: 'brent',
    nome: 'Petróleo Brent',
    classe: 'energia',
    classe_rotulo: 'Energia',
    simbolo: 'ICEEUR:BRN1!',
    bolsa: 'ICE Futures Europe (Londres)',
    bolsa_sigla: 'ICEEUR',
    tipo_mercado: 'futuro_continuo',
    tipo_rotulo: 'Futuro contínuo',
    vencimento_ref: '1º vencimento contínuo (BRN1!)',
    unidade: 'US$/barril',
    moeda: 'USD',
    casas: 2,
    cftc_code: null,
    cftc_nota: 'Brent é negociado na ICE Europe (Londres); o relatório CFTC dos EUA cobre o WTI (NYMEX).',
    fred_spot: { id: 'DCOILBRENTEU', nome: 'Brent Spot Europa (EIA)', unidade: 'US$/barril', moeda: 'USD', freq: 'Diária', fonte: 'EIA via FRED' },
    eia_series: ['WCRSTUS1', 'WCRFPUS2', 'WPULEUS3'],
    irmas: ['wti'],
    marco_id: 'brent',
    drivers: ['Estoques semanais EUA (EIA)', 'Produção OPEP+ e capacidade ociosa', 'Utilização das refinarias', 'Spread Brent − WTI', 'Risco geopolítico e DXY'],
    fontes_oficiais: [
      { nome: 'EIA Weekly Petroleum Status Report', cadencia: 'Semanal (quarta-feira)', url: 'https://www.eia.gov/petroleum/supply/weekly/' },
      { nome: 'OPEP Monthly Oil Market Report (MOMR)', cadencia: 'Mensal', url: 'https://www.opec.org/opec_web/en/publications/338.htm' },
    ],
  },
  {
    id: 'wti',
    nome: 'Petróleo WTI',
    classe: 'energia',
    classe_rotulo: 'Energia',
    simbolo: 'NYMEX:CL1!',
    bolsa: 'NYMEX / CME Group (Nova York)',
    bolsa_sigla: 'NYMEX',
    tipo_mercado: 'futuro_continuo',
    tipo_rotulo: 'Futuro contínuo',
    vencimento_ref: '1º vencimento contínuo (CL1!)',
    unidade: 'US$/barril',
    moeda: 'USD',
    casas: 2,
    cftc_code: '067651',
    fred_spot: { id: 'DCOILWTICO', nome: 'WTI Cushing Spot (EIA)', unidade: 'US$/barril', moeda: 'USD', freq: 'Diária', fonte: 'EIA via FRED' },
    eia_series: ['WCRSTUS1', 'WCRFPUS2', 'WPULEUS3'],
    irmas: ['brent'],
    marco_id: 'wti',
    drivers: ['Estoques em Cushing e EUA (EIA)', 'Produção shale EUA', 'Utilização das refinarias', 'Posição Managed Money (CFTC)', 'Spread Brent − WTI'],
    fontes_oficiais: [
      { nome: 'EIA Weekly Petroleum Status Report', cadencia: 'Semanal (quarta-feira)', url: 'https://www.eia.gov/petroleum/supply/weekly/' },
      { nome: 'CFTC Disaggregated COT (WTI)', cadencia: 'Semanal (sexta-feira, base terça)', url: 'https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm' },
    ],
  },
  {
    id: 'gas_natural',
    nome: 'Gás Natural (Henry Hub)',
    classe: 'energia',
    classe_rotulo: 'Energia',
    simbolo: 'NYMEX:NG1!',
    bolsa: 'NYMEX / CME Group (Nova York)',
    bolsa_sigla: 'NYMEX',
    tipo_mercado: 'futuro_continuo',
    tipo_rotulo: 'Futuro contínuo',
    vencimento_ref: '1º vencimento contínuo (NG1!)',
    unidade: 'US$/MMBtu',
    moeda: 'USD',
    casas: 3,
    cftc_code: '023651',
    fred_spot: { id: 'DHHNGSP', nome: 'Henry Hub Natural Gas Spot (EIA)', unidade: 'US$/MMBtu', moeda: 'USD', freq: 'Diária', fonte: 'EIA via FRED' },
    eia_series: [],
    irmas: [],
    marco_id: null,
    drivers: ['Estoques subterrâneos de gás EUA (EIA)', 'Clima e sazonalidade (inverno/verão EUA)', 'Exportações de GNL (LNG)', 'Posição Managed Money (CFTC)'],
    fontes_oficiais: [
      { nome: 'EIA Weekly Natural Gas Storage Report', cadencia: 'Semanal (quinta-feira)', url: 'https://www.eia.gov/naturalgas/storage/' },
      { nome: 'CFTC Disaggregated COT (Natural Gas)', cadencia: 'Semanal', url: 'https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm' },
    ],
  },

  // ── METAIS & MINÉRIO ────────────────────────────────────────────────────────
  {
    id: 'minerio_sgx',
    nome: 'Minério de Ferro (SGX 62% Fe)',
    classe: 'metais',
    classe_rotulo: 'Metais & Minério',
    simbolo: 'SGX:FEF2!',
    bolsa: 'Singapore Exchange (SGX)',
    bolsa_sigla: 'SGX',
    tipo_mercado: 'futuro_continuo',
    tipo_rotulo: 'Futuro contínuo',
    vencimento_ref: '2º vencimento contínuo (FEF2! · mais líquido)',
    unidade: 'US$/tonelada métrica seca',
    moeda: 'USD',
    casas: 2,
    cftc_code: null,
    cftc_nota: 'Minério de ferro SGX é negociado em Singapura; não integra o relatório semanal CFTC dos EUA.',
    fred_spot: { id: 'PIORECRUSDM', nome: 'Minério 62% Fe CFR China (média mensal IMF)', unidade: 'US$/tonelada métrica seca', moeda: 'USD', freq: 'Mensal', fonte: 'IMF via FRED' },
    eia_series: [],
    irmas: ['minerio_dalian'],
    marco_id: 'minerio',
    drivers: ['Produção de aço e altos-fornos na China', 'Estoques nos portos chineses', 'Demanda imobiliária e estímulos na China', 'Embarques Brasil (Vale) e Austrália', 'Dólar (DXY) e frete marítimo'],
    fontes_oficiais: [
      { nome: 'SGX Iron Ore 62% Fe Futures', cadencia: 'Diária', url: 'https://www.sgx.com/derivatives/products/iron-ore' },
      { nome: 'IMF Primary Commodity Prices (via FRED)', cadencia: 'Mensal', url: 'https://fred.stlouisfed.org/series/PIORECRUSDM' },
    ],
  },
  {
    id: 'minerio_dalian',
    nome: 'Minério de Ferro (Dalian DCE)',
    classe: 'metais',
    classe_rotulo: 'Metais & Minério',
    simbolo: 'DCE:I1!',
    bolsa: 'Dalian Commodity Exchange (China)',
    bolsa_sigla: 'DCE',
    tipo_mercado: 'futuro_continuo',
    tipo_rotulo: 'Futuro contínuo',
    vencimento_ref: '1º vencimento contínuo (DCE:I1!)',
    unidade: 'CNY/tonelada (yuan)',
    moeda: 'CNY',
    casas: 1,
    cftc_code: null,
    cftc_nota: 'Contrato doméstico chinês em yuans (DCE); não integra o relatório CFTC dos EUA e não equivale diretamente ao SGX em USD.',
    fred_spot: { id: 'PIORECRUSDM', nome: 'Referência internacional 62% Fe CFR China (IMF · em USD)', unidade: 'US$/tonelada métrica seca', moeda: 'USD', freq: 'Mensal', fonte: 'IMF via FRED' },
    eia_series: [],
    irmas: ['minerio_sgx'],
    marco_id: null,
    drivers: ['Margens das siderúrgicas chinesas', 'Estoques portuários na China', 'Política fiscal e crédito imobiliário chinês', 'Taxa de câmbio USD/CNY'],
    fontes_oficiais: [
      { nome: 'Dalian Commodity Exchange (DCE)', cadencia: 'Diária', url: 'http://www.dce.com.cn/DCE/Products/Industrial/Iron%20Ore/index.html' },
    ],
  },
  {
    id: 'ouro',
    nome: 'Ouro',
    classe: 'metais',
    classe_rotulo: 'Metais & Minério',
    simbolo: 'TVC:GOLD',
    bolsa: 'Referência Spot Global (XAU/USD)',
    bolsa_sigla: 'SPOT',
    tipo_mercado: 'spot_referencia',
    tipo_rotulo: 'Spot / À vista',
    vencimento_ref: 'À vista (sem vencimento)',
    unidade: 'US$/onça troy',
    moeda: 'USD',
    casas: 2,
    cftc_code: '088691',
    cftc_nota: 'Posicionamento CFTC refere-se ao contrato futuro de Ouro na COMEX (Nova York).',
    fred_spot: null,
    eia_series: [],
    irmas: ['prata'],
    marco_id: 'ouro',
    drivers: ['Juros reais americanos (US 10Y − CPI)', 'Índice do dólar (DXY) e Fed Watch', 'Compras líquidas de bancos centrais', 'Fluxos de ETFs de ouro', 'Posição especulativa COMEX (CFTC) e razão Ouro/Prata'],
    fontes_oficiais: [
      { nome: 'World Gold Council — Gold Demand Trends', cadencia: 'Trimestral', url: 'https://www.gold.org/goldhub/research/gold-demand-trends' },
      { nome: 'CFTC Disaggregated COT (COMEX Gold)', cadencia: 'Semanal', url: 'https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm' },
    ],
  },
  {
    id: 'prata',
    nome: 'Prata',
    classe: 'metais',
    classe_rotulo: 'Metais & Minério',
    simbolo: 'TVC:SILVER',
    bolsa: 'Referência Spot Global (XAG/USD)',
    bolsa_sigla: 'SPOT',
    tipo_mercado: 'spot_referencia',
    tipo_rotulo: 'Spot / À vista',
    vencimento_ref: 'À vista (sem vencimento)',
    unidade: 'US$/onça troy',
    moeda: 'USD',
    casas: 3,
    cftc_code: '084691',
    cftc_nota: 'Posicionamento CFTC refere-se ao contrato futuro de Prata na COMEX (Nova York).',
    fred_spot: null,
    eia_series: [],
    irmas: ['ouro'],
    marco_id: null,
    drivers: ['Razão Ouro/Prata', 'Juros reais EUA e DXY', 'Demanda industrial (energia solar e eletrônica)', 'Posição especulativa COMEX (CFTC)'],
    fontes_oficiais: [
      { nome: 'CFTC Disaggregated COT (COMEX Silver)', cadencia: 'Semanal', url: 'https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm' },
    ],
  },
  {
    id: 'cobre',
    nome: 'Cobre (COMEX)',
    classe: 'metais',
    classe_rotulo: 'Metais & Minério',
    simbolo: 'COMEX:HG1!',
    bolsa: 'COMEX / CME Group (Nova York)',
    bolsa_sigla: 'COMEX',
    tipo_mercado: 'futuro_continuo',
    tipo_rotulo: 'Futuro contínuo',
    vencimento_ref: '1º vencimento contínuo (HG1!)',
    unidade: 'US$/libra',
    moeda: 'USD',
    casas: 4,
    cftc_code: '085692',
    fred_spot: { id: 'PCOPPUSDM', nome: 'Cobre Global (média mensal IMF · em US$/t)', unidade: 'US$/tonelada métrica', moeda: 'USD', freq: 'Mensal', fonte: 'IMF via FRED' },
    eia_series: [],
    irmas: [],
    marco_id: 'cobre',
    drivers: ['Atividade industrial na China (PMI)', 'Eletrificação, redes e data centers', 'Oferta de minas (Chile e Peru)', 'Estoques LME/COMEX e posição CFTC'],
    fontes_oficiais: [
      { nome: 'CFTC Disaggregated COT (COMEX Copper)', cadencia: 'Semanal', url: 'https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm' },
      { nome: 'IMF Primary Commodity Prices (via FRED)', cadencia: 'Mensal', url: 'https://fred.stlouisfed.org/series/PCOPPUSDM' },
    ],
  },

  // ── AGRÍCOLAS ───────────────────────────────────────────────────────────────
  {
    id: 'milho_cbot',
    nome: 'Milho (Chicago CBOT)',
    classe: 'agricolas',
    classe_rotulo: 'Agrícolas',
    simbolo: 'CBOT:ZC1!',
    bolsa: 'CBOT / CME Group (Chicago)',
    bolsa_sigla: 'CBOT',
    tipo_mercado: 'futuro_continuo',
    tipo_rotulo: 'Futuro contínuo',
    vencimento_ref: '1º vencimento contínuo (ZC1!)',
    unidade: 'centavos de US$/bushel (¢/bu)',
    moeda: 'USD',
    casas: 2,
    cftc_code: '002602',
    fred_spot: { id: 'PMAIZMTUSDM', nome: 'Milho Global (média mensal IMF · em US$/t)', unidade: 'US$/tonelada métrica', moeda: 'USD', freq: 'Mensal', fonte: 'IMF via FRED' },
    eia_series: [],
    irmas: ['milho_b3', 'soja_cbot', 'trigo_cbot'],
    marco_id: null,
    drivers: ['Estoques mundiais e EUA (USDA WASDE)', 'Safra EUA, Brasil (safrinha) e Argentina', 'Clima no Meio-Oeste EUA e Centro-Oeste BR', 'Demanda para ração e etanol', 'Relação Soja/Milho e Trigo/Milho', 'Posição Managed Money (CFTC)'],
    fontes_oficiais: [
      { nome: 'USDA WASDE (Oferta e Demanda Mundial)', cadencia: 'Mensal', url: 'https://www.usda.gov/oce/commodity/wasde' },
      { nome: 'CONAB — Acompanhamento da Safra Brasileira', cadencia: 'Mensal', url: 'https://www.conab.gov.br/info-agro/safras/graos' },
      { nome: 'CFTC Disaggregated COT (CBOT Corn)', cadencia: 'Semanal', url: 'https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm' },
    ],
  },
  {
    id: 'milho_b3',
    nome: 'Milho (B3 Brasil)',
    classe: 'agricolas',
    classe_rotulo: 'Agrícolas',
    simbolo: 'BMFBOVESPA:CCM1!',
    bolsa: 'B3 (São Paulo)',
    bolsa_sigla: 'B3',
    tipo_mercado: 'futuro_continuo',
    tipo_rotulo: 'Futuro contínuo B3',
    vencimento_ref: '1º vencimento contínuo (CCM1!)',
    unidade: 'R$/saca de 60 kg',
    moeda: 'BRL',
    casas: 2,
    cftc_code: null,
    cftc_nota: 'Contrato brasileiro negociado na B3 em R$/saca (liquidação financeira pelo indicador ESALQ/BM&FBOVESPA); não equivale diretamente ao contrato de Chicago em ¢/bu.',
    fred_spot: null,
    eia_series: [],
    irmas: ['milho_cbot'],
    marco_id: null,
    drivers: ['Safra e safrinha brasileira (CONAB)', 'Câmbio USD/BRL e paridade de exportação', 'Prêmio físico nos portos (Paranaguá/Santos)', 'Referência externa em Chicago (CBOT:ZC1!)'],
    fontes_oficiais: [
      { nome: 'CONAB — Safra Brasileira de Grãos', cadencia: 'Mensal', url: 'https://www.conab.gov.br/info-agro/safras/graos' },
      { nome: 'CEPEA/ESALQ — Indicador do Milho', cadencia: 'Diária', url: 'https://www.cepea.esalq.usp.br/br/indicador/milho.aspx' },
    ],
  },
  {
    id: 'trigo_cbot',
    nome: 'Trigo (Chicago CBOT)',
    classe: 'agricolas',
    classe_rotulo: 'Agrícolas',
    simbolo: 'CBOT:ZW1!',
    bolsa: 'CBOT / CME Group (Chicago)',
    bolsa_sigla: 'CBOT',
    tipo_mercado: 'futuro_continuo',
    tipo_rotulo: 'Futuro contínuo',
    vencimento_ref: '1º vencimento contínuo (ZW1!)',
    unidade: 'centavos de US$/bushel (¢/bu)',
    moeda: 'USD',
    casas: 2,
    cftc_code: '001602',
    fred_spot: { id: 'PWHEAMTUSDM', nome: 'Trigo Global (média mensal IMF · em US$/t)', unidade: 'US$/tonelada métrica', moeda: 'USD', freq: 'Mensal', fonte: 'IMF via FRED' },
    eia_series: [],
    irmas: ['milho_cbot'],
    marco_id: null,
    drivers: ['Estoques mundiais (USDA WASDE)', 'Safras Rússia, EUA, Europa e Argentina', 'Exportações e geopolítica do Mar Negro', 'Clima nas planícies americanas', 'Relação Trigo/Milho e posição CFTC'],
    fontes_oficiais: [
      { nome: 'USDA WASDE (Trigo Global)', cadencia: 'Mensal', url: 'https://www.usda.gov/oce/commodity/wasde' },
      { nome: 'CFTC Disaggregated COT (CBOT Wheat SRW)', cadencia: 'Semanal', url: 'https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm' },
    ],
  },
  {
    id: 'soja_cbot',
    nome: 'Soja (Chicago CBOT)',
    classe: 'agricolas',
    classe_rotulo: 'Agrícolas',
    simbolo: 'CBOT:ZS1!',
    bolsa: 'CBOT / CME Group (Chicago)',
    bolsa_sigla: 'CBOT',
    tipo_mercado: 'futuro_continuo',
    tipo_rotulo: 'Futuro contínuo',
    vencimento_ref: '1º vencimento contínuo (ZS1!)',
    unidade: 'centavos de US$/bushel (¢/bu)',
    moeda: 'USD',
    casas: 2,
    cftc_code: '005602',
    fred_spot: { id: 'PSOYBUSDM', nome: 'Soja Global (média mensal IMF · em US$/t)', unidade: 'US$/tonelada métrica', moeda: 'USD', freq: 'Mensal', fonte: 'IMF via FRED' },
    eia_series: [],
    irmas: ['milho_cbot'],
    marco_id: null,
    drivers: ['Importações chinesas de soja', 'Safra Brasil (CONAB), EUA (USDA) e Argentina', 'Margem de esmagamento (farelo e óleo)', 'Relação Soja/Milho e posição CFTC'],
    fontes_oficiais: [
      { nome: 'USDA WASDE (Soja Global)', cadencia: 'Mensal', url: 'https://www.usda.gov/oce/commodity/wasde' },
      { nome: 'CONAB — Safra Brasileira de Grãos', cadencia: 'Mensal', url: 'https://www.conab.gov.br/info-agro/safras/graos' },
      { nome: 'CFTC Disaggregated COT (CBOT Soybeans)', cadencia: 'Semanal', url: 'https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm' },
    ],
  },
  {
    id: 'cafe_ny',
    nome: 'Café Arábica (ICE NY)',
    classe: 'agricolas',
    classe_rotulo: 'Agrícolas',
    simbolo: 'ICEUS:KC1!',
    bolsa: 'ICE Futures U.S. (Nova York)',
    bolsa_sigla: 'ICEUS',
    tipo_mercado: 'futuro_continuo',
    tipo_rotulo: 'Futuro contínuo',
    vencimento_ref: '1º vencimento contínuo (KC1!)',
    unidade: 'centavos de US$/libra (¢/lb)',
    moeda: 'USD',
    casas: 2,
    cftc_code: '083731',
    fred_spot: null,
    eia_series: [],
    irmas: ['cafe_b3'],
    marco_id: null,
    drivers: ['Clima e bienalidade da safra brasileira (Minas Gerais/SP)', 'Estoques certificados ICE', 'Câmbio USD/BRL', 'Posição Managed Money (CFTC)'],
    fontes_oficiais: [
      { nome: 'CONAB — Safra Brasileira de Café', cadencia: 'Trimestral', url: 'https://www.conab.gov.br/info-agro/safras/cafe' },
      { nome: 'CFTC Disaggregated COT (Coffee C)', cadencia: 'Semanal', url: 'https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm' },
    ],
  },
  {
    id: 'cafe_b3',
    nome: 'Café Arábica (B3 Brasil)',
    classe: 'agricolas',
    classe_rotulo: 'Agrícolas',
    simbolo: 'BMFBOVESPA:ICF1!',
    bolsa: 'B3 (São Paulo)',
    bolsa_sigla: 'B3',
    tipo_mercado: 'futuro_continuo',
    tipo_rotulo: 'Futuro contínuo B3',
    vencimento_ref: '1º vencimento contínuo (ICF1!)',
    unidade: 'US$/saca de 60 kg',
    moeda: 'USD',
    casas: 2,
    cftc_code: null,
    cftc_nota: 'Contrato negociado na B3 em US$/saca 60 kg; não equivale diretamente ao contrato ICE NY em ¢/lb.',
    fred_spot: null,
    eia_series: [],
    irmas: ['cafe_ny'],
    marco_id: null,
    drivers: ['Safra brasileira (CONAB)', 'Referência ICE NY (KC1!)', 'Câmbio USD/BRL e diferenciais físicos'],
    fontes_oficiais: [
      { nome: 'CONAB — Safra Brasileira de Café', cadencia: 'Trimestral', url: 'https://www.conab.gov.br/info-agro/safras/cafe' },
    ],
  },
  {
    id: 'acucar_ny',
    nome: 'Açúcar #11 (ICE NY)',
    classe: 'agricolas',
    classe_rotulo: 'Agrícolas',
    simbolo: 'ICEUS:SB1!',
    bolsa: 'ICE Futures U.S. (Nova York)',
    bolsa_sigla: 'ICEUS',
    tipo_mercado: 'futuro_continuo',
    tipo_rotulo: 'Futuro contínuo',
    vencimento_ref: '1º vencimento contínuo (SB1!)',
    unidade: 'centavos de US$/libra (¢/lb)',
    moeda: 'USD',
    casas: 2,
    cftc_code: '080732',
    fred_spot: null,
    eia_series: [],
    irmas: [],
    marco_id: null,
    drivers: ['Mix açúcar vs etanol no Centro-Sul do Brasil (UNICA)', 'Safra da Índia e Tailândia', 'Petróleo e gasolina (paridade etanol)', 'Posição Managed Money (CFTC)'],
    fontes_oficiais: [
      { nome: 'CFTC Disaggregated COT (Sugar #11)', cadencia: 'Semanal', url: 'https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm' },
    ],
  },
  {
    id: 'algodao_ny',
    nome: 'Algodão #2 (ICE NY)',
    classe: 'agricolas',
    classe_rotulo: 'Agrícolas',
    simbolo: 'ICEUS:CT1!',
    bolsa: 'ICE Futures U.S. (Nova York)',
    bolsa_sigla: 'ICEUS',
    tipo_mercado: 'futuro_continuo',
    tipo_rotulo: 'Futuro contínuo',
    vencimento_ref: '1º vencimento contínuo (CT1!)',
    unidade: 'centavos de US$/libra (¢/lb)',
    moeda: 'USD',
    casas: 2,
    cftc_code: '033661',
    fred_spot: null,
    eia_series: [],
    irmas: [],
    marco_id: null,
    drivers: ['Estoques e exportações EUA (USDA)', 'Safra brasileira (Mato Grosso / Bahia)', 'Demanda têxtil global (China/Índia)', 'Posição Managed Money (CFTC)'],
    fontes_oficiais: [
      { nome: 'USDA WASDE (Algodão)', cadencia: 'Mensal', url: 'https://www.usda.gov/oce/commodity/wasde' },
      { nome: 'CFTC Disaggregated COT (Cotton #2)', cadencia: 'Semanal', url: 'https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm' },
    ],
  },
  {
    id: 'boi_cme',
    nome: 'Boi Vivo (Chicago CME)',
    classe: 'agricolas',
    classe_rotulo: 'Agrícolas',
    simbolo: 'CME:LE1!',
    bolsa: 'CME Group (Chicago)',
    bolsa_sigla: 'CME',
    tipo_mercado: 'futuro_continuo',
    tipo_rotulo: 'Futuro contínuo',
    vencimento_ref: '1º vencimento contínuo (LE1!)',
    unidade: 'centavos de US$/libra (¢/lb)',
    moeda: 'USD',
    casas: 3,
    cftc_code: '057642',
    fred_spot: null,
    eia_series: [],
    irmas: ['boi_b3'],
    marco_id: null,
    drivers: ['Ciclo pecuário e rebanho nos EUA (USDA Cattle on Feed)', 'Custo de ração (Milho CBOT)', 'Exportações de carne bovina', 'Posição Managed Money (CFTC)'],
    fontes_oficiais: [
      { nome: 'CFTC Disaggregated COT (Live Cattle)', cadencia: 'Semanal', url: 'https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm' },
    ],
  },
  {
    id: 'boi_b3',
    nome: 'Boi Gordo (B3 Brasil)',
    classe: 'agricolas',
    classe_rotulo: 'Agrícolas',
    simbolo: 'BMFBOVESPA:BGI1!',
    bolsa: 'B3 (São Paulo)',
    bolsa_sigla: 'B3',
    tipo_mercado: 'futuro_continuo',
    tipo_rotulo: 'Futuro contínuo B3',
    vencimento_ref: '1º vencimento contínuo (BGI1!)',
    unidade: 'R$/arroba (15 kg)',
    moeda: 'BRL',
    casas: 2,
    cftc_code: null,
    cftc_nota: 'Contrato brasileiro na B3 em R$/arroba (liquidação pelo indicador CEPEA/B3); não equivale diretamente ao Live Cattle da CME em ¢/lb.',
    fred_spot: null,
    eia_series: [],
    irmas: ['boi_cme'],
    marco_id: null,
    drivers: ['Ciclo pecuário brasileiro e oferta de pasto/confinamento', 'Exportações brasileiras (China) e USD/BRL', 'Indicador físico CEPEA/B3'],
    fontes_oficiais: [
      { nome: 'CEPEA/ESALQ — Indicador do Boi Gordo', cadencia: 'Diária', url: 'https://www.cepea.esalq.usp.br/br/indicador/boi-gordo.aspx' },
    ],
  },
]);

const EIA_META = Object.freeze({});

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function readJsonSafe(p) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; }
}

/** Calcula estatísticas de CFTC COT (última semana, variação semanal e percentil 52 semanas). */
export function resumirCotCftc(rows) {
  if (!Array.isArray(rows) || !rows.length) return null;
  const limpos = rows
    .map((r) => {
      const data = String(r.report_date_as_yyyy_mm_dd || '').slice(0, 10);
      const oi = num(r.open_interest_all);
      const mmLong = num(r.m_money_positions_long_all);
      const mmShort = num(r.m_money_positions_short_all);
      const prodLong = num(r.prod_merc_positions_long);
      const prodShort = num(r.prod_merc_positions_short);
      const swapLong = num(r.swap_positions_long_all);
      const swapShort = num(r.swap__positions_short_all ?? r.swap_positions_short_all);
      if (!data || oi == null || mmLong == null || mmShort == null) return null;
      return {
        data,
        contrato_cftc: r.market_and_exchange_names || '',
        open_interest: oi,
        mm_long: mmLong,
        mm_short: mmShort,
        mm_net: mmLong - mmShort,
        prod_net: prodLong != null && prodShort != null ? prodLong - prodShort : null,
        swap_net: swapLong != null && swapShort != null ? swapLong - swapShort : null,
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.data.localeCompare(a.data));
  if (!limpos.length) return null;

  const ult = limpos[0];
  const ant = limpos[1] || null;
  const janela = limpos.slice(0, 52);
  const nets = janela.map((x) => x.mm_net).sort((a, b) => a - b);
  const menorOuIgual = nets.filter((v) => v <= ult.mm_net).length;
  const pct52 = Math.round((menorOuIgual / nets.length) * 100);
  const rotuloPos =
    pct52 >= 80 ? 'Fundos muito comprados (extremo superior 52 sem)' :
    pct52 <= 20 ? 'Fundos muito vendidos / leves (extremo inferior 52 sem)' :
    ult.mm_net > 0 ? 'Fundos comprados (zona neutra)' :
    ult.mm_net < 0 ? 'Fundos vendidos (zona neutra)' : 'Neutro';

  return {
    fonte: 'CFTC Disaggregated Futures-Only COT',
    data: ult.data,
    contrato_cftc: ult.contrato_cftc,
    open_interest: ult.open_interest,
    oi_var_sem: ant ? ult.open_interest - ant.open_interest : null,
    mm_long: ult.mm_long,
    mm_short: ult.mm_short,
    mm_net: ult.mm_net,
    mm_net_var_sem: ant ? ult.mm_net - ant.mm_net : null,
    prod_net: ult.prod_net,
    swap_net: ult.swap_net,
    mm_net_pct_52s: pct52,
    mm_net_min_52s: nets[0],
    mm_net_max_52s: nets[nets.length - 1],
    amostra_semanas: janela.length,
    leitura: rotuloPos,
  };
}

/** Calcula spreads e razões válidas (apenas mesma base ou explicitando diferença de benchmark). */
export function calcularSpreadsCommodities(cotacoes) {
  const px = (id) => cotacoes[id]?.preco ?? null;
  const dt = (id) => cotacoes[id]?.data ?? null;
  const out = [];

  const brent = px('brent'), wti = px('wti');
  if (brent != null && wti != null) {
    out.push({
      id: 'brent_wti',
      titulo: 'Spread Brent − WTI',
      formula: 'ICEEUR:BRN1! − NYMEX:CL1!',
      valor: +(brent - wti).toFixed(2),
      unidade: 'US$/barril',
      moeda: 'USD',
      data: dt('brent') || dt('wti'),
      fonte: 'TradingView (ICEEUR vs NYMEX)',
      nota: 'Diferença entre petróleo marítimo global (Londres) e referência interior dos EUA (Cushing).',
      ids: ['brent', 'wti'],
    });
  }

  const ouro = px('ouro'), prata = px('prata');
  if (ouro != null && prata != null && prata > 0) {
    out.push({
      id: 'ouro_prata',
      titulo: 'Razão Ouro / Prata',
      formula: 'TVC:GOLD ÷ TVC:SILVER',
      valor: +(ouro / prata).toFixed(2),
      unidade: 'oz Prata / oz Ouro',
      moeda: 'Adimensional (ambos US$/oz)',
      data: dt('ouro') || dt('prata'),
      fonte: 'TradingView (Spot Global)',
      nota: 'Quantas onças de prata compram 1 onça de ouro. Acima de 80 historicamente indica prata barata frente ao ouro.',
      ids: ['ouro', 'prata'],
    });
  }

  const soja = px('soja_cbot'), milho = px('milho_cbot');
  if (soja != null && milho != null && milho > 0) {
    out.push({
      id: 'soja_milho',
      titulo: 'Razão Soja / Milho (Chicago)',
      formula: 'CBOT:ZS1! ÷ CBOT:ZC1!',
      valor: +(soja / milho).toFixed(2),
      unidade: 'razão ¢/bu ÷ ¢/bu',
      moeda: 'Adimensional (ambos CBOT USD)',
      data: dt('soja_cbot') || dt('milho_cbot'),
      fonte: 'TradingView (CBOT)',
      nota: 'Referência clássica de competição por área plantada nos EUA (acima de ~2,5 tende a favorecer soja; abaixo de ~2,2 favorece milho).',
      ids: ['soja_cbot', 'milho_cbot'],
    });
  }

  const trigo = px('trigo_cbot');
  if (trigo != null && milho != null && milho > 0) {
    out.push({
      id: 'trigo_milho',
      titulo: 'Razão Trigo / Milho (Chicago)',
      formula: 'CBOT:ZW1! ÷ CBOT:ZC1!',
      valor: +(trigo / milho).toFixed(2),
      unidade: 'razão ¢/bu ÷ ¢/bu',
      moeda: 'Adimensional (ambos CBOT USD)',
      data: dt('trigo_cbot') || dt('milho_cbot'),
      fonte: 'TradingView (CBOT)',
      nota: 'Mede a competitividade do trigo frente ao milho na ração animal (mesma bolsa CBOT e mesma unidade ¢/bu).',
      ids: ['trigo_cbot', 'milho_cbot'],
    });
  }

  return out;
}

async function buscarTradingView(simbolos) {
  const out = {};
  const tickers = [...new Set(simbolos)];
  const r = await fetch('https://scanner.tradingview.com/global/scan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0' },
    body: JSON.stringify({
      symbols: { tickers },
      columns: ['close', 'change', 'change_abs', 'high', 'low', 'volume'],
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) return out;
  const j = await r.json();
  const hoje = new Date().toISOString().slice(0, 10);
  for (const row of j?.data || []) {
    const s = row?.s;
    const d = row?.d || [];
    const px = num(d[0]);
    if (!s || px == null || px <= 0) continue;
    out[s] = {
      preco: px,
      var_pct: num(d[1]) != null ? +Number(d[1]).toFixed(2) : null,
      var_abs: num(d[2]) != null ? +Number(d[2]).toFixed(4) : null,
      max_dia: num(d[3]),
      min_dia: num(d[4]),
      volume: num(d[5]),
      data: hoje,
      fonte: 'TradingView Scanner',
    };
  }
  // Fallback para contratos asiáticos/regionais (ex.: SGX:FEF2!, DCE:I1!) já coletados pelo Worker público do app
  const faltando = tickers.filter((t) => !out[t]);
  if (faltando.length) {
    try {
      const rw = await fetch('https://diario-trader.lucianosilva43567.workers.dev/v1/macro?aba=cmd', {
        headers: { 'User-Agent': 'DiarioTrader/1.0' },
        signal: AbortSignal.timeout(12000),
      });
      if (rw.ok) {
        const jw = await rw.json();
        for (const it of jw?.itens || []) {
          if (!it?.s || out[it.s] || !(Number(it.px) > 0)) continue;
          if (!faltando.includes(it.s)) continue;
          out[it.s] = {
            preco: Number(it.px),
            var_pct: num(it.d1) != null ? +Number(it.d1).toFixed(2) : null,
            var_abs: num(it.dabs) != null ? +Number(it.dabs).toFixed(4) : null,
            max_dia: null,
            min_dia: null,
            volume: null,
            data: it.horarioPreco ? String(it.horarioPreco).slice(0, 10) : hoje,
            fonte: it.fonte || 'Worker Público (TradingView/Sina)',
            simbolo_fonte: it.simboloFonte || it.s,
          };
        }
      }
    } catch {}
  }
  return out;
}

async function buscarCftcTodos() {
  const codigos = [...new Set(CATALOGO_COMMODITIES.map((c) => c.cftc_code).filter(Boolean))];
  const porCodigo = {};
  // Busca em paralelo por código (52 semanas por contrato) com limite gentil
  await Promise.all(codigos.map(async (code) => {
    try {
      const url = `https://publicreporting.cftc.gov/resource/72hh-3qpy.json?$limit=56&$order=report_date_as_yyyy_mm_dd%20DESC&$where=cftc_contract_market_code='${code}'`;
      const r = await fetch(url, { headers: { 'User-Agent': 'DiarioTrader/1.0' }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) return;
      const rows = await r.json();
      const res = resumirCotCftc(rows);
      if (res) porCodigo[code] = res;
    } catch {}
  }));
  return porCodigo;
}

async function buscarFredSerie(id) {
  try {
    const r = await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(id)}`, {
      headers: { 'User-Agent': 'DiarioTrader/1.0' },
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) return null;
    const txt = await r.text();
    const linhas = txt.trim().split('\n').slice(1)
      .map((l) => l.split(','))
      .filter((a) => a.length >= 2 && a[1] !== '.' && Number.isFinite(Number(a[1])))
      .map((a) => ({ d: a[0].trim(), v: Number(a[1]) }));
    if (!linhas.length) return null;
    const ult = linhas[linhas.length - 1];
    const ant = linhas.length >= 2 ? linhas[linhas.length - 2] : null;
    const ano = linhas.length >= 53 ? linhas[linhas.length - 53] : null;
    return {
      id,
      data: ult.d,
      valor: +ult.v.toFixed(2),
      var_anterior: ant ? +(ult.v - ant.v).toFixed(2) : null,
      var_anterior_pct: ant && ant.v !== 0 ? +(((ult.v - ant.v) / Math.abs(ant.v)) * 100).toFixed(2) : null,
      var_12m_pct: ano && ano.v !== 0 ? +(((ult.v - ano.v) / Math.abs(ano.v)) * 100).toFixed(2) : null,
      data_anterior: ant?.d || null,
    };
  } catch {
    return null;
  }
}

async function main() {
  const simTv = [
    ...CATALOGO_COMMODITIES.map((c) => c.simbolo),
    'TVC:DXY',
    'FX_IDC:USDBRL',
    'TVC:US10Y',
  ];

  const fredIds = new Set([
    ...Object.keys(EIA_META),
    ...CATALOGO_COMMODITIES.map((c) => c.fred_spot?.id).filter(Boolean),
  ]);

  const [tv, cftc, fredEntries] = await Promise.all([
    buscarTradingView(simTv),
    buscarCftcTodos(),
    Promise.all([...fredIds].map(async (id) => [id, await buscarFredSerie(id)])),
  ]);
  const fred = Object.fromEntries(fredEntries.filter(([, v]) => v));

  // Reuso direto dos arquivos já gerados em dados-publicos/ (zero duplicidade!)
  const macroGlobal = readJsonSafe(path.join(ROOT, 'dados-publicos', 'macro-global.json'));
  const us10yHist = readJsonSafe(path.join(ROOT, 'dados-publicos', 'us10y-historia.json'));
  const marcosDados = readJsonSafe(path.join(ROOT, 'dados-publicos', 'marcos-historicos.json'));
  const marcosPorId = Object.fromEntries((marcosDados?.ativos || []).map((a) => [a.id, a]));

  const cotacoesPorId = {};
  const itens = CATALOGO_COMMODITIES.map((c) => {
    const q = tv[c.simbolo] || null;
    const cot = q ? { ...q, preco: +q.preco.toFixed(c.casas) } : null;
    if (cot) cotacoesPorId[c.id] = cot;

    const spotRef = c.fred_spot && fred[c.fred_spot.id]
      ? {
          ...c.fred_spot,
          valor: fred[c.fred_spot.id].valor,
          data: fred[c.fred_spot.id].data,
          var_anterior: fred[c.fred_spot.id].var_anterior,
          var_anterior_pct: fred[c.fred_spot.id].var_anterior_pct,
        }
      : null;

    const eia = (c.eia_series || [])
      .map((sid) => fred[sid] ? { ...EIA_META[sid], ...fred[sid] } : null)
      .filter(Boolean);

    const m = c.marco_id ? marcosPorId[c.marco_id] || null : null;

    return {
      id: c.id,
      nome: c.nome,
      classe: c.classe,
      classe_rotulo: c.classe_rotulo,
      simbolo: c.simbolo,
      bolsa: c.bolsa,
      bolsa_sigla: c.bolsa_sigla,
      tipo_mercado: c.tipo_mercado,
      tipo_rotulo: c.tipo_rotulo,
      vencimento_ref: c.vencimento_ref,
      unidade: c.unidade,
      moeda: c.moeda,
      casas: c.casas,
      cotacao: cot,
      referencia_fisica_spot: spotRef,
      cftc: c.cftc_code ? (cftc[c.cftc_code] || null) : null,
      cftc_nota: c.cftc_nota || null,
      eia_indicadores: eia,
      irmas: c.irmas,
      marco_20a: m ? {
        preco: m.preco,
        data_ref: m.data_ref || marcosDados?.atualizado_em?.slice(0, 10) || null,
        percentil_20a: m.percentil_20a,
        min_20a: m.min_20a,
        max_20a: m.max_20a,
        marco: m.marco || null,
      } : null,
      drivers: c.drivers,
      fontes_oficiais: c.fontes_oficiais,
    };
  });

  const spreads = calcularSpreadsCommodities(cotacoesPorId);

  // Painel macro compartilhado (reuso de dados reais do app)
  const paisesArr = Array.isArray(macroGlobal?.paises) ? macroGlobal.paises : Object.values(macroGlobal?.paises || {});
  const china = paisesArr.find((p) => p?.iso2 === 'CN' || p?.codigo === 'CN' || /china/i.test(p?.n || p?.nome || '')) || null;
  const ult10y = us10yHist?.atual || null;
  const us10yVal = ult10y?.us10y ?? ult10y?.juro ?? null;
  const cpiVal = ult10y?.cpi_yoy ?? ult10y?.cpi ?? null;
  const painel_macro = {
    dxy: tv['TVC:DXY'] ? { valor: +tv['TVC:DXY'].preco.toFixed(2), var_pct: tv['TVC:DXY'].var_pct, data: tv['TVC:DXY'].data, fonte: 'TradingView (TVC:DXY)' } : null,
    usd_brl: tv['FX_IDC:USDBRL'] ? { valor: +tv['FX_IDC:USDBRL'].preco.toFixed(4), var_pct: tv['FX_IDC:USDBRL'].var_pct, data: tv['FX_IDC:USDBRL'].data, fonte: 'TradingView (FX_IDC:USDBRL)' } : null,
    us10y: tv['TVC:US10Y'] ? { valor: +tv['TVC:US10Y'].preco.toFixed(3), var_pct: tv['TVC:US10Y'].var_pct, data: tv['TVC:US10Y'].data, fonte: 'TradingView (TVC:US10Y)' } : null,
    juro_real_eua: us10yVal != null && cpiVal != null
      ? {
          valor: +((((1 + us10yVal / 100) / (1 + cpiVal / 100)) - 1) * 100).toFixed(2),
          formula: 'Equação de Fisher: ((1 + US10Y) / (1 + CPI 12m)) − 1',
          us10y: us10yVal,
          cpi_12m: cpiVal,
          data: ult10y?.cpi_data || ult10y?.data || us10yHist?.fim || null,
          fonte: 'FRED (DGS10 + CPIAUCSL)',
        }
      : null,
    china: china
      ? {
          juros: china.juros?.v ?? null,
          juros_per: china.juros?.per || null,
          juros_fonte: china.juros?.fonte || 'BIS',
          inflacao: china.infl?.v ?? null,
          inflacao_per: china.infl?.per || null,
          inflacao_fonte: china.infl?.fonte || 'BIS',
          pib: china.pib?.v ?? null,
          pib_per: china.pib?.per || null,
          pib_fonte: china.pib?.fonte || 'FMI',
          data: macroGlobal?.atualizadoEm?.slice(0, 10) || null,
          fonte: 'Macro Global (BIS/FMI · dados-publicos/macro-global.json)',
        }
      : null,
  };

  const payload = {
    versao: 'v1555',
    atualizado_em: new Date().toISOString(),
    regras_integridade: [
      'Preço futuro e preço físico/spot são exibidos em blocos separados com tipo_mercado explícito.',
      'Contratos de Chicago (CBOT/CME/NYMEX/COMEX), NY (ICEUS), Londres (ICEEUR), Singapura (SGX), Dalian (DCE) e B3 nunca são misturados como equivalentes.',
      'Toda cotação exibe bolsa, símbolo, unidade, moeda, vencimento de referência, fonte e data.',
    ],
    total_commodities: itens.length,
    total_com_cotacao: itens.filter((x) => x.cotacao).length,
    total_com_cftc: itens.filter((x) => x.cftc).length,
    painel_macro,
    spreads,
    commodities: itens,
  };

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  console.log(`[commodities-intel] OK: ${payload.total_commodities} commodities (${payload.total_com_cotacao} com cotação, ${payload.total_com_cftc} com CFTC COT, ${payload.spreads.length} spreads) -> ${OUT}`);
}

const ehPrincipal = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (ehPrincipal) main().catch((e) => { console.error(e); process.exit(1); });
