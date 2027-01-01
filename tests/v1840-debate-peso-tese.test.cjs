'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), mod = (f) => import(path.join(__dirname, '../cloudflare/diario-screeners', f)), T = require('../src/shared/tese-mudou-v1840.js');
const L = 'PETR4 tem P/L de 3,84 e caixa livre de 17,79% do valor de mercado; a margem de segurança vem do preço baixo sobre o lucro de 12 meses.';
const E = [{ ticker: 'PETR4', indicadores: { preco_lucro: 3.84, fcf_yield: 17.79 }, contas_de_analista: { repete: 'margem mediana de 23,4%' } }], P = [{ id: 'graham', postura: 'favoravel', leitura: L }, { id: 'munger', postura: 'neutra', leitura: L }];
const ia = (...r) => { let i = 0; return async (_g, _e, prompt, valida) => { const x = r[i++]; return x && valida(x) ? { resultado: x, modelo: 'm', ms: 1, tentativas: [], erro: '' } : { resultado: null, modelo: '', ms: 1, tentativas: [], erro: 'a IA não respondeu' }; }; };
test('o que Graham aceita vira correção; o resto fica como discordância com o que resolve; número fora dos dados sai marcado', async () => {
  const D = await mod('debate-v1840.mjs'), at = { ataques: [{ ticker: 'PETR4', afirmacao: 'margem de segurança', ataque: 'O lucro de 12 meses depende do petróleo: P/L de 3,84 não prova nada com margem de 71,3%.', resolve: 'Margem do próximo trimestre' }, { ticker: 'XXXX3', ataque: 'empresa que não está na rodada, deve sair daqui' }] };
  const a = await D.segundaRodadaV1840({ chamar: ia(at, { respostas: [{ n: 1, aceita: false, resposta: 'O caixa livre de 17,79% sustenta a leitura.', resolve: 'Caixa livre do 4º trimestre' }] }), pareceres: P, empresas: E });
  assert.equal(a.rodada.discordancias.length, 1); assert.equal(a.rodada.correcoes.length, 0); assert.match(a.rodada.discordancias[0].munger, /não conferido/); assert.doesNotMatch(a.rodada.discordancias[0].graham, /não conferido/); assert.match(a.rodada.discordancias[0].resolve, /4º trimestre/);
  const b = await D.segundaRodadaV1840({ chamar: ia(at, { respostas: [{ n: 1, aceita: true, resposta: 'Ele está certo: o lucro é de ciclo alto.' }] }), pareceres: P, empresas: E }); assert.equal(b.rodada.correcoes.length, 1); assert.equal(b.rodada.discordancias.length, 0);
});
test('sem ataque sustentado, sem Graham ou sem resposta, a rodada diz o que houve', async () => {
  const D = await mod('debate-v1840.mjs');
  assert.equal((await D.segundaRodadaV1840({ chamar: ia({ ataques: [] }), pareceres: P, empresas: E })).rodada.sem_ataque, true);
  assert.equal((await D.segundaRodadaV1840({ chamar: ia(), pareceres: [P[1]], empresas: E })).ok, false);
  const c = await D.segundaRodadaV1840({ chamar: ia({ ataques: [{ ticker: 'PETR4', ataque: 'O lucro de 12 meses pode estar acima do normal.' }] }, null), pareceres: P, empresas: E }); assert.match(c.rodada.discordancias[0].graham, /não respondeu/);
});
test('peso só liga com 20 leituras e diferença que não é acaso', async () => {
  const D = await mod('debate-v1840.mjs'), h = (n, k) => D.historicoAcertoV1840([{ id: 'graham', conferidas: n, acertos: k }]);
  assert.deepEqual(h(19, 19), []); assert.deepEqual(h(20, 12), []); assert.equal(h(20, 16)[0].nivel, 'acima'); assert.equal(h(40, 10)[0].nivel, 'abaixo'); assert.deepEqual(h(20, 25), []);
  assert.equal(D.textoPesoV1840([]), ''); const C = await mod('conselho-partes-v1831.mjs'); assert.match(C.promptSinteseV1831({ historico: h(20, 16) }), /pesa mais/); assert.doesNotMatch(C.promptSinteseV1831({}), /PESO PELO ACERTO/);
});
test('tese: avisa com balanço novo, nota, preço e cruzamento; variação pequena não avisa', () => {
  const c = (i, x = {}) => ({ itens: i, ...x }), p = (a, b) => ({ k: 'preco', antes: a, agora: b, pct: (b / a - 1) * 100 });
  assert.deepEqual(T.motivos(c([p(40, 42), { k: 'nota', antes: 70, agora: 66, dif: -4 }])), []);
  assert.match(T.motivos(c([p(40, 32)]))[0], /caiu 20,0%: R\$ 40,00 → R\$ 32,00/); assert.match(T.motivos(c([{ k: 'nota', antes: 70, agora: 60, dif: -10 }]))[0], /caiu de 70 para 60/);
  assert.match(T.motivos(c([], { balancoNovo: true, balancoAgora: '2026-12-31' }))[0], /31\/12\/2026/); assert.equal(T.cruzou({ preco: 40, justo: 50 }, { preco: 55, justo: 50 }), 'acima'); assert.equal(T.cruzou({ preco: 40, justo: 50 }, { preco: 45, justo: 50 }), null);
});
test('tese: verifica os relatórios guardados e não chama a IA', async () => {
  const F = { guardados: () => [{ ticker: 'PETR4', em: '2026-12-01T10:00:00Z' }], ultimo: () => ({ em: '2026-12-01T10:00:00Z', preco: 40, justo: 50, veredito: 'favoravel' }), foto: async () => ({ ticker: 'PETR4', preco: 55, precoJusto: { justo: 50 }, moeda: 'BRL' }), comparar: () => ({ itens: [{ k: 'preco', antes: 40, agora: 55, pct: 37.5 }] }) };
  const l = await T.verificar({ forcar: true, ficha: F, dono: 'x' }); assert.equal(l.length, 1); assert.match(T.html(), /Uma tese mudou/); assert.match(T.html(), /cima do preço justo/); assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '../src/shared/tese-mudou-v1840.js'), 'utf8'), /fetch\(|setInterval/);
});
