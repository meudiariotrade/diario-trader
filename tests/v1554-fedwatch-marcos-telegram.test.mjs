import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  proximaReuniaoFomcV1554,
  calcularFedWatchV1554,
  formatarAlertaFedWatchV1554,
  formatarAlertaMarcosV1554,
} from '../cloudflare/diario-noticias/telegram-alertas-v1324.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

test('v1554: proximaReuniaoFomcV1554 identifica a próxima reunião FOMC e dias restantes', () => {
  const r = proximaReuniaoFomcV1554('2027-01-25');
  assert.ok(r, 'deve encontrar reunião FOMC futura');
  assert.equal(r.data, '2027-01-27');
  assert.equal(r.dias, 2);

  const rMesmoDia = proximaReuniaoFomcV1554('2027-01-27');
  assert.equal(rMesmoDia.data, '2027-01-27');
  assert.equal(rMesmoDia.dias, 0);
});

test('v1554: calcularFedWatchV1554 aplica método CME FedWatch corretamente sobre contratos CBOT:ZQ', () => {
  // FOMC em 2027-01-27 (N=31, antes=27/31). Fev/2027 não tem reunião -> r1 = 100 - 95.87 = 4.13%
  // Jan/2027 em 95.65 -> rM = 4.35% -> r0 = (4.35 - 4.13*(4/31)) / (27/31) = 4.3826% -> corte de ~25 bps (~100% corte -25 bps)
  const precos = {
    'CBOT:ZQZ2026': 95.62,
    'CBOT:ZQF2027': 95.65,
    'CBOT:ZQG2027': 95.87,
  };
  const fw = calcularFedWatchV1554(precos, new Date('2027-01-25T12:00:00Z'));
  assert.ok(fw, 'deve retornar objeto Fed Watch');
  assert.equal(fw.reuniao, '2027-01-27');
  assert.deepEqual(fw.faixa, [4.25, 4.5]);
  assert.ok(Array.isArray(fw.cenarios) && fw.cenarios.length >= 1);
  const soma = fw.cenarios.reduce((acc, c) => acc + c.p, 0);
  assert.ok(Math.abs(soma - 100) <= 0.2, `probabilidades devem somar ~100% (recebido ${soma})`);
  assert.equal(fw.cenarios[0].mov, -25, 'cenário principal deve ser corte de -25 bps');

  const html = formatarAlertaFedWatchV1554(fw, 2);
  assert.ok(html.includes('Fed Watch · FOMC 27/01'));
  assert.ok(html.includes('em 2 dias'));
  assert.ok(html.includes('Cortar −25 bps'));
  assert.ok(html.includes('CBOT ZQ'));
});

test('v1554: formatarAlertaMarcosV1554 formata alertas de marcos históricos e valuation relativo', () => {
  const itens = [
    {
      n: 'Minério de Ferro (SGX)',
      cur: 'US$',
      preco: 112.45,
      casas: 2,
      tipo_marco: 'maxima',
      rotulo: 'máxima desde 2022',
      percentil: 88,
      b3: ['VALE3', 'CMIN3'],
    },
  ];
  const vals = [
    { titulo: 'EWZ / SPY (Brasil × EUA)', percentil: 12, vs_media_pct: -24.5 },
  ];
  const msg = formatarAlertaMarcosV1554(itens, vals);
  assert.ok(msg.includes('Radar de Marcos Históricos'));
  assert.ok(msg.includes('Minério de Ferro (SGX)'));
  assert.ok(msg.includes('VALE3, CMIN3'));
  assert.ok(msg.includes('EWZ / SPY'));
  assert.ok(msg.includes('P12'));
});

test('v1554: extremos-ui-v1329.js busca dados-publicos via GitHub Raw e expõe botões PNG + Telegram nas abas Marcos e Setorial', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/market/extremos-ui-v1329.js'), 'utf8');
  assert.ok(
    src.includes('https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/'),
    'deve usar GitHub Raw para dados-publicos em produção (GitHub Pages não copia dados-publicos/ para _site/)'
  );
  for (const attr of ['data-mh-png', 'data-mh-tg', 'data-mh-retry', 'data-set-png', 'data-set-tg', 'data-set-retry']) {
    assert.ok(src.includes(attr), `extremos-ui-v1329.js deve conter ${attr}`);
  }
  assert.ok(src.includes("tipo: 'marcos_historicos'"), 'deve enviar card de marcos para /v1/telegram/foto');
  assert.ok(src.includes("tipo: 'comparativo_setorial'"), 'deve enviar card setorial para /v1/telegram/foto');
});
