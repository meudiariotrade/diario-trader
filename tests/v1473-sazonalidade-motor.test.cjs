'use strict';
/* v1473 — Motor da sazonalidade: mês parcial fora da estatística, mediana correta, janelas 5/10/15/20/máximo,
 * frequência sem chutar dado ausente, leituras sempre com amostra e sem falar em probabilidade. */
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../src/market/sazonalidade-motor.js');

/* Corpo no formato da rota: meses de 'de' a 'ate', retorno dado por f(ano, mes). */
function corpo(de, ate, f = () => 0.01, extra = {}) {
  const meses = [];
  let [a, m] = de.split('-').map(Number);
  const [A, Mm] = ate.split('-').map(Number);
  while (a < A || (a === A && m <= Mm)) {
    const ym = `${a}-${String(m).padStart(2, '0')}`, v = f(a, m);
    if (v !== undefined) meses.push([ym, v, v === null ? null : v * 1.1, `${ym}-28`, 20]);
    m++; if (m > 12) { m = 1; a++; }
  }
  return { tk: 'TESTE', unidade: '%', meses, lacunas: [], ...extra };
}
const HOJE = '2026-12-11';

test('janela de 10 anos em dez/2026: dezembro com 9 observações e os outros meses com 10', () => {
  const b = corpo('2000-01', '2026-11');
  const t = M.tabela(b, { anos: 10, hoje: HOJE });
  assert.equal(t.linhas[11].n, 9);
  for (let i = 0; i < 11; i++) assert.equal(t.linhas[i].n, 10);
  assert.deepEqual(t.janela, { de: '2017-01', ate: '2026-11', meses: 119, anos: 9.9 });
});

test('o mês de hoje nunca entra, mesmo se vier na lista por engano', () => {
  const b = corpo('2010-01', '2026-12');
  const t = M.tabela(b, { anos: 'max', hoje: HOJE });
  assert.equal(t.linhas[11].n, 16);
  assert.equal(t.linhas[0].n, 17);
});

test('a regra é dinâmica: em março de 2031, a janela de 5 anos vai de jan/2027 a fev/2031', () => {
  const b = corpo('2015-01', '2031-02');
  const t = M.tabela(b, { anos: 5, hoje: '2031-03-02' });
  assert.equal(t.janela.de, '2027-01');
  assert.equal(t.linhas[0].n, 5);
  assert.equal(t.linhas[2].n, 4);
});

test('média, mediana (par e ímpar), frequência e extremos conferidos à mão', () => {
  const r = { 2021: 0.05, 2022: -0.02, 2023: 0.01, 2024: 0.08, 2025: -0.04 };
  const b = corpo('2021-01', '2025-12', (a, m) => (m === 3 ? r[a] : 0.001));
  const l = M.tabela(b, { anos: 'max', hoje: HOJE }).linhas[2];
  assert.equal(l.n, 5);
  assert.ok(Math.abs(l.media - 0.016) < 1e-15);
  assert.equal(l.mediana, 0.01);
  assert.equal(l.nPos, 3); assert.equal(l.nNeg, 2);
  assert.equal(l.pctPos, 60);
  assert.deepEqual(l.melhor, { v: 0.08, ano: 2024 });
  assert.deepEqual(l.pior, { v: -0.04, ano: 2025 });
  const sd = Math.sqrt([0.05, -0.02, 0.01, 0.08, -0.04].reduce((s, x) => s + (x - 0.016) ** 2, 0) / 4);
  assert.ok(Math.abs(l.dp - sd) < 1e-15);
  // número par: mediana = média dos dois do meio
  const e = M.estat([{ v: 4, ano: 1 }, { v: 1, ano: 2 }, { v: 3, ano: 3 }, { v: 2, ano: 4 }]);
  assert.equal(e.mediana, 2.5);
});

test('mês sem dado fica fora do denominador e aparece como ano faltante', () => {
  const b = corpo('2016-01', '2025-12', (a, m) => (m === 4 && (a === 2020 || a === 2021) ? undefined : m === 4 ? (a % 2 ? 0.02 : -0.01) : 0.01));
  const l = M.tabela(b, { anos: 10, hoje: HOJE }).linhas[3];
  assert.equal(l.n, 7);
  assert.deepEqual(l.faltam, [2020, 2021]);
  assert.equal(l.pctPos, (l.nPos / 7) * 100);
});

test('mês com retorno nulo (sem base) não conta como observação', () => {
  const b = corpo('2016-01', '2025-12', (a, m) => (a === 2018 && m === 7 ? null : 0.01));
  assert.equal(M.tabela(b, { anos: 'max', hoje: HOJE }).linhas[6].n, 9);
});

test('variação zero conta como estável, não como alta', () => {
  const b = corpo('2021-01', '2025-12', (a, m) => (m === 1 ? [0, 0.01, -0.01, 0, 0.02][a - 2021] : 0.01));
  const l = M.tabela(b, { anos: 'max', hoje: HOJE }).linhas[0];
  assert.equal(l.nEst, 2); assert.equal(l.pctPos, 40); assert.equal(l.pctNeg, 20); assert.equal(l.pctEst, 40);
});

test('preço e retorno total são séries separadas', () => {
  const b = corpo('2016-01', '2025-12', () => 0.01);
  const p = M.tabela(b, { anos: 'max', serie: 'rp', hoje: HOJE }).linhas[0].media;
  const t = M.tabela(b, { anos: 'max', serie: 'rt', hoje: HOJE }).linhas[0].media;
  assert.ok(Math.abs(p - 0.01) < 1e-15);
  assert.ok(Math.abs(t - 0.011) < 1e-15);
});

test('janela padrão é 20 anos quando a cobertura permite, senão o máximo', () => {
  assert.equal(M.padrao(corpo('2000-01', '2026-11'), 'rp', HOJE), 20);
  assert.equal(M.padrao(corpo('2014-01', '2026-11'), 'rp', HOJE), 'max');
});

test('histórico curto: aviso claro de que a janela pedida não existe inteira', () => {
  const t = M.tabela(corpo('2019-06', '2026-11'), { anos: 20, hoje: HOJE });
  assert.equal(t.insuficiente, true);
  assert.match(t.aviso, /^Só 7,5 anos de histórico/);
  assert.ok(t.linhas.filter((l) => l.pequena).length >= 6);
});

test('mês parcial: preço vivo do app contra o fechamento do mês anterior; com proventos usa a fonte', () => {
  const b = corpo('2016-01', '2026-11');
  b.parcial = { mes: '2026-12', ate: '2026-12-10', rp: 0.05, rt: 0.06, base: { data: '2026-11-30', c: 50, a: 48 } };
  const vivo = M.parcial(b, { hoje: HOJE, vivo: { px: 52, at: '2026-12-11T14:00:00Z', fonte: 'Profit' } });
  assert.ok(Math.abs(vivo.v - 0.04) < 1e-15);
  assert.equal(vivo.fonte, 'Profit');
  assert.equal(M.parcial(b, { hoje: HOJE, serie: 'rt', vivo: { px: 52 } }).v, 0.06);
  // cotação velha (de outro mês) não substitui a da fonte
  assert.equal(M.parcial(b, { hoje: HOJE, vivo: { px: 52, at: '2026-11-28T14:00:00Z' } }).v, 0.05);
  // dia 1º antes do primeiro pregão: base é o último fechamento, só com preço vivo
  const c = corpo('2016-01', '2026-11'); c.ultimo = { data: '2026-11-30', c: 40, a: 40 };
  assert.ok(Math.abs(M.parcial(c, { hoje: '2026-12-01', vivo: { px: 41, at: '2026-12-01T13:30:00Z' } }).v - 0.025) < 1e-15);
  assert.equal(M.parcial(c, { hoje: '2026-12-01' }), null);
});

test('leituras sempre com amostra e sem falar em chance ou probabilidade de alta', () => {
  const b = corpo('2004-01', '2026-11', (a, m) => (m === 11 ? 0.03 : m === 5 ? (a >= 2021 ? -0.02 : 0.02) : m === 9 ? (a % 4 ? -0.01 : 0.08) : 0.002 * ((a % 3) - 1)));
  const L = M.leituras(b, { anos: 20, hoje: HOJE });
  const txt = L.map((x) => x.texto).join('\n');
  assert.match(txt, /Mês mais forte: novembro, média \+3,0% e alta em 20 de 20 anos \(2007–2026\)/);
  assert.match(txt, /Mai perdeu força/);
  assert.match(txt, /Set: média positiva .* Poucos anos fortes puxam a média/);
  assert.doesNotMatch(txt, /chance|probabilidade de (alta|subir)/i);
  assert.match(txt, /não é probabilidade do futuro/);
});

test('contexto estruturado para os outros módulos traz amostra, período e natureza', () => {
  const b = corpo('2004-01', '2026-11', () => 0.01, { tk: 'VALE3', fonte: 'Yahoo', geradoEm: '2026-12-11T10:00:00Z' });
  const c = M.contexto(b, { hoje: HOJE });
  assert.equal(c.janela.anos, 20);
  assert.equal(c.mes.nome, 'dezembro');
  assert.equal(c.mes.n, 19);
  assert.equal(c.natureza, 'evidencia_historica');
  assert.match(M.frase(c), /^Sazonalidade de VALE3 em dezembro \(2007–2026, preço ajustado por eventos\): média \+1,0%.*alta em 19 de 19 anos\. Evidência histórica, não previsão\.$/);
});

test('juros em pontos-base', () => {
  assert.equal(M.fmt(12.4, 'pb'), '+12 pb');
  assert.equal(M.fmt(-0.0234), '−2,3%');
});
