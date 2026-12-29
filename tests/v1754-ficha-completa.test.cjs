'use strict';
/* v1754 — Ficha completa, nota única e um lugar só de dados. */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), ler = (f) => JSON.parse(fs.readFileSync('dados-publicos/' + f + '.json', 'utf8')), src = (f) => fs.readFileSync('src/' + f, 'utf8');
const F = require('../src/shared/dados-certificados-v1699.js'), SI = require('../src/analysis/screeners-inteligencia.js'); Object.assign(globalThis, { DiarioFiscal: F, DiarioScreenersInteligencia: SI });
const D = require('../src/shared/dados-unicos-v1652.js'), C = require('../src/shared/catalogo-fundamentos-v1754.js'), K = require('../src/analysis/ficha-completa-v1754.js'), T = require('../src/analysis/research-teses-quant.js'); globalThis.DiarioCatalogo = C; globalThis.DiarioDados = D;
const fis = ler('fiscal-dados'), perto = (a, b, f = 0.02) => assert.ok(Math.abs(a - b) <= Math.abs(b) * f + 0.011, a + ' ≠ ' + b);
D.alimentar({ fiscal: fis });
const cr = { ticker: 'PETR4', valor_mercado_brl: 40 * fis.br.PETR4.acoes, setor: 'Energy Minerals', preco_referencia: 40, liquidez_diaria_brl: 2e9, momentum_12_1: 30, volatilidade_12m: 35 }, linha = D.certificarLinha(cr);

test('indicadores novos: conta refeita à mão com o balanço oficial da PETR4', () => {
  const f = fis.br.PETR4, luc = f.lucc ?? f.luc, dl = f.div - f.cx;
  perto(linha.margem_bruta, (1 - f.cpv / f.rec) * 100); perto(linha.margem_ebit, (f.ebit / f.rec) * 100); perto(linha.roa, (luc / f.at) * 100); perto(linha.roce, (f.ebit / (f.at - f.pc)) * 100); perto(linha.giro_ativo, f.rec / f.at);
  perto(linha.liq_corrente, f.ac / f.pc); perto(linha.p_receita, 40 / (f.rec / f.acoes)); perto(linha.p_ativo, 40 / (f.at / f.acoes)); perto(linha.div_liq_ebit, dl / f.ebit); perto(linha.passivo_ativo, 1 - f.pl / f.at);
});
test('banco não ganha número que não se aplica, e o motivo aparece', () => {
  const b = D.certificarLinha({ ...cr, ticker: 'ITUB4', setor: 'Finance' }); for (const k of ['margem_bruta', 'liq_corrente', 'ev_ebit', 'f_score']) assert.equal(C.valor(b, k), null, k); assert.ok(b.roa > 0); assert.match(C.ficha(b).flatMap((g) => g.itens).find((x) => x.k === 'liq_corrente').texto, /Não se aplica/);
});
test('nota única: a linha certificada, o diagnóstico e as Teses dão o mesmo número', () => {
  const d = SI.diagnostics('BR', linha); assert.equal(linha.score_quant_br, d.modelScore); assert.equal(d.parts.length, 8); assert.equal(linha.pilares.solidez, d.parts.find((p) => p.id === 'solidez').score); assert.match(linha.score_model_version, /^v4\.0/);
  const a = T.avaliarQuantAcao({ ...linha, preco: 40 }); assert.equal(a.fscore, Math.round((linha.f_score / linha.f_score_de) * 9)); perto(a.saude5, (linha.pilares.qualidade + linha.pilares.caixa + linha.pilares.solidez + linha.pilares.crescimento) / 80); assert.ok(a.scoreMensal <= linha.score_quant_br + 0.1);
});
test('nota não muda com aluguel, consenso ou tom: são sinais ao lado', () => { const a = src('analysis/analises-plus.js'); assert.doesNotMatch(a, /_notaBase|r\.nota\s*[+-]=/); assert.doesNotMatch(a, /\/ 4'|Nota Raio-X/); });
test('preço muda, múltiplo muda junto; margem e retorno ficam', () => { const r = D.reprecificar({ ...linha }, 80); for (const k of ['p_receita', 'p_ebitda', 'p_ativo', 'pl', 'pvp']) perto(r[k], linha[k] * 2, 0.01); assert.equal(r.roa, linha.roa); perto(r.ev_ebit / r.ev_ebitda, linha.ev_ebit / linha.ev_ebitda, 0.01); });
test('aluguel vem de um arquivo só, sem dobrar', () => { const a = ler('aluguel-b3'), b = ler('consenso-btc'); /* v1774: as duas rotinas rodam em horas diferentes; compara o mesmo dia */ const dia = a.ativos.PETR4.hist.find(([d]) => d === b.btc_data); assert.ok(dia, 'a cópia é de ' + b.btc_data + ', fora do histórico do arquivo principal'); assert.equal(b.btc.PETR4.qtd, dia[1]); assert.equal(a.ativos.PETR4.hist.at(-1)[1], a.ativos.PETR4.q); const s = fs.readFileSync('scripts/atualizar-consenso-btc.mjs', 'utf8'); assert.doesNotMatch(s, /LendingOpenPosition', iso|bdiPost/); });
test('catálogo: todo indicador tem fórmula, explicação e nome único', () => { const n = C.ITENS.map((x) => x.nome); assert.equal(new Set(n).size, n.length); for (const x of C.ITENS) { assert.ok(x.oque.length > 10 && x.ler.length > 10, x.k); assert.ok(C.formula(x), 'fórmula de ' + x.k); } });
test('F-Score é o de Piotroski: nove perguntas, ano contra ano', () => { const a = { cpv: 60, rec: 100, luc: 10, at: 200, fco: 15, div: 50, ac: 40, pc: 30, acoes: 100 }, b = { cpv: 50, rec: 130, luc: 20, at: 210, fco: 30, div: 45, ac: 50, pc: 30, acoes: 100 }; assert.equal(F.piotroski({ 2024: a, 2025: b }).n, 9); assert.ok(F.piotroski({ 2024: b, 2025: a }).n <= 4); });
test('ano a ano: preço do histórico com a quantidade certa de ações, antes e depois de desdobramento', () => {
  const emp = { a: { 2023: { luc: 100, pl: 500, acoes: 50, rec: 1000, at: 900 }, 2024: { luc: 120, pl: 600, acoes: 100, rec: 1100, at: 1000 } } }, px = { meses: [[Date.UTC(2023, 11, 1) / 1000, 10, 9], [Date.UTC(2024, 11, 1) / 1000, 12, 12]] };
  const [z, a] = K.anuais('XPTO3', emp, { px, acoes: 100, unit: 1, spl: [{ tipo: 'DESDOBRAMENTO', com: '2024-03-01', f: 100 }] }); perto(z.pl, 10); perto(a.pl, 10); perto(a.lpa, 1); perto(z.cresc_lucro_12m, 20);
});
test('proventos antigos são corrigidos por desdobramento, grupamento e bonificação', () => {
  const ev = K.eventosAcoes([{ tipo: 'DESDOBRAMENTO', com: '2024-04-15', f: 100 }, { tipo: 'DESDOBRAMENTO', com: '2024-04-15', f: 100 }, { tipo: 'GRUPAMENTO', cl: '3', com: '2020-01-01', f: 0.1 }, { tipo: 'BONIFICACAO', cl: '4', com: '2021-01-01', f: 10 }], 'BBAS3'); assert.deepEqual(ev.map((e) => e.m), [2, 0.1]);
});
test('quanto rendeu: proventos, CDI, inflação e índice na mesma janela', () => {
  const m = (n, f) => Array.from({ length: n }, (_, i) => [Date.UTC(2025, i, 1) / 1000, 10 * f ** i, 10 * f ** i]), r = K.rendeu({ meses: m(13, 1.01) }, { meses: m(13, 1) }, { cdi: [[Date.UTC(2024, 0, 1) / 1000, 12]], ipca: Array.from({ length: 13 }, (_, i) => [Date.UTC(2025, i, 1) / 1000, 0.5]) }, 1);
  perto(r.acao, 1000 * 1.01 ** 12, 0.001); assert.equal(r.ibov, 1000); assert.ok(r.cdi > 1090 && r.cdi < 1121, String(r.cdi)); assert.ok(r.ipca > 1050 && r.ipca < 1065, String(r.ipca)); assert.equal(K.rendeu({ meses: m(5, 1) }, null, null, 1), null);
});
test('tag along: piso pelo segmento de listagem', () => { assert.equal(K.tagAlong('Novo Mercado', 'WEGE3'), '100%'); assert.equal(K.tagAlong('Nível 2', 'PETR4'), '100%'); assert.equal(K.tagAlong('Nível 1', 'ITUB4'), 'sem garantia na lei'); assert.equal(K.tagAlong('Tradicional', 'XPTO3'), '80% (lei)'); });
test('dados coletados: todas as ações, sem tesouraria entre os donos e sem dono de dono', () => {
  const c = ler('cadastro-br'), E = Object.values(c.empresas); assert.ok(E.length >= 330); assert.ok(E.filter((e) => e.don?.length).length >= 320); for (const e of E) for (const d of e.don || []) { assert.doesNotMatch(d.n, /tesouraria/i); assert.ok(!(d.t > 100.5), d.n); }
  assert.ok(Object.keys(ler('proventos-historico-br').empresas).length >= 270); assert.ok(Object.keys(ler('receita-segmentos-br').empresas).length >= 250);
});
test('um lugar só: Research, Terminal e robô leem a mesma base e a mesma conta', () => {
  const t = src('terminal-pro-v1563.js'), h = src('terminal.html'), i = src('index.html'), sw = src('service-worker.js'); for (const f of ['catalogo-fundamentos-v1754.js', 'screeners-inteligencia.js']) { assert.ok(h.includes(f), f); assert.ok(i.includes(f)); assert.ok(sw.includes(f)); }
  assert.match(t, /certificarLinha\(r\)/); assert.match(t, /DiarioCatalogo/); assert.match(src('analysis/analises.js'), /certificarBR\(data\)/); assert.doesNotMatch(src('analysis/analises-plus.js'), /X\?\.crescimento/);
});
test('coleta automática: o cadastro tem fluxo com hora marcada', () => { const y = fs.readdirSync('.github/workflows').map((f) => fs.readFileSync('.github/workflows/' + f, 'utf8')).filter((s) => s.includes('scripts/cadastro-br.cjs') && /cron:/.test(s)); assert.equal(y.length, 1); });
