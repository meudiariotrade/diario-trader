'use strict';
/* v1509 — Fase do ciclo econômico (Brasil e EUA), setores por fase e Áurea respondendo sobre o ciclo.
 * Só módulos nativos do Node. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const mod = () => import('../scripts/atualizar-ciclo-economico.mjs');

/* Série mensal sintética: índice com crescimento que oscila num ciclo de 48 meses. */
function economia(meses = 300, periodo = 48, ini = '1995-01') {
  const out = []; let v = 100; let [a, m] = ini.split('-').map(Number);
  for (let i = 0; i < meses; i++) {
    const g = 0.2 + 0.4 * Math.sin((2 * Math.PI * i) / periodo);
    v *= 1 + g / 100;
    out.push([`${a}-${String(m).padStart(2, '0')}`, v]);
    m++; if (m > 12) { m = 1; a++; }
  }
  return out;
}

test('ciclo: as quatro fases aparecem na ordem do ciclo', async () => {
  const { transformar, zMovel, composto, classificarFases } = await mod();
  const s = economia();
  const z = zMovel(transformar(s, 'g12'));
  const z2 = zMovel(transformar(s.map(([ym, v]) => [ym, v * 1.01]), 'g12'));
  const fases = classificarFases(composto([z, z2]));
  assert.ok(fases.length > 100);
  const ordem = ['recuperacao', 'expansao', 'desaceleracao', 'contracao'];
  const trocas = [];
  for (let i = 1; i < fases.length; i++) if (fases[i].fase !== fases[i - 1].fase) trocas.push([fases[i - 1].fase, fases[i].fase]);
  assert.ok(trocas.length >= 8, 'poucas trocas: ' + trocas.length);
  for (const [de, para] of trocas) assert.equal(para, ordem[(ordem.indexOf(de) + 1) % 4], `${de} → ${para}`);
});

test('ciclo: o z de um mês não muda quando chegam meses novos (sem olhar o futuro)', async () => {
  const { transformar, zMovel } = await mod();
  const s = economia(260);
  const curto = new Map(zMovel(transformar(s.slice(0, 200), 'g12')));
  const longo = new Map(zMovel(transformar(s, 'g12')));
  for (const [ym, z] of curto) assert.equal(longo.get(ym), z, ym);
});

test('ciclo: sinal invertido e diferença em 12 meses', async () => {
  const { transformar, zMovel } = await mod();
  const s = Array.from({ length: 80 }, (_, i) => [`${2000 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`, 5 + (i % 7)]);
  const d = transformar(s, 'd12');
  assert.equal(d[0][0], '2001-01');
  assert.equal(d[0][1], s[12][1] - s[0][1]);
  const zp = zMovel(d); const zn = zMovel(d, { sinal: -1 });
  assert.equal(zp.length, zn.length);
  zp.forEach((x, i) => assert.equal(Math.abs(x[1] + zn[i][1]) < 1e-12, true));
});

test('setores: o retorno do mês usa a fase conhecida com 2 meses de atraso', async () => {
  const { setoresPorFase } = await mod();
  const meses = Array.from({ length: 40 }, (_, i) => `${2010 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`);
  /* Fase alterna a cada mês; o setor sobe 2% exatamente nos meses cuja fase com atraso é expansão. */
  const fases = meses.map((ym, i) => ({ ym, fase: i % 2 ? 'expansao' : 'contracao' }));
  const faseDe = new Map(fases.map((f) => [f.ym, f.fase]));
  const idx = []; const set = []; let a = 100, b = 100;
  meses.forEach((ym, i) => {
    if (i > 0) { const ref = meses[i - 3]; const f = ref ? faseDe.get(ref) : null; b *= f === 'expansao' ? 1.02 : 1.0; }
    idx.push([ym, a]); set.push([ym, b]);
  });
  const r = setoresPorFase(fases, [{ id: 'S', nome: 'Setor', serie: set }], idx, 2);
  const exp = r.expansao.setores[0], con = r.contracao.setores[0];
  assert.ok(Math.abs(exp.media - 2) < 0.01, 'expansão ' + exp.media);
  assert.ok(Math.abs(con.media) < 0.01, 'contração ' + con.media);
  assert.equal(exp.bate_indice_pct, 100);
  assert.equal(exp.amostra_pequena, true);
});

test('B3: resposta anual vira fechamento do último dia de cada mês', async () => {
  const { b3AnoParaMensal } = await mod();
  const j = { results: [
    { day: 1, rateValue1: '1.000,50', rateValue2: '1.100,00' },
    { day: 30, rateValue1: '1.050,25', rateValue2: null },
    { day: 31, rateValue1: '1.060,00' },
  ] };
  assert.deepEqual(b3AnoParaMensal(j, 2020), [['2020-01', 1060], ['2020-02', 1100]]);
  assert.deepEqual(b3AnoParaMensal({}, 2020), []);
});

test('montarMercado: fase atual, componentes e antecedentes com fonte', async () => {
  const { montarMercado, SERIES } = await mod();
  const s = economia(300, 48, '1990-01');
  const brutas = {};
  for (const d of [...SERIES.eua.coincidentes, ...SERIES.eua.antecedentes]) brutas[d.id] = s.map(([ym, v], i) => [ym, d.tipo === 'g12' ? v * (1 + i * 1e-4) : 50 + Math.sin(i / 7)]);
  const m = montarMercado(SERIES.eua, brutas);
  assert.ok(m.atual && m.atual.nome && m.atual.mes);
  assert.equal(m.coincidentes.length, 4);
  assert.ok(m.coincidentes.every((c) => /FRED/.test(c.fonte)));
  assert.ok(['subindo', 'caindo', 'de lado'].includes(m.antecedentes.leitura));
  assert.ok(m.historico.length > 100);
});

test('workflow e versão: coleta no fluxo de macro, arquivo publicado e versão 1509', () => {
  const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/macro-fiscal-dados.yml'), 'utf8');
  assert.match(wf, /atualizar-ciclo-economico\.mjs/);
  assert.match(wf, /dados-publicos\/ciclo-economico\.json/);
  const sc = fs.readFileSync(path.join(ROOT, 'scripts/atualizar-ciclo-economico.mjs'), 'utf8');
  assert.doesNotMatch(sc, /supabase\.co|createClient|SUPABASE_/i);
});
