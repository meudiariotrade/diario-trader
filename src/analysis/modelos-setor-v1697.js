/* v1697 — "Modelos do setor": 2 a 3 modelos de preço por família de empresa, na ficha do ativo (Research).
 * NÃO muda o "preço justo" do app (fonte única: DiarioScreenersInteligencia.precoJustoAcao); aqui é leitura à parte.
 * Contas puras e exportadas (rodam no Node). Dados: guia-setor-br.json (balanços anuais, R$ milhões),
 * a ficha (preço e múltiplos), o último ITR (fichas extras) e juros pelo DiarioDados.macro. */
(function (w, factory) {
  'use strict';
  const M = typeof module === 'object' && module.exports ? require('./guia-setor-motor-v1685.js') : w && w.DiarioGuiaSetorMotor;
  const api = factory(w, M);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (w) w.DiarioModelosSetor = api;
})(typeof window !== 'undefined' ? window : null, function (w, M) {
  'use strict';
  const ok = (x) => typeof x === 'number' && Number.isFinite(x);
  const num = (x) => (x === null || x === undefined || x === '' || !Number.isFinite(Number(x)) ? null : Number(x));
  const N = (v, c = 2) => (ok(v) ? v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }) : '—');
  const R = (v) => (ok(v) ? 'R$ ' + N(v) : '—');
  const P = (v, c = 1) => (ok(v) ? N(v * 100, c) + '%' : '—');
  const dataBr = (s) => (/^\d{4}-\d{2}-\d{2}/.test(String(s || '')) ? String(s).slice(0, 10).split('-').reverse().join('/') : String(s || 'sem data'));
  const quantil = (l, q) => { const a = l.filter(ok).sort((x, y) => x - y); if (!a.length) return null; const p = (a.length - 1) * q, i = Math.floor(p); return a[i] + (a[Math.min(i + 1, a.length - 1)] - a[i]) * (p - i); };
  const mediana = (l) => quantil(l, 0.5);
  const media = (l) => { const a = l.filter(ok); return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; };

  /* ---------- contas básicas (taxas em fração: 0,15 = 15%) ---------- */
  /** P/VP justificado = (ROE − g) ÷ (k − g). */
  const pvpJusto = (roe, k, g) => (ok(roe) && ok(k) && ok(g) && k > g && roe > g ? (roe - g) / (k - g) : null);
  /** P/L justo = parte distribuída ÷ (k − g); distribui 1 − g ÷ ROE, nunca menos de 20%. */
  const plJusto = (k, g, roe) => (ok(k) && ok(g) && k > g ? Math.max(0.2, roe > 0 ? 1 - g / roe : 0.2) / (k - g) : null);
  /** Patrimônio + retorno acima de k por n anos, a vantagem caindo em linha reta até zero; sem valor terminal. */
  function lucroResidual(vpa, roe, k, g, n = 10) {
    if (!(vpa > 0) || ![roe, k, g].every(ok) || k <= -1) return null;
    let v = vpa, b = vpa;
    for (let t = 1; t <= n; t++) { v += (roe - k) * (1 - (t - 1) / n) * b / Math.pow(1 + k, t); b *= 1 + g; }
    return v;
  }
  /** Dois estágios: fluxo cresce g1 por n anos e g2 para sempre, trazidos a k. */
  function doisEstagios(f0, g1, g2, k, n = 5) {
    if (!(f0 > 0) || ![g1, g2, k].every(ok) || k <= g2) return null;
    let v = 0, f = f0;
    for (let t = 1; t <= n; t++) { f *= 1 + g1; v += f / Math.pow(1 + k, t); }
    return v + f * (1 + g2) / (k - g2) / Math.pow(1 + k, n);
  }
  const porEv = (ebitda, mult, dividaLiq, papeis) => (ebitda > 0 && ok(dividaLiq) && papeis > 0 ? (ebitda * mult - dividaLiq) / papeis : null);
  /** Valor da firma = capital × (ROIC − g) ÷ (custo do capital − g). */
  const porRoic = (capital, roic, wacc, g, dividaLiq, papeis) => (capital > 0 && ok(roic) && ok(wacc) && wacc > g && ok(dividaLiq) && papeis > 0 ? (capital * (roic - g) / (wacc - g) - dividaLiq) / papeis : null);

  /** Quantos papéis (milhões) dividem a empresa. Unit (final 11) não usa o número de ações direto. */
  function papeisDe({ ticker, cap, preco, patrimonio, vpa, acoes }) {
    const porCap = cap > 0 && preco > 0 ? cap / preco / 1e6 : null;
    const porVpa = patrimonio > 0 && vpa > 0 ? patrimonio / vpa : null;
    const n = acoes > 0 ? acoes / 1e6 : null;
    if (/11$/.test(String(ticker || ''))) {
      const u = porCap || porVpa;
      return u && (!n || n / u >= 1.5) ? u : null;
    }
    return n || porCap || porVpa;
  }

  const resumo = (mods, preco) => {
    const v = mods.filter((m) => m.status === 'ok').map((m) => m.base);
    if (!v.length) return null;
    const min = Math.min(...v), max = Math.max(...v), med = mediana(v);
    return { n: v.length, min, med, max, diverge: v.length > 1 && max / min > 1.6, dif: preco > 0 ? med / preco - 1 : null };
  };

  /* ---------- um modelo: três cenários ---------- */
  function modelo(nome, formula, engana, entradas, fn, motivo) {
    const m = { nome, formula, engana, entradas };
    if (motivo) return { ...m, status: motivo.falta ? 'faltam' : 'nao', motivo: motivo.falta || motivo.nao };
    const v = [0, 1, 2].map(fn);
    if (!ok(v[1])) return { ...m, status: 'faltam', motivo: 'Entrada ausente para esta conta.' };
    if (v[1] <= 0) return { ...m, status: 'nao', motivo: 'A conta dá valor zero ou negativo com os dados atuais.' };
    const c = (x) => (ok(x) && x > 0 ? x : null);
    return { ...m, status: 'ok', cons: c(v[0]), base: v[1], otim: c(v[2]) };
  }

  const NOMES = { bancos: 'Bancos', seguros: 'Seguradoras', utilities: 'Energia, saneamento e telefonia', varejo: 'Varejo e consumo', software: 'Tecnologia', ciclicas: 'Cíclicas', geral: 'Indústria, saúde e serviços', fii: 'Fundo imobiliário' };

  /**
   * entrada = { ticker, emp (guia-setor), familia?, banco?, preco, cap (reais), vpa, roe (%), dpa, k (%, opcional),
   *             ltm {rec,luc,ebit,ate} (reais), acoes (unidades), juros {selic:{v,data,fonte}, ipca:{…}} }
   */
  function calcular(e) {
    const L = M.preparar(e.emp), tk = String(e.ticker || '').toUpperCase();
    let fam = e.familia || e.emp?.g || M.setorDe({ ticker: tk, setor: e.setor, segmento: e.segmento });
    if (e.banco && fam !== 'seguros') fam = 'bancos';
    if (fam === 'imoveis') fam = 'geral';
    const base = { ticker: tk, familia: fam, nome: NOMES[fam] || NOMES.geral, preco: e.preco > 0 ? e.preco : null, modelos: [] };
    const selic = num(e.juros?.selic?.v), ipcaV = num(e.juros?.ipca?.v);
    if (!L.length) return { ...base, erro: 'Sem balanços anuais deste ativo na base: faltam dados.' };
    if (selic === null || ipcaV === null) return { ...base, erro: 'Sem leitura de Selic ou IPCA agora: faltam dados.' };
    const u = L.at(-1), l5 = L.slice(-5), l10 = L.slice(-10), ltm = e.ltm || {};
    const mi = (v) => (num(v) === null ? null : num(v) / 1e6);
    const rec = mi(ltm.rec) > 0 ? mi(ltm.rec) : u.rec > 0 ? u.rec : null;
    const luc = mi(ltm.luc) ?? u.luc ?? null, ebit = mi(ltm.ebit) ?? u.ebit ?? null;
    const papeis = papeisDe({ ticker: tk, cap: e.cap, preco: e.preco, patrimonio: u.pl, vpa: e.vpa, acoes: e.acoes });
    const vpa = e.vpa > 0 ? e.vpa : papeis && u.pl > 0 ? u.pl / papeis : null;
    const k0 = num(e.k) > 0 ? num(e.k) / 100 : (selic + 3.5) / 100, ipca = ipcaV / 100;
    const k = [k0 + 0.015, k0, k0 - 0.015], g = [ipca - 0.01, ipca, ipca + 0.01];
    const g1 = [ipca - 0.02, ipca, ipca + 0.03], g2 = [ipca - 0.02, ipca - 0.01, ipca];
    const roes = l5.map((x) => (ok(x.roe) ? x.roe / 100 : null)).filter(ok);
    const roeAtual = num(e.roe) !== null ? num(e.roe) / 100 : null;
    const roe5 = mediana(roes), roeRef = [roeAtual, media(roes)].filter(ok);
    const roeC = roeRef.length ? [Math.min(...roeRef), media(roeRef), Math.max(...roeRef)] : [null, null, null];
    const dl = ok(u.div) ? u.div - (u.cx || 0) : null;

    const balanco = ['Balanço anual (CVM)', String(u.y)];
    const itr = ltm.ate ? ['Últimos 12 meses (ITR)', 'até ' + dataBr(ltm.ate)] : null;
    const eJ = [['Selic', N(selic) + '% ao ano, ' + dataBr(e.juros.selic.data)], ['IPCA 12 meses', N(ipcaV) + '%, ' + dataBr(e.juros.ipca.data)]];
    const eK = [['Retorno exigido (k, nominal)', P(k[1]) + ' (cenários ' + P(k[0]) + ' a ' + P(k[2]) + '); em termos reais, ' + P((1 + k[1]) / (1 + ipca) - 1)], ...eJ];
    const eP = [['Papéis usados na divisão', papeis ? N(papeis, 0) + ' milhões' : 'sem dado']];
    const semPapeis = !papeis ? { falta: 'Não dá para saber em quantos papéis dividir (unit sem valor de mercado).' } : null;

    /* Caixa do acionista e lucro médio/normal */
    const fcls = l5.map((x) => x.fcl).filter(ok), fcl = mediana(fcls);
    const margens = l10.filter((x) => x.rec > 0 && ok(x.ml)).map((x) => x.ml / 100);
    const semMargem = margens.length < 6 ? { falta: 'Menos de 6 anos de margem na base.' } : !rec ? { falta: 'Sem receita atual.' } : null;
    const mComum = [quantil(margens, 0.25), mediana(margens), quantil(margens, 0.75)];
    const prejuizo = ok(luc) && luc < 0 ? ' Atenção: prejuízo nos últimos 12 meses.' : '';
    const ePL = (i) => plJusto(k[i], g[i], roe5);

    const mResidual = () => modelo('Lucro residual', 'Patrimônio por papel mais o que o retorno passa do exigido por 10 anos, com a vantagem caindo até zero.',
      'Depende do patrimônio contábil e do ROE se manter; não conta nada depois do 10º ano.',
      [['Patrimônio por papel', R(vpa)], ['ROE (cenários)', roeC.map((x) => P(x)).join(' / ')], balanco, ...eK],
      (i) => lucroResidual(vpa, roeC[i], k[i], g[i]), !(vpa > 0) || roeC[1] === null ? { falta: 'Sem patrimônio por papel ou ROE.' } : null);
    const mFcl = () => modelo('Caixa livre descontado (3 cenários)', 'Caixa livre (operação menos investimento) cresce por 5 anos e depois segue a inflação, trazido a hoje pelo retorno exigido.',
      'Caixa livre oscila muito com estoque e obra; aquisições, aluguéis (IFRS 16) e às vezes juros ficam fora dele.',
      [['Caixa livre, mediana de ' + fcls.length + ' anos', 'R$ ' + N(fcl, 0) + ' milhões'], ['Crescimento 5 anos', g1.map((x) => P(x)).join(' / ')], ['Depois', g2.map((x) => P(x)).join(' / ')], balanco, ...eP, ...eK],
      (i) => { const v = doisEstagios(fcl, g1[i], g2[i], k[i]); return v === null ? null : v / papeis; },
      fcls.length < 3 ? { falta: 'Menos de 3 anos com caixa operacional e investimento.' } : !(fcl > 0) ? { nao: 'Caixa livre mediano negativo ou zero.' } : fcl > 3 * Math.max(0, mediana(l5.map((x) => x.luc))) ? { nao: 'Caixa livre mais de 3 vezes o lucro: aluguéis, juros ou antecipação de recebíveis ficam fora dele.' } : semPapeis);
    const mMargem = (nome, margem, explica, engana) => modelo(nome, explica, engana + prejuizo,
      [['Receita', 'R$ ' + N(rec, 0) + ' milhões'], ['Margem líquida (cenários)', margem.map((x) => P(x)).join(' / ')], ['P/L justo (cenários)', [0, 1, 2].map((i) => N(ePL(i), 1) + 'x').join(' / ')], itr || balanco, ...eP, ...eK],
      (i) => (ok(margem[i]) && ok(ePL(i)) ? rec * margem[i] * ePL(i) / papeis : null),
      semMargem || (!(margem[1] > 0) ? { nao: 'A margem usada é negativa ou zero: prejuízo não gera P/L.' } : semPapeis));
    const mEvEbitda = (nome, ebitda, mult, explica, engana, extra, motivo) => modelo(nome, explica, engana,
      [['EBITDA usado', 'R$ ' + N(ebitda, 0) + ' milhões'], ['Múltiplo (premissa fixa do app, não é dado de mercado)', mult.map((x) => N(x, 1) + 'x').join(' / ')], ['Dívida líquida', 'R$ ' + N(dl, 0) + ' milhões'], balanco, ...(extra || []), ...eP],
      (i) => porEv(ebitda, mult[i], dl, papeis),
      motivo || (!ok(ebitda) || dl === null ? { falta: 'Sem EBITDA ou dívida na base.' } : ebitda <= 0 ? { nao: 'EBITDA negativo ou zero.' } : semPapeis));

    const ms = base.modelos;
    if (fam === 'bancos') {
      ms.push(modelo('P/VP justificado', 'Patrimônio por papel × (ROE − crescimento) ÷ (retorno exigido − crescimento).',
        'Supõe ROE para sempre; calote alto derruba o ROE depois do balanço.',
        [['Patrimônio por papel', R(vpa)], ['ROE (cenários)', roeC.map((x) => P(x)).join(' / ')], ['Crescimento (g, nominal)', g.map((x) => P(x)).join(' / ')], balanco, ...eK],
        (i) => { const x = pvpJusto(roeC[i], k[i], g[i]); return x === null ? null : x * vpa; },
        !(vpa > 0) || roeC[1] === null ? { falta: 'Sem patrimônio por papel ou ROE.' } : !(roeC[1] > g[1]) ? { nao: 'ROE abaixo do crescimento: a fórmula não vale.' } : null), mResidual());
    } else if (fam === 'seguros') {
      const lucs = l5.map((x) => x.luc).filter(ok), lm = media(lucs);
      ms.push(modelo('P/L sobre o lucro médio', 'Lucro médio dos últimos anos × P/L justo ÷ papéis.', 'A média é nominal (sem correção da inflação) e um evento grande ainda não visto não aparece.',
        [['Lucro médio de ' + lucs.length + ' anos', 'R$ ' + N(lm, 0) + ' milhões'], ['P/L justo (cenários)', [0, 1, 2].map((i) => N(ePL(i), 1) + 'x').join(' / ')], balanco, ...eP, ...eK],
        (i) => (ok(ePL(i)) ? lm * ePL(i) / papeis : null),
        lucs.length < 3 ? { falta: 'Menos de 3 anos de lucro.' } : !(lm > 0) ? { nao: 'Lucro médio negativo: prejuízo não gera P/L.' } : semPapeis), mResidual());
    } else if (fam === 'utilities') {
      const divs = L.slice(-3).map((x) => x.dvd).filter(ok), d3 = papeis && divs.length === 3 ? media(divs) / papeis : null;
      const ds = [e.dpa > 0 ? e.dpa : null, d3].filter((x) => x > 0);
      const d0 = ds.length ? [Math.min(...ds), media(ds), Math.max(...ds)] : [null, null, null];
      ms.push(modelo('Dividendos em dois estágios', 'Dividendo por papel cresce por 5 anos e depois cresce menos, para sempre; tudo trazido a hoje.',
        'Dividendo pago com dívida nova ou extraordinário infla o valor; fim de concessão não entra.',
        [['Dividendo por papel (12 meses e média de 3 anos)', d0.map(R).join(' / ')], ['Crescimento 5 anos', g1.map((x) => P(x)).join(' / ')], ['Depois', g2.map((x) => P(x)).join(' / ')], balanco, ...eK],
        (i) => doisEstagios(d0[i], g1[i], g2[i], k[i]), !ds.length ? { falta: 'Sem dividendo por papel.' } : null));
      const eb = ok(ebit) && ok(u.da) ? ebit + u.da : null;
      ms.push(mEvEbitda('EV/EBITDA', eb, [5, 6.5, 8], 'EBITDA × múltiplo, menos a dívida líquida, ÷ papéis.', 'O múltiplo é uma premissa; em transmissoras o EBITDA contábil difere do caixa.', itr ? [itr] : []));
    } else if (fam === 'ciclicas') {
      ms.push(mMargem('Lucro com a margem comum do ciclo', mComum, 'Receita atual × margem líquida de um ano comum (10 anos) × P/L justo.', 'Receita no pico de preço infla o valor mesmo com margem comum.'));
      const me = l10.filter((x) => x.rec > 0 && ok(x.ebitda)).map((x) => x.ebitda / x.rec);
      const ebc = me.length >= 6 && rec ? rec * mediana(me) : null;
      ms.push(mEvEbitda('EV/EBITDA de ciclo', ebc, [3.5, 4.5, 5.5], 'Receita atual × margem EBITDA mediana de 10 anos × múltiplo, menos a dívida líquida.', 'Se o preço do produto mudou de patamar, a mediana antiga engana.', [['Margem EBITDA mediana', P(mediana(me))]],
        me.length < 6 ? { falta: 'Menos de 6 anos de EBITDA.' } : null));
    } else if (fam === 'varejo') {
      ms.push(mMargem('Lucro com a margem comum', mComum, 'Receita atual × margem líquida de um ano comum (10 anos) × P/L justo.', 'Margem antiga pode não voltar se a concorrência mudou.'), mFcl());
    } else if (fam === 'software') {
      ms.push(mFcl(), mMargem('Receita × margem madura', [0.08, 0.12, 0.18], 'Receita atual × margem líquida que uma empresa madura do ramo teria × P/L justo.', 'A margem madura é premissa fixa do app (8%, 12% e 18%), não é dado da empresa.'));
    } else {
      ms.push(mFcl());
      const ics = l5.filter((x) => ok(x.pl) && ok(x.div) && ok(x.ebit)).map((x) => ({ ic: x.pl + x.div - (x.cx || 0), nopat: x.ebit * 0.66 })).filter((x) => x.ic > 0);
      const roic = ics.length >= 3 ? mediana(ics.map((x) => x.nopat / x.ic)) : null;
      const ic = ok(u.pl) && ok(u.div) ? u.pl + u.div - (u.cx || 0) : null;
      const pesoD = ok(u.div) && u.pl > 0 ? u.div / (u.div + u.pl) : null;
      const wacc = pesoD === null ? [null, null, null] : k.map((x) => x * (1 - pesoD) + (selic + 2) / 100 * 0.66 * pesoD);
      ms.push(modelo('ROIC × custo do capital', 'Capital investido × (ROIC − crescimento) ÷ (custo do capital − crescimento), menos a dívida líquida.',
        'ROIC alto hoje pode não durar com capital novo; capital contábil baixo distorce o ROIC.',
        [['ROIC mediano (imposto de 34%)', P(roic)], ['Capital investido', 'R$ ' + N(ic, 0) + ' milhões'], ['Custo do capital (dívida a Selic + 2 p.p., após imposto)', wacc.map((x) => P(x)).join(' / ')], balanco, ...eP, ...eJ],
        (i) => porRoic(ic, roic, wacc[i], g[i], dl, papeis),
        roic === null || ic === null || dl === null ? { falta: 'Sem EBIT, dívida ou patrimônio por 3 anos.' } : !(roic > g[1]) ? { nao: 'ROIC abaixo do crescimento: a fórmula não vale.' } : semPapeis));
      ms.push(mMargem('Lucro com a margem comum', mComum, 'Receita atual × margem líquida de um ano comum (10 anos) × P/L justo.', 'Não conta crescimento acima da inflação: empresa que cresce rápido fica barata demais aqui.'));
    }
    base.resumo = resumo(ms, base.preco);
    return base;
  }

  /** FII: e = { ticker, preco, dy (% 12m), vp (R$/cota), dataDados, ntnb {v,data,fonte} } */
  function calcularFii(e) {
    const preco = e.preco > 0 ? e.preco : null, ntnb = num(e.ntnb?.v);
    const rend = preco && e.dy > 0 ? preco * e.dy / 100 : null;
    const taxa = ntnb === null ? [] : [4, 3, 2].map((p) => (ntnb + p) / 100);
    const quando = ['Dados do fundo', dataBr(e.dataDados)];
    const modelos = [
      modelo('Rendimento ÷ (NTN-B + prêmio)', 'Rendimento de 12 meses por cota ÷ taxa real da NTN-B mais um prêmio de risco.',
        'Taxa é real: supõe rendimento subindo com a inflação. Fundo de papel (CRI) distribui a inflação e parece valer mais.',
        [['Rendimento 12 meses', R(rend)], ['NTN-B (taxa real)', ntnb === null ? 'sem dado' : N(ntnb) + '%, ' + dataBr(e.ntnb.data) + ' · ' + (e.ntnb.fonte || '')], ['Prêmio (premissa)', '4 / 3 / 2 pontos'], quando],
        (i) => rend / taxa[i], rend === null ? { falta: 'Sem rendimento de 12 meses.' } : ntnb === null ? { falta: 'Sem leitura da NTN-B.' } : null),
      modelo('P/VP', 'Valor patrimonial por cota × 0,90 / 1,00 / 1,05.', 'O valor patrimonial vem de laudo ou marcação e pode estar atrasado; os multiplicadores são premissa.',
        [['Valor patrimonial por cota', R(e.vp)], quando], (i) => e.vp * [0.9, 1, 1.05][i], !(e.vp > 0) ? { falta: 'Sem valor patrimonial por cota.' } : null),
    ];
    return { ticker: e.ticker, familia: 'fii', nome: NOMES.fii, preco, modelos, resumo: resumo(modelos, preco) };
  }

  /* ---------- tela ---------- */
  const api = { calcular, calcularFii, pvpJusto, plJusto, lucroResidual, doisEstagios, porEv, porRoic, papeisDe, resumo, quantil };
  if (!w || !w.document) return api;
  const d = w.document;
  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const RAW = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/';
  const dados = {}, voo = {};
  /** Arquivo do site, uma vez por sessão; falhou, tenta de novo depois de 1 min. */
  function arquivo(nome) {
    if (voo[nome]) return voo[nome];
    return (voo[nome] = (async () => {
      for (const u of ['./dados-publicos/' + nome, RAW + nome]) { try { const r = await w.fetch(u, { credentials: 'omit' }); if (r.ok) return (dados[nome] = await r.json()); } catch {} }
      dados[nome] = null; setTimeout(() => { delete voo[nome]; delete dados[nome]; }, 60000); return null;
    })());
  }
  let macroPedida = false, macroPronta = false;
  /** true quando os arquivos e os juros chegaram; senão pede e chama pronto() uma vez. */
  function preparado(nomes, pronto) {
    const falta = nomes.filter((n) => !(n in dados));
    if (!macroPedida) { macroPedida = true; const c = w.DiarioDados?.carregar; voo.macro = Promise.resolve(c ? c() : null).catch(() => null).then(() => { macroPronta = true; }); }
    if (!falta.length && macroPronta) return true;
    if (pronto) Promise.all([...falta.map(arquivo), voo.macro]).then(() => pronto());
    return false;
  }
  const macro = (nome) => { try { return w.DiarioDados?.macro?.[nome]?.() || null; } catch { return null; } };
  function ntnbAtual() {
    const m = macro('ntnb'); if (m) return m;
    const j = dados['ntnb-tesouro.json'], alvo = new Date().getFullYear() + 9;
    const t = (j?.titulos || []).filter((x) => /IPCA/.test(x.titulo) && num(x.taxaCompra) > 0).sort((a, b) => Math.abs(+a.vencimento.slice(0, 4) - alvo) - Math.abs(+b.vencimento.slice(0, 4) - alvo))[0];
    return t ? { v: num(t.taxaCompra), data: j.dataBase, fonte: 'Tesouro IPCA+ ' + t.vencimento.slice(0, 4) } : null;
  }
  const precoDe = (tk, reserva) => { const q = w.DiarioDados?.preco?.(tk, 'BR'); return q && q.px > 0 ? Number(q.px) : num(reserva); };

  const CSS = '.ms17{margin-top:12px}.ms17 h3{margin:0 0 4px}.ms17 .ms-r{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:8px 0}' +
    '.ms17 .ms-r>div{background:var(--gf-l2,transparent);border:1px solid var(--gf-bd,#8884);border-radius:12px;padding:8px;min-width:0}' +
    '.ms17 .ms-r span{display:block;font-size:12px;color:var(--gf-mut,inherit)}.ms17 .ms-r b{font-family:var(--gf-mono,monospace);font-variant-numeric:tabular-nums;font-size:14px;overflow-wrap:anywhere}' +
    '.ms17 .ms-m{border-top:1px solid var(--gf-bd,#8884);padding-top:10px;margin-top:10px}.ms17 h4{margin:0}.ms17 summary{min-height:40px;display:flex;align-items:center;cursor:pointer}' +
    '.ms17 p{margin:6px 0;overflow-wrap:anywhere}.ms17 .ms-av{border:1px solid var(--gf-bd,#8884);border-radius:10px;padding:8px}';
  function estilo() { if (d.getElementById('ms17-css')) return; const s = d.createElement('style'); s.id = 'ms17-css'; s.textContent = CSS; d.head.appendChild(s); }
  const tres = (a, rot) => '<div class="ms-r">' + rot.map((t, i) => '<div><span>' + t + '</span><b>' + (a[i] > 0 ? R(a[i]) : '—') + '</b></div>').join('') + '</div>';
  function desenhar(c) {
    estilo();
    const s = c.resumo;
    return '<section class="ap-card ms17" data-ms17="' + E(c.ticker) + '"><h3>Modelos do setor</h3><p class="ap-mut">' + E(c.nome) + '. Leitura à parte: não muda o preço justo do app. Não é recomendação.</p>' +
      (c.erro ? '<p>' + E(c.erro) + '</p>' : (s ? tres([s.min, s.med, s.max], ['Mínimo', 'Mediana', 'Máximo']) +
        '<p>Cenário base de ' + s.n + (s.n > 1 ? ' modelos' : ' modelo') + '. Preço atual <b>' + R(c.preco) + '</b>' + (s.dif === null ? '' : ': mediana ' + N(Math.abs(s.dif) * 100, 0) + '% ' + (s.dif >= 0 ? 'acima' : 'abaixo') + ' do preço') + '.</p>' +
        (s.diverge ? '<p class="ms-av"><b>Atenção:</b> os modelos divergem muito (o maior é ' + N(s.max / s.min, 1) + ' vezes o menor). Veja as premissas antes de usar.</p>' : '') : '<p>Nenhum modelo pôde ser calculado.</p>') +
      c.modelos.map((m) => '<div class="ms-m"><h4>' + E(m.nome) + '</h4>' + (m.status === 'ok' ? tres([m.cons, m.base, m.otim], ['Conservador', 'Base', 'Otimista'])
        : '<p><b>' + (m.status === 'nao' ? 'Não se aplica' : 'Faltam dados') + '.</b> ' + E(m.motivo) + '</p>') +
        '<details id="ms17-' + E(c.ticker + '-' + m.nome.replace(/\W+/g, '')) + '"><summary>Como foi calculado</summary><p>' + E(m.formula) + '</p>' + m.entradas.map((x) => '<p><span class="ap-mut">' + E(x[0]) + ':</span> ' + E(x[1]) + '</p>').join('') + '<p><b>Onde engana:</b> ' + E(m.engana) + '</p></details></div>').join('')) + '</section>';
  }
  const esperando = '<section class="ap-card ms17" aria-busy="true"><h3>Modelos do setor</h3><p class="ap-mut">Buscando balanços e juros…</p></section>';

  /** r = linha da ficha de ação; fx = ficha extra (último ITR); pronto = redesenhar. */
  api.html = function (r, fx, pronto) {
    if (!r?.ticker) return '';
    if (!preparado(['guia-setor-br.json'], pronto)) return esperando;
    const D = dados['guia-setor-br.json'], emp = D?.empresas?.[D?.tickers?.[r.ticker]];
    const selic = macro('selic'), ipca = macro('ipca12');
    return desenhar(calcular({ ticker: r.ticker, emp, setor: r.setor, segmento: r.segmento, banco: !!r.isBanco, preco: precoDe(r.ticker, r.preco), cap: num(r.cap), vpa: num(r.vpa), roe: num(r.roe), dpa: num(r.dpa), k: num(r.keNominalPct), ltm: fx?.ltm, acoes: num(fx?.acoes?.n), juros: { selic, ipca } }));
  };
  api.htmlFii = function (f, dataDados, pronto) {
    if (!f?.ticker) return '';
    if (!preparado(['ntnb-tesouro.json'], pronto)) return esperando;
    const cot = num(f.cotacao), preco = precoDe(f.ticker, cot);
    const vp = f.vp_cota > 0 ? Number(f.vp_cota) : cot > 0 && f.p_vp > 0 ? cot / f.p_vp : null;
    /* o DY é da cotação da lista; o rendimento em reais não muda com o preço de agora */
    const dy = cot > 0 && preco > 0 && f.dy > 0 ? f.dy * cot / preco : num(f.dy);
    return desenhar(calcularFii({ ticker: f.ticker, preco, dy, vp, dataDados, ntnb: ntnbAtual() }));
  };
  return api;
});
