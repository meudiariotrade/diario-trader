// v1713: o fechamento de 23/12/2026 (quarta) foi ao ar como "terça-feira", sem IPCA-15 nem PIB, e mandou esperar "amanhã" com a B3 fechada.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
require('../src/shared/sessoes-mercado.js'); require('../src/shared/radio-editorial-v1710.js'); const E = globalThis.DiarioRadioEditorial, ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const MS = Date.parse('2026-12-23T21:08:00Z'), AR = 'São dezoito horas e oito minutos em Brasília. O mercado financeiro encerra a sessão desta terça-feira com os índices americanos à vista no último fechamento e o dólar em baixa, enquanto investidores ponderam o recuo das commodities. O índice dólar subiu zero vírgula vinte por cento, indicando que o real teve desempenho superior aos pares emergentes. O petróleo Brent despencou três vírgula quarenta e seis por cento, o que gerou divisão nos ativos do setor com a Petrobras em leve alta e Prio em baixa. Boa noite.';
const S = E.surpresas([{ p: 'BR', t: 'IPCA-15 mensal', atual: '0,67%', proj: '0,66%', hora: '09:00' }, { p: 'US', t: 'PIB tri/tri', atual: '4,3%', proj: '3,9%', hora: '10:30' }]);
test('calendário: quarta, B3 fechada amanhã, próximo pregão na segunda', () => {
  const c = E.calendario(DiarioSessoes.context(MS), MS); assert.equal(c.hoje, 'quarta-feira, vinte e três de dezembro');
  assert.equal(c.aviso, 'Amanhã não tem pregão na B3; o próximo é segunda-feira, vinte e oito de dezembro. Nova York terá sessão reduzida.');
  const n = Date.parse('2026-12-21T21:08:00Z'), f = Date.parse('2026-12-18T21:08:00Z'); assert.equal(E.calendario(DiarioSessoes.context(n), n).aviso, ''); assert.equal(E.calendario(DiarioSessoes.context(f), f).aviso, '');
});
test('revisor pega os erros do boletim que foi ao ar', () => {
  const p = E.revisar(AR, { surpresas: S, agora: MS }).problemas; for (const rx of [/quarta-feira/, /radar macro/, /emergentes/, /etiqueta técnica/, /investidores/]) assert.ok(p.some((x) => rx.test(x)), String(rx) + JSON.stringify(p));
});
test('mesmo sem reescrita, sai com o dia certo, os dados do dia e o aviso, antes da despedida', () => {
  const t = E.completar(E.acertarDia(E.limparFala(E.cortarCausa(AR, '[]')), MS), { surpresas: S, aviso: E.calendario(DiarioSessoes.context(MS), MS).aviso });
  assert.match(t, /desta quarta-feira/); assert.doesNotMatch(t, /terça|o que gerou/); assert.match(t, /IPCA-15 no mês: 0,67%/); assert.match(t, /PIB[^.]*: 4,3%, acima da projeção/); assert.match(t, /Amanhã não tem pregão na B3.*Boa noite\.$/);
  assert.equal(E.completar('O IPCA quinze veio em linha. O próximo pregão é segunda. Boa noite.', { surpresas: S, aviso: 'Amanhã não tem pregão na B3.' }), 'O IPCA quinze veio em linha. O próximo pregão é segunda. Boa noite.');
  assert.equal(E.acertarDia('A próxima reunião é na terça-feira.', MS), 'A próxima reunião é na terça-feira.');
});
test('o aviso e os dados passam no guarda de mercado fechado do app e do Worker', () => {
  require('../src/shared/estado-mercado.js'); const M = DiarioEstadoMercado;
  for (const d of ['2026-12-23T21:08:00Z', '2026-12-24T21:30:00Z', '2026-12-30T22:00:00Z', '2027-02-05T22:00:00Z']) { const ms = Date.parse(d), t = E.completar('O dia terminou. Boa noite.', { surpresas: S, aviso: E.calendario(DiarioSessoes.context(ms), ms).aviso }), g = M.validarTexto(t, { mercados: M.mercadosAbertos(ms).mercados, itens: [] }); assert.ok(g.ok, d + JSON.stringify(g.violacoes)); }
});
test('agenda do fechamento guarda o que saiu hoje', () => {
  const src = ler('src/intelligence/etapa1.js'), pega = (n) => { const i = src.indexOf('function ' + n + '('); let d = 0, ini = false; for (let j = i; ; j++) { if (src[j] === '{') { d++; ini = true; } else if (src[j] === '}' && !--d && ini) return src.slice(i, j + 1); } };
  const c = { w: { DiarioRadioEditorial: E }, COPOM_DECISOES: [], state: { agenda: { eventos: [{ p: 'BR', t: 'IPCA-15 mensal', em: '2026-12-23T12:00:00Z', imp: 2, atual: '0,67%', proj: '0,66%' }, { p: 'US', t: 'Pedidos de auxílio-desemprego', em: '2026-12-24T13:30:00Z', imp: 1 }, { p: 'BR', t: 'Boletim Focus', em: '2026-12-28T11:25:00Z', imp: 1 }] } } };
  vm.runInNewContext(pega('traduzirTituloAgenda') + pega('selecionarAgendaRadio') + ';this.r=selecionarAgendaRadio("fechamento",{b3:{nextDate:"2026-12-28"}},' + MS + ')', c);
  assert.equal(c.r.surpresas.length, 1); assert.equal(c.r.divulgados.length, 1); assert.equal(c.r.proximos.length, 2);
});
test('fechamento de hoje não vai rotulado como anterior', () => assert.match(ler('cloudflare/diario-screeners/aurea-radio-v1406.mjs'), /x\.data===hojeISO\?'PREGÃO DE HOJE JÁ ENCERRADO/));
