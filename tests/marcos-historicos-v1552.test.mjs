import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  ATIVOS_MARCOS,
  calcularMarcoHistoricoV1552,
  calcularRazaoContextoV1552,
} from '../scripts/atualizar-marcos-historicos.mjs';
import {
  ATIVOS_EXTREMOS,
  parseYahooWeekly,
} from '../cloudflare/diario-noticias/extremos-v1329.mjs';

const marcosJson = JSON.parse(fs.readFileSync(path.resolve('dados-publicos/marcos-historicos.json'), 'utf8'));

test('v1552: marcos-historicos.json cobre commodities, cripto, índices, moedas, ações BR e EUA', () => {
  assert.ok(marcosJson.total_ativos >= 40, `total_ativos esperado >= 40, obtido ${marcosJson.total_ativos}`);
  const grupos = new Set(marcosJson.itens.map((x) => x.grp));
  for (const g of ['Commodities', 'Cripto', 'Índices', 'Moedas & Juros', 'Ações BR', 'Ações EUA']) {
    assert.ok(grupos.has(g), `grupo ausente: ${g}`);
  }
  const minerio = marcosJson.itens.find((x) => x.k === 'minerio');
  assert.ok(minerio, 'Minério de Ferro deve estar monitorado');
  assert.ok(Array.isArray(minerio.b3) && minerio.b3.includes('VALE3'));
  assert.ok(marcosJson.valuation_contexto.length === 3, '3 razões 20a (EEM/SPY, EWZ/SPY, IBOV/USD)');
  assert.ok(marcosJson.top_caixa_cvm.length >= 10, 'Top geradoras de caixa CVM populado');
});

test('v1552: calcularMarcoHistoricoV1552 identifica "menor nível desde..." e "máxima da série"', () => {
  // Série semanal de 2020 a 2026 com fundo em Nov/2022 (80) e preço atual em 86
  const serie = [];
  const start = Date.UTC(2020, 0, 6);
  for (let i = 0; i < 360; i++) {
    const d = new Date(start + i * 7 * 86400e3).toISOString().slice(0, 10);
    let c = 115;
    if (d >= '2022-10-01' && d <= '2022-11-30') c = 80;
    if (i >= 358) c = 86;
    serie.push({ d, c });
  }
  const res = calcularMarcoHistoricoV1552(serie, { k: 'minerio', n: 'Minério', grp: 'Commodities' });
  assert.equal(res.tipo_marco, 'minima');
  assert.equal(res.destaque, true);
  assert.ok(res.meses_sem_ver >= 40);
  assert.match(res.rotulo, /Menor nível desde Nov\/2022/);

  // Máxima histórica da série
  const serieMax = serie.map((p, i) => ({ d: p.d, c: i === serie.length - 1 ? 250 : 100 }));
  const resMax = calcularMarcoHistoricoV1552(serieMax, { k: 'ouro', n: 'Ouro', grp: 'Commodities' });
  assert.equal(resMax.tipo_marco, 'maxima');
  assert.match(resMax.rotulo, /Máxima da série/);
});

test('v1552: calcularRazaoContextoV1552 calcula média 20a e percentil de EEM/SPY', () => {
  const sA = [], sB = [];
  for (let ano = 2016; ano <= 2026; ano++) {
    for (let m = 1; m <= 12; m++) {
      const d = `${ano}-${String(m).padStart(2, '0')}-01`;
      sA.push({ d, c: ano === 2026 ? 40 : 50 });
      sB.push({ d, c: ano === 2026 ? 6000 : 3000 });
    }
  }
  const raz = calcularRazaoContextoV1552(sA, sB, { id: 'eem_spy', titulo: 'EEM ÷ SPY' });
  assert.ok(raz);
  assert.ok(raz.percentil <= 15);
  assert.ok(raz.vs_media_pct < 0);
});

test('v1552: extremos-v1329 inclui Minério/Brent/Cobre/EEM e bloqueia regularMarketPrice anômalo (>35%)', () => {
  assert.ok(ATIVOS_EXTREMOS.some((a) => a.k === 'minerio' && a.s === 'TIO=F'));
  assert.ok(ATIVOS_EXTREMOS.some((a) => a.k === 'brent' && a.s === 'BZ=F'));
  assert.ok(ATIVOS_EXTREMOS.some((a) => a.k === 'cobre' && a.s === 'HG=F'));
  assert.ok(ATIVOS_EXTREMOS.some((a) => a.k === 'eem' && a.s === 'EEM'));

  const fakeYahoo = {
    chart: {
      result: [{
        timestamp: [1760000000, 1760604800],
        indicators: { quote: [{ close: [91.5, 90.39] }] },
        meta: { regularMarketPrice: 161.91, regularMarketTime: 1760690000 },
      }],
    },
  };
  const parsed = parseYahooWeekly(fakeYahoo);
  assert.equal(parsed[parsed.length - 1].c, 90.39, 'deve descartar regularMarketPrice 79% fora da última barra');
  assert.ok(ATIVOS_MARCOS.length >= 44);
});

test('v1552: extremos-ui-v1329 expõe abas Marcos & Valuation e Comparativo Setorial (com preset Educação)', () => {
  const src = fs.readFileSync(path.resolve('src/market/extremos-ui-v1329.js'), 'utf8');
  assert.match(src, /data-mt-modo="marcos"/);
  assert.match(src, /data-mt-modo="setorial"/);
  assert.match(src, /CSED3, VTRU3, YDUQ3, COGN3/);
  assert.match(src, /marcos-historicos\.json/);
  assert.match(src, /VALUATION RELATIVO EM CONTEXTO/);
  assert.match(src, /data-mh-aj="descontado"/);
  assert.match(src, /data-mh-aj="nominal"/);
});

test('Marcos Históricos: considera mínimas/máximas reais (pavios) e gera séries descontada (adjclose) e nominal', () => {
  const serie = [];
  for (let y = 2006; y <= 2026; y++) {
    for (let mo = 1; mo <= 12; mo++) {
      const d = `${y}-${String(mo).padStart(2, '0')}-01`;
      let c = 12, l = 11, h = 13;
      if (y === 2015 && mo === 10) { c = 4.00; l = 2.75; h = 5.00; }
      if (y === 2026 && mo >= 11) { c = 2.83; l = 2.80; h = 3.00; }
      serie.push({ d, c, l, h });
    }
  }
  const r = calcularMarcoHistoricoV1552(serie, { k: 'csna3', n: 'CSN (CSNA3)' });
  assert.equal(r.marco_desde, '2015-10-01', 'Deve reconhecer pavio de R$ 2,75 em Out/2015 em vez de marcar mínima desde 2006');
  assert.equal(r.min_serie, 2.75);
  assert.match(r.rotulo, /Out\/2015/);

  const scriptSrc = fs.readFileSync(path.resolve('scripts/atualizar-marcos-historicos.mjs'), 'utf8');
  assert.match(scriptSrc, /adjclose/);
  assert.match(scriptSrc, /itens_nominal/);
});
