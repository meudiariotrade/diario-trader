/* v1446 — Cérebro central: testes das fases 2 a 16 (identidade, base de conhecimento, motor de eventos,
 * ligações com Research/Áurea/Conselho/Teses/Radar/Quant/Carteira/Macro, consolidador, painel, memória e ponta a ponta). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

/* localStorage em memória, antes de carregar os módulos. */
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), clear: () => mem.clear() };
globalThis.DiarioEvidenciasEngine = { PARES_ADR: { PETR4: { adr: 'PBR' }, PETR3: { adr: 'PBR' }, VALE3: { adr: 'VALE' }, ITUB4: { adr: 'ITUB' } } };

const A = require('../src/intelligence/central-ativos.js');
const KB = require('../src/intelligence/central-conhecimento.js');
const EV = require('../src/intelligence/central-eventos.js');
const MEM = require('../src/intelligence/central-memoria.js');
const M = require('../src/intelligence/central-modulos.js');
const C = require('../src/intelligence/central-consolidador.js');
const UI = require('../src/intelligence/central-ui.js');

const AGORA = Date.parse('2026-12-11T12:00:00-03:00');
const DIA = 864e5;
function limpar() { mem.clear(); KB.limparCache(); EV._limpar(); }

const POS = [{ tk: 'PETR4', q: 100, pm: 30, v: 3800, peso: 38, cl: 'acao', setor: 'Petróleo' }, { tk: 'WEGE3', q: 50, pm: 40, v: 2000, peso: 20, cl: 'acao', setor: 'Bens de capital' }];
const TESES = [{ id: 'ts-p', tk: 'PETR4', motivo: 'Caixa forte', invalida: 'Dívida acima de 2 vezes o Ebitda' }];
const RISCO = { ativos: [{ tk: 'PETR4', classe: 'acao', pesoValor: 38, pesoRisco: 52, volAnual: 32 }, { tk: 'WEGE3', classe: 'acao', pesoValor: 20, pesoRisco: 15, volAnual: 25 }], pares: [['PETR4', 'VALE3', 0.71]], sens: [{ id: 'dolar', nome: 'Dólar', beta: 0.4, r2: 0.3, fraca: false }], volCarteira: 18, var95Pct: 1.9, cvar95Pct: 2.6, drawdown: { pct: -8 }, usdPct: 10, alertas: [{ tipo: 'concentracao', nivel: 'alto', texto: 'PETR4 tem 38% da carteira' }], em: new Date(AGORA).toISOString() };
const PJ = { justo: 50, preco: 38, margem: 31.6, metodo: 'Graham', graham: 50, bazin: 45 };
const ROW = { pl: 4.2, pvp: 1.1, dy: 12.5, roe: 26, roic: 18, margem_liquida: 21, div_liq_ebitda: 1.3, payout: 45, setor: 'Petróleo', empresa: 'Petrobras' };

/* ---------------- Fase 2: identidade única ---------------- */
test('v1446 fase 2: ON, PN e ADR viram a mesma empresa; BDR fica ligado só por inferência', () => {
  limpar();
  assert.equal(A.idDe('PETR4'), 'BR:PETR');
  assert.equal(A.idDe('petr3.sa'), 'BR:PETR');
  const adr = A.identificar('PBR');
  assert.equal(adr.id, 'BR:PETR'); assert.equal(adr.ligacao, 'mapa');
  assert.equal(A.identificar('TAEE11').id, 'BR:TAEE');
  const bdr = A.identificar('AAPL34');
  assert.equal(bdr.id, 'BDR:AAPL'); assert.equal(bdr.ligacao, 'inferida');
  assert.equal(A.idDe('AAPL'), 'US:AAPL');
  assert.equal(A.idDe('BTCUSDT'), 'CR:BTC');
  assert.equal(A.idDe('^BVSP'), 'IDX:^BVSP');
  assert.deepEqual(A.tickersDe('PETR4').map((x) => x.tk), ['PBR', 'PETR3', 'PETR4']);
  assert.deepEqual(A.duplicados(['PETR4', 'PETR3', 'WEGE3', 'PBR']), [{ id: 'BR:PETR', tickers: ['PBR', 'PETR3', 'PETR4'] }]);
  const p = A.perfil('PBR', { pos: POS, teses: TESES });
  assert.equal(p.posicoes.length, 1); assert.equal(p.posicoes[0].pm, 30); assert.equal(p.teses[0].id, 'ts-p');
});

/* ---------------- Fase 3: base de conhecimento versionada ---------------- */
test('v1446 fase 3: item sem fonte ou natureza é recusado; IA é marcada como interpretação', () => {
  limpar();
  assert.equal(KB.registrar({ tk: 'PETR4', tipo: 'analise', natureza: 'dado_real' }).erro, 'sem fonte');
  assert.equal(KB.registrar({ tk: 'PETR4', tipo: 'analise', fonte: 'x' }).erro, 'natureza não informada');
  assert.equal(KB.registrar({ tk: 'PETR4', tipo: 'xpto', fonte: 'x', natureza: 'dado_real' }).erro, 'tipo inválido');
  const r = KB.registrar({ tk: 'PETR4', tipo: 'conselho', modulo: 'conselho', fonte: 'Revisão', natureza: 'dado_real', titulo: 'Parecer' }, { agora: AGORA });
  assert.equal(r.item.natureza, 'interpretacao_ia');
  assert.equal(r.item.validacao, 'nao_verificado');
  assert.equal(r.item.empresa, 'BR:PETR');
  assert.ok(r.item.coletadoEm && r.item.criadoEm);
});

test('v1446 fase 3: registro idempotente e versionado, com histórico preservado', () => {
  limpar();
  const it = { tk: 'PETR4', tipo: 'preco_justo', modulo: 'research', chave: 'pj', fonte: 'Research', natureza: 'estimativa', validacao: 'verificado', valor: { justo: 50 }, titulo: 'PJ' };
  assert.equal(KB.registrar(it, { agora: AGORA }).novo, true);
  const dup = KB.registrar(it, { agora: AGORA + 1000 });
  assert.equal(dup.mudou, false);
  const v2 = KB.registrar({ ...it, valor: { justo: 56 } }, { agora: AGORA + 2000 });
  assert.equal(v2.mudou, true); assert.equal(v2.item.versao, 2);
  const vs = KB.versoes('PETR3', 'pj');
  assert.equal(vs.length, 2); assert.equal(vs[0].valor.justo, 56); assert.equal(vs[1].valor.justo, 50);
  assert.equal(KB.ultimo('PBR', 'preco_justo').valor.justo, 56, 'ADR enxerga a mesma base da empresa');
});

/* ---------------- Fase 4: motor central de eventos ---------------- */
test('v1446 fase 4: roteamento pedido no projeto', () => {
  const rota = (ev) => EV.normalizar({ conf: 'oficial', impacto: 3, ativos: [{ tk: 'PETR4', carteira: true, tese: true, peso: 30 }], quando: AGORA, ...ev }).modulos;
  const tem = (L, xs) => xs.every((x) => L.includes(x));
  assert.ok(tem(rota({ tipo: 'resultado', titulo: 'Resultado do 3º trimestre' }), ['research', 'aurea', 'conselho']));
  assert.ok(tem(rota({ titulo: 'Petrobras emite debêntures e aumenta dívida' }), ['research', 'quant', 'conselho']));
  assert.ok(tem(rota({ titulo: 'Renúncia do CEO da companhia' }), ['aurea', 'research', 'conselho']));
  assert.ok(tem(rota({ tipoCentral: 'queda_preco', titulo: 'PETR4 caiu 8%' }), ['quant', 'teses']));
  assert.ok(tem(rota({ tipo: 'juros', titulo: 'Copom eleva a Selic' }), ['macro', 'quant', 'conselho']));
  assert.ok(tem(rota({ tipoCentral: 'ameaca_tese', titulo: 'Tese enfraquecida' }), ['radar', 'teses', 'research', 'conselho']));
});

test('v1446 fase 4: relevância e notícia de fonte única nunca vira alta; baixa relevância não aciona IA', () => {
  const alta = EV.normalizar({ tipo: 'resultado', conf: 'oficial', impacto: 3, titulo: 'Balanço', ativos: [{ tk: 'PETR4', tese: true, carteira: true, peso: 30 }] });
  assert.equal(alta.relevancia, 'alta');
  const imp = EV.normalizar({ tipo: 'noticia', conf: 'imprensa', impacto: 3, titulo: 'Rumor', ativos: [{ tk: 'PETR4', tese: true, carteira: true, peso: 30 }] });
  assert.equal(imp.relevancia, 'media');
  const baixa = EV.normalizar({ tipo: 'fato', conf: 'hipotese', impacto: 1, titulo: 'Algo', ativos: [{ tk: 'WEGE3' }] });
  assert.equal(baixa.relevancia, 'baixa');
  assert.ok(!baixa.modulos.includes('aurea') && !baixa.modulos.includes('conselho'));
});

test('v1446 fase 4: duplicado é ignorado, evidência nova reabre a análise e IA vira pedido (sem chamada)', async () => {
  limpar();
  const chamadas = [];
  EV.assinar('research', (ev) => { chamadas.push(['research', ev.chave]); return { resumo: 'ok' }; });
  EV.assinar('teses', () => ({ resumo: 'ok' }));
  const ev = { tipo: 'resultado', conf: 'oficial', impacto: 3, titulo: 'Resultado do 3T26', quando: AGORA, fonte: 'CVM', ativos: [{ tk: 'PETR4', carteira: true, tese: true, peso: 30 }] };
  const r1 = await EV.publicar(ev, { agora: AGORA });
  assert.equal(r1.aceito, true); assert.equal(r1.reanalise, false);
  assert.equal((await EV.publicar(ev, { agora: AGORA + 1000 })).motivo, 'duplicado');
  assert.equal((await EV.publicar({ ...ev, ativos: [{ tk: 'PETR3', carteira: true, tese: true, peso: 30 }] }, { agora: AGORA + 2000 })).motivo, 'duplicado', 'ON e PN são o mesmo evento');
  const r3 = await EV.publicar({ ...ev, nota: 'Balanço revisado pela empresa' }, { agora: AGORA + 3000 });
  assert.equal(r3.aceito, true); assert.equal(r3.reanalise, true);
  assert.equal(chamadas.length, 2);
  const L = EV.log();
  assert.equal(L[0].versao, 2); assert.equal(L[0].reanalise, true);
  const ped = EV.pedidos({ empresa: 'BR:PETR' });
  assert.deepEqual(ped.map((p) => p.modulo).sort(), ['aurea', 'conselho'], 'um pedido por módulo de IA, deduplicado');
  assert.equal(ped[0].eventos.length, 1);
  assert.equal(L[0].resultados.aurea.tentativas, 0, 'módulo de IA nunca é chamado pelo motor');
  assert.equal(EV.concluirPedido(ped[0].id, AGORA), true);
  assert.equal(EV.pedidos({ empresa: 'BR:PETR' }).length, 1);
  assert.equal((await EV.publicar({ titulo: 'x', ativos: [] }, { agora: AGORA })).motivo, 'nenhum ativo identificado');
});

test('v1446 fase 16: falha de um módulo não para os outros; tenta 3 vezes e reprocessa depois', async () => {
  limpar();
  let tent = 0, quebrado = true, teses = 0;
  EV.assinar('research', () => { tent++; if (quebrado) throw new Error('fora do ar'); return { resumo: 'voltou' }; });
  EV.assinar('teses', () => { teses++; return { resumo: 'ok' }; });
  EV.assinar('quant', () => ({ resumo: 'ok' }));
  await EV.publicar({ titulo: 'Aumento da dívida', conf: 'oficial', impacto: 2, quando: AGORA, ativos: [{ tk: 'PETR4', tese: true }] }, { agora: AGORA });
  await EV.publicar({ tipo: 'resultado', titulo: 'Resultado WEG', conf: 'oficial', impacto: 2, quando: AGORA, ativos: [{ tk: 'WEGE3', tese: true }] }, { agora: AGORA });
  assert.equal(tent, 6, '3 tentativas por evento');
  assert.equal(teses, 2, 'teses rodou nos dois eventos mesmo com research quebrado');
  const L = EV.log();
  assert.equal(L[1].resultados.research.ok, false); assert.equal(L[1].resultados.quant.ok, true);
  quebrado = false;
  const r = await EV.reprocessarFalhas({ agora: AGORA + 1000 });
  assert.equal(r.reprocessados, 2);
  assert.equal(EV.log()[0].resultados.research.ok, true);
});

/* ---------------- Fase 5: Research como referência ---------------- */
test('v1446 fase 5: preço justo oficial reaproveitado; mudança grande propaga como evento', async () => {
  limpar();
  const f = M.fundamental('PETR4', { precoJusto: PJ, row: ROW });
  assert.equal(f.precoJusto.justo, 50); assert.equal(f.indicadores.div_liq_ebitda, 1.3); assert.equal(f.indicadores.roe, 26);
  assert.equal(M.fundamental('XPTO3', { precoJusto: null, row: null }).disponivel, false);
  const r1 = await M.sincronizarResearch('PETR4', { precoJusto: PJ, row: ROW, agora: AGORA });
  assert.equal(r1.mudou, false);
  const r2 = await M.sincronizarResearch('PETR4', { precoJusto: { ...PJ, justo: 52, margem: 36.8 }, row: ROW, agora: AGORA + DIA });
  assert.equal(r2.mudou, false, 'variação de 4% não é mudança relevante');
  const r3 = await M.sincronizarResearch('PETR4', { precoJusto: { ...PJ, justo: 40, margem: 5.2 }, row: ROW, agora: AGORA + 2 * DIA });
  assert.equal(r3.mudou, true);
  assert.equal(EV.log()[0].tipo, 'valuation');
  assert.equal(KB.versoes('PETR4', 'pj:BR:PETR:PETR4').length, 3);
  const prev = MEM.registros().filter((x) => x.tipo === 'previsao' && x.origem === 'research:preco_justo');
  assert.equal(prev.length, 1, 'previsão de preço registrada uma vez, sem duplicar enquanto aberta');
});

/* ---------------- Fase 6: Áurea investigadora ---------------- */
test('v1446 fase 6: notícia desmentida por comunicado oficial vira contraditória; preço divergente é apontado', () => {
  const itens = [
    { tipo: 'noticia', conf: 'imprensa', titulo: 'Petrobras vai vender refinaria', quando: '2026-12-08', ativos: [{ tk: 'PETR4' }], fonte: 'Jornal' },
    { tipo: 'comunicado', conf: 'oficial', titulo: 'Petrobras esclarece notícia sobre refinaria', quando: '2026-12-09', ativos: [{ tk: 'PETR3' }], fonte: 'CVM' },
    { tipo: 'noticia', conf: 'imprensa', titulo: 'WEG amplia fábrica', quando: '2026-12-08', ativos: [{ tk: 'WEGE3' }], fonte: 'Site' },
  ];
  const r = M.conferirFontes(itens, { precoVivo: 30, precoResearch: 38 });
  assert.equal(r.itens[0].validacao, 'contraditorio');
  assert.equal(r.itens[1].validacao, 'verificado');
  assert.equal(r.itens[2].validacao, 'fonte_unica');
  assert.equal(r.contradicoes.length, 2);
  assert.match(r.contradicoes[1].texto, /desatualizad/);
});

/* ---------------- Fase 7: Conselho ---------------- */
const REV = (sits, extra = {}) => ({ em: AGORA - 5 * DIA, ia: true, pareceres: Object.entries(sits).map(([id, situacao]) => ({ id, situacao, leitura: id + ' ' + situacao, evidencias: ['e1'] })), divergencias: [], concordancias: [], ...extra });
test('v1446 fase 7: confronto não fabrica consenso', () => {
  const div = M.confrontar(REV({ graham: 'confirma', munger: 'enfraquece', dalio: 'sem_dados' }, { divergencias: [{ a: 'graham', b: 'munger', tema: 'dívida', por_que: 'leituras diferentes do caixa' }] }));
  assert.equal(div.tipo, 'divergencia'); assert.match(div.conclusao, /Sem consenso/);
  assert.deepEqual(div.semDados, ['Dalio']); assert.equal(div.motivos[0].tema, 'dívida');
  assert.equal(div.independentes.length, 3);
  assert.equal(M.confrontar(REV({ graham: 'confirma', munger: 'sem_dados' })).tipo, 'opiniao_unica');
  assert.equal(M.confrontar(REV({ graham: 'confirma', helmer: 'mantem' })).tipo, 'consenso_favoravel');
  assert.equal(M.confrontar(REV({})).tipo, 'sem_dados');
});

test('v1446 fase 7: os 7 recebem o mesmo pacote; o worker aceita e limpa o campo central', async () => {
  const o = { precoJusto: PJ, row: ROW, radar: [{ tipo: 'noticia', conf: 'imprensa', titulo: 'Rumor de venda', quando: '2026-12-08', ativos: [{ tk: 'PETR4' }] }], teses: TESES, resultadoTese: null, preco: null };
  const p = M.pacoteConselho('PETR4', o);
  assert.equal(p.precoJusto.justo, 50); assert.equal(p.eventos[0].validacao, 'fonte_unica');
  const txt = M.textoConselho('PETR4', o);
  assert.match(txt, /NÃO confirmado/); assert.match(txt, /Preço justo oficial/);
  const W = await import(path.join(__dirname, '../cloudflare/diario-screeners/aurea-tese-v1439.mjs'));
  const ce = W.normalizarCentralV1446({ ...p, indicadores: { ...p.indicadores, '<x>': 1 }, eventos: [...p.eventos, { titulo: 'x', validacao: 'inventada' }] });
  assert.equal(ce.precoJusto.justo, 50);
  assert.ok(!('<x>' in ce.indicadores));
  assert.ok(ce.eventos.every((e) => ['verificado', 'corroborado', 'fonte_unica', 'contraditorio', 'hipotese', 'nao_verificado'].includes(e.validacao)));
  assert.equal(W.normalizarCentralV1446(null), null);
  const ex = W.extrasParecerV1446({ favoraveis: ['a', 'b', 'c', 'd'], horizontes: { curto: 'positivo', medio: 'xyz' }, confianca: 'alta' }, (s, n) => String(s).slice(0, n));
  assert.equal(ex.favoraveis.length, 3); assert.equal(ex.horizontes.curto, 'positivo'); assert.ok([undefined, 'sem_dados'].includes(ex.horizontes.medio), 'horizonte inválido não passa'); assert.equal(ex.confianca, 'alta');
});

/* ---------------- Fase 8: monitor de teses ---------------- */
test('v1446 fase 8: os 5 estados, separando atenção de mudança na tese', () => {
  const t = TESES[0], e = (itens, conselho) => M.estadoTese('PETR4', { tese: { ...t, conselho }, resultadoTese: itens ? { itens, em: '2026-12-10' } : null });
  assert.equal(e([{ tipo: 'invalida', nivel: 'alto', texto: 'Dívida passou de 2 vezes' }]).estado, 'potencialmente_invalidada');
  assert.equal(e([{ tipo: 'endividamento', nivel: 'alto', texto: 'Dívida subiu' }]).estado, 'enfraquecida');
  assert.equal(e([{ tipo: 'valuation', nivel: 'medio', texto: 'Margem caiu' }]).estado, 'sob_pressao');
  assert.equal(e([{ tipo: 'confirma', nivel: 'info', texto: 'ROE acima do mínimo' }]).estado, 'fortalecida');
  const at = e([{ tipo: 'agenda', nivel: 'medio', texto: 'Balanço em 5 dias' }]);
  assert.equal(at.estado, 'inalterada'); assert.equal(at.atencao[0], 'Balanço em 5 dias'); assert.equal(at.mudaTese.length, 0);
  assert.equal(M.estadoTese('WEGE3', { teses: TESES }).estado, 'sem_tese');
  assert.equal(e([], REV({ graham: 'enfraquece', munger: 'invalida' })).estado, 'potencialmente_invalidada');
});

/* ---------------- Fase 9 + 16: radar ligado de ponta a ponta ---------------- */
test('v1446 fase 9 e 16: evento do radar percorre research, quant, teses e carteira e gera pedidos de IA', async () => {
  limpar();
  const o = { pos: POS, teses: TESES, risco: RISCO, precoJusto: PJ, row: ROW, resultadoTese: null };
  M.conectar(o);
  const itens = [
    { id: 'r1', origem: 'cvm', tipo: 'resultado', titulo: 'Petrobras divulga resultado do 3T26', quando: '2026-12-10T19:00:00-03:00', conf: 'oficial', impacto: 3, nivel: 'alta', fonte: 'CVM', ativos: [{ tk: 'PETR4', ligacao: 'direta', carteira: true, tese: true, peso: 38 }] },
    { id: 'r1b', origem: 'cvm', tipo: 'comunicado', titulo: 'Petrobras aprova emissão de debêntures', quando: '2026-12-10T20:00:00-03:00', conf: 'oficial', impacto: 2, nivel: 'alta', fonte: 'CVM', ativos: [{ tk: 'PETR3', ligacao: 'direta', carteira: true, tese: true, peso: 38 }] },
    { id: 'r2', origem: 'agenda', tipo: 'resultado', titulo: 'Balanço da WEG', quando: '2027-01-20', conf: 'agenda', impacto: 2, nivel: 'media', futuro: true, ativos: [{ tk: 'WEGE3', carteira: true }] },
    { id: 'r3', origem: 'noticia', tipo: 'noticia', titulo: 'Nota solta', quando: '2026-12-10', conf: 'hipotese', impacto: 1, nivel: 'baixa', ativos: [{ tk: 'ABCD3' }] },
  ];
  const r = await M.alimentarDoRadar({ itens, agora: AGORA });
  assert.deepEqual([r.lidos, r.aceitos, r.processados], [4, 2, 2], 'agenda futura e nota solta fora da carteira não entram');
  const [l, res] = EV.log();
  assert.equal(l.tipo, 'divida'); assert.equal(res.tipo, 'resultado');
  for (const m of ['research', 'quant', 'teses', 'carteira']) assert.equal(l.resultados[m].ok, true, m);
  for (const m of ['research', 'teses', 'carteira']) assert.equal(res.resultados[m].ok, true, 'resultado ' + m);
  assert.equal(res.resultados.aurea.tentativas, 0);
  assert.match(l.resultados.quant.resumo, /38% da carteira em valor e 52% do risco/);
  assert.match(l.resultados.teses.resumo, /não muda a tese sozinho/);
  assert.deepEqual(EV.pedidos({ empresa: 'BR:PETR' }).map((p) => p.modulo).sort(), ['aurea', 'conselho']);
  assert.equal(EV.pedidos({ modulo: 'conselho' })[0].eventos.length, 2, 'dois eventos da mesma empresa num só pedido');
  assert.equal(KB.linha('PETR4', { tipo: 'evento' })[0].validacao, 'verificado');
  assert.equal(KB.linha('PETR4', { tipo: 'risco' }).length, 1);
  assert.equal((await M.alimentarDoRadar({ itens, agora: AGORA + 1000 })).aceitos, 0, 'segunda leitura do radar não duplica');
});

/* ---------------- Fase 10: Quant ---------------- */
test('v1446 fase 10: risco vem do motor único; queda vira desvios-padrão', () => {
  const r = M.riscoAtivo('PETR3', { risco: RISCO, pos: POS, teses: [] });
  assert.equal(r.pesoValor, 38); assert.equal(r.pares[0].com, 'VALE3'); assert.equal(r.consolidado.var95Pct, 1.9);
  assert.equal(M.riscoAtivo('PETR4', { risco: null }).disponivel, false);
  const i = M.impactoEvento({ tipo: 'queda_preco', empresas: ['BR:PETR'], ativos: [{ tk: 'PETR4', empresa: 'BR:PETR' }], valor: { variacaoPct: -8 } }, { risco: RISCO, pos: POS, teses: [] });
  assert.match(i.linhas[0], /desvios-padrão diários/);
});

/* ---------------- Fase 11: Carteira ---------------- */
test('v1446 fase 11: visão por ativo e impacto na carteira, sem operação', () => {
  const o = { pos: POS, teses: TESES, risco: RISCO, precoJusto: PJ, row: ROW, preco: { px: 40, fonte: 'B3' }, resultadoTese: { itens: [{ tipo: 'endividamento', nivel: 'alto', texto: 'Dívida subiu' }] }, radar: [{ titulo: 'Resultado fraco', nivel: 'alta', ativos: [{ tk: 'PETR4', carteira: true, peso: 38 }] }] };
  const v = M.visaoAtivo('PETR4', o);
  assert.equal(v.posicao.pm, 30); assert.equal(v.margemPct, 25); assert.equal(v.precoJusto, 50);
  assert.equal(v.alertas[0].nivel, 'alto');
  const ic = M.impactoCarteira(o);
  assert.equal(ic.pesoComEventoAlto, 38); assert.equal(ic.ativos[0].tk, 'PETR4');
  const src = fs.readFileSync(path.join(__dirname, '../src/intelligence/central-modulos.js'), 'utf8');
  assert.doesNotMatch(src, /\b(enviarOrdem|comprar\(|vender\(|executarOrdem)/);
});

/* ---------------- Fase 12: macro ---------------- */
test('v1446 fase 12: macro distingue causa, correlação e hipótese', async () => {
  limpar();
  const macro = { brasil: { dolar_ptax: { valor: 5.6, anterior: 5.3, data: '2026-12-10' }, selic_meta: { valor: 15, anterior: 15, data: '2026-12-10' } }, mundo: {} };
  const L = M.leituraMacro({ macro });
  assert.equal(L.mudancas.length, 1); assert.equal(L.mudancas[0].k, 'dolar_ptax');
  const pos = [...POS, { tk: 'IVVB11', q: 1, v: 100, cl: 'etf', setor: '' }];
  globalThis.DiarioRiscoCarteira = { classificar: (p) => ({ moeda: p.tk === 'IVVB11' ? 'USD' : 'BRL' }) };
  try {
    const af = M.afetadosMacro(L.mudancas[0], { pos, risco: RISCO });
    const nat = Object.fromEntries(af.map((x) => [x.alvo, x.natureza]));
    assert.equal(nat['Carteira inteira'], 'correlacao');
    assert.equal(nat.IVVB11, 'causal');
    assert.equal(nat.PETR4, 'hipotese');
    assert.ok(!('WEGE3' in nat));
    const r = await M.publicarMacro({ macro, pos, risco: RISCO, agora: AGORA });
    assert.equal(r.publicados, 1);
    assert.equal((await M.publicarMacro({ macro, pos, risco: RISCO, agora: AGORA + 1000 })).publicados, 0, 'mesma leitura não repete');
    assert.equal(KB.linha('IDX:MACRO', { tipo: 'macro' }).length, 1);
  } finally { delete globalThis.DiarioRiscoCarteira; }
});

/* ---------------- Fase 13: consolidador e painel executivo ---------------- */
test('v1446 fase 13: 13 respostas com fonte, confiança e sem recomendação', async () => {
  limpar();
  const o = { pos: POS, teses: [{ ...TESES[0], conselho: REV({ graham: 'confirma', munger: 'enfraquece' }), acompanhar: [] }], risco: RISCO, precoJusto: PJ, row: ROW, preco: { px: 40, fonte: 'B3' }, resultadoTese: { itens: [{ tipo: 'valuation', nivel: 'medio', texto: 'Margem caiu' }], em: '2026-12-10' }, radar: [{ tipo: 'comunicado', conf: 'oficial', titulo: 'Fato relevante', quando: '2026-12-10', nivel: 'alta', ativos: [{ tk: 'PETR4', carteira: true }] }], agora: AGORA };
  await M.sincronizarResearch('PETR4', o);
  const c = C.consolidar('PETR4', o);
  assert.equal(c.perguntas.length, 13);
  for (const k of c.perguntas) assert.ok(c.respostas[k] && c.respostas[k].texto, k);
  assert.match(c.respostas.fundamentos.texto, /1,3 vezes o Ebitda/);
  assert.match(c.respostas.preco.nota, /não é recomendação/);
  assert.match(c.respostas.conselho.texto, /Sem consenso/);
  assert.equal(c.respostas.tese.estado, 'sob_pressao');
  assert.equal(c.confianca, 'alta');
  assert.doesNotMatch(JSON.stringify(c), /\b(compre|venda já|recomendamos)\b/i);
  const vazio = C.consolidar('ZZZZ3', { pos: [], teses: [], risco: null, precoJusto: null, row: null, preco: null, radar: [] });
  assert.equal(vazio.confianca, 'baixa'); assert.ok(vazio.lacunas.includes('fundamentos'));
});

test('v1446 painel executivo: só lê risco, teses, Conselho, radar e laboratório', () => {
  limpar();
  localStorage.setItem('lab1445:tk', 'VALE3');
  globalThis.DiarioRiscoCarteira = { exposicao: () => ({ porAtivo: [{ tk: 'PETR4', peso: 38 }], alertas: [{ nivel: 'alto', texto: 'PETR4 tem 38% da carteira' }] }), ultimo: () => RISCO };
  try {
    const p = C.painelExecutivo({ pos: POS, teses: TESES, risco: RISCO, resultadoTese: { itens: [{ tipo: 'invalida', nivel: 'alto', texto: 'Dívida passou do limite' }] }, radarResumo: { alta: 2, total: 9 }, radar: [{ titulo: 'Resultado', nivel: 'alta', ativos: [{ tk: 'PETR4', carteira: true }] }], agora: AGORA });
    assert.equal(p.estados.potencialmente_invalidada, 1);
    assert.equal(p.prioridades[0].nivel, 'alto');
    assert.deepEqual(p.semConselho, ['PETR4']);
    assert.equal(p.radar.alta, 2); assert.equal(p.risco.var95Pct, 1.9); assert.equal(p.laboratorio.tk, 'VALE3');
    const h = UI.htmlPainel({ pos: POS, teses: TESES, risco: RISCO, resultadoTese: null, radarResumo: { alta: 2, total: 9 }, radar: [] });
    assert.match(h, /Resumo executivo/); assert.match(h, /aria-label="Prioridades"/); assert.match(h, /até 1,9%/);
    assert.equal(UI.htmlPainel({ pos: [], teses: [] }), '');
  } finally { delete globalThis.DiarioRiscoCarteira; }
});

/* ---------------- Fase 14: memória e aprendizado ---------------- */
test('v1446 fase 14: sem olhar o futuro, resultado só se acrescenta e inconclusiva conta', () => {
  limpar();
  assert.equal(MEM.registrarPrevisao({ origem: 'x', categoria: 'preco', tk: 'PETR4', direcao: 'alta', horizonteDias: 30, referencia: { preco: 40, data: new Date(AGORA + DIA).toISOString() } }, { agora: AGORA }).erro, 'referência posterior ao registro');
  const a = MEM.registrarPrevisao({ origem: 'research:preco_justo', categoria: 'preco', tk: 'PETR4', direcao: 'alta', horizonteDias: 30, referencia: { preco: 40, data: new Date(AGORA).toISOString() } }, { agora: AGORA });
  const b = MEM.registrarPrevisao({ origem: 'research:preco_justo', categoria: 'preco', tk: 'WEGE3', direcao: 'alta', horizonteDias: 30, referencia: { preco: 40, data: new Date(AGORA).toISOString() } }, { agora: AGORA });
  assert.ok(a.nova && b.nova);
  /* ponto anterior ao registro é ignorado (sem vazamento) */
  const series = { PETR4: [{ t: AGORA - DIA, c: 80 }, { t: AGORA + 31 * DIA, c: 44 }], WEGE3: [{ t: AGORA - DIA, c: 99 }] };
  assert.equal(MEM.avaliar({ series }, { agora: AGORA + 20 * DIA }).avaliadas, 0, 'antes do prazo, nada é avaliado');
  const r = MEM.avaliar({ series }, { agora: AGORA + 45 * DIA });
  const st = Object.fromEntries(r.novos.map((x) => [x.tk, x.status]));
  assert.deepEqual(st, { PETR4: 'acerto', WEGE3: 'inconclusivo' });
  assert.equal(MEM.avaliar({ series }, { agora: AGORA + 60 * DIA }).avaliadas, 0, 'resultado não é reavaliado');
  const m = MEM.metricas()[0];
  assert.equal(m.acerto, 1); assert.equal(m.inconclusivo, 1); assert.equal(m.taxa, null); assert.match(m.aviso, /Amostra pequena/);
  assert.match(MEM.aprendizado().regra, /nenhuma regra financeira é alterada/);
  assert.equal(MEM.verificar().ok, true);
  /* alteração retroativa é detectada */
  const k = 'central-memoria-v1446:local', L = JSON.parse(localStorage.getItem(k));
  L.find((x) => x.tipo === 'resultado' && x.tk === 'WEGE3').status = 'acerto';
  localStorage.setItem(k, JSON.stringify(L));
  assert.equal(MEM.verificar().ok, false);
});

/* ---------------- Fase 15: tela ---------------- */
test('v1446 fase 15: visão integrada na ficha com resumo, 13 respostas e ações por toque', async () => {
  limpar();
  const o = { pos: POS, teses: [{ ...TESES[0], conselho: REV({ graham: 'confirma', munger: 'enfraquece' }) }], risco: RISCO, precoJusto: PJ, row: ROW, preco: { px: 40, fonte: 'B3' }, resultadoTese: null, radar: [] };
  const h = UI.htmlEmpresa('PETR4', o);
  assert.match(h, /As 13 respostas/); assert.match(h, /Os 7 especialistas/);
  assert.match(h, /data-ct-tese="ts-p"/); assert.match(h, /Pedir revisão do Conselho/);
  assert.match(h, /data-fa-ir="hist"/);
  assert.match(h, /Conteúdo gerado por IA/);
  assert.doesNotMatch(h, /<script/i);
  const x = UI.htmlEmpresa('<img src=x onerror=1>', { pos: [], teses: [], risco: null, precoJusto: null, row: null, preco: null, radar: [] });
  assert.doesNotMatch(x, /<img/);
});

test('v1446 fase 15: scripts registrados na página, no cache offline e ligados à ficha, ao Início e ao Conselho', () => {
  const raiz = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(raiz, 'src/index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(raiz, 'src/service-worker.js'), 'utf8');
  const ordem = ['central-ativos', 'central-conhecimento', 'central-eventos', 'central-memoria', 'central-modulos', 'central-consolidador', 'central-ui'];
  let ult = -1;
  for (const n of ordem) {
    const i = html.indexOf(`src/intelligence/${n}.js`);
    assert.ok(i > ult, n + ' na ordem certa'); ult = i;
    assert.ok(sw.includes(`"src/intelligence/${n}.js"`), n + ' no service worker');
  }
  assert.match(fs.readFileSync(path.join(raiz, 'src/shared/ficha-ativo.js'), 'utf8'), /sec\('central','Visão integrada'/);
  assert.match(fs.readFileSync(path.join(raiz, 'src/shared/painel-carteira.js'), 'utf8'), /DiarioCentralUI\?\.htmlPainel/);
  assert.match(fs.readFileSync(path.join(raiz, 'src/shared/conselho-debate-v1363.js'), 'utf8'), /CONTEXTO COMPARTILHADO \(CÉREBRO CENTRAL\)/);
  assert.match(fs.readFileSync(path.join(raiz, 'src/portfolio/teses-monitor.js'), 'utf8'), /central: contextoCentral\(t\.tk\)/);
  for (const n of ordem) {
    const src = fs.readFileSync(path.join(raiz, `src/intelligence/${n}.js`), 'utf8');
    assert.doesNotMatch(src, /setInterval\(|\bfetch\(|\.from\(['"]|XMLHttpRequest|\.rpc\(/, n + ' sem polling e sem rede');
  }
});
