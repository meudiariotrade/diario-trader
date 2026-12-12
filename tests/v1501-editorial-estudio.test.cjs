// v1501 · Bom Dia e Fechamento do Estúdio e Revista da Semana do app com o mesmo contexto editorial da Rádio (v1493):
// memória entre edições, hipóteses com estado conferido, pontos do Ibov, estudos com amostra, sentimento e sazonalidade
// na hora certa. Sem dado, a seção some com aviso. Node puro, sem navegador.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const R = path.join(__dirname, '..');
const ler = (p) => fs.readFileSync(path.join(R, p), 'utf8');

/* ---------- ambiente mínimo do navegador ---------- */
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
globalThis.SESS = { uid: 'u1501' };
globalThis.fetch = async () => ({ ok: false, json: async () => null }); // nenhuma ida à rede nos testes

const CE = require(path.join(R, 'src/intelligence/contexto-editorial.js'));
const H = require(path.join(R, 'src/intelligence/radio-hipoteses.js'));
const EST = require(path.join(R, 'src/intelligence/estudos-contrato.js'));
const ED = require(path.join(R, 'src/intelligence/editorial-estudio-v1501.js'));
globalThis.DiarioContextoEditorial = CE;
globalThis.DiarioRadioHipoteses = H;

const SP = (iso) => Date.parse(iso); // horários em UTC; Brasília = UTC−3
function limpar() {
  mem.clear();
  CE._limpar(); EST._limpar(); ED._limpar();
  delete globalThis.DiarioIndicesB3; delete globalThis.DiarioSazonalidade; delete globalThis.DiarioPublico; delete globalThis.DiarioEstudos;
}
/* Resultado do calcIndice (Índices B3) com as gigantes pesando mais em pontos. */
function calcIbov({ pts = 812, varPct = 0.64 } = {}) {
  const itens = [
    { t: 'VALE3', pts: 420, v: 2.1 }, { t: 'PETR4', pts: 310, v: 1.6 }, { t: 'ITUB4', pts: 150, v: 0.9 },
    { t: 'MGLU3', pts: -8, v: -6.2 }, { t: 'BBDC4', pts: -60, v: -0.8 },
  ];
  return { pts, var: varPct, nivel: 128000, cobertura: 98, itens, pos: itens.filter((x) => x.pts > 0), neg: itens.filter((x) => x.pts < 0).reverse(), top3: itens.slice(0, 3), concentracao3: 93, altas: 3, baixas: 2 };
}
function mocks({ ibovAt, sent = { b3: { valor: 45, rotulo: 'Medo', ontem: 30, data: '2026-12-01', fonte: 'Pulso B3' }, eua: { valor: 62, rotulo: 'Ganância', ontem: 60, data: '2026-12-01', fonte: 'CNN' } }, sazN = 20, cobertura = 98, chamadas } = {}) {
  globalThis.DiarioIndicesB3 = { contribuicaoIbov: async () => { if (chamadas) chamadas.ibov++; const c = calcIbov(); c.cobertura = cobertura; return { calc: c, at: ibovAt, rotulo: 'FECHADO', data: '2026-11-28' }; } };
  globalThis.DiarioPublico = { peek: () => sent, get: async () => sent };
  globalThis.DiarioSazonalidade = {
    contexto: async (tk, o) => ({ tk, nome: tk, unidade: '%', janela: { de: '2005-01-31', ate: '2024-12-31' }, fonte: 'Yahoo Finance',
      mes: { numero: o.mes, nome: 'dezembro', n: sazN, media: tk === 'USDBRL' ? -0.004 : 0.012, mediana: tk === 'USDBRL' ? -0.006 : 0.015, pctAlta: 65 } }),
  };
  globalThis.DiarioEstudos = EST;
}
function publicarEstudo(estudo, agora, n = 24) {
  const vals = Array.from({ length: n }, (_, i) => (i % 3 === 0 ? -0.4 : 0.6));
  EST.publicar(EST.deEvento(estudo, vals, { ativo: 'IBOV', janela: 'dia da decisão', periodo: '2010 a 2026', fonte: 'Terminal', calculadoEm: agora - 864e5 }));
}
function hipotese(ativo, frase, dir, minutosAntes, agora, edicao = 'abertura', hora = '08:10', px = 130000) {
  const at = agora - minutosAntes * 6e4;
  return H.registrar([{ ativo, hipotese: frase, confirma: { direcao: dir, pct: 0.5 }, invalida: { direcao: dir === 'alta' ? 'queda' : 'alta', pct: 0.5 } }],
    { edicao, hora, precos: { [ativo]: { px, at: at - 6e4 } }, agora: at }).registradas[0];
}
const ids = (m) => m.secoes.map((s) => s.id);
const sec = (m, id) => (m.secoes.find((s) => s.id === id) || { linhas: [] }).linhas.join('\n');

/* ---------- Bom Dia ---------- */
test('Bom Dia: memória do Fechamento anterior, hipóteses do dia, pontos do pregão anterior, estudo, sentimento e sazonalidade no 2º pregão', async () => {
  limpar();
  const agora = SP('2026-12-02T11:30:00Z'); // quarta 02/12, 08:30 em Brasília (2º pregão do mês)
  mocks({ ibovAt: SP('2026-12-01T20:10:00Z') });
  publicarEstudo('copom', agora);
  ED.registrar({ tipo: 'fechamento', dia: '2026-12-01', ibov: { pontos: 812, variacao: 0.64, sessao: '2026-12-01' } }, { agora: SP('2026-12-01T21:40:00Z'), manchete: 'Ibovespa fecha em alta' });
  localStorage.setItem('dt-radio-hist-v1406:u1501', JSON.stringify([{ em: '2026-12-02T11:05:00Z', programa: 'abertura', programaNome: 'Abertura', hora: '08:05', manchete: 'Abertura · Apetite a risco moderado', roteiro: 'texto' }]));
  hipotese('IBOV', 'Ibovespa sustenta alta acima de 0,5% na abertura', 'alta', 20, agora);
  const editorial = await ED.coletar({ tipo: 'diario', agora });
  assert.equal(editorial.ibov.sessao, '2026-12-01');
  assert.equal(editorial.sazonalidade.length, 3, 'Brasil (Ibov, dólar) e EUA (S&P 500)');
  const agenda = [{ em: '2026-12-02T21:30:00Z', t: 'Decisão do Copom (Selic)' }];
  const m = ED.montar('bomdia', { editorial, agenda }, { agora });
  assert.deepEqual(ids(m), ['memoria', 'hipoteses', 'ibov', 'estudos', 'sentimento', 'sazonalidade']);
  assert.deepEqual(m.avisos, []);
  assert.match(sec(m, 'memoria'), /No Fechamento de 01\/12 \(gerado às 18:40\): Ibovespa fecha em alta\./);
  assert.match(sec(m, 'memoria'), /somou 812 pontos \(\+0,64%\)/);
  assert.match(sec(m, 'memoria'), /Na Rádio das 08:05 \(Abertura\)/);
  assert.match(sec(m, 'hipoteses'), /IBOV: Ibovespa sustenta alta.*Resultado: em aberto\./);
  assert.match(sec(m, 'ibov'), /Pregão de 01\/12 · cobertura de 98% do índice/);
  assert.match(sec(m, 'ibov'), /Quem mais somou pontos: VALE3 \+420 pontos/);
  assert.match(sec(m, 'ibov'), /maior queda em percentual foi MGLU3.*quem mais pesou no índice foi BBDC4/);
  assert.match(sec(m, 'estudos'), /24 casos de 2010 a 2026 \(confiança alta/);
  assert.match(sec(m, 'sentimento'), /B3 está em 45, medo, ante 30 no dia anterior/);
  assert.match(sec(m, 'sazonalidade'), /Ibovespa \(Brasil\): subiu em 13 de 20 dezembros \(2005 a 2024\), mediana de \+1,5% e média de \+1,2%/);
  assert.match(sec(m, 'sazonalidade'), /S&P 500 \(EUA\)/);
  assert.match(sec(m, 'sazonalidade'), /Frequência do passado, não previsão/);
  assert.equal(m.hipIds.length, 1);
  // Texto do WhatsApp: título em negrito com a natureza do dado.
  const T = ED.texto(m);
  assert.ok(T.includes('*Quem mexeu no Ibovespa no pregão anterior (pontos) · cálculo do app*'));
  assert.ok(T.includes('*Sazonalidade de dezembro (Brasil e EUA) · estatística histórica*'));

  // O gerador do Estúdio usa o mesmo contexto e grava a edição da manhã (memória para o Fechamento).
  globalThis.DiarioEditorialEstudio = ED;
  const teses = require(path.join(R, 'src/analysis/research-teses-quant.js'));
  const bd = teses.gerarBomDiaMercado({ macro: { agenda }, editorial }, new Date(agora));
  assert.match(bd.textoWhatsapp, /\*Hipóteses do dia \(placar da Rádio\) · hipóteses\*/);
  assert.match(bd.textoWhatsapp, /Pregão de 01\/12/);
  assert.ok(bd.textoWhatsapp.indexOf('Quem mexeu no Ibovespa') < bd.textoWhatsapp.indexOf('Bom Dia Mercado (informativo'), 'contexto antes da assinatura');
  const rec = ED.edicoes().find((x) => x.tipo === 'bomdia' && x.dia === '2026-12-02');
  assert.equal(rec.hora, '08:30');
  assert.equal(rec.hipIds.length, 1);
  assert.equal(rec.sentB3, 45);
  delete globalThis.DiarioEditorialEstudio;
});

test('Bom Dia com o pregão de hoje já andando: pontos ficam para o Fechamento; gerado depois do meio-dia não vira edição da manhã', async () => {
  limpar();
  const agora = SP('2026-12-16T16:00:00Z'); // 13h em Brasília, fora da janela da sazonalidade
  mocks({ ibovAt: SP('2026-12-16T15:55:00Z') });
  const editorial = await ED.coletar({ tipo: 'diario', agora });
  assert.equal(editorial.sazonalidade, undefined, 'sazonalidade só nos 3 primeiros pregões');
  const m = ED.montar('bomdia', { editorial }, { agora });
  assert.ok(!ids(m).includes('ibov'));
  assert.ok(m.avisos.some((a) => /pregão de hoje já começou/.test(a)));
  assert.equal(ED.registrar(m, { agora, manchete: 'x' }), false);
  assert.equal(ED.edicoes().length, 0);
});

/* ---------- Fechamento ---------- */
test('Fechamento: retrospectiva das hipóteses do Bom Dia do mesmo dia com o estado conferido, memória e pontos de hoje', async () => {
  limpar();
  const manha = SP('2026-12-02T11:30:00Z');
  mocks({ ibovAt: SP('2026-12-01T20:10:00Z') });
  const h1 = hipotese('IBOV', 'Ibovespa sustenta alta acima de 0,5% na abertura', 'alta', 20, manha);
  const edBD = await ED.coletar({ tipo: 'diario', agora: manha });
  const bd = ED.montar('bomdia', { editorial: edBD }, { agora: manha });
  ED.registrar(bd, { agora: manha, manchete: 'Bolsas da Ásia têm sessão mista' });
  // Depois do Bom Dia, a Rádio registra outra hipótese (12:00) e o app confere as duas com preços do Pulso.
  const meioDia = SP('2026-12-02T15:00:00Z');
  hipotese('USD/BRL', 'Dólar recua abaixo de 5,40 com fluxo estrangeiro', 'queda', 0, meioDia, 'boletim', '12:00', 5.45);
  H.conferir({ IBOV: { px: 130000 * 1.007, at: SP('2026-12-02T17:00:00Z') }, 'USD/BRL': { px: 5.45 * 1.006, at: SP('2026-12-02T17:00:00Z') } }, { agora: SP('2026-12-02T17:01:00Z') });

  const agora = SP('2026-12-02T21:20:00Z'); // 18:20 em Brasília
  CE._limpar();
  mocks({ ibovAt: SP('2026-12-02T20:50:00Z'), sent: { b3: { valor: 60, rotulo: 'Ganância', ontem: 45, data: '2026-12-02', fonte: 'Pulso B3' } } });
  const editorial = await ED.coletar({ tipo: 'diario', agora });
  const m = ED.montar('fechamento', { editorial }, { agora });
  assert.deepEqual(ids(m), ['memoria', 'retrospectiva', 'ibov', 'sentimento']);
  assert.ok(!ids(m).includes('sazonalidade'), 'sazonalidade não entra no Fechamento');
  const r = sec(m, 'retrospectiva');
  assert.match(r, /O Bom Dia das 08:30 trouxe 1 hipótese: 1 confirmada, 0 parciais, 0 invalidadas, 0 em aberto\./);
  assert.match(r, /IBOV: Ibovespa sustenta alta.*Resultado: confirmada \(\+0,70% desde a referência\)\./);
  assert.match(r, /No restante do dia, a Rádio registrou 1 hipótese: 0 confirmadas, 0 parciais, 1 invalidada, 0 em aberto\./);
  assert.ok(!r.includes('USD/BRL: Dólar'), 'as do resto do dia entram só na contagem');
  assert.ok(m.secoes.find((s) => s.id === 'retrospectiva').natureza === 'hipotese');
  assert.match(sec(m, 'memoria'), /No Bom Dia das 08:30: Bolsas da Ásia têm sessão mista\./);
  assert.match(sec(m, 'memoria'), /O sentimento da B3 foi de 45 no Bom Dia para 60 agora\./);
  assert.match(sec(m, 'ibov'), /Pregão de hoje, preços até 17:50/);
  assert.ok(m.ibov && m.ibov.pontos === 812);
  assert.ok(h1);
  // Fechamento salvo vira memória do próximo Bom Dia.
  ED.registrar(m, { agora, manchete: 'Ibovespa fecha em alta' });
  const amanha = SP('2026-12-03T11:00:00Z');
  const m2 = ED.montar('bomdia', {}, { agora: amanha });
  assert.match(sec(m2, 'memoria'), /No Fechamento de 02\/12 \(gerado às 18:20\): Ibovespa fecha em alta\./);
});

test('Fechamento sem Bom Dia salvo: revê as hipóteses da manhã e avisa', async () => {
  limpar();
  const manha = SP('2026-12-02T12:00:00Z');
  hipotese('IBOV', 'Ibovespa sustenta alta acima de 0,5% na abertura', 'alta', 30, manha);
  const m = ED.montar('fechamento', {}, { agora: SP('2026-12-02T21:00:00Z') });
  assert.match(sec(m, 'retrospectiva'), /Sem Bom Dia salvo hoje neste aparelho; hipóteses da manhã na Rádio: 1/);
  assert.ok(m.avisos.includes('sem Bom Dia salvo hoje neste aparelho'));
});

/* ---------- Revista ---------- */
test('Revista: semana que passou (memória, placar, pontos de sexta), estudos da agenda seguinte, sentimento e sazonalidade', async () => {
  limpar();
  const chamadas = { ibov: 0 };
  mocks({ ibovAt: SP('2026-12-04T20:10:00Z'), chamadas });
  const agora = SP('2026-12-05T13:00:00Z'); // sábado 05/12
  publicarEstudo('fed', agora, 12);
  ED.registrar({ tipo: 'fechamento', dia: '2026-12-02', ibov: { pontos: 812, variacao: 0.64, sessao: '2026-12-02' } }, { agora: SP('2026-12-02T21:20:00Z') });
  ED.registrar({ tipo: 'fechamento', dia: '2026-12-03', ibov: { pontos: -405, variacao: -0.31, sessao: '2026-12-03' } }, { agora: SP('2026-12-03T21:20:00Z') });
  hipotese('IBOV', 'Ibovespa sustenta alta acima de 0,5% na abertura', 'alta', 20, SP('2026-12-03T12:00:00Z'));
  const n = { window: { day: '2026-12-05', cutoff: '2026-12-04', from: '2026-12-07', to: '2026-12-11' }, agenda: [{ em: '2026-12-09T19:00:00Z', t: 'FOMC Interest Rate Decision', p: 'US' }] };
  let pronto;
  const chegou = new Promise((ok) => { pronto = ok; });
  assert.equal(ED.revista(n, pronto, agora), null, 'primeira chamada só pede a coleta');
  await chegou;
  const m = ED.revista(n, null, agora);
  assert.equal(chamadas.ibov, 1);
  ED.revista(n, null, agora);
  assert.equal(chamadas.ibov, 1, 'uma coleta por 30 min');
  assert.deepEqual(ids(m), ['memoria', 'hipoteses', 'ibov', 'estudos', 'sentimento', 'sazonalidade']);
  assert.match(sec(m, 'memoria'), /Fechamentos da semana salvos no app: 02\/12 \+812 pontos, 03\/12 −405 pontos\./);
  assert.match(sec(m, 'hipoteses'), /Na semana, a Rádio registrou 1 hipótese/);
  assert.match(sec(m, 'hipoteses'), /Amostra pequena/);
  assert.match(sec(m, 'ibov'), /Pregão de 04\/12/);
  assert.match(sec(m, 'estudos'), /^Fed em 09\/12\. .*12 casos de 2010 a 2026 \(confiança média/);
  assert.match(sec(m, 'sazonalidade'), /dezembros/);
  const html = ED.html(m);
  assert.match(html, /id="rv-sec-contexto"/);
  assert.match(html, /CONTEXTO EDITORIAL · CALCULADO PELO APP/);
  assert.ok(!/<script/i.test(html));
  assert.match(ED.textoPlano(m), /Quem mexeu no Ibovespa no último pregão/);
  // Guardada pela semana que fecha (04/12): vira a "Revista anterior" da semana seguinte.
  assert.ok(ED.edicoes().some((x) => x.tipo === 'revista' && x.dia === '2026-12-04'));
  // Do dia 24 em diante, a sazonalidade é a do mês seguinte.
  assert.equal(ED.mesAlvo('revista', '2026-12-28'), 1);
  assert.equal(ED.mesAlvo('revista', '2026-12-07'), 12);
});

/* ---------- Sem dados ---------- */
test('sem dados: nenhuma seção, só avisos curtos; o texto do Estúdio fica igual ao de antes', async () => {
  limpar();
  const agora = SP('2026-12-16T11:00:00Z'); // 08:00 em Brasília, fora da janela da sazonalidade
  const editorial = await ED.coletar({ tipo: 'diario', agora });
  assert.equal(editorial.ibov, undefined);
  assert.equal(editorial.sentimento, undefined);
  const bd = ED.montar('bomdia', { editorial }, { agora });
  assert.deepEqual(bd.secoes, []);
  assert.deepEqual(ED.texto(bd), []);
  for (const rx of [/sem edição anterior/, /nenhuma hipótese registrada hoje/, /sem cotações suficientes/, /sem leitura de sentimento/]) assert.ok(bd.avisos.some((a) => rx.test(a)), rx);
  assert.match(ED.avisosHtml(bd), /role="note"/);
  const fc = ED.montar('fechamento', {}, { agora: SP('2026-12-16T21:00:00Z') });
  assert.deepEqual(fc.secoes, []);
  assert.ok(fc.avisos.includes('nenhuma hipótese registrada hoje para rever'));
  const rv = ED.montar('revista', {}, { agora, janela: { de: '2026-12-07', ate: '2026-12-11' }, proxima: { de: '2026-12-14', ate: '2026-12-18' } });
  assert.deepEqual(rv.secoes, []);
  assert.ok(rv.avisos.some((a) => /sazonalidade de dezembro sem amostra/.test(a)), 'Revista sempre pede sazonalidade e avisa quando falta');
  assert.match(ED.html(rv), /seções omitidas por falta de dado/);

  // Evento na agenda sem estudo com amostra: não inventa, avisa.
  globalThis.DiarioEstudos = EST;
  publicarEstudo('payroll', agora, 4); // amostra insuficiente
  const m = ED.montar('bomdia', { agenda: [{ em: '2026-12-16T13:30:00Z', t: 'Nonfarm Payrolls' }] }, { agora });
  assert.ok(!ids(m).includes('estudos'));
  assert.ok(m.avisos.some((a) => /Payroll na agenda, sem estudo com amostra suficiente/.test(a)));

  // Com o módulo e sem dado, o Bom Dia sai igual ao de antes do módulo.
  const teses = require(path.join(R, 'src/analysis/research-teses-quant.js'));
  delete globalThis.DiarioEditorialEstudio;
  const antes = teses.gerarBomDiaMercado({ macro: null }, new Date(agora)).textoWhatsapp;
  globalThis.DiarioEditorialEstudio = ED;
  const depois = teses.gerarBomDiaMercado({ macro: null, editorial }, new Date(agora));
  assert.equal(depois.textoWhatsapp, antes);
  assert.ok(depois.editorial.avisos.length > 0);
  const fcT = teses.gerarFechamentoPregao([], { macro: null, editorial });
  assert.ok(fcT.editorial, 'Fechamento também recebe o contexto');
  delete globalThis.DiarioEditorialEstudio;
});

test('não inventa: sazonalidade com menos de 10 anos e Ibov com cobertura abaixo de 90% ficam de fora', async () => {
  limpar();
  const agora = SP('2026-12-01T11:30:00Z'); // 1º pregão do mês
  mocks({ ibovAt: SP('2026-11-30T20:10:00Z'), sazN: 8, cobertura: 70 });
  const editorial = await ED.coletar({ tipo: 'diario', agora });
  assert.equal(editorial.ibov, undefined);
  assert.deepEqual(editorial.sazonalidade, []);
  const m = ED.montar('bomdia', { editorial }, { agora });
  assert.ok(!ids(m).includes('sazonalidade') && !ids(m).includes('ibov'));
  assert.ok(m.avisos.some((a) => /sazonalidade de dezembro sem amostra de 10 anos/.test(a)));
  assert.equal(ED.pregaoDoMes('2026-12-05'), 0, 'sábado não é pregão');
  assert.equal(ED.horaDaSazonalidade('bomdia', '2026-12-03'), true);
  assert.equal(ED.horaDaSazonalidade('bomdia', '2026-12-04'), false);
  assert.equal(ED.horaDaSazonalidade('fechamento', '2026-12-01'), false);
});

test('ligação no app: script carregado depois do contexto da Rádio, no cache do app, e nada vai ao Telegram', () => {
  const html = ler('index.html'), sw = ler('src/service-worker.js'), sw2 = ler('sw.js');
  assert.match(html, /<script defer src="src\/intelligence\/editorial-estudio-v1501\.js\?v=\d{4,}"><\/script>/);
  assert.ok(html.indexOf('editorial-estudio-v1501.js') > html.indexOf('contexto-editorial.js'));
  for (const s of [sw, sw2]) assert.match(s, /"src\/intelligence\/contexto-editorial\.js","src\/intelligence\/editorial-estudio-v1501\.js"/);
  const src = ler('src/intelligence/editorial-estudio-v1501.js');
  assert.ok(!/fetch\(/.test(src), 'o módulo não faz requisição própria');
  assert.ok(!/telegram/i.test(src.replace(/Nada é enviado ao Telegram[^\n]*/, '')), 'sem envio ao Telegram');
  const rtq = ler('src/analysis/research-teses-quant.js');
  assert.match(rtq, /edEstudio\('bomdia'/);
  assert.match(rtq, /edEstudio\('fechamento'/);
  const rv = ler('src/domains/layers/01-navegacao-e-fluxos.js');
  assert.match(rv, /\$\{rvCtxHtml\(n\)\}\$\{agHtml\(n\)\}/);
  assert.match(rv, /Contexto editorial calculado pelo app/);
  // O agregado src/app-layers.js continua igual à soma das partes.
  const cfg = JSON.parse(ler('release.config.json'));
  assert.equal(ler('src/app-layers.js'), cfg.sources['src/app-layers.js'].map(ler).join(''));
});
