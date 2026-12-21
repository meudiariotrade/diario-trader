// v1663 — "Ver conhecimento utilizado": as respostas das IAs mostram os trechos da biblioteca que entraram nelas,
// e cada consulta real dos agentes aparece na Atividade da Knowledge Central (tudo neste aparelho, nada novo no Supabase).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { expect } = require('playwright/test');
const { withApp } = require('./helpers/app.cjs');

async function captura(p, nome) {
  if (!process.env.CAPTURA_BASE64) return;
  const b = await p.screenshot({ type: 'jpeg', quality: 45 });
  console.log('CAPTURA ' + nome + ' ' + b.toString('base64'));
}

test('fontes: trechos ligados à resposta, ao resumão e à atividade, sem mudar o que vai para a IA', () => {
  const ler = (f) => fs.readFileSync(f, 'utf8');
  const cerebro = ler('src/ai/cerebro-ia.js');
  assert.match(cerebro, /DiarioKnowledgeCentralUI\?\.registrarAtividade\?\.\(\{agente:id/);
  // O que vai para o prompt continua só obra e trecho.
  assert.match(cerebro, /out\.push\(\{obra:titulo,trecho:words\.join\(' '\)\.slice\(0,320\)\}\)/);
  const conta = ler('src/domains/core/07-conta-e-integracoes.js');
  assert.match(conta, /resposta\.conhecimento_v1663=/);
  assert.doesNotMatch(conta, /conhecimento_v1663[^\n]*(supabase|sbFetch|upsert)/i);
  assert.match(ler('src/domains/layers/01-navegacao-e-fluxos.js'), /\$\{conhecimentoAureaV1663\(E\)\}/);
  assert.match(ler('src/intelligence/etapa1.js'), /Ver conhecimento utilizado/);
});

test('Áurea: resposta mostra "Ver conhecimento utilizado" com obra e trecho, e avisa quando nenhum trecho combinou', { timeout: 90000 }, async () => withApp(async (browser, base) => {
  for (const [width, height, nome] of [[1440, 900, 'pc'], [390, 844, 'cel']]) {
    const p = await browser.newPage({ viewport: { width, height } }), erros = [];
    p.on('pageerror', (e) => erros.push(e.message));
    await p.goto(base + '/?demo=1');
    await p.locator('#splash').waitFor({ state: 'hidden' });
    await p.evaluate(() => window.TraderChat.open());
    await p.evaluate(() => {
      const em = new Date().toISOString();
      ECO.l = [
        { id: 'kb1', q: 'O que é margem de segurança?', em, por: 'graham', modo: 'objetivo', tickers: [], livros: true,
          r: { resumo: 'Margem de segurança é comprar abaixo do valor estimado.', explicacao: [], conhecimento_v1663: [
            { obra: 'O Investidor Inteligente', trecho: 'A margem de segurança protege o investidor contra erros de estimativa.' },
            { obra: '<b>Livro com tag</b>', trecho: 'Trecho com <script>x</script> que não pode virar código.' }] } },
        { id: 'kb2', q: 'E o fluxo de caixa?', em, por: 'graham', modo: 'objetivo', tickers: [], livros: true,
          r: { resumo: 'Sem trechos.', explicacao: [], conhecimento_v1663: [] } },
        { id: 'kb3', q: 'Sem livros', em, por: 'graham', modo: 'objetivo', tickers: [], livros: false, r: { resumo: 'Livros desligados.', explicacao: [] } },
      ];
      ecoPaint();
    });
    const panel = p.locator('#wf-chat-panel');
    const blocos = panel.locator('details.kb-used');
    await expect(blocos).toHaveCount(2);
    const primeiro = panel.locator('[data-aurea-message="kb1"] details.kb-used');
    await expect(primeiro.locator('summary')).toHaveText('Ver conhecimento utilizado (2 trechos)');
    await primeiro.locator('summary').click();
    await expect(primeiro).toContainText('O Investidor Inteligente');
    await expect(primeiro).toContainText('<b>Livro com tag</b>');
    assert.equal(await primeiro.locator('script').count(), 0, 'texto da biblioteca nunca vira código');
    await expect(panel.locator('[data-aurea-message="kb2"] details.kb-used summary')).toHaveText('Ver conhecimento utilizado (nenhum trecho)');
    await expect(panel.locator('[data-aurea-message="kb3"] details.kb-used')).toHaveCount(0);
    const altura = await primeiro.locator('summary').evaluate((el) => el.getBoundingClientRect().height);
    assert.ok(altura >= 44, 'toque de 44 px: ' + altura);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sem rolagem lateral em ' + width);
    await primeiro.scrollIntoViewIfNeeded();
    await captura(p, 'kb-' + nome);
    assert.deepEqual(erros, []);
    await p.close();
  }
}));

test('Knowledge Central: consulta real de um agente com os livros ligados entra na Atividade', { timeout: 90000 }, async () => withApp(async (browser, base) => {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto(base + '/?demo=1');
  await p.locator('#splash').waitFor({ state: 'hidden' });
  const r = await p.evaluate(async () => {
    const kc = window.DiarioKnowledgeCentralUI || window.DiarioKnowledgeBrain?.central;
    if (!kc || !window.DiarioCerebroIA?.contextoConselho) return { pulou: true };
    const antes = kc.listarAtividade().length;
    await window.DiarioCerebroIA.contextoConselho('graham', 'margem de segurança valuation', true);
    const semConsentimento = await window.DiarioCerebroIA.contextoConselho('graham', 'margem de segurança', false);
    const lista = kc.listarAtividade();
    return { antes, depois: lista.length, ultimo: lista[0], semConsentimento: semConsentimento.length };
  });
  assert.ok(!r.pulou, 'Cérebro e Knowledge Central carregados');
  assert.equal(r.depois, r.antes + 1, 'uma consulta registrada; sem consentimento nada é consultado nem registrado');
  assert.equal(r.ultimo.agente, 'graham');
  assert.match(r.ultimo.pergunta, /margem de segurança/);
  assert.ok(['ok', 'lacuna'].includes(r.ultimo.resultado));
  assert.equal(r.semConsentimento, 0);
}));
