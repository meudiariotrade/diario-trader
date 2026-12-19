'use strict';
// v1633 — Dados oficiais dos FIIs: CVM (Informe Mensal e Trimestral) e B3 (rendimentos com data com).
// Roda no GitHub Actions e grava dados-publicos/fiis-cvm.json. Nada de Supabase.
//  · Informe Mensal: segmento, mandato, gestão, administrador, VP por cota, PL, cotistas, taxa de administração,
//    rentabilidade e DY do mês (últimos 13 meses).
//  · Informe Trimestral: imóveis (área, vacância, inadimplência, % da receita) e vacância ponderada pela área;
//    contratos (vencimento e indexador) e ativos financeiros (CRIs) quando a CVM traz.
//  · B3: rendimentos por cota com data com, pagamento e eventos em cotas (desdobramento/grupamento).
const fs = require('node:fs');
const path = require('node:path');
const L = require('./fichas-lib.cjs');

const ROOT = path.resolve(__dirname, '..');
const SAIDA = path.resolve(process.env.FIIS_CVM_SAIDA || path.join(ROOT, 'dados-publicos', 'fiis-cvm.json'));
const AMOSTRA = !!process.env.FICHAS_AMOSTRA;
const FII = 'https://dados.cvm.gov.br/dados/FII/DOC';
const B3F = 'https://sistemaswebb3-listados.b3.com.br/fundsProxy/fundsCall/';
const { norm, cnpj, r0, r2, r4, limpa, numero, linhas, cabecalho, coluna } = L;

/** ISIN de cota de FII → ticker (BRHGLGCTF004 → HGLG11). */
function tickerIsin(isin) {
  const s = String(isin || '').toUpperCase().trim();
  const m = s.match(/^BR([A-Z0-9]{4})CTF\d{3}$/) || s.match(/^BR([A-Z0-9]{4})(?:R|CT)/);
  return m ? m[1] + '11' : '';
}

/** Informe mensal: geral (cadastro) + complemento (números). Saída: Map cnpj → {tk, cad, meses: Map ref → {...}} */
function mensal(geral, comp, saida) {
  const cg = cabecalho(geral), cc = cabecalho(comp);
  if (AMOSTRA) { console.log('Mensal geral colunas:', cg.join(';')); console.log('Mensal complemento colunas:', cc.join(';')); }
  const G = {
    cnpj: coluna(cg, /^cnpj/), ref: coluna(cg, /data.?referencia/), ver: coluna(cg, /^versao/), isin: coluna(cg, /isin/), nome: coluna(cg, /^nome.?fundo/),
    seg: coluna(cg, /segmento/), mand: coluna(cg, /mandato/), gest: coluna(cg, /tipo.?gestao/), adm: coluna(cg, /^nome.?administrador/), pub: coluna(cg, /publico/),
    cotas: coluna(cg, /quantidade.?cotas|cotas.?emitidas/), cnpjAdm: coluna(cg, /cnpj.?administrador/),
  };
  const C = {
    cnpj: coluna(cc, /^cnpj/), ref: coluna(cc, /data.?referencia/), ver: coluna(cc, /^versao/), cot: coluna(cc, /^total.?numero.?cotistas/),
    pl: coluna(cc, /^patrimonio.?liquido/), ativo: coluna(cc, /^valor.?ativo/), vp: coluna(cc, /valor.?patrimonial.?cota/), cotas: coluna(cc, /cotas.?emitidas/),
    tx: coluna(cc, /taxa.?administra/), rent: coluna(cc, /rentabilidade.?efetiva/), rpat: coluna(cc, /rentabilidade.?patrimonial/), dy: coluna(cc, /dividend.?yield/), amort: coluna(cc, /amortiza/),
  };
  const ult = (txt, K) => { const v = new Map(); for (const r of linhas(txt)) { const k = cnpj(r[K.cnpj]) + '|' + r[K.ref], n = Number(r[K.ver]) || 0; if (n >= (v.get(k) || 0)) v.set(k, n); } return v; };
  const vg = ult(geral, G), vc = ult(comp, C);
  for (const r of linhas(geral)) {
    const c = cnpj(r[G.cnpj]); if (c.length !== 14) continue;
    if (G.ver && (Number(r[G.ver]) || 0) !== vg.get(c + '|' + r[G.ref])) continue;
    const tk = tickerIsin(r[G.isin]); const e = saida.get(c) || { meses: new Map() };
    if (tk && (!e.tk || r[G.ref] >= (e.cadRef || ''))) e.tk = tk;
    if (!e.cadRef || r[G.ref] >= e.cadRef) {
      e.cadRef = r[G.ref];
      e.cad = limpa({ nome: String(r[G.nome] || '').trim().slice(0, 90), seg: String(r[G.seg] || '').trim().slice(0, 40), mand: String(r[G.mand] || '').trim().slice(0, 40), gest: String(r[G.gest] || '').trim().slice(0, 20), adm: String(r[G.adm] || '').trim().slice(0, 80), pub: String(r[G.pub] || '').trim().slice(0, 40), cotas: r0(numero(r[G.cotas])) });
    }
    saida.set(c, e);
  }
  for (const r of linhas(comp)) {
    const c = cnpj(r[C.cnpj]); const e = saida.get(c); if (!e) continue;
    if (C.ver && (Number(r[C.ver]) || 0) !== vc.get(c + '|' + r[C.ref])) continue;
    const ref = String(r[C.ref]).slice(0, 7); if (!/^\d{4}-\d{2}$/.test(ref)) continue;
    // Percentuais da CVM vêm em fração (0,0085) ou em % (0,85): normalizo para % pelo tamanho.
    const pctN = (v) => { const n = numero(v); return n == null ? undefined : Math.abs(n) < 0.3 ? n * 100 : n; };
    e.meses.set(ref, limpa({ m: ref, vp: r4(numero(r[C.vp])), pl: r0(numero(r[C.pl])), cot: r0(numero(r[C.cot])), cotas: r0(numero(r[C.cotas])), tx: r4(pctN(r[C.tx])), rent: r4(pctN(r[C.rent])), dy: r4(pctN(r[C.dy])), amort: r4(pctN(r[C.amort])) }));
  }
}

/** Informe mensal (ativo e passivo): composição da carteira em % do ativo → tipo (Tijolo, Papel, FOF, Híbrido).
 *  O segmento que o administrador declara à CVM (o mesmo que os sites copiam) muitas vezes é genérico ou errado
 *  (MXRF11 declara "Logística"); a composição mostra o que o fundo tem de fato. */
const GRUPO_ATIVO = [
  ['papel', /(^|_)cri($|_)|certificado.?receb|(^|_)lci($|_)|(^|_)lig($|_)|letras.?(de.?)?credito|debentur|titulos.?privados|cepac|fidc|notas.?promiss/],
  ['fii', /cotas?.?(de.?)?(fii|fundos?.?(de.?investimento.?)?imobiliario)/],
  ['imovel', /imove|terreno|direitos?.?reais|benfeitori|participac.*(sociedade|spe)/],
  ['liquidez', /disponibilidade|titulos.?publicos|renda.?fixa|tesouro|fundos?.?(de.?)?(renda|di|curto)|caixa|aplicac/],
];
function composicao(texto, saida) {
  const cab = cabecalho(texto);
  if (AMOSTRA) console.log('Mensal ativo/passivo colunas:', cab.join(';'));
  const K = { cnpj: coluna(cab, /^cnpj/), ref: coluna(cab, /data.?referencia/), ver: coluna(cab, /^versao/) };
  const cols = cab.map((c) => [c, norm(c)]).filter(([, n]) => !/^(cnpj|data|versao|total|tipo)/.test(n) && !/passivo|rendimento|taxa|provis|obrigac|pagar|receber|adiantamento|outros.?valores|patrimonio|amortiz|resultado|distribuir/.test(n))
    .map(([c, n]) => [c, (GRUPO_ATIVO.find(([, re]) => re.test(n)) || ['outros'])[0]]);
  const ult = new Map();
  for (const r of linhas(texto)) { const c = cnpj(r[K.cnpj]); const k = r[K.ref] + '|' + String(Number(r[K.ver]) || 0).padStart(4, '0'); if (!ult.has(c) || k > ult.get(c)) ult.set(c, k); }
  for (const r of linhas(texto)) {
    const c = cnpj(r[K.cnpj]); if (ult.get(c) !== r[K.ref] + '|' + String(Number(r[K.ver]) || 0).padStart(4, '0')) continue;
    const g = { papel: 0, fii: 0, imovel: 0, liquidez: 0, outros: 0 };
    for (const [col, grupo] of cols) { const v = numero(r[col]); if (v > 0) g[grupo] += v; }
    const tot = Object.values(g).reduce((a, b) => a + b, 0); if (!(tot > 0)) continue;
    const pc = Object.fromEntries(Object.entries(g).map(([k, v]) => [k, r2((v / tot) * 100)]));
    const tipo = pc.fii >= 50 ? 'FOF' : pc.papel >= 55 ? 'Papel' : pc.imovel >= 55 ? 'Tijolo' : pc.imovel + pc.papel + pc.fii >= 40 ? 'Híbrido' : '';
    saida.set(c, limpa({ ref: String(r[K.ref]).slice(0, 7), ...pc, tipo }));
  }
}

/** Informe trimestral: imóveis (área e % do investido) + desempenho (vacância, inadimplência, % da receita) e inquilinos. */
function trimestral(zip, saida) {
  const nomes = zip.nomes;
  if (AMOSTRA) console.log('Trimestral arquivos:', nomes.join(', '));
  const ler = (re) => { const n = nomes.find((x) => re.test(x)); if (!n) return null; try { return zip.ler(n, 'windows-1252'); } catch { return null; } };
  const pct = (v) => { const n = numero(v); return n == null ? undefined : Math.abs(n) <= 1.0001 && /[.,]/.test(String(v)) ? n * 100 : n; };
  const ultimo = (txt, K) => { const v = new Map(); for (const r of linhas(txt)) { const c = cnpj(r[K.cnpj]); const k = r[K.ref] + '|' + String(Number(r[K.ver]) || 0).padStart(4, '0'); if (!v.has(c) || k > v.get(c)) v.set(c, k); } return v; };
  const ok = (r, K, v) => v.get(cnpj(r[K.cnpj])) === r[K.ref] + '|' + String(Number(r[K.ver]) || 0).padStart(4, '0');
  const chave = (s) => norm(s).replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 60);
  const imv = ler(/_imovel_\d{4}\.csv$/i);
  if (imv) {
    const cab = cabecalho(imv);
    if (AMOSTRA) console.log('Trimestral imóvel colunas:', cab.join(';'));
    const K = { cnpj: coluna(cab, /^cnpj/), ref: coluna(cab, /data.?referencia/), ver: coluna(cab, /^versao/), nome: coluna(cab, /^nome.?imovel|^nome$/), area: coluna(cab, /^area/), alien: coluna(cab, /alienacao/), pinv: coluna(cab, /total.?investido/), ppl: coluna(cab, /imovel.?pl|_pl$/) };
    const v = ultimo(imv, K);
    for (const r of linhas(imv)) {
      if (!ok(r, K, v) || (K.alien && String(r[K.alien] || '').trim())) continue;
      const c = cnpj(r[K.cnpj]); const e = saida.get(c) || { ref: r[K.ref], imoveis: [] };
      e.imoveis.push(limpa({ nome: String(r[K.nome] || '').trim().slice(0, 70), area: r0(numero(r[K.area])), pinv: r2(pct(r[K.pinv])), ppl: r2(pct(r[K.ppl])) }));
      saida.set(c, e);
    }
  }
  const des = ler(/imovel_desempenho.*\.csv$/i) || ler(/imovel_renda_acabado(?!_contrato|_inquilino).*\.csv$/i);
  if (des && /vacancia/i.test(cabecalho(des).join(';').normalize('NFD'))) { // o formato de 2026 (CVM 175) não traz vacância
    const cab = cabecalho(des);
    if (AMOSTRA) console.log('Trimestral desempenho colunas:', cab.join(';'));
    const K = { cnpj: coluna(cab, /^cnpj/), ref: coluna(cab, /data.?referencia/), ver: coluna(cab, /^versao/), nome: coluna(cab, /nome/), vac: coluna(cab, /vacancia/), inad: coluna(cab, /inadimpl/), rec: coluna(cab, /receita/) };
    const v = ultimo(des, K);
    for (const r of linhas(des)) {
      if (!ok(r, K, v)) continue;
      const c = cnpj(r[K.cnpj]); const e = saida.get(c) || saida.set(c, { ref: r[K.ref], imoveis: [] }).get(c);
      const k = chave(r[K.nome]); let i = e.imoveis.find((x) => chave(x.nome) === k);
      if (!i) { i = { nome: String(r[K.nome] || '').trim().slice(0, 70) }; e.imoveis.push(i); }
      const vac = r2(pct(r[K.vac])), inad = r2(pct(r[K.inad])), rec = r2(pct(r[K.rec]));
      if (vac != null) i.vac = vac; if (inad != null) i.inad = inad; if (rec != null) i.rec = rec;
    }
  }
  const inq = ler(/inquilino.*\.csv$/i);
  if (inq) {
    const cab = cabecalho(inq);
    if (AMOSTRA) console.log('Trimestral inquilino colunas:', cab.join(';'));
    const K = { cnpj: coluna(cab, /^cnpj/), ref: coluna(cab, /data.?referencia/), ver: coluna(cab, /^versao/), setor: coluna(cab, /setor|atividade|ramo/), pct: coluna(cab, /receitas?.?(do.?)?(fii|fundo)/) || coluna(cab, /percentual/) };
    const v = ultimo(inq, K);
    for (const r of linhas(inq)) {
      if (!ok(r, K, v)) continue;
      const c = cnpj(r[K.cnpj]); const e = saida.get(c); if (!e) continue;
      const st = String(r[K.setor] || '').trim().slice(0, 40); const p = pct(r[K.pct]); if (!st || !(p > 0)) continue;
      (e.setores = e.setores || {})[st] = (e.setores[st] || 0) + p;
    }
  }
  for (const e of saida.values()) {
    const com = e.imoveis.filter((x) => x.vac != null);
    const peso = (x) => x.area > 0 ? x.area : x.rec > 0 ? x.rec : x.pinv > 0 ? x.pinv : 0;
    const at = com.reduce((s, x) => s + peso(x), 0);
    if (at > 0) e.vac = r2(com.reduce((s, x) => s + peso(x) * x.vac, 0) / at);
    const ci = e.imoveis.filter((x) => x.inad != null && x.rec > 0);
    const rt = ci.reduce((s, x) => s + x.rec, 0);
    if (rt > 0) e.inad = r2(ci.reduce((s, x) => s + x.rec * x.inad, 0) / rt);
    e.imoveis = e.imoveis.sort((a, b) => (b.rec || 0) - (a.rec || 0) || (b.pinv || 0) - (a.pinv || 0) || (b.area || 0) - (a.area || 0)).slice(0, 15);
    if (e.setores) e.setores = Object.entries(e.setores).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, x]) => ({ setor: k, pct: r2(x) }));
  }
  const atv = ler(/_ativo_\d{4}\.csv$/i);
  if (atv) {
    const cab = cabecalho(atv); if (AMOSTRA) console.log('Trimestral ativo colunas:', cab.join(';'));
    const K = { cnpj: coluna(cab, /^cnpj/), ref: coluna(cab, /data.?referencia/), ver: coluna(cab, /^versao/), tipo: coluna(cab, /^tipo/), emissor: coluna(cab, /^emissor/), nome: coluna(cab, /^nome.?ativo/), venc: coluna(cab, /vencimento/), valor: coluna(cab, /^valor/) };
    const v = ultimo(atv, K);
    for (const r of linhas(atv)) {
      if (!ok(r, K, v)) continue;
      const c = cnpj(r[K.cnpj]);
      const x = limpa({ nome: String(r[K.nome] || r[K.emissor] || '').trim().slice(0, 60), emissor: String(r[K.emissor] || '').trim().slice(0, 50), tipo: String(r[K.tipo] || '').trim().slice(0, 30), venc: L.dataIso(r[K.venc]), valor: r0(numero(r[K.valor])) });
      if (!(x.valor > 0) || !x.nome) continue;
      const e = saida.get(c) || saida.set(c, { ref: r[K.ref], imoveis: [] }).get(c);
      (e.ativos = e.ativos || []).push(x);
    }
    for (const e of saida.values()) if (e.ativos) e.ativos = e.ativos.sort((a, b) => b.valor - a.valor).slice(0, 12);
  }
}

/** B3 fundos: rendimentos (data com, pagamento, valor por cota) e eventos em cotas. */
function rendimentosB3(sup, desde) {
  const s = Array.isArray(sup) ? sup[0] : sup;
  const daCota = (x) => !x.isinCode || /CTF\d{3}$/.test(String(x.isinCode).toUpperCase());
  const rend = (s?.cashDividends || []).filter(daCota).map((x) => limpa({ com: L.dataIso(x.lastDatePrior), pag: L.dataIso(x.paymentDate), v: r4(numero(x.rate)), ref: String(x.relatedTo || '').trim().slice(0, 24), tipo: String(x.label || '').trim().slice(0, 20) }))
    .filter((x) => x.v > 0 && (x.com || x.pag || '') >= desde).sort((a, b) => (b.com || b.pag || '').localeCompare(a.com || a.pag || '')).slice(0, 26);
  const spl = (s?.stockDividends || []).map((x) => limpa({ tipo: String(x.label || '').trim().slice(0, 24), com: L.dataIso(x.lastDatePrior), f: r4(numero(x.factor)) })).filter((x) => x.tipo).slice(0, 6);
  return { rend, spl };
}

async function main() {
  const agora = new Date(), ano = agora.getUTCFullYear(), advert = [];
  const desde = new Date(agora.getTime() - 400 * 864e5).toISOString().slice(0, 10);
  let anterior = null; try { anterior = JSON.parse(fs.readFileSync(SAIDA, 'utf8')); } catch { /* primeira rodada */ }
  const fundos = new Map(), comp = new Map();
  for (const a of [ano - 1, ano]) {
    try {
      const zip = await L.baixarZip(FII + '/INF_MENSAL/DADOS/inf_mensal_fii_' + a + '.zip');
      if (AMOSTRA) console.log('Mensal', a, 'arquivos:', zip.nomes.join(', '));
      mensal(zip.ler(/geral.*\.csv$/i, 'windows-1252'), zip.ler(/complemento.*\.csv$/i, 'windows-1252'), fundos);
      try { composicao(zip.ler(/ativo_passivo.*\.csv$/i, 'windows-1252'), comp); } catch (e) { advert.push('Ativo/passivo ' + a + ': ' + e.message); }
    } catch (e) { advert.push('Informe mensal ' + a + ': ' + e.message); }
  }
  console.log('Informe mensal: fundos', fundos.size, 'com ticker', [...fundos.values()].filter((x) => x.tk).length);
  const tri = new Map();
  for (const a of [ano, ano - 1]) {
    if (tri.size) break;
    try { trimestral(await L.baixarZip(FII + '/INF_TRIMESTRAL/DADOS/inf_trimestral_fii_' + a + '.zip'), tri); } catch (e) { advert.push('Informe trimestral ' + a + ': ' + e.message); }
  }
  console.log('Informe trimestral: fundos com imóveis', tri.size);

  const out = {};
  for (const [c, e] of fundos) {
    if (!e.tk) continue;
    const meses = [...e.meses.values()].sort((a, b) => b.m.localeCompare(a.m)).slice(0, 13);
    if (!meses.length) continue;
    const t = tri.get(c);
    const reg = limpa({ cnpj: c, ...e.cad, meses, comp: comp.get(c), tri: t ? limpa({ ref: t.ref, vac: t.vac, inad: t.inad, imoveis: t.imoveis, setores: t.setores, ativos: t.ativos }) : undefined });
    const ja = out[e.tk];
    if (!ja || (meses[0].pl || 0) > (ja.meses[0].pl || 0)) out[e.tk] = reg;
  }

  // B3: rendimentos dos FIIs que estão no app (fiis.json) e no informe.
  let alvo = [];
  try { alvo = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos', 'fiis.json'), 'utf8')).rows.map((r) => r.ticker).filter((t) => out[t]); } catch { alvo = Object.keys(out).slice(0, 250); }
  if (AMOSTRA) alvo = alvo.filter((t) => /^(HGLG|KNRI|MXRF|XPML|TRXF|KNCR|VISC|BTLG)11$/.test(t));
  let b3ok = 0;
  await L.emLotes(alvo, 3, 250, async (tk) => {
    try {
      const sup = await L.json(B3F + 'GetListedSupplementFunds/' + L.b64({ cnpj: out[tk].cnpj, identifierFund: tk.slice(0, 4), typeFund: 7 }), { headers: { Accept: 'application/json' }, ua: 'Mozilla/5.0 (DiarioTrader)' }, 3);
      if (AMOSTRA && tk === 'HGLG11') console.log('B3 fundos HGLG11:', JSON.stringify(sup).slice(0, 700));
      const x = rendimentosB3(sup, desde);
      if (x.rend.length) out[tk].rend = x.rend;
      if (x.spl.length) out[tk].spl = x.spl;
      b3ok++;
    } catch (e) { if (AMOSTRA) console.log('B3 fundos', tk, e.message); }
  });
  if (b3ok < 20 && anterior?.fundos) {
    let n0 = 0; for (const [tk, x] of Object.entries(anterior.fundos)) if (out[tk] && x.rend && !out[tk].rend) { out[tk].rend = x.rend; n0++; }
    if (n0) advert.push('B3 fundos sem resposta suficiente (' + b3ok + '): rendimentos de ' + n0 + ' FIIs mantidos da rodada anterior');
  }
  const n = (f) => Object.values(out).filter(f).length;
  const resumo = { fundos: Object.keys(out).length, com_segmento: n((x) => x.seg), com_vp: n((x) => x.meses[0]?.vp > 0), com_imoveis: n((x) => x.tri?.imoveis?.length), com_vacancia: n((x) => x.tri?.vac != null), com_composicao: n((x) => x.comp?.tipo), com_rendimentos: n((x) => x.rend?.length) };
  if (!AMOSTRA && resumo.com_vp < 100) throw Error('Coleta incompleta: ' + JSON.stringify(resumo) + ' · ' + advert.slice(0, 6).join(' | '));
  const saida = {
    versao: 1, gerado_em: agora.toISOString(),
    fontes: { mensal: FII + '/INF_MENSAL/DADOS/', trimestral: FII + '/INF_TRIMESTRAL/DADOS/', b3: 'B3 Fundos Listados (sistemaswebb3-listados)' },
    campos: {
      meses: 'Informe Mensal (m = mês): vp = valor patrimonial por cota (R$), pl, cot = cotistas, tx = taxa de administração (% do PL no mês), rent = rentabilidade efetiva, dy = dividend yield do mês (%)',
      comp: 'Informe Mensal (ativo): composição em % do ativo (imovel, papel, fii, liquidez, outros) e tipo calculado (Tijolo ≥ 55% em imóveis, Papel ≥ 55% em recebíveis, FOF ≥ 50% em cotas de FII, senão Híbrido)',
      tri: 'Informe Trimestral: imóveis (área m², pinv = % do investido, vac e inad em %, rec = % da receita), vac ponderada pela área, inad ponderada pela receita, setores dos inquilinos e maiores ativos financeiros',
      rend: 'B3: rendimentos por cota (com = data com, pag = pagamento, v = R$ por cota)', spl: 'B3: eventos em cotas (f = fator)',
    },
    resumo, advertencias: advert.slice(0, 30), fundos: out,
  };
  fs.writeFileSync(SAIDA, JSON.stringify(saida));
  console.log('fiis-cvm:', JSON.stringify(resumo), (fs.statSync(SAIDA).size / 1e6).toFixed(2), 'MB');
  if (AMOSTRA) { console.log('advertências:', JSON.stringify(advert)); for (const t of ['HGLG11', 'MXRF11', 'XPML11', 'TRXF11', 'KNCR11']) { const x = out[t]; console.log(t, JSON.stringify(x ? { ...x, meses: x.meses?.slice(0, 2) } : null).slice(0, 2200)); } }
}
if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { tickerIsin, mensal, composicao, trimestral, rendimentosB3 };
