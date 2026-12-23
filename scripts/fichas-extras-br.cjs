'use strict';
// v1499 — Dados extras da ficha das ações B3, só de fontes públicas oficiais (sem Supabase).
// Roda no GitHub Actions (a CVM recusa a rede da Cloudflare) e grava dados-publicos/fichas-extras-br.json.
//  · Códigos: código antigo → código atual. Mesmo CNPJ = troca de código ou classe parada (o histórico segue);
//    fusão = o código novo é de outra empresa (lista curta conferida à mão, o histórico antigo não é herdado).
//  · CVM ITR: lucro, receita e EBIT dos últimos 12 meses (DFP anterior + acumulado do ano − mesmo período do ano
//    anterior), ações do último trimestre, dívida de curto e longo prazo e quanto dela é debênture, link do documento.
//  · CVM FRE: ações em circulação (free float), principais acionistas e remuneração total por órgão.
//  · CVM IPE: próxima assembleia convocada (edital publicado).
//  · Bacen IF.data: Basileia, capital principal, eficiência e carteira de crédito dos bancos listados.
// Nunca inventa valor: o que a fonte não traz fica fora do registro.
const fs = require('node:fs');
const path = require('node:path');
const { linhas, numero, membro } = require('./cvm-historico.cjs');

const ROOT = path.resolve(__dirname, '..');
const DADOS = path.join(ROOT, 'dados-publicos');
const SAIDA = path.resolve(process.env.FICHAS_SAIDA || path.join(DADOS, 'fichas-extras-br.json'));
const BASE = 'https://dados.cvm.gov.br/dados/CIA_ABERTA/DOC';
const IFDATA = 'https://olinda.bcb.gov.br/olinda/servico/IFDATA/versao/v1/odata';
const UA = 'DiarioTrader-fichas-extras (public-financial-data; weekly)';
const cnpj = (x) => String(x || '').replace(/\D/g, '');
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const r0 = (x) => (Number.isFinite(x) ? Math.round(x) : undefined);
const r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : undefined);
const limpa = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''));

/* ---------- códigos antigos → atuais ---------- */
// Fusões e mudanças de listagem conferidas à mão: o código novo pertence a outra empresa (outro CNPJ).
const FUSOES = {
  BRFS3: { atual: 'MBRF3', nota: 'BRF incorporada pela Marfrig, hoje MBRF' },
  BRML3: { atual: 'ALOS3', nota: 'BR Malls incorporada pela Aliansce Sonae, hoje Allos' },
  IGTA3: { atual: 'IGTI11', nota: 'Iguatemi Empresa de Shopping Centers incorporada pela Iguatemi S.A.' },
  JBSS3: { atual: 'JBSS32', nota: 'JBS passou a negociar no exterior; aqui negocia como BDR' },
};
const raizTk = (t) => String(t).replace(/\d+$/, '');
const classeTk = (t) => (String(t).match(/\d+$/) || [''])[0];
function preferencia(alvo, cands) {
  const cl = classeTk(alvo);
  const pref = /^[4-8]$/.test(cl);
  const ordem = pref ? [cl, '4', '5', '6', '7', '8', '11', '3'] : [cl, '11', '3', '4', '5', '6'];
  return cands.slice().sort((a, b) => {
    const ia = ordem.indexOf(classeTk(a)), ib = ordem.indexOf(classeTk(b));
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
  })[0];
}
/** semCotacao: códigos sem negócio; ativos: códigos com cotação; tickers: código → CNPJ (FCA). */
function mapearCodigos(semCotacao, ativos, tickers) {
  const porCnpj = new Map();
  for (const [tk, cn] of Object.entries(tickers || {})) {
    if (!ativos.has(tk)) continue;
    if (!porCnpj.has(cn)) porCnpj.set(cn, []);
    porCnpj.get(cn).push(tk);
  }
  const out = {};
  for (const tk of semCotacao) {
    if (FUSOES[tk]) { out[tk] = { atual: FUSOES[tk].atual, tipo: 'fusao', nota: FUSOES[tk].nota }; continue; }
    const cn = tickers?.[tk];
    const irmaos = (porCnpj.get(cn) || []).filter((t) => t !== tk);
    if (!cn || !irmaos.length) continue;
    const atual = preferencia(tk, irmaos);
    out[tk] = { atual, tipo: raizTk(atual) === raizTk(tk) ? 'classe' : 'renome' };
  }
  return out;
}

/* ---------- CVM ITR: 12 meses, ações, dívida, documento ---------- */
const ultimo = (r) => norm(r.ORDEM_EXERC).toUpperCase() === 'ULTIMO';
const penultimo = (r) => norm(r.ORDEM_EXERC).toUpperCase() === 'PENULTIMO';
const escala = (r) => (String(r.ESCALA_MOEDA || '').toUpperCase() === 'MIL' ? 1000 : 1);
/** Último ITR de cada companhia (maior DT_REFER; maior versão). */
function ultimosItr(indice) {
  const m = new Map();
  for (const r of linhas(indice)) {
    const c = cnpj(r.CNPJ_CIA); if (c.length !== 14) continue;
    const v = Number(r.VERSAO) || 0, at = m.get(c);
    if (!at || r.DT_REFER > at.ref || (r.DT_REFER === at.ref && v > at.versao)) m.set(c, { ref: r.DT_REFER, versao: v, link: String(r.LINK_DOC || '').trim(), receb: String(r.DT_RECEB || '').slice(0, 10) });
  }
  return m;
}
const docOk = (r, docs) => { const d = docs.get(cnpj(r.CNPJ_CIA)); return d && r.DT_REFER === d.ref && Number(r.VERSAO) === d.versao; };
/** DRE acumulada do ano (início em 1º de janeiro) do último ITR e do mesmo período do ano anterior. */
function dreAcumulada(texto, docs, grupo, saida) {
  for (const r of linhas(texto)) {
    if (!docOk(r, docs)) continue;
    const c = cnpj(r.CNPJ_CIA), cur = saida.get(c);
    if (cur && cur.grupo !== grupo) continue;
    if (!/-01-01$/.test(r.DT_INI_EXERC || '')) continue;
    const quem = ultimo(r) ? 'atual' : penultimo(r) ? 'anterior' : null; if (!quem) continue;
    const n = numero(r.VL_CONTA); if (n == null) continue;
    const ds = norm(r.DS_CONTA), cd = r.CD_CONTA;
    const k = cd === '3.01' ? 'rec' : cd === '3.11' ? 'luc'
      : cd === '3.05' && /^resultado antes do resultado financeiro/.test(ds) ? 'ebit'
      : /^3\.\d{2}$/.test(cd) && /^lucro.{0,25}(liquido|prejuizo).{0,40}periodo/.test(ds) ? 'luc2' : null;
    if (!k) continue;
    const e = cur || { grupo, atual: {}, anterior: {}, fim: r.DT_FIM_EXERC };
    e[quem][k] = n * escala(r);
    saida.set(c, e);
  }
  for (const e of saida.values()) for (const q of ['atual', 'anterior']) {
    if (e[q].luc == null && e[q].luc2 != null) e[q].luc = e[q].luc2;
    delete e[q].luc2;
  }
}
/** 12 meses = ano anterior fechado (DFP) + acumulado do ano − mesmo período do ano anterior. */
function dozeMeses(acc, dfpAnoAnterior) {
  const out = {};
  for (const k of ['rec', 'luc', 'ebit']) {
    const a = acc.atual[k], b = acc.anterior[k], f = dfpAnoAnterior?.[k];
    if (a == null) continue;
    if (/-12-31$/.test(acc.fim || '')) out[k] = a;
    else if (b != null && f != null) out[k] = f + a - b;
  }
  return out;
}
/** Dívida do último balanço: curto prazo (2.01.04), longo prazo (2.02.01) e debêntures (contas-folha). */
function dividaBalanco(texto, docs, grupo, saida) {
  const folhas = new Map();
  for (const r of linhas(texto)) {
    if (!docOk(r, docs) || !ultimo(r)) continue;
    const c = cnpj(r.CNPJ_CIA), cur = saida.get(c);
    if (cur && cur.grupo !== grupo) continue;
    const cd = r.CD_CONTA, ds = norm(r.DS_CONTA), n = numero(r.VL_CONTA); if (n == null) continue;
    const x = n * escala(r);
    const e = cur || { grupo };
    if (cd === '2.01.04' && /emprestimo/.test(ds)) e.curto = x;
    else if (cd === '2.02.01' && /emprestimo/.test(ds)) e.longo = x;
    else if (/^2\.0[12]\.0[41]\.\d/.test(cd) && (cd.startsWith('2.01.04.') || cd.startsWith('2.02.01.')) && /debentur/.test(ds)) {
      (folhas.get(c) || folhas.set(c, []).get(c)).push({ cd, x });
    } else continue;
    saida.set(c, e);
  }
  for (const [c, ls] of folhas) {
    const f = ls.filter((a) => !ls.some((b) => b !== a && b.cd.startsWith(a.cd + '.')));
    const e = saida.get(c) || {};
    e.deb = f.reduce((s, a) => s + Math.abs(a.x), 0);
    saida.set(c, e);
  }
}
function caixaBalanco(texto, docs, saida) {
  for (const r of linhas(texto)) {
    if (!docOk(r, docs) || !ultimo(r)) continue;
    if (r.CD_CONTA !== '1.01.01' && r.CD_CONTA !== '1.01.02') continue;
    const c = cnpj(r.CNPJ_CIA), e = saida.get(c); if (!e) continue;
    if (e.grupoCx && e.grupoCx !== e.grupo) continue;
    const n = numero(r.VL_CONTA); if (n == null) continue;
    e.cx = (e.cx || 0) + n * escala(r);
  }
}
function acoesItr(texto, docs, saida) {
  if (process.env.FICHAS_AMOSTRA) console.log('ITR composicao_capital colunas:', cabecalho(texto).join(';'));
  for (const r of linhas(texto)) {
    if (!docOk(r, docs)) continue;
    const tot = numero(r.QT_ACAO_TOTAL_CAP_INTEGR), tes = numero(r.QT_ACAO_TOTAL_TESOURO) || 0;
    if (tot > 0) saida.set(cnpj(r.CNPJ_CIA), tot - tes);
  }
}

/* ---------- CVM FRE ---------- */
const col = (h, re) => h.find((k) => re.test(norm(k)));
function cabecalho(texto) { const it = linhas(texto).next(); return it.done ? [] : Object.keys(it.value); }
/** Mantém só a versão mais recente do FRE de cada companhia. */
function versoesFre(textos) {
  const v = new Map();
  for (const t of textos) for (const r of linhas(t)) {
    const c = cnpj(r.CNPJ_Companhia), n = Number(r.Versao) || 0, d = String(r.Data_Referencia || '');
    const at = v.get(c);
    if (c.length === 14 && (!at || d > at.d || (d === at.d && n > at.n))) v.set(c, { d, n });
  }
  return v;
}
const freOk = (r, v) => { const x = v.get(cnpj(r.CNPJ_Companhia)); return x && String(r.Data_Referencia || '') === x.d && (Number(r.Versao) || 0) === x.n; };
function freeFloat(texto, v, saida) {
  const h = cabecalho(texto);
  const cPct = col(h, /^percentual_total_acoes_circulacao$/) || col(h, /percentual.*total.*circulacao/);
  const cQt = col(h, /^quantidade_total_acoes_circulacao$/) || col(h, /quantidade.*total.*circulacao/);
  const cOn = col(h, /^quantidade_acoes_ordinarias_circulacao$/), cPn = col(h, /^quantidade_acoes_preferenciais_circulacao$/);
  for (const r of linhas(texto)) {
    if (!freOk(r, v)) continue;
    const pct = numero(r[cPct]), qt = numero(r[cQt]), on = numero(r[cOn]), pn = numero(r[cPn]);
    if (!(pct > 0) && !(qt > 0)) continue;
    saida.set(cnpj(r.CNPJ_Companhia), limpa({ pct: pct > 0 && pct <= 100 ? r2(pct) : undefined, acoes: qt > 0 ? r0(qt) : undefined, on: on > 0 ? r0(on) : undefined, pn: pn > 0 ? r0(pn) : undefined, data: String(r.Data_Referencia || '').slice(0, 10) }));
  }
}
const NAO_ACIONISTA = /tesouraria|^outros\b|^total\b/;
function acionistas(texto, v, saida) {
  const h = cabecalho(texto);
  const cNome = col(h, /^acionista$/) || col(h, /^nome_acionista$/);
  const cPct = col(h, /^percentual_total_acoes_circulacao$/) || col(h, /percentual.*total.*acoes/) || col(h, /^percentual_total/);
  const cCtrl = col(h, /^acionista_controlador$/) || col(h, /controlador/);
  const cPai = col(h, /acionista_relacionado|id_acionista_pai|acionista_vinculado/);
  if (!cNome || !cPct) return;
  const porCia = new Map();
  for (const r of linhas(texto)) {
    if (!freOk(r, v)) continue;
    if (cPai && String(r[cPai] || '').trim() && String(r[cPai]).trim() !== '0') continue;
    const nome = String(r[cNome] || '').trim().replace(/\s+/g, ' ').slice(0, 80), pct = numero(r[cPct]);
    if (!nome || !(pct > 0) || pct > 100 || NAO_ACIONISTA.test(norm(nome))) continue;
    const c = cnpj(r.CNPJ_Companhia);
    if (!porCia.has(c)) porCia.set(c, new Map());
    const m = porCia.get(c), at = m.get(nome);
    if (!at || pct > at.pct) m.set(nome, limpa({ nome, pct: r2(pct), ctrl: /^s/i.test(String(r[cCtrl] || '')) ? 1 : undefined }));
  }
  for (const [c, m] of porCia) saida.set(c, [...m.values()].sort((a, b) => b.pct - a.pct).slice(0, 5));
}
function remuneracao(texto, v, saida, hoje) {
  const h = cabecalho(texto);
  const cOrg = col(h, /^orgao_administracao$/) || col(h, /orgao/);
  const cTot = col(h, /^total_remuneracao_orgao$/) || col(h, /^total_remuneracao$/) || col(h, /total.*remuneracao/);
  const cMem = col(h, /^numero_membros_remunerados$/) || col(h, /membros_remunerados/) || col(h, /^numero_membros$/);
  const cFim = col(h, /data_fim_exercicio/);
  if (!cOrg || !cTot) return;
  const porCia = new Map();
  for (const r of linhas(texto)) {
    if (!freOk(r, v)) continue;
    const fim = String(r[cFim] || '').slice(0, 10);
    if (fim && fim > hoje) continue; // só exercício já encerrado (o previsto fica de fora)
    const tot = numero(r[cTot]); if (!(tot > 0)) continue;
    const c = cnpj(r.CNPJ_Companhia);
    if (!porCia.has(c)) porCia.set(c, []);
    porCia.get(c).push(limpa({ orgao: String(r[cOrg] || '').trim().slice(0, 60), total: r0(tot), membros: r2(numero(r[cMem])), fim }));
  }
  for (const [c, ls] of porCia) {
    const ult = ls.reduce((m, x) => (x.fim > m ? x.fim : m), '');
    saida.set(c, ls.filter((x) => (x.fim || '') === ult));
  }
}

/* ---------- CVM IPE: próxima assembleia ---------- */
function assembleias(texto, saida, hoje) {
  for (const r of linhas(texto)) {
    if (!/assembleia/.test(norm(r.Categoria)) || !/convoca/.test(norm(r.Especie) + ' ' + norm(r.Assunto))) continue;
    const d = String(r.Data_Referencia || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < hoje) continue;
    const c = cnpj(r.CNPJ_Companhia), at = saida.get(c);
    const tipo = /ago/i.test(r.Tipo || '') && /age/i.test(r.Tipo || '') ? 'AGO/AGE' : /ago/i.test(r.Tipo || '') ? 'AGO' : /age/i.test(r.Tipo || '') ? 'AGE' : 'Assembleia';
    if (!at || d < at.data) saida.set(c, { data: d, tipo });
  }
}

/* ---------- Bacen IF.data (bancos) ---------- */
async function ifdata(rota, params) {
  const q = Object.entries(params).map(([k, v]) => '@' + k + '=' + encodeURIComponent(v)).join('&');
  const url = IFDATA + '/' + rota + '?' + q + '&$format=json';
  // O Olinda do Bacen às vezes devolve 5xx por alguns minutos: tenta de novo antes de desistir.
  let r;
  for (let t = 1; ; t++) {
    try { r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(120_000) }); } catch (e) { if (t >= 4) throw e; r = null; }
    if (r && (r.ok || r.status < 500)) break;
    if (t >= 4) break;
    await new Promise((ok) => setTimeout(ok, 15_000 * t));
  }
  if (!r.ok) throw Error('IF.data HTTP ' + r.status + ' ' + rota);
  const j = await r.json();
  return Array.isArray(j?.value) ? j.value : [];
}
const trimestres = (hoje) => {
  const out = []; let y = Number(hoje.slice(0, 4)), m = Number(hoje.slice(5, 7));
  m = m - ((m - 1) % 3) - 1; if (m <= 0) { m += 12; y--; }
  for (let i = 0; i < 6; i++) { out.push(String(y) + String(m).padStart(2, '0')); m -= 3; if (m <= 0) { m += 12; y--; } }
  return out;
};
/** Junta valores do IF.data por instituição: { CodInst: { coluna: saldo } }. */
function porInstituicao(valores) {
  const m = new Map();
  for (const v of valores) {
    const k = String(v.CodInst || ''); if (!k) continue;
    if (!m.has(k)) m.set(k, {});
    const nome = norm(v.NomeColuna || v.DescricaoColuna || '');
    const s = Number(v.Saldo);
    if (nome && Number.isFinite(s)) m.get(k)[nome] = s;
  }
  return m;
}
const achar = (o, re) => { for (const [k, v] of Object.entries(o || {})) if (re.test(k)) return v; return undefined; };
function indicadoresBanco(capital, dre, resumo) {
  const bas = achar(capital, /^indice de basileia/);
  const cp = achar(capital, /^indice de capital principal/);
  // Eficiência = (pessoal + administrativas) ÷ (intermediação antes da perda esperada + tarifas + serviços + pagamentos).
  const pes = achar(dre, /^despesas de pessoal/), adm = achar(dre, /^despesas administrativas/);
  const inter = achar(dre, /^resultado de intermediacao financeira/), pdd = achar(dre, /^resultado com perda esperada\s*\(f\)$/);
  const tarifas = achar(dre, /^rendas de tarifas bancarias/), serv = achar(dre, /^outras rendas de prestacao de servicos/);
  const pag = achar(dre, /^resultado com transacoes de pagamento\s*\(l\)$/);
  const custos = Math.abs(pes) + Math.abs(adm);
  const receitas = inter - (Number.isFinite(pdd) ? pdd : 0) + [tarifas, serv, pag].filter(Number.isFinite).reduce((s, x) => s + x, 0);
  const efic = [pes, adm, inter].every(Number.isFinite) && custos > 0 && receitas > 0 ? (custos / receitas) * 100 : undefined;
  const cred = achar(resumo, /^carteira de credito classificada/) ?? achar(resumo, /carteira de credito/);
  const pct = (x) => (Number.isFinite(x) ? r2(Math.abs(x) <= 1.5 ? x * 100 : x) : undefined);
  return limpa({ basileia: pct(bas), capital_principal: pct(cp), eficiencia: efic != null && efic < 300 ? r2(efic) : undefined, carteira: r0(cred) });
}
async function bancos(listados, hoje, advert) {
  // listados: Map CNPJ → nome (bancos da base CVM). Devolve Map CNPJ → indicadores.
  const out = new Map();
  for (const am of trimestres(hoje)) {
    let cad, resumo, capital, dre;
    try { cad = await ifdata('IfDataCadastro(AnoMes=@AnoMes)', { AnoMes: am }); } catch (e) { advert.push('IF.data cadastro ' + am + ': ' + e.message); continue; }
    if (!cad.length) continue;
    try {
      [resumo, capital, dre] = await Promise.all(['1', '5', '4'].map((rel) => ifdata('IfDataValores(AnoMes=@AnoMes,TipoInstituicao=@TipoInstituicao,Relatorio=@Relatorio)', { AnoMes: am, TipoInstituicao: '1', Relatorio: "'" + rel + "'" })));
    } catch (e) { advert.push('IF.data valores ' + am + ': ' + e.message); continue; }
    if (!capital.length && !resumo.length) continue;
    const R = porInstituicao(resumo), C = porInstituicao(capital), D = porInstituicao(dre);
    // CNPJ raiz de cada instituição → código do conglomerado prudencial (ou dela mesma, se independente).
    const raizParaCod = new Map();
    for (const c of cad) {
      const raiz = cnpj(c.CnpjInstituicaoLider || c.Cnpj || '').slice(0, 8);
      const cod = String(c.CodConglomeradoPrudencial || c.CodInst || '');
      if (raiz && cod && (C.has(cod) || R.has(cod))) raizParaCod.set(raiz, cod);
      const raizInst = cnpj(c.Cnpj || '').slice(0, 8), codInst = String(c.CodInst || '');
      if (raizInst && codInst && (C.has(codInst) || R.has(codInst)) && !raizParaCod.has(raizInst)) raizParaCod.set(raizInst, codInst);
    }
    if (process.env.FICHAS_AMOSTRA) {
      const cod = raizParaCod.get('60872504');
      for (const [nm, M] of [['resumo', R], ['capital', C], ['dre', D]]) console.log('IF.data colunas', nm, JSON.stringify(M.get(cod) || null));
    }
    for (const [cn] of listados) {
      const cod = raizParaCod.get(cn.slice(0, 8)); if (!cod) continue;
      const ind = indicadoresBanco(C.get(cod), D.get(cod), R.get(cod));
      // Fica o trimestre mais completo (o Bacen publica capital antes da DRE); empate fica o mais novo.
      const at = out.get(cn);
      if (Object.keys(ind).length && (!at || Object.keys(ind).length > Object.keys(at).length - 1)) out.set(cn, { ...ind, data: am.slice(0, 4) + '-' + am.slice(4) });
    }
    const completos = [...out.values()].filter((x) => x.eficiencia != null && x.carteira != null && x.basileia != null).length;
    console.log('IF.data', am, 'bancos com dado:', out.size, 'completos:', completos, 'de', listados.size);
    if (out.size && completos === out.size) break;
  }
  return out;
}

/* ---------- principal ---------- */
async function main() {
  const agora = new Date(), hoje = agora.toISOString().slice(0, 10), ano = agora.getUTCFullYear(), advert = [];
  const hist = JSON.parse(fs.readFileSync(path.join(DADOS, 'cvm-historico.json'), 'utf8'));
  const comp = JSON.parse(fs.readFileSync(path.join(DADOS, 'fundamentos-complemento-br.json'), 'utf8'));
  const tickers = hist.tickers || {}, empresas = hist.empresas || {};
  for (const [t, c] of Object.entries(require('./fichas-completas-br.cjs').CNPJ_EXTRA)) if (!tickers[t]) tickers[t] = c; // v1699

  // Códigos: ativos = com cotação no complemento + universo do Screener (analises-plus).
  const ativos = new Set((comp.rows || []).filter((r) => Number(r.preco_referencia) > 0).map((r) => String(r.ticker).toUpperCase()));
  try {
    const scr = JSON.parse(fs.readFileSync(path.join(DADOS, 'analises-plus.json'), 'utf8'));
    for (const r of scr.resumo?.rows || scr.rows || []) if (r?.ticker) ativos.add(String(r.ticker).toUpperCase());
  } catch { /* opcional */ }
  for (const tk of Object.keys(tickers)) if (!(comp.nao_encontrados || []).includes(tk) && (comp.rows || []).some((r) => r.ticker === tk)) ativos.add(tk);
  const codigos = mapearCodigos(comp.nao_encontrados || [], ativos, tickers);

  // O formulário de capital do ITR vem em unidades ou em milhares, conforme a companhia: confere com o FRE e a DFP.
  const refAcoes = (c) => {
    const ff = null; const a = empresas[c]?.a || {}; const anos = Object.keys(a).sort();
    for (let i = anos.length - 1; i >= 0; i--) if (a[anos[i]]?.acoes > 0) return a[anos[i]].acoes;
    return ff;
  };
  const escalaAcoes = (n, c) => {
    const ref = refAcoes(c); if (!(ref > 0)) return n;
    return Math.abs(Math.log10((n * 1000) / ref)) < Math.abs(Math.log10(n / ref)) ? n * 1000 : n;
  };
  const extras = {};
  const em = (c) => (extras[c] = extras[c] || {});

  // ITR do ano e do anterior: fica o documento mais recente de cada companhia.
  for (const a of [ano, ano - 1]) {
    const url = BASE + '/ITR/DADOS/itr_cia_aberta_' + a + '.zip', arq = (p) => 'itr_cia_aberta_' + (p ? p + '_' : '') + a + '.csv';
    let docs;
    try { docs = ultimosItr(await membro(url, arq(''))); } catch (e) { advert.push('ITR ' + a + ' índice: ' + e.message); continue; }
    for (const [c, d] of [...docs]) if (extras[c]?.ltm) docs.delete(c); // já veio de um ITR mais novo
    if (!docs.size) continue;
    const acc = new Map(), div = new Map(), acoes = new Map();
    for (const [g, s] of [['con', 'con'], ['ind', 'ind']]) {
      try { dreAcumulada(await membro(url, arq('DRE_' + s)), docs, g, acc); } catch (e) { advert.push('ITR ' + a + ' DRE ' + s + ': ' + e.message); }
      try { dividaBalanco(await membro(url, arq('BPP_' + s)), docs, g, div); } catch (e) { advert.push('ITR ' + a + ' BPP ' + s + ': ' + e.message); }
    }
    try { caixaBalanco(await membro(url, arq('BPA_con')), docs, div); } catch (e) { advert.push('ITR ' + a + ' BPA: ' + e.message); }
    try { acoesItr(await membro(url, arq('composicao_capital')), docs, acoes); } catch (e) { advert.push('ITR ' + a + ' capital: ' + e.message); }
    for (const [c, d] of docs) {
      const e = acc.get(c);
      const anoRef = Number(d.ref.slice(0, 4));
      const dfp = empresas[c]?.a?.[String(anoRef - 1)];
      const ltm = e ? dozeMeses(e, dfp) : {};
      const reg = em(c);
      if (Object.keys(ltm).length) reg.ltm = limpa({ ate: d.ref, form: 'ITR', rec: r0(ltm.rec), luc: r0(ltm.luc), ebit: r0(ltm.ebit) });
      if (acoes.get(c) > 0) reg.acoes = { n: r0(escalaAcoes(acoes.get(c), c)), data: d.ref };
      const dv = div.get(c);
      if (dv && (dv.curto != null || dv.longo != null)) reg.divida = limpa({ data: d.ref, curto: r0(dv.curto), longo: r0(dv.longo), deb: r0(dv.deb), cx: r0(dv.cx) });
      if (/^https:\/\/www\.rad\.cvm\.gov\.br\//.test(d.link)) reg.doc = { form: 'ITR', ref: d.ref, em: d.receb, link: d.link };
      if (!Object.keys(reg).length) delete extras[c];
    }
    console.log('ITR', a, 'companhias:', docs.size);
  }

  // FRE: free float, acionistas e remuneração.
  for (const a of [ano, ano - 1]) {
    const url = BASE + '/FRE/DADOS/fre_cia_aberta_' + a + '.zip', arq = (p) => 'fre_cia_aberta_' + p + '_' + a + '.csv';
    const txt = {};
    for (const p of ['distribuicao_capital', 'posicao_acionaria', 'remuneracao_total_orgao']) {
      try { txt[p] = await membro(url, arq(p)); } catch (e) { advert.push('FRE ' + a + ' ' + p + ': ' + e.message); }
    }
    const presentes = Object.values(txt); if (!presentes.length) continue;
    for (const [p, t] of Object.entries(txt)) console.log('FRE', a, p, 'colunas:', cabecalho(t).join(';'));
    const v = versoesFre(presentes);
    const ff = new Map(), ac = new Map(), rem = new Map();
    if (txt.distribuicao_capital) freeFloat(txt.distribuicao_capital, v, ff);
    if (txt.posicao_acionaria) acionistas(txt.posicao_acionaria, v, ac);
    if (txt.remuneracao_total_orgao) remuneracao(txt.remuneracao_total_orgao, v, rem, hoje);
    for (const [c, x] of ff) if (!extras[c]?.ff) em(c).ff = x;
    for (const [c, x] of ac) if (!extras[c]?.acionistas && x.length) em(c).acionistas = x;
    for (const [c, x] of rem) if (!extras[c]?.remuneracao && x.length) em(c).remuneracao = x;
    console.log('FRE', a, 'free float:', ff.size, 'acionistas:', ac.size, 'remuneração:', rem.size);
  }

  // IPE: próxima assembleia convocada.
  try {
    const ag = new Map();
    assembleias(await membro(BASE + '/IPE/DADOS/ipe_cia_aberta_' + ano + '.zip', 'ipe_cia_aberta_' + ano + '.csv'), ag, hoje);
    if (agora.getUTCMonth() === 11) {
      try { assembleias(await membro(BASE + '/IPE/DADOS/ipe_cia_aberta_' + (ano + 1) + '.zip', 'ipe_cia_aberta_' + (ano + 1) + '.csv'), ag, hoje); } catch { /* ano seguinte ainda sem arquivo */ }
    }
    for (const [c, x] of ag) em(c).assembleia = x;
    console.log('IPE assembleias convocadas:', ag.size);
  } catch (e) { advert.push('IPE: ' + e.message); }

  // Bacen IF.data: bancos listados (setor CVM de bancos).
  const listadosBanco = new Map();
  const cnpjsListados = new Set(Object.values(tickers));
  for (const [c, e] of Object.entries(empresas)) if (cnpjsListados.has(c) && /banco|intermedia..o financeira/.test(norm(e.s) + ' ' + norm(e.n))) listadosBanco.set(c, e.n);
  try {
    const bc = await bancos(listadosBanco, hoje, advert);
    for (const [c, x] of bc) em(c).banco = x;
  } catch (e) { advert.push('IF.data: ' + e.message); }
  // Se o Bacen não respondeu nesta rodada, mantém os indicadores de bancos da rodada anterior.
  if (![...listadosBanco.keys()].some((c) => extras[c]?.banco)) {
    try {
      const ant = JSON.parse(fs.readFileSync(SAIDA, 'utf8'));
      let n0 = 0;
      for (const c of listadosBanco.keys()) { const x = ant?.empresas?.[c]?.banco; if (x) { em(c).banco = x; n0++; } }
      if (n0) advert.push('IF.data sem resposta: indicadores de ' + n0 + ' bancos mantidos da rodada anterior');
    } catch { /* sem arquivo anterior */ }
  }

  const usados = new Set(Object.keys(extras));
  const tk = Object.fromEntries(Object.entries(tickers).filter(([, c]) => usados.has(c)));
  const n = (k) => Object.values(extras).filter((x) => x[k]).length;
  const resumo = { empresas: usados.size, ltm: n('ltm'), divida: n('divida'), free_float: n('ff'), acionistas: n('acionistas'), remuneracao: n('remuneracao'), assembleia: n('assembleia'), bancos: n('banco'), codigos: Object.keys(codigos).length };
  if (resumo.ltm < 100 || resumo.free_float < 100) throw Error('Coleta incompleta: ' + JSON.stringify(resumo) + ' · ' + advert.slice(0, 6).join(' | '));
  const out = {
    versao: 1, gerado_em: agora.toISOString(),
    fontes: { itr: BASE + '/ITR/DADOS/', fre: BASE + '/FRE/DADOS/', ipe: BASE + '/IPE/DADOS/', ifdata: IFDATA, fca: 'cvm-historico.json (FCA)' },
    unidade: 'reais (escala MIL convertida); percentuais em %',
    campos: {
      ltm: 'receita, lucro e EBIT dos últimos 12 meses (DFP anterior + acumulado do ITR − mesmo período do ano anterior)',
      acoes: 'ações do último ITR (total − tesouraria)', divida: 'empréstimos de curto (2.01.04) e longo prazo (2.02.01), debêntures (contas-folha) e caixa (1.01.01 + 1.01.02)',
      ff: 'ações em circulação (FRE)', acionistas: 'maiores acionistas diretos (FRE)', remuneracao: 'remuneração total por órgão no último exercício encerrado (FRE)',
      assembleia: 'próxima assembleia com edital publicado (IPE)', banco: 'Bacen IF.data, conglomerado prudencial: Basileia, capital principal, eficiência e carteira de crédito',
      codigos: 'código sem negócio → código atual; renome/classe = mesmo CNPJ, fusao = outra empresa',
    },
    resumo, advertencias: advert.slice(0, 40), codigos, tickers: tk, empresas: extras,
  };
  fs.writeFileSync(SAIDA, JSON.stringify(out));
  console.log('fichas-extras-br:', JSON.stringify(resumo), (fs.statSync(SAIDA).size / 1e6).toFixed(2), 'MB');
}
if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { mapearCodigos, ultimosItr, dreAcumulada, dozeMeses, dividaBalanco, caixaBalanco, acoesItr, versoesFre, freeFloat, acionistas, remuneracao, assembleias, indicadoresBanco, porInstituicao, trimestres, FUSOES };
