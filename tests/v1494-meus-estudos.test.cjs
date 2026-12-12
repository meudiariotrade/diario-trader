// v1494 — Meus Estudos no Laboratório (Research › Carteiras) e conserto do "Anexar print" do Técnico.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { IDBFactory } = require('fake-indexeddb');

const raiz = path.join(__dirname, '..');
const ler = (p) => fs.readFileSync(path.join(raiz, p), 'utf8');
const SRC = ler('src/analysis/meus-estudos.js');
const FIBO = ler('src/analysis/fibo-visual.js');
const M = require('../src/analysis/meus-estudos.js');
const dorme = (ms) => new Promise((r) => setTimeout(r, ms));
async function espera(cond, ms = 3000) {
  const fim = Date.now() + ms;
  while (Date.now() < fim) { const v = await cond(); if (v) return v; await dorme(15); }
  throw new Error('tempo esgotado');
}

function montar(idb, extra = {}) {
  const dom = new JSDOM('<!doctype html><html><head></head><body><div id="lab"></div></body></html>', { url: 'https://app.test/', pretendToBeVisual: true });
  const win = dom.window;
  Object.defineProperty(win, 'indexedDB', { value: idb, configurable: true });
  win.confirm = () => true;
  win.toasts = []; win.toast = (t) => win.toasts.push(t);
  Object.assign(win, extra);
  new Function('window', 'globalThis', 'module', SRC.replace("typeof window !== 'undefined' ? window : globalThis", 'window'))(win, win, undefined);
  return win;
}
const clica = (win, sel) => { const el = win.document.querySelector(sel); assert.ok(el, 'não achei ' + sel); el.click(); return el; };
function digita(win, sel, valor) {
  const el = win.document.querySelector(sel); assert.ok(el, 'não achei ' + sel);
  el.value = valor; el.dispatchEvent(new win.Event('input', { bubbles: true }));
}
const marcaCheck = (win, sel) => { const el = win.document.querySelector(sel); el.checked = true; el.dispatchEvent(new win.Event('change', { bubbles: true })); };

test('v1494: Fibonacci pelas âncoras com retrações e extensões', () => {
  assert.deepEqual([...M.NIVEIS], [0, 23.6, 38.2, 50, 61.8, 78.6, 100, 127.2, 161.8, 261.8]);
  const r = M.calcularFibo('120.000', '130.000');
  assert.equal(r.find((x) => x.pct === 61.8).preco, 126180);
  assert.equal(r.find((x) => x.pct === 161.8).preco, 136180);
  assert.equal(M.calcularFibo(100, 100), null);
  assert.equal(M.calcularFibo('', 10), null);
  assert.equal(M.num('1.234,56'), 1234.56);
  assert.equal(M.num('126,5'), 126.5);
});

test('v1494: alerta dispara uma vez por passagem e só rearma longe do nível', () => {
  let e = M.avaliarAlerta(null, 99, 100, 'acima');
  assert.equal(e.dispara, false, 'primeira leitura nunca dispara');
  e = M.avaliarAlerta(e, 99.5, 100, 'acima'); assert.equal(e.dispara, false);
  e = M.avaliarAlerta(e, 100.2, 100, 'acima'); assert.equal(e.dispara, true, 'cruzou para cima');
  e = M.avaliarAlerta(e, 99.9, 100, 'acima'); assert.equal(e.dispara, false);
  e = M.avaliarAlerta(e, 100.1, 100, 'acima'); assert.equal(e.dispara, false, 'oscilando na região não repete');
  e = M.avaliarAlerta(e, 98, 100, 'acima'); assert.equal(e.armado, true, 'rearmou longe');
  e = M.avaliarAlerta(e, 101, 100, 'acima'); assert.equal(e.dispara, true);
  // cruzar para baixo ignora a subida
  let b = M.avaliarAlerta(null, 102, 100, 'abaixo');
  b = M.avaliarAlerta(b, 103, 100, 'abaixo'); assert.equal(b.dispara, false);
  b = M.avaliarAlerta(b, 99, 100, 'abaixo'); assert.equal(b.dispara, true);
  // atingir: começa colado no nível e não dispara até sair e voltar
  let a = M.avaliarAlerta(null, 100.01, 100, 'atingir'); assert.equal(a.armado, false);
  a = M.avaliarAlerta(a, 100.02, 100, 'atingir'); assert.equal(a.dispara, false);
  a = M.avaliarAlerta(a, 101, 100, 'atingir'); a = M.avaliarAlerta(a, 100.03, 100, 'atingir');
  assert.equal(a.dispara, true, 'tocou o nível');
});

test('v1494: sem horário ou com cotação antiga não dispara', () => {
  const agora = Date.parse('2026-12-11T15:00:00Z');
  assert.equal(M.validar(null, agora).ok, false);
  assert.equal(M.validar({ px: 10 }, agora).ok, false);
  assert.equal(M.validar({ px: 10, at: '2026-12-11T14:59:00Z', fonte: 'Profit' }, agora).ok, true);
  assert.equal(M.validar({ px: 10, at: '2026-12-11T13:00:00Z', fonte: 'Profit' }, agora).ok, false);
});

test('v1494: nova avaliação copia para revisar e não mexe na anterior', () => {
  const a1 = M.avaliacaoVazia(1);
  a1.leitura.principal = 'Topo duplo'; a1.fibo.a0 = 100; a1.fibo.a100 = 200;
  a1.fibo.niveis[4].preco = 161.8; a1.fibo.niveis[4].alerta = { on: true, modo: 'acima', lado: 'acima', armado: false, disparos: 2 };
  a1.prints.push({ id: 'img1', em: 'x' });
  const antes = JSON.stringify(a1);
  const a2 = M.proximaAvaliacao(a1);
  assert.equal(JSON.stringify(a1), antes, 'anterior intacta');
  assert.equal(a2.n, 2); assert.equal(a2.anteriorId, a1.id); assert.notEqual(a2.id, a1.id);
  assert.equal(a2.prints.length, 0);
  assert.equal(a2.leitura.principal, 'Topo duplo');
  assert.deepEqual(a2.fibo.niveis[4].alerta, { on: true, modo: 'acima' }, 'estado do alerta recomeça');
  const { av, mudancas } = M.aplicaRascunho(a2, { 'leitura.principal': 'Rompeu o topo', 'fibo.niveis.#f61_8.preco': '162,5' });
  assert.equal(a2.leitura.principal, 'Topo duplo', 'rascunho não altera o original');
  assert.equal(av.leitura.principal, 'Rompeu o topo'); assert.equal(av.fibo.niveis[4].preco, 162.5);
  assert.equal(mudancas.length, 2);
  assert.match(av.historico.map((h) => h.campo).join('|'), /Cenário principal/);
});

test('v1494: estudo do IBOV com leitura, segunda avaliação encadeada e tudo de volta depois de recarregar', async () => {
  const idb = new IDBFactory();
  const win = montar(idb);
  win.localStorage.setItem('me1494:aba', 'estudos');
  win.document.getElementById('lab').innerHTML = win.DiarioMeusEstudos.laboratorio('<p id="estrategias">Laboratório de estratégias</p>');
  assert.ok(win.document.getElementById('estrategias'), 'o Laboratório de estratégias continua na tela');
  assert.equal(win.document.getElementById('me1494-p-estrategias').hidden, true);
  await espera(() => win.document.querySelector('[data-me-acao="novo"]'));
  clica(win, '[data-me-acao="novo"]');
  digita(win, '[data-me-novo="tk"]', 'ibov');
  digita(win, '[data-me-novo="nome"]', 'IBOV · topo duplo');
  clica(win, '[data-me-acao="criar"]');
  await espera(() => win.document.querySelector('[data-me-acao="salvar"]'));
  digita(win, '[data-me-f="leitura.livre"]', 'Vejo topo duplo no diário');
  digita(win, '[data-me-f="fibo.a0"]', '120000');
  digita(win, '[data-me-f="fibo.a100"]', '130000');
  clica(win, '[data-me-acao="calc-fibo"]');
  marcaCheck(win, '[data-me-f="fibo.niveis.#f61_8.alerta.on"]');
  assert.ok(win.localStorage.getItem(Object.keys(win.localStorage).find((k) => k.startsWith('me1494:rascunho:'))), 'rascunho guardado antes de salvar');
  clica(win, '[data-me-acao="salvar"]');
  await espera(() => /Avaliação salva/.test(win.document.getElementById('me1494-in').textContent));
  clica(win, '[data-me-acao="nova-av"]');
  await espera(() => /Avaliação 002 criada/.test(win.document.getElementById('me1494-in').textContent));
  digita(win, '[data-me-f="leitura.livre"]', 'Rompeu o topo, mudei a leitura');
  clica(win, '[data-me-acao="salvar"]');
  await espera(() => /Avaliação salva/.test(win.document.getElementById('me1494-in').textContent));

  // Recarregar: outra instância do módulo, mesmo armazenamento.
  const win2 = montar(idb);
  const lista = await win2.DiarioMeusEstudos.carregar();
  assert.equal(lista.length, 1);
  const e = lista[0];
  assert.equal(e.tk, 'IBOV'); assert.equal(e.avaliacoes.length, 2);
  const [a1, a2] = e.avaliacoes;
  assert.equal(a1.leitura.livre, 'Vejo topo duplo no diário', 'Avaliação 001 não foi sobrescrita');
  assert.ok(a1.fechadaEm);
  assert.equal(a2.leitura.livre, 'Rompeu o topo, mudei a leitura');
  assert.equal(a2.anteriorId, a1.id);
  assert.equal(a1.fibo.niveis.find((n) => n.pct === 61.8).preco, 126180);
  assert.equal(a1.fibo.niveis.find((n) => n.pct === 61.8).alerta.on, true);
  assert.ok(a2.historico.some((h) => /Criada a partir da Avaliação 001/.test(h.depois)));

  // Avaliação anterior abre só para leitura; comparar mostra as duas.
  win2.document.getElementById('lab').innerHTML = win2.DiarioMeusEstudos.html();
  await espera(() => win2.document.querySelector('[data-me-acao="abrir"]'));
  clica(win2, '[data-me-acao="abrir"]');
  clica(win2, '[data-me-acao="av"][data-av="' + a1.id + '"]');
  assert.ok(win2.document.querySelector('[data-me-f="leitura.livre"]').hasAttribute('readonly'));
  assert.equal(win2.document.querySelector('[data-me-acao="salvar"]'), null);
  clica(win2, '[data-me-acao="comparar"]');
  const txt = win2.document.getElementById('me1494-in').textContent;
  assert.match(txt, /Avaliação 001/); assert.match(txt, /Avaliação 002/); assert.match(txt, /Evolução da tese/);
});

test('v1494: prints com prévia, sem duplicar, e filtro de arquivados', async () => {
  const idb = new IDBFactory();
  const win = montar(idb);
  win.document.getElementById('lab').innerHTML = win.DiarioMeusEstudos.html();
  await espera(() => win.document.querySelector('[data-me-acao="novo"]'));
  clica(win, '[data-me-acao="novo"]'); digita(win, '[data-me-novo="tk"]', 'PETR4'); clica(win, '[data-me-acao="criar"]');
  await espera(() => win.document.querySelector('[data-me-acao="add-print"]'));
  const img = 'data:image/jpeg;base64,' + 'A'.repeat(4000);
  const st = win.DiarioMeusEstudos._st;
  st.pend.push({ id: 'p1', imagem: img, mini: img, nome: 'a.jpg', legenda: 'Diário', trocar: null });
  st.pend.push({ id: 'p2', imagem: img, mini: img, nome: 'b.jpg', legenda: '', trocar: null });
  win.DiarioMeusEstudos._pinta();
  assert.ok(win.document.getElementById('me1494-pend'), 'prévia antes de salvar');
  clica(win, '[data-me-acao="salvar-prints"]');
  await espera(() => /Print salvo/.test(win.document.getElementById('me1494-in').textContent));
  assert.match(win.document.getElementById('me1494-in').textContent, /Já estava salvo/);
  const e = st.estudos[0];
  assert.equal(e.avaliacoes[0].prints.length, 1, 'mesma imagem não entra duas vezes');
  clica(win, '[data-me-acao="voltar"]');
  clica(win, '[data-me-acao="arquivar"]');
  await espera(() => /Estudo arquivado/.test(win.document.getElementById('me1494-in').textContent));
  assert.equal(win.document.querySelectorAll('.me-card').length, 0, 'arquivado sai do filtro de ativos');
  const sel = win.document.querySelector('[data-me-filtro="status"]'); sel.value = 'arquivado'; sel.dispatchEvent(new win.Event('change', { bubbles: true }));
  assert.equal(win.document.querySelectorAll('.me-card').length, 1, 'e continua guardado');
  const win2 = montar(idb); await win2.DiarioMeusEstudos.carregar();
  assert.equal(win2.DiarioMeusEstudos._st.estudos[0].avaliacoes[0].prints.length, 1);
});

test('v1494: vigia usa a cotação única, dispara uma vez e guarda o histórico', async () => {
  const idb = new IDBFactory();
  let px = 125000, at = new Date().toISOString();
  const win = montar(idb, {
    DiarioMarketData: { has: (t) => t === 'IBOV', get: () => ({ px, horarioPreco: at, fonte: 'Profit' }) },
    DiarioPreco: { get: () => null },
  });
  win.document.getElementById('lab').innerHTML = win.DiarioMeusEstudos.html();
  await espera(() => win.document.querySelector('[data-me-acao="novo"]'));
  clica(win, '[data-me-acao="novo"]'); digita(win, '[data-me-novo="tk"]', 'IBOV'); clica(win, '[data-me-acao="criar"]');
  await espera(() => win.document.querySelector('[data-me-acao="salvar"]'));
  assert.equal(win.DiarioMeusEstudos._st.estudos[0].avaliacoes[0].preco, 125000, 'preço da análise veio da cotação válida');
  digita(win, '[data-me-f="fibo.a0"]', '120000'); digita(win, '[data-me-f="fibo.a100"]', '130000');
  clica(win, '[data-me-acao="calc-fibo"]');
  marcaCheck(win, '[data-me-f="fibo.niveis.#f61_8.alerta.on"]');
  const modo = win.document.querySelector('[data-me-f="fibo.niveis.#f61_8.alerta.modo"]'); modo.value = 'acima'; modo.dispatchEvent(new win.Event('change', { bubbles: true }));
  clica(win, '[data-me-acao="salvar"]');
  await espera(() => /Avaliação salva/.test(win.document.getElementById('me1494-in').textContent));
  let t = Date.now() + 60e3;
  const passo = async (p) => { px = p; at = new Date(t).toISOString(); const n = await win.DiarioMeusEstudos.vigiar(t); t += 11e3; return n; };
  assert.equal(await passo(125500), 0);
  assert.equal(await passo(126300), 1, 'cruzou 126.180 para cima');
  assert.equal(await passo(126150), 0);
  assert.equal(await passo(126250), 0, 'sem repetir na região');
  at = ''; px = 120000;
  assert.equal(await win.DiarioMeusEstudos.vigiar(t + 60e3), 0, 'sem horário não vigia');
  const win2 = montar(idb);
  await win2.DiarioMeusEstudos.carregar();
  const id = win2.DiarioMeusEstudos._st.estudos[0].id;
  const disp = await new Promise((ok) => { const r = idb.open('diario-meus-estudos-v1494'); r.onsuccess = () => { const q = r.result.transaction('disparos').objectStore('disparos').index('estudo').getAll(id); q.onsuccess = () => ok(q.result); }; });
  assert.equal(disp.length, 1); assert.equal(disp[0].fonte, 'Profit'); assert.equal(disp[0].px, 126300);
  assert.ok(win.toasts.some((x) => /Fibonacci 61,8%/.test(x)));
});

test('v1494: Anexar print do Técnico usa um seletor fora da área que o Técnico redesenha', () => {
  const dom = new JSDOM('<!doctype html><body><div id="an-root"><div id="side"></div></div></body>', { url: 'https://app.test/' });
  const win = dom.window;
  win.tab = 'analises';
  require('node:vm').runInNewContext(FIBO, { window: win, document: win.document, tab: 'analises' }, { filename: 'fibo-visual.js' });
  const side = win.document.getElementById('side');
  side.innerHTML = win.DiarioFiboVisual.view('br');
  assert.equal(side.querySelector('input[type=file]'), null, 'sem seletor dentro do painel');
  let abriu = 0;
  win.HTMLInputElement.prototype.click = function () { abriu++; };
  side.querySelector('[data-fibo-open]').click();
  const arq = win.document.getElementById('fibo1494-arq');
  assert.ok(arq && arq.parentNode === win.document.body, 'seletor fica no body');
  side.innerHTML = win.DiarioFiboVisual.view('br'); // o Técnico redesenha com a galeria aberta
  assert.ok(win.document.getElementById('fibo1494-arq').isConnected, 'redesenho não derruba o seletor');
  assert.equal(abriu, 1);
  assert.match(FIBO, /Esse arquivo não é uma imagem/);
  assert.match(FIBO, /data-fibo-estudo/);
  assert.match(FIBO, /vezes o risco/);
});

test('v1494: ligado no Laboratório, na ficha do ativo, no ciclo da barra e no cache do app', () => {
  assert.match(ler('src/index.html'), /src\/analysis\/meus-estudos\.js\?v=__APP_VERSION__/);
  assert.match(ler('src/service-worker.js'), /"src\/analysis\/meus-estudos\.js"/);
  const rtq = ler('src/analysis/research-teses-quant.js');
  assert.match(rtq, /DiarioMeusEstudos\?\.laboratorio\?\.\(labHtml\)\|\|labHtml/);
  assert.match(rtq, /DiarioLaboratorio\?\.html\?\.\(\)/, 'Laboratório de estratégias continua');
  const fa = ler('src/shared/ficha-ativo.js');
  assert.equal((fa.match(/data-fa-ir="estudos"/g) || []).length, 2);
  assert.match(fa, /to==='estudos'\)w\.DiarioMeusEstudos\?\.abrir\?\.\(tk\)/);
  assert.match(ler('src/market/tape-live.js'), /DiarioMeusEstudos\?\.vigiar\?\.\(\)/);
  assert.doesNotMatch(SRC, /\/functions\/v1|\.rpc\(|\.from\('/, 'nada novo no Supabase');
  // v1501: a única rede própria é o diario-sync (alertas com o app fechado); os prints usam DiarioArquivos.
  assert.deepEqual(SRC.match(/fetch\(/g), ['fetch('], 'um só ponto de rede');
  assert.match(SRC, /w\.fetch\(SYNC \+ caminho, op\)/);
  assert.match(SRC, /const SYNC = 'https:\/\/diario-sync\.lucianosilva43567\.workers\.dev';/);
  assert.doesNotMatch(SRC, /setInterval/, 'sem timer próprio de cotação');
  assert.doesNotMatch(SRC, /\+\s*'R'\)/);
});
