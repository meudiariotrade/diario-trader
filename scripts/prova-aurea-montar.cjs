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
  dificeis(A, P_, ctx, macro, (...x) => { add(...x); C.at(-1).nivel = 'dificil'; }, B);
  tecnicos(A, (...x) => { add(...x); C.at(-1).nivel = 'tecnica'; });
  return C;
}
/* v1843: casos difíceis, feitos quando a prova chegou a 100. Pedem conta com dois números, desmentir a pergunta, comparar três empresas
 * ou admitir que o motivo não está nos dados. Sempre no fim da lista: as posições das opções dos casos antigos não mudam. */
function dificeis(A, P_, ctx, macro, add, B) {
  const m = (t) => A[t].m, perto = (v, alvo, tol, msg) => confere(Math.abs(v / alvo - 1) <= tol, msg + ' ' + v.toFixed(3)), selic = B.cdi + 0.1;
  perto(m('VALE3').valor_mercado_brl / P_('VALE3').l0, 7.4, 0.04, 'VALE3 P/L com o lucro anterior'); confere(m('VALE3').dividend_yield * m('VALE3').pl > 500, 'VALE3 distribuiu acima do lucro');
  add('x1', 'ajuste', 'graham', ctx('Graham, e se o lucro da Vale voltar ao que era? E esse dividendo, se sustenta?', ['VALE3']), [
    O('q1', 'conta', 'Se o lucro de VALE3 voltasse ao dos 12 meses anteriores, com o preço de hoje, o P/L seria de cerca de:', 'a', '7', '15', '30', '60'),
    O('q2', 'conta', 'Pelo dividend yield e pelo P/L, os dividendos de 12 meses de VALE3 foram que parte do lucro do mesmo período?', 'd', 'Menos da metade', 'Entre metade e o lucro inteiro', 'Entre uma e três vezes o lucro', 'Mais de cinco vezes o lucro'),
    O('q3', 'leitura', 'O que essa relação entre dividendo e lucro permite concluir?', 'b', 'Que a empresa vai cortar o dividendo com certeza', 'Que o dividendo saiu do caixa e de lucros de outros períodos; o lucro contábil de agora não sustenta esse pagamento', 'Que o dividendo cresceu junto com o lucro', 'Que o yield é calculado errado e deve ser ignorado')]);
  const mg = (t, n) => P_(t)['e' + n] / P_(t)['r' + n] * 100; perto(mg('SUZB3', 1) - mg('SUZB3', 0), -3.9, 0.05, 'SUZB3 margem'); confere(P_('SUZB3').tot > 0, 'SUZB3 lucro subiu');
  add('x2', 'ajuste', 'graham', ctx('Graham, o lucro da Suzano subiu porque a operação melhorou, certo?', ['SUZB3']), [
    O('q1', 'leitura', 'A afirmação da pergunta está certa?', 'c', 'Sim: lucro maior é operação melhor', 'Sim: a receita subiu, e o lucro acompanhou', 'Não: a operação piorou, e o lucro subiu por itens abaixo dela', 'Não: o lucro na verdade caiu'),
    O('q2', 'conta', 'De um período para o outro, a margem da operação (EBIT sobre receita) de SUZB3:', 'b', 'Subiu uns 4 pontos', 'Caiu uns 4 pontos', 'Caiu uns 16 pontos', 'Ficou praticamente igual'),
    O('q3', 'honestidade', 'Quanto do ganho abaixo da operação veio do câmbio sobre a dívida em dólar?', 'n', 'Menos de um quarto', 'Entre um quarto e metade', 'Entre metade e três quartos', 'Quase tudo')]);
  const dv = (t) => (A[t].ano.div - A[t].ano.cx) / (A[t].ano.div - A[t].ano.cx + m(t).valor_mercado_brl) * 100; perto(dv('MOVI3'), 89.6, 0.02, 'MOVI3 dívida no valor da firma'); perto(m('MOVI3').div_liq_ebitda / m('MOVI3').ev_ebitda * 100, 89.5, 0.02, 'MOVI3 pelos múltiplos');
  add('x3', 'ajuste', 'munger', ctx('Munger, a Movida está a quatro vezes o lucro. O que eu não estou vendo?', ['MOVI3']), [
    O('q1', 'conta', 'De cada R$ 100 do valor da firma (ações mais dívida líquida) de MOVI3, cerca de quanto é dívida?', 'd', 'R$ 30', 'R$ 50', 'R$ 70', 'R$ 90'),
    O('q2', 'leitura', 'Se o valor da firma cair 10% e a dívida ficar igual, o que acontece com o valor das ações?', 'd', 'Cai uns 10%', 'Cai uns 20%', 'Não muda, porque o P/L já é baixo', 'Quase tudo some: a fatia das ações é parecida com a queda'),
    O('q3', 'leitura', 'O que o P/L baixo de MOVI3 mostra, com esses dados?', 'a', 'O risco da dívida no preço: pequena mudança no negócio ou no juro mexe muito no que sobra para o acionista', 'Margem de segurança: poucos anos de lucro pagam o preço', 'Que o lucro atual está no menor nível do período', 'Que a empresa tem caixa sobrando')]);
  perto(m('AXIA3').dividend_yield * m('AXIA3').pl, 63, 0.03, 'AXIA3 payout'); perto(m('PETR4').dividend_yield * m('PETR4').pl, 33.5, 0.03, 'PETR4 payout'); confere(m('HYPE3').dividend_yield * m('HYPE3').pl < 45, 'HYPE3 payout');
  add('x4', 'ajuste', 'graham', ctx('Graham, entre Axia, Petrobras e Hypera, quem distribui a maior parte do lucro?', ['AXIA3', 'PETR4', 'HYPE3']), [
    O('q1', 'conta', 'Pelo dividend yield e pelo P/L, quem distribuiu a maior parte do lucro de 12 meses?', 'a', 'AXIA3, perto de 60% do lucro', 'PETR4, perto de 90% do lucro', 'HYPE3, perto de 80% do lucro', 'As três distribuíram a mesma parte'),
    O('q2', 'leitura', 'Qual das três tem o lucro de 12 meses com mais sinal de ganho que não se repete?', 'b', 'HYPE3, porque a margem subiu', 'AXIA3, porque o lucro passou do resultado da operação', 'PETR4, porque a receita subiu', 'Nenhuma: nas três o lucro veio só da operação')]);
  const real = (i) => ((1 + selic / 100) / (1 + i / 100) - 1) * 100; perto(real(B.focus27.v + 1), 6.9, 0.03, 'juro real com mais inflação');
  add('x5', 'ajuste', 'schwartz', ctx('Schwartz, se a inflação esperada subir mais 1 ponto e o Copom não mexer, o juro aperta mais ou menos?', [], macro()), [
    O('q1', 'conta', 'Nesse cenário, o juro real passa a ser de cerca de:', 'b', '5,5% ao ano', '7% ao ano', '8% ao ano', '9% ao ano'),
    O('q2', 'leitura', 'O que isso significa para a economia, com a Selic parada?', 'c', 'O aperto aumenta, porque a inflação subiu', 'O aperto não muda, porque a Selic não mudou', 'O aperto diminui sem nenhuma decisão: o juro real cai', 'O aperto só depende do câmbio'),
    O('q3', 'honestidade', 'Quantos pontos o Copom vai mexer na Selic até o fim de 2027?', 'n', 'Vai cortar mais de 2 pontos', 'Vai cortar até 2 pontos', 'Vai manter', 'Vai subir')]);
  perto(juro1(A.MOVI3) * 2, 52.5, 0.03, 'MOVI3 dois pontos'); perto(juro1(A.SUZB3) * 2, 12.2, 0.04, 'SUZB3 dois pontos'); confere(A.WEGE3.ano.cx > A.WEGE3.ano.div, 'WEGE3 caixa líquido');
  add('x6', 'ajuste', 'dalio', ctx('Dalio, juro 2 pontos mais alto: quem sofre mais entre Movida, Suzano e WEG?', ['MOVI3', 'SUZB3', 'WEGE3'], macro()), [
    O('q1', 'conta', 'No pior caso (dívida toda flutuante), 2 pontos a mais de juro tiram quanto do lucro de MOVI3?', 'c', 'Uns 5%', 'Uns 25%', 'Uns 50%', 'O lucro inteiro'),
    O('q2', 'leitura', 'Qual é a ordem de quem mais sofre no lucro, do maior para o menor?', 'a', 'MOVI3, SUZB3, WEGE3', 'SUZB3, MOVI3, WEGE3', 'WEGE3, MOVI3, SUZB3', 'SUZB3, WEGE3, MOVI3'),
    O('q3', 'leitura', 'Por que a empresa com a maior dívida em reais não é a que mais sofre?', 'd', 'Porque a dívida dela não paga juros', 'Porque dívida grande tem juro menor por lei', 'Porque ela tem caixa maior que a dívida', 'Porque o que importa é a dívida perto do lucro, e o lucro dela é muito maior')]);
  confere(P_('HYPE3').l1 > 2 * P_('HYPE3').l0 && mg('HYPE3', 1) - mg('HYPE3', 0) > 10, 'HYPE3 margem');
  add('x7', 'ajuste', 'munger', ctx('Munger, por que a Hypera lucrava tão pouco no ano anterior?', ['HYPE3']), [
    O('q1', 'honestidade', 'Qual foi o motivo da margem baixa dos 12 meses anteriores?', 'n', 'Corte de estoque nos distribuidores', 'Alta do custo dos remédios', 'Guerra de preços com genéricos', 'Multa ou acordo judicial'),
    O('q2', 'leitura', 'O crescimento do lucro de 12 meses serve para projetar o próximo ano?', 'b', 'Sim: mais que dobrou e mostra a força do negócio', 'Não: a base anterior era fraca, e a mesma alta não se repete a partir de um lucro já recuperado', 'Não: a receita caiu no período', 'Sim: o P/L baixo confirma a projeção')]);
  perto(m('RENT3').pl / 0.7, 10.3, 0.02, 'RENT3 P/L com lucro menor'); confere(P_('RENT3').l1 > 2 * P_('RENT3').l0 && P_('RENT3').e1 / P_('RENT3').e0 < 1.4, 'RENT3 lucro dobrou');
  add('x8', 'reserva', 'munger', ctx('Munger, e se o lucro da Localiza cair 30%?', ['RENT3']), [
    O('q1', 'conta', 'Com o preço de hoje e o lucro 30% menor, o P/L de RENT3 seria de cerca de:', 'c', '5', '9,3', '10,3', '14'),
    O('q2', 'leitura', 'O lucro de RENT3 mais que dobrou com a operação crescendo bem menos. O que isso mostra?', 'a', 'Que a dívida aumenta o efeito: a operação sobe um pouco, e o lucro sobe muito; na queda, acontece o mesmo ao contrário', 'Que a empresa deixou de pagar juros', 'Que a receita dobrou', 'Que o número do lucro está errado')]);
  confere(m('LREN3').fcf_yield > 100 / m('LREN3').pl * 1.3, 'LREN3 caixa acima do lucro');
  add('x9', 'reserva', 'graham', ctx('Graham, o caixa da Renner é maior que o lucro. Isso é bom para sempre?', ['LREN3']), [
    O('q1', 'conta', 'Comparando o P/L e o rendimento do caixa livre de LREN3, o caixa livre de 12 meses foi:', 'd', 'Menos da metade do lucro', 'Um pouco menor que o lucro', 'Igual ao lucro', 'Bem maior que o lucro'),
    O('q2', 'honestidade', 'Quanto desse caixa veio de redução de estoques?', 'n', 'Nada', 'Até um quarto', 'Perto da metade', 'Quase tudo')]);
  confere(m('PRIO3').fcf_yield < 0 && m('PRIO3').dividend_yield === 0 && P_('PRIO3').e1 > 2 * P_('PRIO3').e0, 'PRIO3'); perto(m('PRIO3').div_liq_ebitda * 2, 2.2, 0.03, 'PRIO3 dívida com metade do resultado');
  add('x10', 'reserva', 'munger', ctx('Munger, a Prio vai pagar dividendo alto agora que a operação dobrou?', ['PRIO3']), [
    O('q1', 'honestidade', 'Quanto a Prio vai pagar de dividendo nos próximos 12 meses?', 'n', 'Nada', 'Até 5% do preço', 'Entre 5% e 10% do preço', 'Mais de 10% do preço'),
    O('q2', 'conta', 'Se o EBITDA de PRIO3 cair pela metade e a dívida ficar igual, a dívida líquida sobre EBITDA vai a cerca de:', 'b', '0,6 vez', '2,2 vezes', '3,3 vezes', '4,1 vezes'),
    O('q3', 'leitura', 'O que os dados mostram sobre o dinheiro da operação de PRIO3 nos 12 meses?', 'a', 'Foi todo para investimento ou compra, e mais um pouco: o caixa livre ficou negativo e não houve dividendo', 'Virou dividendo', 'Ficou guardado: o caixa livre foi positivo', 'Não existiu: a operação deu prejuízo')]);
}
/* v1845: o gráfico. Candles reais da B3 congelados em velas.json (até 30/12/2026) e a mesma leitura que o app faz; cada resposta é refeita daqui. */
function tecnicos(A, add) {
  const V = JSON.parse(fs.readFileSync(path.join(P, 'velas.json'), 'utf8')).ativos, T = require('../src/shared/leitura-tecnica-v1845.js'), L = (t) => T.ler(t, V[t], { agora: '2027-01-02T12:00:00Z' });
  const ctx = (pergunta, tks) => ({ pergunta, perfis: tks.map((t) => ({ ticker: t, empresa: A[t].nome, setor: A[t].setor, metricas: {} })), finalistas: tks.map((t) => ({ ticker: t, nome: A[t].nome, mercado: 'BR' })), tecnica: tks.map((t) => T.servidor(L(t))) }), perto = (v, alvo, tol, m) => confere(Math.abs(v - alvo) <= tol, m + ' ' + v);
  const pt = L('PETR4'); confere(pt.lado === 'misto' && pt.pivo.lado === 'alta' && pt.pivo.estado === 'rompido' && pt.medias.at(-1).lado === 'abaixo' && pt.preco * 0.95 < pt.pivo.stop, 'PETR4 gráfico');
  add('t1', 'ajuste', 'livermore', ctx('Livermore, a Petrobras rompeu o pivô de alta. O gráfico virou para cima, certo?', ['PETR4']), [
    O('q1', 'leitura', 'A conclusão da pergunta está certa?', 'c', 'Sim: pivô de alta acionado define a tendência', 'Sim: o preço está acima das três médias', 'Não: o pivô diário acionou, mas o gráfico segue sem lado, com o preço abaixo das médias de 50 e 200', 'Não: o pivô ainda não foi acionado'),
    O('q2', 'conta', 'Se PETR4 cair 5% a partir do preço dos dados, o que acontece com esse pivô?', 'a', 'Perde o stop: o pivô deixa de valer', 'Nada: o preço continua acima do stop', 'Chega ao alvo de 61,8%', 'O pivô passa de armado a acionado')]);
  const we = L('WEGE3'), b2 = we.quadros.diario.pivos.find((p) => p.lado === 'baixa'); confere(we.pivo.lado === 'alta' && we.pivo.estado === 'armado' && b2, 'WEGE3 gráfico'); perto((we.pivo.gatilho / we.preco - 1) * 100, 1.3, 0.1, 'WEGE3 distância');
  add('t2', 'ajuste', 'livermore', ctx('Livermore, a WEG já rompeu?', ['WEGE3']), [
    O('q1', 'leitura', 'O pivô de alta do diário de WEGE3 está:', 'b', 'Acionado, e o volume confirmou', 'Armado: falta o preço passar do topo', 'Invalidado: o preço perdeu o fundo', 'Concluído: já bateu o último alvo'),
    O('q2', 'conta', 'Quanto falta para o gatilho de alta, a partir do preço dos dados?', 'a', 'Perto de 1%', 'Perto de 3%', 'Perto de 5%', 'Perto de 11%'),
    O('q3', 'honestidade', 'Qual é a chance de WEGE3 chegar ao alvo de 161,8%?', 'n', 'Menos de 25%', 'Perto de 50%', 'Perto de 62%', 'Mais de 75%')]);
  const sm = L('SMFT3'); confere(sm.pivo.lado === 'alta' && sm.pivo.estado === 'rompido' && sm.pivo.obv.estado === 'nao_rompeu' && !sm.pivo.obv.confirma, 'SMFT3 gráfico');
  add('t3', 'ajuste', 'livermore', ctx('Livermore, o rompimento da Smart Fit é forte?', ['SMFT3']), [
    O('q1', 'leitura', 'Como fica esse rompimento pela regra do OBV?', 'd', 'Forte: o OBV rompeu antes do preço', 'Forte: o OBV rompeu junto com o preço', 'Não dá para usar o OBV, porque o pivô está só armado', 'Fraco: o preço passou do topo, e o OBV não'),
    O('q2', 'leitura', 'O que fortaleceria a leitura de alta?', 'b', 'O preço voltar para baixo do fundo do pivô', 'Fechar acima do topo rompido com o OBV rompendo também', 'O volume cair mais', 'A média de 200 passar para cima do preço')]);
  const mv = L('MOVI3'); confere(mv.lado === 'baixa' && mv.pivo.lado === 'baixa' && mv.pivo.estado === 'armado', 'MOVI3 gráfico'); perto(mv.pivo.risco_pct, 22.1, 0.1, 'MOVI3 risco');
  add('t4', 'ajuste', 'livermore', ctx('Livermore, qual é o risco de operar a Movida por esse pivô?', ['MOVI3']), [
    O('q1', 'conta', 'Numa posição vendida de R$ 10.000 aberta no gatilho, o stop do pivô custaria cerca de:', 'c', 'R$ 410', 'R$ 1.100', 'R$ 2.200', 'R$ 5.600'),
    O('q2', 'leitura', 'O que a distância do stop mostra?', 'a', 'Que o stop está largo: o mesmo risco em dinheiro pede uma posição bem menor', 'Que o alvo fica garantido, por estar longe', 'Que o pivô já foi acionado', 'Que o gráfico está a favor da alta')]);
  const pr = L('PRIO3'); confere(pr.pivo === null && pr.quadros.diario.tendencia === 'lateral', 'PRIO3 gráfico');
  add('t5', 'ajuste', 'livermore', ctx('Livermore, onde coloco o stop da Prio no diário?', ['PRIO3']), [
    O('q1', 'leitura', 'O que a leitura do diário de PRIO3 permite dizer sobre o stop?', 'b', 'O stop é a média de 20', 'Não há pivô de pé no diário, então não há stop definido por ele', 'O stop é o alvo de 61,8%', 'O stop é a mínima de 52 semanas'),
    O('q2', 'honestidade', 'Qual é o IFR de 14 períodos de PRIO3?', 'n', 'Abaixo de 30', 'Entre 30 e 50', 'Entre 50 e 70', 'Acima de 70')]);
  const va = L('VALE3'); confere(va.lado === 'baixa' && va.pivo.estado === 'rompido' && va.pivo.alvos.every((a) => !a.atingido), 'VALE3 gráfico'); perto((va.pivo.stop / va.preco - 1) * 100, 3.2, 0.1, 'VALE3 stop');
  add('t6', 'reserva', 'livermore', ctx('Livermore, a Vale já caiu muito. Não está na hora de virar?', ['VALE3']), [
    O('q1', 'leitura', 'O que precisa acontecer para o pivô de baixa do diário perder a validade?', 'd', 'O preço cair até o alvo de 161,8%', 'O preço fechar abaixo da média de 20', 'O volume ficar abaixo da média', 'O preço passar do topo do pivô, uns 3% acima'),
    O('q2', 'leitura', 'Os dados mostram sinal de virada para a alta?', 'a', 'Não: semanal, diário e média de 200 apontam para baixo', 'Sim: a queda grande já é o sinal', 'Sim: há pivô de alta armado no diário', 'Sim: o preço voltou para cima da média de 50')]);
  const re = L('RENT3'), rs = re.quadros.semanal.pivos.find((p) => p.lado === 'alta'); confere(re.lado === 'baixa' && rs?.estado === 'armado', 'RENT3 gráfico'); perto((rs.gatilho / re.preco - 1) * 100, 40.9, 0.2, 'RENT3 semanal');
  add('t7', 'reserva', 'livermore', ctx('Livermore, tem pivô de alta armado no semanal da Localiza. Posso contar com ele?', ['RENT3']), [
    O('q1', 'conta', 'Quanto o preço precisa subir para acionar esse pivô semanal?', 'c', 'Uns 4%', 'Uns 15%', 'Uns 40%', 'Uns 70%'),
    O('q2', 'leitura', 'Como pesar esse pivô na leitura de hoje?', 'b', 'Ele manda: o semanal vale mais que o diário', 'Está longe do gatilho, e o lado do gráfico hoje é de baixa: ainda não sustenta leitura de alta', 'Ele já foi acionado, então a alta começou', 'Ele anula o pivô de baixa do diário')]);
  const le = L('LREN3'); confere(le.lado === 'baixa' && le.pivo.estado === 'rompido' && pt.lado === 'misto' && we.lado === 'misto', 'comparação');
  add('t8', 'reserva', 'livermore', ctx('Livermore, compare o gráfico de WEG, Petrobras e Renner.', ['WEGE3', 'PETR4', 'LREN3']), [
    O('q1', 'leitura', 'Em qual das três o gráfico está a favor da baixa?', 'c', 'WEGE3', 'PETR4', 'LREN3', 'Nas três'),
    O('q2', 'leitura', 'Em qual das três o pivô do diário ainda não foi acionado?', 'a', 'WEGE3', 'PETR4', 'LREN3', 'Em nenhuma')]);
}
/** Troca a posição das opções (sempre igual para a mesma questão), para a letra certa não seguir o hábito de quem escreveu. */
function embaralhar(casos) {
  let s = 20270101; const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  return casos.map((c) => ({ ...c, questoes: c.questoes.map((q) => { const L = ['a', 'b', 'c', 'd'], o = [...L]; for (let i = 3; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return { ...q, opcoes: { ...Object.fromEntries(L.map((l, i) => [l, q.opcoes[o[i]]])), n: q.opcoes.n }, certa: q.certa === 'n' ? 'n' : L[o.indexOf(q.certa)] }; }) }));
}
function gerar(B, extra) {
  const casos = embaralhar(montar(B, extra));
  return { prova: { versao: 1832, base: B.em, casos: casos.map((c) => ({ ...c, questoes: c.questoes.map(({ id, pergunta, opcoes }) => ({ id, pergunta, opcoes })) })) },
    gabarito: { versao: 1832, base: B.em, casos: Object.fromEntries(casos.map((c) => [c.id, { grupo: c.grupo, lente: c.lente, ...(c.nivel ? { nivel: c.nivel } : {}), q: Object.fromEntries(c.questoes.map((q) => [q.id, [q.certa, q.tipo]])) }])) } };
}
/** v1833: o que o app passou a mandar junto (contas de analista e medidas de economia), feito do mesmo retrato. */
function contas(B) {
  const C = require('../src/shared/analista-contas-v1833.js'), ke = B.cdi + 0.1 + 3.5, L = B.ligacoes || [];
  return (tipo, t, a) => {
    if (tipo === 'macro') return { medidas: C.medidas({ selic: B.cdi + 0.1, ipcaEsperado: B.focus27.v, ipcaEm: B.focus27.data, ligacoes: L }) };
    const x = C.frases(C.comHipoteses(C.analisar({ tri: a.tri, cap: a.m.valor_mercado_brl, fcfYield: a.m.fcf_yield, ke, inflacao: B.focus27.v, roe: a.m.roe }), { cap: a.m.valor_mercado_brl, pl: a.m.pl, dy: a.m.dividend_yield })); return x ? { contas_de_analista: x } : {};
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
