'use strict';
// v1491 — Fase 3: inteligência associativa (formato único dos estudos, relações, citações conferidas, precedente).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const raiz = path.join(__dirname, '..');
const ler = (p) => fs.readFileSync(path.join(raiz, p), 'utf8');

// localStorage em memória, para as relações
const LS = new Map();
globalThis.localStorage = { getItem: (k) => (LS.has(k) ? LS.get(k) : null), setItem: (k, v) => LS.set(k, String(v)), removeItem: (k) => LS.delete(k) };

const ES = require('../src/intelligence/estudos-contrato.js');
globalThis.DiarioEstudos = ES;
const RL = require('../src/intelligence/relacoes.js');
globalThis.DiarioRelacoes = RL;
RL._sincrono(true);

test('estudos: formato único com amostra, média, mediana, frequência, confiança e data', () => {
  const r = ES.deEvento('copom', [1, 2, -1, 0.5, 3, 1.5, -0.5, 2, 1, 0.2, 0.8], { ativo: 'ibov', janela: 'no dia', calculadoEm: '2026-12-10T12:00:00Z', fonte: 'teste' });
  assert.equal(r.estudo, 'copom');
  assert.equal(r.ativo, 'IBOV');
  assert.equal(r.amostra, 11);
  assert.equal(r.mediana, 1);
  assert.equal(r.media, 0.95);
  assert.equal(Math.round(r.frequencia), 82);
  assert.equal(r.confianca, 'media');
  assert.equal(r.natureza, 'evidencia_historica');
  assert.equal(r.calculadoEm, '2026-12-10T12:00:00.000Z');
  assert.ok(Object.isFrozen(r));
});

test('estudos: confiança pela amostra e frase omitida abaixo de 5 casos', () => {
  assert.equal(ES.confianca(4), 'insuficiente');
  assert.equal(ES.confianca(5), 'baixa');
  assert.equal(ES.confianca(10), 'media');
  assert.equal(ES.confianca(20), 'alta');
  assert.equal(ES.confianca(30, 8, 1), 'media'); // dispersão grande derruba um degrau
  const pouco = ES.deEvento('fed', [1, 2, 3]);
  assert.equal(pouco.confianca, 'insuficiente');
  assert.equal(ES.texto(pouco), null);
  assert.equal(ES.resultado({ estudo: 'inexistente', amostra: 10 }), null);
  assert.equal(ES.resultado({ estudo: 'copom' }), null);
});

test('estudos: frase padrão diz amostra, mediana, frequência, confiança e data, sem prometer', () => {
  const r = ES.deEvento('payroll', Array.from({ length: 24 }, (_, i) => (i % 3 === 0 ? -0.4 : 0.6)), { ativo: 'SPX', janela: 'no dia', calculadoEm: '2026-12-10T12:00:00Z', periodo: '2016 a 2026' });
  const t = ES.texto(r);
  assert.match(t, /^SPX, dia de payroll \(no dia\): mediana de \+0,60%/);
  assert.match(t, /em 24 casos de 2016 a 2026/);
  assert.match(t, /confiança alta; calculado em 10\/12\/2026/);
  assert.match(t, /Frequência do passado não é probabilidade do futuro\./);
  assert.ok(!/vai|deve subir|tende a/.test(t));
});

test('estudos: adaptadores dos motores que já existem', () => {
  const SM = require('../src/market/sazonalidade-motor.js');
  const e = SM.estat([{ v: 0.02, ano: 2020 }, { v: -0.01, ano: 2021 }, { v: 0.03, ano: 2022 }, { v: 0.01, ano: 2023 }, { v: 0.0, ano: 2024 }]);
  const ctx = { tk: 'IBOV', unidade: '%', serie: 'preço', janela: { de: '2020-01', ate: '2024-12' }, mes: { nome: 'dezembro', n: e.n, media: e.media, mediana: e.mediana, pctAlta: e.pctPos, melhor: e.melhor, pior: e.pior }, atualizadoEm: '2026-12-01T00:00:00Z' };
  const s = ES.deContextoSazonal(ctx);
  assert.equal(s.estudo, 'sazonalidade');
  assert.equal(s.mediana, 1); // fração vira %
  assert.equal(s.media, 1);
  assert.equal(s.frequencia, 60);
  assert.equal(s.periodo, '2020 a 2024');
  assert.equal(ES.deContextoSazonal({ ...ctx, tk: 'SPX' }).estudo, 'sazonalidade_eua');
  const pb = ES.deContextoSazonal({ ...ctx, tk: 'US10Y', unidade: 'pb', mes: { ...ctx.mes, media: 12, mediana: 10 } });
  assert.equal(pb.unidade, 'pb');
  assert.equal(pb.mediana, 10);

  const HM = require('../src/intelligence/historico-motor.js');
  const est = HM.estatistica([1, -2, 3, 4, 5].map((pct) => ({ janelas: { 5: { pct } } })), 5);
  const m = ES.deMemoria(est, { ativo: 'PETR4' });
  assert.equal(m.janela, '5 pregões');
  assert.equal(m.amostra, 5);
  assert.equal(m.mediana, 3);
  assert.equal(m.frequencia, 80);

  const vh = ES.deVolHora({ tk: 'IBOV', de: '2025-12-01', ate: '2026-12-01', horas: [{ h: 10, media: 0.42, mediana: 0.31, n: 240 }, { h: 13, media: 0.2, mediana: 0.15, n: 3 }] });
  assert.equal(vh.length, 2);
  assert.equal(vh[0].janela, '10h');
  assert.equal(vh[0].unidade, 'variacao_abs');
  assert.equal(vh[1].confianca, 'insuficiente');

  const cs = ES.deCiclosSelic([
    { dir: 'alta', ini: '2013-04-17', fimPer: '2016-10-19', emCurso: false, ibov: -5 },
    { dir: 'queda', ini: '2016-10-19', fimPer: '2021-03-17', emCurso: false, ibov: 80 },
    { dir: 'alta', ini: '2021-03-17', fimPer: '2023-08-02', emCurso: false, ibov: 3 },
    { dir: 'queda', ini: '2023-08-02', fimPer: '2026-12-01', emCurso: true, ibov: 30 },
  ]);
  const alta = cs.find((x) => x.janela === 'ciclo de alta'), queda = cs.find((x) => x.janela === 'ciclo de queda');
  assert.equal(alta.amostra, 2);
  assert.equal(queda.amostra, 1); // o ciclo em curso não entra
  assert.equal(alta.confianca, 'insuficiente');
});

test('estudos: camada única de consulta, troca pelo mesmo id e filtra por confiança', () => {
  ES._limpar();
  const v = Array.from({ length: 12 }, (_, i) => i - 3);
  assert.equal(ES.publicar(ES.deEvento('copom', v, { ativo: 'IBOV', janela: 'no dia' })), 1);
  ES.publicar(ES.deEvento('copom', v.concat([5, 6]), { ativo: 'IBOV', janela: 'no dia' }));
  ES.publicar(ES.deEvento('fed', [1, 2], { ativo: 'IBOV', janela: 'no dia' }));
  assert.equal(ES.consultar({ ativo: 'ibov' }).length, 2);
  assert.equal(ES.consultar({ estudo: 'copom' })[0].amostra, 14);
  assert.equal(ES.consultar({ ativo: 'IBOV', minConfianca: 'baixa' }).length, 1);
});

test('estudos: memória 1/5/30 pregões é publicada quando o Histórico responde', () => {
  ES._limpar();
  const HM = require('../src/intelligence/historico-motor.js');
  const reac = (p) => ({ janelas: { 1: { pct: p / 5 }, 5: { pct: p }, 30: { pct: p * 2 } } });
  const parecidos = ['a', 'b', 'c', 'd', 'e', 'f'].map((id, i) => ({ ev: { id, d: '2020-0' + (i + 1) + '-10', titulo: 'evento ' + id, tipo: 'juros', ativos: ['IBOV'] }, porque: ['juros'] }));
  const reacoes = Object.fromEntries(parecidos.map((p, i) => [p.ev.id, { IBOV: reac(i - 2) }]));
  HM.responder({ pergunta: 'juros subiram', alvo: 'IBOV', parecidos, reacoes });
  const L = ES.consultar({ estudo: 'memoria', ativo: 'IBOV' });
  assert.deepEqual(L.map((x) => x.janela).sort(), ['1 pregão', '30 pregões', '5 pregões']);
  assert.ok(L.every((x) => x.amostra === 6));
});

test('relações: natureza obrigatória, correlação sem amostra vira hipótese, ordem não importa', () => {
  RL._limpar('u1');
  const r = RL.registrar({ a: 'VALE3', b: 'ITUB4', natureza: 'correlacao_medida', forca: 0.72, n: 250, fonte: 'teste' }, { dono: 'u1' });
  assert.equal(r.natureza, 'correlacao_medida');
  const r2 = RL.registrar({ a: 'ITUB4', b: 'VALE3', natureza: 'correlacao_medida', forca: 0.75, n: 260 }, { dono: 'u1' });
  assert.equal(r2.k, r.k); // mesma ligação
  assert.equal(RL.de('VALE3', { dono: 'u1' }).length, 1);
  const h = RL.registrar({ a: 'PETR4', b: 'fator:petroleo', natureza: 'correlacao_medida', forca: 0.5 }, { dono: 'u1' });
  assert.equal(h.natureza, 'hipotese');
  assert.equal(RL.registrar({ a: 'X', b: 'X' }, { dono: 'u1' }), null);
  assert.match(RL.texto(r2), /andam juntos \(correlação 0,75 em 260 pregões\), sem indicar causa\./);
  assert.match(RL.texto(h), /hipótese, não medida/);
});

test('relações: separadas por usuário e guardadas no aparelho', () => {
  RL._limpar('ana'); RL._limpar('bia');
  RL.registrar({ a: 'BBAS3', b: 'BBDC4', natureza: 'correlacao_medida', forca: 0.8, n: 200 }, { dono: 'ana' });
  assert.equal(RL.de('BBAS3', { dono: 'ana' }).length, 1);
  assert.equal(RL.de('BBAS3', { dono: 'bia' }).length, 0);
  assert.ok(LS.get('relacoes-v1491:ana').includes('BBDC4'));
  assert.equal(LS.has('relacoes-v1491:bia'), false);
});

test('relações: coleta o que o app já calcula (carteira, conceitos) e liga livro a acontecimento', () => {
  RL._limpar('local');
  globalThis.DiarioRiscoCarteira = { ultimo: () => ({ n: 120, pares: [['VALE3', 'CSNA3', 0.81]], sens: [{ id: 'dolar', nome: 'Dólar', beta: 0.4, r2: 0.25, n: 120, fraca: false }, { id: 'juros', nome: 'Juros', beta: 0.1, r2: 0.01, n: 120, fraca: true }] }) };
  globalThis.DiarioHistoricoConceitos = require('../src/intelligence/historico-conceitos.js');
  const n = RL.coletar({});
  assert.ok(n > 3);
  const v = RL.de('VALE3');
  assert.equal(v[0].natureza, 'correlacao_medida');
  assert.equal(v[0].n, 120);
  assert.equal(RL.de('fator:juros').filter((x) => x.a === 'carteira:minha' || x.b === 'carteira:minha').length, 0); // beta fraco não entra
  assert.ok(RL.de('conceito:juros').length >= 3);
  RL.deLigacoes([{ obra: 'Livro X', obra_id: 'livro-x', conceitos: ['juros'], evento: { id: 'ev1', data: '2020-03-16', fontes: ['BCB'] }, ativos: ['IBOV'], resultado: 'IBOV caiu' }]);
  const ev = RL.de('evento:ev1');
  assert.deepEqual(new Set(ev.map((x) => x.natureza)), new Set(['citacao', 'evidencia_historica']));
  delete globalThis.DiarioRiscoCarteira;
});

test('relações: grafo e SVG com legenda; hipótese tracejada', () => {
  RL._limpar('local');
  RL.registrar({ a: 'PETR4', b: 'PETR3', natureza: 'identidade' });
  RL.registrar({ a: 'PETR4', b: 'PRIO3', natureza: 'correlacao_medida', forca: 0.6, n: 200 });
  RL.registrar({ a: 'fator:petroleo', b: 'PETR4', natureza: 'hipotese', porque: 'receita em dólar' });
  const g = RL.grafo('PETR4');
  assert.equal(g.nos.length, 4);
  assert.equal(g.arestas.length, 3);
  const s = RL.svg('PETR4');
  assert.match(s, /<svg viewBox=/);
  assert.match(s, /stroke-dasharray/);
  assert.match(s, /sem indicar causa/);
  assert.ok(!/<script/i.test(s));
});

test('relações: mudança macro registra quem é afetado com a natureza certa', () => {
  RL._limpar('local');
  RL.deMacro({ fator: 'dolar', data: '2026-12-10' }, [
    { alvo: 'AAPL34', tk: 'AAPL34', natureza: 'causal', texto: 'cotado em dólar' },
    { alvo: 'Carteira inteira', natureza: 'correlacao', texto: 'beta 0,4' },
    { alvo: 'EMBR3', tk: 'EMBR3', natureza: 'hipotese', texto: 'exportadora' },
  ]);
  const L = RL.de('fator:dolar');
  assert.equal(L.find((x) => x.outro === 'ativo:AAPL34').natureza, 'causal');
  assert.equal(L.find((x) => x.outro === 'carteira:minha').natureza, 'hipotese');
});

test('Cérebro: citação só fica se o trecho existe nos livros enviados', () => {
  const doc = { addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; }, createElement() { return { style: {}, setAttribute() {}, appendChild() {} }; }, head: { appendChild() {} }, body: { appendChild() {} } };
  const w = { document: doc, addEventListener() {}, setTimeout, clearTimeout };
  vm.runInContext(ler('src/ai/cerebro-ia.js'), vm.createContext({ window: w, document: doc, console, setTimeout, clearTimeout, indexedDB: {}, navigator: {}, location: {} }));
  const conf = w.DiarioCerebroIA.conferirCitacoes;
  const trechos = [{ titulo_obra: 'Reminiscências', conteudo_chunk: 'O mercado nunca está errado; as opiniões frequentemente estão. Quem perde é quem insiste.' }];
  const r = {
    citacoes: [
      { trecho: '“O mercado nunca está errado” … “as opiniões frequentemente estão”' },
      { trecho: 'Compre ao som dos canhões e venda ao som dos violinos' },
    ],
    trecho: 'Frase inventada pela IA que não está no livro',
    questoes: [{ trecho: 'quem perde é quem insiste', fonte: '?' }],
  };
  const fora = conf(r, trechos);
  assert.equal(fora, 2);
  assert.equal(r.citacoes.length, 1);
  assert.equal(r.citacoes[0].obra, 'Reminiscências');
  assert.equal(r.trecho, null);
  assert.equal(r.trecho_conferido, false);
  assert.equal(r.questoes[0].trecho_conferido, true);
});

test('Conselho: precedente histórico chega aos especialistas como evidência', async () => {
  const m = await import(path.join(raiz, 'cloudflare/diario-screeners/aurea-tese-v1439.mjs'));
  const out = m.normalizarCentralV1446({ precedente: { titulo: 'Choque de juros de 2015', resumo: 'IBOV caiu em 4 de 6 casos parecidos em 5 pregões.', em: '2026-12-10T12:00:00Z', lixo: 'x' } });
  assert.equal(out.precedente.titulo, 'Choque de juros de 2015');
  assert.equal(out.precedente.natureza, 'evidencia_historica');
  assert.equal(out.precedente.lixo, undefined);
  assert.match(ler('cloudflare/diario-screeners/aurea-tese-v1439.mjs'), /evidência histórica, não previsão/);
});

test('Histórico: resultado com dado anterior à previsão é inválido (dadoEm em texto ISO)', () => {
  const HM = require('../src/intelligence/historico-motor.js');
  const em = Date.parse('2026-11-01T12:00:00Z');
  const regs = [
    { tipo: 'previsao', id: 'p1', em, origem: 'aurea', horizonte: '5d', criterio: 'alta', tk: 'PETR4' },
    { tipo: 'resultado', ref: 'p1', em: em + 864e5, dadoEm: '2026-10-30T12:00:00Z', status: 'acerto' },
  ];
  const q = HM.qualidade(regs, { agora: em + 10 * 864e5 });
  assert.equal(q.invalidadas, 1);
  assert.equal(q.total.acerto, 0);
  // com dado posterior vale
  const ok = HM.qualidade([regs[0], { ...regs[1], dadoEm: '2026-11-06T12:00:00Z' }], { agora: em + 10 * 864e5 });
  assert.equal(ok.invalidadas, 0);
  assert.equal(ok.total.acerto, 1);
});

test('registro: arquivos novos no index e no service worker; Pílula avisa que é paráfrase', () => {
  const idx = ler('src/index.html'), sw = ler('src/service-worker.js');
  for (const f of ['src/intelligence/estudos-contrato.js', 'src/intelligence/relacoes.js']) {
    assert.ok(idx.includes(f), 'index: ' + f);
    assert.ok(sw.includes('"' + f + '"'), 'sw: ' + f);
    assert.ok(idx.indexOf(f) < idx.indexOf('src/intelligence/central-ui.js'));
  }
  assert.match(ler('src/intelligence/etapa1.js'), /não é citação literal/);
  assert.match(ler('src/intelligence/central-ui.js'), /htmlLigacoes/);
  // nada de rede ou Supabase nas camadas novas
  for (const f of ['src/intelligence/estudos-contrato.js', 'src/intelligence/relacoes.js']) assert.ok(!/fetch\(|\.from\(['"]|XMLHttpRequest|createClient/.test(ler(f)), f);
});
