'use strict';
// v1754 — Cadastro e histórico longo de proventos das ações da B3. Só fontes públicas oficiais (sem Supabase).
//  cadastro-br.json             CVM FCA (fundação, atividade, controle, site, segmento de listagem, início na bolsa; v1817: setor e cidade da sede)
//                               CVM FRE (funcionários, acionistas com % de ON e de PN, número de investidores; v1817: free float, ações, executivos)
//  proventos-historico-br.json  B3 Empresas Listadas: todos os proventos em dinheiro publicados, por classe
// Nunca inventa valor: o que a fonte não traz fica fora. Falhou uma fonte: vale a rodada anterior daquele bloco.
const fs = require('node:fs'), path = require('node:path');
const L = require('./fichas-lib.cjs');
const { cnpjB3, CNPJ_EXTRA } = require('./fichas-completas-br.cjs');
const DADOS = path.resolve(__dirname, '..', 'dados-publicos');
const DOC = 'https://dados.cvm.gov.br/dados/CIA_ABERTA/DOC';
const B3 = 'https://sistemaswebb3-listados.b3.com.br/listedCompaniesProxy/CompanyCall/';
const { linhas, cnpj, norm, numero, limpa, r2 } = L;
const ler = (f) => { try { return JSON.parse(fs.readFileSync(path.join(DADOS, f), 'utf8')); } catch { return null; } };

/** Só o documento mais novo de cada companhia (maior data; na mesma data, maior versão). */
function novas(texto) {
  const v = new Map(), k = (r) => String(r.Data_Referencia) + '|' + String(Number(r.Versao) || 0).padStart(4, '0');
  const ls = [...linhas(texto)];
  for (const r of ls) { const c = cnpj(r.CNPJ_Companhia), x = k(r); if (c.length === 14 && (!v.has(c) || x > v.get(c))) v.set(c, x); }
  return ls.filter((r) => v.get(cnpj(r.CNPJ_Companhia)) === k(r));
}
/** Segmento de listagem com nome curto. */
function nivel(s) {
  const t = norm(s);
  return /novo mercado/.test(t) ? 'Novo Mercado' : /bovespa mais.*nivel 2/.test(t) ? 'Bovespa Mais N2' : /bovespa mais/.test(t) ? 'Bovespa Mais' : /nivel 2/.test(t) ? 'Nível 2' : /nivel 1/.test(t) ? 'Nível 1' : /basico|tradicional/.test(t) ? 'Tradicional' : '';
}
function geral(texto, em) {
  for (const r of novas(texto)) Object.assign(em(cnpj(r.CNPJ_Companhia)), limpa({
    fund: L.dataIso(r.Data_Constituicao), ativ: String(r.Descricao_Atividade || '').replace(/\s+/g, ' ').trim().slice(0, 400), ctl: String(r.Especie_Controle_Acionario || '').trim().slice(0, 40),
    site: (/^(https?:\/\/)?([\w-]+\.)+[a-z]{2,}(\/[\w./-]*)?$/i.exec(String(r.Pagina_Web || '').trim()) || [''])[0],
  }));
}
/* v1817: "Sobre a empresa" completo. Só o que os dados abertos da CVM trazem: o FRE aberto não tem o texto dos itens 1.1 e 1.2
 * (histórico e atividades); a descrição curta vem do FCA (Descricao_Atividade). Colunas achadas pelo nome, sem posição fixa. */
/** FCA geral: setor de atividade declarado à CVM. */
function setorCvm(texto, em) {
  const cab = L.cabecalho(texto), k = L.coluna(cab, /^setor.?atividade/); if (!k) return;
  for (const r of novas(texto)) { const v = String(r[k] || '').replace(/\s+/g, ' ').trim(); if (v && !/^-+$/.test(v)) em(cnpj(r.CNPJ_Companhia)).setor = v.slice(0, 80); }
}
/** FCA endereço: cidade, UF e país da sede (só a cidade; rua e telefone ficam de fora). */
function sedeCvm(texto, em) {
  const cab = L.cabecalho(texto), C = { tipo: L.coluna(cab, /^tipo.?endereco/), cid: L.coluna(cab, /^(cidade|municipio)/), uf: L.coluna(cab, /(^|_)(sigla.?)?uf$|^estado/), pais: L.coluna(cab, /^pais/) };
  if (!C.cid) return;
  for (const r of novas(texto)) {
    if (C.tipo && !/sede/.test(norm(r[C.tipo]))) continue;
    const cid = String(r[C.cid] || '').replace(/\s+/g, ' ').trim(); if (!cid) continue;
    const t = (s) => s.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\b(De|Da|Do|Das|Dos|E)\b/g, (m) => m.toLowerCase());
    const uf = String(r[C.uf] || '').trim().toUpperCase(), pais = String(r[C.pais] || '').trim();
    em(cnpj(r.CNPJ_Companhia)).sede = (t(cid) + (/^[A-Z]{2}$/.test(uf) ? '/' + uf : '') + (pais && !/^brasil$/i.test(norm(pais)) ? ' · ' + t(pais) : '')).slice(0, 80);
  }
}
/** FRE distribuição do capital: ações em circulação (free float pela regra da CVM: fora controlador, administradores e tesouraria). */
function circulacao(texto, em) {
  const cab = L.cabecalho(texto), kp = L.coluna(cab, /^percentual.?total.?acoes.?circulacao/), kq = L.coluna(cab, /^quantidade.?total.?acoes.?circulacao/);
  for (const r of novas(texto)) { const e = em(cnpj(r.CNPJ_Companhia)), p = kp ? numero(r[kp]) : null, q = kq ? numero(r[kq]) : null; if (p > 0 && p <= 100) e.ff = r2(p); if (q > 0) e.circ = Math.round(q); }
}
/** FRE capital social: quantidade de ações (integralizado; sem ele, subscrito ou emitido). */
function capitalSocial(texto, em) {
  const cab = L.cabecalho(texto), C = { tipo: L.coluna(cab, /^tipo.?capital/), on: L.coluna(cab, /^quantidade.?acoes.?ordinarias/), pn: L.coluna(cab, /^quantidade.?acoes.?preferenciais/), t: L.coluna(cab, /^quantidade.?total.?acoes/) };
  if (!C.t && !C.on) return;
  const ORDEM = ['integralizado', 'subscrito', 'emitido'], m = new Map();
  for (const r of novas(texto)) {
    const tipo = norm(r[C.tipo] || ''), o = ORDEM.findIndex((x) => tipo.includes(x)); if (C.tipo && o < 0) continue;
    const on = numero(r[C.on]) || 0, pn = numero(r[C.pn]) || 0, t = numero(r[C.t]) || on + pn, c = cnpj(r.CNPJ_Companhia), ant = m.get(c);
    if (t > 0 && (!ant || o < ant.o)) m.set(c, { o, v: limpa({ on: on || undefined, pn: pn || undefined, t: Math.round(t) }) });
  }
  for (const [c, x] of m) em(c).acoes = x.v;
}
/** FRE administradores: diretor-presidente, diretor financeiro, relações com investidores e presidente do conselho. Só nome e cargo. */
const CARGOS = [['Diretor-presidente', /diretor.?presidente|presidente.?(da )?diretoria|\bceo\b|diretor geral/], ['Diretor financeiro', /financeir|\bcfo\b/], ['Relações com investidores', /relac\w* com investidores|\bdri\b/], ['Presidente do conselho', /presidente do conselho( de administracao)?$|presidente do conselho de administracao/]];
function executivos(texto) {
  const cab = L.cabecalho(texto), C = { nome: L.coluna(cab, /^nome$|^nome.?(do.?)?(administrador|membro|conselheiro)/), cargo: L.coluna(cab, /^cargo.?eletivo/), comp: L.coluna(cab, /complemento.?cargo|descricao.?(outro.?)?cargo/), org: L.coluna(cab, /^orgao/) };
  const m = new Map(); if (!C.nome || !(C.cargo || C.comp)) return m;
  for (const r of novas(texto)) {
    const nome = String(r[C.nome] || '').replace(/\s+/g, ' ').trim(); if (!nome) continue;
    const txt = norm([r[C.cargo], r[C.comp]].filter(Boolean).join(' ')), org = norm(r[C.org] || ''), c = cnpj(r.CNPJ_Companhia), l = m.get(c) || m.set(c, []).get(c);
    for (const [rot, re] of CARGOS) {
      if (!re.test(txt) || (rot === 'Presidente do conselho' && /fiscal/.test(txt + ' ' + org)) || (rot === 'Presidente do conselho' && /vice/.test(txt)) || (rot === 'Diretor-presidente' && /vice|conselho/.test(txt))) continue;
      if (!l.some((x) => x.c === rot)) l.push({ n: nome.slice(0, 70), c: rot });
    }
  }
  for (const l of m.values()) l.sort((a, b) => CARGOS.findIndex((x) => x[0] === a.c) - CARGOS.findIndex((x) => x[0] === b.c));
  return m;
}
function papeis(texto, em) {
  for (const r of novas(texto)) {
    if (!/^(acoes|units?|certificado)/.test(norm(r.Valor_Mobiliario)) || !/bolsa/.test(norm(r.Mercado)) || r.Data_Fim_Negociacao || r.Data_Fim_Listagem) continue;
    const e = em(cnpj(r.CNPJ_Companhia)), n = nivel(r.Segmento), d = L.dataIso(r.Data_Inicio_Listagem);
    if (n) e.nivel = n; if (d && (!e.b3 || d < e.b3)) e.b3 = d;
    for (const t of String(r.Codigo_Negociacao || '').toUpperCase().match(/[A-Z][A-Z0-9]{3}\d{1,2}/g) || []) e.tks = [...new Set([...(e.tks || []), t])];
  }
}
function funcionarios(texto, em) {
  const m = new Map();
  for (const r of novas(texto)) { const c = cnpj(r.CNPJ_Companhia); let n = 0; for (const [k, v] of Object.entries(r)) if (/^Quantidade_/.test(k)) n += numero(v) || 0; m.set(c, [(m.get(c)?.[0] || 0) + n, String(r.Data_Referencia).slice(0, 4)]); }
  for (const [c, [n, a]] of m) if (n > 0) { em(c).func = n; em(c).func_ano = Number(a); }
}
function donos(texto, em) {
  const m = new Map();
  for (const r of novas(texto)) {
    if (String(r.ID_Acionista_Relacionado || '').trim().replace(/^0$/, '')) continue; // dono do dono: não é acionista direto da companhia
    const nome = String(r.Acionista || '').replace(/\s+/g, ' ').trim(), t = numero(r.Percentual_Total_Acoes_Circulacao); if (!nome || !(t > 0) || t > 100) continue;
    const c = cnpj(r.CNPJ_Companhia), k = norm(nome), x = m.get(c) || m.set(c, new Map()).get(c);
    const reg = limpa({ n: nome.slice(0, 70), on: r2(numero(r.Percentual_Acao_Ordinaria_Circulacao)), pn: r2(numero(r.Percentual_Acao_Preferencial_Circulacao)), t: r2(t), c: /^s/i.test(r.Acionista_Controlador || '') ? 1 : undefined });
    if (!x.has(k) || x.get(k).t < reg.t) x.set(k, reg);
  }
  return m;
}
/** Resultado do FRE por acionista direto da companhia: a soma não pode passar de 100%. */
function donosSaida(m, em) {
  for (const [c, x] of m) { const l = [...x.values()].filter((a) => !/^(total|outros)$|tesouraria/.test(norm(a.n))).sort((a, b) => b.t - a.t).slice(0, 12); if (l.length) em(c).don = l; }
}
function investidores(texto, em) { for (const r of novas(texto)) { const pf = numero(r.Quantidade_Acionistas_PF); if (pf > 0) em(cnpj(r.CNPJ_Companhia)).pf = pf; } }

const TIPO = (s) => { const t = norm(s); return /juros|jrs|jcp|cap\.? ?proprio/.test(t) ? 'J' : /rendimento/.test(t) ? 'R' : /dividend/.test(t) ? 'D' : 'O'; };
const CLASSE = { ON: '3', PN: '4', PNA: '5', PNB: '6', PNC: '7', PND: '8', UNT: '11', UNIT: '11' };
/** Linha da B3 → [data com, tipo, classe, valor por ação]. */
function provento(x) {
  const v = (numero(x.valueCash) || 0) / (numero(x.quotedPerShares) || 1), d = L.dataIso(x.lastDatePriorEx), cl = CLASSE[String(x.typeStock || '').trim().toUpperCase()];
  return v > 0 && d && cl ? [d, TIPO(x.corporateAction), cl, Number(v.toFixed(6))] : null;
}

/* ---------- receita por negócio e por região (TradingView, cotação pública) ---------- */
const PT = { brazil: 'Brasil', 'foreign market': 'Exterior', 'domestic market': 'Mercado interno', exterior: 'Exterior', abroad: 'Exterior', 'other countries': 'Outros países', others: 'Outros', other: 'Outros', china: 'China', asia: 'Ásia', europe: 'Europa', americas: 'Américas', 'north america': 'América do Norte', 'south america': 'América do Sul', 'latin america': 'América Latina', 'united states': 'Estados Unidos', 'united states of america': 'Estados Unidos', usa: 'Estados Unidos', africa: 'África', oceania: 'Oceania', japan: 'Japão', germany: 'Alemanha', mexico: 'México', canada: 'Canadá', 'middle east': 'Oriente Médio', argentina: 'Argentina', chile: 'Chile', singapore: 'Singapura',
  eliminations: 'Eliminações', 'eliminations and adjustments': 'Eliminações e ajustes', retail: 'Varejo', industry: 'Indústria', energy: 'Energia', 'oil and gas': 'Petróleo e gás', 'other services': 'Outros serviços', 'financial operations': 'Operações financeiras', insurance: 'Seguros', services: 'Serviços', corporate: 'Corporativo', diesel: 'Diesel', gasoline: 'Gasolina', 'crude oil': 'Petróleo', 'natural gas': 'Gás natural', 'jet fuel': 'Querosene de aviação', naphtha: 'Nafta', 'iron ore': 'Minério de ferro', pellets: 'Pelotas', nickel: 'Níquel', copper: 'Cobre', steel: 'Aço', cement: 'Cimento', mining: 'Mineração', logistics: 'Logística', distribution: 'Distribuição', generation: 'Geração', transmission: 'Transmissão', paper: 'Papel', pulp: 'Celulose', packaging: 'Embalagens', wholesale: 'Atacado', 'real estate': 'Imóveis', 'exploration and production': 'Exploração e produção', refining: 'Refino', 'gas & power': 'Gás e energia', 'gas and power': 'Gás e energia', 'corporate and other': 'Corporativo e outros', 'refining, transportation and marketing': 'Refino, transporte e venda', 'refining, transportation & marketing': 'Refino, transporte e venda', beer: 'Cerveja', banking: 'Banco', beef: 'Carne bovina', poultry: 'Aves', pork: 'Suínos', water: 'Água', sewage: 'Esgoto', trading: 'Comercialização', commercialization: 'Comercialização', telecommunications: 'Telecomunicações', education: 'Educação', pharmacy: 'Farmácia', chemicals: 'Químicos', health: 'Saúde' };
Object.assign(PT, {"foreign": "Exterior", "international": "Exterior", "foreign markets": "Exterior", "overseas": "Exterior", "outside": "Exterior", "international market": "Exterior", "italy": "Itália", "switzerland": "Suíça", "pakistan": "Paquistão", "ecuador": "Equador", "emea": "Europa, Oriente Médio e África", "colombia": "Colômbia", "central america": "América Central", "vietnam": "Vietnã", "united kingdom": "Reino Unido", "united arab emirates": "Emirados Árabes", "turkey": "Turquia", "sweden": "Suécia", "spain": "Espanha", "other latin american countries": "Outros da América Latina", "other foreign countries": "Outros países", "netherlands": "Holanda", "morocco": "Marrocos", "malaysia": "Malásia", "iraq": "Iraque", "iceland": "Islândia", "france": "França", "denmark": "Dinamarca", "caribbean": "Caribe", "the caribbean": "Caribe", "bolivia": "Bolívia", "australia": "Austrália", "austria": "Áustria", "asia pacific": "Ásia-Pacífico", "america": "América", "south korea": "Coreia do Sul", "south africa": "África do Sul", "russia": "Rússia", "philippines": "Filipinas", "paraguay": "Paraguai", "tunisia": "Tunísia", "ghana": "Gana", "reconciling items": "Ajustes de conciliação", "reconciliation to the income statement": "Ajustes de conciliação", "deductions": "Deduções", "financial intermediation": "Intermediação financeira", "results of hedge operations - indirect": "Resultado de hedge", "results of hedge operation - direct": "Resultado de hedge", "construction": "Construção", "construction services": "Construção", "construction revenue": "Construção", "rental": "Aluguel", "rent": "Aluguel", "rents": "Aluguel", "lease": "Aluguel", "leases": "Aluguel", "rentals": "Aluguel", "leasing": "Aluguel", "locations": "Aluguel", "own locations": "Aluguel", "banking and related activities": "Banco e atividades ligadas", "residential": "Residencial", "industrial": "Industrial", "commercial": "Comercial", "security": "Segurança", "oil": "Petróleo", "oil & gas": "Petróleo e gás", "oil and gas - product": "Petróleo e gás", "gas": "Gás", "financial services": "Serviços financeiros", "financial": "Financeiro", "real estate development": "Incorporação imobiliária", "incorporation": "Incorporação imobiliária", "real estate development activity": "Incorporação imobiliária", "infrastructure": "Infraestrutura", "holding and services": "Holding e serviços", "holding and others": "Holding e outros", "highways": "Rodovias", "road concessions": "Rodovias", "grains": "Grãos", "automotive": "Automotivo", "adjustments": "Ajustes", "unallocated": "Não alocado", "unallocated items": "Não alocado", "telecommunications services": "Serviços de telecomunicações", "shopping malls": "Shoppings", "malls": "Shoppings", "shopping center": "Shoppings", "shopping centers": "Shoppings", "services and other": "Serviços e outros", "service and other": "Serviços e outros", "service": "Serviços", "provision of services": "Serviços", "services rendered": "Serviços", "services provided": "Serviços", "service provision": "Serviços", "services provision": "Serviços", "sanitation": "Saneamento", "rural": "Rural", "road implements": "Implementos rodoviários", "replacement": "Reposição", "properties sold": "Imóveis vendidos", "people": "Pessoas", "operation and maintenance": "Operação e manutenção", "operating and maintenance": "Operação e manutenção", "mobile": "Telefonia móvel", "mobile telephony": "Telefonia móvel", "investments": "Investimentos", "investment and related activities": "Investimentos e atividades ligadas", "inputs": "Insumos", "in-person": "Presencial", "goods": "Produtos", "products": "Produtos", "estimated replacement value of the concession": "Valor novo de reposição da concessão", "energy trading": "Comercialização de energia", "electrical power distribution": "Distribuição de energia", "electrical energy": "Energia elétrica", "power supply": "Energia elétrica", "electric energy": "Energia elétrica", "electricity": "Energia elétrica", "electric power": "Energia elétrica", "ead": "Ensino a distância", "distance learning": "Ensino a distância", "business to business": "Vendas a empresas", "wholesale (b2b)": "Vendas a empresas", "brokerage": "Corretagem", "airports": "Aeroportos", "agricultural": "Agrícola", "agriculture": "Agrícola", "agribusiness": "Agrícola", "adjusted present value": "Ajuste a valor presente", "yeast": "Fermento", "yard usage": "Uso de pátio", "wood panels": "Painéis de madeira", "wood": "Madeira", "wind power generation": "Energia eólica", "wind energy": "Energia eólica", "wind": "Energia eólica", "solar power plants": "Energia solar", "solar panel": "Energia solar", "solar": "Energia solar", "wholesale banking": "Banco de atacado", "retail banking": "Banco de varejo", "wheels": "Rodas", "weapons": "Armas", "water services": "Serviços de água", "sewage services": "Serviços de esgoto", "vessels": "Embarcações", "used vehicles": "Veículos usados", "new vehicles": "Veículos novos", "vehicles": "Veículos", "vale basic metals": "Metais básicos", "base metals": "Metais básicos", "energy transition materials": "Metais básicos", "energy transition metals": "Metais básicos", "iron ore solutions": "Soluções de minério de ferro", "iron solutions": "Soluções de minério de ferro", "ferrous minerals": "Soluções de minério de ferro", "gas and low carbon energy": "Gás e energias de baixo carbono", "gas & low carbon energies": "Gás e energias de baixo carbono", "gas & low-carbon energies": "Gás e energias de baixo carbono", "gas and low-carbon energies": "Gás e energias de baixo carbono", "corporate and other businesses": "Corporativo e outros", "corporate and others": "Corporativo e outros", "undergraduate courses": "Graduação", "undergraduate": "Graduação", "postgraduate courses": "Pós-graduação", "postgraduate": "Pós-graduação", "treasury": "Tesouraria", "transportation": "Transporte", "transport": "Transporte", "transport and logistics": "Transporte e logística", "tires": "Pneus", "textile": "Têxtil", "textiles": "Têxtil", "sugarcane": "Cana-de-açúcar", "sugar": "Açúcar", "ethanol": "Etanol", "stores": "Lojas", "retail stores": "Lojas", "physical retail": "Lojas", "own stores": "Lojas", "steels": "Aços", "steel products": "Aços", "special steels": "Aços especiais", "specialty steels": "Aços especiais", "sporting goods": "Artigos esportivos", "soybeans": "Soja", "soy": "Soja", "corn": "Milho", "cotton": "Algodão", "coffee": "Café", "rice": "Arroz", "white rice": "Arroz", "wheat": "Trigo", "cattle": "Gado", "fertilizers": "Fertilizantes", "soil fertilizers": "Fertilizantes", "servers": "Servidores", "royalties": "Royalties", "royalty": "Royalties", "resale of goods": "Revenda de mercadorias", "merchandise resales": "Revenda de mercadorias", "rent a car": "Aluguel de carros", "car rental": "Aluguel de carros", "fleet management": "Gestão de frotas", "fleet rental": "Gestão de frotas", "renewables": "Energia renovável", "renewable energy": "Energia renovável", "projects": "Projetos", "public sector": "Setor público", "public": "Setor público", "public lighting": "Iluminação pública", "private": "Privado", "private individuals": "Pessoas físicas", "ports": "Portos", "port": "Portos", "port terminal": "Portos", "ports and terminals": "Portos", "pharmaceutical retail": "Farmácias", "pharmaceutical and perfumery retail": "Farmácias", "pharmaceutical distribution": "Distribuição de remédios", "pets": "Produtos para animais", "pet products": "Produtos para animais", "payment methods": "Meios de pagamento", "pastas": "Massas", "passenger transport": "Transporte de passageiros", "parking lot": "Estacionamento", "parking": "Estacionamento", "own portfolio": "Carteira própria", "other products": "Outros produtos", "other assets": "Outros ativos", "ores": "Minérios", "online retail": "Loja on-line", "e-commerce": "Loja on-line", "ecommerce": "Loja on-line", "online": "Loja on-line", "office": "Escritório", "non-alcoholic and non-carbonated soft drinks": "Bebidas sem álcool", "network of gas stations": "Postos de combustível", "gas stations": "Postos de combustível", "national trade": "Mercado interno", "metals": "Metais", "menswear": "Moda masculina", "medication": "Remédios", "medicines": "Remédios", "mechanics": "Mecânica", "meat": "Carnes", "material": "Materiais", "materials": "Materiais", "margarine and fat": "Margarina e gordura", "management": "Gestão", "maintenance": "Manutenção", "maintenance and industrial services": "Manutenção e serviços industriais", "machinery": "Máquinas", "machines": "Máquinas", "machinery and equipment": "Máquinas e equipamentos", "machines and equipment": "Máquinas e equipamentos", "fuels": "Combustíveis", "fuel": "Combustíveis", "fuel distribution": "Combustíveis", "liquefied petroleum gas": "Gás de cozinha", "lpg": "Gás de cozinha", "lubricants": "Lubrificantes", "hydroelectric": "Hidrelétrica", "hydro": "Hidrelétrica", "hydroelectric power generation": "Hidrelétrica", "thermal": "Termelétrica", "thermoelectric": "Termelétrica", "hospitals": "Hospitais", "hospital services": "Hospitais", "health insurance": "Planos de saúde", "health plans": "Planos de saúde", "health plan": "Planos de saúde", "dental plans": "Planos odontológicos", "dental": "Planos odontológicos", "diagnostics": "Exames e diagnósticos", "diagnostic medicine": "Exames e diagnósticos", "life insurance": "Seguro de vida", "life": "Seguro de vida", "pension": "Previdência", "private pension": "Previdência", "capitalization": "Capitalização", "reinsurance": "Resseguro", "auto": "Automóvel", "consortium": "Consórcio", "consortia": "Consórcio", "credit card": "Cartões", "credit cards": "Cartões", "cards": "Cartões", "credit": "Crédito", "loans": "Empréstimos", "clothing": "Roupas", "apparel": "Roupas", "footwear": "Calçados", "home appliances": "Eletrodomésticos", "household appliances": "Eletrodomésticos", "furniture": "Móveis", "food": "Alimentos", "beverages": "Bebidas", "soft drinks": "Refrigerantes", "dairy": "Laticínios", "dairy products": "Laticínios", "eggs": "Ovos", "chicken": "Frango", "processed foods": "Alimentos processados", "exports": "Exportação", "export": "Exportação", "foreign trade": "Exportação", "domestic": "Mercado interno", "national": "Mercado interno", "local market": "Mercado interno", "domestic sales": "Mercado interno", "toll": "Pedágio", "tolls": "Pedágio", "toll revenue": "Pedágio", "toll collection": "Pedágio", "electronic toll collection": "Pedágio eletrônico", "advertising": "Publicidade", "software": "Software", "hardware": "Equipamentos", "technology": "Tecnologia", "fixed": "Internet e telefonia fixa", "fixed line": "Internet e telefonia fixa", "broadband": "Internet e telefonia fixa", "fixed telephony": "Internet e telefonia fixa", "ancillary revenues": "Receitas acessórias", "ancillary revenue": "Receitas acessórias", "aviation": "Aviação", "commercial aviation": "Aviação comercial", "executive aviation": "Aviação executiva", "executive jets": "Aviação executiva", "defense & security": "Defesa e segurança", "defense and security": "Defesa e segurança", "defense": "Defesa", "services & support": "Serviços e suporte", "services and support": "Serviços e suporte", "passenger": "Passageiros", "passengers": "Passageiros", "passenger revenue": "Passageiros", "cargo": "Cargas", "motors": "Motores", "electric motors": "Motores elétricos", "paints": "Tintas", "paints and varnishes": "Tintas", "panels": "Painéis", "deca": "Deca", "ceramic tiles": "Revestimentos cerâmicos", "bathroom fixtures": "Louças e metais", "tissue": "Papel higiênico e toalhas", "corrugated boxes": "Caixas de papelão", "kraftliner": "Papel kraft", "industrial bags": "Sacos industriais", "gold": "Ouro", "zinc": "Zinco", "aluminum": "Alumínio", "coal": "Carvão", "niobium": "Nióbio", "tin": "Estanho", "toys": "Brinquedos", "watches": "Relógios", "wristwatches": "Relógios", "sales": "Vendas", "sales and service": "Vendas e serviços", "support": "Suporte", "accessories": "Acessórios", "equipment": "Equipamentos", "parts": "Peças", "spare parts": "Peças de reposição", "marketing": "Comercialização", "storage": "Armazenagem", "events": "Eventos", "leisure": "Lazer", "tourism": "Turismo", "hotels": "Hotéis", "hotel": "Hotéis", "gyms": "Academias", "consumer goods": "Bens de consumo", "consumer": "Consumo", "electronics": "Eletrônicos", "civil construction": "Construção civil", "engineering": "Engenharia", "offshore": "Offshore", "rail": "Ferrovias", "railways": "Ferrovias", "railroad": "Ferrovias", "rails": "Ferrovias", "railway": "Ferrovia", "urban mobility": "Mobilidade urbana", "mobility": "Mobilidade urbana", "waste management": "Gestão de resíduos", "land": "Terras", "land sales": "Terras", "farms": "Fazendas", "forest": "Florestal", "forestry": "Florestal", "low income": "Minha Casa Minha Vida", "my house my life": "Minha Casa Minha Vida", "secondary": "Secundário", "primary": "Primário", "powertrain": "Motorização", "trailers": "Reboques", "trucks": "Caminhões", "buses": "Ônibus", "auto parts": "Autopeças", "eliminations": "Eliminações", "elimination": "Eliminações"});
Object.assign(PT, {"hospital": "Hospitais", "household goods": "Utilidades domésticas", "perfumery": "Perfumaria", "perfumes": "Perfumes", "personal hygiene": "Higiene pessoal", "cosmetics": "Cosméticos", "gas distribution": "Distribuição de gás", "insurance and related activities": "Seguros e atividades ligadas", "insurance and related": "Seguros e atividades ligadas", "insurance, pension plans and capitalization": "Seguros, previdência e capitalização", "collective (health and dental)": "Planos coletivos (saúde e dental)", "individual (health and dental)": "Planos individuais (saúde e dental)", "agriculture production": "Produção agrícola", "main products": "Produtos principais", "fleet management and outsourcing": "Gestão e terceirização de frotas", "availability of electrical grid": "Uso da rede elétrica", "gas thermal": "Termelétrica a gás", "coal thermal": "Termelétrica a carvão", "general cargo": "Carga geral", "aluminum wheels (light vehicles)": "Rodas de alumínio (veículos leves)", "steel wheels (light vehicles)": "Rodas de aço (veículos leves)", "steel wheels (commercial vehicles)": "Rodas de aço (veículos comerciais)", "structural components (commercial vehicles)": "Componentes estruturais (veículos comerciais)", "structural components (light vehicles)": "Componentes estruturais (veículos leves)", "construction of concession infrastructure": "Obras da concessão", "infrastructure construction for the concession": "Obras da concessão", "infrastructure construction": "Obras de infraestrutura", "remuneration of concession assets": "Remuneração dos ativos da concessão", "electrical energy transmission": "Transmissão de energia", "electronic payments": "Pagamentos eletrônicos", "dedicated services": "Serviços dedicados", "sports footwear": "Calçados esportivos", "footwear plastics": "Calçados de plástico", "women's clothing": "Moda feminina", "women's shoes": "Calçados femininos", "financial products": "Produtos financeiros", "automotive logistics": "Logística automotiva", "integrated logistics solutions": "Soluções integradas de logística", "indoor logistics": "Logística interna", "jewels": "Joias", "hygiene and cleaning": "Higiene e limpeza", "waterways": "Hidrovias", "chemical": "Químicos", "properties": "Imóveis", "digital solutions": "Soluções digitais", "integrated solutions": "Soluções integradas", "public authorities": "Poder público", "container operations": "Operação de contêineres", "fiber cement": "Fibrocimento", "coatings": "Revestimentos", "ferroalloys": "Ferroligas", "telecommunications goods": "Produtos de telecomunicações", "facilities": "Serviços prediais", "integrated medicine": "Medicina integrada", "information and communication technology": "Tecnologia da informação", "consumer electronics": "Eletrônicos", "home appliances": "Eletrodomésticos", "shipbuilding": "Construção naval", "naval construction": "Construção naval", "national diagnostics": "Diagnósticos no Brasil", "north operations": "Operação Norte", "south operations": "Operação Sul", "international trade": "Comércio exterior", "sectoral financial assets and liabilities": "Ativos e passivos setoriais", "by-products": "Subprodutos", "real estate development and resale": "Incorporação e revenda de imóveis", "educational services": "Serviços educacionais"});
const rotuloChave = (s) => norm(s).replace(/\s+/g, ' ').trim();
/** Nome inteiro no dicionário; se não houver, traduz pedaço por pedaço ("X and Y"). Pedaço desconhecido deixa o nome como a fonte publicou. */
function traduzir(rotulo) {
  const k = rotuloChave(rotulo); if (PT[k]) return PT[k];
  const ped = k.split(/\s*(?:,\s*and|,|\band\b|&|\/|\+| - )\s*/).filter(Boolean); if (ped.length < 2) return String(rotulo).slice(0, 60);
  const t = ped.map((x) => PT[x]); if (t.some((x) => !x)) return String(rotulo).slice(0, 60);
  const u = [...new Set(t)].map((x, i) => (i ? x.charAt(0).toLowerCase() + x.slice(1) : x)).map((x, i) => (/^(brasil|china|méxico|argentina|chile|uruguai|paraguai|estados|canadá|europa|ásia|áfrica|américa|oceania|holanda|caribe|oriente)/i.test(x) ? x.charAt(0).toUpperCase() + x.slice(1) : x));
  return u.length > 1 ? u.slice(0, -1).join(', ') + ' e ' + u[u.length - 1] : u[0];
}
/** Cinco exercícios, sete maiores linhas; eliminação entre áreas fica à parte (negativa). */
function serieSeg(h) {
  return (Array.isArray(h) ? h : []).filter((x) => x?.date && Array.isArray(x.segments)).sort((a, b) => b.date - a.date).slice(0, 5).map((x) => {
    const l = x.segments.filter((q) => Number.isFinite(q?.value) && q.value).map((q) => [traduzir(q.label), Math.round(q.value / 1e6)]).filter((q) => q[1]).reduce((m, q) => { const j = m.find((z) => z[0] === q[0]); if (j) j[1] += q[1]; else m.push(q); return m; }, []).sort((a, b) => b[1] - a[1]);
    const neg = l.filter((q) => q[1] < 0), pos = l.filter((q) => q[1] > 0), resto = pos.slice(7).reduce((s, q) => s + q[1], 0);
    return [Number(String(x.date).slice(0, 4)), [...pos.slice(0, 7), ...(resto ? [['Demais', resto]] : []), ...(neg.length ? [['Eliminações', neg.reduce((s, q) => s + q[1], 0)]] : [])]];
  }).filter((x) => x[1].length);
}
function segmentos(tickers) {
  const F = ['revenue_seg_by_business_h', 'revenue_seg_by_region_h'], vistos = new Set(), lista = [];
  const compl = (ler('fundamentos-complemento-br.json')?.rows || []).slice().sort((a, b) => (b.liquidez_diaria_brl || 0) - (a.liquidez_diaria_brl || 0)).map((r) => r.ticker);
  for (const t of compl) { const c = tickers[t]; if (c && !vistos.has(c)) { vistos.add(c); lista.push([t, c]); } }
  const porTk = new Map(lista), out = {};
  const lote = (L0) => new Promise((ok, no) => {
    const ws = new WebSocket('wss://data.tradingview.com/socket.io/websocket', { headers: { Origin: 'https://www.tradingview.com' } }), s = 'qs_' + Math.random().toString(36).slice(2, 10), falta = new Set(L0.map((x) => x[0]));
    const env = (m, p) => { const q = JSON.stringify({ m, p }); ws.send('~m~' + q.length + '~m~' + q); }, fim = () => { clearTimeout(t); try { ws.close(); } catch { /* já fechado */ } ok(falta.size); }, t = setTimeout(fim, 40000);
    ws.onopen = () => { env('set_auth_token', ['unauthorized_user_token']); env('quote_create_session', [s]); env('quote_set_fields', [s, ...F]); env('quote_add_symbols', [s, ...L0.map((x) => 'BMFBOVESPA:' + x[0])]); };
    ws.onerror = () => { clearTimeout(t); no(Error('TradingView sem resposta')); };
    ws.onmessage = (e) => { for (const p of String(e.data).split(/~m~\d+~m~/)) { if (!p) continue; if (p.startsWith('~h~')) { ws.send('~m~' + p.length + '~m~' + p); continue; } let j; try { j = JSON.parse(p); } catch { continue; }
      if (j.m === 'qsd') { const q = j.p?.[1], tk = String(q?.n || '').split(':')[1], c = porTk.get(tk); if (!c) continue; const n = serieSeg(q.v?.[F[0]]), r = serieSeg(q.v?.[F[1]]); if (n.length) (out[c] = out[c] || {}).n = n; if (r.length) (out[c] = out[c] || {}).r = r; }
      if (j.m === 'quote_completed') { falta.delete(String(j.p?.[1] || '').split(':')[1]); if (!falta.size) setTimeout(fim, 800); } } };
  });
  return (async () => { for (let i = 0; i < lista.length; i += 40) { await lote(lista.slice(i, i + 40)); await L.espera(600); } return out; })();
}

async function main() {
  const agora = new Date(), ano = agora.getUTCFullYear(), adv = [];
  const hist = ler('cvm-historico.json'), tickers = { ...CNPJ_EXTRA, ...(hist?.tickers || {}) }, listados = new Set(Object.values(tickers));
  const antC = ler('cadastro-br.json'), antP = ler('proventos-historico-br.json');
  const out = {}, em = (c) => (out[c] = out[c] || {});
  const passo = async (nome, fn) => { try { await fn(); } catch (e) { adv.push(nome + ': ' + e.message); } };
  // Do ano anterior para o atual: quem ainda não entregou o formulário novo fica com o do ano passado.
  for (const a of [ano - 1, ano]) {
    await passo('FCA ' + a, async () => {
      const z = await L.baixarZip(DOC + '/FCA/DADOS/fca_cia_aberta_' + a + '.zip'), g = z.ler('fca_cia_aberta_geral_' + a + '.csv', 'windows-1252');
      geral(g, em); papeis(z.ler('fca_cia_aberta_valor_mobiliario_' + a + '.csv', 'windows-1252'), em);
      await passo('FCA setor ' + a, async () => setorCvm(g, em)); // v1817
      await passo('FCA sede ' + a, async () => sedeCvm(z.ler('fca_cia_aberta_endereco_' + a + '.csv', 'windows-1252'), em)); // v1817
    });
    await passo('FRE ' + a, async () => {
      const z = await L.baixarZip(DOC + '/FRE/DADOS/fre_cia_aberta_' + a + '.zip'), t = (n) => z.ler('fre_cia_aberta_' + n + '_' + a + '.csv', 'windows-1252');
      await passo('FRE funcionários ' + a, async () => funcionarios(t('empregado_posicao_faixa_etaria'), em));
      await passo('FRE acionistas ' + a, async () => donosSaida(donos(t('posicao_acionaria'), em), em));
      await passo('FRE investidores ' + a, async () => { const d = t('distribuicao_capital'); investidores(d, em); circulacao(d, em); });
      await passo('FRE capital social ' + a, async () => capitalSocial(t('capital_social'), em)); // v1817
      await passo('FRE administradores ' + a, async () => { for (const [c, l] of executivos(t('administrador_membro_conselho_fiscal'))) if (l.length) em(c).adm = l.slice(0, 5); }); // v1817
    });
  }
  for (const c of Object.keys(out)) if (!listados.has(c)) delete out[c];
  for (const [c, x] of Object.entries(antC?.empresas || {})) if (listados.has(c)) out[c] = { ...x, ...(out[c] || {}) };
  // Proventos: todas as páginas da B3.
  const prov = {}; let ok = 0;
  await passo('B3', async () => {
    const lista = [];
    for (let p = 1, tot = 1; p <= tot && p <= 60; p++) { const j = await L.json(B3 + 'GetInitialCompanies/' + L.b64({ language: 'pt-br', pageNumber: p, pageSize: 120 }), { headers: { Accept: 'application/json' }, ua: 'Mozilla/5.0 (DiarioTrader)' }); tot = j?.page?.totalPages || 1; lista.push(...(j?.results || [])); }
    let alvo = lista.filter((e) => listados.has(cnpjB3(e.cnpj)) && e.tradingName); if (process.env.CADASTRO_AMOSTRA) alvo = alvo.filter((e) => /^(PETR|VALE|WEGE|SANB|KLBN|MGLU)$/.test(e.issuingCompany));
    await L.emLotes(alvo, 3, 200, async (e) => {
      const c = cnpjB3(e.cnpj), l = []; let n = 0;
      for (let p = 1, tot = 1; p <= tot && p <= 8; p++) { const j = await L.json(B3 + 'GetListedCashDividends/' + L.b64({ language: 'pt-br', pageNumber: p, pageSize: 120, tradingName: String(e.tradingName).replace(/[/.]/g, '').trim() }), { headers: { Accept: 'application/json' }, ua: 'Mozilla/5.0 (DiarioTrader)' }, 3); tot = j?.page?.totalPages || 1; n = j?.page?.totalRecords || n; for (const x of j?.results || []) { const q = provento(x); if (q) l.push(q); } }
      ok++; if (l.length) prov[c] = l.sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0));
      if (process.env.CADASTRO_AMOSTRA) console.log(e.issuingCompany, 'registros', n, 'lidos', l.length, JSON.stringify(l.slice(0, 3)));
    });
  });
  // A lista da B3 demora a trazer os últimos anúncios; o resumo da empresa (fichas-completas-br.json) já tem.
  const novos = ler('fichas-completas-br.json')?.empresas || {}, T = { Dividendo: 'D', JCP: 'J', Rendimento: 'R' };
  for (const [c, x] of Object.entries(novos)) { if (!listados.has(c) || !x.prov?.length) continue; const l = prov[c] || [], ult = l[0]?.[0] || '', mais = x.prov.filter((p) => p.com > ult && p.cl).map((p) => [p.com, T[p.tipo] || 'O', String(p.cl), p.v]); if (mais.length) prov[c] = [...mais, ...l].sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0)); }
  for (const [c, l] of Object.entries(antP?.empresas || {})) if (!prov[c] && listados.has(c)) prov[c] = l;
  let seg = {}; if (!process.env.CADASTRO_AMOSTRA) await passo('receita por negócio e região', async () => { seg = await segmentos(tickers); });
  { const v = ler('receita-segmentos-br.json')?.empresas || {}; for (const [c, x] of Object.entries(v)) if (!seg[c] && listados.has(c)) seg[c] = x; }
  const n = (k) => Object.values(out).filter((x) => x[k]).length, resumo = { empresas: Object.keys(out).length, fundacao: n('fund'), nivel: n('nivel'), funcionarios: n('func'), acionistas: n('don'), sede: n('sede'), setor_cvm: n('setor'), free_float: n('ff'), acoes: n('acoes'), executivos: n('adm'), proventos: Object.keys(prov).length, b3_responderam: ok, receita_negocio: Object.values(seg).filter((x) => x.n).length, receita_regiao: Object.values(seg).filter((x) => x.r).length };
  console.log(JSON.stringify(resumo), adv.join(' | '));
  if (resumo.empresas < 200 || resumo.nivel < 150) throw Error('Cadastro incompleto: ' + JSON.stringify(resumo) + ' · ' + adv.join(' | '));
  const cab = { versao: 1754, gerado_em: agora.toISOString() }, tk = Object.fromEntries(Object.entries(tickers).filter(([, c]) => out[c] || prov[c]));
  fs.writeFileSync(path.join(DADOS, 'cadastro-br.json'), JSON.stringify({ ...cab, fonte: 'CVM · FCA e FRE', campos: { fund: 'fundação', b3: 'início na bolsa', nivel: 'segmento de listagem', ctl: 'controle', func: 'funcionários (FRE)', pf: 'investidores pessoa física', don: 'acionistas: n nome, on/pn/t % das ordinárias, preferenciais e do total, c controlador', setor: 'setor de atividade (FCA)', sede: 'cidade da sede (FCA endereço)', ff: '% das ações em circulação (FRE)', circ: 'ações em circulação (FRE)', acoes: 'ações do capital: on, pn, t (FRE capital social)', adm: 'executivos: n nome, c cargo (FRE)' }, resumo, advertencias: adv, tickers: tk, empresas: out }) + '\n');
  if (Object.keys(seg).length >= 200) fs.writeFileSync(path.join(DADOS, 'receita-segmentos-br.json'), JSON.stringify({ ...cab, fonte: 'TradingView (notas explicativas dos balanços anuais)', formato: 'n negócio, r região: [[ano, [[nome, R$ milhões], …]], …]', tickers: tk, empresas: seg }) + '\n');
  fs.writeFileSync(path.join(DADOS, 'proventos-historico-br.json'), JSON.stringify({ ...cab, fonte: 'B3 · Empresas Listadas', formato: '[data com, tipo (D dividendo, J juros sobre capital, R rendimento, O outro), classe, R$ por ação]', tickers: tk, empresas: prov }) + '\n');
}
if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { novas, nivel, papeis, geral, funcionarios, donos, donosSaida, provento, serieSeg, setorCvm, sedeCvm, circulacao, capitalSocial, executivos };
