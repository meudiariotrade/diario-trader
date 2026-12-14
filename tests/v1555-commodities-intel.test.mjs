import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CATALOGO_COMMODITIES,
  resumirCotCftc,
  calcularSpreadsCommodities,
} from '../scripts/atualizar-commodities-intel.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

test('v1555: catálogo e JSON gerado cumprem as 3 exigências (futuro vs físico, bolsas distintas e metadados completos)', () => {
  assert.equal(CATALOGO_COMMODITIES.length, 18);
  const json = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/commodities-intel.json'), 'utf8'));
  assert.equal(json.versao, 'v1555');
  assert.equal(json.commodities.length, 18);

  for (const c of json.commodities) {
    assert.ok(['futuro_continuo', 'spot_referencia'].includes(c.tipo_mercado), `tipo_mercado inválido em ${c.id}`);
    assert.ok(c.bolsa && c.bolsa_sigla, `bolsa obrigatória em ${c.id}`);
    assert.ok(c.unidade && c.moeda && c.vencimento_ref, `unidade/moeda/vencimento obrigatórios em ${c.id}`);
    if (c.cotacao) {
      assert.ok(c.cotacao.data && c.cotacao.fonte, `data e fonte obrigatórias na cotação de ${c.id}`);
    }
  }

  // Não misturar Chicago (CBOT) vs B3 (Milho) nem SGX vs Dalian (Minério)
  const milhoCbot = json.commodities.find((x) => x.id === 'milho_cbot');
  const milhoB3 = json.commodities.find((x) => x.id === 'milho_b3');
  assert.equal(milhoCbot.bolsa_sigla, 'CBOT');
  assert.equal(milhoCbot.moeda, 'USD');
  assert.equal(milhoB3.bolsa_sigla, 'B3');
  assert.equal(milhoB3.moeda, 'BRL');
  assert.notEqual(milhoCbot.unidade, milhoB3.unidade);

  const sgx = json.commodities.find((x) => x.id === 'minerio_sgx');
  const dce = json.commodities.find((x) => x.id === 'minerio_dalian');
  assert.equal(sgx.bolsa_sigla, 'SGX');
  assert.equal(sgx.moeda, 'USD');
  assert.equal(dce.bolsa_sigla, 'DCE');
  assert.equal(dce.moeda, 'CNY');
  assert.notEqual(sgx.unidade, dce.unidade);
});

test('v1555: resumirCotCftc calcula posição líquida, variação semanal e percentil 52 semanas', () => {
  const rows = [
    { report_date_as_yyyy_mm_dd: '2026-12-08T00:00:00.000', market_and_exchange_names: 'CORN - CBOT', open_interest_all: '1500000', m_money_positions_long_all: '250000', m_money_positions_short_all: '100000', prod_merc_positions_long: '400000', prod_merc_positions_short: '600000', swap_positions_long_all: '200000', swap__positions_short_all: '150000' },
    { report_date_as_yyyy_mm_dd: '2026-12-01T00:00:00.000', market_and_exchange_names: 'CORN - CBOT', open_interest_all: '1480000', m_money_positions_long_all: '220000', m_money_positions_short_all: '120000', prod_merc_positions_long: '400000', prod_merc_positions_short: '580000', swap_positions_long_all: '200000', swap__positions_short_all: '150000' },
    { report_date_as_yyyy_mm_dd: '2026-11-24T00:00:00.000', market_and_exchange_names: 'CORN - CBOT', open_interest_all: '1450000', m_money_positions_long_all: '180000', m_money_positions_short_all: '200000' },
  ];
  const res = resumirCotCftc(rows);
  assert.equal(res.data, '2026-12-08');
  assert.equal(res.mm_net, 150000);
  assert.equal(res.mm_net_var_sem, 50000);
  assert.equal(res.oi_var_sem, 20000);
  assert.equal(res.mm_net_pct_52s, 100);
  assert.equal(res.prod_net, -200000);
});

test('v1555: calcularSpreadsCommodities calcula apenas spreads/razões válidos', () => {
  const sp = calcularSpreadsCommodities({
    brent: { preco: 90, data: '2026-12-14' },
    wti: { preco: 85, data: '2026-12-14' },
    ouro: { preco: 2700, data: '2026-12-14' },
    prata: { preco: 30, data: '2026-12-14' },
    soja_cbot: { preco: 1000, data: '2026-12-14' },
    milho_cbot: { preco: 400, data: '2026-12-14' },
    trigo_cbot: { preco: 560, data: '2026-12-14' },
  });
  assert.equal(sp.length, 4);
  assert.equal(sp.find((x) => x.id === 'brent_wti').valor, 5);
  assert.equal(sp.find((x) => x.id === 'ouro_prata').valor, 90);
  assert.equal(sp.find((x) => x.id === 'soja_milho').valor, 2.5);
  assert.equal(sp.find((x) => x.id === 'trigo_milho').valor, 1.4);
});

test('v1555: ficha de commodities é independente e não intercepta ações, FIIs ou futuros WIN/WDO/XAUUSD', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/market/commodities-ficha-v1555.js'), 'utf8');
  assert.ok(src.includes('Contratos de bolsas distintas'));
  assert.ok(src.includes('Separação Futuro × Referência Física / Spot'));
  assert.ok(src.includes("tipo: 'commodities_intel'"));

  // Verifica no ALIAS_MAP que ações e futuros tradicionais não entram como commodity
  for (const naoCmd of ['PETR4', 'VALE3', 'MSFT', 'WIN', 'WDO', 'USTEC', 'XAUUSD']) {
    assert.ok(!src.includes(`'${naoCmd}':`), `${naoCmd} não deve ser interceptado pela ficha de commodities`);
  }
  for (const simCmd of ['SGX:FEF2!', 'DCE:I1!', 'CBOT:ZC1!', 'BMFBOVESPA:CCM1!', 'ICEEUR:BRN1!', 'TVC:GOLD']) {
    assert.ok(src.includes(`'${simCmd}':`), `${simCmd} deve estar mapeado na ficha de commodities`);
  }
});
