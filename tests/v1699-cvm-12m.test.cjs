// v1699: 12 meses da CVM = exercício fechado + acumulado − mesmo período do ano anterior, com datas que se encaixam.
const test = require('node:test'), assert = require('node:assert/strict');
const C = require('../scripts/cvm-12m.cjs'), B = require('../scripts/fichas-completas-br.cjs');
const cab = 'CNPJ_CIA;DT_REFER;VERSAO;ORDEM_EXERC;DT_INI_EXERC;DT_FIM_EXERC;CD_CONTA;DS_CONTA;VL_CONTA;ESCALA_MOEDA\n', L = (...x) => ['11.111.111/0001-11', ...x, 'MIL'].join(';');
const docs = new Map([['11111111000111', { ref: '2026-09-30', versao: 2, arquivo: 'i' }]]);
test('usa a versão reapresentada, o acumulado e o lucro do controlador', () => {
  const t = cab + [L('2026-09-30', 1, 'ÚLTIMO', '2026-01-01', '2026-09-30', '3.11', 'Lucro', 999), L('2026-09-30', 2, 'ÚLTIMO', '2026-07-01', '2026-09-30', '3.11', 'Lucro', 30), L('2026-09-30', 2, 'ÚLTIMO', '2026-01-01', '2026-09-30', '3.11', 'Lucro', 90), L('2026-09-30', 2, 'ÚLTIMO', '2026-01-01', '2026-09-30', '3.11.01', 'Atribuído a Sócios da Empresa Controladora', 80), L('2026-09-30', 2, 'ÚLTIMO', '2026-01-01', '2026-09-30', '3.11.02', 'Atribuído a Sócios Não Controladores', 10), L('2026-09-30', 2, 'PENÚLTIMO', '2025-01-01', '2025-09-30', '3.11', 'Lucro', 60), L('2026-09-30', 2, 'PENÚLTIMO', '2025-01-01', '2025-09-30', '3.11.01', 'Atribuído a Sócios da Empresa Controladora', 0)].join('\n');
  const s = new Map(); C.fluxos(t, docs, 'i', 'con', C.contaDre, s); const e = C.fecha(s.get('11111111000111')); assert.equal(e.atual.luc, 90000); assert.equal(e.atual.lucc, 80000); assert.equal(e.anterior.lucc, undefined, 'abertura zerada não vale');
  const dfp = { atual: { ini: '2025-01-01', fim: '2025-12-31', luc: 100000 } }; assert.equal(C.dozeMeses(e, dfp, 'luc'), 130000);
  assert.equal(C.dozeMeses(e, { atual: { ini: '2024-01-01', fim: '2024-12-31', luc: 1 } }, 'luc'), null, 'exercício que não encosta no ITR'); assert.equal(C.dozeMeses(e, dfp, 'ebit'), null);
});
test('exercício de safra e balanço anual mais novo', () => { const i = { atual: { ini: '2026-04-01', fim: '2026-09-30', rec: 50 }, anterior: { ini: '2025-04-01', fim: '2025-09-30', rec: 40 } }; assert.equal(C.dozeMeses(i, { atual: { ini: '2025-04-01', fim: '2026-03-31', rec: 100 } }, 'rec'), 110); assert.equal(C.dozeMeses(i, { atual: { ini: '2026-01-01', fim: '2026-12-31', rec: 7 } }, 'rec'), 7); });
test('CNPJ da B3 sem os zeros da frente é completado', () => { assert.equal(B.cnpjB3('191'), '00000000000191'); assert.equal(B.cnpjB3('33000167000101'), '33000167000101'); });
