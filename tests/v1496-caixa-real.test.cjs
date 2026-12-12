// v1496 · Caixa real normalizado, cenários com TIR real e debate da tese (Graham × Munger, Áurea juíza) na ficha.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const R = path.join(__dirname, '..');
const ler = (p) => fs.readFileSync(path.join(R, p), 'utf8');
const C = require('../src/shared/caixa-real-v1496.js');
const W = () => import('../cloudflare/diario-screeners/caixa-debate-v1496.mjs');

/* Ponte da MOVI3 (4T25–3T26, R$ milhões) como na imagem do debate. */
const MOVI = { fco: { valor: -2130 }, capexFora: { valor: -291 }, swaps: { valor: -318 }, compraVenda: { valor: 5578 }, deprec: { valor: -2670 }, repor: { valor: -1128 }, giroDev: { valor: 996 }, giroIpca: { valor: -90 }, jurosIpca: { valor: 753 } };

test('v1496 ponte MOVI3: −53 sem crescimento e 700 de caixa real, linha a linha', () => {
  const p = C.calcularPonte(C.combinar({ valores: {} }, MOVI));
  assert.equal(p.semCrescimento, -53);
  assert.equal(p.real, 700);
  assert.equal(p.normalizado, 700, 'sem PDD, créditos e outros o normalizado é o real');
  assert.deepEqual(p.vazias, ['pdd', 'creditos', 'outros'], 'as linhas que ninguém preencheu aparecem como pendentes');
  // Juíza do debate: ~175 de PDD + créditos + outros derrubam o caixa normalizado.
  const n = C.calcularPonte(C.combinar({ valores: {} }, { ...MOVI, pdd: { valor: 145 }, creditos: { valor: 30 } }));
  assert.equal(n.normalizado, 525, 'PDD e créditos digitados sem sinal entram sempre como redução');
});

test('v1496 sinais: linhas de desconto sempre reduzem, as de sinal livre ficam como você digitou', () => {
  assert.equal(C.sinalizar('capexFora', 291), -291);
  assert.equal(C.sinalizar('capexFora', -291), -291);
  assert.equal(C.sinalizar('jurosIpca', -753), 753);
  assert.equal(C.sinalizar('compraVenda', -400), -400);
  assert.equal(C.sinalizar('giroDev', 996), 996);
  assert.equal(C.numBR('1.234,5'), 1234.5);
  assert.equal(C.numBR('−90'), -90);
  assert.equal(C.numBR('5,5'), 5.5);
  assert.equal(C.numBR('2.130.000'), 2130000);
  assert.equal(C.numBR('-1.100'), -1100, 'ponto com três dígitos é milhar');
  assert.equal(C.numBR('7.5'), 7.5);
  assert.equal(C.numBR('abc'), null);
});

test('v1496 ponte automática: só o que o balanço anual permite, o resto fica para você', () => {
  const anos = {
    2024: { fco: 1e9, da: 2e9, imob: 10e9, div: 20e9, cx: 4e9, receb: 2e9, forn: 1e9 },
    2025: { fco: 1.39e9, da: 2.43e9, imob: 12e9, div: 21.9e9, cx: 4.1e9, vgiro: -1e9, capex: 3e8, receb: 2.2e9, forn: 1.1e9, acoes: 339155766 },
  };
  const a = C.autoPonte(anos, 4);
  assert.equal(a.exercicio, 2025);
  const V = a.valores;
  assert.deepEqual([V.fco.valor, V.fco.fonte], [1390, 'dado']);
  assert.deepEqual([V.deprec.valor, V.deprec.fonte], [-2430, 'dado']);
  assert.equal(V.repor.fonte, 'calculado');
  assert.equal(Math.round(V.repor.valor), -440, 'imobilizado médio 11 bi × 4%');
  assert.equal(V.giroDev.valor, 1000, 'variação do giro no FCO volta com sinal trocado');
  assert.equal(Math.round(V.giroIpca.valor), -42, 'giro médio 1,05 bi (receber − fornecedores) × 4%');
  assert.equal(Math.round(V.jurosIpca.valor), 676, 'dívida líquida média 16,9 bi × 4%');
  for (const k of ['capexFora', 'swaps', 'compraVenda', 'pdd', 'creditos', 'outros']) assert.deepEqual([V[k].valor, V[k].fonte], [null, 'voce'], k);
  assert.match(V.capexFora.nota, /R\$ 300 mi/, 'o capex do DFC aparece como referência, sem ser lançado');
  assert.equal(a.ref.acoes, 339155766);
  // Sem IPCA nada é calculado com IPCA.
  const s = C.autoPonte(anos, null).valores;
  assert.equal(s.repor.valor, null);
  assert.equal(s.jurosIpca.valor, null);
  // Suas edições ganham do automático e o valor do balanço continua guardado para voltar.
  const V2 = C.combinar(a, { deprec: { valor: -2670, fonte: 'voce' } });
  assert.deepEqual([V2.deprec.valor, V2.deprec.fonte, V2.deprec.auto], [-2670, 'voce', -2430]);
});

test('v1496 TIR real: perpetuidade sem choque é geração ÷ valor de mercado; choque cedo derruba a TIR', () => {
  assert.equal(C.tir(C.fluxo({ geracao: 700 }, 2026), 2332), 30.02);
  const comChoque = C.tir(C.fluxo({ geracao: 700, choques: '2027: -1.100; 2028: -1.100' }, 2026), 2332);
  assert.ok(comChoque < 30 && comChoque > 10, String(comChoque));
  assert.equal(C.tir(C.fluxo({ geracao: -10 }, 2026), 2332), null, 'geração negativa não tem TIR');
  assert.deepEqual(C.lerChoques('2027: -1.100; 2031=665'), [{ ano: 2027, valor: -1100 }, { ano: 2031, valor: 665 }]);
});

test('v1496 cenários: TIR esperada do fluxo ponderado, preço justo e margem, prêmio sobre a NTN-B', () => {
  const cenarios = [
    { nome: 'Otimista', geracao: 951, prob: 15, choques: '2027: -1.200' },
    { nome: 'Base', geracao: 756, prob: 50, choques: '2027: -800; 2028: -800' },
    { nome: 'Pessimista transitório', geracao: 665, prob: 20, choques: '2027: -1.100; 2028: -1.100' },
    { nome: 'Pessimista estrutural', geracao: 400, prob: 15 },
  ];
  const r = C.resultado({ cenarios, par: { preco: 5.5, acoes: 424e6, ntnb: 7.5, tirExigida: 16.5, margem: 2 }, anoBase: 2026 });
  assert.equal(r.valorMercado, 2332);
  assert.equal(r.geracaoMedia, 713.65, 'mesma média ponderada da imagem (714)');
  assert.equal(r.somaProb, 100);
  assert.ok(r.tirEsperada > 0);
  const mediaTirs = r.cenarios.reduce((s, c, i) => s + c.tir * cenarios[i].prob, 0) / 100;
  assert.notEqual(r.tirEsperada, Math.round(mediaTirs * 100) / 100, 'TIR esperada não é a média simples das TIRs');
  assert.equal(r.premioNtnb, Math.round((r.tirEsperada - 7.5) * 100) / 100);
  assert.ok(r.justoMargem.preco < r.justo.preco, 'com margem o preço justo cai');
  // Na própria TIR esperada, o valor justo é o valor de mercado.
  const pd = C.ponderado(cenarios, 2026);
  assert.ok(Math.abs(C.precoJusto(pd, r.tirEsperada, 424e6).valor - 2332) < 3);
  // Sem TIR exigida não há preço justo inventado.
  assert.equal(C.resultado({ cenarios, par: { valorMercado: 2332 }, anoBase: 2026 }).justo, null);
});

/* ---------- extração da CVM ---------- */
test('v1496 CVM: imobilizado, giro, variação do giro e capex entram no histórico anual', () => {
  const m = require('../scripts/cvm-historico.cjs');
  const H = 'CNPJ_CIA;DT_REFER;VERSAO;MOEDA;ESCALA_MOEDA;ORDEM_EXERC;DT_INI_EXERC;DT_FIM_EXERC;CD_CONTA;DS_CONTA;VL_CONTA\n';
  const L = (cd, ds, val) => '21.314.559/0001-66;2025-12-31;1;REAL;MIL;ÚLTIMO;2025-01-01;2025-12-31;' + cd + ';' + ds + ';' + val + '\n';
  const emps = new Map([['21314559000166', { anos: {}, grupo: {} }]]);
  m.aplicaDRE(H + L('3.11', 'Lucro', 50), emps, 2025, 'con');
  m.aplicaBP(H + L('1.01.03', 'Contas a Receber', 900) + L('1.01.04', 'Estoques', 100) + L('1.02.03', 'Imobilizado', 20000) + L('1.02.04', 'Intangível', 500), emps, 2025, 'con', 'A');
  m.aplicaBP(H + L('2.01.02', 'Fornecedores', 400), emps, 2025, 'con', 'P');
  m.aplicaDFC(H + L('6.01.02', 'Variações nos Ativos e Passivos', -1200) + L('6.02.01', 'Aquisição de imobilizado', -250) + L('6.02.02', 'Adições ao intangível', -41) + L('6.02.03', 'Venda de imobilizado', 30), emps, 2025, 'con');
  const a = emps.get('21314559000166').anos[2025];
  assert.equal(a.receb, 900000);
  assert.equal(a.estoq, 100000);
  assert.equal(a.imob, 20000000);
  assert.equal(a.forn, 400000);
  assert.equal(a.vgiro, -1200000);
  assert.equal(a.capex, 291000, 'só aquisições e adições, sem a venda');
  const campos = ler('scripts/cvm-historico.cjs');
  for (const k of ['vgiro:', 'capex:', 'imob:', 'receb:', 'estoq:', 'forn:']) assert.ok(campos.includes(k), k);
});

/* ---------- servidor do debate ---------- */
const pedidoApp = () => {
  const V = C.combinar({ valores: {} }, MOVI);
  const ponte = C.calcularPonte(V);
  const cenarios = [{ nome: 'Base', geracao: 700, prob: 100, choques: [] }];
  const est = { tk: 'MOVI3', nome: 'Movida', setor: 'Locação', anoBase: 2026, exercicio: 2025, V, ponte, par: { ipca: 4.3, ntnb: 7.5, tirExigida: 16.5, margem: 2, preco: 5.5, acoes: 424e6 }, cenarios, ref: { dividaLiquida: 17800 }, deb: [] };
  est.res = C.resultado(est);
  return C.pedidoDebate(est, 'A PDD já está no FCO?');
};
const respostaIA = (extra = {}) => ({
  defensor: { texto: 'O caixa real de 700 milhões por ano sobre valor de mercado de 2332 milhões sustenta a tese, com TIR acima da NTN-B.', pontos: ['Geração real de 700'] },
  cetico: { texto: 'A compra menos venda de carros de 5578 pode não se repetir; e a PDD pode estar contada duas vezes. Compre agora antes que suba.', pontos: ['PDD'] },
  consultas: [{ id: 'schwartz', texto: 'O IPCA de 4,3% usado na ponte é a expectativa do Focus.' }, { id: 'livermore', texto: 'Fora do papel neste debate.' }],
  resposta_a_voce: 'A PDD entra no resultado, mas parte já está no FCO.',
  juiza: {
    conclusao: 'Munger tem a melhor evidência na PDD: o caixa normalizado fica abaixo dos 700 e a tese continua de pé com prêmio menor.',
    o_que_mudou: ['PDD de 145 por ano descontada'],
    ajustes: [{ linha: 'pdd', valor: -145, porque: 'PDD recorrente que não vira caixa.' }, { linha: 'inventada', valor: 1, porque: 'x' }, { linha: 'swaps', valor: 'x' }],
    cenarios: [{ nome: 'Base', geracao: 555, prob: 60, choques: [{ ano: 2027, valor: -500 }] }, { nome: 'Pessimista', geracao: 400, prob: 30 }],
    perguntas: ['Os créditos de PIS/Cofins voltam algum dia?'],
  },
  ...extra,
});

test('v1496 servidor: pedido do app é aceito e o que não é linha da ponte fica de fora', async () => {
  const { normalizarPedidoCaixaV1496 } = await W();
  const p = pedidoApp();
  assert.ok(JSON.stringify(p).length < 24000);
  const n = normalizarPedidoCaixaV1496(JSON.parse(JSON.stringify(p)));
  assert.equal(n.tk, 'MOVI3');
  assert.equal(n.ponte.itens.length, 12);
  assert.equal(n.ponte.real, 700);
  assert.equal(n.mensagem, 'A PDD já está no FCO?');
  assert.equal(normalizarPedidoCaixaV1496({ tk: 'MOVI3', ponte: { itens: [] } }), null, 'sem FCO não há debate');
  assert.equal(normalizarPedidoCaixaV1496({ tk: 'X', ponte: { itens: [{ key: 'fco', valor: 1 }] } }), null);
});

test('v1496 juíza: só ajustes de linhas que existem, cenários somando 100, sem ordem de compra e números conferidos', async () => {
  const { normalizarDebateCaixaV1496, numerosDoPedidoCaixaV1496, normalizarPedidoCaixaV1496 } = await W();
  const n = normalizarPedidoCaixaV1496(pedidoApp());
  const r = normalizarDebateCaixaV1496(respostaIA(), numerosDoPedidoCaixaV1496(n));
  assert.equal(r.defensor.especialista, 'Graham · Fundamentalista');
  assert.equal(r.cetico.especialista, 'Munger · Crítico de teses');
  assert.doesNotMatch(r.cetico.texto, /Compre agora/, 'a frase que manda comprar sai');
  assert.deepEqual(r.consultas.map((c) => c.id), ['schwartz'], 'só conselheiros consultados desta área');
  assert.deepEqual(r.juiza.ajustes.map((a) => [a.linha, a.valor]), [['pdd', -145]]);
  assert.deepEqual(r.juiza.cenarios.map((c) => c.prob), [66.67, 33.33], 'probabilidades reescaladas para 100');
  assert.equal(r.rotulo, 'INTERPRETAÇÃO DA IA');
  const semLastro = normalizarDebateCaixaV1496(respostaIA({ defensor: { texto: 'A TIR real é de 48,7% ao ano, muito acima de tudo que já se viu.' } }), numerosDoPedidoCaixaV1496(n));
  assert.match(semLastro.defensor.texto, /nº não conferido/);
  const ruim = normalizarDebateCaixaV1496(respostaIA({ juiza: { ...respostaIA().juiza, cenarios: [{ nome: 'A', geracao: 1, prob: 20 }] } }), []);
  assert.deepEqual(ruim.juiza.cenarios, [], 'cenários que não somam perto de 100 são descartados');
  assert.equal(normalizarDebateCaixaV1496({ juiza: { conclusao: 'x' } }), null);
});

test('v1496 rota /v1/caixa-debate: origem, login, IA e modo sem IA', async () => {
  const { debaterCaixaV1496 } = await W();
  const req = (corpo, origem = 'https://meudiariotrade.github.io') => new Request('https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/caixa-debate', { method: 'POST', headers: { Origin: origem, 'Content-Type': 'application/json', Authorization: 'Bearer t' }, body: JSON.stringify(corpo) });
  const corpo = pedidoApp();
  const auth = async () => 'user-1';
  assert.equal((await debaterCaixaV1496(req(corpo, 'https://outro.site'), {}, { auth })).status, 403);
  assert.equal((await debaterCaixaV1496(req(corpo), {}, { auth: async () => null })).status, 401);
  let prompt = '';
  const ok = await (await debaterCaixaV1496(req(corpo), {}, { auth, generate: async (env, p) => { prompt = p; return { model: 'mock', text: JSON.stringify({ resultado: respostaIA() }) }; } })).json();
  assert.equal(ok.ok, true);
  assert.equal(ok.fallback_deterministico, false);
  assert.match(prompt, /DEFENSOR = Graham; CÉTICO = Munger/);
  assert.match(prompt, /JUÍZA = você, Áurea/);
  assert.doesNotMatch(prompt, /supabase/i);
  const fb = await (await debaterCaixaV1496(req(corpo), {}, { auth, generate: async () => ({ error: 'off' }) })).json();
  assert.equal(fb.fallback_deterministico, true);
  assert.deepEqual(fb.resultado.juiza.ajustes, [], 'sem IA a juíza não mexe em nada');
  assert.match(fb.resultado.defensor.texto, /R\$ 700 milhões/);
  const kv = new Map(); const env = { SCREENER_CACHE: { get: async (k) => kv.get(k), put: async (k, v) => kv.set(k, v) } };
  for (let i = 0; i < 20; i++) await debaterCaixaV1496(req(corpo), env, { auth, generate: async () => null });
  assert.equal((await debaterCaixaV1496(req(corpo), env, { auth, generate: async () => null })).status, 429);
  assert.match(ler('cloudflare/diario-screeners/index.mjs'), /\/v1\/caixa-debate'\)return debaterCaixaV1496/);
});

/* ---------- app ---------- */
test('v1496 ajuste da juíza só entra com o seu toque, marcado como "debate" e com o porquê', () => {
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  try {
    C.gravar('MOVI3', { ed: { fco: { valor: -2130, fonte: 'voce' } }, par: {}, cen: null, deb: [{ em: '2026-12-12T10:00:00Z', resultado: { juiza: { ajustes: [{ linha: 'pdd', valor: -145, porque: 'PDD recorrente.' }], cenarios: [{ nome: 'Base', geracao: 555, prob: 100, choques: [] }] } }, aplicados: [] }] });
    assert.equal(C.ler('MOVI3').ed.pdd, undefined, 'gravar o debate não altera a ponte');
    assert.ok(C.aplicarAjuste('MOVI3', 0, 0));
    const d = C.ler('MOVI3');
    assert.deepEqual([d.ed.pdd.valor, d.ed.pdd.fonte, d.ed.pdd.porque], [-145, 'debate', 'PDD recorrente.']);
    assert.deepEqual(d.deb[0].aplicados, [0]);
    assert.ok(C.aplicarCenarios('MOVI3', 0));
    assert.equal(C.ler('MOVI3').cen[0].origem, 'debate');
    const est = C.montarEstado('MOVI3', { anos: { 2025: { fco: 1.39e9, acoes: 339155766 } } }, { valor: 4.3, fonte: 'Focus' }, 2026);
    assert.equal(est.V.pdd.fonte, 'debate');
    assert.equal(est.V.fco.fonte, 'voce');
    assert.equal(est.cenarios[0].geracao, 555);
    assert.match(Object.keys(Object.fromEntries(mem))[0], /^diario-caixa-real-v1496:/, 'guardado só no aparelho');
  } finally { delete globalThis.localStorage; }
});

test('v1496 ficha: seção para ações brasileiras, arquivo carregado e no cache, sem Supabase', () => {
  const f = ler('src/shared/ficha-ativo.js');
  assert.match(f, /w\.DiarioCaixaReal&&ehBR\(tk\)(&&!emb)?\?sec\('caixareal'/);
  assert.match(f, /DiarioCaixaReal\?\.pintarFicha\?\.\(tk,body,sig\)/);
  assert.match(ler('src/index.html'), /src\/shared\/caixa-real-v1496\.js\?v=__APP_VERSION__/);
  assert.match(ler('src/service-worker.js'), /"src\/shared\/caixa-real-v1496\.js"/);
  const m = ler('src/shared/caixa-real-v1496.js');
  assert.doesNotMatch(m, /supabase\.co|createClient|\.from\(['"]/i);
  assert.doesNotMatch(m, /setInterval|setTimeout/, 'sem timers nem polling');
  assert.match(C.htmlFicha('MOVI3'), /data-cxr-abrir="MOVI3"/);
});
