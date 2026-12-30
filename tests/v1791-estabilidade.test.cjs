'use strict';
// v1791 — Estabilidade: Bom Dia curto, nomes das ADRs, gravações fora do KV, trava de envio no D1, rotas e coletas.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const curto = () => import('../cloudflare/diario-noticias/bom-dia-curto-v1791.mjs');
const quente = () => import('../cloudflare/diario-noticias/kv-quente-v1791.mjs');

function briefing() {
  const c = (key, nome, px, d1, extra = {}) => ({ key, nome, px, d1, casas: 2, pre: '', suf: '', ...extra });
  return {
    noticias: [{ titulo: 'Desemprego cai a 5,0%' }, { titulo: 'Fed manteve juros' }, { titulo: 'Desemprego cai a 5,0%' }, { titulo: 'DIs sobem' }],
    mercados: {
      cotacoes: [
        c('es', 'S&P futuro', 7479, -0.02, { casas: 0 }), c('nq', 'Nasdaq futuro', 28145, -0.14, { casas: 0 }),
        c('us10y', 'Treasury 10 anos', 5.064, 0.76, { casas: 3, suf: '%', tipo: 'taxa' }), c('dxy', 'DXY', 106.35, -0.06),
        c('minerio', 'Minério', 84.15, -0.36, { pre: 'US$ ', sessaoCentral: 'LAST_CLOSE', fechado: true }),
        c('win', 'WIN', 170520, 0.54, { casas: 0 }), c('usdbrl', 'Dólar à vista', 5.6862, 0.1, { casas: 4, pre: 'R$ ' }),
        c('ewz', 'EWZ (Brasil em NY)', 30.26, 0.46, { pre: 'US$ ', ehPreMercado: true }),
      ],
      adrs: [
        { s: 'PBR', nome: 'Petrobras (PBR)', d1: 0.79, ehPreMercado: true },
        { s: 'WEGZY', nome: 'WEG (WEGZY)', d1: -3.02, ehPreMercado: false, usandoUltimoFechamento: true },
        { s: 'ITUB', nome: 'Itaú (ITUB)', d1: 0, ehPreMercado: true },
      ],
    },
    jurosFluxo: { selic: 13.75, ipca12: 4.82, juroReal: 8.52, fluxoResumo: 'Estrangeiro na B3 (ref. 23/12): saída de R$ 0,05 bi.' },
    agenda: { eventos: [], superquarta: false },
  };
}

test('v1791: Bom Dia curto cabe numa mensagem e não repete prosa genérica', async () => {
  const { formatarBomDiaCurtoHtml } = await curto();
  const html = formatarBomDiaCurtoHtml(briefing(), '2026-12-29', Date.parse('2026-12-29T10:40:00Z'), { sentimento: { b3: { valor: 39, rotulo: 'Medo' } } });
  assert.ok(html.length < 3900);
  assert.doesNotMatch(html, /Leitura:|Confirmação:|Consistência:|Conclusão editorial/);
  assert.equal((html.match(/Desemprego cai a 5,0%/g) || []).length, 1, 'manchete não se repete nas manchetes');
  assert.match(html, /Treasury 10a <code>5,064%<\/code> \(\+4 pb\)/, 'taxa em pontos-base, não em %');
  assert.match(html, /Minério <code>US\$ 84,15<\/code> \(−0,36%\) <i>\(fech\.\)<\/i>/);
  assert.match(html, /EWZ no pré-mercado/);
  assert.match(html, /Petrobras \+0,79%/);
  assert.doesNotMatch(html, /WEG/, 'fechamento de ontem não entra como pré-mercado');
  assert.doesNotMatch(html, /Itaú/, 'ADR parada não entra');
  assert.match(html, /B3 <b>39<\/b> \(medo\)/);
  assert.match(html, /Sem indicador de alto impacto/);
});

test('v1791: nomes das ADRs do Banco do Brasil e da BB Seguridade', () => {
  const s = fs.readFileSync('cloudflare/diario-noticias/bom-dia-editorial-v1413.mjs', 'utf8');
  assert.match(s, /BBSEY: 'BB Seguridade \(BBSEY\)'/);
  assert.match(s, /BDORY: 'Banco do Brasil \(BDORY\)'/);
});

test('v1791: notícias, mesa e cotações gravam no D1 e a leitura cai no KV quando o D1 está vazio ou velho', async () => {
  const { gravarQuente, lerQuente } = await quente();
  const linhas = new Map();
  const db = { prepare: (sql) => ({ bind: (...a) => ({ run: async () => { if (/INSERT/.test(sql)) linhas.set(a[0], { v: a[1], em: a[2] }); return {}; }, first: async () => linhas.get(a[0]) || null }), run: async () => ({}) }) };
  const kv = new Map(); const NEWS_CACHE = { get: async (k) => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); } };
  kv.set('x', JSON.stringify({ de: 'kv' }));
  assert.deepEqual(await lerQuente({ HISTORICO: db, NEWS_CACHE }, 'x'), { de: 'kv' }, 'primeiro deploy: lê o KV');
  assert.equal(await gravarQuente({ HISTORICO: db, NEWS_CACHE }, 'x', JSON.stringify({ de: 'd1' })), 'd1');
  assert.equal(kv.get('x'), JSON.stringify({ de: 'kv' }), 'não gasta gravação do KV');
  assert.deepEqual(await lerQuente({ HISTORICO: db, NEWS_CACHE }, 'x'), { de: 'd1' });
  linhas.get('x').em -= 20 * 60_000;
  assert.deepEqual(await lerQuente({ HISTORICO: db, NEWS_CACHE }, 'x'), { de: 'd1' }, 'v1797: D1 com 20 min ainda ganha do KV sem data');
  // v1797: o KV parado desde a publicação não volta quando o D1 passa de 15 min; só ganha se for mais novo.
  const agora = Date.now();
  kv.set('m', JSON.stringify({ atualizadoEm: new Date(agora - 6 * 36e5).toISOString(), de: 'kv' }));
  linhas.set('m', { v: JSON.stringify({ atualizadoEm: new Date(agora - 20 * 6e4).toISOString(), de: 'd1' }), em: agora - 20 * 6e4 });
  assert.equal((await lerQuente({ HISTORICO: db, NEWS_CACHE }, 'm')).de, 'd1');
  kv.set('m', JSON.stringify({ atualizadoEm: new Date(agora - 60e3).toISOString(), de: 'kv' }));
  assert.equal((await lerQuente({ HISTORICO: db, NEWS_CACHE }, 'm')).de, 'kv', 'KV mais novo (D1 falhou ao gravar) ganha');
  const semD1 = { prepare: () => { throw new Error('fora'); } };
  assert.equal(await gravarQuente({ HISTORICO: semD1, NEWS_CACHE }, 'y', '{"a":1}'), 'kv');
  const w = fs.readFileSync('cloudflare/diario-noticias/producao-snapshot-v894.mjs', 'utf8');
  assert.doesNotMatch(w, /NEWS_CACHE\.put\((yt|nn),/);
  assert.match(w, /gravarQuente\(t,yt,/); assert.match(w, /gravarQuente\(t,nn,/);
  assert.match(fs.readFileSync('cloudflare/diario-noticias/mesa-v1244.mjs', 'utf8'), /gravarQuente\(env, MESA_KV/);
});

test('v1791: Jornal no Telegram não sai duas vezes quando a trava do KV não grava', async () => {
  const { cronTelegramJornal } = await import('../cloudflare/diario-noticias/telegram-jornal-v1298.mjs');
  const reservas = new Map();
  const db = { prepare: (sql) => ({ run: async () => ({}), bind: (...a) => ({ run: async () => { if (/INSERT OR IGNORE/.test(sql)) { if (reservas.has(a[0])) return { meta: { changes: 0 } }; reservas.set(a[0], 'enviando'); return { meta: { changes: 1 } }; } if (/UPDATE/.test(sql)) reservas.set(a[0], a[1]); if (/DELETE FROM .* WHERE chave/.test(sql)) reservas.delete(a[0]); return { meta: { changes: 1 } }; }, first: async () => ({ estado: reservas.get(a[0]) }) }) }) };
  const env = { TELEGRAM_BOT_TOKEN: 't', TELEGRAM_CHAT_ID: 'c', HISTORICO: db, NEWS_CACHE: { get: async () => null, put: async () => { throw new Error('KV put() limit exceeded for the day'); } } };
  const mercado = { mercados: { grupos: [{ g: 'x', itens: [
    { s: 'CME_MINI:ES1!', px: 7305, d1: -1.49, horarioPreco: '2026-12-07T10:30:00Z' },
    { s: 'FX_IDC:USDBRL', px: 5.7034, d1: 0.77, horarioPreco: '2026-12-07T10:30:04Z' },
    { s: 'AMEX:EWZ', px: 31.15, d1: -0.67, horarioPreco: '2026-12-05T00:59:32Z' }] }] } };
  const local = async (r) => new Response(JSON.stringify(r === '/v1/mercado' ? mercado : {}), { status: 200 });
  let envios = 0;
  const f = async () => { envios++; return new Response(JSON.stringify({ ok: true, result: { message_id: 7 } }), { status: 200 }); };
  await cronTelegramJornal(Date.parse('2026-12-07T10:40:00Z'), env, f, local);
  const antes = envios;
  assert.ok(antes >= 1);
  const r2 = await cronTelegramJornal(Date.parse('2026-12-07T10:50:00Z'), env, f, local);
  assert.equal(envios, antes, 'segunda rodada não manda de novo');
  assert.equal(r2[0].status, 'ja_reservado');
});

test('v1791: rotas e coletas', () => {
  assert.match(fs.readFileSync('cloudflare/diario-screeners/index.mjs', 'utf8'), /Number\(d\?\.versao\)>=1/, 'macro-fiscal aceita a versão 2');
  assert.match(fs.readFileSync('cloudflare/diario-noticias/producao-snapshot-v894.mjs', 'utf8'), /dados-publicos\/focus-ipca\.json/, 'focus-ipca com a cópia do GitHub');
  const wf = fs.readFileSync('.github/workflows/boletim-automatico.yml', 'utf8');
  assert.doesNotMatch(wf, /cron:\s*'30 10 \* \* 1-5'/, 'sem Bom Dia duplicado do GitHub');
  assert.match(fs.readFileSync('.github/workflows/fiis-dados.yml', 'utf8'), /'15 10 \* \* 2-6'/);
  assert.match(fs.readFileSync('.github/workflows/analises-plus-dados.yml', 'utf8'), /'30 11 \* \* 2-6'/);
  assert.match(fs.readFileSync('scripts/pulso-cards-telegram.mjs', 'utf8'), /lastIndexOf\('\\n'\)/, 'legenda corta por linha');
  assert.match(fs.readFileSync('scripts/atualizar-fiis.mjs', 'utf8'), /for \(const espera of \[0, 15000, 30000, 60000\]\)/);
});

test('v1791: relatório semanal sai do histórico auditável, não de uma carteira zerada', async () => {
  const { relatorioSemanalTrackRecord } = await import('../scripts/publicar-boletim-auto.mjs');
  const tr = { cotaBase: { em: '2026-12-09' }, bench: { dias: 12, totalReturnPct: -1.18, ibovPct: -0.66, cdiPct: 0.67, maxDdPct: 3.26 },
    histBench: [{ d: '2026-12-09', cart: 100, ibov: 100, cdi: 100 }, { d: '2026-12-21', cart: 98, ibov: 97, cdi: 100.4 }, { d: '2026-12-28', cart: 98.14, ibov: 96.78, cdi: 100.66 }],
    posicoes: [{ ticker: 'A', retornoTotalPct: 2 }, { ticker: 'B', retornoTotalPct: 1 }, { ticker: 'C', retornoTotalPct: -3 }] };
  const t = relatorioSemanalTrackRecord(tr, '2026-12-28');
  assert.match(t, /carteira \+0,14%/);
  assert.doesNotMatch(t, /\+0,00%|N\/D/);
  assert.equal(relatorioSemanalTrackRecord({ histBench: [] }), null, 'sem histórico, não manda nada');
});
