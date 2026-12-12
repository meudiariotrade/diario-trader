'use strict';
// v1503 — fecha as pendências que sobraram da v1501: worker de notícias, trava da automacao_log salva no código
// e reconferência dos calendários de Seul (KRX 2027) e do meio pregão de Paris.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.join(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');

test('worker de notícias: histórico de reação guarda emoção e peso e vai até 24 eventos', () => {
  const s = ler('cloudflare/diario-noticias/producao-snapshot-v894.mjs');
  assert.ok(s.includes('r.unshift({data:o.data,ibov:o.ret,...(s.em?{em:s.em}:{}),...(s.p?{p:s.p}:{})}),n[a]=r.slice(0,24)'));
  assert.ok(!s.includes('n[a]=r.slice(0,12)'));
});

test('worker de notícias: painel de mercado só coleta em dia útil, das 6h às 21h, a cada 10 minutos', () => {
  const s = ler('cloudflare/diario-noticias/producao-snapshot-v894.mjs');
  assert.ok(s.includes('return!["Sat","Sun"].includes(t.weekday)&&+t.hour>=6&&+t.hour<21&&+t.minute%10===0}'));
});

test('worker de notícias: /v1/macro?modo=sazonal usa o motor com a Selic das decisões do Copom e cache próprio', () => {
  const s = ler('cloudflare/diario-noticias/producao-snapshot-v894.mjs');
  assert.ok(s.includes(`c.modo==='balancos'||c.modo==='sazonal'?macroBalancosV1169(c):Ro(c)`));
  assert.ok(s.includes('c.modo==="sazonal"?"1503":"1032"'));
  assert.ok(s.includes("macroResponder as macroBalancosV1169"));
  assert.match(ler('cloudflare/diario-noticias/macro-gerado.mjs'), /sazonal\s*:/);
});

test('migração da automacao_log: só o dono lê, ninguém logado escreve, anônimo sem acesso, e pode rodar de novo', () => {
  const dir = path.join(raiz, 'supabase/migrations');
  const f = fs.readdirSync(dir).find((n) => /automacao_log_so_dono/.test(n));
  assert.ok(f, 'arquivo da migração existe');
  const sql = fs.readFileSync(path.join(dir, f), 'utf8');
  assert.match(sql, /drop policy if exists "automacao leitura" on public\.automacao_log/);
  assert.match(sql, /drop policy if exists "automacao leitura dono" on public\.automacao_log/);
  assert.match(sql, /for select to authenticated\s+using \(\(select auth\.uid\(\)\) = 'be69a02b-ee64-45f7-aa25-f07879b35ffa'::uuid\)/);
  assert.match(sql, /revoke insert, update, delete, truncate, references, trigger on public\.automacao_log from authenticated/);
  assert.match(sql, /revoke all on public\.automacao_log from anon/);
});

test('calendários reconferidos: Paris fecha às 14h05 no meio pregão e Seul 2027 segue provisório até a KRX publicar', () => {
  require(path.join(raiz, 'src/shared/sessoes-mercado.js'));
  require(path.join(raiz, 'src/shared/estado-mercado.js'));
  const E = globalThis.DiarioEstadoMercado;
  const est = (tk, iso) => E.estado(E.instrumento(tk), Date.parse(iso));
  // 24/12/2026 (qui), Paris em UTC+1: 14h00 aberto, 14h10 fechado.
  assert.equal(est('^FCHI', '2026-12-24T13:00:00Z').aberto, true);
  assert.equal(est('^FCHI', '2026-12-24T13:10:00Z').aberto, false);
  assert.equal(est('^FCHI', '2026-12-31T13:10:00Z').aberto, false);
  const src = ler('src/shared/estado-mercado.js');
  assert.match(src, /Reconferido em 12\/12\/2026 \(v1503\)/);
  assert.match(src, /provisorio:'2027'/);
});
