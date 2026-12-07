const test = require('node:test');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

const modUrl = (rel) => pathToFileURL(path.resolve(__dirname, '..', rel)).href;

function serieSemanal(anoIni, semanas, base, quedas = []) {
  const out = [];
  const t0 = Date.parse(anoIni + '-01-05T12:00:00Z');
  for (let i = 0; i < semanas; i++) {
    const d = new Date(t0 + i * 7 * 86400e3).toISOString().slice(0, 10);
    let c = base * (1 + Math.sin(i / 18) * 0.08 + i * 0.0015);
    for (const q of quedas) {
      if (d >= q.de && d <= q.ate) c *= q.mult;
    }
    out.push({ d, c: Math.max(1, c) });
  }
  return out;
}

test('v1329: Radar de Extremos calcula BTC, Wall Street, Brasil, Moedas e marcos de crises desde 2008', async () => {
  const m = await import(modUrl('cloudflare/diario-noticias/extremos-v1329.mjs'));
  const btc = serieSemanal(2015, 620, 10000, [
    { de: '2018-11-15', ate: '2019-01-15', mult: 0.45 },
    { de: '2020-03-01', ate: '2020-03-25', mult: 0.50 },
    { de: '2022-11-01', ate: '2022-12-15', mult: 0.52 },
    { de: '2026-10-15', ate: '2026-12-31', mult: 0.38 },
  ]);
  const spx = serieSemanal(2007, 1040, 1400, [
    { de: '2008-09-15', ate: '2009-03-15', mult: 0.55 },
    { de: '2011-08-01', ate: '2011-10-15', mult: 0.80 },
    { de: '2020-03-01', ate: '2020-03-30', mult: 0.68 },
    { de: '2022-06-01', ate: '2022-10-20', mult: 0.76 },
  ]);
  const vix = serieSemanal(2007, 1040, 16, [
    { de: '2008-10-01', ate: '2008-11-30', mult: 4.0 },
    { de: '2020-03-01', ate: '2020-03-30', mult: 3.8 },
  ]);
  const ewz = serieSemanal(2007, 1040, 45, [
    { de: '2008-10-01', ate: '2008-12-15', mult: 0.52 },
    { de: '2015-09-01', ate: '2016-02-15', mult: 0.55 },
    { de: '2020-03-01', ate: '2020-04-15', mult: 0.50 },
  ]);
  const brl = serieSemanal(2007, 1040, 3.8, [
    { de: '2020-03-01', ate: '2020-05-01', mult: 1.35 },
    { de: '2024-11-01', ate: '2024-12-20', mult: 1.25 },
  ]);
  const dxy = serieSemanal(2007, 1040, 96, [{ de: '2022-08-01', ate: '2022-10-20', mult: 1.18 }]);
  const jpy = serieSemanal(2007, 1040, 130, [{ de: '2024-07-15', ate: '2024-08-25', mult: 0.85 }]);

  const res = m.montarExtremosDeSeries({ btc, spx, vix, ewz, brl, dxy, jpy });
  assert.equal(res.indices.length, 4);
  const iBtc = res.indices.find((x) => x.id === 'btc_cap');
  assert.ok(iBtc.crises.some((c) => /Covid/i.test(c.label)));
  assert.ok(iBtc.crises.some((c) => /Luna|Celsius|FTX/i.test(c.label)));
  assert.equal(iBtc.texto.length, 3);

  const iEua = res.indices.find((x) => x.id === 'eua_panico');
  assert.ok(iEua.crises.some((c) => /Subprime 2008/i.test(c.label)));
  assert.ok(iEua.crises.some((c) => /Europa 2011/i.test(c.label)));

  const iBr = res.indices.find((x) => x.id === 'br_estresse');
  assert.ok(iBr.crises.some((c) => /Recessão 2015\/16/i.test(c.label)));

  const iFx = res.indices.find((x) => x.id === 'moedas_fx');
  assert.ok(iFx.crises.some((c) => /Carry Iene 2024/i.test(c.label)));

  assert.ok(res.anomalias.length >= 6);
  assert.ok(res.anomalias.every((a) => Number.isFinite(a.z) && Number.isFinite(a.percentil)));
});
