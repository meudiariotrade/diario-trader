// v1453 — Laboratório de estratégias: sem corte lateral no celular e sem repintar a tela quando o conteúdo não muda.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SRC = fs.readFileSync(path.join(__dirname, '../src/analysis/laboratorio-estrategias.js'), 'utf8');

function resultadoFalso() {
  const de = Date.UTC(2024, 11, 5) / 1000, ate = Date.UTC(2026, 11, 9) / 1000, corte = Date.UTC(2025, 10, 27) / 1000;
  const curva = Array.from({ length: 40 }, (_, i) => [de + i * ((ate - de) / 39), 1 + i * 0.008]);
  const m = { total: 0.341, aoAno: 0.157, vol: 0.214, queda: -0.214, operacoes: 12, acerto: 0.41, ganhoPerda: 1.73, porOperacao: 0.004, porOperacaoRisco: 0.12, custos: 0.003 };
  const est = (id, nome, familia, nivel, rotulo) => ({ id, nome, familia, desc: 'Referência: comprado o período todo, com um texto longo para conferir a quebra de linha no celular.', todo: m, fora: { ...m, aoAno: 0.066 }, curva, situacao: { nivel, rotulo, motivo: 'Poucas operações fora da amostra para concluir.' } });
  return {
    tk: 'BOVA11', market: 'BR', custoIdaVolta: 0.003, janela: { de, ate, corte },
    estrategias: [est('bh', 'Comprar e segurar', 'referencia', 'ref', 'Referência'), est('elliott', 'Onda de Elliott com confirmação por OBV', 'setup', 'nao', 'Não comprovada'), est('mm', 'Cruzamento de médias', 'terminal', 'exp', 'Exploratória')],
  };
}

test('v1453: CSS sai da tela, tabela e grade não estouram a largura e o listener ouve a window', () => {
  assert.match(SRC, /const VERSAO = 'v1453'/);
  assert.doesNotMatch(SRC, /<style>' \+ CSS/, 'o CSS não vai mais dentro da seção');
  assert.match(SRC, /lab1445-css/);
  assert.match(SRC, /minmax\(min\(100%,270px\),1fr\)/);
  assert.match(SRC, /table-layout:fixed/);
  assert.match(SRC, /w\.addEventListener\?\.\('diario:render'/);
  assert.doesNotMatch(SRC, /d\.addEventListener\('diario:render'/);
});

test('v1453: mesmo conteúdo reaproveita o nó já pintado; conteúdo novo troca', () => {
  const ouvintes = {};
  const head = { kids: [], appendChild(n) { this.kids.push(n); } };
  const porId = {};
  const doc = {
    head, addEventListener() {},
    createElement: () => ({ id: '', textContent: '' }),
    getElementById: (id) => (id === 'lab1445-css' ? head.kids.find((k) => k.id === id) || null : porId[id] || null),
  };
  const w = { document: doc, localStorage: { getItem: () => null, setItem() {} }, addEventListener: (ev, fn) => { ouvintes[ev] = fn; } };
  const fn = new Function('window', 'globalThis', 'module', SRC.replace("typeof window !== 'undefined' ? window : globalThis", 'window'));
  fn(w, w, undefined);
  const L = w.DiarioLaboratorio;
  const h1 = L.html(), h2 = L.html();
  assert.equal(head.kids.length, 1, 'CSS entra uma vez no head');
  assert.equal(h1, h2);
  const sig = /data-lab-sig="([^"]+)"/.exec(h1)[1];
  const no = (s) => ({ isConnected: true, dataset: { labSig: s }, trocadoPor: null, replaceWith(x) { this.trocadoPor = x; this.isConnected = false; x.isConnected = true; } });
  const a = no(sig); porId.lab1445 = a; ouvintes['diario:render']();
  a.isConnected = false;                       // app reconstruiu a página
  const b = no(sig); porId.lab1445 = b; ouvintes['diario:render']();
  assert.equal(b.trocadoPor, a, 'conteúdo igual: volta o nó antigo, sem repintar');
  a.isConnected = false;
  const c = no('outro'); porId.lab1445 = c; ouvintes['diario:render']();
  assert.equal(c.trocadoPor, null, 'conteúdo diferente: fica o novo');
});

let pw = null; try { pw = require('playwright'); } catch {}
const temNavegador = !!pw && (() => { try { return fs.existsSync(pw.chromium.executablePath()) || !!process.env.CHROMIUM_PATH || fs.existsSync('/usr/bin/chromium'); } catch { return !!process.env.CHROMIUM_PATH; } })();

test('v1453 E2E: Laboratório sem corte lateral no iPhone e no PC', { skip: !temNavegador && 'sem navegador neste ambiente', timeout: 120000 }, async () => {
  const { withApp } = require('./helpers/app.cjs');
  await withApp(async (browser, base) => {
    fs.mkdirSync('test-results', { recursive: true });
    for (const [nome, width, height] of [['iphone', 390, 844], ['desktop', 1440, 900]]) {
      const page = await browser.newPage({ viewport: { width, height }, serviceWorkers: 'block' });
      await page.route('https://**', (r) => r.abort());
      await page.goto(base + '/?demo=1', { waitUntil: 'load' });
      await page.locator('#splash').waitFor({ state: 'hidden' });
      /* v1458: logo depois do splash o app ainda redesenha a tela inicial uma vez (dados da demo chegando) e
         apagava o laboratório injetado antes da foto. Espera a tela ficar quieta (sem novo desenho por 800 ms). */
      await page.evaluate(() => new Promise((ok) => {
        let t = 0; const quieto = () => { clearTimeout(t); t = setTimeout(fim, 800); };
        const fim = () => { document.removeEventListener('diario:render', quieto); ok(); };
        document.addEventListener('diario:render', quieto); quieto(); setTimeout(fim, 6000);
      }));
      /* v1460: se o app redesenhar a tela no meio (CI carregado), monta o laboratório de novo e tira outra foto. */
      let r;
      for (let tentativa = 1; ; tentativa++) {
        try {
          r = await page.evaluate((res) => {
            document.getElementById('lab1445')?.closest('.card')?.remove();
            const app = document.getElementById('app');
            const host = document.createElement('div'); host.className = 'card'; host.innerHTML = window.DiarioLaboratorio.html();
            app.prepend(host);
            document.getElementById('lab1445-in').insertAdjacentHTML('beforeend', window.DiarioLaboratorio.htmlResultado(res));
            const box = document.getElementById('lab1445').getBoundingClientRect();
            const cards = [...document.querySelectorAll('#lab1445 .lab-card')].map((c) => c.getBoundingClientRect().right);
            return { overflow: document.documentElement.scrollWidth - innerWidth, boxRight: box.right, maxCard: Math.max(...cards), vw: innerWidth };
          }, resultadoFalso());
          await page.locator('#lab1445').screenshot({ path: 'test-results/v1453-lab-' + nome + '.png', timeout: 8000 });
          break;
        } catch (e) {
          /* v1636: se o app redesenhar durante a foto, o laboratório some e a espera estoura o tempo; monta de novo. */
          if (tentativa >= 4 || !/not attached|Timeout|waiting for locator/i.test(String(e?.message))) throw e;
        }
      }
      assert.ok(r.overflow <= 1, nome + ': página sem rolagem lateral (' + r.overflow + 'px)');
      assert.ok(r.maxCard <= r.boxRight + 1, nome + ': cartão dentro do laboratório');
      assert.ok(r.maxCard <= r.vw, nome + ': cartão dentro da tela');
      await page.close();
    }
  });
});
