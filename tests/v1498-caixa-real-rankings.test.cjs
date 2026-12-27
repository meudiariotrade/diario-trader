// v1498 · Caixa real, cenários e debate da tese também no detalhe do ativo em Research › Rankings.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const R = path.join(__dirname, '..');
const ler = (p) => fs.readFileSync(path.join(R, p), 'utf8');
const C = require('../src/shared/caixa-real-v1496.js');

test('v1498 Rankings: aba Caixa real ao lado de Dividendos, com a mesma seção da ficha e hidratada a cada render', () => {
  const s = ler('src/analysis/analises-plus.js');
  assert.match(s, /if\(w\.DiarioCaixaReal\?\.htmlFicha\)subs\.splice\(subs\.length-1,0,\['caixa','Caixa real'\]\)/);
  assert.match(s, /st\.sub==='caixa'&&w\.DiarioCaixaReal\?\.htmlFicha\)body='<section class="ap-card cxr-emb" data-fa-sec="caixareal">/);
  assert.equal((s.match(/w\.DiarioCaixaReal\?\.hidratar\?\.\(el\)/g) || []).length, 2, 'hidrata no render completo e quando só a cotação muda');
  assert.equal(typeof C.hidratar, 'function');
});

test('v1498 hidratar: pinta só a caixa ainda não pintada, marca data-cxr-init e não repete', async () => {
  const chamadas = [];
  const fetchAntes = globalThis.fetch;
  globalThis.fetch = async (u) => { chamadas.push(String(u)); return { ok: false, status: 503, json: async () => ({}) }; };
  try {
    const box = { attrs: { 'data-cxr-ficha': 'MOVI3' }, innerHTML: '', getAttribute(k) { return this.attrs[k] ?? null; }, setAttribute(k, v) { this.attrs[k] = v; } };
    const root = { querySelectorAll: (sel) => (/not\(\[data-cxr-init\]\)/.test(sel) && !box.attrs['data-cxr-init'] ? [box] : []) };
    C.hidratar(root);
    assert.equal(box.attrs['data-cxr-init'], '1');
    await new Promise((r) => setTimeout(r, 20));
    assert.match(box.innerHTML, /Balanço anual indisponível agora|Sem balanço da CVM/);
    const n = chamadas.filter((u) => /cvm-historico\?ticker=MOVI3/.test(u)).length;
    C.hidratar(root);
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(chamadas.filter((u) => /cvm-historico\?ticker=MOVI3/.test(u)).length, n, 'caixa já pintada não busca de novo');
  } finally { globalThis.fetch = fetchAntes; }
});

test('v1498 resumo legível no tema claro: dentro de .cxr-emb a cor vem da tela, não branco fixo', () => {
  const s = ler('src/shared/caixa-real-v1496.js');
  assert.match(s, /\.cxr-emb \.fa-kv b\{color:inherit/);
  assert.match(s, /function fechar\(\)[\s\S]{0,400}querySelectorAll\?\.\('\[data-cxr-ficha\]'\)/, 'ao fechar a folha, os resumos abertos se atualizam');
});

test('v1498 tela de ponte, cenários e debate abre por cima da ficha do ativo (e da Memória histórica e Meus Estudos)', () => {
  const s = ler('src/shared/caixa-real-v1496.js');
  const z = (re, txt) => Number((txt.match(re) || [])[1]);
  const cxr = z(/\.cxr-ov\{[^}]*z-index:(\d+)/, s);
  const ficha = z(/#fa-sheet\{[^}]*z-index:(\d+)/, ler('src/shared/ficha-ativo.js'));
  assert.ok(ficha > 0 && cxr > ficha, `cxr ${cxr} > ficha ${ficha}`);
  assert.ok(cxr > z(/z-index:(\d+)/, ler('src/intelligence/historico-ui.js')));
  assert.match(s, /'keydown',[^\n]*Escape[^\n]*stopPropagation\(\); fechar\(\);[^\n]*\}, true\)/, 'Esc fecha só a tela de cima');
});

test('v1498 preço com a bolsa fechada: sem a barra, usa o Preço único e a TIR sai calculada', () => {
  const antes = globalThis.DiarioPreco;
  globalThis.DiarioPreco = { get: (tk) => (tk === 'PETR4' ? { px: 37.5, fonte: 'TradingView', src: 'TV' } : null) };
  try {
    const est = C.montarEstado('PETR4', null, null, 2026);
    assert.equal(est.par.preco, 37.5);
    assert.equal(est.par.precoFonte, 'TradingView');
  } finally { if (antes === undefined) delete globalThis.DiarioPreco; else globalThis.DiarioPreco = antes; }
  assert.match(ler('src/shared/caixa-real-v1496.js'), /Promise\.all\(\[hp, ipcaFocus\([^)]*\)\.catch\(\(\) => null\), precoBuscado\(tk, hp\.catch\(\(\) => null\)\)\]\)/);
});
