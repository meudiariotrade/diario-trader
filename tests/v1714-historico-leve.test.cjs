// v1714: o histórico repetia as 45 regras em cada versão (4,5 MB em 30 dias). Sai a repetição; nenhuma versão nem anotação some.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const H = require('../src/shared/historico-leve-v1714.js'), ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), cl = (x) => JSON.parse(JSON.stringify(x));
const regras = (n, v = 1) => ({ id: 's' + v, at: 1, scope: 'registro', rules: Array.from({ length: n }, (_, i) => ({ id: 'r' + i, text: 'Regra número ' + i + ' com um texto do tamanho normal das regras dele, uma ou duas frases.', category: null, version: v, checked: i % 2 === 0 })) });
function estado() { const S = { mt: 10, trades: [{ id: 't', _rulesSnapshot: regras(45), _history: [{ id: 'a', at: 1, reason: 'edição', data: { nota: 'x', _rulesSnapshot: regras(45) } }] }], days: {} };
  for (let d = 0; d < 30; d++) S.days['2026-11-' + (d + 1)] = { nota: 'dia ' + d, _rulesSnapshot: regras(45), us: { chk: {}, _rulesSnapshot: regras(16) }, _history: Array.from({ length: 50 }, (_, i) => ({ id: d + '-' + i, at: i, reason: 'edição', data: { nota: 'versão ' + i, _rulesSnapshot: regras(45, i === 7 ? 2 : 1), us: { chk: {}, _rulesSnapshot: regras(16) } } })) }; return S; }
test('diminui mais de 80% e cada versão volta idêntica', () => {
  const S = estado(), antes = cl(S), a = JSON.stringify(S).length; assert.ok(H.precisa(S)); assert.ok(H.tudo(S) > 2900); const b = JSON.stringify(S).length; assert.ok(b < a * 0.2, a + ' → ' + b);
  for (const [d, r] of Object.entries(S.days)) { assert.equal(r._history.length, 50); r._history.forEach((h, i) => assert.deepEqual(H.inteira(h, r), antes.days[d]._history[i].data)); assert.ok(r._history[7].data._rulesSnapshot, 'regras diferentes ficam'); assert.equal(r.nota, antes.days[d].nota); }
  assert.deepEqual(H.inteira(S.trades[0]._history[0], S.trades[0]), antes.trades[0]._history[0].data); assert.equal(H.tudo(S), 0, 'segunda passada não mexe');
});
const D = (copia, erro) => ({ backupFromCloud: async () => { if (erro) throw Error('x'); }, backupGet: async () => copia });
const roda = async (S, d, conta = true) => { globalThis.DiarioD1Principal = d; let salvou = 0; const n = await H.depoisDeSincronizar({ estado: () => S, token: 'k', dia: '2026-12-23', salvar: () => { salvou++; }, mesmaConta: () => conta }); return [n > 0, salvou]; };
test('sem cópia de segurança que abra, não mexe em nada', async () => {
  for (const [d, conta] of [[D(null), true], [D({ days: {} }), true], [D(estado(), true), true], [D(estado()), false]]) { const S = estado(), a = JSON.stringify(S); assert.deepEqual(await roda(S, d, conta), [false, 0]); assert.equal(JSON.stringify(S), a); }
  assert.deepEqual(await roda(estado(), D(estado())), [true, 1]); delete globalThis.DiarioD1Principal;
});
test('ligado no lugar certo', () => {
  assert.match(ler('src/domains/core/01-runtime-estilos.js'), /DiarioHistoricoLeve\?\.enxugar\(o\)/); assert.match(ler('src/domains/layers/01-navegacao-e-fluxos.js'), /s\.clone\(cheia\), C/); assert.match(ler('src/domains/core/02-estado-e-persistencia.js'), /usandoD1 && !\(S\.mt > S\.st\)/);
  const w = ler('cloudflare/diario-sync/index.mjs'); assert.match(w, /json_extract\(payload,'\$\.dia'\)/); assert.match(w, /"gz":"'\+item\.pacote/);
});
test('v1715: o que sobra com regras diferentes não pede nova cópia da nuvem', async () => {
  const L = require('../src/shared/historico-leve-v1714.js'), S = { days: { a: { _rulesSnapshot: { r: 1 }, _history: [{ data: { _rulesSnapshot: { r: 1 } } }, { data: { _rulesSnapshot: { r: 2 } } }] } } };
  assert.equal(L.precisa(S), true); assert.equal(L.tudo(S), 1); assert.equal(L.precisa(S), false); assert.deepEqual(S.days.a._history[1].data._rulesSnapshot, { r: 2 });
});
