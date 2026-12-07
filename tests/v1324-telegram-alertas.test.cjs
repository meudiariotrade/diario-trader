const test = require('node:test');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

const modUrl = (rel) => pathToFileURL(path.resolve(__dirname, '..', rel)).href;

test('v1324: Plantão Urgente filtra nota >= 85 nos últimos 45 min e formata sem vazar HTML', async () => {
  const m = await import(modUrl('cloudflare/diario-noticias/telegram-alertas-v1324.mjs'));
  const agora = Date.parse('2026-12-07T14:00:00Z');
  const mesa = {
    itens: [
      { id: 'n1', nota: 91, ultima: '2026-12-07T13:50:00Z', ia: { titulo_pt: 'Copom surpreende com comunicado duro' }, fonte: 'Valor' },
      { id: 'n2', nota: 70, ultima: '2026-12-07T13:55:00Z', titulo: 'Notícia comum' },
      { id: 'n3', nota: 95, ultima: '2026-12-07T12:00:00Z', titulo: 'Notícia antiga demais' },
    ],
  };
  const achados = m.detectarPlantoes(mesa, agora);
  assert.equal(achados.length, 1);
  assert.equal(achados[0].id, 'n1');
  const html = m.formatarPlantao(achados[0]);
  assert.match(html, /Plantão de Mercado/);
  assert.match(html, /Nota 91/);
});

test('v1324: Pré-Dado Macro detecta eventos BR/US entre 8 e 20 min antes', async () => {
  const m = await import(modUrl('cloudflare/diario-noticias/telegram-alertas-v1324.mjs'));
  const agora = Date.parse('2026-12-07T12:15:00Z');
  const agenda = {
    eventos: [
      { id: 'cpi', p: 'US', t: 'CPI (Inflação EUA)', em: '2026-12-07T12:30:00Z', imp: 1, proj: '0,3%', ant: '0,2%' },
      { id: 'longe', p: 'US', t: 'Payroll', em: '2026-12-07T14:30:00Z', imp: 1 },
      { id: 'jp', p: 'JP', t: 'PIB Japão', em: '2026-12-07T12:28:00Z', imp: 1 },
    ],
  };
  const evs = m.detectarPreDados(agenda, agora);
  assert.equal(evs.length, 1);
  assert.equal(evs[0].id, 'cpi');
  const html = m.formatarPreDado(evs[0]);
  assert.match(html, /Alerta Pré-Dado/);
  assert.match(html, /0,3%/);
});

test('v1324: Volatilidade Intraday e CVM filtram corretamente', async () => {
  const m = await import(modUrl('cloudflare/diario-noticias/telegram-alertas-v1324.mjs'));
  const agora = Date.parse('2026-12-07T15:00:00Z');
  const mercado = {
    mercados: {
      grupos: [{
        itens: [
          { s: 'FX_IDC:USDBRL', px: 5.95, d1: 1.85, horarioPreco: '2026-12-07T14:58:00Z' },
          { s: 'AMEX:EWZ', px: 28.4, d1: -0.5, horarioPreco: '2026-12-07T14:58:00Z' },
          { s: 'BINANCE:BTCUSDT', px: 95000, d1: -5.2, horarioPreco: '2026-12-07T14:58:00Z' },
        ],
      }],
    },
  };
  const vols = m.detectarVolatilidade(mercado, agora);
  assert.equal(vols.length, 2);
  assert.match(m.formatarVolatilidade(vols[0]), /Dólar/);

  const cvm = {
    docs: [
      { protocolo: '12345', empresa: 'PETROBRAS', raizes: ['PETR'], categoria: 'Fato Relevante', assunto: 'Pagamento de dividendos extraordinários', entrega: '2026-12-07T14:30:00-03:00' },
      { protocolo: '99999', empresa: 'TESTE', raizes: ['TEST'], categoria: 'Comunicado ao Mercado', assunto: 'Alteração de endereço', entrega: '2026-12-07T14:30:00-03:00' },
    ],
  };
  const docs = m.detectarCvmDocs(cvm, agora);
  assert.equal(docs.length, 1);
  assert.match(m.formatarCvmDoc(docs[0]), /PETR/);
});

test('v1324: Novos tipos determinísticos em telegram-v1263.mjs (boletim_carteira, proximidade, fechamento_daytrade)', async () => {
  const tg = await import(modUrl('cloudflare/diario-noticias/telegram-v1263.mjs'));
  const b = await tg.montarNotaTelegram({}, 'boletim_carteira', {
    periodo: 'Fechamento 07/12/2026',
    br: { n: 12, retPct: 4.25, top: 'PETR4 (+8,1%)' },
    us: { n: 10, retPct: 2.10, top: 'NVDA (+5,4%)' },
    swings: [{ ticker: 'VALE3', market: 'BR', preco: '62,50', retPct: 3.1, distAlvo: 1.1, distStop: 4.5 }],
    opcoesAtivas: 2,
  });
  assert.match(b, /Boletim da Mesa Quant/);
  assert.match(b, /VALE3/);

  const px = await tg.montarNotaTelegram({}, 'proximidade', {
    ticker: 'PETR4', market: 'BR', lado: 'alvo', precoAtual: '39,80', nivel: '40,00', distPct: '0.5', entrada: '37,00', retPct: 7.57,
  });
  assert.match(px, /Próximo do Alvo/);

  const dt = await tg.montarNotaTelegram({}, 'fechamento_daytrade', {
    diaBr: '07/12/2026', n: 4, wins: 3, losses: 1, wr: '75%', plTxt: '+R$ 650,00', stopOk: true, ativos: 'WIN (4x +R$ 650,00)',
  });
  assert.match(dt, /Fechamento Day Trade/);
  assert.match(dt, /650,00/);
});

test('v1347: Pré-Dado inclui histórico Da última vez que e Resumo Semanal da Máquina do Tempo', async () => {
  const m = await import(modUrl('cloudflare/diario-noticias/telegram-alertas-v1324.mjs'));
  const ext = {
    indices: [{ id: 'brasil', titulo: 'Estresse Brasil', valor: 64.2, percentil: 88, status: { rot: 'ESTRESSE' } }],
    maquina: {
      ultimaVez: [{ id: 'cpi-alta', titulo: 'CPI acima do esperado', linhas: [{ ativo: 'Ibovespa (proxy WIN)', s1: -1.4 }, { ativo: 'Dólar (proxy WDO)', s1: 1.8 }, { ativo: 'S&P 500', s1: -2.1 }] }],
      hojeVsPassado: [{ d: '2022-10-14', sim: 87, depois: { ibov: { s4: 5.4 }, spx: { s4: 3.1 }, brl: { s4: -2.2 } } }],
    },
  };
  const pre = m.formatarPreDado({ pais: '🇺🇸 EUA', titulo: 'CPI (Inflação EUA)', hora: '10:30', faltam: 15, proj: '0,3%', ant: '0,2%' }, ext);
  assert.match(pre, /Da última vez \(CPI acima do esperado\)/);
  assert.match(pre, /S&amp;P 500 −2,1%/);

  const sem = m.formatarResumoSemanalMaquinaTempo(ext, '06/12');
  assert.match(sem, /Máquina do Tempo · Panorama da Semana/);
  assert.match(sem, /2022-10-14.*87%/);
});

