'use strict';
/* v1758 — Três erros achados na conferência com o Investidor10: provento de antes do desdobramento (Sabesp), lucro do controlador
 * entregue em branco (Klabin) e receita inflada por negócio separado depois do balanço anual (RD Saúde). */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), ler = (f) => JSON.parse(fs.readFileSync('dados-publicos/' + f + '.json', 'utf8'));
const F = require('../src/shared/dados-certificados-v1699.js'), C = require('../scripts/cvm-12m.cjs'), K = require('../scripts/fichas-completas-br.cjs');
const fis = ler('fiscal-dados'), com = ler('fichas-completas-br'), perto = (a, b, f = 0.005) => assert.ok(Math.abs(a - b) <= Math.abs(b) * f, a + ' ≠ ' + b);

test('provento de antes do desdobramento, grupamento ou bonificação entra na quantidade de ações de hoje', () => {
  const L = [{ tipo: 'JCP', cl: '3', com: '2026-11-10', v: 0.75 }, { tipo: 'JCP', cl: '3', com: '2026-03-19', v: 0.8334 }], hoje = '2026-12-27', soma = (spl) => F.proventos12m(L, 'SBSP3', hoje, spl).itens.reduce((s, p) => s + p.vj, 0);
  perto(soma([]), 1.5834); perto(soma([{ tipo: 'DESDOBRAMENTO', cl: '3', com: '2026-04-28', f: 400 }]), 0.75 + 0.8334 / 5);
  perto(soma([{ tipo: 'DESDOBRAMENTO', cl: '3', com: '2026-04-28', f: 400 }, { tipo: 'DESDOBRAMENTO', cl: '3', com: '2026-04-28', f: 400 }]), 0.75 + 0.8334 / 5); // a B3 repete a linha
  perto(soma([{ tipo: 'GRUPAMENTO', cl: '3', com: '2026-04-28', f: 0.1 }]), 0.75 + 8.334); perto(soma([{ tipo: 'BONIFICACAO', cl: '3', com: '2026-03-19', f: 10 }]), 0.75 + 0.8334 / 1.1);
  perto(soma([{ tipo: 'DESDOBRAMENTO', cl: '4', com: '2026-04-28', f: 400 }]), 1.5834); perto(soma([{ tipo: 'DESDOBRAMENTO', cl: '3', com: '2027-01-10', f: 400 }]), 1.5834); // outra classe; evento que ainda não valeu
});
test('dados de hoje: toda ação com desdobramento em 12 meses tem o dividendo corrigido', () => {
  const hoje = fis.gerado_em.slice(0, 10); let n = 0;
  for (const [t, f] of Object.entries(fis.br)) { const e = com.empresas[f.cnpj]; if (!e?.prov || f.prov12 == null) continue; const L = F.proventos12m(e.prov, t, hoje, e.spl).itens, certo = L.reduce((s, p) => s + p.vj, 0); if (!L.some((p) => Math.abs(p.vj - p.v) > 1e-9)) continue; n++; assert.ok(Math.abs(f.prov12 - certo) <= 0.001 + certo * 0.002, t + ' ' + f.prov12 + ' ≠ ' + certo); }
  assert.ok(Object.keys(fis.br).length >= 300); if (n === 0) return; assert.ok(n < 60);
});
test('lucro do controlador em branco vem do balanço individual, só com prova', () => {
  const p = (luc, lucc) => ({ ini: '2026-01-01', fim: '2026-09-30', luc, ...(lucc == null ? {} : { lucc }) }), a = { ini: '2025-01-01', fim: '2025-09-30' }, novo = () => ({ g: 'con', atual: p(282726e3), anterior: { ...a, luc: 1509712e3 } }), ind = { atual: p(-11832e3), anterior: { ...a, luc: 1321882e3 } }, sc = { pl: 16503683e3, plm: 6620837e3 };
  const k = novo(); assert.equal(C.peloIndividual(k, ind, sc, { pl: 9882846e3 }), true); assert.equal(k.atual.lucc, -11832e3); assert.equal(k.anterior.lucc, 1321882e3);
  assert.equal(C.peloIndividual(novo(), ind, sc, { pl: 9e9 }), false, 'patrimônio diferente'); assert.equal(C.peloIndividual(novo(), ind, { pl: 16e9, plm: 1e6 }, { pl: 16e9 }), false, 'sem sócio relevante');
  assert.equal(C.peloIndividual(novo(), { ...ind, atual: p(4835533e3) }, sc, { pl: 9882846e3 }), false, 'diferença que não cabe na fatia dos sócios');
  const z = novo(); z.anterior.lucc = 9e8; assert.equal(C.peloIndividual(z, ind, sc, { pl: 9882846e3 }), false, 'período com abertura não confirma');
});
test('dados de hoje: os códigos da mesma empresa têm o mesmo lucro, e a Klabin tem o do controlador', () => {
  const emp = new Map(); for (const [t, f] of Object.entries(fis.br)) { if (!f.cnpj) continue; const v = emp.get(f.cnpj); if (v) assert.equal(f.lucc, v[1], t + ' × ' + v[0]); else emp.set(f.cnpj, [t, f.lucc]); }
  assert.ok(fis.br.KLBN11.lucc != null); assert.notEqual(fis.br.KLBN11.lucc, fis.br.KLBN11.luc);
  assert.ok(Object.entries(fis.br).filter(([, f]) => f.luc != null && f.lucc == null).length <= 5);
});
test('negócio separado depois do balanço anual: desconta os 9 meses como foram entregues na época', () => {
  const n = { rec: 29928, cpv: -20711, luc: 1009706, sep: 173716 }, v = { rec: 32147, cpv: -22747, luc: 1009706, sep: 0 }; assert.equal(C.separadaDepois(n, v, { sep: 0 }), true);
  assert.equal(C.separadaDepois(n, v, { sep: 357289 }), false, 'o anual já separou (Motiva)'); assert.equal(C.separadaDepois({ ...n, sep: 0 }, v, { sep: 0 }), false); assert.equal(C.separadaDepois({ ...n, luc: 9e5 }, v, { sep: 0 }), false, 'o lucro também mudou'); assert.equal(C.separadaDepois(n, v, undefined), false);
  const dre = { grupo: 'con', q: {}, nove: { 2025: { rec: 29928, ebit: 1924, luc: 1010, desc: 174 } }, orig: { 2025: { rec: 32147, ebit: 2048, luc: 1010, desc: 0 } } }, an = { 2025: { rec: 44250, ebit: 2744, luc: 1300 } };
  assert.equal(K.montarTrimestres(dre, {}, an, { 2025: 0 })[0].rec, 12103); assert.equal(K.montarTrimestres(dre, {}, an, { 2025: 357 })[0].rec, 14322); assert.equal(K.montarTrimestres(dre, {}, an)[0].rec, 14322);
});
test('uma regra só para corrigir provento: ficha, cartão de proventos e Terminal', () => {
  const s = (f) => fs.readFileSync('src/' + f, 'utf8'); for (const f of ['analysis/ficha-completa-v1754.js', 'shared/fichas-completas-v1633.js', 'navigation/terminal-funcoes-v1644.js']) assert.match(s(f), /proventosCorrigidos\(/, f);
  assert.doesNotMatch(s('analysis/ficha-completa-v1754.js'), /DESDOB\|BONIF/); assert.match(fs.readFileSync('scripts/fiscal-dados.mjs', 'utf8'), /AVISO: falta o lucro do controlador/);
});
