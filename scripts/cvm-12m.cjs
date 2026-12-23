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
const FLUXOS = ['rec', 'ebit', 'luc', 'lucc', 'fco', 'capex', 'da'];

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

const RE_DA = /deprecia|exaust|amortiza/, RE_DA_NAO = /emprestim|financiament|debentur|capta|transac|juros|premio|desconto|valor presente|agio|desagio|bonus|custo|tribut|imposto|arrendamento financeiro a pagar/;
function contaDre(r) {
  const cd = r.CD_CONTA, ds = norm(r.DS_CONTA);
  if (cd === '3.01') return 'rec';
  if (cd === '3.05' && /^resultado antes do resultado financeiro/.test(ds)) return 'ebit';
  if (cd === '3.11') return 'luc';
  if (/^3\.\d{2}\.\d{2}$/.test(cd) && /^atribuido a? ?(os )?socios da empresa controladora/.test(ds)) return 'lucc';
  if (/^3\.\d{2}\.\d{2}$/.test(cd) && /^atribuido a? ?(os )?socios nao controladores/.test(ds)) return 'lucm';
  if (/^3\.\d{2}$/.test(cd) && /^lucro.{0,25}(liquido|prejuizo).{0,40}periodo/.test(ds)) return 'luc2';
  return null;
}
function contaDfc(r) {
  const cd = r.CD_CONTA, ds = norm(r.DS_CONTA);
  if (cd === '6.01') return 'fco';
  if (/^6\.02\.\d/.test(cd) && /aquisi|compra|adic/.test(ds) && /imobilizad|intangive/.test(ds) && !/venda|alienac|baixa/.test(ds)) return 'capex';
  // Parte das companhias escreve só "Imobilizado" ou "Aplicações no intangível": vale quando é saída de caixa.
  if (/^6\.02\.\d/.test(cd) && /imobil[i]?zad|intangive|ativos? de contrato/.test(ds) && !/venda|alienac|baixa|receb|reducao|resgate|fornecedor|financiament|controlada|variacao cambial/.test(ds) && numero(r.VL_CONTA) < 0) return 'capex';
  if (/^6\.01\.01\.\d/.test(cd) && RE_DA.test(ds) && !RE_DA_NAO.test(ds)) return 'da';
  if (/^6\.02\.\d/.test(cd)) semCapex.set(cnpj(r.CNPJ_CIA), [...(semCapex.get(cnpj(r.CNPJ_CIA)) || []), ds.slice(0, 60)]);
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
    if (s.k === 'capex' || s.k === 'da') { const f = s.ls.filter((a) => !s.ls.some((b) => b !== a && b.cd.startsWith(a.cd + '.'))); s.p[s.k] = f.reduce((t, a) => t + Math.abs(a.x), 0); } else s.p[s.k] = s.ls[0].x;
  }
}
/** Saldos do último balanço. */
function saldos(texto, docs, arquivo, grupo, saida) {
  for (const r of linhas(texto)) {
    if (!doDoc(r, docs, arquivo) || ordem(r) !== 'ultimo') continue;
    const c = cnpj(r.CNPJ_CIA), cur = saida.get(c); if (cur && cur.g !== grupo) continue;
    const cd = r.CD_CONTA, ds = norm(r.DS_CONTA), n = numero(r.VL_CONTA); if (n == null) continue;
    const e = cur || { g: grupo }; const x = n * escala(r);
    if (cd === '1') e.at = x;
    else if (cd === '1.01.01' || cd === '1.01.02') e.cx = (e.cx || 0) + x;
    else if ((cd === '2.01.04' || cd === '2.02.01') && /emprestimo/.test(ds)) e.div = (e.div || 0) + x;
    else if (/^2\.\d{2}$/.test(cd) && /^patrimonio liquido/.test(ds)) e.pl = x;
    else if (/^2\.\d{2}\.\d{2}$/.test(cd) && /^participacao dos acionistas nao controladores/.test(ds)) e.plm = x;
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
    if (p.lucc != null && p.luc != null && Math.abs(p.lucc + (p.lucm || 0) - p.luc) > Math.max(2000, Math.abs(p.luc) * 0.01)) { p.semAbertura = [p.luc, p.lucc, p.lucm ?? null]; delete p.lucc; }
    delete p.lucm;
  }
  return x;
};
const junta = (a, b) => { if (!a) return b; if (!b || b.g !== a.g) return a; for (const q of ['atual', 'anterior']) for (const k of FLUXOS) if (a[q][k] == null && b[q][k] != null && a[q].ini === b[q].ini) a[q][k] = b[q][k]; return a; };
/** 12 meses de um campo. itr e dfp: {atual, anterior}. Devolve null quando os períodos não fecham 12 meses. */
function dozeMeses(itr, dfp, k) {
  const d = dfp?.atual, a = itr?.atual, b = itr?.anterior;
  if (!a || (d?.fim && a.fim && d.fim >= a.fim)) return d && d[k] != null && Math.abs(dia(d.fim) - dia(d.ini) - 365) <= 8 ? d[k] : null;
  if (!d || d[k] == null || a[k] == null || b?.[k] == null) return null;
  if (dia(a.ini) - dia(d.fim) !== 1) return null; // o ITR tem de começar no dia seguinte ao exercício fechado
  if (Math.abs((dia(a.fim) - dia(a.ini)) - (dia(b.fim) - dia(b.ini))) > 2 || Math.abs(dia(a.ini) - dia(b.ini) - 365) > 2) return null;
  return d[k] + a[k] - b[k];
}
const reapresentado = (novo, velho) => (novo != null && velho != null && Math.abs(velho) > 0 ? Math.round((novo / velho - 1) * 1000) / 10 : null);

async function main() {
  const ano = new Date().getUTCFullYear(), advert = [];
  const pega = async (a, tipo, sufixo) => { const t = tipo.toLowerCase(); return membro(BASE + '/' + tipo + '/DADOS/' + t + '_cia_aberta_' + a + '.zip', t + '_cia_aberta_' + (sufixo ? sufixo + '_' : '') + a + '.csv'); };
  const docs = { ITR: new Map(), DFP: new Map() }, fl = { ITR: new Map(), DFP: new Map() }, sd = { ITR: new Map(), DFP: new Map() }, velho = new Map();
  for (const tipo of ['DFP', 'ITR']) for (const a of [ano, ano - 1]) {
    try { ultimosDocs(await pega(a, tipo, ''), docs[tipo], tipo, tipo + a); } catch (e) { advert.push(tipo + ' ' + a + ' índice: ' + e.message); }
  }
  for (const tipo of ['DFP', 'ITR']) for (const a of [ano, ano - 1]) {
    const arq = tipo + a; if (![...docs[tipo].values()].some((d) => d.arquivo === arq)) continue;
    for (const g of ['con', 'ind']) {
      const le = async (suf, fn) => { try { fn(await pega(a, tipo, suf + '_' + g)); } catch (e) { if (!(tipo === 'DFP' && a === ano)) advert.push(arq + ' ' + suf + '_' + g + ': ' + e.message); } };
      const dre = new Map(), dfc = new Map();
      await le('DRE', (t) => fluxos(t, docs[tipo], arq, g, contaDre, dre));
      for (const m of ['DFC_MI', 'DFC_MD']) await le(m, (t) => fluxos(t, docs[tipo], arq, g, contaDfc, dfc));
      for (const [c, x] of dre) if (!fl[tipo].has(c)) fl[tipo].set(c, junta(fecha(x), dfc.get(c)));
      await le('BPA', (t) => saldos(t, docs[tipo], arq, g, sd[tipo])); await le('BPP', (t) => saldos(t, docs[tipo], arq, g, sd[tipo]));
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
    const itr = fl.ITR.get(c), dfp = fl.DFP.get(c); if (!itr && !dfp) continue;
    if (itr && dfp && itr.g !== dfp.g) continue; // consolidado com individual não se mistura
    const di = docs.ITR.get(c), dd = docs.DFP.get(c), d = !di || (dd && dd.ref >= di.ref) ? dd : di; if (!d) continue;
    const e = { ate: d.ref, form: d.form, v: d.versao, em: d.receb || undefined, g: (itr || dfp).g };
    if (/^https:\/\/www\.rad\.cvm\.gov\.br\//.test(d.link)) e.link = d.link;
    for (const k of FLUXOS) { const x = dozeMeses(itr, dfp, k); if (x != null) e[k] = Math.round(x); }
    const s = (d.form === 'ITR' ? sd.ITR : sd.DFP).get(c); if (s && s.g === e.g) for (const k of ['at', 'pl', 'plm', 'cx', 'div']) if (s[k] != null) e[k] = Math.round(s[k]);
    const vo = velho.get(c); if (vo && itr && vo.g === itr.g && vo.atual.ini === itr.anterior.ini && vo.atual.fim === itr.anterior.fim) {
      const rl = reapresentado(itr.anterior.luc, vo.atual.luc), rr = reapresentado(itr.anterior.rec, vo.atual.rec);
      if ((rl != null && Math.abs(rl) >= 2) || (rr != null && Math.abs(rr) >= 2)) e.reap = { luc: rl, rec: rr };
    }
    // Sem a abertura do lucro: só quem não tem sócio relevante nas controladas usa o lucro total.
    if (e.lucc == null && e.luc != null && (e.g === 'ind' || Math.abs(e.plm || 0) <= Math.abs(e.pl || 0) * 0.01)) e.lucc = e.luc;
    if (e.luc != null || e.rec != null) empresas[c] = e;
  }
  const listados = new Set(Object.values(JSON.parse(fs.readFileSync(path.join(DADOS, 'cvm-historico.json'), 'utf8')).tickers || {}));
  const L = Object.values(empresas), n = (k) => L.filter((x) => x[k] != null).length;
  const resumo = { empresas: L.length, ...Object.fromEntries([...FLUXOS, 'pl', 'plm', 'cx', 'div', 'reap'].map((k) => [k, n(k)])) };
  console.log(JSON.stringify(resumo), advert.join(' | '));
  if (process.env.CVM12M_LOG) for (const [c, e] of Object.entries(empresas)) if (e.lucc == null && listados.has(c)) console.log('sem controlador', c, JSON.stringify([fl.ITR.get(c)?.atual, fl.ITR.get(c)?.anterior, fl.DFP.get(c)?.atual].map((x) => x && [x.luc, x.lucc ?? null, x.semAbertura || null])));
  if (process.env.CVM12M_LOG) for (const [c, e] of Object.entries(empresas)) if (e.capex == null && listados.has(c)) console.log('sem capex', c, [...new Set(semCapex.get(c) || [])].slice(0, 12).join(' ; '));
  if (resumo.luc < 300 || resumo.pl < 300) throw Error('Coleta incompleta: ' + JSON.stringify(resumo) + ' · ' + advert.slice(0, 6).join(' | '));
  fs.writeFileSync(SAIDA, JSON.stringify({ versao: 1, gerado_em: new Date().toISOString(), fonte: 'CVM Dados Abertos · DFP e ITR', unidade: 'reais', regra: 'fluxo = exercício fechado + acumulado atual − mesmo período anterior; saldo = último balanço, versão mais recente', resumo, advertencias: advert, empresas }) + '\n');
}
if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { ultimosDocs, fluxos, saldos, contaDre, contaDfc, fecha, junta, dozeMeses, reapresentado, FLUXOS };
