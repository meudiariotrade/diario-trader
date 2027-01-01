'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
globalThis.DiarioFiscalStop = require('../src/operations/fiscal-stop-v1741.js');
const M = require('../src/shared/meus-trades-v1838.js'), HOJE = '2027-01-15', ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const T = (i, h, pl, x = {}) => { const d = `2026-11-${String((i % 28) + 1).padStart(2, '0')}`; return { dt: `${d}T${h}:10`, dtx: `${d}T${h}:30`, d, at: 'WIN', ativo: 'WINZ26', tipo: 'D', side: 'C', setup: 'A', err: '', pl, reg: { d, at: 'WIN', pl, risco: 100, custos: 0, temStop: true, sv: null }, ...x }; };
const fontes = (L, R) => ({ hoje: HOJE, trades: () => L, fiscal: () => L, risco: () => ({ cap: 10000, pct: 2, risco: 200, lim: 600, perda: 0, aberto: 0, semStop: 0, ntr: 0, nd: 3, motivos: [], pausaMin: 0, noticia: null, agendaOk: true, ...R }) });

test('só entra no que é dos trades dele ou é checagem de risco', () => {
  const sim = { 'Em que horário eu mais perco?': 'hora', 'Quanto me custou tirar o stop este mês?': 'stop', 'Qual setup meu dá dinheiro?': 'setup', 'Qual meu pior dia da semana?': 'dia', 'quanto ganhei com PETR4 em outubro?': 'geral', 'Eu perdi dinheiro em dezembro?': 'geral', 'Entro logo depois do stop, quanto isso me custa?': 'seguida' };
  for (const [q, t] of Object.entries(sim)) assert.equal(M.interpretar(q, HOJE)?.tema, t, q);
  for (const q of ['posso comprar PETR4?', 'posso comprar PETR4 a 38,20?', 'posso vender 100 ações de PETR4?', 'Qual o stop ideal para VALE3?', 'O dólar vai subir hoje?', 'Minha carteira está boa?', 'Quero comprar ações de dividendos, qual o risco?', 'Analise meu último trade [WIN compra]', '@livermore o que acha do meu stop?', 'Qual o melhor horário para operar WIN?', 'Como interpretar a agenda econômica de hoje?'])
    assert.equal(M.interpretar(q, HOJE), null, q);
});
test('lê preço, stop, pontos e quantidade como se escreve no Brasil', () => {
  const p = (q) => { const { at, lado, entrada, stop, pontos, qtd, alvo } = M.plano(q); return [at, lado, entrada, stop, pontos, qtd, alvo]; };
  assert.deepEqual(p('vou comprar WIN a 130.500, stop 130.300, 2 contratos'), ['WIN', 'C', 130500, 130300, null, 2, null]);
  assert.deepEqual(p('Vou vender 3 contratos de WDOG27 em 5.432,5 com stop de 8 pontos'), ['WDO', 'V', 5432.5, null, 8, 3, null]);
  assert.deepEqual(p('PETR4 entrada 38,20 stop 37.50 alvo 40 200 ações cabe no meu plano?'), ['PETR4', null, 38.2, 37.5, null, 200, 40]);
});
test('período: mês, mês passado em janeiro e mês pelo nome', () => {
  assert.deepEqual(M.periodo('este mes', HOJE), { de: '2027-01-01', ate: HOJE, nome: 'neste mês' });
  assert.deepEqual(M.periodo('mes passado', HOJE), { de: '2026-12-01', ate: '2026-12-31', nome: 'no mês passado' });
  assert.equal(M.periodo('em outubro', HOJE).de, '2026-10-01');
});
test('horário: aponta o pior, soma certo e avisa amostra pequena', () => {
  const L = [...[50, -30, 40].map((v, i) => T(i, '10', v)), ...[-80, -20].map((v, i) => T(i + 5, '15', v))], r = M.responder('Em que horário eu mais perco?', fontes(L));
  assert.match(r.resposta_direta, /mais perde das 15h às 16h: -R\$\s100,00 em 2 operações, acerto de 0%/); assert.match(r.resumo, /Amostra pequena/); assert.equal(r.confianca, 'baixa');
  const G = Array.from({ length: 30 }, (_, i) => T(i, '15', i % 5 ? -50 : 20)), f = M.responder('Em que horário eu mais perco?', fontes(G.concat(L.slice(0, 3))));
  assert.equal(f.confianca, 'alta'); assert.doesNotMatch(f.resumo, /pequena/);
});
test('resultado que varia demais não vira conclusão, mesmo com amostra', () => {
  const L = Array.from({ length: 24 }, (_, i) => T(i, '11', i % 2 ? 300 : -310)); const r = M.responder('Qual o resultado dos meus trades?', fontes(L));
  assert.match(r.resumo, /método de sorte/); assert.notEqual(r.confianca, 'alta');
});
test('stop: mesma conta do Fiscal do stop', () => {
  const L = [T(1, '10', -250), T(2, '10', 80)], r = M.responder('Quanto me custou tirar o stop?', fontes(L));
  assert.match(r.resposta_direta, /custou R\$\s150,00/);
});
test('sem operação no período, diz isso e não inventa', () => assert.match(M.responder('Quanto ganhei este mês com meus trades?', fontes([T(1, '10', 5)])).resposta_direta, /Não há operação encerrada neste mês/));
test('risco: dentro, fora pelo tamanho e quantos cabem', () => {
  const q = (n) => `vou comprar WIN a 130.500, stop 130.300, ${n} contratos`;
  assert.equal(M.responder(q(2), fontes([])).resposta_direta, 'Dentro do seu plano.'); // 200 pts × 0,20 × 2 = 80
  const r = M.responder(q(6), fontes([])); assert.equal(r.resposta_direta, 'Fora do seu plano.'); assert.match(r.o_que_observar.join(' '), /cabem 5 contratos/);
  const d = M.responder(q(5), fontes([], { perda: 500 })); assert.equal(d.resposta_direta, 'Fora do seu plano.'); assert.match(d.o_que_observar.join(' '), /cabem 2 contratos/);
});
test('risco: trava do dia, notícia, pausa, stop do lado errado e falta de dado', () => {
  const q = 'vou comprar WIN a 130.500, stop 130.300, 1 contrato', fora = (R) => M.responder(q, fontes([], R));
  for (const R of [{ motivos: ['2 stops seguidos'] }, { noticia: { t: 'EUA: Payroll', min: 12 } }, { pausaMin: 9 }, { semStop: 1 }]) assert.equal(fora(R).resposta_direta, 'Fora do seu plano.', JSON.stringify(R));
  assert.match(M.responder('vou comprar WIN a 130.500, stop 130.900, 1 contrato', fontes([])).resumo, /lado errado/);
  assert.match(M.responder('vou comprar WIN com stop de 200 pontos', fontes([])).resposta_direta, /falta quantos contratos/);
  assert.match(M.responder('Posso operar agora?', fontes([])).resposta_direta, /liberado/);
  assert.doesNotMatch(M.responder(q, fontes([], { risco: 0, lim: 0 })).resposta_direta, /Dentro/);
});
test('nada sai do aparelho: módulo sem rede e resposta marcada como privada, antes de qualquer chamada', () => {
  assert.doesNotMatch(ler('src/shared/meus-trades-v1838.js'), /fetch\(|anxCall|localStorage/);
  const c = ler('src/domains/core/07-conta-e-integracoes.js'), i = c.indexOf('async function ecoPergunta'), b = c.slice(i, i + 1100);
  assert.match(b, /aureaMeusTradesV1838/); assert.match(b, /privado:true/); assert.match(b, /ecoPaint\(\);return;/);
  assert.match(ler('src/service-worker.js'), /meus-trades-v1838\.js/); assert.match(ler('src/index.html'), /meus-trades-v1838\.js/);
});
test('as pontes do chat (triagem, história e ciclo) deixam a pergunta passar', () => {
  for (const f of ['src/shared/aurea-investigacao-v1407.js', 'src/intelligence/historico-ui.js', 'src/intelligence/ciclo-economico.js']) assert.match(ler(f), /DiarioMeusTrades\?\.interpretar/, f);
});
