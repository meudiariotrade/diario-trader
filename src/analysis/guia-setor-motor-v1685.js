/* v1685 — Guia por setor: o número que importa, o que engana e o caso da própria empresa.
 * Função pura (sem rede e sem tela): roda no app e no coletor scripts/guia-setor.cjs, que gera os selos dos Rankings.
 * Série anual por empresa, em milhões da moeda do balanço:
 *  rec receita · cpv custo das vendas · luc lucro · ebit · jur despesa financeira · da depreciação · fco caixa operacional
 *  cap investimento (capex) · dvd dividendos pagos · at ativo · pl patrimônio · div dívida bruta · cx caixa · est estoque
 *  recb a receber · forn fornecedores · ac ações (milhões)
 *  bancos: pdd perda de crédito do ano · cart carteira · prov provisão · nii margem de juros · nie despesas · wo baixas líquidas
 *  seguros: rcs receita de seguro · dcs despesa de seguro · sin sinistros · aqc comissões · adm administrativas · prem prêmio ganho
 *  software: sbc pagamento em ações · imóveis: dre depreciação · gan ganho com vendas · imp baixa de valor */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.DiarioGuiaSetorMotor = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';
  const ok = (x) => typeof x === 'number' && Number.isFinite(x);
  const dv = (a, b) => (ok(a) && ok(b) && b > 0 ? a / b : null);
  const pc = (a, b) => { const r = dv(a, b); return r === null ? null : r * 100; };
  const N = (v, c = 1) => (ok(v) ? v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }) : '—');
  const P = (v, c = 1) => (ok(v) ? N(v, c) + '%' : '—');
  const X = (v, c = 1) => (ok(v) ? N(v, c) + 'x' : '—');
  const S = (v, c = 1) => (ok(v) ? (v > 0 ? '+' : '') + N(v, c) + '%' : '—');
  const media = (l) => { const a = l.filter(ok); return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; };
  const mediana = (l) => { const a = l.filter(ok).sort((x, y) => x - y); if (!a.length) return null; const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
  const sem = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  /* ---------- teoria (texto próprio) ---------- */
  const G = {
    bancos: { nome: 'Bancos', olhar: 'Calote e reservas', engana: 'Dívida sobre patrimônio',
      como: ['Banco vende dinheiro: capta barato, empresta caro e fica com a diferença. O lucro depende de duas coisas: o tamanho dessa diferença e quantos clientes deixam de pagar.', 'Depósito aparece no balanço como dívida, mas é a mercadoria do banco. Por isso as contas de endividamento usadas em outras empresas não servem aqui.'],
      ratios: [['Calote (inadimplência)', 'Parte da carteira com parcela vencida. Subindo por vários trimestres, o lucro futuro já está comprometido.'], ['Reserva para perdas', 'Quanto o banco já separou para cobrir calotes, em % da carteira. Reserva caindo com calote subindo é sinal ruim.'], ['Custo do crédito', 'Perda lançada no ano dividida pela carteira. Mostra o preço de ter emprestado mal.'], ['Eficiência', 'Quanto gasta para ganhar cada R$ 100. Menor é melhor.'], ['Basileia e capital principal', 'Colchão próprio contra perdas. É o que separa um ano ruim de um problema sério.']],
      formula: 'ROE = retorno sobre ativos × (ativos ÷ patrimônio)', armadilha: 'ROE alto pode vir de emprestar bem ou só de operar com pouco capital. O segundo caso quebra primeiro quando o calote sobe.',
      onde: 'Calote, reserva e Basileia: Bacen (IF.data) e release trimestral. Perdas de crédito: DFP/ITR na CVM ou 10-K.', regra: 'Veja primeiro como o banco emprestou; depois, quanto ganhou.' },
    seguros: { nome: 'Seguradoras', olhar: 'Índice combinado', engana: 'P/L de um ano só',
      como: ['A seguradora recebe o prêmio hoje e paga o sinistro depois. Ganha de duas formas: cobrando mais do que paga e aplicando o dinheiro enquanto espera.', 'O lucro de um ano depende da sorte com sinistros. Um ano calmo parece ótimo; um evento grande apaga vários anos.'],
      ratios: [['Índice combinado', 'Sinistros, comissões e despesas divididos pelo prêmio. Abaixo de 100%, o seguro dá lucro sozinho.'], ['Sinistralidade', 'Só os sinistros sobre o prêmio. Mostra se a empresa cobra o preço certo pelo risco.'], ['Resultado financeiro', 'Quanto do lucro vem de aplicar o dinheiro dos segurados. Cai junto com a Selic.'], ['ROE de vários anos', 'Média de cinco a dez anos vale mais do que o último número.']],
      formula: 'Índice combinado = (sinistros + comissões + despesas) ÷ prêmio ganho', armadilha: 'P/L baixo logo depois de um ano sem grandes sinistros. O lucro que o formou pode não se repetir.',
      onde: 'Sinistros e prêmios: SUSEP e release. Receita e despesa de seguro: DFP/ITR na CVM ou 10-K.', regra: 'Seguradora se julga por vários anos, nunca por um só.' },
    varejo: { nome: 'Varejo e consumo', olhar: 'Giro de estoque e ciclo de caixa', engana: 'Margem líquida isolada',
      como: ['O varejo ganha pouco em cada venda e compensa vendendo muitas vezes o mesmo estoque. Mercadoria parada é dinheiro parado.', 'Quem recebe do cliente antes de pagar o fornecedor cresce com o dinheiro dos outros. Quem faz o contrário precisa de banco, e sofre com juro alto.'],
      ratios: [['Giro de estoque', 'Quantas vezes o estoque é vendido no ano. Caindo, há risco de promoção para desovar.'], ['Ciclo de caixa', 'Dias de estoque + dias para receber − dias para pagar. Negativo é uma vantagem.'], ['Vendas nas mesmas lojas', 'Crescimento sem contar loja nova. É o que mostra melhora de verdade.'], ['Margem bruta', 'O que sobra depois do custo da mercadoria. Queda seguida indica guerra de preço.']],
      formula: 'Ciclo de caixa = dias de estoque + dias a receber − dias de fornecedor', armadilha: 'Margem líquida baixa não condena um varejista com giro alto. E crescer só abrindo loja não prova que o negócio melhorou.',
      onde: 'Estoque, fornecedores e recebíveis: balanço. Vendas nas mesmas lojas: só no release da empresa.', regra: 'No varejo, girar o estoque pesa mais do que a margem de cada venda.' },
    software: { nome: 'Software e tecnologia', olhar: 'Retenção e caixa livre', engana: 'P/L em plena expansão',
      como: ['Software por assinatura gasta agora para conquistar um cliente que paga por anos. Como a despesa entra na hora e a receita vem aos poucos, o lucro parece menor do que o negócio.', 'O que decide é o cliente ficar e gastar mais com o tempo. Uma diferença pequena na retenção muda tudo em cinco anos.'],
      ratios: [['Retenção líquida', 'Quanto pagam hoje os clientes de um ano atrás. Acima de 100%, a empresa cresce sem cliente novo.'], ['Margem bruta', 'O que sobra depois de entregar o serviço. É o teto da rentabilidade.'], ['Caixa livre', 'Caixa da operação menos investimentos. Costuma vir antes do lucro contábil.'], ['Pagamento em ações', 'É custo de verdade: quem paga é o acionista, por diluição. Desconte do caixa livre.']],
      formula: 'Caixa livre real = caixa operacional − investimento − pagamento em ações', armadilha: 'P/L alto pode punir quem investe para crescer; lucro “ajustado” pode esconder o pagamento em ações.',
      onde: 'Retenção: release e carta aos acionistas (nem toda empresa publica). O resto: 10-K ou DFP.', regra: 'Cliente que fica vale mais do que cliente que chega.' },
    ciclicas: { nome: 'Commodities e cíclicas', olhar: 'Lucro médio do ciclo', engana: 'P/L no pico',
      como: ['Mineradora, petroleira, siderúrgica, papel, frigorífico e fabricante de chip vendem algo cujo preço não controlam. Preço alto multiplica o lucro; preço baixo faz sumir.', 'Por isso o P/L funciona ao contrário: fica baixo quando o lucro está no auge e alto quando o lucro quase acabou.'],
      ratios: [['Margem contra a própria média', 'Compara o ano atual com dez anos da empresa. Muito acima da média é sinal de pico.'], ['P/L normalizado', 'Preço dividido pelo lucro que a empresa teria com a margem de um ano comum.'], ['Retorno médio do ciclo', 'ROIC de vários anos, com altas e baixas. Um ano só não diz nada.'], ['Dívida com EBITDA médio', 'No pico, qualquer dívida parece pequena. Meça com o resultado de um ano normal.'], ['Custo de produção', 'Quem produz mais barato continua lucrando quando o preço cai.']],
      formula: 'Lucro normalizado = receita atual × margem líquida mediana de 10 anos', armadilha: 'P/L baixo com margem recorde. O mercado já espera a queda do lucro.',
      onde: 'Margens de dez anos: DFP/10-K. Custo por tonelada ou barril: relatório de produção.', regra: 'Em cíclica, P/L muito baixo pede cuidado, não pressa.' },
    utilities: { nome: 'Energia, saneamento e infraestrutura', olhar: 'Cobertura de juros', engana: 'Crescimento de vendas',
      como: ['Transmissora, distribuidora, saneamento, telefonia e rodovia têm receita previsível, muitas vezes em contrato ou tarifa regulada. Para construir, se endividam muito.', 'Cobrar crescimento delas é pedir o que não entregam. A pergunta é se o caixa paga juros, investimento e dividendo, nessa ordem.'],
      ratios: [['Cobertura de juros', 'Quantas vezes o lucro operacional paga os juros. Abaixo de 1,5 vez, a folga é pequena.'], ['Dívida líquida ÷ EBITDA', 'Quantos anos de geração de caixa quitariam a dívida.'], ['Dividendo sobre o caixa', 'Se paga mais do que sobra depois dos investimentos, está distribuindo dívida.'], ['Base de ativos', 'É sobre ela que o regulador permite ganhar. Crescendo, a receita futura cresce.']],
      formula: 'Cobertura = lucro operacional (EBIT) ÷ despesa financeira', armadilha: 'Dividendo alto pago com dívida nova. Funciona até o juro subir.',
      onde: 'EBIT, juros e dívida: DFP/ITR ou 10-K. Base regulatória: ANEEL, agência reguladora e release.', regra: 'Primeiro os juros, depois a obra, por último o dividendo.' },
    imoveis: { nome: 'Fundos imobiliários, REITs e shoppings', olhar: 'FFO por cota ou ação', engana: 'Lucro contábil e dividendo isolado',
      como: ['O negócio é ter imóvel e receber aluguel. A contabilidade desconta o prédio todo ano, como se perdesse valor, então o lucro mostra menos do que o caixa.', 'Por isso existe o FFO: lucro mais a depreciação dos imóveis, sem o ganho de vendas. No FII brasileiro, olhe também vacância, preço contra valor patrimonial e qualidade do rendimento.'],
      ratios: [['FFO por cota ou ação', 'O caixa do aluguel para cada cota. Tem de crescer mesmo com emissões.'], ['Preço ÷ FFO', 'É o P/L deste setor.'], ['Vacância e vencimentos', 'Quanto está vazio e quando os contratos acabam.'], ['P/VP', 'No FII, preço contra o valor dos imóveis ou papéis. Muito abaixo de 1 pede explicação.'], ['Emissão de cotas', 'Emitir abaixo do valor patrimonial dilui quem já está dentro.']],
      formula: 'FFO = lucro + depreciação dos imóveis − ganho com vendas', armadilha: 'Rendimento muito alto pode ser venda de imóvel, inflação passageira ou risco de calote, e não aluguel.',
      onde: 'FII: informes mensais e trimestrais na CVM. REIT: 10-K e suplemento trimestral.', regra: 'Siga o caixa por cota, não o lucro nem o último rendimento.' },
    geral: { nome: 'Indústria, saúde e serviços', olhar: 'Retorno do capital e caixa', engana: 'Lucro ajustado',
      como: ['Fábrica, hospital, escola, locadora ou prestador de serviço ganham quando investem R$ 1 e recebem de volta bem mais do que custa esse dinheiro.', 'Lucro é opinião do contador; caixa é fato. Uma empresa boa transforma a maior parte do lucro em caixa ao longo dos anos.'],
      ratios: [['ROIC', 'Lucro operacional depois de impostos sobre o capital investido. Precisa ficar acima do custo do dinheiro.'], ['Conversão em caixa', 'Caixa operacional dividido pelo lucro. Abaixo de 1 por anos seguidos merece investigação.'], ['Investimento ÷ depreciação', 'Acima de 1, a empresa cresce; muito abaixo, pode estar deixando envelhecer.'], ['Dívida líquida ÷ EBITDA', 'Folga para atravessar um ano ruim.']],
      formula: 'ROIC = EBIT × (1 − imposto) ÷ (patrimônio + dívida líquida)', armadilha: 'EBITDA “ajustado” que exclui sempre as mesmas despesas “não recorrentes”.',
      onde: 'Tudo no DFP/ITR (CVM) ou 10-K, com atenção às notas explicativas.', regra: 'Lucro que não vira caixa precisa de explicação.' },
  };

  /* Holding: o lucro vem das empresas de que é dona, sem passar pelo caixa. Locadora: a compra de frota entra no caixa da operação. */
  const HOLDING = /^(ITSA|BRAP|MOAR|PEAB|PPAR|SIMH|NEMO|GOAU)\d/, LOCADORA = /^(RENT|VAMO|MOVI|MILS|ARML)\d/;
  /* Código SIC engana nestes: gases, tratamento e peças de avião têm margem estável, não de ciclo. */
  const SIC_GERAL = /^(LIN|APD|ECL|SHW|PPG|HWM|AIP|AAOI)$/;

  /* ---------- qual guia vale para o ativo ---------- */
  function setorDe({ ticker = '', mercado = 'BR', sic = '', setor = '', segmento = '', classe = '' } = {}) {
    const tk = String(ticker).toUpperCase(), t = sem(setor + ' ' + segmento), n = Number(sic) || 0;
    if (classe === 'fii') return 'imoveis';
    if (mercado === 'US' && SIC_GERAL.test(tk)) return 'geral';
    if (mercado === 'US' && n) {
      if (n === 6798 || n === 6512 || n === 6513) return 'imoveis';
      if ((n >= 6020 && n <= 6199) && !/^(V|MA|PYPL|AXP|COF|SYF|XYZ|FIS|SPGI|MCO)$/.test(tk)) return n === 6199 ? 'geral' : 'bancos';
      if (/^(AXP|COF|SYF|GS|MS)$/.test(tk)) return 'bancos';
      if (n >= 6300 && n < 6411) return 'seguros';
      if (n >= 7370 && n <= 7374) return 'software';
      if (n >= 4800 && n < 5000) return n === 4953 || n === 4955 ? 'geral' : n >= 4820 && n < 4900 && n !== 4899 && !/^(T|VZ|TMUS|CMCSA|CHTR)$/.test(tk) ? 'geral' : 'utilities';
      if (n >= 1000 && n < 1500) return 'ciclicas';
      if ([2911, 2800, 2810, 2820, 2821, 2851, 2860, 2870, 2890, 3310, 3312, 3317, 3330, 3334, 3350, 3570, 3572, 3674, 3711, 4400, 4412, 4512, 2600, 2611, 2621, 2631, 2421].includes(n)) return n === 3570 ? 'geral' : 'ciclicas';
      if ((n >= 2000 && n < 2200) || (n >= 2300 && n < 2400) || (n >= 2840 && n <= 2844) || n === 3021 || (n >= 5000 && n < 6000)) return n >= 5810 && n < 5820 ? 'geral' : 'varejo';
      return 'geral';
    }
    if (/seguradora|seguros|resseguro|previdencia e seguros/.test(t) || /^(BBSE|CXSE|PSSA|IRBR|WIZC)3/.test(tk)) return /^WIZC/.test(tk) ? 'geral' : 'seguros';
    if (/\bbancos?\b/.test(t) && !/bolsa/.test(t)) return 'bancos';
    if (/exploracao de imoveis|shopping/.test(t) || /^(MULT|ALOS|IGTI|LOGG|SYNE|HBRE)/.test(tk)) return 'imoveis';
    if (/energia eletrica|agua e saneamento|saneamento|telecomunicac|exploracao de rodovias|gas\b.*(distribui|canalizado)|\/ gas\b/.test(t) && !/petroleo/.test(t)) return 'utilities';
    if (/petroleo|mineracao|minerais|extracao mineral|siderurg|metalurg|papel|celulose|madeira|petroquim|quimicos|fertilizante|agropecuaria|agricultura|acucar|carnes|transporte aereo|exploracao.*refino/.test(t)) return 'ciclicas';
    if (/programas e servicos|computadores|software|tecnologia da informacao|comunicacao e informatica/.test(t)) return 'software';
    if (/comercio|varejo|tecidos|vestuario|calcados|alimentos processados|alimentos diversos|bebidas|uso pessoal|utilidades domesticas|eletrodomest|\balimentos\b/.test(t)) return 'varejo';
    if (/rodovia|concessao/.test(t)) return 'utilities';
    return 'geral';
  }

  /* ---------- contas por ano ---------- */
  function preparar(emp) {
    const a = emp?.a || {}, anos = Object.keys(a).sort();
    return anos.map((y, i) => {
      const v = a[y], p = a[anos[i - 1]] && +anos[i - 1] === +y - 1 ? a[anos[i - 1]] : null;
      const m = (k) => (ok(v[k]) && ok(p?.[k]) ? (v[k] + p[k]) / 2 : v[k]);
      const dl = ok(v.div) ? v.div - (v.cx || 0) : null, ebitda = ok(v.ebit) && ok(v.da) ? v.ebit + v.da : null, inv = ok(v.pl) && dl !== null ? v.pl + dl : null;
      const rcs = v.rcs ?? v.prem, comb = ok(v.dcs) ? pc(v.dcs, v.rcs) : ok(v.sin) && ok(v.aqc) ? pc(v.sin + v.aqc + (v.adm || 0), v.prem) : null;
      const ffo = ok(v.luc) && ok(v.dre ?? v.da) ? v.luc + (v.dre ?? v.da) - (v.gan || 0) + (v.imp || 0) : null;
      return { y, ...v, dl, ebitda, comb, ffo,
        roe: pc(v.luc, m('pl')), roa: pc(v.luc, m('at')), alav: dv(v.at, v.pl), mb: ok(v.cpv) ? pc(v.rec - v.cpv, v.rec) : null, me: pc(v.ebit, v.rec), ml: pc(v.luc, v.rec),
        custo: pc(v.pdd, m('cart')), res: pc(v.prov, v.cart), efi: pc(v.nie, v.rec), nim: pc(v.nii, m('at')), wo_p: pc(v.wo, m('cart')),
        sinp: pc(v.sin, rcs), ffoA: dv(ffo, v.ac), lpa: dv(v.luc, v.ac),
        dEst: ok(v.cpv) ? dv(v.est * 365, v.cpv) : null, dRec: dv(v.recb * 365, v.rec), dFor: ok(v.cpv) ? dv(v.forn * 365, v.cpv) : null, giro: dv(v.cpv, v.est),
        cob: dv(v.ebit, v.jur), dle: dl !== null && ebitda > 0 ? dl / ebitda : null, fcl: ok(v.fco) && ok(v.cap) ? v.fco - v.cap : null,
        roic: ok(v.ebit) && inv > 0 ? (v.ebit * 0.7 / inv) * 100 : null, conv: v.luc > 0 ? dv(v.fco, v.luc) : null,
        cres: p && p.rec > 0 && ok(v.rec) ? (v.rec / p.rec - 1) * 100 : null, cEst: p && p.est > 0 && ok(v.est) ? (v.est / p.est - 1) * 100 : null };
    });
  }
  const ultimoCom = (L, k) => { for (let i = L.length - 1; i >= 0; i--) if (ok(L[i][k])) return L[i]; return null; };
  const ciclo = (x) => (ok(x.dEst) && ok(x.dRec) && ok(x.dFor) ? x.dEst + x.dRec - x.dFor : null);

  /** Pico ou fundo de ciclo: margem líquida do último ano contra a mediana da própria empresa (mín. 6 anos). */
  function posicaoCiclo(L) {
    const val = L.filter((x) => ok(x.ml) && x.rec > 0); if (val.length < 6) return null;
    const u = val.at(-1), ant = val.map((x) => x.ml), med = mediana(ant), max = Math.max(...ant), min = Math.min(...ant);
    const norm = med > 0 ? u.rec * med / 100 : null, razao = norm > 0 && u.luc > 0 ? u.luc / norm : null;
    const acima = ant.filter((x) => x > u.ml).length;
    const fase = u.ml > 0 && med > 0 && u.ml >= med * 1.5 ? (acima <= 2 ? 'pico' : 'alto') : u.ml <= 0 || (med > 0 && u.ml <= med * 0.5) ? 'fundo' : 'meio';
    return { fase, atual: u.ml, med, max, min, norm, razao, anos: val.length, y: u.y };
  }

  /** Selo dos Rankings: quando o P/L (ou o dividendo) leva a uma leitura errada. */
  function selo(id, emp, tk = '') {
    const L = preparar(emp); if (!L.length) return null; const u = L.at(-1);
    if (id === 'ciclicas') {
      const c = posicaoCiclo(L); if (!c || c.fase === 'meio') return null;
      if (c.fase !== 'fundo') return { t: 'pico', r: +c.razao?.toFixed(2) || null, x: 'Margem de ' + P(c.atual) + ' em ' + c.y + ', contra ' + P(c.med) + ' num ano comum (mediana de ' + c.anos + ' anos). O P/L baixo ' + (c.fase === 'pico' ? 'pode ser topo de ciclo.' : 'conta com um lucro acima do comum.') };
      return { t: 'fundo', x: 'Margem de ' + P(c.atual) + ' em ' + c.y + ', contra ' + P(c.med) + ' num ano comum. O P/L alto ou negativo pode ser fundo de ciclo.' };
    }
    if (id === 'bancos') { const a = u.alav, r = media(L.slice(-3).map((x) => x.roa)); if (a >= 15 && r !== null && r < 1) return { t: 'alav', x: 'ROE apoiado em alavancagem: ' + X(a, 0) + ' o patrimônio em ativos, com retorno sobre ativos de ' + P(r, 2) + '.' }; return null; }
    if (id === 'utilities') { const l = L.slice(-3).filter((x) => ok(x.dvd) && ok(x.fcl)); const d = l.reduce((s, x) => s + x.dvd, 0), f = l.reduce((s, x) => s + x.fcl, 0); if (l.length === 3 && d > 0 && f < d * 0.6) return { t: 'divida', x: 'Em 3 anos pagou ' + N(d / 1000) + ' bi em dividendos e sobrou ' + N(f / 1000) + ' bi de caixa livre: parte do dividendo veio de dívida ou caixa.' }; return null; }
    if (id === 'imoveis') { if (ok(u.ffo) && u.luc > 0 && u.ffo > u.luc * 1.6) return { t: 'ffo', x: 'O FFO é ' + X(u.ffo / u.luc) + ' o lucro contábil: aqui o P/L faz parecer mais caro. Use preço ÷ FFO.' }; return null; }
    if ((id === 'geral' || id === 'varejo' || id === 'software') && !HOLDING.test(tk) && !LOCADORA.test(tk)) { const l = L.slice(-3).filter((x) => ok(x.fco) && ok(x.luc)); const f = l.reduce((s, x) => s + x.fco, 0), g = l.reduce((s, x) => s + x.luc, 0); if (l.length === 3 && g > 0 && f < g * 0.5) return { t: 'caixa', x: 'Em 3 anos o lucro somou ' + N(g / 1000) + ' bi e só ' + N(f / 1000) + ' bi viraram caixa. Descubra o motivo (estoque, obra, prazo de venda) antes de confiar no P/L.' }; }
    return null;
  }

  /* ---------- caso da empresa ---------- */
  const k = (v, t, s) => ({ v, t, s }), q = (p, r, x) => ({ p, r, x });
  const sn = (c) => (c === null || c === undefined ? 'sem' : c ? 'sim' : 'nao');
  const barras = (L, campos, nomes, fmt, legenda, extra = {}) => { const it = L.filter((x) => campos.some((c) => ok(x[c]))).slice(-10).map((x) => ({ x: x.y, v: campos.map((c) => (ok(x[c]) ? x[c] : null)) })); return it.length >= 2 && +L.at(-1).y - +it.at(-1).x <= 1 ? { itens: it, nomes, fmt, legenda, ...extra } : null; };
  /* Variação em três anos seguidos, terminando no último balanço. Ano faltando = não compara. */
  const tend = (L, c, n = 3) => { const a = L.slice(-n); return a.length === n && a.every((x) => ok(x[c])) && +a.at(-1).y - +a[0].y === n - 1 ? a.at(-1)[c] - a[0][c] : null; };

  /** ctx: { preco, cap (milhões, mesma moeda), pl, pvp, dy, moeda, banco (Bacen), fii } */
  function caso(id, emp, ctx = {}) {
    const L = id === 'imoveis' && ctx.fii ? [] : preparar(emp);
    if (!L.length && !ctx.fii) return null;
    const u = L.at(-1) || {}, a1 = L.at(-2) || {}, M = ctx.moeda || 'R$', bi = (v) => (ok(v) ? (v < 0 ? '−' : '') + M + ' ' + (Math.abs(v) >= 1000 ? N(Math.abs(v) / 1000) + ' bi' : N(Math.abs(v), 0) + ' mi') : '—');
    const r = { id, ano: u.y || null, graf: null, kpis: [], leitura: '', engana: '', seguir: [], perguntas: [], falta: [] };
    if (id === 'bancos') {
      const b = ctx.banco || {}; if (!ok(u.custo) && ok(u.pdd) && b.carteira > 0) { u.custo = u.pdd / b.carteira * 100; r.nota = 'Custo do crédito com a carteira informada ao Bacen.'; }
      const roe = u.roe, calote = b.calote, res = u.res ?? b.reserva, dc = tend(L, 'custo');
      r.graf = barras(L, ['custo'], ['Custo do crédito'], '%', 'Perda de crédito do ano, em % da carteira média') || barras(L, ['roe'], ['ROE'], '%', 'Retorno sobre o patrimônio por ano');
      r.kpis = [ok(calote) ? k(P(calote, 2), 'Calote', 'vencidos há mais de 15 dias, ' + (b.data || 'Bacen')) : k(P(u.wo_p, 2), 'Baixas líquidas', 'sobre a carteira, ' + u.y), k(P(res, 2), 'Reserva para perdas', 'sobre a carteira'), k(P(u.custo, 2), 'Custo do crédito', 'perda do ano ÷ carteira'), k(P(b.eficiencia ?? u.efi, 0), 'Eficiência', 'gasto por 100 de receita'), k(P(b.capital_principal ?? b.basileia ?? u.cet, 1), b.capital_principal ? 'Capital principal' : 'Basileia', b.data ? 'Bacen, ' + b.data : 'fim do período'), k(X(u.alav, 1), 'Ativos ÷ patrimônio', 'balanço anual de ' + u.y), k(P(u.roe), 'ROE', 'balanço anual de ' + u.y), k(P(u.roa, 2), 'Retorno sobre ativos', 'balanço anual de ' + u.y)].filter((x) => x.v !== '—').slice(0, 6);
      r.leitura = ok(u.custo) ? 'Em ' + u.y + ', cada 100 emprestados geraram ' + N(u.custo, 2) + ' de perda' + (ok(a1.custo) ? ' (' + N(a1.custo, 2) + ' no ano anterior)' : '') + '.' + (ok(res) && ok(u.custo) && u.custo > 0 ? ' A reserva equivale a ' + N(res / u.custo, 1) + ' ' + (res / u.custo < 2 ? 'ano' : 'anos') + ' de perda nesse ritmo.' : '') + (dc !== null ? (dc > 0.15 ? ' O custo subiu em três anos: é o primeiro ponto a vigiar.' : dc < -0.15 ? ' O custo caiu em três anos.' : ' O custo ficou estável em três anos.') : '') : 'Retorno sobre patrimônio de ' + P(roe) + ' em ' + u.y + '. O detalhamento de perdas de crédito não veio na demonstração padronizada.';
      r.engana = ok(roe) && ok(u.roa) ? 'Em ' + u.y + ', o ROE de ' + P(roe) + ' saiu de um retorno sobre ativos de ' + P(u.roa, 2) + ' multiplicado por ' + X(u.alav, 1) + ' o patrimônio. Quanto maior essa multiplicação, menor a folga se o calote subir.' : '';
      r.seguir = ['Se o calote sobe por dois trimestres seguidos.', 'Se a reserva acompanha o crescimento da carteira.', 'Quanto capital sobra depois de dividendos e recompras.'];
      r.perguntas = [q('A perda de crédito está controlada?', sn(dc === null ? null : dc <= 0.15), dc === null ? 'Sem três anos comparáveis.' : S(dc, 2).replace('%', ' p.p.') + ' em três anos'), q('A reserva cobre um ano de perdas?', sn(ok(res) && ok(u.custo) ? res >= u.custo : null), ok(res) && ok(u.custo) ? P(res, 2) + ' de reserva contra ' + P(u.custo, 2) + ' de perda' : 'Reserva não detalhada'), q('O retorno vem de emprestar bem, e não só de alavancar?', sn(ok(u.roa) ? u.roa >= 1 : null), 'Retorno sobre ativos de ' + P(u.roa, 2) + ' (1% é uma boa marca)')];
      if (!ok(calote) && !ok(u.wo_p)) r.falta.push('calote por trimestre');
    } else if (id === 'seguros') {
      const S1 = emp.susep, L2 = S1 ? Object.keys(S1.a).sort().map((y) => ({ y, ...S1.a[y], comb: pc(S1.a[y].sin + S1.a[y].com, S1.a[y].prem), sinp: pc(S1.a[y].sin, S1.a[y].prem) })).filter((x) => x.prem > 0) : null;
      const B = L2?.length >= 3 ? L2 : L.filter((x) => ok(x.comb) || ok(x.sinp)), saude = emp.sub === 'saude', campo = !saude && B.some((x) => ok(x.comb)) ? 'comb' : 'sinp', c = B.map((x) => x[campo]).filter(ok), ult = B.at(-1);
      const nomeC = L2 ? 'Sinistros + comissões' : campo === 'comb' ? 'Índice combinado aproximado' : saude ? 'Custo médico' : 'Sinistralidade';
      r.graf = barras(B, [campo], [nomeC], '%', nomeC + ', em % do prêmio' + (S1 ? ' · ' + S1.nome + ' (SUSEP)' : ''), { linha: 100 }) || barras(L, ['roe'], ['ROE'], '%', 'Retorno sobre o patrimônio por ano');
      r.kpis = [k(P(ult?.[campo]), nomeC, ult?.y || ''), k(c.length ? P(Math.max(...c)) : '—', 'Pior ano', c.length ? 'em ' + c.length + ' anos' : ''), k(P(ult?.sinp), 'Sinistralidade', 'sinistros ÷ prêmio'), k(P(u.roe), 'ROE', u.y), k(P(media(L.slice(-10).map((x) => x.roe))), 'ROE médio', Math.min(10, L.length) + ' anos'), k(bi(u.luc), 'Lucro', u.y)];
      r.leitura = c.length >= 3 ? 'Em ' + c.length + ' anos, ' + nomeC.toLowerCase() + ' ficou entre ' + P(Math.min(...c)) + ' e ' + P(Math.max(...c)) + '. ' + (L2 ? 'Faltam aqui as despesas administrativas; some alguns pontos para chegar ao índice combinado.' : campo === 'comb' ? ((c.filter((x) => x < 100).length === 1 ? '1 desses anos ficou' : c.filter((x) => x < 100).length + ' desses anos ficaram') + ' abaixo de 100%, quando o seguro lucra sozinho. É aproximado: soma todas as linhas da empresa, e o número do release pode ser diferente.') : saude ? 'É a parte da mensalidade que virou gasto médico. Subindo, a margem some rápido.' : '') : 'ROE de ' + P(u.roe) + ' em ' + u.y + ' e média de ' + P(media(L.slice(-10).map((x) => x.roe))) + ' no período. ' + 'O índice combinado precisa ser lido no release.';
      r.engana = 'O lucro de ' + u.y + ' foi ' + bi(u.luc) + (L.length >= 5 ? ', contra média de ' + bi(media(L.slice(-5).map((x) => x.luc))) + ' em cinco anos' : '') + '. Se foi um ano calmo em sinistros, o P/L atual mostra o melhor retrato possível.';
      r.seguir = ['Se o índice fica abaixo de 100% também em ano de evento grande.', 'Se reservas de anos anteriores sobram ou precisam de reforço.', 'O resultado financeiro quando o juro cair.'];
      r.perguntas = [q('O seguro deu lucro na maioria dos anos?', sn(campo === 'comb' && !L2 && c.length >= 3 ? c.filter((x) => x < 100).length > c.length / 2 : null), campo === 'comb' && !L2 && c.length >= 3 ? c.filter((x) => x < 100).length + ' de ' + c.length + ' anos abaixo de 100%' : 'Precisa do índice combinado completo'), q('O retorno é estável em vários anos?', sn(L.length >= 5 ? Math.min(...L.slice(-5).map((x) => x.roe ?? -1)) >= 10 : null), 'Pior ROE em 5 anos: ' + P(Math.min(...L.slice(-5).map((x) => x.roe ?? NaN)))), q('Reservas antigas foram suficientes?', 'sem', 'Está na nota de sinistros do relatório anual')];
      r.falta.push('desenvolvimento das reservas');
    } else if (id === 'varejo') {
      const LL = L.map((x) => ({ ...x, cic: ciclo(x) })), z = ultimoCom(LL, 'cic') || LL.at(-1), a = LL[LL.indexOf(z) - 1] || {}, c3 = tend(LL, 'cic');
      r.graf = barras(LL, ['cic'], ['Ciclo de caixa'], 'd', 'Ciclo de caixa por ano, em dias (menor é melhor)') || barras(LL, ['me'], ['Margem operacional'], '%', 'Margem operacional por ano');
      r.kpis = [k(X(z.giro), 'Giro de estoque', 'vezes no ano, ' + z.y), k(ok(z.cic) ? N(z.cic, 0) + (Math.abs(Math.round(z.cic)) === 1 ? ' dia' : ' dias') : '—', 'Ciclo de caixa', ok(z.cic) && z.cic < 0 ? 'recebe antes de pagar' : 'financia o próprio giro'), k(ok(z.dEst) ? N(z.dEst, 0) : '—', 'Dias de estoque', z.y), k(ok(z.dFor) ? N(z.dFor, 0) : '—', 'Dias para pagar fornecedor', z.y), k(P(z.mb), 'Margem bruta', ok(a.mb) ? P(a.mb) + ' no ano anterior' : z.y), k(S(z.cres), 'Receita', 'crescimento em ' + z.y)];
      r.leitura = ok(z.cic) ? 'A empresa leva ' + N(z.dEst, 0) + ' dias para vender o estoque e ' + N(z.dRec, 0) + ' para receber, e paga o fornecedor em ' + N(z.dFor, 0) + '. ' + (z.cic < 0 ? 'Recebe antes de pagar: o fornecedor ajuda a financiar o negócio.' : 'Precisa financiar ' + N(z.cic, 0) + ' dias de operação do próprio bolso ou com banco.') + (c3 !== null ? (Math.abs(c3) < 5 ? ' O ciclo ficou estável em três anos.' : c3 > 0 ? ' O ciclo piorou ' + N(c3, 0) + ' dias em três anos.' : ' O ciclo melhorou ' + N(-c3, 0) + ' dias em três anos.') : '') : 'Margem operacional de ' + P(z.me) + ' em ' + z.y + '. O balanço padronizado não separa estoque ou fornecedor para calcular o ciclo.';
      r.engana = 'A margem líquida de ' + P(z.ml) + ' sozinha diz pouco' + (ok(z.giro) ? ': com giro de ' + X(z.giro) + ', o estoque vira venda várias vezes no ano' : '') + '. ' + (z.cres > 0 ? 'A alta de ' + P(z.cres) + ' na receita pode incluir loja nova ou aquisição.' : ok(z.cres) ? 'A receita caiu ' + P(-z.cres) + ': veja se foi preço, volume ou loja fechada.' : '');
      r.seguir = ['Vendas nas mesmas lojas acima da inflação (release).', 'Estoque crescendo menos do que as vendas.', 'A despesa financeira, se o juro continuar alto.'];
      r.perguntas = [q('O estoque cresce menos do que as vendas?', sn(ok(z.cEst) && ok(z.cres) ? z.cEst <= z.cres + 2 : null), ok(z.cEst) ? 'Estoque ' + S(z.cEst) + ' e vendas ' + S(z.cres) : 'Sem estoque separado'), q('O ciclo de caixa está estável ou melhorando?', sn(c3 === null ? null : c3 < 5), c3 === null ? 'Sem três anos comparáveis' : (c3 > 0 ? '+' : '') + N(c3, 0) + ' dias em três anos'), q('As mesmas lojas crescem acima da inflação?', 'sem', 'Só a empresa publica: veja o release')];
      r.falta.push('vendas nas mesmas lojas');
    } else if (id === 'software') {
      const fr = ok(u.fcl) ? u.fcl - (u.sbc || 0) : null, a3 = L.at(-4), dil = ok(u.ac) && ok(a3?.ac) && a3.ac > 0 ? (u.ac / a3.ac - 1) * 100 : null;
      r.graf = barras(L.map((x) => ({ ...x, g1: pc(x.fcl, x.rec), g2: ok(x.sbc) && ok(x.fcl) ? pc(x.fcl - x.sbc, x.rec) : null })), L.some((x) => ok(x.sbc)) ? ['g1', 'g2'] : ['g1'], L.some((x) => ok(x.sbc)) ? ['Caixa livre', 'Descontado o pagamento em ações'] : ['Caixa livre'], '%', 'Caixa livre em % da receita') || barras(L, ['me'], ['Margem operacional'], '%', 'Margem operacional por ano');
      r.kpis = [k(S(u.cres), 'Receita', 'crescimento em ' + u.y), k(P(u.mb), 'Margem bruta', u.y), k(P(pc(u.fcl, u.rec)), 'Caixa livre', 'em % da receita'), k(ok(u.sbc) ? P(pc(u.sbc, u.rec)) : '—', 'Pagamento em ações', ok(u.sbc) ? 'em % da receita' : 'não separado no balanço padrão'), k(ok(dil) ? S(dil) : '—', 'Quantidade de ações', 'em três anos'), k('—', 'Retenção líquida', 'só no release da empresa')];
      r.leitura = ok(u.fcl) ? 'De cada 100 de receita, sobraram ' + N(pc(u.fcl, u.rec), 0) + ' de caixa livre em ' + u.y + (ok(u.sbc) ? '; descontado o pagamento em ações, ' + N(pc(fr, u.rec), 0) : '') + '.' + (ok(dil) ? (dil < -1 ? ' O número de ações caiu, então as recompras superaram a diluição.' : dil > 3 ? ' O número de ações subiu: parte do crescimento foi dividida com novos sócios.' : ' O número de ações ficou estável.') : '') : 'Crescimento de ' + S(u.cres) + ' em ' + u.y + ' com margem operacional de ' + P(u.me) + '.';
      r.engana = ok(ctx.pl) && ctx.pl > 0 ? 'O P/L de ' + X(ctx.pl) + ' pouco diz enquanto a empresa investe para crescer. Compare o preço com o caixa livre' + (ok(ctx.cap) && fr > 0 ? ' real: ' + X(ctx.cap / fr) + '.' : '.') : 'O lucro contábil pouco diz enquanto a empresa investe para crescer: olhe o caixa livre.';
      r.seguir = ['A retenção líquida, quando a empresa publicar.', 'A distância entre lucro ajustado e lucro contábil.', 'Se as recompras compensam a emissão de ações.'];
      r.perguntas = [q('O caixa livre é positivo depois do pagamento em ações?', sn(fr === null ? null : fr > 0), fr === null ? 'Sem caixa e investimento no mesmo ano' : bi(fr) + ' em ' + u.y), q('A quantidade de ações está estável ou caindo?', sn(dil === null ? null : dil <= 3), dil === null ? 'Sem três anos comparáveis' : S(dil) + ' em três anos'), q('A retenção líquida passa de 100%?', 'sem', 'Procure no release ou na carta aos acionistas')];
      r.falta.push('retenção líquida');
    } else if (id === 'ciclicas') {
      const c = posicaoCiclo(L), usaMb = L.filter((x) => ok(x.mb)).length >= 5, em = media(L.slice(-10).map((x) => x.ebitda)), tt = ctx.tt || null, dt = (d) => String(d).split('-').reverse().join('/'), dl = ok(tt?.dl) ? tt.dl : u.dl, quando = ok(tt?.dl) ? dt(tt.ate) : 'dez/' + u.y, dN = ok(dl) && em > 0 ? dl / em : null, mTT = ok(tt?.luc) && tt.rec > 0 ? tt.luc / tt.rec * 100 : null, prej = ok(tt?.luc) && tt.luc <= 0, rm = media(L.slice(-10).map((x) => x.roic)), pn = c?.norm > 0 && ctx.cap > 0 ? ctx.cap / c.norm : null, corr = ok(ctx.fx) ? ctx.fx : 1;
      r.graf = barras(L, [usaMb ? 'mb' : 'me'], [usaMb ? 'Margem bruta' : 'Margem operacional'], '%', (usaMb ? 'Margem bruta' : 'Margem operacional') + ' por ano: o ciclo da empresa', { destaque: 'max' });
      r.kpis = [k(P(u.ml), 'Margem líquida', 'balanço anual de ' + u.y), k(P(c?.med), 'Margem de ano comum', 'mediana de ' + (c?.anos || L.length) + ' balanços anuais'), k(ok(ctx.pl) && ctx.pl > 0 ? X(ctx.pl) : prej ? 'Não se aplica' : '—', 'P/L atual', (prej ? 'prejuízo em 12 meses' : 'lucro de 12 meses') + (tt ? ' até ' + dt(tt.ate) : '')), k(ok(pn) ? X(pn * corr) : '—', 'P/L normalizado', 'receita de ' + u.y + ' × margem comum'), k(ok(dN) ? (dN < 0 ? 'Caixa líquido' : X(dN)) : '—', 'Dívida ÷ EBITDA médio', 'dívida de ' + quando + ' ÷ média de ' + Math.min(10, L.length) + ' anos'), k(P(rm), 'ROIC médio', 'média de ' + Math.min(10, L.length) + ' balanços anuais')];
      r.leitura = c ? 'Em ' + c.anos + ' anos, a margem líquida foi de ' + P(c.min) + ' a ' + P(c.max) + '. Em ' + c.y + ' ficou em ' + P(c.atual) + ', ' + (c.fase === 'pico' ? 'bem acima de um ano comum: perto do topo do ciclo.' : c.fase === 'alto' ? 'acima de um ano comum, mas longe do recorde.' : c.fase === 'fundo' ? 'bem abaixo de um ano comum: perto do fundo do ciclo.' : 'perto do que a empresa costuma ganhar.') + (mTT !== null ? ' Nos 12 meses até ' + dt(tt.ate) + ', ' + (prej ? 'teve prejuízo: ' : '') + 'margem de ' + P(mTT) + '.' : '') : 'Ainda não há seis anos de margem para situar a empresa no ciclo.';
      r.engana = prej ? 'O balanço anual é de ' + u.y + '. Nos 12 meses até ' + dt(tt.ate) + ' a empresa perdeu dinheiro, então não há P/L atual.' + (ok(pn) ? ' O ' + X(pn * corr) + ' ao lado usa a receita de ' + u.y + ' com a margem de um ano comum: é uma conta de referência, não o lucro de hoje.' : '') : c?.fase === 'pico' || c?.fase === 'alto' ? 'Com lucro ' + (c.fase === 'pico' ? 'perto do recorde' : 'acima do comum') + ', o P/L' + (ok(ctx.pl) && ctx.pl > 0 ? ' de ' + X(ctx.pl) : '') + ' parece barato' + (ok(pn) ? '; com a margem de um ano comum seria ' + X(pn * corr) : '') + '. A pergunta é quanto ela ganha num ano normal.' : c?.fase === 'fundo' ? 'Com lucro fraco, o P/L parece caro ou nem existe' + (ok(pn) ? '; com a margem de um ano comum seria ' + X(pn * corr) : '') + '. Só vale se a empresa aguentar até o ciclo virar.' : 'Hoje o lucro está perto do normal, então o P/L distorce menos. Volte a conferir quando o preço do produto disparar ou despencar.';
      r.seguir = ['O preço do produto que ela vende.', 'O custo por unidade contra o dos concorrentes.', 'A dívida, medida com um ano fraco.'];
      const min = Math.min(...L.slice(-10).map((x) => (ok(x.ebitda) ? x.ebitda : Infinity))), pior = L.slice(-10).find((x) => x.ebitda === min), hoje = ok(tt?.dl) && tt.ebitda > 0 ? ' Hoje: ' + (tt.dl <= 0 ? 'caixa líquido' : X(tt.dl / tt.ebitda, 2) + ' o EBITDA de 12 meses') + '.' : '';
      r.perguntas = [q('Dá para repetir o lucro atual num ano comum?', sn(c ? c.fase !== 'pico' && c.fase !== 'alto' : null), c ? 'Margem de ' + P(c.atual) + ' em ' + c.y + ' contra ' + P(c.med) + ' da mediana anual' + (mTT !== null ? '; ' + P(mTT) + ' em 12 meses' : '') : 'Poucos anos de dado'), q('Teste de estresse: a dívida caberia no pior ano da década?', sn(Number.isFinite(min) && ok(dl) ? dl <= 0 || (min > 0 && dl / min <= 4) : null), Number.isFinite(min) ? 'Estresse: dívida líquida de ' + quando + ' (' + bi(dl) + ') ÷ pior EBITDA anual (' + pior.y + ': ' + bi(min) + ')' + (dl > 0 && min > 0 ? ' = ' + X(dl / min) + ', até 4x passa.' : min <= 0 ? ': EBITDA negativo, a dívida não caberia.' : '.') + hoje : 'Sem EBITDA de dez anos'), q('Está entre os produtores de menor custo?', 'sem', 'Compare o custo por tonelada ou barril no relatório de produção')];
      r.falta.push('custo de produção por unidade');
    } else if (id === 'utilities') {
      const tt = ctx.tt || null, dHoje = ok(tt?.dl) && tt.ebitda > 0 ? tt.dl / tt.ebitda : null, dle = ok(dHoje) ? dHoje : u.dle, dQ = ok(dHoje) ? 'dívida de ' + String(tt.ate).split('-').reverse().join('/') + ' ÷ 12 meses' : u.y, z = ultimoCom(L, 'cob') || u, a = L[L.indexOf(z) - 1] || {}, l3 = L.slice(-3).filter((x) => ok(x.dvd) && ok(x.fcl)), d3 = l3.reduce((s, x) => s + x.dvd, 0), f3 = l3.reduce((s, x) => s + x.fcl, 0), base = ok(u.at) && ok(L.at(-4)?.at) ? (Math.pow(u.at / L.at(-4).at, 1 / 3) - 1) * 100 : null;
      r.graf = barras(L, ['cob'], ['Cobertura de juros'], 'x', 'Quantas vezes o lucro operacional paga os juros', { linha: 1.5 }) || barras(L, ['dle'], ['Dívida líquida ÷ EBITDA'], 'x', 'Dívida líquida ÷ EBITDA por ano');
      r.kpis = [k(X(z.cob), 'Cobertura de juros', z.y), k(X(a.cob), 'Cobertura antes', a.y ? 'em ' + a.y : 'ano anterior'), k(X(dle), 'Dívida ÷ EBITDA', dQ), k(l3.length === 3 && f3 > 0 ? P(d3 / f3 * 100, 0) : l3.length === 3 ? 'Sem sobra' : '—', 'Dividendo ÷ caixa livre', 'soma de três anos'), k(S(base), 'Ativos', 'crescimento ao ano, 3 anos'), k(P(u.roe), 'ROE', u.y)];
      r.leitura = ok(z.cob) ? 'O lucro operacional de ' + z.y + ' pagou os juros ' + N(z.cob, 1) + ' ' + (z.cob < 2 ? 'vez' : 'vezes') + (ok(a.cob) ? ', contra ' + N(a.cob, 1) + ' no ano anterior' : '') + '. ' + (z.cob < 1.5 ? 'A folga é pequena: juro mais alto ou obra atrasada aperta o dividendo.' : z.cob < 3 ? 'Há folga, mas a dívida ainda pesa no resultado.' : 'A folga é confortável.') : 'Dívida líquida de ' + X(u.dle) + ' o EBITDA em ' + u.y + '. A despesa financeira não veio separada.';
      r.engana = l3.length === 3 && d3 > 0 ? 'Em três anos, os dividendos somaram ' + bi(d3) + ' e o caixa livre, ' + bi(f3) + '. ' + (f3 >= d3 ? 'O dividendo coube no caixa.' : 'A diferença veio de dívida ou do caixa guardado, o que é comum em fase de obra, mas não dura para sempre.') : 'Receita crescendo não basta: confira se o caixa cobre juros, obras e dividendo.';
      r.seguir = ['Quando vence a dívida e a que taxa será renovada.', 'Leilões e revisões tarifárias que mudam a base de ativos.', 'Dividendo contra o caixa livre depois das obras.'];
      r.perguntas = [q('O resultado paga os juros com folga?', sn(ok(z.cob) ? z.cob >= 1.5 : null), X(z.cob) + ' em ' + z.y), q('O dividendo sai do caixa, e não de dívida?', sn(l3.length === 3 && d3 > 0 ? f3 >= d3 : null), l3.length === 3 ? bi(d3) + ' de dividendo contra ' + bi(f3) + ' de caixa livre' : 'Sem três anos completos'), q('A dívida está em nível tolerável para o setor?', sn(ok(dle) ? dle <= 4 : null), ok(dle) ? X(dle) + ' o EBITDA, ' + (ok(dHoje) ? dQ : 'balanço anual de ' + u.y) + ' (até 4x é comum)' + (ok(dHoje) && ok(u.dle) ? '; era ' + X(u.dle) + ' no fim de ' + u.y : '') : 'EBITDA não calculado')];
    } else if (id === 'imoveis' && ctx.fii) {
      const f = ctx.fii, me = (f.meses || []).slice().sort((x, y) => (x.m < y.m ? -1 : 1)), re = (f.rend || []).filter((x) => x.v > 0).slice().sort((x, y) => (x.com < y.com ? -1 : 1)).slice(-12), p0 = me[0], p1 = me.at(-1);
      const dCotas = p0?.cotas > 0 && p1?.cotas > 0 ? (p1.cotas / p0.cotas - 1) * 100 : null, dVp = p0?.vp > 0 && p1?.vp > 0 ? (p1.vp / p0.vp - 1) * 100 : null, papel = /papel/i.test(f.tipo || ''), soma = re.reduce((s, x) => s + x.v, 0);
      r.ano = p1?.m || null;
      r.graf = re.length >= 3 ? { itens: re.map((x) => ({ x: x.com.slice(5, 7) + '/' + x.com.slice(2, 4), v: [x.v] })), nomes: ['Rendimento por cota'], fmt: 'R$', legenda: 'Rendimento por cota, por mês (data com)' } : me.length >= 3 ? { itens: me.slice(-12).map((x) => ({ x: x.m.slice(5) + '/' + x.m.slice(2, 4), v: [x.vp] })), nomes: ['Valor patrimonial por cota'], fmt: 'R$', legenda: 'Valor patrimonial por cota, por mês' } : null;
      r.kpis = [k(ok(f.pvp) ? N(f.pvp, 2) + 'x' : '—', 'P/VP', 'preço ÷ valor patrimonial'), k(P(f.dy), 'Rendimento 12 meses', 'sobre o preço'), papel ? k(ok(p1?.dy) ? P(p1.dy, 2) : '—', 'Rendimento do mês', p1?.m || '') : k(P(f.ffo_yield), 'FFO yield', 'caixa do aluguel ÷ preço'), papel ? k('Papel', 'Tipo', 'recebe juros, não aluguel') : k(P(f.vac), 'Vacância', 'espaço vazio'), k(ok(dCotas) ? S(dCotas) : '—', 'Cotas emitidas', me.length + ' meses'), k(ok(dVp) ? S(dVp) : '—', 'Valor patrimonial', 'por cota, ' + me.length + ' meses')];
      const v = re.map((x) => x.v), mx = Math.max(...v), md = mediana(v), pico = re.length >= 6 && mx > md * 1.3;
      r.leitura = (re.length >= 3 ? 'Nos últimos ' + re.length + ' pagamentos, o fundo distribuiu R$ ' + N(soma, 2) + ' por cota, com mediana de R$ ' + N(md, 2) + ' por pagamento. ' : '') + (ok(dCotas) ? (dCotas > 3 ? 'Emitiu ' + P(dCotas) + ' de cotas novas' + (ok(dVp) ? (dVp >= -0.5 ? ' sem reduzir o valor patrimonial por cota.' : ' e o valor patrimonial por cota mudou ' + S(dVp) + '.') : '.') : 'Quase não emitiu cotas novas no período.') : '') + (!papel && ok(f.vac) ? ' A vacância está em ' + P(f.vac) + '.' : '');
      r.engana = pico ? 'O maior pagamento (R$ ' + N(mx, 2) + ') ficou bem acima do comum (R$ ' + N(md, 2) + '). Pode ser venda de imóvel ou resultado acumulado; não multiplique por 12.' : ok(f.dy) && ok(f.ffo_yield) && !papel && f.dy > f.ffo_yield * 1.15 ? 'Distribui ' + P(f.dy) + ' e gera ' + P(f.ffo_yield) + ' de FFO: está pagando mais do que o aluguel rende.' : papel ? 'Fundo de papel paga mais quando a inflação sobe. Esse extra some quando ela cai.' : 'Rendimento alto não prova qualidade: confira de onde veio o dinheiro no relatório do gestor.';
      r.seguir = ['Se o rendimento por cota se mantém sem ganhos extras.', papel ? 'Atraso de pagamento nos CRIs da carteira.' : 'Vacância e contratos que vencem nos próximos dois anos.', 'O preço das próximas emissões contra o valor patrimonial.'];
      r.perguntas = [q('O rendimento recente repete o padrão?', sn(re.length >= 6 ? !pico : null), re.length >= 6 ? 'Maior pagamento R$ ' + N(mx, 2) + ' · mediana R$ ' + N(md, 2) : 'Poucos pagamentos na base'), papel ? q('O preço está perto do valor patrimonial?', sn(ok(f.pvp) ? f.pvp >= 0.85 && f.pvp <= 1.08 : null), ok(f.pvp) ? 'P/VP de ' + N(f.pvp, 2) : 'Sem valor patrimonial') : q('A vacância está baixa?', sn(ok(f.vac) ? f.vac <= 10 : null), ok(f.vac) ? P(f.vac) + ' (até 10% é aceitável)' : 'Não informada'), q('As emissões preservaram o valor da cota?', sn(ok(dCotas) && ok(dVp) ? (dCotas <= 3 ? true : dVp >= -1) : null), ok(dCotas) ? 'Cotas ' + S(dCotas) + ' · valor por cota ' + S(dVp) : 'Sem histórico')];
    } else if (id === 'imoveis') {
      const pf = ctx.cap > 0 && u.ffo > 0 ? ctx.cap / u.ffo : null, LF = L.filter((x) => ok(x.ffoA)), cresA = LF.length >= 4 && LF.at(-4).ffoA > 0 ? (Math.pow(LF.at(-1).ffoA / LF.at(-4).ffoA, 1 / 3) - 1) * 100 : null, a3 = L.at(-4), dil = ok(u.ac) && a3?.ac > 0 ? (u.ac / a3.ac - 1) * 100 : null;
      r.graf = barras(L, ['ffoA', 'lpa'], ['FFO por ação', 'Lucro por ação'], M, 'FFO e lucro contábil por ação');
      r.kpis = [k(ok(u.ffoA) ? M + ' ' + N(u.ffoA, 2) : '—', 'FFO por ação', u.y), k(ok(u.lpa) ? M + ' ' + N(u.lpa, 2) : '—', 'Lucro por ação', u.y), k(X(pf), 'Preço ÷ FFO', 'preço atual'), k(ok(ctx.pl) && ctx.pl > 0 ? X(ctx.pl) : '—', 'P/L', 'engana neste setor'), k(ok(u.ffo) && u.ffo > 0 && ok(u.dvd) ? P(u.dvd / u.ffo * 100, 0) : '—', 'Dividendo ÷ FFO', u.y), k(ok(dil) ? S(dil) : '—', 'Quantidade de ações', 'em três anos')];
      r.leitura = ok(u.ffoA) ? 'O FFO foi de ' + M + ' ' + N(u.ffoA, 2) + ' por ação em ' + u.y + ', contra ' + M + ' ' + N(u.lpa, 2) + ' de lucro.' + (cresA !== null ? ' Em três anos, o FFO por ação ' + (cresA >= 0 ? 'cresceu ' : 'caiu ') + P(Math.abs(cresA)) + ' ao ano.' : '') : 'Não há depreciação separada para calcular o FFO.';
      r.engana = ok(pf) && ctx.pl > 0 ? 'Pelo lucro, a ação custa ' + X(ctx.pl) + '; pelo FFO, ' + X(pf) + '. A diferença é quase toda depreciação, que não sai do caixa.' : 'O lucro contábil desconta a depreciação dos imóveis, que não sai do caixa.';
      r.seguir = ['FFO por ação crescendo mesmo com novas ações.', 'Vencimento e custo da dívida nos próximos dois anos.', 'Ocupação e reajuste dos aluguéis.'];
      r.perguntas = [q('O FFO por ação cresce?', sn(cresA === null ? null : cresA > 0), cresA === null ? 'Menos de quatro anos de dado' : S(cresA) + ' ao ano em três anos'), q('O dividendo cabe no FFO?', sn(u.ffo > 0 && ok(u.dvd) ? u.dvd <= u.ffo : null), u.ffo > 0 && ok(u.dvd) ? P(u.dvd / u.ffo * 100, 0) + ' do FFO' : 'Sem dividendo na base'), q('Cresce sem emitir muita ação?', sn(dil === null ? null : dil <= 10), dil === null ? 'Sem histórico de ações' : S(dil) + ' em três anos')];
      r.falta.push('ocupação e prazo dos contratos');
    } else {
      const l5 = L.slice(-5).filter((x) => ok(x.fco) && ok(x.luc)), sF = l5.reduce((s, x) => s + x.fco, 0), sL = l5.reduce((s, x) => s + x.luc, 0), cv = l5.length >= 3 && sL > 0 ? sF / sL : null, rm = media(L.slice(-5).map((x) => x.roic)), b5 = L.at(-6), cg = b5?.rec > 0 && u.rec > 0 ? (Math.pow(u.rec / b5.rec, 1 / 5) - 1) * 100 : null;
      r.graf = barras(L, ['fco', 'luc'], ['Caixa operacional', 'Lucro'], M + 'mi', 'Caixa da operação e lucro, por ano');
      r.kpis = [k(P(u.roic), 'ROIC', u.y), k(P(rm), 'ROIC médio', 'cinco anos'), k(ok(cv) ? X(cv, 2) : '—', 'Caixa ÷ lucro', 'soma de ' + l5.length + ' anos'), k(X(dv(u.cap, u.da), 1), 'Investimento ÷ depreciação', u.y), k(ok(u.dle) ? (u.dle < 0 ? 'Caixa líquido' : X(u.dle)) : '—', 'Dívida ÷ EBITDA', u.y), k(S(cg), 'Receita', 'ao ano, cinco anos')];
      r.leitura = (cv !== null ? 'Em ' + l5.length + ' anos, cada 1 de lucro virou ' + N(cv, 2) + ' de caixa. ' + (cv >= 1 ? 'O lucro é confirmado pelo caixa. ' : cv >= 0.7 ? 'Boa parte do lucro virou caixa. ' : 'Muito lucro não virou caixa: procure o motivo no capital de giro. ') : '') + (ok(u.roic) ? 'O ROIC foi de ' + P(u.roic) + ' em ' + u.y + (ok(rm) ? ', com média de ' + P(rm) + '.' : '.') : '');
      r.engana = 'Desconfie de EBITDA ou lucro “ajustado”' + (ok(u.ebitda) && ok(u.fco) && u.ebitda > 0 ? ': aqui o EBITDA de ' + u.y + ' foi ' + bi(u.ebitda) + ' e o caixa da operação, ' + bi(u.fco) + '.' : '.');
      r.seguir = ['Se o caixa continua acompanhando o lucro.', 'Se novos investimentos mantêm o ROIC.', 'Despesas “não recorrentes” que voltam todo ano.'];
      r.perguntas = [q('O lucro vira caixa?', sn(cv === null ? null : cv >= 0.8), cv === null ? 'Sem três anos completos' : N(cv, 2) + ' de caixa por 1 de lucro'), q('O retorno supera o custo do dinheiro?', sn(ok(rm) && ok(ctx.juro) ? rm > ctx.juro : null), ok(rm) ? 'ROIC médio de ' + P(rm) + (ok(ctx.juro) ? ' contra juro básico de ' + P(ctx.juro, 2) : '') : 'ROIC não calculado'), q('A dívida é tranquila?', sn(ok(u.dle) ? u.dle <= 2.5 : null), ok(u.dle) ? (u.dle < 0 ? 'Tem mais caixa do que dívida' : X(u.dle) + ' o EBITDA') : 'EBITDA não calculado')];
    }
    if (!r.leitura.trim()) r.leitura = 'O resultado de ' + u.y + ' foi ' + bi(u.luc) + '. O balanço padronizado não traz o bastante para calcular retorno e caixa desta empresa.';
    if (HOLDING.test(ctx.ticker || '') && id === 'geral') { r.engana = 'Esta é uma holding: o lucro é a parte dela no lucro das empresas de que é dona e quase não passa pelo caixa. Aqui, compare o preço com o valor das participações, não com o caixa da operação.'; r.leitura = 'O lucro de ' + u.y + ' foi ' + bi(u.luc) + ', com ROE de ' + P(u.roe) + '. Para entender o resultado, abra a ficha das empresas controladas.'; r.perguntas[0] = q('O lucro vira caixa?', 'sem', 'Não se aplica direto: veja os dividendos que a holding recebe'); }
    if (LOCADORA.test(ctx.ticker || '') && id === 'geral') { r.engana = 'Locadora compra e vende frota o ano todo, e essa compra entra no caixa da operação. Caixa abaixo do lucro costuma ser frota nova, não lucro ruim. Olhe a dívida e o retorno sobre o capital.'; r.perguntas[0] = q('O lucro vira caixa?', 'sem', 'A compra de frota distorce essa conta: veja o ROIC'); }
    return r;
  }
  return Object.freeze({ GUIAS: G, setorDe, preparar, posicaoCiclo, selo, caso, fmt: { N, P, X, S } });
});
