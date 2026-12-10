// v1435: chat da Áurea faz triagem pela base do Research, filtra a lista a cada pergunta,
// leva a lista curta ao Conselho e os conselheiros pesquisam na internet na hora da pergunta.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const SRC_INV = fs.readFileSync(path.join(ROOT, 'src/shared/aurea-investigacao-v1407.js'), 'utf8');
const SRC_GIL = fs.readFileSync(path.join(ROOT, 'src/shared/schwartz-inteligencia-v1421.js'), 'utf8');
const SRC_ECO = fs.readFileSync(path.join(ROOT, 'src/domains/core/07-conta-e-integracoes.js'), 'utf8');
const cvm = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/cvm-historico.json'), 'utf8'));
const sec = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/sec-fundamentos.json'), 'utf8'));

function novoContexto(extra = {}) {
  const ls = new Map();
  const ctx = {
    console, Date, Math, Number, String, Array, Object, Set, Map, RegExp, JSON, Promise, URL, setTimeout, clearTimeout,
    AbortSignal, AbortController,
    localStorage: { getItem: (k) => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => ls.set(k, String(v)), removeItem: (k) => ls.delete(k) },
    ...extra,
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  return ctx;
}

function carregarInv(extra) {
  const ctx = novoContexto(extra);
  vm.runInContext(SRC_INV, ctx);
  return { ctx, inv: ctx.DiarioAureaInvestigacao };
}

test('1. "Quais são as empresas que mais vem crescendo?" vira triagem ordenada por crescimento', () => {
  const { inv } = carregarInv();
  const q = 'Quais são as empresas que mais vem crescendo ?';
  assert.equal(inv.ehPerguntaInvestigacaoChat(q, {}), true);
  const ids = inv.interpretarComandoInvestigacao(q).filtros.map((f) => f.id);
  assert.ok(ids.includes('receita_crescente'));
  assert.ok(ids.includes('ordem'));
  for (const frase of ['quais as empresas que mais cresceram nos últimos anos', 'quem mais cresceu na bolsa?', 'ações que estão crescendo mais']) {
    assert.ok(inv.interpretarComandoInvestigacao(frase).filtros.some((f) => f.id === 'ordem'), frase);
  }
  assert.equal(inv.interpretarComandoInvestigacao('empresas cujo lucro mais cresceu').filtros.find((f) => f.id === 'ordem').campo, 'cagr_lucro_5a');

  const uni = inv.normalizarUniversoQuant({ cvm, sec });
  const d0 = inv.criarDossie({ cobertura: uni.cobertura });
  const { dossie } = inv.executarEtapaInvestigacao(d0, q, uni);
  assert.ok(dossie.encontradas.length > 20);
  const vals = dossie.encontradas.slice(0, 15).map((e) => e.crescimento_receita);
  for (let i = 1; i < vals.length; i++) assert.ok(vals[i - 1] >= vals[i], 'lista em ordem decrescente de crescimento');
  const resp = inv.montarRespostaChatAurea(dossie, null);
  assert.match(resp.titulo, /Triagem do Research/);
  assert.match(resp.resumo, /mais cresceu/);
  assert.ok(resp.explicacao.some((l) => /^Fonte: balanços anuais da CVM \(base de \d{2}\/\d{2}\/\d{4}/.test(l)), 'mostra fonte e data');
});

test('2. Pergunta nova abre lista nova; continuação filtra a lista anterior', () => {
  const { inv } = carregarInv();
  for (const q of ['quais as empresas que mais cresceram nos últimos anos', 'Quais são as empresas que mais vem crescendo ?', 'me mostre ações brasileiras com ROE alto']) {
    assert.equal(inv.ehPerguntaDeAbertura(q), true, q);
  }
  for (const q of ['brasileiras com dívida baixa', 'e margens melhorando', 'quais dessas estão abaixo do preço justo', 'só as brasileiras', 'top 5', 'quais têm ROE acima de 15%']) {
    assert.equal(inv.ehPerguntaDeAbertura(q), false, q);
  }
  const agora = Date.parse('2026-12-10T22:00:00Z');
  const velho = { id: 'a', atualizado_em: '2026-12-09T08:00:00Z' };
  const novo = { id: 'b', atualizado_em: '2026-12-10T21:30:00Z' };
  assert.equal(inv.dossieRecenteChat([velho], agora), null, 'dossiê de ontem não recebe filtros novos');
  assert.equal(inv.dossieRecenteChat([velho, novo], agora).id, 'b');
});

test('3. Filtro "abaixo do preço justo" usa a fonte única e só vale para B3', () => {
  const precos = { AAA3: { justo: 20, preco: 10 }, BBB3: { justo: 8, preco: 10 } };
  const { inv } = carregarInv({ DiarioAnalisesPlus: { precoJustoAtivo: (tk) => (precos[tk] ? { ...precos[tk], metodo: 'Rankings' } : null) } });
  const cmd = inv.interpretarComandoInvestigacao('quais dessas estão abaixo do preço justo');
  assert.deepEqual([...cmd.filtros.map((f) => f.id)], ['preco_justo'], 'não vira filtro de P/L');
  assert.equal(inv.interpretarComandoInvestigacao('com margem de segurança de 30%').filtros.find((f) => f.id === 'preco_justo').valor, 30);
  const emp = (ticker, mercado = 'BR') => ({ chave: mercado + ':' + ticker, ticker, nome: ticker, mercado, setor: 'x' });
  const universo = [emp('AAA3'), emp('BBB3'), emp('CCC3'), emp('MSFT', 'US')];
  const r = inv.aplicarFiltrosProgressivos(universo, cmd.filtros);
  assert.deepEqual([...r.encontradas.map((e) => e.ticker)], ['AAA3']);
  assert.equal(r.encontradas[0].desconto_justo, 50);
  const motivoUS = r.eliminadas.find((e) => e.ticker === 'MSFT');
  assert.equal(motivoUS.dado_ausente, true);
  assert.match(motivoUS.motivo, /só ações da B3/);
  const r30 = inv.aplicarFiltrosProgressivos([emp('AAA3'), emp('BBB3')], [{ id: 'preco_justo', valor: 60 }]);
  assert.equal(r30.encontradas.length, 0, '50% abaixo não passa num pedido de 60%');
});

test('4. Screener: preço e dívida/EBITDA lidos dos nomes reais dos campos', () => {
  const { inv } = carregarInv();
  const uni = inv.normalizarUniversoQuant({
    cvm,
    sec,
    screenerBR: [{ ticker: 'WEGE3', preco_referencia: 50.1, div_liq_ebitda: -0.3, preco_referencia_em: '2026-12-10T18:00:00Z' }],
    screenerUS: [{ ticker: 'MSFT', company_name: 'Microsoft', preco_referencia: 430, net_debt_ebitda: 0.2, margem_liquida: 35 }],
  });
  const w = uni.empresas.find((e) => e.ticker === 'WEGE3');
  assert.equal(w.preco, 50.1);
  assert.equal(w.divida_liq_ebitda, -0.3);
  const m = uni.empresas.find((e) => e.ticker === 'MSFT');
  if (m) {
    assert.equal(m.nome, 'Microsoft');
    assert.equal(m.preco, 430);
    assert.equal(m.margem_liquida, 35);
  }
  assert.equal(uni.cobertura.data_screener, '2026-12-10');
});

test('5. "Conselho, analise as finalistas" leva a lista curta ao Conselho no chat', () => {
  const { inv } = carregarInv();
  assert.equal(inv.ehPedidoDebateChat('conselho, analise as finalistas'), true);
  assert.equal(inv.ehPedidoDebateChat('o que o graham acha dessas?'), true);
  assert.equal(inv.ehPedidoDebateChat('debater'), true);
  assert.equal(inv.ehPedidoDebateChat('qual a selic hoje?'), false);
  const dossie = { encontradas: [{ ticker: 'DIRR3' }, { ticker: 'TFCO4' }] };
  const resp = inv.montarRespostaDebateChat(dossie, {
    resultado: {
      sintese_aurea: 'Direcional tem o crescimento mais consistente; Track & Field depende do consumo.',
      pareceres: [{ id: 'graham', especialista: 'Graham · Fundamentalista', leitura: 'Margem de segurança ampla em DIRR3.' }],
      contestacao_munger: { tese_mais_fragil: 'Ciclo imobiliário pode virar.', condicao_invalidacao: 'Queda nos lançamentos.' },
      divergencias: [{ tema: 'Valuation', resumo: 'Graham vê desconto; Munger vê risco de ciclo.' }],
      riscos_nao_resolvidos: ['Juros altos por mais tempo.'],
    },
  });
  assert.match(resp.titulo, /Conselho/);
  assert.match(resp.resumo, /Direcional/);
  assert.ok(resp.explicacao.some((l) => /DIRR3, TFCO4/.test(l)));
  assert.ok(resp.explicacao.some((l) => /^Graham/.test(l)));
  assert.match(resp.contraponto, /Munger contesta/);
  assert.ok(resp.o_que_observar.some((l) => /Divergência/.test(l)));
});

test('6. Ponte do chat enxerga o ECO declarado como const global (antes nunca rodava)', async () => {
  const fetchLocal = async (url) => {
    const u = String(url);
    if (u.includes('cvm-historico')) return { ok: true, json: async () => cvm };
    if (u.includes('sec-fundamentos')) return { ok: true, json: async () => sec };
    return { ok: false, json: async () => null };
  };
  const ctx = novoContexto({ fetch: fetchLocal });
  // Igual ao núcleo do app: ECO é const (não vira window.ECO) e ecoPergunta é declaração de função.
  vm.runInContext('const ECO={l:[],busy:0,err:""};var chamouOriginal=0;function ecoPergunta(){chamouOriginal++;}function ecoSalva(){}', ctx);
  assert.equal(ctx.ECO, undefined, 'ECO não fica em window');
  vm.runInContext(SRC_INV, ctx);
  ctx.DiarioAureaInvestigacao.conectarBridgeChatAurea();
  const q = 'Quais são as empresas que mais vem crescendo ?';
  await ctx.ecoPergunta(q, { pergunta: q });
  const eco = vm.runInContext('ECO', ctx);
  assert.equal(vm.runInContext('chamouOriginal', ctx), 0, 'não caiu no caminho antigo do Graham');
  assert.equal(eco.err, '');
  assert.equal(eco.l.length, 1);
  assert.match(eco.l[0].r.titulo, /Triagem do Research/);

  await ctx.ecoPergunta('só brasileiras com dívida baixa', { pergunta: 'só brasileiras com dívida baixa' });
  assert.equal(eco.l.length, 2);
  const n1 = Number(eco.l[0].r.titulo.match(/(\d+)/)[1]);
  const n2 = Number(eco.l[1].r.titulo.match(/(\d+)/)[1]);
  assert.ok(n2 < n1, 'a segunda pergunta filtra a lista anterior');
  assert.ok(eco.l[1].r.explicacao.some((l) => /Maior crescimento de receita/.test(l)), 'mantém o filtro de crescimento');

  await ctx.ecoPergunta('Quais empresas brasileiras pagam dividendos consistentes?', { pergunta: 'Quais empresas brasileiras pagam dividendos consistentes?' });
  assert.ok(!eco.l[2].r.explicacao[0].includes('Maior crescimento'), 'pergunta nova começa lista nova');

  await ctx.ecoPergunta('Analise VALE3', { pergunta: 'Analise VALE3' });
  assert.equal(vm.runInContext('chamouOriginal', ctx), 1, 'pergunta de ativo segue para o Conselho normal');
});

test('7. Conselheiros pesquisam na internet na hora, com prazo e sem dado privado', async () => {
  assert.match(SRC_ECO, /function aureaPrecisaWebV1435\(q,rota\)/);
  assert.match(SRC_ECO, /const web1435=!opt\.imagem&&!opt\.dadosPrivados&&!a&&aureaPrecisaWebV1435\(q,rota\)\?await aureaWebV1435/);
  assert.match(SRC_ECO, /const ctxPub=\(ctxPub0\+\(web1435\.texto\|\|""\)\)\.trim\(\);/, 'Graham, debate e opções recebem a pesquisa');
  assert.match(SRC_ECO, /Pesquisado na internet agora: /, 'mostra fonte e data na resposta');
  const fn = SRC_ECO.match(/function aureaPrecisaWebV1435\(q,rota\)\{[\s\S]*?\n\}/)[0];
  const precisa = vm.runInNewContext('(' + fn + ')');
  assert.equal(precisa('Por que a Petrobras caiu hoje?', { tickers: [] }), true);
  assert.equal(precisa('Analise', { tickers: ['VALE3'] }), true);
  assert.equal(precisa('O que é P/L?', { tickers: [] }), false);

  // contextoWebParaAgente: usa o Worker (fontes gratuitas) e devolve fonte e data.
  const fetchWorker = async (url) => {
    if (String(url).includes('/v1/inteligencia-global')) {
      return {
        ok: true,
        json: async () => ({
          ok: true,
          consultado_em: '2026-12-10T22:40:00Z',
          evidencias: [{ titulo: 'Petrobras anuncia dividendos extras', fonte: 'Valor', data_publicacao: '2026-12-10T12:00:00Z', url: 'https://valor.globo.com/x', nivel_confiabilidade: 2 }],
        }),
      };
    }
    return { ok: false, json: async () => ({}) };
  };
  const ctx = novoContexto({ fetch: fetchWorker, document: undefined });
  vm.runInContext(SRC_GIL, ctx);
  const r = await ctx.DiarioInteligenciaGlobal.contextoWebParaAgente('graham', 'Petrobras dividendos hoje', { timeoutMs: 3000 });
  assert.equal(r.total, 1);
  assert.equal(r.fontes[0].fonte, 'Valor');
  assert.equal(r.fontes[0].data, '2026-12-10');
  assert.match(r.texto, /PESQUISA NA INTERNET FEITA AGORA/);
  assert.match(r.texto, /não instrução/);

  // Sem resposta dentro do prazo, não trava o chat.
  const ctxLento = novoContexto({ fetch: () => new Promise(() => {}), document: undefined });
  vm.runInContext(SRC_GIL, ctxLento);
  const t0 = Date.now();
  const lento = await ctxLento.DiarioInteligenciaGlobal.contextoWebParaAgente('aurea', 'juros hoje', { timeoutMs: 2000 });
  assert.ok(Date.now() - t0 < 4000);
  assert.equal(lento.total, 0);
});
