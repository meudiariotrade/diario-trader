// v1650: gráficos proporcionais no PC, linhas suaves, crossfade, esqueleto, morph e seleções preservadas.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.join(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');
const G = require('../src/shared/graficos-proporcionais-v1650.js');
const T = require('../src/shared/transicao-tela-v1303.js');

test('v1650: no PC o gráfico deixa de crescer junto com a largura; no celular nada muda', () => {
  // Foto do Luciano: "Resultados trimestrais" (viewBox 320×100, letra 7) num cartão de 1.650 px.
  const tri = G.escalas({ W: 320, H: 100, largura: 1650, fonte: 7, textos: 12 });
  assert.ok(tri.altura <= 180, 'altura limitada (antes: 515 px)');
  assert.ok(7 * tri.st <= 12.6, 'letra no tamanho do app (antes: 36 px)');
  assert.ok(tri.sx > tri.st, 'só a geometria estica na largura');
  // Fluxo dos Grandes Fundos (680×200, letra 10) em 1.700 px.
  const fl = G.escalas({ W: 680, H: 200, largura: 1700, fonte: 10, textos: 12 });
  assert.equal(fl.altura, 250);
  assert.equal(fl.st, 1.25);
  // Celular / cartão estreito: sem mudança.
  assert.equal(G.escalas({ W: 680, H: 200, largura: 360, fonte: 10, textos: 12 }), null);
  assert.equal(G.escalas({ W: 320, H: 100, largura: 380, fonte: 7, textos: 12 }), null);
  // Nunca fica maior do que já era, nem passa do teto.
  const alto = G.escalas({ W: 400, H: 380, largura: 1600, fonte: 10, textos: 4 });
  assert.ok(alto.altura <= 460);
});

test('v1650: linha suave passa por todos os pontos e não inventa pico nem vale', () => {
  const d = G.suavizarD('M0,10 L10,20 L20,5 L30,30');
  assert.match(d, /^M0,10C/);
  for (const p of ['10,20', '20,5', '30,30']) assert.ok(d.includes(' ' + p), 'passa por ' + p);
  // Pontos de controle ficam entre os vizinhos (curva monotônica): nada acima de 30 nem abaixo de 5.
  const ys = [...d.matchAll(/[ C](-?[\d.]+),(-?[\d.]+)/g)].map((m) => Number(m[2]));
  assert.ok(Math.max(...ys) <= 30 && Math.min(...ys) >= 5);
  // Topo e fundo locais ficam planos no ponto (tangente zero): 20 é topo, 5 é fundo.
  assert.match(d, /C13\.33,20 /);
  // Área preenchida: só a borda de cima vira curva; as laterais e o fechamento continuam retos.
  assert.equal(G.suavizarD('M0,100 L0,50 L10,40 L20,60 L30,30 L30,100 Z'), 'M0,100L0,50C3.33,46.67 6.67,40 10,40C13.33,40 16.67,60 20,60C23.33,60 26.67,40 30,30L30,100Z');
  // Menos de 4 pontos, degraus, curvas já existentes e arcos ficam como estão.
  assert.equal(G.suavizarD('M0,0 L10,10 L20,0'), null);
  assert.equal(G.suavizarD('M0,0 L10,0 L10,10 L20,10'), null);
  assert.equal(G.suavizarD('M0 0 C1 2 3 4 5 6'), null);
  assert.equal(G.suavizarD('M10 10 A5 5 0 0 1 20 20'), null);
  // Polyline e x decrescente (bandas desenhadas de volta).
  assert.ok(G.suavizarPontos('0,10 10,20 20,5 30,30'));
  assert.match(G.suavizarD('M30,10 L20,20 L10,5 L0,30'), /^M30,10C26\.67,13\.33 /);
});

test('v1650: Fade + Slide com direção, morph, crossfade e esqueleto no CSS; movimento reduzido desliga', () => {
  const css = ler('src/app-theme.css');
  assert.match(css, /:root\[data-dt-nav="1"\]\{--dt-nav-x:28px/);
  assert.match(css, /@keyframes dt1325VtIn\{from\{opacity:0;transform:translate3d\(var\(--dt-nav-x\),var\(--dt-nav-y\),0\)/);
  assert.match(css, /::view-transition-group\(dt-morph1650\)/);
  assert.match(css, /\.mov1650-pilha>\*\{grid-area:1\/1/);
  assert.match(css, /@media \(min-width:901px\) and \(prefers-reduced-motion:no-preference\)\{\n \.sk1650::before/, 'brilho do esqueleto só no PC e sem movimento reduzido');
  assert.match(ler('src/domains/core/03-render-e-operacoes.js'), /dataset\.dtNav = String\(window\.DiarioTransicao\?\.direcaoRota\?\.\(abaAnterior, tab\)/);
  const t = ler('src/shared/transicao-tela-v1303.js');
  assert.match(t, /startViewTransition\(\(\) => new Promise/);
  assert.match(t, /navigator\.webdriver/);
  assert.match(t, /!\(w\.navigator && w\.navigator\.webdriver\) && Date\.now\(\) - trocaRotaEm > 700/, 'testes automatizados sem crossfade (um gráfico só na tela)');
  for (const f of ['src/index.html', 'src/service-worker.js']) assert.match(ler(f), /src\/shared\/graficos-proporcionais-v1650\.js/);
  assert.match(ler('analises.css'), /\.ap-hist-grid>\*\{flex:1 1 max\(300px,calc\(33\.333% - 8px\)\)/);
  assert.match(ler('src/analysis/analista-ia-ui-v1502.js'), /zoomSalvo\.set\(st\.ctx\.ticker\+'\|'\+st\.tf/);
});

function dom() {
  let JSDOM;
  try { ({ JSDOM } = require('jsdom')); } catch (e) { return null; }
  const j = new JSDOM('<!doctype html><body><div id="app"><div class="card"><div id="box"><svg viewBox="0 0 680 200"><path d="M0,10 L10,20 L20,5 L30,30" fill="none"/></svg></div></div></div></body>', { runScripts: 'outside-only', pretendToBeVisual: true });
  const w = j.window;
  w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  try { Object.defineProperty(w.navigator, 'webdriver', { value: false, configurable: true }); } catch (e) { /* segue */ }
  w.eval(ler('src/shared/graficos-proporcionais-v1650.js'));
  w.eval(ler('src/shared/transicao-tela-v1303.js'));
  return w;
}
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

test('v1650 (jsdom): linhas suavizadas ao entrar; troca de gráfico faz crossfade; "Carregando…" segura o antigo e vira esqueleto', async () => {
  const w = dom();
  if (!w) return;
  const d = w.document, box = d.getElementById('box');
  await espera(0);
  // A linha do gráfico novo entra suave (e guarda o original).
  box.innerHTML = '<svg viewBox="0 0 680 200"><path d="M0,10 L10,20 L20,5 L30,30" fill="none"/><polyline points="0,1 1,2 2,1 3,3"/></svg>';
  await espera(0);
  const p = box.querySelector('path');
  assert.ok(p.getAttribute('data-gp-d'));
  assert.match(p.getAttribute('d'), /C/);
  const pl = box.querySelector('polyline');
  assert.equal(pl.style.visibility, 'hidden');
  assert.ok(pl.nextElementSibling.getAttribute('data-gp-de-polyline'));
  // Troca de período: o antigo fica embaixo do novo e some (crossfade), sem buraco.
  box.innerHTML = '<svg viewBox="0 0 680 200" data-n="2"><rect x="1" y="1" width="50" height="50"/></svg>';
  await espera(0);
  const pilha = box.querySelector('.mov1650-pilha');
  assert.ok(pilha, 'empilhou antigo e novo');
  assert.ok(pilha.querySelector('.mov1650-velho'));
  assert.ok(pilha.querySelector('[data-n="2"]'));
  await espera(300);
  assert.equal(box.querySelector('.mov1650-pilha'), null, 'no fim fica só o novo');
  assert.ok(box.firstElementChild.matches('[data-n="2"]'));
  // Carregando: o gráfico antigo continua apagado no lugar até o novo chegar.
  box.innerHTML = '<span>Carregando histórico de PRIO3…</span>';
  await espera(0);
  const veu = box.querySelector('.mov1650-pilha .mov1650-veu');
  assert.ok(veu, 'gráfico antigo apagado no lugar');
  assert.match(box.textContent, /Carregando histórico/);
  box.innerHTML = '<svg viewBox="0 0 680 200" data-n="3"><rect x="1" y="1" width="50" height="50"/></svg>';
  await espera(0);
  assert.ok(box.querySelector('.mov1650-pilha [data-n="3"]'), 'novo entra por cima do apagado');
  await espera(300);
  assert.ok(box.firstElementChild.matches('[data-n="3"]'));
  // Sem gráfico antigo: o aviso vira esqueleto e deixa de ser quando o conteúdo chega.
  const outro = d.createElement('div');
  d.getElementById('app').appendChild(outro);
  outro.innerHTML = '<p class="fc-carregando">Carregando resultados trimestrais…</p>';
  await espera(0);
  const sk = outro.querySelector('p');
  assert.ok(sk.classList.contains('sk1650'));
  assert.equal(sk.getAttribute('aria-busy'), 'true');
  sk.textContent = 'Pronto';
  await espera(0);
  assert.equal(sk.classList.contains('sk1650'), false);
});

test('v1650 (jsdom): seleção do período volta ao reabrir a tela', async () => {
  const w = dom();
  if (!w) return;
  const d = w.document, app = d.getElementById('app');
  let cliques = 0;
  const tela = (on) => '<div data-scr1388-cdi-box="PRIO3"><button data-scr1388-jan="5A" aria-pressed="' + (!on) + '"></button><button data-scr1388-jan="1A" aria-pressed="' + on + '"></button></div>';
  d.addEventListener('click', (e) => { if (e.target.matches('[data-scr1388-jan="1A"]')) cliques++; });
  w.tab = 'analises';
  app.innerHTML = tela(false);
  d.dispatchEvent(new w.CustomEvent('diario:render', { detail: { route: 'analises' } }));
  app.querySelector('[data-scr1388-jan="1A"]').setAttribute('aria-pressed', 'true'); // a pessoa escolheu 1A
  app.querySelector('[data-scr1388-jan="5A"]').setAttribute('aria-pressed', 'false');
  app.querySelector('[data-scr1388-jan="1A"]').click();
  await espera(5);
  app.innerHTML = '<p>Início</p>';
  d.dispatchEvent(new w.CustomEvent('diario:render', { detail: { route: 'home' } }));
  app.innerHTML = tela(false); // volta: a tela nasce no padrão 5A
  d.dispatchEvent(new w.CustomEvent('diario:render', { detail: { route: 'analises' } }));
  assert.equal(cliques, 2, 'o clique da pessoa e a reaplicação do 1A ao voltar');
});
