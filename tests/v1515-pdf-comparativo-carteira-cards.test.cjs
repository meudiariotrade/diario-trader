'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

const cc = require('../src/shared/carteira-cards-v1515.js');
const css = fs.readFileSync('src/app-theme.css', 'utf8');
const html = fs.readFileSync('src/index.html', 'utf8');
const rtq = fs.readFileSync('src/analysis/research-teses-quant.js', 'utf8');
const relPdf = fs.readFileSync('src/analysis/screeners-relatorio.js', 'utf8');
const pesqPdf = fs.readFileSync('src/analysis/pesquisa-pdf.js', 'utf8');
const analises = fs.readFileSync('src/analysis/analises.js', 'utf8');

test('v1515 PDF Comparativo: gera PRIO3 x PETR4 com abertura visual, 13 indicadores, prós/contras, veredito e análises preservadas', async () => {
  const sandbox = {
    console, Buffer, Uint8Array, ArrayBuffer, DataView, TextEncoder, TextDecoder,
    Blob: globalThis.Blob || class Blob { constructor(p){ this._p = p; } async arrayBuffer(){ return Buffer.concat(this._p.map(x => Buffer.from(x))); } },
    crypto: crypto.webcrypto, URL, setTimeout, clearTimeout,
    fetch: async (url) => {
      const fp = path.resolve(process.cwd(), String(url).split('?')[0]);
      if (!fs.existsSync(fp)) return { ok: false, status: 404 };
      const buf = fs.readFileSync(fp);
      return { ok: true, status: 200, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) };
    },
    document: { createElement: () => ({}), head: { appendChild: () => {} } }
  };
  sandbox.window = sandbox; sandbox.globalThis = sandbox; sandbox.self = sandbox;
  for (const file of ['pdf-lib.min.js', 'fontkit.umd.min.js', 'src/analysis/screeners-inteligencia.js', 'src/shared/pdf-logos.js', 'src/analysis/screeners-relatorio.js']) {
    vm.runInNewContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: file });
  }
  const api = sandbox.DiarioScreenersRelatorio;
  const intel = sandbox.DiarioScreenersInteligencia;

  // Verifica adaptação de fotos por setor
  assert.match(api.fotoSetorOperacional({ ticker: 'PRIO3', setor: 'Petróleo' }).path, /petroleo-offshore\.jpg/);
  assert.match(api.fotoSetorOperacional({ ticker: 'PETR4', setor: 'Petróleo' }).path, /petroleo-fpso\.jpg/);
  assert.match(api.fotoSetorOperacional({ ticker: 'ITUB4', setor: 'Bancos' }).path, /bancos\.jpg/);
  assert.match(api.fotoSetorOperacional({ ticker: 'VALE3', setor: 'Mineração' }).path, /mineracao\.jpg/);
  assert.match(api.fotoSetorOperacional({ ticker: 'NVDA', setor: 'Tecnologia' }).path, /tecnologia\.jpg/);
  assert.match(api.fotoSetorOperacional({ ticker: 'EQTL3', setor: 'Energia Elétrica' }).path, /energia\.jpg/);
  assert.match(api.fotoSetorOperacional({ ticker: 'LREN3', setor: 'Varejo' }).path, /varejo\.jpg/);

  const prio = {
    ticker: 'PRIO3', empresa: 'PRIO S.A.', setor: 'Petróleo e Gás', preco_referencia: 41.85,
    pl: 6.8, pvp: 1.95, ev_ebitda: 3.9, roe: 28.4, roic: 19.6, margem_ebitda: 74.2, margem_liquida: 41.5,
    dividend_yield: 1.8, payout_implicito: 12, div_liq_ebitda: 1.15, fcf_yield: 12.4, crescimento_receita_5a: 31.2,
    momentum_12_1: 14.2, preco_justo: 56.40, updated_at: '2026-12-12', fundamentais_em: '2026-12-12', tecnicos_em: '2026-12-12'
  };
  const petr = {
    ticker: 'PETR4', empresa: 'Petrobras', setor: 'Petróleo e Gás', preco_referencia: 37.20,
    pl: 4.9, pvp: 1.18, ev_ebitda: 3.1, roe: 24.1, roic: 16.2, margem_ebitda: 49.8, margem_liquida: 23.4,
    dividend_yield: 13.6, payout_implicito: 66, div_liq_ebitda: 0.92, fcf_yield: 16.8, crescimento_receita_5a: 11.4,
    momentum_12_1: 8.6, preco_justo: 46.80, updated_at: '2026-12-12', fundamentais_em: '2026-12-12', tecnicos_em: '2026-12-12'
  };
  for (const r of [prio, petr]) {
    const sc = intel.calculate('BR', r);
    r.score_quant_br = +sc.reduce((a, v, i) => a + v * intel.weights.BR[i].weight / 100, 0).toFixed(2);
  }

  const studies = [intel.diagnostics('BR', prio, Date.now()), intel.diagnostics('BR', petr, Date.now())];
  const comp = api.construirTabelaComparativa('BR', [prio, petr], studies);
  assert.equal(comp.linhas.length, 13, 'Tabela comparativa deve conter os 13 indicadores solicitados');
  assert.equal(comp.linhas.find(x => x.label === 'P/L').vencedor, 'PETR4');
  assert.equal(comp.linhas.find(x => x.label === 'ROE').vencedor, 'PRIO3');

  // Teste sem dados suficientes -> "Sem vantagem conclusiva"
  const semDados = api.construirTabelaComparativa('BR', [{ ticker: 'AAAA3' }, { ticker: 'BBBB3' }], [{}, {}]);
  assert.ok(semDados.linhas.every(x => x.info || x.texto === 'Sem vantagem conclusiva')); // v1696: o preço justo é só informado; a margem é que compara

  // Veredito comparativo (7 critérios + síntese equilibrada)
  const ver = api.construirVereditoComparativo(comp, studies);
  assert.equal(ver.criterios.length, 7);
  assert.match(ver.sintese, /sem necessidade de forçar uma vencedora absoluta/i);

  // Geração completa do PDF comparativo (4 páginas executivas + 2 fichas individuais + valuation + metodologia = 8 páginas sem técnico)
  const res = await api.build('BR', [prio, petr], { comparativo: true });
  assert.equal(res.pages, 8);
  assert.ok(res.blob.size > 100000, 'PDF comparativo com fotos incorporadas deve ter tamanho consistente');
  assert.match(res.name, /^Comparativo-PRIO3-x-PETR4-/);

  // Retrocompatibilidade: build sem opts.comparativo continua com 5 páginas
  const legacy = await api.build('BR', [prio, petr]);
  assert.equal(legacy.pages, 5);
});

test('v1515 PDF Comparativo: integração preservada em pesquisa-pdf.js e analises.js sem novos agentes ou fetch externo', () => {
  assert.match(pesqPdf, /desenharAberturaComparativaNoDoc/);
  assert.match(analises, /data-an-duelo-pdf/);
  assert.match(analises, /comparativo:rows\.length===2/);
  assert.doesNotMatch(relPdf, /fetch\(['"]https:/);
  for (const img of ['petroleo-offshore.jpg', 'petroleo-fpso.jpg', 'bancos.jpg', 'mineracao.jpg', 'tecnologia.jpg', 'energia.jpg', 'varejo.jpg']) {
    assert.ok(fs.existsSync(path.join('assets/setores', img)), 'Falta foto setorial: ' + img);
  }
});

test('v1515 Cards da Carteira: componente reutilizável cobre todas as modalidades, sparkline, justificativa expansível e botões', () => {
  assert.match(html, /carteira-cards-v1515\.js/);
  assert.match(rtq, /DiarioCarteiraCards/);
  assert.match(rtq, /renderResumoCarteiraInteira/);

  // Sparkline com histórico válido vs sem histórico
  const sp = cc.sparklineSvg([10, 11, 10.5, 12, 13.4], true);
  assert.match(sp, /<svg /);
  assert.match(sp, /cc-spark pos/);
  assert.equal(cc.sparklineSvg([10], true), '');

  // Card com justificativa longa expansível e botões originais preservados
  const longWhy = 'Empresa selecionada por apresentar forte geração de caixa livre, ROIC consistentemente acima do custo de capital, disciplina na alocação de capital, baixo endividamento líquido sobre EBITDA e desconto relevante em relação ao preço justo calculado pelo modelo quantitativo.';
  const card = cc.renderCard({
    modalidade: 'mensal',
    ticker: 'PRIO3',
    company: 'PRIO S.A. · Petróleo e Gás',
    subline: '120 ações | R$ 5.022,00',
    price: 'R$ 41,85',
    pctLabel: '+22,93%',
    isPos: true,
    finRes: '+R$ 936,00',
    sparkline: [34, 35.5, 36.2, 38.9, 41.85],
    kpis: [
      { label: 'Qtd ações', value: '120' },
      { label: 'Preço médio', value: 'R$ 34,05' },
      { label: 'P&L aberto', value: '+R$ 936,00', tone: 'pos' }
    ],
    whyText: longWhy,
    actionsHtml: '<button type="button" class="btn s" data-fa-abrir="PRIO3">Ficha</button><button type="button" class="btn s" data-dt815="foco" data-tk="PRIO3">Terminal</button>'
  });
  assert.match(card, /cc-card cc-mod-mensal/);
  assert.match(card, /Por que foi escolhida\?/);
  assert.match(card, /cc-why-details/);
  assert.match(card, /data-fa-abrir="PRIO3"/);
  assert.match(card, /data-dt815="foco"/);

  // Painel Carteira Inteira
  const ov = cc.renderResumoCarteiraInteira({
    patrimonio: 'R$ 250.000,00',
    resultadoAcum: '+14,80%',
    resultadoDia: '+0,62%',
    expBrPct: 70,
    expExtPct: 30,
    classes: [{ nome: 'Ações Brasil', pct: 40, pctTxt: '40%' }],
    posicoes: [{ ticker: 'PRIO3', classe: 'BR', pesoTxt: '8,3%' }]
  });
  assert.match(ov, /Patrimônio total/);
  assert.match(ov, /70% BR · 30% Ext\./);
  assert.match(ov, /PRIO3/);
});

test('v1515 Temas CSS: adaptação automática entre Tema Escuro (verde-petróleo) e Tema Claro sem forçar escuro', () => {
  assert.match(css, /--cc-surface:linear-gradient\(180deg,#072e2d 0%,#042120 100%\)/);
  assert.match(css, /html:root\[data-v427-tema="claro"\][\s\S]*--cc-surface:#ffffff/);
  assert.match(css, /@media \(max-width:640px\)/);
});
