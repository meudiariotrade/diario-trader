const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const raiz = path.join(__dirname, '..');
const carregar = () => import(path.join(raiz, 'cloudflare/diario-screeners/research-motores-v1292.mjs'));
const carregarTg = () => import(path.join(raiz, 'cloudflare/diario-noticias/telegram-v1263.mjs'));

const ctxDefensivo = {
  evento: 'entrada', hoje: '2026-12-07',
  regime: { codigo: 'defensivo', rotulo: 'Defensivo (Proteção)', pctAcimaMM200: 31 },
  carteiras_ativas: { mensal: ['UGPA3', 'VTRU3', 'PETR4'], us: [], fiis: [], etfs: [], swing: [], opcoes: [] }
};
const travaTeorica = {
  categoria: 'opcoes', ticker: 'UGPA3', estrutura: 'Trava de Alta (Call)', direcao: 'alta', fonte: 'Estimativa (conecte Profit)',
  spotEntrada: 20, strikeCompra: 20, strikeVenda: 21.5, largura: 1.5, debito: 0.57, riscoMax: 0.57, ganhoMax: 0.93,
  breakeven: 20.57, payoff: 1.63, vencimento: '2026-12-18', saude5: 4.4, mm200: 6.1,
  stop: 19, alvo1: 22, alvo2: 23, parcial: 50, rr: 2
};

test('v1292: as 6 sub-abas caem em 4 motores isolados', async () => {
  const M = await carregar();
  assert.deepEqual(['mensal', 'us', 'fiis', 'etfs', 'tec', 'opcoes'].map(M.motorDaSubAba),
    ['fundamentalista', 'fundamentalista', 'renda_macro', 'renda_macro', 'tecnico', 'derivativos']);
  assert.equal(M.motorDaCategoria('opcoes'), 'derivativos');
  assert.equal(M.motorDaCategoria('swing'), 'tecnico');
  for (const m of M.MOTORES) assert.equal(M.SCHEMAS[m].additionalProperties, false, m + ' precisa ser fechado');
});

test('v1292: derivativos nunca levam stop, alvo_1, alvo_2 ou parcial e trazem distâncias + DTE', async () => {
  const M = await carregar();
  const p = M.montarPayloadMotor('derivativos', travaTeorica, { ...ctxDefensivo, carteira_origem: 'opcoes' });
  for (const k of ['stop', 'alvo_1', 'alvo_2', 'parcial', 'alvo1', 'alvo2', 'rr']) assert.ok(!(k in p), k + ' vazou para o JSON de opções');
  assert.equal(p.spot, 20);
  assert.equal(p.strike_comprado, 20);
  assert.equal(p.breakeven_dist_pct, 2.85);
  assert.equal(p.strike_vendido_dist_pct, 7.5);
  assert.equal(p.debito_risco_maximo, 0.57);
  assert.equal(p.dte_dias_uteis, 9); // 08/12 a 18/12/2026, seg–sex
  assert.ok(M.validarSchema(M.SCHEMAS.derivativos, p).ok);
  assert.equal(M.validarSchema(M.SCHEMAS.derivativos, { ...p, stop: 19 }).ok, false, 'schema precisa recusar stop');
  const sis = M.montarSystemPrompt('derivativos', p, 'telegram');
  assert.match(sis, /PROIBIDO usar as palavras ou conceitos stop/);
  assert.match(sis, /Dias Úteis até o vencimento/);
});

test('v1292: prêmio teórico (payoff 1,63×) × grade real do Profit', async () => {
  const M = await carregar();
  assert.equal(M.origemPremio(travaTeorica), 'teorico_modelo');
  assert.equal(M.origemPremio({ ...travaTeorica, fonte: 'Profit ao vivo', codCompra: 'UGPAL200', codVenda: 'UGPAL215', payoff: 1.9 }), 'profit_ao_vivo');
  assert.equal(M.origemPremio({ ...travaTeorica, fonte: 'Profit · fechamento', codCompra: 'UGPAL200', codVenda: 'UGPAL215', payoff: 1.9 }), 'profit_fechamento');
  const p = M.montarPayloadMotor('derivativos', travaTeorica, ctxDefensivo);
  assert.equal(p.aviso_premio, 'Prêmio estimado por modelo; validar spread Bid/Ask na Grade do Profit antes da execução.');
  assert.ok(M.montarSystemPrompt('derivativos', p).includes(M.AVISO_PREMIO_TEORICO));
  const vivo = M.montarPayloadMotor('derivativos', { ...travaTeorica, fonte: 'Profit ao vivo', codCompra: 'UGPAL200', codVenda: 'UGPAL215', payoff: 1.9 }, ctxDefensivo);
  assert.equal(vivo.aviso_premio, undefined);
  const html = M.garantirAvisosMotor('derivativos', 'Leitura.\n\n<i>Ambiente simulado · Acompanhamento Quant · Diário de Trader</i>', p, 'telegram');
  assert.ok(html.indexOf('Bid/Ask') < html.indexOf('<i>Ambiente simulado'), 'aviso entra antes do rodapé');
});

test('v1292: técnico sem campos de opções, com barreira, volume < 1,0 e stop por fundo + ATR', async () => {
  const M = await carregar();
  const sw = {
    categoria: 'swing', ticker: 'VTRU3', market: 'BR', entrada: 10, gatilho: 10, stop: 9.4, alvo1: 11, alvo2: 11.4, rr: 2.3,
    saude5: 3.9, mm200: 4, strikeCompra: 10, payoff: 2, breakeven: 10.4, codCompra: 'X',
    setup: { tipo: 'pullback', fundoCorrecao: 9.6, atr14: 0.2, barrasCorrecao: 3, retracaoPct: 40, topo: 11 },
    tecnico: { res20: 10.5, sup20: 9.5, volRel: 0.8 }
  };
  const p = M.montarPayloadMotor('tecnico', sw, { ...ctxDefensivo, carteira_origem: 'swing' });
  for (const k of ['strikeCompra', 'strike_comprado', 'payoff', 'breakeven', 'codCompra', 'debito']) assert.ok(!(k in p), k + ' vazou para o Swing');
  assert.equal(p.barreira_intermediaria.existe, true);
  assert.equal(p.barreira_intermediaria.nivel, 10.5);
  assert.match(p.alerta_volume, /0,80× .*abaixo de 1,0/);
  assert.match(p.justificativa_stop, /abaixo do fundo anterior em 9,60 com folga de 1,00× ATR/);
  const semBarreira = M.montarPayloadMotor('tecnico', { ...sw, tecnico: { res20: 11, volRel: 1.4 } }, ctxDefensivo);
  assert.equal(semBarreira.barreira_intermediaria.existe, false, 'resistência no próprio Alvo 1 não é barreira intermediária');
  assert.equal(semBarreira.alerta_volume, undefined);
  assert.equal(M.validarTextoMotor('tecnico', 'Montar uma trava de alta').ok, false);
});

test('v1292: exceção ao regime defensivo é justificada e reduz a mão', async () => {
  const M = await carregar();
  const ok = M.excecaoRegime({ regime: ctxDefensivo.regime, motor: 'derivativos', direcao: 'alta', saude5: 4.4, mm200DistPct: 6.1 });
  assert.equal(ok.criterios_atendidos, true);
  assert.equal(ok.mao_sugerida_pct_do_risco_padrao, 50);
  assert.equal(ok.justificativa, 'Entrada autorizada contra o regime defensivo devido à Saúde Fundamentalista 4,4/5 (≥ 4,2) e tendência primária acima da MM200 (+6,1%). Mão reduzida: 50% do risco padrão.');
  const fraca = M.excecaoRegime({ regime: ctxDefensivo.regime, motor: 'tecnico', direcao: 'buy', saude5: 3.9, mm200DistPct: -2 });
  assert.equal(fraca.criterios_atendidos, false);
  assert.equal(fraca.mao_sugerida_pct_do_risco_padrao, 25);
  assert.equal(M.excecaoRegime({ regime: ctxDefensivo.regime, motor: 'derivativos', direcao: 'baixa', saude5: 2 }), null, 'Trava de Baixa no regime defensivo não é exceção');
  assert.equal(M.excecaoRegime({ regime: { codigo: 'neutro' }, motor: 'tecnico', direcao: 'buy', saude5: 2 }), null);
  const p = M.montarPayloadMotor('derivativos', travaTeorica, ctxDefensivo);
  assert.match(M.montarSystemPrompt('derivativos', p), /MÓDULO EXCEÇÃO DE REGIME/);
});

test('v1292: exposição cruzada sinaliza o mesmo papel em outra carteira', async () => {
  const M = await carregar();
  const e = M.exposicaoCruzada('UGPA3', ctxDefensivo.carteiras_ativas, 'swing');
  assert.equal(e.ativo_em_outra_carteira, true);
  assert.match(e.alerta, /UGPA3 já está ativo em Carteira Mensal BR/);
  const raizIgual = M.exposicaoCruzada('PETR3', ctxDefensivo.carteiras_ativas, 'opcoes');
  assert.equal(raizIgual.ocorrencias[0].ticker, 'PETR4');
  assert.equal(raizIgual.ocorrencias[0].mesmo_codigo, false);
  assert.equal(M.exposicaoCruzada('UGPA3', { swing: ['UGPA3'] }, 'swing').ativo_em_outra_carteira, false, 'a própria carteira não conta');
  const p = M.montarPayloadMotor('derivativos', travaTeorica, { ...ctxDefensivo, carteira_origem: 'opcoes' });
  assert.equal(p.exposicao_cruzada.ativo_em_outra_carteira, true);
  assert.ok(M.tickersPermitidos(p).has('UGPA3'));
});

test('v1292: fundamentalista destaca ROIC < Ke; renda/macro explica o papel no regime', async () => {
  const M = await carregar();
  const f = M.montarPayloadMotor('fundamentalista', { ticker: 'ABCD3', preco: 10, justo: 12, roic: 9, ke: 13, roe: 15, fcf: 5, saude5: 3.1 }, ctxDefensivo);
  assert.equal(f.desconto_valor_justo_pct, 16.7);
  assert.equal(f.spread_roic_ke_pp, -4);
  assert.match(f.alertas_qualidade[0], /ROIC de 9,0% abaixo do custo de capital \(Ke 13,0%\)/);
  const banco = M.montarPayloadMotor('fundamentalista', { ticker: 'BBAS3', preco: 25, roe: 11, roic: 2, ke: 13, banco: true }, ctxDefensivo);
  assert.match(banco.alertas_qualidade[0], /ROE de 11,0%/);
  const fii = M.montarPayloadMotor('renda_macro', { ticker: 'KNCR11', classe: 'FII', tipo: 'Papel', segmento: 'Recebíveis', pvp: 0.98, dy: 12, ntnb: 7.1, preco: 100 }, ctxDefensivo);
  assert.equal(fii.spread_ntnb_pp, 4.9);
  assert.match(fii.spread_ntnb_natureza, /não é comparação real × real/);
  assert.match(fii.aderencia_regime, /regime defensivo/);
  const etf = M.montarPayloadMotor('renda_macro', { ticker: 'GOLD11', classe: 'ETF', pesoPct: 25 }, ctxDefensivo);
  assert.equal(etf.aderencia_regime, 'proteção no regime defensivo');
  for (const m of ['fundamentalista', 'renda_macro']) assert.match(M.montarSystemPrompt(m, {}), /não fala de stop, alvo/);
});

test('v1292: nota do Telegram usa o motor, recusa stop em opções e cai no texto determinístico com avisos', async () => {
  const T = await carregarTg();
  const payload = { ...travaTeorica, motorCtx: { ...ctxDefensivo, carteira_origem: 'opcoes' } };
  const semIA = await T.montarNotaTelegram({}, 'entrada', payload);
  assert.match(semIA, /Prêmio estimado por modelo; validar spread Bid\/Ask na Grade do Profit/);
  assert.match(semIA, /Entrada autorizada contra o regime defensivo/);
  assert.match(semIA, /Concentração de risco: UGPA3/);
  assert.doesNotMatch(semIA, /\bstop\b|Alvo 1|parcial/i);
  const iaRuim = { AI: { run: async () => ({ response: '<b>UGPA3</b> trava de alta com stop em 19 e alvo em 22. '.repeat(4) }) } };
  const caiu = await T.montarNotaTelegram(iaRuim, 'entrada', payload);
  assert.doesNotMatch(caiu, /stop em 19/, 'texto com stop precisa ser descartado');
  let sistemaUsado = '';
  const iaBoa = { AI: { run: async (_m, o) => { sistemaUsado = o.messages[0].content; return { response: '<b>UGPA3 · Trava de Alta</b> Spot 20,00; breakeven 20,57 (+2,85%); strike vendido 21,50 (+7,5%); débito 0,57 é o risco máximo; 9 dias úteis.' }; } } };
  const boa = await T.montarNotaTelegram(iaBoa, 'entrada', payload);
  assert.match(sistemaUsado, /MÓDULO DERIVATIVOS/);
  assert.doesNotMatch(sistemaUsado, /MÓDULO TÉCNICO/);
  assert.match(boa, /Avisos obrigatórios/);
  const saida = await T.montarNotaTelegram({}, 'saida', { ...travaTeorica, retornoPct: -100, motivo: 'vencimento', motorCtx: ctxDefensivo });
  assert.doesNotMatch(saida, /\bstop\b/i, 'autópsia de trava não fala de stop');
});

test('v1292: app envia contexto global e dados do card; Áurea roteia pelo motor', () => {
  const rtq = fs.readFileSync(path.join(raiz, 'src/analysis/research-teses-quant.js'), 'utf8');
  assert.match(rtq, /pEnriq\.motorCtx=contextoMotor\(/);
  assert.match(rtq, /function carteirasAtivasMotor\(\)/);
  assert.match(rtq, /dadosMotorCard\(tk,tipo,lsGet\(K\.SUB,'geral'\)\)/);
  assert.match(rtq, /saude5:a\.saude5,mm200:a\.mm200,/, 'trava guarda saúde e MM200 para a exceção de regime');
  const et = fs.readFileSync(path.join(raiz, 'src/intelligence/etapa1.js'), 'utf8');
  assert.match(et, /DiarioConselhoIA = function \(edicao, titulo, prompt, charts, motor\)/);
  assert.match(et, /motor:motor\.motor,dados:motor\.dados/);
  const au = fs.readFileSync(path.join(raiz, 'cloudflare/diario-screeners/aurea-resumao-v904.mjs'), 'utf8');
  assert.match(au, /prepararMotor\(\{motor:body\.motor/);
  assert.match(au, /garantirAvisosMotor\(prep\.motor/);
  const wf = fs.readFileSync(path.join(raiz, '.github/workflows/cloudflare-noticias.yml'), 'utf8');
  assert.match(wf, /research-motores-v1292\.mjs/, 'Worker do Telegram precisa republicar quando o motor mudar');
});

test('v1292: pullback de venda (v1291) inverte barreira e stop', async () => {
  const M = await carregar();
  const v = {
    categoria: 'swing', dir: 'sell', ticker: 'MGLU3', market: 'BR', entrada: 10, gatilho: 10, stop: 10.6, alvo1: 9, alvo2: 8.6, rr: 2.3, mm200: -8,
    setup: { tipo: 'pullback', dir: 'sell', fundoCorrecao: 10.4, atr14: 0.2, barrasCorrecao: 2, retracaoPct: 45, topo: 9 },
    tecnico: { res20: 10.8, sup20: 9.5, volRel: 1.2 }
  };
  const p = M.montarPayloadMotor('tecnico', v, ctxDefensivo);
  assert.equal(p.direcao, 'venda');
  assert.equal(p.barreira_intermediaria.nivel, 9.5);
  assert.match(p.barreira_intermediaria.alerta, /^Barreira intermediária: suporte em 9,50/);
  assert.match(p.justificativa_stop, /acima do topo do repique em 10,40 com folga de 1,00× ATR/);
  assert.equal(p.excecao_regime, undefined, 'venda no regime defensivo não é exceção');
});

test('v1293: DTE desconta feriados móveis da B3 e 24/12 e 31/12', async () => {
  const M = await carregar();
  const iso = d => new Date(d).toISOString().slice(0, 10);
  assert.deepEqual([...M.feriadosMoveisB3(2027)].map(iso), ['2027-02-08', '2027-02-09', '2027-03-26', '2027-05-27']);
  assert.deepEqual([...M.feriadosMoveisB3(2026)].map(iso), ['2026-02-16', '2026-02-17', '2026-04-03', '2026-06-04']);
  assert.equal(M.diasUteisAte('2027-02-12', '2027-02-05'), 3, 'Carnaval não conta');
  assert.equal(M.diasUteisAte('2027-01-04', '2026-12-23'), 4, '24/12, 25/12, 31/12 e 01/01 não contam');
});

test('v1293: pivôs do gráfico entram na barreira intermediária', async () => {
  const M = await carregar();
  const p = M.montarPayloadMotor('tecnico', {
    ticker: 'VTRU3', entrada: 10, stop: 9.4, alvo1: 11, alvo2: 11.4,
    tecnico: { res20: 11, volRel: 1.3, resistencias: [10.35, 10.8, 12] }
  }, { evento: 'entrada' });
  assert.equal(p.barreira_intermediaria.nivel, 10.35, 'pega a resistência mais próxima entre entrada e Alvo 1');
});

test('v1293: rebalanceamento no Telegram traz alertas de qualidade sem IA', async () => {
  const T = await carregarTg();
  const html = await T.montarNotaTelegram({}, 'rebalanceamento', {
    carteira: 'Carteira Mensal Quant BR (Top 12)', mesRef: '2026-12',
    entradas: [{ ticker: 'ABCD3', saude5: 3.4, preco: 10, justo: 12, roic: 9, ke: 13, fcf: 4, motivo: 'Selecionada.' }], saidas: []
  });
  assert.match(html, /⚠ Ponto de atenção: ROIC de 9,0% abaixo do custo de capital \(Ke 13,0%\)/);
});

test('v1293: cards de Swing e Opções mostram os mesmos avisos; Áurea do Swing lê o gráfico', () => {
  const rtq = fs.readFileSync(path.join(raiz, 'src/analysis/research-teses-quant.js'), 'utf8');
  const motor = fs.readFileSync(path.join(raiz, 'cloudflare/diario-screeners/research-motores-v1292.mjs'), 'utf8');
  assert.match(rtq, /const SAUDE_MIN_EXCECAO=4\.2;/);
  assert.match(motor, /export const SAUDE_MIN_EXCECAO = 4\.2;/, 'card e motor usam o mesmo corte');
  assert.match(rtq, /avisosMesaHtml\(avisosMesaCard\(o,'opcoes',ctxAvOp\)\)/);
  assert.match(rtq, /avisosMesaCard\(\{\.\.\.t,saude5:t\.saude5,mm200:t\.mm200\},'swing',ctxAvSw\)/);
  assert.match(rtq, /resistencias,suportes(,esticamento,obv)?\}\}/);
  assert.match(rtq, /mc\.motor==='tecnico'&&!el\.disabled/);
  assert.match(rtq, /roe:p\.roe,roic:p\.roic,fcf:p\.fcf,ke:p\.ke/);
});

test('v1295: regime defensivo sem Saúde/MM200 (setup dupla) não derruba o motor', async () => {
  const M = await carregar();
  const ctx = { regime: { codigo: 'defensivo', rotulo: 'Defensivo (Proteção)' }, evento: 'entrada' };
  const p = M.prepararMotor({ motor: 'tecnico', bruto: { ticker: 'ABEV3', dir: 'buy', entrada: 15.79, stop: 14.68, alvo1: 17.68 }, ctx });
  const ex = p.payload.excecao_regime;
  assert.equal(ex.criterios_atendidos, false);
  assert.equal('saude5' in ex.criterios, false, 'dado ausente sai do JSON em vez de ir como null');
  assert.match(ex.justificativa, /sem dado/);
  for (const m of M.MOTORES) for (const ev of ['entrada', 'observacao', 'saida'])
    assert.doesNotThrow(() => M.prepararMotor({ motor: m, bruto: { ticker: 'PETR4', direcao: 'alta' }, ctx: { ...ctx, evento: ev } }), m + '/' + ev);
});
