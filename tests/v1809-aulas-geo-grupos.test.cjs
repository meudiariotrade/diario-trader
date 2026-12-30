'use strict';
/* v1809 — O agrupador de notícias deixava um fato por manchete (1 jornal cada) e nenhuma aula saía. As manchetes de
 * geopolítica das últimas 24 h passam a ser juntadas pelo lugar; notícia de empresa e assunto já com aula ficam fora. */
const test = require('node:test'), assert = require('node:assert/strict');
const N = () => import('../cloudflare/diario-noticias/aulas-geo-v1806.mjs'), { d1 } = require('./helpers/aula-geo-v1808.cjs');
const H = 36e5, T0 = Date.parse('2026-12-31T15:14:00Z');
const it = (fonte, t, h, x = {}) => ({ t, l: 'https://j.example/' + encodeURIComponent(fonte + t), fonte, d: new Date(T0 - h * H).toISOString(), tema: 'geopolitica', ...x });
const itens = [
  it('Reuters', 'Rússia lança ataque de mísseis contra Kiev antes da trégua', 1), it('BBC', 'Russian missile attack hits Kyiv buildings', 2, { tOrig: 'Russian missile attack hits Kyiv' }),
  it('Investing.com', 'Kiev e Moscou trocam prisioneiros enquanto a Rússia bombardeia a Ucrânia', 3), it('X · @FirstSquawk', 'Kremlin: objetivo não é cessar-fogo curto, mas acordo amplo', 4),
  it('X · @FirstSquawk', 'Ucrânia diz que ataque russo atingiu rede elétrica', 5), it('Poder360 Economia', 'Trump diz que Rússia e Ucrânia trocarão prisioneiros', 6, { tema: 'mercado' }),
  it('Seeking Alpha', 'Fundos de ETF de Mercados Emergentes, exceto China, declara distribuição', 1, { tema: 'geopolitica' }), it('Valor', 'China compra participação em mina na Tanzânia', 1),
  it('CNBC', 'Rússia ataca Kiev', 30), it('Valor Econômico', 'EUA atacam Havana de novo', 1), it('CBS', 'US strikes Havana again', 1),
];
test('manchetes do mesmo lugar viram um fato com os jornais de cada uma', async () => {
  const m = await N(), g = m.agruparGeo(itens, T0), ru = g.find((e) => e.id === 'grp-russia-20261231'), ua = g.find((e) => e.id === 'grp-ucrania-20261231');
  assert.ok(ru && ua); assert.equal(m.jornais(ru), 4, 'Reuters, BBC, Investing.com e X; a troca de presos sem ato não conta; de 30 h atrás não entra');
  assert.deepEqual(ru.lugares, ['russia']); assert.equal(ru.titulo, 'Rússia lança ataque de mísseis contra Kiev antes da trégua', 'título é a manchete mais nova');
  assert.ok(!g.some((e) => e.lugares.includes('china')), 'notícia de fundo e de empresa não viram fato de geopolítica');
  assert.ok(m.candidatos(g, [], [], T0).some((e) => e.id === 'grp-russia-20261231'));
  const cuba = g.find((e) => e.id === 'grp-cuba-20261231'); assert.ok(cuba);
  assert.equal(m.candidatos([cuba], [{ id: 'x', em: T0 - 20 * H, evento_id: 'semente-cuba', evento_titulo: 'EUA bombardeiam Havana', titulo: 'x', lugares: 'cuba' }], [], T0).length, 0, 'Cuba já tem aula de ontem');
  assert.equal(m.candidatos([{ ...ru, lugares: ['ira'] }], [{ id: 'y', em: T0 - 0.5 * H, evento_id: 'semente-ira', evento_titulo: 'Israel e Irã', titulo: 'y', lugares: 'ira,israel' }], [], T0).length, 0, 'Irã já coberto pela aula de Israel e Irã feita depois dessas notícias');
});
test('cron usa os fatos juntados; diagnóstico mostra quantos grupos há', async () => {
  const m = await N(), db = d1(), env = { HISTORICO: db }; let pedido = null;
  const r = await m.cronAulasGeo(T0, env, { ia: async (p) => { pedido = p; return { ok: false, motivo: 'teste' }; }, noticias: { itens, eventos: [{ id: 'solto', titulo: 'Kremlin fala', fontes: [{ nome: 'X' }], primeiraPublicacao: new Date(T0 - H).toISOString(), ultimaAtualizacao: new Date(T0 - H).toISOString() }] } });
  assert.equal(r.status, 'ia_falhou'); assert.match(r.evento, /^grp-(russia|ucrania)-20261231$/); assert.ok(pedido.manchetes.length >= 4, 'a IA recebe as manchetes de todos os jornais');
  const o = await m.diagnostico(env, { noticias: { itens, eventos: [] } }, T0); assert.ok(o.grupos >= 3); assert.equal(o.versao, 1810);
});
