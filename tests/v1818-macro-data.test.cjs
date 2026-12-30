/* v1818 — Data de todo número macro: "referente a", "atualizado em", VELHO e "data a conferir". */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.join(__dirname, '..');
const MD = require('../src/shared/macro-data-v1818.js');
const T = require('../src/shared/taxas-registro-v1699.js');
const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');
const HOJE = Date.parse('2026-12-30T15:00:00Z');

test('série mensal com 2 meses de atraso vira VELHO; com 1 mês, não', () => {
  const velho = MD.rotulo({ id: 'ipca12', ref: '01/10/2026', atualizado: '2026-12-30T12:00:00Z' }, HOJE);
  assert.equal(velho.st, 'velho');
  assert.equal(velho.velho, true);
  assert.equal(velho.refTxt, 'out/2026');
  assert.match(velho.texto, /^referente a out\/2026 · atualizado em 30\/12\/2026$/);
  assert.match(MD.html(velho), /VELHO/);
  const ok = MD.rotulo({ id: 'ipca12', ref: '01/11/2026' }, HOJE);
  assert.equal(ok.st, 'ok');
  assert.doesNotMatch(MD.html(ok), /VELHO/);
  // mensal sem id cai no prazo mensal padrão, o mesmo do IPCA no registro
  assert.equal(MD.rotulo({ freq: 'mensal', ref: '2026-10' }, HOJE).st, 'velho');
});

test('prazo vem do registro de taxas quando a série está lá', () => {
  for (const id of T.IDS) assert.equal(MD.prazo(id), T.REGISTRO[id].idade, id);
  assert.equal(MD.prazo('divida_bruta'), 105);
  assert.equal(MD.prazo('qualquer', 'trimestral'), MD.PRAZO_FREQ.trimestral);
});

test('dívida de outubro em 30/12 tem a data à vista e só fica VELHA quando o mês seguinte já devia ter saído', () => {
  const out = MD.rotulo({ id: 'divida_bruta', ref: '01/10/2026', atualizado: '2026-12-30T02:56:24Z' }, HOJE);
  assert.equal(out.st, 'ok');
  assert.equal(out.texto, 'referente a out/2026 · atualizado em 29/12/2026');
  assert.equal(MD.rotulo({ id: 'divida_bruta', ref: '01/09/2026' }, HOJE).st, 'velho');
});

test('número sem data mostra "data a conferir" e nunca a data de hoje', () => {
  for (const ref of [null, undefined, '', 'vigente', 'sem data']) {
    const r = MD.rotulo({ id: 'divida_bruta', ref }, HOJE);
    assert.equal(r.st, 'sem_data', String(ref));
    assert.equal(r.velho, false);
    assert.equal(r.texto, 'data a conferir');
    assert.match(MD.html(r), /data a conferir/);
    assert.doesNotMatch(MD.html(r), /30\/12\/2026/);
    assert.equal(MD.texto(r), 'data a conferir');
  }
});

test('referência de cada frequência e formatos de data das fontes', () => {
  assert.equal(MD.refIso('01/10/2026', 'mensal'), '2026-10-01');
  assert.equal(MD.refIso('2026-10', 'mensal'), '2026-10-01');
  assert.equal(MD.refIso('out/26', 'mensal'), '2026-10-01');
  assert.equal(MD.refIso('outubro de 2026', 'mensal'), '2026-10-01');
  assert.equal(MD.refIso('3º tri/2026', 'trimestral'), '2026-07-01');
  assert.equal(MD.refIso('2026-08-15', 'trimestral'), '2026-07-01');
  assert.equal(MD.refIso('29/12/2026', 'diaria'), '2026-12-29');
  assert.equal(MD.refIso(1420210800, 'diaria'), '2015-01-02');
  assert.equal(MD.rotulo({ freq: 'trimestral', ref: '2026-07-01' }, HOJE).refTxt, '3º tri/2026');
  assert.equal(MD.rotulo({ freq: 'trimestral', ref: '2026-07-01' }, HOJE).st, 'ok');
  assert.equal(MD.rotulo({ id: 'selic', ref: '29/12/2026' }, HOJE).refCurto, '29/12/26');
  assert.equal(MD.freqPeloNome('Dívida bruta / PIB'), 'mensal');
  assert.equal(MD.freqPeloNome('Selic meta'), 'diaria');
  assert.equal(MD.freqPeloNome('PIB (tri. anualizado)'), 'trimestral');
});

test('macro-fiscal real: cada item do Brasil sai com referência ou "data a conferir"', () => {
  const mf = JSON.parse(ler('dados-publicos/macro-fiscal.json'));
  const ids = { selic_meta: 'selic', ipca_12m: 'ipca12', ipca_mes: 'ipca_mes', desemprego_pnad: 'desemprego', ibc_br_12m: 'ibc_br', igpm_12m: 'igpm12', dolar_ptax: 'ptax', divida_bruta_pib: 'divida_bruta', divida_liquida_pib: 'divida_liquida', reservas_usd_bi: 'reservas', focus_ipca_12m: 'focus12m' };
  for (const [k, id] of Object.entries(ids)) {
    const r = MD.doItem(id, mf.brasil[k], mf.gerado_em, Date.parse(mf.gerado_em));
    assert.ok(r.st === 'ok' || r.st === 'velho' || r.st === 'sem_data', k);
    if (mf.brasil[k]?.data) assert.notEqual(r.st, 'sem_data', k);
  }
  assert.equal(MD.doItem('divida_bruta', mf.brasil.divida_bruta_pib, mf.gerado_em).refTxt, MD.refTexto(MD.refIso(mf.brasil.divida_bruta_pib.data, 'mensal'), 'mensal'));
});

test('telas usam a função única: Terminal ECST, Research, Economia e Juros, Bancos centrais, Painel EUA e Central', () => {
  const term = ler('src/terminal-pro-v1563.js');
  assert.match(term, /refCel1818/);
  assert.doesNotMatch(term, /dataCurta\(ptData\(o\?\.data\)\)\)\}<\/td>/, 'ECST Brasil ainda mostra o dia cru');
  for (const id of ['divida_bruta', 'divida_liquida', 'ipca12', 'focus12m', 'reservas', 'ibc_br', 'desemprego', 'ptax']) assert.match(term, new RegExp("id: '" + id + "'"), id);
  assert.match(ler('src/analysis/analises.js'), /DiarioMacroData/);
  assert.match(ler('src/domains/core/17-fontes-e-balancos.js'), /per1818/);
  assert.match(ler('src/market/bancos-centrais-v1693.js'), /refTaxa\(b\)/);
  assert.match(ler('src/shared/painel-eua-v1707.js'), /velho1818/);
  assert.match(ler('src/intelligence/central-modulos.js'), /DiarioMacroData/);
  assert.match(ler('src/terminal-pro-v1563.css'), /#bbg-workspace \.md1818-velho\{[^}]*background:var\(--amber\)[^}]*color:#000/);
  for (const f of ['src/index.html', 'src/terminal.html']) assert.match(ler(f), /src\/shared\/macro-data-v1818\.js/, f);
  assert.match(ler('src/service-worker.js'), /"src\/shared\/macro-data-v1818\.js"/);
});
