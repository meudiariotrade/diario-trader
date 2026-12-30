'use strict';
/* v1810 — Aula automática só para fato grave (pedido de 30/12/2026): novo ataque, captura de líder, ataque da China a
 * Taiwan. Ameaça e repercussão do ataque antigo não viram aula. */
const test = require('node:test'), assert = require('node:assert/strict');
const N = () => import('../cloudflare/diario-noticias/aulas-geo-v1806.mjs');
const H = 36e5, T0 = Date.parse('2026-12-31T15:14:00Z');
const it = (fonte, t, h) => ({ t, l: 'https://j.example/' + encodeURIComponent(fonte + t), fonte, d: new Date(T0 - h * H).toISOString(), tema: 'geopolitica' });
const quatro = (f) => ['Reuters', 'BBC', 'CNN Brasil', 'Valor Econômico'].map((j, i) => it(j, f(j, i), i + 1));
/* As aulas de 30/12, como ficam no D1. */
const aulas = [
  { id: 'a1', em: Date.parse('2026-12-30T17:20:00Z'), evento_id: 'semente-cuba-20261228', evento_titulo: 'EUA bombardeiam instalações militares no porto de Havana', titulo: 'Cuba', lugares: 'cuba' },
  { id: 'a2', em: Date.parse('2026-12-30T17:10:00Z'), evento_id: 'semente-israel-ira-20261223', evento_titulo: 'Israel e Irã: guerra sem acordo e ameaça de novos ataques', titulo: 'Irã', lugares: 'ira,israel' },
  { id: 'a3', em: Date.parse('2026-12-30T17:00:00Z'), evento_id: 'semente-china-taiwan-20261229', evento_titulo: 'China pressiona Taiwan e Trump diz que a ilha é parte da China', titulo: 'Taiwan', lugares: 'china,taiwan' },
];
const sai = async (itens) => { const m = await N(); return m.candidatos(m.agruparGeo(itens, T0, aulas), aulas, [], T0).map((e) => e.lugares[0]); };

test('ameaça, sanção e reunião não viram aula, mesmo em muitos jornais', async () => {
  assert.deepEqual(await sai(quatro(() => 'Rússia ameaça a Otan e anuncia sanções')), []);
  assert.deepEqual(await sai(quatro(() => 'Putin e Trump se reúnem para falar da Ucrânia')), []);
});
test('ataque em lugar sem aula vira aula', async () => {
  assert.ok((await sai(quatro(() => 'Rússia lança ataque com mísseis contra Kiev'))).includes('russia'));
});
test('Cuba: repercussão do ataque de 28/12 não vira aula; novo ataque e captura de líder viram', async () => {
  assert.deepEqual(await sai(quatro(() => 'China condena o ataque dos EUA a Havana')), [], 'repercussão do ataque antigo');
  assert.ok((await sai(quatro((j, i) => (i % 2 ? 'EUA atacam Cuba novamente' : 'US launches new strikes on Havana')))).includes('cuba'), 'novo ataque');
  assert.ok((await sai(quatro(() => 'Forças dos EUA capturam Díaz-Canel em Havana'))).includes('cuba'), 'captura de líder');
});
test('Taiwan: a aula de hoje é de pressão; um ataque da China a Taiwan já é fato novo', async () => {
  const l = await sai(quatro(() => 'China ataca Taiwan com mísseis'));
  assert.ok(l.includes('taiwan') || l.includes('china'));
  assert.deepEqual(await sai(quatro(() => 'China faz exercícios e ameaça Taiwan')), [], 'só pressão não basta');
});
test('manchete solta do agrupador também precisa ser grave', async () => {
  const m = await N(), ev = (titulo) => ({ id: 'x', titulo, tema: 'geopolitica', prioridade: 'alta', primeiraPublicacao: new Date(T0 - H).toISOString(), ultimaAtualizacao: new Date(T0 - H).toISOString(), fontes: ['A', 'B', 'C'].map((nome) => ({ nome, url: 'https://x/' + nome })) });
  assert.equal(m.candidatos([ev('Coreia do Norte ameaça o Japão')], [], [], T0).length, 0);
  assert.equal(m.candidatos([ev('Coreia do Norte faz teste nuclear')], [], [], T0).length, 1);
});
