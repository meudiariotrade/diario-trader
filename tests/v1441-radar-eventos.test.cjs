const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
require('../src/shared/agenda-ativos.js');
const RC = require('../src/portfolio/risco-carteira.js');
const R = require('../src/portfolio/radar-eventos.js');
const A = globalThis.DiarioAgendaAtivos;

const AGORA = Date.now();
const iso = (dias, h = 0) => new Date(AGORA + dias * 864e5 + h * 3600e3).toISOString();
const dataSP = (dias) => new Date(AGORA + dias * 864e5 - 3 * 3600e3).toISOString().slice(0, 10);
const ativos = {
  PETR4: { tk: 'PETR4', peso: 30, carteira: true, tese: true },
  ITUB4: { tk: 'ITUB4', peso: 20, carteira: true, tese: false },
  AAPL: { tk: 'AAPL', peso: 5, carteira: true, tese: false },
  WEGE3: { tk: 'WEGE3', peso: 0, carteira: false, tese: true },
};
function agenda(evs) { mem.set('diario-agenda', JSON.stringify({ v: { 0: { eventos: evs } } })); A.limpar(); }
const cvm = {
  em: AGORA - 3600e3,
  j: {
    consultadoEm: iso(0, -1),
    itens: [
      { raiz: 'PETR', categoria: 'Fato Relevante', assunto: 'Aprovação de pagamento de dividendos e JCP', entrega: iso(-1), link: 'https://www.rad.cvm.gov.br/doc1' },
      { raiz: 'ITUB', categoria: 'Comunicado ao Mercado', assunto: 'Aquisição de participação na empresa X', entrega: iso(-2), link: 'javascript:alert(1)' },
      { raiz: 'VALE', categoria: 'Fato Relevante', assunto: 'Produção do trimestre', entrega: iso(-1), link: 'https://www.rad.cvm.gov.br/doc3' },
      { raiz: 'PETR', categoria: 'Comunicado ao Mercado', assunto: 'Antigo', entrega: iso(-20), link: 'https://www.rad.cvm.gov.br/doc4' },
    ],
  },
};
const noticias = [
  { id: 'n1', titulo: 'Petrobras revisa guidance de produção para 2027', tema: 'acoes', prioridade: 'normal', ultimaAtualizacao: iso(0, -5), quantidadeFontes: 2, fontes: [{ nome: 'Valor', url: 'https://valor.example/a' }, { nome: 'InfoMoney', url: 'https://infomoney.example/b' }], relacoes: { diretos: ['PETR4'], hipoteses: [] } },
  { id: 'n2', titulo: 'Brent sobe com tensão no Oriente Médio', tema: 'petroleo', prioridade: 'normal', ultimaAtualizacao: iso(0, -3), quantidadeFontes: 1, fontes: [{ nome: 'Reuters', url: 'https://r.example' }], relacoes: { diretos: [], hipoteses: ['PETR4'] } },
  { id: 'n3', titulo: 'Copom mantém Selic e sinaliza cautela', tema: 'politica_economica', prioridade: 'alta', ultimaAtualizacao: iso(0, -2), quantidadeFontes: 1, fontes: [{ nome: 'G1', url: 'https://g1.example' }], relacoes: { diretos: [], hipoteses: ['WIN', 'ITUB4'] } },
  { id: 'n4', titulo: 'Velha notícia da Petrobras', tema: 'acoes', prioridade: 'alta', ultimaAtualizacao: iso(-5), quantidadeFontes: 3, fontes: [], relacoes: { diretos: ['PETR4'], hipoteses: [] } },
];

test('v1441 classifica o texto do evento no tipo certo', () => {
  assert.equal(R.classificar('Aprovação de pagamento de dividendos e JCP'), 'provento');
  assert.equal(R.classificar('Aquisição de participação na empresa X'), 'fusao');
  assert.equal(R.classificar('Companhia revisa guidance de 2027'), 'guidance');
  assert.equal(R.classificar('ANEEL aprova reajuste tarifário'), 'regulacao');
  assert.equal(R.classificar('Divulgação do resultado do 3T26'), 'resultado');
  assert.equal(R.classificar('Eleição de membro do conselho'), null);
});

test('v1441 radar junta CVM, balanço, agenda e notícias ligados aos ativos, com fonte e confiabilidade', () => {
  globalThis.DiarioConsensoBtc = { consenso: { PETR4: { proxBalanco: dataSP(3) }, ITUB4: { proxBalanco: dataSP(40) } } };
  agenda([
    { p: 'BR', em: iso(2), imp: 1, t: 'Decisão de juros do Copom' },
    { p: 'US', em: iso(1), imp: 1, t: 'Payroll (Nonfarm Payrolls)' },
    { p: 'US', em: iso(1), imp: 1, t: 'Taxa de desemprego' },
    { p: 'US', em: iso(4), imp: 0, t: 'EIA estoques de petróleo bruto' },
    { p: 'US', em: iso(5), imp: 0, t: 'MBA mortgage applications' },
    { p: 'BR', em: iso(30), imp: 1, t: 'IPCA' },
  ]);
  try {
    const r = R.coletar({ agora: AGORA, ativos, cvm, noticias });
    const por = (f) => r.itens.filter(f);
    const cv = por((i) => i.origem === 'cvm');
    assert.equal(cv.length, 2, 'só as raízes acompanhadas e só os últimos 7 dias');
    const div = cv.find((i) => i.ativos[0].tk === 'PETR4');
    assert.equal(div.tipo, 'provento');
    assert.equal(div.conf, 'oficial');
    assert.equal(div.link, 'https://www.rad.cvm.gov.br/doc1');
    assert.equal(div.impacto, 3, 'fato relevante pesa como alto');
    const aq = cv.find((i) => i.ativos[0].tk === 'ITUB4');
    assert.equal(aq.tipo, 'fusao');
    assert.equal(aq.link, null, 'link fora de https não passa');

    const bal = por((i) => i.origem === 'balanco');
    assert.equal(bal.length, 1, 'balanço fora do horizonte de 14 dias fica de fora');
    assert.equal(bal[0].conf, 'previsao');
    assert.match(bal[0].nota, /pode confirmar outra/);

    const ag = por((i) => i.origem === 'agenda');
    const copom = ag.find((i) => /Copom/.test(i.titulo));
    assert.equal(copom.tipo, 'juros');
    assert.deepEqual(copom.ativos.map((a) => a.tk).sort(), ['ITUB4', 'PETR4', 'WEGE3']);
    assert.ok(copom.ativos.every((a) => a.ligacao === 'tema'));
    const payroll = ag.find((i) => /Payroll/.test(i.titulo));
    assert.match(payroll.titulo, /Taxa de desemprego/, 'números do mesmo minuto viram um item');
    assert.deepEqual(payroll.ativos.map((a) => a.tk), ['AAPL']);
    assert.ok(ag.some((i) => /petróleo/.test(i.titulo) && i.ativos[0].tk === 'PETR4'));
    assert.ok(!ag.some((i) => /mortgage|IPCA/.test(i.titulo)), 'rotina e evento fora do horizonte ficam fora');

    const nt = por((i) => i.origem === 'noticia');
    const guid = nt.find((i) => i.tipo === 'guidance');
    assert.equal(guid.conf, 'imprensa2');
    assert.equal(guid.fonte, 'Valor, InfoMoney');
    assert.ok(!nt.some((i) => /Brent/.test(i.titulo)), 'hipótese só entra quando a notícia é de alta prioridade');
    const sel = nt.find((i) => /Selic/.test(i.titulo));
    assert.equal(sel.tipo, 'juros');
    assert.equal(sel.conf, 'hipotese');
    assert.ok(!nt.some((i) => /Velha/.test(i.titulo)), 'notícia com mais de 3 dias fica de fora');

    for (let i = 1; i < r.itens.length; i++) assert.ok(r.itens[i - 1].score >= r.itens[i].score, 'ordenado por prioridade');
    assert.equal(r.itens[0].nivel, 'alta');
    assert.ok(r.itens.every((i) => i.fonte && i.confNome && i.quando), 'todo item tem fonte, confiabilidade e data');
    assert.equal(r.fontes.find((f) => /CVM/.test(f.nome)).em, cvm.j.consultadoEm);
    assert.ok(r.limites.some((l) => /Data-com/.test(l)));
  } finally { delete globalThis.DiarioConsensoBtc; }
});

test('v1441 prioridade: oficial e de alto impacto vem antes de notícia de uma fonte; tese e peso desempatam', () => {
  const base = { tipo: 'resultado', quando: iso(1), impacto: 3, conf: 'oficial', ativos: [{ tk: 'PETR4', ligacao: 'direta' }] };
  const a = R.pontuar(base, ativos, AGORA);
  const b = R.pontuar({ ...base, conf: 'imprensa', impacto: 1 }, ativos, AGORA);
  const c = R.pontuar({ ...base, ativos: [{ tk: 'AAPL', ligacao: 'direta' }] }, ativos, AGORA);
  assert.ok(a.score > b.score);
  assert.ok(a.score > c.score, 'tese e peso maior sobem a prioridade');
  assert.equal(a.nivel, 'alta');
  assert.equal(b.nivel, 'baixa');
  assert.equal(R.pontuar({ ...base, conf: 'imprensa' }, ativos, AGORA).nivel, 'media', 'impacto alto com fonte fraca não vira alta prioridade');
});

test('v1441 sem dados no aparelho: não inventa eventos e diz o estado de cada fonte', () => {
  agenda([]);
  const r = R.coletar({ agora: AGORA, ativos, cvm: null, noticias: null });
  assert.equal(r.itens.length, 0);
  assert.deepEqual(r.fontes.map((f) => f.estado), ['sem dados', 'sem dados', 'sem dados', 'sem dados']);
  assert.equal(R.coletar({ agora: AGORA, ativos: {} }).vazio, true);
});

test('v1441 acompanhados vem do motor de risco e do Monitor de Teses; doAtivo e resumo leem o mesmo contrato', () => {
  globalThis.DiarioRiscoCarteira = { posAtual: () => [{ tk: 'PETR4', cl: 'acao', mk: 'BR', v: 7000, setor: 'Petróleo' }, { tk: 'ITUB4', cl: 'acao', mk: 'BR', v: 3000, setor: 'Bancos' }], exposicao: RC.exposicao };
  globalThis.DiarioTeses = { ativas: () => [{ tk: 'wege3', empresa: 'WEG' }, { tk: 'PETR4' }] };
  agenda([{ p: 'BR', em: iso(2), imp: 1, t: 'Decisão de juros do Copom' }]);
  try {
    const m = R.acompanhados();
    assert.equal(m.PETR4.peso, 70);
    assert.equal(m.PETR4.tese, true);
    assert.equal(m.WEGE3.carteira, false);
    assert.equal(m.WEGE3.empresa, 'WEG');
    assert.equal(R.doAtivo('ITUB4', { agora: AGORA, cvm, noticias: [] }).length, 2);
    const s = R.resumo({ agora: AGORA, cvm, noticias: [] });
    assert.ok(s.total >= 3 && s.alta >= 1);
    assert.ok(s.proximos.every((x) => Array.isArray(x.ativos) && x.conf));
  } finally { delete globalThis.DiarioRiscoCarteira; delete globalThis.DiarioTeses; }
});

test('v1441 regressão: radar carregado no app, no cache offline, no Início, no cartão da tese e avisado pela CVM', () => {
  const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  assert.match(ler('src/index.html'), /teses-monitor\.js\?v=__APP_VERSION__"><\/script>\n<script defer src="src\/portfolio\/radar-eventos\.js/);
  assert.match(ler('src/service-worker.js'), /"src\/portfolio\/radar-eventos\.js"/);
  assert.match(ler('src/shared/painel-carteira.js'), /DiarioRadarEventos\?\.htmlInicio/);
  assert.match(ler('src/portfolio/teses-monitor.js'), /DiarioRadarEventos\?\.htmlAtivo\?\.\(t\.tk\)/);
  assert.match(ler('src/shared/cvm-carteira-v1308.js'), /diario:cvm/);
  const src = ler('src/portfolio/radar-eventos.js');
  assert.doesNotMatch(src, /\bfetch\(|setInterval|setTimeout|createClient|XMLHttpRequest/, 'radar não busca nada nem cria timers');
});
