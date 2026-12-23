'use strict';
/* v1700 — auditoria do PDF PETR4 × BRAV3 com as fichas e as linhas reais de 23/12/2026. O texto é lido na hora em que o
 * PDF é escrito (drawText), sem programa externo. O relógio fica parado nessa data para o teste valer sempre. */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), crypto = require('node:crypto');
const FX = require('./fixtures/v1700-duelo.json'), F = require('../src/shared/dados-certificados-v1699.js'), C12 = require('../scripts/cvm-12m.cjs');
const AGORA = Date.parse('2026-12-23T04:00:00Z');
class Relogio extends Date { constructor(...a) { if (a.length) super(...a); else super(AGORA); } static now() { return AGORA; } }
const br = (v, c = 2) => v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
const n = (s) => Number(String(s).replace(/\./g, '').replace(',', '.').replace('−', '-'));

let memo = null;
async function pdf() {
  if (memo) return memo;
  const sb = { console, Buffer, Uint8Array, ArrayBuffer, DataView, TextEncoder, TextDecoder, URL, setTimeout, clearTimeout, Date: Relogio, Blob: globalThis.Blob, crypto: crypto.webcrypto,
    fetch: async (u) => { const fp = path.resolve(process.cwd(), String(u).replace(/^\.\//, '').split('?')[0]); if (!fs.existsSync(fp)) return { ok: false, status: 404 }; const b = fs.readFileSync(fp); return { ok: true, status: 200, json: async () => JSON.parse(b.toString('utf8')), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; },
    document: { createElement: () => ({}), getElementById: () => null, head: { appendChild() {}, append() {} } } };
  sb.window = sb; sb.globalThis = sb; sb.self = sb;
  const taxa = (v) => () => ({ v, st: 'conferida' }), M = FX.macro;
  sb.DiarioMacroFiscal = { ...M }; sb.DiarioAnalisesPlus = { rowsMap: () => new Map(Object.entries(FX.linhas).map(([t, raw]) => [t, { raw }])) };
  sb.DiarioDados = { fichaFiscal: (t) => FX.fichas[t] || null, preco: () => null, macro: { selic: taxa(M.selic), juroReal: taxa(M.juroReal), ipca12: taxa(M.ipca12), focus12m: taxa(M.focus12m), ntnb: taxa(M.ntnb), valor: (k) => M[k], taxas: () => null } };
  for (const f of ['pdf-lib.min.js', 'fontkit.umd.min.js', 'src/shared/dados-certificados-v1699.js', 'src/shared/pdf-kit-v1528.js', 'src/shared/certificado-pdf-v1699.js', 'src/analysis/screeners-inteligencia.js', 'src/shared/pdf-logos.js', 'src/analysis/guia-setor-motor-v1685.js', 'src/analysis/guia-setor-v1685.js', 'src/analysis/screeners-relatorio.js']) vm.runInNewContext(fs.readFileSync(f, 'utf8'), sb, { filename: f });
  const pags = [], P = sb.PDFLib.PDFPage.prototype, velho = P.drawText;
  P.drawText = function (t, o) { let p = pags.find((x) => x.pg === this); if (!p) pags.push(p = { pg: this, l: [] }); p.l.push(String(t)); return velho.call(this, t, o); };
  const rows = ['PETR4', 'BRAV3'].map((t) => { const r = F.aplicar(FX.linhas[t], FX.fichas[t], { preco: FX.linhas[t].preco_referencia, hoje: '2026-12-23' }); return { ...r, tecnico: { veredito: 'Neutro', fatos: ['RSI 42'] } }; });
  const res = await sb.DiarioScreenersRelatorio.build('BR', rows, { comparativo: true, yieldAceitavel: 0.07 });
  const txt = pags.map((p) => p.l.join(' ').replace(/\s+/g, ' ')), acha = (re) => { const i = txt.findIndex((t) => re.test(t)); assert.ok(i >= 0, 'página não encontrada: ' + re); return txt[i]; };
  return (memo = { sb, rows, res, txt, linhas: pags.map((p) => p.l), acha, R: sb.DiarioScreenersRelatorio, I: sb.DiarioScreenersInteligencia });
}

test('1. preço justo consolidado é o mesmo na capa, na tabela, no veredito e na memória; Bazin não ocupa o lugar dele', async () => {
  const { res, rows, linhas, acha, R, txt } = await pdf(); assert.equal(res.pages, 14, 'mesmo número de páginas');
  const capa = linhas[0], jc = capa.map((x, i) => (x === 'PREÇO JUSTO' ? capa[i + 1] : null)).filter(Boolean), mc = capa.map((x, i) => (x === 'MARGEM SEG.' ? capa[i + 1] : null)).filter(Boolean);
  const tab = linhas[txt.indexOf(acha(/Tabela comparativa de indicadores/))], i = tab.indexOf('Preço justo'), k = tab.indexOf('Margem de segurança');
  const pj = rows.map((r) => R.precoJustoConsolidado(r)), imp = pj.map((x) => (x.justo == null ? 'N/D' : 'R$ ' + br(x.justo)));
  assert.equal(pj[1].justo, null); assert.equal('R$ ' + br(pj[1].bazin), 'R$ 1,40', 'o Bazin continua existindo, só como referência');
  assert.deepEqual(jc, imp, 'capa'); assert.deepEqual([tab[i + 1], tab[i + 2]], imp, 'tabela'); assert.deepEqual(mc, [tab[k + 1], tab[k + 2]]); assert.equal(mc[1], 'N/D');
  const val = linhas[txt.indexOf(acha(/Preço justo e preços-teto/))], col = (t) => { const a = val.indexOf(t); return val.slice(a + 2, a + 12); };
  assert.equal(col('PETR4')[8], imp[0], 'memória PETR4'); assert.equal(col('BRAV3')[8], imp[1], 'memória BRAV3'); assert.equal(col('BRAV3')[2], 'R$ 1,40');
  assert.match(acha(/Preço justo e preços-teto/), /BRAV3 · Justo N\/D: Prejuízo em 12 meses/); assert.match(acha(/Comparação estruturada/), /BRAV3 está sem preço justo/);
  for (const [j, t] of txt.entries()) if (/R\$ 1,40/.test(t)) assert.match(t, /Preço justo e preços-teto/, 'R$ 1,40 só aparece na coluna Bazin (página ' + (j + 1) + ')');
});

test('2. BRAV3 sem P/L quando o lucro de 12 meses é negativo, em qualquer página', async () => {
  const { rows, txt, acha } = await pdf(); assert.ok(FX.fichas.BRAV3.lucc < 0); assert.equal(rows[1].pl, null); assert.equal(rows[1].fiscal.st.pl, 'na');
  assert.match(acha(/Tabela comparativa de indicadores/), /P\/L 3,7\dx Não se aplica/); assert.match(acha(/BRAV3 — Commodities/), /P\/L ATUAL Não se aplica prejuízo em 12 meses até 30\/09\/2026/);
  const p = txt.find((t) => /02 \/ 02 BRAV3/.test(t)); assert.doesNotMatch(p, /P\/L: -?\d/); assert.match(p, /2 de 3 métricas válidas/);
});

test('3. FCF Yield se refaz com a memória impressa e não vira promessa de dividendo', async () => {
  const { linhas, txt, acha, rows } = await pdf(), l = linhas[txt.indexOf(acha(/MEMÓRIA DO FCF YIELD/))], par = (re) => { const i = l.findIndex((x) => re.test(x)); assert.ok(i >= 0, String(re)); return [l[i + 1], l[i + 2]]; };
  const v = (s) => n(/([\d.,]+) (bi|mi)/.exec(s)[1]) * (/bi$/.test(s) ? 1 : 1e-3) * (/^−/.test(s) ? -1 : 1);
  const fco = par(/^Caixa das operações · /), cap = par(/^− Imobilizado/), fcl = par(/^= Caixa livre/), vm_ = par(/^÷ Valor de mercado/), y = par(/^= FCF Yield/), jur = par(/^− Juros/), arr = par(/^− Arrendamentos/), so = par(/^= Sobra/), pc = l.map((x, i) => (/^\s*ano fechado \+/.test(x) ? [l[i + 1], l[i + 2]] : null)).filter(Boolean);
  for (const i of [0, 1]) {
    assert.ok(Math.abs(v(fco[i]) - v(cap[i]) - v(fcl[i])) < 0.02); assert.ok(Math.abs(v(fcl[i]) / v(vm_[i]) * 100 - n(y[i].replace('%', ''))) < 0.15, 'yield ' + i); assert.ok(Math.abs(v(fcl[i]) - v(jur[i]) - v(arr[i]) - v(so[i])) < 0.02);
    for (const [m, alvo] of [[pc[0][i], fco[i]], [pc[1][i], cap[i]]]) { const [a, b, c] = m.split(/ [+−] /).map(n); assert.ok(Math.abs(a + b - c - v(alvo)) < 0.02, 'parcelas'); }
    assert.ok(Math.abs(rows[i].fcf_yield - n(y[i].replace('%', ''))) < 0.06, 'é o mesmo número da nota');
  }
  assert.equal(y[1], '36,7%'); assert.match(so[1], /^−R\$ 520 mi/);
  const m = F.memoriaCaixa(FX.fichas.BRAV3, rows[1].fiscal.cap); assert.equal(m.divida, 'sem folga'); assert.equal(m.distrib, 'não demonstrada'); assert.equal(m.recorrente, false); assert.equal(F.memoriaCaixa(FX.fichas.PETR4, 1e9).distrib, 'coberta no período');
  const tudo = txt.join(' '); assert.doesNotMatch(tudo, /flexibilidade para dividendos|amplia flexibilidade|recompras ou/); assert.match(tudo, /Não mede capacidade de pagar dividendos/); assert.match(tudo, /Geração não é capacidade de distribuir/);
  const semJuros = { ...FX.fichas.BRAV3 }; delete semJuros.jurf; assert.equal(F.memoriaCaixa(semJuros, 5e9).sobra, null, 'sem a linha de juros não se afirma sobra'); assert.equal(F.memoriaCaixa(semJuros, 5e9).distrib, 'sem dado');
});

test('nota: métricas válidas contra previstas, sem virar zero e sem mudar a conta', async () => {
  const { rows, R, I, txt, acha } = await pdf(), r = rows[1], st = I.diagnostics('BR', r, AGORA, null), aj = R.ajustarEstudo(r, st), c = R.coberturaNota(st);
  assert.deepEqual([c.validas, c.previstas], [6, 8]); assert.deepEqual({ ...c.grupos.valuation }, { validas: 2, previstas: 3 }); assert.equal(aj.modelScore, st.modelScore); assert.equal(aj.score, st.score);
  const g = st.parts.find((x) => x.id === 'valuation'), media = [[r.ev_ebitda, 4, 18, 1], [r.fcf_yield, 0, 12, 0]].map(([v, a, b, inv]) => { const q = Math.max(0, Math.min(100, (v - a) / (b - a) * 100)); return inv ? 100 - q : q; }).reduce((a, b) => a + b, 0) / 2; assert.equal(g.points, media * 0.3, 'média só das métricas disponíveis');
  assert.ok(Math.abs(st.modelScore - st.parts.reduce((t, x) => t + x.points, 0)) < 0.02);
  const p = txt.find((t) => /02 \/ 02 BRAV3/.test(t)); assert.match(p, /6 de 8 métricas previstas são válidas/); assert.match(p, /Valuation \(30% de peso\) · 2 de 3 métricas válidas/); assert.match(p, /Fora da média, sem virar zero: P\/L não se aplica \(prejuízo em 12 meses\)\. 3,0 de 3 é a nota das métricas válidas, não cobertura completa/); assert.doesNotMatch(txt.join(' '), /contasse como zero/);
  assert.match(txt.find((t) => /01 \/ 02 PETR4/.test(t)), /8 de 8 métricas previstas são válidas/); assert.match(acha(/PONTOS POSITIVOS/), /Valuation: 30,0 de 30 pontos, com 2 de 3 métricas válidas/);
});

test('nota: o máximo impresso de cada grupo é o peso da metodologia', async () => {
  const { I, linhas, txt, acha } = await pdf(), W = [...I.weights.BR], esperado = W.map((g) => { const m = g.weight / 10; return br(m, Number.isInteger(m) ? 0 : 1); }), met = linhas[txt.indexOf(acha(/PESOS DO MODELO/))];
  assert.deepEqual(esperado, ['3', '3', '2,5', '1,5']); assert.equal(esperado.reduce((t, x) => t + n(x), 0), 10, 'os máximos somam 10');
  for (const t of ['01 / 02 PETR4', '02 / 02 BRAV3']) { const l = linhas[txt.findIndex((x) => x.includes(t))]; W.forEach((g, i) => { const k = l.findIndex((x) => x.startsWith(g.name + ' (' + g.weight + '% de peso)') || x.startsWith(g.name + '  (' + g.weight + '% de peso)')); assert.ok(k >= 0, t + ' ' + g.name); const [v, max] = l[k + 1].split(' / '); assert.equal(max, esperado[i], t + ' ' + g.name); assert.ok(n(v) <= n(max)); }); }
  for (const g of W) assert.equal(met[met.indexOf(g.name) + 1], br(g.weight, 1) + ' / 100', 'página da metodologia');
});

test('caixa: juros e arrendamentos da BRAV3 não estão no caixa das operações e saem uma vez só', async () => {
  const D = FX.dfc_BRAV3, doc = (k) => new Map(D[k].map(([c, , v]) => [c, v])), P = [['2025-12-31|ÚLTIMO', 1], ['2026-09-30|ÚLTIMO', 1], ['2026-09-30|PENÚLTIMO', -1]], q = { fco: 0, jurf: 0, jurad: 0, arr: 0, jurop: 0, arrop: 0 }, norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(), usadas = new Map();
  for (const [k, sinal] of P) {
    const m = doc(k), filhos = (p) => [...m].filter(([c]) => c.startsWith(p + '.') && c.split('.').length === p.split('.').length + 1);
    assert.ok(Math.abs(filhos('6.01').reduce((t, [, v]) => t + v, 0) - m.get('6.01')) <= 2, k); for (const p of ['6.01.01', '6.01.02']) assert.ok(Math.abs(filhos(p).reduce((t, [, v]) => t + v, 0) - m.get(p)) <= 2, k + ' ' + p); // nada escondido
    assert.ok(Math.abs(m.get('6.01') + m.get('6.02') + m.get('6.03') + (m.get('6.04') || 0) - m.get('6.05')) <= 2, 'as três atividades fecham com a variação de caixa');
    q.fco += sinal * m.get('6.01');
    for (const [c, ds, v] of D[k]) { const t = C12.contaDestino(c, norm(ds)); if (t in q) { q[t] += sinal * (t === 'jurad' ? v : -v); const id = k + c; assert.ok(!usadas.has(id)); usadas.set(id, t); assert.match(c, t === 'jurf' || t === 'arr' ? /^6\.03\./ : /^6\.01\./); } }
  }
  const f = FX.fichas.BRAV3, m = F.memoriaCaixa(f, 5.1e9); assert.deepEqual([q.fco, q.jurf, q.arr, q.jurad, q.jurop, q.arrop], [f.fco / 1e3, f.jurf / 1e3, f.arr / 1e3, f.jurad / 1e3, 0, 0]);
  assert.equal(m.juroNoCaixa, 'não'); assert.equal(m.contadoUmaVez, true); assert.equal(m.sobra, f.fco - f.capex - f.jurf - f.arr);
  const pago = F.memoriaCaixa({ ...f, jurf: undefined, jurop: 1e9 }, 5e9); assert.equal(pago.juros, 0, 'juro que já saiu nas operações não é descontado de novo'); assert.equal(pago.sobra, f.fco - f.capex - f.arr); assert.equal(pago.contadoUmaVez, false);
  assert.equal(F.memoriaCaixa({ ...f, fz: undefined }, 5e9).juroNoCaixa, 'sem prova', 'sem o fechamento das linhas não se afirma nada');
  const { acha } = await pdf(), t = acha(/MEMÓRIA DO FCF YIELD/); assert.match(t, /somados de volta ao lucro .*?\+ R\$ 2,32 bi · 6\.01\.01\.03/); assert.match(t, /juros pagos dentro do caixa das operações nenhum nenhum/); assert.match(t, /Juros pagos · atividade de financiamento/); assert.match(t, /Arrendamentos pagos · atividade de financiamento/); assert.match(t, /Sem dupla contagem/);
});

test('coleta da CVM: fechamento do caixa das operações acusa linha faltando', () => {
  const cab = 'CNPJ_CIA;DT_REFER;VERSAO;ORDEM_EXERC;DT_INI_EXERC;DT_FIM_EXERC;CD_CONTA;DS_CONTA;VL_CONTA', l = (c, v) => ['12.091.809/0001-55', '2026-09-30', 1, 'ÚLTIMO', '2026-01-01', '2026-09-30', c, 'x', v].join(';'), docs = new Map([['12091809000155', { ref: '2026-09-30', versao: 1, arquivo: 'a' }]]);
  const r = (L) => C12.fechamentoFco([cab, ...L].join('\n'), docs, 'a').get('12091809000155');
  assert.equal(r([l('6.01', 10), l('6.01.01', 12), l('6.01.02', -2), l('6.01.01.01', 12)]), true); assert.equal(r([l('6.01', 10), l('6.01.01', 90)]), false); assert.equal(r([l('6.01', 10)]), false, 'sem linhas não há prova');
});

test('4. margem de segurança se refaz com os centavos impressos', async () => {
  const { I, linhas, txt, acha } = await pdf(); assert.equal(I.calcMargemSeguranca(1.3983, 10.94).toFixed(1), '-681.4'); assert.equal(I.calcMargemSeguranca(100, 80), 20);
  const l = linhas[txt.indexOf(acha(/Preço justo e preços-teto/))]; let vistos = 0;
  for (const [t, px] of [['PETR4', FX.linhas.PETR4.preco_referencia], ['BRAV3', FX.linhas.BRAV3.preco_referencia]]) { const a = l.indexOf(t); for (let i = a + 2; i < a + 12; i += 2) if (/^R\$/.test(l[i])) { const j = n(l[i].slice(3)); assert.equal(l[i + 1], br((j - px) / j * 100, 1) + '%', t + ' ' + l[i]); vistos++; } }
  assert.equal(vistos, 6);
});

test('5. certificado: níveis exclusivos somam os aprovados e as sobreposições estão explicadas', async () => {
  const { acha, linhas, txt } = await pdf(), at = ['PETR4', 'BRAV3'].map((t) => ({ tk: t, mk: 'BR', preco: FX.linhas[t].preco_referencia, ficha: F.limparFicha(FX.fichas[t]), tv: F.segundaFonte(FX.linhas[t]) })), foto = F.certificar(at, { em: '2026-12-23T04:00:00Z' }), p = F.proveniencia(foto);
  assert.ok(F.reproduz(foto)); assert.deepEqual([p.previstos, p.aprovados, p.retirados, p.naoSeAplica, p.semDado], [36, 31, 0, 5, 0]); assert.deepEqual([p.completos, p.soOficiais, p.secundarios], [11, 16, 4]); assert.deepEqual([p.oficiais, p.parciais], [27, 20]); assert.equal(p.fecha, true);
  const [a, b] = foto.ativos; assert.equal(F.nivel(a, 'roe'), 'completo'); assert.equal(F.nivel(a, 'pl'), 'oficial'); assert.equal(F.nivel(a, 'fcf_yield'), 'secundario'); assert.equal(F.nivel(b, 'ev_ebitda'), 'secundario'); assert.equal(F.nivel(b, 'pl'), null, 'o que não se aplica não conta');
  const semDoc = F.certificar(at.map((x) => ({ ...x, ficha: { ...x.ficha, doc: undefined } })), { em: '2026-12-23T04:00:00Z' }); assert.equal(F.proveniencia(semDoc).completos, 0, 'sem número do documento nada é completo');
  const c = acha(/Código da foto/); assert.match(c, /36 indicadores = 31 aprovados \+ 0 retirados \+ 5 não se aplicam \+ 0 sem dado/); assert.match(c, /31 com a conta refeita = 11 \(A\) \+ 16 \(B\) \+ 4 \(C\)/); assert.match(c, /fonte oficial = A \+ B = 27 · rastro parcial = B \+ C = 20/); assert.match(c, /Não é comprovação documental de todos os números/); assert.doesNotMatch(c, /garante a origem/);
  const t = linhas[txt.indexOf(acha(/RASTRO DE CADA INDICADOR/))]; assert.deepEqual(['A · Completo', 'B · Oficial', 'C · Secundária'].map((q) => t.filter((x) => x === q).length), [11, 16, 4], 'a página 13 bate com a 14');
});

test('certificado: a soma fecha em todas as ações da B3 e nas dos EUA', () => {
  const br = JSON.parse(fs.readFileSync('dados-publicos/fiscal-dados.json', 'utf8')).br, hoje = '2026-12-23T04:00:00Z'; let n = 0;
  for (const [t, f] of Object.entries(br)) { const p = F.proveniencia(F.certificar([{ tk: t, mk: 'BR', preco: 10, ficha: F.limparFicha(f), tv: {} }], { em: hoje })); assert.equal(p.fecha, true, t); assert.equal(p.completos + p.soOficiais + p.secundarios, p.aprovados, t); assert.ok(p.completos <= p.oficiais, t); n++; }
  assert.ok(n > 150); const u = F.proveniencia(F.certificar([{ tk: 'NVDA', mk: 'US', preco: 180, row: { pl: 40, pvp: 30, roe: 75, ev_ebitda: 32, data_competencia_balanco: '2026-10-31' } }], { em: hoje })); assert.equal(u.secundarios, u.aprovados); assert.equal(u.fecha, true);
});

test('6. cada indicador diz de que data e de que base saiu', async () => {
  const { acha, txt } = await pdf(), p6 = acha(/PETR4 — Commodities/), p7 = acha(/BRAV3 — Commodities/);
  assert.match(acha(/Tabela comparativa de indicadores/), /12 meses até 30\/09\/2026/);
  for (const p of [p6, p7]) { assert.match(p, /Último balanço anual: 2025 · Último trimestre: 30\/09\/2026/); assert.match(p, /balanço anual de 2025/); assert.match(p, /mediana de \d+ balanços anuais/); assert.match(p, /média de \d+ balanços anuais/); assert.match(p, /até 30\/09\/2026/); assert.match(p, /Teste de estresse/); }
  const e = /dívida líquida de 30\/09\/2026 \(R\$ ([\d,]+) bi\) ÷ pior EBITDA anual \((\d{4}): R\$ ([\d,]+) bi\) = ([\d,]+)x/.exec(p6); assert.ok(e, p6); assert.ok(Math.abs(n(e[1]) / n(e[3]) - n(e[4])) < 0.06); assert.ok(Math.abs(n(e[1]) - (FX.fichas.PETR4.div - FX.fichas.PETR4.cx) / 1e9) < 0.06, 'estresse usa a dívida atual'); assert.match(p6, /Hoje: 1,03x o EBITDA de 12 meses/);
  assert.match(p7, /não há P\/L atual/); for (const t of ['01 / 02 PETR4', '02 / 02 BRAV3']) assert.match(txt.find((x) => x.includes(t)), /FONTES: CVM \(balanço\).*12 meses até 30\/09\/2026/);
  assert.match(F.aplicar(FX.linhas.PETR4, FX.fichas.PETR4, { hoje: '2026-12-23' }).margem_ebitda_fonte, /12 meses até 30\/09\/2026/);
});

test('coleta da CVM: juros, principal, arrendamento, dividendo e aquisição não se misturam', () => {
  const c = (cd, ds) => C12.contaDestino(cd, ds.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase());
  for (const [cd, ds, q] of [['6.03.04', 'Amortizações de juros - financiamentos', 'jurf'], ['6.03.03', 'Amortizações de principal - financiamentos', null], ['6.03.02', 'Juros pagos sobre empréstimos e debêntures', 'jurf'], ['6.03.01', 'Pagamento de principal e juros de empréstimos', 'jmix'], ['6.03.04', 'Pagamento de passivo de arrendamento', 'arr'], ['6.03.05', 'Dividendos pagos a acionistas', 'dvd'], ['6.03.06', 'Juros sobre capital próprio pagos', 'dvd'], ['6.03.10', 'Recompra de ações', 'rcp'], ['6.03.03', 'Emissão de debêntures', null], ['6.02.08', 'Valores a pagar por aquisições', 'aq'], ['6.02.08', 'Aquisições de ativos de óleo e gás', 'aq'], ['6.02.09', 'Alienação da UPGN e 11 campos', 'vd'], ['6.01.01.19', 'Encerramento antecipado e alterações em pagamentos de contratos de arrendamento', null], ['6.01.03', 'Juros pagos', 'jurop'], ['6.01.01.03', 'Juros de dívida', 'jurad'], ['6.01.01.13', 'Receita de juros de empréstimos', null], ['6.01.01.10', 'Atualização monetária e swap taxa de juros - Debêntures', null], ['6.01.04', 'Pagamento de passivos de arrendamento', 'arrop']]) assert.equal(c(cd, ds), q, ds);
});
