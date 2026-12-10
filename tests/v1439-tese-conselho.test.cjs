const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const T = require('../src/portfolio/teses-monitor.js');
const RC = require('../src/portfolio/risco-carteira.js');
const W = () => import('../cloudflare/diario-screeners/aurea-tese-v1439.mjs');

const AGORA = Date.parse('2026-12-10T15:00:00-03:00');
const base = { ano: 2024, roe: 0.2, margem: 0.15, dlpl: 0.4, alavancagem: 1.2, receita: 1000, lucro: 150, dy: 0.05, preco: 30, descontoGraham: -0.2, conversaoCaixa: 1.0 };
const tese = (extra = {}) => ({ id: 'ts-1', tk: 'WEGE3', empresa: 'WEG', motivo: 'Crescimento com retorno alto', vantagens: 'Escala e marca', riscos: 'Ciclo industrial', invalida: 'ROE abaixo de 12%', revisada: '2026-11-01', gatilhos: [{ m: 'roe', op: '<', v: 12, tipo: 'invalida' }], base, ...extra });
const resMonitor = () => T.avaliar(tese(), { atual: { ...base, ano: 2025, roe: 0.13, margem: 0.1 }, erro: 'aviso de dados', agora: AGORA });
const pedidoCliente = () => T.montarPedidoConselho(tese(), resMonitor(), {
  carteira: { peso: 32.5, setor: 'Indústria', pesoSetor: 40, posicoes: 6, alertas: ['WEGE3 é 32,5% da carteira (limite prudente: 25%).'], porPais: ['Brasil: 100,0%'] },
  tecnico: { preco: 41.2, fatos: ['Preço acima da média de 200 dias'] },
  macro: { itens: [{ nome: 'Dólar (R$)', valor: 5.4, variacaoPct: 0.3, data: '2026-12-10' }], agenda: ['11/12/2026: Copom'] },
});

test('v1439 pedido do cliente: tese, números da revisão e de hoje, mudanças sem avisos de dados, gatilhos em texto', async () => {
  const p = pedidoCliente();
  assert.equal(p.tese.tk, 'WEGE3');
  assert.equal(p.tese.vantagens, 'Escala e marca');
  assert.deepEqual(p.tese.gatilhos, ['Invalida se ROE abaixo de 12,0%']);
  assert.equal(p.fundamentos.base.roe, 0.2);
  assert.equal(p.fundamentos.atual.ano, 2025);
  assert.ok(p.mudancas.length >= 2 && p.mudancas.every((m) => m.tipo !== 'dados'));
  const { normalizarPedidoTeseV1439 } = await W();
  const n = normalizarPedidoTeseV1439(JSON.parse(JSON.stringify(p)));
  assert.ok(n, 'o servidor aceita o pedido montado pelo app');
  assert.equal(n.carteira.peso, 32.5);
  assert.equal(n.macro.itens[0].nome, 'Dólar (R$)');
  assert.ok(JSON.stringify(p).length < 24000);
});

test('v1439 servidor rejeita pedido sem ativo ou motivo e descarta números inválidos', async () => {
  const { normalizarPedidoTeseV1439 } = await W();
  assert.equal(normalizarPedidoTeseV1439({ tese: { motivo: 'x y z' } }), null);
  assert.equal(normalizarPedidoTeseV1439({ tese: { tk: 'WEGE3' } }), null);
  const n = normalizarPedidoTeseV1439({ tese: { tk: 'wege3', motivo: 'Motivo', gatilhos: Array(20).fill('g') }, fundamentos: { atual: { roe: 'abc', lucro: 10, x: 1 } }, macro: { itens: [{ nome: 'X', valor: 'NaN' }] } });
  assert.equal(n.tese.tk, 'WEGE3');
  assert.equal(n.tese.gatilhos.length, 6);
  assert.deepEqual(n.fundamentos.atual, { lucro: 10 });
  assert.deepEqual(n.macro.itens, []);
});

const respostaIA = () => ({
  sintese_aurea: 'O ROE caiu de 20,0% para 13,0% e a margem recuou; Graham e Munger veem a tese mais fraca, Helmer ainda vê a vantagem de escala.',
  pareceres: [
    { id: 'graham', situacao: 'enfraquece', leitura: 'O ROE caiu 7 p.p. e a margem caiu para 10,0%. Recomendo vender a posição agora. A margem de segurança encolheu.', evidencias: ['ROE 13,0%', 'P/L de 45'] },
    { id: 'helmer', situacao: 'mantem', leitura: 'A escala continua sendo o poder da empresa; a queda de margem ainda não mostra perda de poder de preço.' },
    { id: 'munger', situacao: 'enfraquece', leitura: 'A premissa de retorno alto e estável é a mais frágil: um ano ruim já derrubou o ROE.' },
    { id: 'markowitz', situacao: 'enfraquece', leitura: 'Com 32,5% da carteira, a tese pesa demais no seu resultado.' },
    { id: 'livermore', situacao: 'sem_dados', leitura: 'Sem série de preços suficiente para ler a tendência.' },
    { id: 'xpto', situacao: 'confirma', leitura: 'Especialista que não existe no Conselho.' },
  ],
  divergencias: [
    { a: 'graham', b: 'helmer', tema: 'Margem caiu: ciclo ou perda de poder?', posicao_a: 'Graham vê a margem menor como piora estrutural do retorno.', posicao_b: 'Helmer vê ciclo, porque a escala continua.', por_que: 'Leem a mesma queda com horizontes diferentes.' },
    { a: 'graham', b: 'livermore', tema: 'Inválida', posicao_a: 'Posição qualquer de Graham.', posicao_b: 'Livermore não tinha dados para opinar.' },
  ],
  contestacao_munger: { premissa_mais_fragil: 'Retorno alto permanente.', pior_cenario: 'Ciclo industrial longo com margem comprimida.' },
  o_que_acompanhar: ['ROE abaixo de 12,0% no próximo balanço'],
  perguntas_para_voce: ['A queda de margem é do ciclo ou da empresa?'],
});

test('v1439 resposta da IA: sete lentes, lacunas preenchidas, divergência só entre quem tinha dados, sem ordem de compra/venda e números conferidos', async () => {
  const { normalizarRevisaoTeseV1439, numerosDoPedidoV1439, normalizarPedidoTeseV1439 } = await W();
  const pedido = normalizarPedidoTeseV1439(JSON.parse(JSON.stringify(pedidoCliente())));
  const r = normalizarRevisaoTeseV1439(respostaIA(), numerosDoPedidoV1439(pedido));
  assert.deepEqual(r.pareceres.map((p) => p.id), ['graham', 'helmer', 'munger', 'markowitz', 'livermore', 'schwartz', 'dalio']);
  assert.equal(r.pareceres.find((p) => p.id === 'schwartz').situacao, 'sem_dados');
  assert.equal(r.divergencias.length, 1);
  assert.equal(r.divergencias[0].b, 'helmer');
  const g = r.pareceres[0];
  assert.doesNotMatch(g.leitura, /vender/i);
  assert.match(g.leitura, /7 p\.p\./);
  assert.match(g.leitura, /10,0%/);
  assert.match(g.evidencias[1], /nº não conferido/);
  assert.match(r.pareceres.find((p) => p.id === 'markowitz').leitura, /32,5%/);
  assert.equal(normalizarRevisaoTeseV1439({ ...respostaIA(), pareceres: respostaIA().pareceres.slice(0, 1) }, []), null, 'menos de duas lentes com dados não vale');
});

test('v1439 semOrdem mantém "vendas" e "venda de ativos", retira ordens', async () => {
  const { semOrdemV1439 } = await W();
  assert.equal(semOrdemV1439('As vendas cresceram 10%. A venda de ativos reduziu a dívida.'), 'As vendas cresceram 10%. A venda de ativos reduziu a dívida.');
  assert.equal(semOrdemV1439('A tese enfraqueceu. Reduza a posição. Compre mais na queda.'), 'A tese enfraqueceu.');
});

function req(body, { origin = 'https://meudiariotrade.github.io' } = {}) {
  return new Request('https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/aurea-tese', {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', Authorization: 'Bearer x' }, body: JSON.stringify(body),
  });
}
test('v1439 rota: login, origem, limite diário, IA e reserva só com os dados', async () => {
  const { revisarTeseV1439 } = await W();
  const corpo = JSON.parse(JSON.stringify(pedidoCliente()));
  const auth = async () => 'user-1';
  assert.equal((await revisarTeseV1439(req(corpo, { origin: 'https://evil.example' }), {}, { auth })).status, 403);
  assert.equal((await revisarTeseV1439(req(corpo), {}, { auth: async () => null })).status, 401);
  assert.equal((await revisarTeseV1439(req({ tese: { tk: 'WEGE3' } }), {}, { auth })).status, 400);

  let prompt = '';
  const ok = await revisarTeseV1439(req(corpo), {}, { auth, generate: async (env, p) => { prompt = p; return { model: 'mock', text: JSON.stringify({ resultado: respostaIA() }) }; } });
  const j = await ok.json();
  assert.equal(ok.status, 200);
  assert.equal(j.fallback_deterministico, false);
  assert.equal(j.resultado.pareceres.length, 7);
  assert.match(prompt, /NUNCA recomende comprar, vender/);
  assert.match(prompt, /markowitz \(Markowitz · Carteira\)/);

  const fb = await (await revisarTeseV1439(req(corpo), {}, { auth, generate: async () => ({ error: 'off' }) })).json();
  assert.equal(fb.fallback_deterministico, true);
  const p = Object.fromEntries(fb.resultado.pareceres.map((x) => [x.id, x.situacao]));
  assert.equal(p.graham, 'enfraquece');
  assert.equal(p.markowitz, 'enfraquece');
  assert.equal(p.helmer, 'sem_dados');
  for (const x of fb.resultado.pareceres) assert.doesNotMatch(x.leitura, /\b(compre|venda a)\b/i);

  const kv = new Map();
  const env = { SCREENER_CACHE: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => kv.set(k, v) } };
  for (let i = 0; i < 20; i++) await revisarTeseV1439(req(corpo), env, { auth, generate: async () => null });
  assert.equal((await revisarTeseV1439(req(corpo), env, { auth, generate: async () => null })).status, 429);
});

test('v1439 app guarda a revisão compacta na tese e a edição não apaga a revisão', async () => {
  const c = T.compactarRevisao({ ok: true, modelo: 'mock', fallback_deterministico: false, resultado: { ...respostaIA(), pareceres: respostaIA().pareceres.slice(0, 5), rotulo: 'INTERPRETAÇÃO DA IA' } }, AGORA);
  assert.equal(c.ia, true);
  assert.equal(c.pareceres.length, 5, 'lente desconhecida fica de fora');
  assert.equal(c.divergencias.length, 2);
  assert.equal(c.munger.premissa, 'Retorno alto permanente.');
  assert.equal(T.compactarRevisao({ ok: true }), null);
  const ed = T.montarTese({ motivo: 'novo' }, { ...tese(), conselho: c }, AGORA);
  assert.equal(ed.conselho, c);
});

test('v1439 contexto da carteira para Markowitz e Dalio vem do motor de risco, sem buscar nada', () => {
  const pos = [{ tk: 'WEGE3', cl: 'acao', mk: 'BR', v: 60000, setor: 'Indústria' }, { tk: 'ITUB4', cl: 'acao', mk: 'BR', v: 30000, setor: 'Bancos' }, { tk: 'AAPL', cl: 'acao_ext', mk: 'US', v: 10000, setor: 'Tecnologia' }];
  globalThis.DiarioRiscoCarteira = { posAtual: () => pos, exposicao: RC.exposicao, ultimo: () => null };
  try {
    const c = T.contextoCarteira('WEGE3');
    assert.equal(c.peso, 60);
    assert.equal(c.pesoSetor, 60);
    assert.equal(c.posicoes, 3);
    assert.ok(c.alertas.some((a) => /WEGE3 é 60%/.test(a)));
    assert.ok(c.porPais.some((x) => /EUA: 10,0%/.test(x)));
    assert.match(c.fonte, /ainda não calculado/);
    const fora = T.contextoCarteira('VALE3');
    assert.equal(fora.peso, 0);
    assert.match(fora.alertas[0], /VALE3 não está na carteira/);
  } finally { delete globalThis.DiarioRiscoCarteira; }
  assert.equal(T.contextoCarteira('WEGE3'), null);
});

test('v1439 regressão: rota publicada no Worker do Conselho', () => {
  const idx = fs.readFileSync(path.join(__dirname, '../cloudflare/diario-screeners/index.mjs'), 'utf8');
  assert.match(idx, /import \{revisarTeseV1439\} from '\.\/aurea-tese-v1439\.mjs'/);
  assert.match(idx, /url\.pathname==='\/v1\/aurea-tese'\)return revisarTeseV1439/);
});
