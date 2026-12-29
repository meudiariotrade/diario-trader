/* v1790 — Mesa de fichas, cor do ativo, calendários de proventos e balanços, ficha de BDR/REIT/ETF e "Sobre a empresa". */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.join(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');

const MF = require('../src/analysis/mesa-fichas-v1790.js');
const COR = require('../src/shared/cor-ativo-v1790.js');
const CAL = require('../src/market/calendario-empresas-v1790.js');
const SB = require('../src/analysis/ficha-sem-base-v1790.js');

test('mesa: abrir, trocar de lugar, mover, minimizar e fechar mantêm a lista coerente', () => {
  const P = MF._puro; let s = P.vazio();
  for (const t of ['PETR4', 'vale3', 'BMFBOVESPA:ITUB4']) s = P.abrirEm(s, t);
  assert.deepStrictEqual(s.lista.map((x) => x.tk), ['PETR4', 'VALE3', 'ITUB4']);
  s = P.abrirEm(s, 'PETR4'); assert.strictEqual(s.lista.length, 3, 'abrir de novo não duplica');
  s = P.trocarEm(s, 'PETR4', 'ITUB4'); assert.deepStrictEqual(s.lista.map((x) => x.tk), ['ITUB4', 'VALE3', 'PETR4']);
  s = P.ajustarEm(s, 'VALE3', 'min', true); s = P.moverEm(s, 'ITUB4', 1);
  assert.deepStrictEqual(s.lista.map((x) => x.tk), ['PETR4', 'VALE3', 'ITUB4'], 'minimizada não conta na hora de mover');
  s = P.fecharEm(s, 'VALE3'); assert.deepStrictEqual(s.lista.map((x) => x.tk), ['PETR4', 'ITUB4']);
  for (let i = 0; i < 12; i++) s = P.abrirEm(s, 'AAA' + String.fromCharCode(65 + i) + '3');
  assert.strictEqual(s.lista.length, P.MAX, 'no máximo ' + P.MAX + ' fichas');
});
test('mesa: o layout salvo volta igual; arquivo estragado volta ao vazio', () => {
  const P = MF._puro, mem = {}; const ls = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } };
  const s = { lista: [{ tk: 'PETR4', aba: 'ind', min: false }, { tk: 'WEGE3', aba: 'resumo', min: true }], modo: 'mesa', cols: '2x2' };
  P.gravar(s, ls); assert.deepStrictEqual(P.ler(ls), s);
  mem[P.K] = '{"lista":"x"}'; assert.deepStrictEqual(P.ler(ls), P.vazio());
});
test('mesa: o embrulho mostra a barra e, lado a lado, uma janela por ativo com abas e botões com rótulo', () => {
  MF.conectar({ linha: (tk) => (tk === 'PETR4' ? { ticker: 'PETR4', preco: 30 } : null), resumo: (tk, r) => '<p>resumo ' + tk + (r ? ' com linha' : '') + '</p>', preco: () => ({ px: 30, d1: 1.5, txt: 'R$ 30,00' }), nome: (tk) => (tk === 'PETR4' ? 'Petrobras' : ''), render() {} });
  let h = MF.envolver('<div class="ap-ativo">FICHA</div>', 'PETR4');
  assert.match(h, /class="mf90" data-mf90-modo="ficha"/); assert.match(h, /FICHA/); assert.match(h, /--ca:#008542/, 'Petrobras verde');
  MF.abrir('XPTO3');
  const st = MF.estado(); st.modo = 'mesa';
  h = MF.envolver('<div>FICHA</div>', 'PETR4');
  assert.doesNotMatch(h, /FICHA/); assert.match(h, /data-mf-jan="PETR4"/); assert.match(h, /data-mf-jan="XPTO3"/);
  assert.match(h, /role="tablist" aria-label="Abas de PETR4"/); assert.match(h, /aria-label="Fechar PETR4"/); assert.match(h, /resumo PETR4 com linha/);
  assert.match(h, /Este ativo não tem ficha da B3/, 'sem linha do Rankings, a janela oferece a ficha cheia');
  assert.doesNotMatch(h, /<nav/, 'abas nunca em <nav> (§10.4)');
  st.modo = 'ficha';
});
test('cor do ativo: marca conhecida, reserva estável e sem âmbar nem azul-marinho na reserva', () => {
  assert.deepStrictEqual(COR.de('PETR4'), { cor: '#008542', marca: true });
  assert.strictEqual(COR.de('PETR3').cor, COR.de('BMFBOVESPA:PETR4').cor);
  assert.strictEqual(COR.de('ZZZZ3').cor, COR.de('ZZZZ11').cor);
  assert.ok(COR.RESERVA.includes(COR.de('QWER3').cor));
  for (const c of COR.RESERVA) { const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); assert.ok(!(r > 180 && g > 120 && b < 80), c + ' parece âmbar'); assert.ok(!(b > 60 && r < 40 && g < 60 && b < 140), c + ' parece azul-marinho'); }
});
test('calendário: semanas de segunda a sexta cobrem o mês; fim de semana vai para a segunda', () => {
  const L = CAL.semanas('2027-01');
  assert.strictEqual(L[0][0], '2026-12-28'); assert.ok(L.at(-1).includes('2027-01-29'));
  assert.ok(L.every((s) => s.length === 5));
  assert.strictEqual(CAL.util('2027-01-02'), '2027-01-04'); assert.strictEqual(CAL.util('2027-01-03'), '2027-01-04');
  const m = CAL.porDia([{ tk: 'A', d: '2027-01-02' }, { tk: 'B', d: '2027-01-04' }, { tk: '', d: '2027-01-05' }]);
  assert.deepStrictEqual(Object.keys(m), ['2027-01-04']); assert.strictEqual(m['2027-01-04'].length, 2);
});
test('calendário: o mês desenha logos que abrem a ficha, "+N" quando não cabe e as vistas Semana, Dia e Lista', () => {
  const ev = Array.from({ length: 11 }, (_, i) => ({ tk: 'TST' + String.fromCharCode(65 + i) + '3', d: '2027-01-14', tit: 'Dividendo' }));
  const h = CAL.html({ id: 't1', eventos: ev, lista: '<p>LISTA</p>', hoje: '2027-01-10', limite: 8 });
  assert.match(h, /data-fa-abrir="TSTA3"/); assert.match(h, />\+3</); assert.match(h, /aria-label="Próximo mês"/);
  CAL._estado.t1.mes = '2027-01';
  for (const [v, re] of [['semana', /TSTA3/], ['dia', /Nada marcado|TSTA3/], ['lista', /LISTA/]]) { CAL._estado.t1.vista = v; CAL._estado.t1.dia = '2027-01-14'; assert.match(CAL.html({ id: 't1', eventos: ev, lista: '<p>LISTA</p>', hoje: '2027-01-10' }), re, v); }
});
test('balanços: próximo e último resultado viram eventos; "só os meus" filtra pela carteira', () => {
  const doc = { br: [{ tk: 'PETR4', prox: '2027-03-04', cap: 400000 }, { tk: 'WEGE3', ult: '2026-10-22', prox: '2027-02-18', cap: 200000 }], us: [{ tk: 'AAPL', prox: '2027-01-28' }] };
  const ev = CAL.eventosBalanco(doc, 'br', { ehMeu: (t) => t === 'WEGE3', nome: (t) => t });
  assert.deepStrictEqual(ev.map((x) => x.tk + ':' + x.d + (x.ja ? ':ja' : '')), ['WEGE3:2026-10-22:ja', 'WEGE3:2027-02-18', 'PETR4:2027-03-04']);
  assert.deepStrictEqual(CAL.eventosBalanco(doc, 'br', { meus: true, ehMeu: (t) => t === 'WEGE3', nome: (t) => t }).map((x) => x.tk), ['WEGE3', 'WEGE3']);
  assert.strictEqual(CAL.eventosBalanco(doc, 'us', { ehMeu: () => false, nome: (t) => t })[0].tk, 'AAPL');
});
test('script dos balanços: data em Brasília, janela de datas e um código por empresa', async () => {
  const S = await import('../scripts/balancos-calendario.mjs');
  assert.strictEqual(S.dia(Date.parse('2027-01-28T01:00:00Z') / 1000), '2027-01-27', 'balanço de noite nos EUA fica no dia de Brasília');
  const x = S.linha({ s: 'BMFBOVESPA:PETR4', d: ['PETR4', 'Petrobras', Date.parse('2027-03-04T12:00:00Z') / 1000, Date.parse('2026-11-06T12:00:00Z') / 1000, 4e11, 1e7, 30] }, '2026-12-29');
  assert.deepStrictEqual([x.tk, x.prox, x.ult], ['PETR4', '2027-03-04', '2026-11-06']);
  assert.strictEqual(S.linha({ s: 'X:OLD3', d: ['', '', Date.parse('2020-01-01') / 1000, Date.parse('2019-01-01') / 1000] }, '2026-12-29'), null, 'data velha não entra');
  const um = S.umPorEmpresa([{ tk: 'PETR3', vol: 1e6, px: 30 }, { tk: 'PETR4', vol: 5e6, px: 29 }, { tk: 'VALE3', vol: 1, px: 1 }], (t) => ({ PETR3: 'c1', PETR4: 'c1', VALE3: 'c2' })[t]);
  assert.deepStrictEqual(um.map((y) => y.tk).sort(), ['PETR4', 'VALE3']);
  assert.deepStrictEqual(S.enxuga({ tk: 'A', nome: null, prox: '2027-01-01', cap: 2.6e9 }), { tk: 'A', prox: '2027-01-01', cap: 2600 });
});
test('script do Sobre a empresa: acha pelo CNPJ, junta presidente e fundadores e corta o resumo na frase', async () => {
  const S = await import('../scripts/empresas-sobre.mjs');
  assert.strictEqual(S.formata('33000167000101'), '33.000.167/0001-01');
  const j = S.juntar([{ cnpj: { value: '33.000.167/0001-01' }, item: { value: 'http://www.wikidata.org/entity/Q213470' }, artigo: { value: 'https://pt.wikipedia.org/wiki/Petrobras' }, sedeLabel: { value: 'Rio de Janeiro' }, ceoLabel: { value: 'Q123' } }, { cnpj: { value: '33000167000101' }, ceoLabel: { value: 'Fulana' }, fundLabel: { value: 'Getúlio Vargas' } }]);
  assert.deepStrictEqual(j['33000167000101'].ceo, ['Fulana']); assert.deepStrictEqual(j['33000167000101'].fund, ['Getúlio Vargas']); assert.strictEqual(j['33000167000101'].sede, 'Rio de Janeiro');
  const pt = S.porTicker([{ tk: { value: 'PETR4' }, item: { value: 'x/Q1' } }, { tk: { value: 'ZZZZ3' } }], { PETR4: '33000167000101' });
  assert.deepStrictEqual(pt.map((b) => b.cnpj.value), ['33000167000101'], 'código da bolsa vira o CNPJ do cadastro; código fora do cadastro sai');
  const t = S.corta('A'.repeat(300) + '. ' + 'B'.repeat(700) + '. fim', 900); assert.ok(t.endsWith('.') && t.length <= 900);
});
test('ficha de BDR, REIT e ETF sai dos arquivos que o app já tem', () => {
  const bdr = JSON.parse(ler('dados-publicos/bdr-reit.json')), etf = JSON.parse(ler('dados-publicos/etf-eua.json'));
  const d = { bdr, etf };
  const b = bdr.bdr[0]; assert.strictEqual(SB.achar(b.tk, d).tipo, 'bdr');
  assert.strictEqual(SB.achar(bdr.reit[0].tk, d).tipo, 'reit');
  assert.strictEqual(SB.achar('SPY', d).tipo, 'etf');
  assert.strictEqual(SB.achar('PETR4', d), null);
});
test('ligações: scripts na página e no offline, calendário na Agenda, proventos no mês e Sobre na aba Empresa', () => {
  const idx = ler('src/index.html'), sw = ler('src/service-worker.js');
  for (const f of ['src/shared/cor-ativo-v1790.js', 'src/analysis/ficha-sem-base-v1790.js', 'src/analysis/mesa-fichas-v1790.js', 'src/market/calendario-empresas-v1790.js']) { assert.ok(idx.includes(f), f + ' no index'); assert.ok(sw.includes('"' + f + '"'), f + ' no CORE'); }
  assert.ok(idx.indexOf('mesa-fichas-v1790') < idx.indexOf('src="analises-plus.js'), 'mesa antes do analises-plus');
  assert.match(ler('src/navigation/mesa-tv-v1244.js'), /DiarioCalendarioEmpresas\?\.balancos/);
  assert.match(ler('src/analysis/analises-plus.js'), /MF\(\)\.envolver\(h,st\.tk\)/);
  assert.match(ler('src/analysis/ficha-completa-v1754.js'), /sobre: 'empresas-sobre-br\.json'/);
  const PV = require('../src/market/proventos-v1695.js');
  const doc = { confirmados: [{ tk: 'PETR4', tipo: 'Dividendo', com: '2026-12-15', pag: '2026-12-28', v: 0.5 }], projetados: [{ tk: 'VALE3', mes: '2027-03', de: '2027-03-05', ate: '2027-03-12', dia: 9, anos: 3, de_anos: 4, ult: 2.1 }] };
  const pag = PV.eventosCalendario(doc, 'pag', false, () => 0); assert.deepStrictEqual(pag.map((x) => x.tk + ':' + x.d), ['PETR4:2026-12-28'], 'já passou e ainda aparece no mês');
  const com = PV.eventosCalendario(doc, 'com', false, () => 100); assert.deepStrictEqual(com.map((x) => x.tk + ':' + x.d + ':' + x.est), ['PETR4:2026-12-15:false', 'VALE3:2027-03-09:true']);
  assert.ok(com[0].meu && /você: R\$ 50,00/.test(com[0].val));
  assert.match(ler('.github/workflows/vigia.yml'), /Calendário de balanços e Sobre a empresa \(v1790\)/);
});

test('v1791: juros dos governos, Xangai e ETFs da B3 ganham ficha; o ETF sai da coleta nova', async () => {
  assert.strictEqual(SB.achar('BR10A', {}).tipo, 'juro'); assert.strictEqual(SB.achar('TVC:US10Y', {}).tipo, 'juro');
  assert.strictEqual(SB.achar('SSE:000001', {}).tipo, 'indice'); assert.strictEqual(SB.achar('SHCOMP', {}).tipo, 'indice');
  assert.strictEqual(SB.achar('BOVA11', {}).tipo, 'etfb3', 'ETF conhecido abre a ficha mesmo antes da coleta');
  assert.strictEqual(SB.achar('ZZZZ11', { etfb3: { etfs: { ZZZZ11: { px: 10 } } } }).tipo, 'etfb3');
  assert.strictEqual(SB.achar('ABCD11', {}), null);
  const h = SB.html('US10A'); assert.match(h, /Juros de 10 anos · Estados Unidos/); assert.match(h, /pontos-base/);
  assert.match(SB.html('SHCOMP'), /Bolsa de Xangai/);
  const E3 = await import('../scripts/etfs-b3.mjs'), cols = ['name', 'description', 'close', 'change', 'volume', 'Perf.YTD', 'Perf.Y', 'Perf.3Y', 'Perf.5Y'];
  assert.deepStrictEqual(E3.linha({ s: 'BMFBOVESPA:BOVA11', d: ['BOVA11', 'ISHARES BOVA', 150.5, 0.42, 1000, 10.04, 12.36, null, 40] }, cols), ['BOVA11', { nome: 'ISHARES BOVA', px: 150.5, d1: 0.4, ano: 10, a1: 12.4, a5: 40, vf: 150500 }]);
  assert.strictEqual(E3.linha({ s: 'BMFBOVESPA:PETR4', d: ['PETR4', 'x', 30] }, cols), null, 'só código de fundo (11)');
  assert.ok(E3.LISTA.includes('IVVB11'));
});

test('v1791: o calendário abre no mês da temporada e a pessoa navega livre depois', () => {
  const ev = [{ tk: 'AAAA3', d: '2027-01-14' }];
  for (let i = 0; i < 9; i++) ev.push({ tk: 'B' + i + 'AA3', d: '2027-02-' + String(10 + i).padStart(2, '0') });
  assert.strictEqual(CAL.mesInicial(ev, '2027-01-05'), '2027-02', 'janeiro quase vazio abre em fevereiro');
  assert.strictEqual(CAL.mesInicial(ev.slice(0, 3), '2027-01-05'), '2027-01', 'sem temporada perto fica no mês atual');
  const h = CAL.html({ id: 'tAuto', eventos: ev, hoje: '2027-01-05' });
  assert.match(h, /fevereiro de 2027/i); assert.match(h, /Abri em fevereiro/);
  CAL._estado.tAuto.auto = false; CAL._estado.tAuto.mes = '2027-01';
  const h2 = CAL.html({ id: 'tAuto', eventos: ev, hoje: '2027-01-05' });
  assert.match(h2, /janeiro de 2027/i); assert.doesNotMatch(h2, /Abri em/);
  assert.match(h, /ce-sem[^"]*vazia/, 'semana sem nada fica compacta');
  const css = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/market/calendario-empresas-v1790.js'), 'utf8');
  assert.match(css, /html:root:root:root body #app#app \.ce90/); assert.match(css, /appearance:none!important/);
});

test('v1791: o Sobre pede os resumos em lote e segue os redirecionamentos', async () => {
  const S = await import('../scripts/empresas-sobre.mjs');
  assert.strictEqual(S.tituloDe('https://pt.wikipedia.org/wiki/Vale_(empresa)'), 'Vale (empresa)');
  const j = { query: { redirects: [{ from: 'Vale S.A', to: 'Vale (empresa)' }], pages: [{ title: 'Vale (empresa)', extract: 'A Vale é uma mineradora.' }, { title: 'Gerdau', missing: true }] } };
  const o = S.doLote(j, ['Vale S.A', 'Gerdau']);
  assert.deepStrictEqual(Object.keys(o), ['Vale S.A']); assert.match(o['Vale S.A'].link, /Vale_\(empresa\)/);
});
