'use strict';
/* v1502 — Analista IA dentro do app de verdade (Research → Técnico), no desktop (Chromium 1440×900)
 * e no iPhone (WebKit, o motor do Safari, com o perfil do iPhone 13). Confere os pontos pedidos:
 * TradingView intacto e de volta com o mesmo ativo e período, mesma fonte de candles do Técnico,
 * marcações da Áurea e do Livermore separadas, salvas e recuperáveis depois de recarregar,
 * e atualização da última vela em tempo real. A rede externa é simulada; nada é publicado. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');
const { expect } = require('playwright/test');

const ROOT = path.resolve(__dirname, '..');
const SAIDA = path.join(ROOT, 'test-results');
const TIPOS = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json', '.ttf': 'font/ttf', '.json': 'application/json' };

async function servidor() {
  const srv = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const f = path.resolve(ROOT, '.' + (p === '/' ? '/index.html' : p));
    if (!f.startsWith(ROOT + path.sep) || !fs.statSync(f, { throwIfNoEntry: false })?.isFile()) { res.writeHead(404); res.end(); return; }
    res.setHeader('Content-Type', TIPOS[path.extname(f)] || 'application/octet-stream');
    fs.createReadStream(f).pipe(res);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return { base: 'http://127.0.0.1:' + srv.address().port, fechar: async () => { srv.closeAllConnections(); await new Promise((r) => srv.close(r)); } };
}

/* Candles diários reprodutíveis até hoje, no formato do /v1/tecnico-candles ([s,o,h,l,c,v]). */
function candlesSinteticos(ticker, n = 430) {
  let s = [...ticker].reduce((a, c) => a + c.charCodeAt(0), 7);
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const h = new Date(); let fim = Date.UTC(h.getUTCFullYear(), h.getUTCMonth(), h.getUTCDate()); if (fim > Date.now() - 60000) fim -= 864e5;
  const out = []; let p = 100, t = fim - (n - 1) * 864e5;
  for (let i = 0; i < n; i++, t += 864e5) {
    const ret = 0.0006 + Math.sin(i / 17) * 0.007 + (rnd() - 0.5) * 0.028; const o = p, c = Math.max(1, p * (1 + ret));
    out.push([Math.floor(t / 1000), +o.toFixed(2), +(Math.max(o, c) * (1 + rnd() * 0.01)).toFixed(2), +(Math.min(o, c) * (1 - rnd() * 0.01)).toFixed(2), +c.toFixed(2), Math.round(5e6 * (0.5 + rnd()))]);
    p = c;
  }
  return out;
}

async function abrirTecnico(page, base) {
  await page.goto(base + '/?demo=1');
  await page.locator('#splash').waitFor({ state: 'hidden', timeout: 30000 });
  /* O modo demonstrativo bloqueia toda consulta externa; aqui devolvemos o fetch original para que as
   * rotas simuladas do teste (candles e IA) respondam como o Worker responderia. */
  await page.evaluate(() => { if (window.__fetchNativoV1502) window.fetch = window.__fetchNativoV1502; });
  await page.evaluate(() => { tab = 'analises'; render(); window.scrollTo(0, 0); });
  const br = page.locator('#an-root .an-subs [data-an-sub="tecnico-br"]');
  await br.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await br.click();
  /* Técnico Mundo: antes da varredura o ativo do gráfico é BTCUSDT, que tem histórico homologado. */
  const aba = page.locator('#an-root .an-subs [data-an-sub="tecnico-world"]');
  await aba.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await aba.click();
  await expect(page.locator('#an-title')).toContainText('Técnico');
  // v1716: o Técnico abre no gráfico do app; daqui em diante o teste usa o do TradingView.
  await expect(page.locator('[data-tech-root="world"] #op1611-tech-mount .gpr')).toHaveCount(1, { timeout: 20000 });
  const iframeTv = page.locator('#tech-tv-mount iframe.tech-tv-iframe');
  /* A carga inicial ainda pode trocar a tela inteira (como em v1684): toca só enquanto o TradingView não abriu. */
  await expect(async () => { if (!(await iframeTv.count())) await page.evaluate(() => document.querySelector('[data-tech-pro-toggle]')?.click()); await expect(iframeTv).toHaveCount(1, { timeout: 1500 }); }).toPass({ timeout: 20000 });
  await sessao(page);
}
/* Sessão de teste (SESS é a variável global do app): token falso, só para a rota simulada da IA. No
 * WebKit a inicialização do login termina depois e limpa a sessão, por isso ela é posta de novo antes de cada pedido.
 * v1507: a sessão leva o projeto atual e uma validade longa. Sem isso, qualquer sincronização em segundo plano
 * (tok()) a apagava no meio do teste; o dono das análises mudava para "local" e a análise do Livermore ficava
 * gravada com outra chave, sumindo ao trocar de agente ou ao recarregar (falha intermitente no iPhone/WebKit). */
async function sessao(page) {
  await page.evaluate(() => { SESS = { uid: 'u-v1502', at: 'token-de-teste-com-mais-de-vinte-caracteres', projectUrl: String(window.SUPA_URL || '').replace(/\/$/, ''), exp: Date.now() + 36e5 }; });
}

async function diag(page, erros, rotulo) {
  const d = await page.evaluate(() => ({ ativo: window.DiarioTecnico?.analistaAtivo?.(), ligado: window.DiarioAnalistaIA?._st?.ligado, aviso: window.DiarioAnalistaIA?._st?.analise?.aviso, status: window.DiarioAnalistaIA?._st?.status, titulo: document.querySelector('#an-title')?.textContent, mount: document.querySelector('#tech-tv-mount')?.outerHTML.slice(0, 400), painel: !!document.querySelector('#aia-painel'), foco: document.activeElement?.outerHTML?.slice(0, 160) })).catch((e) => ({ falhou: String(e) }));
  console.log('v1502 diag ' + rotulo, JSON.stringify(d), JSON.stringify(erros.slice(0, 10)));
}
async function comDiag(page, erros, rotulo, fn) { try { return await fn(); } catch (e) { await diag(page, erros(), rotulo); throw e; } }

function webkitInstalado() { try { return fs.existsSync(webkit.executablePath()); } catch { return false; } }
async function cenario(tipo, nome, opcoes, t) {
  /* A suíte completa (npm test) não instala o WebKit; o passo próprio do Analista IA instala e roda este cenário. */
  if (tipo === webkit && !webkitInstalado()) { t?.skip('WebKit não instalado neste passo'); return; }
  const { base, fechar } = await servidor();
  let browser;
  try { browser = await tipo.launch(tipo === chromium ? { executablePath: process.env.CHROMIUM_PATH || (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined), args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] } : {}); }
  catch (e) { await fechar(); throw e; }
  try {
    /* bypassCSP: a CSP do modo demonstrativo só libera o próprio endereço; a rede continua simulada abaixo. */
    const context = await browser.newContext({ ...opcoes, serviceWorkers: 'block', bypassCSP: true });
    await context.addInitScript(() => { window.__fetchNativoV1502 = window.fetch; });
    const page = await context.newPage();
    const erros = []; page.on('pageerror', (e) => erros.push(String(e?.stack || e))); const consoleErros = []; page.on('console', (m) => { if (m.type() === 'error') consoleErros.push(m.text().slice(0, 200)); });
    const pedidosCandles = [], pedidosIA = [];
    /* Nada sai para a internet: o que não é simulado abaixo é cortado (Supabase incluído). */
    await context.route((u) => !/^http:\/\/127\.0\.0\.1:/.test(String(u)), (r) => r.abort());
    /* TradingView: só confirmamos qual endereço o app pede; não depende da internet. */
    await context.route(/tradingview\.com/, (r) => r.fulfill({ contentType: 'text/html', body: '<html><body>TradingView</body></html>' }));
    await context.route(/\/v1\/tecnico-candles/, (r) => {
      const u = new URL(r.request().url()), tk = u.searchParams.get('ticker') || 'X', tf = u.searchParams.get('tf') || '1d';
      pedidosCandles.push(tk + '|' + tf);
      const cs = candlesSinteticos(tk);
      /* Mesmo contrato do Worker /v1/tecnico-candles, que o Técnico audita antes de usar. */
      r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, json: { ok: true, ticker: tk, market: u.searchParams.get('market'), tf, candles: cs, source: 'Teste', as_of: new Date(cs.at(-1)[0] * 1000).toISOString(), fetchedAt: new Date().toISOString() } });
    });
    await context.route(/\/v1\/analista-grafico/, async (r) => {
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'POST, OPTIONS' };
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      const corpo = r.request().postDataJSON(); pedidosIA.push(corpo);
      const ids = corpo.candidatas.slice(0, corpo.agente === 'aurea' ? 4 : 6).map((c) => c.id);
      const comum = { agente: corpo.agente, resumo: 'Leitura feita só com os candles e as marcações do motor técnico deste ativo, para conferir o desenho.', ids, justificativas: {}, enquadrar: 'estrutura', foco: ids[0], zoom: null, sugerirPeriodo: null, faltam: [], conclusao: 'Conclusão de teste.', rotulo: 'INTERPRETAÇÃO DA IA' };
      const resultado = corpo.agente === 'aurea' ? { ...comum, cenario: 'Cenário de teste.', teses: { otimista: 'Tese otimista de teste.', neutra: '', pessimista: '' }, perspectiva: {}, macro: [], fundamentos: [], mercado: [], riscos: [] }
        : { ...comum, tendencia: 'alta', estrutura: 'Estrutura de teste.', leitura: [], plano: {}, cenarios: {}, oportunidade: 'aguardando' };
      return r.fulfill({ headers: cors, json: { ok: true, modelo: 'mock', restantes: 29, resultado } });
    });

    await abrirTecnico(page, base);
    await page.evaluate(() => document.querySelector('[data-mv-modo="classico"]')?.click());
    const iframe = page.locator('#tech-tv-mount iframe.tech-tv-iframe');
    const srcAntes = await iframe.getAttribute('src');
    assert.match(srcAntes, /tradingview\.com\/widgetembed\/\?symbol=/, 'o Técnico abre com o TradingView de sempre');
    const botao = page.locator('#tech-tv-bar [data-aia-abrir]');
    await expect(botao).toBeVisible();

    /* Livermore assume o gráfico; o iframe do TradingView sai só enquanto o modo estiver ligado. */
    await botao.click();
    await page.locator('#aia-menu [data-aia-agente="livermore"]').click();
    /* A varredura do Técnico pode terminar antes deste clique e trocar o ativo padrão; vale o ativo aberto no Analista. */
    const tkAberto = await page.evaluate(() => window.DiarioTecnico.ativoAnalista().ticker);
    await expect(page.locator('#tech-tv-mount canvas').first()).toBeAttached({ timeout: 20000 });
    await expect(iframe).toHaveCount(0);
    const painel = page.locator('#aia-painel');
    await expect(painel.locator('.aia-status')).not.toContainText('Carregando', { timeout: 20000 });

    /* Mesma fonte do Técnico: as velas do analista são as do DiarioTecnico.candles, para o mesmo ativo e período. */
    const paridade = await page.evaluate(async () => {
      const st = window.DiarioAnalistaIA._st, a = window.DiarioTecnico.ativoAnalista();
      const fonte = await window.DiarioTecnico.candles({ ticker: a.ticker, market: a.market }, a.tf);
      const ult = fonte.candles.at(-1), bar = st.ctx.bars.at(-1);
      return { tk: a.ticker, tf: a.tf, tfAia: st.tf, n: st.ctx.bars.length, nFonte: new Set(fonte.candles.map((c) => c[0])).size, c: bar.c, cFonte: Number(ult[4]), v: bar.v, vFonte: Number(ult[5]), o: bar.o, oFonte: Number(ult[1]) };
    });
    assert.equal(paridade.tfAia, paridade.tf, 'o analista abre no período do Técnico');
    assert.equal(paridade.n, paridade.nFonte, 'mesma quantidade de velas');
    assert.equal(paridade.c, paridade.cFonte, 'mesmo fechamento'); assert.equal(paridade.o, paridade.oFonte, 'mesma abertura'); assert.equal(paridade.v, paridade.vFonte, 'mesmo volume');
    assert.ok(pedidosCandles.some((k) => k === paridade.tk + '|' + paridade.tf), 'candles pedidos à mesma rota do Técnico: ' + pedidosCandles.join(','));

    /* Livermore desenha; Áurea desenha outra análise; cada um mantém a sua. */
    await sessao(page);
    await painel.locator('[data-aia-acao="completa"]').click();
    await comDiag(page, () => [...erros, ...consoleErros.slice(-5)], 'livermore', () => expect(painel.locator('.aia-status')).toContainText('Livermore desenhou', { timeout: 20000 }));
    const idsLiv = await page.evaluate(() => window.DiarioAnalistaIA._st.analise.marcas.map((m) => m.id).join(','));
    /* Gráfico limpo: no modo essencial poucas marcações no gráfico; "Mostrar tudo" traz todas e volta. */
    const limpo = await page.evaluate(() => { const st = window.DiarioAnalistaIA._st; const fx = st.chart.timeScale().getVisibleLogicalRange(); let txt = []; try { txt = (st.marcadores?.markers?.() || []).map((m) => m.text); } catch {} return { det: st.detalhe, vis: window.DiarioAnalistaIA._visiveis(st.analise).length, tot: st.analise.marcas.filter((m) => m.forma !== 'info').length, linhas: st.linhas.length, medias: st.medias.length, txt, larg: fx ? fx.to - fx.from : null }; });
    assert.equal(limpo.det, 'essencial');
    assert.ok(limpo.vis >= 1 && limpo.vis <= 16 && limpo.vis <= limpo.tot, 'essencial: ' + JSON.stringify(limpo));
    /* Essencial: topos e fundos só com T e F, e uma janela de no máximo uns 150 candles. */
    assert.ok(limpo.txt.every((t) => /^(T|F|Romp\.)$/.test(t)), 'pivôs com T e F: ' + JSON.stringify(limpo.txt));
    assert.ok(limpo.larg != null && limpo.larg <= 170, 'zoom organizado: ' + JSON.stringify(limpo));
    assert.ok(limpo.linhas <= 4 && limpo.medias === 0, 'essencial sem excesso de linhas e sem médias: ' + JSON.stringify(limpo));
    await painel.locator('[data-aia-detalhe]').click();
    await expect(painel.locator('[data-aia-detalhe]')).toHaveAttribute('aria-pressed', 'true');
    assert.equal(await page.evaluate(() => window.DiarioAnalistaIA._visiveis(window.DiarioAnalistaIA._st.analise).length), limpo.tot, 'mostrar tudo traz todas as marcações');
    await painel.locator('[data-aia-detalhe]').click();
    await expect(painel.locator('[data-aia-detalhe]')).toHaveAttribute('aria-pressed', 'false');
    await painel.locator('[data-aia-agente="aurea"]').first().click();
    await expect(painel.locator('.aia-cab strong').first()).toHaveText('Áurea');
    await sessao(page);
    await painel.locator('[data-aia-acao="sr"]').click();
    await expect(painel.locator('.aia-status')).toContainText('Áurea desenhou', { timeout: 20000 });
    const idsAur = await page.evaluate(() => window.DiarioAnalistaIA._st.analise.marcas.map((m) => m.id).join(','));
    assert.notEqual(idsAur, idsLiv, 'análises diferentes por agente');
    assert.ok(idsAur.split(',').every((id) => id.startsWith('au-')) && idsLiv.split(',').every((id) => id.startsWith('lv-')), 'cada agente com as próprias marcações');
    assert.equal(pedidosIA.at(-1).agente, 'aurea'); assert.ok(pedidosIA.at(-1).contexto, 'Áurea leva o contexto');
    assert.equal(await page.evaluate(() => window.DiarioAnalistaIA._st.analises.livermore.marcas.map((m) => m.id).join(',')), idsLiv, 'a análise da Áurea não apaga a do Livermore');
    await painel.locator('[data-aia-camada="ambos"]').click();
    assert.equal(await page.evaluate(() => window.DiarioAnalistaIA._agentesVisiveis().join(',')), 'livermore,aurea', 'as duas camadas no gráfico');
    await painel.locator('[data-aia-agente="livermore"]').first().click();
    await expect.poll(() => page.evaluate(() => window.DiarioAnalistaIA._st.analise?.agente + ':' + window.DiarioAnalistaIA._st.analise?.marcas.map((m) => m.id).join(',')), { timeout: 8000 }).toBe('livermore:' + idsLiv);

    /* Tempo real no modo do analista: uma vela nova do Técnico entra no gráfico sem recarregar a página. */
    const tempoReal = await page.evaluate(async () => {
      const st = window.DiarioAnalistaIA._st, antes = st.ctx.bars.at(-1);
      const px = +(antes.c * 1.004).toFixed(2);
      window.DiarioTecnico.ativoAnalista = ((orig) => () => ({ ...orig(), precoVivo: px, fontePreco: 'Profit' }))(window.DiarioTecnico.ativoAnalista);
      document.dispatchEvent(new Event('diario:profit-cotacoes'));
      await new Promise((r) => setTimeout(r, 2200));
      const vela = st.velas.data().at(-1);
      return { px, ultimo: st.ultimoPx, c: vela.close, h: vela.high };
    });
    assert.equal(tempoReal.ultimo, tempoReal.px, 'o preço ao vivo chegou ao analista');
    assert.equal(tempoReal.c, tempoReal.px, 'a última vela do gráfico acompanha o preço ao vivo');
    assert.ok(tempoReal.h >= tempoReal.px, 'a máxima da vela cobre o preço ao vivo');

    fs.mkdirSync(SAIDA, { recursive: true });
    await page.screenshot({ path: path.join(SAIDA, 'v1502-analista-app-' + nome + '.png') });
    const estouro = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(estouro <= 2, 'rolagem lateral de ' + estouro + 'px');

    /* Encerrar: volta o mesmo TradingView, com o mesmo ativo e período. */
    await painel.locator('[data-aia-encerrar]').first().click();
    await comDiag(page, () => [...erros, ...consoleErros.slice(-5)], 'encerrar-1', () => expect(iframe).toHaveCount(1, { timeout: 10000 }));
    const semAtivo = (u) => { const x = new URL(u); const sym = x.searchParams.get('symbol'); x.searchParams.delete('symbol'); return { sym, resto: x.toString() }; };
    const depois = semAtivo(await iframe.getAttribute('src')), antes = semAtivo(srcAntes);
    assert.equal(depois.resto, antes.resto, 'TradingView volta igual, com o mesmo período e opções');
    assert.equal(depois.sym.split(':').pop(), tkAberto, 'TradingView volta no ativo que estava no Analista');
    await expect(page.locator('#aia-painel')).toHaveCount(0);

    /* Recarregar o app: as duas análises continuam salvas no aparelho e voltam por agente. */
    await abrirTecnico(page, base);
    await page.evaluate(() => document.querySelector('[data-mv-modo="classico"]')?.click());
    /* v1684: logo após recarregar, a barra do Técnico ainda pode ser redesenhada e engolir o clique. */
    const opcao = page.locator('#aia-menu [data-aia-agente="aurea"]');
    await expect(async () => {
      if (!(await opcao.isVisible())) await page.locator('#tech-tv-bar [data-aia-abrir]').click({ timeout: 3000 });
      await opcao.click({ timeout: 2000 });
    }).toPass({ timeout: 30000 });
    await expect.poll(() => page.evaluate(() => window.DiarioAnalistaIA._st.analise?.agente + ':' + window.DiarioAnalistaIA._st.analise?.marcas.map((m) => m.id).join(',')), { timeout: 20000 }).toBe('aurea:' + idsAur);
    assert.equal(await page.evaluate(() => window.DiarioAnalistaIA._st.analises.livermore?.marcas.map((m) => m.id).join(',')), idsLiv, 'a análise do Livermore também volta depois de recarregar');
    const hist = await page.evaluate(() => window.DiarioAnalistaIA._st.historico.map((r) => r.agente).sort().join(','));
    assert.equal(hist, 'aurea,livermore', 'histórico guarda uma análise de cada agente');
    await page.locator('#aia-painel [data-aia-encerrar]').first().click();
    await comDiag(page, () => [...erros, ...consoleErros.slice(-5)], 'encerrar-2', () => expect(iframe).toHaveCount(1, { timeout: 10000 }));

    const nossos = erros.filter((e) => /analista|aia|lightweight/i.test(e));
    assert.deepEqual(nossos, [], 'erros do Analista IA na página');
    await context.close();
  } finally {
    await browser.close();
    await fechar();
  }
}

test('Analista IA no app, desktop 1440×900 (Chromium)', { timeout: 180000 }, () => cenario(chromium, 'desktop-1440', { viewport: { width: 1440, height: 900 } }));
test('Analista IA no app, iPhone 13 (WebKit, motor do Safari)', { timeout: 180000 }, (t) => cenario(webkit, 'iphone-webkit', { ...devices['iPhone 13'] }, t));
