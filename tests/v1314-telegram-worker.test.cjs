'use strict';
// v1314 — Telegram montado pelo Worker (sem Supabase): Bom Dia, Fechamento e Revista do Fim de Semana.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const mod = () => import('../cloudflare/diario-noticias/telegram-worker-v1314.mjs');
const ms = (iso) => Date.parse(iso);
const D = {
  mercado: { mercados: { grupos: [{ g: 'x', itens: [
    { s: 'CME_MINI:ES1!', px: 7305, d1: -1.49, horarioPreco: '2026-12-05T00:34:16Z' },
    { s: 'FX_IDC:USDBRL', px: 5.7034, d1: 0.77, horarioPreco: '2026-12-04T21:30:04Z' },
    { s: 'AMEX:EWZ', px: 31.15, d1: -0.67, horarioPreco: '2026-12-05T00:59:32Z' },
    { s: 'TVC:US10Y', px: 5.016, d1: -1.51, horarioPreco: '2026-12-04T22:08:01Z' },
    { s: 'XXX:SEMPRECO', px: null }] }] } },
  juros: { selic: { v: 13.75 }, ipca12: { v: 4.63 }, copom_prob: { reunioes: [{ nome: 'R8/2026', decisao: '2026-12-09', cenarios: [{ mov_pb: 0, prob: 93 }, { mov_pb: 25, prob: 7 }] }] } },
  fluxo: { ultimo: { d: '2026-12-02', est: -1289.27 }, mes: -1997.69 },
  agenda: [
    { em: '2026-12-09T19:00:00Z', p: 'US', imp: 1, t: 'Interest Rate' },
    { em: '2026-12-10T13:30:00Z', p: 'US', imp: 1, t: 'Inflação ao consumidor (CPI) anual' },
    { em: '2026-12-10T13:30:00Z', p: 'JP', imp: 1, t: 'Fora (Japão)' },
    { em: '2026-12-07T13:00:00Z', p: 'BR', imp: 1, t: 'Boletim Focus' },
    { em: '2026-12-07T15:00:00Z', p: 'BR', imp: 0, t: 'Baixo impacto' },
  ],
  mesa: { itens: [
    { titulo: 'PIB fraco e inflação resistente', nota: 100, ultima: '2026-12-06T12:00:00Z' },
    { titulo: 'Analysts see record S&P earnings', ia: { titulo_pt: 'Analistas veem lucro recorde do S&P' }, nota: 55, ultima: '2026-12-06T12:00:00Z' },
    { titulo: 'English only headline without translation', nota: 90, ultima: '2026-12-06T12:00:00Z' },
    { titulo: 'Notícia velha demais', nota: 99, ultima: '2026-12-01T12:00:00Z' }] },
};

test('v1314: fim de semana fala de sexta e da semana; Copom e Fed na agenda; sem IA inventando números', async () => {
  const { montarTelegramV1314 } = await mod();
  const h = montarTelegramV1314('fds', D, '2026-12-06', ms('2026-12-06T21:50:00Z'));
  assert.match(h, /Revista do Fim de Semana<\/b> · dom 06\/12/);
  assert.match(h, /Último fechamento/);
  // v1407: sem horário individual por cotação (o horário geral fica só no rodapé).
  assert.match(h, /S&amp;P futuro: <code>7\.305<\/code> \(−1,49%\)/);
  assert.doesNotMatch(h, /<i>sex 21:34<\/i>/);
  assert.match(h, /Dólar à vista: <code>R\$ 5,7034<\/code> \(\+0,77%\)/);
  assert.match(h, /Treasury 10 anos: <code>5,016%<\/code>/);
  assert.doesNotMatch(h, /SEMPRECO/);
  assert.match(h, /juro real: <code>8,72%<\/code>/);
  assert.match(h, /manter 93% · subir 25 pb 7% <i>\(taxa de mercado, não previsão\)<\/i>/);
  assert.match(h, /saída de R\$ 1,29 bi<\/b> · no mês: −R\$ 2,00 bi/);
  assert.match(h, /Analistas veem lucro recorde do S&amp;P/);
  assert.doesNotMatch(h, /English only|Notícia velha/);
  assert.match(h, /<u>qua 09\/12<\/u>\n• <code>16:00<\/code> 🇺🇸 Decisão de juros do Fed <i>\[alto\]<\/i>\n• <code>18:30<\/code> 🇧🇷 Decisão do Copom \(Selic\) <i>\[alto\]<\/i>/);
  assert.doesNotMatch(h, /Japão|Baixo impacto/, 'Outro país ou impacto baixo');
  assert.match(h, /<u>seg 07\/12<\/u>\n• <code>10:00<\/code> 🇧🇷 Boletim Focus/);
  assert.match(h, /Montado pelo código/);
  assert.match(h, /traduzidos por IA/);
});
test('v1314: Bom Dia traz a agenda de hoje; sem cotação suficiente não envia', async () => {
  const { montarTelegramV1314 } = await mod();
  const h = montarTelegramV1314('bomdia', D, '2026-12-07', ms('2026-12-07T10:40:00Z'));
  assert.match(h, /☀️ <b>Bom Dia Mercado<\/b> · seg 07\/12/);
  assert.match(h, /Agenda de hoje[\s\S]*<code>10:00<\/code> 🇧🇷 Boletim Focus/);
  assert.doesNotMatch(h, /Baixo impacto/);
  assert.equal(montarTelegramV1314('bomdia', { ...D, mercado: null }, '2026-12-07'), '');
  const f = montarTelegramV1314('fechamento', D, '2026-12-08', ms('2026-12-08T21:40:00Z'));
  assert.match(f, /Fechamento do Pregão[\s\S]*qua 09\/12/);
});
test('v1314: coletor usa só rotas do próprio Worker e tolera falha de uma delas', async () => {
  const { coletarDadosTelegram, ROTAS_TG_V1314 } = await mod();
  const d = await coletarDadosTelegram(async (r) => { if (r === '/v1/fluxo') throw new Error('x'); return new Response(JSON.stringify(r.startsWith('/v1/agenda') ? { eventos: [{ t: r }] } : { r })); });
  assert.equal(d.fluxo, null);
  assert.equal(d.agenda.length, 2);
  assert.ok(ROTAS_TG_V1314.every((r) => r.startsWith('/v1/')));
  const s = fs.readFileSync('cloudflare/diario-noticias/telegram-worker-v1314.mjs', 'utf8');
  assert.doesNotMatch(s, /supabase\.co|createClient|setInterval/);
  const w = fs.readFileSync('.github/workflows/cloudflare-noticias.yml', 'utf8');
  assert.match(w, /tests\/v1314-telegram-worker\.test\.cjs/);
});

test('v1347: deduplica manchetes repetidas, escolhe capa cinematográfica e inclui Máquina do Tempo', async () => {
  const { linhasDestaques, escolherCapaTelegram, montarTelegramV1314 } = await mod();
  const agora = ms('2026-12-07T11:00:00Z');
  const mesaDup = {
    itens: [
      { titulo: 'Copom decide juros na quarta com aposta de manutenção', nota: 95, ultima: '2026-12-07T10:30:00Z' },
      { titulo: 'Copom decide juros na quarta-feira com manutenção da taxa', nota: 90, ultima: '2026-12-07T10:20:00Z' },
      { titulo: 'Petróleo Brent dispara 3% após corte da Opep', nota: 85, ultima: '2026-12-07T10:15:00Z' },
    ],
  };
  const dest = linhasDestaques(mesaDup, agora, 18, 5);
  assert.equal(dest.length, 2, 'Manchetes quase idênticas devem ser deduplicadas');

  const extMock = {
    indices: [{ id: 'brasil', categoria: 'Brasil', valor: 62.4, percentil: 84, status: { rot: 'ESTRESSE' } }],
    maquina: { hojeVsPassado: [{ d: '2022-10-14', sim: 87, depois: { ibov: { n: 'Ibov', s4: 5.4 }, spx: { n: 'S&P', s4: 3.1 }, brl: { n: 'Dólar', s4: -2.2 } } }] },
  };
  const capa = escolherCapaTelegram('bomdia', { ...D, mesa: mesaDup, extremos: extMock }, '2026-12-07');
  assert.equal(capa.cena, 'juros');
  assert.match(capa.url, /\/assets\/capas\/tg\/juros\.jpg$/);
  assert.match(capa.caption, /2022-10 \(87%\)/);

  const html = montarTelegramV1314('bomdia', { ...D, mesa: mesaDup, extremos: extMock }, '2026-12-07', agora);
  assert.match(html, /<b>⏳ Máquina do Tempo<\/b>/);
  assert.match(html, /Hoje × Passado.*2022-10.*87%/);
});

// v1407 — Reestruturação do Bom Dia Mercado: dados completos (futuros, à vista, Ásia/Europa, Ibovespa).
const D2 = {
  mercado: { mercados: { grupos: [{ g: 'x', itens: [
    { s: 'CME_MINI:ES1!', px: 7305, d1: -1.49 },
    { s: 'CME_MINI:NQ1!', px: 25000, d1: -0.8 },
    { s: 'BMFBOVESPA:WDO1!', px: 5.70, d1: 0.5 },
    { s: 'TVC:DXY', px: 99.5, d1: 0.2 },
    { s: 'TVC:US10Y', px: 4.10, d1: 1.5, fechamentoAnterior: 4.05 },
    { s: 'ICEEUR:BRN1!', px: 68.5, d1: 0.9 },
    { s: 'SGX:FEF2!', px: 105.2, d1: -0.4 },
    { s: 'SP:SPX', px: 6900, d1: -1.2 },
    { s: 'NASDAQ:IXIC', px: 23500, d1: -0.9 },
    { s: 'AMEX:EWZ', px: 31.15, d1: -0.67 },
    { s: 'BMFBOVESPA:IBOV', px: 167726, d1: -0.68 },
    { s: 'FX_IDC:USDBRL', px: 5.7034, d1: 0.77 },
    { s: 'TVC:NI225', px: 59354, d1: -1.1 },
    { s: 'TVC:HSI', px: 22443, d1: -0.49 },
    { s: 'XETR:DAX', px: 25896, d1: 0.54 },
    { s: 'TVC:GOLD', px: 4100, d1: 0.3 },
  ] }] } },
  juros: D.juros,
  fluxo: D.fluxo,
  agenda: [
    { em: '2026-12-07T13:00:00Z', p: 'BR', imp: 1, t: 'IPCA de novembro', proj: '0,30%', ant: '0,25%' },
    { em: '2026-12-07T13:30:00Z', p: 'US', imp: 1, t: 'Inflação ao consumidor (CPI) anual', proj: '3,1%', ant: '3,0%', atual: '3,2%' },
    { em: '2026-12-09T19:00:00Z', p: 'US', imp: 1, t: 'Interest Rate' },
  ],
  mesa: { itens: [
    { titulo: 'Copom decide juros na quarta com aposta de manutenção', nota: 95, ultima: '2026-12-07T09:30:00Z' },
    { titulo: 'Petróleo Brent dispara após corte da Opep', nota: 85, ultima: '2026-12-07T09:15:00Z' },
    { titulo: 'Analysts see record S&P earnings', ia: { titulo_pt: 'Analistas veem lucro recorde do S&P' }, nota: 55, ultima: '2026-12-07T09:00:00Z' },
  ] },
  extremos: {
    indices: [{ id: 'brasil', categoria: 'Brasil', valor: 62.4, percentil: 84, status: { rot: 'ESTRESSE' } }],
    maquina: { hojeVsPassado: [{ d: '2022-10-14', sim: 87, depois: { ibov: { s4: 5.4, s12: 8.1 }, spx: { s4: 3.1, s12: 4.2 }, brl: { s4: -2.2, s12: -3.0 } } }] },
  },
};

test('v1407: Bom Dia segue a ordem final, separa futuros de à vista e não mostra nota nem horário por cotação', async () => {
  const { montarTelegramV1314 } = await mod();
  const h = montarTelegramV1314('bomdia', D2, '2026-12-07', ms('2026-12-07T10:40:00Z'));
  const ordem = ['Mercados — futuros em negociação', 'Mercados à vista — fechamento anterior', 'Juros e fluxo', 'Cenário internacional', 'Destaques da mesa', 'Máquina do Tempo', 'Leitura de abertura', 'Agenda de hoje'];
  let pos = -1;
  for (const s of ordem) { const i = h.indexOf(s); assert.ok(i > pos, 'seção fora de ordem ou ausente: ' + s); pos = i; }
  assert.match(h, /Nasdaq 100 futuro: <code>25\.000<\/code> \(−0,80%\)/);
  assert.match(h, /Nasdaq Composite: <code>23\.500<\/code> \(−0,90%\)/);
  assert.doesNotMatch(h, /• Nasdaq futuro:/, 'Nasdaq 100 futuro não pode aparecer como "Nasdaq futuro"');
  assert.match(h, /Ibovespa: <code>167\.726<\/code> \(−0,68%\)/);
  assert.match(h, /Dólar à vista: <code>R\$ 5,7034<\/code> \(\+0,77%\)/);
  assert.match(h, /Dólar futuro \(WDO\): <code>5,7<\/code> \(\+0,50%\)/);
  assert.match(h, /Treasury 10 anos: <code>4,100%<\/code> \(\+5,0 pb\)/);
  assert.doesNotMatch(h, /\(nota \d+\)/, 'nenhuma pontuação numérica nos destaques');
  assert.doesNotMatch(h, /<i>\w{3} \d{2}:\d{2}<\/i>/, 'nenhum horário individual por cotação');
  assert.match(h, /Montado pelo código às 07:40 \(Brasília\)/);
  assert.equal((h.match(/Montado pelo código/g) || []).length, 1, 'um único horário geral, no rodapé');
});

test('v1407: símbolo ausente aparece como indisponível, sem valor estimado; sem 3 cotações não envia', async () => {
  const { linhasCotacoes, montarTelegramV1314 } = await mod();
  const cot = linhasCotacoes(D.mercado);
  assert.equal(cot.total, 4);
  assert.ok(cot.avista.some((l) => /Ibovespa: indisponível/.test(l)));
  assert.ok(cot.futuros.some((l) => /Nasdaq 100 futuro: indisponível/.test(l)));
  assert.ok(cot.futuros.some((l) => /Minério de ferro: indisponível/.test(l)));
  // Grupo sem nenhuma cotação vira uma única linha, em vez de uma lista de ausências.
  const semFut = { mercados: { grupos: [{ itens: [{ s: 'SP:SPX', px: 100, d1: 1 }, { s: 'NASDAQ:IXIC', px: 200, d1: 0.5 }, { s: 'FX_IDC:USDBRL', px: 5.7, d1: 0.5 }] }] } };
  const cot2 = linhasCotacoes(semFut);
  assert.equal(cot2.total, 3);
  assert.deepEqual(cot2.futuros, ['• Futuros: dados indisponíveis no momento.']);
  const h = montarTelegramV1314('bomdia', D, '2026-12-07', ms('2026-12-07T10:40:00Z'));
  assert.match(h, /Ibovespa: indisponível/);
  const so2 = { mercados: { grupos: [{ itens: [{ s: 'SP:SPX', px: 100, d1: 1 }, { s: 'FX_IDC:USDBRL', px: 5.7, d1: 0.5 }] }] } };
  assert.equal(montarTelegramV1314('bomdia', { ...D, mercado: so2 }, '2026-12-07', ms('2026-12-07T10:40:00Z')), '');
});

test('v1407: Cenário internacional mostra Ásia e Europa; sem dados, diz que está indisponível', async () => {
  const { linhasCenarioInternacional } = await mod();
  const t = linhasCenarioInternacional(D2.mercado).join('\n');
  assert.match(t, /Ásia \(fechamento\): Nikkei −1,10% · Hang Seng −0,49%\./);
  assert.match(t, /Europa \(em negociação\): DAX \+0,54%\./);
  assert.equal(linhasCenarioInternacional(null).join('\n'), '• Ásia e Europa: dados indisponíveis no momento.');
});

test('v1407: Máquina do Tempo explica a escala e mostra 1 e 3 meses depois, sem vender passado como previsão', async () => {
  const { linhasMaquinaTempo } = await mod();
  const t = linhasMaquinaTempo(D2.extremos).join('\n');
  assert.match(t, /Brasil <code>62<\/code> \(estresse · pct 84%\)/);
  assert.match(t, /Escala 0–100 pts; percentil vs\. toda a série histórica/);
  assert.match(t, /1 mês depois: IBOV \+5,4% · S&amp;P \+3,1% · Dólar −2,2%/);
  assert.match(t, /3 meses depois: IBOV \+8,1% · S&amp;P \+4,2% · Dólar −3,0%/);
  assert.match(t, /Desempenho passado, não previsão\./);
});

test('v1407: agenda mostra expectativa e resultado anterior quando disponíveis', async () => {
  const { linhasAgenda } = await mod();
  const L = linhasAgenda(D2.agenda, '2026-12-07', '2026-12-07', null);
  const t = L.join('\n');
  assert.match(t, /IPCA de novembro <i>\[alto\] \(proj\. 0,30% · ant\. 0,25%\)<\/i>/);
  assert.match(t, /\(resultado 3,2% · proj\. 3,1% · ant\. 3,0%\)/);
});

test('v1407: fluxo mostra o ano só quando a amostra cobre desde janeiro', async () => {
  const { linhaFluxo } = await mod();
  const base = { ultimo: { d: '2026-12-02', est: -1289.27 }, mes: -1997.69 };
  assert.doesNotMatch(linhaFluxo(base, ms('2026-12-07T10:40:00Z')), /no ano/);
  const parcial = { ...base, linhas: [{ d: '2026-12-02', est: 100 }, { d: '2026-10-05', est: 200 }] };
  assert.doesNotMatch(linhaFluxo(parcial, ms('2026-12-07T10:40:00Z')), /no ano/);
  const anoTodo = { ...base, linhas: [{ d: '2026-12-02', est: 100 }, { d: '2026-06-15', est: 200 }, { d: '2026-01-02', est: 300 }] };
  assert.match(linhaFluxo(anoTodo, ms('2026-12-07T10:40:00Z')), /no ano: \+R\$ 0,60 bi/);
});

test('v1407: Leitura de abertura avalia exterior, Brasil, dólar, juros e commodities e fecha com o resumo', async () => {
  const { linhasLeituraAbertura, montarTelegramV1314 } = await mod();
  const L = linhasLeituraAbertura(D2, '2026-12-07');
  const t = L.join('\n');
  assert.match(t, /Exterior misto: bolsas da Ásia em queda · DAX em alta · futuros dos EUA em queda\./);
  assert.match(t, /Brasil negativo na abertura \(EWZ e Ibovespa em queda\)\./);
  assert.match(t, /Dólar comprador no pré-mercado \(WDO em alta · dólar à vista em alta · DXY em alta\)\./);
  assert.match(t, /Juros em abertura \(Treasury de 10 anos em alta de 5,0 pb\)\. No Brasil, a curva de DI precifica manutenção na próxima decisão \(93%, expectativa implícita, não previsão\)\./);
  assert.match(t, /Commodities: petróleo em alta · minério em queda · ouro em alta\./);
  assert.match(t, /Riscos e volatilidade: eventos de alto impacto hoje: IPCA de novembro \(10:00\); Inflação ao consumidor \(CPI\) anual \(10:30\) · futuros dos EUA com variação acima de 1% no pré-mercado\./);
  assert.match(t, /<b>Resumo do cenário:<\/b> ambiente externo misto · Brasil negativo · dólar comprador · juros em abertura · atenção aos riscos do dia\. Leitura automática a partir dos dados desta edição, sem recomendação\./);
  const h = montarTelegramV1314('bomdia', D2, '2026-12-07', ms('2026-12-07T10:40:00Z'));
  assert.ok(h.indexOf('Leitura de abertura') > h.indexOf('Máquina do Tempo') && h.indexOf('Leitura de abertura') < h.indexOf('Agenda de hoje'));
});

test('v1407: Leitura de abertura não inventa direção de região sem dado e nomeia Fed/Copom nos riscos', async () => {
  const { linhasLeituraAbertura } = await mod();
  const dia = '2026-12-09';
  const m = {
    mercado: { mercados: { grupos: [
      { g: 'Futuros e ADR', itens: [{ s: 'CME_MINI:ES1!', px: 7000, d1: -0.4 }, { s: 'CME_MINI:NQ1!', px: 26000, d1: -0.7 }] },
    ] } },
    juros: { copom_prob: { reunioes: [{ nome: 'R8/2026', decisao: '2026-12-09', cenarios: [{ mov_pb: 0, prob: 95 }] }] } },
    agenda: [{ em: '2026-12-09T19:00:00.000Z', p: 'US', t: 'Interest Rate', imp: 1 }],
    extremos: { indices: [] },
  };
  const L = linhasLeituraAbertura(m, dia);
  assert.match(L[0], /• Exterior negativo: futuros dos EUA em queda\./);
  assert.doesNotMatch(L.join('\n'), /Ásia|Europa|DAX/);
  const riscos = L.find((x) => x.startsWith('• Riscos'));
  assert.match(riscos, /Decisão de juros do Fed \(16:00\); Decisão do Copom \(Selic\) \(18:30\)/);
});

test('v1407: Leitura de abertura nunca recomenda compra ou venda', async () => {
  const { linhasLeituraAbertura } = await mod();
  const t = linhasLeituraAbertura(D2, '2026-12-07').join('\n');
  assert.doesNotMatch(t, /compre|venda|recomendo/i);
  assert.match(t, /sem recomendação/);
  // Sem dados de mercado, a leitura diz que não há dados — não inventa cenário.
  const vazio = linhasLeituraAbertura({ mercado: null, juros: null, agenda: [] }, '2026-12-07').join('\n');
  assert.match(vazio, /sem dados suficientes para avaliar o tom da abertura/);
  assert.doesNotMatch(vazio, /Brasil positivo|Brasil negativo|Dólar comprador|Dólar vendedor|sinais mistos/);
});

// v1407r2 — Leitura por evidência: dólar por 3 fontes, Treasury em pb, riscos só da agenda,
// Máquina com base amostral, agenda com impacto e sem duplicar o Copom.
test('v1407r2: dólar só classifica com WDO + à vista + DXY; divergência vira sinais mistos', async () => {
  const { classificarDolar, linhasLeituraAbertura } = await mod();
  const mapaDe = (itens) => new Map(itens.map((it) => [it.s, it]));
  const tres = mapaDe([
    { s: 'BMFBOVESPA:WDO1!', px: 5.7, d1: 0.5 },
    { s: 'FX_IDC:USDBRL', px: 5.7, d1: 0.77 },
    { s: 'TVC:DXY', px: 99.5, d1: 0.2 },
  ]);
  assert.equal(classificarDolar(tres).classe, 'comprador');
  const misto = mapaDe([
    { s: 'BMFBOVESPA:WDO1!', px: 5.7, d1: 0.5 },
    { s: 'FX_IDC:USDBRL', px: 5.7, d1: -0.77 },
    { s: 'TVC:DXY', px: 99.5, d1: -0.2 },
  ]);
  assert.equal(classificarDolar(misto).classe, 'misto');
  const soUm = mapaDe([{ s: 'FX_IDC:USDBRL', px: 5.7, d1: 0.77 }]);
  assert.equal(classificarDolar(soUm).classe, 'sem_confirmacao');
  assert.equal(classificarDolar(new Map()).classe, 'sem_dados');
  // Na mensagem, o caso misto aparece como "sinais mistos" com cada fonte — nunca como pressão.
  const dMisto = { ...D2, mercado: { mercados: { grupos: [{ itens: [
    { s: 'CME_MINI:ES1!', px: 7305, d1: -1.49 },
    { s: 'BMFBOVESPA:WDO1!', px: 5.7, d1: 0.5 },
    { s: 'FX_IDC:USDBRL', px: 5.7034, d1: -0.77 },
    { s: 'TVC:DXY', px: 99.5, d1: -0.2 },
    { s: 'AMEX:EWZ', px: 31.15, d1: -0.67 },
  ] }] } }, agenda: [] };
  const t = linhasLeituraAbertura(dMisto, '2026-12-07').join('\n');
  assert.match(t, /Dólar: sinais mistos \(WDO em alta · dólar à vista em queda · DXY em queda\)\./);
  assert.doesNotMatch(t, /pressão de (alta|baixa)/);
});

test('v1407r2: Treasury mostra a variação em pontos-base, não em % do yield', async () => {
  const { linhasCotacoes } = await mod();
  const base = [
    { s: 'SP:SPX', px: 6900, d1: -1.2 },
    { s: 'FX_IDC:USDBRL', px: 5.7034, d1: 0.77 },
  ];
  const comFech = { mercados: { grupos: [{ itens: [{ s: 'TVC:US10Y', px: 4.983, d1: -0.78, fechamentoAnterior: 5.022 }, ...base] }] } };
  const fut = linhasCotacoes(comFech).futuros.join('\n');
  assert.match(fut, /Treasury 10 anos: <code>4,983%<\/code> \(−3,9 pb\)/);
  assert.doesNotMatch(fut, /−0,78%/);
  const semFech = { mercados: { grupos: [{ itens: [{ s: 'TVC:US10Y', px: 4.983, d1: -0.78 }, ...base] }] } };
  const fut2 = linhasCotacoes(semFech).futuros.join('\n');
  assert.match(fut2, /Treasury 10 anos: <code>4,983%<\/code>/);
  assert.doesNotMatch(fut2, /pb\)/);
});

test('v1407r2: manchete especulativa não vira evento confirmado nos riscos', async () => {
  const { linhasLeituraAbertura } = await mod();
  const d = {
    ...D2,
    mesa: { itens: [
      { id: 'evt-1', titulo: 'Fed deve anunciar alta de juros na próxima reunião', nota: 90, ultima: '2026-12-07T09:30:00Z' },
    ] },
    agenda: [],
  };
  const t = linhasLeituraAbertura(d, '2026-12-07').join('\n');
  assert.doesNotMatch(t, /Fed|Copom/, 'sem evento na agenda oficial, nenhum risco de Fed/Copom');
});

test('v1407r2: destaques deduplicam por evento (id) e rejeitam data futura', async () => {
  const { linhasDestaques } = await mod();
  const agora = ms('2026-12-07T11:00:00Z');
  const mesa = { itens: [
    { id: 'evt-1', titulo: 'Ibovespa Futuro oscila com foco no Copom e na decisão do Fed', nota: 86, ultima: '2026-12-07T10:30:00Z' },
    { id: 'evt-1', titulo: 'Ibovespa futuro em foco com decisão do Copom e do Fed no radar', nota: 80, ultima: '2026-12-07T10:20:00Z' },
    { id: 'evt-2', titulo: 'Petróleo Brent avança com corte da Opep', nota: 70, ultima: '2026-12-07T10:15:00Z' },
    { id: 'evt-3', titulo: 'Notícia do futuro que ainda não aconteceu', nota: 99, ultima: '2026-12-07T12:00:00Z' },
    { titulo: 'Sem data válida', nota: 95 },
  ] };
  const dest = linhasDestaques(mesa, agora, 18, 5);
  assert.equal(dest.length, 2, 'mesmo id uma vez; futuro e sem data fora');
  assert.match(dest[0], /Ibovespa Futuro oscila/);
  assert.match(dest[1], /Petróleo Brent/);
});

test('v1407r2: Máquina do Tempo informa a base amostral e não vende similaridade como probabilidade', async () => {
  const { linhasMaquinaTempo } = await mod();
  const ext = {
    indices: [
      { id: 'brasil', categoria: 'Brasil', valor: 62.4, percentil: 84, status: { rot: 'ESTRESSE' }, serie: new Array(158).fill(50) },
      { id: 'spx', categoria: 'S&P 500', valor: 40, percentil: 30, status: { rot: 'NORMAL' }, serie: new Array(172).fill(50) },
    ],
    maquina: { hojeVsPassado: [{ d: '2018-06-25', sim: 90, nTermometros: 4, depois: { ibov: { s4: 9.8, s12: 9.2 }, spx: { s4: 3.7, s12: 7.8 }, brl: { s4: -4.2, s12: 4.5 } } }] },
  };
  const t = linhasMaquinaTempo(ext).join('\n');
  assert.match(t, /base: 158–172 observações por série/);
  assert.match(t, /comparação parcial: 4 de 5 termômetros/);
  assert.match(t, /Similaridade histórica, não probabilidade de repetição/);
  assert.match(t, /daquela semana específica \(1 caso\), não uma média/);
  assert.match(t, /1 mês depois: IBOV \+9,8% · S&amp;P \+3,7% · Dólar −4,2%/);
  assert.match(t, /3 meses depois: IBOV \+9,2% · S&amp;P \+7,8% · Dólar \+4,5%/);
  assert.match(t, /Desempenho passado, não previsão\./);
});

test('v1407r2: agenda classifica impacto e traz a decisão do Copom da fonte sem duplicar', async () => {
  const { linhasAgenda, rotuloImpacto } = await mod();
  assert.equal(rotuloImpacto(1), 'alto');
  assert.equal(rotuloImpacto(0), 'médio');
  assert.equal(rotuloImpacto(-1), 'baixo');
  const juros = { copom_prob: { reunioes: [{ nome: 'R8/2026', decisao: '2026-12-09', cenarios: [{ mov_pb: 0, prob: 95 }] }] } };
  const comFonte = [
    { em: '2026-12-09T21:30:00Z', p: 'BR', imp: 0, t: 'Decisão de juros', proj: '13,75%' },
    { em: '2026-12-09T15:00:00Z', p: 'US', imp: 1, t: 'Vendas de imóveis usados' },
    { em: '2026-12-09T15:00:00Z', p: 'US', imp: 1, t: 'Vendas de imóveis usados' },
  ];
  const L = linhasAgenda(comFonte, '2026-12-09', '2026-12-09', juros);
  const t = L.join('\n');
  assert.equal((t.match(/Decisão de juros/g) || []).length, 1, 'a decisão aparece uma só vez');
  assert.match(t, /18:30.*Decisão de juros <i>\[médio\] \(proj\. 13,75%\)<\/i>/);
  assert.match(t, /Vendas de imóveis usados <i>\[alto\]<\/i>/);
  assert.equal((t.match(/Vendas de imóveis usados/g) || []).length, 1, 'evento duplicado na fonte aparece uma vez');
  // Sem o evento na fonte, o fallback entra uma vez, com o horário oficial.
  const L2 = linhasAgenda([], '2026-12-09', '2026-12-09', juros);
  assert.match(L2.join('\n'), /Decisão do Copom \(Selic\) <i>\[alto\]<\/i>/);
});

test('v1407r2: Bom Dia em dia de Copom e Fed cabe no limite do Telegram, com capa e legenda', async () => {
  const { montarTelegramV1314, escolherCapaTelegram } = await mod();
  const d = {
    ...D2,
    agenda: [
      { em: '2026-12-09T15:00:00Z', p: 'US', imp: 1, t: 'Vendas de imóveis usados' },
      { em: '2026-12-09T19:00:00Z', p: 'US', imp: 1, t: 'Interest Rate' },
      { em: '2026-12-09T21:30:00Z', p: 'BR', imp: 0, t: 'Decisão de juros', proj: '13,75%' },
    ],
    juros: { selic: { v: 13.75 }, ipca12: { v: 4.58 }, copom_prob: { reunioes: [{ nome: 'R8/2026', decisao: '2026-12-09', cenarios: [{ mov_pb: 0, prob: 93 }, { mov_pb: 25, prob: 7 }] }] } },
  };
  const h = montarTelegramV1314('bomdia', d, '2026-12-09', ms('2026-12-09T10:40:00Z'));
  assert.ok(h.length > 0);
  assert.ok(h.length <= 3900, 'mensagem dentro do limite do envio (3900)');
  assert.match(h, /Decisão de juros do Fed \(16:00\); Decisão do Copom \(Selic\) \(18:30\)/);
  assert.equal((h.match(/Decisão do Copom \(Selic\)/g) || []).length, 1, 'o Copom aparece uma só vez');
  const capa = escolherCapaTelegram('bomdia', d, '2026-12-09');
  assert.ok(capa.caption.length <= 980, 'legenda dentro do limite (980)');
  assert.match(capa.url, /\.jpg$/);
});

test('v1407r2: riscos só consideram eventos do Brasil e dos EUA', async () => {
  const { linhasLeituraAbertura } = await mod();
  const d = {
    ...D2,
    agenda: [
      { em: '2026-12-09T14:45:00Z', p: 'CA', imp: 1, t: 'Interest Rate' },
      { em: '2026-12-09T19:00:00Z', p: 'US', imp: 1, t: 'Interest Rate' },
    ],
    juros: { copom_prob: { reunioes: [{ nome: 'R8/2026', decisao: '2026-12-09', cenarios: [{ mov_pb: 0, prob: 95 }] }] } },
  };
  const t = linhasLeituraAbertura(d, '2026-12-09').join('\n');
  const riscos = t.split('\n').find((x) => x.startsWith('• Riscos'));
  assert.match(riscos, /Decisão de juros do Fed \(16:00\); Decisão do Copom \(Selic\) \(18:30\)/);
  assert.doesNotMatch(riscos, /11:45/, 'a decisão do Canadá (11:45) não entra nos riscos');
});
