// v1658 — Fase 2: fronteiras técnicas da Financial Academy (núcleo, catálogo e ponte somente leitura).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const F = require('./helpers/estudos-fonte-v1658.cjs');

function carregar(extra = {}) {
  const ctx = { console, JSON, Object, Array, String, Number, Set, Map, Promise, Error, ...extra };
  ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
  for (const f of ['src/academia/academia-core.js', 'src/academia/academia-catalogo.js', 'src/academia/academia-ponte.js']) vm.runInContext(F.ler(f), ctx);
  return ctx;
}

test('catálogo: 4 academias com o nome Financial Academy e as 20 disciplinas pedidas, ids únicos', () => {
  const A = carregar().DiarioAcademia;
  assert.deepEqual([...A.listarAcademias().map((a) => a.id + ':' + a.nome)], ['idiomas:Language Academy', 'fin:Financial Academy', 'geral:General Academy', 'lab:Research Lab']);
  const fin = A.listarDisciplinas('fin');
  assert.equal(fin.length, 22, '20 pedidas + CNPI-T + Commodities');
  assert.equal(new Set(A.listarDisciplinas().map((d) => d.id)).size, A.listarDisciplinas().length);
  assert.ok(fin.every((d) => /^fin\.[a-z0-9-]+$/.test(d.id)));
});

test('nada é substituído: cada disciplina ativa ou parcial aponta para uma vista que já existe em Estudos', () => {
  const A = carregar().DiarioAcademia;
  const fontes = ['src/domains/layers/02-carteira-e-terminal.js', 'src/domains/core/09-operacoes-e-estudos.js', 'src/domains/core/14-estudos-e-geracao.js', 'src/domains/core/15-jornal-e-agenda.js', 'src/studies/central-aprendizado.js', 'src/studies/central-pratica.js', 'src/studies/eco-core.js'].map(F.ler).join('\n');
  for (const d of A.listarDisciplinas().filter((x) => x.status !== 'planejada')) {
    assert.ok(d.provedor && d.provedor.vista, d.id + ' sem vista');
    assert.match(fontes, new RegExp('["\']' + d.provedor.vista + '["\']'), d.id + ': a vista "' + d.provedor.vista + '" não existe no código atual');
  }
  assert.equal(A.disciplina('idiomas.ingles').provedor.progresso, 'S.ax.en', 'o Inglês continua no mesmo lugar');
});

test('academia nova entra sem alterar as outras; registros são imutáveis; ids inválidos são recusados', () => {
  const A = carregar().DiarioAcademia;
  const antes = JSON.stringify(A.listarDisciplinas());
  A.registrarAcademia({ id: 'tec', nome: 'Tecnologia', ordem: 9 });
  A.registrarDisciplina({ id: 'tec.python', nome: 'Python', status: 'planejada' });
  assert.equal(JSON.stringify(A.listarDisciplinas().filter((d) => d.academia !== 'tec')), antes);
  assert.throws(() => A.registrarDisciplina({ id: 'fin.valuation', nome: 'x', status: 'planejada' }), /já registrada/);
  assert.throws(() => A.registrarDisciplina({ id: 'Fin Valuation', status: 'planejada' }), /inválido/);
  assert.throws(() => A.registrarDisciplina({ id: 'xyz.algo', status: 'planejada' }), /inexistente/);
  assert.throws(() => A.registrarDisciplina({ id: 'tec.ativa', status: 'ativa' }), /sem provedor/);
  const d = A.disciplina('fin.valuation');
  assert.throws(() => { 'use strict'; d.nome = 'outro'; });
});

test('dados do aluno ficam por dono e por academia (contas diferentes nunca compartilham chave)', () => {
  const A = carregar().DiarioAcademia;
  assert.equal(A.chave('u1', 'fin', 'progresso'), 'academia:v1:u1:fin:progresso');
  assert.notEqual(A.chave('u1', 'fin', 'progresso'), A.chave('u2', 'fin', 'progresso'));
  assert.throws(() => A.chave('', 'fin', 'progresso'), /dono obrigatório/);
  assert.throws(() => A.chave('u1', 'naoexiste', 'progresso'), /inexistente/);
});

test('ponte somente leitura: devolve cópias, bloqueia escrita no Cérebro e não grava na carteira', async () => {
  const pos = [{ tk: 'PETR4', cl: 'acao', setor: 'Petróleo', peso: 0.4, q: 100, pm: 30, v: 3800 }];
  const chamadasCerebro = [];
  const ctx = carregar({ pfCalc: () => ({ pos }), DiarioCerebroIA: { api: async (p) => { chamadasCerebro.push(p.acao); return { trechos: [{ t: 'x' }] }; } } });
  const P = ctx.DiarioAcademiaPonte.criar(ctx);
  assert.equal(P.somenteLeitura, true);
  const comp = await P.carteiraComposicao();
  assert.deepEqual(JSON.parse(JSON.stringify(comp)), [{ tk: 'PETR4', cl: 'acao', setor: 'Petróleo', peso: 0.4 }], 'sem quantidade, preço médio nem valor');
  assert.throws(() => { 'use strict'; comp[0].peso = 1; }, 'cópia congelada');
  assert.equal(pos[0].peso, 0.4);
  assert.ok(await P.cerebro({ acao: 'buscar', consulta: 'wacc' }));
  for (const acao of ['indexar', 'remover', 'remover_trecho', 'gerar']) await assert.rejects(P.cerebro({ acao }), /não permitida/);
  assert.deepEqual(chamadasCerebro, ['buscar']);
  const nomes = Object.keys(P).join(' ');
  assert.doesNotMatch(nomes, /salvar|gravar|registrar|criar|apagar|remover|enviar|ordem/i);
});

test('v1659: o app carrega um pacote só da Academia (núcleo, catálogo e tela), sem a ponte', () => {
  // Fase 3: a tela própria entra no app num pacote separado; a ponte de leitura continua fora até ser usada.
  const cfg = JSON.parse(F.ler('release.config.json'));
  assert.deepEqual(cfg.sources['src/academia/academia-app.js'], ['src/academia/academia-core.js', 'src/academia/academia-catalogo.js', 'src/academia/academia-tela.js']);
  assert.equal(cfg.bundles['financial-academy-v1659.js'], 'src/academia/academia-app.js');
  assert.match(F.ler('src/index.html'), /<script defer src="financial-academy-v1659\.js\?v=__APP_VERSION__"><\/script>/);
  assert.match(F.ler('src/service-worker.js'), /"financial-academy-v1659\.js"/);
  assert.doesNotMatch(F.ler('src/index.html'), /academia-(core|catalogo|ponte)/);
});
