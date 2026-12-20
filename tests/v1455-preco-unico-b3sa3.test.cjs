'use strict';
/* v1455 — Códigos B3 com número na raiz (B3SA3) entram no preço único, e código recusado
 * aparece em "faltam" em vez de sumir calado. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const mod = () => import('../cloudflare/diario-noticias/cotacoes-ativos-v1454.mjs');

test('rota aceita B3SA3 e outros códigos com número na raiz', async () => {
  const M = await mod();
  assert.equal(M.limparBr('B3SA3'), 'B3SA3');
  assert.equal(M.limparBr('bmfbovespa:b3sa3'), 'B3SA3');
  assert.equal(M.limparBr('ABEV3'), 'ABEV3');
  assert.equal(M.limparBr('TAEE11'), 'TAEE11');
  assert.equal(M.limparBr('3ABC3'), '');
  assert.equal(M.limparBr('../x'), '');
  const { br, recusados } = M.listas(new URLSearchParams('br=B3SA3,ABEV3,../x'));
  assert.deepEqual(br, ['ABEV3', 'B3SA3']);
  assert.deepEqual(recusados, ['BR:../X']);
});

test('rota devolve o código recusado em faltam', async () => {
  const M = await mod();
  const E = (body, _r, _e, status = 200) => new Response(JSON.stringify(body), { status });
  const fetcher = async (url) => {
    if (String(url).includes('scanner.tradingview.com/brazil')) {
      return new Response(JSON.stringify({ data: [{ s: 'BMFBOVESPA:B3SA3', d: [14.95, -1, -0.15, Date.parse('2026-12-11T15:00:00Z') / 1000 - 30, 'streaming', 'B3', 'BRL'] }] }));
    }
    return new Response('{}', { status: 404 });
  };
  const r = await M.cotacoesAtivosRotaV1454(new Request('https://x.dev/v1/cotacoes-ativos?br=B3SA3,X$Y'), {}, E, fetcher);
  const j = await r.json();
  assert.equal(j.versao, 1475);
  assert.equal(j.itens['BR:B3SA3'].px, 14.95);
  assert.ok(j.faltam.includes('BR:X$Y'));
});

test('aparelho trata B3SA3 como ação brasileira', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/shared/preco-unico.js'), 'utf8');
  const re = new RegExp(src.match(/const BR_RE = \/(.+?)\/;/)[1]);
  assert.ok(re.test('B3SA3'));
  assert.ok(re.test('ABEV3'));
  assert.ok(!re.test('AAPL'));
  assert.match(src, /versao: 1652 \}/); // v1652: mesma regra de DiarioDados.escolherPreco
});
