import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  alvosCommoditiesV1015,
  normalizarCommoditiesV1015,
  PROTOCOLO_COMMODITIES_V1015,
} from '../cloudflare/diario-screeners/aurea-commodities-v1015.mjs';
import {
  montarFatiaCommoditiesEspecialistaV1556,
  montarFatiaMacroEspecialistaV1551,
} from '../cloudflare/diario-screeners/central-macro-v1551.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const INTEL = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/commodities-intel.json'), 'utf8'));

test('v1556: ficha de commodities corrige domínio Telegram, download PNG iOS/Desktop e clique direto na linha .cqr', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/market/commodities-ficha-v1555.js'), 'utf8');
  assert.ok(src.includes("const API_TG = 'https://diario-trader.lucianosilva43567.workers.dev';"), 'deve usar o Worker diario-trader (onde existe /v1/telegram/foto)');
  assert.ok(src.includes('baixarOuCompartilharPngV1556'), 'deve usar Blob + navigator.share + overlay iOS para baixar PNG');
  assert.ok(src.includes("#cotbox .cqr[data-market-symbol]"), 'clicar diretamente na linha da commodity deve abrir a ficha');
  assert.ok(src.includes('data-cmd-aurea'), 'deve oferecer botão Perguntar à Áurea dentro da ficha');
});

test('v1556: aurea-commodities-v1015 integra CFTC COT, físico×futuro, spreads e contratos B3 separados de Chicago', () => {
  const alvosMilho = alvosCommoditiesV1015('Analise o milho hoje');
  assert.ok(alvosMilho.some((a) => a[0] === 'MILHO' && a[4] === 'CBOT:ZC1!'));
  assert.ok(alvosMilho.some((a) => a[0] === 'MILHO_B3' && a[4] === 'BMFBOVESPA:CCM1!'));

  const perfis = normalizarCommoditiesV1015('Como está o milho e o petróleo Brent?', null, Date.now(), INTEL);
  const milhoCbot = perfis.find((p) => p.id === 'MILHO');
  const milhoB3 = perfis.find((p) => p.id === 'MILHO_B3');
  const brent = perfis.find((p) => p.id === 'BRENT');

  assert.ok(milhoCbot?.cftc?.mm_net != null, 'Milho CBOT deve trazer CFTC COT');
  assert.equal(milhoCbot.moeda, 'USD');
  assert.equal(milhoB3.moeda, 'BRL');
  assert.equal(milhoB3.cftc, null, 'Milho B3 não deve misturar CFTC dos EUA');
  assert.ok(brent?.referencia_fisica_spot?.valor > 0, 'Brent deve separar referência spot EIA do futuro');
  assert.ok(brent.spreads.some((s) => s.id === 'brent_wti'), 'Brent deve incluir spread Brent − WTI');
  assert.ok(PROTOCOLO_COMMODITIES_V1015.includes('NUNCA confunda preço futuro com preço físico'));
  assert.ok(PROTOCOLO_COMMODITIES_V1015.includes('NUNCA misture contratos de Chicago'));
});

test('v1556: montarFatiaCommoditiesEspecialistaV1556 entrega fatia específica para cada um dos 8 especialistas e não polui ações', () => {
  const qCmd = 'Qual a leitura para milho e petróleo Brent agora?';
  const schwartz = montarFatiaCommoditiesEspecialistaV1556('schwartz', INTEL, qCmd);
  const dalio = montarFatiaCommoditiesEspecialistaV1556('dalio', INTEL, qCmd);
  const livermore = montarFatiaCommoditiesEspecialistaV1556('livermore', INTEL, qCmd);
  const markowitz = montarFatiaCommoditiesEspecialistaV1556('markowitz', INTEL, qCmd);
  const munger = montarFatiaCommoditiesEspecialistaV1556('munger', INTEL, qCmd);
  const graham = montarFatiaCommoditiesEspecialistaV1556('graham', INTEL, qCmd);
  const helmer = montarFatiaCommoditiesEspecialistaV1556('helmer', INTEL, qCmd);
  const dow = montarFatiaCommoditiesEspecialistaV1556('dow', INTEL, qCmd);

  assert.ok(schwartz.includes('Spread Brent − WTI') && schwartz.includes('CFTC COT'));
  assert.ok(dalio.includes('Painel macro de suporte') && dalio.includes('China'));
  assert.ok(livermore.includes('CFTC COT') && !livermore.includes('Painel macro de suporte'));
  assert.ok(markowitz.includes('USD/BRL') && markowitz.includes('Spread Brent − WTI'));
  assert.ok(munger.includes('Inversão'));
  assert.ok(graham.includes('não aplique P/L ou ROE diretamente à commodity'));
  assert.ok(helmer.includes('custos marginais'));
  assert.ok(dow.includes('Escopo educacional'));

  // Pergunta puramente de ação: Dow continua vazio (pureza preservada)
  const dowAcao = montarFatiaMacroEspecialistaV1551('dow', null, null, 'Analise MSFT e ITUB4', null, null, INTEL);
  assert.equal(dowAcao, '');
});
