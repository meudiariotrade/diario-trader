// v1699: taxas para teste. O código não tem mais Selic/IPCA fixos de reserva; quem testa preço justo carrega estas.
'use strict';
const D = require('../../src/shared/dados-unicos-v1652.js');
const br = (d) => d.toISOString().slice(0, 10).split('-').reverse().join('/'), hoje = new Date();
D.alimentar({ macroFiscal: { brasil: { selic_meta: { valor: 14.25, data: br(hoje) }, ipca_12m: { valor: 4.8, data: br(new Date(hoje - 30 * 864e5)) } } } });
globalThis.DiarioDados = D;
module.exports = D;
