'use strict';
/* v1502 — Analista IA no gráfico do Técnico: Áurea e Livermore desenham no gráfico, em 390 e 1440 px.
 * Página de teste com o painel do Técnico (barra + área do gráfico) e uma ponte DiarioTecnico simulada;
 * o módulo, o motor, o CSS e o Lightweight Charts são os arquivos reais do app. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { expect } = require('playwright/test');
const { withApp } = require('./helpers/app.cjs');

const SAIDA = path.resolve(__dirname, '../test-results');
const PAGINA = '<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/analises.css">'
  + '<style>body{margin:0;background:#0B1120;color:#E2E8F0;font-family:system-ui}</style></head><body><main id="an-root" style="padding:8px">'
  + '<section class="scr-panel tech-tv-panel" aria-label="Gráfico do ativo selecionado"><div class="tech-tv-bar" id="tech-tv-bar"><div class="tech-tv-id"><b>CSMG3</b></div>'
  + '<div class="tech-tv-acts"><button type="button" class="btn s aia-btn" data-aia-abrir="1" aria-haspopup="menu" aria-expanded="false" aria-controls="aia-menu">Analista IA</button></div></div>'
  + '<div class="tech-tv-frame-wrap" id="tech-tv-mount"><div class="tv-falso">TradingView</div></div></section></main></body></html>';

function ponte() {
  /* Candles sintéticos reprodutíveis por ativo (sem rede). */
  function serie(seed, n = 420, base = 20) {
    let s = seed; const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
    const out = []; let p = base, t = Date.UTC(2025, 0, 2);
    for (let i = 0; i < n; i++) { const ret = 0.0008 + Math.sin(i / 18) * 0.006 + (rnd() - 0.5) * 0.03; const o = p; const c = Math.max(1, p * (1 + ret)); out.push([t / 1000, o, Math.max(o, c) * (1 + rnd() * 0.012), Math.min(o, c) * (1 - rnd() * 0.012), c, Math.round(1e6 * (0.5 + rnd()))]); p = c; t += 864e5; }
    return out;
  }
  const est = { aia: false, tk: 'CSMG3', px: null };
  window.SESS = { uid: 'usuario-teste', at: 'token-de-teste-com-mais-de-vinte-caracteres' };
  const montar = () => {
    const mount = document.getElementById('tech-tv-mount');
    mount.innerHTML = est.aia ? '<div class="aia-area" data-aia-mount="BR|' + est.tk + '"><div class="aia-chart" data-aia-chart role="img" aria-label="Gráfico do Analista IA de ' + est.tk + '"></div></div>' : '<div class="tv-falso">TradingView</div>';
    document.querySelector('.tech-tv-id b').textContent = est.tk;
    queueMicrotask(() => window.DiarioAnalistaIA.sincronizar());
  };
  window.__ponte = est;
  window.__trocar = (tk) => { est.tk = tk; est.px = null; montar(); };
  window.DiarioTecnico = {
    candles: async (a, tf) => ({ candles: serie(a.ticker === 'VALE3' ? 11 : 7, 420, a.ticker === 'VALE3' ? 60 : 20), source: 'Teste', fetchedAt: new Date().toISOString() }),
    analistaModo(on) { est.aia = !!on; montar(); return true; },
    analistaAtivo: () => est.aia,
    ativoAnalista: () => ({ m: 'br', ticker: est.tk, market: 'BR', tf: '1d', dir: 'buy', plan: null, price: null, precoVivo: est.px, fontePreco: est.px ? 'Profit' : 'Candle' }),
  };
}

async function abrir(browser, base, vp, ia) {
  const page = await browser.newPage({ viewport: vp, hasTouch: vp.width < 600, serviceWorkers: 'block' });
  const erros = []; page.on('pageerror', (e) => erros.push(String(e)));
  await page.route('**/analista-test', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: PAGINA }));
  await page.route('**/v1/analista-grafico', async (r) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'POST, OPTIONS' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const corpo = r.request().postDataJSON();
    ia.pedidos.push(corpo);
    if (ia.falhar) return r.fulfill({ status: 503, headers: cors, json: { ok: false, motivo: 'ia_indisponivel', erro: 'A IA não respondeu agora (cota gratuita ou limite dos provedores). O gráfico e as marcações do motor técnico continuam, sem interpretação.' } });
    const ids = corpo.candidatas.slice(0, 8).map((c) => c.id);
    /* Mesmo formato que o Worker devolve depois de normalizar, um contrato por agente. */
    const comum = { agente: corpo.agente, ids: ids.concat(['inventado-1']), justificativas: { [ids[0]]: 'Primeira referência de defesa do movimento.' }, foco: ids[0], faltam: [], rotulo: 'INTERPRETAÇÃO DA IA' };
    const resultado = corpo.agente === 'aurea'
      ? { ...comum, resumo: 'Cenário lido pela tendência principal, pelas regiões estratégicas e pelo contexto que o app já tem.', cenario: 'Tendência principal preservada enquanto a região de interesse segurar.',
        teses: { otimista: 'Acima da resistência estratégica o cenário melhora.', neutra: 'Entre as regiões, o ativo segue em equilíbrio.', pessimista: 'Abaixo do suporte estratégico a tese muda.' },
        perspectiva: { medio: 'Médio prazo construtivo.', longo: 'Longo prazo acompanha a média de 200.' }, macro: ['Juros altos pesam no setor.'], fundamentos: [], mercado: [], riscos: ['Agenda de resultado no mês.'],
        enquadrar: 'estrutura', zoom: null, sugerirPeriodo: null, conclusao: 'Cenário construtivo, sem pressa.' }
      : { ...comum, resumo: 'Estrutura de topos e fundos lida a partir dos candles reais do ativo, com gatilho só depois da confirmação.', tendencia: 'alta', estrutura: 'Topos e fundos ascendentes.', leitura: ['Suporte mais próximo segura o recuo.'],
        plano: { gatilho: 'Rompimento do último topo.', stop: 'Abaixo do último fundo.', alvos: 'Próxima resistência.', relacao: 'O primeiro alvo paga duas vezes o risco.' },
        cenarios: { rompimento: 'Fechamento acima da resistência.', invalidacao: 'Fechamento abaixo do stop técnico.' }, oportunidade: corpo.quadro?.confirmacao?.ok ? 'confirmada' : 'aguardando',
        enquadrar: 'foco', zoom: 80, sugerirPeriodo: '1h', conclusao: 'Esperar o gatilho.' };
    return r.fulfill({ headers: cors, json: { ok: true, modelo: 'mock', restantes: 29, resultado } });
  });
  await page.addInitScript(ponte);
  await page.goto(base + '/analista-test');
  await page.addScriptTag({ url: base + '/tecnico-engine.js' });
  await page.addScriptTag({ url: base + '/src/analysis/analista-ia-motor-v1502.js' });
  await page.addScriptTag({ url: base + '/src/analysis/analista-ia-ui-v1502.js' });
  return { page, erros };
}
const estouro = (page) => page.evaluate(() => {
  const vw = innerWidth, out = [];
  for (const el of document.querySelectorAll('#an-root *')) { const r = el.getBoundingClientRect(); if (!r.width) continue; if (r.right > vw + 2 && out.length < 5) out.push(el.tagName + '.' + String(el.className).slice(0, 30)); }
  return { doc: document.documentElement.scrollWidth - vw, out };
});

for (const vp of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test('Analista IA em ' + vp.width + 'px: Livermore e Áurea desenham, marcações seguem o ativo e ficam salvas', { timeout: 120000 }, async () => withApp(async (browser, base) => {
    const ia = { pedidos: [], falhar: false };
    const { page, erros } = await abrir(browser, base, vp, ia);
    const botao = page.locator('[data-aia-abrir]');
    /* Menu: escolha do analista, Esc fecha e o foco volta ao botão. */
    await botao.click();
    const menu = page.locator('#aia-menu');
    await expect(menu).toBeVisible();
    await expect(menu.locator('[data-aia-agente]')).toHaveCount(2);
    await expect(botao).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    assert.equal(await page.evaluate(() => document.activeElement?.hasAttribute('data-aia-abrir')), true, 'o foco volta ao botão');
    /* Livermore assume o gráfico. */
    await botao.click();
    await menu.locator('[data-aia-agente="livermore"]').click();
    const painel = page.locator('#aia-painel');
    await expect(painel).toBeVisible({ timeout: 15000 });
    await expect(page.locator('#tech-tv-mount canvas').first()).toBeAttached({ timeout: 15000 });
    await expect(painel.locator('.aia-status')).not.toContainText('Carregando', { timeout: 15000 });
    /* Análise completa: a IA só escolhe ids; o inventado cai fora. */
    await painel.locator('[data-aia-acao="completa"]').click();
    await expect(painel.locator('.aia-status')).toContainText('desenhou', { timeout: 15000 });
    await expect(painel.locator('.aia-selo').first()).toBeVisible();
    const marcas = await page.evaluate(() => window.DiarioAnalistaIA._st.analise.marcas.map((m) => m.id));
    assert.ok(marcas.length >= 1 && marcas.length <= 8 && !marcas.includes('inventado-1') && marcas.every((id) => id.startsWith('lv-')), 'marcações: ' + marcas.join(','));
    /* A IA pediu foco numa marcação com zoom de 80 velas: o gráfico mostra essa janela, pelo tempo e preço reais. */
    const faixaLv = await page.evaluate(() => window.DiarioAnalistaIA._faixa());
    assert.ok(faixaLv && faixaLv.to - faixaLv.from >= 50 && faixaLv.to - faixaLv.from <= 170, 'zoom pedido pela IA: ' + JSON.stringify(faixaLv));
    assert.equal(ia.pedidos[0].agente, 'livermore');
    assert.equal(ia.pedidos[0].contexto, undefined, 'Livermore não leva contexto macro');
    assert.ok(ia.pedidos[0].candidatas.every((c) => /^lv-/.test(c.id)), 'Livermore só recebe as próprias candidatas');
    assert.equal(await painel.locator('[data-aia-tf="1h"]').count() >= 1, true, 'a sugestão de período vira botão; não muda sozinha');
    assert.equal(await page.evaluate(() => window.DiarioAnalistaIA._st.tf), '1d');
    /* A pessoa mexe no gráfico: o enquadramento automático para e aparece o botão para enquadrar. */
    await page.locator('[data-aia-chart]').dispatchEvent('pointerdown');
    await expect(painel.locator('[data-aia-enquadrar]')).toBeVisible();
    /* Ocultar e exibir. */
    await painel.locator('[data-aia-ocultar]').click();
    await expect(painel.locator('[data-aia-ocultar]')).toHaveAttribute('aria-pressed', 'true');
    await painel.locator('[data-aia-ocultar]').click();
    await expect(painel.locator('[data-aia-ocultar]')).toHaveAttribute('aria-pressed', 'false');
    /* Tempo real: o preço ao vivo cruza o stop e a análise mostra a mudança, sem chamar a IA. */
    /* Áurea analisa o mesmo ativo e período, com o próprio método; a análise do Livermore continua. */
    await painel.locator('[data-aia-agente="aurea"]').first().click();
    await expect(painel.locator('.aia-cab strong').first()).toHaveText('Áurea');
    await painel.locator('[data-aia-acao="completa"]').click();
    await expect(painel.locator('.aia-status')).toContainText('Áurea desenhou', { timeout: 15000 });
    const dois = await page.evaluate(() => { const s = window.DiarioAnalistaIA._st; return { au: s.analises.aurea?.marcas.map((m) => m.id) || [], lv: s.analises.livermore?.marcas.map((m) => m.id) || [] }; });
    assert.deepEqual(dois.lv, marcas, 'a análise da Áurea não apaga a do Livermore');
    assert.ok(dois.au.length && dois.au.every((id) => id.startsWith('au-')), 'marcações da Áurea: ' + dois.au.join(','));
    const pa = ia.pedidos.at(-1), pl = ia.pedidos[0];
    assert.equal(pa.agente, 'aurea');
    assert.deepEqual(pa.mercado.candles_ultimos, pl.mercado.candles_ultimos, 'os dois recebem os mesmos candles');
    assert.deepEqual(pa.mercado.indicadores, pl.mercado.indicadores, 'os dois recebem os mesmos indicadores');
    assert.notDeepEqual(pa.quadro, pl.quadro, 'cada um recebe o quadro do próprio método');
    assert.ok(pa.candidatas.every((c) => /^au-/.test(c.id)), 'Áurea só recebe as próprias candidatas');
    assert.ok(pa.contexto && typeof pa.contexto === 'object', 'Áurea leva o contexto');
    await expect(painel.locator('.aia-ia-aurea')).toContainText('Tese otimista');
    /* Camadas: só Áurea, só Livermore, as duas ou nenhuma. */
    const vis = () => page.evaluate(() => window.DiarioAnalistaIA._agentesVisiveis().join(','));
    assert.equal(await vis(), 'aurea');
    await painel.locator('[data-aia-camada="ambos"]').click();
    assert.equal(await vis(), 'livermore,aurea');
    await expect(painel.locator('[data-aia-camada="ambos"]')).toHaveAttribute('aria-pressed', 'true');
    await painel.locator('[data-aia-camada="livermore"]').click();
    assert.equal(await vis(), 'livermore');
    await painel.locator('[data-aia-camada="nenhum"]').click();
    assert.equal(await vis(), '');
    assert.equal(await page.evaluate(() => window.DiarioAnalistaIA._st.linhas.length + window.DiarioAnalistaIA._st.medias.length), 0, 'nenhuma camada, nada desenhado');
    await painel.locator('[data-aia-camada="ambos"]').click();
    /* Ver no gráfico: centraliza uma marcação pela data e preço dela. */
    await painel.locator('.aia-marcas summary').click();
    const antesF = await page.evaluate(() => window.DiarioAnalistaIA._faixa());
    await painel.locator('[data-aia-focar]').first().click();
    await expect.poll(() => page.evaluate(() => window.DiarioAnalistaIA._st.destaque), { timeout: 4000 }).toBeTruthy();
    /* O gráfico aplica a nova faixa no quadro seguinte: espera ela mudar. */
    await expect.poll(async () => { const f = await page.evaluate(() => window.DiarioAnalistaIA._faixa()); return !!f && (Math.abs(f.from - antesF.from) > 0.5 || Math.abs(f.to - antesF.to) > 0.5); }, { timeout: 4000 }).toBe(true);
    const depoisF = await page.evaluate(() => window.DiarioAnalistaIA._faixa());
    assert.ok(depoisF.to - depoisF.from <= 140, 'o foco aproxima o gráfico: ' + JSON.stringify(depoisF));
    /* Comparação dos dois métodos no mesmo ativo e período. */
    await painel.locator('[data-aia-comparar]').click();
    await expect(painel.locator('.aia-comp')).toContainText('Onde concordam');
    await expect(painel.locator('.aia-comp')).toContainText('Onde divergem');
    await painel.locator('[data-aia-comparar]').click();
    await expect(painel.locator('.aia-comp')).toHaveCount(0);
    /* De volta ao Livermore: a análise dele está lá. */
    await painel.locator('[data-aia-agente="livermore"]').first().click();
    assert.deepEqual(await page.evaluate(() => window.DiarioAnalistaIA._st.analise.marcas.map((m) => m.id)), marcas);
    const stop = await page.evaluate(() => window.DiarioAnalistaIA._st.analise.marcas.find((m) => m.id === 'lv-pl-stop')?.preco);
    if (stop > 0) {
      const antes = ia.pedidos.length;
      await page.evaluate((p) => { window.__ponte.px = p * 0.97; document.dispatchEvent(new Event('diario:profit-cotacoes')); }, stop);
      await expect(painel.locator('.aia-status')).toContainText('cenário mudou', { timeout: 6000 });
      assert.equal(ia.pedidos.length, antes, 'tempo real não chama a IA');
    }
    fs.mkdirSync(SAIDA, { recursive: true });
    await page.screenshot({ path: path.join(SAIDA, 'v810-analista-ia-livermore-' + vp.width + '.png'), fullPage: true });
    let e = await estouro(page);
    assert.ok(e.doc <= 2, 'documento estoura ' + e.doc + 'px'); assert.deepEqual(e.out, [], 'elementos fora da tela');
    if (vp.width < 600) {
      const baixos = await painel.locator('.btn').evaluateAll((xs) => xs.filter((x) => x.offsetParent && x.getBoundingClientRect().height < 40).map((x) => x.textContent));
      assert.deepEqual(baixos, [], 'botões com menos de 40 px no celular');
    }
    /* Trocar de ativo: nada de marcação da CSMG3 na VALE3. */
    await page.evaluate(() => window.__trocar('VALE3'));
    await expect.poll(() => page.evaluate(() => window.DiarioAnalistaIA._st.ctx?.ticker), { timeout: 15000 }).toBe('VALE3');
    assert.deepEqual(await page.evaluate(() => [window.DiarioAnalistaIA._st.analises.aurea, window.DiarioAnalistaIA._st.analises.livermore]), [null, null], 'VALE3 começa sem as marcações da CSMG3');
    /* Áurea com a IA fora do ar: o motor desenha pelo método dela e mostra a leitura do método. */
    ia.falhar = true;
    await painel.locator('[data-aia-agente="aurea"]').first().click();
    await expect(painel.locator('.aia-cab strong').first()).toHaveText('Áurea');
    await painel.locator('[data-aia-acao="sr"]').click();
    await expect(painel.locator('.aia-nota').first()).toContainText('motor técnico', { timeout: 15000 });
    await expect(painel.locator('.aia-leitura')).toContainText('Tese');
    assert.equal(ia.pedidos.at(-1).agente, 'aurea');
    assert.ok(ia.pedidos.at(-1).contexto && typeof ia.pedidos.at(-1).contexto === 'object', 'Áurea leva o contexto');
    assert.ok(await page.evaluate(() => window.DiarioAnalistaIA._st.analise.soMotor), 'sem IA, só o motor');
    /* Voltar para a CSMG3: a análise do Livermore volta do aparelho (IndexedDB). */
    await page.evaluate(() => window.__trocar('CSMG3'));
    await painel.locator('[data-aia-agente="livermore"]').first().click();
    await expect.poll(() => page.evaluate(() => window.DiarioAnalistaIA._st.analise?.ticker || ''), { timeout: 15000 }).toBe('CSMG3');
    await expect(painel.locator('.aia-hist summary')).toContainText('Análises anteriores');
    e = await estouro(page);
    assert.ok(e.doc <= 2, 'documento estoura ' + e.doc + 'px'); assert.deepEqual(e.out, [], 'elementos fora da tela');
    /* Limpar mantém o histórico; encerrar devolve o TradingView e o foco. */
    await painel.locator('[data-aia-limpar]').click();
    await expect(painel.locator('.aia-status')).toContainText('Análises anteriores');
    await painel.locator('[data-aia-encerrar]').first().click();
    await expect(page.locator('.tv-falso')).toBeVisible();
    await expect(page.locator('#aia-painel')).toHaveCount(0);
    /* O Técnico redesenha a barra ao sair do modo; o foco volta logo depois. */
    await expect.poll(() => page.evaluate(() => !!document.activeElement?.hasAttribute('data-aia-abrir')), { timeout: 3000, message: 'foco volta ao botão do Analista IA' }).toBe(true);
    assert.deepEqual(erros, [], 'erros de JavaScript na página');
    await page.close();
  }));
}

test('v1502 tela: o Técnico liga o modo sem mexer no iframe do TradingView fora dele', () => {
  const src = fs.readFileSync(path.join(__dirname, '../src/analysis/tecnico-ui.js'), 'utf8');
  assert.match(src, /data-aia-abrir="1"/);
  assert.match(src, /const frameHtml=s\.aia\?'<div class="aia-area" data-aia-mount=/);
  assert.match(src, /:s\.chartHidden\?'':'<iframe class="tech-tv-iframe"/, 'fora do modo, o iframe do TradingView continua igual');
  assert.match(src, /ativoAnalista,analistaModo,analistaAtivo/);
  assert.match(src, /s\.aiaFixo=\{ticker:s\.aiaAtivo\.ticker/, 'com o Analista aberto o ativo fica fixo até o usuário escolher outro');
  assert.match(src, /w\.DiarioAnalistaIA\?\.sair\?\.\(\)/, 'sair do Técnico encerra o gráfico do analista');
  const idx = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8');
  assert.match(idx, /src\/analysis\/analista-ia-motor-v1502\.js/);
  assert.match(idx, /src\/analysis\/analista-ia-ui-v1502\.js/);
  const sw = fs.readFileSync(path.join(__dirname, '../src/service-worker.js'), 'utf8');
  assert.match(sw, /"src\/analysis\/analista-ia-ui-v1502\.js"/);
  const rel = JSON.parse(fs.readFileSync(path.join(__dirname, '../release.config.json'), 'utf8'));
  assert.ok(rel.lazy.includes('lightweight-charts-v5.js'));
  assert.match(fs.readFileSync(path.join(__dirname, '../lightweight-charts-v5.js'), 'utf8').slice(0, 400), /Apache License 2\.0|Apache 2\.0/);
  const ui = fs.readFileSync(path.join(__dirname, '../src/analysis/analista-ia-ui-v1502.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(ui, /supabase/i, 'nada novo no Supabase');
  assert.match(ui, /attributionLogo:true/, 'atribuição do TradingView no gráfico');
});
