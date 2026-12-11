'use strict';
// v1490 — Fase 2: Central de Qualidade de Dados.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('fake-indexeddb/auto');

const raiz = path.join(__dirname, '..');
const ler = (p) => fs.readFileSync(path.join(raiz, p), 'utf8');

function carregar() {
  delete require.cache[require.resolve('../src/shared/qualidade-dados.js')];
  globalThis.indexedDB = indexedDB;
  return require('../src/shared/qualidade-dados.js');
}
const Q = carregar();
const AGORA = Date.parse('2026-12-14T15:00:00Z');

test('registro único: prioridade Profit, TradingView, Yahoo, brapi nas cotações do Brasil', () => {
  const br = Q.fontesPor('cotacao', 'BR');
  assert.equal(br[0], 'profit');
  assert.ok(br.indexOf('tradingview') < br.indexOf('yahoo'));
  assert.ok(br.indexOf('yahoo') < br.indexOf('brapi'));
  for (const id of ['bcb', 'cvm', 'sec', 'brapi', 'twelve', 'yahoo', 'finnhub', 'binance']) assert.ok(Q.FONTES[id], id);
  assert.equal(Q.idFonte('profit-local'), 'profit');
  assert.equal(Q.idFonte('srv:precos'), 'cloudflare');
  assert.equal(Q.idFonte('Twelve Data'), 'twelve');
});

test('tradutor de vocabulários cai nos seis estados', () => {
  const casos = {
    'EM TEMPO REAL': 'OPERACIONAL', 'AO VIVO': 'OPERACIONAL', OK: 'OPERACIONAL', verificado: 'OPERACIONAL',
    INDICATIVO: 'ATRASADO', ANTIGO: 'ATRASADO', STALE: 'ATRASADO', atrasado: 'ATRASADO',
    divergente: 'DIVERGENTE', DIVERGENCIA_FONTES: 'DIVERGENTE', contraditorio: 'DIVERGENTE',
    MISSING: 'INDISPONIVEL', ERROR: 'INDISPONIVEL', parado: 'INDISPONIVEL', PARADO: 'INDISPONIVEL',
    PENDING: 'EM_VERIFICACAO', hipotese: 'EM_VERIFICACAO', '': 'EM_VERIFICACAO', xyz: 'EM_VERIFICACAO',
    INSUFFICIENT_DATA: 'ATENCAO', fonte_unica: 'ATENCAO',
  };
  for (const [k, v] of Object.entries(casos)) assert.equal(Q.normalizar(k), v, k);
  assert.equal(Q.normalizar({ status: 'OK' }), 'OPERACIONAL');
  assert.equal(Q.pior(['OPERACIONAL', 'ATRASADO', 'DIVERGENTE']), 'DIVERGENTE');
});

test('cotação: preço inválido, divergência, outlier, atraso e horário futuro', () => {
  assert.equal(Q.avaliarCotacao({ px: 0 }, [], AGORA).estado, 'INDISPONIVEL');
  assert.equal(Q.avaliarCotacao({ px: 'abc' }, [], AGORA).estado, 'INDISPONIVEL');
  const fresco = new Date(AGORA - 60000).toISOString();
  assert.equal(Q.avaliarCotacao({ px: 30, fonte: 'profit', at: fresco }, [{ px: 30.05, fonte: 'profit' }], AGORA).estado, 'OPERACIONAL');
  const div = Q.avaliarCotacao({ px: 30, fonte: 'profit', at: fresco }, [{ px: 30.6, fonte: 'brapi' }], AGORA);
  assert.equal(div.estado, 'DIVERGENTE');
  assert.equal(div.difMax, 2);
  // TradingView atrasado: tolerância sobe para 1,5%.
  assert.equal(Q.avaliarCotacao({ px: 30, fonte: 'profit', at: fresco }, [{ px: 30.3, fonte: 'tradingview' }], AGORA).estado, 'OPERACIONAL');
  assert.equal(Q.avaliarCotacao({ px: 30, d1: 22, fonte: 'profit', at: fresco }, [], AGORA).estado, 'EM_VERIFICACAO');
  assert.equal(Q.avaliarCotacao({ px: 30, d1: 22, fonte: 'binance', at: fresco, cripto: true }, [], AGORA).estado, 'OPERACIONAL');
  assert.equal(Q.avaliarCotacao({ px: 30, fonte: 'profit', at: new Date(AGORA - 10 * 60000).toISOString() }, [], AGORA).estado, 'ATRASADO');
  assert.equal(Q.avaliarCotacao({ px: 30, fonte: 'profit', at: new Date(AGORA - 10 * 60000).toISOString(), mercadoAberto: false }, [], AGORA).estado, 'OPERACIONAL');
  assert.equal(Q.avaliarCotacao({ px: 30, at: new Date(AGORA + 3600000).toISOString() }, [], AGORA).estado, 'INDISPONIVEL');
  assert.equal(Q.avaliarCotacao({ px: 30 }, [], AGORA).estado, 'ATRASADO');
});

test('macro: faixa plausível e atraso pela periodicidade', () => {
  const ontem = new Date(AGORA - 86400000).toISOString();
  assert.equal(Q.avaliarMacro('selic', 15, ontem, AGORA).estado, 'OPERACIONAL');
  assert.equal(Q.avaliarMacro('Selic', 150, ontem, AGORA).estado, 'EM_VERIFICACAO');
  assert.equal(Q.avaliarMacro('usdbrl', 0.5, ontem, AGORA).estado, 'EM_VERIFICACAO');
  assert.equal(Q.avaliarMacro('cdi', 14.9, new Date(AGORA - 30 * 86400000).toISOString(), AGORA).estado, 'ATRASADO');
  assert.equal(Q.avaliarMacro('selic', null, ontem, AGORA).estado, 'INDISPONIVEL');
  assert.equal(Q.avaliarMacro('selic', 15, null, AGORA).estado, 'ATENCAO');
  assert.equal(Q.avaliarMacro('inventado', 1, ontem, AGORA).estado, 'EM_VERIFICACAO');
});

test('fundamentos: fonte única, períodos diferentes e divergência entre fontes', () => {
  assert.equal(Q.avaliarFundamento('pl', []).estado, 'INDISPONIVEL');
  assert.equal(Q.avaliarFundamento('pl', [{ fonte: 'cvm', valor: 8 }]).estado, 'ATENCAO');
  assert.equal(Q.avaliarFundamento('pl', [{ fonte: 'cvm', valor: 8, periodo: '3T26' }, { fonte: 'tv', valor: 8, periodo: '2T26' }]).estado, 'ATENCAO');
  assert.equal(Q.avaliarFundamento('pl', [{ fonte: 'cvm', valor: 8 }, { fonte: 'tv', valor: 8.2 }, { fonte: 'yahoo', valor: 8.1 }]).estado, 'OPERACIONAL');
  const d = Q.avaliarFundamento('pl', [{ fonte: 'cvm', valor: 8 }, { fonte: 'tv', valor: 8.1 }, { fonte: 'yahoo', valor: 12 }]);
  assert.equal(d.estado, 'DIVERGENTE');
  assert.match(d.motivos[0], /yahoo/);
});

test('saúde da fonte a partir das estatísticas do DATA CENTER', () => {
  assert.equal(Q.avaliarFonte('profit', null, AGORA).estado, 'INDISPONIVEL');
  assert.equal(Q.avaliarFonte('profit', { n: 10, falhas: 0, ts: AGORA - 1000, ok: true, tot: 500 }, AGORA).estado, 'OPERACIONAL');
  assert.equal(Q.avaliarFonte('profit', { n: 10, falhas: 3, ts: AGORA - 1000, ok: true, tot: 500 }, AGORA).estado, 'ATENCAO');
  assert.equal(Q.avaliarFonte('profit', { n: 10, falhas: 6, ts: AGORA - 1000, ok: false, err: 'timeout' }, AGORA).estado, 'INDISPONIVEL');
  assert.equal(Q.avaliarFonte('profit', { n: 10, falhas: 0, ts: AGORA - 3600000, ok: true }, AGORA).estado, 'ATRASADO');
  assert.equal(Q.avaliarFonte('profit', { n: 10, falhas: 0, ts: AGORA - 3600000, ok: true }, AGORA, false).estado, 'OPERACIONAL');
});

test('portão da IA: divergente, indisponível e em verificação ficam de fora; atrasado só com horário', () => {
  assert.equal(Q.podeUsar('OPERACIONAL'), true);
  assert.equal(Q.podeUsar({ estado: 'divergente' }), false);
  assert.equal(Q.podeUsar({ estado: 'parado' }), false);
  assert.equal(Q.podeUsar({ estado: 'EM_VERIFICACAO' }), false);
  assert.equal(Q.podeUsar({ estado: 'atrasado' }), false);
  assert.equal(Q.podeUsar({ estado: 'atrasado', at: '2026-12-14T14:40:00Z' }), true);
  const r = Q.filtrarParaIA([{ estado: 'OPERACIONAL', n: 'A' }, { estado: 'DIVERGENTE', n: 'B', motivos: ['Diferença de 2%'] }]);
  assert.deepEqual(r.usar.map((x) => x.n), ['A']);
  assert.equal(r.bloqueados[0].motivo, 'Diferença de 2%');
});

test('histórico local: agrega por dia e fonte, grava no IndexedDB e calcula métricas', async () => {
  Q._limpar();
  const t = Date.now();
  Q.registrar('srv:precos', { ok: true, ms: 200 }, t);
  Q.registrar('srv:precos', { ok: false, ms: 400 }, t);
  Q.registrar('profit-local', { ok: true, ms: 50 }, t);
  Q.registrar('profit', { estado: 'divergente' }, t);
  const antes = await Q.metricas(7);
  assert.equal(antes.cloudflare.chamadas, 2);
  assert.equal(antes.cloudflare.disponibilidade, 50);
  assert.equal(antes.cloudflare.latenciaMedia, 300);
  assert.equal(antes.profit.divergencias, 1);
  assert.equal(await Q.gravar(), true);
  Q.registrar('srv:precos', { ok: true, ms: 100 }, t);
  assert.equal(await Q.gravar(), true);
  const depois = await Q.metricas(7);
  assert.equal(depois.cloudflare.chamadas, 3);
  assert.equal(depois.cloudflare.latenciaMedia, 233);
  assert.equal(depois.cloudflare.dias, 1);
  Q._limpar();
});

test('painel: seis estados, tabela no computador e cartões no celular, sem HTML injetado', () => {
  const st = { 'srv:precos': { n: 4, falhas: 0, ts: AGORA - 1000, ok: true, tot: 800 }, '<img>': { n: 1, falhas: 1, ts: AGORA, ok: false, err: '<b>x</b>' } };
  const hist = { cloudflare: { disponibilidade: 99.5, latenciaMedia: 210, divergencias: 1, atrasos: 0, bloqueios: 2 } };
  const h = Q.painelHtml(st, hist, { agora: AGORA });
  for (const r of ['OPERACIONAL', 'ATENÇÃO', 'ATRASADO', 'DIVERGENTE', 'INDISPONÍVEL', 'EM VERIFICAÇÃO']) assert.ok(h.includes(r), r);
  assert.match(h, /<table/);
  assert.match(h, /99,5%/);
  assert.ok(!h.includes('<img>'));
  assert.ok(!h.includes('<b>x</b>'));
  assert.match(Q.painelHtml(st, hist, { agora: AGORA, mobile: true }), /g9cards/);
});

test('ligações: DATA CENTER registra cada chamada, ganha a aba Qualidade e retira o que não é confiável do envio à IA', () => {
  const src = ler('src/domains/core/17-fontes-e-balancos.js');
  assert.match(src, /DiarioQualidadeDados\.registrar\(E, \{ ok: !!P, ms: B \}\)/);
  assert.match(src, /\["qual", "Qualidade"\]/);
  assert.match(src, /QD\.painelHtml\(t\.fst, hist/);
  assert.match(src, /retirado do envio/);
  assert.match(src, /QD\.avaliarMacro\(mk/);
  const idx = ler('src/index.html');
  assert.ok(idx.indexOf('qualidade-dados.js') > idx.indexOf('preco-unico.js'));
  assert.ok(ler('src/service-worker.js').includes('"src/shared/qualidade-dados.js"'));
  // Sem rede, sem KV e sem Supabase no módulo.
  const mod = ler('src/shared/qualidade-dados.js');
  assert.ok(!/fetch\(|supabase|XMLHttpRequest|localStorage\.setItem/i.test(mod.replace(/Sem rede, sem KV, sem Supabase\./, '')));
});

test('Schwartz lê o Research pelo global certo (DiarioDataRecovery)', () => {
  const src = ler('src/shared/schwartz-inteligencia-v1421.js');
  assert.ok(!/DiarioDataRecoveryEngine\?\./.test(src));
  assert.match(src, /w\.DiarioDataRecovery;/);
  assert.match(src, /carregarHistoricoExecucoes/);
  assert.match(ler('src/shared/data-recovery-engine-v1409.js'), /falhas_sync: relatorio\.falhas_sync \|\| 0/);
});
