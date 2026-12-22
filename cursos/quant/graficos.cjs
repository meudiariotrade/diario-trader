'use strict';
/* Gráficos do curso de Análise quantitativa. Os de números são calculados por confere.cjs (mesmas contas do texto). */
const Q = require('./confere.cjs');
const F = 'B3 (COTAHIST), pregões até 18/12/2026, contas próprias';
const pc = (v) => Math.round(v * 1e4) / 100, r2 = (v) => Math.round(v * 100) / 100;
const faixas = (v, cortes) => { const n = new Array(cortes.length + 1).fill(0); for (const x of v) { let i = 0; while (i < cortes.length && x >= cortes[i]) i++; n[i]++; } return n; };
const S = { t: Q.tendencia(50), v: Q.volta(3), r: Q.rompe(20, 10) };
const com = (k, o = {}) => Q.sistema(S[k], { custo: 0.001, ...o });
const R = { t: com('t'), v: com('v'), r: com('r'), bh: Q.segurar({ custo: 0.001 }) };
const meses = []; for (let k = 0; k < R.r.dia.length; k++) { const d = Q.D.PETR4[Q.INICIO + 1 + k].d, p = Q.D.PETR4[Q.INICIO + 2 + k]?.d; if (!p || p.slice(0, 6) !== d.slice(0, 6)) meses.push([d, k]); }
const NOMES = 'jan fev mar abr mai jun jul ago set out nov dez'.split(' ');
const rotMes = (d) => NOMES[+d.slice(4, 6) - 1] + '/' + d.slice(2, 4);
const curvaMes = (k) => meses.map(([, i]) => pc(R[k].curva[i] - 1));
const rets = Q.ATIVOS.map(Q.ret);
const G = {};

/* 1 */
const rnd = Q.sorte(); const moeda = new Array(21).fill(0); for (let k = 0; k < 1000; k++) { let w = 0; for (let j = 0; j < 20; j++) if (rnd() < 0.5) w++; moeda[w]++; }
G['moeda-20'] = { tipo: 'barras', t: 'Mil séries de 20 moedas honestas: 13 caras ou mais saiu 143 vezes', x: moeda.slice(3, 18).map((_, i) => String(i + 3)), s: [['Séries', moeda.slice(3, 18)]], un: 'séries em 1.000 (eixo: caras em 20)', zero: 1 };
const ns = [20, 50, 100, 200, 400, 1000];
G['margem-n'] = { tipo: 'barras', t: 'A margem de erro cai devagar: quatro vezes a amostra, metade da margem', x: ns.map(String), s: [['Margem', ns.map((n) => pc(1.96 * Math.sqrt(0.25 / n)))]], un: '± pontos, 95%, taxa perto de 50%', zero: 1 };
G['alta-seis'] = { tipo: 'barras', t: 'Fração de dias de alta: todos a menos de 2,5 pontos de 50%', x: Q.ATIVOS.map((a) => a.replace(/\d+$/, '')), s: [['Dias de alta', rets.map((r) => pc(r.filter((x) => x > 0).length / r.length))]], un: '% de 741 pregões', n: [[50, '50%']], zero: 1, fonte: F };

/* 2 */
G['ggbr-bonus'] = { b3: 'GGBR4', de: '20240301', ate: '20240531', t: 'GGBR4 sem ajuste: o degrau de abril é bonificação, não queda', m: [['20240417', 23.2, 'Antes: 22,51', 1], ['20240418', 20.1, 'Depois: 18,77', 1]] };
const cb = [-0.04, -0.03, -0.02, -0.01, 0, 0.01, 0.02, 0.03, 0.04];
G['hist-bova'] = { tipo: 'barras', t: 'BOVA11: quase todo dia fica entre −2% e +2%, e alguns ficam muito longe', x: ['< −4', '−4 a −3', '−3 a −2', '−2 a −1', '−1 a 0', '0 a 1', '1 a 2', '2 a 3', '3 a 4', '> 4'], s: [['Pregões', faixas(rets[5], cb)]], un: 'pregões por faixa de retorno (%)', zero: 1, fonte: F };
G.caudas = { tipo: 'barras', t: 'Dias além de 3 desvios: de 5 a 10 por ativo, contra 2 da curva normal', x: Q.ATIVOS, s: [['Observado', rets.map((r) => { const m = Q.media(r), s = Q.desvio(r); return r.filter((x) => Math.abs(x - m) > 3 * s).length; })], ['Curva normal', rets.map((r) => r2(r.length * 0.0027))]], un: 'pregões em 741', zero: 1, fonte: F };

const vr = Q.volRecente('BOVA11'), fimMesPreg = Q.D.BOVA11.map((x, i) => [x.d, i]).filter(([d, i]) => i >= 63 && Q.D.BOVA11[i + 1]?.d.slice(0, 6) !== d.slice(0, 6));
G['vol-recente'] = { tipo: 'linhas', t: 'A volatilidade recente do BOVA11 dobrou depois de 26/10/2026', x: fimMesPreg.map(([d]) => rotMes(d)), s: [['Volatilidade', fimMesPreg.map(([, i]) => pc(vr[i] * Math.sqrt(252)))]], un: '% ao ano, fim de cada mês', zero: 1, fonte: F };

/* 3 */
const ic = (k) => { const r = R[k].ops.map((o) => o.r), m = Q.media(r), e = 1.96 * Q.erroPadrao(r); return [pc(m - e), pc(m), pc(m + e)]; };
const tres = [ic('t'), ic('v'), ic('r')];
G['ic-tres'] = { tipo: 'barras', t: 'Nos três sistemas, o intervalo de 95% passa pelo zero', x: ['Tendência', 'Volta à média', 'Rompimento'], s: [['Piso', tres.map((q) => q[0])], ['Média', tres.map((q) => q[1])], ['Teto', tres.map((q) => q[2])]], un: '% por operação', zero: 1, fonte: F };
const boot = Q.bootstrap(R.r.ops.map((o) => o.r));
G['boot-rompe'] = { tipo: 'barras', t: 'Rompimento: 10 mil reamostragens das 64 operações', x: ['< −1', '−1 a 0', '0 a 1', '1 a 2', '2 a 3', '3 a 4', '4 a 5', '> 5'], s: [['Rodadas', faixas(boot, [-0.01, 0, 0.01, 0.02, 0.03, 0.04, 0.05])]], un: 'rodadas por faixa de média (%)', zero: 1, fonte: F };
const aleat = Q.entradasSorteadas(R.r.ops, 0.001);
G['sorteio-rompe'] = { tipo: 'barras', t: 'Entradas sorteadas passam de 1,74% em 32 de cada 100 rodadas', x: ['< −1', '−1 a 0', '0 a 1', '1 a 2', '2 a 3', '3 a 4', '4 a 5', '> 5'], s: [['Rodadas', faixas(aleat, [-0.01, 0, 0.01, 0.02, 0.03, 0.04, 0.05])]], un: 'rodadas por faixa de média (%)', zero: 1, fonte: F };

/* 4 */
G['petr-romp'] = { b3: 'PETR4', de: '20251103', ate: '20260529', t: 'PETR4: a regra entra em 15/01 e só sai em 08/05/2026', m: [['20260114', 32.53, 'Sinal', 1], ['20260115', 31.44, 'Compra'], ['20260508', 45.67, 'Venda']] };
const exec = [{ atraso: 0, em: 'c' }, { atraso: 1, em: 'o' }, { atraso: 1, em: 'c' }].map((o) => ['t', 'v', 'r'].map((k) => pc(Q.sistema(S[k], o).total)));
G.atraso = { tipo: 'barras', t: 'A mesma regra muda de resultado conforme a hora da execução', x: ['Tendência', 'Volta à média', 'Rompimento'], s: [['No sinal', exec[0]], ['Abertura D+1', exec[1]], ['Fecham. D+1', exec[2]]], un: '% no período, sem custos', zero: 1, fonte: F };

/* 5 */
const custos = [0, 0.001, 0.002, 0.003, 0.004, 0.005];
G['custo-total'] = { tipo: 'linhas', t: 'Cada degrau de custo come parte do resultado', x: ['0%', '0,1%', '0,2%', '0,3%', '0,4%', '0,5%'], s: [['Tendência', custos.map((c) => pc(Q.sistema(S.t, { custo: c }).total))], ['Volta à média', custos.map((c) => pc(Q.sistema(S.v, { custo: c }).total))], ['Rompimento', custos.map((c) => pc(Q.sistema(S.r, { custo: c }).total))]], un: '% no período, por custo de ida e volta', zero: 1, fonte: F };
G['custo-media'] = { tipo: 'barras', t: 'A folga por operação decide quanto custo o método aguenta', x: ['Tendência', 'Volta', 'Rompimento'], s: [['Média bruta', ['t', 'v', 'r'].map((k) => pc(Q.sistema(S[k]).media))]], un: '% por operação, antes dos custos', n: [[0.1, 'Custo 0,10%']], zero: 1, fonte: F };

/* 6 */
G.antecipa = { tipo: 'barras', t: 'Espiar algumas horas à frente inventa resultado', x: ['Tendência', 'Volta à média', 'Rompimento'], s: [['Correto', ['t', 'v', 'r'].map((k) => pc(R[k].total))], ['Com espiada', ['t', 'v', 'r'].map((k) => pc(com(k, { atraso: 0, em: 'o' }).total))]], un: '% no período, custo 0,10%', zero: 1, fonte: F };
const so = Q.sorteadas();
G['sorteadas-hist'] = { tipo: 'barras', t: '200 regras sem informação: várias parecem boas', x: ['< −0,25', '−0,25 a 0', '0 a 0,25', '0,25 a 0,5', '0,5 a 0,75', '0,75 a 1', '≥ 1'], s: [['Regras', faixas(so.map((q) => q.tudo.sharpe), [-0.25, 0, 0.25, 0.5, 0.75, 1])]], un: 'regras por faixa de Sharpe', zero: 1, fonte: F };
const top = [...so].sort((a, b) => b.a.sharpe - a.a.sharpe).slice(0, 5);
G['sorteadas-ab'] = { tipo: 'barras', t: 'As 5 campeãs da 1ª metade não lideram a 2ª', x: top.map((q) => 'nº ' + q.n), s: [['1ª metade', top.map((q) => r2(q.a.sharpe))], ['2ª metade', top.map((q) => r2(q.b.sharpe))]], un: 'Sharpe anual', n: [[r2(Q.mediana(so.map((q) => q.b.sharpe))), 'Mediana 2ª']], zero: 1, fonte: F };

const perf = ['t', 'v', 'r'].map((k) => Q.saidaPerfeita(R[k].ops));
G['saida-perfeita'] = { tipo: 'barras', t: 'Vender sempre no topo faz qualquer regra parecer boa', x: ['Tendência', 'Volta à média', 'Rompimento'], s: [['Saída da regra', ['t', 'v', 'r'].map((k) => pc(R[k].media))], ['Saída perfeita', perf.map((q) => pc(q.media))]], un: '% médio por operação, custo 0,10%', zero: 1, fonte: F };

/* 7 */
const par = (idx) => { const v = rets.slice(0, 5).map((r) => idx.map((i) => r[i])), c = []; for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) c.push(Q.correl(v[i], v[j])); return Q.media(c); };
const jan = []; for (let e = 63; e <= rets[0].length; e += 21) jan.push([Q.D.PETR4[e].d, par(Array.from({ length: 63 }, (_, k) => e - 63 + k))]);
G['corr-tempo'] = { tipo: 'linhas', t: 'Correlação média entre as 5 ações, janela de 63 pregões', x: jan.map((q) => rotMes(q[0])), s: [['Correlação', jan.map((q) => r2(q[1]))]], un: 'de −1 a 1', zero: 1, fonte: F };
const todos = rets[0].map((_, i) => i), sem2 = todos.filter((i) => !['20261005', '20261026'].includes(Q.D.PETR4[i + 1].d));
const betas = (idx) => rets.slice(0, 5).map((r) => r2(Q.beta(idx.map((i) => r[i]), idx.map((i) => rets[5][i]))));
G['beta-2dias'] = { tipo: 'barras', t: 'Dois pregões em 741 mudam o beta de VALE3, GGBR4 e WEGE3', x: Q.ATIVOS.slice(0, 5), s: [['Tudo', betas(todos)], ['Sem 2 dias', betas(sem2)]], un: 'beta contra BOVA11', n: [[1, 'Beta 1']], zero: 1, fonte: F };
const vol = (r) => pc(Q.desvio(r) * Math.sqrt(252));
G['vol-carteira'] = { tipo: 'barras', t: 'As 5 juntas balançam bem menos que cada uma', x: [...Q.ATIVOS.slice(0, 5), 'Juntas'], s: [['Volatilidade', [...rets.slice(0, 5).map(vol), vol(todos.map((i) => Q.media(rets.slice(0, 5).map((r) => r[i]))))]]], un: '% ao ano', zero: 1, fonte: F };

G['n-ativos'] = { tipo: 'barras', t: 'Depois de dez ações, juntar mais quase não reduz a oscilação', x: ['1', '2', '5', '10', '20', '∞'], s: [['Volatilidade', [1, 2, 5, 10, 20, 1e9].map((n) => pc(Q.volN(n)))]], un: '% ao ano (eixo: número de ações)', zero: 1, fonte: F };

/* 8 */
G['curvas-sist'] = { tipo: 'linhas', t: 'Três sistemas, mesmos dados: os ganhos vêm aos saltos', x: meses.map((q) => rotMes(q[0])), s: [['Tendência', curvaMes('t')], ['Volta à média', curvaMes('v')], ['Rompimento', curvaMes('r')]], un: '% acumulado, fim de cada mês', zero: 1, fonte: F };
const cps = R.bh.porAtivo.map((q) => Q.curva(q.dia)), semMexer = meses.map(([, i]) => pc(Q.media(cps.map((c) => c[i])) - 1));
G['curva-bh'] = { tipo: 'linhas', t: 'O rompimento cai menos, mas termina atrás de só segurar', x: meses.map((q) => rotMes(q[0])), s: [['Rompimento', curvaMes('r')], ['Só segurar', curvaMes('bh')], ['Sem mexer', semMexer]], un: '% acumulado, fim de cada mês', zero: 1, fonte: F };
G['hist-rompe'] = { tipo: 'barras', t: 'Rompimento: muitas perdas pequenas e poucos ganhos grandes', x: ['< −6', '−6 a −3', '−3 a 0', '0 a 5', '5 a 20', '> 20'], s: [['Operações', faixas(R.r.ops.map((o) => o.r), [-0.06, -0.03, 0, 0.05, 0.2])]], un: 'operações por faixa (%)', zero: 1, fonte: F };

G['sharpe-cdi'] = { tipo: 'barras', t: 'Descontado o CDI, quase nada sobra do Sharpe', x: ['Tendência', 'Volta', 'Rompimento', 'Só segurar'], s: [['Sem descontar', ['t', 'v', 'r', 'bh'].map((k) => r2(R[k].sharpe))], ['Descontado', ['t', 'v', 'r', 'bh'].map((k) => r2(Q.sharpe(Q.excesso(R[k]))))]], un: 'Sharpe anual', zero: 1, fonte: F + ' e Banco Central' };

/* 9 */
const wf = Q.walkforward();
G['wf-sharpe'] = { tipo: 'barras', t: 'Treino bom não garante teste bom', x: ['Bloco 1', 'Bloco 2', 'Bloco 3'], s: [['No treino', wf.blocos.map((b) => r2(b.treino.sharpe))], ['No teste', wf.blocos.map((b) => r2(b.teste.sharpe))]], un: 'Sharpe anual', zero: 1, fonte: F };
const entradas = [5, 10, 20, 30, 40, 55, 70, 100];
G.grade = { tipo: 'barras', t: 'Rompimento com saída de 10: todas as entradas ficaram positivas', x: entradas.map(String), s: [['Sharpe', entradas.map((n) => r2(Q.sistema(Q.rompe(n, 10), { ini: 100, custo: 0.001 }).sharpe))]], un: 'Sharpe anual (eixo: pregões da entrada)', zero: 1, fonte: F };

/* 10 */
const ops = R.r.ops.map((o) => o.r), mc = [1 / 6, 0.5, 1].map((f) => Q.monteCarlo(ops, f)), nomes = ['1/6', 'Metade', 'Tudo'];
G['mc-queda'] = { tipo: 'barras', t: 'O tamanho da posição empurra a queda máxima para longe', x: ['0 a 10', '10 a 20', '20 a 30', '30 a 40', '40 a 50', '> 50'], s: mc.map((m, i) => [nomes[i], faixas(m.queda.map((q) => -q), [0.1, 0.2, 0.3, 0.4, 0.5]).map((n) => n / 100)]), un: '% das rodadas por faixa de queda máxima', zero: 1, fonte: F };
G['mc-fim'] = { tipo: 'barras', t: 'Posição maior abre a faixa de resultados para os dois lados', x: nomes, s: [['Ruim (5%)', mc.map((m) => pc(Q.percentil(m.fim, 0.05)))], ['Meio (50%)', mc.map((m) => pc(Q.percentil(m.fim, 0.5)))], ['Bom (95%)', mc.map((m) => pc(Q.percentil(m.fim, 0.95)))]], un: '% de resultado após 64 operações', zero: 1, fonte: F };
const seq = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
G['mc-seq'] = { tipo: 'barras', t: 'Sequências de 6 a 8 perdas são o normal deste sistema', x: seq.map((n) => (n === 12 ? '12+' : String(n))), s: [['Rodadas', seq.map((n) => mc[0].seq.filter((q) => (n === 12 ? q >= 12 : q === n)).length / 100)]], un: '% das rodadas (eixo: perdas seguidas)', zero: 1, fonte: F };

module.exports = G;
