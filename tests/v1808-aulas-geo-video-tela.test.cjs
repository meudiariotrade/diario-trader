'use strict';
/* v1808 — no navegador: com a voz de todas as partes pronta, a aula de geopolítica mostra o botão do vídeo antes do texto,
 * o cartão diz "Tem vídeo", e o player das videoaulas abre o roteiro do ramo aulas-voz, toca e mostra as telas. */
const { test } = require('node:test'), assert = require('node:assert/strict');
const { withApp } = require('./helpers/app.cjs'), { fixtureTela } = require('./helpers/aula-geo-v1808.cjs'), V = require('../src/studies/videoaula-v1718.js');
const foto = async (p, nome) => { if (!process.env.CAPTURA_BASE64) return; const b = await p.screenshot({ type: 'jpeg', quality: 55 }); console.log('CAPTURA ' + nome + ' ' + b.toString('base64')); };
/** WAV de 2 s com som, no lugar do mp3 guardado. */
const wav = () => { const n = 48000, b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(24000, 24); b.writeUInt32LE(48000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 9) * 4000), 44 + i * 2); return b.toString('base64'); };

for (const [nome, vp] of [['celular', { width: 390, height: 844 }], ['pc', { width: 1440, height: 900 }]]) test('geopolítica em vídeo: botão com a voz pronta, player abre e toca · ' + nome, { timeout: 180000 }, () => withApp(async (browser, base) => {
  /* As três aulas pedidas em 30/12 (Cuba, Israel e Irã, China e Taiwan), com o vídeo só na de Cuba. */
  const { AULAS_INICIAIS_V1808: A } = await import('../cloudflare/diario-noticias/aulas-geo-iniciais-v1808.mjs'); void fixtureTela;
  const fx = { aula: A[0], lista: A.map((a) => ({ id: a.id, em: a.em, titulo: a.titulo, subtitulo: a.subtitulo, jornais: a.evento.n, minutos: a.cap.horas, busca: true })), todas: A };
  const { roteiroGeo } = await import('../scripts/videoaula-geo.mjs'), r = roteiroGeo(fx.aula), id = fx.aula.id;
  const indice = { [id]: { ok: true, partes: r.blocos.length, prontas: r.blocos.length, v: Object.fromEntries(r.blocos.map((b) => [V.marca(V.texto(b)), [2, []]])) } };
  const ctx = await browser.newContext({ viewport: vp, serviceWorkers: 'block' }); await ctx.addInitScript((i) => { try { localStorage.setItem('va1718:vozes', JSON.stringify(i)); } catch {} }, indice); // quadros sem acesso ao armazenamento só pulam
  const p = await ctx.newPage(), erros = []; p.on('pageerror', (e) => erros.push(e.message));
  await p.goto(base + '/?demo=1'); await p.waitForFunction(() => window.DIARIO_PRONTO === true);
  /* A demonstração bloqueia a internet: aqui só o ramo das vozes responde, com o roteiro e um áudio curto. */
  await p.evaluate(({ r, indice, som }) => {
    const raiz = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/aulas-voz/', f = window.fetch.bind(window), bin = Uint8Array.from(atob(som), (c) => c.charCodeAt(0));
    window.fetch = (u, o) => { const s = String(u?.url || u); if (!s.startsWith(raiz)) return f(u, o); if (s.endsWith('indice.json')) return Promise.resolve(Response.json({ aulas: indice })); if (s.endsWith('/geo/' + r.id + '.json')) return Promise.resolve(Response.json(r)); if (s.endsWith('.mp3')) return Promise.resolve(new Response(bin, { headers: { 'Content-Type': 'audio/wav' } })); return Promise.resolve(new Response('', { status: 404 })); };
  }, { r, indice, som: wav() });
  await p.evaluate(() => DiarioRotas.navigate('estudos'));
  await p.locator('.dt397-category button', { hasText: 'Aulas' }).click(); await p.locator('.ag-wrap').waitFor();
  await p.evaluate((f) => DiarioAulasGeo.usar(f.lista, f.todas), fx);
  await p.locator('.ag-card .ag-tem-video').first().waitFor(); assert.equal(await p.locator('.ag-card').count(), 3); assert.equal(await p.locator('.ag-card .ag-tem-video').count(), 1, 'só a aula com voz pronta diz Tem vídeo');
  await foto(p, 'v1808-lista-' + nome);
  await p.locator('.ag-card').first().click(); await p.locator('.ag-aula .cg-cap').waitFor();
  const btn = p.locator('.ag-aula .ag-video [data-videoaula="' + id + '"]'); await btn.waitFor();
  assert.match(await btn.innerText(), /Assistir à aula em vídeo/); assert.match(await btn.innerText(), /Cerca de \d+ minutos?, com voz e legenda/);
  assert.ok(await p.evaluate(() => { const v = document.querySelector('.ag-aula .ag-video'), c = document.querySelector('.ag-aula .cg-cap'); return v && c && (v.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING); }), 'o vídeo vem antes do texto');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sem rolagem lateral');
  await foto(p, 'v1808-aula-com-video-' + nome);
  await btn.click(); await p.locator('#va1718 canvas').waitFor();
  await p.waitForFunction(() => DiarioVideoaula.estado?.pronto === true, null, { timeout: 30000 });
  assert.match(await p.locator('#va1718 header b').innerText(), /ataques dos EUA em Havana/);
  assert.match(await p.locator('#va1718 [data-va-bloco]').innerText(), new RegExp('1 de ' + r.blocos.length + ' · Abertura'));
  await p.waitForTimeout(900); await foto(p, 'v1808-video-abertura-' + nome);
  const k = r.blocos.findIndex((b) => b.t === 'Quem está envolvido');
  await p.locator('#va1718 [data-va="lista"]').click(); await p.locator('#va1718 [data-va-ir="' + k + '"]').click();
  await p.waitForFunction((k) => DiarioVideoaula.estado?.i === k && DiarioVideoaula.estado?.pronto === true, k, { timeout: 30000 }); await p.waitForTimeout(1500);
  assert.match(await p.locator('#va1718 .va-leg').innerText(), /\S/, 'legenda na tela'); await foto(p, 'v1808-video-atores-' + nome);
  await p.locator('#va1718 [data-va="lista"]').click(); assert.match(await p.locator('#va1718 .va-lista').innerText(), /Texto escrito por IA\. Voz gerada por IA\./);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
  await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); assert.equal(await p.locator('#va1718').count(), 0);
  /* As outras duas abrem em texto, com o aviso do vídeo. */
  for (const k of [1, 2]) { await p.evaluate((x) => DiarioAulasGeo.abrir(x), A[k].id); await p.locator('.ag-aula[data-aula-geo-aberta="' + A[k].id + '"] .cg-cap').waitFor(); assert.ok(await p.locator('.ag-aula [data-ag-video-espera]').count(), 'aviso do vídeo'); await foto(p, 'v1808-aula-' + (k === 1 ? 'israel-ira' : 'china-taiwan') + '-' + nome); }
  assert.deepEqual(erros, []);
  await ctx.close();
}));
