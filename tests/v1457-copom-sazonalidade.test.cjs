// v1457 — Sazonalidade › Copom volta a ter dados quando o Banco Central recusa a borda (SGS 432 vazio).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.join(__dirname, '..');

test('decisões oficiais do Copom: 2014 em diante, sem manutenções e com taxa anterior certa', async () => {
  const m = await import(path.join(raiz, 'cloudflare/diario-noticias/copom-decisoes-v1457.mjs'));
  const d = m.decisoesCopomOficiais();
  assert.ok(d.length >= 50);
  assert.ok(d.every((x) => x.d >= '2014-01-01' && x.de !== x.para));
  for (let i = 1; i < d.length; i++) { assert.ok(d[i].d > d[i - 1].d); assert.equal(d[i].de, d[i - 1].para, 'taxa anterior de ' + d[i].d); }
  assert.deepEqual(d.find((x) => x.d === '2016-10-19'), { d: '2016-10-19', de: 14.25, para: 14 });
});

test('série em degraus reproduz as mesmas decisões no cálculo da Sazonalidade', async () => {
  const m = await import(path.join(raiz, 'cloudflare/diario-noticias/copom-decisoes-v1457.mjs'));
  const g = await import(path.join(raiz, 'cloudflare/diario-noticias/macro-gerado.mjs'));
  const decs = g.szDecisoes(m.serieSelicDasDecisoes());
  assert.deepEqual(decs, m.decisoesCopomOficiais());
  const ib = []; let v = 50000;
  for (let t = Date.parse('2012-01-02'); t < Date.parse('2026-12-10'); t += 864e5) { const dt = new Date(t); if (dt.getUTCDay() % 6 === 0) continue; v *= 1.0003; ib.push({ d: dt.toISOString().slice(0, 10), v }); }
  const r = g.szCopom([{ k: 'ibov', n: 'Ibovespa', s: ib }], ib, m.serieSelicDasDecisoes(), '2026-12-11');
  assert.ok(r.n_alta > 10 && r.n_corte > 10);
  assert.equal(r.linhas[0].data, decs.at(-1).d);
});

test('a borda usa as decisões oficiais quando o SGS não responde e a Sazonalidade sai do cache antigo', () => {
  const ger = fs.readFileSync(path.join(raiz, 'cloudflare/diario-noticias/macro-gerado.mjs'), 'utf8');
  assert.match(ger, /copom: selic\.length \? szCopom\(ativos, ib, selic, hoje\) : szCopom\(ativos, ib, serieSelicDasDecisoes\(\), hoje\)/);
  assert.match(ger, /import \{serieSelicDasDecisoes\} from '\.\/copom-decisoes-v1457\.mjs'/);
  const idx = fs.readFileSync(path.join(raiz, 'cloudflare/diario-noticias/index.mjs'), 'utf8');
  assert.match(idx, /c\.modo==='sazonal'\?'1457'/);
  const app = fs.readFileSync(path.join(raiz, 'src/domains/core/08-terminal-e-sazonalidade.js'), 'utf8');
  assert.match(app, /SZ\.v\.copom \|\| Date\.now\(\) - \(SZ\.ts \|\| 0\) < 6e5/);
  const fonte = fs.readFileSync(path.join(raiz, 'supabase/functions/macro/index.ts'), 'utf8');
  assert.match(fonte, /copom: selic\.length \? szCopom\(ativos, ib, selic, hoje\) : null/, 'a função do Supabase não muda');
});
