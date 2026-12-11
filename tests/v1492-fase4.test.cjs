/* v1492 — Fase 4 do Projeto Master: registro de cenários congelados e versionados, acompanhamento por horizonte,
 * avaliação, painel de aprendizado e registro das hipóteses da Rádio. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), clear: () => mem.clear() };
globalThis.DiarioEvidenciasEngine = { PARES_ADR: {} };

require('../src/intelligence/central-ativos.js');
const MEM = require('../src/intelligence/central-memoria.js');
const RH = require('../src/intelligence/radio-hipoteses.js');
const raiz = path.join(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');

const DIA = 864e5;
// quinta-feira, 10/12/2026, 14h de Brasília
const AGORA = Date.parse('2026-12-10T17:00:00Z');
const ISO = (t) => new Date(t).toISOString();

/* ---------------- Cenários ---------------- */
test('v1492: cenário vira uma previsão por horizonte (1, 5 e 30 pregões), congelada', () => {
  mem.clear();
  const r = MEM.registrarCenario({ origem: 'aurea:conselho', tk: 'PETR4', chave: 'aurea:conselho', direcao: 'alta', referencia: { preco: 40, data: ISO(AGORA - 6e4), fonte: 'teste' }, afirmacao: 'Alta com gatilho em 42' }, { agora: AGORA });
  assert.ok(r.ok && r.nova);
  assert.equal(r.versao, 1);
  assert.deepEqual(r.previsoes.map((p) => p.horizonte), [1, 5, 30]);
  assert.ok(r.previsoes.every((p) => Object.isFrozen(p) && p.categoria === 'cenario' && p.cenarioId === r.cenarioId));
  // 1 pregão depois de quinta = sexta; 5 pregões = quinta seguinte (pula sábado e domingo)
  assert.equal(new Date(r.previsoes[0].fim).getUTCDay(), 5);
  assert.equal(Math.round((r.previsoes[1].fim - AGORA) / DIA), 7);
  // mesmo cenário em aberto: não duplica
  const de = MEM.registrarCenario({ origem: 'aurea:conselho', tk: 'PETR4', chave: 'aurea:conselho', direcao: 'alta', referencia: { preco: 40, data: ISO(AGORA) }, afirmacao: 'Alta com gatilho em 42' }, { agora: AGORA + 1000 });
  assert.equal(de.nova, false);
  assert.equal(MEM.registros().filter((x) => x.categoria === 'cenario').length, 3);
  assert.equal(MEM.verificar().ok, true);
});

test('v1492: revisão cria versão nova e não sobrescreve a anterior', () => {
  mem.clear();
  const v1 = MEM.registrarCenario({ origem: 'aurea:conselho', tk: 'VALE3', direcao: 'alta', referencia: { preco: 60, data: ISO(AGORA) } }, { agora: AGORA });
  const v2 = MEM.registrarCenario({ origem: 'aurea:conselho', tk: 'VALE3', direcao: 'queda', referencia: { preco: 61, data: ISO(AGORA + 3600e3) } }, { agora: AGORA + 3600e3 });
  assert.equal(v2.versao, 2);
  assert.equal(v2.previsoes[0].substitui, v1.cenarioId);
  const cs = MEM.cenarios({ tk: 'VALE3' });
  assert.equal(cs.length, 2);
  assert.equal(cs.find((c) => c.versao === 1).direcao, 'alta', 'a versão 1 continua como foi registrada');
});

test('v1492: recusa referência futura, direção inválida e horizonte inválido', () => {
  mem.clear();
  assert.equal(MEM.registrarCenario({ origem: 'x', tk: 'PETR4', direcao: 'alta', referencia: { preco: 40, data: ISO(AGORA + DIA) } }, { agora: AGORA }).erro, 'referência posterior ao registro');
  assert.equal(MEM.registrarCenario({ origem: 'x', tk: 'PETR4', direcao: 'sobe', referencia: { preco: 40, data: ISO(AGORA) } }, { agora: AGORA }).erro, 'direção inválida');
  assert.equal(MEM.registrarCenario({ origem: 'x', tk: 'PETR4', direcao: 'alta', horizontes: [0, 999], referencia: { preco: 40, data: ISO(AGORA) } }, { agora: AGORA }).erro, 'horizonte inválido');
  assert.equal(MEM.registrarCenario({ origem: 'x', tk: 'PETR4', direcao: 'alta', referencia: null }, { agora: AGORA }).erro, 'sem preço de referência');
});

test('v1492: avaliação por horizonte usa só preço posterior e dentro da tolerância', () => {
  mem.clear();
  const r = MEM.registrarCenario({ origem: 'aurea:conselho', tk: 'PETR4', direcao: 'alta', limiarPct: 1, referencia: { preco: 40, data: ISO(AGORA) } }, { agora: AGORA });
  const [h1, h5] = r.previsoes;
  const series = { PETR4: [{ t: AGORA - DIA, c: 99 }, { t: h1.fim + 3600e3, c: 41 }, { t: h5.fim + 3600e3, c: 39 }] };
  const a = MEM.avaliar({ series }, { agora: h5.fim + 2 * 3600e3 });
  const st = Object.fromEntries(a.novos.map((x) => [x.horizonte, x.status]));
  assert.deepEqual(st, { 1: 'acerto', 5: 'erro' });
  // horizonte de 30 pregões sem preço depois da tolerância: inconclusivo
  const b = MEM.avaliar({ series }, { agora: r.previsoes[2].fim + 11 * DIA });
  assert.equal(b.novos[0].status, 'inconclusivo');
  const hz = MEM.metricas({ por: 'horizonte' });
  assert.deepEqual(hz.map((x) => x.chave).sort(), ['1 pregão', '30 pregões', '5 pregões']);
  assert.ok(hz.every((x) => x.taxa === null), 'sem amostra mínima não há taxa');
  assert.ok(MEM.aprendizado().porHorizonte.length === 3);
});

test('v1492: cenário lateral acerta quando o movimento fica dentro da faixa', () => {
  mem.clear();
  const r = MEM.registrarCenario({ origem: 'x', tk: 'ITUB4', direcao: 'lateral', limiarPct: 2, horizontes: [1], referencia: { preco: 30, data: ISO(AGORA) } }, { agora: AGORA });
  const a = MEM.avaliar({ series: { ITUB4: [{ t: r.previsoes[0].fim + 1000, c: 30.4 }] } }, { agora: r.previsoes[0].fim + 2000 });
  assert.equal(a.novos[0].status, 'acerto');
  assert.equal(a.novos[0].valor.retornoPct, 1.3);
});

/* ---------------- Correções da avaliação ---------------- */
test('v1492: alerta sem preço cobrindo o prazo não vira erro só porque existem eventos', () => {
  mem.clear();
  MEM.registrarPrevisao({ origem: 'alerta:x', categoria: 'antecipa', tk: 'PETR4', direcao: 'piora', horizonteDias: 10, limiarPct: 10, referencia: { preco: 40, data: ISO(AGORA) } }, { agora: AGORA });
  const ev = [{ empresa: 'outra', quando: ISO(AGORA + DIA), relevancia: 'alta', origem: 'z' }];
  assert.equal(MEM.avaliar({ series: { PETR4: [] }, eventos: ev }, { agora: AGORA + 12 * DIA }).avaliadas, 0);
  assert.equal(MEM.avaliar({ series: { PETR4: [] }, eventos: ev }, { agora: AGORA + 25 * DIA }).novos[0].status, 'inconclusivo');
});

test('v1492: evento previsto sem lista de eventos fica inconclusivo; tese sem data de conferência não conta', () => {
  mem.clear();
  MEM.registrarPrevisao({ origem: 'x', categoria: 'evento', tk: 'PETR4', direcao: 'ocorre', horizonteDias: 5 }, { agora: AGORA });
  assert.equal(MEM.avaliar({}, { agora: AGORA + 6 * DIA }).avaliadas, 0);
  assert.equal(MEM.avaliar({}, { agora: AGORA + 16 * DIA }).novos[0].status, 'inconclusivo');
  mem.clear();
  MEM.registrarPrevisao({ origem: 'x', categoria: 'tese', tk: 'PETR4', direcao: 'piora', horizonteDias: 5 }, { agora: AGORA });
  assert.equal(MEM.avaliar({ estados: { PETR4: 'enfraquecida' } }, { agora: AGORA + 6 * DIA }).avaliadas, 0);
  assert.equal(MEM.avaliar({ estados: { PETR4: 'enfraquecida' }, estadosEm: { PETR4: AGORA + 5.5 * DIA } }, { agora: AGORA + 6 * DIA }).novos[0].status, 'acerto');
});

test('v1492: resultado com dado anterior ao registro não bloqueia a conferência certa', () => {
  mem.clear();
  const p = MEM.registrarPrevisao({ origem: 'x', categoria: 'preco', tk: 'PETR4', direcao: 'alta', horizonteDias: 5, referencia: { preco: 40, data: ISO(AGORA) } }, { agora: AGORA }).previsao;
  const k = 'central-memoria-v1446:local', L = JSON.parse(localStorage.getItem(k));
  L.push({ tipo: 'resultado', ref: p.id, origem: 'x', categoria: 'preco', tk: 'PETR4', status: 'erro', dadoEm: ISO(AGORA - DIA), em: AGORA });
  localStorage.setItem(k, JSON.stringify(L));
  const a = MEM.avaliar({ series: { PETR4: [{ t: AGORA + 5.2 * DIA, c: 45 }] } }, { agora: AGORA + 6 * DIA });
  assert.equal(a.novos[0].status, 'acerto');
});

test('v1492: selo não recalcula a corrente; edição antiga continua aparecendo', () => {
  mem.clear();
  const k = 'central-memoria-v1446:local';
  for (let i = 0; i < MEM.LIM.registros + 5; i++) MEM.registrarPrevisao({ origem: 'o' + i, categoria: 'preco', tk: 'PETR4', direcao: 'alta', horizonteDias: 30, referencia: { preco: 40, data: ISO(AGORA) } }, { agora: AGORA + i });
  let L = JSON.parse(localStorage.getItem(k));
  assert.equal(L[0].tipo, 'selo');
  assert.ok(L[0].ultimoH && L[1].prev === L[0].ultimoH, 'o primeiro registro mantém o hash original de quem veio antes');
  assert.equal(MEM.verificar().ok, true);
  L[5].afirmacao = 'editado';
  localStorage.setItem(k, JSON.stringify(L));
  MEM.registrarPrevisao({ origem: 'novo', categoria: 'preco', tk: 'PETR4', direcao: 'alta', horizonteDias: 30, referencia: { preco: 40, data: ISO(AGORA) } }, { agora: AGORA + 9e6 });
  assert.equal(MEM.verificar().ok, false, 'a edição não é apagada por um selo novo');
});

/* ---------------- Hipóteses da Rádio ---------------- */
const precos = (px, at) => ({ IBOV: { px, at, fonte: 'teste' } });
const hip = (o = {}) => ({ ativo: 'IBOV', hipotese: 'Ibovespa deve seguir em alta com bancos', confirma: { direcao: 'alta', pct: 0.5 }, invalida: { direcao: 'queda', pct: 0.5 }, ...o });

test('v1492 Rádio: registra com id, edição, hora, ativo, condições, prazo e referência', () => {
  RH._limpar('u1');
  const r = RH.registrar([hip(), hip({ confirma: { direcao: 'alta', pct: 1 }, invalida: { direcao: 'alta', pct: 1 } }), hip({ hipotese: 'vago' }), hip({ ativo: 'PETR4' })], { edicao: 'abertura', programaNome: 'Abertura', hora: '10:15', precos: precos(130000, AGORA - 6e4), agora: AGORA, dono: 'u1' });
  assert.equal(r.registradas.length, 1);
  assert.equal(r.recusadas.length, 3);
  const h = r.registradas[0];
  for (const c of ['id', 'edicao', 'hora', 'ativo', 'hipotese', 'confirma', 'invalida', 'prazo', 'referencia']) assert.ok(h[c] != null, c);
  assert.equal(RH.lista({}, 'u1')[0].status, 'aberto');
  // mesma hipótese na mesma edição e dia: não duplica
  assert.equal(RH.registrar([hip()], { edicao: 'abertura', precos: precos(130000, AGORA), agora: AGORA + 1000, dono: 'u1' }).registradas.length, 0);
  // outro usuário não vê
  assert.equal(RH.lista({}, 'u2').length, 0);
});

test('v1492 Rádio: confere sem olhar o futuro e com os quatro desfechos', () => {
  RH._limpar('u1');
  const base = { precos: precos(100, AGORA - 6e4), agora: AGORA, dono: 'u1' };
  RH.registrar([hip()], { ...base, edicao: 'abertura' });
  RH.registrar([hip({ ativo: 'IBOV' })], { ...base, edicao: 'boletim' });
  RH.registrar([hip()], { ...base, edicao: 'plantao' });
  // preço anterior ao registro é ignorado
  assert.equal(RH.conferir(precos(101, AGORA - 3e5), { agora: AGORA + 6e4, dono: 'u1' }).conferidas, 0);
  // +0,6%: as três confirmam
  const c = RH.conferir(precos(100.6, AGORA + 3600e3), { agora: AGORA + 3600e3, dono: 'u1' });
  assert.equal(c.conferidas, 3);
  assert.ok(c.novas.every((x) => x.status === 'confirmado'));
  RH._limpar('u1');
  RH.registrar([hip()], { ...base, edicao: 'abertura' });
  const prazo = RH.lista({}, 'u1')[0].prazo;
  assert.equal(RH.conferir(precos(100.2, prazo), { agora: prazo + 6e4, dono: 'u1' }).novas[0].status, 'parcialmente_confirmado');
  RH._limpar('u1');
  RH.registrar([hip()], { ...base, edicao: 'abertura' });
  assert.equal(RH.conferir(precos(99.4, AGORA + 3600e3), { agora: AGORA + 3600e3, dono: 'u1' }).novas[0].status, 'invalidado');
  RH._limpar('u1');
  RH.registrar([hip()], { ...base, edicao: 'abertura' });
  assert.equal(RH.conferir({}, { agora: prazo + 2 * DIA, dono: 'u1' }).novas[0].status, 'sem_dados');
  assert.equal(RH.verificar('u1').ok, true);
});

test('v1492 Rádio: placar só com amostra mínima e memória do dia para a próxima edição', () => {
  RH._limpar('u3');
  const pl = RH.placar('u3');
  assert.equal(pl.length, 0);
  RH.registrar([hip()], { edicao: 'abertura', hora: '10:15', precos: precos(100, AGORA - 6e4), agora: AGORA, dono: 'u3' });
  RH.conferir(precos(101, AGORA + 3600e3), { agora: AGORA + 3600e3, dono: 'u3' });
  const g = RH.placar('u3').find((x) => x.chave === 'geral');
  assert.equal(g.confirmado, 1);
  assert.equal(g.taxa, null);
  assert.match(g.aviso, /Amostra pequena/);
  const m = RH.memoriaDoDia(new Date(AGORA - 3 * 36e5).toISOString().slice(0, 10), 'u3');
  assert.equal(m[0].edicao, 'Abertura');
  assert.equal(m[0].status, 'Confirmada');
});

test('v1492 Rádio: edição manual quebra a corrente', () => {
  RH._limpar('u4');
  RH.registrar([hip()], { edicao: 'abertura', precos: precos(100, AGORA - 6e4), agora: AGORA, dono: 'u4' });
  RH.conferir(precos(101, AGORA + 3600e3), { agora: AGORA + 3600e3, dono: 'u4' });
  const k = 'radio-hipoteses-v1492:u4', L = JSON.parse(localStorage.getItem(k));
  L[0].hipotese = 'outra coisa dita depois';
  localStorage.setItem(k, JSON.stringify(L));
  assert.equal(RH.verificar('u4').ok, false);
});

/* ---------------- Servidor da Rádio ---------------- */
test('v1492 worker: hipóteses da IA só entram com condição medível e ativo conhecido', async () => {
  const mod = await import(path.join(raiz, 'cloudflare/diario-screeners/aurea-radio-v1406.mjs'));
  const ok = new Set(['IBOV', 'USD/BRL']);
  const r = mod.normalizarHipotesesRadioV1492([
    { ativo: 'IBOV', hipotese: 'Ibovespa sobe com bancos fortes', confirma: { direcao: 'alta', pct: 0.5 }, invalida: { direcao: 'queda', pct: 0.5 } },
    { ativo: 'XPTO3', hipotese: 'Ativo que o Pulso não trouxe', confirma: { direcao: 'alta', pct: 0.5 }, invalida: { direcao: 'queda', pct: 0.5 } },
    { ativo: 'USD/BRL', hipotese: 'Dólar cai com fluxo estrangeiro', confirma: { direcao: 'queda', pct: 9 }, invalida: { direcao: 'alta', pct: 0.3 } },
    { ativo: 'IBOV', hipotese: 'mesma direção nos dois lados', confirma: { direcao: 'alta', pct: 0.5 }, invalida: { direcao: 'alta', pct: 0.5 } },
  ], ok);
  assert.equal(r.length, 1);
  assert.equal(r[0].ativo, 'IBOV');
});

/* ---------------- Ligações na tela ---------------- */
test('v1492: Rádio grava histórico por usuário e registra/confere hipóteses; arquivo carregado no app', () => {
  const e1 = ler('src/intelligence/etapa1.js');
  assert.ok(e1.includes("return RADIO_HIST_KEY+':'+u;"), 'histórico da Rádio separado por usuário');
  assert.match(e1, /DiarioRadioHipoteses\?\.conferir/);
  assert.match(e1, /DiarioRadioHipoteses\?\.registrar/);
  assert.match(e1, /DiarioRadioHipoteses\?\.html/);
  assert.ok(!/localStorage\.setItem\(\s*['"]dt-radio-hist-v1406['"]/.test(e1), 'sem gravação na chave antiga compartilhada');
  const idx = ler('src/index.html'), sw = ler('src/service-worker.js');
  assert.match(idx, /radio-hipoteses\.js\?v=__APP_VERSION__/);
  assert.ok(idx.indexOf('radio-hipoteses.js') < idx.indexOf('etapa1.js'));
  assert.match(sw, /"src\/intelligence\/radio-hipoteses\.js"/);
  assert.match(ler('src/shared/aurea-placar.js'), /registrarCenario/);
  assert.match(ler('src/intelligence/historico-ui.js'), /htmlAprendizado1492/);
  assert.match(ler('src/intelligence/central-modulos.js'), /fechamentosDiarios/);
  const novo = ler('src/intelligence/radio-hipoteses.js');
  assert.ok(!/fetch\(|\.from\(['"]|XMLHttpRequest|createClient/.test(novo), 'registro da Rádio não faz chamadas de rede');
});
