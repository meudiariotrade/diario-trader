'use strict';
// v1707: painel econômico dos EUA (Terminal › EUA) e relógio do ciclo (Mercado › Tempo).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const raiz = path.resolve(__dirname, '..'), ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8'), json = (f) => JSON.parse(ler('dados-publicos/' + f));
const P = require('../src/shared/painel-eua-v1707.js'), R = require('../src/market/relogio-ciclo-v1707.js'), L = require('../scripts/relogio-lucro-br.cjs');
const perto = (a, b, t = 0.006) => assert.ok(Math.abs(a - b) <= t, a + ' ≠ ' + b);

test('contas: 12 meses, anualizado, média e soma; mês faltando fica vazio', () => {
  const s = { i: 12, s: Array.from({ length: 30 }, (_, k) => 100 * 1.01 ** k) };
  perto(P.conta(s, 'yoy')[24], (1.01 ** 12 - 1) * 100); perto(P.conta(s, 'a3')[20], (1.01 ** 12 - 1) * 100); assert.equal(P.conta(s, 'yoy')[23], null);
  const f = { i: 0, s: [1, 2, null, 4, 5] }; assert.deepEqual(P.conta(f, 'dif'), [null, 1, null, null, 1]); assert.deepEqual(P.conta(f, 'mm3'), [null, null, null, null, null]);
  assert.equal(P.conta({ i: 0, s: Array(12).fill(1e6) }, 's12', 1e6)[11], 12);
});

test('robô: último dia do mês, média e séries montadas', async () => {
  const M = await import('../scripts/atualizar-macro-eua.mjs'), pts = [['1990-01-02', 1], ['1990-01-31', 3], ['1990-03-01', 5]];
  assert.deepEqual(M.mensal(pts, 'fim').s, [3, null, 5]); assert.deepEqual(M.mensal(pts).s, [2, null, 5]);
  const o = M.montadas({ DFEDTAR: [['2008-11-30', 1], ['2008-12-15', 1]], DFEDTARU: [['2008-12-16', 0.25]], DFEDTARL: [['2008-12-16', 0]] });
  assert.deepEqual(o.FEDTETO.s, [1, 0.25]); assert.deepEqual(o.FEDPISO.s, [1, 0]);
  const e = {}, f = M.finaliza({ series: { UNRATE: { i: 0, s: Array(100).fill(4) } } }, { UNRATE: { i: 0, s: [4] } }, null, e); assert.equal(f.series.UNRATE.s.length, 100); assert.ok(e.UNRATE);
});

test('itens do PCE: só folhas do núcleo, sem comida, energia e linhas "Less"', async () => {
  const M = await import('../scripts/atualizar-macro-eua.mjs'), mes = ['1990M01', '1990M02'], l = (n, t, a = 100, b = 100) => [n, t, 'X' + n, a, b];
  const { itens, meses } = M.itensNucleo([['Line', null, null, ...mes], l(1, '      Personal consumption expenditures'), l(2, 'Goods'), l(3, '  Carros'), l(4, '  Food and beverages purchased for off-premises consumption (4)'), l(5, '    Pão'), l(6, '  Gasoline and other energy goods'), l(7, '    Gasolina'), l(8, 'Services'), l(9, '  Housing'), l(10, '    Aluguel'), l(11, '  Electricity and gas'), l(12, '    Luz'), l(13, '  Médico'), l(14, '  Less: Gastos de fora'), l(15, '    Turista'), l(16, 'Final consumption expenditures of nonprofit institutions'), l(17, '  Igreja')]);
  assert.deepEqual(itens.map((x) => [x.t.trim(), x.servico, x.moradia]), [['Carros', false, false], ['Aluguel', true, true], ['Médico', true, false]]); assert.deepEqual(meses, ['1990-01', '1990-02']);
});

test('arquivo do painel: todas as séries do catálogo, desde 1990, sem buraco grande', () => {
  const D = json('macro-eua-90.json'); assert.ok(D.faltam.length <= 5, 'faltam ' + D.faltam);
  for (const id of ['UNRATE', 'PCEPILFE', 'CPIAUCSL', 'DGS10', 'INDPRO', 'PCEDIF', 'GSPC', 'LPA500', 'USREC', 'FEDTETO', 'NFCI']) { assert.ok(D.series[id], id); assert.ok(D.series[id].i <= 24, id + ' começa em ' + P.mesDe(D.series[id].i)); }
  assert.ok(fs.statSync(path.join(raiz, 'dados-publicos/macro-eua-90.json')).size < 700e3);
  // História que não muda: pico da inflação de 2022, recessão de 2020 e desemprego de abril de 2020.
  const em = (id, t, m) => P.conta(D.series[id], t)[P.idxDe(m)]; perto(em('CPIAUCSL', 'yoy', '2022-06'), 9, 0.2); assert.equal(em('USREC', 'n', '2020-03'), 1); perto(em('UNRATE', 'n', '2020-04'), 14.8, 0.2);
  perto(em('PCEDIF', 'n', '2026-01'), 51, 4); // Carson Investment Research: 51% em jan/2026
  assert.ok(D.fed.every((x) => /^https:\/\/www\.federalreserve\.gov\//.test(x.u)));
});

test('painel desenha todas as abas sem número quebrado e sem chamar de ISM o que não é', () => {
  P._st.dados = json('macro-eua-90.json');
  for (const a of P.ABAS) for (const per of ['tudo', 'd5']) { P._st.aba = a.id; P._st.per = per; const h = P.render(); assert.doesNotMatch(h, /NaN|undefined|Infinity/, a.id); if (a.g) assert.equal((h.match(/<svg/g) || []).length, a.g.length, a.id); }
  assert.match(ler('src/terminal.html'), /data-fn="EUA"/); for (const f of ['src/shared/painel-eua-v1707.js', 'src/market/relogio-ciclo-v1707.js']) assert.ok(ler('src/service-worker.js').includes(f));
});

test('relógio: fase, folga, queda seguinte e meses parecidos', () => {
  assert.equal(R.fase(1, 1), 'fs'); assert.equal(R.fase(-1, -1), 'ac'); assert.equal(R.fase(null, 1), null); assert.ok(R.folga([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2]) < 0); assert.equal(R.soma('2026-01', -1), '2025-12');
  const dia = []; for (let k = 0; k < 15; k++) dia.push([R.soma('2020-01', k) + '-15', k === 3 ? 80 : 100 + k]);
  const s = R.seguinte(dia, '2020-01'); perto(s.r, 12); perto(s.q, -20); assert.equal(R.seguinte(dia, '2020-03'), null, 'sem 12 meses completos não entra');
  const pt = (x, y, q) => ({ m: '2020-01', x, y, r: 1, q }), t = R.porFase([pt(-1, -1, -20), pt(1, 1, -2), pt(-1, -1, -20), pt(1, 1, -2)]); assert.equal(t.fases.ac.ep, 2); assert.equal(t.separa, true);
  assert.equal(R.porFase([pt(-1, -1, -5), pt(1, 1, -20)]).separa, false);
});

test('lucro do Brasil: 12 meses, mesmas empresas nos dois lados e holding fora', () => {
  const v = (x) => ({ con: { v: x } }), P0 = { '2023-01-01|2023-12-31': v(100), '2023-01-01|2023-03-31': v(20), '2024-01-01|2024-03-31': v(30), '2024-01-01|2024-12-31': v(130), '2025-01-01|2025-03-31': v(50) }, D = new Map([['1', P0], ['2', { '2024-01-01|2024-12-31': v(9e9) }], [[...L.HOLDINGS][0], P0]]);
  const t = L.trimestre(D, [...D.keys()], 2025, 0); assert.equal(t.n, 1); assert.equal(L.doze(P0, 2025, 0), 150); assert.equal(L.doze(P0, 2024, 0), 110);
  assert.ok(L.ehLucro('3.11', 'lucro/prejuizo consolidado do periodo')); assert.ok(!L.ehLucro('3.09', 'resultado liquido das operacoes continuadas')); assert.ok(!L.ehLucro('3.07', 'resultado antes dos tributos sobre o lucro'));
});

test('arquivo do relógio: o texto de alarme segue o teste, nos dois países', () => {
  const D = json('relogio-ciclo.json');
  for (const k of ['eua', 'br']) {
    const p = D[k], u = p.pontos[p.pontos.length - 1]; assert.ok(p.pontos.length > 150); assert.ok(R.fase(u.x, u.y)); assert.equal(u.q, undefined, 'mês de hoje não tem 12 meses seguintes'); assert.deepEqual(p.teste.separa, R.porFase(p.pontos).separa); assert.ok(p.parecidos.every((x) => x.m <= R.soma(u.m, -24)));
    R._st.dados = D; R._st.pais = k; const h = R.html(); assert.doesNotMatch(h, /NaN|undefined/); assert.equal(/Serve como alarme de risco/.test(h), p.teste.separa); assert.match(h, /Não é recomendação/);
  }
  assert.ok(D.eua.pontos[0].m <= '1990-06');
});

test('arquivo que não abre não prende a tela tentando sem parar', () => {
  assert.match(ler('src/market/relogio-ciclo-v1707.js'), /Date\.now\(\) < ST\.volta\) return/);
});

test('v1708: "Agora no mercado" lê o preço único do app e aparece mesmo se o preço chegar depois', () => {
  const vm = require('node:vm'), js = ler('src/market/relogio-ciclo-v1707.js'), pr = { '^GSPC': { px: 7329.4, d1: 0.15 }, '^VIX': { px: 16.37, var: -5.59 }, 'DX-Y.NYB': { px: 106.37, chg: '0.23' }, '^BVSP': { px: 166596, d1: 0.39 }, 'BRL=X': { px: 5.6465, d1: -0.24 } };
  const w = { setInterval() {}, DiarioMarketData: { get: (k) => pr[k] || null }, DiarioPreco: { get: (k) => (/^DI1F/.test(k) ? { px: 13.52, d1: -0.4 } : null) }, DiarioDados: { macro: { us10y: () => ({ v: 5.032 }) } }, TRM: { melhorPx: () => ({ px: null }) } }; w.window = w;
  vm.runInNewContext(js, w); const t = () => w.DiarioRelogio.vivo().replace(/<[^>]+>/g, ' ').replace(/ +/g, ' ');
  assert.match(t(), /S&P 500 7\.329 \+0,15% VIX 16,37 −5,59% Juro de 10 anos 5,03% Dólar \(DXY\) 106,37 \+0,23%/); w.DiarioRelogio._st.pais = 'br'; assert.match(t(), /Ibovespa 166\.596 \+0,39% Dólar 5,647 −0,24% DI jan\/28 13,52%/);
  R._st.dados = json('relogio-ciclo.json'); R._st.pais = 'eua'; assert.match(R.html(), /data-rc-agora hidden/);
});

test('v1710: abrindo direto no relógio, os juros são pedidos uma vez e o DI sai da lista de Cotações', () => {
  const js = ler('src/market/relogio-ciclo-v1707.js'), vm = require('node:vm'), ped = [], CQ = { d: { jur: { itens: [{ s: 'BMFBOVESPA:DI1F2028', px: 13.42 }] } } };
  const pega = (n) => { const i = js.indexOf('function ' + n + '('); let k = 0, ini = false; for (let j = js.indexOf('{', i); j < js.length; j++) { if (js[j] === '{') { k++; ini = true; } else if (js[j] === '}') { k--; if (ini && !k) return js.slice(i, j + 1); } } };
  const c = { CQ, w: { DiarioDados: { carregar: () => ped.push('taxas') } }, cqCarrega: (a) => ped.push(a), repinta() {}, Promise };
  vm.runInNewContext('let pediuJuros=false;' + pega('precoVivo') + pega('pedirJuros') + 'pedirJuros();pedirJuros();this.di=precoVivo("DI1F28");this.nada=precoVivo("DI1F31");', c);
  assert.deepEqual(ped, ['taxas', 'jur']); assert.equal(c.di.px, 13.42); assert.equal(c.nada, null);
});

test('v1710: o cartão do Japão nunca mostra o juro dos EUA', () => {
  const js = ler('src/market/extremos-ui-v1329.js'); assert.doesNotMatch(js, /% \(US10Y\)/); assert.match(js, /x\.s === 'TVC:JP10Y'/);
});
