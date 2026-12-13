'use strict';
// v1530: vários especialistas no mesmo pedido = uma chamada independente por especialista, espera todas,
// guarda todas (falhas também), mostra um parecer por especialista e só então a Áurea consolida.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { withApp } = require('./helpers/app.cjs');
const ROOT = path.join(__dirname, '..');
const MV = require('../src/shared/conselho-multi-v1530.js');

const QUATRO = 'Graham, Munger, Livermore e Schwartz: analisem PRIO3';
const OITO = 'Graham, Helmer, Livermore, Munger, Markowitz, Schwartz, Dalio e Dow: analisem PRIO3';

test('detectar: 4 e 8 especialistas; pedidos de um só continuam iguais', () => {
  assert.deepEqual(MV.detectar(QUATRO), ['graham', 'munger', 'livermore', 'schwartz']);
  assert.deepEqual(MV.detectar('@graham @munger @livermore @schwartz PRIO3'), ['graham', 'munger', 'livermore', 'schwartz']);
  assert.deepEqual(MV.detectar(OITO), MV.ORDEM);
  assert.deepEqual(MV.detectar('todos os especialistas analisem PRIO3'), MV.ORDEM);
  // botões do app que começam com um @ e citam outros nomes no texto seguem sendo de um especialista
  assert.deepEqual(MV.detectar('@graham Faça uma avaliação de FII combinando Graham (P/VP) e Munger (gestão)'), ['graham']);
  assert.deepEqual(MV.detectar('@markowitz Auditoria 360° combinando Markowitz, Munger, Graham e Schwartz'), ['markowitz']);
  assert.deepEqual(MV.detectar('O que é a teoria de Dow?'), []);
  assert.deepEqual(MV.detectar('Livermore, e o Dow Jones?'), ['livermore']);
  assert.deepEqual(MV.detectar('análise técnica de PRIO3'), []);
});

test('executar: uma chamada por especialista, espera todas, falha e tempo esgotado ficam registrados', async () => {
  const chamadas = [];
  const { pareceres, registro } = await MV.executar(['graham', 'munger', 'livermore', 'schwartz'], async (id) => {
    chamadas.push(id);
    if (id === 'munger') throw new Error('erro 503');
    if (id === 'schwartz') return new Promise(() => {}); // nunca responde
    await new Promise((r) => setTimeout(r, id === 'graham' ? 30 : 5));
    return { resumo: 'parecer de ' + id };
  }, { timeoutMs: 120 });
  assert.deepEqual(chamadas, ['graham', 'munger', 'livermore', 'schwartz'], '4 chamadas iniciadas, ao mesmo tempo');
  assert.equal(pareceres.length, 4, 'nenhum parecer descartado');
  assert.deepEqual(pareceres.map((p) => [p.id, p.status]), [['graham', 'ok'], ['munger', 'falhou'], ['livermore', 'ok'], ['schwartz', 'tempo']]);
  assert.equal(pareceres[0].resposta.resumo, 'parecer de graham');
  assert.equal(pareceres[2].resposta.resumo, 'parecer de livermore');
  assert.deepEqual(registro.iniciadas.length, 4);
  assert.deepEqual(registro.recebidas.sort(), ['graham', 'livermore']);
  assert.deepEqual(registro.falhas.sort(), ['munger', 'schwartz']);
  const rd = MV.rodada(pareceres);
  assert.deepEqual(rd.pareceres.map((p) => [p.id, p.status]), [['graham', 'parecer'], ['munger', 'lacuna'], ['livermore', 'parecer'], ['schwartz', 'lacuna']]);
  const html = MV.html({ multi_v1530: { pareceres, registro, consolidacao: { status: 'falhou', motivo: 'x' } } });
  assert.equal((html.match(/class="cm1530-parecer"/g) || []).length, 4);
  assert.match(html, /Não respondeu: erro 503/);
  assert.match(html, /Não respondeu a tempo/);
  assert.match(html, /Munger: parecer não recebido \(falha\)/);
});

test('ligações: rota da Áurea e aba do Conselho usam o fluxo novo; caminho de um especialista intacto', () => {
  const core = fs.readFileSync(path.join(ROOT, 'src/domains/core/07-conta-e-integracoes.js'), 'utf8');
  assert.match(core, /if\(ids1530\.length>=2\)return aureaConselhoMultiV1530\(e,opt,ids1530\)/);
  assert.match(core, /hist:\[\]\},\{signal:sinal\}\)/, 'chamada individual sem histórico de outros especialistas');
  assert.match(core, /const rodada1544=MV\.rodada\(pareceres,ref1531\)/);
  assert.match(core, /fase:"debate",modo:modoCons1544,pergunta:q\.slice\(0,3000\),contexto_publico:ctxPub\.slice\(0,limCtx\),biblioteca:\[\],rodada:rodada1544/);
  const an = fs.readFileSync(path.join(ROOT, 'src/analysis/analises.js'), 'utf8');
  assert.match(an, /const ids=w\.DiarioConselhoMultiV1530\?\.detectar\?\.\(input\)\|\|\[\];if\(ids\.length>=2\)/);
  const idx = fs.readFileSync(path.join(ROOT, 'src/index.html'), 'utf8');
  assert.match(idx, /src\/shared\/conselho-multi-v1530\.js/);
});

/* Navegador: chamadas ao modelo substituídas por dublês que registram quem foi chamado e quando. */
async function preparar(p) {
  await p.evaluate(() => {
    window.__t1530 = { anx: [], debate: [], fim: {}, liv: [] };
    const T = window.__t1530;
    const lente = (txt) => (String(txt).match(/ao especialista (\w+)/) || [])[1] || 'nenhuma';
    window.anxCall = async (e) => {
      const id = lente(e.texto).toLowerCase();
      T.anx.push({ id, hist: (e.hist || []).length, em: performance.now(), texto: String(e.texto).slice(0, 300) });
      await new Promise((r) => setTimeout(r, 60 + Math.random() * 120));
      T.fim[id] = performance.now();
      return { resposta: { titulo: 'Parecer ' + id, resumo: 'Leitura própria de ' + id + ' sobre PRIO3 com base nos dados.', veredito: 'neutro', fatos: ['fato de ' + id], explicacao: ['método de ' + id] } };
    };
    window.aureaDebateCallV1013 = async (dados) => {
      T.debate.push({ fase: dados.fase, em: performance.now(), rodada: dados.rodada || null });
      if (dados.fase === 'graham') {
        await new Promise((r) => setTimeout(r, 90));
        T.fim.graham = performance.now();
        return { resultado: { titulo: 'Graham · tese fundamentalista', resumo: 'Leitura própria de graham sobre PRIO3.', veredito: 'neutro', explicacao: ['margem de segurança'] }, modelo: 'teste' };
      }
      const ids = dados.rodada.pareceres.filter((p) => p.status === 'parecer').map((p) => p.id);
      return { resultado: { sintese: 'Síntese da Áurea sobre ' + ids.join(','), convergencias: [{ ids: ids.slice(0, 2), texto: 'ponto comum entre os dois primeiros' }], divergencias: [{ a: ids[0], b: ids[ids.length - 1], tese_a: 'tese do primeiro', tese_b: 'tese do último', replica: 'motivo da diferença' }], alternativo: 'cenário alternativo', confirmacao: 'confirma se X', invalidacao: 'invalida se Y', lacunas: ['dado de volume não confirmado'] }, modelo: 'teste' };
    };
    window.aureaDossieV1048 = async () => null;
    // v1531: Livermore (com ticker) deixou o prompt do economista e vai ao /v1/analista-grafico; aqui o caminho dele é um dublê
    // (o caminho real é testado em tests/v1531-livermore-auditoria.test.cjs). Conta como uma chamada própria de Livermore.
    window.aureaLivermoreV1531 = async (tk, dossie, q) => {
      T.liv.push({ tk, hist: 0, em: performance.now() });
      await new Promise((r) => setTimeout(r, 60 + Math.random() * 120));
      T.fim.livermore = performance.now();
      return { titulo: 'Livermore · leitura técnica', resumo: 'Leitura própria de livermore sobre PRIO3 com base nos dados.', veredito: 'neutro', fatos: ['fato de livermore'], explicacao: ['método de livermore'] };
    };
    window.aureaPrecisaWebV1435 = () => false;
  });
}

async function perguntar(p, q) {
  return p.evaluate(async (q) => {
    const antes = ECO.l.length;
    await window.ecoPergunta(q, {});
    const it = ECO.l[ECO.l.length - 1];
    return { novos: ECO.l.length - antes, it, err: ECO.err, T: window.__t1530 };
  }, q);
}

async function exibidos(p) {
  // Renderizador real do chat da Áurea (vEco → ecoResp), num contêiner da página.
  await p.evaluate(() => { let c = document.getElementById('t1530'); if (!c) { c = document.createElement('div'); c.id = 't1530'; document.body.prepend(c); } c.innerHTML = vEco(''); });
  return p.evaluate(() => {
    const card = document.querySelector('.eco-it .cm1530');
    return card ? [...card.querySelectorAll('.cm1530-parecer')].map((x) => [x.dataset.cm1530Id, x.dataset.cm1530Status]) : null;
  });
}

function conferir(r, ids) {
  const m = r.it.r.multi_v1530;
  const viaLiv = r.T.liv.length, viaAnx = r.T.anx.map((x) => x.id), viaGraham = r.T.debate.filter((x) => x.fase === 'graham').length;
  // chamadas iniciadas: uma por especialista, cada uma com a própria lente (Livermore pelo caminho técnico próprio desde a v1531)
  assert.equal(viaAnx.length + viaGraham + viaLiv, ids.length, 'uma chamada por especialista');
  assert.deepEqual([...viaAnx, ...(viaGraham ? ['graham'] : []), ...(viaLiv ? ['livermore'] : [])].sort(), [...ids].sort());
  assert.ok(r.T.anx.every((x) => x.hist === 0), 'sem histórico de outros especialistas');
  // respostas recebidas e armazenadas
  assert.equal(r.novos, 1);
  assert.equal(m.pareceres.length, ids.length);
  assert.ok(m.pareceres.every((p) => p.status === 'ok'));
  assert.deepEqual(m.pareceres.map((p) => p.id), ids);
  m.pareceres.forEach((p) => assert.match(JSON.stringify(p.resposta), new RegExp('Leitura própria de ' + p.id)));
  assert.equal(m.registro.iniciadas.length, ids.length);
  assert.equal(m.registro.recebidas.length, ids.length);
  assert.equal(m.registro.armazenadas.length, ids.length);
  // consolidação só depois de todas as respostas individuais, com todos os pareceres recebidos
  const cons = r.T.debate.filter((x) => x.fase === 'debate');
  assert.equal(cons.length, 1);
  assert.ok(Object.values(r.T.fim).every((t) => t <= cons[0].em), 'Áurea consolida depois de todas as respostas');
  assert.deepEqual(cons[0].rodada.pareceres.filter((p) => p.status === 'parecer').map((p) => p.id).sort(), [...ids].sort());
  assert.equal(m.consolidacao.status, 'ok');
  assert.ok(m.consolidacao.convergencias.length && m.consolidacao.divergencias.length);
  return { iniciadas: viaAnx.length + viaGraham + viaLiv, recebidas: m.registro.recebidas.length, armazenadas: m.registro.armazenadas.length };
}

test('navegador 390: Graham + Munger + Livermore + Schwartz e os oito especialistas', { timeout: 180000 }, async () => withApp(async (browser, base) => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } }), erros = [];
  p.on('pageerror', (e) => erros.push(e.message));
  await p.route('https://**', (r) => r.abort());
  await p.goto(base + '/');
  await p.waitForTimeout(2500);
  await preparar(p);

  const r4 = await perguntar(p, QUATRO);
  assert.equal(r4.err, '');
  const c4 = conferir(r4, ['graham', 'munger', 'livermore', 'schwartz']);
  const d4 = await exibidos(p);
  assert.deepEqual(d4, [['graham', 'ok'], ['munger', 'ok'], ['livermore', 'ok'], ['schwartz', 'ok']], 'exibidas 4');
  const txt4 = await p.evaluate(() => document.querySelector('.eco-it .cm1530').textContent);
  assert.match(txt4, /Concordâncias/); assert.match(txt4, /Divergências/); assert.match(txt4, /Não verificado/);
  assert.match(txt4, /chamadas iniciadas: 4 · respostas recebidas: 4/);
  console.log('4 especialistas →', JSON.stringify({ ...c4, exibidas: d4.length }));

  await preparar(p);
  const r8 = await perguntar(p, OITO);
  const c8 = conferir(r8, MV.ORDEM);
  const d8 = await exibidos(p);
  assert.equal(d8.length, 8, 'exibidas 8');
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  console.log('8 especialistas →', JSON.stringify({ ...c8, exibidas: d8.length }));

  // pedido de um especialista: exatamente como antes (uma chamada, sem consolidação, sem cartão múltiplo)
  await preparar(p);
  const r1 = await perguntar(p, '@livermore leitura técnica de PRIO3');
  assert.deepEqual(r1.T.anx.map((x) => x.id), [], 'v1531: Livermore com ticker não passa mais pelo economista');
  assert.equal(r1.T.liv.length, 1);
  assert.equal(r1.T.debate.length, 0);
  assert.equal(r1.it.r.multi_v1530, undefined);
  assert.equal(r1.it.por, 'livermore');
  assert.deepEqual(erros, []);
}));

test('navegador: falha e lentidão de um especialista não apagam os outros pareceres', { timeout: 120000 }, async () => withApp(async (browser, base) => {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await p.route('https://**', (r) => r.abort());
  await p.goto(base + '/');
  await p.waitForTimeout(2500);
  await preparar(p);
  await p.evaluate(() => {
    const orig = window.anxCall;
    window.anxCall = async (e, o) => { if (/especialista Munger/.test(e.texto)) throw new Error('Serviço indisponível'); return orig(e, o); };
  });
  const r = await perguntar(p, QUATRO);
  const m = r.it.r.multi_v1530;
  assert.deepEqual(m.pareceres.map((x) => [x.id, x.status]), [['graham', 'ok'], ['munger', 'falhou'], ['livermore', 'ok'], ['schwartz', 'ok']]);
  assert.deepEqual(m.registro.armazenadas, ['graham', 'munger', 'livermore', 'schwartz']);
  const cons = r.T.debate.find((x) => x.fase === 'debate');
  assert.deepEqual(cons.rodada.pareceres.filter((x) => x.status === 'parecer').map((x) => x.id).sort(), ['graham', 'livermore', 'schwartz']);
  const d = await exibidos(p);
  assert.deepEqual(d.map((x) => x[1]), ['ok', 'falhou', 'ok', 'ok']);
  assert.match(await p.evaluate(() => document.querySelector('.eco-it .cm1530').textContent), /Munger: parecer não recebido/);
}));

test('aba do Conselho (Research): pedido múltiplo mostra um parecer por especialista na própria aba', { timeout: 120000 }, async () => withApp(async (browser, base) => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } }), erros = [];
  p.on('pageerror', (e) => erros.push(e.message));
  await p.route('https://**', (r) => r.abort());
  await p.goto(base + '/');
  await p.waitForTimeout(2500);
  await preparar(p);
  await p.evaluate(() => { DiarioRotas.navigate('analises'); });
  await p.waitForTimeout(500);
  await p.evaluate((q) => { DiarioAnalises.command(q); }, QUATRO);
  await p.waitForTimeout(300);
  await p.evaluate(() => document.getElementById('an-form').requestSubmit());
  await p.waitForFunction(() => document.querySelectorAll('#an-aurea-aba-1507 .cm1530-parecer').length === 4, null, { timeout: 20000 });
  const ids = await p.evaluate(() => [...document.querySelectorAll('#an-aurea-aba-1507 .cm1530-parecer')].map((x) => x.dataset.cm1530Id));
  assert.deepEqual(ids, ['graham', 'munger', 'livermore', 'schwartz']);
  assert.equal(await p.evaluate(() => window.__t1530.anx.length + window.__t1530.liv.length + window.__t1530.debate.filter((x) => x.fase === 'graham').length), 4);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  // os oito especialistas pela mesma aba
  await preparar(p);
  await p.evaluate((q) => { DiarioAnalises.command(q); }, OITO);
  await p.waitForTimeout(300);
  await p.evaluate(() => document.getElementById('an-form').requestSubmit());
  await p.waitForFunction(() => document.querySelectorAll('#an-aurea-aba-1507 .cm1530-parecer').length === 8, null, { timeout: 20000 });
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('#an-aurea-aba-1507 .cm1530-parecer')].map((x) => x.dataset.cm1530Id)), MV.ORDEM);
  assert.equal(await p.evaluate(() => window.__t1530.anx.length + window.__t1530.liv.length + window.__t1530.debate.filter((x) => x.fase === 'graham').length), 8);
  assert.equal(await p.evaluate(() => window.__t1530.debate.filter((x) => x.fase === 'debate').length), 1);
  console.log('aba do Conselho, 8 especialistas → exibidas', await p.evaluate(() => document.querySelectorAll('#an-aurea-aba-1507 .cm1530-parecer').length));
  // axe-core (WCAG 2.1 AA) no bloco novo, como nos demais testes de tela; sem rede local, o passo é pulado.
  await p.unroute('https://**');
  const temAxe = await p.addScriptTag({ url: 'https://cdn.jsdelivr.net/npm/axe-core@4.10.2/axe.min.js' }).then(() => true, () => false);
  if (temAxe) {
    const v = await p.evaluate(async () => (await axe.run('#an-aurea-aba-1507', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })).violations.map((x) => x.id + ':' + x.nodes.length));
    assert.deepEqual(v, [], 'axe sem violações no bloco do Conselho');
  }
  assert.deepEqual(erros, []);
}));
