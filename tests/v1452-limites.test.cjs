'use strict';
/* v1452 — Fecha as limitações da v1450: fonte real em todos os acontecimentos, páginas de PDFs antigos conferidas no aparelho,
 * comparação com inflação, curva de juros, dívida, crédito e preço (dados públicos) e o bloco "Já aconteceu antes?"
 * no Radar, Quant, Carteira e Mercado. Só módulos nativos do Node: roda também no fluxo da Cloudflare. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ROOT = path.join(__dirname, '..');
const ler = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const CO = require('../src/intelligence/historico-conceitos.js');
const M = require('../src/intelligence/historico-motor.js');
const catMod = () => import('../cloudflare/diario-noticias/historico-v1447.mjs');
const macroMod = () => import('../scripts/atualizar-macro-historica.mjs');

/* ---------- 1. Fontes reais ---------- */
test('catálogo: todos os acontecimentos têm fonte externa verificável, nenhuma é inventada', async () => {
  const { montarCatalogo, payloadHistorico, VERSAO_HISTORICO } = await catMod();
  assert.ok(VERSAO_HISTORICO >= 1452);
  const cat = montarCatalogo();
  assert.ok(cat.length >= 94);
  const sem = cat.filter((e) => e.verificacao !== 'fonte_externa');
  assert.equal(sem.length, 0, 'sem fonte: ' + sem.map((e) => e.id).join(' '));
  for (const e of cat) for (const f of e.fontes) {
    assert.match(f.url, /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}\//i, e.id);
    assert.ok(String(f.nome || '').trim().length >= 2, e.id);
  }
  const pet = cat.find((e) => e.id === 'petrobras_ceo_2021');
  assert.equal(pet.d, '2021-02-22', 'a queda foi no pregão de segunda, 22/02/2021');
  const ame = cat.find((e) => e.id === 'americanas_2023');
  assert.doesNotMatch(ame.resumo || '', /recupera[cç][aã]o judicial/i, 'o resumo fala do que a fonte confirma');
  assert.equal(payloadHistorico().versao, VERSAO_HISTORICO);
});

/* ---------- 2. Páginas de PDFs antigos ---------- */
test('páginas: mesmo PDF devolve as páginas exatas; PDF diferente não grava nada', () => {
  const p1 = 'Capítulo 1 Juros e ciclos. Quando o dinheiro fica caro, empresas alavancadas sentem primeiro o custo da dívida.';
  const p2 = 'Capítulo 2 Câmbio. Exportadoras ganham com o real fraco, mas quem importa insumo perde margem rapidamente.';
  const salvo = p1 + '\n\n' + p2;
  const r = CO.recuperarPaginas(salvo, [p1, p2]);
  assert.equal(r.ok, true); assert.equal(r.modo, 'exato'); assert.deepEqual(r.paginas, [0, p1.length + 2]);
  assert.equal(CO.paginaEm(r.paginas, salvo.indexOf('Exportadoras')), 2);
  /* Outro leitor de PDF muda os espaços entre páginas: ancora pelo começo de cada página. */
  const a = CO.recuperarPaginas(p1 + '\n' + p2, [p1, p2]);
  assert.equal(a.ok, true); assert.equal(a.modo, 'ancora'); assert.equal(a.conferidas, 2);
  assert.equal(CO.paginaEm(a.paginas, (p1 + '\n' + p2).indexOf('Exportadoras')), 2);
  const outro = CO.recuperarPaginas(salvo, [p1, 'Um livro de receitas com bolo de cenoura e cobertura de chocolate amargo.']);
  assert.equal(outro.ok, false); assert.match(outro.motivo, /não confere/); assert.ok(!('paginas' in outro));
  const img = CO.recuperarPaginas(salvo, ['', ' ']);
  assert.equal(img.ok, false);
  const ia = ler('src/ai/cerebro-ia.js');
  assert.match(ia, /data-brain-pages/); assert.match(ia, /Nenhuma página foi gravada/);
  const corpo = ia.slice(ia.indexOf('function recuperarPaginasObra'), ia.indexOf('function recuperarPaginasObra') + 2500);
  assert.doesNotMatch(corpo, /fetch\(|supabase/i, 'o PDF é lido só no aparelho');
});

/* ---------- 3. Macro histórica ---------- */
function serie(de, ate, f) { const out = []; let [a, m] = de.split('-').map(Number); for (;;) { const ym = `${a}-${String(m).padStart(2, '0')}`; if (ym > ate) break; out.push([ym, f(ym)]); m++; if (m > 12) { m = 1; a++; } } return out; }
const MACRO = { versao: 1452, series: {
  ipca12: serie('2000-01', '2026-11', (ym) => (ym < '2016-01' ? 9.5 : 3.5)),
  cpiEua: serie('2000-01', '2026-11', (ym) => (ym < '2021-06' ? 1.8 : 3.1)),
  divBruta: serie('2006-12', '2026-11', (ym) => (ym < '2016-01' ? 58 : 78)),
  credPJ: serie('2007-03', '2026-11', (ym) => (ym < '2016-01' ? 30 + Number(ym.slice(5)) : 25)),
  preCurto: serie('2002-01', '2026-11', () => 14),
  preLongo: serie('2002-01', '2026-11', (ym) => (ym < '2016-01' ? 13 : 13.4)),
  nfci: serie('2000-01', '2026-11', () => -0.5),
  vix: serie('2000-01', '2026-11', (ym) => (ym === '2015-12' ? 30 : 17)),
  ibovUsdMedia5a: serie('2005-01', '2026-11', () => -20),
} };

test('macro: usa só dados de ANTES da data (mês anterior para mercado, dois meses antes para IPCA, dívida e crédito)', () => {
  const m = M.macroNaData(MACRO, '2016-01-20');
  assert.equal(m.vix.mes, '2015-12'); assert.equal(m.vix.valor, 30);
  assert.equal(m.ipca12.mes, '2015-11'); assert.equal(m.ipca12.valor, 9.5, 'o IPCA de janeiro/2016 ainda não tinha saído');
  assert.equal(m.divBruta.mes, '2015-11'); assert.equal(m.divBruta.valor, 58);
  assert.equal(m.inclinacao.valor, -1, 'curva prefixada: longo menos curto no mesmo mês');
  assert.equal(m.credPJ12m.mes, '2015-11');
  const antiga = M.macroNaData(MACRO, '2003-05-10');
  assert.equal(antiga.divBruta, null, 'série de dívida começa depois: sem dado, nada é estimado');
  assert.equal(M.macroNaData({ series: { vix: [['2010-01', 20]] } }, '2016-01-01').vix, null, 'dado velho demais não vale como "na época"');
});

test('macro: comparação ganha inflação, curva, dívida, crédito, liquidez e preço, com limitações claras', () => {
  const ev = { id: 'x', d: '2016-01-20', tipo: 'juros', ativos: ['PETR4'] };
  const hoje = M.macroNaData(MACRO, '2026-12-11'), epoca = M.macroNaData(MACRO, ev.d);
  const c = M.compararCenarios(null, null, { evento: ev, contexto: { causa: 'monetaria' }, macro: { hoje, epoca } });
  const nomes = c.dimensoes.map((d) => d.nome).join(' | ');
  for (const k of ['Inflação no Brasil', 'Inflação nos EUA', 'Curva', 'Dívida', 'Crédito', 'Liquidez', 'VIX', 'Ibovespa em dólar']) assert.ok(new RegExp(k, 'i').test(nomes), k + ' em ' + nomes);
  assert.ok(c.importantes.some((t) => /Inflação no Brasil.*hoje baixa.*época alta/.test(t)), 'diferença de duas faixas vira diferença importante');
  assert.ok(c.limitacoes.some((t) => /P\/L histórico/.test(t)), 'valuation: diz que não é P/L');
  assert.ok(c.limitacoes.some((t) => /Banco Central, Tesouro Nacional, FRED e Yahoo/.test(t)), 'fontes citadas');
  assert.match(c.conclusao, /não a chance de o resultado se repetir/);
  const velho = M.compararCenarios(null, null, { evento: { ...ev, d: '2001-09-11' }, contexto: { causa: 'monetaria' }, macro: { hoje, epoca: M.macroNaData(MACRO, '2001-09-11') } });
  assert.ok(velho.limitacoes.some((t) => /Dívida.*sem dado da época \(a série do Banco Central começa em dezembro de 2006\)/.test(t)));
  assert.ok(!velho.dimensoes.some((d) => /Dívida/.test(d.nome) && d.status !== 'sem_dado'));
});

test('macro: funções do coletor público (GitHub Actions) convertem sem inventar valor', async () => {
  const X = await macroMod();
  assert.ok(X.VERSAO >= 1452);
  assert.deepEqual(X.sgsMensal([{ data: '01/01/2016', valor: '10,71' }, { data: '01/02/2016', valor: 'x' }]), [['2016-01', 10.71]]);
  const csv = 'Tipo Titulo;Data Vencimento;Data Base;Taxa Compra Manha;Taxa Venda Manha\n' +
    'Tesouro Prefixado;01/01/2017;29/01/2016;14,50;14,60\nTesouro Prefixado;01/01/2021;29/01/2016;0;15,10\nTesouro IPCA+;15/05/2035;29/01/2016;7,00;7,10\n';
  const cv = X.curvaPrefixada(csv);
  assert.deepEqual(cv.preCurto, [['2016-01', 14.5]]); assert.deepEqual(cv.preLongo, [['2016-01', 15.1]]);
  assert.match(X.curvaPrefixada('a;b\n1;2').erro, /colunas/);
  const v = X.variacao12m([['2015-01', 100], ['2016-01', 110]]);
  assert.deepEqual(v, [['2016-01', 10]]);
  assert.ok(Object.values(X.FONTES).every((f) => /Banco Central|Tesouro Nacional|FRED|Yahoo/.test(f)), 'toda série cita a fonte pública');
  const wf = ler('.github/workflows/macro-fiscal-dados.yml');
  assert.match(wf, /atualizar-macro-historica\.mjs/); assert.match(wf, /dados-publicos\/macro-historica\.json/);
  const src = ler('scripts/atualizar-macro-historica.mjs');
  assert.doesNotMatch(src, /supabase\.co|SUPABASE_|createClient/, 'nada no Supabase');
  const dd = ler('src/intelligence/historico-dados.js');
  assert.match(dd, /raw\.githubusercontent\.com\/meudiariotrade\/diario-trader\/main\/dados-publicos\/macro-historica\.json/);
  assert.doesNotMatch(dd, /setInterval/, 'sem consulta contínua');
});

/* ---------- 4. Bloco "Já aconteceu antes?" ---------- */
function carregarCentralUI(extra) {
  const ctx = { console, Date, Promise, ...extra };
  ctx.window = ctx;
  vm.runInNewContext(ler('src/intelligence/central-ui.js'), ctx);
  return ctx.DiarioCentralUI;
}
const PREC = { PETR4: { titulo: 'Precedente histórico: Petrobras troca de CEO', resumo: 'PETR4 caiu 21% no 1º pregão e voltou em 9 meses.', em: '2026-12-01T12:00:00Z', comparabilidade: 'Comparabilidade histórica média (Troca de CEO)' } };

test('precedentes: bloco mostra o registro da Máquina do Tempo e convida a investigar quem ainda não tem', () => {
  const UI = carregarCentralUI({ DiarioCentralModulos: { precedente: (tk) => PREC[tk] || null } });
  const h = UI.htmlPrecedentes(['petr4', 'VALE3', 'PETR4'], { modulo: 'carteira', titulo: 'Já aconteceu antes? (sua carteira)' });
  assert.match(h, /data-ct-prec="carteira"/);
  assert.match(h, /data-hist-abrir="PETR4"/); assert.match(h, /caiu 21%/); assert.match(h, /Comparabilidade com hoje/);
  assert.match(h, /Investigar VALE3 na Máquina do Tempo/);
  assert.match(h, /Evidência histórica, não previsão/);
  assert.equal((h.match(/data-hist-abrir="PETR4"/g) || []).length, 1, 'ativo repetido não duplica');
  const vazio = UI.htmlPrecedentes(['ITUB4'], { modulo: 'quant', vazio: 'Nenhum ativo investigado.' });
  assert.match(vazio, /Nenhum ativo investigado/); assert.match(vazio, /Investigar ITUB4/);
  assert.equal(UI.htmlPrecedentes([], { modulo: 'radar' }), '', 'sem ativo, sem bloco');
  assert.doesNotMatch(UI.htmlPrecedentes(['<img src=x>'], {}), /<img/, 'escapa o texto');
});

test('precedentes do Mercado: lê só as investigações deste aparelho, uma vez, e reabre a mesma pergunta', async () => {
  let leituras = 0;
  const UI = carregarCentralUI({ DiarioHistoricoDados: { investigacoes: async () => { leituras++; return [{ pergunta: 'Alta de juros: já aconteceu antes?', alvo: 'IBOV', em: '2026-12-10T15:00:00Z', eventos: [{ id: 'copom_2015', titulo: 'Copom 14,25%' }], cenario: { leitura: 'média' } }]; } } });
  const el = { isConnected: true, innerHTML: '' };
  const n = await UI.pintarPrecedentesMercado(el);
  assert.equal(n, 1); assert.equal(leituras, 1);
  assert.match(el.innerHTML, /data-ct-prec="mercado"/);
  assert.match(el.innerHTML, /data-hist-perg="Alta de juros: já aconteceu antes\?"/);
  assert.match(el.innerHTML, /Copom 14,25%/); assert.match(el.innerHTML, /data-hist-geral="1"/);
  const vazio = { isConnected: true, innerHTML: '' };
  const UI2 = carregarCentralUI({ DiarioHistoricoDados: { investigacoes: async () => [] } });
  assert.equal(await UI2.pintarPrecedentesMercado(vazio), 0);
  assert.match(vazio.innerHTML, /Nenhuma investigação guardada neste aparelho/);
});

test('precedentes: Radar, Quant, Carteira e Mercado têm o próprio bloco, sem repetir ativos entre Carteira e Radar', () => {
  const pc = ler('src/shared/painel-carteira.js');
  assert.match(pc, /modulo:'carteira'/); assert.match(pc, /htmlInicio\?\.\(\{excluir:/);
  const rd = ler('src/portfolio/radar-eventos.js');
  assert.match(rd, /modulo: 'radar'/); assert.match(rd, /fora\.has\(tk\)/);
  const ql = ler('src/shared/quant-lab-v1363.js');
  assert.match(ql, /modulo: 'quant'/); assert.match(ql, /\$\{precQuant\}/);
  for (const f of ['src/domains/layers/02-carteira-e-terminal.js', 'src/app-layers.js']) {
    const s = ler(f);
    assert.match(s, /data-ct-prec-mercado/, f); assert.match(s, /DiarioCentralUI\.pintarPrecedentesMercado/, f);
  }
  for (const f of ['src/intelligence/central-ui.js', 'src/shared/painel-carteira.js', 'src/portfolio/radar-eventos.js']) assert.doesNotMatch(ler(f), /setInterval|supabase\.co|createClient/, f);
});

test('versão: release acima da v1450 e scripts no service worker', () => {
  const v = JSON.parse(ler('release.config.json')).version;
  assert.ok(v >= 1452);
  assert.match(ler('version.js'), new RegExp('"version":' + v));
  assert.match(ler('sw.js'), new RegExp('APP_VERSION="' + v + '"'));
  assert.ok(ler('src/service-worker.js').includes('"src/intelligence/central-ui.js"'));
});
