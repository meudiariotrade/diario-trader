const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('v1593: analises.js oculta subnav de Rankings quando ficha de ativo está aberta em tela cheia', () => {
  const src = read('src/analysis/analises.js');
  assert.match(src, /const fullAtivo=!!w\.DiarioAnalisesPlus\?\.ativoAberto\?\.\(\)/);
  assert.match(src, /an-ativo-full/);
  assert.match(src, /refresh:\(\)=>update\(\)/);
});

test('v1593: analises-plus.js tem barra superior única, ADRs, Moedas (USD/BRL), Commodities inline e 118 Ações EUA', () => {
  const src = read('src/analysis/analises-plus.js');
  assert.match(src, /function barraAtivoTopo\(tk,classeLabel\)/);
  assert.match(src, /data-ap-voltar-topo/);
  assert.match(src, /data-ap-lupa/);
  assert.match(src, /function viewFichaCommodity\(tk\)/);
  assert.match(src, /function viewAdrAtivo\(tk\)/);
  assert.match(src, /function viewUsBasico\(tk,info\)/);
  assert.match(src, /normTk1593\(v\)/);
  assert.match(src, /PBR:\{nome:'Petrobras ADR',bolsa:'NYSE',b3:'PETR4'/);
  assert.match(src, /USDBRL:\{par:'USD\/BRL'/);
  assert.match(src, /XAUUSD:\{par:'XAU\/USD'/);
  assert.match(src, /ativoAberto:\(\)=>!!\(/);
  assert.match(src, /tipo==='commodity'/);
  assert.match(src, /tipo==='adr'/);
  assert.match(src, /tipo==='moeda'/);
});

test('v1593: commodities-ficha-v1555.js suporta montagem inline em tela cheia e delegação unificada', () => {
  const src = read('src/market/commodities-ficha-v1555.js');
  assert.match(src, /function montarEm\(el, simboloOuId/);
  assert.match(src, /function soltar\(el\)/);
  assert.match(src, /function listarCatalogo\(\)/);
  assert.match(src, /data-cmd-term=/);
  assert.match(src, /w\.DiarioAnalisesPlus\?\.abrirFicha/);
});

test('v1593: ficha-ativo.js reconhece todas as moedas, usa CQ.d e pubCandles e roteia commodities para tela cheia', () => {
  const src = read('src/shared/ficha-ativo.js');
  assert.match(src, /NOK\|SEK\|SGD\|XAU\|HKD\|INR\|KRW/);
  assert.match(src, /const d0=w\.CQ\?\.d/);
  assert.match(src, /clTk==='moeda'\|\|clTk==='cripto'\|\|clTk==='indice'/);
  assert.match(src, /w\.DiarioAnalisesPlus\?\.abrirFicha/);
});

test('v1593: busca global (lupa) pesquisa todas as classes e abre direto na ficha unificada', () => {
  const src = read('src/domains/layers/03-apresentacao.js');
  const bundle = read('camadas-v560.js');
  for (const s of [src, bundle]) {
    assert.match(s, /\["us","Ações EUA"\]/);
    assert.match(s, /\["adr","ADRs Brasil \(NY\)"\]/);
    assert.match(s, /\["commodity","Commodities"\]/);
    assert.match(s, /\["moeda","Moedas \(FX\)"\]/);
    assert.match(s, /\["cripto","Cripto"\]/);
    assert.match(s, /w\.DiarioFicha\?\.abrir/);
    assert.match(s, /carregarUS\?\.\(false\)/);
  }
});

test('v1593: Worker Cloudflare expandido para 118 Ações EUA em macro-gerado.mjs, producao-snapshot-v894.mjs e gerar-worker-macro.cjs', () => {
  const gen = read('scripts/gerar-worker-macro.cjs');
  const macro = read('cloudflare/diario-noticias/macro-gerado.mjs');
  const snap = read('cloudflare/diario-noticias/producao-snapshot-v894.mjs');

  assert.match(gen, /v1593: expande Se\.us/);
  for (const tk of ['ADBE', 'CRWD', 'PANW', 'GS', 'BLK', 'ABBV', 'MCD', 'CAT', 'LMT', 'MSTR', 'SOFI', 'HOOD', 'NVO']) {
    assert.ok(macro.includes(`'${tk}'`), `macro-gerado.mjs missing ${tk}`);
    assert.ok(snap.includes(`"${tk}"`), `producao-snapshot-v894.mjs missing ${tk}`);
  }

  // Count unique US items in producao-snapshot-v894.mjs Se.us
  const m = snap.match(/us:\{nome:"[^"]+",itens:\[(.*?)\]\},adr:/);
  assert.ok(m, 'Se.us block not found in producao-snapshot-v894.mjs');
  const tickers = [...m[1].matchAll(/v\("(?:NASDAQ|NYSE|AMEX)","([^"]+)"/g)].map((x) => x[1]);
  assert.equal(tickers.length, 118, `expected 118 US stocks, got ${tickers.length}`);
  assert.equal(new Set(tickers).size, 118, 'duplicate US tickers found in Se.us');
});

test('v1593 extras: ficha-extras-v1593.js tem mini gráfico SVG (6M/1A/5A/20A), régua 52s/RSI/ATR, notas, arbitragem ADR×B3, força relativa EUA, Carry FX e Binance Futures Cripto', () => {
  const src = read('src/shared/ficha-extras-v1593.js');
  const idx = read('index.html');
  assert.match(idx, /src\/shared\/ficha-extras-v1593\.js\?v=\d+/);
  assert.match(src, /function renderMiniSvg\(/);
  assert.match(src, /'6M', '1A', '5A', '20A'/);
  assert.match(src, /function renderRegua52\(/);
  assert.match(src, /function calcRSI14\(/);
  assert.match(src, /function calcATR14\(/);
  assert.match(src, /function renderArbitragemAdr\(/);
  assert.match(src, /function renderForcaRelativaUS\(/);
  assert.match(src, /function renderFxExtras\(/);
  assert.match(src, /function renderCriptoExtras\(/);
  assert.match(src, /fapi\.binance\.com\/fapi\/v1\/premiumIndex/);
  assert.match(src, /dt-niveis-ativo-v1593/);
});

test('v1593 extras: commodities-ficha-v1555.js inclui paridade em BRL e ponte clicável para ações ligadas', () => {
  const src = read('src/market/commodities-ficha-v1555.js');
  assert.match(src, /function renderParidadeEAcoesV1593\(/);
  assert.match(src, /CMD_ACOES_1593/);
  assert.match(src, /data-cmd-ir-acao=/);
  assert.match(src, /Paridade Estimada em Reais/);
});

test('v1597 padronização layout BR: Commodities e Ações EUA usam hero, 1 CTA dourado, grid 2x2 e sub-abas horizontais em linha única igual ações BR', () => {
  const cmd = read('src/market/commodities-ficha-v1555.js');
  const ap = read('src/analysis/analises-plus.js');
  assert.match(cmd, /class="ap-hero"/);
  assert.match(cmd, /class="ap-acoes-sec"/);
  assert.match(cmd, /class="ap-subs"/);
  assert.match(cmd, /CMD_CURTO_1594/);
  assert.match(cmd, /DiarioFichaExtras1593\?\.htmlSlot\?\./);
  assert.match(ap, /\['visao','Visão geral'\],(?:\.\.\.\(GS\(\)\?\[\['setor','Setor'\]\]:\[\]\),)?\['raiox','Raio-X'\],\['div','Valuation & DCF'\]/);
  assert.match(ap, /flex-wrap:nowrap!important;overflow-x:auto;/);
});
