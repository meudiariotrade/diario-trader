const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const T = require('../src/portfolio/teses-monitor.js');

const AGORA = Date.parse('2026-12-10T15:00:00-03:00');
const base = { ano: 2024, roe: 0.2, margem: 0.15, dlpl: 0.4, alavancagem: 1.2, receita: 1000, lucro: 150, dy: 0.05, preco: 30, descontoGraham: -0.2, conversaoCaixa: 1.0 };
const tese = (extra = {}) => ({ id: 'ts-1', tk: 'WEGE3', empresa: 'WEG', motivo: 'Crescimento com retorno alto', invalida: 'ROE abaixo de 12%', revisada: '2026-11-01', gatilhos: [], base, ...extra });

test('v1437 montarTese: exige ativo, motivo e o que invalida; normaliza gatilhos e preserva a revisão', () => {
  assert.throws(() => T.montarTese({ motivo: 'x', invalida: 'y' }, null, AGORA), /ativo/);
  assert.throws(() => T.montarTese({ tk: 'WEGE3', invalida: 'y' }, null, AGORA), /motivo/);
  assert.throws(() => T.montarTese({ tk: 'WEGE3', motivo: 'x' }, null, AGORA), /invalidaria/);
  const t = T.montarTese({ tk: 'wege3.sa', motivo: 'x', gatilhos: [{ m: 'roe', op: '<', v: '12,5', tipo: 'invalida' }, { m: 'xpto', op: '<', v: 1 }, { m: 'dy', v: '' }] }, null, AGORA);
  assert.equal(t.tk, 'WEGE3');
  assert.equal(t.revisada, '2026-12-10');
  assert.deepEqual(t.gatilhos, [{ m: 'roe', op: '<', v: 12.5, tipo: 'invalida' }]);
  const ed = T.montarTese({ motivo: 'novo motivo', invalida: 'z' }, { ...t, revisada: '2026-01-01', status: 'arquivada', base }, AGORA + 1);
  assert.equal(ed.id, t.id);
  assert.equal(ed.revisada, '2026-01-01');
  assert.equal(ed.status, 'arquivada');
  assert.equal(ed.base, base);
  for (const [k] of T.CAMPOS) assert.ok(k in ed, 'campo ' + k);
});

test('v1437 listar: ignora excluídas (marca de sincronização) e arquivadas', () => {
  const m = { a: { id: 'a', tk: 'VALE3', status: 'ativa' }, b: { id: 'b', tk: 'ITUB4', status: 'arquivada' }, c: { id: 'c', tk: 'PETR4', excluida: true, u: 1 } };
  assert.deepEqual(T.listar(m).map((t) => t.tk), ['VALE3']);
  assert.deepEqual(T.listar(m, { arquivadas: true }).map((t) => t.tk), ['ITUB4', 'VALE3']);
  assert.deepEqual(T.listar(null), []);
});

test('v1437 extrair: lê o último exercício do histórico de balanços e calcula dívida/EBITDA', () => {
  const a = T.extrair({ us: false, meta: { nome: 'WEG', gerado_em: '2026-03-01' }, c: { serie: [{ ano: 2024, rec: 900, luc: 100 }, { ano: 2025, rec: 1000, luc: 120, roe: 0.18, margem: 0.12, dlpl: 0.5, dl: 300, ebitda: 200 }], atual: { dy: 0.04, preco: 40 }, descontoMedio: 0.1, qualidade: { conversaoCaixa: 0.95 } } });
  assert.equal(a.ano, 2025);
  assert.equal(a.alavancagem, 1.5);
  assert.equal(a.receitaAnt, 900);
  assert.equal(a.descontoGraham, 0.1);
  assert.match(a.fonte, /CVM/);
  assert.equal(T.extrair({ c: { serie: [] } }), null);
});

test('v1437 avaliar: sem mudança relevante fica ok', () => {
  const r = T.avaliar(tese(), { atual: { ...base }, agora: AGORA });
  assert.equal(r.status, 'ok');
  assert.equal(r.itens.length, 0);
});

test('v1437 avaliar: deterioração de fundamentos, dívida e dividendos pede nova avaliação', () => {
  const r = T.avaliar(tese(), { atual: { ...base, ano: 2025, roe: 0.13, margem: 0.1, alavancagem: 2.5, dy: 0.02 }, agora: AGORA });
  assert.equal(r.status, 'revisar');
  const txt = r.itens.map((i) => i.texto).join(' | ');
  assert.match(txt, /balanço anual de 2025/);
  assert.match(txt, /ROE caiu de 20,0% para 13,0%/);
  assert.match(txt, /Margem líquida caiu/);
  assert.match(txt, /2,5 vezes o EBITDA/);
  assert.match(txt, /Dividendos/);
  const um = T.avaliar(tese(), { atual: { ...base, roe: 0.14 }, agora: AGORA });
  assert.equal(um.status, 'atencao');
});

test('v1437 avaliar: prejuízo e gatilho de invalidação são alertas altos; confirmação só informa', () => {
  const p = T.avaliar(tese(), { atual: { ...base, ano: 2025, lucro: -10 }, agora: AGORA });
  assert.equal(p.status, 'revisar');
  assert.equal(p.itens[0].nivel, 'alto');
  const g = T.avaliar(tese({ gatilhos: [{ m: 'roe', op: '<', v: 18, tipo: 'invalida' }, { m: 'dy', op: '>', v: 4, tipo: 'confirma' }, { m: 'conversaoCaixa', op: '<', v: 50, tipo: 'invalida' }] }), { atual: { ...base, roe: 0.17, conversaoCaixa: null }, agora: AGORA });
  assert.equal(g.status, 'revisar');
  assert.ok(g.itens.some((i) => i.tipo === 'invalida' && /abaixo de 18,0% \(agora 17,0%\)/.test(i.texto)));
  assert.ok(g.itens.some((i) => i.tipo === 'confirma' && i.nivel === 'info'));
  assert.ok(g.itens.some((i) => i.tipo === 'dados' && /Sem dado/.test(i.texto)));
});

test('v1437 avaliar: fato relevante depois da revisão conta; antes dela não', () => {
  const fatos = [
    { categoria: 'Fato Relevante', assunto: 'Aquisição', entrega: '2026-12-08T19:00:00-03:00', link: 'https://www.rad.cvm.gov.br/x' },
    { categoria: 'Fato Relevante', assunto: 'Antigo', entrega: '2026-10-20T19:00:00-03:00' },
    { categoria: 'Comunicado', assunto: 'Agenda', entrega: '2026-12-09T10:00:00-03:00' },
  ];
  const r = T.avaliar(tese(), { atual: { ...base }, fatos, agora: AGORA });
  assert.equal(r.status, 'revisar');
  assert.equal(r.itens.filter((i) => i.tipo === 'evento').length, 2);
  assert.ok(r.itens.some((i) => /Fato relevante em 08\/12\/2026: Aquisição/.test(i.texto) && i.link));
  assert.ok(!r.itens.some((i) => /Antigo/.test(i.texto)));
});

test('v1437 avaliar: revisão vencida, balanço próximo e falta de dados', () => {
  const r = T.avaliar(tese({ revisada: '2026-05-01' }), { atual: { ...base }, balanco: { data: '2026-12-15', dias: 5 }, agora: AGORA });
  assert.equal(r.status, 'atencao');
  assert.ok(r.itens.some((i) => i.tipo === 'prazo' && /223 dias/.test(i.texto)));
  assert.ok(r.itens.some((i) => i.tipo === 'agenda' && /15\/12\/2026 \(em 5 dias\)/.test(i.texto)));
  const e = T.avaliar(tese(), { erro: 'Não consegui os balanços de WEGE3 agora.', agora: AGORA });
  assert.equal(e.status, 'ok');
  assert.equal(e.itens[0].tipo, 'dados');
});

test('v1437 nenhum aviso recomenda compra ou venda', () => {
  const r = T.avaliar(tese({ revisada: '2026-01-01', gatilhos: [{ m: 'roe', op: '<', v: 50, tipo: 'invalida' }] }), { atual: { ...base, ano: 2025, roe: 0.05, margem: 0.01, lucro: -1, receita: 100, alavancagem: 5, dy: 0, conversaoCaixa: 0.2, descontoGraham: 0.5 }, fatos: [{ categoria: 'Fato Relevante', assunto: 'x', entrega: '2026-12-01' }], agora: AGORA });
  for (const i of r.itens) assert.doesNotMatch(i.texto, /\b(compr|vend)/i, i.texto);
  assert.ok(r.itens.length >= 9);
});

test('v1437 Conselho: a tese registrada entra no debate com as mudanças, sem pedir compra ou venda automática', () => {
  const L = T.paraConselho(tese({ vantagens: 'Escala', gatilhos: [{ m: 'alavancagem', op: '>', v: 2, tipo: 'invalida' }] }), { em: AGORA, itens: [{ texto: 'ROE caiu de 20,0% para 13,0%.' }] });
  assert.match(L[0], /WEGE3 \(WEG\), revisada em 01\/11\/2026/);
  assert.ok(L.some((l) => /Vantagens competitivas: Escala/.test(l)));
  assert.ok(L.some((l) => /Dívida líquida \/ EBITDA acima de 2,00x/.test(l)));
  assert.ok(L.some((l) => /ROE caiu/.test(l)));
  const cd = require('../src/shared/conselho-debate-v1363.js');
  globalThis.DiarioTeses = { paraConselhoTk: (tk) => (tk === 'WEGE3' ? L : []) };
  try {
    const p = cd.montarPromptDebate('WEGE3', null, null);
    assert.match(p, /=== MINHA TESE REGISTRADA ===/);
    assert.match(p, /Uma mudança de indicador sozinha não é motivo para comprar ou vender/);
    assert.doesNotMatch(cd.montarPromptDebate('PETR4', null, null), /MINHA TESE/);
  } finally { delete globalThis.DiarioTeses; }
});

test('v1437 regressão: script registrado na página, no cache offline e no Início da carteira', () => {
  const raiz = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(raiz, 'src/index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(raiz, 'src/service-worker.js'), 'utf8');
  const pc = fs.readFileSync(path.join(raiz, 'src/shared/painel-carteira.js'), 'utf8');
  assert.ok(html.indexOf('src/portfolio/teses-monitor.js') > html.indexOf('src/portfolio/risco-carteira.js'));
  assert.ok(html.indexOf('src/portfolio/teses-monitor.js') < html.indexOf('src/shared/painel-carteira.js'));
  assert.match(sw, /"src\/portfolio\/teses-monitor\.js"/);
  assert.match(pc, /DiarioTeses\?\.htmlInicio/);
  assert.equal(T.VERSAO, 'v1437');
});

test('v1442 regressão: o botão da Carteira usa o mesmo atributo que o clique abre', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/portfolio/teses-monitor.js'), 'utf8');
  assert.match(src, /bt\.dataset\.openTs1437 = '1'/);
  assert.match(src, /closest\?\.\('\[data-open-ts1437\],\[data-open-ts1437-ini\]'\)/);
  assert.doesNotMatch(src, /openTs1436|open-ts1436/);
});
