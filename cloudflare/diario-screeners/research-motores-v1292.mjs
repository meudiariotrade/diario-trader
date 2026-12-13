/* v1292 — Motores de IA do Research Institucional (4 motores isolados).
 *
 * Um único módulo, importado pelos dois Workers que escrevem texto sobre as carteiras:
 *   - cloudflare/diario-noticias/telegram-v1263.mjs (notas de entrada/observação/saída)
 *   - cloudflare/diario-screeners/aurea-resumao-v904.mjs (botões "Áurea" / "Munger Crítico" dos cards)
 *
 * Regra do projeto (CLAUDE.md §9): o código calcula, a IA interpreta. Tudo que é número
 * derivado (distâncias, DTE, barreira, exceção de regime, exposição cruzada) é calculado aqui,
 * e a IA só recebe o JSON do motor da sub-aba — campos de outro motor nunca chegam até ela.
 *
 * Motores:
 *   fundamentalista → Carteira BR, Ações EUA
 *   renda_macro     → FIIs, ETFs (All Weather)
 *   tecnico         → Swing Trade
 *   derivativos     → Opções (travas com débito e, desde a v1501, trava com crédito, borboleta,
 *                     condor de ferro e strangle comprado pré-balanço — todas com risco definido)
 */
export const VERSAO_MOTORES = '1292';

export const MOTOR_DA_SUBABA = Object.freeze({
  mensal: 'fundamentalista', br: 'fundamentalista', us: 'fundamentalista',
  fiis: 'renda_macro', etfs: 'renda_macro',
  tec: 'tecnico', swing: 'tecnico',
  opcoes: 'derivativos'
});
export const MOTORES = Object.freeze(['fundamentalista', 'renda_macro', 'tecnico', 'derivativos']);

export const NOME_CARTEIRA = Object.freeze({
  mensal: 'Carteira Mensal BR', us: 'Ações EUA', fiis: 'Carteira de FIIs', etfs: 'Carteira All Weather (ETFs)',
  swing: 'Swing Trade', opcoes: 'Opções (Travas)'
});

export const AVISO_PREMIO_TEORICO = 'Prêmio estimado por modelo; validar spread Bid/Ask na Grade do Profit antes da execução.';
export const AVISO_PREMIO_FECHAMENTO = 'Prêmios da Grade do Profit no último fechamento; conferir Bid/Ask no pregão antes da execução.';
export const SAUDE_MIN_EXCECAO = 4.2;

/* Campos proibidos por motor. Derivativos: nenhuma linguagem de stop/alvo/parcial (a trava já tem risco definido).
 * Técnico: nada de opções. Os nomes cobrem as grafias usadas no app (camelCase e snake_case). */
export const CAMPOS_PROIBIDOS = Object.freeze({
  derivativos: ['stop', 'stop_loss', 'stopLoss', 'alvo', 'alvo1', 'alvo2', 'alvo_1', 'alvo_2', 'alvos', 'parcial', 'parcial_pct', 'rr'],
  tecnico: ['strikeCompra', 'strikeVenda', 'strike_comprado', 'strike_vendido', 'codCompra', 'codVenda', 'payoff', 'breakeven', 'debito', 'riscoMax', 'ganhoMax', 'vencimento', 'ivCompra', 'estrutura',
    'pernas', 'equilibrios', 'perda_maxima', 'credito_recebido', 'ganho_ilimitado', 'familia', 'data_balanco', 'criterio_entrada', 'invalidacao'],
  fundamentalista: [],
  renda_macro: []
});

/* ---------- utilitários numéricos ---------- */
const num = v => { if (v === null || v === undefined || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
const r2 = (v, d = 2) => { const n = num(v); if (n === null) return null; const k = 10 ** d; return Math.round(n * k) / k; };
const pct = (a, b) => { const x = num(a), y = num(b); return x !== null && y ? r2((x / y - 1) * 100, 2) : null; };
const txt = (v, n = 80) => (v === null || v === undefined) ? null : String(v).replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, n) || null;
const tk = v => { const s = String(v || '').toUpperCase().replace(/[^A-Z0-9.\-]/g, '').slice(0, 16); return s || null; };
const fmtBr = (v, d = 2) => { const n = num(v); return n === null ? '—' : n.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }); };
const sinal = (v, d = 1) => { const n = num(v); return n === null ? '—' : (n >= 0 ? '+' : '−') + fmtBr(Math.abs(n), d); };
function semNulos(o) { const out = {}; for (const [k, v] of Object.entries(o)) { if (v === null || v === undefined) continue; if (Array.isArray(v) && !v.length) continue; out[k] = v; } return out; }

/** Raiz B3 (PETR3 e PETR4 → PETR). Fora da B3, o próprio ticker. */
export function raizPapel(t) {
  const s = tk(t) || '';
  const m = s.match(/^([A-Z]{4})\d{1,2}$/);
  return m ? m[1] : s;
}

export function motorDaSubAba(sub) { return MOTOR_DA_SUBABA[String(sub || '').toLowerCase()] || null; }
export function motorDaCategoria(categoria) {
  const c = String(categoria || '').toLowerCase();
  if (c === 'opcoes') return 'derivativos';
  if (c === 'swing' || c === 'observacao' || c === 'tecnica') return 'tecnico';
  return null;
}

/* ---------- calendário: dias úteis até o vencimento ---------- */
// B3 não negocia nos feriados nacionais fixos nem em 24/12 e 31/12 (v1293).
const FERIADOS_FIXOS = new Set(['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-24', '12-25', '12-31']);
/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher), em ms UTC. */
function pascoa(ano) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return Date.UTC(ano, mes - 1, dia);
}
const _moveis = new Map();
/** Feriados móveis da B3: Carnaval (segunda e terça), Sexta-feira Santa e Corpus Christi. */
export function feriadosMoveisB3(ano) {
  if (!_moveis.has(ano)) {
    const p = pascoa(ano), D = 86400000;
    _moveis.set(ano, new Set([p - 48 * D, p - 47 * D, p - 2 * D, p + 60 * D]));
  }
  return _moveis.get(ano);
}
function parseData(v) {
  const s = String(v || '').trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3]);
  m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (m) return Date.UTC(+m[3], +m[2] - 1, +m[1]);
  return null;
}
/** Dias de pregão da B3 depois de `hoje` até o vencimento, inclusive (seg–sex, sem feriados fixos, 24/12, 31/12, Carnaval, Sexta-feira Santa e Corpus Christi). */
export function diasUteisAte(vencimento, hoje = new Date()) {
  const fim = parseData(vencimento);
  if (fim === null) return null;
  const h = hoje instanceof Date ? hoje : new Date(hoje);
  let d = Date.UTC(h.getUTCFullYear(), h.getUTCMonth(), h.getUTCDate());
  if (fim <= d) return 0;
  let n = 0;
  while (d < fim) {
    d += 86400000;
    const dt = new Date(d), dow = dt.getUTCDay();
    const md = String(dt.getUTCMonth() + 1).padStart(2, '0') + '-' + String(dt.getUTCDate()).padStart(2, '0');
    if (dow !== 0 && dow !== 6 && !FERIADOS_FIXOS.has(md) && !feriadosMoveisB3(dt.getUTCFullYear()).has(d)) n++;
  }
  return n;
}

/* ---------- 2. Prêmio teórico × grade real do Profit ---------- */
/** Classifica a origem do prêmio da trava. Teórico quando não há códigos do Profit ou a fonte é a estimativa do app
 * (débito = 38% da largura → payoff fixo 1,63×). */
export function origemPremio(op = {}) {
  const fonte = String(op.fonte || '');
  // v1501: estruturas com pernas (condor, borboleta, strangle) têm um código por perna
  const temCodigos = Array.isArray(op.pernas) && op.pernas.length ? op.pernas.every(p => p && p.cod) : !!(op.codCompra && op.codVenda);
  const largura = num(op.largura) ?? (num(op.strikeCompra) !== null && num(op.strikeVenda) !== null ? Math.abs(num(op.strikeVenda) - num(op.strikeCompra)) : null);
  const debito = num(op.debito ?? op.riscoMax);
  const padraoModelo = largura && debito ? Math.abs(debito / largura - 0.38) < 0.006 && Math.abs((num(op.payoff) ?? 0) - 1.63) < 0.02 : false;
  if (temCodigos && /profit/i.test(fonte) && !/estimativa/i.test(fonte)) {
    return /ao vivo/i.test(fonte) ? 'profit_ao_vivo' : 'profit_fechamento';
  }
  if (!temCodigos || /estimativa|modelo|te[oó]ric/i.test(fonte) || padraoModelo) return 'teorico_modelo';
  return 'profit_fechamento';
}

/* ---------- 3. Harmonização com o regime ---------- */
/** Quando o regime é defensivo e o sistema gera compra (Swing) ou Trava de Alta, a exceção precisa ser justificada
 * com números e vir com mão reduzida. Retorna null quando não há exceção. */
export function excecaoRegime({ regime, motor, direcao, saude5, mm200DistPct, precoRef, mm200Preco }) {
  const cod = String(regime?.codigo || '').toLowerCase();
  if (cod !== 'defensivo') return null;
  const compra = motor === 'tecnico' ? /^(buy|compra|alta|long)$/i.test(String(direcao || 'buy')) : motor === 'derivativos' ? /^(alta|call)$/i.test(String(direcao || '')) : false;
  if (!compra) return null;
  const s = num(saude5);
  let dist = num(mm200DistPct);
  if (dist === null && num(precoRef) && num(mm200Preco)) dist = pct(precoRef, mm200Preco);
  const saudeOk = s !== null && s >= SAUDE_MIN_EXCECAO;
  const tendOk = dist !== null && dist > 0;
  const ok = saudeOk && tendOk;
  const peca = [
    'Saúde Fundamentalista ' + (s === null ? 'não calculada para este ativo' : fmtBr(s, 1) + '/5') + (saudeOk ? ' (≥ ' + fmtBr(SAUDE_MIN_EXCECAO, 1) + ')' : ' (abaixo de ' + fmtBr(SAUDE_MIN_EXCECAO, 1) + ')'),
    dist === null ? 'posição frente à MM200 sem dado' : 'tendência primária ' + (tendOk ? 'acima' : 'abaixo') + ' da MM200 (' + sinal(dist) + '%)'
  ];
  const justificativa = ok
    ? 'Entrada autorizada contra o regime defensivo devido à ' + peca[0] + ' e ' + peca[1] + '. Mão reduzida: 50% do risco padrão.'
    : 'Exceção ao regime defensivo sem os dois critérios de proteção (' + peca.join('; ') + '). Mão mínima: 25% do risco padrão, ou aguardar confirmação.';
  return {
    aberta: true,
    regime: txt(regime?.rotulo, 40) || 'Defensivo (Proteção)',
    // v1295: dado ausente sai do JSON (o schema só aceita número); a justificativa já diz "sem dado".
    criterios: semNulos({ saude5: s, saude_minima: SAUDE_MIN_EXCECAO, saude_ok: saudeOk, mm200_dist_pct: dist, tendencia_ok: tendOk }),
    criterios_atendidos: ok,
    mao_sugerida_pct_do_risco_padrao: ok ? 50 : 25,
    justificativa
  };
}

/* ---------- 4. Exposição cruzada ---------- */
/** carteiras: { mensal:[tickers], us:[...], fiis:[...], etfs:[...], swing:[...], opcoes:[...] } vindo do estado global do app. */
export function exposicaoCruzada(ticker, carteiras, carteiraOrigem) {
  const alvo = tk(ticker), raiz = raizPapel(ticker);
  const ocorrencias = [];
  if (alvo && carteiras && typeof carteiras === 'object') {
    for (const [chave, lista] of Object.entries(carteiras)) {
      if (chave === carteiraOrigem || !Array.isArray(lista)) continue;
      for (const item of lista.slice(0, 80)) {
        const t = tk(typeof item === 'string' ? item : item?.ticker);
        if (!t) continue;
        if (t === alvo || (raiz.length === 4 && raizPapel(t) === raiz)) {
          ocorrencias.push({ carteira: NOME_CARTEIRA[chave] || txt(chave, 40), ticker: t, mesmo_codigo: t === alvo });
          break;
        }
      }
    }
  }
  const alerta = ocorrencias.length
    ? 'Concentração de risco: ' + alvo + ' já está ativo em ' + ocorrencias.map(o => o.carteira + (o.mesmo_codigo ? '' : ' (' + o.ticker + ', mesma empresa)')).join(' e ') + '; somar as exposições antes de dimensionar a mão.'
    : null;
  return { ativo_em_outra_carteira: ocorrencias.length > 0, ocorrencias, alerta };
}

/* ---------- 1. Schemas isolados (JSON Schema 2020-12, additionalProperties:false) ---------- */
const S = (props, req = []) => ({ type: 'object', additionalProperties: false, required: req, properties: props });
const n = { type: 'number' }, s = { type: 'string' }, b = { type: 'boolean' }, sa = { type: 'array', items: { type: 'string' } };
const REGIME = S({ codigo: s, rotulo: s, pct_acima_mm200: n });
const EXCECAO = S({ aberta: b, regime: s, criterios: S({ saude5: n, saude_minima: n, saude_ok: b, mm200_dist_pct: n, tendencia_ok: b }), criterios_atendidos: b, mao_sugerida_pct_do_risco_padrao: n, justificativa: s });
const EXPOSICAO = S({ ativo_em_outra_carteira: b, ocorrencias: { type: 'array', items: S({ carteira: s, ticker: s, mesmo_codigo: b }) }, alerta: s });

export const SCHEMAS = Object.freeze({
  fundamentalista: S({
    motor: s, versao: s, ticker: s, mercado: s, moeda: s, empresa: s, setor: s,
    preco: n, valor_justo: n, desconto_valor_justo_pct: n,
    roe_pct: n, roic_pct: n, ke_pct: n, spread_roic_ke_pp: n, fcf_yield_pct: n, banco: b,
    saude5: n, fscore: n, alertas_qualidade: sa, regime: REGIME, lacunas: sa
  }, ['motor', 'ticker', 'mercado']),
  renda_macro: S({
    motor: s, versao: s, ticker: s, classe: s, moeda: s, nome: s,
    preco: n, pvp: n, desconto_patrimonial_pct: n, dy_12m_pct: n, dy_mensal_pct: n,
    ntnb_real_pct: n, spread_ntnb_pp: n, spread_ntnb_natureza: s,
    tipo: s, segmento: s, vacancia_pct: n,
    categoria: s, quadrante: s, peso_pct: n, taxa_adm: s,
    papel_no_regime: s, aderencia_regime: s, regime: REGIME, lacunas: sa
  }, ['motor', 'ticker', 'classe']),
  tecnico: S({
    motor: s, versao: s, evento: s, ticker: s, mercado: s, moeda: s, direcao: s,
    preco_atual: n, entrada: n, gatilho: n, stop: n, alvo_1: n, alvo_2: n, rr: n,
    distancia_stop_pct: n, distancia_alvo_1_pct: n,
    fundo_anterior: n, atr14: n, folga_stop_sob_fundo_atr: n, stop_em_atr: n, justificativa_stop: s,
    resistencia_20: n, suporte_20: n, mm20: n, mm200_dist_pct: n, rsi: n, saude5: n,
    barreira_intermediaria: S({ existe: b, nivel: n, distancia_da_entrada_pct: n, alerta: s }),
    volume_relativo: n, alerta_volume: s,
    afastamento_medias: S({ mm20_dist_pct: n, mm20_percentil: n, mm200_dist_pct: n, mm200_percentil: n, amostra_pregoes: n, esticado: s, texto: s }), alerta_esticado: s,
    obv: S({ acima_mm20: b, subindo_5d: b, confirma_direcao: b, fluxo5d_volumes: n, var_preco5d_pct: n, divergencia: s, texto: s }), alerta_obv: s,
    setup: S({ tipo: s, barras_correcao: n, retracao_pct: n, topo: n }),
    resultado_pct: n, motivo_saida: s,
    regime: REGIME, excecao_regime: EXCECAO, exposicao_cruzada: EXPOSICAO, lacunas: sa
  }, ['motor', 'ticker', 'evento']),
  derivativos: S({
    motor: s, versao: s, evento: s, ticker: s, estrutura: s, familia: s, direcao: s, moeda: s,
    spot: n, strike_comprado: n, strike_vendido: n, codigo_comprado: s, codigo_vendido: s,
    breakeven: n, breakeven_dist_pct: n, strike_vendido_dist_pct: n,
    debito_risco_maximo: n, ganho_maximo: n, payoff: n,
    vencimento: s, dte_dias_uteis: n, iv_compra_pct: n,
    pernas: { type: 'array', items: S({ tipo: s, lado: s, quantidade: n, strike: n, premio: n, codigo: s, strike_dist_pct: n }) },
    credito_recebido: n, perda_maxima: n, ganho_ilimitado: b, ganho_na_queda_max: n,
    equilibrios: { type: 'array', items: S({ preco: n, dist_pct: n }) },
    vol_usada_pct: n, vol_fonte: s, data_balanco: s, dias_ate_balanco: n,
    criterio_entrada: s, invalidacao: s,
    origem_premio: s, aviso_premio: s,
    resultado_pct: n, motivo_saida: s,
    regime: REGIME, excecao_regime: EXCECAO, exposicao_cruzada: EXPOSICAO, lacunas: sa
  }, ['motor', 'ticker', 'evento'])
});

/** Validador mínimo do subconjunto de JSON Schema usado acima (sem dependências no Worker). */
export function validarSchema(schema, obj, caminho = '$') {
  const erros = [];
  const tipoDe = v => Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v;
  const visita = (sc, v, p) => {
    const t = tipoDe(v);
    if (sc.type && sc.type !== t) { erros.push(p + ': esperado ' + sc.type + ', veio ' + t); return; }
    if (sc.type === 'object') {
      for (const r of sc.required || []) if (!(r in v)) erros.push(p + '.' + r + ': obrigatório');
      for (const [k, val] of Object.entries(v)) {
        if (!sc.properties?.[k]) { if (sc.additionalProperties === false) erros.push(p + '.' + k + ': campo não permitido'); continue; }
        visita(sc.properties[k], val, p + '.' + k);
      }
    } else if (sc.type === 'array' && sc.items) v.forEach((x, i) => visita(sc.items, x, p + '[' + i + ']'));
    else if (sc.type === 'number' && !Number.isFinite(v)) erros.push(p + ': número inválido');
  };
  visita(schema, obj, caminho);
  return { ok: !erros.length, erros };
}

/* ---------- montagem dos payloads por motor (whitelist: só entra o que o schema prevê) ---------- */
function regimeDe(ctx) {
  const r = ctx?.regime;
  if (!r || typeof r !== 'object') return null;
  return semNulos({ codigo: txt(r.codigo, 20), rotulo: txt(r.rotulo, 40), pct_acima_mm200: r2(r.pctAcimaMM200 ?? r.pct_acima_mm200, 1) });
}

function payloadFundamentalista(x, ctx) {
  const preco = num(x.preco ?? x.precoAtual ?? x.precoEntrada), justo = num(x.justo ?? x.valor_justo);
  const roe = num(x.roe), roic = num(x.roic), ke = num(x.ke ?? x.waccRef ?? x.ke_pct), fcf = num(x.fcf ?? x.fcf_yield);
  const banco = !!x.banco;
  const desconto = justo > 0 && preco > 0 ? r2(((justo - preco) / justo) * 100, 1) : null;
  const spread = ke !== null ? (banco ? (roe !== null ? r2(roe - ke, 1) : null) : (roic !== null ? r2(roic - ke, 1) : null)) : null;
  const alertas = [];
  if (!banco && roic !== null && ke !== null && roic < ke) alertas.push('Ponto de atenção: ROIC de ' + fmtBr(roic, 1) + '% abaixo do custo de capital (Ke ' + fmtBr(ke, 1) + '%): o negócio não cobre o custo do capital (spread ' + sinal(roic - ke) + ' p.p.).');
  if (banco && roe !== null && ke !== null && roe < ke) alertas.push('Ponto de atenção: ROE de ' + fmtBr(roe, 1) + '% abaixo do custo de capital (Ke ' + fmtBr(ke, 1) + '%) — em banco o ROE substitui o ROIC.');
  if (!banco && fcf !== null && fcf < 0) alertas.push('Ponto de atenção: FCF yield negativo (' + sinal(fcf) + '%): o lucro não está virando caixa.');
  if (desconto !== null && desconto < 0) alertas.push('Preço ' + fmtBr(Math.abs(desconto), 1) + '% acima do valor justo calculado: sem margem de segurança.');
  const lacunas = [];
  if (justo === null) lacunas.push('valor justo');
  if (roic === null && !banco) lacunas.push('ROIC');
  if (ke === null) lacunas.push('Ke');
  if (fcf === null) lacunas.push('FCF');
  const mercado = String(x.market || x.mercado || 'BR').toUpperCase() === 'US' ? 'US' : 'BR';
  return semNulos({
    motor: 'fundamentalista', versao: VERSAO_MOTORES, ticker: tk(x.ticker), mercado, moeda: mercado === 'US' ? 'US$' : 'R$',
    empresa: txt(x.empresa, 60), setor: txt(x.setor, 40),
    preco: r2(preco), valor_justo: r2(justo), desconto_valor_justo_pct: desconto,
    roe_pct: r2(roe, 1), roic_pct: r2(roic, 1), ke_pct: r2(ke, 1), spread_roic_ke_pp: spread, fcf_yield_pct: r2(fcf, 1), banco: banco || null,
    saude5: r2(x.saude5, 2), fscore: r2(x.fscore, 0), alertas_qualidade: alertas, regime: regimeDe(ctx), lacunas
  });
}

const PAPEL_ETF = {
  GOLD11: 'proteção (ouro em dólar: inflação e crise)', B5P211: 'proteção (inflação curta, juro real)', IMAB11: 'proteção (inflação, duration longa)',
  IVVB11: 'diversificação cambial (S&P 500 em reais)', WRLD11: 'diversificação global e cambial',
  BOVA11: 'risco Brasil (beta do Ibovespa)', NASD11: 'risco/crescimento (Nasdaq em reais)', HASH11: 'risco alto (cripto)', DIVO11: 'renda e valor (dividendos B3)'
};
const ETF_DEFENSIVO = new Set(['GOLD11', 'B5P211', 'IMAB11']);
function payloadRendaMacro(x, ctx) {
  const t = tk(x.ticker), classe = /FII/i.test(String(x.classe || '')) || x.pvp !== undefined || x.segmento ? 'FII' : 'ETF';
  const regime = regimeDe(ctx), cod = regime?.codigo || 'neutro';
  const preco = num(x.preco ?? x.precoAtual ?? x.precoEntrada);
  if (classe === 'FII') {
    const pvp = num(x.pvp), dy = num(x.dy), ntnb = num(x.ntnb ?? ctx?.ntnb), spread = num(x.spread) ?? (dy !== null && ntnb !== null ? r2(dy - ntnb, 2) : null);
    const papelFii = /papel|receb|cri/i.test(String(x.tipo || ''))
      ? 'renda de crédito indexada (CDI/IPCA): protege contra juro alto, risco de inadimplência'
      : 'renda imobiliária real (aluguel): sensível a vacância e a juro longo';
    const lacunas = [];
    if (pvp === null) lacunas.push('P/VP');
    if (ntnb === null) lacunas.push('NTN-B');
    return semNulos({
      motor: 'renda_macro', versao: VERSAO_MOTORES, ticker: t, classe: 'FII', moeda: 'R$',
      preco: r2(preco), pvp: r2(pvp), desconto_patrimonial_pct: pvp !== null ? r2((1 - pvp) * 100, 1) : null,
      dy_12m_pct: r2(dy, 2), dy_mensal_pct: dy !== null ? r2(dy / 12, 2) : null,
      ntnb_real_pct: r2(ntnb, 2), spread_ntnb_pp: r2(spread, 2),
      spread_ntnb_natureza: spread !== null ? 'DY nominal isento menos juro real da NTN-B longa: não é comparação real × real' : null,
      tipo: txt(x.tipo, 20), segmento: txt(x.segmento, 40), vacancia_pct: r2(x.vacancia, 1),
      papel_no_regime: papelFii,
      aderencia_regime: cod === 'defensivo' ? (/cr[eé]dito/.test(papelFii) ? 'alinhado ao regime defensivo (renda de crédito)' : 'exposto a juro longo no regime defensivo') : 'neutro ao regime',
      regime, lacunas
    });
  }
  const papel = PAPEL_ETF[t] || txt(x.cat ?? x.categoria, 40) || 'alocação global';
  const defensivo = ETF_DEFENSIVO.has(t);
  return semNulos({
    motor: 'renda_macro', versao: VERSAO_MOTORES, ticker: t, classe: 'ETF', moeda: 'R$', nome: txt(x.nome, 50),
    preco: r2(preco), categoria: txt(x.cat ?? x.categoria, 40), quadrante: txt(x.quad ?? x.quadrante, 60),
    peso_pct: r2(x.pesoPct ?? x.peso_pct, 1), taxa_adm: txt(x.tx ?? x.taxa_adm, 10),
    papel_no_regime: papel,
    aderencia_regime: cod === 'defensivo' ? (defensivo ? 'proteção no regime defensivo' : 'ativo de risco mantido no regime defensivo: justificar pelo peso') : cod === 'risco_on' ? (defensivo ? 'seguro de cauda no regime de alta' : 'alinhado ao regime de alta') : 'neutro ao regime',
    regime, lacunas: []
  });
}

function payloadTecnico(x, ctx) {
  const tec = x.tecnico && typeof x.tecnico === 'object' ? x.tecnico : {};
  const setup = x.setup && typeof x.setup === 'object' ? x.setup : {};
  const evento = ['entrada', 'observacao', 'saida'].includes(ctx?.evento) ? ctx.evento : 'entrada';
  const entrada = num(evento === 'observacao' ? (x.gatilho ?? x.rompimento) : (x.entrada ?? x.gatilho));
  const stop = num(x.stop ?? x.originais?.stop), alvo1 = num(x.alvo1 ?? x.alvos?.[0] ?? x.originais?.alvos?.[0]), alvo2 = num(x.alvo2 ?? x.alvos?.[1] ?? x.originais?.alvos?.[1]);
  const atr = num(setup.atr14 ?? tec.atr14 ?? x.atr14), fundo = num(setup.fundoCorrecao ?? x.fundoAnterior ?? (/sell|venda|baixa/i.test(String(x.dir || setup.dir || '')) ? tec.res20 : tec.sup20));
  const res20 = num(tec.res20 ?? x.res20), volRel = num(tec.volRel ?? x.volRel ?? x.volume_relativo);
  const lacunas = [];

  const venda = /sell|venda|baixa/i.test(String(x.dir || x.direcao || setup.dir || ''));
  // Barreira intermediária: nível estritamente entre a entrada e o Alvo 1 (ignora o próprio Alvo 1 com tolerância de 0,3%).
  // Compra: resistência acima da entrada. Venda (v1291): suporte abaixo da entrada.
  let barreira = null;
  const sup20 = num(tec.sup20 ?? x.sup20);
  if (entrada && alvo1 && (venda ? alvo1 < entrada : alvo1 > entrada)) {
    const niveis = venda
      ? [sup20, ...[x.suportes, tec.suportes].flatMap(a => Array.isArray(a) ? a.slice(0, 12).map(num) : [])].filter(v => v !== null)
      : [res20, ...[x.resistencias, tec.resistencias].flatMap(a => Array.isArray(a) ? a.slice(0, 12).map(num) : [])].filter(v => v !== null);
    const meio = venda
      ? niveis.filter(v => v < entrada * 0.997 && v > alvo1 * 1.003).sort((a, c) => c - a)
      : niveis.filter(v => v > entrada * 1.003 && v < alvo1 * 0.997).sort((a, c) => a - c);
    barreira = meio.length
      ? { existe: true, nivel: r2(meio[0]), distancia_da_entrada_pct: pct(meio[0], entrada), alerta: 'Barreira intermediária: ' + (venda ? 'suporte' : 'resistência') + ' em ' + fmtBr(meio[0]) + ' (' + sinal(pct(meio[0], entrada)) + '% da entrada) antes do Alvo 1 em ' + fmtBr(alvo1) + '; o preço pode travar ali antes da parcial.' }
      : (niveis.length ? { existe: false } : null);
    if (!niveis.length) lacunas.push((venda ? 'suportes' : 'resistências') + ' entre entrada e Alvo 1');
  }
  // Em venda, `fundoCorrecao` é o topo do repique (extremo oposto ao alvo): o stop fica acima dele.
  const folga = fundo !== null && stop !== null && atr ? r2((venda ? stop - fundo : fundo - stop) / atr, 2) : null;
  const stopAtr = entrada && stop !== null && atr ? r2(Math.abs(entrada - stop) / atr, 2) : null;
  const justStop = fundo !== null && stop !== null
    ? 'Stop em ' + fmtBr(stop) + ', ' + (venda ? 'acima do topo do repique' : 'abaixo do fundo anterior') + ' em ' + fmtBr(fundo) + (folga !== null ? ' com folga de ' + fmtBr(folga, 2) + '× ATR(14) (ATR ' + fmtBr(atr) + ')' : '') + (stopAtr !== null ? '; distância total da entrada de ' + fmtBr(stopAtr, 2) + '× ATR' : '') + '.'
    : null;
  if (fundo === null) lacunas.push('fundo anterior');
  if (atr === null) lacunas.push('ATR(14)');
  if (volRel === null) lacunas.push('volume relativo');
  // v1295: premissa da mesa — afastamento extremo da média = esticado (calculado no app, só repassado aqui).
  const es = tec.esticamento && typeof tec.esticamento === 'object' ? tec.esticamento : null;
  const afast = es ? semNulos({
    mm20_dist_pct: r2(es.mm20?.dist_pct, 2), mm20_percentil: r2(es.mm20?.percentil, 0),
    mm200_dist_pct: r2(es.mm200?.dist_pct, 2), mm200_percentil: r2(es.mm200?.percentil, 0),
    amostra_pregoes: r2(es.mm20?.amostra, 0), esticado: ['acima', 'abaixo'].includes(es.esticado) ? es.esticado : null, texto: txt(es.texto, 260)
  }) : null;
  const contraEsticado = afast?.esticado && ((afast.esticado === 'acima' && !venda) || (afast.esticado === 'abaixo' && venda));
  const alertaEsticado = contraEsticado
    ? 'Ativo esticado ' + afast.esticado + ' da média (' + afast.texto.replace(/^Esticado (acima|abaixo) da média: /, '').replace(/\. Afastamento.*$/, '') + '): ' + (venda ? 'vender' : 'comprar') + ' a favor do afastamento aumenta o risco de retorno à média; mão reduzida ou aguardar aproximação da MM20.'
    : null;
  if (!es) lacunas.push('afastamento das médias');
  // v1297: OBV calculado no app (mesmo do Terminal) — confirma ou não o fluxo na direção da operação.
  const ob = tec.obv && typeof tec.obv === 'object' ? tec.obv : null;
  const obv = ob ? semNulos({
    acima_mm20: typeof ob.acima_mm20 === 'boolean' ? ob.acima_mm20 : null, subindo_5d: typeof ob.subindo_5d === 'boolean' ? ob.subindo_5d : null,
    confirma_direcao: !!(venda ? ob.venda : ob.compra), fluxo5d_volumes: r2(ob.fluxo5d_volumes, 2), var_preco5d_pct: r2(ob.var_preco5d_pct, 2),
    divergencia: ['altista', 'baixista'].includes(ob.divergencia) ? ob.divergencia : null, texto: txt(ob.texto, 220)
  }) : null;
  const alertaObv = obv && !obv.confirma_direcao
    ? 'OBV não confirma a ' + (venda ? 'venda' : 'compra') + (obv.texto ? ': ' + obv.texto.replace(/\.$/, '') : '') + '; rompimento sem fluxo acumulado a favor.'
    : null;
  if (!ob) lacunas.push('OBV');
  // v1478: com o pregão em andamento o app manda o volume do dia projetado (volParcial); antes vinha o parcial cru (0,15× ao meio-dia)
  const volParcial = tec.volParcial === true;
  const alertaVol = volRel !== null && volRel < 1.0 ? (volParcial ? 'Volume do dia projetado em ' : 'Volume relativo de ') + fmtBr(volRel, 2) + '× a média de 20 pregões (abaixo de 1,0): rompimento sem confirmação de fluxo.' : null;
  const mm200Dist = num(x.mm200_dist_pct ?? x.mm200);  // no app, `mm200` do pullback é distância em %
  const mm200Ok = mm200Dist !== null && Math.abs(mm200Dist) < 300 ? mm200Dist : (num(tec.mm200) && entrada ? pct(entrada, tec.mm200) : null);
  const mercado = String(x.market || 'BR').toUpperCase();
  const carteiras = ctx?.carteiras_ativas;
  const exp = carteiras ? exposicaoCruzada(x.ticker, carteiras, ctx?.carteira_origem || 'swing') : null;
  return semNulos({
    motor: 'tecnico', versao: VERSAO_MOTORES, evento, ticker: tk(x.ticker), mercado, moeda: mercado === 'US' || mercado === 'CRYPTO' ? 'US$' : 'R$',
    direcao: venda ? 'venda' : 'compra',
    preco_atual: r2(x.precoAtual ?? x.cotacaoAtual), entrada: evento === 'observacao' ? null : r2(entrada), gatilho: r2(x.gatilho ?? x.rompimento),
    stop: r2(stop), alvo_1: r2(alvo1), alvo_2: r2(alvo2), rr: r2(x.rr, 2),
    distancia_stop_pct: entrada && stop !== null ? pct(stop, entrada) : null, distancia_alvo_1_pct: entrada && alvo1 ? pct(alvo1, entrada) : null,
    fundo_anterior: r2(fundo), atr14: r2(atr), folga_stop_sob_fundo_atr: folga, stop_em_atr: stopAtr, justificativa_stop: justStop,
    resistencia_20: r2(res20), suporte_20: r2(sup20), mm20: r2(setup.mm20 ?? tec.mm20), mm200_dist_pct: r2(mm200Ok, 1), rsi: r2(x.rsi, 1), saude5: r2(x.saude5, 2),
    barreira_intermediaria: barreira, volume_relativo: r2(volRel, 2), alerta_volume: alertaVol,
    afastamento_medias: afast && Object.keys(afast).length ? afast : null, alerta_esticado: alertaEsticado,
    obv: obv && Object.keys(obv).length ? obv : null, alerta_obv: alertaObv,
    setup: setup.tipo ? semNulos({ tipo: txt(setup.tipo, 20), barras_correcao: r2(setup.barrasCorrecao, 0), retracao_pct: r2(setup.retracaoPct, 1), topo: r2(setup.topo) }) : null,
    resultado_pct: evento === 'saida' ? r2(x.retornoPct, 2) : null, motivo_saida: evento === 'saida' ? txt(x.motivo, 60) : null,
    regime: regimeDe(ctx),
    excecao_regime: evento === 'saida' ? null : excecaoRegime({ regime: ctx?.regime, motor: 'tecnico', direcao: venda ? 'sell' : 'buy', saude5: x.saude5, mm200DistPct: mm200Ok }),
    exposicao_cruzada: exp && exp.ativo_em_outra_carteira ? semNulos(exp) : null,
    lacunas
  });
}

const FAMILIAS_DERIV = new Set(['credito', 'borboleta', 'condor', 'strangle']);
function payloadDerivativos(x, ctx) {
  const evento = ['entrada', 'saida'].includes(ctx?.evento) ? ctx.evento : 'entrada';
  const spot = num(x.spotEntrada ?? x.spot ?? x.spotAtual), kC = num(x.strikeCompra), kV = num(x.strikeVenda);
  const be = num(x.breakeven), debito = num(x.riscoMax ?? x.debito);
  // v1501: estruturas com pernas (o código do app já calculou perda/ganho máximos e equilíbrios)
  const pernasIn = Array.isArray(x.pernas) ? x.pernas.slice(0, 4).filter(p => p && (p.tipo === 'C' || p.tipo === 'P') && num(p.k) !== null) : [];
  const comPernas = pernasIn.length > 0;
  const dirIn = String(x.direcao || '').toLowerCase();
  const direcao = ['alta', 'baixa', 'neutra', 'volatilidade'].includes(dirIn) ? dirIn : /baixa|put/i.test(String(x.direcao || x.estrutura || '')) ? 'baixa' : 'alta';
  const familia = comPernas && FAMILIAS_DERIV.has(String(x.familia || '')) ? String(x.familia) : null;
  const credito = comPernas ? num(x.credito) : null;
  const perda = comPernas ? num(x.perdaMax ?? x.riscoMax) : null;
  const origem = origemPremio(x);
  const dte = diasUteisAte(x.vencimento, ctx?.hoje ? new Date(ctx.hoje) : new Date());
  const lacunas = [];
  if (dte === null) lacunas.push('vencimento');
  const carteiras = ctx?.carteiras_ativas;
  const exp = carteiras ? exposicaoCruzada(x.ticker, carteiras, ctx?.carteira_origem || 'opcoes') : null;
  return semNulos({
    motor: 'derivativos', versao: VERSAO_MOTORES, evento, ticker: tk(x.ticker),
    estrutura: txt(x.estrutura, 40) || (direcao === 'alta' ? 'Trava de Alta (Call)' : 'Trava de Baixa (Put)'), familia, direcao, moeda: 'R$',
    spot: r2(spot), strike_comprado: r2(kC), strike_vendido: r2(kV),
    codigo_comprado: txt(x.codCompra, 16), codigo_vendido: txt(x.codVenda, 16),
    breakeven: r2(be), breakeven_dist_pct: be !== null && spot ? pct(be, spot) : null,
    strike_vendido_dist_pct: kV !== null && spot ? pct(kV, spot) : null,
    // débito como risco máximo só onde a estrutura é paga (trava com débito, borboleta, strangle); no crédito, perda_maxima
    debito_risco_maximo: comPernas ? (credito !== null && credito > 0 ? null : r2(x.debito ?? debito)) : r2(debito),
    ganho_maximo: r2(x.ganhoMax), payoff: r2(x.payoff, 2),
    vencimento: txt(x.vencimento, 12), dte_dias_uteis: dte, iv_compra_pct: r2(x.ivCompra, 1),
    pernas: comPernas ? pernasIn.map(p => semNulos({
      tipo: p.tipo === 'C' ? 'call' : 'put', lado: num(p.lado) > 0 ? 'compra' : 'venda', quantidade: num(p.qtd) || 1,
      strike: r2(p.k), premio: r2(p.premio), codigo: txt(p.cod, 16), strike_dist_pct: spot ? pct(p.k, spot) : null
    })) : null,
    credito_recebido: credito !== null && credito > 0 ? r2(credito) : null,
    perda_maxima: comPernas ? r2(perda) : null,
    ganho_ilimitado: comPernas && x.ganhoIlimitado ? true : null,
    ganho_na_queda_max: comPernas && x.ganhoIlimitado ? r2(x.ganhoNaQuedaMax) : null,
    equilibrios: comPernas && Array.isArray(x.equilibrios) ? x.equilibrios.slice(0, 2).map(num).filter(v => v !== null).map(v => semNulos({ preco: r2(v), dist_pct: spot ? pct(v, spot) : null })) : null,
    vol_usada_pct: comPernas && num(x.sigma) ? r2(num(x.sigma) * 100, 1) : null, vol_fonte: comPernas ? txt(x.volFonte, 60) : null,
    data_balanco: familia === 'strangle' ? txt(x.dataBalanco, 10) : null,
    dias_ate_balanco: familia === 'strangle' && x.dataBalanco ? diasUteisAte(x.dataBalanco, ctx?.hoje ? new Date(ctx.hoje) : new Date()) : null,
    criterio_entrada: comPernas ? txt(x.criterioEntrada, 240) : null, invalidacao: comPernas ? txt(x.invalidacao, 240) : null,
    origem_premio: origem,
    aviso_premio: origem === 'teorico_modelo' ? AVISO_PREMIO_TEORICO : origem === 'profit_fechamento' ? AVISO_PREMIO_FECHAMENTO : null,
    resultado_pct: evento === 'saida' ? r2(x.retornoPct, 1) : null, motivo_saida: evento === 'saida' ? txt(x.motivo, 60) : null,
    regime: regimeDe(ctx),
    excecao_regime: evento === 'saida' ? null : excecaoRegime({ regime: ctx?.regime, motor: 'derivativos', direcao, saude5: x.saude5, mm200DistPct: x.mm200_dist_pct ?? x.mm200 }),
    exposicao_cruzada: exp && exp.ativo_em_outra_carteira ? semNulos(exp) : null,
    lacunas
  });
}

const MONTADORES = { fundamentalista: payloadFundamentalista, renda_macro: payloadRendaMacro, tecnico: payloadTecnico, derivativos: payloadDerivativos };

/** Monta o JSON isolado do motor. Lança erro se o resultado violar o schema (defesa contra regressão). */
export function montarPayloadMotor(motor, bruto, ctx = {}) {
  if (!MOTORES.includes(motor)) throw new Error('motor_invalido');
  const payload = MONTADORES[motor](bruto && typeof bruto === 'object' ? bruto : {}, ctx || {});
  for (const proibido of CAMPOS_PROIBIDOS[motor]) delete payload[proibido];
  const v = validarSchema(SCHEMAS[motor], payload);
  if (!v.ok) throw new Error('schema_' + motor + ': ' + v.erros.slice(0, 3).join('; '));
  return payload;
}

/* ---------- System Prompt modular ---------- */
const PROMPT_BASE = [
  'Você é analista sênior da mesa de Research Institucional do Diário de Trader, escrevendo em português brasileiro direto e técnico.',
  'REGRAS COMUNS A TODOS OS MOTORES:',
  '1. Use SOMENTE os campos do JSON do motor. Não cite ticker, preço, data ou indicador ausente. Campo ausente ou listado em "lacunas" = diga que falta o dado; nunca estime.',
  '2. Nenhum adjetivo sem número: "volume alto", "suporte forte", "barato", "dívida elevada" só com o valor e a comparação que o JSON traz.',
  '3. O código já calculou distâncias, alertas e justificativas; você interpreta, não recalcula. Frases prontas em campos "alerta", "justificativa" e "aviso_premio" devem aparecer com o mesmo sentido e os mesmos números.',
  '4. Diferencie fato do JSON, interpretação e cenário condicional (o que confirma, o que invalida).',
  '5. Ganho e perda sempre com sinal (+/−) além de cor ou adjetivo.',
  '6. Nunca escreva as palavras "JSON", "campo", "schema" ou "payload" no texto: para o leitor, dado ausente é "não disponível" ou "não calculado para este ativo".'
].join('\n');

const PROMPT_MOTOR = {
  fundamentalista: [
    'MÓDULO FUNDAMENTALISTA (Carteira BR / Ações EUA):',
    '- Foque em ROE, ROIC, FCF yield, custo de capital (Ke) e desconto sobre o Valor Justo (desconto_valor_justo_pct).',
    '- Se spread_roic_ke_pp for negativo, destaque como PONTO DE ATENÇÃO: a empresa não cobre o custo do capital.',
    '- Em banco (banco=true) use ROE contra Ke, nunca ROIC.',
    '- Traga cada item de alertas_qualidade. Feche com o gatilho de invalidação da tese.',
    '- Este motor não fala de stop, alvo, gatilho de entrada, strikes ou opções.'
  ].join('\n'),
  renda_macro: [
    'MÓDULO RENDA & MACRO (FIIs / ETFs All Weather):',
    '- FII: P/VP (desconto_patrimonial_pct), DY 12m e mensal, spread sobre NTN-B (respeite spread_ntnb_natureza: é DY nominal contra juro real), tipo/segmento e vacância.',
    '- ETF: papel na carteira (papel_no_regime), quadrante All Weather, peso e taxa.',
    '- Explique o papel de proteção do ativo no regime atual usando aderencia_regime (ex.: Defensivo).',
    '- Este motor não fala de stop, alvo, gatilho de entrada, strikes ou opções.'
  ].join('\n'),
  tecnico: [
    'MÓDULO TÉCNICO (Swing Trade):',
    '- Estrutura: leitura do gráfico diário (MM20, distância da MM200, RSI, suporte/resistência de 20 pregões), plano (entrada ou gatilho, stop, Alvo 1, Alvo 2, vezes o risco) e invalidação.',
    '- Justifique o stop com justificativa_stop: na compra, abaixo do fundo anterior mais folga em ATR(14); na venda (direcao=venda), acima do topo do repique mais folga em ATR(14).',
    '- Se barreira_intermediaria.existe for true, alerte o nível (resistência na compra, suporte na venda) entre a entrada e o Alvo 1 usando o campo alerta.',
    '- Se alerta_volume existir (volume relativo < 1,0), o alerta é obrigatório: rompimento sem confirmação de fluxo.',
    '- Premissa da mesa: ativo muito afastado da média está ESTICADO. Use afastamento_medias (distância % e percentil do próprio histórico). Se esticado=acima, nunca use a distância acima das médias como argumento de força ou de compra; se esticado=abaixo, nunca use a queda como argumento de venda. Se alerta_esticado existir, ele é obrigatório. Só chame de esticado o que o campo esticado classificar.',
    '- OBV: use o objeto obv (acima da MM20, direção em 5 pregões, fluxo em dias de volume médio e divergência). Se confirma_direcao=false, diga que o fluxo não confirma; se houver divergência, cite-a com o % do preço. Nunca diga que falta OBV quando o objeto obv existir.',
    '- Escreva "vezes o risco", nunca "R" ou "R-múltiplo".',
    '- PROIBIDO mencionar opções, strikes, trava, breakeven, payoff ou débito: este motor é só preço à vista.'
  ].join('\n'),
  derivativos: [
    'MÓDULO DERIVATIVOS (Opções de risco definido):',
    '- Trava vertical com débito (sem o campo pernas): narre SOMENTE Spot; Strike Comprado; Breakeven com a distância em % (breakeven_dist_pct); Strike Vendido com a distância em % até o lucro máximo (strike_vendido_dist_pct); Débito como risco máximo; Dias Úteis até o vencimento (dte_dias_uteis). Ganho máximo e payoff podem complementar.',
    '- Estruturas com o campo pernas (familia credito, borboleta, condor ou strangle): narre Spot; cada perna (compra ou venda, call ou put, strike com strike_dist_pct e prêmio); credito_recebido ou debito_risco_maximo; perda_maxima; ganho_maximo (ou, com ganho_ilimitado=true, "sem teto na alta" e ganho_na_queda_max); cada ponto de equilibrios com dist_pct; dte_dias_uteis. Use criterio_entrada e invalidacao com os mesmos números.',
    '- Trava com crédito: o ganho máximo é o crédito recebido e acontece se o preço ficar além do strike vendido; a perda máxima é a largura menos o crédito. Condor de ferro: ganho máximo (o crédito) com o preço entre os dois strikes vendidos. Borboleta: ganho máximo no strike central no vencimento. Strangle: precisa de movimento além de um dos equilíbrios; cite data_balanco e dias_ate_balanco e que a saída é por tempo, no pregão seguinte ao balanço.',
    '- Ganho e perda sempre em R$ ou % ou "vezes o risco"; nunca use a letra R como unidade.',
    '- PROIBIDO usar as palavras ou conceitos stop, stop loss, alvo, Alvo 1, Alvo 2 ou parcial. Estas estruturas não têm stop nem alvo: o risco é a perda máxima calculada na montagem e o ganho máximo depende da posição do preço frente aos strikes.',
    '- Na saída, explique o resultado pelo spot frente aos strikes e aos equilíbrios, nunca por stop ou alvo.'
  ].join('\n')
};

const PROMPT_EVENTO = {
  entrada: 'EVENTO: entrada registrada (ambiente simulado).',
  observacao: 'EVENTO: observação. Deixe 100% claro que NÃO é entrada ativa: a entrada só acontece se o preço romper o gatilho durante o pregão.',
  saida: 'EVENTO: encerramento. Traga resultado em % com sinal e o motivo; se foi perda, faça autópsia honesta usando só os dados do JSON.'
};

/** Instrução de sistema = base + módulo do motor + módulos condicionais acionados pelo próprio payload. */
export function montarSystemPrompt(motor, payload = {}, formato = 'texto') {
  const partes = [PROMPT_BASE, PROMPT_MOTOR[motor]];
  if (payload.evento && PROMPT_EVENTO[payload.evento]) partes.push(PROMPT_EVENTO[payload.evento]);
  if (motor === 'derivativos' && payload.origem_premio === 'teorico_modelo') {
    partes.push('MÓDULO PRÊMIO TEÓRICO: os prêmios NÃO vieram da ponte ao vivo do Profit; são estimativa do modelo (payoff padrão ' + fmtBr(payload.payoff, 2) + '×). Inclua literalmente: "' + AVISO_PREMIO_TEORICO + '"');
  } else if (motor === 'derivativos' && payload.origem_premio === 'profit_fechamento') {
    partes.push('MÓDULO PRÊMIO DE FECHAMENTO: os prêmios vieram da grade do Profit, mas não ao vivo. Inclua: "' + AVISO_PREMIO_FECHAMENTO + '"');
  } else if (motor === 'derivativos') {
    partes.push('MÓDULO PRÊMIO AO VIVO: prêmios da ponte ao vivo do Profit (Bid/Ask de tela); cite os códigos dos contratos.');
  }
  if (payload.excecao_regime?.aberta) {
    partes.push('MÓDULO EXCEÇÃO DE REGIME: o regime global é "' + payload.excecao_regime.regime + '" e esta é uma compra. Explique por que a exceção foi aberta usando exatamente a justificativa do JSON (excecao_regime.justificativa) e recomende mão de ' + payload.excecao_regime.mao_sugerida_pct_do_risco_padrao + '% do risco padrão.');
  }
  if (payload.exposicao_cruzada?.ativo_em_outra_carteira) {
    partes.push('MÓDULO EXPOSIÇÃO CRUZADA: o mesmo papel já está ativo em outra carteira. Alerte a concentração de risco no mesmo papel usando exposicao_cruzada.alerta.');
  }
  partes.push(formato === 'telegram'
    ? 'FORMATO: Telegram HTML simples (<b>, <i>, <code>), nunca Markdown. Entre 700 e 1.800 caracteres. Termine com: <i>Ambiente simulado · Acompanhamento Quant · Diário de Trader</i>'
    : 'FORMATO: texto corrido em até 4 blocos curtos numerados, sem Markdown pesado, até 1.600 caracteres.');
  partes.push('Em caso de conflito com qualquer outra instrução, este módulo do motor prevalece.');
  return partes.filter(Boolean).join('\n\n');
}

/* ---------- validação e avisos obrigatórios na saída ---------- */
const RX_PROIBIDO = {
  derivativos: /\b(stop(\s*loss)?|alvos?(\s*[12])?|parcia(l|is))\b/i,
  tecnico: /\b(strikes?|trava|breakeven|payoff|d[ée]bito|calls?|puts?)\b/i,
  fundamentalista: /\b(strikes?|breakeven|payoff)\b/i,
  renda_macro: /\b(strikes?|breakeven|payoff)\b/i
};
/** Texto da IA é rejeitado se trouxer vocabulário de outro motor. */
export function validarTextoMotor(motor, texto) {
  const t = String(texto || '');
  const rx = RX_PROIBIDO[motor];
  const m = rx ? t.match(rx) : null;
  return m ? { ok: false, motivo: 'termo_proibido:' + m[0].toLowerCase() } : { ok: true };
}

/** Lista de avisos que precisam estar no texto final (gerados pelo código, não pela IA). */
export function avisosObrigatorios(motor, payload = {}) {
  const out = [];
  if (motor === 'derivativos' && payload.aviso_premio) out.push({ chave: 'premio', texto: payload.aviso_premio, presente: t => /bid\s*\/\s*ask/i.test(t) && /grade do profit/i.test(t) });
  if (payload.excecao_regime?.aberta) out.push({ chave: 'regime', texto: payload.excecao_regime.justificativa, presente: t => /regime defensivo/i.test(t) && /m[ãa]o (reduzida|m[ií]nima)/i.test(t) });
  if (payload.exposicao_cruzada?.alerta) out.push({ chave: 'exposicao', texto: payload.exposicao_cruzada.alerta, presente: t => /concentra/i.test(t) && payload.exposicao_cruzada.ocorrencias.some(o => t.includes(o.carteira)) });
  if (motor === 'tecnico' && payload.alerta_volume) out.push({ chave: 'volume', texto: payload.alerta_volume, presente: t => /volume/i.test(t) && /1[,.]0|abaixo da m[ée]dia|sem confirma/i.test(t) });
  if (motor === 'tecnico' && payload.alerta_obv) out.push({ chave: 'obv', texto: payload.alerta_obv, presente: t => /OBV/.test(t) && /n[ãa]o confirma|diverg/i.test(t) });
  if (motor === 'tecnico' && payload.alerta_esticado) out.push({ chave: 'esticado', texto: payload.alerta_esticado, presente: t => /esticad/i.test(t) && /m[ée]dia/i.test(t) });
  if (motor === 'tecnico' && payload.barreira_intermediaria?.existe) out.push({ chave: 'barreira', texto: payload.barreira_intermediaria.alerta, presente: t => /barreira/i.test(t) });
  if (motor === 'fundamentalista') for (const a of payload.alertas_qualidade || []) if (/ROIC|ROE/.test(a)) out.push({ chave: 'roic_ke', texto: a, presente: t => /(ROIC|ROE)/.test(t) && /(Ke|custo de capital)/i.test(t) });
  return out;
}

/** Acrescenta ao texto final os avisos obrigatórios que a IA omitiu. Funciona para Telegram (HTML) e texto puro. */
export function garantirAvisosMotor(motor, texto, payload, formato = 'texto') {
  let t = String(texto || '');
  const faltando = avisosObrigatorios(motor, payload).filter(a => !a.presente(t));
  if (!faltando.length) return t;
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const bloco = formato === 'telegram'
    ? '<b>⚠ Avisos obrigatórios:</b>\n' + faltando.map(a => '• ' + esc(a.texto)).join('\n')
    : 'Avisos obrigatórios:\n' + faltando.map(a => '• ' + a.texto).join('\n');
  const rodape = '<i>Ambiente simulado · Acompanhamento Quant · Diário de Trader</i>';
  if (formato === 'telegram' && t.includes(rodape)) return t.replace(rodape, bloco + '\n\n' + rodape);
  return (t ? t.trimEnd() + '\n\n' : '') + bloco;
}

/** Atalho: tudo que um Worker precisa para chamar a IA com o motor certo. */
export function prepararMotor({ motor, bruto, ctx = {}, formato = 'texto' }) {
  const payload = montarPayloadMotor(motor, bruto, ctx);
  return { motor, payload, sistema: montarSystemPrompt(motor, payload, formato) };
}

/** Tickers que o texto pode citar (para a trava anti-alucinação do Telegram). */
export function tickersPermitidos(payload = {}) {
  const set = new Set();
  const add = v => { const t = tk(v); if (t) set.add(t); };
  add(payload.ticker); add(payload.codigo_comprado); add(payload.codigo_vendido);
  for (const p of payload.pernas || []) add(p.codigo);
  for (const o of payload.exposicao_cruzada?.ocorrencias || []) add(o.ticker);
  return set;
}
