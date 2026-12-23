// v1699: uma entrada por taxa. Este teste impede a volta de taxa fixa no código e de leitura por conta própria.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const R = path.resolve(__dirname, '..'), T = require('../src/shared/taxas-registro-v1699.js'), ler = (f) => fs.readFileSync(path.join(R, f), 'utf8');
const AG = Date.parse('2026-12-22T23:30:00Z');
const A = () => ({ macroFiscal: { brasil: { selic_meta: { valor: 13.75, data: '22/12/2026' }, ipca_12m: { valor: 4.82, data: '01/11/2026' }, juro_real_expost: 8.52, dolar_ptax: { valor: 5.66, data: '22/12/2026' } } },
  fred: { series: { DFEDTARU: [['2026-12-22', 4.25]], DFEDTARL: [['2026-12-22', 4]], EFFR: [['2026-12-21', 4.14]], DGS10: [['2026-12-21', 5.02]], DGS2: [['2026-12-21', 4.86]] } },
  ntnb: { dataBase: '2026-12-21', titulos: [{ titulo: 'Tesouro IPCA+', vencimento: '2029-05-15', taxaCompra: 7.05 }, { titulo: 'Tesouro IPCA+', vencimento: '2035-05-15', taxaCompra: 7.43 }, { titulo: 'Tesouro IPCA+ com Juros Semestrais', vencimento: '2037-05-15', taxaCompra: 7.34 }] } });
test('valores oficiais saem conferidos', () => {
  const L = T.ler(A(), AG); assert.equal(L.selic.v, 13.75); assert.equal(L.cdi.v, 13.65); assert.equal(L.juroReal.v, 8.52); assert.equal(L.fed.v, 4.125); assert.equal(L.us10y.v, 5.02); assert.equal(L.ntnb.v, 7.34);
  for (const k of ['selic', 'cdi', 'ipca12', 'juroReal', 'ntnb', 'fed', 'us10y', 'us2y', 'ptax']) assert.equal(L[k].st, 'conferida', k);
});
test('fonte fora, valor impossível, dado velho e contas que divergem', () => {
  assert.equal(T.ler({}, AG).selic.v, null); assert.equal(T.ler({}, AG).selic.st, 'ausente');
  const a = A(); a.macroFiscal.brasil.selic_meta.valor = 137.5; assert.equal(T.ler(a, AG).selic.st, 'fora_da_faixa'); assert.equal(T.ler(a, AG).juroReal.v, null);
  const b = A(); b.macroFiscal.brasil.selic_meta.data = '01/11/2026'; assert.equal(T.ler(b, AG).selic.st, 'vencida');
  const c = A(); c.fred.series.DFEDTARL = [['2026-12-22', 3]]; assert.equal(T.ler(c, AG).fed.st, 'divergente');
  const d = A(); d.juros = { selic: { v: 14, d: '22/12/2026' } }; assert.equal(T.ler(d, AG).selic.st, 'divergente');
  const e = A(); e.juros = { selic: { v: 14, d: '16/12/2026' } }; assert.equal(T.ler(e, AG).selic.v, 13.75, 'vale a data mais nova');
});
test('toda taxa tem fonte, unidade, faixa e prazo', () => { for (const [k, r] of Object.entries(T.REGISTRO)) { assert.ok(r.nome && r.un && r.serie && r.ler.length, k); assert.ok(r.faixa[0] < r.faixa[1] && r.idade > 0, k); } });
test('os arquivos publicados de hoje entram no registro com valor', () => {
  const j = (f) => JSON.parse(ler('dados-publicos/' + f)), L = T.ler({ macroFiscal: j('macro-fiscal.json'), fred: j('fred-eua.json'), ntnb: j('ntnb-tesouro.json') }); for (const k of ['selic', 'ipca12', 'fed', 'us10y', 'ntnb']) assert.ok(L[k].v != null, k + ': ' + L[k].motivo);
});
test('módulo central sem taxa carregada devolve vazio, nunca zero nem valor fixo', () => {
  delete require.cache[require.resolve('../src/shared/dados-unicos-v1652.js')]; const D = require('../src/shared/dados-unicos-v1652.js'); assert.equal(D.macro.valor('selic'), undefined); assert.ok(!Number.isFinite(Number(D.macro.valor('selic')))); assert.equal(D.macro.RESERVA, undefined);
  D.alimentar(A()); assert.equal(D.macro.valor('ntnb'), 7.34); assert.equal(D.macro.selic().v, 13.75);
});
const arquivos = (dir, l = []) => { for (const e of fs.readdirSync(path.join(R, dir), { withFileTypes: true })) { const p = dir + '/' + e.name; if (e.isDirectory()) { if (!/cursos|node_modules|_shared\/vendor/.test(p)) arquivos(p, l); } else if (/\.(js|cjs|mjs|ts)$/.test(e.name) && !/app-core|app-layers|\.min\./.test(e.name)) l.push(p); } return l; };
test('nenhuma taxa fixa de reserva no código', () => {
  const nome = /(selic|cdi\b|ipca|ntnb|juro_?real|us_?10|us_?2y|fed\b|treasury)/i, reserva = /(\?\?|\|\|)\s*(\d{1,2}[.,]\d+|1[0-9])\b/, tab = /\{\s*selic\s*:\s*\d+[.,]?\d*\s*,\s*(cdi|ipca)/i, ruins = [];
  for (const f of [...arquivos('src'), ...arquivos('scripts')]) ler(f).split('\n').forEach((l, i) => {
    if (/^\s*(\/\/|\*|\/\*)/.test(l) || l.length > 6000) return;
    for (const m of l.matchAll(new RegExp(reserva, 'g'))) { const antes = l.slice(Math.max(0, m.index - 70), m.index); if (nome.test(antes.split(/[;,{}]/).pop())) ruins.push(f + ':' + (i + 1) + ' ' + l.slice(Math.max(0, m.index - 50), m.index + 12)); }
    if (tab.test(l)) ruins.push(f + ':' + (i + 1) + ' tabela de reserva');
  });
  assert.deepEqual(ruins, [], 'taxa nova entra em src/shared/taxas-registro-v1699.js');
});
test('FIIs, valuation do Ibovespa e macro usam o registro', () => { for (const f of ['scripts/atualizar-fiis.mjs', 'scripts/atualizar-valuation-crises.mjs', 'scripts/atualizar-macro-fiscal.mjs']) assert.match(ler(f), /taxas-registro-v1699\.js/, f); });
