'use strict';
// v1805: varredura de 30/12/2026 — Terminal (GIP, MOST, COPOM, WMAP, ECO › Balanços, PULSO, "← Diário").
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'terminal-pro-v1563.js'), 'utf8');
const EXT = fs.readFileSync(path.join(__dirname, '..', 'cloudflare', 'diario-noticias', 'extremos-v1329.mjs'), 'utf8');

/** Recorta do código-fonte o trecho que começa em `inicio` até a chave que fecha o primeiro bloco. */
function recorta(inicio, fonte = SRC) {
  const i = fonte.indexOf(inicio);
  assert.ok(i >= 0, 'trecho não encontrado: ' + inicio);
  const a = fonte.indexOf('{', fonte.indexOf(')', i));
  let d = 0;
  for (let j = a; j < fonte.length; j++) {
    if (fonte[j] === '{') d++;
    else if (fonte[j] === '}') { d--; if (d === 0) return fonte.slice(i, j + 1); }
  }
  throw new Error('bloco sem fechamento: ' + inicio);
}
const linha = (inicio) => { const i = SRC.indexOf(inicio); assert.ok(i >= 0, inicio); return SRC.slice(i, SRC.indexOf('\n', i)); };
const fmtN = (v, d = 2) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const brtDateKey = (ts) => new Date(ts).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
const ctx = () => vm.createContext({ fmtN, brtDateKey, MAP_COUNTRIES: { '076': { n: 'Brasil' } }, Intl, Map, Date, String, Number, Math, Array, Object, Set });
const carrega = (c, codigo, nome) => { vm.runInContext(codigo, c); return c[nome] || vm.runInContext(nome, c); };

test('v1805 item 39: GIP 1D usa abertura, máxima e mínima do último pregão, não as do ano', () => {
  const f = carrega(ctx(), recorta('function gipFaixaDia('), 'gipFaixaDia');
  const ano = [
    { o: 160456, h: 161000, l: 159359, c: 160800 },
    { o: 200000, h: 209714, l: 199000, c: 205000 },
    { o: 168200, h: 169100, l: 167900, c: 168469 }
  ];
  assert.deepEqual({ ...f(ano, '1D') }, { ab: 168200, hi: 169100, lo: 167900 });
  assert.deepEqual({ ...f(ano, '6M') }, { ab: 160456, hi: 209714, lo: 159359 }, 'outros períodos continuam com a faixa do período');
  assert.match(SRC, /Ab <b>\$\{faixa\.ab != null/);
});

test('v1805 item 8: MOST lista todas as altas/baixas com a mesma régua do placar', () => {
  assert.match(SRC, /const altas = \[\.\.\.ok\]\.sort\(\(a, b\) => b\.v - a\.v\)\.filter\(\(x\) => x\.v > 0\.005\);/);
  assert.match(SRC, /const baixas = \[\.\.\.ok\]\.sort\(\(a, b\) => a\.v - b\.v\)\.filter\(\(x\) => x\.v < -0\.005\);/);
  assert.match(SRC, /altas: ok\.filter\(\(x\) => x\.v > 0\.005\)\.length/);
});

test('v1805 item 9: COPOM mostra a chance da curva de DI (copom_prob), a mesma da Agenda', () => {
  const c = ctx();
  const f = carrega(c, recorta('function copomProximo('), 'copomProximo');
  const juros = { copom_prob: { reunioes: [{ decisao: '2000-01-01', cenarios: [{ mov_pb: -25, prob: 100 }] }, { decisao: '2099-01-28', cenarios: [{ mov_pb: 0, prob: 87 }, { mov_pb: 25, prob: 13 }] }] } };
  const r = f(juros);
  assert.equal(r.data, '2099-01-28', 'reunião já passada não conta');
  assert.equal(r.top, 'Manter 87%');
  assert.equal(r.resto, 'Subir 0,25 13% · ');
  assert.equal(f({}), null);
  assert.match(SRC, /o DI curto acompanha o CDI \(Selic − 0,10\), não indica corte/);
  assert.match(SRC, /'movimentos já feitos, BIS · não é previsão'/);
});

test('v1805 itens 42, 43, 44: datas ISO viram dd/mm/aaaa', () => {
  const c = ctx();
  vm.runInContext(linha('const dataBrCompleta = ') + '\nthis.dataBrCompleta = dataBrCompleta;', c);
  assert.equal(c.dataBrCompleta('2026-12-24'), '24/12/2026');
  assert.equal(c.dataBrCompleta('2026-12-28T18:00:00Z'), '28/12/2026');
  assert.equal(c.dataBrCompleta('29/12'), '29/12');
  assert.match(SRC, /dataBrCompleta\(String\(focusDt\)\.slice\(0, 10\)\)/);
  assert.match(SRC, /Fluxo Estrangeiro B3 \(\$\{E\(flUlt\?\.d \? dataBrCompleta\(flUlt\.d\)/);
});

test('v1805 item 42: Balanços — SEC pelo período mais novo (sem os antigos), CVM sem repetir e com reticências', () => {
  const f = carrega(ctx(), recorta('function balancosRecentes('), 'balancosRecentes');
  const agora = Date.parse('2026-12-30T12:00:00Z');
  const sec = { tickers: {
    CF: { sic_descricao: 'Agricultural Chemicals', serie_receita: [{ fim: '2025-12-31' }, { fim: '2024-12-31' }, { fim: '2020-12-31' }] },
    MU: { sic_descricao: 'Semis', serie_receita: [{ fim: '2021-09-02' }, { fim: '2026-08-28' }] },
    VELHA: { sic_descricao: 'X', serie_receita: [{ fim: '2019-12-31' }] }, APA: { serie_receita: [] }
  } };
  const longo = '1. Deliberar acerca da proposta de Plano de Negócios 2027-2031. · 10. Conhecer o Regulamento de Licitações e Contratos do Conglomerado CEB - ';
  const cvm = { itens: {
    AXIA3: { releases: [{ data: '2026-11-05', titulo: 'Videoconferência de Resultados 3T26', link: 'L1' }] },
    ELET3: { releases: [{ data: '2026-11-05', titulo: 'Videoconferência de Resultados 3T26', link: 'L1' }] },
    BBAS3: { releases: [{ data: '2026-11-13', titulo: 'Análise do Desempenho 3T26', link: 'L2' }] },
    CEBR3: { releases: [{ data: '2026-12-25', titulo: longo.slice(0, 140), link: 'L3' }] }
  } };
  const r = f(cvm, sec, agora);
  assert.equal(JSON.stringify(r.sec.map((x) => x.tk + ' ' + x.fim)), JSON.stringify(['MU 2026-08-28', 'CF 2025-12-31']));
  assert.equal(JSON.stringify(r.cvm.map((x) => x.tk)), JSON.stringify(['BBAS3', 'AXIA3']), 'resultado primeiro, mais novo no alto, um por documento');
  const so = f({ itens: { CEBR3: cvm.itens.CEBR3 } }, {}, agora);
  assert.ok(so.cvm[0].titulo.endsWith('CEB…'), so.cvm[0].titulo);
});

test('v1805 item 44: eixo do PULSO escreve cada ano uma vez e o índice de capitulação em português', () => {
  const f = carrega(ctx(), recorta('function rotulosAnoEixo('), 'rotulosAnoEixo');
  const serie = [];
  for (let a = 2018; a <= 2020; a++) for (let s = 0; s < 52; s += 4) serie.push({ d: `${a}-${String(1 + Math.floor(s / 4.4)).padStart(2, '0')}-01` });
  const r = f(serie, (i) => i * 10, 40);
  assert.equal(JSON.stringify(r.map((x) => x.ano)), JSON.stringify(['2018', '2019', '2020']));
  assert.doesNotMatch(EXT, /Capitulation Pressure Index/);
  assert.match(EXT, /titulo: 'Índice de Pressão de Capitulação · Bitcoin'/);
  assert.match(SRC, /\$\{E\(ptExtremo\(extSel\.titulo\)\)\}/);
});

test('v1805 item 45: WMAP em português (países fora da lista e DXY)', () => {
  const c = ctx();
  vm.runInContext(linha("const ISO_NUM_A2 = '") + '\nlet isoNumA2 = null, nomesRegiao = null;\n' + recorta('function nomePaisPt('), c);
  const f = vm.runInContext('nomePaisPt', c);
  assert.equal(f('076', null, 'Brazil'), 'Brasil');
  assert.equal(f('604', { paises: { 604: { n: 'Peru' } } }, 'Peru'), 'Peru');
  assert.equal(f('496', null, 'Mongolia'), 'Mongólia');
  assert.equal(f('528', null, 'Netherlands'), 'Países Baixos');
  assert.doesNotMatch(SRC, /Dollar Index/);
  assert.match(SRC, /<title>\$\{E\(nomePaisPt\(p\.id, mgd, p\.n\)\)\}/);
});

test('v1805 item 46: "← Diário" abre o app quando o foco na outra janela não acontece', async () => {
  const corpo = recorta('function voltarAoDiario(');
  const roda = async (opener, temFoco) => {
    const ida = [];
    const root = { opener, location: { assign: (u) => ida.push(u) } };
    const c = vm.createContext({ root, doc: { hasFocus: () => temFoco }, setTimeout: (fn) => fn() });
    vm.runInContext(corpo, c);
    vm.runInContext('voltarAoDiario()', c);
    return ida;
  };
  assert.deepEqual(await roda(null, true), ['./index.html']);
  assert.deepEqual(await roda({ closed: false, focus() {} }, true), ['./index.html'], 'foco ignorado pelo navegador');
  assert.deepEqual(await roda({ closed: false, focus() {} }, false), [], 'a janela do Diário ganhou o foco');
});
