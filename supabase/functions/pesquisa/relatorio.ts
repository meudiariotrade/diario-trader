// v621: valuation (Graham, Bazin, DCF), adaptação para ETFs e relatório em Markdown montado pelo código.
// Todos os números do relatório vêm daqui; a IA só escreve a leitura analítica por cima destes dados.
// deno-lint-ignore-file
// v1531: IFR/RVOL/OBV/ATR e Fibonacci rotulados vêm do motor central (src/shared/indicadores-centrais-v1531.js).
import '../../../src/shared/indicadores-centrais-v1531.js';
import '../../../src/shared/dados-certificados-v1699.js';
const FISCAL = (): any => (globalThis as any).DiarioFiscal || null;
/** v1699: sem número conferido, a célula diz por quê (não se aplica, em conferência, faltam dados), nunca "n/d" solto. */
const sit = (f: any, k: string, txt: string) => { const s = f?.fiscal?.st?.[k]; return s && s !== 'desf' && s !== 'unica' ? FISCAL()?.ROTULO?.[s] || s : txt; };
const IC = (): any => (globalThis as any).DiarioIndicadoresCentrais || null;
const ok = (v: any) => typeof v === 'number' && Number.isFinite(v);
export const fmt = (v: any, d = 2) => (ok(v) ? v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }) : 'n/d');
export const pct = (v: any, d = 1) => (ok(v) ? fmt(v * 100, d) + '%' : 'n/d');
const pp = (v: any, d = 2) => (ok(v) ? (v > 0 ? '+' : '') + fmt(v, d) + '%' : 'n/d');
export const din = (v: any, moeda: string) => (ok(v) ? (moeda === 'USD' ? 'US$ ' : moeda === 'BRL' ? 'R$ ' : moeda + ' ') + fmt(v) : 'n/d');
const dinPreco=(v:any,moeda:string)=>(ok(v)&&v>0?din(v,moeda):'não calculável');
const grande = (v: any, moeda: string) => {
  if (!ok(v)) return 'n/d';
  const a = Math.abs(v), [d, s] = a >= 1e12 ? [1e12, ' tri'] : a >= 1e9 ? [1e9, ' bi'] : a >= 1e6 ? [1e6, ' mi'] : [1, ''];
  return (moeda === 'USD' ? 'US$ ' : 'R$ ') + fmt(v / d, 2) + s;
};
export const horaBR = (t: any) => { const x = Date.parse(t || ''); return Number.isFinite(x) ? new Date(x).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).replace(',', '') : ''; };
const dm = (d: any) => (d ? String(d).slice(8, 10) + '/' + String(d).slice(5, 7) + '/' + String(d).slice(0, 4) : 'n/d');

/** Premissas padrão do app quando o usuário não preenche as Premissas de DCF. */
export const premissasPadrao = (mercado: string) => (mercado === 'B3' ? { wacc: 0.14, crescimento: 0.05, perpetuidade: 0.04, anos: 5 } : { wacc: 0.09, crescimento: 0.06, perpetuidade: 0.025, anos: 5 });

/** cambioBalanco (v1696): reais por unidade da moeda do balanço, quando a série anual vem em outra moeda. */
export function valuation(f: any, premissas: any, cambioBalanco: number | null = null) {
  if (!f || f.etf) return null;
  const moeda = f.moeda, px = f.preco, setorTxt = String(f.setor || '') + ' ' + String(f.industria || '');
  const financeiro = typeof f.financeiro === 'boolean' ? f.financeiro : /financial|bank|banco|seguro|insurance/i.test(setorTxt); // v1696: o cadastro do app manda (HAPV3 não é seguradora)
  const ciclico = /energy|oil|gas|petr|mining|miner|steel|sider|metal|pulp|paper|celulos|commodit|basic materials/i.test(setorTxt);
  const graham = ok(f.lpa) && ok(f.vpa) && f.lpa > 0 && f.vpa > 0 ? Math.sqrt(22.5 * f.lpa * f.vpa) : null;
  const div12 = ok(f.dividendos_12m) ? f.dividendos_12m : null; // v1696: sem confirmação entre as contas, Bazin fica sem valor
  const bazin = ok(div12) && div12 > 0 ? div12 / 0.06 : null;
  const P = premissas && Object.keys(premissas).length ? { ...premissas, origem: 'suas premissas' } : { ...premissasPadrao(f.mercado), origem: 'premissas padrão do app' };
  let dcf: any = null, dcfMotivo = '';
  const moedaBal = f.moeda_balanco && f.moeda_balanco !== moeda ? f.moeda_balanco : null;
  // Para cíclicas com histórico anual de FCL (>=3 anos positivos), usa a mediana para evitar projetar 1 ano de pico.
  const outraMoeda = f.moeda_serie && f.moeda_serie !== moeda, cam = outraMoeda ? cambioBalanco : 1;
  const fclAnual = outraMoeda && !(ok(cam) && cam! > 0) ? [] : Array.isArray(f.anual?.freeCashFlow) ? f.anual.freeCashFlow.map((x: any) => (ok(x?.valor) ? x.valor * (cam as number) : null)).filter((x: any) => ok(x) && x > 0).sort((a: number, b: number) => a - b) : [];
  const fclMediana = f.cert ? (ok(f.fcl_mediana) && f.fcl_mediana > 0 ? f.fcl_mediana : null) : fclAnual.length >= 3 ? fclAnual[Math.floor(fclAnual.length / 2)] : null;
  // v1699: com a ficha oficial, a mediana só entra quando é menor que o caixa de 12 meses; ela existe para não projetar um ano de pico.
  const fclUsouMediana = ciclico && fclMediana != null && !(f.cert && ok(f.fcl) && f.fcl <= fclMediana);
  const fclBase = fclUsouMediana ? fclMediana : f.fcl;
  const calcDcf = (fl0: number, wacc: number, cresc: number, perp: number, anos: number, liq: number, acoes: number) => {
    if (!(wacc > perp) || !(fl0 > 0) || !(acoes > 0)) return null;
    let pv = 0, fl = fl0;
    for (let i = 1; i <= anos; i++) { fl *= 1 + cresc; pv += fl / (1 + wacc) ** i; }
    const term = (fl * (1 + perp)) / (wacc - perp) / (1 + wacc) ** anos;
    const ev = pv + term, pr = (ev - liq) / acoes;
    return ok(pr) && pr > 0 ? { preco: pr, ev } : null;
  };
  if (financeiro) dcfMotivo = 'Instituição financeira: fluxo de caixa livre não se aplica; use P/VP, ROE e dividendos.';
  else if (moedaBal) dcfMotivo = `Balanço em ${moedaBal} e cotação em ${moeda}: DCF não calculado para não misturar moedas.`;
  else if (!(ok(fclBase) && fclBase > 0)) dcfMotivo = ok(fclBase) ? 'Caixa livre negativo em 12 meses.' : sit(f, 'fcf_yield', '') ? `Caixa livre ${sit(f, 'fcf_yield', '')}: ${f.fiscal.mot?.fcf_yield || ''}` : 'Fluxo de caixa livre (12 meses) ausente ou negativo.';
  else if (!(ok(f.acoes) && f.acoes > 0)) dcfMotivo = 'Número de ações ausente.';
  else if (!(P.wacc > P.perpetuidade)) dcfMotivo = 'WACC precisa ser maior que o crescimento na perpetuidade.';
  else {
    const liq = (ok(f.divida_total) ? f.divida_total : 0) - (ok(f.caixa) ? f.caixa : 0);
    const base = calcDcf(fclBase, P.wacc, P.crescimento, P.perpetuidade, P.anos, liq, f.acoes);
    if (!base) dcfMotivo = 'DCF não calculável: o patrimônio projetado por ação não é positivo. A dívida/fluxo/premissas precisam ser revisados, sem arredondar para um preço artificial.';
    else {
      const cons = calcDcf(fclBase * 0.85, P.wacc + 0.015, Math.max(0, P.crescimento - 0.01), P.perpetuidade, P.anos, liq, f.acoes);
      const otim = calcDcf(fclBase * 1.15, Math.max(P.perpetuidade + 0.01, P.wacc - 0.015), P.crescimento + 0.01, P.perpetuidade, P.anos, liq, f.acoes);
      dcf = { preco: base.preco, ev: base.ev, divida_liquida: liq, fcl: fclBase, ciclico: fclUsouMediana, cambio: fclUsouMediana && outraMoeda ? cam : null, faixa: { conservador: cons?.preco ?? null, base: base.preco, otimista: otim?.preco ?? null } };
      // v1699: a conta é refeita por fora; reprovada, não é impressa nem entra no veredito.
      const pv = FISCAL()?.provarValorJusto?.({ fcl: fclBase, wacc: P.wacc, cresc: P.crescimento, perp: P.perpetuidade, anos: P.anos, dl: liq, acoes: f.acoes, preco: base.preco, faixa: dcf.faixa, moeda_ok: !moedaBal, outraBase: fclUsouMediana }, f.cert ? { acoes_ok: f.acoes, dl: f.dl_ficha, fcl: f.fcl } : null);
      if (pv && !pv.ok) { dcfMotivo = 'Em conferência: ' + pv.provas.filter((x: any) => x.ok === false).map((x: any) => x.nome).join('; '); dcf = null; }
      else if (pv) { dcf.sensibilidade = pv.sensibilidade; dcf.premissas = pv.premissas; }
    }
  }
  const margem = (v: any) => (ok(v) && v > 0 ? (v - px) / v : null);
  return { moeda, preco: px, graham, bazin, div12, dcf, dcfMotivo, premissas: P, margens: { graham: margem(graham), bazin: margem(bazin), dcf: margem(dcf?.preco) }, financeiro, ciclico };
}

/** Filtros objetivos de qualidade do lucro e saúde financeira (anti-value trap). */
export function qualidadeLucro(f: any) {
  const lucro12m = ok(f?.lucro_12m) ? f.lucro_12m : ok(f?.lpa) && ok(f?.acoes) && f.acoes > 0 ? f.lpa * f.acoes : (Array.isArray(f?.anual?.netIncome) && f.anual.netIncome.length && !(f.moeda_serie && f.moeda_serie !== f.moeda) ? f.anual.netIncome.at(-1).valor : null);
  const conversaoCaixa = ok(f?.fco) && ok(lucro12m) && lucro12m > 0 ? f.fco / lucro12m : null;
  const divLiq = ok(f?.divida_total) && ok(f?.caixa) ? f.divida_total - f.caixa : null;
  const divLiqFco = ok(divLiq) && ok(f?.fco) && f.fco > 0 ? divLiq / f.fco : null;
  const lucrosA = Array.isArray(f?.anual?.netIncome) ? f.anual.netIncome.map((x: any) => x?.valor).filter(ok) : [];
  let tendenciaLucro: string | null = null;
  if (f?.cert) {
    // v1699: lucro de 12 meses contra a mediana dos exercícios da CVM; empresa que mudou de tamanho não tem base.
    const med = f.lucro_mediana, diff = ok(med) && med > 0 && ok(lucro12m) ? (lucro12m / med - 1) * 100 : null;
    tendenciaLucro = ok(lucro12m) && lucro12m < 0 ? 'Prejuízo em 12 meses' : diff == null ? 'Sem base comparável (a empresa mudou de tamanho ou faltam anos)' : `${diff >= 10 ? 'Acima' : diff <= -10 ? 'Abaixo' : 'Em linha com'} ${Math.abs(diff) >= 10 ? 'da' : 'a'} mediana de 5 anos (${pp(diff, 1)})`;
  } else if (lucrosA.length >= 3) {
    const ultimo = lucrosA.at(-1), sorted = lucrosA.slice(0, -1).sort((a: number, b: number) => a - b), med = sorted[Math.floor(sorted.length / 2)];
    if (med > 0) {
      const diff = (ultimo / med - 1) * 100;
      tendenciaLucro = diff >= 10 ? `Acima da mediana histórica (+${fmt(diff, 1)}%)` : diff <= -10 ? `Abaixo da mediana histórica (${fmt(diff, 1)}%)` : `Em linha com a mediana histórica (${pp(diff, 1)})`;
    }
  }
  const alertas: string[] = [];
  if (ok(conversaoCaixa) && conversaoCaixa < 0.7) alertas.push('Conversão de caixa abaixo de 0,7x (lucro contábil não vira caixa na mesma proporção).');
  if (ok(divLiqFco) && divLiqFco > 3.5) alertas.push('Dívida líquida superior a 3,5x o FCO anual (alavancagem elevada).');
  if (f?.moeda_balanco && f?.moeda && f.moeda_balanco !== f.moeda) alertas.push(`Moeda do balanço (${f.moeda_balanco}) difere da cotação (${f.moeda}).`);
  if (f?.cvm_divergencia) alertas.push(String(f.cvm_divergencia));
  return { conversaoCaixa, divLiq, divLiqFco, tendenciaLucro, alertas };
}

/** v1696: variação do lucro. De prejuízo para lucro (e vice-versa) não existe porcentagem que se leia: vira texto. */
export function variacaoLucro(atual: any, antes: any): number | string | null {
  if (!ok(atual) || !ok(antes) || antes === 0) return null;
  if (antes < 0 && atual >= 0) return 'virou lucro';
  if (antes > 0 && atual < 0) return 'virou prejuízo';
  if (antes < 0) return atual < antes ? `prejuízo ${fmt((atual / antes - 1) * 100, 1)}% maior` : `prejuízo ${fmt((1 - atual / antes) * 100, 1)}% menor`;
  return (atual / antes - 1) * 100;
}

/** Evolução dos últimos trimestres (receita e lucro) com variação trimestre a trimestre e ano a ano. */
export function trimestres(f: any) {
  const R = f?.trimestral?.totalRevenue || [], L = f?.trimestral?.netIncome || [];
  const allDatas = [...new Set([...R, ...L].map((x: any) => x.data))].sort();
  const v = (s: any[], d: string) => s.find((x: any) => x.data === d)?.valor ?? null;
  // v1696: casa pela DATA. Antes comparava com a posição na lista: faltando um trimestre, "ano a ano" virava 5 trimestres.
  const volta = (d: string, meses: number) => { const [y, m] = d.split('-').map(Number), t = Date.UTC(y, m - meses, 0); return allDatas.find((x) => Math.abs(Date.parse(x + 'T00:00:00Z') - t) <= 20 * 864e5) || null; };
  return allDatas.map((d) => {
    const L0 = v(L, d), q = volta(d, 3), a = volta(d, 12);
    return { data: d, receita: v(R, d), lucro: L0, qoq: variacaoLucro(L0, q ? v(L, q) : null), yoy: variacaoLucro(L0, a ? v(L, a) : null) };
  }).slice(-5);
}

export function correlacao(a: number[][], b: number[][]) {
  const mb = new Map(b.map((c) => [new Date(c[0] * 1000).toISOString().slice(0, 10), c[4]])), pares: number[][] = [];
  const A = a.map((c) => [new Date(c[0] * 1000).toISOString().slice(0, 10), c[4]] as [string, number]).filter(([d]) => mb.has(d)).slice(-121);
  for (let i = 1; i < A.length; i++) pares.push([A[i][1] / A[i - 1][1] - 1, mb.get(A[i][0])! / mb.get(A[i - 1][0])! - 1]);
  if (pares.length < 40) return null;
  const ma = pares.reduce((s, x) => s + x[0], 0) / pares.length, mbb = pares.reduce((s, x) => s + x[1], 0) / pares.length;
  let c = 0, va = 0, vb = 0;
  for (const [x, y] of pares) { c += (x - ma) * (y - mbb); va += (x - ma) ** 2; vb += (y - mbb) ** 2; }
  return va && vb ? c / Math.sqrt(va * vb) : null;
}

export const NOTA_FISCAL = {
  EUA: 'Lei 14.754/2023: ganhos e rendimentos de aplicações no exterior (ações, ETFs, dividendos) de pessoa física são tributados a 15% ao ano, apurados na Declaração de Ajuste Anual, com compensação de perdas no exterior; o imposto retido nos EUA sobre dividendos pode ser deduzido nos limites da lei. Confirme com seu contador.',
  B3_ETF: 'ETF de renda variável na B3: 15% sobre o ganho de capital em operações normais (20% em day trade), recolhido via DARF até o último dia útil do mês seguinte, sem a isenção de R$ 20 mil das ações.',
};

function tabela(cab: string[], linhas: any[][]) {
  return '| ' + cab.join(' | ') + ' |\n|' + cab.map(() => '---').join('|') + '|\n' + linhas.map((l) => '| ' + l.map((x) => String(x ?? 'n/d').replace(/\|/g, '/')).join(' | ') + ' |').join('\n');
}

export function aberturaLivermore(ticker: string, mapa: any, moeda: string) {
  const p = mapa?.analysis?.fib?.projection;
  if (!mapa) return '';
  const alvo = p?.levels?.find((nivel: any) => nivel.ratio === 1)?.price;
  if (!p?.ready || p.operationalActive === false || !ok(alvo))
    return '**' + ticker + '** · Sem projeção vigente com alvo de 100%.';
  const { B, C } = p.anchors;
  const baixa = p.direction === 'baixa';
  const preco = (v: number) => dinPreco(v, moeda);
  const gatilho = (baixa ? 'abaixo de ' : 'acima de ') + preco(B.price);
  const invalidacao = (baixa ? 'acima de ' : 'abaixo de ') + preco(C.price);
  return '**' + ticker + '** · ' + (baixa ? 'Cenário de baixa. ' : 'Cenário de alta. ') +
    (p.confirmed ? 'Gatilho confirmado por fechamento ' : 'Projeção potencial, à espera de fechamento ') +
    gatilho + '. Alvo de 100% em ' + preco(alvo) +
    '. Invalidação operacional por fechamento ' + invalidacao + '.';
}


const fmtV = (v: any, d = 2) => fmt(v, d);
/** Tabela de Fibonacci do motor central: cada nível com tipo, timeframe, âncoras A/B/C (data, preço e base) e fórmula numérica. */
function fibCentralMd(f: any, moeda: string) {
  if (!f || f.disponivel === false) return `Fibonacci (motor central): não calculado${f?.motivo ? ' — ' + f.motivo : ''}.`;
  const an = f.ancoras, ap = (x: any) => (x ? `${din(x.preco, moeda)} em ${dm(x.data)} (${x.base})` : 'ainda não definido');
  const lin = (n: any) => [n.tipo, n.nivel, din(n.preco, moeda), n.formula, f.timeframe, `A ${dm(an.A.data)} · B ${dm(an.B.data)}${n.tipo === 'projeção' ? ' · C ' + dm(an.C?.data) : ''}`];
  return [
    `**Âncoras (motor central, ${f.timeframe}, perna de ${f.direcao}, candle ${f.candle}, ΔAB = |B−A| = ${fmt(f.amplitude)}):** A ${ap(an.A)}; B ${ap(an.B)}; C ${ap(an.C)}. Critério: ${f.criterio}.`,
    tabela(['Tipo', 'Nível', 'Preço', 'Fórmula', 'Timeframe', 'Âncoras'], [...f.retracoes, ...f.extensoes, ...f.projecoes].map(lin)),
    `Confirmação: ${f.confirmacao}. Invalidação: ${f.invalidacao}. ` + (f.projecao_confirmada ? `Projeção confirmada: fechamento de ${din(f.projecao_confirmada.fechamento, moeda)} em ${dm(f.projecao_confirmada.data)} além de B.` : 'Projeção ainda NÃO confirmada: nenhum fechamento além de B.'),
  ].join('\n\n');
}
/** Níveis do motor Livermore (os do texto do relatório) rotulados com as âncoras que os geraram. */
function fibLivermoreMd(mapa: any, moeda: string, candles: any[] = []) {
  const fib = mapa?.analysis?.fib, ret = fib?.structuralRetracement || fib?.retracement, proj = fib?.projection, tf = '1d';
  if (!ret?.anchors?.A || !ret?.anchors?.B) return '';
  const d = (a: any) => (a && ok(a.time) ? dm(new Date(a.time < 1e11 ? a.time * 1000 : a.time).toISOString().slice(0, 10)) : 'data n/d');
  const rot = (a: any) => (a ? `${din(a.price, moeda)} em ${d(a)} (pavio ${a.wick === 'high' ? 'máxima' : 'mínima'})` : 'n/d');
  const A = ret.anchors.A, B = ret.anchors.B, C = proj?.anchors?.C || ret.anchors.C, L = Math.abs(B.price - A.price), alta = ret.direction !== 'baixa';
  const rows: any[][] = [];
  // v1699: perna que o preço já ultrapassou não gera retração; ponto C do último candle ainda não é pivô confirmado.
  const dep = candles.filter((q: any) => q[0] > (B.time < 1e11 ? B.time : B.time / 1000)), passou = dep.some((q: any) => (alta ? q[2] > B.price * 1.0001 : q[3] < B.price * 0.9999));
  const seg = (t: number) => (t < 1e11 ? t : t / 1000), ult = candles.at(-1)?.[0], cProv = C && ok(C.time) && ult && seg(C.time) >= ult;
  if (!passou) for (const n of ret.levels || []) if (ok(n.price) && n.ratio > 0 && n.ratio < 1) rows.push(['retração', n.label, din(n.price, moeda), `B ${alta ? '−' : '+'} ΔAB × ${fmt(n.ratio, 3)} = ${fmt(B.price)} ${alta ? '−' : '+'} ${fmt(L)} × ${fmt(n.ratio, 3)}`, tf, `A ${d(A)} · B ${d(B)}`]);
  for (const n of proj?.levels || []) if (ok(n.price) && C) rows.push(['projeção', n.label, din(n.price, moeda), `C ${alta ? '+' : '−'} ΔAB × ${fmt(n.ratio, 3)} = ${fmt(C.price)} ${alta ? '+' : '−'} ${fmt(L)} × ${fmt(n.ratio, 3)}`, tf, `A ${d(A)} · B ${d(B)} · C ${d(C)}`]);
  const nota = (passou ? `\n\nRetração não calculada: o preço já passou de B (${din(B.price, moeda)}).` : '') + (cProv ? '\n\nO ponto C é do último candle e ainda não está confirmado: a projeção pode mudar no próximo fechamento.' : '');
  if (!rows.length) return nota.trim();
  return `**Níveis de Fibonacci citados na leitura do Livermore, com âncoras (ΔAB = |B−A| = ${fmt(L)}):** A ${rot(A)}; B ${rot(B)}; C ${C ? rot(C) : 'não definido'}; timeframe ${tf}.\n\n` + tabela(['Tipo', 'Nível', 'Preço', 'Fórmula', 'Timeframe', 'Âncoras'], rows) + nota;
}
function indicadoresCentraisMd(e: any) {
  const c = e?.central;
  if (!c || !c.candle_referencia) return '';
  const q = (x: any, d = 2) => (x && ok(x.valor) ? fmt(x.valor, d) : 'n/d');
  const aviso = c.parcial ? `**Candle do dia parcial** (${dm(c.ultimo_preco?.data)}, último preço ${fmt(c.ultimo_preco?.valor)}): o pregão ainda não fechou; os indicadores abaixo usam só barras fechadas até ${dm(c.candle_referencia.data)}.` : `Último candle fechado: ${dm(c.candle_referencia.data)}.`;
  return [
    aviso,
    tabela(['Indicador', 'Valor', 'Método', 'Período', 'Timeframe', 'Candle', 'Fonte'], [
      ['IFR', q(c.ifr), 'Wilder (semente SMA dos 14 primeiros; suavização RMA)', '14', c.timeframe, c.ifr.candle, c.fonte || 'n/d'],
      ['ATR', q(c.atr), 'Wilder (semente = média dos 14 primeiros TR)', '14', c.timeframe, c.atr.candle, c.fonte || 'n/d'],
      ['RVOL', q(c.rvol), c.rvol?.numerador != null ? `volume de ${dm(c.rvol.data_referencia)} (${fmt(c.rvol.numerador, 0)}) ÷ média das ${c.rvol.janela?.n} barras anteriores (${dm(c.rvol.janela?.de)} a ${dm(c.rvol.janela?.ate)}) = ${fmt(c.rvol.denominador, 0)}` : 'n/d', '20', c.timeframe, c.rvol.candle, c.fonte || 'n/d'],
      ['OBV', q(c.obv, 0), `acumulado desde ${dm(c.obv?.inicio)} (primeira barra da série); relativo, sem equivalência com o Profit`, 'série', c.timeframe, c.obv.candle, c.fonte || 'n/d'],
      ['Volume financeiro', c.volume?.financeiro_estimado != null ? fmt(c.volume.financeiro_estimado, 0) : 'n/d', 'ESTIMADO = volume × fechamento', '1 barra', c.timeframe, c.volume.candle, c.fonte || 'n/d'],
    ]),
    `_Assinatura da série: ${c.assinatura} · atualizado em ${c.atualizado_em}._`,
  ].join('\n\n');
}
/** Conferência entre módulos (validador do motor central): nunca escolhe vencedor entre valores conflitantes. */
function conferenciaMd(e: any, mapa: any) {
  const ic = IC(), c = e?.central;
  if (!ic || !c || !mapa?.analysis) return '';
  const m = mapa.analysis.metrics || {}, ref = c.candle_referencia?.data, parcial = c.parcial ? 'parcial' : 'fechado', tf = c.timeframe;
  const L: any[] = [];
  const add = (modulo: string, indicador: string, valor: any, candle: string, data: any) => { if (valor !== null && valor !== undefined) L.push({ modulo, indicador, valor, timeframe: tf, data_referencia: data, candle, fonte: c.fonte }); };
  add('motor central', 'IFR14', c.ifr?.valor != null ? Math.round(c.ifr.valor * 10) / 10 : null, c.ifr?.candle, ref);
  add('motor Livermore', 'IFR14', ok(m.rsi14) ? m.rsi14 : null, parcial, c.ultimo_preco?.data || ref);
  add('motor central', 'RVOL', c.rvol?.valor != null ? Math.round(c.rvol.valor * 100) / 100 : null, c.rvol?.candle, ref);
  add('motor Livermore', 'RVOL', ok(m.rvol) ? m.rvol : null, parcial, c.ultimo_preco?.data || ref);
  const fa = c.fibonacci, ret = mapa.analysis.fib?.structuralRetracement || mapa.analysis.fib?.retracement;
  if (fa?.disponivel && ret?.anchors?.A && ret?.anchors?.B) {
    add('motor central', 'Fibonacci A/B', { A: fa.ancoras.A.preco, B: fa.ancoras.B.preco }, 'fechado', ref);
    add('motor Livermore', 'Fibonacci A/B', { A: ret.anchors.A.price, B: ret.anchors.B.price }, 'fechado', ref);
  }
  const v = ic.validar(L, { tolerancias: { 'IFR14': 0.1, 'RVOL': 0.01, 'Fibonacci A/B': 0.01 } });
  const linhas = Object.entries(v.indicadores).map(([k, x]: any) => [k, x.status, x.explicacao]);
  return linhas.length ? tabela(['Indicador', 'Status', 'Explicação'], linhas) : '';
}

function livermoreMd(mapa: any, moeda: string, estudo: any = null, candles: any[] = []) {
  const p=mapa.analysis?.fib?.projection;
  const alvo=p?.levels?.find((nivel: any)=>nivel.ratio===1)?.price;
  const op=p?.ready&&p.operationalActive!==false&&p.anchors?.B&&p.anchors?.C&&ok(alvo)
    ? tabela(['Referência do subjacente para estudo com opções', 'Nível'], [
      ['Cenário direcional', p.direction==='baixa'?'Baixa (puts)':'Alta (calls)'],
      ['Gatilho por fechamento no pivô B', dinPreco(p.anchors.B.price, moeda)],
      ['Alvo de 100%', dinPreco(alvo, moeda)],
      ['Invalidação operacional em C', dinPreco(p.anchors.C.price, moeda)],
    ])
    : 'Sem projeção ativa com alvo de 100% para associar a um cenário com opções.';
  return [
    'Última barra da série diária: '+mapa.ultimoCandle,
    ...Object.values(mapa.leituras),
    ...(indicadoresCentraisMd(estudo) ? ['### Indicadores (motor central)', indicadoresCentraisMd(estudo)] : []),
    ...(fibLivermoreMd(mapa, moeda, candles) ? ['### Fibonacci rotulado', fibLivermoreMd(mapa, moeda, candles)] : []),
    ...(estudo?.central?.fibonacci ? ['### Fibonacci do motor central (âncoras A/B/C)', fibCentralMd(estudo.central.fibonacci, moeda)] : []),
    ...(conferenciaMd(estudo, mapa) ? ['### Conferência entre módulos', conferenciaMd(estudo, mapa)] : []),
    '### Contexto para estruturação com opções',
    op
  ].join('\n\n');
}

function tecnicoMd(tk: string, e: any, moeda: string) {
  if (!e) return `Sem candles suficientes para ${tk}.`;
  const t = e.tech || {}, D = t.dow || {}, E = t.elliott || {}, o = e.opcoes || {};
  const L = [
    ['Último candle', dm(e.ultimo)], ['Fechamento', fmt(e.close)], ['MM20 · MM50 · MM200 (diário)', `${fmt(e.ma20)} · ${fmt(e.ma50)} · ${fmt(e.ma200)}`],
    ['MM10s · MM40s (semanal)', `${fmt(e.w10)} · ${fmt(e.w40)}`], ['Preço contra as médias (diário / semanal)', `${e.dailyTrend} / ${e.weeklyTrend}`], [`IFR 14 (Wilder${e.central?.parcial ? ', só candles fechados' : ''})`, `${fmt(e.rsi, 1)} · ${t.mom || ''}`],
    ['Dow · primária / secundária', `${D.primaria || 'n/d'} / ${D.secundaria || 'n/d'}`], ['Pivô de reversão (Dow)', D.pivo ? `${fmt(D.pivo.v)} · ${D.pivo.tipo} (${dm(D.pivo.dia)})` : 'n/d'],
    ['Perna dominante', t.perna ? `${t.perna.direcao}: ${fmt(t.perna.de)} → ${fmt(t.perna.ate)}` : 'n/d'],
    [`Fibonacci 38,2% · 50% · 61,8% (retração = B − ΔAB × r, ΔAB = |B−A|; timeframe diário; ${t.perna ? 'A ' + fmt(t.perna.de) + ' em ' + dm(t.perna.inicio) + ' → B ' + fmt(t.perna.ate) + ' em ' + dm(t.perna.fim) + '; ' + (t.perna.origem || 'janela de 40 pregões') : 'âncoras n/d'})`, t.fibo ? t.fibo.map((q: any) => fmt(q.v)).join(' · ') : 'n/d'],
    ['Fibonaccing macro · grade completa (-61,8% a 161,8%)',
      Array.isArray(t.fiboMacroGrade) && t.fiboMacroGrade.length === 15 &&
      t.fiboMacroGrade.every((q: any) => ok(q.r) && ok(q.price))
       ? t.fiboMacroGrade.map((q: any) => fmt(q.r * 100, 1) + '%: ' + din(q.price, moeda)).join(' · ')
       : 'n/d — ancoragem ZigZag macro não certificada no motor de Pesquisa'],
    ['Elliott · ciclo', E.fase || 'n/d'], ['Base da projeção (C)', fmt(E.baseC)], ['Projeções 100% · 161,8% (projeção = C + ΔAB × r, a partir de C)', `${fmt(E.ext100)} · ${fmt(E.ext1618)} (se fechar além de B = ${fmt(E.gatilho)})`],
    ['Elástico MM20 · MM10s', `${pp(t.elastico20)} · ${pp(t.elastico10s)} (${t.zonaValor || 'n/d'})`],
    ['Afastamento das médias (esticamento)', t.esticamento?.texto || 'n/d'],
    ['Últimos 5 candles', (t.pa || []).length ? t.pa.map((q: any) => q.tipo + ' ' + dm(q.dia).slice(0, 5)).join(' · ') : 'sem inside bar ou pavio de rejeição'],
    ['Polaridade', t.pol ? `${t.pol.tipo} em ${fmt(t.pol.nivel)}` : 'sem nível rompido próximo'],
    ['Confluências (até 1%)', (t.conf || []).length ? t.conf.map((q: any) => `${q.nivel} ${fmt(q.valor)} + ${q.com.join(', ')}`).join(' · ') : 'nenhuma'],
    ['Referência acima / abaixo', `${t.refAlta ? fmt(t.refAlta[1]) + ' (' + t.refAlta[0] + ')' : 'n/d'} / ${t.refBaixa ? fmt(t.refBaixa[1]) + ' (' + t.refBaixa[0] + ')' : 'n/d'}`],
    ['Invalidação estrutural da Pesquisa', t.invalidacao ? `${fmt(t.invalidacao.v)} (${t.invalidacao.tipo})` : 'n/d'],
  ];
  const op = [
    ['Venda coberta (strike de referência acima do preço)', o.venda_coberta != null ? dinPreco(o.venda_coberta, moeda) : 'sem resistência próxima'],
    ['Trava de alta (compra no suporte / venda na resistência)', o.trava_alta ? `${dinPreco(o.trava_alta.comprada, moeda)} / ${dinPreco(o.trava_alta.vendida, moeda)}` : 'n/d'],
    ['Trava de baixa (compra na resistência / venda no suporte)', o.trava_baixa ? `${dinPreco(o.trava_baixa.comprada, moeda)} / ${dinPreco(o.trava_baixa.vendida, moeda)}` : 'n/d'],
    [`Compra a seco de ${o.direcao === 'baixa' ? 'puts' : 'calls'} (perna de ${o.direcao || 'n/d'}): gatilho / alvo de extensão`, `${dinPreco(o.compra_seco_gatilho, moeda)} / ${dinPreco(o.alvo_extensao, moeda)}`],
    ['Invalidação técnica', dinPreco(o.invalidacao, moeda)],
  ];
  const central = indicadoresCentraisMd(e), fibC = e.central?.fibonacci ? fibCentralMd(e.central.fibonacci, moeda) : '';
  return `${tabela(['Mapa técnico', 'Valor'], L)}${central ? '\n\n### Indicadores (motor central)\n' + central : ''}${fibC ? '\n\n### Fibonacci do motor central (âncoras A/B/C)\n' + fibC : ''}\n\n### Contexto para estruturação com opções\n${tabela(['Estrutura', 'Níveis de referência'], op)}\n\nRSI ${fmt(e.rsi, 1)} e elástico de ${pp(t.elastico20)} até a MM20: ${ok(e.rsi) && e.rsi >= 70 ? 'prêmios de calls tendem a estar mais caros — contexto que favorece estudar venda coberta/travas de alta com strike na resistência.' : ok(e.rsi) && e.rsi <= 30 ? 'contexto de sobrevenda — estudar travas de alta com risco limitado no suporte em vez de compra a seco alavancada.' : 'momento neutro — a escolha da estrutura depende do rompimento da referência acima ou da perda da referência abaixo.'} Níveis educacionais; confira liquidez, vencimento e volatilidade implícita na plataforma.`;
}

function fundamentosMd(f: any, v: any) {
  const m = f.moeda;
  const L = [
    ['Cotação', `${din(f.preco, m)} · ${horaBR(f.hora)}${f.preco_fonte ? ' · ' + f.preco_fonte : ''}`], ['Valor de mercado', grande(f.valor_mercado, m)], ['Setor / indústria', f.setor_app || `${f.setor || 'n/d'} / ${f.industria || 'n/d'}`],
    ['P/L · P/VP · EV/EBITDA', `${sit(f, 'pl', fmt(f.pl))} · ${sit(f, 'pvp', fmt(f.pvp))} · ${v?.financeiro ? 'não se aplica (financeira)' : sit(f, 'ev_ebitda', fmt(f.ev_ebitda))}`], ['LPA · VPA', `${din(f.lpa, m)} · ${din(f.vpa, m)}`],
    ['ROE · margem líquida · margem EBITDA', `${sit(f, 'roe', pct(f.roe))} · ${sit(f, 'margem_liquida', pct(f.margem_liquida))} · ${v?.financeiro ? 'não se aplica' : sit(f, 'margem_ebitda', pct(f.margem_ebitda))}`],
    ['Dividend yield · payout', `${sit(f, 'dividend_yield', pct(f.dy))} · ${sit(f, 'payout', pct(f.payout))}`], ['Proventos últimos 12 meses (por ação)', din(f.dividendos_12m, m) + (f.dividendos_12m_base ? ` · ${f.dividendos_12m_base}` : '')],
    ['Dívida total · caixa', `${grande(f.divida_total, m)} · ${grande(f.caixa, m)}`], ['FCO · FCL (12 meses)', `${grande(f.fco, m)} · ${grande(f.fcl, m)}`],
    ['Mínima · máxima 52 semanas', `${din(f.min52, m)} · ${din(f.max52, m)}`], ['Próximo resultado · data com', `${dm(f.proximo_resultado)} · ${dm(f.data_com)}`],
  ];
  let out = tabela(['Fundamentos', 'Valor'], L);
  const ql = qualidadeLucro(f);
  const qRows = [
    ['Conversão de caixa (FCO ÷ Lucro)', ok(ql.conversaoCaixa) ? `${fmt(ql.conversaoCaixa, 2)}x (${ql.conversaoCaixa >= 1 ? 'sólida' : ql.conversaoCaixa >= 0.7 ? 'moderada' : 'atenção'})` : sit(f, 'conversao', '—')],
    ['Dívida líquida', ok(ql.divLiq) ? (ql.divLiq < 0 ? `Caixa líquido de ${grande(Math.abs(ql.divLiq), m)}` : grande(ql.divLiq, m)) : '—'],
    ...(v?.financeiro ? [] : [['ROIC (EBIT após 34% de imposto ÷ capital investido)', sit(f, 'roic', pct(f.roic))], ['Dívida líquida ÷ EBITDA', ok(f.div_liq_ebitda) ? fmt(f.div_liq_ebitda) + 'x' : sit(f, 'div_liq_ebitda', '—')]]),
    ['Dívida líquida ÷ FCO', ok(ql.divLiqFco) ? (ql.divLiqFco < 0 ? 'Caixa líquido' : `${fmt(ql.divLiqFco, 2)}x`) : '—'],
    ['Lucro vs. mediana histórica', ql.tendenciaLucro || '—'],
  ];
  out += '\n\n### Qualidade do lucro e saúde financeira\n' + tabela(['Indicador', 'Leitura'], qRows);
  if (ql.alertas.length) out += '\n\n**Alertas de qualidade:** ' + ql.alertas.join(' · ');
  if (v) {
    const P = v.premissas;
    const faixaTxt = v.dcf?.faixa ? `Conservador ${din(v.dcf.faixa.conservador, m)} · Base ${din(v.dcf.faixa.base, m)} · Otimista ${din(v.dcf.faixa.otimista, m)}` : '';
    const dcfForm = v.dcf ? `FCL ${grande(v.dcf.fcl, m)}${v.dcf.ciclico ? ` (${f.cert ? 'mediana de 5 anos da CVM' : 'mediana histórica'} · setor cíclico${v.dcf.cambio ? ' · convertida a ' + fmt(v.dcf.cambio) + ' por dólar' : ''})` : ''}, WACC ${pct(P.wacc)}, cresc. ${pct(P.crescimento)}, perp. ${pct(P.perpetuidade)}, ${P.anos} anos (${P.origem})` : v.dcfMotivo;
    out += `\n\n### Preço justo (${m === 'USD' ? 'US$' : 'R$'})\n` + tabela(['Método', 'Preço justo', 'Margem de segurança', 'Fórmula'], [
      ['Graham', v.graham == null ? sit(f, 'graham', 'n/d') : din(v.graham, m), v.graham == null ? '—' : pct(v.margens.graham), '√(22,5 × LPA × VPA)'],
      ['Bazin (6%)', din(v.bazin, m), pct(v.margens.bazin), v.bazin == null ? 'sem proventos de 12 meses confirmados' : 'proventos 12m ÷ 6%'],
      ['DCF (Base)', v.dcf ? din(v.dcf.preco, m) : 'não calculável', pct(v.margens.dcf), dcfForm],
      ...(faixaTxt ? [['Faixa DCF (3 cenários)', faixaTxt, 'Sensibilidade ±15% FCL / ±1,5 p.p. WACC', 'Conservador · Base · Otimista']] : []),
    ]) + '\n\nMargem de segurança = (preço justo − cotação) ÷ preço justo. Estimativas condicionais, não preço-alvo. O preço justo dos Rankings é a média dos métodos do setor e usa em Bazin um yield mínimo que acompanha o juro real; por isso pode ser diferente dos 6% fixos daqui.' + (v.dcf?.sensibilidade ? `\n\nPremissas do DCF: ${v.dcf.premissas}. Se o caixa livre cair 10%, o valor muda ${fmt(v.dcf.sensibilidade.queda, 1)}%; ${fmt(v.dcf.sensibilidade.terminal, 0)}% do valor vem depois do ano ${v.premissas.anos}.${v.dcf.premissas === 'frágeis' ? ' Use como cenário, não como referência.' : ''}` : '');
  }
  const T = trimestres(f), mb = f.moeda_serie || f.moeda_balanco || m, vl = (x: any) => (x == null ? '—' : typeof x === 'string' ? x : pp(x, 1));
  if (T.length) out += '\n\n### Últimos trimestres\n' + tabela(['Trimestre', 'Receita', 'Lucro líquido', 'Lucro QoQ', 'Lucro YoY'], T.map((q) => [dm(q.data), grande(q.receita, mb), grande(q.lucro, mb), vl(q.qoq), vl(q.yoy)])) + (mb !== m ? `\n\nBalanço divulgado em ${mb === 'USD' ? 'dólar' : mb} pela fonte; valores trimestrais nessa moeda.` : '');
  if (f.dividendos?.length) out += '\n\n### Proventos recentes\n' + tabela(['Data ex (dia seguinte à data com)', 'Valor por ação'], f.dividendos.slice(-6).reverse().map((d: any) => [dm(d.data), din(d.valor, m)]));
  return out;
}

function etfMd(f: any, extra: any) {
  const m = f.moeda, I = f.etf_info || {};
  const L = [['Cotação', din(f.preco, m)], ['Categoria', I.categoria || 'n/d'], ['Gestora', I.familia || 'n/d'], ['Taxa de administração', pct(I.taxa, 2)], ['Patrimônio', grande(I.patrimonio, m)],
    ['Retorno no ano', pct(I.ytd)], ['Dividend yield', pct(f.dy)], ['Mínima · máxima 52 semanas', `${din(f.min52, m)} · ${din(f.max52, m)}`],
    ['Correlação com o dólar (USD/BRL, 120 pregões)', extra?.corrDolar != null ? fmt(extra.corrDolar, 2) : 'n/d']];
  let out = tabela(['ETF', 'Valor'], L);
  if (I.maiores?.length) out += '\n\n' + tabela(['Maiores posições', 'Peso'], I.maiores.map((h: any) => [h.nome, pct(h.peso)]));
  out += `\n\n### Análise macro/setorial e cambial\nETF não tem balanço de empresa: a leitura usa categoria, custo, composição e câmbio. ${f.mercado === 'EUA' ? 'Para o investidor brasileiro, o retorno em reais soma a variação do ativo em dólar e a variação do USD/BRL' : 'Ativo em reais'}${extra?.corrDolar != null ? `; correlação de ${fmt(extra.corrDolar, 2)} com o dólar nos últimos 120 pregões (${Math.abs(extra.corrDolar) < 0.2 ? 'baixa' : Math.abs(extra.corrDolar) < 0.5 ? 'moderada' : 'alta'})` : ''}.\n\n**Nota tributária:** ${f.mercado === 'EUA' ? NOTA_FISCAL.EUA : NOTA_FISCAL.B3_ETF}`;
  return out;
}

/** Relatório completo montado pelo código para um ativo, conforme o modo. */
export function ativoMd(modo: string, f: any, calc: any) {
  const v = calc?.valuation, e = calc?.estudo, cab = `## ${f.ticker} · ${f.nome}\n${f.mercado === 'B3' ? 'B3' : 'Exterior (EUA)'} · ${f.etf ? 'ETF' : 'Ação'} · moeda ${f.moeda} · cotação ${din(f.preco, f.moeda)}${ok(f.variacao_dia) ? ` (${pp(f.variacao_dia)} no dia)` : ''}`;
  const partes = [cab];
  if (modo !== 'TECNICO') partes.push('### Fundamentos e valuation\n' + (f.etf ? etfMd(f, calc) : fundamentosMd(f, v)));
  if (modo === 'TECNICO' || modo === 'CARTEIRA') partes.push('### Análise técnica (Dow, Elliott, Fibonacci, price action)\n' + (calc?.serie_pdf?.mapa ? livermoreMd(calc.serie_pdf.mapa, f.moeda, e, calc.serie_pdf.candles || []) : tecnicoMd(f.ticker, e, f.moeda)));
  if(calc?.serie_pdf?.base_preco==='sem_proventos')partes.push('Série diária sem ajuste por proventos. Desdobramentos seguem os preços históricos do provedor.');
  if(modo==='TECNICO'&&calc?.historico?.metodologia)partes.push('_Histórico: '+calc.historico.metodologia+' · '+String(calc.historico.fonte||'')+'_');
  if (f.mercado === 'EUA' && !f.etf && modo !== 'TECNICO') partes.push('**Nota tributária:** ' + NOTA_FISCAL.EUA);
  if (f.avisos?.length) partes.push('_Avisos de coleta: ' + f.avisos.join(' · ').slice(0, 300) + '_');
  return partes.join('\n\n');
}

/** v1696: Dow da tabela = o do texto e dos gráficos (motor Livermore). Dois motores davam "lateral" e "baixa" no mesmo PDF. */
const dowPrimaria = (x: any) => /tendência primária ([\p{L}]+)/u.exec(x?.serie_pdf?.mapa?.leituras?.structure || '')?.[1] || x?.estudo?.tech?.dow?.primaria || 'n/d';
const med = (f: any, k: string) => (f.setor_med?.[k] == null ? 'n/d' : `${k === 'roe' ? fmt(f.setor_med.roe, 1) + '%' : fmt(f.setor_med[k])} (${fmt(f.setor_med.n, 0)} empresas)`);
/** v1697: macro que pesa em cada empresa e o que faria a leitura mudar. Tudo sai dos números do relatório. */
export function mudaMd(fs: any[], calcs: Record<string, any>, macro: any) {
  const br = (f: any) => f.mercado === 'B3', mm: string[] = [];
  const V = (v: any) => (ok(v) ? fmt(v) + '%' : null);
  const linhaMacro = [V(macro?.selic) && fs.some(br) ? `Selic ${V(macro.selic)}` : '', V(macro?.ipca12) && fs.some(br) ? `IPCA em 12 meses ${V(macro.ipca12)}` : '', V(macro?.fed) ? `juro do Fed ${V(macro.fed)}` : '', V(macro?.us10y) ? `Treasury de 10 anos ${V(macro.us10y)}` : ''].filter(Boolean).join(' · ');
  for (const f of fs) {
    const s = `${f.setor_app || ''} ${f.setor || ''} ${f.industria || ''}`, fin = calcs[f.ticker]?.valuation?.financeiro, cd = calcs[f.ticker]?.corrDolar;
    const o = fin ? 'juros (margem do crédito, resultado financeiro) e inadimplência' : /oil|petr|gas/i.test(s) ? 'preço do petróleo e dólar' : /mining|minera|steel|sider|materials|commod|c[ií]clic/i.test(s) ? 'preço da commodity que vende, demanda da China e dólar' : /utilit|el[eé]tric|sanea|energia/i.test(s) ? 'juros longos (dívida e taxa de desconto) e reajuste das tarifas' : /retail|varejo|consumer|consumo/i.test(s) ? 'juros, renda e crédito das famílias' : /tech|software|semicond/i.test(s) ? 'juros longos dos EUA e ciclo de investimento em tecnologia' : /real estate|imob|constru/i.test(s) ? 'juros longos e crédito imobiliário' : 'juros, atividade e câmbio';
    mm.push(`- **${f.ticker}**: ${o}.${ok(cd) ? ` Correlação com o dólar de ${fmt(cd, 2)} em 120 pregões (${Math.abs(cd) < 0.3 ? 'fraca' : Math.abs(cd) < 0.6 ? 'moderada' : 'forte'}).` : ''}`);
  }
  const L = fs.map((f) => {
    const v = calcs[f.ticker]?.valuation, d = calcs[f.ticker]?.serie_pdf?.mapa?.analysis?.dow, m = f.moeda, p: string[] = [];
    for (const [n, x] of [['Graham', v?.graham], ['Bazin', v?.bazin], ['DCF', v?.dcf?.preco]] as const) if (ok(x) && (x as number) > 0) p.push((f.preco as number) < (x as number) ? `acima de ${din(x, m)} acaba a margem de segurança por ${n}` : `abaixo de ${din(x, m)} passa a haver margem por ${n}`);
    if (ok(d?.reversalPivot?.price) && !d.brokenByClose) p.push(`fechamento além de ${din(d.reversalPivot.price, m)} muda a tendência atual (${dowPrimaria(calcs[f.ticker])})`);
    if (!v?.financeiro && ok(f.div_liq_ebitda) && f.div_liq_ebitda > 0) p.push(`dívida líquida acima de ${fmt(Math.max(3, Math.ceil(f.div_liq_ebitda + 1)), 0)}x o EBITDA (hoje ${fmt(f.div_liq_ebitda)}x)`);
    if (ok(f.setor_med?.roe) && ok(f.roe)) p.push(f.roe * 100 >= f.setor_med.roe ? `ROE abaixo da mediana do setor, ${fmt(f.setor_med.roe, 1)}%` : `ROE acima da mediana do setor, ${fmt(f.setor_med.roe, 1)}%`);
    if (f.proximo_resultado) p.push(`próximo balanço em ${dm(f.proximo_resultado)}`);
    return p.length ? `### ${f.ticker}\n${p.slice(0, 6).map((x) => '- ' + x[0].toUpperCase() + x.slice(1) + '.').join('\n')}` : '';
  }).filter(Boolean);
  return `\n\n## Macro que pesa em cada empresa\n${linhaMacro ? linhaMacro + '.\n\n' : ''}${mm.join('\n')}` + (L.length ? `\n\n## O que faria a leitura mudar\n${L.join('\n\n')}` : '');
}
export function compareMd(fs: any[], calcs: Record<string, any>, macro: any = null) {
  const c = (f: any) => calcs[f.ticker] || {};
  const lin = (rot: string, fn: (f: any) => any) => [rot, ...fs.map(fn)];
  return '## Comparação lado a lado\n' + tabela(['Indicador', ...fs.map((f) => f.ticker)], [
    lin('Mercado · tipo', (f) => `${f.mercado} · ${f.etf ? 'ETF' : 'Ação'}`), lin('Cotação', (f) => din(f.preco, f.moeda)), lin('Valor de mercado', (f) => grande(f.valor_mercado, f.moeda)),
    lin('P/L', (f) => sit(f, 'pl', fmt(f.pl))), lin('P/VP', (f) => sit(f, 'pvp', fmt(f.pvp))), lin('EV/EBITDA', (f) => (c(f).valuation?.financeiro ? 'não se aplica' : sit(f, 'ev_ebitda', fmt(f.ev_ebitda)))), lin('ROE', (f) => sit(f, 'roe', pct(f.roe))), lin('ROIC', (f) => (c(f).valuation?.financeiro ? 'não se aplica' : sit(f, 'roic', pct(f.roic)))), lin('Dívida líquida ÷ EBITDA', (f) => (c(f).valuation?.financeiro ? 'não se aplica' : ok(f.div_liq_ebitda) ? fmt(f.div_liq_ebitda) + 'x' : sit(f, 'div_liq_ebitda', 'n/d'))), lin('P/L mediano do setor', (f) => med(f, 'pl')), lin('ROE mediano do setor', (f) => med(f, 'roe')), lin('Margem líquida', (f) => sit(f, 'margem_liquida', pct(f.margem_liquida))),
    lin('Dividend yield', (f) => pct(f.dy)), lin('Payout', (f) => sit(f, 'payout', pct(f.payout))), lin('Graham · margem', (f) => (c(f).valuation ? c(f).valuation.graham == null ? sit(f, 'graham', 'n/d') : `${din(c(f).valuation.graham, f.moeda)} · ${pct(c(f).valuation.margens.graham)}` : 'n/a')),
    lin('Bazin · margem', (f) => (c(f).valuation ? c(f).valuation.bazin == null ? sit(f, 'bazin', 'n/d') : `${din(c(f).valuation.bazin, f.moeda)} · ${pct(c(f).valuation.margens.bazin)}` : 'n/a')),
    lin('Preço contra as médias (diário / semanal)', (f) => (c(f).estudo ? `${c(f).estudo.dailyTrend} / ${c(f).estudo.weeklyTrend}` : 'n/d')), lin('Tendência primária (topos e fundos)', (f) => dowPrimaria(c(f))),
    lin('RSI 14 (preço ajustado por proventos)', (f) => fmt(c(f).estudo?.rsi, 1)), lin('Elástico MM20', (f) => pp(c(f).estudo?.tech?.elastico20)), 
    lin('Correlação com o dólar', (f) => (c(f).corrDolar != null ? fmt(c(f).corrDolar, 2) : 'n/d')),
  ]) + '\n\nMoedas nativas mantidas (R$ para B3, US$ para EUA); compare múltiplos, não preços.' + (fs.some((f) => f.base_fundamentos) ? `\n\nBase dos múltiplos: ${fs.map((f) => `${f.ticker}, ${f.base_fundamentos || 'coleta do relatório'}`).join('; ')}. ${fs.every((f) => f.cert) ? 'Caixa, dívida e trimestres vêm da mesma ficha.' : 'Fluxo de caixa, dívida total e trimestres vêm da coleta do relatório.'}` : '') + mudaMd(fs, calcs, macro);
}

export function carteiraMd(fs: any[], calcs: Record<string, any>) {
  const n = fs.length, porMercado = fs.reduce((a: any, f) => ((a[f.mercado] = (a[f.mercado] || 0) + 1), a), {}), porSetor = fs.reduce((a: any, f) => { const s = f.etf ? 'ETF · ' + (f.etf_info?.categoria || 'n/d') : f.setor || 'n/d'; a[s] = (a[s] || 0) + 1; return a; }, {});
  const exterior = (porMercado.EUA || 0) / n;
  return '## Diagnóstico da carteira\n' + tabela(['Ativo', 'Mercado', 'Tipo/Setor', 'Cotação', 'Estrutura diária/semanal', 'RSI 14', 'Elástico MM20', 'Correlação c/ dólar'], fs.map((f) => { const e = calcs[f.ticker]?.estudo; return [f.ticker, f.mercado, f.etf ? 'ETF' : f.setor || 'n/d', din(f.preco, f.moeda), e ? `${e.dailyTrend}/${e.weeklyTrend}` : 'n/d', fmt(e?.rsi, 1), pp(e?.tech?.elastico20), calcs[f.ticker]?.corrDolar != null ? fmt(calcs[f.ticker].corrDolar, 2) : 'n/d']; })) +
    `\n\n### Exposição e concentração (por número de ativos; pesos não informados)\n- Exposição cambial: ${fmt(exterior * 100, 0)}% dos ativos negociados em dólar (${porMercado.EUA || 0} de ${n}).\n- Setores: ${Object.entries(porSetor).map(([s, q]) => `${s} (${q})`).join(', ')}.\n- Maior concentração setorial: ${Object.entries(porSetor).sort((a: any, b: any) => b[1] - a[1])[0]?.[0] || 'n/d'}.\n- Momento técnico: ${fs.filter((f) => calcs[f.ticker]?.estudo?.weeklyTrend === 'alta').length} em alta no semanal, ${fs.filter((f) => calcs[f.ticker]?.estudo?.weeklyTrend === 'baixa').length} em baixa; ${fs.filter((f) => (calcs[f.ticker]?.estudo?.rsi ?? 0) >= 70).length} em sobrecompra (RSI ≥ 70).` +
    (porMercado.EUA ? '\n\n**Nota tributária:** ' + NOTA_FISCAL.EUA : '');
}
