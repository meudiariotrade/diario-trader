'use strict';
// v1633 — Fichas completas das ações B3, só de fontes públicas oficiais (sem Supabase).
// Roda no GitHub Actions (a CVM recusa a rede da Cloudflare) e grava dados-publicos/fichas-completas-br.json.
//  · CVM ITR + DFP: receita, EBIT, lucro, dívida, caixa e patrimônio dos últimos 12 trimestres.
//  · CVM VLMO: compras e vendas de diretores, conselho, controlador e da própria companhia (tesouraria), mês a mês.
//  · CVM IPE: recompra, bonificação, desdobramento, grupamento, subscrição e avisos de proventos (12 meses).
//  · CVM Ofertas: debêntures registradas, com vencimento e remuneração quando a CVM traz.
//  · B3 Empresas Listadas: proventos com data com e pagamento, eventos em ações, subscrições e segmento.
// Nunca inventa valor: o que a fonte não traz fica fora do registro.
const fs = require('node:fs');
const path = require('node:path');
const L = require('./fichas-lib.cjs');
const { membro } = require('./cvm-historico.cjs'), { separadaDepois } = require('./cvm-12m.cjs');

const ROOT = path.resolve(__dirname, '..');
const DADOS = path.join(ROOT, 'dados-publicos');
const SAIDA = path.resolve(process.env.FICHAS_SAIDA || path.join(DADOS, 'fichas-completas-br.json'));
const AMOSTRA = !!process.env.FICHAS_AMOSTRA;
const CVM = 'https://dados.cvm.gov.br/dados';
const DOC = CVM + '/CIA_ABERTA/DOC';
const B3 = 'https://sistemaswebb3-listados.b3.com.br/listedCompaniesProxy/CompanyCall/';
const { norm, cnpj, r0, r4, limpa, numero, linhas, cabecalho, coluna } = L;
const MAX_TRI = 12;

/* ---------- Trimestres (ITR + DFP) ---------- */
const ordem = (r) => norm(r.ORDEM_EXERC).toUpperCase();
const escala = (r) => (String(r.ESCALA_MOEDA || '').toUpperCase() === 'MIL' ? 1000 : 1);
const fimTri = (d) => /-(03-31|06-30|09-30|12-31)$/.test(d || '');
const iniTri = (fim) => fim.slice(0, 5) + { '03': '01-01', '06': '04-01', '09': '07-01', '12': '10-01' }[fim.slice(5, 7)];
/** Versão mais nova de cada documento (CNPJ + data de referência). */
function versoesDoc(indice) {
  const v = new Map();
  for (const r of linhas(indice)) {
    const k = cnpj(r.CNPJ_CIA) + '|' + r.DT_REFER, n = Number(r.VERSAO) || 0;
    if (n >= (v.get(k) || 0)) v.set(k, n);
  }
  return v;
}
const docOk = (r, v) => Number(r.VERSAO) === v.get(cnpj(r.CNPJ_CIA) + '|' + r.DT_REFER);
function contaDre(r) {
  const cd = r.CD_CONTA, ds = norm(r.DS_CONTA);
  if (cd === '3.01') return 'rec';
  if (cd === '3.02' && /^custo/.test(ds)) return 'cpv'; // v1754
  if (cd === '3.10' && /operacoes descontinuadas/.test(ds)) return 'desc'; // v1758
  if (cd === '3.11') return 'luc';
  if (cd === '3.05' && /^resultado antes do resultado financeiro/.test(ds)) return 'ebit';
  if (/^3\.\d{2}$/.test(cd) && /^lucro.{0,25}(liquido|prejuizo).{0,40}periodo/.test(ds)) return 'luc2';
  return null;
}
/**
 * DRE do ITR → trimestres isolados (3 meses) e acumulado de 9 meses (para o 4º trimestre = DFP − 9 meses).
 * saida: Map cnpj → {grupo, q: {fim: {rec, ebit, luc}}, nove: {ano: {rec, ebit, luc}}}
 */
function dreTrimestres(texto, v, grupo, saida) {
  for (const r of linhas(texto)) {
    if (!docOk(r, v)) continue;
    const o = ordem(r); if (o !== 'ULTIMO' && o !== 'PENULTIMO') continue;
    const c = cnpj(r.CNPJ_CIA), cur = saida.get(c);
    if (cur && cur.grupo !== grupo) continue;
    const k = contaDre(r); if (!k) continue;
    const n = numero(r.VL_CONTA); if (n == null) continue;
    const fim = r.DT_FIM_EXERC, ini = r.DT_INI_EXERC; if (!fimTri(fim)) continue;
    const e = cur || { grupo, q: {}, nove: {} };
    const x = n * escala(r);
    if (ini === iniTri(fim)) (e.q[fim] = e.q[fim] || {})[k] = x;
    if (/-09-30$/.test(fim) && ini === fim.slice(0, 5) + '01-01') (e.nove[fim.slice(0, 4)] = e.nove[fim.slice(0, 4)] || {})[k] = x;
    saida.set(c, e);
  }
  for (const e of saida.values()) for (const g of [...Object.values(e.q), ...Object.values(e.nove)]) {
    if (g.luc == null && g.luc2 != null) g.luc = g.luc2;
    delete g.luc2;
  }
}
/** Balanço do ITR (data do documento): dívida bruta, caixa e patrimônio líquido. saida: Map cnpj → {fim: {...}} */
function balancoTrimestres(texto, v, lado, saida, grupos) {
  for (const r of linhas(texto)) {
    if (!docOk(r, v) || ordem(r) !== 'ULTIMO') continue;
    const c = cnpj(r.CNPJ_CIA), cd = r.CD_CONTA, ds = norm(r.DS_CONTA);
    const n = numero(r.VL_CONTA); if (n == null) continue;
    const fim = r.DT_FIM_EXERC || r.DT_REFER; if (!fimTri(fim)) continue;
    let k = null;
    if (lado === 'A' && (cd === '1.01.01' || cd === '1.01.02')) k = 'cx';
    else if (lado === 'P' && ((cd === '2.01.04' || cd === '2.02.01') && /emprestimo/.test(ds))) k = 'div';
    else if (lado === 'P' && /^2\.0[3-9]$/.test(cd) && /^patrimonio liquido/.test(ds)) k = 'pl';
    else if (lado === 'A' && cd === '1') k = 'at'; else if (lado === 'A' && cd === '1.01' && /^ativo circulante/.test(ds)) k = 'ac';
    else if (lado === 'P' && cd === '2.01' && /^passivo circulante/.test(ds)) k = 'pc';
    if (!k) continue;
    const g = grupos?.get(c); if (g && r.__grupo && g !== r.__grupo) continue;
    const e = saida.get(c) || {}; const q = e[fim] = e[fim] || {};
    q[k] = (k === 'pl' ? 0 : (q[k] || 0)) + n * escala(r);
    saida.set(c, e);
  }
}
/** v1758: o DFP separou negócio à venda? saida: Map cnpj+grupo → {ano: valor da linha 3.10}. */
function separadoNoAnual(texto, v, grupo, saida) {
  for (const r of linhas(texto)) {
    if (!docOk(r, v) || ordem(r) !== 'ULTIMO' || contaDre(r) !== 'desc') continue; const n = numero(r.VL_CONTA); if (n == null) continue;
    const k = cnpj(r.CNPJ_CIA) + grupo; saida.set(k, { ...saida.get(k), [r.DT_REFER.slice(0, 4)]: n * escala(r) });
  }
}
/** Junta trimestres isolados, 4º trimestre pelo DFP, balanços; últimos 12, do mais novo para o mais velho.
 *  v1758: negócio separado depois do DFP: o 4º trimestre desconta os 9 meses como foram entregues na época (regra em cvm-12m.cjs). */
function montarTrimestres(dre, bal, anual, sep) {
  const q = { ...(dre?.q || {}) };
  for (const [ano, refeito] of Object.entries(dre?.nove || {})) {
    const orig = dre.orig?.[ano], cs = (x) => ({ ...x, sep: x.desc || 0 }), nove = orig && separadaDepois(cs(refeito), cs(orig), { sep: sep?.[ano] }) ? orig : refeito;
    const a = anual?.[ano]; const fim = ano + '-12-31';
    if (!a || q[fim]) continue;
    const t = {};
    for (const k of ['rec', 'ebit', 'luc']) if (Number.isFinite(a[k]) && Number.isFinite(nove[k])) t[k] = a[k] - nove[k];
    if (Number.isFinite(a.cpv) && Number.isFinite(nove.cpv)) t.cpv = -a.cpv - nove.cpv; // o anual guarda o custo positivo
    if (Object.keys(t).length) { t.q4 = 1; q[fim] = t; }
  }
  const datas = new Set([...Object.keys(q), ...Object.keys(bal || {})]);
  for (const ano of Object.keys(anual || {})) if (q[ano + '-12-31'] || bal?.[ano + '-09-30']) datas.add(ano + '-12-31');
  const out = [];
  for (const fim of [...datas].sort().reverse()) {
    const t = q[fim] || {}, b = bal?.[fim] || (/-12-31$/.test(fim) ? (() => { const a = anual?.[fim.slice(0, 4)]; return a ? { div: a.div, cx: a.cx, pl: a.pl, at: a.at, ac: a.ac, pc: a.pc } : null; })() : null) || {};
    const reg = limpa({ t: fim, rec: r0(t.rec), ebit: r0(t.ebit), luc: r0(t.luc), div: r0(b.div), cx: r0(b.cx), pl: r0(b.pl), cpv: t.cpv ? r0(-t.cpv) : undefined, at: r0(b.at), ac: r0(b.ac), pc: r0(b.pc), q4: t.q4 });
    if (reg.rec == null && reg.luc == null) continue;
    out.push(reg);
    if (out.length >= MAX_TRI) break;
  }
  return out;
}

/* ---------- VLMO: negociação de administradores, controlador e da companhia ---------- */
function grupoCargo(s) {
  const t = norm(s);
  if (/tesour|propria companhia|^companhia|emissora/.test(t)) return 'cia';
  if (/control/.test(t)) return 'ctrl';
  if (/conselho de administra/.test(t)) return 'cons';
  if (/diretor/.test(t)) return 'dir';
  if (/fiscal/.test(t)) return 'fisc';
  return 'out';
}
/** CSV consolidado do VLMO → Map cnpj → Map mês → {c, v, g: {grupo: {c, v}}} (R$). */
function vlmo(texto, saida) {
  const cab = cabecalho(texto);
  const C = {
    cnpj: coluna(cab, /^cnpj/), ref: coluna(cab, /data.?referencia/), ver: coluna(cab, /^versao/), cargo: coluna(cab, /cargo/),
    mov: coluna(cab, /tipo.?movimentacao/), desc: coluna(cab, /descricao.?movimentacao/), op: coluna(cab, /tipo.?operacao|^operacao/), ativo: coluna(cab, /tipo.?ativo/),
    qtd: coluna(cab, /^quantidade/), preco: coluna(cab, /preco/), vol: coluna(cab, /^volume/), emp: coluna(cab, /^tipo.?empresa/),
  };
  if (AMOSTRA) console.log('VLMO colunas:', cab.join(';'), '→', JSON.stringify(C));
  if (!C.cnpj || !C.ref || !(C.op || C.mov)) throw Error('VLMO sem colunas esperadas: ' + cab.join(';'));
  if (AMOSTRA) {
    const cont = {}; let i = 0;
    for (const r of linhas(texto)) { if (i++ > 60000) break; for (const k of ['mov', 'desc', 'op', 'ativo', 'cargo', 'emp']) if (C[k]) { const v = String(r[C[k]] || '').slice(0, 40); const kk = k + ':' + v; cont[kk] = (cont[kk] || 0) + 1; } }
    console.log('VLMO valores:', JSON.stringify(Object.entries(cont).sort((a, b) => b[1] - a[1]).slice(0, 60)));
  }
  const ver = new Map();
  for (const r of linhas(texto)) { const k = cnpj(r[C.cnpj]) + '|' + r[C.ref]; const n = Number(r[C.ver]) || 0; if (n >= (ver.get(k) || 0)) ver.set(k, n); }
  for (const r of linhas(texto)) {
    const c = cnpj(r[C.cnpj]); if (c.length !== 14) continue;
    if (C.ver && (Number(r[C.ver]) || 0) !== ver.get(c + '|' + r[C.ref])) continue;
    if (C.mov && /saldo/.test(norm(r[C.mov]))) continue;
    if (C.desc && /saldo/.test(norm(r[C.desc]))) continue;
    if (C.ativo && r[C.ativo] && !/acao|acoes|unit|deposit/.test(norm(r[C.ativo]))) continue;
    if (C.emp && r[C.emp] && !/^companhia/.test(norm(r[C.emp]))) continue; // só ações da própria companhia (não da controladora nem de controladas)
    const op = norm([r[C.op], r[C.mov], r[C.desc]].filter(Boolean).join(' '));
    let lado = /compra|aquisicao|recompra/.test(op) && !/venda|alienacao/.test(norm(r[C.op] || '')) ? 'c' : /venda|alienacao/.test(op) ? 'v' : null; if (!lado) continue;
    if (/subscri|bonifica|desdobr|grupament|doacao|heranca|plano|outorga|remunera|exercicio de opc|emprestimo|aluguel|transferencia/.test(op)) continue; // só negócio a mercado
    let x = numero(r[C.vol]);
    if (!(x > 0)) { const q = numero(r[C.qtd]), p = numero(r[C.preco]); x = q > 0 && p > 0 ? q * p : null; }
    if (!(x > 0)) continue;
    const mes = String(r[C.ref]).slice(0, 7); if (!/^\d{4}-\d{2}$/.test(mes)) continue;
    const g = grupoCargo(C.cargo ? r[C.cargo] : '');
    const m = saida.get(c) || new Map(); const e = m.get(mes) || { c: 0, v: 0, r: 0, g: {} };
    (e.g[g] = e.g[g] || { c: 0, v: 0 })[lado] += x;
    // v1648: compra da própria companhia (tesouraria / programa de recompra) é recompra, não compra de insider:
    // vai para o campo r do mês (o grupo cia continua com c, como antes).
    if (lado === 'c' && (g === 'cia' || /recompra|tesouraria/.test(op))) lado = 'r';
    e[lado] = (e[lado] || 0) + x;
    m.set(mes, e); saida.set(c, m);
  }
}
function vlmoSaida(m) {
  return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 12).map(([mes, e]) => limpa({
    m: mes, c: r0(e.c), v: r0(e.v), r: r0(e.r) || undefined, // v1648: r = recompra da própria companhia (fora de c)
    g: Object.fromEntries(Object.entries(e.g).map(([k, x]) => [k, limpa({ c: r0(x.c) || undefined, v: r0(x.v) || undefined })]).filter(([, x]) => Object.keys(x).length)),
  }));
}

/* ---------- IPE: eventos societários ---------- */
const EVENTOS = [
  // v1648: "aquisição de ações" sozinho pegava "aquisição de ações de emissão da <outra empresa>" e OPA; recompra agora
  // exige recompra / próprias ações / ações de (sua) própria emissão / tesouraria.
  ['Recompra', /recompra|aquisicao de (suas )?proprias acoes|aquisicao de acoes (de emissao )?(da |de )?(sua )?propria (companhia|emissao)|aquisicao de acoes de (sua )?propria emissao|negociacao com (acoes|valores mobiliarios) de (sua )?propria emissao|acoes em tesouraria/],
  ['Cancelamento de ações', /cancelamento de acoes/],
  // v1644: notas de crédito e fusões e aquisições (telas CRPR e MA do Terminal).
  ['Rating', /\brating\b|classificacao de risco|agencia de classificacao|moody|fitch|standard ?(&|and) ?poor/],
  ['Fusões e aquisições', /\bfusao\b|incorporacao (de|da|do)|aquisicao (de|da|do) (participacao|controle|empresa|companhia|sociedade|ativos?|totalidade|acoes de emissao d)|alienacao (de|da|do)|venda (de|da|do) (participacao|controle|ativos?|subsidiaria|empresa)|combinacao de negocios|\bcisao\b|joint.?venture|oferta publica( voluntaria)?( parcial)? (de|para) aquisicao|desinvestimento/], // v1648: OPA voluntária/parcial também
  ['Desdobramento', /desdobr/],
  ['Grupamento', /grupament|agrupament|inplit/],
  ['Bonificação', /bonifica/],
  ['Subscrição', /subscri|aumento de capital/],
  ['Proventos', /juros sobre (o )?capital|dividend|proventos/],
];
// v1648: Art. 12 da ICVM 358/02 (RCVM 44/21) = acionista cruzando faixas de 5%; editais de imóveis e leilões não são M&A.
const NAO_MA = /participacao acionaria relevante|art\.? ?12\b|358\/0?2|44\/21|negociacao relevante|imovel|imoveis|leilao|debentur/;
function tipoEvento(txt) {
  const t = norm(txt);
  for (const [k, re] of EVENTOS) {
    if (!re.test(t)) continue;
    if (k === 'Recompra' && /letras? financeir|debentur|bonds?|notes|titulos de divida|cedulas?|nota comercial/.test(t)) continue; // recompra de dívida, não de ações
    // v1648: cancelamento de ações em tesouraria sem programa de recompra é cancelamento.
    if (k === 'Recompra' && /cancelamento (da totalidade )?(de|das) acoes/.test(t) && !/recompra|aquisicao de/.test(t)) continue;
    if (k === 'Fusões e aquisições' && NAO_MA.test(t) && !/oferta publica( voluntaria)?( parcial)? (de|para) aquisicao/.test(t)) continue; // OPA continua M&A
    return k;
  }
  return null;
}
function eventosIpe(texto, desde, saida) {
  const cab = cabecalho(texto);
  const C = { cnpj: coluna(cab, /^cnpj/), cat: coluna(cab, /^categoria/), tipo: coluna(cab, /^tipo$/), esp: coluna(cab, /^especie/), ass: coluna(cab, /^assunto/), ent: coluna(cab, /data.?entrega/), link: coluna(cab, /link/), ver: coluna(cab, /^versao/), prot: coluna(cab, /protocolo/) };
  if (AMOSTRA) console.log('IPE colunas:', cab.join(';'));
  for (const r of linhas(texto)) {
    const c = cnpj(r[C.cnpj]); if (c.length !== 14) continue;
    const d = L.dataIso(r[C.ent]); if (!d || d < desde) continue;
    const cat = norm(r[C.cat]);
    if (/assembleia|calendario|formulario|demonstra|informe|release|apresenta|valores mobiliarios negociados/.test(cat) && !/fato relevante|comunicado|aviso/.test(cat)) continue;
    const txt = [r[C.tipo], r[C.esp], r[C.ass]].filter(Boolean).join(' · ');
    const tipo = tipoEvento(txt); if (!tipo) continue;
    const link = String(r[C.link] || '').trim();
    const ls = saida.get(c) || [];
    const titulo = String(r[C.ass] || r[C.esp] || r[C.tipo] || '').replace(/\s+/g, ' ').trim().slice(0, 160);
    ls.push(limpa({ d, tipo, txt: titulo, cat: String(r[C.cat] || '').slice(0, 40), nivel: tipo === 'Rating' ? nivelRating(titulo) : undefined, link: /^https:\/\/www\.rad\.cvm\.gov\.br\//.test(link) ? link : undefined }));
    saida.set(c, ls);
  }
}
// v1648: nota de uma emissão (debênture, CRA, CRI, nota comercial) × nota da companhia (emissor).
const nivelRating = (txt) => (/debentur|\bcra\b|\bcri\b|emissao|nota comercial/.test(norm(txt)) ? 'emissão' : 'emissor');
const MAX_EV_TIPO = 20;
function eventosSaida(ls) {
  const vistos = new Set(), porTipo = {};
  // v1648: limite de 20 por tipo (antes eram 20 no total, e avisos de proventos tiravam rating e M&A da janela de 12 meses).
  return ls.sort((a, b) => b.d.localeCompare(a.d)).filter((e) => {
    const k = e.tipo + e.d + e.txt; if (vistos.has(k)) return false; vistos.add(k);
    porTipo[e.tipo] = (porTipo[e.tipo] || 0) + 1;
    return porTipo[e.tipo] <= MAX_EV_TIPO;
  });
}

/* ---------- CVM Ofertas: debêntures ---------- */
function debentures(zip, cnpjs, saida, hoje) {
  const tresAnos = String(Number(hoje.slice(0, 4)) - 3) + hoje.slice(4);
  const nomes = zip.nomes.filter((n) => /\.csv$/i.test(n));
  for (const nome of nomes) {
    let txt; try { txt = zip.ler(nome, 'windows-1252'); } catch { continue; }
    const cab = cabecalho(txt);
    if (AMOSTRA) console.log('Ofertas', nome, 'colunas:', cab.join(';'));
    const C = {
      cnpj: coluna(cab, /cnpj.?emissor|^cnpj$/), tipo: coluna(cab, /valor.?mobiliario|tipo.?ativo|^ativo$/), venc: coluna(cab, /vencimento/),
      data: coluna(cab, /data.?(registro|emissao|inicio)/), valor: coluna(cab, /valor.?total|volume/), idx: coluna(cab, /atualizacao.?monetaria|indexador/), juros: coluna(cab, /^juros|remunerac/), serie: coluna(cab, /^serie/), esp: coluna(cab, /especie/),
    };
    if (!C.cnpj || !C.tipo) continue;
    for (const r of linhas(txt)) {
      if (!/debentur/.test(norm(r[C.tipo]))) continue;
      const c = cnpj(r[C.cnpj]); if (!cnpjs.has(c)) continue;
      const venc = L.dataIso(r[C.venc]);
      const idx = [r[C.idx], r[C.juros]].map((x) => String(x || '').replace(/\s+/g, ' ').trim()).filter((x) => x && !/^(nao|n\/a|-)$/i.test(x)).join(' + ').slice(0, 70);
      const reg = limpa({ em: L.dataIso(r[C.data]), venc, valor: r0(numero(r[C.valor])), idx, serie: String(r[C.serie] || '').trim().slice(0, 12), esp: String(r[C.esp] || '').trim().slice(0, 30) });
      if (!reg.valor && !reg.venc) continue;
      if (reg.venc ? reg.venc < hoje : !(reg.em >= tresAnos)) continue; // sem vencimento na CVM (Res. 160): só as dos últimos 3 anos
      (saida.get(c) || saida.set(c, []).get(c)).push(reg);
    }
  }
}

/* ---------- v1644 · CVM Ofertas: ações, units e recibos (tela ECDR do Terminal) ---------- */
function ofertasAcoes(zip, saida, hoje) {
  const tresAnos = String(Number(hoje.slice(0, 4)) - 3) + hoje.slice(4);
  for (const nome of zip.nomes.filter((n) => /\.csv$/i.test(n))) {
    let txt; try { txt = zip.ler(nome, 'windows-1252'); } catch { continue; }
    const cab = cabecalho(txt);
    const C = {
      cnpj: coluna(cab, /cnpj.?emissor|^cnpj$/), emissor: coluna(cab, /nome.?emissor|^emissor$|razao.?social/), tipo: coluna(cab, /valor.?mobiliario|tipo.?ativo|^ativo$/),
      data: coluna(cab, /data.?(registro|inicio|emissao)/), valor: coluna(cab, /valor.?total|volume/), ini: coluna(cab, /oferta.?inicial|^ipo$/),
      oferta: coluna(cab, /tipo.?oferta|modalidade/), rito: coluna(cab, /rito/), sit: coluna(cab, /situacao|status/),
    };
    if (!C.cnpj || !C.tipo || !C.data) continue;
    for (const r of linhas(txt)) {
      const t = norm(r[C.tipo]);
      if (!/\bacoes\b|\bacao\b|\bunits?\b|certificado de deposito de acoes|recibo/.test(t) || /debentur|fundo|cotas?\b|cri\b|cra\b|nota comercial/.test(t)) continue;
      const d = L.dataIso(r[C.data]); if (!d || d < tresAnos) continue;
      // v1648: fora crowdfunding (ICVM 588 / RCVM 88), ofertas dispensadas de registro e fundos (FIA não é companhia listada).
      if (/\b5?88\b/.test(norm(r[C.rito])) || /dispensad/.test(norm(r[C.oferta])) || /\bfundo\b/.test(norm(r[C.emissor]))) continue;
      const ini = norm(r[C.ini]);
      saida.push(limpa({
        d, cnpj: cnpj(r[C.cnpj]) || undefined, emissor: String(r[C.emissor] || '').replace(/\s+/g, ' ').trim().slice(0, 70),
        ativo: String(r[C.tipo] || '').trim().slice(0, 40), valor: r0(numero(r[C.valor])), ipo: /^(s|sim|true|1)$/.test(ini) || undefined,
        tipo: String(r[C.oferta] || '').trim().slice(0, 40), rito: String(r[C.rito] || '').trim().slice(0, 30), situacao: String(r[C.sit] || '').trim().slice(0, 30),
      }));
    }
  }
}
function ofertasSaida(ls) {
  const vistos = new Set();
  return ls.sort((a, b) => b.d.localeCompare(a.d)).filter((o) => { const k = (o.cnpj || o.emissor) + o.d + (o.valor || ''); if (vistos.has(k)) return false; vistos.add(k); return true; }).slice(0, 200);
}

/* ---------- B3 Empresas Listadas ---------- */
async function b3Empresas() {
  const out = [];
  for (let pag = 1, total = 1; pag <= total && pag <= 60; pag++) {
    const j = await L.json(B3 + 'GetInitialCompanies/' + L.b64({ language: 'pt-br', pageNumber: pag, pageSize: 120 }), { headers: { Accept: 'application/json' }, ua: 'Mozilla/5.0 (DiarioTrader)' });
    total = j?.page?.totalPages || 1;
    out.push(...(j?.results || []));
  }
  return out;
}
const LABEL = (s) => { const t = norm(s); return /juros|jrs|jcp|cap\.? ?proprio/.test(t) ? 'JCP' : /rendimento/.test(t) ? 'Rendimento' : /dividend/.test(t) ? 'Dividendo' : String(s || '').trim().slice(0, 24); };
function proventosB3(sup, desde) {
  const s = Array.isArray(sup) ? sup[0] : sup;
  const prov = (s?.cashDividends || []).map((x) => limpa({
    tipo: LABEL(x.label), cl: L.classeIsin(x.isinCode), com: L.dataIso(x.lastDatePrior), pag: L.dataIso(x.paymentDate), ap: L.dataIso(x.approvedOn),
    v: r4(numero(x.rate)), ref: String(x.relatedTo || '').trim().slice(0, 24),
  })).filter((x) => x.v > 0 && (x.com || x.ap || '') >= desde).sort((a, b) => (b.com || b.ap || '').localeCompare(a.com || a.ap || '')).slice(0, 60);
  const spl = (s?.stockDividends || []).map((x) => limpa({ tipo: String(x.label || '').trim().slice(0, 24), cl: L.classeIsin(x.isinCode), com: L.dataIso(x.lastDatePrior), ap: L.dataIso(x.approvedOn), f: r4(numero(x.factor)) }))
    .filter((x) => x.tipo).sort((a, b) => (b.com || b.ap || '').localeCompare(a.com || a.ap || '')).slice(0, 12);
  const sub = (s?.subscriptions || []).map((x) => limpa({ cl: L.classeIsin(x.isinCode), com: L.dataIso(x.lastDatePrior), ap: L.dataIso(x.approvedOn), pct: r4(numero(x.percentage)), preco: r4(numero(x.priceUnit)), periodo: String(x.tradingPeriod || x.subscriptionDate || '').trim().slice(0, 40) }))
    .sort((a, b) => (b.com || b.ap || '').localeCompare(a.com || a.ap || '')).slice(0, 8);
  return { prov, spl, sub };
}
/** v1699: lista completa de proventos da B3 (rota da página de cada empresa), para quem vem vazio no resumo (KLBN, CMIG). */
function proventosListaB3(j, desde) {
  const cl = { ON: '3', PN: '4', PNA: '5', PNB: '6', PNC: '7', PND: '8', UNT: '11', UNIT: '11' };
  return (j?.results || []).map((x) => { const porAcoes = numero(x.quotedPerShares) || 1; return limpa({
    tipo: LABEL(x.corporateAction), cl: cl[String(x.typeStock || '').trim().toUpperCase()], com: L.dataIso(x.lastDatePriorEx), ap: L.dataIso(x.dateApproval), v: r4((numero(x.valueCash) || 0) / porAcoes),
  }); }).filter((x) => x.v > 0 && x.cl && (x.com || x.ap || '') >= desde).sort((a, b) => (b.com || b.ap || '').localeCompare(a.com || a.ap || '')).slice(0, 60);
}
/** v1699: a B3 manda o CNPJ sem os zeros da frente (Banco do Brasil = "191"); sem completar, 80 empresas ficavam sem proventos. */
const cnpjB3 = (x) => { const c = cnpj(x); return c ? c.padStart(14, '0') : ''; };
function segmentoB3(det) {
  const d = Array.isArray(det) ? det[0] : det;
  const s = String(d?.industryClassification || '').replace(/\s*\/\s*/g, ' / ').trim();
  return s && s.split(' / ').length >= 2 ? s.slice(0, 120) : '';
}

/** v1699: códigos que o cadastro da CVM ainda não liga à companhia. */
const CNPJ_EXTRA = { CSNA3: '33042730000104', CMIN3: '08902291000115', MBRF3: '03853896000140', KLBN3: '89637490000145', KLBN4: '89637490000145' };
async function coletarTrimestres(ano, advert) {
  const dre = new Map(), bal = new Map(), sep = new Map();
  for (const a of [ano, ano - 1, ano - 2, ano - 3]) {
    const url = DOC + '/ITR/DADOS/itr_cia_aberta_' + a + '.zip', arq = (p) => 'itr_cia_aberta_' + (p ? p + '_' : '') + a + '.csv';
    let v; try { v = versoesDoc(await membro(url, arq(''))); } catch (e) { advert.push('ITR ' + a + ' índice: ' + e.message); continue; }
    for (const g of ['con', 'ind']) {
      const tmp = new Map();
      try { dreTrimestres(await membro(url, arq('DRE_' + g)), v, g, tmp); } catch (e) { advert.push('ITR ' + a + ' DRE ' + g + ': ' + e.message); }
      for (const [c, x] of tmp) {
        const cur = dre.get(c);
        if (cur && cur.grupo !== g) continue; // consolidado primeiro
        if (!cur) { dre.set(c, x); continue; }
        for (const [k, q] of Object.entries(x.q)) if (!cur.q[k]) cur.q[k] = q;
        for (const [k, q] of Object.entries(x.nove)) if (!cur.nove[k]) cur.nove[k] = q; else if (k === String(a)) (cur.orig = cur.orig || {})[k] = q; // como foi entregue na época
      }
    }
    for (const [lado, g] of [['A', 'BPA_con'], ['P', 'BPP_con'], ['A', 'BPA_ind'], ['P', 'BPP_ind']]) {
      const tmp = new Map();
      try { balancoTrimestres(await membro(url, arq(g)), v, lado, tmp); } catch (e) { advert.push('ITR ' + a + ' ' + g + ': ' + e.message); }
      const ind = g.endsWith('_ind');
      for (const [c, x] of tmp) {
        if (ind && dre.get(c)?.grupo === 'con') continue;
        const cur = bal.get(c) || {}; for (const [fim, q] of Object.entries(x)) cur[fim] = { ...q, ...(cur[fim] || {}) }; bal.set(c, cur);
      }
    }
    console.log('ITR', a, 'documentos:', v.size, 'companhias com DRE até aqui:', dre.size);
  }
  for (const a of [ano - 1, ano - 2, ano - 3]) { // v1758
    const url = DOC + '/DFP/DADOS/dfp_cia_aberta_' + a + '.zip', arq = (p) => 'dfp_cia_aberta_' + (p ? p + '_' : '') + a + '.csv';
    try { const v = versoesDoc(await membro(url, arq(''))); for (const g of ['con', 'ind']) separadoNoAnual(await membro(url, arq('DRE_' + g)), v, g, sep); } catch (e) { advert.push('DFP ' + a + ': ' + e.message); }
  }
  return { dre, bal, sep };
}
async function main() {
  const agora = new Date(), hoje = agora.toISOString().slice(0, 10), ano = agora.getUTCFullYear(), advert = [];
  const um = new Date(agora); um.setUTCFullYear(ano - 1); const haUmAno = um.toISOString().slice(0, 10);
  const dois = new Date(agora); dois.setUTCFullYear(ano - 2); const haDoisAnos = dois.toISOString().slice(0, 10);
  const hist = JSON.parse(fs.readFileSync(path.join(DADOS, 'cvm-historico.json'), 'utf8'));
  const tickers = hist.tickers || {}, empresas = hist.empresas || {};
  for (const [t, c] of Object.entries(CNPJ_EXTRA)) if (!tickers[t]) tickers[t] = c;
  const listados = new Set(Object.values(tickers));
  let anterior = null; try { anterior = JSON.parse(fs.readFileSync(SAIDA, 'utf8')); } catch { /* primeira rodada */ }
  const out = {}; const em = (c) => (out[c] = out[c] || {});

  // 1) Trimestres: ITR de 4 anos (o PENULTIMO de cada ITR cobre o ano anterior) + DFP para o 4º trimestre.
  const { dre, bal, sep } = await coletarTrimestres(ano, advert);
  for (const c of listados) {
    const tri = montarTrimestres(dre.get(c), bal.get(c), empresas[c]?.a, sep.get(c + dre.get(c)?.grupo));
    if (tri.length >= 2) em(c).tri = tri;
  }

  // 2) VLMO do ano e do anterior.
  const ins = new Map();
  for (const a of [ano, ano - 1]) {
    try {
      const zip = await L.baixarZip(DOC + '/VLMO/DADOS/vlmo_cia_aberta_' + a + '.zip');
      if (AMOSTRA) console.log('VLMO', a, 'arquivos:', zip.nomes.join(', '));
      const nome = zip.nomes.find((n) => /_con_\d{4}\.csv$/i.test(n)) || zip.nomes.find((n) => /\.csv$/i.test(n) && !/^vlmo_cia_aberta_\d{4}\.csv$/i.test(n));
      vlmo(zip.ler(nome, 'windows-1252'), ins);
    } catch (e) { advert.push('VLMO ' + a + ': ' + e.message); }
  }
  for (const [c, m] of ins) if (listados.has(c)) { const s = vlmoSaida(m); if (s.length) em(c).ins = s; }
  console.log('VLMO companhias:', ins.size);

  // 3) IPE: eventos dos últimos 12 meses.
  const evs = new Map();
  for (const a of [ano, ano - 1]) {
    try {
      const zip = await L.baixarZip(DOC + '/IPE/DADOS/ipe_cia_aberta_' + a + '.zip');
      eventosIpe(zip.ler(new RegExp('^ipe_cia_aberta_' + a + '\\.csv$', 'i'), 'windows-1252'), haUmAno, evs);
    } catch (e) { advert.push('IPE ' + a + ': ' + e.message); }
  }
  for (const [c, ls] of evs) if (listados.has(c)) em(c).ev = eventosSaida(ls);
  console.log('IPE companhias com eventos:', evs.size);

  // 4) Debêntures em circulação (CVM Ofertas).
  const deb = new Map(), ofs = [];
  for (const u of [CVM + '/OFERTA/DISTRIB/DADOS/oferta_distribuicao.zip']) {
    try { const zip = await L.baixarZip(u); if (AMOSTRA) console.log('Ofertas arquivos:', zip.nomes.join(', ')); debentures(zip, listados, deb, hoje); ofertasAcoes(zip, ofs, hoje); } catch (e) { advert.push('Ofertas: ' + e.message); }
  }
  const ofertas = ofertasSaida(ofs);
  console.log('Ofertas de ações (3 anos):', ofertas.length, 'IPOs:', ofertas.filter((o) => o.ipo).length);
  if (AMOSTRA) console.log('Ofertas de ações amostra:', JSON.stringify(ofertas.slice(0, 5)));
  for (const [c, ls] of deb) em(c).deb = ls.sort((a, b) => (a.venc || '9').localeCompare(b.venc || '9')).slice(0, 30);
  console.log('Debêntures companhias:', deb.size);

  // 5) B3: proventos, eventos em ações, subscrições e segmento.
  let b3ok = 0; const falhasB3 = [];
  try {
    const lista = await b3Empresas();
    const alvo = lista.filter((e) => listados.has(cnpjB3(e.cnpj)) && /^[A-Z][A-Z0-9]{3}$/.test(String(e.issuingCompany || '')));
    console.log('B3 empresas:', lista.length, 'listadas na base CVM:', alvo.length);
    const fazer = AMOSTRA ? alvo.filter((e) => /^(PETR|VALE|ITUB|BBAS|WEGE|TAEE|MGLU|BBSE|ITSA|SANB)$/.test(e.issuingCompany)) : alvo;
    await L.emLotes(fazer, 3, 250, async (e) => {
      const c = cnpjB3(e.cnpj); let veio = false;
      try {
        const sup = await L.json(B3 + 'GetListedSupplementCompany/' + L.b64({ issuingCompany: e.issuingCompany, language: 'pt-br' }), { headers: { Accept: 'application/json' }, ua: 'Mozilla/5.0 (DiarioTrader)' }, 3);
        const p = proventosB3(sup, haDoisAnos);
        if (AMOSTRA && e.issuingCompany === 'PETR') console.log('B3 suplemento PETR chaves:', JSON.stringify(Object.keys((Array.isArray(sup) ? sup[0] : sup) || {})), JSON.stringify((Array.isArray(sup) ? sup[0] : sup)?.cashDividends?.[0] || null));
        if (!p.prov.length && e.tradingName) try {
          p.prov = proventosListaB3(await L.json(B3 + 'GetListedCashDividends/' + L.b64({ language: 'pt-br', pageNumber: 1, pageSize: 60, tradingName: String(e.tradingName).replace(/[/.]/g, '').trim() }), { headers: { Accept: 'application/json' }, ua: 'Mozilla/5.0 (DiarioTrader)' }, 2), haDoisAnos);
        } catch (err) { if (falhasB3.length < 40) falhasB3.push(e.issuingCompany + ' lista: ' + err.message); }
        em(c).prov = p.prov; veio = true; // lista vazia = a B3 respondeu e não há proventos em 2 anos
        if (p.spl.length) em(c).spl = p.spl;
        if (p.sub.length) em(c).sub = p.sub;
        b3ok++;
      } catch (err) { if (falhasB3.length < 40) falhasB3.push(e.issuingCompany + ': ' + err.message); }
      if (!veio) for (const k of ['prov', 'spl', 'sub', 'seg']) if (anterior?.empresas?.[c]?.[k]) em(c)[k] = anterior.empresas[c][k]; // v1699: falhou só esta: mantém a rodada anterior
      try {
        const det = await L.json(B3 + 'GetDetail/' + L.b64({ codeCVM: String(e.codeCVM), language: 'pt-br' }), { headers: { Accept: 'application/json' }, ua: 'Mozilla/5.0 (DiarioTrader)' }, 3);
        const seg = segmentoB3(det); if (seg) em(c).seg = seg;
        if (AMOSTRA && e.issuingCompany === 'PETR') console.log('B3 detalhe PETR:', JSON.stringify(det).slice(0, 600));
      } catch (err) { if (AMOSTRA) console.log('B3 detalhe', e.issuingCompany, err.message); }
    });
  } catch (e) { advert.push('B3 listados: ' + e.message); }
  if (falhasB3.length) { advert.push('B3 sem resposta: ' + falhasB3.length); console.log('B3 falhas:', falhasB3.join(' | ')); }
  // Se a B3 não respondeu, mantém os dados da B3 da rodada anterior.
  if (b3ok < 30 && anterior?.empresas) {
    let n0 = 0;
    for (const [c, x] of Object.entries(anterior.empresas)) for (const k of ['prov', 'spl', 'sub', 'seg']) if (x[k] && !out[c]?.[k]) { em(c)[k] = x[k]; n0++; }
    if (n0) advert.push('B3 sem resposta suficiente (' + b3ok + '): ' + n0 + ' blocos mantidos da rodada anterior');
  }

  const usados = new Set(Object.keys(out));
  const tk = Object.fromEntries(Object.entries(tickers).filter(([, c]) => usados.has(c)));
  const n = (k) => Object.values(out).filter((x) => x[k]).length;
  const resumo = { empresas: usados.size, ofertas_acoes: ofertas.length, trimestres: n('tri'), insiders: n('ins'), eventos: n('ev'), debentures: n('deb'), proventos: n('prov'), eventos_acoes: n('spl'), subscricoes: n('sub'), segmento: n('seg') };
  if (!AMOSTRA && resumo.trimestres < 100) throw Error('Coleta incompleta: ' + JSON.stringify(resumo) + ' · ' + advert.slice(0, 6).join(' | '));
  const saida = {
    versao: 1, gerado_em: agora.toISOString(),
    fontes: { itr: DOC + '/ITR/DADOS/', vlmo: DOC + '/VLMO/DADOS/', ipe: DOC + '/IPE/DADOS/', ofertas: CVM + '/OFERTA/DISTRIB/DADOS/', b3: 'B3 Empresas Listadas (sistemaswebb3-listados)', dfp: 'cvm-historico.json (DFP)' },
    unidade: 'reais; proventos em R$ por ação',
    campos: {
      tri: 'trimestres isolados (t = fim do trimestre): receita, EBIT, lucro (ITR; q4 = DFP − 9 meses), dívida bruta (2.01.04 + 2.02.01), caixa (1.01.01 + 1.01.02) e patrimônio líquido; cpv custo das vendas, at ativo, ac e pc circulantes',
      ins: 'VLMO consolidado, por mês: compras (c) e vendas (v) em R$; g = por grupo (dir diretoria, cons conselho, ctrl controlador, fisc conselho fiscal, cia própria companhia/tesouraria, out outros)',
      ev: 'IPE (12 meses): recompra, cancelamento, rating, fusões e aquisições, desdobramento, grupamento, bonificação, subscrição e avisos de proventos',
      ofertas: 'CVM Ofertas (3 anos): ofertas de ações, units e recibos (d = registro/início, valor, ipo = oferta inicial, rito, situação)',
      deb: 'CVM Ofertas: debêntures registradas com vencimento futuro (em = registro/emissão, venc, valor, idx = remuneração)',
      prov: 'B3: proventos em dinheiro (tipo, cl = classe pelo ISIN, com = data com, pag = pagamento, ap = aprovação, v = R$ por ação)',
      spl: 'B3: eventos em ações (desdobramento, grupamento, bonificação; f = fator)', sub: 'B3: subscrições', seg: 'B3: setor / subsetor / segmento',
    },
    resumo, advertencias: advert.slice(0, 40), tickers: tk, empresas: out, ofertas,
  };
  fs.writeFileSync(SAIDA, JSON.stringify(saida));
  console.log('fichas-completas-br:', JSON.stringify(resumo), (fs.statSync(SAIDA).size / 1e6).toFixed(2), 'MB');
  if (AMOSTRA) console.log('advertências:', JSON.stringify(advert));
  if (AMOSTRA) for (const t of ['PETR4', 'VALE3', 'ITUB4', 'WEGE3', 'TAEE11', 'BBSE3']) { const c = tickers[t]; console.log(t, JSON.stringify(out[c] || null).slice(0, 1800)); }
}
if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { coletarTrimestres, separadoNoAnual, nivelRating, NAO_MA, versoesDoc, dreTrimestres, balancoTrimestres, montarTrimestres, vlmo, vlmoSaida, grupoCargo, eventosIpe, eventosSaida, tipoEvento, proventosB3, proventosListaB3, cnpjB3, CNPJ_EXTRA, segmentoB3, debentures, ofertasAcoes, ofertasSaida };
