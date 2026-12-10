const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.join(__dirname, '..');
const V = require('../src/shared/cotacoes-vivas.js');
const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');

test('v1438: lê números em formato brasileiro e sabe se subiu ou caiu', () => {
  assert.equal(V.numeroBr('165.566'), 165566);
  assert.equal(V.numeroBr('5,7779'), 5.7779);
  assert.equal(V.numeroBr('47.013,68'), 47013.68);
  assert.equal(V.numeroBr('−1,51%'), -1.51);
  assert.equal(V.numeroBr('—'), null);
  assert.equal(V.direcao('165.566', '165.610'), 1);
  assert.equal(V.direcao('5,7779', '5,7701'), -1);
  assert.equal(V.direcao('7.046,57', '7.046,57'), 0);
  assert.equal(V.direcao('—', '7.046,57'), 0, 'sem número antes não inventa direção');
});

test('v1438: plano troca só os textos quando os cards são os mesmos', () => {
  const a = [{ rotulo: 'Ibovespa', valor: '165.566', tom: 'ui-r', detalhe: '-1,51%' }, { rotulo: 'Dólar', valor: '5,7779', tom: 'ui-r', detalhe: '-0,03%' }];
  assert.deepEqual(V.plano(a, a.map((x) => ({ ...x }))), { modo: 'nada', mudas: [] });
  const b = [{ ...a[0], valor: '165.700', detalhe: '-1,43%' }, a[1]];
  assert.deepEqual(V.plano(a, b), { modo: 'textos', mudas: [{ i: 0, dir: 1 }] });
  assert.equal(V.plano(a, [a[0]]).modo, 'trocar', 'card a menos');
  assert.equal(V.plano([{ ...a[0], esqueleto: true }, a[1]], a).modo, 'trocar', 'esqueleto vira cards reais');
});

test('v1438: esqueleto tem os rótulos reais, aviso para leitor de tela e nenhum <b> (não rola número)', () => {
  const h = V.esqueletoKpis(['Ibovespa', 'Dólar']);
  assert.match(h, /aria-busy="true"/);
  assert.match(h, /Carregando cotações/);
  assert.equal((h.match(/class="ui-kpi dv-skel"/g) || []).length, 2);
  assert.match(h, /<span>Ibovespa<\/span>/);
  assert.doesNotMatch(h, /<b[ >]/);
});

test('v1438: sem rede nova, sem timer próprio, brilho finito e movimento reduzido respeitado', () => {
  const src = ler('src/shared/cotacoes-vivas.js');
  assert.doesNotMatch(src, /fetch\(|XMLHttpRequest|setInterval|supabase/i);
  assert.doesNotMatch(src, /infinite/);
  assert.match(src, /prefers-reduced-motion/);
  const tape = ler('src/market/tape-live.js');
  assert.match(tape, /DiarioVivo\?\.atualizarInicio/);
  assert.equal((tape.match(/setInterval\(/g) || []).length, 3, 'mesmos intervalos de antes');
  assert.match(ler('src/domains/layers/03-apresentacao.js'), /window\.DiarioInicioKpisV1438=v829MercadoKpis/);
  for (const f of ['src/index.html', 'src/service-worker.js']) assert.match(ler(f), /src\/shared\/cotacoes-vivas\.js/);
  assert.match(ler('src/market/termometro-abertura-v670.js'), /data-odo="dt670-'\+nome\+'"/);
});

test('v1438: contagem de entrada avisa os números rolando e gráficos entram uma vez', () => {
  const t = ler('src/shared/transicao-tela-v1303.js');
  assert.match(t, /setAttribute\('data-contando'/);
  assert.match(t, /querySelectorAll\(NUMEROS\)\]\.slice\(0, MAX_NUMEROS\)\.forEach\(\(el\) => contar\(el\)\)/);
  assert.match(t, /querySelectorAll\(GRAFICOS\)/);
  assert.match(ler('src/shared/ui-momentos.js'), /getAttribute\('data-contando'\)/);
});

test('v1438: no Início, atualiza só o valor que mudou, colore alta/baixa e preserva o último dado', () => {
  let JSDOM;
  try { ({ JSDOM } = require('jsdom')); } catch (e) { return; }
  const kpi = (r, v, tom, d) => '<div class="ui-kpi"><span>' + r + '</span><b class="' + tom + '">' + v + '</b><small>' + d + '</small></div>';
  const sec = (itens) => '<section class="v4-summary v829-kpis" aria-label="Resumo do mercado"><div class="ui-kpis">' + itens.join('') + '</div></section>';
  const dom = new JSDOM('<!doctype html><body><div id="app"><div class="v4-page v4-home">' +
    sec([kpi('Ibovespa', '165.566', 'ui-r', '-1,51%'), kpi('Dólar', '5,7779', 'ui-r', '-0,03%')]) + '</div></div></body>', { runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  w.tab = 'home';
  let proximo = sec([kpi('Ibovespa', '165.700', 'ui-r', '-1,43%'), kpi('Dólar', '5,7779', 'ui-r', '-0,03%')]);
  w.DiarioInicioKpisV1438 = () => proximo;
  w.eval(ler('src/shared/cotacoes-vivas.js'));
  const b0 = w.document.querySelector('.ui-kpi b');
  assert.equal(w.DiarioVivo.atualizarInicio(), 'atualizado');
  assert.equal(w.document.querySelector('.ui-kpi b'), b0, 'mesmo nó, sem repintar o card');
  assert.equal(b0.textContent, '165.700');
  assert.equal(w.document.querySelector('.ui-kpi small').textContent, '-1,43%');
  assert.equal(w.DiarioVivo.atualizarInicio(), 'igual');
  proximo = '<section class="v4-summary v829-kpis" data-dv-carregando="1">' + V.esqueletoKpis(['Ibovespa']) + '</section>';
  assert.equal(w.DiarioVivo.atualizarInicio(), 'preservado', 'sem dado novo, mantém o último valor válido');
  assert.equal(b0.textContent, '165.700');
  w.tab = 'mercado';
  assert.equal(w.DiarioVivo.atualizarInicio(), 'fora');
});
