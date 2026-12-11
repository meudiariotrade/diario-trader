'use strict';
/* v1450 — Inteligência associativa: livros por conceito (no aparelho), ligações rastreáveis livro → acontecimento → resultado,
 * catálogo ampliado, comparação completa de cenários, as dez perguntas na Áurea, qualidade das análises sem olhar o futuro
 * e o mesmo registro em todas as telas. Só módulos nativos do Node: roda também no fluxo da Cloudflare. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const ROOT = path.join(__dirname, '..');
const ler = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const CO = require('../src/intelligence/historico-conceitos.js');
const M = require('../src/intelligence/historico-motor.js');
const catMod = () => import('../cloudflare/diario-noticias/historico-v1447.mjs');

/* ---------- Biblioteca de teste: trechos sem a palavra "juros" ---------- */
const ALAV = 'Empresas muito alavancadas sofrem primeiro quando o dinheiro fica caro. O endividamento que parecia confortável passa a consumir o caixa, o custo da dívida aumenta na rolagem e o refinanciamento vira o centro da gestão. Quem tem passivo curto e debêntures com covenant apertado perde a flexibilidade antes dos concorrentes.';
const JARDIM = 'O jardim precisa de rega pela manhã, poda leve na primavera e adubo orgânico a cada estação. As roseiras gostam de sol direto e de solo bem drenado, e as folhas secas devem ser retiradas com cuidado para não ferir os galhos.';
const DIVID = 'Empresas maduras distribuem boa parte do lucro aos acionistas. O pagamento regular de proventos depende da geração de caixa recorrente e da disciplina da administração na alocação do capital ao longo dos anos.';
const PAD = ' Este parágrafo continua com contexto adicional para formar um bloco de leitura completo e com tamanho realista.';
function obraTeste({ paginas = true } = {}) {
  const partes = [JARDIM + PAD, 'Capítulo 7 Dívida e ciclos. ' + ALAV + PAD, DIVID + PAD];
  const texto = partes.join('\n\n');
  const ini = [0, partes[0].length + 2, partes[0].length + partes[1].length + 4];
  return { obra: { id: 'o1', titulo: 'Ciclos e dívida', autor: 'Autor Teste', texto, paginas: paginas ? ini : null }, partes: partes.map((t, i) => ({ indice: i, texto: t })) };
}

test('fase 2: pergunta sobre alta de juros acha o trecho de alavancagem e custo da dívida sem palavra igual', () => {
  const { obra, partes } = obraTeste();
  const ix = CO.indexarObra(obra, partes);
  const r = CO.buscar([ix], 'O que acontece com as empresas quando o Copom sobe a Selic?');
  assert.ok(r.length >= 1, 'achou trecho');
  assert.match(r[0].trecho, /alavancad|endividamento/);
  assert.equal(r[0].semPalavraIgual, true, 'ligação só por conceito');
  assert.ok(r[0].conceitosIds.some((c) => c === 'alavancagem' || c === 'custo_capital'));
  assert.ok(r[0].porque.length > 10, 'explica por que o trecho é relevante');
  assert.equal(r[0].camada, 'principio_teorico');
  assert.match(r[0].aviso, /não previu/);
  assert.ok(!r.some((x) => /jardim|roseiras/.test(x.trecho)), 'texto sem relação fica de fora');
  const d = CO.conceitosDaPergunta('alta de juros');
  assert.ok(d.diretos.includes('juros') && d.pesos.juros === 1);
  assert.ok(d.pesos.alavancagem < 1 && d.motivos.alavancagem?.porque, 'conceito relacionado entra com peso menor e motivo');
});

test('fase 3: referência traz capítulo e página quando o livro tem; sem páginas diz que não há', () => {
  const a = obraTeste();
  const r = CO.buscar([CO.indexarObra(a.obra, a.partes)], 'endividamento e custo de capital em crise de crédito');
  assert.equal(r[0].pagina, 2);
  assert.match(r[0].capitulo || '', /Capítulo 7/);
  assert.match(r[0].referencia, /Ciclos e dívida · .*Capítulo 7.* · p\. 2/);
  const b = obraTeste({ paginas: false });
  const s = CO.buscar([CO.indexarObra(b.obra, b.partes)], 'endividamento e custo de capital em crise de crédito');
  assert.equal(s[0].pagina, null);
  assert.match(s[0].referencia, /página não disponível/);
  assert.ok(!/p\.\s*\d/.test(s[0].referencia), 'nunca inventa página');
});

/* ---------- IndexedDB mínimo em memória (sem dependências) para rodar a biblioteca real ---------- */
function idbMemoria() {
  const bancos = new Map();
  const pedido = (fn) => { const r = {}; queueMicrotask(() => { try { r.result = fn(); r.onsuccess?.(); } catch (e) { r.error = e; r.onerror?.(); } }); return r; };
  return {
    open(nome) {
      const r = {};
      queueMicrotask(() => {
        let novo = false; if (!bancos.has(nome)) { bancos.set(nome, new Map()); novo = true; }
        const lojas = bancos.get(nome);
        const db = {
          createObjectStore: (n) => { lojas.set(n, new Map()); },
          transaction: (n) => ({ objectStore: () => { const s = lojas.get(n); return {
            put: (v) => pedido(() => { s.set(v.key, structuredClone(v)); return v.key; }),
            get: (k) => pedido(() => structuredClone(s.get(k))),
            getAll: () => pedido(() => [...s.values()].map((x) => structuredClone(x))),
            delete: (k) => pedido(() => { s.delete(k); }),
          }; } }),
          close() {},
        };
        r.result = db;
        if (novo) r.onupgradeneeded?.();
        r.onsuccess?.();
      });
      return r;
    },
  };
}
function bibliotecaReal() {
  const chamadas = [];
  const doc = { addEventListener() {}, querySelector: () => null, getElementById: () => null };
  const ctx = { document: doc, indexedDB: idbMemoria(), crypto: webcrypto, AbortController, Request, Response, console, Date, Promise, TextEncoder, TextDecoder, structuredClone, queueMicrotask,
    fetch: async (...a) => { chamadas.push(a); throw Error('rede indevida'); }, XMLHttpRequest: function () { chamadas.push(['xhr']); throw Error('rede indevida'); } };
  ctx.window = ctx;
  vm.runInNewContext(ler('src/intelligence/historico-conceitos.js'), ctx);
  vm.runInNewContext(ler('src/ai/cerebro-ia.js'), ctx);
  return { brain: ctx.DiarioCerebroIA, chamadas, ctx };
}

test('fase 2 e 10: busca associativa roda na biblioteca local, offline, sem enviar nada para fora', async () => {
  const { brain, chamadas } = bibliotecaReal();
  const txt = [JARDIM, 'Capítulo 7 Dívida e ciclos. ' + ALAV, DIVID].map((t) => (t + PAD + ' ').repeat(3)).join('\n\n');
  await brain.importar({ name: 'Ciclos e divida.txt', size: txt.length, text: async () => txt }, { autor: 'Autor Teste', categoria: 'Economia' });
  const r = await brain.api({ acao: 'buscar_conceitos', consulta: 'Como uma alta da Selic afeta as empresas?', limite: 4 });
  assert.equal(r.local, true);
  assert.ok(r.obras >= 1);
  assert.ok(r.trechos.length >= 1 && /alavancad|endividamento/.test(r.trechos[0].trecho));
  assert.equal(r.trechos[0].autor, 'Autor Teste');
  assert.match(r.trechos[0].referencia, /página não disponível/, 'TXT não tem página: o app diz isso');
  assert.equal(chamadas.length, 0, 'nenhum trecho, arquivo ou pergunta saiu do aparelho');
});

test('fase 2: privacidade garantida no código — busca por conceitos e motor sem rede', () => {
  const co = ler('src/intelligence/historico-conceitos.js');
  assert.doesNotMatch(co, /fetch\(|XMLHttpRequest|sendBeacon|WebSocket|indexedDB|localStorage|supabase/i);
  const ia = ler('src/ai/cerebro-ia.js');
  const bloco = ia.slice(ia.indexOf('const idxCache'), ia.indexOf('async function api('));
  assert.ok(bloco.length > 200);
  assert.doesNotMatch(bloco, /fetch\(|XMLHttpRequest|sendBeacon|supabase/i);
  assert.match(ia, /acao==='buscar_conceitos'\)return buscarConceitos\(payload\)/);
  const dados = ler('src/intelligence/historico-dados.js');
  assert.doesNotMatch(dados, /conteudo_chunk[^\n]*fetch|fetch\([^)]*trecho/);
});

/* ---------- Dados no aparelho (memória) ---------- */
function serie(de, n, f) {
  const out = []; let t = Date.parse(de + 'T13:00:00Z'), i = 0;
  while (out.length < n) { const wd = new Date(t).getUTCDay(); if (wd !== 0 && wd !== 6) { const c = f(i++); out.push([t / 1000, c, c * 1.01, c * 0.99, c, 1000]); } t += 864e5; }
  return out;
}
function ambiente({ brain = null } = {}) {
  globalThis.DiarioHistoricoMotor = M;
  globalThis.DiarioHistoricoConceitos = CO;
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const regs = [
    { tipo: 'previsao', id: 'p1', origem: 'conselho:graham', categoria: 'preco', tk: 'VALE3', empresa: 'B3:VALE', direcao: 'alta', afirmacao: 'VALE3 sobe em 30 dias', horizonteDias: 30, em: Date.parse('2019-01-10T12:00:00Z') },
    { tipo: 'resultado', ref: 'p1', status: 'erro', em: Date.parse('2019-02-10T12:00:00Z'), valor: { retornoPct: -20 } },
    { tipo: 'previsao', id: 'p2', origem: 'aurea', categoria: 'preco', tk: 'VALE3', empresa: 'B3:VALE', direcao: 'baixa', afirmacao: 'depois do evento', horizonteDias: 10, em: Date.parse('2019-03-01T12:00:00Z') },
  ];
  globalThis.DiarioCentralMemoria = { registros: () => regs.slice(), verificar: () => ({ ok: true, registros: regs.length }) };
  globalThis.DiarioCentralAtivos = { idDe: (t) => (/^VALE/.test(t) ? 'B3:VALE' : /^PETR/.test(t) ? 'B3:PETR' : null), tickersDe: (e) => [e.split(':')[1] + '3'], perfil: () => ({ setor: 'Mineração' }) };
  const kbItens = [];
  globalThis.DiarioCentralConhecimento = { empresas: () => ['B3:VALE'], linha: () => [], registrar: (it) => { kbItens.push(it); return { ok: true }; } };
  globalThis.DiarioCerebroIA = brain || { api: async ({ acao }) => (acao === 'buscar_conceitos' ? { local: true, obras: 1, trechos: [{ obra: 'Risco e ruptura', obra_id: 'r1', autor: 'Autora X', capitulo: 'Capítulo 2', pagina: 41, referencia: 'Risco e ruptura · Capítulo 2 (detectado no texto) · p. 41', trecho: 'Eventos extremos concentram perdas em poucos dias.', conceitos: ['crise e pânico'], conceitosIds: ['crise'], porque: 'Fala de crise e pânico, o tema da pergunta.', camada: 'principio_teorico', aviso: 'Princípio teórico do livro. O livro não previu nenhum acontecimento; a ligação é uma interpretação do app.' }] } : { trechos: [] }) };
  const chamadas = [];
  globalThis.fetch = async (url) => {
    chamadas.push(String(url));
    if (String(url).endsWith('/v1/historico')) { const { payloadHistorico } = await catMod(); return new Response(JSON.stringify(payloadHistorico()), { status: 200 }); }
    const u = new URL(url), de = u.searchParams.get('de');
    return new Response(JSON.stringify({ fonte: 'Yahoo Finance', candles: serie(de, 300, (i) => 100 + Math.sin(i / 9) * 5 + i * 0.05) }), { status: 200 });
  };
  delete require.cache[require.resolve('../src/intelligence/historico-dados.js')];
  const Dd = require('../src/intelligence/historico-dados.js');
  return { Dd, chamadas, kbItens, store, regs };
}

test('fase 3 e 4: investigação liga livro → conceito → acontecimento → ativo → análise da época → resultado', async () => {
  const { Dd, chamadas } = ambiente();
  await Dd.arquivarOpinioes();
  const r = await Dd.investigar({ eventoId: 'brumadinho_2019', tk: 'VALE3', pergunta: 'Isso já aconteceu antes?' });
  assert.equal(r.livros[0].pagina, 41);
  assert.equal(r.livros[0].eventoId, 'brumadinho_2019');
  const lg = r.ligacoes.find((x) => x.evento.id === 'brumadinho_2019');
  assert.ok(lg, 'ligação criada');
  for (const k of ['obra', 'autor', 'capitulo', 'pagina', 'trecho', 'conceitos', 'porque', 'evento', 'ativos', 'analiseAntes', 'resultado', 'camadas', 'aviso']) assert.ok(k in lg, k);
  assert.ok(lg.evento.fontes.length >= 1 && lg.evento.fontes.every((f) => /^https:\/\//.test(f.url)));
  assert.ok(lg.ativos.includes('VALE3'));
  assert.ok(lg.analiseAntes.length >= 1, 'opinião registrada antes da data');
  assert.match(lg.resultado, /pregões/);
  assert.match(lg.aviso, /não previu/);
  const guardadas = await Dd.ligacoes({ eventoId: 'brumadinho_2019' });
  assert.ok(guardadas.length >= 1);
  const j = await Dd.exportar();
  assert.ok(j.ligacoes.length >= 1, 'backup leva as ligações');
  const imp = await Dd.importar(JSON.parse(JSON.stringify(j)));
  assert.equal(imp.ok, true); assert.equal(imp.ligacoes, 0, 'restaurar não duplica');
  /* v1452: a série macro pública (sem dado pessoal) vem do próprio repositório público do Diário. */
  assert.ok(chamadas.every((u) => u.startsWith('https://diario-trader.lucianosilva43567.workers.dev/') || u.startsWith('https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/') || u.startsWith('./dados-publicos/')), 'só o servidor público do Diário');
});

test('fase 6: opiniões da época só antes da data; nada posterior entra', async () => {
  const { Dd } = ambiente();
  await Dd.arquivarOpinioes();
  const r = await Dd.investigar({ eventoId: 'brumadinho_2019', tk: 'VALE3', pergunta: 'O que os especialistas pensavam antes?' });
  const l = r.linhas.find((x) => x.id === 'brumadinho_2019');
  assert.ok(l.opinioes.length >= 1);
  assert.ok(l.opinioes.every((o) => String(new Date(o.em).toISOString()).slice(0, 10) < l.data), 'nenhuma opinião depois do acontecimento');
  assert.ok(!l.opinioes.some((o) => /depois do evento/.test(o.titulo)));
  assert.equal(r.foco[0], 'especialistas');
  assert.equal(r.respostas.especialistas.camada, 'evidencia_historica');
});

test('fase 5: comparação completa separa semelhanças, diferenças, limitações e conclusão; não vira probabilidade', () => {
  const hoje = { tendencia: 'alta', drawdown: -2, vol20: 15, dolar30: 0.5, selic: { valor: 13.75, direcao: 'corte' } };
  const ev = { id: 'x', tipo: 'juros', ativos: ['PETR4'], setores: ['Petróleo'] };
  const igual = M.compararCenarios(hoje, { ...hoje }, { evento: ev, contexto: { causa: 'monetaria', tk: 'PETR4' } });
  assert.equal(igual.grau, 'alta');
  assert.match(igual.conclusao, /não a chance de o resultado se repetir/);
  for (const k of ['semelhancas', 'diferencas', 'limitacoes', 'conclusao', 'dimensoes']) assert.ok(k in igual, k);
  /* v1452: sem a série macro carregada, a falta vira UMA limitação explícita que cita tudo o que ficou de fora. */
  for (const nome of ['Inflação', 'dívida', 'liquidez', 'valuation']) assert.ok(igual.limitacoes.some((t) => t.includes(nome)), nome);
  const outraCausa = M.compararCenarios(hoje, { ...hoje }, { evento: { ...ev, tipo: 'guerra' }, contexto: { causa: 'monetaria' } });
  assert.notEqual(outraCausa.grau, 'alta', 'causa diferente nunca deixa a comparação como alta');
  assert.ok(outraCausa.importantes.some((t) => /Causa/.test(t)));
  const semHoje = M.compararCenarios(null, { ...hoje }, { evento: ev, contexto: { causa: 'monetaria' } });
  assert.equal(semHoje.grau, 'insuficiente');
  assert.ok(semHoje.limitacoes.some((t) => /Cenário de hoje/.test(t)));
  assert.doesNotMatch(JSON.stringify([igual, outraCausa, semHoje]), /probabilidade de|chance de (subir|cair)/);
});

test('fase 6: as dez perguntas viram dez focos diferentes, sempre com camada', () => {
  const P = ['Isso já aconteceu antes?', 'Qual o caso mais parecido?', 'Quais empresas sofreram mais?', 'Como o Ibovespa reagiu?', 'O que aconteceu com juros e dólar?', 'O que os especialistas pensavam antes?', 'Quais previsões foram feitas?', 'Quais previsões se confirmaram?', 'Qual livro ajuda a entender?', 'O que é diferente hoje?'];
  const ks = P.map((p) => M.foco(p)[0]);
  assert.equal(new Set(ks).size, 10, ks.join(','));
  const resp = M.responder({ pergunta: P[1], parecidos: [], livros: [] });
  for (const k of ks) { assert.ok(resp.respostas[k]?.texto, k); assert.ok(M.CAMADAS[resp.respostas[k].camada], k); }
});

test('fase 6: interpretações divergentes aparecem lado a lado, sem resposta única', () => {
  const r = (p) => ({ janelas: { 5: { pct: p } } });
  const resp = { alvo: 'IBOV', linhas: [{ data: '2015-01-01', reacoes: { IBOV: r(3) }, opinioes: [{ direcao: 'alta' }] }, { data: '2018-01-01', reacoes: { IBOV: r(-4) }, opinioes: [{ direcao: 'baixa' }] }] };
  const d = M.divergencias(resp);
  assert.ok(d.some((x) => /Reação/.test(x.tema) && x.leituras.length === 2));
  assert.ok(d.some((x) => /Opiniões/.test(x.tema)));
});

test('fase 7: qualidade usa todas as previsões, ignora resultado com dado anterior e não julga o que não dá para avaliar', () => {
  const D = 864e5, t0 = Date.parse('2024-01-01T12:00:00Z');
  const regs = [];
  for (let i = 0; i < 6; i++) regs.push({ tipo: 'previsao', id: 'a' + i, origem: 'conselho:graham', categoria: 'preco', tk: 'PETR4', referencia: { preco: 30 }, horizonteDias: 30, confianca: 'alta', em: t0 + i * D, fim: t0 + (i + 30) * D }, { tipo: 'resultado', ref: 'a' + i, status: i < 4 ? 'acerto' : 'erro', em: t0 + (i + 31) * D, dadoEm: t0 + (i + 30) * D });
  regs.push({ tipo: 'previsao', id: 'sem', origem: 'aurea', categoria: 'tese', tk: 'VALE3', horizonteDias: 0, em: t0 });
  regs.push({ tipo: 'previsao', id: 'olhou', origem: 'aurea', categoria: 'preco', tk: 'VALE3', referencia: { preco: 60 }, horizonteDias: 10, em: t0 + 10 * D, fim: t0 + 20 * D }, { tipo: 'resultado', ref: 'olhou', status: 'acerto', em: t0 + 21 * D, dadoEm: t0 + 5 * D });
  const q = M.qualidade(regs, { agora: t0 + 400 * D });
  assert.equal(q.previsoes, 8, 'todas entram, inclusive as erradas');
  assert.equal(q.invalidadas, 1, 'resultado com dado anterior ao registro é ignorado');
  assert.equal(q.total.acerto, 4); assert.equal(q.total.erro, 2);
  assert.equal(q.total.nao_avaliavel, 1, 'sem horizonte não conta como erro');
  assert.equal(q.total.taxa, null, 'menos de 10 decididas: sem taxa');
  assert.match(q.total.aviso, /Amostra pequena/);
  for (const k of ['especialista', 'tipoEvento', 'classe', 'horizonte', 'tipoPrevisao', 'confianca']) assert.ok(q.por[k].length >= 1, k);
  assert.equal(q.por.confianca.find((x) => x.chave === 'alta').acerto, 4);
  assert.ok(q.regras.some((t) => /não prova/.test(t)), 'correlação não é causa');
  /* Com 10 decididas a taxa aparece. */
  const mais = regs.slice();
  for (let i = 6; i < 10; i++) mais.push({ tipo: 'previsao', id: 'a' + i, origem: 'conselho:graham', categoria: 'preco', tk: 'PETR4', referencia: { preco: 30 }, horizonteDias: 30, em: t0 + i * D, fim: t0 + (i + 30) * D }, { tipo: 'resultado', ref: 'a' + i, status: 'acerto', em: t0 + (i + 31) * D });
  assert.equal(M.qualidade(mais, { agora: t0 + 400 * D }).total.taxa, 80);
});

test('fase 7: tipo do acontecimento da previsão vem do contexto anterior ao registro, nunca de depois', async () => {
  const { Dd, regs } = ambiente();
  regs.length = 0;
  /* Previsão feita 5 dias ANTES de Brumadinho: não pode ser rotulada como "fato" desse acontecimento. */
  regs.push({ tipo: 'previsao', id: 'pv', origem: 'aurea', categoria: 'preco', tk: 'VALE3', referencia: { preco: 50 }, horizonteDias: 10, em: Date.parse('2019-01-20T12:00:00Z'), fim: Date.parse('2019-01-30T12:00:00Z') });
  const q = await Dd.qualidade();
  assert.equal(q.por.tipoEvento[0].chave, 'sem acontecimento ligado');
  assert.equal(q.integridade.ok, true);
});

test('fase 7: livro de registros aceita confiança e tipo do acontecimento sem quebrar a corrente antiga', () => {
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  for (const k of ['DiarioCentralMemoria', 'DiarioCentralAtivos', 'DiarioCentralConhecimento']) delete globalThis[k];
  for (const f of ['central-ativos', 'central-conhecimento', 'central-memoria']) delete require.cache[require.resolve(`../src/intelligence/${f}.js`)];
  const MEM = require('../src/intelligence/central-memoria.js');
  const agora = Date.parse('2026-12-01T12:00:00Z');
  const ref = { preco: 30, data: '2026-11-30' };
  assert.equal(MEM.registrarPrevisao({ origem: 'aurea', categoria: 'preco', tk: 'PETR4', direcao: 'alta', horizonteDias: 30, referencia: ref }, { agora }).ok, true, 'registro antigo, sem campos novos');
  const n = MEM.registrarPrevisao({ origem: 'conselho:graham', categoria: 'preco', tk: 'VALE3', direcao: 'baixa', horizonteDias: 30, referencia: ref, confianca: 'media', tipoEvento: 'fato' }, { agora: agora + 1000 });
  assert.equal(n.previsao.confianca, 'media'); assert.equal(n.previsao.tipoEvento, 'fato');
  assert.equal(MEM.registrarPrevisao({ origem: 'x', categoria: 'preco', tk: 'WEGE3', direcao: 'alta', horizonteDias: 30, referencia: ref, confianca: 'certeza' }, { agora: agora + 2000 }).previsao.confianca, undefined, 'confiança fora da lista não entra');
  assert.equal(MEM.verificar().ok, true);
  const chave = [...mem.keys()].find((k) => k.startsWith('central-memoria-v1446'));
  const L = JSON.parse(mem.get(chave)); L[1].confianca = 'alta'; mem.set(chave, JSON.stringify(L));
  assert.equal(MEM.verificar().ok, false, 'mudar a confiança original depois quebra a corrente');
});

test('fase 8: Conselho, Visão Integrada e consolidador leem o mesmo precedente, na mesma versão', () => {
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), clear: () => mem.clear() };
  for (const k of ['DiarioCentralMemoria', 'DiarioCentralAtivos', 'DiarioCentralConhecimento', 'DiarioCentralModulos', 'DiarioCentralConsolidador', 'DiarioCentralEventos']) delete globalThis[k];
  for (const f of ['central-ativos', 'central-conhecimento', 'central-eventos', 'central-memoria', 'central-modulos', 'central-consolidador']) delete require.cache[require.resolve(`../src/intelligence/${f}.js`)];
  const KB = require('../src/intelligence/central-conhecimento.js');
  const Mo = require('../src/intelligence/central-modulos.js');
  const C = require('../src/intelligence/central-consolidador.js');
  KB.limparCache?.();
  const base = { tk: 'PETR4', tipo: 'cenario', modulo: 'historico', chave: 'historico:juros', natureza: 'dado_real', validacao: 'fonte_unica', fonte: 'Memória histórica do app (candles diários públicos)' };
  KB.registrar({ ...base, titulo: 'Precedente histórico: Copom', resumo: 'v1', valor: { eventos: [{ id: 'copom_2015', data: '2015-07-29' }], comparabilidade: 'média (Copom)' } }, { agora: Date.parse('2026-12-01T12:00:00Z') });
  KB.registrar({ ...base, titulo: 'Precedente histórico: Copom', resumo: 'v2', valor: { eventos: [{ id: 'copom_2015', data: '2015-07-29' }], comparabilidade: 'alta (Copom)' } }, { agora: Date.parse('2026-12-02T12:00:00Z') });
  const a = Mo.precedente('PETR4'), b = Mo.pacoteConselho('PETR4').precedente, c = Mo.visaoAtivo('PETR4').precedente, d = C.consolidar('PETR4').precedente;
  assert.equal(a.versao, 2); assert.equal(a.resumo, 'v2');
  for (const x of [b, c, d]) { assert.equal(x.versao, a.versao); assert.equal(x.chave, a.chave); assert.equal(x.comparabilidade, 'alta (Copom)'); }
  assert.equal(a.natureza, 'evidencia_historica');
  assert.match(Mo.textoConselho('PETR4'), /Precedente histórico \(evidência histórica, não previsão; registro v2/);
  assert.equal(Mo.precedente('PETR3').versao, 2, 'mesma empresa, mesmo registro');
});

test('fase 4: catálogo ampliado com fonte, data, classificação, ativos e critério; sem duplicar nem olhar o futuro', async () => {
  const { montarCatalogo, payloadHistorico, CRITERIOS_RELEVANCIA, VERSAO_HISTORICO } = await catMod();
  const cat = montarCatalogo();
  assert.ok(VERSAO_HISTORICO >= 1450);
  assert.ok(cat.length >= 94, String(cat.length));
  assert.equal(new Set(cat.map((e) => e.id)).size, cat.length);
  const chaves = cat.map((e) => e.d + '|' + e.titulo); assert.equal(new Set(chaves).size, cat.length);
  for (const e of cat) {
    assert.ok(e.classificacao?.causa, e.id);
    assert.ok(e.fontes.every((f) => /^https:\/\//.test(f.url)), e.id);
    /* Fonte externa conferida, ou marcado como curadoria do app (nunca fonte inventada). */
    assert.equal(e.verificacao, e.fontes.length ? 'fonte_externa' : 'sem_fonte_externa', e.id);
    assert.ok(e.ativos.length, e.id);
    assert.ok(e.d <= '2026-12-31', e.id);
  }
  for (const id of ['flash_crash_2010', 'fukushima_2011', 'lava_jato_2014', 'opep_2014', 'grecia_2015', 'china_2015', 'fed_alta_2015', 'carne_fraca_2017', 'argentina_paso_2019', 'mini_budget_uk_2022', 'credit_suisse_2023']) assert.ok(cat.find((e) => e.id === id), id);
  for (const id of ['flash_crash_2010', 'fukushima_2011', 'lava_jato_2014', 'opep_2014', 'grecia_2015', 'china_2015', 'fed_alta_2015', 'carne_fraca_2017', 'argentina_paso_2019', 'mini_budget_uk_2022', 'credit_suisse_2023']) assert.equal(cat.find((e) => e.id === id).verificacao, 'fonte_externa', id);
  const semFonte = cat.filter((e) => e.verificacao === 'sem_fonte_externa');
  assert.equal(semFonte.length, 0, 'sem fonte: ' + semFonte.map((e) => e.id).join(' '));
  assert.ok(payloadHistorico().regras.some((r) => /sem_fonte_externa/.test(r)));
  const cf = cat.find((e) => e.id === 'carne_fraca_2017');
  assert.equal(cf.selic.valor, 12.25); assert.equal(cf.selic.direcao, 'corte');
  assert.equal(cat.find((e) => e.id === 'lava_jato_2014').selic.valor, 10.75, 'Selic da véspera, decisão anterior à data');
  assert.ok(CRITERIOS_RELEVANCIA.length >= 5);
  assert.deepEqual(payloadHistorico().criterios, CRITERIOS_RELEVANCIA);
});

test('fase 9: tela mostra resposta da pergunta, camadas, casos que abrem com evidência e qualidade das análises', async () => {
  const UIw = carregarUI({});
  const { Dd } = ambiente();
  await Dd.arquivarOpinioes();
  const r = await Dd.investigar({ eventoId: 'brumadinho_2019', tk: 'VALE3', pergunta: 'Qual o caso mais parecido?' });
  const h = UIw.DiarioHistoricoUI.htmlResposta(r);
  assert.match(h, /Resposta para a sua pergunta/);
  assert.match(h, /Qual o caso mais parecido\?/);
  assert.match(h, /hs-cam-principio_teorico/); assert.match(h, /hs-cam-evidencia_historica/); assert.match(h, /hs-cam-aplicacao_atual/);
  assert.match(h, /<details class="hs-det" data-hist-caso="brumadinho_2019">/);
  assert.match(h, /Evidência a favor da comparação/); assert.match(h, /Evidência contra/); assert.match(h, /Limitações/);
  assert.match(h, /Risco e ruptura/); assert.match(h, /p\. 41/); assert.match(h, /não previu/);
  assert.match(h, /Fontes \(25\/01\/2019\)/);
  assert.doesNotMatch(h, /<script/i);
  const q = UIw.DiarioHistoricoUI.htmlQualidade(M.qualidade([], {}));
  assert.match(q, /ainda não registraram previsões/);
  assert.match(ler('src/intelligence/historico-ui.js'), /data-hist-qual="1">Qualidade das análises/);
  assert.match(ler('src/intelligence/historico-ui.js'), /min-height:40px/, 'toque de 40px no celular');
});

/* ---------- Ponte com a Áurea ---------- */
function carregarUI(extra) {
  const ctx = { console, Date, Promise, AbortController, setTimeout, ...extra };
  ctx.window = ctx;
  vm.runInNewContext(ler('src/intelligence/historico-ui.js'), ctx);
  return ctx;
}

test('fase 6: Áurea responde pergunta histórica no aparelho, sem IA, e deixa o resto seguir', async () => {
  let original = 0, investigou = null, pinturas = 0;
  const fake = { erro: null, alvo: 'IBOV', pergunta: '', jaAconteceu: 'Sim: 2 acontecimentos parecidos no catálogo.', linhas: [{ id: 'copom_2015', data: '2015-07-29', titulo: 'Copom 14,25%', fontes: [{ nome: 'BCB', url: 'https://www.bcb.gov.br' }], resultadoDepois: { texto: 'IBOV -3% em 5 pregões.' } }], livros: [{ obra: 'Ciclos e dívida', autor: 'A', referencia: 'Ciclos e dívida · página não disponível', porque: 'Fala de alavancagem.', trecho: 'Empresas alavancadas…' }], lacunas: [], divergencias: [], maisParecido: { titulo: 'Copom 14,25%', data: '2015-07-29', conclusao: 'Comparabilidade histórica média.', contra: ['Causa diferente'] }, respostas: { _ordem: ['mais_parecido'], mais_parecido: { titulo: 'Qual o caso mais parecido?', texto: 'Copom 14,25% (2015-07-29).', camada: 'aplicacao_atual' }, empresas: { lista: [] } } };
  const ECO = { l: [], busy: 0, geracao: 1 };
  const orig = async function () { original++; };
  orig._inv1407Wrapped = true;
  const ctx = carregarUI({ ECO, ecoPergunta: orig, ecoPaint: () => { pinturas++; }, ecoSalva: () => {}, DiarioAureaInvestigacao: {}, DiarioHistoricoMotor: M,
    DiarioHistoricoDados: { arquivarOpinioes: async () => ({}), investigar: async (o) => { investigou = o; return fake; } }, fetch: async () => { throw Error('sem IA, sem rede'); } });
  const UI = ctx.DiarioHistoricoUI;
  UI.conectarAurea();
  const w1 = ctx.ecoPergunta;
  assert.notEqual(w1, orig);
  assert.ok(w1._hist1450Wrapped && w1._inv1407Wrapped, 'as duas marcas: a ponte v1407 não embrulha de novo');
  UI.conectarAurea(); assert.equal(ctx.ecoPergunta, w1, 'não cresce a cadeia');
  await w1('Alta de juros: isso já aconteceu antes?');
  assert.equal(original, 0);
  assert.match(investigou.pergunta, /alta de juros/i);
  const m = ECO.l.at(-1);
  assert.equal(m.por, 'historia'); assert.match(m.r.titulo, /Memória histórica/);
  assert.ok(m.r.fatos[0].includes('Fonte: BCB'));
  assert.match(m.r.visoes[0].argumento, /não previu/);
  assert.equal(ECO.busy, 0); assert.equal(ECO.rota, null); assert.ok(pinturas >= 2);
  /* Seguimento sem tema herda o tema anterior. */
  await w1('Qual o caso mais parecido?');
  assert.match(investigou.pergunta, /alta de juros.*caso mais parecido/i);
  /* Pergunta comum segue o caminho de sempre. */
  await w1('Qual o preço justo de PETR4?');
  assert.equal(original, 1);
  await w1('Isso já aconteceu antes?', { imagem: 'x' });
  assert.equal(original, 2, 'imagem e debate não são interceptados');
});

test('fase 6: ponte espera a investigação v1407 entrar primeiro', () => {
  const orig = async () => {};
  const ctx = carregarUI({ ECO: { l: [] }, ecoPergunta: orig, DiarioAureaInvestigacao: {}, DiarioHistoricoMotor: M, DiarioHistoricoDados: {} });
  ctx.DiarioHistoricoUI.conectarAurea();
  assert.equal(ctx.ecoPergunta, orig, 'sem a marca da v1407 ainda, não embrulha');
  const UI = ctx.DiarioHistoricoUI;
  for (const [q, s] of [['isso já aconteceu antes?', true], ['Como o Ibovespa reagiu na crise de 2008?', true], ['Quais empresas sofreram mais com a alta de juros?', true], ['Qual o preço justo de VALE3?', false], ['@graham isso já aconteceu antes', false]]) assert.equal(UI.ehPerguntaHistorica(q), s, q);
});

test('app: módulo de conceitos carrega antes do motor, está no service worker e a versão é 1450', () => {
  const html = ler('src/index.html');
  const pos = ['historico-conceitos', 'historico-motor', 'historico-dados', 'historico-ui'].map((n) => html.indexOf(`src/intelligence/${n}.js`));
  assert.ok(pos.every((p) => p > 0) && pos.every((p, i) => !i || p > pos[i - 1]));
  assert.ok(ler('src/service-worker.js').includes('"src/intelligence/historico-conceitos.js"'));
  for (const f of ['historico-conceitos', 'historico-motor', 'historico-dados', 'historico-ui']) assert.doesNotMatch(ler(`src/intelligence/${f}.js`), /setInterval|supabase\.co|createClient|SUPABASE_/, f);
  assert.ok(JSON.parse(ler('release.config.json')).version >= 1450);
  assert.ok(CO.VERSAO >= 1450); assert.ok(M.VERSAO >= 1450);
});
