// v1651 — Research usa o mesmo preço do resto do app (Profit → TradingView) e refaz P/L, P/VP e DY com ele.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const S = fs.readFileSync(path.join(__dirname, '..', 'src', 'analysis', 'analises-plus.js'), 'utf8');

// v1652: a busca em lotes de 60 na rota pública passou para o módulo central (DiarioDados.garantirPrecos →
// DiarioPreco.garantir); o Research só pede e lê DiarioDados.preco. A intenção (Profit primeiro, o mais novo depois,
// múltiplos refeitos pelo preço usado, sem timer) continua testada aqui e em v1652-research-fonte-unica.
test('v1651: rota pública de cotações em lotes de 60 e sem timer próprio', () => {
  const U = fs.readFileSync(path.join(__dirname, '..', 'src', 'shared', 'preco-unico.js'), 'utf8');
  assert.match(U, /const ROTA = 'https:\/\/diario-trader\.lucianosilva43567\.workers\.dev\/v1\/cotacoes-ativos'/);
  assert.match(U, /for \(let i = 0; i < lista\.length; i \+= 60\)/);
  assert.match(S, /D\.garantirPrecos\(tks,'BR'\)/);
  assert.match(S, /const now=Date\.now\(\),ttl=pregaoB3\(now\)\?60000:300000;/);
  assert.doesNotMatch(S.slice(S.indexOf('const PX1651'), S.indexOf('function aplicaProfit')), /setInterval/);
});

test('v1651: Profit ao vivo primeiro; o mais novo entre Profit salvo e TradingView depois', () => {
  // v1652: a regra é a de DiarioDados.escolherPreco (Profit ≤ 3 min → o mais novo; empate de 1 s fica com o Profit).
  const D = require('../src/shared/dados-unicos-v1652.js');
  const agora = Date.parse('2026-12-18T15:00:00Z');
  const vivo = D.escolherPreco({ profit: { px: 46, at: new Date(agora - 30000).toISOString() }, outros: [{ px: 45.9, at: new Date(agora - 1000).toISOString() }] }, agora);
  assert.equal(vivo.fonte, 'Profit'); assert.equal(vivo.aoVivo, true);
  const novo = D.escolherPreco({ profitSalvo: { px: 45.71, em: '2026-12-17T20:00:00Z' }, outros: [{ px: 45.86, at: '2026-12-17T21:10:00Z', fonte: 'TradingView' }] }, agora);
  assert.equal(novo.px, 45.86);
  assert.match(S, /const q=precoUnico1652\(r\.ticker,'BR'\);/);
  assert.match(S, /if\(aberto&&fresco\)\{r\.profit=1;r\.precoFonte='Profit';vivos\+\+\}/);
});

test('v1651: múltiplos refeitos pelo preço usado', () => {
  // v1652: refeitos por DiarioDados.multiplos (a conta antiga fica só sem o módulo central)
  assert.match(S, /D\.multiplos\(\{preco_base1652:p0,pl:b\.pl,pvp:b\.pvp,dividend_yield:b\.dy,valor_mercado_brl:b\.cap,ev_ebitda:b\.ev\},r\.preco\)/);
  assert.match(S, /r\.pl=b\.pl!=null\?b\.pl\*f:b\.pl;r\.pvp=b\.pvp!=null\?b\.pvp\*f:b\.pvp;r\.dy=b\.dy!=null\?b\.dy\/f:b\.dy/);
  // PETR3: base 45,71 com P/L 4,2 e DY 8,1% → a 45,86 vira P/L 4,21 e DY 8,07%
  const f = 45.86 / 45.71;
  assert.equal(+(4.2 * f).toFixed(2), 4.21);
  assert.equal(+(8.1 / f).toFixed(2), 8.07);
  assert.match(S, /Fundamentos '\+E\(new Date\(st\.snapshotEm\)/);
});

test('v1651: ponte avisa quando o Python da Microsoft Store não acha o RTD', () => {
  const P = fs.readFileSync(path.join(__dirname, '..', 'bridge-profit', 'ponte_profit_cloudflare.py'), 'utf8');
  const V = fs.readFileSync(path.join(__dirname, '..', 'src', 'shared', 'ponte-versao-v1501.js'), 'utf8');
  assert.match(P, /PONTE_VERSAO = 1673/);
  assert.match(V, /const PONTE_ATUAL = 1673;/);
  assert.match(P, /GetCurrentPackageFullName\(ctypes\.byref\(n\), None\) != 15700/);
  const B = fs.readFileSync(path.join(__dirname, '..', 'bridge-profit', 'INSTALAR_E_INICIAR.bat'), 'utf8');
  assert.ok(B.indexOf('pythoncore-3*') > 0 && B.indexOf('pythoncore-3*') < B.indexOf('where python'), 'python.exe real antes do atalho');
  const I = fs.readFileSync(path.join(__dirname, '..', 'bridge-profit', 'INICIAR CLOUDFLARE.bat'), 'utf8');
  assert.ok(I.indexOf('INSTALAR_E_INICIAR.bat.tmp') < I.indexOf('call "%~dp0INSTALAR_E_INICIAR.bat"'));
  assert.match(P, /-2147221005/);
});

test('v1651: preço justo e gráfico de valuation da ficha usam o preço atual', () => {
  const A = fs.readFileSync(path.join(__dirname, '..', 'src', 'analysis', 'analises.js'), 'utf8');
  // v1652: primeiro o preço único do módulo central (DiarioDados.px); o do Research e o DiarioPreco como reserva.
  assert.match(A, /const pxv=Number\(w\.DiarioDados\?\.px\?\.\(row\.ticker,'BR',/);
  assert.match(A, /const pv=Number\(w\.DiarioDados\?\.px\?\.\(row\?\.ticker,'BR',null\)\)\|\|Number\(w\.DiarioAnalisesPlus\?\.precoJustoAtivo\?\.\(row\?\.ticker\)\?\.preco\)/);
});
