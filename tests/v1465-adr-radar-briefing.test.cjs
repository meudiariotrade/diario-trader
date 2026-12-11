'use strict';
/* v1465 — ADRs brasileiras sem piscar (logo mantido na atualização), Radar da Mesa aberto no
 * Início em vez da tela inteira de Notícias, e texto legível na janela do Briefing 30s. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const ROOT = path.join(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

function morphEmJsdom() {
  const src = ler('src/domains/core/13-diagnostico-e-relatorios.js');
  const ini = src.indexOf('const CQM_LOGO =');
  const fim = src.indexOf('/** Atualiza #cotbox no lugar');
  assert.ok(ini > 0 && fim > ini);
  const dom = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only' });
  dom.window.eval(src.slice(ini, fim) + ';window.__t={cqmMorph,cqmFilhos,cqmDecoracaoAdr};');
  return dom.window;
}
const artigo = (s, px) => `<article class="adr-quote" data-adr-symbol="${s}"><div class="adr-quote-heading"><div><b>${s}</b><small>Nome ${s}</small></div><div class="adr-regular"><b>${px}</b></div></div></article>`;
function decora(w, root) {
  for (const art of root.querySelectorAll('.adr-quote:not([data-ta-done])')) {
    const t = art.querySelector('.adr-quote-heading > div:first-child');
    const av = w.document.createElement('span');
    av.className = 'ta-avatar ta-has-logo';
    av.dataset.ticker = art.dataset.adrSymbol;
    const img = w.document.createElement('img');
    img.className = 'ta-logo';
    img.src = 'https://x.test/' + art.dataset.adrSymbol + '.png';
    av.append(img);
    const c = w.document.createElement('span');
    c.className = 'ta-copy';
    while (t.firstChild) c.append(t.firstChild);
    t.append(av, c);
    t.classList.add('ta-brand');
    art.dataset.taDone = '1';
  }
}

test('atualização das ADRs mantém o mesmo logo e muda só o preço', () => {
  const w = morphEmJsdom();
  const box = w.document.createElement('section');
  box.id = 'adr';
  box.innerHTML = artigo('WEGZY', '6,10') + artigo('SUZ', '9,50');
  w.document.body.append(box);
  decora(w, box);
  const logo = box.querySelector('[data-adr-symbol="SUZ"] img.ta-logo');
  const novo = box.cloneNode(false);
  novo.innerHTML = artigo('WEGZY', '6,12') + artigo('SUZ', '9,48');
  w.__t.cqmDecoracaoAdr(box, novo);
  w.__t.cqmFilhos(box, novo);
  assert.equal(box.querySelector('[data-adr-symbol="SUZ"] img.ta-logo'), logo, 'o mesmo IMG continua na tela');
  assert.equal(box.querySelector('[data-adr-symbol="SUZ"] .adr-regular b').textContent, '9,48');
  assert.equal(box.querySelectorAll('.ta-avatar').length, 2, 'sem logo duplicado');
  assert.equal(box.querySelector('[data-adr-symbol="WEGZY"]').dataset.taDone, '1');
});

test('pintura das ADRs e repinte das Cotações usam a atualização no lugar', () => {
  const t = ler('src/domains/layers/02-carteira-e-terminal.js');
  assert.match(t, /cqmDecoracaoAdr\(n, a\), void cqmFilhos\(n, a\)/);
  const c = ler('src/domains/core/13-diagnostico-e-relatorios.js');
  assert.match(c, /cqmDecoracaoAdr\(node,next\);cqmMorph\(node,next\)/);
  assert.match(c, /cqmDecoracaoAdr\(node, fresh\);\n    cqmMorph\(node, fresh\)/);
});

test('consulta automática não apaga o aviso nem redesenha a lista antes da resposta', () => {
  const n = ler('src/domains/layers/01-navegacao-e-fluxos.js');
  assert.match(n, /\(P \|\| !AD\.data\?\.itens\?\.length\) && \(\(AD\.err = ""\), \(AD\.failed = !1\), adrPaint\(\)\)/);
  assert.match(n, /AD\.failed = !1;\n\s+const n = c\.filter/);
});

test('Radar da Mesa abre no Início e não leva mais para Notícias', () => {
  const a = ler('src/domains/layers/03-apresentacao.js');
  assert.doesNotMatch(a, /data-v4mkt="jr">📰 Radar da Mesa/);
  assert.match(a, /data-dt1465-radar="1"[^>]*>📰 Radar da Mesa/);
  const ini = a.indexOf('const radar1465 = () => {');
  const fim = a.indexOf('window.__dt1465Radar = radar1465;');
  const corpo = a.slice(ini, fim);
  const rodar = (JRN) => new Function('JRN', corpo + 'return radar1465();')(JRN);
  const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  const html = rodar({ v: { dia: hoje, radar_mesa: { win: 'WIN <abre> fraco.', wdo: 'WDO firme.', di: '' }, cotacoes: [] } });
  assert.match(html, /Radar da Mesa · ao vivo/);
  assert.match(html, /Leitura da edição de hoje/);
  assert.match(html, /WIN &lt;abre&gt; fraco\./);
  assert.doesNotMatch(html, /DI · Juros/, 'sem texto e sem cotação, o DI não aparece');
  assert.match(html, /data-v4mkt="jr">Abrir o Jornal do Pregão/);
  // v1469: texto de edição de outro dia não entra no Radar ao vivo
  assert.match(rodar({ v: { dia: '2026-12-05', radar_mesa: { win: 'x' } } }), /ainda não tem o Radar da Mesa/i);
  assert.match(rodar({ v: null }), /ainda não tem o Radar da Mesa/i);
});

test('janela da Áurea tem texto claro sobre o fundo escuro', () => {
  const e = ler('src/intelligence/etapa1.js');
  assert.match(e, /background:var\(--ui-surface,#141414\);color:#ECE7DD/);
  assert.match(ler('src/app-theme.css'), /dialog#conselho-ia-resposta\{color:#ECE7DD!important\}/);
});
