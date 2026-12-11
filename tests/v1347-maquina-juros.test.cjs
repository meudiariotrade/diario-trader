const test = require('node:test');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

const modUrl = (rel) => pathToFileURL(path.resolve(__dirname, '..', rel)).href;

function semanal(ini, n, f) {
  const out = [];
  const t0 = Date.parse(ini + 'T12:00:00Z');
  for (let i = 0; i < n; i++) out.push({ d: new Date(t0 + i * 7 * 864e5).toISOString().slice(0, 10), c: f(i) });
  return out;
}

test('v1347: ciclos de juros saem das mudanças de taxa (Selic em pausa a 13,75% e Fed com faixa 3,75–4,00%)', async () => {
  const m = await import(modUrl('cloudflare/diario-noticias/maquina-tempo-v1341.mjs'));
  // v1456: a reserva já tem a reunião do FOMC de 09/12/2026; o cenário deste teste é o dia 07/12.
  const res = (id) => m.JUROS_RESERVA[id].filter(([d]) => d <= '2026-12-07').map(([d, v]) => ({ d, v }));
  const selic = m.construirCiclo('selic', res('selic'), '2026-12-07');
  assert.equal(selic.taxaAtual, '13,75%');
  const atual = selic.fases.find((f) => f.atual);
  assert.equal(atual.tipo, 'pausa');
  assert.equal(atual.txt, 'Estável em 13,75%');
  assert.match(selic.statusAtual, /Pausa em 13,75% desde set\/2026 · último movimento: corte · próxima decisão 09\/12/);
  const corte26 = selic.fases.find((f) => f.id === 'selic_corte_2026-03');
  assert.equal(corte26.txt, '15,00% → 13,75%');
  assert.equal(corte26.n, 5);
  // Gráfico em degrau: cada decisão gera dois pontos na mesma data.
  const p = selic.pontos.filter((x) => x.d === '2026-09-16');
  assert.deepEqual(p.map((x) => x.v), [14, 13.75]);

  const fed = m.construirCiclo('fed', res('fed'), '2026-12-07');
  assert.equal(fed.taxaAtual, '4,00%');
  assert.match(fed.statusAtual, /^Faixa 3,75%–4,00% · Pausa em 4,00% desde set\/2026 · último movimento: alta · próxima decisão 09\/12/);
  // Cortes de 2024 e de 2025 são ciclos separados (mais de 120 dias entre eles).
  assert.ok(fed.fases.some((f) => f.id === 'fed_corte_2024-09' && f.txt === '5,50% → 4,50%'));
  assert.ok(fed.fases.some((f) => f.id === 'fed_corte_2025-09' && f.txt === '4,50% → 3,75%'));
  assert.ok(fed.fases.some((f) => f.id === 'fed_alta_2026-09' && f.txt === '3,75% → 4,00%'));

  const evs = m.eventosDeJuros({ selic, fed });
  assert.deepEqual(evs.map((e) => e.d).sort(), ['2025-09-17', '2026-03-18', '2026-09-16']);
});

test('v1347: fontes oficiais substituem a reserva; "da última vez" não usa o caso desta semana; Hoje × Passado exige todos os termômetros', async () => {
  const m = await import(modUrl('cloudflare/diario-noticias/maquina-tempo-v1341.mjs'));
  const ciclos = m.montarCiclos({ selic: [{ d: '2018-01-01', v: 7 }, ...Array.from({ length: 12 }, (_, i) => ({ d: `2025-${String(i + 1).padStart(2, '0')}-10`, v: 10 + i * 0.25 }))], fed: null }, '2026-12-07');
  assert.equal(ciclos.selic.fonte, 'Banco Central (SGS 432)');
  assert.equal(ciclos.selic.taxaAtual, '12,75%');
  assert.match(ciclos.fed.fonte, /Reserva/);

  const ibov = semanal('2014-01-06', 670, (i) => 50000 + i * 40);
  const ult = m.calcularDaUltimaVez({ ibov, spx: ibov, brl: ibov }).find((x) => x.id === 'payroll_fraco');
  assert.equal(ult.nCasos, 6);
  assert.match(ult.sub, /1 caso recente ainda sem 1 mês de dados/);

  const serie = (ini, n, f) => semanal(ini, n, f).map((x) => ({ d: x.d, v: x.c }));
  const indices = [
    { percentil: 90, _full: serie('2008-01-07', 1000, (i) => (i % 50)) },
    { percentil: 50, _full: serie('2008-01-07', 1000, (i) => (i % 40)) },
    { percentil: 97, _full: serie('2015-01-05', 620, (i) => (i % 30)) }, // começa em 2015 (como o BTC)
  ];
  const hvp = m.calcularHojeVsPassado(indices, { ibov });
  assert.ok(hvp.length >= 1);
  assert.ok(hvp.every((h) => h.d >= '2015-01-05'));
  assert.ok(hvp.every((h) => h.nTermometros === 3 && h.sim <= 100 && h.sim >= 0));
});

test('v1348: se o histórico do BCB falhar, usa o histórico interno + últimos dias do SGS (com o mesmo dia efetivo não vira movimento novo)', async () => {
  const m = await import(modUrl('cloudflare/diario-noticias/maquina-tempo-v1341.mjs'));
  const buscar = async (url) => {
    if (url.includes('dataInicial')) return { ok: false };
    if (url.includes('/ultimos/')) return { ok: true, json: async () => [{ data: '04/12/2026', valor: '13.75' }] };
    return { ok: true, text: async () => 'observation_date,DFEDTARU\n' + m.JUROS_RESERVA.fed.map(([d, v]) => `${d},${v}`).join('\n') };
  };
  const j = await m.buscarJurosOficiais(buscar);
  assert.equal(j.parcial.selic, 'sgs');
  const c = m.montarCiclos(j, '2026-12-07');
  assert.equal(c.selic.taxaAtual, '13,75%');
  assert.match(c.selic.fonte, /últimos dias/);
  assert.equal(c.fed.fonte, 'Federal Reserve (FRED DFEDTARU)');
});

test('v1349: com o BCB fora, a Selic atual vem do que o app já coleta (/v1/juros)', async () => {
  const m = await import(modUrl('cloudflare/diario-noticias/maquina-tempo-v1341.mjs'));
  const buscar = async (url) => (url.includes('bcb.gov.br') ? { ok: false } : { ok: false });
  const j = await m.buscarJurosOficiais(buscar, { v: 13.5, fonte: 'TradingView (meta da Selic)' });
  const c = m.montarCiclos(j, '2026-12-07');
  assert.equal(c.selic.taxaAtual, '13,50%');
  assert.match(c.selic.fonte, /^Taxa atual do app \(TradingView \(meta da Selic\)\)/);
  assert.match(c.fed.fonte, /Reserva/);
});

test('v1349: "Da última vez que…" informa a data do caso mais recente (para buscar o WIN/WDO do Profit)', async () => {
  const m = await import(modUrl('cloudflare/diario-noticias/maquina-tempo-v1341.mjs'));
  const ibov = semanal('2014-01-06', 670, (i) => 50000 + i * 40);
  const u = m.calcularDaUltimaVez({ ibov, spx: ibov, brl: ibov });
  assert.equal(u.find((x) => x.id === 'payroll_fraco').ultimaData, '2026-12-04');
  assert.ok(u.every((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.ultimaData)));
});
