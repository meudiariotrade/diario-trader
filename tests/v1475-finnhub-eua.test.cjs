'use strict';
/* v1475 — Ações dos EUA também pelo Finnhub na rota de cotação única, e o Research segue o preço ao vivo. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const ROOT = path.join(__dirname, '..');
const mod = () => import('../cloudflare/diario-noticias/cotacoes-ativos-v1454.mjs');
const AGORA = Date.parse('2026-12-11T15:00:00Z');
const TOKEN = 'chave-de-teste-123';
const tvRow = (s, close, chgAbs, ts) => ({ s, d: [close, (chgAbs / (close - chgAbs)) * 100, chgAbs, ts, 'delayed_streaming_900', 'Nome', 'USD'] });

function rede({ tvTs, fhTs, fh = {} }) {
  const chamadas = [];
  const fetcher = async (url, opt = {}) => {
    const u = String(url);
    chamadas.push({ u, h: opt.headers || {} });
    if (u.includes('/america/scan')) return { ok: true, json: async () => ({ data: [tvRow('NYSE:MPC', 360, -5, tvTs)] }) };
    if (u.includes('finnhub.io/api/v1/quote')) {
      const tk = new URL(u).searchParams.get('symbol');
      return { ok: true, json: async () => (fh[tk] || { c: tk === 'MPC' ? 366.4 : 0, pc: 376, dp: -2.5, t: fhTs }) };
    }
    if (u.includes('finance.yahoo.com')) return { ok: false, status: 429, json: async () => ({}) };
    throw new Error('url inesperada ' + u);
  };
  return { fetcher, chamadas };
}

test('Finnhub ganha quando o negócio dele é mais novo; a chave vai só no cabeçalho', async () => {
  const M = await mod();
  const { fetcher, chamadas } = rede({ tvTs: AGORA / 1000 - 900, fhTs: AGORA / 1000 - 20 });
  const r = await M.cotarAtivos({ br: [], us: ['MPC'] }, fetcher, AGORA, TOKEN);
  assert.equal(r.versao, 1475);
  assert.equal(r.itens['US:MPC'].fonte, 'Finnhub');
  assert.equal(r.itens['US:MPC'].px, 366.4);
  assert.equal(r.itens['US:MPC'].ant, 376);
  assert.ok(Math.abs(r.itens['US:MPC'].d1 - (366.4 / 376 - 1) * 100) < 1e-3);
  assert.equal(r.fontes.finnhub, true);
  const fh = chamadas.find((c) => c.u.includes('finnhub'));
  assert.ok(!fh.u.includes(TOKEN), 'chave nunca na URL');
  assert.equal(fh.h['X-Finnhub-Token'], TOKEN);
});

test('TradingView mais novo fica; Finnhub sem preço (c=0) não apaga nada', async () => {
  const M = await mod();
  let { fetcher } = rede({ tvTs: AGORA / 1000 - 5, fhTs: AGORA / 1000 - 600 });
  let r = await M.cotarAtivos({ br: [], us: ['MPC'] }, fetcher, AGORA, TOKEN);
  assert.equal(r.itens['US:MPC'].fonte, 'TradingView');
  ({ fetcher } = rede({ tvTs: AGORA / 1000 - 5, fhTs: AGORA / 1000, fh: { MPC: { c: 0, pc: 0, t: 0 } } }));
  r = await M.cotarAtivos({ br: [], us: ['MPC'] }, fetcher, AGORA, TOKEN);
  assert.equal(r.itens['US:MPC'].fonte, 'TradingView');
});

test('sem chave não chama o Finnhub; com chave no máximo 25 ações por pedido', async () => {
  const M = await mod();
  let { fetcher, chamadas } = rede({ tvTs: AGORA / 1000 - 5, fhTs: AGORA / 1000 });
  await M.cotarAtivos({ br: [], us: ['MPC'] }, fetcher, AGORA);
  assert.equal(chamadas.filter((c) => c.u.includes('finnhub')).length, 0);
  ({ fetcher, chamadas } = rede({ tvTs: AGORA / 1000 - 5, fhTs: AGORA / 1000 }));
  const us = Array.from({ length: 40 }, (_, i) => 'T' + String.fromCharCode(65 + (i % 26)) + i);
  await M.cotarAtivos({ br: [], us }, fetcher, AGORA, TOKEN);
  assert.equal(chamadas.filter((c) => c.u.includes('finnhub')).length, 25);
});

test('a rota passa a chave do servidor ao Finnhub', () => {
  const src = fs.readFileSync(path.join(ROOT, 'cloudflare/diario-noticias/cotacoes-ativos-v1454.mjs'), 'utf8');
  assert.match(src, /cotarAtivos\(pedido, fetcher, Date\.now\(\), env\?\.FINNHUB_API_KEY\)/);
});

test('no aparelho: o preço do Finnhub aparece com a fonte, e o retorno do card dos EUA segue ao vivo', async () => {
  const dom = new JSDOM('<span id="px"></span><span id="src"></span><span id="pill" class="rtq-pill stopada"></span>', { url: 'https://example.test/', runScripts: 'outside-only' });
  const w = dom.window;
  w.eval(fs.readFileSync(path.join(ROOT, 'src/shared/preco-unico.js'), 'utf8'));
  const DP = w.DiarioPreco;
  const d = w.document;
  d.getElementById('px').outerHTML = '<b id="px"' + DP.attrs('MPC', 'US', 'px', { cur: 'US$' }) + '></b>';
  d.getElementById('src').outerHTML = '<small id="src"' + DP.attrs('MPC', 'US', 'src') + '></small>';
  d.getElementById('pill').outerHTML = '<span id="pill" class="rtq-pill stopada"' + DP.attrs('MPC', 'US', 'var', { base: 360, dec: 2, pill: 1 }) + '>-1,00%</span>';
  DP._memo['US:MPC'] = { px: 366.4, d1: -2.55, ant: 376, at: new Date().toISOString(), fonte: 'Finnhub', lido: Date.now() };
  DP.pintar(d);
  assert.equal(d.getElementById('px').textContent, 'US$ 366,40');
  assert.equal(d.getElementById('src').textContent, '· Finnhub');
  const pill = d.getElementById('pill');
  assert.equal(pill.textContent, '+1,78%');
  assert.ok(pill.classList.contains('ativa') && !pill.classList.contains('stopada'));
  assert.equal(pill.style.color, '');
  const rq = fs.readFileSync(path.join(ROOT, 'src/analysis/research-teses-quant.js'), 'utf8');
  assert.match(rq, /pu\(p\.ticker,'US','var',\{base:p\.precoEntrada,dec:2,pill:1\}\)/);
  dom.window.close();
});
