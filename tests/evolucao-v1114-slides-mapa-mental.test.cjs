'use strict';
// v1114 — Evolução Slides Pro (layouts ricos + profundidade progressiva) e Mapa Mental Vertical-First + SVG semântico.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

function carregarModulos(innerWidth = 390) {
  const srcA = fs.readFileSync('src/studies/central-aprendizado.js', 'utf8');
  const srcP = fs.readFileSync('src/studies/central-pratica.js', 'utf8');
  const w = { addEventListener() {}, innerWidth, scrollY: 0, scrollTo() {} };
  const doc = {
    createElement: () => ({ setAttribute() {}, style: {} }),
    head: { appendChild() {} },
    documentElement: { appendChild() {} },
    readyState: 'complete',
    addEventListener() {},
    getElementById() { return null; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
  };
  new Function('window', 'document', 'innerWidth', 'localStorage', srcA)(
    w, doc, innerWidth, { getItem: () => null, setItem() {} }
  );
  new Function('window', 'document', 'setTimeout', 'location', 'history', srcP)(
    w, doc, () => 0, { hash: '' }, {}
  );
  return { w, A: w.CentralAprendizado, P: w.CentralPratica, srcA, srcP };
}

test('v1114: prompt do Cérebro IA define layouts ricos de slides e guia por nível', () => {
  const fn = fs.readFileSync('supabase/functions/conhecimento-ia/index.ts', 'utf8');
  assert.match(fn, /NIVEL_GUIA/);
  assert.match(fn, /"pilares":\[\{"titulo":"","detalhe":"","cor"/);
  assert.match(fn, /"matriz":\{"esq_titulo":"","dir_titulo":"","linhas"/);
  assert.match(fn, /"aprofundamento"/);
  assert.match(fn, /"fluxo":\[""\]/);
});

test('v1114: slideHtml renderiza matriz, fluxo, pilares, auto-pilares legado e aprofundamento progressivo', () => {
  const { A } = carregarModulos(390);
  const K = A.kit;
  const tema = { titulo: 'Selic e Dólar', mapa: { centro: 'Selic', ramos: [['Juros', 'Taxa básica', 'Explica', [['CDI', 'Ref']]]] } };

  const htmlMatriz = K.slideHtml({
    k: 'MATRIZ', nv: 'Avançado', t: 'Cenários de corte',
    matriz: { esq_titulo: 'Corte 50bps', dir_titulo: 'Corte 25bps', linhas: [{ item: 'Dólar', esq: 'Pressão de alta', dir: 'Alívio curto' }] },
    destaque: 'Depende do que já estava na curva DI',
    aprofundamento: 'O diferencial de juros real contra o Treasury de 2 anos comanda o fluxo de carry trade.',
  }, tema);
  assert.match(htmlMatriz, /ca-s-matrix/);
  assert.match(htmlMatriz, /Corte 50bps/);
  assert.match(htmlMatriz, /<details class="ca-s-deep">/);
  assert.match(htmlMatriz, /Toque para detalhar/);

  const htmlFluxo = K.slideHtml({
    k: 'FLUXO', t: 'Transmissão monetária',
    fluxo: ['Decisão Copom', 'Curva DI', 'Câmbio', 'Inflação'],
    b: 'Cadeia de transmissão em 4 etapas.',
  }, tema);
  assert.match(htmlFluxo, /ca-s-flow/);
  assert.match(htmlFluxo, /01/);
  assert.match(htmlFluxo, /Curva DI/);

  const htmlPilares = K.slideHtml({
    k: 'PILARES', t: '3 pilares do risco',
    pilares: [{ titulo: 'Stop técnico', detalhe: 'Invalidação clara no gráfico', cor: 'coral' }],
  }, tema);
  assert.match(htmlPilares, /ca-sp-card/);
  assert.match(htmlPilares, /<svg/);

  const htmlLegado = K.slideHtml({
    k: 'SLIDE 2', t: 'Texto antigo longo',
    b: 'A taxa Selic define o custo do dinheiro no país. Quando sobe, a renda fixa fica mais atrativa e o dólar tende a ceder. Quando cai, o apetite a risco aumenta na bolsa.',
  }, tema);
  assert.match(htmlLegado, /ca-sp-card/, 'slides antigos com 2+ frases viram cards escaneáveis automaticamente');

  const seg = K.barraSegmentada(1, 5);
  assert.match(seg, /ca-segs/);
  assert.equal((seg.match(/<i class="on/g) || []).length, 2);
});

test('v1114: mapaInterativoHtml usa árvore vertical no mobile e SVG semântico no desktop', () => {
  const tema = {
    mapa: {
      centro: 'Política Monetária',
      ramos: [
        ['Selic', 'Taxa básica', 'Define o custo do crédito.', [['Copom', 'Comitê do BC'], ['CDI', 'Referência bancária']]],
        ['Inflação', 'IPCA', 'Meta perseguida pelo BC.', [['Núcleo', 'Exclui voláteis']]],
        ['Câmbio', 'Dólar', 'Canal de transmissão externo.', []],
      ],
    },
  };

  const mob = carregarModulos(390).A.kit.mapaInterativoHtml(tema, true);
  assert.match(mob, /ca-mtree/, 'mobile abre direto em árvore vertical');
  assert.match(mob, /ca-mt-root/);
  assert.match(mob, /ca-mt-branch/);
  assert.match(mob, /data-ca-map-png="1"/, 'botão Exportar PNG direto na barra do mapa');
  assert.match(mob, /data-cp-expand-map=/, 'botão de expandir novas linhas direto no mapa no modo privado');
  assert.match(mob, /data-ca-mapmode="svg"/, 'toggle para modo Mapa SVG presente');

  const desk = carregarModulos(1280).A.kit.mapaInterativoHtml(tema, false);
  assert.match(desk, /<svg class="ca-mapa interativo"/, 'desktop abre no SVG horizontal colorido');
  assert.match(desk, /data-ca-map-png="1"/, 'botão Exportar PNG presente no modo SVG');
  assert.match(desk, /data-ca-mapmode="tree"/, 'toggle para modo Vertical presente');
  assert.doesNotMatch(desk, /data-cp-expand-map=/, 'modo público não mostra botão de expandir');

  const fn = fs.readFileSync('supabase/functions/conhecimento-ia/index.ts', 'utf8');
  assert.match(fn, /b\.acao==='expandir_mapa'/);
  const claude = fs.readFileSync('CLAUDE.md', 'utf8');
  assert.match(claude, /Estabilidade Visual \(Zero Tela Trêmula\)/);
});

test('v1114: CentralPratica normaliza slides ricos, exporta hooks de repintura e mantém zero emojis/inline handlers', () => {
  const { P, srcA, srcP } = carregarModulos(390);
  assert.equal(P.versao, 1114);
  assert.equal(typeof P._repinta, 'function');
  assert.equal(typeof P._atual, 'function');

  const m = P._normaliza({
    titulo: 'Estudo de Teste',
    resumo: 'Resumo curto.',
    slides: [
      {
        layout: 'pilares',
        kicker: 'FUNDAMENTO',
        titulo: 'Pilares centrais',
        texto: 'Texto fallback',
        pilares: [{ titulo: 'P1', detalhe: 'D1', cor: 'ambar' }],
        destaque: 'Resumo de 1 linha',
        aprofundamento: 'Detalhe técnico completo.',
      },
      {
        layout: 'matriz',
        titulo: 'Comparativo',
        matriz: { esq_titulo: 'A', dir_titulo: 'B', linhas: [{ item: 'X', esq: '1', dir: '2' }] },
      },
    ],
    mapa: { centro: 'Teste', ramos: [{ titulo: 'R1' }, { titulo: 'R2' }, { titulo: 'R3' }] },
  }, { tipo: 'estudio', nivel: 'adv' });

  assert.equal(m.slides.length, 2);
  assert.equal(m.slides[0].layout, 'pilares');
  assert.equal(m.slides[0].kicker, 'FUNDAMENTO');
  assert.equal(m.slides[0].pilares[0].titulo, 'P1');
  assert.equal(m.slides[0].aprofundamento, 'Detalhe técnico completo.');
  assert.equal(m.slides[1].matriz.linhas[0].item, 'X');

  assert.doesNotMatch(srcA, EMOJI_RE, 'central-aprendizado.js sem emojis');
  assert.doesNotMatch(srcP, EMOJI_RE, 'central-pratica.js sem emojis');
  assert.doesNotMatch(srcA + srcP, /\bonclick\s*=/i, 'sem onclick inline (CSP)');
});
