'use strict';
// v1699 — 12 meses oficiais de cada companhia da B3, direto da CVM, para o Fiscal dos Dados. Sem Supabase.
// Roda no GitHub Actions e grava dados-publicos/cvm-12m.json.
// Regra única:
//  · Fluxo (receita, EBIT, lucro, caixa das operações, investimento, D&A) = último exercício fechado (DFP)
//    + acumulado do exercício atual (ITR) − mesmo período do exercício anterior (coluna comparativa do MESMO ITR).
//    DFP mais nova que o ITR vale sozinha. Exercício fora do ano civil (safra) segue a mesma conta pelas datas.
//  · Saldo (patrimônio, caixa, dívida, ativo) = último balanço entregue, na versão mais recente (reapresentação).
//  · Lucro e patrimônio do controlador (3.11.01 e patrimônio − não controladores) vão à parte: P/L, P/VP e ROE usam
//    esses, porque a ação não dá direito à fatia dos sócios das controladas.
//  · reap = quanto o comparativo do ITR novo difere do que a própria companhia tinha entregue um ano antes.
// O que a fonte não traz fica fora; nada é estimado.
const fs = require('node:fs');
const path = require('node:path');
const { linhas, numero, membro } = require('./cvm-historico.cjs');

const DADOS = path.resolve(__dirname, '..', 'dados-publicos');
const SAIDA = path.resolve(process.env.CVM12M_SAIDA || path.join(DADOS, 'cvm-12m.json'));
const BASE = 'https://dados.cvm.gov.br/dados/CIA_ABERTA/DOC';
const cnpj = (x) => String(x || '').replace(/\D/g, '');
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const ordem = (r) => norm(r.ORDEM_EXERC);
const escala = (r) => (String(r.ESCALA_MOEDA || '').toUpperCase() === 'MIL' ? 1000 : 1);
const dia = (d) => Date.parse(d + 'T00:00:00Z') / 864e5;
const FLUXOS = ['rec', 'ebit', 'luc', 'lucc', 'fco', 'capex', 'da', 'cpv', 'ir', 'fci', 'fcn']; // v1754: custo, imposto, caixa de investimento e de financiamento
/* v1700 — o que sai do caixa livre antes de chegar ao acionista: juros e arrendamentos pagos no financiamento (não estão
 * no caixa das operações), dividendos, recompras, e compra e venda de empresas e ativos (fora do caixa livre).
 * jurop = juros já descontados dentro do caixa das operações. jmix = juros na mesma linha do principal: não dá para separar. */
// jurad = juros de dívida somados de volta ao lucro no caixa das operações: despesa do período, sem saída de caixa ali.
const DESTINO = ['jurf', 'jurop', 'jurad', 'arrop', 'jmix', 'arr', 'dvd', 'rcp', 'aq', 'vd'];

/** Documento mais novo de cada companhia (maior data; na mesma data, maior versão). */
function ultimosDocs(indice, saida = new Map(), form = 'ITR', arquivo = '') {
  for (const r of linhas(indice)) {
    const c = cnpj(r.CNPJ_CIA); if (c.length !== 14) continue;
    const v = Number(r.VERSAO) || 0, at = saida.get(c);
    if (!at || r.DT_REFER > at.ref || (r.DT_REFER === at.ref && v > at.versao)) saida.set(c, { ref: r.DT_REFER, versao: v, form, arquivo, receb: String(r.DT_RECEB || '').slice(0, 10), link: String(r.LINK_DOC || '').trim() });
  }
  return saida;
}
const doDoc = (r, docs, arquivo) => { const d = docs.get(cnpj(r.CNPJ_CIA)); return d && d.arquivo === arquivo && r.DT_REFER === d.ref && Number(r.VERSAO) === d.versao ? d : null; };

/* Mudou a leitura do balanço? Suba: a trava de mudança brusca aceita a diferença uma vez. */
const COLETA = 1758;
const RE_DA = /deprecia|exaust|amortiza/, RE_DA_NAO = /emprestim|financiament|debentur|capta|transac|juros|premio|desconto|valor presente|agio|desagio|bonus|custo|tribut|imposto|arrendamento financeiro a pagar/;
function contaDre(r) {
  const cd = r.CD_CONTA, ds = norm(r.DS_CONTA);
  if (cd === '3.01') return 'rec';
  if (cd === '3.02' && /^custo/.test(ds)) return 'cpv';
  if (cd === '3.08' && /^imposto de renda/.test(ds)) return 'ir';
  if (cd === '3.05' && /^resultado antes do resultado financeiro/.test(ds)) return 'ebit';
  if (cd === '3.09' && /^resultado liquido das operacoes continuadas/.test(ds)) return 'cont';
  if (cd === '3.10' && /operacoes descontinuadas/.test(ds)) return 'desc';
  if (cd === '3.11') return 'luc';
  if (/^3\.\d{2}\.\d{2}$/.test(cd) && /^atribuido a? ?(os )?socios da empresa controladora/.test(ds)) return 'lucc';
  if (/^3\.\d{2}\.\d{2}$/.test(cd) && /^atribuido a? ?(os )?socios nao controladores/.test(ds)) return 'lucm';
  if (/^3\.\d{2}$/.test(cd) && /^lucro.{0,25}(liquido|prejuizo).{0,40}periodo/.test(ds)) return 'luc2';
  return null;
}
const linhasDfc = new Map(), VER = new Set(String(process.env.CVM12M_DFC || '').split(',').filter(Boolean));
function contaDfc(r) {
  if (VER.has(cnpj(r.CNPJ_CIA))) { const c = cnpj(r.CNPJ_CIA); linhasDfc.set(c, [...(linhasDfc.get(c) || []), [r.DT_REFER, r.ORDEM_EXERC.slice(0, 3), r.CD_CONTA, r.DS_CONTA, r.VL_CONTA].join('|')]); }
  const cd = r.CD_CONTA, ds = norm(r.DS_CONTA);
  if (cd === '6.01') return 'fco';
  if (cd === '6.02') return 'fci';
  if (cd === '6.03') return 'fcn';
  if (/^6\.02\.\d/.test(cd) && /aquisi|compra|adic/.test(ds) && /imobilizad|intangive/.test(ds) && !/venda|alienac|baixa/.test(ds)) return 'capex';
  // Parte das companhias escreve só "Imobilizado" ou "Aplicações no intangível": vale quando é saída de caixa.
  if (/^6\.02\.\d/.test(cd) && /imobil[i]?zad|intangive|ativos? de contrato/.test(ds) && !/venda|alienac|baixa|receb|reducao|resgate|fornecedor|financiament|controlada|variacao cambial/.test(ds) && numero(r.VL_CONTA) < 0) return 'capex';
  if (/^6\.01\.01\.\d/.test(cd) && RE_DA.test(ds) && !RE_DA_NAO.test(ds)) return 'da';
  const destino = contaDestino(cd, ds); if (destino) return destino;
  if (/^6\.02\.\d/.test(cd)) semCapex.set(cnpj(r.CNPJ_CIA), [...(semCapex.get(cnpj(r.CNPJ_CIA)) || []), ds.slice(0, 60)]);
  return null;
}
/** Uso do caixa, pelo nome da linha. Linha que não diz claramente o que é fica de fora. */
function contaDestino(cd, ds) {
  const pago = /pag[oa]|pagament|amortiza|liquida/.test(ds);
  if (/^6\.01\.01\.\d/.test(cd) && !pago && /^(despesas? (com|de) )?(juros|encargos financeiros)\b/.test(ds) && !/receita|rendiment|recebid|aplicac|capital proprio|variac|swap|atualizac|a receber/.test(ds)) return 'jurad';
  if (/^6\.01\.\d/.test(cd) && /^(pagamentos? |amortizac\w+ )(de |dos? )?(principal (de |do )?)?(passivos? de |obrigac\w+ (de|com) )?arrendament|arrendamentos? pagos?/.test(ds)) return 'arrop';
  if (/^6\.01\.\d/.test(cd)) return pago && /juros|encargos financeiros/.test(ds) && !/capital proprio|recebid|provis|alterac|nao pag/.test(ds) ? 'jurop' : null;
  if (/^6\.02\.\d/.test(cd)) {
    if (/venda|alienac|desinvest/.test(ds) && !/aplicac|titulos|valores mobiliarios|aquisi/.test(ds)) return 'vd';
    if (/aquisi|compra|combinac/.test(ds) && /participac|controlad|empresa|negocio|campo|bloco|coligad|investiment|ativos? de oleo|por aquisic/.test(ds) && !/caixa adquirid|incorporad|titulos|valores mobiliarios/.test(ds)) return 'aq';
    return null;
  }
  if (!/^6\.03\.\d/.test(cd) || /captac|ingress|emiss|recebid|recebiment/.test(ds)) return null;
  if (/arrendament|direito de uso|leasing/.test(ds)) return 'arr';
  if (/dividend|juros sobre (o )?capital|jcp/.test(ds)) return 'dvd';
  if (/recompra|tesouraria|acoes proprias/.test(ds)) return 'rcp';
  if (/juros|encargos/.test(ds)) return /\bprincipal e |\be (de |dos )?(juros|encargos)|\bjuros e (de )?(principal|amortiza)/.test(ds) ? 'jmix' : 'jurf';
  return null;
}
const semCapex = new Map();
/** Fluxos acumulados do documento: atual e comparativo, cada um com início e fim. saida: Map cnpj → {g, atual, anterior} */
function fluxos(texto, docs, arquivo, grupo, qual, saida) {
  const somas = new Map();
  for (const r of linhas(texto)) {
    if (!doDoc(r, docs, arquivo)) continue;
    const k = qual(r); if (!k) continue;
    const n = numero(r.VL_CONTA); if (n == null) continue;
    const quem = ordem(r) === 'ultimo' ? 'atual' : ordem(r) === 'penultimo' ? 'anterior' : null; if (!quem) continue;
    const c = cnpj(r.CNPJ_CIA), cur = saida.get(c); if (cur && cur.g !== grupo) continue;
    const e = cur || { g: grupo, atual: {}, anterior: {} }; saida.set(c, e);
    const p = e[quem], ini = r.DT_INI_EXERC, fim = r.DT_FIM_EXERC;
    if (!ini || !fim) continue;
    // O ITR traz o trimestre e o acumulado: vale o período mais longo.
    const kk = c + quem + k, s = somas.get(kk);
    if (!p.ini || ini < p.ini) { p.ini = ini; p.fim = fim; }
    if (!s || ini < s.ini) somas.set(kk, { ini, fim, k, p, ls: [{ cd: r.CD_CONTA, x: n * escala(r) }] });
    else if (ini === s.ini) s.ls.push({ cd: r.CD_CONTA, x: n * escala(r) });
  }
  for (const s of somas.values()) {
    if (s.ini !== s.p.ini) continue;
    (s.p.ct = s.p.ct || {})[s.k] = [...new Set(s.ls.map((a) => a.cd))].join('+');
    if (DESTINO.includes(s.k)) { const f = s.ls.filter((a) => !s.ls.some((b) => b !== a && b.cd.startsWith(a.cd + '.'))), t = f.reduce((x, a) => x + a.x, 0); s.p[s.k] = s.k === 'vd' || s.k === 'jurad' ? t : -t; s.p.ct[s.k] = [...new Set(f.map((a) => a.cd))].join('+'); continue; }
    if (s.k === 'capex' || s.k === 'da') { const f = s.ls.filter((a) => !s.ls.some((b) => b !== a && b.cd.startsWith(a.cd + '.'))); s.p[s.k] = f.reduce((t, a) => t + Math.abs(a.x), 0); s.p.ct[s.k] = [...new Set(f.map((a) => a.cd))].join('+'); } else {
      // v1701: banco abre o lucro do controlador duas vezes (3.09.01 zerado e 3.11.01 preenchido): vale a linha com valor.
      const u = /^luc[cm]$/.test(s.k) ? s.ls.filter((a) => a.x !== 0).at(-1) || s.ls[0] : s.ls[0]; s.p[s.k] = u.x; s.p.ct[s.k] = u.cd;
    }
  }
}
/** O caixa das operações fecha com as próprias linhas? Só então dá para dizer que não há juro pago escondido nele.
 *  Devolve cnpj → true/false, valendo para todos os períodos do documento. */
function fechamentoFco(texto, docs, arquivo, saida = new Map()) {
  const P = new Map();
  for (const r of linhas(texto)) {
    if (!/^6\.01(\.|$)/.test(r.CD_CONTA) || !doDoc(r, docs, arquivo)) continue;
    const n = numero(r.VL_CONTA); if (n == null) continue;
    const k = [cnpj(r.CNPJ_CIA), ordem(r), r.DT_INI_EXERC, r.DT_FIM_EXERC].join('|'); if (!P.has(k)) P.set(k, new Map()); P.get(k).set(r.CD_CONTA, n);
  }
  for (const [k, m] of P) {
    const c = k.split('|')[0]; let ok = m.has('6.01');
    for (const [pai, v] of m) { const f = [...m].filter(([q]) => q.startsWith(pai + '.') && q.split('.').length === pai.split('.').length + 1); if (f.length ? Math.abs(f.reduce((t, [, x]) => t + x, 0) - v) > 2 : pai === '6.01') ok = false; }
    saida.set(c, (saida.get(c) ?? true) && ok);
  }
  return saida;
}
/* v1703: quem zera a linha padrão de empréstimos e põe a dívida em outra (Allos: debêntures e CRI). Só vale quando a padrão é zero. */
const RE_DIV = /emprestimo|financiament|debentur|notas? (comercia|promissoria)|nota comercial|certificados? de recebiveis|titulos? de divida|\bcri\b|\bbonds?\b/, RE_NDIV = /arrendamento|relacionad|controlad|coligad|a receber|impost|tribut|derivativ|fiscal|consorcio/;
/** Dívida de um balanço: linha padrão; se zerada, as outras linhas de dívida (só a de cima, sem somar pai e filho); pagou juro sem achar dívida = vazio. */
function dividaDe(s, juros = 0) {
  if (!(s && s.div === 0)) return s?.div ?? null; const l = Object.keys(s.dx || {}).filter((c) => s.dx[c] > 0), top = l.filter((c) => !l.some((p) => p !== c && c.startsWith(p + '.'))), v = top.reduce((t, c) => t + s.dx[c], 0);
  if (v > 0) { s.cs = { ...s.cs, div: top.join('+') }; return v; } return juros > (s.at || 0) * 0.005 ? null : 0;
}
/** Saldos do último balanço. */
function saldos(texto, docs, arquivo, grupo, saida) {
  for (const r of linhas(texto)) {
    if (!doDoc(r, docs, arquivo) || ordem(r) !== 'ultimo') continue;
    const c = cnpj(r.CNPJ_CIA), cur = saida.get(c); if (cur && cur.g !== grupo) continue;
    const cd = r.CD_CONTA, ds = norm(r.DS_CONTA), n = numero(r.VL_CONTA); if (n == null) continue;
    const e = cur || { g: grupo }; const x = n * escala(r);
    const anota = (k) => { const t = (e.cs = e.cs || {}); t[k] = t[k] ? t[k] + '+' + cd : cd; };
    if (cd === '1') { e.at = x; anota('at'); }
    else if (cd === '1.01' && /^ativo circulante/.test(ds)) { e.ac = x; anota('ac'); }
    else if (cd === '2.01' && /^passivo circulante/.test(ds)) { e.pc = x; anota('pc'); }
    else if (cd === '2.02' && /^passivo nao circulante/.test(ds)) { e.pnc = x; anota('pnc'); }
    else if (cd === '1.01.01' || cd === '1.01.02') { e.cx = (e.cx || 0) + x; anota('cx'); }
    else if ((cd === '2.01.04' || cd === '2.02.01') && /emprestimo/.test(ds)) { e.div = (e.div || 0) + x; anota('div'); }
    else if (/^2\.0[12]\./.test(cd) && !/^2\.0(1\.04|2\.01)/.test(cd) && RE_DIV.test(ds) && !RE_NDIV.test(ds)) (e.dx = e.dx || {})[cd] = x;
    else if (/^2\.\d{2}$/.test(cd) && /^patrimonio liquido/.test(ds)) { e.pl = x; anota('pl'); }
    else if (/^2\.\d{2}\.\d{2}$/.test(cd) && /^(participacao dos acionistas nao controladores|patrimonio liquido atribuido aos nao controladores)/.test(ds)) e.plm = x;
    else continue;
    saida.set(c, e);
  }
}
/** Lucro do controlador só vale se, somado ao dos não controladores, fecha com o lucro total do mesmo documento
 *  (há companhia que entrega a abertura zerada em um dos documentos). */
const fecha = (x) => {
  if (!x) return x;
  for (const p of [x.atual, x.anterior]) {
    if (p.luc == null && p.luc2 != null) p.luc = p.luc2; delete p.luc2;
    // Há quem publique a fatia dos não controladores com o sinal trocado: fecha do mesmo jeito.
    if (p.lucc != null && p.lucm < 0 && p.luc != null && Math.abs(p.lucc - p.lucm - p.luc) <= Math.max(2000, Math.abs(p.luc) * 0.001)) p.lucm = -p.lucm;
    // v1704: controlador zerado com a fatia dos sócios preenchida (Grupo Mateus): o controlador é o total menos os sócios.
    if (p.lucc === 0 && p.lucm && p.luc && Math.abs(p.lucm) < Math.abs(p.luc) * 0.2) { p.lucc = p.luc - p.lucm; if (p.ct) p.ct.lucc = '3.11+3.11.02'; }
    const dif = p.lucc != null && p.luc != null ? Math.abs(p.lucc + (p.lucm || 0) - p.luc) : 0, grande = dif > Math.max(2000, Math.abs(p.luc) * 0.01), soContinuada = !!p.desc && p.cont != null && dif > 2000 && Math.abs(p.lucc + (p.lucm || 0) - p.cont) <= Math.max(2000, Math.abs(p.cont) * 0.001);
    if (grande || soContinuada) { p.semAbertura = [p.luc, p.lucc, p.lucm ?? null, p.cont ?? null, p.desc ?? null, !grande]; delete p.lucc; }
    p.sep = p.desc || 0; // v1758: resultado de negócio separado para venda, usado em separadaDepois()
    delete p.lucm; delete p.cont; delete p.desc;
  }
  return x;
};
/* v1704: formulário preenchido errado pela companhia, provado com outro número dela mesma.
 * descontinuada(): a abertura soma só as operações continuadas (Eneva). A parte vendida volta ao controlador quando o balanço original do ano anterior mostra isso.
 * outraSoma(): total digitado errado (Tenda, Santander). Devolve os 12 meses pela soma das partes; quem decide é a soma dos trimestres, na ficha. */
function descontinuada(itr, vo, dfp = null) {
  { const p = dfp?.atual; if (p?.semAbertura?.[5]) { p.lucc = p.semAbertura[1]; delete p.semAbertura; } }
  const a = itr?.anterior, h = itr?.atual, q = a?.semAbertura, z = h?.semAbertura, tol = (x) => Math.max(2000, Math.abs(x) * 0.001), so = (s) => s && s[4] && s[1] && s[3] != null && Math.abs(s[1] + (s[2] || 0) - s[3]) <= tol(s[3]) && Math.abs(s[3] + s[4] - s[0]) <= tol(s[0]);
  if (!so(q) || vo?.atual?.lucc == null || vo.atual.ini !== a.ini || vo.atual.fim !== a.fim || Math.abs(q[1] + q[4] - vo.atual.lucc) > tol(vo.atual.lucc)) { for (const p of [a, h]) if (p?.semAbertura?.[5]) { p.lucc = p.semAbertura[1]; delete p.semAbertura; } return false; } // sem prova: diferença pequena continua valendo como antes
  a.lucc = q[1] + q[4]; delete a.semAbertura; if (so(z)) { h.lucc = z[1] + z[4]; delete h.semAbertura; } return true;
}
function outraSoma(itr, dfp) {
  const P = [dfp?.atual, itr?.atual, itr?.anterior]; if (P.some((p) => !p) || !P.some((p) => p.semAbertura)) return null; if (P.some((p) => p.semAbertura && !(p.semAbertura[1] && p.semAbertura[2] != null)) || dozeMeses(itr, dfp, 'luc') == null) return null;
  const v = (p) => (p.semAbertura ? [p.semAbertura[1] + p.semAbertura[2], p.semAbertura[1]] : [p.luc, p.lucc]), [d, h, a] = P.map(v); if ([d, h, a].some((x) => x[0] == null || x[1] == null)) return null;
  return { luc: Math.round(d[0] + h[0] - a[0]), lucc: Math.round(d[1] + h[1] - a[1]) };
}
/* v1758 — negócio separado para venda depois do balanço anual (RD Saúde, Eneva). O ITR novo tira o negócio da receita do ano anterior, mas o DFP
 * ainda o tem: DFP − 9 meses refeitos inflava o 4º trimestre. A prova é do documento: o DFP e o ITR original não separam nada, o ITR novo separa,
 * e o lucro total é o mesmo. Aí a parcela descontada é a que a companhia entregou na época. Se o DFP já separa (Motiva, Equatorial), nada muda. */
const DA_OPERACAO = ['rec', 'cpv', 'ebit', 'ir'];
function separadaDepois(novo, velho, dfp) {
  if (!novo?.sep || velho?.sep !== 0 || dfp?.sep !== 0 || novo.luc == null || velho.luc == null) return false;
  return Math.abs(novo.luc - velho.luc) <= Math.max(2000, Math.abs(velho.luc) * 0.005) && DA_OPERACAO.some((k) => novo[k] != null && velho[k] != null && novo[k] !== velho[k]);
}
/* v1758 — quem entrega em branco a divisão do lucro entre controlador e sócios (Klabin, Simpar). O lucro do balanço individual é o do controlador:
 * só vale quando o patrimônio individual é igual ao do controlador no consolidado, os períodos que têm a abertura confirmam e a diferença para o
 * lucro total cabe na fatia dos sócios (há individual preenchido errado: Minerva). Sem sócio relevante, segue valendo o lucro total. */
function peloIndividual(con, ind, sCon, sInd) {
  if (con?.g !== 'con' || !ind || sCon?.pl == null || !sInd?.pl || Math.abs(sCon.pl - (sCon.plm || 0) - sInd.pl) > Math.abs(sInd.pl) * 0.005) return false;
  if (sCon.plm != null && Math.abs(sCon.plm) <= Math.abs(sCon.pl) * 0.01) return false;
  const par = ['atual', 'anterior'].map((q) => [con[q], ind[q]]).filter(([a, b]) => a?.ini && b?.luc != null && a.ini === b.ini && a.fim === b.fim), falta = par.filter(([a]) => a.lucc == null && a.luc != null);
  if (!falta.length || par.some(([a, b]) => a.lucc != null && Math.abs(a.lucc - b.luc) > Math.max(2e6, Math.abs(b.luc) * 0.01)) || falta.some(([a, b]) => Math.abs(a.luc - b.luc) > Math.max(Math.abs(sCon.plm || 0) * 0.35, Math.abs(a.luc) * 0.01))) return false;
  for (const [a, b] of falta) { a.lucc = b.luc; (a.ct = a.ct || {}).lucc = '3.11'; } return true;
}
/** Demonstração entregue em branco (tudo zero): acontece no consolidado de quem não tem controlada. Não é resultado zero. */
const vazio = (p) => !!p && !p.rec && !p.luc && !p.luc2 && !p.ebit;
const emBranco = (x) => !x || vazio(x.atual) || vazio(x.anterior);
const junta = (a, b) => { if (!a) return b; if (!b || b.g !== a.g) return a; if (b.fecha != null) a.fecha = b.fecha; for (const q of ['atual', 'anterior']) for (const k of [...FLUXOS, ...DESTINO]) if (a[q][k] == null && b[q][k] != null && a[q].ini === b[q].ini) { a[q][k] = b[q][k]; if (b[q].ct?.[k]) (a[q].ct = a[q].ct || {})[k] = b[q].ct[k]; } return a; };
/** 12 meses de um campo. itr e dfp: {atual, anterior}. Devolve null quando os períodos não fecham 12 meses. */
function dozeMeses(itr, dfp, k) {
  const d = dfp?.atual, a = itr?.atual, b = itr?.anterior;
  if (!a || (d?.fim && a.fim && d.fim >= a.fim)) return d && d[k] != null && Math.abs(dia(d.fim) - dia(d.ini) - 365) <= 8 ? d[k] : null;
  if (!d || d[k] == null || a[k] == null || b?.[k] == null) return null;
  if (dia(a.ini) - dia(d.fim) !== 1) return null; // o ITR tem de começar no dia seguinte ao exercício fechado
  if (Math.abs((dia(a.fim) - dia(a.ini)) - (dia(b.fim) - dia(b.ini))) > 2 || Math.abs(dia(a.ini) - dia(b.ini) - 365) > 2) return null;
  return d[k] + a[k] - b[k];
}
/** As três parcelas da conta de 12 meses, na ordem: exercício fechado, acumulado atual, mesmo período anterior. */
function parcelas(itr, dfp, k) { if (dozeMeses(itr, dfp, k) == null) return null; const d = dfp?.atual, a = itr?.atual; return !a || (d?.fim && d.fim >= a.fim) ? [d[k]] : [d[k], a[k], itr.anterior[k]]; }
/** Usos do caixa: linha que a companhia não usou num dos períodos vale zero, desde que o fluxo de caixa exista nele. */
function comZeros(x, ks) { if (!x) return; for (const p of [x.atual, x.anterior]) if (p?.fco != null) for (const k of ks) if (p[k] == null) p[k] = 0; }
const reapresentado = (novo, velho) => (novo != null && velho != null && Math.abs(velho) > 0 ? Math.round((novo / velho - 1) * 1000) / 10 : null);

async function main() {
  const advert = [];
  const pega = async (a, tipo, sufixo) => { const t = tipo.toLowerCase(); return membro(BASE + '/' + tipo + '/DADOS/' + t + '_cia_aberta_' + a + '.zip', t + '_cia_aberta_' + (sufixo ? sufixo + '_' : '') + a + '.csv'); };
  const docs = { ITR: new Map(), DFP: new Map() }, fl = { ITR: new Map(), DFP: new Map() }, sd = { ITR: new Map(), DFP: new Map() }, velho = new Map();
  // v1842: em janeiro o "ano corrente" da CVM ainda é o anterior; sem isso faltava o balanço anual fechado para a conta de 12 meses.
  const ano = await require('./ano-cvm.cjs').anoCorrenteCvm(async (a) => ultimosDocs(await pega(a, 'ITR', '')).size), civil = new Date().getUTCFullYear(), ANOS = [...new Set([civil, ano, ano - 1])];
  console.log('ano corrente da CVM', ano);
  for (const tipo of ['DFP', 'ITR']) for (const a of ANOS) {
    try { ultimosDocs(await pega(a, tipo, ''), docs[tipo], tipo, tipo + a); } catch (e) { if (!(a > ano && /404/.test(e.message))) advert.push(tipo + ' ' + a + ' índice: ' + e.message); }
  }
  for (const tipo of ['DFP', 'ITR']) for (const a of ANOS) {
    const arq = tipo + a; if (![...docs[tipo].values()].some((d) => d.arquivo === arq)) continue;
    for (const g of ['con', 'ind']) {
      const le = async (suf, fn) => { try { fn(await pega(a, tipo, suf + '_' + g)); } catch (e) { if (!(tipo === 'DFP' && a >= ano)) advert.push(arq + ' ' + suf + '_' + g + ': ' + e.message); } };
      const dre = new Map(), dfc = new Map();
      await le('DRE', (t) => fluxos(t, docs[tipo], arq, g, contaDre, dre));
      const fz = new Map(); for (const m of ['DFC_MI', 'DFC_MD']) await le(m, (t) => { fluxos(t, docs[tipo], arq, g, contaDfc, dfc); fechamentoFco(t, docs[tipo], arq, fz); });
      for (const [c, x] of dfc) x.fecha = fz.get(c) === true;
      for (const [c, x] of dre) if (!fl[tipo].has(c + g)) fl[tipo].set(c + g, junta(fecha(x), dfc.get(c)));
      const sg = new Map(); await le('BPA', (t) => saldos(t, docs[tipo], arq, g, sg)); await le('BPP', (t) => saldos(t, docs[tipo], arq, g, sg)); for (const [c, x] of sg) if (!sd[tipo].has(c + g)) sd[tipo].set(c + g, x);
    }
    console.log(arq, 'companhias:', fl[tipo].size);
  }
  // O que a companhia entregou um ano antes no mesmo período (para enxergar reapresentação).
  try {
    const dv = new Map(), idx = await pega(ano - 1, 'ITR', '');
    for (const r of linhas(idx)) { const c = cnpj(r.CNPJ_CIA), novo = docs.ITR.get(c); if (!novo || r.DT_REFER !== (Number(novo.ref.slice(0, 4)) - 1) + novo.ref.slice(4)) continue; const v = Number(r.VERSAO) || 0; if (!dv.has(c) || v < dv.get(c).versao) dv.set(c, { ref: r.DT_REFER, versao: v, arquivo: 'velho' }); }
    for (const g of ['con', 'ind']) { const t = new Map(); fluxos(await pega(ano - 1, 'ITR', 'DRE_' + g), dv, 'velho', g, contaDre, t); for (const [c, x] of t) if (!velho.has(c)) velho.set(c, fecha(x)); }
  } catch (e) { advert.push('reapresentação: ' + e.message); }

  const empresas = {};
  for (const c of new Set([...docs.ITR.keys(), ...docs.DFP.keys()])) {
    // Consolidado primeiro. Se ele veio em branco e o individual está completo, a companhia não tem controlada: vale o individual.
    const par = (g) => [fl.ITR.get(c + g), fl.DFP.get(c + g)], cheio = ([a, b]) => (a || b) && !(a && emBranco(a)) && !(b && vazio(b.atual));
    let [itr, dfp] = par('con'); if (!cheio([itr, dfp]) && cheio(par('ind'))) [itr, dfp] = par('ind');
    if (!itr && !dfp) continue; if ((itr && emBranco(itr)) || (dfp && vazio(dfp.atual))) { advert.push('em branco: ' + c); continue; }
    if (itr && dfp && itr.g !== dfp.g) continue; // consolidado com individual não se mistura
    const di = docs.ITR.get(c), dd = docs.DFP.get(c), d = !di || (dd && dd.ref >= di.ref) ? dd : di; if (!d) continue;
    const e = { ate: d.ref, form: d.form, v: d.versao, em: d.receb || undefined, g: (itr || dfp).g };
    if (/^https?:\/\/www\.rad\.cvm\.gov\.br\//.test(d.link)) e.link = d.link.replace(/^http:/, 'https:');
    descontinuada(itr, velho.get(c), dfp); { const o = outraSoma(itr, dfp); if (o) e.alt = o; }
    { const p = (t) => peloIndividual(fl[t].get(c + 'con'), fl[t].get(c + 'ind'), sd[t].get(c + 'con'), sd[t].get(c + 'ind')); if (e.g === 'con' && [p('ITR'), p('DFP')].some(Boolean)) e.ci = 1; }
    const vo = velho.get(c), mesmoPeriodo = !!(vo && itr && vo.g === itr.g && vo.atual.ini === itr.anterior.ini && vo.atual.fim === itr.anterior.fim);
    if (mesmoPeriodo) {
      const rl = reapresentado(itr.anterior.luc, vo.atual.luc), rr = reapresentado(itr.anterior.rec, vo.atual.rec);
      if ((rl != null && Math.abs(rl) >= 2) || (rr != null && Math.abs(rr) >= 2)) e.reap = { luc: rl, rec: rr };
      if (separadaDepois(itr.anterior, vo.atual, dfp?.atual)) { for (const k of DA_OPERACAO) if (itr.anterior[k] != null && vo.atual[k] != null) itr.anterior[k] = vo.atual[k]; console.log('separou depois do anual', c); }
    }
    for (const k of FLUXOS) { const x = dozeMeses(itr, dfp, k); if (x != null) e[k] = Math.round(k === 'cpv' ? -x : x); }
    if (e.cpv != null && !(e.cpv > 0)) delete e.cpv; // sem linha de custo não há margem bruta
    // v1700: memória do caixa livre (parcelas e contas) e destino do caixa.
    const usos = DESTINO.filter((k) => [itr?.atual, itr?.anterior, dfp?.atual].some((p) => p?.[k] != null)); comZeros(itr, usos); comZeros(dfp, usos);
    // Pagamento com sinal trocado é linha que a companhia usou para outra coisa: fica de fora.
    for (const k of usos) { const x = dozeMeses(itr, dfp, k); if (x != null && x >= 0) e[k] = Math.round(x); }
    for (const k of ['fco', 'capex']) { const x = parcelas(itr, dfp, k); if (x) (e.pc = e.pc || {})[k] = x.map(Math.round); }
    { const ct = { ...dfp?.atual?.ct, ...(itr?.atual?.ct || {}) }; delete ct.lucm; delete ct.luc2; for (const k of Object.keys(ct)) if (e[k] == null) delete ct[k]; if (Object.keys(ct).length) e.ct = ct; }
    // Só as contas que mudam de número entre o balanço anual e o trimestral.
    // Todas as linhas do caixa das operações somam o total, nos documentos usados na conta.
    if ([itr, dfp].filter(Boolean).every((x) => x.fecha === true)) e.fz = 1;
    if (dd && d !== dd) { const x = Object.fromEntries(Object.entries(dfp?.atual?.ct || {}).filter(([k, v]) => e.ct?.[k] && e.ct[k] !== v)); e.dfp = { ate: dd.ref, v: dd.versao, em: dd.receb || undefined, ...(Object.keys(x).length ? { ct: x } : {}) }; }
    { const id = (x) => (/num(?:ero)?SequencialDocumento=(\d+)/i.exec(x?.link || '') || [])[1]; if (id(d)) e.doc = id(d); if (e.dfp && id(dd)) e.dfp.doc = id(dd); }
    const s = (d.form === 'ITR' ? sd.ITR : sd.DFP).get(c + e.g); if (s && s.g === e.g) s.div = dividaDe(s, Math.max(e.jurf || 0, e.jurop || 0, e.jurad || 0)); if (s && s.g === e.g) for (const k of ['at', 'pl', 'plm', 'cx', 'div', 'ac', 'pc', 'pnc']) if (s[k] != null) { e[k] = Math.round(s[k]); if (s.cs?.[k]) (e.ct = e.ct || {})[k] = s.cs[k]; }
    // Sem a abertura do lucro: só quem não tem sócio relevante nas controladas usa o lucro total.
    if (e.lucc == null && e.luc != null && (e.g === 'ind' || (e.plm != null && Math.abs(e.plm) <= Math.abs(e.pl || 0) * 0.01))) { e.lucc = e.luc; if (e.ct?.luc) e.ct.lucc = e.ct.luc; }
    if (e.luc != null || e.rec != null) empresas[c] = e;
  }
  const listados = new Set(Object.values(JSON.parse(fs.readFileSync(path.join(DADOS, 'cvm-historico.json'), 'utf8')).tickers || {}));
  const L = Object.values(empresas), n = (k) => L.filter((x) => x[k] != null).length;
  const resumo = { empresas: L.length, ...Object.fromEntries([...FLUXOS, ...DESTINO, 'doc', 'pl', 'plm', 'cx', 'div', 'reap'].map((k) => [k, n(k)])) };
  console.log(JSON.stringify(resumo), advert.join(' | '));
  if (process.env.CVM12M_DFC) for (const c of process.env.CVM12M_DFC.split(',')) console.log('DFC', c, JSON.stringify(empresas[c]), (linhasDfc.get(c) || []).join(' ; '));
  if (process.env.CVM12M_LOG) for (const [c, e] of Object.entries(empresas)) if (e.lucc == null && listados.has(c)) console.log('sem controlador', c, JSON.stringify([fl.ITR.get(c + e.g)?.atual, fl.ITR.get(c + e.g)?.anterior, fl.DFP.get(c + e.g)?.atual].map((x) => x && [x.luc, x.lucc ?? null, x.semAbertura || null])));
  if (process.env.CVM12M_LOG) for (const [c, e] of Object.entries(empresas)) if (e.capex == null && listados.has(c)) console.log('sem capex', c, [...new Set(semCapex.get(c) || [])].slice(0, 12).join(' ; '));
  if (resumo.luc < 300 || resumo.pl < 300) throw Error('Coleta incompleta: ' + JSON.stringify(resumo) + ' · ' + advert.slice(0, 6).join(' | '));
  { const F = require('../src/shared/dados-certificados-v1699.js'); let v = null; try { v = JSON.parse(fs.readFileSync(SAIDA, 'utf8')); } catch { /* primeira rodada */ } const hoje = new Date().toISOString().slice(0, 10); for (const c of Object.keys(empresas)) { const a = v?.empresas?.[c]; empresas[c] = F.travar(a, empresas[c], { hoje, mesmaColeta: v?.coleta === COLETA }); if (empresas[c].ret) console.log('retido', c, JSON.stringify(empresas[c].ret)); } }
  fs.writeFileSync(SAIDA, JSON.stringify({ versao: 1, coleta: COLETA, gerado_em: new Date().toISOString(), fonte: 'CVM Dados Abertos · DFP e ITR', unidade: 'reais', regra: 'fluxo = exercício fechado + acumulado atual − mesmo período anterior; saldo = último balanço, versão mais recente', resumo, advertencias: advert, empresas }) + '\n');
}
if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { separadaDepois, peloIndividual, DA_OPERACAO, fechaPartes: fecha, descontinuada, outraSoma, dividaDe, vazio, emBranco, fechamentoFco, contaDestino, parcelas, comZeros, DESTINO, ultimosDocs, fluxos, saldos, contaDre, contaDfc, fecha, junta, dozeMeses, reapresentado, FLUXOS };
