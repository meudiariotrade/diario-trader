'use strict';
// v1754 — Cadastro e histórico longo de proventos das ações da B3. Só fontes públicas oficiais (sem Supabase).
//  cadastro-br.json             CVM FCA (fundação, atividade, controle, site, segmento de listagem, início na bolsa)
//                               CVM FRE (funcionários, acionistas com % de ON e de PN, número de investidores)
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
  for (const [c, x] of m) { const l = [...x.values()].filter((a) => !/^(total|outros|acoes em tesouraria|tesouraria)$/.test(norm(a.n))).sort((a, b) => b.t - a.t).slice(0, 12); if (l.length) em(c).don = l; }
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
/** Cinco exercícios, sete maiores linhas; eliminação entre áreas fica à parte (negativa). */
function serieSeg(h) {
  return (Array.isArray(h) ? h : []).filter((x) => x?.date && Array.isArray(x.segments)).sort((a, b) => b.date - a.date).slice(0, 5).map((x) => {
    const l = x.segments.filter((q) => Number.isFinite(q?.value) && q.value).map((q) => [PT[norm(q.label)] || String(q.label).slice(0, 48), Math.round(q.value / 1e6)]).filter((q) => q[1]).sort((a, b) => b[1] - a[1]);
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
    await passo('FCA ' + a, async () => { const z = await L.baixarZip(DOC + '/FCA/DADOS/fca_cia_aberta_' + a + '.zip'); geral(z.ler('fca_cia_aberta_geral_' + a + '.csv', 'windows-1252'), em); papeis(z.ler('fca_cia_aberta_valor_mobiliario_' + a + '.csv', 'windows-1252'), em); });
    await passo('FRE ' + a, async () => {
      const z = await L.baixarZip(DOC + '/FRE/DADOS/fre_cia_aberta_' + a + '.zip'), t = (n) => z.ler('fre_cia_aberta_' + n + '_' + a + '.csv', 'windows-1252');
      await passo('FRE funcionários ' + a, async () => funcionarios(t('empregado_posicao_faixa_etaria'), em));
      await passo('FRE acionistas ' + a, async () => donosSaida(donos(t('posicao_acionaria'), em), em));
      await passo('FRE investidores ' + a, async () => investidores(t('distribuicao_capital'), em));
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
  const n = (k) => Object.values(out).filter((x) => x[k]).length, resumo = { empresas: Object.keys(out).length, fundacao: n('fund'), nivel: n('nivel'), funcionarios: n('func'), acionistas: n('don'), proventos: Object.keys(prov).length, b3_responderam: ok, receita_negocio: Object.values(seg).filter((x) => x.n).length, receita_regiao: Object.values(seg).filter((x) => x.r).length };
  console.log(JSON.stringify(resumo), adv.join(' | '));
  if (resumo.empresas < 200 || resumo.nivel < 150) throw Error('Cadastro incompleto: ' + JSON.stringify(resumo) + ' · ' + adv.join(' | '));
  const cab = { versao: 1754, gerado_em: agora.toISOString() }, tk = Object.fromEntries(Object.entries(tickers).filter(([, c]) => out[c] || prov[c]));
  fs.writeFileSync(path.join(DADOS, 'cadastro-br.json'), JSON.stringify({ ...cab, fonte: 'CVM · FCA e FRE', campos: { fund: 'fundação', b3: 'início na bolsa', nivel: 'segmento de listagem', ctl: 'controle', func: 'funcionários (FRE)', pf: 'investidores pessoa física', don: 'acionistas: n nome, on/pn/t % das ordinárias, preferenciais e do total, c controlador' }, resumo, advertencias: adv, tickers: tk, empresas: out }) + '\n');
  if (Object.keys(seg).length) fs.writeFileSync(path.join(DADOS, 'receita-segmentos-br.json'), JSON.stringify({ ...cab, fonte: 'TradingView (notas explicativas dos balanços anuais)', formato: 'n negócio, r região: [[ano, [[nome, R$ milhões], …]], …]', tickers: tk, empresas: seg }) + '\n');
  fs.writeFileSync(path.join(DADOS, 'proventos-historico-br.json'), JSON.stringify({ ...cab, fonte: 'B3 · Empresas Listadas', formato: '[data com, tipo (D dividendo, J juros sobre capital, R rendimento, O outro), classe, R$ por ação]', tickers: tk, empresas: prov }) + '\n');
}
if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { novas, nivel, papeis, geral, funcionarios, donos, donosSaida, provento, serieSeg };
