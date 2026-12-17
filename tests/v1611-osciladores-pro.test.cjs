const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const op = require(path.join(ROOT, 'src/analysis/osciladores-pro-v1611.js'));

function makeCandles(n = 80) {
  const out = [];
  let px = 100;
  for (let i = 0; i < n; i++) {
    const step = i < 40 ? 0.6 : (i < 60 ? -0.4 : 0.9);
    const open = px;
    const close = +(open + step + Math.sin(i / 3) * 0.4).toFixed(2);
    const high = +(Math.max(open, close) + 0.5).toFixed(2);
    const low = +(Math.min(open, close) - 0.5).toFixed(2);
    out.push({ time: 1700000000 + i * 3600, open, high, low, close, volume: 1000 + i * 10 });
    px = close;
  }
  return out;
}

test('v1611: release.config.json is integer 1611 (acima da 1610)', () => {
  const rc = JSON.parse(fs.readFileSync(path.join(ROOT, 'release.config.json'), 'utf8'));
  assert.ok(Number.isInteger(rc.version) && rc.version >= 1611);
  assert.equal(rc.bundles['osciladores-pro-v1611.js'], 'src/analysis/osciladores-pro-v1611.js');
});

test('v1611: osciladores-pro-v1611.js calcula canal, momento, convergência e força (ADX)', () => {
  const cs = makeCandles(80);
  const res = op.avaliarSinaisPro(cs);
  assert.equal(res.emFormacao, true);
  assert.ok(['ALTA', 'BAIXA'].includes(res.canal.tendencia));
  assert.ok(Array.isArray(res.canal.sup) && res.canal.sup.length === cs.length);
  assert.ok(['Força compradora', 'Força vendedora'].includes(res.momento.vies));
  assert.ok(['COMPRADO', 'VENDIDO'].includes(res.convergencia.status));
  assert.ok(['ALTA', 'BAIXA'].includes(res.forca.dir));
  assert.ok(['LATERAL', 'FIRME', 'FORTE'].includes(res.forca.rotulo));
  assert.ok(Number.isFinite(res.forca.ultimo) && res.forca.ultimo >= 0);
});

test('v1611: wiring completo em index.html, terminal.html e service-worker CORE sem duplicatas', () => {
  const ih = fs.readFileSync(path.join(ROOT, 'src/index.html'), 'utf8');
  const th = fs.readFileSync(path.join(ROOT, 'src/terminal.html'), 'utf8');
  const sw = fs.readFileSync(path.join(ROOT, 'src/service-worker.js'), 'utf8');
  assert.ok(ih.includes('osciladores-pro-v1611.js'), 'index.html carrega osciladores-pro-v1611.js');
  assert.ok(th.includes('osciladores-pro-v1611.js'), 'terminal.html carrega osciladores-pro-v1611.js');
  const m = sw.match(/const\s+CORE\s*=\s*\[([\s\S]*?)\];/);
  assert.ok(m, 'const CORE encontrado');
  const itens = [...m[1].matchAll(/['"]([^'"]+)['"]/g)].map(x => x[1]);
  assert.equal(itens.length, new Set(itens).size, 'Sem duplicatas em CORE');
  assert.ok(itens.includes('osciladores-pro-v1611.js'), 'CORE contém osciladores-pro-v1611.js');
});

test('v1611: Motor Vivo .mv16-sw não fica preso atrás do topo (position: relative) e tecnico-ui tem toggle Modo Pro', () => {
  const mv = fs.readFileSync(path.join(ROOT, 'src/analysis/motor-vivo-v1600.js'), 'utf8');
  const tu = fs.readFileSync(path.join(ROOT, 'src/analysis/tecnico-ui.js'), 'utf8');
  assert.ok(mv.includes('.mv16-sw{position:relative;'), '.mv16-sw deve ser position:relative');
  assert.ok(!mv.includes('.mv16-sw{position:sticky;top:0;'), '.mv16-sw não pode mais ser sticky top:0');
  assert.ok(tu.includes('data-tech-pro-toggle'), 'Botão toggle Modo Pro presente em tecnico-ui.js');
  assert.ok(tu.includes('op1611-tech-mount'), 'Container de montagem do Modo Pro presente');
});
