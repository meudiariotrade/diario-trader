/* v1618 — Fluxo de Opções: GEX, Vanna & Charm (SPX, SPY, QQQ, EWZ)
 * Calcula exposição de Gamma (GEX), Vanna e Charm por strike usando Black-Scholes
 * sobre a cadeia de opções OPRA via TradingView Options Scanner (gratuito, atraso 15 min)
 * ou Tradier (se TRADIER_TOKEN estiver configurado no Worker).
 */

const SCAN_OPT = 'https://scanner.tradingview.com/options/scan';
const SCAN_GLB = 'https://scanner.tradingview.com/global/scan';
const COLS_OPT = ['strike', 'expiration', 'option-type', 'iv', 'delta', 'gamma', 'bid', 'ask', 'theoPrice', 'volume', 'open_interest'];
const H_TV = {
  'Content-Type': 'application/json',
  Accept: 'application/json',
  Origin: 'https://www.tradingview.com',
  Referer: 'https://www.tradingview.com/',
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36',
};

const CBOE_OPT_BASE = 'https://cdn.cboe.com/api/global/delayed_quotes/options';

export const ATIVOS_GEX = {
  // esDiv = notional de 1 contrato futuro em unidades do spot (contratos/h = US$/h ÷ (esDiv × spot)); futuro = qual contrato.
  // ES = US$ 50 × SPX → 50 × SPX ou ≈ 500 × SPY.
  SPX: { tv: 'SP:SPX', opts: ['SP:SPX', 'CBOE:SPX'], cboe: '_SPX', cboeRoots: ['SPX', 'SPXW'], yahoo: '^GSPC', nome: 'S&P 500 (SPX)', mult: 100, esDiv: 50, futuro: 'ES', faixaPct: 0.035 },
  SPY: { tv: 'AMEX:SPY', opts: ['AMEX:SPY'], cboe: 'SPY', cboeRoots: ['SPY'], yahoo: 'SPY', nome: 'SPDR S&P 500 (SPY)', mult: 100, esDiv: 500, futuro: 'ES', faixaPct: 0.04 },
  // v1648: QQQ era "ES" com divisor 400 (nenhum dos dois serve). O hedge natural é o NQ = US$ 20 × NDX, e NDX ≈ 41 × QQQ
  // (razão NDX/QQQ entre ~41,0 e ~41,3 em 2024–2025) → 1 NQ ≈ 20 × 41 = 820 × QQQ. Aproximado (a razão anda devagar).
  QQQ: { tv: 'NASDAQ:QQQ', opts: ['NASDAQ:QQQ'], cboe: 'QQQ', cboeRoots: ['QQQ'], yahoo: 'QQQ', nome: 'Invesco Nasdaq 100 (QQQ)', mult: 100, esDiv: 820, futuro: 'NQ', faixaPct: 0.045 },
  EWZ: { tv: 'AMEX:EWZ', opts: ['AMEX:EWZ'], cboe: 'EWZ', cboeRoots: ['EWZ'], yahoo: 'EWZ', nome: 'iShares Brasil (EWZ)', mult: 100, esDiv: 0, faixaPct: 0.12 },
};

const INV_SQRT_2PI = 1 / Math.sqrt(2 * Math.PI);
const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const ymd = (n) => {
  const s = String(n || '');
  return /^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : null;
};

/** Densidade normal padrão φ(x). */
function normPdf(x) {
  return INV_SQRT_2PI * Math.exp(-0.5 * x * x);
}

/** Gregas analíticas Black-Scholes (Gamma, Vanna por 1% vol, Charm por dia). */
export function bsGregas(S, K, T, iv, r = 0.045) {
  if (!(S > 0) || !(K > 0) || !(iv > 0.005) || !(T > 0)) {
    return { gamma: 0, vanna: 0, charmDia: 0, d1: 0, d2: 0 };
  }
  const tEff = Math.max(T, 15 / 525600); // piso de 15 minutos para evitar explosão em 0DTE
  const sqT = Math.sqrt(tEff);
  const volSqT = iv * sqT;
  const d1 = (Math.log(S / K) + (r + 0.5 * iv * iv) * tEff) / volSqT;
  const d2 = d1 - volSqT;
  const pdf = normPdf(d1);

  const gamma = pdf / (S * volSqT);
  // Vanna = ∂Δ/∂σ = -φ(d1) * d2 / σ  (por 1 ponto percentual de IV -> * 0.01)
  const vanna = (-pdf * d2 / iv) * 0.01;
  // Charm = -∂Δ/∂τ = -φ(d1) * (2*r*T - d2*σ*√T) / (2*T*σ*√T)  (por dia -> / 365)
  const charmAno = -pdf * (2 * r * tEff - d2 * volSqT) / (2 * tEff * volSqT);
  const charmDia = charmAno / 365;

  return { gamma, vanna, charmDia, d1, d2 };
}

/**
 * Classifica um strike segundo a tabela didática LR Vanna & Charm:
 * 1. Acima + Long Γ -> Ímã / Pin de cima (Charm compra devagar até colar)
 * 2. Acima + Short Γ -> Teto / Tampa (Charm vende nos repiques; se romper, squeeze)
 * 3. Abaixo + Long Γ -> Ímã / Pin de baixo (Charm vende puxando para baixo)
 * 4. Abaixo + Short Γ -> Piso / Suporte (Charm compra nas quedas; se perder, acelera)
 */
export function classificarStrike(k, spot, gex, vanna, charm) {
  const distPct = spot > 0 ? (k - spot) / spot : 0;
  const atSpot = Math.abs(distPct) < 0.0012;
  const lado = atSpot ? 'AT_SPOT' : k > spot ? 'ABOVE' : 'BELOW';
  const dealer = gex >= 0 ? 'LONG' : 'SHORT';
  // Pela tabela: lóbulo de Charm negativo (esquerda) -> dealers COMPRAM com o relógio; positivo (direita) -> dealers VENDEM
  const fluxoRelogio = charm < 0 ? 'BUY' : charm > 0 ? 'SELL' : 'NEUTRAL';

  if (atSpot) {
    return {
      lado,
      dealer,
      fluxoRelogio,
      papel: 'No Spot (Meio da Virada)',
      resumo: 'Strike em cima do preço atual: Vanna e Charm zeram no cruzamento; leia o feixe de GEX.',
      cor: 'amb',
    };
  }
  if (lado === 'ABOVE' && dealer === 'LONG') {
    return {
      lado,
      dealer,
      fluxoRelogio: 'BUY',
      papel: 'Ímã / Pin de cima',
      resumo: 'Dealers LONG Γ: o relógio puxa o preço devagar para cima e o Long Gamma trava/absorve ao encostar no strike.',
      cor: 'grn',
    };
  }
  if (lado === 'ABOVE' && dealer === 'SHORT') {
    return {
      lado,
      dealer,
      fluxoRelogio: 'SELL',
      papel: 'Teto / Tampa (Lid)',
      resumo: 'Dealers SHORT Γ: Charm vende nos repiques abaixo do strike. Se romper, Short Gamma pode disparar squeeze.',
      cor: 'red',
    };
  }
  if (lado === 'BELOW' && dealer === 'LONG') {
    return {
      lado,
      dealer,
      fluxoRelogio: 'SELL',
      papel: 'Ímã / Pin de baixo',
      resumo: 'Dealers LONG Γ: o relógio puxa o preço para baixo em direção ao strike e amortece a oscilação.',
      cor: 'grn',
    };
  }
  return {
    lado,
    dealer,
    fluxoRelogio: 'BUY',
    papel: 'Piso / Suporte (Floor)',
    resumo: 'Dealers SHORT Γ: sustenta quedas acima do strike. Se perder o nível, vira teto (Regra da Virada) e acelera a queda.',
    cor: 'red',
  };
}

/**
 * v1648: Gamma Flip = strike onde o GEX acumulado (strikes em ordem crescente) troca de sinal. Com vários cruzamentos,
 * fica o mais perto do spot (antes ficava o último da lista, às vezes longe do preço).
 */
export function gammaFlipMaisPerto(strikes, spot) {
  let melhor = null;
  let cum = 0;
  for (let i = 0; i < strikes.length; i++) {
    const prev = cum;
    cum += strikes[i].gex;
    if (i > 0 && prev !== 0 && Math.sign(prev) !== Math.sign(cum)) {
      const k = strikes[i].k;
      if (melhor === null || Math.abs(k - spot) < Math.abs(melhor - spot)) melhor = k;
    }
  }
  return melhor;
}

/**
 * Processa a cadeia de contratos e calcula GEX, Vanna e Charm por strike,
 * Call Wall (+Γ1), Put Wall (-Γ1), Gamma Flip, fluxo do relógio e leitura automática.
 */
export function calcularGexVannaCharm(contratos, spot, opcoes = {}) {
  const agora = opcoes.agora || Date.now();
  const mult = opcoes.mult || 100;
  const esDiv = opcoes.esDiv || 0;
  const futuro = opcoes.futuro || 'ES'; // v1648
  const faixaPct = opcoes.faixaPct || 0.045;
  const r = opcoes.r ?? 0.045;
  const ativo = opcoes.ativo || 'SPX';

  const temOi = contratos.some((c) => num(c.oi) > 0);
  const temVol = contratos.some((c) => num(c.vol) > 0);
  const baseCalculo = temOi ? 'open_interest' : temVol ? 'volume' : 'teorico';

  // Estima IV ATM média para preencher contratos sem IV
  const comIv = contratos.filter((c) => num(c.iv) > 0.01 && num(c.iv) < 3);
  const ivAtm = comIv.length
    ? comIv.reduce((acc, c) => acc + c.iv, 0) / comIv.length
    : 0.18;

  const porStrike = new Map();
  let contratosUsados = 0;

  for (const c of contratos) {
    const k = num(c.k);
    if (!(k > 0) || Math.abs(k / spot - 1) > faixaPct) continue;
    const peso = temOi ? (num(c.oi) || 0) : temVol ? (num(c.vol) || 0) : 0;
    if (!(peso > 0)) continue;

    // Tempo até fechamento de NY (21:00 UTC) no dia do vencimento
    const expMs = Date.parse(`${c.venc}T21:00:00Z`);
    const T = Number.isFinite(expMs) ? Math.max((expMs - agora) / (365 * 864e5), 15 / 525600) : 1 / 365;
    const iv = num(c.iv) > 0.01 && num(c.iv) < 3 ? c.iv : ivAtm;
    const bs = bsGregas(spot, k, T, iv, r);
    const gamma = num(c.gamma) > 0 ? c.gamma : bs.gamma;

    // Convenção padrão de posicionamento de dealers (OI):
    // Calls -> dealers LONG (+1); Puts -> dealers SHORT (-1).
    // Se vier sinal explícito (ex.: classificado por fluxo), respeita c.dealerSign.
    const dealerSign = c.dealerSign === 1 || c.dealerSign === -1
      ? c.dealerSign
      : c.t === 'C' ? 1 : -1;

    const gex = dealerSign * peso * gamma * mult * spot * spot * 0.01;
    const vanna = dealerSign * peso * bs.vanna * mult * spot;
    const charm = dealerSign * peso * bs.charmDia * mult * spot;

    const row = porStrike.get(k) || {
      k,
      gex: 0,
      vanna: 0,
      charm: 0,
      oiC: 0,
      oiP: 0,
      volC: 0,
      volP: 0,
      ivSum: 0,
      ivN: 0,
    };
    row.gex += gex;
    row.vanna += vanna;
    row.charm += charm;
    if (c.t === 'C') {
      row.oiC += num(c.oi) || 0;
      row.volC += num(c.vol) || 0;
    } else {
      row.oiP += num(c.oi) || 0;
      row.volP += num(c.vol) || 0;
    }
    row.ivSum += iv;
    row.ivN += 1;
    porStrike.set(k, row);
    contratosUsados += 1;
  }

  const strikes = [...porStrike.values()]
    .sort((a, b) => a.k - b.k)
    .map((s) => {
      const cls = classificarStrike(s.k, spot, s.gex, s.vanna, s.charm);
      return {
        k: s.k,
        gex: Math.round(s.gex),
        vanna: Math.round(s.vanna),
        charm: Math.round(s.charm),
        oiC: Math.round(s.oiC),
        oiP: Math.round(s.oiP),
        volC: Math.round(s.volC),
        volP: Math.round(s.volP),
        iv: s.ivN ? +(s.ivSum / s.ivN).toFixed(4) : null,
        distPts: +(s.k - spot).toFixed(2),
        distPct: +(((s.k - spot) / spot) * 100).toFixed(2),
        ...cls,
      };
    });

  const netGex = strikes.reduce((a, s) => a + s.gex, 0);
  const netVanna = strikes.reduce((a, s) => a + s.vanna, 0);
  const netCharm = strikes.reduce((a, s) => a + s.charm, 0);

  const posStrikes = strikes.filter((s) => s.gex > 0).sort((a, b) => b.gex - a.gex);
  const negStrikes = strikes.filter((s) => s.gex < 0).sort((a, b) => a.gex - b.gex);

  const gPos1 = posStrikes[0] || null;
  const gPos2 = posStrikes[1] || null;
  const gNeg1 = negStrikes[0] || null;
  const gNeg2 = negStrikes[1] || null;

  const callWall = strikes.filter((s) => s.k >= spot && s.gex > 0).sort((a, b) => b.gex - a.gex)[0] || gPos1;
  const putWall = strikes.filter((s) => s.k <= spot && s.gex < 0).sort((a, b) => a.gex - b.gex)[0] || gNeg1;

  // Gamma Flip: ponto onde o GEX acumulado cruza zero perto do spot (v1648: o cruzamento mais perto do spot)
  const gammaFlip = gammaFlipMaisPerto(strikes, spot);

  // v1636: sem nenhum contrato com peso não existe regime; antes caía em LONG Γ com $0.
  const semDados = contratosUsados === 0;
  const regime = semDados ? 'SEM DADOS' : netGex >= 0 ? 'LONG Γ' : 'SHORT Γ';
  // Charm negativo (lóbulo à esquerda) => dealers COMPRAM futuros conforme o tempo passa
  const clockDir = netCharm < 0 ? 'BUY' : netCharm > 0 ? 'SELL' : 'NEUTRAL';
  const clockUsdHora = Math.round(Math.abs(netCharm) / 6.5);
  const clockFutHora = esDiv > 0 && spot > 0 ? Math.round(clockUsdHora / (esDiv * spot)) : null;
  // v1648: es_hora só quando o contrato é mesmo o ES (o app mostra "ES/h"); QQQ vai em fut_hora com futuro = 'NQ'.
  const clockEsHora = futuro === 'ES' ? clockFutHora : null;

  const fmtB = (v) => {
    const abs = Math.abs(v);
    const sig = v >= 0 ? '+' : '-';
    if (abs >= 1e9) return `${sig}$${(abs / 1e9).toFixed(2)}B`;
    if (abs >= 1e6) return `${sig}$${(abs / 1e6).toFixed(1)}M`;
    if (abs >= 1e3) return `${sig}$${(abs / 1e3).toFixed(0)}k`;
    return `${sig}$${Math.round(abs)}`;
  };

  const partes = [];
  if (semDados) {
    partes.push(`${ativo}: sem contratos com Open Interest ou volume nesta janela, então não há leitura de regime.`);
  } else partes.push(
    regime === 'LONG Γ'
      ? `${ativo} em regime LONG Γ (${fmtB(netGex)}): dealers absorvem oscilações e o mercado tende a travar/colar nos maiores strikes.`
      : `${ativo} em regime SHORT Γ (${fmtB(netGex)}): dealers perseguem o movimento e rompimentos tendem a ganhar velocidade.`
  );
  if (callWall) {
    partes.push(`Call Wall (+Γ1) em ${callWall.k} (${fmtB(callWall.gex)}) atua como ${callWall.papel.toLowerCase()}.`);
  }
  if (putWall) {
    partes.push(`Put Wall (-Γ1) em ${putWall.k} (${fmtB(putWall.gex)}) atua como ${putWall.papel.toLowerCase()}.`);
  }
  if (clockDir !== 'NEUTRAL') {
    const dirTxt = clockDir === 'BUY' ? 'comprador (sustenta/puxa para cima)' : 'vendedor (pressiona nos repiques)';
    const esTxt = clockFutHora ? ` (~${clockFutHora.toLocaleString('pt-BR')} contratos ${futuro}/h)` : '';
    partes.push(`Fluxo do relógio (Charm) ${dirTxt}${esTxt}.`);
  }

  const resultado = {
    ativo,
    spot: +spot.toFixed(2),
    regime,
    base_calculo: baseCalculo,
    contratos_usados: contratosUsados,
    net_gex: Math.round(netGex),
    net_vanna: Math.round(netVanna),
    net_charm: Math.round(netCharm),
    clock: {
      direcao: clockDir,
      usd_hora: clockUsdHora,
      es_hora: clockEsHora,
      fut_hora: clockFutHora, // v1648
      futuro: esDiv > 0 ? futuro : null, // v1648
    },
    niveis: {
      call_wall: callWall,
      put_wall: putWall,
      gamma_flip: gammaFlip,
      pos1: gPos1,
      pos2: gPos2,
      neg1: gNeg1,
      neg2: gNeg2,
    },
    leitura_automatica: partes.join(' '),
    strikes,
  };
  resultado.opiniao = gerarOpiniaoReal(resultado);
  return resultado;
}

/**
 * Motor de Opinião Real (v1619):
 * Traduz o mapa de GEX, Vanna, Charm e Regra da Virada em uma tese direta de mesa,
 * com manchete, faixa provável de fechamento, ação do relógio, risco de invalidação
 * e texto pronto para copiar/compartilhar.
 */
export function gerarOpiniaoReal(calc) {
  const fmtB = (v) => {
    const abs = Math.abs(v || 0);
    const sig = (v || 0) >= 0 ? '+' : '-';
    if (abs >= 1e9) return `${sig}$${(abs / 1e9).toFixed(2).replace('.', ',')}B`;
    if (abs >= 1e6) return `${sig}$${(abs / 1e6).toFixed(1).replace('.', ',')}M`;
    if (abs >= 1e3) return `${sig}$${(abs / 1e3).toFixed(0)}k`;
    return `${sig}$${Math.round(abs)}`;
  };
  const fmtK = (v) => (v != null && Number.isFinite(+v) ? (+v).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) : '—');

  const { ativo, spot, regime, net_gex, net_vanna, net_charm, clock, niveis, strikes = [] } = calc;
  if (!strikes.length || regime === 'SEM DADOS') return opiniaoSemDados(ativo, spot, fmtK);
  const cw = niveis?.call_wall;
  const pw = niveis?.put_wall;
  const flip = niveis?.gamma_flip;
  const above = strikes.filter((s) => s.k > spot).sort((a, b) => Math.abs(b.gex) - Math.abs(a.gex))[0] || cw;
  const below = strikes.filter((s) => s.k < spot).sort((a, b) => Math.abs(b.gex) - Math.abs(a.gex))[0] || pw;

  const isLong = regime === 'LONG Γ';
  const clockBuy = clock?.direcao === 'BUY';
  const clockSell = clock?.direcao === 'SELL';
  const futHora = clock?.fut_hora ?? clock?.es_hora; // v1648
  const esTxt = futHora ? ` (~${futHora.toLocaleString('pt-BR')} contratos ${clock?.futuro || 'ES'}/h)` : '';

  // 1. Manchete direta (veredito)
  let manchete = '';
  let vies = 'NEUTRO';
  if (above && above.dealer === 'LONG' && clockBuy) {
    manchete = `${ativo}: difícil fechar acima de ${fmtK(above.k)} — Charm puxa para cima, mas Long Γ absorve no alvo.`;
    vies = 'ALTA CONTROLADA (PIN)';
  } else if (above && above.dealer === 'SHORT' && clockSell) {
    manchete = `${ativo}: teto pesado em ${fmtK(above.k)} — Charm vende nos repiques (só estoura se romper com squeeze).`;
    vies = 'TETO / REJEIÇÃO';
  } else if (!isLong && below && below.dealer === 'SHORT') {
    manchete = `${ativo} em Short Γ: se perder ${fmtK(below.k)}, o piso vira teto e o hedge acelera a queda.`;
    vies = 'ALERTA DE ACELERAÇÃO';
  } else if (isLong && cw && pw) {
    manchete = `${ativo} travado em Long Γ entre ${fmtK(pw.k)} e ${fmtK(cw.k)} — mercado tende a oscilar contido na faixa.`;
    vies = 'FAIXA CONTROLADA';
  } else {
    manchete = `${ativo} em ${regime} (${fmtB(net_gex)}) com spot em ${fmtK(spot)}.`;
    vies = isLong ? 'LONG Γ' : 'SHORT Γ';
  }

  // 2. Pilares
  const fechamento = above
    ? (above.dealer === 'LONG'
        ? `O strike ${fmtK(above.k)} (${fmtB(above.gex)}) é um ímã Long Γ: conforme o preço encosta lá, os dealers vendem na subida para manter o hedge, travando o fechamento perto ou abaixo de ${fmtK(above.k)}.`
        : `O strike ${fmtK(above.k)} (${fmtB(above.gex)}) é uma tampa Short Γ: enquanto o preço fica abaixo, o relógio gera venda nos repiques. Só muda de figura se romper ${fmtK(above.k)} com volume (risco de squeeze).`)
    : `Sem parede dominante acima do spot atual (${fmtK(spot)}).`;

  const relogio = clockBuy
    ? `Fluxo do relógio (Charm) COMPRADOR (${fmtB(net_charm)}/d${esTxt}): só pelo passar das horas até o fechamento, os dealers precisam comprar futuros para ajustar o delta — criando pressão altista mecânica.`
    : clockSell
      ? `Fluxo do relógio (Charm) VENDEDOR (${fmtB(net_charm)}/d${esTxt}): conforme o tempo passa, os dealers desovam futuros nos repiques, pesando contra qualquer tentativa de alta.`
      : `Fluxo do relógio (Charm) próximo de neutro no momento — direção depende mais do fluxo direcional e da volatilidade.`;

  const vannaTxt = net_vanna > 0
    ? `Vanna líquido positivo (${fmtB(net_vanna)}): queda da volatilidade (IV/VIX) ajuda a puxar compra adicional de hedge.`
    : net_vanna < 0
      ? `Vanna líquido negativo (${fmtB(net_vanna)}): alta da volatilidade (IV/VIX) pressiona venda adicional dos dealers.`
      : `Vanna próximo de neutro.`;

  const invalidacao = below
    ? (below.dealer === 'SHORT'
        ? `Risco / Regra da Virada: o strike ${fmtK(below.k)} (${fmtB(below.gex)}) funciona como piso enquanto segura. Se o preço perder ${fmtK(below.k)} (ou se compradores de opções realizarem lucro antes do fechamento), o piso vira teto e o Short Γ acelera a queda.`
        : `Suporte em ${fmtK(below.k)} (${fmtB(below.gex)}, Long Γ) amortece recuos.${flip ? ` Fique atento ao Gamma Flip em ${fmtK(flip)}: abaixo dele o mercado entra em regime mais volátil.` : ''}`)
    : (flip ? `Gamma Flip em ${fmtK(flip)}: cruzar esse ponto muda o regime de volatilidade do pregão.` : 'Acompanhe mudança de volume/IV no strike mais próximo do spot.');

  const textoPost = [
    `$${ativo} · Leitura GEX / Vanna & Charm (Spot ${fmtK(spot)})`,
    ``,
    manchete,
    ``,
    `• Fechamento / Teto: ${fechamento}`,
    `• Fluxo do Relógio: ${relogio}`,
    `• Risco / Virada: ${invalidacao}`,
  ].join('\n');

  return {
    vies,
    manchete,
    faixa: pw && cw ? `${fmtK(pw.k)} – ${fmtK(cw.k)}` : null,
    pilares: {
      fechamento,
      relogio,
      vanna: vannaTxt,
      invalidacao,
    },
    texto_post: textoPost,
  };
}

/** v1636: opinião quando não há contrato com OI ou volume (não inventa regime com $0). */
export function opiniaoSemDados(ativo, spot, fmtK = (v) => String(v)) {
  const manchete = `${ativo}: sem contratos com Open Interest ou volume nesta janela, então não há regime para ler agora.`;
  const pilares = {
    fechamento: 'Sem paredes de gamma calculadas: falta Open Interest ou volume nos vencimentos desta janela.',
    relogio: 'Fluxo do relógio (Charm) não calculado sem contratos.',
    vanna: 'Vanna não calculado sem contratos.',
    invalidacao: 'Toque em Atualizar no próximo pregão ou escolha Todos (≤45d).',
  };
  return {
    vies: 'SEM DADOS',
    manchete,
    faixa: null,
    pilares,
    texto_post: [`$${ativo} · Leitura GEX / Vanna & Charm (Spot ${fmtK(spot)})`, '', manchete].join('\n'),
  };
}

async function buscarSpot(cfg, fetcher = fetch) {
  try {
    const r = await fetcher(SCAN_GLB, {
      method: 'POST',
      headers: H_TV,
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ symbols: { tickers: [cfg.tv], query: { types: [] } }, columns: ['close', 'change'] }),
    });
    if (r.ok) {
      const j = await r.json();
      const px = num(j?.data?.[0]?.d?.[0]);
      if (px > 0) return { spot: px, chg: num(j?.data?.[0]?.d?.[1]) };
    }
  } catch {}
  try {
    const r = await fetcher(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(cfg.yahoo)}?range=5d&interval=1d`, {
      headers: { 'User-Agent': H_TV['User-Agent'] },
      signal: AbortSignal.timeout(8000),
    });
    if (r.ok) {
      const j = await r.json();
      const meta = j?.chart?.result?.[0]?.meta;
      const px = num(meta?.regularMarketPrice) || num(meta?.previousClose);
      if (px > 0) return { spot: px, chg: null };
    }
  } catch {}
  return null;
}

/** v1636: o contrato ainda vale? Vence no fechamento de NY (21:00 UTC) do dia do vencimento. */
export function contratoVivo(c, agora = Date.now()) {
  const expMs = Date.parse(`${c?.venc}T21:00:00Z`);
  return Number.isFinite(expMs) && expMs > agora;
}

/** v1636: há algum contrato com Open Interest ou volume para pesar o cálculo? */
export function temPeso(contratos) {
  return Array.isArray(contratos) && contratos.some((c) => num(c.oi) > 0 || num(c.vol) > 0);
}

const DIAS_SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

/** v1636: pregão regular de NY (9h30 às 16h, seg a sex). Feriados não entram: sem volume, o Cboe cobre. */
export function sessaoEua(agora = Date.now()) {
  const partes = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short',
  }).formatToParts(new Date(agora)).map((p) => [p.type, p.value]));
  const dow = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(partes.weekday);
  const min = Number(partes.hour) * 60 + Number(partes.minute);
  const hoje = `${partes.year}-${partes.month}-${partes.day}`;
  const fimDeSemana = dow === 0 || dow === 6;
  const aberto = !fimDeSemana && min >= 570 && min < 960;
  // Último pregão completo: hoje depois das 16h; senão o dia útil anterior.
  const base = new Date(`${hoje}T12:00:00Z`);
  if (fimDeSemana || min < 960) {
    do { base.setUTCDate(base.getUTCDate() - 1); } while ([0, 6].includes(base.getUTCDay()));
  }
  const ultimo = base.toISOString().slice(0, 10);
  return {
    aberto,
    motivo: aberto ? null : fimDeSemana ? 'fim de semana' : 'fora do horário do pregão',
    hoje,
    ultimo_pregao: ultimo,
    ultimo_pregao_txt: `${DIAS_SEMANA[base.getUTCDay()]} ${ultimo.slice(8, 10)}/${ultimo.slice(5, 7)}`,
  };
}

const ddmm = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(String(iso || '')) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : String(iso || ''));

function dataNum(ms) {
  return Number(new Date(ms).toISOString().slice(0, 10).replace(/-/g, ''));
}

/** Decodifica símbolo OCC padrão (ex.: SPXW261218C07200000). */
export function parseOccOption(code) {
  const m = /^([A-Z0-9.]+?)(\d{2})(\d{2})(\d{2})([CP])(\d{8})$/.exec(String(code || '').trim());
  if (!m) return null;
  const [, root, yy, mm, dd, t, kRaw] = m;
  const k = Number(kRaw) / 1000;
  if (!(k > 0)) return null;
  return {
    root,
    venc: `20${yy}-${mm}-${dd}`,
    expNum: Number(`20${yy}${mm}${dd}`),
    t,
    k,
  };
}

async function buscarCadeiaTV(cfg, spot, dteModo, fetcher = fetch, agora = Date.now()) {
  const de = dataNum(agora - 864e5);
  const diasMax = dteModo === '0dte' ? 2 : dteModo === '0-1' ? 5 : dteModo === '1-5' ? 10 : 45;
  const ate = dataNum(agora + diasMax * 864e5);
  const minK = +(spot * (1 - cfg.faixaPct)).toFixed(2);
  const maxK = +(spot * (1 + cfg.faixaPct)).toFixed(2);
  const simbolos = Array.isArray(cfg.opts) && cfg.opts.length ? cfg.opts : [cfg.tv];

  let ultimoErro = null;
  let semPeso = null; // v1636: lista sem OI/volume fica de reserva; tenta o próximo símbolo (SPX tem dois)
  for (const simbolo of simbolos) {
    const body = {
      filter: [
        { left: 'type', operation: 'equal', right: 'option' },
        { left: 'strike', operation: 'in_range', right: [minK, maxK] },
        { left: 'expiration', operation: 'in_range', right: [de, ate] },
      ],
      index_filters: [{ name: 'underlying_symbol', values: [simbolo] }],
      columns: COLS_OPT,
      range: [0, 3000],
    };

    const r = await fetcher(SCAN_OPT, {
      method: 'POST',
      headers: H_TV,
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify(body),
    });
    if (!r.ok) {
      ultimoErro = new Error(`TradingView Options HTTP ${r.status}`);
      continue;
    }
    const j = await r.json();
    const out = [];
    for (const it of Array.isArray(j?.data) ? j.data : []) {
      const d = Array.isArray(it?.d) ? it.d : [];
      const k = num(d[0]);
      const venc = ymd(d[1]);
      const t = d[2] === 'call' ? 'C' : d[2] === 'put' ? 'P' : null;
      if (!(k > 0) || !venc || !t) continue;
      if (!contratoVivo({ venc }, agora)) continue; // v1636: vencimento que já expirou não entra
      out.push({
        k,
        venc,
        t,
        iv: num(d[3]),
        delta: num(d[4]),
        gamma: num(d[5]),
        bid: num(d[6]),
        ask: num(d[7]),
        teo: num(d[8]),
        vol: num(d[9]),
        oi: num(d[10]),
      });
    }
    if (out.length && temPeso(out)) return out;
    if (out.length && !semPeso) semPeso = out;
  }
  if (semPeso) return semPeso;
  if (ultimoErro) throw ultimoErro;
  return [];
}

async function buscarCadeiaCboe(cfg, spot, dteModo, fetcher = fetch, agora = Date.now()) {
  if (!cfg.cboe) return { contratos: [], spotCboe: null };
  const r = await fetcher(`${CBOE_OPT_BASE}/${encodeURIComponent(cfg.cboe)}.json`, {
    headers: { Accept: 'application/json', 'User-Agent': H_TV['User-Agent'] },
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw new Error(`Cboe Options HTTP ${r.status}`);
  const j = await r.json();
  const spotCboe = num(j?.data?.current_price);
  const spotRef = spot > 0 ? spot : spotCboe;
  if (!(spotRef > 0)) return { contratos: [], spotCboe };

  const de = dataNum(agora - 864e5);
  const diasMax = dteModo === '0dte' ? 2 : dteModo === '0-1' ? 5 : dteModo === '1-5' ? 10 : 45;
  const ate = dataNum(agora + diasMax * 864e5);
  const minK = spotRef * (1 - cfg.faixaPct);
  const maxK = spotRef * (1 + cfg.faixaPct);
  const roots = new Set(Array.isArray(cfg.cboeRoots) ? cfg.cboeRoots : []);

  const out = [];
  for (const o of Array.isArray(j?.data?.options) ? j.data.options : []) {
    const occ = parseOccOption(o?.option);
    if (!occ) continue;
    if (roots.size && !roots.has(occ.root)) continue;
    if (occ.k < minK || occ.k > maxK) continue;
    if (occ.expNum < de || occ.expNum > ate) continue;
    if (!contratoVivo(occ, agora)) continue; // v1636
    out.push({
      k: occ.k,
      venc: occ.venc,
      t: occ.t,
      iv: num(o.iv),
      delta: num(o.delta),
      gamma: num(o.gamma),
      bid: num(o.bid),
      ask: num(o.ask),
      teo: num(o.theo),
      vol: num(o.volume),
      oi: num(o.open_interest),
    });
  }
  return { contratos: out, spotCboe };
}

async function obterCadeiaComFallback(cfg, spot, dteModo, fetcher, agora) {
  const FONTE_TV = 'TradingView · OPRA (atraso 15 min) + Black-Scholes';
  const FONTE_CBOE = 'Cboe Delayed Quotes (atraso 15 min) + Black-Scholes';
  let errTv = null;
  let tv = [];
  try {
    tv = await buscarCadeiaTV(cfg, spot, dteModo, fetcher, agora);
    // v1636: no fim de semana o volume do dia zera e o TradingView não traz OI.
    // Só fica com o TradingView se houver peso; senão tenta o Cboe (OI e volume da última sessão).
    if (tv.length && temPeso(tv)) return { contratos: tv, fonte: FONTE_TV, spotCboe: null };
  } catch (e) {
    errTv = e;
  }

  let errCboe = null;
  let cb = { contratos: [], spotCboe: null };
  try {
    cb = await buscarCadeiaCboe(cfg, spot, dteModo, fetcher, agora);
    if (cb.contratos.length && temPeso(cb.contratos)) {
      return { contratos: cb.contratos, fonte: FONTE_CBOE, spotCboe: cb.spotCboe };
    }
  } catch (e) {
    errCboe = e;
  }

  if (tv.length) return { contratos: tv, fonte: FONTE_TV, spotCboe: cb.spotCboe };
  if (cb.contratos.length) return { contratos: cb.contratos, fonte: FONTE_CBOE, spotCboe: cb.spotCboe };
  if (errTv && errCboe) {
    throw new Error(`${errTv.message} / ${errCboe.message}`);
  }
  return { contratos: [], fonte: FONTE_TV, spotCboe: cb.spotCboe };
}

function quandoTxt(iso) {
  const ms = Date.parse(iso || '');
  if (!Number.isFinite(ms)) return 'data desconhecida';
  return new Date(ms).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

/** v1636: frase para a tela quando NY está fechado ou a janela pedida foi trocada. */
export function montarAviso(pregao, dtePedido, dteUsado, vencUsados, temStrikes) {
  const fechado = !!(pregao && !pregao.aberto);
  const trocou = !!(dteUsado && dtePedido && dteUsado !== dtePedido);
  if (!fechado && !trocou && temStrikes) return null;
  const venc = (vencUsados || []).map(ddmm);
  const pl = venc.length > 1;
  const frases = [];
  if (fechado && temStrikes) {
    frases.push(`FECHADO · sem pregão em NY agora (${pregao.motivo}). Usando Open Interest e volume do último pregão (${pregao.ultimo_pregao_txt})${venc.length ? ` e ${pl ? 'os próximos vencimentos' : 'o próximo vencimento'} ${venc.join(' e ')}` : ''}.`);
  } else if (fechado) {
    frases.push(`FECHADO · sem pregão em NY agora (${pregao.motivo}) e sem contratos com Open Interest ou volume nesta janela.`);
  } else if (!temStrikes) {
    frases.push('Sem contratos com Open Interest ou volume nesta janela.');
  }
  if (trocou && temStrikes) frases.push(`Sem contratos na janela escolhida: mostrando Todos (≤45d)${!fechado && venc.length ? `, a partir de ${venc[0]}` : ''}.`);
  return frases.join(' ');
}

export async function rotaGexVannaCharmV1618(req, env, responderJson, fetcher = fetch) {
  const url = new URL(req.url);
  const ativo = String(url.searchParams.get('ativo') || 'SPX').toUpperCase();
  const dte = String(url.searchParams.get('dte') || '0-1').toLowerCase();
  const cfg = ATIVOS_GEX[ativo];
  if (!cfg) {
    return responderJson({ ok: false, erro: 'Ativo não suportado. Use SPX, SPY, QQQ ou EWZ.' }, req, env, 400);
  }
  const dteValido = ['0dte', '0-1', '1-5', 'all'].includes(dte) ? dte : '0-1';
  const cache = globalThis.caches?.default;
  const ck = new Request(`${url.origin}/v1/gex-flow?ativo=${ativo}&dte=${dteValido}&v=1648`);
  if (cache) {
    const hit = await cache.match(ck);
    if (hit) return responderJson(await hit.json(), req, env, 200, 'public, max-age=60');
  }

  try {
    const agora = Date.now();
    let sp = await buscarSpot(cfg, fetcher);
    let spot = sp?.spot || 0;
    let res = await obterCadeiaComFallback(cfg, spot, dteValido, fetcher, agora);
    if (!(spot > 0) && res.spotCboe > 0) spot = res.spotCboe;
    if (!(spot > 0)) {
      return responderJson({ ok: false, erro: `Cotação spot de ${ativo} indisponível agora.` }, req, env, 503);
    }

    let contratos = res.contratos;
    let fonte = res.fonte;
    let dteUsado = dteValido;
    // v1636: também amplia quando há contratos mas nenhum tem OI ou volume (fim de semana)
    if (!temPeso(contratos) && dteValido !== 'all') {
      const resAll = await obterCadeiaComFallback(cfg, spot, 'all', fetcher, agora);
      if (resAll.contratos.length && (temPeso(resAll.contratos) || !contratos.length)) {
        contratos = resAll.contratos;
        fonte = resAll.fonte;
        dteUsado = 'all';
      }
    }

    // v1636: vencimentos já expirados ficam de fora (no sábado o de sexta ainda vinha)
    contratos = contratos.filter((c) => contratoVivo(c, agora));
    // Foca nos vencimentos que têm OI ou volume; sem nenhum, mostra a lista toda
    const comPeso = contratos.filter((c) => num(c.oi) > 0 || num(c.vol) > 0);
    const vencimentos = [...new Set((comPeso.length ? comPeso : contratos).map((c) => c.venc))].sort();
    // Se o usuário pediu 0dte ou 0-1, foca nos 1-2 vencimentos mais próximos disponíveis
    let filtrados = contratos;
    if (dteValido === '0dte' && vencimentos.length) {
      filtrados = contratos.filter((c) => c.venc === vencimentos[0]);
    } else if (dteValido === '0-1' && vencimentos.length > 2) {
      const top2 = new Set(vencimentos.slice(0, 2));
      filtrados = contratos.filter((c) => top2.has(c.venc));
    }
    const vencUsados = [...new Set(filtrados.map((c) => c.venc))].sort();

    const calc = calcularGexVannaCharm(filtrados, spot, {
      agora,
      ativo,
      mult: cfg.mult,
      esDiv: cfg.esDiv,
      futuro: cfg.futuro,
      faixaPct: cfg.faixaPct,
    });

    const pregao = sessaoEua(agora);
    const body = {
      ok: true,
      gerado: new Date(agora).toISOString(),
      fonte,
      nome: cfg.nome,
      chg: sp?.chg ?? null,
      dte_pedido: dteValido,
      dte_usado: dteUsado,
      vencimentos: vencimentos.slice(0, 8),
      pregao,
      aviso: montarAviso(pregao, dteValido, dteUsado, vencUsados, calc.strikes.length > 0),
      ...calc,
    };

    // v1636: último resultado bom fica guardado no cache do Worker por 5 dias.
    const ckUltimo = new Request(`${url.origin}/v1/gex-flow?ativo=${ativo}&dte=${dteValido}&ultimo=1648`);
    if (cache && calc.strikes.length) {
      await cache.put(ck, new Response(JSON.stringify(body), {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=60' },
      }));
      await cache.put(ckUltimo, new Response(JSON.stringify(body), {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=432000' },
      })).catch(() => {});
    } else if (cache && !calc.strikes.length) {
      const velho = await cache.match(ckUltimo).catch(() => null);
      const salvo = velho ? await velho.json().catch(() => null) : null;
      if (salvo?.strikes?.length) {
        salvo.ultimo_salvo = true;
        salvo.aviso = `FECHADO · sem contratos com Open Interest ou volume agora. Mostrando a última leitura salva (${quandoTxt(salvo.gerado)}).`;
        return responderJson(salvo, req, env, 200, 'public, max-age=60');
      }
    }
    return responderJson(body, req, env, 200, 'public, max-age=60');
  } catch (err) {
    return responderJson({ ok: false, erro: String(err?.message || err) }, req, env, 502, 'no-store');
  }
}
