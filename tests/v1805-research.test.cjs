'use strict';
// v1805 · Research, Diagnóstico, IR, Carteira e Áurea: itens 4, 47, 48, 52, 53, 54 e 56 da varredura de 30/12/2026.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const ROOT = path.join(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const plus = ler('src/analysis/analises-plus.js');
const an = ler('src/analysis/analises.js');

function trecho(src, ini, fim) {
  const a = src.indexOf(ini);
  assert.ok(a >= 0, 'trecho ausente: ' + ini);
  const b = src.indexOf(fim, a + ini.length);
  assert.ok(b > a, 'fim ausente: ' + fim);
  return src.slice(a, b);
}

test('item 47: "Setores em alta" só com setor que subiu, em português e sem "+-"', () => {
  const c = { st: { rot: { s: {
    'Communications': { '1M': -1.9 }, 'Energy Minerals': { '1M': -2.9 }, 'Finance': { '1M': 3.25 },
    'Utilities': { '1M': -0.4 }, 'Retail Trade': { '1M': -5.1 },
  } } } };
  vm.createContext(c);
  vm.runInContext(trecho(plus, 'const SETOR_PT=', '\n') + '\nconst setorPT=s=>SETOR_PT[s]||s;\n'
    + trecho(plus, ' const rotLin=', ' const alta=') + '\nthis.r={setoresFortes,setoresFracos};', c);
  assert.deepEqual([...c.r.setoresFortes.map((s) => s.setor)], ['Financeiro']);
  assert.ok(c.r.setoresFracos.every((s) => s.m1 < 0));
  assert.ok(!c.r.setoresFracos.some((s) => s.setor === 'Financeiro'), 'o mesmo setor não está nas duas listas');

  const v = { E: (x) => String(x) };
  vm.createContext(v);
  vm.runInContext(trecho(an, 'const pctSetor=', '\n') + trecho(an, 'const rotLista=', '\n') + '\nthis.f=rotLista;this.p=pctSetor;', v);
  const html = v.f([{ setor: 'Telecom', m1: -1.94 }], 'an-dn', 'nenhum');
  assert.match(html, /Telecom <em class="an-dn">-1,9%<\/em>/);
  assert.doesNotMatch(html, /\+-|\d\.\d/);
  assert.equal(v.p(3.25), '+3,3%');
  assert.match(v.f([], 'an-up', 'nenhum setor subiu no mês'), /nenhum setor subiu no mês/);
});

test('item 47: CYRE3 sai com o setor da CVM, não "Financeiro"; banco continua Financeiro', () => {
  const c = {};
  vm.createContext(c);
  vm.runInContext(trecho(plus, 'const SETOR_PT=', 'function nomeEmpresa') + '\nthis.f=setorRow;', c);
  assert.equal(c.f({ setor: 'Finance', setorCvm: 'Construção Civil, Mat. Constr. e Decoração' }), 'Construção e imóveis');
  assert.equal(c.f({ setor: 'Finance', setorCvm: 'Bancos' }), 'Financeiro');
  assert.equal(c.f({ setor: 'Finance', setorCvm: 'Emp. Adm. Part. - Intermediação Financeira' }), 'Financeiro');
  assert.equal(c.f({ setor: 'Communications' }), 'Telecom');
  assert.match(plus, /setorCvm:recCvm\?\.setorCvm\|\|''/, 'a linha guarda o setor da CVM');
  assert.match(plus, /ticker:r\.ticker,empresa:r\.empresa,setor:setorRow\(r\)/, 'o briefing usa o setor da linha');
});

test('item 48: nome curto em português no lugar do nome do provedor', () => {
  const fn = trecho(plus, 'function nomeEmpresa', '\n}') + '\n}';
  const comLista = { w: { TraderAssetIdentity: { resolve: (t) => (/^ITSA/.test(t) ? { name: 'Itaúsa', group: 'acao', market: 'BR' } : { group: 'acao', market: 'BR' }) } } };
  vm.createContext(comLista);
  vm.runInContext(fn + '\nthis.f=nomeEmpresa;', comLista);
  assert.equal(comLista.f('ITSA4', 'Itausa SA Non-Cum Perp Pfd Registered Shs'), 'Itaúsa');
  const sem = { w: {} };
  vm.createContext(sem);
  vm.runInContext(fn + '\nthis.f=nomeEmpresa;', sem);
  const casos = {
    'ITSA4|Itausa SA Non-Cum Perp Pfd Registered Shs': 'Itausa',
    'BMGB4|Banco Bmg SA BMG Pfd Registered Shs -144A- Reg S': 'Banco Bmg',
    'SHUL4|Schulz S.A.Non-Cum Perp Pfd Registered Shs': 'Schulz',
    'BPAC11|Banco BTG Pactual SA Units Cons of 1 Sh + 2 Pfd Shs A': 'Banco BTG Pactual',
    'TAEE11|Transmissora Alianca De Energia Eletrica S.A. Unit': 'Transmissora Alianca De Energia Eletrica',
    'WEGE3|WEG SA': 'WEG',
    'CYRE3|Cyrela Brazil Realty SA Empreendimentos e Participacoes': 'Cyrela Brazil Realty SA Empreendimentos e Participacoes',
  };
  for (const [k, esperado] of Object.entries(casos)) {
    const [tk, nome] = k.split('|');
    assert.equal(sem.f(tk, nome), esperado, k);
    assert.doesNotMatch(sem.f(tk, nome), /Registered|Pfd|Non-Cum|Shs/);
  }
  assert.match(plus, /empresa:nomeEmpresa\(tkU,/, 'Rankings, ficha e briefing leem o nome curto');
});

test('item 4: o briefing do Conselho pede o preço dos destaques e redesenha quando chega', () => {
  const base = trecho(an, 'function briefingCardBase1507()', 'const listHtml=');
  assert.match(base, /pedirPreco1696\(\[\.\.\.new Set\(\[\.\.\.br\.graham\.avaliar,\.\.\.br\.graham\.cautela,\.\.\.br\.livermore\.alta,\.\.\.br\.livermore\.alertas\]/);
  const pedir = trecho(an, 'function pedirPreco1696(', '\n function notaPreco1696');
  let render = 0, pedido = null;
  const c = {
    px1696: { k: '', em: 0 }, conselhoModo: 'especialistas', conselhoId: 'graham', update: () => { render++; },
    w: { DiarioAnalisesPlus: { precosAgora: (l) => { pedido = l; return Promise.resolve(true); } } },
  };
  vm.createContext(c);
  vm.runInContext(pedir + '\nthis.f=pedirPreco1696;', c);
  c.f(['WIZC3', 'YDUQ3']);
  assert.deepEqual(pedido, ['WIZC3', 'YDUQ3']);
  return new Promise((ok) => setImmediate(ok)).then(() => assert.equal(render, 1, 'Graham redesenha com o preço novo'));
});

test('item 52: Diagnóstico mostra os erros de tela já anotados e as rotas em pausa', () => {
  const fonte = ler('src/navigation/organizacao.js');
  const corpo = trecho(fonte, ' function statusPanel(){', '\n function disclosures(){');
  const dom = new JSDOM('<div id="app"></div>');
  const agora = Date.now();
  const w = {
    DiarioDiagnostico: { list: () => [] },
    DiarioCiclos: { stats: { escopos: [{ recursos: 2 }] } },
    DiarioNuvem: { uso: () => ({ em_pausa: [{ rota: 'diario-trader/v1/macro', ate: new Date(agora + 6e4).toISOString() }] }) },
  };
  const c = {
    w, d: dom.window.document, tab: 'status', Date,
    E: (x) => String(x ?? '').replace(/[&<>"]/g, (k) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[k])),
    erLista: () => [{ msg: 'Painel Pulso: falha ao montar REGIME AGORA', ts: agora - 1000, tela: 'mercado', ver: '1804', n: 3 }, { msg: 'velho', ts: agora - 9 * 864e5, tela: 'x' }],
  };
  vm.createContext(c);
  vm.runInContext(corpo + '\nthis.f=statusPanel;', c);
  c.f();
  const txt = dom.window.document.getElementById('diagnostico-contexto').textContent;
  assert.match(txt, /Painel Pulso: falha ao montar REGIME AGORA/);
  assert.match(txt, /rota em pausa · diario-trader\/v1\/macro/);
  assert.doesNotMatch(txt, /Sem incidentes/);
  assert.doesNotMatch(txt, /velho/, 'só os últimos 7 dias');

  const dom2 = new JSDOM('<div id="app"></div>');
  const c2 = { ...c, d: dom2.window.document, erLista: () => [], w: { ...w, DiarioNuvem: { uso: () => ({ em_pausa: [] }) } } };
  vm.createContext(c2);
  vm.runInContext(corpo + '\nthis.f=statusPanel;', c2);
  c2.f();
  assert.match(dom2.window.document.getElementById('diagnostico-contexto').textContent, /Sem incidentes, erros de tela ou rotas em pausa/);
});

test('item 53: IR mostra o mês como 12/2026', () => {
  const f = ler('src/navigation/fiscal-conferencia.js');
  const c = {};
  vm.createContext(c);
  vm.runInContext(trecho(f, 'const mesBR=', '\n') + '\nthis.f=mesBR;', c);
  assert.equal(c.f('2026-12'), '12/2026');
  assert.match(f, /Vendido \('\+esc\(mesBR\(mes\)\)/);
  assert.match(f, /Mês '\+esc\(mesBR\(mes\)\)/);
  assert.match(f, /<b>\$\{esc\(mesBR\(m\)\)\} · /);
  assert.doesNotMatch(f, /Vendido \('\+esc\(mes\)/);
});

test('item 54: Carteira sem título em inglês', () => {
  const f = ler('src/domains/core/17-fontes-e-balancos.js');
  assert.doesNotMatch(f, /Portfolio Intelligence Scorecard/);
  assert.match(f, /Se\("Placar da carteira", ke\(V\)/);
});

test('item 56: Enter envia a pergunta à Áurea; Shift+Enter quebra a linha', () => {
  const f = ler('src/domains/layers/01-navegacao-e-fluxos.js');
  const h = trecho(f, 'O.querySelector("textarea").addEventListener("keydown", (E) => {', '\n          }));');
  const corpo = h.slice(h.indexOf('(E) => {'));
  const rodar = (ev, toque) => {
    let enviou = 0, prevenido = 0;
    const c = {
      window: { matchMedia: (q) => ({ matches: toque ? q === '(pointer: coarse)' : q === '(any-pointer: fine)' }) },
      O: { querySelector: () => ({ requestSubmit: () => { enviou++; } }) },
    };
    vm.createContext(c);
    vm.runInContext('this.f=' + corpo + '\n}', c);
    c.f({ key: 'Enter', shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, isComposing: false, keyCode: 13, ...ev, preventDefault: () => { prevenido++; } });
    return { enviou, prevenido };
  };
  assert.deepEqual(rodar({}, false), { enviou: 1, prevenido: 1 });
  assert.deepEqual(rodar({ shiftKey: true }, false), { enviou: 0, prevenido: 0 });
  assert.deepEqual(rodar({ isComposing: true }, false), { enviou: 0, prevenido: 0 });
  assert.deepEqual(rodar({}, true), { enviou: 0, prevenido: 0 }, 'no celular o Enter continua quebrando a linha');
  assert.deepEqual(rodar({ ctrlKey: true }, true), { enviou: 1, prevenido: 1 });
});
