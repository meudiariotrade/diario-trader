/**
 * v1314 — Bom Dia, Fechamento e Revista do Fim de Semana no Telegram montados pelo próprio Worker.
 *
 * Antes (v1298) o cron lia a edição pronta no Supabase (analise_cache). As edições pararam de ser gravadas e o
 * Telegram ficava "aguardando" para sempre. Agora o texto sai do que o Worker já tem em cache (rotas públicas
 * /v1/mercado, /v1/juros, /v1/fluxo, /v1/agenda e /v1/mesa), chamadas por dentro, sem rede extra e sem Supabase.
 * Código monta o texto; só os títulos da mesa traduzidos do inglês vêm de IA (e o rodapé diz isso).
 *
 * v1407 — Reestruturação do Bom Dia Mercado: cotações em dois grupos (futuros em negociação × à vista no
 * fechamento anterior, sem data/hora por cotação e sem misturar Nasdaq 100 futuro com Nasdaq Composite),
 * Destaques da mesa sem notas numéricas, Máquina do Tempo com escala explicada e desempenho posterior em
 * 1 e 3 meses, nova seção 🌎 Cenário internacional (Ásia/Europa) e nova seção 🧠 Leitura de abertura com
 * resumo do cenário (regras determinísticas sobre os dados da edição; sem previsão categórica e sem
 * recomendação). Ordem final: Mercados (futuros, à vista), Juros e fluxo, Cenário internacional,
 * Destaques da mesa, Máquina do Tempo, Leitura de abertura, Agenda. Um único horário geral no rodapé.
 *
 * v1407 rodada 2 — Leitura automática por evidência: dólar só classifica com WDO + à vista + DXY (divergência
 * vira "sinais mistos", fonte única não classifica); Treasury em pontos-base (não % do yield); riscos só com
 * eventos da agenda oficial (com horário), nunca manchete especulativa; Máquina do Tempo com base amostral e o
 * aviso de que o percentual é similaridade histórica, não probabilidade; agenda com impacto alto/médio/baixo e
 * sem duplicar a decisão do Copom quando a agenda já traz "Decisão de juros".
 */
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const nBr = (v, c = 2) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
const lista = (v) => (Array.isArray(v) ? v : []);
const corta = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t; };
const sinal = (v, c = 2) => (v > 0 ? '+' : v < 0 ? '−' : '') + nBr(Math.abs(v), c);
const diaSp = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const horaSp = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
function diaBr(dia) { const d = new Date(dia + 'T12:00:00Z'); return DIAS[d.getUTCDay()] + ' ' + dia.slice(8, 10) + '/' + dia.slice(5, 7); }

export const ROTAS_TG_V1314 = Object.freeze(['/v1/mercado', '/v1/juros', '/v1/fluxo', '/v1/agenda?semana=0', '/v1/agenda?semana=1', '/v1/mesa', '/v1/extremos']);

/** Busca as rotas pelo próprio Worker (buscarLocal(rota) → Response). Falha de uma rota não derruba as outras. */
export async function coletarDadosTelegram(buscarLocal) {
  const out = {};
  await Promise.all(ROTAS_TG_V1314.map(async (r) => {
    try { const res = await buscarLocal(r); out[r] = res && res.ok ? await res.json() : null; } catch { out[r] = null; }
  }));
  return {
    mercado: out['/v1/mercado'], juros: out['/v1/juros'], fluxo: out['/v1/fluxo'],
    agenda: [...lista(out['/v1/agenda?semana=0']?.eventos), ...lista(out['/v1/agenda?semana=1']?.eventos)], mesa: out['/v1/mesa'],
    extremos: out['/v1/extremos'],
  };
}

/* v1407: cotações separadas em dois grupos. casas: dígitos; un: prefixo. Sem data/hora por cotação. */
const COTAS_FUTUROS = [
  [/^CME_MINI:ES1!$/, 'S&P futuro', 0], [/^CME_MINI:NQ1!$/, 'Nasdaq 100 futuro', 0], [/^BMFBOVESPA:WDO1!$/, 'Dólar futuro (WDO)', 1],
  [/^TVC:DXY$/, 'DXY', 2], [/^TVC:US10Y$/, 'Treasury 10 anos', 3, '', '%', 'bp'], [/^ICEEUR:BRN1!$/, 'Brent', 2, 'US$ '], [/^SGX:FEF2!$/, 'Minério de ferro', 2, 'US$ '],
];
const COTAS_AVISTA = [
  [/^SP:SPX$/, 'S&P 500', 0], [/^NASDAQ:IXIC$/, 'Nasdaq Composite', 0],
  [/^AMEX:EWZ$/, 'EWZ (Brasil em NY)', 2, 'US$ '], [/^BMFBOVESPA:IBOV$/, 'Ibovespa', 0], [/^FX_IDC:USDBRL$/, 'Dólar à vista', 4, 'R$ '],
];
const COTAS_CENARIO = [
  [/^TVC:NI225$/, 'Nikkei', 0], [/^TVC:HSI$/, 'Hang Seng', 0], [/^XETR:DAX$/, 'DAX', 0],
];

/** Mapa símbolo → item do /v1/mercado (primeira ocorrência vence). */
function mapaSimbolos(mercado) {
  const m = new Map();
  for (const it of lista(mercado?.mercados?.grupos).flatMap((g) => lista(g?.itens))) {
    const s = String(it?.s || '');
    if (s && !m.has(s)) m.set(s, it);
  }
  return m;
}
function pegar(mapa, re) {
  for (const it of mapa.values()) if (re.test(String(it?.s || ''))) return it;
  return null;
}
/** v1407r2: variação em pontos-base de um yield (px e fechamentoAnterior). Null sem os dois. */
function variacaoPb(x) {
  const px = Number(x?.px), ant = Number(x?.fechamentoAnterior);
  if (!(px > 0) || !Number.isFinite(ant) || ant <= 0) return null;
  return (px - ant) * 100;
}
/** Uma linha de cotação: só ativo, cotação e variação %. Símbolo ausente vira "indisponível", sem estimar valor.
 * v1407r2: yield (Treasury) mostra a variação em pontos-base, não em % do nível do yield. */
function linhaCotacao(mapa, [re, nome, c, pre = '', suf = '', modo = '']) {
  const x = pegar(mapa, re);
  const px = Number(x?.px), d1 = Number(x?.d1);
  if (!x || !(px > 0)) return `• ${esc(nome)}: indisponível`;
  if (modo === 'bp') {
    const bp = variacaoPb(x);
    return `• ${esc(nome)}: <code>${pre}${nBr(px, c)}${suf}</code>${bp == null ? '' : ` (${bp > 0 ? '+' : bp < 0 ? '−' : ''}${nBr(Math.abs(bp), 1)} pb)`}`;
  }
  return `• ${esc(nome)}: <code>${pre}${nBr(px, c)}${suf}</code>${Number.isFinite(d1) ? ` (${sinal(d1)}%)` : ''}`;
}
/** Retorna {futuros, avista, total} — total conta só os símbolos encontrados com preço válido.
 * Grupo sem nenhuma cotação vira uma única linha de indisponível, em vez de uma lista de ausências. */
export function linhasCotacoes(mercado) {
  const mapa = mapaSimbolos(mercado);
  const monta = (listaCotas, rotulo) => {
    const linhas = listaCotas.map((c) => linhaCotacao(mapa, c));
    const achados = listaCotas.filter(([re]) => { const x = pegar(mapa, re); return x && Number(x?.px) > 0; }).length;
    return { linhas: achados === 0 ? [`• ${rotulo}: dados indisponíveis no momento.`] : linhas, achados };
  };
  const fut = monta(COTAS_FUTUROS, 'Futuros'), vista = monta(COTAS_AVISTA, 'Mercados à vista');
  return { futuros: fut.linhas, avista: vista.linhas, total: fut.achados + vista.achados };
}

export function linhasJuros(j) {
  if (!j || typeof j !== 'object') return [];
  const L = [];
  const s = Number(j.selic?.v), i = Number(j.ipca12?.v);
  if (s > 0) L.push(`• Selic: <code>${nBr(s, 2)}%</code>${i > 0 ? ` · IPCA 12 meses: <code>${nBr(i, 2)}%</code> · juro real: <code>${nBr(((1 + s / 100) / (1 + i / 100) - 1) * 100, 2)}%</code>` : ''}`);
  const r = lista(j.copom_prob?.reunioes)[0];
  if (r && lista(r.cenarios).length) {
    const c = r.cenarios.map((x) => (x.mov_pb === 0 ? 'manter' : (x.mov_pb > 0 ? 'subir ' : 'cortar ') + Math.abs(x.mov_pb) + ' pb') + ' ' + x.prob + '%').join(' · ');
    L.push(`• Copom ${esc(r.nome)} (${r.decisao.slice(8, 10)}/${r.decisao.slice(5, 7)}): a curva de DI precifica ${esc(c)} <i>(taxa de mercado, não previsão)</i>`);
  }
  return L;
}

/** v1407: acumulado no ano só quando a amostra cobre desde o início de janeiro (a fonte guarda ~65 dias). */
export function linhaFluxo(f, agora = Date.now()) {
  const u = f?.ultimo, est = Number(u?.est);
  if (!u || !Number.isFinite(est)) return '';
  const mes = Number(f.mes);
  let anoTxt = '';
  const anoAtual = new Date(agora).getFullYear();
  const linhas = lista(f?.linhas).filter((x) => x && typeof x.d === 'string' && Number.isFinite(Number(x.est)));
  const doAno = linhas.filter((x) => x.d.startsWith(String(anoAtual) + '-'));
  const maisAntiga = doAno.map((x) => x.d).sort()[0];
  if (doAno.length && maisAntiga && maisAntiga <= anoAtual + '-01-10') {
    const somaAno = doAno.reduce((s, x) => s + Number(x.est), 0);
    anoTxt = ` · no ano: ${somaAno >= 0 ? '+' : '−'}R$ ${nBr(Math.abs(somaAno) / 1e3, 2)} bi`;
  }
  return `• Estrangeiro na B3 em ${esc(u.d.slice(8, 10) + '/' + u.d.slice(5, 7))}: <b>${est >= 0 ? 'entrada' : 'saída'} de R$ ${nBr(Math.abs(est) / 1e3, 2)} bi</b>${Number.isFinite(mes) ? ` · no mês: ${mes >= 0 ? '+' : '−'}R$ ${nBr(Math.abs(mes) / 1e3, 2)} bi` : ''}${anoTxt}`;
}

const STOP = new Set(['para', 'com', 'sem', 'por', 'das', 'dos', 'que', 'uma', 'uns', 'mais', 'como', 'sobre', 'entre', 'apos', 'antes', 'pelo', 'pela', 'ante', 'hoje', 'ontem', 'mercado', 'mercados']);
function tokensTit(s) {
  return new Set(String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length >= 4 && !STOP.has(w)));
}
function titSimilar(a, b) {
  const ta = tokensTit(a), tb = tokensTit(b);
  if (!ta.size || !tb.size) return String(a || '').slice(0, 28).toLowerCase() === String(b || '').slice(0, 28).toLowerCase();
  let com = 0;
  for (const w of ta) if (tb.has(w)) com++;
  return com / Math.min(ta.size, tb.size) >= 0.55;
}

/** v1407: Destaques da mesa sem nenhuma nota/pontuação numérica — a nota só ordena por dentro, não aparece.
 * v1407r2: deduplica por evento (id) antes do título; item sem data válida ou com data no futuro sai. */
export function linhasDestaques(mesa, agora, horas = 18, max = 5) {
  const ini = agora - horas * 36e5;
  const cand = lista(mesa?.itens)
    .filter((x) => {
      const dt = Date.parse(x?.ultima || x?.primeira || '');
      return Number.isFinite(dt) && dt >= ini && dt <= agora + 300000;
    })
    .sort((a, b) => (Number(b.nota) || 0) - (Number(a.nota) || 0))
    .map((x) => ({ id: String(x.id || ''), t: x.ia?.titulo_pt || x.titulo, nota: Number(x.nota) || 0, ia: !!x.ia?.titulo_pt }))
    .filter((x) => x.t && (x.ia || /[ãõçáéíóúâêô]/i.test(x.t)));
  const escolhidos = [], ids = new Set();
  for (const x of cand) {
    if (escolhidos.length >= max) break;
    if (x.id && ids.has(x.id)) continue;
    if (escolhidos.some((p) => titSimilar(p.t, x.t))) continue;
    if (x.id) ids.add(x.id);
    escolhidos.push(x);
  }
  return escolhidos.map((x) => `• ${esc(corta(x.t, 150))}`);
}

/** v1407: Cenário internacional — Ásia (fechamento) e Europa (em negociação). Sem repetir os futuros dos EUA. */
export function linhasCenarioInternacional(mercado) {
  const mapa = mapaSimbolos(mercado);
  const L = [];
  const asia = [];
  for (const [re, nome] of [[/^TVC:NI225$/, 'Nikkei'], [/^TVC:HSI$/, 'Hang Seng']]) {
    const x = pegar(mapa, re);
    const d1 = Number(x?.d1);
    if (x && Number(x?.px) > 0 && Number.isFinite(d1)) asia.push(`${nome} ${sinal(d1)}%`);
  }
  const dax = pegar(mapa, /^XETR:DAX$/);
  const daxD1 = Number(dax?.d1);
  if (asia.length) L.push(`• Ásia (fechamento): ${asia.join(' · ')}.`);
  if (dax && Number(dax?.px) > 0 && Number.isFinite(daxD1)) L.push(`• Europa (em negociação): DAX ${sinal(daxD1)}%.`);
  if (!L.length) L.push('• Ásia e Europa: dados indisponíveis no momento.');
  return L;
}

/** Resumo compacto da Máquina do Tempo (Termômetros + Hoje × Passado) para o Telegram.
 * v1407r2: informa a base amostral (observações por série) e deixa explícito que o % é similaridade histórica,
 * não probabilidade, e que o desempenho depois é o daquela semana específica (1 caso), não uma média. */
export function linhasMaquinaTempo(extremos) {
  if (!extremos || typeof extremos !== 'object') return [];
  const L = [];
  const inds = lista(extremos.indices).filter((x) => x && Number.isFinite(Number(x.valor)));
  const nObs = inds.map((x) => lista(x.serie).length).filter((n) => n > 0);
  const obsTxt = nObs.length ? `${Math.min(...nObs)}–${Math.max(...nObs)}` : '';
  if (inds.length) {
    const resumo = inds.slice(0, 5).map((x) => {
      const n = String(x.categoria || x.titulo || x.id || '').replace(/ ·.*/, '').slice(0, 14);
      const rot = String(x.status?.rot || '').toLowerCase();
      const pct = Number(x.percentil);
      return `${esc(n)} <code>${nBr(Number(x.valor), 0)}</code>${rot ? ` (${esc(rot)}${Number.isFinite(pct) ? ` · pct ${nBr(pct, 0)}%` : ''})` : ''}`;
    }).join(' · ');
    L.push(`• Termômetros: ${resumo}`);
    L.push('<i>Escala 0–100 pts; percentil vs. toda a série histórica — 96+ capitulação máxima, 88–95 estresse elevado, 72–87 atenção, abaixo normal.</i>');
  }
  const an = lista(extremos.maquina?.hojeVsPassado)[0];
  if (an && an.d) {
    const dep = an.depois || {};
    const m1 = [], m3 = [];
    if (Number.isFinite(Number(dep.ibov?.s4))) m1.push(`IBOV ${sinal(Number(dep.ibov.s4), 1)}%`);
    if (Number.isFinite(Number(dep.spx?.s4))) m1.push(`S&amp;P ${sinal(Number(dep.spx.s4), 1)}%`);
    if (Number.isFinite(Number(dep.brl?.s4))) m1.push(`Dólar ${sinal(Number(dep.brl.s4), 1)}%`);
    if (Number.isFinite(Number(dep.ibov?.s12))) m3.push(`IBOV ${sinal(Number(dep.ibov.s12), 1)}%`);
    if (Number.isFinite(Number(dep.spx?.s12))) m3.push(`S&amp;P ${sinal(Number(dep.spx.s12), 1)}%`);
    if (Number.isFinite(Number(dep.brl?.s12))) m3.push(`Dólar ${sinal(Number(dep.brl.s12), 1)}%`);
    const nTerm = Number(an.nTermometros);
    const parcial = Number.isFinite(nTerm) && nTerm > 0 && nTerm < 5 ? ` (comparação parcial: ${nTerm} de 5 termômetros)` : '';
    L.push(`• <b>Hoje × Passado</b>: semana mais parecida <b>${esc(an.d.slice(0, 7))}</b> · <code>${esc(an.sim)}%</code> de similaridade histórica${parcial}${obsTxt ? ` · base: ${obsTxt} observações por série` : ''}${m1.length ? ` — 1 mês depois: ${m1.join(' · ')}` : ''}${m3.length ? ` · 3 meses depois: ${m3.join(' · ')}` : ''}`);
    L.push('<i>Similaridade histórica, não probabilidade de repetição; o desempenho depois é o daquela semana específica (1 caso), não uma média. Desempenho passado, não previsão.</i>');
  }
  return L;
}

/** v1407: Leitura de abertura — regras determinísticas sobre os dados da edição. Sem previsão categórica e sem recomendação.
 * v1407r2 — radar por evidência: exterior e Brasil em positivo/negativo/misto; dólar só com WDO + à vista + DXY
 * (comprador/vendedor/misto; fonte única não classifica); juros em abertura/fechamento/estabilidade pelo Treasury
 * em pontos-base; commodities com direção individual; riscos só com eventos da agenda oficial de hoje (com horário).
 */
function sinalDe(x) { const v = Number(x?.d1); if (!Number.isFinite(v) || v === 0) return 0; return v > 0 ? 1 : -1; }
function rotuloDirecao(v) { return v > 0 ? 'em alta' : v < 0 ? 'em queda' : 'estável'; }
/** v1407r2: dólar por 3 fontes (WDO, à vista, DXY). Classes: comprador|vendedor|misto|sem_confirmacao|sem_dados. */
export function classificarDolar(mapa) {
  const fontes = [];
  for (const [re, nome] of [[/^BMFBOVESPA:WDO1!$/, 'WDO'], [/^FX_IDC:USDBRL$/, 'dólar à vista'], [/^TVC:DXY$/, 'DXY']]) {
    const s = sinalDe(pegar(mapa, re));
    if (s) fontes.push({ nome, s });
  }
  if (!fontes.length) return { classe: 'sem_dados', partes: [] };
  if (fontes.length === 1) return { classe: 'sem_confirmacao', partes: fontes };
  const pos = fontes.filter((f) => f.s > 0).length;
  if (pos === fontes.length) return { classe: 'comprador', partes: fontes };
  if (pos === 0) return { classe: 'vendedor', partes: fontes };
  return { classe: 'misto', partes: fontes };
}
function partesDirecao(fontes) { return fontes.map((f) => `${f.nome} ${f.s > 0 ? 'em alta' : 'em queda'}`).join(' · '); }
export function linhasLeituraAbertura(d, dia) {
  const mapa = mapaSimbolos(d?.mercado);
  const L = [];
  // Exterior: Ásia + Europa + futuros dos EUA (só direção, sem repetir os números das seções de mercados).
  const votosExt = [];
  for (const re of [/^TVC:NI225$/, /^TVC:HSI$/, /^XETR:DAX$/, /^CME_MINI:ES1!$/, /^CME_MINI:NQ1!$/]) {
    const s = sinalDe(pegar(mapa, re));
    if (s) votosExt.push(s);
  }
  const posExt = votosExt.filter((v) => v > 0).length;
  const tomExt = !votosExt.length ? '' : posExt === votosExt.length ? 'positivo' : posExt === 0 ? 'negativo' : 'misto';
  if (tomExt) {
    // Cita só as regiões com dado disponível — sem afirmar direção de Ásia/Europa quando o símbolo não veio no scan.
    const partesExt = [];
    const asiaV = [sinalDe(pegar(mapa, /^TVC:NI225$/)), sinalDe(pegar(mapa, /^TVC:HSI$/))].filter((v) => v !== 0);
    if (asiaV.length) partesExt.push(`bolsas da Ásia ${asiaV.every((v) => v > 0) ? 'em alta' : asiaV.every((v) => v < 0) ? 'em queda' : 'divididas'}`);
    const daxV = sinalDe(pegar(mapa, /^XETR:DAX$/));
    if (daxV) partesExt.push(`DAX ${rotuloDirecao(daxV)}`);
    const euaV = [sinalDe(pegar(mapa, /^CME_MINI:ES1!$/)), sinalDe(pegar(mapa, /^CME_MINI:NQ1!$/))].filter((v) => v !== 0);
    if (euaV.length) partesExt.push(`futuros dos EUA ${euaV.every((v) => v > 0) ? 'em alta' : euaV.every((v) => v < 0) ? 'em queda' : 'divididos'}`);
    L.push(`• Exterior ${tomExt}: ${partesExt.join(' · ')}.`);
  } else L.push('• Exterior: sem dados suficientes para avaliar o tom da abertura.');
  // Brasil: EWZ + Ibovespa, quando disponíveis.
  const nomesBr = [], votosBr = [];
  for (const [re, nome] of [[/^AMEX:EWZ$/, 'EWZ'], [/^BMFBOVESPA:IBOV$/, 'Ibovespa']]) {
    const s = sinalDe(pegar(mapa, re));
    if (s) { nomesBr.push(nome); votosBr.push(s); }
  }
  let tomBr = '';
  if (votosBr.length) {
    const posBr = votosBr.filter((v) => v > 0).length;
    tomBr = posBr === votosBr.length ? 'positivo' : posBr === 0 ? 'negativo' : 'misto';
    const dir = posBr === votosBr.length ? 'em alta' : posBr === 0 ? 'em queda' : 'divididos';
    L.push(`• Brasil ${tomBr} na abertura (${nomesBr.join(' e ')} ${dir}).`);
  }
  // Dólar: WDO + à vista + DXY (v1407r2 — nunca uma cotação isolada).
  const dol = classificarDolar(mapa);
  if (dol.classe === 'comprador') L.push(`• Dólar comprador no pré-mercado (${partesDirecao(dol.partes)}).`);
  else if (dol.classe === 'vendedor') L.push(`• Dólar vendedor no pré-mercado (${partesDirecao(dol.partes)}).`);
  else if (dol.classe === 'misto') L.push(`• Dólar: sinais mistos (${partesDirecao(dol.partes)}).`);
  else if (dol.classe === 'sem_confirmacao') L.push(`• Dólar: sem confirmação de direção — só ${dol.partes[0].nome} disponível.`);
  // Juros: Treasury de 10 anos em pontos-base + expectativa implícita do Copom pela curva de DI.
  const us10 = pegar(mapa, /^TVC:US10Y$/);
  const bp10 = variacaoPb(us10);
  const r = lista(d?.juros?.copom_prob?.reunioes)[0];
  let copomTxt = '';
  if (r && lista(r.cenarios).length) {
    const top = [...r.cenarios].sort((a, b) => (Number(b.prob) || 0) - (Number(a.prob) || 0))[0];
    const mov = top.mov_pb === 0 ? 'manutenção' : (top.mov_pb > 0 ? 'alta' : 'corte') + ' de ' + Math.abs(top.mov_pb) + ' pb';
    copomTxt = ` No Brasil, a curva de DI precifica ${mov} na próxima decisão (${top.prob}%, expectativa implícita, não previsão).`;
  }
  let tomJuros = '';
  if (bp10 != null) {
    tomJuros = bp10 > 1 ? 'abertura' : bp10 < -1 ? 'fechamento' : 'estabilidade';
    L.push(`• Juros em ${tomJuros} (Treasury de 10 anos ${bp10 > 1 ? 'em alta' : bp10 < -1 ? 'em queda' : 'estável'}${Math.abs(bp10) > 1 ? ` de ${nBr(Math.abs(bp10), 1)} pb` : ''}).${copomTxt}`);
  } else if (copomTxt) L.push(`• Juros: Treasury de 10 anos sem variação registrada.${copomTxt}`);
  // Commodities: petróleo, minério e ouro.
  const comm = [];
  for (const [re, nome] of [[/^ICEEUR:BRN1!$/, 'petróleo'], [/^SGX:FEF2!$/, 'minério'], [/^TVC:GOLD$/, 'ouro']]) {
    const s = sinalDe(pegar(mapa, re));
    if (s) comm.push(`${nome} ${rotuloDirecao(s)}`);
  }
  if (comm.length) L.push(`• Commodities: ${comm.join(' · ')}.`);
  // Riscos e volatilidade: eventos de alto impacto hoje, futuros com variação forte, termômetro em estresse.
  const riscos = [];
  // Só BR/EUA entram nos riscos — a agenda traz todos os países e uma decisão do Canadá não é risco do dia aqui.
  const agHoje = lista(d?.agenda).filter((e) => e?.em && /^(BR|US)$/.test(e.p) && diaSp(Date.parse(e.em)) === dia && Number(e.imp) >= 1);
  const altos = agHoje.filter((e) => /copom|fed|fomc|payroll|nonfarm|cpi|pce|pib|ipca|interest rate|decis[aã]o de juros/i.test(String(e.t || '') + ' ' + String(e.orig || '')));
  const nomesAltos = altos.slice(0, 3).map((e) => `${esc(corta(traduz(e.t, e.p), 60))} (${horaSp(Date.parse(e.em))})`);
  // A decisão do Fed ("Decisão de juros do Fed") não é a do Copom: só um evento BR de decisão suprime o fallback.
  const temCopomNaAgenda = altos.some((e) => e.p === 'BR' && /copom|decis[aã]o de juros|selic/i.test(String(e.t || '')));
  if (r?.decisao === dia && !temCopomNaAgenda) nomesAltos.push('Decisão do Copom (Selic) (18:30)');
  if (nomesAltos.length) riscos.push(`${nomesAltos.length > 1 ? 'eventos' : 'evento'} de alto impacto hoje: ${nomesAltos.join('; ')}`);
  const es = Number(pegar(mapa, /^CME_MINI:ES1!$/)?.d1), nq = Number(pegar(mapa, /^CME_MINI:NQ1!$/)?.d1);
  if ((Number.isFinite(es) && Math.abs(es) >= 1) || (Number.isFinite(nq) && Math.abs(nq) >= 1)) riscos.push('futuros dos EUA com variação acima de 1% no pré-mercado');
  const estresse = lista(d?.extremos?.indices).filter((x) => Number(x?.percentil) >= 88);
  if (estresse.length) riscos.push(`termômetro${estresse.length > 1 ? 's' : ''} em estresse elevado: ${estresse.map((x) => esc(String(x.categoria || x.titulo || x.id || '').slice(0, 20))).join(', ')}`);
  if (riscos.length) L.push(`• Riscos e volatilidade: ${riscos.join(' · ')}.`);
  // Resumo do cenário: só o ambiente predominante, em poucas linhas.
  const resumo = [];
  if (tomExt) resumo.push(`ambiente externo ${tomExt}`);
  if (tomBr) resumo.push(`Brasil ${tomBr}`);
  if (dol.classe === 'comprador') resumo.push('dólar comprador');
  else if (dol.classe === 'vendedor') resumo.push('dólar vendedor');
  else if (dol.classe === 'misto') resumo.push('dólar com sinais mistos');
  if (tomJuros) resumo.push(`juros em ${tomJuros}`);
  if (riscos.length) resumo.push('atenção aos riscos do dia');
  if (resumo.length) L.push('', `<b>Resumo do cenário:</b> ${resumo.join(' · ')}. Leitura automática a partir dos dados desta edição, sem recomendação.`);
  return L;
}

const CAPA_BASE_URL = 'https://meudiariotrade.github.io/diario-trader/assets/capas/tg/';

/** Escolhe automaticamente a cena cinematográfica e legenda de capa para o Telegram (sem repetir títulos genéricos). */
export function escolherCapaTelegram(tipo, d, dia) {
  const itens = lista(d?.mercado?.mercados?.grupos).flatMap((g) => lista(g?.itens));
  const find = (re) => itens.find((i) => re.test(String(i?.s || '')));
  const sp = find(/^(CME_MINI:ES1!|SP:SPX)$/), ewz = find(/^AMEX:EWZ$/), dol = find(/^FX_IDC:USDBRL$/), btc = find(/^(BINANCE:BTCUSDT|CRYPTO:BTCUSD)$/);
  const topNoticia = lista(d?.mesa?.itens)
    .sort((a, b) => (Number(b?.nota) || 0) - (Number(a?.nota) || 0))
    .map((x) => String(x?.ia?.titulo_pt || x?.titulo || '').trim())
    .find((t) => t.length >= 14 && /[ãõçáéíóúâêô]/i.test(t)) || '';
  const txt = topNoticia.toLowerCase();
  let cena = 'bolsa-cautela';
  if (/petr[oó]le|brent|opep|petrobras/.test(txt)) cena = 'petroleo';
  else if (/min[eé]rio|vale|china|sider/.test(txt)) cena = 'minerio';
  else if (/bitcoin|cripto|btc/.test(txt)) cena = 'cripto';
  else if (/selic|copom|fed|fomc|juros|ipca|infla/.test(txt)) cena = 'juros';
  else if (/d[oó]lar|c[aâ]mbio|ptax/.test(txt)) cena = 'dolar';
  else if (/balan[cç]o|lucro|dividendo|resultado/.test(txt)) cena = 'balancos';
  else if (/wall street|s&p|nasdaq|payroll|cpi|eua/.test(txt)) cena = 'eua';
  else {
    const v = Number(ewz?.d1 ?? sp?.d1);
    if (Number.isFinite(v)) cena = v >= 0.5 ? 'bolsa-alta' : v <= -0.5 ? 'bolsa-baixa' : 'bolsa-cautela';
  }
  const rotuloEd = tipo === 'bomdia' ? '☀️ Bom Dia Mercado' : tipo === 'fechamento' ? '🔔 Fechamento do Pregão' : '🗞️ Revista do Fim de Semana';
  const an = lista(d?.extremos?.maquina?.hojeVsPassado)[0];
  const kpis = [
    sp?.px > 0 ? `S&P ${nBr(sp.px, 0)} (${sinal(sp.d1 || 0)}%)` : '',
    ewz?.px > 0 ? `EWZ US$ ${nBr(ewz.px, 2)} (${sinal(ewz.d1 || 0)}%)` : '',
    dol?.px > 0 ? `Dólar R$ ${nBr(dol.px, 4)} (${sinal(dol.d1 || 0)}%)` : '',
    !ewz?.px && btc?.px > 0 ? `BTC US$ ${nBr(btc.px, 0)} (${sinal(btc.d1 || 0)}%)` : '',
  ].filter(Boolean).join(' · ');
  const cap = [
    `${rotuloEd} · <b>${esc(diaBr(dia))}</b>`,
    topNoticia ? `\n<b>${esc(corta(topNoticia, 140))}</b>` : '',
    kpis ? `\n<code>${esc(kpis)}</code>` : '',
    an?.d ? `\n⏳ <i>Hoje × Passado: ${esc(an.d.slice(0, 7))} (${esc(an.sim)}%)</i>` : '',
  ].filter(Boolean).join('');
  return { cena, url: CAPA_BASE_URL + cena + '.jpg', caption: cap.slice(0, 980) };
}

const TRAD = [[/^interest rate( decision)?$/i, 'Decisão de juros do Fed'], [/^fed interest rate decision$/i, 'Decisão de juros do Fed'], [/^non[- ]farm payrolls$/i, 'Payroll (vagas fora do agro)']];
const traduz = (t, p) => { if (p === 'US') for (const [re, pt] of TRAD) if (re.test(String(t).trim())) return pt; return t; };

/** Agenda BR/EUA de impacto ≥ 1 entre dois dias (Brasília, inclusive), agrupada por dia. Copom entra pela data oficial. */
export function linhasAgenda(eventos, de, ate, juros, max = 12) {
  // v1407r2: a decisão do Copom entra mesmo com imp 0 (a fonte não classifica a importância dela);
  // o fallback sintético só existe quando a fonte não traz o evento — sem duplicar.
  const ev = lista(eventos).filter((e) => e?.em && /^(BR|US)$/.test(e.p)
    && (Number(e.imp) >= 1 || (e.p === 'BR' && /copom|decis[aã]o de juros|selic/i.test(String(e.t || '')))))
    .map((e) => ({ dia: diaSp(Date.parse(e.em)), hora: horaSp(Date.parse(e.em)), p: e.p === 'BR' ? '🇧🇷' : '🇺🇸', t: traduz(e.t, e.p), proj: e.proj, ant: e.ant, atual: e.atual, imp: e.imp }))
    .filter((e) => e.dia >= de && e.dia <= ate);
  const r = lista(juros?.copom_prob?.reunioes)[0];
  const temDecisaoBR = lista(eventos).some((e) => e?.p === 'BR' && e?.em && diaSp(Date.parse(e.em)) >= de && diaSp(Date.parse(e.em)) <= ate && /copom|decis[aã]o de juros|selic/i.test(String(e.t || '')));
  if (r?.decisao >= de && r.decisao <= ate && !temDecisaoBR && !ev.some((e) => /copom/i.test(e.t))) ev.push({ dia: r.decisao, hora: '18:30', p: '🇧🇷', t: 'Decisão do Copom (Selic)', imp: 1 });
  const vistos = new Set(), L = [];
  let diaAtual = '';
  const chave = (e) => e.dia + '|' + e.hora + '|' + e.p + '|' + String(e.t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  for (const e of ev.sort((a, b) => (a.dia + a.hora).localeCompare(b.dia + b.hora))) {
    const k = chave(e); if (vistos.has(k)) continue; vistos.add(k);
    if (L.length >= max) break;
    if (de !== ate && e.dia !== diaAtual) { L.push(`<u>${esc(diaBr(e.dia))}</u>`); diaAtual = e.dia; }
    const det = [];
    if (e.atual != null && String(e.atual) !== '') det.push(`resultado ${e.atual}`);
    if (e.proj != null && String(e.proj) !== '') det.push(`proj. ${e.proj}`);
    if (e.ant != null && String(e.ant) !== '') det.push(`ant. ${e.ant}`);
    L.push(`• <code>${esc(e.hora)}</code> ${e.p} ${esc(corta(e.t, 90))} <i>[${rotuloImpacto(e.imp)}]${det.length ? ` (${det.map(esc).join(' · ')})` : ''}</i>`);
  }
  return L;
}

/** v1407r2: impacto da agenda — 1 alto, 0 médio, -1 baixo/sem classificação (dados-publicos.mjs). */
export function rotuloImpacto(imp) { const v = Number(imp); return v >= 1 ? 'alto' : v === 0 ? 'médio' : 'baixo'; }

const somaDias = (dia, n) => { const d = new Date(dia + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const rodape = (agora) => `<i>Montado pelo código às ${esc(horaSp(agora))} (Brasília) · Futuros em negociação e mercados à vista no fechamento anterior, com cotações atrasadas do TradingView; Selic/IPCA e curva de DI, fluxo da B3, Máquina do Tempo e agenda econômica. Títulos de fontes em inglês traduzidos por IA. Informativo, sem recomendação de compra ou venda.</i>`;

/** tipo: 'bomdia' | 'fechamento' | 'fds'. dia: AAAA-MM-DD (Brasília). Retorna '' sem conteúdo mínimo. */
export function montarTelegramV1314(tipo, d, dia, agora = Date.now()) {
  const cot = linhasCotacoes(d?.mercado);
  if (cot.total < 3) return '';
  const L = [];
  const ju = linhasJuros(d?.juros), fl = linhaFluxo(d?.fluxo, agora), mt = linhasMaquinaTempo(d?.extremos);
  const pushGrupo = (titulo, linhas) => { if (linhas.length) L.push('', titulo, ...linhas); };
  if (tipo === 'bomdia') {
    L.push(`☀️ <b>Bom Dia Mercado</b> · ${esc(diaBr(dia))}`);
    pushGrupo('<b>📈 Mercados — futuros em negociação</b>', cot.futuros);
    pushGrupo('<b>📊 Mercados à vista — fechamento anterior</b>', cot.avista);
    if (ju.length || fl) L.push('', '<b>🏦 Juros e fluxo</b>', ...ju, ...(fl ? [fl] : []));
    L.push('', '<b>🌎 Cenário internacional</b>', ...linhasCenarioInternacional(d?.mercado));
    const de = linhasDestaques(d?.mesa, agora, 18);
    if (de.length) L.push('', '<b>🔎 Destaques da mesa</b>', ...de);
    if (mt.length) L.push('', '<b>⏳ Máquina do Tempo</b>', ...mt);
    const leit = linhasLeituraAbertura(d, dia);
    if (leit.length) L.push('', '<b>🧠 Leitura de abertura</b>', ...leit);
    const ag = linhasAgenda(d?.agenda, dia, dia, d?.juros);
    L.push('', '<b>🗓️ Agenda de hoje (BR e EUA)</b>', ...(ag.length ? ag : ['• Sem evento de impacto no Brasil e nos EUA hoje.']));
  } else if (tipo === 'fechamento') {
    L.push(`🔔 <b>Fechamento do Pregão</b> · ${esc(diaBr(dia))}`);
    pushGrupo('<b>📈 Como fechou — futuros</b>', cot.futuros);
    pushGrupo('<b>📊 Como fechou — à vista</b>', cot.avista);
    if (ju.length || fl) L.push('', '<b>🏦 Juros e fluxo</b>', ...ju, ...(fl ? [fl] : []));
    if (mt.length) L.push('<b>⏳ Máquina do Tempo</b>', ...mt);
    const de = linhasDestaques(d?.mesa, agora, 12);
    if (de.length) L.push('', '<b>🔎 O que mexeu hoje</b>', ...de);
    const am = somaDias(dia, new Date(dia + 'T12:00:00Z').getUTCDay() === 5 ? 3 : 1);
    const ag = linhasAgenda(d?.agenda, am, am, d?.juros, 8);
    if (ag.length) L.push('', `<b>🗓️ ${esc(diaBr(am))}</b>`, ...ag);
  } else if (tipo === 'fds') {
    const w = new Date(dia + 'T12:00:00Z').getUTCDay(), seg = somaDias(dia, w === 6 ? 2 : 1);
    L.push(`🗞️ <b>Revista do Fim de Semana</b> · ${esc(diaBr(dia))}`, '<i>Bolsas fechadas: o que ficou de sexta e o que vem na semana</i>');
    pushGrupo('<b>📈 Último fechamento — futuros</b>', cot.futuros);
    pushGrupo('<b>📊 Último fechamento — à vista</b>', cot.avista);
    if (ju.length || fl) L.push('', '<b>🏦 Juros e fluxo</b>', ...ju, ...(fl ? [fl] : []));
    if (mt.length) L.push('<b>⏳ Máquina do Tempo</b>', ...mt);
    const de = linhasDestaques(d?.mesa, agora, 48, 6);
    if (de.length) L.push('', '<b>📰 No fim de semana</b>', ...de);
    if (lista(d?.global).length) L.push('', ...d.global);
    const ag = linhasAgenda(d?.agenda, seg, somaDias(seg, 4), d?.juros, 16);
    L.push('', '<b>🗓️ Agenda da semana (BR e EUA)</b>', ...(ag.length ? ag : ['• A agenda da semana ainda não foi publicada pela fonte.']));
  } else return '';
  L.push('', rodape(agora));
  return L.join('\n');
}
