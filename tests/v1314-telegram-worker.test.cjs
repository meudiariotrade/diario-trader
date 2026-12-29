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
  assert.match(h, /S&amp;P futuro: <code>7\.305<\/code> \(−1,49%\) <i>sex 21:34<\/i>/);
  assert.match(h, /Dólar: <code>R\$ 5,7034<\/code> \(\+0,77%\)/);
  assert.match(h, /Treasury 10 anos: <code>5,016%<\/code>/);
  assert.doesNotMatch(h, /SEMPRECO/);
  assert.match(h, /juro real: <code>8,72%<\/code>/);
  assert.match(h, /manter 93% · subir 25 pb 7% <i>\(taxa de mercado, não previsão\)<\/i>/);
  assert.match(h, /saída de R\$ 1,29 bi<\/b> · no mês: −R\$ 2,00 bi/);
  assert.match(h, /Analistas veem lucro recorde do S&amp;P/);
  assert.doesNotMatch(h, /English only|Notícia velha/);
  assert.match(h, /<u>qua 09\/12<\/u>\n• <code>16:00<\/code> 🇺🇸 Decisão de juros do Fed\n• <code>18:30<\/code> 🇧🇷 Decisão do Copom \(Selic\)/);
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
  assert.ok(ROTAS_TG_V1314.some((r) => r.startsWith('/v1/adrs?s=EWZ,ITUB,PBR,VALE,GGB')), 'Deve consultar /v1/adrs com EWZ e ADRs brasileiras');
  assert.ok(d.adrs && d.adrs.r && d.adrs.r.startsWith('/v1/adrs?s='), 'Deve devolver payload de /v1/adrs');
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

  // v1791: no Bom Dia curto a Máquina do Tempo vai só na legenda da capa (acima); o texto não repete.
  const html = montarTelegramV1314('bomdia', { ...D, mesa: mesaDup, extremos: extMock }, '2026-12-07', agora);
  assert.doesNotMatch(html, /Máquina do Tempo/);
  assert.ok(html.length <= 3900);
  const fech = montarTelegramV1314('fechamento', { ...D, mesa: mesaDup, extremos: extMock }, '2026-12-07', agora);
  assert.match(fech, /<b>⏳ Máquina do Tempo<\/b>/);
  assert.match(fech, /Hoje × Passado.*2022-10.*87%/);
});

