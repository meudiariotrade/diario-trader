'use strict';
// v1474 — Inteligência Central de Mercado: 12 cenários obrigatórios.
// Cada cenário confere os números (sessão, data, comparabilidade) e o texto gerado
// (rótulo, roteiro local da Rádio, Bom Dia e a guarda que barra texto incoerente).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const raiz = path.join(__dirname, '..');
require(path.join(raiz, 'src/shared/sessoes-mercado.js'));
require(path.join(raiz, 'src/shared/estado-mercado.js'));
const E = globalThis.DiarioEstadoMercado;
const ms = (iso) => Date.parse(iso);

// Instantes de referência (dezembro: EUA no horário padrão, ET = UTC-5; Brasília = UTC-3).
const PRE_NY = ms('2026-12-10T11:30:00Z'); // 08h30 em Brasília, 06h30 em NY: futuros e pré-mercado abertos, à vista e B3 fechados
const AMBOS = ms('2026-12-10T16:00:00Z'); // 13h00 em Brasília, 11h00 em NY: B3 e NY à vista abertos
const B3_SO = ms('2026-12-10T13:15:00Z'); // 10h15 em Brasília, 08h15 em NY: B3 aberta, NY à vista ainda fechada
const CARNAVAL = ms('2027-02-08T16:00:00Z'); // B3 fechada (Carnaval), NY aberta
const MLK = ms('2027-01-18T15:00:00Z'); // Feriado nos EUA (Martin Luther King), B3 aberta

const etapa1Src = fs.readFileSync(path.join(raiz, 'src/intelligence/etapa1.js'), 'utf8');
const radioWorkerSrc = fs.readFileSync(path.join(raiz, 'cloudflare/diario-screeners/aurea-radio-v1406.mjs'), 'utf8');

function extrairFuncao(src, nome) {
  const idx = src.indexOf('function ' + nome + '(');
  assert.ok(idx >= 0, 'Função ausente: ' + nome);
  let depth = 0, start = -1, end = -1;
  for (let i = idx; i < src.length; i++) {
    if (src[i] === '{') { if (start < 0) start = i; depth++; }
    else if (src[i] === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
  }
  return src.slice(idx, end);
}
function roteiroLocal(pulso) {
  const code = ['normalizarTextoRadio', 'montarRoteiroLocalRadio'].map((n) => extrairFuncao(etapa1Src, n)).join('\n');
  const ctx = { RADIO_PROGRAMAS: { abertura: { nome: 'Abertura do Pregão' } }, Date, Number, String, Array, Set, Map, Math };
  vm.runInNewContext(code + '\nthis.f=montarRoteiroLocalRadio;', ctx);
  return ctx.f('manha', pulso, { nome: '' }, {}, {}, { proximos: [], divulgados: [] }, '', '', '', null, '08:30', 'boletim', 'abertura', []);
}
/** Converte a classificação central no item que a Rádio recebe (mesmo formato de classificarPulso). */
const item = (n, c) => ({ n, d1: c.d1, falado: c.falado, sessao: c.sessao, sessaoData: c.sessaoData, atual: c.atual, usavel: c.usavelNarrativa !== false, atrasoMin: c.atrasoMin });
const ctxTexto = (now) => ({ mercados: E.mercadosAbertos(now).mercados, itens: [] });

test('1. EUA à vista fechado com futuros negociando: fechamento de ontem não vira movimento de agora', () => {
  const nqVista = E.classificar('^IXIC', { px: 23000, d1: -0.8, priceAt: '2026-12-09T21:00:00Z', fonte: 'TradingView' }, PRE_NY);
  const nqFut = E.classificar('NQ=F', { px: 25500, d1: 0.45, priceAt: '2026-12-10T11:29:00Z', fonte: 'TradingView', modoAtualizacao: 'streaming' }, PRE_NY);
  assert.equal(nqVista.sessao, 'LAST_CLOSE');
  assert.equal(nqVista.sessaoData, '2026-12-09');
  assert.equal(nqVista.atual, false);
  assert.match(nqVista.rotulo, /fechamento de ontem \(09\/12\).*não é movimento de agora/);
  assert.equal(nqFut.sessao, 'FUTURES_SESSION');
  assert.equal(nqFut.atual, true);
  const ab = E.mercadosAbertos(PRE_NY);
  assert.equal(ab.usVistaAberto, false);
  assert.equal(ab.futurosEuaAberto, true);

  const txt = roteiroLocal({
    riskLabel: 'Neutro', riskScore: 0, br: [], cripto: [],
    us: [item('Nasdaq Composite', nqVista)],
    futuros: [item('Nasdaq fut.', nqFut)],
    abertos: { b3Aberto: false, usAberto: false, futurosAberto: true },
  });
  assert.match(txt, /Nasdaq à vista fechou [^.]*em recuo de zero vírgula 80 por cento/);
  assert.match(txt, /negociam agora/);
  assert.doesNotMatch(txt, /neste momento[^.]*Nasdaq Composite/);

  const ruim = E.validarTexto('A Nasdaq cai 0,8% neste momento.', ctxTexto(PRE_NY));
  assert.equal(ruim.ok, false);
  assert.equal(ruim.violacoes[0].regra, 'EUA_VISTA_FECHADO_NARRADO_COMO_AGORA');
  assert.ok(E.validarTexto('Os futuros da Nasdaq sobem 0,45% agora.', ctxTexto(PRE_NY)).ok);
});

test('2. EUA aberto no à vista: cotação do pregão é narrada como agora', () => {
  const spx = E.classificar('^GSPC', { px: 6820, d1: 0.35, priceAt: '2026-12-10T15:59:00Z', fonte: 'TradingView', modoAtualizacao: 'streaming' }, AMBOS);
  assert.equal(spx.sessao, 'REGULAR_SESSION');
  assert.equal(spx.atual, true);
  assert.equal(spx.sessaoData, '2026-12-10');
  assert.equal(E.mercadosAbertos(AMBOS).usVistaAberto, true);
  assert.ok(E.validarTexto('O S&P 500 sobe 0,35% neste momento.', ctxTexto(AMBOS)).ok);
  const txt = roteiroLocal({ riskLabel: 'Neutro', riskScore: 0, br: [], cripto: [], futuros: [], us: [item('S&P 500', spx)], abertos: { b3Aberto: true, usAberto: true, futurosAberto: true } });
  assert.match(txt, /S&P quinhentos à vista em alta de zero vírgula 35 por cento/);
  assert.doesNotMatch(txt, /fechou/);
});

test('3. Futuro em alta com o à vista fechado em queda: períodos diferentes, sem contradição', () => {
  const es = E.classificar('ES=F', { px: 6850, d1: 0.4, priceAt: '2026-12-10T11:28:00Z', fonte: 'TradingView', modoAtualizacao: 'streaming' }, PRE_NY);
  const spx = E.classificar('^GSPC', { px: 6800, d1: -0.9, priceAt: '2026-12-09T21:00:00Z', fonte: 'TradingView' }, PRE_NY);
  const cmp = E.comparar(spx, es);
  assert.equal(cmp.comparavel, false);
  assert.deepEqual(cmp.periodos, ['fechamento de 09/12', 'sessão atual dos futuros']);
  assert.match(cmp.texto, /períodos diferentes/);
  const lt = E.leitura({ '^GSPC': { px: 6800, d1: -0.9, priceAt: '2026-12-09T21:00:00Z' }, 'ES=F': { px: 6850, d1: 0.4, priceAt: '2026-12-10T11:28:00Z', modoAtualizacao: 'streaming' } }, PRE_NY);
  assert.ok(lt.comparacoes.some((c) => !c.comparavel && /períodos diferentes/.test(c.texto)));
  assert.equal(lt.divergencias.length, 0, 'períodos diferentes não são divergência');
  const txt = roteiroLocal({ riskLabel: 'Neutro', riskScore: 0, br: [], cripto: [], us: [item('S&P 500', spx)], futuros: [item('S&P fut.', es)], abertos: { b3Aberto: false, usAberto: false, futurosAberto: true } });
  assert.match(txt, /S&P quinhentos à vista fechou [^.]*em recuo de zero vírgula 90 por cento/);
  assert.match(txt, /futuro do S&P quinhentos em alta de zero vírgula 40 por cento/);
  assert.match(txt, /Vale separar os períodos/);
});

test('4. Futuro em queda com o à vista fechado em alta: Bom Dia não usa o à vista como futuro', async () => {
  const m = await import(path.join(raiz, 'cloudflare/diario-noticias/bom-dia-editorial-v1413.mjs'));
  const mercado = { mercados: { grupos: [{ itens: [
    { s: 'SP:SPX', px: 6800, d1: 0.9, horarioPreco: '2026-12-09T21:00:00Z' },
    { s: 'NASDAQ:IXIC', px: 23000, d1: 1.1, horarioPreco: '2026-12-09T21:00:00Z' },
    { s: 'CME_MINI:ES1!', px: 6750, d1: -0.6, horarioPreco: '2026-12-10T10:30:00Z', modoAtualizacao: 'streaming' },
  ] }] } };
  const cots = m.extrairCotacoesEstruturadas(mercado, ms('2026-12-10T10:35:00Z'));
  const spx = cots.find((c) => c.key === 'spx');
  const es = cots.find((c) => c.key === 'es');
  assert.equal(spx.sessaoCentral, 'LAST_CLOSE');
  assert.equal(spx.daSessaoAtual, false);
  assert.equal(es.sessaoCentral, 'FUTURES_SESSION');
  const a = m.analisarMercadosBomDia(cots, []);
  assert.equal(a.resumoEua, 'S&P futuro −0,60%');
  assert.match(a.dadosObservados, /Pressionam na baixa: S&P futuro/);
  assert.match(a.dadosObservados, /Na última sessão à vista em Nova York \(S&P 500 \+0,90%, Nasdaq \+1,10%\), um período diferente/);
  assert.doesNotMatch(a.dadosObservados, /Lideram em alta: S&P 500/);
  assert.match(a.hipotese, /viés negativo nos índices americanos/);

  // Sem futuro disponível, o fechamento à vista não vira "os futuros apontam".
  const soVista = m.extrairCotacoesEstruturadas({ mercados: { grupos: [{ itens: mercado.mercados.grupos[0].itens.slice(0, 2) }] } }, ms('2026-12-10T10:35:00Z'));
  const b = m.analisarMercadosBomDia(soVista, []);
  assert.equal(b.resumoEua, '');
  assert.doesNotMatch(b.hipotese, /futuros americanos apontam/);
});

test('5. B3 aberta com NY à vista fechada', () => {
  const ab = E.mercadosAbertos(B3_SO);
  assert.equal(ab.b3Aberto, true);
  assert.equal(ab.usVistaAberto, false);
  const ibov = E.classificar('^BVSP', { px: 160500, d1: 0.5, priceAt: '2026-12-10T13:14:00Z', fonte: 'Profit', live: true }, B3_SO);
  assert.equal(ibov.sessao, 'REGULAR_SESSION');
  assert.equal(ibov.tempoReal, true);
  assert.ok(E.validarTexto('O Ibovespa sobe 0,5% agora.', ctxTexto(B3_SO)).ok);
  assert.ok(E.validarTexto('Wall Street abriu em alta.', ctxTexto(B3_SO)).violacoes.some((v) => v.regra === 'ABERTURA_INEXISTENTE_EUA'));
});

test('6. NY aberta com a B3 fechada (Carnaval)', () => {
  const ab = E.mercadosAbertos(CARNAVAL);
  assert.equal(ab.b3Aberto, false);
  assert.equal(ab.usVistaAberto, true);
  const ibov = E.classificar('^BVSP', { px: 160000, d1: -0.4, priceAt: '2027-02-05T20:10:00Z', fonte: 'Yahoo' }, CARNAVAL);
  assert.equal(ibov.sessao, 'LAST_CLOSE');
  assert.equal(ibov.sessaoData, '2027-02-05');
  assert.match(ibov.rotulo, /05\/02/);
  const ruim = E.validarTexto('O Ibovespa cai 0,4%.', ctxTexto(CARNAVAL));
  assert.equal(ruim.violacoes[0].regra, 'B3_FECHADA_NARRADA_COMO_AGORA');
  assert.ok(E.validarTexto('O Ibovespa fechou a sexta em queda de 0,4%.', ctxTexto(CARNAVAL)).ok);
});

test('7. Pré-mercado com dado atrasado: dito como atraso, nunca como tempo real', () => {
  const ewz = E.classificar('EWZ', { px: 31.2, d1: -0.7, priceAt: '2026-12-10T11:12:00Z', fonte: 'TradingView', modoAtualizacao: 'delayed_streaming_900' }, PRE_NY);
  assert.equal(ewz.sessao, 'DELAYED');
  assert.equal(ewz.tempoReal, false);
  assert.ok(ewz.atrasoMin >= 15);
  assert.match(ewz.rotulo, /atraso/);
  const ruim = E.validarTexto('O EWZ cai 0,7% em tempo real no pré-mercado.', ctxTexto(PRE_NY));
  assert.equal(ruim.violacoes[0].regra, 'TEMPO_REAL_SEM_PROVA');
  const txt = roteiroLocal({ riskLabel: 'Neutro', riskScore: 0, br: [], futuros: [], cripto: [], us: [item('EWZ', ewz)], abertos: { b3Aberto: false, usAberto: false, futurosAberto: true } });
  assert.match(txt, /cotação com atraso de \d+ minutos/);
});

test('8. Feriado em uma bolsa: EUA fechados (MLK) e B3 aberta', () => {
  const ab = E.mercadosAbertos(MLK);
  assert.equal(ab.b3Aberto, true);
  assert.equal(ab.usVistaAberto, false);
  const spx = E.classificar('^GSPC', { px: 6900, d1: 0.2, priceAt: '2027-01-15T21:00:00Z', fonte: 'Yahoo' }, MLK);
  assert.equal(spx.sessao, 'LAST_CLOSE');
  assert.equal(spx.sessaoData, '2027-01-15');
  assert.equal(spx.atual, false);
  const win = E.classificar('WIN', { px: 162000, d1: 0.3, priceAt: '2027-01-18T14:59:00Z', fonte: 'Profit', live: true }, MLK);
  assert.equal(win.sessao, 'FUTURES_SESSION');
  assert.equal(win.atual, true);
  assert.equal(E.validarTexto('O S&P 500 sobe 0,2% hoje.', ctxTexto(MLK)).ok, false);
});

test('9. Dólar à vista e futuro divergindo no mesmo período', () => {
  const lt = E.leitura({
    'BRL=X': { px: 5.42, d1: 0.6, priceAt: '2026-12-10T15:59:00Z', fonte: 'TradingView', modoAtualizacao: 'streaming' },
    WDO: { px: 5440, d1: -0.3, priceAt: '2026-12-10T15:59:30Z', fonte: 'Profit', live: true },
  }, AMBOS);
  const c = lt.comparacoes.find((x) => /Dólar/.test(x.texto));
  assert.ok(c && c.comparavel, 'mesmo período');
  assert.equal(c.divergem, true);
  assert.equal(c.diferenca, 0.9);
  assert.ok(lt.divergencias.length >= 1);
  assert.match(lt.divergencias[0], /divergem no mesmo período/);
});

test('10. ADRs: pré-mercado, último fechamento e indisponível na mesma leitura', () => {
  const lt = E.leitura([
    { chave: 'PBR', px: 13.1, d1: 1.2, priceAt: '2026-12-10T11:29:00Z', fonte: 'TradingView', modoAtualizacao: 'streaming' },
    { chave: 'VALE', px: 10.2, d1: -0.5, priceAt: '2026-12-09T21:00:00Z', fonte: 'TradingView' },
    { chave: 'ITUB', px: null, d1: null, fonte: 'TradingView' },
  ], PRE_NY);
  const por = Object.fromEntries(lt.itens.map((x) => [x.instrumento, x]));
  assert.equal(por.PBR.sessao, 'PRE_MARKET');
  assert.equal(por.VALE.sessao, 'LAST_CLOSE');
  assert.equal(por.ITUB.sessao, 'UNAVAILABLE');
  assert.deepEqual(lt.atuais.map((x) => x.instrumento), ['PBR']);
  assert.ok(lt.indisponiveis.some((x) => x.instrumento === 'ITUB'));
  assert.match(por.VALE.rotulo, /não é movimento de agora/);
});

test('11. Fonte sem horário de referência: fica fora da narrativa', () => {
  const ouro = E.classificar('GC=F', { px: 4200, d1: 0.8, fonte: 'Yahoo' }, PRE_NY);
  assert.equal(ouro.sessao, 'UNAVAILABLE');
  assert.equal(ouro.usavelNarrativa, false);
  assert.ok(ouro.alertas.some((a) => a.codigo === 'SEM_HORARIO'));
  const lt = E.leitura({ 'GC=F': { px: 4200, d1: 0.8, fonte: 'Yahoo' } }, PRE_NY);
  assert.equal(lt.atuais.length, 0);
  assert.ok(lt.bloqueados.includes('GC=F'));
  const n = E.paraNarrativa(lt);
  assert.equal(n.agora.length, 0);
});

test('12. Reversão intradiária: alta virou queda na mesma sessão', () => {
  const serie = [{ t: 1, d1: 0.1 }, { t: 2, d1: 0.45 }, { t: 3, d1: 0.2 }];
  const ibov = E.classificar('^BVSP', { px: 159800, d1: -0.25, priceAt: '2026-12-10T15:59:00Z', fonte: 'Profit', live: true }, AMBOS);
  const r = E.reversao(ibov, serie);
  assert.equal(r.de, 'alta');
  assert.equal(r.para, 'queda');
  assert.equal(r.extremo, 0.45);
  assert.match(r.texto, /virou: chegou a \+0,45% na sessão e agora marca -0,25%/);
  assert.equal(E.reversao(E.classificar('^BVSP', { px: 160500, d1: 0.3, priceAt: '2026-12-10T15:59:00Z', fonte: 'Profit', live: true }, AMBOS), serie), null);
});

test('Integração: Rádio (app e worker) usam a camada central e barram roteiro incoerente', () => {
  assert.match(etapa1Src, /DiarioEstadoMercado\.validarTexto\(/);
  assert.match(etapa1Src, /function classificarPulso\(/);
  assert.match(radioWorkerSrc, /import '\.\.\/\.\.\/src\/shared\/estado-mercado\.js'/);
  assert.match(radioWorkerSrc, /roteiro_incoerente/);
  assert.match(radioWorkerSrc, /FECHAMENTO ANTERIOR, não é movimento de agora/);
  const html = fs.readFileSync(path.join(raiz, 'src/index.html'), 'utf8');
  assert.ok(html.indexOf('src/shared/estado-mercado.js') > 0 && html.indexOf('src/shared/estado-mercado.js') < html.indexOf('src/intelligence/etapa1.js'));
  assert.match(fs.readFileSync(path.join(raiz, 'src/service-worker.js'), 'utf8'), /"src\/shared\/estado-mercado\.js"/);
});

test('13. Abertura de Nova York segue o horário de verão americano sozinha (card Movimentos fortes)', () => {
  // Dezembro (horário padrão): NY abre 11h30 de Brasília. 10h30 ainda é o pregão anterior.
  assert.equal(E.vistaEuaDoDia(ms('2026-12-11T13:30:00Z')), false, '10h30 BRT em dezembro: NY fechada');
  assert.equal(E.vistaEuaDoDia(ms('2026-12-11T14:40:00Z')), false, '11h40 BRT: dentro da folga de 20 min do atraso da fonte');
  assert.equal(E.vistaEuaDoDia(ms('2026-12-11T14:55:00Z')), true, '11h55 BRT: variação do dia');
  // Março de 2027: na sexta 12/03 ainda é horário padrão; a partir de 15/03 NY abre 10h30 de Brasília.
  assert.equal(E.vistaEuaDoDia(ms('2027-03-12T14:10:00Z')), false, '11h10 BRT antes do horário de verão: NY fechada');
  assert.equal(E.vistaEuaDoDia(ms('2027-03-15T13:55:00Z')), true, '10h55 BRT com horário de verão: NY aberta');
  // Fim de semana e feriado americano.
  assert.equal(E.vistaEuaDoDia(ms('2026-12-12T16:00:00Z')), false);
  assert.equal(E.vistaEuaDoDia(ms('2026-12-25T16:00:00Z')), false);
  // O worker de movimentos e o card usam a mesma regra (nada de hora fixa de Brasília).
  const fn = fs.readFileSync(path.join(raiz, 'supabase/functions/movimentos/index.ts'), 'utf8');
  assert.match(fn, /src\/shared\/estado-mercado\.js/);
  assert.match(fn, /VISTA_NY\.has\(ms\) && !nyDoDia\(\)/);
  assert.match(fn, /VISTA_NY\.has\(sym\) && !nyDoDia\(\)/);
  const card = fs.readFileSync(path.join(raiz, 'src/domains/layers/04-design-e-navegacao.js'), 'utf8');
  assert.match(card, /E\.vistaEuaDoDia\(t, 20\)/);
  assert.match(fs.readFileSync(path.join(raiz, 'src/app-layers.js'), 'utf8'), /E\.vistaEuaDoDia\(t, 20\)/);
});
