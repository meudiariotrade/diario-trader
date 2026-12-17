'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '..');

test('v1618: Black-Scholes e classificação dos 4 cenários LR Vanna & Charm', async () => {
  const mod = await import(pathToFileURL(path.join(root, 'cloudflare/diario-noticias/gex-vanna-charm-v1618.mjs')).href);

  // 1. Black-Scholes gregas válidas
  const g = mod.bsGregas(7170, 7200, 3 / (24 * 365), 0.16);
  assert.ok(g.gamma > 0, 'gamma deve ser positivo');
  assert.ok(Number.isFinite(g.vanna) && g.vanna !== 0, 'vanna deve ser finito e não-zero');
  assert.ok(Number.isFinite(g.charmDia) && g.charmDia !== 0, 'charmDia deve ser finito e não-zero');

  // 2. As 4 linhas da tabela didática + meio da virada (AT_SPOT)
  const r1 = mod.classificarStrike(7200, 7170, +5e9, +80e6, -2e9);
  assert.equal(r1.lado, 'ABOVE');
  assert.equal(r1.dealer, 'LONG');
  assert.equal(r1.fluxoRelogio, 'BUY');
  assert.match(r1.papel, /Ímã/i);

  const r2 = mod.classificarStrike(7200, 7170, -5e9, -80e6, +2e9);
  assert.equal(r2.lado, 'ABOVE');
  assert.equal(r2.dealer, 'SHORT');
  assert.equal(r2.fluxoRelogio, 'SELL');
  assert.match(r2.papel, /Teto/i);

  const r3 = mod.classificarStrike(7140, 7170, +4e9, -60e6, +1.5e9);
  assert.equal(r3.lado, 'BELOW');
  assert.equal(r3.dealer, 'LONG');
  assert.equal(r3.fluxoRelogio, 'SELL');
  assert.match(r3.papel, /Ímã/i);

  const r4 = mod.classificarStrike(7160, 7170, -10e9, +55e6, -2.4e9);
  assert.equal(r4.lado, 'BELOW');
  assert.equal(r4.dealer, 'SHORT');
  assert.equal(r4.fluxoRelogio, 'BUY');
  assert.match(r4.papel, /Piso/i);

  const rSpot = mod.classificarStrike(7170, 7170, +4e9, 0, 0);
  assert.equal(rSpot.lado, 'AT_SPOT');
  assert.match(rSpot.papel, /Virada/i);
});

test('v1618/v1619: calcularGexVannaCharm e gerarOpiniaoReal geram veredito, 4 pilares e texto copiável', async () => {
  const mod = await import(pathToFileURL(path.join(root, 'cloudflare/diario-noticias/gex-vanna-charm-v1618.mjs')).href);
  const agora = Date.parse('2026-12-17T18:00:00Z');
  const contratos = [
    { k: 7150, venc: '2026-12-19', t: 'P', iv: 0.17, oi: 6000 },
    { k: 7160, venc: '2026-12-19', t: 'P', iv: 0.16, oi: 12000 },
    { k: 7170, venc: '2026-12-19', t: 'C', iv: 0.15, oi: 9000 },
    { k: 7185, venc: '2026-12-19', t: 'C', iv: 0.15, oi: 7500 },
    { k: 7200, venc: '2026-12-19', t: 'C', iv: 0.16, oi: 35000 },
  ];
  const res = mod.calcularGexVannaCharm(contratos, 7170, { agora, ativo: 'SPX', mult: 100, esDiv: 50 });
  assert.equal(res.ativo, 'SPX');
  assert.equal(res.niveis.call_wall.k, 7200);
  assert.equal(res.niveis.put_wall.k, 7160);
  assert.ok(res.niveis.gamma_flip !== null, 'gamma_flip deve ser detectado');
  assert.ok(res.leitura_automatica.includes('7200'), 'leitura automática deve citar Call Wall');
  assert.ok(res.leitura_automatica.includes('7160'), 'leitura automática deve citar Put Wall');

  // v1619: Motor de Opinião Real
  assert.ok(res.opiniao, 'resultado deve incluir opiniao');
  assert.ok(res.opiniao.vies && res.opiniao.manchete, 'opiniao deve ter vies e manchete');
  assert.ok(res.opiniao.pilares.fechamento && res.opiniao.pilares.relogio && res.opiniao.pilares.vanna && res.opiniao.pilares.invalidacao, 'opiniao deve ter os 4 pilares');
  assert.ok(res.opiniao.texto_post.includes('7.200') && res.opiniao.texto_post.includes('7.160'), 'texto_post deve citar Call Wall e Put Wall');
});

test('v1619: painel cliente inclui motor de opinião, botão copiar e simulador da Regra da Virada', () => {
  const uiJs = fs.readFileSync(path.join(root, 'src/market/gex-vanna-charm-v1618.js'), 'utf8');
  assert.ok(uiJs.includes('function gerarOpiniaoReal'), 'UI deve ter gerarOpiniaoReal');
  assert.ok(uiJs.includes('function simularSpot'), 'UI deve ter simularSpot (Regra da Virada)');
  assert.ok(uiJs.includes('data-gex-copy'), 'UI deve ter botão copiar opinião');
  assert.ok(uiJs.includes('data-gex-reset-spot'), 'UI deve ter botão resetar spot simulado');
});

test('v1618/v1619: integração no Terminal Pro, Service Worker, Worker e release.config.json', () => {
  const termHtml = fs.readFileSync(path.join(root, 'src/terminal.html'), 'utf8');
  const idxHtml = fs.readFileSync(path.join(root, 'src/index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(root, 'src/service-worker.js'), 'utf8');
  const worker = fs.readFileSync(path.join(root, 'cloudflare/diario-noticias/producao-snapshot-v894.mjs'), 'utf8');
  const rc = JSON.parse(fs.readFileSync(path.join(root, 'release.config.json'), 'utf8'));

  assert.ok(termHtml.includes('data-fn="GEX"'), 'botão GEX deve estar no terminal.html');
  assert.ok(termHtml.includes('gex-vanna-charm-v1618.js'), 'script GEX deve estar no terminal.html');
  assert.ok(idxHtml.includes('gex-vanna-charm-v1618.js'), 'script GEX deve estar no index.html');
  assert.ok(sw.includes('"gex-vanna-charm-v1618.js"'), 'script GEX deve estar no CORE do service-worker.js');
  assert.ok(worker.includes('/v1/gex-flow'), 'rota /v1/gex-flow deve estar no Worker');
  assert.ok(rc.version >= 1619, 'versão deve ser >= 1619');
  assert.equal(rc.bundles['gex-vanna-charm-v1618.js'], 'src/market/gex-vanna-charm-v1618.js');
});
