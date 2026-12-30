// v836 — Gera cloudflare/diario-noticias/macro-gerado.mjs a partir de supabase/functions/macro (fonte única):
// remove os tipos, troca o Deno.serve por um despachante sem login (dados públicos) e exporta.
const fs = require('fs'), path = require('path'), { stripTypeScriptTypes } = require('module');
const raiz = path.join(__dirname, '..'), dir = path.join(raiz, 'supabase/functions/macro');
let saz = stripTypeScriptTypes(fs.readFileSync(path.join(dir, 'sazonal-us.ts'), 'utf8'));
let src = fs.readFileSync(path.join(dir, 'index.ts'), 'utf8');
src = src.replace(/^import \{ sazonalidadeUs \} from "\.\/sazonal-us\.ts";\n/m, '');
const i = src.indexOf('Deno.serve(');
if (i < 0) throw new Error('Deno.serve não encontrado em macro/index.ts');
let corpo = stripTypeScriptTypes(src.slice(0, i));
corpo = corpo.replace(/Deno\.env\.get\(/g, '((_k) => undefined)(');
saz = saz.replace(/^export /gm, '');
const desp = `
export const MACRO_MODOS = { painel: () => painel(), balancos: () => balancos(7), ranking: () => ranking(), sazonal_us: () => sazonalidadeUs(), sazonal: () => sazonalidade(), fluxo: () => fluxo(), setores: () => setores() };
/** Mesmo contrato da função macro do Supabase; devolve {status, body}. */
export async function macroResponder(c = {}) {
  try {
    const f = MACRO_MODOS[c.modo];
    if (f) return { status: 200, body: await f() };
    if (c.modo === 'cotacoes') return { status: 200, body: await cotacoes(String(c.aba || 'fut')) };
    if (c.modo === 'agenda') return { status: 200, body: await agenda(Math.max(0, Math.min(1, Math.trunc(+c.semana || 0)))) };
    if (c.modo) return { status: 400, body: { error: 'modo_nao_suportado' } };
    const [m, b] = await Promise.allSettled([mercados(), brasil()]);
    return { status: 200, body: { mercados: m.status === 'fulfilled' ? m.value : null, brasil: b.status === 'fulfilled' ? b.value : null, erros: [m, b].filter((x) => x.status === 'rejected').map((x) => String(x.reason?.message || x.reason)) } };
  } catch (e) { return { status: 502, body: { error: String(e?.message || e) } }; }
}
`;
corpo = (s=>s.replace('const r = await fetch(`https://scanner.tradingview.com/${mercado}/scan`, {','const r = await scanMercadoV954(fetch, `https://scanner.tradingview.com/${mercado}/scan`, {').replace('out[x.s] = { simboloFonte:x.s,','out[x.s] = { ...cotacaoMetaV954(x,TV_COLS), simboloFonte:x.simboloFonte||x.s,').replace(/baseVariacao:\(t\s*\)\.baseVariacao\}\);/,'baseVariacao:t.baseVariacao,quoteStatus:t.quoteStatus,priceAt:t.priceAt});').replace('if (!juro && it.d1 != null',"if(a.s==='BZ=F'){it.spark=[];it.m1=t?.m1??null;}\n  if (!juro && it.d1 != null"))(corpo);
// v1029: a fonte legada permanece intacta; o contrato público da borda usa FEF2.
corpo=corpo.replace("'TIO=F': ['SGX:FEF1!', 'COMEX:TIO1!']","'TIO=F': ['SGX:FEF2!']").replace("{ s: 'SGX:FEF1!', n: 'Minério de ferro (Singapura)'","{ s: 'SGX:FEF2!', n: 'Minério de ferro (SGX FEF2!)'");
// v1153: completa bolsas da Ásia (Kospi, Taiex e Shenzhen) exclusivamente na borda Cloudflare (zero Supabase).
corpo=corpo
 .replace("{ s: '000001.SS', n: 'Xangai' }]", "{ s: '000001.SS', n: 'Xangai' }, { s: '399001.SZ', n: 'Shenzhen' }, { s: '^KS11', n: 'Kospi' }, { s: '^TWII', n: 'Taiex' }]")
 .replace("'000001.SS': ['SSE:000001'],", "'000001.SS': ['SSE:000001'], '399001.SZ': ['SZSE:399001'], '^KS11': ['KRX:KOSPI'], '^TWII': ['TWSE:TAIEX'],");
// v1167: a consulta pública ENET foi descontinuada em 06/07/2026. Só altera a borda.
corpo=corpo.replace("const RAD = 'https://www.rad.cvm.gov.br/ENET/';","const RAD = 'https://www.rad.cvm.gov.br/ENETWeb/';")
 .replace("const L = radLinhas((await r.json())?.d?.dados || '');\n  if (!L.length) throw new Error('CVM sem documentos');\n  return L;","const dados = (await r.json())?.d?.dados;\n  if (typeof dados !== 'string') throw new Error('CVM resposta incompatível');\n  const L = radLinhas(dados);\n  if (dados.trim() && !L.length) throw new Error('CVM resposta sem documentos reconhecíveis');\n  return L;");
// v1168 — adapta o contrato real do ENET e sua réplica pública na B3.
for (const [antes,depois] of [["const pr = /OpenDownloadDocumentos\\(\\s*'(\\d+)'\\s*,\\s*'(\\d+)'\\s*,\\s*'(\\d+)'\\s*,\\s*'([^']+)'\\s*\\)/.exec(c[10] || '');","const pr = /OpenDownloadDocumentos\\(\\s*'(\\d+)'\\s*,\\s*'(\\d+)'\\s*,\\s*'([A-Za-z0-9-]+)'\\s*,\\s*'([^']+)'\\s*\\)/.exec(c[10] || '');"],["async function radBusca(periodo        , de = '', ate = '')                    {\n  let cookie = '';\n  try { const g = await fetch(RAD + 'frmConsultaExternaCVM.aspx', { headers: { 'User-Agent': BAL_UA }, signal: AbortSignal.timeout(8_000) }); cookie = (g.headers.get('set-cookie') || '').split(/,(?=[^ ;]+=)/).map((c) => c.split(';')[0]).join('; '); await g.text().catch(() => ''); } catch { /* segue sem cookie */ }\n  const body = { dataDe: de, dataAte: ate, empresa: '', setorAtividade: '-1', categoriaEmissor: '-1', situacaoEmissor: 'A', tipoParticipante: '1', dataReferencia: '', categoria: '', periodo, horaIni: '', horaFim: '', palavraChave: '', ultimaDtRef: 'false', tipoEmpresa: '2', token: '', versaoCaptcha: 'V3' };\n  const r = await fetch(RAD + 'frmConsultaExternaCVM.aspx/ListarDocumentos', { method: 'POST', signal: AbortSignal.timeout(15_000),\n    headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Requested-With': 'XMLHttpRequest', 'User-Agent': BAL_UA, Origin: 'https://www.rad.cvm.gov.br', Referer: RAD + 'frmConsultaExternaCVM.aspx', ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body) });\n  if (!r.ok) throw new Error('CVM ' + r.status);\n  const dados = (await r.json())?.d?.dados;\n  if (typeof dados !== 'string') throw new Error('CVM resposta incompatível');\n  const L = radLinhas(dados);\n  if (dados.trim() && !L.length) throw new Error('CVM resposta sem documentos reconhecíveis');\n  return L;\n}\n","async function radBusca(periodo, de = '', ate = '') {\n  // A consulta oficial espelhada na B3 tem o mesmo contrato e foi validada por POST real.\n  const bases = ['https://enet.b3.com.br/ENETweb/', RAD];\n  const erros = [];\n  const body = { dataDe: de, dataAte: ate, empresa: '', setorAtividade: '-1', categoriaEmissor: '-1', situacaoEmissor: 'A', tipoParticipante: '1', dataReferencia: '', categoria: '', periodo, horaIni: '', horaFim: '', palavraChave: '', ultimaDtRef: 'false', tipoEmpresa: '2', token: '', versaoCaptcha: 'V3' };\n  for (const base of bases) {\n    try {\n      const url = base + 'frmConsultaExternaCVM.aspx';\n      const g = await fetch(url, { headers: { 'User-Agent': BAL_UA }, signal: AbortSignal.timeout(6000) });\n      if (!g.ok) throw Error('HTTP ' + g.status);\n      const cookie = (g.headers.get('set-cookie') || '').split(/,(?=[^ ;]+=)/).map(c => c.split(';')[0]).join('; ');\n      await g.text().catch(() => '');\n      const r = await fetch(url + '/ListarDocumentos', { method: 'POST', signal: AbortSignal.timeout(9000),\n        headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Requested-With': 'XMLHttpRequest', 'User-Agent': BAL_UA, Origin: new URL(base).origin, Referer: url, ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body) });\n      if (!r.ok) throw Error('HTTP ' + r.status);\n      const d = (await r.json())?.d;\n      if (d?.temErro || d?.expirouSessao || typeof d?.dados !== 'string') throw Error('resposta incompatível');\n      const L = radLinhas(d.dados);\n      if (d.dados.trim() && !L.length) throw Error('documentos não reconhecidos');\n      return L.map(doc => ({ ...doc, radBase: base }));\n    } catch(e) { erros.push(new URL(base).hostname + ': ' + String(e.message || e).slice(0,70)); }\n  }\n  throw Error('CVM/B3 ' + erros.join(' | '));\n}\n"],["if (d.seq && d.protocolo && /^IPE$/i.test(d.desc || '')) return `${RAD}frmDownloadDocumento.aspx?Tela=ext&numSequencia=${d.seq}&numVersao=${d.ver || '1'}&numProtocolo=${d.protocolo}&descTipo=IPE&CodigoInstituicao=1`;","const base = d.radBase === 'https://enet.b3.com.br/ENETweb/' ? d.radBase : RAD;\n  if (d.seq && d.protocolo && /^IPE$/i.test(d.desc || '')) return `${base}frmDownloadDocumento.aspx?Tela=ext&numSequencia=${d.seq}&numVersao=${d.ver || '1'}&numProtocolo=${encodeURIComponent(d.protocolo)}&descTipo=IPE&CodigoInstituicao=1`;"],["if (d.seq && /^(ITR|DFP)$/i.test(d.desc || d.cat || '')) return `${RAD}frmGerenciaPaginaFRE.aspx?NumeroSequencialDocumento=${d.seq}&CodigoTipoInstituicao=1`;","if (d.seq && /^(ITR|DFP)\\b/i.test(d.desc || d.cat || '')) return `${base}frmGerenciaPaginaFRE.aspx?NumeroSequencialDocumento=${d.seq}&CodigoTipoInstituicao=1`;"],["return d.protocolo ? RAD + 'frmExibirArquivoIPEExterno.aspx?NumeroProtocoloEntrega=' + d.protocolo : '';","return d.protocolo ? base + 'frmExibirArquivoIPEExterno.aspx?NumeroProtocoloEntrega=' + encodeURIComponent(d.protocolo) : '';"],["/^(ITR|DFP)$/i.test(d.cat)","/^(ITR|DFP)\\b/i.test(d.cat)"],["const docs = [...ok(r1), ...ok(r2)].filter((d, i, a) => a.findIndex((e) => e.protocolo && e.protocolo === d.protocolo) === i);","const docKey = d => d.protocolo || [d.cvm,d.empresa,d.cat,d.ref,d.entrega,d.versao,d.assunto].join('|');\n  const docs = [...new Map([...ok(r1), ...ok(r2)].map(d => [docKey(d),d])).values()];"]]) {
  if (!corpo.includes(antes)) throw Error('Contrato RAD mudou: '+antes.slice(0,80));
  corpo=corpo.replace(antes,()=>depois);
}
// v1457: o Banco Central costuma recusar o Worker (SGS 432 vazio) e o Copom da Sazonalidade sumia.
// Só na borda: sem a série diária, usa as decisões oficiais do Copom já guardadas no app (2014 em diante).
{
  const antes = "    copom: selic.length ? szCopom(ativos, ib, selic, hoje) : null,\n    fontes: 'Ibovespa e ações: Yahoo Finance (fechamento ajustado); dólar: PTAX venda e Selic meta: Banco Central (SGS 1 e 432).";
  if (!corpo.includes(antes)) throw Error('Contrato da Sazonalidade mudou (copom/fontes)');
  // v1805: sem PTAX, o dólar vem do Yahoo (BRL=X) e a fonte diz isso.
  corpo = corpo.replace(antes, "    copom: selic.length ? szCopom(ativos, ib, selic, hoje) : szCopom(ativos, ib, serieSelicDasDecisoes(), hoje),\n    fontes: 'Ibovespa e ações: Yahoo Finance (fechamento ajustado); dólar: ' + (dolarNome === 'Dólar (PTAX)' ? 'PTAX venda' : 'à vista no Yahoo Finance (BRL=X, desde dez/2003, porque a PTAX não respondeu)') + ' e Selic meta: Banco Central (SGS 1 e 432; " + "quando o SGS não responde, decisões oficiais do Copom guardadas no app, de 2014 em diante).");
}
// v1593: expande Se.us (+60 grandes ações S&P 100 / Nasdaq 100) exclusivamente na borda Cloudflare.
{
  const antesUs = "U('NYSE', 'SNOW', 'Snowflake'),";
  if (!corpo.includes(antesUs)) throw Error('Contrato Se.us mudou (SNOW)');
  corpo = corpo.replace(antesUs, "U('NYSE', 'SNOW', 'Snowflake'), U('NASDAQ', 'ADBE', 'Adobe'), U('NASDAQ', 'CSCO', 'Cisco'), U('NYSE', 'IBM', 'IBM'), U('NASDAQ', 'TXN', 'Texas Instruments'), U('NASDAQ', 'AMAT', 'Applied Materials'), U('NASDAQ', 'LRCX', 'Lam Research'), U('NASDAQ', 'KLAC', 'KLA Corp'), U('NASDAQ', 'SNPS', 'Synopsys'), U('NASDAQ', 'CDNS', 'Cadence'), U('NASDAQ', 'PANW', 'Palo Alto Networks'), U('NASDAQ', 'CRWD', 'CrowdStrike'), U('NYSE', 'NOW', 'ServiceNow'), U('NASDAQ', 'INTU', 'Intuit'), U('NASDAQ', 'MRVL', 'Marvell'), U('NYSE', 'ANET', 'Arista Networks'), U('NASDAQ', 'SMCI', 'Super Micro'), U('NASDAQ', 'APP', 'AppLovin'), U('NASDAQ', 'MSTR', 'Strategy (MicroStrategy)'), U('NYSE', 'DELL', 'Dell Technologies'), U('NYSE', 'SAP', 'SAP'), U('NYSE', 'SONY', 'Sony'), U('NYSE', 'RBLX', 'Roblox'), U('NYSE', 'GS', 'Goldman Sachs'), U('NYSE', 'WFC', 'Wells Fargo'), U('NYSE', 'AXP', 'American Express'), U('NYSE', 'BLK', 'BlackRock'), U('NYSE', 'SCHW', 'Charles Schwab'), U('NYSE', 'SPGI', 'S&P Global'), U('NYSE', 'MCO', 'Moody\\'s'), U('NASDAQ', 'SOFI', 'SoFi'), U('NASDAQ', 'HOOD', 'Robinhood'), U('NYSE', 'ICE', 'ICE'), U('NYSE', 'ABBV', 'AbbVie'), U('NYSE', 'MRK', 'Merck'), U('NYSE', 'PFE', 'Pfizer'), U('NYSE', 'TMO', 'Thermo Fisher'), U('NYSE', 'ABT', 'Abbott'), U('NYSE', 'DHR', 'Danaher'), U('NASDAQ', 'ISRG', 'Intuitive Surgical'), U('NASDAQ', 'AMGN', 'Amgen'), U('NYSE', 'NVO', 'Novo Nordisk'), U('NYSE', 'MCD', 'McDonald\\'s'), U('NASDAQ', 'SBUX', 'Starbucks'), U('NYSE', 'LOW', 'Lowe\\'s'), U('NYSE', 'TGT', 'Target'), U('NYSE', 'TJX', 'TJX Companies'), U('NYSE', 'CMG', 'Chipotle'), U('NASDAQ', 'BKNG', 'Booking Holdings'), U('NASDAQ', 'MAR', 'Marriott'), U('NYSE', 'F', 'Ford'), U('NYSE', 'GM', 'General Motors'), U('NYSE', 'CAT', 'Caterpillar'), U('NYSE', 'DE', 'Deere'), U('NYSE', 'GE', 'GE Aerospace'), U('NYSE', 'LMT', 'Lockheed Martin'), U('NYSE', 'RTX', 'RTX Corp'), U('NYSE', 'UPS', 'UPS'), U('NYSE', 'COP', 'ConocoPhillips'), U('NYSE', 'FCX', 'Freeport-McMoRan'), U('NYSE', 'T', 'AT&T'),");
}
// v1617/v1620: atualiza tickers B3 migrados (2025/2026) exclusivamente na borda Cloudflare.
for (const [antesBr, depoisBr] of [
  ["B('ELET3', 'Eletrobras ON'), B('ELET6', 'Eletrobras PNB')", "B('AXIA3', 'Axia Energia ON'), B('AURE3', 'Auren Energia')"],
  ["B('EMBR3', 'Embraer')", "B('EMBJ3', 'Embraer')"],
  ["B('CPLE6', 'Copel PNB')", "B('CPLE3', 'Copel ON')"],
  ["B('JBSS3', 'JBS')", "B('JBSS32', 'JBS (BDR)')"],
  ["B('BRFS3', 'BRF')", "B('MBRF3', 'MBRF Global Foods'), B('NATU3', 'Natura'), B('MOTV3', 'Motiva'), B('SMFT3', 'Smart Fit')"],
  ["tks: ['CMIG4', 'ELET3', 'AXIA3', 'EGIE3', 'TAEE11']", "tks: ['CMIG4', 'AXIA3', 'EGIE3', 'TAEE11']"],
]) {
  if (!corpo.includes(antesBr)) throw Error('Contrato ABAS.br/SZ_SETORES mudou: ' + antesBr);
  corpo = corpo.replace(antesBr, () => depoisBr);
}
const out = "import {scanMercadoV954,cotacaoMetaV954} from './cotacoes-v954.mjs';\nimport {serieSelicDasDecisoes} from './copom-decisoes-v1457.mjs';\n" + '/* GERADO por scripts/gerar-worker-macro.cjs a partir de supabase/functions/macro — não edite aqui. */\n' + saz + '\n' + corpo + desp;
fs.writeFileSync(path.join(raiz, 'cloudflare/diario-noticias/macro-gerado.mjs'), out);
console.log('macro-gerado.mjs', out.length, 'bytes');
// v1501: o ewz-gerado.mjs (usado só pelo ewz.mjs antigo, que o Worker publicado não carrega) deixou de ser gerado.
