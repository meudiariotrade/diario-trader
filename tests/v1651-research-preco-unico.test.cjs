// v1651 — Research usa o mesmo preço do resto do app (Profit → TradingView) e refaz P/L, P/VP e DY com ele.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const S = fs.readFileSync(path.join(__dirname, '..', 'src', 'analysis', 'analises-plus.js'), 'utf8');

test('v1651: rota pública de cotações em lotes de 60 e sem timer próprio', () => {
  assert.match(S, /const ROTA_PX1651='https:\/\/diario-trader\.lucianosilva43567\.workers\.dev\/v1\/cotacoes-ativos'/);
  assert.match(S, /for\(let i=0;i<tks\.length;i\+=60\)/);
  assert.match(S, /const now=Date\.now\(\),ttl=pregaoB3\(now\)\?60000:300000;/);
  assert.doesNotMatch(S.slice(S.indexOf('const PX1651'), S.indexOf('function aplicaProfit')), /setInterval/);
});

test('v1651: Profit ao vivo primeiro; o mais novo entre Profit salvo e TradingView depois', () => {
  assert.match(S, /if\(aberto&&validoNegocio\(vivo,now,180000\)\)/);
  assert.match(S, /else if\(salvoOk&&!\(hPub>hSalvo\+60000\)\)/);
  assert.match(S, /else if\(pub\)\{\s*r\.preco=pub\.px/);
});

test('v1651: múltiplos refeitos pelo preço usado', () => {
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
  assert.match(P, /PONTE_VERSAO = 1651/);
  assert.match(V, /const PONTE_ATUAL = 1651;/);
  assert.match(P, /GetCurrentPackageFullName\(ctypes\.byref\(n\), None\) != 15700/);
  const B = fs.readFileSync(path.join(__dirname, '..', 'bridge-profit', 'INSTALAR_E_INICIAR.bat'), 'utf8');
  assert.ok(B.indexOf('pythoncore-3*') > 0 && B.indexOf('pythoncore-3*') < B.indexOf('where python'), 'python.exe real antes do atalho');
  const I = fs.readFileSync(path.join(__dirname, '..', 'bridge-profit', 'INICIAR CLOUDFLARE.bat'), 'utf8');
  assert.ok(I.indexOf('INSTALAR_E_INICIAR.bat.tmp') < I.indexOf('call "%~dp0INSTALAR_E_INICIAR.bat"'));
  assert.match(P, /-2147221005/);
});

test('v1651: preço justo e gráfico de valuation da ficha usam o preço atual', () => {
  const A = fs.readFileSync(path.join(__dirname, '..', 'src', 'analysis', 'analises.js'), 'utf8');
  assert.match(A, /const pxv=Number\(rk\?\.preco\)>0\?Number\(rk\.preco\):Number\(w\.DiarioPreco\?\.get\?\.\(row\.ticker,'br'\)\?\.px\)/);
  assert.match(A, /const pv=Number\(w\.DiarioAnalisesPlus\?\.precoJustoAtivo\?\.\(row\?\.ticker\)\?\.preco\)\|\|Number\(w\.DiarioPreco\?\.get\?\.\(row\?\.ticker,'br'\)\?\.px\)/);
});
