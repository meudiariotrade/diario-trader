'use strict';
/* Gráficos do curso Mercado e futuros. Os reais são calculados do arquivo de pregões da B3; o resto é exemplo. */
const A = require('../../dados-publicos/curso-casos-b3.json').ativos;
const ATE = '20261218', ACOES = ['PETR4', 'VALE3', 'ITUB4', 'GGBR4', 'WEGE3'], TODOS = ['BOVA11', ...ACOES];
const pregoes = (k, de = '20250101') => A[k].map((x, i) => ({ d: x[0], o: x[1], h: x[2], l: x[3], c: x[4], v: x[5], p: i ? A[k][i - 1][4] : null })).filter((x) => x.d >= de && x.d <= ATE && x.p);
const media = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const r = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n;
const ret = (k) => pregoes(k).map((x) => x.c / x.p - 1);
const beta = (k) => { const a = ret(k), b = ret('BOVA11'), ma = media(a), mb = media(b); return a.reduce((s, x, i) => s + (x - ma) * (b[i] - mb), 0) / b.reduce((s, x) => s + (x - mb) ** 2, 0); };
const betaCart = (ok) => { const dd = pregoes('BOVA11').map((x) => x.d), rs = ACOES.map(ret), rb = ret('BOVA11'), I = dd.map((d, i) => i).filter((i) => ok(dd[i])), a = I.map((i) => media(rs.map((v) => v[i]))), b = I.map((i) => rb[i]), ma = media(a), mb = media(b); return a.reduce((s, x, i) => s + (x - ma) * (b[i] - mb), 0) / b.reduce((s, x) => s + (x - mb) ** 2, 0); };
const mensal = (k) => { const m = {}; for (const x of pregoes(k)) { const q = x.d.slice(0, 6); m[q] ??= [x.p, x.c]; m[q][1] = x.c; } return Object.fromEntries(Object.entries(m).map(([q, [i, f]]) => [q, (f / i - 1) * 100])); };
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'], ANO = MESES.map((_, i) => '2026' + String(i + 1).padStart(2, '0'));
const BOVA = mensal('BOVA11'), PARTES = ACOES.map(mensal), CART = Object.fromEntries(Object.keys(BOVA).map((q) => [q, media(PARTES.map((p) => p[q]))]));
const dias = (n) => pregoes(n, '20240101');
const semana = [1, 2, 3, 4, 5].map((d) => r(media(dias('BOVA11').filter((x) => new Date(Date.UTC(+x.d.slice(0, 4), +x.d.slice(4, 6) - 1, +x.d.slice(6))).getUTCDay() === d).map((x) => ((x.h - x.l) / x.p) * 100))));
const FONTE = 'B3 (COTAHIST), 2025 a 18/12/2026';
const PU = (i, anos) => Math.round(100000 / (1 + i) ** anos);
const TAXAS = [0.08, 0.1, 0.12, 0.14, 0.16];
const fwd = (du, dc) => r((5400 * 1.12 ** (du / 252)) / (1 + (0.05 * dc) / 360), 1);

module.exports = {
  'amp-media': { tipo: 'barras', t: 'A cesta anda menos por dia que cada ação', un: '% ao dia', zero: 1, x: TODOS, s: [['Amplitude', TODOS.map((k) => r(media(pregoes(k).map((x) => ((x.h - x.l) / x.p) * 100))))]], fonte: FONTE },
  'fin-medio': { tipo: 'barras', t: 'O dinheiro negociado muda muito de um papel para outro', un: 'R$ milhões', zero: 1, x: TODOS, s: [['Volume por dia', TODOS.map((k) => Math.round(media(pregoes(k).map((x) => (x.v * x.c) / 1000))))]], fonte: FONTE },
  'livro-foto': { tipo: 'barras', t: 'Ofertas paradas em cada preço do livro', un: 'ações', zero: 1, x: ['39,95', '39,96', '39,97', '39,98', '40,00', '40,01', '40,02', '40,03'], s: [['Compra', [1000, 2200, 1500, 800, 0, 0, 0, 0]], ['Venda', [0, 0, 0, 0, 500, 900, 1600, 700]]] },
  'custo-lote': { tipo: 'linhas', t: 'O custo de atravessar o livro cresce mais que o lote', un: 'R$', zero: 1, x: ['500', '1.400', '2.500', '3.000', '3.700'], s: [['Custo', [0, 9, 31, 41, 62]]], m: [[2, 31, 'R$ 31', 1]] },
  'stop-gap': { tipo: 'barras', t: 'Com gap, a perda na abertura é seis vezes a planejada', un: 'R$', zero: 1, x: ['No plano', 'Na abertura'], s: [['Perda', [300, 1800]]] },
  'itub-gap': { b3: 'ITUB4', de: '20260915', ate: '20261120', t: 'ITUB4: em 26/10 nenhum negócio saiu entre 42,15 e 48,30', m: [['20261023', 48.3, '48,30', 1], ['20261026', 42.15, 'Abre 42,00', 1]], n: [[47, 'Stop em 47']] },
  'derrapagem-mes': { tipo: 'barras', t: 'Entrada e stop somam R$ 900 de derrapagem no mês', un: 'R$', zero: 1, x: ['Entradas', 'Stops', 'Alvos', 'Total'], s: [['Custo', [480, 420, 0, 900]]] },
  'gaps-contagem': { tipo: 'barras', t: 'Gaps acima de 1% são comuns em ações', un: 'dias em 491', zero: 1, x: TODOS, s: [['Acima de 1%', TODOS.map((k) => pregoes(k).filter((x) => Math.abs(x.o / x.p - 1) > 0.01).length)], ['Acima de 2%', TODOS.map((k) => pregoes(k).filter((x) => Math.abs(x.o / x.p - 1) > 0.02).length)]], fonte: FONTE },
  'bova-outubro': { b3: 'BOVA11', de: '20260901', ate: '20261218', t: 'BOVA11: saltos nas duas segundas depois das eleições', m: [['20261005', 207, '+7,16%', 1], ['20261026', 165.06, 'Abre −16,21%']] },
  'convergencia': { tipo: 'linhas', t: 'Com o índice parado, o futuro cai até encontrá-lo', un: 'pontos', x: ['63', '42', '21', '0 dias'], s: [['Futuro', [164598, 163051, 161518, 160000]], ['À vista', [160000, 160000, 160000, 160000]]] },
  'ajuste-diario': { tipo: 'barras', t: 'O ajuste paga o resultado aos poucos: soma R$ 600', un: 'R$', zero: 1, x: ['Seg', 'Ter', 'Qua', 'Qui'], s: [['Fluxo do dia', [300, -780, 300, 780]]] },
  'beta-acoes': { tipo: 'barras', t: 'Só ITUB4 andou no ritmo do índice', un: 'beta', zero: 1, x: ACOES, s: [['Beta', ACOES.map((k) => r(beta(k)))]], n: [[1, 'Índice']], fonte: FONTE },
  'sinal-oposto': { tipo: 'barras', t: 'Dias em que a ação foi contra o BOVA11', un: '% dos dias', zero: 1, x: ACOES, s: [['Dias opostos', ACOES.map((k) => { const a = ret(k), b = ret('BOVA11'); return r((a.filter((x, i) => x * b[i] < 0).length / a.length) * 100, 1); })]], fonte: FONTE },
  'dolar-termo': { tipo: 'linhas', t: 'O futuro sobe com o prazo pela diferença de juros', un: 'pontos (du = dias úteis)', x: ['Hoje', '63 du', '126 du', '189 du', '252 du'], s: [['Futuro justo', [5400, fwd(63, 91), fwd(126, 182), fwd(189, 273), fwd(252, 365)]], ['À vista', [5400, 5400, 5400, 5400, 5400]]] },
  'wdo-dia': { t: 'Faixa, rompimento e reteste num dia de mini dólar', p: [[0, 5402], [8, 5414], [16, 5401], [24, 5413], [31, 5403], [42, 5426], [49, 5415], [60, 5434]], m: [[8, 5414, 'Topo', 1], [42, 5426, 'Rompe', 1], [49, 5415, 'Reteste']], n: [[5414, 'Topo da faixa']] },
  'pu-taxa': { tipo: 'linhas', t: 'Quanto maior o prazo, mais o PU cai quando a taxa sobe', un: 'pontos', x: ['8%', '10%', '12%', '14%', '16%'], s: [['1 ano', TAXAS.map((i) => PU(i, 1))], ['2 anos', TAXAS.map((i) => PU(i, 2))], ['5 anos', TAXAS.map((i) => PU(i, 5))]] },
  'curvas-di': { tipo: 'linhas', t: 'Curva inclinada e curva invertida, dois exemplos', un: '% ao ano', x: ['6 meses', '1 ano', '2 anos', '3 anos', '5 anos'], s: [['Inclinada', [11, 11.4, 12, 12.4, 12.9]], ['Invertida', [13.5, 13, 12.3, 12, 11.8]]] },
  'di-carrego': { tipo: 'barras', t: 'Quem comprou a 12% só ganha se o DI médio passar de 12%', un: 'R$ por contrato', zero: 1, x: ['10%', '11%', '12%', '13%', '14%'], s: [['Resultado', [0.1, 0.11, 0.12, 0.13, 0.14].map((d) => Math.round((100000 / 1.12) * (1 + d) - 100000))]] },
  'beta-janela': { tipo: 'barras', t: 'Dois pregões mudam o beta da carteira de 0,62 para 0,79', un: 'beta', zero: 1, x: ['2025', '2026', '2 anos', 'Sem 2 dias'], s: [['Beta', [(d) => d < '20260101', (d) => d >= '20260101', () => true, (d) => d !== '20261005' && d !== '20261026'].map((f) => r(betaCart(f)))]], fonte: FONTE },
  'hedge-meses': { tipo: 'barras', t: 'Carteira e índice nem sempre caem juntos (2026)', un: '% no mês', zero: 1, x: MESES, s: [['Carteira', ANO.map((q) => r(CART[q]))], ['BOVA11', ANO.map((q) => r(BOVA[q]))]], fonte: 'B3 (COTAHIST), 2026 até 18/12' },
  'hedge-resultado': { tipo: 'barras', t: 'A proteção encolhe alguns meses e piora outros (2026)', un: '% no mês', zero: 1, x: MESES, s: [['Sem proteção', ANO.map((q) => r(CART[q]))], ['Com proteção', ANO.map((q) => r(CART[q] - 0.62 * BOVA[q]))]], fonte: 'B3 (COTAHIST), 2026 até 18/12' },
  'amp-semana': { tipo: 'barras', t: 'O dia da semana muda pouco a amplitude do BOVA11', un: '% ao dia', zero: 1, x: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex'], s: [['Amplitude', semana]], fonte: 'B3 (COTAHIST), 2024 a 18/12/2026' },
  'custo-empate': { tipo: 'linhas', t: 'Mais operações, mais dinheiro só para empatar', un: 'R$ por dia', zero: 1, x: ['0', '5', '10', '15', '20'], s: [['Custo diário', [0, 50, 100, 150, 200]]], m: [[3, 150, 'R$ 150', 1]] },
  'imposto-meses': { tipo: 'barras', t: 'O prejuízo guardado reduz o imposto do mês 3', un: 'R$', zero: 1, x: ['Mês 1', 'Mês 2', 'Mês 3'], s: [['Resultado', [-1000, 600, 2000]], ['Imposto', [0, 0, 320]]] },
};
