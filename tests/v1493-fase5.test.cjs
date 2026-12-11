// v1493 · Fase 5: produtos editoriais (Rádio, Bom Dia, Fechamento e Revista) com memória, pontos do Ibov,
// sentimento e estudos, sem inventar dado e sem duplicar no Telegram.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const R = path.join(__dirname, '..');
const ler = (p) => fs.readFileSync(path.join(R, p), 'utf8');
const imp = (p) => import(path.join(R, p));

/* ---------- carteira sintética ---------- */
// 10 ações; redutor 1. Participações somam 100.
const CART = { redutor: 1, data: '2026-12-08', itens: [
  ['VALE3', 100, 20], ['PETR4', 100, 18], ['ITUB4', 100, 14], ['BBDC4', 100, 8], ['B3SA3', 100, 6],
  ['WEGE3', 100, 8], ['ABEV3', 100, 8], ['RENT3', 100, 6], ['MGLU3', 100, 6], ['CVCB3', 100, 6],
] };
const AT = '2026-12-10T20:10:00Z'; // 17h10 em Brasília, quinta 10/12
function cotas(varPct, base = 50) {
  const o = {};
  for (const [t] of CART.itens) { const v = varPct[t] ?? 0; o[t] = { px: base * (1 + v / 100), base, at: AT }; }
  return o;
}
// Pesos diferentes: as gigantes pesam mais em pontos.
const CART_PESO = { ...CART, itens: CART.itens.map(([t, , p]) => [t, p * 10, p]) };

test('pontos e percentual são coisas diferentes: maior queda em % não é quem mais tirou pontos', async () => {
  const P = await imp('cloudflare/diario-noticias/telegram-pulso-v1457.mjs');
  const C = await imp('cloudflare/diario-noticias/editorial-contexto-v1493.mjs');
  const calc = P.calcularContribuicao(CART_PESO, cotas({ VALE3: -3, CVCB3: -9, PETR4: 0.5 }));
  const s = C.sessaoDaContribuicao(calc, CART_PESO);
  assert.equal(s.dia, '2026-12-10');
  const L = C.linhasContribuicao(s, { diaEsperado: '2026-12-10' }).join('\n');
  const tirou = L.split('\n').find((l) => l.startsWith('• Mais tiraram'));
  assert.match(tirou, /^• Mais tiraram: VALE3/, 'a maior em pontos vem primeiro');
  assert.match(L, /Ação que mais caiu em % não é a que mais tirou pontos/);
  // No app, o mesmo cálculo cita as duas coisas separadas.
  const CE = require(path.join(R, 'src/intelligence/contexto-editorial.js'));
  const itens = calc.itens.map((x) => ({ ...x }));
  const app = CE.contribuicao({ ...calc, itens, cobertura: 100, altas: 1, baixas: 2, top3: [], concentracao3: null }, { rotulo: 'ATRASADO', at: Date.parse(AT) });
  const frases = CE.linhasContribuicao(app).join(' ');
  assert.match(frases, /maior queda em percentual foi CVCB3/);
  assert.match(frases, /quem mais pesou no índice foi VALE3/);
  assert.match(frases, /pontos/);
});

test('alta concentrada em poucos nomes, com a maioria das ações em queda', async () => {
  const P = await imp('cloudflare/diario-noticias/telegram-pulso-v1457.mjs');
  const C = await imp('cloudflare/diario-noticias/editorial-contexto-v1493.mjs');
  const calc = P.calcularContribuicao(CART_PESO, cotas({ VALE3: 4, PETR4: 3.5, ITUB4: 2, BBDC4: -0.4, B3SA3: -0.5, WEGE3: -0.3, ABEV3: -0.6, RENT3: -0.8, MGLU3: -1, CVCB3: -1.2 }));
  const s = C.sessaoDaContribuicao(calc, CART_PESO);
  assert.ok(s.concentracao3 >= 50);
  assert.deepEqual(s.top3.slice(0, 2), ['VALE3', 'PETR4']);
  const L = C.linhasContribuicao(s, { diaEsperado: '2026-12-10' }).join('\n');
  assert.match(L, /Movimento concentrado: VALE3, PETR4, ITUB4/);
  assert.match(L, /O índice subiu, mas a maioria das ações caiu/);
});

test('queda concentrada nas maiores, com a maioria das ações em alta', async () => {
  const P = await imp('cloudflare/diario-noticias/telegram-pulso-v1457.mjs');
  const C = await imp('cloudflare/diario-noticias/editorial-contexto-v1493.mjs');
  const calc = P.calcularContribuicao(CART_PESO, cotas({ VALE3: -5, PETR4: -4, ITUB4: -3, BBDC4: 0.5, B3SA3: 0.6, WEGE3: 0.4, ABEV3: 0.3, RENT3: 0.7, MGLU3: 1, CVCB3: 1.1 }));
  const s = C.sessaoDaContribuicao(calc, CART_PESO);
  assert.ok(calc.pts < 0);
  const L = C.linhasContribuicao(s, { diaEsperado: '2026-12-10' }).join('\n');
  assert.match(L, /Movimento concentrado/);
  assert.match(L, /O índice caiu, mas a maioria das ações subiu/);
});

test('dia de volatilidade forte: sinal e pontos corretos; cobertura baixa ou carteira velha omitem o bloco', async () => {
  const P = await imp('cloudflare/diario-noticias/telegram-pulso-v1457.mjs');
  const C = await imp('cloudflare/diario-noticias/editorial-contexto-v1493.mjs');
  const todos = Object.fromEntries(CART.itens.map(([t]) => [t, -4]));
  const calc = P.calcularContribuicao(CART_PESO, cotas(todos));
  const s = C.sessaoDaContribuicao(calc, CART_PESO);
  const L = C.linhasContribuicao(s, { diaEsperado: '2026-12-10' });
  assert.match(L[0], /Ibovespa −\d[\d.]* pts \(−4,00%\), 0 ações em alta e 10 em queda/);
  // Cobertura abaixo de 90%: só 8 de 10 cotadas na sessão.
  const parc = cotas(todos); delete parc.MGLU3; delete parc.CVCB3; delete parc.RENT3;
  assert.equal(C.sessaoDaContribuicao(P.calcularContribuicao(CART_PESO, parc), CART_PESO), null);
  // Carteira com mais de 6 dias de diferença da sessão.
  assert.equal(C.sessaoDaContribuicao(calc, { ...CART_PESO, data: '2026-11-20' }), null);
});

test('Fechamento usa só o pregão de hoje; Bom Dia usa o pregão anterior com a data no título', async () => {
  const P = await imp('cloudflare/diario-noticias/telegram-pulso-v1457.mjs');
  const C = await imp('cloudflare/diario-noticias/editorial-contexto-v1493.mjs');
  const s = C.sessaoDaContribuicao(P.calcularContribuicao(CART_PESO, cotas({ VALE3: 2 })), CART_PESO);
  const ctx = { ibov: s, sentimento: null };
  assert.equal(C.blocosContexto('fechamento', ctx, '2026-12-10')[0][0], '📊 Quem mexeu no Ibovespa (pontos)');
  assert.deepEqual(C.blocosContexto('fechamento', ctx, '2026-12-11'), [], 'pregão de ontem não entra no Fechamento de hoje');
  const bd = C.blocosContexto('bomdia', ctx, '2026-12-11');
  assert.equal(bd[0][0], '📊 Quem mexeu no Ibovespa no pregão anterior');
  assert.match(bd[0][1][0], /Pregão de 10\/12: Ibovespa/);
  assert.deepEqual(C.blocosContexto('bomdia', ctx, '2026-12-10'), [], 'no Bom Dia, sessão do mesmo dia não é pregão anterior');
});

test('mudança de sentimento, extremos e divergência com o índice', async () => {
  const C = await imp('cloudflare/diario-noticias/editorial-contexto-v1493.mjs');
  const snt = { b3: { valor: 62, ontem: 70, rotulo: 'Ganância', data: '2026-12-10', fonte: 'Pulso B3' }, eua: { valor: 18, ontem: 30, rotulo: 'Medo extremo', fonte: 'CNN' }, cripto: { valor: 50, ontem: 50, rotulo: 'Neutro' } };
  const L = C.linhasSentimento(snt, { varIbov: 1.2 }).join('\n');
  assert.match(L, /B3: <b>62<\/b> \(Ganância\), −8 em relação ao dia anterior/);
  assert.match(L, /Cripto: <b>50<\/b> \(Neutro\), igual ao dia anterior/);
  assert.match(L, /Nível extremo em EUA\. Extremo de sentimento é contexto, não sinal/);
  assert.match(L, /O Ibovespa subiu, mas o sentimento da B3 piorou/);
  assert.match(L, /Sentimento descolado/);
  assert.deepEqual(C.linhasSentimento({ erro: 'x' }), []);
  // No app (Rádio): mudança de 10 pontos ou mais é citada com o valor de ontem.
  const CE = require(path.join(R, 'src/intelligence/contexto-editorial.js'));
  const s = CE.sentimentoDe(snt);
  assert.equal(s.eua.mudou, true); assert.equal(s.b3.mudou, false); assert.equal(s.eua.extremo, true);
  const F = CE.linhasSentimento(s, -0.8).join(' ');
  assert.match(F, /Estados Unidos está em 18, medo extremo, ante 30/);
  assert.match(F, /o sentimento da B3 andaram em direções diferentes/);
  assert.match(F, /contexto, não sinal de compra ou venda/);
});

test('sazonalidade só na hora certa e com amostra mínima de 10 anos', async () => {
  const C = await imp('cloudflare/diario-noticias/editorial-contexto-v1493.mjs');
  assert.equal(C.horaDaSazonalidade('bomdia', '2026-12-01'), true);   // 1º pregão
  assert.equal(C.horaDaSazonalidade('bomdia', '2026-12-03'), true);   // 3º pregão
  assert.equal(C.horaDaSazonalidade('bomdia', '2026-12-04'), false);  // 4º pregão: dia normal
  assert.equal(C.horaDaSazonalidade('bomdia', '2026-12-15'), false);
  assert.equal(C.horaDaSazonalidade('fechamento', '2026-12-01'), false);
  assert.equal(C.horaDaSazonalidade('fds', '2026-12-12'), true);
  const meses = (n) => Array.from({ length: n }, (_, i) => [(2000 + i) + '-12', i % 3 ? 0.02 : -0.01]);
  assert.equal(C.estatMes({ meses: meses(9) }, 12), null, 'menos de 10 anos: omite');
  const e = C.estatMes({ meses: meses(12) }, 12);
  assert.equal(e.n, 12); assert.equal(e.altas, 8);
  const L = C.linhasSazonalidade({ IBOV: { meses: meses(12) } }, 12).join('\n');
  assert.match(L, /Ibovespa: subiu em 8 de 12 dezembros \(2000 a 2011\)/);
  assert.match(L, /Frequência do passado, não previsão/);
  // Revista do fim de semana a partir do dia 24 olha o mês seguinte.
  const B = C.blocosContexto('fds', { sazonalidade: { IBOV: { meses: meses(12).map(([d, v]) => ['20' + d.slice(2, 4) + '-01', v]) } } }, '2026-12-26');
  assert.match(B[0][0], /Sazonalidade de janeiro/);
});

test('dia normal do Bom Dia: sem sazonalidade fora dos 3 primeiros pregões e sem bloco vazio', async () => {
  const C = await imp('cloudflare/diario-noticias/editorial-contexto-v1493.mjs');
  let pediu = 0;
  const ctx = await C.coletarContextoEditorial({}, Date.parse('2026-12-15T11:00:00Z'), 'bomdia', '2026-12-15', {
    buscarLocal: async () => ({ ok: false }), carteira: CART_PESO, cotacoes: { itens: {} }, fetchFn: async () => { pediu++; return { ok: false }; },
  });
  assert.equal(ctx.sazonalidade, undefined);
  assert.equal(ctx.ibov, null);
  assert.equal(pediu, 0, 'nenhuma chamada extra num dia normal');
  assert.deepEqual(C.blocosContexto('bomdia', ctx, '2026-12-15'), []);
});

test('Copom, Fed e Payroll: estudos do dia só com amostra e confiança média ou melhor', () => {
  globalThis.DiarioEstudos = require(path.join(R, 'src/intelligence/estudos-contrato.js'));
  const ES = globalThis.DiarioEstudos;
  ES._limpar();
  ES.publicar([
    ES.resultado({ estudo: 'copom', ativo: 'IBOV', janela: 'dia seguinte', amostra: 24, media: 0.3, mediana: 0.2, frequencia: 58, periodo: '2010 a 2026', fonte: 'Decisões do Copom' }),
    ES.resultado({ estudo: 'fed', ativo: 'SPX', janela: 'dia', amostra: 12, media: 0.1, mediana: 0.05, frequencia: 55, fonte: 'FOMC' }),
    ES.resultado({ estudo: 'payroll', ativo: 'SPX', janela: 'dia', amostra: 7, media: 0.2, mediana: 0.1, frequencia: 57 }),
  ]);
  delete require.cache[require.resolve(path.join(R, 'src/intelligence/contexto-editorial.js'))];
  const CE = require(path.join(R, 'src/intelligence/contexto-editorial.js'));
  const agora = Date.parse('2026-12-09T15:00:00Z');
  const copom = CE.estudosDoDia([{ t: 'Decisão do Copom (Taxa Selic)', em: '2026-12-09T18:30:00-03:00' }], 'boletim', agora);
  assert.equal(copom.length, 1); assert.equal(copom[0].estudo, 'copom');
  assert.match(copom[0].frase, /24 casos/); assert.match(copom[0].frase, /Frequência do passado não é probabilidade do futuro/);
  const fed = CE.estudosDoDia([{ t: 'Fed Interest Rate Decision', em: '2026-12-09T16:00:00-03:00' }], 'boletim', agora);
  assert.equal(fed[0].estudo, 'fed');
  const payroll = CE.estudosDoDia([{ t: 'Nonfarm Payrolls', em: '2026-12-09T10:30:00-03:00' }], 'boletim', agora);
  assert.deepEqual(payroll, [], 'amostra de 7 casos tem confiança baixa: omite');
  assert.deepEqual(CE.estudosDoDia([{ t: 'Decisão do Copom', em: '2026-12-10T18:30:00-03:00' }], 'boletim', agora), [], 'evento de outro dia não entra');
  ES._limpar();
});

test('Rádio: continuidade entre edições do dia e retrospectiva com os status do app', () => {
  const CE = require(path.join(R, 'src/intelligence/contexto-editorial.js'));
  const agora = Date.parse('2026-12-10T19:30:00Z'); // 16h30 em Brasília
  const hist = [
    { programa: 'abertura', programaNome: 'Abertura do Pregão', hora: '10:05', manchete: 'Ibovespa abre em alta com Vale', roteiro: 'No ar...', em: '2026-12-10T13:05:00Z' },
    { programa: 'boletim', programaNome: 'Boletim do Pregão', hora: '12:00', manchete: 'Dólar recua', roteiro: 'Boletim...', em: '2026-12-10T15:00:00Z' },
    { programa: 'fechamento', programaNome: 'Fechamento do Mercado', hora: '18:00', manchete: 'Ontem', roteiro: 'x', em: '2026-12-09T21:00:00Z' },
    { programa: 'boletim', hora: '20:00', manchete: 'futuro', roteiro: 'y', em: '2026-12-10T23:00:00Z' },
  ];
  const mem = CE.memoriaEdicoes(hist, agora, 'boletim');
  assert.deepEqual(mem.map((x) => x.hora), ['10:05', '12:00'], 'só o mesmo dia, sem edições futuras, da mais antiga para a mais nova');
  assert.equal(mem[1].mesmoPrograma, true);
  const hips = [
    { edicao: 'Abertura', hora: '10:05', ativo: 'IBOV', hipotese: 'Ibovespa sustenta alta acima de 0,5%', status: 'Confirmada' },
    { edicao: 'Boletim', hora: '12:00', ativo: 'USD/BRL', hipotese: 'Dólar abaixo de 5,40', status: 'Invalidada' },
  ];
  const ret = CE.linhasRetrospectiva(hips).join(' ');
  assert.match(ret, /2 hipóteses, 1 confirmada e 1 invalidada/);
  assert.match(ret, /Resultado: confirmada/); assert.match(ret, /Resultado: invalidada/);
  const p = CE.paraRadio({ memoria: mem, hipoteses: hips, contribuicao: null, estudos: [], sentimento: null });
  assert.equal(p.memoria.length, 2); assert.equal(p.hipotesesDoDia.length, 2);
  assert.equal(p.contribuicao, undefined, 'sem dado, o campo nem vai');
});

test('worker da Rádio: limpa o contexto, recusa cobertura baixa e estudo fraco, e tem as regras no prompt', async () => {
  const W = await imp('cloudflare/diario-screeners/aurea-radio-v1406.mjs');
  const n = W.normalizarContextoRadioV1493({
    memoria: [{ programaNome: 'Abertura do Pregão', hora: '10:05', manchete: 'Ibovespa abre em alta', resumo: 'texto' }],
    hipotesesDoDia: [{ edicao: 'Abertura', hora: '10:05', ativo: 'IBOV', hipotese: 'sustenta alta', status: 'Confirmada', retornoPct: 0.8 }, { hipotese: 'sem status' }],
    contribuicao: { pontos: -1200, variacao: -0.9, cobertura: 95, somaram: [{ ativo: 'WEGE3', pontos: 40, variacao: 1.2 }], tiraram: [{ ativo: 'VALE3', pontos: -500, variacao: -3 }], concentracao3: 61, top3: ['VALE3', 'PETR4', 'ITUB4'] },
    estudos: [{ estudo: 'copom', frase: 'Ibovespa, dia de Copom: ...', amostra: 24, confianca: 'alta' }, { estudo: 'payroll', frase: 'fraco', amostra: 4, confianca: 'baixa' }],
    sentimento: { b3: { valor: 40, rotulo: 'Medo', ontem: 55 }, desatualizado: false },
  });
  assert.equal(n.edicoesAnterioresHoje.length, 1);
  assert.equal(n.hipotesesDoDia.length, 1, 'hipótese sem status não entra');
  assert.equal(n.contribuicaoIbov.pontos, -1200); assert.equal(n.contribuicaoIbov.tiraram[0].ativo, 'VALE3');
  assert.deepEqual(n.estudos.map((x) => x.estudo), ['copom']);
  assert.equal(n.sentimento.b3.ontem, 55);
  assert.equal(W.normalizarContextoRadioV1493({ contribuicao: { pontos: 10, cobertura: 70 } }).contribuicaoIbov, undefined);
  assert.deepEqual(W.normalizarContextoRadioV1493(null), {});
  const src = ler('cloudflare/diario-screeners/aurea-radio-v1406.mjs');
  assert.match(src, /CONTEXTO EDITORIAL DO DIA \(v1493\)/);
  assert.match(src, /nunca invente nem troque um status/);
  assert.match(src, /diga "pontos" para a contribuição e "por cento" para a variação/);
  assert.match(src, /contexto, não previsão/);
  assert.match(src, /\.\.\.normalizarContextoRadioV1493\(b\)/);
});

test('Telegram: Rádio com id fixo (sem duplicar) e nenhum envio novo nas edições do Jornal', () => {
  const CE = require(path.join(R, 'src/intelligence/contexto-editorial.js'));
  const a = CE.idAudioTelegram('2026-12-10', 'boletim', 'roteiro A');
  assert.equal(a, CE.idAudioTelegram('2026-12-10', 'boletim', 'roteiro A'));
  assert.notEqual(a, CE.idAudioTelegram('2026-12-10', 'boletim', 'roteiro B'));
  assert.notEqual(a, CE.idAudioTelegram('2026-12-10', 'fechamento', 'roteiro A'));
  assert.match(a, /^radio:2026-12-10:boletim:[a-z0-9]+$/);
  const e1 = ler('src/intelligence/etapa1.js');
  const fn = e1.slice(e1.indexOf('async function enviarRadioTelegram'), e1.indexOf('function normalizarTextoRadio'));
  assert.ok(!/forcar:true/.test(fn), 'o áudio da Rádio não força mais o envio');
  assert.match(fn, /idAudioTelegram\(hojeIso,progKey/);
  // A rota recusa o mesmo id antes de qualquer envio.
  const tg = ler('cloudflare/diario-noticias/telegram-v1263.mjs');
  assert.ok(tg.indexOf("if (ja) return E({ ok: true, duplicado: true, id }") < tg.indexOf("if (path === '/v1/telegram/audio')"));
  // Jornal: o contexto entra no texto da mesma edição, sem mensagem nova nem chave nova.
  const jn = ler('cloudflare/diario-noticias/telegram-jornal-v1298.mjs');
  const wk = ler('cloudflare/diario-noticias/telegram-worker-v1314.mjs');
  const ctx = ler('cloudflare/diario-noticias/editorial-contexto-v1493.mjs');
  assert.ok(!/enviarMensagem|sendMessage|NEWS_CACHE\.put/.test(ctx), 'o módulo de contexto não envia nem grava');
  assert.match(jn, /dados\.contexto = await coletarContextoEditorial/);
  assert.match(wk, /blocosContexto/);
});

test('app: módulo registrado, sem rede nova fora do Worker público e Índices B3 reaproveitado', () => {
  const html = ler('src/index.html'), sw = ler('src/service-worker.js');
  assert.ok(html.indexOf('contexto-editorial.js') > html.indexOf('radio-hipoteses.js'));
  assert.match(sw, /"src\/intelligence\/radio-hipoteses\.js","src\/intelligence\/contexto-editorial\.js"/);
  const m = ler('src/intelligence/contexto-editorial.js');
  const hosts = [...m.matchAll(/https:\/\/[a-z0-9.-]+/g)].map((x) => x[0]);
  assert.deepEqual([...new Set(hosts)], ['https://diario-trader.lucianosilva43567.workers.dev']);
  assert.match(m, /SENT_TTL = 30 \* 6e4/);
  const ib = ler('src/shared/indices-b3-v1301.js');
  assert.match(ib, /async function contribuicaoIbov\(sinal\)/);
  assert.match(ib, /nivelIbov, contribuicaoIbov, selecionado/);
  const e1 = ler('src/intelligence/etapa1.js');
  assert.match(e1, /\.\.\.\(w\.DiarioContextoEditorial\?\.paraRadio\(ctxEd\)\|\|\{\}\)/);
  assert.match(e1, /progKey!=='abertura'&&w\.DiarioIndicesB3\?\.contribuicaoIbov/);
});

test('Jornal: carteira, cotações e sazonalidade vêm das rotas do próprio Worker, sem rede direta', async () => {
  const C = await imp('cloudflare/diario-noticias/editorial-contexto-v1493.mjs');
  const rotas = [];
  const q = (v) => ({ px: 50 * (1 + v / 100), ant: 50, at: AT, fonte: 'TradingView' });
  const meses = Array.from({ length: 12 }, (_, i) => [(2000 + i) + '-12', i % 3 ? 0.02 : -0.01]);
  const local = async (r) => {
    rotas.push(r);
    if (r === '/v1/indices-b3') return new Response(JSON.stringify({ indices: { IBOV: { ...CART_PESO, data: '2026-12-08' } } }));
    if (r.startsWith('/v1/cotacoes-ativos')) return new Response(JSON.stringify({ itens: Object.fromEntries(CART.itens.map(([t]) => ['BR:' + t, q(t === 'VALE3' ? 3 : 0.1)])) }));
    if (r.startsWith('/v1/sazonalidade')) return new Response(JSON.stringify({ meses }));
    if (r === '/v1/sentimento') return new Response(JSON.stringify({ b3: { valor: 55, ontem: 50, rotulo: 'Neutro' } }));
    return new Response('{}', { status: 404 });
  };
  let rede = 0;
  const ctx = await C.coletarContextoEditorial({}, Date.parse('2026-12-11T11:00:00Z'), 'bomdia', '2026-12-01', { buscarLocal: local, fetchFn: async () => { rede++; return new Response('{}'); } });
  assert.equal(rede, 0);
  assert.ok(rotas.includes('/v1/indices-b3') && rotas.some((r) => r.startsWith('/v1/cotacoes-ativos')) && rotas.includes('/v1/sazonalidade?tk=IBOV'));
  assert.equal(ctx.ibov.dia, '2026-12-10');
  const B = C.blocosContexto('bomdia', ctx, '2026-12-11');
  assert.deepEqual(B.map((b) => b[0]), ['📊 Quem mexeu no Ibovespa no pregão anterior', '🌡️ Medo e Ganância', '🗓️ Sazonalidade de dezembro']);
});
