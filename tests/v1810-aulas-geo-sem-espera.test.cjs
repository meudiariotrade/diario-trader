'use strict';
/* v1810 — Pedido de 30/12/2026: as aulas automáticas continuam, e os países que já têm aula (Cuba, Israel e Irã,
 * China e Taiwan) não esperam 3 dias. Sai aula nova sempre que 4 jornais publicarem sobre o lugar depois da última aula. */
const test = require('node:test'), assert = require('node:assert/strict');
const N = () => import('../cloudflare/diario-noticias/aulas-geo-v1806.mjs'), { d1 } = require('./helpers/aula-geo-v1808.cjs');
const H = 36e5, T0 = Date.parse('2026-12-31T15:14:00Z');
const it = (fonte, t, h) => ({ t, l: 'https://j.example/' + encodeURIComponent(fonte + t), fonte, d: new Date(T0 - h * H).toISOString(), tema: 'geopolitica' });
const j = ['Reuters', 'BBC', 'CNN Brasil', 'Valor Econômico'];
const cubaAula = { id: 'a1', em: Date.parse('2026-12-30T17:20:00Z'), evento_id: 'semente-cuba-20261228', evento_titulo: 'EUA bombardeiam instalações militares no porto de Havana', titulo: 'Cuba', lugares: 'cuba' };
const sai = async (itens, aulas) => { const m = await N(); return m.candidatos(m.agruparGeo(itens, T0), aulas, [], T0).map((e) => e.lugares[0]); };

test('Cuba ganha aula nova no dia seguinte, sem esperar 3 dias, com 4 jornais depois da aula', async () => {
  assert.deepEqual(await sai(j.map((f, i) => it(f, 'EUA atacam alvos militares em Cuba', i + 1)), [cubaAula]), ['cuba']);
});
test('com menos de 4 jornais depois da aula, não repete', async () => {
  const itens = [...j.slice(0, 2).map((f, i) => it(f, 'EUA atacam alvos militares em Cuba', i + 1)), ...j.slice(2).map((f) => it(f, 'Cuba diz que ataque foi ilegal', 27))];
  assert.deepEqual(await sai(itens, [cubaAula]), []);
});
test('continua o limite de 2 por dia e 3 h entre aulas', async () => {
  const m = await N(), db = d1(), env = { HISTORICO: db }, g = await import('../cloudflare/diario-screeners/aula-geopolitica-v1806.mjs'), { resultado } = require('./helpers/aula-geo-v1808.cjs');
  const ia = async () => ({ ok: true, resultado: g.limpar(resultado()), modelo: 'm', busca: true, sites: [] }), itens = j.map((f, i) => it(f, 'EUA atacam alvos militares em Cuba', i + 0.2));
  assert.equal((await m.cronAulasGeo(T0, env, { ia, noticias: { itens, eventos: [] }, mercado: null })).status, 'aula');
  assert.equal((await m.cronAulasGeo(T0 + H, env, { ia, noticias: { itens, eventos: [] }, mercado: null })).status, 'cedo');
});
