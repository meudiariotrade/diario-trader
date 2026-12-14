'use strict';
/* v1507 — rótulos do gráfico de fundos sem sobrepor, painel de estágios do Scanner sem quebrar letra a letra,
 * botão Cartões no PC e sinais/entradas da Carteira só com o pregão aberto (cripto 24h). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

/* Funções do gráfico tiradas do próprio arquivo do app (sem carregar a tela toda). */
function funcoesGrafico() {
  const src = ler('src/analysis/analises.js');
  const corte = (ini, fim) => { const a = src.indexOf(ini), b = src.indexOf(fim, a); assert.ok(a >= 0 && b > a, ini); return src.slice(a, b); };
  const codigo = corte('function separarRotulos1507', 'function desenharSvgAcaoCdi') + corte('function desenharSvgFundosCvm', 'async function carregarBlocoFundosCvm');
  const E = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return new Function('E', codigo + ';return {separarRotulos1507,soltarConteiner1507,desenharSvgFundosCvm};')(E);
}

test('v1507: valores iguais no fim das linhas viram um rótulo só, e rótulos diferentes ficam a 12px um do outro', () => {
  const { separarRotulos1507 } = funcoesGrafico();
  const g = separarRotulos1507([
    { y: 50, txt: '5,9%', cor: '#a' }, { y: 51, txt: '5,9%', cor: '#b' },
    { y: 120, txt: '2,4%', cor: '#c' }, { y: 120.5, txt: '2,4%', cor: '#d' }, { y: 123, txt: '2,5%', cor: '#e' },
  ], 12, 16, 174);
  assert.deepEqual(g.map((x) => x.txt), ['5,9%', '2,4%', '2,5%']);
  assert.deepEqual(g[0].cores, ['#a', '#b']);
  assert.deepEqual(g[1].cores, ['#c', '#d']);
  for (let i = 1; i < g.length; i++) assert.ok(g[i].y - g[i - 1].y >= 12 - 1e-9, 'rótulos colados: ' + JSON.stringify(g));
  /* Presos dentro da área do gráfico. */
  const b = separarRotulos1507([{ y: 170, txt: '1', cor: '#a' }, { y: 172, txt: '2', cor: '#b' }, { y: 173, txt: '3', cor: '#c' }], 12, 16, 174);
  assert.ok(b.every((x) => x.y <= 174 && x.y >= 16));
  for (let i = 1; i < b.length; i++) assert.ok(b[i].y - b[i - 1].y >= 12 - 1e-9);
});

test('v1507: gráfico de fundos com dois pares de valores iguais não desenha número em cima de número', () => {
  const { desenharSvgFundosCvm } = funcoesGrafico();
  const info = { f: [
    { n: 'Fundo A', p: [3, 4, 5.9], d: 1 }, { n: 'Fundo B', p: [2, 3, 5.9], d: 2 },
    { n: 'Fundo C', p: [1, 2, 2.4], d: 0 }, { n: 'Fundo D', p: [2, 2, 2.4], d: 0 }, { n: 'Fundo E', p: [1, 1, 1.0], d: 0 },
  ] };
  const svg = desenharSvgFundosCvm('BRSR6', info, ['ago', 'set', 'out']);
  const textos = [...svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)" font-size="10" font-weight="800"[^>]*>([^<]+)<\/text>/g)].map((m) => ({ x: +m[1], y: +m[2], t: m[3] }));
  assert.deepEqual(textos.map((x) => x.t).sort(), ['1,0%', '2,4%', '5,9%']);
  const ys = textos.map((x) => x.y).sort((a, b) => a - b);
  for (let i = 1; i < ys.length; i++) assert.ok(ys[i] - ys[i - 1] >= 11.9, 'rótulos sobrepostos: ' + ys.join(', '));
  /* Cada par igual ganha uma bolinha por cor ao lado do número. */
  assert.equal((svg.match(/r="3" fill="/g) || []).length, 4);
});

test('v1507: o contêiner do gráfico sai do estado de carregando (grade centralizada e apagada)', () => {
  const { soltarConteiner1507 } = funcoesGrafico();
  const el = { style: { display: 'grid', placeItems: 'center', opacity: '.75', minHeight: '180px' } };
  soltarConteiner1507(el);
  assert.equal(el.style.display, 'block');
  assert.equal(el.style.placeItems, '');
  assert.equal(el.style.opacity, '1');
  const src = ler('src/analysis/analises.js');
  assert.match(src, /alvo\.innerHTML=desenharSvgFundosCvm\([^;]+;\s*soltarConteiner1507\(alvo\)/);
  assert.match(src, /alvo\.innerHTML=desenharSvgAcaoCdi\([^;]+;\s*soltarConteiner1507\(alvo\)/);
});

test('v1507: painel de estágios do Scanner Técnico na coluna lateral usa a classe certa e não força 6 colunas', () => {
  const css = ler('analises.css');
  assert.match(css, /html body #an-root \.tech-side-card \.tech-opp-board\{grid-template-columns:repeat\(auto-fit,minmax\(132px,1fr\)\)!important/);
  const ui = ler('src/analysis/tecnico-ui.js');
  assert.match(ui, /class="tech-opp-board"/);
});

test('v1507: Cartões | Tabela vale no PC (padrão tabela no PC, escolha gravada respeitada)', () => {
  const ui = ler('src/analysis/tecnico-ui.js');
  assert.match(ui, /TT\.lerModo\(pcT\?'tabela':'cards'\)/);
  assert.match(ui, /modoT==='tabela'\?' tech1307-tabela':' tech1307-cards'/);
  const css = ler('analises.css');
  assert.match(css, /@media\(min-width:860px\)\{\n #an-root \.tech1307-cards \.tech-cards-mobile\{display:grid/);
  assert.match(css, /#an-root \.tech1307-cards \.tech-desk-table\{display:none\}/);
  const tt = ler('src/shared/tecnico-tabela-v1307.js');
  assert.match(tt, /return padrao === 'tabela' \? 'tabela' : 'cards'/);
});

test('v1507: topo da ficha compacto no PC e igual no celular', () => {
  const plus = ler('src/analysis/analises-plus.js');
  assert.match(plus, /@media\(min-width:901px\)\{[\s\S]{0,200}\.ap-hero\{grid-template-columns:minmax\(280px,1fr\) minmax\(0,1\.5fr\)/);
  assert.match(plus, /\.ap-acoes-sec\{display:contents\}/);
});

test('v1507: "Comparação completa com IA" do Duelo (e "Dossiê completo" da Mesa) abre o parecer na própria tela', () => {
  const src = ler('src/analysis/analises.js');
  assert.match(src, /if\(b\.dataset\.anBrCmd\)\{const naTela1507=conselhoModo!=='especialistas'&&!!b\.closest\('\.an-briefing'\);if\(naTela1507\)cmdOrigem1507=conselhoModo;else conselhoModo='especialistas';/);
  assert.match(src, /if\(conselhoModo!=='especialistas'\)return cmdOrigem1507&&cmdOrigem1507===conselhoModo\?current:null;/);
  assert.match(src, /\$\{briefingCard\(\)\}\$\{message\?[^`]+\$\{activeJob\(\)\?report\(\):''\}`/);
  assert.match(src, /data-an-br-cmd="COMPARE '\+E\(d\.a\.ticker\)/);
});

/* ---------- Sinais e entradas só no pregão ---------- */
const RealDate = Date;
let fixo = RealDate.now();
function relogio(iso) { fixo = RealDate.parse(iso); }
global.Date = class extends RealDate {
  constructor(...a) { super(...(a.length ? a : [fixo])); }
  static now() { return fixo; }
  static parse(s) { return RealDate.parse(s); }
  static UTC(...a) { return RealDate.UTC(...a); }
};
const memStore = new Map();
global.localStorage = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => { memStore.set(k, String(v)); },
  removeItem: (k) => { memStore.delete(k); },
  clear: () => { memStore.clear(); },
};
/* Endereço do app real (fora do modo de teste, que libera a janela de execução). */
global.location = { hostname: 'diario-trader.pages.dev', search: '' };
require('../src/shared/sessoes-mercado.js');
const T = require('../src/analysis/research-teses-quant.js');

const linha = (ticker, market, over = {}) => ({
  ticker, market,
  buy: { valid: true, eligible: true, closedValidated: true, barCount: 400, stage: 'confirmado', score: 7.5, price: 40, flags: [], pisani: { breakout: true, pullback: true }, metrics: { mtf: true, obvConfirmed: true }, structure: { dow: { trend: 'alta' } }, plan: { entry: 40, stop: 38, target1: 44, target2a: 46, rr: 2 }, ...over },
  sell: { valid: false },
});
const SABADO = '2026-12-12T13:28:00Z'; /* sábado, 10:28 em Brasília */
const SEXTA = '2026-12-11T17:00:00Z';  /* sexta, 14:00 em Brasília (B3 e EUA abertos) */

test('v1507: no sábado a varredura não gera sinal nem entrada de B3 e EUA; cripto continua', () => {
  localStorage.clear();
  relogio(SABADO);
  const r = T.syncFromTechnicalScan([linha('MDIA3', 'BR'), linha('AAL', 'US'), linha('BTCUSDT', 'CRYPTO')], { tf: '1d' });
  assert.equal(r.criadas, 1, 'só a cripto pode abrir entrada no sábado');
  const tecs = JSON.parse(localStorage.getItem([...memStore.keys()].find((k) => /tec/i.test(k) && /BTCUSDT/.test(memStore.get(k)) && /"tipo":"tecnica"/.test(memStore.get(k)))) || '[]');
  assert.deepEqual(tecs.filter((t) => t.status === 'ativa').map((t) => t.market), ['CRYPTO']);
  assert.deepEqual(T.sinaisTecnico().map((x) => x.ticker), ['BTCUSDT']);
});

test('v1507: no pregão da sexta os sinais de B3 e EUA nascem normalmente e ficam no fim de semana', () => {
  localStorage.clear();
  relogio(SEXTA);
  const r = T.syncFromTechnicalScan([linha('MDIA3', 'BR'), linha('AAL', 'US')], { tf: '1d' });
  assert.equal(r.criadas, 2);
  assert.deepEqual(T.sinaisTecnico().map((x) => x.ticker).sort(), ['AAL', 'MDIA3']);
  /* Sábado: a varredura sem sinal não apaga a lista nem troca a data do sinal da sexta. */
  relogio(SABADO);
  T.syncFromTechnicalScan([{ ticker: 'MDIA3', market: 'BR', buy: { valid: false }, sell: { valid: false } }, linha('AAL', 'US', { price: 41 })], { tf: '1d' });
  const l = T.sinaisTecnico();
  assert.deepEqual(l.map((x) => x.ticker).sort(), ['AAL', 'MDIA3']);
  for (const x of l) assert.equal(x.geradoEm, new RealDate(RealDate.parse(SEXTA)).toISOString());
});

test('v1507: sinais de B3/EUA que versões antigas gravaram no sábado não aparecem na Carteira', () => {
  localStorage.clear();
  relogio(SEXTA);
  T.syncFromTechnicalScan([linha('MDIA3', 'BR')], { tf: '1d' });
  const chave = [...memStore.keys()].find((k) => /MDIA3/.test(memStore.get(k)) && /"geradoEm"/.test(memStore.get(k)) && /"alertas"/.test(memStore.get(k)));
  assert.ok(chave, 'lista de sinais não encontrada');
  const lista = JSON.parse(memStore.get(chave));
  lista.push({ ...lista[0], ticker: 'USIM3', geradoEm: SABADO, em: SABADO }, { ...lista[0], ticker: 'ETHUSDT', market: 'CRYPTO', geradoEm: SABADO, em: SABADO });
  memStore.set(chave, JSON.stringify(lista));
  relogio(SABADO);
  assert.deepEqual(T.sinaisTecnico().map((x) => x.ticker).sort(), ['ETHUSDT', 'MDIA3']);
});

test('v1507: botões do Conselho não abrem mais o chat da Áurea; a resposta fica na aba', () => {
  const an = ler('src/analysis/analises.js');
  assert.equal((an.match(/TraderChat/g) || []).length, 0, 'nenhum botão do Conselho abre o chat');
  assert.match(an, /if\(b\.dataset\.anAureaPrompt\)\{const p=b\.dataset\.anAureaPrompt;void perguntarNaAba1507\(/);
  assert.match(an, /'@dalio '\+q;void perguntarNaAba1507\(/);
  assert.match(an, /'@helmer '\+q;void perguntarNaAba1507\(/);
  assert.match(an, /function briefingCard\(\)\{return briefingCardBase1507\(\)\+aureaPainel1507\(\)\}/);
  assert.match(an, /mesaReuniao1507=\{tk:mesaTk,em:Date\.now\(\)\}/, '"Reunir O Conselho" marca a reunião');
  assert.match(an, /an-mesa-reuniao/);
  assert.match(an, /dispatchEvent\(new CustomEvent\('diario:analises-render'\)\)/);
});

test('v1507: Debate Touro × Urso + Risco da Mesa responde na Mesa, não no chat', async () => {
  const chamadas = [];
  let chatAberto = 0;
  globalThis.TraderChat = { open: () => { chatAberto++; } };
  globalThis.DiarioConselhoAba1507 = { perguntar: async (p, o) => { chamadas.push([p, o]); return true; } };
  const arq = require.resolve('../src/shared/conselho-debate-v1363.js');
  delete require.cache[arq];
  try {
    const deb = require(arq);
    deb.debateNaMesa('vale3');
    assert.equal(chatAberto, 0);
    assert.equal(chamadas.length, 1);
    assert.match(chamadas[0][0], /VALE3/);
    assert.equal(chamadas[0][1].aba, 'mesa');
    assert.equal(chamadas[0][1].mesaTk, 'VALE3');
    const src = ler('src/shared/conselho-debate-v1363.js');
    assert.match(src, /debateNaMesa\(tk\);/, 'o botão da Mesa usa o debate na própria tela');
    assert.match(src, /addEventListener\('diario:analises-render'/);
  } finally {
    delete globalThis.TraderChat;
    delete globalThis.DiarioConselhoAba1507;
    delete require.cache[arq];
  }
});
