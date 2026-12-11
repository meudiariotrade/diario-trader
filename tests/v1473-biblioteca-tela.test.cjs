'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const BH = require('../src/market/biblioteca-historica.js');

test('correlação alinha os preços nas datas comuns: segunda-feira do Bitcoin mede sexta→segunda', () => {
  const series = {
    IBOV: { d: ['2026-12-04', '2026-12-07'], c: [100, 110] },
    BTC: { d: ['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07'], c: [50, 40, 45, 55] },
  };
  const al = BH.alinhar(series, ['IBOV', 'BTC']);
  assert.deepEqual(al.D, ['2026-12-07']);
  assert.ok(Math.abs(al.cols[0][0] - 10) < 1e-9);
  assert.ok(Math.abs(al.cols[1][0] - 10) < 1e-9); // 50 → 55, não 45 → 55
});

test('correlação: Treasury em pontos-base e janela por data de calendário', () => {
  const d = [], c1 = [], c2 = [];
  for (let i = 0; i < 400; i++) { const z = new Date(Date.UTC(2025, 0, 1) + i * 864e5); d.push(z.toISOString().slice(0, 10)); c1.push(100 + Math.sin(i) * 3 + i * 0.01); c2.push(4 + Math.sin(i) * 0.05); }
  const s = { IBOV: { d, c: c1 }, US10Y: { d, c: c2 } };
  const al = BH.alinhar(s, ['IBOV', 'US10Y'], { juros: (k) => k === 'US10Y', desde: '2025-12-01' });
  assert.equal(al.D[0], '2025-12-01');
  assert.ok(Math.abs(al.cols[1][0] - (c2[334] - c2[333]) * 100) < 1e-9);
  const m = BH.matriz(s, ['IBOV', 'US10Y'], { juros: (k) => k === 'US10Y' });
  assert.ok(m.m[0][1] > 0.9);
  assert.equal(m.m[0][0].toFixed(6), '1.000000');
  assert.equal(BH.correlacao([1, 2], [1, 2]), null);
});

test('volatilidade por horário: só horário de negócio, salto da abertura à parte', () => {
  const velas = [];
  const t0 = Date.parse('2026-06-01T13:00:00Z') / 1000; // 10h de Brasília, segunda
  let px = 100;
  for (let dia = 0; dia < 40; dia++) {
    const base = t0 + dia * 86400;
    const wd = new Date((base - 10800) * 1000).getUTCDay();
    if (wd === 0 || wd === 6) continue;
    const ab = px * 1.01; // salto de 1% na abertura
    for (let h = 0; h < 8; h++) { const o = h ? px : ab, c = o * (h === 0 ? 1.002 : 1.001); velas.push([base + h * 3600, o, c, o, c, 0]); px = c; }
    velas.push([base + 12 * 3600, px, px, px, px * 1.05, 0]); // 22h: fora do horário, não entra
  }
  const r = BH.volHora(velas, 'IBOV');
  assert.deepEqual(r.horas.map((x) => x.h), [10, 11, 12, 13, 14, 15, 16, 17]);
  assert.ok(Math.abs(r.horas[0].media - 0.2) < 1e-6);
  assert.ok(Math.abs(r.horas[1].media - 0.1) < 1e-6);
  assert.ok(Math.abs(r.abertura.media - 1) < 1e-6);
  assert.equal(r.abertura.primeiraHoraIncluiSalto, false);
});

test('volatilidade: fonte que abre a 1ª vela no fechamento anterior é sinalizada', () => {
  const velas = [];
  const t0 = Date.parse('2026-06-01T13:00:00Z') / 1000;
  let px = 100;
  for (let dia = 0; dia < 35; dia++) {
    const base = t0 + dia * 86400, wd = new Date((base - 10800) * 1000).getUTCDay();
    if (wd === 0 || wd === 6) continue;
    for (let h = 0; h < 7; h++) { const c = px * 1.003; velas.push([base + h * 3600, px, c, px, c, 0]); px = c; }
  }
  assert.equal(BH.volHora(velas, 'IBOV').abertura.primeiraHoraIncluiSalto, true);
});

test('dólar: madrugada fora, só das 9h às 17h', () => {
  const velas = [];
  const t0 = Date.parse('2026-06-01T03:00:00Z') / 1000; // 0h de Brasília
  for (let dia = 0; dia < 40; dia++) for (let h = 0; h < 24; h++) velas.push([t0 + dia * 86400 + h * 3600, 5, 5.01, 5, 5.01, 0]);
  const r = BH.volHora(velas, 'USDBRL');
  assert.deepEqual(r.horas.map((x) => x.h), [9, 10, 11, 12, 13, 14, 15, 16, 17]);
});

test('ciclos da Selic: agrupa por sentido, mede o período e não inventa quando a série começa depois', () => {
  const dec = [
    { d: '2014-02-26', de: 10.5, para: 10.75 }, { d: '2014-04-02', de: 10.75, para: 11 },
    { d: '2016-10-19', de: 14.25, para: 14 }, { d: '2016-11-30', de: 14, para: 13.75 },
    { d: '2021-03-17', de: 2, para: 2.75 },
  ];
  const series = { IBOV: { d: ['2016-10-19', '2018-01-02', '2021-03-17', '2026-12-10'], c: [100, 120, 110, 165] }, USDBRL: { d: ['2016-10-19', '2021-03-17', '2026-12-10'], c: [3.2, 5.6, 5.4] } };
  const c = BH.ciclosSelic(dec, series, '2026-12-11');
  assert.equal(c.length, 3);
  assert.equal(c[0].dir, 'alta');
  assert.equal(c[0].n, 2);
  assert.equal(c[0].ibov, null);
  assert.equal(c[1].dir, 'queda');
  assert.ok(Math.abs(c[1].ibov - 10) < 1e-9);
  assert.equal(c[2].emCurso, true);
  assert.ok(Math.abs(c[2].ibov - 50) < 1e-9);
});

test('cache: reaproveita por 6 h e mostra o último dado bom se a rede falhar', async () => {
  BH._limpar();
  let chamadas = 0;
  const ok = async () => { chamadas++; return { ok: true, json: async () => ({ selic: { decisoes: [] }, eventos: {} }) }; };
  const a = await BH.eventos({ fetch: ok, agora: 1e12 });
  const b = await BH.eventos({ fetch: ok, agora: 1e12 + 3600e3 });
  assert.equal(chamadas, 1);
  assert.equal(a.ts, b.ts);
  const falha = async () => { throw new Error('offline'); };
  const c = await BH.eventos({ fetch: falha, agora: 1e12 + 7 * 3600e3 });
  assert.equal(c.desatualizado, true);
});

test('tela usa o módulo novo e não depende mais das listas fixas nem da Selic do Supabase', () => {
  const src = fs.readFileSync(path.join(__dirname, '../src/domains/core/17-fontes-e-balancos.js'), 'utf8');
  assert.ok(src.includes('DiarioBibliotecaHist'));
  assert.ok(!src.includes('"2026-05-06"'));
  assert.ok(!/ie\.horas/.test(src));
  const html = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8');
  for (const f of ['market/sazonalidade-motor.js', 'market/sazonalidade-dados.js', 'market/biblioteca-historica.js']) assert.ok(html.includes(f), f);
  const sw = fs.readFileSync(path.join(__dirname, '../src/service-worker.js'), 'utf8');
  for (const f of ['sazonalidade-motor.js', 'sazonalidade-dados.js', 'biblioteca-historica.js']) assert.ok(sw.includes(f), f);
});
