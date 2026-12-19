'use strict';
// v1631 — Dados oficiais dos FIIs: CVM (Informe Mensal e Trimestral) e B3 (rendimentos com data com).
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

/** Informe trimestral: imóveis. Saída: Map cnpj → {ref, imoveis: [...], vac, inad} */
function trimestral(zip, saida) {
  const nomes = zip.nomes;
  if (AMOSTRA) console.log('Trimestral arquivos:', nomes.join(', '));
  const ler = (re) => { const n = nomes.find((x) => re.test(x)); if (!n) return null; try { return zip.ler(n, 'windows-1252'); } catch { return null; } };
  const imv = ler(/_imovel_\d{4}\.csv$/i) || ler(/imovel(?!.*(contrato|inquilino|alienacao|aquisicao)).*\.csv$/i);
  const versao = new Map();
  if (imv) {
    const cab = cabecalho(imv);
    if (AMOSTRA) console.log('Trimestral imóvel colunas:', cab.join(';'));
    const K = {
      cnpj: coluna(cab, /^cnpj/), ref: coluna(cab, /data.?referencia/), ver: coluna(cab, /^versao/), nome: coluna(cab, /^nome.?imovel|^nome$/), classe: coluna(cab, /classe/),
      area: coluna(cab, /^area/), vac: coluna(cab, /vacancia/), inad: coluna(cab, /inadimplencia/), rec: coluna(cab, /receita/), end: coluna(cab, /endereco/),
    };
    for (const r of linhas(imv)) { const k = cnpj(r[K.cnpj]); const ref = r[K.ref]; const n = Number(r[K.ver]) || 0; const v = versao.get(k); if (!v || ref > v.ref || (ref === v.ref && n > v.n)) versao.set(k, { ref, n }); }
    const pct = (v) => { const n = numero(v); return n == null ? undefined : Math.abs(n) <= 1.0001 && /[.,]/.test(String(v)) ? n * 100 : n; };
    for (const r of linhas(imv)) {
      const c = cnpj(r[K.cnpj]); const v = versao.get(c); if (!v || r[K.ref] !== v.ref || (Number(r[K.ver]) || 0) !== v.n) continue;
      const e = saida.get(c) || { ref: v.ref, imoveis: [] };
      e.imoveis.push(limpa({ nome: String(r[K.nome] || '').trim().slice(0, 70), classe: String(r[K.classe] || '').trim().slice(0, 40), area: r0(numero(r[K.area])), vac: r2(pct(r[K.vac])), inad: r2(pct(r[K.inad])), rec: r2(pct(r[K.rec])) }));
      saida.set(c, e);
    }
  }
  for (const e of saida.values()) {
    const com = e.imoveis.filter((x) => x.area > 0 && x.vac != null);
    const at = com.reduce((s, x) => s + x.area, 0);
    if (at > 0) e.vac = r2(com.reduce((s, x) => s + x.area * x.vac, 0) / at);
    const ci = e.imoveis.filter((x) => x.inad != null && x.rec != null);
    const rt = ci.reduce((s, x) => s + x.rec, 0);
    if (rt > 0) e.inad = r2(ci.reduce((s, x) => s + x.rec * x.inad, 0) / rt);
    e.imoveis = e.imoveis.sort((a, b) => (b.rec || 0) - (a.rec || 0) || (b.area || 0) - (a.area || 0)).slice(0, 15);
  }
  // Contratos (vencimento e indexador) e ativos financeiros: só guardo colunas reconhecíveis.
  const ctr = ler(/contrato.*\.csv$/i);
  if (ctr) {
    const cab = cabecalho(ctr); if (AMOSTRA) console.log('Trimestral contrato colunas:', cab.join(';'));
    const K = { cnpj: coluna(cab, /^cnpj/), ref: coluna(cab, /data.?referencia/), faixa: coluna(cab, /prazo|vencimento|faixa|distribuicao/), pct: coluna(cab, /percentual/), idx: coluna(cab, /indexador|indice|reajuste/) };
    for (const r of linhas(ctr)) {
      const c = cnpj(r[K.cnpj]); const e = saida.get(c); if (!e || r[K.ref] !== e.ref) continue;
      const x = limpa({ faixa: String(r[K.faixa] || '').trim().slice(0, 50), pct: r2(numero(r[K.pct])), idx: String(r[K.idx] || '').trim().slice(0, 30) });
      if (Object.keys(x).length) (e.contratos = e.contratos || []).push(x);
    }
    for (const e of saida.values()) if (e.contratos) e.contratos = e.contratos.slice(0, 20);
  }
  const atv = ler(/_ativo_\d{4}\.csv$/i) || ler(/ativo(?!_passivo).*\.csv$/i);
  if (atv) {
    const cab = cabecalho(atv); if (AMOSTRA) console.log('Trimestral ativo colunas:', cab.join(';'));
    const K = { cnpj: coluna(cab, /^cnpj/), ref: coluna(cab, /data.?referencia/), nome: coluna(cab, /^nome|emissor|descricao/), tipo: coluna(cab, /tipo|classe/), valor: coluna(cab, /^valor/), idx: coluna(cab, /indexador|remunerac|taxa/) };
    const refA = new Map();
    for (const r of linhas(atv)) { const c = cnpj(r[K.cnpj]); if (!refA.has(c) || r[K.ref] > refA.get(c)) refA.set(c, r[K.ref]); }
    for (const r of linhas(atv)) {
      const c = cnpj(r[K.cnpj]); if (c.length !== 14 || r[K.ref] !== refA.get(c)) continue;
      const e = saida.get(c) || saida.set(c, { ref: r[K.ref], imoveis: [] }).get(c); if (e.ref !== r[K.ref] && e.imoveis.length) continue;
      const x = limpa({ nome: String(r[K.nome] || '').trim().slice(0, 60), tipo: String(r[K.tipo] || '').trim().slice(0, 30), valor: r0(numero(r[K.valor])), idx: String(r[K.idx] || '').trim().slice(0, 30) });
      if (x.nome && x.valor > 0) (e.ativos = e.ativos || []).push(x);
    }
    for (const e of saida.values()) if (e.ativos) e.ativos = e.ativos.sort((a, b) => b.valor - a.valor).slice(0, 12);
  }
}

/** B3 fundos: rendimentos (data com, pagamento, valor por cota) e eventos em cotas. */
function rendimentosB3(sup, desde) {
  const s = Array.isArray(sup) ? sup[0] : sup;
  const rend = (s?.cashDividends || []).map((x) => limpa({ com: L.dataIso(x.lastDatePrior), pag: L.dataIso(x.paymentDate), v: r4(numero(x.rate)), ref: String(x.relatedTo || '').trim().slice(0, 24), tipo: String(x.label || '').trim().slice(0, 20) }))
    .filter((x) => x.v > 0 && (x.com || x.pag || '') >= desde).sort((a, b) => (b.com || b.pag || '').localeCompare(a.com || a.pag || '')).slice(0, 26);
  const spl = (s?.stockDividends || []).map((x) => limpa({ tipo: String(x.label || '').trim().slice(0, 24), com: L.dataIso(x.lastDatePrior), f: r4(numero(x.factor)) })).filter((x) => x.tipo).slice(0, 6);
  return { rend, spl };
}

async function main() {
  const agora = new Date(), ano = agora.getUTCFullYear(), advert = [];
  const desde = new Date(agora.getTime() - 400 * 864e5).toISOString().slice(0, 10);
  let anterior = null; try { anterior = JSON.parse(fs.readFileSync(SAIDA, 'utf8')); } catch { /* primeira rodada */ }
  const fundos = new Map();
  for (const a of [ano - 1, ano]) {
    try {
      const zip = await L.baixarZip(FII + '/INF_MENSAL/DADOS/inf_mensal_fii_' + a + '.zip');
      if (AMOSTRA) console.log('Mensal', a, 'arquivos:', zip.nomes.join(', '));
      mensal(zip.ler(/geral.*\.csv$/i, 'windows-1252'), zip.ler(/complemento.*\.csv$/i, 'windows-1252'), fundos);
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
    const reg = limpa({ cnpj: c, ...e.cad, meses, tri: t ? limpa({ ref: t.ref, vac: t.vac, inad: t.inad, imoveis: t.imoveis, contratos: t.contratos, ativos: t.ativos }) : undefined });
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
  const resumo = { fundos: Object.keys(out).length, com_segmento: n((x) => x.seg), com_vp: n((x) => x.meses[0]?.vp > 0), com_imoveis: n((x) => x.tri?.imoveis?.length), com_vacancia: n((x) => x.tri?.vac != null), com_rendimentos: n((x) => x.rend?.length) };
  if (!AMOSTRA && resumo.com_vp < 100) throw Error('Coleta incompleta: ' + JSON.stringify(resumo) + ' · ' + advert.slice(0, 6).join(' | '));
  const saida = {
    versao: 1, gerado_em: agora.toISOString(),
    fontes: { mensal: FII + '/INF_MENSAL/DADOS/', trimestral: FII + '/INF_TRIMESTRAL/DADOS/', b3: 'B3 Fundos Listados (sistemaswebb3-listados)' },
    campos: {
      meses: 'Informe Mensal (m = mês): vp = valor patrimonial por cota (R$), pl, cot = cotistas, tx = taxa de administração (% do PL no mês), rent = rentabilidade efetiva, dy = dividend yield do mês (%)',
      tri: 'Informe Trimestral: imóveis (área m², vac e inad em %, rec = % da receita do fundo), vac = vacância ponderada pela área, inad ponderada pela receita, contratos e ativos financeiros',
      rend: 'B3: rendimentos por cota (com = data com, pag = pagamento, v = R$ por cota)', spl: 'B3: eventos em cotas (f = fator)',
    },
    resumo, advertencias: advert.slice(0, 30), fundos: out,
  };
  fs.writeFileSync(SAIDA, JSON.stringify(saida));
  console.log('fiis-cvm:', JSON.stringify(resumo), (fs.statSync(SAIDA).size / 1e6).toFixed(2), 'MB');
  if (AMOSTRA) for (const t of ['HGLG11', 'MXRF11', 'XPML11', 'TRXF11', 'KNCR11']) console.log(t, JSON.stringify(out[t] || null).slice(0, 1600));
}
if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { tickerIsin, mensal, trimestral, rendimentosB3 };
