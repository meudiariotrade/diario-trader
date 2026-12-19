// v1629: as outras etapas do SEPA de Mark Minervini, depois das 8 condições do Trend Template.
// Etapa 2 · Fundamentos: lucro por ação e receita por trimestre (SEC EDGAR XBRL, 10-Q e 10-K), contra o mesmo trimestre do ano anterior.
// Etapa 3 · Ponto de compra: base em contração (VCP do motor canônico), volume secando e preço até 5% acima do pivô.
// Etapa 4 · Mercado: S&P 500 (SPY) acima da MM50 e da MM200, com a MM200 subindo.
// Risco: stop no máximo 8% abaixo da entrada e alvo em 2,5 vezes o risco (já no plano da varredura).
// Catalisador (notícia, produto novo) não é verificado: o app só mostra se o setor está entre os mais fortes.
// Funções puras: a coleta na SEC e no Yahoo fica no script da varredura.

export const REGRAS = Object.freeze({
  lucroMin: 25,      // % do lucro por ação diluído no último trimestre contra o mesmo trimestre do ano anterior
  receitaMin: 20,    // % da receita no mesmo critério
  pivoMax: 5,        // % acima do pivô, no máximo (acima disso está esticada)
  pivoMin: -5,       // % abaixo do pivô, no mínimo (abaixo disso a base ainda está se formando)
  volumeRompe: 1.4,  // volume do dia contra a média de 50 pregões para contar como rompimento com volume
  setoresLideres: 3, // quantos setores, pela força relativa mediana, contam como líderes
  diasMaxTrimestre: 200, // o último trimestre não pode ter terminado há mais de ~6 meses
  vcpJanela: 130,    // pregões olhados para a base (~6 meses)
  vcpLado: 5,        // pregões de cada lado para uma máxima de oscilação
  vcpJunta: 2,       // recuo menor que isso (%) se junta ao anterior
  vcpTolera: 1.15,   // cada contração pode ser até 15% maior que a anterior sem quebrar a sequência
  vcpMin: 2, vcpMax: 6, // número de contrações
  vcpPrimeiraMax: 35, // % da primeira contração, no máximo
  vcpUltimaMax: 10   // % da última contração, no máximo (base apertada)
});

export const ETAPAS = Object.freeze([
  'Trend Template (8 condições)',
  'Lucro e receita crescendo',
  'Base e ponto de compra',
  'Mercado em alta'
]);

const REV = ['RevenueFromContractWithCustomerExcludingAssessedTax', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'Revenues', 'SalesRevenueNet'];
const LUCRO = ['NetIncomeLoss', 'NetIncomeLossAvailableToCommonStockholdersBasic', 'ProfitLoss'];
const EPS = ['EarningsPerShareDiluted', 'EarningsPerShareBasicAndDiluted', 'EarningsPerShareBasic'];
const r1 = n => Number.isFinite(n) ? Math.round(n * 10) / 10 : null;
const r2 = n => Number.isFinite(n) ? Math.round(n * 100) / 100 : null;

// Trimestres de calendário (CYaaaaQn) de um conceito XBRL. A SEC já marca cada fato trimestral com "frame";
// o 4º trimestre, que quase nunca vem separado, sai do ano (CYaaaa) menos os três primeiros.
export function trimestres(facts, tags, unidade) {
  let melhor = null;
  for (const tag of tags) {
    const rows = facts?.['us-gaap']?.[tag]?.units?.[unidade] || [];
    const q = new Map(), ano = new Map();
    for (const x of rows) {
      if (typeof x?.val !== 'number' || !Number.isFinite(x.val) || !x.frame) continue;
      const mq = /^CY(\d{4})Q([1-4])$/.exec(x.frame), ma = /^CY(\d{4})$/.exec(x.frame);
      if (mq) q.set(mq[1] + 'Q' + mq[2], { val: x.val, fim: x.end, derivado: false });
      else if (ma) ano.set(ma[1], { val: x.val, fim: x.end });
    }
    for (const [a, v] of ano) {
      const k = a + 'Q4';
      if (q.has(k)) continue;
      const tres = [1, 2, 3].map(n => q.get(a + 'Q' + n));
      if (tres.every(Boolean)) q.set(k, { val: v.val - tres.reduce((s, t) => s + t.val, 0), fim: v.fim, derivado: true });
    }
    if (!q.size) continue;
    const ult = [...q.keys()].sort().at(-1);
    if (!melhor || ult > melhor.ult) melhor = { tag, q, ult };
  }
  return melhor;
}

const anterior = k => { const a = Number(k.slice(0, 4)), n = Number(k.slice(5)); return n === 1 ? (a - 1) + 'Q4' : a + 'Q' + (n - 1); };
const anoAntes = k => (Number(k.slice(0, 4)) - 1) + k.slice(4);

// Crescimento contra o mesmo trimestre do ano anterior. Base negativa e lucro atual positivo = virou lucro.
export function crescimentoTri(serie, k) {
  const cur = serie?.q?.get(k), old = serie?.q?.get(anoAntes(k));
  if (!cur || !old) return { valor: null, status: 'sem_dado' };
  if (old.val <= 0 && cur.val > 0) return { valor: null, status: 'virou_lucro' };
  if (old.val <= 0) return { valor: null, status: 'base_negativa' };
  return { valor: r1((cur.val / old.val - 1) * 100), status: 'ok' };
}

export function fundamentosSepa(facts, agora = new Date()) {
  const eps = trimestres(facts, EPS, 'USD/shares');
  const rec = trimestres(facts, REV, 'USD');
  const luc = trimestres(facts, LUCRO, 'USD');
  if (!eps || !rec) return { ok: false, motivo: 'Sem balanço trimestral na SEC', disponivel: false };
  const k = eps.ult;
  const fim = eps.q.get(k)?.fim;
  if (fim && (agora - Date.parse(fim)) / 864e5 > REGRAS.diasMaxTrimestre) return { ok: false, motivo: 'Último trimestre na SEC é antigo', disponivel: false, trimestre: k };
  const gL = crescimentoTri(eps, k), gLa = crescimentoTri(eps, anterior(k));
  const kr = rec.q.has(k) ? k : rec.ult;
  const gR = crescimentoTri(rec, kr), gRa = crescimentoTri(rec, anterior(kr));
  const margem = (kk, ss) => { const l = luc?.q?.get(kk)?.val, r = rec.q.get(kk)?.val; return Number.isFinite(l) && r > 0 ? l / r * 100 : null; };
  const mAtual = margem(k), mAntes = margem(anoAntes(k));
  const lucroOk = gL.status === 'virou_lucro' || (gL.valor != null && gL.valor >= REGRAS.lucroMin);
  const receitaOk = gR.valor != null && gR.valor >= REGRAS.receitaMin;
  const acelera = gL.valor != null && gLa.valor != null ? gL.valor > gLa.valor : null;
  const margemSobe = mAtual != null && mAntes != null ? mAtual > mAntes : null;
  const ok = lucroOk && receitaOk && (acelera === true || margemSobe === true);
  const motivo = ok ? '' : !lucroOk ? 'Lucro por ação abaixo de +' + REGRAS.lucroMin + '% no trimestre'
    : !receitaOk ? 'Receita abaixo de +' + REGRAS.receitaMin + '% no trimestre' : 'Lucro sem aceleração e margem sem melhora';
  return {
    ok, motivo, disponivel: true, trimestre: k, fimTrimestre: fim || null,
    lucro: gL.valor, lucroStatus: gL.status, lucroAnterior: gLa.valor, acelera,
    receita: gR.valor, receitaAnterior: gRa.valor,
    margem: r1(mAtual), margemAnoAntes: r1(mAntes), margemSobe,
    lucroDerivado: !!eps.q.get(k)?.derivado
  };
}

// Contrações da base (VCP) como Minervini descreve: do topo da base, recuos cada vez menores (2 a 6),
// o último apertado. Cada recuo vai de uma máxima de oscilação (a maior de ±5 pregões) até a menor mínima
// antes da próxima; recuos de menos de 2% se juntam ao anterior. O topo da base não conta os últimos 5 pregões,
// para que o dia do rompimento não apague a base. O pivô é a máxima de onde partiu o último recuo.
export function contracoesVcp(candles, R = REGRAS) {
  if (!Array.isArray(candles) || candles.length < 40) return { ok: false, contracoes: [], motivo: 'Histórico curto' };
  const s = candles.slice(-R.vcpJanela), k = R.vcpLado, n0 = s.length;
  let topo = 0;
  for (let i = 1; i < n0 - 5; i++) if (s[i].h >= s[topo].h) topo = i;
  const altos = [topo];
  for (let i = topo + 1; i < n0; i++) {
    let pico = true;
    for (let j = Math.max(topo, i - k); j <= Math.min(n0 - 1, i + k); j++) if (j !== i && s[j].h > s[i].h) { pico = false; break; }
    if (pico) altos.push(i);
  }
  const pernas = [];
  for (let a = 0; a < altos.length; a++) {
    const i = altos[a], fim = a + 1 < altos.length ? altos[a + 1] : n0;
    let baixo = Infinity;
    for (let j = i + 1; j < fim; j++) if (s[j].l < baixo) baixo = s[j].l;
    if (Number.isFinite(baixo)) pernas.push({ alto: s[i].h, baixo });
  }
  for (let x = 1; x < pernas.length;) {
    const q = pernas[x];
    if ((q.alto - q.baixo) / q.alto * 100 < R.vcpJunta) { pernas[x - 1].baixo = Math.min(pernas[x - 1].baixo, q.baixo); pernas.splice(x, 1); }
    else x++;
  }
  if (pernas.length && (pernas[0].alto - pernas[0].baixo) / pernas[0].alto * 100 < R.vcpJunta) pernas.shift();
  const prof = pernas.map(p => r1((p.alto - p.baixo) / p.alto * 100));
  const n = prof.length;
  const diminui = prof.every((d, i) => i === 0 || d < prof[i - 1] * R.vcpTolera);
  const ult = pernas.at(-1);
  const ok = n >= R.vcpMin && n <= R.vcpMax && diminui && prof[0] <= R.vcpPrimeiraMax && prof.at(-1) <= R.vcpUltimaMax;
  const motivo = ok ? '' : n < R.vcpMin ? 'Base com menos de ' + R.vcpMin + ' contrações' : n > R.vcpMax ? 'Base com mais de ' + R.vcpMax + ' contrações'
    : !diminui ? 'Contrações não estão diminuindo' : prof[0] > R.vcpPrimeiraMax ? 'Primeira contração funda demais (' + prof[0] + '%)' : 'Última contração ainda larga (' + prof.at(-1) + '%)';
  return { ok, contracoes: prof, motivo, pivo: ult ? r2(ult.alto) : null, fundo: ult ? r2(ult.baixo) : null, topoBase: r2(s[topo].h) };
}

const media = (arr, k) => arr.length >= k ? arr.slice(-k).reduce((s, x) => s + x, 0) / k : null;

export function pontoCompra(candles, plano, vcp = null) {
  if (!plano || !Array.isArray(candles) || candles.length < 60) return { ok: false, motivo: 'Sem plano de compra' };
  vcp = vcp || { ok: !!plano.vcp, contracoes: [] };
  const vol = candles.map(c => Number(c.v) || 0), p = candles.at(-1).c;
  const v10 = media(vol, 10), v50 = media(vol, 50), vDia = vol.at(-1);
  const volumeSeco = v10 != null && v50 > 0 ? v10 < v50 : null;
  // Distância até o pivô da base (máxima da última contração); sem base contada, o gatilho do plano.
  const pivo = vcp.pivo > 0 ? vcp.pivo : plano.gatilho;
  const distPivo = pivo > 0 ? r1((p / pivo - 1) * 100) : null;
  const naZona = distPivo != null && distPivo >= REGRAS.pivoMin && distPivo <= REGRAS.pivoMax;
  const rompeuComVolume = p > pivo && v50 > 0 && vDia >= v50 * REGRAS.volumeRompe;
  const ok = !!vcp.ok && naZona && (volumeSeco === true || rompeuComVolume);
  const motivo = ok ? '' : !vcp.ok ? (vcp.motivo || 'Base sem contrações menores (sem VCP)')
    : distPivo > REGRAS.pivoMax ? 'Esticada: ' + distPivo + '% acima do pivô'
      : distPivo < REGRAS.pivoMin ? 'Base ainda se formando: ' + Math.abs(distPivo) + '% abaixo do pivô' : 'Volume ainda não secou na base';
  return { ok, motivo, vcp: !!vcp.ok, contracoes: vcp.contracoes || [], naZona, volumeSeco, distPivo, rompeuComVolume, volumeDia: v50 > 0 ? r2(vDia / v50) : null };
}

export function mercadoSepa(spy) {
  if (!Array.isArray(spy) || spy.length < 230) return { ok: null, motivo: 'Sem dados do S&P 500' };
  const c = spy.map(x => x.c), p = c.at(-1);
  const mm = (k, fim = c.length) => fim >= k ? c.slice(fim - k, fim).reduce((s, x) => s + x, 0) / k : null;
  const mm50 = mm(50), mm200 = mm(200), mm200Antes = mm(200, c.length - 21);
  const ok = p > mm50 && p > mm200 && mm200 > mm200Antes;
  return {
    ok, preco: r2(p), mm50: r2(mm50), mm200: r2(mm200), mm200Sobe: mm200 > mm200Antes,
    motivo: ok ? '' : p <= mm200 ? 'S&P 500 abaixo da MM200' : p <= mm50 ? 'S&P 500 abaixo da MM50' : 'MM200 do S&P 500 caindo'
  };
}

// Setores pela força relativa mediana de todas as ações dele no S&P 500.
export function setoresPorForca(ativos) {
  const m = new Map();
  for (const a of ativos || []) if (Number.isFinite(a?.rs) && a.setor) { if (!m.has(a.setor)) m.set(a.setor, []); m.get(a.setor).push(a.rs); }
  return [...m].map(([setor, xs]) => { const s = [...xs].sort((a, b) => a - b), i = Math.floor(s.length / 2); return { setor, forca: s.length % 2 ? s[i] : Math.round((s[i - 1] + s[i]) / 2), n: s.length }; })
    .sort((a, b) => b.forca - a.forca || a.setor.localeCompare(b.setor));
}

// Junta as etapas na varredura: cada ação 8/8 ganha "sepa" e o arquivo ganha o funil.
export function completarSepa(out, { fatos = new Map(), candles = new Map(), spy = null, agora = new Date(), fonteFund = 'SEC EDGAR XBRL (10-Q e 10-K)' } = {}) {
  const mercado = mercadoSepa(spy);
  const ranking = setoresPorForca(out.ativos);
  const lideres = ranking.slice(0, REGRAS.setoresLideres).map(x => x.setor);
  const oito = (out.ativos || []).filter(a => a.score === 8);
  const funil = { trendTemplate: oito.length, fundamentos: 0, pontoCompra: 0, completo: 0, semFundamentos: 0 };
  for (const a of oito) {
    const f = fatos.has(a.t) ? fundamentosSepa(fatos.get(a.t), agora) : { ok: false, motivo: 'Sem balanço trimestral na SEC', disponivel: false };
    const cv = candles.get(a.t);
    const vcp = contracoesVcp(cv);
    // Com VCP pela contagem de contrações, o plano usa o pivô e o fundo da última contração (stop até 8%).
    if (vcp.ok && a.plano && vcp.pivo > 0) {
      const p = cv.at(-1).c, rompeu = p >= vcp.pivo, entrada = rompeu ? p : vcp.pivo;
      const stop = Math.max(vcp.fundo, entrada * 0.92);
      if (entrada > stop) a.plano = { ...a.plano, entrada: r2(entrada), stop: r2(stop), alvo: r2(entrada + (entrada - stop) * 2.5), rr: 2.5,
        gatilho: vcp.pivo, rompeu, vcp: true, contracoes: vcp.contracoes, origem: 'vcp_sepa' };
    }
    const e = pontoCompra(cv, a.plano, vcp);
    if (!f.disponivel) funil.semFundamentos++;
    if (f.ok) funil.fundamentos++;
    if (f.ok && e.ok) funil.pontoCompra++;
    const completo = !!(f.ok && e.ok && mercado.ok);
    if (completo) funil.completo++;
    const etapas = [true, f.ok, e.ok, mercado.ok === true];
    const parou = etapas.findIndex(x => !x);
    a.sepa = { completo, etapas, parouEm: parou < 0 ? null : parou, motivo: parou < 0 ? '' : parou === 1 ? f.motivo : parou === 2 ? e.motivo : mercado.motivo,
      setorLider: lideres.includes(a.setor), fund: f, entrada: e };
  }
  out.sepa = { versao: 1, regras: REGRAS, etapas: ETAPAS, mercado, setores: ranking, lideres, funil, fonteFund,
    naoVerificado: ['Catalisador (notícia ou produto novo)', 'Surpresa de lucro e revisão das estimativas', 'Compra de fundos'] };
  return out;
}
