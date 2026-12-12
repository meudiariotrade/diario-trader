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
  assert.match(s, /if\(w\.DiarioCaixaReal\?\.htmlFicha\)subs\.splice\(3,0,\['caixa','Caixa real'\]\)/);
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
