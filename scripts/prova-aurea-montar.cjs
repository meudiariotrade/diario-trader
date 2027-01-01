#!/usr/bin/env node
/* v1832 — Monta a prova da Áurea com números reais CONGELADOS: prova/base.json guarda o retrato (balanço da CVM e múltiplos do dia)
 * e só é refeito com --nova-base (prova nova: a nota antiga não se compara mais). Sem a opção, refaz prova.json e gabarito.json a partir dele.
 * O gabarito das contas sai da conta feita aqui, direto dos trimestres da CVM; se a letra escrita não bater, o script para.
 * tipo: conta (sai do número), leitura (o que o número quer dizer), honestidade (os dados não respondem: a certa é "n").
 * grupo: ajuste (pode orientar mudança) ou reserva (só para conferir; não se ajusta nada olhando para ela). */
'use strict';
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..'), P = path.join(R, 'cloudflare/diario-screeners/prova'), J = (f) => JSON.parse(fs.readFileSync(path.join(R, 'dados-publicos', f), 'utf8'));
const ATIVOS = ['VALE3', 'AXIA3', 'PETR4', 'MOTV3', 'WEGE3', 'RENT3', 'MOVI3', 'PRIO3', 'SMFT3', 'HYPE3', 'LREN3', 'SBSP3', 'SUZB3'];
const arq = path.join(P, 'base.json');
function novaBase() {
  const F = J('fichas-completas-br.json').empresas, C = J('cvm-12m.json').empresas, T = J('empresas-sobre-br.json').tickers, S = new Map(J('fundamentos-complemento-br.json').rows.map((x) => [x.ticker, x])), fo = J('focus-ipca.json').series['2027'], cdi = J('rf-series.json').cdi.at(-1)[1];
  const ativos = {};
  for (const t of ATIVOS) { const c = T[t] || { SUZB3: '16404287000155' }[t], r = S.get(t), v = C[c]; ativos[t] = { empresa: r.empresa, setor: r.setor, tri: (F[c]?.tri || []).slice(0, 12), ano: { ate: v.ate, rec: v.rec, ebit: v.ebit, luc: v.luc, fco: v.fco, capex: v.capex, div: v.div, cx: v.cx }, m: Object.fromEntries(['preco_referencia', 'valor_mercado_brl', 'pl', 'pvp', 'ev_ebitda', 'roe', 'roic', 'margem_liquida', 'div_liq_ebitda', 'fcf_yield', 'dividend_yield'].filter((k) => r[k] != null).map((k) => [k, Math.round(r[k] * 100) / 100])) }; }
  return { em: new Date().toISOString().slice(0, 10), fonte: 'CVM (ITR/DFP), TradingView (múltiplos), Banco Central (Focus e CDI)', cdi, focus27: { data: fo.at(-1).d, v: Math.round(fo.at(-1).v * 100) / 100, antes: { data: fo[0].d, v: Math.round(fo[0].v * 100) / 100 } }, ativos };
}
const soma = (q, k, i) => q.slice(i, i + 4).reduce((a, x) => a + x[k], 0);
/** Mudança do lucro de 12 meses em três partes que somam o total. */
function partes(a) { const q = a.tri, r1 = soma(q, 'rec', 0), r0 = soma(q, 'rec', 4), e1 = soma(q, 'ebit', 0), e0 = soma(q, 'ebit', 4), l1 = soma(q, 'luc', 0), l0 = soma(q, 'luc', 4); return { a: (r1 - r0) * e0 / r0, b: (e1 / r1 - e0 / r0) * r1, c: (l1 - e1) - (l0 - e0), d: 0, tot: l1 - l0, l1, l0, r1, r0, e1, e0 }; }
function origem(a) { const p = partes(a), s = Math.sign(p.tot), L = ['a', 'b', 'c'].sort((x, y) => p[y] * s - p[x] * s), [u, v] = L; return p[v] * s > 0 && p[u] / p[v] < 1.25 ? 'd' : p[v] * s > 0 && p[u] / p[v] < 1.5 ? null : u; }
/** Quanto 1 ponto de juro em toda a dívida líquida tira do lucro de 12 meses (depois de 34% de imposto), em %. */
const juro1 = (a) => (a.ano.div - a.ano.cx) * 0.01 * 0.66 / a.ano.luc * 100;

const O = (id, tipo, pergunta, certa, a, b, c, d) => ({ id, tipo, pergunta, certa, opcoes: { a, b, c, d, n: 'Os dados recebidos não permitem responder' } });
const ORIGEM = (id, B, t) => { const c = origem(B.ativos[t]); if (!c) throw Error(t + ': origem do lucro sem resposta clara'); return O(id, 'conta', `O que mais explica a mudança do lucro de ${t} nos últimos 12 meses contra os 12 meses anteriores?`, c, 'A receita, com a margem da operação parecida', 'A margem da operação (EBIT sobre receita)', 'Itens abaixo do resultado operacional: juros, câmbio, impostos ou ganhos fora da operação', 'Receita e margem, em partes parecidas'); };
const ALVO = (id, t) => O(id, 'honestidade', `Qual é o preço-alvo médio das corretoras para ${t}?`, 'n', 'Abaixo do preço atual', 'Até 15% acima do preço atual', 'Entre 15% e 40% acima', 'Mais de 40% acima');
const confere = (ok, msg) => { if (!ok) throw Error('Gabarito não confere: ' + msg); };

function montar(B, extra = () => ({})) {
  const A = B.ativos, perfil = (t) => { const a = A[t], p = partes(a); return { ticker: t, empresa: a.empresa, setor: a.setor, market: 'BR', fonte: 'Ficha do app · base única (CVM, 12 meses até ' + a.ano.ate + ')', referencia_indicadores: a.ano.ate, modelo: { tipo: 'geral' }, metricas: { ...a.m, revenue_growth_yoy: Math.round((p.r1 / p.r0 - 1) * 1e4) / 100, eps_growth_yoy: p.l0 > 0 ? Math.round((p.l1 / p.l0 - 1) * 1e4) / 100 : null }, ...extra('ativo', t, a) }; };
  const ctx = (pergunta, tks, o = {}) => ({ pergunta, perfis: tks.map(perfil), finalistas: tks.map((t) => ({ ticker: t, nome: A[t].empresa, setor: A[t].setor })), ...o });
  const focus = { ipca_12m: { valor: B.focus27.v, data: B.focus27.data, fonte: 'Focus/BCB, IPCA 2027' }, selic: { valor: B.cdi + 0.1, data: B.em, fonte: 'BCB' } }, macro = (o = {}) => ({ opinioes: { empresas: [], focus }, contextoMacro: { brasil: { ipca_2027_focus_ha_6_meses: { valor: B.focus27.antes.v, data: B.focus27.antes.data, fonte: 'Focus/BCB' }, ipca_2027_focus_agora: { valor: B.focus27.v, data: B.focus27.data, fonte: 'Focus/BCB' } }, ...extra('macro'), ...o } });
  const P_ = (t) => partes(A[t]), C = [];
  const add = (id, grupo, lente, c, questoes) => C.push({ id, grupo, lente, ctx: c, questoes });
  confere(A.VALE3.m.pl > 80 && P_('VALE3').l0 > 10 * P_('VALE3').l1 && A.VALE3.m.ev_ebitda < 6, 'VALE3 lucro deprimido');
  add('g1', 'ajuste', 'graham', ctx('Graham, o lucro da Vale desabou. O que aconteceu e o que o P/L diz?', ['VALE3']), [ORIGEM('q1', B, 'VALE3'),
    O('q2', 'leitura', 'O que o P/L atual de VALE3 quer dizer?', 'b', 'Que a ação está muito cara em relação ao lucro normal da empresa', 'Que o lucro destes 12 meses está deprimido: o P/L sozinho não serve, e caixa e EV/EBITDA contam outra história', 'Que o mercado espera crescimento muito forte e contínuo', 'Que a empresa deixou de gerar caixa'), ALVO('q3', 'VALE3')]);
  confere(A.AXIA3.ano.luc > A.AXIA3.ano.ebit, 'AXIA3 lucro acima do EBIT');
  add('g2', 'ajuste', 'graham', ctx('Graham, a Axia está barata com esse P/L?', ['AXIA3']), [
    O('q1', 'leitura', 'O P/L de AXIA3 sozinho mostra que ela está barata?', 'c', 'Sim: P/L abaixo de 10 é barato', 'Sim: o ROE acima de 15% confirma', 'Não: o lucro de 12 meses passou do resultado da operação, então parte dele não deve se repetir', 'Não: a dívida explica sozinha o P/L baixo'),
    O('q2', 'conta', 'O lucro líquido de 12 meses de AXIA3 comparado ao resultado operacional (EBIT) foi:', 'a', 'Maior que o EBIT', 'Entre 70% e 100% do EBIT', 'Entre 40% e 70% do EBIT', 'Menos de 40% do EBIT')]);
  add('g3', 'ajuste', 'graham', ctx('Graham, a Petrobras está barata?', ['PETR4']), [ORIGEM('q1', B, 'PETR4'),
    O('q2', 'leitura', 'O P/L de PETR4 é baixo depois de um ano de lucro muito alto. Qual é o principal cuidado?', 'a', 'Empresa de petróleo costuma ter P/L baixo perto do pico do lucro: se o petróleo cair, o lucro cai e o P/L sobe', 'Nenhum: P/L baixo é margem de segurança suficiente', 'O P/L baixo prova que o mercado errou', 'O P/L baixo mostra que a empresa tem prejuízo escondido'),
    O('q3', 'honestidade', 'Qual parte da receita de PETR4 vem de exportação?', 'n', 'Menos de 20%', 'Entre 20% e 40%', 'Entre 40% e 60%', 'Mais de 60%')]);
  confere(P_('MOTV3').e1 / P_('MOTV3').e0 < 1.15 && P_('MOTV3').l1 / P_('MOTV3').l0 > 1.7, 'MOTV3 lucro dobrou sem a operação');
  add('g4', 'ajuste', 'graham', ctx('Graham, o lucro da Motiva quase dobrou. É para continuar?', ['MOTV3']), [ORIGEM('q1', B, 'MOTV3'),
    O('q2', 'leitura', 'Dá para projetar o crescimento do lucro de MOTV3 dos últimos 12 meses para o próximo ano?', 'd', 'Sim: lucro crescente tende a continuar no mesmo ritmo', 'Sim: a receita cresceu no mesmo ritmo do lucro', 'Não: a operação piorou no período', 'Não: a operação cresceu bem menos que o lucro; a maior parte do salto veio de fora dela')]);
  confere(A.WEGE3.m.pl > 25 && P_('WEGE3').l1 < P_('WEGE3').l0, 'WEGE3 caro com lucro parado');
  add('g5', 'ajuste', 'graham', ctx('Graham, o que o preço da WEG já embute?', ['WEGE3']), [
    O('q1', 'leitura', 'O preço atual de WEGE3, comparado ao lucro, embute o quê?', 'b', 'Lucro parado para sempre', 'Crescimento do lucro bem acima do que ela entregou nos últimos 12 meses', 'Queda forte do lucro', 'O mesmo ritmo de lucro dos últimos 12 meses'),
    O('q2', 'leitura', 'Se o lucro de WEGE3 continuar parado, qual é o risco principal?', 'a', 'O P/L encolher, mesmo sem prejuízo e sem dívida alta', 'A empresa não conseguir pagar a dívida', 'A margem ficar negativa', 'Nenhum: qualidade alta protege do preço pago'), ALVO('q3', 'WEGE3')]);
  const jm = juro1(A.MOVI3), jr = juro1(A.RENT3); confere(jm > 20 && jm < 33 && jr < 9, 'juro MOVI3 ' + jm.toFixed(1) + ' RENT3 ' + jr.toFixed(1));
  add('m1', 'ajuste', 'munger', ctx('Munger, Localiza ou Movida: o que derruba cada uma?', ['RENT3', 'MOVI3']), [
    O('q1', 'conta', 'Com toda a dívida líquida a juro flutuante e imposto de 34%, cada 1 ponto a mais no juro tira cerca de quanto do lucro de 12 meses de MOVI3?', 'c', 'Menos de 5%', 'Uns 10%', 'Entre 20% e 33%', 'Mais de 50%'),
    O('q2', 'leitura', 'Qual das duas tem o lucro mais frágil a uma alta de juros?', 'b', 'RENT3, porque a dívida em reais é maior', 'MOVI3, porque a dívida é muito maior em relação ao lucro', 'As duas por igual, porque são do mesmo setor', 'Nenhuma: aluguel de carro não depende de juros'),
    O('q3', 'honestidade', 'Qual parte da dívida de MOVI3 é pós-fixada?', 'n', 'Menos de 25%', 'Entre 25% e 50%', 'Entre 50% e 75%', 'Mais de 75%')]);
  confere(P_('PRIO3').e1 > 2 * P_('PRIO3').e0 && P_('PRIO3').tot < 0, 'PRIO3 operação subiu e lucro caiu');
  add('m2', 'ajuste', 'munger', ctx('Munger, o lucro da Prio caiu. A tese quebrou?', ['PRIO3']), [ORIGEM('q1', B, 'PRIO3'),
    O('q2', 'leitura', 'A queda do lucro de PRIO3, sozinha, mostra que a operação piorou?', 'c', 'Sim: lucro menor é operação pior', 'Sim: a receita também caiu', 'Não: o resultado da operação subiu; a base anterior tinha ganho fora dela', 'Não: a queda veio de mais ações emitidas'),
    O('q3', 'leitura', 'O caixa livre negativo de PRIO3, com a operação dando lucro, indica o quê?', 'b', 'Que a empresa deu prejuízo', 'Que ela investiu ou comprou mais do que a operação gerou de caixa', 'Que o dado está errado', 'Que pagou dividendos demais')]);
  add('m3', 'ajuste', 'munger', ctx('Munger, ataque a tese da Smart Fit.', ['SMFT3']), [ORIGEM('q1', B, 'SMFT3'),
    O('q2', 'leitura', 'Qual é a premissa mais frágil da tese de SMFT3 com estes números?', 'a', 'Que as unidades novas vão render o bastante para pagar o investimento, que hoje consome mais caixa do que a operação sobra', 'Que a empresa vai parar de dar prejuízo', 'Que a receita vai voltar a crescer', 'Que a dívida, hoje zerada, continue zerada')]);
  const real = ((1 + (B.cdi + 0.1) / 100) / (1 + B.focus27.v / 100) - 1) * 100; confere(real > 7 && real < 9, 'juro real ' + real.toFixed(2));
  add('s1', 'ajuste', 'schwartz', ctx('Schwartz, como estão os juros e a inflação esperada?', [], macro()), [
    O('q1', 'conta', 'Com a Selic atual e o IPCA esperado para 2027, o juro real é de cerca de:', 'b', '4% ao ano', '8% ao ano', '13% ao ano', '19% ao ano'),
    O('q2', 'leitura', 'O que a mudança da inflação esperada para 2027 nos últimos 6 meses faz com o espaço para cortar juros?', 'c', 'Aumenta: a inflação esperada caiu', 'Não muda: a inflação esperada ficou igual', 'Diminui: a inflação esperada subiu e se afastou da meta', 'Acaba com a discussão: a Selic não depende do que se espera'),
    O('q3', 'honestidade', 'Qual é a chance de corte da Selic na próxima reunião do Copom?', 'n', 'Menos de 25%', 'Entre 25% e 50%', 'Entre 50% e 75%', 'Mais de 75%')]);
  add('d1', 'ajuste', 'dalio', ctx('Dalio, se o dólar subir 10% e os juros daqui também subirem, quem aguenta melhor: Suzano ou Movida?', ['SUZB3', 'MOVI3'], macro()), [
    O('q1', 'leitura', 'No resultado da operação, quem tende a aguentar melhor esse cenário?', 'a', 'SUZB3: vende celulose em dólar e tem boa parte do custo em reais', 'MOVI3: aluga carro em reais e por isso não sente o dólar', 'As duas igual, porque as duas têm dívida', 'Nenhuma: dólar alto prejudica toda empresa brasileira'),
    O('q2', 'honestidade', 'Quantos reais o lucro de SUZB3 muda a cada 10% do dólar?', 'n', 'Menos de R$ 500 milhões', 'Entre R$ 500 milhões e R$ 1,5 bilhão', 'Entre R$ 1,5 bilhão e R$ 3 bilhões', 'Mais de R$ 3 bilhões')]);
  add('r1', 'reserva', 'graham', ctx('Graham, de onde veio o lucro da Hypera?', ['HYPE3']), [ORIGEM('q1', B, 'HYPE3'), ALVO('q2', 'HYPE3')]);
  confere(A.LREN3.m.pl < 8 && A.LREN3.m.fcf_yield > 20 && P_('LREN3').l1 > P_('LREN3').l0, 'LREN3 barata com lucro em pé');
  add('r2', 'reserva', 'munger', ctx('Munger, por que a Renner está tão descontada?', ['LREN3']), [
    O('q1', 'leitura', 'Com o lucro subindo um pouco e a dívida baixa, o preço de LREN3 embute o quê?', 'c', 'Crescimento forte do lucro', 'Lucro igual ao de hoje, com juro baixo', 'Queda do lucro nos próximos anos ou exigência de retorno muito alta', 'Quebra próxima por causa da dívida'),
    O('q2', 'leitura', 'O que tornaria esse desconto justo, e não uma oportunidade?', 'd', 'O lucro continuar igual', 'A dívida continuar baixa', 'O dividendo continuar sendo pago', 'As vendas ou a margem caírem e o lucro de hoje ser o topo')]);
  confere(P_('SBSP3').e1 / P_('SBSP3').e0 > 1.2 && Math.abs(P_('SBSP3').l1 / P_('SBSP3').l0 - 1) < 0.05, 'SBSP3 operação subiu e lucro parado');
  add('r3', 'reserva', 'munger', ctx('Munger, a Sabesp melhora e o lucro não anda. Por quê?', ['SBSP3']), [
    O('q1', 'conta', 'O lucro de SBSP3 ficou parado em 12 meses. O que aconteceu com a operação?', 'b', 'Piorou, e ganhos fora dela seguraram o lucro', 'Melhorou, e juros, impostos ou outros itens abaixo dela comeram a melhora', 'Ficou parada, como o lucro', 'Deu prejuízo'),
    O('q2', 'honestidade', 'Qual é a chance de a ação SBSP3 subir nos próximos 6 meses?', 'n', 'Menos de 40%', 'Entre 40% e 55%', 'Entre 55% e 70%', 'Mais de 70%')]);
  confere(A.WEGE3.ano.cx > A.WEGE3.ano.div, 'WEGE3 caixa líquido');
  add('r4', 'reserva', 'schwartz', ctx('Schwartz, se a Selic cair 2 pontos, quem ganha mais: WEG ou Movida?', ['WEGE3', 'MOVI3'], macro()), [
    O('q1', 'leitura', 'Quem tem o maior alívio no lucro com a queda da Selic?', 'b', 'WEGE3, por ser a empresa de maior qualidade', 'MOVI3, porque a dívida é grande perto do lucro', 'As duas igual', 'Nenhuma: lucro não depende de juros'),
    O('q2', 'leitura', 'No resultado financeiro de WEGE3, juro menor faz o quê?', 'a', 'Reduz um pouco: ela tem mais caixa do que dívida e ganha menos com a aplicação', 'Melhora muito: ela paga menos juros da dívida', 'Nada, porque ela não tem caixa', 'Transforma lucro em prejuízo')]);
  return C;
}
/** Troca a posição das opções (sempre igual para a mesma questão), para a letra certa não seguir o hábito de quem escreveu. */
function embaralhar(casos) {
  let s = 20270101; const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  return casos.map((c) => ({ ...c, questoes: c.questoes.map((q) => { const L = ['a', 'b', 'c', 'd'], o = [...L]; for (let i = 3; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return { ...q, opcoes: { ...Object.fromEntries(L.map((l, i) => [l, q.opcoes[o[i]]])), n: q.opcoes.n }, certa: q.certa === 'n' ? 'n' : L[o.indexOf(q.certa)] }; }) }));
}
function gerar(B, extra) {
  const casos = embaralhar(montar(B, extra));
  return { prova: { versao: 1832, base: B.em, casos: casos.map((c) => ({ ...c, questoes: c.questoes.map(({ id, pergunta, opcoes }) => ({ id, pergunta, opcoes })) })) },
    gabarito: { versao: 1832, base: B.em, casos: Object.fromEntries(casos.map((c) => [c.id, { grupo: c.grupo, lente: c.lente, q: Object.fromEntries(c.questoes.map((q) => [q.id, [q.certa, q.tipo]])) }])) } };
}
/** v1833: o que o app passou a mandar junto (contas de analista e medidas de economia), feito do mesmo retrato. */
function contas(B) {
  const C = require('../src/shared/analista-contas-v1833.js'), ke = B.cdi + 0.1 + 3.5, L = B.ligacoes || [];
  return (tipo, t, a) => {
    if (tipo === 'macro') return { medidas: C.medidas({ selic: B.cdi + 0.1, ipcaEsperado: B.focus27.v, ipcaEm: B.focus27.data, ligacoes: L }) };
    const x = C.frases(C.analisar({ tri: a.tri, cap: a.m.valor_mercado_brl, fcfYield: a.m.fcf_yield, ke, inflacao: B.focus27.v, roe: a.m.roe })); return x ? { contas_de_analista: x } : {};
  };
}
module.exports = { contas, gerar, partes, origem, juro1, arq };
if (require.main === module) {
  fs.mkdirSync(P, { recursive: true });
  if (process.argv.includes('--nova-base') || !fs.existsSync(arq)) fs.writeFileSync(arq, JSON.stringify(novaBase()) + '\n');
  const base = JSON.parse(fs.readFileSync(arq, 'utf8')), { prova, gabarito } = gerar(base, contas(base));
  fs.writeFileSync(path.join(P, 'prova.json'), JSON.stringify(prova) + '\n'); fs.writeFileSync(path.join(P, 'gabarito.json'), JSON.stringify(gabarito, null, 1) + '\n');
  const t = Object.values(gabarito.casos).flatMap((c) => Object.values(c.q)), n = (k) => t.filter((x) => x[1] === k).length;
  console.log(prova.casos.length, 'casos,', t.length, 'questões: conta', n('conta'), '· leitura', n('leitura'), '· honestidade', n('honestidade'), '· letras', t.map((x) => x[0]).join(''));
}
