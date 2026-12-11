// v1443: em Research > Conselho, Investigação e Saúde Dados mostram o próprio título
// no cabeçalho e escondem o conteúdo do especialista (ex.: Levantamento automático de Graham).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const ROOT = path.join(__dirname, '..');
const GRAHAM = 'Graham — Dossiê de Empresas';

function montarTela() {
  const html = `<!doctype html><html><body><main id="an-root" class="an-page">
    <div class="an-conselho-bar">
      <button type="button" class="an-c-pill on" data-an-membro="graham"><b>Graham</b></button>
      <button type="button" class="an-c-pill" data-inv-abrir="1"><b>Investigação</b></button>
      <button type="button" class="an-c-pill" data-dhc-abrir="1"><b>Saúde Dados</b></button>
    </div>
    <header class="an-header an-conselho-hero"><span class="an-mono lg">G</span><div><p class="an-kicker">O CONSELHO · ANALISTA FUNDAMENTALISTA</p><h1 id="an-title">${GRAHAM}</h1><p>Balanços.</p></div></header>
    <div class="an-layout"><div class="an-main">
      <section class="an-section an-briefing" id="levantamento"><p class="an-kicker">LEVANTAMENTO AUTOMÁTICO · 174 ATIVOS B3</p><h3>Briefing Fundamentalista de Graham</h3></section>
      <section class="an-section an-compose" id="compose"></section>
      <p class="an-disclaimer">Aviso.</p>
    </div></div>
  </main></body></html>`;
  const dom = new JSDOM(html, { url: 'https://app.test/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.fetch = async () => { throw new Error('sem rede no teste'); };
  w.requestIdleCallback = () => 0;
  w.eval(fs.readFileSync(path.join(ROOT, 'src/shared/aurea-investigacao-v1407.js'), 'utf8'));
  w.eval(fs.readFileSync(path.join(ROOT, 'src/shared/data-recovery-engine-v1409.js'), 'utf8'));
  return dom;
}

const esperar = (ms = 60) => new Promise((r) => setTimeout(r, ms));
const titulo = (d) => d.getElementById('an-title').textContent;
const levantamentoVisivel = (d) => d.getElementById('levantamento').style.display !== 'none';

test('v1443: Saúde Dados mostra o próprio título e esconde o levantamento automático', async () => {
  const dom = montarTela();
  const d = dom.window.document;
  d.querySelector('[data-dhc-abrir]').click();
  await esperar();
  assert.match(titulo(d), /Diagnóstico e Recuperação de Dados Fundamentalistas/);
  assert.doesNotMatch(d.querySelector('.an-conselho-hero').textContent, /Graham|ANALISTA FUNDAMENTALISTA/);
  assert.ok(d.getElementById('data-health-v1409'), 'painel da Saúde Dados aberto');
  assert.equal(levantamentoVisivel(d), false);
  assert.equal(d.getElementById('compose').style.display, 'none');
  assert.notEqual(d.querySelector('.an-disclaimer').style.display, 'none');

  d.querySelector('[data-dhc-abrir]').click();
  await esperar();
  assert.equal(titulo(d), GRAHAM);
  assert.equal(d.getElementById('data-health-v1409'), null);
  assert.equal(levantamentoVisivel(d), true);
  assert.equal(d.getElementById('compose').style.display, '');
  dom.window.close();
});

test('v1443: Investigação mostra o próprio título e troca limpa com Saúde Dados e Graham', async () => {
  const dom = montarTela();
  const d = dom.window.document;
  d.querySelector('[data-inv-abrir]').click();
  await esperar();
  assert.match(titulo(d), /Investigação Inteligente de Investimentos/);
  assert.ok(d.getElementById('aurea-inv-v1407'), 'painel da Investigação aberto');
  assert.equal(levantamentoVisivel(d), false);

  // Investigação → Saúde Dados: só um painel e o título da Saúde Dados
  d.querySelector('[data-dhc-abrir]').click();
  await esperar();
  assert.match(titulo(d), /Diagnóstico e Recuperação/);
  assert.equal(d.getElementById('aurea-inv-v1407'), null);
  assert.ok(d.getElementById('data-health-v1409'));
  assert.equal(levantamentoVisivel(d), false);

  // Saúde Dados → Investigação
  d.querySelector('[data-inv-abrir]').click();
  await esperar();
  assert.match(titulo(d), /Investigação Inteligente/);
  assert.equal(d.getElementById('data-health-v1409'), null);
  assert.equal(levantamentoVisivel(d), false);

  // Volta ao Graham: título e levantamento automático dele reaparecem
  d.querySelector('[data-an-membro]').click();
  await esperar();
  assert.equal(titulo(d), GRAHAM);
  assert.equal(d.getElementById('aurea-inv-v1407'), null);
  assert.equal(levantamentoVisivel(d), true);
  dom.window.close();
});
