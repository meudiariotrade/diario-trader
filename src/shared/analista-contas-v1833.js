/* v1833 — Contas de analista para a Áurea e o Conselho (DiarioAnalistaContas). Puro: recebe trimestres da CVM e a ficha, devolve números e frases.
 * Um analista não lê só "ROE 18%": ele sabe de onde veio o lucro, se dura, o que o preço já conta e quanto muda se errar. Aqui o código calcula
 * e a IA interpreta (CLAUDE.md §9). Conta sem base fica de fora, com o motivo; nada é estimado para preencher.
 *  1) origem: a mudança do lucro de 12 meses em três partes que somam o total: receita (na margem antiga), margem da operação e o que fica
 *     abaixo da operação (juros, câmbio, impostos, ganhos fora dela).
 *  2) repete: lucro ÷ EBIT, caixa livre ÷ lucro e o lucro com a margem mediana dos últimos 12 trimestres (o "lucro normal").
 *  3) embute: valor da empresa se o lucro só acompanhar a inflação (lucro ÷ retorno exigido real) contra o preço de hoje. O que sobra é aposta em
 *     crescimento; o que falta é queda que o mercado já desconta.
 *  4) erro: quanto 1 ponto de juro na dívida líquida e 1 ponto de margem tiram do lucro (imposto de 34%). O juro é o teto: supõe toda a dívida flutuante.
 *  5) e se (v1844): contas de dois números que a IA errava: P/L se o lucro mudar, parte do lucro que virou dividendo, quanto da empresa é dívida,
 *     juro 2 e 3 pontos maior e a margem da operação antes e agora. Entram em qualquer empresa por comHipoteses; peça sem base fica de fora.
 * Banco e seguradora têm conta própria (EBIT e dívida líquida não servem para eles), e a empresa dos EUA sai da SEC: analista-setores-v1839.js. */
(function (root, factory) {
  const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; if (root) root.DiarioAnalistaContas = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const w = typeof window !== 'undefined' ? window : {};
  const VERSAO = 1833, IR = 0.34, ANOS = 10;
  const num = (x) => (x === null || x === undefined || x === '' || typeof x === 'boolean' || !Number.isFinite(Number(x)) ? null : Number(x));
  const r1 = (v) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10) / 10), mi = (v) => Math.round(v / 1e6);
  const nf = (v, c = 1) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
  let moeda = 'R$ '; const din = (v) => (v < 0 ? '−' : '') + moeda + (Math.abs(v) >= 1e9 ? nf(Math.abs(v) / 1e9, 1) + ' bi' : nf(Math.abs(v) / 1e6, 0) + ' mi'), sg = (v) => (v > 0 ? '+' : '') + din(v), dt = (s) => String(s).slice(5, 7) + '/' + String(s).slice(0, 4);
  /** 4 trimestres seguidos a partir de i, com o campo em todos. */
  function soma(T, k, i) { const q = T.slice(i, i + 4); return q.length === 4 && q.every((x) => num(x?.[k]) != null) ? q.reduce((a, x) => a + Number(x[k]), 0) : null; }
  const seguidos = (T, n) => T.length >= n && T.slice(0, n).every((x, i) => i === 0 || Math.abs((Date.parse(T[i - 1].t) - Date.parse(x.t)) / 864e5 - 91) < 8);
  const mediana = (v) => { const s = [...v].sort((a, b) => a - b), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };

  function origem(T) {
    if (!seguidos(T, 8)) return null;
    const [R1, R0, E1, E0, L1, L0] = [['rec', 0], ['rec', 4], ['ebit', 0], ['ebit', 4], ['luc', 0], ['luc', 4]].map(([k, i]) => soma(T, k, i));
    if ([R1, R0, E1, E0, L1, L0].some((x) => x == null) || !(R1 > 0) || !(R0 > 0)) return null;
    return origemDe({ R1, R0, E1, E0, L1, L0 }, T[0].t, 'Lucro de 12 meses');
  }
  /** As mesmas três partes para qualquer par de períodos iguais (12 meses ou ano fiscal). */
  function origemDe({ R1, R0, E1, E0, L1, L0 }, ate, rotulo) {
    const rec = (R1 - R0) * E0 / R0, mar = (E1 / R1 - E0 / R0) * R1, fora = (L1 - E1) - (L0 - E0), tot = L1 - L0, s = Math.sign(tot) || 1;
    const P = [['a receita', rec], ['a margem da operação', mar], ['o que fica abaixo da operação (juros, câmbio, impostos ou ganhos fora dela)', fora]].sort((a, b) => b[1] * s - a[1] * s);
    const parelho = P[1][1] * s > 0 && P[0][1] / P[1][1] < 1.25, pct = (a, b) => (b > 0 ? r1((a / b - 1) * 100) : null);
    const op = pct(E1, E0), lu = pct(L1, L0);
    const frase = rotulo + ': ' + din(L0) + ' → ' + din(L1) + ' (' + sg(tot) + '). Receita ' + sg(rec) + '; margem da operação ' + sg(mar) + '; abaixo da operação ' + sg(fora) + '. O que mais pesou: ' + (parelho ? P[0][0] + ' e ' + P[1][0] + ', em partes parecidas' : P[0][0]) + '. Receita ' + din(R0) + ' → ' + din(R1) + '; resultado da operação (EBIT) ' + din(E0) + ' → ' + din(E1) + (op != null ? ' (' + (op > 0 ? '+' : '') + nf(op) + '%)' : '') + '.';
    return { ate, lucro_antes_mi: mi(L0), lucro_agora_mi: mi(L1), efeito_receita_mi: mi(rec), efeito_margem_mi: mi(mar), efeito_abaixo_da_operacao_mi: mi(fora), ebit_variacao_pct: op, lucro_variacao_pct: lu, margem_operacao_antes_pct: r1((E0 / R0) * 100), margem_operacao_agora_pct: r1((E1 / R1) * 100), principal: parelho ? P[0][0] + ' e ' + P[1][0] : P[0][0], frase, _: { R1, E1, L1 } };
  }
  function repete(T, o, fcf) {
    const { R1, E1, L1 } = o._, F = [], out = {};
    if (E1 > 0 && L1 > 0) { out.lucro_sobre_ebit_pct = r1((L1 / E1) * 100); if (L1 > E1) F.push('O lucro (' + din(L1) + ') passou do resultado da operação (' + din(E1) + '): parte dele veio de fora e não deve se repetir.'); }
    if (fcf != null && L1 > 0) { out.caixa_livre_sobre_lucro_pct = r1((fcf / L1) * 100); F.push(fcf < 0 ? 'O caixa livre foi negativo (' + din(fcf) + ') com lucro: investiu ou comprou mais do que a operação gerou.' : 'De cada R$ 1,00 de lucro, R$ ' + nf(fcf / L1, 2) + ' viraram caixa livre.'); }
    if (seguidos(T, 12)) {
      const ms = T.slice(0, 12).map((x) => (num(x.luc) != null && x.rec > 0 ? x.luc / x.rec : null)).filter((x) => x != null);
      if (ms.length === 12) { const m = mediana(ms), n = m * R1, so = [...ms].sort((a, b) => a - b), instavel = so[8] - so[3] > Math.abs(m); out.margem_normal_pct = r1(m * 100); out.margem_agora_pct = r1((L1 / R1) * 100); if (n > 0) { out.lucro_normal_mi = mi(n); const q = L1 / n; out.lucro_sobre_normal = Math.round(q * 100) / 100; F.push('Com a margem mediana dos últimos 12 trimestres (' + nf(m * 100) + '%), o lucro seria ' + din(n) + '; o de agora está ' + (q > 1.25 ? 'acima' : q < 0.8 ? 'abaixo' : 'perto') + ' disso.' + (instavel ? ' A margem variou muito no período: o lucro normal é referência fraca.' : '')); out.margem_instavel = instavel; } }
    }
    return F.length ? { ...out, frase: F.join(' '), _n: out.lucro_normal_mi ? out.lucro_normal_mi * 1e6 : null } : null;
  }
  /** Crescimento real de 10 anos que iguala o preço: cada ponto de crescimento exige reinvestir g ÷ ROE do lucro. */
  function crescimentoEmbutido(mult, k, roeReal) {
    if (!(roeReal > k * 1.15)) return null;
    const f = (g) => { let v = 0, e = 1; for (let t = 1; t <= ANOS; t++) { e *= 1 + g; v += e * (1 - g / roeReal) / (1 + k) ** t; } return v + e / k / (1 + k) ** ANOS; };
    let a = 0, b = Math.min(roeReal * 0.9, 0.4); if (f(b) < mult) return { acima: b }; for (let i = 0; i < 60; i++) { const m = (a + b) / 2; f(m) < mult ? (a = m) : (b = m); } return { g: a };
  }
  function embute(cap, L1, normal, ke, infl, roe, qualNormal = 'normal (margem mediana de 12 trimestres)') {
    if (!(cap > 0) || !(ke > 0) || infl == null) return null;
    const usaNormal = normal > 0 && (!(L1 > 0) || L1 / normal < 0.6 || L1 / normal > 1.6), L = usaNormal ? normal : L1; if (!(L > 0)) return null;
    const k = (1 + ke / 100) / (1 + infl / 100) - 1, mult = cap / L, parado = L / k, pct = (parado / cap) * 100;
    const out = { lucro_usado: usaNormal ? qualNormal : '12 meses', lucro_usado_mi: mi(L), preco_sobre_lucro_usado: r1(mult), retorno_exigido_pct: r1(ke), inflacao_esperada_pct: r1(infl), valor_sem_crescer_sobre_preco_pct: r1(pct) };
    const outro = usaNormal && L1 > 0 ? (L1 / k / cap) * 100 : null; if (outro != null) out.com_lucro_de_12_meses_pct = r1(outro);
    let frase = 'Retorno exigido de ' + nf(ke) + '% ao ano e inflação esperada de ' + nf(infl) + '%. Se o lucro (' + din(L) + ', ' + out.lucro_usado.replace(/ \(/, ', ').replace(')', '') + ') só acompanhar a inflação, a empresa vale ' + nf(pct, 0) + '% do preço de hoje' + (outro != null ? '; com o lucro de 12 meses, que está fora do normal, seriam ' + nf(outro, 0) + '%' : '') + '. ';
    if (pct < 90) { const c = crescimentoEmbutido(mult, k, (1 + (num(roe) || 0) / 100) / (1 + infl / 100) - 1); if (c) { out.crescimento_real_embutido_pct = r1((c.g ?? c.acima) * 100); out.crescimento_e_piso = c.g == null; } frase += 'O resto, ' + nf(100 - pct, 0) + '%, depende de crescer acima da inflação' + (c ? ': ' + (c.g == null ? 'mais de ' : 'cerca de ') + nf((c.g ?? c.acima) * 100) + '% reais ao ano por ' + ANOS + ' anos' : '') + '.'; }
    else if (pct > 110) { const q = (k - L / cap) * 100; out.queda_real_embutida_pct = r1(q); frase += 'O preço está abaixo disso: o mercado desconta queda do lucro (cerca de ' + nf(-q) + '% reais ao ano, para sempre) ou exige retorno maior.'; }
    else frase += 'O preço não embute crescimento nem queda relevantes.';
    return { ...out, frase };
  }
  function erro(R1, L12, divLiq, normal) {
    const fraco = normal > 0 && L12 / normal < 0.6, L1 = fraco ? normal : L12; if (!(L1 > 0)) return null; const out = { lucro_usado: fraco ? 'normal (margem mediana de 12 trimestres)' : '12 meses' }, F = [], qual = fraco ? 'do lucro normal' : 'do lucro de 12 meses', mg = (R1 * 0.01 * (1 - IR)) / L1 * 100;
    out.margem_1pp_pct_do_lucro = r1(mg); F.push('1 ponto a menos de margem na operação tira ' + nf(mg) + '% ' + qual + '.');
    if (divLiq != null) { const j = (divLiq * 0.01 * (1 - IR)) / L1 * 100; out.divida_liquida_mi = mi(divLiq); out.juro_1pp_pct_do_lucro = r1(j); F.push(divLiq > 0 ? '1 ponto a mais de juro tira no máximo ' + nf(j) + '% ' + qual + ' (dívida líquida de ' + din(divLiq) + ', como se toda fosse flutuante; a parte flutuante não está nos dados).' : 'Tem mais caixa do que dívida (' + din(-divLiq) + '): juro menor reduz a receita financeira.'); }
    return { ...out, frase: F.join(' ') };
  }
  /** e: {tri, cap, fcfYield, ke, inflacao, roe, banco}. null quando não há base. */
  function analisar(e) {
    const T = Array.isArray(e?.tri) ? e.tri : []; if (e?.banco) return null;
    const o = origem(T); if (!o) return null;
    const cap = num(e.cap), fy = num(e.fcfYield), fcf = cap > 0 && fy != null ? cap * fy / 100 : null, q = T[0], dl = num(q.div) != null && num(q.cx) != null ? q.div - q.cx : null;
    const rp = repete(T, o, fcf), em = embute(cap, o._.L1, rp?._n || null, num(e.ke), num(e.inflacao), e.roe), er = erro(o._.R1, o._.L1, dl, rp?._n || null);
    const limpa = (x) => { if (!x) return null; const { _, _n, ...r } = x; return r; };
    return { v: VERSAO, fonte: 'Conta do app · CVM, 12 meses até ' + o.ate, origem_do_lucro: limpa(o), repete: limpa(rp), preco_embute: em, se_errar: er };
  }
  /** a: resultado de analisar() ou das contas por setor; x: {cap, pl, dy} da mesma ficha. Devolve a mesma conta com `e_se`. */
  function comHipoteses(a, x = {}) {
    if (!a) return a; const F = [], out = {}, o = a.origem_do_lucro || {}, s = a.se_errar || {}, cap = num(x.cap), pl = num(x.pl), dy = num(x.dy), doze = /^Lucro de 12 meses:/.test(o.frase || ''), L1 = doze ? num(o.lucro_agora_mi) : null, L0 = doze ? num(o.lucro_antes_mi) : null, vezes = (v) => nf(v, v < 100 ? 1 : 0), m0 = num(o.margem_operacao_antes_pct), m1 = num(o.margem_operacao_agora_pct);
    if (m0 != null && m1 != null) { const d = r1(m1 - m0); out.margem_mudou_pontos = d; F.push('Margem da operação (EBIT ÷ receita): ' + nf(m0) + '% → ' + nf(m1) + '% (' + (d > 0 ? '+' : d < 0 ? '−' : '') + nf(Math.abs(d)) + ' ponto' + (Math.abs(d) >= 2 ? 's' : '') + ').'); }
    const P = []; if (cap > 0 && L0 > 0 && L1 != null && Math.abs(L1 / L0 - 1) > 0.1) { out.pl_com_lucro_anterior = r1(cap / 1e6 / L0); P.push('se o lucro voltar ao dos 12 meses anteriores, o P/L vai a cerca de ' + vezes(cap / 1e6 / L0)); }
    if (pl > 0 && pl < 100) { out.pl_lucro_menos_20 = r1(pl / 0.8); out.pl_lucro_mais_20 = r1(pl / 1.2); P.push('se cair 20%, a ' + vezes(pl / 0.8), 'se subir 20%, a ' + vezes(pl / 1.2)); } if (P.length) F.push('Com o preço de hoje' + (pl > 0 ? ' (P/L de ' + vezes(pl) + ')' : '') + ': ' + P.join('; ') + '.');
    if (pl > 0 && dy > 0) { const q = pl * dy; out.dividendo_sobre_lucro_pct = r1(q); F.push('Dividendos de 12 meses ÷ lucro de 12 meses: cerca de ' + nf(q, 0) + '%' + (q > 110 ? '. Pagou mais do que lucrou: a diferença saiu do caixa ou de lucros de outros períodos.' : '.')); }
    const dl = num(s.divida_liquida_mi); if (dl > 0 && cap > 0) { const q = dl / (dl + cap / 1e6) * 100, c = Math.min(100, 10 / (1 - q / 100)); out.divida_no_valor_da_firma_pct = r1(q); out.acoes_se_firma_cair_10_pct = r1(-c); F.push('Valor da firma (ações + dívida líquida): de cada R$ 100, R$ ' + nf(q, 0) + ' são dívida. Se ele cair 10% com a mesma dívida, as ações caem ' + (c >= 100 ? 'quase tudo' : 'cerca de ' + nf(c, 0) + '%') + '.'); }
    const j = num(s.juro_1pp_pct_do_lucro); if (j > 0) { out.juro_2pp_pct_do_lucro = r1(j * 2); F.push('Juro maior, no pior caso (toda a dívida flutuante): 1 ponto tira ' + nf(Math.min(100, j), 0) + '% do lucro' + (/normal/.test(s.lucro_usado || '') ? ' normal' : '') + '; 2 pontos, ' + nf(Math.min(100, j * 2), 0) + '%; 3 pontos, ' + nf(Math.min(100, j * 3), 0) + '%.'); }
    return F.length ? { ...a, e_se: { ...out, frase: F.join(' ') } } : a;
  }
  /** O mesmo bloco em texto, para o chat. */
  function texto(a, tk) { if (!a) return ''; return ['[CONTAS DE ANALISTA · ' + tk + ' · ' + a.fonte + ' · não recalcule]', a.origem_do_lucro && 'De onde veio o lucro: ' + a.origem_do_lucro.frase, a.repete && 'Dá para repetir? ' + a.repete.frase, a.preco_embute && 'O que o preço embute: ' + a.preco_embute.frase, a.se_errar && 'Quanto muda se errar: ' + a.se_errar.frase, a.e_se && 'E se (contas prontas; para outro tamanho, parta delas e mostre a conta): ' + a.e_se.frase, a.cambio && 'Dólar e commodities: ' + a.cambio.frase].filter(Boolean).join('\n'); }
  /** Só as frases: o que vai para os conselheiros. */
  const frases = (a) => (a ? { fonte: a.fonte, ...(a.origem_do_lucro ? { origem_do_lucro: a.origem_do_lucro.frase } : {}), ...(a.repete ? { repete: a.repete.frase } : {}), ...(a.preco_embute ? { preco_embute: a.preco_embute.frase } : {}), ...(a.se_errar ? { se_errar: a.se_errar.frase } : {}), ...(a.e_se ? { e_se: a.e_se.frase } : {}), ...(a.cambio ? { cambio: a.cambio.frase } : {}) } : null);

  /* ---------- medidas de economia: chance só quando vem do preço do mercado, ligação só com a frequência medida ---------- */
  const dia = (s) => String(s).slice(8, 10) + '/' + String(s).slice(5, 7) + '/' + String(s).slice(0, 4);
  /** f: {selic, ipcaEsperado, ipcaEm, focusSerie:[{d,v}], focusAno, decisoes:[{banco,data,chances:[{mov_pb,prob}],fonte}], ligacoes:[{id,frase}]}. Devolve frases. */
  function medidas(f = {}) {
    const L = [], s = num(f.selic), i = num(f.ipcaEsperado);
    if (s != null && i != null) L.push('Juro real esperado: Selic de ' + nf(s, 2) + '% contra inflação esperada de ' + nf(i, 2) + '%' + (f.ipcaEm ? ' (Focus de ' + dia(f.ipcaEm) + ')' : '') + ' dá ' + nf(((1 + s / 100) / (1 + i / 100) - 1) * 100, 1) + '% ao ano acima da inflação.');
    const q = (Array.isArray(f.focusSerie) ? f.focusSerie : []).filter((x) => x?.d && num(x.v) != null);
    if (q.length > 20) { const a = q[0], b = q[q.length - 1], d = b.v - a.v; L.push('Inflação esperada para ' + (f.focusAno || 'o próximo ano') + ' (Focus): ' + nf(a.v, 2) + '% em ' + dia(a.d) + ' → ' + nf(b.v, 2) + '% em ' + dia(b.d) + ' (' + (d > 0 ? '+' : d < 0 ? '−' : '') + nf(Math.abs(d), 2) + ' ponto). Meta: 3,00%, com tolerância de 1,50 ponto.'); }
    for (const r of f.decisoes || []) { const c = (r.chances || []).filter((x) => num(x.prob) != null).slice(0, 3); if (r.data && c.length) L.push(r.banco + ', decisão de ' + dia(r.data) + ', chance embutida no preço (' + (r.fonte || 'mercado') + '): ' + c.map((x) => (Math.abs(x.mov_pb) < 3 ? 'manter' : (x.mov_pb > 0 ? 'alta' : 'corte') + ' de ' + nf(Math.abs(x.mov_pb) / 100, 2) + ' ponto') + ' ' + nf(x.prob, 0) + '%').join('; ') + '.'); }
    for (const x of f.ligacoes || []) if (x?.frase && !/^Conferir/.test(x.frase)) L.push(String(x.frase).slice(0, 560));
    return L.slice(0, 12);
  }
  const LIGACOES = Object.freeze(['selic-di1a', 'ipca-di1a', 'us10y-dolar', 'dilongo-win', 'dilongo-dolar']);
  let guardado = null, guardadoEm = 0;
  /** Junta no aparelho o que o app já tem: taxas (DiarioDados.macro), Focus, chance do Copom e do Fed (DiarioBancosCentrais) e ligações medidas (DiarioCenarioMacro). Até 8 s; nunca lança. */
  async function coletarMedidas() {
    if (guardado && Date.now() - guardadoEm < 6e5) return guardado;
    const tempo = (p, ms) => Promise.race([Promise.resolve(p).catch(() => null), new Promise((ok) => setTimeout(() => ok(null), ms))]), B = w.DiarioBancosCentrais, M = w.DiarioDados?.macro;
    const fo = async () => { const r = await w.fetch('./dados-publicos/focus-ipca.json', { credentials: 'omit' }); return r.ok ? r.json() : null; };
    try {
      const [, , cm, fj] = await Promise.all([tempo(w.DiarioDados?.carregar?.(), 6000), tempo(B?.carregar?.(), 8000), tempo(w.DiarioCenarioMacro?.carregar?.(), 8000), tempo(w.fetch ? fo() : null, 6000)]);
      const s = M?.selic?.(), i = M?.focus12m?.(), ano = Object.keys(fj?.series || {}).sort()[0];
      const decisoes = [['COPOM', 'Copom'], ['FOMC', 'Fed']].map(([id, banco]) => { let p = null; try { p = B?.proxima?.(id); } catch {} return p?.chances?.length ? { banco, data: p.data, chances: p.chances, fonte: p.fonte } : null; }).filter(Boolean);
      const L = medidas({ selic: s?.v, ipcaEsperado: i?.v, ipcaEm: i?.data, focusSerie: fj?.series?.[ano], focusAno: ano, decisoes, ligacoes: (cm?.ligacoes || []).filter((x) => LIGACOES.includes(x.id) && x.n).map((x) => ({ id: x.id, frase: x.frase })) });
      if (L.length) { guardado = L; guardadoEm = Date.now(); } return L;
    } catch { return []; }
  }
  /** Peças para as contas por setor; comMoeda troca o símbolo só enquanto f roda. */
  const pecas = Object.freeze({ num, r1, nf, din, sg, dt, mi, soma, seguidos, mediana, origemDe, embute, comMoeda: (m, f) => { const a = moeda; moeda = m; try { return f(); } finally { moeda = a; } } });
  return Object.freeze({ VERSAO, LIGACOES, pecas, coletarMedidas, analisar, comHipoteses, texto, frases, medidas, crescimentoEmbutido });
});
